// Round-27: 生活流水册（把和它一起做过的小事按天翻成一册）回归
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const _dataJs = fs.readFileSync(path.join(ROOT, "src", "data.js"), "utf8");
const srcText = src + "\n" + _dataJs; // 拆分后表在 src/data.js，扫描用拼接源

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

// ---------- 1. lifeBookRows：12 行、顺序、今天/active/quiet 判定 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  const rows = g.lifeBookRows();
  assert(Array.isArray(rows) && rows.length === 12, 'T1 rows length 12, got ' + (rows && rows.length));
  assert(rows[0].day === today, 'T1 first row is today ' + rows[0].day + ' vs ' + today);
  assert(rows[1].day === g.addDays(today, -1), 'T1 second row is yesterday');
  assert(rows[11].day === g.addDays(today, -11), 'T1 last row is today-11');
  // 空存档：today 行有兜底（boot 的 dailyRefresh 建了 dayMarks[today]），其余历史日 quiet
  assert(rows[0].state === 'today', 'T1 first row state today, got ' + rows[0].state);
  assert(typeof rows[0].label === 'string' && rows[0].label.length > 0, 'T1 today label non-empty: ' + rows[0].label);
  assert(rows[0].weather && rows[0].weather.k && rows[0].weather.name, 'T1 today weather present: ' + JSON.stringify(rows[0].weather));
  assert(rows[0].ev && rows[0].ev.title, 'T1 today ev present: ' + JSON.stringify(rows[0].ev));
  assert(rows[0].diary && rows[0].diary.title, 'T1 today diary present');
  // 确定性：同一天两次调用结果一致
  const rows2 = g.lifeBookRows();
  assert(JSON.stringify(rows[0]) === JSON.stringify(rows2[0]), 'T1 rows deterministic for today');
  // 空历史日是 quiet，随缘分隔
  let quietSeen = false;
  for (const r of rows) if (r.state === 'quiet') quietSeen = true;
  assert(quietSeen, 'T1 empty history has quiet rows');
  // 活动日（有 dailyStats）应为 active
  g.state.dayMarks = {};
  g.state.dailyStats = {};
  g.state.dailyAnswers = {};
  g.state.photos = [];
  g.state.letters = [];
  const d3 = g.addDays(today, -3);
  g.state.dailyStats[d3] = { pets: 5, notes: 1, photos: 0, draws: 0 };
  const rows3 = g.lifeBookRows();
  const r3 = rows3.find(r => r.day === d3);
  assert(r3 && r3.state === 'active', 'T1 dailyStats-only day = active, got ' + (r3 && r3.state));
  assert(r3.pets === 5 && r3.notes === 1, 'T1 active row counts ' + JSON.stringify(r3));
  // 纯 dayMarks.n 的活动日
  const d5 = g.addDays(today, -5);
  g.state.dayMarks[d5] = { c: 'red', e: 2, n: 3 };
  const rows4 = g.lifeBookRows();
  const r5 = rows4.find(r => r.day === d5);
  assert(r5 && r5.state === 'active', 'T1 dayMarks.n day = active');
  // 纯答题日
  const d7 = g.addDays(today, -7);
  g.state.dailyAnswers[d7] = '今天的风很软';
  const rows5 = g.lifeBookRows();
  const r7 = rows5.find(r => r.day === d7);
  assert(r7 && r7.state === 'active' && r7.answered === true, 'T1 answered day = active');
  // 纯信件日
  const d8 = g.addDays(today, -8);
  g.state.letters.push({ id: 'lb1', cap: 'blue', msg: 'hi', d: d8, read: false, reply: '' });
  const rows6 = g.lifeBookRows();
  const r8 = rows6.find(r => r.day === d8);
  assert(r8 && r8.state === 'active' && r8.letters === 1, 'T1 letter day = active with letters=1, got ' + JSON.stringify(r8));
  // 有 mark 但 n=0 且无其它痕迹 → quiet
  const d9 = g.addDays(today, -9);
  g.state.dayMarks[d9] = { c: 'blue', e: 0, n: 0 };
  const rows7 = g.lifeBookRows();
  const r9 = rows7.find(r => r.day === d9);
  assert(r9 && r9.state === 'quiet', 'T1 mark with n=0 and nothing else = quiet, got ' + (r9 && r9.state));
}

// ---------- 2. 节气徽章 + photos 计数 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  // 从 TERMS 里拿一个 md 去构造一个节气日（今天是 2026-12-28 → md = 12-28；把 d 对准 TERMS[0].md 所在月的同日期）
  // 更稳的办法：直接用今天测 termName —— 若今天是节气日 termName 非空，否则找过去 12 天里的节气日
  const rows = g.lifeBookRows();
  const terms = g.TERMS || [];
  let foundTermDay = null;
  for (const r of rows) {
    const md = r.day.slice(5);
    if (terms.some(t => t.md === md)) { foundTermDay = r; break; }
  }
  assert(typeof rows[0].termName === 'string' || rows[0].termName === null, 'T2 termName is string|null');
  if (foundTermDay) {
    assert(foundTermDay.termName && foundTermDay.termName.length > 0, 'T2 term day has termName: ' + foundTermDay.day + ' ' + foundTermDay.termName);
  }
  // photos 计数
  const d2 = g.addDays(today, -2);
  g.state.photos.push({ spot: 'meadow', spotName: '草地', cap: 'blue', day: d2 });
  g.state.photos.push({ spot: 'home', spotName: '我家', cap: 'blue', day: d2 });
  const rows2 = g.lifeBookRows();
  const r2 = rows2.find(r => r.day === d2);
  assert(r2 && r2.photos === 2 && r2.state === 'active', 'T2 photos counted 2, got ' + JSON.stringify(r2 && { p: r2.photos, s: r2.state }));
}

// ---------- 3. openLifeBookPanel 开合干净 + 面板渲染 ----------
{
  const h = boot();
  const g = h.g;
  g.state.owned = [{ cap: 'red', day: g.todayKey() }];
  g.state.active = 'red';
  g.closeOtherPanels();
  g.openLifeBookPanel();
  assert(g.ui.panel === 'lifeBook', 'T3 openLifeBookPanel sets panel=lifeBook, got ' + g.ui.panel);
  assert(g.ui.lifeBookScroll === 0, 'T3 lifeBookScroll reset to 0');
  h.stepFrame();
  assert(h.errs() === 0, 'T3 lifeBook panel renders without error');
  g.closeOtherPanels();
  assert(g.ui.panel === '', 'T3 closeOtherPanels clears panel');
  // 再开再关也不出错；滚动几帧
  g.openLifeBookPanel();
  g.ui.lifeBookScroll = 20;
  h.stepFrame();
  h.stepFrame();
  assert(h.errs() === 0, 'T3 scrolled panel renders without error');
  g.closeOtherPanels();
}

// ---------- 4. 面板滚动热点 + footer 分享按钮 ----------
{
  const h = boot();
  const g = h.g;
  g.state.owned = [{ cap: 'red', day: g.todayKey() }];
  g.state.active = 'red';
  // 充数据让 contentH > viewH（12 active 行 × 74 = 888 > viewH）
  const today = g.todayKey();
  for (let i = 0; i < 12; i++) {
    g.state.dailyStats[g.addDays(today, -i)] = { pets: i + 1, notes: 0, photos: 0, draws: 0 };
  }
  g.openLifeBookPanel();
  h.stepFrame();
  assert(h.errs() === 0, 'T4 full 12-active panel renders');
  // 滚动热点（5 参 drag handler）
  const scrollHot = (g.hotspots || []).find(hp => hp.fn && hp.fn.length >= 5 && hp.w === 327);
  assert(!!scrollHot, 'T4 scroll drag hotspot present');
  if (scrollHot) {
    const before = g.ui.lifeBookScroll;
    scrollHot.fn(0, 0, 0, 0, -30);
    assert(g.ui.lifeBookScroll === before + 30, 'T4 moveY -30 scrolls +30, got ' + (g.ui.lifeBookScroll - before));
    scrollHot.fn(0, 0, 0, 0, 1000); // 大幅下拉 clamp 到 0
    assert(g.ui.lifeBookScroll === 0, 'T4 scroll clamped to 0 on overscroll, got ' + g.ui.lifeBookScroll);
    scrollHot.fn(0, 0, 0, 0, -100000); // 大幅上推 clamp 到 max
    assert(g.ui.lifeBookScroll > 0, 'T4 scroll clamped to max, got ' + g.ui.lifeBookScroll);
  }
  // footer 分享按钮：标签「✦ 晒我们的日子」（y = cardY + cardH - 54 ≈ 524）
  const shareBtn = (g.hotspots || []).find(hp => hp.x === 44 && hp.w === 138 && hp.h === 30 && hp.y > 400 && hp.y < g.H - 100 - g.navH || (hp.x === 44 && hp.w === 138 && hp.h === 30 && hp.y === 524));
  assert(!!shareBtn, 'T4 share button hotspot present');
  h.shareCalls.length = 0; h.tempCalls.length = 0;
  if (shareBtn) {
    shareBtn.fn();
    assert(h.shareCalls.length === 1, 'T4 share called');
    const s = h.shareCalls[0];
    assert(s.query.indexOf('scene=life') === 0, 'T4 share query scene=life, got ' + s.query);
    assert(/&d=\d{4}-\d{2}-\d{2}/.test(s.query), 'T4 share query carries d, got ' + s.query);
    assert(s.query.indexOf('d=' + today) > 0, 'T4 share d defaults to newest active row (today), got ' + s.query);
    assert(h.tempCalls.length === 1 && h.tempCalls[0].width === 500, 'T4 auto share card rendered 500x400');
  }
  // 关闭按钮
  const closeBtn = (g.hotspots || []).find(hp => hp.x === 150 && hp.w === 75 && hp.h === 26);
  assert(!!closeBtn, 'T4 close hotspot present');
  if (closeBtn) { closeBtn.fn(); assert(g.ui.panel === '', 'T4 close clears panel'); }
}

// ---------- 5. 伪造混合数据：active/quiet 混排渲染 + 最新 active 日分享 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'green', day: today }];
  g.state.active = 'green';
  g.state.dayMarks = {};
  g.state.dailyStats = {};
  g.state.dailyAnswers = {};
  g.state.photos = [];
  g.state.letters = [];
  // 只有 -4 天和 -9 天是 active
  const d4 = g.addDays(today, -4);
  const d9 = g.addDays(today, -9);
  g.state.dayMarks[d4] = { c: 'purple', e: 1, n: 6 };
  g.state.dailyStats[d9] = { pets: 2, notes: 1, photos: 0, draws: 0 };
  g.openLifeBookPanel();
  h.stepFrame();
  assert(h.errs() === 0, 'T5 mixed rows render without error');
  h.shareCalls.length = 0;
  // footer share 应取最新 active 行（today 行始终为 'today' state ≠ quiet → 取 today）
  const rows = g.lifeBookRows();
  const firstActive = rows.find(r => r.state !== 'quiet');
  assert(firstActive && firstActive.day === today, 'T5 newest non-quiet row is today');
  // 直接调 spec 函数验证 d4 的卡面
  const spec4 = g.shareCardSpec('life', { d: d4 });
  assert(spec4 && spec4.tag === '我们的生活', 'T5 spec tag, got ' + (spec4 && spec4.tag));
  assert(spec4.title.indexOf(' 的一天') > 0, 'T5 spec title: ' + spec4.title);
  assert(spec4.scene && typeof spec4.scene === 'string', 'T5 spec scene: ' + spec4.scene);
  const spec9 = g.shareCardSpec('life', { d: d9 });
  assert(spec9.note.indexOf('摸了 2 下') >= 0, 'T5 spec note carries dailyStats pets: ' + spec9.note);
  g.closeOtherPanels();
}

// ---------- 6. doShare('life') 全链路 + shareTitle ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  h.shareCalls.length = 0; h.tempCalls.length = 0;
  g.doShare('life', { d: today });
  assert(h.shareCalls.length === 1, 'T6 doShare called once');
  const s = h.shareCalls[0];
  assert(s.query.indexOf('scene=life') === 0, 'T6 query scene=life, got ' + s.query);
  assert(s.query.indexOf('d=' + today) > 0, 'T6 query d=today');
  // title
  const title = g.shareTitle('life', { d: today });
  assert(title.indexOf('翻到') === 0 && title.indexOf('流水册') > 0, 'T6 shareTitle: ' + title);
  assert(s.title === title, 'T6 share title matches shareTitle');
  assert(h.tempCalls.length === 1 && h.tempCalls[0].width === 500 && h.tempCalls[0].height === 400, 'T6 card 500x400');
  // 昨天 d 也可以
  const y = g.addDays(today, -1);
  h.shareCalls.length = 0;
  g.doShare('life', { d: y });
  assert(h.shareCalls[0].query.indexOf('d=' + y) > 0, 'T6 yesterday d passes through');
}

// ---------- 7. QR ≤96 + version ≤5（不改动 QR_FIELD_KEYS 的前提下） ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  const full = g.shareQuery('life', { d: g.addDays(today, -4) });
  const qrq = g.qrShareQuery('life', { d: g.addDays(today, -4) }, full);
  assert(typeof qrq === 'string' && qrq.length <= 96, 'T7 qr payload <=96, got ' + (qrq && qrq.length) + ' ' + qrq);
  assert(qrq.indexOf('GUGU1:') === 0, 'T7 qr has prefix');
  const enc = g.qrEncode(qrq);
  assert(enc && enc.version <= 5, 'T7 qr version <=5, got ' + (enc && enc.version));
  // 解码回来应含 scene=life
  const parsed = g.parseShareCode(qrq);
  assert(parsed && parsed.scene === 'life', 'T7 parseShareCode roundtrip scene=life, got ' + JSON.stringify(parsed));
}

// ---------- 8. friendSceneHint('life') + handleLaunchQuery 落 incoming ----------
{
  const h = boot();
  const g = h.g;
  const hint = g.friendSceneHint('life', 'blue', {});
  assert(hint && hint.kind === 'note', 'T8 hint kind note, got ' + JSON.stringify(hint));
  assert(hint.title.indexOf('日子册') >= 0, 'T8 hint title mentions 日子册: ' + hint.title);
  // handleLaunchQuery 未识别 scene 走 hint 通道 → incoming
  g.handledQueryKey = '';
  g.handleLaunchQuery({ scene: 'life', cap: 'red', d: g.addDays(g.todayKey(), -2), u: 'lifeuid', nm: '流水友' });
  assert(g.ui.panel === 'incoming' && g.ui.incoming && g.ui.incoming.kind === 'note', 'T8 launch query lands incoming note, got ' + g.ui.panel + ' ' + JSON.stringify(g.ui.incoming));
  assert(g.ui.incoming.title.indexOf('日子册') >= 0, 'T8 incoming title: ' + g.ui.incoming.title);
  // 重复同 key 不再弹
  g.closeOtherPanels();
  g.handleLaunchQuery({ scene: 'life', cap: 'red', d: g.addDays(g.todayKey(), -2), u: 'lifeuid', nm: '流水友' });
  assert(g.ui.panel === '', 'T8 dedupe: same query not re-handled');
  // 不同 d 可再次弹
  g.handleLaunchQuery({ scene: 'life', cap: 'red', d: g.addDays(g.todayKey(), -5), u: 'lifeuid', nm: '流水友' });
  assert(g.ui.panel === 'incoming', 'T8 different d re-handled');
  g.closeOtherPanels();
}

// ---------- 9. diary 面板入口按钮（不挤占既有按钮） ----------
{
  const h = boot();
  const g = h.g;
  g.state.owned = [{ cap: 'red', day: g.todayKey() }];
  g.state.active = 'red';
  g.openDiaryPanel();
  h.stepFrame();
  assert(h.errs() === 0, 'T9 diary panel renders (with new entry button)');
  // 新入口：x=223 w=120 h=24
  const entryBtn = (g.hotspots || []).find(hp => hp.x === 223 && hp.w === 120 && hp.h === 24);
  assert(!!entryBtn, 'T9 lifeBook entry button present in diary panel');
  if (entryBtn) {
    entryBtn.fn();
    assert(g.ui.panel === 'lifeBook', 'T9 entry opens lifeBook, got ' + g.ui.panel);
  }
  // 既有晒日记按钮仍在
  g.closeOtherPanels();
  g.openDiaryPanel();
  h.stepFrame();
  const diaryShare = (g.hotspots || []).find(hp => hp.x === 44 && hp.w === 138 && hp.h === 30);
  assert(!!diaryShare, 'T9 old diary share button still present');
  h.shareCalls.length = 0;
  if (diaryShare) {
    diaryShare.fn();
    assert(h.shareCalls.length === 1 && h.shareCalls[0].query.indexOf('scene=diary') === 0, 'T9 old diary share still works: ' + (h.shareCalls[0] && h.shareCalls[0].query));
  }
  g.closeOtherPanels();
}

// ---------- 10. 零新存档字段（state 默认对象与归一化不动） ----------
{
  // 源码级检查：lifeBook 相关只有 ui.lifeBookScroll（ui 对象，非 state），无 state.lifeBook*
  assert(srcText.indexOf('state.lifeBook') < 0, 'T10 no state.lifeBook* fields');
  assert(srcText.indexOf('lifeBookScroll') >= 0, 'T10 ui.lifeBookScroll exists');
  // 存档 round-trip：save + 重新 boot 不出 pick 不丢数据（零新字段）也就无需归一化
  const store = {};
  const h0 = boot({ store });
  h0.g.state.owned = [{ cap: 'red', day: h0.g.todayKey() }];
  h0.g.state.active = 'red';
  h0.g.state.coins = 77;
  h0.g.save();
  const h1 = boot({ store: h0.store });
  assert(h1.g.state.coins === 77, 'T10 save roundtrip coins 77, got ' + h1.g.state.coins);
  assert(h1.errs() === 0, 'T10 reboot no error');
}

// ---------- 11. walk/touch/bubble 仍正常（不 regresión 行为） ----------
{
  const h = boot();
  const g = h.g;
  g.state.owned = [{ cap: 'red', day: g.todayKey() }];
  g.state.active = 'red';
  g.ui.tab = 'home';
  h.stepFrame();
  assert(h.errs() === 0, 'T11 home renders');
  // 走位仍在推进（生命走位热点存在 petHot）
  const pet = (g.hotspots || []).find(hp => hp.isPet);
  assert(!!pet, 'T11 petHot still present');
  // touch 分区函数仍在
  assert(typeof g.zoneOfY === 'function', 'T11 zoneOfY still defined');
  // 情绪气泡表仍在（MOOD_BUBBLE_LINES/LINES by mood key，页面变量经由 vm context 暴露）
  assert(srcText.indexOf('var MOOD_BUBBLE_LINES = {') >= 0, 'T11 MOOD_BUBBLE_LINES intact');
  // lifeBook 分享卡不泄走位：spec.scene 用 hash 派生、不读 walkState
  const spec = g.shareCardSpec('life', {});
  assert(spec.scene, 'T11 life spec scene deterministic: ' + spec.scene);
}

// ---------- 12. 晒一晒 groups 仍 40 条 ----------
{
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T12 share sheet opts count 40, got ' + count);
  }
}

console.log(bad ? 'ROUND27 TESTS FAILED ' + bad : 'ROUND27 TESTS OK');
process.exit(bad ? 2 : 0);
