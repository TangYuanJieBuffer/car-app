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

// MARK: - 视图（1:1 移植安卓 res/layout/widget_car.xml，设计稿 350 × 155 dp）

struct CarWidgetView: View {
    var entry: CarEntry

    private let designW: CGFloat = 350   // widget_car.xml 的坐标基准（安卓预览图 700×310 = 350×155 @2x）
    private let designH: CGFloat = 155

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            let k = w / designW   // 所有 dp 数值乘以 k 换算成当前组件宽度的比例

            ZStack(alignment: .topLeading) {

                // 背景：对应安卓 ImageView scaleType="fitXY"，铺满整块
                wImage("widget_bg")
                    .resizable()
                    .frame(width: w, height: h)

                // 标题：start 16dp / top 7dp，20.5sp sans-serif-light 白色，单行省略
                Text(entry.model)
                    .font(.system(size: 20.5 * k, weight: .light))
                    .foregroundColor(.white)
                    .lineLimit(1)
                    .truncationMode(.tail)
                    .frame(width: w - 32 * k, alignment: .leading)
                    .padding(.leading, 16 * k)
                    .padding(.top, 7 * k)
                    .frame(width: w, height: h, alignment: .topLeading)

                // 第二行：start 18dp / top 39dp / 高 18dp
                // 定位图标 12×11 → 7.5dp → 续航 15sp(白, 字距 0.06em) → 分隔条 1.5×12(9dp 左右间距, 35% 白) → 电量 15sp(70% 白)
                HStack(spacing: 0) {
                    wImage("ic_w_pin")
                        .resizable()
                        .frame(width: 12 * k, height: 11 * k)

                    Text(entry.range)
                        .font(.system(size: 15 * k, weight: .light))
                        .tracking(0.9 * k)
                        .foregroundColor(.white)
                        .lineLimit(1)
                        .padding(.leading, 7.5 * k)

                    Rectangle()
                        .fill(Color.white.opacity(0.353))
                        .frame(width: 1.5 * k, height: 12 * k)
                        .padding(.leading, 9 * k)
                        .padding(.trailing, 9 * k)

                    Text(entry.fuel)
                        .font(.system(size: 15 * k, weight: .light))
                        .foregroundColor(.white.opacity(0.702))
                        .lineLimit(1)
                }
                .frame(height: 18 * k)
                .padding(.leading, 18 * k)
                .padding(.top, 39 * k)
                .frame(width: w, height: h, alignment: .topLeading)

                // 车图：145×57，距右 10dp / 距底 50dp（在四个按钮上方，不压按钮）
                wImage("widget_car")
                    .resizable()
                    .frame(width: 145 * k, height: 57 * k)
                    .padding(.trailing, 10 * k)
                    .padding(.bottom, 50 * k)
                    .frame(width: w, height: h, alignment: .bottomTrailing)

                // 同步时间：距右 16dp / 距底 38dp，9.5sp，62% 白
                Text(entry.sync)
                    .font(.system(size: 9.5 * k, weight: .light))
                    .foregroundColor(.white.opacity(0.62))
                    .lineLimit(1)
                    .padding(.trailing, 16 * k)
                    .padding(.bottom, 38 * k)
                    .frame(width: w, height: h, alignment: .bottomTrailing)

                // 底部四个入口：高 28dp，距底 4.5dp，左右 9dp / 12dp；图标尺寸与安卓布局一一对应
                HStack(spacing: 0) {
                    buttonLink(icon: "ic_w_lock", name: "lock", w: 11.3, h: 15.6, k: k)
                    vDivider(k)
                    buttonLink(icon: "ic_w_door", name: "door", w: 17.8, h: 12.0, k: k)
                    vDivider(k)
                    buttonLink(icon: "ic_w_window", name: "window", w: 12.6, h: 15.9, k: k)
                    vDivider(k)
                    buttonLink(icon: "ic_w_power", name: "engine", w: 11.0, h: 13.3, k: k)
                }
                .frame(width: w - 9 * k - 12 * k, height: 28 * k)
                .padding(.leading, 9 * k)
                .padding(.trailing, 12 * k)
                .padding(.bottom, 4.5 * k)
                .frame(width: w, height: h, alignment: .bottomLeading)
            }
        }
    }

    private func vDivider(_ k: CGFloat) -> some View {
        Rectangle()
            .fill(Color.white.opacity(0.235))
            .frame(width: 1.5 * k, height: 24 * k)
    }

    private func buttonLink(icon: String, name: String, w iw: CGFloat, h ih: CGFloat, k: CGFloat) -> some View {
        Link(destination: URL(string: "benzdemo://act?name=\(name)")!) {
            wImage(icon)
                .resizable()
                .frame(width: iw * k, height: ih * k)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }
}

// MARK: - 组件声明

struct CarWidget: Widget {
    let kind: String = "CarWidget"

    var body: some WidgetConfiguration {
        if #available(iOS 17.0, *) {
            // 关闭系统默认 16pt 内容边距，保证背景与安卓一致铺满整块、位置按 350×155 设计稿对齐
            return configuration.contentMarginsDisabled()
        }
        return configuration
    }

    private var configuration: some WidgetConfiguration {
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
