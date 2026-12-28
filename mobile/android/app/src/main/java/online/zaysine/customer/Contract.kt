package online.zaysine.customer

import java.util.UUID
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

internal val json = Json { ignoreUnknownKeys = true }

@Serializable data class Meta(val requestId: String, val apiVersion: String)

@Serializable data class ResponseBody<T>(val data: T, val meta: Meta)

@Serializable data class Problem(val code: String, val retryable: Boolean, val message: String)

@Serializable data class Failure(val error: Problem, val meta: Meta)

class ApiFailure(val code: String, val reference: String = "") : Exception(code)

@Serializable
data class AppIdentity(
    val id: String,
    val type: String,
    val platform: String,
    val channel: String,
    val identifier: String,
    val name: String,
)

@Serializable
data class Store(
    val id: String,
    val name: String,
    val domain: String,
    val description: String,
    val currency: String,
    val timezone: String,
    val category: String,
    val region: String,
    val township: String,
    val address: String,
    val phone: String,
    val email: String,
    val defaultLocale: String,
    val branding: Branding? = null,
)

@Serializable
data class Branding(
    val primaryColor: String,
    val secondaryColor: String,
    val brandingRevision: Int,
    val logoUrl: String?,
)

@Serializable
data class Layout(
    val templateId: String,
    val templateVersion: Int,
    val sections: List<String> = emptyList(),
    val composition: List<Block>? = null,
)

@Serializable
data class Localization(
    val defaultLocale: String,
    val selectedLocale: String,
    val supportedLocales: List<String>,
)

@Serializable
data class Features(
    val customerAccounts: Boolean,
    val merchantStores: Boolean,
    val commercialCatalogue: Boolean,
    val shoppingCart: Boolean,
    val checkout: Boolean,
    val customerChat: Boolean,
    val pushNotifications: Boolean,
)

@Serializable
data class Compatibility(
    val minimumBuild: Int,
    val latestBuild: Int,
    val updateRequired: Boolean,
    val updateRecommended: Boolean,
)

@Serializable
data class Config(
    val schemaVersion: Int,
    val state: String,
    val configurationRevision: Int,
    val presentationRevision: Int?,
    val selection: String,
    val application: AppIdentity,
    val store: Store?,
    val branding: Branding,
    val layout: Layout,
    val localization: Localization,
    val capabilities: Features,
    val compatibility: Compatibility,
)

@Serializable class Login(val email: String, val password: String)

@Serializable class Register(val name: String, val email: String, val password: String)

@Serializable class Refresh(val refreshToken: String)

@Serializable
class Tokens(
    val sessionId: String,
    val tokenType: String,
    val accessToken: String,
    val refreshToken: String,
    val accessExpiresAt: String,
    val refreshExpiresAt: String,
)

@Serializable
data class Account(
    val id: String,
    val name: String,
    val applicationId: String,
    val audience: String,
    val storeId: String?,
)

@Serializable
data class Session(
    val id: String,
    val current: Boolean,
    val issuedAt: String,
    val rotatedAt: String,
    val expiresAt: String,
)

@Serializable data class Registered(val state: String)

@Serializable data class Revoked(val revoked: Boolean)

val layouts =
    mapOf(
        "boutique.v1" to listOf("StoreHeader", "StoreInformation", "EmptyState"),
        "catalog.v1" to listOf("StoreHeader", "EmptyState", "StoreInformation"),
    )

fun validId(value: String) =
    runCatching { UUID.fromString(value).toString() == value }.getOrDefault(false)

fun safeColor(value: String, fallback: String) =
    value.takeIf { it.matches(Regex("#[0-9a-fA-F]{6}")) } ?: fallback

data class Shop(
    val uuid: String = BuildConfig.APP_UUID,
    val identifier: String = BuildConfig.CANONICAL,
    val domain: String = BuildConfig.FIXTURE_DOMAIN,
    val storeId: String = BuildConfig.STORE_UUID,
    val origin: String = BuildConfig.ORIGIN,
    val build: Int = BuildConfig.VERSION_CODE,
) {
    // Refresh credentials belong to a tenant and installation, not a particular renderer build.
    val sessionScope = listOf(origin, uuid, identifier, domain, storeId, BuildConfig.APPLICATION_ID, "ANDROID", "PRODUCTION").joinToString("|")

    val scope =
        listOf(
                origin,
                uuid,
                identifier,
                domain,
                storeId,
                build,
                BuildConfig.ENGINE,
                BuildConfig.SCHEMAS,
                BuildConfig.TEMPLATES,
                "ANDROID",
                "PRODUCTION",
            )
            .joinToString("|")

    fun validate(c: Config, pinned: String?, locale: String?): Config {
        fun expect(ok: Boolean) {
            if (!ok) throw ApiFailure("CONFIGURATION_UNAVAILABLE")
        }
        val a = c.application
        val s = c.store ?: throw ApiFailure("CONFIGURATION_UNAVAILABLE")
        expect(
            a.id == uuid &&
                a.identifier == identifier &&
                a.platform == "ANDROID" &&
                a.type == "CUSTOMER" &&
                a.channel == "PRODUCTION"
        )
        expect(
            validId(s.id) &&
                s.domain == domain &&
                (storeId.isEmpty() || s.id == storeId) &&
                (pinned == null || s.id == pinned)
        )
        expect(
            s.name.isNotBlank() &&
                s.name.length <= 100 &&
                s.description.length <= 500 &&
                s.currency == "MMK" &&
                s.timezone == "Asia/Yangon" &&
                s.address.length <= 250 &&
                s.email.length <= 254 &&
                listOf(s.phone, s.region, s.township, s.category).all { it.length <= 100 }
        )
        val version = c.compatibility
        expect(version.minimumBuild in 1..version.latestBuild)
        if (version.updateRequired || build < version.minimumBuild)
            throw ApiFailure("UPDATE_REQUIRED")
        expect(
            c.state in listOf("READY", "UPDATE_RECOMMENDED") &&
                version.updateRecommended == (build < version.latestBuild)
        )
        val template = c.layout.templateId + ".v" + c.layout.templateVersion
        if (!Templates.valid(c.layout, c.schemaVersion)) throw ApiFailure("INVALID_RESPONSE")
        expect(
            template in BuildConfig.TEMPLATES.split(",") &&
                c.configurationRevision > 0 &&
                c.branding.brandingRevision > 0
        )
        expect(
            when (c.selection) {
                "CURRENT" -> c.presentationRevision == c.configurationRevision
                "PREVIOUS" ->
                    c.presentationRevision != null &&
                        c.presentationRevision in 1 until c.configurationRevision
                "DEFAULT" -> c.presentationRevision == null
                else -> false
            }
        )
        val l = c.localization
        expect(
            l.defaultLocale == s.defaultLocale &&
                l.defaultLocale in listOf("en", "my") &&
                l.selectedLocale == (locale ?: l.defaultLocale) &&
                l.selectedLocale in l.supportedLocales &&
                !c.capabilities.merchantStores
        )
        val b = c.branding
        val logo = "$origin/api/v1/stores/${s.id}/logo/${b.brandingRevision}"
        return c.copy(
            branding =
                b.copy(
                    primaryColor = safeColor(b.primaryColor, BuildConfig.PRIMARY),
                    secondaryColor = safeColor(b.secondaryColor, BuildConfig.SECONDARY),
                    logoUrl = b.logoUrl?.takeIf { it == logo },
                )
        )
    }
}
