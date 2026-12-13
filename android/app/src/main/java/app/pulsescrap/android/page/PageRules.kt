package app.pulsescrap.android.page

import java.net.URLDecoder

/** 기기에서 읽기의 순수 규칙(단위 테스트 대상). */
object PageRules {
    /** 숨김 WebView 전체 제한 시간. 넘으면 화면 캡처로 넘긴다. */
    const val TIMEOUT_MS = 20_000L
    /** 단서 확인 간격. JSON-LD는 첫 HTML에 있어서 짧게 자주 본다(평가 한 번은 수 ms). */
    const val POLL_MS = 300L
    /** JSON-LD 없이 본문이 계속 늘어나도 이 시간이 지나면 단서로 끝낸다 */
    const val SETTLE_LIMIT_MS = 8_000L

    /**
     * 읽기를 끝내도 되는지. JSON-LD Product와 가격이 보이면 바로 끝낸다(서버는 JSON-LD 가격을 우선한다).
     * 그렇지 않으면 상품 단서가 있고 본문이 더 늘지 않을 때(또는 SETTLE_LIMIT_MS가 지났을 때) 끝낸다.
     */
    fun isDone(s: PageSignals, previousLength: Int, elapsedMs: Long): Boolean {
        if (s.jsonLdProduct && s.price) return true
        if (!s.looksLikeProduct) return false
        return s.textLength == previousLength || elapsedMs > SETTLE_LIMIT_MS
    }
    /** 서버 한도(SPEC §9 page.html 500KB)보다 조금 작게 */
    const val MAX_HTML_CHARS = 480_000

    /**
     * 앱 WebView라는 표시를 뺀 UA. 쇼핑몰 봇 차단(Akamai 등)이 "; wv"와 "Version/4.0"으로 WebView를 알아본다.
     * 예) "...(Linux; Android 14; SM-S918N Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131 Mobile Safari/537.36"
     *   → "...(Linux; Android 14; SM-S918N Build/UP1A) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Mobile Safari/537.36"
     */
    fun browserLikeUserAgent(webViewUa: String): String =
        webViewUa.replace("; wv)", ")").replace(Regex("\\s*Version/\\d+(\\.\\d+)*"), "").replace(Regex("\\s{2,}"), " ").trim()

    sealed interface Navigation {
        data object Allow : Navigation
        data object Block : Navigation
        data class Redirect(val url: String) : Navigation
    }

    /**
     * 페이지가 앱 열기(intent://, coupang:// 등)로 넘어가려 하면 막는다. intent:// 에 브라우저 대체 주소가 있으면 그리로 간다.
     */
    fun navigation(url: String): Navigation {
        val scheme = url.substringBefore(':', "").lowercase()
        if (scheme == "http" || scheme == "https") return Navigation.Allow
        if (scheme == "intent") {
            val fallback = Regex("S\\.browser_fallback_url=([^;]+)").find(url)?.groupValues?.get(1)?.let { URLDecoder.decode(it, "UTF-8") }
            if (fallback != null && (fallback.startsWith("https://") || fallback.startsWith("http://"))) return Navigation.Redirect(fallback)
        }
        return Navigation.Block
    }
}
