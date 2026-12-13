package app.pulsescrap.android.bridge

import android.app.Activity
import app.pulsescrap.android.BuildConfig
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put

/** 브리지 요청 처리. 규약은 src/domain/native.ts와 같은 모양이다(A2에서 메서드를 채운다). */
class BridgeHandler(private val activity: Activity) {
    private val json = Json { ignoreUnknownKeys = true }

    fun handle(raw: String, reply: (String) -> Unit) {
        val req = runCatching { json.parseToJsonElement(raw).jsonObject }.getOrNull() ?: return
        val id = req["id"]?.jsonPrimitive?.contentOrNull ?: return
        val method = req["method"]?.jsonPrimitive?.contentOrNull
        val result: JsonObject? = when (method) {
            "getInfo" -> buildJsonObject {
                put("platform", "android")
                put("appVersion", BuildConfig.VERSION_NAME)
                put("bridgeVersion", BRIDGE_VERSION)
            }
            else -> null
        }
        val response = buildJsonObject {
            put("id", id)
            if (result != null) {
                put("ok", true)
                put("result", result)
            } else {
                put("ok", false)
                put("error", "지원하지 않는 기능이에요. 앱을 업데이트해 주세요.")
            }
        }
        activity.runOnUiThread { reply(response.toString()) }
    }

    companion object {
        /** 웹과 앱이 따로 배포되므로 하위 호환을 지킨다(SPEC §2). 깨지는 변경이면 올린다. */
        const val BRIDGE_VERSION = 1
    }
}
