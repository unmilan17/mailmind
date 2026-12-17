package com.mailmind.widget

import org.json.JSONArray
import org.json.JSONObject

/** One "Needs action" email, trimmed to what the widget shows. */
data class ActionLine(
    val id: String,
    val title: String,
    val receivedIso: String,
    val link: String,
    /** Gmail search that finds it (the Gmail app can't open an email by id). */
    val query: String = "",
)

/** One upcoming calendar event. */
data class EventLine(
    val id: String,
    val title: String,
    val startIso: String,
    val allDay: Boolean,
    val link: String,
)

/** The backend's `widget` answer (WidgetDto in shared/src/index.ts). */
data class WidgetData(
    val next: List<EventLine>,
    val needsAction: List<ActionLine>,
    val unreadImportant: Int,
    val lastRunOk: Boolean,
)

/** Only plain https links are ever opened from the widget. */
fun safeLink(vararg candidates: String): String =
    candidates.firstOrNull { it.startsWith("https://") } ?: ""

fun parseWidget(json: String): WidgetData {
    val o = JSONObject(json)
    return WidgetData(
        next = o.optJSONArray("next").objects().map { e ->
            EventLine(
                id = e.optString("id"),
                title = e.optString("title").ifBlank { "(untitled)" },
                startIso = e.optString("startIso"),
                allDay = e.optBoolean("allDay"),
                link = safeLink(e.optString("meetingLink"), e.optString("calendarLink"), e.optString("emailLink")),
            )
        },
        needsAction = o.optJSONArray("needsAction").objects().map { l ->
            ActionLine(
                id = l.optString("id"),
                title = l.optString("action").ifBlank { l.optString("gist") }.ifBlank { l.optString("subject") },
                receivedIso = l.optString("receivedIso"),
                link = safeLink(l.optString("link")),
                query = l.optString("gmailQuery"),
            )
        },
        unreadImportant = o.optInt("unreadImportant"),
        lastRunOk = o.optBoolean("lastRunOk", true),
    )
}

private fun JSONArray?.objects(): List<JSONObject> =
    if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }
