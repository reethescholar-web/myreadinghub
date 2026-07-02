import Foundation

/// OfflineCacheManager — manages local offline cache of the library.
///
/// Stores library data as JSON in UserDefaults.
/// When offline, the WebView can request cached data.
class OfflineCacheManager {

    private let defaults = UserDefaults.standard

    private enum Keys {
        static let library = "reading_hub_cache_library"
        static let timestamp = "reading_hub_cache_timestamp"
    }

    private let maxAge: TimeInterval = 24 * 60 * 60 // 24 hours

    /// Save library data to cache.
    func cacheLibrary(_ jsonData: String) {
        defaults.set(jsonData, forKey: Keys.library)
        defaults.set(Date().timeIntervalSince1970, forKey: Keys.timestamp)
    }

    /// Get cached library data, or nil if no cache exists.
    func getCachedLibrary() -> String? {
        return defaults.string(forKey: Keys.library)
    }

    /// Check if cache exists.
    var hasCache: Bool {
        return defaults.string(forKey: Keys.library) != nil
    }

    /// Check if cache is still fresh.
    var isCacheFresh: Bool {
        let timestamp = defaults.double(forKey: Keys.timestamp)
        return Date().timeIntervalSince1970 - timestamp < maxAge
    }

    /// Clear the cache.
    func clearCache() {
        defaults.removeObject(forKey: Keys.library)
        defaults.removeObject(forKey: Keys.timestamp)
    }
}
