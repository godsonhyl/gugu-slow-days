const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { withRootRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
function makeCtx() {
  const noop = function () {};
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  return new Proxy(ctx, { set(t,k,v){t[k]=v;return true;}, get(t,k){ return k in t ? t[k] : noop; } });
}
const store = {};
let frameCb = null;
const shareCalls = [];
const tempCalls = [];
const toasts = [];
const drawImageCalls = [];
const clipCalls = [];
let chooseCb = null;
let saveFileCalls = 0;
let savedFileMap = {};
global.requestAnimationFrame = (cb) => { frameCb = cb; return 1; };
global.setTimeout = () => 1;
global.setInterval = () => 1;
global.wx = {
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
  getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { tempCalls.push(o); return 'tmp://card.png'; } }),
  showModal: () => {}, showToast: (o) => { toasts.push(o && o.title); }, showShareMenu: () => {}, createRewardedVideoAd: () => null,
  getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
  onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
  setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
  showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: (o) => { shareCalls.push(o); },
  chooseMedia: (o) => { chooseCb = o.success; },
  getFileSystemManager: () => ({
    saveFileSync: (p) => { saveFileCalls++; const t = 'wxfile://usr/gugu_saved_' + saveFileCalls + '.jpg'; savedFileMap[p] = t; return t; }
  }),
  env: { USER_DATA_PATH: 'wxfile://usr' }
};
let errors = [];
const origErr = console.error;
console.error = (...a) => { errors.push(a.join(' ')); origErr(...a); };
withRootRequire(ROOT, function () { vm.runInThisContext(src, { filename: 'game.js' }); });
function assert(cond, msg) { if (!cond) errors.push('ASSERT: ' + msg); }
function step(n = 1) { for (let i = 0; i < n; i++) { if (!frameCb) break; const cb = frameCb; frameCb = null; cb(Date.now()); } }
const today = global.todayKey();
const G = global;

// 1. DIARY_POOL / CALM_LINES tables
assert(Array.isArray(G.DIARY_POOL) && G.DIARY_POOL.length === 16, 'DIARY_POOL 16');
assert(Array.isArray(G.CALM_LINES) && G.CALM_LINES.length === 10, 'CALM_LINES 10');
for (const it of G.DIARY_POOL) assert(it.title && it.line, 'diary item fields');

// 2. diaryEntries: 8 slots, deterministic, slot fields mapped, done flag matches current hour
const es = G.diaryEntries(today);
assert(es.length === 8, 'diary 8 entries');
assert(es.every((e, i) => e.idx === i && e.h === G.SLOTS[i].h && e.scene === G.SLOTS[i].scene && e.name === G.SLOTS[i].name), 'diary slot mapping');
const es2 = G.diaryEntries(today);
assert(JSON.stringify(es) === JSON.stringify(es2), 'diary deterministic');
const hr = new Date().getHours();
assert(es.every(e => e.done === (hr >= e.h)), 'diary done flags by hour');
// DIARY_POOL membership
for (const e of es) assert(G.DIARY_POOL.some(p => p.title === e.title && p.line === e.line), 'diary item from pool ' + e.title);

// 3. diaryLatest returns last done entry (or first)
const dl = G.diaryLatest();
const lastDone = [...es].reverse().find(e => e.done) || es[0];
assert(dl && dl.title === lastDone.title, 'diaryLatest ' + (dl && dl.title));

// 4. diary share specs/title/routing
assert(G.shareTitle('diary', {}).indexOf('今天慢慢过完的一天') >= 0, 'diary shareTitle');
assert(G.shareTitle('calm', {}).indexOf('安静片刻') >= 0, 'calm shareTitle');
const dsp = G.shareCardSpec('diary', {});
assert(dsp.tag === '它的日记' && dsp.title.indexOf('慢慢过完的一天') >= 0 && dsp.sub.indexOf(dl.title) === 0, 'diary spec');
const csp = G.shareCardSpec('calm', {});
assert(csp.tag === '治愈一刻' && G.CALM_LINES.indexOf(csp.sub) >= 0 && (csp.scene === 'coffee' || csp.scene === 'meadow'), 'calm spec');
// QR payloads
for (const k of ['diary', 'calm']) {
  const q = G.qrShareQuery(k, {}, G.shareQuery(k, {}));
  assert(q.length <= 96, k + ' qr len ' + q.length);
  const en = G.qrEncode(q);
  assert(en && en.version <= 5, k + ' qr version');
}
// receiving diary / calm now lands on incoming note
for (const k of ['diary', 'calm']) {
  G.closeOtherPanels(); G.handledQueryKey = ''; G.ui.incoming = null;
  G.handleLaunchQuery({ scene: k, cap: 'red', d: today, u: 'diaryUid', nm: '日记友' });
  assert(G.ui.panel === 'incoming' && G.ui.incoming && G.ui.incoming.kind === 'note' && String(G.ui.incoming.title).length > 4, k + ' receive -> incoming');
}

// 5. diary panel open/close, scroll clamp, hotspots
G.closeOtherPanels(); G.openDiaryPanel();
assert(G.ui.panel === 'diary' && G.ui.diaryScroll === 0, 'diary panel open');
step();
assert(G.ui.panel === 'diary', 'diary renders');
const drag = (G.hotspots || []).find(h => h.fn && h.fn.length >= 5 && h.w === 327);
assert(!!drag, 'diary drag hotspot');
if (drag) {
  drag.fn(0, 0, 0, 0, -100);
  assert(G.ui.diaryScroll > 0, 'diary scroll down ' + G.ui.diaryScroll);
  drag.fn(0, 0, 0, 0, 9999);
  assert(G.ui.diaryScroll === 0, 'diary scroll clamp top');
  drag.fn(0, 0, 0, 0, -9999);
  assert(G.ui.diaryScroll <= 8 * 62, 'diary scroll clamp bottom');
}
// home timeline 它的日记 button opens panel
G.closeOtherPanels(); G.ui.tab = 'home'; step();
const dh = (G.hotspots || []).find(h => h.x === 250 && h.w === 95);
assert(!!dh, 'home diary button hotspot');
if (dh) { dh.fn(); assert(G.ui.panel === 'diary', 'home diary button opens panel'); }
G.closeOtherPanels();

// 6. share sheet entries for diary / calm
assert(src.indexOf("label: '它的日记'") >= 0 && src.indexOf("label: '治愈一刻'") >= 0, 'share sheet diary/calm entries');
const mOpt = src.match(/var groups = \[([\s\S]*?)\n  \];/);
if (mOpt) assert((mOpt[1].match(/label:/g) || []).length === 40, 'share sheet 40 entries');

// 7. photo: pick -> persist -> state without spot side effect -> cache -> draw clip
G.state.owned = [{ cap: 'red', day: today }]; G.state.active = 'red';
G.state.seenScenes = { forest: true };
G.state.photos = [];
const unBefore = G.unlockedScenes().slice().sort().join(',');
// pick with fake chooseMedia
let pickedPath = '';
G.pickLocalPhoto((p) => { pickedPath = p; });
chooseCb({ tempFiles: [{ tempFilePath: 'wxfile://tmp_abc.jpg' }] });
assert(pickedPath === 'wxfile://tmp_abc.jpg', 'pickLocalPhoto cb');
toasts.length = 0;
G.saveGuestPhoto(pickedPath);
assert(saveFileCalls === 1, 'persistPhotoFile saveFileSync called ' + saveFileCalls);
assert(G.state.photos.length === 1, 'guest photo stored');
const gp = G.state.photos[0];
assert(gp.bg && gp.bg.indexOf('gugu_saved_') >= 0, 'photo bg persisted path ' + gp.bg);
assert(gp.spot === '' && gp.spotName === '我家', 'guest photo spot empty, name 我家');
const unAfter = G.unlockedScenes().slice().sort().join(',');
assert(unAfter === unBefore, 'guest photo does not unlock scenes: ' + unBefore + ' vs ' + unAfter);
const snap = G.todaySnapshot();
assert(snap.p === '', 'snapshot p not polluted by guest photo: ' + JSON.stringify(snap.p));
assert(String(G.ui.toast || '').indexOf('做客') >= 0, 'guest photo toast: ' + G.ui.toast);
// persistPhotoFile fallback without fs → keeps original path
G.WX.getFileSystemManager = undefined;
let kept = '';
G.persistPhotoFile('wxfile://tmp_keep.jpg', (p) => { kept = p; });
assert(kept === 'wxfile://tmp_keep.jpg', 'persist fallback keeps path');
G.WX.getFileSystemManager = () => ({ saveFileSync: (p) => { saveFileCalls++; return 'wxfile://usr/gugu_saved_' + saveFileCalls + '.jpg'; } });

// lazy reload: clear cache, then render album photos
G.photoImageCache = {};
delete G.photoImageFailed[gp.bg];
// fake WX.createImage to load an 800x600 image
G.WX.createImage = function () {
  const im = { width: 0, height: 0, complete: false };
  Object.defineProperty(im, 'src', { set(v) { im._src = v; im.width = 800; im.height = 600; if (im.onload) im.onload(); }, get() { return im._src; } });
  return im;
};
// instrument drawImage via patching drawPhotoBg? Instead check photoImageReady after drawPhotoBook render.
G.closeOtherPanels(); G.ui.tab = 'album'; G.ui.albumTab = 'photos'; G.ui.panel = '';
step();
assert(G.photoImageReady(gp.bg), 'lazy reload in drawPhotoBg loaded photo');
// check clip in source
const m = src.match(/function drawPhotoBg\([\s\S]*?\n\}/)[0];
assert(/ctx\.save\(\)/.test(m) && /\brr\(x, y, w, h, 8\)/.test(m) && /ctx\.clip\(\)/.test(m) && /ctx\.restore\(\)/.test(m), 'drawPhotoBg clips rounded frame');

// 8. photo pick unavailable → toast and no callback
G.WX.chooseMedia = undefined; G.WX.chooseImage = undefined;
let cbCalled = false; G.ui.toast = '';
G.pickLocalPhoto(() => { cbCalled = true; });
assert(!cbCalled && String(G.ui.toast || '').indexOf('暂不支持') >= 0, 'pick unavailable toast: ' + G.ui.toast);
delete G.WX.chooseMedia;

// 9. emoji-free button label + app.js NATIVE_KEYS + adapter createImage/env
assert(src.indexOf('📷') < 0 && src.indexOf('相册带它来') >= 0, 'no emoji label, 相册带它来 present');
const appCode = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
for (const k of ['chooseMedia', 'chooseImage', 'getFileSystemManager']) assert(appCode.indexOf("'" + k + "'") >= 0, 'app.js NATIVE_KEYS ' + k);
assert(appCode.indexOf('o.createImage') >= 0 && appCode.indexOf('o.env') >= 0, 'app.js adapter createImage/env');

// 10. drawPhotoBg fallback for scene photo still works + old scene photo keeps spot
G.state.photos = [{ spot: 'sunset', spotName: '橘子日落', cap: 'blue', day: today }];
G.closeOtherPanels(); G.ui.tab = 'album'; G.ui.albumTab = 'photos'; step();
assert(G.unlockedScenes().indexOf('sunset') >= 0, 'scene photo still unlocks scene: ' + JSON.stringify(G.unlockedScenes()));

if (errors.length) {
  console.log('ERRORS:', errors.length);
  errors.slice(0, 30).forEach((e) => console.log(' -', e));
  process.exit(2);
}
console.log('ROUND8 TESTS OK');
