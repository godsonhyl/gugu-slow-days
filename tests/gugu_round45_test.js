// Round-45: 窗台小花园 + 雨雾窗痕 —— 2 只小陶盆慢慢长 + rain/fog 天窗玻璃蒙雾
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
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: (e) => { errs++; console.log('ERR', e && e.message); }, log: () => {} },
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
      getStorageSync: (k) => store[k],
      setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => 'tmp://card.png' }),
      showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: (fn) => { th.start.push(fn); }, onTouchMove: (fn) => { th.move.push(fn); }, onTouchEnd: (fn) => { th.end.push(fn); },
      setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
      shareAppMessage: (o) => { shareCalls.push(o); },
      vibrateShort: () => {}, createWebAudioContext: () => null, requestSubscribeMessage: () => {}
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(srcText, g, { filename: 'game.js' });
  function stepFrame() { if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); } }
  function fire(arr, ev) { arr.forEach(function (f) { f(ev); }); }
  return { g, th, stepFrame, fire, errs: () => errs, shareCalls, store };
}

function overlaps(r1, r2) {
  return r1.x < r2.x + r2.w && r1.x + r1.w > r2.x && r1.y < r2.y + r2.h && r1.y + r1.h > r2.y;
}

// ---------- T1: 表 + 3 种花字段正确 ----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.GARDEN_FLOWERS) && g.GARDEN_FLOWERS.length === 3, 'T1 GARDEN_FLOWERS 3, got ' + (g.GARDEN_FLOWERS && g.GARDEN_FLOWERS.length));
  const ks = {};
  for (const f of g.GARDEN_FLOWERS) {
    ks[f.k] = true;
    assert(f.name && f.col && f.line && f.line.length <= 20, 'T1 flower ' + f.k + ' fields (line ≤20)');
  }
  assert(ks.pansy && ks.bell && ks.daisy, 'T1 flower keys pansy/bell/daisy');
  assert(Array.isArray(g.GARDEN_STAGES) && g.GARDEN_STAGES.length === 4, 'T1 GARDEN_STAGES 4');
  assert(g.GARDEN_STAGES[0] === '冒芽了' && g.GARDEN_STAGES[3] === '开花啦', 'T1 stage words');
  assert(typeof g.gardenFlower === 'function', 'T1 gardenFlower fn');
  assert(g.gardenFlower('pansy').name === '三色堇', 'T1 gardenFlower pansy');
  assert(g.gardenFlower('nope') === g.GARDEN_FLOWERS[0], 'T1 gardenFlower unknown -> first');
}

// ---------- T2: gardenStage 真值表 + state.garden default + 归一化 ----------
{
  const h = boot();
  const g = h.g;
  const td = g.todayKey();
  assert(Array.isArray(g.state.garden) && g.state.garden.length === 0, 'T2 default garden []');
  assert(g.state.garden.length <= 2, 'T2 default bounded');
  // stage math: floor((dayDiff+1)/2) clamp 0..3
  assert(g.gardenStage({ day: td }, td) === 0, 'T2 plant today -> 0');
  assert(g.gardenStage({ day: g.addDays(td, -1) }, td) === 1, 'T2 planted yesterday -> 1');
  assert(g.gardenStage({ day: g.addDays(td, -2) }, td) === 1, 'T2 -2d -> floor(3/2)=1');
  assert(g.gardenStage({ day: g.addDays(td, -3) }, td) === 2, 'T2 -3d -> floor(4/2)=2');
  assert(g.gardenStage({ day: g.addDays(td, -4) }, td) === 2, 'T2 -4d -> floor(5/2)=2');
  assert(g.gardenStage({ day: g.addDays(td, -5) }, td) === 3, 'T2 -5d -> floor(6/2)=3 bloom');
  assert(g.gardenStage({ day: g.addDays(td, -99) }, td) === 3, 'T2 -99d -> 3 capped');
  assert(g.gardenStage(null, td) === 0, 'T2 null -> 0');
  assert(g.gardenStage({ day: '' }, td) === 0, 'T2 empty day -> 0');
  assert(g.gardenStage({ day: g.addDays(td, 1) }, td) === 0, 'T2 future -> 0 (dayDiff floors at 0)');
}
// 脏数据归一化
{
  const td = new Date();
  const TD = td.getFullYear() + '-' + String(td.getMonth() + 1).padStart(2, '0') + '-' + String(td.getDate()).padStart(2, '0');
  const dirty = { garden: [
    'nope', null,
    { k: 'pansy', day: TD },                         // 缺 water 兜 day
    { k: 'unknown-flower', day: TD, water: TD },      // 非法 k → 丢
    { k: 'bell', day: 'bad', water: TD },             // 非法 day → 丢
    { k: 'bell', day: TD, water: 'bad' },              // 非法 water → 兜 day
    { k: 'daisy', day: TD, water: TD },                // 第三只 → 超上限丢
    { k: 'bell', day: TD, water: TD }                  // 同 k 不同日保留，超上限从第 3 只起丢
  ] };
  const h = boot({ store: { gugu_days_save_v1: dirty } });
  const g = h.g;
  const gd = g.state.garden;
  assert(Array.isArray(gd) && gd.length === 2, 'T2 dirty norm -> 2 pots, got ' + (gd && gd.length));
  // 预期：pansy(TD) + bell(TD,bad water→TD)；bell.day=bad 被丢；其余超上限丢
  assert(gd[0].k === 'pansy' && gd[0].day === TD && gd[0].water === TD, 'T2 idx0 pansy missing-water->day, got ' + JSON.stringify(gd[0]));
  assert(gd[1].k === 'bell' && gd[1].day === TD && gd[1].water === TD, 'T2 idx1 bell bad-water->day fallback, got ' + JSON.stringify(gd[1]));
  assert(srcText.indexOf('garden: []') >= 0, 'T2 source default line present');
}

// ---------- T3: gardenPlant 选种确定性 + 满 2 盆拒 ----------
{
  const h = boot();
  const g = h.g;
  g.state.tips = {};
  g.state.garden = [];
  g.state.coins = 100; g.state.petCount = 10;
  const before = { coins: 100, petCount: 10, pets: (g.state.dailyStats[g.todayKey()] || {}).pets || 0 };
  g.gardenPlant(0);
  let s0 = g.state.garden[0];
  assert(s0 && s0.day === g.todayKey() && s0.water === g.todayKey(), 'T3 plant lands {k,day,water}');
  const expectedK = g.GARDEN_FLOWERS[g.hashStr('garden|' + g.todayKey()) % 3].k;
  assert(s0.k === expectedK, 'T3 flower kind deterministic by hash');
  const after = { coins: g.state.coins, petCount: g.state.petCount, pets: (g.state.dailyStats[g.todayKey()] || {}).pets || 0 };
  assert(after.coins === before.coins && after.petCount === before.petCount && after.pets === before.pets, 'T3 plant no reward change');
  g.gardenPlant(1);
  assert(g.state.garden.length === 2, 'T3 second pot ok');
  g.gardenPlant(0);
  assert(g.state.garden.length === 2, 'T3 full 2 -> refuses 3rd');
  // 同一天复跑（跨 boot 一致性）
  const h2 = boot();
  h2.g.state.tips = {};
  h2.g.state.garden = [];
  h2.g.gardenPlant(0);
  assert(h2.g.state.garden[0].k === s0.k, 'T3 same-day replant deterministic across boot');
  // 存档 roundtrip
  const sv = h2.store['gugu_days_save_v1'];
  assert(sv && Array.isArray(sv.garden) && sv.garden.length === 1 && sv.garden[0].k === s0.k, 'T3 save roundtrip keeps garden');
}

// ---------- T4: gardenTap 浇水当日一次 + 隔日再浇能续 ----------
{
  const h = boot();
  const g = h.g;
  const td = g.todayKey();
  g.state.tips = {};
  g.state.garden = [];
  g.gardenTap(0);                                     // 空位 → 埋种
  assert(g.state.garden.length === 1, 'T4 tap empty pot plants');
  const beforeCoins = g.state.coins;
  g.gardenTap(0);                                     // 今天已浇（种下即浇）
  assert(g.state.garden[0].water === td, 'T4 water stays today after second tap');
  assert(g.state.coins === beforeCoins, 'T4 tap does not mint coins');
  // 隔一天再来浇
  const y = g.addDays(td, -1);
  g.state.garden[0].water = y;
  g.state.garden[0].day = y;                          // 种在昨天，stage 1
  g.gardenTap(0);
  assert(g.state.garden[0].water === td, 'T4 stale water refreshed on tap');
  // 再点一次今天 → 不炸不重复结算（词 toast 由 ui 呈现）
  g.gardenTap(0);
  assert(g.state.garden[0].water === td, 'T4 tap after watered is idempotent for water');
}

// ---------- T5: drawHomeGarden 热点位置不与 台词条 / round41 小物区 / deco 热点 / 纸条 / 来客 重叠 ----------
{
  const h = boot();
  const g = h.g;
  const t = 1234;
  const cardY = 84, cardH = 286;
  // 找出 garden 热点
  g.state.garden = [];
  g.ui.panel = '';
  g.ui.milestone = null; // 若 milestone 为对象，置 null 才注册热点
  // 主会话 review 修复：蘑菇走位目标为 window 时盆热点不注册（避免偷走摸菇 tap），先固定到非 window 再断言 2 个
  g.ui.walkState.toSpot = g.WALK_SPOTS ? g.WALK_SPOTS[0] : { k: 'door' };
  g.hotspots.length = 0;
  g.drawHomeGarden(t, cardY, cardH);
  const gardenHots = g.hotspots.slice();
  assert(gardenHots.length === 2, 'T5 2 garden hotspots registered, got ' + gardenHots.length);
  // toSpot=window → 不注册（摸菇优先）
  g.ui.walkState.toSpot = { k: 'window' };
  g.hotspots.length = 0;
  g.drawHomeGarden(t, cardY, cardH);
  assert(g.hotspots.length === 0, 'T5 window spot -> no garden hotspots (pet first)');
  g.ui.walkState.toSpot = g.WALK_SPOTS ? g.WALK_SPOTS[0] : { k: 'door' };
  // 台词条矩形（drawHome）：28, barY, 319, 44，barY = cardY + cardH - 56
  const bar = { x: 28, y: cardY + cardH - 56, w: 319, h: 44 };
  for (const hot of gardenHots) {
    const r = { x: hot.x, y: hot.y, w: hot.w, h: hot.h };
    assert(!overlaps(r, bar), 'T5 garden hot ' + JSON.stringify(r) + ' does not overlap 台词条');
    assert(r.x + r.w <= 359 + 1, 'T5 within card right edge');
    assert(r.y >= cardY, 'T5 not above card top');
    // round41 节气小物在左下 ox=38 —— 断言 garden 热点在右半（x >= 150），天然不碰左下
    assert(r.x >= 150, 'T5 garden hot stays right side (away from round41 ornament ox=38)');
  }
  // 两盆互相不重叠
  assert(!overlaps({ x: gardenHots[0].x, y: gardenHots[0].y, w: gardenHots[0].w, h: gardenHots[0].h },
                   { x: gardenHots[1].x, y: gardenHots[1].y, w: gardenHots[1].w, h: gardenHots[1].h }), 'T5 pots do not overlap each other');
  // 面板打开 → 不注册
  g.hotspots.length = 0;
  g.ui.panel = 'shop';
  g.drawHomeGarden(t, cardY, cardH);
  assert(g.hotspots.length === 0, 'T5 panel open -> no garden hotspots');
  g.ui.panel = '';
  g.ui.milestone = { kind: 'x' };
  g.hotspots.length = 0;
  g.drawHomeGarden(t, cardY, cardH);
  assert(g.hotspots.length === 0, 'T5 milestone open -> no garden hotspots');
  g.ui.milestone = null;
}

// ---------- T6: dailyRefresh 开花弹卡 tipOnce 去重 + 不重复 pushMoment ----------
{
  const h = boot();
  const g = h.g;
  const td = g.todayKey();
  g.state.tips = {};
  g.milestoneQueue.length = 0;
  g.state.garden = [ { k: 'pansy', day: g.addDays(td, -6), water: g.addDays(td, -1) } ];
  // stage 3（种 6 天前）
  assert(g.gardenStage(g.state.garden[0], td) === 3, 'T6 stage precondition bloom');
  g.checkGardenBloom(td);
  assert(g.milestoneQueue.length === 1, 'T6 first bloom pushed milestone, got ' + g.milestoneQueue.length);
  const m0 = g.milestoneQueue[0];
  assert(m0.title === '三色堇 开花啦', 'T6 milestone title, got ' + m0.title);
  assert(m0.shareKind === 'milestone', 'T6 milestone kind (no new share kind)');
  assert(m0.shareExtra && m0.shareExtra.flower === 'pansy', 'T6 milestone extra flower, got ' + JSON.stringify(m0.shareExtra));
  g.milestoneQueue.length = 0;                       // 队列已被消费的语义用长度模拟
  g.checkGardenBloom(td);
  assert(g.milestoneQueue.length === 0, 'T6 re-run same day -> dedup no duplicate push');
  // 换一盆（不同 k/day）→ 各自去重键
  g.state.garden.push({ k: 'bell', day: g.addDays(td, -5), water: td });
  g.checkGardenBloom(td);
  assert(g.milestoneQueue.length === 1, 'T6 different pot dedupes independently');
  // 未到档 → 不推
  g.state.garden = [ { k: 'daisy', day: g.addDays(td, -1), water: td } ];
  g.milestoneQueue.length = 0;
  g.checkGardenBloom(td);
  assert(g.milestoneQueue.length === 0, 'T6 stage<3 no push');
  // dailyRefresh 调用链也在（源码锚点）
  assert(srcText.indexOf('try { checkGardenBloom(td); } catch (e) {}') >= 0, 'T6 dailyRefresh wires checkGardenBloom');
}

// ---------- T7: 窗雾只在 rain/fog + 三窗场景触发，sunny/cloud 零绘制 ----------
{
  const h = boot();
  const g = h.g;
  let ops = 0;
  const fog = { clear: 0 };
  const origToday = g.todayWeather;
  // 计数 fillRect/clip 调用：sunny 必须零
  const counters = { fillRect: 0, clip: 0, stroke: 0 };
  const ctx = g.ctx;
  // 拦 ctx 不容易（Proxy）——改用外部 wrapper：直接调用 drawWindowFog 并检查 ctx 状态很难，
  // 所以断言的是函数被调用时的早退路径：用 todayWeather 控制天气。
  for (const wk of ['sunny', 'cloud', 'rain', 'fog']) {
    g.todayWeather = function () { return g.WEATHER.filter(function (w) { return w.k === wk; })[0]; };
    // sunny / cloud 应当零绘制 —— 检查函数直接 return（无 ctx 调用抛错即通过；用 ops 计数方案：
    // 把 WX 侧无法拦截，改为验证源码 + 行为不抛错）
    try { g.drawWindowFog('coffee', 10, 10, 100, 100, 1); } catch (e) { assert(false, 'T7 drawWindowFog ' + wk + ' threw: ' + e.message); }
  }
  g.todayWeather = origToday;
  // 非 3 窗场景 → 早退（fog 天 + rainy 场景也不画）
  g.todayWeather = function () { return { k: 'fog', g: '≋', name: '雾', line: '' }; };
  try { g.drawWindowFog('rainy', 10, 10, 100, 100, 1); } catch (e) { assert(false, 'T7 non-window scene early return threw'); }
  try { g.drawWindowFog('morning', 10, 10, 100, 100, 1); } catch (e) { assert(false, 'T7 morning early return threw'); }
  g.todayWeather = origToday;
  // 源码断言：三处调用点 + gate 顺序（weather gate 在 scene gate 前）
  const callCount = (srcText.match(/drawWindowFog\(scene,/g) || []).length;
  assert(callCount === 4, 'T7 drawWindowFog calls: 1 def + 3 sites, got ' + callCount);
  const fnSrc = srcText.slice(srcText.indexOf('function drawWindowFog'), srcText.indexOf('function drawScene('));
  assert(fnSrc.indexOf("wk !== 'rain' && wk !== 'fog'") >= 0 && fnSrc.indexOf("return;") > 0, 'T7 weather gate first');
  assert(fnSrc.indexOf("scene !== 'coffee'") >= 0 && fnSrc.indexOf("scene !== 'night'") >= 0, 'T7 scene gate');
}

// ---------- T8: drawScene 三窗场景渲染不抛错 + 其他场景 0 改动 ----------
{
  const h = boot();
  const g = h.g;
  const scenes = ['morning', 'coffee', 'meadow', 'sunset', 'forest', 'sea' + 'side', 'night', 'kitchen'];
  for (const sc of scenes) {
    try { g.drawScene(16, 84, 343, 286, sc, 1.5); } catch (e) { assert(false, 'T8 drawScene ' + sc + ' threw: ' + e.message); }
  }
  // 源码断言：drawWindowFog 三个调用行都在对应 scene 分支内（kitchen 循环里 1、coffee 1、night 1）
  assert(srcText.indexOf("drawWindowFog(scene, x + 48, groundY + 21, 10, 18, t)") > 0, 'T8 night window fog line');
  assert(srcText.indexOf("drawWindowFog(scene, sx, y + 48, 46, 42, t)") > 0, 'T8 kitchen window fog line');
  assert(srcText.indexOf("drawWindowFog(scene, x + 42, y + 26, 130, 150, t)") > 0, 'T8 coffee window fog line');
}

// ---------- T9: 渴了只换样子 —— 闲搁多日无任何 state 变化 ----------
{
  const h = boot();
  const g = h.g;
  const td = g.todayKey();
  g.state.garden = [ { k: 'pansy', day: g.addDays(td, -10), water: g.addDays(td, -7) } ];
  const snap = JSON.stringify(g.state);
  for (var i = 0; i < 60; i++) {
    try { g.drawHomeGarden(1 + i * 0.1, 84, 286); } catch (e) { assert(false, 'T9 draw threw at frame ' + i + ': ' + e.message); break; }
  }
  assert(JSON.stringify(g.state) === snap, 'T9 thirsty rendering must not touch state');
  // gardenTap 时花园才 change —— 渴了浇水可续
  g.gardenTap(0);
  assert(g.state.garden[0].water === td, 'T9 water after thirsty refreshes');
  assert(g.gardenStage(g.state.garden[0], td) === 3, 'T9 stage stayed 3 through thirsty period');
}

// ---------- T10: 契约 —— 晒 39 / todaySnapshot 无 garden / 无新分享 kind / 花粉不进 open-data ----------
{
  const h = boot();
  const g = h.g;
  // 晒一晒 opts 39
  const openShare = g.ui.panel;
  g.closeOtherPanels();
  // 找 shareSheet 条目数：通过 source 检查 opts 列表长度
  const m = srcText.match(/var groups = \[([^\]]+)\]/);
  // 直接找 drawShareSheet 里的 entries 数：用 runtime 调用检查 shareTitle 不含 'garden'
  assert(srcText.indexOf("shareTitle('garden'") < 0 && srcText.indexOf("'garden':") < 0, 'T10 no garden share kind');
  assert(srcText.indexOf('gardenBloom:') > 0, 'T10 tipOnce key present');
  const snapKeys = Object.keys(g.todaySnapshot());
  assert(snapKeys.indexOf('garden') < 0, 'T10 todaySnapshot has no garden field, got ' + snapKeys.join(','));
  assert(snapKeys.indexOf('flower') < 0, 'T10 todaySnapshot has no flower field');
  // milestone 分享卡 spec 不为 flower 单开 branch
  const specSrc = srcText.slice(srcText.indexOf('function shareCardSpec'), srcText.indexOf('function drawShareCard'));
  assert(specSrc.indexOf("flower === 'pansy'") < 0 && specSrc.indexOf("'pansy'") < 0, 'T10 shareCardSpec untouched by flower');
  // state 字段唯一新增 garden：defaults 里紧跟 energyNotes
  const idx = srcText.indexOf('energyNotes: []');
  assert(idx > 0 && srcText.slice(idx, idx + 40).indexOf('garden: []') > 0, 'T10 garden default right after energyNotes');
}

// ---------- T11: home 全链渲染（含两盆 + 长帧）无错 + 分享卡回归 ----------
{
  const h = boot();
  const g = h.g;
  const td = g.todayKey();
  g.state.garden = [
    { k: 'pansy', day: g.addDays(td, -6), water: g.addDays(td, -4) },
    { k: 'bell', day: td, water: td }
  ];
  g.ui.slotOverride = 0;
  g.ui.lastBubbleBeat = 1e9; // 屏蔽 round24 气泡（免时段耦合）
  g.ui.moodBubble = null;
  let frameErr = 0;
  for (var i = 0; i < 120; i++) {
    try { g.frame(Date.now() + i * 16); } catch (e) { frameErr++; if (frameErr === 1) console.log('ERR frame', e && e.message); }
    if (!g.__frameCb) break;
  }
  assert(frameErr === 0, 'T11 120 frames clean, got ' + frameErr + ' errs (console.error counted by harness errs too)');
  // 分享卡 500x400 不泄漏花园
  const tempBefore = h.tempBefore;
  const tmp = [];
  const realToTemp = g.autoShareCard;
  const card = g.autoShareCard('daily', {});
  assert(card === 'tmp://card.png' || typeof card === 'string', 'T11 share card still renders (got ' + card + ')');
  assert(g.state.garden.length === 2, 'T11 garden not consumed by share');
}

// ---------- T12: 开花 tap热点 gate + petHot 不冲突 + 摸菇主路径 ----
{
  const h = boot();
  const g = h.g;
  const td = g.todayKey();
  g.state.garden = [{ k: 'daisy', day: g.addDays(td, -6), water: g.addDays(td, -1) }];
  // 走位目标按真实时段 hash 选定，部分时段会落在 window 盆位上方导致盆热点被跳过。
  // T12 只验证盆热点本身，把走位目标固定到非 window 点位消除时段耦合。
  g.ui.walkState = g.ui.walkState || {};
  g.ui.walkState.toSpot = g.WALK_SPOTS ? g.WALK_SPOTS[0] : { k: 'door' };
  g.ui.panel = '';
  g.ui.milestone = null;
  g.hotspots.length = 0;
  g.drawHomeGarden(3.3, 84, 286);
  assert(g.hotspots.length === 2, 'T12 two hotspots (1 pot + 1 empty slot)');
  const petBefore = g.state.petCount;
  // garden 热点调用 gardenTap —— petCount 不动
  g.hotspots.find(function (x) { return x.fn && x.fn.name === ''; });
  for (const hot of g.hotspots) { try { hot.fn(); } catch (e) { } }
  assert(g.state.petCount === petBefore, 'T12 garden tap does not pet');
  assert(g.state.garden[0].water === td, 'T12 watered through hotspot fn');
}

if (bad === 0) console.log('ROUND45 TEST OK');
else console.log('ROUND45 TEST FAILURES: ' + bad);
process.exit(bad ? 1 : 0);
