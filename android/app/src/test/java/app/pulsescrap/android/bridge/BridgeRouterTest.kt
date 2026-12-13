package app.pulsescrap.android.bridge

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BridgeRouterTest {
    private class FakeBackend : BridgeBackend {
        var saved: BridgeWatchSettings? = null
        var requested: String? = null
        override fun info() = BridgeInfo(appVersion = "0.1.0")
        override fun permissions() = BridgePermissions(media = "partial", usage = false, notifications = true)
        override suspend fun requestPermission(kind: String): BridgePermissions {
            requested = kind
            return permissions().copy(usage = true)
        }
        override fun watchSettings() = saved ?: BridgeWatchSettings(enabled = false, mode = "ask", packages = listOf("com.coupang.mobile"))
        override fun setWatchSettings(s: BridgeWatchSettings): BridgeWatchSettings = s.also { saved = it }
        override fun listApps() = listOf(BridgeApp("com.coupang.mobile", "쿠팡", shopping = true, icon = null))
        override suspend fun addLink(url: String) = BridgeAddLinkResult.failed("x")
    }

    private fun call(router: BridgeRouter, raw: String) = runBlocking { router.handle(raw) }?.let { Json.parseToJsonElement(it).jsonObject }

    @Test
    fun `NAT-3 getInfo는 platform android와 bridgeVersion`() {
        val res = call(BridgeRouter(FakeBackend()), """{"id":"1","method":"getInfo","params":{}}""")!!
        assertEquals("1", res["id"]!!.jsonPrimitive.content)
        assertTrue(res["ok"]!!.jsonPrimitive.boolean)
        val r = res["result"]!!.jsonObject
        assertEquals("android", r["platform"]!!.jsonPrimitive.content)
        assertEquals(BridgeRouter.BRIDGE_VERSION, r["bridgeVersion"]!!.jsonPrimitive.content.toInt())
    }

    @Test
    fun `NAT-3 모르는 메서드는 업데이트 안내 문장으로 실패`() {
        val res = call(BridgeRouter(FakeBackend()), """{"id":"2","method":"teleport","params":{}}""")!!
        assertEquals(false, res["ok"]!!.jsonPrimitive.boolean)
        assertEquals("지원하지 않는 기능이에요. 앱을 업데이트해 주세요.", res["error"]!!.jsonPrimitive.content)
    }

    @Test
    fun `NAT-3 id가 없거나 JSON이 아니면 답하지 않는다`() {
        assertNull(call(BridgeRouter(FakeBackend()), "nope"))
        assertNull(call(BridgeRouter(FakeBackend()), """{"method":"getInfo"}"""))
    }

    @Test
    fun `SHOT-4 setWatchSettings는 mode가 ask·auto일 때만 저장`() {
        val backend = FakeBackend()
        val router = BridgeRouter(backend)
        val ok = call(router, """{"id":"3","method":"setWatchSettings","params":{"enabled":true,"mode":"auto","packages":["com.musinsa.store"]}}""")!!
        assertTrue(ok["ok"]!!.jsonPrimitive.boolean)
        assertEquals("auto", backend.saved!!.mode)
        val bad = call(router, """{"id":"4","method":"setWatchSettings","params":{"enabled":true,"mode":"later","packages":[]}}""")!!
        assertEquals(false, bad["ok"]!!.jsonPrimitive.boolean)
        assertEquals("auto", backend.saved!!.mode)
    }

    @Test
    fun `SHOT-5 requestPermission은 media·usage·notifications만`() {
        val backend = FakeBackend()
        val router = BridgeRouter(backend)
        val ok = call(router, """{"id":"5","method":"requestPermission","params":{"kind":"usage"}}""")!!
        assertEquals("usage", backend.requested)
        assertTrue(ok["result"]!!.jsonObject["usage"]!!.jsonPrimitive.boolean)
        val bad = call(router, """{"id":"6","method":"requestPermission","params":{"kind":"camera"}}""")!!
        assertEquals(false, bad["ok"]!!.jsonPrimitive.boolean)
    }

    @Test
    fun `SHOT-5 listApps는 apps 배열`() {
        val res = call(BridgeRouter(FakeBackend()), """{"id":"7","method":"listApps","params":{}}""")!!
        val apps = res["result"]!!.jsonObject["apps"]!!.jsonArray
        assertEquals("쿠팡", apps[0].jsonObject["label"]!!.jsonPrimitive.content)
    }
}

class BridgeAddLinkTest {
    private class Backend(val result: BridgeAddLinkResult) : BridgeBackend {
        val urls = mutableListOf<String>()
        override fun info() = BridgeInfo(appVersion = "0.1.0")
        override fun permissions() = BridgePermissions(media = "granted", usage = true, notifications = true)
        override suspend fun requestPermission(kind: String) = permissions()
        override fun watchSettings() = BridgeWatchSettings(enabled = false, mode = "ask", packages = emptyList())
        override fun setWatchSettings(s: BridgeWatchSettings) = s
        override fun listApps() = emptyList<BridgeApp>()
        override suspend fun addLink(url: String): BridgeAddLinkResult { urls += url; return result }
    }

    private fun call(router: BridgeRouter, raw: String) = runBlocking { router.handle(raw) }!!.let { Json.parseToJsonElement(it).jsonObject }

    @Test fun `NAT-3 addLink는 http(s) 주소만 받는다`() {
        val backend = Backend(BridgeAddLinkResult.failed("x"))
        val router = BridgeRouter(backend)
        for (bad in listOf("javascript:alert(1)", "file:///etc/hosts", "intent://x#Intent;end", "https://" + "a".repeat(2100))) {
            val res = call(router, """{"id":"1","method":"addLink","params":{"url":"$bad"}}""")
            assertEquals(false, res["ok"]!!.jsonPrimitive.boolean)
            assertEquals(BridgeRouter.BAD_REQUEST, res["error"]!!.jsonPrimitive.content)
        }
        assertTrue(backend.urls.isEmpty())
    }

    @Test fun `NAT-3 addLink가 담기면 status added와 서버 응답을 그대로 돌려준다`() {
        val response = Json.parseToJsonElement("""{"product":{"id":"p1","name":"단백질","category":{"main":"기타","sub":"기타"}},"notice":null}""").jsonObject
        val backend = Backend(BridgeAddLinkResult.added(response))
        val res = call(BridgeRouter(backend), """{"id":"2","method":"addLink","params":{"url":"https://link.coupang.com/a/x"}}""")
        assertTrue(res["ok"]!!.jsonPrimitive.boolean)
        val r = res["result"]!!.jsonObject
        assertEquals("added", r["status"]!!.jsonPrimitive.content)
        assertEquals(response, r["response"])
        assertEquals(listOf("https://link.coupang.com/a/x"), backend.urls)
    }

    @Test fun `NAT-3 addLink가 실패하면 status failed와 문장`() {
        val res = call(BridgeRouter(Backend(BridgeAddLinkResult.failed("페이지를 읽지 못했어요."))), """{"id":"3","method":"addLink","params":{"url":"https://m.coupang.com/vm/products/1"}}""")
        val r = res["result"]!!.jsonObject
        assertEquals("failed", r["status"]!!.jsonPrimitive.content)
        assertEquals("페이지를 읽지 못했어요.", r["message"]!!.jsonPrimitive.content)
    }
}
