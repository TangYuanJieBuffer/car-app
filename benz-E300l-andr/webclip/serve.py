#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
本地预览 + 描述文件分发服务。

比 `python -m http.server` 多做一件事：给 .mobileconfig 补上正确的 MIME
(application/x-apple-aspen-config)，否则部分 iOS 版本只会把文件存下来、
不弹「此网站正尝试下载一个配置描述文件」。

用法：
    python serve.py            # 默认 8913
    python serve.py 9000

手机和电脑连同一个 WiFi，然后用 iPhone 的 Safari 打开：
    http://<电脑内网IP>:8913/webclip/install.html

注意：根目录固定为 benz-E300l-andr（不含 andiro/ 里的签名密钥等），
不要为了省事把它改成项目根目录。
"""
import http.server
import os
import socketserver
import sys

EXTRA = {
    ".mobileconfig": "application/x-apple-aspen-config",
    ".plist": "application/xml",
    ".woff2": "font/woff2",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".svg": "image/svg+xml",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".json": "application/json; charset=utf-8",
}


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, **EXTRA}

    def end_headers(self):
        # 调试期一律不缓存，改完页面手机刷新就能看到
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8913
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    os.chdir(root)
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    with socketserver.ThreadingTCPServer(("0.0.0.0", port), Handler) as srv:
        print("root : %s" % root)
        print("local: http://127.0.0.1:%d/" % port)
        print("phone: http://<电脑内网IP>:%d/webclip/install.html" % port)
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            print("\nbye")


if __name__ == "__main__":
    main()
