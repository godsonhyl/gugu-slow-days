// Round-30 screens: 多尺寸渲染——已布置 4 件小物（含 lamp/cushion/windchime/teapot）的首页
// hold→sit→walk 两拍 + 面板开关 + 分享卡，全程 console.error 计数 0 + 热点不越屏。
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');

function makeCtx() {
  const noop = function () {};
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  return new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
}

function run(w, h, safeTop, safeBottom) {
  const store = {};
  let frameCb = null;
  let errs = 0;
  let tmpCalls = 0;
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    Date: (function () {
      function GDate(a, b, c, d, e, f, ms) {
        if (a === undefined) return new RealDate(GDate.now());
        return new RealDate(a, b, c, d, e, f, ms);
      }
      var RealDate = Date;
      GDate.now = function () { return _fakeNow; };
      GDate.setFakeNow = function (t) { _fakeNow = t; };
      GDate.parse = RealDate.parse; GDate.UTC = RealDate.UTC; GDate.prototype = RealDate.prototype;
      var _fakeNow = 0;
      return GDate;
    })(),
    Math, JSON, Object, Array, String, Number, Boolean, RegExp, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent, unescape, escape,
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: w, windowHeight: h, safeArea: { top: safeTop, bottom: safeBottom, left: 0, right: w } }),
      getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => { tmpCalls++; return 'tmp://card.png'; } }),
      showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
      setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: () => {}, vibrateShort: () => {}, createWebAudioContext: () => null
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(src, g, { filename: 'game.js' });
  function step(t) {
    while (frameCb) {
      const cur = g.Date.now(); const need = t - cur;
      if (need <= 0) { const cb = frameCb; frameCb = null; cb(cur); return; }
      const s = Math.min(250, need); const nx = cur + s;
      const cb = frameCb; frameCb = null;
      g.Date.setFakeNow(nx); cb(nx);
    }
  }
  // 今日 12-28 处于跨年窗口：boot 帧会弹 nyCountdown 里程碑，直接清掉再采样
  function clearMilestone() {
    if (g.milestoneQueue) g.milestoneQueue.length = 0;
    g.ui.milestone = null;
    if (g.closeOtherPanels && g.ui.panel) g.closeOtherPanels();
  }
  // 布置 4 件小物：lamp（傍晚亮灯）/ cushion（mat 落脚点变成蒲团，它会坐）/ windchime（雨天晃）/ teapot
  g.state.owned = [{ cap: 'red', day: '2026-12-28' }]; g.state.active = 'red'; g.state.coins = 300;
  g.state.decoOwned = ['lamp', 'cushion', 'windchime', 'teapot'];
  g.state.deco = [
    { id: 'lamp', x: 0.32, y: 0.62, r: 0 },
    { id: 'cushion', x: 0.5, y: 0.78, r: 0 },
    { id: 'windchime', x: 0.18, y: 0.12, r: 0 },
    { id: 'teapot', x: 0.72, y: 0.66, r: 0 }
  ];
  const origSI = g.slotIndex;
  const out = {};
  function measure(name, setup) {
    g.ui.panel = ''; g.ui.incoming = null; g.ui.milestone = null; g.ui.lifted = false; g.ui.liftDrop = null; g.ui.hugGlow = 0; g.ui.easterFx = null;
    g.ui.walkState = { fromSpot: null, toSpot: null, t0: 0, phase: 'hold', progress: 0 };
    setup();
    step(2000);
    clearMilestone();
    step(9000); // hold 相推进
    step(10000); // 走位 / 坐上蒲团
    const hs = (g.hotspots || []).filter(x => !(x.x === 0 && x.y === 0 && x.w === 375) && !(x.w === 90 && (x.h === g.navH + g.BOT || x.h === 0)));
    const maxY = Math.max.apply(null, hs.map(x => Math.max(x.y + x.h, 0)).concat([0]));
    out[name] = { maxY: Math.round(maxY), H: Math.round(g.H * 10) / 10, errs };
  }
  // 1) 白天首页 hold→walk 全程（含 4 件反应小物 + sit 变化）
  g.slotIndex = origSI;
  measure('home4decos', () => { g.ui.tab = 'home'; });
  // 2) 强制傍晚时段（lamp 点亮 + lamp/lantern 夜光分支）
  g.slotIndex = function () { return 5; };
  measure('homeEvening', () => { g.ui.tab = 'home'; });
  // 3) 强制深夜 si=6（lamp 常亮 + 夜场景）
  g.slotIndex = function () { return 6; };
  measure('homeNight', () => { g.ui.tab = 'home'; });
  g.slotIndex = origSI;
  // 4) 拎起/抱抱冻结期间（走位不推进、sit 关闭）
  measure('homeLifted', () => { g.ui.tab = 'home'; g.ui.lifted = true; g.ui.liftX = 200; g.ui.liftY = 250; });
  g.ui.lifted = false;
  // 5) 杂货铺布置模式（预览区 4 件 + 拖动/旋转/收起手柄）
  measure('shop4decos', () => { g.ui.tab = 'home'; g.openShopPanel(); });
  // 6) 别的 tab（小物分层只在场景内，blind/notes/album 不受影响）
  measure('tab_notes', () => { g.ui.tab = 'notes'; });
  // 7) 分享卡渲染（DECO_ENV 为 null，不套用联动反应）
  tmpCalls.length = 0;
  const file = g.autoShareCard('daily', {});
  out['sharecard'] = { file: file, tmpCalls: tmpCalls, errs };
  return out;
}
const screens = [[320,568,20,568],[360,640,24,640],[375,667,20,667],[375,812,44,778],[390,844,47,810],[414,896,44,862]];
let bad = 0;
let totalCount = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  totalCount++;
  const hv = r['home4decos'];
  if (!(hv.maxY <= hv.H + 1 && hv.errs === 0)) { bad++; console.log('BAD home4decos', w + 'x' + h, JSON.stringify(hv)); }
  for (const k of ['homeEvening','homeNight','homeLifted']) {
    totalCount++;
    const v = r[k];
    if (!(v.maxY <= v.H + 1 && v.errs === 0)) { bad++; console.log('BAD', k, w + 'x' + h, JSON.stringify(v)); }
  }
  totalCount++; const sv = r['shop4decos'];
  if (!(sv.maxY <= sv.H + 1 && sv.errs === 0)) { bad++; console.log('BAD shop4decos', w + 'x' + h, JSON.stringify(sv)); }
  totalCount++; const nv = r['tab_notes'];
  if (nv.errs !== 0) { bad++; console.log('BAD tab_notes', w + 'x' + h, nv.errs); }
  totalCount++; const cv = r['sharecard'];
  if (!(cv.file === 'tmp://card.png' && cv.tmpCalls === 1 && cv.errs === 0)) { bad++; console.log('BAD sharecard', w + 'x' + h, JSON.stringify(cv)); }
}
console.log(bad ? 'ROUND30 SCREENS FAILED ' + bad + '/' + totalCount : 'ROUND30 SCREENS OK ' + totalCount);
process.exit(bad ? 2 : 0);
