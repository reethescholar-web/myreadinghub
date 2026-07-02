import Foundation

/// ReadingHistoryManager — maintains a local history of recently opened entries.
///
/// Stores history as JSON array in UserDefaults.
/// Data lives only on-device and does not sync to Google Sheets.
class ReadingHistoryManager {

    private let defaults = UserDefaults.standard
    private let key = "reading_hub_history"
    private let maxEntries = 100

    struct HistoryEntry: Codable {
        let id: String
        let title: String
        let timestamp: TimeInterval
    }

    /// Add an entry to the reading history.
    func addEntry(id: String, title: String) {
        var history = getHistory()

        // Remove duplicate
        history.removeAll { $0.id == id }

        // Add to front
        let entry = HistoryEntry(id: id, title: title, timestamp: Date().timeIntervalSince1970)
        history.insert(entry, at: 0)

        // Trim to max size
        if history.count > maxEntries {
            history = Array(history.prefix(maxEntries))
        }

        saveHistory(history)
    }

    /// Get reading history.
    func getHistory() -> [HistoryEntry] {
        guard let data = defaults.data(forKey: key) else { return [] }
        return (try? JSONDecoder().decode([HistoryEntry].self, from: data)) ?? []
    }

    /// Get reading history as JSON string (for the WebView bridge).
    func getHistoryJson() -> String {
        let history = getHistory()
        guard let data = try? JSONEncoder().encode(history),
              let json = String(data: data, encoding: .utf8) else { return "[]" }
        return json
    }

    /// Clear reading history.
    func clearHistory() {
        defaults.removeObject(forKey: key)
    }

    private func saveHistory(_ history: [HistoryEntry]) {
        guard let data = try? JSONEncoder().encode(history) else { return }
        defaults.set(data, forKey: key)
    }
}
