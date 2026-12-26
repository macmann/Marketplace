package online.zaysine.customer

import androidx.compose.ui.graphics.Color
import org.junit.Assert.*
import org.junit.Test

fun fixture(file: String) =
    requireNotNull(Shop::class.java.getResourceAsStream("/$file.json")).bufferedReader().use {
        it.readText()
    }

fun decode(file: String) = json.decodeFromString<ResponseBody<Config>>(fixture(file)).data

class ContractTest {
    private val shop = Shop()
    private val c = decode(BuildConfig.FLAVOR + "-bootstrap")

    private fun validate(value: Config) = shop.validate(value, c.store!!.id, null)

    @Test
    fun ownBrandAndCrossTenantDenial() {
        val x = decode("xyz-bootstrap")
        val b = decode("abc-bootstrap")
        assertNotEquals(x.store!!.id, b.store!!.id)
        assertEquals("#953c60", x.branding.primaryColor)
        assertEquals("#16558a", b.branding.primaryColor)
        assertEquals("my", b.localization.defaultLocale)
        assertEquals("en", x.localization.defaultLocale)
        assertEquals(BuildConfig.TEMPLATE, validate(c).layout.templateId + ".v1")
        assertFalse(c.capabilities.checkout || c.capabilities.shoppingCart)
        assertTrue(c.capabilities.customerAccounts)
        for (invalid in
            listOf(
                if (c == x) b else x,
                decode("ios-bootstrap"),
                decode("merchant-bootstrap"),
                c.copy(store = c.store!!.copy(id = java.util.UUID.randomUUID().toString())),
                c.copy(application = c.application.copy(channel = "PREVIEW")),
            )) {
            assertThrows(ApiFailure::class.java) { validate(invalid) }
        }
    }

    @Test
    fun fallbackAndErrors() {
        val fallback = decode("configuration-fallback")
        val app = fallback.application
        val adapted = Shop(app.id, app.identifier, "xyz.localhost")
        assertEquals(1, adapted.validate(fallback, fallback.store!!.id, null).presentationRevision)
        for ((file, code) in
            mapOf(
                "application-unavailable" to "APPLICATION_UNAVAILABLE",
                "store-unavailable" to "STORE_UNAVAILABLE",
                "update-required" to "UPDATE_REQUIRED",
            )) {
            val failure = json.decodeFromString<Failure>(fixture(file))
            assertEquals(code, failure.error.code)
            assertTrue(validId(failure.meta.requestId))
        }
        assertEquals(R.string.retired, message("APPLICATION_RETIRED"))
    }

    @Test
    fun rejectsUnknownStructureButAllowsExtraProperties() {
        val text = fixture(BuildConfig.FLAVOR + "-bootstrap").replaceFirst("{", """{"future":42,""")
        assertEquals(c, validate(json.decodeFromString<ResponseBody<Config>>(text).data))
        for (invalid in
            listOf(
                c.copy(schemaVersion = 4),
                c.copy(layout = c.layout.copy(templateId = "future")),
                c.copy(layout = c.layout.copy(sections = listOf("WebView"))),
                c.copy(localization = c.localization.copy(selectedLocale = "fr")),
            )) {
            assertThrows(ApiFailure::class.java) { validate(invalid) }
        }
        assertEquals(
            "UPDATE_REQUIRED",
            assertThrows(ApiFailure::class.java) { shop.copy(build = 1).validate(c, null, null) }
                .code,
        )
    }

    @Test
    fun themeAndLogoSafety() {
        val b =
            validate(
                    c.copy(
                        branding =
                            c.branding.copy(
                                primaryColor = "broken",
                                secondaryColor = "#010203",
                                logoUrl = "https://invalid.invalid/",
                            )
                    )
                )
                .branding
        assertEquals(BuildConfig.PRIMARY, b.primaryColor)
        assertEquals("#010203", b.secondaryColor)
        assertNull(b.logoUrl)
        assertNull(c.branding.logoUrl)
        assertEquals(Color.White, contrast(Color.Black))
        assertEquals(Color.Black, contrast(Color.White))
    }
}
