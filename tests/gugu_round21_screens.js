// Round-21 screens: 多尺寸渲染 home 两拍（hold + walk）无 error + 走位热点跟随
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');

function makeCtx() {
  const noop = function () {};
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  return new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
}

function run(w, h, safeTop, safeBottom) {
  const store = {};
  let frameCb = null;
  let errs = 0;
  let topErrs = 0;
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    Date: (function () {
      function GDate(a, b, c, d, e, f, ms) {
        if (a === undefined) return new RealDate(GDate.now());
        return new RealDate(a, b, c, d, e, f, ms);
      }
      var RealDate = Date;
      GDate.now = function () { return _fakeNow; };
      GDate.setFakeNow = function (t) { _fakeNow = t; };
      GDate.parse = RealDate.parse; GDate.UTC = RealDate.UTC; GDate.prototype = RealDate.prototype;
      var _fakeNow = 0;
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
  function step(t) {
    while (frameCb) {
      const cur = g.Date.now(); const need = t - cur;
      if (need <= 0) { const cb = frameCb; frameCb = null; cb(cur); return; }
      const s = Math.min(250, need); const nx = cur + s;
      const cb = frameCb; frameCb = null;
      g.Date.setFakeNow(nx); cb(nx);
    }
  }
  function setOwned(ids) { g.state.owned = ids.map(function (id, i) { return { cap: id, day: '2026-12-2' + (i + 1) }; }); }
  const out = {};
  function measure(name, setup) {
    g.ui.panel = ''; g.ui.incoming = null; g.ui.milestone = null; g.ui.lifted = false; g.ui.liftDrop = null; g.ui.hugGlow = 0;
    g.ui.walkState = { fromSpot: null, toSpot: null, t0: 0, phase: 'hold', progress: 0 };
    setup();
    step(2000);
    if (g.ui.tab === 'home') step(9000); // 推到接近 hold 结束
    step(10000); // 走位推进或切到 walk
    const hs = (g.hotspots || []).filter(x => !(x.x === 0 && x.y === 0 && x.w === 375) && !(x.w === 90 && (x.h === g.navH + g.BOT || x.h === 0)));
    const maxY = Math.max.apply(null, hs.map(x => Math.max(x.y + x.h, 0)).concat([0]));
    out[name] = { maxY: Math.round(maxY), H: Math.round(g.H * 10) / 10, errs };
  }
  const ALL7 = ['red', 'blue', 'purple', 'yellow', 'green', 'pink', 'star'];
  g.state.coins = 300;
  setOwned(['red']); g.state.active = 'red';
  measure('homeOwned1Hold', () => { g.ui.tab = 'home'; });
  setOwned(['red', 'blue', 'purple']); g.state.active = 'red';
  measure('homeOwned3Walk', () => { g.ui.tab = 'home'; });
  setOwned(ALL7); g.state.active = 'red';
  measure('homeOwned7Walk', () => { g.ui.tab = 'home'; });
  // 拎起态（走位冻结）
  measure('homeLifted', () => { g.ui.tab = 'home'; g.ui.lifted = true; g.ui.liftX = 200; g.ui.liftY = 250; });
  g.ui.lifted = false;
  // 走动中 + 抱抱余韵
  measure('homeHugGlow', () => { g.ui.tab = 'home'; g.ui.hugGlow = 1.0; });
  g.ui.hugGlow = 0;
  // 有来客 + owned=7
  g.receiveVisit({ cap: 'green', msg: '来看看你' });
  measure('homeGuestWalk', () => { g.ui.tab = 'home'; });
  return out;
}
const screens = [[320,568,20,568],[375,667,20,667],[375,812,44,778],[414,736,44,736]];
let bad = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  for (const k of Object.keys(r)) {
    const v = r[k];
    // 顶部内容（标题/场景卡）必须在屏幕内，底部互动栏允许略超 1px（round16 同口径）
    if (!(v.maxY <= v.H + 1 && v.errs === 0)) { bad++; console.log('BAD', w + 'x' + h, k, JSON.stringify(v)); }
  }
}
console.log(bad ? 'ROUND21 SCREENS FAILED ' + bad : 'ROUND21 SCREENS OK');
process.exit(bad ? 2 : 0);
