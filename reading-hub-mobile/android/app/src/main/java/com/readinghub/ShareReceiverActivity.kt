package com.readinghub

import android.content.Intent
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen

/**
 * ShareReceiverActivity — handles Android Share Intents.
 *
 * When the user shares a URL from another app (browser, manga reader, etc.),
 * this activity receives the intent and forwards it to MainActivity.
 *
 * Flow:
 *   User taps Share > Reading Hub
 *   → ShareReceiverActivity receives ACTION_SEND with text
 *   → Extracts the URL from the shared text
 *   → Starts (or resumes) MainActivity with the URL as an extra
 *   → MainActivity.injectSharedUrl() passes it to the WebView
 *   → Frontend auto-fills the Add Entry form
 */
class ShareReceiverActivity : AppCompatActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)

        val sharedUrl = extractSharedUrl(intent)

        val mainIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            sharedUrl?.let { putExtra(Intent.EXTRA_TEXT, it) }
        }

        startActivity(mainIntent)
        finish()
    }

    private fun extractSharedUrl(intent: Intent?): String? {
        if (intent?.action != Intent.ACTION_SEND) return null
        val sharedText = intent.getStringExtra(Intent.EXTRA_TEXT) ?: return null

        // URLs in share intents are often wrapped in text like:
        // "Check out this manga! https://mangadex.org/chapter/123"
        val urlPattern = Regex("https?://[^\\s]+")
        return urlPattern.find(sharedText)?.value
    }
}
