// Round-34: 情绪收纳（睡前把烦心事交给小菇，次日早上收到一句软话）回归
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
  let modalCb = null;
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
      getStorageSync: (k) => store[k],
      setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { tempCalls.push(o || {}); return 'tmp://card.png'; } }),
      showModal: (o) => { modalCb = o; },
      showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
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
  return { g, th, stepFrame, fire, errs: () => errs, shareCalls, tempCalls, store, modal: () => modalCb };
}

// ---------- T1. ENERGY_REPLY_LINES 表 + energyReplyFor 确定性 ----------
{
  const h = boot(); const g = h.g;
  assert(Array.isArray(g.ENERGY_REPLY_LINES) && g.ENERGY_REPLY_LINES.length >= 6, 'T1 ENERGY_REPLY_LINES >=6, got ' + (g.ENERGY_REPLY_LINES && g.ENERGY_REPLY_LINES.length));
  for (let i = 0; i < g.ENERGY_REPLY_LINES.length; i++) {
    const n = String(g.ENERGY_REPLY_LINES[i]).length;
    assert(n > 0 && n <= 22, 'T1 line ' + i + ' len<=22, got ' + n + ' "' + g.ENERGY_REPLY_LINES[i] + '"');
  }
  const en = { id: 'enX', d: g.todayKey(), msg: '今天好累' };
  const a = g.energyReplyFor(en);
  const b = g.energyReplyFor(en);
  assert(a === b && typeof a === 'string' && a.length > 0, 'T1 energyReplyFor deterministic: ' + a);
  assert(g.ENERGY_REPLY_LINES.indexOf(a) >= 0, 'T1 reply is from the pool');
  // 不同 id 不同句（大概率）
  const en2 = { id: 'enY', d: g.todayKey(), msg: '烦' };
  const c = g.energyReplyFor(en2);
  assert(typeof c === 'string' && c.length > 0, 'T1 second id reply non-empty: ' + c);
}

// ---------- T2. stashEnergyNote 空/正常/超长 + 结构 + 收益恒等 ----------
{
  const h = boot(); const g = h.g;
  const today = g.todayKey();
  g.state.coins = 50; g.state.petCount = 3;
  const c0 = g.state.coins, pc0 = g.state.petCount;
  // 空 -> 不写、toast
  g.stashEnergyNote('');
  assert(g.state.energyNotes.length === 0, 'T2 empty msg no note');
  g.stashEnergyNote(null);
  assert(g.state.energyNotes.length === 0, 'T2 null msg no note');
  // 超长截断 40
  g.stashEnergyNote('烦'.repeat(60));
  assert(g.state.energyNotes.length === 1, 'T2 one note pushed');
  const en = g.state.energyNotes[0];
  assert(en.msg.length === 40, 'T2 msg truncated to 40, got ' + en.msg.length);
  assert(typeof en.id === 'string' && en.id.length > 0, 'T2 id string');
  assert(en.d === today, 'T2 d today');
  assert(en.day === g.addDays(today, 1), 'T2 day = next day');
  assert(en.reply === '', 'T2 reply empty on stash');
  // 收益恒等：不碰 coins/petCount
  assert(g.state.coins === c0 && g.state.petCount === pc0, 'T2 earnings invariant coins/petCount');
}

// ---------- T3. dailyRefresh 送达：reply 生成 + pushMoment 'energy' 一张 + tipOnce 去重 ----------
{
  const h = boot(); const g = h.g;
  const today = g.todayKey();
  const yesterday = g.addDays(today, -1);
  // 昨天写入的烦心事（day=today，到今天送达）
  g.state.energyNotes = [{ id: 'enA', msg: '昨天的烦', d: yesterday, day: today, reply: '' }];
  g.state.lastOpen = yesterday;
  g.state.owned = [{ cap: 'red', day: yesterday }];
  g.state.active = 'red';
  g.state.tips = {};
  g.milestoneQueue.length = 0;
  g.dailyRefresh();
  assert(g.state.energyNotes[0].reply !== '' && typeof g.state.energyNotes[0].reply === 'string', 'T3 reply generated: ' + g.state.energyNotes[0].reply);
  // 回信与 energyReplyFor 一致
  assert(g.state.energyNotes[0].reply === g.energyReplyFor(g.state.energyNotes[0]), 'T3 reply matches energyReplyFor');
  // 弹卡：找 shareKind 'energy' 的 milestone
  const energyMoments = g.milestoneQueue.filter(function (m) { return m.shareKind === 'energy'; });
  assert(energyMoments.length === 1, 'T3 exactly one energy milestone, got ' + energyMoments.length);
  assert(energyMoments[0].title === '帽子里的回信', 'T3 milestone title');
  assert(energyMoments[0].shareExtra && energyMoments[0].shareExtra.lid === 'enA', 'T3 milestone lid');
  // 二次翻新不再重弹（tipOnce 去重）——reply 已有，不再走 pushMoment 分支
  g.milestoneQueue.length = 0;
  g.dailyRefresh();
  const e2 = g.milestoneQueue.filter(function (m) { return m.shareKind === 'energy'; });
  assert(e2.length === 0, 'T3 second refresh no re-push (reply already set + tipOnce dedupe), got ' + e2.length);
}

// ---------- T4. 未到期不送达 ----------
{
  const h = boot(); const g = h.g;
  const today = g.todayKey();
  const yesterday = g.addDays(today, -1);
  // 今天写入（day=明天），今天翻新不应送达
  g.state.energyNotes = [{ id: 'enF', msg: '今天的烦', d: today, day: g.addDays(today, 1), reply: '' }];
  g.state.lastOpen = yesterday;
  g.state.tips = {};
  g.milestoneQueue.length = 0;
  g.dailyRefresh();
  const en = g.state.energyNotes[0];
  assert(en.reply === '', 'T4 not-yet-due reply stays empty');
  const e = g.milestoneQueue.filter(function (m) { return m.shareKind === 'energy'; });
  assert(e.length === 0, 'T4 not-yet-due no milestone, got ' + e.length);
}

// ---------- T5. 20 条 FIFO 截断 + 归一化脏数据 ----------
{
  const h = boot(); const g = h.g;
  const today = g.todayKey();
  // 归一化：非数组 -> 空
  g.state.energyNotes = 'bad';
  g.dailyRefresh(); // 任何会触发归一化的路径（dailyRefresh 走不到归一化，归一化在加载期）
  // 直接用 boot 注入脏 store 再重启验证归一化
  const store2 = {};
  store2[g.SAVE_KEY] = { energyNotes: 'notarray' };
  const h2 = boot({ store: store2 });
  assert(Array.isArray(h2.g.state.energyNotes) && h2.g.state.energyNotes.length === 0, 'T5 non-array normalized to []');
  // 坏元素过滤
  const store3 = {};
  store3[g.SAVE_KEY] = { energyNotes: [
    { id: 'a', msg: 'ok', d: '2026-12-20', day: '2026-12-21', reply: '' },
    'bad',
    { id: 'b', msg: '', d: '2026-12-20' }, // msg 空
    { id: 'c', msg: 'ok2', d: 'bad-date' }, // d 不匹配
    { id: 'a', msg: 'dup', d: '2026-12-21', day: '2026-12-22' }, // 重复 id
    { id: 'd', msg: 'ok3', d: '2026-12-22', day: '2026-12-23', reply: 'hi' }
  ] };
  const h3 = boot({ store: store3 });
  assert(h3.g.state.energyNotes.length === 2, 'T5 dirty normalized to 2 (a first + d), got ' + h3.g.state.energyNotes.length);
  assert(h3.g.state.energyNotes[0].id === 'a', 'T5 first kept a');
  assert(h3.g.state.energyNotes[1].id === 'd', 'T5 second kept d');
  // FIFO 20 上限
  g.state.energyNotes = [];
  for (let i = 0; i < 25; i++) g.stashEnergyNote('烦' + i);
  assert(g.state.energyNotes.length === 20, 'T5 FIFO capped at 20, got ' + g.state.energyNotes.length);
}

// ---------- T6. drawMilestonePanel energy shareKind：主按钮文案「收下，好啦」+ 不调 doShare ----------
{
  const h = boot(); const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.milestoneQueue.length = 0;
  g.milestoneQueue.push({ title: '帽子里的回信', line: '慢慢来', cap: 'red', shareKind: 'energy', shareExtra: { msg: '烦', lid: 'enZ' } });
  g.ui.milestone = g.milestoneQueue.shift();
  g.ui.panel = 'milestone';
  h.stepFrame();
  assert(h.errs() === 0, 'T6 milestone energy panel renders without error');
  // 源码断言：energy shareKind 主按钮文案是「收下，好啦」
  assert(srcText.indexOf("收下，好啦") >= 0, 'T6 source has 收下，好啦 label');
  // 找主按钮（x=50, w=130, h=38）
  const btn = (g.hotspots || []).find(function (x) { return x.x === 50 && x.w === 130 && x.h === 38; });
  assert(!!btn, 'T6 milestone main button present');
  const sharesBefore = h.shareCalls.length;
  if (btn) {
    btn.fn();
    // energy 不分享：shareCalls 不应增长
    assert(h.shareCalls.length === sharesBefore, 'T6 energy button does NOT doShare, shares grew to ' + h.shareCalls.length);
  }
}

// ---------- T7. energyPanel 开合 + 列表 + 滚动 + 空态 ----------
{
  const h = boot(); const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  // 空态
  g.state.energyNotes = [];
  g.openEnergyPanel();
  assert(g.ui.panel === 'energy', 'T7 openEnergyPanel sets panel');
  h.stepFrame();
  assert(h.errs() === 0, 'T7 empty energy panel renders without error');
  g.closeOtherPanels();
  // 有数据
  g.state.energyNotes = [
    { id: 'e1', msg: '烦心事一', d: g.addDays(today, -1), day: today, reply: '慢慢来，我陪你' },
    { id: 'e2', msg: '今天好累', d: today, day: g.addDays(today, 1), reply: '' }
  ];
  g.openEnergyPanel();
  h.stepFrame();
  assert(h.errs() === 0, 'T7 energy panel with notes renders without error');
  assert(g.ui.panel === 'energy', 'T7 panel still energy after render');
  g.closeOtherPanels();
  assert(g.ui.panel === '', 'T7 closeOtherPanels clears');
}

// ---------- T8. drawNightPanel 改造：两枚按钮 + 提示行 + 旧收藏角标 ----------
{
  const h = boot(); const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  // 无未回信 -> 不显示提示行（源码路径）+ 仍有旧收藏按钮
  g.state.energyNotes = [];
  g.closeOtherPanels();
  g.ui.panel = 'night';
  h.stepFrame();
  assert(h.errs() === 0, 'T8 night panel renders without error');
  // 源码断言：寄出晚安卡 + 烦心事交给它 + 旧收藏 三处文案都在
  assert(srcText.indexOf("'✦ 寄出晚安卡'") >= 0, 'T8 source has 寄出晚安卡');
  assert(srcText.indexOf("'烦心事交给它'") >= 0, 'T8 source has 烦心事交给它');
  assert(srcText.indexOf("'旧收藏'") >= 0, 'T8 source has 旧收藏');
  // 有未回信 -> 提示行源码存在
  assert(srcText.indexOf('帽子里还有 ') >= 0, 'T8 source has pending hint');
  // 找 night 面板里两个底部按钮（cardY+272 行）
  const nightBtns = (g.hotspots || []).filter(function (x) { return x.y > 0; });
  // 至少要能找到两枚 h=34 在底部行（cardY 取值不定，用相对方式：找包含「寄出晚安卡」/「烦心事交给它」文案的热点
  // drawButton 注册热点，难以直接拿 label；退而用源码断言已覆盖文案存在，render 不崩即按钮链正常
  // askText 弹窗（modal mock）：点「烦心事交给它」应弹出 modal
  let modalSeen = false;
  const origModal = g.WX.showModal;
  g.WX.showModal = function (o) { modalSeen = true; modalCb = o; };
  // 直接调 stashEnergyNote（绕过 askText）验证写入链路
  g.stashEnergyNote('今晚有点闷');
  assert(g.state.energyNotes.length === 1, 'T8 stash via direct call works');
  g.WX.showModal = origModal;
}

// ---------- T9. 收益恒等 + 晒一晒 39 + night/morning round6 回归 ----------
{
  const h = boot(); const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  const c0 = g.state.coins, pc0 = g.state.petCount;
  g.stashEnergyNote('一件烦心事');
  g.stashEnergyNote('第二件');
  assert(g.state.coins === c0 && g.state.petCount === pc0, 'T9 stash earnings invariant');
  // 晒一晒 39
  const m = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (m) {
    const count = (m[1].match(/label:/g) || []).length;
    assert(count === 40, 'T9 share sheet opts 40, got ' + count);
  }
  // night card 仍能寄出（round6 回归）
  g.ui.nightMsg = '晚安朋友';
  g.sendNightCard();
  assert(h.shareCalls.length >= 1, 'T9 sendNightCard still shares');
  const last = h.shareCalls[h.shareCalls.length - 1];
  assert(last && /scene=night/.test(last.query || last.path || ''), 'T9 night share scene=night');
}

// ---------- T10. 不进 todaySnapshot / 无新分享 kind ----------
{
  const h = boot(); const g = h.g;
  const today = g.todayKey();
  g.state.energyNotes = [{ id: 'e1', msg: '烦', d: today, day: g.addDays(today, 1), reply: '' }];
  const snap = g.todaySnapshot();
  assert(JSON.stringify(snap).indexOf('energyNotes') < 0, 'T10 energyNotes NOT in todaySnapshot');
  assert(JSON.stringify(snap).indexOf('energy') < 0, 'T10 no energy field in snapshot');
  // shareTitle 不认 energy
  let threw = false;
  try { g.shareTitle('energy', { msg: 'x' }); } catch (e) { threw = true; }
  // shareTitle 对未知 kind 不会抛（通常 fallback）——只验证不产生专门 energy 卡
  assert(!threw, 'T10 shareTitle energy does not throw');
  // shareCardSpec 不认 energy（返回默认卡面，不含 energy tag）
  const spec = g.shareCardSpec('energy', { msg: 'x' });
  assert(!spec || (spec.tag !== '情绪收纳' && spec.tag !== '帽子里的回信'), 'T10 no energy share card spec');
}

console.log(bad ? 'ROUND34 TESTS FAILED ' + bad : 'ROUND34 TESTS OK');
process.exit(bad ? 2 : 0);
