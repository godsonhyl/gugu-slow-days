// Headless smoke test for gugu-slow-days game.js using a mocked wx + canvas
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { withRootRequire } = require('./loader');

const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');

function makeCtx() {
  const noop = function () {};
  const ctx = {
    measureText: function (s) { return { width: String(s).length * 10 }; },
    createLinearGradient: function () { return { addColorStop: noop }; },
    createRadialGradient: function () { return { addColorStop: noop }; },
    createPattern: function () { return {}; }
  };
  const names = ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'];
  names.forEach(n => { ctx[n] = noop; });
  return new Proxy(ctx, {
    set(t, k, v) { t[k] = v; return true; },
    get(t, k) { if (k in t) return t[k]; return noop; }
  });
}

const store = {};
let frameCb = null;
const shareCalls = [];
const toastLog = [];
const modalQueue = [];

global.requestAnimationFrame = function (cb) { frameCb = cb; return 1; };
global.setTimeout = function (cb) { return 1; };
global.setInterval = function () { return 1; };

global.wx = {
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
  getStorageSync: (k) => store[k],
  setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  createCanvas: () => {
    const ctx = makeCtx();
    return {
      width: 0, height: 0,
      getContext: () => ctx,
      toTempFilePathSync: () => 'tmp://poster.png'
    };
  },
  showModal: (opts) => {
    toastLog.push('modal:' + opts.title);
    modalQueue.push(opts);
  },
  showToast: () => {},
  showShareMenu: () => {},
  createRewardedVideoAd: () => null,
  getLaunchOptionsSync: () => ({ query: {} }),
  onShow: (fn) => { global.__onShow = fn; },
  getOpenDataContext: () => null,
  onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
  setUserCloudStorage: (o) => { if (o.success) o.success(); },
  saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
  showShareImageMenu: () => {},
  shareAppMessage: (opts) => { shareCalls.push(opts); }
};

// capture console errors
let errors = [];
const origErr = console.error;
console.error = (...a) => { errors.push(a.join(' ')); origErr(...a); };

try {
  withRootRequire(ROOT, function () { vm.runInThisContext(src, { filename: 'game.js' }); });
} catch (e) {
  console.error('BOOT FAIL', e.stack);
  process.exit(1);
}

// game.js declares `var`s in global scope of this context; they become properties of global
function step(n = 1) {
  for (let i = 0; i < n; i++) {
    if (!frameCb) break;
    const cb = frameCb; frameCb = null;
    global.last = (global.last || Date.now()) - 50; // make dt
    cb(Date.now());
  }
}

function callHotByName() {}
function tapAllHotspots() {
  const hs = global.hotspots || [];
  // call a copy list since fns may push new hotspots? hotspots reset each frame
  const list = hs.slice();
  let count = 0;
  for (const h of list) {
    if (typeof h.fn === 'function' && h.fn.length < 5) {
      try { h.fn(); count++; } catch (e) { errors.push('hot:', e.stack); }
    }
  }
  return count;
}

let steps = 0;
// Run 5 frames per tab
const tabs = ['home', 'blind', 'notes', 'album'];
for (const t of tabs) {
  global.ui.tab = t;
  global.ui.panel = '';
  step(2);
  if (t === 'album') {
    for (const at of ['caps', 'scenes', 'photos', 'terms', 'rank']) {
      global.ui.albumTab = at;
      global.ui.panel = '';
      step(1);
    }
  }
}

// exercise panels directly
const panelOpeners = ['share', 'compat', 'relay', 'quiz', 'gift', 'visit', 'visitCompose', 'poster', 'report', 'answered', 'incoming', 'milestone', 'mail', 'letter', 'letterCompose', 'wall', 'termcard', 'tasks', 'exchange', 'coop', 'wish', 'challenge', 'lucky', 'compatQuiz', 'comic', 'titles', 'night', 'sunset', 'raise', 'capsule', 'capsuleCompose', 'qrcard'];
for (const p of panelOpeners) {
  global.ui.panel = p;
  global.ui.poster = { mode: p === 'poster' ? 'postcard' : 'sticker', line: 'x', msg: 'y', spotIdx: 0, cap: 'blue', ownedIdx: 0 };
  global.ui.milestone = { title: 't', line: 'l', cap: 'blue', shareKind: 'daily', shareExtra: {} };
  global.ui.compat = { mine: 'red', other: 'blue' };
  global.ui.quiz = { qi: 0, pick: -1, result: '' };
  global.ui.giftPayload = { cap: 'red', gid: 'g1', day: global.todayKey(), claimed: false, result: '' };
  global.ui.incoming = { kind: 'answer', cap: 'red', a: 'hello', d: global.todayKey(), title: 't' };
  if (!(global.state.letters && global.state.letters.length)) global.state.letters = [{ id: 'lt1', cap: 'red', msg: 'hello', d: global.todayKey(), read: false, reply: '' }];
  global.ui.letterId = global.state.letters[0].id;
  global.ui.letterMsg = 'hi';
  if (p === 'exchange') global.ui.exchange = { offer: 'red', want: 'blue', incoming: false, result: '', done: false, receiptSent: false, xid: 'x1' };
  global.ui.coopIncoming = p === 'coop' ? { goal: global.coopGoal().id, wk: global.weekKey(), xid: 'x1', friendProgress: 5, host: 'red', expired: false, done: false, sent: false, result: '' } : null;
  if (p === 'visit' && !global.currentGuest()) global.state.guest = { cap: 'red', d: global.todayKey(), msg: 'hi', prop: '小台灯', acts: {}, returned: false };
  if (p === 'compatQuiz' && !global.ui.compatQ) global.ui.compatQ = { phase: 'mine', idx: 0, mine: [null, null, null], picks: [null, null, null], friendAns: null, fcap: '', pct: 0, scored: false };
  if (p === 'comic' && !global.ui.comic) global.ui.comic = global.buildComic(global.todayKey());
  if (p === 'night') global.ui.nightMsg = '晚安呀';
  if (p === 'sunset' && !global.ui.sunsetIncoming) global.ui.sunsetIncoming = { xid: 'ss1', cap: 'red', joined: false, sent: false };
  if (p === 'raise' && !global.state.raise) global.state.raise = { id: 'rid1', cap: 'green', mateCap: 'red', mine: 2, mate: 1, lastMine: '', lastMate: '', bloomed: false };
  if (p === 'capsule') global.state.capsules = global.state.capsules || [{ id: 'cp1', msg: '给未来的自己', d: global.todayKey(), open: '2026-12-25', cap: 'red', opened: false, friend: false }];
  if (p === 'capsuleCompose') { global.ui.capsuleMsg = '写给未来'; global.ui.capsuleDaysIdx = 0; }
  try { step(1); } catch (e) { errors.push('panel ' + p + ':' + e.stack); }
  try {
    const hs = global.hotspots || [];
    hs.slice().forEach(h => { if (h.fn.length < 5) { try { h.fn(); } catch (e) { errors.push('panel hot ' + p + ':' + e.stack); } } });
  } catch (e) { errors.push('panel hot loop ' + p + ':' + e.stack); }
}

// launch query variants
const queries = [
  { scene: 'unlock', cap: 'red', d: '2026-12-25' },
  { scene: 'gift', cap: 'purple', gid: 'gabc', d: '2026-12-25' },
  { scene: 'visit', cap: 'green', msg: 'hi', d: '2026-12-25' },
  { scene: 'answer', cap: 'blue', a: 'hello%20world', d: '2026-12-25' },
  { scene: 'compat', cap: 'yellow', d: '2026-12-25' },
  { scene: 'relay', cap: 'blue', lines: 'a|b|c', d: '2026-12-25' },
  { scene: 'quiz', cap: 'blue', qi: '3', d: '2026-12-25' },
  { scene: 'event', cap: 'red', e: '2', d: '2026-12-25' },
  { scene: 'milestone', cap: 'red', n: '7', d: '2026-12-25' },
  { scene: 'photo', cap: 'red', d: '2026-12-25' },
  { scene: 'report', cap: 'red', n: '5', d: '2026-12-25' },
  { scene: 'term', cap: 'red', d: '2026-12-25' },
  { scene: 'sticker', cap: 'red', d: '2026-12-25' },
  { scene: 'letter', cap: 'green', msg: 'hello%20letter', d: '2026-12-25', lid: 'lq1' },
  { scene: 'letterReply', cap: 'pink', msg: 'reply%20hi', d: '2026-12-25', lid: 'lq2' },
  { scene: 'termcard', cap: 'red', md: '02-04', wish: 'hello%20wish', d: '2026-12-25' },
  { scene: 'visitReturn', cap: 'red', host: 'blue', msg: 'hi', acts: '2', d: '2026-12-25', lid: 'vr1' },
  { scene: 'exchange', cap: 'red', want: 'blue', d: '2026-12-25', xid: 'xq1' },
  { scene: 'exchangeDone', cap: 'blue', want: 'red', d: '2026-12-25', xid: 'xq2' },
  { scene: 'coop', cap: 'red', goal: 'steps', mine: '30', wk: '2026-12-21', xid: 'cq1' },
  { scene: 'coopJoin', cap: 'blue', goal: 'steps', mine: '20', wk: '2026-12-21', xid: 'cq2' },
  { scene: 'wish', cap: 'red', id: 'sun', d: '2026-12-25', wid: 'wq1' },
  { scene: 'wishLit', cap: 'blue', id: 'sun', d: '2026-12-25', wid: 'wq2' },
  { scene: 'challenge', cap: 'red', ch: 'water', d: '2026-12-25' },
  { scene: 'lucky', cap: 'red', wcap: 'star', d: '2026-12-25', wid: 'lq1' },
  { scene: 'luckBack', cap: 'blue', wcap: 'star', d: '2026-12-25', wid: 'lq1' },
  { scene: 'compatQuiz', cap: 'red', ans: '012', d: '2026-12-25', qid: 'cqq1' },
  { scene: 'compatQuizResult', cap: 'blue', pct: '80', d: '2026-12-25' },
  { scene: 'comic', cap: 'red', ev: '2', line: 'hello', d: '2026-12-25' },
  { scene: 'comicNext', cap: 'red', next: 'next!', d: '2026-12-25', xid: 'cnq1' },
  { scene: 'night', cap: 'red', msg: 'goodnight', d: '2026-12-25', lid: 'ntq1' },
  { scene: 'morning', cap: 'blue', msg: 'morning', d: '2026-12-26', lid: 'ntq1' },
  { scene: 'sunset', cap: 'red', xid: 'ssq1', d: '2026-12-25' },
  { scene: 'sunsetJoin', cap: 'blue', xid: 'ssq1', d: '2026-12-25' },
  { scene: 'raise', cap: 'red', rc: 'green', rid: 'rsq1', d: '2026-12-25' },
  { scene: 'raiseJoin', cap: 'blue', rc: 'green', rid: 'rsq1', mine: '1', d: '2026-12-25' },
  { scene: 'raiseCare', cap: 'blue', rc: 'green', rid: 'rsq1', mine: '2', d: '2026-12-25' },
  { scene: 'capsule', cap: 'red', msg: 'future', open: '2027-01-01', lid: 'cpq1', d: '2026-12-25' },
  { scene: 'capsuleOpen', cap: 'red', msg: 'opened', open: '2026-12-25', lid: 'cpq2', d: '2026-12-25' },
  { scene: 'month', cap: 'red', m: '2026-12', act: '5', d: '2026-12-25' }
];
for (const q of queries) {
  try { global.handleLaunchQuery(q); } catch (e) { errors.push('query ' + q.scene + ':' + e.stack); }
  try { step(2); } catch (e) { errors.push('frame after query ' + q.scene + ':' + e.stack); }
}

// draw / note / photo / claim flows
try {
  global.state.coins = 200;
  global.doDraw(true);
  global.ui.boxTimer = 0; step(2);
  global.ui.boxPhase = 'reveal';
  global.doDraw(false); global.ui.boxTimer = 0; step(2);
  global.postNote('午饭吃了什么'); step(1);
  global.ui.pendingReply = 0.01; step(3);
} catch (e) { errors.push('flow:' + e.stack); }

// weekly report
try {
  const r = global.weeklyReport();
  if (typeof r.total !== 'number') errors.push('weekly bad');
} catch (e) { errors.push('weekly:' + e.stack); }

if (errors.length) {
  console.log('ERRORS:', errors.length);
  errors.slice(0, 20).forEach(e => console.log(' -', e.split('\n').slice(0, 3).join(' | ')));
  process.exit(2);
} else {
  console.log('ALL OK; shares:', shareCalls.length, 'toasts/modals:', toastLog.length);
  console.log('sample share:', JSON.stringify(shareCalls[shareCalls.length - 1]));
}
