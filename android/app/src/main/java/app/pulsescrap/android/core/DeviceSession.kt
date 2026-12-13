package app.pulsescrap.android.core

import android.webkit.CookieManager

/**
 * SPEC §14 NAT-2 웹앱과 같은 저장함: 기기 코드는 웹앱이 발급한 sid 쿠키다(SPEC §4, 방식은 바꾸지 않는다).
 * 앱 WebView의 쿠키 저장소가 정본이라, 이어 쓰기(/link)로 쿠키가 바뀌면 네이티브 요청도 바로 따라간다.
 * 값은 로그·알림·오류 문장에 남기지 않는다.
 */
object DeviceSession {
    private val UUID = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")

    fun sid(): String? = try {
        parseSid(CookieManager.getInstance().getCookie(AppConfig.baseUrl))
    } catch (e: Exception) {
        ScrapLog.w("[session] 쿠키를 읽지 못했어요", e)
        null
    }

    /** "a=1; sid=<uuid>; b=2" → uuid. 형식이 틀리면 null. */
    fun parseSid(cookieHeader: String?): String? =
        cookieHeader
            ?.split(';')
            ?.map { it.trim() }
            ?.firstOrNull { it.startsWith("sid=") }
            ?.removePrefix("sid=")
            ?.takeIf { UUID.matches(it) }
}
