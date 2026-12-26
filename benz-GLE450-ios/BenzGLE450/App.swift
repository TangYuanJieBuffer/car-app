import UIKit
import WidgetKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        let w = UIWindow(frame: UIScreen.main.bounds)
        let vc = RootViewController()
        w.rootViewController = vc
        w.makeKeyAndVisible()
        window = w
        return true
    }

    /// 打开 App 或切回前台时立刻重载组件时间线，保证「同步于」时间即时更新
    func applicationDidBecomeActive(_ application: UIApplication) {
        WidgetCenter.shared.reloadAllTimelines()
    }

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
