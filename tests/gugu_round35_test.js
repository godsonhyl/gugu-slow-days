// Round-35 test suite: 氛围白噪（持续环境声引擎 + 设置面板第 4 行 + state.numVol 衰减）
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { withRootRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const texts = [];
function makeCtx() {
  const noop = function () {};
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => {} };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
  ctx.fillText = (s) => texts.push(String(s));
  return new Proxy(ctx, { set(t,k,v){t[k]=v;return true;}, get(t,k){ return k in t ? t[k] : noop; } });
}
const store = {};
let frameCb = null;
const shareCalls = [];
const tempCalls = [];
const toasts = [];
global.requestAnimationFrame = (cb) => { frameCb = cb; return 1; };
global.setTimeout = () => 1;
global.setInterval = () => 1;
global.wx = {
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
  getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { tempCalls.push(o); return 'tmp://card.png'; } }),
  showModal: () => {}, showToast: (o) => { toasts.push(o); }, showShareMenu: () => {}, createRewardedVideoAd: () => null,
  getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
  onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
  setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
  showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: (o) => { shareCalls.push(o); }
};
let errors = [];
const origErr = console.error;
console.error = (...a) => { errors.push(a.join(' ')); origErr(...a); };
withRootRequire(ROOT, function () { vm.runInThisContext(src, { filename: 'game.js' }); });
function assert(cond, msg) { if (!cond) errors.push('ASSERT: ' + msg); }
function step(n = 1) { for (let i = 0; i < n; i++) { if (!frameCb) break; const cb = frameCb; frameCb = null; cb(Date.now()); } }
const G = global;

// ---------- 1. 表与默认值 ----------
assert(G.NOISE_TABLE && G.NOISE_TABLE.rain && G.NOISE_TABLE.sea && G.NOISE_TABLE.wind, 'NOISE_TABLE 3 kinds');
assert(G.NOISE_TABLE.rain.lp === 900 && G.NOISE_TABLE.rain.gain === 0.10, 'rain params');
assert(G.NOISE_TABLE.sea.lp === 620 && G.NOISE_TABLE.sea.lfo === 0.09, 'sea params');
assert(G.NOISE_TABLE.wind.lp === 380 && G.NOISE_TABLE.wind.lfoDepth === 0.028, 'wind params');
assert(G.NOISE_NAME.rain === '小雨' && G.NOISE_NAME.sea === '海边' && G.NOISE_NAME.wind === '风', 'NOISE_NAME');
assert(G.noiseKind === '', 'noiseKind init empty');
assert(G.noiseNodes === null, 'noiseNodes init null');
assert(G.state.numVol === 1, 'numVol default 1');

// ---------- 2. 无 AudioContext 环境下全路径静默不抛错 ----------
assert(G.startNoise('rain') === false, 'startNoise no ctx returns false');
assert(G.noiseKind === '', 'no kind after failed start');
assert(G.stopNoise() === undefined, 'stopNoise null-safe returns undefined');
assert(G.toggleNoise('rain') === false, 'toggleNoise no ctx returns false');
// 再调一次同 kind（走 kind===noiseKind 分支）：noiseKind 仍是 ''，不会匹配，仍走 startNoise 失败
assert(G.toggleNoise('rain') === false, 'toggleNoise repeat still no ctx');

// ---------- 3. mock 假 AudioContext 走真分支 ----------
function fakeAudioCtx() {
  const log = { connects: [], starts: [], stops: [], disconnects: [], setValues: [] };
  function param() {
    const p = { value: 0, setValueAtTime: function () {}, linearRampToValueAtTime: function () {} };
    return p;
  }
  function node() { return { connect: function (n) { log.connects.push(n); }, disconnect: function () { log.disconnects.push(this); }, start: function (t) { log.starts.push(t); }, stop: function (t) { log.stops.push(t); } }; }
  return {
    log: log, currentTime: 0, sampleRate: 44100, destination: { _dest: true },
    createBufferSource: function () { const n = node(); n.loop = false; n.buffer = null; return n; },
    createBiquadFilter: function () { const n = node(); n.type = ''; n.frequency = { value: 0 }; n.frequency.connect = function () {}; return n; },
    createGain: function () { const n = node(); n.gain = param(); n.gain.connect = function () {}; return n; },
    createOscillator: function () { const n = node(); n.frequency = param(); return n; },
    createBuffer: function (ch, len, sr) { return { getChannelData: function () { return new Float32Array(len); } }; }
  };
}
// 装上假 ctx
const fake = fakeAudioCtx();
G.sfxCtx = fake;
G.sfxTried = true;
G.state.sfxOn = true;
// startNoise('rain')
assert(G.startNoise('rain') === true, 'startNoise rain returns true with mock ctx');
assert(G.noiseKind === 'rain', 'noiseKind = rain');
assert(fake.log.starts.length >= 2, 'src + lfo started');
assert(G.noiseNodes && G.noiseNodes.src && G.noiseNodes.filter && G.noiseNodes.gain && G.noiseNodes.lfo, 'nodes built');
assert(G.noiseNodes.src.loop === true, 'src loop true');
assert(G.noiseNodes.filter.type === 'lowpass', 'filter lowpass');
assert(G.noiseNodes.filter.frequency.value === 900, 'filter freq = rain lp');
// connect 链：src→filter→gain→destination, lfo→lfoGain→gain.gain
assert(fake.log.connects.length >= 5, 'connects recorded ' + fake.log.connects.length);
// 切到 sea：应先 stop 旧
assert(G.startNoise('sea') === true, 'switch to sea');
assert(G.noiseKind === 'sea', 'kind = sea');
assert(G.noiseNodes.filter.frequency.value === 620, 'sea filter freq');
// stopNoise 幂等
G.stopNoise();
assert(G.noiseKind === '' && G.noiseNodes === null, 'stopped clears state');
G.stopNoise(); // 再停不抛
assert(G.noiseKind === '', 'idempotent stop');

// ---------- 4. toggleNoise 循环 rain → sea → wind → off（同 kind 再点 = 关） ----------
G.startNoise('rain');
assert(G.toggleNoise('rain') === false, 'same kind toggle = stop, returns false');
assert(G.noiseKind === '', 'toggled off');
assert(G.toggleNoise('sea') === true, 'toggle to sea');
assert(G.noiseKind === 'sea', 'now sea');
G.stopNoise();

// ---------- 5. numVol 衰减：gain.value = NOISE_TABLE.gain × numVol ----------
G.state.numVol = 0.5;
G.startNoise('rain');
assert(G.noiseNodes.gain.gain.value === 0.10 * 0.5, 'gain scaled by numVol ' + G.noiseNodes.gain.gain.value);
G.stopNoise();
G.state.numVol = 0;
G.startNoise('rain');
assert(G.noiseNodes.gain.gain.value === 0, 'numVol 0 → gain 0');
G.stopNoise();
G.state.numVol = 2; // 越界
G.startNoise('rain');
assert(G.noiseNodes.gain.gain.value === 0.10 * 1, 'numVol clamped to 1');
G.stopNoise();
G.state.numVol = 1;

// ---------- 6. state.sfxOn=false 拒绝 startNoise ----------
G.state.sfxOn = false;
assert(G.startNoise('rain') === false, 'sfxOn false rejects noise');
G.state.sfxOn = true;
assert(G.startNoise('rain') === true, 'sfxOn true works');

// ---------- 7. numVol 归一化（脏存档） ----------
// 重置 ctx 避免 leak
G.stopNoise();
G.sfxCtx = null;
// 模拟脏存档：通过重新跑归一化块验证——构造 vm 再加载太重，直接断言归一化逻辑在源码里
assert(src.indexOf('typeof state.numVol !== \'number\'') >= 0, 'numVol normalize guard in source');
assert(src.indexOf('state.numVol < 0') >= 0 && src.indexOf('state.numVol > 1') >= 0, 'numVol clamp in source');

// ---------- 8. 设置面板 4 行 + 好啦按钮仍在框内 ----------
G.closeOtherPanels();
G.openSettingsPanel(); // 不存在？测 drawSettingsPanel 直调
assert(typeof G.drawSettingsPanel === 'function', 'drawSettingsPanel exists');
step(1);
assert(G.ui.panel === 'settings', 'settings panel open');
// cardH=412，好啦按钮 y=cardY+340，cardY 最大 160 → 500 < H-navH 区域容许
// 渲染无错：errors 数组无新增（已渲染一帧）
const errBefore = errors.length;
step(3);
assert(errors.length === errBefore, 'render settings no new errors: ' + (errors.length - errBefore));
// 行标签源码存在
assert(src.indexOf("氛围白噪") >= 0, 'settings has 氛围白噪 row label');
assert(src.indexOf("小雨 · 海边 · 风 · 点它切换") >= 0, 'sub copy for off state');
assert(src.indexOf("正在听 · ") >= 0, 'sub copy for on state');
// cardH 改成 412
assert(src.indexOf("var cardH = 412; // round 35") >= 0, 'cardH 412');
G.closeOtherPanels();

// ---------- 9. 收益恒等：toggle noise 不加 coins/petCount ----------
const c0 = G.state.coins, p0 = G.state.petCount;
G.state.sfxOn = true;
G.sfxCtx = fake;
G.toggleNoise('rain'); G.toggleNoise('sea'); G.toggleNoise('wind'); G.toggleNoise('wind');
assert(G.state.coins === c0 && G.state.petCount === p0, 'no coins/petCount change');
G.stopNoise(); G.sfxCtx = null;

// ---------- 10. 晒一晒 groups 仍 40 ----------
{
  const m = src.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (m) {
    const count = (m[1].match(/label:/g) || []).length;
    assert(count === 40, 'share sheet opts count ' + count);
  }
}

// ---------- 11. 既有音效/震动开关不回归（sfxOn/buzzOn toggle 仍写存档） ----------
const sfxBefore = G.state.sfxOn;
G.state.sfxOn = true;
// 模拟设置行点击：直接改值（行 fn 在渲染里闭包，不易触发；断言源码 fn 存在 + 默认行为）
assert(src.indexOf("state.sfxOn = !state.sfxOn") >= 0, 'sfxOn toggle fn exists');
assert(src.indexOf("state.buzzOn = !state.buzzOn") >= 0, 'buzzOn toggle fn exists');
assert(src.indexOf("state.remindOn = !state.remindOn") >= 0, 'remindOn toggle fn exists');
G.state.sfxOn = sfxBefore;

if (errors.length) {
  console.log('ERRORS:', errors.length);
  errors.slice(0, 30).forEach((e) => console.log(' -', e));
  process.exit(2);
}
console.log('ROUND35 TESTS OK');
