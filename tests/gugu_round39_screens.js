// Round-39 screens: 缓慢成长痕迹 —— 6 尺寸 home（新存档 tier0 与 firstDay 120 天前 tier3）errs=0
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
    Math, Date, JSON, Object, Array, String, Number, Boolean, RegExp, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent, unescape, escape,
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
  function stepFrame() { if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); } }
  const out = {};
  function measure(name, setup) {
    g.ui.panel = ''; g.ui.incoming = null; g.ui.milestone = null;
    g.ui.lifted = false; g.ui.liftDrop = null; g.ui.hugGlow = 0; g.ui.petGlow = 0; g.ui.moodBubble = null;
    g.ui.lastBubbleBeat = 1e9;
    g.ui.encounterState = null;
    setup();
    for (var i = 0; i < 30; i++) { g.anim.t += 0.5; stepFrame(); }
    out[name] = { errs: errs, growth: g.wearOpts({}).growth };
  }
  g.state.coins = 100;
  g.state.owned = [{ cap: 'red', day: g.todayKey() }];
  g.state.active = 'red';
  // 新存档 tier0
  measure('home_tier0', () => { g.ui.tab = 'home'; g.closeOtherPanels(); g.state.firstDay = g.todayKey(); });
  // 120 天前 tier3
  measure('home_tier3', () => { g.ui.tab = 'home'; g.closeOtherPanels(); g.state.firstDay = g.addDays(g.todayKey(), -120); });
  // 带伙伴 + 跨时段 tier3
  measure('home_tier3_buddies_night', () => {
    g.ui.tab = 'home'; g.closeOtherPanels();
    g.state.owned = [{ cap: 'red', day: g.todayKey() }, { cap: 'blue', day: g.todayKey() }, { cap: 'purple', day: g.todayKey() }];
    g.state.active = 'red'; g.state.firstDay = g.addDays(g.todayKey(), -120); g.ui.slotOverride = 6;
  });
  g.ui.slotOverride = -1;
  // 分享卡渲染（带成长痕迹）
  measure('share_daily', () => { g.closeOtherPanels(); g.ui.tab = 'home'; g.state.firstDay = g.addDays(g.todayKey(), -120); });
  return out;
}
const screens = [[320,568,20,568],[375,667,20,667],[375,812,44,778],[414,736,44,736],[360,640,20,640],[320,568,0,568]];
let bad = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  if (r.home_tier0.growth !== 0) { bad++; console.log('FAIL ' + w + 'x' + h + ' tier0 growth=' + r.home_tier0.growth); }
  if (r.home_tier3.growth !== 3) { bad++; console.log('FAIL ' + w + 'x' + h + ' tier3 growth=' + r.home_tier3.growth); }
  for (const k of Object.keys(r)) {
    const v = r[k];
    if (v.errs) { bad++; console.log('FAIL ' + w + 'x' + h + ' ' + k + ' errs=' + v.errs); }
  }
}
if (bad) { console.log('ROUND39 SCREENS FAIL: ' + bad); process.exit(2); }
console.log('ROUND39 SCREENS OK ' + screens.length + ' sizes');
