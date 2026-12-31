package online.zaysine.merchant

import android.graphics.Bitmap
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import java.io.File
import kotlinx.serialization.json.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "w390dp-h844dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class GalleryTest {
    @get:Rule val ui = createComposeRule()
    lateinit var root: android.view.View
    val shop = MobileStoresItem("shop", "XYZ Fashion", "xyz.localhost", "OWNER")
    val owner =
        "sale order search contacts report expenses expense close cash access staff products inventory receipt return override discount payment evidence fulfil export"
    val order =
        obj(
            "id" to "a",
            "ref" to "ZS-580B27",
            "total" to "70000",
            "payment" to "paid",
            "state" to "completed",
            "source" to "pos",
        )
    val line =
        obj(
            "name" to "Korean Dress",
            "label" to "Black / M",
            "price" to 35000,
            "quantity" to 2,
            "total" to 70000,
        )
    val snap =
        obj(
            "items" to JsonArray(listOf(line)),
            "seller" to shop.name,
            "total" to 70000,
            "method" to "Cash",
            "fee" to 0,
            "discount" to 0,
            "customer" to obj("name" to "May Demo", "town" to "Hlaing", "address" to "Test street"),
        )
    val receipt =
        order.with(
            "snapshot" to snap,
            "collected" to "70000",
            "created" to "2026-03-15",
            "change_due" to 30000,
            "tender" to 100000,
        )
    val totals =
        obj(
            "sales" to "250000",
            "collected" to "400000",
            "placed" to "6",
            "completed" to "2",
            "pending" to "3",
            "review" to "1",
            "dispatch" to "2",
            "low" to "4",
            "sold" to "1",
            "cod" to "80000",
            "outstanding" to "80000",
            "refunded" to 20000,
            "expenses" to 30000,
        )
    val report =
        obj(
            "from" to "2026-03-15",
            "totals" to totals,
            "recent" to JsonArray(listOf(order)),
            "estimate" to obj("known" to 2, "sold" to 3, "profit" to 44422),
        )
    val item = line.with("available" to 28, "tracked" to true, "live" to true)

    fun start(): Desk {
        val d = Desk(RuntimeEnvironment.getApplication())
        d.shops =
            listOf(shop, MobileStoresItem("other", "ABC Electronics", "abc.localhost", "STAFF"))
        ui.setContent {
            root = LocalView.current
            d.Workspace()
        }
        return d
    }

    fun capture(
        d: Desk,
        name: String,
        p: String,
        body: JsonObject = empty,
        fields: JsonObject = empty,
        rows: List<JsonObject> = listOf(),
        role: String = "OWNER",
        caps: String = owner,
    ) {
        ui.runOnIdle {
            d.generation++
            d.page = p
            d.shop = if (p == "Login" || p == "Stores") null else shop
            d.ctx =
                obj(
                    "role" to role,
                    "today" to "2026-03-15",
                    "capabilities" to caps.split(" ").array(),
                    "methods" to
                        JsonArray(
                            listOf("cash", "KBZPay", "Wave Money").map {
                                obj("id" to it, "name" to it)
                            }
                        ),
                )
            d.fields = fields
            d.data = body
            d.results = rows
        }
        ui.waitForIdle()
        val f = File("build/screens/" + name + ".png")
        f.parentFile!!.mkdirs()
        val bitmap =
            ui.runOnIdle {
                Bitmap.createBitmap(root.width, root.height, Bitmap.Config.ARGB_8888).also {
                    root.draw(android.graphics.Canvas(it))
                }
            }
        f.outputStream().use { check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, it)) }
        bitmap.recycle()
    }

    @Test
    fun gallery() {
        val d = start()
        ui.runOnIdle {
            d.dark = false
            d.my = false
        }
        capture(d, "login", "Login")
        capture(d, "stores", "Stores")
        capture(d, "home", "Home", report)
        ui.onNodeWithText("Quick Sale").assertExists()
        capture(d, "cashier", "Home", role = "cashier", caps = "sale receipt order contacts")
        ui.onNodeWithText("Reports").assertDoesNotExist()
        capture(d, "fulfilment", "Home", role = "FULFILMENT", caps = "fulfil")
        ui.onNodeWithText("Quick Sale").assertDoesNotExist()
        capture(
            d,
            "orders",
            "Orders",
            obj(
                "orders" to
                    JsonArray(
                        listOf(
                            order,
                            order.with(
                                "source" to "social",
                                "ref" to "ZS-712BF0",
                                "payment" to "unpaid",
                                "state" to "pending",
                            ),
                        )
                    )
            ),
        )
        capture(d, "detail", "Order", receipt.with("actions" to listOf("note").array()))
        capture(
            d,
            "payment",
            "Order",
            receipt.with(
                "payment" to "submitted",
                "state" to "pending",
                "actions" to listOf("approve", "decline").array(),
                "collected" to 0,
            ),
        )
        val product =
            obj(
                "name" to "Korean Dress",
                "price" to 35000,
                "status" to "published",
                "variants" to
                    JsonArray(listOf(item, item.with("label" to "Blue / L", "available" to 19))),
            )
        val list = obj("products" to JsonArray(listOf(product)))
        capture(d, "products", "Products", list)
        capture(d, "collection", "Collection", fields = obj("name" to "Summer", "visible" to true))
        capture(d, "bulk", "Products", list, obj("batch" to true))
        capture(d, "new-product", "Product", list, product)
        capture(d, "variants", "Product", list, product.with("advanced" to true))
        ui.onNodeWithText("Variant 1").performScrollTo()
        ui.waitForIdle()
        snapshot("variant-editor")
        capture(d, "inventory", "Inventory", list)
        val caption = "Korea Design အသစ်လေးရောက်ပါပြီ\n၃၅၀၀၀ ကျပ်\nBlack White Pink\nS M L XL"
        val photo = d.media.copy(File("../../../public/studio/shop3.webp").inputStream())
        capture(
            d,
            "share",
            "Import",
            obj("enabled" to true, "simulation" to true),
            obj("caption" to caption, "files" to JsonArray(listOf(photo))),
        )
        ui.waitForIdle()
        snapshot("share")
        val job =
            obj(
                "state" to "review",
                "caption" to caption,
                "suggestions" to obj("items" to JsonArray(listOf(product))),
            )
        capture(d, "ai", "Review", obj("job" to job))
        capture(
            d,
            "clarify",
            "Review",
            obj(
                "job" to
                    job.with("state" to "clarify", "warning" to "price", "suggestions" to empty)
            ),
        )
        capture(d, "sale", "Sale", rows = listOf(item))
        val basket =
            obj("lines" to JsonArray(listOf(line)), "confirmed" to true, "tender" to "100000")
        capture(d, "cash", "Sale", fields = basket, role = "cashier", caps = "sale receipt")
        capture(d, "receipt", "Receipt", receipt)
        capture(d, "social", "Social", fields = obj("detail" to "Messenger", "name" to "May Demo"))
        capture(
            d,
            "customers",
            "Customers",
            rows = listOf(obj("name" to "May Demo", "town" to "Hlaing", "phone" to "09123456789")),
        )
        capture(
            d,
            "expense",
            "Expense",
            fields = obj("amount" to "30000", "category" to "Packaging"),
        )
        capture(
            d,
            "close",
            "Close",
            totals.with(
                "collections" to 0,
                "refunds" to 20000,
                "net" to 200000,
                "additions" to 0,
                "withdrawals" to 0,
            ),
            obj("opening" to "100000", "counted" to "300000"),
        )
        capture(d, "report", "Reports", report)
        ui.onNodeWithText("Estimated gross profit").performScrollTo()
        ui.waitForIdle()
        snapshot("profit")
        capture(
            d,
            "staff",
            "Staff",
            rows =
                listOf(
                    obj(
                        "role" to "STAFF",
                        "status" to "ACTIVE",
                        "name" to "Counter team",
                        "preset" to "cashier",
                    )
                ),
        )
        capture(d, "telegram", "Telegram", obj("telegram" to true))
        ui.runOnIdle { d.online = false }
        capture(d, "offline", "Recovery")
        ui.runOnIdle {
            d.online = true
            d.dark = true
        }
        capture(d, "dark", "Home", report)
        ui.runOnIdle {
            d.my = true
            d.dark = false
        }
        capture(d, "burmese", "Home", report)
        capture(d, "my-login", "Login")
        capture(d, "my-orders", "Orders", obj("orders" to JsonArray(listOf(order))))
        ui.onAllNodesWithText("ပြီးစီးပြီ", substring = true).assertCountEquals(2)
        capture(
            d,
            "my-share",
            "Import",
            obj("enabled" to true, "simulation" to true),
            obj("caption" to caption, "files" to JsonArray(listOf(photo))),
        )
        capture(d, "my-review", "Review", obj("job" to job))
        capture(d, "my-product", "Product", list, product)
        capture(d, "my-cash", "Sale", fields = basket, role = "cashier", caps = "sale receipt")
        capture(d, "my-stock", "Inventory", list)
        capture(d, "my-collection", "Collection", fields = obj("name" to "အင်္ကျီ"))
        capture(d, "my-bulk", "Products", list, obj("batch" to true))
        capture(d, "my-receipt", "Receipt", receipt)
        capture(d, "my-report", "Reports", report)
        capture(d, "my-telegram", "Telegram", obj("telegram" to true))
    }

    fun snapshot(name: String) {
        val bitmap =
            ui.runOnIdle {
                Bitmap.createBitmap(root.width, root.height, Bitmap.Config.ARGB_8888).also {
                    root.draw(android.graphics.Canvas(it))
                }
            }
        File("build/screens/" + name + ".png").outputStream().use {
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, it)
        }
        bitmap.recycle()
    }

    @Test
    @Config(sdk = [35], qualifiers = "w320dp-h568dp-xhdpi")
    fun compact() {
        val d = start()
        capture(d, "small", "Home", report)
        capture(d, "compact-sale", "Sale", rows = listOf(item))
        ui.onNodeWithText("Korean Dress").performClick()
        ui.onNodeWithText("Basket").assertExists()
        RuntimeEnvironment.setFontScale(1.3f)
        capture(d, "large-font", "Sale", rows = listOf(item))
    }
}
