package app.pulsescrap.android.watch

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.provider.MediaStore
import app.pulsescrap.android.core.ScrapLog
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * SPEC §14 SHOT-1: MediaStore 이미지가 바뀌면 시스템이 앱을 깨운다(앱이 꺼져 있어도). 콘텐츠 트리거 작업은
 * 한 번 돌면 끝나서 매번 다시 건다. 재부팅하면 BootReceiver가 다시 건다(콘텐츠 트리거는 persist가 안 된다).
 */
class ScreenshotJobService : JobService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onStartJob(params: JobParameters): Boolean {
        scope.launch {
            try {
                ScreenshotProcessor(applicationContext, onMatched = { shot, pkg, s -> ScreenshotActions.onMatched(applicationContext, shot, pkg, s) }).processNew()
            } catch (e: Exception) {
                ScrapLog.w("[shot] 처리 실패", e)
            } finally {
                schedule(applicationContext)
                jobFinished(params, false)
            }
        }
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean = true

    companion object {
        private const val JOB_ID = 4201

        fun schedule(context: Context) {
            val s = WatchSettingsStore(context).load()
            val js = context.getSystemService(JobScheduler::class.java)
            if (!s.enabled && !s.probe) {
                js.cancel(JOB_ID)
                return
            }
            val job = JobInfo.Builder(JOB_ID, ComponentName(context, ScreenshotJobService::class.java))
                .addTriggerContentUri(
                    JobInfo.TriggerContentUri(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, JobInfo.TriggerContentUri.FLAG_NOTIFY_FOR_DESCENDANTS),
                )
                .setTriggerContentUpdateDelay(300)
                .setTriggerContentMaxDelay(1_500)
                .build()
            val r = js.schedule(job)
            if (r != JobScheduler.RESULT_SUCCESS) ScrapLog.w("[shot] 감시 등록 실패")
        }
    }
}
