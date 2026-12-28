// Round-51: 节日加深（isHoliday + HOLIDAY_LINES + HOLIDAY_DECOR 大场面装饰 + 台词条优先 + milestone 文案）
// 断言：表 / 纯函数 / drawScene 节日装饰锚点 / 台词条节日偶拍 / dailyRefresh milestone 文案 / 契约（晒 39 / snapshot / state 无新字段 / ES5）
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const _dataJs = fs.readFileSync(path.join(ROOT, "src", "data.js"), "utf8");
const srcText = src + "\n" + _dataJs; // 拆分后表在 src/data.js，扫描用拼接源

function makeCtx(rec) {
  const noop = function () {};
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','strokeText','drawImage','setLineDash','strokeRect'].forEach(function (n) { ctx[n] = noop; });
  ctx.fillText = function (s) { if (rec) rec.texts.push(String(s)); };
  if (rec) { ctx.fill = function () { rec.fills++; }; }
  return new Proxy(ctx, { set: function (t, k, v) { t[k] = v; return true; }, get: function (t, k) { return k in t ? t[k] : noop; } });
}

let bad = 0;
function assert(cond, msg) { if (!cond) { bad++; console.log('FAIL:', msg); } }

function boot() {
  const store = {};
  let frameCb = null;
  let errs = 0;
  const rec = { texts: [], fills: 0 };
  function freshCtx() { return makeCtx(rec); }
  const g = {
    requestAnimationFrame: function (cb) { frameCb = cb; return 1; },
    setTimeout: function () { return 1; }, clearTimeout: function () {}, setInterval: function () { return 1; },
    console: { error: function () { errs++; }, log: function () {} },
    Date: Date, Math: Math, JSON: JSON, Object: Object, Array: Array, String: String, Number: Number, Boolean: Boolean, RegExp: RegExp, parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN, encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent, unescape: unescape, escape: escape,
    wx: {
      getSystemInfoSync: function () { return { pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }; },
      getStorageSync: function (k) { return store[k]; },
      setStorageSync: function (k, v) { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: function () { return { width: 0, height: 0, getContext: function () { return freshCtx(); }, toTempFilePathSync: function () { return 'tmp://c.png'; } }; },
      showModal: function () {}, showToast: function () {}, showShareMenu: function () {}, createRewardedVideoAd: function () { return null; },
      getLaunchOptionsSync: function () { return { query: {} }; }, onShow: function () {}, getOpenDataContext: function () { return null; },
      onTouchStart: function () {}, onTouchMove: function () {}, onTouchEnd: function () {},
      setUserCloudStorage: function (o) { if (o.success) o.success(); }, saveImageToPhotosAlbum: function (o) { if (o.success) o.success(); },
      showShareImageMenu: function (o) { if (o.success) o.success(); }, shareAppMessage: function () {},
      vibrateShort: function () {}, createWebAudioContext: function () { return null; }
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(srcText, g, { filename: 'game.js' });
  function stepFrame() { if (frameCb) { var cb = frameCb; frameCb = null; cb(Date.now()); } }
  return { g: g, stepFrame: stepFrame, errs: function () { return errs; }, rec: rec, store: store };
}

// ---------- 1. 表：HOLIDAY_LINES 3 md 各 2 句 ≤18 字；HOLIDAY_DECOR 3 md 各 draw 函数 ----------
{
  assert(typeof g_HOLIDAY_LINES() === 'object', 'T1 HOLIDAY_LINES exists (loaded below)');
  function g_HOLIDAY_LINES() { return evalInGlobal('HOLIDAY_LINES'); }
}
function evalInGlobal(name) {
  const h = boot();
  return h.g[name];
}

// 重新用一个干净 boot 取表
{
  const h = boot();
  const g = h.g;
  assert(g.HOLIDAY_LINES && typeof g.HOLIDAY_LINES === 'object', 'T1 HOLIDAY_LINES exists');
  var mdKeys = ['01-01', '12-25', '12-31'];
  for (var i = 0; i < mdKeys.length; i++) {
    var k = mdKeys[i];
    var arr = g.HOLIDAY_LINES[k];
    assert(Array.isArray(arr) && arr.length === 2, 'T1 HOLIDAY_LINES[' + k + '] has 2 lines, got ' + (arr && arr.length));
    if (arr) {
      for (var j = 0; j < arr.length; j++) {
        assert(typeof arr[j] === 'string' && arr[j].length > 0 && arr[j].length <= 18, 'T1 HOLIDAY_LINES[' + k + '][' + j + '] ≤18 chars, got "' + arr[j] + '"');
      }
    }
  }
  assert(g.HOLIDAY_DECOR && typeof g.HOLIDAY_DECOR === 'object', 'T1 HOLIDAY_DECOR exists');
  for (var d = 0; d < mdKeys.length; d++) {
    var dk = mdKeys[d];
    var dec = g.HOLIDAY_DECOR[dk];
    assert(dec && typeof dec.draw === 'function', 'T1 HOLIDAY_DECOR[' + dk + '].draw is function');
  }
}

// ---------- 2. isHoliday 真值表 ----------
{
  const h = boot();
  const g = h.g;
  assert(typeof g.isHoliday === 'function', 'T2 isHoliday exists');
  assert(g.isHoliday(null) === false, 'T2 null → false');
  assert(g.isHoliday({ name: '元旦' }) === true, 'T2 元旦 true');
  assert(g.isHoliday({ name: '圣诞' }) === true, 'T2 圣诞 true');
  assert(g.isHoliday({ name: '跨年夜' }) === true, 'T2 跨年夜 true');
  assert(g.isHoliday({ name: '立春' }) === false, 'T2 立春 false (pure term)');
  assert(g.isHoliday({ name: '雨水' }) === false, 'T2 雨水 false');
  assert(g.isHoliday({ name: '小寒' }) === false, 'T2 小寒 false');
  assert(g.isHoliday({ name: '冬至' }) === false, 'T2 冬至 false');
  assert(g.isHoliday({ md: '01-01' }) === false, 'T2 no name → false');
  // TERMS 实际节日条目
  var tms = g.TERMS;
  var holidayInTerms = 0;
  for (var i = 0; i < tms.length; i++) if (g.isHoliday(tms[i])) holidayInTerms++;
  assert(holidayInTerms === 3, 'T2 TERMS has exactly 3 holidays (元旦/圣诞/跨年? note TERMS has no 跨年夜), got ' + holidayInTerms);
}

// ---------- 3. holidayDecorFor md 映射 + 未命中 null ----------
{
  const h = boot();
  const g = h.g;
  assert(typeof g.holidayDecorFor === 'function', 'T3 holidayDecorFor exists');
  assert(g.holidayDecorFor('01-01') === g.HOLIDAY_DECOR['01-01'], 'T3 01-01 → decor');
  assert(g.holidayDecorFor('12-25') === g.HOLIDAY_DECOR['12-25'], 'T3 12-25 → decor');
  assert(g.holidayDecorFor('12-31') === g.HOLIDAY_DECOR['12-31'], 'T3 12-31 → decor');
  assert(g.holidayDecorFor('12-21') === null, 'T3 12-21 (冬至) → null');
  assert(g.holidayDecorFor(null) === null, 'T3 null → null');
  assert(g.holidayDecorFor('') === null, 'T3 empty → null');
}

// ---------- 4. drawScene 节日装饰源码锚点 ----------
{
  // drawScene 末尾：节日装饰在 drawSceneAmbient 之后、ctx.restore() 之前；w>=200 门
  var iAmbient = srcText.indexOf('drawSceneAmbient(x, y, w, h, scene);');
  var iRestore = srcText.indexOf('ctx.restore();', iAmbient);
  // 主会话 review 修复后 drawScene 缓存了 termFor()：_tm51 = termFor(); isHoliday(_tm51) ? holidayDecorFor(_tm51.md)
  var iHd = srcText.indexOf('holidayDecorFor(_tm51.md)', iAmbient);
  assert(iAmbient > 0, 'T4 drawSceneAmbient anchor exists');
  assert(iHd > iAmbient && iHd < iRestore, 'T4 holiday decor block between ambient and restore (' + iHd + ' vs ' + iAmbient + '/' + iRestore + ')');
  assert(srcText.indexOf('if (w >= 200) {', iAmbient) > 0 && srcText.indexOf('if (w >= 200) {', iAmbient) < iRestore, 'T4 w>=200 gate for holiday decor');
  assert(srcText.indexOf('var _tm51 = termFor();') > 0 && srcText.indexOf('isHoliday(_tm51)') > 0, 'T4 isHoliday guard present (cached termFor)');
  // 节日装饰只画大场景（缩略图不画）——与 fx 粒子层 w>=200 同门
}

// ---------- 5. 节日装饰绘制不报错（mock 12-25 日期） ----------
{
  const h = boot();
  const g = h.g;
  // 把 termFor stub 成 12-25
  g.termFor = function () { return g.termByMd('12-25'); };
  var errs0 = h.errs();
  // 直接调 drawScene 大场景
  g.drawScene(16, 84, 343, 286, 'coffee', 1.5);
  var errs1 = h.errs();
  assert(errs1 === errs0, 'T5 drawScene coffee on 12-25 holiday no errors, errs=' + errs1);
  // 小场景不画节日装饰（w<200）也不报错
  g.drawScene(0, 0, 60, 60, 'coffee', 1.5);
  assert(h.errs() === errs1, 'T5 drawScene small scene no errors');
}

// ---------- 6. 台词条：节日偶数拍用 HOLIDAY_LINES；奇数拍原样；非节日日 termCompanyLine ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.state.owned = [{ cap: 'red', day: g.todayKey() }]; g.state.active = 'red';
  g.state.dailyStats = {}; g.state.dailyAnswers = {};
  g.ui.tab = 'home'; g.ui.slotOverride = 1;
  g.ui.lastBubbleBeat = 1e9; g.ui.moodBubble = null;
  // stub termFor → 12-25 圣诞
  g.termFor = function () { return g.termByMd('12-25'); };
  g.anim.t = 0; h.stepFrame();
  g.ui.walkState.fromSpot = g.WALK_SPOTS[0]; g.ui.walkState.toSpot = g.WALK_SPOTS[0]; g.ui.walkState.phase = 'hold'; g.ui.walkState.t0 = 0; g.ui.walkState.progress = 0;
  // 偶数拍（beat 0）
  g.anim.t = 0; h.rec.texts.length = 0; h.stepFrame();
  var tm = g.termByMd('12-25');
  var hlines = g.HOLIDAY_LINES['12-25'];
  var expH = hlines[g.hashStr('holiday|' + g.todayKey() + '|0') % hlines.length];
  assert(h.rec.texts.indexOf(expH) >= 0, 'T6 holiday even beat shows HOLIDAY_LINES "' + expH + '", got: ' + h.rec.texts.slice(0, 20).join('|'));
  // 奇数拍仍走 idleAct（不显示节日句也不显示 termCompanyLine）
  g.anim.t = g.IDLE_PERIOD * 1.1; h.rec.texts.length = 0; h.stepFrame();
  assert(h.rec.texts.indexOf(expH) < 0, 'T6 holiday odd beat does NOT show holiday line');
  // 非节日日（stub → 12-21 冬至，纯节气）：偶数拍走 termCompanyLine 不进 HOLIDAY_LINES
  g.termFor = function () { return g.termByMd('12-21'); };
  g.anim.t = 0; h.stepFrame();
  g.ui.walkState.fromSpot = g.WALK_SPOTS[0]; g.ui.walkState.toSpot = g.WALK_SPOTS[0]; g.ui.walkState.phase = 'hold';
  g.anim.t = 0; h.rec.texts.length = 0; h.stepFrame();
  var tm2 = g.termByMd('12-21');
  var expTerm = g.termCompanyLine(tm2);
  assert(h.rec.texts.indexOf(expTerm) >= 0, 'T6 non-holiday term day even beat shows termCompanyLine "' + expTerm + '", got: ' + h.rec.texts.slice(0, 20).join('|'));
  // 冬至偶数拍不出现 HOLIDAY_LINES 句
  var anyHoliday = false;
  for (var hk in g.HOLIDAY_LINES) for (var hi = 0; hi < g.HOLIDAY_LINES[hk].length; hi++) if (h.rec.texts.indexOf(g.HOLIDAY_LINES[hk][hi]) >= 0) anyHoliday = true;
  assert(!anyHoliday, 'T6 non-holiday day does NOT show any HOLIDAY_LINES sentence');
}

// ---------- 7. 台词条优先级源码顺序：holiday 分支在 nap 之后、term 之前 ----------
{
  var iNap = srcText.indexOf("else if (_napNowLine && beat % 2 === 0)");
  var iHoliday = srcText.indexOf("else if (tmNow && isHoliday(tmNow) && beat % 2 === 0)");
  var iTerm = srcText.indexOf("else if (tmNow && beat % 2 === 0) line = termCompanyLine(tmNow);");
  assert(iNap > 0 && iHoliday > 0 && iTerm > 0, 'T7 anchors exist (' + iNap + '/' + iHoliday + '/' + iTerm + ')');
  assert(iNap < iHoliday && iHoliday < iTerm, 'T7 source order: nap < holiday < term (' + iNap + '/' + iHoliday + '/' + iTerm + ')');
}

// ---------- 8. dailyRefresh milestone 文案：节日「节日限定」+HOLIDAY_LINES 首句；非节日「今日限定」 ----------
{
  const h = boot();
  const g = h.g;
  // stub termFor → 12-25，清 tips 让 tipOnce 命中
  g.termFor = function () { return g.termByMd('12-25'); };
  if (!g.state.tips) g.state.tips = {};
  delete g.state.tips['term:' + g.todayKey()];
  g.state.lastOpen = ''; // 强制进翻新分支
  g.dailyRefresh();
  var mq = g.milestoneQueue;
  var found = null;
  for (var i = 0; i < mq.length; i++) if (mq[i] && mq[i].title && mq[i].title.indexOf('节日限定') >= 0) found = mq[i];
  assert(found, 'T8 12-25 dailyRefresh pushes milestone with 「节日限定」 title, queue: ' + JSON.stringify(mq.slice(0, 3)));
  if (found) {
    var expected = g.HOLIDAY_LINES['12-25'][0];
    assert(found.line === expected, 'T8 holiday milestone line = HOLIDAY_LINES first, got "' + found.line + '" expected "' + expected + '"');
    assert(found.shareKind === 'term', 'T8 holiday milestone shareKind still term');
  }
  // 非节日日（12-21 冬至）：title 含「今日限定」
  const h2 = boot();
  const g2 = h2.g;
  g2.termFor = function () { return g2.termByMd('12-21'); };
  if (!g2.state.tips) g2.state.tips = {};
  delete g2.state.tips['term:' + g2.todayKey()];
  g2.state.lastOpen = '';
  g2.dailyRefresh();
  var mq2 = g2.milestoneQueue;
  var found2 = null;
  for (var j = 0; j < mq2.length; j++) if (mq2[j] && mq2[j].title && mq2[j].title.indexOf('今日限定') >= 0) found2 = mq2[j];
  assert(found2, 'T8 12-21 dailyRefresh pushes milestone with 「今日限定」 title');
  if (found2) assert(found2.line === g2.termByMd('12-21').line, 'T8 non-holiday milestone line = tm.line');
}

// ---------- 9. 契约：零新 state/ui 字段 / 晒 39 / snapshot 无 holiday / ES5 ----------
{
  assert(srcText.indexOf('state.holiday') < 0, 'T9 no state.holiday field');
  assert(srcText.indexOf('ui.holiday') < 0, 'T9 no ui.holiday field');
  assert(srcText.indexOf('holidaySeen') < 0, 'T9 no holidaySeen field (avoid confusion with weatherSeen)');
  // 晒一晒 39
  var iSheet = srcText.indexOf('function drawShareSheet');
  var iRec = srcText.indexOf('var recPicks = shareTodayPicks();', iSheet);
  var seg = srcText.slice(iSheet, iRec);
  var labelCount = (seg.match(/\{ label:/g) || []).length;
  assert(labelCount === 40, 'T9 share sheet still 40 opts, got ' + labelCount);
  // todaySnapshot 无 holiday 字段
  var iSnap = srcText.indexOf('function todaySnapshot');
  var snapSeg = srcText.slice(iSnap, iSnap + 2000);
  assert(snapSeg.indexOf('holiday') < 0 && snapSeg.indexOf('HOLIDAY') < 0, 'T9 todaySnapshot has no holiday/HOLIDAY field');
  // HOLIDAY_DECOR 绘制函数无 Math.random（HOLIDAY_DECOR 仍留在 game.js，含 function 字段）
  var iDec = srcText.indexOf('var HOLIDAY_DECOR');
  var iDecEnd = srcText.indexOf('\n};', iDec) + 2;
  var segDec = srcText.slice(iDec, iDecEnd > iDec ? iDecEnd : iDec + 4000);
  assert(segDec.indexOf('Math.random') < 0, 'T9 HOLIDAY_DECOR no Math.random');
  // ES5: 新段无 let/const/=>/`（HOLIDAY_LINES 在 src/data.js）
  var iHL = _dataJs.indexOf('var HOLIDAY_LINES');
  var iHLEnd = _dataJs.indexOf('var VISIT_MSGS', iHL);
  var segHL = _dataJs.slice(iHL, iHLEnd > iHL ? iHLEnd : iHL + 5000);
  assert(!/\b(let|const)\s/.test(segHL), 'T9 no let/const in HOLIDAY tables/decor');
  assert(segHL.indexOf('=>') < 0, 'T9 no arrow fns in HOLIDAY tables/decor');
  assert(segHL.indexOf('`') < 0, 'T9 no template literals in HOLIDAY tables/decor');
}

if (bad === 0) console.log('ROUND51 TESTS OK');
else console.log('ROUND51 TESTS FAILED ' + bad);
process.exit(bad ? 1 : 0);
