// Round-52: 多轮碎聊（便签追问 1~2 轮，本地确定性兜底 + AI 可选）回归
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

function makeDateMock() {
  var RealDate = Date;
  var _fakeNow = new RealDate(2026, 11, 28, 10, 0, 0).getTime();
  function GDate() {
    if (arguments.length === 0) return new RealDate(GDate.now());
    return new (Function.prototype.bind.apply(RealDate, [null].concat(Array.prototype.slice.call(arguments))))();
  }
  GDate.now = function () { return _fakeNow; };
  GDate.parse = RealDate.parse; GDate.UTC = RealDate.UTC; GDate.prototype = RealDate.prototype;
  GDate.setFakeNow = function (t) { _fakeNow = t; };
  return GDate;
}

function boot(opts) {
  const store = (opts && opts.store) || {};
  let frameCb = null;
  const GDate = makeDateMock();
  let errs = 0;
  const aiCb = opts && opts.aiImpl ? opts.aiImpl : null;
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: (fn) => { if (fn) fn(); return 1; },
    clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    Date: GDate, Math, JSON, Object, Array, String, Number, Boolean, RegExp, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent, unescape, escape,
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
      getStorageSync: (k) => store[k],
      setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://r52.png' }),
      showModal: (o) => { if (o && o.success && o.editable && opts && opts.modalText) o.success({ confirm: true, content: opts.modalText }); },
      showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
      setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: () => {},
      vibrateShort: () => {}, createWebAudioContext: () => null,
      request: aiCb ? (o) => aiCb(o) : undefined
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(srcText, g, { filename: 'game.js' });
  function stepFrame(ms) {
    if (typeof ms === 'number') g.Date.setFakeNow(g.Date.now() + ms);
    if (frameCb) { const cb = frameCb; frameCb = null; cb(g.Date.now()); }
  }
  // frame() caps dt at 0.25s, so advance the clock in small steps to simulate real rAF.
  function stepFor(ms) {
    var remain = ms, chunk;
    while (remain > 0) {
      chunk = remain > 100 ? 100 : remain;
      stepFrame(chunk);
      remain -= chunk;
    }
  }
  return { g, stepFrame, stepFor, errs: () => errs, store };
}

// ---------- 1. FOLLOWUP_PREFIX_LINES 表 ----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.FOLLOWUP_PREFIX_LINES) && g.FOLLOWUP_PREFIX_LINES.length >= 4, 'T1 FOLLOWUP_PREFIX_LINES >= 4');
  for (var i = 0; i < g.FOLLOWUP_PREFIX_LINES.length; i++) assert(typeof g.FOLLOWUP_PREFIX_LINES[i] === 'string' && g.FOLLOWUP_PREFIX_LINES[i], 'T1 line ' + i + ' non-empty');
}

// ---------- 2. followUpReplyFor 确定性 + 关键词分支 + 兜底组装 ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  g.closeOtherPanels();
  var note = { text: '今天吃到一颗很甜的糖', reply: '嗯' };
  var a1 = g.followUpReplyFor(note, '还想吃饼干');
  var a2 = g.followUpReplyFor(note, '还想吃饼干');
  assert(a1 === a2, 'T2 followUpReplyFor deterministic same input');
  assert(a1.indexOf('分我一小口') >= 0, 'T2 eat keyword branch reuses replyFor sentence, got ' + a1);
  var a3 = g.followUpReplyFor(note, '外面下雨了');
  assert(a3.indexOf('小伞放在门边') >= 0, 'T2 rain keyword branch, got ' + a3);
  var a4 = g.followUpReplyFor(note, '随便说说');
  var hasPrefix = false;
  for (var i = 0; i < g.FOLLOWUP_PREFIX_LINES.length; i++) if (a4.indexOf(g.FOLLOWUP_PREFIX_LINES[i]) >= 0) hasPrefix = true;
  assert(hasPrefix, 'T2 fallback uses FOLLOWUP_PREFIX_LINES prefix, got ' + a4);
}

// ---------- 3. followUpNote 拒绝路径 + 正常 push thread + 不扣 noteLimit ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  g.closeOtherPanels();
  var before = g.noteLimit();
  g.state.notes = [{ id: 'n1', day: g.todayKey(), time: '12:00', from: '我', to: '小蓝', text: '你好', reply: '在呀' }];
  g.state.notes.push({ id: 'n2', day: g.todayKey(), time: '12:01', from: '我', to: '小蓝', text: '没回', reply: '' });
  g.followUpNote('n2', '问点啥');
  assert(g.state.notes[1].thread === undefined || (Array.isArray(g.state.notes[1].thread) && g.state.notes[1].thread.length === 0), 'T3 no followUp on unanswered note');
  g.followUpNote('n1', '');
  assert(!g.state.notes[0].thread || g.state.notes[0].thread.length === 0, 'T3 empty q rejected');
  g.followUpNote('n1', '再聊一聊');
  assert(Array.isArray(g.state.notes[0].thread) && g.state.notes[0].thread.length === 1, 'T3 thread pushed');
  assert(g.state.notes[0].thread[0].q === '再聊一聊' && g.state.notes[0].thread[0].a === '', 'T3 entry q/a fields');
  assert(g.ui.pendingFollowUp && g.ui.pendingFollowUp.noteId === 'n1' && g.ui.pendingFollowUp.idx === 0 && g.ui.pendingFollowUp.t > 0, 'T3 pendingFollowUp set');
  assert(g.noteLimit() === before, 'T3 noteLimit unchanged by followUp');
  g.state.notes[0].thread.push({ q: '第二条', a: '回了' });
  g.followUpNote('n1', '第三条');
  assert(g.state.notes[0].thread.length === 2, 'T3 max 2 thread entries, got ' + g.state.notes[0].thread.length);
}

// ---------- 4. frame pendingFollowUp: AI 关闭 2 秒后写回 + pushMoment 去重 ----------
{
  const h = boot();
  const g = h.g;
  h.stepFor(1000);
  g.closeOtherPanels();
  g.state.notes = [{ id: 'n1', day: g.todayKey(), time: '12:00', from: '我', to: '小蓝', text: '你好', reply: '在呀' }];
  g.followUpNote('n1', '还想聊聊');
  h.stepFor(1900);
  assert(g.state.notes[0].thread[0].a === '', 'T4 not replied before 2s');
  h.stepFor(200);
  assert(g.state.notes[0].thread[0].a && g.state.notes[0].thread[0].a.length > 0, 'T4 replied after 2s, got ' + g.state.notes[0].thread[0].a);
  assert(g.ui.pendingFollowUp === null, 'T4 pendingFollowUp cleared');
  // frame shifts milestoneQueue → ui.milestone the instant after pushing, so
  // count via the tipOnce side-effect on state.tips rather than queue length.
  var m1 = Object.keys(g.state.tips || {}).filter(function (k) { return k.indexOf('followupShare:n1|') === 0; }).length;
  g.followUpNote('n1', '再问一句');
  h.stepFor(2100);
  var m2 = Object.keys(g.state.tips || {}).filter(function (k) { return k.indexOf('followupShare:n1|') === 0; }).length;
  assert(m2 === m1 + 1, 'T4 second followUp pushes a new moment, got ' + (m2 - m1));
  g.ui.pendingFollowUp = { noteId: 'n1', idx: 1, t: 0.01 };
  h.stepFor(20);
  var m3 = Object.keys(g.state.tips || {}).filter(function (k) { return k.indexOf('followupShare:n1|') === 0; }).length;
  assert(m3 === m2, 'T4 same idx tipOnce dedup, got ' + m3);
}

// ---------- 5. frame pendingFollowUp: AI 开启 mock 回句写回 + 失败回落 ----------
{
  const h = boot({ aiImpl: function (o) { if (o && o.success) o.success({ data: { reply: 'AI 说：慢慢来呀' } }); } });
  const g = h.g;
  h.stepFor(1000);
  g.closeOtherPanels();
  g.AI_API_BASE = 'https://example.invalid/ask';
  g.state.notes = [{ id: 'n1', day: g.todayKey(), time: '12:00', from: '我', to: '小蓝', text: '你好', reply: '在呀' }];
  g.followUpNote('n1', 'AI 回我');
  h.stepFor(2100);
  assert(g.state.notes[0].thread[0].a === 'AI 说：慢慢来呀', 'T5 AI reply written back, got ' + g.state.notes[0].thread[0].a);
  const h2 = boot({ aiImpl: function (o) { if (o && o.fail) o.fail(); } });
  const g2 = h2.g;
  h2.stepFor(1000); g2.closeOtherPanels();
  g2.AI_API_BASE = 'https://example.invalid/ask';
  g2.state.notes = [{ id: 'n1', day: g2.todayKey(), time: '12:00', from: '我', to: '小蓝', text: '你好', reply: '在呀' }];
  g2.followUpNote('n1', 'AI 失败');
  h2.stepFor(2100);
  assert(g2.state.notes[0].thread[0].a && g2.state.notes[0].thread[0].a.length > 0, 'T5 AI fail falls back to followUpReplyFor, got ' + g2.state.notes[0].thread[0].a);
  assert(g2.state.notes[0].thread[0].a.indexOf('AI') !== 0, 'T5 fallback not AI prefix');
}

// ---------- 6. drawNotes thread 展示 + noteH 动态 + tap 开面板 ----------
{
  const h = boot();
  const g = h.g;
  h.stepFrame(1000);
  g.closeOtherPanels();
  g.ui.tab = 'notes';
  g.state.notes = [
    { id: 'n1', day: g.todayKey(), time: '12:00', from: '我', to: '小蓝', text: '你好', reply: '在呀', thread: [{ q: 'q1', a: 'a1' }, { q: 'q2', a: '' }] }
  ];
  h.stepFrame(16);
  var noteHot = (g.hotspots || []).find(function (x) { return x.w === 320 && x.h === 150; });
  assert(noteHot, 'T6 follow-up hotspot registered (w=320 h=noteH-12=150)');
  if (noteHot) noteHot.fn();
  assert(g.ui.panel === 'followUp' && g.ui.followUpNoteId === 'n1', 'T6 tap opens followUp panel');
}

// ---------- 7. 归一化：旧 note 无 thread 兼容 + 脏 thread 清理 ----------
{
  const store = {};
  const h = boot({ store: store });
  const g = h.g;
  h.stepFrame(1000);
  g.state.notes = [
    { id: 'old', day: '2026-12-01', time: '10:00', from: '我', to: '小蓝', text: '旧的', reply: '嗯' },
    { id: 'bad', day: '2026-12-02', time: '11:00', from: '我', to: '小蓝', text: '脏', reply: '嗯', thread: 'notarray' },
    { id: 'mix', day: '2026-12-03', time: '12:00', from: '我', to: '小蓝', text: '混合', reply: '嗯', thread: [{ q: '好', a: '回' }, { bad: 1 }, { q: '第二', a: '' }, { q: '第三', a: 'x' }] }
  ];
  g.save();
  const h2 = boot({ store: store });
  const g2 = h2.g;
  h2.stepFrame(1000);
  var oldN = g2.noteById('old');
  var badN = g2.noteById('bad');
  var mixN = g2.noteById('mix');
  assert(!oldN.thread || (Array.isArray(oldN.thread) && oldN.thread.length === 0), 'T7 old note no thread compatible');
  assert(Array.isArray(badN.thread) && badN.thread.length === 0, 'T7 non-array thread cleaned');
  assert(Array.isArray(mixN.thread) && mixN.thread.length === 2, 'T7 thread filtered to last 2, got ' + mixN.thread.length);
  assert(mixN.thread[0].q === '第二' && mixN.thread[1].q === '第三', 'T7 thread kept valid entries');
}

// ---------- 8. 源码契约 ----------
{
  assert(srcText.indexOf('state.thread') < 0 && srcText.indexOf('state.followUp') < 0, 'T8 no flat state.thread/followUp field');
  assert(srcText.indexOf("followUpNoteId: ''") > 0 && srcText.indexOf("followUpMsg: ''") > 0 && srcText.indexOf('pendingFollowUp: null') > 0, 'T8 ui three followUp fields');
  assert(srcText.indexOf("else if (ui.panel === 'followUp') drawFollowUpPanel(t);") > 0, 'T8 drawPanels followUp dispatch');
  var iSheet = srcText.indexOf('function drawShareSheet');
  var iRec = srcText.indexOf('var recPicks = shareTodayPicks();', iSheet);
  var seg = srcText.slice(iSheet, iRec);
  assert((seg.match(/\{ label:/g) || []).length === 40, 'T8 share sheet still 40 opts');
  var iSnap = srcText.indexOf('function todaySnapshot');
  var snapSeg = srcText.slice(iSnap, iSnap + 2000);
  assert(snapSeg.indexOf('followUp') < 0 && snapSeg.indexOf('thread') < 0, 'T8 snapshot no followUp/thread');
  var iFn = srcText.indexOf('function followUpReplyFor');
  var segFn = srcText.slice(iFn, iFn + 1200);
  assert(!/\b(let|const)\s/.test(segFn) && segFn.indexOf('=>') < 0 && segFn.indexOf('`') < 0, 'T8 new functions ES5');
  assert(srcText.indexOf("return capReplyPrefix() + '分我一小口好不好？我会慢慢嚼，不急。';") > 0, 'T8 replyFor branches unchanged');
}

if (bad === 0) console.log('ROUND52 TESTS OK');
else console.log('ROUND52 TESTS FAILED ' + bad);
process.exit(bad ? 1 : 0);
