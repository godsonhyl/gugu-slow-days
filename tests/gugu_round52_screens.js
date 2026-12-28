// Round-52 screens: 多轮碎聊 —— 便签面板带 thread + 追问面板 + followUp 面板，跨 6 尺寸 errs=0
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
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    Date: (function () {
      var RealDate = Date;
      var _fakeNow = new RealDate(2026, 11, 28, 10, 0, 0).getTime();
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
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: () => {}, vibrateShort: () => {}, createWebAudioContext: () => null,
      request: undefined
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(src, g, { filename: 'game.js' });
  function stepFrame(t) {
    while (frameCb) {
      const cur = g.Date.now();
      const need = (t === undefined ? cur + 16 : t) - cur;
      if (need <= 0) { const cb = frameCb; frameCb = null; cb(cur); return; }
      const stepMs = Math.min(100, need);
      const next = cur + stepMs;
      const cb = frameCb; frameCb = null;
      g.Date.setFakeNow(next);
      cb(next);
    }
  }
  const out = {};
  function stepFor(ms) {
    var remain = ms;
    while (remain > 0) {
      var chunk = remain > 100 ? 100 : remain;
      g.Date.setFakeNow(g.Date.now() + chunk);
      stepFrame(g.Date.now());
      remain -= chunk;
    }
  }
  function measure(name, setup, frames) {
    g.ui.panel = ''; g.ui.incoming = null; g.ui.milestone = null;
    g.ui.lifted = false; g.ui.liftDrop = null; g.ui.hugGlow = 0; g.ui.petGlow = 0; g.ui.moodBubble = null;
    g.ui.encounterState = null; g.ui.pendingFollowUp = null;
    setup();
    var n = frames || 60;
    for (var i = 0; i < n; i++) { g.Date.setFakeNow(g.Date.now() + 900); stepFrame(g.Date.now()); }
    out[name] = { errs: errs };
  }
  // 1) notes 面板：已回信便签带 thread（一条已答 + 一条未答追问）
  measure('notes_thread', () => {
    g.ui.tab = 'notes'; g.closeOtherPanels();
    g.state.notes = [
      { id: 'n1', day: g.todayKey(), time: '12:00', from: '我', to: '小蓝', text: '今天吃了好吃的', reply: '在呀，分我一口嘛', thread: [{ q: '下次给你带', a: '好好好' }, { q: '什么时候', a: '' }] },
      { id: 'n2', day: g.todayKey(), time: '13:00', from: '我', to: '小蓝', text: '下雨了', reply: '我把伞放门口啦', thread: [] },
      { id: 'n3', day: g.todayKey(), time: '14:00', from: '我', to: '小蓝', text: '还没回的', reply: '' }
    ];
  }, 40);
  // 2) followUp 面板（追问编辑态）
  measure('followUp_panel', () => {
    g.ui.tab = 'notes'; g.closeOtherPanels();
    g.state.notes = [{ id: 'n1', day: g.todayKey(), time: '12:00', from: '我', to: '小蓝', text: '今天有点累', reply: '那就歇歇呀' }];
    g.openFollowUpCompose('n1');
  }, 40);
  // 3) followUp 2 秒延迟到期 → 写回 + pushMoment（AI 关）
  measure('followUp_pending_expire', () => {
    g.ui.tab = 'notes'; g.closeOtherPanels();
    g.state.notes = [{ id: 'n1', day: g.todayKey(), time: '12:00', from: '我', to: '小蓝', text: '你好', reply: '在呀' }];
    g.followUpNote('n1', '再问问');
  }, 40);
  // 4) followUp 2 秒到期：AI 开但无后端也走本地兜底（request=undefined）
  measure('followUp_expire_no_ai', () => {
    g.ui.tab = 'notes'; g.closeOtherPanels();
    g.state.notes = [{ id: 'n1', day: g.todayKey(), time: '12:00', from: '我', to: '小蓝', text: '你好', reply: '在呀' }];
    g.followUpNote('n1', '接着说');
  }, 40);
  // 5) 已答追问再追问（逼近上限 2）
  measure('followUp_second_round', () => {
    g.ui.tab = 'notes'; g.closeOtherPanels();
    g.state.notes = [{ id: 'n1', day: g.todayKey(), time: '12:00', from: '我', to: '小蓝', text: '你好', reply: '在呀', thread: [{ q: 'q1', a: 'a1' }] }];
    g.followUpNote('n1', 'q2 第二轮');
  }, 40);
  // 6) home 基线不受 thread 影响（裸便签 + 带 thread 便签并存）
  measure('home_with_thread_notes', () => {
    g.ui.tab = 'home'; g.closeOtherPanels();
    g.state.notes = [{ id: 'n1', day: g.todayKey(), time: '12:00', from: '我', to: '小蓝', text: 'hi', reply: 'hey', thread: [{ q: 'q', a: 'a' }] }];
  }, 40);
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
if (bad) { console.log('ROUND52 SCREENS FAIL: ' + bad); process.exit(2); }
console.log('ROUND52 SCREENS OK ' + (screens.length) + ' sizes');
