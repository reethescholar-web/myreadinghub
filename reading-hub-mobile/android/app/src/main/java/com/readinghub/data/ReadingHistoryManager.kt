package com.readinghub.data

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

/**
 * ReadingHistoryManager — maintains a local history of recently opened entries.
 *
 * Features:
 *   - Recently Opened (entries viewed in the modal)
 *   - Last Read (entries with "Reading" status)
 *   - Last Shared (entries added via share intent)
 *
 * This data lives only on-device and does not sync to Google Sheets.
 */
class ReadingHistoryManager(context: Context) {

    private val prefs: SharedPreferences =
        context.getSharedPreferences("reading_hub_history", Context.MODE_PRIVATE)

    companion object {
        private const val KEY_HISTORY = "reading_history"
        private const val MAX_ENTRIES = 100
    }

    data class HistoryEntry(
        val id: String,
        val title: String,
        val timestamp: Long
    )

    /**
     * Add an entry to the reading history.
     */
    fun addEntry(entryId: String, title: String) {
        val history = getHistory().toMutableList()

        // Remove duplicate
        history.removeAll { it.id == entryId }

        // Add to front
        history.add(0, HistoryEntry(entryId, title, System.currentTimeMillis()))

        // Trim to max size
        val trimmed = if (history.size > MAX_ENTRIES) {
            history.subList(0, MAX_ENTRIES)
        } else {
            history
        }

        saveHistory(trimmed)
    }

    /**
     * Get reading history as a list.
     */
    fun getHistory(): List<HistoryEntry> {
        val json = prefs.getString(KEY_HISTORY, null) ?: return emptyList()
        return try {
            val array = JSONArray(json)
            (0 until array.length()).map { i ->
                val obj = array.getJSONObject(i)
                HistoryEntry(
                    id = obj.getString("id"),
                    title = obj.getString("title"),
                    timestamp = obj.getLong("timestamp")
                )
            }
        } catch (e: Exception) {
            emptyList()
        }
    }

    /**
     * Get reading history as JSON string (for the WebView bridge).
     */
    fun getHistoryJson(): String {
        val history = getHistory()
        val array = JSONArray()
        history.forEach { entry ->
            val obj = JSONObject()
            obj.put("id", entry.id)
            obj.put("title", entry.title)
            obj.put("timestamp", entry.timestamp)
            array.put(obj)
        }
        return array.toString()
    }

    /**
     * Clear reading history.
     */
    fun clearHistory() {
        prefs.edit().remove(KEY_HISTORY).apply()
    }

    private fun saveHistory(history: List<HistoryEntry>) {
        val array = JSONArray()
        history.forEach { entry ->
            val obj = JSONObject()
            obj.put("id", entry.id)
            obj.put("title", entry.title)
            obj.put("timestamp", entry.timestamp)
            array.put(obj)
        }
        prefs.edit().putString(KEY_HISTORY, array.toString()).apply()
    }
}
