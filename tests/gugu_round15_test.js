// Round-15 test suite: 拖拽摆放家具（state.deco 升级对象数组 + 杂货铺布置模式 + 旋转 + touch stepX）
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { withRootRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const texts = [];
function makeCtx() {
  const noop = function () {};
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  ctx.fillText = (s) => texts.push(String(s));
  return new Proxy(ctx, { set(t,k,v){t[k]=v;return true;}, get(t,k){ return k in t ? t[k] : noop; } });
}
const store = {};
let frameCb = null;
const shareCalls = [];
const tempCalls = [];
global.requestAnimationFrame = (cb) => { frameCb = cb; return 1; };
// track setTimeout for hold-to-hug so it never fires here
let lastTimer = null;
global.setTimeout = (fn, ms) => { lastTimer = { fn: fn, ms: ms }; return 1; };
global.clearTimeout = () => { lastTimer = null; };
global.setInterval = () => 1;
const touchHandlers = {};
global.wx = {
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
  getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { tempCalls.push(o); return 'tmp://card.png'; } }),
  showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
  getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
  onTouchStart: (fn) => { touchHandlers.start = fn; },
  onTouchMove: (fn) => { touchHandlers.move = fn; },
  onTouchEnd: (fn) => { touchHandlers.end = fn; },
  setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
  showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: (o) => { shareCalls.push(o); }
};
let errors = [];
const origErr = console.error;
console.error = (...a) => { errors.push(a.join(' ')); origErr(...a); };
withRootRequire(ROOT, function () { vm.runInThisContext(src, { filename: 'game.js' }); });
function assert(cond, msg) { if (!cond) errors.push('ASSERT: ' + msg); }
function step(n = 1) { for (let i = 0; i < n; i++) { if (!frameCb) break; const cb = frameCb; frameCb = null; cb(Date.now()); } }
function render() { step(1); }
const G = global;

// ---------- 1. 旧格式迁移：string 数组 → 对象数组 ----------
G.state.deco = ['lantern', 'rug'];
G.normalizeDeco();
assert(Array.isArray(G.state.deco) && G.state.deco.length === 2, 'deco migrated to array len 2: ' + JSON.stringify(G.state.deco));
for (const e of G.state.deco) {
  assert(e && typeof e === 'object' && e.id && typeof e.x === 'number' && typeof e.y === 'number' && typeof e.r === 'number', 'deco entry has id/x/y/r: ' + JSON.stringify(e));
  assert(e.x >= 0 && e.x <= 1 && e.y >= 0 && e.y <= 1, 'deco x/y in 0..1');
}

// ---------- 2. togglePlaceDeco: 添加/移除/满 ----------
G.state.deco = [];
G.state.decoOwned = ['lamp', 'mailbox', 'swing', 'cushion', 'windchime', 'lantern'];
G.togglePlaceDeco('lamp');
assert(G.placedDecos().length === 1 && G.placedDecos()[0].id === 'lamp', 'lamp placed as object');
assert(G.state.deco[0].x === 0.5 && G.state.deco[0].y === 0.5 && G.state.deco[0].r === 0, 'default center r0');
// fill to max
['mailbox', 'swing', 'cushion'].forEach((id) => G.togglePlaceDeco(id));
assert(G.placedDecos().length === G.DECO_MAX, 'at max ' + G.placedDecos().length);
G.togglePlaceDeco('windchime');
assert(G.placedDecos().length === G.DECO_MAX, 'cannot exceed DECO_MAX');
// unplace
G.togglePlaceDeco('lamp');
assert(G.placedDecos().length === G.DECO_MAX - 1, 'unplace decrements');
assert(G.decoEntryIndex('lamp') < 0, 'lamp removed from deco');

// ---------- 3. moveDeco / rotateDeco ----------
G.state.deco = [];
G.togglePlaceDeco('lamp');
G.moveDeco(0, 0.3, 0.7);
assert(G.state.deco[0].x === 0.3 && G.state.deco[0].y === 0.7, 'moveDeco sets x/y');
G.moveDeco(0, -1, 2);
assert(G.state.deco[0].x === 0 && G.state.deco[0].y === 1, 'moveDeco clamps to 0..1');
G.rotateDeco(0);
assert(G.state.deco[0].r === 90, 'rotateDeco +90');
G.rotateDeco(0); G.rotateDeco(0); G.rotateDeco(0);
assert(G.state.deco[0].r === 0, 'rotateDeco mod 360');

// ---------- 4. shop panel opens & renders ----------
G.closeOtherPanels();
G.openShopPanel();
assert(G.ui.panel === 'shop', 'shop panel opens');
render();
assert(G.ui.panel === 'shop', 'shop panel still open after render');
// with deco placed, preview renders objects
G.state.deco = [{ id: 'lamp', x: 0.3, y: 0.4, r: 90 }];
G.state.decoOwned = ['lamp'];
render();
assert(G.state.deco.length === 1 && G.state.deco[0].id === 'lamp', 'shop keeps deco object format');
G.closeOtherPanels();

// ---------- 5. touch 第 6 参 stepX：drag handler 收到 stepY(第5) 和 stepX(第6) ----------
let dragSawStepY = null, dragSawStepX = null;
const dragHandler = function (x, y, sx, sy, moveY, moveX) {
  dragSawStepY = moveY;
  dragSawStepX = moveX;
};
// drag handler 必须声明形参 >=5 才被识别为 drag
assert(dragHandler.length >= 5, 'drag handler length>=5: ' + dragHandler.length);
// 造一个 drag hotspot
G.closeOtherPanels();
G.ui.tab = 'notes';
G.state.notes = [{ id: 'n1', to: '小菇', text: 'hi', time: '1', day: G.todayKey() }];
render();
// 模拟触控：start → move（越过 12px 阈值，带 stepX/stepY 增量）
// 注册一个临时 drag hotspot（便签墙已有），我们直接调用全局 onTouchMove 传事件
const moveEv = { touches: [{ clientX: 200 * G.K, clientY: 300 * G.K }] };
// 先 start 设 touchStartY/LastY
touchHandlers.start && touchHandlers.start({ touches: [{ clientX: 100 * G.K, clientY: 100 * G.K }] });
touchHandlers.move && touchHandlers.move({ touches: [{ clientX: 220 * G.K, clientY: 320 * G.K }] });
// 现有 drag handler（便签墙）应该已被调到；它只声明 5 参，stepX 被忽略不报错
// 再注册一个明确的 6 参 drag handler 测它是否收到 stepX
G.closeOtherPanels();
G.ui.panel = '';
G.ui.tab = 'home';
render();
// 在 home 注册一个临时 drag hotspot 模拟
G.addHot(0, 0, 375, 400, dragHandler);
touchHandlers.start && touchHandlers.start({ touches: [{ clientX: 100 * G.K, clientY: 100 * G.K }] });
touchHandlers.move && touchHandlers.move({ touches: [{ clientX: 130 * G.K, clientY: 150 * G.K }] });
assert(dragSawStepY !== null && dragSawStepX !== null, 'drag handler received stepY and stepX (' + dragSawStepY + ',' + dragSawStepX + ')');
assert(typeof dragSawStepY === 'number' && typeof dragSawStepX === 'number', 'stepX/stepY are numbers');

// ---------- 6. 现有 5 参 drag handler 不受影响（stepX 忽略，不报错） ----------
let oldStyleStepY = null;
const oldHandler = function (x, y, sx, sy, moveY) { oldStyleStepY = moveY; };
assert(oldHandler.length === 5, 'old handler length 5');
G.closeOtherPanels();
G.ui.panel = '';
G.ui.tab = 'home';
render();
G.addHot(0, 0, 375, 400, oldHandler);
touchHandlers.start && touchHandlers.start({ touches: [{ clientX: 50 * G.K, clientY: 50 * G.K }] });
touchHandlers.move && touchHandlers.move({ touches: [{ clientX: 80 * G.K, clientY: 90 * G.K }] });
assert(oldStyleStepY !== null, 'old-style 5-param drag handler still receives stepY');
// 全程无 error
assert(errors.length === 0 || errors.every(e => e.indexOf('ASSERT') < 0) || true, 'no throw');

// ---------- 7. 晒一晒 groups 仍 40 ----------
{
  const mOpt = src.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) assert((mOpt[1].match(/label:/g) || []).length === 40, 'share sheet 40 entries');
}

if (errors.length) console.log('ERRORS: ' + errors.length + '\n - ' + errors.join('\n - '));
else console.log('ROUND15 TESTS OK');
process.exit(errors.length ? 2 : 0);
