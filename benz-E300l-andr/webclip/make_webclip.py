#!/usr/bin/env python3
# -*- coding: utf-8 -*-
r"""
生成 iOS WebClip 描述文件：把一个网页装成桌面图标（全屏、无地址栏、无浏览器 UI）。

最常用（站点根 + 自动拼 /app/entry.html）：
    python make_webclip.py --site https://car.example.com --name "车控"

直接给完整地址：
    python make_webclip.py --url "https://car.example.com/app/entry.html" --name "车控"

每人一码（把激活码带进入口地址，点图标即自动激活，不用手输）：
    python make_webclip.py --site https://car.example.com --code E300L-8F2K-9XQ1 ^
        --name "车控" --out clips/user-8F2K.mobileconfig

说明：
- 描述文件不需要签名。iOS 安装时会红字提示「此描述文件未签名」，这是正常的，点安装即可。
- 必须是 https：http 站点装出来的图标会被系统标为不安全，部分 iOS 版本直接拒绝安装。
- 图标会被缩到 256×256 并 base64 内嵌进描述文件。
- WebClip 的存储与 Safari **互相隔离**（独立 website data store），所以第一次打开要重新激活一次；
  之后再靠 localStorage + cookie 双写维持，不用反复输码。
- 卸载：设置 → 通用 → VPN与设备管理 → 该描述文件 → 移除描述文件（桌面图标随之消失）。
"""
import argparse
import io
import os
import plistlib
import sys
import uuid


def load_icon(path, size=256):
    if not path:
        return None
    if not os.path.exists(path):
        print("警告：图标不存在：%s" % path, file=sys.stderr)
        return None
    try:
        from PIL import Image
    except ImportError:
        print("警告：未安装 Pillow，图标按原始文件内嵌（建议手动缩到 256×256）", file=sys.stderr)
        with open(path, "rb") as f:
            return f.read()

    im = Image.open(path)
    # 主屏图标会被系统圆角裁切，去掉 alpha 避免出现黑边
    if im.mode in ("RGBA", "LA", "P"):
        bg = Image.new("RGB", im.size, (11, 12, 14))
        im = im.convert("RGBA")
        bg.paste(im, mask=im.split()[-1])
        im = bg
    else:
        im = im.convert("RGB")
    im = im.resize((size, size), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "PNG", optimize=True)
    data = buf.getvalue()
    print("图标：%d bytes (%d×%d PNG)" % (len(data), size, size))
    return data


def build(url, name, icon_bytes, identifier, fullscreen=True, removable=True, org=None):
    clip_uuid = str(uuid.uuid4()).upper()
    profile_uuid = str(uuid.uuid4()).upper()

    clip = {
        "PayloadType": "com.apple.webClip.managed",
        "PayloadIdentifier": identifier + ".clip",
        "PayloadUUID": clip_uuid,
        "PayloadVersion": 1,
        "PayloadDisplayName": name,
        "Label": name,
        "URL": url,
        "FullScreen": bool(fullscreen),
        "IsRemovable": bool(removable),
        "Precomposed": True,
        "IgnoreManifestScope": True,
    }
    if icon_bytes:
        clip["Icon"] = icon_bytes

    profile = {
        "PayloadType": "Configuration",
        "PayloadIdentifier": identifier,
        "PayloadUUID": profile_uuid,
        "PayloadVersion": 1,
        "PayloadDisplayName": name,
        "PayloadOrganization": org or name,
        "PayloadDescription": "将网页添加为桌面全屏图标（WebClip）",
        "PayloadRemovalDisallowed": False,
        "PayloadContent": [clip],
    }
    return profile


def probe(url):
    """探测地址是否可达（只做提示，不阻断生成）。"""
    try:
        import urllib.request
        req = urllib.request.Request(url, method="HEAD",
                                     headers={"User-Agent": "Mozilla/5.0 (iPhone) WebClipCheck"})
        with urllib.request.urlopen(req, timeout=6) as r:
            print("探测：%s → HTTP %s" % (url, r.status))
            return r.status
    except Exception as e:
        print("探测：%s → 失败（%s）" % (url, type(e).__name__))
        return None


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser()
    ap.add_argument("--site", help="站点根，如 https://car.example.com（自动拼 /app/entry.html）")
    ap.add_argument("--url", help="完整入口地址（与 --site 二选一，优先）")
    ap.add_argument("--path", default="/app/entry.html", help="--site 模式下拼接的路径")
    ap.add_argument("--code", help="可选：把激活码带进地址（?code=），点图标即自动激活")
    ap.add_argument("--name", default="车控", help="桌面显示的名字")
    ap.add_argument("--org", default=None, help="组织名（设置里显示的第二行，默认与 --name 相同）")
    ap.add_argument("--icon", default=os.path.join(
        here, "..", "..", "benz-E300l-ios", "BenzE300L",
        "Assets.xcassets", "AppIcon.appiconset", "icon-1024.png"), help="图标 PNG 路径")
    ap.add_argument("--out", default=os.path.join(here, "benz.mobileconfig"))
    ap.add_argument("--id", default="com.benz.demo.webclip")
    ap.add_argument("--check", action="store_true", help="生成前探测地址可达性")
    ap.add_argument("--windowed", action="store_true", help="不加 FullScreen（保留地址栏，一般不用）")
    args = ap.parse_args()

    if args.url:
        url = args.url.strip()
    elif args.site:
        url = args.site.rstrip("/") + "/" + args.path.lstrip("/")
    else:
        ap.error("必须给 --site 或 --url")

    if args.code:
        url += ("&" if "?" in url else "?") + "code=" + args.code.strip()

    if not url.startswith("https://"):
        print("警告：地址不是 https，iOS 会把图标标为不安全、部分版本拒绝安装", file=sys.stderr)

    if args.check:
        probe(url)

    out_dir = os.path.dirname(os.path.abspath(args.out))
    if out_dir and not os.path.isdir(out_dir):
        os.makedirs(out_dir, exist_ok=True)

    icon = load_icon(args.icon)
    profile = build(url, args.name, icon, args.id, fullscreen=not args.windowed, org=args.org)

    with open(args.out, "wb") as f:
        plistlib.dump(profile, f, fmt=plistlib.FMT_XML, sort_keys=False)

    size = os.path.getsize(args.out)
    print("生成：%s (%.1f KB)" % (args.out, size / 1024))
    print("  名称：%s" % args.name)
    print("  地址：%s" % url)
    print("  全屏：%s" % (not args.windowed))
    print("")
    print("iPhone 安装：Safari 打开描述文件 → 允许下载 → 设置 → 通用 → VPN与设备管理 → 安装 → 回桌面")
    print("注意：WebClip 与 Safari 存储隔离，第一次点图标要重新激活一次（后端需支持同码重复激活）")


if __name__ == "__main__":
    main()
