// Round-25: 隐藏彩蛋（连续点 / 拖角落 / 深夜打开）回归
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
  let nowMs = (opts && opts.nowMs) ? opts.nowMs : 0;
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
  injectRequire(g, ROOT); vm.runInNewContext(srcText, g, { filename: 'game.js' });
  // playSfx 收集（无 audio ctx 时静默）
  const origPlaySfx = g.playSfx;
  g.playSfx = function (name) { sfxLog.push(name); if (!g.sfxCtx) return; };
  function stepFrame(ms) {
    if (typeof ms === 'number') nowMs += ms;
    if (frameCb) { const cb = frameCb; frameCb = null; cb(nowMs); }
  }
  function fire(arr, ev) { arr.forEach(function (f) { f(ev); }); }
  return { g, th, holdFns, errs: () => errs, stepFrame, fire, buzzes: () => buzzes, sfxLog: () => sfxLog };
}

function tapAt(h, x, y) {
  h.fire(h.th.start, { touches: [{ clientX: x, clientY: y }] });
  h.fire(h.th.end, { changedTouches: [{ clientX: x, clientY: y }] });
}

// ---------- 1. EASTER_LINES / 常量 ----------
{
  const easter = g_EASTER_LINES();
  assert(Array.isArray(easter) && easter.length >= 6, 'T1 EASTER_LINES >=6, got ' + (easter ? easter.length : 'null'));
  assert(g_PET_TAP_EGG() === 5, 'T1 PET_TAP_EGG = 5, got ' + g_PET_TAP_EGG());
  assert(g_PET_TAP_RUN_RESET() >= 1.0 && g_PET_TAP_RUN_RESET() <= 1.5, 'T1 PET_TAP_RUN_RESET ~1.2, got ' + g_PET_TAP_RUN_RESET());
  assert(g_CORNER_PAD() >= 30 && g_CORNER_PAD() <= 40, 'T1 CORNER_PAD ~36, got ' + g_CORNER_PAD());
}

// ---------- 2. 连续点 5 下触发 roll，收益恒等 ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  g.closeOtherPanels();
  h.stepFrame(16);
  const hot = (g.hotspots || []).find(function (x) { return x.isPet; });
  assert(!!hot, 'T2 pet hot registered');
  const cx = hot.x + hot.w / 2, cy = hot.y + hot.h / 2 + g.TOP;
  const beforePC = g.state.petCount;
  const beforeCoins = g.state.coins;
  // 连续 5 下 tap 摸菇
  for (let i = 0; i < 5; i++) {
    tapAt(h, cx, cy);
    h.stepFrame(50); // 推进一点时间，但不超 1.2s
  }
  assert(!!g.ui.easterFx && g.ui.easterFx.pose === 'roll', 'T2 after 5 taps easterFx.pose=roll, got ' + (g.ui.easterFx ? g.ui.easterFx.pose : 'null'));
  // petTapRun 触发后归零
  assert(g.petTapRun === 0, 'T2 petTapRun reset to 0 after trigger, got ' + g.petTapRun);
  // 收益恒等：5 次 tap 各 +1 petCount +1 coins（彩蛋不加额外收益）
  assert(g.state.petCount === beforePC + 5, 'T2 petCount +5 (egg adds no extra), got ' + (g.state.petCount - beforePC));
  assert(g.state.coins === beforeCoins + 5, 'T2 coins +5 (egg adds no extra), got ' + (g.state.coins - beforeCoins));
  // sfx 有 milestone，buzz 有 light
  assert(h.sfxLog().indexOf('milestone') >= 0, 'T2 triggerEaster plays milestone sfx, got ' + JSON.stringify(h.sfxLog()));
  assert(h.buzzes().indexOf('light') >= 0, 'T2 triggerEaster buzz light');
  h.stepFrame(16);
  assert(h.errs() === 0, 'T2 no render error during roll');
}

// ---------- 3. tap 间隔超过 RESET 重置 ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  g.closeOtherPanels();
  h.stepFrame(16);
  const hot = (g.hotspots || []).find(function (x) { return x.isPet; });
  const cx = hot.x + hot.w / 2, cy = hot.y + hot.h / 2 + g.TOP;
  // 3 次 tap
  for (let i = 0; i < 3; i++) { tapAt(h, cx, cy); h.stepFrame(50); }
  assert(g.petTapRun === 3, 'T3 petTapRun=3 after 3 taps, got ' + g.petTapRun);
  // 模拟 >1.2s 间隔：frame() 用真实 Date.now() 差计 dt，测试里几乎为 0，
  // 直接把 petTapRunT 倒推到 1.2s 前即可触发重置。
  g.petTapRunT = g.anim.t - 1.3;
  // 下一次 tap 应从 1 重新计
  tapAt(h, cx, cy);
  h.stepFrame(50);
  assert(g.petTapRun === 1, 'T3 petTapRun reset to 1 after >1.2s gap, got ' + g.petTapRun);
  // 不触发彩蛋
  assert(!g.ui.easterFx, 'T3 no easterFx after reset (only 1 tap)');
}

// ---------- 4. 拖到角落触发 hide；中央不触发 ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  g.closeOtherPanels();
  h.stepFrame(16);
  const hot = (g.hotspots || []).find(function (x) { return x.isPet; });
  const cx = hot.x + hot.w / 2, cy = hot.y + hot.h / 2 + g.TOP;
  // 拖到左角：liftX < CORNER_PAD
  h.fire(h.th.start, { touches: [{ clientX: cx, clientY: cy }] });
  h.fire(h.th.move, { touches: [{ clientX: 20, clientY: cy + 10 }] }); // 角落 x=20 < 36
  h.stepFrame(16);
  assert(g.ui.lifted === true, 'T4 drag to left corner = lifted');
  h.fire(h.th.end, { changedTouches: [{ clientX: 20, clientY: cy + 10 }] });
  assert(g.ui.lifted === false, 'T4 dropped after corner drag');
  assert(!!g.ui.easterFx && g.ui.easterFx.pose === 'hide', 'T4 left corner drop = hide, got ' + (g.ui.easterFx ? g.ui.easterFx.pose : 'null'));
  h.stepFrame(16);
  assert(h.errs() === 0, 'T4 no render error during hide');

  // 拖到中央不触发（liftDrop 期间不注册 petHot，先等回弹结束）
  g.ui.easterFx = null;
  g.ui.liftDrop = null;
  h.stepFrame(16); g.closeOtherPanels(); h.stepFrame(16);
  const hot2 = (g.hotspots || []).find(function (x) { return x.isPet; });
  assert(!!hot2, 'T4 pet hot re-registered after rebound');
  const cx2 = hot2.x + hot2.w / 2, cy2 = hot2.y + hot2.h / 2 + g.TOP;
  h.fire(h.th.start, { touches: [{ clientX: cx2, clientY: cy2 }] });
  // 纵向位移需 >12px 才越过拖拽阈值（onTouchMove 用 `> 12` 严格判定）；
  // 蘑菇走位 x 可能恰好 ≈ 187（toSpot=mat 时），横向位移不足，故靠纵向 40px 保证 dragged=true。
  h.fire(h.th.move, { touches: [{ clientX: 187, clientY: cy2 + 40 }] }); // 中央 x=187，纵向越阈值
  h.stepFrame(16);
  assert(g.ui.lifted === true, 'T4 drag to center = lifted');
  h.fire(h.th.end, { changedTouches: [{ clientX: 187, clientY: cy2 + 40 }] });
  assert(!g.ui.easterFx, 'T4 center drop does not trigger hide');
}

// ---------- 5. 深夜打开触发里程碑，同日不重复 ----------
{
  const store = {};
  const h = boot({ store });
  const g = h.g;
  // 深夜彩蛋在 dailyRefresh 末尾：dailyRefresh 已在 boot 时执行过一次（module top-level）
  // 此时若当时时间已是夜时段，milestoneQueue 应该已经有深夜卡
  // mock 时钟在 boot 后改不了模块 top-level 的 dailyRefresh，所以直接清 queue 再手动调 dailyRefresh
  g.milestoneQueue.length = 0;
  // 用 ui.slotOverride 模拟夜时段不直接控制 dailyRefresh 内的 slotIndex(new Date().getHours())
  // 因此直接验证 dailyRefresh 在真实夜时段被调用的行为：
  // 如果当前真实时间是夜时段，调 dailyRefresh 应该 push 一张深夜卡
  var hr = new Date().getHours();
  var isNight = g.slotIndex(hr) >= 6;
  // 清掉今天可能存在的 nightEgg tip，模拟首次
  if (g.state.tips) delete g.state.tips['nightEgg:' + g.todayKey()];
  g.dailyRefresh();
  if (isNight) {
    var nightCard = g.milestoneQueue.filter(function (m) { return m.title === '深夜的小菇'; });
    assert(nightCard.length === 1, 'T5 night hours: deep-night milestone queued once, got ' + nightCard.length);
    // 同日二次 dailyRefresh 不重复
    g.milestoneQueue.length = 0;
    g.dailyRefresh();
    var night2 = g.milestoneQueue.filter(function (m) { return m.title === '深夜的小菇'; });
    assert(night2.length === 0, 'T5 second dailyRefresh same day does not re-queue (tipOnce dedup), got ' + night2.length);
  } else {
    // 非夜时段：不弹
    var nightCard0 = g.milestoneQueue.filter(function (m) { return m.title === '深夜的小菇'; });
    assert(nightCard0.length === 0, 'T5 day hours: no deep-night milestone, got ' + nightCard0.length);
  }
}

// ---------- 6. easterFx 衰减 ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame(16);
  g.ui.easterFx = { pose: 'roll', t: 1.2 };
  h.stepFrame(16);
  assert(!!g.ui.easterFx, 'T6 easterFx still set after small step');
  // frame() 的 dt 来自真实 Date.now() 差（测试连跑 ≈0~几 ms），把 t 置 0 邻域后步进应清空
  g.ui.easterFx.t = 0;
  h.stepFrame(16);
  assert(!g.ui.easterFx, 'T6 easterFx cleared when t reaches 0');
  // hide 同理（1.4s 曲线）
  g.ui.easterFx = { pose: 'hide', t: 1.4 };
  h.stepFrame(16);
  assert(!!g.ui.easterFx, 'T6 hide easterFx still set after small step');
  g.ui.easterFx.t = 0;
  h.stepFrame(16);
  assert(!g.ui.easterFx, 'T6 hide easterFx cleared when t reaches 0');
  // 手动验证衰减语义：t=1.5 步进一步不误清（只有 t<=0 才清）
  g.ui.easterFx = { pose: 'hide', t: 1.5 };
  h.stepFrame(16);
  assert(!!g.ui.easterFx && g.ui.easterFx.t > 1.4, 'T6 hide easterFx persists mid-decay (only clears on <=0)');
}

// ---------- 7. 渲染无 error：roll / hide / lifted / 正常 home ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  g.closeOtherPanels();
  h.stepFrame(16);
  // 正常 home
  h.stepFrame(16);
  assert(h.errs() === 0, 'T7 normal home no error');
  // roll 触发中
  g.ui.easterFx = { pose: 'roll', t: 1.0 };
  h.stepFrame(16);
  assert(h.errs() === 0, 'T7 home with roll no error');
  // hide 触发中
  g.ui.easterFx = { pose: 'hide', t: 1.0 };
  h.stepFrame(16);
  assert(h.errs() === 0, 'T7 home with hide no error');
  // lifted
  g.ui.easterFx = null;
  g.ui.lifted = true; g.ui.liftX = 200; g.ui.liftY = 250;
  h.stepFrame(16);
  assert(h.errs() === 0, 'T7 home lifted no error');
}

// ---------- 8. 手势不回归：长按=hug / 拖拽=lifted ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  g.closeOtherPanels();
  h.stepFrame(16);
  const hot = (g.hotspots || []).find(function (x) { return x.isPet; });
  const cx = hot.x + hot.w / 2, cy = hot.y + hot.h / 2 + g.TOP;
  // tap
  const before = g.state.petCount;
  tapAt(h, cx, cy);
  assert(g.state.petCount === before + 1, 'T8 short tap = pet +1, got ' + (g.state.petCount - before));
  h.stepFrame(50);
  // 长按 → hug
  const b2 = g.state.petCount;
  h.holdFns.length = 0;
  h.fire(h.th.start, { touches: [{ clientX: cx, clientY: cy }] });
  h.holdFns.forEach(function (f) { f(); });
  assert(g.ui.holding === true, 'T8 hold timer sets ui.holding');
  h.fire(h.th.end, { changedTouches: [{ clientX: cx, clientY: cy }] });
  assert(g.state.petCount === b2 + 1, 'T8 long press = hug +1, got ' + (g.state.petCount - b2));
  assert(g.ui.hugGlow > 0, 'T8 hug sets hugGlow');
  assert(g.ui.holding === false, 'T8 holding cleared after hug');
  h.stepFrame(50);
  // 拖拽 → lift → drop
  const b3 = g.state.petCount;
  h.fire(h.th.start, { touches: [{ clientX: cx, clientY: cy }] });
  h.fire(h.th.move, { touches: [{ clientX: cx + 30, clientY: cy + 20 }] });
  assert(g.ui.lifted === true, 'T8 drag from pet = lifted');
  h.stepFrame(16);
  // 拖到中央松手（避免触发 hide）
  h.fire(h.th.move, { touches: [{ clientX: 187, clientY: cy + 6 }] });
  h.fire(h.th.end, { changedTouches: [{ clientX: 187, clientY: cy + 6 }] });
  assert(g.ui.lifted === false, 'T8 touch end drops mushroom');
  assert(g.state.petCount === b3, 'T8 drag does not trigger pet');
}

// ---------- 9. 不泄漏：todaySnapshot 不含 easterFx；doShare('daily') 成功 ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  g.ui.easterFx = { pose: 'roll', t: 1.0 };
  h.stepFrame(16);
  var snap = g.todaySnapshot();
  assert(snap.easterFx === undefined && snap.easter === undefined, 'T9 todaySnapshot does not include easterFx');
  assert(snap.petTapRun === undefined, 'T9 todaySnapshot does not include petTapRun');
  // doShare('daily') 不抛
  var threw = false;
  try { g.doShare('daily', {}); } catch (e) { threw = true; }
  assert(!threw, 'T9 doShare(daily) does not throw with easterFx set');
  // 源码：晒一晒 groups 仍 40
  var mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    var count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T9 share sheet opts count 40, got ' + count);
  }
  // 源码：无新增分享 kind 'roll'/'hide'/'egg'
  assert(srcText.indexOf("kind === 'roll'") < 0, 'T9 no new share kind roll');
  assert(srcText.indexOf("kind === 'hide'") < 0, 'T9 no new share kind hide');
  assert(srcText.indexOf("kind === 'egg'") < 0, 'T9 no new share kind egg');
}

// ---------- 10. 源码断言：onTouchEnd petTapRun 块在 h.fn() 之后；dropMushroom 角落判定在末尾 ----------
{
  // onTouchEnd：h.fn() 后跟 petTapRun 累计块
  var idxFn = srcText.indexOf('h.fn();');
  var idxRun = srcText.indexOf('petTapRun++');
  assert(idxFn > 0 && idxRun > idxFn, 'T10 petTapRun block after h.fn() (idxFn=' + idxFn + ', idxRun=' + idxRun + ')');
  // dropMushroom 角落判定在末尾：triggerEaster('hide' 在 dropMushroom 函数体内
  var idxDrop = srcText.indexOf('function dropMushroom()');
  var idxHide = srcText.indexOf("triggerEaster('hide'", idxDrop);
  assert(idxDrop > 0 && idxHide > idxDrop, 'T10 dropMushroom has corner triggerEaster hide at tail');
  // 角落判定在 dropMushroom 的末尾（之后就是 doHug 函数）
  var idxDoHug = srcText.indexOf('function doHug()', idxDrop);
  assert(idxDoHug > idxHide, 'T10 corner check is before doHug (end of dropMushroom)');
  // ES5 audit 之前已跑过（runall 里），这里只检查无 let/const 在新块
  var easterBlock = srcText.slice(srcText.indexOf('var EASTER_LINES'), srcText.indexOf('var EASTER_LINES') + 600);
  assert(easterBlock.indexOf('let ') < 0 && easterBlock.indexOf('const ') < 0, 'T10 no let/const in EASTER block');
  // ui.easterFx 初始化在 ui 对象里
  assert(srcText.indexOf('easterFx: null') > 0, 'T10 ui.easterFx initialized in ui object');
}

// ---------- 11. 深夜里程碑分享卡可生成（renderOffscreen 在 IS_SHELL 下返 ''，这里只走 spec 构造不抛）----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  var spec = g.shareCardSpec('milestone', { egg: 'night', line: '夜深了', n: 1 });
  assert(spec.tag === '深夜', 'T11 milestone egg spec tag=深夜, got ' + spec.tag);
  assert(spec.title === '深夜的小菇', 'T11 milestone egg spec title=深夜的小菇, got ' + spec.title);
  assert(spec.sub === '夜深了', 'T11 milestone egg spec sub=line, got ' + spec.sub);
}

// 从源码里抽出常量给 T1 用
function g_EASTER_LINES() {
  const m = srcText.match(/var EASTER_LINES = (\[[\s\S]*?\n\];?)/);
  if (!m) return [];
  return vm.runInNewContext('(' + m[1].replace(/;\s*$/, '') + ')', {});
}
function g_PET_TAP_EGG() {
  const m = srcText.match(/var PET_TAP_EGG = (\d+)/);
  return m ? parseInt(m[1], 10) : -1;
}
function g_PET_TAP_RUN_RESET() {
  const m = srcText.match(/var PET_TAP_RUN_RESET = ([\d.]+)/);
  return m ? parseFloat(m[1]) : -1;
}
function g_CORNER_PAD() {
  const m = srcText.match(/var CORNER_PAD = (\d+)/);
  return m ? parseInt(m[1], 10) : -1;
}

console.log(bad ? 'ROUND25 TESTS FAILED ' + bad : 'ROUND25 TESTS OK');
process.exit(bad ? 2 : 0);
