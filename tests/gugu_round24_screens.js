// Round-24 screens: 首页含气泡一拍跨 4 尺寸无 error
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
  const store = {}; let frameCb = null; let errs = 0; let fakeNow = 0;
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    Date: (function () {
      function GDate(a, b, c, d, e, f, ms) { if (a === undefined) return new RealDate(GDate.now()); return new RealDate(a, b, c, d, e, f, ms); }
      var RealDate = Date;
      GDate.now = function () { return _fakeNow; };
      GDate.parse = RealDate.parse; GDate.UTC = RealDate.UTC; GDate.prototype = RealDate.prototype;
      var _fakeNow = 0;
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
  function measure(name, setup) {
    g.ui.panel = ''; g.ui.incoming = null; g.ui.milestone = null;
    g.ui.lifted = false; g.ui.liftDrop = null; g.ui.hugGlow = 0; g.ui.petGlow = 0; g.ui.moodBubble = null;
    setup();
    stepFrame(1000);
    stepFrame(2000);
    const hs = (g.hotspots || []).filter(x => !(x.x === 0 && x.y === 0 && x.w === 375) && !(x.w === 90 && (x.h === g.navH + g.BOT || x.h === 0)));
    const maxY = Math.max(...hs.map(x => Math.max(x.y + x.h, 0)), 0);
    const hasPet = hs.some(x => x.isPet);
    const hasBubble = hs.some(x => x.isBubble);
    out[name] = { maxY: Math.round(maxY), H: Math.round(g.H * 10) / 10, errs, petHot: hasPet, bubbleHot: hasBubble };
  }
  g.state.coins = 300;
  g.state.owned = [{ cap: 'red', day: '2026-12-21' }, { cap: 'blue', day: '2026-12-22' }, { cap: 'purple', day: '2026-12-23' }];
  g.state.active = 'red';
  // 默认 home（无气泡）
  measure('home', () => { g.ui.tab = 'home'; });
  // 气泡显示中（手动置）
  measure('homeBubble', () => { g.ui.tab = 'home'; g.ui.moodBubble = { line: '有点困了…', key: 'sleepy', t: 3.0, w: 80, x: 187, y: 130 }; });
  // 推进到一拍边界尝试冒气泡（calm slot）
  measure('homeBubbleDue', () => {
    g.ui.tab = 'home'; g.ui.slotOverride = 1;
    stepFrame(3000); stepFrame(5000); stepFrame(7000); stepFrame(9000); stepFrame(11000);
  });
  // lifted（无气泡，拎起态无 petHot 是 round 12+ 的既有行为）
  measure('homeLifted', () => { g.ui.tab = 'home'; g.ui.lifted = true; g.ui.liftX = 200; g.ui.liftY = 250; });
  return out;
}
const screens = [[320,568,20,568],[375,667,20,667],[375,812,44,778],[414,736,44,736]];
let bad = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  for (const k of Object.keys(r)) {
    const v = r[k];
    const liftedCase = (k === 'homeLifted');
    if (!(v.maxY <= v.H + 1 && v.errs === 0 && (v.petHot || liftedCase))) { bad++; console.log('BAD', w + 'x' + h, k, JSON.stringify(v)); }
    // homeBubble 必须有气泡热点；homeBubbleDue 可能有也可能无（取决于哈希）；home/homeLifted 无气泡热点
    if (k === 'homeBubble' && !v.bubbleHot) { bad++; console.log('BAD', w + 'x' + h, k, 'expected bubble hotspot, got', JSON.stringify(v)); }
    if (k === 'home' && v.bubbleHot) { bad++; console.log('BAD', w + 'x' + h, k, 'unexpected bubble hotspot'); }
    if (liftedCase && v.bubbleHot) { bad++; console.log('BAD', w + 'x' + h, k, 'unexpected bubble hotspot when lifted'); }
  }
}
console.log(bad ? 'ROUND24 SCREENS FAILED ' + bad : 'ROUND24 SCREENS OK');
process.exit(bad ? 2 : 0);
