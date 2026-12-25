// 一日一菇 · 小菇的慢日子
// 原生微信小游戏：纯 Canvas 2D + wx 本地存档，无外部资源依赖

// 兼容层注入优先（小程序壳），否则使用宿主原生 wx（小游戏运行时）
var WX = (typeof globalThis !== 'undefined' && globalThis.__guguWX)
  || (typeof getApp === 'function' && getApp() && getApp().gugu && getApp().gugu.wxAdapter)
  || (typeof wx !== 'undefined' && wx.__guguWX)
  || (typeof wx !== 'undefined' ? wx : {});
// 小程序壳模式：无法创建第二个离屏画布，海报/表情包等能力会自动降级
var IS_SHELL = !!(typeof globalThis !== 'undefined' && globalThis.__guguWX)
  || !!(typeof wx !== 'undefined' && wx.__guguWX);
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
// 底部导航栏逻辑高度（提前声明，避免启动阶段 reportScore 回调读取到 undefined）
var navH = 70;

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

var DAILY_QUESTIONS = [
  '今天最让你松一口气的一件小事是什么？',
  '今天有好好吃饭吗？吃了什么呀',
  '此刻窗外是什么颜色？',
  '最近有什么事情让你偷偷开心？',
  '今天想对自己说一句什么话？',
  '如果今天可以慢十分钟，你会用来做什么？',
  '今天有没有遇到一只小动物或一片好看的云？',
  '想把这句晚安留给谁？',
  '最近在循环听什么歌？',
  '今天做的最小的一个决定是什么？',
  '如果今天是一颗糖，它是什么味道？',
  '今天有没有对谁说过谢谢？'
];

// 节气与节日限定（公历近似日期）：同一天所有设备看到的限定内容一致
var TERMS = [
  { md: '01-01', name: '元旦', line: '新的一年，也慢慢来', fx: 'sparkle' },
  { md: '01-05', name: '小寒', line: '风有点凉，帽尖要捂好', fx: 'snow' },
  { md: '01-20', name: '大寒', line: '最冷的日子，也有小菇陪着', fx: 'snow' },
  { md: '02-04', name: '立春', line: '小菇悄悄冒出了新芽，日子又慢了一点', fx: 'petal' },
  { md: '02-19', name: '雨水', line: '雨滴轻轻落在草地上', fx: 'petal' },
  { md: '03-05', name: '惊蛰', line: '小虫子和春天一起醒来了', fx: 'petal' },
  { md: '03-20', name: '春分', line: '白天和夜晚刚刚好一样长', fx: 'petal' },
  { md: '04-04', name: '清明', line: '风里有一点青草的味道', fx: 'petal' },
  { md: '04-20', name: '谷雨', line: '雨水把每片叶子都擦亮了', fx: 'petal' },
  { md: '05-05', name: '立夏', line: '风开始变得暖烘烘的', fx: 'sparkle' },
  { md: '05-21', name: '小满', line: '小小地满足，就很好', fx: 'sparkle' },
  { md: '06-05', name: '芒种', line: '把种子轻轻埋进土里', fx: 'sparkle' },
  { md: '06-21', name: '夏至', line: '白天很长，可以慢慢发呆', fx: 'sparkle' },
  { md: '07-07', name: '小暑', line: '树荫底下有一小块凉快', fx: 'sparkle' },
  { md: '07-22', name: '大暑', line: '冰镇西瓜要分小菇一半', fx: 'sparkle' },
  { md: '08-07', name: '立秋', line: '一片叶子悄悄换上了颜色', fx: 'leaf' },
  { md: '08-23', name: '处暑', line: '暑气慢慢退下去了', fx: 'leaf' },
  { md: '09-07', name: '白露', line: '清晨的草尖挂着小露水', fx: 'leaf' },
  { md: '09-23', name: '秋分', line: '把秋天分成两半，慢慢收藏', fx: 'leaf' },
  { md: '10-08', name: '寒露', line: '露水凉了，记得添件衣服', fx: 'leaf' },
  { md: '10-23', name: '霜降', line: '草地上一层薄薄的霜', fx: 'leaf' },
  { md: '11-07', name: '立冬', line: '小菇把围巾又绕了一圈', fx: 'snow' },
  { md: '11-22', name: '小雪', line: '薄薄的雪落下来，像糖霜', fx: 'snow' },
  { md: '12-07', name: '大雪', line: '屋外很冷，屋里很暖', fx: 'snow' },
  { md: '12-21', name: '冬至', line: '煮一碗热汤，慢慢过冬', fx: 'snow' },
  { md: '12-25', name: '圣诞', line: '把今天的好心情装进袜子里', fx: 'sparkle' }
];

var VISIT_MSGS = [
  '我带小菇来串门啦，给你带了一颗小松果',
  '路过你的菇窝，留下一点今天的好心情',
  '今天的风很软，想和你分享一会儿',
  '来坐一会儿就走，不用招待我',
  '把今天的慢日子折了一张，寄给你'
];

var STICKER_LINES = [
  '慢慢来，我等你就好',
  '今天也要好好吃饭呀',
  '累了就靠一会儿',
  '日子还长，不着急',
  '把好心情分你一半',
  '抬头看看云吧'
];

var RELAY_STARTERS = [
  '小菇在门口捡到了一把小小的雨伞，伞柄上挂着……',
  '清晨的第一缕阳光落在帽尖上，它决定今天要……',
  '树洞里有一封没有署名的信，小菇轻轻拆开……',
  '天上的云排成了奇怪的形状，小菇数着数着……',
  '小菇在口袋深处摸到了一颗亮晶晶的小石头……',
  '傍晚的风带来一阵烤面包的香味，小菇顺着味道……',
  '一只小蜗牛停在门口，问小菇要不要一起……',
  '下雨了，小菇把帽子倒过来接住了一滴……'
];

// 小邮局：朋友之间异步传递的小纸条
var LETTER_LINES = [
  '路过你的菇窝，留一张小纸条：今天也要慢慢来呀',
  '今天的小饼干分你一半，放在门口啦',
  '风很软，想起了你，来留一句轻轻的话',
  '不用急着回信，看到的时候笑一下就好',
  '把我的好心情折成小纸条，寄给你',
  '小菇说想你了，托我来送一张小纸条'
];

// 节气互寄：随节气明信片一起寄出的祝福
var TERM_WISHES = [
  '愿你今天暖暖的',
  '把这一天的风寄给你',
  '记得给自己留一点慢时间',
  '天冷了，记得多穿一件',
  '愿你也被温柔对待',
  '今天也要好好吃饭呀'
];

// 朋友圈卡片：随每日慢日子卡片一起晒出的短句
var MOMENT_LINES = [
  '今天也要慢慢来呀',
  '把今天的好心情晒一晒',
  '慢一点，日子会更清楚',
  '小菇说：记得好好吃饭',
  '收集今天的一小片阳光',
  '愿你也被温柔对待'
];

// 串门回程卡：小菇在朋友家住过之后带回来的话
var VISIT_RETURN_LINES = [
  '今天在朋友家待了一整天，被照顾得很好',
  '去朋友家串了门，还拍了一张合影，好开心',
  '在朋友家吃饱喝足，揣着一口袋好心情回来啦',
  '朋友家的小饼干很好吃，下次还想再去'
];

// 串门小菇在你家的三件小事
var GUEST_ACTS = [
  { k: 'feed', label: '喂一口', done: '喂饱啦', line: '小菇吃到了你分的小饼干，眼睛亮晶晶的' },
  { k: 'pat', label: '拍拍头', done: '拍拍头', line: '小菇往你这边蹭了蹭，帽尖轻轻晃了一下' },
  { k: 'photo', label: '拍合影', done: '拍合影', line: '和小菇拍了一张合影，收进回程卡里啦' }
];

// 好友协力周目标：每周由日期确定性选一个，同一天所有设备看到同一个
var COOP_GOALS = [
  { id: 'steps', title: '一起攒够 60 步慢日子', need: 60, unit: '步', metric: 'total' },
  { id: 'pets',  title: '一起陪小菇玩 40 次',   need: 40, unit: '次', metric: 'pets' },
  { id: 'notes', title: '一起写 14 张便签',     need: 14, unit: '张', metric: 'notes' }
];

// 许愿池：每天可以选一个小小心愿，请朋友来点亮
var WISH_POOL = [
  { id: 'sun',      text: '想晒一整个下午的太阳' },
  { id: 'night',    text: '想听一句晚安' },
  { id: 'dinner',   text: '想有人陪我吃晚饭' },
  { id: 'sunset',   text: '想去看一次日落' },
  { id: 'pinecone', text: '想收到一颗小松果' },
  { id: 'rest',     text: '想安安静静发会儿呆' }
];

function guestCap() {
  var g = currentGuest();
  return g ? capById(g.cap) : null;
}
function visitPayload(capId, msg, day) {
  var d = day || todayKey();
  var who = isValidCap(capId) ? capId : (state.active || 'blue');
  var text = cleanText(msg || pickOne(VISIT_MSGS, hashStr(d + '|' + who + '|' + state.coins)), 36);
  return { cap: who, msg: text, d: d };
}

// ---------- 工具 ----------
function pad2(n) { return n < 10 ? '0' + n : '' + n; }
// 清理用户输入：去掉截断产生的孤立代理项（避免 encodeURIComponent 抛错）并压缩空白
function cleanText(str, max) {
  var s = String(str == null ? '' : str);
  s = s.replace(/([\uD800-\uDBFF][\uDC00-\uDFFF])|[\uD800-\uDFFF]/g, function (m, pair) { return pair || ''; });
  s = s.replace(/\s+/g, ' ').trim();
  if (!max) return s;
  s = s.slice(0, max);
  if (/[\uD800-\uDBFF]$/.test(s)) s = s.slice(0, -1);
  return s;
}
function enc(str) {
  try { return encodeURIComponent(String(str)); }
  catch (e) { return encodeURIComponent(String(str).replace(/[\uD800-\uDFFF]/g, '')); }
}
function todayKey(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
// 自然周（周一起算）的日期键，用于每周协力目标
function weekKey(d) {
  d = d || new Date();
  var day = d.getDay();
  var diff = day === 0 ? -6 : 1 - day;
  var m = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff);
  return todayKey(m);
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
function bondLevelIdx(n) {
  var idx = 0;
  for (var i = 0; i < BOND_LEVELS.length; i++) if (n >= BOND_LEVELS[i].min) idx = i;
  return idx;
}
function wearOpts(extra) {
  var o = { grow: bondLevelIdx(state.petCount || 0), scarf: daysTogether() >= 7, bow: (state.streak || 0) >= 3 };
  extra = extra || {};
  for (var k in extra) o[k] = extra[k];
  return o;
}
function pickOne(arr, seed) {
  if (!arr || !arr.length) return '';
  var i = seed === undefined ? Math.floor(Math.random() * arr.length) : (seed % arr.length);
  return arr[i];
}
function parseLines(str) {
  if (!str) return [];
  var out = [];
  var parts = String(str).split('|');
  for (var i = 0; i < parts.length && out.length < 6; i++) {
    var t = parts[i].replace(/\s+/g, ' ').trim();
    // 首句允许放下接龙开头（≤23 字），后续每句 ≤16 字，保证分享 query 不超微信长度限制
    if (t) out.push(t.slice(0, out.length === 0 ? 23 : 16));
  }
  return out;
}
function todayEventIdx() {
  return hashStr(todayKey() + '|' + slotIndex(new Date().getHours())) % LIFE_EVENTS.length;
}
function addOwnedCap(capId, day) {
  if (!isValidCap(capId)) return false;
  for (var i = 0; i < state.owned.length; i++) {
    if (state.owned[i].cap === capId) return false;
  }
  state.owned.push({ cap: capId, day: day || todayKey() });
  state.active = capId;
  return true;
}
function hasClaimedGift(gid) {
  if (!gid) return false;
  for (var i = 0; i < state.claimedGifts.length; i++) if (state.claimedGifts[i] === gid) return true;
  return false;
}
function markClaimedGift(gid) {
  if (!gid) return;
  state.claimedGifts.push(gid);
  if (state.claimedGifts.length > 60) state.claimedGifts = state.claimedGifts.slice(-60);
}
function relayStarter(day) {
  return RELAY_STARTERS[hashStr('relay|' + (day || todayKey())) % RELAY_STARTERS.length];
}
function daysUntil(dayKey) {
  try {
    var target = new Date(dayKey + 'T00:00:00').getTime();
    var now = new Date();
    var base = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return Math.round((target - base) / 86400000);
  } catch (e) { return 0; }
}
function askText(title, placeholder, cb, defaultText) {
  if (!WX.showModal) {
    if (defaultText) cb(defaultText);
    return;
  }
  try {
    WX.showModal({
      title: title,
      editable: true,
      placeholderText: placeholder || '',
      success: function (res) {
        if (res && res.confirm) {
          var t = res.content ? cleanText(res.content) : '';
          if (t) cb(t);
          else if (defaultText) cb(defaultText);
        }
      }
    });
  } catch (e) {
    if (defaultText) cb(defaultText);
  }
}
function pushMoment(title, line, capId, shareKind, shareExtra) {
  milestoneQueue.push({
    title: title, line: line, cap: capId || state.active || 'blue',
    shareKind: shareKind || 'daily', shareExtra: shareExtra || {}
  });
}
function closeOtherPanels() {
  ui.panel = '';
  ui.milestone = null;
  ui.coopIncoming = null;
}
function openShareSheet() { closeOtherPanels(); ui.panel = 'share'; }
function openReport() { closeOtherPanels(); ui.panel = 'report'; }
function openAnswer() {
  var ans = (state.dailyAnswers && state.dailyAnswers[todayKey()]) || '';
  askText('今日一问 · ' + dailyQuestion(), '写一句你的回答', function (text) {
    if (!state.dailyAnswers || typeof state.dailyAnswers !== 'object') state.dailyAnswers = {};
    var td = todayKey();
    state.dailyAnswers[td] = cleanText(text, 24);
    bumpStat('answers');
    var firstToday = tipOnce('answerReward:' + td);
    if (firstToday) state.coins += 5;
    save();
    reportScore(true);
    checkDailyTasks();
    ui.answerText = state.dailyAnswers[td];
    closeOtherPanels();
    ui.panel = 'answered';
    if (firstToday) {
      burst(187, 260, '#F5D98B', 12);
      showToast('回答已上墙 · +5 菇币');
    } else {
      showToast('回答已更新');
    }
  }, ans);
}
function openCompat(capId, incoming, extra) {
  closeOtherPanels();
  var other = isValidCap(capId) ? capId : (CAPS[0] && CAPS[0].id) || 'blue';
  extra = extra || {};
  ui.compat = { mine: state.active || 'blue', other: other, incoming: !!incoming, with: extra.with || '', pct: extra.pct || '' };
  ui.panel = 'compat';
  if (incoming) showToast('朋友发起了合拍邀请，也算算你的吧');
}
function addRelayLine() {
  var r = currentRelay();
  if (r.lines.length >= 6) { showToast('故事已经够长啦，分享给朋友续写吧'); return; }
  askText('接一句', '小菇接下来会遇到什么呢', function (text) {
    r.lines.push(cleanText(text, 16));
    state.relay = r;
    save();
  });
}
function shareRelay() {
  var r = currentRelay();
  var encoded = '';
  for (var i = 0; i < r.lines.length && i < 6; i++) {
    encoded += (i ? '|' : '') + String(r.lines[i]).slice(0, i === 0 ? 23 : 16);
  }
  doShare('relay', { lines: encoded });
}
function openRelay(day, lines) {
  closeOtherPanels();
  if (lines && lines.length) {
    state.relay = { day: todayKey(), lines: lines.slice(0, 6) };
  } else {
    var r = currentRelay();
    if (r.day !== todayKey()) r = { day: todayKey(), lines: [relayStarter(todayKey())] };
    if (!r.lines.length) r.lines = [relayStarter(todayKey())];
    state.relay = r;
  }
  save();
  ui.panel = 'relay';
}
function quizIdxFor(day) {
  return hashStr('quiz|' + (day || todayKey())) % QUIZ_BANK.length;
}
var QUIZ_BANK = [
  { q: '隐藏款小菇叫什么名字？', opts: ['莓果菇', '星夜菇', '桃桃菇'], ans: 1 },
  { q: '小菇每天默认能贴几张便签？', opts: ['2 张', '3 张', '5 张'], ans: 1 },
  { q: '拆到重复的小菇会补偿多少菇币？', opts: ['10 菇币', '15 菇币', '30 菇币'], ans: 1 },
  { q: '每天第一次拆盲盒要花多少菇币？', opts: ['免费', '10 菇币', '30 菇币'], ans: 0 },
  { q: '每日签到可以领多少菇币？', opts: ['10 菇币', '20 菇币', '30 菇币'], ans: 1 },
  { q: '「桃桃菇」最喜欢做什么？', opts: ['爱探险', '爱写便签', '爱做饭'], ans: 1 },
  { q: '一天有几个时段在陪伴小菇？', opts: ['4 个', '6 个', '8 个'], ans: 2 },
  { q: '连续 10 抽保底会必定出现哪只小菇？', opts: ['星夜菇', '桃桃菇', '晴空菇'], ans: 0 },
  { q: '哪种小菇「爱发呆」？', opts: ['薰衣菇', '奶黄菇', '苔苔菇'], ans: 0 },
  { q: '拍合影时会拾到小物件吗？', opts: ['会', '不会', '只有雨天会'], ans: 0 }
];
function openQuiz(idx) {
  closeOtherPanels();
  idx = parseInt(idx, 10);
  if (isNaN(idx) || idx < 0 || idx >= QUIZ_BANK.length) idx = quizIdxFor(todayKey());
  ui.quiz = { qi: idx, pick: -1, result: '' };
  ui.panel = 'quiz';
}
function answerQuiz(opt) {
  if (!ui.quiz || ui.quiz.result) return;
  var q = QUIZ_BANK[ui.quiz.qi];
  ui.quiz.pick = opt;
  if (opt === q.ans) {
    if (tipOnce('quizReward:' + todayKey())) {
      state.coins += 5;
      ui.quiz.result = '答对啦！小菇给你 +5 菇币';
    } else {
      ui.quiz.result = '答对啦！今天的测验奖励已经领过啦';
    }
    save();
  } else {
    ui.quiz.result = '差一点点～正确答案是「' + q.opts[q.ans] + '」';
  }
}
function openGiftPanel(q) {
  var cap = capById(qVal(q, 'cap'));
  var gid = qVal(q, 'gid') || ('g_' + cap.id + '_' + (qVal(q, 'd') || todayKey()));
  var day = qVal(q, 'd') || todayKey();
  closeOtherPanels();
  ui.giftPayload = { cap: cap.id, gid: gid, day: day, claimed: hasClaimedGift(gid), result: '' };
  ui.panel = 'gift';
  // 打开礼物页时立即展示，不用再点一次
  if (!ui.giftPayload.claimed) claimGiftPayload();
}
function claimGiftPayload() {
  var g = ui.giftPayload;
  if (!g || g.claimed) return;
  var cap = capById(g.cap);
  if (addOwnedCap(g.cap, g.day || todayKey())) {
    g.result = '「' + cap.name + '」来到你的菇窝啦，今天开始陪着你';
    showToast('收下啦 · 新朋友 ' + cap.name);
  } else {
    state.coins += 15;
    g.result = '你已经拥有「' + cap.name + '」啦，返还 +15 菇币';
    showToast('已拥有同款 · 返还 +15 菇币');
  }
  markClaimedGift(g.gid);
  g.claimed = true;
  save();
}
function receiveVisit(q) {
  var cap = capById(qVal(q, 'cap'));
  var day = todayKey();
  var msg = qVal(q, 'msg') || pickOne(VISIT_MSGS, hashStr(day + '|' + cap.id));
  var spot = PHOTO_SPOTS[hashStr('visit|' + day + '|' + cap.id) % PHOTO_SPOTS.length];
  var prop = spot.unlock;
  var newProp = state.props.indexOf(prop) < 0;
  if (newProp) state.props.push(prop);
  // 同一位好友同一天重复打开同一张串门卡时，保留已经做过的小事，避免重复刷币
  var prev = state.guest;
  var keepActs = prev && prev.d === day && prev.cap === cap.id && prev.acts ? prev.acts : { feed: false, pat: false, photo: false };
  var keepReturned = prev && prev.d === day && prev.cap === cap.id && prev.returned ? true : false;
  state.guest = { cap: cap.id, d: day, msg: cleanText(msg, 40), prop: prop, newProp: newProp, acts: keepActs, returned: keepReturned };
  if (state.visits.length > 20) state.visits = state.visits.slice(-20);
  state.visits.push({ cap: cap.id, d: day });
  save();
  closeOtherPanels();
  ui.panel = 'visit';
  showToast(cap.name + ' 来你家串门啦');
}
function ensureGuestActs(g) {
  if (!g) return null;
  if (!g.acts || typeof g.acts !== 'object') g.acts = { feed: false, pat: false, photo: false };
  return g.acts;
}
function guestActCount(g) {
  var a = ensureGuestActs(g);
  if (!a) return 0;
  var n = 0;
  for (var i = 0; i < GUEST_ACTS.length; i++) if (a[GUEST_ACTS[i].k]) n++;
  return n;
}
function guestPropFor(slot, fallback) {
  var sc = slot && slot.scene;
  if (sc === 'kitchen') return 'pot';
  if (sc === 'coffee') return 'cup';
  if (sc === 'forest') return 'pinecone';
  if (sc === 'night') return 'blanket';
  return fallback || 'note';
}
function doGuestAct(key) {
  var g = currentGuest();
  if (!g) return;
  var acts = ensureGuestActs(g);
  for (var i = 0; i < GUEST_ACTS.length; i++) {
    if (GUEST_ACTS[i].k !== key) continue;
    if (acts[key]) { showToast('今天已经' + GUEST_ACTS[i].done + '啦'); return; }
    acts[key] = true;
    state.coins += 2;
    bumpStat('pets');
    save();
    checkDailyTasks();
    burst(187, 250, key === 'photo' ? '#F5D98B' : '#E8B75B', 10);
    var allDone = guestActCount(g) >= GUEST_ACTS.length;
    showToast(GUEST_ACTS[i].line + ' · +2 菇币' + (allDone ? ' · 寄张回程卡给主人吧' : ''));
    return;
  }
}
function sendVisitReturn() {
  var g = currentGuest();
  if (!g) return;
  var cap = capById(g.cap);
  var host = capById(state.active || 'blue');
  var n = guestActCount(g);
  var msg = VISIT_RETURN_LINES[hashStr('visitreturn|' + g.d + '|' + cap.id) % VISIT_RETURN_LINES.length];
  if (n >= GUEST_ACTS.length) msg = cap.name + ' 在你家过了一整天：喂了饼干、拍了拍头、还拍了合影';
  else if (n > 0) msg = cap.name + ' 在你家做了 ' + n + ' 件小事，玩得很开心';
  g.returned = true;
  bumpStat('visits');
  save();
  doShare('visitReturn', { cap: cap.id, host: host.id, msg: msg, acts: n, d: g.d, lid: newId('vr') });
  closeOtherPanels();
  checkDailyTasks();
  showToast('回程卡寄出去啦，' + cap.name + ' 要回家咯');
}
function receiveVisitReturn(q) {
  var guest = capById(qVal(q, 'cap'));
  var host = capById(qVal(q, 'host'));
  var msg = cleanText(qVal(q, 'msg'), 48) || VISIT_RETURN_LINES[0];
  var acts = clamp(parseInt(qVal(q, 'acts'), 10) || 0, 0, GUEST_ACTS.length);
  var lid = qVal(q, 'lid') || ('vr_' + guest.id + '_' + host.id + '_' + (qVal(q, 'd') || todayKey()));
  var isNew = true;
  if (hasClaimedGift(lid)) {
    isNew = false;
  } else {
    markClaimedGift(lid);
    state.coins += 5;
    bumpStat('visits');
    save();
    burst(187, 240, '#F5D98B', 12);
  }
  closeOtherPanels();
  ui.incoming = { kind: 'visitReturn', cap: guest.id, host: host.id, msg: msg, acts: acts, d: qVal(q, 'd') || todayKey(), isNew: isNew };
  ui.tab = 'home';
  ui.panel = 'incoming';
  showToast(isNew ? guest.name + ' 从朋友家回来啦 · +5 菇币' : guest.name + ' 已经从朋友家回来过啦');
}
// ---------- 重复款「换一换」 ----------
function dupCount(id) { return (state.dups && state.dups[id]) || 0; }
function dupCaps() {
  var out = [];
  for (var i = 0; i < CAPS.length; i++) if (dupCount(CAPS[i].id) > 0) out.push(CAPS[i].id);
  return out;
}
function nextCapId(id) {
  for (var i = 0; i < CAPS.length; i++) {
    if (CAPS[i].id === id) return CAPS[(i + 1) % CAPS.length].id;
  }
  return CAPS[0].id;
}
function removeOwnedCap(id) {
  for (var i = 0; i < state.owned.length; i++) {
    if (state.owned[i].cap === id) {
      state.owned.splice(i, 1);
      if (state.active === id) state.active = state.owned.length ? state.owned[0].cap : null;
      return true;
    }
  }
  return false;
}
function openExchangePanel(offerId) {
  var offer = isValidCap(offerId) ? offerId : '';
  if (!offer) {
    var dup = dupCaps();
    if (!dup.length) { showToast('还没有重复的小菇，再拆几次盲盒吧'); return; }
    offer = dup[0];
  }
  if (dupCount(offer) <= 0) { showToast('这只小菇还没有重复的，没法换哦'); return; }
  closeOtherPanels();
  var want = nextCapId(offer);
  ui.exchange = { offer: offer, want: want, incoming: false, result: '', done: false, receiptSent: false, xid: '' };
  ui.panel = 'exchange';
}
function sendExchange() {
  var ex = ui.exchange;
  if (!ex || ex.incoming) return;
  if (dupCount(ex.offer) <= 0) { showToast('这只小菇已经没有多余的可换啦'); return; }
  state.dups[ex.offer] = dupCount(ex.offer) - 1;
  save();
  var xid = newId('x');
  ex.xid = xid;
  doShare('exchange', { cap: ex.offer, want: ex.want, d: todayKey(), xid: xid });
  closeOtherPanels();
  showToast('交换卡寄出去啦，等朋友拿「' + capById(ex.want).name + '」来换');
}
function openExchangeIncoming(q) {
  var offer = capById(qVal(q, 'cap'));
  var want = capById(qVal(q, 'want'));
  var xid = qVal(q, 'xid') || ('x_' + offer.id + '_' + want.id + '_' + (qVal(q, 'd') || todayKey()));
  closeOtherPanels();
  var ex = { offer: offer.id, want: want.id, incoming: true, xid: xid, d: qVal(q, 'd') || todayKey(), result: '', done: false, receiptSent: false };
  if (hasClaimedGift(xid)) {
    ex.done = true;
    ex.result = '这次交换已经完成过啦';
  } else if (isOwned(offer.id)) {
    ex.result = '你已经拥有「' + offer.name + '」啦，不需要换';
  } else if (!isOwned(want.id)) {
    ex.result = '你还没有「' + want.name + '」，暂时换不了';
  }
  ui.exchange = ex;
  ui.tab = 'blind';
  ui.panel = 'exchange';
  if (ex.result) showToast('收到一张交换卡');
  else showToast(offer.name + ' 的主人想用 TA 的重复款换你的 ' + want.name);
}
function acceptExchange() {
  var ex = ui.exchange;
  if (!ex) return;
  if (ex.done) return;
  if (!isOwned(ex.want)) { ex.result = '你还没有「' + capById(ex.want).name + '」，暂时换不了'; return; }
  if (isOwned(ex.offer)) { ex.result = '你已经拥有「' + capById(ex.offer).name + '」啦，不需要换'; return; }
  var give = capById(ex.want), get = capById(ex.offer);
  removeOwnedCap(give.id);
  addOwnedCap(get.id, todayKey());
  markClaimedGift(ex.xid);
  ex.done = true;
  ex.result = '用「' + give.name + '」换到了「' + get.name + '」！';
  save();
  burst(187, 240, '#F5D98B', 14);
  showToast('换到 ' + get.name + ' 啦');
}
function sendExchangeReceipt() {
  var ex = ui.exchange;
  if (!ex || !ex.done || ex.receiptSent) return;
  ex.receiptSent = true;
  doShare('exchangeDone', { cap: ex.offer, want: ex.want, xid: ex.xid, d: ex.d || todayKey() });
  closeOtherPanels();
  showToast('回执发出去啦，TA 就能收到你的 ' + capById(ex.want).name + ' 了');
}
function receiveExchangeDone(q) {
  var offer = capById(qVal(q, 'cap'));
  var want = capById(qVal(q, 'want'));
  var xid = qVal(q, 'xid');
  var isNew = true;
  if (xid && hasClaimedGift(xid)) {
    isNew = false;
  } else {
    if (xid) markClaimedGift(xid);
    if (isOwned(want.id)) {
      state.coins += 15;
      isNew = false;
      save();
      showToast('换到了「' + want.name + '」，你已经有啦 · 返还 +15 菇币');
    } else {
      addOwnedCap(want.id, todayKey());
      save();
      burst(187, 240, '#F5D98B', 14);
      showToast('换到「' + want.name + '」啦');
    }
  }
  closeOtherPanels();
  ui.incoming = { kind: 'exchangeDone', cap: want.id, host: offer.id, isNew: isNew };
  ui.tab = 'blind';
  ui.panel = 'incoming';
}
// ---------- 小邮局 ----------
function unreadLetters() {
  var n = 0;
  if (!Array.isArray(state.letters)) return 0;
  for (var i = 0; i < state.letters.length; i++) if (!state.letters[i].read) n++;
  return n;
}
function letterById(id) {
  if (!id || !Array.isArray(state.letters)) return null;
  for (var i = 0; i < state.letters.length; i++) if (state.letters[i].id === id) return state.letters[i];
  return null;
}
function openMailbox() { closeOtherPanels(); ui.panel = 'mail'; }
function openLetter(id) {
  var l = letterById(id);
  if (!l) return;
  if (!l.read) { l.read = true; save(); }
  closeOtherPanels();
  ui.letterId = id;
  ui.panel = 'letter';
}
function openLetterCompose() {
  closeOtherPanels();
  ui.letterMsg = pickOne(LETTER_LINES);
  ui.panel = 'letterCompose';
}
function sendLetter() {
  var msg = cleanText(ui.letterMsg, 36) || pickOne(LETTER_LINES);
  bumpStat('letters');
  doShare('letter', { cap: state.active || 'blue', msg: msg, d: todayKey(), lid: newId('l') });
  closeOtherPanels();
  checkDailyTasks();
  showToast('小纸条寄出去啦，等它慢慢飘到朋友手里');
}
function receiveLetter(q, isReply) {
  if (!Array.isArray(state.letters)) state.letters = [];
  var cap = capById(qVal(q, 'cap'));
  var msg = cleanText(qVal(q, 'msg'), 36) || '今天也要慢慢来呀';
  var day = qVal(q, 'd') || todayKey();
  var lid = qVal(q, 'lid') || ('l_' + cap.id + '_' + day + '_' + hashStr(msg));
  if (letterById(lid)) {
    closeOtherPanels();
    ui.panel = 'mail';
    showToast('这张小纸条已经收下啦');
    return;
  }
  state.letters.unshift({ id: lid, cap: cap.id, msg: msg, d: day, read: false, reply: '', kind: isReply ? 'reply' : 'letter' });
  if (state.letters.length > 30) state.letters.length = 30;
  save();
  closeOtherPanels();
  ui.panel = 'mail';
  showToast(isReply ? '收到朋友的回信啦' : cap.name + ' 的主人寄来一张小纸条');
}
// ---------- 节气互寄 ----------
function openTermCard() {
  var tm = termFor();
  if (!tm) { showToast('今天不是节气或节日哦'); return; }
  var isNew = addTermStamp(tm.md);
  if (isNew) save();
  closeOtherPanels();
  ui.termWish = pickOne(TERM_WISHES, hashStr('termwish|' + todayKey()));
  ui.panel = 'termcard';
  if (isNew) {
    burst(187, 260, '#F5D98B', 12);
    showToast('点亮了「' + tm.name + '」节气印记');
  }
}
function sendTermCard() {
  var tm = termFor();
  if (!tm) return;
  var wish = cleanText(ui.termWish, 20) || pickOne(TERM_WISHES);
  doShare('termcard', { md: tm.md, cap: state.active || 'blue', wish: wish });
  closeOtherPanels();
  showToast('节气明信片寄出去啦');
}
function receiveTermCard(q) {
  var tm = termByMd(qVal(q, 'md'));
  var cap = capById(qVal(q, 'cap'));
  if (!tm) { showToast('这张节气卡有点模糊，没看清是哪一天'); return; }
  var wish = cleanText(qVal(q, 'wish'), 20);
  var isNew = addTermStamp(tm.md);
  save();
  closeOtherPanels();
  ui.incoming = { kind: 'termcard', cap: cap.id, md: tm.md, name: tm.name, line: tm.line, wish: wish, isNew: isNew };
  ui.tab = 'home';
  ui.panel = 'incoming';
  showToast(isNew ? '点亮了「' + tm.name + '」节气印记' : '收到一张「' + tm.name + '」节气卡');
}
// ---------- 今日同题墙 ----------
function wallGeom() {
  var h = Math.max(260, Math.min(400, H - navH - 232));
  return { x: 20, y: 114, w: 335, h: h };
}
var lastWallReq = 0;
function requestWall(force) {
  if (!openCtx) return;
  var now = Date.now();
  if (!force && now - lastWallReq < 3000) return;
  lastWallReq = now;
  var g = wallGeom();
  try {
    openCtx.postMessage({
      type: 'render', mode: 'wall',
      score: scoreOf(), today: todaySnapshot(), question: dailyQuestion(), day: todayKey(),
      TOP: TOP, K: K, dpr: dpr, H: H, W: W, navH: navH,
      wallY: g.y, wallH: g.h,
      pixelW: canvas.width, pixelH: canvas.height
    });
  } catch (e) {}
}
function openWall() {
  closeOtherPanels();
  ui.panel = 'wall';
  requestWall(true);
}
function closeWall() {
  closeOtherPanels();
  if (ui.tab === 'album' && ui.albumTab === 'rank') requestRank(true);
}
// ---------- 好友协力周目标 ----------
function coopGoal() {
  return COOP_GOALS[hashStr('coop|' + weekKey()) % COOP_GOALS.length];
}
function coopGoalById(id) {
  for (var i = 0; i < COOP_GOALS.length; i++) if (COOP_GOALS[i].id === id) return COOP_GOALS[i];
  return null;
}
function coopMyProgress(goal) {
  if (!goal) return 0;
  var wk = weekKey(), td = todayKey(), sum = 0;
  var stats = state.dailyStats || {};
  for (var k in stats) {
    if (k < wk || k > td) continue;
    var s = stats[k] || {};
    if (goal.metric === 'total') sum += (s.pets || 0) + (s.notes || 0) + (s.photos || 0) + (s.draws || 0);
    else sum += (s[goal.metric] || 0);
  }
  return sum;
}
function currentCoop() {
  var c = state.coop;
  var g = coopGoal();
  if (!c || typeof c !== 'object') return null;
  if (c.wk !== weekKey() || c.goal !== g.id) return null;
  return c;
}
function coopCheckReward() {
  var g = coopGoal();
  var c = currentCoop();
  if (!c || c.rewarded) return false;
  var total = coopMyProgress(g) + (c.mate || 0);
  if (total < g.need || (c.mate || 0) <= 0) return false;
  c.rewarded = true;
  if (c.xid && !hasClaimedGift('co:' + c.xid)) markClaimedGift('co:' + c.xid);
  state.coins += 20;
  bumpStat('coop');
  save();
  burst(187, 260, '#F5D98B', 16);
  showToast('本周协力目标达成啦 · +20 菇币');
  return true;
}
function openCoopPanel() {
  closeOtherPanels();
  ui.coopIncoming = null;
  ui.panel = 'coop';
  coopCheckReward();
}
function sendCoopInvite() {
  var g = coopGoal();
  var c = currentCoop();
  if (!c) {
    c = { wk: weekKey(), goal: g.id, xid: newId('co'), mate: 0, mateCap: '', rewarded: false };
    state.coop = c;
    save();
  }
  doShare('coop', { goal: g.id, mine: coopMyProgress(g), wk: weekKey(), xid: c.xid });
  closeOtherPanels();
  showToast('协力邀请发出去啦，等朋友一起完成');
}
function openCoopIncoming(q) {
  var goal = coopGoalById(qVal(q, 'goal')) || coopGoal();
  var wk = qVal(q, 'wk') || weekKey();
  var xid = qVal(q, 'xid') || ('co_' + goal.id + '_' + wk);
  var friendProgress = clamp(parseInt(qVal(q, 'mine'), 10) || 0, 0, 9999);
  var expired = wk !== weekKey();
  closeOtherPanels();
  ui.coopIncoming = {
    goal: goal.id, wk: wk, xid: xid, friendProgress: friendProgress,
    host: gapCapFallback(qVal(q, 'cap')), expired: expired, done: false, sent: false, result: ''
  };
  ui.panel = 'coop';
  showToast(expired ? '这个协力目标来自上一周，已经过期啦' : '朋友发起了本周协力目标');
}
function finishCoopIncoming(achieved) {
  var inc = ui.coopIncoming;
  if (!inc || inc.done) return;
  var goal = coopGoalById(inc.goal) || coopGoal();
  var my = coopMyProgress(goal);
  if (inc.expired) { inc.result = '这周的协力目标已经过去啦'; return; }
  var total = my + inc.friendProgress;
  var reached = achieved && total >= goal.need;
  var prev = state.coop;
  if (reached) {
    var key = 'co:' + inc.xid;
    if (!hasClaimedGift(key)) {
      markClaimedGift(key);
      state.coins += 20;
      bumpStat('coop');
      burst(187, 240, '#F5D98B', 14);
    }
    inc.result = '协力达成！一起 +20 菇币，回信告诉朋友吧';
  } else {
    inc.result = '已经把进度告诉朋友啦，一起加油';
  }
  // 把「加入朋友的目标」落到自己的协力面板里，之后打开还能看到双方进度
  state.coop = {
    wk: inc.wk, goal: goal.id, xid: inc.xid,
    mate: inc.friendProgress, mateCap: inc.host,
    rewarded: reached || !!(prev && prev.xid === inc.xid && prev.rewarded)
  };
  save();
  inc.done = true;
  inc.sent = true;
  doShare('coopJoin', { goal: goal.id, mine: my, wk: inc.wk, xid: inc.xid });
}
function receiveCoopJoin(q) {
  var goal = coopGoalById(qVal(q, 'goal'));
  if (!goal) { showToast('这张协力卡有点模糊，没看清目标'); return; }
  var wk = qVal(q, 'wk') || weekKey();
  if (wk !== weekKey()) { showToast('这周的协力目标已经过去啦'); return; }
  var xid = qVal(q, 'xid') || '';
  var mate = clamp(parseInt(qVal(q, 'mine'), 10) || 0, 0, 9999);
  var mateCap = gapCapFallback(qVal(q, 'cap'));
  var c = currentCoop();
  if (!c) {
    c = { wk: wk, goal: goal.id, xid: xid || newId('co'), mate: 0, mateCap: '', rewarded: false };
    state.coop = c;
  }
  if (xid) c.xid = xid;
  c.mate = mate;
  c.mateCap = mateCap;
  var total = coopMyProgress(goal) + mate;
  var justDone = false;
  if (total >= goal.need && !c.rewarded) {
    c.rewarded = true;
    if (c.xid && !hasClaimedGift('co:' + c.xid)) markClaimedGift('co:' + c.xid);
    state.coins += 20;
    bumpStat('coop');
    justDone = true;
    burst(187, 240, '#F5D98B', 16);
  }
  save();
  closeOtherPanels();
  ui.coopIncoming = null;
  ui.panel = 'coop';
  showToast(justDone ? '本周协力目标达成啦 · +20 菇币' : '朋友加入了协力目标 · 还差 ' + Math.max(0, goal.need - total) + ' ' + goal.unit);
}

// ---------- 许愿池 ----------
function wishById(id) {
  for (var i = 0; i < WISH_POOL.length; i++) if (WISH_POOL[i].id === id) return WISH_POOL[i];
  return null;
}
function wishText(id) {
  var w = wishById(id);
  return w ? w.text : '一个小小心愿';
}
function currentWish() {
  if (!state.wish || typeof state.wish !== 'object') return null;
  if (state.wish.d !== todayKey()) return null;
  if (!wishById(state.wish.id)) return null;
  return state.wish;
}
function openWishPanel() {
  closeOtherPanels();
  ui.coopIncoming = null;
  ui.panel = 'wish';
}
function chooseWish(id) {
  if (!wishById(id)) return;
  var cur = currentWish();
  if (cur && cur.lit > 0 && cur.id !== id) { showToast('已经有朋友帮你点亮啦，明天再换一个吧'); return; }
  state.wish = { d: todayKey(), id: id, lit: cur && cur.id === id ? (cur.lit || 0) : 0 };
  save();
  if (!cur || cur.id !== id) showToast('今天的小心愿记下啦');
}
function sendWish() {
  var w = currentWish();
  if (!w) { showToast('先选一个今天的小心愿吧'); return; }
  doShare('wish', { id: w.id, d: w.d, wid: newId('w'), cap: state.active || 'blue' });
  closeOtherPanels();
  showToast('心愿卡寄出去啦，等朋友来点亮');
}
function receiveWish(q) {
  var id = qVal(q, 'id');
  if (!wishById(id)) { showToast('这张心愿卡有点模糊，没看清愿望'); return; }
  var cap = capById(qVal(q, 'cap'));
  var d = qVal(q, 'd') || todayKey();
  var wid = qVal(q, 'wid') || ('w_' + id + '_' + d + '_' + cap.id);
  closeOtherPanels();
  ui.incoming = { kind: 'wish', cap: cap.id, id: id, d: d, wid: wid, lit: hasClaimedGift('lit:' + wid) };
  ui.tab = 'home';
  ui.panel = 'incoming';
  showToast(cap.name + ' 的主人寄来一个小愿望');
}
function lightWish() {
  var inc = ui.incoming;
  if (!inc || inc.kind !== 'wish') return;
  if (inc.lit) { showToast('你已经帮 TA 点亮过啦'); return; }
  markClaimedGift('lit:' + inc.wid);
  inc.lit = true;
  bumpStat('wishes');
  save();
  burst(187, 240, '#F5D98B', 12);
  doShare('wishLit', { id: inc.id, d: inc.d, wid: inc.wid, cap: state.active || 'blue' });
  showToast('点亮啦 · 把这份心意寄回去');
}
function receiveWishLit(q) {
  var id = qVal(q, 'id');
  var d = qVal(q, 'd') || todayKey();
  var wid = qVal(q, 'wid') || ('w_lit_' + id + '_' + d);
  var cap = capById(qVal(q, 'cap'));
  var key = 'lit:' + wid;
  var isNew = false;
  if (!hasClaimedGift(key)) {
    markClaimedGift(key);
    isNew = true;
    var w = currentWish();
    if (w && w.d === d && w.id === id) {
      w.lit = (w.lit || 0) + 1;
      save();
    }
  }
  closeOtherPanels();
  var w2 = currentWish();
  var matches = w2 && w2.d === d && w2.id === id;
  ui.incoming = {
    kind: 'wishLit', cap: cap.id, id: id, d: d, isNew: isNew,
    lit: matches ? (w2.lit || 0) : 0, text: wishText(id)
  };
  ui.tab = 'home';
  ui.panel = 'incoming';
  showToast(isNew ? cap.name + ' 的主人帮你点亮了心愿' : '这份点亮已经收过啦');
}

// ---------- 今日约定（每日三件小事，增强参与感） ----------
function dailyTasks() {
  var td = todayKey();
  var st = (state.dailyStats && state.dailyStats[td]) || {};
  var pet = (st.pets || 0) > 0;
  var answer = !!(state.dailyAnswers && state.dailyAnswers[td]);
  var letter = (st.letters || 0) > 0;
  return { pet: pet, answer: answer, letter: letter, count: (pet ? 1 : 0) + (answer ? 1 : 0) + (letter ? 1 : 0) };
}
function checkDailyTasks() {
  var td = todayKey();
  var t = dailyTasks();
  if (t.count < 3 || state.taskRewardDay === td) return false;
  state.taskRewardDay = td;
  state.coins += 12;
  save();
  burst(187, 420, '#F5D98B', 16);
  showToast('今日约定都完成啦 · +12 菇币');
  if (tipOnce('tasks:' + td)) {
    pushMoment('今天的三件小事都做完啦', '陪陪小菇、答一句、写张纸条，慢日子又满了一点', state.active || 'blue', 'daily', {});
  }
  return true;
}
function openTasksPanel() { closeOtherPanels(); ui.panel = 'tasks'; }
function openPosterPanel(mode) {
  openPoster(mode, mode === 'postcard' ? pickOne(VISIT_MSGS) : '今天也要慢慢来呀');
  closeOtherPanels();
  ui.panel = 'poster';
}
function openReportPoster() {
  closeOtherPanels();
  openPoster('report');
  ui.panel = 'poster';
}
function openMomentPanel() {
  closeOtherPanels();
  openPoster('moment');
  var owned = state.owned.length ? state.owned : [{ cap: state.active || 'blue' }];
  var p = ui.poster;
  p.cap = state.active || owned[0].cap || 'blue';
  p.lineIdx = hashStr('moment|' + todayKey() + '|' + p.cap) % MOMENT_LINES.length;
  p.line = MOMENT_LINES[p.lineIdx];
  ui.panel = 'poster';
}
function todayMomentShared() {
  return !!(state.tips && state.tips['momentReward:' + todayKey()]);
}
function markMomentShared(action) {
  var td = todayKey();
  bumpStat('moments');
  var first = tipOnce('momentReward:' + td);
  if (first) {
    state.coins += 5;
    save();
    burst(187, 260, '#F5D98B', 12);
    showToast((action === 'save' ? '保存好啦' : '卡片准备好啦') + ' · 今日朋友圈打卡 +5 菇币');
  } else {
    save();
    showToast(action === 'save' ? '保存好啦，打开朋友圈选这张图吧' : '选「发送给朋友」或先保存再发朋友圈');
  }
}
function posterToFile() {
  try {
    if (canvas.toTempFilePathSync && ui.posterRect) {
      var r = ui.posterRect;
      var scale = dpr * K;
      var x = Math.round(r.x * scale);
      var y = Math.round((r.y + TOP) * scale);
      var w = Math.round(r.w * scale);
      var h = Math.round(r.h * scale);
      var square = ui.poster && ui.poster.mode === 'sticker';
      var isMomentPoster = ui.poster && ui.poster.mode === 'moment';
      var isReportPoster = ui.poster && ui.poster.mode === 'report';
      return canvas.toTempFilePathSync({
        x: x, y: y, width: w, height: h,
        destWidth: square ? 500 : 600,
        destHeight: square ? 500 : (isMomentPoster ? 840 : (isReportPoster ? 1070 : 800))
      });
    }
  } catch (e) {}
  return '';
}
function sharePoster() {
  var mode = ui.poster && ui.poster.mode;
  if (mode === 'moment') { shareMomentPoster(); return; }
  if (mode === 'report') {
    var rf = posterToFile();
    var rr = weeklyReport();
    doShare('report', rf ? { n: rr.total, imageUrl: rf } : { n: rr.total });
    return;
  }
  var file = posterToFile();
  var kind = mode === 'postcard' ? 'postcard' : 'sticker';
  doShare(kind, file ? { imageUrl: file } : {});
}
function savePoster() {
  var file = posterToFile();
  var isMoment = ui.poster && ui.poster.mode === 'moment';
  if (!file) {
    showToast(isMoment ? '当前环境暂不支持保存图片，先在真机试试吧' : '当前环境暂不支持保存图片，可以先转发给朋友');
    return;
  }
  if (isMoment) saveImageToAlbum(file, '保存好啦，打开朋友圈选这张图吧', function (act) { markMomentShared(act === 'share' ? 'share' : 'save'); });
  else if (ui.poster && ui.poster.mode === 'report') saveImageToAlbum(file, '周报长图保存好啦，可以发朋友圈啦');
  else saveImageToAlbum(file, '保存好啦，可以发给朋友或发圈啦');
}
function shareMomentPoster() {
  var file = posterToFile();
  if (!file) { showToast('当前环境暂不支持分享图片，先在真机试试吧'); return; }
  if (WX.showShareImageMenu) {
    try {
      WX.showShareImageMenu({
        path: file,
        success: function () { markMomentShared('share'); },
        fail: function () { showToast('可以点「保存到相册」再发朋友圈'); }
      });
      return;
    } catch (e) {}
  }
  saveImageToAlbum(file, '保存好啦，打开朋友圈选这张图吧', function () { markMomentShared('save'); });
}
function shareSticker() {
  if (IS_SHELL) { showToast('当前环境暂不能生成图片，先在真机试试吧'); return; }
  openPosterPanel('sticker');
}
function sharePostcard() {
  if (IS_SHELL) { showToast('当前环境暂不能生成图片，先在真机试试吧'); return; }
  openPosterPanel('postcard');
}
function closePoster() { ui.panel = ''; ui.poster = null; ui.posterRect = null; }
function openVisitCompose() {
  closeOtherPanels();
  ui.visitMsg = pickOne(VISIT_MSGS);
  ui.panel = 'visitCompose';
}
function sendVisit() {
  var p = visitPayload(state.active || 'blue', ui.visitMsg, todayKey());
  doShare('visit', { cap: p.cap, msg: p.msg, d: p.d });
  ui.panel = '';
  showToast('小菇带着这句话出门串门啦');
}
function currentGuest() {
  var g = state.guest;
  if (!g || typeof g !== 'object') return null;
  if (!isValidCap(g.cap)) return null;
  if (g.d && g.d !== todayKey()) return null;
  return g;
}
function currentRelay() {
  if (!state.relay || typeof state.relay !== 'object') state.relay = { day: todayKey(), lines: [] };
  if (!state.relay.day) state.relay.day = todayKey();
  if (!Array.isArray(state.relay.lines)) state.relay.lines = [];
  return state.relay;
}
function openPoster(mode, msg) {
  ui.poster = {
    mode: mode || 'sticker',
    line: pickOne(STICKER_LINES),
    lineIdx: 0,
    msg: msg || '今天也要慢慢来呀',
    spotIdx: Math.floor(Math.random() * PHOTO_SPOTS.length),
    cap: state.active || 'blue',
    ownedIdx: 0
  };
  ui.posterRect = null;
}
function daysSince(dayKey) {
  try {
    return Math.max(1, Math.floor((Date.now() - new Date(dayKey + 'T00:00:00').getTime()) / 86400000) + 1);
  } catch (e) { return 1; }
}
function daysTogether() { return daysSince(state.firstDay || todayKey()); }
function dailyQuestion(day) {
  return DAILY_QUESTIONS[hashStr('q|' + (day || todayKey())) % DAILY_QUESTIONS.length];
}
function termFor(day) {
  var md = (day || todayKey()).slice(5);
  for (var i = 0; i < TERMS.length; i++) if (TERMS[i].md === md) return TERMS[i];
  return null;
}
function termByMd(md) {
  if (!md) return null;
  md = String(md);
  if (md.length > 5) md = md.slice(5);
  for (var i = 0; i < TERMS.length; i++) if (TERMS[i].md === md) return TERMS[i];
  return null;
}
function hasTermStamp(md) {
  if (!md || !Array.isArray(state.termStamps)) return false;
  return state.termStamps.indexOf(md) >= 0;
}
function addTermStamp(md) {
  if (!md) return false;
  if (!Array.isArray(state.termStamps)) state.termStamps = [];
  if (state.termStamps.indexOf(md) >= 0) return false;
  state.termStamps.push(md);
  return true;
}
function compatOf(a, b, day) {
  var pair = a < b ? (a + '|' + b) : (b + '|' + a);
  return 60 + (hashStr(pair + '|' + (day || todayKey())) % 41);
}
function newId(prefix) {
  return (prefix || '') + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36);
}
function bumpStat(key) {
  var td = todayKey();
  if (!state.dailyStats || typeof state.dailyStats !== 'object') state.dailyStats = {};
  var s = state.dailyStats[td];
  if (!s) { s = { pets: 0, notes: 0, photos: 0, draws: 0 }; state.dailyStats[td] = s; }
  s[key] = (s[key] || 0) + 1;
  var keys = [];
  for (var k in state.dailyStats) keys.push(k);
  if (keys.length > 14) {
    keys.sort();
    while (keys.length > 14) delete state.dailyStats[keys.shift()];
  }
}
function weeklyReport() {
  var days = [], pets = 0, notes = 0, photos = 0, draws = 0;
  var now = new Date();
  for (var i = 6; i >= 0; i--) {
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    var key = todayKey(d);
    var s = (state.dailyStats && state.dailyStats[key]) || {};
    var item = {
      key: key,
      label: (d.getMonth() + 1) + '/' + d.getDate(),
      pets: s.pets || 0, notes: s.notes || 0, photos: s.photos || 0, draws: s.draws || 0
    };
    item.total = item.pets + item.notes + item.photos + item.draws;
    days.push(item);
    pets += item.pets; notes += item.notes; photos += item.photos; draws += item.draws;
  }
  return {
    days: days, pets: pets, notes: notes, photos: photos, draws: draws,
    total: pets + notes + photos + draws, daysCount: daysTogether()
  };
}
function todaySnapshot() {
  var si = slotIndex(new Date().getHours());
  var evIdx = hashStr(todayKey() + '|' + si) % LIFE_EVENTS.length;
  var photo = (state.photos && state.photos.length) ? state.photos[0].spot : '';
  var bondIdx = 0;
  for (var i = 0; i < BOND_LEVELS.length; i++) if (state.petCount >= BOND_LEVELS[i].min) bondIdx = i;
  var ans = (state.dailyAnswers && state.dailyAnswers[todayKey()]) || '';
  ans = String(ans).slice(0, 24);
  var evTitle = LIFE_EVENTS[evIdx] ? LIFE_EVENTS[evIdx].title : '';
  var slot = SLOTS[si];
  var g = currentGuest();
  var wsh = currentWish();
  return {
    d: todayKey(), c: (state.active || 'blue'), e: evIdx, et: evTitle, p: photo, b: bondIdx, a: ans,
    m: slot ? slot.mood : '', v: g ? g.cap : '', w: wsh ? wsh.id : '', wl: wsh ? (wsh.lit || 0) : 0
  };
}
function todayPayload() {
  try { return JSON.stringify(todaySnapshot()); } catch (e) { return ''; }
}
function tipOnce(key) {
  if (!state.tips || typeof state.tips !== 'object') state.tips = {};
  if (state.tips[key]) return false;
  state.tips[key] = true;
  return true;
}
function isValidCap(id) {
  for (var i = 0; i < CAPS.length; i++) if (CAPS[i].id === id) return true;
  return false;
}
function qVal(q, key) {
  if (!q || q[key] === undefined || q[key] === null) return '';
  var v = String(q[key]);
  try { return decodeURIComponent(v); } catch (e) { return v; }
}
var milestoneQueue = [];
function checkMilestones() {
  if (!state.tips || typeof state.tips !== 'object') state.tips = {};
  var n = daysTogether();
  var anniv = [7, 30, 100, 365];
  var hitA = 0;
  for (var i = 0; i < anniv.length; i++) if (n >= anniv[i]) hitA = anniv[i];
  if (hitA && !state.tips['anniv:' + hitA]) {
    // 跳过中途未弹过的档位，只展示当前最高档并全部标记已读，避免回归时连续弹窗
    for (var ia = 0; ia < anniv.length && anniv[ia] <= hitA; ia++) state.tips['anniv:' + anniv[ia]] = true;
    var acap = capById(state.active || 'blue');
    milestoneQueue.push({
      title: '和' + acap.name + '相伴 ' + hitA + ' 天啦',
      line: '慢日子走了 ' + hitA + ' 天，谢谢你一直都在',
      cap: acap.id, shareKind: 'milestone', shareExtra: { n: hitA }
    });
  }
  var st = [3, 7, 30];
  var hitS = 0;
  for (var j = 0; j < st.length; j++) if ((state.streak || 0) >= st[j]) hitS = st[j];
  if (hitS && !state.tips['streak:' + hitS]) {
    for (var js = 0; js < st.length && st[js] <= hitS; js++) state.tips['streak:' + st[js]] = true;
    var scap = capById(state.active || 'blue');
    milestoneQueue.push({
      title: '连续陪伴 ' + hitS + ' 天啦',
      line: '小菇每天都记得你来过',
      cap: scap.id, shareKind: 'milestone', shareExtra: { n: hitS }
    });
  }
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
  str = String(str == null ? '' : str);
  var lines = [];
  var paras = str.split('\n');
  for (var p = 0; p < paras.length; p++) {
    var line = '';
    var para = paras[p];
    for (var i = 0; i < para.length; i++) {
      var t = line + para[i];
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = para[i]; }
      else line = t;
    }
    lines.push(line);
  }
  return lines;
}
function fitText(str, maxW, size) {
  ctx.font = 'normal ' + size + 'px ' + FONT;
  str = String(str == null ? '' : str);
  if (ctx.measureText(str).width <= maxW) return str;
  var out = str;
  while (out.length > 1 && ctx.measureText(out + '…').width > maxW) out = out.slice(0, -1);
  return out + '…';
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
  lastOpen: '',
  claimedGifts: [],
  visits: [],
  dailyAnswers: {},
  dailyStats: {},
  seenScenes: {},
  tips: {},
  relay: { day: '', lines: [] },
  streak: 0,
  lastVisitDay: '',
  guest: null,
  letters: [],
  termStamps: [],
  taskRewardDay: '',
  dups: {},
  pokeDay: '',
  pokedRows: [],
  coop: null,
  wish: null
};
try {
  var raw = WX.getStorageSync(SAVE_KEY);
  if (raw && typeof raw === 'object') {
    for (var k in state) if (raw[k] !== undefined) state[k] = raw[k];
  }
} catch (e) {}
if (!Array.isArray(state.owned)) state.owned = [];
if (!Array.isArray(state.notes)) state.notes = [];
if (!Array.isArray(state.photos)) state.photos = [];
if (!Array.isArray(state.props)) state.props = [];
if (!Array.isArray(state.claimedGifts)) state.claimedGifts = [];
if (!Array.isArray(state.visits)) state.visits = [];
if (!state.dailyAnswers || typeof state.dailyAnswers !== 'object') state.dailyAnswers = {};
if (!state.dailyStats || typeof state.dailyStats !== 'object') state.dailyStats = {};
if (!state.seenScenes || typeof state.seenScenes !== 'object') state.seenScenes = {};
if (typeof state.pity !== 'number' || state.pity < 0) state.pity = 0;
if (!state.tips || typeof state.tips !== 'object') state.tips = {};
if (!state.relay || typeof state.relay !== 'object') state.relay = { day: '', lines: [] };
if (!Array.isArray(state.relay.lines)) state.relay.lines = [];
if (!state.guest || typeof state.guest !== 'object') state.guest = null;
if (!Array.isArray(state.letters)) state.letters = [];
else state.letters = state.letters.filter(function (l) { return l && typeof l === 'object' && l.id; });
if (!Array.isArray(state.termStamps)) state.termStamps = [];
else state.termStamps = state.termStamps.filter(function (md) { return typeof md === 'string' && md; });
if (!state.dups || typeof state.dups !== 'object') state.dups = {};
if (!Array.isArray(state.pokedRows)) state.pokedRows = [];
if (!state.coop || typeof state.coop !== 'object') state.coop = null;
if (!state.wish || typeof state.wish !== 'object') state.wish = null;
function save() {
  try { WX.setStorageSync(SAVE_KEY, state); } catch (e) {}
  reportScore(false);
}

// ---------- 微信能力：普通转发 ----------
function shareTitle(kind, extra) {
  var cap = capById(state.active || 'blue');
  var slot = SLOTS[slotIndex(new Date().getHours())];
  extra = extra || {};
  if (kind === 'unlock') return '终于遇见「' + cap.name + '」！它正在小菇的慢日子里过日子';
  if (kind === 'photo') return '带 ' + cap.name + ' 拍了张合影，今天的风很软～';
  if (kind === 'gift') return '送你一顶「' + capById(extra.cap).name + '」，来收下这份小礼物吧';
  if (kind === 'visit') return capById(extra.cap || (state.active || 'blue')).name + ' 来你家串门啦，开开门吧';
  if (kind === 'letter') return '给你留了一张小纸条：' + String(extra.msg || '今天也要慢慢来呀').slice(0, 24);
  if (kind === 'letterReply') return '回你一张小纸条：' + String(extra.msg || '今天也要慢慢来呀').slice(0, 24);
  if (kind === 'termcard') {
    var tmc = termByMd(extra.md);
    if (!tmc) return '寄给你一张节气明信片';
    return '「' + tmc.name + '」节气明信片：' + (extra.wish || tmc.line);
  }
  if (kind === 'visitReturn') {
    return capById(extra.cap || 'blue').name + ' 从朋友家回来啦：' + String(extra.msg || '今天也被好好照顾了').slice(0, 24);
  }
  if (kind === 'exchange') {
    return '用我多出来的一只「' + capById(extra.cap).name + '」换你的「' + capById(extra.want).name + '」，换吗？';
  }
  if (kind === 'exchangeDone') {
    return '换好啦！我把「' + capById(extra.want).name + '」寄给你，快收下';
  }
  if (kind === 'coop') {
    var cg = coopGoalById(extra.goal) || coopGoal();
    return '这周一起完成「' + cg.title + '」吧，我已经走了 ' + (extra.mine || 0) + ' ' + cg.unit;
  }
  if (kind === 'coopJoin') {
    var cg2 = coopGoalById(extra.goal) || coopGoal();
    return '我加入协力目标啦！「' + cg2.title + '」我们已经有 ' + ((extra.mine || 0) + '') + ' ' + cg2.unit + '了';
  }
  if (kind === 'wish') {
    return '我有个小小心愿：' + wishText(extra.id) + '，能帮我点亮吗？';
  }
  if (kind === 'wishLit') {
    return '帮你点亮心愿啦：' + wishText(extra.id) + ' ✦';
  }
  if (kind === 'moment') {
    var mcapId = isValidCap(extra.cap) ? extra.cap : (state.active || 'blue');
    var mcap = capById(mcapId);
    var evm = LIFE_EVENTS[(parseInt(extra.e, 10) || 0) % LIFE_EVENTS.length];
    if (extra.a) return '今日一问：' + dailyQuestion() + ' 我的答案是「' + extra.a + '」';
    if (evm) return '我的 ' + mcap.name + ' 今天「' + evm.title + '」，你的小菇呢？';
    return '我的 ' + mcap.name + ' 今天也在慢慢过日子';
  }
  if (kind === 'answer') return extra.a
    ? '今日一问：' + dailyQuestion() + ' 我的答案是「' + extra.a + '」'
    : '今日一问：' + dailyQuestion() + ' 我的答案是……';
  if (kind === 'compat') {
    var mc = capById(extra.cap || (state.active || 'blue'));
    return extra.pct
      ? '今天我的 ' + mc.name + ' 和 ' + capById(extra.with).name + ' 合拍 ' + extra.pct + '%，你呢？'
      : '今天我的 ' + mc.name + ' 和你合拍吗？来算一算';
  }
  if (kind === 'quiz') {
    var zi = parseInt(extra.qi, 10);
    if (isNaN(zi)) zi = 0;
    var zq = QUIZ_BANK[zi % QUIZ_BANK.length];
    return '小菇小测验：' + zq.q + ' 你能答对吗？';
  }
  if (kind === 'milestone') return '和 ' + cap.name + ' 相遇 ' + (extra.n || 1) + ' 天啦，慢日子还在继续';
  if (kind === 'report') return '我的小菇这周走了 ' + (extra.n || 0) + ' 步慢日子，来看看周报';
  if (kind === 'bond') return '我和 ' + cap.name + ' 的亲近度升到「' + (extra.bond || bondInfo(state.petCount).name) + '」啦';
  if (kind === 'note') return '我的 ' + cap.name + ' 给便签回信啦，来听听它说了什么';
  if (kind === 'term') { var tm = termFor(); return '今天' + (tm ? tm.name : '') + '，我的 ' + cap.name + ' 正在过慢日子'; }
  if (kind === 'event') { var ev = LIFE_EVENTS[(parseInt(extra.e, 10) || 0) % LIFE_EVENTS.length]; return '我的小菇今天「' + ev.title + '」，你的呢？'; }
  if (kind === 'sticker') return '我做了一张 ' + cap.name + ' 表情包，送你一张';
  if (kind === 'postcard') return '寄给你一张 ' + cap.name + ' 的明信片，今天也要慢慢来';
  if (kind === 'relay') return '我在写一个小菇故事，来接一句吧';
  if (kind === 'thanks') return '谢谢你送的小菇，今天也被温柔到了';
  if (kind === 'daily') return '我的 ' + cap.name + ' 正在' + slot.name + '，来陪它坐一会儿吧';
  return '我的 ' + cap.name + ' 正在' + slot.name + '，来陪它坐一会儿吧';
}
function shareImage() {
  try {
    if (canvas.toTempFilePathSync) {
      // 画布坐标按设备像素计：逻辑坐标需乘以 dpr * K
      var scale = dpr * K;
      var sy = Math.round((TOP + 10) * scale);
      var h = Math.min(canvas.height - sy - 4, Math.round(canvas.width * 0.8));
      return canvas.toTempFilePathSync({
        x: 0, y: sy,
        width: canvas.width, height: Math.max(100, h),
        destWidth: 500, destHeight: 400
      });
    }
  } catch (e) {}
  return '';
}
function shareQuery(kind, extra) {
  var q = 'scene=' + enc(kind || 'daily');
  q += '&cap=' + enc(extra && extra.cap ? extra.cap : (state.active || 'blue'));
  q += '&d=' + enc(extra && extra.d ? extra.d : todayKey());
  if (extra) {
    for (var k in extra) {
      if (k === 'cap' || k === 'imageUrl' || k === 'd') continue;
      if (extra[k] === undefined || extra[k] === null || extra[k] === '') continue;
      q += '&' + k + '=' + enc(String(extra[k]));
    }
  }
  return q;
}
function doShare(kind, extra) {
  extra = extra || {};
  var query = shareQuery(kind, extra);
  var title = shareTitle(kind, extra);
  var opts = { title: title, query: query, imageUrl: extra.imageUrl || shareImage() };
  if (extra.imageUrl) opts.imageUrl = extra.imageUrl;
  try {
    if (WX.shareAppMessage) WX.shareAppMessage(opts);
    else showToast('分享卡片：' + title);
  } catch (e) { showToast('分享卡片已准备好'); }
}
function shareMenuQuery() {
  return shareQuery('daily', {});
}
function timelinePayload() {
  var td = todayKey();
  var ans = (state.dailyAnswers && state.dailyAnswers[td]) || '';
  var tm = termFor(td);
  var ev = todayEventIdx();
  var extra = { cap: state.active || 'blue', d: td, e: ev };
  if (ans) extra.a = cleanText(ans, 24);
  if (tm) extra.md = tm.md;
  return {
    title: shareTitle('moment', { cap: extra.cap, e: ev, a: ans }),
    query: shareQuery('moment', extra),
    imageUrl: shareImage()
  };
}
try {
  if (WX.showShareMenu) {
    if (WX.onShareTimeline) WX.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] });
    else WX.showShareMenu({ menus: ['shareAppMessage'] });
  }
  if (WX.onShareAppMessage) WX.onShareAppMessage(function () {
    return { title: shareTitle('menu'), imageUrl: shareImage(), query: shareMenuQuery() };
  });
  if (WX.onShareTimeline) WX.onShareTimeline(function () {
    return timelinePayload();
  });
} catch (e) {}
function saveImageToAlbum(filePath, okTip, onOk) {
  if (!filePath) { showToast('图片生成失败，换个方式分享吧'); return; }
  if (WX.saveImageToPhotosAlbum) {
    WX.saveImageToPhotosAlbum({
      filePath: filePath,
      success: function () {
        if (onOk) onOk();
        else showToast(okTip || '已保存到相册');
      },
      fail: function () {
        if (WX.showShareImageMenu) {
          try { WX.showShareImageMenu({ path: filePath }); if (onOk) onOk('share'); }
          catch (e) { showToast('没有保存成功，请检查相册权限'); }
        } else showToast('没有保存成功，请检查相册权限');
      }
    });
  } else if (WX.showShareImageMenu) {
    try { WX.showShareImageMenu({ path: filePath }); if (onOk) onOk('share'); }
    catch (e) { showToast('当前环境暂不支持保存图片'); }
  } else {
    showToast('当前环境暂不支持保存图片');
  }
}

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
    if (openCtx) {
      sharedCanvas = openCtx.canvas || null;
      if (!sharedCanvas && WX.getSharedCanvas) sharedCanvas = WX.getSharedCanvas();
    }
  }
  if (sharedCanvas) {
    if (sharedCanvas.width !== canvas.width) sharedCanvas.width = canvas.width;
    if (sharedCanvas.height !== canvas.height) sharedCanvas.height = canvas.height;
  }
} catch (e) {}
function scoreOf() {
  return state.owned.length * 100 + unlockedScenes().length * 20 + daysTogether() * 10 + Math.floor(state.petCount / 8);
}
var lastReport = 0;
var lastReportDay = '';
var lastRankReq = 0;
function requestRank(force) {
  if (!openCtx) return;
  var now = Date.now();
  if (!force && now - lastRankReq < 3000) return;
  lastRankReq = now;
  try {
    openCtx.postMessage({
      type: 'render',
      score: scoreOf(),
      today: todaySnapshot(),
      question: dailyQuestion(),
      day: todayKey(),
      TOP: TOP, K: K, dpr: dpr, H: H, W: W, navH: navH,
      rankY: 128, rankH: Math.max(220, H - navH - 142),
      poked: state.pokeDay === todayKey() ? state.pokedRows : [],
      pixelW: canvas.width, pixelH: canvas.height
    });
  } catch (e) {}
}
function pokeRankRow(i) {
  var td = todayKey();
  if (state.pokeDay !== td) { state.pokeDay = td; state.pokedRows = []; }
  if (state.pokedRows.indexOf(i) >= 0) { showToast('今天已经戳过 TA 啦'); return; }
  state.pokedRows.push(i);
  var first = tipOnce('poke:' + td);
  if (first) state.coins += 3;
  bumpStat('pokes');
  save();
  showToast(first ? '轻轻戳了戳 TA 的小菇 · +3 菇币' : '轻轻戳了戳 TA 的小菇');
  requestRank(true);
}
function reportScore(force) {
  if (!WX.setUserCloudStorage) return;
  var now = Date.now();
  var td = todayKey();
  if (!force && now - lastReport < 20000 && lastReportDay === td) return;
  lastReport = now;
  lastReportDay = td;
  try {
    WX.setUserCloudStorage({
      KVDataList: [
        { key: 'guguScore', value: String(scoreOf()) },
        { key: 'guguToday', value: todayPayload() }
      ],
      success: function () {
        if (ui && ui.panel === 'wall') requestWall(true);
        else requestRank(true);
      },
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
    // 连续陪伴：昨天来过则 +1，断了就从 1 重新开始
    var y = new Date();
    y.setDate(y.getDate() - 1);
    var yKey = todayKey(y);
    state.streak = state.lastVisitDay === yKey ? (state.streak || 0) + 1 : 1;
    state.lastVisitDay = td;
    // 清理过期的一问答案（保留最近 7 天）
    if (state.dailyAnswers && typeof state.dailyAnswers === 'object') {
      var ak = [];
      for (var a in state.dailyAnswers) ak.push(a);
      ak.sort();
      while (ak.length > 7) delete state.dailyAnswers[ak.shift()];
    }
    // 串门的小菇只在当天出现
    if (state.guest && state.guest.d !== td) state.guest = null;
    // 心愿与协力目标都按天 / 自然周过期
    if (state.wish && state.wish.d !== td) state.wish = null;
    if (state.coop && state.coop.wk !== weekKey()) state.coop = null;
    if (state.relay && state.relay.day && state.relay.day !== td) state.relay = { day: td, lines: [] };
    // 清理按日过期的 tips 键，避免长期积累
    if (state.tips && typeof state.tips === 'object') {
      for (var tk in state.tips) {
        if ((tk.indexOf('term:') === 0 || tk.indexOf('quizReward:') === 0 || tk.indexOf('tasks:') === 0 || tk.indexOf('answerReward:') === 0 || tk.indexOf('momentReward:') === 0 || tk.indexOf('poke:') === 0) && tk.slice(tk.indexOf(':') + 1) < td) delete state.tips[tk];
      }
    }
    // 补上昨天及更早未及回复的便签
    for (var qn = 0; qn < state.notes.length; qn++) {
      var oldNote = state.notes[qn];
      if (oldNote && !oldNote.reply && oldNote.day && oldNote.day !== td) oldNote.reply = replyFor(oldNote.text);
    }
    checkMilestones();
    var tm = termFor(td);
    if (tm && tm.md) addTermStamp(tm.md);
    if (tm && tipOnce('term:' + td)) {
      pushMoment(tm.name + ' · 今日限定', tm.line, state.active || 'blue', 'term', {});
    }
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
  pendingReply: 0,
  pendingReplyId: '',
  poster: null,
  incoming: null,
  panel: '',
  compat: { mine: 'blue', other: 'blue', incoming: false },
  quiz: { qi: 0, pick: -1, result: '' },
  giftPayload: null,
  posterRect: null,
  milestone: null,
  visitMsg: '',
  answerText: '',
  letterId: '',
  letterMsg: '',
  termScroll: 0,
  termWish: '',
  exchange: null,
  coopIncoming: null
};
var particles = [];
var anim = { t: 0, blink: 0, heart: 0 };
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
function drawHill(x0, x1, bottom, y, color, amp, phase) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x0, bottom);
  for (var x = x0; x <= x1; x += 10) {
    ctx.lineTo(x, y + Math.sin((x - x0) * 0.018 + phase) * amp);
  }
  ctx.lineTo(x1, bottom);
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
function drawStars(t, count, x, y, w, h) {
  for (var i = 0; i < count; i++) {
    var sx = x + 6 + randBy(i + 31) * Math.max(1, w - 12);
    var sy = y + 8 + randBy(i + 91) * Math.max(4, h - 12);
    var a = 0.35 + 0.55 * Math.abs(Math.sin(t * 1.6 + i * 2.1));
    ctx.globalAlpha = a;
    ctx.fillStyle = '#FFF6D8';
    ctx.beginPath(); ctx.arc(sx, sy, 1 + randBy(i + 7) * 1.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawFlowers(x0, x1, yTop, yBot, seed) {
  var cols = ['#F6D3D0', '#F5E4A8', '#FFFFFF'];
  if (yBot < yTop) { var tmp = yTop; yTop = yBot; yBot = tmp; }
  for (var i = 0; i < 9; i++) {
    var fx = x0 + 6 + randBy(seed + i * 3) * Math.max(1, x1 - x0 - 12);
    var fy = yTop + randBy(seed + i * 5) * Math.max(0, yBot - yTop);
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
    drawStars(t, 22, x, y, w, h * 0.55);
    drawSun(x + w - 55, y + 52, 18, '#FFF1C4');
    drawHill(x, x + w, y + h, groundY + 16, '#454C70', 8, 1.2);
    drawHouse(x + 32, groundY + 40, 0.9);
    fillRR(x + 48, groundY + 21, 10, 18, 2, '#F9DF9F');
    drawHill(x, x + w, y + h, groundY + 46, '#5C617D', 6, 3);
  } else if (scene === 'sunset') {
    skyGrad(x, y, w, h, '#F7C4A8', '#FBE4BE');
    drawSun(cx + 70, y + h * 0.44, 30, '#FFD48C');
    drawCloud(x + 70 + Math.sin(t * 0.25) * 9, y + 62, 0.9, 0.65);
    drawCloud(x + 265 - Math.sin(t * 0.2) * 7, y + 92, 0.7, 0.5);
    drawHill(x, x + w, y + h, groundY + 2, '#DFAE92', 10, 0.6);
    drawHill(x, x + w, y + h, groundY + 34, '#C79683', 8, 2.4);
    drawHill(x, x + w, y + h, groundY + 60, '#E9C5A3', 6, 1);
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
    drawHill(x, x + w, y + h, groundY + 10, '#B9D6AE', 8, 0.4);
    drawTree(x + 44, groundY + 46, 1.05, '#8EBB91');
    drawTree(x + 300, groundY + 42, 1.15, '#7FAF86');
    drawTree(x + 250, groundY + 26, 0.7, '#A0C89A');
    drawHill(x, x + w, y + h, groundY + 52, '#A6C99C', 6, 2);
    drawFlowers(x, x + w, groundY + h * 0.16, y + h - 6, 12);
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
    drawHill(x, x + w, y + h, groundY + 26, '#9CBBA6', 5, 1);
  } else if (scene === 'market') {
    skyGrad(x, y, w, h, '#4A4A6B', '#7E6A7A');
    drawStars(t, 12, x, y, w, h * 0.5);
    for (var l = 0; l < 7; l++) {
      var lx = x + 30 + l * 48;
      ctx.strokeStyle = 'rgba(255,240,210,0.6)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y + 40); ctx.lineTo(x + w, y + 40); ctx.stroke();
      ctx.fillStyle = l % 2 ? '#F3B27A' : '#E8837A';
      ctx.beginPath(); ctx.ellipse(lx, y + 64, 10, 13, 0, 0, Math.PI * 2); ctx.fill();
    }
    drawHill(x, x + w, y + h, groundY + 30, '#5C566E', 4, 1);
  } else if (scene === 'desk') {
    skyGrad(x, y, w, h, '#4C4F68', '#6B6475');
    drawStars(t, 10, x, y, w, h * 0.5);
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
    drawHill(x, x + w, y + h, groundY + 10, '#C2DEC0', 10, 0.5);
    drawHill(x, x + w, y + h, groundY + 40, '#A5CCA2', 8, 2.1);
    drawFlowers(x, x + w, groundY + h * 0.14, y + h - 6, 5);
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
  // 节气/节日粒子：所有设备同一天看到同一场景（只画大场景，避免缩略图过密）
  var tm = termFor();
  if (tm && tm.fx && w >= 200) {
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    var fx = tm.fx;
    var fcol = fx === 'snow' ? '#FFFFFF' : (fx === 'petal' ? '#F6CDD0' : (fx === 'leaf' ? '#E8B75B' : '#FFF1C4'));
    for (var fi = 0; fi < 14; fi++) {
      var s1 = randBy(fi * 7 + 13);
      var s2 = randBy(fi * 11 + 5);
      var px = x + s1 * w;
      var py = y + ((s2 * h + t * (fx === 'snow' ? 16 : 22)) % h);
      var sx2 = Math.sin(t * 1.4 + fi) * (fx === 'petal' ? 10 : 5);
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 2 + fi);
      ctx.fillStyle = fcol;
      if (fx === 'snow') {
        ctx.beginPath(); ctx.arc(px + sx2, py, 1.6 + s2 * 1.2, 0, Math.PI * 2); ctx.fill();
      } else if (fx === 'petal' || fx === 'leaf') {
        ctx.beginPath(); ctx.ellipse(px + sx2, py, 3.2, 1.8, t * 0.6 + fi, 0, Math.PI * 2); ctx.fill();
      } else {
        var tw = Math.max(0, Math.sin(t * 2.4 + fi * 1.7));
        ctx.beginPath(); ctx.arc(px + sx2, py, 1.2 + tw * 1.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }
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
  if (opts.capMood === 'sleepy') mood = 'sleepy';
  if (mood === 'sleepy') {
    ctx.arc(0, 20, 2.5, 0, Math.PI);
  } else if (mood === 'happy') {
    ctx.arc(0, 15, 5, 0.15, Math.PI - 0.15);
  } else {
    ctx.arc(0, 17, 4, 0.2, Math.PI - 0.2);
  }
  ctx.stroke();

  // 道具
  var prop = opts.prop || '';
  if (opts.grow >= 2) {
    // 亲近度成长：熟悉后帽尖冒小芽，知己后开花
    ctx.strokeStyle = '#7FAF86'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -74); ctx.quadraticCurveTo(2, -86, 0, -94); ctx.stroke();
    ctx.fillStyle = '#9DC99B';
    ctx.beginPath(); ctx.ellipse(-7, -94, 7, 4, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(8, -96, 7, 4, 0.4, 0, Math.PI * 2); ctx.fill();
    if (opts.grow >= 3) {
      ctx.fillStyle = '#F7D2C8';
      ctx.beginPath(); ctx.arc(0, -100, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#F5D98B';
      ctx.beginPath(); ctx.arc(0, -100, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (opts.scarf) {
    // 相伴 7 天的小围巾
    ctx.strokeStyle = '#E8837A'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-18, -4); ctx.quadraticCurveTo(0, 6, 18, -4); ctx.stroke();
    ctx.fillStyle = '#E8837A';
    fillRR(12, -2, 9, 24, 4, '#E8837A', '#D26E66', 1);
  }
  if (opts.bow) {
    // 连续陪伴 3 天的小蝴蝶结
    ctx.fillStyle = '#F7D98A';
    ctx.beginPath(); ctx.ellipse(-12, -66, 10, 6, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(12, -66, 10, 6, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#E8B75B';
    ctx.beginPath(); ctx.arc(0, -66, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  if (prop === 'sprout') {
    ctx.strokeStyle = '#7FAF86'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -74); ctx.quadraticCurveTo(2, -86, 0, -94); ctx.stroke();
    ctx.fillStyle = '#9DC99B';
    ctx.beginPath(); ctx.ellipse(-7, -94, 7, 4, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(8, -96, 7, 4, 0.4, 0, Math.PI * 2); ctx.fill();
    if (opts.bloom) {
      ctx.fillStyle = '#F7D2C8';
      ctx.beginPath(); ctx.arc(0, -100, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#F5D98B';
      ctx.beginPath(); ctx.arc(0, -100, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (prop === 'scarf') {
    ctx.strokeStyle = '#E8837A'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-18, -4); ctx.quadraticCurveTo(0, 6, 18, -4); ctx.stroke();
    ctx.fillStyle = '#E8837A';
    fillRR(12, -2, 9, 24, 4, '#E8837A', '#D26E66', 1);
  } else if (prop === 'bow') {
    ctx.fillStyle = '#F7D98A';
    ctx.beginPath(); ctx.ellipse(-12, -66, 10, 6, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(12, -66, 10, 6, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#E8B75B';
    ctx.beginPath(); ctx.arc(0, -66, 4.5, 0, Math.PI * 2); ctx.fill();
  } else if (prop === 'pot') {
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
  } else if (prop === 'mail') {
    ctx.save(); ctx.translate(32, 8); ctx.rotate(-0.12);
    fillRR(-12, -8, 24, 16, 3, '#FFF9E7', '#E7D8A8', 1);
    ctx.strokeStyle = '#D9C59A'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-12, -8); ctx.lineTo(0, 2); ctx.lineTo(12, -8); ctx.stroke();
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
  var dateLine = (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + weekName(d);
  if (daysTogether() >= 2) dateLine += ' · 第 ' + daysTogether() + ' 天';
  text(dateLine, 18, 57, 11, C.ink2);
  // 避开右上角微信系统胶囊（y < 44 不放自定义控件）
  fillRR(W - 190, 46, 74, 24, 12, '#F8E9E1', '#EAD3C8', 1);
  text('✦ 晒一晒', W - 153, 58, 10.5, '#B06D5F', 'center', 'bold');
  addHot(W - 190, 46, 74, 24, function () { openShareSheet(); });
  fillRR(W - 108, 46, 90, 24, 12, '#FFF3DC', '#F0DFC0', 1);
  ctx.fillStyle = C.gold;
  ctx.beginPath(); ctx.arc(W - 94, 58, 6, 0, Math.PI * 2); ctx.fill();
  text('' + state.coins, W - 82, 58, 12.5, '#9A6E34', 'left', 'bold');
  ctx.strokeStyle = C.line; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, 74); ctx.lineTo(W, 74); ctx.stroke();
}

// 弹窗底部关闭按钮的通用命中区（所有覆盖层共用）
function drawOverlayClose(y, fn) {
  fillRR(150, y, 75, 26, 13, '#F3EAE0', C.line, 1);
  text('关闭', 187, y + 13, 11, C.ink2, 'center', 'bold');
  addHot(150, y, 75, 26, fn);
}
function drawOverlayTitle(title, sub, y) {
  text(title, 187, y, 15, C.ink, 'center', 'bold');
  if (sub) text(sub, 187, y + 22, 10.5, C.ink2, 'center');
}
function drawCardBox(x, y, w, h, border) {
  fillRR(x + 2, y + 4, w, h, 20, 'rgba(74,59,50,0.16)');
  fillRR(x, y, w, h, 20, C.paper, border || C.line, 1);
}
function drawDim(alpha) {
  ctx.save();
  ctx.fillStyle = 'rgba(40,30,24,' + (alpha == null ? 0.36 : alpha) + ')';
  ctx.fillRect(0, -TOP, W, H + TOP + BOT);
  ctx.restore();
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
  ctx.font = '13px ' + FONT;
  var tw = clamp(ctx.measureText(ui.toast).width + 40, 120, 320);
  fillRR((W - tw) / 2, 88, tw, 38, 19, 'rgba(74,59,50,0.88)');
  text(ui.toast, W / 2, 107, 13, '#FFFDF9', 'center');
  ctx.restore();
}

// ---------- 首页：小日子 ----------
function drawHome(t) {
  drawHeader('小菇的慢日子');
  var now = new Date();
  var realIdx = slotIndex(now.getHours());
  var realSlot = SLOTS[realIdx];
  if (realSlot && realSlot.scene) {
    if (!state.seenScenes || typeof state.seenScenes !== 'object') state.seenScenes = {};
    if (!state.seenScenes[realSlot.scene]) {
      state.seenScenes[realSlot.scene] = true;
      save();
    }
  }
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
  text(fitText('✦ ' + ev.title, 104, 9.5), 35, cardY + 52, 9.5, '#7A6353');
  // 节气/节日胶囊（同一天所有设备一致）
  var tm = termFor();
  if (tm) {
    fillRR(152, cardY + 42, 203, 20, 10, 'rgba(255,253,249,0.92)');
    text(fitText('❋ ' + tm.name + ' · ' + tm.line, 190, 9.5), 162, cardY + 52, 9.5, '#7A6353');
  }

  var mx = 187;
  var my = cardY + cardH * 0.56;
  var ms = Math.min(1.1, cardH / 270);
  var prop = slot.scene === 'kitchen' ? 'pot' :
             slot.scene === 'coffee' ? 'cup' :
             slot.scene === 'forest' ? 'pinecone' :
             slot.scene === 'night' ? 'blanket' :
             cap.rare ? 'star' : (si % 3 === 0 ? 'note' : '');
  if (!prop && unreadLetters() > 0) prop = 'mail';
  drawMushroom(mx, my, ms, cap, t, wearOpts({ prop: prop, mood: slot.mood === '困困' || slot.mood === '困乎乎' ? 'sleepy' : 'calm' }));
  // 来串门的好友小菇
  var gc = guestCap();
  if (gc) {
    drawMushroom(mx + 92, my + 16, Math.max(0.5, ms * 0.62), gc, t + 1.3, { mood: 'happy', prop: guestPropFor(slot, 'note') });
    var gn = guestActCount(currentGuest());
    fillRR(22, cardY + 66, 128, 22, 11, 'rgba(255,253,249,0.92)');
    text(fitText('✿ ' + gc.name + ' 来串门 ' + gn + '/3', 104, 9.5), 28, cardY + 77, 9.5, '#7A6353');
    addHot(22, cardY + 66, 128, 22, function () {
      closeOtherPanels();
      if (currentGuest()) ui.panel = 'visit';
    });
  }
  // 今日一问入口（有串门小菇时也保留，右移让出位置）
  var qx = gc ? 156 : 22;
  var qw = gc ? 170 : 152;
  fillRR(qx, cardY + 66, qw, 22, 11, 'rgba(255,253,249,0.92)');
  var ansTxt = (state.dailyAnswers && state.dailyAnswers[todayKey()]) ? '已答：' + state.dailyAnswers[todayKey()] : dailyQuestion();
  text(fitText('问 ' + ansTxt, qw - 16, 9.5), qx + 6, cardY + 77, 9.5, '#7A6353');
  addHot(qx, cardY + 66, qw, 22, function () { openAnswer(); });
  addHot(mx - 60, my - 75 * ms, 120, 130 * ms, function () {
    var before = bondInfo(state.petCount).name;
    state.petCount++;
    state.coins += 1;
    if (state.petCount % 8 === 0) state.coins += 5;
    bumpStat('pets');
    save();
    checkDailyTasks();
    burst(mx, my - 20, cap.hat, state.petCount % 8 === 0 ? 16 : 10);
    var after = bondInfo(state.petCount);
    if (after.name !== before) {
      burst(mx, my - 30, '#F5D98B', 18);
      showToast('亲近度升到「' + after.name + '」· ' + after.word);
      if (tipOnce('bond:' + after.name)) {
        pushMoment('亲近度升到「' + after.name + '」', after.word, state.active || 'blue', 'bond', { bond: after.name });
      }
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
    var dt = dailyTasks();
    var unread = unreadLetters();
    drawButton(30, ty + 91, 112, 22, dt.count >= 3 ? '✓ 今日约定 ' + dt.count + '/3' : '☀ 今日约定 ' + dt.count + '/3', dt.count >= 3 ? '#EAF1E5' : '#FFF3DC', dt.count >= 3 ? '#597A5C' : '#8A6A3C', 10, function () {
      openTasksPanel();
    });
    drawButton(150, ty + 91, 92, 22, unread > 0 ? '✉ 新信 ' + unread : '✉ 小邮局', unread > 0 ? '#F8E9E1' : '#EFE4D6', unread > 0 ? '#B06D5F' : C.ink, 10, function () {
      openMailbox();
    });
    if (termFor()) {
      drawButton(250, ty + 91, 95, 22, '❋ 节气卡', '#F8E9E1', '#B06D5F', 10, function () { openTermCard(); });
    } else {
      drawButton(250, ty + 91, 95, 22, '✦ 同题墙', '#EAF1E5', '#597A5C', 10, function () { openWall(); });
    }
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
      bumpStat('pets');
      save();
      checkDailyTasks();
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
    if (by + 102 < H - navH) {
      var cg = coopGoal();
      var cc = currentCoop();
      var ctot = Math.min(cg.need, coopMyProgress(cg) + (cc ? (cc.mate || 0) : 0));
      drawButton(16, by + 74, 165, 30, '✦ 本周协力 ' + ctot + '/' + cg.need, cc && cc.rewarded ? '#EAF1E5' : '#FFF3DC', cc && cc.rewarded ? '#597A5C' : '#8A6A3C', 10.5, function () { openCoopPanel(); });
      var cw = currentWish();
      drawButton(194, by + 74, 165, 30, cw ? ('♡ 心愿 · ' + (cw.lit > 0 ? '已点亮 ' + cw.lit : wishText(cw.id).slice(0, 6))) : '♡ 许愿池', cw && cw.lit > 0 ? '#F8E9E1' : '#EAF1E5', cw && cw.lit > 0 ? '#B06D5F' : '#597A5C', 10.5, function () { openWishPanel(); });
    }
  }
}

// ---------- 盲盒页 ----------
function pickCap() {
  // 10 抽保底：连续 9 抽未出隐藏款时，第 10 抽必定出隐藏款
  if (state.pity >= 9) {
    for (var r = 0; r < CAPS.length; r++) if (CAPS[r].rare) return CAPS[r];
  }
  var total = 0;
  for (var i = 0; i < CAPS.length; i++) total += CAPS[i].weight;
  var roll = Math.random() * total;
  var acc = 0;
  for (var j = 0; j < CAPS.length; j++) {
    acc += CAPS[j].weight;
    if (roll < acc) return CAPS[j];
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
  if (!had) {
    state.owned.push({ cap: cap.id, day: todayKey() });
    state.active = cap.id;
    ui.isNew = true;
    ui.revealGift = null;
  } else {
    state.coins += 15;
    ui.isNew = false;
    if (!state.dups || typeof state.dups !== 'object') state.dups = {};
    state.dups[cap.id] = dupCount(cap.id) + 1;
    // 重复款可以转送给好友：带 gid 的礼物卡，好友打开即可领取
    ui.revealGift = { id: newId('g'), cap: cap.id, d: todayKey() };
  }
  if (cap.rare) state.pity = 0;
  else state.pity++;
  state.drawCount++;
  bumpStat('draws');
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
    var banner = cap.rare
      ? ('✦ 隐藏款 · ' + (ui.isNew ? '星夜菇来啦！' : '星夜菇又来啦 · 补偿 +15 菇币'))
      : (ui.isNew ? '新朋友来啦！' : '又见面啦 · 补偿 +15 菇币，可转送');
    text(banner, 187, areaY + 42, 12, cap.rare ? '#B88A38' : C.ink2, 'center', 'bold');
    if (cap.rare) {
      ctx.save();
      ctx.strokeStyle = 'rgba(232,201,126,0.7)'; ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 6]);
      ctx.beginPath(); ctx.arc(bx, areaY + 112, 64 + Math.sin(t * 3) * 2, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    drawMushroom(bx, areaY + 112, 0.85, cap, t, wearOpts({ prop: cap.rare ? 'star' : '' }));
    text(cap.name + ' · ' + cap.trait, 187, areaY + 172, 15, C.ink, 'center', 'bold');
    var rl = ui.revealCap ? cap.id : '';
    if (ui.revealGift && ui.revealGift.cap === rl) {
      drawButton(30, areaY + 184, 150, 26, '✦ 送给朋友', '#F8E9E1', '#B06D5F', 10.5, function () {
        doShare('gift', { gid: ui.revealGift.id, cap: ui.revealGift.cap, d: ui.revealGift.d });
      });
      drawButton(195, areaY + 184, 150, 26, '✦ 换一换', '#EAF1E5', '#597A5C', 10.5, function () {
        openExchangePanel(ui.revealGift.cap);
      });
      drawButton(122, areaY + 214, 130, 18, '✦ 晒给朋友', '#F3EAE0', C.ink, 9.5, function () {
        doShare(cap.rare && ui.isNew ? 'unlock' : 'daily');
      });
    } else {
      drawButton(122, areaY + 192, 130, 28, '✦ 晒给朋友', '#F8E9E1', '#B06D5F', 11, function () {
        doShare(cap.rare && ui.isNew ? 'unlock' : 'daily');
      });
    }
    addHot(48, areaY + 20, 279, 158, function () {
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
  var canRedraw = state.freeDraw || state.coins >= 30;
  var label = ui.boxPhase === 'reveal'
    ? (canRedraw ? (state.freeDraw ? '收下它，再免费拆一个' : '收下它，再拆一个 · 30 菇币') : '收下它')
    : (state.freeDraw ? '免费拆一个盲盒' : '拆一个盲盒 · 30 菇币');
  drawButton(16, by2, 343, 48, label, state.freeDraw ? '#8FBE94' : C.pink, '#FFFFFF', 15, function () {
    if (ui.boxPhase === 'reveal') {
      var can = state.freeDraw || state.coins >= 30;
      ui.boxPhase = 'idle';
      if (can) doDraw(state.freeDraw);
      return;
    }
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
function noteLimit() {
  // 每天固定 3 张，当天看过一次激励视频则 +1（adNoteUsed 每日重置，不随历史累计）
  return 3 + ((state.adNoteUsed || 0) >= 1 ? 1 : 0);
}
function postNote(msg) {
  if (countTodayNotes() >= noteLimit()) { showToast('今天的便签都用完啦，明天再写吧'); return; }
  msg = cleanText(msg, 40);
  if (!msg) return;
  var cap = capById(state.active || 'blue');
  var noteId = newId('n');
  state.notes.unshift({
    id: noteId,
    day: todayKey(),
    time: pad2(new Date().getHours()) + ':' + pad2(new Date().getMinutes()),
    from: '我', to: cap.name, text: msg, reply: ''
  });
  if (state.notes.length > 40) state.notes.length = 40;
  state.noteCount++;
  bumpStat('notes');
  save();
  ui.pendingReply = 2.0;
  ui.pendingReplyId = noteId;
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
        text(fitText('From ' + n.to + '：' + n.reply, 284, 11), -142, -noteH / 2 + 94, 11, '#8A745F');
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
    { k: 'terms', label: '节气' },
    { k: 'rank', label: '好友榜' }
  ];
  for (var i = 0; i < tabs.length; i++) {
    var tx = 16 + i * 69;
    var on = ui.albumTab === tabs[i].k;
    fillRR(tx, 84, 64, 32, 11, on ? C.pink : C.paper, on ? C.pink : C.line, 1);
    text(tabs[i].label, tx + 32, 100, 10, on ? '#FFFFFF' : C.ink2, 'center', on ? 'bold' : 'normal');
    (function (k) { addHot(tx, 84, 64, 32, function () {
      ui.albumTab = k;
      if (k === 'rank') { reportScore(true); requestRank(true); }
      if (k === 'terms') ui.termScroll = 0;
    }); })(tabs[i].k);
  }
  var y = 128;
  if (ui.albumTab === 'caps') drawCapBook(y, t);
  else if (ui.albumTab === 'scenes') drawSceneBook(y, t);
  else if (ui.albumTab === 'photos') drawPhotoBook(y, t);
  else if (ui.albumTab === 'terms') drawTermBook(y, t);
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
  if (ui.albumTab === 'rank' && sharedCanvas && sharedCanvas.width > 0 && sharedCanvas.height > 0) {
    ctx.save();
    ctx.setTransform(dpr * K, 0, 0, dpr * K, 0, 0);
    ctx.drawImage(sharedCanvas, 0, 0, sharedCanvas.width, sharedCanvas.height, 0, 0, W, H + TOP + BOT);
    ctx.restore();
    // 好友榜前 5 行可轻点戳一戳（行几何与 open-data drawBoard 保持一致）
    var rowTop = 128 + 78;
    // 与 open-data drawBoard 的换行条件一致：ry + 56 <= 128 + rankH - 8
    var maxRows = Math.min(5, Math.max(0, Math.floor((Math.max(220, H - navH - 142) - 134) / 62) + 1));
    for (var ri = 0; ri < maxRows; ri++) {
      (function (idx) {
        addHot(28, rowTop + idx * 62, 319, 56, function () { pokeRankRow(idx); });
      })(ri);
    }
    if (maxRows > 0) {
      var hintY = 128 + 78 + maxRows * 62 + 4;
      if (hintY < H - navH - 6) text('轻点好友那一行，戳一戳 TA 的小菇', 187, hintY, 9, C.ink2, 'center');
    }
  }
}
function isOwned(id) {
  for (var i = 0; i < state.owned.length; i++) if (state.owned[i].cap === id) return true;
  return false;
}
function unlockedScenes() {
  var map = {};
  if (state.seenScenes && typeof state.seenScenes === 'object') {
    for (var sk in state.seenScenes) if (state.seenScenes[sk]) map[sk] = true;
  }
  for (var j = 0; j < state.owned.length; j++) map[capById(state.owned[j].cap).scene] = true;
  for (var p = 0; p < state.photos.length; p++) map[state.photos[p].spot] = true;
  var out = [];
  for (var i = 0; i < SCENES.length; i++) if (map[SCENES[i].id]) out.push(SCENES[i].id);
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
function drawTermBook(y, t) {
  var cardBottom = H - navH - 14;
  fillRR(16, y, 343, cardBottom - y, 18, C.paper, C.line, 1);
  var stamps = Array.isArray(state.termStamps) ? state.termStamps : [];
  var gotCount = 0;
  for (var ti = 0; ti < TERMS.length; ti++) if (stamps.indexOf(TERMS[ti].md) >= 0) gotCount++;
  var viewTop = y + 42;
  var viewBottom = cardBottom - 10;
  var viewH = Math.max(80, viewBottom - viewTop);
  var cols = 3, cellW = 100, cellH = 66, gapX = 8, gapY = 8;
  var startX = 30;
  var rows = Math.ceil(TERMS.length / cols);
  var contentH = rows * (cellH + gapY) - gapY;
  var maxScroll = Math.max(0, contentH - viewH);
  ui.termScroll = clamp(ui.termScroll || 0, 0, maxScroll);
  text('节气足迹', 30, y + 22, 12, C.ink, 'left', 'bold');
  text(maxScroll > 0 ? ('已点亮 ' + gotCount + '/' + TERMS.length + ' · 上下滑动翻看') : ('点亮 ' + gotCount + '/' + TERMS.length + ' · 节气当天或收卡点亮'), 345, y + 22, 9.5, C.ink2, 'right');
  ctx.save();
  ctx.beginPath(); ctx.rect(16, viewTop - 4, 343, viewH + 8); ctx.clip();
  for (var i = 0; i < TERMS.length; i++) {
    var tm = TERMS[i];
    var col = i % cols, row = Math.floor(i / cols);
    var cx = startX + col * (cellW + gapX);
    var cy = viewTop + row * (cellH + gapY) - ui.termScroll;
    if (cy + cellH < viewTop - 4 || cy > viewBottom + 4) continue;
    var has = stamps.indexOf(tm.md) >= 0;
    fillRR(cx, cy, cellW, cellH, 12, has ? '#FFF9E7' : '#F5F1EB', has ? '#EFE3C6' : '#EAE5DE', 1);
    if (has) {
      var dotCol = tm.fx === 'snow' ? '#BFD9E8' : (tm.fx === 'petal' ? '#F6CDD0' : (tm.fx === 'leaf' ? '#E8B75B' : '#F5D98B'));
      ctx.fillStyle = dotCol;
      ctx.beginPath(); ctx.arc(cx + cellW - 14, cy + 15, 4, 0, Math.PI * 2); ctx.fill();
      text(tm.name, cx + 10, cy + 20, 11, C.ink, 'left', 'bold');
      text(tm.md.replace('-', '/'), cx + 10, cy + 37, 8.5, C.ink2);
      text(fitText(tm.line, 84, 8.5), cx + 10, cy + 52, 8.5, '#8A745F');
    } else {
      text(tm.md.replace('-', '/'), cx + 10, cy + 24, 10, '#BAA793', 'left', 'bold');
      text('未点亮', cx + 10, cy + 44, 9, '#C4BBB0');
    }
  }
  ctx.restore();
  if (maxScroll > 0) {
    addHot(16, viewTop, 343, viewH, function (x, yy, sx, sy, moveY) {
      if (moveY) ui.termScroll = clamp(ui.termScroll - moveY, 0, maxScroll);
    });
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
    bumpStat('photos');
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

// ---------- 覆盖层与社交面板 ----------
function drawShareSheet(t) {
  drawDim(0.32);
  var sheetH = 498;
  var y0 = H - sheetH;
  fillRR(-2, y0 - 8, W + 4, sheetH + BOT + 10, 22, C.paper);
  text('和好友一起玩', 187, y0 + 24, 15, C.ink, 'center', 'bold');
  text('分享、串门、合拍，都是慢慢来的小事', 187, y0 + 44, 10, C.ink2, 'center');
  var opts = [
    { label: '晒小日子', icon: '晒', fn: function () { closeOtherPanels(); doShare('daily'); } },
    { label: '今日事件', icon: '事', fn: function () { closeOtherPanels(); doShare('event', { e: todayEventIdx() }); } },
    { label: '节气限定', icon: '节', fn: function () { openTermCard(); } },
    { label: '表情包', icon: '图', fn: function () { shareSticker(); } },
    { label: '明信片', icon: '信', fn: function () { sharePostcard(); } },
    { label: '发朋友圈', icon: '圈', fn: function () { openMomentPanel(); } },
    { label: '去串门', icon: '访', fn: function () { openVisitCompose(); } },
    { label: '换一换', icon: '换', fn: function () { openExchangePanel(''); } },
    { label: '今日约定', icon: '约', fn: function () { openTasksPanel(); } },
    { label: '协力目标', icon: '力', fn: function () { openCoopPanel(); } },
    { label: '许愿池', icon: '愿', fn: function () { openWishPanel(); } },
    { label: '今日一问', icon: '问', fn: function () { openAnswer(); } },
    { label: '答案墙', icon: '墙', fn: function () { openWall(); } },
    { label: '今日合拍', icon: '合', fn: function () { openCompat(''); } },
    { label: '小邮局', icon: '邮', fn: function () { openMailbox(); } },
    { label: '故事接龙', icon: '龙', fn: function () { openRelay(); } },
    { label: '小菇小测验', icon: '测', fn: function () { openQuiz(); } },
    { label: '本周周报', icon: '周', fn: function () { openReport(); } },
    { label: '关闭', icon: '×', fn: function () { closeOtherPanels(); } }
  ];
  for (var i = 0; i < opts.length; i++) {
    var col = i % 3, row = Math.floor(i / 3);
    var bx = 16 + col * 117, by = y0 + 62 + row * 60;
    var dimBg = opts[i].label === '关闭';
    fillRR(bx, by, 109, 52, 14, dimBg ? '#EFE4D6' : '#F8F0E5', dimBg ? C.line : '#EADCC8', 1);
    fillRR(bx + 10, by + 12, 28, 28, 9, dimBg ? '#D9C9B8' : C.pink);
    text(opts[i].icon, bx + 24, by + 26, 12, '#FFFFFF', 'center', 'bold');
    text(opts[i].label, bx + 48, by + 26, 10.5, dimBg ? C.ink2 : C.ink, 'left', 'bold');
    (function (fn) {
      addHot(bx, by, 109, 52, fn);
    })(opts[i].fn);
  }
}

function drawMilestonePanel(t) {
  if (!ui.milestone) { closeOtherPanels(); return; }
  var m = ui.milestone;
  drawDim(0.36);
  drawCardBox(30, 150, 315, 240);
  var cap = capById(m.cap);
  drawMushroom(187, 218, 0.62, cap, t, wearOpts({ mood: 'happy' }));
  text(m.title, 187, 276, 15, C.ink, 'center', 'bold');
  text(fitText(m.line, 270, 11), 187, 300, 11, C.ink2, 'center');
  drawButton(50, 330, 130, 38, '✦ 晒给朋友', C.pink, '#FFFFFF', 12, function () {
    var one = ui.milestone;
    closeOtherPanels();
    if (one) doShare(one.shareKind, one.shareExtra);
  });
  drawButton(195, 330, 130, 38, '收下啦', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
}

function drawCompatPanel(t) {
  var c = ui.compat || { mine: state.active || 'blue', other: (CAPS[0] && CAPS[0].id) };
  var mine = capById(c.mine || state.active || 'blue');
  var other = capById(c.other || CAPS[0].id);
  var pct = compatOf(mine.id, other.id, todayKey());
  drawDim(0.36);
  drawCardBox(24, 140, 327, 330);
  var compatSub = (c.incoming && c.pct)
    ? '朋友和 ' + capById(c.with || c.other).name + ' 合拍 ' + c.pct + '% · 也算算你的吧'
    : '看看两只小菇今天有多合拍';
  drawOverlayTitle('今日合拍', compatSub, 170);
  drawScene(44, 196, 130, 120, 'meadow', t);
  drawMushroom(109, 264, 0.55, mine, t, wearOpts({ mood: 'happy' }));
  drawScene(201, 196, 130, 120, 'meadow', t);
  drawMushroom(266, 264, 0.55, other, t, { mood: 'happy' });
  text('♥', 187, 256, 18, C.pink, 'center', 'bold');
  text(pct + '%', 187, 340, 26, C.pink, 'center', 'bold');
  text(mine.name + ' × ' + other.name + ' · 今日合拍', 187, 368, 11, C.ink2, 'center');
  drawButton(42, 392, 138, 34, '换一只我的', '#EFE4D6', C.ink, 11, function () {
    var owned = state.owned.length ? state.owned : [{ cap: state.active || 'blue' }];
    var idx = 0;
    for (var i = 0; i < owned.length; i++) if (owned[i].cap === mine.id) idx = i;
    c.mine = owned[(idx + 1) % owned.length].cap;
    ui.compat = c;
  });
  drawButton(195, 392, 138, 34, '换一只对方的', '#EFE4D6', C.ink, 11, function () {
    var idx = 0;
    for (var i = 0; i < CAPS.length; i++) if (CAPS[i].id === other.id) idx = i;
    c.other = CAPS[(idx + 1) % CAPS.length].id;
    ui.compat = c;
  });
  drawButton(42, 432, 291, 34, '✦ 把合拍分享给朋友', C.pink, '#FFFFFF', 12, function () {
    doShare('compat', { cap: mine.id, with: other.id, pct: pct });
  });
  drawOverlayClose(472, function () { closeOtherPanels(); });
}

function drawRelayPanel() {
  var r = currentRelay();
  var count = Math.min(6, r.lines.length);
  var shown = Math.max(1, count);
  var step = 48;
  // 按行数动态计算卡片高度，6 句时也能完整显示
  var cardH = 82 + shown * step + 46 + 30;
  var cardY = clamp(Math.round((H - cardH) / 2), 12, 112);
  var top = cardY + 70;
  var btnY = top + shown * step + 2;
  var closeY = btnY + 42;
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('故事接龙', '一人接一句，看看小菇会去哪里', cardY + 30);
  for (var i = 0; i < count; i++) {
    var ly = top + i * step;
    fillRR(44, ly, 287, 44, 12, i % 2 ? '#FBF4E8' : '#FFF9E7', '#EFE3C6', 1);
    text('' + (i + 1), 58, ly + 17, 10, C.ink2, 'center', 'bold');
    drawTextLines(r.lines[i], 74, ly + 15, 245, 11, C.ink, 15, 'left');
  }
  drawButton(44, btnY, 138, 34, '接一句', C.pink, '#FFFFFF', 12, function () { addRelayLine(); });
  drawButton(194, btnY, 137, 34, '分享接龙', '#EAF1E5', '#597A5C', 12, function () { shareRelay(); });
  drawOverlayClose(closeY, function () { closeOtherPanels(); });
}

function drawQuizPanel() {
  var qz = ui.quiz || { qi: quizIdxFor(todayKey()), pick: -1, result: '' };
  var q = QUIZ_BANK[qz.qi];
  drawDim(0.36);
  drawCardBox(24, 140, 327, 330);
  drawOverlayTitle('小菇小测验', '答对可领一份小奖励哦', 170);
  drawTextLines(q.q, 48, 214, 279, 13, C.ink, 20, 'left', 'bold');
  for (var i = 0; i < q.opts.length; i++) {
    var oy = 250 + i * 48;
    var picked = qz.pick === i;
    fillRR(44, oy, 287, 40, 12,
      qz.result ? (i === q.ans ? '#EAF1E5' : (picked ? '#FBEDE6' : C.paper)) : (picked ? '#FBEDE6' : '#FBF4E8'),
      picked || (qz.result && i === q.ans) ? C.pink : '#EADCC8', picked ? 1.8 : 1);
    text(q.opts[i], 187, oy + 20, 12, C.ink, 'center', 'bold');
    (function (idx) {
      addHot(44, oy, 287, 40, function () {
        if (qz.result) return;
        answerQuiz(idx);
      });
    })(i);
  }
  if (qz.result) {
    text(fitText(qz.result, 280, 11), 187, 402, 11, '#8A745F', 'center', 'bold');
    drawButton(44, 418, 138, 30, '再测一题', '#F3EAE0', C.ink, 11, function () {
      var n = Math.floor(Math.random() * QUIZ_BANK.length);
      if (n === qz.qi) n = (n + 1) % QUIZ_BANK.length;
      ui.quiz = { qi: n, pick: -1, result: '' };
    });
    drawButton(194, 418, 137, 30, '✦ 分享测验', '#F8E9E1', '#B06D5F', 11, function () {
      doShare('quiz', { qi: qz.qi });
    });
  }
  drawOverlayClose(474, function () { closeOtherPanels(); });
}

function drawGiftPanel(t) {
  var g = ui.giftPayload;
  if (!g) { closeOtherPanels(); return; }
  var cap = capById(g.cap);
  drawDim(0.36);
  drawCardBox(28, 140, 319, 330);
  drawOverlayTitle(g.claimed ? '朋友的礼物' : '收到一份小礼物', '', 170);
  drawMushroom(187, 242, 0.75, cap, t, { prop: cap.rare ? 'star' : '' });
  text('「' + cap.name + '」', 187, 306, 16, C.ink, 'center', 'bold');
  text(cap.desc, 187, 330, 10, C.ink2, 'center');
  text(fitText(g.result || (g.claimed ? '这份礼物已经被收下啦' : '朋友送来一顶小菇'), 280, 11), 187, 364, 11, '#8A745F', 'center', 'bold');
  drawButton(44, 390, 138, 34, '回赠感谢卡', '#F8E9E1', '#B06D5F', 11, function () {
    doShare('thanks', {});
  });
  drawButton(194, 390, 137, 34, '去抽盲盒', C.pink, '#FFFFFF', 11, function () {
    closeOtherPanels();
    ui.tab = 'blind';
  });
  drawOverlayClose(436, function () { closeOtherPanels(); });
}

function drawVisitPanel(t) {
  var g = currentGuest();
  if (!g) { closeOtherPanels(); return; }
  var cap = capById(g.cap);
  var acts = ensureGuestActs(g);
  var slot = SLOTS[slotIndex(new Date().getHours())];
  var done = guestActCount(g);
  drawDim(0.36);
  drawCardBox(28, 120, 319, 402);
  drawOverlayTitle(cap.name + ' 来串门啦', '它今天在你家待一整天 · 已完成 ' + done + '/3 件小事', 150);
  drawScene(54, 172, 267, 140, slot.scene, t);
  drawMushroom(187, 248, 0.62, cap, t, { mood: 'happy', prop: guestPropFor(slot, 'note') });
  fillRR(50, 318, 275, 38, 14, '#FBF4E8', '#EADCC8', 1);
  drawTextLines(g.msg || '今天也要慢慢来呀', 62, 334, 252, 10.5, C.ink, 13, 'center');
  if (g.prop) text('它留下了一份小物件：' + g.prop, 187, 372, 9.5, '#9A7A5C', 'center');
  for (var i = 0; i < GUEST_ACTS.length; i++) {
    var a = GUEST_ACTS[i];
    var ax = 44 + i * 98;
    var on = !!acts[a.k];
    (function (key) {
      drawButton(ax, 390, 89, 30, on ? '✓ ' + a.done : a.label, on ? '#E2F0DC' : '#F8E9E1', on ? '#597A5C' : '#B06D5F', 10.5, function () { doGuestAct(key); });
    })(a.k);
  }
  drawButton(44, 432, 138, 34, '✦ 寄张回程卡', done > 0 ? C.pink : '#F3EAE0', done > 0 ? '#FFFFFF' : C.ink2, 11, function () {
    if (done <= 0) { showToast('先陪小菇做一件小事吧'); return; }
    sendVisitReturn();
  });
  drawButton(194, 432, 137, 34, '我也去串门', '#EAF1E5', '#597A5C', 11, function () { openVisitCompose(); });
  drawOverlayClose(474, function () { closeOtherPanels(); });
}

function drawVisitComposePanel(t) {
  drawDim(0.36);
  drawCardBox(28, 150, 319, 316);
  drawOverlayTitle('去朋友家串门', '挑一句话，让小菇带过去', 180);
  drawMushroom(187, 258, 0.6, capById(state.active || 'blue'), t, wearOpts({ mood: 'happy', prop: 'note' }));
  fillRR(48, 300, 279, 48, 14, '#FBF4E8', '#EADCC8', 1);
  drawTextLines(ui.visitMsg || '路过你的菇窝，留下一点今天的好心情', 187, 324, 255, 11, C.ink, 15, 'center');
  drawButton(44, 362, 138, 32, '换一句话', '#EFE4D6', C.ink, 11, function () {
    var i = 0;
    for (var k = 0; k < VISIT_MSGS.length; k++) if (VISIT_MSGS[k] === ui.visitMsg) i = k;
    ui.visitMsg = VISIT_MSGS[(i + 1) % VISIT_MSGS.length];
  });
  drawButton(194, 362, 137, 32, '自己写一句', '#EFE4D6', C.ink, 11, function () {
    askText('串门留言', '写一句带给朋友的话', function (text) {
      ui.visitMsg = cleanText(text, 36);
    }, ui.visitMsg);
  });
  drawButton(44, 406, 287, 36, '✦ 出发串门', C.pink, '#FFFFFF', 13, function () { sendVisit(); });
  drawOverlayClose(474, function () { closeOtherPanels(); });
}

function drawExchangePanel(t) {
  var ex = ui.exchange;
  if (!ex) { closeOtherPanels(); return; }
  var offer = capById(ex.offer);
  var want = capById(ex.want);
  var cardH = 400;
  drawDim(0.36);
  drawCardBox(24, 126, 327, cardH);
  if (ex.incoming) {
    drawOverlayTitle('想和你换一换', offer.name + ' 的主人用重复款来换你的 ' + want.name, 156);
    drawMushroom(100, 236, 0.66, offer, t, wearOpts({ mood: 'happy' }));
    text('送你的', 100, 296, 10, C.ink2, 'center');
    text('⇄', 187, 236, 22, C.pink, 'center', 'bold');
    drawMushroom(272, 236, 0.66, want, t, { mood: 'happy' });
    text('换你的', 272, 296, 10, C.ink2, 'center');
    fillRR(44, 318, 287, 44, 14, ex.result ? '#FBF4E8' : '#FFF3DC', ex.result ? '#EADCC8' : '#F0DFC0', 1);
    drawTextLines(ex.result || '用你的「' + want.name + '」换 TA 的「' + offer.name + '」，双方各得一只', 187, 340, 260, 10.5, ex.done ? '#597A5C' : '#8A6A3C', 14, 'center', 'bold');
    if (ex.done) {
      if (ex.receiptSent) {
        text('已把回执发给对方啦', 187, 388, 10, C.ink2, 'center');
        drawButton(44, 404, 287, 36, '收下啦', C.pink, '#FFFFFF', 13, function () { closeOtherPanels(); });
      } else {
        drawButton(44, 404, 138, 36, '✦ 回执给朋友', C.pink, '#FFFFFF', 11.5, function () { sendExchangeReceipt(); });
        drawButton(194, 404, 137, 36, '收下啦', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
      }
    } else if (ex.result) {
      drawButton(44, 404, 287, 36, '收下啦', C.pink, '#FFFFFF', 13, function () { closeOtherPanels(); });
    } else {
      drawButton(44, 404, 138, 36, '✦ 换一换', C.pink, '#FFFFFF', 12, function () { acceptExchange(); });
      drawButton(194, 404, 137, 36, '先不换', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
    }
    drawOverlayClose(456, function () { closeOtherPanels(); });
    return;
  }
  drawOverlayTitle('换一换', '用多出来的一只，换一只还没遇见的', 156);
  drawMushroom(100, 236, 0.66, offer, t, wearOpts({ mood: 'happy' }));
  text('我有重复', 100, 296, 10, C.ink2, 'center');
  text('⇄', 187, 236, 22, C.pink, 'center', 'bold');
  drawMushroom(272, 236, 0.66, want, t, { mood: 'happy' });
  text('想换这只', 272, 296, 10, C.ink2, 'center');
  fillRR(44, 318, 287, 44, 14, '#FBF4E8', '#EADCC8', 1);
  drawTextLines('把「' + offer.name + '」的交换卡分享给朋友。朋友正好有多余的「' + want.name + '」就能换，TA 回执后你就会收到 ' + want.name, 187, 340, 260, 9.5, '#8A745F', 13, 'center');
  drawButton(44, 372, 138, 32, '换一只想换的', '#EFE4D6', C.ink, 11, function () {
    var nw = nextCapId(ui.exchange.want);
    if (nw === ui.exchange.offer) nw = nextCapId(nw);
    ui.exchange.want = nw;
  });
  drawButton(194, 372, 137, 32, '换一只我有多的', '#EFE4D6', C.ink, 11, function () {
    var dup = dupCaps();
    if (!dup.length) return;
    var idx = 0;
    for (var i = 0; i < dup.length; i++) if (dup[i] === ui.exchange.offer) idx = i;
    ui.exchange.offer = dup[(idx + 1) % dup.length];
    if (ui.exchange.want === ui.exchange.offer) ui.exchange.want = nextCapId(ui.exchange.offer);
  });
  drawButton(44, 412, 287, 36, '✦ 把交换卡寄给朋友', C.pink, '#FFFFFF', 13, function () { sendExchange(); });
  drawOverlayClose(464, function () { closeOtherPanels(); });
}

function drawCoopPanel(t) {
  var g = coopGoal();
  var c = currentCoop();
  var inc = ui.coopIncoming;
  var my = coopMyProgress(g);
  var mate = inc ? inc.friendProgress : (c ? (c.mate || 0) : 0);
  var total = Math.min(g.need, my + mate);
  var done = c && c.rewarded;
  var cardH = 380;
  var cardY = clamp(Math.round((H - cardH) / 2), 100, 140);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('本周协力目标', g.title, cardY + 30);
  text('和好友一起完成，双方各得 +20 菇币', 187, cardY + 56, 10, C.ink2, 'center');
  // 两只小菇并排
  drawMushroom(104, cardY + 126, 0.56, capById(state.active || 'blue'), t, wearOpts({ mood: 'happy' }));
  text('我 ' + my + ' ' + g.unit, 104, cardY + 170, 10, C.ink, 'center', 'bold');
  text('＋', 187, cardY + 126, 16, C.pink, 'center', 'bold');
  if (mate > 0) {
    drawMushroom(270, cardY + 126, 0.56, capById((inc && inc.host) || (c && c.mateCap) || 'red'), t, { mood: 'happy' });
    text('朋友 ' + mate + ' ' + g.unit, 270, cardY + 170, 10, C.ink, 'center', 'bold');
  } else {
    fillRR(216, cardY + 92, 108, 64, 16, '#F7F2EC', '#E8E0D6', 1);
    text('等朋友加入', 270, cardY + 118, 10, C.ink2, 'center');
    text('发张协力卡邀请 TA', 270, cardY + 136, 8.5, '#BAA793', 'center');
  }
  // 进度条
  var barY = cardY + 198;
  fillRR(44, barY, 287, 14, 7, '#EFE5D8');
  var pct = clamp(total / g.need, 0, 1);
  fillRR(44, barY, Math.max(0, 287 * pct), 14, 7, done ? '#8FBE94' : C.pink);
  text(total + ' / ' + g.need + ' ' + g.unit, 187, barY + 32, 12, C.ink, 'center', 'bold');
  if (inc && !inc.done) {
    if (inc.expired) {
      fillRR(44, cardY + 256, 287, 38, 12, '#F7F2EC', '#E8E0D6', 1);
      text('这周的协力目标已经过去啦，下周再来', 187, cardY + 275, 10.5, C.ink2, 'center');
    } else {
      var would = my + inc.friendProgress;
      fillRR(44, cardY + 256, 287, 38, 12, would >= g.need ? '#FFF3DC' : '#FBF4E8', would >= g.need ? '#F0DFC0' : '#EADCC8', 1);
      text(would >= g.need ? '你的 ' + my + ' + 朋友的 ' + inc.friendProgress + ' 已经够啦！' : '你的 ' + my + ' + 朋友的 ' + inc.friendProgress + '，还差 ' + (g.need - would) + ' ' + g.unit, 187, cardY + 275, 10, would >= g.need ? '#8A6A3C' : '#8A745F', 'center', 'bold');
      drawButton(44, cardY + 304, 138, 34, '✦ 一起加油', C.pink, '#FFFFFF', 12, function () { finishCoopIncoming(true); });
      drawButton(194, cardY + 304, 137, 34, '先不参加', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
    }
  } else if (inc && inc.done) {
    fillRR(44, cardY + 256, 287, 36, 12, '#F1F7EC', '#D9E6D2', 1);
    text(inc.result || '已经把进度告诉朋友啦', 187, cardY + 274, 10.5, '#597A5C', 'center', 'bold');
    drawButton(44, cardY + 304, 287, 34, '收下啦', C.pink, '#FFFFFF', 12, function () { closeOtherPanels(); });
  } else if (done) {
    fillRR(44, cardY + 256, 287, 36, 12, '#F1F7EC', '#D9E6D2', 1);
    text('✓ 本周协力目标已达成 · +20 菇币已入账', 187, cardY + 274, 10.5, '#597A5C', 'center', 'bold');
    drawButton(44, cardY + 304, 138, 34, '✦ 分享成果', C.pink, '#FFFFFF', 12, function () {
      doShare('report', { n: weeklyReport().total });
    });
    drawButton(194, cardY + 304, 137, 34, '收下啦', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
  } else if (c && (c.mate || 0) > 0) {
    fillRR(44, cardY + 256, 287, 36, 12, '#FBF4E8', '#EADCC8', 1);
    text('朋友已经加入啦，一起去完成剩下的 ' + Math.max(0, g.need - total) + ' ' + g.unit, 187, cardY + 274, 10, '#8A745F', 'center', 'bold');
    drawButton(44, cardY + 304, 138, 34, '✦ 告诉朋友进度', C.pink, '#FFFFFF', 11.5, function () {
      doShare('coop', { goal: g.id, mine: my, wk: weekKey(), xid: c.xid });
    });
    drawButton(194, cardY + 304, 137, 34, '收下啦', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
  } else {
    fillRR(44, cardY + 256, 287, 36, 12, '#FBF4E8', '#EADCC8', 1);
    text('把这周的目标分享给一位好友，一起完成吧', 187, cardY + 274, 10, '#8A745F', 'center', 'bold');
    drawButton(44, cardY + 304, 287, 34, '✦ 邀请好友一起完成', C.pink, '#FFFFFF', 12.5, function () { sendCoopInvite(); });
  }
  drawOverlayClose(cardY + 348, function () { closeOtherPanels(); });
}

function drawWishPanel(t) {
  var w = currentWish();
  var cardH = Math.min(430, Math.max(360, H - navH - 120));
  var cardY = clamp(Math.round((H - cardH) / 2), 100, 130);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('许愿池', w ? (w.lit > 0 ? '心愿被点亮啦 · ' + w.lit + ' 位朋友帮了你' : '今天的小小心愿') : '选一个今天的小心愿', cardY + 30);
  text('选好愿望后寄给朋友，朋友点一下就能点亮', 187, cardY + 56, 10, C.ink2, 'center');
  for (var i = 0; i < WISH_POOL.length; i++) {
    var opt = WISH_POOL[i];
    var col = i % 2, row = Math.floor(i / 2);
    var bx = 40 + col * 150, by = cardY + 74 + row * 52;
    var on = w && w.id === opt.id;
    fillRR(bx, by, 143, 44, 12, on ? '#FBEDE6' : '#FBF4E8', on ? C.pink : '#EADCC8', on ? 1.6 : 1);
    text(fitText((on ? '✦ ' : '♡ ') + opt.text, 125, 10), bx + 71, by + 22, 10, on ? '#B06D5F' : C.ink, 'center', on ? 'bold' : 'normal');
    (function (id) { addHot(bx, by, 143, 44, function () { chooseWish(id); }); })(opt.id);
  }
  var infoY = cardY + 244;
  if (w && w.lit > 0) {
    fillRR(44, infoY - 20, 287, 34, 12, '#FFF3DC', '#F0DFC0', 1);
    text('✦ ' + w.lit + ' 位朋友点亮了「' + wishText(w.id) + '」', 187, infoY - 3, 10, '#8A6A3C', 'center', 'bold');
  } else if (w) {
    fillRR(44, infoY - 20, 287, 34, 12, '#FBF4E8', '#EADCC8', 1);
    text('还没有朋友点亮，寄张心愿卡试试吧', 187, infoY - 3, 10, '#8A745F', 'center');
  } else {
    fillRR(44, infoY - 20, 287, 34, 12, '#FBF4E8', '#EADCC8', 1);
    text('先点上面选一个愿望吧', 187, infoY - 3, 10, '#8A745F', 'center');
  }
  drawButton(44, cardY + cardH - 96, 138, 34, '✦ 寄给朋友', w ? C.pink : '#F3EAE0', w ? '#FFFFFF' : C.ink2, 12, function () { sendWish(); });
  drawButton(194, cardY + cardH - 96, 137, 34, '收下啦', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
  drawOverlayClose(cardY + cardH - 52, function () { closeOtherPanels(); });
}

function drawPosterPanel(t) {
  var p = ui.poster;
  if (!p) { closeOtherPanels(); return; }
  drawDim(0.42);
  var isSticker = p.mode === 'sticker';
  var isMoment = p.mode === 'moment';
  var isReport = p.mode === 'report';
  var pw = 280;
  var ph = isSticker ? 280 : (isMoment ? 392 : (isReport ? 500 : 372));
  var px = (W - pw) / 2;
  var py = Math.max(100, (H - ph) / 2 - 30);
  if (isReport) py = Math.max(12, Math.min(py, H - ph - 92));
  ui.posterRect = { x: px, y: py, w: pw, h: ph };
  if (isReport) {
    var rpt = weeklyReport();
    var rcap = capById(state.active || 'blue');
    fillRR(px + 2, py + 4, pw, ph, 18, 'rgba(40,30,24,0.25)');
    fillRR(px, py, pw, ph, 18, '#FFF9EC', '#EADCC8', 2);
    text('✦ 一日一菇', px + 18, py + 24, 10, '#B06D5F', 'left', 'bold');
    var rd2 = new Date();
    text((rd2.getMonth() + 1) + '月' + rd2.getDate() + '日 · 本周周报', px + pw - 18, py + 24, 9, C.ink2, 'right');
    text('这一周的慢日子', px + pw / 2, py + 52, 15, C.ink, 'center', 'bold');
    text('和 ' + rcap.name + ' 一起走过 ' + rpt.daysCount + ' 天', px + pw / 2, py + 72, 9.5, C.ink2, 'center');
    drawMushroom(px + pw / 2, py + 128, 0.52, rcap, t, wearOpts({ mood: 'happy' }));
    // 7 天柱状图
    var rcx = px + 28, rcy = py + 236, rcw = pw - 56, rch = 92;
    var maxV = 1;
    for (var rj = 0; rj < rpt.days.length; rj++) if (rpt.days[rj].total > maxV) maxV = rpt.days[rj].total;
    ctx.strokeStyle = '#F0E5D8'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(rcx, rcy + rch); ctx.lineTo(rcx + rcw, rcy + rch); ctx.stroke();
    for (var rk = 0; rk < rpt.days.length; rk++) {
      var rday = rpt.days[rk];
      var rbw = 18, rgap = (rcw - rbw * 7) / 6;
      var rbx = rcx + rk * (rbw + rgap);
      var rbh = Math.round((rday.total / maxV) * (rch - 8));
      fillRR(rbx, rcy + rch - rbh, rbw, rbh, 5, rday.total ? C.pink : '#EFE5D8');
      text(rday.label, rbx + rbw / 2, rcy + rch + 12, 7.5, C.ink2, 'center');
    }
    fillRR(px + 16, py + 352, pw - 32, 62, 12, '#FBF4E8', '#EADCC8', 1);
    text('点一点 ' + rpt.pets + ' · 便签 ' + rpt.notes + ' · 合影 ' + rpt.photos + ' · 盲盒 ' + rpt.draws, px + pw / 2, py + 370, 9, C.ink, 'center', 'bold');
    text('共有 ' + rpt.total + ' 步慢日子 · 连续陪伴 ' + (state.streak || 1) + ' 天', px + pw / 2, py + 388, 9, C.ink2, 'center');
    text('收集 ' + state.owned.length + '/' + CAPS.length + ' 只小菇 · ' + (termFor() ? termFor().name : '每一天都值得慢慢过'), px + pw / 2, py + 404, 8.5, C.ink2, 'center');
    fillRR(px + 42, py + 430, pw - 84, 26, 13, '#F8E9E1', '#EAD3C8', 1);
    text('今天的慢日子，明天继续呀', px + pw / 2, py + 443, 10, '#B06D5F', 'center', 'bold');
    text('微信搜索「小菇的慢日子」一起慢慢过', px + pw / 2, py + 474, 8, '#B8A493', 'center');
  } else if (isMoment) {
    var mcap = capById(p.cap);
    var mslot = SLOTS[slotIndex(new Date().getHours())];
    var mtm = termFor();
    var mev = lifeEvent(todayEventIdx());
    text(todayMomentShared() ? '今日已晒到朋友圈 · 明天再来' : '保存或发朋友圈 · 今日首次 +5 菇币', W / 2, py - 16, 10, todayMomentShared() ? '#597A5C' : '#8B786B', 'center', todayMomentShared() ? 'bold' : 'normal');
    fillRR(px + 2, py + 4, pw, ph, 18, 'rgba(40,30,24,0.25)');
    fillRR(px, py, pw, ph, 18, '#FFF9EC', '#EADCC8', 2);
    text('✦ 一日一菇', px + 18, py + 24, 10, '#B06D5F', 'left', 'bold');
    var md0 = new Date();
    text((md0.getMonth() + 1) + '月' + md0.getDate() + '日 · ' + mslot.name, px + pw - 18, py + 24, 9, C.ink2, 'right');
    drawScene(px + 14, py + 40, pw - 28, 156, mslot.scene, t);
    drawMushroom(px + pw / 2, py + 148, 0.58, mcap, t, wearOpts({ mood: 'happy' }));
    fillRR(px + 24, py + 50, 70, 20, 10, 'rgba(255,253,249,0.9)');
    text(mcap.name, px + 59, py + 60, 9, C.ink, 'center', 'bold');
    text('✦ 今日小事件：' + mev.title, px + pw / 2, py + 216, 9.5, '#7A6353', 'center', 'bold');
    fillRR(px + 16, py + 228, pw - 32, 58, 12, '#FBF4E8', '#EADCC8', 1);
    var mans = (state.dailyAnswers && state.dailyAnswers[todayKey()]) || '';
    if (mans) {
      text(fitText('问：' + dailyQuestion(), pw - 52, 8.5), px + pw / 2, py + 242, 8.5, C.ink2, 'center');
      text(fitText('答：' + mans, pw - 52, 10.5), px + pw / 2, py + 265, 10.5, C.ink, 'center', 'bold');
    } else {
      text(fitText('今日一问：' + dailyQuestion(), pw - 52, 8.5), px + pw / 2, py + 248, 8.5, C.ink2, 'center');
      text('还没写下答案，等你来答', px + pw / 2, py + 268, 9.5, '#B8A493', 'center');
    }
    if (mtm) text(fitText('❋ ' + mtm.name + ' · ' + mtm.line, pw - 36, 9), px + pw / 2, py + 297, 9, '#B06D5F', 'center', 'bold');
    fillRR(px + 42, py + 311, pw - 84, 26, 13, '#F8E9E1', '#EAD3C8', 1);
    text(fitText(p.line, pw - 108, 10.5), px + pw / 2, py + 324, 10.5, '#B06D5F', 'center', 'bold');
    text('已相伴 ' + daysTogether() + ' 天 · 收集 ' + state.owned.length + '/' + CAPS.length + ' 只小菇', px + pw / 2, py + 354, 8.5, C.ink2, 'center');
    text('微信搜索「小菇的慢日子」一起慢慢过', px + pw / 2, py + 374, 8, '#B8A493', 'center');
  } else if (isSticker) {
    fillRR(px + 2, py + 4, pw, ph, 26, 'rgba(40,30,24,0.25)');
    fillRR(px, py, pw, ph, 26, '#FFF8EC', '#EADCC8', 2);
    drawMushroom(px + pw / 2, py + 112, 0.95, capById(p.cap), t, wearOpts({ mood: 'happy' }));
    fillRR(px + 28, py + 196, pw - 56, 38, 19, '#F8E9E1', '#EAD3C8', 1);
    text(fitText(p.line, pw - 84, 13), px + pw / 2, py + 215, 13, '#B06D5F', 'center', 'bold');
    text('一日一菇 · 小菇的慢日子', px + pw / 2, py + 256, 9.5, C.ink2, 'center');
  } else {
    fillRR(px + 2, py + 4, pw, ph, 16, 'rgba(40,30,24,0.25)');
    fillRR(px, py, pw, ph, 16, '#FFF9EC', '#EADCC8', 2);
    drawScene(px + 14, py + 14, pw - 28, 186, PHOTO_SPOTS[p.spotIdx].id, t);
    drawMushroom(px + pw / 2, py + 160, 0.66, capById(p.cap), t, wearOpts({ mood: 'happy' }));
    text(fitText(p.msg, pw - 44, 12), px + pw / 2, py + 232, 12, C.ink, 'center', 'bold');
    text(p.line, px + pw / 2, py + 262, 10, C.ink2, 'center');
    var d = new Date();
    text((d.getMonth() + 1) + '月' + d.getDate() + '日 · 寄给朋友的小明信片', px + pw / 2, py + 296, 9.5, C.ink2, 'center');
    ctx.strokeStyle = '#EFE3C6'; ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath(); ctx.moveTo(px + 24, py + 316); ctx.lineTo(px + pw - 24, py + 316); ctx.stroke();
    ctx.setLineDash([]);
    fillRR(px + 24, py + 328, 62, 24, 9, '#F8E9E1', '#EAD3C8', 1);
    text('✦ 一日一菇', px + 55, py + 340, 8.5, '#B06D5F', 'center', 'bold');
  }
  var by = py + ph + 14;
  if (isReport) {
    drawButton(30, by, 150, 36, '保存长图', '#EAF1E5', '#597A5C', 12, function () { savePoster(); });
    drawButton(195, by, 150, 36, '✦ 分享给朋友', C.pink, '#FFFFFF', 12, function () { sharePoster(); });
    drawOverlayClose(by + 48, function () { closePoster(); });
    return;
  }
  if (isMoment) {
    drawButton(30, by, 150, 36, '保存到相册', '#EAF1E5', '#597A5C', 12, function () { savePoster(); });
    drawButton(195, by, 150, 36, '✦ 发朋友圈', C.pink, '#FFFFFF', 12, function () { sharePoster(); });
    drawButton(30, by + 44, 92, 30, '换一句', '#EFE4D6', C.ink, 10.5, function () {
      ui.poster.lineIdx = ((ui.poster.lineIdx || 0) + 1) % MOMENT_LINES.length;
      ui.poster.line = MOMENT_LINES[ui.poster.lineIdx];
    });
    drawButton(141, by + 44, 92, 30, '换一只', '#EFE4D6', C.ink, 10.5, function () {
      var owned = state.owned.length ? state.owned : [{ cap: state.active || 'blue' }];
      var idx = 0;
      for (var oi = 0; oi < owned.length; oi++) if (owned[oi].cap === ui.poster.cap) idx = oi;
      ui.poster.cap = owned[(idx + 1) % owned.length].cap;
    });
    drawButton(252, by + 44, 93, 30, '分享给朋友', '#F8E9E1', '#B06D5F', 10.5, function () {
      var one = ui.poster;
      var extra = { cap: one.cap, e: todayEventIdx() };
      var ans = (state.dailyAnswers && state.dailyAnswers[todayKey()]) || '';
      if (ans) extra.a = cleanText(ans, 24);
      var tm2 = termFor();
      if (tm2) extra.md = tm2.md;
      var file = posterToFile();
      if (file) extra.imageUrl = file;
      doShare('moment', extra);
    });
    drawOverlayClose(by + 84, function () { closePoster(); });
    return;
  }
  drawButton(30, by, 150, 36, isSticker ? '保存表情包' : '保存明信片', '#EAF1E5', '#597A5C', 12, function () { savePoster(); });
  drawButton(195, by, 150, 36, '✦ 分享给朋友', C.pink, '#FFFFFF', 12, function () { sharePoster(); });
  drawButton(30, by + 44, 150, 32, '换一句', '#EFE4D6', C.ink, 11, function () {
    if (isSticker) ui.poster.line = pickOne(STICKER_LINES);
    else ui.poster.msg = pickOne(VISIT_MSGS);
  });
  drawOverlayClose(by + 84, function () { closePoster(); });
}

function drawReportPanel(t) {
  var r = weeklyReport();
  drawDim(0.36);
  drawCardBox(20, 118, 335, 400);
  drawOverlayTitle('本周慢日子周报', '和 ' + capById(state.active || 'blue').name + ' 一起走过', 148);
  var cx = 48, cy = 210, cw = 279, ch = 120;
  var maxV = 1;
  for (var i = 0; i < r.days.length; i++) if (r.days[i].total > maxV) maxV = r.days[i].total;
  ctx.strokeStyle = '#F0E5D8'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(cx, cy + ch); ctx.lineTo(cx + cw, cy + ch); ctx.stroke();
  for (var j = 0; j < r.days.length; j++) {
    var d = r.days[j];
    var bw = 24, gap = (cw - bw * 7) / 6;
    var bx = cx + j * (bw + gap);
    var bh = Math.round((d.total / maxV) * (ch - 10));
    fillRR(bx, cy + ch - bh, bw, bh, 6, d.total ? C.pink : '#EFE5D8');
    text(d.label, bx + bw / 2, cy + ch + 14, 8.5, C.ink2, 'center');
  }
  text('点一点 ' + r.pets + ' · 便签 ' + r.notes + ' · 合影 ' + r.photos + ' · 盲盒 ' + r.draws, 187, 368, 10.5, C.ink, 'center', 'bold');
  text('已相伴 ' + r.daysCount + ' 天 · 连续陪伴 ' + (state.streak || 1) + ' 天', 187, 390, 10.5, C.ink2, 'center');
  drawButton(44, 408, 138, 34, '✦ 分享周报', C.pink, '#FFFFFF', 12, function () {
    doShare('report', { n: r.total });
  });
  drawButton(194, 408, 137, 34, '✦ 周报长图', '#EAF1E5', '#597A5C', 12, function () { openReportPoster(); });
  drawOverlayClose(452, function () { closeOtherPanels(); });
}

function drawAnsweredPanel(t) {
  var ans = ui.answerText || '';
  drawDim(0.36);
  drawCardBox(24, 160, 327, 280);
  drawOverlayTitle('今日一问', '', 192);
  drawTextLines(dailyQuestion(), 48, 220, 279, 13, C.ink, 20, 'center', 'bold');
  fillRR(44, 268, 287, 46, 14, '#FBF4E8', '#EADCC8', 1);
  text(fitText('我的回答：' + ans, 260, 11.5), 187, 291, 11.5, '#8A745F', 'center', 'bold');
  drawButton(44, 332, 138, 34, '✦ 分享答案', C.pink, '#FFFFFF', 12, function () {
    doShare('answer', { a: ans });
  });
  drawButton(194, 332, 137, 34, '今日同题墙', '#EAF1E5', '#597A5C', 12, function () { openWall(); });
  drawOverlayClose(374, function () { closeOtherPanels(); });
}

function drawIncomingPanel(t) {
  var inc = ui.incoming;
  if (!inc) { closeOtherPanels(); return; }
  drawDim(0.36);
  drawCardBox(24, 150, 327, 300);
  var cap = capById(inc.cap);
  if (inc.kind === 'answer') {
    drawOverlayTitle('好友的今日一问', cap.name + ' 的主人写道', 182);
    drawTextLines(dailyQuestion(inc.d), 48, 226, 279, 12, C.ink, 18, 'center');
    fillRR(44, 268, 287, 52, 14, '#FBF4E8', '#EADCC8', 1);
    text(fitText('「' + (inc.a || '……') + '」', 260, 12), 187, 294, 12, '#8A745F', 'center', 'bold');
    drawButton(44, 340, 287, 36, '我也答一句', C.pink, '#FFFFFF', 13, function () {
      closeOtherPanels();
      openAnswer();
    });
  } else if (inc.kind === 'moment') {
    drawOverlayTitle('朋友分享的小日子', cap.name + ' 的主人 · ' + (inc.d || '').slice(5).replace('-', '/'), 180);
    drawMushroom(187, 232, 0.42, cap, t, { mood: 'happy' });
    var mline;
    if (inc.a) {
      mline = '今日一问：' + dailyQuestion(inc.d) + '\n答：「' + inc.a + '」';
    } else {
      var incEv = LIFE_EVENTS[(parseInt(inc.e, 10) || 0) % LIFE_EVENTS.length];
      mline = incEv.title + '\n' + incEv.line;
    }
    drawTextLines(mline, 187, 268, 270, 10.5, C.ink, 15, 'center', 'bold');
    drawButton(44, 340, 138, 36, '✦ 我也晒一张', C.pink, '#FFFFFF', 12, function () { closeOtherPanels(); openMomentPanel(); });
    drawButton(194, 340, 137, 36, '去答今日一问', '#EAF1E5', '#597A5C', 12, function () { closeOtherPanels(); openAnswer(); });
  } else if (inc.kind === 'visitReturn') {
    var hostCap = capById(inc.host);
    drawOverlayTitle('小菇从朋友家回来啦', cap.name + ' 去 ' + hostCap.name + ' 的主人家串了门', 180);
    drawMushroom(187, 234, 0.46, cap, t, { mood: 'happy', prop: 'note' });
    fillRR(44, 266, 287, 56, 14, '#FBF4E8', '#EADCC8', 1);
    drawTextLines(inc.msg || '今天也被好好照顾了', 187, 294, 262, 11, C.ink, 15, 'center', 'bold');
    var vrStatus = inc.acts > 0 ? '它在你家完成了 ' + inc.acts + '/3 件小事' : '它在朋友家过了一天';
    if (inc.isNew === false) vrStatus += ' · 之前已经收过啦';
    text(vrStatus, 187, 330, 9.5, '#9A7A5C', 'center');
    drawButton(44, 348, 138, 36, '✦ 也请它来串门', C.pink, '#FFFFFF', 11.5, function () { closeOtherPanels(); openVisitCompose(); });
    drawButton(194, 348, 137, 36, '收下啦', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
  } else if (inc.kind === 'exchangeDone') {
    drawOverlayTitle('交换成功啦', '「' + cap.name + '」来到你的菇窝啦', 180);
    drawMushroom(187, 234, 0.48, cap, t, wearOpts({ mood: 'happy' }));
    fillRR(44, 266, 287, 46, 14, '#FBF4E8', '#EADCC8', 1);
    drawTextLines(inc.isNew ? '你寄出的「' + capById(inc.host).name + '」换回了这位新朋友' : '这次交换已经收下过啦', 187, 289, 262, 11, C.ink, 15, 'center', 'bold');
    drawButton(44, 348, 138, 36, '去抽盲盒', '#EAF1E5', '#597A5C', 12, function () { closeOtherPanels(); ui.tab = 'blind'; });
    drawButton(194, 348, 137, 36, '收下啦', C.pink, '#FFFFFF', 12, function () { closeOtherPanels(); });
  } else if (inc.kind === 'wish') {
    drawOverlayTitle('朋友的小小心愿', cap.name + ' 的主人希望', 180);
    drawMushroom(187, 232, 0.44, cap, t, { mood: 'happy' });
    fillRR(44, 268, 287, 42, 14, '#FFF9E7', '#EFE3C6', 1);
    text(fitText('♡ ' + wishText(inc.id), 260, 11.5), 187, 289, 11.5, C.ink, 'center', 'bold');
    text(inc.lit ? '你已经帮 TA 点亮过啦' : '点一下「点亮」，把这份心意寄回去', 187, 324, 9.5, inc.lit ? '#597A5C' : C.ink2, 'center');
    drawButton(44, 344, 138, 36, inc.lit ? '✓ 已点亮' : '✦ 点亮心愿', inc.lit ? '#E2F0DC' : C.pink, inc.lit ? '#597A5C' : '#FFFFFF', 11.5, function () { lightWish(); });
    drawButton(194, 344, 137, 36, '收下啦', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
  } else if (inc.kind === 'wishLit') {
    drawOverlayTitle('心愿被点亮啦', cap.name + ' 的主人帮你点亮了', 180);
    drawMushroom(187, 232, 0.44, cap, t, { mood: 'happy' });
    fillRR(44, 268, 287, 42, 14, '#FFF9E7', '#EFE3C6', 1);
    text(fitText('✦ ' + (inc.text || wishText(inc.id)), 260, 11.5), 187, 289, 11.5, C.ink, 'center', 'bold');
    text(inc.isNew ? '已收到这份点亮' + (inc.lit > 0 ? ' · 共 ' + inc.lit + ' 位朋友点亮' : '') : '这份点亮之前已经收过啦', 187, 324, 9.5, inc.isNew ? '#B88A38' : C.ink2, 'center');
    drawButton(44, 344, 138, 36, '✦ 也去看看', '#EAF1E5', '#597A5C', 12, function () { closeOtherPanels(); openWishPanel(); });
    drawButton(194, 344, 137, 36, '收下啦', C.pink, '#FFFFFF', 12, function () { closeOtherPanels(); });
  } else if (inc.kind === 'termcard') {
    drawOverlayTitle('朋友寄来的节气卡', (inc.name || '节气') + ' · ' + (inc.line || ''), 180);
    drawMushroom(187, 230, 0.44, cap, t, { mood: 'happy' });
    fillRR(44, 264, 287, 34, 12, '#FFF9E7', '#EFE3C6', 1);
    text(fitText(inc.wish || '今天也要慢慢来呀', 252, 11.5), 187, 281, 11.5, C.ink, 'center', 'bold');
    text(inc.isNew ? '已点亮一枚节气印记' : '这枚节气印记你已经拥有啦', 187, 314, 9.5, inc.isNew ? '#B88A38' : C.ink2, 'center');
    var todayTm = termFor();
    if (todayTm) {
      drawButton(44, 340, 138, 36, '✦ 回寄一张', '#EAF1E5', '#597A5C', 12, function () {
        closeOtherPanels();
        if (addTermStamp(todayTm.md)) save();
        doShare('termcard', { md: todayTm.md, cap: state.active || 'blue', wish: pickOne(TERM_WISHES, hashStr('termwish|' + todayKey())) });
      });
    } else {
      drawButton(44, 340, 138, 36, '看节气足迹', '#EAF1E5', '#597A5C', 12, function () {
        closeOtherPanels();
        ui.tab = 'album';
        ui.albumTab = 'terms';
        ui.termScroll = 0;
      });
    }
    drawButton(194, 340, 137, 36, '收下啦', C.pink, '#FFFFFF', 12, function () { closeOtherPanels(); });
  } else {
    drawOverlayTitle('来自朋友的小动态', '', 182);
    drawTextLines(inc.title || '朋友在想你', 48, 240, 279, 13, C.ink, 20, 'center', 'bold');
    drawButton(44, 340, 287, 36, '去看看', C.pink, '#FFFFFF', 13, function () { closeOtherPanels(); });
  }
  drawOverlayClose(394, function () { closeOtherPanels(); });
}

function drawMailPanel(t) {
  var cardY = 112;
  var cardH = Math.min(420, Math.max(320, H - navH - 160));
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('小邮局', '朋友寄来的小纸条，慢慢回就好', cardY + 30);
  var listTop = cardY + 64;
  var btnY = cardY + cardH - 52;
  var rowH = 60;
  var maxRows = Math.max(1, Math.min(4, Math.floor((btnY - 8 - listTop) / (rowH + 6))));
  if (!state.letters.length) {
    var emptyY = listTop + Math.max(0, (btnY - 24 - listTop) / 2);
    drawMushroom(187, emptyY - 6, 0.55, capById(state.active || 'blue'), t, { prop: 'note', mood: 'happy' });
    text('还没有小纸条', 187, emptyY + 56, 13, C.ink, 'center', 'bold');
    text('写一张，让朋友的小菇带过去吧', 187, emptyY + 78, 11, C.ink2, 'center');
  } else {
    for (var i = 0; i < state.letters.length && i < maxRows; i++) {
      var l = state.letters[i];
      var cap = capById(l.cap);
      var ry = listTop + i * (rowH + 6);
      fillRR(40, ry, 295, rowH, 12, l.read ? '#FBF4E8' : '#FFF3DC', l.read ? '#EADCC8' : '#F0DFC0', 1);
      fillRR(50, ry + 12, 22, 22, 8, cap.hat);
      text(cap.name.slice(0, 1), 61, ry + 23, 10, '#FFFDF9', 'center', 'bold');
      text('来自 ' + cap.name + ' 的主人', 80, ry + 16, 10.5, C.ink, 'left', 'bold');
      var meta = (l.d || '').slice(5).replace('-', '/');
      if (l.kind === 'reply') meta = '回信 · ' + meta;
      if (!l.read) meta = '未读 · ' + meta;
      text(meta, 80, ry + 32, 9, l.read ? C.ink2 : '#B07D3B');
      text(fitText(l.reply ? '已回信：' + l.reply : l.msg, 255, 9.5), 52, ry + 46, 9.5, l.read ? C.ink2 : C.ink);
      (function (id) {
        addHot(40, ry, 295, rowH, function () { openLetter(id); });
      })(l.id);
    }
    if (state.letters.length > maxRows) {
      text('仅显示最近 ' + maxRows + ' 封，共 ' + state.letters.length + ' 封', 187, btnY - 6, 9, C.ink2, 'center');
    }
  }
  drawButton(44, btnY, 138, 34, '✎ 写一封信', C.pink, '#FFFFFF', 12, function () { openLetterCompose(); });
  drawButton(194, btnY, 137, 34, '关闭', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
}

function drawLetterPanel(t) {
  var l = letterById(ui.letterId);
  if (!l) { closeOtherPanels(); return; }
  var cap = capById(l.cap);
  var cardY = clamp(Math.round((H - 360) / 2) - 12, 84, 128), cardH = 400;
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle(l.kind === 'reply' ? '朋友的回信' : '朋友的小纸条', '来自 ' + cap.name + ' 的主人 · ' + (l.d || '').slice(5).replace('-', '/'), cardY + 28);
  drawMushroom(187, cardY + 104, 0.52, cap, t, { mood: 'happy', prop: 'note' });
  fillRR(44, cardY + 156, 287, 58, 14, '#FFF9E7', '#EFE3C6', 1);
  drawTextLines(l.msg, 187, cardY + 185, 260, 12, C.ink, 16, 'center', 'bold');
  fillRR(44, cardY + 224, 287, 62, 14, l.reply ? '#FBF4E8' : '#F7F2EC', l.reply ? '#EADCC8' : '#E8E0D6', 1);
  if (l.reply) {
    drawTextLines('我的回信：' + l.reply, 187, cardY + 255, 260, 11, '#8A745F', 15, 'center');
  } else {
    text('还没有写回信，慢慢想一句吧', 187, cardY + 255, 10.5, '#BAA793', 'center');
  }
  drawButton(44, cardY + 300, 138, 34, l.reply ? '✎ 改一句' : '✎ 回一句', '#EAF1E5', '#597A5C', 12, function () {
    askText('回一句', '写一句回信吧', function (text) {
      l.reply = cleanText(text, 36);
      if (l.reply) { l.read = true; save(); showToast('回信写好啦'); }
    }, l.reply || '');
  });
  drawButton(194, cardY + 300, 137, 34, '✦ 寄回信', C.pink, '#FFFFFF', 12, function () {
    if (!l.reply) { showToast('先写一句回信吧'); return; }
    bumpStat('letters');
    doShare('letterReply', { cap: state.active || 'blue', msg: l.reply, d: todayKey(), lid: newId('l') });
    closeOtherPanels();
    checkDailyTasks();
    showToast('回信寄出去啦');
  });
  drawOverlayClose(cardY + 346, function () { closeOtherPanels(); });
}

function drawLetterComposePanel(t) {
  drawDim(0.36);
  drawCardBox(28, 150, 319, 316);
  drawOverlayTitle('写一张小纸条', '寄给朋友，等它慢慢飘过去', 180);
  drawMushroom(187, 258, 0.6, capById(state.active || 'blue'), t, wearOpts({ mood: 'happy', prop: 'note' }));
  fillRR(48, 300, 279, 48, 14, '#FBF4E8', '#EADCC8', 1);
  drawTextLines(ui.letterMsg || LETTER_LINES[0], 187, 324, 255, 11, C.ink, 15, 'center');
  drawButton(44, 362, 138, 32, '换一句话', '#EFE4D6', C.ink, 11, function () {
    var i = 0;
    for (var k = 0; k < LETTER_LINES.length; k++) if (LETTER_LINES[k] === ui.letterMsg) i = k;
    ui.letterMsg = LETTER_LINES[(i + 1) % LETTER_LINES.length];
  });
  drawButton(194, 362, 137, 32, '自己写一句', '#EFE4D6', C.ink, 11, function () {
    askText('小纸条', '写一句想带给朋友的话', function (text) {
      ui.letterMsg = cleanText(text, 36);
    }, ui.letterMsg);
  });
  drawButton(44, 406, 287, 36, '✦ 寄出去', C.pink, '#FFFFFF', 13, function () { sendLetter(); });
  drawOverlayClose(474, function () { closeOtherPanels(); });
}

function drawWallPanel(t) {
  var g = wallGeom();
  var myAns = (state.dailyAnswers && state.dailyAnswers[todayKey()]) || '';
  drawDim(0.36);
  if (openCtx && sharedCanvas && sharedCanvas.width > 0 && sharedCanvas.height > 0) {
    requestWall(false);
    ctx.save();
    ctx.beginPath(); ctx.rect(g.x, g.y, g.w, g.h); ctx.clip();
    ctx.setTransform(dpr * K, 0, 0, dpr * K, 0, 0);
    ctx.drawImage(sharedCanvas, 0, 0, sharedCanvas.width, sharedCanvas.height, 0, 0, W, H + TOP + BOT);
    ctx.restore();
  } else {
    drawCardBox(g.x, g.y, g.w, g.h);
    drawOverlayTitle('今日同题墙', '同一天，所有好友回答同一个问题', g.y + 30);
    drawTextLines('问：' + dailyQuestion(), g.x + g.w / 2, g.y + 82, g.w - 36, 12, C.ink, 18, 'center', 'bold');
    if (myAns) {
      fillRR(g.x + 24, g.y + 132, g.w - 48, 56, 14, '#FBF4E8', '#EADCC8', 1);
      drawTextLines('我的回答：「' + myAns + '」', g.x + g.w / 2, g.y + 160, g.w - 72, 11, '#8A745F', 16, 'center');
    } else {
      text('你还没回答今天的问题', g.x + g.w / 2, g.y + 150, 11, C.ink2, 'center');
    }
    text('真机可看到好友们的回答', g.x + g.w / 2, g.y + g.h - 30, 10, C.ink2, 'center');
  }
  var btnY = g.y + g.h + 10;
  drawButton(30, btnY, 150, 36, myAns ? '✎ 改一改答案' : '✎ 我也答一句', C.pink, '#FFFFFF', 12, function () {
    closeOtherPanels();
    openAnswer();
  });
  drawButton(195, btnY, 150, 36, '✦ 分享我的答案', '#EAF1E5', '#597A5C', 12, function () {
    if (!myAns) { showToast('先答一句，再分享给朋友吧'); openAnswer(); return; }
    doShare('answer', { a: myAns });
  });
  drawOverlayClose(btnY + 44, function () { closeWall(); });
}

function drawTermCardPanel(t) {
  var tm = termFor();
  if (!tm) { closeOtherPanels(); return; }
  var cardH = 410;
  var cardY = clamp(Math.round((H - cardH) / 2), 100, 130);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('节气限定 · ' + tm.name, tm.md.replace('-', '/') + ' · 把今天寄给朋友', cardY + 28);
  var slot = SLOTS[slotIndex(new Date().getHours())];
  drawScene(46, cardY + 64, 283, 150, slot.scene, t);
  drawMushroom(187, cardY + 176, 0.68, capById(state.active || 'blue'), t, wearOpts({ mood: 'happy' }));
  text('❋ ' + tm.name + ' · ' + tm.line, 187, cardY + 236, 11.5, C.ink, 'center', 'bold');
  fillRR(48, cardY + 250, 279, 34, 12, '#FBF4E8', '#EADCC8', 1);
  text(fitText(ui.termWish || TERM_WISHES[0], 250, 11), 187, cardY + 267, 11, '#8A745F', 'center');
  var got = hasTermStamp(tm.md);
  text(got ? '已点亮今天的节气印记' : '今天收下这枚节气印记吧', 187, cardY + 298, 9.5, got ? '#B88A38' : C.ink2, 'center');
  drawButton(44, cardY + 312, 138, 34, '换一句祝福', '#EFE4D6', C.ink, 11, function () {
    var i = 0;
    for (var k = 0; k < TERM_WISHES.length; k++) if (TERM_WISHES[k] === ui.termWish) i = k;
    ui.termWish = TERM_WISHES[(i + 1) % TERM_WISHES.length];
  });
  drawButton(194, cardY + 312, 137, 34, '✦ 寄给朋友', C.pink, '#FFFFFF', 12, function () { sendTermCard(); });
  drawOverlayClose(cardY + 362, function () { closeOtherPanels(); });
}

function drawTasksPanel(t) {
  var dt = dailyTasks();
  var claimed = state.taskRewardDay === todayKey();
  var cardY = 132, cardH = 356;
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('今日小约定', '一天三件小事，慢慢做就好', cardY + 30);
  var rows = [
    { done: dt.pet, title: '陪小菇玩一下', sub: '在首页点一点小菇，和它说说话', act: '去陪陪', fn: function () { closeOtherPanels(); ui.tab = 'home'; } },
    { done: dt.answer, title: '回答今日一问', sub: dailyQuestion(), act: '去回答', fn: function () { closeOtherPanels(); openAnswer(); } },
    { done: dt.letter, title: '寄出或回一张小纸条', sub: '去小邮局给朋友留一句话', act: '去写信', fn: function () { openLetterCompose(); } }
  ];
  var listTop = cardY + 64;
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var ry = listTop + i * 66;
    fillRR(38, ry, 299, 58, 14, r.done ? '#F1F7EC' : '#FBF4E8', r.done ? '#D9E6D2' : '#EADCC8', 1);
    ctx.fillStyle = r.done ? '#8FBE94' : '#E6D3BB';
    ctx.beginPath(); ctx.arc(58, ry + 29, 11, 0, Math.PI * 2); ctx.fill();
    text(r.done ? '✓' : ('' + (i + 1)), 58, ry + 29, 10.5, '#FFFFFF', 'center', 'bold');
    text(r.title, 78, ry + 20, 12, C.ink, 'left', 'bold');
    text(fitText(r.sub, 176, 9.5), 78, ry + 40, 9.5, C.ink2);
    if (r.done) {
      fillRR(280, ry + 17, 46, 24, 12, '#E2F0DC');
      text('完成', 303, ry + 29, 9.5, '#597A5C', 'center', 'bold');
    } else {
      drawButton(274, ry + 17, 52, 24, r.act, C.pink, '#FFFFFF', 9.5, r.fn);
    }
    (function (row) {
      addHot(38, ry, 232, 58, function () { if (!row.done) row.fn(); });
    })(r);
  }
  fillRR(38, cardY + 262, 299, 38, 12, claimed ? '#F1F7EC' : '#FFF3DC', claimed ? '#D9E6D2' : '#F0DFC0', 1);
  if (claimed) {
    text('✓ 今日约定已完成 · 明天再来吧', 187, cardY + 281, 11, '#597A5C', 'center', 'bold');
  } else {
    text('三件小事都完成可得 +12 菇币（' + dt.count + '/3）', 187, cardY + 281, 11, '#8A6A3C', 'center', 'bold');
  }
  drawOverlayClose(cardY + 314, function () { closeOtherPanels(); });
}

function drawPanels(t) {
  if (!ui.panel) return;
  // 全屏遮罩命中区：挡住底层页面的点击（面板自身的按钮在之后注册，优先命中）
  addHot(0, 0, W, H + TOP + BOT, function () {});
  if (ui.panel === 'share') drawShareSheet(t);
  else if (ui.panel === 'milestone') drawMilestonePanel(t);
  else if (ui.panel === 'compat') drawCompatPanel(t);
  else if (ui.panel === 'relay') drawRelayPanel();
  else if (ui.panel === 'quiz') drawQuizPanel();
  else if (ui.panel === 'gift') drawGiftPanel(t);
  else if (ui.panel === 'visit') drawVisitPanel(t);
  else if (ui.panel === 'visitCompose') drawVisitComposePanel(t);
  else if (ui.panel === 'poster') drawPosterPanel(t);
  else if (ui.panel === 'report') drawReportPanel(t);
  else if (ui.panel === 'answered') drawAnsweredPanel(t);
  else if (ui.panel === 'incoming') drawIncomingPanel(t);
  else if (ui.panel === 'mail') drawMailPanel(t);
  else if (ui.panel === 'letter') drawLetterPanel(t);
  else if (ui.panel === 'letterCompose') drawLetterComposePanel(t);
  else if (ui.panel === 'wall') drawWallPanel(t);
  else if (ui.panel === 'termcard') drawTermCardPanel(t);
  else if (ui.panel === 'tasks') drawTasksPanel(t);
  else if (ui.panel === 'exchange') drawExchangePanel(t);
  else if (ui.panel === 'coop') drawCoopPanel(t);
  else if (ui.panel === 'wish') drawWishPanel(t);
  else closeOtherPanels();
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
var lastDayKey = todayKey();
function frame() {
  var now = Date.now();
  var dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  anim.t += dt;
  if (todayKey() !== lastDayKey) {
    lastDayKey = todayKey();
    dailyRefresh();
  }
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
    if (ui.pendingReply <= 0) {
      var repliedNote = null;
      var todayStr = todayKey();
      for (var ni = state.notes.length - 1; ni >= 0; ni--) {
        var note = state.notes[ni];
        if (!note || note.reply) continue;
        if (note.day && note.day !== todayStr && (!ui.pendingReplyId || note.id !== ui.pendingReplyId)) continue;
        note.reply = replyFor(note.text);
        repliedNote = note;
      }
      if (repliedNote) {
        save();
        burst(187, H - navH - 140, '#E8B75B', 8);
        if (tipOnce('noteShare') && (!repliedNote.day || repliedNote.day === todayStr)) {
          pushMoment('收到小菇的回信啦', '「' + repliedNote.reply + '」', state.active || 'blue', 'note', {});
        }
      }
      ui.pendingReplyId = '';
    }
  }
  // 触发式分享提示：里程碑 / 节气 / 纪念日等排队弹出一张小卡片
  if (!ui.panel && !ui.poster && !ui.milestone && milestoneQueue.length && ui.boxPhase !== 'shake') {
    ui.milestone = milestoneQueue.shift();
    ui.panel = 'milestone';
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
  drawPanels(anim.t);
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
var touchLastY = 0;
var dragged = false;
WX.onTouchStart(function (e) {
  if (e.touches && e.touches.length) {
    touchStartY = e.touches[0].clientY / K;
    touchLastY = touchStartY;
  }
  dragged = false;
});
WX.onTouchMove(function (e) {
  if (e.touches && e.touches.length) {
    var curY = e.touches[0].clientY / K;
    if (Math.abs(curY - touchStartY) > 12) dragged = true;
    // 拖动回调接收本次移动增量（累计位移会让滚动多走好几倍）
    var stepY = curY - touchLastY;
    touchLastY = curY;
    var h = hit(e.touches[0].clientX / K, curY - TOP);
    if (h && h.fn.length >= 5) h.fn(0, 0, 0, 0, stepY);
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
function handledKeyFor(q) {
  return [q.scene || '', q.d || '', q.gid || '', q.cap || '', q.with || '', q.pct || '', q.a || '', q.lines || '', q.qi || '', q.msg || '', q.e || '', q.n || '', q.md || '', q.lid || '', q.wish || '', q.want || '', q.host || '', q.acts || '', q.xid || '', q.goal || '', q.wk || '', q.mine || '', q.id || '', q.wid || ''].join('|');
}
function friendSceneHint(scene, capId) {
  var cap = capById(gapCapFallback(capId));
  var tm = termFor();
  if (scene === 'milestone') return { kind: 'note', cap: cap.id, title: '朋友和 ' + cap.name + ' 的慢日子又长大了一点\n去陪陪你的小菇吧' };
  if (scene === 'bond') return { kind: 'note', cap: cap.id, title: '朋友和 ' + cap.name + ' 更亲近啦\n你也去摸摸自己的小菇吧' };
  if (scene === 'note') return { kind: 'note', cap: cap.id, title: '朋友的 ' + cap.name + ' 给便签回信啦\n写一张便签，听听你的小菇说什么' };
  if (scene === 'report') return { kind: 'note', cap: cap.id, title: '朋友分享了这周的慢日子周报\n你的本周周报在“晒一晒”里' };
  if (scene === 'thanks') return { kind: 'note', cap: cap.id, title: '朋友收到了你的小菇，给你回了一张感谢卡\n今天也被温柔到了' };
  if (scene === 'sticker' || scene === 'postcard') return { kind: 'note', cap: cap.id, title: '朋友寄来了一张 ' + cap.name + ' 的卡片\n也做一张送给朋友吧' };
  if (scene === 'term') return { kind: 'note', cap: cap.id, title: tm ? tm.name + ' · ' + tm.line : '今天是个特别的日子' };
  if (scene === 'daily') return { kind: 'note', cap: cap.id, title: '朋友的 ' + cap.name + ' 正在过慢日子\n来看看你的小菇吧' };
  return null;
}
function gapCapFallback(capId) { return isValidCap(capId) ? capId : 'blue'; }
function handleLaunchQuery(q) {
  if (!q || !q.scene) return;
  var key = handledKeyFor(q);
  if (handledQueryKey === key) return;
  handledQueryKey = key;
  var scene = qVal(q, 'scene');
  var capId = qVal(q, 'cap');
  if (scene === 'unlock') {
    ui.tab = 'blind';
    showToast('朋友遇见了新帽子，来看看你的盲盒吧');
  } else if (scene === 'photo') {
    ui.tab = 'album';
    ui.albumTab = 'photos';
    showToast('朋友晒了一张合影，也去拍一张吧');
  } else if (scene === 'gift') {
    ui.tab = 'blind';
    openGiftPanel(q);
  } else if (scene === 'visit') {
    ui.tab = 'home';
    receiveVisit(q);
  } else if (scene === 'visitReturn') {
    receiveVisitReturn(q);
  } else if (scene === 'exchange') {
    openExchangeIncoming(q);
  } else if (scene === 'exchangeDone') {
    receiveExchangeDone(q);
  } else if (scene === 'coop') {
    openCoopIncoming(q);
  } else if (scene === 'coopJoin') {
    receiveCoopJoin(q);
  } else if (scene === 'wish') {
    receiveWish(q);
  } else if (scene === 'wishLit') {
    receiveWishLit(q);
  } else if (scene === 'letter' || scene === 'letterReply') {
    ui.tab = 'home';
    receiveLetter(q, scene === 'letterReply');
  } else if (scene === 'termcard') {
    ui.tab = 'home';
    receiveTermCard(q);
  } else if (scene === 'moment') {
    closeOtherPanels();
    ui.tab = 'home';
    ui.incoming = {
      kind: 'moment', cap: gapCapFallback(capId),
      a: cleanText(qVal(q, 'a'), 24), e: qVal(q, 'e'), md: qVal(q, 'md'), d: qVal(q, 'd') || todayKey()
    };
    ui.panel = 'incoming';
  } else if (scene === 'answer') {
    ui.tab = 'home';
    ui.incoming = { kind: 'answer', cap: gapCapFallback(capId), a: qVal(q, 'a'), d: qVal(q, 'd') || todayKey() };
    ui.panel = 'incoming';
  } else if (scene === 'compat') {
    ui.tab = 'home';
    openCompat(capId, true, { with: qVal(q, 'with'), pct: qVal(q, 'pct') });
  } else if (scene === 'relay') {
    ui.tab = 'home';
    var lines = parseLines(qVal(q, 'lines'));
    if (lines.length) openRelay(qVal(q, 'd'), lines);
    else openRelay();
  } else if (scene === 'quiz') {
    ui.tab = 'home';
    openQuiz(qVal(q, 'qi'));
  } else if (scene === 'event') {
    ui.tab = 'home';
    var ev = LIFE_EVENTS[(parseInt(qVal(q, 'e'), 10) || 0) % LIFE_EVENTS.length];
    ui.incoming = {
      kind: 'note', cap: gapCapFallback(capId),
      title: '朋友的小菇今天「' + ev.title + '」\n' + ev.line
    };
    ui.panel = 'incoming';
  } else {
    var hint = friendSceneHint(scene, capId);
    if (hint) {
      ui.tab = 'home';
      ui.incoming = hint;
      ui.panel = 'incoming';
    }
  }
}
try { if (WX.getLaunchOptionsSync) handleLaunchQuery(WX.getLaunchOptionsSync().query); } catch (e) {}
WX.onShow(function (res) {
  dailyRefresh();
  ui.slotOverride = -1;
  if (res && res.query) handleLaunchQuery(res.query);
});

if (!state.active && state.owned.length) state.active = state.owned[0].cap;
var bootTm = termFor();
if (bootTm && bootTm.md) addTermStamp(bootTm.md);
save();
frame();
