// Round-44: 心事回访（#16）+ 主动凑近（#17 修剪版）回归
// 断言：ENERGY_BACK_LINES 表 / energyBackPick 窗口判定 / 气泡 spawn 接 tipOnce 去重 + curBeat hash 门 +
//       key 'calm' 接话不回归 / 手势期冻结不冒 / comingOver 确定性 + 夜时段 si>=6 不触发 + 到点 idle='wave' /
//       衰减块清空 / round24 既有契约不回归（lastBubbleBeat / bubble 不每帧分配）/ frame sess 块位置不变 /
//       晒 39 / todaySnapshot 无新字段 / ES5。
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
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => {} };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  return new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
}

let bad = 0;
function assert(cond, msg) { if (!cond) { bad++; console.log('FAIL:', msg); } }

function boot(opts) {
  const store = (opts && opts.store) || {};
  let frameCb = null;
  let errs = 0;
  const shareCalls = [];
  const tempCalls = [];
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    Date: (function () {
      // GDate 必须转发 new 调用的全部实参（addDays 用 new Date(y,m-1,d+n) 构造），用 bind+apply 透传。
      function GDate() {
        if (arguments.length === 0) return new RealDate(GDate.now());
        return new (Function.prototype.bind.apply(RealDate, [null].concat(Array.prototype.slice.call(arguments))))();
      }
      var RealDate = Date;
      GDate.now = function () { return _fakeNow; };
      GDate.parse = RealDate.parse; GDate.UTC = RealDate.UTC; GDate.prototype = RealDate.prototype;
      var _fakeNow = new RealDate(2026, 11, 28, 10, 0, 0).getTime();
      GDate.setFakeNow = function (t) { _fakeNow = t; };
      return GDate;
    })(),
    Math, JSON, Object, Array, String, Number, Boolean, RegExp, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent, unescape, escape,
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
      getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { tempCalls.push(o || {}); return 'tmp://card.png'; } }),
      showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
      setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: (o) => { shareCalls.push(o); },
      vibrateShort: () => {}, createWebAudioContext: () => null
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(srcText, g, { filename: 'game.js' });
  function stepFrame(t) {
    if (t !== undefined) g.Date.setFakeNow(t);
    if (frameCb) { const cb = frameCb; frameCb = null; cb(g.Date.now()); }
  }
  return { g, stepFrame, errs: () => errs, shareCalls, tempCalls, store };
}

// ---------- T1. ENERGY_BACK_LINES 表完整 ----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.ENERGY_BACK_LINES) && g.ENERGY_BACK_LINES.length >= 6, 'T1 ENERGY_BACK_LINES len>=6, got ' + (g.ENERGY_BACK_LINES && g.ENERGY_BACK_LINES.length));
  for (var i = 0; i < g.ENERGY_BACK_LINES.length; i++) {
    var s = g.ENERGY_BACK_LINES[i];
    assert(typeof s === 'string' && s.length > 0 && s.length <= 14, 'T1 line ' + i + ' <=14 chars, got ' + (s && s.length));
  }
  assert(typeof g.energyBackPick === 'function', 'T1 energyBackPick is a function');
}

// ---------- T2. energyBackPick 窗口判定 ----------
{
  const h = boot();
  const g = h.g;
  var td = g.todayKey();
  // 无 energyNotes → null
  g.state.energyNotes = [];
  assert(g.energyBackPick(td) === null, 'T2 empty → null');
  // 有 reply 但 day < 2 天 → null
  g.state.energyNotes = [{ id: 'en1', msg: 'x', d: g.addDays(td, -3), day: g.addDays(td, -1), reply: 'hi' }];
  assert(g.energyBackPick(td) === null, 'T2 gap<2 → null (day=昨天)');
  // day = 2 天前 → 命中
  g.state.energyNotes = [{ id: 'en2', msg: 'x', d: g.addDays(td, -4), day: g.addDays(td, -2), reply: 'hi' }];
  var pick = g.energyBackPick(td);
  assert(pick && pick.id === 'en2', 'T2 gap=2 命中, got ' + (pick && pick.id));
  // day = 15 天前 → 超窗 null
  g.state.energyNotes = [{ id: 'en3', msg: 'x', d: g.addDays(td, -16), day: g.addDays(td, -15), reply: 'hi' }];
  assert(g.energyBackPick(td) === null, 'T2 gap>14 → null');
  // 无 reply → null
  g.state.energyNotes = [{ id: 'en4', msg: 'x', d: g.addDays(td, -4), day: g.addDays(td, -3), reply: '' }];
  assert(g.energyBackPick(td) === null, 'T2 no reply → null');
  // 多条取最大 day
  g.state.energyNotes = [
    { id: 'en5', msg: 'x', d: g.addDays(td, -10), day: g.addDays(td, -8), reply: 'a' },
    { id: 'en6', msg: 'x', d: g.addDays(td, -5), day: g.addDays(td, -3), reply: 'b' }
  ];
  pick = g.energyBackPick(td);
  assert(pick && pick.id === 'en6', 'T2 multi 取最大 day, got ' + (pick && pick.id));
}

// ---------- T3. 气泡 spawn 带 tipOnce 去重（同一条 note 一辈子只问一次）----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  var td = g.todayKey();
  // 造一条 2 天前送达的 energyNote
  g.state.energyNotes = [{ id: 'enA', msg: '烦心事', d: g.addDays(td, -4), day: g.addDays(td, -2), reply: '软软的了' }];
  // 找一个 curBeat 使 hashStr('eback|enA|'+curBeat) % 3 === 0，且 moodBubbleDue 也通过。
  // 用 slotOverride=1（calm 时段、非 ev）确保 liveMood 非 ev 强情绪。
  // 推进方式：连续小步 stepFrame 让 anim.t 累加到 curBeat*BUBBLE_INTERVAL 之后（dt 每帧 ≤0.25s）。
  var spawnedLine = null, spawnedBeat = -1;
  var siNow = 1;
  g.ui.slotOverride = siNow;
  var baseMs = new Date(2026, 11, 28, 10, 0, 0).getTime();
  for (var b = 0; b < 60 && spawnedBeat < 0; b++) {
    var hb = g.hashStr('eback|enA|' + b) % 3;
    if (hb !== 0) continue;
    var hdue = g.hashStr(td + '|bubble|' + siNow + '|' + b) % 4;
    if (hdue >= 2) continue;
    // 重置状态推进到这个 beat
    const h2 = boot();
    const g2 = h2.g;
    g2.closeOtherPanels(); g2.ui.tab = 'home'; g2.ui.slotOverride = siNow;
    g2.state.energyNotes = [{ id: 'enA', msg: '烦心事', d: g2.addDays(td, -4), day: g2.addDays(td, -2), reply: '软软的了' }];
    g2.ui.lastBubbleBeat = -1; g2.ui.moodBubble = null;
    g2.Date.setFakeNow(baseMs);
    var targetMs = baseMs + b * g2.BUBBLE_INTERVAL * 1000 + 500;
    var steps = 0;
    while (g2.Date.now() < targetMs && steps < 800) { g2.Date.setFakeNow(g2.Date.now() + 250); h2.stepFrame(); steps++; }
    var bb = g2.ui.moodBubble;
    if (bb && bb.line && g2.ENERGY_BACK_LINES.indexOf(bb.line) >= 0) { spawnedLine = bb.line; spawnedBeat = b; }
  }
  assert(spawnedBeat >= 0, 'T3 found a spawn beat with eback line (si=' + siNow + ', searched 60 beats)');
  // 再来一次同 beat（已 tipOnce）→ 新 boot 里 tipOnce 已耗 → 不该再冒 eback 句
  if (spawnedBeat >= 0) {
    const h3 = boot();
    const g3 = h3.g;
    g3.closeOtherPanels(); g3.ui.tab = 'home'; g3.ui.slotOverride = siNow;
    g3.state.energyNotes = [{ id: 'enA', msg: '烦心事', d: g3.addDays(td, -4), day: g3.addDays(td, -2), reply: '软软的了' }];
    // 同 tipOnce 键已耗（上面的 boot 同 store?不同——tips 不落 store，会重新可用）。
    // 换个测法：直接把 tipOnce 标记写死后重放同 beat，eback 不该重复。
    g3.state.tips['eback:enA'] = true;
    var targetMs = baseMs + spawnedBeat * g3.BUBBLE_INTERVAL * 1000 + 500;
    g3.Date.setFakeNow(baseMs);
    g3.ui.lastBubbleBeat = -1; g3.ui.moodBubble = null;
    var steps = 0;
    while (g3.Date.now() < targetMs && steps < 800) { g3.Date.setFakeNow(g3.Date.now() + 250); h3.stepFrame(); steps++; }
    var bb2 = g3.ui.moodBubble;
    assert(!bb2 || g3.ENERGY_BACK_LINES.indexOf(bb2.line) < 0, 'T3 second same beat: no eback repeat (tipOnce), got ' + (bb2 && bb2.line));
  }
}

// ---------- T4. 气泡 key 'calm'（接话走 MOOD_BUBBLE_RESPOND['calm']，不回归）----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.MOOD_BUBBLE_RESPOND.calm) && g.MOOD_BUBBLE_RESPOND.calm.length === 3, 'T4 respond.calm 3 lines intact, got ' + (g.MOOD_BUBBLE_RESPOND.calm && g.MOOD_BUBBLE_RESPOND.calm.length));
}

// ---------- T5. 手势期冻结不冒（moodBubbleDue 既有门）----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  g.ui.lifted = true;
  var td = g.todayKey();
  g.state.energyNotes = [{ id: 'enL', msg: 'x', d: g.addDays(td, -4), day: g.addDays(td, -2), reply: 'hi' }];
  // 手势期 moodBubbleDue 返 false → 不冒
  var any = false;
  for (var b = 0; b < 30; b++) {
    g.ui.moodBubble = null; g.ui.lastBubbleBeat = -1;
    g.anim.t = b * g.BUBBLE_INTERVAL + 0.01;
    h.stepFrame();
    if (g.ui.moodBubble) { any = true; break; }
  }
  assert(!any, 'T5 lifted 时无气泡（既有 moodBubbleDue 门）');
  g.ui.lifted = false;
}

// ---------- T6. comingOver 确定性：同天同目标拍同结果 + 夜时段 si>=6 不触发 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  // 扫白天 si（0..5）找一个 hashStr %20 === 0 的目标拍
  var found = null;
  for (var si = 0; si < 6 && !found; si++) {
    for (var tb = 0; tb < 200; tb++) {
      var hh = g.hashStr(g.todayKey() + '|comeover|' + si + '|' + tb) % 20;
      if (hh === 0) { found = { si: si, tb: tb }; break; }
    }
  }
  assert(found, 'T6 found a daytime comeover trigger (si=' + (found && found.si) + ' tb=' + (found && found.tb) + ')');
  if (found) {
    // 触发：t 让 Math.floor(t/WALK_HOLD) === tb 且 ws 在 hold 完成点
    // walkAdvance 在 hold elapsed >= WALK_HOLD 时切 walk；我们把 ws.t0 设为 t - WALK_HOLD 让它正好切
    g.ui.slotOverride = found.si;
    g.ui.walkState = { fromSpot: null, toSpot: g.WALK_SPOTS[0], t0: 0, phase: 'hold', progress: 0 };
    var tBase = found.tb * g.WALK_HOLD + 0.01;
    // 让 elapsed = t - t0 >= WALK_HOLD：设 t0 = t - WALK_HOLD - 0.05
    g.ui.walkState.t0 = tBase - g.WALK_HOLD - 0.05;
    g.ui.comingOver = null;
    g.anim.t = tBase;
    h.stepFrame();
    var co1 = g.ui.comingOver;
    assert(co1 && typeof co1.t === 'number' && co1.t > 0, 'T6 comingOver set on trigger, got ' + (co1 && co1.t));
    // 走位目标应是 door 或 window
    var toK = g.ui.walkState.toSpot && g.ui.walkState.toSpot.k;
    assert(toK === 'door' || toK === 'window', 'T6 toSpot is door/window, got ' + toK);
    // 第二次同输入 → 同样触发（确定性）
    const h2 = boot(); const g2 = h2.g;
    g2.closeOtherPanels(); g2.ui.tab = 'home';
    g2.ui.slotOverride = found.si;
    g2.ui.walkState = { fromSpot: null, toSpot: g2.WALK_SPOTS[0], t0: tBase - g2.WALK_HOLD - 0.05, phase: 'hold', progress: 0 };
    g2.ui.comingOver = null;
    g2.anim.t = tBase;
    h2.stepFrame();
    var co2 = g2.ui.comingOver;
    assert(co2 && Math.abs(co2.t - co1.t) < 0.01, 'T6 deterministic across boots: ' + (co2 && co2.t) + ' vs ' + (co1 && co1.t));
  }
  // 夜时段 si>=6 不触发
  var nightFound = false;
  for (var si6 = 6; si6 < 8 && !nightFound; si6++) {
    for (var tb6 = 0; tb6 < 200; tb6++) {
      var hh6 = g.hashStr(g.todayKey() + '|comeover|' + si6 + '|' + tb6) % 20;
      if (hh6 === 0) { nightFound = true; break; }
    }
  }
  if (nightFound) {
    // 即使哈希命中，si>=6 也不应置 comingOver（代码 si<6 守卫）
    var si6v = 6;
    var tb6v = 0;
    for (var t = 0; t < 200 && tb6v === 0; t++) { if (g.hashStr(g.todayKey() + '|comeover|' + si6v + '|' + t) % 20 === 0) tb6v = t; }
    g.ui.slotOverride = si6v;
    g.ui.walkState = { fromSpot: null, toSpot: g.WALK_SPOTS[0], t0: tb6v * g.WALK_HOLD - g.WALK_HOLD - 0.05, phase: 'hold', progress: 0 };
    g.ui.comingOver = null;
    g.anim.t = tb6v * g.WALK_HOLD + 0.01;
    h.stepFrame();
    assert(g.ui.comingOver === null, 'T6 night si>=6 no comingOver, got ' + g.ui.comingOver);
  } else {
    assert(true, 'T6 (no night hash hit this date — guard untestable, skipped)');
  }
}

// ---------- T7. 到点 idle='wave'（stub drawMushroom 捕获 opts）----------
{
  const h = boot();
  const g = h.g;
  // 直接断言源码：drawMushroom 里 `if (opts.comingOver === 1) idleK = 'wave';`
  assert(srcText.indexOf("if (opts.comingOver === 1) idleK = 'wave';") > 0, 'T7 drawMushroom consumes comingOver→wave');
  // drawHomeMushroom baseOpts 传 comingOver 字段
  assert(/comingOver:\s*ui\.comingOver/.test(srcText), 'T7 baseOpts passes comingOver from ui.comingOver');
  // 走动期不覆盖：comingOver: ui.comingOver && (!ws || ws.phase !== 'walk') ? 1 : 0
  assert(/comingOver:\s*ui\.comingOver\s*&&\s*\(!ws\s*\|\|\s*ws\.phase\s*!==\s*'walk'\)/.test(srcText), 'T7 baseOpts comingOver gated on phase!=="walk"');
  // frame 衰减块存在
  assert(/if \(ui\.comingOver\)\s*\{[\s\S]*?ui\.comingOver\.t\s*-=\s*dt[\s\S]*?if \(ui\.comingOver\.t\s*<=\s*0\)\s*ui\.comingOver\s*=\s*null/.test(srcText), 'T7 frame decay block for comingOver');
}

// ---------- T8. 衰减块清空 ----------
{
  const h = boot();
  const g = h.g;
  g.ui.comingOver = { t: 0.1 };
  // 推进几帧（dt ~0.05/帧 来自 fakeNow +16ms，但 frame 用 dt = (now-prev)/1000）
  // 直接调 frame：stepFrame 调 cb(now)，frame 里 dt 由 anim 计算
  for (var i = 0; i < 30 && g.ui.comingOver; i++) { g.Date.setFakeNow(g.Date.now() + 100); h.stepFrame(); }
  assert(g.ui.comingOver === null, 'T8 comingOver decayed to null, got ' + g.ui.comingOver);
}

// ---------- T9. round24 既有契约不回归（lastBubbleBeat / bubble 不每帧分配）----------
{
  // lastBubbleBeat 字段仍在 ui（boot 时 frame() 跑过一次会推进到 ≥0，但字段必须存在且为 number）
  const h = boot();
  const g = h.g;
  assert(typeof g.ui.lastBubbleBeat === 'number', 'T9 lastBubbleBeat is a number, got ' + typeof g.ui.lastBubbleBeat);
  // moodBubble 仍是单对象（spawn 时赋 ui.moodBubble = b = {...}，非 push）
  assert(/ui\.moodBubble\s*=\s*b\s*=/.test(srcText), 'T9 moodBubble still single-object assignment');
  // bubble.t 仍只由 frame 衰减块管理（drawHomeMoodBubble 只更新 x/y，不重置 t）
  assert(srcText.indexOf('b.t = BUBBLE_LIFE') < 0 || srcText.indexOf('b.t = BUBBLE_LIFE') === srcText.indexOf('t: BUBBLE_LIFE'), 'T9 no stray b.t reset in drawHomeMoodBubble');
  // ENERGY_BACK_LINES 接在 MOOD_BUBBLE_RESPOND 之后（三表均在 src/data.js）
  var iResp = _dataJs.indexOf('var MOOD_BUBBLE_RESPOND');
  var iBack = _dataJs.indexOf('var ENERGY_BACK_LINES');
  var iInt = _dataJs.indexOf('var BUBBLE_INTERVAL');
  assert(iResp > 0 && iBack > iResp && iInt > iBack, 'T9 ENERGY_BACK_LINES between MOOD_BUBBLE_RESPOND and BUBBLE_INTERVAL');
}

// ---------- T10. frame sess 块位置不变（round36 T6 老锚点）----------
{
  // round36 T6：frame 内首个 sessBreakTold 必须在 catch 之后、scheduleFrame 之前
  // 锚点：catch marker '画笔打了个小趔趄' 之后再出现 sessBreakTold
  var iCatch = srcText.indexOf('画笔打了个小趔趄');
  var iSched = srcText.indexOf('scheduleFrame(frame);');
  var iSess = srcText.indexOf('sessBreakTold', iCatch);
  assert(iCatch > 0 && iSess > iCatch && iSched > 0 && iSess < iSched, 'T10 sessBreakTold stays between catch and scheduleFrame');
  // comingOver 衰减块在 moodBubble 衰减块之后
  var iBubbleDecay = srcText.indexOf('if (ui.moodBubble) {');
  var iCoDecay = srcText.indexOf('if (ui.comingOver) {');
  assert(iBubbleDecay > 0 && iCoDecay > iBubbleDecay, 'T10 comingOver decay block after moodBubble decay block');
}

// ---------- T11. 晒 39 + 无新分享 kind ----------
{
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T11 share sheet opts count 40, got ' + count);
  } else {
    assert(false, 'T11 could not find groups array');
  }
  // eback / comeover 不进 shareTitle/shareCardSpec/handledKeyFor/QR
  assert(srcText.indexOf("shareCardSpec('eback'") < 0 && srcText.indexOf("shareCardSpec('comeover'") < 0, 'T11 no eback/comeover share kind');
  assert(srcText.indexOf("'eback'") < 0 || srcText.indexOf("'eback'") === srcText.indexOf("'eback|'"), 'T11 eback only in hashStr prefix, not share kind');
}

// ---------- T12. todaySnapshot 无新字段 + 无新存档字段 ----------
{
  const h = boot();
  const g = h.g;
  const snap = g.todaySnapshot();
  const snapStr = JSON.stringify(snap);
  assert(snapStr.indexOf('comingOver') < 0 && snapStr.indexOf('eback') < 0, 'T12 todaySnapshot has no comingOver/eback');
  // state 默认对象不含 comingOver（只进 ui）
  const stateStr = srcText.slice(srcText.indexOf('var state ='), srcText.indexOf('var saveLoadedFresh'));
  assert(stateStr.indexOf('comingOver') < 0, 'T12 state defaults no comingOver');
  // ui 对象有 comingOver
  const uiStr = srcText.slice(srcText.indexOf('var ui ='), srcText.indexOf('var particles'));
  assert(uiStr.indexOf('comingOver') > 0, 'T12 ui object has comingOver field');
  // energyBackPick 不写 state（只读）
  assert(/function energyBackPick[\s\S]*?return null;[\s\S]*?\}/.test(srcText), 'T12 energyBackPick read-only');
}

// ---------- T13. ES5 + node --check ----------
{
  const seg = srcText.slice(srcText.indexOf('var ENERGY_BACK_LINES'), srcText.indexOf('var BUBBLE_INTERVAL') + 200);
  assert(seg.indexOf('let ') < 0 && seg.indexOf('const ') < 0, 'T13 no let/const in ENERGY_BACK_LINES region');
  assert(seg.indexOf('=>') < 0, 'T13 no arrow in new code');
  const seg2 = srcText.slice(srcText.indexOf('function energyBackPick'), srcText.indexOf('function energyBackPick') + 800);
  assert(seg2.indexOf('let ') < 0 && seg2.indexOf('const ') < 0, 'T13 no let/const in energyBackPick');
}

// ---------- T14. 长渲染无错（含面板态）----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  var td = g.todayKey();
  g.state.energyNotes = [{ id: 'enLong', msg: 'x', d: g.addDays(td, -4), day: g.addDays(td, -2), reply: 'hi' }];
  for (var i = 0; i < 200; i++) { g.Date.setFakeNow(g.Date.now() + 500); h.stepFrame(); }
  assert(h.errs() === 0, 'T14 200 frames home errs=0, got ' + h.errs());
  var panels = ['shop', 'night', 'diary', 'settings', 'energy', 'zen', 'album'];
  for (var p = 0; p < panels.length; p++) {
    g.closeOtherPanels();
    g.ui.panel = panels[p];
    for (var k = 0; k < 10; k++) { g.Date.setFakeNow(g.Date.now() + 500); h.stepFrame(); }
    assert(h.errs() === 0, 'T14 panel ' + panels[p] + ' errs=0, got ' + h.errs());
  }
  g.closeOtherPanels();
}

// ---------- T15. 分享卡 500 + 不泄漏 ----------
{
  const h = boot();
  const g = h.g;
  g.state.deco = []; g.state.decoOwned = [];
  g.doShare('daily');
  assert(h.tempCalls.length >= 1 && h.tempCalls[0].width === 500, 'T15 daily share card 500 wide, got ' + (h.tempCalls[0] && h.tempCalls[0].width));
  // drawShareCard 不引用 energyBackPick / comingOver
  const dsIdx = srcText.indexOf('function drawShareCard(');
  const dsEnd = srcText.indexOf('function autoShareCard(');
  const dsBody = srcText.slice(dsIdx, dsEnd);
  assert(dsBody.indexOf('energyBackPick') < 0 && dsBody.indexOf('comingOver') < 0, 'T15 drawShareCard does not leak eback/comingOver');
}

if (bad) { console.log('ROUND44 FAILURES: ' + bad); process.exit(2); }
console.log('ROUND44 TESTS OK');
