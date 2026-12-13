package app.pulsescrap.android.core

import android.util.Log

/**
 * 앱 로그. adb logcat -s ScrapApp 으로 본다.
 * 기기 코드(sid)·쿠키 값은 절대 넘기지 않는다(CLAUDE.md 비밀값). "있음/없음"만 남긴다.
 */
object ScrapLog {
    const val TAG = "ScrapApp"
    fun i(msg: String) { Log.i(TAG, msg) }
    fun w(msg: String, e: Throwable? = null) { Log.w(TAG, if (e == null) msg else "$msg (${e.javaClass.simpleName})") }
}
