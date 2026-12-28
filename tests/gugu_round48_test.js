// Round-48: 午后小憩 + 多只关系网 sulk/makeup 与合拍偏好 回归
// 断言：BUDDY_TOGETHER 6 值 / buddyPairAffinity 确定性+顺序无关 / buddyTogetherMode affinity 过滤 sulk
//       / drawHomeBuddies sulk&makeup 位置+opts / makeup 共享心形 / napDue 真值 / 主菇 nap / 台词条 nap 句
//       / 源码契约零新存档字段 / drawHomeMushroom 尾调用序 / 晒一晒 39 / ES5。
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
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    Date: (function () {
      var RealDate = Date;
      var _fakeNow = 1000000;
      function GDate(a, b, c, d, e, f, ms) { if (a === undefined) return new RealDate(GDate.now()); return new RealDate(a, b, c, d, e, f, ms); }
      GDate.now = function () { return _fakeNow; };
      GDate.parse = RealDate.parse; GDate.UTC = RealDate.UTC; GDate.prototype = RealDate.prototype;
      GDate.setFakeNow = function (t) { _fakeNow = t; };
      return GDate;
    })(),
    Math, JSON, Object, Array, String, Number, Boolean, RegExp, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent, unescape, escape,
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
  function stepFrame(ms) { if (typeof ms === 'number') g.Date.setFakeNow(g.Date.now() + ms); if (frameCb) { const cb = frameCb; frameCb = null; cb(g.Date.now()); } }
  function fire(arr, ev) { arr.forEach(function (f) { f(ev); }); }
  return { g, th, stepFrame, fire, errs: () => errs, store };
}

function setOwned(g, ids) {
  g.state.owned = ids.map(function (id, i) { return { cap: id, day: '2026-12-2' + (i + 1) }; });
}

// ---------- 1. 表 / 函数 ----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.BUDDY_TOGETHER) && g.BUDDY_TOGETHER.length === 6, 'T1 BUDDY_TOGETHER len 6, got ' + (g.BUDDY_TOGETHER && g.BUDDY_TOGETHER.length));
  ['solo', 'sit', 'bump', 'lean', 'sulk', 'makeup'].forEach(function (m) {
    assert(g.BUDDY_TOGETHER.indexOf(m) >= 0, 'T1 BUDDY_TOGETHER contains ' + m);
  });
  assert(typeof g.buddyPairAffinity === 'function', 'T1 buddyPairAffinity is a function');
  assert(typeof g.napDue === 'function', 'T1 napDue is a function');
  assert(Array.isArray(g.NAP_LINES) && g.NAP_LINES.length >= 4, 'T1 NAP_LINES >= 4, got ' + (g.NAP_LINES && g.NAP_LINES.length));
  g.NAP_LINES.forEach(function (l) { assert(typeof l === 'string' && l.length > 0 && l.length <= 16, 'T1 NAP line len<=16: ' + l); });
}

// ---------- 2. buddyPairAffinity 确定性 + 顺序无关 + 范围 ----------
{
  const h = boot();
  const g = h.g;
  var td = g.todayKey();
  var ab = g.buddyPairAffinity(td, 'red', 'blue');
  var ab2 = g.buddyPairAffinity(td, 'red', 'blue');
  var ba = g.buddyPairAffinity(td, 'blue', 'red');
  assert(ab === ab2, 'T2 affinity deterministic');
  assert(ab === ba, 'T2 affinity order-independent (' + ab + ' vs ' + ba + ')');
  assert(ab >= 1 && ab <= 5, 'T2 affinity range 1..5, got ' + ab);
  // 不同对可以不同
  var cd = g.buddyPairAffinity(td, 'green', 'purple');
  assert(cd >= 1 && cd <= 5, 'T2 affinity cd range');
  // 全扫确认范围
  var caps = ['red', 'blue', 'green', 'purple', 'orange', 'yellow'];
  for (var i = 0; i < caps.length; i++) {
    for (var j = 0; j < caps.length; j++) {
      if (i === j) continue;
      var a = g.buddyPairAffinity(td, caps[i], caps[j]);
      var b = g.buddyPairAffinity(td, caps[j], caps[i]);
      assert(a === b, 'T2 all pairs order-independent ' + caps[i] + '/' + caps[j]);
      assert(a >= 1 && a <= 5, 'T2 all pairs in range ' + caps[i] + '/' + caps[j]);
    }
  }
  // 跨天可能变（只确认不抛错、仍 1..5）
  var a2 = g.buddyPairAffinity('2026-12-30', 'red', 'blue');
  assert(a2 >= 1 && a2 <= 5, 'T2 other-day affinity in range');
}

// ---------- 3. buddyTogetherMode 两参确定性 + affinity>=4 过滤 sulk ----------
{
  const h = boot();
  const g = h.g;
  var td = g.todayKey();
  // 两参确定性
  var a1 = g.buddyTogetherMode(td, 2, 5), a2 = g.buddyTogetherMode(td, 2, 5);
  assert(a1 === a2, 'T3 two-arg deterministic');
  // 无 affinity 全 6 mode 都能扫到
  var seen = {};
  for (var si = 0; si < 8; si++) {
    for (var b = 0; b < 256; b++) seen[g.buddyTogetherMode(td, si, b)] = true;
  }
  ['solo', 'sit', 'bump', 'lean', 'sulk', 'makeup'].forEach(function (m) {
    assert(seen[m], 'T3 no-affinity scan covers ' + m);
  });
  // affinity>=4 时全扫不返回 sulk
  var sulkHitHigh = false;
  for (var si2 = 0; si2 < 8; si2++) {
    for (var b2 = 0; b2 < 512; b2++) {
      var m2 = g.buddyTogetherMode(td, si2, b2, 4);
      if (m2 === 'sulk') { sulkHitHigh = true; break; }
    }
    if (sulkHitHigh) break;
  }
  assert(!sulkHitHigh, 'T3 affinity>=4 never returns sulk');
  // affinity>=4 时其它 5 mode 都仍可出现
  var seenH = {};
  for (var si3 = 0; si3 < 8; si3++) {
    for (var b3 = 0; b3 < 512; b3++) seenH[g.buddyTogetherMode(td, si3, b3, 4)] = true;
  }
  ['solo', 'sit', 'bump', 'lean', 'makeup'].forEach(function (m) {
    assert(seenH[m], 'T3 affinity>=4 still covers ' + m);
  });
  assert(!seenH['sulk'], 'T3 affinity>=4 seen map has no sulk');
  // affinity<4 时 sulk 可出现（已在上面 no-affinity 扫到）
  // affinity 与无 affinity 行为一致性：affinity<4 时结果与无 affinity 完全一致
  for (var si4 = 0; si4 < 8; si4++) {
    for (var b4 = 0; b4 < 64; b4++) {
      var noAff = g.buddyTogetherMode(td, si4, b4);
      var loAff = g.buddyTogetherMode(td, si4, b4, 1);
      assert(noAff === loAff, 'T3 affinity<4 equals no-affinity si=' + si4 + ' b=' + b4 + ' (' + noAff + ' vs ' + loAff + ')');
    }
  }
}

// ---------- 4. drawHomeBuddies sulk & makeup 位置 + opts ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  setOwned(g, ['red', 'blue', 'purple']);
  g.state.active = 'red';
  var td = g.todayKey();
  var mx = 187, my = 200, ms = 1, cardY = 84;

  function findBeatForModeAff(mode, affinity) {
    for (var si = 0; si < 8; si++) {
      for (var beat = 0; beat < 256; beat++) {
        if (g.buddyTogetherMode(td, si, beat, affinity) === mode) return { si: si, beat: beat };
      }
    }
    return null;
  }

  // ---- sulk：p0 brim @ (mx-95, my+32), p1 listen @ (mx+108, my+34)
  var fb = findBeatForModeAff('sulk', 1);
  assert(!!fb, 'T4 found sulk beat (affinity<4)');
  if (fb) {
    g.ui.slotOverride = fb.si;
    g.anim.t = fb.beat * g.IDLE_PERIOD + 1;
    var calls = [];
    g.drawMushroom = function () { calls.push(Array.prototype.slice.call(arguments)); };
    g.drawHomeBuddies(g.anim.t, fb.si, mx, my, ms, cardY);
    assert(calls.length === 2, 'T4 sulk draws 2 buddies, got ' + calls.length);
    if (calls.length === 2) {
      assert(Math.abs(calls[0][0] - (mx - 95)) < 0.01 && Math.abs(calls[0][1] - (my + 32)) < 0.01, 'T4 sulk p0 pos ' + calls[0][0] + ',' + calls[0][1]);
      assert(Math.abs(calls[1][0] - (mx + 108)) < 0.01 && Math.abs(calls[1][1] - (my + 34)) < 0.01, 'T4 sulk p1 pos ' + calls[1][0] + ',' + calls[1][1]);
      assert(calls[0][5].idle === 'brim', 'T4 sulk p0 idle brim, got ' + calls[0][5].idle);
      assert(calls[1][5].idle === 'listen', 'T4 sulk p1 idle listen, got ' + calls[1][5].idle);
      assert(calls[0][5].sit === undefined && calls[1][5].sit === undefined, 'T4 sulk no sit');
    }
    g.drawMushroom = null;
  }

  // ---- makeup：两只 opts.sit===1 @ (mx-70, my+36)/(mx+70, my+36)，距离 < lean
  fb = findBeatForModeAff('makeup', 1);
  assert(!!fb, 'T4 found makeup beat');
  if (fb) {
    g.ui.slotOverride = fb.si;
    g.anim.t = fb.beat * g.IDLE_PERIOD + 1;
    var calls2 = [];
    g.drawMushroom = function () { calls2.push(Array.prototype.slice.call(arguments)); };
    g.drawHomeBuddies(g.anim.t, fb.si, mx, my, ms, cardY);
    assert(calls2.length === 2, 'T4 makeup draws 2 buddies, got ' + calls2.length);
    if (calls2.length === 2) {
      assert(Math.abs(calls2[0][0] - (mx - 70)) < 0.01 && Math.abs(calls2[0][1] - (my + 36)) < 0.01, 'T4 makeup p0 pos ' + calls2[0][0] + ',' + calls2[0][1]);
      assert(Math.abs(calls2[1][0] - (mx + 70)) < 0.01 && Math.abs(calls2[1][1] - (my + 36)) < 0.01, 'T4 makeup p1 pos ' + calls2[1][0] + ',' + calls2[1][1]);
      assert(calls2[0][5].sit === 1 && calls2[1][5].sit === 1, 'T4 makeup both sit=1, got ' + calls2[0][5].sit + '/' + calls2[1][5].sit);
      var makeupGap = Math.abs(calls2[1][0] - calls2[0][0]);
      // lean gap = (mx+76)-(mx-84) = 160；makeup gap = (mx+70)-(mx-70) = 140 < 160
      assert(makeupGap < 160, 'T4 makeup closer than lean (gap ' + makeupGap + ' < 160)');
    }
    g.drawMushroom = null;
  }
}

// ---------- 5. makeup 共享心形只 makeup 画（源码锚点 + ctx 捕获） ----------
{
  // 源码契约：心形只在 together==='makeup' 时画
  var iHeart = srcText.indexOf("if (together === 'makeup') {");
  if (iHeart < 0) iHeart = srcText.indexOf('rgba(240,166,190,0.85)') - 200;
  assert(iHeart > 0, 'T5 makeup heart block anchor exists');
  var _hColor = srcText.indexOf('rgba(240,166,190,0.85)');
  var segHeart = srcText.slice(_hColor - 240, _hColor + 280); // review 修复后 base-alpha 一行使段长变长，窗口放宽
  assert(segHeart.indexOf("rgba(240,166,190,0.85)") > 0, 'T5 heart color pink');
  assert(segHeart.indexOf('Math.sin(t * 2)') > 0, 'T5 heart breathing sin(t*2)');
  assert(segHeart.indexOf('bezierCurveTo') > 0, 'T5 heart uses bezier');
  // 心形块必须在 drawHomeBuddies 内（drawMushroom 调用循环之后）
  var iBuddies = srcText.indexOf('function drawHomeBuddies');
  var iBuddiesEnd = srcText.indexOf('function dropMushroom');
  assert(iHeart > iBuddies && iHeart < iBuddiesEnd, 'T5 heart inside drawHomeBuddies');
  // solo/sit/bump/lean 不画心形：只一处 together==='makeup' 判定
  var heartJudges = (srcText.match(/together === 'makeup'/g) || []).length;
  assert(heartJudges >= 1, 'T5 makeup judge exists (got ' + heartJudges + ')');
  var iAfterLoop = srcText.indexOf('drawMushroom(bx, by, bs, picked[p]');
  var iHeartBlock = srcText.indexOf("if (together === 'makeup')", iAfterLoop);
  assert(iHeartBlock > iAfterLoop, 'T5 heart block after buddy draw loop');
}

// ---------- 6. napDue 真值表 ----------
{
  const h = boot();
  const g = h.g;
  var td = g.todayKey();
  // si!==3 全 false
  for (var si = 0; si < 8; si++) {
    if (si === 3) continue;
    for (var b = 0; b < 60; b++) assert(g.napDue(td, si, b) === false, 'T6 napDue false si=' + si + ' b=' + b);
  }
  // si===3 同窗（floor(beat/6)）一致
  for (var w = 0; w < 10; w++) {
    var baseBeat = w * 6;
    var v0 = g.napDue(td, 3, baseBeat);
    for (var k = 1; k < 6; k++) assert(g.napDue(td, 3, baseBeat + k) === v0, 'T6 si=3 same window w=' + w + ' k=' + k);
  }
  // 命中窗存在（扫到至少一个 true）
  var anyTrue = false;
  for (var b2 = 0; b2 < 60; b2++) if (g.napDue(td, 3, b2)) anyTrue = true;
  assert(anyTrue, 'T6 si=3 some window true');
  // 命中率约 1/5（6 拍窗取 %5===0）
  var hits = 0, total = 0;
  for (var b3 = 0; b3 < 600; b3++) { total++; if (g.napDue(td, 3, b3)) hits++; }
  // 6 拍窗 × 1/5 概率：约 1/30 的 beat 命中 → 600/30=20，容差
  assert(hits > 0 && hits < total / 2, 'T6 hit rate ~1/5 windows (got ' + hits + '/' + total + ')');
}

// ---------- 7. 主菇 nap：si===3 命中窗时 baseOpts idle==='nap' ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  g.ui.slotOverride = 3; // si===3
  setOwned(g, ['red', 'blue']);
  g.state.active = 'red';
  var td = g.todayKey();
  // 找一个 si===3 命中窗的 beat
  var napBeat = -1;
  for (var b = 0; b < 60; b++) { if (g.napDue(td, 3, b)) { napBeat = b; break; } }
  assert(napBeat >= 0, 'T7 found nap beat');
  if (napBeat >= 0) {
    var calls = [];
    g.drawMushroom = function () { calls.push(Array.prototype.slice.call(arguments)); };
    // 让 walkState 为 hold 相（默认初始化后不动）
    g.anim.t = napBeat * g.IDLE_PERIOD + 1;
    g.ui.walkState = { fromSpot: null, toSpot: { k: 'door', x: 0.3, y: 0.5, line: '' }, t0: 0, phase: 'hold', progress: 0 };
    g.ui.lifted = false; g.ui.liftDrop = null; g.ui.holding = false; g.ui.hugGlow = 0; g.ui.easterFx = null; g.ui.comingOver = null;
    // 直接调 drawHomeMushroom：参数 (t, si, slot, cap, moodState, idleAct, mx, my, ms, cardY, cardH)
    var slot = g.SLOTS[3];
    var cap = g.capById('red');
    var moodState = { key: 'calm', label: '平静', face: 'calm', why: '', ev: false };
    var idleAct = { k: 'look', text: '...' };
    g.drawHomeMushroom(g.anim.t, 3, slot, cap, moodState, idleAct, 187, 200, 1, 84, 286);
    // 主菇是第一个 drawMushroom 调用（来客也会画，但没来客）
    assert(calls.length >= 1, 'T7 main mushroom drawn');
    if (calls.length >= 1) {
      assert(calls[0][5].idle === 'nap', 'T7 nap window main idle=nap, got ' + calls[0][5].idle);
      assert(calls[0][5].idlePhase === 0, 'T7 nap window idlePhase=0, got ' + calls[0][5].idlePhase);
    }
    g.drawMushroom = null;
  }
  // 非命中窗 beat：idle = 原 idleAct.k
  var awakeBeat = -1;
  for (var b2 = 0; b2 < 60; b2++) { if (!g.napDue(td, 3, b2)) { awakeBeat = b2; break; } }
  if (awakeBeat >= 0) {
    var calls2 = [];
    g.drawMushroom = function () { calls2.push(Array.prototype.slice.call(arguments)); };
    g.anim.t = awakeBeat * g.IDLE_PERIOD + 1;
    g.ui.walkState = { fromSpot: null, toSpot: { k: 'door', x: 0.3, y: 0.5, line: '' }, t0: 0, phase: 'hold', progress: 0 };
    var slot2 = g.SLOTS[3];
    var cap2 = g.capById('red');
    var moodState2 = { key: 'calm', label: '平静', face: 'calm', why: '', ev: false };
    var idleAct2 = { k: 'look', text: '...' };
    g.drawHomeMushroom(g.anim.t, 3, slot2, cap2, moodState2, idleAct2, 187, 200, 1, 84, 286);
    if (calls2.length >= 1) {
      assert(calls2[0][5].idle === 'look', 'T7 awake window idle=actK (look), got ' + calls2[0][5].idle);
    }
    g.drawMushroom = null;
  }
  // si!==3 不 nap
  var calls3 = [];
  g.drawMushroom = function () { calls3.push(Array.prototype.slice.call(arguments)); };
  g.ui.slotOverride = 1;
  g.anim.t = napBeat * g.IDLE_PERIOD + 1;
  g.ui.walkState = { fromSpot: null, toSpot: { k: 'door', x: 0.3, y: 0.5, line: '' }, t0: 0, phase: 'hold', progress: 0 };
  var slot3 = g.SLOTS[1];
  var cap3 = g.capById('red');
  var moodState3 = { key: 'calm', label: '平静', face: 'calm', why: '', ev: false };
  var idleAct3 = { k: 'look', text: '...' };
  g.drawHomeMushroom(g.anim.t, 1, slot3, cap3, moodState3, idleAct3, 187, 200, 1, 84, 286);
  if (calls3.length >= 1) {
    assert(calls3[0][5].idle !== 'nap', 'T7 si!=3 not nap, got ' + calls3[0][5].idle);
  }
  g.drawMushroom = null;
}

// ---------- 8. 主菇 nap：拎起/彩蛋期间不 nap ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  g.ui.slotOverride = 3;
  setOwned(g, ['red', 'blue']);
  g.state.active = 'red';
  var td = g.todayKey();
  var napBeat = -1;
  for (var b = 0; b < 60; b++) { if (g.napDue(td, 3, b)) { napBeat = b; break; } }
  if (napBeat >= 0) {
    // 拎起时不 nap
    g.anim.t = napBeat * g.IDLE_PERIOD + 1;
    g.ui.walkState = { fromSpot: null, toSpot: { k: 'door', x: 0.3, y: 0.5, line: '' }, t0: 0, phase: 'hold', progress: 0 };
    g.ui.lifted = true; g.ui.liftX = 150; g.ui.liftY = 150;
    var calls = [];
    g.drawMushroom = function () { calls.push(Array.prototype.slice.call(arguments)); };
    var slot = g.SLOTS[3]; var cap = g.capById('red');
    var ms = { key: 'calm', label: '平静', face: 'calm', why: '', ev: false };
    var ia = { k: 'look', text: '...' };
    g.drawHomeMushroom(g.anim.t, 3, slot, cap, ms, ia, 187, 200, 1, 84, 286);
    if (calls.length >= 1) assert(calls[0][5].idle !== 'nap', 'T8 lifted not nap, got ' + calls[0][5].idle);
    g.ui.lifted = false;
    // 彩蛋时不 nap
    g.ui.easterFx = { pose: 'roll', t: 1 };
    calls.length = 0;
    g.drawHomeMushroom(g.anim.t, 3, slot, cap, ms, ia, 187, 200, 1, 84, 286);
    if (calls.length >= 1) assert(calls[0][5].idle !== 'nap', 'T8 easter not nap, got ' + calls[0][5].idle);
    g.ui.easterFx = null;
    // 走动期不 nap
    g.ui.walkState = { fromSpot: { k: 'door' }, toSpot: { k: 'lamp' }, t0: 0, phase: 'walk', progress: 0.5 };
    calls.length = 0;
    g.drawHomeMushroom(g.anim.t, 3, slot, cap, ms, ia, 187, 200, 1, 84, 286);
    if (calls.length >= 1) assert(calls[0][5].idle !== 'nap', 'T8 walking not nap, got ' + calls[0][5].idle);
    g.drawMushroom = null;
  }
}

// ---------- 9. 台词条 nap 句 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  g.ui.slotOverride = 3;
  setOwned(g, ['red', 'blue']);
  g.state.active = 'red';
  var td = g.todayKey();
  // 找一个 si===3 命中窗的偶数 beat
  var napEvenBeat = -1;
  for (var b = 0; b < 120; b++) { if (g.napDue(td, 3, b) && b % 2 === 0) { napEvenBeat = b; break; } }
  assert(napEvenBeat >= 0, 'T9 found nap even beat');
  if (napEvenBeat >= 0) {
    // 源码契约：NAP_LINES 进台词条链
    var iNap = srcText.indexOf("NAP_LINES[hashStr('napline|'");
    assert(iNap > 0, 'T9 nap line source anchor exists');
    // drawHome 直接渲染取 line 困难（需要全 mock），改用源码契约 + napDue 驱动的间接验证：
    // 确认台词条链里 nap 分支在 ev 之后、节气之前
    var iEv = srcText.indexOf("else if (moodState.ev && beat % 2 === 0) line = moodState.why;");
    var iTerm = srcText.indexOf("else if (tmNow && beat % 2 === 0) line = termCompanyLine(tmNow);");
    assert(iNap > iEv && iNap < iTerm, 'T9 nap branch between ev and term');
    // 选句确定性：同窗同句
    var line1 = g.NAP_LINES[g.hashStr('napline|' + td + '|' + Math.floor(napEvenBeat / 6)) % g.NAP_LINES.length];
    var line2 = g.NAP_LINES[g.hashStr('napline|' + td + '|' + Math.floor(napEvenBeat / 6)) % g.NAP_LINES.length];
    assert(line1 === line2, 'T9 nap line deterministic same window');
    assert(g.NAP_LINES.indexOf(line1) >= 0, 'T9 nap line from NAP_LINES');
  }
  // si!==3 的 nap 分支不生效：源码里 napDue si!==3 返 false → _napNowLine 假 → 不进 nap 分支
  assert(g.napDue(td, 1, 0) === false, 'T9 si!=3 napDue false');
}

// ---------- 10. 源码契约：零新存档字段 + 尾调用序 + 晒 39 + ES5 ----------
{
  assert(srcText.indexOf('state.nap') < 0, 'T10 no state.nap');
  assert(srcText.indexOf('state.sulk') < 0, 'T10 no state.sulk');
  assert(srcText.indexOf('state.affinity') < 0, 'T10 no state.affinity');
  assert(srcText.indexOf('state.makeup') < 0, 'T10 no state.makeup');
  assert(srcText.indexOf('state.buddyPair') < 0, 'T10 no state.buddyPair');
  // drawHomeMushroom 尾调用序未动：函数体内（到下一个 function drawHomeGarden 之前）三调用按序
  var iMush = srcText.indexOf('function drawHomeMushroom');
  var iMushEnd = srcText.indexOf('function drawHomeGarden');
  var segTail = srcText.slice(iMush, iMushEnd);
  var iAwait = segTail.indexOf('drawHomeAwaitNote(t, mx, my, ms, cardY);');
  var iEnc = segTail.indexOf('drawHomeEncounter(t, si, cardY);');
  var iGarden = segTail.indexOf('drawHomeGarden(t, cardY, cardH);');
  assert(iAwait > 0 && iEnc > 0 && iGarden > 0 && iAwait < iEnc && iEnc < iGarden, 'T10 tail call order preserved (AwaitNote<Encounter<Garden), got ' + iAwait + '/' + iEnc + '/' + iGarden);
  // 晒一晒 39
  var iSheet = srcText.indexOf('function drawShareSheet');
  var iRec = srcText.indexOf('var recPicks = shareTodayPicks();', iSheet);
  var seg = srcText.slice(iSheet, iRec);
  var labelCount = (seg.match(/\{ label:/g) || []).length;
  assert(labelCount === 40, 'T10 share sheet 40 opts, got ' + labelCount);
  // ES5：新段无 let/const/arrow/模板串（拆分后 BUDDY_TOGETHER 在 data.js，buddies 函数在 game.js）
  var seg1 = _dataJs.slice(_dataJs.indexOf('var BUDDY_TOGETHER = ['), _dataJs.indexOf('// 多轮碎聊（round 52）'))
    + '\n' + src.slice(src.indexOf('function buddyTogetherMode('), src.indexOf('function drawHomeBuddies'));
  assert(seg1.length > 400, 'T10 buddies block located');
  assert(!/\b(let|const)\s/.test(seg1), 'T10 no let/const in buddies block');
  assert(seg1.indexOf('=>') < 0, 'T10 no arrow in buddies block');
  assert(seg1.indexOf('`') < 0, 'T10 no template literal in buddies block');
  var seg2 = _dataJs.slice(_dataJs.indexOf('var NAP_LINES'), _dataJs.indexOf('var NAP_LINES') + 400);
  assert(!/\b(let|const)\s/.test(seg2), 'T10 no let/const in nap block');
}

// ---------- 11. 长渲染 home + 各 mode + guest 无错 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  setOwned(g, ['red', 'blue', 'purple', 'green']);
  g.state.active = 'red';
  g.state.coins = 300;
  // 200 帧
  for (var i = 0; i < 200; i++) {
    h.stepFrame(900);
    if (h.errs() > 0) break;
  }
  assert(h.errs() === 0, 'T11 200-frame home no errs, got ' + h.errs());
  // 各 si 各 20 帧
  for (var si = 0; si < 8; si++) {
    g.ui.slotOverride = si;
    for (var f = 0; f < 20; f++) {
      h.stepFrame(900);
      if (h.errs() > 0) break;
    }
    assert(h.errs() === 0, 'T11 si=' + si + ' no errs, got ' + h.errs());
  }
  // 开 visit 面板穿插
  g.ui.slotOverride = 3;
  g.receiveVisit({ cap: 'green', msg: '来看看你' });
  for (var f2 = 0; f2 < 20; f2++) h.stepFrame(900);
  assert(h.errs() === 0, 'T11 visit panel no errs, got ' + h.errs());
}

if (bad === 0) console.log('ROUND48 TESTS OK');
else console.log('ROUND48 TESTS FAILED ' + bad);
process.exit(bad ? 1 : 0);
