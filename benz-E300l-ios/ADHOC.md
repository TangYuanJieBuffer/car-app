# Ad Hoc 远程分发（E 方案）

目标：**ipa 传到分发平台，对方（或你）在 iPhone 的 Safari 点一个链接就装完，全程不连电脑、不插线、不装证书信任。**

代价：必须有一个 **Apple Developer Program 付费账号（$99/年）**。这是 Apple 的硬性要求，Ad Hoc profile 只对付费账号开放，没有替代品。

---

## 一、这套方案的能力边界

| 项目 | 数值 |
|---|---|
| 设备数量 | **100 台 / 会员年**（iPhone 和 iPad 分别计算） |
| 安装有效期 | profile 有效期 **1 年**，到期换 profile 重签 |
| 是否需要信任证书 | **不需要**（用 Apple Distribution 证书签的 Ad Hoc 包可直接运行） |
| 是否需要开开发者模式 | **不需要**（那是 Development 证书侧载的要求） |
| 是否需要同一 WiFi | 不需要，任何网络 |
| 首次启动 | 需联网一次，让系统校验 profile |

## 二、六步流程

### 第 1 步 · 账号（唯一花钱的地方）

1. 打开 <https://developer.apple.com/programs/enroll/>，用你的 Apple ID 注册。
2. 个人身份即可（需要身份证实名 + 与 Apple ID 一致的姓名），审核通常 1～2 天，付款 $99/年。
3. 通过后进 **Membership details**，抄下 **Team ID**（10 位，形如 `A1B2C3D4E5`）。

> 公司账号需要 D-U-N-S 编号，审核更久。个人自用没必要。

### 第 2 步 · 收集设备 UDID

每一台要装的 iPhone 都必须把 UDID 加进 profile，**没加的设备会提示「无法安装此 App」**。

- 最省事：让设备主人用 Safari 打开蒲公英的 UDID 工具 <https://www.pgyer.com/tools/udid>，装一个描述文件，页面会直接显示 UDID（40 位十六进制）。
- 设备在手边：Windows 装 3uTools / 爱思助手，连上就能看到 UDID。
- Mac 用户：Finder 里点设备名下方那行文字，会切换显示 UDID。

抄下来，40 位、无横杠、区分大小写。

### 第 3 步 · 建两个 App ID

<https://developer.apple.com/account/resources/identifiers> → **+** → App IDs → App：

| Bundle ID | 说明 |
|---|---|
| `com.你的前缀.benz` | 主 App（必须和你 `project.yml` 里一致） |
| `com.你们的.benz.widget` | **桌面组件，必须单独建一个**，否则 archive 会失败或组件装完不显示 |

两个都选 **Explicit Bundle ID**，不需要勾任何 Capability。

### 第 4 步 · 生成证书（Windows 就能做，不需要 Mac）

Ad Hoc 用 **Apple Distribution** 证书。

```bash
# 1. 生成私钥 + CSR（-nodes 表示私钥不加密，CI 导入时省事）
openssl req -new -newkey rsa:2048 -nodes \
  -keyout distribution.key \
  -out CertSigningRequest.certSigningRequest \
  -subj "/emailAddress=你的邮箱/CN=你的名字/C=CN"

# 2. 把 CertSigningRequest.certSigningRequest 上传到
#    developer.apple.com → Certificates → + → Apple Distribution
#    下载得到 distribution.cer

# 3. cer 转 pem
openssl x509 -in distribution.cer -inform DER -out distribution.pem -outform PEM

# 4. 合成 p12（会提示设置导出密码，记下来）
openssl pkcs12 -export -inkey distribution.key -in distribution.pem \
  -out distribution.p12 -name "Apple Distribution"
```

**`distribution.key` 一定要留好**，丢了只能吊销证书重来。

### 第 5 步 · 建两个 Ad Hoc profile

1. **Devices** → **+** → 把第 2 步收集的 UDID 全加进去（可批量粘贴）。
2. **Profiles** → **+** → **Ad Hoc**：
   - 主 App：选 `com.…benz` + Apple Distribution 证书 + 设备列表 → 命名 `benz_adhoc_app` → 下载 `app.mobileprovision`
   - 组件：选 `com.…benz.widget` + 同一张证书 + 同一批设备 → 命名 `benz_adhoc_widget` → 下载 `widget.mobileprovision`

**两个 profile 缺一不可**，这是 Ad Hoc 最容易翻车的地方。

### 第 6 步 · CI 签名并分发

把下面 6 个值填进 GitHub 仓库的 **Settings → Secrets and variables → Actions**：

| Secret 名 | 内容 | 怎么来 |
|---|---|---|
| `P12_BASE64` | `base64 -w0 distribution.p12` 的结果 | Windows 上 `certutil -encode distribution.p12 tmp.txt`，去掉头尾两行 |
| `P12_PASSWORD` | 第 4 步设的导出密码 | 自己定的 |
| `PROFILE_APP_BASE64` | `app.mobileprovision` 的 base64 | 同上 |
| `PROFILE_WIDGET_BASE64` | `widget.mobileprovision` 的 base64 | 同上 |
| `TEAM_ID` | 10 位 Team ID | 第 1 步 |

再把下面 4 个值填进 **Variables**（同一个设置页的 Variables 标签，不是 Secrets）：

| Variable 名 | 内容 |
|---|---|
| `BUNDLE_ID` | 主 App 的真实 Bundle ID，如 `com.zhang.benz` |
| `BUNDLE_ID_WIDGET` | 组件 ID，必须等于 `BUNDLE_ID` + `.widget` |
| `PROFILE_APP_NAME` | `benz_adhoc_app`（第 5 步命名的那个） |
| `PROFILE_WIDGET_NAME` | `benz_adhoc_widget` |

> **注意**：`BUNDLE_ID` 必须和 `benz-E300l-ios/project.yml` 里两个 `PRODUCT_BUNDLE_IDENTIFIER` 完全一致。如果你的 ID 不是默认的 `com.mercedes.demo.benz`，先改 `project.yml` 再填 Variables，否则 archive 会因为 profile 与 bundle id 不匹配而失败。

然后 **Actions → iOS Build → Run workflow → mode 选 `adhoc`**，跑完下载 `BenzE300L-adhoc-ipa`。

分发平台二选一：

- **蒲公英** <https://www.pgyer.com>：上传 ipa → 拿到短链和二维码。免费版有安装次数/大小限制，商用要看套餐。
- **Diawi** <https://www.diawi.com>：免费，上传后给链接，**7 天有效**，适合一次性发给几个人。
- **Firebase App Distribution**：免费，可管理测试人员和版本，需要 Google 账号。

手机上用 **Safari**（不要用微信内置浏览器）打开链接 → 点「安装」→ 回桌面打开。

## 三、常见坑

| 现象 | 原因 |
|---|---|
| 安装时提示「无法安装此 App」/「此 App 的完整性无法验证」 | 设备 UDID 没进 profile，或 profile 里没有这台设备 |
| archive 报 `No profile for team ... matching ...widget` | 组件没建独立 App ID / profile |
| 装完桌面没有「奔驰车控」 | 组件 profile 的 App ID 与主 App 后缀不匹配；或主 App 从未运行过一次 |
| 上传蒲公英被拒 | ipa 里的 bundle id 与 profile 不对应（`project.yml` 的 ID 改了但 profile 没重建） |
| 一年后集体打不开 | profile 过期，重建 profile 重签即可，App 数据保留 |
| 设备名额不够 | 每年会员周年时可在 Devices 里移除旧设备回收名额，**一年只能操作一次** |

## 四、不要做的事

- **不要买第三方「企业签名 / 超级签」**。用的是盗用或灰产证书，随时被 Apple 吊销，装了几十台一起失效，还会有账号风险。
- **不要用个人 Apple ID 的「免费」路子去凑 Ad Hoc**，免费账号根本不给你建 Ad Hoc profile，界面上那个选项是灰的。

## 五、当前进度

- ✅ CI 里已加 `mode=adhoc` 分支：导入 p12 → 安装两个 profile → archive → `-exportArchive`（先试 `method=ad-hoc`，Xcode 16 改名 `release-testing`，失败自动回退）→ 上传 ipa。
- ℹ️ 如果你已经有 $99 账号，**更推荐走 `TESTFLIGHT.md`**：不用收 UDID、不用手工做两个 profile，手机点链接就装。
- ✅ `project.yml` 已把两个 target 的 `PROVISIONING_PROFILE_SPECIFIER` 改成 `$(sigh_app)` / `$(sigh_widget)`，由命令行注入，改 ID 不用动工程文件。
- ⚠️ 这条链路没有 Apple 账号就无法端到端验证。第一次跑若失败，把 `ios-build-log` 发我，按日志改。
