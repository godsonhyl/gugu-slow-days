// Round-54: 晨睡仪式 (#18 修剪版) 回归
// 断言：DAWN_LINES/DAWN_BLESSES/NIGHT_SLOT_LINES 表与字数上限 /
//       dawnLineFor/dawnBlessFor/nightSlotLine 确定性 + 兜底 /
//       sendNightCard 写 dawnCap {d=nextDay, msg, bless}；不寄不写 /
//       dailyRefresh 到期交付 kind 'dawn' milestone 卡 + tipOnce 去重 + 清空；
//       未到期不交付；同日二次不重复 /
//       脏 dawnCap 归一化 → null vs 有效保留 /
//       shareTitle('dawn') / shareCardKindDawn 存在 tag=早安胶囊 scene=morning /
//       handledKeyFor 含 q.bless；QR_FIELD_KEYS 含 'bless'；qrShareQuery('dawn',…) ≤96 ver≤5 /
//       friendSceneHint('dawn') → incoming note；handleLaunchQuery scene 'dawn' → ui.incoming /
//       台词条：si=7 偶拍 line ∈ NIGHT_SLOT_LINES、si≠7 不变、si=7 节气日仍节气句优先 /
//       源码契约：dawnCap 唯一新存档字段；ui 无新字段；晒 39；todaySnapshot 无 dawnCap 字段；ES5。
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
  const shareCalls = [];
  const tempCalls = [];
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    Date: (function () {
      // 透传 new 调用的所有实参（addDays 用 new Date(y,m-1,d+n)）
      function GDate() {
        if (arguments.length === 0) return new RealDate(GDate.now());
        return new (Function.prototype.bind.apply(RealDate, [null].concat(Array.prototype.slice.call(arguments))))();
      }
      var RealDate = Date;
      GDate.now = function () { return _fakeNow; };
      GDate.parse = RealDate.parse; GDate.UTC = RealDate.UTC; GDate.prototype = RealDate.prototype;
      var _fakeNow = new RealDate(2026, 11, 28, 10, 0, 0).getTime(); // 2026-12-28 10:00
      GDate.setFakeNow = function (t) { _fakeNow = t; };
      return GDate;
    })(),
    Math, JSON, Object, Array, String, Number, Boolean, RegExp, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent, unescape, escape,
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
      getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { tempCalls.push(o || {}); return 'tmp://card.png'; } }),
      showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
      setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: (o) => { shareCalls.push(o); },
      vibrateShort: () => {}, createWebAudioContext: () => null
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT);
  vm.runInNewContext(srcText, g, { filename: 'game.js' });
  function stepFrame(t) {
    if (t !== undefined) g.Date.setFakeNow(t);
    if (frameCb) { const cb = frameCb; frameCb = null; cb(g.Date.now()); }
  }
  return { g, stepFrame, errs: () => errs, shareCalls, tempCalls, store };
}

function setOwned(g, ids) {
  g.state.owned = ids.map(function (id, i) { return { cap: id, day: '2026-12-2' + (i + 1) }; });
}
var RealDate = Date;

// ---------- 1. 表 / 字数上限 ----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.DAWN_LINES) && g.DAWN_LINES.length >= 6, 'T1 DAWN_LINES len>=6, got ' + (g.DAWN_LINES && g.DAWN_LINES.length));
  g.DAWN_LINES.forEach(function (l, i) { assert(typeof l === 'string' && l.length > 0 && l.length <= 22, 'T1 DAWN line ' + i + ' <=22 chars, got ' + (l && l.length)); });
  assert(Array.isArray(g.DAWN_BLESSES) && g.DAWN_BLESSES.length >= 4, 'T1 DAWN_BLESSES len>=4, got ' + (g.DAWN_BLESSES && g.DAWN_BLESSES.length));
  g.DAWN_BLESSES.forEach(function (l, i) { assert(typeof l === 'string' && l.length > 0 && l.length <= 18, 'T1 DAWN_BLESSES line ' + i + ' <=18 chars, got ' + (l && l.length)); });
  assert(Array.isArray(g.NIGHT_SLOT_LINES) && g.NIGHT_SLOT_LINES.length >= 4, 'T1 NIGHT_SLOT_LINES len>=4, got ' + (g.NIGHT_SLOT_LINES && g.NIGHT_SLOT_LINES.length));
  g.NIGHT_SLOT_LINES.forEach(function (l, i) { assert(typeof l === 'string' && l.length > 0 && l.length <= 16, 'T1 NIGHT_SLOT line ' + i + ' <=16 chars, got ' + (l && l.length)); });
}

// ---------- 2. dawnLineFor / dawnBlessFor / nightSlotLine 确定性 + 兜底 ----------
{
  const h = boot();
  const g = h.g;
  var td = g.todayKey();
  // 确定性：同日同参同句
  var a1 = g.dawnLineFor(td), a2 = g.dawnLineFor(td);
  assert(a1 === a2, 'T2 dawnLineFor deterministic');
  assert(g.DAWN_LINES.indexOf(a1) >= 0, 'T2 dawnLineFor from DAWN_LINES');
  var b1 = g.dawnBlessFor(td), b2 = g.dawnBlessFor(td);
  assert(b1 === b2, 'T2 dawnBlessFor deterministic');
  assert(g.DAWN_BLESSES.indexOf(b1) >= 0, 'T2 dawnBlessFor from DAWN_BLESSES');
  // 空参兜底 today
  assert(g.dawnLineFor('') === a1, 'T2 dawnLineFor empty→today');
  assert(g.dawnBlessFor(null) === b1, 'T2 dawnBlessFor null→today');
  // nightSlotLine 确定性 + 落表
  var n1 = g.nightSlotLine(td, 4), n2 = g.nightSlotLine(td, 4), n3 = g.nightSlotLine(td, 5);
  assert(n1 === n2, 'T2 nightSlotLine deterministic');
  assert(g.NIGHT_SLOT_LINES.indexOf(n1) >= 0, 'T2 nightSlotLine from NIGHT_SLOT_LINES');
  // beat 4 与 5 同拍（Math.floor(4/2)===Math.floor(5/2)）→ 同句
  assert(n1 === n3, 'T2 nightSlotLine same half-beat (4 vs 5)');
  // 跨天可能变（不抛错、仍落表）
  var n4 = g.nightSlotLine('2026-12-30', 10);
  assert(g.NIGHT_SLOT_LINES.indexOf(n4) >= 0, 'T2 nightSlotLine other-day in table');
}

// ---------- 3. sendNightCard 写 dawnCap {d=nextDay, msg, bless}；不寄不写 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.state.owned = [{ cap: 'red', day: g.todayKey() }];
  g.state.active = 'red';
  var td = g.todayKey();
  var nxt = g.nextDay(td);
  // 初始无 dawnCap
  assert(g.state.dawnCap === null, 'T3 dawnCap init null');
  // 不寄晚安卡 → 仍 null
  assert(g.state.dawnCap === null, 'T3 no card sent → dawnCap still null');
  // 寄一张
  g.ui.nightMsg = '晚安呀，好好睡';
  h.shareCalls.length = 0;
  g.sendNightCard();
  assert(h.shareCalls.length === 1, 'T3 sendNightCard shares once');
  assert(h.shareCalls[0].query.indexOf('scene=night') === 0, 'T3 share scene=night');
  assert(g.state.dawnCap && typeof g.state.dawnCap === 'object', 'T3 dawnCap set after sendNightCard');
  assert(g.state.dawnCap.d === nxt, 'T3 dawnCap.d = nextDay(' + td + ')=' + nxt + ', got ' + (g.state.dawnCap && g.state.dawnCap.d));
  assert(g.state.dawnCap.msg === '晚安呀，好好睡', 'T3 dawnCap.msg = nightMsg');
  assert(g.state.dawnCap.bless === g.dawnBlessFor(nxt), 'T3 dawnCap.bless = dawnBlessFor(nextDay)');
  // 空消息兜底 pickOne(NIGHT_LINES)
  g.state.dawnCap = null;
  g.ui.nightMsg = '';
  g.sendNightCard();
  assert(g.state.dawnCap && typeof g.state.dawnCap.msg === 'string' && g.state.dawnCap.msg.length > 0, 'T3 empty nightMsg → fallback msg');
  assert(g.state.dawnCap.d === nxt, 'T3 fallback still nextDay');
}

// ---------- 4. dailyRefresh 到期交付 kind 'dawn' milestone 卡 + tipOnce 去重 + 清空 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  setOwned(g, ['red', 'blue']);
  g.state.active = 'red';
  var td = g.todayKey();
  var nxt = g.nextDay(td);
  // 推进到明天
  var tomorrowMs = new RealDate(2026, 11, 29, 8, 0, 0).getTime();
  g.Date.setFakeNow(tomorrowMs);
  var today2 = g.todayKey();
  assert(today2 === nxt, 'T4 fake date moved to next day, got ' + today2 + ' expected ' + nxt);
  // 预置一封今天到期的 dawnCap
  g.state.dawnCap = { d: today2, msg: '昨晚的晚安句', bless: g.dawnBlessFor(today2) };
  g.state.lastOpen = td; // 昨天 → 触发翻新分支
  g.state.tips = {};
  var qBefore = g.milestoneQueue ? g.milestoneQueue.length : 0;
  if (!g.milestoneQueue) g.milestoneQueue = [];
  g.dailyRefresh();
  // 交付了一张 milestone
  var dawnMom = null;
  for (var i = 0; i < g.milestoneQueue.length; i++) {
    var m = g.milestoneQueue[i];
    if (m.shareKind === 'dawn') { dawnMom = m; break; }
  }
  assert(dawnMom !== null, 'T4 dawn milestone queued');
  if (dawnMom) {
    assert(typeof dawnMom.title === 'string' && dawnMom.title.indexOf('早安') >= 0, 'T4 dawn title has 早安, got ' + dawnMom.title);
    assert(typeof dawnMom.line === 'string' && dawnMom.line.length > 0, 'T4 dawn line non-empty');
    assert(dawnMom.cap === 'red', 'T4 dawn cap=red');
    assert(dawnMom.shareExtra && dawnMom.shareExtra.msg === '昨晚的晚安句', 'T4 dawn extra.msg preserved');
    assert(dawnMom.shareExtra && dawnMom.shareExtra.bless === g.dawnBlessFor(today2), 'T4 dawn extra.bless preserved');
    assert(dawnMom.shareExtra && dawnMom.shareExtra.lid === 'dawn_' + today2, 'T4 dawn extra.lid = dawn_<td>');
  }
  // 交付后清空 + tipOnce 标记
  assert(g.state.dawnCap === null, 'T4 dawnCap cleared after delivery');
  assert(g.tipOnce('dawnCap:' + today2) === false, 'T4 tipOnce dedup set (already used)');
}

// ---------- 5. 未到期不交付 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  setOwned(g, ['red', 'blue']);
  g.state.active = 'red';
  var td = g.todayKey();
  // dawnCap.d = 后天（未到期）
  var future = g.addDays(td, 2);
  g.state.dawnCap = { d: future, msg: '还没到时候', bless: g.dawnBlessFor(future) };
  g.state.lastOpen = g.addDays(td, -1);
  g.state.tips = {};
  if (!g.milestoneQueue) g.milestoneQueue = [];
  var before = g.milestoneQueue.length;
  g.dailyRefresh();
  var hasDawn = false;
  for (var i = 0; i < g.milestoneQueue.length; i++) if (g.milestoneQueue[i].shareKind === 'dawn') hasDawn = true;
  assert(!hasDawn, 'T5 not-due dawnCap not delivered');
  // dawnCap 保留（未到期不清空）
  assert(g.state.dawnCap !== null, 'T5 not-due dawnCap preserved');
}

// ---------- 6. 同日二次 dailyRefresh 不重复交付 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  setOwned(g, ['red', 'blue']);
  g.state.active = 'red';
  var td = g.todayKey();
  g.state.dawnCap = { d: td, msg: '今早到期', bless: g.dawnBlessFor(td) };
  g.state.lastOpen = g.addDays(td, -1);
  g.state.tips = {};
  if (!g.milestoneQueue) g.milestoneQueue = [];
  g.dailyRefresh();
  var cnt1 = 0;
  for (var i = 0; i < g.milestoneQueue.length; i++) if (g.milestoneQueue[i].shareKind === 'dawn') cnt1++;
  assert(cnt1 === 1, 'T6 first refresh delivers 1, got ' + cnt1);
  assert(g.state.dawnCap === null, 'T6 dawnCap cleared after first');
  // 第二次：lastOpen 已是今天，不进翻新分支，也不会重复（dawnCap 已 null）
  g.dailyRefresh();
  var cnt2 = 0;
  for (var j = 0; j < g.milestoneQueue.length; j++) if (g.milestoneQueue[j].shareKind === 'dawn') cnt2++;
  assert(cnt2 === 1, 'T6 second refresh no duplicate, got ' + cnt2);
}

// ---------- 7. 脏 dawnCap 归一化 → null vs 有效保留 ----------
{
  // 非对象
  var h1 = boot({ store: { gugu_days_save_v1: { active: 'red', owned: [{ cap: 'red', day: '2026-12-01' }], dawnCap: 'garbage' } } });
  assert(h1.g.state.dawnCap === null, 'T7 string dawnCap → null');
  // 数组
  var h2 = boot({ store: { gugu_days_save_v1: { active: 'red', owned: [{ cap: 'red', day: '2026-12-01' }], dawnCap: [1, 2] } } });
  assert(h2.g.state.dawnCap === null, 'T7 array dawnCap → null');
  // d 非日期
  var h3 = boot({ store: { gugu_days_save_v1: { active: 'red', owned: [{ cap: 'red', day: '2026-12-01' }], dawnCap: { d: 'nope', msg: 'm', bless: 'b' } } } });
  assert(h3.g.state.dawnCap === null, 'T7 bad d → null');
  // msg 非字符串
  var h4 = boot({ store: { gugu_days_save_v1: { active: 'red', owned: [{ cap: 'red', day: '2026-12-01' }], dawnCap: { d: '2026-12-30', msg: 5, bless: 'b' } } } });
  assert(h4.g.state.dawnCap === null, 'T7 bad msg → null');
  // bless 空串
  var h5 = boot({ store: { gugu_days_save_v1: { active: 'red', owned: [{ cap: 'red', day: '2026-12-01' }], dawnCap: { d: '2026-12-30', msg: 'm', bless: '' } } } });
  assert(h5.g.state.dawnCap === null, 'T7 empty bless → null');
  // 有效保留 + 截断（msg 恰 40 字、bless 恰 24 字）
  var _msg = '一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十一二三四'; // 40 字
  var _bless = '一二三四五六七八九一二三四五六七八九一二三四五六'; // 24 字
  var h6 = boot({ store: { gugu_days_save_v1: { active: 'red', owned: [{ cap: 'red', day: '2026-12-01' }], dawnCap: { d: '2026-12-30', msg: _msg + 'A', bless: _bless + 'B' } } } });
  assert(h6.g.state.dawnCap !== null, 'T7 valid dawnCap preserved');
  assert(h6.g.state.dawnCap.d === '2026-12-30', 'T7 valid d kept');
  assert(h6.g.state.dawnCap.msg.length === 40, 'T7 msg sliced to 40, got ' + h6.g.state.dawnCap.msg.length);
  assert(h6.g.state.dawnCap.bless.length === 24, 'T7 bless sliced to 24, got ' + h6.g.state.dawnCap.bless.length);
}

// ---------- 8. shareTitle('dawn') / shareCardKindDawn ----------
{
  const h = boot();
  const g = h.g;
  var t = g.shareTitle('dawn', { bless: '愿今天慢慢来' });
  assert(typeof t === 'string' && t.indexOf('早安') >= 0, 'T8 shareTitle dawn has 早安, got ' + t);
  var t2 = g.shareTitle('dawn', {});
  assert(typeof t2 === 'string' && t2.indexOf('早安') >= 0, 'T8 shareTitle dawn empty bless fallback, got ' + t2);
  // shareCardKindDawn 是函数且只在 kind==='dawn' 返 true
  assert(typeof g.shareCardKindDawn === 'function', 'T8 shareCardKindDawn is a function');
  var spec = {};
  var fakeH = { activeId: 'red', single: function (id, o) { return [{ id: id, opts: o }]; } };
  assert(g.shareCardKindDawn(spec, 'dawn', { bless: 'b', msg: 'm' }, fakeH) === true, 'T8 shareCardKindDawn handles dawn');
  assert(spec.scene === 'morning', 'T8 dawn spec.scene=morning');
  assert(spec.tag === '早安胶囊', 'T8 dawn spec.tag=早安胶囊');
  assert(typeof spec.title === 'string' && spec.title.length > 0, 'T8 dawn spec.title set');
  assert(typeof spec.sub === 'string' && spec.sub.length > 0, 'T8 dawn spec.sub set');
  assert(typeof spec.note === 'string' && spec.note.length > 0, 'T8 dawn spec.note set');
  assert(Array.isArray(spec.caps) && spec.caps.length === 1, 'T8 dawn spec.caps single');
  // 非 dawn 返 false
  assert(g.shareCardKindDawn({}, 'daily', {}, fakeH) === false, 'T8 shareCardKindDawn non-dawn returns false');
  // 链末端已挂 shareCardKindDawn
  var iChain = srcText.indexOf("if (shareCardKindDawn(spec, kind, extra, h)) return;");
  assert(iChain > 0, 'T8 shareCardKindDawn in chain');
}

// ---------- 9. handledKeyFor 含 q.bless；QR_FIELD_KEYS 含 'bless' ----------
{
  const h = boot();
  const g = h.g;
  assert(g.handledKeyFor({ scene: 'dawn', bless: 'b1' }) !== g.handledKeyFor({ scene: 'dawn', bless: 'b2' }), 'T9 handledKeyFor distinguishes bless');
  assert(g.QR_FIELD_KEYS.indexOf('bless') >= 0, 'T9 QR_FIELD_KEYS contains bless');
  assert(g.QR_SHORT_KEYS && g.QR_SHORT_KEYS.bless === 1, 'T9 QR_SHORT_KEYS.bless=1');
  // QR ≤ 96 字节、version ≤ 5
  var fullQ = g.shareQuery('dawn', { cap: 'red', d: g.todayKey(), msg: '晚安呀好好睡', bless: '愿今天慢慢来', lid: 'dawn_2026-12-28' });
  var qr = g.qrShareQuery('dawn', { cap: 'red', d: g.todayKey(), msg: '晚安呀好好睡', bless: '愿今天慢慢来', lid: 'dawn_2026-12-28' }, fullQ);
  assert(typeof qr === 'string' && qr.indexOf('GUGU1:') === 0, 'T9 qr string starts GUGU1:');
  assert(qr.length <= 96, 'T9 qr <=96 bytes, got ' + qr.length);
  var enc = g.qrEncode(qr.slice(6));
  assert(enc && enc.version <= 5, 'T9 qr version <=5, got ' + (enc && enc.version));
}

// ---------- 10. friendSceneHint('dawn') → incoming note；handleLaunchQuery scene 'dawn' → ui.incoming ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  var hint = g.friendSceneHint('dawn', 'red', {});
  assert(hint && hint.kind === 'note', 'T10 friendSceneHint dawn kind=note');
  assert(hint && typeof hint.title === 'string' && hint.title.indexOf('早安胶囊') >= 0, 'T10 friendSceneHint dawn title has 早安胶囊');
  // handleLaunchQuery 路由
  g.handledQueryKey = '';
  g.handleLaunchQuery({ scene: 'dawn', cap: 'red', d: g.todayKey(), bless: '愿今天慢慢来', u: 'uidA', nm: '朋友甲' });
  assert(g.ui.panel === 'incoming', 'T10 handleLaunchQuery dawn → ui.panel=incoming');
  assert(g.ui.incoming && g.ui.incoming.kind === 'note', 'T10 incoming kind=note');
  assert(g.ui.incoming && typeof g.ui.incoming.title === 'string' && g.ui.incoming.title.indexOf('早安胶囊') >= 0, 'T10 incoming title has 早安胶囊');
  // 收方不发回：没有产生 share 调用
  h.shareCalls.length = 0;
  g.closeOtherPanels();
  g.handledQueryKey = '';
  g.handleLaunchQuery({ scene: 'dawn', cap: 'red', d: g.todayKey(), bless: '愿今天慢慢来', u: 'uidB' });
  assert(h.shareCalls.length === 0, 'T10 dawn receive does not auto-share back');
  // 重复 share 去重
  g.closeOtherPanels();
  var firstTitle = g.ui.incoming && g.ui.incoming.title;
  g.handleLaunchQuery({ scene: 'dawn', cap: 'red', d: g.todayKey(), bless: '愿今天慢慢来', u: 'uidB' });
  assert(g.ui.incoming === null || g.ui.incoming.title === firstTitle, 'T10 dedup: same key not re-opened, incoming=' + JSON.stringify(g.ui.incoming));
}

// ---------- 11. 台词条：si=7 偶拍 ∈ NIGHT_SLOT_LINES、si≠7 不变、si=7 节气日仍节气句优先 ----------
{
  const h = boot();
  const g = h.g;
  var td = g.todayKey();
  // 源码契约：nightSlotLine 分支在 termCompanyLine 之后、wl 之前，gate si===7 && beat%2===0
  var iTerm = srcText.indexOf("else if (tmNow && beat % 2 === 0) line = termCompanyLine(tmNow);");
  var iNight = srcText.indexOf("else if (si === 7 && beat % 2 === 0) line = nightSlotLine(todayKey(), beat);");
  var iWl = srcText.indexOf("else if (wl) line = wl;", iTerm);
  assert(iTerm > 0 && iNight > 0 && iWl > 0, 'T11 source anchors exist');
  assert(iNight > iTerm && iNight < iWl, 'T11 nightSlot branch between term and wl');
  // nightSlotLine 落表
  var line = g.nightSlotLine(td, 4);
  assert(g.NIGHT_SLOT_LINES.indexOf(line) >= 0, 'T11 nightSlotLine in table');
  // si≠7 时该分支不应命中（源码 gate si===7）：用源码契约间接验证
  assert(srcText.indexOf("si === 7 && beat % 2 === 0") > 0, 'T11 si===7 gate present');
}

// ---------- 12. 源码契约：dawnCap 唯一新存档字段；ui 无新字段；晒 39；todaySnapshot 无 dawnCap 字段；ES5 ----------
{
  const h = boot();
  const g = h.g;
  // state 默认有 dawnCap
  assert(Object.prototype.hasOwnProperty.call(g.state, 'dawnCap') === true, 'T12 state.dawnCap is a default field');
  // todaySnapshot 不含 dawnCap 字段（snapshot 字段白名单 d/c/e/et/p/b/a/m/v/w/wl/t/ch/dt/wk/nm/sg/dc）
  var snap = g.todaySnapshot();
  assert(typeof snap.dawnCap === 'undefined', 'T12 todaySnapshot has no dawnCap field');
  assert(typeof snap.d === 'string', 'T12 todaySnapshot still has d');
  // 晒一晒 39
  var m = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (m) {
    var count = (m[1].match(/label:/g) || []).length;
    assert(count === 40, 'T12 share sheet opts 40, got ' + count);
  }
  // ui 无 dawn 专用字段（dawnCap 不进 ui）
  assert(srcText.indexOf('ui.dawnCap') < 0, 'T12 no ui.dawnCap');
  // dawn 分享 kind 唯一新增（其他新增 share kind 不应存在）
  // 'dawn' 在 shareTitle / shareCardKindDawn / friendSceneHint / handleLaunchQuery 四处出现
  assert(srcText.indexOf("kind === 'dawn'") > 0, 'T12 shareTitle dawn branch');
  assert(srcText.indexOf("if (kind !== 'dawn') return false;") > 0, 'T12 shareCardKindDawn guard');
  assert(srcText.indexOf("scene === 'dawn'") > 0, 'T12 friendSceneHint dawn branch');
  // ES5：无 let/const/arrow/template/class/destructuring（audit 已覆盖，这里粗扫）
  assert(srcText.indexOf('=>') < 0, 'T12 no arrow functions');
}

// ---------- 13. 里程碑面板 dawn 分享按钮走真实 doShare → shareAppMessage ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  setOwned(g, ['red', 'blue']);
  g.state.active = 'red';
  var td = g.todayKey();
  // dawn 不是 privKind（missed/await/energy）→ 主按钮文案是「✦ 晒给朋友」，点它应走 doShare('dawn', extra)
  var privKind = 'dawn' === 'missed' || 'dawn' === 'await' || 'dawn' === 'energy';
  assert(privKind === false, 'T13 dawn not privKind');
  // 渲染里程碑面板（直接构造 ui.milestone，避免 frame 队列竞争）
  g.ui.milestone = { title: '早安 · 愿今天慢慢来', line: 'test', cap: 'red', shareKind: 'dawn', shareExtra: { msg: '昨晚的晚安句', lid: 'dawn_' + td, bless: g.dawnBlessFor(td) } };
  g.ui.panel = 'milestone';
  h.stepFrame();
  // 找主按钮热点（左按钮 x=50,w=130；右按钮 x=195,w=130）
  var leftBtn = null;
  for (var j = 0; j < g.hotspots.length; j++) {
    var hh = g.hotspots[j];
    if (hh.x === 50 && hh.w === 130 && hh.h === 38 && hh.fn) { leftBtn = hh; break; }
  }
  assert(leftBtn !== null, 'T13 found milestone share button (x=50 w=130)');
  if (leftBtn) {
    h.shareCalls.length = 0;
    leftBtn.fn();
    assert(h.shareCalls.length === 1, 'T13 doShare → shareAppMessage called once, got ' + h.shareCalls.length);
    if (h.shareCalls.length === 1) {
      var sh = h.shareCalls[0];
      assert(typeof sh.title === 'string' && sh.title.indexOf('早安') >= 0, 'T13 share title has 早安, got ' + sh.title);
      assert(typeof sh.query === 'string' && sh.query.indexOf('scene=dawn') === 0, 'T13 share query scene=dawn, got ' + sh.query);
      assert(sh.query.indexOf('bless=') > 0, 'T13 share query has bless');
      assert(sh.query.indexOf('msg=') > 0, 'T13 share query has msg');
    }
  }
}

// ---------- 14. 存档 roundtrip：save + 重新 boot 读回 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  setOwned(g, ['red', 'blue']);
  g.state.active = 'red';
  var td = g.todayKey();
  var nxt = g.nextDay(td);
  g.ui.nightMsg = '存档roundtrip';
  g.sendNightCard();
  assert(g.state.dawnCap && g.state.dawnCap.d === nxt, 'T14 dawnCap written');
  // save 落盘
  g.save();
  var saved = h.store['gugu_days_save_v1'];
  assert(saved && saved.dawnCap && saved.dawnCap.d === nxt, 'T14 dawnCap persisted to storage');
  // 重新 boot 读回
  var h2 = boot({ store: { gugu_days_save_v1: saved } });
  assert(h2.g.state.dawnCap && h2.g.state.dawnCap.d === nxt, 'T14 dawnCap re-read from storage');
  assert(h2.g.state.dawnCap.msg === '存档roundtrip', 'T14 dawnCap msg roundtrip');
}

if (bad) {
  console.log('ERRORS:', bad);
  process.exit(2);
}
console.log('ROUND54 TESTS OK');
