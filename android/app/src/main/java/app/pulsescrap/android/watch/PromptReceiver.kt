package app.pulsescrap.android.watch

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import app.pulsescrap.android.core.Notifier
import app.pulsescrap.android.core.ScrapApi
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/** SHOT-4 알림 버튼: [담기]·[무시]·[되돌리기]. */
class PromptReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getIntExtra(EXTRA_NOTIFICATION_ID, 0)
        when (intent.action) {
            ACTION_ADD -> {
                val uri = intent.getStringExtra(EXTRA_URI)?.let(Uri::parse) ?: return
                val shot = ScreenshotScanner.Shot(intent.getLongExtra(EXTRA_SHOT_ID, 0), uri, null, 0, null)
                UploadWorker.enqueue(context, shot, auto = false)
            }
            ACTION_DISMISS -> Notifier.cancel(context, id)
            ACTION_UNDO -> {
                val productId = intent.getStringExtra(EXTRA_PRODUCT_ID) ?: return
                val pending = goAsync()
                CoroutineScope(Dispatchers.IO).launch {
                    try {
                        val ok = ScrapApi().moveToTrash(productId)
                        Notifier.notify(
                            context,
                            id,
                            Notifier.base(context, Notifier.CHANNEL_INGEST)
                                .setContentTitle(if (ok) ShotPrompt.UNDONE else ShotPrompt.UNDO_FAILED)
                                .setTimeoutAfter(if (ok) 4_000 else 0),
                        )
                    } finally {
                        pending.finish()
                    }
                }
            }
        }
    }

    companion object {
        const val ACTION_ADD = "app.pulsescrap.android.shot.ADD"
        const val ACTION_DISMISS = "app.pulsescrap.android.shot.DISMISS"
        const val ACTION_UNDO = "app.pulsescrap.android.shot.UNDO"
        const val EXTRA_NOTIFICATION_ID = "notification_id"
        const val EXTRA_SHOT_ID = "shot_id"
        const val EXTRA_URI = "uri"
        const val EXTRA_PRODUCT_ID = "product_id"

        fun intent(context: Context, action: String, notificationId: Int, shot: ScreenshotScanner.Shot): PendingIntent =
            broadcast(context, action, notificationId, Intent(context, PromptReceiver::class.java).withShot(shot))

        fun undo(context: Context, notificationId: Int, productId: String): PendingIntent =
            broadcast(context, ACTION_UNDO, notificationId, Intent(context, PromptReceiver::class.java).putExtra(EXTRA_PRODUCT_ID, productId))

        private fun broadcast(context: Context, action: String, notificationId: Int, base: Intent): PendingIntent {
            val i = base.setAction(action).putExtra(EXTRA_NOTIFICATION_ID, notificationId)
            // 요청 코드를 버튼마다 다르게: 같은 알림의 [담기]·[무시]가 서로 덮어쓰지 않게
            return PendingIntent.getBroadcast(context, notificationId * 4 + listOf(ACTION_ADD, ACTION_DISMISS, ACTION_UNDO).indexOf(action), i, PENDING_FLAGS)
        }
    }
}
