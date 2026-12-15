package com.mailmind.widget

import java.time.Instant
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Test

class FormatTest {
    // Tuesday 15 December 2026, 11:30 IST.
    private val now = Instant.parse("2026-12-15T06:00:00Z")

    private fun ev(start: String, allDay: Boolean) = EventLine("1", "x", start, allDay, "")

    @Test fun shortDays() {
        assertEquals("Today", Format.shortDay(LocalDate.parse("2026-12-15"), now))
        assertEquals("Wed", Format.shortDay(LocalDate.parse("2026-12-16"), now))
        assertEquals("Mon", Format.shortDay(LocalDate.parse("2026-12-21"), now))
        assertEquals("22 Dec", Format.shortDay(LocalDate.parse("2026-12-22"), now))
    }

    @Test fun eventDaysAndTimesAreInIst() {
        // 20:00 UTC on the 15th is 01:30 IST on the 16th.
        val late = ev("2026-12-15T20:00:00Z", false)
        assertEquals(LocalDate.parse("2026-12-16"), Format.eventDate(late))
        assertEquals("01:30", Format.eventTime(late))
        assertEquals("All day", Format.eventTime(ev("2026-12-20", true)))
        assertEquals(LocalDate.parse("2026-12-20"), Format.eventDate(ev("2026-12-20", true)))
    }

    @Test fun receivedTimes() {
        assertEquals("08:30", Format.received("2026-12-15T03:00:00Z", now))
        assertEquals("14 Dec", Format.received("2026-12-14T03:00:00Z", now))
        assertEquals("", Format.received("not a date", now))
    }

    @Test fun headerAndCounts() {
        assertEquals("Tuesday 15 December", Format.longDate(now))
        assertEquals("4", Format.unread(4))
        assertEquals("100+", Format.unread(100))
    }

    @Test fun ago() {
        val ms = now.toEpochMilli()
        assertEquals("just now", Format.ago(ms - 30_000, now))
        assertEquals("5 min ago", Format.ago(ms - 5 * 60_000, now))
        assertEquals("2 h ago", Format.ago(ms - 2 * 3_600_000, now))
        assertEquals("yesterday", Format.ago(ms - 20 * 3_600_000, now))
    }
}
