package app.pulsescrap.android.core

import android.net.Uri
import app.pulsescrap.android.BuildConfig

/** SPEC §14: 앱이 붙는 웹앱 주소와 UA 꼬리. */
object AppConfig {
    val baseUrl: String = BuildConfig.BASE_URL.trimEnd('/')
    val origin: String = Uri.parse(baseUrl).let { "${it.scheme}://${it.authority}" }

    /** 서버가 앱 안 WebView인지 알 수 있게 붙인다(SSR에서 PWA 안내를 숨기는 등). 기능 호출은 브리지로 한다. */
    val userAgentSuffix: String = "ScrapAndroid/${BuildConfig.VERSION_NAME}"

    fun url(path: String): String = baseUrl + (if (path.startsWith("/")) path else "/$path")

    fun isOwnOrigin(url: String?): Boolean {
        if (url == null) return false
        val u = Uri.parse(url)
        return "${u.scheme}://${u.authority}".equals(origin, ignoreCase = true)
    }
}
