import SwiftUI
import WidgetKit

// 组件图片走 Assets.car（UIImage(named:)），散装 PNG 会静默空白
private func wImage(_ name: String) -> Image {
    if let ui = UIImage(named: name) { return Image(uiImage: ui) }
    return Image(name)
}

// 底图已擦除写死的旧日期，时间由 entry.date 动态渲染，每分钟自动走
struct CarEntry: TimelineEntry { let date: Date }

private func syncLabel(_ date: Date) -> String {
    let f = DateFormatter()
    f.locale = Locale(identifier: "zh_CN")
    f.dateFormat = "yyyy/MM/dd - HH:mm"
    return "同步于 " + f.string(from: date)
}

struct CarProvider: TimelineProvider {
    func placeholder(in context: Context) -> CarEntry { CarEntry(date: Date()) }
    func getSnapshot(in context: Context, completion: @escaping (CarEntry) -> Void) { completion(CarEntry(date: Date())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<CarEntry>) -> Void) {
        let now = Date()
        let cal = Calendar.current
        // 预生成未来 60 分钟每分钟一条，时间自动更新；到期后系统再请求新时间线
        var entries: [CarEntry] = []
        var cur = cal.date(bySetting: .second, value: 0, of: now) ?? now
        for _ in 0..<60 {
            entries.append(CarEntry(date: cur))
            cur = cal.date(byAdding: .minute, value: 1, to: cur) ?? cur
        }
        completion(Timeline(entries: entries, policy: .after(cur)))
    }
}

struct CarWidgetView: View {
    var entry: CarEntry
    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            let s = w / 338.0
            ZStack(alignment: .topLeading) {
                Link(destination: URL(string: "gls480demo://")!) {
                    wImage("widget_bg")
                        .resizable()
                        .frame(width: w, height: h)
                }
                // 「同步于」时间：底图已擦除固定旧日期，按 entry.date 动态渲染到原位置
                // 原图时间在 902x410 底图上宽 299px / 距右 45px；缩至 9.2pt 并显式缩进，避免溢出右边框
                Text(syncLabel(entry.date))
                    .font(.system(size: 9.2 * s, weight: .light))
                    .foregroundColor(Color.white.opacity(0.62))
                    .frame(width: w - 33 * s, alignment: .trailing)
                    .offset(x: 16.5 * s, y: h * 0.712 - 7 * s)
            }
        }
    }
}

struct CarWidget: Widget {
    let kind: String = "CarWidget"
    var body: some WidgetConfiguration {
        if #available(iOS 17.0, *) {
            return configuration.contentMarginsDisabled()
        }
        return configuration
    }
    private var configuration: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: CarProvider()) { entry in
            if #available(iOS 17.0, *) {
                CarWidgetView(entry: entry)
                    .containerBackground(for: .widget) { Color.black }
            } else {
                CarWidgetView(entry: entry).background(Color.black)
            }
        }
        .configurationDisplayName("迈巴赫车控")
        .description("车辆状态与远程控制入口")
        .supportedFamilies([.systemMedium])
    }
}

@main
struct CarWidgetBundle: WidgetBundle {
    var body: some Widget { CarWidget() }
}
