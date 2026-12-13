package app.pulsescrap.android.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ApiParsingTest {
    @Test fun `PAGE-1 서버의 needs_page 오류는 기기에서 읽기 신호`() {
        val o = ApiParsing.parseAdd(400, """{"error":"쿠팡은 링크로 불러올 수 없어요.","code":"needs_page"}""")
        assertEquals(AddOutcome.NeedsPage("쿠팡은 링크로 불러올 수 없어요."), o)
    }

    @Test fun `NAT-2 담기 성공은 상품 id·이름·대분류·알림을 읽는다`() {
        val body = """{"product":{"id":"p1","name":"울 코트","category":{"main":"아우터","sub":"코트"},"price":1},"notice":"restored"}"""
        val o = ApiParsing.parseAdd(201, body) as AddOutcome.Added
        assertEquals(AddOutcome.Added("p1", "울 코트", "아우터", "restored"), o)
        assertEquals("휴지통에 있던 상품을 다시 꺼냈어요", ApiParsing.successMessage(o))
        assertEquals("'아우터' 폴더에 담았어요", ApiParsing.successMessage(o.copy(notice = null)))
    }

    @Test fun `NAT-2 오류 문장은 서버 문장 그대로, 본문이 이상하면 일반 문장`() {
        assertEquals(AddOutcome.Failed("오늘 분석 횟수를 다 썼어요.", 429), ApiParsing.parseAdd(429, """{"error":"오늘 분석 횟수를 다 썼어요."}"""))
        assertEquals(AddOutcome.Failed(ApiParsing.GENERIC_ERROR, 502), ApiParsing.parseAdd(502, "<html>"))
    }
}

class DeviceSessionTest {
    @Test fun `NAT-2 쿠키 문자열에서 sid만 읽는다`() {
        assertEquals("0f8fad5b-d9cb-469f-a165-70867728950e", DeviceSession.parseSid("a=1; sid=0f8fad5b-d9cb-469f-a165-70867728950e; b=2"))
        assertNull(DeviceSession.parseSid("sid=not-a-uuid"))
        assertNull(DeviceSession.parseSid(null))
    }
}

class ImageCompressorTest {
    @Test fun `NAT-4 긴 변 2000px로 줄이고 작으면 그대로(웹 7_1과 같은 기준)`() {
        assertEquals(1080 to 2000, ImageCompressor.targetSize(1440, 2667))
        assertEquals(800 to 600, ImageCompressor.targetSize(800, 600))
    }

    @Test fun `NAT-4 디코드 샘플 크기는 목표보다 작아지지 않는 2의 거듭제곱`() {
        assertEquals(1, ImageCompressor.sampleSize(1440, 3088))
        assertEquals(2, ImageCompressor.sampleSize(3000, 4000))
        assertTrue(4000 / ImageCompressor.sampleSize(3000, 4000) >= ImageCompressor.MAX_EDGE)
    }
}
