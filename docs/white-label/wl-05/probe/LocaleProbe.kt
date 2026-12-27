package online.zaysine.customer

import androidx.compose.runtime.collectAsState
import android.os.Handler
import android.os.Looper
import kotlinx.coroutines.android.asCoroutineDispatcher
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config as AndroidConfig
import org.robolectric.annotation.GraphicsMode

/** Real loopback configuration, Android preferences and the same view model as MainActivity. */
@RunWith(RobolectricTestRunner::class)
@AndroidConfig(sdk = [35], qualifiers = "w390dp-h844dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class LocaleProbe {
    @get:Rule val ui = createComposeRule()

    @Test
    fun liveSettings() {
        assumeTrue(System.getenv("WL_LIVE") == "true")
        check(Shop().origin == "http://localhost:3030")
        val model = CustomerModel(RuntimeEnvironment.getApplication())
        // Constrain emissions to the Android looper even with the unconfined Compose test clock.
        val main = Handler(Looper.getMainLooper()).asCoroutineDispatcher()
        ui.setContent { Storefront(model.state.collectAsState(main).value, model) }
        fun wait(label: String) {
            try {
                ui.waitUntil(10000) { ui.onAllNodesWithText(label).fetchSemanticsNodes().isNotEmpty() }
            } catch (e: Throwable) {
                ui.onRoot().printToString().also { println(it) }
                throw e
            }
        }
        model.foreground()
        wait("Account")
        ui.onNodeWithText("Account").performClick()
        ui.onNodeWithContentDescription("Settings").performClick()
        ui.onNodeWithText("မြန်မာ").performClick()
        wait("ဆက်တင်များ")
        ui.onNodeWithText("English").performClick()
        wait("Settings")
        ui.onNodeWithText("Sample stores").performClick()
        ui.onNodeWithText("Market · Mango Basket").performClick()
        ui.onNodeWithText("Fresh picks").assertExists()
        ui.onNode(hasContentDescription("Back") and hasAnyAncestor(isDialog())).performClick()
        ui.onNodeWithText("Close").performClick()
        ui.onNodeWithText("မြန်မာ").performClick()
        wait("ဆက်တင်များ")
    }
}
