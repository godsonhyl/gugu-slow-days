// Round-49: 夜梦泡（#5）+ 串门叼小礼（#24）回归
// 断言：DREAM_BUBBLE_LINES 表 / dreamBubbleDue si<6 全 false + 40s 拍确定性 / dreamBubbleLine 池内 /
//       spawn 守门（情绪气泡活着不 spawn / 手势期不 spawn / moodBubble 不被梦泡重置）/
//       衰减块 6.5s 清空 / 无热点（不增 hotspot）/
//       receiveVisit 小礼 hashStr%3===0 命中才 +2 币 +1 visits / 同卡同日重开守门只发一次 / 非命中不变 /
//       acts.feed 既有逻辑不回归 / drawVisitPanel g.gift 行源码锚点 + 按钮三行 y 不变 /
//       归一化 guest.gift roundtrip / ui.dreamBubble 在 ui 尾 / frame 衰减块在 moodBubble 块后 /
//       drawHomeMushroom 尾调用新序 / 晒 39 / todaySnapshot 无 dream 字段 / 无新 state 平级字段（除 guest.gift）/ ES5。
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
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: (e) => { errs++; console.log('ERR', e && e.message); }, log: () => {} },
    Date: (function () {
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
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://card.png' }),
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
  return { g, stepFrame, errs: () => errs, shareCalls, store };
}

// ---------- T1: DREAM_BUBBLE_LINES 表 ----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.DREAM_BUBBLE_LINES) && g.DREAM_BUBBLE_LINES.length >= 6, 'T1 DREAM_BUBBLE_LINES len>=6, got ' + (g.DREAM_BUBBLE_LINES && g.DREAM_BUBBLE_LINES.length));
  for (var i = 0; i < g.DREAM_BUBBLE_LINES.length; i++) {
    var s = g.DREAM_BUBBLE_LINES[i];
    assert(typeof s === 'string' && s.length > 0 && s.length <= 12, 'T1 line ' + i + ' <=12 chars, got ' + (s && s.length));
  }
  assert(typeof g.dreamBubbleDue === 'function' && typeof g.dreamBubbleLine === 'function', 'T1 dreamBubbleDue/dreamBubbleLine are functions');
  assert(g.DREAM_BUBBLE_INTERVAL === 40 && g.DREAM_BUBBLE_LIFE === 6.5, 'T1 interval 40 / life 6.5');
}

// ---------- T2: dreamBubbleDue si<6 全 false / si>=6 同拍确定性 / 40s 拍边界 ----------
{
  const h = boot();
  const g = h.g;
  var td = g.todayKey();
  for (var si = 0; si < 6; si++) {
    for (var t = 0; t < 200; t += 7) {
      assert(g.dreamBubbleDue(td, si, t) === false, 'T2 si<6 always false (si=' + si + ' t=' + t + ')');
    }
  }
  // si>=6 同拍一致
  var a0 = g.dreamBubbleDue(td, 6, 123.4), a1 = g.dreamBubbleDue(td, 6, 123.9);
  assert(a0 === a1, 'T2 same beat deterministic: ' + a0 + ' vs ' + a1);
  var b0 = g.dreamBubbleDue(td, 6, 39.9), b1 = g.dreamBubbleDue(td, 6, 40.1);
  // 40s 拍边界：39.9 与 40.1 可能不同（不同拍窗）
  assert(typeof b0 === 'boolean' && typeof b1 === 'boolean', 'T2 beat boundary returns boolean');
  // 覆盖率：扫 si=6..7 × 0..200 拍，至少一次 true（1/3 概率应该能命中）
  var anyTrue = false;
  for (var s6 = 6; s6 < 8; s6++) {
    for (var beat = 0; beat < 200; beat++) {
      if (g.dreamBubbleDue(td, s6, beat * 40 + 1)) { anyTrue = true; break; }
    }
  }
  assert(anyTrue, 'T2 at least one true in si>=6 scan (1/3 prob)');
}

// ---------- T3: dreamBubbleLine 池内 + 同拍一致 ----------
{
  const h = boot();
  const g = h.g;
  var td = g.todayKey();
  for (var beat = 0; beat < 80; beat++) {
    var t = beat * 40 + 1;
    var line = g.dreamBubbleLine(td, t);
    assert(g.DREAM_BUBBLE_LINES.indexOf(line) >= 0, 'T3 line in pool, got ' + line);
  }
  // 同拍一致
  var l0 = g.dreamBubbleLine(td, 123.4), l1 = g.dreamBubbleLine(td, 123.9);
  assert(l0 === l1, 'T3 same beat same line');
}

// ---------- T4: spawn 守门（情绪气泡活着不 spawn） ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels(); g.ui.tab = 'home';
  // 找一个 si>=6 且 dreamBubbleDue 命中的拍
  var td = g.todayKey();
  var hit = null;
  for (var beat = 0; beat < 200; beat++) {
    if (g.dreamBubbleDue(td, 6, beat * 40 + 1)) { hit = beat; break; }
  }
  assert(hit !== null, 'T4 found a dream beat');
  if (hit !== null) {
    // 直接调 drawHomeDreamBubble：ui.moodBubble 存在 → 不 spawn
    g.ui.moodBubble = { line: 'x', key: 'calm', t: 3, w: 80, x: 187, y: 100 };
    g.ui.dreamBubble = null;
    g.drawHomeDreamBubble(hit * 40 + 1, 6, 187, 200, 1);
    assert(g.ui.dreamBubble === null, 'T4 moodBubble alive → dream not spawn');
    // 清掉 moodBubble 后再调 → spawn
    g.ui.moodBubble = null;
    g.drawHomeDreamBubble(hit * 40 + 1, 6, 187, 200, 1);
    assert(g.ui.dreamBubble && g.ui.dreamBubble.line, 'T4 moodBubble gone → dream spawns, got ' + (g.ui.dreamBubble && g.ui.dreamBubble.line));
  }
}

// ---------- T5: 手势期不 spawn ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels(); g.ui.tab = 'home';
  var td = g.todayKey();
  var hit = null;
  for (var beat = 0; beat < 200; beat++) {
    if (g.dreamBubbleDue(td, 6, beat * 40 + 1)) { hit = beat; break; }
  }
  if (hit !== null) {
    g.ui.moodBubble = null;
    g.ui.dreamBubble = null;
    g.ui.lifted = true;
    g.drawHomeDreamBubble(hit * 40 + 1, 6, 187, 200, 1);
    assert(g.ui.dreamBubble === null, 'T5 lifted → no dream');
    g.ui.lifted = false; g.ui.liftDrop = { t: 0.1, fromX: 0, fromY: 0 };
    g.drawHomeDreamBubble(hit * 40 + 1, 6, 187, 200, 1);
    assert(g.ui.dreamBubble === null, 'T5 liftDrop → no dream');
    g.ui.liftDrop = null; g.ui.holding = true;
    g.drawHomeDreamBubble(hit * 40 + 1, 6, 187, 200, 1);
    assert(g.ui.dreamBubble === null, 'T5 holding → no dream');
    g.ui.holding = false; g.ui.hugGlow = 1.0;
    g.drawHomeDreamBubble(hit * 40 + 1, 6, 187, 200, 1);
    assert(g.ui.dreamBubble === null, 'T5 hugGlow → no dream');
    g.ui.hugGlow = 0;
    g.drawHomeDreamBubble(hit * 40 + 1, 6, 187, 200, 1);
    assert(g.ui.dreamBubble && g.ui.dreamBubble.line, 'T5 clear gesture → dream spawns');
  }
}

// ---------- T6: 梦泡无热点（不增 hotspot） ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels(); g.ui.tab = 'home';
  var td = g.todayKey();
  var hit = null;
  for (var beat = 0; beat < 200; beat++) {
    if (g.dreamBubbleDue(td, 6, beat * 40 + 1)) { hit = beat; break; }
  }
  if (hit !== null) {
    g.ui.moodBubble = null;
    var before = g.hotspots.length;
    g.drawHomeDreamBubble(hit * 40 + 1, 6, 187, 200, 1);
    var after = g.hotspots.length;
    assert(after === before, 'T6 dream adds no hotspot (before=' + before + ' after=' + after + ')');
    assert(g.ui.dreamBubble && g.ui.dreamBubble.line, 'T6 dream did spawn');
  }
}

// ---------- T7: 衰减块 6.5s 清空 + moodBubble 不被梦泡重置 ----------
{
  const h = boot();
  const g = h.g;
  g.ui.dreamBubble = { line: 'x', t: 6.5, w: 80, x: 100, y: 50 };
  var baseMs = g.Date.now();
  // 推进 ~7 秒
  for (var i = 0; i < 80 && g.ui.dreamBubble; i++) {
    g.Date.setFakeNow(g.Date.now() + 100);
    h.stepFrame();
  }
  assert(g.ui.dreamBubble === null, 'T7 dreamBubble decayed to null, got ' + g.ui.dreamBubble);
  // moodBubble 独立衰减：spawn 梦泡不重置 moodBubble.t
  const h2 = boot();
  const g2 = h2.g;
  g2.ui.moodBubble = { line: 'y', key: 'calm', t: 1.0, w: 80, x: 187, y: 100 };
  var beforeT = g2.ui.moodBubble.t;
  // 找命中拍画梦泡
  var td2 = g2.todayKey();
  var hit2 = null;
  for (var beat = 0; beat < 200; beat++) {
    if (g2.dreamBubbleDue(td2, 6, beat * 40 + 1)) { hit2 = beat; break; }
  }
  if (hit2 !== null) {
    g2.drawHomeDreamBubble(hit2 * 40 + 1, 6, 187, 200, 1);
    // moodBubble.t 不会被 dream 改（drawHomeDreamBubble 只碰 ui.dreamBubble）
    assert(g2.ui.moodBubble.t === beforeT, 'T7 moodBubble.t unchanged by dream spawn: ' + g2.ui.moodBubble.t + ' vs ' + beforeT);
  }
}

// ---------- T8: receiveVisit 小礼 hashStr%3===0 命中 +2 币 +1 visits ----------
{
  const h = boot();
  const g = h.g;
  var td = g.todayKey();
  // 找一个命中 (day,cap) 组合（cap 从 CAPS 取）
  var caps = g.CAPS.map(function (c) { return c.id; });
  var hit = null, miss = null;
  for (var i = 0; i < caps.length; i++) {
    if (hit === null && g.hashStr('vgift|' + td + '|' + caps[i]) % 3 === 0) hit = caps[i];
    if (miss === null && g.hashStr('vgift|' + td + '|' + caps[i]) % 3 !== 0) miss = caps[i];
    if (hit && miss) break;
  }
  assert(hit !== null, 'T8 found a gift-hit cap');
  assert(miss !== null, 'T8 found a gift-miss cap');
  // 命中：+2 币 +1 visits
  var coins0 = g.state.coins;
  var vis0 = (g.state.dailyStats && g.state.dailyStats[td] && g.state.dailyStats[td].visits) || 0;
  g.receiveVisit({ cap: hit, msg: '来看看' });
  assert(g.state.coins === coins0 + 2, 'T8 hit cap +2 coins: ' + g.state.coins + ' vs ' + coins0);
  var vis1 = (g.state.dailyStats && g.state.dailyStats[td] && g.state.dailyStats[td].visits) || 0;
  assert(vis1 === vis0 + 1, 'T8 hit cap +1 visits: ' + vis1 + ' vs ' + vis0);
  assert(g.state.guest && g.state.guest.gift === true, 'T8 guest.gift true on hit');
  // 非命中：币不变
  const h2 = boot();
  const g2 = h2.g;
  var coins2 = g2.state.coins;
  g2.receiveVisit({ cap: miss, msg: '来看看' });
  assert(g2.state.coins === coins2, 'T8 miss cap no coins: ' + g2.state.coins + ' vs ' + coins2);
  assert(g2.state.guest && g2.state.guest.gift === false, 'T8 guest.gift false on miss');
}

// ---------- T9: 同卡同日重开守门只发一次 ----------
{
  const h = boot();
  const g = h.g;
  var td = g.todayKey();
  var caps = g.CAPS.map(function (c) { return c.id; });
  var hit = null;
  for (var i = 0; i < caps.length; i++) {
    if (g.hashStr('vgift|' + td + '|' + caps[i]) % 3 === 0) { hit = caps[i]; break; }
  }
  if (hit !== null) {
    g.receiveVisit({ cap: hit, msg: '来看看' });
    var coins1 = g.state.coins;
    // 再打开同一张（同 cap 同天）→ 不重复
    g.receiveVisit({ cap: hit, msg: '又来了' });
    assert(g.state.coins === coins1, 'T9 same card reopen no double grant: ' + g.state.coins + ' vs ' + coins1);
    assert(g.state.guest && g.state.guest.gift === true, 'T9 gift flag preserved on reopen');
    // 另一只不同 cap（新卡）若命中则再 +2
    var hit2 = null;
    for (var j = 0; j < caps.length; j++) {
      if (caps[j] !== hit && g.hashStr('vgift|' + td + '|' + caps[j]) % 3 === 0) { hit2 = caps[j]; break; }
    }
    if (hit2 !== null) {
      var coins2 = g.state.coins;
      g.receiveVisit({ cap: hit2, msg: '换一只来' });
      assert(g.state.coins === coins2 + 2, 'T9 different hit cap grants again: ' + g.state.coins + ' vs ' + coins2);
    }
  }
}

// ---------- T10: acts.feed 既有逻辑不回归 ----------
{
  const h = boot();
  const g = h.g;
  var td = g.todayKey();
  g.receiveVisit({ cap: 'blue', msg: '来看' });
  var g0 = g.state.guest;
  var actsBefore = JSON.stringify(g0.acts);
  // doGuestAct('feed') 仍 +2 币 + 标记 acts.feed
  var coins0 = g.state.coins;
  g.doGuestAct('feed');
  assert(g.state.guest.acts.feed === true, 'T10 feed sets acts.feed');
  assert(g.state.coins === coins0 + 2, 'T10 feed +2 coins (existing logic)');
  // 再 feed 一次 → toast 拒绝（acts.feed 已 true，币不再加）
  var coins1 = g.state.coins;
  g.doGuestAct('feed');
  assert(g.state.coins === coins1, 'T10 feed twice no double coins');
}

// ---------- T11: drawVisitPanel g.gift 行 + 按钮三行 y 不变 ----------
{
  assert(srcText.indexOf("叼来了一片小叶子送你 · +2 菇币") > 0, 'T11 gift line source anchor exists');
  assert(srcText.indexOf('#9DC99B') > 0, 'T11 leaf color #9DC99B present');
  // 按钮三行 y 不变
  assert(srcText.indexOf("drawButton(ax, 390, 89, 30") > 0, 'T11 guest-act buttons still at y=390');
  assert(srcText.indexOf("drawButton(44, 432, 138, 34, '✦ 寄张回程卡'") > 0, 'T11 return-card button still at y=432');
  assert(srcText.indexOf('drawOverlayClose(474') > 0, 'T11 close still at 474');
}

// ---------- T12: 归一化 guest.gift roundtrip ----------
{
  const h = boot({ store: { gugu_days_save_v1: { coins: 50, guest: { cap: 'blue', d: '2026-12-28', msg: 'hi', prop: 'note', newProp: false, acts: { feed: true, pat: false, photo: false }, returned: false, gift: true } } } });
  const g = h.g;
  assert(g.state.guest && g.state.guest.gift === true, 'T12 loaded guest.gift true roundtrip, got ' + (g.state.guest && g.state.guest.gift));
  // save 再读
  g.save();
  var reloaded = h.store['gugu_days_save_v1'];
  assert(reloaded && reloaded.guest && reloaded.guest.gift === true, 'T12 save preserves guest.gift=true');
  // 假值
  const h2 = boot({ store: { gugu_days_save_v1: { guest: { cap: 'red', d: '2026-12-28', msg: 'h', prop: 'note', newProp: false, acts: { feed: false, pat: false, photo: false }, returned: false, gift: false } } } });
  const g2 = h2.g;
  assert(g2.state.guest && g2.state.guest.gift === false, 'T12 loaded guest.gift false roundtrip');
}

// ---------- T13: 源码契约（ui.dreamBubble 在 ui 尾 / frame 衰减块顺序 / 调用新序 / 无新 state 平级字段） ----------
{
  const uiStr = srcText.slice(srcText.indexOf('var ui ='), srcText.indexOf('var particles'));
  assert(uiStr.indexOf('dreamBubble: null') > 0, 'T13 ui has dreamBubble field');
  // frame 衰减块：dreamBubble 块在 moodBubble 块之后
  var iMoodDecay = srcText.indexOf('if (ui.moodBubble) {');
  var iDreamDecay = srcText.indexOf('if (ui.dreamBubble) {');
  assert(iMoodDecay > 0 && iDreamDecay > iMoodDecay, 'T13 dreamBubble decay after moodBubble decay');
  // drawHomeMushroom 尾调用新序
  var iBuddies = srcText.indexOf('drawHomeBuddies(t, si, mx, my, ms, cardY);');
  var iMood = srcText.indexOf('drawHomeMoodBubble(t, si, mx, my, ms, cardY);', iBuddies);
  var iDream = srcText.indexOf('drawHomeDreamBubble(t, si, mx, my, ms);', iMood);
  var iAwait = srcText.indexOf('drawHomeAwaitNote(t, mx, my, ms, cardY);', iDream);
  assert(iBuddies > 0 && iMood > iBuddies && iDream > iMood && iAwait > iDream, 'T13 call order: Buddies→MoodBubble→DreamBubble→AwaitNote');
  // state 默认无 dream 字段（只在 ui）
  const stateStr = srcText.slice(srcText.indexOf('var state ='), srcText.indexOf('var saveLoadedFresh'));
  assert(stateStr.indexOf('dreamBubble') < 0, 'T13 no dreamBubble in state defaults');
  // guest.gift 是 state.guest 内字段（receiveVisit 构造时写死）
  assert(srcText.indexOf('gift: grantGift || keepGift') > 0, 'T13 guest.gift set at construction');
}

// ---------- T14: 晒 39 + 无新分享 kind + todaySnapshot 无 dream 字段 ----------
{
  const iSheet = srcText.indexOf('function drawShareSheet');
  const iRec = srcText.indexOf('var recPicks = shareTodayPicks();', iSheet);
  const seg = srcText.slice(iSheet, iRec);
  const labelCount = (seg.match(/\{ label:/g) || []).length;
  assert(labelCount === 40, 'T14 share sheet still 40 opts, got ' + labelCount);
  assert(srcText.indexOf("shareCardSpec('dream'") < 0 && srcText.indexOf("shareCardSpec('vgift'") < 0, 'T14 no new dream/vgift share kind');
  const h = boot();
  const g = h.g;
  const snap = g.todaySnapshot();
  const snapStr = JSON.stringify(snap);
  assert(snapStr.indexOf('dream') < 0 && snapStr.indexOf('vgift') < 0, 'T14 todaySnapshot no dream/vgift field');
}

// ---------- T15: ES5 ----------
{
  const seg = srcText.slice(srcText.indexOf('var DREAM_BUBBLE_LINES'), srcText.indexOf('var LIFE_EVENTS'));
  assert(seg.indexOf('let ') < 0 && seg.indexOf('const ') < 0 && seg.indexOf('=>') < 0 && seg.indexOf('`') < 0, 'T15 no ES5 violations in DREAM region');
  const seg2 = srcText.slice(srcText.indexOf('function dreamBubbleDue'), srcText.indexOf('function dreamBubbleDue') + 400);
  assert(seg2.indexOf('let ') < 0 && seg2.indexOf('const ') < 0 && seg2.indexOf('=>') < 0, 'T15 dreamBubbleDue ES5 clean');
  const seg3 = srcText.slice(srcText.indexOf('function drawHomeDreamBubble'), srcText.indexOf('function bumpStat'));
  assert(seg3.length > 200, 'T15 drawHomeDreamBubble segment located');
  assert(seg3.indexOf('let ') < 0 && seg3.indexOf('const ') < 0 && seg3.indexOf('=>') < 0 && seg3.indexOf('`') < 0, 'T15 drawHomeDreamBubble ES5 clean');
  const seg4 = srcText.slice(srcText.indexOf('串门叼小礼（round 49）'), srcText.indexOf('if (state.visits.length > 20)'));
  assert(seg4.indexOf('let ') < 0 && seg4.indexOf('const ') < 0 && seg4.indexOf('=>') < 0, 'T15 receiveVisit gift block ES5 clean');
}

// ---------- T16: 长渲染无错（夜 slot + 串门面板 gift 两态） ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels(); g.ui.tab = 'home';
  var errs0 = h.errs();
  // 夜 slot 多帧 + 梦泡拍
  g.ui.slotOverride = 6;
  for (var i = 0; i < 80; i++) { g.Date.setFakeNow(g.Date.now() + 900); h.stepFrame(); }
  assert(h.errs() === errs0, 'T16 night slot 80 frames no errors, got ' + (h.errs() - errs0));
  // 串门面板 gift 两态
  g.receiveVisit({ cap: 'blue', msg: '来看' });
  g.ui.panel = 'visit';
  var e1 = h.errs();
  for (var j = 0; j < 20; j++) { g.Date.setFakeNow(g.Date.now() + 100); h.stepFrame(); }
  assert(h.errs() === e1, 'T16 visit panel (gift=' + g.state.guest.gift + ') 20 frames no errors');
  g.closeOtherPanels();
}

if (bad === 0) console.log('ROUND49 TESTS OK');
else console.log('ROUND49 TESTS FAILED ' + bad);
process.exit(bad ? 1 : 0);
