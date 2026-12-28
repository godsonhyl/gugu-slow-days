// Round-21: 自主走位状态机 + 行为随天气/昼夜联动 回归
// 断言：WALK_SPOTS 表 / walkTarget 确定性 / walkState 推进 & 手势冻结 /
//       7 种渲染无 error / 摸菇热点跟随走位 / 分享卡不泄漏走位 / 天气偏置与夜时段放大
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
  // stepFrame(tMs)：传一个目标 Date.now() 毫秒值。注意 frame() 的 dt 被 clamp 到 0.25s，
  // 所以这里从当前 fakeNow 起每步最多推进 250ms，直接跳到目标时间需要多次步进。
  function stepFrame(t) {
    while (frameCb) {
      const cur = g.Date.now();
      const need = t - cur;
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

// ---------- 1. WALK_SPOTS 表：4~6 点、坐标 0<x,y<1、line 非空 ----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.WALK_SPOTS), 'T1 WALK_SPOTS is array');
  var sp = g.WALK_SPOTS;
  assert(sp.length >= 4 && sp.length <= 6, 'T1 WALK_SPOTS has 4~6 points, got ' + sp.length);
  for (var i = 0; i < sp.length; i++) {
    assert(typeof sp[i].x === 'number' && sp[i].x > 0 && sp[i].x < 1, 'T1 spot ' + i + ' x in (0,1): ' + sp[i].x);
    assert(typeof sp[i].y === 'number' && sp[i].y > 0 && sp[i].y < 1, 'T1 spot ' + i + ' y in (0,1): ' + sp[i].y);
    assert(typeof sp[i].line === 'string' && sp[i].line.length > 0, 'T1 spot ' + i + ' line non-empty');
    assert(typeof sp[i].k === 'string' && sp[i].k.length > 0, 'T1 spot ' + i + ' k non-empty');
  }
}

// ---------- 2. walkTarget 确定性：同参数多次调用结果一致 ----------
{
  const h = boot();
  const g = h.g;
  for (var si = 0; si < 8; si++) {
    var a = g.walkTarget(si, 'calm', 'sunny');
    var b = g.walkTarget(si, 'calm', 'sunny');
    var c = g.walkTarget(si, 'calm', 'sunny');
    assert(a === b && b === c, 'T2 walkTarget(si=' + si + ',calm,sunny) deterministic across calls');
    assert(a && a.k, 'T2 walkTarget(si=' + si + ') returns a spot with k');
  }
  // 不同天气应给出有偏置的目标（rain 选 lamp、sunny 选 y>=0.7）
  var rainT = g.walkTarget(2, 'calm', 'rain');
  var sunT = g.walkTarget(2, 'calm', 'sunny');
  assert(rainT && rainT.k, 'T2 rain target exists');
  assert(sunT && sunT.k, 'T2 sunny target exists');
  // rain 偏置：返回的点应是 lamp（WALK_SPOTS 里有 lamp），或退化为 y<0.6
  if (rainT.k !== 'lamp') assert(rainT.y < 0.6, 'T2 rain fallback to small-y when no lamp, got y=' + rainT.y);
  // sunny 偏置：返回的点应 y>=0.7（若 sunny 池非空）
  assert(sunT.y >= 0.7, 'T2 sunny target y>=0.7, got y=' + sunT.y);
}

// ---------- 3. 走位状态推进：t 超过 WALK_HOLD 后目标切换、progress∈[0,1] 单调；lifted 期间不推进 ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  // 冷启动：第一帧 walkState 初始化到 toSpot
  h.stepFrame(1000);
  var ws0 = g.ui.walkState;
  assert(ws0 && ws0.toSpot, 'T3 walkState initialized with toSpot');
  assert(ws0.phase === 'hold', 'T3 initial phase is hold, got ' + ws0.phase);
  var firstSpot = ws0.toSpot;
  // 推进到接近 hold 结束（WALK_HOLD=7.5s，anim.t≈7.4 < 7.5 应仍 hold）
  h.stepFrame(7400);
  assert(g.ui.walkState.phase === 'hold', 'T3 still hold just before WALK_HOLD (anim.t≈7.4), phase=' + g.ui.walkState.phase);
  assert(g.ui.walkState.toSpot === firstSpot, 'T3 hold target stays the same spot during hold');
  // 推过 WALK_HOLD → 应切到 walk（anim.t≈7.6 >= 7.5）
  h.stepFrame(7600);
  assert(g.ui.walkState.phase === 'walk', 'T3 phase switches to walk after WALK_HOLD, got ' + g.ui.walkState.phase);
  assert(g.ui.walkState.fromSpot === firstSpot, 'T3 fromSpot = previous toSpot');
  assert(g.ui.walkState.toSpot && g.ui.walkState.toSpot.k !== firstSpot.k, 'T3 toSpot changed (not same as from)');
  // progress 单调 ∈[0,1]（在 WALK_DUR=4s 窗口内采样，不越过以免回 hold）
  var prev = 0;
  for (var k = 0; k < 6; k++) {
    h.stepFrame(8000 + k * 600);
    var p = g.ui.walkState.progress;
    assert(p >= 0 && p <= 1, 'T3 walk progress in [0,1], got ' + p);
    assert(p >= prev, 'T3 walk progress monotonic non-decreasing, got ' + p + ' < ' + prev);
    prev = p;
  }
  // 推过 WALK_DUR → 切回 hold（anim.t 远超 t0+WALK_DUR）
  h.stepFrame(14000);
  assert(g.ui.walkState.phase === 'hold', 'T3 phase back to hold after WALK_DUR, got ' + g.ui.walkState.phase);

  // lifted 期间冻结：再推到 walk，置 lifted，walkState 不应再变
  h.stepFrame(1000 + 16000);
  if (g.ui.walkState.phase !== 'walk') h.stepFrame(1000 + 24000);
  var beforeLift = g.ui.walkState.phase;
  var beforeT0 = g.ui.walkState.t0;
  var beforeToK = g.ui.walkState.toSpot && g.ui.walkState.toSpot.k;
  g.ui.lifted = true; g.ui.liftX = 100; g.ui.liftY = 200;
  for (var m = 0; m < 4; m++) h.stepFrame(1000 + 26000 + m * 1000);
  assert(g.ui.walkState.phase === beforeLift, 'T3 walkState phase frozen while lifted');
  assert(g.ui.walkState.t0 === beforeT0, 'T3 walkState t0 frozen while lifted');
  assert(g.ui.walkState.toSpot && g.ui.walkState.toSpot.k === beforeToK, 'T3 walkState toSpot frozen while lifted');
  g.ui.lifted = false;
}

// ---------- 4. 渲染无 console.error：7 种情形各 stepFrame ----------
{
  const cases = [
    { name: 'default home', setup: function (g) { g.ui.tab = 'home'; } },
    { name: 'walking mid', setup: function (g, h) { g.ui.tab = 'home'; h.stepFrame(1000); h.stepFrame(1000 + 9000); } },
    { name: 'lifted', setup: function (g) { g.ui.tab = 'home'; g.ui.lifted = true; g.ui.liftX = 120; g.ui.liftY = 220; } },
    { name: 'liftDrop', setup: function (g) { g.ui.tab = 'home'; g.ui.liftDrop = { t: 0.1, fromX: 100, fromY: 200 }; } },
    { name: 'hugGlow>0', setup: function (g) { g.ui.tab = 'home'; g.ui.hugGlow = 1.0; } },
    { name: 'with guest', setup: function (g) { g.ui.tab = 'home'; g.receiveVisit({ cap: 'green', msg: 'hi' }); } },
    { name: 'owned=3 buddies', setup: function (g) { setOwned(g, ['red', 'blue', 'purple']); g.state.active = 'red'; g.ui.tab = 'home'; } }
  ];
  for (var c = 0; c < cases.length; c++) {
    const h = boot();
    const g = h.g;
    setOwned(g, ['red']);
    g.state.active = 'red';
    h.stepFrame(1000); // boot
    g.closeOtherPanels();
    cases[c].setup(g, h);
    h.stepFrame(2000);
    assert(h.errs() === 0, 'T4 ' + cases[c].name + ' renders without error, errs=' + h.errs());
    // cleanup
    g.ui.lifted = false; g.ui.liftDrop = null; g.ui.hugGlow = 0;
  }
}

// ---------- 5. 摸菇热点位置随走位移动：走动中 isPet 热点 x 与 WALK 插值位置一致（±10）----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  // 先推进到走动相
  h.stepFrame(1000);
  h.stepFrame(1000 + 9000);
  if (g.ui.walkState.phase !== 'walk') h.stepFrame(1000 + 16000);
  // 采样多帧走动期，比较 isPet 热点 x 与 walkPos().x
  var samples = 0, matched = 0;
  for (var s = 0; s < 8; s++) {
    h.stepFrame(1000 + 10000 + s * 500);
    if (g.ui.walkState.phase !== 'walk') continue;
    var petHot = (g.hotspots || []).find(function (x) { return x.isPet; });
    if (!petHot) { assert(false, 'T5 pet hotspot present while walking, sample ' + s); continue; }
    var wp = g.walkPos(g.anim.t, g.ui.slotOverride >= 0 ? g.ui.slotOverride : g.slotIndex(new Date().getHours()), g.liveMood(g.ui.slotOverride >= 0 ? g.ui.slotOverride : g.slotIndex(new Date().getHours())).key, g.todayWeather().k, 84, Math.min(286, Math.max(220, g.H - 410)));
    var hotCx = petHot.x + petHot.w / 2;
    assert(Math.abs(hotCx - wp.x) <= 10, 'T5 pet hotspot x follows walk pos (sample ' + s + '): hot=' + Math.round(hotCx) + ' walk=' + Math.round(wp.x));
    samples++;
    if (Math.abs(hotCx - wp.x) <= 10) matched++;
  }
  assert(samples > 0, 'T5 captured at least one walking sample, got ' + samples);
  // 不展示走位的 tab（album）无 isPet 热点不受影响
  g.ui.tab = 'album';
  h.stepFrame(2000);
  var petInAlbum = (g.hotspots || []).some(function (x) { return x.isPet; });
  assert(!petInAlbum, 'T5 album tab has no pet hotspot');
}

// ---------- 6. 分享卡不泄漏走位：doShare('daily') 成功且 tempCalls 落 500×400（walk state 处于走动中） ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  g.ui.tab = 'home';
  h.stepFrame(1000);
  // 推到走动相
  h.stepFrame(1000 + 9000);
  if (g.ui.walkState.phase !== 'walk') h.stepFrame(1000 + 16000);
  assert(g.ui.walkState.phase === 'walk', 'T6 walkState is walking before doShare, got ' + g.ui.walkState.phase);
  // doShare('daily') 应成功且生成 500×400 卡
  g.doShare('daily', {});
  var tc = h.tempCalls();
  assert(tc.length >= 1, 'T6 doShare produced a temp file call, got ' + tc.length);
  if (tc.length) {
    var last = tc[tc.length - 1];
    assert(last.width === 500 && last.height === 400, 'T6 share card is 500x400, got ' + last.width + 'x' + last.height);
  }
  // 分享卡 drawShareCard 路径里 caps 用 sx+sw*0.5 居中，不读 walkPos —— 源码断言
  // drawHomeSceneCard 里才读 walkPos；drawShareCard 不调 walkPos
  var iShare = srcText.indexOf('function drawShareCard(');
  var bodyShare = srcText.slice(iShare, iShare + 1600);
  assert(bodyShare.indexOf('walkPos') < 0 && bodyShare.indexOf('walkState') < 0, 'T6 drawShareCard does not reference walkPos/walkState');
  var iAuto = srcText.indexOf('function autoShareCard(');
  var bodyAuto = srcText.slice(iAuto, iAuto + 600);
  assert(bodyAuto.indexOf('walkPos') < 0 && bodyAuto.indexOf('walkState') < 0, 'T6 autoShareCard does not reference walkPos/walkState');
}

// ---------- 7. 天气联动：walkBiasFor 对四类天气返回不同偏好；夜时段 WALK_HOLD 放大 ----------
{
  const h = boot();
  const g = h.g;
  // cloud → null（无偏好）
  assert(g.walkBiasFor(2, 'cloud') === null, 'T7 cloud bias = null');
  // sunny → 非 null 且元素 y>=0.7
  var sun = g.walkBiasFor(2, 'sunny');
  assert(sun && sun.length > 0, 'T7 sunny bias non-empty');
  if (sun) for (var i = 0; i < sun.length; i++) assert(sun[i].y >= 0.7, 'T7 sunny spot y>=0.7');
  // rain → 非 null（含 lamp 或 y<0.6 兜底）
  var rain = g.walkBiasFor(2, 'rain');
  assert(rain && rain.length > 0, 'T7 rain bias non-empty');
  // fog → 非 null 且 x 靠中
  var fog = g.walkBiasFor(2, 'fog');
  assert(fog && fog.length > 0, 'T7 fog bias non-empty');
  if (fog) for (var j = 0; j < fog.length; j++) assert(Math.abs(fog[j].x - 0.5) < 0.2, 'T7 fog spot x near center');
  // 夜时段（si>=6）WALK_HOLD 放大 1.6
  assert(g.WALK_HOLD_NIGHT_MULT === 1.6, 'T7 WALK_HOLD_NIGHT_MULT === 1.6, got ' + g.WALK_HOLD_NIGHT_MULT);
  // 走位节奏常量在合理范围
  assert(g.WALK_HOLD >= 6 && g.WALK_HOLD <= 10, 'T7 WALK_HOLD in [6,10], got ' + g.WALK_HOLD);
  assert(g.WALK_DUR >= 3.5 && g.WALK_DUR <= 4.5, 'T7 WALK_DUR in [3.5,4.5], got ' + g.WALK_DUR);
  // 夜里 hold 实际 = WALK_HOLD * 1.6（通过 walkAdvance 源码断言）
  var idx = srcText.indexOf('si >= 6 ? WALK_HOLD * WALK_HOLD_NIGHT_MULT : WALK_HOLD');
  assert(idx >= 0, 'T7 walkAdvance uses night mult for si>=6');
  // WALK_WEATHER_LINES 四类齐全，每类 2~3 句
  var wwl = srcText.match(/var WALK_WEATHER_LINES = \{([\s\S]*?)\n\};/);
  assert(wwl && wwl[1].indexOf('sunny:') >= 0 && wwl[1].indexOf('cloud:') >= 0 && wwl[1].indexOf('rain:') >= 0 && wwl[1].indexOf('fog:') >= 0, 'T7 WALK_WEATHER_LINES has all 4 weather keys');
}

// ---------- 8. 源码断言：ES5 审计过；drawHomeMushroom 内不新增 JSON.parse / new ( 预分配检查 ----------
{
  // drawHomeMushroom 函数体
  var i = srcText.indexOf('function drawHomeMushroom(');
  // round 37 把 drawHomeEncounter 插在 drawHomeMushroom 与 drawHomeBuddies 之间；
  // 用「下一个 drawHome 前缀函数定义」作边界，保证任何后续插入都不误伤这断言
  var j = srcText.indexOf('function drawHome', i + 10);
  if (j < 0) j = srcText.indexOf('function drawHomeBuddies(');
  var body = srcText.slice(i, j);
  assert(body.indexOf('JSON.parse') < 0, 'T8 drawHomeMushroom no JSON.parse');
  // 允许 addHot(...) 内部 new object？ 没有 new 关键字即可（drawMushroom 调用本身用对象字面量 baseOpts，不算 new）
  assert(/\bnew\b\s+[A-Z]/.test(body) === false, 'T8 drawHomeMushroom no "new <Cap>" construction');
  // walkAdvance 内复用 ui.walkState 单对象，不 new
  var iA = srcText.indexOf('function walkAdvance(');
  var jA = srcText.indexOf('function walkPos(');
  var bodyA = srcText.slice(iA, jA);
  assert(bodyA.indexOf('JSON.parse') < 0, 'T8 walkAdvance no JSON.parse');
  assert(/\bnew\b\s+[A-Z]/.test(bodyA) === false, 'T8 walkAdvance no new <Cap>');
  // walkPos 用 _walkPosCache 复用
  assert(srcText.indexOf('var _walkPosCache') >= 0, 'T8 _walkPosCache reused object exists');
  // 手势冻结：lifted/liftDrop/holding/hugGlow 四条都判
  assert(bodyA.indexOf('ui.lifted') >= 0 && bodyA.indexOf('ui.liftDrop') >= 0 && bodyA.indexOf('ui.holding') >= 0 && bodyA.indexOf('ui.hugGlow') >= 0, 'T8 walkAdvance freezes on all 4 gesture states');
  // 不进存档：state 无 walk 字段
  assert(srcText.indexOf('state.walkState') < 0, 'T8 walkState lives in ui, not state');
  // 不进分享卡：drawShareCard 不读 walkState（已在 T6 断言）
  // 晒一晒 groups 仍 40
  var mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    var count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T8 share sheet opts count 40, got ' + count);
  }
}

console.log(bad ? 'ROUND21 TESTS FAILED ' + bad : 'ROUND21 TESTS OK');
process.exit(bad ? 2 : 0);
