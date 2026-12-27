package online.zaysine.customer

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties

@Composable
fun PreviewEntry(my: Boolean) {
    var open by rememberSaveable { mutableStateOf(false) }
    TextButton({ open = true }) { Text(if (my) "နမူနာဆိုင်များ" else "Sample stores") }
    if (open)
        Dialog(
            { open = false },
            DialogProperties(usePlatformDefaultWidth = false, dismissOnBackPress = false),
        ) {
            var choice by rememberSaveable { mutableStateOf<Design?>(null) }
            var language by rememberSaveable { mutableStateOf(my) }
            var dark by rememberSaveable { mutableStateOf(false) }
            val design = choice
            Surface(Modifier.fillMaxSize()) {
                if (design == null) {
                    BackHandler { open = false }
                    Column(
                        Modifier.safeDrawingPadding()
                            .verticalScroll(rememberScrollState())
                            .padding(26.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        Text(
                            if (language) "နမူနာဆိုင်များ" else "Sample stores",
                            style = MaterialTheme.typography.headlineMedium,
                        )
                        Design.entries.forEach { d ->
                            Button({ choice = d }, Modifier.fillMaxWidth()) {
                                Text(d.title + " · " + remember(d) { sample(d) }.name)
                            }
                        }
                        TextButton({ language = !language }) {
                            Text(if (language) "English" else "မြန်မာ")
                        }
                        TextButton({ dark = !dark }) {
                            Text(
                                if (language) if (dark) "အလင်း" else "အမှောင်"
                                else if (dark) "Light" else "Dark"
                            )
                        }
                        TextButton({ open = false }) { Text(if (language) "ပိတ်ရန်" else "Close") }
                    }
                } else PreviewShop(design, language, dark) { choice = null }
            }
        }
}

@Composable
fun PreviewShop(
    d: Design,
    my: Boolean,
    dark: Boolean,
    data: Sample = remember(d) { sample(d) },
    exit: () -> Unit,
) {
    val p = Presentation(d, data.name, my, data, data.campaign, data.cover)
    MaterialTheme(colorScheme = palette(d.primary, d.tint, dark)) {
        Surface(Modifier.fillMaxSize()) {
            Box(Modifier.safeDrawingPadding().imePadding()) {
                key(d) {
                    Shopping(
                        p,
                        exit,
                        {
                            Text(
                                p.t(
                                    "Sample catalogue · no purchases",
                                    "နမူနာပစ္စည်းများ · ဝယ်ယူ၍ မရပါ",
                                ),
                                Modifier.padding(vertical = 22.dp),
                            )
                        },
                    )
                }
            }
        }
    }
}
