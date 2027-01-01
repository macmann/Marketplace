package online.zaysine.merchant

import android.content.*
import android.graphics.BitmapFactory
import android.media.MediaMetadataRetriever
import android.net.Uri
import androidx.core.content.IntentCompat
import java.io.File
import java.io.InputStream
import java.security.MessageDigest
import kotlinx.serialization.json.*

data class OrderLink(val domain: String, val order: String)

fun orderLink(uri: Uri?): OrderLink? {
    if (
        uri == null ||
            uri.scheme != "https" ||
            uri.userInfo != null ||
            uri.port != -1 ||
            uri.query != null ||
            uri.fragment != null
    )
        return null
    val host = uri.host ?: return null
    if (!Regex("[a-z0-9-]+[.]" + Regex.escape(BuildConfig.LINK_ROOT)).matches(host)) return null
    if (uri.encodedPath == "/manage/imports") return OrderLink(host, "")
    val match =
        Regex("/manage/orders/([a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12})")
            .matchEntire(uri.encodedPath ?: "") ?: return null
    return OrderLink(host, match.groupValues[1])
}

fun sharedUris(intent: Intent): List<Uri> {
    val uris = linkedSetOf<Uri>()
    when (intent.action) {
        Intent.ACTION_SEND ->
            IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)?.let {
                uris.add(it)
            }
        Intent.ACTION_SEND_MULTIPLE ->
            uris.addAll(
                IntentCompat.getParcelableArrayListExtra(
                        intent,
                        Intent.EXTRA_STREAM,
                        Uri::class.java,
                    )
                    .orEmpty()
            )
        else -> error("Unsupported share")
    }
    intent.clipData?.let { data ->
        require(data.itemCount <= 12)
        repeat(data.itemCount) { data.getItemAt(it).uri?.let(uris::add) }
    }
    require(uris.size <= 12 && uris.all { it.scheme == "content" && !it.authority.isNullOrBlank() })
    return uris.toList()
}

fun incomingText(i: Intent) =
    i.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()?.take(4000).orEmpty()

fun reference(caption: String) =
    Regex(
            "https://(?:[a-zA-Z0-9-]+[.])*(?:facebook[.]com|fb[.]watch|tiktok[.]com|instagram[.]com)/[^\\s]+"
        )
        .find(caption)
        ?.value
        ?.take(500)
        .orEmpty()

fun fingerprint(bytes: ByteArray) =
    MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }

class Attachments(private val context: Context) {
    private val dir = File(context.noBackupFilesDir, "incoming").apply { mkdirs() }

    fun file(row: JsonObject): File {
        val key = row.str("local")
        require(Regex("[a-f0-9-]{36}").matches(key))
        return File(dir, key)
    }

    fun clear() {
        dir.listFiles()?.forEach { it.delete() }
    }

    fun expire() {
        dir.listFiles()
            ?.filter { it.lastModified() < System.currentTimeMillis() - 86400000 }
            ?.forEach { it.delete() }
    }

    fun copy(uris: List<Uri>): List<JsonObject> {
        val added = mutableListOf<JsonObject>()
        try {
            for (uri in uris) {
                require(
                    uri.scheme == "content" && uri.authority != context.packageName + ".capture"
                )
                added += copy(requireNotNull(context.contentResolver.openInputStream(uri)))
            }
            return added
        } catch (e: Exception) {
            added.forEach { file(it).delete() }
            throw e
        }
    }

    fun copy(input: InputStream): JsonObject {
        val row = obj("local" to uuid())
        val target = file(row)
        try {
            val digest = MessageDigest.getInstance("SHA-256")
            input.use { src ->
                expire()
                val staged = dir.listFiles().orEmpty().sumOf { it.length() }
                require(dir.usableSpace > 32 * 1024 * 1024)
                target.outputStream().use { out ->
                    val buf = ByteArray(32768)
                    var size = 0
                    while (true) {
                        val n = src.read(buf)
                        if (n < 0) break
                        size += n
                        require(size <= 24 * 1024 * 1024 && staged + size <= 96L * 1024 * 1024)
                        digest.update(buf, 0, n)
                        out.write(buf, 0, n)
                    }
                    require(size > 0)
                }
            }
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeFile(target.path, bounds)
            val mime =
                if (bounds.outMimeType != null) {
                    require(
                        bounds.outWidth > 0 &&
                            bounds.outHeight > 0 &&
                            bounds.outWidth.toLong() * bounds.outHeight <= 40000000L
                    )
                    require(bounds.outMimeType in listOf("image/jpeg", "image/png", "image/webp"))
                    bounds.outMimeType
                } else {
                    val reader = MediaMetadataRetriever()
                    try {
                        reader.setDataSource(target.path)
                        require(
                            reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_VIDEO) ==
                                "yes"
                        )
                        require(
                            reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_MIMETYPE) ==
                                "video/mp4"
                        )
                        require(
                            (reader
                                .extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)
                                ?.toLongOrNull() ?: 0) in 1..90000
                        )
                    } finally {
                        reader.release()
                    }
                    "video/mp4"
                }
            return row.with(
                "mime" to mime,
                "digest" to digest.digest().joinToString("") { "%02x".format(it) },
            )
        } catch (e: Exception) {
            target.delete()
            throw e
        }
    }
}
