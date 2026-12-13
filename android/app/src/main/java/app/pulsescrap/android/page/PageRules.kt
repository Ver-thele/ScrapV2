package app.pulsescrap.android.page

import java.net.URLDecoder

/** 기기에서 읽기의 순수 규칙(단위 테스트 대상). */
object PageRules {
    /** 숨김 WebView 전체 제한 시간. 넘으면 화면 캡처로 넘긴다. */
    const val TIMEOUT_MS = 20_000L
    const val POLL_MS = 1_000L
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
