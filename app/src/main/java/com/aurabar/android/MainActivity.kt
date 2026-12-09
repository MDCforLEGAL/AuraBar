package com.aurabar.android

import android.Manifest
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.core.content.IntentCompat
import com.aurabar.android.media.MediaNotificationListener
import com.aurabar.android.service.OverlayService
import com.aurabar.android.util.CrashReporter

class MainActivity : ComponentActivity() {

    private lateinit var app: AuraBarApp
    private var tick by mutableIntStateOf(0)

    private val micPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) {
        tick++
    }

    private val notificationPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) {
        tick++
    }

    private val pickFile = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            importUri(uri)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        app = AuraBarApp.from(this)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
        }

        if (intent?.action == ACTION_PICK_FILE) {
            pickFile.launch(arrayOf("*/*"))
        } else {
            handleShare(intent)
        }

        setContent {
            AuraBarTheme {
                SetupScreen(
                    app = app,
                    tick = tick,
                    onRequestMic = { micPermission.launch(Manifest.permission.RECORD_AUDIO) },
                    onPickFile = { pickFile.launch(arrayOf("*/*")) },
                    onTicked = { tick++ }
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)

        if (intent.action == ACTION_PICK_FILE) {
            pickFile.launch(arrayOf("*/*"))
            return
        }

        handleShare(intent)
        tick++
    }

    override fun onResume() {
        super.onResume()
        tick++
    }

    private fun handleShare(intent: Intent?) {
        if (intent == null) {
            return
        }

        when (intent.action) {
            Intent.ACTION_SEND -> {
                val text = intent.getStringExtra(Intent.EXTRA_TEXT)

                if (!text.isNullOrBlank()) {
                    app.clips.add(text)
                    Toast.makeText(this, "Saved to AuraBar clips.", Toast.LENGTH_SHORT).show()

                    if (Settings.canDrawOverlays(this) && OverlayService.isRunning) {
                        OverlayService.open(this, OverlayService.ACTION_OPEN_CHAT)
                    }
                }

                val uri = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)

                if (uri != null) {
                    importUri(uri)
                }
            }

            Intent.ACTION_SEND_MULTIPLE -> {
                val uris = IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)

                uris?.forEach { uri ->
                    importUri(uri)
                }
            }
        }
    }

    private fun importUri(uri: Uri) {
        val item = app.shelf.import(uri)

        if (item == null) {
            Toast.makeText(this, "AuraBar could not read that file.", Toast.LENGTH_SHORT).show()
            return
        }

        Toast.makeText(this, item.name + " is on the shelf.", Toast.LENGTH_SHORT).show()

        if (Settings.canDrawOverlays(this)) {
            if (OverlayService.isRunning) {
                OverlayService.refresh(this)
                OverlayService.open(this, OverlayService.ACTION_OPEN_SHELF)
            } else {
                OverlayService.open(this, OverlayService.ACTION_OPEN_SHELF)
            }
        }
    }

    companion object {
        const val ACTION_PICK_FILE = "com.aurabar.android.action.PICK_FILE"
    }
}

@Composable
private fun SetupScreen(
    app: AuraBarApp,
    tick: Int,
    onRequestMic: () -> Unit,
    onPickFile: () -> Unit,
    onTicked: () -> Unit
) {
    val context = LocalContext.current
    val overlayAllowed = remember(tick) { Settings.canDrawOverlays(context) }
    val micAllowed = remember(tick) {
        ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED
    }
    val mediaAllowed = remember(tick) {
        try {
            val manager = context.getSystemService(NotificationManager::class.java)
            manager.isNotificationListenerAccessGranted(ComponentName(context, MediaNotificationListener::class.java))
        } catch (error: Exception) {
            false
        }
    }
    val running = remember(tick) { OverlayService.isRunning }
    var crash by remember(tick) { mutableStateOf(CrashReporter.last(context)) }

    Surface(modifier = Modifier.fillMaxSize(), color = Color.Black) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .windowInsetsPadding(WindowInsets.systemBars)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 22.dp)
        ) {
            Spacer(Modifier.height(28.dp))

            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier
                        .size(74.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(
                            Brush.radialGradient(
                                colors = listOf(
                                    Color(0xFFE3F2FF),
                                    Color(0xFF7CC4FF),
                                    Color(0xFF3B82F6),
                                    Color(0xFF1D4ED8)
                                )
                            )
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                        Box(
                            Modifier
                                .size(width = 8.dp, height = 16.dp)
                                .clip(RoundedCornerShape(999.dp))
                                .background(Color(0xFF07101C))
                        )
                        Box(
                            Modifier
                                .size(width = 8.dp, height = 16.dp)
                                .clip(RoundedCornerShape(999.dp))
                                .background(Color(0xFF07101C))
                        )
                    }
                }

                Spacer(Modifier.width(14.dp))

                Column {
                    Text("AuraBar", fontSize = 30.sp, fontWeight = FontWeight.Bold, color = Color.White)
                    Text("Neo floats on Android", fontSize = 12.sp, color = Color(0xFF7CC4FF))
                }
            }

            Spacer(Modifier.height(22.dp))

            Text(
                "A blue orb that lives over every app. Tap it for chat, files, clips, music and voice commands. Drag it anywhere; it springs to the nearest edge.",
                fontSize = 13.sp,
                color = Color(0xFF98A2B3),
                lineHeight = 20.sp
            )

            if (crash != null) {
                Spacer(Modifier.height(16.dp))

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Color(0xFF2A1113), RoundedCornerShape(16.dp))
                        .padding(14.dp)
                ) {
                    Text(
                        "AuraBar hit a problem",
                        fontSize = 12.sp,
                        color = Color(0xFFFCA5A5),
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        crash!!.summary,
                        fontSize = 10.sp,
                        color = Color(0xFFFECACA),
                        modifier = Modifier.padding(top = 3.dp)
                    )
                    Text(
                        crash!!.trace.lines().take(6).joinToString("\n"),
                        fontSize = 8.5.sp,
                        lineHeight = 12.sp,
                        fontFamily = FontFamily.Monospace,
                        color = Color(0xFF9CA3AF),
                        modifier = Modifier.padding(top = 8.dp)
                    )
                    Text(
                        crash!!.source,
                        fontSize = 8.sp,
                        color = Color(0xFF6B7280),
                        modifier = Modifier.padding(top = 6.dp)
                    )
                    TextButton(
                        onClick = {
                            CrashReporter.clear(context)
                            crash = null
                        },
                        modifier = Modifier.align(Alignment.End)
                    ) {
                        Text("Dismiss", fontSize = 10.sp, color = Color(0xFFFCA5A5))
                    }
                }
            }

            Spacer(Modifier.height(24.dp))

            Text("SETUP", fontSize = 9.sp, color = Color(0xFF7CC4FF), fontWeight = FontWeight.Medium)
            Spacer(Modifier.height(8.dp))

            PermissionCard(
                title = "Display over other apps",
                detail = "Lets Neo float above every screen.",
                granted = overlayAllowed
            ) {
                context.startActivity(
                    Intent(
                        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + context.packageName)
                    )
                )
            }

            Spacer(Modifier.height(8.dp))

            PermissionCard(
                title = "Media and notification access",
                detail = "Shows playback controls only while music is playing.",
                granted = mediaAllowed
            ) {
                context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
            }

            Spacer(Modifier.height(8.dp))

            PermissionCard(
                title = "Microphone",
                detail = "For voice commands such as “open YouTube”.",
                granted = micAllowed,
                actionLabel = "Allow"
            ) {
                if (micAllowed) {
                    Toast.makeText(context, "Microphone is ready.", Toast.LENGTH_SHORT).show()
                } else {
                    onRequestMic()
                }
            }

            Spacer(Modifier.height(22.dp))

            Button(
                onClick = {
                    if (!overlayAllowed) {
                        context.startActivity(
                            Intent(
                                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                Uri.parse("package:" + context.packageName)
                            )
                        )
                        return@Button
                    }

                    try {
                        if (OverlayService.isRunning) {
                            OverlayService.stop(context)
                            Toast.makeText(context, "Neo is hidden.", Toast.LENGTH_SHORT).show()
                        } else {
                            OverlayService.start(context)
                            Toast.makeText(context, "Neo is floating. Drag it anywhere.", Toast.LENGTH_LONG).show()
                        }
                    } catch (error: Exception) {
                        CrashReporter.record(context, "overlay-start", error)
                        Toast.makeText(
                            context,
                            "AuraBar could not start. The error card shows why.",
                            Toast.LENGTH_LONG
                        ).show()
                    }

                    onTicked()
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp),
                shape = RoundedCornerShape(999.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = Color(0xFF7CC4FF),
                    contentColor = Color(0xFF04101F)
                )
            ) {
                Text(
                    if (running) "Stop Neo" else "Start Neo",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.SemiBold
                )
            }

            Spacer(Modifier.height(10.dp))

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = {
                        context.startActivity(Intent(context, SettingsActivity::class.java))
                    },
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(999.dp)
                ) {
                    Text("Settings", fontSize = 12.sp)
                }

                OutlinedButton(
                    onClick = onPickFile,
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(999.dp)
                ) {
                    Text("Add a file", fontSize = 12.sp)
                }
            }

            Spacer(Modifier.height(26.dp))

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Color(0xFF0B0B0D), RoundedCornerShape(18.dp))
                    .padding(16.dp)
            ) {
                Text("WHAT NEO DOES", fontSize = 9.sp, color = Color(0xFF7CC4FF), fontWeight = FontWeight.Medium)
                Spacer(Modifier.height(9.dp))
                FeatureLine("Chat with any BYOK endpoint and keep the history.")
                FeatureLine("Receive shared files, then share them out or ask AI.")
                FeatureLine("Hold copied text with one-tap copy and send-to-AI.")
                FeatureLine("Show media controls only while something plays.")
                FeatureLine("Open apps, search the web and change volume by voice.")
            }

            Spacer(Modifier.height(18.dp))

            Text(
                "AuraBar 0.1.0 for Android · MIT · no telemetry",
                fontSize = 9.sp,
                color = Color(0xFF5C6472),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 30.dp),
                textAlign = TextAlign.Center
            )
        }
    }
}

@Composable
private fun PermissionCard(
    title: String,
    detail: String,
    granted: Boolean,
    actionLabel: String = "Allow",
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(Color(0xFF0B0B0D), RoundedCornerShape(16.dp))
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, fontSize = 12.sp, color = Color.White, fontWeight = FontWeight.Medium)
            Text(detail, fontSize = 9.5.sp, color = Color(0xFF98A2B3))
            Text(
                if (granted) "Ready" else "Needs permission",
                fontSize = 9.sp,
                color = if (granted) Color(0xFF4ADE80) else Color(0xFFF87171),
                modifier = Modifier.padding(top = 3.dp)
            )
        }

        if (!granted) {
            TextButton(onClick = onClick) {
                Text(actionLabel, fontSize = 10.sp, color = Color(0xFF7CC4FF))
            }
        }
    }
}

@Composable
private fun FeatureLine(text: String) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 3.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            Modifier
                .size(5.dp)
                .clip(RoundedCornerShape(999.dp))
                .background(Color(0xFF7CC4FF))
        )
        Spacer(Modifier.width(8.dp))
        Text(text, fontSize = 10.5.sp, color = Color(0xFFB7C0CD), lineHeight = 15.sp)
    }
}
