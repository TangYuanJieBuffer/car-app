# WebClip：把网页装成桌面图标

淘宝上那些「浏览器直接下载安装、不用网盘」的车控模拟器，走的就是这条路：**不是装 App，是装一份描述文件**。
描述文件里只写着「哪个网址、叫什么名、用什么图标、要不要全屏」。安装后桌面多一个图标，点开是全屏网页，没有地址栏。

不需要证书、不需要签名、不需要 UDID、不需要审核、不会过期，任何 iPhone 都能装。
代价是三条硬约束：**做不了桌面小组件**、**必须联网**、**拿不到设备指纹**（那都需要原生 App）。

## 文件

| 文件 | 用途 |
|---|---|
| `benz.mobileconfig` | 描述文件本体（图标已内嵌，改成你的域名后重新生成） |
| `install.html` | 手机打开的引导页：三步安装 + 微信拦截提示 + 更新/移除说明 |
| `make_webclip.py` | 生成描述文件（支持带 `?code=` 的每人一码版本） |
| `serve.py` | 带正确 MIME 的本地预览服务（`http.server` 给 `.mobileconfig` 的 MIME 不对，iOS 不弹安装提示） |
| `icon-256.png` | 桌面图标（从 iOS AppIcon 缩来） |

## 生成描述文件

```bash
# 最常用：站点根 + 自动拼 /app/entry.html
python benz-E300l-andr/webclip/make_webclip.py --site https://car.example.com --name "车控"

# 每人一码：把码带进地址，点图标自动激活，用户不用手输
python benz-E300l-andr/webclip/make_webclip.py --site https://car.example.com ^
  --code E300L-8F2K-9XQ1 --name "车控" --out clips/8F2K.mobileconfig
```

必须是 **https**：http 站点装出来的图标会被标不安全，部分 iOS 版本直接拒绝安装。

## 为什么入口是 entry.html 而不是 login.html

桌面图标每次点开都打开同一个地址。如果指向 `login.html`，用户每次都要重新输码；指向 `index.html`，没激活的人又会被守卫弹回登录页。
所以入口页 `entry.html` 负责分流：**已激活 → index，未激活 → login**（回到 login 仍必须重新输码，符合原有规则）。
如果地址带了 `?code=`，它会直接调 `/activation/activate` 自动激活，失败才带着服务端原文回登录页预填。

## iPhone 上试（本地）

1. 电脑上跑 `python benz-E300l-andr/webclip/serve.py`（默认 8913）
2. 手机连同一 WiFi，**Safari** 打开 `http://<电脑内网IP>:8913/webclip/install.html`
3. 点下载 → 允许 → 设置 → 通用 → VPN与设备管理 → 已下载的描述文件 → 安装 → 输锁屏密码
4. 回桌面点图标。首次要激活一次（见下）

## 上线步骤（公网）

```bash
# 1. 前端上传到 app/ 子目录（nginx 的 root 是 /var/www/benz）
rsync -av --delete benz-E300l-andr/ root@服务器:/var/www/benz/app/

# 2. 描述文件与引导页已在前端目录里（webclip/），随上面一起上传

# 3. nginx
scp deploy/nginx-benz.conf root@服务器:/etc/nginx/conf.d/benz.conf
ssh root@服务器 'nginx -t && systemctl reload nginx'
```

配置里要改两处：`car.example.com` → 你的域名，证书路径 → 你的证书（没有就用 `certbot --nginx -d 域名` 自动签）。

对外两个地址：

- `https://域名/app/webclip/install.html` —— 发给用户的就是这个
- `https://域名/app/entry.html` —— 描述文件里写的入口（用户看不到）

## 第一次点开为什么要再激活一次

iOS 把桌面图标当作**独立存储**（独立 website data store），和 Safari 的 localStorage / cookie 完全隔离。
所以 Safari 里激活过，装成图标还要再激活一次。这一步无法绕过。

**这条和"一码一用"直接冲突**：同一个码第二次激活会被后端拒绝，用户就锁死在登录页。两种解法：

1. **每人一码专属描述文件**（推荐）：`--code` 把码写进地址，用户点图标自动激活，全程不手输。码只出现在他自己的描述文件里。
2. **后端改成幂等**：同码再次请求时，若设备指纹一致（或 N 天内允许 M 次）→ 直接返回成功；不一致才拒绝。掉签重装、清缓存、换签名工具都靠它自救。

WebClip 没有 IDFV/IMEI，指纹只能是 `UA + IP`，所以比对要宽松（建议只比 UA 前缀 + 允许 IP 变化），否则用户换个网络就被判"设备不符"。

## 卸载

设置 → 通用 → VPN与设备管理 → 点「车控」→ 移除描述文件。桌面图标会一起消失。

## 安全提示（给别人装的描述文件一定要看）

描述文件不止能装 WebClip，还能塞 VPN、根证书、MDM 远程管理。别人发来的描述文件，装之前先在
设置 → 通用 → VPN与设备管理 里点开看内容：**只有「Web Clip」一项才安全**；出现 VPN、证书、MDM 的，一律移除。
带 MDM 的描述文件可以让对方远程下发配置甚至抹掉设备。

我们自己生成的文件只含 `PayloadType = com.apple.webClip.managed` 一项，可以用这条命令自检：

```bash
python -c "import plistlib;d=plistlib.load(open('benz-E300l-andr/webclip/benz.mobileconfig','rb'));print([c['PayloadType'] for c in d['PayloadContent']])"
# → ['com.apple.webClip.managed']
```
