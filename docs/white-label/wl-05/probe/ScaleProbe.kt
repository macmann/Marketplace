package online.zaysine.customer

import androidx.compose.runtime.*
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config as AndroidConfig
import org.robolectric.annotation.GraphicsMode

/** Optional timing probe. Does not ship in either app or impose host-speed thresholds. */
@RunWith(RobolectricTestRunner::class)
@AndroidConfig(sdk = [35], qualifiers = "w390dp-h844dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class ScaleProbe {
    @get:Rule val ui = createComposeRule()

    @Test
    fun capturedComposition() {
        val config = decode("luxe-v2")
        val d = Templates.registry.getValue(config.layout.templateId + ".v1")
        val demo = sample(d)
        val fields = config.layout.composition!!
        val layout = mutableStateOf(fields)
        ui.setContent {
            val p = Presentation(d, demo.name, false, demo, blocks = layout.value)
            Shopping(p, {}, {})
        }
        ui.onNodeWithTag("feature").assertDoesNotExist()
        ui.onNodeWithText("Special offers").assertIsDisplayed()
        val offer = demo.items.first()
        ui.onNodeWithTag("item-" + offer.id).assertIsDisplayed()
        ui.onNodeWithTag("item-" + demo.items[1].id).assertDoesNotExist()
        val updated = fields.map {
            if (it.type == Kind.Products) it.copy(
                maxItems = 1, heading = Words("Just one", "တစ်ခု")
            ) else it
        }
        check(Templates.valid(config.layout.copy(composition = updated), 2))
        ui.runOnIdle { layout.value = updated }
        ui.onNodeWithText("Just one").assertIsDisplayed()
        ui.onNodeWithTag("item-" + demo.items[3].id).assertDoesNotExist()
        ui.runOnIdle { layout.value = updated.map {
            if (it.type == Kind.Products) it.copy(visible = false) else it
        } }
        ui.onNodeWithText("Just one").assertDoesNotExist()
        ui.onNodeWithTag("item-" + offer.id).assertDoesNotExist()
    }

    @Test
    fun largeFixture() {
        val design = mutableStateOf(Design.Market)
        val seed = sample(design.value)
        val data = seed.copy(items = List(1200) { seed.items[it % seed.items.size].copy(id = "p$it") })
        val vm = Runtime.getRuntime()
        fun heap() = (vm.totalMemory() - vm.freeMemory()) / 1048576
        var start = System.nanoTime()
        fun checkpoint(name: String) {
            ui.waitForIdle()
            println("WL05 $name elapsedMs=" + (System.nanoTime() - start) / 1000000 + " heapMiB=" + heap())
            start = System.nanoTime()
        }
        ui.setContent {
            val current = design.value
            PreviewShop(current, false, false, if (current == Design.Market) data else sample(current)) {}
        }
        ui.onNodeWithTag("feature").assertExists()
        checkpoint("compose")
        ui.onNodeWithTag("feature").performClick()
        ui.onNodeWithTag("item-p0").assertIsDisplayed()
        ui.onNodeWithTag("item-p1199").assertDoesNotExist()
        checkpoint("open")
        ui.onNodeWithTag("feed").performScrollToIndex(400)
        ui.onNodeWithTag("item-p1199").assertIsDisplayed().performClick()
        ui.onNodeWithTag("gallery").assertExists()
        ui.onNodeWithContentDescription("Back").performClick()
        ui.onNodeWithTag("item-p1199").assertIsDisplayed()
        checkpoint("lastAndBack")
        ui.onNodeWithTag("item-p1199").performClick()
        ui.runOnIdle { design.value = Design.Luxe }
        ui.onNodeWithTag("gallery").assertDoesNotExist()
        ui.onNodeWithText("A quiet ritual").assertExists()
        checkpoint("switchDuringDetail")
    }
}
