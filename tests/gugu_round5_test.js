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
const toastLog = [];
let errors = [];
const origErr = console.error;
console.error = (...a) => { errors.push(a.join(' ')); };
global.requestAnimationFrame = (cb) => { frameCb = cb; return 1; };
global.setTimeout = () => 1;
global.setInterval = () => 1;
global.wx = {
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
  getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://r5.png' }),
  showModal: (o) => { if (o.success) o.success({ confirm: true, content: '测试' }); }, showToast: (o) => { toastLog.push(o && o.title); },
  showShareMenu: () => {}, createRewardedVideoAd: () => null,
  getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {},
  getOpenDataContext: () => null, onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
  setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
  showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: (o) => { shareCalls.push(o); }
};
withRootRequire(ROOT, function () { vm.runInThisContext(src, { filename: 'game.js' }); });
function assert(cond, msg) { if (!cond) errors.push('ASSERT: ' + msg); }
function step(n = 1) { for (let i = 0; i < n; i++) { if (!frameCb) break; const cb = frameCb; frameCb = null; cb(Date.now()); } }
function render() { step(1); }
const today = global.todayKey();

// --- Challenge ---
global.state.tips = {}; global.state.coins = 100; global.state.challengeDays = []; global.state.challengeCount = { d: '', n: 0 };
const ch = global.todayChallenge();
assert(ch && ch.id, 'todayChallenge');
global.openChallengePanel(); render();
assert(global.ui.panel === 'challenge', 'challenge panel');
shareCalls.length = 0;
global.shareChallenge();
assert(shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=challenge') === 0 && shareCalls[0].query.indexOf('ch=' + ch.id) > 0, 'challenge share ' + shareCalls[0].query);
const c0 = global.state.coins;
global.doChallenge();
assert(global.state.coins === c0 + 5 && global.challengeDoneToday(), 'challenge done +5');
const c1 = global.state.coins;
global.doChallenge();
assert(global.state.coins === c1 && global.state.challengeCount.n === 1, 'challenge once/day');
global.closeOtherPanels();
global.handleLaunchQuery({ scene: 'challenge', ch: 'water', cap: 'red', d: today });
render();
assert(global.ui.panel === 'incoming' && global.ui.incoming.kind === 'challenge', 'challenge incoming');
global.closeOtherPanels();
// 7-day streak
global.state.challengeDays = [];
for (let i = 1; i <= 6; i++) { const dk = global.addDays(today, -i); if (global.state.challengeDays.indexOf(dk) < 0 && dk !== today) { global.state.challengeDays.push(dk); } }
// doChallenge today then streak should reach 7; compute before today's mark
assert(global.challengeStreak() === 0, 'challengeStreak before today: ' + global.challengeStreak() + ' days=' + global.state.challengeDays.join(','));
global.state.tips = {}; global.state.coins = 50;
global.doChallenge();
assert(global.state.coins === 55 + 15, 'challenge 7-day +5 +15 got ' + (global.state.coins - 50));

// --- Lucky ---
global.state.lucky = null; global.state.luck = 0; global.state.coins = 100;
global.openLuckyPanel(); render();
global.setLucky('star');
assert(global.currentLucky() && global.currentLucky().cap === 'star', 'lucky set');
shareCalls.length = 0;
global.sendLucky();
assert(shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=lucky') === 0 && shareCalls[0].query.indexOf('wcap=star') > 0, 'lucky share ' + shareCalls[0].query);
assert(shareCalls[0].title.indexOf('星夜菇') >= 0, 'lucky title');
global.closeOtherPanels();
global.handleLaunchQuery({ scene: 'lucky', wcap: 'star', cap: 'red', wid: 'lkw1', d: today });
render();
assert(global.ui.panel === 'incoming' && global.ui.incoming.kind === 'lucky' && global.ui.incoming.lent === false, 'lucky incoming');
shareCalls.length = 0;
global.lendLuck();
assert(global.ui.incoming.lent === true && shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=luckBack') === 0, 'lend luck shares luckBack');
const luckBefore = global.state.luck || 0;
global.closeOtherPanels();
global.handledQueryKey = '';
global.handleLaunchQuery({ scene: 'luckBack', wcap: 'star', cap: 'blue', wid: 'lkw1', d: today });
assert(global.ui.incoming.kind === 'luckBack' && global.ui.incoming.isNew === true && global.state.luck === luckBefore + 1, 'luckBack +1 once');
assert(global.state.lucky && global.state.lucky.lent === 1, 'luckBack bumps lent ' + JSON.stringify(global.state.lucky));
global.closeOtherPanels();
global.handledQueryKey = '';
global.handleLaunchQuery({ scene: 'luckBack', wcap: 'star', cap: 'blue', wid: 'lkw1', d: today });
assert(global.state.luck === luckBefore + 1 && global.ui.incoming.isNew === false, 'luckBack dedupe');
global.closeOtherPanels();
// lucky hit in doDraw: force pickCap to return star via pity
global.state.lucky = { d: today, cap: 'star', wid: 'x', lent: 0 }; global.state.pity = 9; global.state.coins = 100; global.state.tips = {};
const hadStar = global.state.owned.some(o => o.cap === 'star');
global.doDraw(true);
assert(global.ui.luckyHit === true && global.ui.revealCap.id === 'star', 'lucky hit on draw');
assert(global.state.lucky === null && global.state.luck === 0, 'lucky cleared on hit');
if (!hadStar) assert(global.state.coins === 100 + 10, 'lucky hit +10 coins (new) got ' + (global.state.coins - 100));
global.ui.boxPhase = 'idle';

// --- Compat quiz ---
global.openCompatQuiz();
assert(global.ui.panel === 'compatQuiz' && global.ui.compatQ.phase === 'mine', 'compat quiz open');
global.compatQAnswer(1); global.compatQAnswer(0); global.compatQAnswer(2);
assert(global.ui.compatQ.phase === 'ready', 'compat quiz ready');
shareCalls.length = 0;
global.shareCompatQuiz();
assert(shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=compatQuiz') === 0 && shareCalls[0].query.indexOf('ans=102') > 0, 'compatQuiz share ' + shareCalls[0].query);
global.closeOtherPanels();
global.handleLaunchQuery({ scene: 'compatQuiz', ans: '102', cap: 'red', qid: 'cq1', d: today });
render();
assert(global.ui.panel === 'compatQuiz' && global.ui.compatQ.phase === 'pick' && global.ui.compatQ.friendAns.join('') === '102', 'compatQuiz incoming');
// pick all right (friend answers 1,0,2 -> pick same)
global.ui.compatQ.idx = 0;
global.ui.incoming = null;
global.ui.panel = 'compatQuiz';
let g = global.ui.compatQ;
g.idx = 0; g.picks = [null, null, null];
// call internal pick through compatQAnswer? pick phase uses same function? check: use parse
// find function to answer pick
if (typeof global.compatQuizPick === 'function') { global.compatQuizPick(1); global.compatQuizPick(0); global.compatQuizPick(2); }
else {
  // use source-driven: compatQAnswer handles phase pick likely
  global.compatQAnswer(1); global.compatQAnswer(0); global.compatQAnswer(2);
}
assert(global.compatQuizPct([1,0,2],[1,0,2]) === 100 && global.compatQuizPct([1,0,2],[0,0,2]) === 80, 'compatQuizPct ' + global.compatQuizPct([1,0,2],[0,0,2]));
global.closeOtherPanels();

// --- Titles ---
global.state.petCount = 100; global.state.owned = [1,2].map(x => ({ cap: 'red', day: today })); global.state.life = { wishes: 0, sunset: 0, capsules: 0, owl: true, letters: 0 };
global.syncTitles();
const earned = global.earnedTitleIds();
assert(earned.length >= 1, 'titles earned ' + earned);
global.openTitlesPanel(); render();
global.pickTitle(earned[0]);
assert(global.state.title === earned[0] && global.chosenTitle().id === earned[0], 'pickTitle');
assert(global.todaySnapshot().t === global.chosenTitle().name, 'snapshot t');

// --- Comic ---
global.openComicPanel(); render();
assert(global.ui.panel === 'comic' && global.ui.comic && global.ui.comic.lines.length === 4, 'comic open');
shareCalls.length = 0;
global.shareComic();
assert(shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=comic') === 0, 'comic share');
global.closeOtherPanels();
global.handleLaunchQuery({ scene: 'comic', cap: 'red', ev: '2', line: '小菇醒来', d: today });
render();
assert(global.ui.panel === 'comic' && global.ui.comic.isFriend, 'comic incoming');
global.acceptComicNext();
assert(global.ui.comic.friendNext, 'comic next accepted');
shareCalls.length = 0;
global.shareComic();
assert(shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=comic') === 0 && shareCalls[0].query.indexOf('next=') > 0, 'comic next in share');
global.closeOtherPanels();
global.handleLaunchQuery({ scene: 'comicNext', cap: 'red', next: '新的一格', d: today, xid: 'cn1' });
render();
assert(global.ui.panel === 'incoming' && global.ui.incoming.kind === 'comicNext' && global.state.comicNext && global.state.comicNext.line === '新的一格', 'comicNext incoming ' + JSON.stringify(global.ui.incoming));
global.closeOtherPanels(); global.openComicPanel(); assert(global.ui.comic.friendNext === '新的一格', 'comic shows friendNext');

// --- Night / morning ---
global.closeOtherPanels();
global.openNightPanel(); render();
shareCalls.length = 0;
global.sendNightCard();
assert(shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=night') === 0, 'night share');
global.handleLaunchQuery({ scene: 'night', cap: 'blue', msg: '晚安呀', lid: 'nt1', d: today });
render();
assert(global.ui.panel === 'incoming' && global.ui.incoming.kind === 'night' && global.ui.incoming.replied === false, 'night incoming');
shareCalls.length = 0;
global.replyNightCard();
assert(global.ui.incoming.replied === true && shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=morning') === 0 && shareCalls[0].query.indexOf('d=' + global.nextDay(today)) > 0, 'morning reply share ' + shareCalls[0].query);
global.closeOtherPanels();
global.handledQueryKey = '';
global.handleLaunchQuery({ scene: 'morning', cap: 'blue', msg: '早安', lid: 'nt1', d: global.nextDay(today) });
render();
assert(global.ui.incoming && global.ui.incoming.kind === 'morning', 'morning incoming');
assert(Array.isArray(global.state.mornings) && global.state.mornings.length >= 1, 'morning queued');

// --- Sunset ---
global.closeOtherPanels();
global.state.sunset = null; global.state.tips = {};
global.openSunsetPanel(); render();
assert(global.ui.panel === 'sunset', 'sunset panel');
shareCalls.length = 0;
global.sendSunsetInvite();
assert(shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=sunset') === 0, 'sunset invite share');
global.handleLaunchQuery({ scene: 'sunset', cap: 'red', xid: 'ss1', d: today });
render();
assert(global.ui.panel === 'sunset' && global.ui.sunsetIncoming && global.ui.sunsetIncoming.joined === false, 'sunset incoming');
const sc0 = global.state.coins;
shareCalls.length = 0;
global.watchSunset();
assert(global.ui.sunsetIncoming.joined === true && shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=sunsetJoin') === 0, 'sunsetJoin shared');
global.closeOtherPanels();
global.handledQueryKey = '';
global.handleLaunchQuery({ scene: 'sunsetJoin', cap: 'blue', xid: 'ss1', d: today });
render();
assert(global.ui.incoming && global.ui.incoming.kind === 'sunsetJoin', 'sunsetJoin incoming');

// --- Raise ---
global.closeOtherPanels();
global.state.raise = null; global.state.coins = 50; global.state.tips = {};
global.openRaisePanel(); render();
shareCalls.length = 0;
global.startRaise('green');
assert(global.currentRaise() && global.currentRaise().cap === 'green', 'raise started');
assert(shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=raise') === 0, 'raise invite shared');
global.closeOtherPanels();
global.handleLaunchQuery({ scene: 'raise', rc: 'green', rid: 'rid1', cap: 'red' });
render();
assert(global.ui.panel === 'raise' && global.ui.raiseIncoming && global.ui.raiseIncoming.joined === false, 'raise incoming');
shareCalls.length = 0;
global.acceptRaiseInvite();
assert(global.currentRaise() && global.currentRaise().id === 'rid1' && shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=raiseJoin') === 0, 'raiseJoin share');
global.closeOtherPanels();
global.handledQueryKey = '';
global.handleLaunchQuery({ scene: 'raiseJoin', rc: 'green', rid: 'rid1', mine: '1', cap: 'red' });
render();
assert(global.state.raise.mate === 1, 'raiseJoin mate progress');
// care today: acceptRaiseInvite already cared today, so next day check resets lastMine
global.state.raise.lastMine = '';
const rBefore = global.state.raise.mine || 0;
global.raiseCare();
assert(global.state.raise.mine === rBefore + 1, 'raise care +1 got ' + global.state.raise.mine + ' vs ' + rBefore);
let careShared = false;
// direct receiveRaiseCare with enough total to bloom
global.state.raise.mine = 10;
global.closeOtherPanels(); global.handledQueryKey = '';
const cp0 = global.state.coins;
global.handleLaunchQuery({ scene: 'raiseCare', rc: 'green', rid: 'rid1', mine: '4', cap: 'red' });
render();
assert(global.state.raise.mate === 4 && global.state.raise.bloomed === true, 'raise bloom at 14 ' + JSON.stringify(global.state.raise));
assert(global.state.coins === cp0 + 20, 'raise bloom +20 got ' + (global.state.coins - cp0));

// --- Capsule ---
global.closeOtherPanels();
global.state.capsules = []; global.state.coins = 50; global.state.tips = {};
global.openCapsulePanel(); render();
assert(global.ui.panel === 'capsule', 'capsule panel');
global.openCapsuleCompose(); render();
assert(global.ui.panel === 'capsuleCompose', 'capsule compose');
global.ui.capsuleMsg = '给未来的自己：慢慢来';
global.sealCapsule(true);
assert(global.state.capsules.length === 1, 'capsule sealed');
const cid = global.state.capsules[0].id;
global.closeOtherPanels();
global.handleLaunchQuery({ scene: 'capsule', msg: '朋友的慢递信', open: '2026-12-20', cap: 'red', lid: 'cp_in1' });
render();
assert(global.state.capsules.length === 2 && global.ui.panel === 'capsule', 'capsule received');
const cIn = global.state.capsules[0];
const cc0 = global.state.coins;
global.openCapsule(cIn.id);
assert(cIn.opened === true && global.state.coins === cc0 + 3, 'capsule open +3');
shareCalls.length = 0;
global.shareCapsuleOpen();
assert(shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=capsuleOpen') === 0, 'capsuleOpen share');
global.closeOtherPanels();
global.handleLaunchQuery({ scene: 'capsuleOpen', msg: '拆开啦', open: '2026-12-25', cap: 'red', lid: 'cpo1' });
render();
assert(global.ui.panel === 'incoming' && global.ui.incoming.kind === 'capsuleOpen', 'capsuleOpen incoming');

// --- Day marks + month summary + open-data t/ch ---
global.state.dayMarks = {}; global.state.dayMarks[today] = { c: 'red', e: 1, n: 3, a: 1 };
const mk = global.monthKey();
const ms = global.monthSummary(mk);
assert(ms.days.length >= 28 && ms.activeDays >= 1, 'month summary');
assert(global.todaySnapshot().ch, 'snapshot ch ' + global.todaySnapshot().ch);

// --- open-data displays title and challenge ---
const odSrc = fs.readFileSync(path.join(ROOT, 'open-data/index.js'), 'utf8');
const odTexts = [];
function odCtx() {
  const noop = () => {};
  const c = { font: '', measureText: (s) => ({ width: String(s).length * 6 }), fillText: (s) => odTexts.push(String(s)), createLinearGradient: () => ({ addColorStop: noop }) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','drawImage','setLineDash','strokeRect'].forEach(n => c[n] = noop);
  return new Proxy(c, { set(t,k,v){t[k]=v;return true;}, get(t,k){ return k in t ? t[k] : noop; } });
}
let odHandler = null;
const shared = { width: 0, height: 0, getContext: () => odCtx() };
const odGlobal = { wx: { getSharedCanvas: () => shared, onMessage: (fn) => { odHandler = fn; }, getFriendCloudStorage: (o) => { o.success({ data: [{ nickName: '阿桃', KVDataList: [{ key: 'guguScore', value: '1' }, { key: 'guguToday', value: JSON.stringify({ d: '2026-12-25', c: 'pink', t: '收集小能手', ch: 'water' }) }] }] }); } }, Math, JSON, String, parseInt, isNaN };
vm.runInNewContext(odSrc, odGlobal, { filename: 'open-data/index.js' });
odHandler({ type: 'render', mode: 'board', score: 1, today: { d: '2026-12-25', c: 'blue', e: 0 }, question: 'q', day: '2026-12-25', TOP: 44, W: 375, rankY: 128, rankH: 400, poked: [], pixelW: 750, pixelH: 1624 });
const odTxt = odTexts.join('|');
assert(odTxt.indexOf('收集小能手') >= 0 && odTxt.indexOf('好好喝一杯水') >= 0, 'open-data t/ch: ' + odTxt);

if (errors.length) {
  console.log('ERRORS:', errors.length);
  errors.slice(0, 40).forEach(e => console.log(' -', e));
  process.exit(2);
}
console.log('ROUND5 TESTS OK; shares', shareCalls.length);
