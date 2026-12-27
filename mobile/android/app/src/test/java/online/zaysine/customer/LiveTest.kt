package online.zaysine.customer

import java.util.UUID
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test

/** Disposable WL-03 only. Operator input is restricted to this app's build fixture. */
class LiveTest {
    private val password = System.getenv("FIXTURE_PASSWORD")
    private val shop = Shop()
    private val api = Api(shop)

    @Test
    fun liveRegistrationAndSessionLifecycle() {
        assumeTrue(System.getenv("WL_LIVE") == "true")
        require(shop.origin == "http://localhost:3030" && !password.isNullOrEmpty())
        runBlocking {
            val store = api.configuration(null, true, null).first!!.store!!
            assertEquals(store.name, api.publicStore(store.id).name)
            val email = UUID.randomUUID().toString() + "@wl.invalid"
            assertEquals(
                "VERIFICATION_REQUIRED",
                api.register(Register("Android guest", email, password)).state,
            )
            val failure =
                runCatching { api.login(Login(email, password)) }.exceptionOrNull() as ApiFailure
            assertEquals("VERIFICATION_REQUIRED", failure.code)
            val login = Login(BuildConfig.FLAVOR + "@wl.invalid", password)
            val first = api.login(login)
            val next = api.rotate(first.refreshToken)
            assertEquals(store.id, api.me(next.accessToken).storeId)
            val second = api.login(login)
            assertTrue(
                api.sessions(next.accessToken).any { it.current && it.id == first.sessionId }
            )
            assertTrue(api.revoke(next.accessToken, second.sessionId).revoked)
            assertTrue(api.logout(next.accessToken, false).revoked)
            assertTrue(runCatching { api.me(next.accessToken) }.exceptionOrNull() is ApiFailure)
            assertTrue(api.logout(api.login(login).accessToken, true).revoked)
        }
    }

    private fun operate(fields: String): String {
        val cmd = """{"id":"${shop.uuid}",$fields}"""
        val process =
            ProcessBuilder(
                    "node",
                    "--import",
                    "tsx",
                    "scripts/mobile.ts",
                    "operator@wl.invalid",
                    cmd,
                )
                .directory(java.io.File("../../.."))
                .start()
        process.outputStream.use { it.write(requireNotNull(password).toByteArray()) }
        check(process.waitFor() == 0)
        return process.inputStream.bufferedReader().use { it.readText() }
    }

    @Test
    fun liveChangeAndSuspension() {
        assumeTrue(System.getenv("WL_LIVE") == "true")
        require(
            System.getenv("DATABASE_URL")
                ?.matches(Regex("postgres://[^/]+@127[.]0[.]0[.]1:[0-9]+/wl_test")) == true
        )
        require(
            shop.origin == "http://localhost:3030" &&
                System.getenv("PLATFORM_ROOT_DOMAIN") == "localhost"
        )
        runBlocking {
            val (config, etag) = api.configuration(null, false, null)
            val current = shop.validate(config!!, null, null)
            assertNotNull(etag)
            assertNull(api.configuration(null, false, etag).first)
            val session =
                api.login(Login(BuildConfig.FLAVOR + "@wl.invalid", requireNotNull(password)))
            val draft = operate(""""action":"draft","template":"market.v1"""")
            val revision =
                json.parseToJsonElement(draft).jsonObject.getValue("revision").jsonPrimitive.int
            operate(""""action":"publish","revision":$revision""")
            try {
                val changed =
                    shop.validate(
                        api.configuration(null, false, etag).first!!,
                        current.store!!.id,
                        null,
                    )
                assertEquals("market", changed.layout.templateId)
                assertEquals(current.application, changed.application)
                assertEquals(current.branding, changed.branding)
                assertEquals(current.store!!.id, api.me(session.accessToken).storeId)
            } finally {
                operate(""""action":"recover","revision":${current.configurationRevision}""")
                api.logout(session.accessToken, false)
            }
            assertEquals(current.layout, api.configuration(null, false, null).first!!.layout)
            try {
                operate(""""action":"builds","minimum":2,"latest":11""")
                assertTrue(
                    api.configuration(null, false, etag).first!!.compatibility.updateRecommended
                )
                operate(""""action":"status","status":"SUSPENDED"""")
                val error =
                    runCatching { api.configuration(null, false, etag) }.exceptionOrNull()
                        as ApiFailure
                assertEquals("APPLICATION_UNAVAILABLE", error.code)
            } finally {
                operate(""""action":"status","status":"ACTIVE"""")
                operate(
                    """"action":"builds","minimum":${current.compatibility.minimumBuild},"latest":${current.compatibility.latestBuild}"""
                )
            }
        }
    }
}
