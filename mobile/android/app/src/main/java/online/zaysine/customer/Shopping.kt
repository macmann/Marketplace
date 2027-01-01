package online.zaysine.customer

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.pager.*
import androidx.compose.foundation.shape.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.*
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.*
import androidx.compose.ui.text.font.*
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private val pictures =
    object : LruCache<String, Bitmap>(16 * 1024 * 1024) {
        override fun sizeOf(key: String, value: Bitmap) = value.byteCount
    }

internal fun loadPicture(
    resources: android.content.res.Resources,
    id: Int,
    small: Boolean,
): Bitmap? {
    val key = "$id/$small"
    return pictures[key]
        ?: runCatching {
                BitmapFactory.decodeResource(
                    resources,
                    id,
                    BitmapFactory.Options().apply { inSampleSize = if (small) 2 else 1 },
                )
            }
            .getOrNull()
            ?.also { pictures.put(key, it) }
}

@Composable
private fun Photo(
    id: Int?,
    description: String,
    modifier: Modifier,
    small: Boolean = false,
    zoom: Boolean = false,
    alignment: Alignment = Alignment.Center,
    close: Boolean = false,
) {
    val resources = LocalContext.current.resources
    key(id, small) {
        var failed by remember { mutableStateOf(false) }
        val image by
            produceState<Bitmap?>(pictures.get("$id/$small"), id, small) {
                if (value == null && id != null && id != 0) {
                    value = withContext(Dispatchers.IO) { loadPicture(resources, id, small) }
                    failed = value == null
                }
            }
        Box(
            modifier.clipToBounds().background(MaterialTheme.colorScheme.surfaceVariant),
            contentAlignment = Alignment.Center,
        ) {
            val bitmap = image
            if (bitmap != null)
                Image(
                    bitmap.asImageBitmap(),
                    description,
                    Modifier.fillMaxSize().graphicsLayer {
                        scaleX = if (close) 1.9f else 1f
                        scaleY = scaleX
                    },
                    alignment = alignment,
                    contentScale = if (zoom) ContentScale.Fit else ContentScale.Crop,
                )
            else if (id == null || id == 0 || failed) Icon(Icons.Default.Info, description)
            else Box(Modifier.fillMaxSize().testTag("pending-photo"))
        }
    }
}

data class Presentation(
    val design: Design,
    val name: String,
    val my: Boolean,
    val provider: CatalogueProvider = LiveCatalogue,
    val campaign: Words? = null,
    val cover: Int? = null,
    val blocks: List<Block> = design.defaults,
) {
    fun t(en: String, mm: String) = if (my) mm else en

    val family
        get() = if (design.editorial) FontFamily.Serif else FontFamily.SansSerif

    val all
        get() = t("All products", "ပစ္စည်းအားလုံး")

    val search
        get() = t("Search products", "ပစ္စည်းရှာရန်")

    val categories
        get() =
            if (design.editorial) t("Collections", "စုစည်းမှုများ")
            else t("Categories", "အမျိုးအစားများ")

    fun title(source: String?) =
        when (source) {
            "new" -> t("New arrivals", "အသစ်ရောက်ရှိမှုများ")
            "offers" -> t("Special offers", "အထူးဈေးနှုန်း")
            else -> provider.products().find { it.category.en == source }?.category?.show(my) ?: all
        }
}

@Composable
fun Shopping(
    p: Presentation,
    onExit: () -> Unit,
    information: @Composable () -> Unit,
    header: @Composable () -> Unit = {},
) {
    val d = p.design
    val products = p.provider.products()
    var route by rememberSaveable { mutableStateOf("home") }
    var source by rememberSaveable { mutableStateOf("all") }
    var selected by rememberSaveable { mutableStateOf<String?>(null) }
    var query by rememberSaveable { mutableStateOf("") }
    var sort by rememberSaveable { mutableStateOf(false) }
    var list by rememberSaveable { mutableStateOf(false) }
    val home = rememberLazyListState()
    val results = rememberLazyListState()
    val categories = rememberLazyListState()
    val detail = products.find { it.id == selected }
    fun back() {
        when {
            selected != null -> selected = null
            route == "category" -> route = "categories"
            route != "home" -> route = "home"
            else -> onExit()
        }
    }
    BackHandler(products.isNotEmpty()) { back() }
    fun open(next: String, ref: String = "all") {
        source = ref
        query = ""
        sort = false
        route = next
        results.requestScrollToItem(0)
        if (next == "categories") categories.requestScrollToItem(0)
    }
    val width = LocalConfiguration.current.screenWidthDp
    val scale = LocalDensity.current.fontScale
    val columns =
        if (list) 1
        else
            ((width - 2 * d.margin) / (if (d == Design.Market) 112 * scale else 150 * scale))
                .toInt()
                .coerceIn(1, if (width >= 600) 4 else d.columns)
    val heading =
        when (route) {
            "categories" -> p.categories
            "search" -> p.search
            else -> p.title(source)
        }
    Column(Modifier.fillMaxSize()) {
        if (products.isNotEmpty()) {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton({ back() }) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, p.t("Back", "နောက်သို့"))
                }
                Text(
                    if (route == "home" || detail != null) p.name else heading,
                    Modifier.weight(1f),
                    fontFamily = p.family,
                    fontSize = if (d.editorial) 23.sp else 18.sp,
                    lineHeight = 32.sp,
                    fontWeight = FontWeight.Bold,
                )
                if (BuildConfig.DEBUG) Text(
                    p.t("SAMPLE", "နမူနာ"),
                    Modifier.padding(6.dp),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.primary,
                )
                if (route == "home" && detail == null && d == Design.Luxe)
                    IconButton({ open("search") }) { Icon(Icons.Default.Search, p.search) }
            }
        }
        if (detail != null) {
            key(detail.id) { Detail(p, detail) }
            return@Column
        }
        val state =
            when (route) {
                "home" -> home
                "categories" -> categories
                else -> results
            }

        LazyColumn(
            Modifier.weight(1f).testTag("feed"),
            state,
            contentPadding = PaddingValues(horizontal = d.margin.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(d.gap.dp),
        ) {
            when (route) {
                "home" -> {

                    for (b in p.blocks.filter { it.visible }) {
                        val ref = b.source ?: "all"
                        val rows = products.select(ref).take(b.maxItems ?: 12)
                        when (b.type) {
                            Kind.Header -> if (products.isEmpty()) item(b.id) { header() }
                            Kind.Information -> item(b.id) { information() }
                            Kind.Search ->
                                if (products.isNotEmpty())
                                    item(b.id) {
                                        Row(
                                            Modifier.fillMaxWidth()
                                                .clip(
                                                    RoundedCornerShape(
                                                        if (d.editorial) 2.dp else 24.dp
                                                    )
                                                )
                                                .background(
                                                    MaterialTheme.colorScheme.surfaceContainerHigh
                                                )
                                                .clickable { open("search") }
                                                .heightIn(min = 50.dp)
                                                .padding(horizontal = 16.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                                        ) {
                                            Icon(Icons.Default.Search, null)
                                            Text(
                                                p.search,
                                                style = MaterialTheme.typography.bodyMedium,
                                            )
                                        }
                                    }
                            Kind.Feature ->
                                if (rows.isNotEmpty())
                                    item(b.id) {
                                        Feature(
                                            p,
                                            b.heading ?: p.campaign,
                                            p.cover ?: rows.first().photos.firstOrNull(),
                                        ) {
                                            open("listing", ref)
                                        }
                                    }
                            Kind.Categories ->
                                if (products.isNotEmpty())
                                    item(b.id) {
                                        Section(p, p.categories) { open("categories") }
                                        Departments(p, products, width, scale) {
                                            open("listing", it)
                                        }
                                    }
                            Kind.Products ->
                                if (rows.isNotEmpty()) {
                                    item(b.id) {
                                        Section(p, b.heading?.show(p.my) ?: p.title(ref)) {
                                            open("listing", ref)
                                        }
                                    }
                                    cards(p, b.id, rows, b.variant, columns) { selected = it }
                                }
                        }
                    }
                }
                "categories" ->
                    items(products.distinctBy { it.category }, key = { it.category.en }) { item ->
                        Row(
                            Modifier.fillMaxWidth().clickable {
                                open("category", item.category.en)
                            },
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(16.dp),
                        ) {
                            Photo(
                                item.photos.firstOrNull(),
                                item.category.show(p.my),
                                Modifier.width(if (d.editorial) 144.dp else 84.dp)
                                    .height(90.dp)
                                    .clip(RoundedCornerShape(d.radius.dp)),
                                true,
                            )
                            Text(
                                item.category.show(p.my),
                                Modifier.weight(1f),
                                fontFamily = p.family,
                                fontSize = 19.sp,
                                lineHeight = 30.sp,
                            )
                            Text("›", fontSize = 24.sp)
                        }
                    }
                else -> {
                    if (route == "search")
                        item("query") {
                            OutlinedTextField(
                                query,
                                {
                                    query = it.take(96)
                                    results.requestScrollToItem(0)
                                },
                                Modifier.fillMaxWidth().testTag("query"),
                                singleLine = true,
                                leadingIcon = { Icon(Icons.Default.Search, p.search) },
                            )
                        }
                    item("filters") {
                        Row(
                            Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            FilterChip(
                                sort,
                                {
                                    sort = !sort
                                    results.requestScrollToItem(0)
                                },
                                { Text(p.t("Lowest price", "ဈေးအနည်းဆုံး")) },
                            )
                            if (d == Design.Catalog)
                                FilterChip(
                                    list,
                                    { list = !list },
                                    { Text(p.t("List view", "စာရင်း")) },
                                )
                        }
                    }
                    val rows = products.select(source, query, sort)
                    if (rows.isEmpty())
                        item {
                            Text(
                                p.t(
                                    "No matches. Try another name.",
                                    "မတွေ့ပါ။ အခြားအမည်ဖြင့် ရှာပါ။",
                                )
                            )
                        }
                    cards(p, "results", rows, if (list) "list" else "grid", columns) {
                        selected = it
                    }
                }
            }
        }
    }
}

@Composable
private fun Section(p: Presentation, text: String, click: () -> Unit) {
    Row(
        Modifier.fillMaxWidth()
            .clickable(onClick = click)
            .heightIn(min = 52.dp)
            .testTag("section-$text"),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text,
            Modifier.weight(1f),
            fontSize = p.design.headline.sp,
            lineHeight = (p.design.headline + 12).sp,
            fontFamily = p.family,
            fontWeight = if (p.design.editorial) FontWeight.Normal else FontWeight.Bold,
        )
        Text("›", fontSize = 26.sp)
    }
}

@Composable
private fun Feature(p: Presentation, words: Words?, cover: Int?, click: () -> Unit) {
    val d = p.design
    val text = words?.show(p.my) ?: p.all
    val box =
        Modifier.fillMaxWidth()
            .clip(RoundedCornerShape(d.radius.dp))
            .clickable(onClick = click)
            .testTag("feature")
    if (d.editorial) {
        Box(box.heightIn(min = 210.dp), contentAlignment = Alignment.BottomStart) {
            Photo(
                cover,
                text,
                Modifier.fillMaxWidth().aspectRatio(d.featureRatio),
                alignment = if (d == Design.Boutique) Alignment.TopCenter else Alignment.Center,
            )
            Column(
                Modifier.fillMaxWidth()
                    .background(
                        Brush.verticalGradient(
                            listOf(Color.Transparent, Color.Black.copy(alpha = .88f))
                        )
                    )
                    .padding(start = 18.dp, top = 46.dp, bottom = 18.dp, end = 18.dp)
            ) {
                Text(
                    text,
                    color = Color.White,
                    fontFamily = p.family,
                    fontSize = 32.sp,
                    lineHeight = 48.sp,
                )
                Text(
                    p.t("Explore collection  →", "ကြည့်ရန်  →"),
                    color = Color.White,
                    lineHeight = 25.sp,
                )
            }
        }
    } else {
        val bg = if (d == Design.Market) MaterialTheme.colorScheme.primary else Color(0xffffd538)
        Box(
            box.background(bg).heightIn(min = if (d == Design.Market) 106.dp else 146.dp),
            contentAlignment = Alignment.CenterStart,
        ) {
            Box(Modifier.matchParentSize(), contentAlignment = Alignment.CenterEnd) {
                Photo(cover, text, Modifier.fillMaxHeight().fillMaxWidth(.48f))
                if (d == Design.Catalog)
                    Box(
                        Modifier.fillMaxHeight()
                            .fillMaxWidth(.48f)
                            .background(
                                Brush.horizontalGradient(0f to bg, .45f to Color.Transparent)
                            )
                    )
            }
            Column(Modifier.fillMaxWidth(.52f).padding(16.dp)) {
                Text(
                    text,
                    color = contrast(bg),
                    fontSize = 24.sp,
                    lineHeight = 36.sp,
                    fontWeight = FontWeight.Bold,
                )
                Text(p.t("Browse  →", "ကြည့်ရန်  →"), color = contrast(bg), lineHeight = 26.sp)
            }
        }
    }
}

@Composable
private fun Departments(
    p: Presentation,
    items: List<Item>,
    width: Int,
    scale: Float,
    open: (String) -> Unit,
) {
    val d = p.design
    val groups = items.groupBy { it.category }.values.map { it.getOrNull(1) ?: it.first() }
    val n =
        ((width - 2 * d.margin) / (72 * scale))
            .toInt()
            .coerceIn(1, if (d == Design.Market) 3 else d.categoryColumns.coerceAtLeast(1))
    @Composable
    fun tile(item: Item, modifier: Modifier) {
        Column(
            modifier.clickable { open(item.category.en) },
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            val label = item.category.show(p.my)
            Photo(
                item.photos.firstOrNull(),
                label,
                Modifier.fillMaxWidth()
                    .aspectRatio(
                        when (d) {
                            Design.Luxe -> 1.3f
                            Design.Market -> 1.65f
                            else -> 1f
                        }
                    )
                    .clip(
                        if (d == Design.Boutique) CircleShape else RoundedCornerShape(d.radius.dp)
                    ),
                true,
            )
            Text(
                label,
                Modifier.padding(vertical = 6.dp),
                textAlign = TextAlign.Center,
                fontFamily = p.family,
                fontSize = 14.sp,
                lineHeight = 24.sp,
            )
        }
    }
    if (d.editorial)
        LazyRow(horizontalArrangement = Arrangement.spacedBy(d.gap.dp)) {
            items(groups, key = { it.category.en }) {
                tile(it, Modifier.width(if (d == Design.Luxe) 166.dp else (82 * scale).dp))
            }
        }
    else
        Column {
            for (row in groups.chunked(n)) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { tile(it, Modifier.weight(1f)) }
                repeat(n - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
}

private fun LazyListScope.cards(
    p: Presentation,
    id: String,
    rows: List<Item>,
    variant: String?,
    columns: Int,
    choose: (String) -> Unit,
) {
    val gap = Arrangement.spacedBy(p.design.gap.dp)
    if (variant == "rail")
        item("$id:rail") {
            LazyRow(horizontalArrangement = gap) {
                items(rows, key = { it.id }) {
                    CardItem(p, it, Modifier.width(172.dp), false, choose)
                }
            }
        }
    else {
        val n = if (variant == "list") 1 else columns
        items(rows.chunked(n), key = { id + ":" + it.first().id }) { group ->
            Row(horizontalArrangement = gap) {
                group.forEach { CardItem(p, it, Modifier.weight(1f), variant == "list", choose) }
                repeat(n - group.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

@Composable
private fun CardItem(
    p: Presentation,
    item: Item,
    mod: Modifier,
    list: Boolean,
    choose: (String) -> Unit,
) {
    val d = p.design
    val name = item.title.show(p.my)
    val modifier = mod.clickable { choose(item.id) }.testTag("item-" + item.id)
    @Composable
    fun image(m: Modifier) {
        Photo(
            item.photos.firstOrNull(),
            name,
            m.aspectRatio(d.ratio).clip(RoundedCornerShape(d.radius.dp)),
            true,
        )
    }
    @Composable
    fun copy() {
        Column(Modifier.padding(vertical = 6.dp)) {
            if (d == Design.Market) Price(item, p.my)
            Text(
                name,
                fontFamily = p.family,
                fontSize = if (d.editorial) 18.sp else 15.sp,
                lineHeight = 25.sp,
            )
            if (!d.editorial)
                Text(
                    item.spec.show(p.my),
                    style = MaterialTheme.typography.bodySmall,
                    lineHeight = 22.sp,
                )
            if (d != Design.Market) Price(item, p.my)
        }
    }
    if (list)
        Row(modifier, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            image(Modifier.width(94.dp))
            copy()
        }
    else
        Column(modifier) {
            image(Modifier.fillMaxWidth())
            copy()
        }
}

@Composable
private fun Price(item: Item, my: Boolean) {
    Text(
        mmk(item.price, my),
        fontWeight = FontWeight.Bold,
        color = MaterialTheme.colorScheme.primary,
        fontSize = 14.sp,
        lineHeight = 24.sp,
    )
    item.original?.let {
        Text(
            mmk(it, my),
            style = MaterialTheme.typography.bodySmall,
            lineHeight = 22.sp,
            textDecoration = TextDecoration.LineThrough,
        )
    }
}

@Composable
private fun Detail(p: Presentation, item: Item) {
    val d = p.design
    var choice by rememberSaveable { mutableIntStateOf(0) }
    var zoom by rememberSaveable { mutableStateOf(false) }
    val name = item.title.show(p.my)
    val pager = rememberPagerState { maxOf(2, item.photos.size) }
    Column(
        Modifier.fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = d.margin.dp, vertical = 6.dp),
        verticalArrangement = Arrangement.spacedBy(d.gap.dp),
    ) {
        Box(
            Modifier.fillMaxWidth()
                .clip(RoundedCornerShape(d.radius.dp))
                .clickable { zoom = !zoom }
                .testTag("gallery")
        ) {
            HorizontalPager(pager, Modifier.fillMaxWidth()) { index ->
                Photo(
                    item.photos.getOrNull(index) ?: item.photos.firstOrNull(),
                    name,
                    Modifier.fillMaxWidth()
                        .aspectRatio(
                            if (zoom) .78f
                            else
                                when (d) {
                                    Design.Market -> 1.65f
                                    Design.Catalog -> 1.28f
                                    Design.Boutique -> .88f
                                    Design.Luxe -> 1f
                                }
                        ),
                    zoom = zoom,
                    close = index > 0 && item.photos.size == 1 && !zoom,
                )
            }
            Text(
                digits("${pager.currentPage+1} / ${pager.pageCount}", p.my),
                Modifier.padding(10.dp)
                    .background(Color.Black.copy(alpha = .75f), CircleShape)
                    .padding(12.dp, 6.dp),
                color = Color.White,
            )
            Text(
                if (zoom) p.t("Crop", "ဖြတ်ကြည့်ရန်") else p.t("Full image", "ပုံအပြည့်"),
                Modifier.align(Alignment.BottomEnd)
                    .padding(10.dp)
                    .background(Color.Black.copy(alpha = .75f), CircleShape)
                    .padding(12.dp, 6.dp),
                color = Color.White,
                lineHeight = 22.sp,
            )
        }
        if (d == Design.Luxe) Text(item.category.show(p.my), letterSpacing = 1.sp)
        if (d == Design.Market) Price(item, p.my)
        Text(
            name,
            fontFamily = p.family,
            fontSize = d.headline.sp,
            lineHeight = (d.headline + 14).sp,
            fontWeight = FontWeight.Medium,
        )
        if (d != Design.Market) Price(item, p.my)
        Text(
            (when (d) {
                Design.Catalog -> p.t("Specifications", "အသေးစိတ်")
                Design.Market -> p.t("Pack", "ထုပ်ပိုးမှု")
                else -> p.t("Details", "အသေးစိတ်")
            }) + "  ·  " + item.spec.show(p.my),
            lineHeight = 28.sp,
        )
        Text(
            if (d == Design.Market) p.t("Pack count", "အထုပ်အရေအတွက်")
            else p.t("Choose an option", "ရွေးချယ်ရန်"),
            fontWeight = FontWeight.Bold,
            lineHeight = 26.sp,
        )
        Row(
            Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            item.choices.forEachIndexed { i, v ->
                FilterChip(
                    choice == i,
                    { choice = i },
                    { Text(v.show(p.my)) },
                    Modifier.testTag("choice$i"),
                )
            }
        }
        Text(item.description.show(p.my), lineHeight = 30.sp)
        Spacer(Modifier.height(20.dp))
    }
}
