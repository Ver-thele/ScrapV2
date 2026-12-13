package app.pulsescrap.android.watch

import app.pulsescrap.android.core.ScrapLog

/** 고른 앱의 스크린샷을 어떻게 할지(A2에서 물어보기 알림·바로 올리기를 붙인다). */
object ScreenshotActions {
    suspend fun onMatched(shot: ScreenshotScanner.Shot, packageName: String, settings: WatchSettings) {
        ScrapLog.i("[shot] 고른 앱($packageName) 스크린샷 id=${shot.id} mode=${settings.mode.wire}")
    }
}
