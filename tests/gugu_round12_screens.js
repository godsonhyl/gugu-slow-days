// Round-12 screens: 首页（普通/lifted/hugGlow）/ 晒一晒 / 衣帽间 across 6 screen sizes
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
    g.ui.panel = ''; g.ui.incoming = null; g.ui.milestone = null; g.ui.lifted = false; g.ui.liftDrop = null; g.ui.holding = false; g.ui.hugGlow = 0;
    setup();
    if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); }
    const hs = (g.hotspots || []).filter(x => !(x.x === 0 && x.y === 0 && x.w === 375) && !(x.w === 90 && (x.h === g.navH + g.BOT || x.h === 0)));
    const maxY = Math.max(...hs.map(x => Math.max(x.y + x.h, 0)), 0);
    out[name] = { maxY: Math.round(maxY), H: Math.round(g.H * 10) / 10, errs };
  }
  g.state.owned = [{ cap: 'red', day: '2026-12-25' }];
  g.state.active = 'red';
  g.state.coins = 300;
  measure('home', () => { g.ui.tab = 'home'; });
  measure('homeLifted', () => { g.ui.tab = 'home'; g.ui.lifted = true; g.ui.liftX = 200; g.ui.liftY = 250; });
  measure('homeHug', () => { g.ui.tab = 'home'; g.ui.hugGlow = 1.2; });
  measure('homeDrop', () => { g.ui.tab = 'home'; g.ui.liftDrop = { t: 0.1, fromX: 150, fromY: 200 }; });
  measure('share', () => { g.ui.panel = 'share'; });
  measure('wardrobe', () => { g.openWardrobePanel(); });
  // wardrobe drag scroll
  g.closeOtherPanels(); g.openWardrobePanel();
  if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); }
  const drag = (g.hotspots || []).find(x => x.fn && x.fn.length >= 5 && x.w === 327);
  out.wardrobeDrag = { found: !!drag, afterUp: -1 };
  if (drag) {
    drag.fn(0, 0, 0, 0, -60);
    out.wardrobeDrag.afterUp = g.ui.wardrobeScroll;
    drag.fn(0, 0, 0, 0, 9999);
    out.wardrobeDrag.clampTop = g.ui.wardrobeScroll;
  }
  // lifted 态无摸菇热点
  g.closeOtherPanels();
  g.ui.lifted = true;
  if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); }
  out.noPetHotWhileLifted = !(g.hotspots || []).some(x => x.isPet);
  g.ui.lifted = false;
  return out;
}
const screens = [[320,568,20,568],[360,640,24,640],[375,667,20,667],[375,812,44,778],[390,844,47,810],[414,896,44,862]];
let bad = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  for (const k of ['home','homeLifted','homeHug','homeDrop','share','wardrobe']) {
    const v = r[k];
    if (!(v.maxY <= v.H + 1 && v.errs === 0)) { bad++; console.log('BAD', w + 'x' + h, k, JSON.stringify(v)); }
  }
  if (!r.wardrobeDrag.found || r.wardrobeDrag.afterUp <= 0 || r.wardrobeDrag.clampTop !== 0) { bad++; console.log('BAD wardrobeDrag', w + 'x' + h, JSON.stringify(r.wardrobeDrag)); }
  if (!r.noPetHotWhileLifted) { bad++; console.log('BAD noPetHotWhileLifted', w + 'x' + h); }
}
console.log(bad ? 'ROUND12 SCREENS FAILED ' + bad : 'ROUND12 SCREENS OK');
process.exit(bad ? 2 : 0);
