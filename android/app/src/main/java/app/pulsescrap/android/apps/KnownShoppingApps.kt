package app.pulsescrap.android.apps

/**
 * 앱 고르기에서 위로 올리고 미리 체크하는 쇼핑 앱(Two-way door). 패키지 이름은 실기기에서 확인해 고친다.
 */
object KnownShoppingApps {
    val PACKAGES = setOf(
        "com.musinsa.store", // 무신사
        "com.the29cm.app29cm", // 29CM
        "com.wconcept.android", // W컨셉
        "com.coupang.mobile", // 쿠팡
        "com.nhn.android.search", // 네이버
        "com.naver.shopping", // 네이버 플러스 스토어
        "com.croquis.zigzag", // 지그재그
        "com.banhala.android", // 에이블리
    )

    fun isShopping(packageName: String) = packageName in PACKAGES
}
