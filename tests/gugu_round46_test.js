// Round-46: 分享友好化（首页「晒这一刻」轻入口 + 晒一晒「今日推荐」头）回归
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const srcText = src;

function makeCtx() {
  const noop = function () {};
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  return new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
}

let bad = 0;
function assert(cond, msg) { if (!cond) { bad++; console.log('FAIL:', msg); } }

function boot(opts) {
  const store = (opts && opts.store) || {};
  let frameCb = null;
  let errs = 0;
  const th = { start: [], move: [], end: [] };
  let nowMs = (opts && opts.nowMs) ? opts.nowMs : 1000000;
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: (fn) => { return 1; },
    clearTimeout: () => {}, setInterval: () => 1,
    console: { error: (e) => { errs++; console.log('ERR', e && e.message); }, log: () => {} },
    Date: Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent, unescape, escape,
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
      getStorageSync: (k) => store[k],
      setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://m.png' }),
      showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: (fn) => { th.start.push(fn); }, onTouchMove: (fn) => { th.move.push(fn); }, onTouchEnd: (fn) => { th.end.push(fn); },
      setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: () => {},
      vibrateShort: () => {}, createWebAudioContext: () => null
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(srcText, g, { filename: 'game.js' });
  function stepFrame(ms) {
    if (typeof ms === 'number') nowMs += ms;
    if (frameCb) { const cb = frameCb; frameCb = null; cb(nowMs); }
  }
  function fire(arr, ev) { arr.forEach(function (f) { f(ev); }); }
  return { g, th, stepFrame, fire, errs: () => errs, store };
}

// ---------- 1. shareThisMoment: doShare('moment') extra 链 ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  g.closeOtherPanels();
  const captured = [];
  g.doShare = function (kind, extra) { captured.push({ kind: kind, extra: extra || {} }); };
  g.shareThisMoment();
  assert(captured.length === 1 && captured[0].kind === 'moment', 'T1 doShare called with moment');
  var ex = captured[0].extra;
  assert(ex.cap && ex.d && typeof ex.e === 'number', 'T1 extra has cap/d/e');
  assert(!ex.a, 'T1 no a when unanswered');
  captured.length = 0;
  g.state.dailyAnswers[g.todayKey()] = '慢慢走路';
  g.shareThisMoment();
  assert(captured.length === 1 && captured[0].extra.a === '慢慢走路', 'T1 a appended when answered');
  assert(captured[0].kind === 'moment', 'T1 still moment kind');
}

// ---------- 2. 首页 timeline chip「晒一晒」存在且打开完整菜单 ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  g.closeOtherPanels();
  h.stepFrame(16);
  const chipHots = (g.hotspots || []).filter(function (x) { return x.h === 18 && x.x === 136; });
  assert(chipHots.length >= 1, 'T2 share chip registered at x=136, got ' + chipHots.length);
  chipHots[0].fn();
  assert(g.ui.panel === 'share', 'T2 chip fn opens full share sheet (round48 tweak), got ' + g.ui.panel);
}

// ---------- 3. chip 不与发呆 chip 重叠（源码坐标断言） ----------
{
  assert(srcText.indexOf("fillRR(28, ty + 34, 104, 18, 9, 'rgba(255,253,249,0.92)', '#EADCC8', 1);") > 0, 'T3 zen chip unchanged at x=28');
  assert(srcText.indexOf("fillRR(136, ty + 34, 104, 18, 9, '#F8E9E1', '#EAD3C8', 1);") > 0, 'T3 share chip at x=136 ty+34');
  assert(srcText.indexOf("text('✈ 晒一晒', 188, ty + 43") > 0, 'T3 chip label now 晒一晒 (opens full sheet)');
  // 28+104=132 <= 136 → 不重叠；136+104=240 < 250（右侧日记 chip 在 ty+10 行）且 chip 底 ty+52 < 圆点行 ty+62
  assert(28 + 104 <= 136, 'T3 no horizontal overlap with zen chip');
  assert(136 + 104 <= 250, 'T3 right edge stays left of diary chip zone');
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  g.closeOtherPanels();
  h.stepFrame(16);
  const zenHots = (g.hotspots || []).filter(function (x) { return x.h === 18 && x.x === 28; });
  const shareHots = (g.hotspots || []).filter(function (x) { return x.h === 18 && x.x === 136; });
  assert(zenHots.length >= 1, 'T3 zen chip still present');
  assert(shareHots.length >= 1, 'T3 share chip present');
  assert(zenHots[0].x + zenHots[0].w <= shareHots[0].x, 'T3 runtime: zen chip does not overlap share chip');
}

// ---------- 4. shareTodayPicks 确定性 + 优先级 + 上限 2 ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  g.closeOtherPanels();
  const td = g.todayKey();
  let p1 = g.shareTodayPicks();
  assert(p1.length === 1 && p1[0].label === '晒这一刻', 'T4 fallback single moment pick, got ' + JSON.stringify(p1.map(function (x) { return x.label; })));
  g.state.dailyAnswers[td] = '答了';
  let p2 = g.shareTodayPicks();
  assert(p2.some(function (x) { return x.label === '今日一问'; }), 'T4 answered -> has 今日一问');
  assert(p2.length <= 2, 'T4 max 2 picks');
  g.state.petCount = 8;
  let p3 = g.shareTodayPicks();
  assert(p3.length === 2 && p3.some(function (x) { return x.label === '✦ 亲近升级'; }) && p3.some(function (x) { return x.label === '今日一问'; }), 'T4 bond+answer -> 2 picks, got ' + JSON.stringify(p3.map(function (x) { return x.label; })));
  let p4 = g.shareTodayPicks();
  assert(JSON.stringify(p3.map(function (x) { return x.label; })) === JSON.stringify(p4.map(function (x) { return x.label; })), 'T4 deterministic same state');
  const labels = p3.map(function (x) { return x.label; });
  assert(new Set(labels).size === labels.length, 'T4 no duplicate labels');
}

// ---------- 5. drawShareSheet 推荐头渲染 + 推荐卡热点可触发 ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  g.closeOtherPanels();
  g.ui.panel = 'share';
  h.stepFrame(50);
  // 真机微调（3c1caed）：推荐卡改 cardW=138 横向排布（「今日推荐」标题右侧），断言放宽为推荐头高度内的暖色卡热点
  const recHots = (g.hotspots || []).filter(function (x) { return x.h === 38 && (x.w === 150 || x.w === 138); });
  assert(recHots.length >= 1, 'T5 recommend card hotspot exists (fallback), got ' + recHots.length);
  let called = 0;
  g.shareThisMoment = function () { called++; };
  recHots[0].fn();
  assert(called === 1, 'T5 recommend card fn calls fallback action');
  assert(srcText.indexOf('var recH = recPicks.length ? 56 : 0;') > 0, 'T5 recH 56 in source');
  assert(srcText.indexOf('var gridTop = y0 + 60 + recH;') > 0, 'T5 gridTop = y0+60+recH in source');
  assert(srcText.indexOf('var gridH = sheetH - 60 - recH - footerH;') > 0, 'T5 gridH shrinks by recH in source');
}

// ---------- 6. 晒一晒 groups 仍 40 项 ----------
{
  const iSheet = srcText.indexOf('function drawShareSheet');
  const iRec = srcText.indexOf('var recPicks = shareTodayPicks();', iSheet);
  const seg = srcText.slice(iSheet, iRec);
  const labelCount = (seg.match(/\{ label:/g) || []).length;
  assert(labelCount === 40, 'T6 share sheet still 40 opts, got ' + labelCount);
}

// ---------- 6b. 底部拇指区「分享给朋友」按钮（长屏渐进增强：by+220<H-navH 才画） ----------
{
  // 源码契约：按钮源码锚点 + 短屏逐级隐藏 gate + 行为（openShareSheet → panel='share'）
  assert(srcText.indexOf("drawButton(16, by + 182, 165, 30, '\u2708 \u5206\u4eab\u7ed9\u670b\u53cb'") > 0, 'T6b bottom share button source anchor at by+182 x=16');
  assert(srcText.indexOf('if (by + 220 < H - navH) {') > 0, 'T6b tall-screen gate on bottom row');
  // 行为：openShareSheet 直接打开完整菜单（按钮 fn 即它）
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  g.closeOtherPanels();
  g.openShareSheet();
  assert(g.ui.panel === 'share', 'T6b openShareSheet opens full sheet, got ' + g.ui.panel);
  // 几何：by+220 需 H-navH；cardH 上限 286 使 by≈516，故 812 屏(H-navH=664)隐藏、Pro Max 级(>884)才显示——
  // 这是刻意渐进增强：常态由顶部 chip(始终可见) 覆盖，长屏额外送一枚拇指区入口。
  assert(srcText.indexOf('var cardH = Math.min(286, Math.max(220, H - 410));') > 0, 'T6b cardH cap 286 acknowledged (by≈516 fixed)');
}

// ---------- 7. 零新存档字段 + 零新分享 kind + snapshot 无新字段 ----------
{
  assert(srcText.indexOf('shareEntry:') < 0 && srcText.indexOf('sharePicks:') < 0, 'T7 no new state fields');
  assert(srcText.indexOf("kind === 'moment'") > 0, 'T7 moment kind exists');
  const iSnap = srcText.indexOf('function todaySnapshot');
  const snapSeg = srcText.slice(iSnap, iSnap + 1500);
  assert(snapSeg.indexOf('sharePick') < 0, 'T7 snapshot has no sharePick field');
}

// ---------- 8. 新函数 ES5 合规 ----------
{
  const i1 = srcText.indexOf('function shareThisMoment');
  const i2 = srcText.indexOf('function shareTodayPicks');
  const seg1 = srcText.slice(i1, i1 + 700);
  const seg2 = srcText.slice(i2, i2 + 1800);
  assert(!/\b(let|const)\s/.test(seg1) && !/\b(let|const)\s/.test(seg2), 'T8 no let/const in new functions');
  assert(seg1.indexOf('=>') < 0 && seg2.indexOf('=>') < 0, 'T8 no arrow fns');
  assert(seg1.indexOf('`') < 0 && seg2.indexOf('`') < 0, 'T8 no template literals');
}

if (bad === 0) console.log('ROUND46 TESTS OK');
else console.log('ROUND46 TESTS FAILED ' + bad);
process.exit(bad ? 1 : 0);
