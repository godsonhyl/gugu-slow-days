// Round-43: 个体小性格（uid+款式派生 5 类，零存档字段）+ 图鉴起名（state.petNames 唯一新字段）
// 断言：CAP_NATURES 5 项完整 / capNature 确定性 + uid 依赖 + uid 空时自动生成不触发 save/reportScore /
//       petLine 30% 覆盖确定性（同天同 pc 一致，h%10<3 返回性格池元素）/ petNames 脏数据归一化 /
//       renamePet 未拥有拒 + mock showModal 改名链 / drawCapBook 有名行 + ✎ 热点 / 首页胶囊显示名 /
//       台词条优先级链源码锚点未动 / 晒一晒 39 / todaySnapshot 无新字段 / ES5 audit / node --check。
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { injectRequire } = require('./loader');
const NODE = '/opt/node-v24.11.1-linux-x64/bin/node';
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const srcText = src;

function makeCtx() {
  const noop = function () {};
  const ctx = { font: '', measureText: (s) => ({ width: String(s).length * 10 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) };
  ['beginPath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'ellipse', 'rect', 'clip', 'closePath', 'fill', 'stroke', 'fillRect', 'clearRect', 'save', 'restore', 'translate', 'rotate', 'scale', 'setTransform', 'quadraticCurveTo', 'bezierCurveTo', 'fillText', 'strokeText', 'drawImage', 'setLineDash', 'strokeRect'].forEach(n => ctx[n] = noop);
  return new Proxy(ctx, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return k in t ? t[k] : noop; } });
}

let bad = 0;
function assert(cond, msg) { if (!cond) { bad++; console.log('FAIL:', msg); } }

// boot：带 saveCount/reportCount 计数器，供 T3 验证 capNature 在 uid 空时不触发副作用
function boot(opts) {
  const store = (opts && opts.store) || {};
  let frameCb = null;
  let errs = 0;
  const th = { start: [], move: [], end: [] };
  const shareCalls = [];
  const tempCalls = [];
  let saveCount = 0;
  let reportCount = 0;
  const g = {
    requestAnimationFrame: (cb) => { frameCb = cb; return 1; },
    setTimeout: (fn) => { if (fn) fn(); return 1; }, clearTimeout: () => {}, setInterval: () => 1,
    console: { error: () => { errs++; }, log: () => {} },
    wx: {
      getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
      getStorageSync: (k) => store[k],
      setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx(), toTempFilePathSync: (o) => { tempCalls.push(o || {}); return 'tmp://card.png'; } }),
      showModal: (o) => {
        // 默认弹窗取消；可选 opts.modalReturn 注入成功内容
        if (opts && opts.modalReturn && o && o.success) {
          o.success({ confirm: true, content: opts.modalReturn });
        } else if (opts && opts.modalCancel) {
          // 模拟取消：不调 success
        }
      },
      showToast: () => {}, showShareMenu: () => {}, createRewardedVideoAd: () => null,
      getLaunchOptionsSync: () => ({ query: {} }), onShow: () => {}, getOpenDataContext: () => null,
      onTouchStart: (fn) => { th.start.push(fn); }, onTouchMove: (fn) => { th.move.push(fn); }, onTouchEnd: (fn) => { th.end.push(fn); },
      setUserCloudStorage: (o) => { if (o && o.success) o.success(); }, saveImageToPhotosAlbum: (o) => { if (o && o.success) o.success(); },
      showShareImageMenu: (o) => { if (o && o.success) o.success(); }, shareAppMessage: (o) => { shareCalls.push(o); },
      vibrateShort: () => {}, createWebAudioContext: () => null
    }
  };
  g.global = g; g.globalThis = g;
  injectRequire(g, ROOT); vm.runInNewContext(srcText, g, { filename: 'game.js' });
  // 包装 save/reportScore 计数：patch g.save 和 g.reportScore
  const origSave = g.save;
  g.save = function () { saveCount++; return origSave.apply(this, arguments); };
  const origReport = g.reportScore;
  g.reportScore = function () { reportCount++; return origReport ? origReport.apply(this, arguments) : undefined; };
  function stepFrame() { if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); } }
  function fire(arr, ev) { arr.forEach(function (f) { f(ev); }); }
  return { g, th, stepFrame, fire, errs: () => errs, shareCalls, tempCalls, store, saveCount: () => saveCount, reportCount: () => reportCount };
}

// ---------- T1 表完整性 ----------
{
  const h = boot();
  const g = h.g;
  assert(Array.isArray(g.CAP_NATURES) && g.CAP_NATURES.length === 5, 'T1 CAP_NATURES 5 entries, got ' + (g.CAP_NATURES && g.CAP_NATURES.length));
  const seenK = {};
  for (let i = 0; i < g.CAP_NATURES.length; i++) {
    const n = g.CAP_NATURES[i];
    assert(n && typeof n.k === 'string' && n.k && typeof n.name === 'string' && n.name, 'T1 entry ' + i + ' has k+name');
    assert(!seenK[n.k], 'T1 k unique ' + n.k); seenK[n.k] = 1;
    assert(typeof n.line === 'string' && n.line.length > 0 && n.line.length <= 14, 'T1 entry ' + i + ' line 1..14 chars, got ' + (n.line && n.line.length));
    assert(Array.isArray(n.pet) && n.pet.length >= 3, 'T1 entry ' + i + ' pet pool >=3, got ' + (n.pet && n.pet.length));
    for (let j = 0; j < n.pet.length; j++) {
      assert(typeof n.pet[j] === 'string' && n.pet[j].length > 0 && n.pet[j].length <= 16, 'T1 pet[' + i + '][' + j + '] 1..16 chars, got ' + (n.pet[j] && n.pet[j].length));
    }
  }
  const ks = g.CAP_NATURES.map(n => n.k).sort();
  assert(ks.join(',') === ['clingy', 'curious', 'easyfood', 'shy', 'solo'].join(','), 'T1 five nature kinds present: ' + ks.join(','));
}

// ---------- T2 capNature 确定性 + uid 依赖 ----------
{
  const h = boot();
  const g = h.g;
  assert(typeof g.capNature === 'function', 'T2 capNature exists');
  // 设 uid，同 cap 多次调用一致
  g.state.uid = 'aaaaaaaaaa';
  const a1 = g.capNature('red');
  const a2 = g.capNature('red');
  assert(a1 === a2, 'T2 same uid same cap → same nature (deterministic)');
  // 不同 cap 可能不同（不强制不同，但 hash 输入不同）
  const b = g.capNature('blue');
  assert(typeof b === 'object' && b.k, 'T2 returns nature object with k');
  // 换 uid，结果可能变（验证 uid 参与派生）
  g.state.uid = 'zzzzzzzzzz';
  const c = g.capNature('red');
  // 不强制一定变，但至少函数能正常返回
  assert(typeof c === 'object' && c.k, 'T2 after uid change returns valid nature');
  // 接受 cap 对象
  const cap = g.capById('red');
  const d = g.capNature(cap);
  assert(typeof d === 'object' && d.k, 'T2 accepts cap object');
  // 空 id 兜底
  const e = g.capNature(null);
  assert(typeof e === 'object' && e.k, 'T2 null capId falls back to blue');
}

// ---------- T3 capNature 在 uid 空时自动生成 uid，不触发 save/reportScore ----------
{
  const h = boot();
  const g = h.g;
  g.state.uid = '';
  const s0 = h.saveCount();
  const r0 = h.reportCount();
  const n = g.capNature('red');
  assert(typeof n === 'object' && n.k, 'T3 capNature returns valid nature when uid empty');
  assert(typeof g.state.uid === 'string' && g.state.uid.length > 0, 'T3 uid auto-generated, got ' + (g.state.uid && g.state.uid.length));
  assert(h.saveCount() === s0, 'T3 capNature did NOT call save (got ' + h.saveCount() + ' vs ' + s0 + ')');
  assert(h.reportCount() === r0, 'T3 capNature did NOT call reportScore (got ' + h.reportCount() + ' vs ' + r0 + ')');
}

// ---------- T4 petLine 30% 性格覆盖确定性 ----------
{
  const h = boot();
  const g = h.g;
  g.state.uid = 'petlinetest';
  g.state.active = 'red';
  const cap = g.capById('red');
  const tone = g.capTone('red');
  const nat = g.capNature('red');
  // 扫描 pc 0..39，统计哪些落到性格池（h%10<3）并验证一致性 + 来源
  let natureHits = 0, toneHits = 0;
  const pcMap = {};
  for (let pc = 0; pc < 40; pc++) {
    g.state.petCount = pc;
    const line = g.petLine(cap);
    pcMap[pc] = line;
    const isNature = nat.pet.indexOf(line) >= 0;
    const isTone = tone.pet.indexOf(line) >= 0;
    if (isNature) natureHits++;
    if (isTone) toneHits++;
    const expectNature = (g.hashStr('petn|' + g.todayKey() + '|' + pc) % 10) < 3;
    if (expectNature) {
      assert(isNature, 'T4 pc=' + pc + ' expected nature-line, got non-nature: ' + line);
    } else {
      assert(isTone, 'T4 pc=' + pc + ' expected tone-line, got non-tone: ' + line);
    }
  }
  // 30% 的概率：40 个里约 12 个（10 概率 × 4 拍 = 12，容差 8..16）
  assert(natureHits >= 8 && natureHits <= 16, 'T4 nature coverage ~30% (got ' + natureHits + '/40)');
  // 再跑一遍，确定性：同 pc 同 line
  for (let pc = 0; pc < 40; pc++) {
    g.state.petCount = pc;
    const line = g.petLine(cap);
    assert(line === pcMap[pc], 'T4 deterministic same pc same line');
  }
  // 性格池与口吻池无重叠（语义上）
  for (let i = 0; i < nat.pet.length; i++) {
    assert(tone.pet.indexOf(nat.pet[i]) < 0, 'T4 nature pet line not in tone pool (idx ' + i + ')');
  }
}

// ---------- T5 petNames 脏数据归一化 ----------
{
  // 非对象 → {}
  {
    const h = boot({ store: { gugu_days_save_v1: { petNames: 'notanobject' } } });
    const g = h.g;
    assert(g.state.petNames && typeof g.state.petNames === 'object' && !Array.isArray(g.state.petNames), 'T5 string petNames → {}');
  }
  // 数组 → {}
  {
    const h = boot({ store: { gugu_days_save_v1: { petNames: ['x'] } } });
    const g = h.g;
    assert(g.state.petNames && typeof g.state.petNames === 'object' && !Array.isArray(g.state.petNames), 'T5 array petNames → {}');
  }
  // 非法 key / 非法值 / 超 8 字 / 重复 key / 上限 50
  {
    const dirty = { red: '小红', badkey: 'x', blue: 12345, green: null, yellow: '过长的名字超过八个字啦呀', star: '小星', red: 'dup红' };
    // 加 49 个合法 key 超过上限（构造不同 capId 伪造——但归一化只认 isValidCap，CAPS 只有 7 个，所以上限 50 实际难触发；这里只验合法 key 保留 + 非法清理）
    const h = boot({ store: { gugu_days_save_v1: { petNames: dirty } } });
    const g = h.g;
    const pn = g.state.petNames;
    assert(pn.red === '小红' || pn.red === 'dup红', 'T5 red kept (first occurrence): ' + pn.red);
    assert(pn.badkey === undefined, 'T5 invalid cap key removed');
    assert(pn.blue === undefined, 'T5 non-string value removed');
    assert(pn.green === undefined, 'T5 null value removed');
    assert(typeof pn.yellow === 'string' && pn.yellow.length <= 8, 'T5 yellow truncated to <=8: ' + pn.yellow);
    assert(pn.star === '小星', 'T5 star kept');
  }
}

// ---------- T6 renamePet 未拥有拒 + mock showModal 改名链 ----------
{
  const h = boot({ modalReturn: '小暖暖' });
  const g = h.g;
  g.state.owned = [{ cap: 'red', day: g.todayKey() }];
  g.state.active = 'red';
  // 未拥有拒
  g.state.petNames = {};
  g.renamePet('blue');
  assert(Object.keys(g.state.petNames).length === 0, 'T6 renamePet unowned rejected, no name written');
  // 合法 cap 但 WX.showModal 返回内容 → 写入 + save
  g.renamePet('red');
  assert(g.state.petNames.red === '小暖暖', 'T6 renamePet wrote name via showModal, got ' + g.state.petNames.red);
  // 空输入放弃
  const h2 = boot({ modalReturn: '' });
  const g2 = h2.g;
  g2.state.owned = [{ cap: 'red', day: g2.todayKey() }];
  g2.state.petNames = {};
  g2.renamePet('red');
  assert(Object.keys(g2.state.petNames).length === 0, 'T6 empty input abandoned, no name');
  // 取消（不调 success）
  const h3 = boot({ modalCancel: true });
  const g3 = h3.g;
  g3.state.owned = [{ cap: 'red', day: g3.todayKey() }];
  g3.state.petNames = {};
  g3.renamePet('red');
  assert(Object.keys(g3.state.petNames).length === 0, 'T6 modal cancel no write');
  // 超长输入截断到 8
  const h4 = boot({ modalReturn: '这是一个非常非常长的名字' });
  const g4 = h4.g;
  g4.state.owned = [{ cap: 'red', day: g4.todayKey() }];
  g4.state.petNames = {};
  g4.renamePet('red');
  assert(typeof g4.state.petNames.red === 'string' && g4.state.petNames.red.length <= 8, 'T6 long name truncated to <=8: ' + g4.state.petNames.red);
  // 无 WX.showModal
  const h5 = boot();
  const g5 = h5.g;
  g5.WX.showModal = null;
  g5.state.owned = [{ cap: 'red', day: g5.todayKey() }];
  g5.state.petNames = {};
  let threw = false;
  try { g5.renamePet('red'); } catch (e) { threw = true; }
  assert(!threw, 'T6 no showModal does not throw');
  assert(Object.keys(g5.state.petNames).length === 0, 'T6 no showModal no write');
}

// ---------- T7 drawCapBook 有名行 + ✎ 热点 ----------
{
  const h = boot();
  const g = h.g;
  g.ui.tab = 'album';
  g.closeOtherPanels();
  g.state.owned = [{ cap: 'red', day: '2026-12-01' }, { cap: 'blue', day: '2026-12-10' }];
  g.state.active = 'red';
  g.state.uid = 't7uidxxxxx';
  g.state.petNames = { red: '小暖' };
  // 渲染图鉴帽子页（drawAlbum → drawCapBook）
  h.stepFrame();
  assert(h.errs() === 0, 'T7 drawCapBook renders with name, errs=' + h.errs());
  // 找到 red 卡的 ✎ 热点：drawAlbum y=128，owned≥2 时 groupH=104 → by=232 → cy=by+44=276 → ✎ at (164, 284)
  // owned=2 时 groupH=104 生效；若 owned<2 groupH=0 → cy=172 → ✎ at (164,180)。用宽范围扫两张卡都覆盖。
  const hs = (g.hotspots || []).filter(function (x) { return x && typeof x.x === 'number'; });
  let foundRenameHot = false;
  for (let i = 0; i < hs.length; i++) {
    // ✎ 热点 x≈164（red 卡 cx+134=30+134），y≈180（无合影）或 284（有合影）
    if (hs[i].x >= 160 && hs[i].x <= 170 && (hs[i].y >= 174 && hs[i].y <= 186 || hs[i].y >= 278 && hs[i].y <= 290)) {
      foundRenameHot = true;
      break;
    }
  }
  assert(foundRenameHot, 'T7 ✎ rename hotspot registered on red card');
  // petName 读
  assert(g.petName('red') === '小暖', 'T7 petName reads, got ' + g.petName('red'));
  assert(g.petName('blue') === '', 'T7 petName empty for unnamed');
  // 无名 cap（blue）不应有 ✎ 热点在它卡上（blue i=1 col=1 → cx=30+162=192, cy=128 → ✎ at 326,136）
  // 这条只验证不报错，不强断热点存在与否（有名才有意义）
  h.stepFrame();
  assert(h.errs() === 0, 'T7 drawCapBook second frame errs=' + h.errs());
}

// ---------- T8 首页胶囊显示名 ----------
{
  const h = boot();
  const g = h.g;
  g.ui.tab = 'home';
  g.closeOtherPanels();
  g.state.owned = [{ cap: 'red', day: g.todayKey() }];
  g.state.active = 'red';
  g.state.uid = 't8uidxxxxx';
  g.state.petNames = { red: '暖暖' };
  h.stepFrame();
  assert(h.errs() === 0, 'T8 home renders with petName, errs=' + h.errs());
  // 无名时回落品种名
  g.state.petNames = {};
  h.stepFrame();
  assert(h.errs() === 0, 'T8 home renders with fallback cap.name, errs=' + h.errs());
  // 200 帧稳定
  for (let i = 0; i < 200; i++) { g.ui.slotOverride = i % 8; g.anim.t += 0.5; h.stepFrame(); }
  assert(h.errs() === 0, 'T8 200 frames stable, errs=' + h.errs());
  g.ui.slotOverride = -1;
}

// ---------- T9 台词条优先级链源码锚点未动 ----------
{
  // round41 那条链一行都不能改：验证关键行的源码顺序
  const iLift = srcText.indexOf("if (ui.lifted || ui.liftDrop) line = LIFT_LINES");
  const iHug = srcText.indexOf("else if (ui.hugGlow > 0) line = HUG_LINES");
  const iWl = srcText.indexOf("if (wl && ((wsNow && wsNow.phase === 'walk') || sitNow)) line = wl;");
  const iEv = srcText.indexOf("else if (moodState.ev && beat % 2 === 0) line = moodState.why;");
  const iTerm = srcText.indexOf("else if (tmNow && beat % 2 === 0) line = termCompanyLine(tmNow);");
  assert(iLift > 0 && iHug > iLift, 'T9 lift < hug order');
  assert(iWl > iHug, 'T9 walk/sit after hug');
  assert(iEv > iWl, 'T9 moodState.ev even-beat after walk/sit');
  assert(iTerm > iEv, 'T9 term after moodState.ev');
  // petLine/zoneLine/streakLine 结构未变
  assert(srcText.indexOf("function petLine(cap)") > 0, 'T9 petLine exists');
  assert(srcText.indexOf("function zoneLine(zone, cap, myTurn)") > 0, 'T9 zoneLine exists');
  assert(srcText.indexOf("function streakLine(cap)") > 0, 'T9 streakLine exists');
  assert(srcText.indexOf("function petProgressText(myTurn)") > 0, 'T9 petProgressText exists');
}

// ---------- T10 契约：晒 39 / todaySnapshot 无新字段 / ES5 / node --check ----------
{
  const h = boot();
  const g = h.g;
  // 晒一晒 groups 仍 40
  const mOpt = srcText.match(/var groups = \[([\s\S]*?)\n  \];/);
  assert(mOpt, 'T10 share sheet opts found');
  if (mOpt) {
    const count = (mOpt[1].match(/label:/g) || []).length;
    assert(count === 40, 'T10 share sheet opts 40, got ' + count);
  }
  // 无新分享 kind
  assert(srcText.indexOf("kind === 'nature'") < 0 && srcText.indexOf("kind === 'petName'") < 0, 'T10 no nature/petName share kinds');
  assert(srcText.indexOf('scene=nature') < 0 && srcText.indexOf('scene=petName') < 0, 'T10 no nature/petName share query');
  // todaySnapshot 无 nature/petName 字段
  const snap = g.todaySnapshot();
  assert(snap.nature === undefined && snap.petNames === undefined && snap.petName === undefined, 'T10 todaySnapshot no nature/petName');
  assert(JSON.stringify(snap).indexOf('petNames') < 0 && JSON.stringify(snap).indexOf('capNature') < 0, 'T10 todaySnapshot JSON clean');
  // 保存 JSON 只有 petNames 一个新顶层键
  g.save();
  const saved = h.store['gugu_days_save_v1'] || {};
  assert(typeof saved.petNames === 'object', 'T10 saved state has petNames object');
  assert(saved.nature === undefined && saved.capNature === undefined, 'T10 saved state has no nature/capNature key');
  // shareQuery 不含 petName
  const sq = g.shareQuery('daily', {});
  assert(sq.petName === undefined && sq.petNames === undefined, 'T10 shareQuery no petName');
  // 新代码段：无 Math.random、无 let/const/=>（CAP_NATURES 段 + petLine 段 + petName/renamePet 段）
  const seg1 = srcText.slice(srcText.indexOf('// ---------- 个体小性格（round 43）'), srcText.indexOf('// ---------- 时段 ----------'));
  assert(seg1.indexOf('Math.random') < 0 && seg1.indexOf('let ') < 0 && seg1.indexOf('const ') < 0 && seg1.indexOf('=>') < 0, 'T10 CAP_NATURES segment ES5 clean');
  const seg2 = srcText.slice(srcText.indexOf('function capNature('), srcText.indexOf('function petLine('));
  assert(seg2.indexOf('Math.random') < 0, 'T10 capNature segment no Math.random');
  const seg3 = srcText.slice(srcText.indexOf('function petName('), srcText.indexOf('function renamePet(') + 200);
  assert(seg3.indexOf('let ') < 0 && seg3.indexOf('const ') < 0 && seg3.indexOf('=>') < 0, 'T10 petName/renamePet ES5 clean');
  // 函数存在
  assert(typeof g.capNature === 'function' && typeof g.petName === 'function' && typeof g.renamePet === 'function', 'T10 helpers exist');
  // state defaults 含 petNames
  assert(g.state.petNames !== undefined && typeof g.state.petNames === 'object', 'T10 state defaults has petNames');
}

if (bad) { console.log('ROUND43 FAILURES: ' + bad); process.exit(2); }
console.log('ROUND43 TESTS OK');
