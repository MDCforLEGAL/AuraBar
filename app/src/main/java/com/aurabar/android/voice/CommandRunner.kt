package com.aurabar.android.voice

import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.net.Uri
import android.provider.Settings
import com.aurabar.android.media.MediaWatcher

class CommandRunner(
    private val context: Context,
    private val mediaWatcher: MediaWatcher
) {

    data class CommandResult(
        val message: String,
        val mood: String = MOOD_HAPPY
    ) {
        companion object {
            const val MOOD_HAPPY = "happy"
            const val MOOD_THINKING = "thinking"
            const val MOOD_SAD = "sad"
        }
    }

    fun run(raw: String): CommandResult {
        val text = raw.trim()

        if (text.isEmpty()) {
            return CommandResult("Say or type a command, for example “open YouTube”.", CommandResult.MOOD_SAD)
        }

        val lower = text.lowercase()

        when {
            lower == "play" || lower == "resume" || lower.contains("play music") -> {
                mediaWatcher.playPause()
                return CommandResult("Playing.", CommandResult.MOOD_HAPPY)
            }

            lower == "pause" || lower == "stop music" -> {
                mediaWatcher.playPause()
                return CommandResult("Paused.", CommandResult.MOOD_HAPPY)
            }

            lower == "next" || lower == "next track" || lower == "skip" -> {
                mediaWatcher.next()
                return CommandResult("Next track.", CommandResult.MOOD_HAPPY)
            }

            lower == "previous" || lower == "previous track" || lower == "back track" -> {
                mediaWatcher.previous()
                return CommandResult("Previous track.", CommandResult.MOOD_HAPPY)
            }

            lower.startsWith("volume up") || lower == "louder" -> {
                changeVolume(AudioManager.ADJUST_RAISE)
                return CommandResult("Volume up.", CommandResult.MOOD_HAPPY)
            }

            lower.startsWith("volume down") || lower == "quieter" -> {
                changeVolume(AudioManager.ADJUST_LOWER)
                return CommandResult("Volume down.", CommandResult.MOOD_HAPPY)
            }

            lower.startsWith("mute") -> {
                changeVolume(AudioManager.ADJUST_MUTE)
                return CommandResult("Muted.", CommandResult.MOOD_HAPPY)
            }

            lower.startsWith("unmute") -> {
                changeVolume(AudioManager.ADJUST_UNMUTE)
                return CommandResult("Sound back on.", CommandResult.MOOD_HAPPY)
            }

            lower.contains("wi-fi") || lower.contains("wifi") -> {
                openSettings(Settings.ACTION_WIFI_SETTINGS)
                return CommandResult("Opening Wi-Fi settings.", CommandResult.MOOD_HAPPY)
            }

            lower.contains("bluetooth") -> {
                openSettings(Settings.ACTION_BLUETOOTH_SETTINGS)
                return CommandResult("Opening Bluetooth settings.", CommandResult.MOOD_HAPPY)
            }

            lower == "settings" || lower == "open settings" -> {
                openSettings(Settings.ACTION_SETTINGS)
                return CommandResult("Opening settings.", CommandResult.MOOD_HAPPY)
            }

            lower.startsWith("search ") -> {
                return search(text.removePrefix("search ").trim())
            }

            lower.startsWith("google ") -> {
                return search(text.removePrefix("google ").trim())
            }

            lower.startsWith("youtube ") -> {
                return openYouTube(text.removePrefix("youtube ").trim())
            }

            lower.startsWith("open ") || lower.startsWith("launch ") || lower.startsWith("start ") -> {
                val name = text.substringAfter(' ').trim()
                return openApp(name)
            }

            lower.contains("search for ") -> {
                return search(text.substringAfter("search for ").trim())
            }
        }

        return openApp(text)
    }

    private fun openApp(name: String): CommandResult {
        if (name.isBlank()) {
            return CommandResult("Which app should I open?", CommandResult.MOOD_SAD)
        }

        val wanted = name.lowercase()
        val launchIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val apps = context.packageManager
            .queryIntentActivities(launchIntent, 0)
            .mapNotNull { info ->
                val label = info.loadLabel(context.packageManager).toString()
                if (info.activityInfo.packageName == context.packageName) null else label to info
            }

        val match = apps.firstOrNull { it.first.equals(name, ignoreCase = true) }
            ?: apps.firstOrNull { it.first.lowercase().startsWith(wanted) }
            ?: apps.firstOrNull { it.first.lowercase().contains(wanted) }

        if (match == null) {
            return search(name)
        }

        val intent = context.packageManager.getLaunchIntentForPackage(match.second.activityInfo.packageName)

        if (intent == null) {
            return CommandResult("I found ${match.first}, but it cannot open directly.", CommandResult.MOOD_SAD)
        }

        return try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            CommandResult("Opening ${match.first}.", CommandResult.MOOD_HAPPY)
        } catch (error: Exception) {
            CommandResult("Android blocked ${match.first}.", CommandResult.MOOD_SAD)
        }
    }

    private fun search(query: String): CommandResult {
        if (query.isBlank()) {
            return CommandResult("What should I search for?", CommandResult.MOOD_SAD)
        }

        return try {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/search?q=" + Uri.encode(query)))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            CommandResult("Searching for “$query”.", CommandResult.MOOD_THINKING)
        } catch (error: Exception) {
            CommandResult("No browser answered.", CommandResult.MOOD_SAD)
        }
    }

    private fun openYouTube(query: String): CommandResult {
        if (query.isBlank()) {
            return CommandResult("What should I play on YouTube?", CommandResult.MOOD_SAD)
        }

        return try {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/results?search_query=" + Uri.encode(query)))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            CommandResult("Looking for “$query” on YouTube.", CommandResult.MOOD_THINKING)
        } catch (error: Exception) {
            CommandResult("No app answered for YouTube.", CommandResult.MOOD_SAD)
        }
    }

    private fun changeVolume(direction: Int) {
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, direction, AudioManager.FLAG_SHOW_UI)
    }

    private fun openSettings(action: String) {
        try {
            context.startActivity(Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (error: Exception) {
            context.startActivity(Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }
}
