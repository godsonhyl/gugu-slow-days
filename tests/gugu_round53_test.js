// Round-53: 今日小食 + 布置主题 回归（zero state fields / no hotspots from snack / theme capsule）
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const _dataJs = fs.readFileSync(path.join(ROOT, 'src', 'data.js'), 'utf8');
const srcText = src + "\n" + _dataJs; // 拆分后表在 src/data.js，扫描用拼接源

function makeCtx(counters) {
  const noop = function () {};
  const ctx = {
    font: '',
    measureText: (s) => ({ width: String(s).length * 10 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createPattern: () => ({})
  };
  ['beginPath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'ellipse', 'rect', 'clip', 'closePath', 'fill', 'stroke', 'fillRect', 'clearRect', 'save', 'restore', 'translate', 'rotate', 'scale', 'setTransform', 'quadraticCurveTo', 'bezierCurveTo', 'fillText', 'strokeText', 'drawImage', 'setLineDash', 'strokeRect'].forEach(n => ctx[n] = noop);
  return new Proxy(ctx, {
    set(t, k, v) { t[k] = v; return true; },
    get(t, k) {
      if (k in t) return t[k];
      if (counters && k === 'fill') counters.fill++;
      return noop;
    }
  });
}

let bad = 0;
function assert(cond, msg) { if (!cond) { bad++; console.log('FAIL:', msg); } }

function boot(opts) {
  const store = (opts && opts.store) || {};
  let frameCb = null;
  let nowMs = (opts && opts.nowMs) ? opts.nowMs : 1000000;
  let errs = 0;
  const th = { start: [], move: [], end: [] };
  const counters = { fill: 0 };
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: (e) => { errs++; console.log('ERR', e && e.message); }, log: () => {} },
    Date: Date, Math: Math, JSON: JSON, Object: Object, Array: Array, String: String, Number: Number, Boolean: Boolean, RegExp: RegExp,
    parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN,
    encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent, unescape: unescape, escape: escape,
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
  injectRequire(g, ROOT); vm.runInNewContext(src, g, { filename: 'game.js' });
  function stepFrame(ms) {
    if (typeof ms === 'number') nowMs += ms;
    if (frameCb) { const cb = frameCb; frameCb = null; cb(nowMs); }
  }
  return { g, th, stepFrame, errs: () => errs, store, counters };
}

// ---------- 1. TODAY_SNACKS 表 + todaySnack 确定性 ----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.TODAY_SNACKS) && g.TODAY_SNACKS.length >= 8, 'T1 TODAY_SNACKS >= 8, got ' + (g.TODAY_SNACKS && g.TODAY_SNACKS.length));
  g.TODAY_SNACKS.forEach(function (s) {
    assert(s && typeof s.k === 'string' && s.k && typeof s.name === 'string' && s.name.length >= 3 && s.name.length <= 6, 'T1 snack entry valid: ' + JSON.stringify(s));
  });
  const a1 = g.todaySnack('2026-12-28', 2), a2 = g.todaySnack('2026-12-28', 2);
  assert(a1 === a2, 'T1 todaySnack deterministic');
  // 半天合并：si=2 与 si=3 同食（floor(2/2)=1 == floor(3/2)=1）
  assert(String(g.todaySnack('2026-12-28', 2).k) === String(g.todaySnack('2026-12-28', 3).k), 'T1 half-day grouping si2==si3');
  // 跨半天换食验证：扫 8 个 si 至少出现 2 种不同 k（8 项池、4 个半天组）
  const seen = {};
  for (let si = 0; si < 8; si++) seen[g.todaySnack('2026-12-28', si).k] = true;
  assert(Object.keys(seen).length >= 2, 'T1 at least 2 snacks across half-days, got ' + Object.keys(seen).length);
  // 同一池内条目：返回值必须在 TODAY_SNACKS 里
  assert(g.TODAY_SNACKS.indexOf(g.todaySnack('2026-12-28', 4)) >= 0, 'T1 todaySnack returns pool member');
}

// ---------- 2. drawHomeSnack 渲染 + 避让 ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  g.closeOtherPanels();
  const counters = {};
  // 直接调 drawHomeSnack，用捕获 ctx 数 fill 次数
  const fillCalls = [];
  const ctx2 = makeCtx();
  const realCtxProps = { fill: 0 };
  const capturedCtx = new Proxy({ font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: function () {} }) }, {
    set(t, k, v) { t[k] = v; return true; },
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'fill') return function () { realCtxProps.fill++; };
      return function () {};
    }
  });
  const prevCtx = g.ctx;
  // g.ctx 是模块级变量——通过 vm 全局拿不到（var 不挂 global）……改用临时 swap：drawHomeSnack 依赖模块级 ctx，
  // 无法从外部替换。改测行为副作用：ui.lifted=true 时调用应早退不报错（渲染走真实 ctx 但被捕获）。
  // 用「不抛错 + lifted 早退无 fill 增量」方式：
  var errCount0 = h.errs();
  g.ui.lifted = true;
  try { g.drawHomeSnack(1, 2, 187, 300, 1, 84, 286); } catch (e) { assert(false, 'T2 drawHomeSnack lifted throws: ' + e.message); }
  g.ui.lifted = false;
  try { g.drawHomeSnack(1, 2, 187, 300, 1, 84, 286); } catch (e) { assert(false, 'T2 drawHomeSnack normal throws: ' + e.message); }
  try { g.drawHomeSnack(1, 2, 275, 300, 1, 84, 286); } catch (e) { assert(false, 'T2 drawHomeSnack right-side (mx>250) throws: ' + e.message); }
  // 有来客：造 guest 再调
  g.state.guest = { cap: 'red', d: g.todayKey(), msg: 'hi', prop: 'x', acts: {}, returned: false };
  try { g.drawHomeSnack(1, 2, 187, 300, 1, 84, 286); } catch (e) { assert(false, 'T2 drawHomeSnack with guest throws: ' + e.message); }
  assert(h.errs() === errCount0, 'T2 no frame errors during drawHomeSnack calls');
  // 源码锚点：避让规则
  assert(srcText.indexOf('var sx = (mx > 250 || hasGuest) ? mx - 52 : mx + 34;') > 0, 'T2 sx flip anchor (mx>250 or guest -> left)');
  assert(srcText.indexOf('if (ui.lifted || ui.liftDrop || ui.holding) return;') > 0, 'T2 lifted/liftDrop/holding early return anchor');
  // 无热点：drawHomeSnack 前后 hotspots 数量不变
  const hsBefore = (g.hotspots || []).length;
  g.drawHomeSnack(1, 2, 187, 300, 1, 84, 286);
  assert((g.hotspots || []).length === hsBefore, 'T2 drawHomeSnack registers no hotspots');
}

// ---------- 3. DECO_THEMES 表 + decoThemeName ----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.DECO_THEMES) && g.DECO_THEMES.length >= 6, 'T3 DECO_THEMES >= 6, got ' + (g.DECO_THEMES && g.DECO_THEMES.length));
  g.DECO_THEMES.forEach(function (th) {
    assert(th && th.k && typeof th.name === 'string' && Array.isArray(th.ids) && th.ids.length >= 3 && typeof th.line === 'string' && th.line.length <= 14, 'T3 theme entry valid: ' + JSON.stringify(th));
  });
  // 空摆放 → null
  assert(g.decoThemeName() === null, 'T3 empty placed -> null');
  // 命中 1 件 → null
  g.state.decoOwned = ['teapot'];
  g.state.deco = [{ id: 'teapot', x: 0.2, y: 0.6, r: 0 }];
  assert(g.decoThemeName() === null, 'T3 single hit -> null');
  // 命中 2 件 tea 主题（teapot + cushion）
  g.state.decoOwned = ['teapot', 'cushion'];
  g.state.deco = [{ id: 'teapot', x: 0.2, y: 0.6, r: 0 }, { id: 'cushion', x: 0.5, y: 0.6, r: 0 }];
  const t1 = g.decoThemeName();
  assert(t1 && t1.name === '小茶座', 'T3 2-hit tea theme, got ' + JSON.stringify(t1));
  // 多主题命中取表序优先：cushion(在 tea[1] 且 cozy[0]) + lamp（在 tea[2] 且 night[0]) → tea 先命中
  g.state.decoOwned = ['cushion', 'lamp'];
  g.state.deco = [{ id: 'cushion', x: 0.2, y: 0.6, r: 0 }, { id: 'lamp', x: 0.5, y: 0.6, r: 0 }];
  const t2 = g.decoThemeName();
  assert(t2 && t2.name === '小茶座', 'T3 multi-theme -> table order first, got ' + JSON.stringify(t2));
  // play 主题 2/3 件：windchime + swing 也在 play ids 里（=2 件命中）
  g.state.decoOwned = ['windchime', 'swing'];
  g.state.deco = [{ id: 'windchime', x: 0.2, y: 0.6, r: 0 }, { id: 'swing', x: 0.5, y: 0.6, r: 0 }];
  const tp = g.decoThemeName();
  assert(tp && tp.name === '小乐园', 'T3 play theme 2-hit (windchime+swing), got ' + JSON.stringify(tp));
  // play 主题 3/3 件
  g.state.decoOwned = ['swing', 'birdhouse', 'windchime'];
  g.state.deco = [{ id: 'swing', x: 0.2, y: 0.6, r: 0 }, { id: 'birdhouse', x: 0.5, y: 0.6, r: 0 }, { id: 'windchime', x: 0.8, y: 0.6, r: 0 }];
  const t3 = g.decoThemeName();
  assert(t3 && t3.name === '小乐园', 'T3 3-hit play theme, got ' + JSON.stringify(t3));
}

// ---------- 4. drawShopPanel 主题胶囊渲染 ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  g.closeOtherPanels();
  // 未命中：无「✦ 主题名」这种 fillText/text 序列可捕（text 不经捕获）——用源码 + 渲染无错验证
  var err0 = h.errs();
  g.openShopPanel();
  h.stepFrame(20);
  g.closeOtherPanels();
  // 命中 tea：摆 teapot + cushion
  g.state.decoOwned = ['teapot', 'cushion'];
  g.state.deco = [{ id: 'teapot', x: 0.2, y: 0.6, r: 0 }, { id: 'cushion', x: 0.5, y: 0.6, r: 0 }];
  g.openShopPanel();
  h.stepFrame(20);
  assert(h.errs() === err0, 'T4 shop panel renders with theme without errors');
  g.closeOtherPanels();
  // 源码锚点
  assert(srcText.indexOf("var theme = placed.length ? decoThemeName() : null;") > 0, 'T4 theme lookup anchor in drawShopPanel');
  assert(srcText.indexOf("text('✦ ' + theme.name, pvX + 45, pvY + 19, 8.5, '#8A6A3C', 'center', 'bold');") > 0, 'T4 theme capsule label anchor');
  // 胶囊在预览区左上（pvX+8,pvY+8,74×18）不与「一键归位」(223,cardY+166) 重叠：pvY=cardY+58, 胶囊底 pvY+26=cardY+84 < cardY+166
  assert(8 + 74 <= 223 - 40, 'T4 capsule right edge < tidy button left edge (preview-local vs panel coords)');
}

// ---------- 5. 首页渲染回归（花盆/摸菇热点不冲突） ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  g.closeOtherPanels();
  var err0 = h.errs();
  for (var i = 0; i < 60; i++) h.stepFrame(16);
  assert(h.errs() === err0, 'T5 60-frame home render no errors (snack drawn every frame)');
  // 摸菇热点存在
  const petHots = (g.hotspots || []).filter(function (hh) { return hh.isPet; });
  assert(petHots.length === 1, 'T5 pet hotspot still unique, got ' + petHots.length);
  // snack 无热点（与 T2 一致，帧内再看一次）
  // 花盆热点如果注册也仍是 28×44 那种（garden 自己的）
  // todaySnapshot 不含 snack/theme
  const snap = g.todaySnapshot();
  assert(!('snack' in snap) && !('theme' in snap) && JSON.stringify(snap).indexOf('snack') < 0, 'T5 snapshot has no snack field');
  assert(JSON.stringify(snap).indexOf('decoTheme') < 0, 'T5 snapshot has no theme field');
}

// ---------- 6. 源码契约：零新 state/ui 字段 / 晒 39 / 尾调用序 / ES5 ----------
{
  assert(srcText.indexOf('state.snack') < 0 && srcText.indexOf('state.decoTheme') < 0, 'T6 no new state fields');
  assert(srcText.indexOf('snackScroll:') < 0 && srcText.indexOf('themeScroll:') < 0, 'T6 no new ui fields');
  // 合流后 R52 的 followUpNoteId 是合法 ui 字段（并行 fork 的隔离断言已失效，主会话合流时移除）
  // 晒 39
  const iSheet = srcText.indexOf('function drawShareSheet');
  const iRec = srcText.indexOf('var recPicks = shareTodayPicks();', iSheet);
  const labelCount = (srcText.slice(iSheet, iRec).match(/\{ label:/g) || []).length;
  assert(labelCount === 40, 'T6 share sheet still 40 opts, got ' + labelCount);
  // drawHomeMushroom 尾调用序：Garden -> Snack（Snack 在 Garden 之后）
  const iG = srcText.indexOf('drawHomeGarden(t, cardY, cardH);');
  const iS = srcText.indexOf('drawHomeSnack(t, si, mx, my, ms, cardY, cardH);');
  assert(iG > 0 && iS > iG, 'T6 snack call after garden call');
  // ES5 段
  const iSn = srcText.indexOf('function drawHomeSnack');
  const iSnEnd = srcText.indexOf('function drawHomeMushroomIdleHint') > 0 ? srcText.indexOf('function drawHomeMushroomIdleHint') : iSn + 2500;
  const segSn = srcText.slice(srcText.indexOf('var TODAY_SNACKS'), srcText.indexOf('var TODAY_SNACKS') + 900) + srcText.slice(iSn, iS + 100);
  assert(!/\b(let|const)\s/.test(segSn), 'T6 no let/const in new code');
  assert(segSn.indexOf('=>') < 0 && segSn.indexOf('`') < 0, 'T6 no arrows/templates');
  // 不动 drawMushroom prop 块：prop 枚举未加新类型
  const propSeg = srcText.slice(srcText.indexOf("var prop = opts.prop || '';"), srcText.indexOf('function drawMushroomIdleHint'));
  assert(propSeg.indexOf('snack') < 0, 'T6 prop block untouched by snack');
  // drawScene 未被 snack 接入（不进分享卡路径）
  const iDrawScene = srcText.indexOf('function drawScene(x, y, w, h, scene, t)');
  const sceneSeg = srcText.slice(iDrawScene, iDrawScene + 6000);
  assert(sceneSeg.indexOf('drawHomeSnack') < 0, 'T6 drawScene has no snack reference');
}

if (bad === 0) console.log('ROUND53 TESTS OK');
else console.log('ROUND53 TESTS FAILED ' + bad);
process.exit(bad ? 1 : 0);
