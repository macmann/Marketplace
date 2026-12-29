package online.zaysine.customer

import java.time.Instant
import java.util.UUID
import kotlinx.coroutines.*
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.*
import org.junit.Assert.*
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config as AndroidConfig

private class TestVault : Vault {
    var value: String? = null
    var broken = false

    override fun read(): String? {
        check(!broken)
        return value
    }

    override fun save(value: String) {
        check(!broken)
        this.value = value
    }

    override fun clear() {
        value = null
    }
}

@RunWith(RobolectricTestRunner::class)
@AndroidConfig(sdk = [35])
class RepositoryTest {
    @get:Rule val folder = TemporaryFolder()
    private val http = MockWebServer()
    private val name = BuildConfig.FLAVOR + "-bootstrap"
    private val shop = Shop(origin = http.url("/").toString().trimEnd('/'))
    private val api = Api(shop)
    private val store = decode(name).store!!.id
    private val vault = TestVault()
    private val sessions = Sessions(api, vault)
    private val meta = """"meta":{"requestId":"${UUID.randomUUID()}","apiVersion":"v1"}"""
    private val id = UUID.randomUUID().toString()
    private val data =
        """{"data":{"id":"$id","applicationId":"${shop.uuid}","audience":"CUSTOMER","name":"Guest","storeId":"$store"},$meta}"""
    private val input = Login("local@wl.invalid", UUID.randomUUID().toString())

    @After
    fun close() {
        http.shutdown()
    }

    private fun reply(body: String, status: Int = 200) =
        http.enqueue(MockResponse().setResponseCode(status).setBody(body))

    private fun failure(code: String) =
        reply("""{"error":{"code":"$code","retryable":false,"message":"Denied"},$meta}""", 401)

    private fun tokens() {
        val secret = UUID.randomUUID().toString().padEnd(43, 'x')
        reply(
            """{"data":{"sessionId":"$id","tokenType":"Bearer","accessToken":"${secret.reversed()}","refreshToken":"$secret","accessExpiresAt":"${Instant.now().plusSeconds(600)}","refreshExpiresAt":"${Instant.now().plusSeconds(1200)}"},$meta}"""
        )
    }

    @Test
    fun rotationAndConcurrentRestore() = runBlocking {
        tokens()
        reply(data)
        sessions.login(input, store)
        val old = vault.value
        val restored = Sessions(api, vault)
        tokens()
        repeat(4) { reply(data) }
        List(4) { async(Dispatchers.IO) { restored.restore(store) } }.awaitAll()
        assertNotEquals(old, vault.value)
        assertEquals(
            1,
            List(http.requestCount) { http.takeRequest().path }
                .count { it == "/api/v1/auth/refresh" },
        )
        failure("SESSION_EXPIRED")
        tokens()
        reply(data)
        assertEquals(id, restored.restore(store).id)
    }

    @Test
    fun revocationAndAccountSuspension() = runBlocking {
        for (code in listOf("SESSION_REVOKED", "ACCOUNT_UNAVAILABLE", "SESSION_EXPIRED")) {
            vault.value = "z".repeat(43)
            failure(code)
            val e = runCatching { sessions.restore(store) }.exceptionOrNull() as ApiFailure
            assertEquals(code, e.code)
            assertNull(vault.value)
        }
    }

    @Test
    fun logoutEvenOnFailureAndDamagedKey() = runBlocking {
        tokens()
        reply(data)
        sessions.login(input, store)
        failure("SESSION_EXPIRED")
        assertTrue(runCatching { sessions.logout(true) }.isFailure)
        assertNull(vault.value)
        vault.broken = true
        assertEquals(
            "STORAGE",
            (runCatching { sessions.restore(store) }.exceptionOrNull() as ApiFailure).code,
        )
        tokens()
        assertTrue(runCatching { sessions.login(input, store) }.isFailure)
        assertNull(vault.value)
    }

    @Test
    fun interruptedConfigurationReadRetriesOnce() = runBlocking {
        val disconnect = okhttp3.mockwebserver.SocketPolicy.DISCONNECT_AFTER_REQUEST
        http.enqueue(MockResponse().setSocketPolicy(disconnect))
        reply(fixture(name))
        assertEquals(store, api.configuration("my", false, "v1").first!!.store!!.id)
        repeat(2) {
            val request = http.takeRequest()
            assertEquals("GET", request.method)
            assertEquals("v1", request.getHeader("If-None-Match"))
            assertTrue(request.path!!.endsWith("locale=my"))
        }
        repeat(2) { http.enqueue(MockResponse().setSocketPolicy(disconnect)) }
        assertTrue(runCatching { api.configuration("en", false, null) }.isFailure)
        assertEquals(4, http.requestCount)
    }

    @Test
    fun changedAndSuspendedAfter304() = runBlocking {
        val cache = Configuration(api, Disk(folder.root))
        http.enqueue(MockResponse().setBody(fixture(name)).setHeader("ETag", "v1"))
        val first = cache.load(null, true)
        reply("", 304)
        assertEquals(first, cache.load(null, false))
        http.takeRequest()
        assertEquals("v1", http.takeRequest().getHeader("If-None-Match"))
        reply(fixture(name).replace(first.branding.primaryColor, "#123456"))
        assertEquals("#123456", cache.load(null, false).branding.primaryColor)
        assertNull(cache.decoration("en"))
        reply(fixture(name).replace("StoreHeader", "WebView"))
        assertTrue(runCatching { cache.load(null, false) }.isFailure)
        assertEquals("#123456", cache.decoration(null)?.primaryColor)
        reply(fixture("store-unavailable"), 404)
        assertTrue(runCatching { cache.load(null, false) }.isFailure)
        assertNull(cache.decoration(null))
    }

    @Test
    fun corruptMissingAndExpiredBody() = runBlocking {
        var clock = 0L
        val disk = Disk(folder.root)
        val cache = Configuration(api, disk) { clock }
        disk.write("presentation-${shop.uuid}-null", byteArrayOf(1))
        assertNull(cache.decoration(null))
        reply("", 304)
        reply(fixture(name))
        cache.load(null, false)
        assertEquals(2, http.requestCount)
        assertNotNull(cache.decoration(null))
        reply(
            """{"error":{"code":"SERVICE_UNAVAILABLE","message":"Offline","retryable":true},$meta}""",
            503,
        )
        assertTrue(runCatching { cache.load(null, false) }.isFailure)
        assertNotNull(cache.decoration(null))
        clock += 86_400_001
        assertNull(cache.decoration(null))
    }

    @Test
    fun invalidCredentialsAndForeignAccount() = runBlocking {
        failure("INVALID_CREDENTIALS")
        assertEquals(
            "INVALID_CREDENTIALS",
            (runCatching { sessions.login(input, store) }.exceptionOrNull() as ApiFailure).code,
        )
        tokens()
        reply(data.replace(store, UUID.randomUUID().toString()))
        assertTrue(runCatching { sessions.login(input, store) }.isFailure)
        assertNull(vault.value)
    }

    @Test
    fun nonImageOrRedirectCannotBecomeALogo() = runBlocking {
        val c = decode(name)
        val url = shop.origin + "/api/v1/stores/$store/logo/" + c.branding.brandingRevision
        val withLogo = c.copy(branding = c.branding.copy(logoUrl = url))
        http.enqueue(MockResponse().setHeader("Content-Type", "text/html").setBody("<html/>"))
        assertTrue(runCatching { api.logo(withLogo) }.isFailure)
        http.enqueue(
            MockResponse().setResponseCode(302).setHeader("Location", http.url("/elsewhere"))
        )
        assertTrue(runCatching { api.logo(withLogo) }.isFailure)
        assertEquals(2, http.requestCount)
    }

    @Test
    fun lostOrderResponseReusesReceipt() {
        runBlocking {
            http.enqueue(
                MockResponse()
                    .setSocketPolicy(okhttp3.mockwebserver.SocketPolicy.DISCONNECT_AFTER_REQUEST)
            )
            reply("""{"data":{"id":"$id","ref":"ZS-DEMO"},$meta}""")
            val body = """{"command":{"action":"submit","quote":"demo"}}"""
            val receipt = UUID.randomUUID().toString()
            val guest = "a".repeat(43)
            val result = api.orders(body, guest, receipt, null)
            assertEquals(id, result.getString("id"))
            assertEquals(2, http.requestCount)
            repeat(2) {
                val attempt = http.takeRequest()
                assertEquals(receipt, attempt.getHeader("Idempotency-Key"))
                assertEquals(guest, attempt.getHeader("X-Cart-Token"))
                assertEquals(body, attempt.body.readUtf8())
            }
        }
    }
}
