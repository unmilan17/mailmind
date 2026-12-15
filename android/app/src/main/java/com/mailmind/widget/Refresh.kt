package com.mailmind.widget

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext

/** Fetches fresh widget data in the background (every 15 minutes, or when asked). */
object Refresh {
    private const val PERIODIC = "mailmind-refresh"
    private const val NOW = "mailmind-refresh-now"

    /** 15 minutes is the shortest interval Android allows for background work. */
    private const val EVERY_MINUTES = 15L

    /** Skip an automatic refresh if we tried this recently. */
    private const val FRESH_MS = 10 * 60_000L

    fun schedule(context: Context) {
        val online = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
        val request = PeriodicWorkRequestBuilder<RefreshWorker>(EVERY_MINUTES, TimeUnit.MINUTES).setConstraints(online).build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(PERIODIC, ExistingPeriodicWorkPolicy.KEEP, request)
    }

    /** Runs right away, even offline, so the widget can say why it failed. */
    fun now(context: Context) {
        WorkManager.getInstance(context)
            .enqueueUniqueWork(NOW, ExistingWorkPolicy.REPLACE, OneTimeWorkRequestBuilder<RefreshWorker>().build())
    }

    fun stop(context: Context) {
        WorkManager.getInstance(context).apply {
            cancelUniqueWork(PERIODIC)
            cancelUniqueWork(NOW)
        }
    }

    fun isStale(store: Store): Boolean =
        System.currentTimeMillis() - maxOf(store.cachedAt, store.lastAttemptAt) > FRESH_MS
}

class RefreshWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val ctx = applicationContext
        val store = Store(ctx)
        val conn = store.connection
        if (conn == null || store.rejected) {
            WidgetState.pushAll(ctx) { WidgetState.seed(it, store) }
            return Result.success()
        }
        store.lastAttemptAt = System.currentTimeMillis()
        WidgetState.pushAll(ctx) { it[WidgetState.REFRESHING] = true }
        var error: String? = null
        try {
            store.saveData(Api.widget(conn), System.currentTimeMillis())
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (e is ApiException && e.code == "unauthorized") store.rejected = true
            error = Api.describe(e)
        } finally {
            withContext(NonCancellable) {
                WidgetState.pushAll(ctx) {
                    WidgetState.seed(it, store)
                    if (error == null) it.remove(WidgetState.ERROR) else it[WidgetState.ERROR] = error
                }
            }
        }
        // Failures are shown on the widget; the next scheduled run tries again.
        return Result.success()
    }
}
