import Foundation

/// WebAppBridge — handles native operations requested by the WebView JavaScript.
///
/// This is the iOS counterpart of Android's WebAppBridge.
/// It provides metadata extraction, haptic feedback, and external link handling.
class WebAppBridge {

    private let cacheManager = OfflineCacheManager()
    private let historyManager = ReadingHistoryManager()

    // MARK: - Metadata Extraction

    /// Fetches and parses metadata from a shared URL.
    /// Extracts: title, description, cover URL, type, chapter number.
    func extractMetadata(url urlString: String, completion: @escaping ([String: Any]?) -> Void) {
        guard let url = URL(string: urlString) else {
            completion(nil)
            return
        }

        URLSession.shared.dataTask(with: url) { data, response, error in
            guard let data = data,
                  let html = String(data: data, encoding: .utf8) else {
                DispatchQueue.main.async { completion(nil) }
                return
            }

            let metadata = self.parseMetadata(from: html, originalUrl: urlString)
            DispatchQueue.main.async {
                completion(metadata)
            }
        }.resume()
    }

    // MARK: - Private: HTML Parsing

    private func parseMetadata(from html: String, originalUrl: String) -> [String: Any] {
        var metadata: [String: Any] = ["url": originalUrl]

        // Extract og:title
        if let title = extractMetaProperty(html, "og:title") ?? extractHTMLTitle(html) {
            metadata["title"] = title
        }

        // Extract og:description
        if let desc = extractMetaProperty(html, "og:description")
            ?? extractMetaName(html, "description") {
            metadata["description"] = desc
        }

        // Extract og:image
        if let image = extractMetaProperty(html, "og:image") {
            metadata["coverUrl"] = image
        }

        // Extract og:site_name
        if let site = extractMetaProperty(html, "og:site_name") {
            metadata["siteName"] = site
        }

        // Determine type from domain
        let domain = (try? URL(string: originalUrl)?.host?.lowercased()) ?? ""
        if domain.contains("mangadex") || domain.contains("bato") ||
           domain.contains("vyvymanga") || domain.contains("manga") {
            metadata["type"] = "Manga"
        } else if domain.contains("novelupdates") || domain.contains("royalroad") ||
                  domain.contains("novel") {
            metadata["type"] = "Novel"
        } else if domain.contains("ao3") || domain.contains("archiveofourown") ||
                  domain.contains("fanfic") || domain.contains("fanfiction") {
            metadata["type"] = "Fanfic"
        } else if domain.contains("youtube") || domain.contains("netflix") ||
                  domain.contains("crunchyroll") {
            metadata["type"] = "Video"
        } else {
            metadata["type"] = "Website"
        }

        // Extract chapter number from URL
        let patterns = [
            try? NSRegularExpression(pattern: "(?:chapter|ch|c)[-.\s]?(\\d+)", options: .caseInsensitive),
            try? NSRegularExpression(pattern: "/(\\d+)(?:/|$)")
        ]
        for pattern in patterns.compactMap({ $0 }) {
            let range = NSRange(originalUrl.startIndex..., in: originalUrl)
            if let match = pattern.firstMatch(in: originalUrl, range: range),
               match.numberOfRanges > 1 {
                metadata["chapter"] = (originalUrl as NSString).substring(with: match.range(at: 1))
                break
            }
        }

        return metadata
    }

    private func extractMetaProperty(_ html: String, _ property: String) -> String? {
        let pattern = "<meta\\s+(?:[^>]*?\\s+)?property=\"\(property)\"\\s+content=\"([^\"]*)\""
        guard let regex = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive])
        else { return nil }
        let range = NSRange(html.startIndex..., in: html)
        guard let match = regex.firstMatch(in: html, range: range),
              match.numberOfRanges > 1
        else { return nil }
        let value = (html as NSString).substring(with: match.range(at: 1)).trimmingCharacters(in: .whitespaces)
        return value.isEmpty ? nil : value
    }

    private func extractMetaName(_ html: String, _ name: String) -> String? {
        let pattern = "<meta\\s+(?:[^>]*?\\s+)?name=\"\(name)\"\\s+content=\"([^\"]*)\""
        guard let regex = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive])
        else { return nil }
        let range = NSRange(html.startIndex..., in: html)
        guard let match = regex.firstMatch(in: html, range: range),
              match.numberOfRanges > 1
        else { return nil }
        let value = (html as NSString).substring(with: match.range(at: 1)).trimmingCharacters(in: .whitespaces)
        return value.isEmpty ? nil : value
    }

    private func extractHTMLTitle(_ html: String) -> String? {
        let pattern = "<title[^>]*>([^<]*)</title>"
        guard let regex = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive])
        else { return nil }
        let range = NSRange(html.startIndex..., in: html)
        guard let match = regex.firstMatch(in: html, range: range),
              match.numberOfRanges > 1
        else { return nil }
        let value = (html as NSString).substring(with: match.range(at: 1)).trimmingCharacters(in: .whitespaces)
        return value.isEmpty ? nil : value
    }
}
