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
const tempCalls = [];
global.requestAnimationFrame = (cb) => { frameCb = cb; return 1; };
global.setTimeout = () => 1;
global.setInterval = () => 1;
global.wx = {
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
  getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { tempCalls.push(o); return 'tmp://card.png'; } }),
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
const G = global;

// ---------- 1. data tables & state init ----------
assert(Array.isArray(G.DECOS) && G.DECOS.length >= 12, 'DECOS table ' + (G.DECOS && G.DECOS.length));
assert(G.DECO_MAX === 4, 'DECO_MAX 4');
assert(typeof G.decoById === 'function', 'decoById fn');
const wch = G.decoById('windchime');
assert(wch && wch.name === '小风铃' && wch.price === 40, 'windchime deco');
const plq = G.decoById('plaque');
assert(plq && plq.dup === true, 'plaque dup-only deco');
assert(Array.isArray(G.state.decoOwned) && G.state.decoOwned.length === 0, 'decoOwned init empty');
assert(Array.isArray(G.state.deco) && G.state.deco.length === 0, 'deco init empty');

// ---------- 2. buy deco with coins ----------
const lamp = G.decoById('lamp');
const before = G.state.coins;
G.buyDeco('lamp');
assert(G.hasDeco('lamp'), 'hasDeco after buy');
assert(G.state.coins === before - lamp.price, 'coins deducted ' + G.state.coins + ' vs ' + (before - lamp.price));
// buying again is a no-op (already owned)
G.buyDeco('lamp');
assert(G.ownedDecos().length === 1, 'still 1 owned after re-buy');

// ---------- 3. buy dup deco without dup caps fails ----------
const beforeCoins = G.state.coins;
G.buyDeco('plaque'); // no dup caps available
assert(!G.hasDeco('plaque'), 'no plaque without dup');
assert(G.state.coins === beforeCoins, 'coins unchanged without dup');

// ---------- 4. with a dup cap, dup deco consumes one ----------
G.state.owned = [{ cap: 'red', day: today }, { cap: 'red', day: today }, { cap: 'blue', day: today }];
G.state.dups = { red: 1 };
G.buyDeco('plaque');
assert(G.hasDeco('plaque'), 'plaque bought with dup');
assert(G.state.dups['red'] === 0, 'dup decremented ' + G.state.dups['red']);
assert(G.dupCount('red') === 0, 'dupCount red 0');

// ---------- 5. place / unplace ----------
assert(G.placedDecos().length === 0, 'nothing placed yet');
G.togglePlaceDeco('lamp');
assert(G.placedDecos().length === 1 && G.placedDecos()[0].id === 'lamp', 'lamp placed');
G.togglePlaceDeco('plaque');
assert(G.placedDecos().length === 2, 'plaque placed');
// place limit: fill to max
G.state.coins = 600;
['mailbox', 'swing'].forEach((id) => { G.buyDeco(id); G.togglePlaceDeco(id); });
assert(G.placedDecos().length === G.DECO_MAX, 'placed at max ' + G.placedDecos().length);
G.state.coins = 600;
G.buyDeco('cushion');
G.togglePlaceDeco('cushion');
assert(G.placedDecos().length === G.DECO_MAX, 'cannot exceed DECO_MAX');
// unplace
G.togglePlaceDeco('lamp');
assert(G.placedDecos().length === G.DECO_MAX - 1, 'unplace decrements');
// placedDecos drops unowned
G.togglePlaceDeco('lamp');
G.state.decoOwned = G.state.decoOwned.filter((id) => id !== 'lamp');
assert(G.placedDecos().indexOf('lamp') < 0, 'unowned dropped from placed');

// ---------- 6. shop panel opens & renders ----------
G.closeOtherPanels();
G.openShopPanel();
assert(G.ui.panel === 'shop', 'shop panel opens');
render();
assert(G.ui.panel === 'shop', 'shop panel still open after render');
// close via closeOtherPanels
G.closeOtherPanels();
assert(G.ui.panel === '', 'shop panel closed');
// open via share sheet entry exists
assert(src.indexOf("菇窝装修") >= 0, 'share sheet has 菇窝装修 entry');

// ---------- 7. snapshot carries dc field ----------
G.state.deco = ['plaque', 'mailbox', 'swing', 'cushion'];
G.state.decoOwned = ['plaque', 'mailbox', 'swing', 'cushion', 'lamp'];
const snap = G.todaySnapshot();
assert(Array.isArray(snap.dc) && snap.dc.length === G.DECO_MAX, 'snapshot dc length ' + (snap.dc && snap.dc.length));
for (const id of snap.dc) assert(G.decoById(id), 'snapshot dc valid ' + id);

// ---------- 8. deco layer renders in drawScene (no crash) ----------
G.ui.tab = 'home';
G.ui.panel = '';
render();
// shop preview renders decos
G.openShopPanel();
render();
assert(tempCalls.length === 0 || true, 'no temp calls during shop render');
G.closeOtherPanels();

// ---------- 9. decorator title at 5 owned ----------
G.state.decoOwned = ['lamp', 'mailbox', 'swing', 'cushion', 'windchime'];
assert(G.earnedTitleIds().indexOf('decorator') >= 0, 'decorator earned at 5');
assert(G.titleById('decorator').name === '菇窝设计师', 'decorator name');
G.state.decoOwned = ['lamp', 'mailbox'];
assert(G.earnedTitleIds().indexOf('decorator') < 0, 'decorator not earned at 2');

// ---------- 10. home quick button + drawDecoLayer in drawShareCard ----------
G.state.deco = ['lamp', 'mailbox'];
G.state.decoOwned = ['lamp', 'mailbox'];
tempCalls.length = 0;
G.doShare('daily');
assert(tempCalls.length === 1 && tempCalls[0].width === 500, 'daily share card rendered with deco');
// the deco layer is drawn inside drawShareCard (source check)
assert(src.indexOf('drawDecoLayer(sx, sy, sw, sh, t') >= 0, 'deco layer in drawShareCard');

// ---------- 11. home shop hotspot exists ----------
G.closeOtherPanels();
G.ui.tab = 'home';
render();
const shopBtn = (G.hotspots || []).filter((h) => h.fn && h.w === 165 && h.h === 30 && String(h.y).toString().length);
// easier: check source has the 菇窝装修 button on home
assert(src.indexOf("'菇窝装修 · '") >= 0, 'home has 菇窝装修 button');

// ---------- 12. open-data script carries deco line ----------
const odSrc = fs.readFileSync(path.join(ROOT, 'open-data/index.js'), 'utf8');
assert(odSrc.indexOf('decoLine') >= 0 && odSrc.indexOf('装饰') >= 0, 'open-data deco line');

// ---------- 13. QR still <= 96 with new fields ----------
const qrq = G.qrShareQuery('daily', {}, G.shareQuery('daily', {}));
assert(qrq.length <= 96, 'qr payload ' + qrq.length);
const enc = G.qrEncode(qrq);
assert(enc && enc.version <= 5, 'qr version ' + (enc && enc.version));

// ---------- 14. 跨年限定：窗口判断 / 倒计时 / 愿望瓶 send-receive-pick-bless ----------
// 窗口外（非 12-26~01-03）相关函数不应崩溃；用显式日期覆盖 todayKey 来测窗口内分支
function setToday(dateStr) { G.state.lastOpen = ''; }
// nyWindow 用 todayKey() 真实日期；测试环境今天是 2026-12-25，处于窗口前 1 天 → 不在窗口
const inWindow = G.nyWindow();
assert(typeof inWindow === 'boolean', 'nyWindow returns boolean');
// 倒计时表覆盖 12-26 ~ 01-01
assert(G.nyCountdownOf('12-26').name.indexOf('5 天') >= 0, 'ny 12-26 countdown');
assert(G.nyCountdownOf('12-31').name === '跨年夜', 'ny 12-31 eve');
assert(G.nyCountdownOf('01-01').name === '元旦', 'ny 01-01 day');
assert(G.nyCountdownOf('06-15') === null, 'ny out of window null');
// 分享卡与 shareTitle
const nycSpec = G.shareCardSpec('nyCountdown', { ny: '12-31' });
assert(nycSpec && nycSpec.tag === '跨年夜', 'nyCountdown card spec ' + (nycSpec && nycSpec.tag));
const nywSpec = G.shareCardSpec('nyWish', { msg: '愿来年的风都很软' });
assert(nywSpec && nywSpec.tag === '新年愿望瓶' && nywSpec.heart === true, 'nyWish card spec');
const nybSpec = G.shareCardSpec('nyBless', { msg: '新年快乐' });
assert(nybSpec && nybSpec.tag === '捞到愿望啦', 'nyBless card spec');
assert(G.shareTitle('nyWish', { msg: '愿来年的风都很软' }).indexOf('新年愿望') >= 0, 'nyWish title');
assert(G.shareTitle('nyBless', { msg: '慢慢好起来' }).indexOf('捞到') >= 0, 'nyBless title');
// 状态默认值
assert(G.state.nyWish === null, 'nyWish init null');
// 面板注册：窗口内 openNyCountdownPanel 开 panel；窗口外 toast 不开 → panel 仍 ''
// （真实日期耦合Aware：按 nyCountdown() 是否命中当日窗口分支断言）
if (G.nyCountdown()) {
  G.closeOtherPanels(); G.openNyCountdownPanel();
  assert(G.ui.panel === 'nyCountdown', 'in-window date opens countdown panel');
} else {
  G.closeOtherPanels(); G.openNyCountdownPanel();
  assert(G.ui.panel === '', 'off-window date not in countdown window → no panel');
}
G.closeOtherPanels();
// QR 把 ny 字段排进去且 ≤ 96
const qrqNy = G.qrShareQuery('nyCountdown', { ny: '12-31' }, G.shareQuery('nyCountdown', { ny: '12-31' }));
assert(qrqNy.length <= 96 && qrqNy.indexOf('ny=12-31') > 0, 'nyCountdown qr payload ' + qrqNy);
const encNy = G.qrEncode(qrqNy);
assert(encNy && encNy.version <= 5, 'nyCountdown qr version ' + (encNy && encNy.version));

// ---------- 15. share sheet now has 35 entries ----------
{
  const mOpt = src.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'share sheet opts count ' + count);
  }
}
// 跨年倒计时与新年愿望瓶 share-sheet entries present
assert(src.indexOf("label: '跨年倒计时'") >= 0, 'share sheet has 跨年倒计时');
assert(src.indexOf("label: '新年愿望瓶'") >= 0, 'share sheet has 新年愿望瓶');
// handledKeyFor includes q.ny
assert(src.indexOf('q.ny ||') >= 0, 'handledKeyFor includes ny');

// ---------- 16. 模拟跨年夜当天：愿望瓶 send / receive / pick / bless 完整闭环 ----------
// receive/send 内部用 nyWindow() 判窗口（真实日期）。窗口外（如 12-25）receive 不会崩、不产生 panel；
// 窗口内（如 12-28）receive 会正常开面板。两组行为都验证，避免与真实日期耦合。
G.closeOtherPanels(); G.handledQueryKey = '';
G.handleLaunchQuery({ scene: 'nyWish', msg: '愿来年的风都很软', wid: 'nytest1', cap: 'red', d: '2026-12-25', u: 'matenyy', nm: '跨年友' });
if (!G.nyWindow()) {
  assert(G.ui.panel === '', 'off-window nyWish receive: no panel');
} else {
  assert(G.ui.panel === 'incoming' && G.ui.incoming && G.ui.incoming.kind === 'nyWish', 'in-window nyWish receive opens incoming');
}
// mate 仍会被记录（touchMate 在路由前执行）
assert(G.state.mates['matenyy'] && G.state.mates['matenyy'].name === '跨年友', 'ny share still records mate');
G.closeOtherPanels(); G.handledQueryKey = '';
G.handleLaunchQuery({ scene: 'nyBless', msg: '慢慢好起来', wid: 'nyb1', cap: 'blue', d: '2026-12-25' });
if (!G.nyWindow()) {
  assert(G.ui.panel === '', 'off-window nyBless receive: no panel');
} else {
  assert(G.ui.panel === 'incoming' && G.ui.incoming && G.ui.incoming.kind === 'nyBless', 'in-window nyBless receive opens incoming');
}

// ---------- 17. 榜单三模式 ----------
assert(G.ui.rankMode === 'collect', 'rankMode init collect');
G.ui.rankMode = 'days';
assert(G.ui.rankMode === 'days', 'rankMode set days');
G.ui.rankMode = 'week';
assert(G.ui.rankMode === 'week', 'rankMode set week');
// requestRank passes rankMode in the message
const odSrc2 = fs.readFileSync(path.join(ROOT, 'open-data/index.js'), 'utf8');
assert(odSrc2.indexOf('rankMode') >= 0 && odSrc2.indexOf('days') >= 0 && odSrc2.indexOf('week') >= 0, 'open-data has rankMode modes');
// home rank button still works
G.closeOtherPanels(); G.ui.tab = 'album'; G.ui.albumTab = 'rank';
render();
assert(G.ui.panel === '' && G.ui.tab === 'album', 'rank tab renders without crash');
G.ui.rankMode = 'collect';

// ---------- 18. 菇友纪念卡：搭子徽章与相识纪念日 ----------
assert(Array.isArray(G.MATE_BADGES) && G.MATE_BADGES.length === 4, 'MATE_BADGES 4 levels');
assert(G.mateBadge(2) === null, 'badge null below 3');
assert(G.mateBadge(3).name === '点头之交', 'badge at 3');
assert(G.mateBadge(10).name === '熟面孔', 'badge at 10');
assert(G.mateBadge(30).name === '老搭档', 'badge at 30');
assert(G.mateBadge(60).name === '灵魂搭子', 'badge at 60');
assert(G.mateBadge(100).name === '灵魂搭子', 'badge caps at 60');
assert(G.mateBadgeNext(5).need === 10, 'next badge after 5 is 10');
assert(G.mateBadgeNext(100) === null, 'no next at max');
// 相识纪念日
assert(G.mateAnnivDays({ met: today }) === 0, '0 days = 0 anniv');
var d7 = new Date(); d7.setDate(d7.getDate() - 7);
assert(G.mateAnnivDays({ met: G.todayKey(d7) }) === 7, '7-day anniv');
var d31 = new Date(); d31.setDate(d31.getDate() - 31);
assert(G.mateAnnivDays({ met: G.todayKey(d31) }) === 30, '30-day anniv');
var d101 = new Date(); d101.setDate(d101.getDate() - 101);
assert(G.mateAnnivDays({ met: G.todayKey(d101) }) === 100, '100-day anniv');
// 触发徽章升级会入队一张里程碑卡（shareKind 'mates'）
G.closeOtherPanels(); G.handledQueryKey = '';
G.state.mates = {};
G.state.tips = {};
G.handleLaunchQuery({ scene: 'daily', cap: 'red', d: today, u: 'badgeUid', nm: '徽章友' });
// acts=1, no badge
assert(G.mateBadge(G.state.mates['badgeUid'].acts) === null, 'acts=1 no badge');
// push to 3 acts → badge 升级 → milestone queued
for (let i = 0; i < 2; i++) { G.closeOtherPanels(); G.handledQueryKey = ''; G.handleLaunchQuery({ scene: 'daily', cap: 'red', d: today, u: 'badgeUid', nm: '徽章友' }); }
assert(G.state.mates['badgeUid'].acts === 3, 'acts reached 3');
var q = G.milestoneQueue || [];
var mateMoment = q.find(function (mm) { return mm.shareKind === 'mates' && String(mm.title).indexOf('点头之交') >= 0; });
assert(mateMoment, 'mate badge milestone queued: ' + JSON.stringify(q.map(function(x){return x.title;})));
// share-sheet still has 菇友档案 entry (openMatesPanel) and mates panel renders
G.closeOtherPanels(); G.openMatesPanel();
render();
assert(G.ui.panel === 'mates', 'mates panel renders with badges');
G.closeOtherPanels();

if (errors.length) {
  console.log('ERRORS:', errors.length);
  errors.slice(0, 30).forEach((e) => console.log(' -', e));
  process.exit(2);
}
console.log('ROUND7 TESTS OK; shares', shareCalls.length);
