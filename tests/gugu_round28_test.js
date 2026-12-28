// Round-28: 那年今日（每天落一枚小快照，满 30/100/365 天翻回那天）回归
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
function assert(cond, msg) {
  if (!cond) { bad++; console.log('FAIL:', msg); }
}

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
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
      getStorageSync: (k) => store[k],
      setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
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
  injectRequire(g, ROOT); vm.runInNewContext(srcText, g, { filename: 'game.js' });
  function stepFrame() { if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); } }
  return { g, stepFrame, errs: () => errs, shareCalls, tempCalls, store };
}

// ---------- 1. LASTYEAR_LINES 表齐全，每句 ≤20 字 ----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.LASTYEAR_LINES) && g.LASTYEAR_LINES.length >= 4, 'T1 LASTYEAR_LINES has >=4 lines, got ' + (g.LASTYEAR_LINES && g.LASTYEAR_LINES.length));
  for (let i = 0; i < g.LASTYEAR_LINES.length; i++) {
    const n = String(g.LASTYEAR_LINES[i]).length;
    assert(n > 0 && n <= 20, 'T1 line ' + i + ' len<=20, got ' + n + ' "' + g.LASTYEAR_LINES[i] + '"');
  }
  // pushSnap 帮助函数存在
  assert(typeof g.pushSnap === 'function', 'T1 pushSnap is a function');
  assert(typeof g.lastYearSnap === 'function', 'T1 lastYearSnap is a function');
  assert(typeof g.openLastYearPanel === 'function', 'T1 openLastYearPanel is a function');
  assert(typeof g.drawLastYearPanel === 'function', 'T1 drawLastYearPanel is a function');
  // state.daySnaps 默认空数组
  assert(Array.isArray(g.state.daySnaps) && g.state.daySnaps.length === 0, 'T1 state.daySnaps default empty array');
}

// ---------- 2. pushSnap：去重 / 升序 / 上限 366 ----------
{
  const h = boot();
  const g = h.g;
  let s = [];
  s = g.pushSnap(s, { d: '2026-12-28', c: 'red', n: 3 });
  assert(s.length === 1 && s[0].d === '2026-12-28' && s[0].c === 'red' && s[0].n === 3, 'T2 first push');
  // 同 d 覆盖
  s = g.pushSnap(s, { d: '2026-12-28', c: 'blue', n: 5 });
  assert(s.length === 1 && s[0].c === 'blue' && s[0].n === 5, 'T2 same d overwrites, got ' + JSON.stringify(s));
  // 升序
  s = g.pushSnap(s, { d: '2026-12-20', c: 'red', n: 1 });
  assert(s.length === 2 && s[0].d === '2026-12-20' && s[1].d === '2026-12-28', 'T2 ascending sort');
  // 非数组兜底
  const s2 = g.pushSnap('junk', { d: '2026-01-01', c: 'blue', n: 0 });
  assert(Array.isArray(s2) && s2.length === 1 && s2[0].d === '2026-01-01', 'T2 non-array falls back');
  // 坏 row 跳过
  const s3 = g.pushSnap([], { d: '', c: 'blue', n: 0 });
  assert(Array.isArray(s3) && s3.length === 0, 'T2 bad row skipped');
  // 上限 366：生成 400 个真正唯一的日期（用序号编码成日期）
  let big2 = [];
  for (let i = 0; i < 400; i++) {
    // 把 i 编码为 2020-01-01 起的第 i 天
    const yy = 2020 + Math.floor(i / 96);
    const rem = i % 96;
    const mo = Math.floor(rem / 8) + 1; const moS = mo < 10 ? '0' + mo : '' + mo;
    const da = (rem % 8) * 3 + 1 + (Math.floor(i / 96) % 3); const daS = da < 10 ? '0' + da : '' + da;
    big2 = g.pushSnap(big2, { d: yy + '-' + moS + '-' + daS, c: 'blue', n: i });
  }
  assert(big2.length === 366, 'T2 capped at 366, got ' + big2.length);
  assert(big2[0].d < big2[365].d, 'T2 oldest dropped (ascending preserved)');
}

// ---------- 3. dailyRefresh 把上一个打开日收进快照流 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  const yesterday = g.addDays(today, -1);
  g.state.owned = [{ cap: 'red', day: yesterday }];
  g.state.active = 'red';
  g.state.tips = {};
  g.state.lastOpen = yesterday;
  g.state.dayMarks = {};
  g.state.dayMarks[yesterday] = { c: 'red', e: 0, n: 7 };
  g.milestoneQueue.length = 0;
  g.dailyRefresh();
  assert(Array.isArray(g.state.daySnaps) && g.state.daySnaps.length === 1, 'T3 daySnaps pushed prevOpen, got ' + JSON.stringify(g.state.daySnaps));
  assert(g.state.daySnaps[0].d === yesterday, 'T3 snap.d = yesterday');
  assert(g.state.daySnaps[0].c === 'red', 'T3 snap.c from dayMarks.c');
  assert(g.state.daySnaps[0].n === 7, 'T3 snap.n from dayMarks.n');
  // 没 dayMarks 时兜底
  g.state.lastOpen = g.addDays(today, -2);
  g.state.dayMarks = {};
  g.dailyRefresh();
  const snap2 = g.state.daySnaps.find(x => x.d === g.addDays(today, -2));
  assert(snap2 && snap2.c === 'red' && snap2.n === 0, 'T3 missing dayMarks falls back active+0, got ' + JSON.stringify(snap2));
}

// ---------- 4. lastYearSnap 档位 30/100/365 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  // 空 → null
  g.state.daySnaps = [];
  assert(g.lastYearSnap() === null, 'T4 empty daySnaps -> null');
  // 30 天前命中
  const d30 = g.addDays(today, -30);
  g.state.daySnaps = [{ d: d30, c: 'red', n: 12 }];
  let snap = g.lastYearSnap();
  assert(snap && snap.row && snap.row.d === d30 && snap.gap === 30 && snap.tier === 30, 'T4 30-day tier hit, got ' + JSON.stringify(snap));
  // 100 天前命中
  const d100 = g.addDays(today, -100);
  g.state.daySnaps = [{ d: d100, c: 'blue', n: 3 }];
  snap = g.lastYearSnap();
  assert(snap && snap.row.d === d100 && snap.gap === 100 && snap.tier === 100, 'T4 100-day tier hit');
  // 365 天前命中
  const d365 = g.addDays(today, -365);
  g.state.daySnaps = [{ d: d365, c: 'green', n: 0 }];
  snap = g.lastYearSnap();
  assert(snap && snap.row.d === d365 && snap.gap === 365 && snap.tier === 365, 'T4 365-day tier hit');
  // 都不命中 → null
  g.state.daySnaps = [{ d: g.addDays(today, -50), c: 'red', n: 1 }];
  assert(g.lastYearSnap() === null, 'T4 no tier match -> null');
  // 365 优先于 30（两个都在）
  g.state.daySnaps = [{ d: d30, c: 'red', n: 1 }, { d: d365, c: 'blue', n: 2 }];
  snap = g.lastYearSnap();
  assert(snap && snap.tier === 365, 'T4 prefers 365 over 30');
}

// ---------- 5. openLastYearPanel / drawLastYearPanel 渲染 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  // 有快照
  g.state.daySnaps = [{ d: g.addDays(today, -30), c: 'red', n: 5 }];
  g.closeOtherPanels();
  g.openLastYearPanel();
  assert(g.ui.panel === 'lastYear', 'T5 openLastYearPanel sets panel=lastYear, got ' + g.ui.panel);
  h.stepFrame();
  assert(h.errs() === 0, 'T5 lastYear panel with snap renders without error');
  g.closeOtherPanels();
  assert(g.ui.panel === '', 'T5 closeOtherPanels clears');
  // 无快照
  g.state.daySnaps = [];
  g.openLastYearPanel();
  h.stepFrame();
  assert(h.errs() === 0, 'T5 lastYear panel no snap renders without error');
  g.closeOtherPanels();
}

// ---------- 6. drawReportPanel 含 那年今日 按钮、render 无错 ----------
{
  const h = boot();
  const g = h.g;
  g.state.owned = [{ cap: 'red', day: g.todayKey() }];
  g.state.active = 'red';
  g.closeOtherPanels();
  g.openReport();
  assert(g.ui.panel === 'report', 'T6 openReport sets panel=report');
  h.stepFrame();
  assert(h.errs() === 0, 'T6 report panel renders without error');
  // 找那年今日按钮（x=30, w=96, y=btnY+38, h=28）
  const btn = (g.hotspots || []).find(x => x.x === 30 && x.w === 96 && x.h === 28);
  assert(!!btn, 'T6 那年今日 button present in report panel');
  if (btn) {
    btn.fn();
    assert(g.ui.panel === 'lastYear', 'T6 那年今日 button opens lastYear panel, got ' + g.ui.panel);
  }
}

// ---------- 7. doShare('milestone', { n: gap, ly: 1 }) 分享卡 + title/tag + QR ≤96 ----------
{
  const h = boot();
  const g = h.g;
  g.state.owned = [{ cap: 'red', day: g.todayKey() }];
  g.state.active = 'red';
  g.state.daySnaps = [{ d: g.addDays(g.todayKey(), -30), c: 'red', n: 5 }];
  h.tempCalls.length = 0; h.shareCalls.length = 0;
  g.doShare('milestone', { n: 30, ly: 1 });
  assert(h.shareCalls.length === 1, 'T7 doShare called once');
  const s = h.shareCalls[0];
  assert(s.query.indexOf('scene=milestone') === 0, 'T7 share query scene=milestone, got ' + s.query);
  assert(s.query.indexOf('n=30') >= 0, 'T7 share query n=30');
  assert(s.query.indexOf('ly=1') >= 0, 'T7 share query ly=1');
  assert(s.title.indexOf('30') >= 0 && s.title.indexOf('天前') >= 0, 'T7 share title: ' + s.title);
  assert(h.tempCalls.length === 1 && h.tempCalls[0].width === 500, 'T7 auto share card 500x400');
  const spec = g.shareCardSpec('milestone', { n: 30, ly: 1 });
  assert(spec && spec.tag === '那年今日', 'T7 shareCardSpec tag, got ' + (spec && spec.tag));
  // QR ≤96
  const qrq = g.qrShareQuery('milestone', { n: 30, ly: 1 }, g.shareQuery('milestone', { n: 30, ly: 1 }));
  assert(typeof qrq === 'string' && qrq.length <= 96, 'T7 qr payload <=96, got ' + qrq.length + ' ' + qrq);
  const enc = g.qrEncode(qrq);
  assert(enc && enc.version <= 5, 'T7 qr version <= 5, got ' + (enc && enc.version));
  // 普通 milestone（无 ly）仍走原纪念日分支
  const spec2 = g.shareCardSpec('milestone', { n: 100 });
  assert(spec2 && spec2.tag === '纪念日', 'T7 plain milestone still 纪念日 tag, got ' + (spec2 && spec2.tag));
}

// ---------- 8. 归一化：坏存档不崩、清理脏元素、去重排序、上限 366 ----------
{
  const store = {};
  const h0 = boot({ store });
  const g0 = h0.g;
  // 塞一堆坏元素 + 重复 d + 坏类型
  g0.state.daySnaps = [
    { d: '2026-12-28', c: 'red', n: 3 },
    'garbage',
    null,
    { d: 'bad-date', c: 'red', n: 1 },
    { d: '2026-12-28', c: 'blue', n: 5 },  // 重复 d，应被去重保留第一个
    { d: '2026-12-01', c: 123, n: -1 },     // c/n 坏值兜底
    { d: '2026-11-15', c: 'green', n: 2 }
  ];
  g0.save();
  const h = boot({ store: h0.store });
  const g = h.g;
  assert(h.errs() === 0, 'T8 garbage load no error');
  assert(Array.isArray(g.state.daySnaps), 'T8 daySnaps is array');
  // 坏 date 元素被过滤
  const ds = g.state.daySnaps;
  assert(ds.every(x => /^\d{4}-\d{2}-\d{2}$/.test(x.d)), 'T8 all d are YYYY-MM-DD');
  // 重复 d 去重
  const dups = ds.filter(x => x.d === '2026-12-28');
  assert(dups.length === 1, 'T8 dup d deduped, got ' + dups.length);
  // 升序
  let sorted = true;
  for (let i = 1; i < ds.length; i++) if (ds[i - 1].d > ds[i].d) sorted = false;
  assert(sorted, 'T8 ascending order');
  // c/n 兜底
  const badC = ds.find(x => x.d === '2026-12-01');
  assert(badC && badC.c === 'blue' && badC.n === 0, 'T8 bad c/n falls back, got ' + JSON.stringify(badC));
  // 非数组兜底
  const store2 = {};
  const h2a = boot({ store: store2 });
  h2a.g.state.daySnaps = 'not-array';
  h2a.g.save();
  const h2 = boot({ store: h2a.store });
  assert(Array.isArray(h2.g.state.daySnaps), 'T8 non-array daySnaps normalized to array');
}

// ---------- 9. 晒一晒 groups 仍 40 条 ----------
{
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T9 share sheet opts count 40, got ' + count);
  }
}

// ---------- 10. handledKeyFor 含 ly 字段（同 n 不同 ly 视为不同分享） ----------
{
  assert(srcText.indexOf("q.ly || ''") >= 0, 'T10 handledKeyFor includes q.ly');
}

console.log(bad ? 'ROUND28 TESTS FAILED ' + bad : 'ROUND28 TESTS OK');
process.exit(bad ? 2 : 0);
