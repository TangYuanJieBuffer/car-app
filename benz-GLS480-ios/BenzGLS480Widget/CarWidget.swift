import SwiftUI
import WidgetKit

private func wImage(_ name: String) -> Image {
    if let ui = UIImage(named: name) { return Image(uiImage: ui) }
    return Image(name)
}

private func syncLabel(_ ts: Double) -> String {
    let date = ts > 0 ? Date(timeIntervalSince1970: ts) : Date()
    let f = DateFormatter()
    f.locale = Locale(identifier: "zh_CN")
    f.dateFormat = "yyyy/MM/dd - HH:mm"
    return "同步于 " + f.string(from: date)
}

struct CarEntry: TimelineEntry {
    let date: Date
    let data: CarWidgetData
}

struct CarProvider: TimelineProvider {
    func placeholder(in context: Context) -> CarEntry {
        CarEntry(date: Date(), data: CarWidgetData())
    }
    func getSnapshot(in context: Context, completion: @escaping (CarEntry) -> Void) {
        completion(CarEntry(date: Date(), data: CarWidgetData.load()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<CarEntry>) -> Void) {
        let now = Date()
        let cal = Calendar.current
        var entries: [CarEntry] = []
        var cur = cal.date(bySetting: .second, value: 0, of: now) ?? now
        let d = CarWidgetData.load()
        for _ in 0..<60 {
            entries.append(CarEntry(date: cur, data: d))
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
            let s = w / 902.0
            let d = entry.data
            ZStack(alignment: .topLeading) {
                Link(destination: URL(string: "gls480demo://")!) {
                    wImage("widget_bg_clean")
                        .resizable()
                        .frame(width: w, height: h)
                }
                Text(d.model)
                    .font(.system(size: 44 * s, weight: .light))
                    .foregroundColor(.white)
                    .lineLimit(1)
                    .minimumScaleFactor(0.55)
                    .offset(x: 43 * s, y: 36 * s)

                Text(d.range + " 公里")
                    .font(.system(size: 38 * s, weight: .bold))
                    .foregroundColor(.white)
                    .lineLimit(1)
                    .offset(x: 100 * s, y: 106 * s)

                Rectangle()
                    .fill(Color.white.opacity(0.55))
                    .frame(width: 1.5 * s, height: 34 * s)
                    .offset(x: 268 * s, y: 113 * s)

                Text(d.fuel)
                    .font(.system(size: 38 * s, weight: .bold))
                    .foregroundColor(.white)
                    .lineLimit(1)
                    .offset(x: 305 * s, y: 106 * s)

                Text(syncLabel(d.syncedAt))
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
