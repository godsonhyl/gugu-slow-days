// round 19 screens：6 尺寸 × home + 图鉴 一帧，errs===0 且 maxY<=H+1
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
  // 先关掉开屏 milestone，避免全屏遮罩拦住 home 渲染
  g.closeOtherPanels();
  g.state.owned = [{ cap: 'red', day: '2026-12-25' }, { cap: 'blue', day: '2026-12-20' }, { cap: 'green', day: '2026-12-10' }];
  g.state.active = 'red';
  g.ui.tab = 'home';
  if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); }
  const hs = (g.hotspots || []).filter(x => !(x.x === 0 && x.y === 0 && x.w === 375) && !(x.w === 90 && (x.h === g.navH + g.BOT || x.h === 0)));
  const maxY = Math.max(...hs.map(x => Math.max(x.y + x.h, 0)));
  const homeErrs = errs;
  // 图鉴
  g.ui.tab = 'album';
  if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); }
  const albumErrs = errs - homeErrs;
  return { maxYHome: Math.round(maxY), H: Math.round(g.H * 10) / 10, homeErrs, albumErrs };
}
const screens = [[320,568,20,568],[360,640,24,640],[375,667,20,667],[375,812,44,778],[390,844,47,810],[414,896,44,862]];
let bad = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  if (!(r.maxYHome <= r.H + 1 && r.homeErrs === 0 && r.albumErrs === 0)) {
    bad++; console.log('BAD', w + 'x' + h, JSON.stringify(r));
  }
}
console.log(bad ? 'ROUND19 SCREENS FAILED ' + bad : 'ROUND19 SCREENS OK');
process.exit(bad ? 2 : 0);
