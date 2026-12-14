# TestFlight 分发（真正的远程安装）

> 目标：**不插线、不信任证书、不开开发者模式**。手机上装个 TestFlight，点邀请链接就装好。
> 代价：必须有 **$99/年 Apple Developer Program** 账号（App Store Connect 就是它的后台）。

---

## 0. 三条路对比

| | 免费侧载 Sideloadly | Ad Hoc | **TestFlight** |
|---|---|---|---|
| 装的时候 | 必须 USB + Windows | Safari 点链接 | **TestFlight app 点链接** |
| 有效期 | 7 天 | 1 年 | **90 天 / 每个构建** |
| 要 UDID 吗 | 不要 | **必须收集，漏一台就装不上** | **不要** |
| 信任证书 / 开发者模式 | 都要 | 都免 | **都免** |
| 设备上限 | 1 台 | 100 台/年 | 内部 100 人 / 外部 10000 人 |
| 审核 | 无 | 无 | **内部测试不审核**；外部首次 Beta 审核 |
| 续期动作 | 每 7 天重签 | 每年换 profile | 每 90 天传一个新 build |

**结论**：自己用、或要装到不在身边的手机上 → TestFlight 最省事。
Ad Hoc 只在「对方不想装 TestFlight」「必须要 1 年有效期」时更划算。

---

## 1. 一次性准备（约 30 分钟，账号审核除外）

### 1.1 开发者账号
[developer.apple.com/programs](https://developer.apple.com/programs/) 注册，个人身份实名，$99，通常 1~2 天过审。
过审后在 **Membership details** 抄下 **Team ID**（10 位，形如 `A1B2C3D4E5`）。

### 1.2 在 App Store Connect 建 App 记录
[appstoreconnect.apple.com](https://appstoreconnect.apple.com) → **App** → 左上「+」→ **新建 App**：

| 字段 | 填什么 |
|---|---|
| 平台 | iOS |
| 名称 | 例如「奔驰车控」（**全球唯一**，被占用就加后缀，如「奔驰车控 Demo」） |
| 主要语言 | 简体中文 |
| 套装 ID | 下拉选 `com.xxx.benz`（就是 `BUNDLE_ID`） |
| SKU | 随便，如 `benz-e300l-001` |
| 用户访问权限 | 完全访问 |

> 下拉里没有这个 Bundle ID，说明还没注册：**Certificates, Identifiers & Profiles → Identifiers → +** 建一个 App ID（Explicit），Bundle ID 填 `com.xxx.benz`。组件那个 `com.xxx.benz.widget` **不用手动建**，自动签名会创建。

### 1.3 生成 App Store Connect API Key
App Store Connect → **用户和访问** → **集成** → **App Store Connect API** → **团队密钥** → 「+」

- 名称：`ci-upload`
- 权限：**App 管理**（App Manager）——选成「开发者」会上传失败，因为它不能建 profile
- 生成后 **下载 `AuthKey_XXXXXXXXXX.p8`，只能下载一次**，丢了就删掉重来

记下两样：
- **密钥 ID**（10 位，就是文件名里那串）→ `ASC_KEY_ID`
- **Issuer ID**（页面上方一长串 UUID）→ `ASC_ISSUER_ID`

### 1.4 把 p8 转成 base64（Windows 一行）

PowerShell：
```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\Downloads\AuthKey_ABC1234567.p8")) | Set-Clipboard
```

Git Bash：
```bash
base64 -w0 AuthKey_ABC1234567.p8
```

---

## 2. 填到 GitHub 仓库

**Settings → Secrets and variables → Actions**

Secrets（4 个，必填）：

| 名称 | 值 |
|---|---|
| `ASC_KEY_ID` | 1.3 的密钥 ID |
| `ASC_ISSUER_ID` | 1.3 的 Issuer ID |
| `ASC_KEY_P8_BASE64` | 1.4 的 base64 |
| `TEAM_ID` | 1.1 的 Team ID |

Variables（可选，不填用默认值）：`BUNDLE_ID`、`BUNDLE_ID_WIDGET`。
默认已经是 `com.mercedes.demo.benz` / `com.mercedes.demo.benz.widget`，**换了自己的前缀就必须两个都填**。

---

## 3. 跑构建

Actions → **iOS Build** → **Run workflow** → mode 选 **`testflight`** → Run。

流水线会做：
1. `xcodegen generate`
2. 用 API Key **现场向 Apple 申请分发证书和 App Store 描述文件**（自动签名，你不需要手工导 p12）
3. `xcodebuild archive`，build 号自动取 `100 + run_number`（避免「版本号必须更大」被拒）
4. 导出 `app-store` ipa
5. `altool` 上传，失败自动回退 `fastlane pilot`
6. 上传 ipa 和三个日志作为 artifact

首次约 8~15 分钟（含 `brew install`）。

---

## 4. 手机上装

1. App Store 搜 **TestFlight** 装上。
2. 用**和开发者账号同一个 Apple ID** 登录（内部测试必须一致）。
3. App Store Connect → 你的 App → **TestFlight** → 等构建状态从「正在处理」变「准备提交」。
4. 左侧「内部测试」→ 建组 → 把自己加进去 → 点「邀请测试员」，手机会收到 TestFlight 推送/邮件，点开安装。

### 内部测试 vs 外部测试（最容易误解的一点）

| | 内部测试 | 外部测试 |
|---|---|---|
| 谁能装 | **必须是你团队的 App Store Connect 用户** | 任何 Apple ID |
| 审核 | **不需要**，几分钟可用 | **首次必须 Beta App Review**（1~2 天） |
| 人数 | 100 | 10000 |
| 要填测试信息 | 不要 | 要（测试内容、反馈邮箱、联系人） |

**个人账号的「内部测试」实际上只有你自己**——因为团队成员也只有你。
所以：手机是你自己的 Apple ID → 内部测试，当天就能用；手机是别人的 → 必须走外部测试组 + 提交一次 Beta 审核。

---

## 5. 有效期与续期

- 每个构建 **90 天**后过期，TestFlight 里会显示剩余天数。
- 到期前重跑一次 `mode=testflight` 即可（build 号自动 +1）。手机 TestFlight 会提示更新。
- 覆盖安装，**App 内的激活状态和数据都保留**（同一 Bundle ID）。

---

## 6. 报错对照表

| 报错 / 现象 | 原因与处理 |
|---|---|
| `No suitable application records were found` | ASC 里没建 App 记录，或 App 记录的套装 ID ≠ `BUNDLE_ID` |
| `The bundle version must be higher than the previously uploaded version` | build 号没递增。流水线默认 `100+run_number` 已规避；若你手工传过更大的号，把 workflow 里的 `100` 调大 |
| `Invalid Signature` / `code object is not signed at all` | 上传了 unsigned ipa。必须用本 job 导出的 `BenzE300L-testflight.ipa` |
| 上传成功，TestFlight 里一直「正在处理」超过 1 小时 | 最常见是图标问题（缺 1024 或带 alpha）；看 Apple 发来的 `ITMS-9xxxx` 邮件 |
| `ITMS-90022 Missing required icon file` | `Assets.xcassets/AppIcon` 缺 1024×1024 不透明 PNG |
| 构建出现了，但没有「合规信息」入口 / 无法测试 | 出口合规未填。已在 `Info.plist` 声明 `ITSAppUsesNonExemptEncryption=false`，重新构建即可 |
| 组件（桌面小组件）装完搜不到 | 先**把 App 打开一次**，iOS 才会注册扩展；再长按桌面「+」搜「奔驰车控」 |
| 外部测试提交被拒 4.2 Minimum Functionality | 套壳 App 常见。改回**内部测试**（不审核）即可自用；要给外部人用，需在测试信息里说明用途并提供激活码 |

---

## 7. TestFlight 比 Ad Hoc 省掉的三件事

1. **不用收 UDID**：Ad Hoc 的 profile 必须把每台设备 UDID 打进去，错一台就提示「无法安装」，而且看不出原因。
2. **不用手工做证书和 profile**：Ad Hoc 要 Windows 上 OpenSSL 出 CSR → 换证书 → 建两个 Ad Hoc profile → 转 base64 传 Secrets。TestFlight 只要一个 API Key，Xcode 自己申请。
3. **组件不用单独配**：App Store 分发会由 Apple 重签 `PlugIns/BenzWidget.appex`；Ad Hoc 必须给 widget 单独建 App ID + profile。

---

## 8. 外部 Beta 审核：这个 App 会不会被拒

Beta 审核用的是 App Store 审核指南的一个子集，重点不是「做得够不够好」，而是三件事：**能不能用、有没有误导、有没有侵权**。所以「WebView 套壳」本身不是 Beta 阶段的主要拒因。

| 条款 | 风险 | 实际情况 |
|---|---|---|
| **2.1 App Completeness** | **高，但完全可避免** | 审核员必须能进 App。我们的激活码**一码一用**，审核员用掉之后，下一轮 build 就进不去了 |
| **5.2.1 / 4.1 品牌与仿冒** | **中** | App 名称、图标、界面若被认为在冒充官方 Mercedes me，会被要求出示授权 |
| **5.1.1 隐私政策** | 中 | 外部测试必须有可公开访问的隐私政策 URL，没填直接打回 |
| **4.2 Minimum Functionality** | 低 | Beta 阶段很少用这条；它是正式上架的主要风险，不是 Beta 的 |
| **2.3.1 误导** | 低~中 | 界面是模拟车控，测试描述里写明「演示、非真实车辆」即可 |

### 8.1 消除 2.1（必做，否则一定被打回）

1. 后端准备一个**允许重复使用**的审核专用码，例如 `TESTFLIGHT-DEMO`（不要用一码一用的正式码）。
2. 在 ASC 的「测试信息」里明确写出这个码。
3. 上传前自己先用 TestFlight 版走一遍完整路径：输码 → 进首页 → 六个页面全开 → 加桌面组件。

### 8.2 消除 5.2 / 4.1（建议做）

- **App Store Connect 里的 App 名称不要用「奔驰」「Mercedes-Benz」「Mercedes me」**，用 `Benz E300L 车控演示` 这类中性名。名称是全球唯一的，带品牌词也更容易被人工复核。
- 截图避免出现大号星徽和 `Mercedes me` 字样。
- 测试描述第一句就写清：`本 App 为第三方车控界面演示，与 Mercedes-Benz 官方无关`。
- 桌面显示名现在是 `CFBundleDisplayName = 奔驰`。Beta 阶段一般不管这个，但要彻底稳妥可改成「车控演示」——注意这会影响主屏图标下的文字。

### 8.3 消除 5.1.1

隐私政策 URL 是**必填项**，内容不需要长，说清三句就够：不收集个人信息 / 激活码仅用于本机校验 / 数据只存在本机 localStorage。可以放在任意可公开访问的静态页（GitHub Pages、你自己的 8888 服务都行）。

### 8.4 测试信息模板（直接粘进 ASC）

**Beta App 描述：**

```
第三方车控界面演示 App，用于验证车机交互与桌面组件的展示效果，非 Mercedes-Benz 官方产品。

测试重点：
1) 激活码登录
2) 六个页面切换（车辆 / 发现 / 商城 / 服务 / 我的 / 登录）
3) 桌面中尺寸组件添加，以及组件按钮跳转

测试激活码：TESTFLIGHT-DEMO
无需真实车辆，页面内所有车况数据均为演示数据。
```

**反馈邮箱 / 联系人**：填你自己的邮箱和手机号即可。

> 如果还是被拒并且理由是 4.2，说明 Apple 认为功能太薄。这种情况改走**内部测试**：内部测试不审核，自己用完全够；只有要把包发给别人的 Apple ID 时才需要外部测试。

---

## 9. 相关改动记录

- `.github/workflows/ios-build.yml` 新增 `testflight` job（mode 输入项第三个取值）。
- `BenzE300L/Info.plist` 加 `ITSAppUsesNonExemptEncryption = false`。
- build 号由 `100 + github.run_number` 自动生成，不再手改 `CURRENT_PROJECT_VERSION`。
- 上传双通道：`xcrun altool` → 失败/不存在时 `brew install fastlane` + `pilot upload`。
