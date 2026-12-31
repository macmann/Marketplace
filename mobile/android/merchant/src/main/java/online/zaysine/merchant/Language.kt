package online.zaysine.merchant

fun normalizedDigits(text: String) =
    text.map { it.digitToIntOrNull()?.digitToChar() ?: it }.joinToString("")

private val translation =
    mapOf(
        "all" to "အားလုံး",
        "published" to "တင်ပြီး",
        "unpublished" to "ပြန်ရုပ်ပြီး",
        "archived" to "သိမ်းထားပြီး",
        "draft" to "မူကြမ်း",
        "low" to "နည်းနေသည်",
        "publish" to "တင်မည်",
        "unpublish" to "ပြန်ရုပ်မည်",
        "available" to "ရနိုင်သည်",
        "sold" to "ကုန်ပြီ",
        "archive" to "သိမ်းထားမည်",
        "restore" to "ပြန်ယူမည်",
        "duplicate" to "မိတ္တူကူးမည်",
        "pending" to "စောင့်ဆိုင်းဆဲ",
        "submitted" to "တင်ပြပြီး",
        "confirmed" to "အတည်ပြုပြီး",
        "preparing" to "ပြင်ဆင်ဆဲ",
        "ready" to "အဆင်သင့်",
        "dispatched" to "ပို့လိုက်ပြီး",
        "completed" to "ပြီးစီးပြီ",
        "cancelled" to "ပယ်ဖျက်ပြီး",
        "refundPending" to "ငွေပြန်အမ်းရန်",
        "market" to "ဈေးကွက်",
        "app" to "အက်ပ်",
        "web" to "ဝဘ်ဆိုက်",
        "pos" to "ဆိုင်အရောင်း",
        "social" to "လူမှုကွန်ရက်",
        "paid" to "ငွေရပြီး",
        "unpaid" to "ငွေမရသေး",
        "refunded" to "ပြန်အမ်းပြီး",
        "delivered" to "ပို့ပြီး",
        "pickup" to "ဆိုင်တွင်ယူရန်",
        "delivery" to "ပို့ဆောင်ရန်",
        "OWNER" to "ဆိုင်ရှင်",
        "MANAGER" to "မန်နေဂျာ",
        "STAFF" to "ဝန်ထမ်း",
        "FULFILMENT" to "ပို့ဆောင်ရေး",
        "VIEWER" to "ကြည့်ရှုသူ",
        "cashier" to "ငွေကိုင်",
        "report" to "အစီရင်ခံစာ",
        "ACTIVE" to "အသုံးပြုဆဲ",
    )

fun Desk.labelFor(code: String): String =
    if (my) translation[code] ?: code else code.replaceFirstChar { it.uppercase() }
