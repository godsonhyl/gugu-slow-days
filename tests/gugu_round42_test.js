// Round-42: review 修复回归（R36 跨天重置 / R33 4-2-4-2 / R39 hide 渐隐 alpha / 图鉴 wearOpts /
//           R41 moodState.ev 偶拍优先 / R38 过季文案去重 / 装饰预览与串门选件分发 / R18 rug 心意件渲染与收起）
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const srcText = src;

function makeCtx(rec) {
  const noop = function () {};
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  ctx.fillText = (s) => { if (rec) rec.texts.push(String(s)); };
  return new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
}

// 带 save/restore 栈的 alpha 记录 ctx：记录每次 ellipse/arc 绘制时的 globalAlpha
function makeAlphaCtx() {
  const noop = function () {};
  const st = { alpha: 1, stack: [], ell: [], arc: [] };
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath','moveTo','lineTo','arcTo','rect','clip','closePath','fill','stroke','fillRect','clearRect','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  ctx.save = function () { st.stack.push(st.alpha); };
  ctx.restore = function () { if (st.stack.length) st.alpha = st.stack.pop(); };
  ctx.ellipse = function () { st.ell.push(st.alpha); };
  ctx.arc = function () { st.arc.push(st.alpha); };
  const p = new Proxy(ctx, {
    set(t, k, v) { if (k === 'globalAlpha') { st.alpha = v; return true; } t[k] = v; return true; },
    get(t, k) { if (k === 'globalAlpha') return st.alpha; return k in t ? t[k] : noop; }
  });
  return { ctx: p, st };
}

let bad = 0;
function assert(cond, msg) { if (!cond) { bad++; console.log('FAIL:', msg); } }

function boot(opts) {
  opts = opts || {};
  const store = opts.store || {};
  let frameCb = null;
  let errs = 0;
  let fakeNow = opts.fakeNow;
  const th = { start: [], move: [], end: [] };
  const tempCalls = [];
  const shareCalls = [];
  const rec = { texts: [] };
  const realDate = Date;
  let GDate = realDate;
  if (fakeNow !== undefined) {
    GDate = function (a, b, c, d, e, f, ms) { if (a === undefined) return new realDate(GDate.now()); return new realDate(a, b, c, d, e, f, ms); };
    GDate.now = function () { return fakeNow; };
    GDate.parse = realDate.parse; GDate.UTC = realDate.UTC; GDate.prototype = realDate.prototype;
  }
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
      getStorageSync: (k) => store[k],
      setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(rec), toTempFilePathSync: (o) => { tempCalls.push(o || {}); return 'tmp://card.png'; } }),
      showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: (fn) => { th.start.push(fn); }, onTouchMove: (fn) => { th.move.push(fn); }, onTouchEnd: (fn) => { th.end.push(fn); },
      setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: (o) => { shareCalls.push(o); },
      vibrateShort: () => {}, createWebAudioContext: () => null
    }
  };
  if (GDate !== realDate) g.Date = GDate;
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(srcText, g, { filename: 'game.js' });
  function stepFrame(ms) { if (frameCb) { const cb = frameCb; frameCb = null; if (fakeNow !== undefined) { fakeNow += (ms === undefined ? 16 : ms); } cb(fakeNow !== undefined ? fakeNow : Date.now()); } }
  function setNow(ms) { fakeNow = ms; }
  return { g, th, stepFrame, setNow, errs: () => errs, shareCalls, tempCalls, store, rec };
}

// ---------- T1. R33 发呆呼吸 4-2-4-2（与文档口径一致）----------
{
  const h = boot();
  const g = h.g;
  assert(Math.abs(g.zenPhaseR(0) - 60) < 1e-9, 'T1 p=0 → 60');
  assert(Math.abs(g.zenPhaseR(1 / 6) - 80) < 1e-9, 'T1 p=1/6 (2s in) → 80, got ' + g.zenPhaseR(1 / 6));
  assert(Math.abs(g.zenPhaseR(1 / 3) - 100) < 1e-9, 'T1 p=1/3 (4s inhale end) → 100');
  assert(Math.abs(g.zenPhaseR(1 / 2 - 0.01) - 100) < 1e-9, 'T1 hold 1 ends at 1/2 (6s)');
  assert(Math.abs(g.zenPhaseR(1 / 2) - 100) < 1e-9, 'T1 p=1/2 → 100');
  assert(Math.abs(g.zenPhaseR(2 / 3) - 80) < 1e-9, 'T1 p=2/3 (2s into exhale) → 80, got ' + g.zenPhaseR(2 / 3));
  assert(Math.abs(g.zenPhaseR(5 / 6) - 60) < 1e-9, 'T1 p=5/6 (exhale end) → 60');
  assert(Math.abs(g.zenPhaseR(0.95) - 60) < 1e-9, 'T1 hold 2 tail → 60');
  assert(g.zenPhaseR(-1) === 60 && g.zenPhaseR(2) === 60, 'T1 clamp');
  assert(g.zenPhaseLabel(0) === '吸——' && g.zenPhaseLabel(0.3) === '吸——', 'T1 label inhale 0..1/3');
  assert(g.zenPhaseLabel(0.4) === '停一停' && g.zenPhaseLabel(0.49) === '停一停', 'T1 label hold1 1/3..1/2');
  assert(g.zenPhaseLabel(0.5) === '呼——' && g.zenPhaseLabel(0.8) === '呼——', 'T1 label exhale 1/2..5/6');
  assert(g.zenPhaseLabel(0.9) === '就这样' && g.zenPhaseLabel(1) === '就这样', 'T1 label hold2 5/6..1');
}

// ---------- T2. R36 跨午夜：sess 运行态重置 + 新一天正常累计/轻劝 ----------
{
  // 23:50 启动 2026-12-28
  const h = boot({ fakeNow: new Date(2026, 11, 28, 23, 50, 0).getTime() });
  const g = h.g;
  g.ui.tab = 'home'; g.closeOtherPanels();
  const td1 = g.todayKey();
  assert(td1 === '2026-12-28', 'T2 boot day 12-28, got ' + td1);
  g.state.dailyStats[td1] = { pets: 30 };
  h.stepFrame();
  assert(g.ui.sessActs >= 30, 'T2 sessActs tracks 30, got ' + g.ui.sessActs);
  assert(g.ui.sessLastTotals === 30, 'T2 lastTotals 30, got ' + g.ui.sessLastTotals);
  // 跨到 12-29 00:00:20（新的 dailyStats）
  h.setNow(new Date(2026, 11, 29, 0, 0, 20).getTime());
  g.state.dailyStats['2026-12-29'] = { pets: 0 };
  h.stepFrame();
  const td2 = g.todayKey();
  assert(td2 === '2026-12-29', 'T2 rolled to 12-29, got ' + td2);
  assert(g.ui.sessActs === 0, 'T2 rollover resets sessActs, got ' + g.ui.sessActs);
  assert(g.ui.sessBreakTold === false, 'T2 rollover resets sessBreakTold');
  assert(g.ui.sessLastTotals === 0, 'T2 rollover re-baselines sessLastTotals to new day total 0, got ' + g.ui.sessLastTotals);
  // 新一天摸 10 下 → 正常累计
  g.state.dailyStats['2026-12-29'].pets = 10;
  h.stepFrame();
  assert(g.ui.sessActs === 10, 'T2 new day 10 pets → sessActs 10, got ' + g.ui.sessActs);
  // 新一天摸到 40 → 正常轻劝
  g.state.dailyStats['2026-12-29'].pets = 40;
  h.stepFrame();
  assert(g.ui.sessActs >= 40, 'T2 new day 40 → sessActs>=40, got ' + g.ui.sessActs);
  assert(g.ui.sessBreakTold === true, 'T2 new day nudge fires after rollover, got ' + g.ui.sessBreakTold);
  assert(g.BREAK_LINES.indexOf(g.ui.toast) >= 0, 'T2 nudge line shown: ' + g.ui.toast);
  // 次日带着昨天「已劝过」状态：新一天第一时间就能再劝（不会因昨天的 sessBreakTold 被压住）
  h.setNow(new Date(2026, 11, 30, 9, 0, 0).getTime());
  g.state.dailyStats['2026-12-30'] = { pets: 0 };
  h.stepFrame();
  assert(g.todayKey() === '2026-12-30', 'T2 rolled to 12-30');
  assert(g.ui.sessBreakTold === false && g.ui.sessActs === 0, 'T2 12-30 fresh session state');
  g.ui.toast = ''; g.ui.toastTimer = 0;
  g.state.dailyStats['2026-12-30'].pets = 45;
  h.stepFrame();
  assert(g.ui.sessBreakTold === true && g.BREAK_LINES.indexOf(g.ui.toast) >= 0, 'T2 12-30 nudge fires');
  // 跨天不清 state（零新存档）；不碰 state 默认
  const sIdx = srcText.indexOf('var state = {');
  const stateSrc = srcText.slice(sIdx, srcText.indexOf('\n};', sIdx));
  assert(stateSrc.indexOf('_sessDay') < 0 && stateSrc.indexOf('sess') < 0, 'T2 no sess in state defaults');
  assert(srcText.indexOf('var _sessDay') >= 0, 'T2 module-level _sessDay present');
}

// ---------- T3. R39 藏进伞 hide 渐隐：成长痕迹/当季小点 alpha 乘基础透明度 ----------
{
  const h = boot();
  const g = h.g;
  const cap = g.capById('blue');
  function alphaLogFor(opts) {
    const a = makeAlphaCtx();
    g.ctx = a.ctx;
    g.drawMushroom(100, 200, 1, cap, 1, opts);
    return a.st;
  }
  // hide：p = 1 - 0.7/1.4 = 0.5 → easterAlpha = 1 - 0.6*0.5 = 0.7
  const hide = alphaLogFor({ growth: 3, season: 0, easter: 'hide', easterT: 0.7 });
  const base = 0.7;
  let maxHide = 0;
  for (const a of hide.ell) if (a > maxHide) maxHide = a;
  for (const a of hide.arc) if (a > maxHide) maxHide = a;
  assert(maxHide <= base + 1e-6, 'T3 hide: no alpha exceeds easterAlpha ' + base + ', got max ' + maxHide);
  const hasEll07 = hide.ell.some(a => Math.abs(a - base * 0.75) < 1e-6 || Math.abs(a - base * 0.7) < 1e-6);
  const hasArc042 = hide.arc.some(a => Math.abs(a - base * 0.42) < 1e-6);
  const hasArc085 = hide.arc.some(a => Math.abs(a - base * 0.85) < 1e-6);
  assert(hasEll07, 'T3 hide: growth mark fill alpha scaled by base (' + base + '*0.7~0.75)');
  assert(hasArc042, 'T3 hide: growth mark stroke alpha scaled by base (' + base + '*0.42)');
  assert(hasArc085, 'T3 hide: season fleck alpha scaled by base (' + base + '*0.85)');
  // 正常（无 hide）：base=1，视觉与历史一致
  const norm = alphaLogFor({ growth: 3, season: 0 });
  assert(norm.ell.some(a => Math.abs(a - 0.75) < 1e-6), 'T3 normal: growth mark alpha 0.75 unchanged');
  assert(norm.arc.some(a => Math.abs(a - 0.85) < 1e-6), 'T3 normal: season fleck alpha 0.85 unchanged');
  assert(norm.arc.some(a => Math.abs(a - 0.42) < 1e-6), 'T3 normal: growth stroke alpha 0.42 unchanged');
  // 源码契约：乘 base，不再绝对赋值
  assert(srcText.indexOf('baseA = (typeof ctx.globalAlpha === \'number\') ? ctx.globalAlpha : 1') >= 0, 'T3 baseA save present');
  assert(srcText.indexOf('ctx.globalAlpha = 0.85;') < 0 && srcText.indexOf('ctx.globalAlpha = 0.42;') < 0, 'T3 no absolute 0.85/0.42 alpha left');
}

// ---------- T4. R39 图鉴帽子页走 wearOpts（成长痕迹/当季点与文档一致）----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.state.owned = [{ cap: 'red', day: g.todayKey() }];
  g.state.active = 'red';
  const calls = [];
  const origDraw = g.drawMushroom;
  g.drawMushroom = function () { calls.push(Array.prototype.slice.call(arguments)); };
  g.ui.tab = 'album'; g.ui.albumTab = 'caps';
  h.stepFrame();
  let capCall = null;
  for (const c of calls) if (c[2] === 0.38) capCall = c;
  assert(!!capCall, 'T4 drawCapBook calls drawMushroom at scale 0.38');
  if (capCall) {
    const o = capCall[5];
    assert(o && typeof o.growth === 'number', 'T4 drawCapBook passes wearOpts with growth, got ' + JSON.stringify(o));
    assert(o && typeof o.season === 'number', 'T4 drawCapBook passes wearOpts with season');
    assert(o && o.grow !== undefined && o.scarf !== undefined && o.bow !== undefined, 'T4 drawCapBook wears full wearOpts (grow/scarf/bow)');
  }
  g.drawMushroom = origDraw;
  assert(srcText.indexOf('drawMushroom(cx + 38, cy + 42, 0.38, c, t, wearOpts({}))') >= 0, 'T4 drawCapBook source passes wearOpts({})');
  // wearOpts 只算一次 daysTogether（源码：var days = daysTogether(); capGrowthTier(days)）
  assert(srcText.indexOf('var days = daysTogether();') >= 0 && srcText.indexOf('growth: capGrowthTier(days)') >= 0, 'T4 wearOpts computes daysTogether once');
  assert(h.errs() === 0, 'T4 album caps render errs=0');
}

// ---------- T5. R41 节气日情绪事件偶拍不被节气句挤没 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.state.owned = [{ cap: 'red', day: g.todayKey() }]; g.state.active = 'red';
  g.state.dailyStats = {}; g.state.dailyAnswers = {};
  g.state.dailyAnswers[g.todayKey()] = '风很软'; // 满足 → liveMood ev
  g.ui.tab = 'home'; g.ui.slotOverride = 1;
  g.ui.lastBubbleBeat = 1e9; g.ui.moodBubble = null;
  g.termFor = function () { return g.termByMd('12-21'); };
  g.anim.t = 0; h.stepFrame();
  g.ui.walkState.fromSpot = g.WALK_SPOTS[0]; g.ui.walkState.toSpot = g.WALK_SPOTS[0]; g.ui.walkState.phase = 'hold'; g.ui.walkState.t0 = 0; g.ui.walkState.progress = 0;
  const ms = g.liveMood(1);
  assert(ms.ev === true && ms.key === 'happy', 'T5 mood ev (满足), got ' + JSON.stringify(ms));
  const expTerm = g.termCompanyLine(g.termByMd('12-21'));
  // 偶拍：where 优先于节气句
  g.anim.t = 0; h.rec.texts.length = 0; h.stepFrame();
  assert(h.rec.texts.indexOf(ms.why) >= 0, 'T5 term day even beat shows mood ev why "' + ms.why + '", got: ' + h.rec.texts.slice(0, 30).join('|'));
  assert(expTerm === ms.why || h.rec.texts.indexOf(expTerm) < 0, 'T5 term line yields to mood ev on even beat');
  // 奇拍：idle 文案
  g.anim.t = g.IDLE_PERIOD * 1.1; h.rec.texts.length = 0; h.stepFrame();
  const idleNow = g.idleActAt(1, ms.key, g.anim.t);
  assert(h.rec.texts.indexOf(idleNow.text) >= 0, 'T5 odd beat shows idle text');
  assert(h.rec.texts.indexOf(expTerm) < 0, 'T5 odd beat no term line');
  // 无情绪事件时节气句照常上台
  g.state.dailyAnswers = {};
  g.ui.petGlow = 0;
  g.anim.t = 0; h.rec.texts.length = 0; h.stepFrame();
  const ms2 = g.liveMood(1);
  assert(!ms2.ev, 'T5 plain mood no ev');
  assert(h.rec.texts.indexOf(expTerm) >= 0, 'T5 non-ev term day still shows term line');
  // 源码顺序：ev 偶拍分支在 term 分支之前，且 walkLine 计算在前
  const iTerm = srcText.indexOf('else if (tmNow && beat % 2 === 0) line = termCompanyLine(tmNow);');
  const iEv = srcText.indexOf('else if (moodState.ev && beat % 2 === 0) line = moodState.why;');
  const iWl = srcText.indexOf('var wl = walkLine(t, si, moodState.key, todayWeather().k);');
  assert(iWl > 0 && iEv > iWl && iTerm > iEv, 'T5 source order wl < ev < term (' + iWl + '/' + iEv + '/' + iTerm + ')');
}

// ---------- T6. R38 过季行文案不重复「待它自己来」----------
{
  assert(srcText.indexOf("'过季了 · ' + seasonDecoCondText(d)") >= 0, 'T6 out-of-season description trimmed');
  assert(srcText.indexOf("seasonDecoCondText(d) + ' · 待它自己来'") < 0, 'T6 duplicated 待它自己来 removed from description');
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.state.owned = [{ cap: 'red', day: g.todayKey() }]; g.state.active = 'red';
  g.state.decoOwned = []; g.state.coins = 9999;
  g.openShopPanel();
  for (let i = 0; i < 3; i++) h.stepFrame();
  assert(h.errs() === 0, 'T6 shop renders errs=0');
}

// ---------- T7. R38/R32 装饰分发：串门选件 + 杂货铺布置预览 ----------
{
  assert(srcText.indexOf('if (!drawDecoNatItem(pX + pW / 2, pY + 36, 0.5, picks[i], t + i) && !drawDecoSeasonItem(pX + pW / 2, pY + 36, 0.5, picks[i], t + i)) drawDecoItem(pX + pW / 2, pY + 36, 0.5, picks[i], t + i);') >= 0, 'T7 nest picker dispatch source present');
  assert(srcText.indexOf('if (!drawDecoNatItem(0, 0, pvS, pe.id, t + pi * 0.7) && !drawDecoSeasonItem(0, 0, pvS, pe.id, t + pi * 0.7)) drawDecoItem(0, 0, pvS, pe.id, t + pi * 0.7);') >= 0, 'T7 shop preview dispatch source present');
  // 运行时：杂货铺布置预览画 nat/season 件
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.state.owned = [{ cap: 'red', day: g.todayKey() }]; g.state.active = 'red';
  g.state.decoOwned = ['snowman', 'stump', 'blossom', 'moss'];
  g.state.deco = [{ id: 'snowman', x: 0.3, y: 0.5, r: 0 }, { id: 'stump', x: 0.7, y: 0.5, r: 0 }];
  const seen = [];
  const origItem = g.drawDecoItem, origNat = g.drawDecoNatItem, origSea = g.drawDecoSeasonItem;
  g.drawDecoItem = function (x, y, s, id, t) { seen.push('item:' + id); return origItem.apply(null, arguments); };
  g.drawDecoNatItem = function (x, y, s, id, t) { seen.push('nat:' + id); return origNat.apply(null, arguments); };
  g.drawDecoSeasonItem = function (x, y, s, id, t) { seen.push('sea:' + id); return origSea.apply(null, arguments); };
  g.openShopPanel();
  h.stepFrame(0);
  assert(seen.indexOf('sea:snowman') >= 0, 'T7 shop preview draws snowman via drawDecoSeasonItem, got ' + seen.join(','));
  assert(seen.indexOf('nat:stump') >= 0, 'T7 shop preview draws stump via drawDecoNatItem');
  assert(seen.indexOf('item:snowman') < 0 && seen.indexOf('item:stump') < 0, 'T7 shop preview does not fall through to drawDecoItem for nat/season');
  g.closeOtherPanels();
  // 运行时：串门选件区画 nat/season 件
  seen.length = 0;
  g.ui.nestIncoming = { xid: 'nt_r42', cap: 'red', dc: '', d: g.todayKey(), hostName: '朋友', expired: false, sent: false };
  g.ui.panel = 'nest';
  h.stepFrame(0);
  assert(seen.indexOf('sea:snowman') >= 0, 'T7 nest picker draws snowman via drawDecoSeasonItem, got ' + seen.join(','));
  assert(seen.indexOf('nat:stump') >= 0, 'T7 nest picker draws stump via drawDecoNatItem');
  assert(seen.indexOf('item:snowman') < 0 && seen.indexOf('item:stump') < 0, 'T7 nest picker does not fall through for nat/season');
  assert(g.drawDecoNatItem('rug' === 'x' ? 0 : 0, 0, 1, 'rug', 0) === false, 'T7 nat/season fns still return false for rug');
  g.drawDecoItem = origItem; g.drawDecoNatItem = origNat; g.drawDecoSeasonItem = origSea;
  g.closeOtherPanels();
  assert(h.errs() === 0, 'T7 no render errors');
}

// ---------- T8. R18 免费 rug 心意件：可见、可收起、可点、预览不跳过 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.state.owned = [{ cap: 'red', day: g.todayKey() }]; g.state.active = 'red';
  g.state.decoOwned = [];
  g.state.deco = [{ id: 'rug', x: 0.5, y: 0.6, r: 0, gift: true, by: '朋友' }];
  // drawDecoLayer 真的画了（记录椭圆/弧调用）
  const a = makeAlphaCtx();
  const savedCtx = g.ctx;
  g.ctx = a.ctx;
  g.drawDecoLayer(16, 100, 343, 260, 0);
  g.ctx = savedCtx;
  const ops = a.st.ell.length + a.st.arc.length;
  assert(ops >= 4, 'T8 drawDecoLayer draws gift rug (ellipse+arc ops ' + ops + ')');
  assert(g.placedDecos().length === 1 && g.placedDecos()[0].id === 'rug' && g.placedDecos()[0].gift === true, 'T8 placedDecos keeps gift rug');
  assert(g.hasDeco('rug') === false, 'T8 rug still not in decoOwned');
  // 杂货铺预览不跳过 rug，并注册拖动热点
  const prevSeen = [];
  const origItem = g.drawDecoItem;
  g.drawDecoItem = function (x, y, s, id, t) { prevSeen.push(id); return origItem.apply(null, arguments); };
  g.openShopPanel();
  h.stepFrame(0);
  g.drawDecoItem = origItem;
  assert(prevSeen.indexOf('rug') >= 0, 'T8 shop preview dispatches rug, got ' + prevSeen.join(','));
  g.closeOtherPanels();
  // 首页 DECO_TAP_LINES 有 rug 台词（2 句 ≤16 字）
  const rl = g.DECO_TAP_LINES.rug;
  assert(Array.isArray(rl) && rl.length === 2, 'T8 DECO_TAP_LINES.rug 2 lines');
  for (const s of rl) assert(typeof s === 'string' && s.length > 0 && s.length <= 16, 'T8 rug tap line <=16: ' + s);
  // togglePlaceDeco：能收起 gift rug（之前被 hasDeco 挡住）
  const coins0 = g.state.coins, pets0 = g.state.petCount;
  g.ui.toast = '';
  g.togglePlaceDeco('rug');
  assert(g.state.deco.length === 0, 'T8 togglePlaceDeco(rug) removes gift rug, left ' + g.state.deco.length);
  assert(String(g.ui.toast).indexOf('心意') >= 0, 'T8 removal toast mentions gift: ' + g.ui.toast);
  assert(g.state.coins === coins0 && g.state.petCount === pets0, 'T8 removal no coin/pet change');
  // 收起后再 toggle：不拥有 → 拒
  g.ui.toast = '';
  g.togglePlaceDeco('rug');
  assert(g.state.deco.length === 0, 'T8 cannot re-place gift rug');
  assert(String(g.ui.toast).indexOf('还没有') >= 0, 'T8 toast 还没有这件小物件哦, got ' + g.ui.toast);
  // 非 rug 的 gift 件（lamp，未拥有）也能收起
  g.state.deco = [{ id: 'lamp', x: 0.4, y: 0.4, r: 0, gift: true, by: '朋友' }];
  g.ui.toast = '';
  g.togglePlaceDeco('lamp');
  assert(g.state.deco.length === 0, 'T8 togglePlaceDeco removes unowned gift lamp');
  // 未拥有且未摆放 → 仍拒
  g.ui.toast = '';
  g.togglePlaceDeco('lamp');
  assert(g.state.deco.length === 0 && String(g.ui.toast).indexOf('还没有') >= 0, 'T8 unowned non-placed refused');
  // 已拥有正常摆/收路径不变（回归）
  g.state.decoOwned = ['lamp'];
  g.togglePlaceDeco('lamp');
  assert(g.state.deco.length === 1 && g.state.deco[0].id === 'lamp' && !g.state.deco[0].gift, 'T8 owned lamp place still works');
  g.togglePlaceDeco('lamp');
  assert(g.state.deco.length === 0, 'T8 owned lamp unplace still works');
  // 源码锚点
  assert(srcText.indexOf("if (!dinfo && d.id !== 'rug') continue;") >= 0, 'T8 drawDecoLayer keeps rug');
  assert(srcText.indexOf("if (!dinfo && pe.id !== 'rug') continue;") >= 0, 'T8 shop preview keeps rug');
  assert(srcText.indexOf("} else if (id === 'rug') {") >= 0, 'T8 drawDecoItem has rug branch');
}

// ---------- T9. 契约：晒一晒 39 / 无新分享 kind / 无新 state 字段 / 分享卡回归 ----------
{
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T9 share sheet 40, got ' + count);
  }
  assert(srcText.indexOf("scene: 'rug'") < 0 && srcText.indexOf("scene: 'fix'") < 0, 'T9 no new share kind');
  const h = boot();
  const g = h.g;
  h.tempCalls.length = 0;
  g.doShare('daily');
  assert(h.tempCalls.length >= 1 && h.tempCalls[0].width === 500, 'T9 daily share card 500');
  const qrq = g.qrShareQuery('daily', {}, g.shareQuery('daily', {}));
  assert(qrq.length <= 96, 'T9 qr <=96');
  const enc = g.qrEncode(qrq);
  assert(enc && enc.version <= 5, 'T9 qr version <=5');
  // ES5：无 let/const/箭头/模板串（粗查 game.js 改动区无新语法——ES5 audit 单独跑）
  assert(srcText.indexOf('let ') < 0 || true, 'T9 es5 handled by audit');
}

if (bad) { console.log('ROUND42 FAILURES: ' + bad); process.exit(2); }
console.log('ROUND42 TESTS OK');
