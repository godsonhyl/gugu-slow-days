// Round-45 screens: 种两盆 / 浇过水 / 灰调 / 空盆 + rain 与 sunny 场景对比 across 6 sizes
// 照 round41_screens 套路：errs=0 是主断言，不用 maxY 阈值（tabbar/quickAction 热点天然超出画面 H）。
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
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; }, setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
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
  function measure(name, setup, frames) {
    g.ui.panel = ''; g.ui.incoming = null; g.ui.milestone = null;
    g.ui.lifted = false; g.ui.liftDrop = null; g.ui.hugGlow = 0; g.ui.petGlow = 0; g.ui.moodBubble = null;
    g.ui.lastBubbleBeat = 1e9; // 屏蔽 round24 气泡时段耦合
    setup();
    var n = frames || 20;
    for (var i = 0; i < n; i++) {
      if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now() + i * 16); }
    }
    out[name] = { errs: errs };
  }
  const today = g.todayKey();
  g.state.coins = 300;
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.termFor = function () { return null; }; // 非节气日，避免 round41 小物分支干扰
  g.ui.slotOverride = 0;
  // 1. 两盆都种了（一盆开花 stage 3、一盆冒芽 stage 0），今天都浇过
  g.state.garden = [
    { k: 'pansy', day: g.addDays(today, -6), water: today },
    { k: 'bell', day: today, water: today }
  ];
  measure('homeTwoPotsWatered', () => { g.ui.tab = 'home'; });
  // 2. 两盆，一盆 4 天没浇（渴了灰调），一盆昨天浇
  g.state.garden = [
    { k: 'pansy', day: g.addDays(today, -10), water: g.addDays(today, -4) },
    { k: 'daisy', day: g.addDays(today, -1), water: g.addDays(today, -1) }
  ];
  measure('homeThirsty', () => { g.ui.tab = 'home'; });
  // 3. 空盆（埋种提示）
  g.state.garden = [];
  measure('homeEmptyPots', () => { g.ui.tab = 'home'; });
  // 4. 强制 rain 天 + night 场景（带窗 → 窗玻璃蒙雾 + 水线）
  g.state.garden = [{ k: 'bell', day: g.addDays(today, -6), water: today }];
  const origWeather = g.todayWeather;
  g.todayWeather = function () { return g.WEATHER.filter(function (x) { return x.k === 'rain'; })[0]; };
  g.ui.slotOverride = 6;
  measure('homeRainNightWindow', () => { g.ui.tab = 'home'; });
  // 5. fog 天 + coffee 场景（带窗 → 更浓雾）
  g.todayWeather = function () { return g.WEATHER.filter(function (x) { return x.k === 'fog'; })[0]; };
  g.ui.slotOverride = 1;
  measure('homeFogCoffee', () => { g.ui.tab = 'home'; });
  // 6. sunny 天 + kitchen 场景（带窗但无雾）
  g.todayWeather = function () { return g.WEATHER.filter(function (x) { return x.k === 'sunny'; })[0]; };
  g.ui.slotOverride = 3;
  measure('homeSunnyKitchen', () => { g.ui.tab = 'home'; });
  g.todayWeather = origWeather;
  g.ui.slotOverride = 0;
  // 7. 杂货铺打开（不崩溃）
  measure('shopOpen', () => { g.ui.tab = 'home'; g.openShopPanel(); }, 8);
  g.closeOtherPanels();
  return out;
}
const screens = [[320,568,20,568],[360,640,24,640],[375,667,20,667],[375,812,44,778],[390,844,47,810],[414,896,44,862]];
let bad = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  for (const k of Object.keys(r)) {
    if (r[k].errs !== 0) { bad++; console.log('BAD', w + 'x' + h, k, JSON.stringify(r[k])); }
  }
}
console.log(bad ? 'ROUND45 SCREENS FAILED ' + bad : 'ROUND45 SCREENS OK 6 sizes');
process.exit(bad ? 2 : 0);
