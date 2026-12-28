// Round-40: 多只共处行为（并排坐 / 碰伞 / 靠一下）回归
// 断言：BUDDY_TOGETHER 表 / buddyTogetherMode 确定性 / 各 mode 位置+opts /
//       有客或单只走 solo 原样 / 跨 boot 确定性 / 长渲染无错 / 契约不泄漏 / 分享卡回归。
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
  function stepFrame() { if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); } }
  function fire(arr, ev) { arr.forEach(function (f) { f(ev); }); }
  return { g, th, stepFrame, fire, errs: () => errs, shareCalls, tempCalls, store };
}

function setOwned(g, ids) {
  g.state.owned = ids.map(function (id, i) { return { cap: id, day: '2026-12-2' + (i + 1) }; });
}

// 找每个 mode 对应的 (si, beat)；直接扫 (si, beat) 用 buddyTogetherMode 复算
function findBeatFor(g, mode) {
  for (var si = 0; si < 8; si++) {
    for (var beat = 0; beat < 64; beat++) {
      if (g.buddyTogetherMode(g.todayKey(), si, beat) === mode) return { si: si, beat: beat };
    }
  }
  return null;
}

// ---------- 1. 表 / 函数 ----------
{
  const h = boot();
  const g = h.g;
  // round 48 起 BUDDY_TOGETHER 扩为 6 元（+ sulk/makeup）；两参调用仍确定、仍每 2 拍判定。
  assert(Array.isArray(g.BUDDY_TOGETHER) && g.BUDDY_TOGETHER.length === 6, 'T1 BUDDY_TOGETHER len 6, got ' + (g.BUDDY_TOGETHER && g.BUDDY_TOGETHER.length));
  ['solo', 'sit', 'bump', 'lean', 'sulk', 'makeup'].forEach(function (m) {
    assert(g.BUDDY_TOGETHER.indexOf(m) >= 0, 'T1 BUDDY_TOGETHER contains ' + m);
  });
  assert(typeof g.buddyTogetherMode === 'function', 'T1 buddyTogetherMode is a function');
  // 确定性：同输入重复一致
  var td = g.todayKey();
  var a1 = g.buddyTogetherMode(td, 2, 5), a2 = g.buddyTogetherMode(td, 2, 5);
  assert(a1 === a2, 'T1 buddyTogetherMode deterministic for same input');
  // 扫一组 beat 覆盖全部 6 种 mode（round 48 起扫描窗加大到 256）
  var seen = {};
  for (var si = 0; si < 8; si++) {
    for (var b = 0; b < 256; b++) seen[g.buddyTogetherMode(td, si, b)] = true;
  }
  ['solo', 'sit', 'bump', 'lean', 'sulk', 'makeup'].forEach(function (m) {
    assert(seen[m], 'T1 scan covers mode ' + m);
  });
  // 每 2 拍判定一次：beat 0 与 beat 1 同 mode，beat 2 与 beat 3 同 mode
  for (var s2 = 0; s2 < 8; s2++) {
    var m0 = g.buddyTogetherMode(td, s2, 0), m1 = g.buddyTogetherMode(td, s2, 1);
    assert(m0 === m1, 'T1 si=' + s2 + ' beat 0/1 share mode (hash floor(beat/2))');
    var m2 = g.buddyTogetherMode(td, s2, 2), m3 = g.buddyTogetherMode(td, s2, 3);
    assert(m2 === m3, 'T1 si=' + s2 + ' beat 2/3 share mode (hash floor(beat/2))');
  }
}

// ---------- 2. 各 mode 位置 + opts（stub drawMushroom 捕获调用）----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  g.ui.slotOverride = 1; // 固定一个时段避免 realIdx 波动
  setOwned(g, ['red', 'blue', 'purple']);
  g.state.active = 'red';
  var td = g.todayKey();
  var calls = [];
  g.drawMushroom = function () { calls.push(Array.prototype.slice.call(arguments)); };
  var mx = 187, my = 200, ms = 1, cardY = 84;

  // ---- solo：原版位置，opts 无 sit，idle 为原 actK
  var fb = findBeatFor(g, 'solo');
  assert(!!fb, 'T2 found solo beat');
  if (fb) {
    g.ui.slotOverride = fb.si;
    g.anim.t = fb.beat * g.IDLE_PERIOD + 1;
    calls.length = 0;
    g.drawHomeBuddies(g.anim.t, fb.si, mx, my, ms, cardY);
    assert(calls.length === 2, 'T2 solo draws 2 buddies, got ' + calls.length);
    if (calls.length === 2) {
      assert(Math.abs(calls[0][0] - (mx - 100)) < 0.01 && Math.abs(calls[0][1] - (my + 30)) < 0.01, 'T2 solo p0 pos ' + calls[0][0] + ',' + calls[0][1]);
      assert(Math.abs(calls[1][0] - (mx + 110)) < 0.01 && Math.abs(calls[1][1] - (my + 38)) < 0.01, 'T2 solo p1 pos ' + calls[1][0] + ',' + calls[1][1]);
      assert(calls[0][5].sit === undefined && calls[1][5].sit === undefined, 'T2 solo no sit');
      // idle 仍等于原 actK 哈希复算
      var seed = g.hashStr(td + '|buddies|' + fb.si);
      var candIds = ['blue', 'purple'];
      var i0 = (seed + 0) % candIds.length;
      var p0id = candIds[i0];
      var pool1 = candIds.slice(); pool1.splice(i0, 1);
      var p1id = pool1[0];
      var act0 = g.IDLE_ACTS[(g.hashStr(td + '|buddy|' + p0id + '|' + Math.floor(fb.beat / 2)) % g.IDLE_ACTS.length)].k;
      var act1 = g.IDLE_ACTS[(g.hashStr(td + '|buddy|' + p1id + '|' + Math.floor(fb.beat / 2)) % g.IDLE_ACTS.length)].k;
      assert(calls[0][5].idle === act0, 'T2 solo p0 idle = actK (' + act0 + '), got ' + calls[0][5].idle);
      assert(calls[1][5].idle === act1, 'T2 solo p1 idle = actK (' + act1 + '), got ' + calls[1][5].idle);
      assert(Math.abs(calls[0][5].idlePhase - ((g.anim.t / g.IDLE_PERIOD) % 1)) < 1e-9, 'T2 solo p0 idlePhase = raw phase');
    }
  }

  // ---- sit：两只 opts.sit === 1、by 同高、x 靠拢（mx-72 / mx+82）
  fb = findBeatFor(g, 'sit');
  assert(!!fb, 'T2 found sit beat');
  if (fb) {
    g.ui.slotOverride = fb.si;
    g.anim.t = fb.beat * g.IDLE_PERIOD + 1;
    calls.length = 0;
    g.drawHomeBuddies(g.anim.t, fb.si, mx, my, ms, cardY);
    assert(calls.length === 2, 'T2 sit draws 2 buddies');
    if (calls.length === 2) {
      assert(calls[0][5].sit === 1 && calls[1][5].sit === 1, 'T2 sit both opts.sit === 1, got ' + calls[0][5].sit + '/' + calls[1][5].sit);
      assert(Math.abs(calls[0][0] - (mx - 72)) < 0.01 && Math.abs(calls[1][0] - (mx + 82)) < 0.01, 'T2 sit x ' + calls[0][0] + ',' + calls[1][0]);
      assert(Math.abs(calls[0][1] - calls[1][1]) < 0.01 && Math.abs(calls[0][1] - (my + 36)) < 0.01, 'T2 sit same height my+36, got ' + calls[0][1] + '/' + calls[1][1]);
    }
  }

  // ---- bump：两只 idle === 'bounce' 且 idlePhase 差 0.5
  fb = findBeatFor(g, 'bump');
  assert(!!fb, 'T2 found bump beat');
  if (fb) {
    g.ui.slotOverride = fb.si;
    g.anim.t = fb.beat * g.IDLE_PERIOD + 1;
    calls.length = 0;
    g.drawHomeBuddies(g.anim.t, fb.si, mx, my, ms, cardY);
    assert(calls.length === 2, 'T2 bump draws 2 buddies');
    if (calls.length === 2) {
      assert(calls[0][5].idle === 'bounce' && calls[1][5].idle === 'bounce', 'T2 bump idle bounce, got ' + calls[0][5].idle + '/' + calls[1][5].idle);
      var ph0 = calls[0][5].idlePhase, ph1 = calls[1][5].idlePhase;
      var dph = Math.abs(ph0 - ph1);
      assert(Math.abs(dph - 0.5) < 1e-6 || Math.abs(dph - 0.5) < 1e-6, 'T2 bump idlePhase offset 0.5, got diff ' + dph + ' (' + ph0 + ',' + ph1 + ')');
      assert(Math.abs(calls[0][0] - (mx - 88)) < 0.01 && Math.abs(calls[1][0] - (mx + 98)) < 0.01, 'T2 bump x ' + calls[0][0] + ',' + calls[1][0]);
      assert(Math.abs(calls[0][1] - (my + 32)) < 0.01 && Math.abs(calls[1][1] - (my + 32)) < 0.01, 'T2 bump y my+32');
    }
  }

  // ---- lean：p1 idle === 'sway'、x 靠拢（mx-84 / mx+76）；p0 保持原 actK
  fb = findBeatFor(g, 'lean');
  assert(!!fb, 'T2 found lean beat');
  if (fb) {
    g.ui.slotOverride = fb.si;
    g.anim.t = fb.beat * g.IDLE_PERIOD + 1;
    calls.length = 0;
    g.drawHomeBuddies(g.anim.t, fb.si, mx, my, ms, cardY);
    assert(calls.length === 2, 'T2 lean draws 2 buddies');
    if (calls.length === 2) {
      assert(calls[1][5].idle === 'sway', 'T2 lean p1 idle sway, got ' + calls[1][5].idle);
      assert(Math.abs(calls[0][0] - (mx - 84)) < 0.01 && Math.abs(calls[1][0] - (mx + 76)) < 0.01, 'T2 lean x ' + calls[0][0] + ',' + calls[1][0]);
      assert(Math.abs(calls[0][1] - (my + 34)) < 0.01 && Math.abs(calls[1][1] - (my + 34)) < 0.01, 'T2 lean y my+34');
      // p0 保持原 actK
      var seedL = g.hashStr(td + '|buddies|' + fb.si);
      var candIdsL = ['blue', 'purple'];
      var i0L = (seedL + 0) % candIdsL.length;
      var p0idL = candIdsL[i0L];
      var act0L = g.IDLE_ACTS[(g.hashStr(td + '|buddy|' + p0idL + '|' + Math.floor(fb.beat / 2)) % g.IDLE_ACTS.length)].k;
      if (act0L !== 'sway') assert(calls[0][5].idle === act0L, 'T2 lean p0 keeps actK (' + act0L + '), got ' + calls[0][5].idle);
    }
  }
  g.drawMushroom = null;
}

// ---------- 3. 来客 / 单只：走 solo 原样 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  g.ui.slotOverride = 1;
  setOwned(g, ['red', 'blue', 'purple']);
  g.state.active = 'red';
  g.receiveVisit({ cap: 'green', msg: '来看看你' });
  assert(!!g.guestCap(), 'T3 guest set');
  var calls = [];
  g.drawMushroom = function () { calls.push(Array.prototype.slice.call(arguments)); };
  // 用任意 beat（有客时无论 mode 都走 solo 原样）
  for (var si = 0; si < 8; si++) {
    for (var b = 0; b < 16; b++) {
      calls.length = 0;
      g.drawHomeBuddies(b * g.IDLE_PERIOD + 1, si, 187, 200, 1, 84);
      if (calls.length !== 1) { assert(false, 'T3 guest: exactly 1 buddy drawn, got ' + calls.length + ' si=' + si + ' b=' + b); break; }
      if (calls[0][5].sit !== undefined) { assert(false, 'T3 guest: no sit override'); break; }
      if (calls[0][5].idle === 'bounce' && false) {}
      if (Math.abs(calls[0][0] - (187 - 104)) > 0.01 || Math.abs(calls[0][1] - (200 + 30)) > 0.01) {
        assert(false, 'T3 guest pos should stay mx-104,my+30, got ' + calls[0][0] + ',' + calls[0][1]);
        break;
      }
    }
  }
  // owned<=1 → drawMushroom 0 次
  g.state.guest = null;
  setOwned(g, ['red']);
  g.state.active = 'red';
  calls.length = 0;
  g.drawHomeBuddies(1, 1, 187, 200, 1, 84);
  assert(calls.length === 0, 'T3 owned<=1 draws 0 buddies, got ' + calls.length);
  // 单只伙伴（owned=2）：即使 buddyTogetherMode 为 sit 也不启用 together（picked.length 1 → solo 原样）
  setOwned(g, ['red', 'blue']);
  g.state.active = 'red';
  var fbSit = findBeatFor(g, 'sit');
  calls.length = 0;
  g.drawHomeBuddies(fbSit.beat * g.IDLE_PERIOD + 1, fbSit.si, 187, 200, 1, 84);
  assert(calls.length === 1, 'T3 single buddy draws 1');
  if (calls.length === 1) {
    assert(Math.abs(calls[0][0] - (187 - 100)) < 0.01 && Math.abs(calls[0][1] - (200 + 30)) < 0.01, 'T3 single buddy solo pos mx-100,my+30, got ' + calls[0][0] + ',' + calls[0][1]);
    assert(calls[0][5].sit === undefined, 'T3 single buddy no sit');
    assert(calls[0][5].idle !== 'bounce' || g.IDLE_ACTS[(g.hashStr(g.todayKey() + '|buddy|' + 'blue' + '|' + Math.floor(fbSit.beat / 2)) % g.IDLE_ACTS.length)].k === 'bounce', 'T3 single buddy idle is actK not forced bounce');
  }
  g.drawMushroom = null;
}

// ---------- 4. 确定性跨 boot：同 mode 输入两次 drawHomeBuddies 捕获参数一致 ----------
{
  const h1 = boot();
  const g1 = h1.g;
  g1.closeOtherPanels(); g1.ui.tab = 'home';
  setOwned(g1, ['red', 'blue', 'purple']); g1.state.active = 'red';
  var fb = findBeatFor(g1, 'bump');
  var cap1 = [];
  g1.drawMushroom = function () { cap1.push(Array.prototype.slice.call(arguments)); };
  var t1 = fb.beat * g1.IDLE_PERIOD + 1;
  g1.drawHomeBuddies(t1, fb.si, 187, 200, 1, 84);

  const h2 = boot();
  const g2 = h2.g;
  g2.closeOtherPanels(); g2.ui.tab = 'home';
  setOwned(g2, ['red', 'blue', 'purple']); g2.state.active = 'red';
  var cap2 = [];
  g2.drawMushroom = function () { cap2.push(Array.prototype.slice.call(arguments)); };
  g2.drawHomeBuddies(t1, fb.si, 187, 200, 1, 84);
  assert(cap1.length === 2 && cap2.length === 2, 'T4 both boots captured 2 calls');
  if (cap1.length === 2 && cap2.length === 2) {
    for (var i = 0; i < 2; i++) {
      assert(cap1[i][0] === cap2[i][0] && cap1[i][1] === cap2[i][1], 'T4 boot parity pos #' + i);
      assert(cap1[i][3].id === cap2[i][3].id, 'T4 boot parity cap #' + i);
      assert(cap1[i][5].idle === cap2[i][5].idle && cap1[i][5].idlePhase === cap2[i][5].idlePhase, 'T4 boot parity opts #' + i);
    }
  }
}

// ---------- 5. 首页长渲染 + 热点 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  setOwned(g, ['red', 'blue', 'purple']);
  g.state.active = 'red';
  // 推 200 帧跨多个 beat 各 mode
  for (var i = 0; i < 200; i++) { g.anim.t += 0.7; h.stepFrame(); }
  assert(h.errs() === 0, 'T5 200 frames home errs=0, got ' + h.errs());
  var petHots = (g.hotspots || []).filter(function (x) { return x.isPet; }).length;
  assert(petHots === 1, 'T5 still exactly one pet hotspot, got ' + petHots);
  // 伙伴无热点：热点总数不随 owned 增加 — 对比 owned=1 与 owned=3 的热点数量
  var h1 = boot();
  const gA = h1.g; gA.closeOtherPanels(); gA.ui.tab = 'home';
  setOwned(gA, ['red']); gA.state.active = 'red';
  gA.ui.slotOverride = 0; h1.stepFrame();
  var countOwned1 = (gA.hotspots || []).length;
  gA.ui.slotOverride = 0;
  setOwned(gA, ['red', 'blue', 'purple']);
  h1.stepFrame();
  var countOwned3 = (gA.hotspots || []).length;
  assert(countOwned1 === countOwned3, 'T5 owned=3 adds no hotspots (owned1=' + countOwned1 + ' owned3=' + countOwned3 + ')');
  // 有 guest 渲染 errs=0
  g.receiveVisit({ cap: 'green', msg: '来看看你' });
  for (var k = 0; k < 30; k++) { g.anim.t += 0.7; h.stepFrame(); }
  assert(h.errs() === 0, 'T5 guest home render errs=0, got ' + h.errs());
}

// ---------- 6. 契约 ----------
{
  const h = boot();
  const g = h.g;
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T6 share sheet opts count 40, got ' + count);
  }
  assert(srcText.indexOf('|buddyto|') > 0, 'T6 sanity buddyto hash present');
  // 无新分享 kind：搜 shareTitle / shareCardSpec 无 buddy/together kind
  assert(srcText.indexOf("shareCardSpec('buddy") < 0 && srcText.indexOf("kind === 'buddy") < 0, 'T6 no new buddy share kind');
  // todaySnapshot 无 buddy 字段
  const snap = g.todaySnapshot();
  assert(JSON.stringify(snap).indexOf('buddy') < 0, 'T6 todaySnapshot has no buddy field');
  // 保存 JSON 无新增 state key
  g.save();
  const saved = h.store.gugu_days_save_v1 || {};
  assert(saved.buddyTogether === undefined && saved.buddies === undefined, 'T6 no new state keys');
  // 源码保留
  assert(srcText.indexOf('drawHomeBuddies(t, si, mx, my, ms, cardY);') >= 0, 'T6 call line preserved');
  assert(srcText.indexOf('if (hasGuest) picked = picked.slice(0, 1);') >= 0, 'T6 hasGuest slice preserved');
  var fIdx = srcText.indexOf('function drawHomeBuddies(');
  var head = srcText.slice(fIdx, fIdx + 400);
  assert(head.indexOf('state.owned.length <= 1') >= 0, 'T6 owned<=1 return in first 400 chars');
  // 新增代码段无 let/const/=>/Math.random
  // 拆分后 BUDDY_TOGETHER 在 src/data.js，buddyTogetherMode/drawHomeBuddies 在 game.js；段由两块拼成。
  var dSegStart = _dataJs.indexOf('var BUDDY_TOGETHER');
  var dSegEnd = _dataJs.indexOf('// 多轮碎聊（round 52）', dSegStart);
  var gjSegStart = src.indexOf('function buddyTogetherMode(');
  var gjSegEnd = src.indexOf('// 拎起落地：回弹动画', gjSegStart);
  var seg = _dataJs.slice(dSegStart, dSegEnd) + '\n' + src.slice(gjSegStart, gjSegEnd);
  assert(dSegStart > 0 && dSegEnd > dSegStart && gjSegStart > 0 && gjSegEnd > gjSegStart, 'T6 new code segment located');
  assert(seg.indexOf('let ') < 0 && seg.indexOf('const ') < 0, 'T6 no let/const in new code');
  assert(seg.indexOf('=>') < 0, 'T6 no arrow in new code');
  assert(seg.indexOf('Math.random') < 0, 'T6 no Math.random in new code');
  // 零 ui 新字段：源码 BUDDY_TOGETHER / buddyTogetherMode 不引用 ui.
  var codeOnly = seg.replace(/\/\/[^\n]*/g, '');
  assert(codeOnly.indexOf('ui.') < 0, 'T6 new code does not touch ui');
}

// ---------- 7. 分享卡 500 宽 + QR ≤96 字节版本 ≤5 ----------
{
  const h = boot();
  const g = h.g;
  g.state.deco = []; g.state.decoOwned = [];
  g.doShare('daily');
  assert(h.tempCalls.length >= 1 && h.tempCalls[0].width === 500 && h.tempCalls[0].height === 400, 'T7 daily share card 500x400, got ' + (h.tempCalls[0] && (h.tempCalls[0].width + 'x' + h.tempCalls[0].height)));
  const qrq = g.qrShareQuery('daily', {}, g.shareQuery('daily', {}));
  assert(qrq.length <= 96, 'T7 QR query <= 96 bytes, got ' + qrq.length);
  const enc = g.qrEncode(qrq);
  assert(enc && enc.version <= 5, 'T7 qr version <= 5, got ' + (enc && enc.version));
}

if (bad) { console.log('ROUND40 FAILURES: ' + bad); process.exit(2); }
console.log('ROUND40 TESTS OK');
