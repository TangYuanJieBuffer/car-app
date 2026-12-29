import Foundation
import WebKit
import WidgetKit

/// app://local/... 的资源拦截器：
/// 1) 静态文件从 App 包内的 www 目录读出（含 mp4 的 Range 支持，否则 <video> 在 WKWebView 里不播）
/// 2) /__act 由原生代发激活请求，避开网页侧跨域与 ATS 限制（对应安卓的 __act 路由）
/// 3) /__amap 由原生代取高德 Web 接口，避开 WKWebView 的 CORS 限制（对应安卓的 __amap 路由）
final class LocalSchemeHandler: NSObject, WKURLSchemeHandler {

    static let apiBase = URL(string: "http://8.135.59.217:8888")!

    private let root: URL
    private lazy var session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 12
        c.timeoutIntervalForResource = 18
        c.requestCachePolicy = .reloadIgnoringLocalCacheData
        return URLSession(configuration: c)
    }()

    private let lock = NSLock()
    private var stopped = Set<ObjectIdentifier>()

    private static let mime: [String: String] = [
        "html": "text/html; charset=utf-8",
        "css": "text/css; charset=utf-8",
        "js": "application/javascript; charset=utf-8",
        "json": "application/json; charset=utf-8",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "png": "image/png",
        "svg": "image/svg+xml",
        "woff2": "font/woff2",
        "mp4": "video/mp4",
        "webm": "video/webm"
    ]

    init(root: URL) {
        self.root = root
        super.init()
    }

    // MARK: - WKURLSchemeHandler

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        if url.path == "/__act" {
            activate(task, url)
        } else if url.path == "/__w" {
            syncWidget(task, url)
        } else if url.path == "/__amap" {
            amap(task, url)
        } else {
            serve(task, url)
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        lock.lock()
        stopped.insert(ObjectIdentifier(task as AnyObject))
        lock.unlock()
    }

    // MARK: - 静态文件

    private func serve(_ task: WKURLSchemeTask, _ url: URL) {
        var path = url.path
        if path.isEmpty || path == "/" { path = "/index.html" }

        let base = root.standardizedFileURL.path
        let file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        guard file.path.hasPrefix(base),
              let data = try? Data(contentsOf: file) else {
            send(task, status: 404, mime: "text/plain; charset=utf-8",
                 data: Data("Not Found".utf8))
            return
        }

        let type = Self.mime[file.pathExtension.lowercased()] ?? "application/octet-stream"

        if let header = task.request.value(forHTTPHeaderField: "Range"),
           let range = parseRange(header, total: data.count) {
            let slice = data.subdata(in: range)
            send(task, status: 206, mime: type, data: slice, extra: [
                "Content-Range": "bytes \(range.lowerBound)-\(range.upperBound - 1)/\(data.count)",
                "Accept-Ranges": "bytes"
            ])
            return
        }

        send(task, status: 200, mime: type, data: data, extra: ["Accept-Ranges": "bytes"])
    }

    private func parseRange(_ header: String, total: Int) -> Range<Int>? {
        guard header.hasPrefix("bytes="), total > 0 else { return nil }
        let spec = header.dropFirst("bytes=".count)
        let parts = spec.split(separator: "-", omittingEmptySubsequences: false)
        if parts.count == 2 {
            let startText = String(parts[0]).trimmingCharacters(in: .whitespaces)
            let endText = String(parts[1]).trimmingCharacters(in: .whitespaces)
            if startText.isEmpty, let tail = Int(endText) {
                let start = max(0, total - tail)
                return start..<total
            }
            if let start = Int(startText) {
                let end = endText.isEmpty ? total - 1 : min(Int(endText) ?? total - 1, total - 1)
                if start <= end { return start..<(end + 1) }
            }
        }
        return nil
    }

    // MARK: - 激活代理

    private func activate(_ task: WKURLSchemeTask, _ url: URL) {
        let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        let code = items.first(where: { $0.name == "code" })?.value ?? ""
        let model = items.first(where: { $0.name == "model" })?.value ?? ""

        var req = URLRequest(url: Self.apiBase.appendingPathComponent("activation/activate"))
        req.httpMethod = "POST"
        req.setValue("application/json;charset=UTF-8", forHTTPHeaderField: "Content-Type")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["code": code, "model": model])

        session.dataTask(with: req) { [weak self] data, _, error in
            guard let self = self else { return }
            var payload = data
            if payload == nil || payload!.isEmpty {
                let timedOut = (error as NSError?)?.code == NSURLErrorTimedOut
                let msg = timedOut ? "激活请求超时，请检查网络后重试" : "无法连接激活服务，请检查网络后重试"
                payload = try? JSONSerialization.data(withJSONObject: ["code": -1, "msg": msg])
            }
            DispatchQueue.main.async {
                self.send(task, status: 200, mime: "application/json; charset=utf-8",
                          data: payload ?? Data(), extra: ["Cache-Control": "no-store"])
            }
        }.resume()
    }


    // MARK: - 高德搜索 / 逆地理编码代理

    private func amap(_ task: WKURLSchemeTask, _ url: URL) {
        let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        let q = items.first(where: { $0.name == "q" })?.value ?? ""
        let fail = "{\"status\":\"0\"}"
        var target: URL? = nil
        if !q.isEmpty && !q.hasPrefix("/") {
            let raw = q.hasPrefix("http://") ? "https://" + String(q.dropFirst(7)) : q
            if let u = URL(string: raw), let host = u.host?.lowercased(),
               host == "amap.com" || host.hasSuffix(".amap.com") {
                target = u
            }
        } else if !q.isEmpty {
            target = URL(string: "https://ditu.amap.com/" + q)
        }
        guard let tu = target else {
            send(task, status: 200, mime: "application/json; charset=utf-8",
                 data: Data(fail.utf8), extra: ["Access-Control-Allow-Origin": "*"])
            return
        }
        var req = URLRequest(url: tu)
        req.setValue("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
                     forHTTPHeaderField: "User-Agent")
        let host = (tu.host ?? "").lowercased()
        req.setValue(host.hasPrefix("www.") ? "https://www.amap.com/" : "https://ditu.amap.com/",
                     forHTTPHeaderField: "Referer")
        req.setValue("application/json, text/plain, */*", forHTTPHeaderField: "Accept")

        session.dataTask(with: req) { [weak self] data, _, _ in
            guard let self = self else { return }
            let payload = (data != nil && !data!.isEmpty) ? data! : Data(fail.utf8)
            DispatchQueue.main.async {
                self.send(task, status: 200, mime: "application/json; charset=utf-8",
                          data: payload, extra: ["Access-Control-Allow-Origin": "*"])
            }
        }.resume()
    }

    // MARK: - 桌面组件数据同步（对应安卓 /__w）

    private func syncWidget(_ task: WKURLSchemeTask, _ url: URL) {
        let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        var patch: [String: String] = [:]
        for item in items {
            if let v = item.value { patch[item.name] = v }
        }
        patch["syncedAt"] = String(Date().timeIntervalSince1970)
        CarWidgetData.save(patch)
        WidgetCenter.shared.reloadAllTimelines()
        send(task, status: 200, mime: "application/json; charset=utf-8",
             data: Data("{\"ok\":true}".utf8), extra: ["Cache-Control": "no-store"])
    }

    // MARK: - 回包

    private func send(_ task: WKURLSchemeTask,
                      status: Int,
                      mime: String,
                      data: Data,
                      extra: [String: String] = [:]) {
        lock.lock()
        let dead = stopped.contains(ObjectIdentifier(task as AnyObject))
        lock.unlock()
        guard !dead, let url = task.request.url else { return }

        var headers = ["Content-Type": mime, "Content-Length": "\(data.count)"]
        headers["Cache-Control"] = "no-store"
        extra.forEach { headers[$0.key] = $0.value }

        guard let response = HTTPURLResponse(url: url,
                                             statusCode: status,
                                             httpVersion: "HTTP/1.1",
                                             headerFields: headers) else { return }
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }
}
