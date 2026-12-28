// Round-54 screens: 晨睡仪式 —— 6 尺寸渲染回归（night 面板 / home si=7 晚安句 / milestone dawn 卡 / 收方 incoming）
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');

function run(w, h, safeTop, safeBottom) {
  function makeCtx() {
    const noop = function () {};
    const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => {} };
    ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
    return new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
  }
  const store = {}; let frameCb = null; let errs = 0;
  const shareCalls = [];
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    Date: (function () {
      var RealDate = Date;
      var _fakeNow = new RealDate(2026, 11, 28, 22, 0, 0).getTime(); // 2026-12-28 22:00
      function GDate(a, b, c, d, e, f, ms) { if (a === undefined) return new RealDate(GDate.now()); return new RealDate(a, b, c, d, e, f, ms); }
      GDate.now = function () { return _fakeNow; };
      GDate.parse = RealDate.parse; GDate.UTC = RealDate.UTC; GDate.prototype = RealDate.prototype;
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
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: (o) => { shareCalls.push(o); }, vibrateShort: () => {}, createWebAudioContext: () => null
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
    g.ui.encounterState = null;
    setup();
    var n = frames || 60;
    for (var i = 0; i < n; i++) { g.Date.setFakeNow(g.Date.now() + 900); stepFrame(g.Date.now()); }
    out[name] = { errs: errs };
  }
  g.state.coins = 300;
  g.state.owned = [{ cap: 'red', day: '2026-12-21' }, { cap: 'blue', day: '2026-12-22' }];
  g.state.active = 'red';

  // 1. 晚安卡面板（寄出前）
  measure('night_panel', () => { g.openNightPanel(); g.ui.nightMsg = '晚安呀，好好睡'; }, 20);
  // 2. 寄出晚安卡（写 dawnCap + 分享）
  measure('night_send', () => {
    g.closeOtherPanels(); g.ui.panel = 'night';
    g.ui.nightMsg = '晚安呀，好好睡';
    g.sendNightCard();
  }, 12);
  if (g.state.dawnCap === null) { out['night_send_dawnCap_null'] = { errs: 1 }; }
  // 3. si=7 晚安句 home（夜 slot 偶拍 & 奇数拍都过几帧）
  measure('home_si7', () => { g.state.guest = null; g.ui.tab = 'home'; g.closeOtherPanels(); g.ui.slotOverride = 7; }, 60);
  // 4. si=6 夜场景 home（对照）
  measure('home_si6', () => { g.state.guest = null; g.ui.tab = 'home'; g.closeOtherPanels(); g.ui.slotOverride = 6; }, 30);
  // 5. milestone dawn 卡渲染
  measure('milestone_dawn', () => {
    var td = g.todayKey();
    g.milestoneQueue = [{ title: '早安 · ' + g.dawnBlessFor(td), line: '昨晚的晚安句 — ' + g.dawnLineFor(td), cap: 'red', shareKind: 'dawn', shareExtra: { msg: '昨晚的晚安句', lid: 'dawn_' + td, bless: g.dawnBlessFor(td) } }];
    g.closeOtherPanels(); g.ui.panel = ''; g.ui.milestone = null;
    g.ui.milestone = g.milestoneQueue.shift(); g.ui.panel = 'milestone';
  }, 16);
  // 6. 收到朋友的 dawn 分享 → incoming 渲染
  measure('incoming_dawn', () => {
    g.handledQueryKey = '';
    g.handleLaunchQuery({ scene: 'dawn', cap: 'blue', d: g.todayKey(), bless: '愿今天慢慢来', u: 'uidX', nm: '朋友乙' });
  }, 16);
  // 7. dawn 分享卡渲染（autoShareCard offscreen 路径）
  measure('share_dawn_card', () => {
    g.closeOtherPanels();
    shareCalls.length = 0;
    var td = g.todayKey();
    g.doShare('dawn', { cap: 'red', d: td, msg: '昨晚的晚安句', lid: 'dawn_' + td, bless: g.dawnBlessFor(td) });
  }, 8);
  // 8. 长跑：200 帧 home 夜 slot + 面板穿插
  measure('home_long', () => { g.state.guest = null; g.ui.tab = 'home'; g.closeOtherPanels(); g.ui.slotOverride = 7; }, 200);
  // 9. 脏 dawnCap boot 渲染（归一化后 null 不抛错）
  measure('home_dirty', () => { g.state.dawnCap = { d: 'bad', msg: 1, bless: '' }; g.ui.tab = 'home'; g.closeOtherPanels(); }, 20);
  return out;
}
const screens = [[320,568,20,568],[375,667,20,667],[375,812,44,778],[414,736,44,736],[360,640,20,640],[320,568,0,568]];
let bad = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  for (const k of Object.keys(r)) {
    const v = r[k];
    if (v.errs) { bad++; console.log('FAIL ' + w + 'x' + h + ' ' + k + ' errs=' + v.errs); }
  }
}
if (bad) { console.log('ROUND54 SCREENS FAIL: ' + bad); process.exit(2); }
console.log('ROUND54 SCREENS OK ' + (screens.length) + ' sizes');
