package com.mercedes.demo.home;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.ConsoleMessage;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

public class MainActivity extends Activity {

    private static final String HOST = "app.local";
    private static final String BASE = "https://" + HOST + "/";
    private static final String ASSET_ROOT = "www/";
    private static final int BG = 0xFF0B0C0E;
    private static final int NAV_BG = 0xFFF7F8FA;
    // 激活后端（与 www/login.html 里的 API_BASE 保持一致）
    private static final String ACT_API = "http://8.135.59.217:8888";

    private WebView web;
    private final Map<String, String> mime = new HashMap<String, String>();
    private ValueCallback<Uri[]> filePathCallback;
    private static final int REQ_FILE = 1001;
    // 登录页背景视频的字节缓存：<video> 会反复发 Range 请求，assets 每次解压太浪费
    private byte[] mediaBytes;
    private String mediaPath;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        setTheme(R.style.AppTheme);
        super.onCreate(savedInstanceState);
        getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(BG));
        if (Build.VERSION.SDK_INT >= 28) {
            getWindow().getAttributes().layoutInDisplayCutoutMode =
                    android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);

        mime.put("html", "text/html");
        mime.put("htm", "text/html");
        mime.put("js", "application/javascript");
        mime.put("mjs", "application/javascript");
        mime.put("css", "text/css");
        mime.put("json", "application/json");
        mime.put("jpg", "image/jpeg");
        mime.put("jpeg", "image/jpeg");
        mime.put("png", "image/png");
        mime.put("webp", "image/webp");
        mime.put("gif", "image/gif");
        mime.put("svg", "image/svg+xml");
        mime.put("ico", "image/x-icon");
        mime.put("woff", "font/woff");
        mime.put("woff2", "font/woff2");
        mime.put("ttf", "font/ttf");
        mime.put("otf", "font/otf");
        mime.put("mp4", "video/mp4");

        web = new WebView(this);
        web.setLayoutParams(new android.widget.FrameLayout.LayoutParams(-1, -1));
        web.setBackgroundColor(BG);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        if (Build.VERSION.SDK_INT >= 26) {
            s.setSafeBrowsingEnabled(false);
        }

        boolean debuggable = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (Build.VERSION.SDK_INT >= 19) {
            WebView.setWebContentsDebuggingEnabled(debuggable);
        }

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse r = media(request);
                if (r != null) return r;
                return local(request.getUrl().toString());
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, String url) {
                return local(url);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String u = request.getUrl().toString();
                return !u.startsWith(BASE) && !u.startsWith("about:");
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return !url.startsWith(BASE) && !url.startsWith("about:");
            }
        });

        setContentView(web);

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
                    pick.addCategory(Intent.CATEGORY_OPENABLE);
                    pick.setType("image/*");
                    String[] accept = params != null ? params.getAcceptTypes() : null;
                    if (accept != null && accept.length > 0 && accept[0] != null
                            && accept[0].contains("image") == false) {
                        pick.setType("*/*");
                    }
                    startActivityForResult(Intent.createChooser(pick, "选择图片"), REQ_FILE);
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
                return true;
            }

            @Override
            public boolean onConsoleMessage(ConsoleMessage cm) {
                Log.d("WV", cm.message() + " @" + cm.lineNumber());
                return true;
            }
        });

        setupBars();
        web.loadUrl(BASE + "login.html");
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getData() != null) {
                    result = new Uri[]{data.getData()};
                } else if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    result = new Uri[n];
                    for (int i = 0; i < n; i++) {
                        result[i] = data.getClipData().getItemAt(i).getUri();
                    }
                }
            }
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(result);
                filePathCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private WebResourceResponse local(String url) {
        if (url == null || !url.startsWith(BASE)) return null;
        String path = url.substring(BASE.length());
        int cut = path.indexOf('#');
        if (cut >= 0) path = path.substring(0, cut);
        cut = path.indexOf('?');
        if (cut >= 0) path = path.substring(0, cut);
        try {
            path = java.net.URLDecoder.decode(path, "UTF-8");
        } catch (Exception ignored) {
        }
        if (path.length() == 0) path = "login.html";
        if (path.startsWith("__amap")) {
            return amap(url);
        }
        if (path.startsWith("__act")) {
            return activation(url);
        }
        if (path.startsWith("__w")) {
            return widgetSync(url);
        }
        String asset = ASSET_ROOT + path;
        try {
            InputStream in = getAssets().open(asset);
            String ext = "";
            int dot = path.lastIndexOf('.');
            if (dot >= 0) ext = path.substring(dot + 1).toLowerCase(Locale.US);
            String type = mime.get(ext);
            if (type == null) type = "application/octet-stream";
            if ("text/html".equals(type) || "text/css".equals(type) || "application/javascript".equals(type)
                    || "application/json".equals(type)) {
                return new WebResourceResponse(type, "utf-8", in);
            }
            return new WebResourceResponse(type, null, in);
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8",
                    new ByteArrayInputStream("not found".getBytes()));
        }
    }

    /**
     * 媒体文件（登录页背景视频）：必须支持 HTTP Range，否则 video 元素在 WebView 里
     * 拿到的是一整段没有分片的流，表现是不播、不循环、拖动无反应。
     *
     * 做法：一次性把 assets 里的视频读进内存缓存，按请求头 Range 切片返回 206 + Content-Range；
     * 没有 Range 就返回完整 200。缓存只留最后一部片子（本项目就一部）。
     */
    private WebResourceResponse media(WebResourceRequest request) {
        String url = request.getUrl().toString();
        if (!url.startsWith(BASE)) return null;
        String path = url.substring(BASE.length());
        int q = path.indexOf('?');
        if (q >= 0) path = path.substring(0, q);
        String low = path.toLowerCase(Locale.US);
        boolean isMp4 = low.endsWith(".mp4");
        if (!isMp4 && !low.endsWith(".webm")) return null;

        try {
            if (!path.equals(mediaPath) || mediaBytes == null) {
                InputStream in = getAssets().open(ASSET_ROOT + path);
                java.io.ByteArrayOutputStream buf = new java.io.ByteArrayOutputStream();
                byte[] tmp = new byte[16384];
                int n;
                while ((n = in.read(tmp)) > 0) buf.write(tmp, 0, n);
                in.close();
                mediaBytes = buf.toByteArray();
                mediaPath = path;
            }
        } catch (Exception e) {
            Log.d("WV", "media open fail: " + e);
            return null;
        }

        byte[] data = mediaBytes;
        int total = data.length;
        String mimeType = isMp4 ? "video/mp4" : "video/webm";

        Map<String, String> hd = new HashMap<>();
        hd.put("Accept-Ranges", "bytes");
        hd.put("Cache-Control", "no-store");
        hd.put("Access-Control-Allow-Origin", "*");

        String range = null;
        Map<String, String> rq = request.getRequestHeaders();
        if (rq != null) range = rq.get("Range");

        if (range != null && range.startsWith("bytes=")) {
            String spec = range.substring(6).trim();
            int dash = spec.indexOf('-');
            try {
                int start, end = total - 1;
                if (dash == 0) {
                    int len = Integer.parseInt(spec.substring(1).trim());
                    start = Math.max(0, total - len);
                } else {
                    start = Integer.parseInt(spec.substring(0, dash).trim());
                    if (dash + 1 < spec.length()) end = Integer.parseInt(spec.substring(dash + 1).trim());
                }
                if (start < 0) start = 0;
                if (end >= total) end = total - 1;
                if (start > end) {
                    hd.put("Content-Range", "bytes */" + total);
                    return new WebResourceResponse(mimeType, null, 416, "Range Not Satisfiable", hd,
                            new ByteArrayInputStream(new byte[0]));
                }
                int len = end - start + 1;
                hd.put("Content-Range", "bytes " + start + "-" + end + "/" + total);
                hd.put("Content-Length", String.valueOf(len));
                return new WebResourceResponse(mimeType, null, 206, "Partial Content", hd,
                        new ByteArrayInputStream(data, start, len));
            } catch (Exception e) {
                Log.d("WV", "media range parse fail: " + e);
            }
        }

        hd.put("Content-Length", String.valueOf(total));
        return new WebResourceResponse(mimeType, null, 200, "OK", hd,
                new ByteArrayInputStream(data));
    }

    /**
     * 激活接口的本地代理：https://app.local/__act?code=<激活码>&model=<车型>
     *
     * 页面本身跑在 https://app.local 上，直接 POST http://8.135.59.217:8888 会同时踩两个坑：
     * 1) 混合内容：HTTPS 页面请求 HTTP 资源，WebView 默认 MIXED_CONTENT_NEVER_ALLOW，XHR
     *    直接 onerror，页面上就是“无法连接激活服务，请检查网络”；
     * 2) 跨域：后端不带 CORS 头，Content-Type: application/json 还会先发 OPTIONS 预检。
     * 这里由原生侧代发 POST，再以同源响应返回，页面只看到自己的 origin。
     */
    private WebResourceResponse activation(String url) {
        String code = null, model = null;
        try {
            Uri u = Uri.parse(url);
            code = u.getQueryParameter("code");
            model = u.getQueryParameter("model");
        } catch (Exception e) {
            Log.d("WV", "act parse fail: " + e);
        }

        String body;
        if (code == null || code.trim().length() == 0) {
            body = "{\"code\":-1,\"msg\":\"激活码不能为空\"}";
        } else {
            body = null;
            int sc = 0;
            HttpURLConnection c = null;
            try {
                java.net.URL tu = new java.net.URL(ACT_API + "/activation/activate");
                c = (HttpURLConnection) tu.openConnection();
                c.setRequestMethod("POST");
                c.setConnectTimeout(8000);
                c.setReadTimeout(8000);
                c.setUseCaches(false);
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json;charset=UTF-8");
                c.setRequestProperty("Accept", "application/json");
                String req = "{\"code\":\"" + esc(code.trim()) + "\",\"model\":\""
                        + esc(model == null ? "" : model) + "\"}";
                byte[] out = req.getBytes("UTF-8");
                c.setFixedLengthStreamingMode(out.length);
                java.io.OutputStream os = c.getOutputStream();
                os.write(out);
                os.flush();
                os.close();

                sc = c.getResponseCode();
                InputStream in = sc >= 400 ? c.getErrorStream() : c.getInputStream();
                if (in != null) {
                    java.io.ByteArrayOutputStream buf = new java.io.ByteArrayOutputStream();
                    byte[] tmp = new byte[8192];
                    int n, total = 0;
                    while ((n = in.read(tmp)) > 0) {
                        buf.write(tmp, 0, n);
                        total += n;
                        if (total > 256 * 1024) break;
                    }
                    in.close();
                    String text = new String(buf.toByteArray(), "UTF-8").trim();
                    if (text.length() > 0) body = text;
                }
            } catch (java.net.SocketTimeoutException e) {
                Log.d("WV", "act proxy timeout: " + e);
                body = "{\"code\":-1,\"msg\":\"激活请求超时，请检查手机网络后重试\"}";
            } catch (Exception e) {
                Log.d("WV", "act proxy fail: " + e);
                body = "{\"code\":-1,\"msg\":\"无法连接激活服务，请检查手机网络后重试\"}";
            } finally {
                if (c != null) c.disconnect();
            }
            if (body == null) {
                body = "{\"code\":-1,\"msg\":\"激活服务返回异常（HTTP " + sc + "）\"}";
            }
        }

        WebResourceResponse res = new WebResourceResponse("application/json", "utf-8",
                new ByteArrayInputStream(body.getBytes()));
        Map<String, String> hd = new HashMap<>();
        hd.put("Access-Control-Allow-Origin", "*");
        hd.put("Cache-Control", "no-store");
        res.setResponseHeaders(hd);
        return res;
    }

    /** JSON 字符串转义（激活码只会是字母数字横杠，这里仍按 JSON 规范处理） */
    private static String esc(String s) {
        StringBuilder b = new StringBuilder(s.length() + 8);
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch == '"' || ch == '\\') {
                b.append('\\').append(ch);
            } else if (ch < 0x20) {
                b.append(String.format(Locale.US, "\\u%04x", (int) ch));
            } else {
                b.append(ch);
            }
        }
        return b.toString();
    }

    /**
     * 高德 Web 服务的本地代理：https://app.local/__amap?q=<urlencoded 路径+参数>
     * 高德 ditu.amap.com 的接口不带 CORS 头，页面里 fetch 会被浏览器拦掉，
     * 这里由原生侧代取，再以同源响应返回给页面。
     */
    private WebResourceResponse amap(String url) {
        String q = null;
        int i = url.indexOf("q=");
        if (i >= 0) {
            q = url.substring(i + 2);
            int amp = q.indexOf('&');
            if (amp >= 0) q = q.substring(0, amp);
            try {
                q = java.net.URLDecoder.decode(q, "UTF-8");
            } catch (Exception ignored) {
            }
        }
        byte[] body = "{\"status\":\"0\"}".getBytes();
        if (q != null && !q.startsWith("/")) {
            // 相对路径默认落到 ditu.amap.com；也允许传绝对地址（限定 *.amap.com，
            // 搜索用的 www.amap.com/service/poiTips 在另一个域上）
            String target = null;
            if (q.startsWith("http://") || q.startsWith("https://")) {
                try {
                    String h = new java.net.URL(q).getHost();
                    h = h == null ? "" : h.toLowerCase(Locale.US);
                    if (h.equals("amap.com") || h.endsWith(".amap.com")) {
                        target = q.startsWith("http://") ? "https://" + q.substring(7) : q;
                    }
                } catch (Exception ignored) {
                }
            } else {
                target = "https://ditu.amap.com/" + q;
            }
            HttpURLConnection c = null;
            try {
                if (target == null) throw new IllegalArgumentException("host not allowed");
                java.net.URL tu = new java.net.URL(target);
                c = (HttpURLConnection) tu.openConnection();
                c.setConnectTimeout(6000);
                c.setReadTimeout(6000);
                c.setInstanceFollowRedirects(true);
                c.setRequestProperty("User-Agent",
                        "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) "
                                + "Chrome/120.0.0.0 Mobile Safari/537.36");
                String th = tu.getHost() == null ? "" : tu.getHost().toLowerCase(Locale.US);
                c.setRequestProperty("Referer",
                        th.startsWith("www.") ? "https://www.amap.com/" : "https://ditu.amap.com/");
                c.setRequestProperty("Accept", "application/json, text/plain, */*");
                int code = c.getResponseCode();
                InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                if (in != null) {
                    java.io.ByteArrayOutputStream buf = new java.io.ByteArrayOutputStream();
                    byte[] tmp = new byte[8192];
                    int n, total = 0;
                    while ((n = in.read(tmp)) > 0) {
                        buf.write(tmp, 0, n);
                        total += n;
                        if (total > 512 * 1024) break;
                    }
                    in.close();
                    body = buf.toByteArray();
                }
            } catch (Exception e) {
                Log.d("WV", "amap proxy fail: " + e);
            } finally {
                if (c != null) c.disconnect();
            }
        }
        WebResourceResponse res = new WebResourceResponse("application/json", "utf-8",
                new ByteArrayInputStream(body));
        // 同源请求其实不需要 ACAO，但加上后即使页面在 localhost/file 下调试也不会被
        // 浏览器当成「没有 CORS 头」拦掉；no-store 防止缓存到失败的空响应。
        Map<String, String> hd = new HashMap<>();
        hd.put("Access-Control-Allow-Origin", "*");
        hd.put("Cache-Control", "no-store");
        res.setResponseHeaders(hd);
        return res;
    }

    /**
     * 桌面小组件同步：https://app.local/__w?model=<车型>&range=<续航>&fuel=<油量>
     * App 内页面把「当前显示」的数值推过来，落到 SharedPreferences 并立刻刷新组件，
     * 保证桌面卡片与 App 内一致；同时更新「最后同步时间」。
     */
    private WebResourceResponse widgetSync(String url) {
        String model = null, range = null, fuel = null;
        try {
            Uri u = Uri.parse(url);
            model = u.getQueryParameter("model");
            range = u.getQueryParameter("range");
            fuel = u.getQueryParameter("fuel");
        } catch (Exception e) {
            Log.d("WV", "widget sync parse fail: " + e);
        }
        boolean ok = true;
        try {
            if (model != null || range != null || fuel != null) {
                CarWidgetProvider.push(getApplicationContext(), model, range, fuel);
            } else {
                CarWidgetProvider.touchAndRefresh(getApplicationContext());
            }
        } catch (Exception e) {
            ok = false;
            Log.d("WV", "widget sync fail: " + e);
        }
        byte[] body = ("{\"ok\":" + ok + "}").getBytes();
        WebResourceResponse res = new WebResourceResponse("application/json", "utf-8",
                new ByteArrayInputStream(body));
        Map<String, String> hd = new HashMap<>();
        hd.put("Access-Control-Allow-Origin", "*");
        hd.put("Cache-Control", "no-store");
        res.setResponseHeaders(hd);
        return res;
    }

    /**
     * 只隐藏状态栏；系统导航条（手势返回条 / 三键导航）保留显示。
     * 之前是 statusBars+navigationBars 一起 hide + IMMERSIVE_STICKY，
     * 等于把系统返回条彻底藏掉了。
     */
    private void setupBars() {
        Window w = getWindow();
        View decor = w.getDecorView();
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = w.getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars());
                c.show(WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_DEFAULT);
                // 深色手势条：页面底部是白/浅灰，白条会看不见
                c.setSystemBarsAppearance(
                        WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
                        WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
            }
        } else {
            int flags = decor.getSystemUiVisibility();
            flags &= ~(View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_IMMERSIVE
                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
            flags |= View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN;
            if (Build.VERSION.SDK_INT >= 26) {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
            decor.setSystemUiVisibility(flags);
        }
        // 导航条底色取页面底部同色，避免出现黑色条
        w.setNavigationBarColor(NAV_BG);
        if (Build.VERSION.SDK_INT >= 28) {
            w.setNavigationBarDividerColor(Color.TRANSPARENT);
        }
        if (Build.VERSION.SDK_INT >= 29) {
            w.setNavigationBarContrastEnforced(false);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) setupBars();
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        // 每次进入 App 都算一次同步：更新时间戳，并用已存的续航/油量刷新桌面组件
        try {
            CarWidgetProvider.touchAndRefresh(getApplicationContext());
        } catch (Exception e) {
            Log.d("WV", "widget touch fail: " + e);
        }
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.loadUrl("about:blank");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
