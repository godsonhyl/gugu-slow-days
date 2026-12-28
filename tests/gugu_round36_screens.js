// Round-36 screens: 低打扰温柔提醒——首页长跑触发轻劝、各面板穿插，跨 6 尺寸无 error
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');

function run(w, h, safeTop, safeBottom) {
  function makeCtx() {
    const noop = function () {};
    const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => noop };
    ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
    return new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
  }
  const store = {}; let frameCb = null; let errs = 0; let fakeNow = 0;
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    Date: (function () {
      function GDate(a, b, c, d, e, f, ms) { if (a === undefined) return new RealDate(GDate.now()); return new RealDate(a, b, c, d, e, f, ms); }
      var RealDate = Date;
      GDate.now = function () { return _fakeNow; };
      GDate.parse = RealDate.parse; GDate.UTC = RealDate.UTC; GDate.prototype = RealDate.prototype;
      var _fakeNow = 0;
      GDate.setFakeNow = function (t) { _fakeNow = t; };
      return GDate;
    })(),
    Math, JSON, Object, Array, String, Number, Boolean, RegExp, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent, unescape, escape,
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
  function stepFrame(t) {
    while (frameCb) {
      const cur = g.Date.now();
      const need = (t === undefined ? cur + 16 : t) - cur;
      if (need <= 0) { const cb = frameCb; frameCb = null; cb(cur); return; }
      const stepMs = Math.min(250, need);
      const next = cur + stepMs;
      const cb = frameCb; frameCb = null;
      g.Date.setFakeNow(next);
      cb(next);
    }
  }
  const out = {};
  function measure(name, setup, frames) {
    g.ui.panel = ''; g.ui.incoming = null; g.ui.milestone = null;
    g.ui.lifted = false; g.ui.liftDrop = null; g.ui.hugGlow = 0; g.ui.petGlow = 0; g.ui.moodBubble = null;
    g.ui.toast = ''; g.ui.toastTimer = 0;
    setup();
    const n = frames || 2;
    for (var i = 0; i < n; i++) stepFrame(1000 + i * 16);
    const hs = (g.hotspots || []).filter(x => !(x.x === 0 && x.y === 0 && x.w === w) && !(x.w === 90 && (x.h === g.navH + g.BOT || x.h === 0)));
    out[name] = { errs, hotCount: hs.length };
  }
  g.state.coins = 300;
  g.state.owned = [{ cap: 'red', day: '2026-12-21' }, { cap: 'blue', day: '2026-12-22' }];
  g.state.active = 'red';
  const td = g.todayKey();
  g.state.dailyStats[td] = g.state.dailyStats[td] || {};
  g.state.dailyStats[td].pets = 0;
  // 长跑：80 帧间歇互动（每 16 帧加 12 次互动 → 累计 48）应触发一次轻劝而不抛错
  measure('home-nudge', () => {
    g.ui.tab = 'home'; g.closeOtherPanels();
    for (var i = 0; i < 80; i++) {
      if (i % 16 === 0) g.state.dailyStats[td].pets += 12;
      stepFrame(1000 + i * 16);
    }
  }, 0);
  out['home-nudge'].told = g.ui.sessBreakTold;
  out['home-nudge'].sessActs = g.ui.sessActs;
  // 面板穿插
  measure('shop', () => { g.closeOtherPanels(); g.openShopPanel(); });
  measure('night', () => { g.closeOtherPanels(); g.openNightPanel(); });
  measure('diary', () => { g.closeOtherPanels(); g.openDiaryPanel(); });
  return out;
}
const screens = [[320,568,20,568],[375,667,20,667],[375,812,44,778],[414,736,44,736],[360,640,20,640],[390,844,44,810]];
let bad = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  for (const k of Object.keys(r)) {
    const v = r[k];
    if (v.errs) { bad++; console.log('FAIL ' + w + 'x' + h + ' ' + k + ' errs=' + v.errs); }
  }
  const hn = r['home-nudge'];
  if (!hn || hn.told !== true || hn.sessActs < 40) { bad++; console.log('FAIL ' + w + 'x' + h + ' nudge state told=' + (hn && hn.told) + ' sessActs=' + (hn && hn.sessActs)); }
}
if (bad) { console.log('ROUND36 SCREENS FAIL: ' + bad); process.exit(2); }
console.log('ROUND36 SCREENS OK ' + (screens.length) + ' sizes');
