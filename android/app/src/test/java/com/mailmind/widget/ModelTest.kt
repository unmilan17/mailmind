package com.mailmind.widget

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class ModelTest {
    private val json = """
        {"next":[
          {"id":"1","title":"Interview","startIso":"2026-12-18T11:00:00+05:30","endIso":"2026-12-18T12:00:00+05:30","allDay":false,
           "location":"","meetingLink":"","category":"event","emailLink":"https://mail.google.com/x","calendarLink":"https://calendar.google.com/y"},
          {"id":"2","title":"","startIso":"2026-12-20","endIso":"2026-12-20","allDay":true,
           "location":"","meetingLink":"javascript:alert(1)","category":"event","emailLink":"","calendarLink":""}
         ],
         "needsAction":[
          {"id":"a","threadId":"a","receivedIso":"2026-12-15T03:00:00Z","from":"Prof","fromEmail":"p@x","subject":"Slots",
           "gist":"Asks for a slot","category":"Work","needsAction":true,"action":"Reply with your slot","link":"https://mail.google.com/a"},
          {"id":"b","threadId":"b","receivedIso":"2026-12-14T03:00:00Z","from":"Hostel","fromEmail":"h@x","subject":"Room",
           "gist":"Confirm your room","category":"Work","needsAction":true,"action":"","link":"https://mail.google.com/b"}
         ],
         "unreadImportant":100,"suggestionsCount":2,"lastRunOk":false,"generatedIso":"2026-12-15T06:00:00Z"}
    """.trimIndent()

    @Test fun parsesTheWidgetAnswer() {
        val d = parseWidget(json)
        assertEquals(2, d.next.size)
        assertEquals("https://calendar.google.com/y", d.next[0].link)
        assertEquals("(untitled)", d.next[1].title)
        assertEquals("", d.next[1].link) // never opens non-https links
        assertEquals("Reply with your slot", d.needsAction[0].title)
        assertEquals("Confirm your room", d.needsAction[1].title) // falls back to the gist
        assertEquals(100, d.unreadImportant)
        assertFalse(d.lastRunOk)
    }

    @Test fun toleratesMissingFields() {
        val d = parseWidget("{}")
        assertEquals(0, d.next.size)
        assertEquals(0, d.needsAction.size)
        assertEquals(0, d.unreadImportant)
    }
}

class GmailTest {
    @Test fun onlyGmailWebLinksAreOpened() {
        org.junit.Assert.assertEquals("https://mail.google.com/mail/u/0/#all/1", Gmail.webLink("https://mail.google.com/mail/u/0/#all/1"))
        org.junit.Assert.assertEquals("", Gmail.webLink("https://evil.example/mail.google.com/"))
        org.junit.Assert.assertEquals("", Gmail.webLink("javascript:alert(1)"))
    }

    @Test fun readsTheGmailSearch() {
        val json = """{"next":[],"needsAction":[{"id":"m","action":"Reply","receivedIso":"","link":"https://mail.google.com/a","gmailQuery":"from:a@b.com subject:\"Hi\""}],"unreadImportant":0}"""
        org.junit.Assert.assertEquals("from:a@b.com subject:\"Hi\"", parseWidget(json).needsAction[0].query)
    }
}
