package com.mailmind.widget

import android.content.Context
import android.os.Build
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.OutOfQuotaPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext

/** Fetches fresh widget data in the background (every 15 minutes, or when asked). */
object Refresh {
    private const val PERIODIC = "mailmind-refresh"
    private const val NOW = "mailmind-refresh-now"

    /** 15 minutes is the shortest interval Android allows for background work. */
    private const val EVERY_MINUTES = 15L

    /** Skip an automatic refresh if we tried this recently. */
    private const val FRESH_MS = 10 * 60_000L

    /** A dropped connection on mobile data often works a moment later. */
    private const val RETRY_DELAY_MS = 3_000L

    fun schedule(context: Context) {
        val online = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
        val request = PeriodicWorkRequestBuilder<RefreshWorker>(EVERY_MINUTES, TimeUnit.MINUTES).setConstraints(online).build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(PERIODIC, ExistingPeriodicWorkPolicy.KEEP, request)
    }

    /** Runs right away, even offline, so the widget can say why it failed. */
    fun now(context: Context) {
        val request = OneTimeWorkRequestBuilder<RefreshWorker>().apply {
            // Android 12+ runs expedited work promptly, even with Battery Saver on.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
        }.build()
        WorkManager.getInstance(context).enqueueUniqueWork(NOW, ExistingWorkPolicy.REPLACE, request)
    }

    fun stop(context: Context) {
        WorkManager.getInstance(context).apply {
            cancelUniqueWork(PERIODIC)
            cancelUniqueWork(NOW)
        }
    }

    fun isStale(store: Store): Boolean =
        System.currentTimeMillis() - maxOf(store.cachedAt, store.lastAttemptAt) > FRESH_MS

    /**
     * Fetches once (retrying a network failure once), saves the answer and redraws
     * every widget. Used by the background job and when the app is opened.
     * Returns the problem shown on the widget, or null if it worked.
     */
    suspend fun runOnce(context: Context, inBackground: Boolean): String? {
        val store = Store(context)
        val conn = store.connection
        if (conn == null || store.rejected) {
            WidgetState.pushAll(context) { WidgetState.seed(it, store) }
            return null
        }
        store.lastAttemptAt = System.currentTimeMillis()
        WidgetState.pushAll(context) { it[WidgetState.REFRESHING] = true }
        var error: String? = null
        try {
            val json = try {
                Api.widget(conn)
            } catch (e: IOException) {
                delay(RETRY_DELAY_MS)
                Api.widget(conn)
            }
            store.saveData(json, System.currentTimeMillis())
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (e is ApiException && e.code == "unauthorized") store.rejected = true
            // A network failure in the background is usually Android's doing, not the internet's.
            val block = if (inBackground && e is IOException) Health.backgroundBlock(context) else null
            error = block?.message ?: Api.describe(e)
        } finally {
            store.lastError = error ?: ""
            val shown = error
            withContext(NonCancellable) {
                WidgetState.pushAll(context) {
                    WidgetState.seed(it, store)
                    if (shown == null) it.remove(WidgetState.ERROR) else it[WidgetState.ERROR] = shown
                }
            }
        }
        return error
    }
}

class RefreshWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        Refresh.runOnce(applicationContext, inBackground = true)
        // Failures are shown on the widget; the next scheduled run tries again.
        return Result.success()
    }
}
