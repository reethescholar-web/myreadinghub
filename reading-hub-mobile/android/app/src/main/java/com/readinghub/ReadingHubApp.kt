package com.readinghub

import android.app.Application

class ReadingHubApp : Application() {
    override fun onCreate() {
        super.onCreate()
        instance = this
    }

    companion object {
        lateinit var instance: ReadingHubApp
            private set
    }
}
