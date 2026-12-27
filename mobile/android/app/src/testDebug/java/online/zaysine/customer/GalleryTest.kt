package online.zaysine.customer

import android.graphics.Bitmap
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import java.io.File
import org.junit.*
import org.junit.Assert.*
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config as AndroidConfig
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@AndroidConfig(sdk = [35], qualifiers = "w390dp-h844dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class GalleryTest {
    @get:Rule val ui = createComposeRule()
    private lateinit var root: android.view.View
    private val design = mutableStateOf(Design.Boutique)
    private val my = mutableStateOf(false)
    private val dark = mutableStateOf(false)
    private val missing = mutableStateOf(false)

    private fun capture(name: String) {
        ui.waitUntil(5000) {
            ui.onAllNodesWithTag("pending-photo", useUnmergedTree = true)
                .fetchSemanticsNodes()
                .isEmpty()
        }
        val file =
            File("build/screens/${BuildConfig.FLAVOR}/${design.value.title.lowercase()}/$name.png")
        file.parentFile!!.mkdirs()
        val bitmap =
            ui.runOnIdle {
                Bitmap.createBitmap(root.width, root.height, Bitmap.Config.ARGB_8888).also {
                    root.draw(android.graphics.Canvas(it))
                }
            }
        file.outputStream().use { check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, it)) }
        bitmap.recycle()
    }

    private fun start() {
        preload(Design.Boutique)
        ui.setContent {
            root = LocalView.current
            val d = design.value
            val data =
                remember(d, missing.value) {
                    val base = sample(d)
                    if (missing.value)
                        base.copy(
                            name = "Long merchant name for modern shopping in Yangon",
                            cover = 0,
                            items =
                                base.items.map {
                                    it.copy(
                                        photos = emptyList(),
                                        title =
                                            Words(
                                                "An especially long product name with a range of multiple features",
                                                "ပစ္စည်း",
                                            ),
                                    )
                                },
                        )
                    else base
                }
            PreviewShop(d, my.value, dark.value, data) {}
        }
    }

    private fun preload(d: Design) {
        val data = sample(d)
        val resources = RuntimeEnvironment.getApplication().resources
        for (photo in data.items.flatMap { it.photos }) assertNotNull(
            loadPicture(resources, photo, true)
        )
        for (photo in listOf(data.cover, data.items.first().photos.first())) assertNotNull(
            loadPicture(resources, photo, false)
        )
    }

    private fun prepare(d: Design) {
        preload(d)
        ui.runOnIdle {
            design.value = d
            my.value = false
            dark.value = false
        }
        ui.onNodeWithTag("feature").assertExists()
        ui.onNodeWithText("Checkout").assertDoesNotExist()
    }

    private fun back() = ui.onNodeWithContentDescription("Back").performClick()

    @Test
    fun gallery() {
        start()
        for (d in Design.entries) {
            prepare(d)
            capture("home")
            ui.runOnIdle { my.value = true }
            ui.onNodeWithText("နမူနာ").assertExists()
            capture("my")
            ui.runOnIdle {
                my.value = false
                dark.value = true
            }
            capture("dark")
            ui.runOnIdle { dark.value = false }
            ui.onNodeWithTag("section-" + if (d.editorial) "Collections" else "Categories")
                .performScrollTo()
                .performClick()
            capture("categories")
            val first = sample(d).items.first()
            ui.onNodeWithText(first.category.en).performClick()
            capture("listing")
            ui.onNodeWithTag("item-" + first.id).performClick()
            capture("detail")
            ui.onNodeWithTag("gallery").performClick()
            ui.onNodeWithText("Crop").assertExists()
            ui.onNodeWithTag("choice1").performScrollTo().performClick().assertIsSelected()
            back()
            ui.onNodeWithTag("item-" + first.id).assertIsDisplayed()
            back()
            back()
            if (d == Design.Luxe) ui.onNodeWithContentDescription("Search products").performClick()
            else ui.onNodeWithText("Search products").performScrollTo().performClick()
            ui.onNodeWithTag("query").performTextInput(first.category.en)
            ui.onNodeWithText("Lowest price").performClick()
            if (d == Design.Catalog) ui.onNodeWithText("List view").performClick()
            capture("search")
            ui.onNodeWithTag("query").performTextReplacement("xxxxxx")
            ui.onNodeWithText("No matches. Try another name.").assertExists()
            back()
        }
        ui.runOnIdle { missing.value = true }
        capture("missing")
        ui.onNodeWithTag("feature").performClick()
        capture("long")
    }

    private fun widths(name: String, scale: Float) {
        RuntimeEnvironment.setFontScale(scale)
        start()
        for (d in Design.entries) {
            prepare(d)
            capture(name)
        }
    }

    @Test
    @AndroidConfig(sdk = [35], qualifiers = "w320dp-h568dp-xhdpi")
    fun small() = widths("small", 1f)

    @Test
    @AndroidConfig(sdk = [35], qualifiers = "w412dp-h892dp-xhdpi")
    fun large() = widths("large", 1.5f)

    @Test
    @AndroidConfig(sdk = [35], qualifiers = "w360dp-h720dp-xhdpi")
    fun medium() = widths("medium", 1.3f)

    @Test
    @AndroidConfig(sdk = [35], qualifiers = "w760dp-h400dp-land-xhdpi")
    fun wide() = widths("wide", 1f)
}
