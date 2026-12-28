// Round-53 screens: 今日小食（走位目标右侧/左侧翻转、来客避让、饮品汤类形变）+ 杂货铺主题胶囊（命中/未命中）across 6 sizes
// 照 round45_screens 套路：errs=0 是主断言，不用 maxY 阈值。
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');

function run(w, h, safeTop, safeBottom) {
  function makeCtx() {
    const noop = function () {};
    const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
    ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
    return new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
  }
  const store = {}; let frameCb = null; let errs = 0;
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; }, setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: w, windowHeight: h, safeArea: { top: safeTop, bottom: safeBottom, left: 0, right: w } }),
      getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://m.png' }),
      showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
      setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: () => {}, vibrateShort: () => {}, createWebAudioContext: () => null
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(src, g, { filename: 'game.js' });
  const out = {};
  function measure(name, setup, frames) {
    g.ui.panel = ''; g.ui.incoming = null; g.ui.milestone = null;
    g.ui.lifted = false; g.ui.liftDrop = null; g.ui.hugGlow = 0; g.ui.petGlow = 0; g.ui.moodBubble = null;
    g.ui.lastBubbleBeat = 1e9; // 屏蔽 round24 气泡时段耦合
    setup();
    var n = frames || 20;
    for (var i = 0; i < n; i++) {
      if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now() + i * 16); }
    }
    out[name] = { errs: errs };
  }
  const today = g.todayKey();
  g.state.coins = 300;
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.termFor = function () { return null; }; // 非节气日，避免 round41 小物分支干扰
  g.ui.slotOverride = 0;
  g.state.garden = []; // 空盆（R45 热点带窗位避让，别干扰）
  // 1. 首页 default：走位点使 mx<=250 时小食画在主菇右侧（不同 slot 的确定性 snack 类型都会渲染）
  measure('homeSnackRight', () => { g.ui.tab = 'home'; });
  // 2..7. 遍历 8 种小食槽位组合：si 0..7 各渲染 40 帧覆盖走位（走位点切换驱动 sx 翻转分支）
  for (var si = 0; si < 8; si++) {
    g.ui.slotOverride = si;
    measure('homeSnackSi' + si, () => { g.ui.tab = 'home'; }, 60);
  }
  g.ui.slotOverride = 0;
  // 3. 来客在场 → hasGuest 分支（sx 翻到左侧 mx-52）
  g.state.guest = { cap: 'yellow', d: today, msg: 'hi', prop: 'p', acts: {}, returned: false };
  measure('homeSnackGuest', () => { g.ui.tab = 'home'; }, 40);
  g.state.guest = null;
  // 4. 拎起期间不画小食（lifted 早退分支）
  g.ui.lifted = true; g.ui.liftX = 120; g.ui.liftY = 300;
  measure('homeSnackLifted', () => { g.ui.tab = 'home'; }, 10);
  g.ui.lifted = false;
  // 5. 杂货铺：未命中主题（只摆 1 件或 0 件）
  g.state.decoOwned = ['teapot'];
  g.state.deco = [];
  measure('shopNoTheme', () => { g.ui.tab = 'home'; g.openShopPanel(); }, 8);
  g.closeOtherPanels();
  // 6. 杂货铺：命中 tea 主题（teapot + cushion 成套）
  g.state.decoOwned = ['teapot', 'cushion'];
  g.state.deco = [{ id: 'teapot', x: 0.3, y: 0.6, r: 0 }, { id: 'cushion', x: 0.6, y: 0.55, r: 90 }];
  measure('shopThemeHit', () => { g.ui.tab = 'home'; g.openShopPanel(); }, 8);
  g.closeOtherPanels();
  // 7. 杂货铺 + 首页来回：成套摆放后的首页也不出错（deco 层与 snack 同帧渲染）
  measure('homeAfterShop', () => { g.ui.tab = 'home'; }, 20);
  // 8. 图鉴 tab 长渲染（snack 不应出现在 album，但 suite 只验无错）
  measure('albumLong', () => { g.ui.tab = 'album'; }, 40);
  return out;
}
const screens = [[320,568,20,568],[360,640,24,640],[375,667,20,667],[375,812,44,778],[390,844,47,810],[414,896,44,862]];
let bad = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  for (const k of Object.keys(r)) {
    if (r[k].errs !== 0) { bad++; console.log('BAD', w + 'x' + h, k, JSON.stringify(r[k])); }
  }
}
console.log(bad ? 'ROUND53 SCREENS FAILED ' + bad : 'ROUND53 SCREENS OK 6 sizes');
process.exit(bad ? 2 : 0);
