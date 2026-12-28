// Round-12: 拎起小菇 / 长按抱抱 / 衣帽间换装 回归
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
function assert(cond, msg) {
  if (!cond) { bad++; console.log('FAIL:', msg); }
}

function boot(opts) {
  const store = opts && opts.store || {};
  let frameCb = null;
  let errs = 0;
  const th = { start: [], move: [], end: [] };
  const holdFns = [];
  let buzzes = [];
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: (fn) => { if (typeof fn === 'function') holdFns.push(fn); return 1; },
    clearTimeout: () => {},
    setInterval: () => 1,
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
  function stepFrame() { if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); } }
  function fire(arr, ev) { arr.forEach(function (f) { f(ev); }); }
  return { g, th, holdFns, errs: () => errs, stepFrame, fire, buzzes: () => buzzes };
}

// 1. 手势路由：tap / 长按抱抱 / 拖拽拎起
{
  const h = boot();
  const g = h.g;
  h.stepFrame();
  g.closeOtherPanels();
  h.stepFrame();
  const hot = (g.hotspots || []).find(x => x.isPet);
  assert(!!hot, 'pet hotspot registered with isPet');
  const cx = hot.x + hot.w / 2, cy = hot.y + hot.h / 2 + g.TOP;
  // tap
  const before = g.state.petCount;
  h.fire(h.th.start, { touches: [{ clientX: cx, clientY: cy }] });
  h.fire(h.th.end, { changedTouches: [{ clientX: cx, clientY: cy }] });
  assert(g.state.petCount === before + 1, 'T1 short tap = pet (+1 petCount), got ' + (g.state.petCount - before));
  h.stepFrame();
  // long press → hug
  const b2 = g.state.petCount;
  h.holdFns.length = 0;
  h.fire(h.th.start, { touches: [{ clientX: cx, clientY: cy }] });
  h.holdFns.forEach(function (f) { f(); });
  assert(g.ui.holding === true, 'T2 hold timer sets ui.holding');
  h.fire(h.th.end, { changedTouches: [{ clientX: cx, clientY: cy }] });
  assert(g.state.petCount === b2 + 1, 'T2 long press = hug (+1 petCount)');
  assert(g.ui.hugGlow > 0, 'T2 hug sets hugGlow');
  assert(g.ui.holding === false, 'T2 holding cleared after hug');
  h.stepFrame();
  // drag → lift → drop
  const b3 = g.state.petCount;
  h.fire(h.th.start, { touches: [{ clientX: cx, clientY: cy }] });
  h.fire(h.th.move, { touches: [{ clientX: cx + 30, clientY: cy + 20 }] });
  assert(g.ui.lifted === true, 'T3 drag from pet hot = lifted');
  h.stepFrame();
  const petHotWhileLifted = (g.hotspots || []).some(x => x.isPet);
  assert(!petHotWhileLifted, 'T3 no pet hotspot while lifted');
  h.fire(h.th.move, { touches: [{ clientX: cx + 42, clientY: cy + 6 }] });
  assert(g.ui.lifted === true, 'T3 still lifted on move');
  h.fire(h.th.end, { changedTouches: [{ clientX: cx + 42, clientY: cy + 6 }] });
  assert(g.ui.lifted === false, 'T3 touch end drops mushroom');
  assert(!!g.ui.liftDrop, 'T3 drop starts liftDrop rebound anim');
  assert(g.state.petCount === b3, 'T3 drag does not trigger pet');
  // 抱抱余韵在拖拽后应已取消（移动时清掉 holding / 不触发 doHug）
}
// 2. outfit 默认归一化 + 持久化
{
  const store = {};
  const h = boot({ store });
  const g = h.g;
  assert(g.state.outfit && g.state.outfit.prop === '' && g.state.outfit.scarf === '' &&
    g.state.outfit.bow === '' && Array.isArray(g.state.outfit.extras), 'outfit normalized');
  // 以上一轮的 store 再 boot：装备 prop 后重启仍在
  g.toggleOutfit(g.WARDROBE.find(w => w.slot === 'prop'));
  const h2 = boot({ store });
  assert(h2.g.state.outfit.prop === 'prop-sprout', 'outfit persists across save/load');
}
// 3. 衣帽间面板
{
  const h = boot();
  const g = h.g;
  h.stepFrame();
  g.openWardrobePanel();
  assert(g.ui.panel === 'wardrobe', 'openWardrobePanel sets panel');
  h.stepFrame();
  assert(h.errs() === 0, 'drawWardrobePanel renders without error');
  // 配装 toggle
  const prop = g.WARDROBE.find(w => w.slot === 'prop');
  const prop2 = g.WARDROBE.filter(w => w.slot === 'prop')[1];
  const scarf = g.WARDROBE.filter(w => w.slot === 'scarf')[0];
  const bow = g.WARDROBE.filter(w => w.slot === 'bow')[0];
  const extra = g.WARDROBE.find(w => w.slot === 'extra');
  g.toggleOutfit(prop);
  assert(g.state.outfit.prop === prop.id, 'equip prop');
  g.toggleOutfit(prop);
  assert(g.state.outfit.prop === '', 'unequip prop by tapping again');
  g.toggleOutfit(prop);
  g.toggleOutfit(prop2);
  assert(g.state.outfit.prop === prop2.id, 'prop equip switches (mutex)');
  g.toggleOutfit(scarf);
  assert(g.state.outfit.scarf === scarf.id, 'equip scarf');
  g.toggleOutfit(bow);
  assert(g.state.outfit.bow === bow.id, 'equip bow');
  g.toggleOutfit(extra);
  assert(g.state.outfit.extras.indexOf(extra.id) >= 0, 'equip extra');
  g.toggleOutfit(extra);
  assert(g.state.outfit.extras.indexOf(extra.id) < 0, 'unequip extra');
  // 面板里 tap 穿上：找到对应 hotspot
  h.stepFrame();
  const hotW = (g.hotspots || []).find(x => x.fn && x.w === 287 && x.h === 66);
  assert(!!hotW, 'wardrobe item hotspot registered');
  if (hotW) hotW.fn();
  assert(g.state.outfit.prop === '' || g.state.outfit.scarf || g.state.outfit.bow || g.state.outfit.extras.length, 'wardrobe tap equips something');
}
// 4. 首页 outfit.prop 生效（渲染不报错 + 热点正常）
{
  const h = boot();
  const g = h.g;
  g.state.outfit.prop = 'prop-sprout';
  g.closeOtherPanels();
  h.stepFrame();
  assert(h.errs() === 0, 'home renders with outfit prop');
  // 源码断言：drawHomeMushroom 用 outfit.prop 覆盖
  assert(srcText.indexOf('outfitPropOf(state.outfit.prop)') >= 0, 'home uses outfit prop override');
}
// 5. 晒一晒 opts 数量 === 40
{
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'share sheet opts count 40, got ' + count);
  }
  assert(srcText.indexOf("label: '衣帽间'") >= 0, 'share sheet has 衣帽间 entry');
}
// 6. 拎起 / 抱抱时蘑菇 opts 生效（源码断言）
{
  assert(srcText.indexOf('lifted: ui.lifted') >= 0, 'drawHomeMushroom passes lifted to drawMushroom');
  assert(srcText.indexOf('hug: ui.holding || ui.hugGlow > 0') >= 0, 'drawHomeMushroom passes hug to drawMushroom');
  assert(srcText.indexOf('var LIFT_LINES') >= 0, 'LIFT_LINES pool exists');
  assert(srcText.indexOf('var HUG_LINES') >= 0, 'HUG_LINES pool exists');
  assert(srcText.indexOf("else if (ui.panel === 'wardrobe') drawWardrobePanel(t);") >= 0, 'drawPanels dispatches wardrobe');
}
// 7. 拎起跟手 / 华盖避免破坏滚动 hotspots（便签墙等）：普通页面拖动 handler 不受影响
{
  const h = boot();
  const g = h.g;
  h.stepFrame();
  g.closeOtherPanels();
  h.stepFrame();
  const drag = (g.hotspots || []).find(x => x.fn && x.fn.length >= 5);
  if (drag) {
    // 在非小菇起点拖动：不应进入拎起
    const sx = 30, sy = g.TOP + 10;
    h.fire(h.th.start, { touches: [{ clientX: sx, clientY: sy }] });
    h.fire(h.th.move, { touches: [{ clientX: sx, clientY: sy + 40 }] });
    assert(g.ui.lifted === false, 'drag not on pet does not lift');
    h.fire(h.th.end, { changedTouches: [{ clientX: sx, clientY: sy + 40 }] });
  }
  h.stepFrame();
  assert(h.errs() === 0, 'frame after non-pet drag has no error');
}

console.log(bad ? 'ROUND12 TESTS FAILED ' + bad : 'ROUND12 TESTS OK');
process.exit(bad ? 2 : 0);
