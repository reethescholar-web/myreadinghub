import UIKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {

    var window: UIWindow?

    func scene(
        _ scene: UIScene,
        willConnectTo session: UISceneSession,
        options connectionOptions: UIScene.ConnectionOptions
    ) {
        guard let windowScene = scene as? UIWindowScene else { return }

        let window = UIWindow(windowScene: windowScene)
        let viewController = ViewController()

        window.rootViewController = viewController
        self.window = window
        window.makeKeyAndVisible()

        // Handle URL contexts from share intents
        if let urlContext = connectionOptions.urlContexts.first {
            viewController.handleSharedUrl(urlContext.url.absoluteString)
        }
    }

    // Called when the app is opened via URL scheme or share intent
    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        guard let viewController = window?.rootViewController as? ViewController else { return }
        if let urlContext = URLContexts.first {
            viewController.handleSharedUrl(urlContext.url.absoluteString)
        }
    }
}
