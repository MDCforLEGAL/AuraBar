package com.aurabar.android.service

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.view.Gravity
import android.view.MotionEvent
import android.util.Log
import android.view.View
import android.view.WindowManager
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.lifecycle.LifecycleService
import androidx.lifecycle.ViewModelStore
import androidx.lifecycle.ViewModelStoreOwner
import androidx.lifecycle.setViewTreeLifecycleOwner
import androidx.lifecycle.setViewTreeViewModelStoreOwner
import androidx.savedstate.SavedStateRegistry
import androidx.savedstate.SavedStateRegistryController
import androidx.savedstate.SavedStateRegistryOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner
import androidx.core.content.ContextCompat
import androidx.dynamicanimation.animation.FloatValueHolder
import androidx.dynamicanimation.animation.SpringAnimation
import androidx.dynamicanimation.animation.SpringForce
import com.aurabar.android.AuraBarApp
import com.aurabar.android.MainActivity
import com.aurabar.android.R
import com.aurabar.android.data.AppThemeMode
import com.aurabar.android.data.SettingsRepository
import com.aurabar.android.media.MediaWatcher
import com.aurabar.android.overlay.BubblePanelView
import com.aurabar.android.overlay.NeoOrbView
import com.aurabar.android.util.CrashReporter
import com.aurabar.android.voice.CommandRunner
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

class OverlayService : LifecycleService(), SavedStateRegistryOwner, ViewModelStoreOwner,
    BubblePanelView.Host, BubblePanelView.OverlayHost {

    private val savedStateController = SavedStateRegistryController.create(this)
    private val store = ViewModelStore()

    override val savedStateRegistry: SavedStateRegistry
        get() = savedStateController.savedStateRegistry

    override val viewModelStore: ViewModelStore
        get() = store

    private lateinit var app: AuraBarApp
    private lateinit var windowManager: WindowManager
    private lateinit var mediaWatcher: MediaWatcher
    private lateinit var commandRunner: CommandRunner
    private val handler = Handler(Looper.getMainLooper())

    private var orbView: NeoOrbView? = null
    private var orbParams: WindowManager.LayoutParams? = null
    private var panelView: BubblePanelView? = null
    private var panelParams: WindowManager.LayoutParams? = null
    private var speechRecognizer: SpeechRecognizer? = null
    private var springX: SpringAnimation? = null
    private var springY: SpringAnimation? = null
    private var streaming = false
    private var mediaState: MediaWatcher.MediaState? = null

    private val clipboardListener = ClipboardManager.OnPrimaryClipChangedListener {
        captureClipboard()
    }

    private val collapseRunnable = Runnable {
        closePanel()
    }

    override fun onCreate() {
        super.onCreate()

        try {
            savedStateController.performRestore(null)
        } catch (error: Exception) {
            CrashReporter.record(this, "overlay-state", error)
        }

        app = AuraBarApp.from(this)
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        mediaWatcher = MediaWatcher(this) { state ->
            handler.post {
                mediaState = state
                panelView?.onMediaChanged(state)
            }
        }
        commandRunner = CommandRunner(this, mediaWatcher)

        try {
            createChannel()
            startForeground(NOTIFICATION_ID, buildNotification())
        } catch (error: Exception) {
            // Android 14 can refuse a special-use service when permissions or the
            // start window are missing. Keep the overlay alive without crashing.
            Log.e(TAG, "startForeground was refused.", error)
            CrashReporter.record(this, "foreground-service", error)
            Toast.makeText(this, "AuraBar runs without its ongoing notification.", Toast.LENGTH_LONG).show()
        }

        isRunning = true
        addOrb()

        try {
            mediaWatcher.start()
        } catch (error: Exception) {
            CrashReporter.record(this, "media-session", error)
        }

        try {
            val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            clipboard.addPrimaryClipChangedListener(clipboardListener)
        } catch (error: Exception) {
            CrashReporter.record(this, "clipboard", error)
        }
    }

    /**
     * A window added by WindowManager is not inside an Activity, so Compose and
     * other lifecycle-aware views need an explicit owner tree. Attach the service
     * before addView so focus, saved state and view models never throw.
     */
    private fun attachOverlayOwners(view: View) {
        view.setViewTreeLifecycleOwner(this)
        view.setViewTreeSavedStateRegistryOwner(this)
        view.setViewTreeViewModelStoreOwner(this)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_OPEN_CHAT -> openPanel("chat")
            ACTION_OPEN_SHELF -> openPanel("shelf")
            ACTION_REFRESH -> {
                panelView?.onShelfChanged()
                panelView?.onClipsChanged()
            }
            ACTION_REFRESH_SETTINGS -> refreshFromSettings()
        }

        return START_STICKY
    }

    override fun onDestroy() {
        isRunning = false
        handler.removeCallbacksAndMessages(null)
        springX?.cancel()
        springY?.cancel()

        panelView?.shutdown()
        panelView?.let { removeSafely(it) }
        panelView = null

        orbView?.let { removeSafely(it) }
        orbView = null

        mediaWatcher.stop()

        try {
            val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            clipboard.removePrimaryClipChangedListener(clipboardListener)
        } catch (error: Exception) {
            /* Clipboard listener was never added. */
        }

        speechRecognizer?.destroy()
        speechRecognizer = null

        try {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } catch (error: Exception) {
            /* The notification was already gone. */
        }

        store.clear()
        super.onDestroy()
    }

    private fun addOrb() {
        val sizeDp = app.settings.bubbleSizeDp
        val bubblePx = dp(sizeDp)
        val windowSize = bubblePx + dp(26)
        val metrics = resources.displayMetrics

        val params = WindowManager.LayoutParams(
            windowSize,
            windowSize,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = if (app.settings.bubbleEdge == "left") dp(2) else metrics.widthPixels - windowSize - dp(2)
            y = (metrics.heightPixels * app.settings.bubbleYRatio - windowSize / 2f).roundToInt()
        }

        val view = NeoOrbView(this).apply {
            listener = orbListener
            cleanGlass = app.settings.theme == AppThemeMode.CLEAN_LIQUID
            liquidPreset = app.settings.liquidPreset
        }

        attachOverlayOwners(view)

        try {
            windowManager.addView(view, params)
            orbView = view
            orbParams = params
        } catch (error: Exception) {
            CrashReporter.record(this, "overlay-orb", error)
            Toast.makeText(this, "Android blocked the floating Neo bubble.", Toast.LENGTH_LONG).show()
            stopSelf()
        }
    }

    private val orbListener = object : NeoOrbView.Listener {
        override fun onNeoTap() {
            if (panelView != null) {
                closePanel()
            } else {
                openPanel("chat")
            }
        }

        override fun onNeoDragStart() {
            springX?.cancel()
            springY?.cancel()
            closePanel()
        }

        override fun onNeoDrag(dx: Float, dy: Float) {
            val params = orbParams ?: return
            val view = orbView ?: return
            val metrics = resources.displayMetrics
            val maxX = metrics.widthPixels - params.width
            val maxY = metrics.heightPixels - params.height

            params.x = (params.x + dx).roundToInt().coerceIn(0, max(0, maxX))
            params.y = (params.y + dy).roundToInt().coerceIn(0, max(0, maxY))

            try {
                windowManager.updateViewLayout(view, params)
            } catch (error: Exception) {
                /* The window was removed mid-drag. */
            }
        }

        override fun onNeoDragEnd() {
            snapToEdge()
            persistPosition()
        }

        override fun onNeoRageWarning() {
            closePanel()
            Toast.makeText(
                this@OverlayService,
                "Stop spamming me! Do it again and I'm closing the app!",
                Toast.LENGTH_LONG
            ).show()
        }

        override fun onNeoRageClose() {
            Toast.makeText(this@OverlayService, "Closing AuraBar. Bye.", Toast.LENGTH_SHORT).show()
            stopSelf()
        }
    }

    private fun snapToEdge() {
        val params = orbParams ?: return
        val view = orbView ?: return
        val metrics = resources.displayMetrics
        val targetX = if (params.x + params.width / 2 < metrics.widthPixels / 2) {
            dp(2)
        } else {
            metrics.widthPixels - params.width - dp(2)
        }

        springX?.cancel()
        val xHolder = FloatValueHolder(params.x.toFloat())
        springX = SpringAnimation(xHolder).apply {
            spring = SpringForce(targetX.toFloat())
                .setDampingRatio(0.55f)
                .setStiffness(SpringForce.STIFFNESS_MEDIUM)
            addUpdateListener { _, value, _ ->
                params.x = value.roundToInt()
                try {
                    windowManager.updateViewLayout(view, params)
                } catch (error: Exception) {
                    /* Ignore a view that is going away. */
                }
            }
            start()
        }
    }

    private fun persistPosition() {
        val params = orbParams ?: return
        val metrics = resources.displayMetrics

        app.settings.bubbleEdge = if (params.x + params.width / 2 < metrics.widthPixels / 2) "left" else "right"
        app.settings.bubbleYRatio = ((params.y + params.height / 2f) / metrics.heightPixels).coerceIn(0.08f, 0.86f)
    }

    private fun openPanel(tab: String) {
        if (panelView != null) {
            panelView?.openTab(tab)
            scheduleCollapse()
            return
        }

        val params = orbParams ?: return
        val metrics = resources.displayMetrics
        val width = min(metrics.widthPixels - dp(20), dp(334))
        val height = min((metrics.heightPixels * 0.66f).toInt(), dp(560))

        val panel = BubblePanelView(this, app, this)
        panel.onMediaChanged(mediaState)
        panel.openTab(tab)

        val rightSide = params.x + params.width / 2 > metrics.widthPixels / 2
        val x = if (rightSide) {
            (params.x - width - dp(6)).coerceAtLeast(dp(8))
        } else {
            (params.x + params.width + dp(6)).coerceAtMost(metrics.widthPixels - width - dp(8))
        }
        val y = (params.y + params.height / 2 - height / 3).coerceIn(dp(24), max(dp(24), metrics.heightPixels - height - dp(48)))

        val layoutParams = WindowManager.LayoutParams(
            width,
            height,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            this.x = x
            this.y = y
            softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE or
                WindowManager.LayoutParams.SOFT_INPUT_STATE_HIDDEN
        }

        panel.setOnTouchListener { _, event ->
            if (event.action == MotionEvent.ACTION_OUTSIDE) {
                closePanel()
            }
            false
        }

        attachOverlayOwners(panel)

        try {
            windowManager.addView(panel, layoutParams)
            panelView = panel
            panelParams = layoutParams
            scheduleCollapse()
        } catch (error: Exception) {
            CrashReporter.record(this, "overlay-panel", error)
            Toast.makeText(this, "Android blocked the AuraBar card.", Toast.LENGTH_SHORT).show()
        }
    }

    private fun closePanel() {
        handler.removeCallbacks(collapseRunnable)
        val panel = panelView ?: return
        panel.shutdown()
        removeSafely(panel)
        panelView = null
        panelParams = null
        streaming = false
    }

    private fun scheduleCollapse() {
        handler.removeCallbacks(collapseRunnable)

        if (streaming || panelView == null) {
            return
        }

        handler.postDelayed(collapseRunnable, app.settings.autoCollapseSeconds * 1000L)
    }

    private fun removeSafely(view: View) {
        try {
            windowManager.removeView(view)
        } catch (error: Exception) {
            /* The window was already gone. */
        }
    }

    private fun refreshFromSettings() {
        orbView?.let { removeSafely(it) }
        orbView = null
        orbParams = null
        addOrb()

        if (panelView != null) {
            closePanel()
            openPanel("chat")
        }

        mediaWatcher.refresh()
    }

    private fun captureClipboard() {
        if (!app.settings.clipboardHistoryEnabled) {
            return
        }

        try {
            val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            val clip = clipboard.primaryClip ?: return

            if (clip.itemCount == 0) {
                return
            }

            val text = clip.getItemAt(0).coerceToText(this)?.toString().orEmpty()

            if (text.isNotBlank()) {
                app.clips.add(text)
                panelView?.onClipsChanged()
            }
        } catch (error: Exception) {
            /* Android hides the clipboard from background windows. */
        }
    }

    /* ------------------------------------------------------------ panel host */

    override fun onPanelClose() {
        closePanel()
    }

    override fun onOpenSettings() {
        startActivity(
            Intent(this, com.aurabar.android.SettingsActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
    }

    override fun onVoiceRequest() {
        startVoice()
    }

    override fun onPickFile() {
        startActivity(
            Intent(this, MainActivity::class.java)
                .setAction(MainActivity.ACTION_PICK_FILE)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        )
        closePanel()
    }

    override fun onPanelInteraction() {
        scheduleCollapse()
    }

    override fun onStreamingChanged(streaming: Boolean) {
        this.streaming = streaming

        if (streaming) {
            handler.removeCallbacks(collapseRunnable)
        } else {
            scheduleCollapse()
        }
    }

    override fun onMediaAction(action: String) {
        when (action) {
            "toggle" -> mediaWatcher.playPause()
            "next" -> mediaWatcher.next()
            "previous" -> mediaWatcher.previous()
        }
    }

    override fun runCommand(value: String): CommandRunner.CommandResult {
        return commandRunner.run(value)
    }

    /* ---------------------------------------------------------------- speech */

    private fun startVoice() {
        if (ContextCompat.checkSelfPermission(this, android.Manifest.permission.RECORD_AUDIO) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            Toast.makeText(this, "Allow the microphone in AuraBar to use voice.", Toast.LENGTH_SHORT).show()
            startActivity(
                Intent(this, MainActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            )
            return
        }

        val available = try {
            SpeechRecognizer.isRecognitionAvailable(this)
        } catch (error: Exception) {
            false
        }

        if (!available) {
            Toast.makeText(this, "This phone has no speech recognizer.", Toast.LENGTH_SHORT).show()
            return
        }

        try {
            if (speechRecognizer == null) {
                speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this).apply {
                    setRecognitionListener(recognitionListener)
                }
            }
        } catch (error: Exception) {
            CrashReporter.record(this, "speech-setup", error)
            Toast.makeText(this, "Voice is not available right now.", Toast.LENGTH_SHORT).show()
            return
        }

        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        }

        try {
            speechRecognizer?.startListening(intent)
        } catch (error: Exception) {
            CrashReporter.record(this, "speech-start", error)
            Toast.makeText(this, "The microphone is busy.", Toast.LENGTH_SHORT).show()
        }
    }

    private val recognitionListener = object : RecognitionListener {
        override fun onReadyForSpeech(params: android.os.Bundle?) {}
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(rmsdB: Float) {}
        override fun onBufferReceived(buffer: ByteArray?) {}
        override fun onEndOfSpeech() {}

        override fun onError(error: Int) {
            handler.post {
                Toast.makeText(this@OverlayService, "I did not catch that.", Toast.LENGTH_SHORT).show()
            }
        }

        override fun onResults(results: android.os.Bundle?) {
            val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()

            if (text.isBlank()) {
                return
            }

            handler.post {
                if (panelView == null) {
                    openPanel("command")
                }
                panelView?.applyVoiceText(text)
            }
        }

        override fun onPartialResults(partialResults: android.os.Bundle?) {}
        override fun onEvent(eventType: Int, params: android.os.Bundle?) {}
    }

    /* --------------------------------------------------------------- chrome */

    private fun createChannel() {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                getString(R.string.notification_channel),
                NotificationManager.IMPORTANCE_LOW
            )
            channel.setShowBadge(false)
            manager.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): android.app.Notification {
        val open = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_bubble)
            .setContentTitle(getString(R.string.notification_title))
            .setContentText(getString(R.string.notification_text))
            .setContentIntent(open)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    companion object {
        const val ACTION_START = "com.aurabar.android.action.START"
        const val ACTION_STOP = "com.aurabar.android.action.STOP"
        const val ACTION_OPEN_CHAT = "com.aurabar.android.action.OPEN_CHAT"
        const val ACTION_OPEN_SHELF = "com.aurabar.android.action.OPEN_SHELF"
        const val ACTION_REFRESH = "com.aurabar.android.action.REFRESH"
        const val ACTION_REFRESH_SETTINGS = "com.aurabar.android.action.REFRESH_SETTINGS"

        private const val TAG = "AuraBarOverlay"
        private const val CHANNEL_ID = "aurabar_overlay"
        private const val NOTIFICATION_ID = 42

        @Volatile
        var isRunning: Boolean = false
            private set

        fun start(context: Context) {
            ContextCompat.startForegroundService(
                context,
                Intent(context, OverlayService::class.java).setAction(ACTION_START)
            )
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, OverlayService::class.java))
        }

        fun open(context: Context, action: String) {
            ContextCompat.startForegroundService(
                context,
                Intent(context, OverlayService::class.java).setAction(action)
            )
        }

        fun refresh(context: Context, action: String = ACTION_REFRESH) {
            if (!isRunning) {
                return
            }

            context.startService(Intent(context, OverlayService::class.java).setAction(action))
        }
    }
}
