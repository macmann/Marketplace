package online.zaysine.merchant

import android.content.Intent
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import androidx.activity.compose.*
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.*
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import java.io.File
import kotlinx.coroutines.*
import kotlinx.serialization.json.*

@Composable
fun Desk.Thumb(id: String, local: JsonObject = empty) {
    var bitmap by remember(id, local) { mutableStateOf<android.graphics.Bitmap?>(null) }
    LaunchedEffect(id, local) {
        if (local.containsKey("local") && !local.str("mime").startsWith("video")) {
            bitmap =
                withContext(Dispatchers.IO) {
                    val path = media.file(local).path
                    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                    BitmapFactory.decodeFile(path, options)
                    options.inJustDecodeBounds = false
                    options.inSampleSize = 1
                    while (
                        maxOf(options.outWidth, options.outHeight) / options.inSampleSize > 384
                    ) options.inSampleSize *= 2
                    BitmapFactory.decodeFile(path, options)
                }
        } else if (id.isNotBlank() && online) {
            val raw =
                runCatching {
                        call("preview", obj("action" to "card", "id" to id)).jsonObject.str("image")
                    }
                    .getOrNull()
            if (raw != null)
                bitmap =
                    withContext(Dispatchers.Default) {
                        val bytes = Base64.decode(raw, Base64.DEFAULT)
                        BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                    }
        }
    }
    val image = bitmap
    Box(
        Modifier.padding(end = 10.dp)
            .size(52.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(MaterialTheme.colorScheme.secondaryContainer),
        contentAlignment = Alignment.Center,
    ) {
        if (image != null)
            Image(
                image.asImageBitmap(),
                null,
                Modifier.fillMaxSize(),
                contentScale = ContentScale.Crop,
            )
        else Icon(Icons.Default.ShoppingCart, null)
    }
}

@Composable
fun Desk.MediaPicker() {
    val c = LocalContext.current
    val target = File(c.cacheDir, "capture/camera.jpg")
    val take =
        rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
            if (ok) camera(target) else target.delete()
        }
    val pick =
        rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) {
            if (it.isNotEmpty()) attach(it)
        }
    Row(full, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(Modifier.weight(1f)) {
            Action(t("Gallery", "ပုံရွေးရန်")) {
                pick.launch(arrayOf("image/jpeg", "image/png", "image/webp", "video/mp4"))
            }
        }
        Box(Modifier.weight(1f)) {
            Action(t("Camera", "ကင်မရာ")) {
                runCatching {
                        target.parentFile?.mkdirs()
                        take.launch(
                            FileProvider.getUriForFile(c, c.packageName + ".capture", target)
                        )
                    }
                    .onFailure { message = t("Camera unavailable", "ကင်မရာမရှိပါ") }
            }
        }
    }
    items("files").forEachIndexed { i, row ->
        Row(verticalAlignment = Alignment.CenterVertically) {
            Thumb(row.str("id"), row)
            Text(if (i == 0) t("Cover", "မျက်နှာဖုံး") else (i + 1).toString(), Modifier.weight(1f))
            if (i > 0)
                TextButton(
                    onClick = {
                        val list = items("files").toMutableList()
                        list.add(i - 1, list.removeAt(i))
                        putRows("files", list)
                    },
                    enabled = !busy,
                ) {
                    Text("↑")
                }
            TextButton(
                onClick = {
                    removeFile(row)
                    putRows("files", items("files").filterIndexed { index, _ -> index != i })
                },
                enabled = !busy,
            ) {
                Text(t("Remove", "ဖယ်ရန်"))
            }
        }
    }
}

@Composable
fun Desk.Catalogue() {
    when (page) {
        "Collection" -> CollectionEditor()
        "Product" -> Product()
        "Import",
        "Review" -> Imports()
        "Stock" ->
            Panel {
                Heading(get("label"))
                Line(t("Available", "လက်ကျန်"), get("available"))
                Options(
                    "kind",
                    listOf(
                        "receive" to t("Receive", "ဝင်"),
                        "damage" to t("Damage", "ပျက်"),
                        "correction" to t("Correct", "ပြင်"),
                    ),
                    "receive",
                )
                if (get("kind") == "correction") Tick("decrease", t("Decrease", "လျှော့မည်"))
                Field("quantity", t("Units", "အရေအတွက်"), number = true)
                Field("reason", t("Reason", "အကြောင်းပြချက်"))
                Action(
                    t("Adjust stock", "လက်ကျန်ပြင်မည်"),
                    true,
                    online && num("quantity") > 0 && get("reason").isNotBlank(),
                ) {
                    task {
                        submit(
                            "catalogue",
                            obj(
                                "action" to "adjust",
                                "move" to
                                    obj(
                                        "variant" to get("id"),
                                        "quantity" to num("quantity"),
                                        "kind" to get("kind", "receive"),
                                        "reason" to get("reason"),
                                        "decrease" to fields.yes("decrease"),
                                    ),
                            ),
                            "Inventory",
                        )
                    }
                }
                results.forEach {
                    Line(
                        it.str("kind") + " × " + it.str("quantity"),
                        it.str("balance"),
                        it.str("reason"),
                    )
                }
            }
        else -> {
            if (page == "Products")
                Action(t("＋ Add product", "ပစ္စည်းအသစ်"), true) { go("Product") }
            if (page == "Products") Batch()
            Panel {
                Search()
                Options(
                    "filter",
                    listOf("all", "published", "draft", "unpublished", "archived", "sold", "low")
                        .map { it to labelFor(it) },
                    "all",
                    true,
                )
                Options(
                    "category",
                    listOf("" to t("Categories", "အမျိုးအစား")) +
                        data.rows("categories").map {
                            it.str("id") to it.str(if (my) "name_my" else "name_en")
                        },
                    "",
                    true,
                )
                if (data.rows("collections").isNotEmpty())
                    Options(
                        "collection",
                        listOf("" to t("Collections", "အစုများ")) +
                            data.rows("collections").map { it.str("id") to it.str("name") },
                        "",
                        true,
                    )
            }
            Panel {
                if (!busy && data.rows("products").isEmpty())
                    Hint(t("No products found", "ပစ္စည်းမရှိပါ"))
                data.rows("products").forEach { p ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        if (page == "Products" && fields.yes("batch"))
                            Checkbox(
                                fields.yes("bulk-" + p.str("id")),
                                { set("bulk-" + p.str("id") to it) },
                                enabled = !busy,
                            )
                        Thumb(p.rows("media").firstOrNull()?.str("id").orEmpty())
                        Box(Modifier.weight(1f)) {
                            Line(p.str("name"), p.cash("price"), labelFor(p.str("status"))) {
                                go("Product", obj("id" to p.str("id")))
                            }
                        }
                    }
                    if (page == "Inventory")
                        p.rows("variants").forEach { v ->
                            Line(
                                v.str("label", p.str("name")),
                                if (v.yes("tracked")) v.str("available") else v.str("availability"),
                            ) {
                                if (v.yes("tracked")) go("Stock", v)
                                else go("Product", obj("id" to p.str("id")))
                            }
                        }
                    HorizontalDivider()
                }
                Pages(data.yes("more"))
            }
        }
    }
}

@Composable
fun Desk.Product() {
    val c = LocalContext.current
    val existing = get("id").isNotBlank()
    if (existing && !fields.containsKey("revision")) return
    val variants = items("variants").ifEmpty { listOf(obj("availability" to "available")) }
    val channels = fields.child("channels")
    Panel {
        MediaPicker()
        Field("name", t("Product name", "ပစ္စည်းအမည်"))
        Field("price", t("Price · MMK", "ရောင်းဈေး"), number = true)
        Options(
            "availability",
            listOf(
                "available" to t("Available", "ရှိသည်"),
                "sold" to t("Sold out", "ကုန်ပြီ"),
                "preorder" to t("Preorder", "ကြိုမှာရန်"),
            ),
            variants.first().str("availability", "available"),
        )
        Options(
            "category",
            data.rows("categories").map { it.str("id") to it.str(if (my) "name_my" else "name_en") },
        )
        Tick("advanced", t("Variants, details & channels", "အမျိုးကွဲနှင့် ဆက်တင်များ"))
    }
    val cleaned =
        variants.mapIndexed { i, v ->
            val name = "v" + i
            val base = v.only("id options sku image enabled low price tracked")
            base.with(
                "label" to get(name, v.str("label")),
                "availability" to
                    get(name + "status", get("availability", v.str("availability", "available"))),
                "price" to get(name + "price", v.str("price")).toLongOrNull(),
                "tracked" to
                    (fields[name + "track"]?.jsonPrimitive?.booleanOrNull ?: v.yes("tracked")),
                "initial" to num(name + "start"),
                "low" to get(name + "low", v.str("low")).toLongOrNull(),
            )
        }
    if (fields.yes("advanced")) {
        Panel {
            Field("description", t("Description", "ဖော်ပြချက်"), multi = true)
            Field("original", t("Original price", "မူလဈေး"), number = true)
            Field("cost", t("Private cost", "အရင်းဈေး"), number = true)
            Field("sku", "SKU")
            Tick("square", t("Square crop for new photos", "အသစ်ကို စတုရန်းဖြတ်မည်"))
            for (k in listOf("web", "app", "market")) Tick(
                k,
                when (k) {
                    "app" -> "Customer app"
                    "market" -> "ZaySine Marketplace"
                    else -> "Storefront"
                },
                channels[k]?.jsonPrimitive?.booleanOrNull ?: (k != "market"),
            )
            data.rows("collections").forEach {
                Tick(it.str("id"), it.str("name"), it.str("id") in fields.strings("collections"))
            }
        }
        variants.forEachIndexed { i, v ->
            val name = "v" + i
            Panel {
                Heading(t("Variant ", "အမျိုးကွဲ ") + (i + 1))
                Field(name, t("Colour / size", "အရောင် / အရွယ်"), v.str("label"))
                Field(name + "price", t("Variant price", "ဈေး"), v.str("price"), true)
                Options(
                    name + "status",
                    listOf("available", "sold", "preorder").map { it to labelFor(it) },
                    get("availability", v.str("availability", "available")),
                )
                if (!v.containsKey("id"))
                    Tick(
                        name + "track",
                        t("Track exact quantity", "အရေအတွက်မှတ်ရန်"),
                        v.yes("tracked"),
                    )
                if (cleaned[i].yes("tracked")) {
                    if (!v.containsKey("id"))
                        Field(name + "start", t("Initial units", "အစလက်ကျန်"), number = true)
                    else Line(t("Available", "လက်ကျန်"), v.str("available"))
                    Field(name + "low", t("Low threshold", "အနည်းဆုံးလက်ကျန်"), v.str("low"), true)
                }
            }
        }
        Action(t("＋ Another variant", "အမျိုးကွဲထပ်ထည့်ရန်")) {
            putRows("variants", variants + obj("availability" to "available"))
        }
    }
    if (fields.child("source").str("type") == "import")
        Tick(
            "reviewed",
            t("I checked the suggested prices and availability", "ဈေးနှင့်လက်ကျန် စစ်ပြီးပါပြီ"),
        )
    if (get("status") != "archived")
        for (publish in listOf(false, true)) {
            Action(
                if (publish) t("Publish product", "တင်မည်")
                else t("Save without publishing", "မူကြမ်းသိမ်းရန်"),
                publish,
                online &&
                    data.isNotEmpty() &&
                    (!publish ||
                        fields.child("source").str("type") != "import" ||
                        fields.yes("reviewed")),
            ) {
                task {
                    val ids = sendFiles("upload")
                    val selected =
                        data
                            .rows("collections")
                            .map { it.str("id") }
                            .filter {
                                fields[it]?.jsonPrimitive?.booleanOrNull
                                    ?: (it in fields.strings("collections"))
                            }
                    val product =
                        fields
                            .only(
                                "name description sku translations attributes tags featured position source"
                            )
                            .with(
                                "original" to get("original").toLongOrNull(),
                                "cost" to get("cost").toLongOrNull(),
                                "category" to get("category").ifBlank { null },
                                "price" to num("price"),
                                "variants" to JsonArray(cleaned),
                                "media" to ids.array(),
                                "collections" to selected.array(),
                                "channels" to
                                    JsonObject(
                                        listOf("web", "app", "market").associateWith {
                                            fields[it]
                                                ?: channels[it]
                                                ?: JsonPrimitive(it != "market")
                                        }
                                    ),
                            )
                    submit(
                        "catalogue",
                        obj(
                            "action" to "save",
                            "product" to product,
                            "publish" to publish,
                            "reviewed" to fields.yes("reviewed"),
                            "id" to get("id").ifBlank { null },
                            "revision" to get("revision").toLongOrNull(),
                        ),
                        "Products",
                    )
                }
            }
        }
    if (existing) {
        if (get("status") == "published") {
            val url = "https://" + shop?.domain + "/products/" + get("slug")
            Action(t("Share product", "မျှဝေရန်")) { c.share(url) }
            Action(t("View storefront", "ဆိုင်တွင်ကြည့်ရန်")) { c.browse(url) }
            if (channels.yes("market") && data.yes("market"))
                Action("ZaySine Marketplace") {
                    c.browse("https://${BuildConfig.LINK_ROOT}/shop/" + get("id"))
                }
        }
        val choices =
            if (get("status") == "archived") listOf("restore")
            else
                listOf("duplicate", "available", "sold", "archive") +
                    if (get("status") == "published") listOf("unpublish") else emptyList()
        choices.forEach { op ->
            Action(op.replaceFirstChar { it.uppercase() }, false, online) {
                task {
                    submit(
                        "catalogue",
                        obj(
                            "action" to "bulk",
                            "operation" to op,
                            "items" to JsonArray(listOf(fields.only("id revision"))),
                        ),
                        "Products",
                    )
                }
            }
        }
    }
    Action(t("Discard changes", "မူကြမ်းဖျက်မည်")) {
        discard()
        go("Products")
    }
}

fun android.content.Context.browse(url: String) {
    runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
}

@Composable
fun Desk.Imports() {
    if (page == "Import") {
        Panel {
            Heading(shop?.name.orEmpty())
            Hint(
                if (data.yes("simulation")) t("Development simulation", "စမ်းသပ်မှု")
                else
                    t(
                        "Selected media and text will be sent for assisted analysis after approval.",
                        "ခွင့်ပြုပြီးမှ AI သို့ ပို့မည်",
                    )
            )
            Field("caption", t("Caption or link", "စာသား သို့မဟုတ် လင့်ခ်"), multi = true)
            val link = reference(get("caption"))
            if (link.isNotBlank())
                Hint(
                    t(
                        "Attach the original photo, video or screenshot. Social links are references only.",
                        "မူရင်းပုံ သို့မဟုတ် ဗီဒီယို ထည့်ပါ",
                    )
                )
            MediaPicker()
            Tick("consent", t("Allow AI analysis for this store", "ဤဆိုင်အတွက် AI သုံးခွင့်ပြုမည်"))
            Action(
                t("Prepare draft", "မူကြမ်းပြင်ဆင်ရန်"),
                true,
                online &&
                    fields.yes("consent") &&
                    data.yes("enabled") &&
                    (link.isEmpty() || items("files").isNotEmpty()),
            ) {
                task {
                    val ids = sendFiles("attachment")
                    val r =
                        call(
                                "imports",
                                ImportsSubmitRequest(
                                        caption = get("caption"),
                                        reference = JsonPrimitive(link),
                                        media = ids,
                                    )
                                    .tree(),
                            )
                            .jsonObject
                    discard()
                    open("Review", obj("id" to r.str("id")))
                }
            }
            Action(t("Create manually", "ကိုယ်တိုင်တင်မည်")) {
                go(
                    "Product",
                    obj("description" to get("caption"), "files" to JsonArray(items("files"))),
                )
            }
            Action(t("Cancel & clear", "ပယ်ဖျက်ရန်")) {
                discard()
                go("Home")
            }
        }
        Panel {
            Heading(t("Import history", "တင်ခဲ့သောမှတ်တမ်း"))
            data.rows("jobs").forEach { job ->
                Line(job.str("title").ifBlank { "Media" }, job.str("state")) {
                    go("Review", obj("id" to job.str("id")))
                }
            }
        }
        return
    }
    val job = data.child("job")
    if (job.isEmpty()) return
    val id = job.str("id")
    Panel {
        Heading(job.str("state").replaceFirstChar { it.uppercase() })
        Hint(job.str("caption"))
        if (job.str("warning").isNotBlank() || job.str("match_id").isNotBlank())
            Hint(
                t("Possible duplicate or missing details. Review first.", "ထပ်နေနိုင်သည်။ စစ်ဆေးပါ")
            )
        if (job.str("state") in listOf("queued", "processing")) {
            LinearProgressIndicator(full)
            LaunchedEffect(id, job.str("state")) {
                while (page == "Review") {
                    delay(3500)
                    task { load() }
                }
            }
        }
        Field("clarify", t("Clarify price or details", "ဈေး သို့မဟုတ် အချက်အလက်ပြင်ရန်"))
        Action(t("Submit corrections", "ပြင်မည်"), false, get("clarify").isNotBlank()) {
            task {
                call("imports", obj("action" to "clarify", "caption" to get("clarify"), "id" to id))
                load()
            }
        }
        if (job.str("state") in listOf("failed", "busy", "quota", "clarify"))
            Action(t("Retry", "ပြန်ကြိုးစားရန်")) {
                task {
                    call("imports", obj("action" to "retry", "id" to id))
                    load()
                }
            }
        if (job.str("reference").isNotBlank())
            Action(t("Attach original media", "မူရင်းပုံထည့်ရန်")) {
                go("Import", obj("caption" to (job.str("caption") + " " + job.str("reference"))))
            }
    }
    job.child("suggestions").rows("items").forEachIndexed { i, item ->
        Panel {
            Field("name" + i, t("Product name", "အမည်"), item.str("name"))
            Field("price" + i, t("Check price · MMK", "ဈေးစစ်ပါ"), item.str("price"), true)
            Hint(item.str("description"))
            Hint(item.rows("variants").joinToString(" · ") { it.str("label") })
            Action(t("Save draft & review", "မူကြမ်းသိမ်းပြီး စစ်မည်"), true, online) {
                task {
                    val r =
                        call(
                                "imports",
                                obj(
                                    "action" to "draft",
                                    "slot" to i,
                                    "id" to id,
                                    "media" to job["media"],
                                    "name" to get("name" + i, item.str("name")),
                                    "price" to get("price" + i, item.str("price")).toLongOrNull(),
                                ),
                            )
                            .jsonObject
                    open("Product", obj("id" to r.str("product")))
                }
            }
        }
    }
}

fun Desk.selectedProducts() =
    data
        .rows("products")
        .filter { fields.yes("bulk-" + it.str("id")) }
        .map { it.only("id revision") }

@Composable
fun Desk.Batch() {
    Panel {
        Action(t("New collection", "အစုအသစ်")) { go("Collection") }
        data.rows("collections").forEach { group ->
            Line(group.str("name"), t("Edit", "ပြင်ရန်")) { go("Collection", group) }
        }
        Tick("batch", t("Select products on this page", "ဤစာမျက်နှာမှ ပစ္စည်းများရွေးပါ"))
        if (fields.yes("batch")) {
            Options(
                "operation",
                listOf(
                        "publish",
                        "unpublish",
                        "available",
                        "sold",
                        "archive",
                        "restore",
                        "duplicate",
                    )
                    .map { it to labelFor(it) },
                "available",
            )
            val selection = selectedProducts()
            val operation = get("operation", "available")
            var review by remember(selection, operation) { mutableStateOf(false) }
            Action(
                labelFor(operation) + " · " + selection.size,
                true,
                online && selection.size in 1..40,
            ) {
                review = true
            }
            if (review)
                AlertDialog(
                    onDismissRequest = { review = false },
                    title = { Text(labelFor(operation)) },
                    text = {
                        Column(Modifier.verticalScroll(rememberScrollState())) {
                            data
                                .rows("products")
                                .filter { fields.yes("bulk-" + it.str("id")) }
                                .forEach { Text(it.str("name")) }
                        }
                    },
                    confirmButton = {
                        TextButton(
                            onClick = {
                                review = false
                                task {
                                    submit(
                                        "catalogue",
                                        CatalogueBulkRequest(
                                                items = selection,
                                                operation = operation,
                                            )
                                            .tree(),
                                        "Products",
                                    )
                                }
                            }
                        ) {
                            Text(t("Confirm", "အတည်ပြုမည်"))
                        }
                    },
                    dismissButton = {
                        TextButton(onClick = { review = false }) { Text(t("Cancel", "ပယ်ဖျက်ရန်")) }
                    },
                )
        }
    }
}

@Composable
fun Desk.CollectionEditor() {
    Panel {
        Field("name", t("Collection name", "အစုအမည်"))
        Field("description", t("Description", "ဖော်ပြချက်"), multi = true)
        Field("position", t("Display position", "ပြမည့်အစဉ်"), "0", true)
        Tick("visible", t("Visible to customers", "ဝယ်သူများကိုပြရန်"))
        Hint(
            t(
                "Assign products in the product editor under advanced settings.",
                "ပစ္စည်းပြင်ဆင်ရာတွင် အဆင့်မြင့်ဆက်တင်မှ အစုရွေးပါ။",
            )
        )
        Action(t("Save collection", "အစုသိမ်းရန်"), true, online && get("name").isNotBlank()) {
            task {
                submit(
                    "catalogue",
                    CatalogueCollectionRequest(
                            id = get("id").ifBlank { null },
                            revision = if (get("id").isBlank()) null else num("revision"),
                            name = get("name").trim(),
                            description = get("description"),
                            visible = fields.yes("visible"),
                            cover = fields["cover"],
                            position = num("position"),
                        )
                        .tree(),
                    "Products",
                )
            }
        }
    }
}
