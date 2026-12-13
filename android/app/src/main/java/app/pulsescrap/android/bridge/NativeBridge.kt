package app.pulsescrap.android.bridge

import android.net.Uri
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import app.pulsescrap.android.core.AppConfig
import app.pulsescrap.android.core.ScrapLog
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * SPEC §14 NAT-3 JS 브리지: 웹(src/lib/nativeBridge.ts)이 window.ScrapNative.postMessage로 요청하고
 * 같은 id로 응답을 받는다. 우리 origin에서 연 페이지에만 붙는다(addWebMessageListener의 origin 규칙).
 * 쇼핑몰을 읽는 WebView에는 붙이지 않는다.
 */
object NativeBridge {
    const val OBJECT_NAME = "ScrapNative"

    fun attach(webView: WebView, scope: CoroutineScope, backend: BridgeBackend) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            ScrapLog.w("[bridge] 이 WebView는 브리지를 지원하지 않아요")
            return
        }
        val router = BridgeRouter(backend)
        WebViewCompat.addWebMessageListener(webView, OBJECT_NAME, setOf(AppConfig.origin)) { _, message: WebMessageCompat, origin: Uri, isMainFrame, reply: JavaScriptReplyProxy ->
            if (!isMainFrame || !AppConfig.isOwnOrigin(origin.toString())) return@addWebMessageListener
            val data = message.data ?: return@addWebMessageListener
            scope.launch {
                // 아이콘 만들기·설정 저장은 IO에서, 권한 창은 router 안에서 메인으로 돌아온다
                val response = withContext(Dispatchers.Default) { router.handle(data) } ?: return@launch
                reply.postMessage(response)
            }
        }
    }
}
