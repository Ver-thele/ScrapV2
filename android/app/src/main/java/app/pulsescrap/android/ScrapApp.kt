package app.pulsescrap.android

import android.app.Application
import app.pulsescrap.android.core.Notifier
import app.pulsescrap.android.watch.ScreenshotJobService
import app.pulsescrap.android.watch.WatchSettingsStore

class ScrapApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Notifier.createChannels(this)
        // 감시를 켜 둔 상태면 앱이 새로 뜰 때마다 콘텐츠 트리거를 다시 건다(등록은 멱등)
        if (WatchSettingsStore(this).load().enabled) ScreenshotJobService.schedule(this)
    }
}
