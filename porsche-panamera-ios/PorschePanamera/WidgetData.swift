import Foundation

/// 主 App 与桌面组件共享的车辆信息（App Group）
struct CarWidgetData {
    var model: String = "Panamera 行政加长尽享版"
    var fuel: String = "50"
    var range: String = "421"
    var mile: String = "9839"

    static let group = "group.com.porsche.demo.panamera.widgetdata"
    static let prefKey = "com_porsche_demo_panamera_widget_data"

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
        d.fuel = pick("fuel", d.fuel)
        d.range = pick("range", d.range)
        d.mile = pick("mile", d.mile)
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
        ud?.set(dict, forKey: prefKey)
        ud?.synchronize()
    }
}
