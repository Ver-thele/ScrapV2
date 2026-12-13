package app.pulsescrap.android.bridge

import android.content.Context
import app.pulsescrap.android.BuildConfig
import app.pulsescrap.android.apps.InstalledApps
import app.pulsescrap.android.core.AddOutcome
import app.pulsescrap.android.core.ApiParsing
import app.pulsescrap.android.core.IngestPipeline
import app.pulsescrap.android.core.ScrapLog
import app.pulsescrap.android.page.PageReader
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.withContext
import kotlinx.coroutines.sync.withLock
import app.pulsescrap.android.watch.Permissions
import app.pulsescrap.android.watch.ScreenshotJobService
import app.pulsescrap.android.watch.WatchSettings
import app.pulsescrap.android.watch.WatchSettingsStore

/** 권한 창·설정 화면은 화면(Activity)만 띄울 수 있어서 MainActivity가 맡는다. */
fun interface PermissionRequester {
    suspend fun request(kind: String)
}

/**
 * @param newPageReader 숨은 WebView 읽기 도구를 만든다(화면에 붙어야 해서 MainActivity가 만든다). PAGE-6.
 */
class AndroidBridgeBackend(
    context: Context,
    private val requester: PermissionRequester,
    private val newPageReader: () -> PageReader,
) : BridgeBackend {
    private val ctx = context.applicationContext
    private val store = WatchSettingsStore(ctx)
    /** 아이콘 만들기는 느려서 한 번만 */
    private var appsCache: List<BridgeApp>? = null

    override fun info() = BridgeInfo(appVersion = BuildConfig.VERSION_NAME)

    override fun permissions() = BridgePermissions(
        media = Permissions.media(ctx).wire,
        usage = Permissions.usageAccess(ctx),
        notifications = Permissions.notifications(ctx),
    )

    override suspend fun requestPermission(kind: String): BridgePermissions {
        requester.request(kind)
        return permissions()
    }

    override fun watchSettings(): BridgeWatchSettings {
        // 처음이면 설치된 알려진 쇼핑 앱을 미리 골라 둔다
        val s = store.loadOrDefault { InstalledApps.list(ctx).filter { it.shopping }.map { it.packageName }.toSet() }
        return BridgeWatchSettings(s.enabled, s.mode.wire, s.packages.sorted())
    }

    override fun setWatchSettings(s: BridgeWatchSettings): BridgeWatchSettings {
        // 진단(probe)은 실제 설정을 고르면 끈다
        store.save(WatchSettings(enabled = s.enabled, mode = WatchSettings.Mode.of(s.mode), packages = s.packages.toSet(), probe = false))
        ScreenshotJobService.schedule(ctx)
        return watchSettings()
    }

    /** 기기 읽기는 숨은 WebView 하나로 한 번에 하나씩 */
    private val reading = Mutex()

    override suspend fun addLink(url: String): BridgeAddLinkResult = reading.withLock {
        val reader = newPageReader()
        try {
            val pipeline = IngestPipeline()
            val outcome = pipeline.ingestNeedsPage(url, reader) {}
            ScrapLog.i("[input] 결과 ${outcome.javaClass.simpleName} ${pipeline.lastTimings}" + if (outcome is AddOutcome.Failed) " msg=${outcome.message}" else "")
            when (outcome) {
                is AddOutcome.Added -> outcome.response?.let { BridgeAddLinkResult.added(it) } ?: BridgeAddLinkResult.failed(ApiParsing.GENERIC_ERROR)
                is AddOutcome.NeedsPage -> BridgeAddLinkResult.failed(outcome.message)
                is AddOutcome.Failed -> BridgeAddLinkResult.failed(outcome.message)
            }
        } finally {
            // WebView는 메인 스레드에서만 만지고 지운다
            withContext(NonCancellable + Dispatchers.Main) { reader.destroy() }
        }
    }

    override fun listApps(): List<BridgeApp> = appsCache ?: InstalledApps.list(ctx)
        .map { BridgeApp(it.packageName, it.label, it.shopping, InstalledApps.iconDataUrl(ctx, it.packageName)) }
        .also { appsCache = it }
}
