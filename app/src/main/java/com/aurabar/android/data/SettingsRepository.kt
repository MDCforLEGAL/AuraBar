package com.aurabar.android.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

class SettingsRepository(context: Context) {

    private val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    var theme: String
        get() = prefs.getString(KEY_THEME, AppThemeMode.PURE_OLED) ?: AppThemeMode.PURE_OLED
        set(value) = prefs.edit().putString(KEY_THEME, value).apply()

    var liquidPreset: String
        get() = LiquidPreset.normalized(prefs.getString(KEY_LIQUID_PRESET, LiquidPreset.HYDRO))
        set(value) = prefs.edit().putString(KEY_LIQUID_PRESET, LiquidPreset.normalized(value)).apply()

    var bubbleSizeDp: Int
        get() = prefs.getInt(KEY_BUBBLE_SIZE, DEFAULT_BUBBLE_SIZE).coerceIn(MIN_BUBBLE_SIZE, MAX_BUBBLE_SIZE)
        set(value) = prefs.edit().putInt(KEY_BUBBLE_SIZE, value.coerceIn(MIN_BUBBLE_SIZE, MAX_BUBBLE_SIZE)).apply()

    var autoCollapseSeconds: Int
        get() = prefs.getInt(KEY_COLLAPSE, DEFAULT_COLLAPSE).coerceIn(MIN_COLLAPSE, MAX_COLLAPSE)
        set(value) = prefs.edit().putInt(KEY_COLLAPSE, value.coerceIn(MIN_COLLAPSE, MAX_COLLAPSE)).apply()

    var bubbleYRatio: Float
        get() = prefs.getFloat(KEY_BUBBLE_Y, 0.52f).coerceIn(0.08f, 0.86f)
        set(value) = prefs.edit().putFloat(KEY_BUBBLE_Y, value.coerceIn(0.08f, 0.86f)).apply()

    var bubbleEdge: String
        get() = prefs.getString(KEY_BUBBLE_EDGE, "right") ?: "right"
        set(value) = prefs.edit().putString(KEY_BUBBLE_EDGE, value).apply()

    var activeEndpointId: String
        get() = prefs.getString(KEY_ACTIVE, "") ?: ""
        set(value) = prefs.edit().putString(KEY_ACTIVE, value).apply()

    var clipboardHistoryEnabled: Boolean
        get() = prefs.getBoolean(KEY_CLIP, true)
        set(value) = prefs.edit().putBoolean(KEY_CLIP, value).apply()

    fun endpoints(): MutableList<AiEndpoint> {
        val raw = prefs.getString(KEY_ENDPOINTS, null)

        if (raw.isNullOrBlank()) {
            return defaultEndpoints()
        }

        return try {
            val array = JSONArray(raw)
            val list = mutableListOf<AiEndpoint>()

            for (index in 0 until array.length()) {
                list.add(fromJson(array.getJSONObject(index)))
            }

            if (list.isEmpty()) defaultEndpoints() else list
        } catch (error: Exception) {
            defaultEndpoints()
        }
    }

    fun saveEndpoints(list: List<AiEndpoint>) {
        val array = JSONArray()
        list.forEach { array.put(toJson(it)) }
        prefs.edit().putString(KEY_ENDPOINTS, array.toString()).apply()

        if (list.none { it.id == activeEndpointId }) {
            activeEndpointId = list.firstOrNull()?.id.orEmpty()
        }
    }

    fun activeEndpoint(): AiEndpoint? {
        val list = endpoints()
        return list.firstOrNull { it.id == activeEndpointId } ?: list.firstOrNull()
    }

    fun upsertEndpoint(endpoint: AiEndpoint): AiEndpoint {
        val list = endpoints()
        val stored = if (endpoint.id.isBlank()) endpoint.copy(id = UUID.randomUUID().toString()) else endpoint
        val index = list.indexOfFirst { it.id == stored.id }

        if (index >= 0) {
            list[index] = stored
        } else {
            list.add(stored)
        }

        saveEndpoints(list)

        if (activeEndpointId.isBlank()) {
            activeEndpointId = stored.id
        }

        return stored
    }

    fun deleteEndpoint(id: String) {
        val list = endpoints().filterNot { it.id == id }
        saveEndpoints(list)
    }

    private fun defaultEndpoints(): MutableList<AiEndpoint> {
        val list = mutableListOf(
            AiEndpoint(
                id = "freebuff",
                name = "Freebuff",
                baseUrl = "https://api.freebuff.com/v1",
                apiKey = "",
                model = "freebuff-chat"
            ),
            AiEndpoint(
                id = "deepseek",
                name = "DeepSeek",
                baseUrl = "https://api.deepseek.com/v1",
                apiKey = "",
                model = "deepseek-chat"
            ),
            AiEndpoint(
                id = "claude",
                name = "Claude",
                baseUrl = "https://api.anthropic.com/v1",
                apiKey = "",
                model = "claude-3-5-sonnet-latest",
                kind = AiEndpoint.KIND_ANTHROPIC
            ),
            AiEndpoint(
                id = "openai",
                name = "OpenAI",
                baseUrl = "https://api.openai.com/v1",
                apiKey = "",
                model = "gpt-4o-mini"
            )
        )

        if (activeEndpointId.isBlank()) {
            activeEndpointId = list.first().id
        }

        return list
    }

    private fun toJson(endpoint: AiEndpoint): JSONObject = JSONObject().apply {
        put("id", endpoint.id)
        put("name", endpoint.name)
        put("baseUrl", endpoint.baseUrl)
        put("apiKey", endpoint.apiKey)
        put("model", endpoint.model)
        put("kind", endpoint.kind)
    }

    private fun fromJson(json: JSONObject): AiEndpoint = AiEndpoint(
        id = json.optString("id", UUID.randomUUID().toString()),
        name = json.optString("name", "Custom endpoint"),
        baseUrl = json.optString("baseUrl", ""),
        apiKey = json.optString("apiKey", ""),
        model = json.optString("model", ""),
        kind = json.optString("kind", AiEndpoint.KIND_OPENAI)
    )

    companion object {
        private const val PREFS = "aurabar_settings"
        private const val KEY_THEME = "theme"
        private const val KEY_LIQUID_PRESET = "liquid_preset"
        private const val KEY_BUBBLE_SIZE = "bubble_size"
        private const val KEY_COLLAPSE = "auto_collapse"
        private const val KEY_BUBBLE_Y = "bubble_y"
        private const val KEY_BUBBLE_EDGE = "bubble_edge"
        private const val KEY_ENDPOINTS = "endpoints"
        private const val KEY_ACTIVE = "active_endpoint"
        private const val KEY_CLIP = "clipboard_history"

        const val DEFAULT_BUBBLE_SIZE = 64
        const val MIN_BUBBLE_SIZE = 48
        const val MAX_BUBBLE_SIZE = 84
        const val DEFAULT_COLLAPSE = 8
        const val MIN_COLLAPSE = 2
        const val MAX_COLLAPSE = 15

        const val SYSTEM_PROMPT =
            "You are Neo, the small blue orb inside AuraBar on Android. Be warm, brief and useful. " +
                "Use plain text, short paragraphs and lists when they help. Never invent device state."
    }
}
