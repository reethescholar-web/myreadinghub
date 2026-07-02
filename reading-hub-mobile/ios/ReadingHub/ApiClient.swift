import Foundation

/// ApiClient — native HTTP client for the Google Apps Script REST API.
///
/// Provides an alternative to WebView fetch() for background operations.
/// Currently, the primary communication path is fetch() from the WebView.
/// This class is available for background sync and offline operation queue.
class ApiClient {

    private let apiUrl: String

    struct ApiResponse {
        let success: Bool
        let data: Any?
        let error: String?
    }

    init(apiUrl: String = "YOUR_APPS_SCRIPT_DEPLOYMENT_URL") {
        self.apiUrl = apiUrl
    }

    /// Generic API call to the Apps Script backend.
    func call(action: String, data: Any? = nil) async throws -> ApiResponse {
        var payload: [String: Any] = ["action": action]
        if let data = data {
            payload["data"] = data
        }

        let jsonData = try JSONSerialization.data(withJSONObject: payload)

        var request = URLRequest(url: URL(string: apiUrl)!)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = jsonData
        request.timeoutInterval = 15

        let (responseData, _) = try await URLSession.shared.data(for: request)
        let json = try JSONSerialization.jsonObject(with: responseData) as? [String: Any]

        return ApiResponse(
            success: json?["success"] as? Bool ?? false,
            data: json?["data"],
            error: json?["error"] as? String
        )
    }

    func getEntries() async throws -> ApiResponse {
        return try await call(action: "getEntries")
    }

    func addEntry(_ data: Any) async throws -> ApiResponse {
        return try await call(action: "addEntry", data: data)
    }

    func updateEntry(_ data: Any) async throws -> ApiResponse {
        return try await call(action: "updateEntry", data: data)
    }

    func deleteEntry(id: String) async throws -> ApiResponse {
        return try await call(action: "deleteEntry", data: ["id": id])
    }

    func incrementRereadability(id: String) async throws -> ApiResponse {
        return try await call(action: "incrementRereadability", data: ["id": id])
    }

    func getTags() async throws -> ApiResponse {
        return try await call(action: "getTags")
    }

    func saveTags(_ tags: Any) async throws -> ApiResponse {
        return try await call(action: "saveTags", data: tags)
    }
}
