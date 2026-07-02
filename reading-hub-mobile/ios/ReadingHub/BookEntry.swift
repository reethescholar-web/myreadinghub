import Foundation

/// BookEntry — data model matching the Google Sheets schema.
struct BookEntry: Codable {
    let id: String
    let title: String
    let author: String
    let type: String
    let genre: String
    let status: String
    let rating: String
    let progress: String
    let couple: String
    let tags: String
    let favorite: Bool
    let coverUrl: String
    let dateAdded: String
    let link: String
    let notes: String
    let rereadability: Int
    let lastCookedDate: String

    enum CodingKeys: String, CodingKey {
        case id = "ID"
        case title = "Title"
        case author = "Author"
        case type = "Type"
        case genre = "Genre"
        case status = "Status"
        case rating = "Rating"
        case progress = "Progress"
        case couple = "Couple"
        case tags = "Tags"
        case favorite = "Favorite"
        case coverUrl = "CoverUrl"
        case dateAdded = "DateAdded"
        case link = "Link"
        case notes = "Notes"
        case rereadability = "Rereadability"
        case lastCookedDate = "LastCookedDate"
    }
}
