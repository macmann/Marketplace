package online.zaysine.secure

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
