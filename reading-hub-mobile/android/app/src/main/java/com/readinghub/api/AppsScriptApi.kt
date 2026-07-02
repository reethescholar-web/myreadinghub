package com.readinghub.api

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

/**
 * AppsScriptApi — native HTTP client for the Google Apps Script REST API.
 *
 * This provides an alternative to using fetch() from the WebView.
 * It can be used for background sync, offline queue, and
 * for operations that should continue even if the WebView is closed.
 *
 * Currently, the primary communication path is fetch() from the WebView
 * (simpler, keeps logic in the frontend). This class is available for:
 *   - Background data sync
 *   - Offline operation queue
 *   - Push notification integration (future)
 */
class AppsScriptApi(private val apiUrl: String) {

    data class ApiResponse(
        val success: Boolean,
        val data: Any?,
        val error: String?
    )

    /**
     * Generic API call to the Apps Script backend.
     */
    suspend fun call(action: String, data: Any? = null): ApiResponse {
        return withContext(Dispatchers.IO) {
            try {
                val payload = JSONObject().apply {
                    put("action", action)
                    if (data != null) put("data", data)
                }

                val url = URL(apiUrl)
                val connection = url.openConnection() as HttpURLConnection
                connection.requestMethod = "POST"
                connection.doOutput = true
                connection.connectTimeout = 15000
                connection.readTimeout = 15000
                connection.setRequestProperty("Content-Type", "application/json")

                val writer = OutputStreamWriter(connection.outputStream)
                writer.write(payload.toString())
                writer.flush()
                writer.close()

                val responseCode = connection.responseCode
                val reader = BufferedReader(
                    InputStreamReader(
                        if (responseCode in 200..299) connection.inputStream
                        else connection.errorStream,
                        "UTF-8"
                    )
                )
                val responseText = reader.readText()
                reader.close()
                connection.disconnect()

                val json = JSONObject(responseText)
                ApiResponse(
                    success = json.optBoolean("success", false),
                    data = json.opt("data"),
                    error = json.optString("error", null)
                )
            } catch (e: Exception) {
                ApiResponse(
                    success = false,
                    data = null,
                    error = e.message
                )
            }
        }
    }

    suspend fun getEntries(): ApiResponse = call("getEntries")
    suspend fun addEntry(data: Any): ApiResponse = call("addEntry", data)
    suspend fun updateEntry(data: Any): ApiResponse = call("updateEntry", data)
    suspend fun deleteEntry(id: String): ApiResponse = call("deleteEntry", mapOf("id" to id))
    suspend fun incrementRereadability(id: String): ApiResponse = call("incrementRereadability", mapOf("id" to id))
    suspend fun getTags(): ApiResponse = call("getTags")
    suspend fun saveTags(tags: Any): ApiResponse = call("saveTags", tags)
}
