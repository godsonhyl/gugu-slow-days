const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
function run(w, h, safeTop, safeBottom) {
  function makeCtx() {
    const noop = function () {};
    const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
    ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
    return new Proxy(ctx, { set(t,k,v){t[k]=v;return true;}, get(t,k){ return k in t ? t[k] : noop; } });
  }
  const store = {}; let frameCb = null; let errs = 0;
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; }, setTimeout: () => 1, setInterval: () => 1,
    console: { error: (...a) => { errs++; }, log: () => {} },
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: w, windowHeight: h, safeArea: { top: safeTop, bottom: safeBottom, left: 0, right: w } }),
      getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://m.png' }),
      showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
      setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: () => {},
      scanCode: () => {}
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(src, g, { filename: 'game.js' });
  const today = g.todayKey();
  const out = {};
  function measure(name, setup) {
    g.ui.panel = ''; g.ui.coopIncoming = null; g.ui.sunsetIncoming = null; g.ui.raiseIncoming = null;
    setup();
    if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); }
    // only panel hotspots: full-screen blocker + everything above it (registered in panel draw)
    // measure maxY of hotspots that lie within the panel box region: simply all hotspots with x>0 or w<375 excluded blockers
    const hs = (g.hotspots || []).filter(x => !(x.x === 0 && x.y === 0 && x.w === 375) && !(x.w === 90 && (x.h === g.navH + g.BOT || x.h === 0)) && !(g.ui.panel && x.h >= g.H));
    // restrict to hotspots drawn after blocker: hotspots array order = page then panel; take those with y >= H*0.05 or buttons inside panels; we use all non-blocker and require minY >= 0 and maxY <= H+1
    const maxY = Math.max(...hs.map(x => x.y + x.h));
    const minY = Math.min(...hs.map(x => x.y));
    out[name] = { maxY: Math.round(maxY), minY: Math.round(minY), H: Math.round(g.H * 10) / 10, errs };
  }
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.state.raise = { id: 'r1', cap: 'green', mateCap: 'blue', mine: 3, mate: 2, lastMine: '', lastMate: '', bloomed: false };
  g.state.capsules = [
    { id: 'c1', msg: '给未来的自己：愿你被温柔对待，也记得慢慢来', d: today, open: '2027-01-01', cap: 'red', opened: false, friend: false },
    { id: 'c2', msg: '朋友的慢递信', d: today, open: '2026-12-20', cap: 'blue', opened: false, friend: true }
  ];
  g.state.lucky = { d: today, cap: 'star', wid: 'w1', lent: 1 };
  g.state.challengeDays = [today];
  measure('shareSheet', () => { g.ui.panel = 'share'; });
  measure('challenge', () => { g.ui.panel = 'challenge'; });
  measure('lucky', () => { g.ui.panel = 'lucky'; });
  measure('compatQuizMine', () => { g.openCompatQuiz(); });
  measure('compatQuizReady', () => { g.ui.compatQ = { phase: 'ready', idx: 0, mine: [1, 0, 2], picks: [null, null, null], friendAns: null, fcap: '', pct: 0, scored: false }; g.ui.panel = 'compatQuiz'; });
  measure('compatQuizPick', () => { g.ui.compatQ = { phase: 'pick', idx: 1, mine: [null, null, null], picks: [1, null, null], friendAns: [1, 0, 2], fcap: 'red', pct: 0, scored: false }; g.ui.panel = 'compatQuiz'; });
  measure('compatQuizResult', () => { g.ui.compatQ = { phase: 'result', idx: 0, mine: [1, 0, 2], picks: [1, 0, 2], friendAns: [1, 0, 2], fcap: 'red', pct: 100, scored: true }; g.ui.panel = 'compatQuiz'; });
  measure('comic', () => { g.ui.panel = 'comic'; g.ui.comic = g.buildComic(today); });
  measure('comicFriend', () => { g.ui.panel = 'comic'; g.ui.comic = g.buildComic(today, 'red', 1, '小菇醒来'); g.ui.comic.friendNext = '朋友接的一句'; });
  measure('titles', () => { g.ui.panel = 'titles'; g.ui.titleScroll = 0; });
  measure('night', () => { g.ui.nightMsg = '晚安呀，今天辛苦啦，明天也会是软软的一天'; g.ui.panel = 'night'; });
  measure('sunsetNormal', () => { g.ui.panel = 'sunset'; });
  measure('sunsetIncoming', () => { g.ui.sunsetIncoming = { xid: 's1', cap: 'red', joined: false, sent: false }; g.ui.panel = 'sunset'; });
  measure('raiseActive', () => { g.ui.panel = 'raise'; });
  measure('raiseNone', () => { g.state.raise = null; g.ui.panel = 'raise'; });
  measure('raiseIncoming', () => { g.ui.raiseIncoming = { rid: 'r2', cap: 'green', host: 'blue', joined: false, sent: false }; g.ui.panel = 'raise'; });
  measure('capsuleList', () => { g.ui.panel = 'capsule'; });
  measure('capsuleCompose', () => { g.ui.capsuleMsg = '写给未来的一句话，愿那时候的你一切都好'; g.ui.capsuleDaysIdx = 0; g.ui.panel = 'capsuleCompose'; });
  measure('qrcard', () => { g.ui.panel = 'qrcard'; });
  measure('posterCompat', () => { g.ui.poster = { mode: 'compat', line: '', msg: '', spotIdx: 0, cap: 'red', other: 'blue', pct: 88 }; g.ui.panel = 'poster'; });
  measure('posterComic', () => { g.ui.poster = { mode: 'comic', line: '', msg: '', spotIdx: 0, cap: 'red', comic: g.buildComic(today, 'red', 2, '小菇醒来') }; g.ui.panel = 'poster'; });
  measure('posterMonth', () => { g.ui.poster = { mode: 'month', line: '', msg: '', spotIdx: 0, cap: 'red', mk: g.monthKey() }; g.ui.panel = 'poster'; });
  measure('incomingChallenge', () => { g.ui.incoming = { kind: 'challenge', cap: 'red', ch: 'water', d: today, doneToday: false, sameDay: true }; g.ui.panel = 'incoming'; });
  measure('incomingLucky', () => { g.ui.incoming = { kind: 'lucky', cap: 'red', wcap: 'star', d: today, wid: 'w1', lent: false }; g.ui.panel = 'incoming'; });
  measure('incomingLuckBack', () => { g.ui.incoming = { kind: 'luckBack', cap: 'blue', wcap: 'star', d: today, isNew: true, luck: 2 }; g.ui.panel = 'incoming'; });
  measure('incomingCompatQuizResult', () => { g.ui.incoming = { kind: 'compatQuizResult', cap: 'red', pct: 80 }; g.ui.panel = 'incoming'; });
  measure('incomingComicNext', () => { g.ui.incoming = { kind: 'comicNext', cap: 'red', line: '朋友接的一句小剧场', d: today, isNew: true }; g.ui.panel = 'incoming'; });
  measure('incomingNight', () => { g.ui.incoming = { kind: 'night', cap: 'red', msg: '晚安呀，今天辛苦啦', lid: 'n1', replied: false }; g.ui.panel = 'incoming'; });
  measure('incomingMorning', () => { g.ui.incoming = { kind: 'morning', cap: 'blue', msg: '早安呀，新的一天慢慢来', lid: 'n1', isNew: true }; g.ui.panel = 'incoming'; });
  measure('incomingRaiseCare', () => { g.ui.incoming = { kind: 'raiseCare', cap: 'blue', rc: 'green', mine: 3, mate: 2, total: 5, bloomed: false }; g.ui.panel = 'incoming'; });
  measure('incomingSunsetJoin', () => { g.ui.incoming = { kind: 'sunsetJoin', cap: 'blue', xid: 's1' }; g.ui.panel = 'incoming'; });
  measure('incomingCapsuleOpen', () => { g.ui.incoming = { kind: 'capsuleOpen', cap: 'red', msg: '写给未来的自己：愿你被温柔对待', open: '2026-12-25' }; g.ui.panel = 'incoming'; });
  measure('home', () => { g.ui.panel = ''; g.ui.tab = 'home'; });
  measure('blind', () => { g.ui.panel = ''; g.ui.tab = 'blind'; });
  return out;
}
const screens = [[320,568,20,568],[360,640,24,640],[375,667,20,667],[375,812,44,778],[390,844,47,810],[414,896,44,862]];
let bad = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  for (const k of Object.keys(r)) {
    const v = r[k];
    if (!(v.maxY <= v.H + 1 && v.minY >= -1 && v.errs === 0)) { bad++; console.log('BAD', w + 'x' + h, k, JSON.stringify(v)); }
  }
}
console.log(bad ? 'FAILED ' + bad : 'ROUND5 SCREENS OK');
process.exit(bad ? 2 : 0);
