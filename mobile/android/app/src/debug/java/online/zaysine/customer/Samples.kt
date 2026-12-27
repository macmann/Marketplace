package online.zaysine.customer
data class Sample(val name: String, val campaign: Words, val cover: Int, val items: List<Item>) :
    CatalogueProvider {
    override fun products() = items
}

fun sample(d: Design): Sample {
    val items = mutableListOf<Item>()
    fun group(category: Words, description: Words, options: String, vararg rows: RowData) {
        val choices =
            options.split(",").map {
                Words(
                    it,
                    when (it) {
                        "Silver" -> "ငွေရောင်"
                        "Gold" -> "ရွှေရောင်"
                        "Rose" -> "နှင်းဆီ"
                        "Peach" -> "မက်မွန်"
                        "Plum" -> "ဇီးရောင်"
                        "Black" -> "အနက်"
                        "White" -> "အဖြူ"
                        "Mini" -> "အသေး"
                        "Classic" -> "ပုံမှန်"
                        "Wide" -> "အကျယ်"
                        else -> digits(it, true)
                    },
                )
            }
        for ((photo, name, price, spec) in rows) {
            val i = items.size
            items +=
                Item(
                    d.key,
                    photo.toString(),
                    name,
                    category,
                    description,
                    listOf(photo),
                    price,
                    if (i % 3 == 0) price * 12 / 10 else null,
                    Words(spec, digits(spec, true)),
                    choices,
                    if (i % 2 == 0) "new" else "all",
                    true,
                )
        }
    }
    return when (d) {
        Design.Boutique -> {
            group(
                Words("Dresses", "ဂါဝန်"),
                Words(
                    "Light drape with a soft waist and airy hem.",
                    "ပေါ့ပါးပြီး ဝတ်ဆင်ရ သက်တောင့်သက်သာရှိသည်။",
                ),
                "S,M,L",
                RowData(
                    R.drawable.shop3,
                    Words("Coast linen dress", "လီနင်ဂါဝန်"),
                    125000L,
                    "Linen",
                ),
                RowData(
                    R.drawable.shop4,
                    Words("Petal day dress", "ပန်းရောင်ဂါဝန်"),
                    89000L,
                    "Cotton",
                ),
                RowData(R.drawable.shop2, Words("City shirt dress", "ရှပ်ဂါဝန်"), 94000L, "Cotton"),
            )
            group(
                Words("Bags", "အိတ်"),
                Words(
                    "Carry daily essentials with a compact profile.",
                    "နေ့စဉ်သုံးပစ္စည်းများ ထည့်ရန် အရွယ်တော် အိတ်။",
                ),
                "Mini,Classic",
                RowData(
                    R.drawable.shop6,
                    Words("Poppy top handle", "လက်ကိုင်အိတ်"),
                    78000L,
                    "22 cm",
                ),
                RowData(
                    R.drawable.shop73,
                    Words("Sand weekender", "ခရီးဆောင်အိတ်"),
                    119000L,
                    "40 cm",
                ),
            )
            group(
                Words("Denim", "ဂျင်း"),
                Words(
                    "Relaxed legs with a structured waistband.",
                    "ခါးပတ်ပါ ပွပွချောင်ချောင် ဂျင်းဘောင်းဘီ။",
                ),
                "26,28,30",
                RowData(
                    R.drawable.shop11,
                    Words("Embroidered jeans", "ပန်းထိုးဂျင်း"),
                    82000L,
                    "Cotton",
                ),
                RowData(
                    R.drawable.shop12,
                    Words("Ink straight cut", "အပြာရင့်ဂျင်း"),
                    75000L,
                    "Cotton",
                ),
            )
            group(
                Words("Jewels", "လက်ဝတ်"),
                Words("A polished accent for evening looks.", "ညနေခင်းအတွက် လှပသော အဆင်တန်ဆာ။"),
                "Silver,Gold",
                RowData(R.drawable.shop14, Words("Forest drops", "နားဆွဲ"), 56000L, "18 mm"),
                RowData(R.drawable.shop13, Words("Pearl strand", "ပုလဲဆွဲကြိုး"), 92000L, "45 cm"),
            )
            group(
                Words("Tops", "အင်္ကျီ"),
                Words(
                    "Layer over a favourite everyday outfit.",
                    "နေ့စဉ်ဝတ်စုံနှင့် တွဲဖက်ဝတ်ဆင်နိုင်သည်။",
                ),
                "S,M,L",
                RowData(R.drawable.shop10, Words("Cloud tee", "တီရှပ်"), 32000L, "Cotton"),
                RowData(R.drawable.shop17, Words("Studio jacket", "အပေါ်ထပ်"), 155000L, "Wool"),
                RowData(R.drawable.shop1, Words("Ruby knit", "အနီရောင်အင်္ကျီ"), 54000L, "Knit"),
                RowData(
                    R.drawable.shop16,
                    Words("Midnight blouse", "အနက်ရောင်အင်္ကျီ"),
                    70000L,
                    "Silk",
                ),
            )
            group(
                Words("Style", "ဖက်ရှင်"),
                Words("Mix and match with seasonal pieces.", "ရာသီအလိုက် တွဲဖက်ဝတ်ဆင်ရန်။"),
                "Classic,Wide",
                RowData(R.drawable.shop80, Words("Daylight frames", "နေကာမျက်မှန်"), 55000L, "UV"),
                RowData(R.drawable.shop7, Words("Sky heels", "ဒေါက်ဖိနပ်"), 69000L, "38 EU"),
                RowData(
                    R.drawable.shop81,
                    Words("Weekend set", "အားလပ်ရက်ဝတ်စုံ"),
                    105000L,
                    "Cotton",
                ),
            )
            Sample("XYZ Fashion", Words("The linen edit", "လီနင် ဖက်ရှင်"), R.drawable.shop3, items)
        }
        Design.Catalog -> {
            group(
                Words("Audio", "အသံ"),
                Words(
                    "Wireless listening with simple onboard controls.",
                    "ကြိုးမဲ့စနစ်နှင့် လွယ်ကူစွာ ထိန်းချုပ်နိုင်သည်။",
                ),
                "Black,White",
                RowData(
                    R.drawable.shop19,
                    Words("Arc H7 Wireless", "Arc H7 နားကြပ်"),
                    125000L,
                    "Bluetooth 5.3 · 32 h",
                ),
                RowData(
                    R.drawable.shop20,
                    Words("Wave Studio", "Wave နားကြပ်"),
                    224000L,
                    "40 mm · USB-C",
                ),
                RowData(
                    R.drawable.shop21,
                    Words("Halo Air", "Halo နားကြပ်"),
                    180000L,
                    "ANC · 28 h",
                ),
                RowData(
                    R.drawable.shop23,
                    Words("Pulse Buds", "Pulse နားကြပ်"),
                    82000L,
                    "IPX4 · 6 h",
                ),
                RowData(
                    R.drawable.shop34,
                    Words("Box S2", "Box S2 စပီကာ"),
                    260000L,
                    "Stereo · 40 W",
                ),
            )
            group(
                Words("Phones", "ဖုန်း"),
                Words(
                    "Choose storage for photos and offline files.",
                    "ဓာတ်ပုံနှင့် ဖိုင်များအတွက် သိုလှောင်မှုပမာဏ ရွေးပါ။",
                ),
                "128 GB,256 GB",
                RowData(R.drawable.shop26, Words("Nova S6", "Nova S6 ဖုန်း"), 750000L, "6.1″ · 5G"),
                RowData(R.drawable.shop27, Words("Lite M2", "Lite M2 ဖုန်း"), 550000L, "6″ · 4G"),
                RowData(
                    R.drawable.shop30,
                    Words("Slate Tab", "Slate တက်ဘလက်"),
                    820000L,
                    "10″ · Wi-Fi",
                ),
            )
            group(
                Words("Watches", "နာရီ"),
                Words(
                    "Adjustable band and a clear digital face.",
                    "အရွယ်ချိန်ညှိနိုင်သော နာရီကြိုးပါသည်။",
                ),
                "40 mm,44 mm",
                RowData(
                    R.drawable.shop24,
                    Words("Orbit Mini", "Orbit နာရီ"),
                    112000L,
                    "OLED · GPS",
                ),
                RowData(
                    R.drawable.shop25,
                    Words("Orbit Plus", "Orbit Plus နာရီ"),
                    150000L,
                    "GPS · LTE",
                ),
            )
            group(
                Words("Desk", "ကွန်ပျူတာ"),
                Words("Designed for a compact workspace.", "အလုပ်စားပွဲအတွက် သင့်တော်သည်။"),
                "Standard,Pro",
                RowData(R.drawable.shop29, Words("Flow Mouse", "မောက်စ်"), 36000L, "2.4 GHz"),
                RowData(R.drawable.shop28, Words("Type K1", "ကီးဘုတ်"), 93000L, "Wireless"),
                RowData(R.drawable.shop31, Words("Book 14", "လက်ပ်တော့"), 1850000L, "16 GB · SSD"),
                RowData(
                    R.drawable.shop32,
                    Words("Link charger", "အားသွင်းကြိုး"),
                    25000L,
                    "USB-C · 20 W",
                ),
                RowData(R.drawable.shop83, Words("View monitor", "မော်နီတာ"), 448000L, "24″ · IPS"),
                RowData(
                    R.drawable.shop84,
                    Words("Studio bundle", "ကွန်ပျူတာပစ္စည်းအစုံ"),
                    202000L,
                    "USB · RGB",
                ),
            )
            Sample("ABC Electronics", Words("Studio sound", "အသံစနစ်"), R.drawable.shop19, items)
        }
        Design.Luxe -> {
            group(
                Words("Botanicals", "သဘာဝ"),
                Words(
                    "A light botanical blend with a delicate finish.",
                    "ပေါ့ပါးသော သဘာဝအဆီအနှစ်။",
                ),
                "30 ml,60 ml",
                RowData(R.drawable.shop38, Words("Neroli silk oil", "ပန်းဆီ"), 125000L, "30 ml"),
                RowData(R.drawable.shop87, Words("Dew essence", "အနှစ်ရည်"), 96000L, "30 ml"),
                RowData(R.drawable.shop48, Words("Leaf concentrate", "အရွက်အနှစ်"), 76000L, "30 ml"),
            )
            group(
                Words("Body", "ကိုယ်လိမ်း"),
                Words(
                    "A softly scented addition to a morning routine.",
                    "နံနက်ခင်းအတွက် သင်းပျံ့သော ရနံ့။",
                ),
                "50 ml,100 ml",
                RowData(
                    R.drawable.shop39,
                    Words("Cotton lotion", "ကိုယ်လိမ်းရည်"),
                    65000L,
                    "50 ml",
                ),
                RowData(R.drawable.shop49, Words("Cloud cream", "ခရင်မ်"), 88000L, "50 ml"),
                RowData(R.drawable.shop86, Words("Violet wash", "ဆေးရည်"), 55000L, "50 ml"),
            )
            group(
                Words("Colour", "မိတ်ကပ်"),
                Words("Build soft layers with a satin finish.", "ပါးပါးလေး ထပ်လိမ်းနိုင်သည်။"),
                "Rose,Peach,Plum",
                RowData(
                    R.drawable.shop46,
                    Words("Petal palette", "မိတ်ကပ်အစုံ"),
                    86000L,
                    "6 tones",
                ),
                RowData(R.drawable.shop44, Words("Velvet powder", "ပေါင်ဒါ"), 72000L, "10 g"),
                RowData(R.drawable.shop88, Words("Night lacquer", "လက်သည်းဆိုးဆေး"), 38000L, "8 ml"),
            )
            group(
                Words("Rituals", "လက်ဆောင်"),
                Words(
                    "A considered selection for a simple daily ritual.",
                    "နေ့စဉ်သုံးရန် စုစည်းထားသော လက်ဆောင်။",
                ),
                "Mini,Classic",
                RowData(
                    R.drawable.shop78,
                    Words("Lavender bars", "လာဗင်ဒါဆပ်ပြာ"),
                    32000L,
                    "3 pcs",
                ),
                RowData(
                    R.drawable.shop77,
                    Words("Herb selection", "သဘာဝပစ္စည်းအစုံ"),
                    98000L,
                    "5 pcs",
                ),
                RowData(
                    R.drawable.shop85,
                    Words("Little luxuries", "လက်ဆောင်အစုံ"),
                    119000L,
                    "2 pcs",
                ),
            )
            Sample(
                "Avela Maison",
                Words("A quiet ritual", "အလှအပ အချိန်"),
                R.drawable.shop38,
                items,
            )
        }
        Design.Market -> {
            group(
                Words("Fruit", "အသီး"),
                Words("Enjoy fresh or slice into breakfast bowls.", "လတ်လတ်ဆတ်ဆတ် စားသုံးရန်။"),
                "1,2,4",
                RowData(R.drawable.shop53, Words("Oranges", "လိမ္မော်သီး"), 6000L, "1 kg"),
                RowData(R.drawable.shop72, Words("Red apples", "ပန်းသီး"), 8000L, "1 kg"),
                RowData(R.drawable.shop55, Words("Bananas", "ငှက်ပျောသီး"), 3000L, "500 g"),
                RowData(R.drawable.shop56, Words("Strawberries", "စတော်ဘယ်ရီ"), 9000L, "250 g"),
                RowData(R.drawable.shop69, Words("Pineapple", "နာနတ်သီး"), 4000L, "1 pc"),
            )
            group(
                Words("Veg", "ဟင်းသီး"),
                Words("Wash before preparation.", "မချက်မီ ရေဆေးပါ။"),
                "1,2,4",
                RowData(R.drawable.shop58, Words("Carrots", "မုန်လာဥနီ"), 2000L, "500 g"),
                RowData(R.drawable.shop57, Words("Potatoes", "အာလူး"), 4000L, "1 kg"),
                RowData(R.drawable.shop68, Words("Garden salad", "အသုပ်"), 5000L, "250 g"),
            )
            group(
                Words("Dairy", "နို့ထွက်"),
                Words("Keep chilled after opening.", "ဖွင့်ပြီးလျှင် အအေးခန်းတွင်ထားပါ။"),
                "1,2,4",
                RowData(R.drawable.shop74, Words("Whole milk", "နွားနို့"), 5000L, "1 L"),
                RowData(R.drawable.shop60, Words("Farm eggs", "ကြက်ဥ"), 4000L, "6 pcs"),
            )
            group(
                Words("Bakery", "မုန့်"),
                Words("Store sealed in a cool dry place.", "အေးပြီး ခြောက်သွေ့သော နေရာတွင်ထားပါ။"),
                "1,2,4",
                RowData(R.drawable.shop61, Words("Country loaf", "ပေါင်မုန့်"), 6000L, "450 g"),
                RowData(R.drawable.shop62, Words("Choc cookies", "ကွတ်ကီး"), 7000L, "200 g"),
                RowData(R.drawable.shop64, Words("Dark chocolate", "ချောကလက်"), 8000L, "100 g"),
                RowData(R.drawable.shop67, Words("Tomato pizza", "ပီဇာ"), 12000L, "300 g"),
            )
            group(
                Words("Drinks", "သောက်စရာ"),
                Words("Serve hot or pour over ice.", "ပူပူ သို့မဟုတ် ရေခဲနှင့် သောက်ပါ။"),
                "1,2,4",
                RowData(R.drawable.shop65, Words("Lime tea", "သံပရာလက်ဖက်ရည်"), 3000L, "350 ml"),
                RowData(R.drawable.shop66, Words("Coffee beans", "ကော်ဖီစေ့"), 14000L, "250 g"),
                RowData(
                    R.drawable.shop70,
                    Words("Banana shake kit", "ငှက်ပျောဖျော်ရည်အစုံ"),
                    5000L,
                    "500 g",
                ),
                RowData(
                    R.drawable.shop54,
                    Words("Apple juice kit", "ပန်းသီးဖျော်ရည်အစုံ"),
                    4000L,
                    "300 g",
                ),
            )
            group(
                Words("Home", "အိမ်သုံး"),
                Words("For everyday use at home.", "အိမ်တွင် နေ့စဉ်အသုံးပြုရန်။"),
                "1,2,4",
                RowData(R.drawable.shop35, Words("Water bottle", "ရေဘူး"), 11000L, "500 ml"),
                RowData(R.drawable.shop79, Words("Care kit", "တစ်ကိုယ်ရေသုံးအစုံ"), 17000L, "3 pcs"),
            )
            Sample(
                "Mango Basket",
                Words("Fresh picks", "လတ်ဆတ်သော အသီးအနှံ"),
                R.drawable.shop52,
                items,
            )
        }
    }
}

private data class RowData(val photo: Int, val name: Words, val price: Long, val spec: String)
