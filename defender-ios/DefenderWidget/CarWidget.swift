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

struct CarWidgetView: View {
    var entry: CarEntry

    var body: some View {
        GeometryReader { geo in
            let s = geo.size.height / 336.0
            let d = entry.data
            Link(destination: URL(string: "defenderdemo://")!) {
                ZStack(alignment: .topLeading) {
                    wImage("widget_bg_clean")
                        .resizable()
                        .frame(width: geo.size.width, height: geo.size.height)

                    Text(d.name)
                        .font(.system(size: 33 * s, weight: .bold))
                        .foregroundColor(Color(red: 22/255, green: 25/255, blue: 30/255))
                        .lineLimit(1)
                        .minimumScaleFactor(0.65)
                        .offset(x: 27 * s, y: 16 * s)

                    HStack(alignment: .firstTextBaseline, spacing: 8 * s) {
                        Text(d.range)
                            .font(.system(size: 40 * s, weight: .bold))
                            .foregroundColor(Color(red: 22/255, green: 25/255, blue: 30/255))
                            .lineLimit(1)
                        Text("/")
                            .font(.system(size: 32 * s))
                            .foregroundColor(Color(red: 118/255, green: 124/255, blue: 136/255))
                        Text(d.battery)
                            .font(.system(size: 32 * s))
                            .foregroundColor(Color(red: 100/255, green: 106/255, blue: 121/255))
                            .lineLimit(1)
                    }
                    .offset(x: 27 * s, y: 91 * s)

                    Text(d.mile)
                        .font(.system(size: 15 * s))
                        .foregroundColor(Color(red: 107/255, green: 113/255, blue: 128/255))
                        .lineLimit(1)
                        .offset(x: 27 * s, y: 162 * s)

                    HStack(alignment: .center, spacing: 9 * s) {
                        Text(d.lock)
                            .font(.system(size: 16 * s, weight: .bold))
                            .foregroundColor(d.lock.hasPrefix("未")
                                             ? Color(red: 224/255, green: 72/255, blue: 58/255)
                                             : Color(red: 43/255, green: 47/255, blue: 54/255))
                            .lineLimit(1)
                        Text(d.time)
                            .font(.system(size: 15 * s))
                            .foregroundColor(Color(red: 134/255, green: 139/255, blue: 150/255))
                            .lineLimit(1)
                    }
                    .offset(x: 51 * s, y: 202 * s)

                    Text(d.loc)
                        .font(.system(size: 15 * s))
                        .foregroundColor(Color(red: 139/255, green: 144/255, blue: 153/255))
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                        .offset(x: 27 * s, y: 288 * s)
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
                    .containerBackground(for: .widget) { Color.black }
            } else {
                CarWidgetView(entry: entry).background(Color.black)
            }
        }
        .configurationDisplayName("路虎车控")
        .description("车辆状态与远程控制入口")
        .supportedFamilies([.systemMedium])
    }
}

@main
struct CarWidgetBundle: WidgetBundle {
    var body: some Widget { CarWidget() }
}
