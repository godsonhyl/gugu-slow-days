// Round-9 screen/layout suite: 首页（含「你错过的事」胶囊、待机/情绪状态）/ 错过补录面板 across 6 screen sizes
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
  g.state.owned = [{ cap: 'red', day: '2026-12-25' }];
  g.state.active = 'red';
  g.state.coins = 300;
  // 7 天错过补录
  const td = g.todayKey();
  const dg = g.missedDigest(g.addDays(td, -8), td);
  g.state.pendingMissed = dg;
  g.state.missedDay = td;
  g.state.missedGap = dg.missed;
  g.state.tips = {};
  measure('homeMissed', () => { g.ui.tab = 'home'; });
  measure('missed', () => { g.openMissedPanel(); });
  // home with petGlow active (transient happy mood + happyMark)
  measure('homePetGlow', () => { g.ui.tab = 'home'; g.ui.petGlow = 2.6; });
  // 每个待机小动作都能在首页画出来
  const idleOk = [];
  const acts = g.IDLE_ACTS.map(a => a.k);
  for (const k of acts) {
    g.ui.panel = ''; g.ui.tab = 'home';
    const realAct = g.idleActAt;
    g.idleActAt = function () { return g.idleActByKey(k); };
    if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); }
    g.idleActAt = realAct;
    if (errs) idleOk.push(k + ':err');
  }
  out.idleRendered = idleOk;
  // missed panel scroll drag: upward drag increases scroll; clamps at both ends
  g.closeOtherPanels(); g.openMissedPanel();
  if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); }
  const drag = (g.hotspots || []).find(x => x.fn && x.fn.length >= 5 && x.w === 327 && x.y >= 80);
  out.missedDrag = { found: !!drag, afterUp: -1, clampBottom: -1, clampTop: -1 };
  if (drag) {
    drag.fn(0, 0, 0, 0, -60); out.missedDrag.afterUp = g.ui.missedScroll;
    drag.fn(0, 0, 0, 0, -9999); out.missedDrag.clampBottom = g.ui.missedScroll;
    drag.fn(0, 0, 0, 0, 9999); out.missedDrag.clampTop = g.ui.missedScroll;
  }
  // 首页「你错过的事」胶囊 hot 区可点开面板
  g.closeOtherPanels();
  const realPanel = g.ui.panel;
  if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); }
  const chip = (g.hotspots || []).find(x => x.x === 146 && x.y >= 0 && x.w === 98 && x.h === 20 && x.fn);
  out.chip = { found: !!chip, opens: false };
  if (chip) { chip.fn(); out.chip.opens = g.ui.panel === 'missed'; }
  g.ui.panel = realPanel;
  return out;
}
const screens = [[320,568,20,568],[360,640,24,640],[375,667,20,667],[375,812,44,778],[390,844,47,810],[414,896,44,862]];
let bad = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  for (const k of ['homeMissed', 'missed', 'homePetGlow']) {
    const v = r[k];
    if (!(v.maxY <= v.H + 1 && v.errs === 0)) { bad++; console.log('BAD', w + 'x' + h, k, JSON.stringify(v)); }
  }
  if (r.idleRendered.length) { bad++; console.log('BAD idle', w + 'x' + h, r.idleRendered.join(',')); }
  if (!r.missedDrag.found || r.missedDrag.afterUp <= 0 || r.missedDrag.clampBottom <= r.missedDrag.afterUp || r.missedDrag.clampTop !== 0) { bad++; console.log('BAD drag', w + 'x' + h, JSON.stringify(r.missedDrag)); }
  if (!r.chip.found || !r.chip.opens) { bad++; console.log('BAD chip', w + 'x' + h, JSON.stringify(r.chip)); }
}
console.log(bad ? 'ROUND9 SCREENS FAILED ' + bad : 'ROUND9 SCREENS OK');
process.exit(bad ? 2 : 0);
