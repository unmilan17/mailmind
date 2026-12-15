package com.mailmind.widget

import java.io.IOException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import javax.net.ssl.SSLHandshakeException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ApiTest {
    @Test fun namesTheActualNetworkProblem() {
        assertTrue(Api.describe(UnknownHostException("script.google.com")).contains("couldn’t find Google’s server"))
        assertTrue(Api.describe(SocketTimeoutException()).contains("too long"))
        assertTrue(Api.describe(SSLHandshakeException("x")).contains("date and time"))
        assertEquals("Couldn’t reach MailMind (EOFException).", Api.describe(java.io.EOFException()))
        assertEquals("Wrong or missing token", Api.describe(ApiException("Wrong or missing token", "unauthorized")))
        assertTrue(Api.describe(IOException()).contains("IOException"))
    }
}

class StrayAnswerTest {
    @Test fun spotsThePageVisitAnswer() {
        val visit = """{"app":"MailMind","message":"API is running. Apps use POST with a token."}"""
        val widget = """{"next":[],"needsAction":[],"unreadImportant":0}"""
        assertTrue(Api.isPageVisitAnswer(visit))
        assertTrue(!Api.isPageVisitAnswer(widget))
        assertTrue(Api.isWidgetData(widget))
        assertTrue(!Api.isWidgetData(visit))
        assertTrue(!Api.isWidgetData("not json"))
    }
}
