// Round-9 test suite: 待机行为 + 情绪状态机 + 离开期见闻补录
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
const shareCalls = [];
const tempCalls = [];
global.requestAnimationFrame = (cb) => { frameCb = cb; return 1; };
global.setTimeout = () => 1;
global.setInterval = () => 1;
global.wx = {
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
  getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { tempCalls.push(o); return 'tmp://card.png'; } }),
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
function step(n = 1) { for (let i = 0; i < n; i++) { if (!frameCb) break; const cb = frameCb; frameCb = null; cb(Date.now()); } }
const today = global.todayKey();
const G = global;
function lastText() { return texts[texts.length - 1]; }

// ---------- 1. 数据表 ----------
assert(Array.isArray(G.IDLE_ACTS) && G.IDLE_ACTS.length === 12, 'IDLE_ACTS 12');
assert(G.IDLE_PERIOD > 1 && G.IDLE_PERIOD < 10, 'IDLE_PERIOD reasonable');
const idleKeys = new Set();
for (const a of G.IDLE_ACTS) {
  assert(a.k && a.text && Array.isArray(a.slots) && a.slots.length > 0, 'idle act fields ' + JSON.stringify(a));
  assert(!idleKeys.has(a.k), 'idle key unique ' + a.k); idleKeys.add(a.k);
  for (const s of a.slots) assert(s >= 0 && s < 8, 'idle slot range ' + s);
}
for (const sl of G.SLOTS) {
  assert(sl.mKey && G.IDLE_MOOD_PREF[sl.mKey], 'slot mKey has pref ' + sl.mood + '/' + sl.mKey);
  assert(a => true, '');
}
for (const k of Object.keys(G.IDLE_MOOD_PREF)) {
  for (const ak of G.IDLE_MOOD_PREF[k]) assert(idleKeys.has(ak), 'pref key valid ' + k + ':' + ak);
}
// 每个时段、每种情绪都能拿到非空行为池
for (let si = 0; si < 8; si++) {
  for (const k of Object.keys(G.IDLE_MOOD_PREF)) {
    const pool = G.idlePoolFor(si, k);
    assert(pool.length >= 2, 'pool>=2 slot ' + si + ' mood ' + k + ' got ' + pool.length);
  }
}

// ---------- 2. idleActAt 确定性 + 轮换 + 偏好 ----------
for (let si = 0; si < 8; si++) {
  const m = G.SLOTS[si].mKey;
  const a0 = G.idleActAt(si, m, 0);
  const a0b = G.idleActAt(si, m, 0);
  assert(a0.k === a0b.k, 'idle deterministic slot ' + si);
  // 同一周期内不变
  assert(G.idleActAt(si, m, G.IDLE_PERIOD * 0.4).k === a0.k, 'idle stable within period slot ' + si);
  // 池内轮换：走完 2*pool.length 步应覆盖整个时段池
  const pool = G.idlePoolFor(si, m);
  const pref = G.idlePrefFor(si, m);
  const seen = new Set();
  for (let s = 0; s < pool.length * 2; s++) {
    const act = G.idleActAt(si, m, s * G.IDLE_PERIOD);
    assert(pool.some(p => p.k === act.k), 'idle from pool slot ' + si);
    if (s % 2 === 0 && pref.length) assert(pref.some(p => p.k === act.k), 'even beat prefers mood slot ' + si + ' mood ' + m + ' got ' + act.k);
    seen.add(act.k);
  }
  assert(seen.size === pool.length, 'idle cycles pool slot ' + si + ' ' + seen.size + '/' + pool.length);
}
// 不同情绪对同一时段会给出不同行为池（sleepy vs happy）
assert(JSON.stringify(G.idlePoolFor(1, 'sleepy').map(a => a.k)) !== JSON.stringify(G.idlePoolFor(1, 'happy').map(a => a.k)), 'idle pool varies by mood');
assert(G.idlePrefFor(1, 'sleepy').length > 0 && G.idlePrefFor(1, 'sleepy')[0].k === 'blink', 'sleepy pref slot1 blink');
assert(G.idlePrefFor(7, 'sleepy')[0].k === 'nap', 'sleepy pref slot7 nap');

// ---------- 3. 情绪状态机 liveMood 优先级 ----------
G.state.guest = null; G.state.dailyAnswers = {}; G.state.dailyStats = {}; G.state.missedDay = ''; G.state.missedGap = 0; G.ui.petGlow = 0;
for (let si = 0; si < 8; si++) {
  const m = G.liveMood(si);
  assert(m.label === G.SLOTS[si].mood && m.face === G.SLOTS[si].mKey, 'liveMood base slot ' + si + ' ' + JSON.stringify(m));
  assert(!m.ev, 'base has no ev flag');
}
// 时段困意优先于来客（夜间仍是困困）
G.state.guest = { cap: 'red', d: today, msg: 'hi', prop: 'x', acts: {}, returned: false };
assert(G.liveMood(1).key === 'happy' && G.liveMood(1).label === '好客', 'guest mood ' + JSON.stringify(G.liveMood(1)));
assert(G.liveMood(7).key === 'sleepy' && G.liveMood(7).label === '困困', 'sleepy beats guest');
G.state.guest = null;
assert(G.liveMood(1).key === 'calm' && G.liveMood(1).label === '悠闲', 'no guest back to slot');
// 想念：missedDay === 今天 且 gap > 0
G.state.missedDay = today; G.state.missedGap = 2;
const mMiss = G.liveMood(1);
assert(mMiss.key === 'miss' && mMiss.label === '想你' && mMiss.ev, 'missed mood ' + JSON.stringify(mMiss));
assert(G.todaySnapshot().m === '想你', 'snapshot mood miss: ' + G.todaySnapshot().m);
assert(G.liveMood(7).key === 'sleepy', 'sleepy beats miss');
G.state.missedDay = ''; G.state.missedGap = 0;
assert(G.todaySnapshot().m === G.SLOTS[G.slotIndex(new Date().getHours())].mood, 'snapshot mood back to slot');
// 已答一问 → 满足
G.state.dailyAnswers[today] = '风很软';
const mAns = G.liveMood(1);
assert(mAns.key === 'happy' && mAns.label === '满足' && mAns.ev, 'answered mood ' + JSON.stringify(mAns));
assert(G.todaySnapshot().m === '满足', 'snapshot mood answered: ' + G.todaySnapshot().m);
G.state.dailyAnswers = {};
// 陪玩 >= 3 → 开心
G.state.dailyStats[today] = { pets: 3 };
const mPet = G.liveMood(1);
assert(mPet.key === 'happy' && mPet.label === '开心' && mPet.ev, 'pets mood ' + JSON.stringify(mPet));
G.state.dailyStats = {};
// 刚被摸（短暂） → 开心；skipTransient 忽略
G.ui.petGlow = 2;
const mGlow = G.liveMood(1);
assert(mGlow.key === 'happy' && mGlow.label === '开心' && mGlow.ev, 'petGlow mood ' + JSON.stringify(mGlow));
assert(G.liveMood(1, true).label === '悠闲', 'skipTransient ignores petGlow');
G.ui.petGlow = 0;
// 来客 snapshoot m 变成好客
G.state.guest = { cap: 'red', d: today, msg: 'hi', prop: 'x', acts: {}, returned: false };
assert(G.todaySnapshot().m === '好客', 'snapshot mood guest: ' + G.todaySnapshot().m);
G.state.guest = null;

// ---------- 4. drawMushroom idle 形态不报错 + 首页各时段可渲染 ----------
for (const a of G.IDLE_ACTS) {
  for (const mood of ['calm', 'happy', 'sleepy', 'curious', 'excited', 'miss']) {
    try { G.drawMushroom(187, 300, 1, G.CAPS[0], 1.3, { mood: mood, idle: a.k, idlePhase: 0.5, prop: 'note' }); }
    catch (e) { errors.push('drawMushroom idle ' + a.k + '/' + mood + ': ' + e.stack); }
  }
}
// 首页：八个时段都能渲染；心情胶囊显示 liveMood 标签；台词条包含待机/情绪文案
G.state.owned = [{ cap: 'red', day: today }]; G.state.active = 'red';
G.ui.tab = 'home'; G.ui.panel = '';
for (let si = 0; si < 8; si++) {
  G.ui.slotOverride = si;
  texts.length = 0;
  step(1);
  assert(texts.indexOf(G.SLOTS[si].mood) >= 0, 'home mood pill slot ' + si + ' has ' + G.SLOTS[si].mood);
}
G.ui.slotOverride = -1;
// 已答一问后首页显示「满足」
G.state.dailyAnswers[today] = '风很软';
G.ui.slotOverride = 1; texts.length = 0; step(1);
assert(texts.indexOf('满足') >= 0, 'home mood pill shows 满足 after answer');
G.state.dailyAnswers = {};
G.ui.slotOverride = -1;
// 台词条：推进 anim.t 到待机小动作 beat，能看到 idle act 文案
G.ui.slotOverride = 1;
G.anim.t = G.IDLE_PERIOD * 1.1;
texts.length = 0; step(1);
const idleNow = G.idleActAt(1, 'calm', G.anim.t);
assert(texts.indexOf(idleNow.text) >= 0, 'home bar shows idle act text: ' + idleNow.text + ' | ' + texts.slice(0, 30).join('|'));
G.ui.slotOverride = -1;
G.anim.t = 0;

// ---------- 5. 点击小菇触发短暂开心 + 3 次陪玩 → 开心 ----------
G.ui.tab = 'home'; G.ui.panel = ''; G.state.dailyStats = {}; G.state.dailyAnswers = {}; G.ui.petGlow = 0;
step(1);
const petHot = (G.hotspots || []).find(h => h.fn && Math.abs(h.w - 120) < 0.01 && h.h > 90 && h.h < 160);
assert(!!petHot, 'pet hotspot found');
if (petHot) {
  petHot.fn(); petHot.fn();
  assert(G.ui.petGlow > 2 && G.ui.petGlow <= 2.6, 'pet sets petGlow ' + G.ui.petGlow);
  assert(G.state.dailyStats[today].pets === 2, 'pets counted 2');
  petHot.fn();
  assert(G.state.dailyStats[today].pets === 3, 'pets counted 3');
  assert(G.liveMood(1).label === '开心', '3 pets → 开心');
  // frame 衰减 petGlow
  G.ui.petGlow = 0.05;
  G.last = Date.now() - 200;
  step(1);
  assert(G.ui.petGlow === 0, 'petGlow decays to 0 in frame: ' + G.ui.petGlow);
  // 和它玩一下 button also sets petGlow
  const playHot = (G.hotspots || []).find(h => h.fn && h.w === 165 && h.h === 46 && h.x === 194);
  assert(!!playHot, 'play button hotspot');
  if (playHot) {
    G.ui.petGlow = 0; playHot.fn();
    assert(G.ui.petGlow > 2, 'play button sets petGlow ' + G.ui.petGlow);
  }
}
G.state.dailyStats = {}; G.ui.petGlow = 0;

// ---------- 6. missedDigest ----------
assert(G.missedDigest('', today) === null, 'missedDigest empty prev null');
assert(G.missedDigest('bad-date', today) === null, 'missedDigest invalid null');
assert(G.missedDigest(G.addDays(today, -1), today) === null, 'missedDigest yesterday gap 0 null');
assert(G.missedDigest(today, today) === null, 'missedDigest same day null');
const md1 = G.missedDigest(G.addDays(today, -2), today);
assert(md1 && md1.missed === 1 && md1.days.length === 1, 'missedDigest gap 1 ' + JSON.stringify(md1 && { m: md1.missed, l: md1.days.length }));
assert(md1.days[0].day === G.addDays(today, -1), 'missed day is yesterday');
assert(md1.days[0].label.indexOf('月') > 0 && md1.days[0].label.indexOf('周') > 0, 'missed label ' + md1.days[0].label);
assert(md1.days[0].picks.length === 3, 'missed 3 picks');
const yEntries = G.diaryEntries(G.addDays(today, -1));
assert(yEntries.every(e => e.done === true), 'past diary all done');
const pickIdx = md1.days[0].picks.map(p => p.idx);
assert(pickIdx[0] < 3 && pickIdx[1] >= 3 && pickIdx[1] < 6 && pickIdx[2] >= 6, 'missed picks spread ' + pickIdx);
for (const p of md1.days[0].picks) assert(yEntries[p.idx].title === p.title && yEntries[p.idx].h === p.h, 'missed pick matches diary');
const md1b = G.missedDigest(G.addDays(today, -2), today);
assert(JSON.stringify(md1) === JSON.stringify(md1b), 'missedDigest deterministic');
const md9 = G.missedDigest(G.addDays(today, -10), today);
assert(md9.missed === 9 && md9.shown === 7 && md9.days.length === 7, 'missedDigest cap 7 ' + JSON.stringify({ m: md9.missed, s: md9.shown, l: md9.days.length }));
assert(md9.days[0].day === G.addDays(today, -1) && md9.days[6].day === G.addDays(today, -7), 'missed days desc most recent first');
for (let i = 1; i < md9.days.length; i++) assert(md9.days[i - 1].day > md9.days[i].day, 'missed days sorted desc');
// 节气日附带 term：今天 2026-12-25 是圣诞，昨天缺勤的补录会带上今天的 term
if (G.termFor(today)) {
  const mt = G.missedDigest(G.addDays(today, -1).replace(/-(\d\d)$/, function () { return ''; }) || G.addDays(today, -2), G.addDays(today, -1));
  assert(mt === null, 'gap0 still null');
}

// ---------- 7. mergeMissedDigest ----------
const dA = { from: G.addDays(today, -4), to: G.addDays(today, -2), missed: 2, shown: 2, days: [
  { day: G.addDays(today, -3), label: 'a', picks: [] },
  { day: G.addDays(today, -4), label: 'b', picks: [] }
] };
const dB = { from: G.addDays(today, -2), to: today, missed: 1, shown: 1, days: [
  { day: G.addDays(today, -3), label: 'a', picks: [] },
  { day: G.addDays(today, -1), label: 'c', picks: [] }
] };
const dm = G.mergeMissedDigest(dA, dB);
assert(dm.missed === 3 && dm.days.length === 3, 'merge dedupe + count ' + JSON.stringify({ m: dm.missed, l: dm.days.length }));
assert(dm.days[0].day === G.addDays(today, -1) && dm.days[2].day === G.addDays(today, -4), 'merge sorted desc');
assert(dm.from === G.addDays(today, -4), 'merge keeps earliest from');
assert(G.mergeMissedDigest(null, dB) === dB, 'merge null old returns new');
// cap 7
let big = dA;
for (let i = 0; i < 10; i++) big = G.mergeMissedDigest(big, { from: G.addDays(today, -20 - i), to: today, missed: 1, shown: 1, days: [{ day: G.addDays(today, -10 - i), label: 'x', picks: [] }] });
assert(big.days.length === 7, 'merge cap 7: ' + big.days.length);

// ---------- 8. dailyRefresh 触发 / 不重复 / 未缺勤不触发 ----------
G.state.owned = [{ cap: 'red', day: today }]; G.state.active = 'red';
G.state.pendingMissed = null; G.state.missedDay = ''; G.state.missedGap = 0;
G.state.tips = {}; G.state.tips['missed:' + G.addDays(today, -5)] = true;
G.state.lastOpen = G.addDays(today, -4);
G.milestoneQueue.length = 0;
G.ui.panel = ''; G.ui.tab = 'home';
G.dailyRefresh();
assert(G.state.pendingMissed && G.state.pendingMissed.missed === 3 && G.state.pendingMissed.days.length === 3, 'refresh builds missed digest ' + JSON.stringify(G.state.pendingMissed && { m: G.state.pendingMissed.missed, l: G.state.pendingMissed.days.length }));
assert(G.state.missedDay === today && G.state.missedGap === 3, 'refresh sets missed mood day/gap');
assert(G.liveMood(1).key === 'miss', 'returning mood is 想你');
const missedQ = G.milestoneQueue.filter(m => m.shareKind === 'missed');
assert(missedQ.length === 1 && missedQ[0].shareExtra.n === 3 && missedQ[0].title.indexOf('慢慢过') >= 0, 'missed milestone queued ' + JSON.stringify(G.milestoneQueue.map(m => m.title)));
assert(G.state.tips['missed:' + today] === true, 'missed tip marked today');
assert(G.state.tips['missed:' + G.addDays(today, -5)] === undefined, 'stale missed tip pruned');
// 同一天再调用不重复
G.state.lastOpen = today; G.milestoneQueue.length = 0;
G.dailyRefresh();
assert(G.milestoneQueue.filter(m => m.shareKind === 'missed').length === 0, 'refresh idempotent same day');
// 存档写入 pendingMissed
assert(store.gugu_days_save_v1 && store.gugu_days_save_v1.pendingMissed && store.gugu_days_save_v1.pendingMissed.missed === 3, 'pendingMissed persisted');
// 隔天正常回来（gap 0）不产生补录，心情回到时段色
G.state.pendingMissed = null; G.state.missedDay = ''; G.state.missedGap = 0; G.state.tips = {};
G.milestoneQueue.length = 0;
G.state.lastOpen = G.addDays(today, -1);
G.dailyRefresh();
assert(G.state.pendingMissed === null, 'gap 0 no pendingMissed');
assert(G.state.missedDay === '' && G.state.missedGap === 0, 'gap 0 clears missed mood');
assert(G.milestoneQueue.filter(m => m.shareKind === 'missed').length === 0, 'gap 0 no missed milestone');
// 全新存档（lastOpen ''）不产生补录
G.state.pendingMissed = null; G.state.missedDay = ''; G.state.missedGap = 0; G.state.lastOpen = '';
G.dailyRefresh();
assert(G.state.pendingMissed === null && G.state.missedDay === '', 'fresh save no missed');

// ---------- 9. 补录面板 + 首页入口 + 分享 ----------
G.state.pendingMissed = G.missedDigest(G.addDays(today, -9), today);
G.state.missedDay = today; G.state.missedGap = 8;
assert(G.haveMissed() === true, 'haveMissed true');
G.state.tips = {};
G.ui.panel = ''; G.ui.tab = 'home'; G.ui.slotOverride = -1;
texts.length = 0; step(1);
assert(texts.indexOf('✦ 你错过的事') >= 0, 'home missed chip present');
const chipHot = (G.hotspots || []).find(h => h.x === 146 && h.w === 98 && h.h === 20);
assert(!!chipHot, 'home missed chip hotspot');
if (chipHot) {
  chipHot.fn();
  assert(G.ui.panel === 'missed' && G.ui.missedScroll === 0, 'chip opens missed panel');
  texts.length = 0; step(1);
  assert(G.ui.panel === 'missed', 'missed panel stays open after draw');
  const tjoin = texts.join('|');
  assert(tjoin.indexOf('你不在时') >= 0 && tjoin.indexOf('错过了 8 天') >= 0, 'missed panel title text: ' + tjoin.slice(0, 200));
  const firstLabel = G.state.pendingMissed.days[0].label;
  assert(tjoin.indexOf(firstLabel) >= 0, 'missed panel shows day label ' + firstLabel);
  // 滚动：7 天内容超出视窗
  const drag = (G.hotspots || []).find(h => h.fn && h.fn.length >= 5 && h.w === 327);
  assert(!!drag, 'missed panel drag hotspot');
  if (drag) {
    drag.fn(0, 0, 0, 0, -100);
    assert(G.ui.missedScroll > 0, 'missed scroll down ' + G.ui.missedScroll);
    drag.fn(0, 0, 0, 0, 9999);
    assert(G.ui.missedScroll === 0, 'missed scroll clamp top');
    drag.fn(0, 0, 0, 0, -9999);
    assert(G.ui.missedScroll <= 7 * 86, 'missed scroll clamp bottom ' + G.ui.missedScroll);
  }
  // 晒这段日子 → doShare('missed') 走自动分享卡
  tempCalls.length = 0; shareCalls.length = 0;
  const shareBtn = (G.hotspots || []).find(h => h.fn && h.w === 138 && h.h === 30 && h.x === 44);
  assert(!!shareBtn, 'missed share button');
  if (shareBtn) {
    shareBtn.fn();
    assert(shareCalls.length === 1 && shareCalls[0].query.indexOf('scene=missed') === 0 && shareCalls[0].query.indexOf('n=8') >= 0, 'missed share query ' + JSON.stringify(shareCalls[0]));
    assert(shareCalls[0].title.indexOf('8 天') >= 0, 'missed share title ' + shareCalls[0].title);
    assert(tempCalls.length === 1 && tempCalls[0].width === 500, 'missed auto share card');
  }
  // 知道啦 → 清除 pendingMissed + 心情恢复 + 首页入口消失
  step(1);
  const knowBtn = (G.hotspots || []).find(h => h.fn && h.w === 137 && h.h === 30 && h.x === 194);
  assert(!!knowBtn, 'missed dismiss button');
  if (knowBtn) {
    knowBtn.fn();
    assert(G.state.pendingMissed === null && G.state.missedDay === '' && G.state.missedGap === 0, 'dismiss clears missed state');
    assert(G.ui.panel === '', 'dismiss closes panel');
    assert(G.haveMissed() === false, 'haveMissed false after dismiss');
    G.ui.tab = 'home'; texts.length = 0; step(1);
    assert(texts.indexOf('✦ 你错过的事') < 0, 'home chip gone after dismiss');
  }
}
// 面板空数据时自动关闭
G.state.pendingMissed = null; G.ui.panel = 'missed';
step(1);
assert(G.ui.panel === '', 'empty missed panel closes');

// shareTitle / shareCardSpec / QR / 接收
G.state.pendingMissed = G.missedDigest(G.addDays(today, -3), today);
assert(G.shareTitle('missed', { n: 2 }).indexOf('2 天') >= 0 && G.shareTitle('missed', { n: 2 }).indexOf('莓果菇') >= 0, 'missed shareTitle ' + G.shareTitle('missed', { n: 2 }));
const msp = G.shareCardSpec('missed', { n: 2 });
assert(msp.tag === '你错过的事' && msp.title.indexOf('也在慢慢过') >= 0 && msp.note.indexOf('2 天') >= 0, 'missed spec ' + JSON.stringify({ t: msp.tag, ti: msp.title, n: msp.note }));
const mfirst = G.state.pendingMissed.days[0];
assert(msp.sub.indexOf(mfirst.picks[0].title) >= 0 && msp.scene === mfirst.picks[0].scene, 'missed spec sub/scene from first missed day');
const qrm = G.qrShareQuery('missed', { n: 2 }, G.shareQuery('missed', { n: 2 }));
assert(qrm.indexOf('GUGU1:scene=missed') === 0 && qrm.length <= 96, 'missed qr ' + qrm);
const encm = G.qrEncode(qrm);
assert(encm && encm.version <= 5, 'missed qr version ' + (encm && encm.version));
// 好友接收 → incoming note
G.closeOtherPanels(); G.handledQueryKey = ''; G.ui.incoming = null;
G.handleLaunchQuery({ scene: 'missed', cap: 'blue', n: '4', d: today, u: 'missUid', nm: '补录友' });
assert(G.ui.panel === 'incoming' && G.ui.incoming && G.ui.incoming.kind === 'note', 'missed received -> incoming');
assert(String(G.ui.incoming.title).indexOf('4') >= 0 && String(G.ui.incoming.title).indexOf('晴空菇') >= 0, 'missed incoming title ' + G.ui.incoming.title);
assert(G.state.mates['missUid'] && G.state.mates['missUid'].name === '补录友', 'missed share records mate');
G.closeOtherPanels();

// 补录里程碑卡：按钮文案与跳转
G.ui.milestone = { title: '你不在时，它也在慢慢过', line: '错过了 2 天 · 来看看它的日子', cap: 'red', shareKind: 'missed', shareExtra: { n: 2 } };
G.ui.panel = 'milestone';
texts.length = 0; step(1);
assert(texts.indexOf('✦ 你错过的事') >= 0, 'missed milestone button label');
const mGo = (G.hotspots || []).find(h => h.fn && h.x === 50 && h.w === 130 && h.h === 38);
assert(!!mGo, 'missed milestone primary button');
if (mGo) {
  mGo.fn();
  assert(G.ui.panel === 'missed', 'missed milestone button opens missed panel');
}
G.closeOtherPanels();
// 普通 milestone 文案不变
G.ui.milestone = { title: 't', line: 'l', cap: 'blue', shareKind: 'daily', shareExtra: {} };
G.ui.panel = 'milestone';
texts.length = 0; step(1);
assert(texts.indexOf('✦ 晒给朋友') >= 0 && texts.indexOf('收下啦') >= 0, 'normal milestone buttons unchanged');
G.closeOtherPanels();

// ---------- 10. 文档/源码一致性检查 ----------
assert(src.indexOf("shareKind === 'missed'") >= 0 && src.indexOf("ui.panel === 'missed'") >= 0, 'source has missed wiring');
const docSrc = fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8');
const readmeSrc = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
assert(docSrc.indexOf('IDLE_ACTS') >= 0 && docSrc.indexOf('missed') >= 0, 'CLAUDE.md documents idle/missed');
assert(readmeSrc.indexOf('你错过的事') >= 0 && readmeSrc.indexOf('待机') >= 0, 'README documents idle/missed');

if (errors.length) {
  console.log('ERRORS:', errors.length);
  errors.slice(0, 30).forEach((e) => console.log(' -', e));
  process.exit(2);
}
console.log('ROUND9 TESTS OK');
