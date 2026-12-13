package app.pulsescrap.android.watch

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context

/** UsageStatsManager → ForegroundAppResolver.AppEvent (사용 정보 접근이 있어야 한다). */
object UsageEventsSource {
    // ACTIVITY_RESUMED(29+) == MOVE_TO_FOREGROUND == 1, ACTIVITY_PAUSED == MOVE_TO_BACKGROUND == 2
    private const val RESUMED = 1
    private const val PAUSED = 2

    fun events(context: Context, fromMs: Long, toMs: Long): List<ForegroundAppResolver.AppEvent> {
        val usm = context.getSystemService(UsageStatsManager::class.java) ?: return emptyList()
        val out = mutableListOf<ForegroundAppResolver.AppEvent>()
        val it = usm.queryEvents(fromMs, toMs) ?: return emptyList()
        val e = UsageEvents.Event()
        while (it.hasNextEvent()) {
            it.getNextEvent(e)
            val type = when (e.eventType) {
                RESUMED -> ForegroundAppResolver.Type.RESUMED
                PAUSED -> ForegroundAppResolver.Type.PAUSED
                else -> null
            } ?: continue
            out += ForegroundAppResolver.AppEvent(e.packageName, e.timeStamp, type)
        }
        return out
    }
}
