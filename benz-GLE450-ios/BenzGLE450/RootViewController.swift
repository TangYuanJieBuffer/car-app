import UIKit
import WebKit

/// 主界面：全屏 WKWebView，加载 App 内置的 www 目录（对应安卓的 shouldInterceptRequest 方案）
final class RootViewController: UIViewController {

    private var webView: WKWebView!
    private var schemeHandler: LocalSchemeHandler!

    // 显示 iOS 系统顶部状态栏（通知栏）与底部 Home 指示栏（系统返回栏）
    override var prefersStatusBarHidden: Bool { false }
    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
    override var prefersHomeIndicatorAutoHidden: Bool { false }
    override var preferredStatusBarUpdateAnimation: UIStatusBarAnimation { .none }

    // 无 Mac 时抓不到 Safari 调试器，用「摇一摇」把页面报错弹出来
    override var canBecomeFirstResponder: Bool { true }

    private static let logShim = """
    window.__benzLog = window.__benzLog || [];
    (function () {
      function push(t) {
        try {
          window.__benzLog.push(String(t));
          if (window.__benzLog.length > 200) { window.__benzLog.shift(); }
        } catch (e) {}
      }
      window.addEventListener('error', function (e) {
        push('ERR ' + (e.message || '') + ' @' + (e.lineno || 0) + ':' + (e.colno || 0));
      });
      window.addEventListener('unhandledrejection', function (e) {
        var r = e.reason;
        push('REJ ' + ((r && r.message) ? r.message : r));
      });
      var orig = console.error;
      console.error = function () {
        push('E ' + Array.prototype.slice.call(arguments).join(' '));
        if (orig) { orig.apply(console, arguments); }
      };
      var ow = console.warn;
      console.warn = function () {
        push('W ' + Array.prototype.slice.call(arguments).join(' '));
        if (ow) { ow.apply(console, arguments); }
      };
    })();
    """

    /// iOS 的 WKWebView 在自定义 scheme（app://）下 origin 是 opaque，
    /// localStorage 往往会抛 SecurityError。安卓那边页面跑在 https://app.local，
    /// 不存在这个问题，所以 iOS 必须补一层：原生可用就用原生，不可用就桥到 UserDefaults。
    /// 只替换 window.localStorage，页面代码一行都不用改。
    private static let storageShim = """
    (function () {
      var ok = false;
      try {
        window.localStorage.setItem('__ls_probe__', '1');
        window.localStorage.removeItem('__ls_probe__');
        ok = true;
      } catch (e) {
        ok = false;
      }
      if (ok) { return; }

      function call(op, key, val) {
        try {
          var r = window.prompt('__ls|' + op + '|' + key + '|' + (val == null ? '' : String(val)), '');
          return r == null ? null : r;
        } catch (e) {
          return null;
        }
      }

      var api = {
        getItem: function (k) {
          var v = call('g', k, '');
          return (v == null || v === 'null') ? null : v;
        },
        setItem: function (k, v) { call('s', k, String(v)); },
        removeItem: function (k) { call('r', k, ''); },
        clear: function () { call('c', '', ''); },
        key: function () { return null; },
        get length() { return 0; }
      };

      try {
        Object.defineProperty(window, 'localStorage', { configurable: true, value: api });
      } catch (e) {
        try { window.localStorage = api; } catch (e2) {}
      }
    })();
    """

    /// 让内置 WebView 走页面已有的 standalone / ios-lb 全屏适配：
    /// 画布铺满整屏、状态栏透明覆盖、顶栏自动避开状态栏，顶部无接缝、底部显示系统返回栏，
    /// 同时系统状态栏与 Home 指示栏照常显示。
    private static let standaloneShim = """
    (function () {
      try {
        Object.defineProperty(navigator, 'standalone', {
          configurable: true,
          get: function () { return true; }
        });
      } catch (e) {}
      try {
        var om = window.matchMedia;
        window.matchMedia = function (q) {
          if (q && q.indexOf('display-mode: standalone') !== -1) {
            return {
              matches: true, media: q, onchange: null,
              addListener: function () {}, removeListener: function () {},
              addEventListener: function () {}, removeEventListener: function () {},
              dispatchEvent: function () { return false; }
            };
          }
          return om.call(window, q);
        };
      } catch (e) {}
    })();
    """

    /// 仅 IPA 内隐藏 WebClip 专用的 18px 顶部补色带（.ios-sb-band），
    /// 避免与全屏 WebView 的深色渐变顶部之间出现硬接缝；网页源文件与 WebClip 不受影响。
    private static let hideSBBandShim = """
    (function () {
      function add() {
        if (!document.head || document.getElementById('__hide_sb_band')) return;
        var s = document.createElement('style');
        s.id = '__hide_sb_band';
        s.textContent = '.ios-sb-band{display:none !important;}';
        document.head.appendChild(s);
      }
      add();
      try {
        var mo = new MutationObserver(add);
        if (document.documentElement) mo.observe(document.documentElement, { childList: true, subtree: true });
        document.addEventListener('DOMContentLoaded', function () { add(); mo.disconnect(); });
      } catch (e) {}
    })();
    """

    override func viewDidLoad() {
        super.viewDidLoad()

        view.backgroundColor = UIColor(red: 237/255, green: 238/255, blue: 242/255, alpha: 1) // #edeef0 浅色底，便于系统在底部绘制黑色 Home 指示条

        guard let wwwRoot = Bundle.main.url(forResource: "benz-GLE450-andr", withExtension: nil) else {
            assertionFailure("www 资源缺失：确认 benz-GLE450-andr 目录已加入 Copy Bundle Resources")
            return
        }

        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.suppressesIncrementalRendering = false

        schemeHandler = LocalSchemeHandler(root: wwwRoot)
        config.setURLSchemeHandler(schemeHandler, forURLScheme: "app")

        let band = WKUserScript(source: Self.hideSBBandShim,
                                injectionTime: .atDocumentStart,
                                forMainFrameOnly: true)
        config.userContentController.addUserScript(band)

        let std = WKUserScript(source: Self.standaloneShim,
                                injectionTime: .atDocumentStart,
                                forMainFrameOnly: true)
        config.userContentController.addUserScript(std)

        let shim = WKUserScript(source: Self.storageShim,
                                injectionTime: .atDocumentStart,
                                forMainFrameOnly: true)
        config.userContentController.addUserScript(shim)

        let logShim = WKUserScript(source: Self.logShim,
                                   injectionTime: .atDocumentStart,
                                   forMainFrameOnly: true)
        config.userContentController.addUserScript(logShim)

        webView = WKWebView(frame: view.bounds, configuration: config)
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.uiDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = false
        webView.scrollView.alwaysBounceVertical = false
        webView.allowsBackForwardNavigationGestures = false
        if #available(iOS 16.4, *) {
            webView.isInspectable = true // 连 Mac 的 Safari 可调试
        }
        view.addSubview(webView)

        NotificationCenter.default.addObserver(self,
                                               selector: #selector(onWidgetAction(_:)),
                                               name: .widgetAction,
                                               object: nil)

        webView.load(URLRequest(url: URL(string: "app://local/login.html")!))
    }

    /// 组件按钮点进来后，把动作转给网页（页面里监听 benz:action 事件即可）
    @objc private func onWidgetAction(_ note: Notification) {
        guard let name = note.object as? String else { return }
        let js = """
        window.dispatchEvent(new CustomEvent('benz:action', { detail: '\(name)' }));
        """
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        becomeFirstResponder()
    }

    /// 摇一摇：把页面收集到的 error / console.error 弹出来，代替 Safari 调试器
    override func motionEnded(_ motion: UIEvent.EventSubtype, with event: UIEvent?) {
        if motion == .motionShake {
            dumpLogs()
            return
        }
        super.motionEnded(motion, with: event)
    }

    private func dumpLogs() {
        webView.evaluateJavaScript("JSON.stringify(window.__benzLog || [])") { [weak self] value, error in
            let body: String
            if let error = error {
                body = "取日志失败：\(error.localizedDescription)"
            } else {
                body = (value as? String)?
                    .replacingOccurrences(of: "\\n", with: "\n") ?? "[]"
            }
            let alert = UIAlertController(title: "页面日志（摇一摇）",
                                          message: body,
                                          preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "清空", style: .destructive) { _ in
                self?.webView.evaluateJavaScript("window.__benzLog = []", completionHandler: nil)
            })
            alert.addAction(UIAlertAction(title: "关闭", style: .cancel, handler: nil))
            self?.present(alert, animated: true)
        }
    }
}

// MARK: - localStorage 兜底桥

extension RootViewController: WKUIDelegate {

    /// 页面的 window.prompt 被 shim 用来同步读写存储。
    /// 只有 "__ls|" 前缀的调用才被接管，其它 prompt 原样交回默认实现。
    func webView(_ webView: WKWebView,
                 runJavaScriptTextInputPanelWithPrompt prompt: String,
                 defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping (String?) -> Void) {

        guard prompt.hasPrefix("__ls|") else {
            completionHandler(defaultText)
            return
        }

        let body = prompt.dropFirst("__ls|".count)
        guard let i1 = body.firstIndex(of: "|") else {
            completionHandler(nil)
            return
        }
        let op = String(body[body.startIndex..<i1])
        let rest = body[body.index(after: i1)...]
        guard let i2 = rest.firstIndex(of: "|") else {
            completionHandler(nil)
            return
        }
        let key = String(rest[rest.startIndex..<i2])
        let value = String(rest[rest.index(after: i2)...])

        let d = UserDefaults.standard
        let slot = "web." + key

        switch op {
        case "s":
            d.set(value, forKey: slot)
            completionHandler("1")
        case "g":
            completionHandler(d.string(forKey: slot) ?? "null")
        case "r":
            d.removeObject(forKey: slot)
            completionHandler("1")
        case "c":
            for k in d.dictionaryRepresentation().keys where k.hasPrefix("web.") {
                d.removeObject(forKey: k)
            }
            completionHandler("1")
        default:
            completionHandler(nil)
        }
    }
}
