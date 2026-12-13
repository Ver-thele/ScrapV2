package app.pulsescrap.android.watch

import android.content.Context

/** SPEC §14 SHOT 설정. mode: ask = 올리기 전에 알림으로 묻기(기본), auto = 바로 올리기. */
data class WatchSettings(
    val enabled: Boolean = false,
    val mode: Mode = Mode.ASK,
    val packages: Set<String> = emptySet(),
    /** 진단(G1-c): 올리지 않고 감지·판정만 로그로 남긴다 */
    val probe: Boolean = false,
) {
    enum class Mode(val wire: String) {
        ASK("ask"), AUTO("auto");
        companion object { fun of(wire: String?) = entries.firstOrNull { it.wire == wire } ?: ASK }
    }
}

/** 작은 값이라 SharedPreferences로 충분하다. 처리한 이미지 id와 기준 시각(켠 시각 이전 스크린샷은 올리지 않는다)도 둔다. */
class WatchSettingsStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("watch", Context.MODE_PRIVATE)

    fun load() = WatchSettings(
        enabled = prefs.getBoolean(K_ENABLED, false),
        mode = WatchSettings.Mode.of(prefs.getString(K_MODE, null)),
        packages = prefs.getStringSet(K_PACKAGES, emptySet())!!.toSet(),
        probe = prefs.getBoolean(K_PROBE, false),
    )

    /** 아직 앱을 고른 적이 없으면 defaults(설치된 쇼핑 앱)로 채운다. 저장은 사용자가 바꿀 때 한다. */
    fun loadOrDefault(defaults: () -> Set<String>): WatchSettings {
        val s = load()
        return if (prefs.contains(K_PACKAGES)) s else s.copy(packages = defaults())
    }

    fun save(s: WatchSettings) {
        val wasActive = load().let { it.enabled || it.probe }
        prefs.edit()
            .putBoolean(K_ENABLED, s.enabled)
            .putString(K_MODE, s.mode.wire)
            .putStringSet(K_PACKAGES, s.packages)
            .putBoolean(K_PROBE, s.probe)
            .apply {
                // 새로 켤 때 기준 시각을 지금으로: 예전 스크린샷을 한꺼번에 올리지 않는다
                if (!wasActive && (s.enabled || s.probe)) putLong(K_SINCE, System.currentTimeMillis() / 1000)
            }
            .apply()
    }

    /** 이 시각(초) 이후에 추가된 이미지만 본다 */
    var sinceSec: Long
        get() = prefs.getLong(K_SINCE, System.currentTimeMillis() / 1000)
        set(v) = prefs.edit().putLong(K_SINCE, v).apply()

    fun isProcessed(id: Long) = prefs.getString(K_DONE, "")!!.split(',').contains(id.toString())

    fun markProcessed(id: Long) {
        val ids = (prefs.getString(K_DONE, "")!!.split(',').filter { it.isNotBlank() } + id.toString()).takeLast(100)
        prefs.edit().putString(K_DONE, ids.joinToString(",")).apply()
    }

    private companion object {
        const val K_ENABLED = "enabled"
        const val K_MODE = "mode"
        const val K_PACKAGES = "packages"
        const val K_PROBE = "probe"
        const val K_SINCE = "since_sec"
        const val K_DONE = "processed_ids"
    }
}
