package online.zaysine.customer

import java.io.IOException
import java.net.InetAddress
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.serialization.encodeToString
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody

private val client =
    OkHttpClient.Builder()
        // adb reverse and the disposable fixture server listen on IPv4 loopback.
        // Keep the original URL, Host and origin checks on localhost.
        .dns(
            object : Dns {
                override fun lookup(hostname: String): List<InetAddress> =
                    if (BuildConfig.DEBUG && hostname == "localhost")
                        listOf(InetAddress.getByAddress(byteArrayOf(127, 0, 0, 1)))
                    else Dns.SYSTEM.lookup(hostname)
            }
        )
        .followRedirects(false)
        .followSslRedirects(false)
        .retryOnConnectionFailure(false)
        .connectTimeout(6, TimeUnit.SECONDS)
        .readTimeout(10, TimeUnit.SECONDS)
        .callTimeout(15, TimeUnit.SECONDS)
        .build()

private class Reply(val status: Int, val tag: String?, val bytes: ByteArray)

class Api(val shop: Shop) {
    // A cached socket can close while the customer reviews an item or fills a form.
    // Only public reads and commands bound to an immutable receipt key may replay.
    private suspend fun retryStaleSocket(request: suspend () -> Reply): Reply =
        try {
            request()
        } catch (e: IOException) {
            if (e is java.io.InterruptedIOException || e is javax.net.ssl.SSLException) throw e
            delay(200)
            request()
        }

    suspend fun catalogue(query: String): ProductPage? {
        val r = retryStaleSocket { send("catalogue?$query") }
        if (r.status == 404) return null
        return decode<ProductPage>(r).also {
            require(it.store == shop.storeId && it.products.size <= 20)
        }
    }

    suspend fun picture(id: String, size: String): ByteArray {
        require(validId(id))
        val r = send("catalogue?media=$id&size=$size", image = true)
        require(r.status == 200)
        return r.bytes
    }

    suspend fun orders(
        body: String,
        guest: String,
        key: String,
        bearer: String?,
    ): org.json.JSONObject {
        val r = retryStaleSocket { send("orders", "POST", body, bearer, guest = guest, key = key) }
        val json = org.json.JSONObject(r.bytes.decodeToString())
        if (r.status != 200) throw ApiFailure(json.getJSONObject("error").getString("code"))
        return json.getJSONObject("data")
    }

    private suspend fun send(
        path: String,
        method: String = "GET",
        body: String? = null,
        bearer: String? = null,
        tag: String? = null,
        image: Boolean = false,
        guest: String? = null,
        key: String? = null,
    ): Reply {
        val request =
            Request.Builder()
                .url(shop.origin + "/api/v1/" + path)
                .header("X-Application-Id", shop.uuid)
                .header("X-Native-Build", shop.build.toString())
        // adb reverse can keep dead loopback sockets past the development server timeout.
        if (BuildConfig.DEBUG && request.build().url.host == "localhost")
            request.header("Connection", "close")
        if (guest != null)
            request.header("X-Cart-Token", guest).header("Idempotency-Key", requireNotNull(key))
        if (bearer != null) request.header("Authorization", "Bearer $bearer")
        if (tag != null) request.header("If-None-Match", tag)
        val payload =
            if (method == "POST") (body ?: "").toRequestBody("application/json".toMediaType())
            else null
        val call = client.newCall(request.method(method, payload).build())
        return suspendCancellableCoroutine { continuation ->
            continuation.invokeOnCancellation { call.cancel() }
            call.enqueue(
                object : Callback {
                    override fun onFailure(call: Call, e: IOException) {
                        continuation.resumeWithException(e)
                    }

                    override fun onResponse(call: Call, response: Response) {
                        try {
                            val result =
                                response.use {
                                    val source = it.body!!.source()
                                    val limit =
                                        if (image) 2_000_000L
                                        else if (guest != null) 2100000L else 512_000L
                                    if (source.request(limit + 1))
                                        throw ApiFailure("INVALID_RESPONSE")
                                    if (image && it.header("Content-Type") != "image/webp")
                                        throw ApiFailure("INVALID_RESPONSE")
                                    Reply(it.code, it.header("ETag"), source.readByteArray())
                                }
                            continuation.resume(result)
                        } catch (e: Exception) {
                            continuation.resumeWithException(e)
                        }
                    }
                }
            )
        }
    }

    private inline fun <reified T> decode(r: Reply): T {
        try {
            val text = r.bytes.decodeToString(throwOnInvalidSequence = true)
            if (r.status != 200) {
                val failure = json.decodeFromString<Failure>(text)
                require(failure.meta.apiVersion == "v1" && validId(failure.meta.requestId))
                throw ApiFailure(failure.error.code, failure.meta.requestId)
            }
            val envelope = json.decodeFromString<ResponseBody<T>>(text)
            require(envelope.meta.apiVersion == "v1" && validId(envelope.meta.requestId))
            return envelope.data
        } catch (e: ApiFailure) {
            throw e
        } catch (_: Exception) {
            throw ApiFailure("INVALID_RESPONSE")
        }
    }

    suspend fun configuration(
        locale: String?,
        bootstrap: Boolean,
        tag: String?,
    ): Pair<Config?, String?> {
        require(locale == null || locale in listOf("my", "en"))
        val action = if (bootstrap) "bootstrap" else "configuration"
        val path =
            "apps/${shop.uuid}/$action?platform=ANDROID&build=${shop.build}&engine=${BuildConfig.ENGINE}" +
                "&schemas=${BuildConfig.SCHEMAS}&templates=${BuildConfig.TEMPLATES}" +
                (locale?.let { "&locale=$it" } ?: "")
        // The socket from bootstrap can be stale by the next foreground or locale change.
        // Retry only this public, idempotent read. Never replay a credential request.
        val r =
            try {
                send(path, tag = tag)
            } catch (e: IOException) {
                if (e is java.io.InterruptedIOException || e is javax.net.ssl.SSLException) throw e
                delay(200)
                send(path, tag = tag)
            }
        return (if (r.status == 304) null else decode<Config>(r)) to r.tag
    }

    suspend fun publicStore(id: String): Store {
        require(validId(id))
        return decode<Store>(send("stores/$id")).also {
            require(it.id == id && it.domain == shop.domain && it.branding != null)
        }
    }

    suspend fun logo(config: Config): ByteArray {
        val path = "stores/${config.store!!.id}/logo/${config.branding.brandingRevision}"
        require(config.branding.logoUrl == shop.origin + "/api/v1/" + path)
        val r = send(path, image = true)
        require(r.status == 200)
        return r.bytes
    }

    suspend fun register(input: Register) =
        decode<Registered>(send("auth/register", "POST", json.encodeToString(input)))

    suspend fun login(input: Login) =
        decode<Tokens>(send("auth/login", "POST", json.encodeToString(input)))

    suspend fun rotate(token: String) =
        decode<Tokens>(send("auth/refresh", "POST", json.encodeToString(Refresh(token))))

    suspend fun me(token: String) = decode<Account>(send("auth/me", bearer = token))

    suspend fun sessions(token: String) =
        decode<List<Session>>(send("auth/sessions", bearer = token))

    suspend fun revoke(token: String, id: String): Revoked {
        require(validId(id))
        return decode(send("auth/sessions/$id", "DELETE", bearer = token))
    }

    suspend fun logout(token: String, all: Boolean) =
        decode<Revoked>(send(if (all) "auth/logout-all" else "auth/logout", "POST", bearer = token))
}
