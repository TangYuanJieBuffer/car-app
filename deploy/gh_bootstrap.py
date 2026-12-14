#!/usr/bin/env python3
# -*- coding: utf-8 -*-
r"""
用 GitHub REST API 完成整套流程，不需要访问 github.com 网页，也不需要 git push。

做的事：
  1. 建仓库（已存在则复用）
  2. 用 Git Data API 一次性提交整个目录（支持二进制文件）
  3. 触发 iOS Build 工作流的 workflow_dispatch
  4. 轮询运行状态，失败时打印失败步骤
  5. 下载所有 artifact 到本地

用法：
    set GH_TOKEN=ghp_xxx
    python deploy/gh_bootstrap.py --repo benz-ios --private --out _ci/artifact

注意：只用 api.github.com，所以即使 github.com 打不开也能工作。
"""
import argparse
import base64
import json
import os
import sys
import time
import urllib.error
import urllib.request
import zipfile

API = "https://api.github.com"
UA = "benz-ci-bootstrap"


class GH:
    def __init__(self, token):
        self.token = token

    def call(self, method, path, payload=None, raw=False, timeout=60):
        url = path if path.startswith("http") else API + path
        data = None
        if payload is not None:
            data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(url, data=data, method=method)
        req.add_header("Authorization", "Bearer " + self.token)
        req.add_header("Accept", "application/vnd.github+json")
        req.add_header("X-GitHub-Api-Version", "2022-11-28")
        req.add_header("User-Agent", UA)
        if data:
            req.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                body = r.read()
                if raw:
                    return r.status, body, dict(r.headers)
                return r.status, (json.loads(body) if body else None), dict(r.headers)
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", "ignore")
            return e.code, body, dict(e.headers or {})
        except Exception as e:
            return 0, str(e), {}


def die(msg):
    print("\n[失败] " + msg)
    sys.exit(1)


def collect(root):
    out = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in (".git", "_ci", "node_modules")]
        for f in filenames:
            p = os.path.join(dirpath, f)
            rel = os.path.relpath(p, root).replace("\\", "/")
            out.append((rel, p))
    return sorted(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", required=True, help="仓库名，例如 benz-ios")
    ap.add_argument("--dir", default=".", help="要提交的目录（默认当前目录）")
    ap.add_argument("--private", action="store_true", help="建私有仓库（macOS 分钟数按 10 倍扣）")
    ap.add_argument("--mode", default="unsigned", help="workflow 的 mode 输入")
    ap.add_argument("--branch", default="main")
    ap.add_argument("--out", default="_ci/artifact")
    ap.add_argument("--message", default="benz E300L: web front + iOS shell + CI")
    ap.add_argument("--dry-run", action="store_true", help="只打印将要提交的文件，不调用写接口")
    ap.add_argument("--timeout-min", type=int, default=40, help="等待 workflow 的最长分钟数")
    args = ap.parse_args()

    token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    files = collect(os.path.abspath(args.dir))
    total = sum(os.path.getsize(p) for _, p in files)
    print("待提交：%d 个文件，%.1f MB" % (len(files), total / 1048576))

    if args.dry_run:
        for rel, p in files:
            print("  %-58s %8.1f KB" % (rel, os.path.getsize(p) / 1024))
        return

    if not token:
        die("没有 token：请先设置环境变量 GH_TOKEN")

    gh = GH(token)

    st, me, _ = gh.call("GET", "/user")
    if st == 401:
        die("token 无效或已过期（401）")
    if st != 200:
        die("读取账号失败（%s）：%s" % (st, me))
    login = me["login"]
    print("账号：%s" % login)

    # 1. 建仓库
    full = "%s/%s" % (login, args.repo)
    st, repo, _ = gh.call("POST", "/user/repos", {
        "name": args.repo,
        "description": "Benz E300L car UI demo (web front + iOS shell + widget)",
        "private": bool(args.private),
        "auto_init": False,
        "has_issues": False,
        "has_wiki": False,
    })
    if st == 422:
        st2, repo, _ = gh.call("GET", "/repos/" + full)
        if st2 != 200:
            die("仓库 %s 已存在但读取失败（%s）" % (full, st2))
        print("仓库已存在，复用：%s" % repo["html_url"])
    elif st == 403:
        die("没权限建仓库（403）：token 是否勾了 repo 范围？")
    elif st not in (200, 201):
        die("建仓库失败（%s）：%s" % (st, repo))
    else:
        print("仓库已创建：%s" % repo["html_url"])

    # 2. 上传 blob（二进制安全）
    print("上传文件……")
    tree = []
    for i, (rel, p) in enumerate(files, 1):
        with open(p, "rb") as f:
            content = base64.b64encode(f.read()).decode("ascii")
        st, blob, _ = gh.call("POST", "/repos/%s/git/blobs" % full, {
            "content": content, "encoding": "base64"})
        if st not in (200, 201):
            die("上传 %s 失败（%s）：%s" % (rel, st, blob))
        tree.append({"path": rel, "mode": "100644", "type": "blob", "sha": blob["sha"]})
        if i % 10 == 0 or i == len(files):
            print("  %d/%d" % (i, len(files)))

    # 3. 建 tree + commit + ref
    st, t, _ = gh.call("POST", "/repos/%s/git/trees" % full, {"tree": tree})
    if st not in (200, 201):
        die("建 tree 失败（%s）：%s" % (st, t))

    st, cm, _ = gh.call("POST", "/repos/%s/git/commits" % full,
                        {"message": args.message, "tree": t["sha"], "parents": []})
    if st not in (200, 201):
        die("建 commit 失败（%s）：%s" % (st, cm))

    st, ref, _ = gh.call("POST", "/repos/%s/git/refs" % full,
                         {"ref": "refs/heads/" + args.branch, "sha": cm["sha"]})
    if st == 422:
        st, ref, _ = gh.call("PATCH", "/repos/%s/git/refs/heads/%s" % (full, args.branch),
                             {"sha": cm["sha"], "force": True})
    if st not in (200, 201):
        die("更新分支失败（%s）：%s" % (st, ref))
    print("已提交到 %s（commit %s）" % (args.branch, cm["sha"][:8]))

    # 4. 找 workflow
    time.sleep(2)
    st, wf, _ = gh.call("GET", "/repos/%s/actions/workflows" % full)
    if st != 200:
        die("读取 workflow 失败（%s）：%s" % (st, wf))
    target = None
    for w in wf.get("workflows", []):
        if w.get("path", "").endswith("ios-build.yml"):
            target = w
            break
    if not target:
        die("仓库里没找到 .github/workflows/ios-build.yml，可用工作流：%s"
            % [w.get("path") for w in wf.get("workflows", [])])
    print("工作流：%s（id=%s）" % (target["name"], target["id"]))

    # push 触发的那次可能已经在跑；再手动 dispatch 一次保证参数正确
    st, r, _ = gh.call("POST", "/repos/%s/actions/workflows/%s/dispatches" % (full, target["id"]),
                       {"ref": args.branch, "inputs": {"mode": args.mode}})
    if st not in (204, 201, 200):
        die("触发失败（%s）：%s" % (st, r))
    print("已触发，mode=%s，等待中……" % args.mode)

    # 5. 轮询
    run = None
    deadline = time.time() + args.timeout_min * 60
    while time.time() < deadline:
        time.sleep(10)
        st, runs, _ = gh.call("GET", "/repos/%s/actions/runs?event=workflow_dispatch&per_page=5" % full)
        if st != 200:
            continue
        for it in runs.get("workflow_runs", []):
            if it.get("workflow_id") == target["id"] and it.get("head_branch") == args.branch:
                run = it
                break
        if not run:
            continue
        s = run.get("status")
        c = run.get("conclusion")
        print("  状态：%s%s" % (s, (" / " + c) if c else ""))
        if s == "completed":
            break
        run = None

    if not run:
        die("等待超时（%d 分钟）" % args.timeout_min)

    conclusion = run.get("conclusion")
    print("\n结论：%s" % conclusion)
    print("运行页：%s" % run.get("html_url"))

    if conclusion != "success":
        st, jobs, _ = gh.call("GET", "/repos/%s/actions/runs/%s/jobs" % (full, run["id"]))
        if st == 200:
            for j in jobs.get("jobs", []):
                print("  job %s: %s" % (j["name"], j.get("conclusion")))
                for s2 in j.get("steps", []):
                    mark = "x" if s2.get("conclusion") == "failure" else "-"
                    print("    %s %s" % (mark, s2["name"]))

    # 6. 下载 artifact
    st, arts, _ = gh.call("GET", "/repos/%s/actions/runs/%s/artifacts" % (full, run["id"]))
    if st != 200:
        die("读取产物失败（%s）" % st)
    os.makedirs(args.out, exist_ok=True)
    for a in arts.get("artifacts", []):
        dest = os.path.join(args.out, a["name"] + ".zip")
        st, body, _ = gh.call("GET", "/repos/%s/actions/artifacts/%s/zip" % (full, a["id"]), raw=True)
        if st != 200:
            print("  下载 %s 失败（%s）" % (a["name"], st))
            continue
        with open(dest, "wb") as f:
            f.write(body)
        print("  已下载：%s（%.1f MB）" % (dest, len(body) / 1048576))
        try:
            with zipfile.ZipFile(dest) as z:
                for n in z.namelist():
                    if n.endswith(".ipa"):
                        print("    -> %s" % n)
        except Exception:
            pass

    print("\n完成。产物目录：%s" % os.path.abspath(args.out))


if __name__ == "__main__":
    main()
