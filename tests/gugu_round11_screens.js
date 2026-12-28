// Round-11 screen/layout suite: 日常天气系统在 6 种屏幕尺寸下渲染 / 各 tab 不受影响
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
    return new Proxy(ctx, { set(t,k,v){t[k]=v;return true;}, get(t,k){ return k in t ? t[k] : noop; } });
  }
  const store = {}; let frameCb = null; let errs = 0;
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; }, setTimeout: () => 1, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: w, windowHeight: h, safeArea: { top: safeTop, bottom: safeBottom, left: 0, right: w } }),
      getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://m.png' }),
      showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
      setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: () => {}
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(src, g, { filename: 'game.js' });
  const out = {};
  function measure(name, setup) {
    g.ui.panel = ''; g.ui.incoming = null; g.ui.milestone = null;
    setup();
    if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); }
    const hs = (g.hotspots || []).filter(x => !(x.x === 0 && x.y === 0 && x.w === 375) && !(x.w === 90 && (x.h === g.navH + g.BOT || x.h === 0)));
    const maxY = Math.max(...hs.map(x => Math.max(x.y + x.h, 0)));
    out[name] = { maxY: Math.round(maxY), H: Math.round(g.H * 10) / 10, errs };
  }
  g.state.owned = [{ cap: 'red', day: g.todayKey() }];
  g.state.active = 'red';
  g.state.coins = 300;
  const wtypes = g.WEATHER;
  // 首页 4 种天气
  for (const w of wtypes) {
    const orig = g.weatherOf;
    g.weatherOf = function () { return w; };
    g.todayWeather = function () { return w; };
    measure('home_' + w.k, () => { g.ui.tab = 'home'; });
    g.weatherOf = orig;
    g.todayWeather = function () { return orig(g.todayKey()); };
  }
  // 其他 tab 在 4 种天气下不报错（只测 errs，不测 maxY）
  for (const tab of ['blind', 'notes', 'album']) {
    for (const w of wtypes) {
      const orig = g.weatherOf;
      g.weatherOf = function () { return w; };
      g.todayWeather = function () { return w; };
      g.ui.panel = ''; g.ui.tab = tab;
      if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); }
      out[tab + '_' + w.k + '_errs'] = errs;
      g.weatherOf = orig;
      g.todayWeather = function () { return orig(g.todayKey()); };
    }
  }
  return out;
}
const screens = [[320,568,20,568],[360,640,24,640],[375,667,20,667],[375,812,44,778],[390,844,47,810],[414,896,44,862]];
let bad = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  for (const w of ['sunny','cloud','rain','fog']) {
    const v = r['home_' + w];
    if (!(v.maxY <= v.H + 1 && v.errs === 0)) { bad++; console.log('BAD home', w + 'x' + h, w, JSON.stringify(v)); }
  }
  for (const tab of ['blind','notes','album']) {
    for (const w of ['sunny','cloud','rain','fog']) {
      if (r[tab + '_' + w + '_errs'] !== 0) { bad++; console.log('BAD', w + 'x' + h, tab, w, r[tab + '_' + w + '_errs']); }
    }
  }
}
console.log(bad ? 'ROUND11 SCREENS FAILED ' + bad : 'ROUND11 SCREENS OK');
process.exit(bad ? 2 : 0);
