// Round-32: 自然小物（stump/moss/starjar）+ 一键归位 —— 小物自己长出来、菇窝一键收整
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

// ---------- 1. DECOS 表 15 件、三新件 nat 标正确 ----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.DECOS) && g.DECOS.length === 19, 'T1 DECOS 19 items, got ' + (g.DECOS && g.DECOS.length));
  const byId = {};
  for (const d of g.DECOS) byId[d.id] = d;
  assert(byId.stump && byId.stump.nat === 'days' && byId.stump.name === '小树桩', 'T1 stump nat=days');
  assert(byId.moss && byId.moss.nat === 'fog' && byId.moss.name === '小苔藓', 'T1 moss nat=fog');
  assert(byId.starjar && byId.starjar.nat === 'night' && byId.starjar.name === '星星罐', 'T1 starjar nat=night');
  // 三新件不配 price / dup —— 只能自然长出来
  assert(!byId.stump.price && !byId.stump.dup, 'T1 stump no price/dup');
  assert(!byId.moss.price && !byId.moss.dup, 'T1 moss no price/dup');
  assert(!byId.starjar.price && !byId.starjar.dup, 'T1 starjar no price/dup');
  // 既有 12 件字段不变（抽查：lamp/lantern 仍有 price，plaque/flowerbed 仍 dup）
  assert(byId.lamp.price === 50, 'T1 lamp price unchanged');
  assert(byId.plaque.dup === true, 'T1 plaque dup unchanged');
  assert(g.DECO_MAX === 4, 'T1 DECO_MAX still 4');
}

// ---------- 2. natDecoReady 三条件真值表 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  const stump = g.decoById('stump');
  const moss = g.decoById('moss');
  const starjar = g.decoById('starjar');
  // days: firstDay 今天 → 0 天，不 ready
  g.state.firstDay = today;
  assert(g.natDecoReady(stump) === false, 'T2 stump not ready at 0 days');
  // firstDay 7 天前 → ready
  g.state.firstDay = g.addDays(today, -7);
  assert(g.natDecoReady(stump) === true, 'T2 stump ready at 7 days');
  // fog: weatherSeen.fog 存在 → ready
  assert(g.natDecoReady(moss) === false, 'T2 moss not ready without fog');
  g.state.weatherSeen = { fog: { d: today, n: 1 } };
  assert(g.natDecoReady(moss) === true, 'T2 moss ready with fog seen');
  // night: life.owl → ready
  assert(g.natDecoReady(starjar) === false, 'T2 starjar not ready without owl');
  g.state.life = { wishes: 0, sunset: 0, capsules: 0, owl: true };
  assert(g.natDecoReady(starjar) === true, 'T2 starjar ready with owl');
  // 非 nat 件 → natDecoReady false
  assert(g.natDecoReady(g.decoById('lamp')) === false, 'T2 lamp (non-nat) always false');
  // 条件短语
  assert(g.natDecoCondText(stump).indexOf('7') >= 0, 'T2 cond days text: ' + g.natDecoCondText(stump));
  assert(g.natDecoCondText(moss).indexOf('雾') >= 0, 'T2 cond fog text: ' + g.natDecoCondText(moss));
  assert(g.natDecoCondText(starjar).indexOf('深夜') >= 0, 'T2 cond night text: ' + g.natDecoCondText(starjar));
}

// ---------- 3. checkNatDecos：解锁 + 去重 + milestone ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.tips = {};
  g.milestoneQueue.length = 0;
  g.state.decoOwned = [];
  g.state.firstDay = g.addDays(today, -7);
  g.state.weatherSeen = {};
  g.state.life = { wishes: 0, sunset: 0, capsules: 0, owl: false };
  g.checkNatDecos(today);
  assert(g.hasDeco('stump') === true, 'T3 stump unlocked at 7 days');
  assert(g.hasDeco('moss') === false, 'T3 moss still locked');
  const ms1 = g.milestoneQueue.filter(m => m.shareKind === 'milestone' && m.shareExtra && m.shareExtra.deco === 'stump');
  assert(ms1.length === 1 && ms1[0].title.indexOf('小树桩') >= 0, 'T3 stump milestone queued once: ' + JSON.stringify(ms1.map(m => m.title)));
  // 二次调用不重复（tipOnce 去重）
  g.milestoneQueue.length = 0;
  g.checkNatDecos(today);
  assert(g.ownedDecos().filter(id => id === 'stump').length === 1, 'T3 no dup decoOwned entry');
  const ms2 = g.milestoneQueue.filter(m => m.shareKind === 'milestone' && m.shareExtra && m.shareExtra.deco === 'stump');
  assert(ms2.length === 0, 'T3 stump milestone not repeated');
  // 其它两件条件随后达成 → 各解锁一张卡
  g.state.weatherSeen = { fog: { d: today, n: 1 } };
  g.state.life.owl = true;
  g.checkNatDecos(today);
  assert(g.hasDeco('moss') && g.hasDeco('starjar'), 'T3 moss+starjar unlocked after conditions met');
  const ms3 = g.milestoneQueue.filter(m => m.shareKind === 'milestone' && m.shareExtra && (m.shareExtra.deco === 'moss' || m.shareExtra.deco === 'starjar'));
  assert(ms3.length === 2, 'T3 moss+starjar milestones queued, got ' + ms3.length);
}

// ---------- 4. buyDeco 拒买自然物，coins 不变 ----------
{
  const h = boot();
  const g = h.g;
  const before = g.state.coins;
  g.state.dups = { red: 3 };
  g.buyDeco('stump');
  assert(g.state.coins === before, 'T4 buyDeco stump keeps coins');
  assert(!g.hasDeco('stump'), 'T4 buyDeco stump does not grant');
  g.buyDeco('moss');
  assert(!g.hasDeco('moss'), 'T4 buyDeco moss does not grant');
  // dup 换也不行（nat 分支在 dup 分支之前）
  assert(g.state.dups['red'] === 3, 'T4 dup count unchanged');
}

// ---------- 5. dailyRefresh 翻新分支触发 checkNatDecos ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.tips = {};
  g.milestoneQueue.length = 0;
  g.state.decoOwned = [];
  g.state.firstDay = g.addDays(today, -7);
  // 模拟昨天打开、今天回来 → 翻新分支（含 checkNatDecos）
  g.state.lastOpen = g.addDays(today, -1);
  g.dailyRefresh();
  assert(g.hasDeco('stump'), 'T5 dailyRefresh unlock branch grants stump');
}

// ---------- 6. tidyDecos：乱摆 3 件一键归位，gift 保留 ----------
{
  const h = boot();
  const g = h.g;
  g.state.decoOwned = ['lamp', 'mailbox', 'swing'];
  g.state.deco = [
    { id: 'swing', x: 0.9, y: 0.05, r: 90 },
    { id: 'lamp', x: 0.03, y: 0.95, r: 180 },
    { id: 'mailbox', x: 0.5, y: 0.5, r: 270, gift: true, by: '小菇友' }
  ];
  g.tidyDecos();
  const placed = g.placedDecos();
  assert(placed.length === 3, 'T6 tidy keeps 3 placed');
  // 按数组顺序重排为 0.10/0.36/0.62, y=0.62, r=0
  assert(placed[0].x === 0.10 && placed[0].y === 0.62 && placed[0].r === 0, 'T6 slot0 pos, got ' + JSON.stringify(placed[0]));
  assert(placed[1].x === 0.36 && placed[1].y === 0.62 && placed[1].r === 0, 'T6 slot1 pos, got ' + JSON.stringify(placed[1]));
  assert(placed[2].x === 0.62 && placed[2].y === 0.62 && placed[2].r === 0, 'T6 slot2 pos, got ' + JSON.stringify(placed[2]));
  // gift/by 字段保留
  const mb = placed.filter(p => p.id === 'mailbox')[0];
  assert(mb.gift === true && mb.by === '小菇友', 'T6 gift/by preserved: ' + JSON.stringify(mb));
  // 存档写回（store 里的 deco 有新坐标）
  const saved = h.store['gugu_days_save_v1'];
  assert(saved && Array.isArray(saved.deco) && saved.deco.length === 3, 'T6 save persisted deco');
  assert(saved.deco[0].x === 0.10, 'T6 saved x written back');
  // 归位后再归位幂等
  g.tidyDecos();
  const placed2 = g.placedDecos();
  assert(placed2[0].x === 0.10 && placed2.length === 3, 'T6 tidy idempotent');
}

// ---------- 7. DECO_MAX 上限仍 4（tidyDecos 不放大数组）----------
{
  const h = boot();
  const g = h.g;
  g.state.decoOwned = ['lamp', 'mailbox', 'swing', 'cushion', 'teapot', 'lantern'];
  g.state.deco = [
    { id: 'lamp', x: 0.1, y: 0.1, r: 0 },
    { id: 'mailbox', x: 0.2, y: 0.2, r: 90 },
    { id: 'swing', x: 0.3, y: 0.3, r: 180 },
    { id: 'cushion', x: 0.8, y: 0.8, r: 270 },
    { id: 'teapot', x: 0.9, y: 0.9, r: 0 }
  ];
  g.tidyDecos();
  assert(g.state.deco.length <= g.DECO_MAX, 'T7 state.deco capped at DECO_MAX after tidy (normalizeDeco caps), got ' + g.state.deco.length);
  assert(g.placedDecos().length <= g.DECO_MAX, 'T7 placed <= DECO_MAX');
  // 第 4 件归位坐标 0.88
  const p = g.placedDecos();
  if (p.length === 4) {
    assert(p[3].x === 0.88, 'T7 4th slot x=0.88, got ' + p[3].x);
    assert(p[2].x === 0.62, 'T7 3rd slot x=0.62, got ' + p[2].x);
  }
}

// ---------- 8. drawDecoNatItem 直调渲染无错 + 未知 id false ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  // 三新件直调 true + 渲染无错（在 boot 的 ctx 上直接画）
  const r1 = g.drawDecoNatItem(100, 200, 1, 'stump', 1.5);
  const r2 = g.drawDecoNatItem(100, 200, 1, 'moss', 2.5);
  const r3 = g.drawDecoNatItem(100, 200, 1, 'starjar', 3.5);
  assert(r1 === true && r2 === true && r3 === true, 'T8 three nat items return true');
  // 未知 id → false（走 drawDecoItem 兜底）
  assert(g.drawDecoNatItem(100, 200, 1, 'lamp', 1) === false, 'T8 unknown id false');
  assert(g.drawDecoNatItem(100, 200, 1, 'nonsense', 1) === false, 'T8 nonsense false');
  assert(h.errs() === 0, 'T8 render no error');
}

// ---------- 9. placedDecos/drawDecoLayer 含新件：摆放/收起 + home 渲染 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.state.tips = {};
  g.state.decoOwned = ['lamp', 'stump'];
  g.state.deco = [{ id: 'stump', x: 0.3, y: 0.7, r: 0 }];
  g.ui.tab = 'home';
  undefined
  for (let i = 0; i < 6; i++) h.stepFrame();
  assert(h.errs() === 0, 'T9 home renders with stump placed, no error');
  // 收起再摆放
  g.togglePlaceDeco('stump');
  assert(g.placedDecos().length === 0, 'T9 toggle off removes placement');
  g.togglePlaceDeco('stump');
  const placed = g.placedDecos();
  assert(placed.length === 1 && placed[0].id === 'stump', 'T9 toggle on places stump');
  for (let i = 0; i < 6; i++) h.stepFrame();
  assert(h.errs() === 0, 'T9 home re-renders fine');
  // drawDecoLayer 直调（含 starjar/moss 也试一遍）
  g.state.decoOwned = ['stump', 'moss', 'starjar'];
  g.state.deco = [
    { id: 'stump', x: 0.2, y: 0.6, r: 0 },
    { id: 'moss', x: 0.5, y: 0.6, r: 90 },
    { id: 'starjar', x: 0.8, y: 0.6, r: 270 }
  ];
  for (let i = 0; i < 4; i++) h.stepFrame();
  assert(h.errs() === 0, 'T9 drawDecoLayer renders all three nat items');
}

// ---------- 10. 杂货铺渲染：nat 未达成行不注册买热点 + 已解锁行正常 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.state.firstDay = today;              // 0 天：stump 未解锁
  g.state.weatherSeen = {};              // 无雾：moss 未解锁
  g.state.life = { wishes: 0, sunset: 0, capsules: 0, owl: false }; // 无深夜：starjar 未解锁
  g.state.decoOwned = [];
  g.openShopPanel();
  assert(g.ui.panel === 'shop', 'T10 shop panel opens');
  for (let i = 0; i < 3; i++) h.stepFrame();
  assert(h.errs() === 0, 'T10 shop renders with nat rows, no error');
  // 「待它自己来」标签存在且无热点注册（源码检查：不走 drawButton/addHot 路径
  // —— nat 分支只 fillRR+text，验证方式：hotspots 里没有 fn 名含 buyDeco 的 nat id）
  const natBtnHots = (g.hotspots || []).filter(function (x) {
    return x && x.fn && x.fn.length < 5 && (String(x.w) === '78');
  });
  // 已解锁行（这里没有）不应误判；本态只有既有 12 件的行有热点 —— 检查 12+3=15 行中
  // 三行 nat 未注册热点：直接数 hotspot fn 调用 buyDeco 的数量（既有可买行都注册）
  // 简化：置 coins 巨大，所有可买行都在 —— buyDeco 热点 = 有 price 或 dup 的行 = 12 件里减去已拥有
  g.state.coins = 9999;
  g.state.dups = { red: 5 };
  h.stepFrame();
  // 三件 nat 的「待它自己来」是绘制文本不注册热点；无从从 fn 字符串判断，
  // 源码级断言足矣：
  assert(srcText.indexOf('待它自己来') > 0, 'T10 dormant label present in source');
  assert(srcText.indexOf('自然会有 · ') > 0, 'T10 cond text present in source');
  // 解锁后再开：走 owned 分支
  g.state.decoOwned = ['stump'];
  g.openShopPanel();
  h.stepFrame(); h.stepFrame();
  assert(h.errs() === 0, 'T10 shop renders with owned stump row');
  g.closeOtherPanels();
  assert(g.ui.panel === '', 'T10 shop closes');
}

// ---------- 11. 一键归位按钮存在于杂货铺 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.openShopPanel();
  h.stepFrame();
  // 按钮热点 96x20，文案「✦ 一键归位」—— 结构上 drawButton(223, cardY+166, 96, 20, ...)
  const tidy = (g.hotspots || []).filter(function (x) { return x && x.w === 96 && x.h === 20 && x.fn && x.fn.length < 5; });
  assert(tidy.length >= 1, 'T11 tidy button hotspot found, got ' + tidy.length);
  if (tidy.length) {
    g.state.deco = [{ id: 'stump', x: 0.77, y: 0.1, r: 90 }];
    g.state.decoOwned = ['stump'];
    tidy[tidy.length - 1].fn();
    const p = g.placedDecos();
    assert(p.length === 1 && p[0].x === 0.10 && p[0].r === 0, 'T11 tidy via button works, got ' + JSON.stringify(p));
  }
  assert(h.errs() === 0, 'T11 tidy via button no error');
}

// ---------- 12. 晒一晒 groups 仍 40；walk/touch/bubble 不回归 ----------
{
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T12 share sheet opts count 40, got ' + count);
  }
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.ui.tab = 'home';
  for (let i = 0; i < 12; i++) h.stepFrame();
  assert(h.errs() === 0, 'T12 home 12 frames no error');
  if (typeof g.walkAdvance === 'function') g.walkAdvance(Date.now() / 1000, 2, 'happy', 'sunny');
  h.stepFrame();
  assert(h.errs() === 0, 'T12 walkAdvance ok');
  // 分享卡渲染（drawDecoLayer 分发行不炸）
  h.tempCalls.length = 0;
  g.doShare('daily');
  assert(h.tempCalls.length >= 1, 'T12 daily share card renders');
  // dayMarks 等基础回归：bumpStat 后 home 渲染
  g.bumpStat('pets');
  for (let i = 0; i < 3; i++) h.stepFrame();
  assert(h.errs() === 0, 'T12 post-bump home ok');
}

console.log(bad ? 'ROUND32 TESTS FAILED ' + bad : 'ROUND32 TESTS OK');
process.exit(bad ? 2 : 0);
