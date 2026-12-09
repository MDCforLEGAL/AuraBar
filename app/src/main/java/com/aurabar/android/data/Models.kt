package com.aurabar.android.data

data class AiEndpoint(
    val id: String,
    val name: String,
    val baseUrl: String,
    val apiKey: String,
    val model: String,
    val kind: String = KIND_OPENAI
) {
    val isAnthropic: Boolean get() = kind == KIND_ANTHROPIC

    companion object {
        const val KIND_OPENAI = "openai"
        const val KIND_ANTHROPIC = "anthropic"
    }
}

data class ChatMessage(
    val role: String,
    val content: String
) {
    companion object {
        const val USER = "user"
        const val ASSISTANT = "assistant"
    }
}

data class ChatSession(
    val id: String,
    var title: String,
    val messages: MutableList<ChatMessage>,
    var updatedAt: Long
)

data class ShelfItem(
    val id: String,
    val name: String,
    val path: String,
    val mime: String,
    val size: Long,
    val addedAt: Long
)

object AppThemeMode {
    const val PURE_OLED = "pure"
    const val SMOKED_GLASS = "glass"
    const val CLEAN_LIQUID = "clean"
}

object LiquidPreset {
    const val HYDRO = "hydro"
    const val PRISM = "prism"
    const val VELVET = "velvet"

    fun normalized(value: String?): String = when (value) {
        PRISM -> PRISM
        VELVET -> VELVET
        else -> HYDRO
    }
}
