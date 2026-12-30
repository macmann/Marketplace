package online.zaysine.customer

import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString

typealias Disk = online.zaysine.secure.Disk
typealias Vault = online.zaysine.secure.Vault
typealias AndroidVault = online.zaysine.secure.AndroidVault

@Serializable
private data class Snapshot(
    val scope: String,
    val config: Config,
    val etag: String?,
    val saved: Long,
)

val blocking =
    setOf(
        "APPLICATION_UNAVAILABLE",
        "APPLICATION_RETIRED",
        "STORE_UNAVAILABLE",
        "CONFIGURATION_UNAVAILABLE",
        "UPDATE_REQUIRED",
        "API_DISABLED",
        "MAINTENANCE",
    )

class Configuration(
    private val api: Api,
    private val disk: Disk,
    private val now: () -> Long = System::currentTimeMillis,
) {
    private val shop = api.shop
    private val pinName = "binding-" + shop.uuid

    private fun pin() = disk.read(pinName)?.decodeToString()

    private fun file(locale: String?) = "presentation-${shop.uuid}-$locale"

    private fun cached(locale: String?) =
        runCatching {
                val snapshot =
                    json.decodeFromString<Snapshot>(disk.read(file(locale))!!.decodeToString())
                val pinned = requireNotNull(pin())
                require(snapshot.scope == shop.scope + "|" + pinned + "|" + locale)
                require(now() - snapshot.saved in 0L..86_400_000L)
                snapshot.copy(config = shop.validate(snapshot.config, pinned, locale))
            }
            .getOrNull()

    fun decoration(locale: String?) = cached(locale)?.config?.branding?.copy(logoUrl = null)

    fun invalidate() = listOf(null, "en", "my").forEach { disk.delete(file(it)) }

    suspend fun load(locale: String?, first: Boolean): Config {
        val old = cached(locale)
        try {
            val (incoming, tag) = api.configuration(locale, first, if (first) null else old?.etag)
            val (data, validator) =
                when {
                    incoming != null -> incoming to tag
                    !first && old?.etag != null -> old.config to old.etag
                    else -> api.configuration(locale, false, null)
                }
            val valid = shop.validate(data ?: throw ApiFailure("INVALID_RESPONSE"), pin(), locale)
            val id = valid.store!!.id
            disk.write(pinName, id.toByteArray())
            val snapshot = Snapshot(shop.scope + "|" + id + "|" + locale, valid, validator, now())
            disk.write(file(locale), json.encodeToString(snapshot).toByteArray())
            return valid
        } catch (e: ApiFailure) {
            if (e.code in blocking) invalidate()
            throw e
        }
    }
}
