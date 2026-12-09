package com.aurabar.android.util

import android.content.Context
import android.os.Build
import android.util.Log
import java.io.PrintWriter
import java.io.StringWriter
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Keeps the last fatal error on disk so the launcher can show what broke.
 *
 * The handler never hides the crash: it records the trace, then forwards to
 * the previous handler (usually the platform one) so the system still closes
 * the app and reports it normally.
 */
object CrashReporter {

    data class Report(
        val summary: String,
        val trace: String,
        val at: Long,
        val source: String
    )

    private const val PREFS = "aurabar_crash"
    private const val KEY_TRACE = "last_trace"
    private const val KEY_SUMMARY = "last_summary"
    private const val KEY_AT = "last_at"
    private const val KEY_SOURCE = "last_source"
    private const val MAX_TRACE = 16_000

    fun install(context: Context) {
        val app = context.applicationContext
        val previous = Thread.getDefaultUncaughtExceptionHandler()

        Thread.setDefaultUncaughtExceptionHandler { thread, error ->
            try {
                record(app, "main", error)
            } catch (ignored: Throwable) {
                Log.e("AuraBar", "Could not save the crash report.", ignored)
            }

            if (previous != null) {
                previous.uncaughtException(thread, error)
            } else {
                android.os.Process.killProcess(android.os.Process.myPid())
                kotlin.system.exitProcess(10)
            }
        }
    }

    fun record(context: Context, source: String, error: Throwable) {
        val writer = StringWriter()
        error.printStackTrace(PrintWriter(writer))
        val trace = writer.toString().take(MAX_TRACE)
        val summary = buildString {
            append(error.javaClass.simpleName)
            error.message?.takeIf { it.isNotBlank() }?.let { append(": ").append(it.take(180)) }
            append(" (Android ").append(Build.VERSION.RELEASE).append(")")
        }

        context.applicationContext
            .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_TRACE, trace)
            .putString(KEY_SUMMARY, summary)
            .putString(KEY_SOURCE, source)
            .putLong(KEY_AT, System.currentTimeMillis())
            .commit()
    }

    fun last(context: Context): Report? {
        val prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val trace = prefs.getString(KEY_TRACE, null) ?: return null
        val at = prefs.getLong(KEY_AT, 0L)
        val readableTime = SimpleDateFormat("d MMM, HH:mm", Locale.getDefault()).format(Date(at))

        return Report(
            summary = prefs.getString(KEY_SUMMARY, "AuraBar stopped") ?: "AuraBar stopped",
            trace = trace,
            at = at,
            source = "${prefs.getString(KEY_SOURCE, "app")} · $readableTime"
        )
    }

    fun clear(context: Context) {
        context.applicationContext
            .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .clear()
            .apply()
    }
}
