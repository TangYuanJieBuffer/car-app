import SwiftUI
import WidgetKit

private func wImage(_ name: String) -> Image {
    if let ui = UIImage(named: name) { return Image(uiImage: ui) }
    return Image(name)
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
        let next = Calendar.current.date(byAdding: .minute, value: 15, to: now) ?? now
        completion(Timeline(entries: [CarEntry(date: now, data: CarWidgetData.load())],
                            policy: .after(next)))
    }
}

private func numLine(_ value: String, _ unit: String, _ s: CGFloat) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 1 * s) {
        Text(value)
            .font(.system(size: 30 * s, weight: .bold))
            .foregroundColor(Color(red: 16/255, green: 18/255, blue: 22/255))
            .lineLimit(1)
        Text(unit)
            .font(.system(size: 20 * s))
            .foregroundColor(Color(red: 150/255, green: 154/255, blue: 162/255))
    }
}

struct CarWidgetView: View {
    var entry: CarEntry

    var body: some View {
        GeometryReader { geo in
            let s = geo.size.width / 620.0
            let d = entry.data
            Link(destination: URL(string: "panamerademo://")!) {
                ZStack(alignment: .topLeading) {
                    wImage("widget_bg_clean")
                        .resizable()
                        .frame(width: geo.size.width, height: geo.size.height)

                    Text(d.model)
                        .font(.system(size: 28 * s, weight: .bold))
                        .foregroundColor(Color(red: 16/255, green: 18/255, blue: 22/255))
                        .lineLimit(1)
                        .minimumScaleFactor(0.65)
                        .offset(x: 17 * s, y: 33 * s)

                    numLine(d.fuel, "%", s)
                        .frame(width: 135 * s, alignment: .trailing)
                        .offset(x: 465 * s, y: 113 * s)

                    numLine(d.range, "km", s)
                        .frame(width: 150 * s, alignment: .trailing)
                        .offset(x: 450 * s, y: 164 * s)

                    numLine(d.mile, "km", s)
                        .frame(width: 155 * s, alignment: .trailing)
                        .offset(x: 445 * s, y: 215 * s)
                }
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
                    .containerBackground(for: .widget) { Color.white }
            } else {
                CarWidgetView(entry: entry).background(Color.white)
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
