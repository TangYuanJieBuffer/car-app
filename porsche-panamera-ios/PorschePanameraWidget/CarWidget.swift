import SwiftUI
import WidgetKit

// 组件图片走 Assets.car（UIImage(named:)），散装 PNG 会静默空白
private func wImage(_ name: String) -> Image {
    if let ui = UIImage(named: name) { return Image(uiImage: ui) }
    return Image(name)
}

struct CarEntry: TimelineEntry { let date: Date }

struct CarProvider: TimelineProvider {
    func placeholder(in context: Context) -> CarEntry { CarEntry(date: Date()) }
    func getSnapshot(in context: Context, completion: @escaping (CarEntry) -> Void) { completion(CarEntry(date: Date())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<CarEntry>) -> Void) {
        let next = Calendar.current.date(byAdding: .minute, value: 30, to: Date()) ?? Date()
        completion(Timeline(entries: [CarEntry(date: Date())], policy: .after(next)))
    }
}

struct CarWidgetView: View {
    var entry: CarEntry
    var body: some View {
        GeometryReader { geo in
            // preview 图就是安卓组件渲染成品，铺满即 1:1；整块透明热区点回 App
            Link(destination: URL(string: "panamerademo://")!) {
                wImage("widget_bg")
                    .resizable()
                    .frame(width: geo.size.width, height: geo.size.height)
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
        .configurationDisplayName("保时捷车控")
        .description("车辆状态与远程控制入口")
        .supportedFamilies([.systemMedium])
    }
}

@main
struct CarWidgetBundle: WidgetBundle {
    var body: some Widget { CarWidget() }
}
