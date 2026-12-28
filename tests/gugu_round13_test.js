// Round-13 test suite: 每款小菇的性格口吻（CAP_TONES / petLine / replyFor 口吻）
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { withRootRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const texts = [];
function makeCtx() {
  const noop = function () {};
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  ctx.fillText = (s) => texts.push(String(s));
  return new Proxy(ctx, { set(t,k,v){t[k]=v;return true;}, get(t,k){ return k in t ? t[k] : noop; } });
}
let frameCb = null;
const store = {};
let errs = 0;
global.requestAnimationFrame = (cb) => { frameCb = cb; return 1; };
global.setTimeout = (fn) => { if (typeof fn === 'function') { /* long-press timer in round12: record only */ } return 1; };
global.setInterval = () => 1;
global.wx = {
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
  getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://card.png' }),
  showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
  getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
  onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
  setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
  showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: () => {}
};
const origErr = console.error;
console.error = () => { errs++; };
withRootRequire(ROOT, function () { vm.runInThisContext(src, { filename: 'game.js' }); });
function assert(cond, msg) { if (!cond) { console.error('ASSERT FAIL: ' + msg); } }
function step() { if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); } }
const G = global;

// ---------- 1. CAP_TONES 数据表 ----------
assert(typeof G.CAP_TONES === 'object' && G.CAP_TONES, 'CAP_TONES exists');
const ids = ['red','blue','purple','yellow','green','pink','star'];
for (const id of ids) {
  const t = G.CAP_TONES[id];
  assert(!!t, 'CAP_TONES has ' + id);
  assert(typeof t.p === 'string' && t.p.length > 0, 'CAP_TONES.' + id + '.p is non-empty string');
  assert(Array.isArray(t.pet) && t.pet.length >= 3, 'CAP_TONES.' + id + '.pet array >=3 (' + (t && t.pet && t.pet.length) + ')');
  assert(Array.isArray(t.reply) && t.reply.length >= 1, 'CAP_TONES.' + id + '.reply array >=1');
  for (const line of t.pet || []) assert(typeof line === 'string' && line.length > 0, 'CAP_TONES.' + id + ' pet line non-empty');
  for (const r of t.reply || []) assert(typeof r === 'string' && r.length > 0, 'CAP_TONES.' + id + ' reply line non-empty');
}

// ---------- 2. capTone 兜底 ----------
const tRed = G.capTone('red');
const tUnknown = G.capTone('zzzz-unknown');
assert(tRed && tRed.pet && tRed.pet.length, 'capTone(red) returns object with pet');
assert(tUnknown && tUnknown.pet && tUnknown.pet.length, 'capTone(unknown) falls back to blue');
assert(tUnknown === G.CAP_TONES.blue, 'capTone(unknown) === CAP_TONES.blue');
// cap 对象也支持
const capObj = { id: 'green' };
assert(G.capTone(capObj) === G.CAP_TONES.green, 'capTone(capObj) by .id');

// ---------- 3. petLine 确定性 + 差异性 ----------
G.state.petCount = 0;
const a1 = G.petLine(G.capById('red'));
const a2 = G.petLine(G.capById('red'));
assert(a1 === a2, 'petLine(red) deterministic same call');
const star1 = G.petLine(G.capById('star'));
assert(star1 !== a1, 'petLine red vs star differ');
// 不同 petCount 可能不同（不强求，但至少不抛错）
G.state.petCount = 3;
const a3 = G.petLine(G.capById('red'));
assert(typeof a3 === 'string' && a3.length > 0, 'petLine(red,petCount=3) non-empty');

// ---------- 4. 摸菇一次 + replyFor 不抛错 ----------
step();
G.closeOtherPanels();
step();
const hot = (G.hotspots || []).find(x => x.isPet);
assert(!!hot, 'pet hotspot present');
if (hot) {
  const before = G.state.petCount;
  hot.fn();
  assert(G.state.petCount === before + 1, 'pet fn increments petCount');
}
const rep = G.replyFor('你好呀');
assert(typeof rep === 'string' && rep.length > 0, 'replyFor returns non-empty string');
const repEat = G.replyFor('今天吃什么好呢');
assert(typeof repEat === 'string' && repEat.length > 0, 'replyFor(吃) non-empty');
// active=red 时回信应含 red 的某个 reply 前缀（或全句前缀在固定句上）
G.state.active = 'red';
const repHi = G.replyFor('想你了');
const redPref = G.CAP_TONES.red.reply;
assert(redPref.some(p => repHi.indexOf(p) === 0), 'replyFor(red active) starts with a red reply prefix, got: ' + repHi);

// ---------- 5. 7 款 active 各跑首页一帧 + 摸菇，无 error ----------
for (const id of ids) {
  G.state.active = id;
  G.closeOtherPanels();
  G.ui.tab = 'home';
  step();
  const h2 = (G.hotspots || []).find(x => x.isPet);
  if (h2) h2.fn();
  assert(errs === 0, 'no console.error for active=' + id);
}

// ---------- 6. 晒一晒 opts 仍是 39 ----------
const mOpt = src.match(/var groups = \[([\s\S]*?)\n  \];/);
if (mOpt) {
  const count = (mOpt[1].match(/label:/g) || []).length;
  assert(count === 40, 'share sheet opts count 40, got ' + count);
}

if (errs) { console.log('ROUND13 TESTS FAILED ' + errs); process.exit(2); }
console.log('ROUND13 TESTS OK');
process.exit(0);
