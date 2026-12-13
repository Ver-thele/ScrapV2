package app.pulsescrap.android.core

/**
 * SPEC §14 NAT-5: 다른 앱의 공유(EXTRA_TEXT, EXTRA_SUBJECT)에서 상품 링크 하나를 고른다.
 * 웹의 src/app/share/pickSharedUrl.ts와 같은 규칙: 글 → 제목 순서로 첫 http(s) 주소, 끝 문장부호 제거.
 */
object SharedLink {
    private val URL = Regex("https?://[^\\s<>\"']+")
    private val TRAILING = Regex("[.,;:!?)\\]}」』\"'”’]+$")
    const val NO_LINK_MESSAGE = "공유한 내용에서 상품 링크를 찾지 못했어요. 스크린샷으로 공유해 보세요."

    fun pick(text: String?, subject: String?): String? =
        listOf(text, subject).firstNotNullOfOrNull { v -> v?.let { URL.find(it)?.value?.replace(TRAILING, "") } }
}
