package app.pulsescrap.android.core

import app.pulsescrap.android.page.PageDigest
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit

/**
 * 웹앱과 같은 API를 쓴다(SPEC §9). 인증은 웹앱이 발급한 sid 쿠키(DeviceSession).
 * 다른 기기의 리소스는 서버가 404로 다룬다.
 */
class ScrapApi(
    private val client: OkHttpClient = defaultClient,
    private val sid: () -> String? = DeviceSession::sid,
) : IngestApi {
    @Serializable
    private data class AddLinkBody(val url: String, val page: PageDigest? = null)

    override suspend fun addLink(url: String, page: PageDigest?): AddOutcome {
        val body = json.encodeToString(AddLinkBody.serializer(), AddLinkBody(url, page))
        return post("/api/products", body.toRequestBody(JSON))
    }

    override suspend fun addImage(bytes: ByteArray, mimeType: String, filename: String): AddOutcome {
        val body = MultipartBody.Builder()
            .setType(MultipartBody.FORM)
            .addFormDataPart("file", filename, bytes.toRequestBody(mimeType.toMediaType()))
            .build()
        return post("/api/products", body)
    }

    /** TR-1 휴지통으로(알림의 [되돌리기]). */
    suspend fun moveToTrash(productId: String): Boolean = withContext(Dispatchers.IO) {
        val code = sid() ?: return@withContext false
        val req = Request.Builder().url(AppConfig.url("/api/products/$productId")).delete().cookie(code).build()
        try {
            client.newCall(req).execute().use { it.isSuccessful }
        } catch (e: IOException) {
            ScrapLog.w("[api] 휴지통으로 옮기지 못했어요", e)
            false
        }
    }

    /** 진단용: 이 기기 저장함의 상품 수(G1-a). */
    suspend fun countProducts(): Int? = withContext(Dispatchers.IO) {
        val code = sid() ?: return@withContext null
        val req = Request.Builder().url(AppConfig.url("/api/products")).get().cookie(code).build()
        try {
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return@use null
                Regex("\"id\"\\s*:").findAll(res.body?.string().orEmpty()).count()
            }
        } catch (e: IOException) {
            null
        }
    }

    private suspend fun post(path: String, body: okhttp3.RequestBody): AddOutcome = withContext(Dispatchers.IO) {
        val code = sid() ?: return@withContext AddOutcome.Failed(NO_SESSION, 401)
        val req = Request.Builder().url(AppConfig.url(path)).post(body).cookie(code).build()
        try {
            client.newCall(req).execute().use { res -> ApiParsing.parseAdd(res.code, res.body?.string()) }
        } catch (e: IOException) {
            ScrapLog.w("[api] 요청 실패 $path", e)
            AddOutcome.Failed(NETWORK_ERROR, 0)
        }
    }

    private fun Request.Builder.cookie(code: String) =
        header("Cookie", "sid=$code").header("User-Agent", "Mozilla/5.0 (Android) ${AppConfig.userAgentSuffix}")

    companion object {
        const val NO_SESSION = "Team 2 MVP 앱을 한 번 열어 주세요. 저장함 정보를 아직 받지 못했어요."
        const val NETWORK_ERROR = "인터넷 연결을 확인하고 다시 시도해 주세요."
        private val JSON = "application/json; charset=utf-8".toMediaType()
        private val json = Json { encodeDefaults = false; explicitNulls = false }

        /** SPEC §6: 분석 라우트는 최대 300초. */
        val defaultClient: OkHttpClient = OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .writeTimeout(60, TimeUnit.SECONDS)
            .readTimeout(300, TimeUnit.SECONDS)
            .callTimeout(320, TimeUnit.SECONDS)
            .build()
    }
}
