package app.pulsescrap.android.watch

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ScreenshotRulesTest {
    @Test fun `SHOT-1 삼성 DCIM-Screenshots 폴더는 스크린샷`() {
        assertTrue(ScreenshotRules.isScreenshot("DCIM/Screenshots/", null, "Screenshot_20241212_101010_Coupang.jpg"))
    }

    @Test fun `SHOT-1 순정 Pictures-Screenshots 폴더는 스크린샷`() {
        assertTrue(ScreenshotRules.isScreenshot("Pictures/Screenshots/", null, "Screenshot_20241212-101010.png"))
    }

    @Test fun `SHOT-1 Android 9 이하는 전체 경로로 판정`() {
        assertTrue(ScreenshotRules.isScreenshot(null, "/storage/emulated/0/DCIM/Screenshots/a.jpg", null))
    }

    @Test fun `SHOT-1 카메라 사진과 다운로드는 스크린샷이 아니다`() {
        assertFalse(ScreenshotRules.isScreenshot("DCIM/Camera/", null, "20241212_101010.jpg"))
        assertFalse(ScreenshotRules.isScreenshot("Download/", null, "product.png"))
    }

    @Test fun `SHOT-1 폴더가 달라도 이름이 스크린샷이면 스크린샷`() {
        assertTrue(ScreenshotRules.isScreenshot("Pictures/", null, "스크린샷 2024-12-12.png"))
    }
}

class FilenameAppMatcherTest {
    private val labels = mapOf("com.coupang.mobile" to "쿠팡", "com.musinsa.store" to "무신사", "com.android.chrome" to "Chrome")

    @Test fun `SHOT-3 삼성 파일 이름 끝의 앱 이름을 읽는다`() {
        assertEquals("쿠팡", FilenameAppMatcher.labelOf("Screenshot_20241212_101010_쿠팡.jpg"))
        assertEquals("com.coupang.mobile", FilenameAppMatcher.match("Screenshot_20241212_101010_쿠팡.jpg", labels))
        assertEquals("com.android.chrome", FilenameAppMatcher.match("Screenshot_20241212-101010_chrome.png", labels))
    }

    @Test fun `SHOT-3 앱 이름이 없거나 모르는 앱이면 null`() {
        assertNull(FilenameAppMatcher.match("Screenshot_20241212-101010.png", labels))
        assertNull(FilenameAppMatcher.match("Screenshot_20241212_101010_카카오톡.jpg", labels))
    }
}

class ForegroundAppResolverTest {
    private fun r(pkg: String, t: Long) = ForegroundAppResolver.AppEvent(pkg, t, ForegroundAppResolver.Type.RESUMED)
    private fun p(pkg: String, t: Long) = ForegroundAppResolver.AppEvent(pkg, t, ForegroundAppResolver.Type.PAUSED)
    private val shot = 1_000_000L

    @Test fun `SHOT-2 찍기 직전에 앞에 온 앱`() {
        val events = listOf(r("com.musinsa.store", shot - 60_000), p("com.musinsa.store", shot - 30_000), r("com.coupang.mobile", shot - 30_000))
        assertEquals("com.coupang.mobile", ForegroundAppResolver.resolve(events, shot, emptySet()))
    }

    @Test fun `SHOT-2 시스템 UI·캡처 도구·런처·우리 앱은 뺀다`() {
        val events = listOf(
            r("com.coupang.mobile", shot - 5_000),
            r("com.android.systemui", shot - 100),
            r("com.samsung.android.app.smartcapture", shot + 200),
            r("app.pulsescrap.android", shot - 50),
        )
        assertEquals("com.coupang.mobile", ForegroundAppResolver.resolve(events, shot, setOf("app.pulsescrap.android")))
    }

    @Test fun `SHOT-2 저장 시각이 조금 늦어도(1_5초 안) 그 앱으로 본다, 그 뒤에 연 앱은 아니다`() {
        val events = listOf(r("com.coupang.mobile", shot + 1_000), r("com.kakao.talk", shot + 5_000))
        assertEquals("com.coupang.mobile", ForegroundAppResolver.resolve(events, shot, emptySet()))
    }

    @Test fun `SHOT-2 이벤트가 없으면 null`() {
        assertNull(ForegroundAppResolver.resolve(emptyList(), shot, emptySet()))
    }
}
