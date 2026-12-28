// Round-50: 家具使用痕（杂货铺「用着的痕迹」行 + tap 累计 ≥5 次专属软话）回归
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
  const toastLog = [];
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent, unescape, escape,
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
      getStorageSync: (k) => store[k],
      setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://m.png' }),
      showModal: () => {}, showToast: (m) => { toastLog.push(m); }, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
      setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: () => {},
      vibrateShort: () => {}, createWebAudioContext: () => null
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(srcText, g, { filename: 'game.js' });
  function stepFrame(ms) { if (typeof ms === 'number') { const cur = g.Date.now ? g.Date.now() : Date.now(); g._fnow = cur + ms; } if (frameCb) { const cb = frameCb; frameCb = null; cb(g._fnow || Date.now()); } }
  return { g, stepFrame, errs: () => errs, toastLog: () => toastLog, store };
}

function setOwned(g, ids) {
  g.state.owned = ids.map(function (id, i) { return { cap: id, day: '2026-12-2' + (i + 1) }; });
}

// ---------- 1. 新表 19 款全覆盖 + 句长 ----------
{
  const h = boot();
  const g = h.g;
  assert(typeof g.DECO_WEAR_LINES === 'object' && g.DECO_WEAR_LINES !== null, 'T1 DECO_WEAR_LINES is object');
  assert(typeof g.DECO_FAMILIAR_LINES === 'object' && g.DECO_FAMILIAR_LINES !== null, 'T1 DECO_FAMILIAR_LINES is object');
  var ids = [];
  for (var i = 0; i < g.DECOS.length; i++) ids.push(g.DECOS[i].id);
  for (var j = 0; j < ids.length; j++) {
    var w = g.DECO_WEAR_LINES[ids[j]];
    assert(typeof w === 'string' && w.length > 0 && w.length <= 16, 'T1 wear[' + ids[j] + '] string <=16, got ' + (w && w.length));
    var f = g.DECO_FAMILIAR_LINES[ids[j]];
    assert(typeof f === 'string' && f.length > 0 && f.length <= 16, 'T1 familiar[' + ids[j] + '] string <=16, got ' + (f && f.length));
  }
  assert(Object.keys(g.DECO_WEAR_LINES).length >= g.DECOS.length, 'T1 wear lines cover all DECOS (>= ' + g.DECOS.length + '), got ' + Object.keys(g.DECO_WEAR_LINES).length);
  assert(Object.keys(g.DECO_FAMILIAR_LINES).length >= g.DECOS.length, 'T1 familiar lines cover all DECOS');
}

// ---------- 2. state.decoUsed 默认 + 归一化 ----------
{
  const h = boot();
  const g = h.g;
  assert(g.state.decoUsed && typeof g.state.decoUsed === 'object' && !Array.isArray(g.state.decoUsed), 'T2 decoUsed default {}');
  // 脏数据：非对象兜 {}
  var h2 = boot({ store: { gugu_days_save_v1: { decoUsed: 'bad', owned: [{ cap: 'blue', day: '2026-01-01' }] } } });
  assert(h2.g.state.decoUsed && typeof h2.g.state.decoUsed === 'object' && Object.keys(h2.g.state.decoUsed).length === 0, 'T2 dirty non-object -> {}');
  // 非法 key 剔除 + 非正整数剔除
  var dirty = { lamp: 3, badId: 5, teapot: 0, cushion: -2, windchime: 7.7 };
  var h3 = boot({ store: { gugu_days_save_v1: { decoUsed: dirty, owned: [{ cap: 'blue', day: '2026-01-01' }] } } });
  var du = h3.g.state.decoUsed;
  assert(du.lamp === 3, 'T2 keep valid lamp=3');
  assert(du.windchime === 7, 'T2 floor float 7.7->7, got ' + du.windchime);
  assert(du.badId === undefined, 'T2 drop illegal key badId');
  assert(du.teapot === undefined, 'T2 drop zero teapot');
  assert(du.cushion === undefined, 'T2 drop negative cushion');
  // save roundtrip
  h3.g.state.decoUsed.lamp = 12;
  h3.g.save();
  var re = boot({ store: h3.store });
  assert(re.g.state.decoUsed.lamp === 12, 'T2 save roundtrip lamp=12');
}

// ---------- 3. tap 累计计数：前 4 次原池、第 5 次起 3 句池 ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  g.state.decoOwned = ['lamp', 'cushion'];
  g.state.deco = [{ id: 'lamp', x: 0.5, y: 0.5, r: 0 }, { id: 'cushion', x: 0.5, y: 0.74, r: 0 }];
  g.closeOtherPanels();
  h.stepFrame(1100);
  var lampHs = (g.hotspots || []).find(function (x) { return x.w === 50 && x.h === 50; });
  assert(lampHs, 'T3 lamp tap hotspot registered');
  if (lampHs) {
    var coinsBefore = g.state.coins, petBefore = g.state.petCount;
    // 前 4 次：toast ∈ 原 2 句池，decoUsed 累加
    for (var n = 1; n <= 4; n++) {
      g.ui.toast = ''; g.ui.toastTimer = 0;
      lampHs.fn();
      assert(g.state.decoUsed.lamp === n, 'T3 decoUsed.lamp=' + n + ' got ' + g.state.decoUsed.lamp);
      var h0 = g.hashStr('decotap|' + g.todayKey() + '|lamp|' + (g.state.petCount || 0)) % 2;
      assert(g.ui.toast === g.DECO_TAP_LINES.lamp[h0], 'T3 tap#' + n + ' toast from 2-pool (idx ' + h0 + '), got "' + g.ui.toast + '"');
    }
    // 收益恒等
    assert(g.state.coins === coinsBefore && g.state.petCount === petBefore, 'T3 coins/petCount unchanged through 4 taps');
    // 第 5 次：进入 3 句池
    g.ui.toast = ''; g.ui.toastTimer = 0;
    lampHs.fn();
    assert(g.state.decoUsed.lamp === 5, 'T3 decoUsed.lamp=5 got ' + g.state.decoUsed.lamp);
    var h5 = g.hashStr('decotap|' + g.todayKey() + '|lamp|' + (g.state.petCount || 0)) % 3;
    var fullPool = [g.DECO_TAP_LINES.lamp[0], g.DECO_TAP_LINES.lamp[1], g.DECO_FAMILIAR_LINES.lamp];
    assert(g.ui.toast === fullPool[h5], 'T3 tap#5 toast from 3-pool (idx ' + h5 + '), got "' + g.ui.toast + '" vs "' + fullPool[h5] + '"');
    assert(g.ui.toast === g.DECO_FAMILIAR_LINES.lamp || g.ui.toast === g.DECO_TAP_LINES.lamp[0] || g.ui.toast === g.DECO_TAP_LINES.lamp[1], 'T3 tap#5 toast within 3-pool');
    // 第 6 次仍在 3 句池
    g.ui.toast = ''; g.ui.toastTimer = 0;
    lampHs.fn();
    assert(g.state.decoUsed.lamp === 6, 'T3 decoUsed.lamp=6');
    var h6 = g.hashStr('decotap|' + g.todayKey() + '|lamp|' + (g.state.petCount || 0)) % 3;
    assert(g.ui.toast === fullPool[h6], 'T3 tap#6 still 3-pool');
  }
}

// ---------- 4. tap 不 save（轻痕靠下次 save 捎上） ----------
{
  const h = boot({ store: {} });
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  g.state.decoOwned = ['lamp'];
  g.state.deco = [{ id: 'lamp', x: 0.5, y: 0.5, r: 0 }];
  g.closeOtherPanels();
  h.stepFrame(1100);
  var lampHs = (g.hotspots || []).find(function (x) { return x.w === 50 && x.h === 50; });
  var storedBefore = h.store['gugu_days_save_v1'];
  if (lampHs) lampHs.fn();
  var storedAfter = h.store['gugu_days_save_v1'];
  // tap 自增 decoUsed 但不 save，存档里 decoUsed 应未变（store 里仍是旧快照或 undefined）
  assert(!storedAfter || !storedAfter.decoUsed || (storedAfter.decoUsed.lamp || 0) < 1, 'T4 tap does not save (store unchanged), got ' + JSON.stringify(storedAfter && storedAfter.decoUsed));
  // 显式 save 后捎上
  g.save();
  var stored2 = h.store['gugu_days_save_v1'];
  assert(stored2 && stored2.decoUsed && stored2.decoUsed.lamp === 1, 'T4 explicit save carries decoUsed.lamp=1');
}

// ---------- 5. 杂货铺「用着的痕迹」行：已拥有才显 ----------
{
  const h = boot();
  const g = h.g;
  g.state.decoOwned = ['lamp', 'cushion', 'blossom'];
  g.state.deco = [{ id: 'lamp', x: 0.5, y: 0.5, r: 0 }];
  g.openShopPanel();
  h.stepFrame(50);
  // 源码锚点：已拥有分支下有「用着的痕迹」文案行
  assert(srcText.indexOf("var wearLine = DECO_WEAR_LINES[d.id];") > 0, 'T5 wear line source anchor');
  assert(srcText.indexOf("'用着的痕迹 · '") > 0 || srcText.indexOf('用着的痕迹 · ') > 0, 'T5 wear line label in source');
  // 未拥有件不应显示 wear 行：源码 if (owned) 守卫
  var idx = srcText.indexOf('var wearLine = DECO_WEAR_LINES[d.id];');
  var guardBefore = srcText.lastIndexOf('if (owned)', idx);
  assert(guardBefore > 0 && guardBefore < idx, 'T5 wear line guarded by if (owned)');
  // 滚动渲染不报错（多帧）
  for (var f = 0; f < 20; f++) h.stepFrame(16);
  assert(h.errs() === 0, 'T5 shop scroll renders no errors, errs=' + h.errs());
}

// ---------- 6. round30 回归契约：50×50 热点几何 + 收益恒等 + DECO_ENV 不变 ----------
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red']);
  g.state.active = 'red';
  g.state.decoOwned = ['lamp', 'cushion'];
  g.state.deco = [{ id: 'lamp', x: 0.5, y: 0.5, r: 0 }, { id: 'cushion', x: 0.5, y: 0.74, r: 0 }];
  g.closeOtherPanels();
  h.stepFrame(1100);
  var lampHs = (g.hotspots || []).find(function (x) { return x.w === 50 && x.h === 50; });
  assert(lampHs && lampHs.w === 50 && lampHs.h === 50, 'T6 lamp hotspot 50x50 unchanged');
  if (lampHs) {
    var c0 = g.state.coins, p0 = g.state.petCount, v0 = (g.state.dailyStats && g.state.dailyStats[g.todayKey()] && g.state.dailyStats[g.todayKey()].visits) || 0;
    lampHs.fn();
    assert(g.state.coins === c0 && g.state.petCount === p0, 'T6 tap revenue-neutral');
    var v1 = (g.state.dailyStats && g.state.dailyStats[g.todayKey()] && g.state.dailyStats[g.todayKey()].visits) || 0;
    assert(v1 === v0, 'T6 visits stat unchanged');
  }
  // DECO_ENV 相关源码不变
  assert(srcText.indexOf('var DECO_ENV = null;') > 0 || srcText.indexOf('DECO_ENV = null') > 0, 'T6 DECO_ENV still present');
}

// ---------- 7. 源码契约：唯一新存档字段、无新 share kind、晒 39、snapshot 无新字段 ----------
{
  assert(srcText.indexOf('decoUsed: {}') > 0, 'T7 decoUsed default {} in state');
  // normalizeDeco 字段集不变（仍只含 id/x/y/r/gift/by，不加 used）
  var iND = srcText.indexOf('function normalizeDeco');
  var ndSeg = srcText.slice(iND, iND + 1400);
  assert(ndSeg.indexOf('used') < 0, 'T7 normalizeDeco does not touch used field');
  // todaySnapshot 无新字段
  var iSnap = srcText.indexOf('function todaySnapshot');
  var snapSeg = srcText.slice(iSnap, iSnap + 1800);
  assert(snapSeg.indexOf('decoUsed') < 0 && snapSeg.indexOf('wear') < 0, 'T7 snapshot no decoUsed/wear fields');
  // 晒一晒 groups 仍 40
  var iSheet = srcText.indexOf('function drawShareSheet');
  var iRec = srcText.indexOf('var recPicks = shareTodayPicks();', iSheet);
  var seg = srcText.slice(iSheet, iRec);
  var labelCount = (seg.match(/\{ label:/g) || []).length;
  assert(labelCount === 40, 'T7 share sheet still 40 opts, got ' + labelCount);
  // drawShopPanel 签名不变
  var iSP = srcText.indexOf('function drawShopPanel(');
  var sigSP = srcText.slice(iSP, srcText.indexOf(')', iSP) + 1);
  assert(sigSP === 'function drawShopPanel(t)', 'T7 drawShopPanel signature unchanged: ' + sigSP);
}

// ---------- 8. ES5 合规 ----------
{
  // 拆分后两条表在 src/data.js（game.js 绑定的 "var DECO_WEAR_LINES = _data..." 行会先命中 indexOf）
  var iWear = _dataJs.indexOf('var DECO_WEAR_LINES');
  var iFam = _dataJs.indexOf('var DECO_FAMILIAR_LINES');
  var seg = _dataJs.slice(iWear, iFam + 1200);
  assert(iWear > 0 && iFam > iWear, 'T8 new tables located');
  assert(!/\b(let|const)\s/.test(seg), 'T8 no let/const in new tables');
  assert(seg.indexOf('=>') < 0, 'T8 no arrow fns');
  assert(seg.indexOf('`') < 0, 'T8 no template literals');
  var iTap = srcText.indexOf('// 家具使用痕（round 50）：累计 tap 计数');
  var tapSeg = srcText.slice(iTap, iTap + 700);
  assert(!/\b(let|const)\s/.test(tapSeg) && tapSeg.indexOf('=>') < 0, 'T8 tap handler ES5');
}

if (bad === 0) console.log('ROUND50 TESTS OK');
else console.log('ROUND50 TESTS FAILED ' + bad);
process.exit(bad ? 1 : 0);
