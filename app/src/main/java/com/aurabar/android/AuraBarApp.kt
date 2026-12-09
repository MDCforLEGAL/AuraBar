package com.aurabar.android

import android.app.Application
import android.content.Context
import com.aurabar.android.data.ChatStore
import com.aurabar.android.data.ClipStore
import com.aurabar.android.data.SettingsRepository
import com.aurabar.android.data.ShelfStore
import com.aurabar.android.util.CrashReporter

class AuraBarApp : Application() {

    lateinit var settings: SettingsRepository
        private set

    lateinit var chats: ChatStore
        private set

    lateinit var shelf: ShelfStore
        private set

    lateinit var clips: ClipStore
        private set

    override fun onCreate() {
        super.onCreate()
        instance = this
        settings = SettingsRepository(this)
        chats = ChatStore(this)
        shelf = ShelfStore(this)
        clips = ClipStore(this)
        CrashReporter.install(this)
    }

    companion object {
        private lateinit var instance: AuraBarApp

        fun from(context: Context): AuraBarApp = context.applicationContext as AuraBarApp
    }
}
