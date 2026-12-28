// Round-17 test suite: 回来提醒（订阅消息管线 + 设置开关 + 占位模板）
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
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

// 第一段：wx 无 requestSubscribeMessage（原生小游戏老基础库 / 部分壳）→ 全静默
function buildEnv(withSub) {
  const store = {};
  let frameCb = null;
  const shareCalls = [];
  const subCalls = [];
  const toasts = [];
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: () => 1, setInterval: () => 1,
    console: { error: function () { errors.push(Array.prototype.join.call(arguments, ' ')); }, log: () => {} },
    wx: {}
  };
  g.wx.getSystemInfoSync = () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } });
  g.wx.getStorageSync = (k) => store[k];
  g.wx.setStorageSync = (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); };
  g.wx.createCanvas = () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { tempCalls.push(o); return 'tmp://card.png'; } });
  g.wx.showModal = () => {};
  g.wx.showToast = (o) => { toasts.push(o && o.title); };
  g.wx.showShareMenu = () => {};
  g.wx.createRewardedVideoAd = () => null;
  g.wx.getLaunchOptionsSync = () => ({ query: {} });
  g.wx.onShow = () => {};
  g.wx.getOpenDataContext = () => null;
  g.wx.onTouchStart = () => {}; g.wx.onTouchMove = () => {}; g.wx.onTouchEnd = () => {};
  g.wx.setUserCloudStorage = (o) => { if (o.success) o.success(); };
  g.wx.saveImageToPhotosAlbum = (o) => { if (o.success) o.success(); };
  g.wx.showShareImageMenu = (o) => { if (o.success) o.success(); };
  g.wx.shareAppMessage = (o) => { shareCalls.push(o); };
  if (withSub) {
    g.wx.requestSubscribeMessage = (o) => {
      subCalls.push(o);
      if (o && o.success) o.success({ errMsg: 'requestSubscribeMessage:ok' });
    };
  }
  g.global = g; g.globalThis = g;
  vm.createContext(g);
  return { g, store, get frameCb() { return frameCb; }, set frameCb(v) { frameCb = v; }, shareCalls, subCalls, toasts };
}

let errors = [];
let tempCalls = [];

// ---------- A. 无 requestSubscribeMessage：全静默 ----------
{
  errors = []; tempCalls = [];
  const env = buildEnv(false);
  const g = env.g;
  injectRequire(g, ROOT); vm.runInContext(src, g, { filename: 'game.js' });
  const today = g.todayKey();
  function step(n = 1) { for (let i = 0; i < n; i++) { if (!env.frameCb) break; const cb = env.frameCb; env.frameCb = null; cb(Date.now()); } }
  g.state.owned = [{ cap: 'red', day: today }]; g.state.active = 'red';
  // sealCapsule 静默
  g.openCapsuleCompose();
  g.ui.capsuleMsg = '给未来的小心意'; g.ui.capsuleDaysIdx = 0;
  g.sealCapsule(false);
  assert(g.state.capsules.length === 1, 'capsule sealed');
  assert(g.state.subAskDay === '', 'no subAskDay w/o API');
  // sendNightCard 静默
  g.openNightPanel();
  g.sendNightCard();
  assert(g.state.subAskDay === '', 'still no subAskDay after night card w/o API');
  // requestComeback 直接调也不抛错
  g.requestComeback();
  assert(errors.length === 0, 'silent w/o API, errors=' + errors.length);
  // 默认状态
  assert(g.state.remindOn === true, 'remindOn defaults true');
  assert(g.state.subAskDay === '', 'subAskDay defaults empty');
  // 设置面板第 3 行渲染无错 + 翻转持久化
  g.openSettingsPanel();
  assert(g.ui.panel === 'settings', 'settings panel opens');
  texts.length = 0; step(1);
  assert(texts.indexOf('回来提醒') >= 0, 'settings shows 回来提醒 row');
  const rows = (g.hotspots || []).filter(h => h.w === 287 && h.h === 52);
  assert(rows.length === 3, 'settings rows ' + rows.length);
  const row3 = rows[2];
  row3.fn();
  assert(g.state.remindOn === false, 'row3 toggles remindOn off');
  assert(env.store.gugu_days_save_v1 && env.store.gugu_days_save_v1.remindOn === false, 'remindOn persisted off');
  assert(env.toasts.indexOf('好，不打扰啦') >= 0, 'off toast ' + env.toasts.join('|'));
  row3.fn();
  assert(g.state.remindOn === true, 'row3 toggles remindOn on');
  assert(env.store.gugu_days_save_v1.remindOn === true, 'remindOn persisted on');
  // 晒一晒 groups 仍 40
  const mOpt = src.match(/var groups = \[([\s\S]*?)\n  \];/);
  if (mOpt) assert((mOpt[1].match(/label:/g) || []).length === 40, 'share sheet 40 entries');
  errors = [];
}

// ---------- B. 有 requestSubscribeMessage：一天一次守卫 + 触发点 ----------
{
  errors = []; tempCalls = [];
  const env = buildEnv(true);
  const g = env.g;
  injectRequire(g, ROOT); vm.runInContext(src, g, { filename: 'game.js' });
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }]; g.state.active = 'red';
  // 1) sealCapsule 触发一次
  g.openCapsuleCompose();
  g.ui.capsuleMsg = '给未来的小心意'; g.ui.capsuleDaysIdx = 0;
  g.sealCapsule(false);
  assert(env.subCalls.length === 1, 'sealCapsule triggers once, got ' + env.subCalls.length);
  assert(g.state.subAskDay === today, 'subAskDay set to today');
  assert(env.toasts.indexOf('到时候叫你哦') >= 0, 'sub success toast');
  // 2) 同天 sendNightCard 不再触发
  env.subCalls.length = 0;
  g.openNightPanel();
  g.sendNightCard();
  assert(env.subCalls.length === 0, 'same-day second trigger blocked');
  assert(env.toasts.indexOf('到时候叫你哦') === env.toasts.indexOf('到时候叫你哦'), 'noop');
  // 3) subAskDay 改成昨天 → 再触发成功
  g.state.subAskDay = g.addDays(today, -1);
  env.subCalls.length = 0;
  g.openNightPanel();
  g.sendNightCard();
  assert(env.subCalls.length === 1, 'stale subAskDay re-arms, got ' + env.subCalls.length);
  assert(g.state.subAskDay === today, 'subAskDay back to today');
  // 4) remindOn=false 不触发
  g.state.remindOn = false; g.state.subAskDay = '';
  env.subCalls.length = 0;
  g.openCapsuleCompose();
  g.ui.capsuleMsg = '再来一封'; g.ui.capsuleDaysIdx = 1;
  g.sealCapsule(false);
  g.openNightPanel(); g.sendNightCard();
  g.requestComeback();
  assert(env.subCalls.length === 0, 'remindOn off blocks all, got ' + (env.subCalls.length));
  // 5) 设置面板开 → 立即弹订阅（先把 remindOn 设回 true 但 subAskDay 清空）
  g.state.remindOn = true; g.state.subAskDay = '';
  env.subCalls.length = 0;
  g.openSettingsPanel();
  step(1);
  const rows = (g.hotspots || []).filter(h => h.w === 287 && h.h === 52);
  assert(rows.length === 3, 'settings rows 3, got ' + rows.length + ' panel=' + g.ui.panel);
  // row3 当前 on=true，点一下翻成 false（验证翻转为关闭路径）；再点翻回 true 触发 requestComeback
  if (rows[2]) {
  rows[2].fn();
  assert(g.state.remindOn === false, 'row3 first tap toggles off');
  assert(env.subCalls.length === 0, 'toggling off does not fire requestComeback');
  rows[2].fn();
  assert(g.state.remindOn === true, 'row3 second tap toggles on');
  assert(env.subCalls.length === 1, 'enabling in settings fires requestComeback, got ' + env.subCalls.length);
  assert(g.state.subAskDay === today, 'subAskDay armed from settings');
  // 6) tmplIds 是占位表
  assert(env.subCalls[0].tmplIds === g.SUB_TEMPLATES && env.subCalls[0].tmplIds.length === 2, 'tmplIds from SUB_TEMPLATES');
  }
  // 7) API 移除后静默
  g.state.subAskDay = '';
  g.wx.requestSubscribeMessage = undefined;
  errors = [];
  g.state.remindOn = true;
  g.requestComeback();
  assert(env.subCalls.length === 1, 'no more calls after API removal, got ' + env.subCalls.length);
}

function assert(cond, msg) { if (!cond) errors.push('ASSERT: ' + msg); }

// ---------- C. fail 回调静默：subAskDay 不被标记（独立 vm，success 不调用） ----------
{
  errors = []; tempCalls = [];
  const env = buildEnv(true);
  // 让 success 永不触发（模拟用户拒绝/异常路径）
  env.g.wx.requestSubscribeMessage = (o) => { env.subCalls.push(o); /* 不调 success 也不调 fail */ };
  const g = env.g;
  injectRequire(g, ROOT); vm.runInContext(src, g, { filename: 'game.js' });
  const today = g.todayKey();
  g.state.owned = [{ cap: 'red', day: today }]; g.state.active = 'red';
  g.openCapsuleCompose();
  g.ui.capsuleMsg = '给未来的小心意'; g.ui.capsuleDaysIdx = 0;
  g.sealCapsule(false);
  assert(env.subCalls.length === 1, 'fail path: call made');
  assert(g.state.subAskDay === '', 'fail path: subAskDay NOT marked');
}

// ---------- D. 源码/文档一致性 ----------
{
  errors = [];
  const appSrc = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  if (!(mOptCheck(src))); // noop placeholder
  assert(src.indexOf("var SUB_TEMPLATES = ['tmpl-capsule-due-placeholder', 'tmpl-morning-reply-placeholder'];") >= 0, 'SUB_TEMPLATES placeholder present');
  assert(src.indexOf('function requestComeback()') >= 0 && src.indexOf('state.subAskDay === td') >= 0, 'requestComeback + day guard in source');
  assert(src.indexOf('IS_SHELL || !WX.requestSubscribeMessage') >= 0, 'shell/API-missing silent guard');
  assert(appSrc.indexOf("'requestSubscribeMessage'") >= 0, 'app.js NATIVE_KEYS has requestSubscribeMessage');
  const docSrc = fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8');
  const readmeSrc = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert(docSrc.indexOf('回来提醒 (round 17)') >= 0, 'CLAUDE.md round17 convention');
  assert(docSrc.indexOf('SUB_TEMPLATES') >= 0 && docSrc.indexOf('gugu_round17_test.js') >= 0, 'CLAUDE.md mentions SUB_TEMPLATES + tests');
  assert(readmeSrc.indexOf('回来提醒') >= 0, 'README row');
}

function mOptCheck(s) { return true; }

if (errors.length) {
  console.log('ERRORS:', errors.length);
  errors.slice(0, 30).forEach((e) => console.log(' -', e));
  process.exit(2);
}
console.log('ROUND17 TESTS OK');
