package app.pulsescrap.android.core

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** POST /api/products 결과(SPEC §9). 문장은 서버가 쓴 한국어를 그대로 쓴다. */
sealed interface AddOutcome {
    data class Added(val productId: String, val name: String, val categoryMain: String, val notice: String?) : AddOutcome {
        /** 서버 응답 그대로(앱 입력창 PAGE-6이 웹에 돌려준다). equals에는 넣지 않는다. */
        var response: JsonObject? = null
    }
    /** SPEC §14 PAGE: 서버가 링크로 못 읽는 쇼핑몰이라 기기에서 읽어 다시 보내야 한다(분석 횟수를 쓰지 않았다). */
    data class NeedsPage(val message: String) : AddOutcome
    data class Failed(val message: String, val status: Int) : AddOutcome
}

object ApiParsing {
    const val GENERIC_ERROR = "잠시 후 다시 시도해 주세요."
    private val json = Json { ignoreUnknownKeys = true }

    fun parseAdd(status: Int, body: String?): AddOutcome {
        val obj: JsonObject? = try {
            body?.let { json.parseToJsonElement(it).jsonObject }
        } catch (_: Exception) {
            null
        }
        if (status in 200..299) {
            val product = obj?.get("product")?.jsonObject
            val id = product?.get("id")?.jsonPrimitive?.contentOrNull
            val name = product?.get("name")?.jsonPrimitive?.contentOrNull
            val main = product?.get("category")?.jsonObject?.get("main")?.jsonPrimitive?.contentOrNull
            if (id != null && name != null && main != null) {
                return AddOutcome.Added(id, name, main, obj["notice"]?.jsonPrimitive?.contentOrNull).also { it.response = obj }
            }
            return AddOutcome.Failed(GENERIC_ERROR, status)
        }
        val message = obj?.get("error")?.jsonPrimitive?.contentOrNull ?: GENERIC_ERROR
        return if (obj?.get("code")?.jsonPrimitive?.contentOrNull == "needs_page") {
            AddOutcome.NeedsPage(message)
        } else {
            AddOutcome.Failed(message, status)
        }
    }

    /** 담기 성공 문장(웹 토스트 §7.1과 같은 말투). */
    fun successMessage(added: AddOutcome.Added): String = when (added.notice) {
        "duplicate" -> "이미 담은 상품이에요"
        "restored" -> "휴지통에 있던 상품을 다시 꺼냈어요"
        else -> "'${added.categoryMain}' 폴더에 담았어요"
    }
}
