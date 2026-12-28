// Round-44 screens: 心事回访 + 主动凑近 —— 首页跨 6 尺寸长跑含心事冒泡 + 凑近走位，errs=0
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');

function run(w, h, safeTop, safeBottom) {
  function makeCtx() {
    const noop = function () {};
    const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => {} };
    ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
    return new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
  }
  const store = {}; let frameCb = null; let errs = 0;
  const RealDate = Date;
  function GDate() {
    if (arguments.length === 0) return new RealDate(GDate.now());
    return new (Function.prototype.bind.apply(RealDate, [null].concat(Array.prototype.slice.call(arguments))))();
  }
  GDate.now = function () { return _fakeNow; };
  GDate.parse = RealDate.parse; GDate.UTC = RealDate.UTC; GDate.prototype = RealDate.prototype;
  var _fakeNow = new RealDate(2026, 11, 28, 10, 0, 0).getTime();
  GDate.setFakeNow = function (t) { _fakeNow = t; };
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    Date: GDate,
    Math, JSON, Object, Array, String, Number, Boolean, RegExp, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent, unescape, escape,
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: w, windowHeight: h, safeArea: { top: safeTop, bottom: safeBottom, left: 0, right: w } }),
      getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://m.png' }),
      showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
      setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: () => {}, vibrateShort: () => {}, createWebAudioContext: () => null
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(src, g, { filename: 'game.js' });
  function stepFrame(t) {
    while (frameCb) {
      const cur = g.Date.now();
      const need = (t === undefined ? cur + 16 : t) - cur;
      if (need <= 0) { const cb = frameCb; frameCb = null; cb(cur); return; }
      const stepMs = Math.min(250, need);
      const next = cur + stepMs;
      const cb = frameCb; frameCb = null;
      g.Date.setFakeNow(next);
      cb(next);
    }
  }
  const out = {};
  function measure(name, setup, frames) {
    g.ui.panel = ''; g.ui.incoming = null; g.ui.milestone = null;
    g.ui.lifted = false; g.ui.liftDrop = null; g.ui.hugGlow = 0; g.ui.petGlow = 0;
    g.ui.moodBubble = null; g.ui.lastBubbleBeat = -1; g.ui.comingOver = null;
    setup();
    var n = frames || 80;
    for (var i = 0; i < n; i++) { g.Date.setFakeNow(g.Date.now() + 1200); stepFrame(g.Date.now()); }
    out[name] = { errs: errs, comingOver: g.ui.comingOver ? 1 : 0, bubble: g.ui.moodBubble ? 1 : 0 };
  }
  g.state.coins = 300;
  g.state.owned = [{ cap: 'red', day: '2026-12-21' }, { cap: 'blue', day: '2026-12-22' }];
  g.state.active = 'red';
  var td = g.todayKey();
  g.state.energyNotes = [{ id: 'enA', msg: '烦心事', d: g.addDays(td, -4), day: g.addDays(td, -2), reply: '软软的了' }];
  // 首页长跑跨多 beat（22s/拍 → 推 90s+ 覆盖冒泡 + 凑近走位 WALK_HOLD 7.5s）
  measure('home', () => { g.ui.tab = 'home'; g.ui.slotOverride = 1; g.closeOtherPanels(); }, 120);
  // 夜时段（强制 si=6，comingOver 不触发）
  measure('home_night', () => { g.ui.tab = 'home'; g.ui.slotOverride = 6; g.closeOtherPanels(); }, 100);
  // 杂货铺
  measure('shop', () => { g.closeOtherPanels(); g.openShopPanel(); }, 30);
  // notes tab
  measure('notes', () => { g.ui.tab = 'notes'; g.closeOtherPanels(); }, 30);
  return out;
}
const screens = [[320,568,20,568],[375,667,20,667],[375,812,44,778],[414,736,44,736],[360,640,20,640],[320,568,0,568]];
let bad = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  for (const k of Object.keys(r)) {
    const v = r[k];
    if (v.errs) { bad++; console.log('FAIL ' + w + 'x' + h + ' ' + k + ' errs=' + v.errs); }
  }
}
if (bad) { console.log('ROUND44 SCREENS FAIL: ' + bad); process.exit(2); }
console.log('ROUND44 SCREENS OK ' + (screens.length) + ' sizes');
