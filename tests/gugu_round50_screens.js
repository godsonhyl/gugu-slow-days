// Round-50 screens: 杂货铺滚动 + 已拥有件「用着的痕迹」行 + 首页 tap 物件若干次 across 6 sizes
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');

function run(w, h, safeTop, safeBottom) {
  function makeCtx() {
    const noop = function () {};
    const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
    ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
    return new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
  }
  const store = {}; let frameCb = null; let errs = 0;
  let fnow = 1700000000000;
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; }, setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    Date: (function () {
      function GDate(a, b, c, d, e, f, ms) { if (a === undefined) return new RealDate(fnow); return new RealDate(a, b, c, d, e, f, ms); }
      var RealDate = Date; GDate.now = function () { return fnow; }; GDate.parse = RealDate.parse; GDate.UTC = RealDate.UTC; GDate.prototype = RealDate.prototype;
      return GDate;
    })(),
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
  const out = {};
  function step(ms) { fnow += ms; if (frameCb) { const cb = frameCb; frameCb = null; cb(fnow); } }
  function measure(name, setup, frames) {
    g.ui.panel = ''; g.ui.incoming = null; g.ui.milestone = null; g.ui.lifted = false; g.ui.liftDrop = null;
    setup();
    for (var i = 0; i < (frames || 1); i++) step(16);
    const hs = (g.hotspots || []).filter(x => !(x.x === 0 && x.y === 0 && x.w === 375) && !(x.w === 90 && (x.h === g.navH + g.BOT || x.h === 0)));
    const maxY = Math.max.apply(null, hs.map(function (x) { return Math.max(x.y + x.h, 0); }).concat([0]));
    out[name] = { maxY: Math.round(maxY), H: Math.round(g.H * 10) / 10, errs: errs, hotCount: hs.length };
  }
  const today = g.todayKey();
  g.state.coins = 300;
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  // 拥有 3 件（含免费 rug 兜底不进 owned 但能摆），摆 2 件以注册物件 tap 热点
  g.state.decoOwned = ['lamp', 'cushion', 'mailbox'];
  g.state.deco = [
    { id: 'lamp', x: 0.45, y: 0.55, r: 0 },
    { id: 'cushion', x: 0.75, y: 0.65, r: 0 }
  ];
  // 首页 + 物件 tap 若干次（累计 < 5 走原 2 句池）
  measure('homeWithDecos', function () { g.ui.tab = 'home'; }, 3);
  var lampHs = (g.hotspots || []).find(function (x) { return x.w === 50 && x.h === 50; });
  if (lampHs) for (var t = 0; t < 6; t++) lampHs.fn(); // 累计到 6，过 5 次门槛
  measure('homeAfterTaps', function () { g.ui.tab = 'home'; }, 2);
  // 杂货铺打开（含已拥有件「用着的痕迹」行 + 未拥有件无该行）
  measure('shopOwnedRows', function () { g.ui.tab = 'home'; g.openShopPanel(); }, 3);
  // 滚动到底
  g.ui.shopScroll = 9999;
  measure('shopScrollBottom', function () { g.ui.tab = 'home'; g.openShopPanel(); }, 3);
  g.closeOtherPanels();
  return out;
}
const screens = [[320,568,20,568],[360,640,24,640],[375,667,20,667],[375,812,44,778],[390,844,47,810],[414,896,44,862]];
let bad = 0;
for (const sc of screens) {
  const r = run(sc[0], sc[1], sc[2], sc[3]);
  for (const k of Object.keys(r)) {
    const v = r[k];
    if (!(v.maxY <= v.H + 2 && v.errs === 0)) { bad++; console.log('BAD', sc[0] + 'x' + sc[1], k, JSON.stringify(v)); }
  }
}
console.log(bad ? 'ROUND50 SCREENS FAILED ' + bad : 'ROUND50 SCREENS OK 6 sizes');
process.exit(bad ? 2 : 0);
