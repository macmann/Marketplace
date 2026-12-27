package online.zaysine.customer

import java.io.File
import org.junit.Assert.*
import org.junit.Test

class SampleTest {
    @Test
    fun boundedDebugOnlyData() {
        val counts = listOf(16, 16, 12, 20)
        Design.entries.forEachIndexed { i, d ->
            val rows = sample(d).products()
            assertEquals(counts[i], rows.size)
            assertEquals(rows.size, rows.distinctBy { it.id }.size)
            assertTrue(
                rows.all {
                    it.sample &&
                        it.store == d.key &&
                        it.price > 0 &&
                        it.choices.size > 1 &&
                        it.photos.isNotEmpty()
                }
            )
            assertEquals(rows.sortedBy { it.price }, rows.select(null, "", true))
            assertEquals(rows.filter { it.original != null }, rows.select("offers"))
            assertEquals(
                rows.first(),
                rows.select(null, mmk(rows.first().price, true).substringBefore(' ')).first(),
            )
        }
        for (root in listOf(File("src/main"), File("src/release"))) {
            for (file in root.walkTopDown().filter { it.isFile }) {
                assertFalse(file.name.matches(Regex("shop[0-9]+[.]webp")))
                if (file.extension == "kt") assertFalse(file.readText().contains("Avela Maison"))
            }
        }
    }
}
