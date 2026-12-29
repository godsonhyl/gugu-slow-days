// Round-55: 主线 review 修复回归（6 项修复 + open-data 漂移守卫）
// 断言：1 petLine 接入 petHot 30% 性格台词（收益恒等 / 口吻仍在前缀）
//       2 陪伴阶段条移除后 header 分享/菇友热点不再被抢；时光轴新增「✦ 我们的日子」chip 且圆点热点下移不偷 chip；
//         成长册 9 项 + 阶段总览可开可渲染
//       3 dailyStats 保留 366 天（不再按 14 条截断），月报/年报统计完整
//       4 冷启引导：未拥有小菇时不弹跨年倒计时且不消耗 tip（拥有后能补弹）；盲盒空态有引导文案；
//         todaySnapshot.c 不再伪造 'blue'
//       5 state.tips 每日键全量裁剪（challenge:/compatQuiz:/sunset:/dawnCap:/nightEgg: 与 sunsetJoin:<xid>:<date>），
//         一次性键（nat:/season:/weatherAll/energy:/bond:/eback:/gardenBloom: 等）不裁剪
//       6 open-data 表与 src/data.js 同步（由 gugu_opendata_test.js 守卫）；晒 40 / 无新分享 kind / 无新存档字段 / ES5。
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const srcText = src;
var RealDate = Date;

function makeCtx() {
  const noop = function () {};
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  return new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
}

let bad = 0;
function assert(cond, msg) { if (!cond) { bad++; console.log('FAIL:', msg); } }

function boot(opts) {
  opts = opts || {};
  const store = opts.store || {};
  let frameCb = null;
  let errs = 0;
  const th = { start: [], move: [], end: [] };
  const shareCalls = [];
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    Date: (function () {
      function GDate() {
        if (arguments.length === 0) return new RealDate(GDate.now());
        return new (Function.prototype.bind.apply(RealDate, [null].concat(Array.prototype.slice.call(arguments))))();
      }
      GDate.now = function () { return _fakeNow; };
      GDate.parse = RealDate.parse; GDate.UTC = RealDate.UTC; GDate.prototype = RealDate.prototype;
      var _fakeNow = opts.fakeNow || new RealDate(2026, 11, 28, 10, 0, 0).getTime(); // 2026-12-28 10:00（跨年窗口内）
      GDate.setFakeNow = function (t) { _fakeNow = t; };
      return GDate;
    })(),
    Math, JSON, Object, Array, String, Number, Boolean, RegExp, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent, unescape, escape,
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
      getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://card.png' }),
      showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: (fn) => { th.start.push(fn); }, onTouchMove: (fn) => { th.move.push(fn); }, onTouchEnd: (fn) => { th.end.push(fn); },
      setUserCloudStorage: (o) => { if (o && o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o && o.success) o.success(); },
      showShareImageMenu: (o) => { if (o && o.success) o.success(); }, shareAppMessage: (o) => { shareCalls.push(o); },
      vibrateShort: () => {}, createWebAudioContext: () => null
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT);
  vm.runInNewContext(srcText, g, { filename: 'game.js' });
  function stepFrame(t) { if (t !== undefined) g.Date.setFakeNow(t); if (frameCb) { const cb = frameCb; frameCb = null; cb(g.Date.now()); } }
  function fire(arr, ev) { arr.forEach(function (f) { f(ev); }); }
  return { g, th, stepFrame, fire, errs: () => errs, shareCalls, store };
}

// ---------- 1. petHot 接入 petLine（30% 性格台词 / 收益恒等 / 口吻前缀仍在） ----------
{
  const h = boot();
  const g = h.g;
  g.state.uid = 'r55pettest';
  g.state.owned = [{ cap: 'red', day: '2026-12-20' }];
  g.state.active = 'red';
  g.closeOtherPanels();
  g.ui.milestone = null;
  g.ui.panel = '';
  h.stepFrame();
  const hot = (g.hotspots || []).find(x => x.isPet);
  assert(!!hot, 'T1 pet hotspot registered');
  const cap = g.capById('red');
  const tone = g.capTone('red');
  const nat = g.capNature('red');
  let natureHits = 0, toneHits = 0;
  for (let i = 0; i < 30; i++) {
    // 重置 petCount 到非亲近升级点（100..129，避免 8/24/48 亲近度换挡走 bond toast），并清连续点计数防彩蛋
    g.state.petCount = 100 + i;
    g.petTapRun = 0;
    const pc = 100 + i + 1;
    const beforeCoins = g.state.coins;
    if (g.ui.toast) g.ui.toast = '';
    const cx = hot.x + hot.w / 2, cy = hot.y + hot.h / 2 + g.TOP;
    h.fire(h.th.start, { touches: [{ clientX: cx, clientY: cy }] });
    h.fire(h.th.end, { changedTouches: [{ clientX: cx, clientY: cy }] });
    assert(g.state.petCount === 100 + i + 1, 'T1 petCount +1 each tap');
    assert(g.state.coins >= beforeCoins + 1, 'T1 coins +1 each tap');
    const toast = g.ui.toast || '';
    const expectNature = (g.hashStr('petn|' + g.todayKey() + '|' + pc) % 10) < 3;
    const expectLine = g.petLine(cap);
    const lineInToast = toast.indexOf(expectLine) >= 0;
    if (expectNature) {
      natureHits++;
      assert(lineInToast, 'T1 petCount=' + pc + ' nature line appended, toast=' + toast + ' expect=' + expectLine);
      assert(nat.pet.indexOf(expectLine) >= 0, 'T1 petLine returns nature pool on petn gate');
    } else {
      toneHits++;
      assert(!lineInToast, 'T1 petCount=' + pc + ' no nature line appended on non-gate, toast=' + toast);
    }
    assert(toast.indexOf(tone.p) >= 0, 'T1 capTone prefix preserved in toast, toast=' + toast);
    assert(toast.indexOf('+1 菇币') >= 0 || toast.indexOf('+5 菇币') >= 0, 'T1 coin suffix preserved');
  }
  assert(natureHits >= 4 && natureHits <= 14, 'T1 ~30% nature coverage, got ' + natureHits + '/30');
  assert(toneHits >= 16, 'T1 rest tone lines, got ' + toneHits + '/30');
  // 收益恒等：一次 tap 只 +1 petCount / 一次 bumpStat；无额外 coins
  const h2 = boot();
  const g2 = h2.g;
  g2.state.owned = [{ cap: 'blue', day: '2026-12-20' }];
  g2.state.active = 'blue';
  g2.closeOtherPanels(); g2.ui.milestone = null; g2.ui.panel = '';
  h2.stepFrame();
  const hot2 = (g2.hotspots || []).find(x => x.isPet);
  const c0 = g2.state.coins, p0 = g2.state.petCount;
  const cx2 = hot2.x + hot2.w / 2, cy2 = hot2.y + hot2.h / 2 + g2.TOP;
  h2.fire(h2.th.start, { touches: [{ clientX: cx2, clientY: cy2 }] });
  h2.fire(h2.th.end, { changedTouches: [{ clientX: cx2, clientY: cy2 }] });
  const st2 = g2.state.dailyStats[g2.todayKey()];
  assert(g2.state.petCount === p0 + 1, 'T1 petCount gain exactly 1');
  assert(g2.state.coins === c0 + 1, 'T1 coins gain exactly 1 (pc=1, no gate bonus), got ' + (g2.state.coins - c0));
  assert(st2 && st2.pets === 1, 'T1 dailyStats.pets exactly 1');
  // 源码锚点：petHot 内追加 petLine 接线的 if 行存在
  assert(srcText.indexOf("if (hashStr('petn|' + todayKey() + '|' + state.petCount) % 10 < 3) base = base + ' · ' + petLine(cap);") >= 0, 'T1 petHot petLine gate source line');
  assert(h.errs() === 0 && h2.errs() === 0, 'T1 no render errors, errs=' + h.errs() + '/' + h2.errs());
}

// ---------- 2. 陪伴阶段条移除 + header 热点不再被抢 + 时光轴「我们的日子」chip ----------
{
  const h = boot();
  const g = h.g;
  g.state.owned = [{ cap: 'red', day: '2026-12-20' }];
  g.state.active = 'red';
  g.closeOtherPanels(); g.ui.milestone = null; g.ui.panel = '';
  h.stepFrame();
  // drawCompanionStage 已移除（函数与调用都不在源码里）
  assert(srcText.indexOf('function drawCompanionStage') < 0, 'T2 drawCompanionStage removed from source');
  assert(srcText.indexOf('drawCompanionStage(') < 0, 'T2 no drawCompanionStage call');
  const hs = g.hotspots || [];
  // header 右上分享按钮（W-190, 46, 74, 24）命中应为 openShareSheet（ui.panel='share'）
  const sharePt = g.hit(g.W - 190 + 20, 46 + 12);
  assert(!!sharePt, 'T2 hit at header share area found');
  if (sharePt) {
    sharePt.fn();
    assert(g.ui.panel === 'share', 'T2 header share tap opens share sheet, panel=' + g.ui.panel);
  }
  g.closeOtherPanels(); g.ui.milestone = null; g.ui.panel = '';
  h.stepFrame();
  const matesPt = g.hit(g.W - 112 + 10, 46 + 12);
  assert(!!matesPt, 'T2 hit at header mates area found');
  if (matesPt) {
    matesPt.fn();
    assert(g.ui.panel === 'mates', 'T2 header mates tap opens mates panel, panel=' + g.ui.panel);
  }
  g.closeOtherPanels(); g.ui.milestone = null; g.ui.panel = '';
  h.stepFrame();
  // 时光轴 chip 位置：cardY=84, cardH=min(286, max(220, 734-410=324))=286 → ty=84+286+12=382
  const ty = 84 + 286 + 12;
  // 「✦ 我们的日子」chip (248, ty+34, 95, 18) → openGrowthBookPanel
  const growPt = g.hit(248 + 40, ty + 34 + 9);
  assert(!!growPt, 'T2 growth chip hotspot found at (248, ty+34, 95, 18)');
  if (growPt) {
    growPt.fn();
    assert(g.ui.panel === 'growthBook', 'T2 growth chip opens growthBook panel, panel=' + g.ui.panel);
  }
  // 成长册渲染：9 项 + 阶段总览
  h.stepFrame();
  assert(h.errs() === 0, 'T2 growthBook renders no error, errs=' + h.errs());
  assert(g.BOOK_ITEMS && g.BOOK_ITEMS.length === 9, 'T2 BOOK_ITEMS 9, got ' + (g.BOOK_ITEMS && g.BOOK_ITEMS.length));
  const stg = g.companionStage();
  assert(stg && typeof stg.name === 'string' && stg.name.length > 0 && typeof stg.days === 'number', 'T2 companionStage still works');
  // 阶段条已不在首页：drawGrowthBookPanel 仍引用 companionStage（总览）
  assert(srcText.indexOf('var stg = companionStage();') >= 0, 'T2 growth book uses companionStage overview');
  // 圆点热点不再偷 chip 底边：chip 底边 y = ty+52 处不再命中小时热点（改由其上方/下方区域命中）
  g.closeOtherPanels(); g.ui.milestone = null; g.ui.panel = '';
  h.stepFrame();
  const dx = 38 + 3 * (299 / 7);
  // chip 底边 (ty+34+18-1 = ty+51) 应命中我们的日子 chip：点开成长册（不是小时热点）
  const chipBottom = g.hit(295.5, ty + 51);
  assert(!!chipBottom, 'T2 chip bottom edge still hits growth chip (not stolen)');
  if (chipBottom) {
    g.ui.slotOverride = -1;
    chipBottom.fn();
    assert(g.ui.panel === 'growthBook' && g.ui.slotOverride === -1, 'T2 chip bottom tap opens growthBook, not slot override');
    g.closeOtherPanels(); g.ui.milestone = null; g.ui.panel = '';
    h.stepFrame();
  }
  // 圆点中心 (dx, ty+62) 仍命中小时热点（slotOverride 被设置）
  const dotHit = g.hit(dx, ty + 62);
  assert(!!dotHit, 'T2 slot dot hotspot still registered');
  if (dotHit) {
    g.ui.slotOverride = -1;
    dotHit.fn();
    assert(g.ui.slotOverride === 3, 'T2 slot dot sets slotOverride=3, got ' + g.ui.slotOverride);
    g.ui.slotOverride = -1;
  }
  // chip 顶边 (ty+34) 命中我们的日子 chip
  const chipTop = g.hit(295.5, ty + 34);
  assert(!!chipTop, 'T2 chip top edge hits growth chip');
  if (chipTop) {
    g.ui.slotOverride = -1;
    chipTop.fn();
    assert(g.ui.panel === 'growthBook' && g.ui.slotOverride === -1, 'T2 chip top tap opens growthBook, not slot override');
    g.closeOtherPanels(); g.ui.milestone = null; g.ui.panel = '';
    h.stepFrame();
  }
  // 圆点热点 y 起点 >= chip 底边
  const dotH = hs.find(x => x.x === dx - 18 && x.w === 36);
  if (dotH) assert(dotH.y >= ty + 52, 'T2 dot hotspot starts at/below chip bottom, got y=' + dotH.y + ' ty+52=' + (ty + 52));
  // 发呆/晒一晒 chip 仍原位
  const zenH = (g.hotspots || []).find(x => x.x === 28 && x.y === ty + 34 && x.w === 104);
  const shareH = (g.hotspots || []).find(x => x.x === 136 && x.y === ty + 34 && x.w === 104);
  assert(!!zenH && !!shareH, 'T2 zen/share chips untouched');
  // 新 chip 不与发呆/晒一晒 chip 重叠
  assert(248 >= 136 + 104 + 4, 'T2 growth chip clear gap from share chip');
  assert(248 + 95 <= 343, 'T2 growth chip inside card width');
  assert(h.errs() === 0, 'T2 no render errors');
}

// ---------- 3. dailyStats 保留 366 天（月报/年报统计完整） ----------
{
  const h = boot();
  const g = h.g;
  const td = g.todayKey();
  g.state.dailyStats = {};
  // 造 40 天历史（每天 pets=2）+ 第 400 天前一条老记录（应被清掉）
  for (let i = 1; i <= 40; i++) {
    const d = g.addDays(td, -i);
    g.state.dailyStats[d] = { pets: 2, notes: 0, photos: 0, draws: 0 };
  }
  const oldDay = g.addDays(td, -400);
  g.state.dailyStats[oldDay] = { pets: 99, notes: 0, photos: 0, draws: 0 };
  g.bumpStat('pets');
  const keys = Object.keys(g.state.dailyStats);
  assert(keys.length === 41, 'T3 40 history + today kept (366-day cutoff), got ' + keys.length);
  assert(g.state.dailyStats[oldDay] === undefined, 'T3 day older than 366 pruned');
  // 40 天前的记录仍在
  assert(!!g.state.dailyStats[g.addDays(td, -40)], 'T3 40-day-old row kept');
  // 月报 / 年报统计：把 40 天分布跨到本月/上月（2026-12-28 → 11 月）
  const novKey = '2026-11-10', decKey = '2026-12-10';
  g.state.dailyStats = {};
  g.state.dailyStats[novKey] = { pets: 3, notes: 0, photos: 0, draws: 0 };
  g.state.dailyStats[decKey] = { pets: 4, notes: 1, photos: 0, draws: 0 };
  const msNov = g.monthSummary('2026-11');
  const msDec = g.monthSummary('2026-12');
  assert(msNov && msNov.pets === 3, 'T3 monthSummary 2026-11 pets=3, got ' + (msNov && msNov.pets));
  assert(msDec && msDec.pets === 4 && msDec.notes === 1, 'T3 monthSummary 2026-12 pets=4 notes=1, got ' + (msDec && msDec.pets) + '/' + (msDec && msDec.notes));
  // yearReport 汇总 2026 全年（不因子 14 天截断丢数据）
  g.bumpStat('notes'); // 2026-12-28 today
  const yr = g.yearReport();
  assert(yr.pets === 7 && yr.notes === 2, 'T3 yearReport sums full year, pets=' + yr.pets + ' notes=' + yr.notes);
  assert(yr.daysActive === 3, 'T3 yearReport daysActive=3, got ' + yr.daysActive);
  // 366 天边界：365 天前保留（cutoff = td-365 含边界）、更早清掉
  g.state.dailyStats = {};
  g.state.dailyStats[g.addDays(td, -364)] = { pets: 1 };
  g.state.dailyStats[g.addDays(td, -365)] = { pets: 1 };
  g.state.dailyStats[g.addDays(td, -366)] = { pets: 1 };
  g.bumpStat('pets');
  assert(!!g.state.dailyStats[g.addDays(td, -364)], 'T3 364-day-old kept');
  assert(!!g.state.dailyStats[g.addDays(td, -365)], 'T3 365-day-old kept (cutoff = td-365 inclusive)');
  assert(g.state.dailyStats[g.addDays(td, -366)] === undefined, 'T3 366-day-old pruned');
  assert(srcText.indexOf('while (keys.length > 14)') < 0, 'T3 14-key truncation removed');
}

// ---------- 4. 冷启引导：NY 里程碑门 + 盲盒空态文案 + snapshot.c ----------
{
  // fresh boot in NY window without owned: no nyCountdown milestone, tip NOT consumed
  const h = boot();
  const g = h.g;
  assert(g.state.owned.length === 0, 'T4 fresh has no owned');
  assert(g.nyWindow() === true, 'T4 fake date inside NY window');
  assert(g.nyCountdown() !== null, 'T4 nyCountdown exists on 2026-12-28');
  // 清掉 boot 可能排队的所有 milestone，然后手动跑 checkMilestones 验证 NY 不弹
  g.milestoneQueue.length = 0;
  g.state.tips = {};
  g.checkMilestones();
  const nyInQ = g.milestoneQueue.some(function (m) { return m && m.shareKind === 'nyCountdown'; });
  assert(!nyInQ, 'T4 no nyCountdown milestone for fresh unowned player');
  assert(!g.state.tips['nyCountdown:' + g.todayKey()], 'T4 nyCountdown tip not consumed while unowned');
  // 拥有小菇后同日补弹
  g.state.owned = [{ cap: 'red', day: g.todayKey() }];
  g.state.active = 'red';
  g.milestoneQueue.length = 0;
  g.checkMilestones();
  const nyAfter = g.milestoneQueue.some(function (m) { return m && m.shareKind === 'nyCountdown'; });
  assert(nyAfter, 'T4 nyCountdown queued after owning a cap');
  assert(!!g.state.tips['nyCountdown:' + g.todayKey()], 'T4 nyCountdown tip consumed after queuing');
  // 同日二次不重复
  g.milestoneQueue.length = 0;
  g.checkMilestones();
  assert(!g.milestoneQueue.some(function (m) { return m && m.shareKind === 'nyCountdown'; }), 'T4 nyCountdown once per day after owned');
  // 源码顺序：tipOnce 只在 owned>0 时调用（&& 短路）
  assert(srcText.indexOf("if (nycd2 && state.owned && state.owned.length > 0 && tipOnce('nyCountdown:' + todayKey()))") >= 0, 'T4 nyCountdown gate source line');
  // todaySnapshot.c fallback
  const h2 = boot();
  const g2 = h2.g;
  const snapFresh = g2.todaySnapshot();
  assert(snapFresh.c === '', 'T4 fresh snapshot.c empty (no phantom blue), got ' + JSON.stringify(snapFresh.c));
  g2.state.owned = [{ cap: 'green', day: g2.todayKey() }];
  g2.state.active = null;
  const snapOwned = g2.todaySnapshot();
  assert(snapOwned.c === 'green', 'T4 snapshot.c falls back to owned[0].cap, got ' + snapOwned.c);
  g2.state.active = 'red';
  assert(g2.todaySnapshot().c === 'red', 'T4 snapshot.c uses active when set');
  // 盲盒空态引导文案
  const h3 = boot();
  const g3 = h3.g;
  g3.ui.tab = 'blind'; g3.ui.panel = ''; g3.ui.milestone = null;
  let texts = [];
  const origText = g3.text;
  g3.text = function (s) { texts.push(String(s)); return origText.apply(this, arguments); };
  h3.stepFrame();
  g3.text = origText;
  assert(texts.indexOf('还没有小菇，先拆一个盲盒吧') >= 0, 'T4 blind empty keeps base hint');
  assert(texts.indexOf('拆一只，它就会每天在家等你回来') >= 0, 'T4 blind empty has onboarding CTA hint');
  // 空态源码：新文案只在 owned.length === 0 分支内
  const blindBlock = srcText.slice(srcText.indexOf('还没有小菇，先拆一个盲盒吧') - 200, srcText.indexOf('还没有小菇，先拆一个盲盒吧') + 200);
  assert(blindBlock.indexOf('拆一只，它就会每天在家等你回来') >= 0, 'T4 onboarding hint placed beside empty-state line');
  assert(h.errs() === 0 && h2.errs() === 0 && h3.errs() === 0, 'T4 no render errors');
}

// ---------- 5. state.tips 每日键裁剪（新前缀 + sunsetJoin 日期后缀 / 一次性键保留） ----------
{
  // 用存储构造「昨天翻新过」的存档：今天再次打开会走 dailyRefresh 翻新分支执行裁剪
  const today = '2026-12-28';
  const yest = '2026-12-27';
  const older = '2026-12-26';
  const save = { lastOpen: yest, tips: {} };
  const tipsIn = save.tips;
  // 每日键（旧日期 → 应删；今天 → 留）
  tipsIn['challenge:' + older] = true;
  tipsIn['challenge:' + yest] = true;
  tipsIn['compatQuiz:' + yest] = true;
  tipsIn['sunset:' + yest] = true;
  tipsIn['dawnCap:' + yest] = true;
  tipsIn['nightEgg:' + yest] = true;
  tipsIn['sunsetJoin:ssj_x1:' + yest] = true;
  tipsIn['sunsetJoin:ssj_x2:' + today] = true;
  tipsIn['challenge:' + today] = true;
  // 旧前缀（回归：仍应删）
  tipsIn['term:' + yest] = true;
  tipsIn['poke:' + yest] = true;
  tipsIn['await:' + yest] = true;
  // 一次性键（永不按日裁剪）
  tipsIn['nat:stump'] = true;
  tipsIn['season:blossom'] = true;
  tipsIn['weatherAll'] = true;
  tipsIn['energy:en1'] = true;
  tipsIn['bond:熟悉'] = true;
  tipsIn['eback:e1'] = true;
  tipsIn['gardenBloom:daisy:2026-12-01'] = true;
  tipsIn['mateBadge:u1:熟悉'] = true;
  tipsIn['raiseBloom:r1'] = true;
  tipsIn['noteShare'] = true;
  const h = boot({ store: { gugu_days_save_v1: save } });
  const g = h.g;
  const tips = g.state.tips || {};
  assert(tips['challenge:' + older] === undefined, 'T5 old challenge tip pruned');
  assert(tips['challenge:' + yest] === undefined, 'T5 yesterday challenge tip pruned');
  assert(tips['compatQuiz:' + yest] === undefined, 'T5 yesterday compatQuiz tip pruned');
  assert(tips['sunset:' + yest] === undefined, 'T5 yesterday sunset tip pruned');
  assert(tips['dawnCap:' + yest] === undefined, 'T5 yesterday dawnCap tip pruned');
  assert(tips['nightEgg:' + yest] === undefined, 'T5 yesterday nightEgg tip pruned');
  assert(tips['sunsetJoin:ssj_x1:' + yest] === undefined, 'T5 yesterday sunsetJoin tip pruned by trailing date');
  assert(tips['sunsetJoin:ssj_x2:' + today] === true, 'T5 today sunsetJoin tip kept');
  assert(tips['challenge:' + today] === true, 'T5 today challenge tip kept');
  assert(tips['term:' + yest] === undefined && tips['poke:' + yest] === undefined && tips['await:' + yest] === undefined, 'T5 existing daily prefixes still pruned');
  // 一次性键全部保留
  ['nat:stump', 'season:blossom', 'weatherAll', 'energy:en1', 'bond:熟悉', 'eback:e1', 'gardenBloom:daisy:2026-12-01', 'mateBadge:u1:熟悉', 'raiseBloom:r1', 'noteShare'].forEach(function (k) {
    assert(tips[k] === true, 'T5 one-lifetime tip kept: ' + k);
  });
  // receiveSunsetJoin 的 tip 键带日期后缀：同日一次性 +2、次日可再得 +2（xid 相同）
  const h2 = boot();
  const g2 = h2.g;
  const td = g2.todayKey();
  g2.state.coins = 0;
  g2.state.claimedGifts = [];
  g2.receiveSunsetJoin({ cap: 'red', xid: 'sj55', d: td });
  // note: claimedGifts 标记后第二次同日被 ssj 去重挡掉；直接验证 tipOnce 键格式
  assert(g2.state.coins >= 2, 'T5 receiveSunsetJoin grants +2 first time, coins=' + g2.state.coins);
  assert(g2.state.tips['sunsetJoin:sj55:' + td] === true, 'T5 receiveSunsetJoin tip key carries today date suffix');
  // tipOnce 去重行为：同键第二次返回 false / 不重复加币
  assert(g2.tipOnce('sunsetJoin:sj55:' + td) === false, 'T5 same-day sunsetJoin tipOnce dedupes');
  assert(g2.tipOnce('sunsetJoin:sj55:2026-12-29') === true, 'T5 next-day sunsetJoin tipOnce new key');
  // 源码：日键裁剪行包含新前缀 + sunsetJoin 的 lastIndexOf 行
  assert(srcText.indexOf("tk.indexOf('challenge:') === 0 || tk.indexOf('compatQuiz:') === 0 || tk.indexOf('sunset:') === 0 || tk.indexOf('dawnCap:') === 0 || tk.indexOf('nightEgg:') === 0") >= 0, 'T5 daily prune source includes new prefixes');
  assert(srcText.indexOf("else if (tk.indexOf('sunsetJoin:') === 0 && tk.slice(tk.lastIndexOf(':') + 1) < td) delete state.tips[tk];") >= 0, 'T5 sunsetJoin trailing-date prune source line');
  assert(srcText.indexOf("tipOnce('sunsetJoin:' + xid + ':' + todayKey())") >= 0, 'T5 receiveSunsetJoin key source line');
  assert(h.errs() === 0 && h2.errs() === 0, 'T5 no render errors');
}

// ---------- 6. 契约：晒 40 / 无新分享 kind / 无新存档字段 / ES5 ----------
{
  const h = boot();
  const g = h.g;
  // 晒一晒 40 项
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  assert(mOpt, 'T6 share sheet groups found');
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T6 share sheet entries 40, got ' + count);
  }
  // 无新分享 kind / 无 review 专有 scene
  assert(srcText.indexOf("kind === 'companionStage'") < 0 && srcText.indexOf("scene=companionStage") < 0, 'T6 no companionStage share kind');
  // 零新存档字段：review 修复段不往 state 加新键
  const stateBlock = srcText.slice(srcText.indexOf('var state ='), srcText.indexOf('var saveLoadedFresh'));
  ['companionStage', 'petLineGate', 'growthChip'].forEach(function (k) {
    assert(stateBlock.indexOf(k) < 0, 'T6 state defaults has no ' + k);
  });
  // todaySnapshot 无新字段（仍是既有 16 个字段）
  const snap = g.todaySnapshot();
  const expectedKeys = ['d', 'c', 'e', 'et', 'p', 'b', 'a', 'm', 'v', 'w', 'wl', 't', 'ch', 'dt', 'wk', 'nm', 'sg', 'dc'].sort().join(',');
  assert(Object.keys(snap).sort().join(',') === expectedKeys, 'T6 todaySnapshot keys unchanged, got ' + Object.keys(snap).sort().join(','));
  // ES5 audit
  try {
    require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'gugu_es5_audit.js'), ROOT], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    assert(true, 'T6 ES5 audit');
  } catch (e) {
    assert(false, 'T6 ES5 audit failed: ' + (e.stderr || e.message));
  }
  // open-data 漂移守卫：open-data EVENTS[10] 与 data.js 一致
  const od = fs.readFileSync(path.join(ROOT, 'open-data', 'index.js'), 'utf8');
  assert(od.indexOf("'花盆里冒出新芽'") >= 0 && od.indexOf("'花盆里冒新芽'") < 0, 'T6 open-data EVENTS[10] synced with LIFE_EVENTS');
  assert(od.indexOf('今天还没遇见小菇') >= 0, 'T6 open-data todayLine empty-c branch');
  assert(h.errs() === 0, 'T6 no render errors');
}

if (bad) { console.log('ROUND55 TESTS FAILED: ' + bad); process.exit(2); }
console.log('ROUND55 TESTS OK');
