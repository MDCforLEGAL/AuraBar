package com.aurabar.android.update

import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

class AppUpdater(private val context: Context) {

    data class ApkRelease(
        val tag: String,
        val name: String,
        val notes: String,
        val assetName: String,
        val downloadUrl: String,
        val size: Long,
        val publishedAt: String
    )

    private val handler = Handler(Looper.getMainLooper())
    private var receiver: BroadcastReceiver? = null

    fun check(callback: (List<ApkRelease>?, String?) -> Unit) {
        thread(name = "aurabar-update", isDaemon = true) {
            try {
                val url = URL("https://api.github.com/repos/$OWNER/$REPO/releases?per_page=40")
                val connection = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 15_000
                    readTimeout = 20_000
                    setRequestProperty("Accept", "application/vnd.github+json")
                    setRequestProperty("User-Agent", "AuraBar-Android")
                }

                val code = connection.responseCode

                if (code !in 200..299) {
                    handler.post { callback(null, "GitHub answered with HTTP $code.") }
                    connection.disconnect()
                    return@thread
                }

                val body = connection.inputStream.bufferedReader().use { it.readText() }
                connection.disconnect()

                val array = JSONArray(body)
                val releases = mutableListOf<ApkRelease>()

                for (index in 0 until array.length()) {
                    val release = array.getJSONObject(index)

                    if (release.optBoolean("draft", false)) {
                        continue
                    }

                    val assets = release.optJSONArray("assets") ?: JSONArray()
                    var apk: JSONObject? = null

                    for (assetIndex in 0 until assets.length()) {
                        val asset = assets.getJSONObject(assetIndex)
                        if (asset.optString("name").endsWith(".apk", ignoreCase = true)) {
                            apk = asset
                            break
                        }
                    }

                    if (apk != null) {
                        releases.add(
                            ApkRelease(
                                tag = release.optString("tag_name", "android"),
                                name = release.optString("name", release.optString("tag_name", "AuraBar")),
                                notes = release.optString("body", ""),
                                assetName = apk.optString("name", "AuraBar-android.apk"),
                                downloadUrl = apk.optString("browser_download_url", ""),
                                size = apk.optLong("size", 0L),
                                publishedAt = release.optString("published_at", "")
                            )
                        )
                    }
                }

                val sorted = releases.sortedWith(
                    compareByDescending<ApkRelease> { it.tag.startsWith("android-v", ignoreCase = true) }
                        .thenByDescending { it.publishedAt }
                )

                handler.post { callback(sorted, null) }
            } catch (error: Exception) {
                handler.post { callback(null, error.message ?: "Could not reach GitHub.") }
            }
        }
    }

    fun download(release: ApkRelease, onStarted: (String) -> Unit, onFailed: (String) -> Unit) {
        if (release.downloadUrl.isBlank()) {
            onFailed("This release has no direct APK link.")
            return
        }

        try {
            val manager = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            val request = DownloadManager.Request(Uri.parse(release.downloadUrl))
                .setTitle(release.assetName)
                .setDescription("AuraBar for Android")
                .setMimeType("application/vnd.android.package-archive")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalFilesDir(
                    context,
                    Environment.DIRECTORY_DOWNLOADS,
                    release.assetName
                )

            val id = manager.enqueue(request)
            watchDownload(manager, id)
            onStarted("Downloading ${release.assetName}…")
        } catch (error: Exception) {
            onFailed("The download could not start.")
        }
    }

    private fun watchDownload(manager: DownloadManager, id: Long) {
        receiver?.let {
            try {
                context.unregisterReceiver(it)
            } catch (error: Exception) {
                /* Already gone. */
            }
        }

        val registered = object : BroadcastReceiver() {
            override fun onReceive(receiverContext: Context?, intent: Intent?) {
                if (intent?.action != DownloadManager.ACTION_DOWNLOAD_COMPLETE) {
                    return
                }

                val finishedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)

                if (finishedId != id) {
                    return
                }

                try {
                    context.unregisterReceiver(this)
                } catch (error: Exception) {
                    /* Receiver was already removed. */
                }
                receiver = null

                install(manager, id)
            }
        }

        receiver = registered

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            context.registerReceiver(registered, IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE), Context.RECEIVER_EXPORTED)
        } else {
            ContextCompat.registerReceiver(
                context,
                registered,
                IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
                ContextCompat.RECEIVER_EXPORTED
            )
        }
    }

    private fun install(manager: DownloadManager, id: Long) {
        val uri: Uri = manager.getUriForDownloadedFile(id) ?: return

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !context.packageManager.canRequestPackageInstalls()
        ) {
            try {
                context.startActivity(
                    Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + context.packageName)
                    ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                )
            } catch (error: Exception) {
                /* The user can allow installs from Settings. */
            }
            return
        }

        try {
            context.startActivity(
                Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
            )
        } catch (error: Exception) {
            /* The download stays in the notification shade. */
        }
    }

    companion object {
        private const val OWNER = "MDCforLEGAL"
        private const val REPO = "AuraBar"
    }
}
