package com.aurabar.android.overlay

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.core.content.FileProvider
import com.aurabar.android.AuraBarApp
import com.aurabar.android.SettingsActivity
import com.aurabar.android.ai.AiClient
import com.aurabar.android.data.AppThemeMode
import com.aurabar.android.data.ChatMessage
import com.aurabar.android.data.ChatSession
import com.aurabar.android.data.LiquidPreset
import com.aurabar.android.data.ShelfItem
import com.aurabar.android.media.MediaWatcher
import java.io.File

class BubblePanelView(
    context: Context,
    private val app: AuraBarApp,
    private val host: Host
) : LinearLayout(context) {

    interface Host {
        fun onPanelClose()
        fun onOpenSettings()
        fun onVoiceRequest()
        fun onPickFile()
        fun onPanelInteraction()
        fun onStreamingChanged(streaming: Boolean)
    }

    private val handler = Handler(Looper.getMainLooper())
    private val aiClient = AiClient()
    private val theme = app.settings.theme
    private val pure: Boolean get() = theme == AppThemeMode.PURE_OLED
    private val clean: Boolean get() = theme == AppThemeMode.CLEAN_LIQUID
    private val liquidPreset: String get() = LiquidPreset.normalized(app.settings.liquidPreset)

    private val ink = if (pure) 0xFFF4F6FA.toInt() else 0xFFF4F6FA.toInt()
    private val muted = 0xFF98A2B3.toInt()
    private val faint = 0xFF6B7280.toInt()
    private val surface = if (pure) 0xFF0B0B0D.toInt() else 0xE6151A22.toInt()
    private val field = if (pure) 0xFF151518.toInt() else 0xCC1C222C.toInt()
    private val line = if (pure) 0xFF26262B.toInt() else 0x33FFFFFF
    private val accent = 0xFF7CC4FF.toInt()

    private val pageHolder = FrameLayout(context)
    private val tabRow = LinearLayout(context)
    private val tabViews = mutableMapOf<String, TextView>()
    private var mediaTab: TextView? = null

    private val chatMessages = LinearLayout(context)
    private val chatScroll = ScrollView(context)
    private val chatInput = EditText(context)
    private val historyList = LinearLayout(context)
    private val chatPage = LinearLayout(context)
    private val shelfPage = LinearLayout(context)
    private val shelfList = LinearLayout(context)
    private val clipPage = LinearLayout(context)
    private val clipList = LinearLayout(context)
    private val mediaPage = LinearLayout(context)
    private val commandPage = LinearLayout(context)
    private val commandInput = EditText(context)
    private val statusText = TextView(context)
    private val headerTitle = TextView(context)
    private val headerNeo = NeoOrbView(context)

    private var session: ChatSession = app.chats.all().firstOrNull() ?: app.chats.newSession()
    private var streaming = false
    private var aiView: TextView? = null
    private var aiBuffer = StringBuilder()
    private var activeTab = "chat"
    private var historyOpen = false
    private var currentMedia: MediaWatcher.MediaState? = null

    init {
        orientation = VERTICAL
        setBackgroundDrawable(panelBackground())
        elevation = dp(18f).toFloat()
        setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
        isClickable = true

        addView(buildHeader(), LayoutParams(LayoutParams.MATCH_PARENT, dp(46f)))
        addView(buildTabs(), LayoutParams(LayoutParams.MATCH_PARENT, dp(38f)))

        pageHolder.layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, 0, 1f)
        addView(pageHolder)

        buildChatPage()
        buildShelfPage()
        buildClipPage()
        buildMediaPage()
        buildCommandPage()

        showTab("chat")
        renderHistory()
    }

    override fun dispatchTouchEvent(event: MotionEvent): Boolean {
        host.onPanelInteraction()
        return super.dispatchTouchEvent(event)
    }

    fun onMediaChanged(state: MediaWatcher.MediaState?) {
        currentMedia = state
        mediaTab?.visibility = if (state == null) GONE else VISIBLE

        if (state == null && activeTab == "media") {
            showTab("chat")
        }

        renderMedia()
    }

    fun onShelfChanged() {
        renderShelf()
    }

    fun onClipsChanged() {
        renderClips()
    }

    fun setCommandText(text: String) {
        showTab("command")
        commandInput.setText(text)
        commandInput.setSelection(commandInput.text.length)
    }

    fun submitCommandText(text: String) {
        val clean = text.trim()

        if (clean.isEmpty()) {
            return
        }

        commandInput.setText(clean)
        runCommand()
    }

    fun applyVoiceText(text: String) {
        setCommandText(text)
        runCommand()
    }

    fun onNewEndpointSelected() {
        headerTitle.text = endpointLabel()
    }

    fun openTab(key: String) {
        showTab(key)
    }

    fun shutdown() {
        aiClient.cancel()
    }

    private fun buildHeader(): LinearLayout {
        val row = LinearLayout(context).apply {
            orientation = HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        headerNeo.interactive = false
        applyOptics(headerNeo)
        headerNeo.layoutParams = LayoutParams(dp(30f), dp(30f))
        row.addView(headerNeo)

        val titles = LinearLayout(context).apply {
            orientation = VERTICAL
            setPadding(dp(8f), 0, 0, 0)
        }

        val name = text("Neo", 13f, ink, Typeface.BOLD)
        headerTitle.text = endpointLabel()
        headerTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 8.5f)
        headerTitle.setTextColor(faint)
        titles.addView(name)
        titles.addView(headerTitle)

        row.addView(titles, LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f))

        row.addView(iconButton("☰") { toggleHistory() })
        row.addView(iconButton("⚙") {
            context.startActivity(Intent(context, SettingsActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        })
        row.addView(iconButton("✕") { host.onPanelClose() })

        return row
    }

    private fun buildTabs(): LinearLayout {
        tabRow.orientation = HORIZONTAL
        tabRow.gravity = Gravity.CENTER_VERTICAL

        addTab("chat", "Chat")
        addTab("shelf", "Shelf")
        addTab("clips", "Clips")
        addTab("media", "Media")
        addTab("command", "Cmd")

        mediaTab?.visibility = if (currentMedia == null) GONE else VISIBLE

        return tabRow
    }

    private fun addTab(key: String, label: String) {
        val tab = TextView(context).apply {
            text = label
            gravity = Gravity.CENTER
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 9.5f)
            setTextColor(muted)
            setPadding(dp(9f), 0, dp(9f), 0)
            isClickable = true
            setOnClickListener { showTab(key) }
        }

        tabRow.addView(tab, LayoutParams(0, dp(30f), 1f))
        tabViews[key] = tab

        if (key == "media") {
            mediaTab = tab
        }
    }

    private fun showTab(key: String) {
        activeTab = key
        pageHolder.removeAllViews()

        val page = when (key) {
            "shelf" -> {
                renderShelf()
                shelfPage
            }
            "clips" -> {
                renderClips()
                clipPage
            }
            "media" -> {
                renderMedia()
                mediaPage
            }
            "command" -> {
                renderCommand()
                commandPage
            }
            else -> {
                renderHistory()
                chatPage
            }
        }

        pageHolder.addView(page, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))

        tabViews.forEach { (name, tab) ->
            val active = name == key
            tab.setTextColor(if (active) accent else muted)
            tab.background = if (active) round(field, 999f, 0) else null
        }

        if (key == "chat") {
            scrollChatToBottom()
        }
    }

    private fun buildChatPage() {
        chatPage.orientation = VERTICAL
        chatPage.layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)

        historyList.orientation = VERTICAL
        historyList.visibility = GONE
        chatPage.addView(historyList, LayoutParams(LayoutParams.MATCH_PARENT, 0, 1f))

        chatScroll.isFillViewport = true
        chatScroll.layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, 0, 1f)
        chatScroll.addView(chatMessages, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        chatMessages.orientation = VERTICAL
        chatMessages.setPadding(0, dp(6f), 0, dp(6f))
        chatPage.addView(chatScroll)

        val inputRow = LinearLayout(context).apply {
            orientation = HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, dp(6f), 0, 0)
        }

        chatInput.apply {
            hint = "Ask Neo anything"
            setHintTextColor(faint)
            setTextColor(ink)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            background = round(field, 16f, line)
            setPadding(dp(11f), dp(7f), dp(11f), dp(7f))
            minHeight = dp(38f)
            maxLines = 3
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            imeOptions = EditorInfo.IME_ACTION_SEND
            setOnEditorActionListener { _, actionId, _ ->
                if (actionId == EditorInfo.IME_ACTION_SEND) {
                    sendChat()
                    true
                } else {
                    false
                }
            }
        }

        inputRow.addView(chatInput, LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f))
        inputRow.addView(iconButton("↑") { sendChat() }, LayoutParams(dp(38f), dp(38f)))

        chatPage.addView(inputRow, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))
        renderMessages()
    }

    private fun buildShelfPage() {
        shelfPageSetup(shelfPage, shelfList, "Shared files wait here. Use the share sheet on any file and pick AuraBar.", "Add a file") {
            host.onPickFile()
        }
        renderShelf()
    }

    private fun shelfPageSetup(
        page: LinearLayout,
        list: LinearLayout,
        empty: String,
        buttonText: String,
        onButton: () -> Unit
    ) {
        page.orientation = VERTICAL
        page.setPadding(0, dp(6f), 0, 0)

        val caption = text(empty, 9.5f, faint)
        caption.setPadding(0, 0, 0, dp(6f))
        page.addView(caption)

        val scroll = ScrollView(context)
        list.orientation = VERTICAL
        scroll.addView(list, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        page.addView(scroll, LayoutParams(LayoutParams.MATCH_PARENT, 0, 1f))

        page.addView(pillButton(buttonText, onButton), LayoutParams(LayoutParams.MATCH_PARENT, dp(34f)))
    }

    private fun buildClipPage() {
        clipList.orientation = VERTICAL
        clipPage.orientation = VERTICAL
        clipPage.setPadding(0, dp(6f), 0, 0)

        val caption = text("Text you copy while Neo is running. Tap to copy again.", 9.5f, faint)
        caption.setPadding(0, 0, 0, dp(6f))
        clipPage.addView(caption)

        val scroll = ScrollView(context)
        scroll.addView(clipList, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        clipPage.addView(scroll, LayoutParams(LayoutParams.MATCH_PARENT, 0, 1f))

        clipPage.addView(pillButton("Clear clipboard history") {
            app.clips.clear()
            renderClips()
        }, LayoutParams(LayoutParams.MATCH_PARENT, dp(34f)))

        renderClips()
    }

    private fun buildMediaPage() {
        mediaPage.orientation = VERTICAL
        mediaPage.gravity = Gravity.CENTER
        renderMedia()
    }

    private fun buildCommandPage() {
        commandPage.orientation = VERTICAL
        commandPage.setPadding(0, dp(6f), 0, 0)

        val caption = text("Say “open Spotify”, “search best ramen”, “pause” or “volume up”.", 9.5f, faint)
        commandPage.addView(caption, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))

        val chips = HorizontalScrollView(context)
        chips.isHorizontalScrollBarEnabled = false
        val chipRow = LinearLayout(context).apply {
            orientation = HORIZONTAL
            setPadding(0, dp(8f), 0, dp(8f))
        }

        listOf("Open YouTube", "Search news", "Pause", "Volume up", "Wi-Fi").forEach { label ->
            val chip = TextView(context).apply {
                text = label
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 8.5f)
                setTextColor(muted)
                setPadding(dp(10f), dp(5f), dp(10f), dp(5f))
                background = round(field, 999f, line)
                isClickable = true
                setOnClickListener {
                    commandInput.setText(label)
                    runCommand()
                }
            }
            chipRow.addView(chip, LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT).apply {
                marginEnd = dp(5f)
            })
        }

        chips.addView(chipRow)
        commandPage.addView(chips, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))

        commandInput.apply {
            hint = "Type a command"
            setHintTextColor(faint)
            setTextColor(ink)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            background = round(field, 16f, line)
            setPadding(dp(11f), dp(8f), dp(11f), dp(8f))
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            imeOptions = EditorInfo.IME_ACTION_GO
            setOnEditorActionListener { _, actionId, _ ->
                if (actionId == EditorInfo.IME_ACTION_GO) {
                    runCommand()
                    true
                } else {
                    false
                }
            }
        }

        commandPage.addView(commandInput, LayoutParams(LayoutParams.MATCH_PARENT, dp(40f)))

        val buttons = LinearLayout(context).apply {
            orientation = HORIZONTAL
            setPadding(0, dp(8f), 0, 0)
        }

        buttons.addView(pillButton("Speak") { host.onVoiceRequest() }, LayoutParams(0, dp(34f), 1f))
        buttons.addView(pillButton("Run") { runCommand() }, LayoutParams(0, dp(34f), 1f).apply {
            marginStart = dp(6f)
        })

        commandPage.addView(buttons, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))

        statusText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10f)
        statusText.setTextColor(accent)
        statusText.setPadding(dp(2f), dp(8f), 0, 0)
        commandPage.addView(statusText, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))
    }

    private fun renderMessages() {
        chatMessages.removeAllViews()

        if (session.messages.isEmpty()) {
            val welcome = text(
                "Hi, I am Neo. Ask me something, drop a file on the shelf, or tell me to open an app in the Cmd tab.",
                10.5f,
                muted
            )
            welcome.setPadding(dp(10f), dp(8f), dp(10f), dp(8f))
            welcome.background = round(surface, 14f, line)
            chatMessages.addView(welcome, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))
        }

        session.messages.forEach { addBubble(it) }
        handler.post { scrollChatToBottom() }
    }

    private fun addBubble(message: ChatMessage): TextView {
        val row = LinearLayout(context).apply {
            orientation = HORIZONTAL
            setPadding(0, dp(3f), 0, dp(3f))
        }

        val isUser = message.role == ChatMessage.USER
        val bubble = TextView(context).apply {
            text = message.content
            maxWidth = dp(248f)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f)
            setTextColor(if (isUser) 0xFF07101C.toInt() else ink)
            setLineSpacing(dp(2f).toFloat(), 1f)
            setPadding(dp(10f), dp(7f), dp(10f), dp(7f))
            background = round(if (isUser) accent else surface, 13f, if (isUser) 0 else line)
        }

        if (isUser) {
            row.gravity = Gravity.END
            row.addView(bubble, LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT).apply {
                leftMargin = dp(42f)
            })
        } else {
            row.addView(bubble, LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT).apply {
                rightMargin = dp(24f)
            })
        }

        chatMessages.addView(row, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))
        return bubble
    }

    private fun sendChat(promptOverride: String? = null) {
        val prompt = (promptOverride ?: chatInput.text.toString()).trim()

        if (prompt.isEmpty() || streaming) {
            return
        }

        val endpoint = app.settings.activeEndpoint()

        if (endpoint == null) {
            addBubble(ChatMessage(ChatMessage.ASSISTANT, "Add an AI endpoint in Settings first."))
            return
        }

        val prior = session.messages.takeLast(12).toList()

        addBubble(ChatMessage(ChatMessage.USER, prompt))
        app.chats.append(session, ChatMessage(ChatMessage.USER, prompt))
        chatInput.setText("")
        chatInput.clearFocus()

        aiBuffer = StringBuilder()
        aiView = addBubble(ChatMessage(ChatMessage.ASSISTANT, "…"))
        streaming = true
        headerNeo.setThinking(true)
        host.onStreamingChanged(true)
        scrollChatToBottom()

        aiClient.stream(
            endpoint = endpoint,
            history = prior,
            prompt = prompt,
            onDelta = { piece ->
                handler.post {
                    aiBuffer.append(piece)
                    aiView?.text = aiBuffer.toString()
                    scrollChatToBottom()
                }
            },
            onDone = { reply ->
                handler.post {
                    finishStream(reply)
                }
            },
            onError = { message ->
                handler.post {
                    aiBuffer.append(if (aiBuffer.isEmpty()) message else "\n\n$message")
                    finishStream(aiBuffer.toString())
                }
            }
        )
    }

    private fun finishStream(reply: String) {
        streaming = false
        headerNeo.setThinking(false)
        host.onStreamingChanged(false)

        val clean = reply.trim()

        aiView?.text = clean.ifBlank { "No reply." }
        aiView = null

        if (clean.isNotBlank()) {
            app.chats.append(session, ChatMessage(ChatMessage.ASSISTANT, clean))
        }

        scrollChatToBottom()
        renderHistory()
    }

    private fun toggleHistory() {
        historyOpen = !historyOpen
        historyList.visibility = if (historyOpen) VISIBLE else GONE
        chatScroll.visibility = if (historyOpen) GONE else VISIBLE
        chatPage.getChildAt(chatPage.childCount - 1)?.visibility = if (historyOpen) GONE else VISIBLE

        if (historyOpen) {
            renderHistory()
        }
    }

    private fun renderHistory() {
        historyList.removeAllViews()

        val header = LinearLayout(context).apply {
            orientation = HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, 0, 0, dp(4f))
        }

        header.addView(text("Chat history", 10f, muted), LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f))
        header.addView(iconButton("+") {
            session = app.chats.newSession()
            historyOpen = false
            historyList.visibility = GONE
            chatScroll.visibility = VISIBLE
            chatPage.getChildAt(chatPage.childCount - 1)?.visibility = VISIBLE
            renderMessages()
            renderHistory()
        })
        historyList.addView(header)

        val scroll = ScrollView(context)
        val list = LinearLayout(context).apply { orientation = VERTICAL }
        scroll.addView(list, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)

        app.chats.all().forEach { item ->
            val row = LinearLayout(context).apply {
                orientation = VERTICAL
                setPadding(dp(8f), dp(6f), dp(8f), dp(6f))
                background = round(surface, 12f, line)
                isClickable = true
                setOnClickListener {
                    session = item
                    historyOpen = false
                    historyList.visibility = GONE
                    chatScroll.visibility = VISIBLE
                    chatPage.getChildAt(chatPage.childCount - 1)?.visibility = VISIBLE
                    renderMessages()
                }
            }

            row.addView(text(item.title, 10f, ink))
            row.addView(text(item.messages.size.toString() + " messages", 8.5f, faint))
            list.addView(row, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = dp(4f)
            })
        }

        historyList.addView(scroll, LayoutParams(LayoutParams.MATCH_PARENT, 0, 1f))
    }

    private fun renderShelf() {
        shelfList.removeAllViews()
        val items = app.shelf.all()

        if (items.isEmpty()) {
            shelfList.addView(text("No files yet.", 10f, faint))
            return
        }

        items.forEach { item ->
            val card = LinearLayout(context).apply {
                orientation = VERTICAL
                setPadding(dp(9f), dp(7f), dp(9f), dp(7f))
                background = round(surface, 12f, line)
            }

            card.addView(text(item.name, 10f, ink))
            card.addView(text(formatSize(item.size) + " · " + item.mime, 8.5f, faint))

            val actions = LinearLayout(context).apply {
                orientation = HORIZONTAL
                setPadding(0, dp(5f), 0, 0)
            }

            actions.addView(smallButton("Ask AI") { askAboutFile(item) })
            actions.addView(smallButton("Share") { shareFile(item) })
            actions.addView(smallButton("Remove") {
                app.shelf.remove(item.id)
                renderShelf()
            })

            card.addView(actions)
            shelfList.addView(card, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = dp(5f)
            })
        }
    }

    private fun askAboutFile(item: ShelfItem) {
        val body = app.shelf.readText(item)

        if (body == null) {
            showTab("chat")
            sendChat("Tell me what you can about the file “${item.name}” (${formatSize(item.size)}, ${item.mime}).")
            return
        }

        showTab("chat")
        sendChat("Analyse this file, “${item.name}”, and summarise what matters:\n\n" + body.take(6000))
    }

    private fun shareFile(item: ShelfItem) {
        try {
            val uri: Uri = FileProvider.getUriForFile(
                context,
                context.packageName + ".files",
                File(item.path)
            )

            val intent = Intent(Intent.ACTION_SEND)
                .setType(item.mime)
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)

            context.startActivity(Intent.createChooser(intent, "Share with").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (error: Exception) {
            statusText.text = "This file could not be shared."
        }
    }

    private fun renderClips() {
        clipList.removeAllViews()
        val entries = app.clips.all()

        if (entries.isEmpty()) {
            clipList.addView(text("Nothing copied yet.", 10f, faint))
            return
        }

        entries.forEach { value ->
            val card = LinearLayout(context).apply {
                orientation = VERTICAL
                setPadding(dp(9f), dp(6f), dp(9f), dp(6f))
                background = round(surface, 11f, line)
            }

            val preview = TextView(context).apply {
                text = value.replace("\n", " ").take(180)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 9.5f)
                setTextColor(ink)
                maxLines = 3
            }

            card.addView(preview)

            val actions = LinearLayout(context).apply {
                orientation = HORIZONTAL
                setPadding(0, dp(4f), 0, 0)
            }

            actions.addView(smallButton("Copy") {
                app.clips.copyToClipboard(value)
                renderClips()
            })

            actions.addView(smallButton("Send to AI") {
                showTab("chat")
                sendChat("Explain or improve this copied text:\n\n" + value.take(4000))
            })

            card.addView(actions)
            clipList.addView(card, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = dp(4f)
            })
        }
    }

    private fun renderMedia() {
        mediaPage.removeAllViews()
        val state = currentMedia

        if (state == null) {
            mediaPage.addView(text("No music playing.", 10f, faint, Gravity.CENTER))
            return
        }

        val orb = NeoOrbView(context).apply {
            interactive = false
            applyOptics(this)
            layoutParams = LinearLayout.LayoutParams(dp(52f), dp(52f))
        }
        mediaPage.addView(orb)

        val title = text(state.title, 12f, ink, Gravity.CENTER)
        title.setTypeface(Typeface.DEFAULT, Typeface.BOLD)
        mediaPage.addView(title)

        mediaPage.addView(text(state.artist + " · " + state.appLabel, 9f, faint, Gravity.CENTER))
        mediaPage.addView(text(if (state.playing) "Playing" else "Paused", 8.5f, accent, Gravity.CENTER))

        val controls = LinearLayout(context).apply {
            orientation = HORIZONTAL
            gravity = Gravity.CENTER
            setPadding(0, dp(12f), 0, 0)
        }

        controls.addView(roundButton("⏮") { hostMedia("previous") })
        controls.addView(roundButton(if (state.playing) "⏸" else "▶") { hostMedia("toggle") })
        controls.addView(roundButton("⏭") { hostMedia("next") })

        mediaPage.addView(controls)
    }

    private fun hostMedia(action: String) {
        (context as? OverlayHost)?.onMediaAction(action)
    }

    private fun runCommand() {
        val textValue = commandInput.text.toString().trim()

        if (textValue.isEmpty()) {
            return
        }

        val result = (context as? OverlayHost)?.runCommand(textValue)

        if (result == null) {
            statusText.text = "The overlay is not ready."
            return
        }

        statusText.text = result.message
        headerNeo.setThinking(true)

        handler.postDelayed({
            headerNeo.setThinking(false)

            if (result.mood == "happy") {
                headerNeo.bounceNow()
            } else if (result.mood == "sad") {
                headerNeo.sadNow()
            }
        }, 420)
    }

    private fun endpointLabel(): String {
        val endpoint = app.settings.activeEndpoint()
        return if (endpoint == null) "No AI endpoint" else endpoint.name + " · " + endpoint.model
    }

    private fun renderCommand() {
        statusText.text = ""
    }

    private fun scrollChatToBottom() {
        handler.post {
            chatScroll.post {
                chatScroll.fullScroll(View.FOCUS_DOWN)
            }
        }
    }

    private fun text(value: String, size: Float, color: Int, gravity: Int = Gravity.START): TextView {
        return TextView(context).apply {
            text = value
            setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
            setTextColor(color)
            this.gravity = gravity
            setLineSpacing(dp(1.5f).toFloat(), 1f)

            if (clean) {
                setShadowLayer(dp(1.6f).toFloat(), 0f, dp(1f).toFloat(), 0x99000000.toInt())
            }
        }
    }

    private fun iconButton(label: String, action: () -> Unit): TextView {
        return TextView(context).apply {
            text = label
            gravity = Gravity.CENTER
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            setTextColor(muted)
            background = round(field, 999f, line)
            isClickable = true
            setOnClickListener { action() }
            layoutParams = LayoutParams(dp(28f), dp(28f)).apply { marginStart = dp(4f) }
        }
    }

    private fun roundButton(label: String, action: () -> Unit): TextView {
        return TextView(context).apply {
            text = label
            gravity = Gravity.CENTER
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            setTextColor(ink)
            background = round(field, 999f, line)
            isClickable = true
            setOnClickListener { action() }
            layoutParams = LayoutParams(dp(40f), dp(40f)).apply { marginStart = dp(8f); marginEnd = dp(8f) }
        }
    }

    private fun smallButton(label: String, action: () -> Unit): TextView {
        return TextView(context).apply {
            text = label
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 8.5f)
            setTextColor(muted)
            setPadding(dp(8f), dp(3f), dp(8f), dp(3f))
            background = round(field, 999f, line)
            isClickable = true
            setOnClickListener { action() }
            layoutParams = LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT).apply {
                marginEnd = dp(4f)
            }
        }
    }

    private fun pillButton(label: String, action: () -> Unit): TextView {
        return TextView(context).apply {
            text = label
            gravity = Gravity.CENTER
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 9.5f)
            setTextColor(ink)
            background = round(if (pure) accent else field, 999f, if (pure) 0 else line)
            if (pure) setTextColor(0xFF07101C.toInt())
            isClickable = true
            setOnClickListener { action() }
        }
    }

    private fun applyOptics(orb: NeoOrbView) {
        orb.cleanGlass = clean
        orb.liquidPreset = liquidPreset
    }

    private fun panelBackground(): GradientDrawable {
        if (!clean) {
            return round(if (pure) 0xFF050505.toInt() else 0xF20B0E13.toInt(), 22f, line)
        }

        val (top, bottom, rim) = when (liquidPreset) {
            LiquidPreset.PRISM -> Triple(0xF20C1220.toInt(), 0xF4070B14.toInt(), 0x88D8E8FF.toInt())
            LiquidPreset.VELVET -> Triple(0xF2181E29.toInt(), 0xF4090C12.toInt(), 0x66E4ECF8)
            else -> Triple(0xE60E2236.toInt(), 0xF4050A12.toInt(), 0x77CFEBFF)
        }

        return GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(top, bottom)).apply {
            cornerRadius = dp(22f).toFloat()
            setStroke(dp(1f).coerceAtLeast(1), rim)
        }
    }

    private fun round(color: Int, radiusDp: Float, stroke: Int): GradientDrawable {
        return GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = dp(radiusDp).toFloat()
            setColor(color)

            if (stroke != 0) {
                setStroke(dp(0.8f).coerceAtLeast(1), stroke)
            }
        }
    }

    private fun formatSize(bytes: Long): String {
        return when {
            bytes >= 1024 * 1024 -> String.format("%.1f MB", bytes / (1024.0 * 1024.0))
            bytes >= 1024 -> (bytes / 1024).toString() + " KB"
            else -> bytes.toString() + " B"
        }
    }

    private fun dp(value: Float): Int = (value * resources.displayMetrics.density).toInt()

    interface OverlayHost {
        fun onMediaAction(action: String)
        fun runCommand(value: String): com.aurabar.android.voice.CommandRunner.CommandResult
    }
}
