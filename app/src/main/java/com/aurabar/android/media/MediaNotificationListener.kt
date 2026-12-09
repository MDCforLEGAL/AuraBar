package com.aurabar.android.media

import android.service.notification.NotificationListenerService

class MediaNotificationListener : NotificationListenerService() {

    override fun onListenerConnected() {
        super.onListenerConnected()
        connected = true
    }

    override fun onListenerDisconnected() {
        connected = false
        super.onListenerDisconnected()
    }

    companion object {
        @Volatile
        var connected: Boolean = false
            private set
    }
}
