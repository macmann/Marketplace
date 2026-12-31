package online.zaysine.merchant

import java.util.UUID
import java.util.concurrent.TimeUnit
import kotlinx.serialization.*
import kotlinx.serialization.json.*
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import online.zaysine.secure.Vault

val codec = Json {
    ignoreUnknownKeys = true
    encodeDefaults = true
    explicitNulls = false
}

fun uuid() = UUID.randomUUID().toString()

fun obj(vararg pairs: Pair<String, Any?>) = buildJsonObject {
    for ((k, v) in pairs) when (v) {
        null -> Unit
        is JsonElement -> put(k, v)
        is String -> put(k, v)
        is Boolean -> put(k, v)
        is Number -> put(k, v)
        else -> error("Invalid field")
    }
}

val empty = obj()

fun JsonObject.str(k: String, default: String = "") =
    (get(k) as? JsonPrimitive)?.contentOrNull ?: default

fun JsonObject.long(k: String) = str(k).toLongOrNull() ?: 0L

fun JsonObject.yes(k: String) = str(k) == "true"

fun JsonObject.child(k: String) = get(k) as? JsonObject ?: empty

fun JsonObject.rows(k: String) = (get(k) as? JsonArray)?.filterIsInstance<JsonObject>().orEmpty()

fun JsonObject.strings(k: String) =
    (get(k) as? JsonArray)?.map { it.jsonPrimitive.content }.orEmpty()

fun JsonObject.with(vararg pairs: Pair<String, Any?>) = JsonObject(this + obj(*pairs))

fun JsonObject.only(keys: String) = JsonObject(filterKeys { it in keys.split(" ") })

fun List<String>.array() = JsonArray(map { JsonPrimitive(it) })

inline fun <reified T> T.tree() = codec.encodeToJsonElement(this).jsonObject

class Rejected(val code: String, val status: Int = 400) : Exception(code)

class Transport(private val vault: Vault, private val origin: String = BuildConfig.ORIGIN) {
    private val http =
        OkHttpClient.Builder()
            // adb reverse terminates on IPv4. Keep the registered Host unchanged.
            .dns(
                object : Dns {
                    override fun lookup(hostname: String): List<java.net.InetAddress> =
                        if (BuildConfig.DEBUG && hostname == "localhost")
                            listOf(java.net.InetAddress.getByAddress(byteArrayOf(127, 0, 0, 1)))
                        else Dns.SYSTEM.lookup(hostname)
                }
            )
            .followRedirects(false)
            .followSslRedirects(false)
            .retryOnConnectionFailure(false)
            .callTimeout(90, TimeUnit.SECONDS)
            .build()
    private var tokens: MobileTokens? = null
    var actor = ""
        private set

    private fun request(
        path: String,
        body: JsonObject? = null,
        headers: Map<String, String> = emptyMap(),
        binary: ByteArray? = null,
        mime: String = "application/json",
        auth: Boolean = true,
        retry: Boolean = true,
    ): JsonElement {
        val b =
            Request.Builder()
                .url(origin + "/api/v1/" + path)
                .header("X-Application-Id", BuildConfig.APP_UUID)
                .header("X-Native-Build", BuildConfig.VERSION_CODE.toString())
        if (BuildConfig.DEBUG && b.build().url.host == "localhost") b.header("Connection", "close")
        if (auth)
            b.header(
                "Authorization",
                "Bearer " + (tokens?.accessToken ?: throw Rejected("AUTHENTICATION_REQUIRED", 401)),
            )
        headers.forEach { (k, v) -> b.header(k, v) }
        if (binary != null) b.post(binary.toRequestBody(mime.toMediaType()))
        else if (body != null)
            b.post(
                body.toString().encodeToByteArray().toRequestBody("application/json".toMediaType())
            )
        http.newCall(b.build()).execute().use { r ->
            val result = codec.parseToJsonElement(requireNotNull(r.body).string()).jsonObject
            if (r.isSuccessful) return result.getValue("data")
            val code = result.child("error").str("code")
            if (auth && retry && code == "SESSION_EXPIRED") {
                rotate()
                return request(path, body, headers, binary, mime, true, false)
            }
            throw Rejected(code, r.code)
        }
    }

    private fun install(data: JsonElement) {
        val pair = codec.decodeFromJsonElement<MobileTokens>(data)
        vault.save(pair.refreshToken)
        tokens = pair
    }

    private fun rotate() {
        val refresh = vault.read() ?: throw Rejected("AUTHENTICATION_REQUIRED", 401)
        try {
            install(request("auth/refresh", MobileRefresh(refresh).tree(), auth = false))
        } catch (e: Exception) {
            // An interrupted response may have already spent the rotating credential.
            forget()
            throw Rejected("SIGN_IN_AGAIN", 401)
        }
    }

    @Synchronized
    fun enter(email: String? = null, password: String = ""): List<MobileStoresItem> {
        if (email == null) {
            if (tokens == null) rotate()
        } else
            install(request("auth/login", MobileLogin(email.trim(), password).tree(), auth = false))
        val me = codec.decodeFromJsonElement<MobileAccount>(request("auth/me"))
        require(me.audience == "MERCHANT" && me.applicationId == BuildConfig.APP_UUID)
        actor = me.id
        return codec.decodeFromJsonElement<MobileStores>(request("merchant/stores"))
    }

    @Synchronized
    fun logout(all: Boolean) {
        try {
            request(if (all) "auth/logout-all" else "auth/logout", empty)
        } finally {
            forget()
        }
    }

    @Synchronized
    fun forget() {
        tokens = null
        actor = ""
        vault.clear()
    }

    @Synchronized
    fun command(
        account: String,
        store: String,
        service: String,
        input: JsonObject,
        key: String = uuid(),
        file: ByteArray? = null,
        mime: String = "application/json",
        square: Boolean = false,
    ): JsonElement {
        require(account.isNotEmpty() && account == actor)
        val result =
            request(
                "merchant/command",
                input,
                mapOf(
                    "X-Merchant-Account" to account,
                    "X-Merchant-Store" to store,
                    "X-Merchant-Service" to service,
                    "Idempotency-Key" to key,
                    "X-Square" to if (square) "1" else "0",
                ),
                file,
                mime,
            )
        when (service + "." + input.str("action")) {
            "business.context" ->
                require(codec.decodeFromJsonElement<BusinessContextResult>(result).store == store)
            "business.search" -> codec.decodeFromJsonElement<BusinessSearchResult>(result)
            "business.sale" -> codec.decodeFromJsonElement<BusinessSaleResult>(result)
            "business.order" -> codec.decodeFromJsonElement<BusinessOrderResult>(result)
            "orders.inbox" -> codec.decodeFromJsonElement<OrdersInboxResult>(result)
            "orders.inspect" -> codec.decodeFromJsonElement<OrdersInspectResult>(result)
            "business.report" -> codec.decodeFromJsonElement<BusinessReportResult>(result)
            "products.list" -> codec.decodeFromJsonElement<ProductsListResult>(result)
            "imports.history" -> codec.decodeFromJsonElement<ImportsHistoryResult>(result)
        }
        return result
    }
}
