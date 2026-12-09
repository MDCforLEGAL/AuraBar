package com.aurabar.android

import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Divider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.aurabar.android.data.AiEndpoint
import com.aurabar.android.data.AppThemeMode
import com.aurabar.android.data.LiquidPreset
import com.aurabar.android.media.MediaNotificationListener
import com.aurabar.android.service.OverlayService
import com.aurabar.android.update.AppUpdater

class SettingsActivity : ComponentActivity() {

    private var tick by mutableIntStateOf(0)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val app = AuraBarApp.from(this)

        setContent {
            AuraBarTheme {
                SettingsScreen(
                    app = app,
                    tick = tick,
                    onClose = { finish() },
                    onChanged = {
                        tick++
                        OverlayService.refresh(this, OverlayService.ACTION_REFRESH_SETTINGS)
                    }
                )
            }
        }
    }

    override fun onResume() {
        super.onResume()
        tick++
    }
}

@Composable
internal fun AuraBarTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = NeonBlue,
            onPrimary = Color(0xFF04101F),
            background = Color.Black,
            surface = Color(0xFF0B0B0D),
            onSurface = Color(0xFFF4F6FA),
            onSurfaceVariant = Color(0xFF98A2B3)
        ),
        content = content
    )
}

@Composable
private fun SettingsScreen(
    app: AuraBarApp,
    tick: Int,
    onClose: () -> Unit,
    onChanged: () -> Unit
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val settings = app.settings

    var theme by remember(tick) { mutableStateOf(settings.theme) }
    var liquidPreset by remember(tick) { mutableStateOf(settings.liquidPreset) }
    var bubbleSize by remember(tick) { mutableStateOf(settings.bubbleSizeDp.toFloat()) }
    var collapse by remember(tick) { mutableStateOf(settings.autoCollapseSeconds.toFloat()) }
    var endpoints by remember(tick) { mutableStateOf(settings.endpoints()) }
    var activeId by remember(tick) { mutableStateOf(settings.activeEndpoint()?.id.orEmpty()) }
    var editing by remember { mutableStateOf<AiEndpoint?>(null) }
    var creating by remember { mutableStateOf(false) }

    var updateStatus by remember { mutableStateOf("") }
    var updates by remember { mutableStateOf<List<AppUpdater.ApkRelease>>(emptyList()) }
    var checking by remember { mutableStateOf(false) }
    val updater = remember { AppUpdater(context) }

    val overlayAllowed = Settings.canDrawOverlays(context)
    val listenerAllowed = remember(tick) {
        try {
            val manager = context.getSystemService(android.app.NotificationManager::class.java)
            manager.isNotificationListenerAccessGranted(ComponentName(context, MediaNotificationListener::class.java))
        } catch (error: Exception) {
            false
        }
    }

    Surface(modifier = Modifier.fillMaxSize(), color = Color.Black) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .windowInsetsPadding(WindowInsets.systemBars)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 16.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("AuraBar", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = Color.White)
                Spacer(Modifier.width(10.dp))
                Text("Android", fontSize = 11.sp, color = NeonBlue)
                Spacer(Modifier.weight(1f))
                TextButton(onClick = onClose) {
                    Text("Close", color = Color(0xFF98A2B3))
                }
            }

            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 18.dp)
            ) {
                Text(
                    "Settings",
                    fontSize = 28.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color.White
                )
                Text(
                    "Neo floats over your apps. Everything is stored on this phone.",
                    fontSize = 12.sp,
                    color = Color(0xFF98A2B3),
                    modifier = Modifier.padding(top = 4.dp, bottom = 16.dp)
                )

                SectionCard("Appearance") {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        ThemeChoice("Pure OLED", theme == AppThemeMode.PURE_OLED, Modifier.weight(1f)) {
                            theme = AppThemeMode.PURE_OLED
                            settings.theme = theme
                            onChanged()
                        }
                        ThemeChoice("Smoked glass", theme == AppThemeMode.SMOKED_GLASS, Modifier.weight(1f)) {
                            theme = AppThemeMode.SMOKED_GLASS
                            settings.theme = theme
                            onChanged()
                        }
                        ThemeChoice("Clean Liquid", theme == AppThemeMode.CLEAN_LIQUID, Modifier.weight(1f)) {
                            theme = AppThemeMode.CLEAN_LIQUID
                            settings.theme = theme
                            onChanged()
                        }
                    }

                    if (theme == AppThemeMode.CLEAN_LIQUID) {
                        Spacer(Modifier.height(12.dp))
                        Text(
                            "Liquid preset",
                            fontSize = 10.sp,
                            color = Color(0xFF98A2B3)
                        )
                        Spacer(Modifier.height(6.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            ThemeChoice("Hydro Drop", liquidPreset == LiquidPreset.HYDRO, Modifier.weight(1f)) {
                                liquidPreset = LiquidPreset.HYDRO
                                settings.liquidPreset = liquidPreset
                                onChanged()
                            }
                            ThemeChoice("Prism Lens", liquidPreset == LiquidPreset.PRISM, Modifier.weight(1f)) {
                                liquidPreset = LiquidPreset.PRISM
                                settings.liquidPreset = liquidPreset
                                onChanged()
                            }
                            ThemeChoice("Velvet", liquidPreset == LiquidPreset.VELVET, Modifier.weight(1f)) {
                                liquidPreset = LiquidPreset.VELVET
                                settings.liquidPreset = liquidPreset
                                onChanged()
                            }
                        }
                    }

                    Spacer(Modifier.height(16.dp))

                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("Bubble size", fontSize = 12.sp, color = Color(0xFF98A2B3))
                        Spacer(Modifier.weight(1f))
                        Text("${bubbleSize.toInt()} dp", fontSize = 12.sp, color = Color.White)
                    }

                    Slider(
                        value = bubbleSize,
                        onValueChange = { bubbleSize = it },
                        onValueChangeFinished = {
                            settings.bubbleSizeDp = bubbleSize.toInt()
                            onChanged()
                        },
                        valueRange = SettingsRepositoryLimits.MIN_BUBBLE.toFloat()..SettingsRepositoryLimits.MAX_BUBBLE.toFloat()
                    )
                }

                SectionCard("Behaviour") {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Auto-collapse delay", fontSize = 13.sp, color = Color.White)
                            Text("The card closes after this many quiet seconds.", fontSize = 10.sp, color = Color(0xFF98A2B3))
                        }
                        Text("${collapse.toInt()} s", fontSize = 12.sp, color = NeonBlue)
                    }

                    Slider(
                        value = collapse,
                        onValueChange = { collapse = it },
                        onValueChangeFinished = {
                            settings.autoCollapseSeconds = collapse.toInt()
                            onChanged()
                        },
                        valueRange = SettingsRepositoryLimits.MIN_COLLAPSE.toFloat()..SettingsRepositoryLimits.MAX_COLLAPSE.toFloat(),
                        steps = SettingsRepositoryLimits.MAX_COLLAPSE - SettingsRepositoryLimits.MIN_COLLAPSE - 1
                    )

                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Clipboard history", fontSize = 13.sp, color = Color.White)
                            Text("Keep the last 20 copied texts for one-tap reuse.", fontSize = 10.sp, color = Color(0xFF98A2B3))
                        }
                        Switch(
                            checked = settings.clipboardHistoryEnabled,
                            onCheckedChange = {
                                settings.clipboardHistoryEnabled = it
                                onChanged()
                            }
                        )
                    }

                    Spacer(Modifier.height(8.dp))

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = {
                                if (OverlayService.isRunning) {
                                    OverlayService.stop(context)
                                    updateStatus = "Neo is hidden."
                                } else {
                                    OverlayService.start(context)
                                    updateStatus = "Neo is floating."
                                }
                                onChanged()
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(if (OverlayService.isRunning) "Stop bubble" else "Start bubble")
                        }
                        OutlinedButton(
                            onClick = {
                                if (overlayAllowed) {
                                    OverlayService.start(context)
                                    updateStatus = "Neo is floating."
                                } else {
                                    context.startActivity(
                                        Intent(
                                            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                            Uri.parse("package:" + context.packageName)
                                        )
                                    )
                                }
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("Float over apps")
                        }
                    }
                }

                SectionCard("Permissions") {
                    PermissionRow(
                        title = "Display over other apps",
                        granted = overlayAllowed,
                        action = "Allow"
                    ) {
                        context.startActivity(
                            Intent(
                                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                Uri.parse("package:" + context.packageName)
                            )
                        )
                    }

                    Divider(color = Color(0xFF1B1B1F), modifier = Modifier.padding(vertical = 10.dp))

                    PermissionRow(
                        title = "Media and notification access",
                        granted = listenerAllowed,
                        action = "Allow"
                    ) {
                        context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                    }
                }

                SectionCard("AI providers") {
                    Text(
                        "Bring your own key. Any OpenAI-compatible endpoint or Anthropic endpoint works.",
                        fontSize = 10.sp,
                        color = Color(0xFF98A2B3),
                        modifier = Modifier.padding(bottom = 10.dp)
                    )

                    endpoints.forEach { endpoint ->
                        EndpointRow(
                            endpoint = endpoint,
                            active = endpoint.id == activeId,
                            onSelect = {
                                settings.activeEndpointId = endpoint.id
                                activeId = endpoint.id
                                onChanged()
                            },
                            onEdit = { editing = endpoint },
                            onDelete = {
                                settings.deleteEndpoint(endpoint.id)
                                endpoints = settings.endpoints()
                                activeId = settings.activeEndpoint()?.id.orEmpty()
                                onChanged()
                            }
                        )
                    }

                    Spacer(Modifier.height(8.dp))

                    Button(
                        onClick = { creating = true },
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Color(0xFF151518),
                            contentColor = NeonBlue
                        )
                    ) {
                        Text("Add a custom endpoint")
                    }
                }

                SectionCard("Updates") {
                    Text(
                        "AuraBar checks GitHub Releases for the newest .apk and installs it here.",
                        fontSize = 10.sp,
                        color = Color(0xFF98A2B3)
                    )

                    Spacer(Modifier.height(8.dp))

                    Button(
                        onClick = {
                            checking = true
                            updateStatus = "Checking GitHub…"
                            updates = emptyList()
                            updater.check { list, error ->
                                checking = false

                                if (error != null) {
                                    updateStatus = error
                                    return@check
                                }

                                updates = list.orEmpty()
                                updateStatus = if (updates.isEmpty()) {
                                    "No Android build is published yet."
                                } else {
                                    updates.size.toString() + " APK builds found."
                                }
                            }
                        },
                        enabled = !checking,
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = NeonBlue,
                            contentColor = Color(0xFF04101F)
                        )
                    ) {
                        Text(if (checking) "Checking…" else "Check for updates")
                    }

                    if (updateStatus.isNotBlank()) {
                        Text(
                            updateStatus,
                            fontSize = 10.sp,
                            color = Color(0xFF98A2B3),
                            modifier = Modifier.padding(top = 8.dp)
                        )
                    }

                    updates.forEach { release ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = 10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(release.tag, fontSize = 12.sp, color = Color.White)
                                Text(
                                    release.assetName,
                                    fontSize = 9.sp,
                                    color = Color(0xFF98A2B3),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            TextButton(onClick = {
                                updater.download(
                                    release,
                                    onStarted = { updateStatus = it },
                                    onFailed = { updateStatus = it }
                                )
                            }) {
                                Text("Install", color = NeonBlue)
                            }
                        }
                    }
                }

                Text(
                    "AuraBar 0.1.1 · MIT · no telemetry · " + app.settings.bubbleEdge + " dock",
                    fontSize = 9.sp,
                    color = Color(0xFF5C6472),
                    modifier = Modifier.padding(vertical = 24.dp)
                )
            }
        }
    }

    if (editing != null || creating) {
        EndpointDialog(
            endpoint = editing,
            onDismiss = {
                editing = null
                creating = false
            },
            onSave = { endpoint ->
                settings.upsertEndpoint(endpoint)
                endpoints = settings.endpoints()
                activeId = settings.activeEndpoint()?.id.orEmpty()
                editing = null
                creating = false
                onChanged()
            }
        )
    }
}

@Composable
private fun SectionCard(title: String, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(bottom = 12.dp)
            .background(Color(0xFF0B0B0D), RoundedCornerShape(18.dp))
            .padding(16.dp)
    ) {
        Text(
            title.uppercase(),
            fontSize = 9.sp,
            fontWeight = FontWeight.Medium,
            color = NeonBlue,
            modifier = Modifier.padding(bottom = 10.dp)
        )
        content()
    }
}

@Composable
private fun ThemeChoice(label: String, active: Boolean, modifier: Modifier, onClick: () -> Unit) {
    Box(
        modifier = modifier
            .background(
                if (active) NeonBlue else Color(0xFF151518),
                RoundedCornerShape(999.dp)
            )
            .clickable { onClick() }
            .padding(vertical = 10.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            label,
            fontSize = 11.sp,
            color = if (active) Color(0xFF04101F) else Color(0xFF98A2B3),
            fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal
        )
    }
}

@Composable
private fun PermissionRow(title: String, granted: Boolean, action: String, onClick: () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(title, fontSize = 12.sp, color = Color.White)
            Text(
                if (granted) "Allowed" else "Not allowed",
                fontSize = 9.sp,
                color = if (granted) Color(0xFF4ADE80) else Color(0xFFF87171)
            )
        }

        if (!granted) {
            TextButton(onClick = onClick) {
                Text(action, color = NeonBlue)
            }
        }
    }
}

@Composable
private fun EndpointRow(
    endpoint: AiEndpoint,
    active: Boolean,
    onSelect: () -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(bottom = 8.dp)
            .background(
                if (active) Color(0xFF101C2A) else Color(0xFF121216),
                RoundedCornerShape(14.dp)
            )
            .clickable { onSelect() }
            .padding(12.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(endpoint.name, fontSize = 13.sp, color = Color.White, fontWeight = FontWeight.Medium)
                    if (active) {
                        Spacer(Modifier.width(8.dp))
                        Text("ACTIVE", fontSize = 8.sp, color = NeonBlue)
                    }
                }
                Text(
                    endpoint.model + " · " + if (endpoint.isAnthropic) "Anthropic" else "OpenAI",
                    fontSize = 9.sp,
                    color = Color(0xFF98A2B3)
                )
                Text(
                    if (endpoint.apiKey.isBlank()) "No API key" else "Key saved",
                    fontSize = 9.sp,
                    color = if (endpoint.apiKey.isBlank()) Color(0xFFF87171) else Color(0xFF4ADE80)
                )
            }

            TextButton(onClick = onEdit) { Text("Edit", color = NeonBlue, fontSize = 10.sp) }
            TextButton(onClick = onDelete) { Text("Delete", color = Color(0xFF6B7280), fontSize = 10.sp) }
        }

        Text(
            endpoint.baseUrl,
            fontSize = 8.5.sp,
            color = Color(0xFF5C6472),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
private fun EndpointDialog(
    endpoint: AiEndpoint?,
    onDismiss: () -> Unit,
    onSave: (AiEndpoint) -> Unit
) {
    var name by remember { mutableStateOf(endpoint?.name.orEmpty()) }
    var baseUrl by remember { mutableStateOf(endpoint?.baseUrl ?: "https://") }
    var model by remember { mutableStateOf(endpoint?.model.orEmpty()) }
    var apiKey by remember { mutableStateOf(endpoint?.apiKey.orEmpty()) }
    var anthropic by remember { mutableStateOf(endpoint?.isAnthropic == true) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Color(0xFF0E0E11),
        title = {
            Text(
                if (endpoint == null) "New endpoint" else "Edit " + endpoint.name,
                color = Color.White,
                fontSize = 17.sp
            )
        },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                Field("Display name", name) { name = it }
                Field("Base URL", baseUrl) { baseUrl = it }
                Field("Model ID", model) { model = it }
                Field("API key", apiKey, secret = true) { apiKey = it }

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    ThemeChoice("OpenAI style", !anthropic, Modifier.weight(1f)) { anthropic = false }
                    ThemeChoice("Anthropic", anthropic, Modifier.weight(1f)) { anthropic = true }
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = {
                    if (name.isBlank() || baseUrl.isBlank() || model.isBlank()) {
                        return@TextButton
                    }

                    onSave(
                        AiEndpoint(
                            id = endpoint?.id.orEmpty(),
                            name = name.trim(),
                            baseUrl = baseUrl.trim(),
                            apiKey = apiKey.trim(),
                            model = model.trim(),
                            kind = if (anthropic) AiEndpoint.KIND_ANTHROPIC else AiEndpoint.KIND_OPENAI
                        )
                    )
                }
            ) {
                Text("Save", color = NeonBlue)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel", color = Color(0xFF98A2B3))
            }
        }
    )
}

@Composable
private fun Field(label: String, value: String, secret: Boolean = false, onChange: (String) -> Unit) {
    OutlinedTextField(
        value = value,
        onValueChange = onChange,
        label = { Text(label, fontSize = 11.sp) },
        singleLine = true,
        visualTransformation = if (secret) PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 4.dp)
    )
}

private val NeonBlue = Color(0xFF7CC4FF)

private object SettingsRepositoryLimits {
    const val MIN_BUBBLE = 48
    const val MAX_BUBBLE = 84
    const val MIN_COLLAPSE = 2
    const val MAX_COLLAPSE = 15
}
