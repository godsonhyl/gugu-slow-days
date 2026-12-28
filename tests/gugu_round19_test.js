// round 19 工程打磨测试
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');

function freshEnv(store) {
  const noop = function () {};
  const ctxp = {
    font: '', measureText: (s) => ({ width: String(s).length * 10 }),
    createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({})
  };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctxp[n] = noop);
  const ctx = new Proxy(ctxp, { set(t,k,v){t[k]=v;return true;}, get(t,k){return k in t ? t[k] : noop;} });
  let frameCb = null; let errs = 0;
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 667, safeArea: { top: 20, bottom: 667, left: 0, right: 375 } }),
      getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => ctx, toTempFilePathSync: () => 'tmp://m.png' }),
      showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
      setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: () => {}
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(src, g, { filename: 'game.js' });
  return Object.assign(g, { getFrameCb: () => frameCb, resetFrame: () => { frameCb = null; }, errs: () => errs });
}

const asserts = [];
function assert(c, m) { if (!c) asserts.push(m); }

// ④ 存档损坏降级：storage 塞坏 JSON 对象 → boot 后 state 走默认值
{
  const store = { gugu_days_save_v1: '{bad json' }; // 注意：mock getStorageSync 原样返回，game.js 里 typeof !== 'object' 不合并 → 走默认
  const g = freshEnv(store);
  // dailyRefresh() 在 boot 时跑一次 grants +10 → 默认 40 + 10 = 50
  assert(g.state.coins === 50, 'fresh state coins default 40 + dailyRefresh +10 = 50, got ' + g.state.coins);
  assert(Array.isArray(g.state.owned) && g.state.owned.length === 0, 'fresh owned empty');
  assert(typeof g.state.active !== 'undefined', 'state.active exists');
}

// ② 粒子上限：连续大量 burst → particles.length ≤ 120
{
  const store = {}; const g = freshEnv(store);
  for (let i = 0; i < 30; i++) g.burst(100, 100, '#F0A6BE', 20);
  assert(g.particles.length <= 120, 'particles capped at 120, got ' + g.particles.length);
  assert(g.particles.length > 0, 'particles still produced');
}

// ③ 图片缓存上限：塞 15 个假键 → ≤12 且最旧被逐
{
  const store = {}; const g = freshEnv(store);
  // loadPhotoImage 对不存在的 path 会立刻 fail-标记；用直接插 cache 模拟满载
  for (let i = 0; i < 15; i++) {
    const key = 'photo_' + i + '.png';
    g.photoImageCache[key] = { complete: true };
    g.photoCacheOrder.push(key);
    if (g.photoCacheTrim) g.photoCacheTrim();
  }
  assert(Object.keys(g.photoImageCache).length <= 12, 'photo cache <=12, got ' + Object.keys(g.photoImageCache).length);
  assert(g.photoCacheOrder.length <= 12, 'photo order <=12, got ' + g.photoCacheOrder.length);
  assert(!g.photoImageCache['photo_0.png'], 'oldest photo_0 evicted');
  assert(!!g.photoImageCache['photo_14.png'], 'newest photo_14 kept');
}

// ① frame 抗断：monkeypatch 一个绘制函数抛错 → scheduleFrame 仍安排下一帧，toast 一次
{
  const store = {}; const g = freshEnv(store);
  // 先跑一帧正常渲染，注册 frameCb
  g.frame();
  const cb = g.getFrameCb();
  assert(typeof cb === 'function', 'frame scheduled first frame');
  // 把 drawTabbar 改成抛错
  const orig = g.drawTabbar;
  let errCount = 0;
  const realErr = console.error;
  g.drawTabbar = function () { throw new Error('boom'); };
  // 跑下一帧（直接调用 frame，模拟 raf 回调）
  g.resetFrame();
  g.frame();
  const cb2 = g.getFrameCb();
  assert(typeof cb2 === 'function', 'frame scheduled next frame even after error');
  // 再跑一帧确认 toast 只提示一次（frameErrTold）
  g.resetFrame();
  g.frame();
  // frameErrTold 应已置 true，不再重复 toast（无法直接读，但确认 schedule 仍存活）
  const cb3 = g.getFrameCb();
  assert(typeof cb3 === 'function', 'frame still scheduling after repeated errors');
  g.drawTabbar = orig;
}

// ⑤ ES5 audit：调外部脚本（在本测试里复用 acorn 校验）
{
  // 这里只断言 game.js 源不含明显现代语法关键字
  assert(!/\blet\s+[A-Za-z]/.test(src), 'no let decl in game.js');
  assert(!/\bconst\s+[A-Za-z]/.test(src), 'no const decl in game.js');
  assert(src.indexOf('=>') < 0, 'no arrow in game.js');
}

// ⑥ 晒一晒 groups 仍 40
{
  const m = src.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (m) {
    const count = (m[1].match(/label:/g) || []).length;
    assert(count === 40, 'share sheet 40 entries, got ' + count);
  } else assert(false, 'groups block not found');
}

if (asserts.length) {
  console.log('ROUND19 TESTS FAILED ' + asserts.length);
  asserts.forEach(m => console.log(' - ASSERT: ' + m));
  process.exit(2);
}
console.log('ROUND19 TESTS OK');
process.exit(0);
