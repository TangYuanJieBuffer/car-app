#!/usr/bin/env python3
# -*- coding: utf-8 -*-
r"""
生成 iOS WebClip 描述文件：把一个网页装成桌面图标（全屏、无地址栏、无浏览器 UI）。

用法：
    python make_webclip.py --url "http://192.168.1.6:8913/benz-S480-andr/index.html" --name "迈巴赫"
    python make_webclip.py --url "https://example.com/car/" --name "车控演示" ^
        --icon "..\..\benz-E300l-ios\BenzE300L\Assets.xcassets\AppIcon.appiconset\icon-1024.png" ^
        --out benz.mobileconfig

说明：
- 描述文件不需要签名。iOS 安装时会红字提示「此描述文件未签名」，这是正常的，点安装即可。
- 图标会被缩到 256×256 并 base64 内嵌进描述文件。
- WebClip 有独立的 localStorage，和 Safari 不共享，所以第一次打开需要重新激活一次。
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


def build(url, name, icon_bytes, identifier, fullscreen=True, removable=True, org="揽胜运动S"):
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
        "PayloadOrganization": org,
        "PayloadDescription": "将网页添加为桌面全屏图标（WebClip）",
        "PayloadRemovalDisallowed": False,
        "PayloadContent": [clip],
    }
    return profile


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", required=True, help="要装成图标的网页地址")
    ap.add_argument("--name", default="揽胜运动S", help="桌面显示的名字")
    ap.add_argument("--icon", default=os.path.join(
        here, "icon-256.png"), help="图标 PNG 路径")
    ap.add_argument("--out", default=os.path.join(here, "benz.mobileconfig"))
    ap.add_argument("--id", default="com.landroversport.incontrol.webclip", help="描述文件标识")
    ap.add_argument("--windowed", action="store_true", help="不加 FullScreen（保留地址栏，一般不用）")
    ap.add_argument("--org", default="路虎", help="描述文件里的机构名")
    args = ap.parse_args()

    icon = load_icon(args.icon)
    profile = build(args.url, args.name, icon, args.id, fullscreen=not args.windowed, org=args.org)

    with open(args.out, "wb") as f:
        plistlib.dump(profile, f, fmt=plistlib.FMT_XML, sort_keys=False)

    size = os.path.getsize(args.out)
    print("生成：%s (%.1f KB)" % (args.out, size / 1024))
    print("  名称：%s" % args.name)
    print("  地址：%s" % args.url)
    print("  全屏：%s" % (not args.windowed))


if __name__ == "__main__":
    main()
