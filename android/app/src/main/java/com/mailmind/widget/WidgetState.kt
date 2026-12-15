package com.mailmind.widget

import android.content.Context
import androidx.datastore.preferences.core.MutablePreferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.state.updateAppWidgetState

/** What each widget on the home screen shows. Changing it redraws the widget. */
object WidgetState {
    val CONNECTED = booleanPreferencesKey("connected")
    val REJECTED = booleanPreferencesKey("rejected")
    val DATA = stringPreferencesKey("data")
    val DATA_AT = longPreferencesKey("dataAt")
    val ERROR = stringPreferencesKey("error")
    val REFRESHING = booleanPreferencesKey("refreshing")

    /** Copies the app's saved connection status and data into a widget's state. */
    fun seed(state: MutablePreferences, store: Store) {
        state[CONNECTED] = store.connection != null
        state[REJECTED] = store.rejected
        state[REFRESHING] = false
        val json = store.cachedJson
        if (json == null) {
            state.remove(DATA)
            state.remove(DATA_AT)
            state.remove(ERROR)
        } else {
            state[DATA] = json
            state[DATA_AT] = store.cachedAt
        }
    }

    /** Updates every MailMind widget on the home screen. */
    suspend fun pushAll(context: Context, change: (MutablePreferences) -> Unit) {
        val widget = MailMindWidget()
        for (id in GlanceAppWidgetManager(context).getGlanceIds(MailMindWidget::class.java)) {
            updateAppWidgetState(context, id) { change(it) }
            widget.update(context, id)
        }
    }
}
