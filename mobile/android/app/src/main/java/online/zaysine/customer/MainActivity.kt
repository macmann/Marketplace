package online.zaysine.customer

import android.content.res.Configuration as DeviceConfig
import android.graphics.Bitmap
import android.net.Uri
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.*
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource as label
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import java.util.Locale

// The localized resources context is not an ActivityResultRegistryOwner.
internal val LocalEvidencePicker =
    staticCompositionLocalOf<((Uri?) -> Unit) -> Unit> { { callback -> callback(null) } }

class MainActivity : ComponentActivity() {
    private val model by viewModels<CustomerModel>()

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        setContent {
            val state by model.state.collectAsStateWithLifecycle()
            CompositionLocalProvider(LocalEvidencePicker provides ::chooseEvidence) {
                Storefront(state, model)
            }
        }
    }

    private var onEvidence: ((Uri?) -> Unit)? = null
    private val picker =
        registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
            val callback = onEvidence
            onEvidence = null
            callback?.invoke(uri)
        }

    private fun chooseEvidence(callback: (Uri?) -> Unit) {
        if (onEvidence != null) return
        onEvidence = callback
        try {
            picker.launch("image/*")
        } catch (e: android.content.ActivityNotFoundException) {
            onEvidence = null
            throw e
        }
    }

    override fun onStart() {
        val choosingEvidence = onEvidence != null
        super.onStart()
        if (!choosingEvidence) model.foreground()
    }
}

enum class Page(val title: Int) {
    Home(R.string.home),
    Info(R.string.info),
    Account(R.string.account),
    Settings(R.string.settings),
    Join(R.string.join),
    Recovery(R.string.recover),
    Verify(R.string.verify),
    Devices(R.string.sessions),
}

fun contrast(background: Color) = if (background.luminance() > 0.179f) Color.Black else Color.White

private fun color(hex: String) = Color(0xff000000L or hex.removePrefix("#").toLong(16))

fun palette(main: String, tint: String, dark: Boolean): ColorScheme {
    val primary = color(main)
    val secondary = color(tint)
    val bg = if (dark) Color(0xff17181b) else Color(0xfffffdfa)
    val base = if (dark) darkColorScheme() else lightColorScheme()
    val accent =
        if (dark && primary.luminance() < .32f) lerp(primary, Color.White, .72f)
        else if (!dark && primary.luminance() > .15f) lerp(primary, Color.Black, .68f) else primary
    val panel = if (dark) lerp(secondary, bg, .78f) else secondary
    return base.copy(
        primary = accent,
        onPrimary = contrast(accent),
        secondaryContainer = panel,
        onSecondaryContainer = contrast(panel),
        background = bg,
        surface = bg,
        surfaceContainerHigh = lerp(bg, accent, .09f),
        surfaceContainer = lerp(bg, accent, .045f),
    )
}

@Composable
fun Storefront(state: ScreenState, actions: CustomerModel) {
    val context = LocalContext.current
    val current = LocalConfiguration.current
    val localized =
        remember(current, state.language) {
            context.createConfigurationContext(
                DeviceConfig(current).apply { setLocale(Locale(state.language)) }
            )
        }
    val dark = isSystemInDarkTheme()
    val colors =
        palette(
            state.decoration?.primaryColor ?: BuildConfig.PRIMARY,
            state.decoration?.secondaryColor ?: BuildConfig.SECONDARY,
            dark,
        )
    CompositionLocalProvider(
        LocalContext provides localized,
        LocalConfiguration provides localized.resources.configuration,
    ) {
        MaterialTheme(colorScheme = colors) {
            Surface(modifier = Modifier.fillMaxSize()) { Content(state, actions) }
        }
    }
}

@Composable
private fun Content(state: ScreenState, actions: CustomerModel) {
    var page by rememberSaveable { mutableStateOf(Page.Home) }
    val config = (state.phase as? Phase.Ready)?.config
    val accounts = config?.capabilities?.customerAccounts == true
    val go: (Page) -> Unit = {
        if (!state.busy) {
            actions.dismiss()
            page = it
        }
    }
    val back = {
        go(
            when (page) {
                Page.Join,
                Page.Recovery,
                Page.Verify,
                Page.Devices -> Page.Account
                else -> Page.Home
            }
        )
    }
    BackHandler(page != Page.Home) { back() }
    LaunchedEffect(state.customer, state.phase, state.notice) {
        if (config != null) {
            if (
                (!accounts && page !in listOf(Page.Home, Page.Settings, Page.Info)) ||
                    (page == Page.Devices && state.customer == null)
            )
                page = if (accounts) Page.Account else Page.Home
            if (state.notice == "VERIFICATION_REQUIRED") page = Page.Verify
            if (state.customer != null && page in listOf(Page.Join, Page.Verify, Page.Recovery))
                page = Page.Account
        }
    }
    if (config == null) {
        Box(Modifier.fillMaxSize().safeDrawingPadding(), contentAlignment = Alignment.Center) {
            Column(
                Modifier.verticalScroll(rememberScrollState()).padding(32.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(18.dp),
            ) {
                Box(
                    Modifier.clip(CircleShape)
                        .background(MaterialTheme.colorScheme.primary)
                        .padding(5.dp)
                ) {
                    Mark(null, actions)
                }
                Text(label(R.string.app_name), style = MaterialTheme.typography.headlineSmall)
                when (val phase = state.phase) {
                    Phase.Loading -> {
                        CircularProgressIndicator()
                        Text(label(R.string.loading))
                    }
                    is Phase.Stopped -> {
                        Text(label(message(phase.code)))
                        Reference(phase.reference)
                        if (phase.code == "OFFLINE" || phase.code == "SERVICE_UNAVAILABLE")
                            PreviewEntry(state.language == "my")
                        if (phase.code != "APPLICATION_RETIRED")
                            Button(onClick = { actions.refresh() }) { Text(label(R.string.retry)) }
                    }
                    else -> Unit
                }
            }
        }
        return
    }
    val tabs = listOfNotNull(Page.Home, Page.Info, Page.Account.takeIf { accounts })
    Scaffold(
        bottomBar = {
            if (page in tabs)
                NavigationBar {
                    tabs.forEach { tab ->
                        val icon =
                            when (tab) {
                                Page.Home -> Icons.Default.Home
                                Page.Info -> Icons.Default.Info
                                else -> Icons.Default.Person
                            }
                        NavigationBarItem(
                            selected = tab == page,
                            onClick = { go(tab) },
                            icon = { Icon(icon, null) },
                            label = {
                                Text(label(if (tab == Page.Info) R.string.tab_info else tab.title))
                            },
                        )
                    }
                }
        }
    ) { insets ->
        Box(
            Modifier.padding(insets).imePadding().fillMaxSize(),
            contentAlignment = Alignment.TopCenter,
        ) {
            key(page, config.layout) {
                Column(
                    Modifier.widthIn(max = 620.dp)
                        .fillMaxWidth()
                        .then(
                            if (page == Page.Home) Modifier.fillMaxHeight()
                            else
                                Modifier.verticalScroll(rememberScrollState())
                                    .padding(horizontal = 22.dp)
                        )
                        .padding(vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    Row(
                        Modifier.padding(horizontal = if (page == Page.Home) 18.dp else 0.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        if (page != Page.Home)
                            IconButton(onClick = back) {
                                Icon(Icons.AutoMirrored.Filled.ArrowBack, label(R.string.back))
                            }
                        Text(
                            if (page == Page.Home) label(R.string.app_name) else label(page.title),
                            modifier = Modifier.weight(1f),
                            fontWeight = FontWeight.Bold,
                            fontSize = 19.sp,
                        )
                        if (page != Page.Settings)
                            IconButton({ go(Page.Settings) }) {
                                Icon(Icons.Default.Settings, label(R.string.settings))
                            }
                    }
                    if (state.busy) LinearProgressIndicator(Modifier.fillMaxWidth())
                    if (config.compatibility.updateRecommended) Text(label(R.string.recommended))
                    if (state.notice != null && state.notice != "VERIFICATION_REQUIRED") {
                        Text(label(message(state.notice)), color = MaterialTheme.colorScheme.error)
                        Reference(state.reference)
                    }
                    val store = config.store!!
                    when (page) {
                        Page.Home -> {
                            val design =
                                Templates.registry.getValue(config.layout.templateId + ".v1")
                            val p =
                                Presentation(
                                    design,
                                    store.name,
                                    state.language == "my",
                                    blocks = config.layout.composition ?: design.defaults,
                                )
                            if (state.live)
                                LiveShop(
                                    p,
                                    remember(store.id) { Api(Shop(storeId = store.id)) },
                                    { Hero(config, actions) },
                                    token = { actions.orderToken() },
                                ) {
                                    LegacyShop(p, config, actions, go)
                                }
                            else LegacyShop(p, config, actions, go)
                        }
                        Page.Info -> StoreDetails(store)
                        Page.Settings -> {
                            PreviewEntry(state.language == "my")
                            Text(label(R.string.language), fontWeight = FontWeight.Bold)
                            listOf("en" to "English", "my" to "မြန်မာ").forEach { (id, text) ->
                                Row(
                                    Modifier.fillMaxWidth()
                                        .clickable { actions.refresh(id) }
                                        .heightIn(min = 52.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    RadioButton(state.language == id, null)
                                    Text(text, Modifier.padding(start = 16.dp))
                                }
                            }
                            HorizontalDivider()
                            Text(label(R.string.version) + "  " + BuildConfig.VERSION_NAME)
                            OutlinedButton({ go(Page.Info) }) { Text(label(R.string.info)) }
                            if (accounts)
                                OutlinedButton({ go(Page.Account) }) {
                                    Text(label(R.string.account))
                                }
                        }
                        else -> if (accounts) AccountScreen(page, state, actions, go)
                    }
                    Spacer(Modifier.height(12.dp))
                }
            }
        }
    }
}

@Composable
private fun Mark(config: Config?, actions: CustomerModel) {
    val url = config?.branding?.logoUrl
    key(url) {
        val bitmap by
            produceState<Bitmap?>(null, url) { if (url != null) value = actions.logo(config!!) }
        val shape = Modifier.size(82.dp).clip(CircleShape)
        val image = bitmap
        if (image != null) Image(image.asImageBitmap(), null, shape.background(Color.White))
        else
            Image(
                painterResource(R.drawable.mark),
                null,
                shape.background(color(BuildConfig.PRIMARY)),
            )
    }
}

@Composable
private fun Hero(config: Config, actions: CustomerModel) {
    val brand = color(config.branding.primaryColor)
    val design = Templates.registry.getValue(config.layout.templateId + ".v1")
    val fashion = design.editorial
    Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(design.radius.dp)).background(brand)) {
        Canvas(Modifier.matchParentSize()) {
            val ink = contrast(brand).copy(alpha = 0.11f)
            repeat(6) { i ->
                if (fashion)
                    drawCircle(
                        ink,
                        size.width * (.14f + i * .075f),
                        androidx.compose.ui.geometry.Offset(size.width, size.height * .15f),
                        style = androidx.compose.ui.graphics.drawscope.Stroke(3.dp.toPx()),
                    )
                else
                    drawLine(
                        ink,
                        androidx.compose.ui.geometry.Offset(size.width * (.6f + i * .12f), 0f),
                        androidx.compose.ui.geometry.Offset(
                            size.width * (.3f + i * .12f),
                            size.height,
                        ),
                        7.dp.toPx(),
                    )
            }
        }
        Column(
            Modifier.padding(design.margin.dp),
            horizontalAlignment =
                if (design == Design.Luxe) Alignment.CenterHorizontally else Alignment.Start,
            verticalArrangement = Arrangement.spacedBy(design.gap.dp),
        ) {
            Mark(config, actions)
            Text(
                config.store!!.name,
                fontSize = 32.sp,
                lineHeight = 46.sp,
                fontWeight = FontWeight.Bold,
                color = contrast(brand),
                fontFamily = if (fashion) FontFamily.Serif else FontFamily.SansSerif,
            )
        }
    }
}

@Composable
private fun EmptyCollection() {
    val contrastColor = MaterialTheme.colorScheme.onSecondaryContainer
    Surface(
        color = MaterialTheme.colorScheme.secondaryContainer,
        shape = RoundedCornerShape(18.dp),
    ) {
        Column(
            Modifier.fillMaxWidth().padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Canvas(Modifier.size(46.dp, 38.dp)) {
                val ink = contrastColor
                val stroke = androidx.compose.ui.graphics.drawscope.Stroke(2.dp.toPx())
                drawRoundRect(
                    ink,
                    androidx.compose.ui.geometry.Offset(0f, 10.dp.toPx()),
                    androidx.compose.ui.geometry.Size(30.dp.toPx(), 26.dp.toPx()),
                    androidx.compose.ui.geometry.CornerRadius(4.dp.toPx()),
                    stroke,
                )
                drawArc(
                    ink,
                    180f,
                    180f,
                    false,
                    androidx.compose.ui.geometry.Offset(8.dp.toPx(), 1.dp.toPx()),
                    androidx.compose.ui.geometry.Size(14.dp.toPx(), 20.dp.toPx()),
                    style = stroke,
                )
                drawLine(
                    ink,
                    androidx.compose.ui.geometry.Offset(40.dp.toPx(), 0f),
                    androidx.compose.ui.geometry.Offset(40.dp.toPx(), 12.dp.toPx()),
                    2.dp.toPx(),
                )
                drawLine(
                    ink,
                    androidx.compose.ui.geometry.Offset(34.dp.toPx(), 6.dp.toPx()),
                    androidx.compose.ui.geometry.Offset(46.dp.toPx(), 6.dp.toPx()),
                    2.dp.toPx(),
                )
            }
            Text(
                label(R.string.coming),
                style = MaterialTheme.typography.titleLarge,
                lineHeight = 32.sp,
            )
            Text(label(R.string.empty), lineHeight = 26.sp)
        }
    }
}

@Composable
private fun LegacyShop(
    p: Presentation,
    config: Config,
    actions: CustomerModel,
    go: (Page) -> Unit,
) {
    val store = config.store!!
    Shopping(
        p,
        {},
        information = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (
                    config.layout.sections.firstOrNull {
                        it == "StoreInformation" || it == "EmptyState"
                    } != "StoreInformation"
                )
                    EmptyCollection()
                if (store.description.isNotBlank()) Text(store.description, lineHeight = 28.sp)
                OutlinedButton({ go(Page.Info) }, Modifier.fillMaxWidth()) {
                    Text(label(R.string.info))
                }
                if (config.layout.sections.getOrNull(1) == "StoreInformation") EmptyCollection()
            }
        },
        header = { Hero(config, actions) },
    )
}
