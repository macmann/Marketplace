package online.zaysine.merchant

import android.app.Application
import android.content.Intent
import android.net.Uri
import androidx.compose.runtime.*
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import java.io.File
import kotlinx.coroutines.*
import kotlinx.serialization.json.*
import online.zaysine.secure.AndroidVault

class Desk
@JvmOverloads
constructor(
    app: Application,
    private val storage: (String, String) -> online.zaysine.secure.Vault = { key, name ->
        AndroidVault(app, key, name)
    },
) : AndroidViewModel(app) {
    val api = Transport(AndroidVault(app, "merchant:" + BuildConfig.APP_UUID))
    val media = Attachments(app)
    val prefs = app.getSharedPreferences("appearance", 0)
    var my by mutableStateOf(prefs.getBoolean("my", false))
    var dark by mutableStateOf(prefs.getBoolean("dark", false))
    var online by mutableStateOf(true)
    var busy by mutableStateOf(false)
    var message by mutableStateOf("")
    var page by mutableStateOf("Login")
    var shops by mutableStateOf<List<MobileStoresItem>>(emptyList())
    var shop by mutableStateOf<MobileStoresItem?>(null)
    var ctx by mutableStateOf(empty)
    var data by mutableStateOf(empty)
    var results by mutableStateOf<List<JsonObject>>(emptyList())
    var fields by mutableStateOf(empty)
    var pending by mutableStateOf(empty)
    var link: OrderLink? = null
    var incoming by mutableStateOf(empty)
    var progress by mutableStateOf("")
    var proof by mutableStateOf("")
    var generation by mutableIntStateOf(0)
    private var started = false
    private var account = ""
    private var scope = ""
    private var stack = mutableListOf<Pair<String, JsonObject>>()
    private var seen = ""
    private var deferred: Intent? = null

    fun t(en: String, mm: String) = if (my) mm else en

    fun can(cap: String) = cap in ctx.strings("capabilities")

    fun get(k: String, d: String = "") = fields.str(k, d)

    fun num(k: String, d: Long = 0) = get(k).toLongOrNull() ?: d

    fun items(k: String = "lines") = fields.rows(k)

    val editors =
        setOf("Sale", "Social", "Product", "Import", "Expense", "Customer", "Return", "Close")

    private fun vault(kind: String) =
        storage(scope + ":" + kind, "desk." + fingerprint((scope + kind).encodeToByteArray()))

    internal fun bindDrafts(identity: String, role: String) {
        require(identity.isNotBlank() && role.isNotBlank())
        scope = identity + ":" + role
    }

    internal fun read(kind: String) =
        vault(kind).read()?.let { codec.parseToJsonElement(it).jsonObject } ?: empty

    private fun save(kind: String, value: JsonObject) {
        if (scope.isEmpty()) return
        if (value.isEmpty()) vault(kind).clear() else vault(kind).save(value.toString())
    }

    fun set(vararg pairs: Pair<String, Any?>) {
        fields = fields.with(*pairs)
        if (page in editors && scope.isNotEmpty()) {
            runCatching {
                    save(page, fields.with("_time" to System.currentTimeMillis(), "_schema" to 1))
                }
                .onFailure { message = t("Draft could not be saved", "မူကြမ်းမသိမ်းနိုင်ပါ") }
        }
    }

    fun putRows(k: String, rows: List<JsonObject>) = set(k to JsonArray(rows))

    fun removeFile(row: JsonObject) {
        if (row.containsKey("local")) media.file(row).delete()
    }

    fun cancelShare() {
        incoming.rows("files").forEach(::removeFile)
        incoming = empty
        seen = ""
    }

    fun discard() {
        items("files").forEach(::removeFile)
        if (page == "Import") seen = ""
        save(page, empty)
        fields = empty
    }

    fun reset() {
        generation++
        scope = ""
        shop = null
        ctx = empty
        page = "Stores"
        fields = empty
        results = emptyList()
        stack.clear()
        data = empty
        proof = ""
        message = ""
        pending = empty
        progress = ""
    }

    private fun lock() {
        val signedIn = account.isNotEmpty()
        reset()
        account = ""
        if (signedIn) {
            incoming.rows("files").forEach(::removeFile)
            incoming = empty
            seen = ""
            deferred = null
        }
        shops = emptyList()
        page = "Login"
    }

    fun task(block: suspend () -> Unit) {
        if (busy) return
        busy = true
        message = ""
        viewModelScope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (
                    e is Rejected && e.status == 401 ||
                        e is Rejected &&
                            e.code in
                                setOf(
                                    "APPLICATION_UNAVAILABLE",
                                    "APPLICATION_RETIRED",
                                    "UPDATE_REQUIRED",
                                    "ACCOUNT_UNAVAILABLE",
                                )
                ) {
                    api.forget()
                    lock()
                } else if (
                    e is Rejected &&
                        (e.status == 403 || e.code == "STORE_UNAVAILABLE") &&
                        page != "Login"
                )
                    reset()
                message =
                    when (e) {
                        is Rejected ->
                            when (e.code) {
                                "SIGN_IN_AGAIN" ->
                                    t(
                                        "Session interrupted. Sign in to check pending work.",
                                        "ပြတ်တောက်သွားသည်။ ပြန်ဝင်ပြီး စစ်ပါ။",
                                    )
                                "UPDATE_REQUIRED" ->
                                    t("Update ZaySine Merchant to continue", "အက်ပ်ကို အသစ်တင်ပါ")
                                "INVALID_CREDENTIALS" ->
                                    t("Check email and password", "အီးမေးလ်နှင့် စကားဝှက်စစ်ပါ")
                                "VERIFICATION_REQUIRED" ->
                                    t("Verify your account first", "အကောင့်အတည်ပြုပါ")
                                "STOCK",
                                "CHANGED",
                                "CONFLICT",
                                "TRANSITION" ->
                                    t(
                                        "Price, stock or status changed. Refresh first.",
                                        "ဈေး သို့မဟုတ် လက်ကျန်ပြောင်းသည်။ ပြန်ကြည့်ပါ",
                                    )
                                "PERMISSION_DENIED",
                                "ACCOUNT_UNAVAILABLE" ->
                                    t("Access changed. Check your store.", "ဆိုင်ဝင်ခွင့်စစ်ပါ")
                                "RATE_LIMITED",
                                "QUOTA",
                                "BUSY" ->
                                    t(
                                        "Limit reached. Retry later or create manually.",
                                        "ကန့်သတ်ချက်ပြည့်ပါပြီ",
                                    )
                                else ->
                                    t("Could not continue", "မလုပ်ဆောင်နိုင်ပါ") + " · " + e.code
                            }
                        is java.io.IOException ->
                            t(
                                "Connection interrupted. Check status before retrying.",
                                "လိုင်းပြတ်သည်။ ပြန်စစ်ပါ",
                            )
                        else ->
                            t(
                                "Check your entries or reattach the original media.",
                                "အချက်အလက် သို့မဟုတ် ပုံ ပြန်စစ်ပါ",
                            )
                    }
            } finally {
                busy = false
                progress = ""
                deferred?.let {
                    deferred = null
                    accept(it)
                }
            }
        }
    }

    suspend fun call(
        service: String,
        input: JsonObject,
        key: String = uuid(),
        file: ByteArray? = null,
        mime: String = "application/json",
        square: Boolean = false,
    ): JsonElement {
        val id = requireNotNull(shop).id
        val owner = account
        val version = generation
        val result =
            withContext(Dispatchers.IO) {
                api.command(owner, id, service, input, key, file, mime, square)
            }
        if (generation != version || id != shop?.id) throw CancellationException()
        return result
    }

    suspend fun biz(action: String, input: JsonObject = empty, key: String = uuid()) =
        call("business", input.with("action" to action), key)

    fun start(intent: Intent?) {
        if (started) return
        started = true

        if (intent != null) deferred = intent
        task {
            withContext(Dispatchers.IO) { media.expire() }
            if (
                runCatching {
                        AndroidVault(getApplication(), "merchant:" + BuildConfig.APP_UUID).read()
                    }
                    .getOrElse {
                        api.forget()
                        null
                    } != null
            )
                enter()
        }
    }

    suspend fun enter(email: String? = null, password: String = "") {
        shops = withContext(Dispatchers.IO) { api.enter(email, password) }
        account = api.actor
        reset()
        val target = link?.let { l -> shops.find { it.domain == l.domain } }
        if (link != null && target == null) {
            link = null
            message = t("Store unavailable", "ဆိုင်မရနိုင်ပါ")
            return
        }
        (target ?: shops.singleOrNull())?.let { select(it) }
    }

    suspend fun select(next: MobileStoresItem) {
        reset()
        shop = next
        ctx = biz("context").jsonObject
        bindDrafts(ctx.str("scope"), ctx.str("role"))
        pending = read("pending")
        val deep = link
        link = null
        when {
            pending.isNotEmpty() -> recover()
            deep != null && deep.domain == next.domain && deep.order.isBlank() && can("products") ->
                open("Import")
            deep != null &&
                deep.domain == next.domain &&
                deep.order.isNotBlank() &&
                can("fulfil") -> open("Order", obj("id" to deep.order))
            incoming.isNotEmpty() && can("products") -> showShare()
            else -> open("Home")
        }
    }

    fun logout(all: Boolean) = task {
        val known = shops
        val owner = account
        try {
            withContext(Dispatchers.IO) { api.logout(all) }
        } finally {
            for (s in known) {
                for (role in
                    listOf(
                        "OWNER",
                        "MANAGER",
                        "cashier",
                        "report",
                        "STAFF",
                        "FULFILMENT",
                        "VIEWER",
                    )) {
                    scope = fingerprint((s.id + owner).encodeToByteArray()) + ":" + role
                    editors.forEach { vault(it).clear() }
                }
            }
            media.clear()
            incoming = empty
            link = null
            deferred = null
            lock()
        }
    }

    fun accept(intent: Intent) {
        if (busy) {
            deferred = intent
            return
        }
        if (intent.action == Intent.ACTION_VIEW) {
            val target = orderLink(intent.data) ?: return
            link = target
            if (account.isNotEmpty()) task { enter() }
        } else if (
            intent.action == Intent.ACTION_SEND || intent.action == Intent.ACTION_SEND_MULTIPLE
        ) {
            task {
                val caption = incomingText(intent)
                val files = withContext(Dispatchers.IO) { media.copy(sharedUris(intent)) }
                require(caption.isNotBlank() || files.isNotEmpty())
                val digest =
                    fingerprint(
                        (caption + files.joinToString { it.str("digest") }).encodeToByteArray()
                    )
                if (seen == digest && (incoming.isNotEmpty() || get("share") == digest)) {
                    files.forEach(::removeFile)
                    return@task
                }
                seen = digest
                incoming.rows("files").forEach(::removeFile)
                incoming = obj("caption" to caption, "files" to JsonArray(files), "share" to digest)
                if (account.isNotEmpty()) {
                    if (shops.size > 1) reset()
                    else if (can("products") && pending.isEmpty()) showShare()
                    else message = t("Product access required", "ပစ္စည်းတင်ခွင့် လိုသည်")
                }
            }
        }
    }

    suspend fun showShare() {
        val payload = incoming
        incoming = empty
        try {
            open("Import", payload)
        } finally {
            if (page == "Import") set("source" to "share") else incoming = payload
        }
    }

    fun attach(uris: List<Uri>) = task {
        require(uris.size + items("files").size <= 12)
        val rows = withContext(Dispatchers.IO) { media.copy(uris) }
        putRows("files", items("files") + rows)
    }

    fun camera(file: File) = task {
        try {
            val row = withContext(Dispatchers.IO) { media.copy(file.inputStream()) }
            putRows("files", items("files") + row)
        } finally {
            file.delete()
        }
    }

    suspend fun sendFiles(service: String): List<String> {
        val rows = items("files").toMutableList()
        for ((i, row) in rows.withIndex()) {
            if (row.str("id").isNotEmpty() && row.str("uploadedAs", service) == service) continue
            progress = t("Uploading", "တင်နေသည်") + " " + (i + 1) + " / " + rows.size
            val bytes = withContext(Dispatchers.IO) { media.file(row).readBytes() }
            val result =
                call(
                        service,
                        empty,
                        file = bytes,
                        mime = row.str("mime"),
                        square = fields.yes("square"),
                    )
                    .jsonObject
            rows[i] = row.with("id" to result.str("id"), "uploadedAs" to service)
            putRows("files", rows)
        }
        return rows.map { it.str("id") }
    }

    fun go(name: String, input: JsonObject = empty) = task { open(name, input) }

    suspend fun open(name: String, input: JsonObject = empty, push: Boolean = true) {
        if (pending.isNotEmpty() && name != "Recovery") {
            page = "Recovery"
            return
        }
        if (name == "Home") stack.clear()
        else if (push && page != name && page !in listOf("Login", "Stores", "Recovery"))
            stack.add(page to fields)
        proof = ""
        page = name
        data = empty
        results = emptyList()
        val saved = if (name in editors && scope.isNotBlank()) read(name) else empty
        if (
            saved.isNotEmpty() &&
                input.isEmpty() &&
                !compatibleDraft(saved, System.currentTimeMillis())
        ) {
            message =
                t(
                    "Draft expired or incompatible. Start again.",
                    "မူကြမ်းသက်တမ်းကုန်သွားပါပြီ။ ပြန်စပါ။",
                )
            save(name, empty)
        }
        fields =
            if (
                saved.isNotEmpty() &&
                    input.isEmpty() &&
                    compatibleDraft(saved, System.currentTimeMillis())
            ) {
                message =
                    t("Draft restored. Check before submitting.", "မူကြမ်းပြန်ရပါပြီ။ ပြန်စစ်ပါ")
                saved
            } else input
        load()
    }

    fun back() {
        if (busy) return
        if (page == "Recovery") {
            reset()
            return
        }
        val last = stack.removeLastOrNull()
        task { if (last != null) open(last.first, last.second, false) else open("Home") }
    }

    suspend fun load() {
        val id = get("id")
        val filter = obj("page" to num("page"), "q" to get("q"))
        val span = obj("from" to get("from", ctx.str("today")), "to" to get("to", ctx.str("today")))
        val day = obj("day" to get("day", ctx.str("today")))
        when (page) {
            "Home",
            "Reports" -> if (can("report")) data = biz("report", span).jsonObject
            "Orders" ->
                data =
                    call(
                            "orders",
                            obj(
                                "action" to "inbox",
                                "page" to num("page"),
                                "search" to get("q"),
                                "filter" to get("filter"),
                                "from" to get("from").ifBlank { null },
                                "to" to get("to").ifBlank { null },
                            ),
                        )
                        .jsonObject
            "Order" -> data = call("orders", obj("action" to "inspect", "id" to id)).jsonObject
            "Products",
            "Inventory" ->
                data =
                    call(
                            "products",
                            filter.with(
                                "action" to "list",
                                "filter" to get("filter", "all"),
                                "category" to get("category").ifBlank { null },
                                "collection" to get("collection").ifBlank { null },
                            ),
                        )
                        .jsonObject
            "Product" -> {
                if (id.isNotBlank() && !fields.containsKey("name")) {
                    val p =
                        call("products", obj("action" to "list", "id" to id))
                            .jsonObject
                            .rows("products")
                            .first()
                    fields = p.with("files" to p["media"])
                }
                data = call("products", obj("action" to "list")).jsonObject
            }
            "Stock" ->
                results =
                    call("movements", obj("action" to "history", "id" to id)).jsonArray.map {
                        it.jsonObject
                    }
            "Sale",
            "Social",
            "Return" ->
                results =
                    biz(
                            "search",
                            filter.with(
                                "sort" to get("sort", "name"),
                                "category" to get("category").ifBlank { null },
                            ),
                        )
                        .jsonArray
                        .map { it.jsonObject }
            "Receipt" -> data = biz("receipt", obj("id" to id)).jsonObject
            "Customers",
            "Receipts" ->
                results =
                    biz(if (page == "Customers") "contacts" else "transactions", filter)
                        .jsonArray
                        .map { it.jsonObject }
            "Customer" ->
                if (id.isNotEmpty()) {
                    data = biz("customer", obj("id" to id)).jsonObject
                    if (!fields.containsKey("name"))
                        fields = data.only("id name phone address town notes revision")
                }
            "Expenses" ->
                results = biz("expenses", JsonObject(span + filter)).jsonArray.map { it.jsonObject }
            "Close" -> data = biz("cash", day).jsonObject
            "Staff" -> results = biz("staff").jsonArray.map { it.jsonObject }
            "Import",
            "Review",
            "Telegram" -> {
                data =
                    call("imports", obj("action" to "history", "id" to id.ifBlank { null }))
                        .jsonObject
                if (page == "Telegram")
                    data = data.with("settings" to call("orders", obj("action" to "settings")))
            }
            "Settings" -> data = call("store", obj("action" to "read")).jsonObject
            "Payments" -> data = call("orders", obj("action" to "settings")).jsonObject
        }
    }

    suspend fun submit(service: String, command: JsonObject, destination: String) {
        require(pending.isEmpty())
        val operation =
            obj(
                "service" to service,
                "body" to command,
                "key" to uuid(),
                "editor" to page,
                "destination" to destination,
            )
        save("pending", operation)
        pending = operation
        perform()
    }

    suspend fun recover() {
        page = "Recovery"
        if (pending.str("service") == "business") {
            try {
                finish(biz("recover", obj("operation" to pending.str("key"))))
            } catch (e: Rejected) {
                if (e.code != "MISSING") throw e
            }
        }
    }

    suspend fun perform() {
        val p = pending
        require(p.isNotEmpty())
        page = "Recovery"
        val answer =
            try {
                call(p.str("service"), p.child("body"), p.str("key"))
            } catch (e: Rejected) {
                if (e.status in listOf(400, 404, 409, 422) && e.code != "UPDATE_REQUIRED") {
                    save("pending", empty)
                    pending = empty
                    open(p.str("editor"), fields, false)
                }
                throw e
            }
        finish(answer)
    }

    private suspend fun finish(answer: JsonElement) {
        val dest = pending.str("destination")
        val editor = pending.str("editor")
        if (editor in editors) {
            read(editor).rows("files").forEach(::removeFile)
            save(editor, empty)
        }
        save("pending", empty)
        pending = empty
        stack.clear()
        val result = answer as? JsonObject ?: empty
        val id = result.child("replacement").str("id", result.str("id", fields.str("id")))
        open(dest, if (dest == "Receipt" || dest == "Order") obj("id" to id) else empty, false)
        message = t("Saved", "သိမ်းပြီး")
    }
}

fun compatibleDraft(record: JsonObject, now: Long) =
    record.str("_schema", "1") == "1" && now - record.long("_time") in 0L until 86400000L
