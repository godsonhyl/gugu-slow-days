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
  createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://r4.png' }),
  showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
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

// 1. coopGoal deterministic + weekKey Monday
const g1 = global.coopGoal();
assert(g1 && g1.id && g1.need > 0, 'coop goal ' + JSON.stringify(g1));
assert(global.coopGoal().id === g1.id, 'coop goal deterministic');
const wk = global.weekKey();
assert(wk === global.weekKey(new Date()) && wk <= today, 'weekKey ' + wk);
const dMon = new Date(2026, 11, 21); // Monday 2026-12-21
assert(global.weekKey(dMon) === '2026-12-21', 'weekKey monday ' + global.weekKey(dMon));
const dSun = new Date(2026, 11, 27); // Sunday
assert(global.weekKey(dSun) === '2026-12-21', 'weekKey sunday ' + global.weekKey(dSun));

// 2. coop invite share + progress
global.state.coins = 10; global.state.coop = null; global.state.dailyStats = {}; global.state.claimedGifts = [];
global.openCoopPanel();
assert(global.ui.panel === 'coop', 'coop panel open');
render();
shareCalls.length = 0;
global.sendCoopInvite();
assert(shareCalls.length === 1, 'coop invite shared');
const cs = shareCalls[0];
assert(cs.query.indexOf('scene=coop') === 0 && cs.query.indexOf('goal=' + g1.id) > 0 && cs.query.indexOf('wk=' + wk) > 0 && cs.query.indexOf('xid=') > 0, 'coop query ' + cs.query);
assert(cs.title.indexOf(g1.title) >= 0, 'coop title ' + cs.title);
assert(global.currentCoop() && global.currentCoop().xid, 'currentCoop stored');

// 3. incoming coop -> join -> shares coopJoin; if enough -> +20 once
shareCalls.length = 0;
global.state.coins = 50;
global.handleLaunchQuery({ scene: 'coop', cap: 'red', goal: g1.id, mine: '0', wk: wk, xid: 'cx1' });
assert(global.ui.panel === 'coop' && global.ui.coopIncoming && !global.ui.coopIncoming.done && !global.ui.coopIncoming.expired, 'coop incoming');
render();
global.finishCoopIncoming(true);
assert(global.ui.coopIncoming.done && global.ui.coopIncoming.sent, 'coop join done');
assert(shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=coopJoin') === 0 && shareCalls[0].query.indexOf('xid=cx1') > 0, 'coopJoin shared ' + (shareCalls[0] && shareCalls[0].query));
// my progress is 0 today (fresh stats) so 0 + 0 < need -> no +20
assert(global.state.coins === 50, 'coop not achieved coins ' + global.state.coins);

// 4. receiveCoopJoin sets mate progress; achievement grants +20 once and marks claim
global.state.dailyStats = {};
global.state.coop = { wk: wk, goal: g1.id, xid: 'cx2', mate: 0, mateCap: '', rewarded: false };
global.state.coins = 50;
global.state.claimedGifts = [];
// fake enough progress: add daily stats so coopMyProgress >= need
global.state.dailyStats[today] = { pets: 999, notes: 999, photos: 999, draws: 999 };
const myProg = global.coopMyProgress(g1);
global.handleLaunchQuery({ scene: 'coopJoin', cap: 'blue', goal: g1.id, mine: '10', wk: wk, xid: 'cx2' });
assert(global.state.coop.mate === 10 && global.state.coop.rewarded === true, 'coop mate + rewarded ' + JSON.stringify(global.state.coop));
assert(global.state.coins === 70, 'coop reward +20 got ' + (global.state.coins - 50));
assert(global.ui.panel === 'coop' && global.ui.coopIncoming === null, 'coop panel after join');
render();
// replaying same join doesn't double reward
global.handledQueryKey = '';
global.handleLaunchQuery({ scene: 'coopJoin', cap: 'blue', goal: g1.id, mine: '10', wk: wk, xid: 'cx2' });
assert(global.state.coins === 70, 'coop reward once');
// 5. cooperative goal expired week
global.handledQueryKey = '';
global.handleLaunchQuery({ scene: 'coop', cap: 'red', goal: g1.id, mine: '5', wk: '2020-01-06', xid: 'old1' });
assert(global.ui.coopIncoming && global.ui.coopIncoming.expired === true, 'coop expired incoming');
render();
const cBefore = global.state.coins;
global.finishCoopIncoming(true);
assert(global.state.coins === cBefore, 'expired coop gives nothing');
global.closeOtherPanels();
global.handledQueryKey = '';
global.handleLaunchQuery({ scene: 'coopJoin', cap: 'blue', goal: g1.id, mine: '5', wk: '2020-01-06', xid: 'old2' });
assert(global.ui.panel === '' || global.ui.panel !== 'coop', 'expired coopJoin ignored');

// 6. wish selection + share + incoming + light + lit ack
global.state.wish = null; global.state.claimedGifts = []; global.state.coins = 30;
global.openWishPanel();
assert(global.ui.panel === 'wish', 'wish panel open');
render();
global.chooseWish('sun');
assert(global.currentWish() && global.currentWish().id === 'sun' && global.currentWish().lit === 0, 'wish chosen');
shareCalls.length = 0;
global.sendWish();
assert(shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=wish') === 0 && shareCalls[0].query.indexOf('id=sun') > 0 && shareCalls[0].query.indexOf('wid=') > 0, 'wish share ' + (shareCalls[0] && shareCalls[0].query));
assert(shareCalls[0].title.indexOf('太阳') >= 0, 'wish title ' + shareCalls[0].title);
global.handleLaunchQuery({ scene: 'wish', cap: 'red', id: 'sun', d: today, wid: 'wtest1' });
assert(global.ui.panel === 'incoming' && global.ui.incoming.kind === 'wish' && global.ui.incoming.lit === false, 'wish incoming');
render();
shareCalls.length = 0;
global.lightWish();
assert(global.ui.incoming.lit === true && shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=wishLit') === 0 && shareCalls[0].query.indexOf('wid=wtest1') > 0, 'lightWish shares wishLit');
global.lightWish();
assert(shareCalls.length === 1, 'lightWish once');
// 7. receiveWishLit increments lit on matching wish once
global.closeOtherPanels(); global.handledQueryKey = '';
global.state.wish = { d: today, id: 'sun', lit: 0 };
global.state.claimedGifts = [];
global.handleLaunchQuery({ scene: 'wishLit', cap: 'blue', id: 'sun', d: today, wid: 'wlit1' });
assert(global.ui.incoming.kind === 'wishLit' && global.ui.incoming.isNew === true && global.state.wish.lit === 1, 'wishLit increments ' + JSON.stringify(global.state.wish));
render();
global.handledQueryKey = '';
global.handleLaunchQuery({ scene: 'wishLit', cap: 'blue', id: 'sun', d: today, wid: 'wlit1' });
assert(global.state.wish.lit === 1 && global.ui.incoming.isNew === false, 'wishLit dedupe');
global.closeOtherPanels();
// mismatch day does not increment
global.handledQueryKey = '';
global.state.wish = { d: today, id: 'sun', lit: 0 };
global.handleLaunchQuery({ scene: 'wishLit', cap: 'blue', id: 'sun', d: '2020-01-01', wid: 'wlit2' });
assert(global.state.wish.lit === 0, 'wishLit other day no increment');
global.closeOtherPanels();
// 8. chooseWish blocked once lit
global.state.wish = { d: today, id: 'sun', lit: 2 };
global.chooseWish('night');
assert(global.state.wish.id === 'sun', 'chooseWish blocked once lit');
// 9. snapshot includes wish + lit
const snap = global.todaySnapshot();
assert(snap.w === 'sun' && snap.wl === 2, 'snapshot wish ' + snap.w + ' ' + snap.wl);
// 10. dailyRefresh clears stale wish + coop
global.state.wish = { d: '2020-01-01', id: 'sun', lit: 1 };
global.state.coop = { wk: '2020-01-06', goal: g1.id, xid: 'x', mate: 3, rewarded: false };
global.state.lastOpen = '2020-01-01';
// avoid messing with today's data too much: run dailyRefresh on a fake day
global.state.lastOpen = '2026-12-24';
global.dailyRefresh();
assert(global.state.wish === null && global.state.coop === null, 'stale wish/coop cleared ' + JSON.stringify({ w: global.state.wish, c: global.state.coop }));

// 11. report long poster: mode report, render, crop dest size, share includes imageUrl
global.state.dailyStats = {}; global.state.dailyStats[today] = { pets: 2, notes: 1, photos: 1, draws: 1 };
let dest = null;
const origTemp = global.wx.createCanvas;
// patch canvas toTempFilePathSync capture via global override? game captured canvas already; use ui.posterRect
global.openReport();
render();
// click 周报长图 is inside panel; call openReportPoster directly
global.openReportPoster();
assert(global.ui.panel === 'poster' && global.ui.poster.mode === 'report', 'report poster mode');
render();
assert(global.ui.posterRect && global.ui.posterRect.h === 500, 'report poster rect ' + JSON.stringify(global.ui.posterRect));
shareCalls.length = 0;
global.sharePoster();
assert(shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=report') === 0, 'report poster share query');
assert(shareCalls[0].imageUrl === 'tmp://r4.png', 'report poster imageUrl ' + shareCalls[0].imageUrl);
global.savePoster();
assert(global.ui.panel === 'poster', 'savePoster no crash');

// 12. open-data wish line
const odSrc = fs.readFileSync(path.join(ROOT, 'open-data/index.js'), 'utf8');
const odCalls = { fillText: [] };
function odCtx() {
  const noop = function () {};
  const c = { font: '', measureText: (s) => ({ width: String(s).length * 6 }), fillText: (s) => odCalls.fillText.push(String(s)), createLinearGradient: () => ({ addColorStop: noop }) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','drawImage','setLineDash','strokeRect'].forEach(n => c[n] = noop);
  return new Proxy(c, { set(t,k,v){t[k]=v;return true;}, get(t,k){ return k in t ? t[k] : noop; } });
}
let odHandler = null;
const sharedCanvas = { width: 0, height: 0, getContext: () => odCtx() };
const odGlobal = { wx: { getSharedCanvas: () => sharedCanvas, onMessage: (fn) => { odHandler = fn; }, getFriendCloudStorage: (o) => { o.success({ data: [{ nickName: '阿桃', KVDataList: [{ key: 'guguScore', value: '1' }, { key: 'guguToday', value: JSON.stringify({ d: '2026-12-25', c: 'pink', a: '风很软', w: 'sun', wl: 2 }) }] }] }); } }, Math, JSON, String, parseInt, isNaN };
vm.runInNewContext(odSrc, odGlobal, { filename: 'open-data/index.js' });
odHandler({ type: 'render', mode: 'board', score: 1, today: { d: '2026-12-25', c: 'blue', e: 0 }, question: 'q', day: '2026-12-25', TOP: 44, W: 375, rankY: 128, rankH: 400, poked: [], pixelW: 750, pixelH: 1624 });
const odTxt = odCalls.fillText.join('|');
assert(odTxt.indexOf('想晒太阳') >= 0 && odTxt.indexOf('2 人点亮') >= 0, 'open-data wish line: ' + odTxt);

if (errors.length) {
  console.log('ERRORS:', errors.length);
  errors.slice(0, 30).forEach(e => console.log(' -', e));
  process.exit(2);
}
console.log('ROUND4 TESTS OK; shares', shareCalls.length);
