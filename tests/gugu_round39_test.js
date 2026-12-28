// Round-39: 缓慢成长痕迹（伞盖斑点/纹路随相伴天数 + 季节）回归
// 断言：CAP_GROWTH_MARKS 4 档递增且落在伞盖范围 / CAP_SEASON_FLECK 4 项 /
//       capGrowthTier 真值表 / wearOpts 返回 growth+season 且 extra 可覆盖 /
//       drawMushroom growth 0..3 × season undefined/0..3 无报错 + 记录 ctx 次数（growth3 > growth0，未传 == growth0）/
//       首页 tier0 vs tier3 渲染无错 / 分享卡 500 + QR ≤96 版本 ≤5 / 晒一晒 39 无新 kind /
//       todaySnapshot + 存档无 growth/season 字段 / 无 Math.random / 无 let/const/=> / 200 帧+面板无错。
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const _dataJs = fs.readFileSync(path.join(ROOT, "src", "data.js"), "utf8");
const srcText = src + "\n" + _dataJs; // 拆分后表在 src/data.js，扫描用拼接源

function makeCtx(opts) {
  const noop = function () {};
  const counts = { ellipse: 0, arc: 0 };
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  if (opts && opts.count) {
    ctx.ellipse = function () { counts.ellipse++; };
    ctx.arc = function () { counts.arc++; };
  }
  const p = new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
  if (opts && opts.count) p.__counts = null; // proxy 拦截读，下面用单独方式取
  return p;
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

// ---------- T1 表 ----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.CAP_GROWTH_MARKS) && g.CAP_GROWTH_MARKS.length === 4, 'T1 CAP_GROWTH_MARKS 4 tiers, got ' + (g.CAP_GROWTH_MARKS && g.CAP_GROWTH_MARKS.length));
  const lens = g.CAP_GROWTH_MARKS.map(a => a.length);
  assert(lens[0] === 0 && lens[1] >= 1 && lens[1] < lens[2] && lens[2] < lens[3], 'T1 tier counts strictly increasing: ' + JSON.stringify(lens));
  assert(lens[1] === 2 && lens[2] === 4 && lens[3] === 6, 'T1 tier counts 0/2/4/6, got ' + JSON.stringify(lens));
  let allIn = true, allValid = true;
  for (let t = 0; t < 4; t++) {
    for (const m of g.CAP_GROWTH_MARKS[t]) {
      if (!Array.isArray(m) || m.length !== 5) { allValid = false; continue; }
      const x = m[0], y = m[1], rx = m[2], ry = m[3], a = m[4];
      if (typeof x !== 'number' || typeof y !== 'number' || !(rx > 0) || !(ry > 0) || !(a > 0 && a <= 1)) allValid = false;
      // 伞盖大致 x∈[-50,50], y∈[-74,-10]（留 2px 边）
      if (x < -50 || x > 50 || y < -74 || y > -10) allIn = false;
      if (rx > 8 || ry > 8) allIn = false;
    }
  }
  assert(allValid, 'T1 all mark tuples valid [x,y,rx,ry,alpha]');
  assert(allIn, 'T1 all marks within cap bounds x[-50,50] y[-74,-10]');
  assert(Array.isArray(g.CAP_SEASON_FLECK) && g.CAP_SEASON_FLECK.length === 4, 'T1 CAP_SEASON_FLECK 4 entries');
  for (let i = 0; i < 4; i++) {
    const f = g.CAP_SEASON_FLECK[i];
    assert(f && typeof f.x === 'number' && typeof f.y === 'number' && typeof f.r === 'number' && f.r >= 1.6 && f.r <= 3 && typeof f.color === 'string' && f.color.length > 0, 'T1 fleck ' + i + ' valid ' + JSON.stringify(f));
    assert(f.x >= -50 && f.x <= 50 && f.y >= -74 && f.y <= -10, 'T1 fleck ' + i + ' in cap bounds');
  }
}

// ---------- T2 capGrowthTier + wearOpts ----------
{
  const h = boot();
  const g = h.g;
  assert(typeof g.capGrowthTier === 'function', 'T2 capGrowthTier exists');
  assert(g.capGrowthTier(0) === 0 && g.capGrowthTier(1) === 0 && g.capGrowthTier(6) === 0, 'T2 <7 days tier 0');
  assert(g.capGrowthTier(7) === 1 && g.capGrowthTier(29) === 1, 'T2 7..29 tier 1');
  assert(g.capGrowthTier(30) === 2 && g.capGrowthTier(99) === 2, 'T2 30..99 tier 2');
  assert(g.capGrowthTier(100) === 3 && g.capGrowthTier(365) === 3, 'T2 >=100 tier 3');
  assert(g.capGrowthTier('x') === 0 && g.capGrowthTier(-5) === 0 && g.capGrowthTier(NaN) === 0 && g.capGrowthTier(null) === 0, 'T2 non-number/negative → 0');
  // 无参取 daysTogether
  g.state.firstDay = g.todayKey();
  assert(g.capGrowthTier() === 0, 'T2 no-arg fresh = 0, got ' + g.capGrowthTier());
  g.state.firstDay = g.addDays(g.todayKey(), -120);
  assert(g.capGrowthTier() === 3, 'T2 no-arg 120d = 3, got ' + g.capGrowthTier());
  // wearOpts
  const w = g.wearOpts({});
  assert(w.growth === g.capGrowthTier(), 'T2 wearOpts growth matches capGrowthTier(), got ' + w.growth);
  assert(w.season === g.seasonOfMonth(new Date().getMonth() + 1), 'T2 wearOpts season matches current season, got ' + w.season);
  assert(w.grow !== undefined && w.scarf !== undefined && w.bow !== undefined, 'T2 wearOpts existing fields intact');
  const w2 = g.wearOpts({ growth: 0, season: 1 });
  assert(w2.growth === 0 && w2.season === 1, 'T2 extra can override growth/season');
}

// ---------- T3 drawMushroom 直接调用 + 记录 ctx 次数 ----------
{
  const h = boot();
  const g = h.g;
  const cap = g.capById('red');
  // 全部组合无报错
  let threw = null;
  for (let gr = 0; gr <= 3; gr++) {
    for (let se = -1; se <= 3; se++) {
      const o = { mood: 'happy', growth: gr };
      if (se >= 0) o.season = se;
      try { g.drawMushroom(187, 300, 1, cap, 1.3, o); } catch (e) { threw = 'growth ' + gr + ' season ' + se + ': ' + e.message; }
    }
  }
  assert(!threw, 'T3 drawMushroom growth 0..3 × season all ok ' + threw);
  // 记录 ctx 次数：未传 growth vs growth 0 vs growth 3
  function countCalls(opts) {
    const counts = { ellipse: 0, arc: 0 };
    const noop = function () {};
    const cc = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
    ['beginPath','moveTo','lineTo','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect','ellipse','arc'].forEach(n => cc[n] = noop);
    cc.ellipse = function () { counts.ellipse++; };
    cc.arc = function () { counts.arc++; };
    const prev = g.ctx;
    g.ctx = new Proxy(cc, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
    try { g.drawMushroom(187, 300, 1, cap, 1.3, opts); } catch (e) { threw = e.message; }
    g.ctx = prev;
    return counts;
  }
  const cNone = countCalls({ mood: 'happy' });
  const c0 = countCalls({ mood: 'happy', growth: 0 });
  const c1 = countCalls({ mood: 'happy', growth: 1 });
  const c2 = countCalls({ mood: 'happy', growth: 2 });
  const c3 = countCalls({ mood: 'happy', growth: 3 });
  assert(cNone.ellipse === c0.ellipse && cNone.arc === c0.arc, 'T3 no growth === growth 0 (ellipse ' + cNone.ellipse + '/' + c0.ellipse + ', arc ' + cNone.arc + '/' + c0.arc + ')');
  assert(c3.ellipse > c0.ellipse && c3.ellipse >= c0.ellipse + 6, 'T3 growth 3 adds ellipses, got ' + c0.ellipse + '→' + c3.ellipse);
  assert(c3.arc > c0.arc && c3.arc >= c0.arc + 6, 'T3 growth 3 adds arcs (纹路), got ' + c0.arc + '→' + c3.arc);
  assert(c1.ellipse > c0.ellipse && c2.ellipse > c1.ellipse && c3.ellipse > c2.ellipse, 'T3 ellipse count increases per tier: ' + [c0.ellipse, c1.ellipse, c2.ellipse, c3.ellipse].join('/'));
  // season adds a dot (arc +1) vs no season
  const cS = countCalls({ mood: 'happy', growth: 0, season: 1 });
  assert(cS.arc === c0.arc + 1, 'T3 season fleck adds one arc, got ' + c0.arc + '→' + cS.arc);
}

// ---------- T4 首页 tier0 vs tier3 渲染无错 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  g.state.owned = [{ cap: 'red', day: g.todayKey() }];
  g.state.active = 'red';
  g.state.firstDay = g.todayKey();
  g.state.tips['bubbleOff'] = true;
  h.stepFrame();
  assert(h.errs() === 0, 'T4 fresh (tier0) home renders, errs=' + h.errs());
  assert(g.wearOpts({}).growth === 0, 'T4 fresh wearOpts growth 0');
  g.state.firstDay = g.addDays(g.todayKey(), -200);
  h.stepFrame();
  assert(h.errs() === 0, 'T4 firstDay 200d ago (tier3) home renders, errs=' + h.errs());
  assert(g.wearOpts({}).growth === 3, 'T4 tier3 wearOpts growth 3, got ' + g.wearOpts({}).growth);
  // 分享卡同样走 wearOpts → 带 growth/season
  const spec = g.shareCardSpec('daily', {});
  assert(spec && spec.caps && spec.caps[0] && spec.caps[0].opts && spec.caps[0].opts.growth === 3 && spec.caps[0].opts.season !== undefined, 'T4 share card caps carry growth/season opts');
}

// ---------- T5 分享卡 500 + QR ≤96 版本 ≤5 ----------
{
  const h = boot();
  const g = h.g;
  h.tempCalls.length = 0;
  g.doShare('daily');
  assert(h.tempCalls.length >= 1 && h.tempCalls[0].width === 500, 'T5 daily share card 500 wide, got ' + (h.tempCalls[0] && h.tempCalls[0].width));
  const qrq = g.qrShareQuery('daily', {}, g.shareQuery('daily', {}));
  assert(qrq.length <= 96, 'T5 qr payload <=96, got ' + qrq.length);
  const enc = g.qrEncode(qrq);
  assert(enc && enc.version <= 5, 'T5 qr version <=5, got ' + (enc && enc.version));
  let ok = true;
  try { const f = g.autoShareCard('daily', {}); assert(f === 'tmp://card.png', 'T5 autoShareCard returns temp path'); } catch (e) { ok = false; }
  assert(ok, 'T5 autoShareCard no throw');
}

// ---------- T6 契约 ----------
{
  const h = boot();
  const g = h.g;
  // 晒一晒 groups 仍 40
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  assert(mOpt, 'T6 share sheet opts found');
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T6 share sheet opts count 40, got ' + count);
  }
  // 无新分享 kind
  assert(srcText.indexOf("kind === 'growth'") < 0 && srcText.indexOf("kind === 'season'") < 0, 'T6 no growth/season share kinds');
  assert(srcText.indexOf('scene=growth') < 0 && srcText.indexOf('scene=season') < 0, 'T6 no growth/season share query');
  // todaySnapshot 无 growth/season
  const snap = g.todaySnapshot();
  assert(snap.growth === undefined && snap.season === undefined, 'T6 todaySnapshot no growth/season');
  assert(JSON.stringify(snap).indexOf('growth') < 0 && JSON.stringify(snap).indexOf('season') < 0, 'T6 todaySnapshot JSON clean');
  // 保存 JSON 无新增 growth/season 顶层键
  g.save();
  const saved = h.store['gugu_days_save_v1'] || {};
  assert(saved.growth === undefined && saved.season === undefined, 'T6 saved state has no growth/season key');
  // 新代码段：无 Math.random、无 let/const/=>、无 state.xxx 新字段（只依赖 daysTogether / 月份）
  // 拆分后（src/data.js）该段由两块拼成：data.js 的表段 + game.js 的档位/绘制函数段。
  const dataSegStart = _dataJs.indexOf('// ---------- 缓慢成长痕迹（round 39）');
  const dataSegEnd = _dataJs.indexOf('// 两只共处小动作（round 40');
  const gjSegStart = src.indexOf('// 相伴天数 → 成长档位');
  const gjSegEnd = src.indexOf('// ---------- 蘑菇绘制 ----------');
  const segStart = dataSegStart + gjSegStart; // 仅用于「located」断言的非负判断
  const segEnd = gjSegEnd;
  assert(dataSegStart >= 0 && dataSegEnd > dataSegStart && gjSegStart >= 0 && gjSegEnd > gjSegStart, 'T6 new code segment located');
  const seg = _dataJs.slice(dataSegStart, dataSegEnd) + '\n' + src.slice(gjSegStart, gjSegEnd);
  assert(seg.indexOf('Math.random') < 0, 'T6 no Math.random in new segment');
  assert(seg.indexOf('let ') < 0 && seg.indexOf('const ') < 0, 'T6 no let/const');
  assert(seg.indexOf('=>') < 0, 'T6 no arrow');
  assert(seg.indexOf('state.') < 0, 'T6 new tables/helpers do not touch state directly');
  // 函数存在
  assert(typeof g.drawMushroomGrowthMarks === 'function' && typeof g.drawMushroomSeasonFleck === 'function', 'T6 draw helpers exist');
  // 源码锚点：growth/season 调用在斑点块之后、眼睛之前
  const iSpots = srcText.indexOf('var spots = [[-26, -34, 7]');
  const iGrow = srcText.indexOf('drawMushroomGrowthMarks(opts.growth, cap.spot)');
  const iEyes = srcText.indexOf('// 眼睛', iSpots);
  assert(iSpots > 0 && iGrow > iSpots && iGrow < iEyes, 'T6 growth marks drawn after spots, before eyes (' + iSpots + '/' + iGrow + '/' + iEyes + ')');
  const iFleck = srcText.indexOf('drawMushroomSeasonFleck(opts.season)');
  assert(iFleck > iSpots && iFleck < iEyes, 'T6 season fleck drawn in spots area');
}

// ---------- T7 200 帧 + 面板 + pet 热点 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  g.state.owned = [{ cap: 'red', day: g.todayKey() }, { cap: 'blue', day: g.todayKey() }];
  g.state.active = 'red';
  g.state.firstDay = g.addDays(g.todayKey(), -150);
  for (var i = 0; i < 200; i++) {
    g.ui.slotOverride = i % 8;
    g.anim.t += 0.5;
    h.stepFrame();
  }
  assert(h.errs() === 0, 'T7 200 frames home + slot cycling errs=0, got ' + h.errs());
  const petHots = (g.hotspots || []).filter(x => x.isPet).length;
  assert(petHots === 1, 'T7 exactly one pet hotspot, got ' + petHots);
  g.ui.slotOverride = -1;
  var panels = ['shop', 'night', 'diary', 'settings', 'zen'];
  for (var p = 0; p < panels.length; p++) {
    g.closeOtherPanels();
    g.ui.panel = panels[p];
    for (var k = 0; k < 10; k++) { g.anim.t += 0.5; h.stepFrame(); }
    assert(h.errs() === 0, 'T7 panel ' + panels[p] + ' errs=0, got ' + h.errs());
  }
  g.closeOtherPanels();
}

if (bad) { console.log('ROUND39 FAILURES: ' + bad); process.exit(2); }
console.log('ROUND39 TESTS OK');
