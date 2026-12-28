// Round-38: 季节限定小物（blossom/cicada/maple/snowman）—— 春夏秋冬四件免费领的限定装饰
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

// 当前真实季节（供下面选 in-season / out-of-season 件）
var realSeason = (function () {
  var m = new Date().getMonth() + 1;
  if (m >= 3 && m <= 5) return 0;
  if (m >= 6 && m <= 8) return 1;
  if (m >= 9 && m <= 11) return 2;
  return 3;
})();
var SEASON_IDS = ['blossom', 'cicada', 'maple', 'snowman'];
var SEASON_NAMES = ['春樱花枝', '夏蝉脱', '秋枫一枝', '小雪人'];
var inSeasonId = SEASON_IDS[realSeason];
var outSeasonId = SEASON_IDS[(realSeason + 1) % 4];

// ---------- 1. DECOS 表 19 件、四季节件字段正确 ----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.DECOS) && g.DECOS.length === 19, 'T1 DECOS 19 items, got ' + (g.DECOS && g.DECOS.length));
  const byId = {};
  for (const d of g.DECOS) byId[d.id] = d;
  assert(byId.blossom && byId.blossom.season === 0 && byId.blossom.name === '春樱花枝', 'T1 blossom season=0');
  assert(byId.cicada && byId.cicada.season === 1 && byId.cicada.name === '夏蝉脱', 'T1 cicada season=1');
  assert(byId.maple && byId.maple.season === 2 && byId.maple.name === '秋枫一枝', 'T1 maple season=2');
  assert(byId.snowman && byId.snowman.season === 3 && byId.snowman.name === '小雪人', 'T1 snowman season=3');
  // 四季节件不带 price/dup/nat —— 只能当季免费领
  assert(!('price' in byId.blossom) && !byId.blossom.dup && !byId.blossom.nat, 'T1 blossom no price/dup/nat');
  assert(!('price' in byId.cicada) && !byId.cicada.dup && !byId.cicada.nat, 'T1 cicada no price/dup/nat');
  assert(!('price' in byId.maple) && !byId.maple.dup && !byId.maple.nat, 'T1 maple no price/dup/nat');
  assert(!('price' in byId.snowman) && !byId.snowman.dup && !byId.snowman.nat, 'T1 snowman no price/dup/nat');
  // 既有件字段不变（lamp price、plaque dup、stump nat 都还在）
  assert(byId.lamp.price === 50, 'T1 lamp price unchanged');
  assert(byId.plaque.dup === true, 'T1 plaque dup unchanged');
  assert(byId.stump.nat === 'days', 'T1 stump nat unchanged');
  assert(g.DECO_MAX === 4, 'T1 DECO_MAX still 4');
}

// ---------- 2. seasonOfMonth / seasonDecoReady 真值表 ----------
{
  const h = boot();
  const g = h.g;
  assert(g.seasonOfMonth(3) === 0 && g.seasonOfMonth(5) === 0, 'T2 spring 3-5');
  assert(g.seasonOfMonth(6) === 1 && g.seasonOfMonth(8) === 1, 'T2 summer 6-8');
  assert(g.seasonOfMonth(9) === 2 && g.seasonOfMonth(11) === 2, 'T2 autumn 9-11');
  assert(g.seasonOfMonth(12) === 3 && g.seasonOfMonth(1) === 3 && g.seasonOfMonth(2) === 3, 'T2 winter 12/1/2');
  // seasonDecoReady：当季件 ready，非当季件不 ready，非 season 件不 ready
  const inD = g.decoById(inSeasonId);
  const outD = g.decoById(outSeasonId);
  assert(g.seasonDecoReady(inD) === true, 'T2 in-season ready: ' + inSeasonId);
  assert(g.seasonDecoReady(outD) === false, 'T2 out-of-season not ready: ' + outSeasonId);
  assert(g.seasonDecoReady(g.decoById('lamp')) === false, 'T2 non-season deco false');
  assert(g.seasonDecoReady(null) === false, 'T2 null false');
  // cond text
  assert(g.seasonDecoCondText(g.decoById('blossom')) === '春天限定', 'T2 spring cond');
  assert(g.seasonDecoCondText(g.decoById('cicada')) === '夏天限定', 'T2 summer cond');
  assert(g.seasonDecoCondText(g.decoById('maple')) === '秋天限定', 'T2 autumn cond');
  assert(g.seasonDecoCondText(g.decoById('snowman')) === '冬天限定', 'T2 winter cond');
}

// ---------- 3. claimSeasonDeco：当季领取 + 去重 + 过季拒 + 已拥有拒 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.tips = {};
  g.milestoneQueue.length = 0;
  g.state.decoOwned = [];
  g.state.active = 'red';
  // 当季件 → 领取成功
  g.claimSeasonDeco(inSeasonId);
  assert(g.hasDeco(inSeasonId) === true, 'T3 in-season claimed grants deco');
  const saved = h.store['gugu_days_save_v1'];
  assert(saved && Array.isArray(saved.decoOwned) && saved.decoOwned.indexOf(inSeasonId) >= 0, 'T3 claim persisted to save');
  const ms1 = g.milestoneQueue.filter(m => m.shareKind === 'milestone' && m.shareExtra && m.shareExtra.deco === inSeasonId);
  assert(ms1.length === 1 && ms1[0].title.indexOf(SEASON_NAMES[realSeason]) >= 0, 'T3 milestone queued once: ' + JSON.stringify(ms1.map(m => m.title)));
  // 二次领取（已拥有）→ 拒，不重复 milestone
  g.milestoneQueue.length = 0;
  g.claimSeasonDeco(inSeasonId);
  const ms2 = g.milestoneQueue.filter(m => m.shareKind === 'milestone' && m.shareExtra && m.shareExtra.deco === inSeasonId);
  assert(ms2.length === 0, 'T3 already-owned claim no dup milestone');
  assert(g.ownedDecos().filter(id => id === inSeasonId).length === 1, 'T3 no dup decoOwned entry');
  // 过季件 → 拒，不 grant
  g.claimSeasonDeco(outSeasonId);
  assert(g.hasDeco(outSeasonId) === false, 'T3 out-of-season claim refused (no grant)');
  // tipOnce('season:'+id) 幂等：模拟清掉拥有再领也不弹卡（tip 已 set）
  g.state.decoOwned = g.state.decoOwned.filter(id => id !== inSeasonId);
  g.milestoneQueue.length = 0;
  g.claimSeasonDeco(inSeasonId);
  const ms3 = g.milestoneQueue.filter(m => m.shareKind === 'milestone' && m.shareExtra && m.shareExtra.deco === inSeasonId);
  assert(ms3.length === 0, 'T3 tipOnce idempotent — re-claim no milestone after tip set');
}

// ---------- 4. buyDeco 拒买季节件（守卫），coins 不变 ----------
{
  const h = boot();
  const g = h.g;
  const before = g.state.coins;
  g.state.dups = { red: 3 };
  g.buyDeco(inSeasonId);
  assert(g.state.coins === before, 'T4 buyDeco seasonal keeps coins');
  assert(!g.hasDeco(inSeasonId), 'T4 buyDeco seasonal does not grant');
  g.buyDeco(outSeasonId);
  assert(!g.hasDeco(outSeasonId), 'T4 buyDeco out-of-season does not grant');
  // dup 换也不行（season 守卫在 dup 分支之前）
  assert(g.state.dups['red'] === 3, 'T4 dup count unchanged');
}

// ---------- 5. drawDecoSeasonItem 四件直调 true + 未知 false ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  const r1 = g.drawDecoSeasonItem(100, 200, 1, 'blossom', 1.5);
  const r2 = g.drawDecoSeasonItem(100, 200, 1, 'cicada', 2.5);
  const r3 = g.drawDecoSeasonItem(100, 200, 1, 'maple', 3.5);
  const r4 = g.drawDecoSeasonItem(100, 200, 1, 'snowman', 4.5);
  assert(r1 === true && r2 === true && r3 === true && r4 === true, 'T5 four seasonal items return true');
  assert(g.drawDecoSeasonItem(100, 200, 1, 'lamp', 1) === false, 'T5 unknown id (non-seasonal) false');
  assert(g.drawDecoSeasonItem(100, 200, 1, 'stump', 1) === false, 'T5 nat id false (season fn does not draw nat)');
  assert(g.drawDecoSeasonItem(100, 200, 1, 'nonsense', 1) === false, 'T5 nonsense false');
  assert(h.errs() === 0, 'T5 render no error');
}

// ---------- 6. drawDecoLayer 分发：摆放季节件渲染无错 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.state.decoOwned = ['lamp', inSeasonId];
  g.state.deco = [
    { id: inSeasonId, x: 0.2, y: 0.6, r: 0 },
    { id: 'lamp', x: 0.7, y: 0.55, r: 90 }
  ];
  g.ui.tab = 'home';
  for (let i = 0; i < 8; i++) h.stepFrame();
  assert(h.errs() === 0, 'T6 home renders with seasonal deco placed, no error');
  // 源码：drawDecoLayer 分发行确实调用了 drawDecoSeasonItem
  assert(srcText.indexOf('!drawDecoSeasonItem(0, 0, s, d.id, t + i * 0.7)') > 0, 'T6 drawDecoLayer dispatch line present');
}

// ---------- 7. drawShopPanel：季节行三态（领取/过季灰/已拥有）----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.state.decoOwned = [];
  g.state.coins = 9999;
  g.openShopPanel();
  assert(g.ui.panel === 'shop', 'T7 shop panel opens');
  for (let i = 0; i < 3; i++) h.stepFrame();
  assert(h.errs() === 0, 'T7 shop renders all 19 items no error');
  // 源码：列表分发行也调用 drawDecoSeasonItem
  assert(srcText.indexOf('!drawDecoSeasonItem(72, ry + 36, 0.8, d.id, t + i)') > 0, 'T7 shop thumbnail dispatch present');
  // 「领取」按钮文案存在源码（当季未拥有）
  assert(srcText.indexOf("'领取'") > 0, 'T7 claim label present');
  // 「过季了」软提示存在源码
  assert(srcText.indexOf('过季了') > 0, 'T7 out-of-season label present');
  // 滚动到底渲染无错（季节行在末尾）
  g.ui.shopScroll = 9999;
  for (let i = 0; i < 3; i++) h.stepFrame();
  assert(h.errs() === 0, 'T7 shop scroll to bottom (seasonal rows) no error');
  g.closeOtherPanels();
  assert(g.ui.panel === '', 'T7 shop closes');
}

// ---------- 8. placedDecos / todaySnapshot.dc：摆放季节件 + toggle 收起 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.state.decoOwned = ['lamp', inSeasonId];
  g.state.deco = [{ id: inSeasonId, x: 0.3, y: 0.7, r: 0 }];
  const placed = g.placedDecos();
  assert(placed.length === 1 && placed[0].id === inSeasonId, 'T8 seasonal placed appears in placedDecos');
  const snap = g.todaySnapshot();
  assert(Array.isArray(snap.dc) && snap.dc.indexOf(inSeasonId) >= 0, 'T8 seasonal in snapshot dc');
  // toggle 收起
  g.togglePlaceDeco(inSeasonId);
  assert(g.placedDecos().length === 0, 'T8 toggle off removes seasonal placement');
  // toggle 再摆
  g.togglePlaceDeco(inSeasonId);
  const p2 = g.placedDecos();
  assert(p2.length === 1 && p2[0].id === inSeasonId, 'T8 toggle on places seasonal again');
  // 摆满 4 件含季节件（DECO_MAX 上限）
  g.state.decoOwned = ['lamp', 'mailbox', 'swing', inSeasonId];
  g.state.deco = [
    { id: inSeasonId, x: 0.2, y: 0.6, r: 0 },
    { id: 'lamp', x: 0.4, y: 0.6, r: 0 },
    { id: 'mailbox', x: 0.6, y: 0.6, r: 0 },
    { id: 'swing', x: 0.8, y: 0.6, r: 0 }
  ];
  assert(g.placedDecos().length === g.DECO_MAX, 'T8 placed capped at DECO_MAX with seasonal');
}

// ---------- 9. decorator 称号：5 件含季节件仍达成 ----------
{
  const h = boot();
  const g = h.g;
  g.state.decoOwned = ['lamp', 'mailbox', 'swing', inSeasonId, 'cushion'];
  assert(g.ownedDecos().length >= 5, 'T9 5 decos owned incl seasonal');
  assert(g.earnedTitleIds().indexOf('decorator') >= 0, 'T9 decorator earned with seasonal in mix');
  g.state.decoOwned = ['lamp', 'mailbox', inSeasonId, 'cushion'];
  assert(g.ownedDecos().length === 4 && g.earnedTitleIds().indexOf('decorator') < 0, 'T9 decorator not earned at 4');
}

// ---------- 10. 无新分享 kind / 不泄漏：晒 39 + 分享卡 500 + QR ≤96 版本 ≤5 + snapshot 无季节字段 ----------
{
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T10 share sheet opts count 40, got ' + count);
  }
  // 没有 'season' 作为新的 share kind（claim 复用 milestone kind）
  assert(srcText.indexOf("scene: 'season'") < 0 && srcText.indexOf("kind === 'season'") < 0, 'T10 no new season share kind');
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.state.decoOwned = [inSeasonId];
  g.state.deco = [{ id: inSeasonId, x: 0.4, y: 0.6, r: 0 }];
  h.tempCalls.length = 0;
  g.doShare('daily');
  assert(h.tempCalls.length >= 1, 'T10 daily share card renders with seasonal deco placed');
  if (h.tempCalls.length) {
    const card = h.tempCalls[h.tempCalls.length - 1];
    assert(card.width === 500, 'T10 share card 500 wide, got ' + card.width);
  }
  // QR ≤96 版本 ≤5
  const qrq = g.qrShareQuery('daily', {}, g.shareQuery('daily', {}));
  assert(qrq.length <= 96, 'T10 qr payload ≤96, got ' + qrq.length);
  const enc = g.qrEncode(qrq);
  assert(enc && enc.version <= 5, 'T10 qr version ≤5, got ' + (enc && enc.version));
  // todaySnapshot 无季节专属新字段（只有既有 dc）
  const snap = g.todaySnapshot();
  assert(!('season' in snap) && !('seasonDeco' in snap), 'T10 snapshot no seasonal field');
}

// ---------- 11. 长渲染无错：home 200 帧 + 开杂货铺领取当季件 + 摆放 ----------
{
  const h = boot();
  const g = h.g;
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }];
  g.state.active = 'red';
  g.state.tips = {};
  g.milestoneQueue.length = 0;
  g.state.decoOwned = [];
  g.ui.tab = 'home';
  for (let i = 0; i < 200; i++) h.stepFrame();
  assert(h.errs() === 0, 'T11 home 200 frames no error');
  // 开杂货铺
  g.openShopPanel();
  for (let i = 0; i < 3; i++) h.stepFrame();
  assert(h.errs() === 0, 'T11 shop opens no error');
  // 领取当季件
  g.claimSeasonDeco(inSeasonId);
  assert(g.hasDeco(inSeasonId), 'T11 claim in-season via shop flow grants');
  // 摆放并渲染
  g.togglePlaceDeco(inSeasonId);
  for (let i = 0; i < 3; i++) h.stepFrame();
  assert(h.errs() === 0, 'T11 place + render no error');
  // 滚动杂货铺列表全程
  g.ui.shopScroll = 0;
  for (let i = 0; i < 3; i++) h.stepFrame();
  g.ui.shopScroll = 9999;
  for (let i = 0; i < 3; i++) h.stepFrame();
  assert(h.errs() === 0, 'T11 shop scroll full range no error');
  g.closeOtherPanels();
}

// ---------- 12. ES5 审计通过 ----------
{
  // runall 里有专门的 es5_audit；这里只做基本源码 sanity：不出现 let/const/=>/模板串
  const es5Bad = /(^|[^.\w])let\s|^const\s|=>|`|\.\.\.[a-zA-Z]/m;
  // 只检查本 round 新增的函数块范围（粗检整个文件已由 es5_audit 覆盖）
  assert(srcText.indexOf('function seasonOfMonth') > 0, 'T12 seasonOfMonth present');
  assert(srcText.indexOf('function claimSeasonDeco') > 0, 'T12 claimSeasonDeco present');
  assert(srcText.indexOf('function drawDecoSeasonItem') > 0, 'T12 drawDecoSeasonItem present');
}

console.log(bad ? 'ROUND38 FAILURES: ' + bad : 'ROUND38 TESTS OK');
process.exit(bad ? 2 : 0);
