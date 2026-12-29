package online.zaysine.customer

import android.content.Intent
import android.graphics.BitmapFactory
import android.net.Uri
import android.widget.VideoView
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable

@Serializable data class ProductMedia(val id: String, val video: Boolean)

@Serializable
data class ProductOption(
    val id: String,
    val label: String,
    val price: Long,
    val available: Boolean,
    val preorder: Boolean,
    val image: String? = null,
)

@Serializable
data class Product(
    val id: String,
    val slug: String,
    val name: String,
    val price: Long,
    val available: Boolean,
    val featured: Boolean,
    val media: List<ProductMedia>,
    val description: String = "",
    val variants: List<ProductOption> = emptyList(),
    val original: Long? = null,
)

@Serializable data class Shelf(val id: String, val name: String)

@Serializable
data class ProductPage(
    val store: String,
    val products: List<Product>,
    val collections: List<Shelf>,
    val more: Boolean,
)

@Composable
private fun ProductPhoto(
    api: Api,
    p: Presentation,
    id: String,
    detail: Boolean,
    modifier: Modifier,
) {
    var retry by remember(id) { mutableIntStateOf(0) }
    var failed by remember(id, retry) { mutableStateOf(false) }
    val bitmap by
        produceState<android.graphics.Bitmap?>(null, id, detail, retry) {
            value = null
            try {
                val bytes = api.picture(id, if (detail) "detail" else "card")
                value =
                    withContext(Dispatchers.Default) {
                        requireNotNull(BitmapFactory.decodeByteArray(bytes, 0, bytes.size))
                    }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                failed = true
            }
        }
    Box(
        modifier
            .clip(RoundedCornerShape(p.design.radius.dp))
            .background(MaterialTheme.colorScheme.surfaceContainer)
    ) {
        bitmap?.let {
            Image(
                it.asImageBitmap(),
                null,
                Modifier.matchParentSize(),
                contentScale = if (detail) ContentScale.Fit else ContentScale.Crop,
            )
        }
        if (failed) TextButton(onClick = { retry++ }) { Text(p.t("Retry photo", "ပုံထပ်ယူရန်")) }
    }
}

@Composable
fun LiveShop(
    p: Presentation,
    api: Api,
    hero: @Composable () -> Unit,
    token: suspend () -> String? = { null },
    legacy: @Composable () -> Unit,
) {
    val ctx = LocalContext.current
    val d = p.design
    val orders = rememberOrders(api, p, token)
    if (orders.page.isNotEmpty()) {
        OrderScreen(orders, p)
        return
    }
    var query by remember { mutableStateOf("") }
    var search by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf("all") }
    var sort by remember { mutableStateOf("display") }
    var group by remember { mutableStateOf("") }
    var page by remember { mutableIntStateOf(0) }
    var selected by remember { mutableStateOf("") }
    var refresh by remember { mutableIntStateOf(0) }
    var disabled by remember { mutableStateOf(false) }
    val params =
        if (selected.isNotEmpty()) "id=$selected"
        else
            "page=$page&q=${Uri.encode(search)}&filter=$filter&sort=$sort" +
                if (group.isEmpty()) "" else "&collection=$group"
    var result by remember(params, api.shop.sessionScope) { mutableStateOf<ProductPage?>(null) }
    var busy by remember(params, refresh) { mutableStateOf(true) }
    var failed by remember(params, refresh) { mutableStateOf(false) }
    LaunchedEffect(params, refresh) {
        if (refresh > 0 || selected.isNotEmpty()) orders.work { load() }
        try {
            val data = api.catalogue(params)
            disabled = data == null
            result = data
            if (selected.isNotEmpty()) require(data?.products?.single()?.id == selected)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (e !is java.io.IOException) result = null
            failed = true
        } finally {
            busy = false
        }
    }
    if (disabled) {
        legacy()
        return
    }
    BackHandler(selected.isNotEmpty()) { selected = "" }
    val records = result?.products.orEmpty()
    val gap = d.gap.dp
    key(params) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(horizontal = d.margin.dp, vertical = 4.dp),
            verticalArrangement = Arrangement.spacedBy(gap),
        ) {
            if (selected.isEmpty()) {
                item { hero() }
                if (orders.enabled) item { OrderLinks(orders, p) }
                item {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        OutlinedTextField(
                            query,
                            { query = it.take(80) },
                            Modifier.weight(1f),
                            placeholder = { Text(p.t("Search products", "ပစ္စည်းရှာရန်")) },
                            singleLine = true,
                        )
                        TextButton(
                            onClick = {
                                search = query
                                page = 0
                                refresh++
                            }
                        ) {
                            Text(p.t("Search", "ရှာရန်"))
                        }
                    }
                    Row(
                        Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        TextButton(onClick = { refresh++ }) { Text(p.t("Refresh", "ပြန်ယူရန်")) }
                        FilterChip(
                            filter == "available",
                            {
                                filter = if (filter == "available") "all" else "available"
                                page = 0
                            },
                            { Text(p.t("In stock", "ရှိသည်")) },
                        )
                        FilterChip(
                            sort == "price",
                            {
                                sort = if (sort == "price") "high" else "price"
                                page = 0
                            },
                            {
                                Text(
                                    p.t("Price", "စျေးနှုန်း") + if (sort == "high") " ↓" else " ↑"
                                )
                            },
                        )
                        FilterChip(
                            sort == "new",
                            {
                                sort = "new"
                                page = 0
                            },
                            { Text(p.t("Newest", "အသစ်")) },
                        )
                        FilterChip(
                            filter == "featured",
                            {
                                filter = if (filter == "featured") "all" else "featured"
                                page = 0
                            },
                            { Text(p.t("Featured", "အထူး")) },
                        )
                    }
                    Row(
                        Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        result?.collections?.forEach { s ->
                            FilterChip(
                                group == s.id,
                                {
                                    group = if (group == s.id) "" else s.id
                                    page = 0
                                },
                                { Text(s.name) },
                            )
                        }
                    }
                }
            } else
                item {
                    TextButton(onClick = { selected = "" }) {
                        Text(p.t("← Products", "← ပစ္စည်းများ"))
                    }
                }
            if (busy) item { LinearProgressIndicator(Modifier.fillMaxWidth()) }
            if (failed)
                item {
                    Text(
                        if (result == null) p.t("Could not load products", "ပစ္စည်းများရယူမရပါ")
                        else
                            p.t(
                                "Offline · prices may be outdated",
                                "အင်တာနက်မရှိပါ · စျေးနှုန်းပြောင်းနိုင်သည်",
                            )
                    )
                    Button(onClick = { refresh++ }) { Text(p.t("Retry", "ပြန်စမ်းရန်")) }
                }
            if (!busy && !failed && records.isEmpty())
                item { Text(p.t("No products here yet", "ပစ္စည်းမရှိသေးပါ")) }
            if (selected.isEmpty()) {
                val rows = records.chunked(d.columns)
                items(rows.size) { i ->
                    Row(horizontalArrangement = Arrangement.spacedBy(gap)) {
                        rows[i].forEach { item ->
                            Column(
                                Modifier.weight(1f).clickable { selected = item.id },
                                verticalArrangement = Arrangement.spacedBy(5.dp),
                            ) {
                                item.media.firstOrNull()?.let {
                                    ProductPhoto(
                                        api,
                                        p,
                                        it.id,
                                        false,
                                        Modifier.fillMaxWidth().aspectRatio(d.ratio),
                                    )
                                }
                                Text(
                                    item.name,
                                    fontFamily = p.family,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 2,
                                )
                                Text(
                                    mmk(item.price, p.my),
                                    color = MaterialTheme.colorScheme.primary,
                                )
                                if (!item.available) Text(p.t("Sold out", "ကုန်ပြီ"))
                                else if (orders.enabled)
                                    OutlinedButton(
                                        {
                                            orders.work {
                                                selection =
                                                    requireNotNull(api.catalogue("id=" + item.id))
                                                        .products
                                                        .single()
                                                this.page = "variants"
                                            }
                                        },
                                        enabled = !orders.busy,
                                    ) {
                                        Text(p.t("Choose options", "ရွေးချယ်ဝယ်ရန်"))
                                    }
                            }
                        }
                        repeat(d.columns - rows[i].size) { Spacer(Modifier.weight(1f)) }
                    }
                }
                item {
                    Row {
                        if (page > 0)
                            TextButton(onClick = { page-- }) { Text(p.t("Previous", "ယခင်")) }
                        if (result?.more == true)
                            TextButton(onClick = { page++ }) { Text(p.t("Next", "နောက်ထပ်")) }
                    }
                }
            } else if (records.size == 1)
                item {
                    val item = records.single()
                    var option by remember(item) { mutableStateOf(item.variants.firstOrNull()) }
                    var index by remember(item) { mutableIntStateOf(0) }
                    val photo = item.media.getOrNull(index)
                    if (photo != null)
                        key(photo.id) {
                            var playing by remember { mutableStateOf(false) }
                            if (playing)
                                AndroidView(
                                    factory = { context ->
                                        VideoView(context).apply {
                                            val controller = android.widget.MediaController(context)
                                            controller.setAnchorView(this)
                                            setMediaController(controller)
                                            setOnErrorListener { _, _, _ ->
                                                playing = false
                                                true
                                            }
                                            setVideoURI(
                                                Uri.parse(
                                                    api.shop.origin +
                                                        "/api/v1/catalogue?app=${api.shop.uuid}&build=${api.shop.build}&media=${photo.id}&size=video"
                                                )
                                            )
                                            start()
                                        }
                                    },
                                    modifier = Modifier.fillMaxWidth().height(280.dp),
                                    onRelease = { it.stopPlayback() },
                                )
                            else
                                ProductPhoto(
                                    api,
                                    p,
                                    photo.id,
                                    true,
                                    Modifier.fillMaxWidth().height(280.dp),
                                )
                            if (photo.video)
                                TextButton(onClick = { playing = !playing }) {
                                    Text(p.t("Play / stop video", "ဗီဒီယို ဖွင့် / ပိတ်"))
                                }
                        }
                    if (item.media.size > 1)
                        Row(Modifier.horizontalScroll(rememberScrollState())) {
                            item.media.forEachIndexed { i, m ->
                                ProductPhoto(
                                    api,
                                    p,
                                    m.id,
                                    false,
                                    Modifier.padding(4.dp).size(64.dp).clickable { index = i },
                                )
                            }
                        }
                    Text(item.name, fontSize = d.headline.sp, fontFamily = p.family)
                    Text(mmk(option?.price ?: item.price, p.my), fontWeight = FontWeight.Bold)
                    Text(
                        if (option?.available != true) p.t("Sold out", "ကုန်ပြီ")
                        else if (option?.preorder == true) p.t("Preorder", "ကြိုမှာရန်")
                        else p.t("Available", "ရှိသည်")
                    )
                    item.variants
                        .filter { it.label.isNotBlank() }
                        .forEach { v ->
                            FilterChip(
                                option == v,
                                {
                                    option = v
                                    index =
                                        item.media
                                            .indexOfFirst { it.id == v.image }
                                            .coerceAtLeast(0)
                                },
                                { Text(v.label) },
                            )
                        }
                    if (orders.enabled && option?.available == true)
                        Purchase(orders, p, item, requireNotNull(option))
                    Text(item.description)
                    TextButton(
                        onClick = {
                            val url =
                                Uri.parse(api.shop.origin)
                                    .buildUpon()
                                    .encodedAuthority(
                                        api.shop.domain +
                                            if (Uri.parse(api.shop.origin).port > 0)
                                                ":${Uri.parse(api.shop.origin).port}"
                                            else ""
                                    )
                                    .appendPath("products")
                                    .appendPath(item.slug)
                                    .build()
                            ctx.startActivity(
                                Intent.createChooser(
                                    Intent(Intent.ACTION_SEND)
                                        .setType("text/plain")
                                        .putExtra(Intent.EXTRA_TEXT, url.toString()),
                                    null,
                                )
                            )
                        }
                    ) {
                        Text(p.t("Share", "မျှဝေရန်"))
                    }
                }
        }
    }
}
