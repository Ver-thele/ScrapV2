package app.pulsescrap.android.watch

/** SHOT-4 알림 문장과 id(순수 함수). */
object ShotPrompt {
    const val ID_BASE = 20_000
    const val ID_RANGE = 10_000

    fun notificationId(shotId: Long): Int = ID_BASE + (shotId % ID_RANGE).toInt()

    fun askTitle(appLabel: String?): String = if (appLabel.isNullOrBlank()) "스크린샷을 담을까요?" else "${appLabel}에서 찍은 스크린샷을 담을까요?"

    const val ASK_TEXT = "담으면 스크린샷에서 상품 정보를 읽어 저장함에 넣어요."
    const val UPLOADING = "스크린샷을 담는 중이에요"
    const val UNDONE = "휴지통으로 옮겼어요"
    const val UNDO_FAILED = "되돌리지 못했어요. 앱에서 직접 지워 주세요."
}
