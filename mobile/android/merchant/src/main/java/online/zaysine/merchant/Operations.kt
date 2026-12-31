package online.zaysine.merchant

import android.graphics.BitmapFactory
import android.util.Base64
import androidx.activity.compose.*
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.*
import kotlinx.serialization.json.*

@Composable
fun Desk.Dashboard() {
    val home = page == "Home"
    if (!home) Panel { Dates() }
    val totals = data.child("totals")
    if (totals.isNotEmpty()) {
        Surface(full, color = ink, shape = round) {
            Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
                Text(t("Completed sales", "ရောင်းအား") + "   ·   " + data.str("from"), color = mint)
                Text(
                    totals.cash("sales"),
                    fontSize = 28.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White,
                )
                Text(
                    totals.str("placed") +
                        t(" orders received", " အော်ဒါ") +
                        "   ·   " +
                        totals.str("completed") +
                        t(" completed", " ပြီးစီး"),
                    color = gold,
                )
            }
        }
    }
    if (home && can("sale")) {
        Row(full, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            for (p in listOf("Sale", "Social")) Box(Modifier.weight(1f)) {
                Action(title(p), p == "Sale") { go(p) }
            }
        }
        if (can("products")) Action(t("＋ Add product", "＋ ပစ္စည်းတင်ရန်")) { go("Product") }
    }
    if (home && can("fulfil")) {
        Panel {
            Heading(t("Needs attention", "စစ်ဆေးရန်"))
            if (totals.isEmpty()) Action(title("Orders"), true) { go("Orders") }
            else
                listOf(
                        Triple("pending", "pending", t("Accept orders", "အော်ဒါလက်ခံရန်")),
                        Triple("review", "submitted", t("Review payments", "ငွေစစ်ရန်")),
                        Triple("dispatch", "preparing", t("Dispatch", "ပို့ရန်")),
                        Triple("low", "low", t("Low stock", "လက်ကျန်နည်း")),
                        Triple("sold", "sold", t("Sold out", "ကုန်ပြီ")),
                    )
                    .forEach { (field, filter, label) ->
                        Line(label, totals.str(field)) {
                            go(
                                if (field in listOf("low", "sold")) "Inventory" else "Orders",
                                obj("filter" to filter),
                            )
                        }
                    }
        }
    }
    if (home && can("sale") && !can("report")) Action(title("Receipts")) { go("Receipts") }
    if (totals.isEmpty()) return
    Panel {
        Line(t("Received", "လက်ခံပြီး"), totals.cash("collected"))
        Line(t("Outstanding COD", "ငွေရရန် COD"), totals.cash("cod"))
        Line(t("Outstanding now", "ရရန်ရှိ"), totals.cash("outstanding"))
        Line(title("Expenses"), totals.cash("expenses"))
        Line(t("Refunds", "အမ်းငွေ"), totals.cash("refunded"))
        val est = data.child("estimate")
        if (est.isNotEmpty()) {
            HorizontalDivider()
            Line(t("Estimated gross profit", "ခန့်မှန်းအမြတ်"), est.cash("profit"))
            Hint(
                est.str("known") +
                    " / " +
                    est.str("sold") +
                    t(" units with known cost. Missing costs excluded.", " အရင်းဈေးရှိသော အရေအတွက်")
            )
            Line(t("After expenses", "စရိတ်နုတ်ပြီး"), est.cash("operating"))
        }
    }
    if (home && can("receipt"))
        Panel {
            Heading(t("Recent transactions", "လတ်တလောအရောင်း"))
            data.rows("recent").forEach { Transaction(it) }
        }
    if (!home) {
        for ((section, key, amount) in
            listOf(
                Triple("channels", "channel", "gross"),
                Triple("products", "name", "net"),
                Triple("payments", "method", "collected"),
                Triple("expenses", "category", "amount"),
                Triple("staff", "operator", "gross"),
            )) {
            if (data.rows(section).isNotEmpty())
                Panel {
                    Heading(section.replaceFirstChar { it.uppercase() })
                    data.rows(section).forEach {
                        Line(it.str(key), it.cash(amount), it.str("label"))
                    }
                }
        }
        val context = LocalContext.current
        val export =
            rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) {
                uri ->
                if (uri != null)
                    task {
                        val report =
                            biz(
                                    "report",
                                    obj(
                                        "from" to data.str("from"),
                                        "to" to data.str("to"),
                                        "export" to true,
                                    ),
                                )
                                .jsonObject
                        withContext(Dispatchers.IO) {
                            requireNotNull(context.contentResolver.openOutputStream(uri))
                                .bufferedWriter()
                                .use { out ->
                                    fun cell(s: String): String {
                                        val safe =
                                            if (
                                                s.trimStart().firstOrNull() in
                                                    listOf('=', '+', '-', '@')
                                            )
                                                "'" + s
                                            else s
                                        return "\"" + safe.replace("\"", "\"\"") + "\""
                                    }
                                    report.forEach { (key, value) ->
                                        val rows =
                                            if (value is JsonArray) report.rows(key)
                                            else listOfNotNull(value as? JsonObject)
                                        if (rows.isNotEmpty()) {
                                            val columns = rows.first().keys
                                            out.write(
                                                (listOf(key) + columns).joinToString(",") {
                                                    cell(it)
                                                } + "\r\n"
                                            )
                                            rows.forEach { r ->
                                                out.write(
                                                    "," +
                                                        columns.joinToString(",") {
                                                            cell(r.str(it))
                                                        } +
                                                        "\r\n"
                                                )
                                            }
                                        }
                                    }
                                }
                        }
                    }
            }
        if (can("export"))
            Action(t("Export private CSV", "CSV သိမ်းရန်")) {
                export.launch("ZaySine-" + data.str("from") + ".csv")
            }
    }
}

@Composable
fun Desk.Orders() {
    if (page == "Orders") {
        Panel {
            Search()
            Options(
                "filter",
                listOf(
                        "",
                        "pending",
                        "submitted",
                        "confirmed",
                        "preparing",
                        "ready",
                        "dispatched",
                        "completed",
                        "cancelled",
                        "refundPending",
                        "market",
                        "app",
                        "web",
                        "pos",
                        "social",
                        "Messenger",
                        "TikTok",
                    )
                    .map { it to labelFor(it).ifBlank { t("All", "အားလုံး") } },
                "",
                true,
            )
            Tick("dates", t("Filter dates", "ရက်ရွေးမည်"))
            if (fields.yes("dates")) Dates()
        }
        Panel {
            if (!busy && data.rows("orders").isEmpty()) Hint(t("No orders found", "အော်ဒါမရှိပါ"))
            data.rows("orders").forEach { r ->
                Line(
                    r.str("ref"),
                    r.cash("total"),
                    r.str("detail", labelFor(r.str("source"))) +
                        " · " +
                        labelFor(r.str("state")) +
                        " · " +
                        labelFor(r.str("payment")),
                ) {
                    go("Order", obj("id" to r.str("id")))
                }
            }
            Pages(data.yes("more"))
        }
        return
    }
    if (data.isEmpty()) return
    val snap = data.child("snapshot")
    Panel {
        Heading(data.str("ref"))
        Hint(
            labelFor(data.str("source")) +
                " · " +
                labelFor(data.str("state")) +
                " · " +
                labelFor(data.str("fulfilment"))
        )
        snap.rows("items").forEach {
            Line(it.str("name"), it.cash("total"), it.str("label") + " × " + it.str("quantity"))
        }
        Line(
            t("Total", "စုစုပေါင်း"),
            snap.cash("total"),
            snap.child("payment").str("name") + " · " + labelFor(data.str("payment")),
        )
        val c = snap.child("customer")
        Line(
            c.str("name"),
            c.str("phone"),
            listOf("town", "address", "notes").joinToString(" ") { c.str(it) },
        )
        if (can("receipt")) Action(title("Receipt")) { go("Receipt", obj("id" to get("id"))) }
    }
    Panel {
        data.rows("timeline").forEach { r ->
            Line(r.str("action"), r.str("created").take(10), r.str("note"))
            if (r.str("asset").isNotEmpty() && can("evidence"))
                Action(t("Review payment proof", "ငွေလွှဲပြေစာကြည့်ရန်")) {
                    task {
                        proof =
                            call("orders", obj("action" to "proof", "id" to r.str("asset")))
                                .jsonObject
                                .str("image")
                    }
                }
        }
        if (proof.isNotEmpty()) {
            val bitmap =
                remember(proof) {
                    Base64.decode(proof, Base64.DEFAULT).let {
                        BitmapFactory.decodeByteArray(it, 0, it.size)?.asImageBitmap()
                    }
                }
            if (bitmap != null)
                Image(bitmap, t("Payment proof", "ငွေလွှဲပြေစာ"), full.heightIn(max = 340.dp))
        }
        Field("note", t("Note or tracking reference", "မှတ်စု သို့မဟုတ် ပို့ဆောင်မှုနံပါတ်"))
        val names =
            mapOf(
                "cash" to t("Record cash collection", "ငွေလက်ခံမည်"),
                "approve" to t("Confirm payment", "ငွေအတည်ပြုမည်"),
                "accept" to t("Accept", "လက်ခံမည်"),
                "decline" to t("Decline proof · request replacement", "ပြေစာအသစ်တောင်းရန်"),
                "prepare" to t("Prepare", "ပြင်ဆင်မည်"),
                "deliver" to t("Delivered", "ပို့ပြီး"),
                "dispatch" to t("Dispatch", "ပို့မည်"),
                "complete" to t("Complete", "ပြီးစီး"),
                "collect" to t("Collected", "ယူပြီး"),
                "cancel" to t("Cancel order", "အော်ဒါပယ်မည်"),
                "return" to t("Full return & restock", "အားလုံးပြန်အပ်ရန်"),
            )
        data.strings("actions").forEach { op ->
            val label = names[op] ?: op.replaceFirstChar { it.uppercase() }
            if (get("confirm") == op)
                Action(t("Confirm · ", "အတည်ပြု · ") + label, true, online) {
                    task {
                        submit(
                            "orders",
                            obj(
                                "action" to "change",
                                "id" to data.str("id"),
                                "revision" to data.long("revision"),
                                "operation" to op,
                                "note" to get("note"),
                            ),
                            "Order",
                        )
                    }
                }
            else Action(label) { set("confirm" to op) }
        }
    }
}

@Composable
fun Desk.Business() {
    when (page) {
        "Customers" ->
            Panel {
                Search()
                Action(t("New customer", "ဖောက်သည်အသစ်"), true) { go("Customer") }
                results.take(20).forEach { r ->
                    Line(r.str("name"), r.str("phone"), r.str("town")) {
                        go("Customer", obj("id" to r.str("id")))
                    }
                }
                Pages(results.size > 20)
            }
        "Customer" ->
            Panel {
                Field("name", t("Name", "အမည်"))
                Field("phone", t("Phone", "ဖုန်း"))
                Field("town", t("Township", "မြို့နယ်"))
                Field("address", t("Address", "လိပ်စာ"))
                Field("notes", t("Private notes", "သီးသန့်မှတ်စု"))
                if (get("id").isNotEmpty()) Tick("archived", t("Archive", "သိမ်းဆည်းမည်"))
                Action(t("Save customer", "သိမ်းမည်"), true, online) {
                    task {
                        submit(
                            "business",
                            fields
                                .only("id name phone town address notes archived")
                                .with("revision" to num("revision"), "action" to "contact"),
                            "Customers",
                        )
                    }
                }
                if (data.isNotEmpty()) {
                    Line(t("Completed", "ပြီးစီး"), data.str("purchases"))
                    Line(t("Open", "ကျန်ရှိ"), data.str("outstanding"))
                    data.rows("orders").forEach {
                        if (it.yes("owned") || can("return")) Transaction(it)
                        else Line(it.str("ref"), it.cash("total"))
                    }
                }
            }
        "Expenses" ->
            Panel {
                Action(title("Expense"), true) { go("Expense") }
                Dates()
                results.take(20).forEach { r ->
                    Line(
                        r.str("category"),
                        if (r.yes("void")) "×" else r.cash("amount"),
                        r.str("day") + " · " + r.str("description"),
                    ) {
                        if (!r.yes("void")) go("Expense", r)
                    }
                }
                Pages(results.size > 20)
            }
        "Expense" ->
            Panel {
                Field("day", t("Date", "ရက်"), ctx.str("today"))
                Field("amount", t("Amount · MMK", "ငွေပမာဏ"), number = true)
                Field("category", t("Category", "အမျိုးအစား"))
                Field("description", t("Description", "အကြောင်းအရာ"))
                Options(
                    "method",
                    ctx.rows("methods").map { it.str("id") to it.str("name") },
                    "cash",
                )
                val c = LocalContext.current
                val photo =
                    rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
                        if (uri != null)
                            task {
                                val encoded =
                                    withContext(Dispatchers.IO) {
                                        val f = media.copy(listOf(uri)).single()
                                        try {
                                            require(f.str("mime").startsWith("image/"))
                                            val raw = media.file(f).readBytes()
                                            require(raw.size < 179000)
                                            "data:" +
                                                f.str("mime") +
                                                ";base64," +
                                                Base64.encodeToString(raw, Base64.NO_WRAP)
                                        } finally {
                                            removeFile(f)
                                        }
                                    }
                                set("photo" to encoded)
                            }
                    }
                Action(
                    if (get("photo").isBlank()) t("Private image · under 179 KB", "ပုံထည့်ရန်")
                    else t("Replace image", "ပုံပြောင်းရန်")
                ) {
                    photo.launch("image/*")
                }
                if (get("id").isNotBlank()) {
                    Field("reason", t("Correction reason", "ပြင်ရသည့်အကြောင်း"))
                    Tick("void", t("Void", "ပယ်ဖျက်မည်"))
                }
                Action(t("Save expense", "စရိတ်သိမ်းမည်"), true, online) {
                    task {
                        submit(
                            "business",
                            fields
                                .only("id category reason void")
                                .with(
                                    "action" to "expense",
                                    "method" to get("method", "cash"),
                                    "amount" to num("amount"),
                                    "description" to get("description"),
                                    "revision" to num("revision"),
                                    "day" to get("day", ctx.str("today")),
                                    "photo" to get("photo").ifBlank { null },
                                ),
                            "Expenses",
                        )
                    }
                }
            }
        "Close" ->
            Panel {
                val day = get("day", ctx.str("today"))
                Field("day", t("Date", "ရက်"), ctx.str("today"))
                Action(t("Load day", "ပြန်စစ်ရန်")) { task { load() } }
                for (k in
                    listOf(
                        "sales",
                        "collections",
                        "refunds",
                        "expenses",
                        "additions",
                        "withdrawals",
                        "net",
                    )) Line(k.replaceFirstChar { it.uppercase() }, data.cash(k))
                Tick("move", t("Cash addition or withdrawal", "ငွေထည့် သို့မဟုတ် ထုတ်ရန်"))
                if (fields.yes("move")) {
                    Field("amount", t("Amount", "ငွေပမာဏ"), number = true)
                    Field("reason", t("Reason", "အကြောင်းပြချက်"))
                    Tick("withdraw", t("Withdrawal", "ထုတ်ငွေ"))
                    Action(t("Record movement", "သိမ်းမည်"), false, online) {
                        task {
                            submit(
                                "business",
                                obj(
                                    "action" to "move",
                                    "day" to day,
                                    "amount" to num("amount"),
                                    "reason" to get("reason"),
                                    "withdraw" to fields.yes("withdraw"),
                                ),
                                "Close",
                            )
                        }
                    }
                }
                val history = data.rows("history")
                Field("opening", t("Opening cash", "အစငွေ"), number = true)
                Field("counted", t("Counted", "ရေတွက်ငွေ"), number = true)
                val expected = data.long("net") + num("opening")
                Line(t("Expected", "ရှိရမည်"), money(expected.toString()))
                Line(t("Difference", "ကွာခြားငွေ"), money((num("counted") - expected).toString()))
                Field("notes", t("Notes", "မှတ်စု"))
                Action(
                    t("Confirm close", "နေ့ပိတ်မည်"),
                    true,
                    online && data.isNotEmpty() && get("counted").isNotBlank(),
                ) {
                    task {
                        submit(
                            "business",
                            obj(
                                "action" to "close",
                                "day" to day,
                                "opening" to num("opening"),
                                "counted" to num("counted"),
                                "expected" to expected,
                                "notes" to get("notes"),
                                "revision" to (history.firstOrNull()?.long("revision") ?: 0),
                            ),
                            "Close",
                        )
                    }
                }
                history.forEach {
                    Line(it.str("name"), it.child("figures").cash("counted"), it.str("notes"))
                }
            }
        "Staff" ->
            Panel {
                Field("reason", t("Reason for access change", "ခွင့်ပြုချက်ပြင်ရသည့်အကြောင်း"))
                results.forEach { m ->
                    Line(m.str("name"), m.str("preset"), m.str("role") + " · " + m.str("status"))
                    if (m.str("role") in listOf("STAFF", "VIEWER") && m.str("status") == "ACTIVE") {
                        val preset =
                            if (m.str("preset") != "none") "none"
                            else if (m.str("role") == "STAFF") "cashier" else "report"
                        Action(
                            t("Set access · ", "ခွင့်ပြုရန် · ") + preset,
                            false,
                            get("reason").isNotBlank(),
                        ) {
                            task {
                                submit(
                                    "business",
                                    obj(
                                        "action" to "access",
                                        "id" to m.str("id"),
                                        "revision" to m.long("revision"),
                                        "preset" to preset,
                                        "reason" to get("reason"),
                                    ),
                                    "Staff",
                                )
                            }
                        }
                    }
                }
            }
        "Settings",
        "Payments",
        "Telegram" -> Setup()
    }
}
