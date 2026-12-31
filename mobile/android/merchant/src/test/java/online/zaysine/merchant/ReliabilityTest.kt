package online.zaysine.merchant

import android.net.Uri
import java.util.concurrent.Executors
import kotlinx.serialization.json.*
import okhttp3.mockwebserver.*
import org.junit.*
import org.junit.Assert.*
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

class SessionTest {
    private val server = MockWebServer()
    private val secret = Memory().apply { save("one") }
    private val client = Transport(secret, server.url("/").toString().trimEnd('/'))

    @After fun close() = server.shutdown()

    private fun ok(data: String) = server.enqueue(MockResponse().setBody("""{"data":$data}"""))

    private fun tokens(next: String) =
        ok(MobileTokens("id", "access", next, "Bearer", "now", "later").tree().toString())

    private fun setup() {
        tokens("two")
        ok(
            MobileAccount("actor", "Fixture", BuildConfig.APP_UUID, "MERCHANT", JsonNull)
                .tree()
                .toString()
        )
        ok("[]")
        client.enter()
    }

    @Test
    fun loopbackKeepsHostAndAvoidsStaleAdbConnections() {
        setup()
        val request = server.takeRequest()
        assertTrue(request.getHeader("Host")!!.startsWith("localhost:"))
        assertEquals("close", request.getHeader("Connection"))
    }

    @Test
    fun expiredConcurrentRequestsRotateOnce() {
        setup()
        server.enqueue(
            MockResponse().setResponseCode(401).setBody("""{"error":{"code":"SESSION_EXPIRED"}}""")
        )
        tokens("three")
        ok("[]")
        ok("[]")
        val pool = Executors.newFixedThreadPool(2)
        try {
            val results =
                (1..2).map {
                    pool.submit<JsonElement> {
                        client.command(
                            "actor",
                            "shop",
                            "business",
                            obj("action" to "search"),
                            "stable",
                        )
                    }
                }
            results.forEach { assertTrue(it.get().jsonArray.isEmpty()) }
            val calls = List(7) { server.takeRequest() }
            assertEquals(2, calls.count { it.path == "/api/v1/auth/refresh" })
            assertEquals("stable", calls[5].getHeader("Idempotency-Key"))
            assertEquals("three", secret.read())
        } finally {
            pool.shutdownNow()
        }
    }

    @Test
    fun lostRefreshRequiresNewSignIn() {
        server.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START))
        assertEquals(401, (assertThrows(Rejected::class.java) { client.enter() }).status)
        assertNull(secret.read())
        assertThrows(Rejected::class.java) { client.enter() }
        assertEquals(1, server.requestCount)
    }

    @Test
    fun interruptedUploadDoesNotRetryItself() {
        setup()
        server.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_DURING_REQUEST_BODY))
        assertThrows(java.io.IOException::class.java) {
            client.command(
                "actor",
                "shop",
                "attachment",
                empty,
                "upload-key",
                ByteArray(256 * 1024),
                "image/webp",
            )
        }
        val requests =
            List(4) { requireNotNull(server.takeRequest(5, java.util.concurrent.TimeUnit.SECONDS)) }
        assertEquals("upload-key", requests.last().getHeader("Idempotency-Key"))
        assertTrue(requests.last().bodySize < 256 * 1024)
        assertEquals(4, server.requestCount)
    }

    @Test
    fun lostCommitResponseUsesRecoveryBeforeRetry() {
        setup()
        server.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AFTER_REQUEST))
        assertThrows(java.io.IOException::class.java) {
            client.command("actor", "shop", "business", obj("action" to "sale"), "sale-key")
        }
        assertEquals(4, server.requestCount)
        server.enqueue(
            MockResponse()
                .setBodyDelay(300, java.util.concurrent.TimeUnit.MILLISECONDS)
                .setBody("""{"data":{"id":"paid"}}""")
        )
        val started = System.nanoTime()
        val record =
            client.command(
                "actor",
                "shop",
                "business",
                BusinessRecoverRequest(operation = "sale-key").tree(),
            )
        val elapsed = (System.nanoTime() - started) / 1000000
        println("Simulated delayed recovery ms $elapsed")
        assertTrue(elapsed >= 280)
        assertEquals("paid", record.jsonObject.str("id"))
        assertEquals(5, server.requestCount)
        val requests = List(5) { server.takeRequest() }
        assertEquals("sale-key", requests[3].getHeader("Idempotency-Key"))
        assertTrue(requests.last().body.readUtf8().contains("sale-key"))
    }

    @Test
    fun staleAccountCannotSendAfterSwitch() {
        setup()
        assertThrows(IllegalArgumentException::class.java) {
            client.command("other", "shop", "orders", empty)
        }
        assertEquals(3, server.requestCount)
    }
}

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class ScopeTest {
    @Test
    fun upgradeAcceptsLegacyDraftButRejectsFutureAndStaleEditors() {
        val old = obj("_time" to 1000)
        assertTrue(compatibleDraft(old, 1001))
        assertFalse(compatibleDraft(old, 999))
        assertFalse(compatibleDraft(old, 86401000))
        assertFalse(compatibleDraft(old.with("_schema" to 2), 1001))
    }

    @Test
    fun shareCancelRemovesPrivateCopies() {
        val d = Desk(RuntimeEnvironment.getApplication())
        val row = obj("local" to uuid())
        d.media.file(row).writeText("fixture")
        d.incoming = obj("files" to JsonArray(listOf(row)))
        d.cancelShare()
        assertTrue(d.incoming.isEmpty())
        assertFalse(d.media.file(row).exists())
    }

    @Test
    fun bulkSendsCurrentPageAndRevisionOnly() {
        val d = Desk(RuntimeEnvironment.getApplication())
        d.fields = obj("bulk-old" to true, "bulk-new" to true)
        val allowed = obj("id" to "new", "revision" to 3)
        d.data =
            obj("products" to JsonArray(listOf(allowed.with("cost" to 300), obj("id" to "other"))))
        assertEquals(listOf(allowed), d.selectedProducts())
        d.proof = "private"
        d.pending = allowed
        d.reset()
        assertTrue(d.proof.isEmpty() && d.selectedProducts().isEmpty() && d.pending.isEmpty())
    }

    @Test
    fun importLinksRequireExactTrustedPath() {
        assertEquals(
            OrderLink("goldenrose.zaysine.online", ""),
            orderLink(Uri.parse("https://goldenrose.zaysine.online/manage/imports")),
        )
        for (path in
            listOf(
                "/manage/imports?store=other",
                "/manage/imports/../orders",
                "/manage/imports#token",
            )) assertNull(orderLink(Uri.parse("https://goldenrose.zaysine.online" + path)))
    }

    @Test
    fun mixedDigitsAndBurmeseLabels() {
        assertEquals("35000", normalizedDigits("၃5၀၀၀"))
        val d = Desk(RuntimeEnvironment.getApplication())
        d.my = true
        assertEquals("ငွေရပြီး", d.labelFor("paid"))
        assertEquals("ဆိုင်ရှင်", d.labelFor("OWNER"))
    }
}
