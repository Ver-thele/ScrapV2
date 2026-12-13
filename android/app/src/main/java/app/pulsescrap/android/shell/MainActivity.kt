package app.pulsescrap.android.shell

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import app.pulsescrap.android.bridge.AndroidBridgeBackend
import app.pulsescrap.android.bridge.NativeBridge
import app.pulsescrap.android.bridge.PermissionRequester
import app.pulsescrap.android.page.WebViewPageReader
import app.pulsescrap.android.watch.Permissions
import android.Manifest
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import app.pulsescrap.android.core.AppConfig
import app.pulsescrap.android.core.ProductEvents
import app.pulsescrap.android.core.ScrapLog

/**
 * SPEC §14 NAT-1 앱 셸: 웹앱 화면을 그대로 띄운다(하이브리드). 디자인 언어는 웹이 정본이고,
 * UI를 바꾸려면 웹만 고치면 된다. 네이티브 기능은 NativeBridge로만 웹에 연다(우리 origin 한정).
 */
class MainActivity : ComponentActivity(), PermissionRequester {
    private lateinit var webView: WebView
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var seenChangesAt = System.currentTimeMillis()

    private val fileChooser = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        fileCallback?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r.resultCode, r.data))
        fileCallback = null
    }

    private var permissionResult: CompletableDeferred<Unit>? = null
    private val permissionLauncher = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        permissionResult?.complete(Unit)
        permissionResult = null
    }

    /**
     * SHOT-5 웹 설정 카드의 [허용하기]. 시스템 창을 띄우고 닫힐 때까지 기다린다.
     * 다시 묻지 않음 상태라 창이 바로 닫히면 앱 설정 화면을 연다. 사용 정보 접근은 설정 화면뿐이다(돌아오면 웹이 다시 읽는다).
     */
    override suspend fun request(kind: String) = withContext(Dispatchers.Main) {
        val perms = when (kind) {
            "media" -> Permissions.mediaPermissions()
            "notifications" -> if (Build.VERSION.SDK_INT >= 33) arrayOf(Manifest.permission.POST_NOTIFICATIONS) else null
            else -> null
        }
        when {
            kind == "usage" -> openSettings(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, Uri.parse("package:$packageName")), Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
            perms == null -> openSettings(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName), appDetails())
            else -> {
                val started = SystemClock.elapsedRealtime()
                val done = CompletableDeferred<Unit>().also { permissionResult = it }
                permissionLauncher.launch(perms)
                done.await()
                val stillMissing = if (kind == "media") Permissions.media(this@MainActivity) != Permissions.Media.GRANTED else !Permissions.notifications(this@MainActivity)
                if (stillMissing && SystemClock.elapsedRealtime() - started < INSTANT_DENY_MS) openSettings(appDetails(), null)
            }
        }
    }

    private fun appDetails() = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))

    private fun openSettings(intent: Intent, fallback: Intent?) {
        try {
            startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            fallback?.let { runCatching { startActivity(it) } }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // 웹 화면은 밝은 바탕 하나뿐이라, 기기가 다크 모드여도 시스템 바 아이콘을 어둡게 둔다
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT),
        )

        val root = FrameLayout(this)
        // PAGE-6: 앱 입력창 링크를 읽는 숨은 WebView 자리. 웹 화면 뒤에 깔아 보이지 않게 한다(PAGE-3).
        val pageHost = FrameLayout(this)
        root.addView(pageHost, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        webView = WebView(this)
        root.addView(webView, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        setContentView(root)
        // 시스템 바·키보드만큼 안쪽으로. 웹은 env(safe-area-*)가 0이 되어 두 번 비우지 않는다.
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            WindowInsetsCompat.CONSUMED
        }

        CookieManager.getInstance().setAcceptCookie(true)
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = true
            setSupportMultipleWindows(false)
            userAgentString = "$userAgentString ${AppConfig.userAgentSuffix}"
        }
        webView.webViewClient = ShellClient()
        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                return try {
                    fileChooser.launch(params.createIntent())
                    true
                } catch (e: ActivityNotFoundException) {
                    fileCallback = null
                    false
                }
            }
        }
        NativeBridge.attach(webView, lifecycleScope, AndroidBridgeBackend(this, this) { WebViewPageReader(this, pageHost) })

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })

        if (savedInstanceState == null || webView.restoreState(savedInstanceState) == null) {
            webView.loadUrl(AppConfig.url(pathFrom(intent) ?: "/saved"))
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        pathFrom(intent)?.let { webView.loadUrl(AppConfig.url(it)) }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        // 공유·스크린샷으로 앱 밖에서 담았으면 화면을 새로 고친다
        if (ProductEvents.changedAt > seenChangesAt) {
            seenChangesAt = ProductEvents.changedAt
            webView.reload()
        }
    }

    override fun onPause() {
        super.onPause()
        CookieManager.getInstance().flush()
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }

    /** 알림 등에서 연 경로. 우리 사이트 안의 경로만 받는다. */
    private fun pathFrom(intent: Intent?): String? =
        intent?.getStringExtra(EXTRA_PATH)?.takeIf { it.startsWith("/") && !it.startsWith("//") }

    private inner class ShellClient : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val url = request.url.toString()
            if (AppConfig.isOwnOrigin(url)) return false
            openExternal(url) // 상품 원래 페이지 등: 쇼핑 앱이나 브라우저에서 연다
            return true
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            ScrapLog.w("[shell] 렌더러가 종료돼 화면을 다시 만들어요")
            recreate()
            return true
        }
    }

    private fun openExternal(url: String) {
        try {
            val intent = if (url.startsWith("intent:")) Intent.parseUri(url, Intent.URI_INTENT_SCHEME) else Intent(Intent.ACTION_VIEW, Uri.parse(url))
            intent.addCategory(Intent.CATEGORY_BROWSABLE)
            intent.component = null
            intent.selector = null
            startActivity(intent)
        } catch (e: Exception) {
            ScrapLog.w("[shell] 외부 링크를 열지 못했어요", e)
        }
    }

    companion object {
        /** 이보다 빨리 닫히면 시스템이 창을 띄우지 않은 것(다시 묻지 않음) */
        private const val INSTANT_DENY_MS = 400L
        const val EXTRA_PATH = "path"
    }
}
