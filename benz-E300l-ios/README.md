# Benz E300L · iOS 工程

iOS 侧实现说明。核心思路和安卓一致：**原生壳 + 内嵌网页**，另加一个 WidgetKit 桌面组件。

```
benz-E300l-ios/
├── project.yml                  XcodeGen 工程描述（生成 .xcodeproj）
├── BenzE300L/                   App 目标
│   ├── App.swift                SwiftUI 入口 + 组件深链转发
│   ├── RootViewController.swift 全屏 WKWebView + 存储兜底 + 摇一摇日志
│   ├── LocalSchemeHandler.swift app://local 资源拦截 + Range + 激活代理
│   └── Info.plist
└── BenzWidget/                  桌面组件目标
    ├── CarWidget.swift          systemMedium 卡片（样式对齐安卓那版）
    ├── Resources/               背景图、车图、5 个图标（安卓矢量转的 PNG）
    └── Info.plist
```

网页本体在上级目录 `../benz-E300l-andr/`，打包时整个目录拷进 App 包，路径 `<Bundle>/benz-E300l-andr/`。

---

## 零、没有 Mac 怎么验证（三层，从便宜到贵）

### 第 1 层 · 界面与业务（现在就能做，0 成本，5 分钟）

电脑上起一个局域网静态服务，用 **iPhone 的 Safari 直接打开**：

```bash
cd D:/app
python -m http.server 8913 --bind 0.0.0.0
```

手机连**同一个 WiFi**，Safari 打开：

```
http://192.168.1.6:8913/benz-E300l-andr/login.html
```

能验证：版式、字体、深色视频背景、玻璃材质、滚动、点击、**真实激活流程**（后端已开 CORS，可正常返回），以及激活后跳转六个页面的完整链路。
不能验证：状态栏隐藏、全屏无地址栏、桌面组件、WKWebView 特有的坑。

> 换电脑或换路由器时内网 IP 会变，用 `ipconfig` 看当前 IPv4 再拼地址。手机打不开先确认 Windows 防火墙放行了 8913 端口。

### 第 2 层 · 编译（不用 Mac，用 GitHub 的 macOS 机器）

仓库里已带 `.github/workflows/ios-build.yml`：

1. 把项目推到 GitHub（**公开仓库免费无限时长**，私有仓库每月约 200 分钟 macOS 额度）。
2. 打开仓库 → **Actions** → 左侧 **iOS Build** → 右侧 **Run workflow**。
3. 等 3～6 分钟，下载两个产物：
   - `BenzE300L-unsigned-ipa` —— 两个未签名 ipa（带组件 / 不带组件），第 3 层要用
   - `ios-build-log` —— 完整编译日志（**编不过时把这份发我**，里面有精确行号和原因）

这一步会暴露：Swift 语法/类型错误、`project.yml` 的配置错误、Info.plist 错误、`benz-E300l-andr` 目录有没有被正确拷进包、组件扩展有没有被 embed。

### 第 3 层 · 真机安装（Windows + 免费 Apple ID，不需要 Mac）

**准备（只做一次）**

1. 装 **iTunes**：必须用 apple.com 下载的 exe 安装版，**不要用 Microsoft Store 版**。商店版没有 Apple Mobile Device 服务，Sideloadly 会一直提示找不到设备。
2. 装 **Sideloadly**（sideloadly.io），用最新版。
3. iPhone 上打开 **设置 → 隐私与安全性 → 开发者模式**，打开后按提示**重启手机**。iOS 16 起必须开，否则装完点开就闪退。
4. 数据线连电脑，手机上点「信任此电脑」。

**安装**

1. GitHub Actions 下载 `BenzE300L-unsigned-ipa`，解压得到两个文件：
   - `BenzE300L-unsigned.ipa`（含桌面组件）
   - `BenzE300L-unsigned-nowidget.ipa`（不含组件，只在组件签名失败时用）
2. 打开 Sideloadly，把 ipa 拖进 **IPA** 框；**Apple ID** 填你的；**Bundle ID 留空**（不要手改，改了就和工作组件的 ID 对不上）。
3. 点 **Start** → 输入 Apple ID 密码 → 双重认证验证码。
4. 等 1～3 分钟，看到 `Done` 即为安装完成。
5. 手机上 **设置 → 通用 → VPN与设备管理 → 开发者 App** → 点你的 Apple ID → **信任**。
6. 回桌面打开「奔驰」。

**装桌面组件**：长按桌面空白 → 左上角 **+** → 搜 **奔驰车控** → 选**中尺寸** → 添加。如果搜不到，先把主 App 打开一次（iOS 要求宿主 App 至少运行过一次才会注册组件）。

**常见报错对照**

| 现象 | 原因 | 处理 |
|---|---|---|
| `Unable to connect to device` / 找不到设备 | 商店版 iTunes，或数据线只充电，或没点信任 | 换官网 exe 版 iTunes；换原装线；重新插拔并信任 |
| 装完点开立刻闪退 | 开发者模式没开，或证书没信任 | 补第 3、5 步 |
| `The app ID cannot be registered` / 描述文件失败 | 免费账号 App ID 名额用满，或 ID 被占 | 卸载手机里其它自签 App；或在 `project.yml` 里把两个 `PRODUCT_BUNDLE_IDENTIFIER` 换成自己的前缀（组件必须是 `<App ID>.widget`），重跑第 2 层 |
| `Failed to ... anisette` / 登录卡住 | Sideloadly 版本旧，或账号需先在浏览器验证 | 升级 Sideloadly；先用 Safari 登录一次 appleid.apple.com |
| 装完没有「奔驰车控」组件 | appex 重签失败 | 换 `nowidget` 包先跑通主 App，再单独查组件 |
| 7 天后打不开 | 免费签名到期 | 重跑步骤 2～6，**数据会保留**（同 bundle id 覆盖安装） |

> 免费账号：7 天有效、最多 10 个 App ID / 7 天。我们只用 2 个（App + 组件），够。想免续签可以装 **AltStore / SideStore**，同一 WiFi 下自动续；iOS ≤ 16.6.1 的话还能用 **TrollStore** 永久签名，装完再也不用管。

**不想续签的话**：付费开发者账号（$99/年）可以签 1 年，并且顺带解锁 App Group（组件能读真实车况）。

### 想彻底免线、免证书、免 7 天续签 → TestFlight

有 $99 账号的话，**TestFlight 是本项目最省事的装法**：云端签名直传 App Store Connect，手机装个 TestFlight 点链接就好，不需要 UDID、不需要信任证书、不需要开发者模式、不需要 USB。每个构建 90 天有效。

完整步骤见 **[`TESTFLIGHT.md`](./TESTFLIGHT.md)**（建 App 记录 → 生成 API Key → 填 4 个 Secrets → `mode=testflight` → 手机安装）。

只想给同一台自己的手机用、且不想花 $99，则继续用下面的免费侧载；要给不在身边的手机装，TestFlight 是唯一不用寄设备的方案。

### 真机上出了问题怎么看日志

没有 Mac 就连不上 Safari 调试器，所以壳里内置了两个兜底：

- **摇一摇** → 弹出网页收集到的 `error` / `console.error` / 未捕获 Promise 异常。这是排查白屏、跳转卡死最快的手段。
- localStorage 兜底（见下节）如果不生效，激活状态存不下来，摇一摇日志里会有 `SecurityError`。

---

## 一、有 Mac 时的编译步骤

```bash
brew install xcodegen
cd <项目根>/benz-E300l-ios
xcodegen generate
open BenzE300L.xcodeproj
```

1. 选 `BenzE300L` target → **Signing & Capabilities** → Team 选你的 Apple ID（免费账号选 Personal Team）。
2. Bundle ID 被占用就换成自己的前缀，组件同步改成 `<你的>.widget`。
3. 手机连 Mac，⌘R。

## 二、添加桌面组件

App 装好后：长按桌面空白 → 左上角「+」→ 搜 **奔驰车控** → 中尺寸 → 添加。

## 三、免费账号的限制

| 限制 | 说明 | 解法 |
|---|---|---|
| 7 天有效期 | 到期 App 打不开，重签一次 | 付费账号（$99/年）或 AltStore 同 WiFi 自动续签 |
| 不能用 App Group | 组件读不到 App 内车况/激活状态 | 见第四节 |

## 四、组件是“静态展示”版

不共享数据，所以标题、里程、电量是固定示例值；四个按钮点击后**打开 App**（`benzdemo://act?name=lock|door|window|engine`），不直接执行车控。

页面里要接这个动作：

```js
window.addEventListener('benz:action', function (e) {
  // e.detail = 'lock' | 'door' | 'window' | 'engine'
});
```

想真正「点按钮直接锁车」需要：付费账号 + 两个 target 加 App Groups + iOS 17 的 `AppIntent`。

## 五、iOS 与安卓的差异点（踩坑记录）

| 事项 | 安卓 | iOS |
|---|---|---|
| 页面来源 | `https://app.local`（https，正常 origin） | `app://local`（自定义 scheme，**opaque origin**） |
| localStorage | 原生可用 | 可能抛 `SecurityError`，靠 `storageShim` 桥到 UserDefaults |
| 视频 | `media()` 手写 206 | `Range` 逻辑一致，但 `<video>` 走自定义 scheme，**需真机确认** |
| 激活 | `__act` 原生 POST | 同路由，`URLSession` POST（避开 ATS） |
| 状态栏 | `hide(statusBars)` | `prefersStatusBarHidden` |

`storageShim` 的判定逻辑：启动时先试写一次 `localStorage`，能写就用原生；不能写才把 `window.localStorage` 换成桥接对象（`window.prompt` 同步调原生）。页面代码一行都不用改。

**视频那条是最大的未知**：如果真机上视频不播（只显示 poster 静态图），改法是把 `benz-E300l-andr/` 用 `loadFileURL` 加载（file:// 下 video 一定能播），或内置一个 127.0.0.1 小服务（最接近安卓那套）。两种改法我都能在半小时内换完。

## 六、调试

- 有 Mac：Safari → 开发 → 你的 iPhone → 选这个 App 的 WebView（`isInspectable` 已开，iOS 16.4+）。
- 没 Mac：**摇一摇**看页面日志。

## 七、已验证 / 未验证

- ✅ `project.yml` 能被 XcodeGen 正常解析，`../benz-E300l-andr` 目录以 folder reference 进入包内、组件以 embed 方式进入 `PlugIns/`（第 2 层会打印 `OK: benz-E300l-andr in bundle` / `OK: widget embedded`）。
- ✅ `app://local` 拦截、Range 分片、`/__act` 代理与安卓版本一一对应。
- ✅ 六页网页在 iOS Safari 下的版式（第 1 层）。
- ⚠️ Swift 代码尚未真正编译过（`.github/workflows/ios-build.yml` 就是为了补这一环，第一次跑很可能有 1~2 处编译错误，按日志改）。
- ⚠️ 自定义 scheme 下 `<video>` 播放、localStorage 兜底是否生效，需真机确认。
