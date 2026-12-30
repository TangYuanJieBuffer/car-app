import Foundation

/// 主 App 与桌面组件共享的车辆信息（App Group）
struct CarWidgetData {
    var name: String = "卫士"
    var range: String = "553km"
    var battery: String = "35%"
    var mile: String = "总里程: 27430 km"
    var lock: String = "未上锁"
    var time: String = "20:08 更新"
    var loc: String = "山西省 太原市 小店区"
    var doors: String = "所有车门和车窗已关闭"

    static let group = "group.com.defender.demo.widgetdata"
    static let prefKey = "com_defender_demo_app_widget_data"

    /// 自签工具可能把 App Group 重写为 group.<TeamID>.<原名>；
    /// 主 App 与 Widget 扩展分别签名时两边可能不一致，故对所有候选 ID 双写双读
    static var groupIDs: [String] {
        var ids = [group]
        if let tid = signingTeamID(), !tid.isEmpty {
            let suffix = group.hasPrefix("group.") ? String(group.dropFirst("group.".count)) : group
            let prefixed = "group.\(tid).\(suffix)"
            if !ids.contains(prefixed) { ids.append(prefixed) }
        }
        return ids
    }

    private static func signingTeamID() -> String? {
        var appURL = Bundle.main.bundleURL
        if appURL.pathExtension == "appex" {
            appURL = appURL.deletingLastPathComponent().deletingLastPathComponent()
        }
        let prov = appURL.appendingPathComponent("embedded.mobileprovision")
        guard let data = try? Data(contentsOf: prov),
              let text = String(data: data, encoding: .isoLatin1),
              let k = text.range(of: "<key>TeamIdentifier</key>"),
              let a = text.range(of: "<array>", range: k.upperBound..<text.endIndex),
              let b = text.range(of: "</array>", range: a.upperBound..<text.endIndex) else { return nil }
        for part in text[a.upperBound..<b.lowerBound].components(separatedBy: "<string>").dropFirst() {
            let tid = part.components(separatedBy: "</string>").first ?? ""
            if !tid.isEmpty { return tid }
        }
        return nil
    }

    private static func stores() -> [UserDefaults] {
        groupIDs.compactMap { UserDefaults(suiteName: $0) }
    }

    private static func storedDict() -> [String: String]? {
        for ud in stores() {
            if let dict = ud.dictionary(forKey: prefKey) as? [String: String], !dict.isEmpty {
                return dict
            }
        }
        return nil
    }

    static func load() -> CarWidgetData {
        guard let dict = storedDict() else { return CarWidgetData() }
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
        for ud in stores() {
            var dict = (ud.dictionary(forKey: prefKey) as? [String: String]) ?? [:]
            for (k, v) in patch {
                let val = v.trimmingCharacters(in: .whitespacesAndNewlines)
                if !val.isEmpty { dict[k] = val }
            }
            ud.set(dict, forKey: prefKey)
            ud.synchronize()
        }
    }
}
