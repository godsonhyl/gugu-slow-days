// Round-32 screens: 摆满 4 件（含 stump）+ 杂货铺 + 一键归位 across 6 screen sizes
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
    out[name] = { maxY: Math.round(maxY), H: Math.round(g.H * 10) / 10, errs, hotCount: hs.length };
  }
  const today = g.todayKey();
  g.state.coins = 300;
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  // 给齐 4 件（含 stump 自然件，已直接 owned）
  g.state.decoOwned = ['lamp', 'mailbox', 'swing', 'stump'];
  g.state.deco = [
    { id: 'stump', x: 0.15, y: 0.7, r: 0 },
    { id: 'lamp', x: 0.45, y: 0.55, r: 90 },
    { id: 'swing', x: 0.75, y: 0.65, r: 0 },
    { id: 'mailbox', x: 0.9, y: 0.4, r: 180 }
  ];
  // home 基准（含 4 件 + stump 渲染）
  measure('homeWithDecos', () => { g.ui.tab = 'home'; });
  // 杂货铺打开（预览区含 4 件 + 一键归位按钮 + 列表含 3 件 nat 行）
  measure('shopOpen', () => { g.ui.tab = 'home'; g.openShopPanel(); });
  // 一键归位后预览区
  g.tidyDecos();
  measure('shopAfterTidy', () => { g.ui.tab = 'home'; g.openShopPanel(); });
  // 杂货铺滚动列表到底（列表含 nat 行渲染）
  g.ui.shopScroll = 9999;
  measure('shopScrollBottom', () => { g.ui.tab = 'home'; g.openShopPanel(); });
  g.closeOtherPanels();
  measure('homeAfterClose', () => { g.ui.tab = 'home'; g.closeOtherPanels(); });
  return out;
}
const screens = [[320,568,20,568],[360,640,24,640],[375,667,20,667],[375,812,44,778],[390,844,47,810],[414,896,44,862]];
let bad = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  for (const k of Object.keys(r)) {
    const v = r[k];
    if (!(v.maxY <= v.H + 2 && v.errs === 0)) { bad++; console.log('BAD', w + 'x' + h, k, JSON.stringify(v)); }
  }
}
console.log(bad ? 'ROUND32 SCREENS FAILED ' + bad : 'ROUND32 SCREENS OK 6 sizes');
process.exit(bad ? 2 : 0);
