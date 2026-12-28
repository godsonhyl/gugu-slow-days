// Round-26 screens: 便签墙（含回信）多尺寸渲染一帧无 error + 回信文本落进 drawNotes
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');

function run(w, h, safeTop, safeBottom, replySeed) {
  function makeCtx(texts) {
    const noop = function () {};
    const ctx = { font: '', measureText: function (s) { return { width: String(s).length * 10 }; }, createLinearGradient: function () { return { addColorStop: noop }; }, createRadialGradient: function () { return { addColorStop: noop }; }, createPattern: function () { return {}; } };
    ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','strokeText','drawImage','setLineDash','strokeRect'].forEach(function (n) { ctx[n] = noop; });
    ctx.fillText = function (s) { texts.push(String(s)); };
    return new Proxy(ctx, { set: function (t, k, v) { t[k] = v; return true; }, get: function (t, k) { return k in t ? t[k] : noop; } });
  }
  const store = {}; let frameCb = null; let errs = 0; const texts = [];
  const g = {
    requestAnimationFrame: function (cb) { frameCb = cb; return 1; }, setTimeout: function () { return 1; }, clearTimeout: function () {}, setInterval: function () { return 1; },
    console: { error: function () { errs++; }, log: function () {} },
    wx: {
      getSystemInfoSync: function () { return { pixelRatio: 2, windowWidth: w, windowHeight: h, safeArea: { top: safeTop, bottom: safeBottom, left: 0, right: w } }; },
      getStorageSync: function (k) { return store[k]; }, setStorageSync: function (k, v) { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: function () { return { width: 0, height: 0, getContext: function () { return makeCtx(texts); }, toTempFilePathSync: function () { return 'tmp://m.png'; } }; },
      showModal: function () {}, showToast: function () {}, showShareMenu: function () {}, createRewardedVideoAd: function () { return null; },
      getLaunchOptionsSync: function () { return { query: {} }; }, onShow: function () {}, getOpenDataContext: function () { return null; },
      onTouchStart: function () {}, onTouchMove: function () {}, onTouchEnd: function () {},
      setUserCloudStorage: function (o) { if (o.success) o.success(); }, saveImageToPhotosAlbum: function (o) { if (o.success) o.success(); },
      showShareImageMenu: function (o) { if (o.success) o.success(); }, shareAppMessage: function () {}, vibrateShort: function () {}, createWebAudioContext: function () { return null; }
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(src, g, { filename: 'game.js' });
  return { g: g, errs: function () { return errs; }, texts: texts, step: function () { if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); } } };
}

let bad = 0;
function assert(cond, msg) { if (!cond) { bad++; console.log('FAIL:', msg); } }

const SIZES = [
  [375, 812, 44, 778], [320, 568, 20, 548], [414, 896, 44, 862],
  [360, 640, 32, 612], [375, 667, 20, 647], [428, 926, 44, 892]
];

for (const sz of SIZES) {
  const r = run(sz[0], sz[1], sz[2], sz[3]);
  const g = r.g;
  g.closeOtherPanels();
  g.state.active = 'blue';
  g.state.notes = [];
  g.state.adNoteUsed = 0;
  g.ui.tab = 'notes'; g.ui.panel = ''; g.ui.milestone = null;
  // 便签场景：两张不同分支（关键词 + 兜底带上下文）的便签，直接给 note 对象并塞 reply，避免 postNote 的副作用
  // 注：postNote 会触发 2s pendingReply；这里预填 reply 字段，省去逐帧推进到 pendingReply 的时序成本，
  // 测试目的是渲染便签墙含回信一帧无 error + 回信文本落进 drawNotes。
  const r1 = g.replyFor('给你留了一块小饼干');
  const r2 = g.replyFor('午后想到的想念');
  g.state.notes = [
    { id: 's1', day: g.todayKey(), time: '10:00', from: '我', to: g.capById(g.state.active).name, text: '给你留了一块小饼干', reply: r1 },
    { id: 's2', day: g.todayKey(), time: '11:00', from: '我', to: g.capById(g.state.active).name, text: '午后想到的想念', reply: r2 }
  ];
  let replied = 0;
  for (const n of g.state.notes) if (n.reply) replied++;
  assert(replied === 2, 'notes replied at ' + sz[0] + 'x' + sz[1] + ' (got ' + replied + '/2)');
  // 渲染便签墙（含回信）一帧
  g.ui.tab = 'notes';
  r.step();
  assert(r.errs() === 0, 'notes tab render no error at ' + sz[0] + 'x' + sz[1]);
  // 回信文本应被 drawNotes 调 fitText/fillText 写入（fitText 走 measureText 不写文本，但最终 text() 调 fillText）
  // 便签墙回信行格式：'From ' + n.to + '：' + n.reply，去 fitText 截短。检查回信前缀「From 」出现
  const joined = r.texts.join('|');
  assert(joined.indexOf('From') >= 0, 'reply visible on wall at ' + sz[0] + 'x' + sz[1] + ' (got ' + joined.slice(0, 80) + ')');
  // 输入面板开一帧
  g.ui.inputOpen = true;
  r.step();
  assert(r.errs() === 0, 'input panel render no error at ' + sz[0] + 'x' + sz[1]);
  g.ui.inputOpen = false;
  // home / album 各一帧（确认其他 tab 未被便签改动波及）
  g.ui.tab = 'home';
  r.step();
  assert(r.errs() === 0, 'home render no error at ' + sz[0] + 'x' + sz[1]);
  g.ui.tab = 'album'; g.ui.albumTab = 'caps';
  r.step();
  assert(r.errs() === 0, 'album render no error at ' + sz[0] + 'x' + sz[1]);
}

console.log(bad ? 'ROUND26 SCREENS FAILED ' + bad : 'ROUND26 SCREENS OK ' + SIZES.length + ' sizes');
process.exit(bad ? 2 : 0);
