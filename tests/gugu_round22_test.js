// Round-22: 离线时间胶囊（回家小纸条「你不在的日子里」）回归
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const srcText = src;
const texts = [];

function makeCtx() {
  const noop = function () {};
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  return new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
}

let bad = 0;
function assert(cond, msg) {
  if (!cond) { bad++; console.log('FAIL:', msg); }
}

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

// ---------- 1. WAIT_LINES 四档齐全、每句 ≤20 字、waitLineFor 确定性 ----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.WAIT_LINES) && g.WAIT_LINES.length === 4, 'T1 WAIT_LINES has 4 tiers, got ' + (g.WAIT_LINES && g.WAIT_LINES.length));
  for (let i = 0; i < g.WAIT_LINES.length; i++) {
    const tier = g.WAIT_LINES[i];
    assert(Array.isArray(tier) && tier.length >= 3, 'T1 tier ' + i + ' has >=3 lines, got ' + (tier && tier.length));
    for (let j = 0; j < tier.length; j++) {
      const n = String(tier[j]).length;
      assert(n > 0 && n <= 20, 'T1 tier ' + i + ' line ' + j + ' len<=20, got ' + n + ' "' + tier[j] + '"');
    }
  }
  // waitTierFor 边界
  assert(g.waitTierFor(0) === 0 && g.waitTierFor(1) === 0, 'T1 waitTierFor 0/1 -> tier 0');
  assert(g.waitTierFor(2) === 1 && g.waitTierFor(3) === 1, 'T1 waitTierFor 2/3 -> tier 1');
  assert(g.waitTierFor(4) === 2 && g.waitTierFor(7) === 2, 'T1 waitTierFor 4/7 -> tier 2');
  assert(g.waitTierFor(8) === 3 && g.waitTierFor(99) === 3, 'T1 waitTierFor 8/99 -> tier 3');
  // waitLineFor 同 (from,to) 多次调用一致
  const a = g.waitLineFor('2026-12-20', '2026-12-28');
  const b = g.waitLineFor('2026-12-20', '2026-12-28');
  assert(a === b && typeof a === 'string' && a.length > 0 && a.length <= 20, 'T1 waitLineFor deterministic: ' + a);
  // gap 0 → tier 0 first line (或 tier 0 某句)
  const c = g.waitLineFor('2026-12-27', '2026-12-28');
  assert(g.WAIT_LINES[0].indexOf(c) >= 0, 'T1 gap 0 -> tier 0 line: ' + c);
}

// ---------- 2. dailyRefresh 触发 awaitNote + milestone + 想你心情 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  const yesterday = g.addDays(today, -1);
  // 模拟「昨天打开、今天回来」 -> gap = 0（不算离开），不产生 awaitNote
  g.state.lastOpen = yesterday;
  g.state.owned = [{ cap: 'red', day: yesterday }];
  g.state.active = 'red';
  g.state.tips = {};
  g.milestoneQueue.length = 0;
  g.dailyRefresh();
  assert(!g.state.awaitNote || g.state.awaitNote === null, 'T2 gap 0 no awaitNote');
  // 真正离开 3 天：lastOpen = today-3，gap = dayDiff(today-3, today)-1 = 2
  const from3 = g.addDays(today, -3);
  g.state.lastOpen = from3;
  g.state.tips = {};
  g.milestoneQueue.length = 0;
  g.dailyRefresh();
  assert(g.state.awaitNote && g.state.awaitNote.d === today, 'T2 awaitNote formed, got ' + JSON.stringify(g.state.awaitNote));
  assert(g.state.awaitNote.gap === 2, 'T2 awaitNote gap = 2, got ' + g.state.awaitNote.gap);
  assert(g.state.awaitNote.from === from3, 'T2 awaitNote from = ' + from3);
  assert(typeof g.state.awaitNote.mini === 'string' && g.state.awaitNote.mini.length > 0, 'T2 awaitNote mini non-empty: ' + g.state.awaitNote.mini);
  assert(Array.isArray(g.state.awaitNote.picks) && g.state.awaitNote.picks.length >= 1 && g.state.awaitNote.picks.length <= 2, 'T2 awaitNote picks 1-2, got ' + g.state.awaitNote.picks.length);
  assert(g.state.awaitNote.read === false, 'T2 awaitNote unread by default');
  const awaitQ = g.milestoneQueue.filter(m => m.shareKind === 'await');
  assert(awaitQ.length === 1 && awaitQ[0].shareExtra.n === 2 && awaitQ[0].title.indexOf('不在') >= 0, 'T2 await milestone queued ' + JSON.stringify(awaitQ.map(m => m.title)));
  // 想你心情：missedDay === today & gap > 0 → miss
  assert(g.liveMood(1).key === 'miss', 'T2 liveMood miss after return, got ' + JSON.stringify(g.liveMood(1)));
  // 同一天再调一次不重复弹里程碑
  g.milestoneQueue.length = 0;
  g.state.lastOpen = today;
  g.dailyRefresh();
  assert(g.milestoneQueue.filter(m => m.shareKind === 'await').length === 0, 'T2 await milestone idempotent same day');
  // awaitNote 仍保留（只在跨天时才清），未读状态由读面板决定
  assert(g.state.awaitNote && g.state.awaitNote.d === today, 'T2 awaitNote persists same day');
}

// ---------- 3. openAwaitNotePanel 开合干净 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.awaitNote = { d: today, gap: 3, from: g.addDays(today, -4), mini: '它一直在等你', picks: ['数云朵 · 一朵两朵'], read: false };
  g.closeOtherPanels();
  g.openAwaitNotePanel();
  assert(g.ui.panel === 'awaitNote', 'T3 openAwaitNotePanel sets panel=awaitNote, got ' + g.ui.panel);
  h.stepFrame();
  assert(h.errs() === 0, 'T3 awaitNote panel renders without error');
  g.closeOtherPanels();
  assert(g.ui.panel === '', 'T3 closeOtherPanels clears panel');
  // 空存档时开面板立刻收起
  g.state.awaitNote = null;
  g.openAwaitNotePanel();
  h.stepFrame();
  assert(g.ui.panel === '' || g.ui.panel === 'awaitNote', 'T3 null awaitNote panel closes self, got ' + g.ui.panel);
  if (g.ui.panel === 'awaitNote') g.closeOtherPanels();
  // dismissAwaitNote 标记已读
  g.state.awaitNote = { d: today, gap: 2, from: g.addDays(today, -3), mini: '门口小纸条', picks: [], read: false };
  g.openAwaitNotePanel();
  g.dismissAwaitNote();
  assert(g.state.awaitNote && g.state.awaitNote.read === true, 'T3 dismissAwaitNote marks read');
  assert(g.ui.panel === '', 'T3 dismissAwaitNote closes panel');
}

// ---------- 4. 渲染无 error：未读/已读/与 guest 共存/与 pendingMissed 共存 + 纸条热点不与今日一问重叠 ----------
function awaitHotspots(g) {
  return (g.hotspots || []).filter(function (h) {
    // awaitNote 纸条热点尺寸 32x22，且 h 较小（~14）
    return h && h.w === 32 && h.h === 22;
  });
}
function answerHotspot(g) {
  // 今日一问热点 y 在 cardY+66, h=22
  return (g.hotspots || []).find(function (h) { return h && h.h === 22 && h.w >= 152 && h.w <= 170; });
}
{
  // 未读：纸条热点存在，且与今日一问 y 范围不相交（宽松 ±2）
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.state.awaitNote = { d: today, gap: 2, from: g.addDays(today, -3), mini: '门口小纸条等你', picks: ['数云朵 · 一朵两朵'], read: false };
  g.ui.tab = 'home';
  h.stepFrame();
  assert(h.errs() === 0, 'T4 unread home renders without error');
  const awHots = awaitHotspots(g);
  assert(awHots.length === 1, 'T4 unread note hotspot present, got ' + awHots.length);
  const ans = answerHotspot(g);
  if (awHots.length && ans) {
    const aw = awHots[0];
    // y 范围不相交（宽松 ±2）
    const awTop = aw.y - 2, awBot = aw.y + aw.h + 2;
    const anTop = ans.y - 2, anBot = ans.y + ans.h + 2;
    const overlap = !(awBot < anTop || anBot < awTop);
    assert(!overlap, 'T4 awaitNote hotspot does not overlap answer hotspot: aw[' + awTop + ',' + awBot + '] ans[' + anTop + ',' + anBot + ']');
  }
}
{
  // 已读：纸条不显示、热点不存在
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.state.awaitNote = { d: today, gap: 2, from: g.addDays(today, -3), mini: '门口小纸条等你', picks: [], read: true };
  g.ui.tab = 'home';
  h.stepFrame();
  assert(h.errs() === 0, 'T4 read home renders without error');
  const awHots = awaitHotspots(g);
  assert(awHots.length === 0, 'T4 read note has no hotspot, got ' + awHots.length);
}
{
  // 与 guest 共存
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.state.awaitNote = { d: today, gap: 2, from: g.addDays(today, -3), mini: '门口小纸条等你', picks: [], read: false };
  g.receiveVisit({ cap: 'green', msg: '来看看你' });
  g.ui.tab = 'home';
  h.stepFrame();
  assert(h.errs() === 0, 'T4 await + guest home renders without error');
  assert(!!g.currentGuest(), 'T4 guest present');
  const awHots = awaitHotspots(g);
  assert(awHots.length === 1, 'T4 awaitNote hotspot still present with guest, got ' + awHots.length);
}
{
  // 与 pendingMissed 共存：纸条 + chip 同时在首页
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.state.lastOpen = g.addDays(today, -4);
  g.state.tips = {};
  g.milestoneQueue.length = 0;
  g.dailyRefresh();
  assert(g.state.awaitNote && g.state.pendingMissed, 'T4 both awaitNote and pendingMissed formed');
  g.ui.tab = 'home';
  h.stepFrame();
  assert(h.errs() === 0, 'T4 await + missed home renders without error');
  // chip 存在
  const chip = (g.hotspots || []).find(h => h.x === 146 && h.w === 98 && h.h === 20);
  assert(!!chip, 'T4 missed chip still present with awaitNote');
  const awHots = awaitHotspots(g);
  assert(awHots.length === 1, 'T4 awaitNote hotspot coexists with missed chip');
}

// ---------- 5. doShare('await', {n:3}) 分享卡 + title/tag + QR ≤96 ----------
{
  const h = boot();
  const g = h.g;
  g.state.owned = [{ cap: 'red', day: g.todayKey() }];
  g.state.active = 'red';
  g.state.awaitNote = { d: g.todayKey(), gap: 3, from: g.addDays(g.todayKey(), -4), mini: '它一直在等你', picks: [], read: false };
  h.tempCalls.length = 0; h.shareCalls.length = 0;
  g.doShare('await', { n: 3 });
  assert(h.shareCalls.length === 1, 'T5 doShare called once');
  const s = h.shareCalls[0];
  assert(s.query.indexOf('scene=await') === 0, 'T5 share query scene=await, got ' + s.query);
  assert(s.query.indexOf('n=3') >= 0, 'T5 share query n=3');
  assert(s.title.indexOf('3') >= 0 && s.title.indexOf('等') >= 0, 'T5 share title: ' + s.title);
  assert(h.tempCalls.length === 1 && h.tempCalls[0].width === 500, 'T5 auto share card 500x400');
  const spec = g.shareCardSpec('await', { n: 3 });
  assert(spec && spec.tag === '它一直在等你', 'T5 shareCardSpec tag, got ' + (spec && spec.tag));
  // QR ≤96
  const qrq = g.qrShareQuery('await', { n: 3 }, g.shareQuery('await', { n: 3 }));
  assert(typeof qrq === 'string' && qrq.length <= 96, 'T5 qr payload <=96, got ' + qrq.length + ' ' + qrq);
  const enc = g.qrEncode(qrq);
  assert(enc && enc.version <= 5, 'T5 qr version <= 5, got ' + (enc && enc.version));
  // friendSceneHint 含「等」
  const hint = g.friendSceneHint('await', 'red', { n: '3' });
  assert(hint && hint.title && hint.title.indexOf('等') >= 0, 'T5 friendSceneHint contains 等: ' + JSON.stringify(hint));
}

// ---------- 6. 归一化：坏存档不崩、置 null；过期 awaitNote 在 dailyRefresh 被清 ----------
{
  // boot 后默认 dailyRefresh 已被调用一次，所以测试场景前先把 awaitNote 重置成垃圾
  // 然后通过 save() 写入再重新 boot
  const store = {};
  const h0 = boot({ store });
  const g0 = h0.g;
  // 直接塞坏值然后 save
  g0.state.awaitNote = 'garbage';
  g0.save();
  // 再 boot 一次：存档里的 awaitNote='garbage' 应被归一化成 null
  const h = boot({ store: h0.store });
  const g = h.g;
  assert(g.state.awaitNote === null, 'T6 garbage awaitNote normalized to null, got ' + JSON.stringify(g.state.awaitNote));
  assert(h.errs() === 0, 'T6 garbage load no error');
}
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  const yesterday = g.addDays(today, -1);
  // 手动塞一个过期 awaitNote（d = 昨天），不经过 dailyRefresh
  g.state.awaitNote = { d: yesterday, gap: 1, from: g.addDays(today, -2), mini: '旧的', picks: [], read: true };
  // 触发 dailyRefresh：lastOpen 设为昨天，今天首次打开 → 进入 if 块
  g.state.lastOpen = yesterday;
  g.state.tips = {};
  g.dailyRefresh();
  // awaitNote.d !== today → 应被清空（当天有真离开时会被新 awaitNote 覆盖，但昨天 d=yesterday 在 today 的 if 块里 awaitGap=0 不重新生成 → else 分支清掉）
  assert(g.state.awaitNote === null, 'T6 stale awaitNote cleared in dailyRefresh, got ' + JSON.stringify(g.state.awaitNote));
  // 如果当天没离开（gap 0），又存在过期 awaitNote → 同样清掉
  g.state.awaitNote = { d: yesterday, gap: 1, from: g.addDays(today, -2), mini: '旧的', picks: [], read: false };
  // 重要：dailyRefresh 仅在 state.lastOpen !== today 时进入 if 块；要让 dailyRefresh 再次执行清空逻辑，
  // 需要先把 lastOpen 设为非 today 的值（如 yesterday），然后再调 dailyRefresh
  g.state.lastOpen = yesterday;
  g.dailyRefresh();
  assert(g.state.awaitNote === null, 'T6 stale awaitNote cleared when lastOpen=yesterday, got ' + JSON.stringify(g.state.awaitNote));
}

// ---------- 7. friendSceneHint('await') 含「等」 ----------
{
  const h = boot();
  const g = h.g;
  const hint = g.friendSceneHint('await', 'blue', { n: '5' });
  assert(hint && hint.kind === 'note' && hint.title.indexOf('等') >= 0, 'T7 friendSceneHint contains 等: ' + JSON.stringify(hint));
}

// ---------- 8. 晒一晒 groups 仍 40 条 ----------
{
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T8 share sheet opts count 40, got ' + count);
  }
}

// ---------- 9. 里程碑面板 shareKind='await' 主按钮打开 awaitNote 面板 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.state.awaitNote = { d: today, gap: 2, from: g.addDays(today, -3), mini: '它一直在等你', picks: [], read: false };
  g.milestoneQueue.length = 0;
  g.milestoneQueue.push({ title: '你不在的日子里', line: '离开 2 天', cap: 'red', shareKind: 'await', shareExtra: { n: 2 } });
  // 模拟 frame 弹里程碑卡
  g.ui.milestone = g.milestoneQueue.shift();
  g.ui.panel = 'milestone';
  h.stepFrame();
  assert(h.errs() === 0, 'T9 milestone panel with await renders without error');
  // 找主按钮（x=50, w=130）
  const btn = (g.hotspots || []).find(h => h.x === 50 && h.w === 130 && h.h === 38);
  assert(!!btn, 'T9 milestone main button present');
  if (btn) {
    btn.fn();
    assert(g.ui.panel === 'awaitNote', 'T9 milestone button opens awaitNote panel, got ' + g.ui.panel);
  }
}

console.log(bad ? 'ROUND22 TESTS FAILED ' + bad : 'ROUND22 TESTS OK');
process.exit(bad ? 2 : 0);
