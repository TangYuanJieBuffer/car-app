import SwiftUI

@main
struct BenzApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    var body: some Scene {
        WindowGroup {
            WebRoot()
                .ignoresSafeArea()
                .preferredColorScheme(.light)
        }
    }
}

/// 承载 WKWebView，并负责把组件深链转发给网页
struct WebRoot: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> RootViewController {
        RootViewController()
    }

    func updateUIViewController(_ uiViewController: RootViewController, context: Context) {}
}

final class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ app: UIApplication,
                     open url: URL,
                     options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        // 组件按钮深链：benzdemo://act?name=lock
        let name = URLComponents(url: url, resolvingAgainstBaseURL: false)?
            .queryItems?.first(where: { $0.name == "name" })?.value
        NotificationCenter.default.post(name: .widgetAction, object: name)
        return true
    }
}

extension Notification.Name {
    static let widgetAction = Notification.Name("benz.widget.action")
}
