const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { withRootRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
function makeCtx() {
  const noop = function () {};
  const ctx = {
    font: '', measureText: (s) => ({ width: String(s).length * 10 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createPattern: () => ({})
  };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  return new Proxy(ctx, { set(t,k,v){t[k]=v;return true;}, get(t,k){ return k in t ? t[k] : noop; } });
}
const store = {};
let frameCb = null;
const appShareCalls = [];
const shareImageMenuCalls = [];
const menuCalls = [];
const events = {};
global.requestAnimationFrame = (cb) => { frameCb = cb; return 1; };
global.setTimeout = () => 1;
global.setInterval = () => 1;
global.wx = {
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
  getStorageSync: (k) => store[k],
  setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { events.lastTemp = o; return 'tmp://moment.png'; } }),
  showModal: () => {}, showToast: () => {},
  showShareMenu: (o) => { menuCalls.push(o); },
  createRewardedVideoAd: () => null,
  getLaunchOptionsSync: () => ({ query: {} }),
  onShow: (fn) => { events.onShow = fn; },
  onShareAppMessage: (fn) => { events.appShare = fn; },
  onShareTimeline: (fn) => { events.timeline = fn; },
  getOpenDataContext: () => null,
  onTouchStart: (fn) => { events.touchStart = fn; }, onTouchMove: (fn) => { events.touchMove = fn; }, onTouchEnd: (fn) => { events.touchEnd = fn; },
  setUserCloudStorage: (o) => { if (o.success) o.success(); },
  saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
  showShareImageMenu: (o) => { shareImageMenuCalls.push(o); if (o.success) o.success(); },
  shareAppMessage: (o) => { appShareCalls.push(o); }
};
let errors = [];
const origErr = console.error;
console.error = (...a) => { errors.push(a.join(' ')); origErr(...a); };
withRootRequire(ROOT, function () { vm.runInThisContext(src, { filename: 'game.js' }); });
function assert(cond, msg) { if (!cond) errors.push('ASSERT: ' + msg); }

// 1. share menu subscribes both menus + registers timeline handler
assert(menuCalls.length === 1 && menuCalls[0].menus.indexOf('shareAppMessage') >= 0 && menuCalls[0].menus.indexOf('shareTimeline') >= 0, 'showShareMenu menus ' + JSON.stringify(menuCalls));
assert(typeof events.timeline === 'function' && typeof events.appShare === 'function', 'share handlers registered');
const tl = events.timeline();
assert(tl && tl.title && tl.query && tl.imageUrl, 'timeline payload');
assert(tl.query.indexOf('scene=moment') === 0, 'timeline query scene ' + tl.query);

// 2. timeline payload carries today's answer + term md when present
global.state.dailyAnswers[global.todayKey()] = '今天的风很软';
const tl2 = events.timeline();
assert(tl2.title.indexOf('今天的风很软') >= 0, 'timeline title has answer: ' + tl2.title);
assert(tl2.query.indexOf('a=') > 0, 'timeline query answer');
assert(!global.termFor() || tl2.query.indexOf('md=' + global.termFor().md) > 0, 'timeline query includes term md when today is a term: ' + tl2.query);

// 3. openMomentPanel deterministic line, poster mode moment, render without error
global.openMomentPanel();
assert(global.ui.panel === 'poster' && global.ui.poster.mode === 'moment', 'moment panel open');
const lineA = global.ui.poster.line;
const idxA = global.ui.poster.lineIdx;
global.closePoster();
global.openMomentPanel();
assert(global.ui.poster.line === lineA && global.ui.poster.lineIdx === idxA, 'moment line deterministic');
// render one frame
if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); }
assert(global.ui.posterRect && global.ui.posterRect.h === 392, 'moment poster rect ' + JSON.stringify(global.ui.posterRect));

// 4. savePoster marks moment shared once, +5 coins, bumps stat, updates gacha? (pity untouched)
global.state.coins = 100;
global.state.tips = {};
global.state.dailyStats = {};
global.savePoster();
assert(global.state.coins === 105, 'moment save +5 coins got ' + global.state.coins);
assert(global.todayMomentShared() === true, 'todayMomentShared true');
assert(global.state.dailyStats[global.todayKey()].moments === 1, 'moments stat bumped');
const c1 = global.state.coins;
global.savePoster();
assert(global.state.coins === c1, 'moment reward only once');
assert(global.state.dailyStats[global.todayKey()].moments === 2, 'moments stat counts each share');

// 5. shareMomentPoster uses showShareImageMenu and marks shared
global.state.tips = {}; global.state.dailyStats = {};
global.shareMomentPoster();
assert(shareImageMenuCalls.length === 1 && shareImageMenuCalls[0].path === 'tmp://moment.png', 'showShareImageMenu path');
assert(global.todayMomentShared() === true, 'shareMomentPoster marks shared');

// 6. launch query scene=moment -> incoming moment panel
global.closeOtherPanels();
global.handleLaunchQuery({ scene: 'moment', cap: 'red', d: '2026-12-25', e: '2', md: '12-25' });
assert(global.ui.panel === 'incoming' && global.ui.incoming.kind === 'moment' && global.ui.incoming.cap === 'red', 'incoming moment');
global.handleLaunchQuery({ scene: 'moment', cap: 'blue', d: '2026-12-25', a: '慢慢来%20就好' });
assert(global.ui.incoming.a === '慢慢来 就好', 'incoming moment answer ' + global.ui.incoming.a);
if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); }
global.handleLaunchQuery({ scene: 'moment', cap: 'green', d: '2026-12-25', e: '9' });
if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); }
global.closeOtherPanels();

// 7. shareTitle moment variants
const st1 = global.shareTitle('moment', { a: '慢慢来' });
const st2 = global.shareTitle('moment', { e: '2' });
assert(st1.indexOf('我的答案是') >= 0 && st2.indexOf('云朵像棉花糖') >= 0, 'moment titles ' + st1 + ' | ' + st2);

// 7b. moment title honors extra.cap from poster switcher; incoming clamps answer length
const stCap = global.shareTitle('moment', { cap: 'pink', e: '0' });
assert(stCap.indexOf('桃桃菇') >= 0, 'moment title honors cap: ' + stCap);
global.handleLaunchQuery({ scene: 'moment', cap: 'green', d: '2026-12-25', a: '很长'.repeat(30) });
assert(global.ui.incoming.a.length === 24, 'incoming moment answer clamped: ' + global.ui.incoming.a.length);
global.closeOtherPanels();

// 8. dailyRefresh prunes stale momentReward tips（日期自适应：stale=昨天及更早，今天保留）
const M_TODAY = global.todayKey();
const M_YESTER = (function () {
  const d0 = new Date();
  d0.setDate(d0.getDate() - 1);
  const m2 = String(d0.getMonth() + 1).padStart(2, '0'), d2 = String(d0.getDate()).padStart(2, '0');
  return d0.getFullYear() + '-' + m2 + '-' + d2;
})();
global.state.tips = {};
global.state.tips['momentReward:' + M_YESTER] = true;
global.state.tips['momentReward:' + M_TODAY] = true;
global.state.lastOpen = M_YESTER;
global.dailyRefresh();
assert(!global.state.tips['momentReward:' + M_YESTER] && global.state.tips['momentReward:' + M_TODAY], 'stale momentReward pruned ' + JSON.stringify(global.state.tips));

// 9. wrapper: app.js + page onShareTimeline bridges query/title/imageUrl
const appCode = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const pageCode = fs.readFileSync(path.join(ROOT, 'pages/index/index.js'), 'utf8');
let appCfg = null, pageCfg = null;
const shell = {
  App: (o) => { appCfg = o; },
  Page: (o) => { pageCfg = o; },
  getApp: () => appCfg,
  wx: {
    getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812 }),
    getStorageSync: () => null, setStorageSync: () => {}, createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx() }),
    showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
    getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
    setUserCloudStorage: () => {}, saveImageToPhotosAlbum: () => {}, showShareImageMenu: () => {}
  },
  require: (p) => {},
  globalThis: {}
};
vm.runInNewContext(appCode, shell, { filename: 'app.js' });
const adapter = appCfg.gugu.makeWX(shell.wx);
assert(typeof adapter.onShareTimeline === 'function', 'adapter.onShareTimeline');
adapter.onShareTimeline(() => ({ title: 'T', query: 'scene=moment&cap=red', imageUrl: 'tmp://x.png' }));
const t = appCfg.gugu.shareTimeline();
assert(t.title === 'T' && t.query === 'scene=moment&cap=red' && t.imageUrl === 'tmp://x.png', 'bridge.shareTimeline ' + JSON.stringify(t));
// page onShareTimeline present and delegates
shell.getApp = () => appCfg;
shell.wx.createSelectorQuery = () => ({ select: () => ({ fields: () => ({ exec: () => {} }) }) });
vm.runInNewContext(pageCode, shell, { filename: 'index.js' });
assert(pageCfg && typeof pageCfg.onShareTimeline === 'function', 'page onShareTimeline');
const pt = pageCfg.onShareTimeline();
assert(pt.title === 'T' && pt.query === 'scene=moment&cap=red', 'page timeline result ' + JSON.stringify(pt));

if (errors.length) {
  console.log('ERRORS:', errors.length);
  errors.slice(0, 20).forEach(e => console.log(' -', e));
  process.exit(2);
}
console.log('MOMENTS TESTS OK; shares', appShareCalls.length, 'imageMenu', shareImageMenuCalls.length);
