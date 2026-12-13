package app.pulsescrap.android.watch

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

class ShotPromptTest {
    @Test
    fun `SHOT-4 물어보기 알림 제목에 찍은 앱 이름`() {
        assertEquals("쿠팡에서 찍은 스크린샷을 담을까요?", ShotPrompt.askTitle("쿠팡"))
        assertEquals("스크린샷을 담을까요?", ShotPrompt.askTitle(null))
    }

    @Test
    fun `SHOT-4 스크린샷마다 알림 id가 다르고 공유 알림 id와 겹치지 않는다`() {
        val a = ShotPrompt.notificationId(27666)
        assertNotEquals(a, ShotPrompt.notificationId(27667))
        assert(a in ShotPrompt.ID_BASE until ShotPrompt.ID_BASE + ShotPrompt.ID_RANGE)
        assertNotEquals(7001, a)
    }
}
