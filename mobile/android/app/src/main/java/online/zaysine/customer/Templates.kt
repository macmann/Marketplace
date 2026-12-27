package online.zaysine.customer

import java.text.NumberFormat
import java.util.Locale
import kotlinx.serialization.Serializable

@Serializable
data class Words(val en: String, val my: String) {
    fun show(burmese: Boolean) = if (burmese) my else en

    fun valid() =
        listOf(en to 64, my to 96).all { (s, n) ->
            s.isNotBlank() && s.length <= n && s.none { it < ' ' || it == '<' || it == '>' }
        }
}

@Serializable
enum class Kind(val target: String? = null) {
    Header,
    Search("search"),
    Feature("browse"),
    Categories("browse"),
    Products("browse"),
    Information("info"),
}

@Serializable
data class Block(
    val id: String,
    val type: Kind,
    val visible: Boolean = true,
    val heading: Words? = null,
    val source: String? = null,
    val variant: String? = null,
    val maxItems: Int? = null,
    val destination: String? = null,
)

enum class Design(
    val title: String,
    val description: String,
    val primary: String,
    val tint: String,
    val margin: Int,
    val gap: Int,
    val radius: Int,
    val ratio: Float,
    val columns: Int,
    val headline: Int,
    val categoryColumns: Int,
    val featureRatio: Float,
) {
    Boutique(
        "Boutique",
        "Editorial portrait rail",
        "#953c60",
        "#fbeaf1",
        18,
        14,
        4,
        .78f,
        2,
        26,
        0,
        1.28f,
    ),
    Catalog("Catalog", "Technical comparison", "#16558a", "#e3f2ff", 16, 12, 12, 1f, 2, 21, 4, 2f),
    Luxe("Luxe", "Curated beauty", "#784945", "#f3e5db", 24, 20, 0, .86f, 2, 29, 0, .96f),
    Market("Market", "Everyday offers", "#126340", "#d9f4d8", 12, 8, 16, 1f, 3, 20, 3, 2.4f);

    val key = title.lowercase() + ".v1"
    val editorial
        get() = categoryColumns == 0

    val variants
        get() = if (this == Catalog) setOf("grid", "rail", "list") else setOf("grid", "rail")

    val schemas
        get() = if (key in layouts) setOf(1, 2) else setOf(2)

    val defaults
        get() = buildList {
            add(Block("brand", Kind.Header))
            if (this@Design != Luxe) add(Block("find", Kind.Search))
            add(Block("cover", Kind.Feature))
            add(Block("departments", Kind.Categories))
            add(
                Block(
                    "selection",
                    Kind.Products,
                    source = if (editorial) "new" else "offers",
                    maxItems = 6,
                )
            )
            add(
                Block(
                    "all",
                    Kind.Products,
                    variant = if (this@Design == Catalog) "list" else "rail",
                )
            )
            add(Block("about", Kind.Information))
        }
}

object Templates {
    val registry = Design.entries.associateBy { it.key }

    fun valid(layout: Layout, schema: Int): Boolean {
        val key = layout.templateId + ".v" + layout.templateVersion
        val design = registry[key] ?: return false
        if (schema !in design.schemas) return false
        if (schema == 1) return layout.composition == null && layout.sections == layouts[key]
        val c = layout.composition ?: return false
        if (
            layout.sections.isNotEmpty() ||
                c.size !in 2..10 ||
                c.first().type != Kind.Header ||
                c.last().type != Kind.Information ||
                c.distinctBy { it.id }.size != c.size
        )
            return false
        return c.all { b ->
            val products = b.type == Kind.Products
            b.id.matches(Regex("[a-z][a-z0-9-]{0,31}")) &&
                (products || c.count { it.type == b.type } == 1) &&
                (b.visible || b.type !in listOf(Kind.Header, Kind.Information)) &&
                (b.destination == null || b.destination == b.type.target) &&
                (b.maxItems == null || products && b.maxItems in 1..12) &&
                (b.variant == null || products && b.variant in design.variants) &&
                (b.heading == null && b.source == null ||
                    (products || b.type == Kind.Feature) &&
                        b.heading?.valid() != false &&
                        b.source in listOf(null, "new", "offers", "all"))
        }
    }
}

data class Item(
    val store: String,
    val id: String,
    val title: Words,
    val category: Words,
    val description: Words,
    val photos: List<Int>,
    val price: Long,
    val original: Long?,
    val spec: Words,
    val choices: List<Words>,
    val collection: String,
    val sample: Boolean,
)

fun interface CatalogueProvider {
    fun products(): List<Item>
}

object LiveCatalogue : CatalogueProvider {
    override fun products() = emptyList<Item>()
}

fun mmk(value: Long, my: Boolean) =
    digits(NumberFormat.getIntegerInstance(Locale.US).format(value), my) +
        if (my) " ကျပ်" else " MMK"

fun digits(value: String, my: Boolean) =
    value
        .map { c ->
            when {
                my && c in '0'..'9' -> '၀' + (c - '0')
                !my && c in '၀'..'၉' -> '0' + (c - '၀')
                else -> c
            }
        }
        .joinToString("")

fun List<Item>.select(source: String?, query: String = "", ascending: Boolean = false): List<Item> {
    val needle = digits(query.trim(), false).replace(",", "")
    val result = filter { p ->
        (when (source) {
            "offers" -> p.original != null
            "new" -> p.collection == "new"
            null,
            "all" -> true
            else -> p.category.en == source
        }) &&
            digits(
                    "${p.title.en} ${p.title.my} ${p.category.en} ${p.category.my} ${p.price} ${p.spec.en} ${p.spec.my}",
                    false,
                )
                .contains(needle, true)
    }
    return if (ascending) result.sortedBy { it.price } else result
}
