package com.readinghub

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Bitmap
import android.os.Bundle
import android.view.View
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.ProgressBar
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import com.readinghub.data.CacheManager
import com.readinghub.data.ReadingHistoryManager

/**
 * MainActivity — hosts the Reading Hub WebView interface.
 *
 * Architecture:
 *   - WebView loads the frontend HTML (bundled in assets)
 *   - WebAppBridge provides a JavaScript interface for native features
 *   - Share intents are handled via ShareReceiverActivity
 *   - Offline cache via CacheManager
 *   - Reading history via ReadingHistoryManager
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var progressBar: ProgressBar
    private lateinit var swipeRefresh: SwipeRefreshLayout
    private lateinit var webAppBridge: WebAppBridge

    // Queue of URLs to process (from share intents while WebView is loading)
    private var pendingSharedUrl: String? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        val splashScreen = installSplashScreen()
        super.onCreate(savedInstanceState)

        enableEdgeToEdge()

        setContentView(R.layout.activity_main)

        webView = findViewById(R.id.webView)
        progressBar = findViewById(R.id.progressBar)
        swipeRefresh = findViewById(R.id.swipeRefresh)

        // Initialize managers
        webAppBridge = WebAppBridge(this, webView)

        // Configure WebView
        configureWebView()

        // Configure SwipeRefresh
        swipeRefresh.setOnRefreshListener {
            webView.reload()
        }
        swipeRefresh.setColorSchemeResources(
            R.color.accent,
            R.color.accent_2,
            R.color.ink
        )

        // Handle shared URL if coming from ShareReceiverActivity
        handleSharedUrl(intent)

        // Load the frontend
        loadFrontend()

        // Apply insets
        applyWindowInsets()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleSharedUrl(intent)
    }

    override fun onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onRestoreInstanceState(savedInstanceState: Bundle) {
        super.onRestoreInstanceState(savedInstanceState)
        webView.restoreState(savedInstanceState)
    }

    // ── Private Helpers ───────────────────────────────────────────────────

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        val settings = webView.settings

        // JavaScript is required for the frontend
        settings.javaScriptEnabled = true

        // Allow file:// access to make fetch() calls to https:// API
        settings.allowFileAccessFromFileURLs = true
        settings.allowUniversalAccessFromFileURLs = true

        // DOM storage for localStorage caching
        settings.domStorageEnabled = true
        settings.databaseEnabled = true

        // Performance
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.builtInZoomControls = false
        settings.displayZoomControls = false
        settings.loadWithOverviewMode = true
        settings.useWideViewPort = true
        settings.setSupportMultipleWindows(false)

        // Media autoplay
        settings.mediaPlaybackRequiresUserGesture = true

        // Mixed content — allow from https to http for cover images
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE

        // Enable hardware acceleration
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null)

        // Add JavaScript interface
        webView.addJavascriptInterface(webAppBridge, "AndroidBridge")

        // WebView clients
        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                progressBar.visibility = View.VISIBLE
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                progressBar.visibility = View.GONE
                swipeRefresh.isRefreshing = false

                // Process any pending shared URL after page loads
                pendingSharedUrl?.let { url ->
                    injectSharedUrl(url)
                    pendingSharedUrl = null
                }
            }

            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                return false
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                super.onProgressChanged(view, newProgress)
                progressBar.progress = newProgress
                if (newProgress == 100) {
                    progressBar.visibility = View.GONE
                }
            }
        }
    }

    private fun loadFrontend() {
        // Load from local assets — bundled HTML for reliability and offline support
        webView.loadUrl("file:///android_asset/index.html")
    }

    private fun handleSharedUrl(intent: Intent?) {
        if (intent?.action != Intent.ACTION_SEND) return
        val sharedUrl = intent.getStringExtra(Intent.EXTRA_TEXT) ?: return

        // Clean the URL (share intents often include "Check this out: http://..." etc.)
        val cleanUrl = extractUrl(sharedUrl) ?: return

        if (webView.isFullyLoaded()) {
            injectSharedUrl(cleanUrl)
        } else {
            pendingSharedUrl = cleanUrl
        }
    }

    private fun injectSharedUrl(url: String) {
        val escapedUrl = url.replace("'", "\\'")
        webView.evaluateJavascript(
            "window.pendingSharedUrl = '$escapedUrl'; " +
            "if (typeof handleNativeSharedData === 'function') handleNativeSharedData();",
            null
        )
        // Also try native metadata extraction
        webAppBridge.extractMetadata(url)
    }

    private fun extractUrl(text: String): String? {
        val urlPattern = Regex("https?://[^\\s]+")
        val match = urlPattern.find(text)
        return match?.value
    }

    private fun WebView.isFullyLoaded(): Boolean {
        return progress == 100
    }

    private fun applyWindowInsets() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = android.graphics.Color.TRANSPARENT
        window.navigationBarColor = android.graphics.Color.TRANSPARENT

        val controller = WindowInsetsControllerCompat(window, webView)
        controller.isAppearanceLightStatusBars = true
        controller.isAppearanceLightNavigationBars = true
    }
}
