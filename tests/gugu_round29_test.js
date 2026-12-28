// Round-29: 天气收藏册 —— 和小菇一起遇过的天气收进小册子（自动收集、随缘、低打扰、无奖励）
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const srcText = src;

function makeCtx() {
  const noop = function () {};
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  return new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
}

let bad = 0;
function assert(cond, msg) { if (!cond) { bad++; console.log('FAIL:', msg); } }

function boot(opts) {
  const store = (opts && opts.store) || {};
  let frameCb = null;
  let errs = 0;
  const th = { start: [], move: [], end: [] };
  const shareCalls = [];
  const tempCalls = [];
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
      getStorageSync: (k) => store[k],
      setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { tempCalls.push(o || {}); return 'tmp://card.png'; } }),
      showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: (fn) => { th.start.push(fn); }, onTouchMove: (fn) => { th.move.push(fn); }, onTouchEnd: (fn) => { th.end.push(fn); },
      setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: (o) => { shareCalls.push(o); },
      vibrateShort: () => {}, createWebAudioContext: () => null
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(srcText, g, { filename: 'game.js' });
  function stepFrame() { if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); } }
  function fire(arr, ev) { arr.forEach(function (f) { f(ev); }); }
  return { g, th, stepFrame, fire, errs: () => errs, shareCalls, tempCalls, store };
}

// ---------- 1. weatherById / weatherSeenCount ----------
{
  const h = boot();
  const g = h.g;
  for (const w of g.WEATHER) {
    const r = g.weatherById(w.k);
    assert(r && r.k === w.k, 'T1 weatherById ' + w.k + ' ok, got ' + JSON.stringify(r));
  }
  assert(g.weatherById('nonsense').k === g.WEATHER[0].k, 'T1 weatherById unknown -> first');
  // boot 时 dailyRefresh 已收集今天的天气，清空后再测 count
  g.state.weatherSeen = {};
  assert(g.weatherSeenCount() === 0, 'T1 weatherSeenCount 0 after clear, got ' + g.weatherSeenCount());
  g.state.weatherSeen = { sunny: { d: '2026-12-01', n: 3 }, cloud: { d: '2026-12-02', n: 1 } };
  assert(g.weatherSeenCount() === 2, 'T1 weatherSeenCount 2, got ' + g.weatherSeenCount());
}

// ---------- 2. dailyRefresh 落库 + 同天重复不重计 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  const wk = g.weatherOf(today).k;
  // 模拟昨天打开，今天回来（触发翻新分支）
  g.state.lastOpen = g.addDays(today, -1);
  g.state.tips = {};
  g.milestoneQueue.length = 0;
  g.dailyRefresh();
  assert(g.state.weatherSeen && g.state.weatherSeen[wk], 'T2 weatherSeen has today key ' + wk + ', got ' + JSON.stringify(g.state.weatherSeen));
  assert(g.state.weatherSeen[wk].d === today, 'T2 weatherSeen d = today');
  assert(g.state.weatherSeen[wk].n === 1, 'T2 weatherSeen n = 1 first time, got ' + g.state.weatherSeen[wk].n);
  // 同一天再调 dailyRefresh：lastOpen 已是 today，不进翻新分支，n 不变
  g.dailyRefresh();
  assert(g.state.weatherSeen[wk].n === 1, 'T2 weatherSeen n still 1 same day, got ' + g.state.weatherSeen[wk].n);
  // 第二天（不同天气）回看：同一 wk 在不同日累计 +1（模拟昨天已遇过同款：d 改昨天再 dailyRefresh）
  g.state.weatherSeen[wk].d = g.addDays(today, -1);
  g.state.lastOpen = g.addDays(today, -1);
  g.state.tips = {};
  g.dailyRefresh();
  assert(g.state.weatherSeen[wk].n === 2, 'T2 weatherSeen n = 2 after second distinct day, got ' + g.state.weatherSeen[wk].n);
  // d 保持「第一次」语义：归一化/dailyRefresh 不覆盖已有首次日期（_wbRow.d 只在空时兜底）
  assert(g.state.weatherSeen[wk].d === g.addDays(today, -1), 'T2 weatherSeen d keeps first-seen date, got ' + g.state.weatherSeen[wk].d);
}

// ---------- 3. 集齐四款一次性里程碑（一辈子一次） ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  // 直接伪造三款已见，剩一款由 dailyRefresh 补上
  const wk = g.weatherOf(today).k;
  const all = g.WEATHER.map(w => w.k);
  g.state.weatherSeen = {};
  for (const k of all) if (k !== wk) g.state.weatherSeen[k] = { d: g.addDays(today, -2), n: 1 };
  g.state.lastOpen = g.addDays(today, -1);
  g.state.tips = {};
  g.milestoneQueue.length = 0;
  g.dailyRefresh();
  // 集齐后 pushMoment 一次（shareKind 'calm'）
  const calmQ = g.milestoneQueue.filter(m => m.shareKind === 'calm');
  assert(calmQ.length === 1 && calmQ[0].title.indexOf('四种天气') >= 0, 'T3 weather milestone queued once, got ' + JSON.stringify(g.milestoneQueue.map(m => m.title)));
  // 第二次不再弹（tipOnce 'weatherAll' 一辈子一次）
  g.milestoneQueue.length = 0;
  g.state.lastOpen = g.addDays(today, -1);
  g.dailyRefresh();
  const calmQ2 = g.milestoneQueue.filter(m => m.shareKind === 'calm');
  assert(calmQ2.length === 0, 'T3 weather milestone not repeated, got ' + calmQ2.length);
}

// ---------- 4. 归一化：坏存档不崩，非法 key/坏 d/n 被清 ----------
{
  const store = {};
  const h0 = boot({ store });
  const g0 = h0.g;
  g0.state.weatherSeen = 'garbage';
  g0.save();
  const h = boot({ store: h0.store });
  const g = h.g;
  assert(g.state.weatherSeen && typeof g.state.weatherSeen === 'object', 'T4 garbage weatherSeen normalized to object, got ' + JSON.stringify(g.state.weatherSeen));
  assert(h.errs() === 0, 'T4 garbage load no error');
}
{
  const store = {};
  const h0 = boot({ store });
  const g0 = h0.g;
  g0.state.weatherSeen = {
    sunny: { d: '2026-12-01', n: 3 },      // 合法
    cloud: { d: '', n: 1 },                // 坏 d（空）-> 删
    rain: { d: '2026-12-03', n: -2 },      // 坏 n -> 用默认 1
    fog: { d: '2026-12-04', n: 5 },        // 合法
    bogus: { d: '2026-12-05', n: 1 },      // 非法 key -> 删
    num: 42                                // 非对象值 -> 删
  };
  g0.save();
  const h = boot({ store: h0.store });
  const g = h.g;
  const ws = g.state.weatherSeen;
  assert(ws.sunny && ws.sunny.n === 3, 'T4 sunny kept');
  assert(!ws.cloud, 'T4 cloud with empty d dropped');
  assert(ws.rain && ws.rain.n === 1, 'T4 rain bad n defaulted to 1, got ' + JSON.stringify(ws.rain));
  assert(ws.fog && ws.fog.n === 5, 'T4 fog kept');
  assert(!ws.bogus, 'T4 bogus key dropped');
  assert(!ws.num, 'T4 non-object value dropped');
  assert(g.weatherSeenCount() === 3, 'T4 weatherSeenCount 3 after normalize, got ' + g.weatherSeenCount());
}

// ---------- 5. 面板开合 + 渲染无错 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.closeOtherPanels();
  g.openWeatherBookPanel();
  assert(g.ui.panel === 'weatherBook', 'T5 openWeatherBookPanel sets panel, got ' + g.ui.panel);
  h.stepFrame();
  assert(h.errs() === 0, 'T5 weatherBook panel renders without error');
  g.closeOtherPanels();
  assert(g.ui.panel === '', 'T5 closeOtherPanels clears panel');
}

// ---------- 6. 首页天气牌热点存在，tap 后开面板 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.ui.tab = 'home';
  h.stepFrame();
  assert(h.errs() === 0, 'T6 home renders without error');
  // 天气牌热点：宽为 wtW（clamp(.,40,60)）, 高 24, y=cardY+12
  const wtHots = (g.hotspots || []).filter(function (x) {
    return x && x.w >= 40 && x.w <= 60 && x.h === 24 && x.fn;
  });
  assert(wtHots.length >= 1, 'T6 weather pill hotspot present, got ' + wtHots.length);
  if (wtHots.length) {
    g.closeOtherPanels();
    wtHots[0].fn();
    assert(g.ui.panel === 'weatherBook', 'T6 weather pill tap opens weatherBook, got ' + g.ui.panel);
  }
}

// ---------- 7. doShare('weather') 分享卡 + title + QR ≤96 ----------
{
  const h = boot();
  const g = h.g;
  g.state.owned = [{ cap: 'red', day: g.todayKey() }];
  g.state.active = 'red';
  const wk = g.todayWeather().k;
  g.state.weatherSeen = {}; g.state.weatherSeen[wk] = { d: g.todayKey(), n: 4 };
  h.tempCalls.length = 0; h.shareCalls.length = 0;
  g.doShare('weather', { k: wk, n: 4 });
  assert(h.shareCalls.length === 1, 'T7 doShare called once');
  const s = h.shareCalls[0];
  assert(s.query.indexOf('scene=weather') === 0, 'T7 share query scene=weather, got ' + s.query);
  assert(s.query.indexOf('k=' + wk) > 0, 'T7 share query k present');
  assert(s.query.indexOf('n=4') > 0, 'T7 share query n present');
  assert(s.title.indexOf('遇过') >= 0, 'T7 share title: ' + s.title);
  assert(h.tempCalls.length === 1 && h.tempCalls[0].width === 500, 'T7 auto share card 500x400');
  const spec = g.shareCardSpec('weather', { k: wk, n: 4 });
  assert(spec && spec.tag === '天气收藏', 'T7 shareCardSpec tag, got ' + (spec && spec.tag));
  // QR ≤96
  const qrq = g.qrShareQuery('weather', { k: wk, n: 4 }, g.shareQuery('weather', { k: wk, n: 4 }));
  assert(typeof qrq === 'string' && qrq.length <= 96, 'T7 qr payload <=96, got ' + qrq.length + ' ' + qrq);
  const enc = g.qrEncode(qrq);
  assert(enc && enc.version <= 5, 'T7 qr version <= 5, got ' + (enc && enc.version));
  // friendSceneHint 含天气名
  const hint = g.friendSceneHint('weather', 'red', { k: wk });
  assert(hint && hint.title && hint.title.indexOf(g.weatherById(wk).name) >= 0, 'T7 friendSceneHint contains weather name: ' + JSON.stringify(hint));
}

// ---------- 8. handledKeyFor 含 q.k ----------
{
  const h = boot();
  const g = h.g;
  const a = g.handledKeyFor({ scene: 'weather', k: 'sunny', d: '2026-12-28', n: '3' });
  const b = g.handledKeyFor({ scene: 'weather', k: 'rain', d: '2026-12-28', n: '3' });
  assert(a !== b, 'T8 handledKeyFor distinguishes k, got a=' + a + ' b=' + b);
}

// ---------- 9. 晒一晒 groups 仍 40 ----------
{
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T9 share sheet opts count 40, got ' + count);
  }
}

// ---------- 10. walk/touch/bubble/彩蛋 回归不挂 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.ui.tab = 'home';
  for (let i = 0; i < 12; i++) h.stepFrame();
  assert(h.errs() === 0, 'T10 home 12 frames no error');
  // 模拟走位状态推进
  if (typeof g.walkAdvance === 'function') g.walkAdvance(Date.now() / 1000, 2, 'happy', 'sunny');
  h.stepFrame();
  assert(h.errs() === 0, 'T10 walkAdvance no error');
  // 模拟 easterFx 衰减
  if (typeof g.ui !== 'undefined') {
    g.ui.easterFx = { pose: 'roll', t: 1.0 };
    h.stepFrame();
    h.stepFrame();
    assert(h.errs() === 0, 'T10 easterFx decay no error');
  }
}

// ---------- 11. 面板全收/半收两态渲染 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  // 半收
  g.state.weatherSeen = { sunny: { d: today, n: 2 } };
  g.openWeatherBookPanel();
  h.stepFrame();
  assert(h.errs() === 0, 'T11 half-collected panel renders');
  // 全收
  const all = g.WEATHER.map(w => w.k);
  g.state.weatherSeen = {};
  for (const k of all) g.state.weatherSeen[k] = { d: g.addDays(today, -1), n: 2 };
  g.openWeatherBookPanel();
  h.stepFrame();
  assert(h.errs() === 0, 'T11 fully-collected panel renders');
  g.closeOtherPanels();
}

console.log(bad ? 'ROUND29 TESTS FAILED ' + bad : 'ROUND29 TESTS OK');
process.exit(bad ? 2 : 0);
