// Round-47: 纯派生羁绊组 —— 关系时间线 + 心情曲线 + 成长对比照（零新存档 / 零新分享 kind）
// 断言：lifeBookActivity 12 项派生 / drawLifeBookPanel 顶部曲线渲染 / timelineEntries 派生（相遇/owned/天气/节气/挑战/相伴档位 + 升序 + 上限 60 + 去重）
//       openTimelinePanel + drawTimelinePanel 渲染 + 滚动 clamp + 入口按钮 / growthComparePairs（跨 30 天命中/不足空/多 cap 取 gap 最大）
//       drawLastYearPanel 对比照视图切换 / 契约：晒 39 不变 / 零新存档 / 零新分享 kind / todaySnapshot 无新字段 / ES5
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
  ['beginPath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'ellipse', 'rect', 'clip', 'closePath', 'fill', 'stroke', 'fillRect', 'clearRect', 'save', 'restore', 'translate', 'rotate', 'scale', 'setTransform', 'quadraticCurveTo', 'bezierCurveTo', 'fillText', 'strokeText', 'drawImage', 'setLineDash', 'strokeRect'].forEach(n => ctx[n] = noop);
  return new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
}

let bad = 0;
function assert(cond, msg) { if (!cond) { bad++; console.log('FAIL:', msg); } }

function boot(opts) {
  const store = (opts && opts.store) || {};
  let frameCb = null;
  let errs = 0;
  const th = { start: [], move: [], end: [] };
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: (fn) => { if (fn) fn(); return 1; }, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    Math, Date, JSON, Object, Array, String, Number, Boolean, RegExp, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent, unescape, escape,
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
      getStorageSync: (k) => store[k],
      setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://m.png' }),
      showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: (fn) => { th.start.push(fn); }, onTouchMove: (fn) => { th.move.push(fn); }, onTouchEnd: (fn) => { th.end.push(fn); },
      setUserCloudStorage: (o) => { if (o && o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o && o.success) o.success(); },
      showShareImageMenu: (o) => { if (o && o.success) o.success(); }, shareAppMessage: () => {},
      vibrateShort: () => {}, createWebAudioContext: () => null
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(srcText, g, { filename: 'game.js' });
  function stepFrame() { if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); } }
  function fire(arr, ev) { arr.forEach(function (f) { f(ev); }); }
  return { g, th, stepFrame, fire, errs: () => errs };
}

// ---------- T1 lifeBookActivity 12 项派生 ----------
{
  const h = boot();
  const g = h.g;
  const act = g.lifeBookActivity();
  assert(Array.isArray(act) && act.length === 12, 'T1 lifeBookActivity returns 12, got ' + (act && act.length));
  assert(act[0].state === 'today', 'T1 first row state=today, got ' + act[0].state);
  for (let i = 0; i < act.length; i++) {
    assert(typeof act[i].day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(act[i].day), 'T1 row ' + i + ' day format');
    assert(typeof act[i].total === 'number' && act[i].total >= 0, 'T1 row ' + i + ' total non-negative');
    assert(['today', 'active', 'quiet'].indexOf(act[i].state) >= 0, 'T1 row ' + i + ' state valid');
  }
  // 注入 dailyStats 让 total 非 0
  g.state.dailyStats = g.state.dailyStats || {};
  g.state.dailyStats[g.todayKey()] = { pets: 5, notes: 2, draws: 1 };
  const act2 = g.lifeBookActivity();
  assert(act2[0].total === 8, 'T1 today total = pets+notes+photos+draws = 8, got ' + act2[0].total);
}

// ---------- T2 drawLifeBookPanel 顶部曲线渲染 ----------
{
  const h = boot();
  const g = h.g;
  g.openLifeBookPanel();
  h.stepFrame();
  // 无活动：全 0，竖条应仍画 12 根（2px 矮条）
  let fills = 0;
  const origFillRR = g.fillRR;
  // 临时 hook fillRR 计数窄竖条（w=18 在曲线区）
  g.fillRR = function (x, y, w, h, r) {
    if (w === 18 && h >= 2 && h <= 20) fills++;
    return origFillRR.apply(this, arguments);
  };
  g.drawLifeBookPanel(1.0);
  g.fillRR = origFillRR;
  assert(fills === 12, 'T2 12 activity bars rendered, got ' + fills);
  // 注入活动，today 条用 C.pink（通过 fillRR 第 5 参颜色断言）
  g.state.dailyStats = {};
  g.state.dailyStats[g.todayKey()] = { pets: 10, notes: 0, draws: 0 };
  g.closeOtherPanels();
  g.openLifeBookPanel();
  h.stepFrame();
  let pinkBars = 0;
  g.fillRR = function (x, y, w, h, r, col) {
    if (w === 18 && h > 2 && col === g.C.pink) pinkBars++;
  };
  g.drawLifeBookPanel(1.0);
  g.fillRR = origFillRR;
  assert(pinkBars === 1, 'T2 today bar uses C.pink, got ' + pinkBars);
  assert(h.errs() === 0, 'T2 no render error');
}

// ---------- T3 timelineEntries 派生 ----------
{
  const h = boot();
  const g = h.g;
  g.state.firstDay = '2026-09-01';
  g.state.owned = [{ cap: 'red', day: '2026-09-01' }, { cap: 'blue', day: '2026-09-05' }];
  g.state.weatherSeen = { rain: { d: '2026-09-03', n: 1 }, fog: { d: '2026-10-01', n: 1 } };
  g.state.termStamps = ['12-21'];
  g.state.challengeDays = ['2026-09-10', '2026-09-11', '2026-09-12', '2026-09-13', '2026-09-14', '2026-09-15', '2026-09-16'];
  const te = g.timelineEntries();
  assert(te.length > 0, 'T3 timelineEntries non-empty');
  // 相遇第一天
  const meet = te.find(e => e.title === '相遇的第一天');
  assert(meet && meet.date === '2026-09-01', 'T3 first day entry, got ' + (meet && meet.date));
  // owned 每只在
  const red = te.find(e => e.title.indexOf('莓果菇') >= 0 || e.title.indexOf('红') >= 0 || e.cap === 'red');
  assert(red, 'T3 red cap entry exists');
  const blue = te.find(e => e.cap === 'blue' && e.kind === 'meet');
  assert(blue, 'T3 blue cap entry exists');
  // 天气
  const rain = te.find(e => e.title === '第一次小雨');
  assert(rain && rain.date === '2026-09-03', 'T3 first rain entry, got ' + (rain && rain.date));
  // 节气
  const term = te.find(e => e.kind === 'term');
  assert(term, 'T3 term entry exists');
  // 挑战 3 天档
  const ch3 = te.find(e => e.title === '连续挑战 3 天');
  assert(ch3, 'T3 challenge 3-day milestone');
  // 相伴 7 天（firstDay 2026-09-01，9-07 满 7 天）
  const bond7 = te.find(e => e.title === '相伴 7 天');
  assert(bond7 && bond7.date === '2026-09-07', 'T3 bond 7-day, got ' + (bond7 && bond7.date));
  // 升序
  let sorted = true;
  for (let i = 1; i < te.length; i++) if (te[i].date < te[i - 1].date) { sorted = false; break; }
  assert(sorted, 'T3 entries sorted ascending');
  // 上限 60
  g.state.termStamps = [];
  const many = [];
  for (let i = 0; i < 100; i++) many.push('2026-09-' + (i < 9 ? '0' : '') + (i + 1 < 100 ? i + 1 : 99));
  // 用 daySnaps 造大量不同 date 来测试上限
  g.state.daySnaps = [];
  for (let i = 0; i < 80; i++) g.state.daySnaps.push({ d: '2026-0' + (i % 9 + 1) + '-0' + ((i % 28) + 1), c: 'red', n: i });
  const te2 = g.timelineEntries();
  assert(te2.length <= 60, 'T3 capped at 60, got ' + te2.length);
}

// ---------- T4 openTimelinePanel + drawTimelinePanel ----------
{
  const h = boot();
  const g = h.g;
  g.state.firstDay = '2026-09-01';
  g.state.owned = [{ cap: 'red', day: '2026-09-01' }];
  g.openTimelinePanel();
  assert(g.ui.panel === 'timeline', 'T4 panel=timeline, got ' + g.ui.panel);
  h.stepFrame();
  g.drawTimelinePanel(1.0);
  assert(h.errs() === 0, 'T4 drawTimelinePanel no error');
  // 滚动 clamp
  assert(typeof g.ui.timelineScroll === 'number', 'T4 timelineScroll is number');
  g.ui.timelineScroll = 99999;
  g.drawTimelinePanel(1.0);
  assert(g.ui.timelineScroll <= 1000, 'T4 timelineScroll clamped, got ' + g.ui.timelineScroll);
  // 入口按钮：在 drawLifeBookPanel 里
  g.closeOtherPanels();
  g.openLifeBookPanel();
  h.stepFrame();
  // 找「我们的故事」按钮热点（x≈190 w≈96）
  const hs = g.hotspots || [];
  const storyHot = hs.find(x => x.x >= 185 && x.x <= 195 && x.w >= 90 && x.w <= 100);
  assert(storyHot, 'T4 story entry button exists');
  // 不与晒我们的日子（x≈44 w≈138）重叠
  const shareHot = hs.find(x => x.x >= 40 && x.x <= 50 && x.w >= 130 && x.w <= 145);
  if (storyHot && shareHot) {
    assert(storyHot.x >= shareHot.x + shareHot.w, 'T4 story button right of share button');
  }
}

// ---------- T5 growthComparePairs ----------
{
  const h = boot();
  const g = h.g;
  const td = g.todayKey();
  // 同 cap 跨 30 天 → 命中
  g.state.daySnaps = [
    { d: g.addDays(td, -100), c: 'red', n: 1 },
    { d: g.addDays(td, -30), c: 'red', n: 2 }
  ];
  let pairs = g.growthComparePairs(td);
  assert(pairs.length === 1, 'T5 one pair for red 70-day span, got ' + pairs.length);
  assert(pairs[0].cap === 'red', 'T5 pair cap=red');
  assert(pairs[0].gap === 70, 'T5 gap=70, got ' + pairs[0].gap);
  // 不足 30 天 → 空
  g.state.daySnaps = [
    { d: g.addDays(td, -10), c: 'red', n: 1 },
    { d: g.addDays(td, -5), c: 'red', n: 2 }
  ];
  pairs = g.growthComparePairs(td);
  assert(pairs.length === 0, 'T5 under 30 days empty, got ' + pairs.length);
  // 多 cap 取 gap 最大
  g.state.daySnaps = [
    { d: g.addDays(td, -100), c: 'red', n: 1 },
    { d: g.addDays(td, -30), c: 'red', n: 2 },
    { d: g.addDays(td, -80), c: 'blue', n: 1 },
    { d: g.addDays(td, -40), c: 'blue', n: 2 }
  ];
  pairs = g.growthComparePairs(td);
  assert(pairs.length === 2, 'T5 two caps two pairs (both >=30), got ' + pairs.length);
  assert(pairs[0].gap >= pairs[1].gap, 'T5 pairs sorted by gap desc, got ' + pairs[0].gap + ' vs ' + pairs[1].gap);
  // 上限 3
  g.state.daySnaps = [];
  for (let i = 0; i < 5; i++) {
    g.state.daySnaps.push({ d: g.addDays(td, -100 - i * 10), c: 'cap' + i, n: 1 });
    g.state.daySnaps.push({ d: g.addDays(td, -30), c: 'cap' + i, n: 2 });
  }
  pairs = g.growthComparePairs(td);
  assert(pairs.length === 3, 'T5 capped at 3 pairs, got ' + pairs.length);
}

// ---------- T6 drawLastYearPanel 对比照视图切换 ----------
{
  const h = boot();
  const g = h.g;
  const td = g.todayKey();
  // 造 lastYearSnap 命中（30 天前的快照）+ daySnaps 同 cap 跨 30 天
  g.state.firstDay = g.addDays(td, -200);
  g.state.daySnaps = [
    { d: g.addDays(td, -100), c: 'red', n: 1 },
    { d: g.addDays(td, -30), c: 'red', n: 5 },
    { d: g.addDays(td, -30), c: g.state.active || 'blue', n: 3 }  // lastYearSnap 命中
  ];
  g.openLastYearPanel();
  h.stepFrame();
  g.drawLastYearPanel(1.0);
  assert(h.errs() === 0, 'T6 drawLastYearPanel no error');
  assert(g.ui.timelineCompare === false, 'T6 timelineCompare defaults false');
  // 找「看看它长开了」按钮热点（cardY+cardH-88 那枚，h=26；晒这一天是 h=30 在 cardY+cardH-56）
  const hs = g.hotspots || [];
  const growBtn = hs.find(x => x.x >= 40 && x.x <= 50 && x.h >= 24 && x.h <= 28);
  // 模拟点击切换
  if (growBtn) {
    growBtn.fn();
    assert(g.ui.timelineCompare === true, 'T6 toggle to true');
  }
  // 对比照视图渲染
  g.drawLastYearPanel(1.0);
  assert(h.errs() === 0, 'T6 compare view render no error');
  // 切回
  if (growBtn) {
    growBtn.fn();
    assert(g.ui.timelineCompare === false, 'T6 toggle back to false');
  }
}

// ---------- T7 契约：晒 39 / 零新存档 / 零新分享 kind / todaySnapshot / ES5 ----------
{
  // 晒一晒 39 项
  const m = srcText.match(/var groups = \[/);
  assert(m, 'T7 share sheet opts array found in source');
  const after = srcText.slice(m.index);
  const gridIdx = after.indexOf('var gridTop');
  const seg = after.slice(0, gridIdx > 0 ? gridIdx : 2000);
  const optsCount = (seg.match(/fn: function/g) || []).length;
  assert(optsCount === 40, 'T7 share sheet still 40 entries, got ' + optsCount);
  // 零新存档字段：state defaults 里不应有 timelineScroll/timelineCompare
  const stateBlock = srcText.slice(srcText.indexOf('var state ='), srcText.indexOf('var saveLoadedFresh'));
  assert(stateBlock.indexOf('timelineScroll') < 0, 'T7 timelineScroll NOT in state defaults');
  assert(stateBlock.indexOf('timelineCompare') < 0, 'T7 timelineCompare NOT in state defaults');
  assert(stateBlock.indexOf('lifeBookActivity') < 0, 'T7 no lifeBookActivity in state');
  // 零新分享 kind：不碰 shareTitle/shareCardSpec 新 scene
  const newScene = srcText.match(/scene:\s*'timeline'|scene:\s*'compare'|kind:\s*'timeline'/);
  assert(!newScene, 'T7 no new timeline/compare share kind');
  // todaySnapshot 无新字段
  const snapBlock = srcText.slice(srcText.indexOf('function todaySnapshot'), srcText.indexOf('function todaySnapshot') + 800);
  assert(snapBlock.indexOf('timeline') < 0, 'T7 todaySnapshot no timeline field');
  // ES5 audit
  try {
    require('child_process').execFileSync('/opt/node-v24.11.1-linux-x64/bin/node', [path.join(__dirname, 'gugu_es5_audit.js'), ROOT], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    assert(true, 'T7 ES5 audit');
  } catch (e) {
    assert(false, 'T7 ES5 audit failed: ' + (e.stderr || e.message));
  }
}

if (bad === 0) console.log('ROUND47 TESTS OK');
else console.log('ROUND47 TESTS FAILED: ' + bad);
process.exit(bad ? 1 : 0);
