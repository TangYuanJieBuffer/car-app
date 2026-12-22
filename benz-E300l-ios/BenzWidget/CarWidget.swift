import SwiftUI
import WidgetKit
import UIKit

// 组件运行在独立进程，SwiftUI 的 Image("name") 只认编译后的 Assets.car。
// 统一走 UIImage(named:)（命中 Assets.car），再退回 Image(name)。
private func wImage(_ name: String) -> Image {
    if let ui = UIImage(named: name) { return Image(uiImage: ui) }
    return Image(name)
}

// MARK: - 数据（组件为静态展示，图片即最终视觉，30 分钟刷新一次即可）
struct CarEntry: TimelineEntry { let date: Date }

struct CarProvider: TimelineProvider {
    func placeholder(in context: Context) -> CarEntry { CarEntry(date: Date()) }
    func getSnapshot(in context: Context, completion: @escaping (CarEntry) -> Void) {
        completion(CarEntry(date: Date()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<CarEntry>) -> Void) {
        let next = Calendar.current.date(byAdding: .minute, value: 30, to: Date()) ?? Date()
        completion(Timeline(entries: [CarEntry(date: Date())], policy: .after(next)))
    }
}

// MARK: - 视图（1:1：整图铺满，图为官方组件渲染成品；底部 4 个图标位置叠透明热区保留点击）
struct CarWidgetView: View {
    var entry: CarEntry

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            ZStack(alignment: .topLeading) {
                wImage("widget_bg")
                    .resizable()
                    .frame(width: w, height: h)

                // 底部 4 个入口：4 等分中心正好对齐图里锁/车门/行程/电源图标
                VStack(spacing: 0) {
                    Spacer()
                    HStack(spacing: 0) {
                        hotLink("lock")
                        hotLink("door")
                        hotLink("window")
                        hotLink("engine")
                    }
                    .frame(width: w, height: h * 0.24) // 覆盖图标所在底部区域
                }
                .frame(width: w, height: h)
            }
        }
    }

    private func hotLink(_ name: String) -> some View {
        Link(destination: URL(string: "benzdemo://act?name=\(name)")!) {
            Rectangle().fill(Color.clear)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

// MARK: - 组件声明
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
                    .containerBackground(for: .widget) { Color(red: 0.043, green: 0.047, blue: 0.055) }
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
