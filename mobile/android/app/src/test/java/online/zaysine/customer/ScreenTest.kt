package online.zaysine.customer

import android.graphics.Bitmap
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import java.io.File
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config as AndroidConfig
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@AndroidConfig(sdk = [35], qualifiers = "w390dp-h844dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class ScreenTest {
    @get:Rule val ui = createComposeRule()

    private lateinit var root: android.view.View

    private fun start(): androidx.compose.runtime.MutableState<ScreenState> {
        val input = javaClass.getResourceAsStream("/${BuildConfig.FLAVOR}-bootstrap.json")!!
        val config =
            json
                .decodeFromString<ResponseBody<Config>>(
                    input.bufferedReader().use { it.readText() }
                )
                .data
        val state = mutableStateOf(ScreenState(Phase.Ready(config), "en", config.branding))
        val model = CustomerModel(RuntimeEnvironment.getApplication())
        ui.setContent {
            root = LocalView.current
            Storefront(state.value, model)
        }
        return state
    }

    private fun capture(name: String) {
        val file = File("build/screens/${BuildConfig.FLAVOR}/$name.png")
        file.parentFile!!.mkdirs()
        val bitmap =
            ui.runOnIdle {
                Bitmap.createBitmap(root.width, root.height, Bitmap.Config.ARGB_8888).also {
                    root.draw(android.graphics.Canvas(it))
                }
            }
        file.outputStream().use { check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, it)) }
    }

    @Test
    fun guestAndLogin() {
        val state = start()
        ui.onNodeWithText("Our collection is coming soon").assertExists()
        ui.onNodeWithText("Checkout").assertDoesNotExist()
        ui.onNodeWithText("Cart").assertDoesNotExist()
        capture("home")
        ui.onAllNodesWithText("Store details").onFirst().performClick()
        ui.onNodeWithContentDescription("Back").assertExists()
        capture("details")
        ui.onNodeWithContentDescription("Back").performClick()
        ui.onNodeWithText("Account").performClick()
        ui.onNodeWithText("Sign in").assertExists()
        capture("login")
        ui.onNodeWithText("Create an account").performClick()
        ui.onNodeWithText("Full name").assertExists()
        capture("registration")
        ui.onNodeWithContentDescription("Back").performClick()
        ui.runOnIdle { state.value = state.value.copy(language = "my") }
        ui.onNodeWithText("အကောင့်ဝင်ရန်").assertExists()
        capture("login-my")
    }

    @Test
    @AndroidConfig(sdk = [35], qualifiers = "w320dp-h568dp-xhdpi")
    fun smallBurmese() {
        RuntimeEnvironment.setFontScale(1.3f)
        val state = start()
        ui.runOnIdle { state.value = state.value.copy(language = "my") }
        ui.onNodeWithText("အကောင့်").assertExists()
        capture("small-my")
        ui.onNodeWithText("အကောင့်").performClick()
        ui.onNodeWithText("အကောင့်ဝင်ရန်").performScrollTo().assertIsDisplayed()
    }

    @Test
    fun launcherArtwork() {
        val app = RuntimeEnvironment.getApplication()
        val drawable = app.getDrawable(R.mipmap.launcher)!!
        val icon = Bitmap.createBitmap(256, 256, Bitmap.Config.ARGB_8888)
        drawable.setBounds(0, 0, 256, 256)
        drawable.draw(android.graphics.Canvas(icon))
        val file = File("build/screens/${BuildConfig.FLAVOR}/launcher.png")
        file.parentFile!!.mkdirs()
        file.outputStream().use { check(icon.compress(Bitmap.CompressFormat.PNG, 100, it)) }
    }

    @Test
    fun settingsAndSignOut() {
        val state = start()
        ui.onNodeWithContentDescription("Settings").performClick()
        ui.onNodeWithText("မြန်မာ").assertExists()
        ui.onNodeWithContentDescription("Back").performClick()
        ui.runOnIdle {
            state.value =
                state.value.copy(
                    customer =
                        Account("test", "Local customer", BuildConfig.APP_UUID, "CUSTOMER", null)
                )
        }
        ui.onNodeWithText("Account").performClick()
        ui.onNodeWithText("Verified account").assertExists()
        capture("account")
        ui.onNodeWithText("Sign out").performClick()
        ui.onNodeWithText("Cancel").performClick()
        ui.onNodeWithText("Signed-in devices").assertExists()
    }

    @Test
    fun templateRefresh() {
        val state = start()
        val initial = state.value
        val config = (initial.phase as Phase.Ready).config
        for (d in Design.entries) {
            val next =
                config.copy(
                    schemaVersion = 2,
                    layout = Layout(d.title.lowercase(), 1, composition = d.defaults),
                )
            ui.runOnIdle { state.value = initial.copy(phase = Phase.Ready(next)) }
            ui.onNodeWithText("Our collection is coming soon").assertExists()
            ui.onNodeWithText("Search products").assertDoesNotExist()
            capture(d.title.lowercase() + "/empty")
        }
        ui.runOnIdle {
            state.value =
                state.value.copy(
                    decoration = config.branding.copy(primaryColor = "#136652"),
                    phase =
                        Phase.Ready(
                            config.copy(branding = config.branding.copy(primaryColor = "#136652"))
                        ),
                )
        }
        capture("rebrand")
        ui.onNodeWithText("Account").performClick()
        ui.runOnIdle { state.value = initial }
        ui.onNodeWithText("Sign in").assertExists()
        ui.runOnIdle { state.value = initial.copy(phase = Phase.Loading) }
        capture("loading")
    }

    @Test
    fun blockedAndRecovered() {
        val state = start()
        val ready = state.value
        for (code in listOf("OFFLINE", "UPDATE_REQUIRED", "APPLICATION_UNAVAILABLE")) {
            ui.runOnIdle { state.value = ready.copy(phase = Phase.Stopped(code)) }
            ui.onNodeWithText("Try again").assertExists()
            ui.onNodeWithText("Account").assertDoesNotExist()
            capture(code)
        }
        ui.runOnIdle { state.value = ready }
        ui.onNodeWithText("Account").assertExists()
    }

    @Test
    fun liveCatalogue() {
        val app = System.getenv("CATALOGUE_RENDER_APP") ?: return
        val id = System.getenv("CATALOGUE_RENDER_STORE")!!
        val api = Api(Shop(uuid = app, storeId = id, origin = "http://localhost:3030"))
        val design = mutableStateOf(Design.Boutique)
        val name = System.getenv("CATALOGUE_RENDER_NAME")!!
        val storeName = System.getenv("CATALOGUE_RENDER_TITLE")!!
        ui.setContent {
            root = LocalView.current
            val d = design.value
            androidx.compose.material3.MaterialTheme(
                colorScheme = palette(d.primary, d.tint, false)
            ) {
                androidx.compose.material3.Surface {
                    LiveShop(
                        Presentation(d, storeName, false),
                        api,
                        {
                            androidx.compose.material3.Text(
                                storeName,
                                style =
                                    androidx.compose.material3.MaterialTheme.typography
                                        .headlineMedium,
                                color = androidx.compose.material3.MaterialTheme.colorScheme.primary,
                            )
                        },
                        legacy = {},
                    )
                }
            }
        }
        ui.waitUntil(30000) { ui.onAllNodesWithText(name).fetchSemanticsNodes().isNotEmpty() }
        for (d in Design.entries) {
            ui.runOnIdle { design.value = d }
            ui.waitForIdle()
            Thread.sleep(1200)
            capture("live-" + d.title)
        }
        ui.onAllNodesWithText(name).onFirst().performClick()
        ui.waitUntil(30000) { ui.onAllNodesWithText("Share").fetchSemanticsNodes().isNotEmpty() }
        Thread.sleep(1200)
        capture("live-detail")
    }

    @Test
    fun liveCheckout() {
        val product = System.getenv("ORDER_RENDER_PRODUCT") ?: return
        val api =
            Api(
                Shop(
                    uuid = System.getenv("CATALOGUE_RENDER_APP")!!,
                    storeId = System.getenv("CATALOGUE_RENDER_STORE")!!,
                    origin = "http://localhost:3030",
                )
            )
        val design = mutableStateOf(Design.Boutique)
        val token =
            java.util.Base64.getUrlEncoder()
                .withoutPadding()
                .encodeToString(ByteArray(32).also { java.security.SecureRandom().nextBytes(it) })
        fun request(action: String) =
            kotlinx.coroutines.runBlocking {
                val c = org.json.JSONObject().put("action", action)
                if (action == "add")
                    c.put("product", product)
                        .put("variant", System.getenv("ORDER_RENDER_VARIANT")!!)
                        .put("quantity", 2)
                api.orders(
                    org.json.JSONObject().put("command", c).toString(),
                    token,
                    java.util.UUID.randomUUID().toString(),
                    null,
                )
            }
        request("add")
        val basket = request("cart")
        val page = mutableStateOf("cart")
        ui.setContent {
            root = LocalView.current
            val d = design.value
            val scope = androidx.compose.runtime.rememberCoroutineScope()
            val orders =
                androidx.compose.runtime.remember(page.value) {
                    Orders(api, RuntimeEnvironment.getApplication(), scope) { null }
                        .apply {
                            cart = basket
                            this.page = page.value
                        }
                }
            androidx.compose.material3.MaterialTheme(
                colorScheme = palette(d.primary, d.tint, d == Design.Luxe)
            ) {
                androidx.compose.material3.Surface {
                    OrderScreen(orders, Presentation(d, "Golden Rose Fashion", d == Design.Market))
                }
            }
        }
        for (d in Design.entries) {
            ui.runOnIdle { design.value = d }
            for (stage in listOf("cart", "checkout")) {
                ui.runOnIdle { page.value = stage }
                ui.waitForIdle()
                capture("orders-" + d.title + "-" + stage)
            }
        }
    }

    @Test
    fun confirmationWithLocalizedResources() {
        val context =
            RuntimeEnvironment.getApplication()
                .createConfigurationContext(android.content.res.Configuration())
        val receipt =
            org.json.JSONObject(
                """{"id":"demo","ref":"ZS-DEMO","state":"pending","payment":"awaiting","fulfilment":"unfulfilled","actions":["submitEvidence"],"timeline":[],"snapshot":{"customer":{"name":"Example"},"items":[],"payment":{"name":"Manual","holder":"","bank":"","account":"","instructions":""},"delivery":{"name":"Store","instructions":""},"contact":"","terms":"","fee":0,"total":1000,"subtotal":1000}}"""
            )
        var pickerOpened = false
        ui.setContent {
            val scope = androidx.compose.runtime.rememberCoroutineScope()
            val orders =
                androidx.compose.runtime.remember {
                    Orders(Api(Shop()), context, scope) { null }
                        .apply {
                            page = "detail"
                            cart = org.json.JSONObject("""{"items":[]}""")
                            data = receipt
                        }
                }
            androidx.compose.runtime.CompositionLocalProvider(
                androidx.compose.ui.platform.LocalContext provides context,
                LocalEvidencePicker provides
                    { callback ->
                        pickerOpened = true
                        callback(null)
                    },
            ) {
                OrderScreen(orders, Presentation(Design.Boutique, "Demo", false))
            }
        }
        ui.onNodeWithText("ZS-DEMO").assertExists()
        ui.onNodeWithText("Upload evidence").performScrollTo().performClick()
        ui.runOnIdle { check(pickerOpened) }
    }
}
