package com.aurabar.android.media

import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Handler
import android.os.Looper

class MediaWatcher(
    private val context: Context,
    private val onChange: (MediaState?) -> Unit
) {

    data class MediaState(
        val title: String,
        val artist: String,
        val playing: Boolean,
        val appLabel: String
    )

    private val handler = Handler(Looper.getMainLooper())
    private val manager = context.getSystemService(Context.MEDIA_SESSION_SERVICE) as? MediaSessionManager
    private val component = ComponentName(context, MediaNotificationListener::class.java)
    private var controller: MediaController? = null
    private var watching = false
    private var lastState: MediaState? = null

    private val sessionsChanged = MediaSessionManager.OnActiveSessionsChangedListener {
        handler.post { refresh() }
    }

    private val callback = object : MediaController.Callback() {
        override fun onPlaybackStateChanged(state: PlaybackState?) {
            publish()
        }

        override fun onMetadataChanged(metadata: MediaMetadata?) {
            publish()
        }

        override fun onSessionDestroyed() {
            handler.post { refresh() }
        }
    }

    fun hasAccess(): Boolean {
        return try {
            val notifications = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            notifications.isNotificationListenerAccessGranted(component)
        } catch (error: Exception) {
            false
        }
    }

    fun start() {
        if (watching) {
            return
        }

        watching = true

        if (!hasAccess()) {
            onChange(null)
            return
        }

        val sessionsManager = manager
        if (sessionsManager == null) {
            onChange(null)
            return
        }

        try {
            sessionsManager.addOnActiveSessionsChangedListener(sessionsChanged, component)
        } catch (error: SecurityException) {
            onChange(null)
            return
        }

        refresh()
    }

    fun stop() {
        watching = false

        try {
            manager?.removeOnActiveSessionsChangedListener(sessionsChanged)
        } catch (error: Exception) {
            /* Listener was never attached. */
        }

        controller?.unregisterCallback(callback)
        controller = null
        lastState = null
    }

    fun refresh() {
        if (!watching) {
            return
        }

        val sessionsManager = manager
        if (sessionsManager == null) {
            onChange(null)
            return
        }

        val sessions = try {
            sessionsManager.getActiveSessions(component)
        } catch (error: SecurityException) {
            onChange(null)
            return
        }

        val chosen = sessions.firstOrNull { session ->
            session.packageName.contains("mochy", ignoreCase = true) && isPlaying(session)
        } ?: sessions.firstOrNull { isPlaying(it) } ?: sessions.firstOrNull()

        if (chosen?.sessionToken != controller?.sessionToken) {
            controller?.unregisterCallback(callback)
            controller = chosen
            controller?.registerCallback(callback, handler)
        }

        publish()
    }

    fun playPause() {
        val transport = controller?.transportControls ?: return
        if (controller?.playbackState?.state == PlaybackState.STATE_PLAYING) {
            transport.pause()
        } else {
            transport.play()
        }
    }

    fun next() {
        controller?.transportControls?.skipToNext()
    }

    fun previous() {
        controller?.transportControls?.skipToPrevious()
    }

    private fun publish() {
        val active = controller ?: run {
            if (lastState != null) {
                lastState = null
                onChange(null)
            }
            return
        }

        val metadata = active.metadata
        val state = active.playbackState
        val playing = state?.state == PlaybackState.STATE_PLAYING
        val title = metadata?.description?.title?.toString().orEmpty()
        val artist = metadata?.description?.subtitle?.toString().orEmpty()
        val label = appLabel(active.packageName)

        val next = MediaState(
            title = title.ifBlank { "Playing audio" },
            artist = artist.ifBlank { label },
            playing = playing,
            appLabel = label
        )

        if (next != lastState) {
            lastState = next
            onChange(next)
        }
    }

    private fun isPlaying(session: MediaController): Boolean {
        return session.playbackState?.state == PlaybackState.STATE_PLAYING
    }

    private fun appLabel(packageName: String): String {
        return try {
            val info = context.packageManager.getApplicationInfo(packageName, 0)
            context.packageManager.getApplicationLabel(info).toString()
        } catch (error: Exception) {
            packageName.substringAfterLast('.').replaceFirstChar { it.uppercase() }
        }
    }
}
