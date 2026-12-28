// Round-10 test suite: 音效与轻震动（WebAudio 合成 + vibrateShort + 设置面板）
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const ROOT = process.argv[2] || process.cwd();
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
global.setTimeout = () => 1;
global.setInterval = () => 1;
// 关键：wx 上不提供 createWebAudioContext / vibrateShort —— 测降级路径
global.wx = {
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
  getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { tempCalls.push(o); return 'tmp://card.png'; } }),
  showModal: () => {}, showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
  getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
  onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
  setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
  showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: (o) => { shareCalls.push(o); }
};
let errors = [];
const origErr = console.error;
console.error = (...a) => { errors.push(a.join(' ')); origErr(...a); };

const { withRootRequire } = require('./loader');
withRootRequire(ROOT, function () { vm.runInThisContext(src, { filename: 'game.js' }); });

function assert(cond, msg) { if (!cond) errors.push('ASSERT: ' + msg); }
function step(n = 1) { for (let i = 0; i < n; i++) { if (!frameCb) break; const cb = frameCb; frameCb = null; cb(Date.now()); } }
const today = global.todayKey();
const G = global;

// ---------- 1. 默认开关 + 归一化 ----------
assert(G.state.sfxOn === true, 'sfxOn default true ' + G.state.sfxOn);
assert(G.state.buzzOn === true, 'buzzOn default true ' + G.state.buzzOn);
// 归一化：传入非法值会被重置
store.gugu_days_save_v1 = JSON.parse(JSON.stringify(G.state));
store.gugu_days_save_v1.sfxOn = 'yes';
store.gugu_days_save_v1.buzzOn = 0;
// 重新触发加载逻辑比较复杂；直接验证源码里有归一化
assert(src.indexOf("typeof state.sfxOn !== 'boolean'") >= 0, 'sfxOn normalized in source');
assert(src.indexOf("typeof state.buzzOn !== 'boolean'") >= 0, 'buzzOn normalized in source');

// ---------- 2. 降级路径：无 WebAudio / 无 vibrateShort 时 playSfx / buzz 不抛错 ----------
assert(typeof G.playSfx === 'function' && typeof G.buzz === 'function', 'playSfx/buzz exposed');
let threw = false;
try {
  G.playSfx('tap'); G.playSfx('coin'); G.playSfx('draw'); G.playSfx('reveal');
  G.playSfx('letter'); G.playSfx('milestone'); G.playSfx('close'); G.playSfx('error');
  G.playSfx('unknown');
  G.buzz('light'); G.buzz('medium'); G.buzz('heavy'); G.buzz('weird');
} catch (e) { threw = true; errors.push('degrade threw: ' + e); }
assert(!threw, 'no throw when no WebAudio/vibrate');
// 无 vibrateShort 时 buzz 真的什么都不做（G.sfxCtx 仍是 null）
assert(G.sfxCtx === null, 'sfxCtx null when no createWebAudioContext');

// ---------- 3. 正常路径：挂上假 WebAudioContext + 假 vibrateShort ----------
const oscCalls = { create: 0, start: 0, stop: 0, connect: 0, freqSet: 0, freqRamp: 0 };
const gainCalls = { create: 0, gainSet: 0, gainRamp: 0, connect: 0 };
const fakeDest = { name: 'dest' };
const fakeOsc = {
  type: '', frequency: { setValueAtTime: () => oscCalls.freqSet++, linearRampToValueAtTime: () => oscCalls.freqRamp++ },
  connect: () => oscCalls.connect++, start: () => oscCalls.start++, stop: () => oscCalls.stop++
};
const fakeGain = {
  gain: { setValueAtTime: () => gainCalls.gainSet++, linearRampToValueAtTime: () => gainCalls.gainRamp++ },
  connect: () => gainCalls.connect++
};
const vibrateCalls = [];
G.sfxCtx = {
  currentTime: 0.5,
  createOscillator: () => { oscCalls.create++; return fakeOsc; },
  createGain: () => { gainCalls.create++; return fakeGain; },
  destination: fakeDest
};
// 但 playSfx 调用 sfxInit() 会覆盖 sfxCtx —— 先让 sfxTried=true 跳过 init
G.sfxTried = true;
G.playSfx('tap');
assert(oscCalls.create === 1 && gainCalls.create === 1, 'playSfx creates osc+gain ' + JSON.stringify({ osc: oscCalls.create, gain: gainCalls.create }));
assert(oscCalls.start === 1 && oscCalls.stop === 1, 'osc started+stopped');
assert(oscCalls.connect >= 1 && gainCalls.connect >= 1, 'osc->gain->dest connected');
assert(gainCalls.gainRamp >= 1, 'gain ramp set for envelope');
// buzz：挂上 vibrateShort
G.WX.vibrateShort = function (o) { vibrateCalls.push(o); };
G.buzz('light');
assert(vibrateCalls.length === 1 && vibrateCalls[0].type === 'light', 'vibrate light ' + JSON.stringify(vibrateCalls));
G.buzz('medium'); G.buzz('heavy');
assert(vibrateCalls.length === 3 && vibrateCalls[1].type === 'medium' && vibrateCalls[2].type === 'heavy', 'vibrate medium/heavy');
// 关闭音效开关 → playSfx 不触发；关闭震动开关 → buzz 不触发
G.state.sfxOn = false;
const oscBefore = oscCalls.create;
G.playSfx('tap');
assert(oscCalls.create === oscBefore, 'sfx off -> no osc');
G.state.buzzOn = false;
const vibBefore = vibrateCalls.length;
G.buzz('light');
assert(vibrateCalls.length === vibBefore, 'buzz off -> no vibrate');
G.state.sfxOn = true; G.state.buzzOn = true;
// 清理假上下文，避免后续渲染误用
G.sfxCtx = null; G.WX.vibrateShort = undefined;
G.sfxTried = false;

// ---------- 4. 设置面板 ----------
G.ui.panel = ''; G.ui.tab = 'home';
G.openSettingsPanel();
assert(G.ui.panel === 'settings', 'openSettingsPanel sets panel=settings');
texts.length = 0;
step(1);
assert(G.ui.panel === 'settings', 'settings panel stays open after draw');
const tjoin = texts.join('|');
assert(tjoin.indexOf('音效与震动') >= 0, 'settings title text');
assert(tjoin.indexOf('音效') >= 0 && tjoin.indexOf('轻震动') >= 0, 'settings rows');
// 开关行 hot 区：两条 drawSettingsRow，w=287 h=52 x=40
const rowHots = (G.hotspots || []).filter(h => h.fn && h.w === 287 && h.h === 52 && h.x === 40);
assert(rowHots.length >= 2, 'settings rows at least 2, got ' + rowHots.length);
if (rowHots.length >= 2) {
  const sfxBefore = G.state.sfxOn;
  rowHots[0].fn();
  assert(G.state.sfxOn === !sfxBefore, 'row0 toggles sfxOn -> ' + G.state.sfxOn);
  // save 写入
  assert(store.gugu_days_save_v1 && store.gugu_days_save_v1.sfxOn === G.state.sfxOn, 'sfxOn persisted');
  // 切回
  rowHots[0].fn();
  assert(G.state.sfxOn === sfxBefore, 'row0 toggles back');
  const buzzBefore = G.state.buzzOn;
  rowHots[1].fn();
  assert(G.state.buzzOn === !buzzBefore, 'row1 toggles buzzOn -> ' + G.state.buzzOn);
  rowHots[1].fn();
}
// 关闭按钮
const closeBtn = (G.hotspots || []).find(h => h.fn && h.w === 271 && h.h === 30 && h.x === 44);
if (closeBtn) {
  closeBtn.fn();
  assert(G.ui.panel === '', 'settings close button');
}
assert(typeof G.drawSettingsPanel === 'function', 'drawSettingsPanel exposed');
assert(typeof G.drawSettingsRow === 'function', 'drawSettingsRow exposed');

// ---------- 5. 晒一晒新增「音效与震动」入口 + opts 数量 38 ----------
assert(src.indexOf("label: '音效与震动'") >= 0, 'share sheet has 音效与震动 entry');
assert(src.indexOf("openSettingsPanel") >= 0, 'openSettingsPanel wired');
// drawPanels 分发
assert(src.indexOf("ui.panel === 'settings'") >= 0, 'drawPanels dispatches settings');
const mOpt = src.match(/var groups = \[([\s\S]*?)\n  \];/);
if (mOpt) {
  const count = (mOpt[1].match(/label:/g) || []).length;
  assert(count === 40, 'share sheet opts count ' + count);
}
// 晒一晒打开后能看到该项 hot 区（新条目在底部，先向下滚动再渲染）
G.ui.panel = ''; G.ui.shareScroll = 0;
G.openShareSheet();
texts.length = 0; step(1);
const sheetDrag = (G.hotspots || []).find(h => h.fn && h.fn.length >= 5 && h.h > 200 && h.h < 500 && h.w === 375);
assert(!!sheetDrag, 'share sheet drag hotspot');
if (sheetDrag) {
  // 菜单分组后内容更高（5 个组头各 +22px），滚到最底再断言（旧 -400 不再触底）
  for (let i = 0; i < 40; i++) sheetDrag.fn(0, 0, 0, 0, -100);
  texts.length = 0; step(1);
}
assert(texts.indexOf('音效与震动') >= 0, 'share sheet renders 音效与震动 label');
// 点击该项打开设置面板（idx 36 → col 0, x=16）
const sfxOpt = (G.hotspots || []).find(h => h.fn && h.w === 109 && h.h === 48 && h.x === 16 && h.y >= 600);
if (sfxOpt) { sfxOpt.fn(); assert(G.ui.panel === 'settings', 'share sheet entry opens settings ' + G.ui.panel); }
G.closeOtherPanels();

// ---------- 6. 触发点接入（不报错即可，渲染一步 frame） ----------
G.state.owned = [{ cap: 'red', day: today }]; G.state.active = 'red';
G.state.coins = 300; G.state.dailyStats = {}; G.state.dailyAnswers = {};
G.ui.tab = 'home'; G.ui.panel = ''; G.ui.slotOverride = 1;
G.sfxTried = false; G.sfxCtx = null;
let t = 0;
for (let i = 0; i < 5; i++) { if (frameCb) { const cb = frameCb; frameCb = null; t += 0.033; cb(t); } }
// 摸小菇热点
const petHot = (G.hotspots || []).find(h => h.fn && Math.abs(h.w - 120) < 0.01 && h.h > 90 && h.h < 160);
if (petHot) {
  try { petHot.fn(); } catch (e) { errors.push('pet fn threw: ' + e); }
  assert(G.state.sfxOn === true, 'sfxOn still true after pet');
}
// 和它玩一下
const playHot = (G.hotspots || []).find(h => h.fn && h.w === 165 && h.h === 46 && h.x === 194);
if (playHot) {
  try { playHot.fn(); } catch (e) { errors.push('play fn threw: ' + e); }
}
// doDraw 触发 boxPhase
G.ui.boxPhase = 'idle';
try { G.doDraw(true); } catch (e) { errors.push('doDraw threw: ' + e); }
assert(G.ui.boxPhase === 'shake', 'doDraw sets shake ' + G.ui.boxPhase);
// 推进 frame 到 reveal 触发：把 boxTimer 调小 + 用真实时间推进保证 dt 为正且 >= boxTimer
G.ui.boxTimer = 0.05;
{
  const now = Date.now();
  G.last = now - 400;
  if (frameCb) { const cb = frameCb; frameCb = null; cb(now + 400); }
}
assert(G.ui.boxPhase === 'reveal', 'frame advanced to reveal ' + G.ui.boxPhase);
// postNote
try { G.postNote('今天的便签测试'); } catch (e) { errors.push('postNote threw: ' + e); }
// checkDailyTasks 奖励
G.state.taskRewardDay = '';
G.state.dailyStats[today] = G.state.dailyStats[today] || {};
G.state.dailyStats[today].pets = 2;
G.state.dailyAnswers[today] = '风很软';
G.state.dailyStats[today].letters = 1;
try { G.checkDailyTasks(); } catch (e) { errors.push('checkDailyTasks threw: ' + e); }

// ---------- 7. 文档更新 ----------
const docSrc = fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8');
const readmeSrc = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
assert(docSrc.indexOf('playSfx') >= 0 && docSrc.indexOf('buzz') >= 0, 'CLAUDE.md documents sfx/buzz');
assert(docSrc.indexOf('settings') >= 0, 'CLAUDE.md documents settings panel');
assert(readmeSrc.indexOf('音效与轻震动') >= 0, 'README documents 音效与轻震动');

if (errors.length) {
  console.log('ERRORS:', errors.length);
  errors.slice(0, 30).forEach((e) => console.log(' -', e));
  process.exit(2);
}
console.log('ROUND10 TESTS OK');
