import SwiftUI
import WidgetKit
import UIKit

// 组件运行在独立进程里，SwiftUI 的 Image("name") 只认编译后的 Assets.car：
// 只放散装 PNG 会静默渲染成空白（真机表现为只剩文字、车图和图标全丢）。
// 所以统一走 UIImage(named:)（资源目录与 Bundle 根目录的 png 都能命中），再退回 Image(name)。
private func wImage(_ name: String) -> Image {
    if let ui = UIImage(named: name) { return Image(uiImage: ui) }
    return Image(name)
}

// MARK: - 数据

struct CarEntry: TimelineEntry {
    let date: Date
    let model: String
    let range: String
    let fuel: String
    let sync: String

    static let sample = CarEntry(date: Date(),
                                 model: "E 300 L 豪华型轿车",
                                 range: "167 公里",
                                 fuel: "21%",
                                 sync: "同步于 2026/12/12 - 16:42")
}

struct CarProvider: TimelineProvider {
    func placeholder(in context: Context) -> CarEntry { .sample }

    func getSnapshot(in context: Context, completion: @escaping (CarEntry) -> Void) {
        completion(.sample)
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<CarEntry>) -> Void) {
        // 不共享数据时组件只做静态展示，30 分钟刷新一次即可（视觉上几乎无变化）
        let next = Calendar.current.date(byAdding: .minute, value: 30, to: Date()) ?? Date()
        completion(Timeline(entries: [.sample], policy: .after(next)))
    }
}

// MARK: - 视图

struct CarWidgetView: View {
    var entry: CarEntry

    private let buttonHeight: CGFloat = 46

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            let k = w / 338.0        // 以 338pt（medium 宽度）为基准等比缩放

            ZStack(alignment: .topLeading) {
                wImage("widget_bg")
                    .resizable()
                    .scaledToFill()
                    .frame(width: w, height: h)
                    .clipped()

                // 车图：右下，压在按钮行上方
                HStack {
                    Spacer()
                    wImage("widget_car")
                        .resizable()
                        .scaledToFit()
                        .frame(width: 128 * k)
                        .padding(.trailing, 10 * k)
                }
                .frame(width: w, height: h, alignment: .bottom)
                .padding(.bottom, buttonHeight)

                VStack(alignment: .leading, spacing: 0) {
                    Text(entry.model)
                        .font(.system(size: 20.5 * k, weight: .light))
                        .foregroundColor(.white)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)

                    HStack(spacing: 6 * k) {
                        wImage("ic_w_pin")
                            .resizable()
                            .scaledToFit()
                            .frame(width: 12 * k, height: 11 * k)
                        Text(entry.range)
                            .font(.system(size: 14 * k, weight: .light))
                            .foregroundColor(.white)
                        Text("|")
                            .font(.system(size: 14 * k, weight: .ultraLight))
                            .foregroundColor(.white.opacity(0.35))
                        Text(entry.fuel)
                            .font(.system(size: 14 * k, weight: .light))
                            .foregroundColor(.white.opacity(0.9))
                    }
                    .padding(.top, 6 * k)

                    Spacer(minLength: 0)

                    Text(entry.sync)
                        .font(.system(size: 9.5 * k, weight: .regular))
                        .foregroundColor(.white.opacity(0.45))
                        .padding(.bottom, 6 * k)
                        .frame(maxWidth: .infinity, alignment: .trailing)
                }
                .padding(.top, 10 * k)
                .padding(.leading, 16 * k)
                .padding(.trailing, 14 * k)
                .padding(.bottom, buttonHeight + 4 * k)
                .frame(width: w, height: h, alignment: .topLeading)

                // 四个入口按钮：点按打开 App 对应页面
                HStack(spacing: 0) {
                    buttonLink(icon: "ic_w_lock", name: "lock", k: k)
                    divider(k)
                    buttonLink(icon: "ic_w_door", name: "door", k: k)
                    divider(k)
                    buttonLink(icon: "ic_w_window", name: "window", k: k)
                    divider(k)
                    buttonLink(icon: "ic_w_power", name: "engine", k: k)
                }
                .frame(width: w, height: buttonHeight)
                .frame(height: h, alignment: .bottom)
            }
        }
    }

    private func divider(_ k: CGFloat) -> some View {
        Rectangle()
            .fill(Color.white.opacity(0.18))
            .frame(width: 1, height: 14 * k)
    }

    private func buttonLink(icon: String, name: String, k: CGFloat) -> some View {
        Link(destination: URL(string: "benzdemo://act?name=\(name)")!) {
            wImage(icon)
                .resizable()
                .scaledToFit()
                .frame(height: 19 * k)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }
}

// MARK: - 组件声明

struct CarWidget: Widget {
    let kind: String = "CarWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: CarProvider()) { entry in
            if #available(iOS 17.0, *) {
                CarWidgetView(entry: entry)
                    .containerBackground(for: .widget) {
                        Color(red: 0.043, green: 0.047, blue: 0.055)
                    }
            } else {
                CarWidgetView(entry: entry)
                    .background(Color(red: 0.043, green: 0.047, blue: 0.055))
            }
        }
        .configurationDisplayName("奔驰车控")
        .description("车辆状态、里程与远程控制入口")
        .supportedFamilies([.systemMedium])
    }
}

@main
struct BenzWidgetBundle: WidgetBundle {
    var body: some Widget {
        CarWidget()
    }
}
