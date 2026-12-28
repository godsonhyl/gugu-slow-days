// Round-33: 发呆模式（和小菇一起慢慢呼吸）回归
// 断言：zenPhaseR/zenPhaseLabel 四段线性 / openZenPanel+zenStart / drawZenPanel 渲染无错 /
//       文案四段切换 / 退出 / 时光轴发呆 chip 热点与 missed/日记 chip 不重叠 /
//       晚安卡角标 / 收益恒等（coins/petCount 不变）/ 晒一晒 groups 仍 40 / walk/touch/bubble 回归 / 不泄漏
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const srcText = src;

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

function tapAt(h, x, y) {
  // hotspots 在逻辑坐标（已减 TOP）；客户端坐标 clientY/K - TOP 才是逻辑坐标，
  // 所以要让 hit 命中 y_logical，应传 clientY = (y_logical + TOP) * K = y + TOP（K=1 在 mock）。
  const TOP = 44;
  h.fire(h.th.start, { touches: [{ clientX: x, clientY: y + TOP }] });
  h.fire(h.th.end, { changedTouches: [{ clientX: x, clientY: y + TOP }] });
}

// ---------- 1. zenPhaseR 四段线性（round 33 文档口径：吸 4s / 停 2s / 呼 4s / 停 2s）----------
{
  const h = boot();
  const g = h.g;
  assert(Math.abs(g.zenPhaseR(0) - 60) < 1e-9, 'T1 zenPhaseR(0)=60, got ' + g.zenPhaseR(0));
  // 吸气段 0..1/3（4s）：p=1/6（吸到 2s 中点）→ 60+40*(1/6*3)=80
  assert(Math.abs(g.zenPhaseR(1 / 6) - 80) < 1e-9, 'T1 zenPhaseR(1/6)=80 inhale mid, got ' + g.zenPhaseR(1 / 6));
  // 吸满 4s：p=1/3 → 100
  assert(Math.abs(g.zenPhaseR(1 / 3) - 100) < 1e-9, 'T1 zenPhaseR(1/3)=100 inhale end, got ' + g.zenPhaseR(1 / 3));
  // 第一段停 1/3..1/2（2s）保持 100
  assert(Math.abs(g.zenPhaseR(0.45) - 100) < 1e-9, 'T1 zenPhaseR(0.45)=100 hold1, got ' + g.zenPhaseR(0.45));
  // 呼气段 1/2..5/6（4s）：p=2/3（呼到 2s 中点）→ 100-40*((2/3-0.5)*3)=80
  assert(Math.abs(g.zenPhaseR(2 / 3) - 80) < 1e-9, 'T1 zenPhaseR(2/3)=80 exhale mid, got ' + g.zenPhaseR(2 / 3));
  // 呼完 4s：p=5/6 → 60
  assert(Math.abs(g.zenPhaseR(5 / 6) - 60) < 1e-9, 'T1 zenPhaseR(5/6)=60 exhale end, got ' + g.zenPhaseR(5 / 6));
  assert(Math.abs(g.zenPhaseR(0.9) - 60) < 1e-9, 'T1 zenPhaseR(0.9)=60 hold tail, got ' + g.zenPhaseR(0.9));
  assert(Math.abs(g.zenPhaseR(1) - 60) < 1e-9, 'T1 zenPhaseR(1)=60, got ' + g.zenPhaseR(1));
  assert(g.zenPhaseR(-0.5) === 60, 'T1 clamp p<0');
  assert(g.zenPhaseR(1.5) === 60, 'T1 clamp p>1');
  // 吸气段线性检查：p=1/12（吸到 1s）→ 60+40*(1/12*3)=70
  assert(Math.abs(g.zenPhaseR(1 / 12) - 70) < 1e-9, 'T1 inhale linear p=1/12=70, got ' + g.zenPhaseR(1 / 12));
  // 呼气段线性：p=1/2+1/12 → 100-40*(1/12*3)=90
  assert(Math.abs(g.zenPhaseR(1 / 2 + 1 / 12) - 90) < 1e-9, 'T1 exhale linear');
}

// ---------- 2. zenPhaseLabel 四段文案 ----------
{
  const h = boot();
  const g = h.g;
  assert(g.zenPhaseLabel(0) === '吸——', 'T2 label inhale, got ' + g.zenPhaseLabel(0));
  assert(g.zenPhaseLabel(0.3) === '吸——', 'T2 label inhale boundary, got ' + g.zenPhaseLabel(0.3));
  assert(g.zenPhaseLabel(0.4) === '停一停', 'T2 label hold1, got ' + g.zenPhaseLabel(0.4));
  assert(g.zenPhaseLabel(0.5) === '呼——', 'T2 label exhale, got ' + g.zenPhaseLabel(0.5));
  assert(g.zenPhaseLabel(0.8) === '呼——', 'T2 label exhale late, got ' + g.zenPhaseLabel(0.8));
  assert(g.zenPhaseLabel(0.9) === '就这样', 'T2 label hold2, got ' + g.zenPhaseLabel(0.9));
}

// ---------- 3. openZenPanel 打开面板 + zenStart 记录 ----------
{
  const h = boot();
  const g = h.g;
  assert(g.ui.tab === 'home', 'T3 initial tab home (got ' + g.ui.tab + ')');
  // 今天处跨年窗口时 boot 后可能弹出 milestone 卡，panel 可能是 'milestone'——先清掉再测
  g.closeOtherPanels();
  assert(g.ui.panel === '', 'T3 panel cleared (got ' + g.ui.panel + ')');
  g.openZenPanel();
  assert(g.ui.panel === 'zen', 'T3 panel=zen, got ' + g.ui.panel);
  assert(typeof g.ui.zenStart === 'number' && g.ui.zenStart > 0, 'T3 zenStart>0, got ' + g.ui.zenStart);
  // 收益恒等：coins/petCount 打开前后不变
  const c0 = g.state.coins, p0 = g.state.petCount;
  // 连续渲染多帧无 error
  for (let i = 0; i < 12; i++) h.stepFrame();
  assert(h.errs() === 0, 'T3 render 12 frames errs=0, got ' + h.errs());
  assert(g.ui.panel === 'zen', 'T3 still zen after render');
  g.ui.zenT = 5.5; // 手动设一值不影响（drawZenPanel 每帧重算）
  h.stepFrame();
  assert(Math.abs(g.ui.zenT - ((Date.now() - g.ui.zenStart) / 1000)) < 1.5, 'T3 zenT recomputed from Date.now delta, got ' + g.ui.zenT);
  assert(g.state.coins === c0 && g.state.petCount === p0, 'T3 earnings invariant coins=' + g.state.coins + '/' + c0 + ' pets=' + g.state.petCount + '/' + p0);
  // 关闭面板（closeOtherPanels 路径）
  g.closeOtherPanels();
  assert(g.ui.panel === '', 'T3 closeOtherPanels closes zen');
}

// ---------- 4. closeZenPanel 退出 + toast ----------
{
  const h = boot();
  const g = h.g;
  let toasts = 0;
  const origToast = g.showToast;
  // showToast 是全局函数，直接包一层不可行（vm 上下文），改为检查源码存在 toast 文案
  assert(srcText.indexOf('和你待的这一会儿，很好') > 0, 'T4 close toast line exists');
  g.openZenPanel();
  g.closeZenPanel();
  assert(g.ui.panel === '', 'T4 closeZenPanel closes panel');
}

// ---------- 5. drawZenPanel 文案四段切换（通过 zenPhaseLabel 在 draw 中的路由）----------
{
  const h = boot();
  const g = h.g;
  // 源码检查四段文案都在 drawZenPanel 内（引导字来自 zenPhaseLabel）
  assert(srcText.indexOf('zenPhaseLabel(phase)') > 0, 'T5 drawZenPanel uses zenPhaseLabel');
  assert(srcText.indexOf('吸——') > 0 && srcText.indexOf('停一停') > 0 && srcText.indexOf('呼——') > 0 && srcText.indexOf('就这样') > 0, 'T5 four labels present');
  // ZEN_BG 表覆盖 SLOTS 的 5 个 mKey
  var mkeys = ['sleepy', 'calm', 'curious', 'happy', 'excited'];
  for (var i = 0; i < mkeys.length; i++) assert(g.ZEN_BG[mkeys[i]], 'T5 ZEN_BG covers ' + mkeys[i]);
  assert(g.zenBgColor().indexOf('rgba(') === 0, 'T5 zenBgColor returns rgba');
}

// ---------- 6. 首页时光轴发呆 chip：热点存在、位置正确、和 missed/日记 chip 不重叠 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.ui.tab = 'home';
  h.stepFrame();
  const hs = (g.hotspots || []);
  // 找发呆 chip 热点（y 在 timeline 第二行区域；先定位 timeline ty）
  // 卡片布局：H=812-safeArea → 由既有套件知 cardY/cardH；不硬编码，按 w=104 h=18 找
  let zenChip = null, diaryChip = null, missedChip = null;
  for (var i = 0; i < hs.length; i++) {
    const hh = hs[i];
    if (hh.w === 104 && hh.h === 18 && hh.x < 100) zenChip = hh; // round46 加了同尺寸的「晒这一刻」chip(x=136)，发呆 chip x=28 在左
    if (hh.w === 95 && hh.h === 20) diaryChip = hh;
    if (hh.w === 98 && hh.h === 20) missedChip = hh;
  }
  assert(zenChip, 'T6 zen chip hotspot exists');
  assert(diaryChip, 'T6 diary chip hotspot exists');
  if (zenChip && diaryChip) {
    // 不同行就不会重叠：zen 在 ty+34（h18 → 区间 34..52），diary 在 ty+10（区间 10..30）
    assert(zenChip.y >= diaryChip.y + 20 - 1 || zenChip.x + zenChip.w <= diaryChip.x || zenChip.x >= diaryChip.x + diaryChip.w, 'T6 zen chip does not overlap diary chip');
    // y 精确落在第二行：diary.y 是 ty+10 → ty = diary.y-10；zen.y 应为 ty+34
    const ty = diaryChip.y - 10;
    assert(Math.abs(zenChip.y - (ty + 34)) <= 0.5, 'T6 zen chip y=ty+34, got ' + zenChip.y + ' vs ' + (ty + 34));
  }
  // 无 missed 时 missed chip 不存在（fresh boot 没有补录）
  if (!g.state.pendingMissed) assert(!missedChip, 'T6 no missed chip without pendingMissed');
  // 发呆 chip 不与 missed chip 重叠（若有）
  if (missedChip && zenChip) {
    assert(zenChip.y >= missedChip.y + 20 - 1 || zenChip.x + zenChip.w <= missedChip.x || zenChip.x >= missedChip.x + missedChip.w, 'T6 zen chip does not overlap missed chip');
  }
  // tap 发呆 chip → zen panel
  if (zenChip) {
    tapAt(h, zenChip.x + zenChip.w / 2, zenChip.y + zenChip.h / 2);
    assert(g.ui.panel === 'zen', 'T6 tap opens zen panel, got ' + g.ui.panel);
    g.closeOtherPanels();
  }
}

// ---------- 7. 晚安卡角标入口 ----------
{
  const h = boot();
  const g = h.g;
  g.closeOtherPanels();
  g.openNightPanel();
  assert(g.ui.panel === 'night', 'T7 night panel opens');
  h.stepFrame();
  assert(h.errs() === 0, 'T7 night panel renders');
  // 找角标热点：drawButton(54, cardY+64, 92, 18, ...) — 左上角 zen 角标；
  // round 34 在右上角又加了同尺寸 92×18「旧收藏」角标，须按 x 区分取左上角那个。
  const hs = (g.hotspots || []);
  let badge = null;
  for (var i = 0; i < hs.length; i++) if (hs[i].w === 92 && hs[i].h === 18 && hs[i].x <= 80) badge = hs[i];
  assert(badge, 'T7 night zen badge hotspot exists');
  if (badge) {
    tapAt(h, badge.x + badge.w / 2, badge.y + badge.h / 2);
    assert(g.ui.panel === 'zen', 'T7 badge tap opens zen, got ' + g.ui.panel);
  }
  g.closeOtherPanels();
}

// ---------- 8. 源码契约：不泄漏 / 晒一晒 39 / drawPanels 行 / frame 无新衰减块 ----------
{
  const h = boot();
  const g = h.g;
  // 晒一晒 groups 仍 40 条
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T8 share sheet 40 entries, got ' + count);
  }
  // drawPanels 有 zen 分发行
  assert(srcText.indexOf("ui.panel === 'zen') drawZenPanel(t);") > 0, 'T8 drawPanels dispatch line');
  // ui 对象有 zenStart/zenT
  assert(srcText.indexOf('zenStart: 0,') > 0 && srcText.indexOf('zenT: 0') > 0, 'T8 ui fields zenStart/zenT');
  // 不进 todaySnapshot：搜快照组装处不含 zen
  const snapSrc = srcText.slice(srcText.indexOf('function todaySnapshot'), srcText.indexOf('function todaySnapshot') + 900);
  assert(snapSrc.indexOf('zen') < 0, 'T8 todaySnapshot has no zen field');
  // 不进 state：默认 state 定义里没有 zen 字段
  const stateSrc = srcText.slice(srcText.indexOf('var state = {'), srcText.indexOf('var state = {') + 2200);
  assert(stateSrc.indexOf('zen') < 0, 'T8 state has no zen field');
  // frame 不加新衰减块（搜索 ui.zenStart/zenT 不应出现在 frame() 函数体内）
  const frameSrc = srcText.slice(srcText.indexOf('function frame()'), srcText.indexOf('function frame()') + 3500);
  assert(frameSrc.indexOf('zenT') < 0 && frameSrc.indexOf('zenStart') < 0, 'T8 frame does not touch zen fields');
  // 收益恒等再验：zen 面板渲染期间无 save 写库（渲染循环内 setStorage 调用不应因 zen 增加——改为直接验证 coins 不变已覆盖）
}

// ---------- 9. 分享路径不泄漏：autoShareCard('daily') 照常 + 走位回归 ----------
{
  const h = boot();
  const g = h.g;
  g.state.deco = []; g.state.decoOwned = [];
  g.doShare('daily');
  assert(h.tempCalls.length >= 1 && h.tempCalls[0].width === 500, 'T9 daily share card 500 wide, got ' + (h.tempCalls[0] && h.tempCalls[0].width));
  const qrq = g.qrShareQuery('daily', {}, g.shareQuery('daily', {}));
  assert(qrq.length <= 96, 'T9 qr payload ' + qrq.length);
  const enc = g.qrEncode(qrq);
  assert(enc && enc.version <= 5, 'T9 qr version ' + (enc && enc.version));
  // walk 回归：walkSpotPos 对 mat 点返回表内默认（无蒲团时）
  const wp = g.walkPos(3, 2, 'calm', 'sunny', 100, 260);
  assert(wp && typeof wp.x === 'number' && wp.x > 0, 'T9 walkPos works');
  assert(h.errs() === 0, 'T9 no render errors');
}

// ---------- 10. 打开 zen 后其它入口不受影响：walk 状态保留、pendingReply 不受干扰 ----------
{
  const h = boot();
  const g = h.g;
  g.openZenPanel();
  for (let i = 0; i < 20; i++) h.stepFrame();
  assert(h.errs() === 0, 'T10 long zen render errs=0, got ' + h.errs());
  g.closeOtherPanels();
  g.ui.tab = 'home';
  h.stepFrame();
  assert(h.errs() === 0, 'T10 back to home ok');
  // bubble 回归：气泡字段仍归 frame 独立衰减块管理
  assert(srcText.indexOf('ui.moodBubble.t -= dt;') > 0, 'T10 bubble decay block intact');
  // touch 回归
  assert(srcText.indexOf('ui.touchFx.t -= dt;') > 0, 'T10 touchFx decay block intact');
}

// ---------- 11. 里程碑队列断言按 shareKind 过滤（跨年窗口日期自适应）----------
{
  const h = boot();
  const g = h.g;
  // 不管今天处不处跨年窗口，zen 相关不 pushMoment
  const before = (g.milestoneQueue || []).length;
  g.openZenPanel();
  for (let i = 0; i < 5; i++) h.stepFrame();
  g.closeZenPanel();
  const after = (g.milestoneQueue || []).length;
  assert(after === before, 'T11 zen does not queue milestones, ' + before + '→' + after);
}

if (bad) { console.log('ROUND33 FAILURES: ' + bad); process.exit(2); }
console.log('ROUND33 TESTS OK');
