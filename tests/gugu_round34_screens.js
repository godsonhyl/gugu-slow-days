// Round-34 screens: 晚安卡面板 + 情绪收纳面板（写入/送达/旧收藏）across 6 sizes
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
  g.state.owned = [{ cap: 'red', day: today }]; g.state.active = 'red';
  // 晚安卡面板（无 pending 提示）
  g.state.energyNotes = [];
  measure('nightPanel', () => { g.ui.panel = 'night'; });
  // 晚安卡面板（有 pending）
  g.state.energyNotes = [{ id: 'e1', msg: '烦', d: g.addDays(today, -1), day: today, reply: '' }];
  measure('nightPanelPending', () => { g.ui.panel = 'night'; });
  // 情绪收纳面板 空态
  g.state.energyNotes = [];
  measure('energyEmpty', () => { g.openEnergyPanel(); });
  // 情绪收纳 有数据（含已送达 + 未送达）
  g.state.energyNotes = [
    { id: 'e1', msg: '烦心事一', d: g.addDays(today, -1), day: today, reply: '慢慢来，我陪你' },
    { id: 'e2', msg: '今天好累', d: today, day: g.addDays(today, 1), reply: '' },
    { id: 'e3', msg: '第三件', d: g.addDays(today, -2), day: g.addDays(today, -1), reply: '它都记下了' }
  ];
  measure('energyList', () => { g.openEnergyPanel(); });
  // 里程碑 energy 卡
  g.milestoneQueue.length = 0;
  g.milestoneQueue.push({ title: '帽子里的回信', line: '慢慢来', cap: 'red', shareKind: 'energy', shareExtra: { msg: '烦', lid: 'enZ' } });
  g.ui.milestone = g.milestoneQueue.shift();
  measure('milestoneEnergy', () => { g.ui.panel = 'milestone'; });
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
console.log(bad ? 'ROUND34 SCREENS FAILED ' + bad : 'ROUND34 SCREENS OK');
process.exit(bad ? 2 : 0);
