// Round-11 test suite: 日常天气系统（晴/多云/小雨/雾，日期哈希 + 场景氛围联动）
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { withRootRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const texts = [];
function makeCtx() {
  const noop = function () {};
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  ctx.fillText = (s) => texts.push(String(s));
  return new Proxy(ctx, { set(t,k,v){t[k]=v;return true;}, get(t,k){ return k in t ? t[k] : noop; } });
}
const store = {};
let frameCb = null;
global.requestAnimationFrame = (cb) => { frameCb = cb; return 1; };
global.setTimeout = () => 1;
global.setInterval = () => 1;
global.wx = {
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
  getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://card.png' }),
  showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
  getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
  onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
  setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
  showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: () => {}
};
let errors = [];
const origErr = console.error;
console.error = (...a) => { errors.push(a.join(' ')); origErr(...a); };
withRootRequire(ROOT, function () { vm.runInThisContext(src, { filename: 'game.js' }); });
function assert(cond, msg) { if (!cond) errors.push('ASSERT: ' + msg); }
function step(n) { n = n || 1; for (let i = 0; i < n; i++) { if (!frameCb) break; const cb = frameCb; frameCb = null; cb(Date.now()); } }
const G = global;
const today = G.todayKey();

// ---------- 1. WEATHER 数据表 ----------
assert(Array.isArray(G.WEATHER) && G.WEATHER.length === 4, 'WEATHER 4 entries');
const wkeys = G.WEATHER.map(w => w.k);
assert(wkeys.indexOf('sunny') >= 0 && wkeys.indexOf('cloud') >= 0 && wkeys.indexOf('rain') >= 0 && wkeys.indexOf('fog') >= 0, 'WEATHER keys');
for (const w of G.WEATHER) {
  assert(typeof w.g === 'string' && w.g.length > 0, 'WEATHER g ' + JSON.stringify(w));
  assert(typeof w.name === 'string' && w.name.length > 0, 'WEATHER name ' + JSON.stringify(w));
  assert(typeof w.line === 'string' && w.line.length > 0, 'WEATHER line ' + JSON.stringify(w));
}

// ---------- 2. weatherOf 确定性 + 返回对象 ----------
const w1 = G.weatherOf(today);
const w1b = G.weatherOf(today);
assert(w1 === w1b, 'weatherOf same day same object (deterministic)');
assert(w1 && w1.k && w1.g && w1.name && w1.line, 'weatherOf returns full entry ' + JSON.stringify(w1));
assert(JSON.stringify(w1) === JSON.stringify(G.weatherOf(today)), 'weatherOf JSON deterministic');
// 不同 query 字符串但同一天应当一致
assert(G.weatherOf('2026-12-25').k === G.weatherOf('2026-12-25').k, 'weatherOf stable across calls');

// ---------- 3. todayWeather === weatherOf(todayKey) ----------
assert(G.todayWeather() === G.weatherOf(G.todayKey()), 'todayWeather equals weatherOf(today)');

// ---------- 4. 连续 365 天分布：每种天气至少 20 次 ----------
const cnt = { sunny: 0, cloud: 0, rain: 0, fog: 0 };
for (let i = 0; i < 365; i++) {
  const d = new Date(2026, 0, 1 + i);
  const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  cnt[G.weatherOf(k).k]++;
}
for (const k of ['sunny','cloud','rain','fog']) {
  assert(cnt[k] >= 20, 'weather ' + k + ' count >= 20 (got ' + cnt[k] + ')');
}
assert(cnt.sunny > cnt.fog, 'sunny > fog');
assert(cnt.sunny > cnt.cloud, 'sunny > cloud');
assert(cnt.cloud > cnt.rain, 'cloud > rain (approx)');
assert(cnt.rain > cnt.fog, 'rain > fog');
console.log('365-day distribution: ' + JSON.stringify(cnt));

// ---------- 5. drawWeatherFx 4 种天气逐帧渲染不报错 ----------
for (const w of G.WEATHER) {
  try { G.drawWeatherFx(w, 16, 84, 343, 260, 1.3); }
  catch (e) { errors.push('drawWeatherFx ' + w.k + ': ' + e.stack); }
}
// 任意尺寸都能画（分享卡尺寸 444x162）
for (const w of G.WEATHER) {
  try { G.drawWeatherFx(w, 0, 0, 444, 162, 3.1); }
  catch (e) { errors.push('drawWeatherFx small ' + w.k + ': ' + e.stack); }
}

// ---------- 6. 通过打补丁强制 drawScene 在 4 种天气下逐帧渲染不报错 ----------
G.state.owned = [{ cap: 'red', day: today }]; G.state.active = 'red';
const scenes = ['morning','coffee','meadow','kitchen','forest','sunset','seaside','night','rainy','market','desk'];
for (const w of G.WEATHER) {
  const orig = G.weatherOf;
  G.weatherOf = function () { return w; };
  G.todayWeather = function () { return w; };
  for (const sc of scenes) {
    try { G.drawScene(16, 84, 343, 260, sc, 1.3); }
    catch (e) { errors.push('drawScene ' + sc + ' weather ' + w.k + ': ' + e.stack); }
  }
  G.weatherOf = orig;
  G.todayWeather = function () { return orig(G.todayKey()); };
}

// ---------- 7. 首页 4 种天气逐帧渲染：不报错、tab 正常 ----------
G.ui.tab = 'home'; G.ui.panel = '';
for (const w of G.WEATHER) {
  const orig = G.weatherOf;
  G.weatherOf = function () { return w; };
  G.todayWeather = function () { return w; };
  texts.length = 0;
  step(1);
  assert(G.ui.tab === 'home', 'home tab stable weather ' + w.k);
  // 天气牌文字应出现在首页（g + name）
  const wtTxt = w.g + ' ' + w.name;
  assert(texts.indexOf(wtTxt) >= 0, 'home shows weather pill ' + wtTxt + ' in ' + w.k + ' | got ' + texts.slice(0, 25).join('|'));
  G.weatherOf = orig;
  G.todayWeather = function () { return orig(G.todayKey()); };
}

// ---------- 8. 其他 tab 不受天气影响 ----------
for (const tab of ['blind','notes','album']) {
  G.ui.tab = tab; G.ui.panel = '';
  for (const w of G.WEATHER) {
    const orig = G.weatherOf;
    G.weatherOf = function () { return w; };
    G.todayWeather = function () { return w; };
    step(1);
    assert(G.ui.tab === tab, 'tab ' + tab + ' stable weather ' + w.k);
    G.weatherOf = orig;
    G.todayWeather = function () { return orig(G.todayKey()); };
  }
}

// ---------- 9. 小雨天彩蛋：无道具小菇会撑伞 ----------
// 找一个无道具的场景（meadow: si 非整3 且非 rare 且无未读信）
G.state.owned = [{ cap: 'red', day: today }]; G.state.active = 'red'; G.state.dailyStats = {}; G.state.letters = [];
let eggScene = null, eggSi = -1;
for (let si = 0; si < 8; si++) {
  const sl = G.SLOTS[si];
  if (sl.scene !== 'kitchen' && sl.scene !== 'coffee' && sl.scene !== 'forest' && sl.scene !== 'night') {
    eggScene = sl.scene; eggSi = si; break;
  }
}
assert(eggScene !== null, 'found non-prop scene');
if (eggScene) {
  const rainW = G.WEATHER.find(w => w.k === 'rain');
  const orig = G.weatherOf;
  G.weatherOf = function () { return rainW; };
  G.todayWeather = function () { return rainW; };
  G.ui.tab = 'home'; G.ui.panel = '';
  G.ui.slotOverride = eggSi;
  step(1); // 不抛错即可
  assert(G.ui.tab === 'home', 'rain umbrella egg renders ok');
  G.weatherOf = orig;
  G.todayWeather = function () { return orig(G.todayKey()); };
  G.ui.slotOverride = -1;
}

// ---------- 10. 未改动范围 sanity：shareQuery/shareCardSpec 仍正常 ----------
const sq = G.shareQuery('daily', {});
assert(sq.indexOf('scene=daily') === 0, 'shareQuery still daily');
const spec = G.shareCardSpec('daily', {});
assert(spec && spec.scene && Array.isArray(spec.caps), 'shareCardSpec daily still works');

console.log(errors.length ? ('ROUND11 TESTS FAILED ' + errors.length + '\n' + errors.join('\n')) : 'ROUND11 TESTS OK');
process.exit(errors.length ? 2 : 0);
