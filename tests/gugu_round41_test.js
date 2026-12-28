// Round-41: 节气节日陪伴（TERM_COMPANY_LINES + termCompanyLine + 首页台词条应景话 + drawTermOrnament 小物）回归
// 断言：表 / 纯函数确定性 / 台词条优先级 / 4 fx 小物渲染无错+热点不增 / 契约（晒 39 / QR / snapshot / state 无新字段）/ ES5 / 200 帧。
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const _dataJs = fs.readFileSync(path.join(ROOT, "src", "data.js"), "utf8");
const srcText = src + "\n" + _dataJs; // 拆分后表在 src/data.js，扫描用拼接源

function makeCtx(rec) {
  const noop = function () {};
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  ctx.fillText = (s, x, y) => { if (rec) rec.texts.push(String(s)); };
  if (rec) {
    ctx.fill = () => { rec.fills++; };
  }
  return new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
}

let bad = 0;
function assert(cond, msg) { if (!cond) { bad++; console.log('FAIL:', msg); } }

function boot(opts) {
  const store = (opts && opts.store) || {};
  let frameCb = null;
  let errs = 0;
  const th = { start: [], move: [], end: [] };
  const tempCalls = [];
  const shareCalls = [];
  const rec = { texts: [], fills: 0 };
  function freshCtx() { return makeCtx(rec); }
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
      getStorageSync: (k) => store[k],
      setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => freshCtx(), toTempFilePathSync: (o) => { tempCalls.push(o || {}); return 'tmp://card.png'; } }),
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
  return { g, th, stepFrame, fire, errs: () => errs, shareCalls, tempCalls, store, rec };
}

// ---------- 1. 表：TERM_COMPANY_LINES 4 fx、每类 ≥3 句 ≤18 字；TERMS 仍 26 条字段完好 ----------
{
  const h = boot();
  const g = h.g;
  assert(g.TERM_COMPANY_LINES && typeof g.TERM_COMPANY_LINES === 'object', 'T1 TERM_COMPANY_LINES exists');
  var fxKeys = ['sparkle', 'snow', 'petal', 'leaf'];
  for (var i = 0; i < fxKeys.length; i++) {
    var pool = g.TERM_COMPANY_LINES[fxKeys[i]];
    assert(Array.isArray(pool) && pool.length >= 3, 'T1 ' + fxKeys[i] + ' pool >=3, got ' + (pool && pool.length));
    if (pool) for (var j = 0; j < pool.length; j++) {
      assert(typeof pool[j] === 'string' && pool[j].length > 0 && pool[j].length <= 18, 'T1 ' + fxKeys[i] + '[' + j + '] <=18 chars: "' + pool[j] + '" len=' + pool[j].length);
    }
  }
  assert(Array.isArray(g.TERMS) && g.TERMS.length === 26, 'T1 TERMS still 26, got ' + (g.TERMS && g.TERMS.length));
  // 每句不与 TERMS 现有 line 重复
  var termLines = g.TERMS.map(function (t) { return t.line; });
  for (var fi = 0; fi < fxKeys.length; fi++) {
    var pl = g.TERM_COMPANY_LINES[fxKeys[fi]] || [];
    for (var k = 0; k < pl.length; k++) assert(termLines.indexOf(pl[k]) < 0, 'T1 company line not duplicate of TERMS line: ' + pl[k]);
  }
  // TERMS 每条 md/name/line/fx 完好
  for (var ti = 0; ti < g.TERMS.length; ti++) {
    var t = g.TERMS[ti];
    assert(/^\d\d-\d\d$/.test(t.md) && typeof t.name === 'string' && typeof t.line === 'string' && ['sparkle', 'snow', 'petal', 'leaf'].indexOf(t.fx) >= 0, 'T1 TERMS[' + ti + '] fields intact (' + t.md + ')');
  }
}

// ---------- 2. termCompanyLine 纯函数：TERMS 每条 → 对应 pool 某句；同 (today,md) 两次一致；空参 ''；未知 fx 回落 sparkle ----------
{
  const h = boot();
  const g = h.g;
  assert(typeof g.termCompanyLine === 'function', 'T2 termCompanyLine exists');
  assert(g.termCompanyLine(null) === '' && g.termCompanyLine() === '', 'T2 null/undefined → ""');
  var td = g.todayKey();
  for (var i = 0; i < g.TERMS.length; i++) {
    var tm = g.TERMS[i];
    var line = g.termCompanyLine(tm);
    var pool = g.TERM_COMPANY_LINES[tm.fx];
    assert(pool.indexOf(line) >= 0, 'T2 TERMS ' + tm.md + ' (' + tm.fx + ') → inside its pool, got "' + line + '"');
    // 复算确定性
    var exp = pool[g.hashStr('termcompany|' + td + '|' + tm.md) % pool.length];
    assert(line === exp, 'T2 deterministic for ' + tm.md + ': got "' + line + '" want "' + exp + '"');
    // 两次调用一致
    assert(g.termCompanyLine(tm) === line && g.termCompanyLine({ fx: tm.fx, md: tm.md }) === line, 'T2 repeated calls same for ' + tm.md);
  }
  // 未知 fx 回落 sparkle
  var unknown = g.termCompanyLine({ fx: 'zzz', md: '01-01' });
  var spool = g.TERM_COMPANY_LINES.sparkle;
  assert(spool.indexOf(unknown) >= 0, 'T2 unknown fx falls back to sparkle pool, got "' + unknown + '"');
  // 无 Math.random 依赖：两个新源码段里不得出现 Math.random（且确定性复算对得上）
  // 拆分后 TERM_COMPANY_LINES 在 src/data.js，termCompanyLine 函数在 game.js。
  var csA = _dataJs.slice(_dataJs.indexOf('var TERM_COMPANY_LINES ='), _dataJs.indexOf('var VISIT_MSGS ='));
  var csB = src.slice(src.indexOf('function termCompanyLine('), src.indexOf('function hasTermStamp('));
  assert(csA.indexOf('Math.random') < 0 && csB.indexOf('Math.random') < 0, 'T2 no Math.random in TERM_COMPANY_LINES/termCompanyLine');
}

// ---------- 3. 台词条：stub 节气日 → 偶拍显示 term 句；奇拍仍 idle 文案；非节气日无 term 句 ----------
{
  function findEvenBeatNonWalk(g, si) {
    // 在非走动、非坐蒲团情况下找一个偶数拍：先让 walkState 进入 hold 且 toSpot 非 mat
    // 直接设 walkState 到 hold 相，t0 跟 t 一致，elapsed < hold → walkLine 停留相
    var t = 0;
    // 设到 si=1（calm）等，先 step 一帧初始化 walkState，再强制 hold
    return t;
  }
  // 3a 节气日偶拍
  {
    const h = boot();
    const g = h.g;
    g.closeOtherPanels();
    g.state.owned = [{ cap: 'red', day: g.todayKey() }]; g.state.active = 'red';
    g.state.dailyStats = {}; g.state.dailyAnswers = {};
    g.ui.tab = 'home'; g.ui.slotOverride = 1;
    // 屏蔽 round24 情绪气泡（避免热点/文本干扰，与本 feature 无关）
    g.ui.lastBubbleBeat = 1e9; g.ui.moodBubble = null;
    g.termFor = function () { return g.termByMd('12-21'); };
    g.anim.t = 0; h.stepFrame(); // 初始化 walkState
    // 强制停留相 + 非 mat 落点 → walkLine 偶数拍返回天气句（非 null），节气日应让位
    g.ui.walkState.fromSpot = g.WALK_SPOTS[0]; g.ui.walkState.toSpot = g.WALK_SPOTS[0]; g.ui.walkState.phase = 'hold'; g.ui.walkState.t0 = 0; g.ui.walkState.progress = 0;
    g.anim.t = 0; h.rec.texts.length = 0; h.stepFrame();
    var tm = g.termByMd('12-21');
    var exp = g.termCompanyLine(tm);
    assert(h.rec.texts.indexOf(exp) >= 0, 'T3a even beat (term stub) shows termCompanyLine "' + exp + '", got: ' + h.rec.texts.slice(0, 30).join('|'));
    // 奇数拍仍显示 idle 文案（beat 1 → anim.t = IDLE_PERIOD * 1 + 0.1）
    g.anim.t = g.IDLE_PERIOD * 1.1; h.rec.texts.length = 0; h.stepFrame();
    var idleNow = g.idleActAt(1, g.liveMood(1).key, g.anim.t);
    assert(h.rec.texts.indexOf(idleNow.text) >= 0, 'T3b odd beat shows idleAct text "' + idleNow.text + '", got: ' + h.rec.texts.slice(0, 30).join('|'));
    assert(h.rec.texts.indexOf(exp) < 0, 'T3b odd beat does NOT show term line');
  }
  // 3c 非节气日（不 stub）：无 term 句出现（今天 2026-12-28 非节气；若恰逢节气日则跳过该断言）
  {
    const h = boot();
    const g = h.g;
    g.closeOtherPanels();
    g.state.owned = [{ cap: 'red', day: g.todayKey() }]; g.state.active = 'red';
    g.state.dailyStats = {}; g.state.dailyAnswers = {};
    g.ui.tab = 'home'; g.ui.slotOverride = 1;
    g.ui.lastBubbleBeat = 1e9; g.ui.moodBubble = null;
    if (!g.termFor()) {
      g.anim.t = 0; h.stepFrame();
      g.ui.walkState.fromSpot = g.WALK_SPOTS[0]; g.ui.walkState.toSpot = g.WALK_SPOTS[0]; g.ui.walkState.phase = 'hold'; g.ui.walkState.t0 = 0; g.ui.walkState.progress = 0;
      g.anim.t = 0; h.rec.texts.length = 0; h.stepFrame();
      var anyTerm = false;
      for (var fx in g.TERM_COMPANY_LINES) {
        for (var i = 0; i < g.TERM_COMPANY_LINES[fx].length; i++) if (h.rec.texts.indexOf(g.TERM_COMPANY_LINES[fx][i]) >= 0) anyTerm = true;
      }
      assert(!anyTerm, 'T3c non-term day shows no TERM_COMPANY_LINES sentence');
      // 且偶数拍（非节气）仍显示天气碎碎念：walkLine 值出现
      var wl = g.walkLine(g.anim.t, 1, g.liveMood(1).key, g.todayWeather().k);
      if (wl) assert(h.rec.texts.indexOf(wl) >= 0, 'T3c non-term day even beat keeps walkLine weather line "' + wl + '"');
    } else {
      assert(true, 'T3c today is itself a term day — non-term baseline skipped');
    }
  }
}

// ---------- 4. 优先级：hug / lifted 压过节气句；走动期「正慢慢踱到」压过节气句；坐蒲团 SIT_LINES 压过节气句 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.state.owned = [{ cap: 'red', day: g.todayKey() }]; g.state.active = 'red';
  g.state.dailyStats = {}; g.state.dailyAnswers = {};
  g.ui.tab = 'home'; g.ui.slotOverride = 1;
  g.ui.lastBubbleBeat = 1e9; g.ui.moodBubble = null;
  g.termFor = function () { return g.termByMd('12-21'); };
  g.anim.t = 0; h.stepFrame();
  g.ui.walkState.fromSpot = g.WALK_SPOTS[0]; g.ui.walkState.toSpot = g.WALK_SPOTS[0]; g.ui.walkState.phase = 'hold'; g.ui.walkState.t0 = 0; g.ui.walkState.progress = 0;
  var tm = g.termByMd('12-21');
  var expTerm = g.termCompanyLine(tm);
  // hug 优先
  g.ui.hugGlow = 1.2; g.anim.t = 0; h.rec.texts.length = 0; h.stepFrame();
  var expHug = g.HUG_LINES[g.hashStr('hug|' + g.todayKey() + '|0') % g.HUG_LINES.length];
  assert(h.rec.texts.indexOf(expHug) >= 0, 'T4 hug line shown, got: ' + h.rec.texts.slice(0, 20).join('|'));
  assert(h.rec.texts.indexOf(expTerm) < 0 || expHug === expTerm, 'T4 hug overrides term line');
  g.ui.hugGlow = 0;
  // lifted 优先
  g.ui.lifted = true; g.ui.liftX = 100; g.ui.liftY = 200; g.anim.t = 0; h.rec.texts.length = 0; h.stepFrame();
  var expLift = g.LIFT_LINES[g.hashStr('lift|' + g.todayKey() + '|0') % g.LIFT_LINES.length];
  assert(h.rec.texts.indexOf(expLift) >= 0, 'T4 lift line shown, got: ' + h.rec.texts.slice(0, 20).join('|'));
  assert(h.rec.texts.indexOf(expTerm) < 0, 'T4 lift overrides term line');
  g.ui.lifted = false; g.ui.liftDrop = null;
  // 走动期：「正慢慢踱到」优先于节气句（phase='walk', elapsed < WALK_DUR）
  g.ui.walkState.phase = 'walk'; g.ui.walkState.fromSpot = g.WALK_SPOTS[0]; g.ui.walkState.toSpot = g.WALK_SPOTS[1]; g.ui.walkState.t0 = g.anim.t; g.ui.walkState.progress = 0.2;
  g.anim.t = g.anim.t + 0.5; h.rec.texts.length = 0; h.stepFrame();
  var walkTxtHit = h.rec.texts.some(function (s) { return String(s).indexOf('踱到') >= 0; });
  assert(walkTxtHit, 'T4 walking line 踱到 shown during walk phase, got: ' + h.rec.texts.slice(0, 20).join('|'));
  assert(h.rec.texts.indexOf(expTerm) < 0, 'T4 walking overrides term line');
  // 坐蒲团：SIT_LINES 优先于节气句
  g.ui.walkState.phase = 'hold'; g.ui.walkState.fromSpot = g.WALK_SPOTS[2]; g.ui.walkState.toSpot = g.WALK_SPOTS[2]; g.ui.walkState.t0 = g.anim.t; g.ui.walkState.progress = 0;
  g.state.decoOwned = ['cushion']; g.state.deco = [{ id: 'cushion', x: 0.5, y: 0.74, r: 0 }];
  // 设 ti 到偶数 beat
  var tNow = g.anim.t; if (Math.floor(tNow / g.IDLE_PERIOD) % 2 !== 0) tNow += g.IDLE_PERIOD;
  g.anim.t = tNow; h.rec.texts.length = 0; h.stepFrame();
  var expSit = g.SIT_LINES[g.hashStr('sit|' + g.todayKey() + '|1') % g.SIT_LINES.length];
  assert(h.rec.texts.indexOf(expSit) >= 0, 'T4 SIT_LINES shown on mat+cushion even beat, got: ' + h.rec.texts.slice(0, 20).join('|'));
  assert(h.rec.texts.indexOf(expTerm) < 0, 'T4 sit cushion overrides term line');
  g.state.decoOwned = []; g.state.deco = [];
  // 源码顺序断言（review 修复后）：drawHome 里节气分支在 walkLine 之后；情绪事件偶拍 why 分支在节气分支之前（ev 优先，不再被节气句挤没）
  var iTerm = srcText.indexOf('else if (tmNow && beat % 2 === 0) line = termCompanyLine(tmNow);');
  var iEv = srcText.indexOf('else if (moodState.ev && beat % 2 === 0) line = moodState.why;');
  assert(iTerm > 0 && iEv > 0 && iEv < iTerm, 'T4 source order: moodState.ev even-beat branch before term branch (' + iEv + '/' + iTerm + ')');
  assert(srcText.indexOf('var wl = walkLine(t, si, moodState.key, todayWeather().k);') < iTerm, 'T4 source order: walkLine computed before term branch');
}

// ---------- 5. 小物：4 fx 各渲染无错；有节气比无节气多绘制；drawTermOrnament 直接调；热点不增 ----------
{
  const fxMap = { sparkle: '01-01', snow: '12-21', petal: '02-04', leaf: '08-07' };
  // 5a 无节气基线：渲染一帧记录 fill 数 + 热点数
  let baseFills = 0, baseHots = 0, baseErrs = 0;
  {
    const h = boot();
    const g = h.g;
    g.closeOtherPanels();
    g.state.owned = [{ cap: 'red', day: g.todayKey() }]; g.state.active = 'red';
    g.state.dailyStats = {}; g.state.dailyAnswers = {};
    g.ui.tab = 'home'; g.ui.slotOverride = 1;
    g.ui.lastBubbleBeat = 1e9; g.ui.moodBubble = null;
    g.anim.t = 0; h.stepFrame();
    g.ui.walkState.fromSpot = g.WALK_SPOTS[0]; g.ui.walkState.toSpot = g.WALK_SPOTS[0]; g.ui.walkState.phase = 'hold'; g.ui.walkState.t0 = 0; g.ui.walkState.progress = 0;
    h.rec.fills = 0; h.rec.texts.length = 0;
    g.anim.t = 100; h.stepFrame();
    baseFills = h.rec.fills; baseHots = (g.hotspots || []).length; baseErrs = h.errs();
  }
  for (var fxk in fxMap) {
    const h = boot();
    const g = h.g;
    g.closeOtherPanels();
    g.state.owned = [{ cap: 'red', day: g.todayKey() }]; g.state.active = 'red';
    g.state.dailyStats = {}; g.state.dailyAnswers = {};
    g.ui.tab = 'home'; g.ui.slotOverride = 1;
    g.ui.lastBubbleBeat = 1e9; g.ui.moodBubble = null;
    g.termFor = function () { return g.termByMd(fxMap[fxk]); };
    g.anim.t = 0; h.stepFrame();
    g.ui.walkState.fromSpot = g.WALK_SPOTS[0]; g.ui.walkState.toSpot = g.WALK_SPOTS[0]; g.ui.walkState.phase = 'hold'; g.ui.walkState.t0 = 0; g.ui.walkState.progress = 0;
    h.rec.fills = 0; h.rec.texts.length = 0;
    g.anim.t = 100; h.stepFrame();
    assert(h.errs() === 0, 'T5 ' + fxk + ' term day renders errs=0');
    assert(h.rec.fills > baseFills, 'T5 ' + fxk + ' adds fills over baseline (' + h.rec.fills + ' > ' + baseFills + ')');
    assert((g.hotspots || []).length === baseHots, 'T5 ' + fxk + ' hotstpot count unchanged (' + (g.hotspots || []).length + ' vs ' + baseHots + ')');
  }
  // 5b drawTermOrnament 直接调：4 个 tm + 空 tm 不报错
  {
    const h = boot();
    const g = h.g;
    var mds = ['01-01', '12-21', '02-04', '08-07'];
    for (var i = 0; i < mds.length; i++) {
      g.termFor = (function (md) { return function () { return g.termByMd(md); }; })(mds[i]);
      try { g.drawTermOrnament(1.2, 1, 84, 286); } catch (e) { assert(false, 'T5b drawTermOrnament ' + mds[i] + ' threw: ' + e.message); }
    }
    g.termFor = function () { return null; };
    try { g.drawTermOrnament(1.2, 1, 84, 286); } catch (e) { assert(false, 'T5b drawTermOrnament null tm threw: ' + e.message); }
    assert(h.errs() === 0, 'T5b drawTermOrnament direct calls errs=0');
  }
  // 5c 源码：drawTermOrnament 在 drawHomeSceneCard 里 drawHomeMushroom 之前调用
  var iOrd = srcText.indexOf('drawTermOrnament(t, si, cardY, cardH);');
  var iMush = srcText.indexOf('drawHomeMushroom(t, si, slot, cap, moodState, idleAct, mx, my, ms, cardY');
  if (iMush < 0) iMush = srcText.indexOf('drawHomeMushroom(t, si, slot, cap, moodState, idleAct, mx, my, ms, card');
  assert(iOrd > 0 && iMush > iOrd, 'T5c drawTermOrnament called before drawHomeMushroom in drawHomeSceneCard');
  // drawTermOrnament 体内无 addHot
  var iDef = srcText.indexOf('function drawTermOrnament(');
  var iNext = srcText.indexOf('function drawHomeSceneCard(', iDef);
  var body = srcText.slice(iDef, iNext);
  assert(body.length > 100 && body.indexOf('addHot') < 0, 'T5c drawTermOrnament registers no hotspot');
  // drawShareCard / drawHomeMushroom 不调 drawTermOrnament
  var iDS = srcText.indexOf('function drawShareCard(');
  var iDSend = srcText.indexOf('function autoShareCard(');
  assert(srcText.slice(iDS, iDSend).indexOf('drawTermOrnament') < 0, 'T5c drawShareCard does not call drawTermOrnament');
}

// ---------- 6. 契约：晒 39 / termcard 分享基线 / snapshot 无新字段 / state 无新 key / 新增代码无现代语法+无随机 ----------
{
  const h = boot();
  const g = h.g;
  var mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    var count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T6 share sheet opts count 40, got ' + count);
  } else assert(false, 'T6 groups array not found');
  // termcard QR 基线
  var tm = g.termByMd('12-21');
  var qrq = g.qrShareQuery('termcard', { md: tm.md, cap: 'red', wish: '冬至快乐' }, g.shareQuery('termcard', { md: tm.md, cap: 'red', wish: '冬至快乐' }));
  var enc = g.qrEncode(qrq);
  assert(enc && enc.version <= 5, 'T6 termcard QR version <=5, got ' + (enc && enc.version));
  assert(Buffer.byteLength(qrq, 'utf8') <= 96, 'T6 termcard QR query <=96 bytes, got ' + Buffer.byteLength(qrq, 'utf8'));
  // shareCardSpec termcard 仍有 tag/title
  var spec = g.shareCardSpec('termcard', { md: tm.md, cap: 'red', wish: '冬至快乐' });
  assert(spec && spec.tag && spec.title, 'T6 shareCardSpec termcard intact');
  assert(g.shareTitle('termcard', { md: tm.md }) && g.shareTitle('termcard', { md: tm.md }).indexOf(tm.name) >= 0, 'T6 shareTitle termcard intact');
  // todaySnapshot 不含 termCompany/ornament
  var snap = g.todaySnapshot();
  var sj = JSON.stringify(snap);
  assert(sj.indexOf('termCompany') < 0 && sj.indexOf('ornament') < 0 && sj.indexOf('termOrnament') < 0, 'T6 todaySnapshot no new fields');
  // state 无新增 key：默认 state 里不含 company/ornament/term 相关新键
  var sk = Object.keys(g.state).filter(function (k) { return /company|ornament|termComp/i.test(k); });
  assert(sk.length === 0, 'T6 no new state keys for term company: ' + sk.join(','));
  // 新增代码段无 let/const/=>/Math.random
  // 拆分后 seg1 的表段在 src/data.js，seg2/seg3 的函数段在 game.js。
  var seg1 = _dataJs.slice(_dataJs.indexOf('var TERM_COMPANY_LINES ='), _dataJs.indexOf('var VISIT_MSGS ='));
  var seg2 = src.slice(src.indexOf('function termCompanyLine('), src.indexOf('function hasTermStamp('));
  var seg3 = src.slice(src.indexOf('function drawTermOrnament('), src.indexOf('function drawHomeSceneCard('));
  [seg1, seg2, seg3].forEach(function (seg, idx) {
    assert(seg.length > 20, 'T6 seg' + idx + ' found');
    assert(seg.indexOf('let ') < 0 && seg.indexOf('const ') < 0, 'T6 seg' + idx + ' no let/const');
    assert(seg.indexOf('=>') < 0, 'T6 seg' + idx + ' no arrow');
    assert(seg.indexOf('Math.random') < 0, 'T6 seg' + idx + ' no Math.random');
    assert(seg.indexOf('`') < 0, 'T6 seg' + idx + ' no template literal');
  });
  // 新代码不写 state.* / 不改 ui 字段
  var segAll = seg1 + seg2 + seg3;
  assert(segAll.indexOf('state.') < 0 && segAll.indexOf('ui.') < 0, 'T6 new code does not touch state./ui.');
  // 无新分享 kind
  assert(srcText.indexOf("kind === 'termCompany'") < 0 && srcText.indexOf("kind === 'termOrnament'") < 0, 'T6 no new share kind');
}

// ---------- 7. 200 帧首页跨时段 + 面板穿插 errs=0（stub 节气日） ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.state.owned = [{ cap: 'red', day: g.todayKey() }]; g.state.active = 'red';
  g.termFor = function () { return g.termByMd('12-21'); };
  g.ui.tab = 'home'; g.ui.slotOverride = -1;
  for (var i = 0; i < 200; i++) { g.anim.t += 0.5; h.stepFrame(); }
  assert(h.errs() === 0, 'T7 200 frames home errs=0, got ' + h.errs());
  var panels = ['shop', 'night', 'diary', 'settings', 'zen', 'termcard'];
  for (var p = 0; p < panels.length; p++) {
    g.closeOtherPanels();
    g.ui.tab = 'home'; g.ui.panel = panels[p];
    for (var k = 0; k < 5; k++) { g.anim.t += 0.5; h.stepFrame(); }
    assert(h.errs() === 0, 'T7 panel ' + panels[p] + ' errs=0, got ' + h.errs());
  }
  g.closeOtherPanels();
  // 四个时段 si 0/2/5/7 各渲染
  for (var si = 0; si < 8; si++) {
    g.ui.slotOverride = si; g.anim.t += 1.3; h.stepFrame();
    assert(h.errs() === 0, 'T7 slot ' + si + ' term day errs=0');
  }
}

if (bad) { console.log('ROUND41 FAILURES: ' + bad); process.exit(2); }
console.log('ROUND41 TESTS OK');
