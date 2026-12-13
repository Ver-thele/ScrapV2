package app.pulsescrap.android.core

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import app.pulsescrap.android.R
import app.pulsescrap.android.shell.MainActivity

/** 앱 알림(로컬 알림. 서버 푸시는 없다, SPEC §13). 문장은 해요체. */
object Notifier {
    const val CHANNEL_INGEST = "ingest"
    const val CHANNEL_SCREENSHOT = "screenshot"

    fun createChannels(context: Context) {
        val nm = context.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL_INGEST, context.getString(R.string.channel_ingest), NotificationManager.IMPORTANCE_DEFAULT),
        )
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL_SCREENSHOT, context.getString(R.string.channel_screenshot), NotificationManager.IMPORTANCE_HIGH),
        )
    }

    fun canNotify(context: Context): Boolean {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return false
        return NotificationManagerCompat.from(context).areNotificationsEnabled()
    }

    /** 앱을 열고 웹앱의 path로 간다(예: /saved/상의). */
    fun openAppIntent(context: Context, path: String, requestCode: Int): PendingIntent {
        val intent = Intent(context, MainActivity::class.java)
            .setAction(Intent.ACTION_VIEW)
            .putExtra(MainActivity.EXTRA_PATH, path)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        return PendingIntent.getActivity(context, requestCode, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }

    fun folderPath(categoryMain: String): String = "/saved/" + Uri.encode(categoryMain)

    fun base(context: Context, channel: String): NotificationCompat.Builder =
        NotificationCompat.Builder(context, channel)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(ContextCompat.getColor(context, R.color.scrap_primary))
            .setAutoCancel(true)

    @Suppress("MissingPermission")
    fun notify(context: Context, id: Int, builder: NotificationCompat.Builder) {
        if (!canNotify(context)) return
        NotificationManagerCompat.from(context).notify(id, builder.build())
    }

    fun cancel(context: Context, id: Int) = NotificationManagerCompat.from(context).cancel(id)

    /** 담기 결과. actions는 [되돌리기] 같은 추가 버튼. */
    fun showOutcome(context: Context, id: Int, outcome: AddOutcome, actions: List<NotificationCompat.Action> = emptyList()) {
        val b = when (outcome) {
            is AddOutcome.Added -> base(context, CHANNEL_INGEST)
                .setContentTitle(ApiParsing.successMessage(outcome))
                .setContentText(outcome.name)
                .setContentIntent(openAppIntent(context, folderPath(outcome.categoryMain), id))
            is AddOutcome.NeedsPage -> base(context, CHANNEL_INGEST)
                .setContentTitle("담지 못했어요")
                .setContentText(outcome.message)
                .setStyle(NotificationCompat.BigTextStyle().bigText(outcome.message))
                .setPriority(NotificationCompat.PRIORITY_LOW)
            is AddOutcome.Failed -> base(context, CHANNEL_INGEST)
                .setContentTitle("담지 못했어요")
                .setContentText(outcome.message)
                .setStyle(NotificationCompat.BigTextStyle().bigText(outcome.message))
                .setPriority(NotificationCompat.PRIORITY_LOW)
        }
        actions.forEach { b.addAction(it) }
        notify(context, id, b)
    }
}
