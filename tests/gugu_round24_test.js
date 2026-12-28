// Round-24: 当下情绪气泡（安静时偶尔冒一句碎碎念）回归
// 断言：表覆盖 / 确定性 / 手势冻结期不冒 / 冒气泡 & 生命衰减 / 渲染无 error /
//       气泡热点与 petHot 共存（后注册逆序命优先）/ respondBubble / 不泄漏 / 源码 ES5 & 独立衰减块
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
  let fakeNow = 0;
  const th = { start: [], move: [], end: [] };
  const tempCalls = [];
  const shareCalls = [];
  const holdFns = [];
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: (fn) => { if (typeof fn === 'function') holdFns.push(fn); return 1; },
    clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    // 用可控 Date.now 让 frame() 的 dt 累加 anim.t 按预期推进；保留真实 Date 构造器给 todayKey 等用
    Date: (function () {
      function GDate(a, b, c, d, e, f, ms) {
        if (a === undefined) return new RealDate(GDate.now());
        return new RealDate(a, b, c, d, e, f, ms);
      }
      var RealDate = Date;
      GDate.now = function () { return _fakeNow; };
      GDate.parse = RealDate.parse;
      GDate.UTC = RealDate.UTC;
      GDate.prototype = RealDate.prototype;
      var _fakeNow = 0;
      GDate.setFakeNow = function (t) { _fakeNow = t; };
      return GDate;
    })(),
    Math, JSON, Object, Array, String, Number, Boolean, RegExp, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent, unescape, escape,
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
      getStorageSync: (k) => store[k],
      setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { tempCalls.push(o || {}); return 'tmp://card.png'; } }),
      showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: (fn) => { th.start.push(fn); }, onTouchMove: (fn) => { th.move.push(fn); }, onTouchEnd: (fn) => { th.end.push(fn); },
      setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: (o) => { shareCalls.push(o); },
      vibrateShort: () => {}, createWebAudioContext: () => null
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(srcText, g, { filename: 'game.js' });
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
  function fire(arr, ev) { arr.forEach(function (f) { f(ev); }); }
  return { g, th, holdFns, errs: () => errs, stepFrame, fire, tempCalls: () => tempCalls, shareCalls: () => shareCalls };
}

function setOwned(g, ids) {
  g.state.owned = ids.map(function (id, i) { return { cap: id, day: '2026-12-2' + (i + 1) }; });
}
const ALL7 = ['red', 'blue', 'purple', 'yellow', 'green', 'pink', 'star'];

function tapAt(h, x, y) {
  h.fire(h.th.start, { touches: [{ clientX: x, clientY: y }] });
  h.fire(h.th.end, { changedTouches: [{ clientX: x, clientY: y }] });
}

// ---------- 1. MOOD_BUBBLE_LINES 覆盖 sleepy/curious或happy/miss/calm + idle，每池 ≥3 句 ≤12 字 ----------
{
  const h = boot();
  const g = h.g;
  assert(typeof g.MOOD_BUBBLE_LINES === 'object' && g.MOOD_BUBBLE_LINES !== null, 'T1 MOOD_BUBBLE_LINES is object');
  var keys = Object.keys(g.MOOD_BUBBLE_LINES);
  // 必须覆盖四个 mood key + idle
  ['sleepy', 'curious', 'miss', 'calm'].forEach(function (k) {
    assert(keys.indexOf(k) >= 0, 'T1 MOOD_BUBBLE_LINES covers key ' + k);
  });
  // happy 或 curious 至少有一个
  assert(keys.indexOf('happy') >= 0 || keys.indexOf('curious') >= 0, 'T1 MOOD_BUBBLE_LINES covers happy or curious');
  assert(keys.indexOf('idle') >= 0, 'T1 MOOD_BUBBLE_LINES has idle pool');
  for (var k in g.MOOD_BUBBLE_LINES) {
    var pool = g.MOOD_BUBBLE_LINES[k];
    assert(Array.isArray(pool) && pool.length >= 3, 'T1 pool ' + k + ' has >=3 lines, got ' + (pool && pool.length));
    for (var i = 0; i < pool.length; i++) {
      var n = String(pool[i]).length;
      assert(n > 0 && n <= 12, 'T1 pool ' + k + ' line ' + i + ' len<=12, got ' + n + ' "' + pool[i] + '"');
    }
  }
}

// ---------- 1b. MOOD_BUBBLE_RESPOND 同样覆盖，每池 3 句 ≤16 字 ----------
{
  const h = boot();
  const g = h.g;
  assert(typeof g.MOOD_BUBBLE_RESPOND === 'object' && g.MOOD_BUBBLE_RESPOND !== null, 'T1b MOOD_BUBBLE_RESPOND is object');
  var rkeys = Object.keys(g.MOOD_BUBBLE_RESPOND);
  ['sleepy', 'happy', 'miss', 'calm'].forEach(function (k) {
    assert(rkeys.indexOf(k) >= 0, 'T1b MOOD_BUBBLE_RESPOND covers key ' + k);
  });
  assert(rkeys.indexOf('idle') >= 0, 'T1b MOOD_BUBBLE_RESPOND has idle pool');
  for (var k in g.MOOD_BUBBLE_RESPOND) {
    var pool = g.MOOD_BUBBLE_RESPOND[k];
    assert(Array.isArray(pool) && pool.length >= 3, 'T1b respond ' + k + ' has >=3 lines, got ' + (pool && pool.length));
    for (var i = 0; i < pool.length; i++) {
      var n = String(pool[i]).length;
      assert(n > 0 && n <= 16, 'T1b respond ' + k + ' line ' + i + ' len<=16, got ' + n + ' "' + pool[i] + '"');
    }
  }
}

// ---------- 2. moodBubbleDue 确定性 + 手势冻结期返回 false ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  h.stepFrame(1000);
  g.closeOtherPanels();
  h.stepFrame(2000);
  // 默认状态（无强烈情绪）：同 (t, si) 多次调用结果一致
  var si = 0;
  // 用 anim.t 读 frame 推进后的值
  var at = g.anim.t;
  var a = g.moodBubbleDue(at, si);
  var b = g.moodBubbleDue(at, si);
  var c = g.moodBubbleDue(at, si);
  assert(a === b && b === c, 'T2 moodBubbleDue deterministic across calls (same t, si): ' + a + '/' + b + '/' + c);
  // 手势冻结期返回 false
  g.ui.lifted = true;
  assert(g.moodBubbleDue(at, si) === false, 'T2 moodBubbleDue false when lifted');
  g.ui.lifted = false;
  g.ui.liftDrop = { t: 0.1, fromX: 100, fromY: 200 };
  assert(g.moodBubbleDue(at, si) === false, 'T2 moodBubbleDue false when liftDrop');
  g.ui.liftDrop = null;
  g.ui.holding = true;
  assert(g.moodBubbleDue(at, si) === false, 'T2 moodBubbleDue false when holding');
  g.ui.holding = false;
  g.ui.hugGlow = 1.0;
  assert(g.moodBubbleDue(at, si) === false, 'T2 moodBubbleDue false when hugGlow>0');
  g.ui.hugGlow = 0;
  g.ui.petGlow = 2.0;
  assert(g.moodBubbleDue(at, si) === false, 'T2 moodBubbleDue false when petGlow>0');
  g.ui.petGlow = 0;
  // 强烈情绪事件（miss）：missedDay/missedGap 触发 miss mood → ev + key=miss → 不冒
  // 注意 miss 分支优先级低于 sleepy slot；用一个 calm/curious 的 slot 才能命中 miss
  g.ui.slotOverride = 1; // calm slot
  h.stepFrame(3000);
  g.state.missedDay = g.todayKey();
  g.state.missedGap = 2;
  h.stepFrame(4000);
  var moodMiss = g.liveMood(1, true);
  assert(moodMiss.ev === true && moodMiss.key === 'miss', 'T2 miss mood ev=true, got ' + JSON.stringify(moodMiss));
  assert(g.moodBubbleDue(g.anim.t, 1) === false, 'T2 moodBubbleDue false when mood is miss (ev+key=miss)');
  g.state.missedDay = ''; g.state.missedGap = 0;
  // 好客 mood：currentGuest 返回非 null → mood.key=happy, label=好客, ev=true → 不冒
  g.receiveVisit({ cap: 'green', msg: 'hi' });
  h.stepFrame(5000);
  var moodGuest = g.liveMood(1, true);
  assert(moodGuest.ev === true && moodGuest.label === '好客', 'T2 guest mood ev=true label=好客, got ' + JSON.stringify(moodGuest));
  assert(g.moodBubbleDue(g.anim.t, 1) === false, 'T2 moodBubbleDue false when mood is 好客 (ev+label=好客)');
  g.ui.slotOverride = -1;
}

// ---------- 3. 冒气泡 + 生命衰减：推进到一拍边界冒出，超过 BUBBLE_LIFE 清空 ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  h.stepFrame(1000);
  g.closeOtherPanels();
  // 用 slotOverride=1（calm slot）确保 mood 非 ev
  g.ui.slotOverride = 1;
  h.stepFrame(2000);
  // 多步推进直到冒出（最多推 60 秒内寻找一次冒出帧）
  var found = false;
  for (var k = 0; k < 240; k++) {
    h.stepFrame(3000 + k * 250);
    if (g.ui.moodBubble && g.ui.moodBubble.line) { found = true; break; }
  }
  assert(found, 'T3 moodBubble forms with non-empty line within ~60s, got ' + (g.ui.moodBubble && g.ui.moodBubble.line));
  if (found) {
    var bb = g.ui.moodBubble;
    assert(typeof bb.line === 'string' && bb.line.length > 0 && bb.line.length <= 12, 'T3 bubble line ≤12 chars: "' + bb.line + '"');
    assert(typeof bb.key === 'string' && bb.key.length > 0, 'T3 bubble key non-empty: ' + bb.key);
    assert(bb.t > 0 && bb.t <= g.BUBBLE_LIFE + 0.01, 'T3 bubble life t∈(0,BUBBLE_LIFE]: ' + bb.t);
    // 衰减：步进超过 BUBBLE_LIFE 秒后清空（stepFrame 内部 dt clamp 0.25，一次步进远超 LIFE 时
    // 多帧推进，每帧减 dt 直到 moodBubble.t<=0 清空）
    var curAt = g.anim.t;
    var target = curAt + g.BUBBLE_LIFE + 2;
    // 分小步推进（每步 250ms）直到 moodBubble 清空或到达目标
    var steps = 0;
    while (g.ui.moodBubble && steps < 200) {
      curAt = g.anim.t;
      h.stepFrame((curAt + 0.25) * 1000);
      steps++;
      if (g.anim.t >= target) break;
    }
    assert(!g.ui.moodBubble, 'T3 moodBubble cleared after BUBBLE_LIFE+ seconds (steps=' + steps + ', anim.t=' + g.anim.t + ')');
  }
  g.ui.slotOverride = -1;
}

// ---------- 4. 渲染无 error：7 种情形各 stepFrame ----------
{
  const cases = [
    { name: 'default home', setup: function (g) { g.ui.tab = 'home'; } },
    { name: 'bubble showing', setup: function (g) { g.ui.tab = 'home'; g.ui.moodBubble = { line: '有点困了…', key: 'sleepy', t: 3.0, w: 80, x: 187, y: 120 }; } },
    { name: 'lifted', setup: function (g) { g.ui.tab = 'home'; g.ui.lifted = true; g.ui.liftX = 120; g.ui.liftY = 220; } },
    { name: 'liftDrop', setup: function (g) { g.ui.tab = 'home'; g.ui.liftDrop = { t: 0.1, fromX: 100, fromY: 200 }; } },
    { name: 'hugGlow>0', setup: function (g) { g.ui.tab = 'home'; g.ui.hugGlow = 1.0; } },
    { name: 'with guest', setup: function (g) { g.ui.tab = 'home'; g.receiveVisit({ cap: 'green', msg: 'hi' }); } },
    { name: 'owned=3', setup: function (g) { setOwned(g, ['red', 'blue', 'purple']); g.state.active = 'red'; g.ui.tab = 'home'; } }
  ];
  for (var c = 0; c < cases.length; c++) {
    const h = boot();
    const g = h.g;
    setOwned(g, ['red']);
    g.state.active = 'red';
    h.stepFrame(1000);
    g.closeOtherPanels();
    cases[c].setup(g);
    h.stepFrame(2000);
    assert(h.errs() === 0, 'T4 ' + cases[c].name + ' renders without error, errs=' + h.errs());
    g.ui.lifted = false; g.ui.liftDrop = null; g.ui.hugGlow = 0; g.ui.moodBubble = null;
  }
}

// ---------- 5. 气泡热点与 petHot 并存：气泡显示时气泡热点在 isPet 之后注册；气泡消失后无气泡热点 ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  h.stepFrame(1000);
  g.closeOtherPanels();
  h.stepFrame(2000);
  // 手动置气泡显示
  g.ui.moodBubble = { line: '有点困了…', key: 'sleepy', t: 3.0, w: 80, x: 187, y: 130 };
  h.stepFrame(3000);
  var hs = g.hotspots || [];
  var petIdx = -1, bubbleIdx = -1;
  for (var i = 0; i < hs.length; i++) {
    if (hs[i].isPet && petIdx < 0) petIdx = i;
    if (hs[i].isBubble && bubbleIdx < 0) bubbleIdx = i;
  }
  assert(petIdx >= 0, 'T5 petHot registered, idx=' + petIdx);
  assert(bubbleIdx >= 0, 'T5 bubble hotspot registered, idx=' + bubbleIdx);
  assert(bubbleIdx > petIdx, 'T5 bubble hotspot registered AFTER petHot (逆序命优先): pet=' + petIdx + ' bubble=' + bubbleIdx);
  // 气泡热点是小热点（bbox ≤ 200 宽，非全屏）
  assert(hs[bubbleIdx].w <= 200, 'T5 bubble hotspot is small (not full-screen): w=' + hs[bubbleIdx].w);
  // 清气泡：下一帧无气泡热点，petHot 仍在。注意 moodBubble 清空需要等 frame 衰减块执行，
  // stepFrame 后 ui.moodBubble 为 null，drawHomeMoodBubble 不再注册气泡热点。
  g.ui.moodBubble = null;
  h.stepFrame(4000);
  // 再步进一帧让 hotspots 重建（stepFrame 内的 drawHome 会重新注册热点）
  h.stepFrame(5000);
  var hs2 = g.hotspots || [];
  var petIdx2 = -1, bubbleIdx2 = -1;
  for (var j = 0; j < hs2.length; j++) {
    if (hs2[j].isPet && petIdx2 < 0) petIdx2 = j;
    if (hs2[j].isBubble && bubbleIdx2 < 0) bubbleIdx2 = j;
  }
  assert(petIdx2 >= 0, 'T5 petHot still registered after bubble cleared');
  assert(bubbleIdx2 < 0, 'T5 no bubble hotspot after bubble cleared');
}

// ---------- 6. respondBubble：手动置气泡后 tap 接话，toast 出现、petGlow≈2.0、气泡清空 ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  g.state.petCount = 5;
  h.stepFrame(1000);
  g.closeOtherPanels();
  h.stepFrame(2000);
  g.ui.moodBubble = { line: '有点困了…', key: 'sleepy', t: 3.0, w: 80, x: 187, y: 130 };
  h.stepFrame(3000);
  // 找气泡热点并 tap
  var hs = g.hotspots || [];
  var bubbleHot = null;
  for (var i = 0; i < hs.length; i++) {
    if (hs[i].isBubble) { bubbleHot = hs[i]; break; }
  }
  assert(!!bubbleHot, 'T6 bubble hotspot found for tap');
  if (bubbleHot) {
    var bx = bubbleHot.x + bubbleHot.w / 2;
    var by = bubbleHot.y + bubbleHot.h / 2 + g.TOP;
    // 直接调 fn()（与 onTouchEnd 命中后调 fn() 同语义）—— 不走 tapAt 因为 tapAt 的 start/end 里
    // onTouchEnd 里 dragged 可能残留，且 petHot 闭包注册在气泡之前会被逆序命中后的气泡覆盖。
    bubbleHot.fn();
    assert(typeof g.ui.toast === 'string' && g.ui.toast.length > 0, 'T6 respondBubble sets toast: "' + g.ui.toast + '"');
    assert(g.ui.petGlow > 0 && Math.abs(g.ui.petGlow - 2.0) < 0.01, 'T6 petGlow≈2.0 after respond, got ' + g.ui.petGlow);
    assert(!g.ui.moodBubble, 'T6 moodBubble cleared after respond');
    // 接话内容来自对应 mood key 的 MOOD_BUBBLE_RESPOND 池
    var pool = g.MOOD_BUBBLE_RESPOND['sleepy'];
    assert(pool && pool.indexOf(g.ui.toast) >= 0, 'T6 respond toast from MOOD_BUBBLE_RESPOND[sleepy]: "' + g.ui.toast + '"');
  }
}

// ---------- 7. 不泄漏：doShare('daily') 成功且 todaySnapshot 不含 moodBubble 字段；分享卡 500×400 落盘 ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  h.stepFrame(1000);
  g.closeOtherPanels();
  // 先确保气泡有显示过
  g.ui.moodBubble = { line: '有点困了…', key: 'sleepy', t: 3.0, w: 80, x: 187, y: 130 };
  h.stepFrame(2000);
  // 清气泡再 doShare（避免气泡态影响）—— 但这里验证 doShare 不读 moodBubble
  g.ui.moodBubble = null;
  h.stepFrame(3000);
  g.doShare('daily', {});
  var tc = h.tempCalls();
  assert(tc.length >= 1, 'T7 doShare produced a temp file call, got ' + tc.length);
  if (tc.length) {
    var last = tc[tc.length - 1];
    assert(last.width === 500 && last.height === 400, 'T7 share card is 500x400, got ' + last.width + 'x' + last.height);
  }
  // todaySnapshot 不含 moodBubble 字段
  var snap = g.todaySnapshot();
  assert(snap.moodBubble === undefined && snap.bubble === undefined, 'T7 todaySnapshot does not include moodBubble/bubble, got ' + JSON.stringify(snap));
  // 源码断言：drawShareCard 不引用 moodBubble / drawHomeMoodBubble
  var iShare = srcText.indexOf('function drawShareCard(');
  var bodyShare = srcText.slice(iShare, iShare + 2000);
  assert(bodyShare.indexOf('moodBubble') < 0 && bodyShare.indexOf('drawHomeMoodBubble') < 0, 'T7 drawShareCard does not reference moodBubble');
  // 晒一晒 groups 仍 40
  var mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    var count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T7 share sheet opts count 40, got ' + count);
  }
}

// ---------- 8. 源码断言：ES5 过；frame() 里 moodBubble 衰减块独立（不在 touchFx 块内） ----------
{
  // frame() 里 moodBubble 衰减块是独立新块（不并进 touchFx 的 if 块）
  var iFx = srcText.indexOf('if (ui.touchFx) {');
  var iLift = srcText.indexOf('if (ui.liftDrop) {');
  var iBubble = srcText.indexOf('if (ui.moodBubble) {');
  assert(iFx > 0 && iLift > 0 && iBubble > 0, 'T8 frame decay blocks present (touchFx/liftDrop/moodBubble)');
  // moodBubble 衰减块在 liftDrop 块之后（独立块）
  assert(iBubble > iLift, 'T8 moodBubble decay block is after liftDrop block (independent)');
  // 不在 touchFx 块内：touchFx 块在 liftDrop 之前，moodBubble 块在 liftDrop 之后 → 不嵌套
  var touchBlock = srcText.slice(iFx, iLift);
  assert(touchBlock.indexOf('moodBubble') < 0, 'T8 moodBubble decay NOT inside touchFx block');
  // BUBBLE_INTERVAL / BUBBLE_LIFE 常量存在且合理
  assert(g_BUBBLE_INTERVAL() >= 15 && g_BUBBLE_INTERVAL() <= 30, 'T8 BUBBLE_INTERVAL in [15,30], got ' + g_BUBBLE_INTERVAL());
  assert(g_BUBBLE_LIFE() >= 3 && g_BUBBLE_LIFE() <= 7, 'T8 BUBBLE_LIFE in [3,7], got ' + g_BUBBLE_LIFE());
  // drawHomeMoodBubble 存在且在 drawHomeMushroom 末尾调用（drawHomeBuddies 之后、drawHomeAwaitNote 之前）
  assert(srcText.indexOf('function drawHomeMoodBubble(') >= 0, 'T8 drawHomeMoodBubble exists');
  var iBuddies = srcText.indexOf('drawHomeBuddies(t, si, mx, my, ms, cardY);');
  var iMoodBubble = srcText.indexOf('drawHomeMoodBubble(t, si, mx, my, ms, cardY);');
  var iAwait = srcText.indexOf('drawHomeAwaitNote(t, mx, my, ms, cardY);');
  assert(iBuddies > 0 && iMoodBubble > 0 && iAwait > 0, 'T8 call sites present');
  assert(iBuddies < iMoodBubble && iMoodBubble < iAwait, 'T8 drawHomeMoodBubble called between drawHomeBuddies and drawHomeAwaitNote');
  // respondBubble 存在
  assert(srcText.indexOf('function respondBubble(') >= 0, 'T8 respondBubble exists');
  // moodBubbleDue 存在
  assert(srcText.indexOf('function moodBubbleDue(') >= 0, 'T8 moodBubbleDue exists');
}

function g_BUBBLE_INTERVAL() {
  var m = srcText.match(/var BUBBLE_INTERVAL\s*=\s*(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : 0;
}
function g_BUBBLE_LIFE() {
  var m = srcText.match(/var BUBBLE_LIFE\s*=\s*(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : 0;
}

console.log(bad ? 'ROUND24 TESTS FAILED ' + bad : 'ROUND24 TESTS OK');
process.exit(bad ? 2 : 0);
