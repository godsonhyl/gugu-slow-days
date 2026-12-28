// Round-20 test suite: AI 慢回信（占位符/降级/接线） + 实体菇菇卡（GUGUC 卡密）
// 每个 check 用独立的 vm context 跑 game.js（与 gugu_test.js 的 runInThisContext 单例不同，
// 因为本套要测试不同的 wx.request mock 行为与脏存档）。
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const srcText = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const results = [];
function check(name, fn) {
  try { fn(); results.push({ name, ok: true, log: [] }); }
  catch (e) { results.push({ name, ok: false, log: [String(e && e.stack || e)] }); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assert'); }

function makeCtx(texts) {
  const noop = function () {};
  const ctx = {
    font: '',
    measureText: function (s) { return { width: String(s).length * 10 }; },
    createLinearGradient: function () { return { addColorStop: noop }; },
    createRadialGradient: function () { return { addColorStop: noop }; },
    createPattern: function () { return {}; },
    fillText: function (s) { texts.push(String(s)); }
  };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => { ctx[n] = noop; });
  return new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { if (k in t) return t[k]; return noop; } });
}

// runGame(opts):
//  - opts.save          模拟已存在的存档 JSON（getStorageSync 返回它，深拷贝防串改）
//  - opts.request       为 wx.request 挂捕获器
//  - opts.requestReply  success 回调返回 {data:{reply:...}}
//  - opts.requestUnresponsive  request 挂住不回调（模拟挂起）
//  - opts.requestFail   回调走 fail()
//  - opts.wxExtra       覆盖/追加 wx 方法（如 scanCode）
//  - opts.modalContent  askText/showModal 成功时回传 content（手输卡密用）
//  - opts.launchQuery   getLaunchOptionsSync 的 query
// game.js 顶层 `var` 声明（state/ui/函数）即为 vm 全局属性，r.g.xxx 可直接访问。
function runGame(opts) {
  opts = opts || {};
  const store = {};
  let frameCb = null;
  const shareCalls = [];
  const requestCalls = [];
  const texts = [];
  const errs = [];
  const wxBase = {
    getSystemInfoSync: function () { return { pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }; },
    getStorageSync: function (k) {
      if (k === 'gugu_days_save_v1') return opts.save ? JSON.parse(JSON.stringify(opts.save)) : store[k];
      return store[k];
    },
    setStorageSync: function (k, v) { store[k] = JSON.parse(JSON.stringify(v)); },
    createCanvas: function () {
      return { width: 0, height: 0, getContext: function () { return makeCtx(texts); }, toTempFilePathSync: function () { return 'tmp://card.png'; } };
    },
    showModal: function (o) { if (o && o.success) o.success({ confirm: true, content: opts.modalContent !== undefined ? opts.modalContent : '' }); },
    showToast: function () {},
    showShareMenu: function () {},
    createRewardedVideoAd: function () { return null; },
    getLaunchOptionsSync: function () { return { query: opts.launchQuery || {} }; },
    onShow: function () {},
    getOpenDataContext: function () { return null; },
    onTouchStart: function () {}, onTouchMove: function () {}, onTouchEnd: function () {},
    setUserCloudStorage: function (o) { if (o.success) o.success(); },
    saveImageToPhotosAlbum: function (o) { if (o.success) o.success(); },
    showShareImageMenu: function (o) { if (o.success) o.success(); },
    shareAppMessage: function (o) { shareCalls.push(o); },
    vibrateShort: function () {}
  };
  // 注意：合并顺序——wxExtra 先并再并 request，mock request 优先于 wxExtra.request
  const wxObj = Object.assign(wxBase, opts.wxExtra || {});
  if (opts.request) {
    wxObj.request = function (o) {
      requestCalls.push(o);
      if (opts.requestUnresponsive) return;           // 模拟挂起
      if (opts.requestFail) { if (o.fail) o.fail(); return; }
      if (o.success) o.success({ data: { reply: opts.requestReply } });
    };
  }
  const sandbox = {
    console: { error: function () { for (var i = 0; i < arguments.length; i++) errs.push(String(arguments[i])); }, log: function () {}, warn: function () {} },
    setTimeout: function () { return 1; }, setInterval: function () { return 1; },
    clearTimeout: function () {}, clearInterval: function () {},
    requestAnimationFrame: function (cb) { frameCb = cb; return 1; },
    wx: wxObj
  };
  sandbox.global = sandbox;
  sandbox.globalThis = sandbox;
  // game.js 顶部：var WX = globalThis.__guguWX || (typeof getApp === 'function' && ...) || (typeof wx !== 'undefined' && (wx.__guguWX || wx)) || {}
  // 沙箱里 __guguWX 未定义、getApp 未定义 → fallback 到我们的 wx mock
  vm.createContext(sandbox);
  injectRequire(sandbox, ROOT); vm.runInContext(srcText, sandbox, { filename: 'game.js' });
  const r = {
    g: sandbox, errs: errs, shareCalls: shareCalls, requestCalls: requestCalls,
    store: store, texts: texts,
    frame: function () {
      if (!frameCb) return;
      sandbox.last = (sandbox.last || Date.now()) - 50;
      const cb = frameCb; frameCb = null;
      cb(Date.now());
    }
  };
  return r;
}

// ---------- 1. AI: askAI 基础行为 ----------
check('askAI offline sync null', function () {
  const r = runGame();
  let cbVal = 'unset';
  r.g.askAI('note', '你好', function (v) { cbVal = v; });
  assert(cbVal === null, 'askAI should cb(null) synchronously when AI_API_BASE empty, got ' + JSON.stringify(cbVal));
  assert(!r.errs.length, 'errs: ' + r.errs.join(';'));
});
check('askAI empty-string reply normalizes to null', function () {
  const r = runGame({ request: true, requestReply: '' });
  r.g.AI_API_BASE = 'https://example.test/ask';
  let cbVal = 'unset';
  r.g.askAI('note', 'hi', function (v) { cbVal = v; });
  assert(cbVal === null, 'empty reply should cb(null), got ' + JSON.stringify(cbVal));
});
check('askAI request success path + double-cb guard', function () {
  const r = runGame({ request: true, requestReply: '回信来啦' });
  r.g.AI_API_BASE = 'https://example.test/ask';
  let cbVal = 'unset';
  r.g.askAI('note', 'hi', function (v) { cbVal = v; });
  assert(r.requestCalls.length === 1, 'expected 1 request, got ' + r.requestCalls.length);
  const o = r.requestCalls[0];
  assert(o.url === 'https://example.test/ask', 'url mismatch: ' + o.url);
  assert(o.method === 'POST', 'method mismatch');
  assert(o.data && o.data.v === 1 && o.data.kind === 'note' && o.data.text === 'hi', 'payload mismatch ' + JSON.stringify(o.data));
  assert(typeof o.data.uid === 'string' && o.data.uid.length > 0, 'uid missing');
  assert(o.timeout === 6000, 'timeout field wrong: ' + o.timeout);
  assert(cbVal === '回信来啦', 'success path cb got ' + JSON.stringify(cbVal));
  o.fail && o.fail(); // 模拟底层的迟到 fail——done 防抖应保证不重复回调
  assert(cbVal === '回信来啦', 'double callback changed value after late fail()');
  assert(!r.errs.length, 'errs: ' + r.errs.join(';'));
});
check('askAI fail path', function () {
  const r = runGame({ request: true, requestFail: true });
  r.g.AI_API_BASE = 'https://example.test/ask';
  let cbVal = 'unset';
  r.g.askAI('note', 'hi', function (v) { cbVal = v; });
  assert(cbVal === null, 'fail path cb got ' + JSON.stringify(cbVal));
});
check('askAI throws → cb(null)', function () {
  const r = runGame({ request: true });
  r.g.AI_API_BASE = 'https://example.test/ask';
  r.g.wx.request = function () { throw new Error('boom'); };
  let cbVal = 'unset';
  r.g.askAI('note', 'hi', function (v) { cbVal = v; });
  assert(cbVal === null, 'throw path cb got ' + JSON.stringify(cbVal));
});

// ---------- 2. AI: pendingReply（AI 关）逐字节一致 ----------
check('pendingReply local fallback identical', function () {
  const r = runGame();
  const G = r.g;
  const expected = G.replyFor('今天工作好累呀');
  G.state.notes = [{ id: 'n1', day: G.todayKey(), time: '10:00', from: '我', to: 'X', text: '今天工作好累呀', reply: '' }];
  G.ui.pendingReply = 0.01; G.ui.pendingReplyId = 'n1'; G.ui.tab = 'notes';
  G.ui.panel = ''; G.ui.milestone = null;
  let steps = 6;
  while (steps-- > 0) r.frame();
  assert(G.state.notes[0].reply === expected, 'reply mismatch: ' + JSON.stringify(G.state.notes[0].reply) + ' vs ' + JSON.stringify(expected));
  assert(!G.state.notes[0].aiPend, 'aiPend should not be set when AI off');
  assert(!r.errs.length, 'errs: ' + r.errs.join(';'));
});
check('AI_API_BASE default empty in source', function () {
  assert(/var AI_API_BASE = '';/.test(srcText), 'AI_API_BASE placeholder missing');
});

// ---------- 3. AI: pendingReply（AI 开） ----------
check('pendingReply AI success uses server text', function () {
  const r = runGame({ request: true, requestReply: '云端蘑菇回信' });
  const G = r.g;
  G.AI_API_BASE = 'https://example.test/ask';
  G.state.notes = [{ id: 'n1', day: G.todayKey(), time: '10:00', from: '我', to: 'X', text: '晚上吃什么', reply: '' }];
  G.ui.pendingReply = 0.01; G.ui.pendingReplyId = 'n1'; G.ui.panel = ''; G.ui.milestone = null; G.ui.tab = 'notes';
  let steps = 6;
  while (steps-- > 0) r.frame();
  assert(G.state.notes[0].reply === '云端蘑菇回信', 'AI reply not applied: ' + JSON.stringify(G.state.notes[0].reply));
  assert(G.state.notes[0].aiPend === false, 'aiPend not cleared: ' + G.state.notes[0].aiPend);
  assert(!r.errs.length, 'errs: ' + r.errs.join(';'));
});
check('pendingReply AI fail falls back local', function () {
  const r = runGame({ request: true, requestFail: true });
  const G = r.g;
  G.AI_API_BASE = 'https://example.test/ask';
  const expected = G.replyFor('下雨天记得带伞');
  G.state.notes = [{ id: 'n1', day: G.todayKey(), time: '10:00', from: '我', to: 'X', text: '下雨天记得带伞', reply: '' }];
  G.ui.pendingReply = 0.01; G.ui.pendingReplyId = 'n1'; G.ui.panel = ''; G.ui.milestone = null; G.ui.tab = 'notes';
  let steps = 6;
  while (steps-- > 0) r.frame();
  assert(G.state.notes[0].reply === expected, 'fallback mismatch: ' + G.state.notes[0].reply + ' vs ' + expected);
  assert(!r.errs.length, 'errs: ' + r.errs.join(';'));
});

// ---------- 4. AI 挂起 → dailyRefresh 兜底 ----------
check('dailyRefresh bails out aiPend notes', function () {
  const r = runGame({ request: true, requestUnresponsive: true });
  const G = r.g;
  G.AI_API_BASE = 'https://example.test/ask';
  // 场景：昨天寄出便签、AI 请求一直挂着没回来（reply 空、aiPend=true），今天重新打开
  const y = new Date(); y.setDate(y.getDate() - 2);
  const yKey = G.todayKey(y);
  G.state.notes = [{ id: 'n1', day: yKey, time: '10:00', from: '我', to: 'X', text: '寄出后没等到回音', reply: '', aiPend: true }];
  G.ui.pendingReply = 0.01; G.ui.pendingReplyId = 'n1'; G.ui.panel = ''; G.ui.milestone = null; G.ui.tab = 'notes';
  let steps = 2;
  while (steps-- > 0) r.frame();
  assert(G.state.notes[0].aiPend === true, 'note should still be aiPend (request not returned)');
  assert(G.state.notes[0].reply === '', 'reply should stay empty while AI pending');
  // 跨天：lastOpen 还是前天 → dailyRefresh 补本地回信并清 aiPend
  G.state.lastOpen = yKey;
  G.dailyRefresh();
  assert(G.state.notes[0].reply === G.replyFor('寄出后没等到回音'), 'dailyRefresh fallback reply mismatch: ' + JSON.stringify(G.state.notes[0].reply));
  assert(G.state.notes[0].aiPend === false, 'dailyRefresh did not clear aiPend');
  assert(!r.errs.length, 'errs: ' + r.errs.join(';'));
});

// ---------- 5. 云函数模板语法 ----------
check('cloudfunctions/ask passes node --check', function () {
  const { execFileSync } = require('child_process');
  try { execFileSync(process.execPath, ['--check', path.join(ROOT, 'cloudfunctions/ask/index.js')]); }
  catch (e) { throw new Error('cloud function --check failed: ' + (e.stderr || e.message)); }
});

// ---------- 6. 卡密：公式 / 校验 / 兑换 ----------
// hashStrLocal 必须与 game.js 的 FNV-1a 完全一致（h=2166136261, ^charCode, imul 16777619）
function hashStrLocal(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function cardCode(core, type) { return 'GUGUC-' + core + '-' + type + '-' + ('0' + (hashStrLocal(core + type) % 97)).slice(-2); }
const CK = 'AB3K9X7Z';
check('cardCheck validates real codes', function () {
  const r = runGame();
  const G = r.g;
  // 本地实现的 hashStr 与测试侧 FNV-1a 一致性
  assert(G.hashStr('hello') === hashStrLocal('hello'), 'hashStr mismatch between game and test');
  for (const t of ['A', 'B', 'C', 'D']) {
    const c = G.cardCheck(cardCode(CK, t));
    assert(c && c.ok && c.type === t, 'type ' + t + ' not ok: ' + JSON.stringify(c));
  }
  // 归一化：小写、无连字符、混多余空白都能过（cardNormalize 大写化 + 去空白）
  const noDash = G.cardCheck(cardCode(CK, 'B').replace(/-/g, ''));
  assert(noDash && noDash.ok, 'dashless input should normalize ok: ' + JSON.stringify(noDash));
  const lowercase = G.cardCheck(cardCode(CK, 'B').toLowerCase());
  assert(lowercase && lowercase.ok, 'lowercase input should normalize ok: ' + JSON.stringify(lowercase));
  // 坏卡
  assert(!(G.cardCheck('GUGUC-' + CK + '-A-99') || { ok: 1 }).ok, 'bad checksum accepted');
  assert(!(G.cardCheck('GUGUC-ABC-A-00') || { ok: 1 }).ok, 'short core accepted');
  assert(!(G.cardCheck('随便什么') || { ok: 1 }).ok, 'garbage accepted');
  assert(!(G.cardCheck('GUGUC-' + CK + '-E-' + ('0' + (hashStrLocal(CK + 'E') % 97)).slice(-2)) || { ok: 1 }).ok, 'type E accepted');
  assert(!r.errs.length, 'errs: ' + r.errs.join(';'));
});
check('redeemCard grants per type + dedupe + bad code', function () {
  const r = runGame();
  const G = r.g;
  const before = G.state.coins;
  assert(G.redeemCard(cardCode(CK, 'A')) === true, 'A redeem failed');
  assert(G.state.cardOwned.indexOf('extra-goldGlasses') >= 0, 'A did not grant goldGlasses');
  assert(G.state.coins === before, 'A should not grant coins');
  const mid = G.state.coins;
  assert(G.redeemCard(cardCode('ZZ99QQ11', 'C')) === true, 'C redeem failed');
  assert(G.state.coins === mid + 66, 'C coins wrong: got +' + (G.state.coins - mid));
  G.state.luck = 0;
  assert(G.redeemCard(cardCode('QQ77WW22', 'D')) === true, 'D redeem failed');
  assert(G.state.luck === 1, 'D luck wrong: ' + G.state.luck);
  const coins2 = G.state.coins;
  assert(G.redeemCard(cardCode('QQ77WW22', 'D')) === false, 'duplicate accepted');
  assert(G.state.coins === coins2, 'duplicate granted coins anyway');
  assert(G.redeemCard(cardCode('MN55BV33', 'B')) === true, 'B redeem failed');
  assert(G.state.cardOwned.indexOf('scarf-velvet') >= 0, 'B did not grant scarf-velvet');
  assert(G.redeemCard(cardCode(CK, 'A')) === false, 'duplicate A accepted');
  assert(G.redeemCard('GUGUC-' + CK + '-A-99') === false, 'bad checksum accepted in redeemCard');
  assert(G.state.cards.length === 4, 'cards len ' + G.state.cards.length);
  assert(!r.errs.length, 'errs: ' + r.errs.join(';'));
});
check('card grants are WARDROBE-limited items only', function () {
  const r = runGame();
  const G = r.g;
  const a = G.wardrobeById('extra-goldGlasses');
  const b = G.wardrobeById('scarf-velvet');
  assert(a && a.slot === 'extra', 'goldGlasses not in WARDROBE extra: ' + JSON.stringify(a));
  assert(b && b.slot === 'scarf', 'scarf-velvet not in WARDROBE scarf: ' + JSON.stringify(b));
  assert(!G.cardOwned('extra-goldGlasses'), 'owned before redeem');
  G.redeemCard(cardCode(CK, 'A'));
  assert(G.cardOwned('extra-goldGlasses'), 'not owned after redeem');
  assert(G.wardrobeById('extra-goldGlasses').avail(), 'avail() false after redeem');
  assert(!G.wardrobeById('scarf-velvet').avail(), 'velvet avail before its redeem');
  // 卡配饰不进收集进度 / 不点亮称号
  assert(G.state.owned.indexOf('extra-goldGlasses') < 0, 'card item leaked into owned caps');
  assert(!r.errs.length, 'errs: ' + r.errs.join(';'));
});
check('parseShareCode routes GUGUC to card scene', function () {
  const r = runGame();
  const G = r.g;
  const q = G.parseShareCode('前缀 ' + cardCode(CK, 'A') + ' 后缀');
  assert(q && q.scene === '__card', 'parseShareCode did not route card: ' + JSON.stringify(q));
  const q2 = G.parseShareCode('GUGU1:scene=visit&cap=red');
  assert(q2 && q2.scene === 'visit', 'normal share code broken: ' + JSON.stringify(q2));
  const q3 = G.parseShareCode('scene=photo&cap=blue&d=2026-01-01');
  assert(q3 && q3.scene === 'photo', 'raw scene= query broken: ' + JSON.stringify(q3));
  assert(!G.parseShareCode('普普通通一句话'), 'plain text should not parse');
  assert(!r.errs.length, 'errs: ' + r.errs.join(';'));
});
check('scanShareCode routes card to redeemCard', function () {
  const r = runGame({ wxExtra: { scanCode: function (o) { o.success({ result: cardCode('XX44YY66', 'C') }); } } });
  const G = r.g;
  const coins = G.state.coins;
  G.scanShareCode();
  assert(G.state.coins === coins + 66, 'scan did not redeem C: ' + (G.state.coins - coins));
  assert(G.state.cards.length === 1, 'cards should have 1 entry');
  // 非卡密 GUGU1 分享码仍走 handleLaunchQuery
  const r2 = runGame({ wxExtra: { scanCode: function (o) { o.success({ result: 'GUGU1:scene=visit&cap=red&d=2026-01-01&u=abc&nm=友' }); } } });
  const G2 = r2.g;
  G2.scanShareCode();
  assert(!!G2.state.guest, 'visit not routed via scan (state.guest unset)');
  assert(!r.errs.length, 'errs: ' + r.errs.join(';'));
  assert(!r2.errs.length, 'errs2: ' + r2.errs.join(';'));
});
check('state.cards / cardOwned normalization', function () {
  const save = { cards: ['x', 5, null], cardOwned: [null, 'extra-goldGlasses'] };
  const r = runGame({ save: save });
  const G = r.g;
  assert(G.state.cards.length === 1 && G.state.cards[0] === 'x', 'cards not filtered: ' + JSON.stringify(G.state.cards));
  assert(G.state.cardOwned.length === 1 && G.state.cardOwned[0] === 'extra-goldGlasses', 'cardOwned not filtered: ' + JSON.stringify(G.state.cardOwned));
  assert(!r.errs.length, 'errs: ' + r.errs.join(';'));
});
check('redeem via askText manual input', function () {
  // showModal mock 回 confirm+content（手输卡密）→ askText → redeemCard
  const r = runGame({ modalContent: cardCode(CK, 'C') });
  const G = r.g;
  const coins = G.state.coins;
  const cardsBefore = G.state.cards.length;
  G.openRedeemPanel();
  r.frame(); // 渲染注册热点
  const hs = G.hotspots || [];
  // 找「手输卡密」按钮（面积较大的那个，label 不可读，用位置：by=cardY+168，
  // 但最稳的是直接触发其 fn —— 手输按钮是面板上唯一 askText('输入卡密', ...) 的热点。
  // 遍历热点 fn.toString 匹配「输入卡密」。
  let found = null;
  for (let i = 0; i < hs.length; i++) {
    const s = String(hs[i].fn);
    if (s.indexOf('输入卡密') >= 0) { found = hs[i]; break; }
  }
  assert(found, 'manual-input hotspot not found');
  if (found.fn.length >= 5) throw new Error('unexpected drag handler');
  found.fn();
  assert(G.state.coins === coins + 66, 'manual input did not redeem: +' + (G.state.coins - coins));
  assert(G.state.cards.length === cardsBefore + 1, 'card not recorded');
  assert(!r.errs.length, 'errs: ' + r.errs.join(';'));
});

// ---------- 7. redeem 面板渲染 ----------
check('redeem panel renders', function () {
  const r = runGame();
  const G = r.g;
  G.openRedeemPanel();
  assert(G.ui.panel === 'redeem', 'openRedeemPanel did not set panel');
  r.frame();
  assert(G.ui.panel === 'redeem', 'panel closed during draw');
  assert(!r.errs.length, 'errs: ' + r.errs.join(';'));
});
check('redeem panel with and without scanner', function () {
  const r1 = runGame(); // 无 scanCode
  r1.g.openRedeemPanel(); r1.frame();
  const r2 = runGame({ wxExtra: { scanCode: function () {} } });
  r2.g.openRedeemPanel(); r2.frame();
  assert(!r1.errs.length, 'no-scanner errs: ' + r1.errs.join(';'));
  assert(!r2.errs.length, 'scanner errs: ' + r2.errs.join(';'));
});
// 面板在浅屏（短屏滚动裁剪）也不越界：6 尺寸回归在 gugu_round20_screens.js

// ---------- 8. 晒一晒 groups 仍 40 项（round20 未动分享面板） ----------
check('share sheet still 40', function () {
  const m = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (m) {
    const count = (m[1].match(/label:/g) || []).length;
    assert(count === 40, 'share sheet opts = ' + count + ', expected 39');
  }
});

let bad = 0;
for (const res of results) {
  if (!res.ok) { bad++; console.log('FAIL', res.name); for (const e of res.log) console.log('  -', e); }
  else console.log('ok  ', res.name);
}
console.log(bad ? 'ROUND20 FAILED ' + bad : 'ROUND20 TESTS OK; checks ' + results.length);
process.exit(bad ? 2 : 0);
