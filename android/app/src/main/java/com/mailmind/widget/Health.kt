package com.mailmind.widget

import android.app.ActivityManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Uri
import android.os.Build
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
}

object Health {
    fun backgroundBlock(context: Context): Block? {
        val cm = context.getSystemService(ConnectivityManager::class.java)
        if (cm?.restrictBackgroundStatus == ConnectivityManager.RESTRICT_BACKGROUND_STATUS_ENABLED) return Block.DATA_SAVER
        val am = context.getSystemService(ActivityManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && am?.isBackgroundRestricted == true) return Block.BATTERY
        return null
    }

    /** Opens the settings page that lifts the block. */
    fun openFix(context: Context, block: Block) {
        val pkg = Uri.parse("package:${context.packageName}")
        val intent = when (block) {
            Block.DATA_SAVER -> Intent(Settings.ACTION_IGNORE_BACKGROUND_DATA_RESTRICTIONS_SETTINGS, pkg)
            Block.BATTERY -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg)
        }
        try {
            context.startActivity(intent)
        } catch (e: ActivityNotFoundException) {
            context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg))
        }
    }
}
