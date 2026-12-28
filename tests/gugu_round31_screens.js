// Round-31 screen/layout suite: 氛围光影在 6 种屏幕尺寸下渲染 / home + shop + sharecard 各 tab 不受影响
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
  const tmpCalls = [];
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; }, setTimeout: () => 1, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: w, windowHeight: h, safeArea: { top: safeTop, bottom: safeBottom, left: 0, right: w } }),
      getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { tmpCalls.push(o); return 'tmp://card.png'; } }),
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
  g.state.owned = [{ cap: 'red', day: g.todayKey() }]; g.state.active = 'red'; g.state.coins = 300;
  // 首页：真实当前时段纱自动生效
  measure('home', () => { g.ui.tab = 'home'; });
  // 各 tab
  for (const tab of ['blind','notes','album']) measure('tab_' + tab, () => { g.ui.tab = tab; });
  // 杂货铺预览（drawScene 场景盒带纱）
  measure('shop', () => { g.ui.tab = 'home'; g.openShopPanel(); });
  // 分享卡渲染（autoShareCard 出图）
  tmpCalls.length = 0;
  const file = g.autoShareCard('daily', {});
  out['sharecard'] = { file: file, tmpCalls: tmpCalls.length, errs };
  // 强制 si=6 非夜场景（深夜感纱）与 si=4（落日纱）下首页渲染无错
  const origSI = g.slotIndex;
  g.slotIndex = function () { return 6; };
  measure('home_si6', () => { g.ui.tab = 'home'; });
  g.slotIndex = function () { return 4; };
  measure('home_si4', () => { g.ui.tab = 'home'; });
  g.slotIndex = origSI;
  return out;
}
const screens = [[320,568,20,568],[360,640,24,640],[375,667,20,667],[375,812,44,778],[390,844,47,810],[414,896,44,862]];
let bad = 0;
let totalCount = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  const v = r['home'];
  totalCount++;
  if (!(v.maxY <= v.H + 1 && v.errs === 0)) { bad++; console.log('BAD home', w + 'x' + h, JSON.stringify(v)); }
  for (const tab of ['blind','notes','album']) {
    totalCount++;
    const tv = r['tab_' + tab];
    if (tv.errs !== 0) { bad++; console.log('BAD tab', w + 'x' + h, tab, tv.errs); }
  }
  totalCount++; const sv = r['shop'];
  if (sv.errs !== 0) { bad++; console.log('BAD shop', w + 'x' + h, sv.errs); }
  totalCount++; const cv = r['sharecard'];
  if (!(cv.file === 'tmp://card.png' && cv.tmpCalls === 1 && cv.errs === 0)) { bad++; console.log('BAD sharecard', w + 'x' + h, JSON.stringify(cv)); }
  totalCount++; const h6 = r['home_si6'];
  if (h6.errs !== 0) { bad++; console.log('BAD home_si6', w + 'x' + h, h6.errs); }
  totalCount++; const h4 = r['home_si4'];
  if (h4.errs !== 0) { bad++; console.log('BAD home_si4', w + 'x' + h, h4.errs); }
}
console.log(bad ? 'ROUND31 SCREENS FAILED ' + bad : 'ROUND31 SCREENS OK');
process.exit(bad ? 2 : 0);
