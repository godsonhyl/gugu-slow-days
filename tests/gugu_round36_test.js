// Round-36: 低打扰温柔提醒（久坐时小菇轻劝歇一会儿）回归
// 断言：BREAK_LINES 表 / 常量 / ui.sess* 声明与初值 /
//       互动累计到阈值只劝一次 / 静置 5 分钟重置可再劝 / 确定性台词 /
//       源码契约（无新 state、晒 39、frame 独立块、不泄漏 todaySnapshot）/ 渲染无错 / 分享卡回归
// 注：game.js 模块尾部有 boot 帧 frame()，会同步跑一帧把 sessLastTotals 从 null 初始化为当日统计和，
//     所以 boot 后读到的是数字而非 null —— 这是设计内行为，断言按真实生命周期写。
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const _dataJs = fs.readFileSync(path.join(ROOT, "src", "data.js"), "utf8");
const srcText = src + "\n" + _dataJs; // 拆分后表在 src/data.js，扫描用拼接源

function makeCtx() {
  const noop = function () {};
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => noop };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  return new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
}

let bad = 0;
function assert(cond, msg) { if (!cond) { bad++; console.log('FAIL:', msg); } }

function boot(opts) {
  const store = (opts && opts.store) || {};
  let frameCb = null;
  let errs = 0;
  let toastMsgs = [];
  const th = { start: [], move: [], end: [] };
  const tempCalls = [];
  const shareCalls = [];
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
      getStorageSync: (k) => store[k],
      setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { tempCalls.push(o || {}); return 'tmp://card.png'; } }),
      showModal: () => {}, showToast: (o) => { const m = (o && o.title) ? o.title : (typeof o === 'string' ? o : ''); if (m) toastMsgs.push(m); }, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: (fn) => { th.start.push(fn); }, onTouchMove: (fn) => { th.move.push(fn); }, onTouchEnd: (fn) => { th.end.push(fn); },
      setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: (o) => { shareCalls.push(o); },
      vibrateShort: () => {}, createWebAudioContext: () => null
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(srcText, g, { filename: 'game.js' });
  function stepFrame() { if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); } }
  function fire(arr, ev) { arr.forEach(function (f) { f(ev); }); }
  return { g, th, stepFrame, fire, errs: () => errs, shareCalls, tempCalls, store, toastMsgs: () => toastMsgs };
}

// 计数：轻劝可能落在 ui.toast（上一帧值）或 showToast 回调里，统一从两个来源找 BREAK_LINES
function nudgeCount(h, g) {
  var n = 0;
  var msgs = h.toastMsgs();
  for (var i = 0; i < msgs.length; i++) if (g.BREAK_LINES.indexOf(msgs[i]) >= 0) n++;
  if (typeof g.ui.toast === 'string' && g.BREAK_LINES.indexOf(g.ui.toast) >= 0) n++;
  return n;
}

// ---------- T1. 表与常量 ----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.BREAK_LINES) && g.BREAK_LINES.length >= 6, 'T1 BREAK_LINES array >=6, got ' + (g.BREAK_LINES && g.BREAK_LINES.length));
  for (var i = 0; i < g.BREAK_LINES.length; i++) {
    assert(typeof g.BREAK_LINES[i] === 'string' && g.BREAK_LINES[i].length <= 18, 'T1 line len <=18 #' + i + ': ' + g.BREAK_LINES[i].length);
  }
  assert(g.SESS_IDLE_RESET === 300, 'T1 SESS_IDLE_RESET=300, got ' + g.SESS_IDLE_RESET);
  assert(g.SESS_BREAK_THRESHOLD === 40, 'T1 SESS_BREAK_THRESHOLD=40, got ' + g.SESS_BREAK_THRESHOLD);
}

// ---------- T2. ui.sess* 声明与初值 ----------
{
  const h = boot();
  const g = h.g;
  // 源码声明：null 初值（首帧前）
  assert(/sessLastTotals:\s*null/.test(srcText), 'T2 declared sessLastTotals: null');
  assert(/sessActs:\s*0/.test(srcText), 'T2 declared sessActs: 0');
  assert(/sessBreakTold:\s*false/.test(srcText), 'T2 declared sessBreakTold: false');
  // boot 后（模块尾 boot 帧已跑）：字段存在，计数从 0 开始、未劝过、初始化为数字
  assert(typeof g.ui.sessActs === 'number' && g.ui.sessActs === 0, 'T2 sessActs=0 after boot, got ' + g.ui.sessActs);
  assert(typeof g.ui.sessLastTotals === 'number', 'T2 sessLastTotals number after boot frame, got ' + typeof g.ui.sessLastTotals);
  assert(typeof g.ui.sessLastActive === 'number', 'T2 sessLastActive number, got ' + typeof g.ui.sessLastActive);
  assert(g.ui.sessBreakTold === false, 'T2 sessBreakTold=false after boot, got ' + g.ui.sessBreakTold);
  assert(nudgeCount(h, g) === 0, 'T2 boot itself does not nudge, got ' + nudgeCount(h, g));
}

// ---------- T3. 互动累计、阈值前不劝 ----------
{
  const h = boot();
  const g = h.g;
  g.ui.tab = 'home';
  g.closeOtherPanels();
  const td = g.todayKey();
  g.state.dailyStats[td] = g.state.dailyStats[td] || {};
  g.state.dailyStats[td].pets = 0;
  const baseTotals = g.ui.sessLastTotals; // boot 帧记录的当日统计和
  h.stepFrame();
  // 加 10 个互动 → 下一帧累计
  g.state.dailyStats[td].pets = (g.state.dailyStats[td].pets || 0) + 10;
  h.stepFrame();
  assert(g.ui.sessActs === 10, 'T3 sessActs=10 after bump, got ' + g.ui.sessActs);
  assert(g.ui.sessLastTotals === baseTotals + 10, 'T3 sessLastTotals tracks, got ' + g.ui.sessLastTotals + ' expect ' + (baseTotals + 10));
  assert(g.ui.sessLastActive > 0, 'T3 sessLastActive updated >0, got ' + g.ui.sessLastActive);
  assert(nudgeCount(h, g) === 0, 'T3 no nudge below threshold, got ' + nudgeCount(h, g));
}

// ---------- T4. 跨阈值只劝一次 ----------
{
  const h = boot();
  const g = h.g;
  g.ui.tab = 'home';
  g.closeOtherPanels();
  const td = g.todayKey();
  g.state.dailyStats[td] = g.state.dailyStats[td] || {};
  g.state.dailyStats[td].pets = 0;
  h.stepFrame();
  // 分帧累计到 40
  for (var k = 0; k < 4; k++) { g.state.dailyStats[td].pets += 10; h.stepFrame(); }
  assert(g.ui.sessActs >= 40, 'T4 sessActs>=40, got ' + g.ui.sessActs);
  assert(g.ui.sessBreakTold === true, 'T4 sessBreakTold=true, got ' + g.ui.sessBreakTold);
  assert(nudgeCount(h, g) === 1, 'T4 exactly one nudge, got ' + nudgeCount(h, g));
  // 继续互动不再劝
  g.state.dailyStats[td].pets += 20;
  h.stepFrame();
  assert(nudgeCount(h, g) === 1, 'T4 no second nudge while told, got ' + nudgeCount(h, g));
}

// ---------- T5. 静置超 5 分钟重置、可再劝 ----------
{
  const h = boot();
  const g = h.g;
  g.ui.tab = 'home';
  g.closeOtherPanels();
  const td = g.todayKey();
  g.state.dailyStats[td] = g.state.dailyStats[td] || {};
  g.state.dailyStats[td].pets = 0;
  h.stepFrame();
  for (var k = 0; k < 4; k++) { g.state.dailyStats[td].pets += 10; h.stepFrame(); }
  assert(nudgeCount(h, g) === 1, 'T5 first nudge fired, got ' + nudgeCount(h, g));
  assert(g.ui.sessBreakTold === true, 'T5 told before idle');
  // 模拟静置：把 sessLastActive 往前拨 > 300s，再走一帧（无新互动）
  g.ui.sessLastActive = g.anim.t - 301;
  h.stepFrame();
  assert(g.ui.sessActs === 0, 'T5 sessActs reset to 0 after idle, got ' + g.ui.sessActs);
  assert(g.ui.sessBreakTold === false, 'T5 sessBreakTold reset to false, got ' + g.ui.sessBreakTold);
  // 未满静置阈值时不重置（兜底断言：一动一静不误清）
  g.state.dailyStats[td].pets += 5;
  h.stepFrame();
  assert(g.ui.sessActs === 5, 'T5 activity resumes counting from 0, got ' + g.ui.sessActs);
  // 再次累计到阈值可以再劝（注意 nudgeCount 含 ui.toast 上一帧残留，先清掉再比较增量）
  g.ui.toast = ''; g.ui.toastTimer = 0;
  for (var j = 0; j < 4; j++) { g.state.dailyStats[td].pets += 10; h.stepFrame(); }
  assert(g.ui.sessBreakTold === true, 'T5 second told after re-accumulate, got ' + g.ui.sessBreakTold);
  var secondNudge = (function () {
    var msgs = h.toastMsgs();
    var found = 0;
    for (var i = 0; i < msgs.length; i++) if (g.BREAK_LINES.indexOf(msgs[i]) >= 0) found++;
    // toastMsgs 理论上仍可能捕获不到（wx.showToast 不走），主要看 ui.toast 是否换成另一条 BREAK_LINE
    return found + (typeof g.ui.toast === 'string' && g.BREAK_LINES.indexOf(g.ui.toast) >= 0 && msgs.indexOf(g.ui.toast) < 0 ? 1 : 0);
  })();
  assert(secondNudge >= 1, 'T5 second nudge after reset appears (ui.toast=' + JSON.stringify(g.ui.toast) + ')');
}

// ---------- T6. 源码契约 ----------
{
  assert(srcText.indexOf('var BREAK_LINES = [') >= 0, 'T6 BREAK_LINES table present');
  assert(srcText.indexOf('SESS_BREAK_THRESHOLD') >= 0, 'T6 SESS_BREAK_THRESHOLD present');
  assert(srcText.indexOf('sessBreakTold') >= 0, 'T6 sessBreakTold referenced');
  assert(srcText.indexOf("BREAK_LINES[hashStr('break|'") >= 0, 'T6 BREAK_LINES[hashStr(break|...) present');
  // 无新 state 字段：state defaults 里不应出现 sess
  const sIdx = srcText.indexOf('var state = {');
  const eIdx = srcText.indexOf('\n};', sIdx);
  assert(sIdx >= 0 && eIdx > sIdx, 'T6 state defaults region found');
  if (sIdx >= 0 && eIdx > sIdx) {
    const stateSrc = srcText.slice(sIdx, eIdx);
    assert(stateSrc.indexOf('sess') < 0, 'T6 no sess* in state defaults');
  }
  // 晒一晒 groups 仍 40
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T6 share sheet opts 40, got ' + count);
  }
  // 无新分享 kind
  assert(srcText.indexOf("scene: 'break'") < 0 && srcText.indexOf("scene:'break'") < 0, 'T6 no new share scene break');
  // todaySnapshot 不含 sess 字段
  const snapIdx = srcText.indexOf('function todaySnapshot()');
  if (snapIdx >= 0) {
    const snapEnd = srcText.indexOf('\n}', snapIdx);
    const snapSrc = srcText.slice(snapIdx, snapEnd);
    assert(snapSrc.indexOf('sess') < 0, 'T6 todaySnapshot no sess fields');
  }
  // frame 块独立：位于绘制 catch 之后、scheduleFrame 之前
  const frameIdx = srcText.indexOf('function frame()');
  const schedIdx = srcText.indexOf('scheduleFrame(frame);', frameIdx);
  const catchIdx = srcText.indexOf('画笔打了个小趔趄', frameIdx);
  const sessIdx = srcText.indexOf('sessBreakTold', frameIdx);
  assert(sessIdx > catchIdx && sessIdx < schedIdx, 'T6 frame block between catch and scheduleFrame, sess=' + sessIdx + ' catch=' + catchIdx + ' sched=' + schedIdx);
  // 独立块：紧跟独有注释标记（不并进任何衰减块）
  assert(srcText.indexOf('低打扰温柔提醒（round 36）：独立新块') >= 0, 'T6 independent block comment present');
}

// ---------- T7. 确定性台词 ----------
{
  const h = boot();
  const g = h.g;
  const td = g.todayKey();
  const expected = g.BREAK_LINES[g.hashStr('break|' + td) % g.BREAK_LINES.length];
  g.ui.tab = 'home'; g.closeOtherPanels();
  g.state.dailyStats[td] = g.state.dailyStats[td] || {};
  g.state.dailyStats[td].pets = 0;
  h.stepFrame();
  for (var k = 0; k < 4; k++) { g.state.dailyStats[td].pets += 10; h.stepFrame(); }
  assert(nudgeCount(h, g) === 1, 'T7 exactly one nudge, got ' + nudgeCount(h, g));
  var got = null;
  var msgs = h.toastMsgs();
  for (var i = 0; i < msgs.length; i++) if (g.BREAK_LINES.indexOf(msgs[i]) >= 0) got = msgs[i];
  if (got === null && typeof g.ui.toast === 'string' && g.BREAK_LINES.indexOf(g.ui.toast) >= 0) got = g.ui.toast;
  assert(got === expected, 'T7 deterministic line, expected "' + expected + '" got ' + JSON.stringify(got));
}

// ---------- T8. 长渲染无错 + 面板穿插 ----------
{
  const h = boot();
  const g = h.g;
  g.ui.tab = 'home'; g.closeOtherPanels();
  const td = g.todayKey();
  g.state.dailyStats[td] = g.state.dailyStats[td] || {};
  g.state.dailyStats[td].pets = 0;
  for (var f = 0; f < 200; f++) {
    if (f % 20 === 0) { g.state.dailyStats[td].pets += 5; }
    h.stepFrame();
  }
  assert(h.errs() === 0, 'T8 200 frames home no error, errs=' + h.errs());
  g.openShopPanel(); for (var s = 0; s < 5; s++) h.stepFrame(); assert(h.errs() === 0, 'T8 shop no error, errs=' + h.errs());
  g.closeOtherPanels(); g.openNightPanel(); for (var n = 0; n < 5; n++) h.stepFrame(); assert(h.errs() === 0, 'T8 night no error, errs=' + h.errs());
  g.closeOtherPanels(); g.openDiaryPanel(); for (var d = 0; d < 5; d++) h.stepFrame(); assert(h.errs() === 0, 'T8 diary no error, errs=' + h.errs());
  g.closeOtherPanels();
}

// ---------- T9. doShare('daily') 回归 ----------
{
  const h = boot();
  const g = h.g;
  h.tempCalls.length = 0;
  g.doShare('daily');
  assert(h.tempCalls.length === 1 && h.tempCalls[0].width === 500, 'T9 daily share card 500w, got ' + h.tempCalls.length);
  const qrq = g.qrShareQuery('daily', {}, g.shareQuery('daily', {}));
  assert(qrq.length <= 96, 'T9 qr <=96, got ' + qrq.length);
  const enc = g.qrEncode(qrq);
  assert(enc && enc.version <= 5, 'T9 qr version <=5, got ' + (enc && enc.version));
}

if (bad) { console.log('ROUND36 FAILURES: ' + bad); process.exit(2); }
console.log('ROUND36 TESTS OK');
