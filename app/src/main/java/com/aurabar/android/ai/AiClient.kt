package com.aurabar.android.ai

import com.aurabar.android.data.AiEndpoint
import com.aurabar.android.data.ChatMessage
import com.aurabar.android.data.SettingsRepository
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.concurrent.thread

class AiClient {

    private val cancelled = AtomicBoolean(false)
    private var worker: Thread? = null

    fun cancel() {
        cancelled.set(true)
        worker?.interrupt()
    }

    fun stream(
        endpoint: AiEndpoint,
        history: List<ChatMessage>,
        prompt: String,
        onDelta: (String) -> Unit,
        onDone: (String) -> Unit,
        onError: (String) -> Unit
    ) {
        cancel()
        cancelled.set(false)

        if (endpoint.baseUrl.isBlank() || endpoint.model.isBlank()) {
            onError("Set a base URL and model in Settings → AI Providers.")
            return
        }

        if (endpoint.apiKey.isBlank()) {
            onError("Add an API key for ${endpoint.name} in Settings → AI Providers.")
            return
        }

        worker = thread(name = "aurabar-ai", isDaemon = true) {
            try {
                val reply = if (endpoint.isAnthropic) {
                    streamAnthropic(endpoint, history, prompt, onDelta)
                } else {
                    streamOpenAi(endpoint, history, prompt, onDelta)
                }

                if (!cancelled.get()) {
                    onDone(reply)
                }
            } catch (error: Exception) {
                if (!cancelled.get()) {
                    onError(friendlyError(error))
                }
            }
        }
    }

    private fun streamOpenAi(
        endpoint: AiEndpoint,
        history: List<ChatMessage>,
        prompt: String,
        onDelta: (String) -> Unit
    ): String {
        val messages = JSONArray()
        messages.put(JSONObject().put("role", "system").put("content", SettingsRepository.SYSTEM_PROMPT))
        history.forEach { message ->
            messages.put(JSONObject().put("role", message.role).put("content", message.content))
        }
        messages.put(JSONObject().put("role", "user").put("content", prompt))

        val body = JSONObject()
            .put("model", endpoint.model)
            .put("stream", true)
            .put("messages", messages)

        val builder = StringBuilder()

        sse(endpoint, "/chat/completions", body) { payload ->
            val json = JSONObject(payload)
            val choices = json.optJSONArray("choices") ?: return@sse
            if (choices.length() == 0) return@sse

            val delta = choices.getJSONObject(0).optJSONObject("delta") ?: return@sse
            val piece = delta.optString("content", "")
            if (piece.isNotEmpty()) {
                builder.append(piece)
                onDelta(piece)
            }
        }

        return builder.toString()
    }

    private fun streamAnthropic(
        endpoint: AiEndpoint,
        history: List<ChatMessage>,
        prompt: String,
        onDelta: (String) -> Unit
    ): String {
        val messages = JSONArray()
        history.forEach { message ->
            messages.put(JSONObject().put("role", message.role).put("content", message.content))
        }
        messages.put(JSONObject().put("role", "user").put("content", prompt))

        val body = JSONObject()
            .put("model", endpoint.model)
            .put("max_tokens", 1400)
            .put("stream", true)
            .put("system", SettingsRepository.SYSTEM_PROMPT)
            .put("messages", messages)

        val builder = StringBuilder()

        sse(endpoint, "/messages", body) { payload ->
            val json = JSONObject(payload)

            if (json.optString("type") == "content_block_delta") {
                val delta = json.optJSONObject("delta") ?: return@sse
                val piece = delta.optString("text", "")
                if (piece.isNotEmpty()) {
                    builder.append(piece)
                    onDelta(piece)
                }
            }
        }

        return builder.toString()
    }

    private fun sse(endpoint: AiEndpoint, path: String, body: JSONObject, onPayload: (String) -> Unit) {
        val base = endpoint.baseUrl.trim().trimEnd('/')
        val url = URL(if (base.endsWith(path)) base else base + path)
        val connection = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 20_000
            readTimeout = 120_000
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("Accept", "text/event-stream")

            if (endpoint.isAnthropic) {
                setRequestProperty("x-api-key", endpoint.apiKey)
                setRequestProperty("anthropic-version", "2023-06-01")
            } else {
                setRequestProperty("Authorization", "Bearer " + endpoint.apiKey)
            }
        }

        try {
            connection.outputStream.use { it.write(body.toString().toByteArray()) }

            val code = connection.responseCode

            if (code !in 200..299) {
                val detail = connection.errorStream?.bufferedReader()?.use { it.readText() }.orEmpty()
                throw IllegalStateException("HTTP $code " + trimError(detail))
            }

            BufferedReader(InputStreamReader(connection.inputStream)).use { reader ->
                var line = reader.readLine()

                while (line != null && !cancelled.get() && !Thread.currentThread().isInterrupted) {
                    val trimmed = line.trim()

                    if (trimmed.startsWith("data:")) {
                        val payload = trimmed.removePrefix("data:").trim()

                        if (payload == "[DONE]") {
                            break
                        }

                        if (payload.startsWith("{")) {
                            try {
                                onPayload(payload)
                            } catch (error: Exception) {
                                /* Skip frames that are not content deltas. */
                            }
                        }
                    }

                    line = reader.readLine()
                }
            }
        } finally {
            connection.disconnect()
        }
    }

    private fun trimError(detail: String): String {
        val clean = detail.replace("\n", " ").trim()
        return if (clean.length > 220) clean.take(220) + "…" else clean
    }

    private fun friendlyError(error: Exception): String {
        val message = error.message.orEmpty()

        return when {
            message.startsWith("HTTP 401") -> "The API key was refused. Check it in Settings."
            message.startsWith("HTTP 404") -> "The endpoint URL or model was not found."
            message.startsWith("HTTP 429") -> "The provider is rate limiting this key. Try again soon."
            message.startsWith("HTTP") -> message
            error is java.net.UnknownHostException -> "No network connection."
            error is java.net.SocketTimeoutException -> "The provider took too long to answer."
            else -> message.ifBlank { "The AI request failed." }
        }
    }
}
