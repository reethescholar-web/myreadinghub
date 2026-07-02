import UIKit
import Social
import MobileCoreServices

/// ShareViewController — the iOS share sheet extension for Reading Hub.
///
/// When a user taps Share > Reading Hub from Safari or any app,
/// this extension receives the URL and opens the main Reading Hub app
/// via its custom URL scheme (readinghub://share?url=...).
///
/// This is the iOS equivalent of Android's ShareReceiverActivity.
class ShareViewController: SLComposeServiceViewController {

    override func isContentValid() -> Bool {
        return extractUrl() != nil
    }

    override func didSelectPost() {
        guard let url = extractUrl() else {
            return
        }

        // Open the main app via URL scheme
        let encodedUrl = url.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ""
        if let appUrl = URL(string: "readinghub://share?url=\(encodedUrl)") {
            _ = self.openURL(appUrl)
        }

        // Close the extension
        self.extensionContext?.completeRequest(returningItems: [], completionHandler: nil)
    }

    override func configurationItems() -> [Any]! {
        return []
    }

    private func extractUrl() -> String? {
        guard let item = extensionContext?.inputItems.first as? NSExtensionItem,
              let attachments = item.attachments else { return nil }

        for attachment in attachments {
            if attachment.hasItemConformingToTypeIdentifier(kUTTypeURL as String) {
                var result: String?
                let semaphore = DispatchSemaphore(value: 0)
                attachment.loadItem(forTypeIdentifier: kUTTypeURL as String, options: nil) { item, error in
                    if let url = item as? URL {
                        result = url.absoluteString
                    }
                    semaphore.signal()
                }
                semaphore.wait()
                if let url = result { return url }
            }

            if attachment.hasItemConformingToTypeIdentifier(kUTTypeText as String) {
                var result: String?
                let semaphore = DispatchSemaphore(value: 0)
                attachment.loadItem(forTypeIdentifier: kUTTypeText as String, options: nil) { item, error in
                    if let text = item as? String {
                        // Extract URL from text
                        let detector = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue)
                        let range = NSRange(text.startIndex..., in: text)
                        if let match = detector?.firstMatch(in: text, range: range) {
                            result = (text as NSString).substring(with: match.range)
                        }
                    }
                    semaphore.signal()
                }
                semaphore.wait()
                if let url = result { return url }
            }
        }
        return nil
    }

    // Helper to open URL from extension (uses private API workaround)
    @objc private func openURL(_ url: URL) -> Bool {
        var responder: UIResponder? = self
        while responder != nil {
            if let application = responder as? UIApplication {
                application.open(url, options: [:], completionHandler: nil)
                return true
            }
            responder = responder?.next
        }
        return false
    }
}
