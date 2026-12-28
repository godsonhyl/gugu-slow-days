// Round-37: 随机路过奇遇（chance encounters）回归
// 断言：ENCOUNTERS 表 / 常量 / ui.encounterState 字段 / drawHomeEncounter 调用位置 /
//       确定性派生（同天同时段同 beat 决定冒不冒/冒哪只/从哪侧）/ 生命推进到 0 清空 /
//       仅首页无面板时出现（面板开冻结不冒）/ 月份季节过滤 / 不泄漏分享卡+todaySnapshot /
//       无热点 / 长渲染无错 / 晒一晒 groups 仍 40 / 无新分享 kind / ES5 审计。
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
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => {} };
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
  const tempCalls = [];
  const shareCalls = [];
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

// ---------- 1. 表 / 常量 ----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.ENCOUNTERS) && g.ENCOUNTERS.length === 6, 'T1 ENCOUNTERS len 6, got ' + (g.ENCOUNTERS && g.ENCOUNTERS.length));
  for (var i = 0; i < g.ENCOUNTERS.length; i++) {
    var e = g.ENCOUNTERS[i];
    assert(typeof e.k === 'string' && typeof e.name === 'string' && Array.isArray(e.slots) && Array.isArray(e.seasons) && typeof e.line === 'string', 'T1 entry ' + i + ' has k/name/slots/seasons/line');
  }
  assert(g.ENCOUNTER_INTERVAL === 30, 'T1 ENCOUNTER_INTERVAL 30, got ' + g.ENCOUNTER_INTERVAL);
  assert(g.ENCOUNTER_LIFE === 12, 'T1 ENCOUNTER_LIFE 12, got ' + g.ENCOUNTER_LIFE);
}

// ---------- 2. ui.encounterState 字段 ----------
{
  const h = boot();
  const g = h.g;
  assert(g.ui.encounterState === null, 'T2 encounterState init null, got ' + g.ui.encounterState);
}

// ---------- 3. drawHomeEncounter 是函数 + 调用位置在 drawHomeAwaitNote 之后 ----------
{
  assert(typeof boot().g.drawHomeEncounter === 'function', 'T3 drawHomeEncounter is a function');
  // 调用必须在 drawHomeAwaitNote 之后（drawHomeMushroom 末尾段）
  const idxAwait = srcText.indexOf('drawHomeAwaitNote(t, mx, my, ms, cardY);');
  const idxEnc = srcText.indexOf('drawHomeEncounter(t, si, cardY);');
  assert(idxAwait > 0 && idxEnc > idxAwait, 'T3 encounter called after awaitNote, await=' + idxAwait + ' enc=' + idxEnc);
  // drawHomeEncounter 定义在 drawHomeAwaitNote 定义之后
  const defAwait = srcText.indexOf('function drawHomeAwaitNote(');
  const defEnc = srcText.indexOf('function drawHomeEncounter(');
  assert(defEnc > defAwait, 'T3 encounter defined after awaitNote def');
}

// ---------- 4. 确定性：同天同时段同 beat 决定冒不冒 / 冒哪只 / 从哪侧 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  var now = new Date();
  var mon = now.getMonth() + 1;
  var td = g.todayKey();
  // 在所有 si 里找一个「当月能冒」的组合（确保今天真有匹配；今天若无任何匹配则跑空断言）
  var si = -1, beat = -1, chosen = null, h0 = -1;
  for (var s = 0; s < 8 && si < 0; s++) {
    for (var b = 0; b < 40; b++) {
      var hh = g.hashStr(td + '|encounter|' + s + '|' + b);
      if ((hh % 3) < 2) {
        var matches = [];
        for (var i = 0; i < g.ENCOUNTERS.length; i++) {
          var e = g.ENCOUNTERS[i];
          if (e.slots.indexOf(s) >= 0 && e.seasons.indexOf(mon) >= 0) matches.push(e);
        }
        if (matches.length) { si = s; beat = b; chosen = matches[hh % matches.length]; h0 = hh; break; }
      }
    }
  }
  assert(si >= 0, 'T4 found a spawning (si,beat) for mon=' + mon + ' (some months have no encounter at all — rerun any month with a match)');
  if (si >= 0) {
    g.ui.slotOverride = si;
    g.anim.t = beat * g.ENCOUNTER_INTERVAL + 0.01;
    h.stepFrame(); // 触发一次 drawHome → drawHomeEncounter
    var es = g.ui.encounterState;
    assert(es && es.kind === chosen.k, 'T4 spawned kind matches deterministic pick, got ' + (es && es.kind) + ' want ' + chosen.k);
    var edge = g.hashStr(td + '|encounter|' + si + '|' + beat + '|edge') % 2;
    var expectX = edge === 0 ? 24 : 351;
    assert(es && Math.abs(es.x - expectX) < 1, 'T4 edge start x edge=' + edge + ' x=' + (es && es.x) + ' expect=' + expectX);
    // 第二次同样输入 → 同样结果（确定性）：新 boot 重放同 beat，kind 与起始 x 一致
    const h2 = boot(); const g2 = h2.g;
    g2.closeOtherPanels(); g2.ui.tab = 'home'; g2.ui.slotOverride = si;
    g2.anim.t = beat * g2.ENCOUNTER_INTERVAL + 0.01;
    h2.stepFrame();
    var es2 = g2.ui.encounterState;
    assert(es2 && es2.kind === chosen.k && Math.abs(es2.x - expectX) < 1, 'T4 deterministic across boots: ' + (es2 && es2.kind) + '/' + (es2 && es2.x));
  }
}

// ---------- 5. 生命周期：漂移 + 到 0 清空 + 新 beat 可再冒 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  var now = new Date();
  var mon = now.getMonth() + 1;
  var td = g.todayKey();
  // 扫所有 si 找一个能冒的 beat
  var si = -1, beat = -1, chosen = null;
  for (var s = 0; s < 8 && si < 0; s++) {
    for (var b = 0; b < 40; b++) {
      var hh = g.hashStr(td + '|encounter|' + s + '|' + b);
      if ((hh % 3) < 2) {
        var matches = [];
        for (var i = 0; i < g.ENCOUNTERS.length; i++) {
          if (g.ENCOUNTERS[i].slots.indexOf(s) >= 0 && g.ENCOUNTERS[i].seasons.indexOf(mon) >= 0) matches.push(g.ENCOUNTERS[i]);
        }
        if (matches.length) { si = s; beat = b; chosen = matches[hh % matches.length]; break; }
      }
    }
  }
  if (si >= 0) {
    g.ui.slotOverride = si;
    g.anim.t = beat * g.ENCOUNTER_INTERVAL + 0.01;
    h.stepFrame();
    var es = g.ui.encounterState;
    assert(es, 'T5 spawned at si=' + si + ' beat=' + beat);
    var x0 = es.x, y0 = es.y;
    // 推进 ~1 秒：用 <0.1 的小步多次 stepFrame（dt 被 clamp 到 0.1，每帧只减 0.1）
    for (var k = 0; k < 20; k++) { g.anim.t += 0.05; h.stepFrame(); }
    var es2 = g.ui.encounterState;
    assert(es2, 'T5 still alive after ~1s');
    assert(Math.abs(es2.x - x0) > 1 || Math.abs(es2.y - y0) > 1, 'T5 drifted (x ' + x0 + '→' + es2.x + ', y ' + y0 + '→' + es2.y + ')');
    assert(Math.abs(es2.t - (g.ENCOUNTER_LIFE - 1)) < 0.25, 'T5 life decremented ~1s, got ' + es2.t);
    // 推进超过剩余生命 → 清空（每帧 0.05，需 ~240 帧清 12s；用 0.09/帧 ≈ 134 帧）
    for (var k2 = 0; k2 < 150 && g.ui.encounterState; k2++) { g.anim.t += 0.09; h.stepFrame(); }
    assert(g.ui.encounterState === null, 'T5 cleared after life elapsed, got ' + g.ui.encounterState);
    // 找下一个能冒的 beat → 再冒
    var beat2 = -1;
    for (var b2 = beat + 1; b2 < beat + 40; b2++) {
      var hh2 = g.hashStr(td + '|encounter|' + si + '|' + b2);
      if ((hh2 % 3) < 2) {
        var m2 = [];
        for (var j = 0; j < g.ENCOUNTERS.length; j++) {
          if (g.ENCOUNTERS[j].slots.indexOf(si) >= 0 && g.ENCOUNTERS[j].seasons.indexOf(mon) >= 0) m2.push(g.ENCOUNTERS[j]);
        }
        if (m2.length) { beat2 = b2; break; }
      }
    }
    if (beat2 > 0) {
      g.anim.t = beat2 * g.ENCOUNTER_INTERVAL + 0.01;
      h.stepFrame();
      assert(g.ui.encounterState !== null, 'T5 a later beat can spawn again');
    }
  } else {
    assert(true, 'T5 (no matching beat this month — skipped)');
  }
}

// ---------- 6. 首页门：面板开时不冒 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  var now = new Date();
  var mon = now.getMonth() + 1;
  var td = g.todayKey();
  var si = -1, beat = -1;
  for (var s = 0; s < 8 && si < 0; s++) {
    for (var b = 0; b < 40; b++) {
      var hh = g.hashStr(td + '|encounter|' + s + '|' + b);
      if ((hh % 3) < 2) {
        var matches = [];
        for (var i = 0; i < g.ENCOUNTERS.length; i++) {
          if (g.ENCOUNTERS[i].slots.indexOf(s) >= 0 && g.ENCOUNTERS[i].seasons.indexOf(mon) >= 0) matches.push(g.ENCOUNTERS[i]);
        }
        if (matches.length) { si = s; beat = b; break; }
      }
    }
  }
  if (si >= 0) {
    g.ui.slotOverride = si;
    g.ui.panel = 'shop';
    g.anim.t = beat * g.ENCOUNTER_INTERVAL + 0.01;
    h.stepFrame();
    assert(g.ui.encounterState === null, 'T6 no spawn while panel open, got ' + g.ui.encounterState);
    g.closeOtherPanels();
    g.anim.t = beat * g.ENCOUNTER_INTERVAL + 0.01;
    h.stepFrame();
    assert(g.ui.encounterState !== null, 'T6 spawns after panel closed');
  } else {
    assert(true, 'T6 (no matching beat this month — skipped)');
  }
}

// ---------- 7. 月份季节过滤 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  // 找一个 si，当真实月份下没有任何生灵匹配 → 推多 beat 不应冒
  var now = new Date();
  var mon = now.getMonth() + 1;
  var emptySi = -1;
  for (var si = 0; si < 8; si++) {
    var any = false;
    for (var i = 0; i < g.ENCOUNTERS.length; i++) {
      if (g.ENCOUNTERS[i].slots.indexOf(si) >= 0 && g.ENCOUNTERS[i].seasons.indexOf(mon) >= 0) { any = true; break; }
    }
    if (!any) { emptySi = si; break; }
  }
  assert(emptySi >= 0, 'T7 found an si with no encounter this month (mon=' + mon + ')');
  if (emptySi >= 0) {
    g.ui.slotOverride = emptySi;
    var spawned = false;
    for (var b = 0; b < 8; b++) {
      g.anim.t = b * g.ENCOUNTER_INTERVAL + 0.01;
      h.stepFrame();
      if (g.ui.encounterState) { spawned = true; break; }
    }
    assert(!spawned, 'T7 no spawn for unmatched si=' + emptySi + ' across 8 beats (mon=' + mon + ' has no encounter for this slot)');
  }
}

// ---------- 8. 不泄漏分享卡 + todaySnapshot ----------
{
  const h = boot();
  const g = h.g;
  g.state.deco = []; g.state.decoOwned = [];
  g.doShare('daily');
  assert(h.tempCalls.length >= 1 && h.tempCalls[0].width === 500, 'T8 daily share card 500 wide, got ' + (h.tempCalls[0] && h.tempCalls[0].width));
  // drawShareCard 不调用 drawHomeEncounter（搜源码：drawHomeEncounter 只应出现在 drawHomeMushroom 末尾的调用 + 定义）
  const calls = (srcText.match(/drawHomeEncounter\(/g) || []).length;
  assert(calls === 2, 'T8 drawHomeEncounter referenced exactly twice (def + call), got ' + calls);
  // drawShareCard 函数体内不含 drawHomeEncounter
  const dsIdx = srcText.indexOf('function drawShareCard(');
  const dsEnd = srcText.indexOf('function autoShareCard(');
  const dsBody = srcText.slice(dsIdx, dsEnd);
  assert(dsBody.indexOf('drawHomeEncounter') < 0, 'T8 drawShareCard does not call drawHomeEncounter');
  // todaySnapshot 不含 encounter
  const snap = g.todaySnapshot();
  assert(JSON.stringify(snap).indexOf('encounter') < 0, 'T8 todaySnapshot has no encounter field');
}

// ---------- 9. 无热点 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  var now = new Date();
  var mon = now.getMonth() + 1;
  var td = g.todayKey();
  var si = -1, beat = -1;
  for (var s = 0; s < 8 && si < 0; s++) {
    for (var b = 0; b < 40; b++) {
      var hh = g.hashStr(td + '|encounter|' + s + '|' + b);
      if ((hh % 3) < 2) {
        var matches = [];
        for (var i = 0; i < g.ENCOUNTERS.length; i++) {
          if (g.ENCOUNTERS[i].slots.indexOf(s) >= 0 && g.ENCOUNTERS[i].seasons.indexOf(mon) >= 0) matches.push(g.ENCOUNTERS[i]);
        }
        if (matches.length) { si = s; beat = b; break; }
      }
    }
  }
  if (si >= 0) {
    g.ui.slotOverride = si;
    g.anim.t = beat * g.ENCOUNTER_INTERVAL + 0.01;
    h.stepFrame();
    var es = g.ui.encounterState;
    if (es) {
      var hs = g.hotspots || [];
      var leak = false;
      for (var i = 0; i < hs.length; i++) {
        if (Math.abs(hs[i].x - es.x) < 8 && Math.abs(hs[i].y - es.y) < 8) { leak = true; break; }
      }
      assert(!leak, 'T9 no hotspot at encounter pos');
    }
  } else {
    assert(true, 'T9 (no matching beat this month — skipped)');
  }
}

// ---------- 10. 长渲染无错（含面板态）----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  // 推 200 帧，跨多个 encounter beat
  for (var i = 0; i < 200; i++) { g.anim.t += 0.5; h.stepFrame(); }
  assert(h.errs() === 0, 'T10 200 frames home errs=0, got ' + h.errs());
  // 开各种面板各渲染若干帧
  var panels = ['shop', 'night', 'diary', 'settings', 'energy', 'zen'];
  for (var p = 0; p < panels.length; p++) {
    g.closeOtherPanels();
    g.ui.panel = panels[p];
    for (var k = 0; k < 10; k++) { g.anim.t += 0.5; h.stepFrame(); }
    assert(h.errs() === 0, 'T10 panel ' + panels[p] + ' render errs=0, got ' + h.errs());
  }
  g.closeOtherPanels();
}

// ---------- 11. 晒一晒 groups 仍 40 + 无新分享 kind ----------
{
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T11 share sheet opts count 40, got ' + count);
  } else {
    assert(false, 'T11 could not find groups array');
  }
  // encounter 不进 shareTitle/shareCardSpec/handledKeyFor
  assert(srcText.indexOf("'encounter'") < 0 && srcText.indexOf('shareCardSpec(\'encounter') < 0, 'T11 no encounter share kind');
}

// ---------- 12. ES5 ----------
{
  // es5 audit 脚本由 runall 调；这里只确认源码无 let/const/=>/模板字符串出现在新代码区
  // 拆分后 ENCOUNTERS 表在 src/data.js，drawHomeEncounter 函数在 game.js；段由两块拼成。
  var dSeg = _dataJs.slice(_dataJs.indexOf('var ENCOUNTERS ='), _dataJs.indexOf('var ZEN_BG'));
  var gjSeg = src.slice(src.indexOf('function drawHomeEncounter('), src.indexOf('function buddyTogetherMode('));
  const seg = dSeg + '\n' + gjSeg;
  assert(seg.length > 400, 'T12 new code segment located');
  assert(seg.indexOf('let ') < 0 && seg.indexOf('const ') < 0, 'T12 no let/const in new code');
  assert(seg.indexOf('=>') < 0, 'T12 no arrow in new code');
}

if (bad) { console.log('ROUND37 FAILURES: ' + bad); process.exit(2); }
console.log('ROUND37 TESTS OK');
