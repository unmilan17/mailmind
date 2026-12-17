package com.mailmind.widget

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle

/**
 * Opens the Gmail app from a widget row; without Gmail, the email in the browser.
 * Gmail on Android has no way for other apps to open one email (its search and
 * conversation links close at once or show a black screen), so this opens Gmail
 * as if from its icon. Shows nothing itself.
 */
class OpenEmailActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Gmail.open(this, intent?.data?.getQueryParameter("link").orEmpty())
        finish()
    }
}

object Gmail {
    const val PACKAGE = "com.google.android.gm"

    fun uri(link: String): Uri =
        Uri.Builder().scheme("mailmindwidget").authority("email").appendQueryParameter("link", link).build()

    /** Only Gmail's own web links are opened as the fallback. */
    fun webLink(link: String): String = if (link.startsWith("https://mail.google.com/")) link else ""

    fun open(context: Context, link: String) {
        val web = webLink(link)
        val tries = buildList {
            add(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setPackage(PACKAGE))
            if (web.isNotEmpty()) add(Intent(Intent.ACTION_VIEW, Uri.parse(web)))
        }
        for (intent in tries) {
            try {
                context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                return
            } catch (e: ActivityNotFoundException) {
                // try the next way
            }
        }
    }
}
