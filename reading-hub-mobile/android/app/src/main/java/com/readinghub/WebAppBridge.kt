package com.readinghub

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import com.readinghub.data.CacheManager
import com.readinghub.data.ReadingHistoryManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL

/**
 * WebAppBridge — JavaScript interface exposed to the WebView as "AndroidBridge".
 *
 * This bridge enables:
 *   1. Haptic feedback (triggered from JS)
 *   2. Opening external links
 *   3. Metadata extraction from shared URLs
 *   4. Cache management
 *   5. Copy to clipboard
 */
class WebAppBridge(
    private val context: Context,
    private val webView: WebView
) {
    private val cacheManager = CacheManager(context)
    private val historyManager = ReadingHistoryManager(context)
    private val scope = CoroutineScope(Dispatchers.Main)

    /**
     * Called by the frontend JavaScript when a user clicks an external link.
     */
    @JavascriptInterface
    fun openLink(url: String) {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    /**
     * Trigger haptic feedback (short vibration).
     */
    @JavascriptInterface
    fun hapticFeedback() {
        val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val manager = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
            manager.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            vibrator.vibrate(
                VibrationEffect.createOneShot(30, VibrationEffect.DEFAULT_AMPLITUDE)
            )
        } else {
            @Suppress("DEPRECATION")
            vibrator.vibrate(30)
        }
    }

    /**
     * Copy text to clipboard.
     */
    @JavascriptInterface
    fun copyToClipboard(text: String) {
        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
        val clip = android.content.ClipData.newPlainText("Reading Hub", text)
        clipboard.setPrimaryClip(clip)
    }

    /**
     * Extract metadata from a shared URL.
     * Called by the frontend or automatically for share intents.
     * Results are injected back via applySharedMetadata().
     */
    @JavascriptInterface
    fun extractMetadata(url: String) {
        scope.launch {
            try {
                val metadata = fetchMetadata(url)
                if (metadata != null) {
                    val json = metadata.toString()
                    webView.evaluateJavascript(
                        "if (typeof window.applySharedMetadata === 'function') " +
                        "window.applySharedMetadata($json);",
                        null
                    )
                }
            } catch (e: Exception) {
                // Metadata extraction failed silently — fallback is handled by JS
            }
        }
    }

    /**
     * Get cached library data (for offline support).
     */
    @JavascriptInterface
    fun getCachedData(): String {
        return cacheManager.getCachedLibrary() ?: "[]"
    }

    /**
     * Save library data to cache.
     */
    @JavascriptInterface
    fun saveCachedData(jsonData: String) {
        cacheManager.cacheLibrary(jsonData)
    }

    /**
     * Get reading history.
     */
    @JavascriptInterface
    fun getReadingHistory(): String {
        return historyManager.getHistoryJson()
    }

    /**
     * Add entry to reading history.
     */
    @JavascriptInterface
    fun addToHistory(entryId: String, title: String) {
        historyManager.addEntry(entryId, title)
    }

    // ── Metadata Extraction ───────────────────────────────────────────────

    private suspend fun fetchMetadata(urlString: String): JSONObject? {
        return withContext(Dispatchers.IO) {
            try {
                val url = URL(urlString)
                val connection = url.openConnection() as HttpURLConnection
                connection.requestMethod = "GET"
                connection.connectTimeout = 10000
                connection.readTimeout = 10000
                connection.setRequestProperty(
                    "User-Agent",
                    "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 " +
                    "(KHTML, like Gecko) Chrome/120.0.6099.230 Mobile Safari/537.36"
                )
                connection.instanceFollowRedirects = true

                val reader = BufferedReader(InputStreamReader(connection.inputStream, "UTF-8"))
                val html = reader.readText()
                reader.close()
                connection.disconnect()

                parseMetadata(html, urlString)
            } catch (e: Exception) {
                null
            }
        }
    }

    private fun parseMetadata(html: String, originalUrl: String): JSONObject {
        val metadata = JSONObject()
        metadata.put("url", originalUrl)

        // Extract title from Open Graph / HTML
        val ogTitle = extractMetaProperty(html, "og:title")
        val htmlTitle = extractTagContent(html, "title")
        metadata.put("title", ogTitle ?: htmlTitle ?: "")

        // Extract description
        val ogDesc = extractMetaProperty(html, "og:description")
        val metaDesc = extractMetaName(html, "description")
        metadata.put("description", ogDesc ?: metaDesc ?: "")

        // Extract cover image
        val ogImage = extractMetaProperty(html, "og:image")
        metadata.put("coverUrl", ogImage ?: "")

        // Extract author (site-specific)
        val ogSite = extractMetaProperty(html, "og:site_name")
        metadata.put("siteName", ogSite ?: "")

        // Determine content type from domain
        val domain = try {
            Uri.parse(originalUrl).host?.lowercase() ?: ""
        } catch (e: Exception) { "" }

        val type = when {
            domain.contains("mangadex") || domain.contains("bato") ||
            domain.contains("vyvymanga") || domain.contains("manga") -> "Manga"
            domain.contains("novelupdates") || domain.contains("royalroad") ||
            domain.contains("novel") -> "Novel"
            domain.contains("ao3") || domain.contains("archiveofourown") ||
            domain.contains("fanfic") || domain.contains("fanfiction") -> "Fanfic"
            domain.contains("youtube") || domain.contains("netflix") ||
            domain.contains("crunchyroll") -> "Video"
            else -> "Website"
        }
        metadata.put("type", type)

        // Extract chapter number from URL
        val chapterPatterns = listOf(
            Regex("(?:chapter|ch|c)[-.\s]?(\\d+)", RegexOption.IGNORE_CASE),
            Regex("/(\\d+)(?:/|$)")
        )
        for (pattern in chapterPatterns) {
            val match = pattern.find(originalUrl)
            if (match != null) {
                metadata.put("chapter", match.groupValues[1])
                break
            }
        }

        return metadata
    }

    private fun extractMetaProperty(html: String, property: String): String? {
        val regex = Regex(
            "<meta\\s+(?:[^>]*?\\s+)?property=[\"']$property[\"']\\s+content=[\"']([^\"']*)[\"']",
            RegexOption.IGNORE_CASE
        )
        val match = regex.find(html)
        return match?.groupValues?.getOrNull(1)?.trim()?.takeIf { it.isNotEmpty() }
    }

    private fun extractMetaName(html: String, name: String): String? {
        val regex = Regex(
            "<meta\\s+(?:[^>]*?\\s+)?name=[\"']$name[\"']\\s+content=[\"']([^\"']*)[\"']",
            RegexOption.IGNORE_CASE
        )
        val match = regex.find(html)
        return match?.groupValues?.getOrNull(1)?.trim()?.takeIf { it.isNotEmpty() }
    }

    private fun extractTagContent(html: String, tag: String): String? {
        val regex = Regex("<$tag[^>]*>([^<]*)</$tag>", RegexOption.IGNORE_CASE)
        val match = regex.find(html)
        return match?.groupValues?.getOrNull(1)?.trim()?.takeIf { it.isNotEmpty() }
    }
}
