// Round-14 test suite: 轻量回顾卡片（本周高光 + 本月最暖回信）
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
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  ctx.fillText = (s) => texts.push(String(s));
  return new Proxy(ctx, { set(t,k,v){t[k]=v;return true;}, get(t,k){ return k in t ? t[k] : noop; } });
}
const store = {};
let frameCb = null;
const shareCalls = [];
const tempCalls = [];
global.requestAnimationFrame = (cb) => { frameCb = cb; return 1; };
global.setTimeout = (fn) => { if (typeof fn === 'function') { try { fn(); } catch (e) {} } return 1; };
global.setInterval = () => 1;
global.wx = {
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
  getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { tempCalls.push(o); return 'tmp://card.png'; } }),
  showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
  getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
  onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
  setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
  showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: (o) => { shareCalls.push(o); }
};
let errors = [];
const origErr = console.error;
console.error = (...a) => { errors.push(a.join(' ')); };
withRootRequire(ROOT, function () { vm.runInThisContext(src, { filename: 'game.js' }); });
function assert(cond, msg) { if (!cond) errors.push('ASSERT: ' + msg); }
function step(n) { for (let i = 0; i < (n || 1); i++) { if (!frameCb) break; const cb = frameCb; frameCb = null; cb(Date.now()); } }
const today = global.todayKey();
const G = global;

// ---------- 1. weekHighlight ----------
// 默认（全 0 dailyStats）兜底「N 件小事」且不抛错
G.state.owned = [{ cap: 'red', day: today }]; G.state.active = 'red';
G.state.dailyStats = {};
let hl = G.weekHighlight();
assert(hl && typeof hl.title === 'string' && typeof hl.line === 'string' && hl.cap && hl.kind, 'weekHighlight shape ' + JSON.stringify(hl));
assert(hl.kind === 'idle', 'weekHighlight empty → idle kind ' + hl.kind);
assert(/\d+ 件小事/.test(hl.title), 'weekHighlight empty title 含 N 件小事: ' + hl.title);
// 确定性
let hl2 = G.weekHighlight();
assert(JSON.stringify(hl) === JSON.stringify(hl2), 'weekHighlight deterministic');

// 构造某天 pets=8 → title 含「8」且 kind==='pets'
G.state.dailyStats = {};
G.state.dailyStats[today] = { pets: 8, notes: 0, photos: 0, draws: 0 };
hl = G.weekHighlight();
assert(hl.kind === 'pets', 'weekHighlight pets kind ' + hl.kind);
assert(hl.title.indexOf('8') >= 0, 'weekHighlight title 含 8: ' + hl.title);

// notes=3 在另一天更高
G.state.dailyStats[G.addDays(today, -1)] = { pets: 0, notes: 3, photos: 0, draws: 0 };
hl = G.weekHighlight();
assert(hl.val !== undefined || hl.kind === 'pets' || hl.kind === 'notes', 'weekHighlight picks a kind ' + hl.kind);
// 3 < 8 所以仍应 pets 胜出
assert(hl.kind === 'pets', 'weekHighlight 8 pets beats 3 notes ' + hl.kind);

// 同分 tie-break 不抛错：pets=5 两天
G.state.dailyStats = {};
G.state.dailyStats[today] = { pets: 5, notes: 0, photos: 0, draws: 0 };
G.state.dailyStats[G.addDays(today, -1)] = { pets: 5, notes: 0, photos: 0, draws: 0 };
hl = G.weekHighlight();
assert(hl.kind === 'pets' && hl.title.indexOf('5') >= 0, 'weekHighlight tie-break pets ' + hl.title);

// ---------- 2. monthWarmLetter ----------
// 本月无信返回 null
G.state.letters = [];
assert(G.monthWarmLetter() === null, 'monthWarmLetter empty null');
// 造一封本月带 reply 的信
G.state.letters = [{ id: 'l1', cap: 'red', msg: '今天风很软', d: today, read: false, reply: '我也觉得', kind: 'letter' }];
let ml = G.monthWarmLetter();
assert(ml && ml.msg === '今天风很软' && ml.reply === '我也觉得' && ml.cap === 'red', 'monthWarmLetter fields ' + JSON.stringify(ml));
// 确定性
let ml2 = G.monthWarmLetter();
assert(JSON.stringify(ml) === JSON.stringify(ml2), 'monthWarmLetter deterministic');
// 本月无 reply 的信不算
G.state.letters = [{ id: 'l2', cap: 'blue', msg: '没回的', d: today, read: false, reply: '', kind: 'letter' }];
assert(G.monthWarmLetter() === null, 'monthWarmLetter no-reply null');
// 本月有 reply 但日期不在当月不算
G.state.letters = [{ id: 'l3', cap: 'blue', msg: '上月的', d: G.addDays(today, -40), read: false, reply: '嗯', kind: 'letter' }];
assert(G.monthWarmLetter() === null, 'monthWarmLetter other-month null');

// ---------- 3. drawReportPanel 渲染 ----------
G.state.dailyStats = {};
G.state.dailyStats[today] = { pets: 4, notes: 2, photos: 1, draws: 0 };
G.state.letters = [{ id: 'l4', cap: 'red', msg: '慢慢来', d: today, read: false, reply: '不急的', kind: 'letter' }];
G.ui.tab = 'home'; G.ui.panel = '';
G.openReport();
assert(G.ui.panel === 'report', 'openReport sets panel report ' + G.ui.panel);
texts.length = 0; step(1);
assert(texts.indexOf('慢生活回顾') >= 0, 'drawReportPanel shows 慢生活回顾 title');
assert(texts.indexOf('本周高光') >= 0, 'drawReportPanel shows 本周高光 card');
assert(texts.indexOf('本月最暖回信') >= 0, 'drawReportPanel shows 本月最暖回信 card');
assert(errors.length === 0, 'drawReportPanel no errors: ' + errors.join('|'));

// 无数据态：兜底卡片也能画
G.state.dailyStats = {}; G.state.letters = [];
texts.length = 0; step(1);
assert(texts.indexOf('本周高光') >= 0, 'drawReportPanel empty still shows 本周高光');
assert(texts.indexOf('这个月还没收到回信～') >= 0, 'drawReportPanel empty letter placeholder: ' + texts.slice(-20).join('|'));
assert(errors.length === 0, 'drawReportPanel empty no errors: ' + errors.join('|'));

// ---------- 4. 晒一晒 groups 仍 40 ----------
const mOpt = src.match(/var groups = \[([\s\S]*?)\n  \];/);
if (mOpt) {
  const count = (mOpt[1].match(/label:/g) || []).length;
  assert(count === 40, 'share sheet 40 entries got ' + count);
}

if (errors.length) { console.log('ROUND14 TESTS FAILED ' + errors.length); errors.forEach(e => console.log('  ' + e)); process.exit(2); }
console.log('ROUND14 TESTS OK');
