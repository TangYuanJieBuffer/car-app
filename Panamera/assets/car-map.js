/*!
 * 718 车辆位置 · 真实高德地图
 * ---------------------------------------------------------------
 * 底图/标注：高德 JS API 2.0（webapi.amap.com/maps?v=2.0）
 * 搜索/逆地理编码/定位：高德 Web 服务 REST（restapi.amap.com/v3，支持跨域）
 * 坐标体系：GCJ-02（高德原生）
 *
 * 下方 AMAP_KEY 为当前使用的高德 Key；如需换成自己的 Key，
 * 只需修改 AMAP_KEY 即可（JS API 与 Web 服务共用同一个 Key）。
 * ---------------------------------------------------------------
 * 功能：
 *   1) 车辆页「车辆位置」卡片：实时高德地图 + 车辆位置标记 + 已保存地址
 *   2) 点击卡片弹出地址选择框：搜索地点 / 拖动地图选点 / 点击地图选点
 *   3) 保存后写入 localStorage（car718.location.v1），卡片立即显示所选地址
 */
(function () {
  'use strict';

  var AMAP_KEY = 'a29d3d2830d7b990c56f5c17194a3ba7';
  var STORE = 'car718.location.v1';
  var DEFAULT_LOC = {
    name: '天安门',
    addr: '北京市东城区东华门街道天安门',
    lon: 116.397428,
    lat: 39.90923
  };

  var carMapEl = document.getElementById('carMap');
  if (!carMapEl) return;

  /* ---------------- 图标 ---------------- */
  var IC = {
    pin: '<svg viewBox="0 0 24 28" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 1.6c-5 0-9 3.9-9 8.8 0 6.3 7.6 14.4 8.4 15.3.3.3.9.3 1.2 0 .8-.9 8.4-9 8.4-15.3 0-4.9-4-8.8-9-8.8z" fill="#141416"/><circle cx="12" cy="10.3" r="3.3" fill="#fff"/></svg>',
    car: '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M5.2 11.2l1.3-3.5c.3-.9 1.1-1.5 2.1-1.5h6.8c1 0 1.8.6 2.1 1.5l1.3 3.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><rect x="3.2" y="10.6" width="17.6" height="6.6" rx="2.2" stroke="currentColor" stroke-width="1.7"/><circle cx="7.2" cy="17.2" r="1.7" fill="currentColor"/><circle cx="16.8" cy="17.2" r="1.7" fill="currentColor"/><path d="M6.8 13.9h10.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity=".55"/></svg>',
    charge: '<svg viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="4.2" y="5.2" width="13.6" height="17.6" rx="3" stroke="#18181a" stroke-width="1.9"/><path d="M9.3 3.2h3.4" stroke="#18181a" stroke-width="1.9" stroke-linecap="round"/><path d="M12.6 8.6l-3.4 5.6h3l-1.4 5 4.2-6.2h-3.1l.7-4.4z" fill="#18181a"/><path d="M17.8 9.4h3.6a2 2 0 0 1 2 2v7.2a3 3 0 0 1-3 3h-.9" stroke="#18181a" stroke-width="1.9" stroke-linecap="round"/><path d="M23.4 13.2v5.2" stroke="#18181a" stroke-width="1.9" stroke-linecap="round"/></svg>',
    search: '<svg viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12.6" cy="12.6" r="6.6" stroke="#18181a" stroke-width="2.1"/><path d="M17.6 17.6l5.4 5.4" stroke="#18181a" stroke-width="2.1" stroke-linecap="round"/></svg>',
    searchSm: '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="11" cy="11" r="6" stroke="#8e8e93" stroke-width="2"/><path d="M15.5 15.5L20 20" stroke="#8e8e93" stroke-width="2" stroke-linecap="round"/></svg>',
    locate: '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="4" fill="#141416"/><circle cx="12" cy="12" r="7.2" stroke="#141416" stroke-width="1.8"/><path d="M12 2.2v2.6M12 19.2v2.6M2.2 12h2.6M19.2 12h2.6" stroke="#141416" stroke-width="1.8" stroke-linecap="round"/></svg>',
    bigPin: '<svg viewBox="0 0 44 54" fill="none" xmlns="http://www.w3.org/2000/svg"><ellipse cx="22" cy="50.6" rx="9" ry="2.6" fill="rgba(0,0,0,.22)"/><path d="M22 2.4c-9.5 0-17.2 7.5-17.2 16.8 0 12.1 14.6 26.2 16.1 27.7.6.6 1.6.6 2.2 0 1.5-1.5 16.1-15.6 16.1-27.7C39.2 9.9 31.5 2.4 22 2.4z" fill="#141416" stroke="#fff" stroke-width="2.4"/><circle cx="22" cy="19.2" r="10.4" fill="#fff"/><g transform="translate(15.2,12.6) scale(.566)" color="#141416">' + '<path d="M5.2 11.2l1.3-3.5c.3-.9 1.1-1.5 2.1-1.5h6.8c1 0 1.8.6 2.1 1.5l1.3 3.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><rect x="3.2" y="10.6" width="17.6" height="6.6" rx="2.2" stroke="currentColor" stroke-width="1.9"/><circle cx="7.2" cy="17.2" r="1.7" fill="currentColor"/><circle cx="16.8" cy="17.2" r="1.7" fill="currentColor"/>' + '</g></svg>'
  };

  /* ---------------- 本地存储 ---------------- */
  function validLoc(o) {
    return o && typeof o.lon === 'number' && typeof o.lat === 'number' &&
      isFinite(o.lon) && isFinite(o.lat) && Math.abs(o.lat) <= 90 && Math.abs(o.lon) <= 180;
  }
  function loadLoc() {
    try {
      var s = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (validLoc(s) && s.addr) {
        return { name: s.name || '车辆位置', addr: s.addr, lon: s.lon, lat: s.lat };
      }
    } catch (e) {}
    return { name: DEFAULT_LOC.name, addr: DEFAULT_LOC.addr, lon: DEFAULT_LOC.lon, lat: DEFAULT_LOC.lat };
  }
  function saveLoc(loc) {
    try {
      localStorage.setItem(STORE, JSON.stringify({ name: loc.name, addr: loc.addr, lon: loc.lon, lat: loc.lat }));
    } catch (e) {}
  }

  /* ---------------- 高德 JS API 加载 ---------------- */
  var amapPromise = null;
  function loadAMap() {
    if (window.AMap && window.AMap.Map) return Promise.resolve(window.AMap);
    if (amapPromise) return amapPromise;
    amapPromise = new Promise(function (resolve, reject) {
      var sc = document.createElement('script');
      sc.src = 'https://webapi.amap.com/maps?v=2.0&key=' + encodeURIComponent(AMAP_KEY);
      sc.async = true;
      var done = false;
      var timer = setTimeout(function () {
        if (done) return; done = true; reject(new Error('amap timeout'));
      }, 12000);
      sc.onload = function () {
        if (done) return;
        if (window.AMap && window.AMap.Map) { done = true; clearTimeout(timer); resolve(window.AMap); }
        else { done = true; clearTimeout(timer); reject(new Error('amap invalid')); }
      };
      sc.onerror = function () {
        if (done) return; done = true; clearTimeout(timer); reject(new Error('amap network'));
      };
      document.head.appendChild(sc);
    });
    return amapPromise;
  }

  /* ---------------- 高德 Web 服务（REST，跨域） ---------------- */
  function restGet(url, timeout) {
    var ctl = ('AbortController' in window) ? new AbortController() : null;
    var opt = { cache: 'no-store' };
    if (ctl) opt.signal = ctl.signal;
    var timer = setTimeout(function () { if (ctl) { try { ctl.abort(); } catch (e) {} } }, timeout || 8000);
    return fetch(url, opt).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }, function (e) {
      clearTimeout(timer);
      throw e;
    });
  }
  function pick(v) {
    // 高德返回里空字段常是 []，统一成字符串
    return (typeof v === 'string') ? v : '';
  }
  // 逆地理编码：坐标 → 名称 + 地址
  function regeo(lon, lat, cb) {
    var url = 'https://restapi.amap.com/v3/geocode/regeo?key=' + encodeURIComponent(AMAP_KEY) +
      '&location=' + lon.toFixed(6) + ',' + lat.toFixed(6) + '&extensions=base&batch=false';
    restGet(url, 7000).then(function (d) {
      var rc = d && d.regeocode;
      if (!d || String(d.status) !== '1' || !rc) { cb(null); return; }
      var comp = rc.addressComponent || {};
      var addr = pick(rc.formatted_address) || pick(rc.formattedAddress);
      var name = '';
      var building = comp.building && pick(comp.building.name);
      var street = comp.streetNumber || {};
      var st = pick(street.street);
      if (building) name = building;
      else if (st) name = st + pick(street.number);
      else if (comp.businessAreas && comp.businessAreas[0] && pick(comp.businessAreas[0].name)) name = comp.businessAreas[0].name;
      else if (pick(comp.township)) name = comp.township;
      else if (pick(comp.district)) name = comp.district;
      else name = '地图选点';
      if (!addr) {
        addr = [pick(comp.province), pick(comp.city), pick(comp.district), pick(comp.township), st].filter(Boolean).join('');
      }
      cb({ name: name, addr: addr || ('经纬度 ' + lon.toFixed(5) + ', ' + lat.toFixed(5)) });
    }).catch(function () { cb(null); });
  }
  // 输入提示搜索
  function inputTips(q, cb) {
    var url = 'https://restapi.amap.com/v3/assistant/inputtips?key=' + encodeURIComponent(AMAP_KEY) +
      '&keywords=' + encodeURIComponent(q) + '&datatype=all&city=';
    restGet(url, 8000).then(function (d) {
      if (!d || String(d.status) !== '1' || !d.tips) { cb([]); return; }
      var seen = {}, out = [];
      d.tips.forEach(function (t) {
        if (!t || !pick(t.name)) return;
        var loc = pick(t.location);
        var k = pick(t.name) + '@' + loc;
        if (seen[k]) return; seen[k] = 1;
        out.push({
          name: pick(t.name),
          district: pick(t.district),
          address: pick(t.address),
          adcode: pick(t.adcode),
          location: loc
        });
      });
      // 去掉那种既没有地址也没有坐标的泛词（已有同名可定位结果时更没必要留）
      var hasLocated = {};
      out.forEach(function (t) { if (parseLngLat(t.location)) hasLocated[t.name] = 1; });
      out = out.filter(function (t) {
        if (parseLngLat(t.location)) return true;
        if (hasLocated[t.name]) return false;
        return !!(t.address || t.district);
      });
      cb(out.slice(0, 20));
    }).catch(function () { cb(null); });
  }
  // 无坐标的提示词（如泛关键词）→ 用文本搜索取第一个 POI 坐标
  function placeFirst(name, adcode, cb) {
    var url = 'https://restapi.amap.com/v3/place/text?key=' + encodeURIComponent(AMAP_KEY) +
      '&keywords=' + encodeURIComponent(name) + '&offset=1&page=1&extensions=base';
    restGet(url, 8000).then(function (d) {
      var p = d && d.pois && d.pois[0];
      var loc = p && pick(p.location);
      cb(loc || '');
    }).catch(function () { cb(''); });
  }
  function parseLngLat(s) {
    if (!s || s.indexOf(',') < 0) return null;
    var a = s.split(',');
    var lon = parseFloat(a[0]), lat = parseFloat(a[1]);
    if (!isFinite(lon) || !isFinite(lat)) return null;
    return [lon, lat];
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* ================= 车辆页卡片地图 ================= */
  var curLoc = loadLoc();
  var cardMap = null, cardMarker = null;

  function renderCardText(loc) {
    var t = document.querySelector('[data-loc-title]');
    if (t) t.setAttribute('title', loc.name || '');
    var a = document.querySelector('[data-loc-addr]');
    if (a) a.textContent = loc.addr || loc.name || '';
  }
  function markFallback() {
    var shot = carMapEl.parentNode;
    if (shot) shot.classList.add('map-fallback');
  }
  function initCardMap() {
    loadAMap().then(function (AMap) {
      if (cardMap) return;
      cardMap = new AMap.Map('carMap', {
        zoom: 15,
        center: [curLoc.lon, curLoc.lat],
        resizeEnable: true,
        dragEnable: false,
        zoomEnable: false,
        doubleClickZoom: false,
        scrollWheel: false,
        touchZoom: false,
        keyboardEnable: false
      });
      cardMarker = new AMap.Marker({
        position: [curLoc.lon, curLoc.lat],
        anchor: 'center',
        zIndex: 120,
        content: '<div class="carpin"><img src="assets/car_marker_panamera.png?v=202612182100" alt=""></div>',
        map: cardMap
      });
      applyCardView(curLoc);
    }).catch(function () {
      markFallback();
    });
  }
  // 车辆页卡片：车图作为定位标记放在保存的位置，地图围绕该点居中
  function applyCardView(loc) {
    if (!cardMap) return;
    cardMap.setZoomAndCenter(15, [loc.lon, loc.lat]);
  }
  function updateCard(loc) {
    curLoc = loc;
    renderCardText(loc);
    if (cardMarker) cardMarker.setPosition([loc.lon, loc.lat]);
    if (cardMap) applyCardView(loc);
  }

  /* ================= 地址选择弹窗 ================= */
  var pk = {
    built: false, open: false, map: null, sel: null, busy: false,
    seq: 0, lastCenter: '', seed: '', settleTimer: 0, searchTimer: 0, searchSeq: 0,
    results: [], resultsShown: false, amapFailed: false
  };
  var el = {};

  function buildPicker() {
    if (pk.built) return;
    pk.built = true;
    var mask = document.createElement('div');
    mask.className = 'loc-mask';
    mask.id = 'locMask';
    mask.innerHTML =
      '<div class="loc-sheet" role="dialog" aria-modal="true" aria-label="选择车辆位置">' +
        '<div class="loc-head"><span>选择车辆位置</span><button class="loc-close" type="button" aria-label="关闭">×</button></div>' +
        '<div class="loc-search">' + IC.searchSm +
          '<input id="locQ" type="search" autocomplete="off" enterkeyhint="search" placeholder="搜索地点或地址">' +
          '<button class="loc-clear" id="locClear" type="button" aria-label="清空">×</button>' +
        '</div>' +
        '<div class="loc-res" id="locRes"></div>' +
        '<div class="loc-mapwrap">' +
          '<div class="loc-map" id="locMap"></div>' +
          '<div class="loc-pin" id="locPin">' + IC.bigPin + '</div>' +
          '<button class="loc-me" id="locMe" type="button" aria-label="定位到当前位置">' + IC.locate + '</button>' +
        '</div>' +
        '<div class="loc-foot">' +
          '<div class="loc-cur"><div class="loc-name" id="locName">地图加载中…</div><div class="loc-addr" id="locAddr"></div></div>' +
          '<button class="loc-save" id="locSave" type="button" disabled>保存</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(mask);
    el.mask = mask;
    el.close = mask.querySelector('.loc-close');
    el.q = mask.querySelector('#locQ');
    el.clear = mask.querySelector('#locClear');
    el.res = mask.querySelector('#locRes');
    el.mapWrap = mask.querySelector('.loc-mapwrap');
    el.pin = mask.querySelector('#locPin');
    el.me = mask.querySelector('#locMe');
    el.name = mask.querySelector('#locName');
    el.addr = mask.querySelector('#locAddr');
    el.save = mask.querySelector('#locSave');

    el.close.addEventListener('click', closePicker);
    mask.addEventListener('click', function (e) { if (e.target === mask) closePicker(); });

    // 搜索输入
    el.q.addEventListener('input', function () {
      var v = el.q.value.trim();
      el.clear.classList.toggle('on', !!v);
      clearTimeout(pk.searchTimer);
      if (!v) { hideResults(); return; }
      pk.searchTimer = setTimeout(function () { doSearch(v); }, 320);
    });
    el.q.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); el.q.blur(); clearTimeout(pk.searchTimer); if (el.q.value.trim()) doSearch(el.q.value.trim()); }
    });
    el.clear.addEventListener('click', function () {
      el.q.value = ''; el.clear.classList.remove('on'); hideResults(); el.q.focus();
    });
    el.res.addEventListener('click', function (e) {
      var it = e.target.closest('.loc-item[data-i]');
      if (!it) return;
      var t = pk.results[+it.getAttribute('data-i')];
      if (!t) return;
      chooseTip(t);
    });
    el.me.addEventListener('click', locateMe);
    el.save.addEventListener('click', doSave);
  }

  function setFoot(name, addr, ready) {
    el.name.textContent = name || '地图选点';
    el.addr.textContent = addr || '';
    el.save.disabled = !ready;
    pk.busy = !ready;
  }
  function showFootLoading() {
    el.name.textContent = '正在获取地址…';
    el.addr.textContent = '';
    el.save.disabled = true;
  }

  function openPicker() {
    buildPicker();
    var loc = loadLoc();
    pk.sel = { name: loc.name, addr: loc.addr, lon: loc.lon, lat: loc.lat, ready: true };
    pk.seed = ''; pk.lastCenter = ''; pk.busy = false;
    el.q.value = ''; el.clear.classList.remove('on'); hideResults();
    setFoot(loc.name, loc.addr, true);
    el.mask.classList.add('open');
    pk.open = true;

    if (pk.amapFailed) {
      el.name.textContent = '地图加载失败，请检查网络后重试';
      el.save.disabled = true;
      return;
    }
    if (pk.map) {
      try { pk.map.resize(); pk.map.setZoomAndCenter(15, [loc.lon, loc.lat]); } catch (e) {}
      var c = pk.map.getCenter();
      pk.lastCenter = c.getLng().toFixed(6) + ',' + c.getLat().toFixed(6);
      setTimeout(function () {
        if (!pk.open || !pk.map) return;
        refreshPickerMap();
      }, 360);
      return;
    }
    showFootLoading();
    // 等弹窗上滑动画结束、容器完全可见后再建图，避免首帧尺寸/可见性异常导致瓦片空白
    setTimeout(function () {
      if (!pk.open || pk.map) return;
      loadAMap().then(function (AMap) {
        if (!pk.open || pk.map) return;
        pk.map = new AMap.Map('locMap', {
          zoom: 15,
          center: [loc.lon, loc.lat],
          resizeEnable: true,
          animateEnable: true
        });
        try { pk.map.resize(); } catch (e) {}
        var c0 = pk.map.getCenter();
        pk.lastCenter = c0.getLng().toFixed(6) + ',' + c0.getLat().toFixed(6);
        pk.map.on('mapmove', onSettle);
        pk.map.on('moveend', onSettle);
        pk.map.on('zoomend', onSettle);
        pk.map.on('click', function (e) {
          var ll = e && e.lnglat;
          if (!ll) return;
          pk.seed = '';
          hideResults();
          try { pk.map.setCenter(ll); } catch (err) {}
          pickCenter(ll.getLng(), ll.getLat());
        });
        // 初始展示已保存的地址
        setFoot(loc.name, loc.addr, true);
      }).catch(function () {
        pk.amapFailed = true;
        el.name.textContent = '地图加载失败，请检查网络后重试';
        el.addr.textContent = '';
        el.save.disabled = true;
      });
    }, 330);
  }

  // 弹窗可见后刷新地图尺寸与视野（隐藏/过渡期间创建的实例需要重绘一次）
  function refreshPickerMap() {
    if (!pk.map || !pk.sel) return;
    try {
      pk.map.resize();
      pk.lastCenter = '';
      pk.map.setZoomAndCenter(15, [pk.sel.lon, pk.sel.lat]);
      var c = pk.map.getCenter();
      if (c) pk.lastCenter = c.getLng().toFixed(6) + ',' + c.getLat().toFixed(6);
    } catch (e) {}
  }

  function closePicker() {
    if (!pk.open) return;
    pk.open = false;
    clearTimeout(pk.settleTimer);
    clearTimeout(pk.searchTimer);
    pk.searchSeq++;
    el.mask.classList.remove('open');
    hideResults();
    el.q.blur();
  }

  /* ---- 地图移动/点击 → 中心点逆地理编码 ---- */
  function onSettle() {
    clearTimeout(pk.settleTimer);
    pk.settleTimer = setTimeout(function () {
      if (!pk.open || !pk.map) return;
      var c = pk.map.getCenter();
      if (!c) return;
      pickCenter(c.getLng(), c.getLat());
    }, 280);
  }
  function pickCenter(lon, lat) {
    if (!pk.map) return;
    var ck = lon.toFixed(6) + ',' + lat.toFixed(6);
    if (ck === pk.lastCenter && pk.sel && pk.sel.ready) return;
    pk.lastCenter = ck;
    var id = ++pk.seq;
    var seed = pk.seed;
    showFootLoading();
    regeo(lon, lat, function (r) {
      if (id !== pk.seq) return;
      var nm = seed || (r && r.name) || '地图选点';
      var ad = (r && r.addr) || ('经纬度 ' + lon.toFixed(5) + ', ' + lat.toFixed(5));
      pk.seed = '';
      pk.sel = { name: nm, addr: ad, lon: lon, lat: lat, ready: true };
      setFoot(nm, ad, true);
    });
  }

  /* ---- 搜索 ---- */
  function doSearch(q) {
    var id = ++pk.searchSeq;
    showRes('<div class="loc-empty">搜索中…</div>');
    inputTips(q, function (list) {
      if (id !== pk.searchSeq) return;
      if (!list) { showRes('<div class="loc-empty">搜索失败，请检查网络后重试</div>'); return; }
      if (!list.length) { showRes('<div class="loc-empty">没有找到相关地点</div>'); return; }
      pk.results = list;
      showRes(list.map(function (t, i) {
        var sub = [t.district, t.address].filter(Boolean).join(' · ');
        if (!sub) sub = parseLngLat(t.location) ? '地图位置' : '点击搜索该地点';
        return '<div class="loc-item" data-i="' + i + '"><div class="li-name">' + esc(t.name) +
          '</div><div class="li-sub">' + esc(sub) + '</div></div>';
      }).join(''));
    });
  }
  function showRes(html) {
    el.res.innerHTML = html;
    el.res.classList.add('on');
    el.res.scrollTop = 0;
    pk.resultsShown = true;
  }
  function hideResults() {
    el.res.classList.remove('on');
    pk.resultsShown = false;
  }
  function flyTo(lon, lat, seedName) {
    if (!pk.map) return;
    pk.seed = seedName || '';
    pk.lastCenter = '';
    hideResults();
    el.q.blur();
    try { pk.map.setZoomAndCenter(17, [lon, lat]); } catch (e) {}
    pickCenter(lon, lat);
    // setZoomAndCenter 触发的 mapmove 防抖回调会命中 lastCenter 去重，不会重复请求
  }
  function chooseTip(t) {
    var ll = parseLngLat(t.location);
    if (ll) { flyTo(ll[0], ll[1], t.name); return; }
    // 无坐标的泛词：文本搜索取第一个结果
    var id = ++pk.searchSeq;
    showRes('<div class="loc-empty">正在定位「' + esc(t.name) + '」…</div>');
    placeFirst(t.name, t.adcode, function (loc) {
      if (id !== pk.searchSeq) return;
      var p = parseLngLat(loc);
      if (!p) { showRes('<div class="loc-empty">未能找到该地点的坐标，换个关键词试试</div>'); return; }
      flyTo(p[0], p[1], t.name);
    });
  }

  /* ---- 定位到当前城市 ---- */
  function locateMe() {
    if (!pk.map) return;
    el.me.classList.add('busy');
    restGet('https://restapi.amap.com/v3/ip?key=' + encodeURIComponent(AMAP_KEY), 6000).then(function (d) {
      el.me.classList.remove('busy');
      var rect = d && pick(d.rectangle);
      if (!rect || rect.indexOf(';') < 0) return;
      var a = parseLngLat(rect.split(';')[0]), b = parseLngLat(rect.split(';')[1]);
      if (!a || !b) return;
      var lon = (a[0] + b[0]) / 2, lat = (a[1] + b[1]) / 2;
      pk.seed = '';
      pk.lastCenter = '';
      hideResults();
      try { pk.map.setZoomAndCenter(13, [lon, lat]); } catch (e) {}
      pickCenter(lon, lat);
    }).catch(function () { el.me.classList.remove('busy'); });
  }

  /* ---- 保存 ---- */
  function doSave() {
    if (!pk.sel || !pk.sel.ready || pk.busy) return;
    var loc = { name: pk.sel.name, addr: pk.sel.addr, lon: pk.sel.lon, lat: pk.sel.lat };
    saveLoc(loc);
    updateCard(loc);
    closePicker();
  }

  /* ---------------- 启动 ---------------- */
  renderCardText(curLoc);
  initCardMap();
  window.CAR718_MAP = { open: openPicker, close: closePicker, store: STORE };

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-open-loc]');
    if (!t) return;
    e.preventDefault();
    e.stopPropagation();
    openPicker();
  });
  window.addEventListener('storage', function (e) {
    if (e.key !== STORE) return;
    var loc = loadLoc();
    updateCard(loc);
  });
})();
