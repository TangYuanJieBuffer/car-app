import Foundation

/// 主 App 与桌面组件共享的车辆信息（App Group）
struct CarWidgetData {
    var model: String = "梅赛德斯-迈巴赫 S 480 4MATIC"
    var range: String = "167"
    var fuel: String = "21%"
    var syncedAt: Double = 0

    static let group = "group.com.benz.demo.s480.widgetdata"
    static let prefKey = "com_benz_demo_s480_widget_data"

    static func load() -> CarWidgetData {
        guard let dict = UserDefaults(suiteName: group)?.dictionary(forKey: prefKey) as? [String: String] else {
            return CarWidgetData()
        }
        func pick(_ key: String, _ fallback: String) -> String {
            let v = dict[key]?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            return v.isEmpty ? fallback : v
        }
        var d = CarWidgetData()
        d.model = pick("model", d.model)
        d.range = pick("range", d.range)
        d.fuel = pick("fuel", d.fuel)
        d.syncedAt = Double(dict["syncedAt"] ?? "") ?? 0
        return d
    }

    /// 网页 /__w 推送过来的字段（空值沿用已保存值）
    static func save(_ patch: [String: String]) {
        let ud = UserDefaults(suiteName: group)
        var dict = (ud?.dictionary(forKey: prefKey) as? [String: String]) ?? [:]
        for (k, v) in patch {
            let val = v.trimmingCharacters(in: .whitespacesAndNewlines)
            if !val.isEmpty { dict[k] = val }
        }
        if dict["syncedAt"] == nil {
            dict["syncedAt"] = String(Date().timeIntervalSince1970)
        }
        ud?.set(dict, forKey: prefKey)
        ud?.synchronize()
    }
}
