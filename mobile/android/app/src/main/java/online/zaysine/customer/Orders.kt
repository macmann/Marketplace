package online.zaysine.customer

import android.content.Context
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import java.security.SecureRandom
import java.util.UUID
import kotlinx.coroutines.*
import org.json.JSONObject as Obj

private fun Obj.rows(key: String) =
    getJSONArray(key).let { a -> List(a.length()) { a.getJSONObject(it) } }

private fun uuid() = UUID.randomUUID().toString()

private fun cmd(action: String) = Obj().put("action", action)

private fun Obj.amount(k: String) = "%,d MMK".format(getLong(k))

class Orders(
    val api: Api,
    val context: Context,
    val scope: CoroutineScope,
    val token: suspend () -> String?,
) {
    var page by mutableStateOf("")
    var busy by mutableStateOf(false)
    var error by mutableStateOf(false)
    var reason by mutableStateOf("")
    var enabled by mutableStateOf(false)
    var cart by mutableStateOf(Obj())
    var data by mutableStateOf(Obj())
    var buy: Obj? = null
    var draft = Obj()
    var quote = Obj()
    var selection: Product? = null
    var index by mutableIntStateOf(0)

    suspend fun forget() {
        call(cmd("forget"))
        guest.clear()
        pending.clear()
        page = ""
        load()
    }

    private val guest = AndroidVault(context, api.shop.sessionScope, "basket")
    private val pending = AndroidVault(context, api.shop.sessionScope, "attempt")

    suspend fun call(c: Obj, key: String = uuid(), image: String? = null): Obj {
        val auth = withContext(Dispatchers.IO) { token() }
        val handle =
            withContext(Dispatchers.IO) {
                guest.read()
                    ?: Base64.encodeToString(
                            ByteArray(32).also { SecureRandom().nextBytes(it) },
                            Base64.NO_WRAP or Base64.URL_SAFE or Base64.NO_PADDING,
                        )
                        .also { guest.save(it) }
            }
        return api.orders(Obj().put("command", c).put("image", image).toString(), handle, key, auth)
    }

    fun work(task: suspend Orders.() -> Unit) {
        if (busy) return
        busy = true
        error = false
        reason = ""
        scope.launch {
            try {
                task()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                reason = (e as? ApiFailure)?.code.orEmpty()
                if (BuildConfig.DEBUG)
                    android.util.Log.w(
                        "Checkout",
                        if (e is ApiFailure) e.code else e.javaClass.simpleName,
                    )
                error = true
            } finally {
                busy = false
            }
        }
    }

    suspend fun load() {
        cart = call(cmd("cart"))
        enabled = true
    }

    suspend fun detail(id: String) {
        data = call(cmd("detail").put("id", id))
        page = "detail"
    }

    suspend fun history(n: Int = 0) {
        data = call(cmd("history").put("page", n))
        index = n
        page = "history"
    }

    suspend fun resume() {
        load()
        val key = pending.read() ?: return
        try {
            detail(call(cmd("recover").put("id", key)).getString("id"))
            pending.clear()
        } catch (e: ApiFailure) {
            if (e.code == "missing") pending.clear() else throw e
        }
    }

    suspend fun submit() {
        val key = pending.read() ?: uuid().also { pending.save(it) }
        try {
            val r =
                call(
                    Obj(draft.toString())
                        .put("action", "submit")
                        .put("quote", quote.getString("quote"))
                        .put("consent", true),
                    key,
                )
            detail(r.getString("id"))
            pending.clear()
            buy = null
            load()
        } catch (e: ApiFailure) {
            if (e.code in listOf("changed", "method", "unavailable", "location")) {
                pending.clear()
                page = "checkout"
                load()
            }
            throw e
        }
    }

    suspend fun change(op: String, note: String = "", uri: Uri? = null) {
        val id = data.getString("id")
        val b64 =
            uri?.let {
                withContext(Dispatchers.IO) {
                    require(it.scheme == "content")
                    requireNotNull(context.contentResolver.openInputStream(it)).use { stream ->
                        val out = java.io.ByteArrayOutputStream()
                        val block = ByteArray(8192)
                        while (true) {
                            val n = stream.read(block)
                            if (n < 0) break
                            require(out.size() + n <= 4000000)
                            out.write(block, 0, n)
                        }
                        Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
                    }
                }
            }
        call(
            cmd("change")
                .put("id", id)
                .put("revision", data.getInt("revision"))
                .put("operation", op)
                .put("note", note),
            image = b64,
        )
        detail(id)
    }
}

@Composable
fun rememberOrders(api: Api, p: Presentation, token: suspend () -> String?): Orders {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val orders = remember(api) { Orders(api, context, scope, token) }
    LaunchedEffect(orders) { orders.work { resume() } }
    return orders
}

@Composable
fun OrderLinks(o: Orders, p: Presentation) {
    Row {
        TextButton({
            o.work {
                load()
                page = "cart"
            }
        }) {
            Text(
                p.t("Cart", "ဈေးခြင်း") +
                    " · " +
                    o.cart.rows("items").sumOf { it.getInt("quantity") }
            )
        }
        TextButton({ o.work { history() } }) { Text(p.t("Orders", "အော်ဒါများ")) }
    }
    if (o.error)
        Text(
            when (o.reason) {
                "unavailable",
                "stock" -> p.t("Check quantity and availability", "လက်ကျန်စစ်ပါ")
                "changed",
                "method" ->
                    p.t("Prices or methods changed. Review again.", "ဈေးပြောင်းထားသည်။ ပြန်စစ်ပါ။")
                "invalid",
                "location" -> p.t("Check your phone number and address", "ဖုန်းနှင့် လိပ်စာစစ်ပါ")
                "denied",
                "login",
                "SESSION_EXPIRED",
                "SESSION_REVOKED" -> p.t("Sign in again", "ပြန်လည်ဝင်ပါ")
                else -> p.t("Check connection and retry", "ပြန်စမ်းပါ")
            }
        )
}

@Composable
fun Purchase(o: Orders, p: Presentation, item: Product, v: ProductOption) {
    val line = Obj().put("product", item.id).put("variant", v.id).put("quantity", 1)
    Button(
        {
            o.work {
                call(line.put("action", "add"))
                load()
                page = "cart"
            }
        },
        enabled = !o.busy,
    ) {
        Text(p.t("Add to cart", "ခြင်းထဲထည့်ရန်"))
    }
    OutlinedButton(
        {
            o.buy = line
            o.draft = Obj()
            o.page = "checkout"
        },
        enabled = !o.busy,
    ) {
        Text(p.t("Buy now", "ယခုဝယ်ရန်"))
    }
    OrderLinks(o, p)
}

@Composable
private fun CustomerForm(o: Orders, p: Presentation) {
    val config = o.cart.getJSONObject("config")
    val values = remember { mutableStateMapOf<String, String>() }
    val deliveries = config.rows("delivery")
    var method by
        remember(config) {
            mutableStateOf(
                deliveries.find { it.getString("id") == o.draft.optString("delivery") }
                    ?: deliveries.firstOrNull()
            )
        }
    val pickup = method?.getBoolean("pickup") == true
    val payments =
        config.rows("payments").filter {
            val methods = it.getJSONArray("methods")
            (methods.length() == 0 ||
                (0 until methods.length()).any { i ->
                    methods.getString(i) == method?.getString("id")
                }) &&
                if (pickup) it.getString("type") != "cod" else it.getString("type") != "pickup"
        }
    var pay by
        remember(method) {
            mutableStateOf(
                payments.find { it.getString("id") == o.draft.optString("payment") }
                    ?: payments.firstOrNull()
            )
        }
    val saved =
        o.draft.optJSONObject("customer")
            ?: o.cart.optJSONObject("address")
            ?: o.cart.optJSONObject("account")
    var save by remember { mutableStateOf(o.draft.optBoolean("save")) }
    val fields =
        listOf(
            "name" to p.t("Name", "အမည်"),
            "phone" to p.t("Phone", "ဖုန်း"),
            "region" to p.t("Region", "တိုင်း"),
            "town" to p.t("Township", "မြို့နယ်"),
            "address" to p.t("Address", "လိပ်စာ"),
            "notes" to p.t("Notes", "မှတ်ချက်"),
        )
    fun value(k: String) =
        values[k] ?: saved?.optString(k, "").orEmpty().takeUnless { it == "null" }.orEmpty()
    Text(
        p.t("Delivery or pickup", "ပို့ဆောင်ရန် သို့ လာယူရန်"),
        style = MaterialTheme.typography.titleLarge,
    )
    deliveries.forEach { d ->
        FilterChip(method == d, { method = d }, { Text(d.getString("name")) })
    }
    fields.forEach { (k, label) ->
        if (!pickup || k in listOf("name", "phone", "notes"))
            OutlinedTextField(
                value(k),
                { values[k] = it },
                Modifier.fillMaxWidth(),
                label = { Text(label) },
            )
    }
    if (!o.cart.getBoolean("guest") && !pickup)
        FilterChip(save, { save = !save }, { Text(p.t("Save address", "လိပ်စာမှတ်ထားရန်")) })
    Text(p.t("Payment", "ငွေပေးချေမှု"), style = MaterialTheme.typography.titleLarge)
    payments.forEach { m -> FilterChip(pay == m, { pay = m }, { Text(m.getString("name")) }) }
    if (pay == null) Text(p.t("No payment method available", "ငွေပေးချေနည်း မရှိပါ"))
    Button(
        {
            o.work {
                val customer = Obj()
                fields.forEach { (k, _) ->
                    customer.put(
                        k,
                        if (pickup && k in listOf("region", "town", "address")) "" else value(k),
                    )
                }
                draft =
                    cmd("quote")
                        .put("save", save && !pickup)
                        .put("customer", customer)
                        .put("delivery", method?.getString("id"))
                        .put("payment", pay?.getString("id"))
                        .put("buy", buy)
                quote = call(draft)
                page = "review"
            }
        },
        enabled = method != null && pay != null && !o.busy,
    ) {
        Text(p.t("Review total", "စုစုပေါင်းစစ်ရန်"))
    }
}

@Composable
private fun OrderInfo(o: Orders, p: Presentation) {
    val data = o.data
    val s = data.getJSONObject("snapshot")
    val payment = s.getJSONObject("payment")
    val actions = data.getJSONArray("actions")
    var note by remember(data) { mutableStateOf("") }
    val activity = androidx.activity.compose.LocalActivity.current as? MainActivity
    val picker =
        rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
            activity?.choosingEvidence = false
            if (uri != null) o.work { change("submitEvidence", note, uri) }
        }
    Text(data.getString("ref"), style = MaterialTheme.typography.headlineSmall)
    Text(listOf("state", "payment", "fulfilment").joinToString(" · ") { data.getString(it) })
    Text(payment.getString("name"))
    Text(
        listOf("holder", "bank", "account", "instructions").joinToString(" ") {
            payment.getString(it)
        }
    )
    if (!payment.isNull("qr")) {
        val bitmap by
            produceState<android.graphics.Bitmap?>(null, data) {
                try {
                    val bytes =
                        Base64.decode(
                            o.call(cmd("image").put("id", payment.getString("qr")))
                                .getString("image"),
                            Base64.DEFAULT,
                        )
                    value = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                } catch (_: Exception) {
                    o.error = true
                }
            }
        bitmap?.let { Image(it.asImageBitmap(), "QR", Modifier.size(200.dp)) }
    }
    data.rows("timeline").forEach {
        Text(
            it.getString("action") +
                " · " +
                it.getString("created").take(16) +
                " " +
                it.optString("note")
        )
    }
    for (i in 0 until actions.length()) {
        val a = actions.getString(i)
        if (a == "submitEvidence") {
            OutlinedTextField(
                note,
                { note = it },
                label = { Text(p.t("Transfer reference", "ငွေလွှဲမှတ်ချက်")) },
            )
            Button({
                activity?.choosingEvidence = true
                try {
                    picker.launch("image/*")
                } catch (_: android.content.ActivityNotFoundException) {
                    activity?.choosingEvidence = false
                    o.error = true
                }
            }) {
                Text(p.t("Upload evidence", "ငွေလွှဲပုံတင်ရန်"))
            }
        } else {
            var confirm by remember(a) { mutableStateOf(false) }
            OutlinedButton({ if (confirm) o.work { change(a) } else confirm = true }) {
                Text(
                    if (confirm) p.t("Confirm cancellation", "အတည်ပြုပါ")
                    else if (a == "cancel") p.t("Cancel order", "အော်ဒါပယ်ရန်")
                    else p.t("Request cancellation", "ပယ်ရန်တောင်းဆိုပါ")
                )
            }
        }
    }
    Button({ o.work { detail(data.getString("id")) } }) {
        Text(p.t("Refresh order", "အော်ဒါပြန်ယူရန်"))
    }
}

@Composable
fun OrderScreen(o: Orders, p: Presentation) {
    val close = { if (!o.busy) o.page = "" }
    BackHandler { close() }
    Column(
        Modifier.fillMaxSize().verticalScroll(key(o.page) { rememberScrollState() }).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        TextButton(close) { Text("← " + p.name) }
        OrderLinks(o, p)
        if (o.busy) LinearProgressIndicator()
        key(o.page) {
            when (o.page) {
                "variants" -> {
                    val product = requireNotNull(o.selection)
                    Text(product.name, style = MaterialTheme.typography.titleLarge)
                    product.variants.forEach { variant ->
                        OutlinedButton(
                            {
                                o.buy =
                                    Obj()
                                        .put("product", product.id)
                                        .put("variant", variant.id)
                                        .put("quantity", 1)
                                o.draft = Obj()
                                o.page = "checkout"
                            },
                            enabled = variant.available,
                        ) {
                            Text(
                                variant.label.ifBlank { p.t("Buy now", "ယခုဝယ်ရန်") } +
                                    " · " +
                                    mmk(variant.price, p.my)
                            )
                        }
                    }
                }
                "checkout" -> CustomerForm(o, p)
                "history" -> {
                    o.data.rows("orders").forEach { r ->
                        OutlinedButton({ o.work { detail(r.getString("id")) } }) {
                            Text(
                                r.getString("ref") +
                                    " · " +
                                    r.getString("state") +
                                    " · " +
                                    r.amount("total")
                            )
                        }
                    }
                    if (o.index > 0) TextButton({ o.work { history(index - 1) } }) { Text("←") }
                    if (o.data.getBoolean("more"))
                        TextButton({ o.work { history(index + 1) } }) { Text("→") }
                }
                else -> {
                    val cart = o.page == "cart"
                    val s =
                        if (cart) o.cart
                        else (if (o.page == "review") o.quote else o.data).getJSONObject("snapshot")
                    if (o.page == "detail") OrderInfo(o, p)
                    s.rows("items").forEach { line ->
                        Card(Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(12.dp)) {
                                Text(
                                    line.getString("name") + " · " + line.optString("label"),
                                    style = MaterialTheme.typography.titleMedium,
                                )
                                val n = line.getInt("quantity")
                                Text(
                                    line.amount("price") + " × " + n + " · " + line.amount("total")
                                )
                                if (line.optBoolean("priceChanged"))
                                    Text(
                                        p.t("Price updated from ", "ယခင်ဈေး ") +
                                            line.amount("addedPrice")
                                    )
                                if (!line.getBoolean("available"))
                                    Text(p.t("Unavailable", "ကုန်ပြီ"))
                                if (cart)
                                    Row {
                                        listOf(
                                                "−" to n - 1,
                                                "+" to n + 1,
                                                p.t("Remove", "ဖယ်ရန်") to 0,
                                            )
                                            .forEach { (label, count) ->
                                                TextButton({
                                                    o.work {
                                                        call(
                                                            cmd("set")
                                                                .put(
                                                                    "product",
                                                                    line.getString("product"),
                                                                )
                                                                .put(
                                                                    "variant",
                                                                    line.getString("variant"),
                                                                )
                                                                .put("quantity", count)
                                                        )
                                                        load()
                                                    }
                                                }) {
                                                    Text(label)
                                                }
                                            }
                                    }
                            }
                        }
                    }
                    Text(p.t("Subtotal", "တန်ဖိုး") + " · " + s.amount("subtotal"))
                    if (cart && s.getJSONArray("items").length() > 0) {
                        Button({
                            o.buy = null
                            o.draft = Obj()
                            o.page = "checkout"
                        }) {
                            Text(p.t("Checkout", "ငွေရှင်းရန်"))
                        }
                        TextButton({
                            o.work {
                                call(cmd("clear"))
                                load()
                            }
                        }) {
                            Text(p.t("Clear cart", "ရှင်းရန်"))
                        }
                    }
                    if (cart && s.getBoolean("guest")) {
                        var confirm by remember { mutableStateOf(false) }
                        TextButton({ if (confirm) o.work { forget() } else confirm = true }) {
                            Text(
                                if (confirm) p.t("Confirm loss of guest orders", "အတည်ပြုပါ")
                                else p.t("Revoke guest access", "ဧည့်သည်အဖြစ် ဝင်ခွင့်ဖျက်ရန်")
                            )
                        }
                    }
                    if (!cart) {
                        val customer = s.getJSONObject("customer")
                        Text(
                            listOf("name", "phone", "town", "address", "notes")
                                .map { customer.optString(it) }
                                .filter { it.isNotBlank() }
                                .joinToString(" · ")
                        )
                        val delivery = s.getJSONObject("delivery")
                        Text(delivery.getString("name") + " · " + s.amount("fee"))
                        Text(delivery.getString("instructions"))
                        Text(s.getJSONObject("payment").getString("name"))
                        Text(s.amount("total"), style = MaterialTheme.typography.headlineSmall)
                        Text(s.getString("terms") + " · " + s.getString("contact"))
                    }
                    if (o.page == "review") {
                        Text(
                            p.t(
                                "Placing this order shares your details with this store.",
                                "ဆိုင်သို့ အချက်အလက်များ ပေးပို့မည်။",
                            )
                        )
                        Button({ o.work { submit() } }, enabled = !o.busy) {
                            Text(p.t("Place order", "အော်ဒါတင်ရန်"))
                        }
                        TextButton({ o.page = "checkout" }) { Text(p.t("Edit", "ပြင်ရန်")) }
                    }
                }
            }
        }
    }
}
