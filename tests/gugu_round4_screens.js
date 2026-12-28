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
    console: { error: (...a) => { errs++; }, log: () => {} },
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
    g.ui.panel = ''; g.ui.coopIncoming = null;
    setup();
    if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); }
    const hs = (g.hotspots || []).filter(x => !(x.x === 0 && x.y === 0 && x.w === 375) && !(x.w === 90 && (x.h === g.navH + g.BOT || x.h === 0)));
    // ignore page-level hotspots from home when measuring panel: keep those with y >= 90 for panels? Actually panels' hotspots include close/buttons; page hotspots behind panel are also registered by tab draw. Compute maxY of all non-blocker hotspots; it should stay within H.
    const maxY = Math.max(...hs.map(x => x.y + x.h));
    out[name] = { maxY: Math.round(maxY), H: Math.round(g.H * 10) / 10, errs };
  }
  g.state.owned = [{ cap: 'red', day: '2026-12-25' }];
  g.state.active = 'red';
  g.state.coop = { wk: g.weekKey(), goal: g.coopGoal().id, xid: 'x', mate: 20, mateCap: 'blue', rewarded: false };
  g.state.wish = { d: g.todayKey(), id: 'sun', lit: 2 };
  measure('coopNormal', () => { g.ui.panel = 'coop'; });
  measure('coopIncoming', () => { g.ui.coopIncoming = { goal: g.coopGoal().id, wk: g.weekKey(), xid: 'x', friendProgress: 20, host: 'red', expired: false, done: false, sent: false, result: '' }; g.ui.panel = 'coop'; });
  measure('coopExpired', () => { g.ui.coopIncoming = { goal: g.coopGoal().id, wk: '2020-01-06', xid: 'x', friendProgress: 20, host: 'red', expired: true, done: false, sent: false, result: '' }; g.ui.panel = 'coop'; });
  measure('coopEmpty', () => { g.state.coop = null; g.ui.panel = 'coop'; });
  measure('wishChosen', () => { g.ui.panel = 'wish'; });
  measure('wishNone', () => { g.state.wish = null; g.ui.panel = 'wish'; });
  measure('incomingWish', () => { g.ui.incoming = { kind: 'wish', cap: 'red', id: 'sun', d: g.todayKey(), wid: 'w1', lit: false }; g.ui.panel = 'incoming'; });
  measure('incomingWishLit', () => { g.ui.incoming = { kind: 'wishLit', cap: 'blue', id: 'sun', d: g.todayKey(), isNew: true, lit: 2, text: '想晒一整个下午的太阳' }; g.ui.panel = 'incoming'; });
  measure('reportPoster', () => { g.ui.poster = { mode: 'report', line: '', msg: '', spotIdx: 0, cap: 'red' }; g.ui.panel = 'poster'; });
  measure('shareSheet', () => { g.ui.panel = 'share'; });
  measure('homeBottom', () => { g.ui.panel = ''; g.ui.tab = 'home'; });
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
console.log(bad ? 'FAILED ' + bad : 'ROUND4 SCREENS OK');
process.exit(bad ? 2 : 0);
