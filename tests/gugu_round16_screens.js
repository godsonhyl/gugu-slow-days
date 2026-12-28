// Round-16 screens: 首页（owned=1/3/7 + guest + lifted）+ 图鉴（owned=1/7）across 6 screen sizes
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
  function measure(name, setup) {
    g.ui.panel = ''; g.ui.incoming = null; g.ui.milestone = null; g.ui.lifted = false; g.ui.liftDrop = null;
    setup();
    if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); }
    const hs = (g.hotspots || []).filter(x => !(x.x === 0 && x.y === 0 && x.w === 375) && !(x.w === 90 && (x.h === g.navH + g.BOT || x.h === 0)));
    const maxY = Math.max(...hs.map(x => Math.max(x.y + x.h, 0)), 0);
    out[name] = { maxY: Math.round(maxY), H: Math.round(g.H * 10) / 10, errs };
  }
  function setOwned(ids) {
    g.state.owned = ids.map(function (id, i) { return { cap: id, day: '2026-12-2' + (i + 1) }; });
  }
  const ALL7 = ['red', 'blue', 'purple', 'yellow', 'green', 'pink', 'star'];
  g.state.coins = 300;
  setOwned(['red']); g.state.active = 'red';
  measure('homeOwned1', () => { g.ui.tab = 'home'; });
  setOwned(['red', 'blue', 'purple']); g.state.active = 'red';
  measure('homeOwned3', () => { g.ui.tab = 'home'; });
  setOwned(ALL7); g.state.active = 'red';
  measure('homeOwned7', () => { g.ui.tab = 'home'; });
  // 拎起态（owned=7）: 伙伴留守
  measure('homeLifted', () => { g.ui.tab = 'home'; g.ui.lifted = true; g.ui.liftX = 200; g.ui.liftY = 250; });
  g.ui.lifted = false;
  // 有来客 + owned=7：让位
  g.receiveVisit({ cap: 'green', msg: '来看看你' });
  measure('homeGuest', () => { g.ui.tab = 'home'; });
  // 图鉴：owned=1（无合影）/ owned=7（有合影），5 个子 tab 各跑一帧
  g.state.owned = [{ cap: 'red', day: '2026-12-21' }];
  measure('albumOwned1Caps', () => { g.ui.tab = 'album'; g.ui.albumTab = 'caps'; });
  setOwned(ALL7);
  for (const tab of ['caps', 'scenes', 'photos', 'terms', 'rank']) {
    measure('albumOwned7' + tab.charAt(0).toUpperCase() + tab.slice(1), () => { g.ui.tab = 'album'; g.ui.albumTab = tab; });
  }
  return out;
}
const screens = [[320,568,20,568],[360,640,24,640],[375,667,20,667],[375,812,44,778],[390,844,47,810],[414,896,44,862]];
let bad = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  for (const k of Object.keys(r)) {
    const v = r[k];
    if (!(v.maxY <= v.H + 1 && v.errs === 0)) { bad++; console.log('BAD', w + 'x' + h, k, JSON.stringify(v)); }
  }
}
console.log(bad ? 'ROUND16 SCREENS FAILED ' + bad : 'ROUND16 SCREENS OK');
process.exit(bad ? 2 : 0);
