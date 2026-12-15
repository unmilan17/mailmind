package com.mailmind.widget

import java.util.Base64
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SetupTest {
    private val url = "https://script.google.com/macros/s/AKfycbx_0123456789abcdefghijklmnop/exec"
    private val token = "a".repeat(64)

    /** Same encoding as encodeSetupFragment in shared/src/client.ts. */
    private fun fragment(u: String, t: String): String =
        "connect=" + Base64.getUrlEncoder().withoutPadding()
            .encodeToString(JSONObject().put("u", u).put("t", t).toString().toByteArray())

    @Test fun readsAFullSetupLink() {
        val link = "https://unmilan17.github.io/mailmind/#" + fragment(url, token)
        assertEquals(Connection(url, token), Setup.parseLink(link))
    }

    @Test fun readsTheAppIntentLink() {
        assertEquals(Connection(url, token), Setup.parseLink("mailmindwidget://connect?" + fragment(url, token)))
    }

    @Test fun readsALinkInsideOtherText() {
        assertEquals(Connection(url, token), Setup.parseLink("Here you go: https://x.github.io/#${fragment(url, token)} thanks"))
    }

    @Test fun rejectsBadLinks() {
        assertNull(Setup.parseLink("connect=!!!"))
        assertNull(Setup.parseLink("connect=bm90IGpzb24")) // "not json"
        assertNull(Setup.parseLink(fragment("https://evil.example.com/exec", token)))
        assertNull(Setup.parseLink(fragment(url, "short")))
        assertNull(Setup.parseLink("no link here"))
    }

    @Test fun checksUrlsAndTokens() {
        assertTrue(Setup.isValidUrl(url))
        assertTrue(Setup.isValidUrl("https://script.google.com/a/macros/college.ac.in/s/AKfycbx_0123456789abcdefghij/exec"))
        assertFalse(Setup.isValidUrl("http://script.google.com/macros/s/AKfycbx_0123456789abcdefghij/exec"))
        assertFalse(Setup.isValidUrl("$url?x=1"))
        assertTrue(Setup.isPlausibleToken(token))
        assertFalse(Setup.isPlausibleToken("has spaces in it but is long enough to pass"))
        assertTrue(Setup.looksLikeLink("…#connect=abc"))
        assertFalse(Setup.looksLikeLink(url))
    }
}
