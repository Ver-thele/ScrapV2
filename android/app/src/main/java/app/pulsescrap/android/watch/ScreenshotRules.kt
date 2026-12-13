package app.pulsescrap.android.watch

/** SPEC §14 SHOT-1: MediaStore의 새 이미지가 스크린샷인지(순수 함수). */
object ScreenshotRules {
    private val NAME_PREFIXES = listOf("screenshot", "screen_shot", "screen-shot", "스크린샷")

    /**
     * 삼성 One UI: DCIM/Screenshots/Screenshot_20241212_101010_Coupang.jpg
     * 순정(픽셀): Pictures/Screenshots/Screenshot_20241212-101010.png
     * relativePath(API 29+)나 dataPath(API 26~28, 전체 경로) 중 있는 것을 본다.
     */
    fun isScreenshot(relativePath: String?, dataPath: String?, displayName: String?): Boolean {
        val dir = (relativePath ?: dataPath?.substringBeforeLast('/', "") ?: "").lowercase()
        if (dir.split('/').any { it == "screenshots" || it == "screenshot" || it == "스크린샷" }) return true
        val name = (displayName ?: dataPath?.substringAfterLast('/') ?: "").lowercase()
        return NAME_PREFIXES.any { name.startsWith(it) }
    }
}

/** SPEC §14 SHOT-3: 삼성 스크린샷 파일 이름 끝의 앱 이름으로 앱을 찾는다(사용 정보 접근이 없을 때의 보조 수단). */
object FilenameAppMatcher {
    private val SAMSUNG = Regex("^Screenshot_\\d{8}[_-]\\d{6}_(.+)\\.(jpe?g|png|webp)$", RegexOption.IGNORE_CASE)

    fun labelOf(displayName: String?): String? = displayName?.let { SAMSUNG.find(it)?.groupValues?.get(1) }

    private fun norm(s: String) = s.lowercase().replace(Regex("[\\s._\\-]"), "")

    /** labels: 패키지 → 앱 이름(지금 언어). 이름이 정확히 같은 패키지 하나를 돌려준다. */
    fun match(displayName: String?, labels: Map<String, String>): String? {
        val label = labelOf(displayName)?.let(::norm)?.takeIf { it.isNotEmpty() } ?: return null
        val hits = labels.filterValues { norm(it) == label }.keys
        return hits.singleOrNull()
    }
}
