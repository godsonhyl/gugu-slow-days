// Round-23: 部位级触摸反应 + 互动递进记忆 回归
// 断言：分区表/收益恒等/确定性/递进文案/渲染无 error/手势不回归/口吻保留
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
  const holdFns = [];
  const buzzes = [];
  const sfxLog = [];
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: (fn) => { if (typeof fn === 'function') holdFns.push(fn); return 1; },
    clearTimeout: () => {}, setInterval: () => 1,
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
      setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: () => {},
      vibrateShort: (o) => { buzzes.push(o && o.type); }, createWebAudioContext: () => null
    }
  };
  g.global = g; g.globalThis = g;
  // playSfx 拦截：通过 hack state.sfxOn 关掉它之前，先记一条到 sfxLog
  injectRequire(g, ROOT); vm.runInNewContext(srcText, g, { filename: 'game.js' });
  // 在 g.state 上加一个简单的 sfx 监听：把 playSfx 名字收集起来
  const origPlaySfx = g.playSfx;
  g.playSfx = function (name) { sfxLog.push(name); if (!g.sfxCtx) return; /* no audio ctx in tests */ };
  // 屏蔽 round 24 的情绪气泡：某些时段/日期的 beat 0 会按 hash 确定性冒泡（且 boot 时模块加载那一帧就会冒），
  // 气泡热点在 petHot 之上注册会截走「伞盖区」tap（round23 测试在 pet 热点顶部 +4px 处点）。
  // 把 lastBubbleBeat 设到很大 → drawHomeMoodBubble 的 `ui.lastBubbleBeat < curBeat` 守门恒假，气泡不再冒；
  // 同时清掉模块加载那一帧已经冒出来的 moodBubble。
  g.ui.lastBubbleBeat = 1e9;
  g.ui.moodBubble = null;
  function stepFrame() { if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); } }
  function fire(arr, ev) { arr.forEach(function (f) { f(ev); }); }
  return { g, th, holdFns, errs: () => errs, stepFrame, fire, buzzes: () => buzzes, sfxLog: () => sfxLog };
}

// ---------- 1. TOUCH_ZONES 3 区齐全、台词≥3、sfx 合法；STREAK_LINES ≥3 ----------
{
  assert(Array.isArray(g_TOUCH_ZONES()) && g_TOUCH_ZONES().length === 3, 'T1 TOUCH_ZONES has 3 zones');
  var zs = g_TOUCH_ZONES();
  var keys = zs.map(function (z) { return z.k; });
  assert(keys.indexOf('cap') >= 0 && keys.indexOf('cheek') >= 0 && keys.indexOf('stem') >= 0, 'T1 zones cap/cheek/stem present');
  for (var i = 0; i < zs.length; i++) {
    assert(Array.isArray(zs[i].lines) && zs[i].lines.length >= 3, 'T1 zone ' + zs[i].k + ' lines>=3 (' + (zs[i].lines || []).length + ')');
    assert(typeof zs[i].sfx === 'string' && zs[i].sfx.length > 0, 'T1 zone ' + zs[i].k + ' sfx set');
  }
  // sfx 合法：在 SFX_TABLE 或是新增的 pop
  var sfxKeys = Object.keys(g_SFX_TABLE());
  for (var j = 0; j < zs.length; j++) assert(sfxKeys.indexOf(zs[j].sfx) >= 0, 'T1 zone sfx ' + zs[j].sfx + ' exists in SFX_TABLE');
  assert(sfxKeys.indexOf('pop') >= 0, 'T1 new sfx "pop" added to SFX_TABLE');
  assert(g_STREAK_LINES().length >= 3, 'T1 STREAK_LINES >=3 (' + g_STREAK_LINES().length + ')');
}
// ---------- 2. 摸菇收益恒等：上/中/下三区各 tap 一次，petCount +3、coins +3，无双重触发 ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame();
  g.closeOtherPanels();
  h.stepFrame();
  const hot = (g.hotspots || []).find(function (x) { return x.isPet; });
  assert(!!hot, 'T2 pet hotspot registered');
  const cx = hot.x + hot.w / 2, cyTop = hot.y + 4, cyMid = hot.y + hot.h * 0.5, cyBot = hot.y + hot.h - 4;
  const realCy = cyTop + g.TOP; // convert to client Y
  const beforePC = g.state.petCount, beforeCoin = g.state.coins;
  // 模拟 tap 三区：上 / 中 / 下
  tapAt(h, cx, cyTop + g.TOP);
  tapAt(h, cx, cyMid + g.TOP);
  tapAt(h, cx, cyBot + g.TOP);
  assert(g.state.petCount === beforePC + 3, 'T2 three taps (cap/cheek/stem) +3 petCount, got ' + (g.state.petCount - beforePC));
  // coins: 每次 +1，3 次 = +3（不含 %8 阈值）
  assert(g.state.coins === beforeCoin + 3, 'T2 three taps +3 coins, got ' + (g.state.coins - beforeCoin));
  // 一次 tap 只触发一个 petHot（不应多 +）
  // 单独再 tap 一次验证不翻倍
  const pc4 = g.state.petCount;
  tapAt(h, cx, cyMid + g.TOP);
  assert(g.state.petCount === pc4 + 1, 'T2 single tap = +1 only (no double), got ' + (g.state.petCount - pc4));
  h.stepFrame();
  assert(h.errs() === 0, 'T2 frames after taps have no error');
}
// ---------- 3. 部位确定性：同天同部位同次序台词一致（hashStr 复算） ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame();
  g.closeOtherPanels();
  h.stepFrame();
  const hot = (g.hotspots || []).find(function (x) { return x.isPet; });
  const cx = hot.x + hot.w / 2;
  // 给今天 0 次起步：把 state.dailyStats[today].pets 设为 0
  g.state.dailyStats = g.state.dailyStats || {};
  g.state.dailyStats[g.todayKey()] = { pets: 0 };
  // 摸一次（伞盖）→ toast 内容应等于 zoneLine(cap zone, myTurn=1) 复算
  g.state.petCount = 0; g.state.coins = 100;
  tapAt(h, cx, hot.y + 4 + g.TOP);
  const toast1 = g.ui.toast;
  const cap = g.capById(g.state.active || 'blue');
  // zoneLine 内 myTurn=1
  const exp1 = g.capTone(cap).p + '，' + g_TOUCH_ZONES()[0].lines[g.hashStr('touch|' + g.todayKey() + '|cap|1') % g_TOUCH_ZONES()[0].lines.length];
  assert(toast1.indexOf(exp1) >= 0, 'T3 cap zone toast matches zoneLine recomputation, got: ' + toast1 + ' (exp contains ' + exp1 + ')');
  // 摸第二次（脸腮）：myTurn=2，但递进会加前缀 "又来摸我啦 · "
  tapAt(h, cx, hot.y + hot.h * 0.5 + g.TOP);
  const toast2 = g.ui.toast;
  const exp2base = g.capTone(cap).p + '，' + g_TOUCH_ZONES()[1].lines[g.hashStr('touch|' + g.todayKey() + '|cheek|2') % g_TOUCH_ZONES()[1].lines.length];
  assert(toast2.indexOf('又来摸我啦 · ' + exp2base) >= 0, 'T3 cheek zone toast has progress prefix, got: ' + toast2);
  // 同一天再来一次（同次序）：复算 cap zone myTurn=1 的台词应等于前面 toast1 的内部句
  // 重置回 0 pets 再摸一次，确认确定性
  g.state.dailyStats[g.todayKey()] = { pets: 0 };
  g.state.petCount = 100; // 不触发 bond 升级
  tapAt(h, cx, hot.y + 4 + g.TOP);
  const toast1b = g.ui.toast;
  assert(toast1.indexOf(exp1) >= 0 && toast1b.indexOf(exp1) >= 0, 'T3 same zone same turn deterministic');
}
// ---------- 4. 递进文案：≥2 次起「又来摸」；≥5 次「另一档」；petStreakDays=3 含连续句；streak 断档清零 ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame();
  g.closeOtherPanels();
  h.stepFrame();
  const hot = (g.hotspots || []).find(function (x) { return x.isPet; });
  const cx = hot.x + hot.w / 2;
  g.state.petCount = 0; g.state.coins = 999;
  g.state.petStreakDays = 0;
  g.state.dailyStats = {}; g.state.dailyStats[g.todayKey()] = { pets: 0 };
  // 摸到第 2 次：应出现「又来摸我啦」
  tapAt(h, cx, hot.y + hot.h * 0.5 + g.TOP); // turn 1
  tapAt(h, cx, hot.y + hot.h * 0.5 + g.TOP); // turn 2
  assert(g.ui.toast.indexOf('又来摸我啦') >= 0, 'T4 turn 2 toast has 又来摸我啦, got: ' + g.ui.toast);
  // 摸到第 5 次：偶数拍 5 是奇数，应该不命中「另一档」；摸到第 6 次（偶数拍）应命中
  tapAt(h, cx, hot.y + hot.h * 0.5 + g.TOP); // 3
  tapAt(h, cx, hot.y + hot.h * 0.5 + g.TOP); // 4
  tapAt(h, cx, hot.y + hot.h * 0.5 + g.TOP); // 5
  tapAt(h, cx, hot.y + hot.h * 0.5 + g.TOP); // 6 (even)
  assert(g.ui.toast.indexOf('今天把手心都摸暖了') >= 0, 'T4 turn 6 (even >=5) toast has warm-hand line, got: ' + g.ui.toast);
  // petStreakDays=3 时，今天第 1 次摸菇应换连续陪伴专属句
  g.state.petStreakDays = 3;
  g.state.petCount = 200; g.state.coins = 999;
  g.state.dailyStats[g.todayKey()] = { pets: 0 };
  tapAt(h, cx, hot.y + 4 + g.TOP); // myTurn=1
  // streakLine = capTone.p + '，' + STREAK_LINES[hashStr(streak|td|3) % len]
  var expStreak = g.capTone(g.capById(g.state.active || 'blue')).p + '，' + g_STREAK_LINES()[g.hashStr('streak|' + g.todayKey() + '|3') % g_STREAK_LINES().length].replace('N', '3');
  assert(g.ui.toast.indexOf(expStreak) >= 0, 'T4 streak>=3 first pet uses streakLine, got: ' + g.ui.toast + ' (exp ' + expStreak + ')');
  // petStreakDays 断档：直接调 dailyRefresh 模拟昨天 pets=0（yesterday 在 dailyStats 里没记录）
  g.state.petStreakDays = 5;
  g.state.lastOpen = ''; // 强制走 refresh 路径
  // 把今天 dailyStats 设为有 pets，但昨天没记录 → dailyRefresh 应清零
  // 模拟：dailyRefresh 读取昨天 dailyStats[yKey]，没记录 = pets 0 → petStreakDays 置 0
  // 设 lastOpen 为前天，触发 refresh
  var d = new Date(); d.setDate(d.getDate() - 2);
  g.state.lastOpen = g.todayKey(d);
  g.dailyRefresh();
  assert(g.state.petStreakDays === 0, 'T4 streak resets to 0 when yesterday had no pets, got ' + g.state.petStreakDays);
  // 再模拟昨天有 pets：昨天 = today-1，dailyStats[yKey].pets = 2 → refresh 后 +1
  var dY = new Date(); dY.setDate(dY.getDate() - 1);
  var yKey = g.todayKey(dY);
  g.state.dailyStats[yKey] = { pets: 2 };
  g.state.petStreakDays = 4;
  g.state.lastOpen = g.todayKey(new Date(new Date().getTime() - 2 * 86400000));
  g.dailyRefresh();
  assert(g.state.petStreakDays === 5, 'T4 streak +1 when yesterday had pets, got ' + g.state.petStreakDays);
}
// ---------- 5. 渲染无 error：tap cap/cheek/stem 各一次后 stepFrame；touchFx 衰减后 stepFrame ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame();
  g.closeOtherPanels();
  h.stepFrame();
  const hot = (g.hotspots || []).find(function (x) { return x.isPet; });
  const cx = hot.x + hot.w / 2;
  // 三区各 tap
  tapAt(h, cx, hot.y + 4 + g.TOP);
  h.stepFrame();
  assert(!!g.ui.touchFx, 'T5 touchFx set after tap');
  assert(g.ui.touchFx.zone === 'cap', 'T5 touchFx zone=cap');
  tapAt(h, cx, hot.y + hot.h * 0.5 + g.TOP);
  h.stepFrame();
  assert(g.ui.touchFx.zone === 'cheek', 'T5 touchFx zone=cheek');
  tapAt(h, cx, hot.y + hot.h - 4 + g.TOP);
  h.stepFrame();
  assert(g.ui.touchFx.zone === 'stem', 'T5 touchFx zone=stem');
  // 衰减：touchFx.t = 0.6，每帧 dt=0（测试用 Date.now() 差 0），手动设 t=0 后步进应清空
  g.ui.touchFx = { zone: 'cap', t: 0 };
  h.stepFrame();
  assert(!g.ui.touchFx, 'T5 touchFx cleared after t<=0');
  assert(h.errs() === 0, 'T5 no render errors after all-zone taps + decay');
}
// ---------- 6. 手势不回归：长按=hug / 拖拽=lifted / 普通 tap 别的 UI 热点正常 ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame();
  g.closeOtherPanels();
  h.stepFrame();
  const hot = (g.hotspots || []).find(function (x) { return x.isPet; });
  const cx = hot.x + hot.w / 2, cy = hot.y + hot.h / 2 + g.TOP;
  // tap
  const before = g.state.petCount;
  h.fire(h.th.start, { touches: [{ clientX: cx, clientY: cy }] });
  h.fire(h.th.end, { changedTouches: [{ clientX: cx, clientY: cy }] });
  assert(g.state.petCount === before + 1, 'T6 short tap = pet +1, got ' + (g.state.petCount - before));
  h.stepFrame();
  // long press → hug
  const b2 = g.state.petCount;
  h.holdFns.length = 0;
  h.fire(h.th.start, { touches: [{ clientX: cx, clientY: cy }] });
  h.holdFns.forEach(function (f) { f(); });
  assert(g.ui.holding === true, 'T6 hold timer sets ui.holding');
  h.fire(h.th.end, { changedTouches: [{ clientX: cx, clientY: cy }] });
  assert(g.state.petCount === b2 + 1, 'T6 long press = hug +1, got ' + (g.state.petCount - b2));
  assert(g.ui.hugGlow > 0, 'T6 hug sets hugGlow');
  assert(g.ui.holding === false, 'T6 holding cleared after hug');
  h.stepFrame();
  // drag → lift → drop
  const b3 = g.state.petCount;
  h.fire(h.th.start, { touches: [{ clientX: cx, clientY: cy }] });
  h.fire(h.th.move, { touches: [{ clientX: cx + 30, clientY: cy + 20 }] });
  assert(g.ui.lifted === true, 'T6 drag from pet = lifted');
  h.stepFrame();
  var petHotWhileLifted = (g.hotspots || []).some(function (x) { return x.isPet; });
  assert(!petHotWhileLifted, 'T6 no pet hotspot while lifted');
  h.fire(h.th.move, { touches: [{ clientX: cx + 42, clientY: cy + 6 }] });
  h.fire(h.th.end, { changedTouches: [{ clientX: cx + 42, clientY: cy + 6 }] });
  assert(g.ui.lifted === false, 'T6 touch end drops mushroom');
  assert(g.state.petCount === b3, 'T6 drag does not trigger pet');
  // 普通页面拖动不进入拎起（复用 round12 的便签墙逻辑）：找一个非 isPet 的 drag handler
  h.stepFrame();
  var drag = (g.hotspots || []).find(function (x) { return x.fn && x.fn.length >= 5; });
  if (drag) {
    var sx = 30, sy = g.TOP + 10;
    h.fire(h.th.start, { touches: [{ clientX: sx, clientY: sy }] });
    h.fire(h.th.move, { touches: [{ clientX: sx, clientY: sy + 40 }] });
    assert(g.ui.lifted === false, 'T6 drag not on pet does not lift');
    h.fire(h.th.end, { changedTouches: [{ clientX: sx, clientY: sy + 40 }] });
  }
  h.stepFrame();
  assert(h.errs() === 0, 'T6 frame after non-pet drag has no error');
  // liftDrop 动画期间（0.32s）pet 热点本来就不注册；把 liftDrop 清掉等价于回弹结束
  g.ui.liftDrop = null;
  h.stepFrame();
  var hot2 = (g.hotspots || []).find(function (x) { return x.isPet; });
  assert(!!hot2, 'T6 pet hotspot found for direct fn() call');
  // 调一次 fn()（不带 lastTap，模拟老测试直接调）应兜底伞盖区，不抛错
  if (hot2) hot2.fn();
  assert(h.errs() === 0, 'T6 calling petHot fn() without lastTap falls back to cap zone, no error');
}
// ---------- 7. 部位台词保留口吻前缀：capTone(cap).p 在 toast 中出现 ----------
{
  const h = boot();
  const g = h.g;
  g.state.active = 'red';
  h.stepFrame();
  g.closeOtherPanels();
  h.stepFrame();
  const hot = (g.hotspots || []).find(function (x) { return x.isPet; });
  const cx = hot.x + hot.w / 2;
  g.state.petCount = 0; g.state.coins = 999;
  g.state.dailyStats = {}; g.state.dailyStats[g.todayKey()] = { pets: 0 };
  tapAt(h, cx, hot.y + 4 + g.TOP); // cap zone, turn 1
  var pref = g.capTone('red').p;
  assert(g.ui.toast.indexOf(pref) >= 0, 'T7 cap zone toast contains capTone(red).p prefix "' + pref + '", got: ' + g.ui.toast);
  // 测一款别的：green
  g.state.active = 'green';
  g.state.petCount = 0; g.state.coins = 999;
  g.state.dailyStats = {}; g.state.dailyStats[g.todayKey()] = { pets: 0 };
  h.stepFrame();
  var hot3 = (g.hotspots || []).find(function (x) { return x.isPet; });
  tapAt(h, hot3.x + hot3.w / 2, hot3.y + 4 + g.TOP);
  assert(g.ui.toast.indexOf(g.capTone('green').p) >= 0, 'T7 green cap zone toast has capTone(green).p, got: ' + g.ui.toast);
}
// ---------- 8. 分区函数 zoneOfY 用热点矩形自身比例推（不依赖 mx,my 闭包）----------
{
  const h = boot();
  const g = h.g;
  assert(typeof g.zoneOfY === 'function', 'T8 zoneOfY exists');
  // hot.h = 130 (默认 ms=1)：cap line = y+40, stem line = y+90
  var hot = { x: 100, y: 200, w: 120, h: 130 };
  assert(g.zoneOfY(200 + 10, hot).k === 'cap', 'T8 y<capLine => cap');
  assert(g.zoneOfY(200 + 60, hot).k === 'cheek', 'T8 capLine<=y<stemLine => cheek');
  assert(g.zoneOfY(200 + 110, hot).k === 'stem', 'T8 y>=stemLine => stem');
  // 不同 ms（h 不同）比例仍正确
  var hot2 = { x: 100, y: 200, w: 120, h: 130 * 0.85 };
  assert(g.zoneOfY(200 + 10, hot2).k === 'cap', 'T8 ms=0.85 cap zone');
  assert(g.zoneOfY(200 + 50, hot2).k === 'cheek', 'T8 ms=0.85 cheek zone');
  assert(g.zoneOfY(200 + 90, hot2).k === 'stem', 'T8 ms=0.85 stem zone');
  // 源码断言：分区线从 hot.y + h * 40/130 / 90/130 推
  assert(srcText.indexOf('hot.y + h * 40 / 130') >= 0, 'T8 cap line derived from hot rect ratio 40/130');
  assert(srcText.indexOf('hot.y + h * 90 / 130') >= 0, 'T8 stem line derived from hot rect ratio 90/130');
}
// ---------- 9. 晒一晒 groups 仍 40；不进 todaySnapshot；不加分享 kind ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T9 share sheet opts count 40, got ' + count);
  }
  // petStreakDays 不进 todaySnapshot
  var snap = g.todaySnapshot ? g.todaySnapshot() : null;
  if (snap) assert(snap.petStreakDays === undefined, 'T9 todaySnapshot does not include petStreakDays');
  // 源码没有新增 share kind 'touch' / 'streak'
  assert(srcText.indexOf("kind === 'touch'") < 0 && srcText.indexOf("kind === 'streak'") < 0, 'T9 no new share kinds touch/streak');
  // 不进 earnedTitleIds
  assert(srcText.indexOf('petStreakDays') > 0 && srcText.indexOf('earnedTitleIds') > 0, 'T9 both refs present (sanity)');
  var i = srcText.indexOf('function earnedTitleIds');
  if (i >= 0) {
    var body = srcText.slice(i, i + 800);
    assert(body.indexOf('petStreakDays') < 0, 'T9 earnedTitleIds does not reference petStreakDays');
  }
}
// ---------- 10. state.petStreakDays 归一化 + 持久化 ----------
{
  const store = {};
  const h = boot({ store });
  const g = h.g;
  assert(typeof g.state.petStreakDays === 'number', 'T10 petStreakDays normalized to number');
  assert(g.state.petStreakDays === 0, 'T10 petStreakDays defaults to 0');
  g.state.petStreakDays = 7;
  g.save();
  const h2 = boot({ store });
  assert(h2.g.state.petStreakDays === 7, 'T10 petStreakDays persists across save/load, got ' + h2.g.state.petStreakDays);
  // 损坏值归零
  const store2 = {};
  store2['gugu_days_save_v1'] = JSON.parse(JSON.stringify(h2.g.state));
  store2['gugu_days_save_v1'].petStreakDays = 'broken';
  const h3 = boot({ store: store2 });
  assert(h3.g.state.petStreakDays === 0, 'T10 broken petStreakDays normalized to 0');
}

function tapAt(h, x, y) {
  h.fire(h.th.start, { touches: [{ clientX: x, clientY: y }] });
  h.fire(h.th.end, { changedTouches: [{ clientX: x, clientY: y }] });
}
// 在 require 之前从源码里把 TOUCH_ZONES / SFX_TABLE / STREAK_LINES 抽出来给 T1 用
function g_TOUCH_ZONES() {
  const m = srcText.match(/var TOUCH_ZONES = (\[[\s\S]*?\n\];?)/);
  if (!m) return [];
  return vm.runInNewContext('(' + m[1].replace(/;\s*$/, '') + ')', {});
}
function g_SFX_TABLE() {
  const m = srcText.match(/var SFX_TABLE = (\{[\s\S]*?\n\};?)/);
  if (!m) return {};
  return vm.runInNewContext('(' + m[1].replace(/;\s*$/, '') + ')', {});
}
function g_STREAK_LINES() {
  const m = srcText.match(/var STREAK_LINES = (\[[\s\S]*?\n\];?)/);
  if (!m) return [];
  return vm.runInNewContext('(' + m[1].replace(/;\s*$/, '') + ')', {});
}

console.log(bad ? 'ROUND23 TESTS FAILED ' + bad : 'ROUND23 TESTS OK');
process.exit(bad ? 2 : 0);
