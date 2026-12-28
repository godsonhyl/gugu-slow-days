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
const rankPosts = [];
const toastLog = [];
global.requestAnimationFrame = (cb) => { frameCb = cb; return 1; };
global.setTimeout = () => 1;
global.setInterval = () => 1;
global.wx = {
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
  getStorageSync: (k) => store[k],
  setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://r3.png' }),
  showModal: () => {}, showToast: (o) => { toastLog.push(o && o.title); }, showShareMenu: () => {},
  createRewardedVideoAd: () => null, getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {},
  getOpenDataContext: () => ({ canvas: global.__shared, postMessage: (m) => rankPosts.push(m) }),
  onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
  setUserCloudStorage: (o) => { if (o.success) o.success(); },
  saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); }, showShareImageMenu: () => {},
  shareAppMessage: (o) => { shareCalls.push(o); }
};
global.__shared = { width: 0, height: 0 };
let errors = [];
const origErr = console.error;
console.error = (...a) => { errors.push(a.join(' ')); origErr(...a); };
withRootRequire(ROOT, function () { vm.runInThisContext(src, { filename: 'game.js' }); });
function assert(cond, msg) { if (!cond) errors.push('ASSERT: ' + msg); }
function step(n = 1) { for (let i = 0; i < n; i++) { if (!frameCb) break; const cb = frameCb; frameCb = null; cb(Date.now()); } }
function render() { step(1); }

// 1. todaySnapshot carries mood + visitor
global.state.guest = { cap: 'red', d: global.todayKey(), msg: 'hi', prop: 'x', acts: {}, returned: false };
const snap = global.todaySnapshot();
assert(typeof snap.m === 'string' && snap.m.length > 0, 'snapshot mood ' + snap.m);
assert(snap.v === 'red', 'snapshot visitor ' + snap.v);
global.state.guest = null;
assert(global.todaySnapshot().v === '', 'snapshot no visitor');
global.state.guest = { cap: 'red', d: global.todayKey(), msg: 'hi', prop: 'x', acts: {}, returned: false };

// 2. visit arrive resets acts; guest acts +2 coins once each; 3rd completes
global.state.coins = 10; global.state.tips = {}; global.state.dailyStats = {};
global.handleLaunchQuery({ scene: 'visit', cap: 'blue', msg: 'hello%20visit', d: '2026-12-25' });
let g = global.state.guest;
// round 49 串门叼小礼：2026-12-25 的 blue 卡 hashStr('vgift|...')%3===0 命中 → 收卡即 +2 币；
// 把小礼计入基线，后面的 guest acts 断言按 +2/件的相对增量来算。
const giftBase = g.gift ? 2 : 0; // 本卡小礼收益（同卡重开只发一次）
assert(g.cap === 'blue' && g.acts && !g.acts.feed && !g.acts.pat && !g.acts.photo, 'visit acts init');
global.doGuestAct('feed');
assert(g.acts.feed === true && global.state.coins === 10 + giftBase + 2, 'feed act +2');
global.doGuestAct('feed');
assert(global.state.coins === 10 + giftBase + 2, 'feed act once');
global.doGuestAct('pat');
global.doGuestAct('photo');
assert(global.guestActCount(g) === 3 && global.state.coins === 10 + giftBase + 6, 'all guest acts done');
// render visit panel with all acts
global.ui.panel = 'visit';
render();
// 3. sendVisitReturn shares visitReturn with acts/lid, marks returned
shareCalls.length = 0;
global.sendVisitReturn();
assert(shareCalls.length === 1, 'visitReturn shared');
const vr = shareCalls[0];
assert(vr.query.indexOf('scene=visitReturn') === 0 && vr.query.indexOf('acts=3') > 0 && vr.query.indexOf('lid=') > 0, 'visitReturn query ' + vr.query);
assert(vr.title.indexOf('晴空菇') >= 0, 'visitReturn title ' + vr.title);
assert(global.state.guest.returned === true, 'guest returned flagged');

// 4. receive visitReturn shows incoming panel, grants +5 once, dedupes by lid
global.state.coins = 30;
global.state.claimedGifts = [];
global.handleLaunchQuery({ scene: 'visitReturn', cap: 'red', host: 'blue', msg: '玩得开心', acts: '2', d: '2026-12-25', lid: 'vr2' });
assert(global.ui.panel === 'incoming' && global.ui.incoming.kind === 'visitReturn' && global.ui.incoming.acts === 2, 'incoming visitReturn ' + JSON.stringify(global.ui.incoming));
assert(global.state.coins === 35 && global.ui.incoming.isNew === true, 'visitReturn +5 coins');
render();
global.closeOtherPanels();
global.handledQueryKey = '';
global.handleLaunchQuery({ scene: 'visitReturn', cap: 'red', host: 'blue', msg: '玩得开心', acts: '2', d: '2026-12-25', lid: 'vr2' });
assert(global.state.coins === 35 && global.ui.incoming.isNew === false, 'visitReturn dedupe by lid coins=' + global.state.coins);
render();
global.closeOtherPanels();

// 5. dup tracking on duplicate draw
global.state.owned = [{ cap: 'red', day: global.todayKey() }, { cap: 'blue', day: global.todayKey() }];
global.state.dups = {};
global.state.active = 'red';
global.state.coins = 100;
// force duplicate red by pity=0 & rig Math.random
const origRand = Math.random;
Math.random = () => 0; // first weighted cap = red (weight 24 of total)
global.doDraw(false);
Math.random = origRand;
assert(global.ui.revealGift && global.ui.revealGift.cap === 'red', 'reveal duplicate red ' + JSON.stringify(global.ui.revealGift));
assert(global.dupCount('red') === 1, 'dup count red ' + global.dupCount('red'));
// render reveal with 换一换 button
global.ui.boxPhase = 'reveal'; global.ui.revealCap = global.capById('red'); global.ui.isNew = false;
render();
global.ui.boxPhase = 'idle';

// 6. openExchangePanel + sendExchange consumes dup and shares
global.openExchangePanel('red');
assert(global.ui.panel === 'exchange' && global.ui.exchange.offer === 'red' && global.ui.exchange.want === 'blue', 'exchange panel ' + JSON.stringify(global.ui.exchange));
render();
shareCalls.length = 0;
global.sendExchange();
assert(global.dupCount('red') === 0, 'dup consumed');
assert(shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=exchange') === 0 && shareCalls[0].query.indexOf('want=blue') > 0 && shareCalls[0].query.indexOf('xid=') > 0, 'exchange share ' + (shareCalls[0] && shareCalls[0].query));
assert(shareCalls[0].title.indexOf('莓果菇') >= 0 && shareCalls[0].title.indexOf('晴空菇') >= 0, 'exchange title ' + shareCalls[0].title);
assert(global.ui.panel === '', 'exchange panel closed after share');

// 7. incoming exchange: eligible (owns want, not offer) -> accept swaps
global.state.owned = [{ cap: 'blue', day: global.todayKey() }];
global.state.active = 'blue';
global.state.claimedGifts = [];
global.handleLaunchQuery({ scene: 'exchange', cap: 'red', want: 'blue', d: '2026-12-25', xid: 'xswap1' });
assert(global.ui.panel === 'exchange' && global.ui.exchange.incoming && !global.ui.exchange.done && global.ui.exchange.result === '', 'incoming exchange eligible ' + JSON.stringify(global.ui.exchange));
render();
global.acceptExchange();
assert(global.ui.exchange.done === true, 'exchange accepted');
assert(global.isOwned('red') && !global.isOwned('blue'), 'swap ownership red=' + global.isOwned('red') + ' blue=' + global.isOwned('blue'));
assert(global.state.claimedGifts.indexOf('xswap1') >= 0, 'xid marked claimed');
// 8. receipt shares exchangeDone
shareCalls.length = 0;
global.sendExchangeReceipt();
assert(shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=exchangeDone') === 0, 'exchangeDone share');
// 9. guest side receives exchangeDone -> gains want, dedup
global.state.owned = [{ cap: 'red', day: global.todayKey() }];
global.state.active = 'red';
global.state.claimedGifts = [];
global.state.coins = 50;
global.handleLaunchQuery({ scene: 'exchangeDone', cap: 'blue', want: 'red', d: '2026-12-25', xid: 'xswapA' });
// want=red but already owns red -> +15
assert(global.state.coins === 65, 'exchangeDone dup +15 got ' + (global.state.coins - 50));
// fresh: want=blue not owned -> gains blue
global.state.owned = [{ cap: 'red', day: global.todayKey() }];
global.state.active = 'red';
global.state.coins = 50;
global.handleLaunchQuery({ scene: 'exchangeDone', cap: 'blue', want: 'blue', d: '2026-12-25', xid: 'xswapB' });
assert(global.isOwned('blue'), 'exchangeDone grants want');
// dedupe same xid (simulate reopening the same share card later: handledQueryKey resets on launch)
global.state.owned = [{ cap: 'red', day: global.todayKey() }];
global.handledQueryKey = '';
global.handleLaunchQuery({ scene: 'exchangeDone', cap: 'blue', want: 'blue', d: '2026-12-25', xid: 'xswapB' });
assert(!global.isOwned('blue'), 'exchangeDone dedupe by xid');
assert(global.ui.incoming && global.ui.incoming.kind === 'exchangeDone' && global.ui.incoming.isNew === false, 'exchangeDone incoming dedup');
render();
global.closeOtherPanels();

// 10. exchange ineligible cases
global.state.owned = [{ cap: 'red', day: global.todayKey() }];
global.state.claimedGifts = [];
global.handleLaunchQuery({ scene: 'exchange', cap: 'red', want: 'green', d: '2026-12-25', xid: 'xswap4' });
assert(global.ui.exchange.result.indexOf('不需要换') >= 0, 'ineligible owns offer: ' + global.ui.exchange.result);
global.handleLaunchQuery({ scene: 'exchange', cap: 'purple', want: 'green', d: '2026-12-25', xid: 'xswap5' });
assert(global.ui.exchange.result.indexOf('还没有') >= 0, 'ineligible lacks want: ' + global.ui.exchange.result);
render();
global.closeOtherPanels();
// 11. openExchangePanel without dups toasts and stays closed
global.state.dups = {};
global.ui.panel = '';
global.openExchangePanel('');
assert(global.ui.panel === '', 'no dup exchange blocked');

// 12. rank poke: +3 once/day, poked rows passed to open-data, tweet persists in open-data
global.state.tips = {}; global.state.coins = 20; global.state.pokeDay = ''; global.state.pokedRows = []; global.state.dailyStats = {};
global.ui.tab = 'album'; global.ui.albumTab = 'rank';
global.pokeRankRow(1);
assert(global.state.coins === 23 && global.state.pokedRows.indexOf(1) >= 0, 'poke +3');
global.pokeRankRow(1);
assert(global.state.coins === 23, 'poke once per row');
const lastRank = rankPosts[rankPosts.length - 1];
assert(lastRank && lastRank.poked && lastRank.poked.indexOf(1) >= 0, 'rank post includes poked ' + JSON.stringify(lastRank && lastRank.poked));
render();
assert(global.hotspots.some(h => h.y >= 206 + 62 - 1 && h.y <= 206 + 62 + 1 && h.w === 319), 'rank row hotspot registered');
global.ui.tab = 'home'; global.ui.albumTab = 'caps';

// 13. open-data renders mood/visitor + poked badge
const odSrc = fs.readFileSync(path.join(ROOT, 'open-data/index.js'), 'utf8');
const odCalls = { fillText: [], fillRR: 0 };
function odCtx() {
  const noop = function () {};
  const c = { font: '', measureText: (s) => ({ width: String(s).length * 6 }), fillText: (s, x, y) => odCalls.fillText.push(String(s)), createLinearGradient: () => ({ addColorStop: noop }) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','drawImage','setLineDash','strokeRect'].forEach(n => c[n] = noop);
  return new Proxy(c, { set(t,k,v){t[k]=v;return true;}, get(t,k){ return k in t ? t[k] : noop; } });
}
let odHandler = null;
const sharedCanvas = { width: 0, height: 0, getContext: () => odCtx() };
const odGlobal = {
  wx: {
    getSharedCanvas: () => sharedCanvas,
    onMessage: (fn) => { odHandler = fn; },
    getFriendCloudStorage: (o) => {
      o.success({ data: [
        { nickName: '阿桃', KVDataList: [{ key: 'guguScore', value: '320' }, { key: 'guguToday', value: JSON.stringify({ d: '2026-12-25', c: 'pink', a: '风很软', m: '松弛', v: 'red', e: 0 }) }] },
        { nickName: '阿蓝', KVDataList: [{ key: 'guguScore', value: '210' }, { key: 'guguToday', value: JSON.stringify({ d: '2026-12-25', c: 'blue', e: 2, m: '元气', e2: 1 }) }] }
      ] });
    }
  },
  Math, JSON, String, parseInt, isNaN
};
odGlobal.wx.getSharedCanvas = odGlobal.wx.getSharedCanvas;
vm.runInNewContext(odSrc, odGlobal, { filename: 'open-data/index.js' });
odHandler({ type: 'render', mode: 'board', score: 100, today: { d: '2026-12-25', c: 'blue', e: 0 }, question: 'q', day: '2026-12-25', TOP: 44, W: 375, rankY: 128, rankH: 400, poked: [1], pixelW: 750, pixelH: 1624 });
const txt = odCalls.fillText.join('|');
assert(txt.indexOf('松弛') >= 0 && txt.indexOf('来客 莓果菇') >= 0, 'open-data mood/visitor: ' + txt);
assert(txt.indexOf('♥ 戳过') >= 0, 'open-data poked badge: ' + txt);

if (errors.length) {
  console.log('ERRORS:', errors.length);
  errors.slice(0, 20).forEach(e => console.log(' -', e));
  process.exit(2);
}
console.log('ROUND3 TESTS OK; shares', shareCalls.length, 'rankPosts', rankPosts.length);
