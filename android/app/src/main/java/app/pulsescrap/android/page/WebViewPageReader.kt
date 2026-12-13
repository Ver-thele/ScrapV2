package app.pulsescrap.android.page

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.SystemClock
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewFeature
import app.pulsescrap.android.core.ImageCompressor
import app.pulsescrap.android.core.ScrapLog
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.coroutines.resume

/**
 * SPEC §14 PAGE: 기기 WebView로 쇼핑몰 페이지를 열어 단서를 뽑는다.
 * HIDDEN: container(진행 시트 뒤) 안에 투명하게 깔아 둔다. 창에 붙어 있어야 JS·렌더링이 정상으로 돈다.
 * 내용을 못 뽑으면 보이는 화면을 캡처해서 스크린샷 분석으로 넘긴다.
 */
class WebViewPageReader(
    private val activity: Activity,
    private val container: ViewGroup,
    private val mode: PresentationMode = PAGE_PRESENTATION,
) : PageReader {
    private var webView: WebView? = null
    private val json = Json { ignoreUnknownKeys = true }

    override suspend fun read(url: String): PageReadResult = withContext(Dispatchers.Main) {
        val wv = webView ?: createWebView()
        val script = activity.assets.open("page_digest.js").bufferedReader().use { it.readText() }
        val started = SystemClock.elapsedRealtime()
        wv.loadUrl(url)

        var best: PageReadResult.Digest? = null
        var previousLength = -1
        // 고정 대기 없이 짧은 간격으로 본다: JSON-LD·가격은 첫 HTML에 있어서 보통 1~3초면 끝난다
        while (SystemClock.elapsedRealtime() - started < PageRules.TIMEOUT_MS) {
            delay(PageRules.POLL_MS)
            val digest = evaluate(wv, script) ?: continue
            val s = digest.signals
            if (s.hasContent && (best == null || s.textLength >= best.signals.textLength)) best = digest
            if (PageRules.isDone(s, previousLength, elapsed(started))) {
                log(url, "읽음", digest, started)
                return@withContext digest
            }
            previousLength = s.textLength
        }
        best?.let {
            if (it.signals.looksLikeProduct) {
                log(url, "시간 끝, 단서로 보냄", it, started)
                return@withContext it
            }
        }
        // 단서가 부족하면(봇 확인·앱 전용 화면 등) 보이는 화면을 캡처해 스크린샷 분석으로. 이때만 사진을 받는다.
        wv.settings.blockNetworkImage = false
        delay(CAPTURE_IMAGE_WAIT_MS)
        val jpeg = capture(wv)
        ScrapLog.i("[page] 단서 부족 → 캡처 ${if (jpeg != null) "${jpeg.size / 1024}KB" else "실패"} (${elapsed(started)}ms) best=${best?.signals}")
        if (jpeg != null) PageReadResult.Capture(jpeg, wv.url) else PageReadResult.Failed("페이지를 읽지 못했어요.")
    }

    /**
     * WebView를 미리 만들어 둔다(첫 생성은 Chromium 초기화로 수백 ms). 서버 1차 요청과 동시에 부른다.
     * 쇼핑몰 주소는 열지 않는다(PAGE-1: 서버가 needs_page라고 답한 뒤에만 연다).
     */
    suspend fun prewarm() = withContext(Dispatchers.Main) {
        if (webView == null) createWebView()
    }

    override fun destroy() {
        webView?.let {
            container.removeView(it)
            it.stopLoading()
            it.destroy()
        }
        webView = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createWebView(): WebView {
        destroy()
        val wv = WebView(activity)
        wv.alpha = if (mode == PresentationMode.HIDDEN) 0f else 1f
        wv.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            loadWithOverviewMode = true
            useWideViewPort = true
            allowFileAccess = false
            allowContentAccess = false
            mediaPlaybackRequiresUserGesture = true
            // 단서(메타·JSON-LD·본문)에는 사진이 필요 없다. 받지 않아야 페이지가 빨리 뜬다(캡처할 때만 푼다).
            blockNetworkImage = true
            userAgentString = PageRules.browserLikeUserAgent(userAgentString)
        }
        // 쇼핑몰이 앱 WebView임을 알아보는 X-Requested-With 헤더를 끈다(지원하는 WebView에서만)
        if (WebViewFeature.isFeatureSupported(WebViewFeature.REQUESTED_WITH_HEADER_ALLOW_LIST)) {
            WebSettingsCompat.setRequestedWithHeaderOriginAllowList(wv.settings, emptySet())
        }
        CookieManager.getInstance().setAcceptThirdPartyCookies(wv, true)
        wv.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                when (val n = PageRules.navigation(request.url.toString())) {
                    PageRules.Navigation.Allow -> false
                    PageRules.Navigation.Block -> true
                    is PageRules.Navigation.Redirect -> {
                        view.loadUrl(n.url)
                        true
                    }
                }
        }
        container.addView(wv, 0, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        webView = wv
        return wv
    }

    private suspend fun evaluate(wv: WebView, script: String): PageReadResult.Digest? {
        // 페이지가 넘어가는 중이면 답이 안 올 수 있어서 시간을 제한한다
        val raw = withTimeoutOrNull(EVAL_TIMEOUT_MS) {
            suspendCancellableCoroutine { cont -> wv.evaluateJavascript(script) { if (cont.isActive) cont.resume(it) } }
        }
        if (raw == null || raw == "null") return null
        return try {
            val obj = json.parseToJsonElement(json.decodeFromString<String>(raw)).jsonObject
            val sig = obj["signals"]!!.jsonObject
            val html = obj["html"]!!.jsonPrimitive.content
            PageReadResult.Digest(
                PageDigest(obj["finalUrl"]!!.jsonPrimitive.content, html.take(PageRules.MAX_HTML_CHARS)),
                PageSignals(
                    jsonLdProduct = sig["jsonLdProduct"]!!.jsonPrimitive.boolean,
                    ogTitle = sig["ogTitle"]!!.jsonPrimitive.boolean,
                    price = sig["price"]!!.jsonPrimitive.boolean,
                    textLength = sig["textLength"]!!.jsonPrimitive.int,
                    title = sig["title"]!!.jsonPrimitive.content,
                ),
            )
        } catch (e: Exception) {
            ScrapLog.w("[page] 단서 해석 실패", e)
            null
        }
    }

    private fun capture(wv: WebView): ByteArray? {
        if (wv.width <= 0 || wv.height <= 0) return null
        return try {
            val bitmap = Bitmap.createBitmap(wv.width, wv.height, Bitmap.Config.ARGB_8888)
            wv.draw(Canvas(bitmap))
            ImageCompressor.compress(bitmap)
        } catch (e: Exception) {
            ScrapLog.w("[page] 캡처 실패", e)
            null
        }
    }

    private fun elapsed(started: Long) = SystemClock.elapsedRealtime() - started

    private companion object {
        const val EVAL_TIMEOUT_MS = 2_000L
        /** 캡처 전에 사진이 뜰 시간 */
        const val CAPTURE_IMAGE_WAIT_MS = 1_500L
    }

    private fun log(url: String, what: String, d: PageReadResult.Digest, started: Long) {
        val host = runCatching { java.net.URI(d.digest.finalUrl).host }.getOrNull()
        ScrapLog.i("[page] $what host=$host ${d.signals} html=${d.digest.html.length / 1024}KB (${elapsed(started)}ms) from=${java.net.URI(url).host}")
    }
}
