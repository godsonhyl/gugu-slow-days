// Round-35 screen/layout suite: 设置面板（4 行 + 白噪行三态文案）across 6 screen sizes
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
function run(w, h, safeTop, safeBottom) {
  function makeCtx() {
    const noop = function () {};
    const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => {} };
    ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n => ctx[n] = noop);
    return new Proxy(ctx, { set(t,k,v){t[k]=v;return true;}, get(t,k){ return k in t ? t[k] : noop; } });
  }
  const store = {}; let frameCb = null; let errs = 0;
  const toasts = [];
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; }, setTimeout: () => 1, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: w, windowHeight: h, safeArea: { top: safeTop, bottom: safeBottom, left: 0, right: w } }),
      getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: () => 'tmp://m.png' }),
      showModal: () => {}, showToast: (o) => { toasts.push(o); }, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
      setUserCloudStorage: (o) => { if (o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
      showShareImageMenu: (o) => { if (o.success) o.success(); }, shareAppMessage: () => {}
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(src, g, { filename: 'game.js' });
  const out = {};
  function measure(name, setup) {
    g.ui.panel = ''; g.ui.incoming = null; g.ui.milestone = null;
    setup();
    if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); }
    const hs = (g.hotspots || []).filter(x => !(x.x === 0 && x.y === 0 && x.w === 375) && !(x.w === 90 && (x.h === g.navH + g.BOT || x.h === 0)));
    const maxY = Math.max(...hs.map(x => Math.max(x.y + x.h, 0)));
    out[name] = { maxY: Math.round(maxY), H: Math.round(g.H * 10) / 10, errs, toasts: toasts.length };
    toasts.length = 0;
  }
  g.state.owned = [{ cap: 'red', day: '2026-12-25' }];
  g.state.active = 'red';
  g.state.coins = 300;
  g.state.sfxOn = true;
  // 设置面板（off 态白噪行）
  measure('settingsOff', () => { g.openSettingsPanel(); });
  // 行数：4 行（音效/轻震动/回来提醒/氛围白噪），每行 w=287 h=52 x=40
  const rows = (g.hotspots || []).filter(x => x.fn && x.w === 287 && x.h === 52 && x.x === 40);
  out.rowCount = rows.length;
  // 白噪行是第 4 行（y 最大那行）
  const noiseRow = rows.length >= 4 ? rows[rows.length - 1] : null;
  // 点白噪行：无 ctx 环境 toggleNoise 返回 false 并 toast「这个环境放不了声音」
  out.toggleNoCtx = null;
  if (noiseRow) { try { noiseRow.fn(); out.toggleNoCtx = g.noiseKind; } catch (e) { out.toggleNoCtx = 'ERR:' + e; } }
  // 装假 ctx 后再点：应进入 rain
  const log = { starts: [], stops: [], connects: [], disconnects: [] };
  function fakeNode() { return { connect: function (n) { log.connects.push(n); }, disconnect: function () { log.disconnects.push(this); }, start: function (t) { log.starts.push(t); }, stop: function (t) { log.stops.push(t); } }; }
  g.sfxCtx = {
    currentTime: 0, sampleRate: 44100, destination: { d: true },
    createBufferSource: () => { const n = fakeNode(); n.loop = false; n.buffer = null; return n; },
    createBiquadFilter: () => { const n = fakeNode(); n.type = ''; n.frequency = { value: 0, connect: () => {} }; return n; },
    createGain: () => { const n = fakeNode(); n.gain = { value: 0, setValueAtTime: () => {}, connect: () => {}, linearRampToValueAtTime: () => {} }; return n; },
    createOscillator: () => { const n = fakeNode(); n.frequency = { value: 0 }; return n; },
    createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) })
  };
  g.sfxTried = true;
  g._noiseBuf = null;
  if (noiseRow) { try { noiseRow.fn(); out.toggleRain = g.noiseKind; } catch (e) { out.toggleRain = 'ERR:' + e; } }
  // 再点：rain→sea
  if (noiseRow) { try { noiseRow.fn(); out.toggleSea = g.noiseKind; } catch (e) { out.toggleSea = 'ERR:' + e; } }
  // 再点：sea→wind
  if (noiseRow) { try { noiseRow.fn(); out.toggleWind = g.noiseKind; } catch (e) { out.toggleWind = 'ERR:' + e; } }
  // 再点：wind→off
  if (noiseRow) { try { noiseRow.fn(); out.toggleOff = g.noiseKind; } catch (e) { out.toggleOff = 'ERR:' + e; } }
  g.stopNoise(); g.sfxCtx = null;
  return out;
}
const screens = [[320,568,20,568],[360,640,24,640],[375,667,20,667],[375,812,44,778],[390,844,47,810],[414,896,44,862]];
let bad = 0;
for (const [w,h,t,b] of screens) {
  const r = run(w,h,t,b);
  for (const k of ['settingsOff']) {
    const v = r[k];
    if (!(v.maxY <= v.H + 1 && v.errs === 0)) { bad++; console.log('BAD', w + 'x' + h, k, JSON.stringify(v)); }
  }
  if (r.rowCount !== 4) { bad++; console.log('BAD rows', w + 'x' + h, r.rowCount); }
  if (r.toggleNoCtx !== '') { bad++; console.log('BAD noctx', w + 'x' + h, r.toggleNoCtx); }
  if (r.toggleRain !== 'rain') { bad++; console.log('BAD rain', w + 'x' + h, r.toggleRain); }
  if (r.toggleSea !== 'sea') { bad++; console.log('BAD sea', w + 'x' + h, r.toggleSea); }
  if (r.toggleWind !== 'wind') { bad++; console.log('BAD wind', w + 'x' + h, r.toggleWind); }
  if (r.toggleOff !== '') { bad++; console.log('BAD off', w + 'x' + h, r.toggleOff); }
}
console.log(bad ? 'ROUND35 SCREENS FAILED ' + bad : 'ROUND35 SCREENS OK 6 sizes');
process.exit(bad ? 2 : 0);
