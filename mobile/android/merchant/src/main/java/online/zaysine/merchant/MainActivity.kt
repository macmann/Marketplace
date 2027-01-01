package online.zaysine.merchant

import android.content.Intent
import android.graphics.BitmapFactory
import android.net.ConnectivityManager
import android.net.Network
import android.net.Uri
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.*
import androidx.activity.viewModels
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.Locale
import kotlinx.coroutines.*
import kotlinx.serialization.json.*

class MainActivity : ComponentActivity() {
    private val model: Desk by viewModels()
    private val net by lazy { getSystemService(ConnectivityManager::class.java) }
    private val callback =
        object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                runOnUiThread { model.online = true }
            }

            override fun onLost(network: Network) {
                runOnUiThread { model.online = net.activeNetwork != null }
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        model.start(intent.takeIf { savedInstanceState == null })
        setContent { model.Workspace() }
    }

    override fun onStart() {
        super.onStart()
        model.online = net.activeNetwork != null
        net.registerDefaultNetworkCallback(callback)
    }

    override fun onStop() {
        net.unregisterNetworkCallback(callback)
        super.onStop()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        model.accept(intent)
    }
}

val teal = Color(0xff006857)
val ink = Color(0xff093f3a)
val mint = Color(0xffa4efcf)
val gold = Color(0xffffd78d)
val round = RoundedCornerShape(18.dp)
val full = Modifier.fillMaxWidth()

fun money(v: String) = v.toLongOrNull()?.let { String.format(Locale.US, "%,d", it) + " MMK" } ?: "—"

fun JsonObject.cash(k: String) = money(str(k))

private val titles =
    mapOf(
        "Home" to "ပင်မ",
        "Orders" to "အော်ဒါ",
        "Create" to "အသစ်",
        "Products" to "ပစ္စည်း",
        "More" to "နောက်ထပ်",
        "Sale" to "အမြန်ရောင်း",
        "Social" to "အော်ဒါအသစ်",
        "Import" to "AI ဖြင့်တင်",
        "Collection" to "အစု",
        "Product" to "ပစ္စည်းတင်",
        "Inventory" to "လက်ကျန်",
        "Reports" to "အစီရင်ခံစာ",
        "Customers" to "ဖောက်သည်",
        "Expenses" to "စရိတ်",
        "Close" to "နေ့ပိတ်စာရင်း",
        "Expense" to "စရိတ်အသစ်",
        "Staff" to "ဝန်ထမ်း",
        "Receipt" to "ပြေစာ",
        "Receipts" to "ပြေစာများ",
        "Settings" to "ဆိုင်ဆက်တင်",
        "Payments" to "ငွေနှင့်ပို့ဆောင်ရေး",
        "Return" to "ပြန်အပ်၊ လဲလှယ်",
        "Stock" to "လက်ကျန်ပြင်",
        "Review" to "ပြန်စစ်ရန်",
        "Customer" to "ဖောက်သည်",
        "Order" to "အော်ဒါအသေးစိတ်",
        "Recovery" to "အခြေအနေစစ်ရန်",
        "Stores" to "ဆိုင်ရွေးရန်",
    )
private val english =
    mapOf(
        "Sale" to "Quick Sale",
        "Social" to "New Order",
        "Import" to "AI product import",
        "Product" to "Product editor",
        "Close" to "Cash closing",
        "Expense" to "Record expense",
        "Order" to "Order details",
        "Return" to "Return or exchange",
        "Payments" to "Payment & delivery",
        "Stock" to "Adjust stock",
        "Review" to "Review suggestions",
        "Recovery" to "Check submission",
        "Stores" to "Choose your store",
    )

fun Desk.title(key: String) = t(english[key] ?: key, titles[key] ?: key)

@Composable fun Heading(text: String) = Text(text, fontWeight = FontWeight.Bold, fontSize = 19.sp)

@Composable
fun Hint(text: String) =
    Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp)

@Composable
fun Panel(content: @Composable ColumnScope.() -> Unit) {
    Surface(full, shape = round, color = MaterialTheme.colorScheme.surface) {
        Column(
            Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            content = content,
        )
    }
}

@Composable
fun Desk.Action(
    label: String,
    primary: Boolean = false,
    enabled: Boolean = true,
    click: () -> Unit,
) {
    val mod = full.heightIn(min = 50.dp)
    if (primary)
        Button(click, mod, enabled = enabled && !busy, shape = RoundedCornerShape(14.dp)) {
            Text(label, fontWeight = FontWeight.Bold)
        }
    else
        FilledTonalButton(
            click,
            mod,
            enabled = enabled && !busy,
            shape = RoundedCornerShape(14.dp),
        ) {
            Text(label)
        }
}

@Composable
fun Line(left: String, right: String = "", note: String = "", click: (() -> Unit)? = null) {
    Row(
        full
            .then(if (click != null) Modifier.clickable { click() } else Modifier)
            .heightIn(min = 48.dp)
            .padding(vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(left, fontWeight = FontWeight.Medium)
            if (note.isNotBlank()) Hint(note)
        }
        if (right.isNotBlank())
            Text(right, Modifier.widthIn(max = 164.dp), fontWeight = FontWeight.SemiBold)
        if (click != null) Text("  ›", color = MaterialTheme.colorScheme.primary, fontSize = 22.sp)
    }
}

@Composable
fun Desk.Field(
    key: String,
    label: String,
    initial: String = "",
    number: Boolean = false,
    multi: Boolean = false,
) {
    OutlinedTextField(
        get(key, initial),
        {
            if (!number || it.all(Char::isDigit))
                set(key to if (number) normalizedDigits(it) else it)
        },
        full,
        enabled = !busy,
        label = { Text(label) },
        singleLine = !multi,
        minLines = if (multi) 3 else 1,
        shape = RoundedCornerShape(14.dp),
        keyboardOptions =
            KeyboardOptions(keyboardType = if (number) KeyboardType.Number else KeyboardType.Text),
    )
}

@Composable
fun Desk.Tick(key: String, label: String, default: Boolean = false) {
    val checked = fields[key]?.jsonPrimitive?.booleanOrNull ?: default
    Row(
        full.heightIn(min = 48.dp).clickable(enabled = !busy) { set(key to !checked) },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Checkbox(checked, null)
        Spacer(Modifier.width(10.dp))
        Text(label)
    }
}

@Composable
fun Desk.Options(
    key: String,
    choices: List<Pair<String, String>>,
    default: String = "",
    reload: Boolean = false,
) {
    Row(
        full.horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(7.dp),
    ) {
        choices.forEach { (value, label) ->
            FilterChip(
                get(key, default) == value,
                {
                    set(key to value, "page" to 0)
                    if (reload) task { load() }
                },
                { Text(label) },
                enabled = !busy,
                modifier = Modifier.heightIn(min = 48.dp),
            )
        }
    }
}

@Composable
fun Desk.Search() {
    Row(full, verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.weight(1f)) { Field("q", t("Search", "ရှာရန်")) }
        IconButton(
            onClick = {
                set("page" to 0)
                task { load() }
            },
            enabled = !busy,
        ) {
            Icon(Icons.Default.Search, t("Find", "ရှာမည်"))
        }
    }
}

@Composable
fun Desk.Pages(more: Boolean) {
    if (more || num("page") > 0)
        Row(full, horizontalArrangement = Arrangement.SpaceBetween) {
            for (i in listOf(-1, 1)) TextButton(
                enabled = !busy && if (i > 0) more else num("page") > 0,
                onClick = {
                    set("page" to num("page") + i)
                    task { load() }
                },
            ) {
                Text(if (i > 0) t("Next →", "ရှေ့ →") else t("← Previous", "← နောက်"))
            }
        }
}

@Composable
fun Desk.Dates() {
    Field("from", t("From · YYYY-MM-DD", "စရက်"), ctx.str("today"))
    Field("to", t("To · YYYY-MM-DD", "ဆုံးရက်"), ctx.str("today"))
    Action(t("Apply dates", "ရက်ရွေးမည်")) {
        set("page" to 0)
        task { load() }
    }
}

@Composable
fun Desk.Login() {
    if (incoming.isNotEmpty())
        Action(t("Cancel incoming share", "မျှဝေမှု ပယ်ဖျက်ရန်")) { cancelShare() }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    val context = LocalContext.current
    Spacer(Modifier.height(20.dp))
    Surface(full, color = ink, shape = round) {
        Column(Modifier.padding(24.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Icon(Icons.Default.ShoppingCart, null, Modifier.size(38.dp), tint = gold)
            Text(
                "ZaySine Merchant",
                fontWeight = FontWeight.Bold,
                fontSize = 27.sp,
                color = Color.White,
            )
            Text(
                t("Sales, orders and stock in one place.", "အရောင်း၊ အော်ဒါနှင့် လက်ကျန် စီမံရန်"),
                color = mint,
            )
        }
    }
    Panel {
        Heading(t("Sign in", "ဝင်ရန်"))
        OutlinedTextField(
            email,
            { email = it },
            full,
            label = { Text(t("Email", "အီးမေးလ်")) },
            singleLine = true,
        )
        OutlinedTextField(
            password,
            { password = it },
            full,
            label = { Text(t("Password", "စကားဝှက်")) },
            visualTransformation = PasswordVisualTransformation(),
            singleLine = true,
        )
        Action(
            t("Sign in", "ဝင်မည်"),
            true,
            online && email.isNotBlank() && password.isNotEmpty(),
        ) {
            task {
                enter(email, password)
                password = ""
            }
        }
        TextButton(
            onClick = {
                runCatching {
                    context.startActivity(
                        Intent(Intent.ACTION_VIEW, Uri.parse("https://${BuildConfig.LINK_ROOT}/recover"))
                    )
                }
            }
        ) {
            Text(t("Forgot password?", "စကားဝှက် မေ့နေပါသလား"))
        }
    }
}

@Composable
fun Desk.Shortcuts(create: Boolean) {
    val actions =
        if (create)
            listOf(
                "Sale" to "sale",
                "Social" to "order",
                "Product" to "products",
                "Import" to "products",
                "Expense" to "expense",
            )
        else
            listOf(
                "Inventory" to "inventory",
                "Customers" to "contacts",
                "Receipts" to "receipt",
                "Reports" to "report",
                "Expenses" to "expenses",
                "Close" to "close",
                "Staff" to "staff",
                "Telegram" to "products",
                "Payments" to "products",
                "Settings" to "products",
            )
    Panel {
        actions.filter { can(it.second) }.forEach { (p, _) -> Line(title(p)) { go(p) } }
        if (!create) {
            val context = LocalContext.current
            val domain = shop?.domain.orEmpty()
            if (can("products") && domain.matches(Regex("[a-z0-9-]+[.]" + Regex.escape(BuildConfig.LINK_ROOT)))) {
                Line(t("Advanced catalogue in browser", "အဆင့်မြင့်ဆက်တင်များ"), domain) {
                    context.browse("https://" + domain + "/manage/products")
                }
            }
            Line(t("Switch store", "ဆိုင်ပြောင်း"), shop?.name.orEmpty()) { task { enter() } }
            Action(t("Sign out", "ထွက်ရန်")) { logout(false) }
            Action(t("Sign out all devices", "စက်အားလုံးမှထွက်ရန်")) { logout(true) }
        }
    }
}

@Composable
fun Desk.Workspace() {
    val scheme =
        if (dark)
            darkColorScheme(
                primary = mint,
                background = Color(0xff101c1b),
                surface = Color(0xff1a2c2a),
                secondaryContainer = Color(0xff224c44),
            )
        else
            lightColorScheme(
                primary = teal,
                background = Color(0xfff2f6f4),
                surface = Color.White,
                secondaryContainer = Color(0xffddf2eb),
                onSecondaryContainer = ink,
                onSurface = Color(0xff16312e),
            )
    MaterialTheme(colorScheme = scheme) {
        val active = shop != null && page != "Stores"
        BackHandler(active && page != "Home") { back() }
        Scaffold(
            modifier = Modifier.imePadding(),
            topBar = {
                Surface(color = ink, contentColor = Color.White) {
                    Column(full.statusBarsPadding()) {
                        Row(
                            full.padding(horizontal = 10.dp).heightIn(min = 64.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            if (active && page != "Home")
                                IconButton(onClick = { back() }) {
                                    Icon(Icons.AutoMirrored.Filled.ArrowBack, t("Back", "ပြန်ရန်"))
                                }
                            else if (active) Logo()
                            Column(Modifier.weight(1f).padding(horizontal = 6.dp)) {
                                Text(
                                    shop?.name ?: "ZaySine",
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 17.sp,
                                )
                                Text(
                                    if (active)
                                        if (my) labelFor(ctx.str("role"))
                                        else
                                            ctx.str("role").lowercase().replaceFirstChar {
                                                it.uppercase()
                                            }
                                    else "Merchant",
                                    fontSize = 12.sp,
                                    color = mint,
                                )
                            }
                            TextButton(
                                onClick = {
                                    my = !my
                                    prefs.edit().putBoolean("my", my).apply()
                                }
                            ) {
                                Text(if (my) "EN" else "မြန်မာ", color = Color.White)
                            }
                            IconButton(
                                onClick = {
                                    dark = !dark
                                    prefs.edit().putBoolean("dark", dark).apply()
                                }
                            ) {
                                Icon(
                                    Icons.Default.Settings,
                                    t("Switch appearance", "အရောင်ပြောင်းရန်"),
                                )
                            }
                        }
                        if (busy) LinearProgressIndicator(full, color = gold)
                    }
                }
            },
            bottomBar = {
                if (active && page != "Recovery")
                    NavigationBar(containerColor = scheme.surface) {
                        val nav =
                            listOf(
                                "Home" to Icons.Default.Home,
                                "Orders" to Icons.Default.List,
                                "Create" to Icons.Default.AddCircle,
                                "Products" to Icons.Default.ShoppingCart,
                                "More" to Icons.Default.MoreVert,
                            )
                        nav.filter {
                                when (it.first) {
                                    "Orders" -> can("fulfil")
                                    "Create" -> can("sale")
                                    "Products" -> can("products")
                                    else -> true
                                }
                            }
                            .forEach { (p, icon) ->
                                NavigationBarItem(
                                    page == p,
                                    { go(p) },
                                    {
                                        Icon(
                                            icon,
                                            null,
                                            tint =
                                                if (p == "Create") scheme.primary
                                                else LocalContentColor.current,
                                        )
                                    },
                                    label = { Text(title(p), fontSize = 11.sp) },
                                    enabled = !busy,
                                )
                            }
                    }
            },
        ) { padding ->
            key(generation, page) {
                Column(
                    full.padding(padding).verticalScroll(rememberScrollState()).padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    if (!online)
                        Text(
                            t("Offline · drafts only", "လိုင်းပြတ်နေသည် · မူကြမ်းသာ"),
                            Modifier.background(gold, round).padding(10.dp),
                            color = ink,
                        )
                    if (message.isNotEmpty())
                        Panel {
                            Text(message)
                            if (active && page != "Recovery")
                                TextButton(onClick = { task { load() } }) {
                                    Text(t("Refresh", "ပြန်ကြည့်ရန်"))
                                }
                        }
                    if (progress.isNotEmpty()) Hint(progress)
                    if (page != "Login")
                        Row(full, verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                if (page == "Home") t("Today", "ယနေ့") else title(page),
                                Modifier.weight(1f),
                                fontSize = 25.sp,
                                fontWeight = FontWeight.Bold,
                            )
                            if (active && page != "Recovery")
                                IconButton(onClick = { task { load() } }, enabled = !busy) {
                                    Icon(Icons.Default.Refresh, t("Refresh", "ပြန်ကြည့်ရန်"))
                                }
                        }
                    when (page) {
                        "Login" -> Login()
                        "Stores" -> {
                            if (shops.isEmpty())
                                Hint(
                                    t(
                                        "No active stores. Ask the owner for access.",
                                        "ဆိုင်ဝင်ခွင့် မရှိပါ",
                                    )
                                )
                            shops.forEach { s ->
                                Panel {
                                    Line(s.name, labelFor(s.role), s.domain) { task { select(s) } }
                                }
                            }
                            Action(t("Refresh stores", "ဆိုင်ပြန်စစ်ရန်")) { task { enter() } }
                            Action(t("Sign out", "ထွက်ရန်")) { logout(false) }
                        }
                        "Recovery" ->
                            Panel {
                                Hint(
                                    t(
                                        "A submission may have succeeded. Check it before retrying with the same reference.",
                                        "တင်ပြီးဖြစ်နိုင်သည်။ အရင်စစ်ပါ",
                                    )
                                )
                                Action(t("Check receipt", "ပြေစာစစ်ရန်"), true, online) {
                                    task { recover() }
                                }
                                Action(
                                    t("Retry same operation", "မူရင်းအတိုင်း ပြန်တင်မည်"),
                                    false,
                                    online,
                                ) {
                                    task { perform() }
                                }
                            }
                        "Home",
                        "Reports" -> Dashboard()
                        "More",
                        "Create" -> Shortcuts(page == "Create")
                        "Sale",
                        "Social",
                        "Receipt",
                        "Receipts",
                        "Return" -> Sales()
                        "Orders",
                        "Order" -> Orders()
                        "Collection",
                        "Product",
                        "Products",
                        "Inventory",
                        "Stock",
                        "Import",
                        "Review" -> Catalogue()
                        else -> Business()
                    }
                    Spacer(Modifier.height(28.dp))
                }
            }
        }
    }
}

@Composable
fun Desk.Logo() {
    var bytes by remember(shop?.id) { mutableStateOf<ByteArray?>(null) }
    val store = shop
    LaunchedEffect(store, ctx.str("logo")) {
        val rev = ctx.str("logo")
        if (store != null && rev.isNotBlank())
            bytes =
                withContext(Dispatchers.IO) {
                    runCatching {
                            val url =
                                BuildConfig.ORIGIN + "/api/v1/stores/" + store.id + "/logo/" + rev
                            okhttp3
                                .OkHttpClient()
                                .newCall(okhttp3.Request.Builder().url(url).build())
                                .execute()
                                .use { if (it.isSuccessful) it.body?.bytes() else null }
                        }
                        .getOrNull()
                }
    }
    val image =
        remember(bytes) {
            bytes?.let { BitmapFactory.decodeByteArray(it, 0, it.size)?.asImageBitmap() }
        }
    if (image != null) Image(image, null, Modifier.size(38.dp).clip(round))
    else
        Box(Modifier.size(38.dp).background(gold, round), contentAlignment = Alignment.Center) {
            Text(store?.name?.take(1) ?: "Z", color = ink, fontWeight = FontWeight.Bold)
        }
}
