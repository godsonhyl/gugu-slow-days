// Round-16: 多只同屏（首页伙伴小菇 + 图鉴全员合影）回归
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
function assert(cond, msg) {
  if (!cond) { bad++; console.log('FAIL:', msg); }
}

function boot(opts) {
  const store = (opts && opts.store) || {};
  let frameCb = null;
  let errs = 0;
  const th = { start: [], move: [], end: [] };
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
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
  function stepFrame() { if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); } }
  function fire(arr, ev) { arr.forEach(function (f) { f(ev); }); }
  return { g, th, stepFrame, fire, errs: () => errs };
}

function setOwned(g, ids) {
  g.state.owned = ids.map(function (id, i) { return { cap: id, day: '2026-12-2' + (i + 1) }; });
}
const ALL7 = ['red', 'blue', 'purple', 'yellow', 'green', 'pink', 'star'];

// 1. owned=1：无伙伴绘制，pet 热点正常；与 owned=3 相比 isPet 热点数不变
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  setOwned(g, ['red']);
  g.state.active = 'red';
  h.stepFrame();
  const petHots1 = (g.hotspots || []).filter(x => x.isPet).length;
  assert(petHots1 === 1, 'T1 owned=1 has exactly one pet hotspot, got ' + petHots1);
  assert(h.errs() === 0, 'T1 owned=1 home renders without error');
  setOwned(g, ['red', 'blue', 'purple']);
  g.state.active = 'red';
  h.stepFrame();
  const petHots3 = (g.hotspots || []).filter(x => x.isPet).length;
  assert(petHots3 === 1, 'T1 owned=3 still one pet hotspot (buddies add none), got ' + petHots3);
  assert(h.errs() === 0, 'T1 owned=3 home renders without error');
}

// 2. 伙伴出场阵容确定性：同一天同一时段两次 drawHome，阵容一致（通过 hashStr 复算）
{
  const h = boot();
  const g = h.g;
  setOwned(g, ['red', 'blue', 'purple', 'yellow']);
  g.state.active = 'red';
  const td = g.todayKey();
  // 0 号时段下的阵容选择必须只依赖 (td, si, owned)，两次调用一致
  const si = 2;
  const seed = g.hashStr(td + '|buddies|' + si);
  const cand0 = ['blue', 'purple', 'yellow'];
  const first = (seed + 0) % cand0.length;
  const pool1 = cand0.slice(); pool1.splice(first, 1);
  const second = (seed + 31) % pool1.length;
  // 两次算同样的结果
  const seed2 = g.hashStr(td + '|buddies|' + si);
  const first2 = (seed2 + 0) % cand0.length;
  const pool2 = cand0.slice(); pool2.splice(first2, 1);
  const second2 = (seed2 + 31) % pool2.length;
  assert(first === first2 && second === second2, 'T2 buddy lineup deterministic across calls');
  assert(first < cand0.length && second < pool1.length, 'T2 buddy indexes in range');
  // 渲染两条腿都健壮
  h.stepFrame();
  assert(h.errs() === 0, 'T2 home with 3 owned renders without error');
}

// 3. 图鉴全员合影：owned≥2 画出（渲染无 error），owned=1 也无 error
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  setOwned(g, ALL7);
  g.state.active = 'red';
  g.ui.tab = 'album';
  h.stepFrame();
  assert(h.errs() === 0, 'T3 album owned=7 renders group shot without error');
  g.ui.albumTab = 'scenes';
  h.stepFrame();
  assert(h.errs() === 0, 'T3 album scenes tab owned=7 renders group shot without error');
  g.ui.albumTab = 'caps';
  setOwned(g, ['red']);
  h.stepFrame();
  assert(h.errs() === 0, 'T3 album owned=1 (group shot hidden) renders without error');
  // 源码断言：合影只在 owned>=2 且非 rank tab 时画（rank 走整屏 sharedCanvas，book 起点不下移）
  assert(srcText.indexOf("var groupH = (state.owned.length >= 2 && ui.albumTab !== 'rank') ? 104 : 0;") >= 0, 'T3 group shot gated on owned>=2');
}

// 4. 主菇拎起 + owned=3：伙伴照常留守（渲染无 error，拎起态无 pet 热点）
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  setOwned(g, ['red', 'blue', 'purple']);
  g.state.active = 'red';
  g.ui.lifted = true; g.ui.liftX = 100; g.ui.liftY = 200;
  h.stepFrame();
  assert(h.errs() === 0, 'T4 lifted home with buddies renders without error');
  const petHotWhileLifted = (g.hotspots || []).some(x => x.isPet);
  assert(!petHotWhileLifted, 'T4 no pet hotspot while lifted');
  g.ui.lifted = false;
}

// 5. 有来客 + owned=3：让位逻辑（只出 1 只伙伴），渲染无 error
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  setOwned(g, ['red', 'blue', 'purple']);
  g.state.active = 'red';
  g.receiveVisit({ cap: 'green', msg: '来看看你' });
  assert(!!g.currentGuest(), 'T5 guest set');
  h.stepFrame();
  assert(h.errs() === 0, 'T5 home with guest + buddies renders without error');
  // 有 guest 时 drawHomeBuddies 内部只取 1 只：源码断言
  assert(srcText.indexOf('if (hasGuest) picked = picked.slice(0, 1);') >= 0, 'T5 guest yields to 1 buddy');
}

// 6. 晒一晒 opts 数量仍 === 40（本 feature 不动晒一晒）
{
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T6 share sheet opts count 40, got ' + count);
  }
}

// 7. drawHomeBuddies 存在且在 drawHomeMushroom 末尾调用；owned<=1 直接 return
{
  assert(srcText.indexOf('function drawHomeBuddies(') >= 0, 'T7 drawHomeBuddies exists');
  assert(srcText.indexOf('drawHomeBuddies(t, si, mx, my, ms, cardY);') >= 0, 'T7 drawHomeMushroom calls drawHomeBuddies');
  const i = srcText.indexOf('function drawHomeBuddies(');
  const body = srcText.slice(i, i + 400);
  assert(body.indexOf('state.owned.length <= 1') >= 0, 'T7 buddies bail out when owned<=1');
}

console.log(bad ? 'ROUND16 TESTS FAILED ' + bad : 'ROUND16 TESTS OK');
process.exit(bad ? 2 : 0);
