package com.mailmind.widget

import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

/**
 * Dates and times, matching shared/src/format.ts. Everything is in IST,
 * like the backend, so the phone, PC and web app always agree.
 */
object Format {
    val IST: ZoneId = ZoneId.of("Asia/Kolkata")
    private val TIME = DateTimeFormatter.ofPattern("HH:mm", Locale.ENGLISH)
    private val WEEKDAY = DateTimeFormatter.ofPattern("EEE", Locale.ENGLISH)
    private val DAY_MONTH = DateTimeFormatter.ofPattern("d MMM", Locale.ENGLISH)
    private val LONG_DATE = DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.ENGLISH)

    /** The backend stops counting at 100, so 100 means "100 or more". */
    const val UNREAD_CAP = 100

    private fun istDate(iso: String): LocalDate? = runCatching {
        OffsetDateTime.parse(iso).atZoneSameInstant(IST).toLocalDate()
    }.getOrNull()

    private fun today(now: Instant): LocalDate = now.atZone(IST).toLocalDate()

    /** The IST day an event starts on. */
    fun eventDate(ev: EventLine): LocalDate? =
        if (ev.allDay) runCatching { LocalDate.parse(ev.startIso.take(10)) }.getOrNull() else istDate(ev.startIso)

    /** "Today", "Tue", or "21 Dec" a week or more ahead. */
    fun shortDay(date: LocalDate, now: Instant): String {
        val d = ChronoUnit.DAYS.between(today(now), date)
        return when {
            d == 0L -> "Today"
            d in 1..6 -> date.format(WEEKDAY)
            else -> date.format(DAY_MONTH)
        }
    }

    /** "16:20" for a timed event, "All day" otherwise. */
    fun eventTime(ev: EventLine): String =
        if (ev.allDay) "All day"
        else runCatching { OffsetDateTime.parse(ev.startIso).atZoneSameInstant(IST).format(TIME) }.getOrDefault("")

    /** "09:15" if it arrived today, else "14 Dec". */
    fun received(iso: String, now: Instant): String {
        val date = istDate(iso) ?: return ""
        return if (date == today(now)) OffsetDateTime.parse(iso).atZoneSameInstant(IST).format(TIME) else date.format(DAY_MONTH)
    }

    /** "Tuesday 15 December". */
    fun longDate(now: Instant): String = now.atZone(IST).format(LONG_DATE)

    fun unread(n: Int): String = if (n >= UNREAD_CAP) "$UNREAD_CAP+" else n.toString()

    /** "just now", "5 min ago", "2 h ago", "yesterday", "14 Dec". */
    fun ago(thenMillis: Long, now: Instant): String {
        val s = (now.toEpochMilli() - thenMillis).coerceAtLeast(0) / 1000
        if (s < 60) return "just now"
        if (s < 3600) return "${s / 60} min ago"
        val then = Instant.ofEpochMilli(thenMillis)
        return when (ChronoUnit.DAYS.between(today(now), today(then))) {
            0L -> "${s / 3600} h ago"
            -1L -> "yesterday"
            else -> today(then).format(DAY_MONTH)
        }
    }
}
