package online.zaysine.customer

import androidx.compose.ui.graphics.*
import org.junit.Assert.*
import org.junit.Test

class TemplateTest {
    @Test
    fun compositions() {
        assertEquals(BuildConfig.TEMPLATES.split(",").toSet(), Templates.registry.keys)
        for (d in Design.entries) {
            val layout = Layout(d.title.lowercase(), 1, composition = d.defaults)
            assertTrue(Templates.valid(layout, 2))
            assertFalse(Templates.valid(layout, 1))
            assertFalse(Templates.valid(layout.copy(templateVersion = 2), 2))
            val header = d.defaults.first()
            val info = d.defaults.last()
            val row = Block("shelf", Kind.Products)
            fun valid(vararg b: Block) = Templates.valid(layout.copy(composition = b.toList()), 2)
            assertTrue(valid(header, info))
            assertTrue(valid(header, row.copy(visible = false), info))
            assertFalse(valid(info, header))
            assertFalse(valid(header, row, row, info))
            assertFalse(valid(header, row.copy(variant = "future"), info))
            assertFalse(valid(header, row.copy(maxItems = 13), info))
            assertFalse(valid(header, row.copy(destination = "checkout"), info))
            assertFalse(valid(header, row.copy(heading = Words("<script>", "x")), info))
            assertFalse(valid(header, *Array(9) { row.copy(id = "row$it") }, info))
        }
        val current = decode("luxe-v2")
        assertTrue(Templates.valid(current.layout, current.schemaVersion))
        assertTrue(
            runCatching {
                    json.decodeFromString<ResponseBody<Config>>(
                        fixture("luxe-v2").replace("Products", "Other")
                    )
                }
                .isFailure
        )
    }

    @Test
    fun formattingAndSearch() {
        assertEquals("၁၂၅,၀၀၀ ကျပ်", mmk(125000, true))
        assertEquals("125,000 MMK", mmk(125000, false))
        assertEquals("9,223,372,036,854,775,807 MMK", mmk(Long.MAX_VALUE, false))
        assertTrue(LiveCatalogue.products().isEmpty())
    }

    @Test
    fun contrastCorrection() {
        for (dark in listOf(false, true)) for (hex in
            listOf("#ffffff", "#000000", "#757575", "#ff0000", "#ffe835")) {
            val palette = palette(hex, hex, dark)
            val a = palette.primary.luminance() + .05
            val b = palette.surface.luminance() + .05
            assertTrue(maxOf(a, b) / minOf(a, b) >= 4.5)
        }
    }
}
