// Round-40 screens: 多只共处行为 —— 首页跨 6 尺寸 + 强制各 mode beat + guest 场景，errs=0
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
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    Date: (function () {
      var RealDate = Date;
      var _fakeNow = 0;
      function GDate(a, b, c, d, e, f, ms) { if (a === undefined) return new RealDate(GDate.now()); return new RealDate(a, b, c, d, e, f, ms); }
      GDate.now = function () { return _fakeNow; };
      GDate.parse = RealDate.parse; GDate.UTC = RealDate.UTC; GDate.prototype = RealDate.prototype;
      GDate.setFakeNow = function (t) { _fakeNow = t; };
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
    g.ui.lifted = false; g.ui.liftDrop = null; g.ui.hugGlow = 0; g.ui.petGlow = 0; g.ui.moodBubble = null;
    g.ui.encounterState = null;
    setup();
    var n = frames || 60;
    for (var i = 0; i < n; i++) { g.Date.setFakeNow(g.Date.now() + 900); stepFrame(g.Date.now()); }
    out[name] = { errs: errs };
  }
  function findBeatFor(mode) {
    for (var si = 0; si < 8; si++) {
      for (var beat = 0; beat < 256; beat++) {
        if (g.buddyTogetherMode(g.todayKey(), si, beat, 1) === mode) return { si: si, beat: beat };
      }
    }
    return null;
  }
  g.state.coins = 300;
  g.state.owned = [{ cap: 'red', day: '2026-12-21' }, { cap: 'blue', day: '2026-12-22' }, { cap: 'purple', day: '2026-12-23' }];
  g.state.active = 'red';
  // 首页跨多拍（所有 mode 自然轮到）
  measure('home', () => { g.ui.tab = 'home'; g.closeOtherPanels(); }, 120);
  // 强制各 mode beat 各渲染几帧（round 48 池 6 元，affinity<4 找 sulk/makeup）
  ['solo', 'sit', 'bump', 'lean', 'sulk', 'makeup'].forEach(function (mode) {
    var fb = findBeatFor(mode);
    if (!fb) return;
    measure('home_' + mode, () => {
      g.ui.tab = 'home'; g.closeOtherPanels();
      g.ui.slotOverride = fb.si;
      g.anim.t = fb.beat * g.IDLE_PERIOD + 0.5;
      g.Date.setFakeNow(g.Date.now() + 16);
    }, 8);
  });
  // si===3 午后小憩命中窗（找不到就跳过不 fail）
  (function () {
    var napBeat = -1;
    for (var b = 0; b < 120; b++) { if (g.napDue(g.todayKey(), 3, b)) { napBeat = b; break; } }
    if (napBeat >= 0) {
      measure('home_nap_si3', () => {
        g.ui.tab = 'home'; g.closeOtherPanels();
        g.ui.slotOverride = 3;
        g.anim.t = napBeat * g.IDLE_PERIOD + 0.5;
        g.Date.setFakeNow(g.Date.now() + 16);
      }, 12);
    }
  })();
  // affinity>=4 的对子（不打 sulk）跑几帧
  (function () {
    var caps = ['blue', 'purple'];
    var aff = g.buddyPairAffinity(g.todayKey(), caps[0], caps[1]);
    measure('home_aff' + aff, () => {
      g.ui.tab = 'home'; g.closeOtherPanels();
      g.ui.slotOverride = 2;
    }, 20);
  })();
  // 有来客 + 3 只已收集
  measure('home_guest', () => {
    g.ui.tab = 'home'; g.ui.slotOverride = 1;
    g.receiveVisit({ cap: 'green', msg: '来看看你' });
    g.ui.tab = 'home'; g.ui.panel = '';
  }, 30);
  // 夜晚时段
  measure('home_night', () => { g.state.guest = null; g.ui.tab = 'home'; g.ui.slotOverride = 6; g.closeOtherPanels(); }, 60);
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
if (bad) { console.log('ROUND48 SCREENS FAIL: ' + bad); process.exit(2); }
console.log('ROUND48 SCREENS OK ' + (screens.length) + ' sizes');
