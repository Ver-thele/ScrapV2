package app.pulsescrap.android.core

import app.pulsescrap.android.page.PageDigest
import app.pulsescrap.android.page.PageReadResult
import app.pulsescrap.android.page.PageReader
import app.pulsescrap.android.page.PageSignals
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SharedLinkTest {
    @Test fun `NAT-5 EXTRA_TEXT 안의 주소만 고르고 끝 문장부호는 뗀다(웹 pickSharedUrl과 같다)`() {
        assertEquals("https://link.coupang.com/a/jsc2cvqxNI", SharedLink.pick("[쿠팡] 프로틴 1.2kg https://link.coupang.com/a/jsc2cvqxNI", null))
        assertEquals("https://www.musinsa.com/products/1?x=1", SharedLink.pick("보세요: https://www.musinsa.com/products/1?x=1).", null))
    }

    @Test fun `NAT-5 글에 없으면 제목에서, 둘 다 없으면 null`() {
        assertEquals("https://naver.me/5ulpxuoI", SharedLink.pick("상품", "https://naver.me/5ulpxuoI"))
        assertNull(SharedLink.pick("그냥 글", null))
    }
}

class IngestPipelineTest {
    private val added = AddOutcome.Added("p1", "울 코트", "아우터", null)
    private val needs = AddOutcome.NeedsPage("쿠팡은 링크로 불러올 수 없어요.")
    private val digest = PageDigest("https://www.coupang.com/vp/products/1", "<title>x</title>")
    private val signals = PageSignals(true, true, true, 100, "x")

    private class FakeApi(val linkResults: ArrayDeque<AddOutcome>, val imageResult: AddOutcome = AddOutcome.Added("p2", "캡처 상품", "기타", null)) : IngestApi {
        val linkCalls = mutableListOf<Pair<String, PageDigest?>>()
        var imageCalls = 0
        override suspend fun addLink(url: String, page: PageDigest?): AddOutcome { linkCalls += url to page; return linkResults.removeFirst() }
        override suspend fun addImage(bytes: ByteArray, mimeType: String, filename: String): AddOutcome { imageCalls++; return imageResult }
    }

    private class FakeReader(val result: PageReadResult) : PageReader {
        var reads = 0
        override suspend fun read(url: String): PageReadResult { reads++; return result }
        override fun destroy() {}
    }

    @Test fun `PAGE-1 서버가 읽으면 기기에서 읽지 않는다`() = runBlocking {
        val api = FakeApi(ArrayDeque(listOf(added)))
        val reader = FakeReader(PageReadResult.Failed("x"))
        assertEquals(added, IngestPipeline(api).ingestLink("https://www.musinsa.com/products/1", reader) {})
        assertEquals(0, reader.reads)
    }

    @Test fun `PAGE-2 needs_page면 기기에서 읽어 page와 함께 다시 보낸다`() = runBlocking {
        val api = FakeApi(ArrayDeque(listOf(needs, added)))
        val steps = mutableListOf<IngestPipeline.Step>()
        val out = IngestPipeline(api).ingestLink("https://link.coupang.com/a/x", FakeReader(PageReadResult.Digest(digest, signals))) { steps += it }
        assertEquals(added, out)
        assertEquals(listOf("https://link.coupang.com/a/x" to null, "https://link.coupang.com/a/x" to digest), api.linkCalls)
        assertEquals(listOf(IngestPipeline.Step.SENDING, IngestPipeline.Step.READING_PAGE, IngestPipeline.Step.SENDING), steps)
    }

    @Test fun `PAGE-4 기기에서도 단서가 없으면 캡처를 스크린샷으로 올린다`() = runBlocking {
        val api = FakeApi(ArrayDeque(listOf(needs)))
        val out = IngestPipeline(api).ingestLink("https://link.coupang.com/a/x", FakeReader(PageReadResult.Capture(byteArrayOf(1), null))) {}
        assertEquals("p2", (out as AddOutcome.Added).productId)
        assertEquals(1, api.imageCalls)
    }

    @Test fun `PAGE-4 기기에서 읽지 못하면 서버의 안내 문장을 그대로`() = runBlocking {
        val api = FakeApi(ArrayDeque(listOf(needs)))
        assertEquals(needs, IngestPipeline(api).ingestLink("https://link.coupang.com/a/x", FakeReader(PageReadResult.Failed("x"))) {})
        assertEquals(needs, IngestPipeline(FakeApi(ArrayDeque(listOf(needs)))).ingestLink("https://link.coupang.com/a/x", null) {})
    }
}

class IngestNeedsPageTest {
    private val added = AddOutcome.Added("p1", "단백질", "기타", null)
    private val digest = PageDigest("https://www.coupang.com/vp/products/1", "<title>x</title>")
    private val signals = PageSignals(true, true, true, 100, "x")

    private class FakeApi(val linkResult: AddOutcome) : IngestApi {
        val linkCalls = mutableListOf<Pair<String, PageDigest?>>()
        override suspend fun addLink(url: String, page: PageDigest?): AddOutcome { linkCalls += url to page; return linkResult }
        override suspend fun addImage(bytes: ByteArray, mimeType: String, filename: String): AddOutcome = AddOutcome.Added("p2", "캡처", "기타", null)
    }

    private class FakeReader(val result: PageReadResult) : PageReader {
        override suspend fun read(url: String): PageReadResult = result
        override fun destroy() {}
    }

    @Test fun `PAGE-6 앱 입력창 링크(서버가 이미 needs_page로 답함)는 서버 1차 요청 없이 바로 기기에서 읽는다`() = runBlocking {
        val api = FakeApi(added)
        val steps = mutableListOf<IngestPipeline.Step>()
        val out = IngestPipeline(api).ingestNeedsPage("https://link.coupang.com/a/x", FakeReader(PageReadResult.Digest(digest, signals))) { steps += it }
        assertEquals(added, out)
        assertEquals(listOf("https://link.coupang.com/a/x" to digest), api.linkCalls)
        assertEquals(listOf(IngestPipeline.Step.READING_PAGE, IngestPipeline.Step.SENDING), steps)
    }

    @Test fun `PAGE-6 기기에서도 못 읽으면 스크린샷 안내 문장으로 실패`() = runBlocking {
        val out = IngestPipeline(FakeApi(added)).ingestNeedsPage("https://link.coupang.com/a/x", FakeReader(PageReadResult.Failed("x"))) {}
        assertEquals(AddOutcome.Failed(IngestPipeline.PAGE_READ_FAILED, 0), out)
    }

    @Test fun `PAGE-3 단계별 걸린 시간을 남긴다(서버·기기 읽기)`() = runBlocking {
        var now = 0L
        val reader = object : PageReader {
            override suspend fun read(url: String): PageReadResult { now += 2_000; return PageReadResult.Digest(digest, signals) }
            override fun destroy() {}
        }
        val api = object : IngestApi {
            var n = 0
            override suspend fun addLink(url: String, page: PageDigest?): AddOutcome {
                now += if (page == null) 300 else 2_500
                return if (n++ == 0) AddOutcome.NeedsPage("x") else added
            }
            override suspend fun addImage(bytes: ByteArray, mimeType: String, filename: String) = added
        }
        val pipeline = IngestPipeline(api, clock = { now })
        pipeline.ingestLink("https://link.coupang.com/a/x", reader) {}
        assertEquals("server=300ms read=2000ms server2=2500ms", pipeline.lastTimings)
    }
}
