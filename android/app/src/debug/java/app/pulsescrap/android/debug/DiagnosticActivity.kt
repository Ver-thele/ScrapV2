package app.pulsescrap.android.debug

import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.unit.dp
import androidx.lifecycle.lifecycleScope
import app.pulsescrap.android.core.AddOutcome
import app.pulsescrap.android.core.DeviceSession
import app.pulsescrap.android.core.ScrapApi
import app.pulsescrap.android.core.ScrapLog
import app.pulsescrap.android.page.PageReadResult
import app.pulsescrap.android.page.WebViewPageReader
import app.pulsescrap.android.ui.theme.ScrapTheme
import app.pulsescrap.android.watch.Permissions
import app.pulsescrap.android.watch.ScreenshotJobService
import app.pulsescrap.android.watch.WatchSettingsStore
import kotlinx.coroutines.launch

/**
 * 디버그 전용 G1 검증 화면. 화면 버튼이나 adb 인텐트로 돌린다. 결과는 화면과 logcat(ScrapApp)에 남긴다.
 *   adb shell am start -n app.pulsescrap.android/.debug.DiagnosticActivity --es probe session
 *   adb shell am start -n app.pulsescrap.android/.debug.DiagnosticActivity --es probe page --es url "https://..." [--ez send true]
 *   adb shell am start -n app.pulsescrap.android/.debug.DiagnosticActivity --es probe watch [--es packages com.coupang.mobile]
 * 기기 코드 값은 찍지 않는다.
 */
class DiagnosticActivity : ComponentActivity() {
    private val lines = mutableStateListOf<String>()
    private lateinit var container: FrameLayout
    private var reader: WebViewPageReader? = null
    private val api = ScrapApi()

    private val askMedia = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        log("[perm] 사진: ${Permissions.media(this)}")
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        container = FrameLayout(this)
        val ui = ComposeView(this).apply {
            setContent {
                ScrapTheme {
                    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).safeDrawingPadding().padding(16.dp)) {
                        Text("스크랩 진단 (G1)", style = MaterialTheme.typography.titleLarge)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(onClick = { probeSession() }) { Text("a 세션") }
                            Button(onClick = { probePage("https://link.coupang.com/a/", false) }) { Text("b 쿠팡") }
                            Button(onClick = { probeWatch(null) }) { Text("c 감시") }
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(onClick = { askMedia.launch(Permissions.mediaPermissions() + notificationPerm()) }) { Text("사진·알림 권한") }
                            Button(onClick = { startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) }) { Text("사용 정보") }
                        }
                        LazyColumn(Modifier.padding(top = 12.dp)) {
                            items(lines) { Text(it, style = MaterialTheme.typography.bodySmall) }
                        }
                    }
                }
            }
        }
        container.addView(ui)
        setContentView(container)
        handle(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handle(intent)
    }

    override fun onDestroy() {
        reader?.destroy()
        super.onDestroy()
    }

    private fun notificationPerm() = if (android.os.Build.VERSION.SDK_INT >= 33) arrayOf(android.Manifest.permission.POST_NOTIFICATIONS) else emptyArray()

    private fun handle(intent: Intent?) {
        when (intent?.getStringExtra("probe")) {
            "session" -> probeSession()
            "page" -> intent.getStringExtra("url")?.let { probePage(it, intent.getBooleanExtra("send", false)) }
            "watch" -> probeWatch(intent.getStringExtra("packages"))
            "perm" -> log("[perm] 사진=${Permissions.media(this)} 사용정보=${Permissions.usageAccess(this)} 알림=${Permissions.notifications(this)}")
        }
    }

    private fun log(msg: String) {
        ScrapLog.i("[G1] $msg")
        runOnUiThread { lines.add(0, msg) }
    }

    /** G1-a: 웹앱 쿠키(sid)를 읽어 같은 저장함에 닿는지 */
    private fun probeSession() = lifecycleScope.launch {
        val has = DeviceSession.sid() != null
        log("[a] sid 쿠키 ${if (has) "있음" else "없음(앱을 한 번 열어 웹앱을 띄워 주세요)"}")
        if (has) log("[a] 이 기기 저장함 상품 수: ${api.countProducts() ?: "불러오지 못함"}")
    }

    /** G1-b: 숨김 WebView로 쇼핑몰 페이지에서 단서를 뽑는지 */
    private fun probePage(url: String, send: Boolean) = lifecycleScope.launch {
        log("[b] 읽는 중: ${java.net.URI(url).host}")
        reader?.destroy()
        val r = WebViewPageReader(this@DiagnosticActivity, container).also { reader = it }
        when (val res = r.read(url)) {
            is PageReadResult.Digest -> {
                log("[b] 단서: ${res.signals}")
                log("[b] 최종 주소 host=${java.net.URI(res.digest.finalUrl).host} html=${res.digest.html.length}자")
                val text = res.digest.html.substringAfter("<body>").replace(Regex("<[^>]+>"), " ").replace(Regex("\\s+"), " ").take(240)
                log("[b] 본문 앞부분: $text")
                if (send) log("[b] 서버로 보냄 → ${describe(api.addLink(url, res.digest))}")
            }
            is PageReadResult.Capture -> {
                log("[b] 단서 부족 → 화면 캡처 ${res.jpeg.size / 1024}KB")
                if (send) log("[b] 캡처를 스크린샷으로 보냄 → ${describe(api.addImage(res.jpeg, "image/jpeg", "page.jpg"))}")
            }
            is PageReadResult.Failed -> log("[b] 실패: ${res.reason}")
        }
        r.destroy()
    }

    /** G1-c: 스크린샷 감지 + 앞 화면 앱 판정(올리지 않고 로그만) */
    private fun probeWatch(packages: String?) {
        val store = WatchSettingsStore(this)
        val s = store.load()
        store.save(s.copy(probe = true, packages = packages?.split(',')?.map { it.trim() }?.toSet() ?: s.packages))
        ScreenshotJobService.schedule(this)
        log("[c] 감시 시작(진단). 사진=${Permissions.media(this)} 사용정보=${Permissions.usageAccess(this)} → 쇼핑 앱에서 스크린샷을 찍고 logcat [shot]을 보세요")
    }

    private fun describe(o: AddOutcome) = when (o) {
        is AddOutcome.Added -> "담음: ${o.categoryMain} · ${o.name} (${o.notice ?: "새 상품"})"
        is AddOutcome.NeedsPage -> "needs_page: ${o.message}"
        is AddOutcome.Failed -> "실패(${o.status}): ${o.message}"
    }
}
