package com.readinghub.model

import org.json.JSONObject

/**
 * BookEntry — data model matching the Google Sheets schema.
 *
 * This mirrors the spreadsheet columns:
 *   ID, Title, Author, Type, Genre, Status, Rating, Progress,
 *   Couple, Tags, Favorite, CoverUrl, DateAdded, Link, Notes,
 *   Rereadability, LastCookedDate
 */
data class BookEntry(
    val id: String = "",
    val title: String = "",
    val author: String = "",
    val type: String = "",
    val genre: String = "",
    val status: String = "Queued",
    val rating: String = "",
    val progress: String = "",
    val couple: String = "",
    val tags: String = "",
    val favorite: Boolean = false,
    val coverUrl: String = "",
    val dateAdded: String = "",
    val link: String = "",
    val notes: String = "",
    val rereadability: Int = 0,
    val lastCookedDate: String = ""
) {
    companion object {
        fun fromJson(json: JSONObject): BookEntry {
            return BookEntry(
                id = json.optString("ID", ""),
                title = json.optString("Title", ""),
                author = json.optString("Author", ""),
                type = json.optString("Type", ""),
                genre = json.optString("Genre", ""),
                status = json.optString("Status", "Queued"),
                rating = json.optString("Rating", ""),
                progress = json.optString("Progress", ""),
                couple = json.optString("Couple", ""),
                tags = json.optString("Tags", ""),
                favorite = json.optBoolean("Favorite", false),
                coverUrl = json.optString("CoverUrl", ""),
                dateAdded = json.optString("DateAdded", ""),
                link = json.optString("Link", ""),
                notes = json.optString("Notes", ""),
                rereadability = json.optInt("Rereadability", 0),
                lastCookedDate = json.optString("LastCookedDate", "")
            )
        }
    }

    fun toJson(): JSONObject {
        return JSONObject().apply {
            put("ID", id)
            put("Title", title)
            put("Author", author)
            put("Type", type)
            put("Genre", genre)
            put("Status", status)
            put("Rating", rating)
            put("Progress", progress)
            put("Couple", couple)
            put("Tags", tags)
            put("Favorite", favorite)
            put("CoverUrl", coverUrl)
            put("DateAdded", dateAdded)
            put("Link", link)
            put("Notes", notes)
            put("Rereadability", rereadability)
            put("LastCookedDate", lastCookedDate)
        }
    }
}
