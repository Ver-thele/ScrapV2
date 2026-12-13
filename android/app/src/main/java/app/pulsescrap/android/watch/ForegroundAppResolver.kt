package app.pulsescrap.android.watch

/**
 * SPEC §14 SHOT-2: 스크린샷을 찍은 순간 앞에 있던 앱(순수 함수).
 * UsageStats 이벤트에서 찍힌 시각(+여유) 이전에 마지막으로 RESUMED된 앱. 시스템 UI·캡처 도구·런처·우리 앱은 뺀다.
 * (캡처 오버레이는 액티비티가 아니어서 보통 이벤트를 남기지 않지만, 기기마다 달라서 무시 목록으로 거른다)
 */
object ForegroundAppResolver {
    enum class Type { RESUMED, PAUSED }
    data class AppEvent(val packageName: String, val timeMs: Long, val type: Type)

    /** 저장 시각이 실제 촬영보다 조금 늦게 찍히는 기기가 있어 앞뒤로 여유를 둔다. */
    const val AFTER_TOLERANCE_MS = 1_500L
    const val LOOKBACK_MS = 10 * 60_000L

    val SYSTEM_PACKAGES = setOf(
        "com.android.systemui",
        "com.samsung.android.app.smartcapture",
        "com.samsung.android.capture.screenshot",
        "com.sec.android.app.launcher",
        "com.google.android.apps.nexuslauncher",
        "com.android.launcher3",
        "android",
    )

    fun resolve(events: List<AppEvent>, shotAtMs: Long, ignore: Set<String>): String? =
        events
            .asSequence()
            .filter { it.type == Type.RESUMED && it.timeMs <= shotAtMs + AFTER_TOLERANCE_MS && it.timeMs >= shotAtMs - LOOKBACK_MS }
            .filter { it.packageName !in ignore && it.packageName !in SYSTEM_PACKAGES }
            .maxByOrNull { it.timeMs }
            ?.packageName
}
