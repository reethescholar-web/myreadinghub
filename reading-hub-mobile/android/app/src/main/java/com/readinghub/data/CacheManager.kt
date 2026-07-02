package com.readinghub.data

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray

/**
 * CacheManager — manages local offline cache of the library.
 *
 * The library data is stored as JSON in SharedPreferences.
 * When the app is offline, the frontend can request cached data
 * instead of making API calls.
 *
 * Cache is updated every time the library loads successfully.
 */
class CacheManager(context: Context) {

    private val prefs: SharedPreferences =
        context.getSharedPreferences("reading_hub_cache", Context.MODE_PRIVATE)

    companion object {
        private const val KEY_LIBRARY = "library_cache"
        private const val KEY_TIMESTAMP = "cache_timestamp"
        private const val MAX_AGE_MS = 24 * 60 * 60 * 1000L // 24 hours
    }

    /**
     * Save library data to cache.
     */
    fun cacheLibrary(jsonData: String) {
        prefs.edit()
            .putString(KEY_LIBRARY, jsonData)
            .putLong(KEY_TIMESTAMP, System.currentTimeMillis())
            .apply()
    }

    /**
     * Get cached library data, or null if no cache exists.
     */
    fun getCachedLibrary(): String? {
        return prefs.getString(KEY_LIBRARY, null)
    }

    /**
     * Check if cache exists.
     */
    fun hasCache(): Boolean {
        return prefs.contains(KEY_LIBRARY)
    }

    /**
     * Check if cache is still fresh.
     */
    fun isCacheFresh(): Boolean {
        val timestamp = prefs.getLong(KEY_TIMESTAMP, 0L)
        return (System.currentTimeMillis() - timestamp) < MAX_AGE_MS
    }

    /**
     * Clear the cache.
     */
    fun clearCache() {
        prefs.edit()
            .remove(KEY_LIBRARY)
            .remove(KEY_TIMESTAMP)
            .apply()
    }
}
