package app.pulsescrap.android.core

/** 앱 밖(공유·스크린샷)에서 상품이 바뀐 시각. 앱 셸이 다시 앞으로 올 때 이걸 보고 웹 화면을 새로 고친다. */
object ProductEvents {
    @Volatile
    var changedAt: Long = 0L
        private set

    fun markChanged() {
        changedAt = System.currentTimeMillis()
    }
}
