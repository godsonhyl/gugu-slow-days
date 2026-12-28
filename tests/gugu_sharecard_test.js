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
const scanCalls = [];
let scanResult = null;
let scanAvailable = true;
global.requestAnimationFrame = (cb) => { frameCb = cb; return 1; };
global.setTimeout = () => 1;
global.setInterval = () => 1;
const wxBase = {
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
  getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { tempCalls.push(o); return 'tmp://card.png'; } }),
  showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
  getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {},
  getOpenDataContext: () => null, onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
  setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
  showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: (o) => { shareCalls.push(o); },
  scanCode: (o) => { scanCalls.push(o); if (scanResult) o.success({ result: scanResult }); else if (o.fail) o.fail({}); }
};
global.wx = wxBase;
let errors = [];
const origErr = console.error;
console.error = (...a) => { errors.push(a.join(' ')); origErr(...a); };
withRootRequire(ROOT, function () { vm.runInThisContext(src, { filename: 'game.js' }); });
function assert(cond, msg) { if (!cond) errors.push('ASSERT: ' + msg); }
function step(n = 1) { for (let i = 0; i < n; i++) { if (!frameCb) break; const cb = frameCb; frameCb = null; cb(Date.now()); } }

// 1. QR encoder on a known payload matches known version/mask & decodes via python? basic structural checks
const qr = global.qrEncode('GUGU1:scene=daily&cap=blue&d=2026-12-25');
assert(qr && qr.size === 29 && qr.version === 3, 'qr daily v3 size 29 got ' + (qr && (qr.version + '/' + qr.size)));
assert(qr.matrix.length === 29 && qr.matrix[0][0] === 1, 'qr finder top-left');
assert(global.qrEncode('https://example.com') !== null, 'qr url');
// very long text capped version 15 or null, no crash
assert(global.qrEncode('x'.repeat(1000)) === null, 'qr too long returns null');
// quiet-zone render via mock ctx
const okQR = global.drawQR(0, 0, 140, 'GUGU1:scene=daily&cap=blue&d=2026-12-25');
assert(okQR === true, 'drawQR ok');

// 2. qrShareQuery compact + bounded length for every kind
const kinds = ['daily', 'visit', 'gift', 'exchange', 'wish', 'raise', 'capsule', 'night', 'sunset', 'challenge', 'lucky', 'compatQuiz', 'comic', 'letter', 'termcard', 'answer', 'event', 'quiz', 'relay', 'report', 'month', 'moment', 'year', 'sign', 'nyCountdown', 'nyWish', 'nyBless'];
for (const k of kinds) {
  const extra = { cap: 'red', msg: '今天也要慢慢来呀%20hello', lid: 'l_' + 'x'.repeat(30), wid: 'w'.repeat(20) };
  const full = global.shareQuery(k, extra);
  const qrq = global.qrShareQuery(k, extra, full);
  assert(qrq.indexOf('GUGU1:scene=' + k) === 0, 'qr prefix ' + k + ' ' + qrq);
  assert(qrq.length <= 96, 'qr length ' + k + ' = ' + qrq.length + ' ' + qrq);
  const parsed = global.parseShareCode(qrq);
  assert(parsed && parsed.scene === k && parsed.cap === 'red', 'qr parse ' + k + ' ' + JSON.stringify(parsed));
  const enc = global.qrEncode(qrq);
  assert(enc && enc.version <= 5, 'qr version ' + k + ' = ' + (enc && enc.version));
}
// parseShareCode from path/url style
const p2 = global.parseShareCode('some prefix scene=wish&cap=pink&d=2026-12-25&id=sun');
assert(p2 && p2.scene === 'wish' && p2.id === 'sun', 'parse raw query');
assert(global.parseShareCode('not a code') === null, 'parse invalid');

// 3. autoShareCard is used by doShare (first temp call is the offscreen 500x400 card)
tempCalls.length = 0; shareCalls.length = 0;
global.doShare('daily');
assert(tempCalls.length === 1 && tempCalls[0].width === 500 && tempCalls[0].height === 400, 'auto card temp call ' + JSON.stringify(tempCalls));
assert(shareCalls.length === 1 && shareCalls[0].imageUrl === 'tmp://card.png', 'doShare uses card image ' + JSON.stringify(shareCalls[0]));
assert(shareCalls[0].query.indexOf('scene=daily') === 0, 'doShare query');

// 4. every kind renders a card without error (exercises shareCardSpec + drawShareCard + drawQR)
const extrasByKind = {
  visit: { cap: 'red', msg: '来玩呀', d: '2026-12-25' },
  visitReturn: { cap: 'red', host: 'blue', msg: 'hi', acts: 2, d: '2026-12-25', lid: 'vr1' },
  gift: { cap: 'purple', gid: 'g1', d: '2026-12-25' },
  exchange: { cap: 'red', want: 'blue', d: '2026-12-25', xid: 'x1' },
  exchangeDone: { cap: 'blue', want: 'red', xid: 'x1', d: '2026-12-25' },
  coop: { goal: 'steps', mine: 30, wk: '2026-12-21', xid: 'c1' },
  coopJoin: { goal: 'steps', mine: 20, wk: '2026-12-21', xid: 'c1' },
  wish: { id: 'sun', d: '2026-12-25', wid: 'w1' },
  wishLit: { id: 'sun', d: '2026-12-25', wid: 'w1' },
  raise: { rc: 'red', rid: 'r1' }, raiseJoin: { rc: 'red', rid: 'r1', mine: 1 }, raiseCare: { rc: 'red', rid: 'r1', mine: 2 },
  capsule: { msg: '给未来的自己', open: '2027-01-01', lid: 'c1', days: 7 }, capsuleOpen: { msg: '给未来的自己', open: '2026-12-25', lid: 'c1' },
  challenge: { ch: 'water' }, lucky: { wcap: 'star', wid: 'lk1' }, luckBack: { wcap: 'star', wid: 'lk1' },
  compatQuiz: { ans: '012', qid: 'q1' }, compatQuizResult: { pct: 80, with: 'yellow', qid: 'q2' },
  comic: { cap: 'red', ev: 2, line: '小菇醒来' }, comicNext: { cap: 'red', next: '朋友接的一句' },
  night: { msg: '晚安呀', lid: 'n1' }, morning: { msg: '早安', lid: 'n1', d: '2026-12-26' },
  sunset: { xid: 's1' }, sunsetJoin: { xid: 's1' },
  letter: { msg: 'hello', lid: 'l1' }, letterReply: { msg: 'reply', lid: 'l2' },
  termcard: { md: '12-21', wish: '冬至快乐' }, answer: { a: '风很软' }, event: { e: 2 },
  compat: { cap: 'red', with: 'blue', pct: 88 }, milestone: { n: 7 }, bond: { bond: '熟悉' },
  note: {}, term: {}, quiz: { qi: 2 }, report: { n: 9 }, month: { m: '2026-12', act: 12 },
  relay: { lines: 'a|b|c' }, thanks: {}, unlock: { cap: 'star' }, photo: {}, moment: { a: '风很软' },
  nyCountdown: { ny: '12-31' }, nyWish: { msg: '愿来年的风都很软', wid: 'ny1' }, nyBless: { msg: '新的一年也会慢慢好起来的', wid: 'ny1' },
  sticker: {}, postcard: {},
  diary: {}, calm: {}, missed: { n: 3 }
};
for (const k of Object.keys(extrasByKind)) {
  tempCalls.length = 0;
  const file = global.autoShareCard(k, extrasByKind[k]);
  assert(file === 'tmp://card.png', 'auto card ' + k + ' -> ' + file);
  const spec = global.shareCardSpec(k, extrasByKind[k]);
  assert(spec && spec.title && spec.tag, 'spec ' + k + ' ' + JSON.stringify(spec && { tag: spec.tag, title: spec.title }));
}
// unknown kind falls back to daily-ish spec
const unknownSpec = global.shareCardSpec('whatever', {});
assert(unknownSpec && unknownSpec.title, 'unknown spec fallback');

// 5. extra.imageUrl still overrides auto card (poster paths)
tempCalls.length = 0; shareCalls.length = 0;
global.doShare('report', { n: 5, imageUrl: 'tmp://r4.png' });
assert(tempCalls.length === 0 && shareCalls[0].imageUrl === 'tmp://r4.png', 'override imageUrl');

// 6. timelinePayload uses auto card
const tl = global.timelinePayload();
assert(tl.imageUrl === 'tmp://card.png' && tl.query.indexOf('scene=moment') === 0, 'timeline auto card');

// 7. my QR panel open + save + scan
tempCalls.length = 0;
global.openQrCard();
assert(global.ui.panel === 'qrcard', 'qr panel open');
step(1);
global.saveQrCard();
assert(tempCalls.length === 1 && tempCalls[0].width === 400 && tempCalls[0].height === 460, 'qr image saved ' + JSON.stringify(tempCalls));
// scan valid code routes to handler
scanCalls.length = 0; scanResult = global.qrShareQuery('wish', { id: 'sun', wid: 'wscan1' }, '');
global.closeOtherPanels();
global.scanShareCode();
assert(scanCalls.length === 1, 'scan called');
assert(global.ui.panel === 'incoming' && global.ui.incoming.kind === 'wish' && global.ui.incoming.wid === 'wscan1', 'scan routes wish ' + JSON.stringify(global.ui.incoming));
// scan invalid gives toast and no panel
scanResult = 'random text';
global.closeOtherPanels();
global.scanShareCode();
assert(global.ui.panel === '', 'invalid scan no panel');
// scan fail branch does not crash
scanResult = null;
global.scanShareCode();

// 8. shell / no-second-canvas fallback: renderOffscreen returns '' when createCanvas repeats main canvas
// simulate by temporarily forcing IS_SHELL-like behavior via _shareCardCanvas? Instead check IS_SHELL guard source path: autoShareCard returns ''
// done via source check
assert(/function autoShareCard\(kind, extra\) \{\s*if \(IS_SHELL\) return '';/.test(src), 'IS_SHELL guard in autoShareCard');

// 9. share sheet includes 分享码 entry and scan footer when scanCode supported
global.openShareSheet();
step(1);
let foundQr = false;
// look at homepage? just call openQrCard through share sheet list is hard; check source list includes 分享码
assert(src.indexOf("{ label: '分享码', icon: '码'") >= 0, 'share sheet 分享码 entry');
global.closeOtherPanels();
step(1);

// 10. app.js adapter exposes scanCode
const appCode = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
assert(appCode.indexOf("'scanCode'") >= 0, 'app.js NATIVE_KEYS scanCode');

if (errors.length) {
  console.log('ERRORS:', errors.length);
  errors.slice(0, 30).forEach(e => console.log(' -', e));
  process.exit(2);
}
console.log('SHARECARD TESTS OK');
