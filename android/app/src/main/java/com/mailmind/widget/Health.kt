package com.mailmind.widget

import android.app.ActivityManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings

/** Android settings that stop the widget refreshing while the app isn't open. */
enum class Block(val message: String, val button: String) {
    DATA_SAVER(
        "Data Saver is blocking MailMind in the background, so the widget can’t refresh on mobile data.",
        "Allow background data",
    ),
    BATTERY(
        "Battery settings stop MailMind refreshing in the background.",
        "Allow background use",
    ),
    /** Android's default for every app; many phones then rarely or never wake it. */
    OPTIMIZED(
        "Battery optimisation pauses MailMind in the background, so the widget may only refresh when you open this app.",
        "Let the widget refresh",
    ),
}

object Health {
    fun backgroundBlock(context: Context): Block? {
        val cm = context.getSystemService(ConnectivityManager::class.java)
        if (cm?.restrictBackgroundStatus == ConnectivityManager.RESTRICT_BACKGROUND_STATUS_ENABLED) return Block.DATA_SAVER
        val am = context.getSystemService(ActivityManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && am?.isBackgroundRestricted == true) return Block.BATTERY
        val pm = context.getSystemService(PowerManager::class.java)
        if (pm != null && !pm.isIgnoringBatteryOptimizations(context.packageName)) return Block.OPTIMIZED
        return null
    }

    /** Opens the settings page that lifts the block. */
    fun openFix(context: Context, block: Block) {
        val pkg = Uri.parse("package:${context.packageName}")
        val intent = when (block) {
            Block.DATA_SAVER -> Intent(Settings.ACTION_IGNORE_BACKGROUND_DATA_RESTRICTIONS_SETTINGS, pkg)
            Block.BATTERY -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg)
            // A one-tap "Allow" prompt from Android itself.
            Block.OPTIMIZED -> Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pkg)
        }
        try {
            context.startActivity(intent)
        } catch (e: ActivityNotFoundException) {
            context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg))
        }
    }
}
