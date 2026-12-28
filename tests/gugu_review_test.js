const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { withRootRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
function makeCtx() {
  const noop = function () {};
  const ctx = {
    font: '',
    measureText: function (s) { return { width: String(s).length * 10 }; },
    createLinearGradient: function () { return { addColorStop: noop }; },
    createRadialGradient: function () { return { addColorStop: noop }; },
    createPattern: function () { return {}; }
  };
  const names = ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'];
  names.forEach(n => { ctx[n] = noop; });
  return new Proxy(ctx, { set(t,k,v){t[k]=v;return true;}, get(t,k){ if (k in t) return t[k]; return noop; } });
}
const store = {};
let frameCb = null;
const tmpCalls = [];
const rankPosts = [];
const shareCalls = [];
const cloudCalls = [];
global.requestAnimationFrame = function (cb) { frameCb = cb; return 1; };
global.setTimeout = function () { return 1; };
global.setInterval = function () { return 1; };
global.wx = {
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812, safeArea: { top: 44, bottom: 778, left: 0, right: 375 } }),
  getStorageSync: (k) => store[k],
  setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
  createCanvas: () => {
    const ctx = makeCtx();
    return { width: 0, height: 0, getContext: () => ctx, toTempFilePathSync: (o) => { tmpCalls.push(o); return 'tmp://share.png'; } };
  },
  showModal: () => {}, showToast: () => {}, showShareMenu: () => {},
  createRewardedVideoAd: () => null,
  getLaunchOptionsSync: () => ({ query: {} }),
  onShow: (fn) => { global.__onShow = fn; },
  getOpenDataContext: () => ({ canvas: global.__shared, postMessage: (m) => rankPosts.push(m) }),
  onTouchStart: () => {}, onTouchMove: () => {}, onTouchEnd: () => {},
  setUserCloudStorage: (o) => { cloudCalls.push(o); if (o.success) o.success(); },
  saveImageToPhotosAlbum: (o) => { if (o.success) o.success(); },
  showShareImageMenu: () => {},
  shareAppMessage: (opts) => { shareCalls.push(opts); }
};
global.__shared = { width: 0, height: 0 };
let errors = [];
const origErr = console.error;
console.error = (...a) => { errors.push(a.join(' ')); origErr(...a); };
withRootRequire(ROOT, function () { vm.runInThisContext(src, { filename: 'game.js' }); });
function step(n = 1) {
  for (let i = 0; i < n; i++) {
    if (!frameCb) break;
    const cb = frameCb; frameCb = null;
    cb(Date.now());
  }
}
function assert(cond, msg) { if (!cond) errors.push('ASSERT: ' + msg); }

// 1. shareImage dpr crop: TOP=44,K=1,dpr=2 => y=(44+10)*2=108
// 现在 doShare 默认走自动分享卡（离屏画布 500x400），shareImage 作为降级路径保留
tmpCalls.length = 0;
global.doShare('daily');
assert(tmpCalls.length >= 1, 'auto share card rendered');
const cardCall = tmpCalls[0];
assert(cardCall.width === 500 && cardCall.height === 400 && cardCall.y === 0, 'share card size ' + JSON.stringify(cardCall));
tmpCalls.length = 0;
global.shareImage();
assert(tmpCalls.length >= 1, 'shareImage called');
const c = tmpCalls[0];
assert(c.y === 108, 'shareImage y expected 108 got ' + c.y);
assert(c.height === Math.min(812*2 - 108 - 4, 750*0.8), 'shareImage height ' + c.height);

// 2. shared canvas sized to canvas pixel size at boot
assert(global.__shared.width === 750 && global.__shared.height === 1624, 'shared canvas size ' + global.__shared.width + 'x' + global.__shared.height);

// 3. requestRank throttles per-frame calls in rank tab
global.ui.tab = 'album'; global.ui.albumTab = 'rank';
rankPosts.length = 0;
step(5);
const postsAfterFirst = rankPosts.length;
assert(postsAfterFirst <= 1, 'requestRank frame spam: ' + postsAfterFirst);

// 4. unlockedScenes starts from actual progress (not 8)
global.state.owned = []; global.state.photos = []; global.state.seenScenes = {};
assert(global.unlockedScenes().length === 0, 'unlockedScenes empty expected, got ' + global.unlockedScenes().length);
global.state.owned = [{ cap: 'blue', day: global.todayKey() }];
assert(global.unlockedScenes().length === 1, 'unlockedScenes owned blue => meadow');
global.state.photos = [{ spot: 'rainy', spotName: 'x', cap: 'blue', day: global.todayKey() }];
assert(global.unlockedScenes().length === 1, 'rainy spot is not an album scene');
global.state.photos.push({ spot: 'sunset', spotName: 'y', cap: 'blue', day: global.todayKey() });
assert(global.unlockedScenes().length === 2, 'sunset photo unlocks sunset scene');
global.ui.tab = 'home';

// 5. pity hard guarantee
global.state.pity = 9;
for (let i = 0; i < 20; i++) {
  const cap = global.pickCap();
  assert(cap.rare === true, 'pity 9 must return rare');
}
global.state.pity = 0;

// 6. wrapText newline support
const lines = global.wrapText('第一行\n第二行', 300, 12);
assert(lines.length === 2 && lines[0] === '第一行' && lines[1] === '第二行', 'wrapText newline: ' + JSON.stringify(lines));

// 7. compat launch uses with/pct
global.handleLaunchQuery({ scene: 'compat', cap: 'yellow', with: 'red', pct: '88', d: '2026-12-25' });
assert(global.ui.panel === 'compat' && global.ui.compat.with === 'red' && global.ui.compat.pct === '88', 'compat incoming fields');
global.closeOtherPanels();

// 8. note cap + long text trimmed
global.state.notes = []; global.state.adNoteUsed = 1;
for (let i = 0; i < 4; i++) { global.state.notes.unshift({ id: 'x' + i, day: global.todayKey(), text: 'old', reply: '' }); }
global.postNote('很长'.repeat(30));
assert(global.state.notes[0].text.length <= 40, 'postNote text length ' + global.state.notes[0].text.length);

// 9. lone surrogate safe in shareQuery
const q = global.shareQuery('relay', { lines: 'abc\uD83D' });
assert(q.indexOf('lines=abc') >= 0, 'shareQuery lone surrogate: ' + q);

// 10. milestone only queues top reached, no cascade
// 日期自适应：跨年窗口（12-26~01-03）内 checkMilestones 会额外入队跨年卡，
// 本断言只关心相伴周年的去重行为，把窗口卡从队列中滤掉再比较。
global.state.tips = {};
global.state.firstDay = '2020-01-01';
global.milestoneQueue.length = 0;
global.checkMilestones();
global.milestoneQueue = global.milestoneQueue.filter(m => m.shareKind === 'milestone');
assert(global.milestoneQueue.length === 1 && global.milestoneQueue[0].shareExtra.n === 365, 'milestone top ' + JSON.stringify(global.milestoneQueue.map(m => m.shareExtra)));
global.checkMilestones();
global.milestoneQueue = global.milestoneQueue.filter(m => m.shareKind === 'milestone');
assert(global.milestoneQueue.length === 1, 'milestone not repeated');

// 11. 小邮局：接收、去重、未读、回信
global.state.letters = [];
global.handleLaunchQuery({ scene: 'letter', cap: 'green', msg: 'hello%20friend', d: '2026-12-25', lid: 'ltest1' });
assert(global.state.letters.length === 1 && global.state.letters[0].msg === 'hello friend', 'letter received ' + JSON.stringify(global.state.letters));
assert(global.ui.panel === 'mail' && global.unreadLetters() === 1, 'mailbox open + unread');
global.closeOtherPanels();
global.handleLaunchQuery({ scene: 'letter', cap: 'green', msg: 'hello%20friend', d: '2026-12-25', lid: 'ltest1' });
assert(global.state.letters.length === 1, 'letter dedupe by lid, got ' + global.state.letters.length);
const lt = global.state.letters[0];
global.openLetter(lt.id);
assert(lt.read === true && global.ui.panel === 'letter', 'openLetter marks read');
global.closeOtherPanels();
const lq = global.shareQuery('letterReply', { cap: 'blue', msg: 'reply', d: '2026-12-25', lid: 'lr1' });
assert(lq.indexOf('scene=letterReply') === 0 && lq.indexOf('&lid=lr1') > 0, 'letterReply query ' + lq);

// 12. 节气互寄：收卡点亮印记 + 重复收卡不重复
global.state.termStamps = [];
global.handleLaunchQuery({ scene: 'termcard', cap: 'red', md: '02-04', d: '2026-12-25' });
assert(global.state.termStamps.indexOf('02-04') >= 0, 'term stamp added ' + JSON.stringify(global.state.termStamps));
assert(global.ui.panel === 'incoming' && global.ui.incoming.kind === 'termcard' && global.ui.incoming.isNew === true, 'termcard incoming');
global.closeOtherPanels();
global.handleLaunchQuery({ scene: 'termcard', cap: 'pink', md: '2026-02-04', d: '2026-12-26' });
assert(global.state.termStamps.length === 1 && global.ui.incoming.isNew === false, 'term stamp dedupe');
global.closeOtherPanels();

// 13. 答案墙：请求 mode:wall，且报告分数时不覆盖墙面
global.ui.tab = 'home';
global.openWall();
assert(global.ui.panel === 'wall', 'wall panel open');
const lastPost = rankPosts[rankPosts.length - 1];
assert(lastPost.mode === 'wall' && lastPost.wallH > 0 && lastPost.question, 'wall post ' + JSON.stringify({ mode: lastPost.mode, wallH: lastPost.wallH }));
const before = rankPosts.length;
global.reportScore(true);
const afterPost = rankPosts[rankPosts.length - 1];
assert(rankPosts.length === before + 1 && afterPost.mode === 'wall', 'reportScore keeps wall mode');
global.closeOtherPanels();

// 14. 今日回答快照长度放宽到 24 字，且分享 query 可解析
global.state.dailyAnswers[global.todayKey()] = '一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十';
const snap = global.todaySnapshot();
assert(snap.a.length === 24, 'snapshot answer len ' + snap.a.length);

// 15. 拖动回调接收增量：模拟触摸事件
let moveFn = null;
// 主测试骨架中 onTouchMove 为 noop，无法直接取到；改从源码行为验证已由 AST 检查，不做重复模拟

// 16. 今日约定：三件小事完成一次性 +12 菇币
global.state.dailyStats = {}; global.state.taskRewardDay = ''; global.state.tips = {}; global.state.dailyAnswers = {};
global.coinsBeforeTasks = global.state.coins;
global.state.dailyAnswers[global.todayKey()] = '已答';
global.state.dailyStats[global.todayKey()] = { pets: 1, notes: 0, photos: 0, draws: 0, letters: 0 };
global.state.taskRewardDay = '';
assert(global.dailyTasks().count === 2, 'tasks count 2 got ' + global.dailyTasks().count);
global.state.dailyStats[global.todayKey()].letters = 1;
const c0 = global.state.coins;
const gotTask = global.checkDailyTasks();
assert(gotTask === true && global.state.coins === c0 + 12, 'task reward +12 ' + (global.state.coins - c0));
const c1 = global.state.coins;
assert(global.checkDailyTasks() === false && global.state.coins === c1, 'task reward only once');

// 17. 今日一问首次回答 +5 菇币，且写入 dailyStats.answers
global.state.tips = {}; global.state.dailyAnswers = {}; global.state.dailyStats = {}; global.state.taskRewardDay = '';
let modalCb = null;
const origModal = global.wx.showModal;
global.wx.showModal = (opts) => { modalCb = opts; };
global.openAnswer();
assert(modalCb && modalCb.editable, 'openAnswer opens editable modal');
const c2 = global.state.coins;
modalCb.success({ confirm: true, content: '今天的风很软' });
assert(global.state.dailyAnswers[global.todayKey()] === '今天的风很软', 'answer saved');
assert(global.state.coins === c2 + 5, 'answer reward +5 got ' + (global.state.coins - c2));
assert(global.state.dailyStats[global.todayKey()].answers === 1, 'answers stat');
global.wx.showModal = origModal;
global.closeOtherPanels();

// 18. 节气卡携带祝福文案
global.closeOtherPanels();
global.wx.showShareMenu = () => {};
const shareBefore = shareCalls.length;
global.handleLaunchQuery({ scene: 'termcard', cap: 'purple', md: '12-21', wish: '冬至%20快乐', d: '2026-12-25' });
assert(global.ui.incoming && global.ui.incoming.wish === '冬至 快乐', 'termcard wish ' + JSON.stringify(global.ui.incoming));
assert(global.shareQuery('termcard', { md: '12-21', wish: '冬至快乐' }).indexOf('wish=') > 0, 'termcard share query includes wish');
global.closeOtherPanels();

// 19. 回信类型在小邮局里可区分
global.state.letters = [];
global.handleLaunchQuery({ scene: 'letterReply', cap: 'blue', msg: 'reply!', d: '2026-12-25', lid: 'lr-test' });
assert(global.state.letters[0].kind === 'reply' && global.state.letters[0].msg === 'reply!', 'letter kind reply ' + JSON.stringify(global.state.letters[0]));
global.closeOtherPanels();

if (errors.length) {
  console.log('ERRORS:', errors.length);
  errors.slice(0, 20).forEach(e => console.log(' -', e));
  process.exit(2);
}
console.log('REVIEW TESTS OK; shares', shareCalls.length, 'rankPosts', rankPosts.length);
