package com.mailmind.widget

import java.util.Base64
import org.json.JSONException
import org.json.JSONObject

/** Where this phone's widget gets its data: your Web App URL and API token. */
data class Connection(val url: String, val token: String)

/**
 * Reads the setup link made by `npm run api -- link` (or the phone app's Settings).
 * Same rules as shared/src/client.ts, so every client accepts the same links.
 */
object Setup {
    private val WEB_APP_URL = Regex("""^https://script\.google\.com/(a/macros/[^/\s]+|macros)/s/[A-Za-z0-9_-]{20,}/exec$""")
    private val TOKEN = Regex("^[A-Za-z0-9_-]{32,256}$")
    private val LINK = Regex("""connect=([A-Za-z0-9_-]+)""")

    fun isValidUrl(url: String): Boolean = WEB_APP_URL.matches(url.trim())

    fun isPlausibleToken(token: String): Boolean = TOKEN.matches(token.trim())

    /** True when the text contains a setup link, valid or not. */
    fun looksLikeLink(text: String): Boolean = LINK.containsMatchIn(text)

    /** Finds "connect=…" anywhere in the text (a whole link or just the fragment). */
    fun parseLink(text: String): Connection? {
        val encoded = LINK.find(text)?.groupValues?.get(1) ?: return null
        val json = try {
            String(Base64.getUrlDecoder().decode(encoded), Charsets.UTF_8)
        } catch (e: IllegalArgumentException) {
            return null
        }
        val o = try { JSONObject(json) } catch (e: JSONException) { return null }
        val url = o.optString("u").trim()
        val token = o.optString("t").trim()
        return if (isValidUrl(url) && isPlausibleToken(token)) Connection(url, token) else null
    }
}
