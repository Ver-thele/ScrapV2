package app.pulsescrap.android.share

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.platform.ComposeView
import androidx.core.content.IntentCompat
import androidx.lifecycle.lifecycleScope
import app.pulsescrap.android.core.AddOutcome
import app.pulsescrap.android.core.ApiParsing
import app.pulsescrap.android.core.IngestPipeline
import app.pulsescrap.android.core.Notifier
import app.pulsescrap.android.core.ScrapLog
import app.pulsescrap.android.core.SharedLink
import app.pulsescrap.android.page.WebViewPageReader
import app.pulsescrap.android.shell.MainActivity
import app.pulsescrap.android.ui.components.ProgressSheet
import app.pulsescrap.android.ui.components.SheetContent
import app.pulsescrap.android.ui.theme.ScrapTheme
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * SPEC §14 NAT-5 공유 받기: 쇼핑 앱 → 공유 → 위시핀. 투명 창에 진행 시트를 띄우고 IngestPipeline으로 담는다.
 * 쿠팡처럼 서버가 못 읽는 링크는 시트 뒤의 숨은 WebView로 읽는다(PAGE-3).
 * 작업 중에 닫으면(뒤로·바깥) 창만 뒤로 보내고 끝까지 진행한 뒤 결과를 알림으로 알린다.
 */
class ShareActivity : ComponentActivity() {
    private val sheet = mutableStateOf(SheetContent("담는 중이에요", null, working = true))
    private lateinit var container: FrameLayout
    private var reader: WebViewPageReader? = null
    private var working = false
    private var backgrounded = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        container = FrameLayout(this)
        container.addView(ComposeView(this).apply {
            setContent { ScrapTheme { ProgressSheet(sheet.value, onDismiss = ::dismiss) } }
        })
        setContentView(container)
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = dismiss()
        })
        if (savedInstanceState == null) start(intent)
    }

    override fun onDestroy() {
        reader?.destroy()
        super.onDestroy()
    }

    private fun dismiss() {
        if (!working) {
            finish()
            return
        }
        // 작업 중이면 창만 뒤로 보낸다(숨은 WebView가 계속 읽을 수 있게). 결과는 알림으로.
        backgrounded = true
        moveTaskToBack(true)
    }

    private fun start(intent: Intent) {
        val images = imagesOf(intent)
        val link = if (images.isEmpty()) SharedLink.pick(intent.getStringExtra(Intent.EXTRA_TEXT), intent.getStringExtra(Intent.EXTRA_SUBJECT)) else null
        if (images.isEmpty() && link == null) {
            finishWith(AddOutcome.Failed(SharedLink.NO_LINK_MESSAGE, 400))
            return
        }
        working = true
        lifecycleScope.launch {
            val pipeline = IngestPipeline()
            val outcomes = mutableListOf<AddOutcome>()
            if (link != null) {
                val r = WebViewPageReader(this@ShareActivity, container).also { reader = it }
                // 서버 1차 요청을 보내 놓고 기다리는 동안 WebView를 미리 만든다(쇼핑몰 주소는 needs_page 뒤에만 연다)
                val job = async { pipeline.ingestLink(link, r) { step -> show(step, null) } }
                r.prewarm()
                outcomes += job.await()
                ScrapLog.i("[share] 시간 ${pipeline.lastTimings}")
            } else {
                images.forEachIndexed { i, uri ->
                    val progress = if (images.size > 1) "${i + 1}/${images.size}" else null
                    val bytes = try {
                        contentResolver.openInputStream(uri)?.use { it.readBytes() }
                    } catch (e: Exception) {
                        ScrapLog.w("[share] 이미지를 읽지 못했어요", e)
                        null
                    }
                    outcomes += if (bytes == null) AddOutcome.Failed("이미지를 읽지 못했어요.", 0) else pipeline.ingestImage(bytes) { show(it, progress) }
                }
            }
            working = false
            outcomes.forEach { o ->
                val msg = when (o) {
                    is AddOutcome.Failed -> " msg=${o.message}"
                    is AddOutcome.NeedsPage -> " msg=${o.message}"
                    is AddOutcome.Added -> ""
                }
                ScrapLog.i("[share] 결과 ${o.javaClass.simpleName}$msg")
            }
            finishWith(outcomes.firstOrNull { it is AddOutcome.Added } ?: outcomes.first(), outcomes.count { it is AddOutcome.Added }, outcomes.size)
        }
    }

    private fun show(step: IngestPipeline.Step, progress: String?) {
        val suffix = progress?.let { " ($it)" } ?: ""
        sheet.value = when (step) {
            IngestPipeline.Step.SENDING -> SheetContent("담는 중이에요$suffix", "상품 정보를 읽고 있어요. 수십 초 걸릴 수 있어요.", working = true)
            IngestPipeline.Step.READING_PAGE -> SheetContent("상품 페이지를 읽는 중이에요", "쇼핑몰이 링크 읽기를 막고 있어서 이 폰에서 직접 읽고 있어요.", working = true)
            IngestPipeline.Step.UPLOADING -> SheetContent("올리는 중이에요$suffix", "스크린샷에서 상품 정보를 읽고 있어요.", working = true)
        }
    }

    private fun finishWith(outcome: AddOutcome, addedCount: Int = 0, total: Int = 1) {
        if (backgrounded) {
            Notifier.showOutcome(this, NOTIFICATION_ID, outcome)
            finish()
            return
        }
        sheet.value = when (outcome) {
            is AddOutcome.Added -> SheetContent(
                title = if (total > 1) "${total}장 중 ${addedCount}장을 담았어요" else ApiParsing.successMessage(outcome),
                body = outcome.name,
                working = false,
                tone = SheetContent.Tone.SUCCESS,
                primary = "보러 가기" to { openApp(Notifier.folderPath(outcome.categoryMain)) },
                secondary = "닫기" to { finish() },
            )
            is AddOutcome.NeedsPage -> SheetContent("담지 못했어요", outcome.message, false, SheetContent.Tone.ERROR, secondary = "닫기" to { finish() })
            is AddOutcome.Failed -> SheetContent("담지 못했어요", outcome.message, false, SheetContent.Tone.ERROR, secondary = "닫기" to { finish() })
        }
        if (outcome is AddOutcome.Added) lifecycleScope.launch {
            delay(AUTO_CLOSE_MS)
            finish()
        }
    }

    private fun openApp(path: String) {
        startActivity(
            Intent(this, MainActivity::class.java)
                .putExtra(MainActivity.EXTRA_PATH, path)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
        )
        finish()
    }

    private fun imagesOf(intent: Intent): List<Uri> {
        val type = intent.type ?: return emptyList()
        if (!type.startsWith("image/")) return emptyList()
        return when (intent.action) {
            Intent.ACTION_SEND -> listOfNotNull(IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java))
            Intent.ACTION_SEND_MULTIPLE -> IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java).orEmpty().take(MAX_IMAGES)
            else -> emptyList()
        }
    }

    private companion object {
        const val NOTIFICATION_ID = 7001
        const val AUTO_CLOSE_MS = 4_000L
        /** 한 번에 너무 많이 올리지 않게(분석 횟수 하루 40회) */
        const val MAX_IMAGES = 5
    }
}
