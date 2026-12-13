package app.pulsescrap.android.core

import android.os.SystemClock
import app.pulsescrap.android.page.PageDigest
import app.pulsescrap.android.page.PageReadResult
import app.pulsescrap.android.page.PageReader

/** 담기 API(테스트에서 바꿔 끼운다). ScrapApi가 구현한다. */
interface IngestApi {
    suspend fun addLink(url: String, page: PageDigest? = null): AddOutcome
    suspend fun addImage(bytes: ByteArray, mimeType: String, filename: String): AddOutcome
}

/**
 * SPEC §14의 담기 골격: 공유·스크린샷·기기 읽기가 모두 여기를 지난다. UI가 바뀌어도 이 흐름은 그대로 둔다.
 * 링크: 서버 먼저(PAGE-1) → needs_page면 기기에서 읽어 page와 함께(PAGE-2) → 단서가 없으면 화면 캡처를 스크린샷으로(PAGE-4).
 * 앱 입력창(PAGE-6)은 웹이 이미 서버에서 needs_page를 받았으므로 기기 읽기부터 한다.
 */
class IngestPipeline(
    private val api: IngestApi = ScrapApi(),
    private val clock: () -> Long = SystemClock::elapsedRealtime,
) {
    enum class Step { SENDING, READING_PAGE, UPLOADING }

    /** 마지막 링크 담기의 단계별 시간(로그용, 예: "server=300ms read=2000ms server2=2500ms") */
    var lastTimings: String = ""
        private set
    private val timings = mutableListOf<String>()

    private suspend fun <T> timed(name: String, block: suspend () -> T): T {
        val started = clock()
        return block().also { timings += "$name=${clock() - started}ms" }
    }

    suspend fun ingestLink(url: String, reader: PageReader?, onStep: (Step) -> Unit): AddOutcome {
        timings.clear()
        onStep(Step.SENDING)
        val first = timed("server") { api.addLink(url) }
        val out = if (first !is AddOutcome.NeedsPage || reader == null) first else readOnDevice(url, reader, onStep) ?: first
        return finish(out)
    }

    /** PAGE-6: 서버가 이미 needs_page로 답한 링크. 기기에서 못 읽으면 스크린샷 안내로 실패한다. */
    suspend fun ingestNeedsPage(url: String, reader: PageReader, onStep: (Step) -> Unit): AddOutcome {
        timings.clear()
        return finish(readOnDevice(url, reader, onStep) ?: AddOutcome.Failed(PAGE_READ_FAILED, 0))
    }

    /** 기기에서 읽어 보낸 결과. 읽지 못했으면 null. */
    private suspend fun readOnDevice(url: String, reader: PageReader, onStep: (Step) -> Unit): AddOutcome? {
        onStep(Step.READING_PAGE)
        return when (val r = timed("read") { reader.read(url) }) {
            is PageReadResult.Digest -> {
                onStep(Step.SENDING)
                timed("server2") { api.addLink(url, r.digest) }
            }
            is PageReadResult.Capture -> {
                onStep(Step.UPLOADING)
                timed("upload") { api.addImage(r.jpeg, "image/jpeg", "page.jpg") }
            }
            is PageReadResult.Failed -> null
        }
    }

    private fun finish(o: AddOutcome): AddOutcome {
        lastTimings = timings.joinToString(" ")
        notifyChanged(o)
        return o
    }

    /** 이미지(공유·스크린샷): 웹과 같은 기준으로 줄여서 올린다(NAT-4). */
    suspend fun ingestImage(bytes: ByteArray, onStep: (Step) -> Unit): AddOutcome {
        onStep(Step.UPLOADING)
        val jpeg = ImageCompressor.compress(bytes) ?: return AddOutcome.Failed("이미지를 읽지 못했어요. JPG·PNG 이미지로 다시 시도해 주세요.", 0)
        return api.addImage(jpeg, "image/jpeg", "shared.jpg").also(::notifyChanged)
    }

    private fun notifyChanged(o: AddOutcome) {
        if (o is AddOutcome.Added) ProductEvents.markChanged()
    }

    companion object {
        const val PAGE_READ_FAILED = "상품 페이지를 읽지 못했어요. 상품 화면을 스크린샷으로 추가해 주세요."
    }
}
