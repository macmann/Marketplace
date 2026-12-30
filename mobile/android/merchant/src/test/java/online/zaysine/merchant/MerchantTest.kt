package online.zaysine.merchant

import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import java.io.ByteArrayOutputStream
import kotlinx.serialization.json.*
import online.zaysine.secure.Vault
import org.junit.*
import org.junit.Assert.*
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

class Memory : Vault {
    var value: String? = null

    override fun read() = value

    override fun save(value: String) {
        this.value = value
    }

    override fun clear() {
        value = null
    }
}

class NativeContractsTest {
    @Test
    fun exactMoney() {
        val parsed =
            codec.decodeFromString<BusinessSaleResult>(
                """{"id":"one","revision":1,"ref":"ZS","total":999999999999,"change":30000,"source":"pos"}"""
            )
        assertEquals(999999999999L, parsed.total)
        assertEquals("30,000 MMK", money(parsed.change.toString()))
        assertEquals(
            "submit",
            ImportsSubmitRequest("caption", listOf(), JsonPrimitive("")).tree().str("action"),
        )
    }

    @Test
    fun liveNativeTransport() {
        Assume.assumeTrue(System.getenv("MERCHANT_LIVE") == "true")
        require(BuildConfig.ORIGIN == "http://localhost:3030")
        val secret = Memory()
        val api = Transport(secret)
        val shop =
            api.enter("xyz@wl.invalid", System.getenv("FIXTURE_PASSWORD")).first {
                it.domain == "xyz.localhost"
            }
        val rotated = Transport(secret)
        assertTrue(rotated.enter().any { it.id == shop.id })
        fun call(domain: String, body: JsonObject, key: String = uuid()) =
            rotated.command(rotated.actor, shop.id, domain, body, key)
        assertEquals(
            "OWNER",
            call("business", BusinessContextRequest().tree()).jsonObject.str("role"),
        )
        val item =
            call("business", BusinessSearchRequest(q = "KM").tree()).jsonArray.first().jsonObject
        val sale =
            BusinessSaleRequest(
                    lines =
                        listOf(
                            obj(
                                "variant" to item.str("variant"),
                                "quantity" to 2,
                                "expected" to 35000,
                            )
                        ),
                    method = "cash",
                    confirmed = true,
                    tender = 100000,
                )
                .tree()
        val key = uuid()
        assertEquals(30000L, call("estimate", sale).jsonObject.long("change"))
        val paid = call("business", sale, key)
        val reopened = Transport(secret)
        reopened.enter()
        val recovery =
            reopened.command(
                reopened.actor,
                shop.id,
                "business",
                BusinessRecoverRequest(operation = key).tree(),
            )
        assertEquals(paid, recovery)
        val receipt =
            reopened
                .command(
                    reopened.actor,
                    shop.id,
                    "business",
                    obj("action" to "receipt", "id" to paid.jsonObject.str("id")),
                )
                .jsonObject
        assertEquals(70000L, receipt.long("collected"))
        assertFalse(receipt.toString().contains("cost"))
        reopened.logout(false)
        assertNull(secret.read())
    }
}

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class MerchantTest {
    @Test
    fun offlineDraftIsolation() {
        val disk = mutableMapOf<String, Memory>()
        fun launch(identity: String, role: String = "OWNER") =
            Desk(RuntimeEnvironment.getApplication()) { _, name ->
                    disk.getOrPut(name) { Memory() }
                }
                .apply {
                    bindDrafts(identity, role)
                    page = "Sale"
                    online = false
                }
        launch("accountA-store1").set("tender" to "100000")
        assertTrue(launch("accountA-store2").read("Sale").isEmpty())
        assertTrue(launch("accountB-store1").read("Sale").isEmpty())
        assertTrue(launch("accountA-store1", "cashier").read("Sale").isEmpty())
        val restored = launch("accountA-store1")
        assertEquals("100000", restored.read("Sale").str("tender"))
        restored.discard()
        assertTrue(launch("accountA-store1").read("Sale").isEmpty())
    }

    @Test
    fun links() {
        val id = uuid()
        val base = "https://xyz.zaysine.online/manage/orders/" + id
        assertEquals(OrderLink("xyz.zaysine.online", id), orderLink(Uri.parse(base)))
        for (link in
            listOf(
                base + "?token=bad",
                base + "/edit",
                base.replace("https", "http"),
                base.replace("online", "online.example"),
                base.replace("xyz", "user@xyz"),
            )) {
            assertNull(orderLink(Uri.parse(link)))
        }
    }

    @Test
    fun incoming() {
        val a = Uri.parse("content://photos/a")
        val b = Uri.parse("content://photos/b")
        val single =
            Intent(Intent.ACTION_SEND)
                .setType("image/png")
                .putExtra(Intent.EXTRA_STREAM, a)
                .putExtra(Intent.EXTRA_TEXT, "Korea ၃၅၀၀၀ ကျပ်")
        assertEquals(listOf(a), sharedUris(single))
        assertTrue(incomingText(single).contains("၃၅"))
        val album =
            Intent(Intent.ACTION_SEND_MULTIPLE)
                .setType("image/*")
                .putParcelableArrayListExtra(Intent.EXTRA_STREAM, arrayListOf(b, a, b))
        assertEquals(listOf(b, a), sharedUris(album))
        assertEquals(listOf(b, a), sharedUris(Intent(album)))
        val data = ByteArrayOutputStream()
        Bitmap.createBitmap(40, 40, Bitmap.Config.ARGB_8888)
            .compress(Bitmap.CompressFormat.PNG, 100, data)
        org.robolectric.Shadows.shadowOf(RuntimeEnvironment.getApplication().contentResolver)
            .registerInputStream(a, data.toByteArray().inputStream())
        val files = Attachments(RuntimeEnvironment.getApplication())
        val row = files.copy(sharedUris(single)).single()
        assertEquals("image/png", row.str("mime"))
        assertTrue(files.file(row).isFile)
        files.clear()
        assertFalse(files.file(row).exists())
        assertTrue(runCatching { files.copy("bad".byteInputStream()) }.isFailure)
        assertTrue(
            runCatching {
                    sharedUris(
                        Intent(Intent.ACTION_SEND)
                            .putExtra(Intent.EXTRA_STREAM, Uri.parse("file:///private"))
                    )
                }
                .isFailure
        )
        val video = Intent(Intent.ACTION_SEND).setType("video/mp4").putExtra(Intent.EXTRA_STREAM, b)
        assertEquals(listOf(b), sharedUris(video))
        val ref = "https://www.tiktok.com/pilot"
        assertEquals(ref, reference("Caption " + ref))
        assertEquals("", reference("https://tiktok.com.invalid/"))
    }
}
