package online.zaysine.customer

import android.app.Application
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.core.content.edit
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import java.io.IOException
import java.io.InterruptedIOException
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*

sealed interface Phase {
    data object Loading : Phase

    data class Ready(val config: Config) : Phase

    data class Stopped(val code: String, val reference: String = "") : Phase
}

data class ScreenState(
    val phase: Phase = Phase.Loading,
    val language: String = BuildConfig.LANGUAGE,
    val decoration: Branding? = null,
    val customer: Account? = null,
    val devices: List<Session> = emptyList(),
    val busy: Boolean = false,
    val live: Boolean = false,
    val notice: String? = null,
    val reference: String = "",
)

private fun Exception.failure() =
    when (this) {
        is ApiFailure -> this
        is InterruptedIOException -> ApiFailure("SLOW")
        is IOException -> ApiFailure("OFFLINE")
        else -> ApiFailure("SERVICE_UNAVAILABLE")
    }

class CustomerModel(application: Application) : AndroidViewModel(application) {
    private val api = Api(Shop())
    private val settings = application.getSharedPreferences("language", 0)
    private val configuration = Configuration(api, Disk(application.noBackupFilesDir))
    private val sessions = Sessions(api, AndroidVault(application, api.shop.sessionScope))

    suspend fun orderToken(): String? =
        if (state.value.customer == null) null else sessions.orderAccess()

    private val mutable = MutableStateFlow(ScreenState())
    val state = mutable.asStateFlow()
    private var started = false
    private var operation: Job? = null

    fun foreground() {
        if (operation?.isActive != true) refresh()
    }

    fun refresh(language: String? = null) {
        if (operation?.isActive == true) return
        val first = !started
        started = true
        mutable.value = ScreenState(language = language ?: state.value.language)
        operation =
            viewModelScope.launch(Dispatchers.IO) {
                if (language != null) settings.edit { putString("choice", language) }
                val locale = settings.getString("choice", null)?.takeIf { it == "en" || it == "my" }
                mutable.value =
                    ScreenState(
                        language = locale ?: BuildConfig.LANGUAGE,
                        decoration = configuration.decoration(locale),
                    )
                try {
                    val config = configuration.load(locale, first)
                    var next =
                        ScreenState(
                            Phase.Ready(config),
                            config.localization.selectedLocale,
                            config.branding,
                        )
                    if (config.capabilities.customerAccounts) {
                        try {
                            next = next.copy(customer = sessions.restore(config.store!!.id))
                        } catch (e: ApiFailure) {
                            if (e.code in blocking) throw e
                            if (e.code != "GUEST")
                                next = next.copy(notice = e.code, reference = e.reference)
                        }
                    }
                    mutable.value = next.copy(live = true)
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    if (BuildConfig.DEBUG && e is IOException)
                        android.util.Log.w("StoreRefresh", e.javaClass.simpleName)
                    stop(e.failure())
                }
            }
    }

    private suspend fun stop(e: ApiFailure) {
        val offline =
            e.code in
                setOf("OFFLINE", "SLOW", "SERVICE_UNAVAILABLE", "INTERNAL_ERROR", "RATE_LIMITED")
        if (!offline && e.code != "INVALID_RESPONSE") configuration.invalidate()
        if (e.code in setOf("APPLICATION_UNAVAILABLE", "STORE_UNAVAILABLE", "APPLICATION_RETIRED"))
            sessions.forget()
        mutable.update {
            ScreenState(
                Phase.Stopped(e.code, e.reference),
                it.language,
                if (offline) it.decoration else null,
            )
        }
    }

    fun dismiss() {
        mutable.update { it.copy(notice = null, reference = "") }
    }

    private fun perform(action: suspend (Config) -> Unit) {
        val config = (state.value.phase as? Phase.Ready)?.config ?: return
        if (operation?.isActive == true || !config.capabilities.customerAccounts) return
        mutable.update { it.copy(busy = true, notice = null, reference = "") }
        operation =
            viewModelScope.launch(Dispatchers.IO) {
                try {
                    action(config)
                } catch (e: CancellationException) {
                    throw e
                } catch (ex: Exception) {
                    val e = ex.failure()
                    when (e.code) {
                        in blocking,
                        "OFFLINE",
                        "SLOW",
                        "SERVICE_UNAVAILABLE",
                        "INTERNAL_ERROR" -> stop(e)
                        "ACCOUNT_UNAVAILABLE",
                        "SESSION_EXPIRED",
                        "SESSION_REVOKED",
                        "AUTHENTICATION_REQUIRED",
                        "GUEST",
                        "STORAGE" ->
                            mutable.update {
                                it.copy(
                                    customer = null,
                                    devices = emptyList(),
                                    notice = e.code,
                                    reference = e.reference,
                                )
                            }
                        else -> mutable.update { it.copy(notice = e.code, reference = e.reference) }
                    }
                } finally {
                    mutable.update { it.copy(busy = false) }
                }
            }
    }

    fun login(email: String, password: String) = perform { config ->
        val customer = sessions.login(Login(email, password), config.store!!.id)
        mutable.update { it.copy(customer = customer) }
    }

    fun register(input: Register) = perform {
        check(api.register(input).state == "VERIFICATION_REQUIRED")
        mutable.update { it.copy(notice = "VERIFICATION_REQUIRED") }
    }

    fun list() = perform {
        val rows = sessions.list()
        mutable.update { it.copy(devices = rows) }
    }

    fun revoke(id: String) = perform {
        sessions.revoke(id)
        mutable.update { it.copy(devices = it.devices.filterNot { row -> row.id == id }) }
    }

    fun logout(all: Boolean) = perform {
        val confirmed =
            try {
                sessions.logout(all)
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                false
            }
        mutable.update {
            it.copy(
                customer = null,
                devices = emptyList(),
                notice = if (confirmed) null else "REMOTE",
            )
        }
    }

    suspend fun logo(config: Config): Bitmap? =
        withContext(Dispatchers.IO) {
            try {
                val bytes = api.logo(config)
                val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
                if (
                    bounds.outWidth in 1..1024 &&
                        bounds.outHeight in 1..1024 &&
                        bounds.outMimeType == "image/webp"
                )
                    BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                else null
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                null
            }
        }
}
