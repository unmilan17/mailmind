package com.mailmind.widget

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONException
import org.json.JSONObject

class ApiException(message: String, val code: String) : Exception(message)

/**
 * Calls the Apps Script Web App the same way the web and desktop apps do:
 * POST a text/plain JSON body with the action and token.
 */
object Api {
    private const val TIMEOUT_MS = 30_000

    /** Returns the `data` part of the widget answer as JSON text. */
    suspend fun widget(conn: Connection): String = withContext(Dispatchers.IO) { call(conn, "widget") }

    private fun call(conn: Connection, action: String): String {
        val body = JSONObject().put("action", action).put("token", conn.token).toString()
        var c = open(URL(conn.url))
        c.requestMethod = "POST"
        c.doOutput = true
        c.setRequestProperty("Content-Type", "text/plain;charset=utf-8")
        c.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }

        // Apps Script answers with a redirect to googleusercontent.com, fetched with GET.
        var hops = 0
        while (c.responseCode in 300..399 && hops < 5) {
            val next = URL(c.url, c.getHeaderField("Location") ?: break)
            c.disconnect()
            if (next.protocol != "https" || !isGoogleHost(next.host)) throw ApiException("Unexpected redirect.", "network")
            c = open(next)
            hops++
        }
        val code = c.responseCode
        if (code !in 200..299) throw ApiException("MailMind answered with error $code.", "network")
        val text = c.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        c.disconnect()

        val o = try { JSONObject(text) } catch (e: JSONException) {
            // A Google sign-in page instead of JSON: the Web App isn't set to "Anyone".
            throw ApiException("MailMind didn’t answer with data. Check the Web App’s access is “Anyone”.", "bad_response")
        }
        if (!o.optBoolean("ok")) {
            throw ApiException(o.optString("error").ifBlank { "Request failed." }, o.optString("code").ifBlank { "server_error" })
        }
        return o.optJSONObject("data")?.toString() ?: throw ApiException("The answer had no data.", "bad_response")
    }

    private fun open(url: URL): HttpURLConnection = (url.openConnection() as HttpURLConnection).apply {
        instanceFollowRedirects = false
        connectTimeout = TIMEOUT_MS
        readTimeout = TIMEOUT_MS
    }

    private fun isGoogleHost(host: String): Boolean =
        host == "script.google.com" || host == "script.googleusercontent.com" || host.endsWith(".googleusercontent.com")

    /** Plain-language message for any failure. */
    fun describe(e: Throwable): String = when (e) {
        is ApiException -> e.message ?: "Request failed."
        is IOException -> "Couldn’t reach MailMind. Check your internet connection."
        else -> "Something went wrong: ${e.javaClass.simpleName}."
    }
}
