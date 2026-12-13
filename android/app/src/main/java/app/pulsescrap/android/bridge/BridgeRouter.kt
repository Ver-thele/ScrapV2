package app.pulsescrap.android.bridge

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put

/*
 * SPEC §14 NAT-3 브리지 규약. 정본은 웹의 src/domain/native.ts(zod)이고 여기는 같은 모양을 지킨다.
 * 필드·메서드는 더하기만 한다(웹과 앱이 따로 배포된다). 깨지는 변경이면 BRIDGE_VERSION을 올린다.
 */

@Serializable
data class BridgeInfo(val platform: String = "android", val appVersion: String, val bridgeVersion: Int = BridgeRouter.BRIDGE_VERSION)

@Serializable
data class BridgePermissions(val media: String, val usage: Boolean, val notifications: Boolean)

@Serializable
data class BridgeWatchSettings(val enabled: Boolean, val mode: String, val packages: List<String>)

@Serializable
data class BridgeApp(val packageName: String, val label: String, val shopping: Boolean, val icon: String?)

@Serializable
private data class AppsResult(val apps: List<BridgeApp>)

@Serializable
private data class KindParams(val kind: String)

@Serializable
private data class UrlParams(val url: String)

/** PAGE-6 addLink 결과. added면 POST /api/products 응답 그대로, failed면 보여 줄 문장. */
@Serializable
data class BridgeAddLinkResult(val status: String, val response: JsonObject? = null, val message: String? = null) {
    companion object {
        fun added(response: JsonObject) = BridgeAddLinkResult("added", response = response)
        fun failed(message: String) = BridgeAddLinkResult("failed", message = message)
    }
}

/** 기기 쪽 기능. 안드로이드 구현은 AndroidBridgeBackend, 테스트는 가짜. */
interface BridgeBackend {
    fun info(): BridgeInfo
    fun permissions(): BridgePermissions
    suspend fun requestPermission(kind: String): BridgePermissions
    fun watchSettings(): BridgeWatchSettings
    fun setWatchSettings(s: BridgeWatchSettings): BridgeWatchSettings
    fun listApps(): List<BridgeApp>
    /** PAGE-6: 서버가 needs_page로 답한 링크를 기기에서 읽어 담는다. */
    suspend fun addLink(url: String): BridgeAddLinkResult
}

/** 요청 {id, method, params} → 응답 {id, ok, result | error}. id가 없거나 JSON이 아니면 답하지 않는다(null). */
class BridgeRouter(private val backend: BridgeBackend) {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

    suspend fun handle(raw: String): String? {
        val req = runCatching { json.parseToJsonElement(raw).jsonObject }.getOrNull() ?: return null
        val id = req["id"]?.jsonPrimitive?.contentOrNull ?: return null
        val method = req["method"]?.jsonPrimitive?.contentOrNull
        val params = req["params"] as? JsonObject ?: JsonObject(emptyMap())
        val result: Result<JsonElement> = runCatching {
            when (method) {
                "getInfo" -> json.encodeToJsonElement(backend.info())
                "getPermissions" -> json.encodeToJsonElement(backend.permissions())
                "requestPermission" -> {
                    val kind = json.decodeFromJsonElement(KindParams.serializer(), params).kind
                    if (kind !in PERMISSION_KINDS) throw BridgeError(BAD_REQUEST)
                    json.encodeToJsonElement(backend.requestPermission(kind))
                }
                "getWatchSettings" -> json.encodeToJsonElement(backend.watchSettings())
                "setWatchSettings" -> {
                    val s = runCatching { json.decodeFromJsonElement(BridgeWatchSettings.serializer(), params) }.getOrNull()
                    if (s == null || s.mode !in MODES || s.packages.size > MAX_PACKAGES) throw BridgeError(BAD_REQUEST)
                    json.encodeToJsonElement(backend.setWatchSettings(s.copy(packages = s.packages.distinct())))
                }
                "listApps" -> json.encodeToJsonElement(AppsResult(backend.listApps()))
                "addLink" -> {
                    val url = runCatching { json.decodeFromJsonElement(UrlParams.serializer(), params).url }.getOrNull()
                    if (url == null || !isWebUrl(url)) throw BridgeError(BAD_REQUEST)
                    json.encodeToJsonElement(backend.addLink(url))
                }
                else -> throw BridgeError(UNSUPPORTED)
            }
        }
        return buildJsonObject {
            put("id", id)
            result.fold(
                onSuccess = { put("ok", true); put("result", it) },
                onFailure = { put("ok", false); put("error", (it as? BridgeError)?.message ?: FAILED) },
            )
        }.toString()
    }

    private class BridgeError(message: String) : Exception(message)

    companion object {
        const val BRIDGE_VERSION = 1
        const val UNSUPPORTED = "지원하지 않는 기능이에요. 앱을 업데이트해 주세요."
        const val BAD_REQUEST = "요청 모양이 맞지 않아요. 앱을 업데이트해 주세요."
        const val FAILED = "앱에서 처리하지 못했어요. 잠시 뒤 다시 시도해 주세요."
        val PERMISSION_KINDS = setOf("media", "usage", "notifications")
        val MODES = setOf("ask", "auto")
        const val MAX_PACKAGES = 300
        const val MAX_URL_LENGTH = 2000

        /** http(s) 주소만(쇼핑몰 페이지를 여는 주소라 앱 열기·파일 스킴은 받지 않는다) */
        fun isWebUrl(url: String): Boolean {
            if (url.length > MAX_URL_LENGTH) return false
            val uri = runCatching { java.net.URI(url) }.getOrNull() ?: return false
            return (uri.scheme == "http" || uri.scheme == "https") && !uri.host.isNullOrEmpty()
        }
    }
}
