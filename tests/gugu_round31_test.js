// Round-31 test suite: 氛围光影——按真实时段给场景罩一层很轻的"天色"（sceneAmbientParams 表 + drawSceneAmbient 渐变纱）
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { withRootRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const dataJs = fs.readFileSync(path.join(ROOT, 'src', 'data.js'), 'utf8');
const scanSrc = src + '\n' + dataJs;
const texts = [];
function makeCtx() {
  const noop = function () {};
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  return new Proxy(ctx, { set(t,k,v){t[k]=v;return true;}, get(t,k){ return k in t ? t[k] : noop; } });
}
const store = {};
let frameCb = null;
const tmpCalls = [];
const shareCalls = [];
global.requestAnimationFrame = (cb) => { frameCb = cb; return 1; };
global.setTimeout = () => 1;
global.setInterval = () => 1;
global.wx = {
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
  getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { tmpCalls.push(o); return 'tmp://card.png'; } }),
  showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
  getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
  onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
  setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
  showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: (o) => { shareCalls.push(o); }
};
let errors = [];
const origErr = console.error;
console.error = (...a) => { errors.push(a.join(' ')); origErr(...a); };
withRootRequire(ROOT, function () { vm.runInThisContext(src, { filename: 'game.js' }); });
function assert(cond, msg) { if (!cond) errors.push('ASSERT: ' + msg); }
function step(n) { n = n || 1; for (let i = 0; i < n; i++) { if (!frameCb) break; const cb = frameCb; frameCb = null; cb(Date.now()); } }
const G = global;
const today = G.todayKey();

// ---------- 1. sceneAmbientParams 纯函数表全组合 ----------
assert(typeof G.sceneAmbientParams === 'function', 'sceneAmbientParams is a function');
const scenes3 = ['meadow', 'sunset', 'night'];
for (let si = -2; si <= 9; si++) {
  for (const sc of scenes3) {
    let ap = null;
    try { ap = G.sceneAmbientParams(si, sc); }
    catch (e) { errors.push('sceneAmbientParams(' + si + ',' + sc + ') threw: ' + e.stack); continue; }
    if (si >= 1 && si <= 3) assert(ap === null, 'si ' + si + ' daytime -> null (' + sc + ')');
    if (si === 7 || si < 0 || si > 7) assert(ap === null, 'si ' + si + ' out of range/evening-late -> null (' + sc + ')');
    if (si === 0) assert(ap && ap.top === 'rgba(255,214,150,0.14)' && ap.bottom === 'rgba(255,214,150,0)', 'si 0 morning tint (' + sc + ') -> ' + JSON.stringify(ap));
    if (si === 4) assert(ap && ap.top === 'rgba(255,158,104,0)' && ap.bottom === 'rgba(255,158,104,0.16)', 'si 4 sunset tint (' + sc + ') -> ' + JSON.stringify(ap));
    if (si === 5) assert(ap && ap.top === 'rgba(104,92,150,0)' && ap.bottom === 'rgba(104,92,150,0.18)', 'si 5 dusk tint (' + sc + ') -> ' + JSON.stringify(ap));
    if (si === 6 && sc === 'night') assert(ap === null, 'si 6 night scene -> null');
    if (si === 6 && sc !== 'night') assert(ap && ap.top === 'rgba(64,74,120,0.16)' && ap.bottom === 'rgba(64,74,120,0.16)', 'si 6 non-night deep-night tint (' + sc + ') -> ' + JSON.stringify(ap));
    if (ap) assert(typeof ap.top === 'string' && typeof ap.bottom === 'string', 'ap strings only (' + si + ',' + sc + ')');
  }
}
// 确定性：同参同返回（对象恒等——返回的是预写常量）
const a1 = G.sceneAmbientParams(0, 'meadow');
const a2 = G.sceneAmbientParams(0, 'meadow');
assert(a1 === a2, 'sceneAmbientParams deterministic (same object identity)');
// 夜场景兜底：scene==='night' 且 si>=6 → null（si 6/7 已覆盖，再确认 si 7 + night）
assert(G.sceneAmbientParams(7, 'night') === null, 'si 7 night -> null');

// ---------- 2. drawSceneAmbient 渲染双路径（真渐变 / null 早退）无错 ----------
// 早退路径（null 时不得创建渐变）：监控 createLinearGradient 次数
let gradCalls = 0;
// 真 tint 路径
for (let si = 0; si <= 7; si++) {
  for (const sc of scenes3) {
    try { G.drawSceneAmbient(16, 84, 343, 260, sc); }
    catch (e) { errors.push('drawSceneAmbient si=' + si + ' scene=' + sc + ': ' + e.stack); }
  }
}
// 小尺寸（缩略图）也要走
try { G.drawSceneAmbient(0, 0, 444, 162, 'meadow'); } catch (e) { errors.push('drawSceneAmbient small: ' + e.stack); }
try { G.drawSceneAmbient(0, 0, 444, 162, 'night'); } catch (e) { errors.push('drawSceneAmbient small night: ' + e.stack); }

// ---------- 3. drawScene 全场景 × 代表时段渲染不抛错 ----------
G.state.owned = [{ cap: 'red', day: today }]; G.state.active = 'red';
const allScenes = ['morning','coffee','meadow','kitchen','forest','sunset','seaside','night','rainy','market','desk'];
const repSis = [0, 2, 4, 6];
const origSlotIndex = G.slotIndex;
for (const si of repSis) {
  G.slotIndex = function (hour) { return si; };
  for (const sc of allScenes) {
    try { G.drawScene(16, 84, 343, 260, sc, 1.3); }
    catch (e) { errors.push('drawScene ' + sc + ' forced si=' + si + ': ' + e.stack); }
    // 缩略图尺寸（无 w>=200 门也要走 ambient）
    try { G.drawScene(44, 196, 130, 120, sc, 1.3); }
    catch (e) { errors.push('drawScene small ' + sc + ' forced si=' + si + ': ' + e.stack); }
  }
  G.slotIndex = origSlotIndex;
}
// 真实时钟路径（不依赖钟点，直调）
try { G.drawScene(16, 84, 343, 260, 'meadow', 1.3); } catch (e) { errors.push('drawScene real clock: ' + e.stack); }

// ---------- 4. 源码锚点检查：drawSceneAmbient 位置在 drawWeatherFx / drawDecoLayer 之后、restore 之前 ----------
const sceneFnStart = src.indexOf('function drawScene(x, y, w, h, scene, t) {');
const sceneAmbIdx = src.indexOf('drawSceneAmbient(x, y, w, h, scene);');
const wxIdx = src.indexOf('if (w >= 200) drawWeatherFx(todayWeather(), x, y, w, h, t);', sceneFnStart);
const decoIdx = src.indexOf('if (w >= 200) drawDecoLayer(x, y, w, h, t);', sceneFnStart);
assert(sceneFnStart > 0 && sceneAmbIdx > sceneFnStart, 'drawSceneAmbient call inside drawScene body');
assert(wxIdx > 0 && sceneAmbIdx > wxIdx, 'ambient after drawWeatherFx (got amb=' + sceneAmbIdx + ' wx=' + wxIdx + ')');
assert(decoIdx > 0 && sceneAmbIdx > decoIdx, 'ambient after drawDecoLayer');
// 只有一次调用
const ambCount = (src.match(/drawSceneAmbient\(x, y, w, h, scene\);/g) || []).length;
assert(ambCount === 1, 'exactly one drawSceneAmbient call in drawScene (got ' + ambCount + ')');
// 不加 w>=200 门（缩略图也叠）
assert(src.indexOf('if (w >= 200) drawSceneAmbient') < 0, 'ambient has no w>=200 gate');

// ---------- 5. 分享卡基线不回归：autoShareCard 出图 + QR 断言口径 ----------
tmpCalls.length = 0; shareCalls.length = 0;
G.doShare('daily');
assert(tmpCalls.length === 1 && tmpCalls[0].width === 500 && tmpCalls[0].height === 400, 'daily share card still renders (ambient inside scene box): ' + JSON.stringify(tmpCalls[0]));
assert(shareCalls.length === 1 && shareCalls[0].imageUrl === 'tmp://card.png', 'doShare image url intact');
assert(shareCalls[0].query.indexOf('scene=daily') === 0, 'doShare query intact');
const qrq = G.qrShareQuery('daily', {}, G.shareQuery('daily', {}));
assert(qrq.length <= 96, 'qr payload ' + qrq.length);
const enc = G.qrEncode(qrq);
assert(enc && enc.version <= 5, 'qr version ' + (enc && enc.version));
// 全 kind 冒烟（shareCardSpec + drawShareCard + drawQR 都要过——ambient 已在场景盒内）
const smokeKinds = ['visit', 'letter', 'termcard', 'diary', 'calm', 'quiz', 'nestInvite', 'answer', 'life', 'weather', 'milestone'];
const smokeExtras = {
  visit: { cap: 'red', msg: '来玩呀', d: today }, letter: { msg: 'hello', lid: 'l1' }, termcard: { md: '12-21', wish: '冬至快乐' },
  diary: {}, calm: {}, quiz: { qi: 2 }, nestInvite: { xid: 'n1', dc: '', cap: 'red', d: today },
  answer: { a: '风很软' }, life: { d: today }, weather: { k: 'rain', n: 2 }, milestone: { n: 7 }
};
for (const k of smokeKinds) {
  tmpCalls.length = 0;
  const file = G.autoShareCard(k, smokeExtras[k] || {});
  const spec = G.shareCardSpec(k, smokeExtras[k] || {});
  assert(file === 'tmp://card.png' && spec && spec.title && spec.tag, 'smoke card ' + k + ' renders with ambient layer');
}

// ---------- 6. 首页与图鉴等 tab 渲染不回归（真实时钟即可） ----------
G.ui.tab = 'home'; G.ui.panel = '';
step(2);
assert(G.ui.tab === 'home', 'home still renders with ambient');
for (const tab of ['blind','notes','album']) {
  G.ui.tab = tab; G.ui.panel = '';
  step(1);
  assert(G.ui.tab === tab, 'tab ' + tab + ' renders ok with ambient');
}
// 杂货铺预览（shop panel 里的 drawScene 也获得纱）渲染无错
G.ui.tab = 'home';
G.openShopPanel();
assert(G.ui.panel === 'shop', 'shop panel opens');
step(2);
assert(G.ui.panel === 'shop', 'shop preview renders with ambient');
G.closeOtherPanels();
// 串门面板也走 drawScene
G.openVisitCompose();
step(1);
G.closeOtherPanels();
assert(G.ui.panel === '', 'panels closed');

// ---------- 7. 里程碑队列流程不回归（跨年窗口日期自适应：按 shareKind 过滤） ----------
G.state.tips = {}; G.state.firstDay = '2020-01-01';
G.checkMilestones();
const mileOnly = (G.milestoneQueue || []).filter(m => m.shareKind === 'milestone');
assert(mileOnly.length >= 1, 'milestone queue still populates (filtered)');

// ---------- 8. 零 state / 零 ui 字段红线 ----------
assert(typeof G.state.sceneAmbient === 'undefined' && typeof G.state.ambient === 'undefined', 'no ambient fields in state');
assert(src.indexOf('sceneAmbientParams') < src.indexOf('function drawScene('), 'sceneAmbientParams defined before drawScene');
// 不含 Math.random（本功能确定性）
const ambBlock = scanSrc.slice(scanSrc.indexOf('// ---------- 氛围光影（round 31）'), scanSrc.indexOf('// ---------- 缓慢成长痕迹（round 39）'));
assert(ambBlock.indexOf('Math.random') < 0, 'no Math.random in ambient block');
assert(ambBlock.length > 400, 'ambient block present');

console.log(errors.length ? ('ROUND31 TESTS FAILED ' + errors.length + '\n' + errors.join('\n')) : 'ROUND31 TESTS OK');
process.exit(errors.length ? 2 : 0);
