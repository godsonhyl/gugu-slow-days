// Round-27 screens: diary 面板(含新入口) + lifeBook 面板(空/满/混合) across 6 screen sizes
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
    g.state.owned = ids.map(function (id, i) { return { cap: id, day: g.addDays(g.todayKey(), -(i + 1)) }; });
  }
  const today = g.todayKey();
  g.state.coins = 300;
  setOwned(['red']); g.state.active = 'red';
  // diary 面板（含新入口按钮）
  measure('diaryPanel', () => { g.openDiaryPanel(); });
  // lifeBook 面板：空（仅今天兜底）
  g.state.dayMarks = {}; g.state.dailyStats = {}; g.state.dailyAnswers = {}; g.state.photos = []; g.state.letters = [];
  measure('lifeBookEmpty', () => { g.openLifeBookPanel(); });
  // lifeBook 面板：满（12 active 行）
  for (let i = 0; i < 12; i++) g.state.dailyStats[g.addDays(today, -i)] = { pets: i + 1, notes: i % 2, photos: 0, draws: 0 };
  measure('lifeBookFull', () => { g.openLifeBookPanel(); });
  // lifeBook 面板：混合（部分 quiet 部分 active）
  g.state.dailyStats = {};
  g.state.dayMarks[g.addDays(today, -3)] = { c: 'purple', e: 1, n: 6 };
  g.state.dailyStats[g.addDays(today, -7)] = { pets: 2, notes: 1, photos: 1, draws: 0 };
  g.state.photos = [{ spot: 'meadow', spotName: '草地', cap: 'blue', day: g.addDays(today, -7) }];
  g.state.letters = [{ id: 'l1', cap: 'blue', msg: 'hi', d: g.addDays(today, -5), read: false, reply: '' }];
  measure('lifeBookMixed', () => { g.openLifeBookPanel(); });
  // 滚动后
  measure('lifeBookScrolled', () => { g.openLifeBookPanel(); g.ui.lifeBookScroll = 120; });
  return out;
}
const screens = [[320,568,20,568],[360,640,24,640],[375,667,20,667],[375,812,44,778],[390,844,47,810],[414,896,44,862]];
let bad = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  for (const k of Object.keys(r)) {
    const v = r[k];
    // 面板内 hotCount>0 且 errs 必须为 0；maxY 容差 +2（短屏可能略超）
    if (!(v.maxY <= v.H + 2 && v.errs === 0 && v.hotCount > 0)) { bad++; console.log('BAD', w + 'x' + h, k, JSON.stringify(v)); }
  }
}
console.log(bad ? 'ROUND27 SCREENS FAILED ' + bad : 'ROUND27 SCREENS OK');
process.exit(bad ? 2 : 0);
