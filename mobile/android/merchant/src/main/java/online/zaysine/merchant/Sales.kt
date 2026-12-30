package online.zaysine.merchant

import android.content.Intent
import androidx.activity.compose.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.*
import kotlinx.serialization.json.*

fun Desk.basket(): JsonObject {
    val pos = page == "Sale"
    val customer =
        if (get("name").isBlank() || get("contact").isNotEmpty()) null
        else fields.only("name phone address town")
    val lines =
        items().map { line ->
            val clean =
                if (line.containsKey("variant"))
                    line.only("variant quantity expected override discount")
                else line.only("name price quantity cost label discount notes")
            clean
        }
    val discount =
        if (num("off") > 0) obj("kind" to get("kind", "fixed"), "value" to num("off")) else null
    val paid = pos || fields.yes("confirmed")
    val method = get("method", "cash")
    val sale =
        obj(
            "action" to if (pos) "sale" else "order",
            "method" to method,
            "confirmed" to paid,
            "lines" to JsonArray(lines),
            "tender" to if (paid && method == "cash") get("tender").toLongOrNull() else null,
            "customer" to customer,
            "contact" to get("contact").ifBlank { null },
            "reason" to get("reason"),
            "notes" to get("notes"),
            "message" to get("message"),
            "discount" to discount,
        )
    return if (pos) sale
    else
        sale.with(
            "detail" to get("detail", "Messenger"),
            "pickup" to fields.yes("pickup"),
            "fee" to if (fields.yes("pickup")) 0L else num("fee"),
        )
}

fun Desk.add(row: JsonObject) {
    val old = items().toMutableList()
    val index =
        old.indexOfFirst { it.containsKey("variant") && it.str("variant") == row.str("variant") }
    if (index >= 0) old[index] = old[index].with("quantity" to old[index].long("quantity") + 1)
    else old += row.with("quantity" to 1)
    putRows("lines", old)
}

@Composable
fun Desk.Picker(replace: Boolean = false) {
    Panel {
        Search()
        Options(
            "category",
            listOf("" to t("All", "အားလုံး")) +
                ctx.rows("categories").map {
                    it.str("id") to it.str(if (my) "name_my" else "name_en")
                },
            "",
            true,
        )
        Options(
            "sort",
            listOf(
                "name" to t("Name", "အမည်"),
                "frequent" to t("Frequent", "အရောင်းများ"),
                "recent" to t("Recent", "လတ်တလော"),
            ),
            "name",
            true,
        )
        results.take(20).forEach { r ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Thumb(r.str("asset"))
                Box(Modifier.weight(1f)) {
                    Line(
                        r.str("name"),
                        if (r.yes("live")) r.cash("price") else t("Sold out", "ကုန်ပြီ"),
                        r.str("label") + " · " + if (r.yes("tracked")) r.str("available") else "—",
                    ) {
                        if (r.yes("live") && !busy) {
                            val item =
                                obj(
                                    "variant" to r.str("variant"),
                                    "name" to r.str("name"),
                                    "label" to r.str("label"),
                                    "expected" to r.long("price"),
                                )
                            if (replace) set("replace" to item) else add(item)
                        }
                    }
                }
            }
        }
        if (!busy && results.isEmpty()) Hint(t("No matches", "မတွေ့ပါ"))
        Pages(results.size > 20)
    }
}

@Composable
fun Desk.Sales() {
    when (page) {
        "Receipt" -> {
            Receipt()
            return
        }
        "Receipts" -> {
            Panel {
                Search()
                results.take(20).forEach { Transaction(it) }
                Pages(results.size > 20)
            }
            return
        }
        "Return" -> {
            Reverse()
            return
        }
    }
    val pos = page == "Sale"
    val basket = basket()
    var quote by remember(basket) { mutableStateOf(empty) }
    var contacts by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var manual by remember { mutableStateOf(false) }
    var buyer by remember { mutableStateOf(!pos) }
    if (!pos)
        Panel {
            Hint(t("Order received through", "အော်ဒါလမ်းကြောင်း"))
            Options(
                "detail",
                listOf(
                        "Messenger",
                        "Facebook",
                        "TikTok",
                        "Telegram",
                        "Viber",
                        "WhatsApp",
                        "Telephone",
                        "Walk-in",
                        "Other",
                    )
                    .map { it to it },
                "Messenger",
            )
        }
    if (items().isNotEmpty())
        Panel {
            Heading(t("Basket", "ရောင်းရန်"))
            items().forEachIndexed { i, line ->
                val price = if (line.containsKey("variant")) "expected" else "price"
                Line(line.str("name"), line.cash(price), line.str("label"))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    for (delta in listOf(-1L, 1L)) {
                        if (delta == 1L) Text(line.str("quantity"), fontWeight = FontWeight.Bold)
                        OutlinedButton(
                            onClick = {
                                val next = items().toMutableList()
                                val n = line.long("quantity") + delta
                                if (n == 0L) next.removeAt(i)
                                else next[i] = line.with("quantity" to n)
                                putRows("lines", next)
                            },
                            enabled = !busy,
                        ) {
                            Text(if (delta == 1L) "+" else "−")
                        }
                        Spacer(Modifier.width(10.dp))
                    }
                    if (can("override") && line.containsKey("variant"))
                        TextButton(
                            onClick = {
                                set(
                                    "editLine" to
                                        if (get("editLine") == i.toString()) "-" else i.toString()
                                )
                            }
                        ) {
                            Text(t("Price", "ဈေး"))
                        }
                }
                if (get("editLine") == i.toString() && can("override")) {
                    Field("override", t("New unit price", "ဈေးအသစ်"), number = true)
                    Action(t("Apply price", "ဈေးပြင်မည်")) {
                        putRows(
                            "lines",
                            items().toMutableList().apply {
                                set(i, line.with("override" to num("override")))
                            },
                        )
                        set("editLine" to "-", "override" to "")
                    }
                }
            }
        }
    Action(t("＋ Manual item", "＋ ကိုယ်တိုင်ထည့်ရန်")) { manual = !manual }
    if (manual)
        Panel {
            Field("item", t("Item name", "ပစ္စည်းအမည်"))
            Field("price", t("Unit price", "ဈေး"), number = true)
            if (can("cost")) Field("cost", t("Private cost", "အရင်းဈေး"), number = true)
            Action(
                t("Add to basket", "ထည့်မည်"),
                true,
                num("price") > 0 && get("item").isNotBlank(),
            ) {
                add(
                    obj(
                        "name" to get("item"),
                        "price" to num("price"),
                        "cost" to get("cost").toLongOrNull(),
                    )
                )
                set("item" to "", "price" to "", "cost" to "")
                manual = false
            }
        }
    if (items().isEmpty()) Picker()
    if (pos)
        TextButton(onClick = { buyer = !buyer }) {
            Text(t("Customer · optional", "ဖောက်သည် · ရွေးနိုင်သည်"))
        }
    if (buyer)
        Panel {
            Field("lookup", t("Customer name or phone", "ဖောက်သည် သို့မဟုတ် ဖုန်း"))
            Action(t("Find customer", "ဖောက်သည်ရှာရန်")) {
                task {
                    contacts =
                        biz("contacts", obj("q" to get("lookup"))).jsonArray.map { it.jsonObject }
                }
            }
            contacts.forEach { r ->
                Line(r.str("name"), r.str("phone")) {
                    set("contact" to r.str("id"), "name" to r.str("name"))
                    contacts = emptyList()
                }
            }
            if (get("contact").isEmpty()) {
                Field("name", t("Name", "အမည်"))
                Field("phone", t("Phone", "ဖုန်း"))
                if (!pos && !fields.yes("pickup")) {
                    Field("town", t("Township", "မြို့နယ်"))
                    Field("address", t("Address", "လိပ်စာ"))
                }
            } else Line(get("name"), t("Clear", "ဖယ်ရန်")) { set("contact" to "", "name" to "") }
            if (!pos) {
                Tick("pickup", t("Store pickup", "ဆိုင်တွင်ယူမည်"))
                if (!fields.yes("pickup")) Field("fee", t("Delivery fee", "ပို့ခ"), number = true)
            }
        }
    if (items().isNotEmpty()) {
        Panel {
            Heading(t("Payment", "ငွေပေးချေမှု"))
            if (can("discount")) {
                Tick("adjust", t("Discount or price override", "ဈေးလျှော့မည်"))
                if (fields.yes("adjust") || items().any { it.containsKey("override") }) {
                    Options("kind", listOf("fixed" to "MMK", "percent" to "%"), "fixed")
                    Field("off", t("Discount", "လျှော့ငွေ"), number = true)
                    Field("reason", t("Reason", "အကြောင်းပြချက်"))
                }
            }
            Options("method", ctx.rows("methods").map { it.str("id") to it.str("name") }, "cash")
            if (!pos) {
                Field("notes", t("Staff note", "သီးသန့်မှတ်စု"))
                Field("message", t("Receipt note", "ပြေစာမှတ်စု"))
            }
            if (pos || can("payment"))
                Tick("confirmed", t("I received the payment", "ငွေလက်ခံပြီးပါပြီ"))
            if (get("method", "cash") == "cash" && (pos || fields.yes("confirmed")))
                Field("tender", t("Cash received · blank for exact", "လက်ခံငွေ"), number = true)
            if (quote.isEmpty())
                Action(t("Review total", "စုစုပေါင်းစစ်ရန်"), true, online) {
                    task { quote = call("estimate", basket).jsonObject }
                }
            else {
                Line(t("Total", "စုစုပေါင်း"), quote.cash("total"))
                Line(t("Change", "ပြန်အမ်းရန်"), quote.cash("change"))
                Action(
                    if (pos) t("Complete sale", "ရောင်းမည်") else t("Create order", "အော်ဒါတင်မည်"),
                    true,
                    online && (!pos || fields.yes("confirmed")),
                ) {
                    task { submit("business", basket, "Receipt") }
                }
            }
        }
        Picker()
    }
    Action(t("Discard draft", "မူကြမ်းဖျက်ရန်")) {
        discard()
        go("Home")
    }
}

@Composable
fun Desk.Transaction(row: JsonObject) =
    Line(
        row.str("ref"),
        row.cash("total"),
        row.str("detail", row.str("source")) + " · " + row.str("state"),
    ) {
        go(if (can("receipt")) "Receipt" else "Order", obj("id" to row.str("id")))
    }

@Composable
fun Desk.Receipt() {
    if (data.isEmpty()) return
    val snap = data.child("snapshot")
    val context = LocalContext.current
    Panel {
        Heading(snap.str("seller"))
        Hint(data.str("ref") + " · " + data.str("created").take(10))
        snap.rows("items").forEach {
            Line(it.str("name"), it.cash("total"), it.str("label") + " × " + it.str("quantity"))
        }
        HorizontalDivider()
        Line(t("Delivery", "ပို့ခ"), snap.cash("fee"))
        Line(t("Discount", "လျှော့ငွေ"), snap.cash("discount"))
        Line(t("Total", "စုစုပေါင်း"), snap.cash("total"))
        Line(snap.str("method"), data.cash("collected"))
        if (data.str("tender").isNotEmpty()) {
            Line(t("Received", "လက်ခံငွေ"), data.cash("tender"))
            Line(t("Change", "အမ်းငွေ"), data.cash("change_due"))
        }
        if (data.long("refunded") > 0) Line(t("Refunded", "အမ်းပြီး"), data.cash("refunded"))
        Hint(data.str("state") + " · " + data.str("payment") + " " + snap.str("message"))
        Action(t("Share receipt", "ပြေစာမျှဝေရန်")) {
            context.share(
                listOf(
                        snap.str("seller"),
                        data.str("ref"),
                        snap.rows("items").joinToString("\n") {
                            it.str("name") +
                                " " +
                                it.str("label") +
                                " × " +
                                it.str("quantity") +
                                " · " +
                                it.cash("total")
                        },
                        t("Total ", "စုစုပေါင်း ") + snap.cash("total"),
                        data.str("payment"),
                        snap.str("message"),
                    )
                    .joinToString("\n")
            )
        }
        if (can("return") && data.str("state") == "completed")
            Action(title("Return")) { go("Return", obj("receipt" to data)) }
        Action(t("Next sale", "နောက်တစ်ခု"), true) { go("Sale") }
    }
}

fun android.content.Context.share(text: String) {
    startActivity(
        Intent.createChooser(
            Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text),
            null,
        )
    )
}

@Composable
fun Desk.Reverse() {
    val receipt = fields.child("receipt")
    val lines = receipt.child("snapshot").rows("items")
    if (lines.isEmpty()) return
    Panel {
        Options(
            "line",
            lines.mapIndexed { i, r -> i.toString() to (r.str("name") + " " + r.str("label")) },
            "0",
        )
        receipt.rows("returned").forEach {
            Line(t("Returned", "ပြန်အပ်ပြီး") + " × " + it.str("quantity"), it.cash("refund"))
        }
        Field("quantity", t("Units returned", "ပြန်အပ်အရေအတွက်"), number = true)
        Tick("restock", t("Undamaged · restock", "လက်ကျန်ပြန်ထည့်မည်"))
        Field("refund", t("Refund paid", "အမ်းပြီးငွေ"), number = true)
        Options(
            "method",
            ctx.rows("methods")
                .filterNot { it.str("id").startsWith("custom:") }
                .map { it.str("id") to it.str("name") },
            "cash",
        )
        Field("reason", t("Reason", "အကြောင်းပြချက်"))
        Tick("exchange", t("Exchange", "လဲလှယ်မည်"))
    }
    val item = fields.child("replace")
    if (fields.yes("exchange")) {
        Picker(true)
        Line(item.str("name"), item.cash("expected"), item.str("label"))
        Tick("paid", t("Replacement paid", "အသစ်အတွက်ငွေလက်ခံပြီး"))
    }
    Action(
        t("Confirm return", "ပြန်အပ်ရန်"),
        true,
        online &&
            get("reason").isNotBlank() &&
            (!fields.yes("exchange") || item.isNotEmpty() && fields.yes("paid")),
    ) {
        task {
            val replacement =
                if (fields.yes("exchange"))
                    obj(
                        "method" to get("method", "cash"),
                        "confirmed" to true,
                        "lines" to
                            JsonArray(listOf(item.only("variant expected").with("quantity" to 1))),
                    )
                else null
            submit(
                "business",
                obj(
                    "action" to "return",
                    "id" to receipt.str("id"),
                    "revision" to receipt.long("revision"),
                    "line" to num("line"),
                    "quantity" to num("quantity"),
                    "refund" to num("refund"),
                    "method" to get("method", "cash"),
                    "reason" to get("reason"),
                    "restock" to fields.yes("restock"),
                    "replacement" to replacement,
                ),
                "Receipt",
            )
        }
    }
}
