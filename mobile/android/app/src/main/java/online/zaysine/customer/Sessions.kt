package online.zaysine.customer

import java.time.Instant
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

private val terminal =
    setOf(
        "ACCOUNT_UNAVAILABLE",
        "SESSION_REVOKED",
        "AUTHENTICATION_REQUIRED",
        "SESSION_EXPIRED",
        "VERIFICATION_REQUIRED",
        "STORE_UNAVAILABLE",
        "APPLICATION_UNAVAILABLE",
        "APPLICATION_RETIRED",
    )

class Sessions(private val api: Api, private val vault: Vault) {
    private val gate = Mutex()
    private var tokens: Tokens? = null
    private val pattern = Regex("[A-Za-z0-9_-]{43}")

    private fun clear() {
        tokens = null
        vault.clear()
    }

    private fun persist(t: Tokens): String {
        try {
            require(
                t.tokenType == "Bearer" &&
                    validId(t.sessionId) &&
                    pattern.matches(t.accessToken) &&
                    pattern.matches(t.refreshToken)
            )
            Instant.parse(t.accessExpiresAt)
            Instant.parse(t.refreshExpiresAt)
            vault.save(t.refreshToken)
            tokens = t
            return t.accessToken
        } catch (_: Exception) {
            clear()
            throw ApiFailure("STORAGE")
        }
    }

    private suspend fun access(force: Boolean = false): String {
        val t = tokens
        if (
            !force &&
                t != null &&
                Instant.parse(t.accessExpiresAt).isAfter(Instant.now().plusSeconds(20))
        )
            return t.accessToken
        val refresh =
            try {
                vault.read()?.also { require(pattern.matches(it)) }
            } catch (_: Exception) {
                clear()
                throw ApiFailure("STORAGE")
            }
        if (refresh == null) throw ApiFailure("GUEST")
        // A lost response can mean this value was spent. Never submit it twice.
        tokens = null
        vault.clear()
        return persist(api.rotate(refresh))
    }

    private suspend fun <T> authorized(read: Boolean = true, operation: suspend (String) -> T): T {
        try {
            val token = access()
            try {
                return operation(token)
            } catch (e: ApiFailure) {
                if (!read || e.code != "SESSION_EXPIRED") throw e
                return operation(access(force = true))
            }
        } catch (e: ApiFailure) {
            if (e.code in terminal) clear()
            throw e
        }
    }

    suspend fun orderAccess() = gate.withLock { access() }

    private suspend fun account(storeId: String): Account = authorized { token ->
        api.me(token).also {
            if (
                it.audience != "CUSTOMER" ||
                    it.applicationId != api.shop.uuid ||
                    it.storeId != storeId ||
                    !validId(it.id)
            ) {
                clear()
                throw ApiFailure("ACCOUNT_UNAVAILABLE")
            }
        }
    }

    suspend fun login(input: Login, storeId: String) =
        gate.withLock {
            persist(api.login(input))
            account(storeId)
        }

    suspend fun restore(storeId: String) = gate.withLock { account(storeId) }

    suspend fun list() = gate.withLock { authorized { api.sessions(it) } }

    suspend fun revoke(id: String) =
        gate.withLock {
            if (!authorized(false) { api.revoke(it, id) }.revoked)
                throw ApiFailure("INVALID_RESPONSE")
            if (tokens?.sessionId == id) clear()
        }

    suspend fun logout(all: Boolean) =
        gate.withLock {
            try {
                authorized(false) { api.logout(it, all) }.revoked
            } finally {
                clear()
            }
        }

    suspend fun forget() = gate.withLock { clear() }
}
