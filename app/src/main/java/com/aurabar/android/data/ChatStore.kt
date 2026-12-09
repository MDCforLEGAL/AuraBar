package com.aurabar.android.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

class ChatStore(context: Context) {

    private val file = File(context.filesDir, "chats.json")
    private val sessions = mutableListOf<ChatSession>()

    init {
        load()
    }

    fun all(): List<ChatSession> = sessions.sortedByDescending { it.updatedAt }

    fun session(id: String): ChatSession? = sessions.firstOrNull { it.id == id }

    fun newSession(): ChatSession {
        val session = ChatSession(
            id = UUID.randomUUID().toString(),
            title = "New chat",
            messages = mutableListOf(),
            updatedAt = System.currentTimeMillis()
        )

        sessions.add(session)
        persist()
        return session
    }

    fun append(session: ChatSession, message: ChatMessage) {
        session.messages.add(message)
        session.updatedAt = System.currentTimeMillis()

        if (message.role == ChatMessage.USER && session.title == "New chat") {
            session.title = message.content.trim().replace("\n", " ").take(42).ifBlank { "New chat" }
        }

        persist()
    }

    fun delete(id: String) {
        sessions.removeAll { it.id == id }
        persist()
    }

    private fun load() {
        if (!file.exists()) {
            return
        }

        try {
            val array = JSONArray(file.readText())
            for (index in 0 until array.length()) {
                val json = array.getJSONObject(index)
                val messages = mutableListOf<ChatMessage>()
                val rawMessages = json.optJSONArray("messages") ?: JSONArray()

                for (messageIndex in 0 until rawMessages.length()) {
                    val message = rawMessages.getJSONObject(messageIndex)
                    messages.add(
                        ChatMessage(
                            role = message.optString("role", ChatMessage.USER),
                            content = message.optString("content", "")
                        )
                    )
                }

                sessions.add(
                    ChatSession(
                        id = json.optString("id", UUID.randomUUID().toString()),
                        title = json.optString("title", "Chat"),
                        messages = messages,
                        updatedAt = json.optLong("updatedAt", System.currentTimeMillis())
                    )
                )
            }
        } catch (error: Exception) {
            sessions.clear()
        }

        sessions.sortByDescending { it.updatedAt }
        while (sessions.size > 60) {
            sessions.removeAt(sessions.lastIndex)
        }
    }

    private fun persist() {
        try {
            val array = JSONArray()

            sessions.sortedByDescending { it.updatedAt }.take(60).forEach { session ->
                val messages = JSONArray()
                session.messages.forEach { message ->
                    messages.put(
                        JSONObject().apply {
                            put("role", message.role)
                            put("content", message.content)
                        }
                    )
                }

                array.put(
                    JSONObject().apply {
                        put("id", session.id)
                        put("title", session.title)
                        put("messages", messages)
                        put("updatedAt", session.updatedAt)
                    }
                )
            }

            val temp = File(file.parentFile, "chats.json.tmp")
            temp.writeText(array.toString())
            temp.renameTo(file)
        } catch (error: Exception) {
            /* A failed save must never take the overlay down. */
        }
    }
}
