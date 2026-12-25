// 一日一菇 · 小菇的慢日子
// 原生微信小游戏：纯 Canvas 2D + wx 本地存档，无外部资源依赖

// 兼容层注入优先（小程序壳），否则使用宿主原生 wx（小游戏运行时）
var WX = (typeof globalThis !== 'undefined' && globalThis.__guguWX)
  || (typeof getApp === 'function' && getApp() && getApp().gugu && getApp().gugu.wxAdapter)
  || (typeof wx !== 'undefined' && wx.__guguWX)
  || (typeof wx !== 'undefined' ? wx : {});
var sys = WX.getSystemInfoSync();
var dpr = sys.pixelRatio || 2;
var realW = sys.windowWidth;
var realH = sys.windowHeight;
var K = realW / 375;
var W = 375;
// 安全区：避开刘海与底部 Home Indicator（模拟器未上报时按全面屏兜底）
var safe = sys.safeArea || { top: 0, bottom: realH, left: 0, right: realW };
var tall = realH / realW > 1.9;
var topPx = Math.max(0, safe.top || sys.statusBarHeight || 0);
var botPx = Math.max(0, realH - (safe.bottom || realH));
if (topPx < 20 * K && tall) topPx = 44 * K;
if (botPx < 10 * K && tall) botPx = 34 * K;
var TOP = topPx / K;
var BOT = botPx / K;
var H = realH / K - TOP - BOT;

var canvas = WX.createCanvas();
canvas.width = Math.round(realW * dpr);
canvas.height = Math.round(realH * dpr);
var ctx = canvas.getContext('2d');

// ---------- 配色 ----------
var C = {
  cream: '#FBF6EE',
  paper: '#FFFDF9',
  ink: '#4A3B32',
  ink2: '#8B786B',
  line: '#EBDFD1',
  pink: '#E8837A',
  rose: '#F6DDD5',
  green: '#8FBE94',
  gold: '#E8B75B',
  shadow: 'rgba(94, 70, 52, 0.10)'
};
var FONT = '"PingFang SC", "Microsoft YaHei", "Helvetica Neue", sans-serif';

// ---------- 款式 ----------
var CAPS = [
  { id: 'red',    name: '莓果菇', hat: '#E7847B', spot: '#FFF5E6', trait: '爱做饭',   scene: 'kitchen', weight: 24, desc: '总在灶台边哼歌，把日子煮得香香的' },
  { id: 'blue',   name: '晴空菇', hat: '#7DB5E6', spot: '#FFFFFF', trait: '爱散步',   scene: 'meadow',  weight: 24, desc: '喜欢沿着小路数云，一朵、两朵、三朵' },
  { id: 'purple', name: '薰衣菇', hat: '#B89ADE', spot: '#FFF7EE', trait: '爱发呆',   scene: 'seaside', weight: 20, desc: '看海能看一下午，帽尖沾着淡淡的风' },
  { id: 'yellow', name: '奶黄菇', hat: '#F0C46A', spot: '#FFFBF0', trait: '爱晒太阳', scene: 'sunset',  weight: 14, desc: '追着最后一缕阳光搬家，暖烘烘的' },
  { id: 'green',  name: '苔苔菇', hat: '#8BC09A', spot: '#F7F3DF', trait: '爱探险',   scene: 'forest',  weight: 12, desc: '树影里总能翻出松果和奇怪的小石头' },
  { id: 'pink',   name: '桃桃菇', hat: '#F0A6BE', spot: '#FFF8F2', trait: '爱写便签', scene: 'coffee',  weight: 5,  desc: '把每一句轻轻的话都折成小纸条收好' },
  { id: 'star',   name: '星夜菇', hat: '#70699F', spot: '#F9E8B8', trait: '收集星星', scene: 'night',   weight: 2,  desc: '隐藏款 · 只在很安静的夜里把星星装进口袋', rare: true }
];

// ---------- 时段 ----------
var SLOTS = [
  { h: 6,  name: '暖阳初醒', act: '伸了个懒腰，帽尖还挂着露水', mood: '困乎乎', scene: 'morning' },
  { h: 8,  name: '慢慢早茶', act: '给自己泡了一杯热可可，窗外的风很轻', mood: '悠闲', scene: 'coffee' },
  { h: 10, name: '出门溜达', act: '沿着小路边走边数云朵，数到第七朵忘了', mood: '好奇', scene: 'meadow' },
  { h: 12, name: '准备午饭', act: '在小小的灶台前煮一锅蘑菇浓汤', mood: '元气', scene: 'kitchen' },
  { h: 14, name: '森林探险', act: '钻进树影里，找到了一颗很圆的松果', mood: '兴奋', scene: 'forest' },
  { h: 17, name: '看日落啦', act: '坐在山坡上等天空慢慢变成橘子色', mood: '安静', scene: 'sunset' },
  { h: 19, name: '海边发呆', act: '听海浪把一整天的疲惫轻轻卷走', mood: '松弛', scene: 'seaside' },
  { h: 22, name: '安眠时光', act: '盖好小被子，开始做软软的梦', mood: '困困', scene: 'night' }
];

var SCENES = [
  { id: 'morning', name: '清晨山坡' },
  { id: 'coffee',  name: '窗边咖啡' },
  { id: 'meadow',  name: '云朵草地' },
  { id: 'kitchen', name: '小小厨房' },
  { id: 'forest',  name: '松果森林' },
  { id: 'sunset',  name: '橘子日落' },
  { id: 'seaside', name: '蓝蓝海边' },
  { id: 'night',   name: '星光小屋' }
];

var PHOTO_SPOTS = [
  { id: 'rainy',   name: '雨天街角', unlock: '小雨伞' },
  { id: 'market',  name: '暖灯夜市', unlock: '灯笼串' },
  { id: 'desk',    name: '深夜书桌', unlock: '小台灯' },
  { id: 'sunset',  name: '橘子日落', unlock: '日落明信片' },
  { id: 'seaside', name: '蓝蓝海边', unlock: '贝壳' },
  { id: 'forest',  name: '松果森林', unlock: '松果' }
];

var QUICK_NOTES = [
  '今天也要慢慢来呀',
  '午饭吃了什么？',
  '给你留了一块小饼干',
  '外面下雨了吗',
  '有点累，抱抱你',
  '晚安，明天见'
];

var REPLY_POOL = [
  '收到啦，我把这句话折好放进帽子里了。',
  '嗯嗯，慢慢来，我等你就好。',
  '今天的风很软，适合想一想开心的事。',
  '菇听见了，悄悄在你这边坐了一会儿。',
  '小饼干分我一半好不好，我会留最大的那块。',
  '没有下雨呢，阳光刚好落在帽尖上。',
  '累的时候不用勉强，休息也算认真生活。',
  '我也想你了，不过我不着急，日子还长。'
];

var PET_LINES = [
  '帽尖轻轻晃了一下～',
  '它眯起眼睛，好像在笑',
  '菇菇往你这边挪了半步',
  '一小团软乎乎的安心',
  '它把今天的好心情分给你了'
];

var LIFE_EVENTS = [
  { title: '捡到一片银杏叶', line: '夹进便签本里，颜色像一小块太阳' },
  { title: '小松鼠来串门', line: '分了它半颗松果，它开心地转了三圈' },
  { title: '云朵像棉花糖', line: '躺下来看了很久，把时间看慢了一点' },
  { title: '风带来了咖啡香', line: '它吸了吸鼻子，决定今天走慢一点' },
  { title: '遇见一只慢吞吞的蜗牛', line: '和它比了一会儿谁更不着急' },
  { title: '雨停了，地上有小水洼', line: '踩了一下，溅起两朵亮晶晶的水花' },
  { title: '口袋里多了一颗小石子', line: '圆圆的，握着刚刚好' },
  { title: '路灯一盏盏亮起来', line: '它数到第 7 盏时，决定回家啦' },
  { title: '晒到了最软的一缕光', line: '帽尖暖烘烘的，像盖了层小毯子' },
  { title: '听见远处有人吹口哨', line: '跟着轻轻晃了晃帽檐' },
  { title: '花盆里冒出新芽', line: '它蹲下来认真看了整整五分钟' },
  { title: '今天的月亮很圆', line: '把它悄悄画进了今晚的梦里' }
];

var BOND_LEVELS = [
  { min: 0,  name: '初见', word: '它还有点害羞，帽尖轻轻歪了歪' },
  { min: 8,  name: '熟悉', word: '开始记得你摸摸它的手感了' },
  { min: 24, name: '黏人', word: '一看见你来，就往屏幕边挪半步' },
  { min: 48, name: '知己', word: '不用说话，它也知道今天想被陪着' }
];

// ---------- 工具 ----------
function pad2(n) { return n < 10 ? '0' + n : '' + n; }
function todayKey(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
function weekName(d) {
  var a = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return a[d.getDay()];
}
function slotIndex(hour) {
  var idx = 0;
  for (var i = 0; i < SLOTS.length; i++) if (hour >= SLOTS[i].h) idx = i;
  return idx;
}
function hashStr(s) {
  var h = 2166136261;
  for (var i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0);
}
function randBy(seed) {
  var x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}
function lifeEvent(seed) { return LIFE_EVENTS[seed % LIFE_EVENTS.length]; }
function bondInfo(n) {
  var out = BOND_LEVELS[0];
  for (var i = 0; i < BOND_LEVELS.length; i++) if (n >= BOND_LEVELS[i].min) out = BOND_LEVELS[i];
  return out;
}
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function capById(id) {
  for (var i = 0; i < CAPS.length; i++) if (CAPS[i].id === id) return CAPS[i];
  return CAPS[0];
}
function rr(x, y, w, h, r) {
  w = Math.max(0, w); h = Math.max(0, h);
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function fillRR(x, y, w, h, r, fill, stroke, lw) {
  rr(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
}
function text(str, x, y, size, color, align, weight) {
  ctx.font = (weight || 'normal') + ' ' + size + 'px ' + FONT;
  ctx.fillStyle = color || C.ink;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function wrapText(str, maxW, size) {
  ctx.font = 'normal ' + size + 'px ' + FONT;
  var lines = [], line = '';
  for (var i = 0; i < str.length; i++) {
    var t = line + str[i];
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = str[i]; }
    else line = t;
  }
  if (line) lines.push(line);
  return lines;
}
function drawTextLines(str, x, y, maxW, size, color, lineH, align, weight) {
  var lines = wrapText(str, maxW, size);
  for (var i = 0; i < lines.length; i++) {
    text(lines[i], x, y + i * (lineH || size * 1.5), size, color, align, weight);
  }
  return lines.length;
}

// ---------- 存档 ----------
var SAVE_KEY = 'gugu_days_save_v1';
var state = {
  coins: 40,
  owned: [],
  active: null,
  notes: [],
  photos: [],
  props: [],
  petCount: 0,
  noteCount: 0,
  drawCount: 0,
  pity: 0,
  adCoinUsed: 0,
  adNoteUsed: 0,
  freeDraw: true,
  lastSign: '',
  firstDay: todayKey(),
  lastOpen: ''
};
try {
  var raw = WX.getStorageSync(SAVE_KEY);
  if (raw && typeof raw === 'object') {
    for (var k in state) if (raw[k] !== undefined) state[k] = raw[k];
  }
} catch (e) {}
function save() {
  try { WX.setStorageSync(SAVE_KEY, state); } catch (e) {}
  reportScore(false);
}

// ---------- 微信能力：普通转发 ----------
var SHARE_DAY = todayKey();
function shareTitle(kind) {
  var cap = capById(state.active || 'blue');
  var slot = SLOTS[slotIndex(new Date().getHours())];
  if (kind === 'unlock') return '终于遇见「' + cap.name + '」！它正在小菇的慢日子里过日子';
  if (kind === 'photo') return '带 ' + cap.name + ' 拍了张合影，今天的风很软～';
  return '我的 ' + cap.name + ' 正在' + slot.name + '，来陪它坐一会儿吧';
}
function shareImage() {
  try {
    if (canvas.toTempFilePathSync) {
      var topPx = Math.round(TOP * K);
      var h = Math.min(canvas.height - topPx - 20, Math.round(realW * dpr * 0.8));
      return canvas.toTempFilePathSync({
        x: 0, y: topPx + Math.round(10 * dpr),
        width: canvas.width, height: Math.max(100, h),
        destWidth: 500, destHeight: 400
      });
    }
  } catch (e) {}
  return '';
}
function doShare(kind) {
  var opts = {
    title: shareTitle(kind),
    query: 'scene=' + (kind || 'daily') + '&cap=' + (state.active || 'blue') + '&d=' + SHARE_DAY,
    imageUrl: shareImage()
  };
  try {
    if (WX.shareAppMessage) WX.shareAppMessage(opts);
    else showToast('分享卡片：' + opts.title);
  } catch (e) { showToast('分享卡片已准备好'); }
}
try {
  if (WX.showShareMenu) WX.showShareMenu({ menus: ['shareAppMessage'] });
  if (WX.onShareAppMessage) WX.onShareAppMessage(function () {
    return { title: shareTitle('menu'), imageUrl: shareImage(), query: 'scene=menu' };
  });
} catch (e) {}

// ---------- 微信能力：激励视频（待开通流量主后替换真实 adUnitId） ----------
var AD_UNIT_REWARDED = 'adunit-rewarded-placeholder';
var rewardedAd = null;
var adPlaying = false;
var adPendingReward = null;
function initRewardedAd() {
  try {
    if (!WX.createRewardedVideoAd) return;
    rewardedAd = WX.createRewardedVideoAd({ adUnitId: AD_UNIT_REWARDED });
    rewardedAd.onLoad(function () {});
    rewardedAd.onError(function () {});
    rewardedAd.onClose(function (res) {
      var ended = (res && res.isEnded) || res === undefined;
      var reward = adPendingReward;
      adPendingReward = null;
      adPlaying = false;
      if (ended && reward) reward();
      else if (!ended) showToast('要看完视频才能领奖励哦');
    });
  } catch (e) { rewardedAd = null; }
}
function watchAdFor(rewardFn) {
  if (adPlaying) return;
  if (!rewardedAd) { showToast('当前环境暂不支持激励视频'); return; }
  adPendingReward = rewardFn;
  adPlaying = true;
  function fail() {
    adPlaying = false;
    adPendingReward = null;
    showToast('暂无可用广告，请稍后再试');
  }
  function retry() {
    try {
      if (rewardedAd && rewardedAd.load) rewardedAd.load().then(function () { return rewardedAd.show(); }).catch(fail);
      else fail();
    } catch (e) { fail(); }
  }
  var p = null;
  try { p = rewardedAd.show(); } catch (e) {}
  if (p && p.then) p.then(null, retry); else retry();
}
initRewardedAd();

// ---------- 微信能力：开放数据域好友榜 ----------
var openCtx = null, sharedCanvas = null;
try {
  if (WX.getOpenDataContext) {
    openCtx = WX.getOpenDataContext();
    sharedCanvas = openCtx.canvas || null;
  }
} catch (e) {}
function scoreOf() {
  var days = 1;
  try {
    days = Math.max(1, Math.floor((Date.now() - new Date(state.firstDay + 'T00:00:00').getTime()) / 86400000) + 1);
  } catch (e) {}
  return state.owned.length * 100 + unlockedScenes().length * 20 + days * 10 + Math.floor(state.petCount / 8);
}
var lastReport = 0;
function requestRank() {
  if (!openCtx) return;
  try {
    openCtx.postMessage({
      type: 'render',
      score: scoreOf(),
      TOP: TOP, K: K, dpr: dpr, H: H, W: W, navH: navH,
      rankY: 128, rankH: Math.max(220, H - navH - 142),
      pixelW: canvas.width, pixelH: canvas.height
    });
  } catch (e) {}
}
function reportScore(force) {
  if (!WX.setUserCloudStorage) return;
  var now = Date.now();
  if (!force && now - lastReport < 20000) return;
  lastReport = now;
  try {
    WX.setUserCloudStorage({
      KVDataList: [{ key: 'guguScore', value: String(scoreOf()) }],
      success: function () { requestRank(); },
      fail: function () {}
    });
  } catch (e) {}
}
function dailyRefresh() {
  var td = todayKey();
  if (state.lastOpen !== td) {
    state.lastOpen = td;
    state.freeDraw = true;
    state.adCoinUsed = 0;
    state.adNoteUsed = 0;
    state.coins += 10;
    save();
  }
}
dailyRefresh();

// ---------- 界面状态 ----------
var ui = {
  tab: 'home',
  albumTab: 'caps',
  slotOverride: -1,
  boxPhase: 'idle', // idle | shake | reveal
  boxTimer: 0,
  revealCap: null,
  isNew: false,
  inputOpen: false,
  notesScroll: 0,
  photoSpot: 0,
  toast: '',
  toastTimer: 0,
  pendingReply: 0
};
var particles = [];
var anim = { t: 0, blink: 0, heart: 0 };
var navH = 70;
var hotspots = [];

function addHot(x, y, w, h, fn) { hotspots.push({ x: x, y: y, w: w, h: h, fn: fn }); }
function showToast(msg) { ui.toast = msg; ui.toastTimer = 2.2; }
function burst(x, y, color, n) {
  for (var i = 0; i < (n || 10); i++) {
    var a = (Math.PI * 2 * i) / (n || 10) + Math.random() * 0.5;
    var sp = 35 + Math.random() * 70;
    particles.push({
      x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
      life: 0.9 + Math.random() * 0.5, max: 1.4, size: 3 + Math.random() * 4,
      color: color || C.pink, type: i % 3 === 0 ? 'heart' : 'dot'
    });
  }
}

// ---------- 场景绘制 ----------
function skyGrad(x, y, w, h, top, bot) {
  var g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, top);
  g.addColorStop(1, bot);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}
function drawCloud(cx, cy, s, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha || 0.9;
  ctx.fillStyle = '#FFFDF8';
  ctx.beginPath();
  ctx.arc(cx - 18 * s, cy + 4 * s, 13 * s, 0, Math.PI * 2);
  ctx.arc(cx, cy - 3 * s, 18 * s, 0, Math.PI * 2);
  ctx.arc(cx + 20 * s, cy + 4 * s, 13 * s, 0, Math.PI * 2);
  ctx.rect(cx - 20 * s, cy + 4 * s, 42 * s, 13 * s);
  ctx.fill();
  ctx.restore();
}
function drawHill(y, color, amp, phase) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-10, 400);
  for (var x = -10; x <= 390; x += 12) {
    ctx.lineTo(x, y + Math.sin(x * 0.018 + phase) * amp);
  }
  ctx.lineTo(390, 400);
  ctx.closePath();
  ctx.fill();
}
function drawTree(x, y, s, leaf) {
  ctx.fillStyle = '#A47C62';
  fillRR(x - 4 * s, y - 34 * s, 8 * s, 36 * s, 3 * s, '#A47C62');
  ctx.fillStyle = leaf || '#8DB892';
  ctx.beginPath();
  ctx.arc(x, y - 44 * s, 20 * s, 0, Math.PI * 2);
  ctx.arc(x - 13 * s, y - 34 * s, 14 * s, 0, Math.PI * 2);
  ctx.arc(x + 13 * s, y - 34 * s, 14 * s, 0, Math.PI * 2);
  ctx.fill();
}
function drawHouse(x, y, s) {
  fillRR(x, y - 34 * s, 46 * s, 34 * s, 4 * s, '#F5E4CC');
  ctx.fillStyle = '#D98F7C';
  ctx.beginPath();
  ctx.moveTo(x - 6 * s, y - 34 * s);
  ctx.lineTo(x + 23 * s, y - 58 * s);
  ctx.lineTo(x + 52 * s, y - 34 * s);
  ctx.closePath();
  ctx.fill();
  fillRR(x + 17 * s, y - 22 * s, 12 * s, 22 * s, 4 * s, '#B98A6A');
}
function drawSun(cx, cy, r, color) {
  ctx.save();
  ctx.fillStyle = color || '#FFE3A3';
  ctx.globalAlpha = 0.25;
  ctx.beginPath(); ctx.arc(cx, cy, r * 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function drawStars(t, count) {
  for (var i = 0; i < count; i++) {
    var sx = 20 + randBy(i + 31) * 335;
    var sy = 12 + randBy(i + 91) * 140;
    var a = 0.35 + 0.55 * Math.abs(Math.sin(t * 1.6 + i * 2.1));
    ctx.globalAlpha = a;
    ctx.fillStyle = '#FFF6D8';
    ctx.beginPath(); ctx.arc(sx, sy, 1 + randBy(i + 7) * 1.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawFlowers(y, seed) {
  var cols = ['#F6D3D0', '#F5E4A8', '#FFFFFF'];
  for (var i = 0; i < 9; i++) {
    var fx = 18 + randBy(seed + i * 3) * 340;
    var fy = y + randBy(seed + i * 5) * 34;
    ctx.fillStyle = cols[i % 3];
    ctx.beginPath(); ctx.arc(fx, fy, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#E8B75B';
    ctx.beginPath(); ctx.arc(fx, fy, 1.2, 0, Math.PI * 2); ctx.fill();
  }
}

function drawScene(x, y, w, h, scene, t) {
  ctx.save();
  rr(x, y, w, h, 22);
  ctx.clip();
  var cx = x + w / 2;
  var groundY = y + h * 0.72;

  if (scene === 'night') {
    skyGrad(x, y, w, h, '#33385D', '#5A5D86');
    drawStars(t, 22);
    drawSun(x + w - 55, y + 52, 18, '#FFF1C4');
    drawHill(groundY + 16, '#454C70', 8, 1.2);
    drawHouse(x + 32, groundY + 40, 0.9);
    fillRR(x + 48, groundY + 21, 10, 18, 2, '#F9DF9F');
    drawHill(groundY + 46, '#5C617D', 6, 3);
  } else if (scene === 'sunset') {
    skyGrad(x, y, w, h, '#F7C4A8', '#FBE4BE');
    drawSun(cx + 70, y + h * 0.44, 30, '#FFD48C');
    drawCloud(x + 70 + Math.sin(t * 0.25) * 9, y + 62, 0.9, 0.65);
    drawCloud(x + 265 - Math.sin(t * 0.2) * 7, y + 92, 0.7, 0.5);
    drawHill(groundY + 2, '#DFAE92', 10, 0.6);
    drawHill(groundY + 34, '#C79683', 8, 2.4);
    drawHill(groundY + 60, '#E9C5A3', 6, 1);
    ctx.strokeStyle = 'rgba(138,104,92,0.55)'; ctx.lineWidth = 1.4;
    for (var b = 0; b < 3; b++) {
      var bx2 = x + 40 + b * 26 + ((t * 8) % 60);
      var by2 = y + 86 + Math.sin(b * 1.4) * 9;
      ctx.beginPath();
      ctx.moveTo(bx2 - 6, by2); ctx.quadraticCurveTo(bx2 - 3, by2 - 4, bx2, by2);
      ctx.quadraticCurveTo(bx2 + 3, by2 - 4, bx2 + 6, by2);
      ctx.stroke();
    }
  } else if (scene === 'seaside') {
    skyGrad(x, y, w, h, '#BFE7F2', '#F3F6E8');
    drawSun(x + w - 58, y + 48, 22, '#FFF0B8');
    drawCloud(x + 80 + Math.sin(t * 0.3) * 10, y + 55, 0.85, 0.95);
    ctx.fillStyle = '#8BCBD8';
    ctx.fillRect(x, groundY - 12, w, y + h - groundY + 12);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    for (var i = 0; i < 4; i++) {
      var wy = groundY + 8 + i * 22;
      ctx.beginPath();
      for (var wx = x; wx <= x + w; wx += 10) {
        var yy = wy + Math.sin(wx * 0.05 + t * 1.8 + i) * 3;
        if (wx === x) ctx.moveTo(wx, yy); else ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#FFFDF6';
    ctx.beginPath();
    ctx.moveTo(x + 276, groundY - 14); ctx.lineTo(x + 276, groundY - 36);
    ctx.lineTo(x + 292, groundY - 14); ctx.closePath(); ctx.fill();
    fillRR(x + 266, groundY - 14, 34, 7, 3, '#C99C7C');
    ctx.fillStyle = '#F3E3C4';
    ctx.beginPath();
    ctx.moveTo(x, groundY + 65);
    ctx.quadraticCurveTo(cx, groundY + 38, x + w, groundY + 72);
    ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#F6D8C4';
    ctx.beginPath(); ctx.arc(x + 58, groundY + 62, 8, Math.PI, Math.PI * 2); ctx.fill();
  } else if (scene === 'forest') {
    skyGrad(x, y, w, h, '#D9ECD9', '#F3F5DF');
    drawCloud(x + 90 + Math.sin(t * 0.2) * 8, y + 50, 0.75, 0.8);
    drawHill(groundY + 10, '#B9D6AE', 8, 0.4);
    drawTree(x + 44, groundY + 46, 1.05, '#8EBB91');
    drawTree(x + 300, groundY + 42, 1.15, '#7FAF86');
    drawTree(x + 250, groundY + 26, 0.7, '#A0C89A');
    drawHill(groundY + 52, '#A6C99C', 6, 2);
    drawFlowers(groundY + 62, 12);
    for (var f = 0; f < 7; f++) {
      var fx2 = x + 26 + randBy(f + 61) * 290 + Math.sin(t * 0.8 + f) * 6;
      var fy2 = y + 88 + randBy(f + 71) * 130 + Math.cos(t * 1.1 + f) * 5;
      ctx.globalAlpha = 0.35 + 0.45 * Math.abs(Math.sin(t * 1.7 + f * 2));
      ctx.fillStyle = '#FFF2B0';
      ctx.beginPath(); ctx.arc(fx2, fy2, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (scene === 'kitchen') {
    skyGrad(x, y, w, h, '#F8E9D6', '#FDF3E4');
    ctx.fillStyle = '#F2DFC6';
    ctx.fillRect(x, y + 30, w, h * 0.5);
    for (var sx = x + 24; sx < x + w; sx += 64) {
      fillRR(sx, y + 48, 46, 42, 6, '#FBF4E7', '#E6D3BC', 1.5);
      ctx.strokeStyle = '#E6D3BC'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(sx, y + 69); ctx.lineTo(sx + 46, y + 69); ctx.stroke();
    }
    var kTop = Math.min(groundY + 16, y + h - 10);
    fillRR(x, kTop, w, y + h - kTop, 0, '#E7CFAF');
    fillRR(x + 210, groundY - 12, 95, 30, 6, '#D7B48E');
    drawSun(x + 285, y + 24, 12, '#FFE5AD');
  } else if (scene === 'coffee') {
    skyGrad(x, y, w, h, '#EFE4D6', '#FBF4E8');
    fillRR(x + 42, y + 26, 130, 150, 10, '#FFFBF2', '#D9C6AF', 3);
    ctx.strokeStyle = '#D9C6AF'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + 107, y + 26); ctx.lineTo(x + 107, y + 176); ctx.stroke();
    drawSun(x + 245, y + 60, 20, '#FFE7B0');
    var cTop = Math.min(groundY + 22, y + h - 10);
    fillRR(x, cTop, w, y + h - cTop, 0, '#DFC7A9');
    fillRR(x + 40, groundY + 22, 265, 14, 6, '#C9A884');
  } else if (scene === 'rainy') {
    skyGrad(x, y, w, h, '#A9BAC8', '#CFD9DE');
    drawCloud(x + 130, y + 48, 1.3, 0.9);
    for (var r = 0; r < 28; r++) {
      var rx = x + randBy(r * 3 + 1) * w;
      var ry = y + ((randBy(r * 5 + 2) * h + t * 90) % h);
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + 9); ctx.stroke();
    }
    drawHill(groundY + 26, '#9CBBA6', 5, 1);
  } else if (scene === 'market') {
    skyGrad(x, y, w, h, '#4A4A6B', '#7E6A7A');
    drawStars(t, 12);
    for (var l = 0; l < 7; l++) {
      var lx = x + 30 + l * 48;
      ctx.strokeStyle = 'rgba(255,240,210,0.6)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y + 40); ctx.lineTo(x + w, y + 40); ctx.stroke();
      ctx.fillStyle = l % 2 ? '#F3B27A' : '#E8837A';
      ctx.beginPath(); ctx.ellipse(lx, y + 64, 10, 13, 0, 0, Math.PI * 2); ctx.fill();
    }
    drawHill(groundY + 30, '#5C566E', 4, 1);
  } else if (scene === 'desk') {
    skyGrad(x, y, w, h, '#4C4F68', '#6B6475');
    drawStars(t, 10);
    var dTop = Math.min(groundY + 22, y + h - 10);
    fillRR(x, dTop, w, y + h - dTop, 0, '#B99574');
    ctx.fillStyle = 'rgba(255,224,155,0.20)';
    ctx.beginPath(); ctx.moveTo(x + 285, y + 70); ctx.lineTo(x + 170, groundY + 24);
    ctx.lineTo(x + 330, groundY + 24); ctx.closePath(); ctx.fill();
    fillRR(x + 270, y + 52, 22, 28, 4, '#F6D89B');
    fillRR(x + 278, y + 80, 6, groundY - y - 54, 2, '#D6B897');
  } else {
    // morning / meadow
    skyGrad(x, y, w, h, '#CBE6EE', '#F9F2DC');
    drawSun(x + w - 62, y + 54, 20, '#FFE5A6');
    drawCloud(x + 78 + Math.sin(t * 0.25) * 10, y + 56, 0.85, 0.95);
    drawCloud(x + 250 - Math.sin(t * 0.2) * 8, y + 92, 0.6, 0.75);
    drawHill(groundY + 10, '#C2DEC0', 10, 0.5);
    drawHill(groundY + 40, '#A5CCA2', 8, 2.1);
    drawFlowers(groundY + 54, 5);
    for (var bf = 0; bf < 2; bf++) {
      var bfx = x + 68 + bf * 190 + Math.sin(t * 1.2 + bf * 2) * 18;
      var bfy = y + 118 + bf * 26 + Math.cos(t * 1.6 + bf) * 9;
      var flap = 0.5 + 0.5 * Math.sin(t * 12 + bf);
      ctx.fillStyle = bf ? '#F8D2C6' : '#F7E4A8';
      ctx.beginPath(); ctx.ellipse(bfx - 3 * flap, bfy, 4 * flap + 1, 5, -0.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(bfx + 3 * flap, bfy, 4 * flap + 1, 5, 0.3, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
  rr(x, y, w, h, 22);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// ---------- 蘑菇绘制 ----------
function drawMushroom(cx, cy, s, cap, t, opts) {
  opts = opts || {};
  var breath = Math.sin(t * 2.2) * 0.025 + 1;
  var floatY = Math.sin(t * 1.6) * 2.5;
  var blink = (Math.sin(t * 0.9) > 0.986) || opts.blink;
  var mood = opts.mood || 'calm';

  ctx.save();
  ctx.translate(cx, cy + floatY);
  ctx.scale(s * breath, s * breath);

  // 影子
  ctx.fillStyle = 'rgba(74,59,50,0.12)';
  ctx.beginPath(); ctx.ellipse(0, 48, 40, 9, 0, 0, Math.PI * 2); ctx.fill();

  // 脚
  ctx.fillStyle = '#EFE2CF';
  ctx.beginPath(); ctx.ellipse(-16, 43, 9, 5, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(16, 43, 9, 5, 0.2, 0, Math.PI * 2); ctx.fill();

  // 菌柄
  ctx.fillStyle = '#FFF8EC';
  ctx.beginPath();
  ctx.moveTo(-24, 38);
  ctx.quadraticCurveTo(-28, 2, -20, -14);
  ctx.lineTo(20, -14);
  ctx.quadraticCurveTo(28, 2, 24, 38);
  ctx.quadraticCurveTo(0, 46, -24, 38);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#EADBC7'; ctx.lineWidth = 1.4; ctx.stroke();

  // 小手
  var arm = Math.sin(t * 2.4) * 3;
  ctx.fillStyle = '#FFF8EC';
  ctx.beginPath(); ctx.ellipse(-28, 14 + arm, 8, 5, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(28, 14 - arm, 8, 5, 0.5, 0, Math.PI * 2); ctx.fill();

  // 菌褶底
  ctx.fillStyle = '#E9D4BC';
  ctx.beginPath(); ctx.ellipse(0, -12, 46, 11, 0, 0, Math.PI * 2); ctx.fill();

  // 伞盖（带毛茸茸边）
  var capColor = cap.hat || C.pink;
  ctx.save();
  ctx.shadowColor = 'rgba(74,59,50,0.12)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = capColor;
  ctx.beginPath();
  ctx.moveTo(-50, -10);
  ctx.bezierCurveTo(-52, -54, -28, -74, 0, -74);
  ctx.bezierCurveTo(28, -74, 52, -54, 50, -10);
  ctx.quadraticCurveTo(0, -2, -50, -10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 绒毛边
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.4;
  for (var i = 0; i < 22; i++) {
    var ang = Math.PI + (Math.PI * i) / 21;
    var fx = Math.cos(ang) * 50;
    var fy = -10 + Math.sin(ang) * 48;
    ctx.beginPath();
    ctx.moveTo(fx * 0.95, fy);
    ctx.lineTo(fx * 1.05, fy - 3);
    ctx.stroke();
  }

  // 高光
  ctx.save();
  ctx.globalAlpha = 0.32;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.ellipse(-20, -50, 15, 7, -0.45, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // 斑点
  ctx.fillStyle = cap.spot || '#FFF5E6';
  var spots = [[-26, -34, 7], [-4, -55, 9], [22, -38, 6], [8, -24, 4.5], [-36, -18, 4]];
  for (var j = 0; j < spots.length; j++) {
    ctx.beginPath(); ctx.ellipse(spots[j][0], spots[j][1], spots[j][2], spots[j][2] * 0.8, 0.2, 0, Math.PI * 2); ctx.fill();
  }

  // 眼睛
  if (blink) {
    ctx.strokeStyle = '#4A3B32'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-14, 9); ctx.lineTo(-6, 9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, 9); ctx.lineTo(14, 9); ctx.stroke();
  } else {
    ctx.fillStyle = '#4A3B32';
    ctx.beginPath(); ctx.ellipse(-10, 9, 3.2, 4.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(10, 9, 3.2, 4.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(-11, 7.5, 1.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(9, 7.5, 1.2, 0, Math.PI * 2); ctx.fill();
  }

  // 腮红
  ctx.fillStyle = 'rgba(235,140,135,0.38)';
  ctx.beginPath(); ctx.ellipse(-19, 17, 6, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(19, 17, 6, 3.5, 0, 0, Math.PI * 2); ctx.fill();

  // 嘴
  ctx.strokeStyle = '#8B6D5C'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  ctx.beginPath();
  if (mood === 'sleepy') {
    ctx.arc(0, 20, 2.5, 0, Math.PI);
  } else {
    ctx.arc(0, 17, 4, 0.2, Math.PI - 0.2);
  }
  ctx.stroke();

  // 道具
  var prop = opts.prop || '';
  if (prop === 'pot') {
    fillRR(-44, 24, 26, 18, 5, '#C99078');
    ctx.strokeStyle = '#FFF5E6'; ctx.lineWidth = 2;
    var st = (t * 18) % 14;
    ctx.beginPath(); ctx.moveTo(-38, 20 - st); ctx.quadraticCurveTo(-34, 14 - st, -30, 20 - st); ctx.stroke();
  } else if (prop === 'cup') {
    fillRR(24, 16, 18, 16, 4, '#FFFDF8', '#D9C6AF', 1.5);
    ctx.strokeStyle = '#D9C6AF'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(20, 22 - (t * 12) % 10); ctx.quadraticCurveTo(24, 16 - (t * 12) % 10, 27, 22 - (t * 12) % 10); ctx.stroke();
  } else if (prop === 'umbrella') {
    ctx.strokeStyle = '#9C7D66'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(36, 52); ctx.lineTo(36, -8); ctx.stroke();
    ctx.fillStyle = '#E8837A';
    ctx.beginPath(); ctx.arc(36, -8, 26, Math.PI, Math.PI * 2); ctx.fill();
  } else if (prop === 'pinecone') {
    ctx.fillStyle = '#B98A62';
    ctx.beginPath(); ctx.ellipse(32, 28, 9, 12, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8E6748'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(26, 22); ctx.lineTo(38, 30); ctx.moveTo(28, 29); ctx.lineTo(38, 35); ctx.stroke();
  } else if (prop === 'blanket') {
    fillRR(-36, 22, 72, 22, 10, '#D8E3F5', '#B9CBE6', 1.2);
  } else if (prop === 'star') {
    var sy = -82 + Math.sin(t * 2) * 4;
    ctx.fillStyle = '#F7D98A';
    ctx.beginPath();
    for (var q = 0; q < 10; q++) {
      var a = -Math.PI / 2 + (Math.PI * q) / 5;
      var r = q % 2 === 0 ? 9 : 4;
      var px = 34 + Math.cos(a) * r, py = sy + Math.sin(a) * r;
      if (q === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  } else if (prop === 'note') {
    ctx.save(); ctx.translate(30, 6); ctx.rotate(0.2);
    fillRR(-10, -10, 20, 20, 2, '#FFF8DC', '#E7D8A8', 1);
    ctx.restore();
  }
  ctx.restore();
}

// ---------- 通用组件 ----------
function drawHeader(sub) {
  ctx.fillStyle = C.cream;
  ctx.fillRect(0, -TOP, W, H + TOP + BOT);
  text(sub || '小菇的慢日子', 18, 29, 20, C.ink, 'left', 'bold');
  var d = new Date();
  text((d.getMonth() + 1) + '月' + d.getDate() + '日 ' + weekName(d), 18, 57, 11, C.ink2);
  // 避开右上角微信系统胶囊（y < 44 不放自定义控件）
  fillRR(W - 190, 46, 74, 24, 12, '#F8E9E1', '#EAD3C8', 1);
  text('✦ 晒一晒', W - 153, 58, 10.5, '#B06D5F', 'center', 'bold');
  addHot(W - 190, 46, 74, 24, function () { doShare('daily'); });
  fillRR(W - 108, 46, 90, 24, 12, '#FFF3DC', '#F0DFC0', 1);
  ctx.fillStyle = C.gold;
  ctx.beginPath(); ctx.arc(W - 94, 58, 6, 0, Math.PI * 2); ctx.fill();
  text('' + state.coins, W - 82, 58, 12.5, '#9A6E34', 'left', 'bold');
  ctx.strokeStyle = C.line; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, 74); ctx.lineTo(W, 74); ctx.stroke();
}

function drawButton(x, y, w, h, label, bg, fg, size, fn) {
  fillRR(x, y + 2, w, h, 14, 'rgba(94,70,52,0.08)');
  fillRR(x, y, w, h, 14, bg || C.pink);
  text(label, x + w / 2, y + h / 2, size || 14, fg || '#FFFFFF', 'center', 'bold');
  addHot(x, y, w, h, fn);
}

function drawTabbar() {
  var y = H - navH;
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, y, W, navH + BOT);
  ctx.strokeStyle = C.line; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  var tabs = [
    { k: 'home',  label: '小日子', icon: '菇' },
    { k: 'blind', label: '抽盲盒', icon: '盒' },
    { k: 'notes', label: '便签墙', icon: '签' },
    { k: 'album', label: '图鉴',   icon: '集' }
  ];
  for (var i = 0; i < tabs.length; i++) {
    var tx = 18 + i * 90;
    var on = ui.tab === tabs[i].k;
    if (on) fillRR(tx + 3, y + 7, 84, 56, 14, '#F8EDE1');
    var col = on ? C.pink : '#B9A89A';
    fillRR(tx + 31, y + 12, 28, 24, 8, col);
    text(tabs[i].icon, tx + 45, y + 24, 12, '#FFFFFF', 'center', 'bold');
    text(tabs[i].label, tx + 45, y + 49, 11, on ? C.ink : C.ink2, 'center', on ? 'bold' : 'normal');
    (function (k) { addHot(tx, y, 90, navH + BOT, function () { ui.tab = k; ui.notesScroll = 0; }); })(tabs[i].k);
  }
}

function drawToast() {
  if (ui.toastTimer <= 0) return;
  var a = clamp(ui.toastTimer, 0, 1);
  ctx.save();
  ctx.globalAlpha = a;
  var tw = Math.min(300, ctx.measureText(ui.toast).width + 40);
  ctx.font = '13px ' + FONT;
  tw = clamp(ctx.measureText(ui.toast).width + 40, 120, 320);
  fillRR((W - tw) / 2, 88, tw, 38, 19, 'rgba(74,59,50,0.88)');
  text(ui.toast, W / 2, 107, 13, '#FFFDF9', 'center');
  ctx.restore();
}

// ---------- 首页：小日子 ----------
function drawHome(t) {
  drawHeader('小菇的慢日子');
  var now = new Date();
  var realIdx = slotIndex(now.getHours());
  var si = ui.slotOverride >= 0 ? ui.slotOverride : realIdx;
  var slot = SLOTS[si];
  var daySeed = hashStr(todayKey() + '|' + si);
  var cap = capById(state.active || (state.owned[0] && state.owned[0].cap) || 'blue');

  var cardY = 84;
  var cardH = Math.min(286, Math.max(220, H - 410));
  drawScene(16, cardY, 343, cardH, slot.scene, t);

  // 状态胶囊
  fillRR(28, cardY + 12, 88, 24, 12, 'rgba(255,253,249,0.88)');
  text(slot.name, 72, cardY + 24, 11, C.ink, 'center', 'bold');
  fillRR(122, cardY + 12, 62, 24, 12, 'rgba(255,253,249,0.75)');
  text(slot.mood, 153, cardY + 24, 11, C.ink2, 'center');
  fillRR(277, cardY + 12, 70, 24, 12, 'rgba(255,253,249,0.88)');
  text(cap.name, 312, cardY + 24, 11, C.ink, 'center', 'bold');
  var ev = lifeEvent(daySeed);
  fillRR(28, cardY + 42, 118, 20, 10, 'rgba(255,253,249,0.92)');
  text('✦ ' + ev.title, 35, cardY + 52, 9.5, '#7A6353');

  var mx = 187;
  var my = cardY + cardH * 0.56;
  var ms = Math.min(1.1, cardH / 270);
  var prop = slot.scene === 'kitchen' ? 'pot' :
             slot.scene === 'coffee' ? 'cup' :
             slot.scene === 'forest' ? 'pinecone' :
             slot.scene === 'night' ? 'blanket' :
             cap.rare ? 'star' : (si % 3 === 0 ? 'note' : '');
  drawMushroom(mx, my, ms, cap, t, { prop: prop, mood: slot.mood === '困困' || slot.mood === '困乎乎' ? 'sleepy' : 'calm' });
  addHot(mx - 60, my - 75 * ms, 120, 130 * ms, function () {
    var before = bondInfo(state.petCount).name;
    state.petCount++;
    state.coins += 1;
    if (state.petCount % 8 === 0) state.coins += 5;
    save();
    burst(mx, my - 20, cap.hat, state.petCount % 8 === 0 ? 16 : 10);
    var after = bondInfo(state.petCount);
    if (after.name !== before) {
      burst(mx, my - 30, '#F5D98B', 18);
      showToast('亲近度升到「' + after.name + '」· ' + after.word);
    } else {
      showToast(PET_LINES[state.petCount % PET_LINES.length] + (state.petCount % 8 === 0 ? ' +5 菇币' : ' +1 菇币'));
    }
  });

  // 台词条
  var barY = cardY + cardH - 56;
  fillRR(28, barY, 319, 44, 14, 'rgba(255,253,249,0.92)');
  var line = slot.act;
  if (randBy(daySeed) > 0.6) line = cap.desc;
  drawTextLines(line, 42, barY + 22, 290, 12, C.ink, 17, 'left');

  // 时光轴
  var ty = cardY + cardH + 12;
  fillRR(16, ty, 343, 122, 18, C.paper, C.line, 1);
  text('今日时光轴', 30, ty + 20, 12, C.ink, 'left', 'bold');
  text('点一点，回看它的一天', 345, ty + 20, 10, C.ink2, 'right');
  ctx.strokeStyle = '#F0E5D8'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(38, ty + 62); ctx.lineTo(337, ty + 62); ctx.stroke();
  for (var i = 0; i < SLOTS.length; i++) {
    var dx = 38 + i * (299 / 7);
    var on = i === si;
    ctx.fillStyle = on ? C.pink : (i <= realIdx ? '#E8C6B7' : '#E4D9CC');
    ctx.beginPath(); ctx.arc(dx, ty + 62, on ? 8 : 5, 0, Math.PI * 2); ctx.fill();
    if (on) {
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(dx, ty + 62, 11, 0, Math.PI * 2); ctx.stroke();
    }
    text(pad2(SLOTS[i].h) + ':00', dx, ty + 84, 9, on ? C.ink : C.ink2, 'center', on ? 'bold' : 'normal');
    (function (idx) {
      addHot(dx - 18, ty + 44, 36, 50, function () {
        ui.slotOverride = idx;
        showToast(idx === realIdx ? '回到此刻 · ' + SLOTS[idx].name : '回看 ' + pad2(SLOTS[idx].h) + ':00 · ' + SLOTS[idx].name);
      });
    })(i);
  }
  if (ui.slotOverride >= 0) {
    drawButton(265, ty + 96, 80, 20, '回到现在', '#EFE4D6', C.ink, 10, function () {
      ui.slotOverride = -1;
    });
  } else {
    text('它有自己的小日子，不用一直守着也没关系', 30, ty + 103, 10, C.ink2);
  }

  // 互动按钮
  var by = ty + 134;
  if (by + 48 < H - navH) {
    drawButton(16, by, 165, 46, '贴一张便签', C.pink, '#FFFFFF', 13, function () {
      ui.tab = 'notes';
      ui.inputOpen = true;
    });
    drawButton(194, by, 165, 46, '和它玩一下', '#EAF1E5', '#597A5C', 13, function () {
      state.coins += 3;
      state.petCount++;
      save();
      burst(mx, my - 20, '#E8B75B', 14);
      showToast('菇菇蹭了蹭你 · +3 菇币');
    });
    if (by + 62 < H - navH) {
      var pr = clamp(state.petCount % 8 / 8, 0, 1);
      text('亲近度 · ' + bondInfo(state.petCount).name, 20, by + 61, 10, C.ink2);
      fillRR(104, by + 56, 212, 8, 4, '#EFE5D8');
      fillRR(104, by + 56, 212 * pr, 8, 4, C.pink);
      text(pr === 0 && state.petCount > 0 ? '满啦' : Math.round(pr * 100) + '%', 326, by + 61, 10, C.ink2, 'right');
    }
  }
}

// ---------- 盲盒页 ----------
function pickCap() {
  var boost = state.pity >= 9 ? 20 : 0;
  var total = boost;
  for (var i = 0; i < CAPS.length; i++) total += CAPS[i].weight;
  var r = Math.random() * total;
  var acc = 0;
  for (var j = 0; j < CAPS.length; j++) {
    acc += CAPS[j].weight + (CAPS[j].rare ? boost : 0);
    if (r < acc) return CAPS[j];
  }
  return CAPS[CAPS.length - 1];
}
function doDraw(free) {
  if (!free && state.coins < 30) { showToast('菇币不够啦，陪菇菇玩一会儿就能攒到'); return; }
  if (!free) state.coins -= 30;
  else state.freeDraw = false;
  var cap = pickCap();
  var had = false;
  for (var i = 0; i < state.owned.length; i++) if (state.owned[i].cap === cap.id) had = true;
  if (cap.rare || !had) {
    state.owned.push({ cap: cap.id, day: todayKey() });
    if (cap.rare) state.pity = 0;
    else state.pity++;
    state.active = cap.id;
    ui.isNew = true;
  } else {
    state.coins += 15;
    state.pity++;
    ui.isNew = false;
  }
  state.drawCount++;
  save();
  ui.revealCap = cap;
  ui.boxPhase = 'shake';
  ui.boxTimer = 0.85;
}

function drawBlind(t) {
  drawHeader('一日一菇 · 盲盒');
  text('集齐六种颜色，遇见那只藏起来的星夜菇', 18, 92, 11, C.ink2);

  var areaY = 110;
  var areaH = 258;
  fillRR(16, areaY, 343, areaH, 22, '#F6EBDD', C.line, 1);

  // 背景光点
  for (var i = 0; i < 12; i++) {
    var sx = 36 + randBy(i + 41) * 300;
    var sy = areaY + 20 + randBy(i + 88) * 210;
    ctx.globalAlpha = 0.25 + 0.25 * Math.sin(t * 2 + i);
    ctx.fillStyle = i % 2 ? '#E8B75B' : '#E8837A';
    ctx.beginPath(); ctx.arc(sx, sy, 2 + randBy(i + 3) * 2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  var bx = 187, by = areaY + 134;
  if (ui.boxPhase === 'reveal' && ui.revealCap) {
    var cap = ui.revealCap;
    // 光束
    ctx.save();
    ctx.globalAlpha = 0.18 + 0.06 * Math.sin(t * 3);
    ctx.fillStyle = cap.rare ? '#F5D98B' : cap.hat;
    ctx.beginPath(); ctx.moveTo(bx - 90, by + 70); ctx.lineTo(bx - 45, by - 100);
    ctx.lineTo(bx + 45, by - 100); ctx.lineTo(bx + 90, by + 70); ctx.closePath(); ctx.fill();
    ctx.restore();
    fillRR(48, areaY + 20, 279, 214, 18, C.paper, cap.rare ? '#E8C97E' : C.line, cap.rare ? 2 : 1);
    text(cap.rare ? '✦ 隐藏款 · 星夜菇来啦！' : (ui.isNew ? '新朋友来啦！' : '又见面啦 · 补偿 +15 菇币'),
      187, areaY + 42, 12, cap.rare ? '#B88A38' : C.ink2, 'center', 'bold');
    if (cap.rare) {
      ctx.save();
      ctx.strokeStyle = 'rgba(232,201,126,0.7)'; ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 6]);
      ctx.beginPath(); ctx.arc(bx, areaY + 112, 64 + Math.sin(t * 3) * 2, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    drawMushroom(bx, areaY + 112, 0.85, cap, t, { prop: cap.rare ? 'star' : '' });
    text(cap.name + ' · ' + cap.trait, 187, areaY + 172, 15, C.ink, 'center', 'bold');
    drawButton(122, areaY + 192, 130, 28, '✦ 晒给朋友', '#F8E9E1', '#B06D5F', 11, function () {
      doShare(cap.rare ? 'unlock' : 'daily');
    });
    addHot(48, areaY + 20, 279, 170, function () {
      if (ui.boxPhase === 'reveal') { ui.boxPhase = 'idle'; }
    });
  } else {
    var shake = ui.boxPhase === 'shake' ? Math.sin(t * 42) * 9 * clamp(ui.boxTimer, 0, 1) : Math.sin(t * 2) * 2;
    ctx.save();
    ctx.translate(bx + shake, by);
    ctx.rotate(shake * 0.012);
    // 礼盒
    fillRR(-52, -44, 104, 86, 10, '#E8837A', '#D26E66', 1.5);
    fillRR(-58, -56, 116, 22, 6, '#F2A199', '#D26E66', 1.2);
    fillRR(-8, -56, 16, 98, 2, '#F7D98A');
    // 蝴蝶结
    ctx.fillStyle = '#F7D98A';
    ctx.beginPath(); ctx.ellipse(-18, -62, 17, 10, -0.35, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(18, -62, 17, 10, 0.35, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -62, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    text(ui.boxPhase === 'shake' ? '轻轻晃一晃……' : '今天会遇见哪一顶帽子呢？', 187, areaY + 232, 11, C.ink2, 'center');
    addHot(bx - 70, by - 80, 140, 140, function () {
      if (ui.boxPhase === 'idle') doDraw(state.freeDraw);
    });
  }

  // 主按钮
  var by2 = areaY + areaH + 14;
  var label = ui.boxPhase === 'reveal' ? '收下它，再拆一个' : (state.freeDraw ? '免费拆一个盲盒' : '拆一个盲盒 · 30 菇币');
  drawButton(16, by2, 343, 48, label, state.freeDraw ? '#8FBE94' : C.pink, '#FFFFFF', 15, function () {
    if (ui.boxPhase === 'reveal') { ui.boxPhase = 'idle'; return; }
    doDraw(state.freeDraw);
  });

  // 签到 / 激励视频 / 保底
  var sy = by2 + 58;
  var signed = state.lastSign === todayKey();
  fillRR(16, sy, 105, 36, 12, C.paper, C.line, 1);
  text(signed ? '已签到 ✓' : '签到 +20', 68, sy + 18, 11, signed ? C.ink2 : '#B07D3B', 'center', 'bold');
  if (!signed) {
    addHot(16, sy, 105, 36, function () {
      state.lastSign = todayKey();
      state.coins += 20;
      save();
      showToast('签到成功 · +20 菇币');
    });
  }
  var canAdCoin = (state.adCoinUsed || 0) < 2;
  fillRR(127, sy, 126, 36, 12, canAdCoin ? '#FFF3DC' : C.paper, '#EADCC8', 1);
  text(canAdCoin ? '看视频 +30 (' + state.adCoinUsed + '/2)' : '今日已领完', 190, sy + 18, 10.5, canAdCoin ? '#B07D3B' : C.ink2, 'center', 'bold');
  if (canAdCoin) {
    addHot(127, sy, 126, 36, function () {
      watchAdFor(function () {
        state.coins += 30;
        state.adCoinUsed = (state.adCoinUsed || 0) + 1;
        save();
        showToast('看完啦 · +30 菇币');
      });
    });
  }
  fillRR(259, sy, 100, 36, 12, C.paper, C.line, 1);
  text('保底 ' + Math.max(0, 10 - state.pity) + ' 抽', 309, sy + 18, 11, C.ink2, 'center');

  // 我的菇菇
  var gy = sy + 50;
  if (gy < H - navH - 40) {
    text('我的菇菇 · ' + state.owned.length + ' / 7', 18, gy, 12, C.ink, 'left', 'bold');
    text('点选陪伴', 357, gy, 10, C.ink2, 'right');
    for (var m = 0; m < state.owned.length; m++) {
      var oc = capById(state.owned[m].cap);
      var col = m % 4, row = Math.floor(m / 4);
      var cx = 50 + col * 88, cy = gy + 48 + row * 82;
      if (cy + 30 > H - navH) break;
      var sel = state.active === oc.id;
      fillRR(cx - 38, cy - 30, 76, 68, 12, sel ? '#FBEDE6' : C.paper, sel ? C.pink : C.line, sel ? 1.8 : 1);
      drawMushroom(cx, cy + 4, 0.36, oc, t);
      text(oc.name, cx, cy + 28, 9.5, C.ink, 'center', sel ? 'bold' : 'normal');
      (function (id) {
        addHot(cx - 38, cy - 30, 76, 68, function () {
          state.active = id; save();
          showToast('今天换 ' + capById(id).name + ' 陪着你');
        });
      })(oc.id);
    }
    if (state.owned.length === 0) {
      text('还没有小菇，先拆一个盲盒吧', 187, gy + 42, 11, C.ink2, 'center');
    }
  }
}

// ---------- 便签墙 ----------
function replyFor(msg) {
  if (msg.indexOf('吃') >= 0 || msg.indexOf('饼干') >= 0) return '分我一小口好不好？我会慢慢嚼，不急。';
  if (msg.indexOf('雨') >= 0 || msg.indexOf('天') >= 0) return '我把小伞放在门边了，晴天雨天都等你。';
  if (msg.indexOf('累') >= 0 || msg.indexOf('抱') >= 0) return '那就靠一会儿吧，我不说话，陪着你就好。';
  if (msg.indexOf('晚安') >= 0) return '晚安呀，我把星星叠好放在你枕边了。';
  var seed = hashStr(msg + todayKey());
  return REPLY_POOL[seed % REPLY_POOL.length];
}
function noteLimit() { return 3 + (state.adNoteBonus || 0); }
function postNote(msg) {
  if (countTodayNotes() >= noteLimit()) { showToast('今天的便签都用完啦，明天再写吧'); return; }
  var cap = capById(state.active || 'blue');
  state.notes.unshift({
    day: todayKey(),
    time: pad2(new Date().getHours()) + ':' + pad2(new Date().getMinutes()),
    from: '我', to: cap.name, text: msg, reply: ''
  });
  state.noteCount++;
  save();
  ui.pendingReply = 2.0;
  ui.inputOpen = false;
  showToast('便签贴好啦，它等会儿会看到');
}

function drawNotes(t) {
  drawHeader('便签墙');
  var todayCount = 0;
  for (var i = 0; i < state.notes.length; i++) if (state.notes[i].day === todayKey()) todayCount++;
  fillRR(16, 84, 343, 42, 14, '#F6EEE3', C.line, 1);
  text('今天还剩 ' + (noteLimit() - todayCount) + ' / ' + noteLimit() + ' 张便签', 30, 105, 12, C.ink, 'left', 'bold');
  text('轻轻写，它慢慢回', 345, 105, 10.5, C.ink2, 'right');

  var listY = 136;
  var listH = H - navH - listY - 14;
  if (state.notes.length === 0) {
    fillRR(16, listY, 343, 170, 18, C.paper, C.line, 1);
    drawMushroom(187, listY + 70, 0.55, capById(state.active || 'blue'), t, { prop: 'note' });
    text('还没有便签', 187, listY + 128, 13, C.ink, 'center', 'bold');
    text('写一句轻轻的话贴给它吧', 187, listY + 150, 11, C.ink2, 'center');
  } else {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, listY - 5, W, listH + 8); ctx.clip();
    var ny = listY - ui.notesScroll;
    for (var j = 0; j < state.notes.length; j++) {
      var n = state.notes[j];
      var noteH = 118;
      if (ny > listY + listH || ny + noteH < listY - 20) { ny += noteH + 12; continue; }
      var tilt = (j % 2 === 0 ? -0.012 : 0.012);
      ctx.save();
      ctx.translate(187, ny + noteH / 2);
      ctx.rotate(tilt);
      fillRR(-160, -noteH / 2 + 2, 320, noteH, 10, C.shadow);
      fillRR(-160, -noteH / 2, 320, noteH, 10, '#FFF9E7', '#EFE3C6', 1);
      fillRR(-24, -noteH / 2 - 5, 48, 12, 2, 'rgba(235,195,145,0.55)');
      text('To ' + n.to + '  ·  ' + n.time, -142, -noteH / 2 + 20, 10, C.ink2);
      drawTextLines(n.text, -142, -noteH / 2 + 44, 284, 12.5, C.ink, 18, 'left', 'bold');
      ctx.strokeStyle = '#EFE3C6'; ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(-142, -noteH / 2 + 76); ctx.lineTo(142, -noteH / 2 + 76); ctx.stroke();
      ctx.setLineDash([]);
      if (n.reply) {
        text('From ' + n.to + '：' + n.reply, -142, -noteH / 2 + 94, 11, '#8A745F');
      } else {
        text('它还没看到这张纸条……', -142, -noteH / 2 + 94, 10.5, '#BAA793');
      }
      ctx.restore();
      ny += noteH + 12;
    }
    ctx.restore();
    var maxScroll = Math.max(0, state.notes.length * 130 - listH);
    addHot(16, listY, 343, listH, function (x, y, sx, sy, moveY) {
      if (moveY) ui.notesScroll = clamp(ui.notesScroll - moveY, 0, maxScroll);
    });
  }

  if (!ui.inputOpen) {
    var left = noteLimit() - todayCount;
    if (left <= 0 && (state.adNoteUsed || 0) < 1) {
      drawButton(16, H - navH - 54, 343, 42, '看视频再贴 1 张便签（' + state.adNoteUsed + '/1）', '#E8B75B', '#FFFFFF', 13, function () {
        watchAdFor(function () {
          state.adNoteUsed = (state.adNoteUsed || 0) + 1;
          state.adNoteBonus = (state.adNoteBonus || 0) + 1;
          save();
          ui.inputOpen = true;
          showToast('多了一张便签，慢慢写');
        });
      });
    } else {
      drawButton(16, H - navH - 54, 343, 42, '＋  写一张便签', C.pink, '#FFFFFF', 14, function () {
        ui.inputOpen = true;
      });
    }
  } else {
    drawInputPanel(t, todayCount >= noteLimit());
  }
}

function drawInputPanel(t, full) {
  var ph = 236;
  var py = H - navH - ph;
  fillRR(0, py - 10, W, ph + 10, 0, 'rgba(74,59,50,0.16)');
  fillRR(0, py, W, ph, 20, C.paper);
  text('贴一张便签', 18, py + 26, 15, C.ink, 'left', 'bold');
  text(full ? '今日已用完' : '今天还剩 ' + (noteLimit() - countTodayNotes()) + ' 张', 302, py + 26, 11, C.ink2, 'right');
  addHot(315, py + 8, 46, 36, function () { ui.inputOpen = false; });
  text('×', 338, py + 25, 22, C.ink2, 'center');

  if (full) {
    text('慢一点也没关系，明天再来写吧', 187, py + 110, 13, C.ink2, 'center');
    return;
  }
  text('选一句轻轻的话', 18, py + 56, 11, C.ink2);
  for (var i = 0; i < QUICK_NOTES.length; i++) {
    var col = i % 2, row = Math.floor(i / 2);
    var qx = 16 + col * 175, qy = py + 72 + row * 42;
    var label = QUICK_NOTES[i];
    fillRR(qx, qy, 167, 34, 10, '#FBF4E8', '#EADCC8', 1);
    text(label, qx + 83, qy + 17, 11.5, C.ink, 'center');
    (function (msg) {
      addHot(qx, qy, 167, 34, function () { postNote(msg); });
    })(label);
  }
  drawButton(16, py + 200, 343, 30, '自己写一句……', '#EFE4D6', C.ink, 11.5, function () {
    if (WX.showModal) {
      WX.showModal({
        title: '给小菇的便签',
        editable: true,
        placeholderText: '写一句轻轻的话',
        success: function (res) {
          if (res.confirm && res.content && res.content.trim()) postNote(res.content.trim());
        }
      });
    }
  });
}
function countTodayNotes() {
  var c = 0;
  for (var i = 0; i < state.notes.length; i++) if (state.notes[i].day === todayKey()) c++;
  return c;
}

// ---------- 图鉴 ----------
function drawAlbum(t) {
  drawHeader('收藏图鉴');
  var tabs = [
    { k: 'caps', label: '帽子 ' + state.owned.length + '/7' },
    { k: 'scenes', label: '场景 ' + unlockedScenes().length + '/8' },
    { k: 'photos', label: '合影 ' + state.photos.length },
    { k: 'rank', label: '好友榜' }
  ];
  for (var i = 0; i < tabs.length; i++) {
    var tx = 16 + i * 84;
    var on = ui.albumTab === tabs[i].k;
    fillRR(tx, 84, 80, 32, 11, on ? C.pink : C.paper, on ? C.pink : C.line, 1);
    text(tabs[i].label, tx + 40, 100, 10.5, on ? '#FFFFFF' : C.ink2, 'center', on ? 'bold' : 'normal');
    (function (k) { addHot(tx, 84, 80, 32, function () {
      ui.albumTab = k;
      if (k === 'rank') reportScore(true);
    }); })(tabs[i].k);
  }
  var y = 128;
  if (ui.albumTab === 'caps') drawCapBook(y, t);
  else if (ui.albumTab === 'scenes') drawSceneBook(y, t);
  else if (ui.albumTab === 'photos') drawPhotoBook(y, t);
  else {
    var rh = Math.max(220, H - navH - y - 14);
    fillRR(16, y, 343, rh, 18, C.paper, C.line, 1);
    text('好友菇窝榜', 30, y + 22, 12, C.ink, 'left', 'bold');
    text('按收集进度排一排', 345, y + 22, 10, C.ink2, 'right');
    ctx.strokeStyle = C.line; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(30, y + 40); ctx.lineTo(345, y + 40); ctx.stroke();
    fillRR(30, y + 52, 24, 24, 8, '#F5D98B');
    text('1', 42, y + 64, 11, '#6B5647', 'center', 'bold');
    ctx.fillStyle = C.pink;
    ctx.beginPath(); ctx.arc(78, y + 64, 15, 0, Math.PI * 2); ctx.fill();
    text('我', 78, y + 64, 12, '#FFFDF9', 'center', 'bold');
    text('我', 102, y + 60, 11.5, C.ink, 'left', 'bold');
    text('收集 ' + scoreOf() + ' 分', 102, y + 77, 9.5, C.ink2);
    text('同玩好友榜单将在微信真机同步显示', 187, y + 126, 10.5, C.ink2, 'center');
    requestRank();
  }
  if (ui.albumTab === 'rank' && sharedCanvas) {
    ctx.save();
    ctx.setTransform(dpr * K, 0, 0, dpr * K, 0, 0);
    ctx.drawImage(sharedCanvas, 0, 0, sharedCanvas.width, sharedCanvas.height, 0, 0, W, H + TOP + BOT);
    ctx.restore();
  }
}
function isOwned(id) {
  for (var i = 0; i < state.owned.length; i++) if (state.owned[i].cap === id) return true;
  return false;
}
function unlockedScenes() {
  var map = {};
  for (var i = 0; i < SLOTS.length; i++) map[SLOTS[i].scene] = true;
  for (var j = 0; j < state.owned.length; j++) map[capById(state.owned[j].cap).scene] = true;
  var out = [];
  for (var k in map) out.push(k);
  return out;
}
function drawCapBook(y, t) {
  fillRR(16, y, 343, H - navH - y - 14, 18, C.paper, C.line, 1);
  text('不同颜色的帽子，会有不一样的小性子', 30, y + 22, 11, C.ink2);
  for (var i = 0; i < CAPS.length; i++) {
    var c = CAPS[i];
    var col = i % 2, row = Math.floor(i / 2);
    var cx = 30 + col * 162, cy = y + 44 + row * 96;
    if (cy + 84 > H - navH - 14) break;
    var got = isOwned(c.id);
    fillRR(cx, cy, 155, 84, 14, got ? '#FDF7EF' : '#F5F1EB', got ? C.line : '#EAE5DE', 1);
    if (got) {
      drawMushroom(cx + 38, cy + 42, 0.38, c, t);
      text(c.name, cx + 72, cy + 26, 12.5, C.ink, 'left', 'bold');
      text(c.trait + (c.rare ? ' · 隐藏' : ''), cx + 72, cy + 46, 10, c.rare ? '#B98A38' : C.ink2);
      var metDay = '';
      for (var o = 0; o < state.owned.length; o++) if (state.owned[o].cap === c.id) metDay = state.owned[o].day || '';
      text(metDay ? metDay.slice(5).replace('-', '.') + ' 相遇' : '已收进菇窝', cx + 72, cy + 66, 9.5, '#9CB69A');
    } else {
      ctx.fillStyle = '#DCD5CC';
      ctx.beginPath(); ctx.arc(cx + 38, cy + 42, 20, Math.PI, Math.PI * 2); ctx.fill();
      fillRR(cx + 25, cy + 42, 26, 22, 6, '#DCD5CC');
      text('？', cx + 90, cy + 44, 20, '#C4BBB0', 'center', 'bold');
    }
  }
  text('提示：每一顶帽子都会解锁专属生活场景', 187, H - navH - 28, 10, C.ink2, 'center');
}
function drawSceneBook(y, t) {
  fillRR(16, y, 343, H - navH - y - 14, 18, C.paper, C.line, 1);
  text('随着时间与相遇慢慢展开的小世界', 30, y + 22, 11, C.ink2);
  var un = unlockedScenes();
  for (var i = 0; i < SCENES.length; i++) {
    var col = i % 2, row = Math.floor(i / 2);
    var sx = 30 + col * 162, sy = y + 44 + row * 82;
    if (sy + 70 > H - navH - 14) break;
    var has = un.indexOf(SCENES[i].id) >= 0;
    ctx.save();
    rr(sx, sy, 155, 68, 12); ctx.clip();
    if (has) drawScene(sx, sy, 155, 68, SCENES[i].id, t);
    else { ctx.fillStyle = '#EDE8E1'; ctx.fillRect(sx, sy, 155, 68); }
    ctx.restore();
    rr(sx, sy, 155, 68, 12);
    ctx.strokeStyle = has ? C.line : '#E4DDD4'; ctx.lineWidth = 1; ctx.stroke();
    fillRR(sx + 8, sy + 48, 139, 16, 6, 'rgba(255,253,249,0.88)');
    text(has ? SCENES[i].name : '还没去过', sx + 77, sy + 56, 10, has ? C.ink : C.ink2, 'center', has ? 'bold' : 'normal');
  }
}
function drawPhotoBook(y, t) {
  fillRR(16, y, 343, H - navH - y - 14, 18, C.paper, C.line, 1);
  text('带它走进你的世界，拍一张合影', 30, y + 22, 11, C.ink2);
  var spot = PHOTO_SPOTS[ui.photoSpot];
  var pv = y + 38;
  drawScene(30, pv, 155, 104, spot.id, t);
  drawMushroom(107, pv + 64, 0.5, capById(state.active || 'blue'), t);
  text(spot.name, 205, pv + 22, 13, C.ink, 'left', 'bold');
  text('可能拾到：' + spot.unlock, 205, pv + 46, 10.5, C.ink2);
  drawButton(205, pv + 62, 136, 34, '拍一张合影', C.pink, '#FFFFFF', 12, function () {
    var cap = capById(state.active || 'blue');
    state.photos.unshift({ spot: spot.id, spotName: spot.name, cap: cap.id, day: todayKey() });
    if (state.photos.length > 18) state.photos.pop();
    if (state.props.indexOf(spot.unlock) < 0) {
      state.props.push(spot.unlock);
      showToast('咔嚓！拾到小物件「' + spot.unlock + '」');
    } else showToast('咔嚓！合影收进相册啦');
    save();
  });
  var navY = pv + 108;
  text('‹', 38, navY + 12, 18, C.ink2, 'center');
  text('›', 338, navY + 12, 18, C.ink2, 'center');
  drawButton(66, navY, 243, 24, spot.name + ' · 换一个场景', '#F3EAE0', C.ink, 10.5, function () {
    ui.photoSpot = (ui.photoSpot + 1) % PHOTO_SPOTS.length;
  });
  text('相册 · 最近合影', 30, navY + 44, 11, C.ink, 'left', 'bold');
  fillRR(285, navY + 33, 72, 22, 10, '#F8E9E1', '#EAD3C8', 1);
  text('✦ 晒合影', 321, navY + 44, 10, '#B06D5F', 'center', 'bold');
  addHot(285, navY + 33, 72, 22, function () { doShare('photo'); });
  var gy = navY + 62;
  for (var i = 0; i < Math.min(3, state.photos.length); i++) {
    var p = state.photos[i];
    var px = 30 + i * 110;
    if (gy + 74 > H - navH - 8) break;
    fillRR(px - 3, gy - 3, 106, 70, 8, '#FFFDF9', '#EADCC8', 1);
    drawScene(px, gy, 100, 62, p.spot, t);
    drawMushroom(px + 50, gy + 40, 0.28, capById(p.cap), t);
    fillRR(px + 4, gy + 48, 92, 12, 5, 'rgba(255,253,249,0.78)');
    text(p.day.slice(5).replace('-', '.') + ' · ' + p.spotName, px + 50, gy + 54, 8, C.ink, 'center');
  }
  if (state.photos.length === 0) text('还没有合影，选个场景拍第一张吧', 187, gy + 30, 10.5, C.ink2, 'center');
  if (state.props.length > 0 && gy + 100 < H - navH) {
    text('拾到的小物件：' + state.props.join(' · '), 30, gy + 96, 10, '#9A7A5C');
  }
}

// ---------- 粒子 ----------
function drawParticles(dt) {
  for (var i = particles.length - 1; i >= 0; i--) {
    var p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 90 * dt;
    ctx.save();
    ctx.globalAlpha = clamp(p.life / 0.8, 0, 1);
    ctx.fillStyle = p.color;
    if (p.type === 'heart') {
      ctx.translate(p.x, p.y);
      ctx.scale(p.size / 5, p.size / 5);
      ctx.beginPath();
      ctx.moveTo(0, 3);
      ctx.bezierCurveTo(-6, -2, -6, -7, -2, -7);
      ctx.bezierCurveTo(0, -7, 0, -5, 0, -5);
      ctx.bezierCurveTo(0, -5, 0, -7, 2, -7);
      ctx.bezierCurveTo(6, -7, 6, -2, 0, 3);
      ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

// ---------- 主循环 ----------
var scheduleFrame = typeof requestAnimationFrame === 'function'
  ? requestAnimationFrame
  : function (cb) { return setTimeout(function () { cb(Date.now()); }, 16); };
var last = Date.now();
function frame() {
  var now = Date.now();
  var dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  anim.t += dt;
  if (ui.toastTimer > 0) ui.toastTimer -= dt;

  if (ui.boxPhase === 'shake') {
    ui.boxTimer -= dt;
    if (ui.boxTimer <= 0) {
      ui.boxPhase = 'reveal';
      if (ui.revealCap) {
        burst(187, 210, ui.revealCap.hat, 16);
        burst(187, 210, ui.revealCap.rare ? '#F5D98B' : '#F2C96B', 10);
        burst(187, 210, '#C9E0C4', 8);
      }
    }
  }
  if (ui.pendingReply > 0) {
    ui.pendingReply -= dt;
    if (ui.pendingReply <= 0 && state.notes.length) {
      state.notes[0].reply = replyFor(state.notes[0].text);
      save();
      burst(187, H - navH - 140, '#E8B75B', 8);
    }
  }

  ctx.setTransform(dpr * K, 0, 0, dpr * K, 0, 0);
  ctx.translate(0, TOP);
  hotspots = [];
  if (ui.tab === 'home') drawHome(anim.t);
  else if (ui.tab === 'blind') drawBlind(anim.t);
  else if (ui.tab === 'notes') drawNotes(anim.t);
  else drawAlbum(anim.t);
  drawTabbar();
  drawParticles(Math.min(dt, 0.05));
  drawToast();
  scheduleFrame(frame);
}

// ---------- 触控 ----------
function hit(x, y) {
  for (var i = hotspots.length - 1; i >= 0; i--) {
    var h = hotspots[i];
    if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
  }
  return null;
}
var touchStartY = 0;
var dragged = false;
WX.onTouchStart(function (e) {
  if (e.touches && e.touches.length) touchStartY = e.touches[0].clientY / K;
  dragged = false;
});
WX.onTouchMove(function (e) {
  if (e.touches && e.touches.length) {
    var dy = e.touches[0].clientY / K - touchStartY;
    if (Math.abs(dy) > 12) dragged = true;
    var h = hit(e.touches[0].clientX / K, e.touches[0].clientY / K - TOP);
    if (h && h.fn.length >= 5) h.fn(0, 0, 0, 0, dy);
  }
});
WX.onTouchEnd(function (e) {
  if (dragged) return;
  var pt = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]);
  if (!pt) return;
  var h = hit(pt.clientX / K, pt.clientY / K - TOP);
  if (h && h.fn.length < 5) h.fn();
});

var handledQueryKey = '';
function handleLaunchQuery(q) {
  if (!q || !q.scene || handledQueryKey === (q.d || q.scene)) return;
  handledQueryKey = q.d || q.scene;
  if (q.scene === 'unlock') {
    ui.tab = 'blind';
    showToast('朋友遇见了新帽子，来看看你的盲盒吧');
  } else if (q.scene === 'photo') {
    ui.tab = 'album';
    ui.albumTab = 'photos';
    showToast('朋友晒了一张合影，也去拍一张吧');
  }
}
try { if (WX.getLaunchOptionsSync) handleLaunchQuery(WX.getLaunchOptionsSync().query); } catch (e) {}
WX.onShow(function (res) {
  dailyRefresh();
  ui.slotOverride = -1;
  if (res && res.query) handleLaunchQuery(res.query);
});

if (!state.active && state.owned.length) state.active = state.owned[0].cap;
save();
reportScore(true);
frame();
