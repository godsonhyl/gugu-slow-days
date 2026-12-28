// Round-51 screens: 节日大场面装饰（元旦/圣诞/跨年夜）+ 普通日对比 across 6 sizes
// 照 round45_screens 套路：errs=0 是主断言。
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
    ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(function (n) { ctx[n] = noop; });
    return new Proxy(ctx, { set: function (t, k, v) { t[k] = v; return true; }, get: function (t, k) { return k in t ? t[k] : noop; } });
  }
  const store = {}; let frameCb = null; let errs = 0;
  const g = {
    requestAnimationFrame: function (cb) { frameCb = cb; return 1; }, setTimeout: function () { return 1; }, clearTimeout: function () {}, setInterval: function () { return 1; },
    console: { error: function () { errs++; }, log: function () {} },
    Date: Date, Math: Math, JSON: JSON, Object: Object, Array: Array, String: String, Number: Number, Boolean: Boolean, RegExp: RegExp, parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN, encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent, unescape: unescape, escape: escape,
    wx: {
      getSystemInfoSync: function () { return { pixelRatio: 2, windowWidth: w, windowHeight: h, safeArea: { top: safeTop, bottom: safeBottom, left: 0, right: w } }; },
      getStorageSync: function (k) { return store[k]; }, setStorageSync: function (k, v) { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: function () { return { width: 0, height: 0, getContext: function () { return makeCtx(); }, toTempFilePathSync: function () { return 'tmp://m.png'; } }; },
      showModal: function () {}, showToast: function () {}, showShareMenu: function () {}, createRewardedVideoAd: function () { return null; },
      getLaunchOptionsSync: function () { return { query: {} }; }, onShow: function () {}, getOpenDataContext: function () { return null; },
      onTouchStart: function () {}, onTouchMove: function () {}, onTouchEnd: function () {},
      setUserCloudStorage: function (o) { if (o.success) o.success(); }, saveImageToPhotosAlbum: function (o) { if (o.success) o.success(); },
      showShareImageMenu: function (o) { if (o.success) o.success(); }, shareAppMessage: function () {}, vibrateShort: function () {}, createWebAudioContext: function () { return null; }
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(src, g, { filename: 'game.js' });
  var out = {};
  function measure(name, setup, frames) {
    g.ui.panel = ''; g.ui.incoming = null; g.ui.milestone = null;
    g.ui.lifted = false; g.ui.liftDrop = null; g.ui.hugGlow = 0; g.ui.petGlow = 0; g.ui.moodBubble = null;
    g.ui.lastBubbleBeat = 1e9;
    setup();
    var n = frames || 30;
    for (var i = 0; i < n; i++) {
      if (frameCb) { var cb = frameCb; frameCb = null; cb(Date.now() + i * 16); }
    }
    out[name] = { errs: errs };
  }
  var today = g.todayKey();
  g.state.coins = 300;
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.ui.slotOverride = 0;
  // 1. 圣诞 12-25：home + coffee/kitchen/night 三场景 + drawScene 直调
  g.termFor = function () { return g.termByMd('12-25'); };
  measure('homeChristmas', function () { g.ui.tab = 'home'; });
  measure('shopChristmas', function () { g.ui.tab = 'home'; g.openShopPanel(); });
  measure('drawSceneChristmasCoffee', function () { g.drawScene(16, 84, 343, 286, 'coffee', 1.7); });
  measure('drawSceneChristmasSmall', function () { g.drawScene(0, 0, 60, 60, 'coffee', 1.7); }); // 小场景不画节日装饰
  // 2. 元旦 01-01
  g.termFor = function () { return g.termByMd('01-01'); };
  measure('homeNewYear', function () { g.ui.tab = 'home'; });
  measure('drawSceneNewYearForest', function () { g.drawScene(16, 84, 343, 286, 'forest', 2.1); });
  // 3. 跨年夜 12-31（注意 TERMS 没有 12-31 条目，termByMd('12-31') 返 null；isHoliday(null) false → 不画装饰）。
  //    跨年夜装饰只在 todayKey 的 md === '12-31' 时通过 termFor() 命中——但 TERMS 无此 md，所以 HOLIDAY_DECOR['12-31']
  //    实际不会通过 termFor 触发（除非将来 TERMS 加 12-31 条目）。这里只验证 drawScene 不报错。
  g.termFor = function () { return g.termByMd('12-31'); }; // null
  measure('homeNewYearEveNull', function () { g.ui.tab = 'home'; });
  measure('drawSceneNewYearEveNull', function () { g.drawScene(16, 84, 343, 286, 'night', 3.3); });
  // 4. 普通日（12-21 冬至，纯节气，无节日装饰）
  g.termFor = function () { return g.termByMd('12-21'); };
  measure('homeSolstice', function () { g.ui.tab = 'home'; });
  measure('drawSceneSolsticeKitchen', function () { g.drawScene(16, 84, 343, 286, 'kitchen', 5.0); });
  // 5. 非节气日
  g.termFor = function () { return null; };
  measure('homePlain', function () { g.ui.tab = 'home'; });
  measure('drawScenePlainMeadow', function () { g.drawScene(16, 84, 343, 286, 'meadow', 7.2); });
  // 6. milestone 面板（节日 dailyRefresh 已推队列）
  g.termFor = function () { return g.termByMd('12-25'); };
  if (!g.state.tips) g.state.tips = {};
  delete g.state.tips['term:' + today];
  g.state.lastOpen = '';
  g.dailyRefresh();
  measure('milestoneChristmas', function () { g.ui.panel = 'milestone'; if (g.milestoneQueue.length) g.ui.milestone = g.milestoneQueue[0]; });
  return out;
}

var sizes = [
  [375, 812, 44, 778],
  [375, 667, 20, 667],
  [414, 896, 44, 896],
  [390, 844, 44, 844],
  [375, 780, 24, 756],
  [320, 568, 20, 568]
];
var totalErrs = 0;
for (var i = 0; i < sizes.length; i++) {
  var s = sizes[i];
  var res = run(s[0], s[1], s[2], s[3]);
  var sizeErrs = 0;
  for (var k in res) {
    if (res[k].errs > 0) {
      console.log('  ' + s[0] + 'x' + s[1] + ' ' + k + ': errs=' + res[k].errs);
      sizeErrs += res[k].errs;
    }
  }
  if (sizeErrs === 0) console.log('ok  ' + s[0] + 'x' + s[1] + ' (12 scenes errs=0)');
  totalErrs += sizeErrs;
}
if (totalErrs === 0) console.log('ROUND51 SCREENS OK 6 sizes');
else console.log('ROUND51 SCREENS FAIL errs=' + totalErrs);
process.exit(totalErrs ? 1 : 0);
