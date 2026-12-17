package com.mailmind.widget

import android.app.Activity
import android.app.SearchManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle

/**
 * Opens an email in the Gmail app. Gmail on Android can't open an email by its id
 * (it ignores mail.google.com links), but it can run a search, so this searches for
 * the email's sender and subject. Used by the widget's rows and by the phone app
 * (`mailmindwidget://email?q=<search>&link=<gmail web link>`). Shows nothing itself.
 */
class OpenEmailActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val data = intent?.data
        Gmail.open(this, data?.getQueryParameter("q").orEmpty(), data?.getQueryParameter("link").orEmpty())
        finish()
    }
}

object Gmail {
    const val PACKAGE = "com.google.android.gm"

    fun uri(query: String, link: String): Uri =
        Uri.Builder().scheme("mailmindwidget").authority("email")
            .appendQueryParameter("q", query)
            .appendQueryParameter("link", link)
            .build()

    /** Only Gmail's own web links are opened as the last resort. */
    fun webLink(link: String): String = if (link.startsWith("https://mail.google.com/")) link else ""

    /** Gmail search for `query`; else the Gmail app; else the email in the browser. */
    fun open(context: Context, query: String, link: String) {
        val q = query.trim().take(300)
        val web = webLink(link)
        val tries = buildList {
            // Gmail's own search screen. (Its Assistant search entry refuses other apps.)
            if (q.isNotEmpty()) add(Intent(Intent.ACTION_SEARCH).setPackage(PACKAGE).putExtra(SearchManager.QUERY, q))
            add(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setPackage(PACKAGE))
            if (web.isNotEmpty()) add(Intent(Intent.ACTION_VIEW, Uri.parse(web)))
        }
        for (intent in tries) {
            try {
                context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                return
            } catch (e: ActivityNotFoundException) {
                // try the next way
            } catch (e: SecurityException) {
                // try the next way
            }
        }
    }
}
