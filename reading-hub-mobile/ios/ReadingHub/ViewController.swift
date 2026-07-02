import UIKit
import WebKit

/// ViewController — hosts the Reading Hub frontend in a WKWebView.
///
/// Architecture:
///   - WKWebView loads the bundled HTML from the app bundle
///   - WkWebView.configuration.userContentController provides JS ↔ Swift bridge
///   - Pull-to-refresh via UIRefreshControl
///   - Share intents received via SceneDelegate are forwarded to the WebView
class ViewController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {

    // MARK: - Properties

    private var webView: WKWebView!
    private var progressBar: UIProgressView!
    private var refreshControl: UIRefreshControl!
    private var pendingSharedUrl: String?

    private let webAppBridge = WebAppBridge()
    private var observations: [NSKeyValueObservation] = []

    // MARK: - Lifecycle

    override func viewDidLoad() {
        super.viewDidLoad()
        setupWebView()
        setupProgressBar()
        setupRefreshControl()
        setupObservers()
        loadFrontend()
    }

    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        adjustWebViewInsets()
    }

    deinit {
        observations.forEach { $0.invalidate() }
    }

    // MARK: - Public: Share Intent Handling

    /// Called by SceneDelegate when a URL is shared into the app.
    func handleSharedUrl(_ urlString: String) {
        guard !urlString.isEmpty else { return }

        // Clean the URL (share intents often include surrounding text)
        let cleanUrl = extractUrl(from: urlString) ?? urlString

        if webView?.isLoading == false {
            injectSharedUrl(cleanUrl)
            webAppBridge.extractMetadata(url: cleanUrl) { [weak self] metadata in
                self?.injectMetadata(metadata)
            }
        } else {
            pendingSharedUrl = cleanUrl
        }
    }

    // MARK: - WKNavigationDelegate

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        progressBar.setProgress(1.0, animated: true)
        UIView.animate(withDuration: 0.3) {
            self.progressBar.alpha = 0
        }
        refreshControl.endRefreshing()

        // Process pending shared URL
        if let url = pendingSharedUrl {
            injectSharedUrl(url)
            webAppBridge.extractMetadata(url: url) { [weak self] metadata in
                self?.injectMetadata(metadata)
            }
            pendingSharedUrl = nil
        }
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        progressBar.alpha = 1
        progressBar.setProgress(0.1, animated: false)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        refreshControl.endRefreshing()
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        // Open external links in Safari
        if navigationAction.navigationType == .linkActivated,
           let url = navigationAction.request.url,
           url.scheme?.hasPrefix("http") == true {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    // MARK: - WKScriptMessageHandler

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        switch message.name {
        case "openLink":
            guard let urlString = message.body as? String,
                  let url = URL(string: urlString) else { return }
            UIApplication.shared.open(url)

        case "hapticFeedback":
            UIImpactFeedbackGenerator(style: .light).impactOccurred()

        case "extractMetadata":
            guard let urlString = message.body as? String else { return }
            webAppBridge.extractMetadata(url: urlString) { [weak self] metadata in
                self?.injectMetadata(metadata)
            }

        case "log":
            if let log = message.body as? String {
                NSLog("[ReadingHub WebView] %@", log)
            }

        default:
            break
        }
    }

    // MARK: - Private Setup

    private func setupWebView() {
        let config = WKWebViewConfiguration()

        // Enable JavaScript
        let preferences = WKWebpagePreferences()
        preferences.allowsContentJavaScript = true
        config.defaultWebpagePreferences = preferences

        // JavaScript bridge
        config.userContentController.add(self, name: "openLink")
        config.userContentController.add(self, name: "hapticFeedback")
        config.userContentController.add(self, name: "extractMetadata")
        config.userContentController.add(self, name: "log")

        // Allow mixed content
        config.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")
        config.setValue(true, forKey: "allowUniversalAccessFromFileURLs")

        // DOM storage for localStorage
        let dataStore = WKWebsiteDataStore.default()
        config.websiteDataStore = dataStore

        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.scrollView.showsVerticalScrollIndicator = false
        webView.translatesAutoresizingMaskIntoConstraints = false

        // Set background color to match the paper theme
        webView.backgroundColor = UIColor(red: 0.984, green: 0.969, blue: 0.937, alpha: 1)
        webView.isOpaque = false

        view.addSubview(webView)

        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: view.topAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor)
        ])
    }

    private func setupProgressBar() {
        progressBar = UIProgressView(progressViewStyle: .bar)
        progressBar.translatesAutoresizingMaskIntoConstraints = false
        progressBar.trackTintColor = .clear
        progressBar.progressTintColor = UIColor(red: 0.161, green: 0.361, blue: 0.333, alpha: 1)
        progressBar.alpha = 0
        view.addSubview(progressBar)

        NSLayoutConstraint.activate([
            progressBar.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            progressBar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            progressBar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            progressBar.heightAnchor.constraint(equalToConstant: 3)
        ])
    }

    private func setupRefreshControl() {
        refreshControl = UIRefreshControl()
        refreshControl.tintColor = UIColor(red: 0.161, green: 0.361, blue: 0.333, alpha: 1)
        refreshControl.addTarget(self, action: #selector(refreshWebView), for: .valueChanged)
        webView.scrollView.refreshControl = refreshControl
    }

    private func setupObservers() {
        observations.append(
            webView.observe(\.estimatedProgress, options: [.new]) { [weak self] _, change in
                guard let self = self, let progress = change.newValue else { return }
                self.progressBar.setProgress(Float(progress), animated: true)
                if progress >= 1.0 {
                    UIView.animate(withDuration: 0.3) {
                        self.progressBar.alpha = 0
                    }
                } else if self.progressBar.alpha == 0 {
                    UIView.animate(withDuration: 0.3) {
                        self.progressBar.alpha = 1
                    }
                }
            }
        )
    }

    private func adjustWebViewInsets() {
        webView.scrollView.contentInset = UIEdgeInsets(
            top: view.safeAreaInsets.top,
            left: 0,
            bottom: view.safeAreaInsets.bottom,
            right: 0
        )
        webView.scrollView.scrollIndicatorInsets = webView.scrollView.contentInset
    }

    private func loadFrontend() {
        // Load bundled HTML from the app's bundle
        guard let htmlPath = Bundle.main.path(forResource: "index", ofType: "html") else {
            fatalError("Missing index.html in app bundle")
        }
        let htmlUrl = URL(fileURLWithPath: htmlPath)
        let htmlDir = htmlUrl.deletingLastPathComponent()
        webView.loadFileURL(htmlUrl, allowingReadAccessTo: htmlDir)
    }

    // MARK: - Private Actions

    @objc private func refreshWebView() {
        webView.reload()
    }

    private func injectSharedUrl(_ url: String) {
        let escapedUrl = url.replacingOccurrences(of: "'", with: "\\'")
        let js = """
        window.pendingSharedUrl = '\(escapedUrl)';
        if (typeof handleNativeSharedData === 'function') handleNativeSharedData();
        """
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    private func injectMetadata(_ metadata: [String: Any]?) {
        guard let metadata = metadata else { return }
        guard let jsonData = try? JSONSerialization.data(withJSONObject: metadata),
              let jsonString = String(data: jsonData, encoding: .utf8) else { return }

        let js = "if (typeof window.applySharedMetadata === 'function') window.applySharedMetadata(\(jsonString));"
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    private func extractUrl(from text: String) -> String? {
        guard let detector = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue) else {
            return nil
        }
        let matches = detector.matches(in: text, range: NSRange(text.startIndex..., in: text))
        return matches.first?.url?.absoluteString
    }
}
