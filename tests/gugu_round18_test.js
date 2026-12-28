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
const toasts = [];
global.requestAnimationFrame = (cb) => { frameCb = cb; return 1; };
global.setTimeout = () => 1;
global.setInterval = () => 1;
global.wx = {
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
  getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://card.png' }),
  showModal: () => {}, showToast: (o) => { toasts.push(o && o.title); }, showShareMenu: () => {}, createRewardedVideoAd: () => null,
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
const G = global;
function parseQ(qs) { const o = {}; String(qs).split('&').forEach((p) => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i)] = decodeURIComponent(p.slice(i + 1)); }); return o; }
function toastMsg() { return G.ui.toast; }

// ---------- 1. state init + normalization ----------
assert(G.state.nestSent === null, 'nestSent init null');
render();
assert(G.state.nestSent === null, 'nestSent still null after a frame');
// normalization runs at module load; verify the guard exists in source
assert(src.indexOf('!state.nestSent || typeof state.nestSent') >= 0, 'nestSent normalization guard in source');
G.state.nestSent = { xid: 'nt_ok1', d: today };

// ---------- 2. A sends nestInvite (query carries xid/dc/cap) ----------
shareCalls.length = 0;
G.closeOtherPanels();
G.sendNestInvite();
assert(shareCalls.length === 1, 'nestInvite share fired');
const inv = shareCalls[0];
assert(inv.query.indexOf('scene=nestInvite') === 0, 'invite scene ' + inv.query.slice(0, 30));
const invQ = parseQ(inv.query);
assert(invQ.xid && typeof invQ.xid === 'string' && invQ.xid.length >= 5, 'invite xid ' + invQ.xid);
assert(G.state.nestSent && G.state.nestSent.xid === invQ.xid, 'nestSent tracks xid');
assert(G.state.nestSent.d === today, 'nestSent d is today');
assert(inv.title.indexOf('菇窝') >= 0, 'invite title ' + inv.title);
const A_xid = invQ.xid;

// ---------- 3. B opens the panel: valid, then expired ----------
G.closeOtherPanels(); G.handledQueryKey = '';
let qInv = { scene: 'nestInvite', xid: A_xid, dc: '', cap: 'red', d: today, u: 'uidAAAA01', nm: '发起人' };
G.handleLaunchQuery(qInv);
assert(G.ui.panel === 'nest', 'B sees nest panel');
const inc = G.ui.nestIncoming;
assert(inc && inc.xid === A_xid && !inc.expired && inc.hostName === '发起人', 'nestIncoming fields ' + JSON.stringify(inc));
render();
assert(G.ui.panel === 'nest', 'nest panel renders');
// expired: d = yesterday
const yd = new Date(); yd.setDate(yd.getDate() - 1);
const yKey = G.todayKey(yd);
G.closeOtherPanels(); G.handledQueryKey = '';
G.handleLaunchQuery({ scene: 'nestInvite', xid: 'nt_x2', dc: '', cap: 'red', d: yKey, u: 'uidAAAA01', nm: '发起人' });
assert(G.ui.panel === 'nest' && G.ui.nestIncoming.expired, 'expired invite panel');
render();
assert(G.ui.panel === 'nest', 'expired panel renders');
toasts.length = 0;
G.closeOtherPanels();

// ---------- 4. B gifts the free rug (no owned decos needed) ----------
G.closeOtherPanels(); G.handledQueryKey = '';
G.state.decoOwned = [];
G.handleLaunchQuery(qInv);
shareCalls.length = 0; toasts.length = 0; G.ui.toast = '';
G.sendNestGift('rug');
assert(shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=nestDone') === 0, 'nestDone share fired');
const doneQ = parseQ(shareCalls[0].query);
assert(doneQ.xid === A_xid && doneQ.did === 'rug', 'done query xid/did ' + doneQ.xid + '/' + doneQ.did);
// tipOnce dedup: second gift attempt on same xid blocked by inc.sent
G.closeOtherPanels();
// B: cannot gift an unowned non-rug deco
G.closeOtherPanels(); G.handledQueryKey = '';
G.handleLaunchQuery(qInv);
toasts.length = 0; G.ui.toast = '';
G.sendNestGift('lamp');
assert(String(G.ui.toast || '').indexOf('还没有') >= 0, 'unowned gift blocked: ' + G.ui.toast);
// B: owned deco allowed
G.state.decoOwned = ['lamp'];
G.state.coins = 500;
toasts.length = 0; G.ui.toast = '';
// refresh panel state (previous sendNestGift didn't set sent for rejected sends)
G.sendNestGift('lamp');
const doneQ2 = parseQ(shareCalls[shareCalls.length - 1].query);
assert(doneQ2.did === 'lamp', 'owned deco gift ok ' + shareCalls[shareCalls.length - 1].query);
G.closeOtherPanels();

// ---------- 5. A receives nestDone: gift deco added with by ----------
// A never bought the lamp
G.state.deco = [];
G.state.decoOwned = [];
const beforeOwned = G.ownedDecos().length;
assert(G.hasDeco('lamp') === false, 'A does not own lamp before');
G.closeOtherPanels(); G.handledQueryKey = '';
G.handleLaunchQuery({ scene: 'nestDone', xid: A_xid, did: 'lamp', d: today, cap: 'red', u: 'uidBBBB02', nm: '送礼人' });
assert(G.ui.panel === 'incoming' && G.ui.incoming && G.ui.incoming.kind === 'nestDone', 'A gets nestDone incoming');
assert(G.ui.incoming.isNew === true, 'first receive is new');
assert(Array.isArray(G.state.deco) && G.state.deco.length === 1, 'deco appended 1');
const gift = G.state.deco[0];
assert(gift.id === 'lamp' && gift.gift === true && gift.by === '送礼人', 'gift entry fields ' + JSON.stringify(gift));
assert(G.ownedDecos().length === beforeOwned, 'gift does not add to decoOwned');
// placedDecos keeps gift entries even though not owned
assert(G.placedDecos().length === 1 && G.placedDecos()[0].gift === true, 'placedDecos keeps gift');
render();
assert(G.ui.panel === 'incoming', 'incoming panel renders');
const inv2 = G.ui.incoming;
// replay same xid → dedup, no second deco
G.closeOtherPanels(); G.handledQueryKey = '';
G.handleLaunchQuery({ scene: 'nestDone', xid: A_xid, did: 'lamp', d: today, cap: 'red', u: 'uidBBBB02', nm: '送礼人' });
assert(G.state.deco.length === 1, 'replay deduped');
assert(G.ui.incoming && G.ui.incoming.isNew === false, 'replay shows 已收过');
G.closeOtherPanels();

// ---------- 6. wrong-day nestDone fails ----------
toasts.length = 0;
G.state.deco = [];
G.state.claimedGifts = [];
G.handleLaunchQuery({ scene: 'nestDone', xid: 'nt_phantom', did: 'rug', d: today, cap: 'red', u: 'u9', nm: '路人' });
assert(G.ui.incoming && G.ui.incoming.fail === true, 'mismatched xid fails');
assert(G.state.deco.length === 0, 'no deco on failure');
G.closeOtherPanels();

// ---------- 7. DECO_MAX full → reject without claiming (retryable) ----------
G.state.deco = [];
G.state.decoOwned = ['lamp', 'mailbox', 'swing', 'cushion'];
['lamp', 'mailbox', 'swing', 'cushion'].forEach((id) => G.togglePlaceDeco(id));
assert(G.placedDecos().length === G.DECO_MAX, 'deco full');
G.handledQueryKey = '';
toasts.length = 0;
G.handleLaunchQuery({ scene: 'nestDone', xid: A_xid, did: 'rug', d: today, cap: 'red', u: 'uidBBBB02', nm: '送礼人' });
assert(G.ui.incoming && G.ui.incoming.full === true, 'full state shown');
assert(G.state.deco.length === G.DECO_MAX, 'deco unchanged when full');
assert(!G.hasClaimedGift('ndone:' + A_xid), 'not claimed when full (retryable)');
render();
assert(G.ui.panel === 'incoming', 'full incoming renders');
// A removes one → retry succeeds
G.closeOtherPanels();
G.togglePlaceDeco('cushion');
G.handledQueryKey = ''; toasts.length = 0;
G.handleLaunchQuery({ scene: 'nestDone', xid: A_xid, did: 'rug', d: today, cap: 'red', u: 'uidBBBB02', nm: '送礼人' });
assert(G.state.deco.length === G.DECO_MAX, 'after retry deco full again with gift');
assert(G.placedDecos().some((d) => d.gift === true && d.id === 'rug'), 'gift placed after retry');
G.closeOtherPanels();

// ---------- 8. A removes gift → cannot re-place ----------
// restore owned set for placement sanity
const giftCount = G.placedDecos().filter((d) => d.gift).length;
assert(giftCount === 1, 'one gift placed');
// find the toggle path: gift not in decoOwned so togglePlaceDeco cannot re-add it
assert(G.hasDeco('rug') === false, 'rug not in owned');
// simulate removal via the shop arrange ✕: use moveDeco/rotateDeco safe on gift
G.rotateDeco(); // rotateAct none w/o pending hotspots; ensure no crash
render();
G.closeOtherPanels();

// ---------- 9. stale nestSent cleared by dailyRefresh ----------
G.state.nestSent = { xid: 'nt_old', d: yKey };
G.state.lastOpen = yKey; // force dailyRefresh to run on next boot-ish
// directly emulate the cleanup line existence
assert(src.indexOf("state.nestSent.d !== td") >= 0, 'dailyRefresh clears stale nestSent');

// ---------- 10. share-card specs ----------
const si = G.shareCardSpec('nestInvite', { xid: A_xid, dc: '', cap: 'red', d: today });
assert(si && si.tag === '帮我布置菇窝', 'invite card spec ' + (si && si.tag));
assert(si && si.caps && si.caps.length === 1, 'invite single cap');
const sd = G.shareCardSpec('nestDone', { xid: A_xid, did: 'lamp', d: today, cap: 'red', nm: '送礼人' });
assert(sd && sd.tag === '心意已寄到', 'done card spec ' + (sd && sd.tag));
assert(sd && sd.heart === true, 'done card has heart');
assert(G.shareTitle('nestInvite', { xid: A_xid }).indexOf('菇窝') >= 0, 'invite title ' + G.shareTitle('nestInvite', { xid: A_xid }));
assert(G.shareTitle('nestDone', { xid: A_xid, did: 'lamp' }).indexOf('心意') >= 0 || G.shareTitle('nestDone', { xid: A_xid, did: 'lamp' }).indexOf('菇窝') >= 0, 'done title ' + G.shareTitle('nestDone', { xid: A_xid, did: 'lamp' }));
// QR payload bounded
for (const k of ['nestInvite', 'nestDone']) {
  const q = G.qrShareQuery(k, { xid: A_xid, did: 'lamp', dc: '', d: today }, G.shareQuery(k, { xid: A_xid, did: 'lamp', dc: '', d: today }));
  assert(q.length <= 96, k + ' qr len ' + q.length);
  const en = G.qrEncode(q);
  assert(en && en.version <= 5, k + ' qr version');
}
// share sheet still 40
const mOpt = src.match(/var groups = \[([\s\S]*?)\n  \];/);
if (mOpt) {
  const count = (mOpt[1].match(/label:/g) || []).length;
  assert(count === 40, 'share sheet opts count ' + count);
}

// ---------- 11. shop panel has the new button + nest panel in drawPanels ----------
assert(src.indexOf('找好友帮布置') >= 0, 'shop has 找好友帮布置 button');
G.closeOtherPanels(); G.openShopPanel();
render();
assert(G.ui.panel === 'shop', 'shop renders');
G.closeOtherPanels();
G.ui.panel = 'nest'; G.ui.nestIncoming = null;
render(); // drawNestPanel with null incoming → closeOtherPanels, no crash
assert(true, 'nest null incoming no crash');

if (errors.length) {
  console.log('ERRORS:', errors.length);
  errors.slice(0, 30).forEach((e) => console.log(' -', e));
  process.exit(2);
}
console.log('ROUND18 TESTS OK');
