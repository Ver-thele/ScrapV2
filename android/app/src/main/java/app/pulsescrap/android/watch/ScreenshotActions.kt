package app.pulsescrap.android.watch

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.util.Size
import androidx.core.app.NotificationCompat
import app.pulsescrap.android.apps.InstalledApps
import app.pulsescrap.android.core.Notifier
import app.pulsescrap.android.core.ScrapLog

/**
 * SPEC §14.2 SHOT-4 고른 앱의 스크린샷을 찾았을 때.
 * ask(기본): 썸네일 알림으로 묻고 [담기]를 눌러야 올린다. auto: 바로 올리고 결과 알림에 [되돌리기].
 */
object ScreenshotActions {
    suspend fun onMatched(context: Context, shot: ScreenshotScanner.Shot, packageName: String, settings: WatchSettings) {
        ScrapLog.i("[shot] 고른 앱($packageName) 스크린샷 id=${shot.id} mode=${settings.mode.wire}")
        when (settings.mode) {
            WatchSettings.Mode.AUTO -> UploadWorker.enqueue(context, shot, auto = true)
            WatchSettings.Mode.ASK -> ask(context, shot, packageName)
        }
    }

    private fun ask(context: Context, shot: ScreenshotScanner.Shot, packageName: String) {
        val id = ShotPrompt.notificationId(shot.id)
        val label = InstalledApps.labels(context, setOf(packageName))[packageName]
        val thumb = thumbnail(context, shot)
        val b = Notifier.base(context, Notifier.CHANNEL_SCREENSHOT)
            .setContentTitle(ShotPrompt.askTitle(label))
            .setContentText(ShotPrompt.ASK_TEXT)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_RECOMMENDATION)
            .addAction(0, "담기", PromptReceiver.intent(context, PromptReceiver.ACTION_ADD, id, shot))
            .addAction(0, "무시", PromptReceiver.intent(context, PromptReceiver.ACTION_DISMISS, id, shot))
        if (thumb != null) {
            b.setLargeIcon(thumb).setStyle(NotificationCompat.BigPictureStyle().bigPicture(thumb).bigLargeIcon(null as Bitmap?))
        }
        Notifier.notify(context, id, b)
    }

    private fun thumbnail(context: Context, shot: ScreenshotScanner.Shot): Bitmap? = try {
        if (Build.VERSION.SDK_INT >= 29) {
            context.contentResolver.loadThumbnail(shot.uri, Size(720, 720), null)
        } else {
            context.contentResolver.openInputStream(shot.uri)?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = 4 }) }
        }
    } catch (e: Exception) {
        ScrapLog.w("[shot] 썸네일을 만들지 못했어요", e)
        null
    }

}

internal const val PENDING_FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

internal fun Intent.withShot(shot: ScreenshotScanner.Shot): Intent = putExtra(PromptReceiver.EXTRA_SHOT_ID, shot.id).putExtra(PromptReceiver.EXTRA_URI, shot.uri.toString())
