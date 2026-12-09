package com.aurabar.android.data

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

class ShelfStore(context: Context) {

    private val appContext = context.applicationContext
    private val indexFile = File(appContext.filesDir, "shelf.json")
    private val shelfDir = File(appContext.filesDir, "shelf").apply { mkdirs() }
    private val items = mutableListOf<ShelfItem>()

    init {
        load()
        items.removeAll { !File(it.path).exists() }
    }

    fun all(): List<ShelfItem> = items.sortedByDescending { it.addedAt }

    fun import(uri: Uri): ShelfItem? {
        return try {
            val resolver = appContext.contentResolver
            val name = displayName(uri)
            val target = File(shelfDir, UUID.randomUUID().toString() + "_" + name.replace('/', '_'))
            val input = resolver.openInputStream(uri) ?: return null

            input.use { stream ->
                target.outputStream().use { output -> stream.copyTo(output) }
            }

            val mime = resolver.getType(uri).orEmpty().ifBlank { "application/octet-stream" }
            val item = ShelfItem(
                id = UUID.randomUUID().toString(),
                name = name,
                path = target.absolutePath,
                mime = mime,
                size = target.length(),
                addedAt = System.currentTimeMillis()
            )

            items.add(item)
            persist()
            item
        } catch (error: Exception) {
            null
        }
    }

    fun addText(name: String, text: String): ShelfItem {
        val target = File(shelfDir, UUID.randomUUID().toString() + "_" + name.replace('/', '_'))
        target.writeText(text)

        val item = ShelfItem(
            id = UUID.randomUUID().toString(),
            name = name,
            path = target.absolutePath,
            mime = "text/plain",
            size = target.length(),
            addedAt = System.currentTimeMillis()
        )

        items.add(item)
        persist()
        return item
    }

    fun remove(id: String) {
        val item = items.firstOrNull { it.id == id } ?: return
        File(item.path).delete()
        items.remove(item)
        persist()
    }

    fun clear() {
        items.forEach { File(it.path).delete() }
        items.clear()
        persist()
    }

    fun readText(item: ShelfItem): String? {
        if (item.size > MAX_TEXT_BYTES) {
            return null
        }

        return try {
            File(item.path).readText()
        } catch (error: Exception) {
            null
        }
    }

    private fun displayName(uri: Uri): String {
        var name = ""

        try {
            appContext.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                val index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (index >= 0 && cursor.moveToFirst()) {
                    name = cursor.getString(index).orEmpty()
                }
            }
        } catch (error: Exception) {
            name = ""
        }

        return name.ifBlank { uri.lastPathSegment?.substringAfterLast('/') ?: "shared-file" }
    }

    private fun load() {
        if (!indexFile.exists()) {
            return
        }

        try {
            val array = JSONArray(indexFile.readText())
            for (index in 0 until array.length()) {
                val json = array.getJSONObject(index)
                items.add(
                    ShelfItem(
                        id = json.optString("id"),
                        name = json.optString("name"),
                        path = json.optString("path"),
                        mime = json.optString("mime"),
                        size = json.optLong("size"),
                        addedAt = json.optLong("addedAt")
                    )
                )
            }
        } catch (error: Exception) {
            items.clear()
        }
    }

    private fun persist() {
        try {
            val array = JSONArray()
            items.forEach { item ->
                array.put(
                    JSONObject().apply {
                        put("id", item.id)
                        put("name", item.name)
                        put("path", item.path)
                        put("mime", item.mime)
                        put("size", item.size)
                        put("addedAt", item.addedAt)
                    }
                )
            }

            indexFile.writeText(array.toString())
        } catch (error: Exception) {
            /* The shelf keeps working in memory. */
        }
    }

    companion object {
        private const val MAX_TEXT_BYTES = 512L * 1024L
    }
}
