// Round-22 screens: 首页（awaitNote 未读/已读/与 guest 共存/与 missed 共存）+ awaitNote 面板开态 across 6 screen sizes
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
  function setOwned(ids) {
    g.state.owned = ids.map(function (id, i) { return { cap: id, day: '2026-12-2' + (i + 1) }; });
  }
  const today = g.todayKey();
  g.state.coins = 300;
  setOwned(['red']); g.state.active = 'red';
  // home 未读纸条
  g.state.awaitNote = { d: today, gap: 2, from: g.addDays(today, -3), mini: '门口小纸条等你', picks: ['数云朵 · 一朵两朵', '摸石头 · 圆圆的'], read: false };
  measure('homeUnread', () => { g.ui.tab = 'home'; });
  // 已读（无纸条）
  g.state.awaitNote = { d: today, gap: 2, from: g.addDays(today, -3), mini: '门口小纸条等你', picks: [], read: true };
  measure('homeRead', () => { g.ui.tab = 'home'; });
  // 与 guest 共存
  g.state.awaitNote = { d: today, gap: 2, from: g.addDays(today, -3), mini: '门口小纸条等你', picks: [], read: false };
  g.receiveVisit({ cap: 'green', msg: '来看看你' });
  measure('homeGuestAwait', () => { g.ui.tab = 'home'; });
  // 与 missed 共存（gap 4）
  g.state.guest = null;
  g.state.awaitNote = null;
  g.state.pendingMissed = null;
  g.state.missedDay = ''; g.state.missedGap = 0;
  g.state.lastOpen = g.addDays(today, -4);
  g.state.tips = {};
  g.milestoneQueue.length = 0;
  g.dailyRefresh();
  measure('homeAwaitMissed', () => { g.ui.tab = 'home'; });
  // awaitNote 面板开态
  measure('awaitPanel', () => { g.openAwaitNotePanel(); });
  // 已读后再开（面板自关）
  measure('awaitPanelNull', () => {
    g.state.awaitNote = null;
    g.openAwaitNotePanel();
  });
  return out;
}
const screens = [[320,568,20,568],[360,640,24,640],[375,667,20,667],[375,812,44,778],[390,844,47,810],[414,896,44,862]];
let bad = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  for (const k of Object.keys(r)) {
    const v = r[k];
    // maxY 容差 +2（短屏可能略超），errs 必须为 0
    if (!(v.maxY <= v.H + 2 && v.errs === 0)) { bad++; console.log('BAD', w + 'x' + h, k, JSON.stringify(v)); }
  }
}
console.log(bad ? 'ROUND22 SCREENS FAILED ' + bad : 'ROUND22 SCREENS OK');
process.exit(bad ? 2 : 0);
