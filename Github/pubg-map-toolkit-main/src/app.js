/* PUBG Tactical Map — app.js
   CRS: custom Simple with y-axis pointing down (lat=py increases downward),
   scale(z)=2^(z-5) so 1 lat/lng unit == 1 native pixel at z=5.
   Markers stored at [y, x] (lat=y top-down, lng=x). Tiles cut in Web-Mercator.
   Point types = built-ins (DATA.types) + custom types (persisted in store.__types).
   Per-map layer visibility is kept in memory per session (resets on refresh).
*/
(function () {
  "use strict";
  var DATA = window.MAP_DATA;
  if (!DATA) { console.error("data.js missing"); return; }

  var MAP_PX = 8192;            // source image side, in px == latlng units
  var NATIVE_ZOOM = 5;          // 32*256 = 8192
  var MAX_ZOOM = 7;
  var SAVE_URL = "api/points";  // relative so subpath hosting (Gitee Pages) also works

  // ---- point store ----
  // Preferred source is GET /api/points (same contract everywhere):
  //   - local: python server.py reads the points.js project file
  //   - hosted: a Cloudflare Pages Function reads a KV namespace
  // If that endpoint is unreachable (e.g. index.html opened as file://), we fall
  // back to the points.js <script> already loaded into window.MAP_POINTS (view-only).
  var store = loadStore();
  function loadStore() {
    var s = window.MAP_POINTS;
    return (s && typeof s === "object") ? s : {};
  }
  function getPoints(slug) { return store[slug] || (store[slug] = []); }
  // Replace store contents in place so every existing reference keeps working.
  function replaceStore(data) {
    Object.keys(store).forEach(function (k) { delete store[k]; });
    Object.assign(store, data);
  }
  function fetchStore() {
    return fetch(SAVE_URL, { method: "GET", cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (data) {
        if (!data || typeof data !== "object") throw new Error("bad payload");
        replaceStore(data);
        return store;
      });
  }
  function newId() {
    return "U" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  // ---- persist the whole store (points + custom types) into points.js ----
  var saveInFlight = false, savePending = false;
  function persist() {
    if (saveInFlight) { savePending = true; return; }
    saveInFlight = true;
    setSaveState("saving");
    fetch(SAVE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(store)
    }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      saveInFlight = false;
      if (savePending) { savePending = false; persist(); }
      else setSaveState("saved");
    }).catch(function (e) {
      saveInFlight = false; savePending = false;
      setSaveState("error");
      toast("保存失败：" + e.message + " · 本地需先运行 python server.py，部署版请确认 KV 已配置");
    });
  }
  function setSaveState(s) {
    var el = document.getElementById("saveState");
    if (!el) return;
    var map = {
      saving: ["保存中…", "save-saving"],
      saved: ["已保存到项目 ✓", "save-saved"],
      error: ["保存失败 ✗", "save-error"],
      idle: ["—", "save-idle"]
    };
    var m = map[s] || map.idle;
    el.textContent = m[0];
    el.className = m[1];
  }

  // ---- types: built-ins + custom (persisted in store.__types) ----
  function customTypes() { return store.__types || (store.__types = {}); }
  function getAllTypes() {
    var all = {};
    Object.keys(DATA.types).forEach(function (t) { all[t] = DATA.types[t]; });
    var ct = customTypes();
    Object.keys(ct).forEach(function (t) { all[t] = ct[t]; });
    return all;
  }
  function typeMeta(t) { return getAllTypes()[t] || { label: t, color: "#fff" }; }

  // ---- marker PNG icons (fall back to type color when an icon fails) ----
  var TYPE_ICONS = {
    secret_room: "密室预订.png",
    boat: "游轮.png",
    gas_station: "gas-station-fill.png",
    jump_tower: "跳伞.png",
    car_fixed: "方向盘.png",
    glider: "滑翔机.png",
    bear_cave: "熊掌.png",
    crowbar: "防撬警报.png",
    garage: "车库.png",
    revive_station: "信号电信设施.png",
    lab_camp: "营地.png",
    basement: "A-地下室.png"
  };
  var ICON_BASEMENT = "A-地下室.png";       // for the custom "地下室" type
  var ICON_DESTON_ROOM = "安全门icon.png";  // Deston secret rooms use a security-door icon
  var ICON_SIZE = 22;

  // which icon file a marker should use (per map + type), or null for color dot
  function iconFileFor(slug, type) {
    var meta = typeMeta(type);
    if (type === "secret_room") {
      return slug === "deston" ? ICON_DESTON_ROOM : TYPE_ICONS.secret_room;
    }
    if (TYPE_ICONS[type]) return TYPE_ICONS[type];
    if (meta && meta.label === "地下室") return ICON_BASEMENT;
    return null;
  }

  var iconState = {}; // file -> "loading" | "ok" | "error"
  function ensureIcon(file) {
    if (!file || iconState[file]) return;
    iconState[file] = "loading";
    var img = new Image();
    img.onload = function () { iconState[file] = "ok"; onIconReady(); };
    img.onerror = function () { iconState[file] = "error"; onIconReady(); };
    img.src = "Icon/" + file;
  }
  function iconGood(file) { return !!file && iconState[file] === "ok"; }
  function onIconReady() { if (currentMap) buildMarkers(currentMap); }
  function preloadIcons() {
    var seen = {};
    Object.keys(TYPE_ICONS).forEach(function (k) { seen[TYPE_ICONS[k]] = 1; });
    seen[ICON_BASEMENT] = 1;
    seen[ICON_DESTON_ROOM] = 1;
    Object.keys(seen).forEach(ensureIcon);
  }

  // ---- custom CRS (y down, scale 2^(z-5)) ----
  var CRS = L.extend({}, L.CRS.Simple, {
    transformation: new L.Transformation(1, 0, 1, 0),
    scale: function (z) { return Math.pow(2, z - NATIVE_ZOOM); },
    zoom: function (s) { return Math.log(s) / Math.LN2 + NATIVE_ZOOM; }
  });

  var mapEl = document.getElementById("map");
  var map = L.map("map", {
    crs: CRS,
    minZoom: 1,
    maxZoom: MAX_ZOOM,
    zoomControl: false,
    attributionControl: false,
    zoomSnap: 0.5,
    zoomDelta: 0.5,
    wheelDebounceTime: 12,
    inertia: true,
    preferCanvas: true,
    maxBounds: [[-600, -600], [MAP_PX + 600, MAP_PX + 600]],
    maxBoundsViscosity: 0.6,
    worldCopyJump: false
  });

  var BOUNDS = L.latLngBounds([0, 0], [MAP_PX, MAP_PX]);

  // one fresh tile layer per map: a reused layer keeps stale internal state
  // after setUrl(), which can delay tile requests until the next zoom.
  function makeTileLayer(slug) {
    return L.tileLayer("tiles/" + slug + "/{z}/{x}/{y}.webp", {
      tileSize: 512,
      minNativeZoom: 0,
      maxNativeZoom: NATIVE_ZOOM,
      minZoom: 1,
      noWrap: true,
      bounds: BOUNDS,
      keepBuffer: 4,
      updateWhenZooming: false,
      updateWhenIdle: true,
      fadeAnimation: false, // swap maps without a slow fade-in delay
      maxZoom: MAX_ZOOM
    });
  }
  var tileLayer = makeTileLayer(DATA.maps[0].slug).addTo(map);
  map.fitBounds(BOUNDS, { animate: false });
  setTimeout(function () {
    map.setMinZoom(Math.max(1, Math.floor(map.getZoom())));
  }, 60);

  // dedicated SVG renderer for point markers: SVG re-positions via CSS transform
  // during zoom, so dots track the map instantly instead of frame-by-frame redraw.
  var ptRenderer = L.svg({ padding: 0.5 });

  // Karakin underground tunnel networks (from pubgresource) — translucent filled
  // rings show the tunnel internal space and which entrances are interconnected.
  var MAP_TUNNELS = window.MAP_TUNNELS || {};
  var tunnelLayer = L.featureGroup().addTo(map);
  function drawTunnels(slug) {
    tunnelLayer.clearLayers();
    var data = MAP_TUNNELS[slug];
    if (!data || !data.polylines) return;
    data.polylines.forEach(function (ring) {
      var latlngs = ring.map(function (p) { return L.latLng(p[1], p[0]); });
      L.polygon(latlngs, {
        color: "#7fd8ff", weight: 1.2, opacity: 0.9,
        fillColor: "#7fd8ff", fillOpacity: 0.20,
        stroke: true, interactive: false
      }).addTo(tunnelLayer);
    });
  }

  var typeLayers = {};   // type -> L.LayerGroup (only VISIBLE ones on the map)
  var currentMap = null;
  var measureLayer = L.layerGroup().addTo(map);
  var measurePts = [];   // [{lat,lng}] up to 2

  // per-map type visibility: in-memory, so switching back and forth keeps it,
  // but a page refresh resets to the per-map default.
  var mapSel = {};       // slug -> { type: bool }

  // ---- dev mode state ----
  var devMode = false;
  var devType = "secret_room";

  // ---------- helpers ----------
  function nativeDist(a, b) {
    var dx = a.lng - b.lng, dy = a.lat - b.lat;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function metersFor(px, km) { return px / MAP_PX * km * 1000; }
  function fmt(n) { return Math.round(n) + " m"; }

  // per-map default visible types: only secret rooms everywhere,
  // Vikendi defaults to bear caves + secret rooms,
  // Karakin defaults to basements (underground tunnel entrances).
  function defaultVisible(slug) {
    if (slug === "vikendi") return ["bear_cave", "secret_room"];
    if (slug === "karakin") return ["basement"];
    return ["secret_room"];
  }
  function vis(slug, type) {
    var sel = mapSel[slug];
    if (sel && type in sel) return sel[type];
    return defaultVisible(slug).indexOf(type) !== -1;
  }
  function setVis(slug, type, v) {
    (mapSel[slug] || (mapSel[slug] = {}))[type] = v;
  }
  function presentTypes(slug) {
    var ts = [], pts = getPoints(slug);
    pts.forEach(function (o) { if (o.type && ts.indexOf(o.type) === -1) ts.push(o.type); });
    return ts;
  }

  // ---------- map list ----------
  var mapListEl = document.getElementById("mapList");
  DATA.maps.forEach(function (m) {
    var b = document.createElement("button");
    b.className = "map-btn";
    b.dataset.slug = m.slug;
    b.innerHTML = '<span class="nm">' + m.name + "</span><span class='ct'></span>";
    b.addEventListener("click", function () { selectMap(m.slug); });
    mapListEl.appendChild(b);
  });
  function updateMapCounts() {
    Array.prototype.forEach.call(mapListEl.children, function (b) {
      var n = (store[b.dataset.slug] || []).length;
      b.querySelector(".ct").textContent = n + " 点位";
    });
  }

  // ---------- layer toggles ----------
  var layerListEl = document.getElementById("layerList");
  function buildLayers(m) {
    layerListEl.innerHTML = "";
    var types = presentTypes(m.slug);
    if (!types.length) {
      layerListEl.innerHTML = '<div class="hint">该地图暂无点位 · 可在下方"开发者选项"中添加</div>';
      return;
    }
    types.forEach(function (t) {
      var meta = typeMeta(t);
      var cnt = getPoints(m.slug).filter(function (o) { return o.type === t; }).length;
      var on = vis(m.slug, t);
      var file = iconFileFor(m.slug, t);
      var lead = file
        ? '<img class="l-icon" src="Icon/' + file + '" alt="" />'
        : '<span class="dot" style="--c:' + meta.color + ";background:" + meta.color + '"></span>';
      var row = document.createElement("div");
      row.className = "layer-row";
      if (!on) row.classList.add("off");
      row.innerHTML =
        lead +
        '<span class="layer-name">' + meta.label + "</span>" +
        '<span class="layer-n">' + cnt + "</span>" +
        '<span class="chk"></span>';
      row.addEventListener("click", function () {
        var v = !vis(m.slug, t);
        setVis(m.slug, t, v);
        if (v && typeLayers[t]) typeLayers[t].addTo(map);
        else if (!v && typeLayers[t]) map.removeLayer(typeLayers[t]);
        row.classList.toggle("off", !v);
      });
      layerListEl.appendChild(row);
    });
  }

  // ---------- markers ----------
  function buildMarkers(m) {
    Object.keys(typeLayers).forEach(function (t) { map.removeLayer(typeLayers[t]); });
    typeLayers = {};
    var byType = {};
    getPoints(m.slug).forEach(function (o) { (byType[o.type] || (byType[o.type] = [])).push(o); });
    Object.keys(byType).forEach(function (t) {
      var meta = typeMeta(t);
      // use the point-type PNG icon when it has loaded, else the color dot
      var file = iconFileFor(m.slug, t);
      if (file) ensureIcon(file);
      var useIcon = iconGood(file);
      var g = L.layerGroup();
      byType[t].forEach(function (o) {
        var mk;
        if (useIcon) {
          mk = L.marker(L.latLng(o.y, o.x), {
            icon: L.icon({
              iconUrl: "Icon/" + file,
              iconSize: [ICON_SIZE, ICON_SIZE],
              iconAnchor: [ICON_SIZE / 2, ICON_SIZE / 2],
              popupAnchor: [0, -ICON_SIZE / 2],
              className: "pt-marker"
            }),
            bubblingMouseEvents: false,
            keyboard: false
          });
        } else {
          mk = L.circleMarker(L.latLng(o.y, o.x), {
            radius: 6,
            color: "#070a0f",
            weight: 1.4,
            fillColor: meta.color,
            fillOpacity: 0.95,
            renderer: ptRenderer,
            interactive: true,
            // prevent click from bubbling to the map
            bubblingMouseEvents: false
          });
          mk.on("mouseover", function () { mk.setStyle({ radius: 9, weight: 2 }); });
          mk.on("mouseout", function () { mk.setStyle({ radius: 6, weight: 1.4 }); });
        }
        if (devMode) {
          mk.on("click", function () { removePoint(m.slug, o.id); });
        } else {
          mk.bindPopup(
            "<b>" + meta.label + "</b><br/>坐标: " + o.x + ", " + o.y +
            "<br/><span style='color:#6c727b'>开启开发者模式后点击可删除</span>", {
            closeButton: true, maxWidth: 220
          });
        }
        g.addLayer(mk);
      });
      typeLayers[t] = g;
      if (vis(m.slug, t)) g.addTo(map);
    });
  }

  function refreshPoints() {
    if (!currentMap) return;
    buildMarkers(currentMap);
    buildLayers(currentMap);
    updateMapCounts();
    updateDevCount();
  }

  // ---------- per-map visibility actions ----------
  function applyVisibility() {
    if (!currentMap) return;
    buildMarkers(currentMap);
    buildLayers(currentMap);
  }
  document.getElementById("viewAll").addEventListener("click", function () {
    if (!currentMap) return;
    presentTypes(currentMap.slug).forEach(function (t) { setVis(currentMap.slug, t, true); });
    applyVisibility();
    toast("已显示全部点位");
  });
  document.getElementById("viewClear").addEventListener("click", function () {
    if (!currentMap) return;
    presentTypes(currentMap.slug).forEach(function (t) { setVis(currentMap.slug, t, false); });
    applyVisibility();
    toast("已隐藏全部标记");
  });
  document.getElementById("viewReset").addEventListener("click", function () {
    if (!currentMap) return;
    delete mapSel[currentMap.slug];
    applyVisibility();
    toast("已重置为默认显示");
  });

  // ---------- dev mode ----------
  var devToggle = document.getElementById("devToggle");
  var devBody = document.getElementById("devBody");
  var devCountEl = document.getElementById("devCount");
  var chipsEl = document.getElementById("typeChips");

  function selectType(t) {
    devType = t;
    Array.prototype.forEach.call(chipsEl.children, function (c) {
      c.classList.toggle("active", c.dataset.type === t);
    });
  }
  function renderChips() {
    chipsEl.innerHTML = "";
    var all = getAllTypes();
    Object.keys(all).forEach(function (t) {
      var meta = all[t];
      var isCustom = !!store.__types[t];
      var c = document.createElement("button");
      c.className = "type-chip";
      c.dataset.type = t;
      var del = isCustom ? '<span class="chip-del" title="删除该类型">✕</span>' : "";
      var file = TYPE_ICONS[t];
      var lead = file
        ? '<img class="chip-icon" src="Icon/' + file + '" alt="" />'
        : '<i style="background:' + meta.color + ";box-shadow:0 0 6px " + meta.color + '"></i>';
      c.innerHTML = lead + meta.label + del;
      c.addEventListener("click", function (e) {
        if (e.target.classList.contains("chip-del")) { deleteType(t); return; }
        selectType(t);
      });
      if (t === devType) c.classList.add("active");
      chipsEl.appendChild(c);
    });
  }
  selectType(devType);

  // add a custom point type
  document.getElementById("addTypeBtn").addEventListener("click", function () {
    var nm = document.getElementById("newTypeName").value.trim();
    var col = document.getElementById("newTypeColor").value || "#ffffff";
    if (!nm) { toast("请先输入点位类型名称"); return; }
    var id = "x" + Date.now().toString(36);
    customTypes()[id] = { label: nm, color: col };
    devType = id;
    document.getElementById("newTypeName").value = "";
    renderChips();
    refreshPoints();
    persist();
    toast("已新增类型「" + nm + "」");
  });

  // delete a custom type (and its markers on every map)
  function deleteType(t) {
    var label = store.__types[t] ? store.__types[t].label : t;
    var n = 0;
    DATA.maps.forEach(function (m) { n += getPoints(m.slug).filter(function (o) { return o.type === t; }).length; });
    if (!confirm('删除自定义类型「' + label + '」并移除它全部 ' + n + ' 个点位？')) return;
    delete store.__types[t];
    DATA.maps.forEach(function (m) {
      store[m.slug] = getPoints(m.slug).filter(function (o) { return o.type !== t; });
    });
    if (devType === t) devType = "secret_room";
    renderChips();
    refreshPoints();
    persist();
    toast("已删除类型「" + label + "」");
  }

  function updateDevCount() {
    devCountEl.textContent = currentMap ? getPoints(currentMap.slug).length : 0;
  }

  function setDevMode(on) {
    devMode = on;
    devToggle.classList.toggle("on", on);
    devToggle.setAttribute("aria-pressed", String(on));
    devBody.hidden = !on;
    mapEl.classList.toggle("dev-cursor", on);
    if (currentMap) buildMarkers(currentMap);
    toast(on ? "采集模式已开启 · 左键点击地图添加点位" : "采集模式已关闭");
  }
  devToggle.addEventListener("click", function () { setDevMode(!devMode); });

  // ---- developer password gate (only the SHA-256 hash is stored) ----
  var DEV_SALT = "pubg-map-dev::";
  var DEV_HASH = "083f7bc967da2afa8c2f09d31a0eb94c1c091c5c7756ac8ed773362ab3fd3942";
  var UNLOCK_KEY = "pubg_dev_unlocked";
  var devLockEl = document.getElementById("devLock");
  var devPanelEl = document.getElementById("devPanel");
  var devPwdEl = document.getElementById("devPwd");
  var pwdErrEl = document.getElementById("pwdErr");

  function isUnlocked() {
    try { return sessionStorage.getItem(UNLOCK_KEY) === "1"; } catch (e) { return false; }
  }
  function renderLockState() {
    var u = isUnlocked();
    devLockEl.hidden = u;
    devPanelEl.hidden = !u;
  }
  function setUnlocked(v) {
    try {
      if (v) sessionStorage.setItem(UNLOCK_KEY, "1");
      else sessionStorage.removeItem(UNLOCK_KEY);
    } catch (e) { }
    renderLockState();
  }
  function sha256Hex(str) {
    var bytes = new TextEncoder().encode(str);
    return crypto.subtle.digest("SHA-256", bytes).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ("0" + b.toString(16)).slice(-2);
      }).join("");
    });
  }
  function tryUnlock() {
    var pwd = devPwdEl.value;
    pwdErrEl.hidden = true;
    if (!pwd) {
      pwdErrEl.textContent = "请输入开发者密码";
      pwdErrEl.hidden = false;
      return;
    }
    if (!window.crypto || !window.crypto.subtle) {
      pwdErrEl.textContent = "当前环境不支持加密校验，请通过 http://127.0.0.1 打开本页面";
      pwdErrEl.hidden = false;
      return;
    }
    sha256Hex(DEV_SALT + pwd).then(function (h) {
      if (h === DEV_HASH) {
        devPwdEl.value = "";
        setUnlocked(true);
        renderChips();
        toast("开发者模式已解锁");
      } else {
        pwdErrEl.textContent = "密码错误，无权使用开发者功能";
        pwdErrEl.hidden = false;
        devPwdEl.select();
      }
    });
  }
  document.getElementById("devUnlock").addEventListener("click", tryUnlock);
  devPwdEl.addEventListener("keydown", function (e) { if (e.key === "Enter") tryUnlock(); });
  var pwdToggleEl = document.getElementById("devPwdToggle");
  var EYE_ON = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  pwdToggleEl.addEventListener("click", function () {
    var show = devPwdEl.type === "password";
    devPwdEl.type = show ? "text" : "password";
    pwdToggleEl.innerHTML = show ? EYE_OFF : EYE_ON;
    devPwdEl.focus();
  });
  document.getElementById("devLockBtn").addEventListener("click", function () {
    setDevMode(false);
    setUnlocked(false);
    toast("已锁定开发者功能");
  });
  renderLockState();
  setSaveState("idle");

  // ---------- click: dev adds point / normal marks a measure point ----------
  map.on("click", function (e) {
    if (devMode && currentMap && isUnlocked()) {
      var x = Math.round(e.latlng.lng), y = Math.round(e.latlng.lat);
      if (x < 0 || y < 0 || x > MAP_PX || y > MAP_PX) return;
      getPoints(currentMap.slug).push({ id: newId(), type: devType, x: x, y: y });
      refreshPoints();
      toast("已添加「" + typeMeta(devType).label + "」(" + x + ", " + y + ")");
      persist();
      return;
    }
    // normal mode: LEFT click marks a distance point (re-click near it to remove)
    onMeasureClick(e);
  });

  function removePoint(slug, id) {
    var pts = getPoints(slug);
    for (var i = 0; i < pts.length; i++) {
      if (pts[i].id === id) { pts.splice(i, 1); break; }
    }
    refreshPoints();
    toast("已删除该点位");
    persist();
  }

  document.getElementById("devUndo").addEventListener("click", function () {
    if (!currentMap) return;
    var pts = getPoints(currentMap.slug);
    if (!pts.length) { toast("当前地图没有可撤销的点位"); return; }
    var last = pts.pop();
    refreshPoints();
    toast("已撤销最近添加的「" + typeMeta(last.type).label + "」");
    persist();
  });

  document.getElementById("devClear").addEventListener("click", function () {
    if (!currentMap) return;
    var n = getPoints(currentMap.slug).length;
    if (!n) { toast("当前地图没有点位"); return; }
    if (!confirm("确定清空「" + currentMap.name + "」的全部 " + n + " 个点位？此操作不可恢复。")) return;
    store[currentMap.slug] = [];
    refreshPoints();
    toast("已清空「" + currentMap.name + "」的点位");
    persist();
  });

  // ---------- select map (fresh layer -> tiles appear immediately) ----------
  function selectMap(slug) {
    var m = DATA.maps.find(function (x) { return x.slug === slug; });
    if (!m || m === currentMap) return;
    currentMap = m;
    if (tileLayer) map.removeLayer(tileLayer);
    // reset to a known size and the full-map view BEFORE attaching the fresh
    // layer. Adding it at a stale zoom (> maxNativeZoom) can leave the new map
    // blank until the first zoom, so present the final view first.
    map.invalidateSize({ animate: false });
    map.fitBounds(BOUNDS, { animate: false });
    tileLayer = makeTileLayer(slug).addTo(map);
    tileLayer.redraw();
    drawTunnels(slug);
    buildMarkers(m);
    buildLayers(m);
    updateDevCount();
    measurePts = [];
    drawMeasure();
    Array.prototype.forEach.call(mapListEl.children, function (b) {
      b.classList.toggle("active", b.dataset.slug === slug);
    });
    document.getElementById("curMap").textContent = m.name;
    toast("已切换：" + m.name);
  }

  // ---------- zoom controls ----------
  document.getElementById("zoomIn").addEventListener("click", function () { map.zoomIn(); });
  document.getElementById("zoomOut").addEventListener("click", function () { map.zoomOut(); });
  document.getElementById("zoomReset").addEventListener("click", function () {
    map.flyToBounds(BOUNDS, { duration: 0.4 });
  });

  // ---------- coordinate + zoom readout ----------
  var coordEl = document.getElementById("coord");
  var zlvlEl = document.getElementById("zlvl");
  map.on("mousemove", function (e) {
    var x = Math.round(e.latlng.lng), y = Math.round(e.latlng.lat);
    coordEl.textContent = x + ", " + y;
  });
  map.on("zoomend", updZoom);
  function updZoom() { zlvlEl.textContent = map.getZoom().toFixed(1); }
  updZoom();

  // ---------- distance measurement: LEFT to mark, RIGHT to clear ----------
  function onMeasureClick(e) {
    var p = L.latLng(Math.round(e.latlng.lat), Math.round(e.latlng.lng));
    var TH = 14; // native px
    for (var i = 0; i < measurePts.length; i++) {
      if (nativeDist(measurePts[i], p) <= TH) {
        measurePts.splice(i, 1);
        drawMeasure();
        toast("已取消测距点");
        return;
      }
    }
    if (measurePts.length >= 2) { measurePts = []; }
    measurePts.push(p);
    drawMeasure();
    if (measurePts.length === 2) {
      var d = nativeDist(measurePts[0], measurePts[1]);
      toast("直线距离 " + fmt(metersFor(d, currentMap ? currentMap.kmSize : 8)));
    }
  }
  map.on("contextmenu", function (e) {
    e.originalEvent.preventDefault();
    if (!measurePts.length) return;
    measurePts = [];
    drawMeasure();
    toast("已清除测距");
  });
  // disable browser menu on the whole stage
  document.getElementById("stage").addEventListener("contextmenu", function (e) { e.preventDefault(); });

  function drawMeasure() {
    measureLayer.clearLayers();
    var A = measurePts[0], B = measurePts[1];
    if (A) measureLayer.addLayer(L.marker(A, {
      icon: L.divIcon({ className: "measure-pt", iconSize: [14, 14] }), interactive: false
    }));
    if (B) {
      measureLayer.addLayer(L.marker(B, {
        icon: L.divIcon({ className: "measure-pt b", iconSize: [14, 14] }), interactive: false
      }));
      measureLayer.addLayer(L.polyline([A, B], {
        color: "#fff", weight: 2, dashArray: "6 5", opacity: 0.9, interactive: false
      }));
      var d = nativeDist(A, B);
      var mid = L.latLng((A.lat + B.lat) / 2, (A.lng + B.lng) / 2);
      var km = currentMap ? currentMap.kmSize : 8;
      var label = L.marker(mid, {
        icon: L.divIcon({ className: "marker-label", html: fmt(metersFor(d, km)) }),
        interactive: false
      });
      measureLayer.addLayer(label);
    }
    var panel = document.getElementById("measurePanel");
    document.getElementById("mA").textContent = A ? Math.round(A.lng) + ", " + Math.round(A.lat) : "—";
    document.getElementById("mB").textContent = B ? Math.round(B.lng) + ", " + Math.round(B.lat) : "—";
    if (A && B) {
      var dd = nativeDist(A, B);
      document.getElementById("mDist").textContent = fmt(metersFor(dd, currentMap ? currentMap.kmSize : 8)) +
        " · " + Math.round(dd) + "px";
      panel.classList.remove("empty");
    } else {
      document.getElementById("mDist").textContent = "—";
      panel.classList.add("empty");
    }
  }
  document.getElementById("clearMeasure").addEventListener("click", function () {
    measurePts = []; drawMeasure();
  });

  // ---------- toast ----------
  var toastEl = document.getElementById("toast");
  var toastT = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove("show"); }, 1900);
  }

  // ---------- info modal ----------
  var modal = document.getElementById("modal");
  document.getElementById("infoBtn").addEventListener("click", function () { modal.hidden = false; });
  function closeModal() { modal.hidden = true; }
  document.getElementById("modalX").addEventListener("click", closeModal);
  modal.addEventListener("click", function (e) { if (e.target === modal) closeModal(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeModal(); });

  // ---------- sidebar ----------
  var sb = document.getElementById("sidebar");
  document.getElementById("navToggle").addEventListener("click", function () {
    sb.classList.toggle("open");
    document.body.classList.toggle("side-open", sb.classList.contains("open"));
    setTimeout(function () { map.invalidateSize(); }, 360);
  });
  if (window.innerWidth > 900) {
    sb.classList.add("open");
    document.body.classList.add("side-open");
    setTimeout(function () { map.invalidateSize(); }, 360);
  }

  // ---------- keyboard zoom ----------
  document.addEventListener("keydown", function (e) {
    if (e.target.tagName === "INPUT") return;
    if (e.key === "+" || e.key === "=") map.zoomIn();
    else if (e.key === "-" || e.key === "_") map.zoomOut();
    else if (e.key === "0") map.flyToBounds(BOUNDS, { duration: 0.4 });
  });

  // ---------- boot (pull authoritative store, then draw) ----------
  fetchStore()
    .catch(function () { /* fall back to window.MAP_POINTS (points.js <script>, view-only) */ })
    .then(function () {
      updateMapCounts();
      renderChips();
      preloadIcons();
      selectMap(DATA.maps[0].slug);
    });
})();