package app.pulsescrap.android.watch

import android.content.Context
import app.pulsescrap.android.apps.InstalledApps
import app.pulsescrap.android.core.ScrapLog

/**
 * SPEC §14 SHOT: 새 스크린샷마다 "찍은 순간 앞에 있던 앱"을 판정하고, 고른 앱이면 처리한다.
 * 판정: ① 사용 정보 접근(UsageStats) ② 없거나 모르면 삼성 파일 이름의 앱 이름.
 */
class ScreenshotProcessor(
    private val context: Context,
    private val store: WatchSettingsStore = WatchSettingsStore(context),
    private val onMatched: suspend (ScreenshotScanner.Shot, String, WatchSettings) -> Unit = { _, _, _ -> },
) {
    data class Verdict(val packageName: String?, val via: String)

    suspend fun processNew() {
        val settings = store.load()
        if (!settings.enabled && !settings.probe) return
        if (Permissions.media(context) != Permissions.Media.GRANTED) {
            ScrapLog.i("[shot] 사진 전체 접근이 없어 새 스크린샷을 볼 수 없어요(${Permissions.media(context)})")
            return
        }
        // 몇 초 전 것까지 다시 본다(저장이 끝나기 전에 깨는 경우). 처리한 id는 건너뛴다.
        val shots = ScreenshotScanner.newShots(context, store.sinceSec - 5)
        for (shot in shots) {
            if (store.isProcessed(shot.id)) continue
            store.markProcessed(shot.id)
            val verdict = verdict(shot, settings)
            val matched = verdict.packageName != null && verdict.packageName in settings.packages
            ScrapLog.i("[shot] id=${shot.id} name=${shot.displayName} app=${verdict.packageName} via=${verdict.via} matched=$matched probe=${settings.probe}")
            if (matched && settings.enabled) onMatched(shot, verdict.packageName!!, settings)
        }
        shots.maxOfOrNull { it.takenAtMs / 1000 }?.let { if (it > store.sinceSec) store.sinceSec = it }
    }

    fun verdict(shot: ScreenshotScanner.Shot, settings: WatchSettings): Verdict {
        if (Permissions.usageAccess(context)) {
            val events = UsageEventsSource.events(
                context,
                shot.takenAtMs - ForegroundAppResolver.LOOKBACK_MS,
                shot.takenAtMs + ForegroundAppResolver.AFTER_TOLERANCE_MS + 1_000,
            )
            val ignore = setOf(context.packageName) + InstalledApps.launcherPackages(context)
            ForegroundAppResolver.resolve(events, shot.takenAtMs, ignore)?.let { return Verdict(it, "usage") }
        }
        val labels = InstalledApps.labels(context, if (settings.probe && settings.packages.isEmpty()) null else settings.packages)
        return Verdict(FilenameAppMatcher.match(shot.displayName, labels), "filename")
    }
}
