package com.aurabar.android.data

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import org.json.JSONArray

class ClipStore(context: Context) {

    private val appContext = context.applicationContext
    private val prefs = appContext.getSharedPreferences("aurabar_clips", Context.MODE_PRIVATE)
    private val entries = mutableListOf<String>()

    init {
        load()
    }

    fun all(): List<String> = entries.toList()

    fun add(text: String) {
        val clean = text.trim()

        if (clean.isEmpty()) {
            return
        }

        entries.remove(clean)
        entries.add(0, clean)

        while (entries.size > MAX_ENTRIES) {
            entries.removeAt(entries.lastIndex)
        }

        persist()
    }

    fun copyToClipboard(text: String) {
        val manager = appContext.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        manager.setPrimaryClip(ClipData.newPlainText("AuraBar", text))
        add(text)
    }

    fun remove(text: String) {
        entries.remove(text)
        persist()
    }

    fun clear() {
        entries.clear()
        persist()
    }

    private fun load() {
        val raw = prefs.getString(KEY, null) ?: return

        try {
            val array = JSONArray(raw)
            for (index in 0 until array.length()) {
                entries.add(array.getString(index))
            }
        } catch (error: Exception) {
            entries.clear()
        }
    }

    private fun persist() {
        val array = JSONArray()
        entries.forEach { array.put(it) }
        prefs.edit().putString(KEY, array.toString()).apply()
    }

    companion object {
        private const val KEY = "entries"
        private const val MAX_ENTRIES = 20
    }
}
