package online.zaysine.customer

import android.content.Intent
import android.net.Uri
import android.util.Patterns
import android.widget.Toast
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource as label
import androidx.compose.ui.text.input.*
import androidx.core.net.toUri
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

fun message(code: String): Int =
    when (code) {
        "OFFLINE" -> R.string.offline
        "SLOW" -> R.string.slow
        "STORE_UNAVAILABLE" -> R.string.unavailable
        "API_DISABLED",
        "APPLICATION_UNAVAILABLE" -> R.string.app_unavailable
        "APPLICATION_RETIRED" -> R.string.retired
        "UPDATE_REQUIRED" -> R.string.mandatory
        "MAINTENANCE" -> R.string.maintenance
        "INVALID_RESPONSE",
        "CONFIGURATION_UNAVAILABLE" -> R.string.config
        "SESSION_EXPIRED",
        "SESSION_REVOKED",
        "AUTHENTICATION_REQUIRED",
        "GUEST" -> R.string.expired
        "ACCOUNT_UNAVAILABLE" -> R.string.denied
        "INVALID_CREDENTIALS" -> R.string.credentials
        "VALIDATION_ERROR",
        "INVALID_REQUEST" -> R.string.invalid
        "RATE_LIMITED" -> R.string.limit
        "REGISTRATION_UNAVAILABLE" -> R.string.registration
        "VERIFICATION_REQUIRED" -> R.string.verify
        "REMOTE" -> R.string.remote
        "STORAGE" -> R.string.storage
        else -> R.string.temporary
    }

@Composable
fun Reference(value: String) {
    if (validId(value))
        Text(label(R.string.support) + " · " + value, style = MaterialTheme.typography.bodySmall)
}

@Composable
private fun External(text: String, uri: Uri, action: String = Intent.ACTION_VIEW) {
    val context = LocalContext.current
    OutlinedButton(
        onClick = {
            val intent = Intent(action, uri)
            if (action == Intent.ACTION_VIEW) intent.addCategory(Intent.CATEGORY_BROWSABLE)
            runCatching { context.startActivity(intent) }
                .onFailure {
                    Toast.makeText(context, R.string.no_handler, Toast.LENGTH_SHORT).show()
                }
        }
    ) {
        Text(text)
    }
}

@Composable
fun StoreDetails(store: Store) {
    Text(store.name, style = MaterialTheme.typography.headlineSmall)
    if (store.category.isNotBlank()) Text(store.category)
    if (store.description.isNotBlank()) Text(store.description)
    val address =
        listOf(store.address, store.township, store.region)
            .filter { it.isNotBlank() }
            .joinToString(", ")
    if (address.isNotBlank()) {
        Text(label(R.string.location), style = MaterialTheme.typography.titleMedium)
        Text(address)
    }
    if (store.phone.isNotBlank() || store.email.isNotBlank()) {
        Text(label(R.string.contact), style = MaterialTheme.typography.titleMedium)
        if (store.phone.matches(Regex("[+0-9 ()-]{4,30}")))
            External(store.phone, Uri.fromParts("tel", store.phone, null), Intent.ACTION_DIAL)
        else if (store.phone.isNotBlank()) Text(store.phone)
        if (Patterns.EMAIL_ADDRESS.matcher(store.email).matches())
            External(store.email, Uri.fromParts("mailto", store.email, null), Intent.ACTION_SENDTO)
        else if (store.email.isNotBlank()) Text(store.email)
    }
}

@Composable
fun AccountScreen(page: Page, state: ScreenState, actions: CustomerModel, go: (Page) -> Unit) {
    val account = state.customer
    var pending by remember { mutableStateOf<Pair<Int, String?>?>(null) }
    val full = Modifier.fillMaxWidth()
    when {
        page == Page.Recovery || page == Page.Verify -> {
            Text(label(R.string.web_help))
            val path = if (page == Page.Recovery) "/recover" else "/verify"
            External(label(R.string.browser), (BuildConfig.ORIGIN + path).toUri())
            Button({ go(Page.Account) }, full) { Text(label(R.string.check_account)) }
        }
        account == null -> Credentials(page == Page.Join, actions, state.busy, go)
        page == Page.Devices -> {
            LaunchedEffect(account.id) { actions.list() }
            state.devices.forEach { session ->
                HorizontalDivider()
                Text(
                    label(if (session.current) R.string.current else R.string.other),
                    style = MaterialTheme.typography.titleMedium,
                )
                val locale = androidx.compose.ui.platform.LocalConfiguration.current.locales[0]
                Text(
                    runCatching {
                            DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM)
                                .withLocale(locale)
                                .withZone(ZoneId.systemDefault())
                                .format(Instant.parse(session.issuedAt))
                        }
                        .getOrDefault("")
                )
                OutlinedButton(
                    {
                        pending =
                            if (session.current) R.string.logout to null
                            else R.string.revoke to session.id
                    },
                    full,
                    enabled = !state.busy,
                ) {
                    Text(label(if (session.current) R.string.logout else R.string.revoke))
                }
            }
            TextButton({ actions.list() }, enabled = !state.busy) { Text(label(R.string.refresh)) }
        }
        else -> {
            Text(account.name, style = MaterialTheme.typography.headlineMedium)
            Text(label(R.string.verified))
            Button({ go(Page.Devices) }, full) { Text(label(R.string.sessions)) }
            OutlinedButton({ go(Page.Settings) }, full) { Text(label(R.string.language)) }
            OutlinedButton({ go(Page.Recovery) }, full) { Text(label(R.string.recover)) }
            listOf(R.string.logout, R.string.logout_all).forEach { title ->
                OutlinedButton({ pending = title to null }, full, enabled = !state.busy) {
                    Text(label(title))
                }
            }
        }
    }
    pending?.let { (title, id) ->
        AlertDialog(
            onDismissRequest = { pending = null },
            title = { Text(label(title)) },
            confirmButton = {
                Button({
                    pending = null
                    if (id == null) actions.logout(title == R.string.logout_all)
                    else actions.revoke(id)
                }) {
                    Text(label(R.string.confirm))
                }
            },
            dismissButton = { OutlinedButton({ pending = null }) { Text(label(R.string.cancel)) } },
        )
    }
}

@Composable
private fun Credentials(join: Boolean, actions: CustomerModel, busy: Boolean, go: (Page) -> Unit) {
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf("") }
    var visible by remember { mutableStateOf(false) }
    var invalid by remember { mutableStateOf(false) }
    val full = Modifier.fillMaxWidth()
    if (join)
        OutlinedTextField(
            name,
            { name = it.take(80) },
            full,
            label = { Text(label(R.string.name)) },
            singleLine = true,
        )
    else Text(label(R.string.welcome), style = MaterialTheme.typography.headlineMedium)
    OutlinedTextField(
        email,
        { email = it.take(254) },
        full,
        label = { Text(label(R.string.email)) },
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
    )
    val transform = if (visible) VisualTransformation.None else PasswordVisualTransformation()
    OutlinedTextField(
        password,
        { password = it },
        full,
        singleLine = true,
        label = { Text(label(R.string.password)) },
        visualTransformation = transform,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
        trailingIcon = {
            TextButton({ visible = !visible }) {
                Text(label(if (visible) R.string.hide else R.string.show))
            }
        },
    )
    if (join) {
        Text(label(R.string.requirements))
        OutlinedTextField(
            confirm,
            { confirm = it },
            full,
            singleLine = true,
            label = { Text(label(R.string.confirm_password)) },
            visualTransformation = transform,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
        )
    }
    if (invalid) Text(label(R.string.invalid), color = MaterialTheme.colorScheme.error)
    Button(
        {
            invalid =
                !Patterns.EMAIL_ADDRESS.matcher(email.trim()).matches() ||
                    password.isEmpty() ||
                    password.toByteArray().size > 72 ||
                    (join &&
                        (name.trim().length < 2 || password.length < 12 || confirm != password))
            if (!invalid) {
                if (join) actions.register(Register(name.trim(), email.trim(), password))
                else actions.login(email.trim(), password)
                password = ""
                confirm = ""
                visible = false
            }
        },
        full,
        enabled = !busy,
    ) {
        Text(label(if (join) R.string.join else R.string.login))
    }
    OutlinedButton({ go(if (join) Page.Account else Page.Join) }, full) {
        Text(label(if (join) R.string.login else R.string.join))
    }
    if (!join) TextButton({ go(Page.Recovery) }) { Text(label(R.string.forgot)) }
}
