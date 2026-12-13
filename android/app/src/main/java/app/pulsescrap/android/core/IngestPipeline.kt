package app.pulsescrap.android.core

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
 */
class IngestPipeline(private val api: IngestApi = ScrapApi()) {
    enum class Step { SENDING, READING_PAGE, UPLOADING }

    suspend fun ingestLink(url: String, reader: PageReader?, onStep: (Step) -> Unit): AddOutcome =
        link(url, reader, onStep).also(::notifyChanged)

    private suspend fun link(url: String, reader: PageReader?, onStep: (Step) -> Unit): AddOutcome {
        onStep(Step.SENDING)
        val first = api.addLink(url)
        if (first !is AddOutcome.NeedsPage || reader == null) return first
        onStep(Step.READING_PAGE)
        return when (val r = reader.read(url)) {
            is PageReadResult.Digest -> {
                onStep(Step.SENDING)
                api.addLink(url, r.digest)
            }
            is PageReadResult.Capture -> {
                onStep(Step.UPLOADING)
                api.addImage(r.jpeg, "image/jpeg", "page.jpg")
            }
            is PageReadResult.Failed -> first
        }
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
}
