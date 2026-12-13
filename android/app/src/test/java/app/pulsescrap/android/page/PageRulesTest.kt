package app.pulsescrap.android.page

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PageRulesTest {
    @Test fun `PAGE-3 WebView 표시(wv, Version)를 뺀 UA`() {
        val ua = "Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36"
        assertEquals(
            "Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A.231005.007) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.135 Mobile Safari/537.36",
            PageRules.browserLikeUserAgent(ua),
        )
    }

    @Test fun `PAGE-3 http(s)만 열고 앱 열기 스킴은 막는다`() {
        assertEquals(PageRules.Navigation.Allow, PageRules.navigation("https://m.coupang.com/vm/products/1"))
        assertEquals(PageRules.Navigation.Block, PageRules.navigation("coupang://product?id=1"))
        assertEquals(PageRules.Navigation.Block, PageRules.navigation("intent://x#Intent;scheme=coupang;end"))
    }

    @Test fun `PAGE-3 intent 주소에 브라우저 대체 주소가 있으면 그리로`() {
        val url = "intent://p#Intent;scheme=coupang;S.browser_fallback_url=https%3A%2F%2Fm.coupang.com%2Fvm%2Fproducts%2F1;end"
        assertEquals(PageRules.Navigation.Redirect("https://m.coupang.com/vm/products/1"), PageRules.navigation(url))
    }

    @Test fun `PAGE-4 상품 단서 판정`() {
        assertTrue(PageSignals(jsonLdProduct = true, ogTitle = false, price = false, textLength = 0, title = "").looksLikeProduct)
        assertTrue(PageSignals(jsonLdProduct = false, ogTitle = true, price = true, textLength = 50, title = "").looksLikeProduct)
        assertFalse(PageSignals(jsonLdProduct = false, ogTitle = true, price = false, textLength = 5000, title = "").looksLikeProduct)
        assertFalse(PageSignals(jsonLdProduct = false, ogTitle = false, price = false, textLength = 30, title = "Access Denied").hasContent)
    }
}

class PageDoneTest {
    private fun sig(ld: Boolean, og: Boolean, price: Boolean, len: Int) = PageSignals(ld, og, price, len, "")

    @Test fun `PAGE-3 JSON-LD와 가격이 있으면 본문 안정을 기다리지 않고 바로 끝낸다`() {
        assertTrue(PageRules.isDone(sig(ld = true, og = true, price = true, len = 100), previousLength = -1, elapsedMs = 400))
    }

    @Test fun `PAGE-3 JSON-LD가 없으면 본문이 더 늘지 않을 때 끝낸다`() {
        val s = sig(ld = false, og = true, price = true, len = 3000)
        assertFalse(PageRules.isDone(s, previousLength = -1, elapsedMs = 1000))
        assertFalse(PageRules.isDone(s, previousLength = 2000, elapsedMs = 1300))
        assertTrue(PageRules.isDone(s, previousLength = 3000, elapsedMs = 1600))
    }

    @Test fun `PAGE-3 본문이 계속 늘어도 8초가 지나면 단서로 끝낸다`() {
        assertTrue(PageRules.isDone(sig(ld = false, og = true, price = true, len = 5000), previousLength = 4000, elapsedMs = 8_100))
    }

    @Test fun `PAGE-3 상품 단서가 없으면 끝내지 않는다`() {
        assertFalse(PageRules.isDone(sig(ld = false, og = false, price = false, len = 50), previousLength = 50, elapsedMs = 9_000))
    }

    @Test fun `PAGE-3 폴링 간격은 1초보다 짧다`() {
        assertTrue(PageRules.POLL_MS <= 400)
    }
}
