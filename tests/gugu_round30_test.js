// Round-30: 家具可点/联动（backlog #15）回归
// 断言：DECO_ENV 语义(null=原样) / 物件反应 / SIT_LINES+DECO_TAP_LINES 表 /
//       walkSpotPos 的 mat→蒲团适配与 clamp / drawMushroom sit / walkLine 坐垫句 /
//       首页物件 tap 热点(收益恒等 不加币/亲近度) / 分享卡不泄漏 / 晒一晒 39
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
  let fakeNow = 0;
  const th = { start: [], move: [], end: [] };
  const tempCalls = [];
  const shareCalls = [];
  const toastLog = [];
  const holdFns = [];
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: (fn) => { if (typeof fn === 'function') holdFns.push(fn); return 1; },
    clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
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
      showModal: () => {}, showToast: (m) => { toastLog.push(m); }, showShareMenu: () => {}, createRewardedVideoAd: () => null,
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
  return { g, th, holdFns, errs: () => errs, stepFrame, fire, tempCalls: () => tempCalls, shareCalls: () => shareCalls, toastLog: () => toastLog };
}

function setOwned(g, ids) {
  g.state.owned = ids.map(function (id, i) { return { cap: id, day: '2026-12-2' + (i + 1) }; });
}

function tapAt(h, x, y) {
  // 模拟一次 tap：start → end（无明显位移）
  h.fire(h.th.start, { touches: [{ clientX: x, clientY: y }] });
  h.fire(h.th.end, { changedTouches: [{ clientX: x, clientY: y }] });
}

// ---------- 1. 新表存在与长度 ----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.SIT_LINES) && g.SIT_LINES.length >= 3, 'T1 SIT_LINES >=3');
  for (var i = 0; i < g.SIT_LINES.length; i++) {
    assert(String(g.SIT_LINES[i]).length > 0 && String(g.SIT_LINES[i]).length <= 14, 'T1 SIT_LINES ' + i + ' <=14 chars');
  }
  assert(typeof g.DECO_TAP_LINES === 'object' && g.DECO_TAP_LINES !== null, 'T1 DECO_TAP_LINES is object');
  var decIds = ['windchime','lamp','mailbox','swing','cushion','birdhouse','teapot','umbrella','calendar','lantern','plaque','flowerbed'];
  for (var d = 0; d < decIds.length; d++) {
    var pool = g.DECO_TAP_LINES[decIds[d]];
    assert(Array.isArray(pool) && pool.length === 2, 'T1 DECO_TAP_LINES[' + decIds[d] + '] has 2 lines, got ' + (pool && pool.length));
    if (pool) for (var k = 0; k < pool.length; k++) {
      assert(String(pool[k]).length > 0 && String(pool[k]).length <= 16, 'T1 DECO_TAP_LINES[' + decIds[d] + '] line ' + k + ' <=16 chars');
    }
  }
}

// ---------- 2. DECO_ENV 语义：默认 null，drawHome 期间非 null ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  // 启动后默认 null
  assert(g.DECO_ENV === null, 'T2 DECO_ENV is null before any render');
  // 画一帧 home → 中途会变非 null，但画完复位回 null
  g.ui.tab = 'home';
  g.milestoneQueue.length = 0;
  g.ui.milestone = null;
  g.closeOtherPanels();
  h.stepFrame(1000);
  assert(g.DECO_ENV === null, 'T2 DECO_ENV back to null after drawHome');
  // 切到 album 画一帧 → 期间一直 null（drawHome 不再被调）
  g.ui.tab = 'album';
  g.milestoneQueue.length = 0;
  g.ui.milestone = null;
  h.stepFrame(2000);
  assert(g.DECO_ENV === null, 'T2 DECO_ENV stays null in album tab');
}

// ---------- 3. drawDecoItem 在 DECO_ENV=null 时各 id 无错（分享卡/图鉴/缩略图路径） ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  // 直接调用 drawDecoItem 各 id，DECO_ENV 必须为 null（确认未泄漏）
  assert(g.DECO_ENV === null, 'T3 DECO_ENV null at boot');
  var ids = ['windchime','lamp','mailbox','swing','cushion','birdhouse','teapot','umbrella','calendar','lantern','plaque','flowerbed'];
  for (var i = 0; i < ids.length; i++) {
    try { g.drawDecoItem(100, 200, 1, ids[i], 3.5); }
    catch (e) { assert(false, 'T3 drawDecoItem(' + ids[i] + ') null-env no error: ' + e.message); }
  }
  assert(h.errs() === 0, 'T3 no frame errors during null-env deco draws, errs=' + h.errs());
  // 设置未读信后 mailbox 反应分支无错
  g.state.letters = [{ id: 'L1', cap: 'blue', msg: 'hi', d: g.todayKey(), read: false, reply: '', kind: '' }];
  try { g.drawDecoItem(100, 200, 1, 'mailbox', 3.5); }
  catch (e) { assert(false, 'T3 mailbox unread no error: ' + e.message); }
}

// ---------- 3b. drawDecoItem 在 DECO_ENV 临时挂上时反应分支无错（lamp/lantern 傍晚、windchime 雨天、teapot 晨间、cushion 主菇近、flowerbed 四季） ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  var cache = g._decoEnvCache;
  // 模拟傍晚 + 主菇近蒲团
  g.DECO_ENV = cache;
  cache.hour = 20; cache.mx = 100; cache.my = 200; cache.w = 343;
  ['lamp','lantern','mailbox','swing','cushion','birdhouse','teapot','umbrella','calendar','plaque','flowerbed'].forEach(function (id) {
    try { g.drawDecoItem(100, 200, 1, id, 3.5); }
    catch (e) { assert(false, 'T3b drawDecoItem(' + id + ') evening env no error: ' + e.message); }
  });
  // 模拟晨间
  cache.hour = 8;
  try { g.drawDecoItem(100, 200, 1, 'teapot', 3.5); }
  catch (e) { assert(false, 'T3b teapot morning no error: ' + e.message); }
  // 模拟主菇在 cushion 上（距离 <55px）
  cache.hour = 12; cache.mx = 100; cache.my = 200;
  try { g.drawDecoItem(100, 200, 1, 'cushion', 3.5); }
  catch (e) { assert(false, 'T3b cushion near no error: ' + e.message); }
  g.DECO_ENV = null;
}

// ---------- 4. 物件反应在 DECO_ENV 非空时无错：傍晚/雨/晨/未读信/主菇近蒲团 ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  g.state.decoOwned = ['lamp','lantern','windchime','teapot','mailbox','cushion','flowerbed'];
  g.state.deco = [
    { id: 'lamp', x: 0.5, y: 0.5, r: 0 },
    { id: 'lantern', x: 0.2, y: 0.5, r: 0 },
    { id: 'windchime', x: 0.8, y: 0.3, r: 0 },
    { id: 'teapot', x: 0.5, y: 0.7, r: 0 },
    { id: 'mailbox', x: 0.3, y: 0.6, r: 0 },
    { id: 'cushion', x: 0.5, y: 0.74, r: 0 },
    { id: 'flowerbed', x: 0.7, y: 0.6, r: 0 }
  ];
  // 给一封未读信，触发 mailbox 小旗
  g.state.letters = [{ id: 'L1', cap: 'blue', msg: 'hi', d: g.todayKey(), read: false, reply: '', kind: '' }];
  // 主菇位置在蒲团上（cushion 中心 16+(0.08+0.5*0.84)*343, cardY+(0.3+0.74*0.6)*cardH+18）模拟
  // 不直接调 drawDecoItem，而是通过渲染 home 让 DECO_ENV 被设上
  g.ui.tab = 'home';
  // 多帧渲染，无 error
  for (var fr = 0; fr < 6; fr++) h.stepFrame(1000 + fr * 500);
  assert(h.errs() === 0, 'T4 home render with reactive decos no error, errs=' + h.errs());
}

// ---------- 5. walkSpotPos 的 mat→蒲团适配：摆蒲团时 mat 点像素 = 蒲团映射；否则 = 表内默认 ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  var matSpot = null;
  for (var i = 0; i < g.WALK_SPOTS.length; i++) if (g.WALK_SPOTS[i].k === 'mat') matSpot = g.WALK_SPOTS[i];
  assert(matSpot, 'T5 mat spot exists');
  var cardY = 84, cardH = 250;
  // 无蒲团：默认公式
  g.state.decoOwned = []; g.state.deco = [];
  var p0 = g.walkSpotPos(matSpot, cardY, cardH, { x: 0, y: 0 });
  var expX0 = 16 + matSpot.x * 343;
  var expY0 = cardY + 30 + matSpot.y * (cardH - 60);
  assert(Math.abs(p0.x - expX0) < 0.01 && Math.abs(p0.y - expY0) < 0.01, 'T5 no cushion: mat = table default (' + p0.x + ',' + p0.y + ')');
  // 摆了蒲团（中心 x=0.5,y=0.74）→ mat 点挪到蒲团映射
  g.state.decoOwned = ['cushion'];
  g.state.deco = [{ id: 'cushion', x: 0.5, y: 0.74, r: 0 }];
  var p1 = g.walkSpotPos(matSpot, cardY, cardH, { x: 0, y: 0 });
  var expX1 = 16 + (0.08 + 0.5 * 0.84) * 343;
  var expY1 = cardY + (0.3 + 0.74 * 0.6) * cardH + 18;
  assert(Math.abs(p1.x - expX1) < 0.01 && Math.abs(p1.y - expY1) < 0.01, 'T5 cushion placed: mat = cushion map (' + p1.x + ',' + p1.y + ') vs (' + expX1 + ',' + expY1 + ')');
  // 蒲团摆到边缘 x=0.01 → clamp ≥30px 内边距生效
  g.state.deco = [{ id: 'cushion', x: 0.01, y: 0.74, r: 0 }];
  var p2 = g.walkSpotPos(matSpot, cardY, cardH, { x: 0, y: 0 });
  assert(p2.x >= 16 + 30, 'T5 clamp min x: ' + p2.x);
  assert(p2.x <= 16 + 343 - 30, 'T5 clamp max x: ' + p2.x);
  assert(p2.y >= cardY + 30 && p2.y <= cardY + cardH - 30, 'T5 clamp y in margin: ' + p2.y);
  // 蒲团摆到 y 边缘 0.99
  g.state.deco = [{ id: 'cushion', x: 0.5, y: 0.99, r: 0 }];
  var p3 = g.walkSpotPos(matSpot, cardY, cardH, { x: 0, y: 0 });
  assert(p3.y >= cardY + 30 && p3.y <= cardY + cardH - 30, 'T5 clamp y at edge: ' + p3.y);
  // gift 蒲团（未拥有也算摆放 → mat 适配）
  g.state.decoOwned = []; g.state.deco = [{ id: 'cushion', x: 0.5, y: 0.74, r: 0, gift: true, by: '友' }];
  var p4 = g.walkSpotPos(matSpot, cardY, cardH, { x: 0, y: 0 });
  assert(Math.abs(p4.x - expX1) < 0.01, 'T5 gift cushion: mat adapts (' + p4.x + ') vs (' + expX1 + ')');
  // 非拥有且非 gift 的 cushion → 不适配（保持默认）
  g.state.decoOwned = []; g.state.deco = [{ id: 'cushion', x: 0.5, y: 0.74, r: 0 }];
  var p5 = g.walkSpotPos(matSpot, cardY, cardH, { x: 0, y: 0 });
  assert(Math.abs(p5.x - expX0) < 0.01, 'T5 unowned non-gift cushion: no adapt (' + p5.x + ') vs (' + expX0 + ')');
}

// ---------- 6. drawMushroom sit：opts.sit 时压扁；opts.sit && lifted 时不压（不坐） ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  var cap = g.capById('red');
  // 坐姿不报错
  try { g.drawMushroom(187, 200, 1, cap, 1.5, { mood: 'happy', sit: 1 }); }
  catch (e) { assert(false, 'T6 drawMushroom sit=1 no error: ' + e.message); }
  // 坐 + lifted → 不坐（sitY 仍为 1）
  try { g.drawMushroom(187, 200, 1, cap, 1.5, { mood: 'happy', sit: 1, lifted: true }); }
  catch (e) { assert(false, 'T6 drawMushroom sit+lifted no error: ' + e.message); }
  // sit=0 不报错
  try { g.drawMushroom(187, 200, 1, cap, 1.5, { mood: 'happy', sit: 0 }); }
  catch (e) { assert(false, 'T6 drawMushroom sit=0 no error: ' + e.message); }
  assert(h.errs() === 0, 'T6 no errors rendering sit variants');
}

// ---------- 7. walkLine 坐垫句：摆蒲团且停留相脚下是 mat → 偶拍返回 SIT_LINES；否则回 null/天气句 ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  g.ui.tab = 'home';
  // 冷启动 walkState（走到 hold）
  h.stepFrame(1000);
  // 把 walkState 强制设为 hold 在 mat 点上
  var matSpot = null;
  for (var i = 0; i < g.WALK_SPOTS.length; i++) if (g.WALK_SPOTS[i].k === 'mat') matSpot = g.WALK_SPOTS[i];
  g.ui.walkState.fromSpot = matSpot;
  g.ui.walkState.toSpot = matSpot;
  g.ui.walkState.phase = 'hold';
  g.ui.walkState.t0 = g.anim ? g.anim.t : 0;
  g.ui.walkState.progress = 0;
  // 摆蒲团
  g.state.decoOwned = ['cushion'];
  g.state.deco = [{ id: 'cushion', x: 0.5, y: 0.74, r: 0 }];
  // 偶数拍应返回 SIT_LINES 的某句
  var si = g.slotIndex(new Date().getHours());
  var t = g.anim ? g.anim.t : 1000;
  var beat = Math.floor(t / g.IDLE_PERIOD);
  // 调整 t 让 beat 为偶数
  if (beat % 2 !== 0) t = t + g.IDLE_PERIOD;
  var line = g.walkLine(t, si, g.liveMood(si).key, g.todayWeather().k);
  var expectedIdx = g.hashStr('sit|' + g.todayKey() + '|' + si) % g.SIT_LINES.length;
  var expected = g.SIT_LINES[expectedIdx];
  assert(line === expected, 'T7 walkLine returns SIT_LINES on hold+mat+cushion (even beat): "' + line + '" vs "' + expected + '"');
  // 没蒲团时偶拍不再返回 SIT_LINES（回天气句或 null）
  g.state.decoOwned = []; g.state.deco = [];
  var line2 = g.walkLine(t, si, g.liveMood(si).key, g.todayWeather().k);
  assert(line2 !== expected, 'T7 no cushion: walkLine does NOT return SIT_LINES, got "' + line2 + '"');
  // 走动相不返回坐垫句
  g.state.decoOwned = ['cushion'];
  g.state.deco = [{ id: 'cushion', x: 0.5, y: 0.74, r: 0 }];
  g.ui.walkState.phase = 'walk';
  g.ui.walkState.progress = 0.5;
  g.ui.walkState.fromSpot = matSpot;
  g.ui.walkState.toSpot = g.WALK_SPOTS[0];
  var line3 = g.walkLine(t, si, g.liveMood(si).key, g.todayWeather().k);
  assert(line3 && line3.indexOf('踱到') >= 0, 'T7 walking: walkLine returns walk line, got "' + line3 + '"');
}

// ---------- 8. 首页物件 tap 热点：收益恒等（不加币/亲近度）；toast 触发；只在无面板时注册 ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  g.state.decoOwned = ['lamp'];
  g.state.deco = [{ id: 'lamp', x: 0.5, y: 0.5, r: 0 }];
  g.ui.tab = 'home';
  // 第一帧会弹出跨年卡等里程碑（12-28 在窗口内）——先清队列与弹卡再采样热点
  h.stepFrame(1000);
  g.milestoneQueue.length = 0;
  g.ui.milestone = null;
  g.closeOtherPanels();
  h.stepFrame(1100);
  // 找 lamp 热点（50×50，中心在 lamp 映射处）
  var lampHs = (g.hotspots || []).find(function (x) { return x.w === 50 && x.h === 50; });
  assert(lampHs, 'T8 lamp tap hotspot registered');
  if (lampHs) {
    var coinsBefore = g.state.coins;
    var petBefore = g.state.petCount;
    g.ui.toast = ''; g.ui.toastTimer = 0;
    lampHs.fn();
    assert(g.state.coins === coinsBefore, 'T8 tap: coins unchanged ' + g.state.coins + ' vs ' + coinsBefore);
    assert(g.state.petCount === petBefore, 'T8 tap: petCount unchanged');
    assert(g.ui.toastTimer > 0 && g.ui.toast, 'T8 tap: showToast set ui.toast, got "' + g.ui.toast + '"');
    var expected = g.DECO_TAP_LINES.lamp[g.hashStr('decotap|' + g.todayKey() + '|lamp|' + (g.state.petCount || 0)) % 2];
    assert(g.ui.toast === expected, 'T8 tap: toast matches DECO_TAP_LINES deterministic, got "' + g.ui.toast + '" vs "' + expected + '"');
  }
  // 打开面板时热点不应注册
  g.closeOtherPanels();
  g.openShopPanel();
  g.milestoneQueue.length = 0;
  g.ui.milestone = null;
  h.stepFrame(2000);
  var lampInPanel = (g.hotspots || []).some(function (x) { return x.w === 50 && x.h === 50; });
  assert(!lampInPanel, 'T8 no deco tap hotspot when a panel is open');
  g.closeOtherPanels();
}

// ---------- 9. 分享卡不受影响：doShare('daily') 照常出 500×400，DECO_ENV 不泄漏到卡里 ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  g.state.decoOwned = ['lamp', 'cushion'];
  g.state.deco = [{ id: 'lamp', x: 0.5, y: 0.5, r: 0 }, { id: 'cushion', x: 0.5, y: 0.74, r: 0 }];
  g.ui.tab = 'home';
  h.stepFrame(1000);
  // doShare 走 autoShareCard → drawShareCard 调 drawDecoLayer → DECO_ENV 应为 null（卡内物件原样）
  var decoEnvBefore = g.DECO_ENV;
  g.doShare('daily', {});
  assert(decoEnvBefore === null, 'T9 DECO_ENV null before doShare');
  assert(g.DECO_ENV === null, 'T9 DECO_ENV null after doShare');
  var tc = h.tempCalls();
  assert(tc.length >= 1, 'T9 doShare produced a temp call');
  if (tc.length) {
    var last = tc[tc.length - 1];
    assert(last.width === 500 && last.height === 400, 'T9 share card 500x400, got ' + last.width + 'x' + last.height);
  }
  assert(h.errs() === 0, 'T9 no errors during doShare with decos');
}

// ---------- 10. 晒一晒 groups 仍 40；drawDecoLayer / drawScene / drawShopPanel 未被改签名 ----------
{
  var mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    var count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T10 share sheet opts 40, got ' + count);
  }
  // drawDecoLayer 签名不变
  var iDL = srcText.indexOf('function drawDecoLayer(');
  assert(iDL >= 0, 'T10 drawDecoLayer exists');
  var sigDL = srcText.slice(iDL, srcText.indexOf(')', iDL) + 1);
  assert(sigDL === 'function drawDecoLayer(x, y, w, h, t)', 'T10 drawDecoLayer signature unchanged: ' + sigDL);
  // drawScene 签名不变
  var iDS = srcText.indexOf('function drawScene(');
  var sigDS = srcText.slice(iDS, srcText.indexOf(')', iDS) + 1);
  assert(sigDS === 'function drawScene(x, y, w, h, scene, t)', 'T10 drawScene signature unchanged: ' + sigDS);
  // drawShopPanel 签名不变
  var iSP = srcText.indexOf('function drawShopPanel(');
  var sigSP = srcText.slice(iSP, srcText.indexOf(')', iSP) + 1);
  assert(sigSP === 'function drawShopPanel(t)', 'T10 drawShopPanel signature unchanged: ' + sigSP);
  // DECO_ENV 单对象复用（无每帧 new）
  var envMatches = srcText.match(/DECO_ENV\s*=\s*_decoEnvCache/g);
  assert(envMatches && envMatches.length >= 1, 'T10 DECO_ENV reuses _decoEnvCache, no new object literal assignment');
  assert(srcText.indexOf('DECO_ENV = {') < 0, 'T10 DECO_ENV never assigned a fresh object literal');
  // 不进 state（不新增存档字段）
  assert(srcText.indexOf('state.decoEnv') < 0, 'T10 DECO_ENV not in state');
}

// ---------- 11. walk/touch/bubble/easter 回归：渲染关键态无 error ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  g.state.decoOwned = ['lamp', 'cushion'];
  g.state.deco = [{ id: 'lamp', x: 0.5, y: 0.5, r: 0 }, { id: 'cushion', x: 0.5, y: 0.74, r: 0 }];
  g.ui.tab = 'home';
  h.stepFrame(1000);
  // lifted
  g.ui.lifted = true; g.ui.liftX = 120; g.ui.liftY = 220;
  h.stepFrame(1500); h.stepFrame(2000);
  assert(h.errs() === 0, 'T11 lifted render no error');
  g.ui.lifted = false;
  // liftDrop
  g.ui.liftDrop = { t: 0.1, fromX: 100, fromY: 200 };
  h.stepFrame(2500);
  assert(h.errs() === 0, 'T11 liftDrop render no error');
  g.ui.liftDrop = null;
  // hugGlow
  g.ui.hugGlow = 1.0;
  h.stepFrame(3000);
  assert(h.errs() === 0, 'T11 hugGlow render no error');
  g.ui.hugGlow = 0;
  // easter
  g.ui.easterFx = { pose: 'roll', t: 1.0 };
  h.stepFrame(3500);
  assert(h.errs() === 0, 'T11 easter roll render no error');
  g.ui.easterFx = { pose: 'hide', t: 1.0 };
  h.stepFrame(4000);
  assert(h.errs() === 0, 'T11 easter hide render no error');
  g.ui.easterFx = null;
  // bubble
  g.ui.moodBubble = { line: '碎碎念', key: 'calm', t: 2.0, w: 80, x: 187, y: 120 };
  h.stepFrame(4500);
  assert(h.errs() === 0, 'T11 bubble render no error');
}

console.log(bad ? 'ROUND30 TESTS FAILED ' + bad : 'ROUND30 TESTS OK');
process.exit(bad ? 2 : 0);
