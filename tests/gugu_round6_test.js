const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { withRootRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
function makeCtx() {
  const noop = function () {};
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  return new Proxy(ctx, { set(t,k,v){t[k]=v;return true;}, get(t,k){ return k in t ? t[k] : noop; } });
}
const store = {};
let frameCb = null;
const shareCalls = [];
global.requestAnimationFrame = (cb) => { frameCb = cb; return 1; };
global.setTimeout = () => 1;
global.setInterval = () => 1;
global.wx = {
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
  getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://card.png' }),
  showModal: (o) => { if (o && o.success && o.__reply) o.success({ confirm: true, content: o.__reply }); }, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
  getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {},
  getOpenDataContext: () => null, onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
  setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
  showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: (o) => { shareCalls.push(o); }
};
let errors = [];
const origErr = console.error;
console.error = (...a) => { errors.push(a.join(' ')); origErr(...a); };
withRootRequire(ROOT, function () { vm.runInThisContext(src, { filename: 'game.js' }); });
function assert(cond, msg) { if (!cond) errors.push('ASSERT: ' + msg); }
function step(n = 1) { for (let i = 0; i < n; i++) { if (!frameCb) break; const cb = frameCb; frameCb = null; cb(Date.now()); } }
function render() { step(1); }
const today = global.todayKey();

// ---------- 1. state init: uid/uname/mates ----------
assert(typeof global.state.uid === 'string', 'uid string');
const uid1 = global.state.uid || '';
global.myUid();
assert(global.state.uid && global.state.uid.length === 10, 'myUid generated ' + global.state.uid);
assert(global.myUid() === global.state.uid, 'myUid stable');
assert(global.myName() === '' || typeof global.myName() === 'string', 'myName default');
assert(global.mateCount() === 0, 'mateCount 0 at start');

// ---------- 2. shareQuery carries u & nm ----------
let q = global.shareQuery('daily', {});
assert(q.indexOf('u=' + global.state.uid) > 0, 'query has uid ' + q);
assert(q.indexOf('nm=') < 0, 'no nm before naming');
global.setName('慢慢菇');
assert(global.state.uname === '慢慢菇', 'uname set');
q = global.shareQuery('visit', { msg: 'hi' });
assert(q.indexOf('nm=' + encodeURIComponent('慢慢菇')) > 0, 'query has nm ' + q);

// ---------- 3. QR payload still bounded with uid/nm (96 bytes, version <= 5) ----------
const qrq = global.qrShareQuery('daily', {}, global.shareQuery('daily', {}));
assert(qrq.length <= 96, 'qr payload <= 96 got ' + qrq.length);
const enc = global.qrEncode(qrq);
assert(enc && enc.version <= 5, 'qr version ' + (enc && enc.version));
const parsed = global.parseShareCode(qrq);
assert(parsed && parsed.scene === 'daily' && parsed.u === global.state.uid, 'qr parse uid ' + JSON.stringify(parsed));

// ---------- 4. handleLaunchQuery records mate ----------
global.handleLaunchQuery({ scene: 'answer', cap: 'red', d: today, a: '风很软', u: 'mate001aaa', nm: '桃子' });
assert(global.state.mates['mate001aaa'] && global.state.mates['mate001aaa'].name === '桃子', 'mate recorded ' + JSON.stringify(global.state.mates));
assert(global.state.mates['mate001aaa'].acts === 1, 'mate acts 1');
global.closeOtherPanels();
global.handledQueryKey = '';
global.handleLaunchQuery({ scene: 'daily', cap: 'red', d: today, u: 'mate001aaa' });
assert(global.state.mates['mate001aaa'].acts === 2, 'mate acts 2 after second share');
assert(global.mateCount() === 1, 'mateCount 1');
global.closeOtherPanels();
global.handledQueryKey = '';
global.handleLaunchQuery({ scene: 'wish', cap: 'blue', d: today, id: 'sun', wid: 'wq1', u: 'mate002bbb', nm: '云朵' });
assert(global.mateCount() === 2, 'mateCount 2');
// no uid → no mate
global.closeOtherPanels();
const before = global.mateCount();
global.handledQueryKey = '';
global.handleLaunchQuery({ scene: 'daily', cap: 'red', d: today });
assert(global.mateCount() === before, 'no mate without uid');
global.closeOtherPanels();

// ---------- 5. sign: deterministic, panel opens, share works ----------
const s1 = global.signOf();
const s2 = global.signOf(today);
assert(s1 && s2 && s1.k === s2.k && s1.t && s1.n && s1.g, 'sign deterministic ' + JSON.stringify(s1));
assert(global.signOf('2020-01-01') !== null, 'sign other day');
global.openSignPanel();
assert(global.ui.panel === 'sign', 'sign panel');
render();
shareCalls.length = 0;
global.doShare('sign', { sg: s1.k, cap: 'red' });
assert(shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=sign') === 0 && shareCalls[0].query.indexOf('sg=' + s1.k) > 0, 'sign share ' + (shareCalls[0] && shareCalls[0].query));
assert(shareCalls[0].title.indexOf(s1.t) >= 0, 'sign title ' + shareCalls[0].title);
// friend's sign routes to incoming note hint
global.closeOtherPanels();
global.handledQueryKey = '';
global.handleLaunchQuery({ scene: 'sign', sg: s1.k, cap: 'red', d: today, u: 'mate001aaa' });
assert(global.ui.panel === 'incoming' && global.ui.incoming.kind === 'note' && String(global.ui.incoming.title).indexOf(s1.t) >= 0, 'sign incoming hint');
global.closeOtherPanels();

// ---------- 6. year report: data + poster + share + save ----------
global.state.dailyStats = {};
global.state.dailyStats[today] = { pets: 3, notes: 1, photos: 1, draws: 1 };
const yr = global.yearReport();
assert(yr.y === new Date().getFullYear() && yr.total === 6 && yr.daysActive === 1, 'year report ' + JSON.stringify(yr));
assert(yr.minDay === today && yr.minSteps === 6, 'min day ' + yr.minDay);
global.openYearPoster();
assert(global.ui.panel === 'poster' && global.ui.poster.mode === 'year', 'year poster opens');
render();
assert(global.ui.posterRect && global.ui.posterRect.h === 500, 'year poster rect 500');
shareCalls.length = 0;
global.sharePoster();
assert(shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=year') === 0 && shareCalls[0].imageUrl === 'tmp://card.png', 'year share ' + JSON.stringify(shareCalls[0]));
global.savePoster();
assert(global.ui.panel === 'poster', 'savePoster year no crash');
// year share card spec
const spec = global.shareCardSpec('year', {});
assert(spec && spec.tag === '年度报告' && String(spec.title).indexOf(String(new Date().getFullYear())) === 0, 'year card spec ' + JSON.stringify(spec && spec.title));
// friend's year share → incoming hint
global.closeOtherPanels();
global.handledQueryKey = '';
global.handleLaunchQuery({ scene: 'year', cap: 'red', d: today, y: String(new Date().getFullYear()), u: 'mate001aaa' });
assert(global.ui.panel === 'incoming' && String(global.ui.incoming.title).indexOf('年慢日子报告') >= 0, 'year incoming hint');
global.closeOtherPanels();

// ---------- 7. mates panel + askName flow ----------
global.openMatesPanel();
assert(global.ui.panel === 'mates', 'mates panel open');
render();
// header friend shortcut opens panel on home
global.closeOtherPanels();
global.ui.tab = 'home';
render();
const hs = (global.hotspots || []).filter(h => h.fn && h.x === global.W - 112 && h.y === 46);
assert(hs.length === 1, 'header mates hotspot');
hs[0].fn();
assert(global.ui.panel === 'mates', 'header hotspot opens mates');
global.closeOtherPanels();

// ---------- 8. snapshot carries new fields ----------
global.state.uname = '阿菇';
const snap = global.todaySnapshot();
assert(snap.dt === global.daysTogether() && typeof snap.wk === 'number' && snap.nm === '阿菇' && !!snap.sg, 'snapshot new fields ' + JSON.stringify(snap));
assert(global.signById(snap.sg), 'snapshot sg is a known sign');

// ---------- 9. weekStats7 counts only this week ----------
const wk = global.weekKey();
global.state.dailyStats = {};
global.state.dailyStats[wk] = { pets: 2, notes: 1, photos: 0, draws: 0 };
global.state.dailyStats['2020-01-01'] = { pets: 50, notes: 50, photos: 50, draws: 50 };
assert(global.weekStats7() === 3, 'weekStats7 ' + global.weekStats7());

// ---------- 10. share sheet entries exist ----------
global.ui.panel = ''; global.ui.shareScroll = 0;
global.openShareSheet();
render();
const labels = (global.hotspots || []).length;
assert(labels > 0, 'share sheet hotspots');
global.closeOtherPanels();
// 33 entries in opts (28 + 5 new-round)
const g = global;
const srcText = src;
const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
if (mOpt) {
  const count = (mOpt[1].match(/label:/g) || []).length;
  assert(count === 40, 'share sheet opts count ' + count);
}

if (errors.length) {
  console.log('ERRORS:', errors.length);
  errors.slice(0, 30).forEach(e => console.log(' -', e));
  process.exit(2);
}
console.log('ROUND6 TESTS OK; shares', shareCalls.length);
