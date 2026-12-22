#!/usr/bin/env python3
# -*- coding: utf-8 -*-
r"""
体检一个未签名 ipa：确认它能被第三方签名工具（全能签/轻松签/Esign）正常重签。

用法：
    python verify_ipa.py BenzE300L-unsigned.ipa

检查项：
  1. 包结构必须是 Payload/*.app/Info.plist，否则签名工具会直接报“解析失败”
  2. 是否残留 _CodeSignature / CodeResources / embedded.mobileprovision / SC_Info
     —— 有残留的重签极易出现“描述文件不匹配”或装完闪退
  3. 打印 bundle id、版本号、最低 iOS、显示名、可执行文件
  4. 列出内嵌扩展（PlugIns/*.appex），提醒多数手机端签名工具不签扩展
  5. 读可执行文件的 Mach-O 魔数，确认是 arm64/真机架构（不是模拟器包）
  6. 确认前端资源目录在包内（本项目为 benz-E300l-andr）

退出码：0 = 可以签；1 = 有阻断问题。
"""
import plistlib
import struct
import sys
import zipfile

BLOCKERS = []
WARNINGS = []


def bad(msg):
    BLOCKERS.append(msg)


def warn(msg):
    WARNINGS.append(msg)


CPU = {12: "armv7", 0x0100000C: "arm64", 0x01000007: "x86_64"}


def macho_arch(data):
    """返回 (架构列表, 是否含真机架构)"""
    if len(data) < 8:
        return [], False
    head = data[:4]
    if head in (b"\xca\xfe\xba\xbe", b"\xca\xfe\xba\xbf"):  # fat，大端
        n = struct.unpack(">I", data[4:8])[0]
        if not 0 < n <= 16:
            return [], False
        archs = []
        for i in range(n):
            off = 8 + i * 20
            if len(data) < off + 4:
                break
            archs.append(CPU.get(struct.unpack(">I", data[off:off + 4])[0], "other"))
        return archs, any(a in ("armv7", "arm64") for a in archs)
    if head in (b"\xcf\xfa\xed\xfe", b"\xce\xfa\xed\xfe"):  # thin，小端（Xcode 产出的常态）
        cpu = struct.unpack("<I", data[4:8])[0]
        name = CPU.get(cpu, "other")
        return [name], name in ("armv7", "arm64")
    if head in (b"\xfe\xed\xfa\xcf", b"\xfe\xed\xfa\xce"):  # thin，大端
        cpu = struct.unpack(">I", data[4:8])[0]
        name = CPU.get(cpu, "other")
        return [name], name in ("armv7", "arm64")
    return [], False


def main(path):
    try:
        z = zipfile.ZipFile(path)
    except Exception as e:
        print("无法打开 ipa：%s" % e)
        return 1

    names = z.namelist()
    apps = sorted({n.split("/")[1] for n in names if n.startswith("Payload/") and n.count("/") >= 2})
    apps = [a for a in apps if a.endswith(".app")]
    if not apps:
        bad("包内没有 Payload/*.app，签名工具会报“解析失败”")
        report()
        return 1
    if len(apps) > 1:
        warn("包内有多个 .app：%s" % ", ".join(apps))
    app = apps[0]
    prefix = "Payload/%s/" % app

    info = {}
    try:
        info = plistlib.loads(z.read(prefix + "Info.plist"))
    except Exception as e:
        bad("读不到 %sInfo.plist：%s" % (prefix, e))

    exe = info.get("CFBundleExecutable", "")
    bid = info.get("CFBundleIdentifier", "")
    ver = info.get("CFBundleShortVersionString", "")
    build = info.get("CFBundleVersion", "")
    minos = info.get("MinimumOSVersion", "")
    name = info.get("CFBundleDisplayName") or info.get("CFBundleName") or ""

    print("安装包：%s" % path)
    print("  App          %s" % app)
    print("  显示名       %s" % (name or "—"))
    print("  Bundle ID    %s" % (bid or "—"))
    print("  版本         %s (%s)" % (ver or "—", build or "—"))
    print("  最低系统     iOS %s" % (minos or "—"))
    print("  可执行文件   %s" % (exe or "—"))

    if not bid:
        bad("Info.plist 缺 CFBundleIdentifier")
    if not exe:
        bad("Info.plist 缺 CFBundleExecutable")

    # 残留签名
    residues = []
    for n in names:
        base = n.rsplit("/", 1)[-1]
        if base == "_CodeSignature" or n.endswith("/_CodeSignature/"):
            residues.append("_CodeSignature")
        elif base == "CodeResources":
            residues.append("CodeResources")
        elif base == "embedded.mobileprovision":
            residues.append("embedded.mobileprovision")
        elif base == "SC_Info" or "/SC_Info/" in n:
            residues.append("SC_Info")
    residues = sorted(set(residues))
    if residues:
        warn("残留签名痕迹：%s（重签时可能报“描述文件不匹配”，建议出包前清掉）" % ", ".join(residues))
    else:
        print("  签名残留     干净（无 _CodeSignature / 描述文件 / SC_Info）")

    # 扩展
    exts = set()
    for n in names:
        parts = n.split("/")
        if "PlugIns" in parts:
            i = parts.index("PlugIns")
            if i + 1 < len(parts) and parts[i + 1].endswith(".appex"):
                exts.add(parts[i + 1][:-6])
    if exts:
        print("  内嵌扩展     %s" % ", ".join(sorted(exts)))
        warn("多数手机端签名工具不会给 .appex 单独签名，装好后小组件可能空白，属正常现象")

    # 前端资源：自动识别所有车型的内嵌网页目录（含 index.html 的顶层目录）
    web_dirs = sorted({n[len(prefix):].split("/")[0] for n in names
                       if n.startswith(prefix) and n.count("/") >= 2
                       and n.endswith("/index.html")})
    print("  前端资源     %s" % (", ".join(web_dirs) if web_dirs else "缺失！App 会白屏"))
    if not web_dirs:
        bad("包内缺内嵌网页目录（找不到 index.html），启动后必定白屏")

    # 架构
    if exe:
        try:
            archs, native = macho_arch(z.read(prefix + exe))
            print("  架构         %s" % (", ".join(archs) if archs else "无法识别"))
            if not native:
                bad("可执行文件不是 armv7/arm64，真机装不上（模拟器包？）")
        except KeyError:
            bad("包内找不到可执行文件 %s" % exe)
        except Exception as e:
            warn("读取可执行文件失败：%s" % e)

    report()
    return 0 if not BLOCKERS else 1


def report():
    if WARNINGS:
        print("\n提醒：")
        for w in WARNINGS:
            print("  ! %s" % w)
    if BLOCKERS:
        print("\n阻断问题：")
        for b in BLOCKERS:
            print("  x %s" % b)
    else:
        print("\n结论：可以交给签名工具重签。")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1]))
