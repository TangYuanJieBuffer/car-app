import Foundation

/// 主 App 与桌面组件共享的车辆信息（App Group）
struct CarWidgetData {
    var name: String = "猩猩的揽胜创世加长"
    var range: String = "583km"
    var battery: String = "75%"
    var mile: String = "总里程: 15230 km"
    var lock: String = "已上锁"
    var time: String = "刚刚更新"
    var loc: String = "山东省烟台市"
    var doors: String = "所有车门和车窗已关闭"

    static let group = "group.com.landrover.demo.lr"
    static let prefKey = "lr_widget_data"

    static func load() -> CarWidgetData {
        guard let dict = UserDefaults(suiteName: group)?.dictionary(forKey: prefKey) as? [String: String] else {
            return CarWidgetData()
        }
        func pick(_ key: String, _ fallback: String) -> String {
            let v = dict[key]?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            return v.isEmpty ? fallback : v
        }
        var d = CarWidgetData()
        d.name = pick("name", d.name)
        d.range = pick("range", d.range)
        d.battery = pick("battery", d.battery)
        d.mile = pick("mile", d.mile)
        d.lock = pick("lock", d.lock)
        d.time = pick("time", d.time)
        d.loc = pick("loc", d.loc)
        d.doors = pick("doors", d.doors)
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
