/*!
 * 真实高德地图 · 选点页
 * ---------------------------------------------------------------
 * 底图：高德官方瓦片（webrd0{1-4}.is.autonavi.com, style=8 街道图）
 * 坐标：GCJ-02（火星坐标，与高德瓦片同一基准）
 * 逆地理编码：ditu.amap.com/service/regeo（免 key，走原生同源代理）
 * 地点搜索：www.amap.com/service/poiTips（免 key，带经纬度，同样走代理）
 * ---------------------------------------------------------------
 * 高德这两个接口都不发 CORS 头，页面里直接 fetch 会被浏览器拦掉，
 * 所以统一由 WebView 原生侧（MainActivity.amap）代取：
 *     fetch("/__amap?q=<整条 https://...amap.com/... 地址>")
 * 浏览器预览（file:// / localhost）没有这个代理，搜索会明确提示而不是一直转圈。
 *
 * 不依赖任何第三方 JS 库，纯手写 slippy map。
 */
(function () {
  "use strict";

  var STORE = "app.map.v1";
  var DEF = { lon: 120.579081, lat: 31.294546, z: 17 };  // 苏州市体育中心（GCJ-02）
  var ME = { lon: 120.579081, lat: 31.295121 };          // demo：「我的位置」（距车辆约 64 米）
  var MINZ = 3, MAXZ = 19, TS = 256;

  /* ---------- 墨卡托投影 ---------- */
  function world(z) { return TS * Math.pow(2, z); }
  function projX(lon, z) { return (lon + 180) / 360 * world(z); }
  function projY(lat, z) {
    var s = Math.sin(lat * Math.PI / 180);
    return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * world(z);
  }
  function unprojX(x, z) { return x / world(z) * 360 - 180; }
  function unprojY(y, z) {
    var n = Math.PI - 2 * Math.PI * y / world(z);
    return 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  }

  /* ---------- 距离 ---------- */
  function dist(a, b) {
    var R = 6371008.8, rad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    var s = Math.sin(dLat / 2), t = Math.sin(dLon / 2);
    var h = s * s + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * t * t;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function fmtDist(m) {
    if (m < 1000) return Math.round(m) + " 米";
    return (m / 1000).toFixed(1) + " 公里";
  }

  /* ---------- 瓦片地图组件 ---------- */
  var subI = 0;
  function tileUrl(z, x, y) {
    var s = [1, 2, 3, 4][(subI++) & 3];
    return "https://webrd0" + s + ".is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8"
      + "&x=" + x + "&y=" + y + "&z=" + z;
  }

  function TileMap(node, opt) {
    opt = opt || {};
    this.node = node;
    this.inter = opt.interactive !== false;
    this.onPick = opt.onPick || null;
    this.onSettle = opt.onSettle || null;
    this.cache = {};
    this.z = opt.zoom || DEF.z;
    this.cx = projX(opt.lon || DEF.lon, this.z);
    this.cy = projY(opt.lat || DEF.lat, this.z);
    this.layer = document.createElement("div");
    this.layer.className = "tk-layer";
    node.insertBefore(this.layer, node.firstChild);
    this.anim = 0;
    this._bind();
    var self = this;
    this._ro = null;
    if (window.ResizeObserver) {
      this._ro = new ResizeObserver(function () { self.render(); });
      this._ro.observe(node);
    }
    this.render();
  }

  TileMap.prototype.size = function () {
    return { w: this.node.clientWidth, h: this.node.clientHeight };
  };

  TileMap.prototype.toGeo = function (ax, ay) {
    var s = this.size();
    return {
      lon: unprojX(this.cx - s.w / 2 + ax, this.z),
      lat: unprojY(this.cy - s.h / 2 + ay, this.z)
    };
  };
  TileMap.prototype.center = function () {
    return { lon: unprojX(this.cx, this.z), lat: unprojY(this.cy, this.z) };
  };

  TileMap.prototype.setView = function (lon, lat, z) {
    if (z) this.z = Math.max(MINZ, Math.min(MAXZ, z));
    this.cx = projX(lon, this.z);
    this.cy = projY(lat, this.z);
    this.render();
  };

  TileMap.prototype.zoomAt = function (dz, ax, ay) {
    var s = this.size();
    if (ax == null) { ax = s.w / 2; ay = s.h / 2; }
    var g = this.toGeo(ax, ay);
    var z = Math.max(MINZ, Math.min(MAXZ, this.z + dz));
    if (z === this.z) return;
    this.z = z;
    this.cx = projX(g.lon, z) - ax + s.w / 2;
    this.cy = projY(g.lat, z) - ay + s.h / 2;
    this.render();
    if (this.onSettle) this.onSettle(this.center());
  };

  // 用 setTimeout 驱动（比 rAF 稳：WebView 后台、无渲染帧时也能跑完）
  TileMap.prototype.animateTo = function (lon, lat, z, done) {
    var self = this, from = this.center(), fromZ = this.z;
    var toZ = z || fromZ, dur = 320, t0 = (window.performance || Date).now();
    if (this.anim) clearTimeout(this.anim);
    function step() {
      var k = Math.min(1, ((window.performance || Date).now() - t0) / dur);
      var e = 1 - Math.pow(1 - k, 3);
      self.setView(from.lon + (lon - from.lon) * e, from.lat + (lat - from.lat) * e,
        fromZ + (toZ - fromZ) * e);
      if (k < 1) self.anim = setTimeout(step, 16);
      else {
        self.anim = 0;
        self.setView(lon, lat, Math.round(toZ));
        if (done) done();
      }
    }
    step();
  };

  TileMap.prototype.render = function () {
    var node = this.node, s = this.size(), w = s.w, h = s.h;
    if (!w || !h) return;
    var z = Math.round(this.z), maxT = Math.pow(2, z), ts = TS;
    var cx = projX(this.center().lon, z), cy = projY(this.center().lat, z);
    var x0 = Math.floor((cx - w / 2) / ts), x1 = Math.floor((cx + w / 2 - 0.01) / ts);
    var y0 = Math.max(0, Math.floor((cy - h / 2) / ts), 0);
    var y1 = Math.min(maxT - 1, Math.floor((cy + h / 2 - 0.01) / ts));
    var seen = {}, self = this;
    for (var y = y0; y <= y1; y++) {
      for (var x = x0; x <= x1; x++) {
        var gx = ((x % maxT) + maxT) % maxT;
        var key = z + "|" + gx + "|" + y;
        seen[key] = 1;
        var el = this.cache[key];
        if (!el) { el = this._tile(key, z, gx, y); }
        el.style.transform = "translate3d(" + Math.round(x * ts - cx + w / 2) + "px,"
          + Math.round(y * ts - cy + h / 2) + "px,0)";
      }
    }
    for (var k in this.cache) {
      if (!seen[k]) {
        var e = this.cache[k];
        if (e.parentNode) e.parentNode.removeChild(e);
        delete this.cache[k];
      }
    }
  };

  TileMap.prototype._tile = function (key, z, x, y) {
    var img = document.createElement("img");
    img.className = "tk-tile";
    img.alt = "";
    img.draggable = false;
    var tries = 0;
    img.onload = function () { img.classList.add("on"); };
    img.onerror = function () {
      if (tries++ < 3) img.src = tileUrl(z, x, y);
      else img.classList.add("bad");
    };
    img.src = tileUrl(z, x, y);
    this.layer.appendChild(img);
    this.cache[key] = img;
    return img;
  };

  TileMap.prototype._bind = function () {
    if (!this.inter) return;
    var self = this, node = this.node;
    var pts = {}, dragging = false, moved = false, sx = 0, sy = 0, cx0 = 0, cy0 = 0;
    var pinch0 = 0, pinchC = null, baseZ = 0, kAnim = 0;

    function factor() {
      var r = node.getBoundingClientRect();
      return (r.width / node.clientWidth) || 1;
    }
    function pos(e) {
      var r = node.getBoundingClientRect(), k = factor();
      return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
    }

    node.addEventListener("pointerdown", function (e) {
      if (self.anim) { clearTimeout(self.anim); self.anim = 0; }
      try { node.setPointerCapture(e.pointerId); } catch (err) {}
      pts[e.pointerId] = pos(e);
      var n = Object.keys(pts).length;
      if (n === 1) {
        dragging = true; moved = false;
        sx = pts[e.pointerId].x; sy = pts[e.pointerId].y;
        cx0 = self.cx; cy0 = self.cy;
        node.classList.add("dragging");
      } else if (n === 2) {
        dragging = false;
        var a = pts[Object.keys(pts)[0]], b = pts[Object.keys(pts)[1]];
        pinch0 = Math.hypot(a.x - b.x, a.y - b.y);
        pinchC = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        baseZ = self.z;
        self.layer.style.transformOrigin = pinchC.x + "px " + pinchC.y + "px";
      }
    });

    node.addEventListener("pointermove", function (e) {
      if (!pts[e.pointerId]) return;
      pts[e.pointerId] = pos(e);
      var keys = Object.keys(pts);
      if (keys.length === 1 && dragging) {
        var p = pts[e.pointerId];
        var dx = p.x - sx, dy = p.y - sy;
        if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
        self.cx = cx0 - dx;
        self.cy = cy0 - dy;
        self._clamp();
        self.render();
      } else if (keys.length === 2) {
        var a = pts[keys[0]], b = pts[keys[1]];
        var d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch0 > 4) {
          var kk = Math.max(0.4, Math.min(3.2, d / pinch0));
          self.layer.style.transform = "scale(" + kk + ")";
          kAnim = kk;
        }
        moved = true;
      }
    });

    function up(e) {
      if (!pts[e.pointerId]) return;
      var p = pts[e.pointerId];
      delete pts[e.pointerId];
      var keys = Object.keys(pts);
      if (keys.length === 0) {
        node.classList.remove("dragging");
        if (kAnim) {
          var dz = Math.round(Math.log(kAnim) / Math.LN2);
          self.layer.style.transform = "";
          kAnim = 0;
          if (dz) { self.zoomAt(dz, pinchC.x, pinchC.y); moved = true; }
        }
        if (dragging && !moved && self.onPick) self.onPick(self.toGeo(p.x, p.y));
        else if (dragging && moved && self.onSettle) self.onSettle(self.center());
        dragging = false;
      } else if (kAnim) {
        self.layer.style.transform = "";
        kAnim = 0;
        dragging = false;
      }
    }
    node.addEventListener("pointerup", up);
    node.addEventListener("pointercancel", up);

    node.addEventListener("wheel", function (e) {
      e.preventDefault();
      var p = pos(e);
      self.zoomAt(e.deltaY < 0 ? 1 : -1, p.x, p.y);
    }, { passive: false });
  };

  TileMap.prototype._clamp = function () {
    var s = this.size(), wd = world(this.z);
    this.cy = Math.max(0, Math.min(wd, this.cy));
    if (s.w >= wd) this.cx = wd / 2;
  };

  /* ---------- 网络：一律走 WebView 原生同源代理 ---------- */
  // 只有 App 里（页面域 app.local）才有 MainActivity.amap 这个代取通道；
  // 浏览器预览没有，也就没有 CORS 可行方案，所以直接提示，别让界面一直转圈。
  var IN_APP = location.host === "app.local" || window.__AMAP_PROXY__ === true;

  function amapGet(target, ms, ctl) {
    var opt = { cache: "no-store" };
    if (ctl) opt.signal = ctl.signal;
    var req = fetch("/__amap?q=" + encodeURIComponent(target), opt).then(function (r) {
      if (!r.ok) throw new Error("http " + r.status);
      return r.json();
    });
    return new Promise(function (res, rej) {
      var done = false;
      var t = setTimeout(function () {
        if (done) return;
        done = true;
        if (ctl) { try { ctl.abort(); } catch (e) {} }
        rej(new Error("timeout"));
      }, ms || 7000);
      req.then(function (v) { if (!done) { done = true; clearTimeout(t); res(v); } },
        function (e) { if (!done) { done = true; clearTimeout(t); rej(e); } });
    });
  }

  /* ---------- 逆地理编码 ---------- */
  // 高德官方（经原生代理）：省市区 + 最近道路 + 方位/距离
  function regeoAmap(lon, lat, ctl, cb) {
    var u = "https://ditu.amap.com/service/regeo?longitude=" + lon.toFixed(6)
      + "&latitude=" + lat.toFixed(6);
    amapGet(u, 7000, ctl).then(function (d) {
      var x = d && d.data ? d.data : null;
      cb(x && (String(x.code) === "1") && x.desc ? x : null);
    }).catch(function () { cb(null); });
  }

  /* ================= 页面接线 ================= */
  function boot() {
    var picker = document.getElementById("picker");
    var cardEl = document.getElementById("privacyCard");
    var mapNode = document.getElementById("pkMap");
    if (!picker || !cardEl || !mapNode) return;

    var mapWrap = document.getElementById("mapWrap");
    var badgeEl = document.getElementById("mapBadge");
    var placeEl = document.getElementById("mapPlace");
    var pinEl = cardEl.querySelector(".map-pin");
    var qEl = document.getElementById("pkQ");
    var resEl = document.getElementById("pkResults");
    var clearEl = document.getElementById("pkClear");
    var nameEl = document.getElementById("pkName");
    var addrEl = document.getElementById("pkAddr");
    var distEl = document.getElementById("pkDist");
    var noteEl = document.getElementById("pkNote");

    var st = { lon: DEF.lon, lat: DEF.lat, z: DEF.z, name: "", addr: "", dist: 0,
      seed: (nameEl.textContent || "").trim() };   // 默认卡片上的地名，打开时先沿用，拖动后作废

    /* ---- 底图 ---- */
    var map = new TileMap(mapNode, {
      lon: st.lon, lat: st.lat, zoom: st.z,
      onSettle: function () { st.seed = ""; locate(); },
      onPick: function (g) {
        st.seed = "";
        map.animateTo(g.lon, g.lat, map.z, function () { locate(); });
      }
    });

    /* ---- 逆地理编码：拖动/选点后取中心点地址（带取消，拖拽不会堆请求） ---- */
    var rgSeq = 0, rgCtl = null;
    function locate(seedName) {
      var c = map.center(), id = ++rgSeq;
      if (rgCtl) { try { rgCtl.abort(); } catch (e) {} }
      rgCtl = ("AbortController" in window) ? new AbortController() : null;
      var AM = null, got = false;
      nameEl.textContent = "正在获取地址…";
      addrEl.textContent = "";
      distEl.textContent = "";

      function paint() {
        if (id !== rgSeq) return;
        var nm = seedName || "";
        var addr = "";
        if (AM) {
          var roads = (AM.road_list || []).filter(function (x) { return x && x.name; });
          var near = roads[0] || null;
          if (!nm) nm = near ? near.name : "地图选点";
          addr = (AM.desc || "").replace(/,/g, " ")
            + (near ? " · " + near.name : "")
            + (near && near.direction ? " " + dirCn(near.direction) : "")
            + (near && near.distance ? " " + near.distance + " 米" : "");
        } else {
          if (!nm) nm = "地图选点";
          addr = "经纬度 " + c.lon.toFixed(5) + ", " + c.lat.toFixed(5);
        }
        st.name = nm;
        st.addr = addr;
        st.lon = c.lon; st.lat = c.lat;
        st.dist = dist(c, ME);
        nameEl.textContent = nm;
        addrEl.textContent = addr;
        distEl.textContent = "距您 " + fmtDist(st.dist);
      }

      regeoAmap(c.lon, c.lat, rgCtl, function (r) { got = true; AM = r; paint(); });
      // 网络慢时先把经纬度显示出来，不让卡片空着
      setTimeout(function () {
        if (id === rgSeq && !got) paint();
      }, IN_APP ? 3500 : 500);
    }

    function dirCn(d) {
      return ({ East: "东侧", West: "西侧", South: "南侧", North: "北侧", NorthEast: "东北侧",
        NorthWest: "西北侧", SouthEast: "东南侧", SouthWest: "西南侧" })[d] || "";
    }

    /* ---- 搜索（高德输入提示，免 key，带 GCJ-02 经纬度） ---- */
    var sTimer = 0, sSeq = 0, sCtl = null;
    function search(q) {
      var id = ++sSeq;
      if (sCtl) { try { sCtl.abort(); } catch (e) {} }
      sCtl = ("AbortController" in window) ? new AbortController() : null;
      resEl.classList.add("on");
      if (!IN_APP) {
        resEl.innerHTML = '<li class="r-empty">预览环境不支持联网搜索，请在 App 内使用</li>';
        return;
      }
      resEl.innerHTML = '<li class="r-empty">搜索中…</li>';
      var url = "https://www.amap.com/service/poiTips?words=" + encodeURIComponent(q)
        + "&citylimit=false&type=";
      amapGet(url, 8000, sCtl).then(function (d) {
        if (id !== sSeq) return;
        if (!d || !d.data) {
          resEl.innerHTML = '<li class="r-empty">搜索失败，请点一下重试</li>';
          return;
        }
        var tips = ((d.data.tip_list) || [])
          .map(function (t) { return t && t.tip; })
          .filter(function (t) { return t && t.name && +t.x && +t.y; });
        var seen = {};
        tips = tips.filter(function (t) {
          var k = t.name + "@" + (+t.x).toFixed(4);
          if (seen[k]) return false;
          seen[k] = 1;
          return true;
        });
        if (!tips.length) {
          resEl.innerHTML = '<li class="r-empty">没有找到相关地点</li>';
          return;
        }
        resEl.innerHTML = tips.slice(0, 12).map(function (t, i) {
          var sub = [t.district, t.address].filter(Boolean).join(" · ");
          return '<li data-i="' + i + '"><span class="r-name">' + esc(t.name) +
            '</span><span class="r-addr">' + esc(sub || t.name) + "</span></li>";
        }).join("");
        resEl._data = tips.slice(0, 12);
      }).catch(function () {
        if (id !== sSeq) return;
        resEl.innerHTML = '<li class="r-empty">搜索超时，请点一下重试</li>';
      });
    }
    function esc(s) {
      return String(s).replace(/[&<>"]/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
      });
    }

    qEl.addEventListener("input", function () {
      var v = qEl.value.trim();
      clearEl.classList.toggle("on", !!v);
      clearTimeout(sTimer);
      if (!v) { resEl.classList.remove("on"); resEl.innerHTML = ""; return; }
      sTimer = setTimeout(function () { search(v); }, 420);
    });
    clearEl.addEventListener("click", function () {
      qEl.value = ""; clearEl.classList.remove("on");
      resEl.classList.remove("on"); resEl.innerHTML = "";
      qEl.focus();
    });
    resEl.addEventListener("click", function (e) {
      var li = e.target.closest("li[data-i]");
      if (!li || !resEl._data) return;
      var t = resEl._data[+li.getAttribute("data-i")];
      if (!t) return;
      resEl.classList.remove("on");
      qEl.blur();
      // 结果已是 GCJ-02，直接飞过去；把 POI 名作为标题种子交给逆地理
      map.animateTo(+t.x, +t.y, Math.max(map.z, 17), function () { locate(t.name); });
    });

    /* ---- 缩放 / 定位 ---- */
    document.getElementById("pkZoomIn").addEventListener("click", function () { map.zoomAt(1); });
    document.getElementById("pkZoomOut").addEventListener("click", function () { map.zoomAt(-1); });
    document.getElementById("pkLocate").addEventListener("click", function () {
      map.animateTo(ME.lon, ME.lat, 17, function () { locate(); });
    });

    /* ---- 打开 / 关闭 ---- */
    function openPicker() {
      document.body.classList.add("pick-open");
      picker.setAttribute("aria-hidden", "false");
      map.setView(st.lon, st.lat, st.z);
      locate(st.seed);
    }
    function closePicker() {
      document.body.classList.remove("pick-open");
      picker.setAttribute("aria-hidden", "true");
      qEl.value = ""; clearEl.classList.remove("on");
      resEl.classList.remove("on"); resEl.innerHTML = "";
    }
    cardEl.addEventListener("click", function (e) {
      if (e.target.closest("#eyeBtn")) return;
      openPicker();
    });
    document.getElementById("pkBack").addEventListener("click", closePicker);

    /* ---- 保存 → 回写定位卡（卡片切换成实时地图） ---- */
    var mini = null;
    function applyCard(d) {
      mapWrap.classList.add("live");
      if (!mini) {
        mini = new TileMap(mapWrap, { lon: d.lon, lat: d.lat, zoom: 17, interactive: false });
      } else {
        mini.setView(d.lon, d.lat, 17);
      }
      if (badgeEl) { badgeEl.hidden = false; badgeEl.textContent = fmtDist(d.dist); }
      // 用户在「编辑资料」里手填的地图距离优先
      if (typeof window.__applyProfileDist === "function") window.__applyProfileDist();
      if (placeEl) {
        placeEl.hidden = false;
        placeEl.innerHTML = '<span>' + esc(d.name) + "</span>";
        placeEl.style.top = "62%";
      }
      if (pinEl) {
        pinEl.hidden = false;
        pinEl.style.left = "50%";
        pinEl.style.top = "50%";
        pinEl.style.transform = "translate(-50%, -92%)";
      }
    }

    document.getElementById("pkSave").addEventListener("click", function () {
      var data = { lon: st.lon, lat: st.lat, z: map.z, name: st.name, addr: st.addr, dist: st.dist };
      try { localStorage.setItem(STORE, JSON.stringify(data)); } catch (e) {}
      applyCard(data);
      cardEl.classList.add("map-on");
      closePicker();
    });

    /* ---- 恢复上次选择 ---- */
    (function restore() {
      var raw = null;
      try { raw = localStorage.getItem(STORE); } catch (e) {}
      if (!raw) return;
      var d;
      try { d = JSON.parse(raw); } catch (e) { return; }
      if (!d || !isFinite(d.lon)) return;
      st.lon = +d.lon; st.lat = +d.lat; st.z = +d.z || 17;
      st.name = d.name || "地图选点";
      st.seed = st.name;
      st.addr = d.addr || "";
      st.dist = +d.dist || 0;
      map.setView(st.lon, st.lat, st.z);
      applyCard(d);
    })();

    /* ---- 网络异常提示 ---- */
    window.addEventListener("offline", function () {
      if (noteEl) noteEl.hidden = false;
    });

    // 调试用：index.html#pick 直接打开选点页
    if (location.hash === "#pick") openPicker();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else boot();
})();
