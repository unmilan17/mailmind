package com.mailmind.widget

import android.content.Context

/**
 * Everything the app keeps, in its private storage on this phone only.
 * Backups are switched off in the manifest, so the token never leaves the phone.
 */
class Store(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("mailmind", Context.MODE_PRIVATE)

    var connection: Connection?
        get() {
            val url = prefs.getString(URL, null) ?: return null
            val token = prefs.getString(TOKEN, null) ?: return null
            return Connection(url, token)
        }
        set(value) {
            prefs.edit().apply {
                if (value == null) clear() else putString(URL, value.url).putString(TOKEN, value.token).putBoolean(REJECTED, false)
            }.apply()
        }

    /** The backend refused the token (it was changed or removed). */
    var rejected: Boolean
        get() = prefs.getBoolean(REJECTED, false)
        set(value) = prefs.edit().putBoolean(REJECTED, value).apply()

    /** Last good answer from the backend, as JSON, and when it arrived. */
    val cachedJson: String? get() = prefs.getString(DATA, null)
    val cachedAt: Long get() = prefs.getLong(DATA_AT, 0)

    /** When a refresh last started (successful or not). */
    var lastAttemptAt: Long
        get() = prefs.getLong(ATTEMPT_AT, 0)
        set(value) = prefs.edit().putLong(ATTEMPT_AT, value).apply()

    /** What went wrong on the last refresh ("" if it worked). */
    var lastError: String
        get() = prefs.getString(LAST_ERROR, "") ?: ""
        set(value) = prefs.edit().putString(LAST_ERROR, value).apply()

    fun saveData(json: String, at: Long) {
        prefs.edit().putString(DATA, json).putLong(DATA_AT, at).apply()
    }

    fun forget() = prefs.edit().clear().apply()

    private companion object {
        const val URL = "url"
        const val TOKEN = "token"
        const val REJECTED = "rejected"
        const val DATA = "data"
        const val DATA_AT = "dataAt"
        const val ATTEMPT_AT = "attemptAt"
        const val LAST_ERROR = "lastError"
    }
}
