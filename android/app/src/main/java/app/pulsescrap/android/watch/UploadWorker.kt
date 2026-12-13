package app.pulsescrap.android.watch

import android.content.Context
import android.net.Uri
import androidx.core.app.NotificationCompat
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.ForegroundInfo
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.OutOfQuotaPolicy
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import app.pulsescrap.android.core.AddOutcome
import app.pulsescrap.android.core.IngestPipeline
import app.pulsescrap.android.core.Notifier
import app.pulsescrap.android.core.ScrapLog

/** SHOT-4 스크린샷 올리기. 앱이 꺼져 있어도 끝까지 가도록 WorkManager(가능하면 expedited)로 돈다. */
class UploadWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    private val notificationId get() = inputData.getInt(K_NOTIFICATION_ID, 0)

    override suspend fun doWork(): Result {
        val ctx = applicationContext
        val uri = inputData.getString(K_URI)?.let(Uri::parse) ?: return Result.failure()
        val auto = inputData.getBoolean(K_AUTO, false)
        Notifier.notify(ctx, notificationId, progress(ctx))
        val bytes = try {
            ctx.contentResolver.openInputStream(uri)?.use { it.readBytes() }
        } catch (e: Exception) {
            ScrapLog.w("[shot] 스크린샷을 읽지 못했어요", e)
            null
        }
        val outcome = if (bytes == null) AddOutcome.Failed("스크린샷을 읽지 못했어요. 지워졌는지 확인해 주세요.", 0) else IngestPipeline().ingestImage(bytes) {}
        ScrapLog.i("[shot] 결과 ${outcome.javaClass.simpleName} auto=$auto")
        val actions = if (auto && outcome is AddOutcome.Added) {
            listOf(NotificationCompat.Action(0, "되돌리기", PromptReceiver.undo(ctx, notificationId, outcome.productId)))
        } else {
            emptyList()
        }
        Notifier.showOutcome(ctx, notificationId, outcome, actions)
        return Result.success()
    }

    override suspend fun getForegroundInfo() = ForegroundInfo(notificationId, progress(applicationContext).build())

    private fun progress(ctx: Context) = Notifier.base(ctx, Notifier.CHANNEL_INGEST)
        .setContentTitle(ShotPrompt.UPLOADING)
        .setProgress(0, 0, true)
        .setOngoing(true)
        .setAutoCancel(false)
        .setSilent(true)

    companion object {
        private const val K_URI = "uri"
        private const val K_AUTO = "auto"
        private const val K_NOTIFICATION_ID = "notification_id"

        fun enqueue(context: Context, shot: ScreenshotScanner.Shot, auto: Boolean) {
            val id = ShotPrompt.notificationId(shot.id)
            val req = OneTimeWorkRequestBuilder<UploadWorker>()
                .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
                .setInputData(workDataOf(K_URI to shot.uri.toString(), K_AUTO to auto, K_NOTIFICATION_ID to id))
                .build()
            // 같은 스크린샷을 두 번 누르거나 작업이 두 번 깨어나도 한 번만 올린다
            WorkManager.getInstance(context).enqueueUniqueWork("shot-${shot.id}", ExistingWorkPolicy.KEEP, req)
        }
    }
}
