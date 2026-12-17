package com.mailmind.widget

import android.app.Activity
import android.app.AlertDialog
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.text.Editable
import android.text.TextWatcher
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * The app's only screen: connect this phone once, then add the widget.
 * Opened from the launcher, from the phone app's "Connect home-screen widget"
 * button, from a shared setup link, or by long-pressing the widget.
 */
class ConnectActivity : Activity() {
    private val scope = MainScope()
    private lateinit var store: Store
    private lateinit var form: View
    private lateinit var manual: View
    private lateinit var connectedPanel: View
    private lateinit var linkField: EditText
    private lateinit var tokenLabel: View
    private lateinit var tokenField: EditText
    private lateinit var status: TextView
    private lateinit var connectButton: Button
    private lateinit var connectedTo: TextView
    private lateinit var widgetStatus: TextView
    private lateinit var blockNotice: TextView
    private lateinit var blockFix: Button
    private var widgetId = AppWidgetManager.INVALID_APPWIDGET_ID

    /** A setup link handed over by the phone app; kept off screen because it holds the token. */
    private var received: Connection? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_connect)
        store = Store(this)
        form = findViewById(R.id.form)
        manual = findViewById(R.id.manual)
        connectedPanel = findViewById(R.id.connected)
        linkField = findViewById(R.id.link)
        tokenLabel = findViewById(R.id.token_label)
        tokenField = findViewById(R.id.token)
        status = findViewById(R.id.status)
        connectButton = findViewById(R.id.connect)
        connectedTo = findViewById(R.id.connected_to)
        widgetStatus = findViewById(R.id.widget_status)
        blockNotice = findViewById(R.id.block_notice)
        blockFix = findViewById(R.id.block_fix)

        // Opened by the launcher when a widget is added or long-pressed.
        widgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId))
            // Older Android asks every time a widget is added; nothing to do if already connected.
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S && isConnected()) {
                finish()
                return
            }
        }

        linkField.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) = Unit
            override fun afterTextChanged(s: Editable?) = showTokenField()
        })
        connectButton.setOnClickListener { connect() }
        findViewById<View>(R.id.reconnect).setOnClickListener {
            useReceived(null)
            showForm()
        }
        findViewById<Button>(R.id.add_widget).apply {
            val widgets = AppWidgetManager.getInstance(this@ConnectActivity)
            if (widgets.isRequestPinAppWidgetSupported) {
                setOnClickListener { widgets.requestPinAppWidget(ComponentName(this@ConnectActivity, MailMindReceiver::class.java), null, null) }
            } else {
                visibility = View.GONE
            }
        }
        findViewById<View>(R.id.open_app).setOnClickListener { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(FULL_APP_URL))) }
        findViewById<View>(R.id.disconnect).setOnClickListener { confirmDisconnect() }

        render()
        if (savedInstanceState == null) takeLink(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        takeLink(intent)
    }

    override fun onResume() {
        super.onResume()
        // Some phones cancel background jobs when the app is swiped away; set it up again.
        if (isConnected()) Refresh.schedule(this)
        render()
        refreshNow()
    }

    /** With the app open, Android allows network use, so refresh here too. */
    private fun refreshNow() {
        if (!isConnected() || System.currentTimeMillis() - store.cachedAt < 60_000) return
        widgetStatus.text = "Refreshing…"
        scope.launch {
            Refresh.runOnce(this@ConnectActivity, inBackground = false)
            render()
        }
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }

    private fun isConnected() = store.connection != null && !store.rejected

    /** A setup link arrived (from the phone app or "Share"): fill it in, the user taps Connect. */
    private fun takeLink(intent: Intent) {
        val text = when (intent.action) {
            Intent.ACTION_VIEW -> intent.dataString
            Intent.ACTION_SEND -> intent.getStringExtra(Intent.EXTRA_TEXT)
            else -> null
        } ?: return
        // Reopened from Recents: Android replays the old link; it was already used.
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        if (!Setup.looksLikeLink(text)) return
        val conn = Setup.parseLink(text)
        if (conn != null && conn == store.connection && !store.rejected) return
        showForm()
        useReceived(conn)
        if (conn != null) {
            say("Setup link received. Tap Connect to finish.")
        } else {
            linkField.setText(text)
            say("That setup link isn’t complete. Copy it again.", true)
        }
    }

    /** With a received link, hide the paste fields; without one, show them. */
    private fun useReceived(conn: Connection?) {
        received = conn
        manual.visibility = if (conn == null) View.VISIBLE else View.GONE
        if (conn == null) say("")
    }

    private fun render() {
        val connected = isConnected()
        form.visibility = if (connected) View.GONE else View.VISIBLE
        connectedPanel.visibility = if (connected) View.VISIBLE else View.GONE
        store.connection?.let { connectedTo.text = getString(R.string.connected_to, it.url.removeSuffix("/exec").takeLast(8)) }
        if (connected) renderHealth()
        if (!connected && store.rejected) say("Your API token was changed, so this phone was disconnected. Connect again.", true)
        showTokenField()
    }

    private fun renderHealth() {
        val now = java.time.Instant.now()
        val updated = if (store.cachedAt > 0) "Widget updated ${Format.ago(store.cachedAt, now)}." else "Widget not updated yet."
        val problem = store.lastError
        widgetStatus.text = if (problem.isEmpty()) updated else "$updated Last refresh failed: $problem"
        widgetStatus.setTextColor(getColor(if (problem.isEmpty()) R.color.muted else R.color.danger_text))

        val block = Health.backgroundBlock(this)
        blockNotice.visibility = if (block == null) View.GONE else View.VISIBLE
        blockFix.visibility = blockNotice.visibility
        if (block != null) {
            blockNotice.text = if (block == Block.OPTIMIZED) block.message else "${block.message} It still refreshes whenever you open this app."
            blockFix.text = block.button
            blockFix.setOnClickListener { Health.openFix(this, block) }
        }
    }

    private fun showForm() {
        form.visibility = View.VISIBLE
        connectedPanel.visibility = View.GONE
    }

    private fun showTokenField() {
        val link = Setup.looksLikeLink(linkField.text.toString())
        tokenLabel.visibility = if (link) View.GONE else View.VISIBLE
        tokenField.visibility = if (link) View.GONE else View.VISIBLE
    }

    private fun say(message: String, isError: Boolean = false) {
        status.text = message
        status.setTextColor(getColor(if (isError) R.color.danger_text else R.color.muted))
        status.visibility = if (message.isEmpty()) View.GONE else View.VISIBLE
    }

    private fun connect() {
        val text = linkField.text.toString().trim()
        val conn = received ?: if (Setup.looksLikeLink(text)) {
            Setup.parseLink(text) ?: return say("That setup link isn’t complete. Copy it again.", true)
        } else {
            val token = tokenField.text.toString().trim()
            if (!Setup.isValidUrl(text)) return say("That isn’t a Web App URL. It starts with https://script.google.com and ends in /exec.", true)
            if (!Setup.isPlausibleToken(token)) return say("Paste the API token: 64 letters and numbers.", true)
            Connection(text, token)
        }

        connectButton.isEnabled = false
        say("Checking…")
        scope.launch {
            try {
                val json = Api.widget(conn)
                store.connection = conn
                store.saveData(json, System.currentTimeMillis())
                Refresh.schedule(this@ConnectActivity)
                WidgetState.pushAll(this@ConnectActivity) { WidgetState.seed(it, store) }
                linkField.setText("")
                tokenField.setText("")
                useReceived(null)
                setIntent(Intent(this@ConnectActivity, ConnectActivity::class.java))
                render()
                if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) finish()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                val refused = e is ApiException && e.code == "unauthorized"
                say(if (refused) "MailMind refused that token. Make a new setup link and try again." else Api.describe(e), true)
            } finally {
                connectButton.isEnabled = true
            }
        }
    }

    private fun confirmDisconnect() {
        AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle("Disconnect this phone?")
            .setMessage("This removes the token and saved summary from this phone. Your mail and calendar aren’t touched.")
            .setPositiveButton("Disconnect") { _, _ -> disconnect() }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun disconnect() {
        store.forget()
        Refresh.stop(this)
        scope.launch { WidgetState.pushAll(this@ConnectActivity) { WidgetState.seed(it, store) } }
        say("")
        render()
    }
}
