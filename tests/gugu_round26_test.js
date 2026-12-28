// Round-26: 回信接上下文（replyFor 增强：保留关键词分支 + 口吻前缀 + 天气/昨天 diary 上下文）
// 断言：新表/关键词分支不变/确定性/上下文出现率/上下文内容/口吻前缀/昨天边界/渲染无 error/AI 兼容/源码
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const _dataJs = fs.readFileSync(path.join(ROOT, 'src', 'data.js'), 'utf8');
const srcText = src + "\n" + _dataJs; // 拆分后表在 src/data.js，扫描用拼接源

function makeCtx(texts) {
  const noop = function () {};
  const ctx = { font: '', measureText: function (s) { return { width: String(s).length * 10 }; }, createLinearGradient: function () { return { addColorStop: noop }; }, createRadialGradient: function () { return { addColorStop: noop }; }, createPattern: function () { return {}; } };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','strokeText','drawImage','setLineDash','strokeRect'].forEach(function (n) { ctx[n] = noop; });
  ctx.fillText = function (s) { texts.push(String(s)); };
  return new Proxy(ctx, { set: function (t, k, v) { t[k] = v; return true; }, get: function (t, k) { return k in t ? t[k] : noop; } });
}

let bad = 0;
function assert(cond, msg) { if (!cond) { bad++; console.log('FAIL:', msg); } }

// runGame(opts): see round20 pattern. opts.request / requestReply / requestFail / requestUnresponsive for AI mock.
function runGame(opts) {
  opts = opts || {};
  const store = {};
  let frameCb = null;
  const texts = [];
  const errs = [];
  const wxBase = {
    getSystemInfoSync: function () { return { pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }; },
    getStorageSync: function (k) { if (k === 'gugu_days_save_v1') return opts.save ? JSON.parse(JSON.stringify(opts.save)) : store[k]; return store[k]; },
    setStorageSync: function (k, v) { store[k] = JSON.parse(JSON.stringify(v)); },
    createCanvas: function () { return { width: 0, height: 0, getContext: function () { return makeCtx(texts); }, toTempFilePathSync: function () { return 'tmp://card.png'; } }; },
    showModal: function (o) { if (o && o.success) o.success({ confirm: true, content: opts.modalContent !== undefined ? opts.modalContent : '' }); },
    showToast: function () {}, showShareMenu: function () {}, createRewardedVideoAd: function () { return null; },
    getLaunchOptionsSync: function () { return { query: opts.launchQuery || {} }; }, onShow: function () {}, getOpenDataContext: function () { return null; },
    onTouchStart: function () {}, onTouchMove: function () {}, onTouchEnd: function () {},
    setUserCloudStorage: function (o) { if (o.success) o.success(); }, saveImageToPhotosAlbum: function (o) { if (o.success) o.success(); },
    showShareImageMenu: function (o) { if (o.success) o.success(); }, shareAppMessage: function () {}, vibrateShort: function () {}
  };
  const wxObj = Object.assign(wxBase, opts.wxExtra || {});
  if (opts.request) {
    wxObj.request = function (o) {
      if (opts.requestUnresponsive) return;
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
  sandbox.global = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  injectRequire(sandbox, ROOT); vm.runInContext(src, sandbox, { filename: 'game.js' });
  return {
    g: sandbox, errs: errs, texts: texts,
    frame: function () { if (!frameCb) return; sandbox.last = (sandbox.last || Date.now()) - 50; const cb = frameCb; frameCb = null; cb(Date.now()); }
  };
}

// ---------- 1. WEATHER_REPLY_LINES / YESTERDAY_REPLY_LINES 数据表 ----------
{
  const r = runGame();
  const G = r.g;
  assert(typeof G.WEATHER_REPLY_LINES === 'object' && G.WEATHER_REPLY_LINES, 'T1 WEATHER_REPLY_LINES exists');
  const wkeys = ['sunny', 'cloud', 'rain', 'fog'];
  for (const k of wkeys) {
    const arr = G.WEATHER_REPLY_LINES[k];
    assert(Array.isArray(arr) && arr.length >= 3, 'T1 WEATHER_REPLY_LINES.' + k + ' has >=3 lines (' + (arr ? arr.length : 'undef') + ')');
    if (arr) for (const ln of arr) {
      assert(typeof ln === 'string' && ln.length > 0 && ln.length <= 18, 'T1 WEATHER_REPLY_LINES.' + k + ' line <=18 chars, got: ' + JSON.stringify(ln) + ' (' + (ln ? ln.length : 0) + ')');
    }
  }
  const yl = G.YESTERDAY_REPLY_LINES;
  assert(Array.isArray(yl) && yl.length >= 3, 'T1 YESTERDAY_REPLY_LINES >=3 (' + (yl ? yl.length : 'undef') + ')');
  if (yl) for (const ln of yl) {
    assert(typeof ln === 'string' && ln.length > 0 && ln.indexOf('T') >= 0, 'T1 YESTERDAY_REPLY_LINES line has T placeholder: ' + JSON.stringify(ln));
  }
  assert(!r.errs.length, 'T1 no errors: ' + r.errs.join(';'));
}

// ---------- 2. 关键词分支不变（与 round3/review 既有断言一致） ----------
{
  const r = runGame();
  const G = r.g;
  G.state.active = 'blue';
  const eat = G.replyFor('想吃饼干');
  assert(eat.indexOf('分我一小口') >= 0, 'T2 eat branch contains 分我一小口, got: ' + eat);
  const rain = G.replyFor('下雨了');
  assert(rain.indexOf('小伞') >= 0, 'T2 rain branch contains 小伞, got: ' + rain);
  const tired = G.replyFor('好累想抱抱');
  assert(tired.indexOf('靠一会儿') >= 0, 'T2 tired branch contains 靠一会儿, got: ' + tired);
  const night = G.replyFor('晚安');
  assert(night.indexOf('星星叠好') >= 0, 'T2 night branch contains 星星叠好, got: ' + night);
  // 关键词分支不应带上下文（直接 capReplyPrefix() + 固定句，无逗号拼接上下文）
  // 验证：四个分支的返回值与历史版本逐字节一致（不含「，昨天」或「今天天气」等上下文标志）
  assert(eat === G.capReplyPrefix() + '分我一小口好不好？我会慢慢嚼，不急。', 'T2 eat branch exact match');
  assert(rain === G.capReplyPrefix() + '我把小伞放在门边了，晴天雨天都等你。', 'T2 rain branch exact match');
  assert(tired === G.capReplyPrefix() + '那就靠一会儿吧，我不说话，陪着你就好。', 'T2 tired branch exact match');
  assert(night === G.capReplyPrefix() + '晚安呀，我把星星叠好放在你枕边了。', 'T2 night branch exact match');
  assert(!r.errs.length, 'T2 no errors: ' + r.errs.join(';'));
}

// ---------- 3. 兜底分支确定性：同一天同一非关键词原文多次调用完全一致 ----------
{
  const r = runGame();
  const G = r.g;
  G.state.active = 'red';
  const a1 = G.replyFor('今天的风很软');
  const a2 = G.replyFor('今天的风很软');
  const a3 = G.replyFor('今天的风很软');
  assert(a1 === a2 && a2 === a3, 'T3 deterministic same msg same day, got: ' + a1 + ' / ' + a2 + ' / ' + a3);
  // 不同原文可能不同（不强求，但至少不抛错）
  const b = G.replyFor('另一句完全不同的话');
  assert(typeof b === 'string' && b.length > 0, 'T3 different msg non-empty');
  assert(!r.errs.length, 'T3 no errors: ' + r.errs.join(';'));
}

// ---------- 4. 上下文出现率：对同一原文用不同 msg 跑 20 次，带上下文比例 ∈ [40%, 80%] ----------
{
  const r = runGame();
  const G = r.g;
  G.state.active = 'blue';
  const td = G.todayKey();
  let withCtx = 0;
  const msgs = [];
  for (let i = 0; i < 20; i++) msgs.push('测试消息_' + i + '_' + td);
  for (const m of msgs) {
    const rep = G.replyFor(m);
    // 上下文句在前、兜底句在后，用「，」软连接。检测是否含「，」且前段不是纯口吻前缀
    // 更精确：复算 hashStr('replyCtx|'+td+'|'+msg) % 4，0~2 带上下文
    const pick = G.hashStr('replyCtx|' + td + '|' + m) % 4;
    if (pick !== 3) {
      withCtx++;
      // 带上下文时回信应含「，」分隔（上下文句 + '，' + 兜底句）
      assert(rep.indexOf('，') >= 0, 'T4 ctx reply has comma separator: ' + rep);
    } else {
      // 不带上下文时与原版完全一致：capReplyPrefix(msg) + REPLY_POOL[seed % len]
      const seed = G.hashStr(m + td);
      const expected = G.capReplyPrefix(m) + G.REPLY_POOL[seed % G.REPLY_POOL.length];
      assert(rep === expected, 'T4 no-ctx reply matches legacy exactly, got: ' + rep + ' vs ' + expected);
    }
  }
  const ratio = withCtx / 20;
  assert(withCtx >= 8, 'T4 ctx ratio >=40% (got ' + withCtx + '/20 = ' + ratio + ')');
  assert(withCtx <= 16, 'T4 ctx ratio <=80% (got ' + withCtx + '/20 = ' + ratio + ')');
  assert(!r.errs.length, 'T4 no errors: ' + r.errs.join(';'));
}

// ---------- 5. 上下文内容正确：rain 天气且带天气上下文时含 WEATHER_REPLY_LINES.rain 一句 ----------
{
  const r = runGame();
  const G = r.g;
  G.state.active = 'blue';
  const td = G.todayKey();
  // 强制天气为 rain
  const rainW = G.WEATHER.find(function (w) { return w.k === 'rain'; });
  const origW = G.weatherOf;
  G.weatherOf = function () { return rainW; };
  G.todayWeather = function () { return rainW; };
  // 找一个带天气上下文的 msg：pick === 0（文案避开 吃/饼干/雨/天/累/抱/晚安 关键词字）
  let found = false;
  for (let i = 0; i < 200 && !found; i++) {
    const m = '心情记录第' + i + '条';
    if (m.indexOf('吃') >= 0 || m.indexOf('饼干') >= 0 || m.indexOf('雨') >= 0 || m.indexOf('天') >= 0 || m.indexOf('累') >= 0 || m.indexOf('抱') >= 0 || m.indexOf('晚') >= 0 || m.indexOf('安') >= 0) continue;
    const pick = G.hashStr('replyCtx|' + td + '|' + m) % 4;
    if (pick === 0) {
      found = true;
      const rep = G.replyFor(m);
      const rainLines = G.WEATHER_REPLY_LINES.rain;
      const hit = rainLines.some(function (ln) { return rep.indexOf(ln) >= 0; });
      assert(hit, 'T5 rain-ctx reply contains a rain line, got: ' + rep);
    }
  }
  assert(found, 'T5 found at least one pick===0 msg in 60 tries');
  // 测昨天上下文：pick === 1 或 2（文案避开关键词字）
  let foundY = false;
  for (let i = 0; i < 200 && !foundY; i++) {
    const m = '午后想到的第' + i + '句';
    if (m.indexOf('吃') >= 0 || m.indexOf('饼干') >= 0 || m.indexOf('雨') >= 0 || m.indexOf('天') >= 0 || m.indexOf('累') >= 0 || m.indexOf('抱') >= 0 || m.indexOf('晚') >= 0 || m.indexOf('安') >= 0) continue;
    const pick = G.hashStr('replyCtx|' + td + '|' + m) % 4;
    if (pick === 1 || pick === 2) {
      foundY = true;
      const rep = G.replyFor(m);
      assert(rep.indexOf('昨天') >= 0, 'T5 yesterday-ctx reply contains 昨天, got: ' + rep);
      // 应含昨天 diary 某条 title
      const yKey = G.addDays(td, -1);
      const es = G.diaryEntries(yKey);
      const si = G.hashStr('replyYest|' + td + '|' + m) % es.length;
      const title = es[si].title;
      assert(rep.indexOf(title) >= 0, 'T5 yesterday-ctx contains diary title "' + title + '", got: ' + rep);
    }
  }
  assert(foundY, 'T5 found at least one yesterday-ctx msg in 60 tries');
  G.weatherOf = origW;
  G.todayWeather = function () { return origW(G.todayKey()); };
  assert(!r.errs.length, 'T5 no errors: ' + r.errs.join(';'));
}

// ---------- 6. 口吻前缀保留 ----------
{
  const r = runGame();
  const G = r.g;
  for (const id of ['red', 'blue', 'purple', 'yellow', 'green', 'pink', 'star']) {
    G.state.active = id;
    const rep = G.replyFor('随便写句');
    const tone = G.capTone(id);
    const prefixes = tone.reply;
    const hasPrefix = prefixes.some(function (p) { return rep.indexOf(p) === 0; });
    assert(hasPrefix, 'T6 replyFor active=' + id + ' starts with a ' + id + ' reply prefix, got: ' + rep);
  }
  assert(!r.errs.length, 'T6 no errors: ' + r.errs.join(';'));
}

// ---------- 7. 昨天边界：极端日期 diary 不存在时不崩、回落纯兜底 ----------
{
  const r = runGame();
  const G = r.g;
  G.state.active = 'blue';
  // 用 replyContextLine 直接测一个使 addDays 返回极端值的输入
  // diaryEntries 对任何日期字符串都返回 8 条（hashStr 派生），所以不会真的"不存在"
  // 但若 diaryEntries 返回空数组/抛错，replyContextLine 应 catch 并返回 ''（纯兜底）
  // 模拟 diaryEntries 抛错
  const origDE = G.diaryEntries;
  G.diaryEntries = function () { throw new Error('boom'); };
  // 强制 pick 为昨天分支（1 或 2）
  const td = G.todayKey();
  let m = '';
  for (let i = 0; i < 60 && !m; i++) {
    const cand = '不值一提的琐记_' + i;
    if (cand.indexOf('吃') >= 0 || cand.indexOf('饼干') >= 0 || cand.indexOf('雨') >= 0 || cand.indexOf('天') >= 0 || cand.indexOf('累') >= 0 || cand.indexOf('抱') >= 0 || cand.indexOf('晚') >= 0 || cand.indexOf('安') >= 0) continue;
    const pick = G.hashStr('replyCtx|' + td + '|' + cand) % 4;
    if (pick === 1 || pick === 2) { m = cand; }
  }
  if (m) {
    const rep = G.replyFor(m);
    assert(typeof rep === 'string' && rep.length > 0, 'T7 replyFor survives diaryEntries throw, got: ' + rep);
    // 回落纯兜底：capReplyPrefix(msg) + REPLY_POOL[seed % len]
    const seed = G.hashStr(m + td);
    const expected = G.capReplyPrefix(m) + G.REPLY_POOL[seed % G.REPLY_POOL.length];
    assert(rep === expected, 'T7 fallback to pure pool when diary throws');
  }
  // 恢复后再测一次正常路径
  G.diaryEntries = origDE;
  const rep2 = G.replyFor('正常消息');
  assert(typeof rep2 === 'string' && rep2.length > 0, 'T7 normal reply after restore');
  assert(!r.errs.length, 'T7 no errors: ' + r.errs.join(';'));
}

// ---------- 8. 渲染无 error：postNote 后步进 frame 到 pendingReply 触发，note.reply 非空 ----------
{
  const r = runGame();
  const G = r.g;
  G.state.active = 'blue';
  G.state.notes = [];
  G.state.adNoteUsed = 0;
  G.ui.tab = 'notes'; G.ui.panel = ''; G.ui.milestone = null;
  // postNote 内部会 showToast 等，mock 里都是 noop
  G.postNote('今天的风很软');
  assert(G.state.notes.length === 1, 'T8 note posted');
  assert(G.state.notes[0].reply === '', 'T8 reply empty immediately after post');
  // 步进 frame 直到 pendingReply 触发（pendingReply 从 2.0 递减，每帧 dt≈0.05s，需 ~40 帧；多走几帧确保触发）
  let steps = 50;
  while (steps-- > 0 && G.state.notes[0].reply === '') r.frame();
  assert(G.state.notes[0].reply && G.state.notes[0].reply.length > 0, 'T8 reply filled after frame, got: ' + JSON.stringify(G.state.notes[0].reply));
  // 渲染便签墙一帧无 error
  G.ui.tab = 'notes'; G.ui.panel = '';
  r.frame();
  assert(!r.errs.length, 'T8 no render errors: ' + r.errs.join(';'));
}

// ---------- 9. AI 兼容：mock AI_API_BASE='' 时 note.reply === replyFor(text)；AI 开启 + success 时 === data.reply ----------
{
  // AI 关（默认）：与 round20 逐字节兼容
  const r1 = runGame();
  const G1 = r1.g;
  G1.state.active = 'blue';
  const expected = G1.replyFor('今天工作好累呀');
  G1.state.notes = [{ id: 'n1', day: G1.todayKey(), time: '10:00', from: '我', to: 'X', text: '今天工作好累呀', reply: '' }];
  G1.ui.pendingReply = 0.01; G1.ui.pendingReplyId = 'n1'; G1.ui.panel = ''; G1.ui.milestone = null; G1.ui.tab = 'notes';
  let s1 = 6; while (s1-- > 0) r1.frame();
  assert(G1.state.notes[0].reply === expected, 'T9 AI off: reply === replyFor(text), got: ' + G1.state.notes[0].reply + ' vs ' + expected);
  assert(!r1.errs.length, 'T9 AI off no errors: ' + r1.errs.join(';'));

  // AI 开 + success：note.reply === data.reply（不被 replyFor 覆盖）
  const r2 = runGame({ request: true, requestReply: '云端蘑菇回信' });
  const G2 = r2.g;
  G2.AI_API_BASE = 'https://example.test/ask';
  G2.state.active = 'blue';
  G2.state.notes = [{ id: 'n1', day: G2.todayKey(), time: '10:00', from: '我', to: 'X', text: '晚上吃什么', reply: '' }];
  G2.ui.pendingReply = 0.01; G2.ui.pendingReplyId = 'n1'; G2.ui.panel = ''; G2.ui.milestone = null; G2.ui.tab = 'notes';
  let s2 = 6; while (s2-- > 0) r2.frame();
  assert(G2.state.notes[0].reply === '云端蘑菇回信', 'T9 AI on success: reply === data.reply, got: ' + G2.state.notes[0].reply);
  assert(!r2.errs.length, 'T9 AI on no errors: ' + r2.errs.join(';'));

  // AI 开 + fail：回落 replyFor(text)（增强后的逻辑，带上下文）
  const r3 = runGame({ request: true, requestFail: true });
  const G3 = r3.g;
  G3.AI_API_BASE = 'https://example.test/ask';
  G3.state.active = 'blue';
  const expectedFail = G3.replyFor('下雨天记得带伞');
  G3.state.notes = [{ id: 'n1', day: G3.todayKey(), time: '10:00', from: '我', to: 'X', text: '下雨天记得带伞', reply: '' }];
  G3.ui.pendingReply = 0.01; G3.ui.pendingReplyId = 'n1'; G3.ui.panel = ''; G3.ui.milestone = null; G3.ui.tab = 'notes';
  let s3 = 6; while (s3-- > 0) r3.frame();
  assert(G3.state.notes[0].reply === expectedFail, 'T9 AI fail: reply === replyFor(text) (enhanced), got: ' + G3.state.notes[0].reply + ' vs ' + expectedFail);
  assert(!r3.errs.length, 'T9 AI fail no errors: ' + r3.errs.join(';'));
}

// ---------- 10. 源码断言：ES5 过；replyFor 仍保留四个关键词分支 ----------
{
  // 四个关键词分支存在
  assert(srcText.indexOf("msg.indexOf('吃') >= 0 || msg.indexOf('饼干') >= 0") >= 0, 'T10 eat/饼干 branch present in source');
  assert(srcText.indexOf("msg.indexOf('雨') >= 0 || msg.indexOf('天') >= 0") >= 0, 'T10 雨/天 branch present in source');
  assert(srcText.indexOf("msg.indexOf('累') >= 0 || msg.indexOf('抱') >= 0") >= 0, 'T10 累/抱 branch present in source');
  assert(srcText.indexOf("msg.indexOf('晚安') >= 0") >= 0, 'T10 晚安 branch present in source');
  // replyContextLine 函数存在
  assert(srcText.indexOf('function replyContextLine(') >= 0, 'T10 replyContextLine function exists');
  // WEATHER_REPLY_LINES / YESTERDAY_REPLY_LINES 表声明
  assert(/var WEATHER_REPLY_LINES\s*=\s*\{/.test(srcText), 'T10 WEATHER_REPLY_LINES table declared');
  assert(/var YESTERDAY_REPLY_LINES\s*=\s*\[/.test(srcText), 'T10 YESTERDAY_REPLY_LINES table declared');
  // capReplyPrefix 仍保留（round 13 口吻前缀）
  assert(srcText.indexOf('function capReplyPrefix(msg)') >= 0, 'T10 capReplyPrefix preserved');
  // REPLY_POOL 表未被删除
  assert(/var REPLY_POOL\s*=\s*\[/.test(srcText), 'T10 REPLY_POOL table preserved');
  // 不动 postNote / pendingReply 段调用结构
  assert(srcText.indexOf('ui.pendingReply = 2.0;') >= 0, 'T10 postNote pendingReply=2.0 preserved');
  assert(srcText.indexOf('pendingNotes[pj].reply = replyFor(pendingNotes[pj].text);') >= 0, 'T10 frame pendingReply local branch preserved');
  assert(srcText.indexOf('anote.reply = ai || replyFor(anote.text);') >= 0, 'T10 frame AI fallback replyFor preserved');
  // 晒一晒 groups 仍 40
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T10 share sheet opts count 40, got ' + count);
  }
  // ES5 audit
  const { execFileSync } = require('child_process');
  try { execFileSync('/opt/node-v24.11.1-linux-x64/bin/node', [path.join(__dirname, 'gugu_es5_audit.js'), ROOT], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { assert(false, 'T10 ES5 audit failed: ' + (e.stdout || e.stderr || e.message).split('\n').pop()); }
}

console.log(bad ? 'ROUND26 TESTS FAILED ' + bad : 'ROUND26 TESTS OK');
process.exit(bad ? 2 : 0);
