const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { withRootRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
function makeCtx() {
  const noop = function () {};
  const ctx = { font: '', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, textAlign: 'left', textBaseline: 'alphabetic',
    measureText: (s) => ({ width: String(s).length * 10 }),
    createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  return new Proxy(ctx, { set(t,k,v){t[k]=v;return true;}, get(t,k){ return k in t ? t[k] : noop; } });
}
const SIZES = [[375, 812, 44, 778], [375, 667, 20, 647], [320, 568, 20, 548], [414, 896, 44, 862], [360, 640, 24, 616], [375, 724, 44, 690]];
let totalErr = 0;
let alreadyRun = false;
for (const [w, h, saTop, saBot] of SIZES) {
  const store = {};
  let frameCb = null;
  global.requestAnimationFrame = (cb) => { frameCb = cb; return 1; };
  global.setTimeout = () => 1;
  global.setInterval = () => 1;
  global.wx = {
    getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: w, windowHeight: h, safeArea: { top: saTop, bottom: saBot, left: 0, right: w } }),
    getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://card.png' }),
    showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
    getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {},
    getOpenDataContext: () => null, onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
    setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
    showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: () => {}
  };
  let errors = [];
  const origErr = console.error;
  console.error = (...a) => { errors.push(a.join(' ')); origErr(...a); };
  if (!alreadyRun) { withRootRequire(ROOT, function () { vm.runInThisContext(src, { filename: 'game.js' }); }); alreadyRun = true; }
  const G = global;
  function assert(cond, msg) { if (!cond) errors.push('ASSERT: ' + msg); }
  const today = G.todayKey();
  function step() { if (!frameCb) return; const cb = frameCb; frameCb = null; cb(Date.now()); }
  G.state.owned = [{ cap: 'blue', day: today }];
  G.state.decoOwned = ['lamp', 'windchime'];
  G.state.deco = [{ id: 'lamp', x: 0.3, y: 0.7, r: 90 }];
  const maxYInitial = G.H + G.TOP + (G.navH || 70);
  // shop panel with the new entry button + arrange mode
  G.closeOtherPanels(); G.openShopPanel(); step();
  assert(G.ui.panel === 'shop', 'shop opens');
  G.ui.shopScroll = 0;
  step();
  // nest panel received (friend's valid card)
  G.closeOtherPanels(); G.handledQueryKey = '';
  G.handleLaunchQuery({ scene: 'nestInvite', xid: 'nt_scr1', dc: 'lamp', cap: 'red', d: today, u: 'uidSS001', nm: '小小菇' });
  assert(G.ui.panel === 'nest', 'nest panel opens');
  step();
  assert(G.ui.panel === 'nest', 'nest panel renders');
  // nest panel with a gift already placed (heart badge on preview)
  G.closeOtherPanels();
  // expired variant
  const yd = new Date(); yd.setDate(yd.getDate() - 1);
  G.handledQueryKey = '';
  G.handleLaunchQuery({ scene: 'nestInvite', xid: 'nt_scr2', dc: '', cap: 'blue', d: G.todayKey(yd), u: 'uidSS001', nm: '小小菇' });
  assert(G.ui.panel === 'nest' && G.ui.nestIncoming.expired, 'expired nest panel');
  step();
  assert(G.ui.panel === 'nest', 'expired nest renders');
  G.closeOtherPanels();
  // incoming nestDone (new) with gift in deco + render home
  G.state.nestSent = { xid: 'nt_scr3', d: today };
  G.state.deco = [{ id: 'lamp', x: 0.3, y: 0.7, r: 0 }];
  G.handledQueryKey = '';
  G.handleLaunchQuery({ scene: 'nestDone', xid: 'nt_scr3', did: 'rug', d: today, cap: 'red', u: 'uidSS002', nm: '送礼人' });
  assert(G.ui.panel === 'incoming' && G.ui.incoming && G.ui.incoming.kind === 'nestDone', 'nestDone incoming');
  step();
  assert(G.ui.panel === 'incoming', 'nestDone incoming renders');
  G.closeOtherPanels();
  // full variant
  G.state.nestSent = { xid: 'nt_scr4', d: today };
  G.state.deco = [
    { id: 'lamp', x: 0.2, y: 0.6, r: 0 }, { id: 'windchime', x: 0.5, y: 0.5, r: 0 },
    { id: 'mailbox', x: 0.7, y: 0.6, r: 0 }, { id: 'swing', x: 0.4, y: 0.8, r: 0 }
  ];
  G.state.decoOwned = ['lamp', 'windchime', 'mailbox', 'swing'];
  G.state.claimedGifts = [];
  G.handledQueryKey = '';
  G.handleLaunchQuery({ scene: 'nestDone', xid: 'nt_scr4', did: 'rug', d: today, cap: 'blue', u: 'uidSS003', nm: '第三位' });
  assert(G.ui.incoming && G.ui.incoming.full === true, 'full nestDone incoming');
  step();
  assert(G.ui.panel === 'incoming', 'full nestDone renders');
  G.closeOtherPanels();
  if (errors.length) {
    console.log('SIZE', w + 'x' + h, 'ERRORS', errors.length);
    errors.slice(0, 10).forEach((e) => console.log(' -', e));
    totalErr += errors.length;
  } else {
    console.log('SIZE', w + 'x' + h, 'OK');
  }
}
if (totalErr) process.exit(2);
console.log('ROUND18 SCREENS OK');
