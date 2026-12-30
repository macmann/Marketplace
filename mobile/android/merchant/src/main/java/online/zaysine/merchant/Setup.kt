package online.zaysine.merchant

import androidx.activity.compose.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.*
import kotlinx.coroutines.*
import kotlinx.serialization.json.*

@Composable
fun Desk.Setup() {
    val c = LocalContext.current
    if (page == "Settings") {
        val store = data.child("store")
        if (store.isEmpty()) return
        Panel {
            Heading(store.str("display_name"))
            Hint(store.str("hostname"))
            Field(
                "description",
                t("Store description", "ဆိုင်အကြောင်း"),
                store.str("description"),
                multi = true,
            )
            Options("locale", listOf("en" to "English", "my" to "မြန်မာ"), store.str("locale"))
            Action(t("Save settings", "သိမ်းရန်"), true, online) {
                task {
                    call(
                        "store",
                        obj(
                            "action" to "settings",
                            "locale" to get("locale", store.str("locale")),
                            "description" to get("description", store.str("description")),
                            "accent" to store.str("accent"),
                        ),
                    )
                    open("More")
                }
            }
        }
        if (can("access"))
            Panel {
                Heading(t("Team membership", "အဖွဲ့ဝင်"))
                Field("user", t("Account UUID", "အကောင့် UUID"))
                Options(
                    "role",
                    listOf("STAFF", "MANAGER", "FULFILMENT", "VIEWER").map { it to it },
                    "STAFF",
                )
                Options(
                    "status",
                    listOf("ACTIVE", "SUSPENDED", "REVOKED").map { it to it },
                    "ACTIVE",
                )
                Action(
                    t("Confirm membership", "အတည်ပြုမည်"),
                    true,
                    online && get("user").isNotBlank(),
                ) {
                    task {
                        call(
                            "store",
                            obj(
                                "action" to "member",
                                "member" to
                                    obj(
                                        "user" to get("user"),
                                        "role" to get("role", "STAFF"),
                                        "status" to get("status", "ACTIVE"),
                                    ),
                            ),
                        )
                        open("Staff")
                    }
                }
                data
                    .rows("members")
                    .filter { it.str("role") != "OWNER" }
                    .forEach { m ->
                        Line(m.str("role"), m.str("status"), m.str("user_id")) {
                            set(
                                "user" to m.str("user_id"),
                                "role" to m.str("role"),
                                "status" to m.str("status"),
                            )
                        }
                    }
            }
    } else if (page == "Payments") {
        val cfg = data.child("config")
        if (cfg.isEmpty()) return
        Panel {
            Heading(t("Payment methods", "ငွေပေးနည်း"))
            cfg.rows("payments").forEachIndexed { i, p ->
                Tick("pay" + i, p.str("name"), p.yes("enabled"))
                Field("instructions" + i, t("Instructions", "ညွှန်ကြားချက်"), p.str("instructions"))
            }
            Heading(t("Delivery methods", "ပို့ဆောင်ရေး"))
            cfg.rows("delivery").forEachIndexed { i, d ->
                Tick("delivery" + i, d.str("name"), d.yes("enabled"))
                if (!d.yes("pickup"))
                    Field("fee" + i, t("Delivery fee", "ပို့ခ"), d.str("fee"), true)
            }
            if (data.yes("owner"))
                Action(t("Save changes", "သိမ်းမည်"), true, online) {
                    val payments =
                        cfg.rows("payments").mapIndexed { i, p ->
                            p.with(
                                "enabled" to (fields["pay" + i] ?: p["enabled"]),
                                "instructions" to get("instructions" + i, p.str("instructions")),
                            )
                        }
                    val delivery =
                        cfg.rows("delivery").mapIndexed { i, d ->
                            d.with(
                                "enabled" to (fields["delivery" + i] ?: d["enabled"]),
                                "fee" to num("fee" + i, d.long("fee")),
                            )
                        }
                    task {
                        submit(
                            "orders",
                            obj(
                                "action" to "configure",
                                "revision" to data.long("revision"),
                                "config" to
                                    cfg.with(
                                        "payments" to JsonArray(payments),
                                        "delivery" to JsonArray(delivery),
                                    ),
                            ),
                            "More",
                        )
                    }
                }
        }
    } else {
        val link = data.child("link")
        Panel {
            Heading("Telegram")
            Hint(
                if (link.yes("active")) t("Connected", "ချိတ်ဆက်ပြီး")
                else t("Not connected", "မချိတ်ဆက်ရသေးပါ")
            )
            if (data.yes("telegram")) {
                val op =
                    when {
                        link.str("pending").isNotBlank() -> "confirm"
                        link.yes("active") -> "disconnect"
                        else -> "pair"
                    }
                Action(
                    when (op) {
                        "pair" -> t("Connect", "ချိတ်ဆက်မည်")
                        "confirm" -> t("Confirm pairing", "အတည်ပြုရန်")
                        else -> t("Disconnect", "ဖြုတ်မည်")
                    },
                    true,
                ) {
                    task {
                        val result = call("imports", obj("action" to op)).jsonObject
                        if (result.str("link").startsWith("https://t.me/"))
                            c.browse(result.str("link"))
                        load()
                    }
                }
            } else Hint(t("Pairing is unavailable", "ချိတ်ဆက်မှု ပိတ်ထားသည်"))
        }
        Panel {
            Heading(t("Order alerts", "အော်ဒါအသိပေးရန်"))
            val current = data.child("settings").child("alerts")
            val choices = listOf("new", "payment", "cancel")
            choices.forEach {
                Tick(
                    it,
                    it.replaceFirstChar { v -> v.uppercase() },
                    it in current.strings("events"),
                )
            }
            Options("lang", listOf("en" to "English", "my" to "မြန်မာ"), current.str("lang", "en"))
            Action(t("Save alerts", "သိမ်းမည်"), true, online) {
                task {
                    val events =
                        choices.filter {
                            fields[it]?.jsonPrimitive?.booleanOrNull
                                ?: (it in current.strings("events"))
                        }
                    call(
                        "orders",
                        OrdersAlertsRequest(
                                events = events,
                                lang = get("lang", current.str("lang", "en")),
                            )
                            .tree(),
                    )
                    load()
                }
            }
            data.child("settings").rows("deliveries").forEach {
                Line(it.str("event"), it.str("status"))
            }
        }
    }
}
