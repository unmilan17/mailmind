package com.mailmind.widget

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.datastore.preferences.core.Preferences
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.LocalSize
import androidx.glance.action.Action
import androidx.glance.action.ActionParameters
import androidx.glance.action.actionStartActivity
import androidx.glance.action.clickable
import androidx.glance.appwidget.CircularProgressIndicator
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.appwidget.lazy.items
import androidx.glance.appwidget.provideContent
import androidx.glance.appwidget.state.getAppWidgetState
import androidx.glance.appwidget.state.updateAppWidgetState
import androidx.glance.background
import androidx.glance.currentState
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.state.PreferencesGlanceStateDefinition
import androidx.glance.text.FontFamily
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import java.time.Instant

/** The full phone app; the widget's header and "Open full summary" go here. */
const val FULL_APP_URL = "https://unmilan17.github.io/mailmind/"

/** How many items each section shows, like the desktop widget. */
private const val MAX_ITEMS = 3

/** Grand Piano "lacquer" colours (shared/theme/theme.css). */
private object Piano {
    val text = ColorProvider(Color(0xFFF4EFE4))
    val muted = ColorProvider(Color(0xFFA9A398))
    val surface = ColorProvider(Color(0xFF17171A))
    val brass = ColorProvider(Color(0xFFC9A45C))
    val danger = ColorProvider(Color(0xFFE08080))
}

private val titleStyle = TextStyle(color = Piano.text, fontSize = 22.sp, fontFamily = FontFamily.Serif, fontWeight = FontWeight.Medium)
private val headingStyle = TextStyle(color = Piano.text, fontSize = 15.sp, fontWeight = FontWeight.Bold)
private val rowStyle = TextStyle(color = Piano.text, fontSize = 14.sp, fontWeight = FontWeight.Medium)
private val smallStyle = TextStyle(color = Piano.muted, fontSize = 12.sp)
private val timeStyle = TextStyle(color = Piano.muted, fontSize = 13.sp)
private val alertStyle = TextStyle(color = Piano.danger, fontSize = 12.sp)
private val linkStyle = TextStyle(color = Piano.brass, fontSize = 14.sp, fontWeight = FontWeight.Bold)

class MailMindWidget : GlanceAppWidget() {
    override val sizeMode: SizeMode = SizeMode.Exact
    override val stateDefinition = PreferencesGlanceStateDefinition

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        // A newly added widget has no state yet: draw from what the app already has,
        // and save it so later redraws start from there too.
        val store = Store(context)
        val saved = Saved(store.connection != null, store.rejected, store.cachedJson, store.cachedAt)
        val state: Preferences = getAppWidgetState(context, PreferencesGlanceStateDefinition, id)
        if (state[WidgetState.CONNECTED] == null) {
            updateAppWidgetState(context, id) { WidgetState.seed(it, store) }
        }
        provideContent { Content(saved) }
    }
}

/** The app's saved state, used until the widget has its own. */
private data class Saved(val connected: Boolean, val rejected: Boolean, val json: String?, val at: Long)

/** Refresh button: show the spinner now, fetch in the background. */
class RefreshCallback : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        updateAppWidgetState(context, glanceId) { it[WidgetState.REFRESHING] = true }
        MailMindWidget().update(context, glanceId)
        Refresh.now(context)
    }
}

private fun openUrl(url: String): Action = actionStartActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))

/** Opens the email in the Gmail app (see OpenEmail.kt). */
private fun openEmail(context: Context, line: ActionLine): Action =
    actionStartActivity(Intent(context, OpenEmailActivity::class.java).setData(Gmail.uri(line.query, line.link)))

@Composable
private fun Content(saved: Saved) {
    val state = currentState<Preferences>()
    val now = Instant.now()
    val fresh = state[WidgetState.CONNECTED] == null
    val connected = state[WidgetState.CONNECTED] ?: saved.connected
    val rejected = state[WidgetState.REJECTED] ?: saved.rejected
    val json = if (fresh) saved.json else state[WidgetState.DATA]
    val at = if (fresh) saved.at else state[WidgetState.DATA_AT] ?: 0L
    val data = json?.let { runCatching { parseWidget(it) }.getOrNull() }
    val error = state[WidgetState.ERROR]
    val openConnect = actionStartActivity<ConnectActivity>()

    Column(
        GlanceModifier.fillMaxSize().background(ImageProvider(R.drawable.widget_bg)).cornerRadius(20.dp),
    ) {
        Header(now, refreshing = state[WidgetState.REFRESHING] == true, canRefresh = connected && !rejected)
        when {
            !connected -> Message("Connect this widget", "Tap to set it up once on this phone.", openConnect)
            rejected -> Message("Connection refused", "Your API token changed. Tap to connect again.", openConnect)
            data == null -> Message(
                if (error == null) "Loading MailMind…" else "Couldn’t load",
                error ?: "This takes a few seconds.",
                actionRunCallback<RefreshCallback>(),
            )
            else -> Body(data, at, error, now)
        }
    }
}

@Composable
private fun Header(now: Instant, refreshing: Boolean, canRefresh: Boolean) {
    Row(
        GlanceModifier.fillMaxWidth().padding(start = 16.dp, end = 4.dp, top = 12.dp, bottom = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(GlanceModifier.defaultWeight().clickable(openUrl(FULL_APP_URL))) {
            Text("Today", style = titleStyle, maxLines = 1)
            Text(Format.longDate(now), style = smallStyle, maxLines = 1)
        }
        if (canRefresh) {
            Box(
                GlanceModifier.size(44.dp).cornerRadius(22.dp).clickable(actionRunCallback<RefreshCallback>()),
                contentAlignment = Alignment.Center,
            ) {
                if (refreshing) {
                    CircularProgressIndicator(GlanceModifier.size(18.dp), color = Piano.brass)
                } else {
                    Image(ImageProvider(R.drawable.ic_refresh), contentDescription = "Refresh", modifier = GlanceModifier.size(20.dp))
                }
            }
        }
    }
}

@Composable
private fun Message(title: String, body: String, onClick: Action) {
    Column(GlanceModifier.fillMaxSize().padding(16.dp).clickable(onClick)) {
        Text(title, style = headingStyle)
        Spacer(GlanceModifier.height(4.dp))
        Text(body, style = TextStyle(color = Piano.muted, fontSize = 13.sp))
    }
}

@Composable
private fun Body(data: WidgetData, at: Long, error: String?, now: Instant) {
    val narrow = LocalSize.current.width < 200.dp
    val context = LocalContext.current
    val status = listOfNotNull(
        if (data.unreadImportant > 0) "${Format.unread(data.unreadImportant)} unread important" else null,
        if (at > 0) "updated ${Format.ago(at, now)}" else null,
    ).joinToString(", ").replaceFirstChar { it.uppercase() }
    val actions = data.needsAction.take(MAX_ITEMS)
    val events = data.next.take(MAX_ITEMS)

    LazyColumn(GlanceModifier.fillMaxSize().padding(start = 10.dp, end = 10.dp, bottom = 12.dp)) {
        if (status.isNotEmpty()) item { Line(status, smallStyle) }
        // Tapping the problem opens the app, which explains it and refreshes in the foreground.
        if (error != null) item { Line("Couldn’t refresh. $error", alertStyle, actionStartActivity<ConnectActivity>()) }
        if (!data.lastRunOk) item { Line("MailMind’s last mail check had a problem. Open it for details.", alertStyle, openUrl(FULL_APP_URL)) }

        item { SectionTitle("Needs action", data.needsAction.size, dot = true) }
        if (actions.isEmpty()) item { Line("Nothing needs you today.", smallStyle) }
        items(actions) { line ->
            val open = if (line.link.isEmpty() && line.query.isEmpty()) null else openEmail(context, line)
            ItemRow(lead = null, dot = true, title = line.title, time = Format.received(line.receivedIso, now), onClick = open, narrow = narrow)
        }

        item { SectionTitle("Next events", data.next.size, dot = false) }
        if (events.isEmpty()) item { Line("Nothing on the calendar this week.", smallStyle) }
        items(events) { ev ->
            val day = Format.eventDate(ev)?.let { Format.shortDay(it, now) } ?: ""
            ItemRow(lead = day, dot = false, title = ev.title, time = Format.eventTime(ev), onClick = ev.link.takeIf { it.isNotEmpty() }?.let(::openUrl), narrow = narrow)
        }

        item {
            Box(
                GlanceModifier.fillMaxWidth().padding(vertical = 12.dp).clickable(openUrl(FULL_APP_URL)),
                contentAlignment = Alignment.Center,
            ) {
                Text("Open full summary", style = linkStyle)
            }
        }
    }
}

@Composable
private fun Line(text: String, style: TextStyle, onClick: Action? = null) {
    val base = GlanceModifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 4.dp)
    Text(text, style = style, maxLines = 2, modifier = if (onClick == null) base else base.clickable(onClick))
}

@Composable
private fun SectionTitle(title: String, count: Int, dot: Boolean) {
    Row(GlanceModifier.fillMaxWidth().padding(start = 6.dp, top = 8.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        if (dot) {
            Image(ImageProvider(R.drawable.dot), contentDescription = null, modifier = GlanceModifier.size(7.dp))
            Spacer(GlanceModifier.width(8.dp))
        }
        Text(title, style = headingStyle)
        if (count > 0) {
            Spacer(GlanceModifier.width(6.dp))
            Text(count.toString(), style = timeStyle)
        }
    }
}

@Composable
private fun ItemRow(lead: String?, dot: Boolean, title: String, time: String, onClick: Action?, narrow: Boolean) {
    val row = GlanceModifier.fillMaxWidth().background(Piano.surface).cornerRadius(12.dp).padding(horizontal = 12.dp, vertical = 9.dp)
    Box(GlanceModifier.fillMaxWidth().padding(vertical = 2.dp)) {
        Row(if (onClick == null) row else row.clickable(onClick), verticalAlignment = Alignment.CenterVertically) {
            if (dot) {
                Image(ImageProvider(R.drawable.dot), contentDescription = "Needs action", modifier = GlanceModifier.size(7.dp))
                Spacer(GlanceModifier.width(10.dp))
            }
            if (lead != null) Text(lead, style = rowStyle, maxLines = 1, modifier = GlanceModifier.width(if (narrow) 40.dp else 48.dp))
            Text(title, style = rowStyle, maxLines = 1, modifier = GlanceModifier.defaultWeight())
            if (!narrow && time.isNotEmpty()) {
                Spacer(GlanceModifier.width(8.dp))
                Text(time, style = timeStyle, maxLines = 1)
            }
        }
    }
}
