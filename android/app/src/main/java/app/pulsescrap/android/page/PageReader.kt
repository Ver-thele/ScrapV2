package app.pulsescrap.android.page

import kotlinx.serialization.Serializable

/**
 * SPEC §14 PAGE: 서버가 못 읽는 쇼핑몰(쿠팡·네이버 등)을 기기 WebView로 읽는다.
 * 보여 주는 방식은 PresentationMode로 갈아 끼운다(지금은 HIDDEN: 진행 시트 뒤의 숨은 WebView).
 * 쇼핑몰 페이지 내용은 신뢰하지 않는 데이터다. 브리지·쿠키 API를 이 WebView에 붙이지 않는다.
 */
enum class PresentationMode { HIDDEN, SHEET }

/** 지금 쓰는 방식(Two-way door). SHEET로 바꾸면 읽는 화면을 사용자에게 보여 준다. */
val PAGE_PRESENTATION: PresentationMode = PresentationMode.HIDDEN

/** POST /api/products의 page 필드(SPEC §9). html은 기기에서 잘라 만든 요약 HTML(500KB 이하). */
@Serializable
data class PageDigest(val finalUrl: String, val html: String)

data class PageSignals(
    val jsonLdProduct: Boolean,
    val ogTitle: Boolean,
    val price: Boolean,
    val textLength: Int,
    val title: String,
) {
    /** 상품 페이지로 보이는 단서가 충분한지(서버 분석에 넘길 만한지) */
    val looksLikeProduct: Boolean get() = jsonLdProduct || (price && (ogTitle || textLength > 200))
    val hasContent: Boolean get() = jsonLdProduct || ogTitle || textLength > 200
}

sealed interface PageReadResult {
    data class Digest(val digest: PageDigest, val signals: PageSignals) : PageReadResult
    /** 내용을 못 뽑아서 화면을 캡처했다(스크린샷 분석으로 넘긴다). */
    data class Capture(val jpeg: ByteArray, val finalUrl: String?) : PageReadResult
    data class Failed(val reason: String) : PageReadResult
}

interface PageReader {
    suspend fun read(url: String): PageReadResult
    fun destroy()
}
