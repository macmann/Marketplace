package online.zaysine.customer

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString

class Disk(private val dir: File) {
    private fun file(name: String) = AtomicFile(File(dir, name))

    fun read(name: String) = file(name).let { if (it.baseFile.exists()) it.readFully() else null }

    fun delete(name: String) = file(name).delete()

    fun write(name: String, data: ByteArray) {
        val f = file(name)
        val out = f.startWrite()
        try {
            out.write(data)
            f.finishWrite(out)
        } catch (e: Exception) {
            f.failWrite(out)
            throw e
        }
    }
}

interface Vault {
    fun read(): String?

    fun save(value: String)

    fun clear()
}

class AndroidVault(context: Context, private val scope: String, purpose: String = "refresh") :
    Vault {
    private val disk = Disk(context.noBackupFilesDir)
    private val alias = context.packageName + "." + purpose
    private val keys
        get() = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

    private fun key(): SecretKey? = keys.getKey(alias, null) as? SecretKey

    private fun create(): SecretKey {
        val generator = KeyGenerator.getInstance("AES", "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(
                    alias,
                    KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
                )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        )
        return generator.generateKey()
    }

    override fun read(): String? {
        val bytes = disk.read(alias) ?: return null
        require(bytes.size > 28)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, requireNotNull(key()), GCMParameterSpec(128, bytes, 0, 12))
        cipher.updateAAD(scope.toByteArray())
        return cipher.doFinal(bytes, 12, bytes.size - 12).decodeToString()
    }

    override fun save(value: String) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key() ?: create())
        cipher.updateAAD(scope.toByteArray())
        require(cipher.iv.size == 12)
        disk.write(alias, cipher.iv + cipher.doFinal(value.toByteArray()))
    }

    override fun clear() {
        disk.delete(alias)
        runCatching { keys.deleteEntry(alias) }
    }
}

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
