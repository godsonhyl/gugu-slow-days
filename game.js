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

// ---------- 每款性格口吻（round 13）----------
// p=语气词；pet=摸菇台词池（≥3 条）；reply=回信前缀池（≥1 条）。
// 兜底用 blue（最通用）。文案保持软软的、和性格搭，别用现代语法。
var CAP_TONES = {
  red:    { p: '哎呀', pet: ['灶上还炖着汤呢，闻闻～','又来摸啦，小心烫哦','哼哼，帽尖都冒热气啦','汤又咕嘟了一下，给你尝尝'], reply: ['嗯嗯，','好好，'] },
  blue:   { p: '嗯',   pet: ['云又少了一朵，你数的吗～','风轻轻的，你也轻一点啦','嗯～散步散步，一起走嘛','帽尖挂着一点风，给你'], reply: ['嗯～','啊，'] },
  purple: { p: '诶',   pet: ['看海看到你啦～','风停了一下，是你摸的吗','诶…帽尖的风被你拂掉了','海又慢了一拍，像你一样'], reply: ['诶…','嗯，'] },
  yellow: { p: '暖暖', pet: ['晒到最后一缕光啦～','暖烘烘的，你也来晒吗','追着光搬家，你也跟上呀','帽尖暖烘烘，分你一点'], reply: ['暖暖的，','呀，'] },
  green:  { p: '嘿',   pet: ['翻到一块怪石头，给你看！','树影里有东西，快来','嘿！又发现一个松果～','嘘——小松鼠在那边呢'], reply: ['嘿！','哦哦，'] },
  pink:   { p: '轻轻', pet: ['把这句话折好啦～','小纸条又多一张，给你','轻轻的，你也轻轻回嘛','我把这一刻折成小纸条了'], reply: ['轻轻，','嗯，'] },
  star:   { p: '…',    pet: ['把星星装进口袋了～','很安静，你也安静听嘛','…今天又收到一颗星','嘘，星星在睡觉呢'], reply: ['…','嗯，'] }
};

// ---------- 个体小性格（round 43）----------
// 每只小菇按 uid + 款式派生一个"小性子"（同设备同款永远一致，零存档字段）。
// k=性子类别；name=图鉴展示名；line=图鉴一句说明（≤14 字）；pet=摸菇性格句池（≥3 条 ≤16 字，
// 约 30% 的摸菇台词换成性格句，其余仍是 round 13 的口吻池）。文案软软的，7 款通吃，
// 与 CAP_TONES 不重复意象（口吻池写"当时的场景"，这里写"它独有的小动作/小爱好"）。
var CAP_NATURES = [
  { k: 'clingy', name: '黏人',  line: '一步不离地跟着你', pet: ['悄悄挪到你的影子里', '帽柄勾着你袖口不放', '你走慢点，它想跟上', '就想在你旁边待一会儿'] },
  { k: 'solo',   name: '独行',  line: '喜欢自己慢慢溜达', pet: ['它先自己转一小圈哦', '独行的小习惯，别介意嘛', '在角落里偷偷看你呢', '一个人溜达，也想着你'] },
  { k: 'curious', name: '好奇', line: '对什么都想凑近闻闻', pet: ['凑近了你的指尖闻闻', '又发现一个小角落啦', '歪着头打量你呢', '小鼻子动了动，在好奇'] },
  { k: 'easyfood', name: '小馋嘴', line: '兜里永远揣着小饼干', pet: ['分你半块小饼干，嘘', '嚼着什么，腮帮鼓鼓的', '闻到香味就迈不动步啦', '小口袋里又翻出一颗糖'] },
  { k: 'shy',     name: '害羞', line: '被盯着看就会脸红', pet: ['把脸埋进伞盖里啦', '帽尖悄悄红了一下', '被你看害羞了啦…', '躲起来又忍不住偷看'] }
];

// ---------- 时段 ----------
var SLOTS = [
  { h: 6,  name: '暖阳初醒', act: '伸了个懒腰，帽尖还挂着露水', mood: '困乎乎', mKey: 'sleepy', scene: 'morning' },
  { h: 8,  name: '慢慢早茶', act: '给自己泡了一杯热可可，窗外的风很轻', mood: '悠闲', mKey: 'calm', scene: 'coffee' },
  { h: 10, name: '出门溜达', act: '沿着小路边走边数云朵，数到第七朵忘了', mood: '好奇', mKey: 'curious', scene: 'meadow' },
  { h: 12, name: '准备午饭', act: '在小小的灶台前煮一锅蘑菇浓汤', mood: '元气', mKey: 'happy', scene: 'kitchen' },
  { h: 14, name: '森林探险', act: '钻进树影里，找到了一颗很圆的松果', mood: '兴奋', mKey: 'excited', scene: 'forest' },
  { h: 17, name: '看日落啦', act: '坐在山坡上等天空慢慢变成橘子色', mood: '安静', mKey: 'calm', scene: 'sunset' },
  { h: 19, name: '海边发呆', act: '听海浪把一整天的疲惫轻轻卷走', mood: '松弛', mKey: 'calm', scene: 'seaside' },
  { h: 22, name: '安眠时光', act: '盖好小被子，开始做软软的梦', mood: '困困', mKey: 'sleepy', scene: 'night' }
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

// 日常天气：同一天所有设备一致（weatherOf 按日期哈希），叠加在场景/节气氛围之上
var WEATHER = [
  { k: 'sunny', g: '☀', name: '晴',   line: '阳光正好，晒得暖乎乎' },
  { k: 'cloud', g: '☁', name: '多云', line: '云朵懒懒地飘过去' },
  { k: 'rain',  g: '☂', name: '小雨', line: '雨声是轻轻的伴奏' },
  { k: 'fog',   g: '≋', name: '雾',   line: '雾蒙蒙的，慢一点' }
];

// ---------- 自主走位（round 21） ----------
// 落脚点表：每点用相对场景卡的比例坐标（0~1）存，到绘制时换算成逻辑坐标
//   sx = 16 + x*343, sy = cardY + 30 + y*(cardH-60)
// 意象贴合场景：门口 / 草垛边 / 灯下 / 垫子上 / 窗边。line 是到位后的碎碎念（≤14 字）。
var WALK_SPOTS = [
  { k: 'door',    x: 0.30, y: 0.62, line: '门口风轻轻的，等一等' },
  { k: 'lamp',    x: 0.74, y: 0.50, line: '灯下暖烘烘的，靠一会儿' },
  { k: 'mat',     x: 0.50, y: 0.74, line: '垫子上软软的，坐下啦' },
  { k: 'window',  x: 0.82, y: 0.66, line: '窗边看了一会儿云' },
  { k: 'grass',   x: 0.18, y: 0.78, line: '草垛边有颗小石子' }
];
// 走位节奏：停留时长（秒）与走动时长（秒）。夜时段停留 ×1.6（懒洋洋）。
var WALK_HOLD = 7.5;
var WALK_DUR = 4.0;
var WALK_HOLD_NIGHT_MULT = 1.6;
// 雨天无檐下点时用的兜底碎碎念（≤16 字），到位后偶数拍显示
var WALK_WEATHER_LINES = {
  sunny: ['追着光搬家，暖烘烘的', '帽尖晒成一小团太阳'],
  cloud: ['云飘过去，它也挪一挪', '看着云发了一会儿呆'],
  rain:  ['它把小伞收了收，靠着屋檐打盹', '雨声里慢慢挪到干一点的地方'],
  fog:   ['雾蒙蒙的，挪到近处才看清', '它贴着熟悉的东西慢慢走']
};
// 坐蒲团碎碎念（round 30）：停留相坐在软蒲团上时偶数拍的台词池
var SIT_LINES = [
  '蒲团软软的，正合适',
  '坐下来，脚趾头都是暖的',
  '就用这个姿势待一会儿'
];
// 今日小食（round 53）：主菇脚边一碟当天+半天确定性的小食，纯视觉零互动零存档。
// 按 hashStr('snack|'+td+'|'+floor(si/2)) 派生——同半天同设备一致，换半天换食。
var TODAY_SNACKS = [
  { k: 'cookie',  name: '小饼干' },
  { k: 'berry',   name: '小莓果' },
  { k: 'cake',    name: '小蛋糕' },
  { k: 'acorn',   name: '小橡果' },
  { k: 'soup',    name: '小热汤' },
  { k: 'rice',    name: '小饭团' },
  { k: 'tea',     name: '一小盏茶' },
  { k: 'pudding', name: '小布丁' }
];
function todaySnack(td, si) {
  return TODAY_SNACKS[hashStr('snack|' + String(td || '') + '|' + Math.floor((si || 0) / 2)) % TODAY_SNACKS.length];
}
// 午后小憩（round 48）：si===3（午后）命中窗时主菇短暂 nap 姿态 + 台词条一句应景话。
// 纯派生（napDue 每 6 拍约 28 秒窗一次、1/5 概率、同窗一致），不进存档/ui/snapshot/分享卡。
var NAP_LINES = [
  '午后的小盹只有三分钟',
  '阳光晒到帽尖，眯一会儿',
  '帽檐压下来，世界静一会儿',
  '打个小盹，风替我守着'
];
// 低打扰温柔提醒（round 36）：同一次久坐里互动很多时，小菇轻轻劝歇一会儿。
// 一段坐姿最多一次（sessBreakTold 门），静置 5 分钟视为换了一段，重来。
// 台词按 hashStr('break|'+todayKey()) 当天确定，同一台设备全天同一句。
var SESS_IDLE_RESET = 300;      // 秒：静置超过这个时长就重置这一段的互动计数
var SESS_BREAK_THRESHOLD = 40;  // 一次连续坐姿里的互动次数阈值，到了轻劝一次
var _sessDay = '';              // 运行态：sess 块上次记到的日期键；跨天后靠它重置 sessActs/sessBreakTold/sessLastTotals
var BREAK_LINES = [
  '我也想发发呆，一起歇会儿？',
  '你都忙一阵了，我也打个盹',
  '先去看看窗外吧，我等你回来',
  '手心都暖了，去喝口水吧',
  '我们都不急，歇一口气',
  '你也伸个懒腰呀'
];

// 随机路过奇遇（round 37）：偶尔有小生灵漂过场景卡，纯视觉、不互动、不进存档。
//   slots  = 可出现的时段（slotIndex 0-7）；seasons = 可出现的月份（1-12）。
//   同天同时段同设备一致（hashStr 派生），漂过即走，不打扰、不奖励、不上分享卡。
var ENCOUNTERS = [
  { k: 'butterfly', name: '蝴蝶', slots: [2, 3, 4], seasons: [3, 4, 5, 6, 7, 8], line: '一只蝴蝶路过，又飞走了' },
  { k: 'leaf',      name: '落叶', slots: [4, 5],     seasons: [9, 10, 11],     line: '风送来一片秋天' },
  { k: 'firefly',   name: '萤火虫', slots: [6, 7, 0], seasons: [6, 7, 8],       line: '夜里一点一点的小光' },
  { k: 'bird',      name: '小鸟', slots: [1, 2, 3], seasons: [3, 4, 5],        line: '一只小鸟停下来歪了歪头' },
  { k: 'snowflake', name: '雪花', slots: [6, 7, 0], seasons: [12, 1, 2],      line: '一片雪落在帽子上又化了' },
  { k: 'petal',     name: '花瓣', slots: [2, 3],     seasons: [3, 4],         line: '风一吹，下了一阵花雨' }
];
// 路过奇遇节律：每 ENCOUNTER_INTERVAL 秒判一次是否该冒一只；冒出后漂 ENCOUNTER_LIFE 秒自行消失。
var ENCOUNTER_INTERVAL = 30;
var ENCOUNTER_LIFE = 12;

// 发呆模式（round 33）：12 秒一轮的呼吸引导节律——吸 4s / 停 2s / 呼 4s / 停 2s。
// zenPhaseR(p) 是显式四段线性插值：p ∈ [0,1] 对应一轮 12 秒里的相位，
//   0..1/3（4s）吸气、1/3..1/2（2s）停、1/2..5/6（4s）呼气、5/6..1（2s）停，
// 半径在 60..100 之间。纯函数、确定性、可单测；不读 t/w/h/state。
function zenPhaseR(p) {
  if (p < 0) p = 0; else if (p > 1) p = 1;
  // 吸气段 0 .. 1/3（4s）：半径 60 → 100
  if (p < 1 / 3) return 60 + 40 * (p * 3);
  // 保持段 1/3 .. 1/2（2s）：半径 100
  if (p < 1 / 2) return 100;
  // 呼气段 1/2 .. 5/6（4s）：半径 100 → 60
  if (p < 5 / 6) return 100 - 40 * ((p - 0.5) * 3);
  // 尾保持段 5/6 .. 1（2s）：半径 60
  return 60;
}
// 呼吸段位文案：按相位返回当前段名（吸 / 停 / 呼 / 停），用于引导字切换
function zenPhaseLabel(p) {
  if (p < 0) p = 0; else if (p > 1) p = 1;
  if (p < 1 / 3) return '吸——';
  if (p < 1 / 2) return '停一停';
  if (p < 5 / 6) return '呼——';
  return '就这样';
}
// 发呆底色：按时段 slot 的 mKey 取一抹沉静色（写死表，确定不移）
var ZEN_BG = {
  sleepy:   'rgba(90,110,140,0.5)',
  calm:     'rgba(120,140,150,0.45)',
  curious:  'rgba(150,160,130,0.4)',
  happy:    'rgba(140,120,110,0.4)',
  excited:  'rgba(140,120,110,0.4)'
};
function zenBgColor() {
  var si = slotIndex(new Date().getHours());
  var mk = (SLOTS[si] && SLOTS[si].mKey) || 'calm';
  return ZEN_BG[mk] || ZEN_BG.calm;
}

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

// ---------- 回信接上下文（round 26）----------
// 兜底回信会带上「今天天气」或「昨天的小事」一句，让对话有连贯感。
// 同天同原文同设备一致（hashStr 派生）；不带上下文时与历史版本逐字一致。
// 每天气 3 句 ≤18 字；口吻前缀（capReplyPrefix）仍保留在最前。
var WEATHER_REPLY_LINES = {
  sunny: ['今天的阳光软软的，晒得帽尖暖烘烘', '晴天里它把小被子拿出去晒了晒', '阳光落在手心，暖得刚刚好'],
  cloud: ['云朵懒懒的，它也跟着慢了半拍', '天阴一点点，正好发一会儿呆', '云飘得很慢，像在陪你想事情'],
  rain:  ['今天的雨把屋檐敲得噼啪响', '它搬了把小椅子在窗边听雨', '雨声轻轻的，把日子洗得干净'],
  fog:   ['雾蒙蒙的，它贴着熟悉的东西走', '雾里看不清远处，就先看看脚下', '起雾啦，慢一点也没关系']
};
// 昨天小事引导句：T 占位会被替换成昨天某条日记的 title
var YESTERDAY_REPLY_LINES = [
  '昨天它偷偷T了',
  '昨天它T的样子好乖',
  '想起昨天它T，就软软的',
  '昨天它还在T呢，慢慢来'
];

// 那年今日（round 28）：翻回 N 天前的今天时，配一句软软的收尾。
// 每句 ≤20 字，慢日子口吻；按 hashStr(row.d + '|lastyear|poem') 确定性取，同一天同设备一致。
var LASTYEAR_LINES = [
  '那时候它还这么小一只',
  '翻到旧日子，风还是软的',
  '把那天叠好，收进帽子里啦',
  '原来我们已经一起走这么久',
  '那天的小事，现在看也好暖',
  '旧时光也慢慢发着光'
];

// 情绪收纳（round 34）：把烦心事交给小菇，次日它回一句软话。
// ≥6 句 ≤22 字，慢日子口吻、不评判不催促；按 hashStr('energy|'+d+'|'+id) 确定性取，同条目重开一致。
var ENERGY_REPLY_LINES = [
  '这件事你抱着走了一天，给我一段就够',
  '昨晚收好的那句话，今天替你轻轻放下',
  '它没有变小，但你比我抱得动',
  '慢慢来，我陪你把今天收尾',
  '烦心事在我帽子里睡了一夜，现在软一点了',
  '今天也辛苦啦，剩下的是我的',
  '你不用都解决，能交给我就是好的',
  '这一句先放我这儿，明天再慢慢看'
];

var PET_LINES = [
  '帽尖轻轻晃了一下～',
  '它眯起眼睛，好像在笑',
  '菇菇往你这边挪了半步',
  '一小团软乎乎的安心',
  '它把今天的好心情分给你了'
];

// ---------- 离线时间胶囊（round 22）----------
// 离开期间它一直在等你回来：按离开天数分四档确定性生成一句「等你的话」。
// 同一次离开（from→to）在同设备上文案一致；语气从「打了个盹」逐渐变「数完所有云的形状」。
// 每句 ≤20 字，档位内选择用 hashStr('wait|'+fromDay+'|'+toDay) % 档位长度。
var WAIT_LINES = [
  // 1 天：偷懒打盹的小情绪
  ['偷偷打了个小盹', '你不在，云都少了一朵', '等你的时候，风很轻', '它一直竖着耳朵听'],
  // 2-3 天：开始认真等
  ['把门开了一条缝等你', '数了三朵云，你还没来', '它把小被子叠了又叠', '门口的小石头都摸亮了'],
  // 4-7 天：等得有点久了
  ['数完了所有云的形状', '它一直守在门口的台阶', '月亮圆了又缺，你还差一点', '把等你写成了小小的诗'],
  // 8+ 天：等你等到心都软了
  ['门一直开着，灯一直亮', '它一直一直都在等你回来', '等你等到帽尖都垂下来了', '把日子过成了等你的样子']
];
// 按离开天数选档（gap = dayDiff(from, to) - 1，即真正错过的天数）
function waitTierFor(gap) {
  var g = gap || 0;
  if (!isFinite(g) || g <= 0) return 0;
  if (g === 1) return 0;
  if (g <= 3) return 1;
  if (g <= 7) return 2;
  return 3;
}
// 取一句等待文案：同一次离开（from→to）同设备一致；坏日期（gap 非法）兜底回到第 1 档
function waitLineFor(fromDay, toDay) {
  var from = fromDay || '';
  var to = toDay || todayKey();
  var seed = hashStr('wait|' + from + '|' + to);
  var tier = waitTierFor(dayDiff(from, to) - 1);
  return WAIT_LINES[tier][seed % WAIT_LINES[tier].length];
}

// ---------- 拎起 / 抱抱 / 衣帽间（round 12）----------
// 拎起时的台词池（按当天 beat 确定性取）
var LIFT_LINES = [
  '哎呀，被拎起来啦～',
  '飞高高！看得到好远哦',
  '呜哇，轻一点啦',
  '抓到我啦，放我下来嘛',
  '帽尖晃晃的，慢点慢点',
  '就这样抱着看一会儿也好'
];
// 抱抱时的台词池
var HUG_LINES = [
  '再抱紧一点点～',
  '贴贴，暖呼呼',
  '就这样靠着真好',
  '抱抱，今天也辛苦啦',
  '听见你心跳了，好慢好安心',
  '一小团软软的，给你靠着'
];
// ---------- 部位级触摸反应（round 23）----------
// 摸菇一个热点内按 tap 落点细分为三段：伞盖 / 脸腮 / 伞柄。
// 收益恒定（petCount/coins/bump 不变），只是台词/音效/粒子/瞬时形变不同。
// 分区线由热点矩形自身比例推得（不依赖闭包里的 mx,my），为未来走位合并预留。
var TOUCH_ZONES = [
  { k: 'cap',   name: '伞盖', sfx: 'tap',  buzz: 'light',
    lines: [
      '帽子被摸得亮亮的',
      '帽尖软软地塌了一点，又弹回来',
      '绒毛被你拂顺啦，亮晶晶',
      '伞盖轻轻一沉，像在点头',
      '摸到帽顶那一撮小绒毛啦'
  ] },
  { k: 'cheek', name: '腮', sfx: 'letter', buzz: 'light',
    lines: [
      '唰一下红了脸',
      '腮帮子热乎乎的，别看啦',
      '脸侧被你挠得痒痒的',
      '它把脸往你手心蹭了蹭',
      '粉粉的，连耳朵都红啦'
  ] },
  { k: 'stem', name: '伞柄', sfx: 'pop',  buzz: 'light',
    lines: [
      '嗖地缩了一下',
      '伞柄被戳得好痒',
      '它踮起脚又缩回去',
      '底部软软的，像小果冻',
      '哎呀，别戳肚子啦'
  ] }
];
// 连续陪伴专属句（连续 ≥3 天互动，第一次摸菇时换上）
var STREAK_LINES = [
  '连着好几天都来摸摸它，它把日子过成了等你',
  '第 N 天啦，它早就把你的脚步声记进帽子里了',
  '又来啦，它把帽子擦了又擦，就怕你今天不来',
  '这些天你天天来，它把每个时辰都留给你一半'
];
// ---------- 隐藏彩蛋（round 25）----------
// 三种触发：连续点 N 下 → 翻身 roll；拖到角落 → 藏进伞 hide；深夜打开 → 深夜里程碑。
// 收益恒定（彩蛋不加 coins/petCount），不进存档（petTapRun / easterFx 都是 ui 态），
// 不进 todaySnapshot / 晒一晒（深夜彩蛋走 'milestone' kind 复用里程碑弹卡通道）。
// 文案按 hashStr('easter|'+today+'|'+pose+'|'+petCount) 确定性取，同天同次一致。
var EASTER_LINES = [
  '翻了个身，帽尖都歪了',
  '藏进伞里偷看你',
  '深夜好安静，它陪你一起醒着',
  '哎呀被你发现了，它不好意思地又躺下了',
  '帽子像伞一样撑开，里面藏着一颗小星星',
  '翻来覆去睡不着，原来在等你多摸几下',
  '藏好了藏好了，你猜它在不在',
  '夜深了，它把月亮偷偷藏进帽子里'
];
// 连续摸菇触发阈值与重置窗口（模块级计数器，不进存档）
var PET_TAP_EGG = 5;          // 连续点 N 下触发「翻身」
var PET_TAP_RUN_RESET = 1.2;  // tap 间隔超过此秒数则重置计数
var CORNER_PAD = 36;          // 拖到场景四角附近的判定边距（逻辑坐标）
// 衣帽间：tap-to-equip 配饰，尽量复用 drawMushroom 现有分支
var WARDROBE = [
  { id: 'prop-sprout',   name: '小嫩芽',   slot: 'prop',  line: '帽尖冒出一点新绿',  avail: function () { return true; } },
  { id: 'prop-umbrella', name: '小花伞',   slot: 'prop',  line: '下雨天也好心情',    avail: function () { return true; } },
  { id: 'prop-star',     name: '小星星',   slot: 'prop',  line: '把星星装进口袋',    avail: function () { return daysTogether() >= 7; } },
  { id: 'prop-note',     name: '小便签',   slot: 'prop',  line: '把话折好收起来',    avail: function () { return true; } },
  { id: 'scarf-red',     name: '红围巾',   slot: 'scarf', line: '暖烘烘的红',        avail: function () { return true; } },
  { id: 'scarf-blue',    name: '蓝围巾',   slot: 'scarf', line: '像把一小块天围上',  avail: function () { return true; } },
  { id: 'scarf-pink',    name: '粉围巾',   slot: 'scarf', line: '软软的粉色',        avail: function () { return state.petCount >= 8; } },
  { id: 'bow-yellow',    name: '黄蝴蝶结', slot: 'bow',   line: '系一个亮亮的小结',  avail: function () { return true; } },
  { id: 'bow-pink',      name: '粉蝴蝶结', slot: 'bow',   line: '可爱的粉色小心思',  avail: function () { return true; } },
  { id: 'extra-glasses', name: '圆框眼镜', slot: 'extra', line: '看日子看得更清楚',  avail: function () { return daysTogether() >= 3; } },
  { id: 'extra-flower',  name: '帽尖小花', slot: 'extra', line: '别一朵小小的花',    avail: function () { return true; } },
  // 实体菇菇卡限定（仅凭 GUGUC 卡密解锁，不占进度称号 / 不进好友榜）
  { id: 'extra-goldGlasses', name: '金丝眼镜', slot: 'extra', line: '金灿灿的，慢慢看世界', avail: function () { return cardOwned('extra-goldGlasses'); } },
  { id: 'scarf-velvet',      name: '绒绒围巾', slot: 'scarf', line: '软得像一团小云',      avail: function () { return cardOwned('scarf-velvet'); } }
];
function wardrobeById(id) { for (var i = 0; i < WARDROBE.length; i++) if (WARDROBE[i].id === id) return WARDROBE[i]; return null; }
// 把 outfit 里的配饰字段归一化成 drawMushroom 可用的 opts（prop/scarf/bow 颜色 + extras 列表）
function outfitToOpts(base) {
  var o = state.outfit || {};
  var out = base || {};
  if (o.prop) out.prop = outfitPropOf(o.prop);
  if (o.scarf) { out.scarf = true; out.scarfColor = outfitColorOf(o.scarf); }
  if (o.bow) { out.bow = true; out.bowColor = outfitColorOf(o.bow); }
  if (o.extras && o.extras.length) out.extras = o.extras.slice(0);
  return out;
}
// outfit.prop 存的是 WARDROBE id（如 'prop-sprout'），转成 drawMushroom 用的 prop key
function outfitPropOf(wid) {
  var w = wardrobeById(wid);
  if (!w || w.slot !== 'prop') return '';
  var map = { 'prop-sprout': 'sprout', 'prop-umbrella': 'umbrella', 'prop-star': 'star', 'prop-note': 'note' };
  return map[w.id] || '';
}
// scarf/bow 颜色：WARDROBE id 转色值
function outfitColorOf(wid) {
  var w = wardrobeById(wid);
  if (!w) return '';
  var map = {
    'scarf-red': '#E8837A', 'scarf-blue': '#7DB5E6', 'scarf-pink': '#F0A6BE',
    'scarf-velvet': '#9B4A4A',
    'bow-yellow': '#F7D98A', 'bow-pink': '#F0A6BE'
  };
  return map[w.id] || '';
}

// 实体菇菇卡奖励表：GUGUC-XXXXXXXX-A-YY 卡密类型 → 奖励
var CARD_REWARDS = {
  A: { name: '金丝眼镜', grant: 'extra-goldGlasses' },
  B: { name: '绒绒围巾', grant: 'scarf-velvet' },
  C: { name: '66 菇币',   coins: 66 },
  D: { name: '小惊喜',    coins: 23, luck: 1 }
};
function cardOwned(itemId) {
  return Array.isArray(state.cardOwned) && state.cardOwned.indexOf(itemId) >= 0;
}

// ---------- 待机小动作：不用玩家操作，小菇也会按时段自己找点事做（每 4.6 秒换一个，当天确定性） ----------
var IDLE_PERIOD = 4.6;
var IDLE_ACTS = [
  { k: 'look',    text: '它左看看右看看，像在找什么',   slots: [0, 2, 3, 4, 5] },
  { k: 'sway',    text: '它的帽尖跟着风轻轻晃了一下',   slots: [1, 2, 4, 5, 6] },
  { k: 'hum',     text: '它哼起了一首不成调的小曲',     slots: [1, 3, 4] },
  { k: 'stretch', text: '它伸了个小小的懒腰',           slots: [0, 2, 7] },
  { k: 'blink',   text: '它眨眨眼，发了一会儿呆',       slots: [1, 3, 5, 6] },
  { k: 'sniff',   text: '它吸了吸鼻子，闻到好香的味道', slots: [1, 3, 4] },
  { k: 'nap',     text: '它抱着小被子打了个小盹',       slots: [0, 7] },
  { k: 'wave',    text: '它朝你挥了挥小手',             slots: [1, 2, 3, 4, 5, 6] },
  { k: 'bounce',  text: '它原地开心地蹦了一下',         slots: [2, 3, 4] },
  { k: 'star',    text: '它抬头数了数天上的星星',       slots: [5, 6, 7] },
  { k: 'listen',  text: '它安静地听着远处的风声',       slots: [5, 6] },
  { k: 'brim',    text: '它把帽檐往下拉了拉',           slots: [0, 7] }
];
// 情绪会影响它此刻更爱做哪类小动作（行为树偏好，没有可用项时回退到时段池）
var IDLE_MOOD_PREF = {
  sleepy: ['nap', 'blink', 'stretch'],
  happy: ['wave', 'bounce', 'hum'],
  excited: ['bounce', 'wave', 'hum'],
  curious: ['look', 'sniff', 'listen'],
  calm: ['look', 'sway', 'star', 'listen'],
  miss: ['look', 'listen', 'blink', 'sway']
};

// ---------- 当下情绪气泡（round 24）----------
// 安静时偶尔自己冒一句碎碎念，轻气泡不弹层、点它才接话。纯首页生命感，不进存档/分享卡/图鉴/snapshot。
// 按 liveMood 的 key 分组，每池 3~4 句 ≤12 字；再加一个 idle 通用池。
var MOOD_BUBBLE_LINES = {
  sleepy:  ['有点困了…', '眼皮重重的', '想再赖一会儿', '帽尖沉沉的'],
  curious: ['想出去看看', '外面有什么呀', '风吹得好远', '想数数云朵'],
  happy:   ['今天好亮呀', '帽尖暖暖的', '想蹦一下下', '心情软软的'],
  miss:    ['好想见你呀', '竖着耳朵等', '你什么时候来', '门口风轻了'],
  calm:    ['发一会儿呆', '风很轻很轻', '就这样慢慢吧', '什么都不想'],
  idle:    ['嗯…慢一点', '日子软软的', '帽尖凉凉的']
};
// 点气泡后的接话回应池：按 mood key 3 句 ≤16 字
var MOOD_BUBBLE_RESPOND = {
  sleepy:  ['那再陪它赖一会儿', '轻轻盖好小被子', '嘘，别吵它'],
  curious: ['好呀，去看看吧', '慢慢走，别摔啦', '带上小帽子再出门'],
  happy:   ['好呀，一起蹦一下', '帽尖分你一点暖', '笑得真好看'],
  miss:    ['它在等你呢', '快摸摸它的头', '它一直竖着耳朵听'],
  calm:    ['就这样慢慢来', '发呆也很好呀', '陪着它一起慢'],
  idle:    ['嗯，慢一点也好', '软软的一天', '菇菇在呢']
};
// 心事回访（round 44）：交给它的事过了两天，它用气泡软软问起一句。
// ≥6 句 ≤14 字，慢日子口吻、不催促不评判；按 hashStr('ebackline|'+id+'|'+day) 取，同条目同设备一致。
var ENERGY_BACK_LINES = [
  '前两天那件小事，还好吗',
  '交给我的那件，帮你放好了',
  '它在我帽子里，软软的了',
  '没事的，我替你记着呢',
  '那天的小事，现在还暖吗',
  '慢慢来，我一直替你守着',
  '放我这儿的那句，还在哦'
];
// 气泡节奏：约 22 秒一拍（同一天同时段同设备一拍内一致冒或不冒），生命 ≈4.5 秒
var BUBBLE_INTERVAL = 22;
var BUBBLE_LIFE = 4.5;
// 夜梦泡（round 49）：夜时段 si>=6 主菇小睡时头顶偶尔飘一个「梦泡」。
// 纯视觉无热点（睡着了叫不醒）、不进存档/todaySnapshot/分享卡；6.5 秒生命略长于情绪气泡。
var DREAM_BUBBLE_LINES = [
  '梦到一片黄油饼干云',
  '梦里下了场小蘑菇雨',
  '梦里和它比赛打呵欠',
  '梦到帽子里长出小花',
  '梦里谁在轻轻唱歌',
  '梦见去年冬天的第一场雪',
  '梦到一颗慢吞吞的星星'
];
var DREAM_BUBBLE_INTERVAL = 40; // 40 秒一拍，1/3 概率，同拍一致
var DREAM_BUBBLE_LIFE = 6.5;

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

// ---------- 今日日记（它的一天 · 生活片段流） ----------
// 对齐「AI 蘑菇」陪伴玩法：不打卡、不喂食，按当前时间逐条解锁它今天慢慢过完的小事。
// 纯本地确定性生成，同一天同一时段大家看到的片段一致；不绑定菇币奖励。
var DIARY_POOL = [
  { title: '伸了个懒腰', line: '阳光刚爬上菌盖，它眯着眼又赖了一小会儿' },
  { title: '泡一杯热可可', line: '窗边的风很轻，捧住杯子暖了暖手' },
  { title: '出门数云朵', line: '沿着小路慢慢走，数到第七朵就忘了数到几' },
  { title: '煮一锅浓汤', line: '在小灶台前咕嘟咕嘟，香气飘出了屋子' },
  { title: '树林里捡松果', line: '钻进树荫，捡到一颗圆圆的小松果' },
  { title: '坐在山坡看日落', line: '等天空一点点变成橘子色，风也慢下来' },
  { title: '海边发发呆', line: '听海浪把一天的疲惫轻轻卷走' },
  { title: '裹好小被子', line: '灯关掉了，开始做软软的梦' },
  { title: '夹起一片银杏叶', line: '把黄灿灿的叶子压进便签本里收好' },
  { title: '小松鼠来串门', line: '分了它半颗松果，它开心地转了三圈' },
  { title: '躺下来看云', line: '看了很久很久，把时间看慢了一点' },
  { title: '闻到咖啡香', line: '风带来街角的味道，决定今天走慢一点' },
  { title: '遇见一只蜗牛', line: '比谁都不急，它也就跟着慢慢爬' },
  { title: '雨停了', line: '地上留着小小的水洼，踩出两朵亮晶晶的花' },
  { title: '口袋里的小石头', line: '圆圆的，摸着刚刚好，就留下来啦' },
  { title: '晒到最软的光', line: '菌盖暖乎乎的，像盖了层小绒毯子' }
];

// 治愈单帧分享文案（P3「治愈一刻」复用），按日期确定性取用
var CALM_LINES = [
  '今天也慢慢来，不急着长大',
  '泡一杯热的，把下午暖一暖',
  '安安静静发会儿呆，也是认真生活',
  '做点小点心，把日子烘得软软的',
  '风很轻，云很慢，你也不用赶',
  '晒到太阳的角落，最适合打个盹',
  '把烦恼摊开，风会替你收走一点',
  '慢慢走，好看的风景都在后面',
  '今天的好心情，分你一半',
  '什么都不做的一会儿，也很珍贵'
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

// 节气节日陪伴（round 41）：节气当天首页台词条换的应景话，按 TERMS 的 fx 四类分组（每类 ≥3 句 ≤18 字）
var TERM_COMPANY_LINES = {
  sparkle: [
    '亮晶晶的日子，慢慢过',
    '今天的光，刚刚好',
    '一闪一闪的，都是好日子',
    '把今天的小雀跃收进帽子里'
  ],
  snow: [
    '天冷了，帽尖也要暖暖的',
    '雪落下来的时候，慢慢听',
    '围巾绕好，今天也不着急',
    '冷一点也没关系，心里暖'
  ],
  petal: [
    '风软软的，像在说慢慢来',
    '花开得慢，你也一样',
    '把春天的小声音收好',
    '今天适合发一会儿呆'
  ],
  leaf: [
    '风里有一点秋天的味道',
    '叶子慢慢落，日子慢慢过',
    '秋天的小步子，轻轻的',
    '捡一片落叶，夹进今天里'
  ]
};

// 节日加深（round 51）：节日专属台词条，按 md 映射 2 句 ≤18 字。
// 节气日走 TERM_COMPANY_LINES 通用句，节日日偶数拍优先用这里。
// 同天同拍确定性：hashStr('holiday|'+today+'|'+floor(beat/2)) % len。
var HOLIDAY_LINES = {
  '01-01': ['新年的第一缕阳光，慢慢收下', '把去年的好心情叠好，收进帽子里'],
  '12-25': ['袜子里藏着今天的好心情', '铃铛轻轻响，是慢慢的节日'],
  '12-31': ['最后一夜，也要慢慢过', '把这一年的日子，轻轻合上']
};
// 节日大场面装饰（round 51）：按 md 映射一件「大场面小装饰」纯绘制函数（在场景 clip 内画）。
// 本轮示范三个：元旦鞭炮+小旗 / 圣诞小树+彩球 / 跨年夜烟花。其余节日/节气走 termFor 粒子层不重复装饰。
// 无状态、无随机（烟花/鞭炮全 sin(t) 派生）；只大场景画（w>=200，与 fx 粒子层同门）。
var HOLIDAY_DECOR = {
  '01-01': {
    draw: function (x, y, w, h, t) {
      // 一串小鞭炮挂在场景右上 + 一个「新年快乐」小旗在左上
      var cx = x + w - 64, cy = y + 30;
      ctx.strokeStyle = '#C95A4A'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx, cy + 28); ctx.stroke();
      for (var k = 0; k < 5; k++) {
        var ek = cx - 4 + (k % 2 ? 6 : -6);
        var ey = cy + 6 + k * 5 + Math.sin(t * 3 + k) * 1.2;
        ctx.fillStyle = '#E8503E';
        ctx.beginPath(); ctx.rect(ek - 2, ey, 4, 7); ctx.fill();
        ctx.strokeStyle = '#F5C9A0'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(ek, ey + 7); ctx.lineTo(ek + (k % 2 ? 2 : -2), ey + 11); ctx.stroke();
      }
      // 小旗
      var fx = x + 30, fy = y + 26;
      ctx.strokeStyle = '#8A6A3C'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(fx, fy - 6); ctx.lineTo(fx, fy + 22); ctx.stroke();
      ctx.fillStyle = '#F8E9E1';
      ctx.beginPath(); ctx.moveTo(fx, fy - 6); ctx.lineTo(fx + 34, fy - 2); ctx.lineTo(fx, fy + 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#B06D5F';
      text('新年快乐', fx + 3, fy, 7, '#B06D5F', 'left', 'bold');
    }
  },
  '12-25': {
    draw: function (x, y, w, h, t) {
      // 小圣诞树在场景右下 + 几个彩球 sin(t) 闪
      var tx = x + w - 70, ty = y + h - 40;
      ctx.fillStyle = '#5C7A4A';
      ctx.beginPath(); ctx.moveTo(tx, ty - 44); ctx.lineTo(tx - 22, ty); ctx.lineTo(tx + 22, ty); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(tx, ty - 56); ctx.lineTo(tx - 16, ty - 18); ctx.lineTo(tx + 16, ty - 18); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(tx, ty - 66); ctx.lineTo(tx - 11, ty - 34); ctx.lineTo(tx + 11, ty - 34); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8A6A3C';
      ctx.fillRect(tx - 4, ty, 8, 8);
      // 彩球
      var cols = ['#E8503E', '#F5D98B', '#9DC99B', '#B98AC9'];
      for (var b = 0; b < 4; b++) {
        var bx = tx - 12 + b * 8 + Math.sin(t * 1.6 + b) * 1.5;
        var by = ty - 8 - b * 6 + Math.cos(t * 1.3 + b) * 1;
        ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 2.2 + b);
        ctx.fillStyle = cols[b];
        ctx.beginPath(); ctx.arc(bx, by, 2.4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      // 顶星
      ctx.fillStyle = '#F5D98B';
      ctx.beginPath(); ctx.arc(tx, ty - 68, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  },
  '12-31': {
    draw: function (x, y, w, h, t) {
      // 一簇烟花在场景上方，sin(t) 闪烁
      var cx = x + w - 80, cy = y + 36;
      for (var c = 0; c < 3; c++) {
        var ccx = cx + (c - 1) * 22;
        var burst = (Math.sin(t * 1.8 + c * 2) + 1) * 0.5;
        ctx.globalAlpha = 0.3 + 0.5 * burst;
        ctx.strokeStyle = c === 0 ? '#F5D98B' : (c === 1 ? '#E8503E' : '#B98AC9');
        ctx.lineWidth = 1;
        for (var r = 0; r < 8; r++) {
          var a = (Math.PI * 2 * r) / 8;
          var rr = 4 + burst * 10;
          ctx.beginPath();
          ctx.moveTo(ccx, cy);
          ctx.lineTo(ccx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
          ctx.stroke();
        }
        ctx.fillStyle = c === 0 ? '#F5D98B' : (c === 1 ? '#E8503E' : '#B98AC9');
        ctx.beginPath(); ctx.arc(ccx, cy, 1.6 + burst * 1.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }
};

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

// 合养小菇：两位好友一起照顾，成长到 12 点开花
var RAISE_STAGES = [
  { at: 0,  name: '种子',  line: '小小一颗种子，正在土里悄悄酝酿' },
  { at: 3,  name: '冒芽',  line: '冒出两片嫩芽，好奇地看着世界' },
  { at: 7,  name: '长伞',  line: '长出了小伞盖，开始摇摇晃晃地走路' },
  { at: 12, name: '开花',  line: '帽尖开出一朵小花，是两个人一起养大的呀' }
];

// 慢递时间胶囊：选 7 / 30 / 100 天后开启
var CAPSULE_DAYS = [7, 30, 100];
var CAPSULE_PRESETS = [
  '今天的风很软，希望你拆开这封信时也刚好开心',
  '慢慢来，你已经在很好地生活啦',
  '想提醒未来的你：记得好好吃饭，早点睡觉',
  '此刻的小菇很乖，未来的你也要加油呀',
  '如果那天有点累，就停下来歇一歇吧',
  '把今天的一小片阳光封进来，送给你'
];

// 今日同款挑战：同一天所有好友做同一件小事
var CHALLENGES = [
  { id: 'sunset', title: '去看一次日落',   line: '哪怕只在窗边看两分钟橘色的天' },
  { id: 'water',  title: '好好喝一杯水',   line: '温温的就好，慢慢喝完' },
  { id: 'stretch',title: '伸一个大懒腰',   line: '像小菇一样把帽尖舒展开' },
  { id: 'thanks', title: '对一个人说谢谢', line: '一句轻轻的谢谢就够啦' },
  { id: 'walk',   title: '出门走一小圈',   line: '看看路边有没有新开的花' },
  { id: 'photo',  title: '拍一张天空',     line: '今天的云也想被你收进口袋' },
  { id: 'rest',   title: '安静坐五分钟',   line: '什么都不做，也算认真生活' },
  { id: 'msg',    title: '给朋友发一句晚安', line: '把今天的好心情分出去一点' },
  { id: 'tidy',   title: '收拾一小块地方',  line: '书桌的一角就够了' },
  { id: 'smile',  title: '对着镜子笑一下',  line: '今天的你也值得被温柔对待' }
];

// 双人默契问答：3 道题，答案用 0/1/2 表示
var COMPAT_QUIZ = [
  { q: '我的小菇今天最想做什么？', opts: ['晒太阳', '睡懒觉', '去散步'] },
  { q: '我此刻最需要的一句话是？', opts: ['慢慢来', '加油呀', '抱抱你'] },
  { q: '我觉得今天天气像什么？',   opts: ['棉花糖', '橘子汽水', '软软的云'] }
];

// 晚安卡与早安回信
var NIGHT_LINES = [
  '晚安呀，今天辛苦啦，明天也会是软软的一天',
  '把星星盖好，把烦恼放门外，晚安',
  '小菇已经钻进被窝了，你也早点睡吧',
  '今天没做完的事，交给明天的自己吧，晚安',
  '枕边放了一小片月光，晚安好梦'
];
var NIGHT_REPLIES = [
  '晚安呀，做个软软的梦',
  '收到你的晚安啦，明天见',
  '把今天的好心情折好，晚安',
  '小菇也说晚安，明天一起慢慢来'
];
// 晨睡仪式（round 54）：早安胶囊的清晨软句（≤22 字），按 hashStr('dawn|'+td) 确定，同天同设备一致。
var DAWN_LINES = [
  '窗外的鸟叫得很轻，你也慢慢醒',
  '今天的第一口阳光是甜的',
  '昨天叠好的心事，今天轻了一点',
  '被窝外凉凉的，热水在等你',
  '眼睛睁开一条缝，世界还软着',
  '昨晚盖好的月亮，早上还亮在枕头边',
  '把被子蹬开的脚丫，又凉快又暖',
  '今天的早餐要慢慢吃，别赶'
];
// 小菇的清晨祝福（≤18 字），寄晚安卡时按"明天"确定性选好，随早安胶囊一起交付。
var DAWN_BLESSES = [
  '愿今天的你比昨天多喝一口温水',
  '愿第一个念头是软的',
  '愿今天遇见一件小小的好事',
  '愿起步慢一点，路稳一点',
  '愿今天的烦恼都小一号',
  '愿有个瞬间让你想笑一下'
];
// 夜 slot（si=7 安眠时光）台词条专属句（≤16 字）：深夜偶拍优先于通用奇数拍 idle，
// 却仍让位于情绪事件偶拍 / 节气·节日偶拍（见 drawHome 台词条优先级链）。全 hashStr 确定性。
var NIGHT_SLOT_LINES = [
  '小被子盖好，星星也睡了',
  '夜很静，只有帽尖在轻轻动',
  '把今天叠好，放在枕头边',
  '月光也躺下来休息了',
  '梦在帽子里发小小的芽',
  '夜风路过，替你掖了掖被角'
];

// 好友称号徽章：根据收集和互动自动点亮
var TITLES = [
  { id: 'collector', name: '菇窝收藏家', desc: '收集 4 只以上小菇' },
  { id: 'walker',    name: '慢日子漫步者', desc: '相伴满 7 天' },
  { id: 'checkin',   name: '打卡小能手', desc: '累计完成 3 次今日挑战' },
  { id: 'seven',     name: '七日打卡星', desc: '连续 7 天完成今日挑战' },
  { id: 'raise',     name: '合养伙伴', desc: '合养的小菇开花啦' },
  { id: 'wisher',    name: '许愿星', desc: '累计帮朋友点亮 3 次心愿' },
  { id: 'visitor',   name: '串门达人', desc: '收到 3 次串门' },
  { id: 'writer',    name: '写信的人', desc: '收到 3 封小纸条' },
  { id: 'owl',       name: '晚睡小菇', desc: '在夜晚时段打开过小日子' },
  { id: 'sunset',    name: '日落收藏家', desc: '陪朋友看过一次日落' },
  { id: 'traveler',  name: '时间旅人', desc: '拆开过一封慢递信' },
  { id: 'decorator',name: '菇窝设计师', desc: '在杂货铺攒齐 5 件小物件' }
];

// 小剧场接龙：朋友接的下一格
var COMIC_NEXT_LINES = [
  '小菇把一颗松果递给了路过的小蜗牛',
  '天空飘下一片叶子，正好落在小菇伞盖上',
  '远处传来一声 hello，小菇挥了挥手',
  '小菇把今天的小开心装进口袋带回家',
  '下起了毛毛雨，小菇撑起了一片小叶子',
  '月亮升起来了，小菇把星星摆成一排'
];

// 每日一签：日期确定性一支软软的运势签
var LUCKY_SIGNS = [
  { k: 'sun',    t: '晴天签',  n: '今天适合把心事晒一晒', g: '出门会遇见一小片好天气' },
  { k: 'cloud',  t: '云朵签',  n: '慢慢飘着也很好', g: '不需要着急，风会带你去该去的地方' },
  { k: 'tea',    t: '热茶签',  n: '温暖的日子要先温暖自己', g: '喝一杯热的，善待自己一点' },
  { k: 'leaf',   t: '落叶签',  n: '放下也是一种收获', g: '有些事情让它随今天的风去吧' },
  { k: 'snail',  t: '蜗牛签',  n: '慢吞吞也在往前走', g: '今天的你已经是很好的你了' },
  { k: 'moon',   t: '月光签',  n: '温柔的事在夜里发芽', g: '今晚早点休息，好运在明天等你' },
  { k: 'berry',  t: '果子签',  n: '甜是攒出来的', g: '一点一点积累的小事，今天会回甘' },
  { k: 'wind',   t: '微风签',  n: '轻轻的也可以很有力量', g: '用最舒服的节奏过完今天' },
  { k: 'puddle', t: '水洼签',  n: '倒映着一个小宇宙', g: '留意脚边，今天藏着小小的惊喜' },
  { k: 'star',   t: '星星签',  n: '你在被悄悄喜欢着', g: '今天说出口的谢谢会变成星星' },
  { k: 'pinecone',t: '松果签', n: '收藏好每一天', g: '把今天记下来，未来会谢谢你' },
  { k: 'lamp',   t: '路灯签',  n: '有人为你留了一盏灯', g: '晚归也没关系，慢慢走回家就好' }
];
function signOf(day) {
  return LUCKY_SIGNS[hashStr('sign|' + (day || todayKey())) % LUCKY_SIGNS.length];
}
function signById(id) {
  for (var i = 0; i < LUCKY_SIGNS.length; i++) if (LUCKY_SIGNS[i].k === id) return LUCKY_SIGNS[i];
  return null;
}

// 菇友档案：给玩家一个本地身份，把「朋友的主人」变成具体的人
function makeUid() {
  var s = '';
  for (var i = 0; i < 10; i++) s += 'abcdefghjkmnpqrstuvwxyz23456789'.charAt(Math.floor(Math.random() * 31));
  return s;
}
function myUid() {
  if (!state.uid) { state.uid = makeUid(); save(); }
  return state.uid;
}
// 称呼过滤：去掉分隔符与空白，限长
function myName() {
  return cleanText(state.uname || '', 10);
}
function setName(name) {
  var n = cleanText(name, 10);
  if (!n) { showToast('想一个一句的称呼吧'); return; }
  state.uname = n;
  save();
  reportScore(true);
  showToast('好啦，以后朋友会看到「' + n + '」');
}
// 个体小性格起名（round 43）：每只小菇可起一个 ≤8 字的软软名字，本地私密，不进分享/好友榜。
// petName(capId) 读名字（无则空串）；renamePet(capId) 走 askText（与 setName 同套路）。
function petName(capId) {
  if (!capId) return '';
  if (!state.petNames || typeof state.petNames !== 'object') return '';
  var v = state.petNames[capId];
  return (typeof v === 'string') ? v : '';
}
function renamePet(capId) {
  if (!isValidCap(capId)) return;
  if (!isOwned(capId)) { showToast('还没把它带回家，先抽到它吧'); return; }
  var c = capById(capId);
  if (!WX.showModal) { showToast('这台设备暂时没法输入哦'); return; }
  askText('给' + c.name + '起个名字', '八个字以内，软软的', function (name) {
    var n = cleanText(name, 8);
    if (!n) return; // 空输入自然放弃，不提示
    if (!state.petNames || typeof state.petNames !== 'object') state.petNames = {};
    state.petNames[capId] = n;
    // 上限 50 条，超了丢最早（与归一化同口径）
    var _order = [];
    for (var _k in state.petNames) if (state.petNames.hasOwnProperty(_k)) _order.push(_k);
    while (_order.length > 50) { var _d = _order.shift(); delete state.petNames[_d]; }
    save();
    showToast('好啦，以后就叫「' + n + '」');
  });
}
// 菇友档案：uid → {name, cap, met, acts, notes}；acts 统计互动次数，notes 存最近一条动态
function mateOf(uid, name, capId) {
  if (!state.mates || typeof state.mates !== 'object') state.mates = {};
  var m = state.mates[uid];
  if (!m || typeof m !== 'object') {
    m = state.mates[uid] = { name: '', cap: '', met: todayKey(), acts: 0, notes: '' };
  }
  if (name && !m.name) { m.name = cleanText(name, 10); }
  if (capId && !m.cap) { m.cap = isValidCap(capId) ? capId : ''; }
  if (m.met > todayKey()) m.met = todayKey();
  return m;
}
function touchMate(uid, name, capId, note) {
  if (!uid) return null;
  var m = mateOf(uid, name, capId);
  var prevActs = m.acts || 0;
  m.acts = prevActs + 1;
  if (note) m.notes = String(note).slice(0, 24);
  var keys = [];
  for (var k in state.mates) keys.push(k);
  if (keys.length > 60) {
    keys.sort(function (a, b) { return (state.mates[a].met || '') < (state.mates[b].met || '') ? -1 : 1; });
    while (keys.length > 60) delete state.mates[keys.shift()];
  }
  // 菇友纪念卡：升级 / 相识纪念日
  checkMateMoment(uid, prevActs);
  return m;
}
function mateName(m) {
  return (m && m.name) ? m.name : '小菇友';
}
function mateCount() {
  if (!state.mates || typeof state.mates !== 'object') return 0;
  var n = 0;
  for (var k in state.mates) n++;
  return n;
}
// ---------- 菇友纪念卡 ----------
// 与同一位菇友互动满 N 次点亮一枚搭子徽章（按 acts 累计）
var MATE_BADGES = [
  { need: 3,  name: '点头之交', line: '每一面都是慢慢熟悉的开始' },
  { need: 10, name: '熟面孔',   line: '分享一来一回，就成了老朋友' },
  { need: 30, name: '老搭档',   line: '慢日子里一直有 TA 的一份' },
  { need: 60, name: '灵魂搭子', line: '两个人把日子过成了同一首慢歌' }
];
function mateBadge(acts) {
  var out = null;
  for (var i = 0; i < MATE_BADGES.length; i++) if ((acts || 0) >= MATE_BADGES[i].need) out = MATE_BADGES[i];
  return out;
}
function mateBadgeNext(acts) {
  for (var i = 0; i < MATE_BADGES.length; i++) if ((acts || 0) < MATE_BADGES[i].need) return MATE_BADGES[i];
  return null;
}
// 相识纪念日：met 满整 7/30/100 天时给出纪念卡
function mateAnnivDays(m) {
  if (!m || !m.met) return 0;
  var d = dayDiff(m.met, todayKey());
  var hit = 0;
  var anniv = [7, 30, 100];
  for (var i = 0; i < anniv.length; i++) if (d >= anniv[i]) hit = anniv[i];
  return hit;
}
// 每次 touchMate 之后调用：感知升级 / 相识纪念日时排一张纪念卡
function checkMateMoment(uid, prevActs) {
  var m = state.mates && state.mates[uid];
  if (!m) return;
  var acts = m.acts || 0;
  var badge = mateBadge(acts);
  var prevBadge = mateBadge(prevActs || 0);
  if (badge && prevBadge !== badge && tipOnce('mateBadge:' + uid + ':' + badge.name)) {
    pushMoment('和「' + mateName(m) + '」成为「' + badge.name + '」啦', badge.line, m.cap || (state.active || 'blue'), 'mates', {});
  }
  var anniv = mateAnnivDays(m);
  if (anniv && tipOnce('mateAnniv:' + uid + ':' + anniv)) {
    pushMoment('和「' + mateName(m) + '」相识 ' + anniv + ' 天', '从一张分享卡开始，慢慢走了这么远', m.cap || (state.active || 'blue'), 'mates', {});
  }
}

// ---------- 菇窝装修 · 杂货铺 ----------
// 物件表：id/名称/价格（菇币）或 dup=true 表示用一只重复款折换；season 表示季节限定（当年有效）
var DECOS = [
  { id: 'windchime', name: '小风铃',   price: 40, line: '风一吹就叮叮响' },
  { id: 'lamp',      name: '小路灯',   price: 50, line: '晚回家也不怕黑' },
  { id: 'mailbox',   name: '小信箱',   price: 50, line: '朋友的纸条都收这里' },
  { id: 'swing',     name: '小秋千',   price: 80, line: '摇啊摇，慢慢晃' },
  { id: 'cushion',   name: '软蒲团',   price: 40, line: '坐下就不想起来了' },
  { id: 'birdhouse', name: '小鸟窝',   price: 60, line: '有小鸟来做客' },
  { id: 'teapot',    name: '小茶壶',   price: 60, line: '咕嘟咕嘟，冒热气' },
  { id: 'umbrella',  name: '小花伞',   price: 50, line: '下雨天也好心情' },
  { id: 'calendar',  name: '小挂历',   price: 40, line: '把日子一天天翻过去' },
  { id: 'lantern',   name: '小灯笼',   price: 60, line: '暖黄的光，软软的夜' },
  { id: 'plaque',    name: '心愿木牌', dup: true, line: '用一只重复小菇换来的' },
  { id: 'flowerbed', name: '小花坛',   dup: true, line: '把重复的小菇种成了花' },
  { id: 'stump',  name: '小树桩',  nat: 'days',  line: '相伴满 7 天，院子里自己长出来的' },
  { id: 'moss',   name: '小苔藓',  nat: 'fog',   line: '起过雾的清晨，墙角悄悄铺了绿' },
  { id: 'starjar',name: '星星罐',  nat: 'night',line: '熬过深夜的人，会分到一小罐星星' },
  { id: 'blossom',name: '春樱花枝', season: 0,  line: '风一吹就下一阵花雨' },
  { id: 'cicada', name: '夏蝉脱',  season: 1,   line: '夏天在树荫下留下的旧衣裳' },
  { id: 'maple',  name: '秋枫一枝', season: 2,  line: '红得最透的那一片' },
  { id: 'snowman',name: '小雪人',  season: 3,   line: '堆在门口等你回来' }
];
var DECO_MAX = 4;
// 首页小物件 tap 台词（round 30）：每款已摆物件 2 句软回应，hashStr 确定性选，收益恒等。
var DECO_TAP_LINES = {
  windchime: ['叮——风替你按的门铃', '今天的风也来打招呼啦'],
  lamp:      ['路过的夜，都被它照亮一点', '灯芯软软地眨了下眼'],
  mailbox:   ['里面睡着几封小纸条', '信箱闻起来有阳光味'],
  swing:     ['想在上面晃到天黑', '秋千记住了每个夏天'],
  cushion:   ['坐一下，把重心交给它', '软软的，谁坐谁知道'],
  birdhouse: ['鸟窝里垫着三根软羽毛', '小鸟回来了，坐下聊聊'],
  teapot:    ['茶要凉了，快趁热', '咕嘟咕嘟，在等你'],
  umbrella:  ['淋过雨的伞会记住雨声', '伞下留了一小片晴天'],
  calendar:  ['下一页又是新的一天', '日子被它记着呢'],
  lantern:   ['夜的角落有一团暖光', '灯笼里住着萤火虫'],
  plaque:    ['木牌上的愿望在发芽', '轻轻碰了一下心事'],
  flowerbed: ['花瓣上停着今天的风', '这里藏着一整个季节'],
  rug:       ['软软的小地毯，踩上去暖乎乎的', '小地毯铺好，脚底都是软的']
};
// 家具使用痕（round 50）：物件摸久了有熟悉的小痕迹。两条通道，都不进进度/成就/分享。
// 通道 A：杂货铺列表里已拥有件下方一行静态「用着的痕迹」文案（每款 1 句，纯装饰、零状态）。
var DECO_WEAR_LINES = {
  windchime: '铃舌磨圆了一点，声音更轻了',
  lamp:      '灯柱抱着一圈暖色',
  mailbox:   '门牙印印着信来的日子',
  swing:     '木藤被磨得亮亮的',
  cushion:   '坐出了一点软软的窝',
  birdhouse: '鸟窝口磨出一道浅浅的光',
  teapot:    '壶嘴磕了个小豁口',
  umbrella:  '伞柄被手心捂得温温的',
  calendar:  '翻卷了三个小角',
  lantern:   '提手缠了一圈细绳',
  plaque:    '木牌上的字摸得有点浅了',
  flowerbed: '土沿踩出一道小脚印',
  rug:       '中间毛绒被踩得更软了',
  stump:     '年轮又添了浅浅一圈',
  moss:      '边角被风梳得齐齐的',
  starjar:   '罐口磨出一小圈柔光',
  blossom:   '花枝折口结了疤',
  cicada:    '翅脉又薄透了一点',
  maple:     '叶柄被掐出了一道指甲印',
  snowman:   '纽扣眼被摩得发亮'
};
// 通道 B：同一物件累计被 tap ≥5 次后，tap 台词多一句「和主人熟了」的专属软话，
// 与 DECO_TAP_LINES 两句合成 3 句池（hash % 3）；<5 次时仍是原 2 句池逐字节不变。
// 纯文案升级，收益恒等（不加币/亲近/每日统计）。
var DECO_FAMILIAR_LINES = {
  windchime: '你一靠近，它就先叮了一下',
  lamp:      '夜再深，它都先替你亮着',
  mailbox:   '今天来的是你，它早等着啦',
  swing:     '你还没坐稳，它就开始晃',
  cushion:   '一坐下它就知道你想靠一会儿',
  birdhouse: '小鸟今天替它叫了你一声',
  teapot:    '水刚开，都替你想好了',
  umbrella:  '你一伸手它就先撑开了一半',
  calendar:  '今天的日子它早就替你记着',
  lantern:   '光一暗它就先替你暖过来',
  plaque:    '你的心愿它读了一遍又一遍',
  flowerbed: '今天的风它都先替你闻过了',
  rug:       '你一脱鞋它就软软地接住',
  stump:     '你坐下它就稳稳托住',
  moss:      '你摸过的地方都软软的',
  starjar:   '你一抬头它就先亮了一颗',
  blossom:   '你走过它就先落了一瓣',
  cicada:    '你一停步它就替你听一会儿',
  maple:     '你一伸手它就先红给你看',
  snowman:   '你一靠近它就先笑圆了脸'
};
function decoById(id) {
  for (var i = 0; i < DECOS.length; i++) if (DECOS[i].id === id) return DECOS[i];
  return null;
}
// ---------- 窗台小花园（round 45）----------
// 最多 2 只小陶盆摆在场景卡右下角窗台边，慢慢长（0 冒芽 → 2 长叶 → 4 花苞 → ≥5 开花）。
// 开花那天弹一张 milestone 卡（tipOnce 去重）；蔫了只换灰调样子，绝不扣状态、绝无倒计时。
var GARDEN_FLOWERS = [
  { k: 'pansy',   name: '三色堇', col: '#B98AC9', line: '三种颜色开在一只小盆里，漂亮吧' },
  { k: 'bell',    name: '风铃草', col: '#8FB6DE', line: '风一过，它就轻轻点了一下头' },
  { k: 'daisy',   name: '小雏菊', col: '#F6D98B', line: '最普通也最亮的一小朵，送你' }
];
var GARDEN_STAGES = ['冒芽了', '长出叶子', '结了花苞', '开花啦'];
function gardenFlower(k) {
  for (var i = 0; i < GARDEN_FLOWERS.length; i++) if (GARDEN_FLOWERS[i].k === k) return GARDEN_FLOWERS[i];
  return GARDEN_FLOWERS[0];
}
// k 是否为合法花种（gardenFlower 对未知 k 会兜底第一项，所以单独判）
function gardenFlowerK(k) {
  if (typeof k !== 'string' || !k) return false;
  for (var i = 0; i < GARDEN_FLOWERS.length; i++) if (GARDEN_FLOWERS[i].k === k) return true;
  return false;
}
// 成长档位：纯派生（种下日 + 相差天数），今天种 = 0 冒芽、隔天 1 长叶、第 3 天 2 花苞、第 5 天起 3 开花。
// 数学：floor((dayDiff + 1) / 2) 再 clamp 到 0..3 —— 慢慢来，一天只进一小步。
function gardenStage(g, td) {
  td = td || todayKey();
  if (!g || typeof g.day !== 'string' || !g.day) return 0;
  return clamp(Math.floor((dayDiff(g.day, td) + 1) / 2), 0, 3);
}
function ownedDecos() {
  if (!Array.isArray(state.decoOwned)) return [];
  var out = [];
  for (var i = 0; i < state.decoOwned.length; i++) if (decoById(state.decoOwned[i])) out.push(state.decoOwned[i]);
  return out;
}
function hasDeco(id) { return ownedDecos().indexOf(id) >= 0; }
// 一件摆放的小物件是否在 state.deco 里（新格式：{id,x,y,r}）
function decoEntryIndex(id) {
  if (!Array.isArray(state.deco)) return -1;
  for (var i = 0; i < state.deco.length; i++) {
    if (state.deco[i] && state.deco[i].id === id) return i;
  }
  return -1;
}
// 当前摆放（最多 4 件，未拥有自动剔除；返回 {id,x,y,r} 对象列表，坐标归一化 0~1）
// 兼容旧格式：若 state.deco 里仍有 string 元素，按默认位置兜底
function placedDecos() {
  if (!Array.isArray(state.deco)) state.deco = [];
  var owned = ownedDecos();
  var out = [];
  for (var i = 0; i < state.deco.length && out.length < DECO_MAX; i++) {
    var d = state.deco[i];
    var entry = null;
    if (typeof d === 'string' && d) entry = { id: d, x: 0.5, y: 0.5, r: 0 };
    else if (d && typeof d === 'object' && d.id) entry = { id: d.id, x: typeof d.x === 'number' ? d.x : 0.5, y: typeof d.y === 'number' ? d.y : 0.5, r: d.r || 0, gift: !!d.gift, by: d.by || '' };
    if (!entry) continue;
    if (!entry.gift && owned.indexOf(entry.id) < 0) continue; // gift 件无需拥有
    var dup = false;
    for (var j = 0; j < out.length; j++) if (out[j].id === entry.id) dup = true;
    if (dup) continue;
    out.push({ id: entry.id, x: clamp(entry.x, 0, 1), y: clamp(entry.y, 0, 1), r: ((entry.r % 360) + 360) % 360, gift: entry.gift, by: entry.by });
  }
  return out;
}
// 存档归一化：旧格式（['id1','id2']）迁移成 [{id,x,y,r}]，新格式补全字段
function normalizeDeco() {
  if (!Array.isArray(state.deco)) state.deco = [];
  var out = [];
  for (var i = 0; i < state.deco.length && out.length < DECO_MAX; i++) {
    var d = state.deco[i];
    if (typeof d === 'string' && d) {
      // 旧格式：给一个默认落位（错开摆开）
      out.push({ id: d, x: clamp(0.22 + (out.length % 2) * 0.56, 0, 1), y: 0.5, r: 0 });
    } else if (d && typeof d === 'object' && d.id) {
      var dup = false;
      for (var j = 0; j < out.length; j++) if (out[j].id === d.id) dup = true;
      if (dup) continue;
      var ne = {
        id: d.id,
        x: clamp(typeof d.x === 'number' ? d.x : 0.5, 0, 1),
        y: clamp(typeof d.y === 'number' ? d.y : 0.5, 0, 1),
        r: ((typeof d.r === 'number' ? d.r : 0) % 360 + 360) % 360
      };
      if (d.gift) { ne.gift = true; ne.by = String(d.by || '').slice(0, 10); }
      out.push(ne);
    }
  }
  state.deco = out;
}
function togglePlaceDeco(id) {
  if (!Array.isArray(state.deco)) state.deco = [];
  normalizeDeco();
  var idx = decoEntryIndex(id);
  if (idx >= 0) {
    // 已摆放件（含好友送的心意件 / 免费小地毯）都可以收起；gift 件不在 decoOwned，收起后无法再摆
    var removingGift = state.deco[idx] && state.deco[idx].gift;
    state.deco.splice(idx, 1);
    save();
    var rn = decoById(id);
    showToast(removingGift ? '已把这件心意收起来（送来的心意件无法再摆哦）' : '已把「' + (rn ? rn.name : '小地毯') + '」收起来');
    return;
  }
  if (!hasDeco(id)) { showToast('还没有这件小物件哦'); return; }
  if (state.deco.length >= DECO_MAX) { showToast('菇窝里最多摆 ' + DECO_MAX + ' 件，先收起一件吧'); return; }
  state.deco.push({ id: id, x: 0.5, y: 0.5, r: 0 });
  save();
  burst(187, 260, '#F5D98B', 10);
  showToast('「' + decoById(id).name + '」摆进菇窝啦');
}
// 拖动一件已摆放的小物件（归一化坐标，写回 state.deco 并保存）
function moveDeco(idx, x, y, persist) {
  if (!Array.isArray(state.deco) || !state.deco[idx] || typeof state.deco[idx] !== 'object') return;
  state.deco[idx].x = clamp(x, 0, 1);
  state.deco[idx].y = clamp(y, 0, 1);
  // 拖拽过程中每帧只改内存字段（persist=false）；松手时由调用方统一 save() 一次，避免高频写存储
  if (persist !== false) save();
}
// 旋转一件已摆放的小物件（每次 +90°）
function rotateDeco(idx, persist) {
  if (!Array.isArray(state.deco) || !state.deco[idx] || typeof state.deco[idx] !== 'object') return;
  state.deco[idx].r = (((state.deco[idx].r || 0) + 90) % 360 + 360) % 360;
  if (persist !== false) save();
}
function buyDeco(id) {
  var d = decoById(id);
  if (!d) return;
  if (d.nat) { showToast('这件要自然长出来，买不到哦'); return; }
  if (d.season !== undefined) { showToast('当季限定，点「领取」就好'); return; }
  if (hasDeco(id)) { showToast('已经拥有这件啦'); return; }
  if (d.dup) {
    var caps = dupCaps();
    if (!caps.length) { showToast('拆到重复款后，可以来这里折一件小物件'); return; }
    state.dups[caps[0]] = dupCount(caps[0]) - 1;
  } else {
    if (state.coins < d.price) { showToast('菇币还差一点点，陪小菇玩玩就能攒到'); return; }
    state.coins -= d.price;
  }
  if (!Array.isArray(state.decoOwned)) state.decoOwned = [];
  state.decoOwned.push(id);
  save();
  burst(187, 260, '#F5D98B', 12);
  showToast('「' + d.name + '」买好啦，摆进菇窝看看');
}
function openShopPanel() { closeOtherPanels(); ui.shopScroll = 0; normalizeDeco(); ui.panel = 'shop'; }

// ---------- 自然小物（round 32）----------
// 三件"自然长出来"的小物（stump/moss/starjar），买不了、换不了，条件达成自动出现 + 弹里程碑卡。
// nat 判定全部从现有 state 派生：days→相伴满 7 天、fog→起过雾的清晨、night→深夜打开过（life.owl）。
function natDecoReady(d) {
  if (!d || !d.nat) return false;
  if (d.nat === 'days') return daysTogether() >= 7;
  if (d.nat === 'fog') return !!(state.weatherSeen && state.weatherSeen.fog);
  if (d.nat === 'night') return !!(state.life && state.life.owl);
  return false;
}
// 自然小物的解锁条件短语（杂货铺未达成行展示）
function natDecoCondText(d) {
  if (d.nat === 'days') return '相伴满 7 天';
  if (d.nat === 'fog') return '起雾的清晨';
  if (d.nat === 'night') return '深夜打开过';
  return '';
}
// 检查自然小物解锁：条件达成且尚未拥有则自动加入 decoOwned + 弹里程碑卡（tipOnce 去重）。
// 在 dailyRefresh 翻新分支（天气采集块后）与 boot 后各调一次，幂等。
function checkNatDecos(td) {
  if (!Array.isArray(state.decoOwned)) state.decoOwned = [];
  var changed = false;
  for (var i = 0; i < DECOS.length; i++) {
    var d = DECOS[i];
    if (!d.nat) continue;
    if (hasDeco(d.id)) continue;
    if (!natDecoReady(d)) continue;
    if (!tipOnce('nat:' + d.id)) continue;
    state.decoOwned.push(d.id);
    changed = true;
    pushMoment(d.name + ' 来了', d.line, state.active || 'blue', 'milestone', { deco: d.id });
    playSfx('milestone');
    buzz('medium');
  }
  if (changed) save();
}

// ---------- 季节限定小物（round 38）----------
// 四件按季节免费领取的限定装饰（春樱花枝/夏蝉脱/秋枫一枝/小雪人），
// 买不了、换不了；当季来杂货铺点「领取」就好，过季显示"下个季节再来"的软提示。
// 季节纯由真实月份派生（3-5 春 / 6-8 夏 / 9-11 秋 / 12/1/2 冬），全设备一致、无随机。
function seasonOfMonth(mon) {
  if (mon >= 3 && mon <= 5) return 0;
  if (mon >= 6 && mon <= 8) return 1;
  if (mon >= 9 && mon <= 11) return 2;
  return 3;
}
// 当季判定：d.season 存在且与当前真实季节一致
function seasonDecoReady(d) {
  if (!d || d.season === undefined) return false;
  return seasonOfMonth(new Date().getMonth() + 1) === d.season;
}
// 过季文案：这件属于哪个季节（用于"过季了 · 下个X再来"的软提示）
function seasonDecoCondText(d) {
  if (!d || d.season === undefined) return '';
  if (d.season === 0) return '春天限定';
  if (d.season === 1) return '夏天限定';
  if (d.season === 2) return '秋天限定';
  return '冬天限定';
}
// 领取当季限定小物：过季拒 / 已拥有拒 / 当季免费领 + 弹里程碑卡（tipOnce 去重）
function claimSeasonDeco(id) {
  var d = decoById(id);
  if (!d || d.season === undefined) return;
  if (!seasonDecoReady(d)) { showToast('这件过季了，下个' + seasonDecoCondText(d).replace('限定', '') + '再来吧'); return; }
  if (hasDeco(id)) { showToast('已经有了哦'); return; }
  if (!Array.isArray(state.decoOwned)) state.decoOwned = [];
  state.decoOwned.push(id);
  save();
  playSfx('milestone');
  buzz('medium');
  burst(187, 260, '#F5D98B', 12);
  showToast(d.name + ' 收下了');
  if (tipOnce('season:' + id)) pushMoment(d.name + ' 来了', d.line, state.active || 'blue', 'milestone', { deco: id });
}

// ---------- 一键归位（round 32）----------
// 把当前摆放的小物按序重排成整齐一排：x = 0.10 + idx*0.26、y = 0.62、r = 0，保留 gift/by 字段。
function tidyDecos() {
  normalizeDeco();
  if (!Array.isArray(state.deco)) state.deco = [];
  for (var i = 0; i < state.deco.length && i < DECO_MAX; i++) {
    var e = state.deco[i];
    if (!e || typeof e !== 'object') continue;
    e.x = 0.10 + i * 0.26;
    e.y = 0.62;
    e.r = 0;
  }
  save();
  showToast('都放得整整齐齐');
  playSfx('tap');
  buzz('light');
}

// ---------- 布置主题（round 53）----------
// 已摆物件组合的启发式「主题」：命中 ≥2 件同主题的物件就在杂货铺预览区亮一个小胶囊。
// 纯软提示：无评分、无奖励、不进存档/称号/snapshot；只读 placedDecos，不写任何状态。
var DECO_THEMES = [
  { k: 'tea',    name: '小茶座', line: '坐下来喝一盏，慢慢聊',   ids: ['teapot', 'cushion', 'lamp'] },
  { k: 'cozy',   name: '暖窝角', line: '灯光软软的窝',           ids: ['cushion', 'lantern', 'rug'] },
  { k: 'garden', name: '小花园', line: '一小片自己的绿',         ids: ['flowerbed', 'moss', 'stump'] },
  { k: 'night',  name: '夜的角落', line: '夜里也亮着一小盏',      ids: ['lamp', 'starjar', 'lantern'] },
  { k: 'play',   name: '小乐园', line: '风也来玩了一会儿',        ids: ['swing', 'birdhouse', 'windchime'] },
  { k: 'mail',   name: '心事角', line: '把日子和心愿收好',       ids: ['mailbox', 'calendar', 'plaque'] }
];
// 返回命中的主题 {name, line}（≥2 件命中即中，多主题取表序优先）；没有返回 null。
function decoThemeName() {
  var placed = placedDecos();
  if (!placed || placed.length < 2) return null;
  for (var i = 0; i < DECO_THEMES.length; i++) {
    var th = DECO_THEMES[i];
    var hit = 0;
    for (var p = 0; p < placed.length; p++) {
      if (th.ids.indexOf(placed[p].id) >= 0) hit++;
    }
    if (hit >= 2) return { name: th.name, line: th.line };
  }
  return null;
}

// ---------- 跨年限定（12/26 ~ 1/3 时间窗口）----------
// 跨年倒计时：每天一句确定性寄语（12-26 ~ 01-01）
var NY_COUNTDOWN = [
  { md: '12-26', name: '离新年还有 5 天', line: '把今年的小愿望，慢慢攒到最后一周' },
  { md: '12-27', name: '离新年还有 4 天', line: '日历又薄了几页，慢日子走得很稳' },
  { md: '12-28', name: '离新年还有 3 天', line: '今天的风有年终的味道，软软的' },
  { md: '12-29', name: '离新年还有 2 天', line: '再慢慢过两天，就是新的一年啦' },
  { md: '12-30', name: '明天就是除夕夜', line: '把今年没说完的话，慢慢说给今晚听' },
  { md: '12-31', name: '跨年夜', line: '这一年慢慢走完啦，谢谢你陪小菇到最后' },
  { md: '01-01', name: '元旦', line: '新的一年，也慢慢来' }
];
// 新年愿望瓶：12-26 ~ 01-03 期间可写一句新年心愿，分享给朋友捞一捞
var NY_WISH_LINES = [
  '新的一年，想多陪陪小菇',
  '愿来年的风都很软',
  '把更多的慢日子收进口袋',
  '好好吃饭，好好发呆',
  '认识新的菇友，慢慢熟悉',
  '攒齐一整年的节气印记'
];
var NY_BLESS_LINES = [
  '新的一年也会慢慢好起来的',
  '愿你的菇窝暖暖的',
  '捞到了，把这份心意收下吧',
  '慢慢走，新年也会很温柔',
  '把今年的好心情带去明年'
];
// 判断今天是否在跨年窗口内（12-26 ~ 01-03）
function nyWindow() {
  var md = todayKey().slice(5);
  var m = parseInt(md.slice(0, 2), 10), d = parseInt(md.slice(3, 5), 10);
  // 12-26 ~ 12-31 或 01-01 ~ 01-03
  if (m === 12 && d >= 26) return true;
  if (m === 1 && d <= 3) return true;
  return false;
}
function nyCountdownOf(md) {
  if (!md) return null;
  for (var i = 0; i < NY_COUNTDOWN.length; i++) if (NY_COUNTDOWN[i].md === String(md).slice(-5)) return NY_COUNTDOWN[i];
  return null;
}
function nyCountdown(day) {
  var md = (day || todayKey()).slice(5);
  for (var i = 0; i < NY_COUNTDOWN.length; i++) if (NY_COUNTDOWN[i].md === md) return NY_COUNTDOWN[i];
  return null;
}
function nyWishOf() {
  return NY_WISH_LINES[hashStr('nywish|' + todayKey()) % NY_WISH_LINES.length];
}
function currentNyWish() {
  if (!state.nyWish || typeof state.nyWish !== 'object') return null;
  if (!nyWindow()) return null;
  return state.nyWish;
}
function openNyCountdownPanel() {
  if (!nyCountdown()) { showToast('跨年活动还没开始哦，12 月 26 日见'); return; }
  closeOtherPanels();
  ui.panel = 'nyCountdown';
}
function openNyWishPanel() {
  if (!nyWindow()) { showToast('新年愿望瓶 12 月 26 日开放哦'); return; }
  closeOtherPanels();
  ui.nyWishMsg = '';
  ui.panel = 'nyWish';
}
function sendNyWish() {
  if (!nyWindow()) { showToast('新年愿望瓶已结束啦'); return; }
  var msg = cleanText(ui.nyWishMsg, 24) || nyWishOf();
  if (!state.nyWish || state.nyWish.d !== todayKey()) state.nyWish = { d: todayKey(), msg: msg, picks: 0 };
  else state.nyWish.msg = msg;
  save();
  doShare('nyWish', { msg: msg, wid: newId('ny'), cap: state.active || 'blue' });
  closeOtherPanels();
  showToast('新年愿望瓶寄出去啦，等朋友来捞一捞');
}
function receiveNyWish(q) {
  if (!nyWindow()) { showToast('这份新年愿望来晚啦'); return; }
  var msg = cleanText(qVal(q, 'msg'), 24) || nyWishOf();
  var cap = capById(qVal(q, 'cap'));
  var wid = qVal(q, 'wid') || ('ny_' + msg);
  var picked = hasClaimedGift('nyPick:' + wid);
  closeOtherPanels();
  ui.incoming = { kind: 'nyWish', cap: cap.id, msg: msg, wid: wid, picked: picked };
  ui.tab = 'home';
  ui.panel = 'incoming';
  showToast(cap.name + ' 的主人寄来一个新年愿望瓶');
}
function pickNyBottle() {
  var inc = ui.incoming;
  if (!inc || inc.kind !== 'nyWish') return;
  if (inc.picked) { showToast('你已经帮 TA 捞过这个愿望啦'); return; }
  markClaimedGift('nyPick:' + inc.wid);
  inc.picked = true;
  // 寄回一句新年祝福
  var bless = pickOne(NY_BLESS_LINES, hashStr('nybless|' + inc.wid + '|' + todayKey()));
  doShare('nyBless', { msg: bless, wid: inc.wid, cap: state.active || 'blue' });
  burst(187, 240, '#F5D98B', 12);
  showToast('捞到啦 · 把一句新年祝福寄回去');
}
function receiveNyBless(q) {
  if (!nyWindow()) { showToast('这份新年祝福来晚啦'); return; }
  var msg = cleanText(qVal(q, 'msg'), 24) || pickOne(NY_BLESS_LINES);
  var cap = capById(qVal(q, 'cap'));
  var wid = qVal(q, 'wid') || ('nyb_' + msg);
  var isNew = !hasClaimedGift('nyBless:' + wid);
  if (isNew) markClaimedGift('nyBless:' + wid);
  if (isNew && state.nyWish && state.nyWish.d === todayKey()) {
    state.nyWish.picks = (state.nyWish.picks || 0) + 1;
    save();
  }
  closeOtherPanels();
  ui.incoming = { kind: 'nyBless', cap: cap.id, msg: msg, isNew: isNew };
  ui.tab = 'home';
  ui.panel = 'incoming';
  showToast(isNew ? cap.name + ' 的主人帮你捞到了愿望' : '这份祝福已经收过啦');
}

// 画已摆放的物件（叠在场景上；w/h 用于小图时缩放）
function drawDecoLayer(x, y, w, h, t) {
  var list = placedDecos();
  if (!list.length) return;
  var s = Math.max(0.5, Math.min(1.15, w / 343));
  for (var i = 0; i < list.length && i < DECO_MAX; i++) {
    var d = list[i];
    var dinfo = decoById(d.id);
    if (!dinfo && d.id !== 'rug') continue;
    // 归一化坐标 (0~1) 映射到场景框内，y 略压低贴地面感
    var dx = x + (0.08 + d.x * 0.84) * w;
    var dy = y + (0.3 + d.y * 0.6) * h + 18;
    ctx.save();
    ctx.translate(dx, dy);
    if (d.r) ctx.rotate(d.r * Math.PI / 180);
    if (!drawDecoNatItem(0, 0, s, d.id, t + i * 0.7) && !drawDecoSeasonItem(0, 0, s, d.id, t + i * 0.7)) drawDecoItem(0, 0, s, d.id, t + i * 0.7);
    if (d.gift) { // 好友送的心意件：角标 ♥ + 署名
      ctx.fillStyle = '#F0A6BE';
      ctx.beginPath(); ctx.arc(s * 12, -s * 30, s * 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold ' + (7 * s) + 'px ' + FONT;
      ctx.fillText('♥', s * 12 - s * 2.5, -s * 27.5); ctx.font = 'normal ' + FONT;
    }
    ctx.restore();
  }
}
// 小物件环境（round 30）：只在首页绘制期间挂上（钟点 / 主菇像素位置 / 场景卡宽），
// drawHome 画完置回 null。物件绘制据此反应；非首页调用方（分享卡 / 图鉴 / 杂货铺缩略图）
// 看到 null → 与历史版本逐字节一致。零分配：DECO_ENV 指向 _decoEnvCache 单对象复用。
var DECO_ENV = null;
var _decoEnvCache = { hour: 0, mx: 0, my: 0, w: 0 };
// 傍晚判定：当前时段进入日落及以后（slotIndex>=5）或真实钟点 ≥17
function decoEnvEvening() {
  return !!(DECO_ENV && (slotIndex(DECO_ENV.hour) >= 5 || DECO_ENV.hour >= 17));
}
function drawDecoItem(x, y, s, id, t) {
  ctx.save();
  if (id === 'windchime') {
    fillRR(x - 1.5 * s, y - 46 * s, 3 * s, 26 * s, 1.5 * s, '#B08A5E');
    // 风联动（round 30）：雨天/多云风大，摆幅 ×1.8（6→11）；晴/雾原样。仅首页启用。
    var wcSwing = 6 * s;
    if (DECO_ENV) {
      var wck = todayWeather().k;
      if (wck === 'rain' || wck === 'cloud') wcSwing = 11 * s;
    }
    for (var i = 0; i < 3; i++) {
      var ang = Math.sin(t * 1.6 + i * 1.9) * wcSwing;
      ctx.strokeStyle = '#B08A5E'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y - 20 * s); ctx.lineTo(x + ang, y - 4 * s); ctx.stroke();
      ctx.fillStyle = i % 2 ? '#F5D98B' : '#F2C7C0';
      ctx.beginPath(); ctx.arc(x + ang, y - 2 * s, 3 * s, 0, Math.PI * 2); ctx.fill();
    }
  } else if (id === 'lamp') {
    fillRR(x - 1.5 * s, y - 34 * s, 3 * s, 34 * s, 1.5 * s, '#8A7355');
    var lampEvening = decoEnvEvening();
    ctx.fillStyle = lampEvening ? '#FFD98A' : '#FFE9A8';
    ctx.beginPath(); ctx.arc(x, y - 38 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = lampEvening ? (0.3 + 0.12 * Math.sin(t * 2)) : (0.25 + 0.1 * Math.sin(t * 2));
    ctx.beginPath(); ctx.arc(x, y - 38 * s, lampEvening ? 18 * s : 13 * s, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    if (lampEvening) { // 傍晚亮灯（round 30）：两条短光晕线
      ctx.strokeStyle = '#FFD98A'; ctx.lineWidth = 1 * s;
      ctx.beginPath();
      ctx.moveTo(x - 20 * s, y - 34 * s); ctx.lineTo(x - 14 * s, y - 34 * s);
      ctx.moveTo(x + 14 * s, y - 34 * s); ctx.lineTo(x + 20 * s, y - 34 * s);
      ctx.stroke();
    }
  } else if (id === 'mailbox') {
    fillRR(x - 8 * s, y - 20 * s, 16 * s, 20 * s, 5 * s, '#E8A98F', '#C8836A', 1 * s);
    fillRR(x - 3 * s, y - 15 * s, 6 * s, 4 * s, 2 * s, '#FFF9EC');
    ctx.fillStyle = '#D26E66';
    ctx.beginPath(); ctx.moveTo(x - 9 * s, y - 20 * s); ctx.quadraticCurveTo(x, y - 30 * s, x + 9 * s, y - 20 * s); ctx.closePath(); ctx.fill();
    if (DECO_ENV && unreadLetters() > 0) { // 有未读信（round 30）：箱顶竖一面小红旗
      fillRR(x + 3 * s, y - 30 * s, 1.5 * s, 5 * s, 0.75 * s, '#8A7355');
      ctx.fillStyle = '#E8837A';
      ctx.beginPath(); ctx.moveTo(x + 4.5 * s, y - 30 * s); ctx.lineTo(x + 11 * s, y - 28 * s); ctx.lineTo(x + 4.5 * s, y - 26 * s); ctx.closePath(); ctx.fill();
    }
  } else if (id === 'swing') {
    ctx.strokeStyle = '#B08A5E'; ctx.lineWidth = 1.5 * s;
    ctx.beginPath(); ctx.moveTo(x - 18 * s, y - 50 * s); ctx.lineTo(x - 6 * s, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 18 * s, y - 50 * s); ctx.lineTo(x + 6 * s, y); ctx.stroke();
    var sw = Math.sin(t * 1.2) * 5 * s;
    fillRR(x - 10 * s + sw, y - 2 * s, 20 * s, 4 * s, 1.5 * s, '#D9B98E');
  } else if (id === 'cushion') {
    // 蒲团（round 30）：主菇走近（<55px）时轻微压扁 + 冒一颗小心心；仅首页（依赖 DECO_ENV 位置）
    var cuNear = false;
    if (DECO_ENV) {
      var ddx = (DECO_ENV.mx || 0) - x, ddy = (DECO_ENV.my || 0) - y;
      cuNear = (ddx * ddx + ddy * ddy) < 55 * 55;
    }
    if (cuNear) {
      fillRR(x - 12 * s, y - 7.5 * s, 24 * s, 8.5 * s, 4.5 * s, '#F2C7C0', '#DDA9A0', 1 * s);
      fillRR(x - 10 * s, y - 11.5 * s, 20 * s, 7 * s, 3.5 * s, '#F8DCD6');
      ctx.fillStyle = 'rgba(240,166,190,0.9)';
      ctx.beginPath();
      ctx.arc(x + 15 * s, y - 17 * s, 2.2 * s, 0, Math.PI * 2); ctx.fill();
    } else {
      fillRR(x - 12 * s, y - 9 * s, 24 * s, 10 * s, 5 * s, '#F2C7C0', '#DDA9A0', 1 * s);
      fillRR(x - 10 * s, y - 13 * s, 20 * s, 8 * s, 4 * s, '#F8DCD6');
    }
  } else if (id === 'birdhouse') {
    fillRR(x - 4 * s, y - 30 * s, 3 * s, 30 * s, 1.5 * s, '#8A7355');
    fillRR(x - 9 * s, y - 48 * s, 18 * s, 18 * s, 3 * s, '#E8C99B', '#C9A476', 1 * s);
    ctx.fillStyle = '#C9A476';
    ctx.beginPath(); ctx.moveTo(x - 11 * s, y - 48 * s); ctx.lineTo(x, y - 58 * s); ctx.lineTo(x + 11 * s, y - 48 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8A7355';
    ctx.beginPath(); ctx.arc(x, y - 39 * s, 3 * s, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'teapot') {
    fillRR(x - 10 * s, y - 14 * s, 20 * s, 14 * s, 6 * s, '#F3E3C4', '#D9C1A0', 1 * s);
    ctx.strokeStyle = '#D9C1A0'; ctx.lineWidth = 1.5 * s;
    ctx.beginPath(); ctx.arc(x + 12 * s, y - 8 * s, 5 * s, -1.2, 1.2); ctx.stroke();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#FFFFFF';
    // 晨间（round 30）：上午时段蒸汽 3 颗、升得更快；其余时段原样 2 颗。
    var tpN = 2, tpV = 6;
    if (DECO_ENV && (slotIndex(DECO_ENV.hour) === 0 || slotIndex(DECO_ENV.hour) === 1)) { tpN = 3; tpV = 9; }
    for (var k = 0; k < tpN; k++) {
      var py = y - 18 * s - k * 8 * s - ((t * tpV) % 8) * s;
      ctx.beginPath(); ctx.arc(x + Math.sin(t * 2 + k) * 3 * s, py, 2.5 * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (id === 'umbrella') {
    fillRR(x - 1 * s, y - 34 * s, 2 * s, 34 * s, 1 * s, '#B08A5E');
    ctx.fillStyle = '#E8837A';
    ctx.beginPath(); ctx.arc(x, y - 34 * s, 16 * s, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#D26E66'; ctx.lineWidth = 1 * s;
    ctx.beginPath(); ctx.moveTo(x, y - 34 * s); ctx.lineTo(x + 16 * s, y - 34 * s); ctx.stroke();
  } else if (id === 'calendar') {
    fillRR(x - 11 * s, y - 40 * s, 22 * s, 28 * s, 3 * s, '#FFF9EC', '#D9C1A0', 1 * s);
    fillRR(x - 11 * s, y - 40 * s, 22 * s, 8 * s, 3 * s, '#E8837A');
    text(todayKey().slice(8), x, y - 22 * s, 8 * s, C.ink, 'center', 'bold');
  } else if (id === 'lantern') {
    fillRR(x - 1 * s, y - 46 * s, 2 * s, 10 * s, 1 * s, '#B08A5E');
    ctx.fillStyle = '#F5A25B';
    ctx.beginPath(); ctx.ellipse(x, y - 28 * s, 9 * s, 12 * s, 0, 0, Math.PI * 2); ctx.fill();
    var lnEvening = decoEnvEvening();
    ctx.globalAlpha = lnEvening ? (0.3 + 0.14 * Math.sin(t * 3.2)) : (0.25 + 0.1 * Math.sin(t * 2.4));
    ctx.beginPath(); ctx.arc(x, y - 28 * s, lnEvening ? 22 * s : 16 * s, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    fillRR(x - 3 * s, y - 18 * s, 6 * s, 3 * s, 1 * s, '#E8837A');
  } else if (id === 'plaque') {
    fillRR(x - 13 * s, y - 34 * s, 26 * s, 26 * s, 4 * s, '#D9B98E', '#C9A476', 1 * s);
    text('愿', x, y - 20 * s, 11 * s, '#8A7355', 'center', 'bold');
  } else if (id === 'flowerbed') {
    fillRR(x - 15 * s, y - 8 * s, 30 * s, 9 * s, 4 * s, '#C9A476', '#B08A5E', 1 * s);
    if (!DECO_ENV) {
      // 非首页（分享卡/图鉴/杂货铺缩略图）：历史原样三朵花
      var cols = ['#E8837A', '#F5D98B', '#F2C7C0'];
      for (var fl = 0; fl < 3; fl++) {
        ctx.fillStyle = cols[fl];
        ctx.beginPath(); ctx.arc(x - 8 * s + fl * 8 * s, y - 11 * s - Math.sin(t * 1.5 + fl) * 1.5 * s, 3.5 * s, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      // 四季花坛（round 30）：按月份确定性换装，只看月份 + t 呼吸，不引入随机
      var fm = new Date().getMonth() + 1;
      if (fm >= 3 && fm <= 5) {
        // 春：5 朵盛开
        var fcols = ['#E8837A', '#F5D98B', '#F2C7C0', '#E8A98F', '#F0C9A0'];
        for (var fs = 0; fs < 5; fs++) {
          ctx.fillStyle = fcols[fs];
          ctx.beginPath(); ctx.arc(x - 12 * s + fs * 6 * s, y - 11 * s - Math.sin(t * 1.5 + fs) * 1.5 * s, 3.2 * s, 0, Math.PI * 2); ctx.fill();
        }
      } else if (fm >= 6 && fm <= 8) {
        // 夏：绿叶茂盛、只留一朵花
        ctx.fillStyle = '#7FAF86';
        for (var lg = 0; lg < 5; lg++) {
          ctx.beginPath(); ctx.ellipse(x - 12 * s + lg * 6 * s, y - 12 * s - Math.sin(t * 1.2 + lg) * 1 * s, 2.6 * s, 4 * s, 0.6 + lg * 0.2, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#F5D98B';
        ctx.beginPath(); ctx.arc(x + 2 * s, y - 13 * s, 3 * s, 0, Math.PI * 2); ctx.fill();
      } else if (fm >= 9 && fm <= 11) {
        // 秋：暖棕橘落叶点缀
        var lcols = ['#E8A26B', '#C97B4A', '#D9B98E'];
        for (var lf = 0; lf < 3; lf++) {
          ctx.fillStyle = lcols[lf];
          ctx.beginPath();
          ctx.moveTo(x - 9 * s + lf * 9 * s, y - 16 * s - Math.sin(t * 1.1 + lf) * 2 * s);
          ctx.quadraticCurveTo(x - 5 * s + lf * 9 * s, y - 9 * s, x - 9 * s + lf * 9 * s, y - 9 * s);
          ctx.quadraticCurveTo(x - 13 * s + lf * 9 * s, y - 9 * s, x - 9 * s + lf * 9 * s, y - 16 * s - Math.sin(t * 1.1 + lf) * 2 * s);
          ctx.fill();
        }
      } else {
        // 冬：只剩两颗小嫩芽
        ctx.strokeStyle = '#7FAF86'; ctx.lineWidth = 1.5 * s;
        ctx.beginPath(); ctx.moveTo(x - 6 * s, y - 8 * s); ctx.lineTo(x - 6 * s, y - 13 * s); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + 6 * s, y - 8 * s); ctx.lineTo(x + 6 * s, y - 12 * s); ctx.stroke();
        ctx.fillStyle = '#A0C89A';
        ctx.beginPath(); ctx.arc(x - 6 * s, y - 14 * s, 1.8 * s, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 6 * s, y - 13 * s, 1.8 * s, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else if (id === 'rug') {
    // 免费小地毯（round 18 心意件兜底，不在 DECOS 里、不能买）：椭圆绒垫 + 两道浅色环纹
    ctx.fillStyle = '#EADCC8';
    ctx.beginPath(); ctx.ellipse(x, y - 3 * s, 22 * s, 7 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#F8E9E1';
    ctx.beginPath(); ctx.ellipse(x, y - 4 * s, 17 * s, 4.6 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#F0C9A0'; ctx.lineWidth = 1.2 * s;
    ctx.beginPath(); ctx.ellipse(x, y - 4 * s, 11 * s, 2.8 * s, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y - 4 * s, 5 * s, 1.3 * s, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}
// 自然小物绘制（round 32）：只画 stump/moss/starjar 三件，未知 id 返回 false 走 drawDecoItem 兜底。
// 不改 drawDecoItem 内部（并行红线），由 drawDecoLayer/杂货铺缩略处分发调用。
function drawDecoNatItem(x, y, s, id, t) {
  if (id !== 'stump' && id !== 'moss' && id !== 'starjar') return false;
  ctx.save();
  if (id === 'stump') {
    // 矮圆台树桩：顶面 + 两圈年轮 + 顶上冒一颗小蘑菇嫩芽（随 t 轻微点头）
    fillRR(x - 9 * s, y - 12 * s, 18 * s, 12 * s, 3 * s, '#B08A5E', '#9A7448', 1 * s);
    ctx.fillStyle = '#C9A476';
    ctx.beginPath(); ctx.ellipse(x, y - 12 * s, 9 * s, 3.5 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#B08A5E'; ctx.lineWidth = 1 * s;
    ctx.beginPath(); ctx.ellipse(x, y - 12 * s, 5.5 * s, 2 * s, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y - 12 * s, 2.5 * s, 1 * s, 0, 0, Math.PI * 2); ctx.stroke();
    var nod = Math.sin(t * 1.3) * 1 * s;
    fillRR(x - 1 * s, y - 20 * s + nod, 2 * s, 8 * s, 1 * s, '#F3E3C4');
    ctx.fillStyle = '#F2C7C0';
    ctx.beginPath(); ctx.arc(x, y - 21 * s + nod, 3.2 * s, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#E8837A';
    ctx.beginPath(); ctx.arc(x - 1.2 * s, y - 22.5 * s + nod, 0.8 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 1.4 * s, y - 21.5 * s + nod, 0.6 * s, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'moss') {
    // 贴地绿绒斑：三枚重叠椭圆 + 两根小草叶（随 t 微摆）
    ctx.fillStyle = '#A6C99C';
    ctx.beginPath(); ctx.ellipse(x - 7 * s, y - 4 * s, 8 * s, 4.5 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 6 * s, y - 3 * s, 7 * s, 4 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8FC08A';
    ctx.beginPath(); ctx.ellipse(x, y - 5 * s, 6 * s, 3.5 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7AA86F'; ctx.lineWidth = 1 * s;
    var sway1 = Math.sin(t * 1.1) * 1.5 * s;
    var sway2 = Math.sin(t * 1.1 + 1.4) * 1.5 * s;
    ctx.beginPath(); ctx.moveTo(x - 4 * s, y - 6 * s); ctx.quadraticCurveTo(x - 4 * s + sway1, y - 13 * s, x - 3 * s + sway1, y - 15 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 3 * s, y - 6 * s); ctx.quadraticCurveTo(x + 3 * s + sway2, y - 12 * s, x + 4 * s + sway2, y - 14 * s); ctx.stroke();
  } else if (id === 'starjar') {
    // 玻璃罐：半透明白底 + 描边 + 罐里三颗小星星（一颗呼吸明暗）+ 罐口小木盖
    fillRR(x - 7 * s, y - 18 * s, 14 * s, 18 * s, 4 * s, 'rgba(255,253,249,0.75)', '#EADCC8', 1 * s);
    fillRR(x - 5.5 * s, y - 24 * s, 11 * s, 4 * s, 2 * s, '#C9A476', '#B08A5E', 0.5 * s);
    var twk = 0.55 + 0.4 * Math.sin(t * 2);
    ctx.fillStyle = '#F5D98B';
    text('★', x - 3.2 * s, y - 8 * s, 5 * s, C.ink, 'center', 'bold');
    ctx.globalAlpha = twk;
    text('★', x + 2.6 * s, y - 13 * s, 6 * s, C.ink, 'center', 'bold');
    ctx.globalAlpha = 1;
    text('★', x - 1 * s, y - 15.5 * s, 4 * s, C.ink, 'center', 'bold');
  }
  ctx.restore();
  return true;
}

// ---------- 季节限定小物绘制（round 38）----------
// 四件当季限定小物的独立绘制，不改 drawDecoItem/drawDecoNatItem 内部；
// 已知 id 画完返回 true，未知 id 返回 false（与 drawDecoNatItem 同契约）。
function drawDecoSeasonItem(x, y, s, id, t) {
  if (id !== 'blossom' && id !== 'cicada' && id !== 'maple' && id !== 'snowman') return false;
  ctx.save();
  if (id === 'blossom') {
    // 一根斜枝 + 几朵粉樱 + 一片随风飘落的花瓣（sin(t) 驱动）
    ctx.strokeStyle = '#9A7448'; ctx.lineWidth = 1.4 * s;
    ctx.beginPath(); ctx.moveTo(x - 10 * s, y - 4 * s); ctx.quadraticCurveTo(x, y - 14 * s, x + 11 * s, y - 20 * s); ctx.stroke();
    var pts = [[x - 6 * s, y - 8 * s], [x - 1 * s, y - 12 * s], [x + 5 * s, y - 15 * s], [x + 9 * s, y - 19 * s]];
    for (var i = 0; i < pts.length; i++) {
      ctx.fillStyle = '#F2C7C0';
      ctx.beginPath(); ctx.arc(pts[i][0], pts[i][1], 2.6 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#F8DDD8';
      ctx.beginPath(); ctx.arc(pts[i][0] - 0.8 * s, pts[i][1] - 0.8 * s, 1 * s, 0, Math.PI * 2); ctx.fill();
    }
    var fall = (Math.sin(t * 0.9) * 0.5 + 0.5);
    var px = x - 9 * s + fall * 18 * s;
    var py = y - 2 * s + fall * 6 * s;
    ctx.fillStyle = '#F2C7C0';
    ctx.beginPath(); ctx.ellipse(px, py, 2 * s, 1.1 * s, fall * Math.PI, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'cicada') {
    // 蝉脱：半透明椭圆身 + 翅膀轮廓 + 几只细腿，淡褐色
    ctx.fillStyle = 'rgba(196,170,130,0.5)';
    ctx.beginPath(); ctx.ellipse(x, y - 8 * s, 5 * s, 9 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#A88A5E'; ctx.lineWidth = 1 * s;
    ctx.beginPath(); ctx.ellipse(x, y - 8 * s, 5 * s, 9 * s, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x - 4 * s, y - 11 * s, 4 * s, 2 * s, -0.5, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x + 4 * s, y - 11 * s, 4 * s, 2 * s, 0.5, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#8A6A4A'; ctx.lineWidth = 0.8 * s;
    for (var j = 0; j < 3; j++) {
      var ly = y - 3 * s + j * 2 * s;
      ctx.beginPath(); ctx.moveTo(x - 4 * s, ly); ctx.lineTo(x - 7 * s, ly + 1.5 * s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 4 * s, ly); ctx.lineTo(x + 7 * s, ly + 1.5 * s); ctx.stroke();
    }
    ctx.fillStyle = '#5A4030';
    ctx.beginPath(); ctx.arc(x, y - 15 * s, 1.3 * s, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'maple') {
    // 一截短枝 + 一片五角红枫叶（随 t 轻微摇摆）
    var sway = Math.sin(t * 1.2) * 0.12;
    ctx.strokeStyle = '#8A6A4A'; ctx.lineWidth = 1.4 * s;
    ctx.beginPath(); ctx.moveTo(x, y + 6 * s); ctx.lineTo(x, y - 2 * s); ctx.stroke();
    ctx.save();
    ctx.translate(x, y - 8 * s);
    ctx.rotate(sway);
    ctx.fillStyle = '#D9533B';
    ctx.beginPath();
    for (var k = 0; k < 5; k++) {
      var a = (k / 5) * Math.PI * 2 - Math.PI / 2;
      var r = 7 * s;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      var a2 = a + Math.PI / 5;
      ctx.lineTo(Math.cos(a2) * r * 0.42, Math.sin(a2) * r * 0.42);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#A8392B'; ctx.lineWidth = 0.8 * s;
    ctx.stroke();
    ctx.strokeStyle = '#8A6A4A'; ctx.lineWidth = 1 * s;
    ctx.beginPath(); ctx.moveTo(0, 7 * s); ctx.lineTo(0, 10 * s); ctx.stroke();
    ctx.restore();
  } else if (id === 'snowman') {
    // 两个白圆 + 胡萝卜鼻 + 一条随风轻摆的围巾
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(x, y - 2 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 12 * s, 5 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#D8E0EA'; ctx.lineWidth = 0.8 * s;
    ctx.beginPath(); ctx.arc(x, y - 2 * s, 7 * s, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y - 12 * s, 5 * s, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#E8923C';
    ctx.beginPath(); ctx.moveTo(x, y - 13 * s); ctx.lineTo(x + 4 * s, y - 12 * s); ctx.lineTo(x, y - 11 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3A2A20';
    ctx.beginPath(); ctx.arc(x - 1.6 * s, y - 13 * s, 0.8 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 1.6 * s, y - 13 * s, 0.8 * s, 0, Math.PI * 2); ctx.fill();
    var scarfSway = Math.sin(t * 1.5) * 2 * s;
    ctx.fillStyle = '#C95A5A';
    fillRR(x - 5 * s, y - 6 * s, 10 * s, 3 * s, 1.5 * s, '#C95A5A', '#A84545', 0.5 * s);
    fillRR(x + 1 * s + scarfSway, y - 4 * s, 3 * s, 6 * s, 1 * s, '#C95A5A', '#A84545', 0.5 * s);
  }
  ctx.restore();
  return true;
}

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
// 日期加减（按本地日期）
function addDays(dayKey, n) {
  var p = String(dayKey || todayKey()).split('-');
  var d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10) + n);
  return todayKey(d);
}
function nextDay(dayKey) { return addDays(dayKey || todayKey(), 1); }
function dayDiff(fromKey, toKey) {
  try {
    var a = new Date(String(fromKey) + 'T00:00:00').getTime();
    var b = new Date(String(toKey) + 'T00:00:00').getTime();
    return Math.max(0, Math.round((b - a) / 86400000));
  } catch (e) { return 0; }
}
// 那年今日（round 28）快照流：每天翻新时把上一个打开日落一枚极小快照 {d,c,n}。
// pushSnap：非数组兜底、按 d 去重、升序、超 366 条丢最旧，返回新数组。
function pushSnap(list, row) {
  var out = Array.isArray(list) ? list.slice() : [];
  if (!row || typeof row.d !== 'string' || !row.d) return out;
  var keep = [];
  for (var i = 0; i < out.length; i++) {
    if (out[i] && out[i].d !== row.d) keep.push(out[i]);
  }
  keep.push({ d: row.d, c: typeof row.c === 'string' ? row.c : 'blue', n: (typeof row.n === 'number' && row.n >= 0) ? row.n : 0 });
  keep.sort(function (a, b) { return a.d < b.d ? -1 : (a.d > b.d ? 1 : 0); });
  if (keep.length > 366) keep = keep.slice(keep.length - 366);
  return keep;
}
function monthKey(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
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
// 今日日记：按 SLOTS 时段逐条生成它今天慢慢过完的小事，已发生的按当前小时解锁
function diaryEntries(day) {
  var d = day || todayKey();
  var td = todayKey();
  var hr = new Date().getHours();
  var past = d < td;
  var future = d > td;
  var out = [];
  for (var i = 0; i < SLOTS.length; i++) {
    var slot = SLOTS[i];
    var seed = hashStr(d + '|diary|' + i);
    var item = DIARY_POOL[seed % DIARY_POOL.length];
    out.push({
      idx: i, h: slot.h, name: slot.name, scene: slot.scene,
      title: item.title, line: item.line,
      done: past ? true : (future ? false : hr >= slot.h)
    });
  }
  return out;
}
function diaryLatest() {
  var es = diaryEntries(todayKey());
  for (var i = es.length - 1; i >= 0; i--) if (es[i].done) return es[i];
  return es[0];
}
function openDiaryPanel() { closeOtherPanels(); ui.diaryScroll = 0; ui.panel = 'diary'; }
function openMissedPanel() { closeOtherPanels(); ui.missedScroll = 0; ui.panel = 'missed'; }
// ---------- 生活流水册（round 27）----------
// 「把和它一起做过的小事，按天翻成一册」——纯派生、零新增存档字段。
// 从 state.dayMarks（70 天窗口，{c,e,n,a}）/ state.dailyStats（14 天窗口分量）/
// state.dailyAnswers / state.photos / state.letters 现有数据里推导出最近 12 天（含今天）。
// 同天同设备一致（天气走 weatherOf、事件走 hashStr(day+'|book|0')、日记走 hashStr(day+'|diary|0')、
// 时段场景走 hashStr(day+'|bookslot')）；不弹窗、不奖励菇币（收集随缘红线）。
function lifeBookRows() {
  var td = todayKey();
  var rows = [];
  for (var i = 0; i < 12; i++) {
    var day = addDays(td, -i);
    var mark = (state.dayMarks && state.dayMarks[day]) || null;
    var st = (state.dailyStats && state.dailyStats[day]) || null;
    var pets = st ? (st.pets || 0) : 0;
    var notes = st ? (st.notes || 0) : 0;
    var draws = st ? (st.draws || 0) : 0;
    var photoN = 0;
    if (Array.isArray(state.photos)) {
      for (var pi = 0; pi < state.photos.length; pi++) {
        if (state.photos[pi] && state.photos[pi].day === day) photoN++;
      }
    }
    var letterN = 0;
    if (Array.isArray(state.letters)) {
      for (var li = 0; li < state.letters.length; li++) {
        if (state.letters[li] && state.letters[li].d === day) letterN++;
      }
    }
    var ans = !!(state.dailyAnswers && state.dailyAnswers[day]);
    // 有互动 = 有 mark 且有 n，或当日 dailyStats 任意分量 >0，或答过题，或拍过照，或收/寄过信
    var interact = !!((mark && (mark.n || 0) > 0) || pets > 0 || notes > 0 || draws > 0 || ans || photoN > 0 || letterN > 0);
    var ev = LIFE_EVENTS[hashStr(day + '|book|0') % LIFE_EVENTS.length];
    var ditem = DIARY_POOL[hashStr(day + '|diary|0') % DIARY_POOL.length];
    var tm = termByMd(day.slice(5));
    var weather = weatherOf(day);
    rows.push({
      day: day, mark: mark, label: dayLabel(day), weather: weather,
      ev: ev, diary: ditem, termName: tm ? tm.name : null,
      pets: pets, notes: notes, draws: draws, photos: photoN, letters: letterN, answered: ans,
      state: i === 0 ? 'today' : (interact ? 'active' : 'quiet')
    });
  }
  return rows;
}
function openLifeBookPanel() { closeOtherPanels(); ui.lifeBookScroll = 0; ui.panel = 'lifeBook'; }
// ---------- 我们的日子（成长册汇总页）----------
// 把散落在各处的记忆册子收拢到一页：日记 / 流水册 / 时间线 / 那年今日 / 天气 / 错过的事 / 周报 / 手账 / 年报。
// 纯导航汇总，复用既有 open 函数，零新增存档字段。
var BOOK_ITEMS = [
  { icon: '记', title: '它的日记', desc: '这几天它在想什么', fn: openDiaryPanel },
  { icon: '册', title: '生活流水册', desc: '12 天的细碎小事', fn: openLifeBookPanel },
  { icon: '线', title: '关系时间线', desc: '第一次与里程碑', fn: openTimelinePanel },
  { icon: '忆', title: '那年今日', desc: '去年这天的回忆', fn: openLastYearPanel },
  { icon: '天', title: '天气收藏册', desc: '见过的晴雨雾雪', fn: openWeatherBookPanel },
  { icon: '缺', title: '你错过的事', desc: '没赶上的小瞬间', fn: openMissedPanel },
  { icon: '周', title: '本周周报', desc: '这一周怎么过的', fn: openReport },
  { icon: '账', title: '月度手账', desc: '拼成一页月记', fn: openMonthPoster },
  { icon: '年', title: '年度报告', desc: '一整年的总结', fn: openYearPoster }
];
function openGrowthBookPanel() { closeOtherPanels(); ui.growthScroll = 0; ui.panel = 'growthBook'; playSfx('tap'); buzz('light'); }
function drawGrowthBookPanel(t) {
  var items = BOOK_ITEMS;
  var cardH = Math.min(470, Math.max(360, H - navH - 96));
  var cardY = clamp(Math.round((H - cardH) / 2), 80, 108);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('我们的日子', '和它一起走过的细碎，都收在这里', cardY + 28);
  // 顶部阶段总览：当前阶段 / 天数 / 亲密度 / 距下一阶段，复用 companionStage 派生
  var ovH = 72;
  var stg = companionStage();
  var bond = bondInfo(state.petCount || 0);
  var ovY = cardY + 64;
  fillRR(40, ovY, 287, ovH, 14, '#FBEDE6', '#F0D9CF', 1);
  text(stg.name, 56, ovY + 26, 15, '#B06D5F', 'left', 'bold');
  if (bond && bond.name) text(bond.name, 56, ovY + 46, 10, C.ink2, 'left');
  text('第 ' + stg.days + ' 天', 312, ovY + 26, 12, C.ink, 'right', 'bold');
  text(stg.hasNext ? ('再陪 ' + stg.nextIn + ' 天') : '满一年啦', 312, ovY + 46, 10, C.ink2, 'right');
  var dot0 = 56;
  for (var di = 0; di < COMPANION_STAGES.length; di++) {
    ctx.fillStyle = di <= stg.idx ? C.pink : '#F0D9CF';
    ctx.beginPath(); ctx.arc(dot0 + di * 18, ovY + 62, 3, 0, Math.PI * 2); ctx.fill();
  }
  var top = cardY + 64 + ovH;
  var viewH = cardH - 64 - ovH - 52;
  var rowH = 58, contentH = items.length * rowH;
  ui.growthScroll = clamp(ui.growthScroll || 0, 0, Math.max(0, contentH - viewH));
  ctx.save();
  ctx.beginPath(); ctx.rect(24, top, 327, viewH); ctx.clip();
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    var ry = top + i * rowH - ui.growthScroll;
    if (ry + rowH < top - 2 || ry > top + viewH + 2) continue;
    fillRR(40, ry, 287, rowH - 10, 12, '#FBF4E8', '#EFE3C6', 1);
    fillRR(52, ry + 11, 32, 32, 9, C.pink);
    text(it.icon, 68, ry + 32, 12, '#FFFFFF', 'center', 'bold');
    text(it.title, 96, ry + 24, 11, C.ink, 'left', 'bold');
    text(fitText(it.desc, 200, 9), 96, ry + 40, 9, C.ink2, 'left');
    text('›', 310, ry + 32, 16, '#C4B8AA', 'center', 'bold');
    (function (fn) {
      addHot(40, ry, 287, rowH - 10, function () { fn(); });
    })(it.fn);
  }
  ctx.restore();
  if (contentH > viewH) {
    addHot(24, top, 327, viewH, function (x, y, sx, sy, moveY) {
      if (moveY) ui.growthScroll = clamp(ui.growthScroll - moveY, 0, contentH - viewH);
    });
  }
  drawButton(194, cardY + cardH - 46, 137, 30, '关闭', '#EFE4D6', C.ink, 11, function () { closeOtherPanels(); });
  drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); });
}
// 心情曲线（round 47）：12 天活跃度派生，供 drawLifeBookPanel 顶部曲线绘制 + 测试用。零新存档。
// activityOf = pets+notes+photos+draws（与 lifeBookRows 行数据同口径），state 直接复用行标记。
function lifeBookActivity() {
  var rows = lifeBookRows();
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    out.push({ day: r.day, total: (r.pets || 0) + (r.notes || 0) + (r.photos || 0) + (r.draws || 0), state: r.state });
  }
  return out;
}
// 关系时间线（round 47）：纯派生「第一次/里程碑」列表，从现有 state 读取，零新存档。
// 每项 {date, title, line, kind, cap}，按 date 升序，同日按下面插入顺序稳定排，上限 60 丢最旧。
function timelineEntries() {
  var td = todayKey();
  var activeCap = state.active || (state.owned[0] && state.owned[0].cap) || 'blue';
  var list = [];
  function add(date, title, line, kind, cap) {
    if (!date) return;
    list.push({ date: date, title: title || '', line: line || '', kind: kind || '', cap: cap || activeCap, _seq: list.length });
  }
  // 1. 相遇第一天
  var firstDay = state.firstDay || (state.owned[0] && state.owned[0].day) || td;
  add(firstDay, '相遇的第一天', '小菇来到了你的身边', 'meet', (state.owned[0] && state.owned[0].cap) || activeCap);
  // 2. 每一只相遇日（同日去重：同 date+title 只留一条）
  if (Array.isArray(state.owned)) {
    var seenOwn = {};
    for (var i = 0; i < state.owned.length; i++) {
      var o = state.owned[i];
      if (!o || !o.day || !o.cap) continue;
      var c = capById(o.cap);
      var t = (c && c.name ? c.name : o.cap) + ' 来了';
      var key = o.day + '|' + t;
      if (seenOwn[key]) continue;
      seenOwn[key] = 1;
      add(o.day, t, (c && c.trait ? c.trait : '') + ' 的小菇', 'meet', o.cap);
    }
  }
  // 3. 第一次淋雨/起雾/多云/晴（weatherSeen 的 d 就是首次日期）
  if (state.weatherSeen && typeof state.weatherSeen === 'object') {
    for (var wk in state.weatherSeen) {
      if (!state.weatherSeen.hasOwnProperty(wk)) continue;
      var w = state.weatherSeen[wk];
      if (!w || typeof w.d !== 'string' || !w.d) continue;
      var wm = weatherById(wk);
      add(w.d, '第一次' + (wm ? wm.name : wk), wm ? wm.line : '', 'weather', activeCap);
    }
  }
  // 4. 点亮过的节气（termStamps 的 md）
  if (Array.isArray(state.termStamps)) {
    var seenTerm = {};
    for (var ti = 0; ti < state.termStamps.length; ti++) {
      var md = state.termStamps[ti];
      if (!md || seenTerm[md]) continue;
      seenTerm[md] = 1;
      var tm = termByMd(md);
      if (!tm) continue;
      add(todayKey().slice(0, 5) + md, tm.name, tm.line, 'term', activeCap);
    }
  }
  // 5. 挑战打卡里程碑（challengeDays 长度达 3/7/30 天档，加那一档一条；用 challengeDays 里第 N-1 个的日期）
  if (Array.isArray(state.challengeDays)) {
    var cl = state.challengeDays.length;
    var tiers = [3, 7, 30];
    for (var ci = 0; ci < tiers.length; ci++) {
      if (cl >= tiers[ci]) {
        var idx = tiers[ci] - 1;
        var d = state.challengeDays[idx];
        if (d) add(d, '连续挑战 ' + tiers[ci] + ' 天', '每天一件小事', 'challenge', activeCap);
      }
    }
  }
  // 6. 相伴满 7/30/100/365 天（达到档位的加一条，date = firstDay + N - 1）
  var days = daysTogether();
  var bondTiers = [7, 30, 100, 365];
  for (var bi = 0; bi < bondTiers.length; bi++) {
    if (days >= bondTiers[bi]) add(addDays(firstDay, bondTiers[bi] - 1), '相伴 ' + bondTiers[bi] + ' 天', '慢慢走了这么远', 'bond', activeCap);
  }
  // 升序排序；同 date 按 _seq 稳定排（保留上面插入顺序）
  list.sort(function (a, b) {
    if (a.date < b.date) return -1;
    if (a.date > b.date) return 1;
    return a._seq - b._seq;
  });
  // 同 date+title 再去重一次（防御）
  var dedup = [];
  var dk = {};
  for (var di = 0; di < list.length; di++) {
    var it = list[di];
    var k = it.date + '|' + it.title;
    if (dk[k]) continue;
    dk[k] = 1;
    dedup.push(it);
  }
  if (dedup.length > 60) dedup = dedup.slice(-60);
  return dedup;
}
function openTimelinePanel() { closeOtherPanels(); ui.timelineScroll = 0; ui.panel = 'timeline'; playSfx('tap'); buzz('light'); }
// 成长对比照（round 47）：扫 daySnaps 按 cap 分组，每组找相差 ≥30 天跨度最大的一对，最多 3 对按 gap 降序。零新存档。
function growthComparePairs(td) {
  var snaps = state.daySnaps;
  if (!Array.isArray(snaps) || snaps.length < 2) return [];
  var groups = {};
  for (var i = 0; i < snaps.length; i++) {
    var s = snaps[i];
    if (!s || typeof s.d !== 'string' || !s.d || typeof s.c !== 'string' || !s.c) continue;
    if (!groups[s.c]) groups[s.c] = [];
    groups[s.c].push(s);
  }
  var pairs = [];
  for (var cap in groups) {
    if (!groups.hasOwnProperty(cap)) continue;
    var arr = groups[cap];
    if (arr.length < 2) continue;
    // 取跨度最大的一对（最早 vs 最晚）
    var a = arr[0], b = arr[0];
    for (var x = 0; x < arr.length; x++) {
      for (var y = x + 1; y < arr.length; y++) {
        var g = dayDiff(arr[x].d, arr[y].d);
        if (g < 0) g = -g;
        if (g >= 30) {
          var gb = dayDiff(a.d, b.d);
          if (gb < 0) gb = -gb;
          if (g > gb) { a = arr[x]; b = arr[y]; }
        }
      }
    }
    var gap = dayDiff(a.d, b.d);
    if (gap < 0) gap = -gap;
    if (gap >= 30) {
      // from = 早的, to = 晚的
      var fromS = a, toS = b;
      if (a.d > b.d) { fromS = b; toS = a; }
      pairs.push({ cap: cap, from: fromS, to: toS, gap: gap });
    }
  }
  pairs.sort(function (p, q) { return q.gap - p.gap; });
  return pairs.slice(0, 3);
}
// 日期标签：12月24日 · 周四
function dayLabel(dayKey) {
  var p = String(dayKey || todayKey()).split('-');
  var m = parseInt(p[1], 10) || 1, d = parseInt(p[2], 10) || 1;
  var dt = new Date(parseInt(p[0], 10) || 2000, m - 1, d);
  return m + '月' + d + '日 · ' + weekName(dt);
}
// ---------- 待机行为树 + 情绪状态机 ----------
function idleActByKey(k) {
  for (var i = 0; i < IDLE_ACTS.length; i++) if (IDLE_ACTS[i].k === k) return IDLE_ACTS[i];
  return null;
}
function idlePoolFor(si, moodKey) {
  var pref = IDLE_MOOD_PREF[moodKey] || [];
  var pool = [];
  // 行为树：时段池里情绪偏好的动作排在前面，其余时段动作补在后面
  for (var i = 0; i < pref.length; i++) {
    var a = idleActByKey(pref[i]);
    if (a && a.slots.indexOf(si) >= 0 && pool.indexOf(a) < 0) pool.push(a);
  }
  for (var j = 0; j < IDLE_ACTS.length; j++) {
    if (IDLE_ACTS[j].slots.indexOf(si) >= 0 && pool.indexOf(IDLE_ACTS[j]) < 0) pool.push(IDLE_ACTS[j]);
  }
  if (!pool.length) {
    for (var k = 0; k < pref.length; k++) {
      var b = idleActByKey(pref[k]);
      if (b && pool.indexOf(b) < 0) pool.push(b);
    }
  }
  if (!pool.length) pool = IDLE_ACTS.slice();
  return pool;
}
function idlePrefFor(si, moodKey) {
  var pref = IDLE_MOOD_PREF[moodKey] || [];
  var out = [];
  for (var i = 0; i < pref.length; i++) {
    var a = idleActByKey(pref[i]);
    if (a && a.slots.indexOf(si) >= 0 && out.indexOf(a) < 0) out.push(a);
  }
  return out;
}
// 按下当日种子 + 时段 + 情绪从行为池里挑一个待机小动作；sec 每 IDLE_PERIOD 秒前进一步
// 偶数拍优先做情绪偏好的事，奇数拍从整个时段池里挑，保证既有情绪感又有变化
function idleActAt(si, moodKey, sec) {
  var pool = idlePoolFor(si, moodKey);
  var pref = idlePrefFor(si, moodKey);
  var step = Math.floor((sec || 0) / IDLE_PERIOD);
  var arr = (step % 2 === 1 || !pref.length) ? pool : pref;
  if (!arr.length) return IDLE_ACTS[0];
  var base = hashStr(todayKey() + '|idle|' + si + '|' + (moodKey || 'calm'));
  return arr[(base + Math.floor(step / 2)) % arr.length];
}
// 情绪状态机：在时段底色上叠加今天发生过的事，决定它此刻的表情和心情
// 优先级：刚被摸（短暂）→ 时段困意 → 来客 → 多日没见的想念 → 已答一问 → 今天陪玩够 → 时段本色
function liveMood(si, skipTransient) {
  var slot = SLOTS[si] || SLOTS[0];
  var td = todayKey();
  if (!skipTransient && typeof ui !== 'undefined' && ui && ui.petGlow > 0) return { key: 'happy', label: '开心', face: 'happy', why: '刚刚被摸了摸头，帽尖还在轻轻晃', ev: true };
  if (slot.mKey === 'sleepy') return { key: 'sleepy', label: slot.mood, face: 'sleepy', why: slot.act };
  if (currentGuest()) return { key: 'happy', label: '好客', face: 'happy', why: '今天有朋友来串门，它开心地团团转', ev: true };
  if (state.missedDay === td && (state.missedGap || 0) > 0) {
    var aw = (state.awaitNote && !state.awaitNote.read && state.awaitNote.d === td && state.awaitNote.mini) ? state.awaitNote.mini : '好几天没见啦，它一直竖着耳朵等你的脚步声';
    return { key: 'miss', label: '想你', face: 'miss', why: aw, ev: true };
  }
  if (state.dailyAnswers && state.dailyAnswers[td]) return { key: 'happy', label: '满足', face: 'happy', why: '今天想说的话，已经被好好收进帽子里了', ev: true };
  var st = (state.dailyStats && state.dailyStats[td]) || {};
  if ((st.pets || 0) >= 3) {
    // 连续摸了好几天的玩家，why 文案加强为连续陪伴专属句（key 仍是 happy，只换 why）
    var sd = (typeof state.petStreakDays === 'number') ? state.petStreakDays : 0;
    return { key: 'happy', label: '开心', face: 'happy',
      why: sd >= 3 ? STREAK_LINES[hashStr('happy|' + td + '|' + sd) % STREAK_LINES.length] : '今天被好好陪过了，脚步都是轻的', ev: true };
  }
  var face = slot.mKey || 'calm';
  return { key: face, label: slot.mood, face: face, why: slot.act };
}
// ---------- 当下情绪气泡：触发判定（round 24） ----------
// 安静时每隔 BUBBLE_INTERVAL 秒按确定性哈希冒一个气泡；手势冻结期不冒。
// 同一天同一时段同一拍（Math.floor(t/BUBBLE_INTERVAL)）同设备一致冒或不冒，避免每开乱跳。
// 强烈情绪事件（想你 / 好客）期间不冒——台词条已替它说话；满足/开心等软情绪仍可以冒。
function moodBubbleDue(t, si) {
  if (ui.lifted || ui.liftDrop || ui.holding || (ui.hugGlow > 0) || (ui.petGlow > 0)) return false;
  var ms = liveMood(si, true);
  // 强烈情绪事件让位给台词条：「想你」和「好客」期间不冒（其余 ev 软情绪照常）
  if (ms.ev && (ms.key === 'miss' || ms.label === '好客')) return false;
  var beat = Math.floor(t / BUBBLE_INTERVAL);
  var h = hashStr(todayKey() + '|bubble|' + si + '|' + beat);
  // 一拍内约 1/2 概率冒（哈希末位 < 2/4），保证不每拍都冒、又不至于太稀
  return (h % 4) < 2;
}
// 选一句气泡文案：按 mood key 从 MOOD_BUBBLE_LINES 池里确定性挑（同天同时段同次序一致）
function moodBubbleLine(si, key) {
  var pool = MOOD_BUBBLE_LINES[key] || MOOD_BUBBLE_LINES.idle;
  var beat = Math.floor(anim.t / BUBBLE_INTERVAL);
  return pool[hashStr(todayKey() + '|bubbleline|' + si + '|' + key + '|' + beat) % pool.length];
}
// 夜梦泡（round 49）：夜时段 si>=6 才冒；40 秒一拍、拍内 1/3 概率，同拍一致（纯派生不进存档）。
function dreamBubbleDue(td, si, t) {
  if (si < 6) return false;
  return hashStr('dream|' + td + '|' + si + '|' + Math.floor(t / DREAM_BUBBLE_INTERVAL)) % 3 === 0;
}
// 梦泡选句：同拍确定性（与 dreamBubbleDue 同一拍窗），永远落在 DREAM_BUBBLE_LINES 池内
function dreamBubbleLine(td, t) {
  return DREAM_BUBBLE_LINES[hashStr('dreamline|' + td + '|' + Math.floor(t / DREAM_BUBBLE_INTERVAL)) % DREAM_BUBBLE_LINES.length];
}
// 点气泡接话：按 mood key 从 MOOD_BUBBLE_RESPOND 确定性挑一句 toast，轻摸反馈 + 清气泡
function respondBubble() {
  var b = ui.moodBubble;
  if (!b) return;
  var pool = MOOD_BUBBLE_RESPOND[b.key] || MOOD_BUBBLE_RESPOND.idle;
  var pc = (state && state.petCount) || 0;
  var line = pool[hashStr('bubbleRespond|' + todayKey() + '|' + b.key + '|' + pc) % pool.length];
  showToast(line);
  ui.petGlow = 2.0;
  var bx = b.x, by = b.y;
  burst(bx, by - 6, '#F5D98B', 8);
  playSfx('tap');
  buzz('light');
  ui.moodBubble = null;
}
// 离开期见闻补录：把没打开的那些天里小菇自己过的小事收成一张「你错过的事」
function missedDigest(fromDay, todayDay) {
  var td = todayDay || todayKey();
  if (!fromDay || !/^\d{4}-\d{2}-\d{2}$/.test(String(fromDay))) return null;
  var gap = dayDiff(fromDay, td) - 1;
  if (gap <= 0) return null;
  var shown = Math.min(7, gap);
  var days = [];
  for (var k = 0; k < shown; k++) {
    var d = addDays(td, -(k + 1));
    var es = diaryEntries(d);
    var p1 = hashStr(d + '|miss1') % 3;
    var p2 = 3 + hashStr(d + '|miss2') % 3;
    var p3 = 6 + hashStr(d + '|miss3') % 2;
    days.push({ day: d, label: dayLabel(d), term: termFor(d), picks: [es[p1], es[p2], es[p3]] });
  }
  return { from: fromDay, to: td, missed: gap, shown: shown, days: days };
}
// 多次离开的补录合并：按天去重，保留最近 7 天
function mergeMissedDigest(oldD, newD) {
  if (!newD) return oldD || null;
  if (!oldD) return newD;
  var byDay = {};
  var all = [];
  var arrs = [oldD.days || [], newD.days || []];
  for (var a = 0; a < arrs.length; a++) {
    for (var i = 0; i < arrs[a].length; i++) {
      var item = arrs[a][i];
      if (item && item.day && !byDay[item.day]) { byDay[item.day] = item; all.push(item); }
    }
  }
  all.sort(function (x, y) { return x.day < y.day ? 1 : (x.day > y.day ? -1 : 0); });
  if (all.length > 7) all = all.slice(0, 7);
  var fromKey = (oldD.from && oldD.from < newD.from) ? oldD.from : newD.from;
  return {
    from: fromKey, to: newD.to,
    missed: (oldD.missed || 0) + (newD.missed || 0),
    shown: all.length, days: all
  };
}
function haveMissed() {
  return !!(state.pendingMissed && state.pendingMissed.days && state.pendingMissed.days.length);
}
function dismissMissed() {
  state.pendingMissed = null;
  state.missedDay = '';
  state.missedGap = 0;
  save();
  closeOtherPanels();
}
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
  var days = daysTogether();
  var o = { grow: bondLevelIdx(state.petCount || 0), scarf: days >= 7, bow: (state.streak || 0) >= 3,
    growth: capGrowthTier(days), season: seasonOfMonth(new Date().getMonth() + 1) };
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
  ui.sunsetIncoming = null;
  ui.raiseIncoming = null;
}
function openShareSheet() { closeOtherPanels(); ui.shareScroll = 0; ui.panel = 'share'; }
// 分享友好化（round 46）：首页「晒这一刻」轻入口——直接 doShare('moment')，不弹层不进网格。
// extra 带上今天能晒的内容（cap/事件/答题/节气），doShare 内部对 shareAppMessage 不可用已 toast 兜底。
function shareThisMoment() {
  closeOtherPanels();
  var td = todayKey();
  var extra = { cap: state.active || 'blue', d: td, e: todayEventIdx() };
  var ans = (state.dailyAnswers && state.dailyAnswers[td]) || '';
  if (ans) extra.a = cleanText(ans, 24);
  var tm = termFor();
  if (tm) extra.md = tm.md;
  doShare('moment', extra);
}
// 晒一晒「今日推荐」（round 46）：确定性挑今天最值得晒的 1~2 项，放在 39 项网格之上。
// 按今天的状态优先级命中即取，最多 2 个不重复；全无则 fallback 一个「晒这一刻」。每项 {label,icon,fn} 与 opts 同构。
function shareTodayPicks() {
  var td = todayKey();
  var picks = [];
  // 1. bond 当天刚到 8 的倍数 → 亲近升级
  if (state.petCount > 0 && state.petCount % 8 === 0) {
    picks.push({ label: '✦ 亲近升级', icon: '升', fn: function () { ui.shareScroll = 0; closeOtherPanels(); doShare('daily'); } });
  }
  // 2. 今天答过题 → 今日一问
  var ans = (state.dailyAnswers && state.dailyAnswers[td]) || '';
  if (ans) {
    picks.push({ label: '今日一问', icon: '问', fn: function () { ui.shareScroll = 0; closeOtherPanels(); doShare('answer', { a: ans }); } });
  }
  // 3. 今天有节气 → 节气卡
  var tm = termFor();
  if (tm && picks.length < 2) {
    picks.push({ label: '节气卡', icon: '节', fn: function () { ui.shareScroll = 0; closeOtherPanels(); openTermCard(); } });
  }
  // 4. 今天有花开了（R45 garden stage===3）
  if (picks.length < 2 && Array.isArray(state.garden)) {
    var bloomed = false;
    for (var gi = 0; gi < state.garden.length; gi++) {
      if (state.garden[gi] && gardenStage(state.garden[gi], td) >= 3) { bloomed = true; break; }
    }
    if (bloomed) picks.push({ label: '✿ 花开啦', icon: '花', fn: function () { ui.shareScroll = 0; closeOtherPanels(); doShare('daily'); } });
  }
  // 5. 今天完成今日挑战
  if (picks.length < 2 && challengeDoneToday()) {
    picks.push({ label: '今日挑战', icon: '挑', fn: function () { ui.shareScroll = 0; closeOtherPanels(); openChallengePanel(); } });
  }
  // 6. fallback：晒这一刻
  if (!picks.length) {
    picks.push({ label: '晒这一刻', icon: '晒', fn: function () { ui.shareScroll = 0; closeOtherPanels(); shareThisMoment(); } });
  }
  return picks.slice(0, 2);
}
function openReport() { closeOtherPanels(); ui.panel = 'report'; }
function openAnswer() {
  var ans = (state.dailyAnswers && state.dailyAnswers[todayKey()]) || '';
  askText('今日一问 · ' + dailyQuestion(), '写一句你的回答', function (text) {
    if (!state.dailyAnswers || typeof state.dailyAnswers !== 'object') state.dailyAnswers = {};
    var td = todayKey();
    state.dailyAnswers[td] = cleanText(text, 24);
    bumpStat('answers');
    if (!state.dayMarks || typeof state.dayMarks !== 'object') state.dayMarks = {};
    if (!state.dayMarks[td]) state.dayMarks[td] = { c: state.active || 'blue', e: todayEventIdx(), n: 0 };
    state.dayMarks[td].a = 1;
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
  // 串门叼小礼（round 49）：当天同款确定性 1/3 概率，且只有「新的一天的第一次串门卡」才结算，
  // 同日重开同一张卡（下面守门复制 prevGift）不重复发放；收益与 doGuestAct 对齐（+2 币 +1 visits），
  // 不叠好运不打折。小礼是本机收益，不进分享卡 query（发卡方无需知道）。
  var _vgiftHit = hashStr('vgift|' + day + '|' + cap.id) % 3 === 0;
  var _vgiftNewCard = !prev || prev.d !== day || prev.cap !== cap.id;
  var grantGift = _vgiftHit && _vgiftNewCard;
  var keepGift = prev && prev.d === day && prev.cap === cap.id && prev.gift ? true : false;
  state.guest = { cap: cap.id, d: day, msg: cleanText(msg, 40), prop: prop, newProp: newProp, acts: keepActs, returned: keepReturned, gift: grantGift || keepGift };
  if (grantGift) {
    state.coins += 2;
    bumpStat('visits');
  }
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
    playSfx('coin');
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
  if (!state.life || typeof state.life !== 'object') state.life = { wishes: 0, sunset: 0, capsules: 0, owl: false };
  state.life.letters = (state.life.letters || 0) + 1;
  syncTitles();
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
  if (!state.life || typeof state.life !== 'object') state.life = { wishes: 0, sunset: 0, capsules: 0, owl: false };
  state.life.wishes = (state.life.wishes || 0) + 1;
  bumpStat('wishes');
  syncTitles();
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

// ---------- 今日同款挑战 ----------
function challengeById(id) {
  for (var i = 0; i < CHALLENGES.length; i++) if (CHALLENGES[i].id === id) return CHALLENGES[i];
  return null;
}
function todayChallenge(day) {
  return CHALLENGES[hashStr('challenge|' + (day || todayKey())) % CHALLENGES.length];
}
function challengeDoneOn(day) {
  return Array.isArray(state.challengeDays) && state.challengeDays.indexOf(day) >= 0;
}
function challengeDoneToday() { return challengeDoneOn(todayKey()); }
function challengeStreak(day) {
  var d = day || todayKey(), n = 0, guard = 0;
  while (guard < 90 && challengeDoneOn(d)) { n++; d = addDays(d, -1); guard++; }
  return n;
}
function doChallenge() {
  var td = todayKey();
  if (challengeDoneToday()) { showToast('今天已经打卡啦，明天再来'); return false; }
  if (!Array.isArray(state.challengeDays)) state.challengeDays = [];
  state.challengeDays.push(td);
  if (state.challengeDays.length > 120) state.challengeDays = state.challengeDays.slice(-120);
  if (!state.challengeCount || typeof state.challengeCount !== 'object') state.challengeCount = { d: '', n: 0 };
  if (state.challengeCount.d !== td) state.challengeCount = { d: td, n: 0 };
  state.challengeCount.n = (state.challengeCount.n || 0) + 1;
  var first = tipOnce('challenge:' + td);
  if (first) state.coins += 5;
  bumpStat('challenges');
  var st = challengeStreak(td);
  if (st >= 7 && tipOnce('challenge7:' + td)) {
    state.coins += 15;
    pushMoment('连续 ' + st + ' 天完成今日挑战', '每天一件小事，慢日子在悄悄发光', state.active || 'blue', 'daily', {});
  }
  syncTitles();
  save();
  burst(187, 260, '#F5D98B', 12);
  showToast(first ? '今日挑战打卡成功 · +5 菇币' : '今日挑战打卡成功');
  return true;
}
function openChallengePanel() { closeOtherPanels(); ui.panel = 'challenge'; }
function shareChallenge() {
  var ch = todayChallenge();
  doShare('challenge', { ch: ch.id, cap: state.active || 'blue' });
  showToast('把今日挑战分享给朋友，一起打卡吧');
}
function receiveChallenge(q) {
  var ch = challengeById(qVal(q, 'ch')) || todayChallenge();
  var cap = capById(qVal(q, 'cap'));
  var d = qVal(q, 'd') || todayKey();
  closeOtherPanels();
  ui.incoming = {
    kind: 'challenge', cap: cap.id, ch: ch.id, d: d,
    doneToday: challengeDoneToday(), sameDay: d === todayKey()
  };
  ui.tab = 'home';
  ui.panel = 'incoming';
  showToast(cap.name + ' 的主人发来今日挑战');
}
function acceptIncomingChallenge() {
  var inc = ui.incoming;
  if (!inc || inc.kind !== 'challenge') return;
  if (!inc.doneToday) {
    markClaimedGift('ch:' + inc.d + '_' + inc.ch);
    doChallenge();
    inc.doneToday = challengeDoneToday();
  } else {
    showToast('今天已经打卡啦');
  }
}

// ---------- 盲盒许愿 · 好友借好运 ----------
function currentLucky() {
  if (!state.lucky || typeof state.lucky !== 'object') return null;
  if (state.lucky.d !== todayKey()) return null;
  if (!isValidCap(state.lucky.cap)) return null;
  return state.lucky;
}
function openLuckyPanel() {
  closeOtherPanels();
  var lk = currentLucky();
  ui.luckyPick = lk ? lk.cap : (isValidCap(ui.luckyPick) ? ui.luckyPick : (state.active || 'blue'));
  ui.panel = 'lucky';
}
function setLucky(capId) {
  if (!isValidCap(capId)) return;
  var cur = currentLucky();
  if (cur && cur.cap !== capId) { showToast('今天已经许过愿啦，明天再换一只吧'); return; }
  if (cur) { ui.luckyPick = capId; return; }
  state.lucky = { d: todayKey(), cap: capId, lent: 0 };
  ui.luckyPick = capId;
  save();
  burst(187, 260, '#F5D98B', 10);
  showToast('许愿成功 · 今天更容易遇见「' + capById(capId).name + '」');
}
function sendLucky() {
  var lk = currentLucky();
  if (!lk) { showToast('先选一只想要的小菇许愿吧'); return; }
  doShare('lucky', { wcap: lk.cap, d: lk.d, wid: newId('lk'), cap: state.active || 'blue' });
  showToast('好运卡寄出去啦，朋友点一下就能借你好运');
}
function receiveLucky(q) {
  var wcap = capById(qVal(q, 'wcap'));
  var cap = capById(qVal(q, 'cap'));
  var d = qVal(q, 'd') || todayKey();
  var wid = qVal(q, 'wid') || ('lk_' + wcap.id + '_' + d);
  closeOtherPanels();
  ui.incoming = { kind: 'lucky', cap: cap.id, wcap: wcap.id, d: d, wid: wid, lent: hasClaimedGift('lk_lend:' + wid) };
  ui.tab = 'home';
  ui.panel = 'incoming';
  showToast(cap.name + ' 的主人想要「' + wcap.name + '」，借 TA 一点好运吧');
}
function lendLuck() {
  var inc = ui.incoming;
  if (!inc || inc.kind !== 'lucky') return;
  if (inc.lent) { showToast('已经借过好运啦'); return; }
  markClaimedGift('lk_lend:' + inc.wid);
  inc.lent = true;
  doShare('luckBack', { wcap: inc.wcap, cap: state.active || 'blue', d: inc.d, wid: inc.wid });
  showToast('把一点好运寄回去啦');
}
function receiveLuckBack(q) {
  var key = 'lk_back:' + (qVal(q, 'wid') || (qVal(q, 'cap') + '_' + (qVal(q, 'd') || todayKey())));
  var isNew = false;
  if (!hasClaimedGift(key)) {
    markClaimedGift(key);
    isNew = true;
    state.luck = Math.min(9, (state.luck || 0) + 1);
    if (state.lucky && state.lucky.d === todayKey()) state.lucky.lent = (state.lucky.lent || 0) + 1;
    save();
  }
  var cap = capById(qVal(q, 'cap'));
  var wcap = capById(qVal(q, 'wcap'));
  closeOtherPanels();
  ui.incoming = { kind: 'luckBack', cap: cap.id, wcap: wcap.id, d: qVal(q, 'd') || todayKey(), isNew: isNew, luck: state.luck || 0 };
  ui.tab = 'home';
  ui.panel = 'incoming';
  showToast(isNew ? cap.name + ' 的主人借了你一点好运' : '这份好运已经收过啦');
}

// ---------- 双人默契问答 ----------
function compatQuizPct(answers, picks) {
  var hit = 0;
  if (answers && picks) {
    for (var i = 0; i < COMPAT_QUIZ.length; i++) if (String(answers[i]) === String(picks[i])) hit++;
  }
  var map = [40, 60, 80, 100];
  return map[clamp(hit, 0, 3)];
}
function openCompatQuiz() {
  closeOtherPanels();
  ui.compatQ = { phase: 'mine', idx: 0, mine: [null, null, null], picks: [null, null, null], friendAns: null, fcap: '', pct: 0, scored: false };
  ui.panel = 'compatQuiz';
}
function compatQAnswer(opt) {
  var q = ui.compatQ;
  if (!q || (q.phase !== 'mine' && q.phase !== 'pick')) return;
  if (q.phase === 'mine') {
    q.mine[q.idx] = opt;
    q.idx++;
    if (q.idx >= COMPAT_QUIZ.length) { q.phase = 'ready'; q.idx = 0; save(); }
  } else {
    q.picks[q.idx] = opt;
    q.idx++;
    if (q.idx >= COMPAT_QUIZ.length) {
      q.phase = 'result';
      q.idx = 0;
      q.pct = compatQuizPct(q.friendAns, q.picks);
      if (!q.scored) {
        q.scored = true;
        if (tipOnce('compatQuiz:' + todayKey())) { state.coins += 5; burst(187, 260, '#F5D98B', 12); showToast('默契问答完成 · +5 菇币'); }
        else showToast('默契问答完成啦');
        save();
      }
    }
  }
}
function shareCompatQuiz() {
  var q = ui.compatQ;
  if (!q || q.phase !== 'ready') { showToast('先答完 3 个小问题吧'); return; }
  var ans = '';
  for (var i = 0; i < q.mine.length; i++) ans += String(q.mine[i] == null ? 0 : q.mine[i]);
  doShare('compatQuiz', { ans: ans, cap: state.active || 'blue', d: todayKey(), qid: newId('cq') });
  showToast('默契问答寄出去啦，看看朋友多懂你');
}
function receiveCompatQuiz(q) {
  var ansStr = qVal(q, 'ans');
  if (!ansStr || ansStr.length < COMPAT_QUIZ.length) { showToast('这张默契问答卡有点模糊'); return; }
  var arr = [];
  for (var i = 0; i < COMPAT_QUIZ.length; i++) {
    var v = parseInt(ansStr.charAt(i), 10);
    arr.push(isNaN(v) ? 0 : clamp(v, 0, COMPAT_QUIZ[i].opts.length - 1));
  }
  closeOtherPanels();
  ui.compatQ = { phase: 'pick', idx: 0, mine: [null, null, null], picks: [null, null, null], friendAns: arr, fcap: capById(qVal(q, 'cap')).id, pct: 0, scored: false };
  ui.tab = 'home';
  ui.panel = 'compatQuiz';
  showToast(capById(qVal(q, 'cap')).name + ' 的主人发来默契问答');
}
function shareCompatQuizResult() {
  var q = ui.compatQ;
  if (!q || q.phase !== 'result') return;
  doShare('compatQuizResult', { pct: q.pct, cap: state.active || 'blue', with: q.fcap || 'yellow', qid: newId('cqr') });
  showToast('把默契结果寄回去啦');
}
function receiveCompatQuizResult(q) {
  var pct = clamp(parseInt(qVal(q, 'pct'), 10) || 0, 0, 100);
  var cap = capById(qVal(q, 'cap'));
  closeOtherPanels();
  ui.incoming = { kind: 'compatQuizResult', cap: cap.id, pct: pct };
  ui.tab = 'home';
  ui.panel = 'incoming';
  showToast(cap.name + ' 的主人猜完了你的默契问答');
}

// ---------- 合照海报 ----------
function openCompatPoster(mineId, otherId) {
  closeOtherPanels();
  openPoster('compat');
  var m = isValidCap(mineId) ? mineId : (state.active || 'blue');
  var o = isValidCap(otherId) ? otherId : (CAPS[0] && CAPS[0].id) || 'blue';
  ui.poster.cap = m;
  ui.poster.other = o;
  ui.poster.pct = compatOf(m, o, todayKey());
  ui.panel = 'poster';
}

// ---------- 菇菇四格小剧场 ----------
function sceneNameById(id) {
  for (var i = 0; i < SCENES.length; i++) if (SCENES[i].id === id) return SCENES[i].name;
  return '小世界';
}
function buildComic(day, capId, forceEv, forceLine) {
  var d = day || todayKey();
  var cid = isValidCap(capId) ? capId : (state.active || 'blue');
  var cap = capById(cid);
  var evIdx = hashStr(d + '|comic') % LIFE_EVENTS.length;
  if (forceEv !== undefined && forceEv !== null && forceEv !== '') {
    var pi = parseInt(forceEv, 10);
    if (!isNaN(pi)) evIdx = ((pi % LIFE_EVENTS.length) + LIFE_EVENTS.length) % LIFE_EVENTS.length;
  }
  var ev = LIFE_EVENTS[evIdx];
  var slot = SLOTS[hashStr(d + '|comicslot') % SLOTS.length];
  var q = dailyQuestion(d);
  var l1 = forceLine ? cleanText(forceLine, 36) : (cap.name + '在' + sceneNameById(slot.scene) + '醒来');
  return {
    d: d, cap: cap.id, evIdx: evIdx, scene: slot.scene, q: q,
    lines: [l1, ev.title, '它想问你：' + q, '小菇记下这一格，慢慢过完一天'],
    friendNext: '', isFriend: false
  };
}
function openComicPanel() {
  closeOtherPanels();
  var cn = state.comicNext;
  var useCap = (cn && cn.d === todayKey() && isValidCap(cn.cap)) ? cn.cap : null;
  var c = buildComic(todayKey(), useCap);
  if (cn && cn.d === c.d && cn.cap === c.cap && cn.line) c.friendNext = cn.line;
  ui.comic = c;
  ui.panel = 'comic';
}
function openComicPoster() {
  var c = ui.comic || buildComic(todayKey());
  closeOtherPanels();
  openPoster('comic');
  ui.poster.comic = c;
  ui.panel = 'poster';
}
function shareComic() {
  var c = (ui.poster && ui.poster.comic) || ui.comic || buildComic(todayKey());
  var extra = { cap: c.cap, ev: c.evIdx, line: c.lines[0], d: c.d };
  if (c.friendNext) extra.next = c.friendNext;
  if (ui.poster && ui.poster.mode === 'comic') {
    var file = posterToFile();
    if (file) extra.imageUrl = file;
  }
  doShare('comic', extra);
  showToast('小剧场寄出去啦，等朋友来接下一格');
}
function receiveComic(q) {
  var d = qVal(q, 'd') || todayKey();
  var cap = gapCapFallback(qVal(q, 'cap'));
  var ev = qVal(q, 'ev');
  var line = cleanText(qVal(q, 'line'), 36);
  var next = cleanText(qVal(q, 'next'), 24);
  closeOtherPanels();
  var c = buildComic(d, cap, ev, line);
  c.isFriend = true;
  c.friendNext = next;
  ui.comic = c;
  ui.tab = 'home';
  ui.panel = 'comic';
  showToast(capById(cap).name + ' 的主人分享了一个四格小剧场');
}
function acceptComicNext() {
  var c = ui.comic;
  if (!c) return;
  if (c.friendNext) { showToast('已经帮 TA 接过下一格啦'); return; }
  var dflt = COMIC_NEXT_LINES[hashStr('comicnext|' + c.d + '|' + c.cap) % COMIC_NEXT_LINES.length];
  askText('接下一格', '小菇接下来会遇到什么呢', function (text) {
    var nxt = cleanText(text, 24) || dflt;
    c.friendNext = nxt;
    state.comicNext = { d: c.d, cap: c.cap, line: nxt };
    save();
    doShare('comicNext', { cap: c.cap, next: nxt, d: c.d, xid: newId('cn') });
    showToast('接好啦，已经把下一格寄回去');
  }, dflt);
}
function receiveComicNext(q) {
  var d = qVal(q, 'd') || todayKey();
  var cap = gapCapFallback(qVal(q, 'cap'));
  var nxt = cleanText(qVal(q, 'next'), 24) || COMIC_NEXT_LINES[hashStr('comicnext|' + d + '|' + cap) % COMIC_NEXT_LINES.length];
  var xid = qVal(q, 'xid') || ('cn_' + d + '_' + cap);
  var key = 'cn:' + xid;
  var isNew = !hasClaimedGift(key);
  if (isNew) {
    markClaimedGift(key);
    state.comicNext = { d: d, cap: cap, line: nxt };
    save();
  }
  closeOtherPanels();
  ui.incoming = { kind: 'comicNext', cap: cap, line: nxt, d: d, isNew: isNew };
  ui.tab = 'home';
  ui.panel = 'incoming';
  showToast(isNew ? '朋友帮你的小剧场接了下一格' : '这一格之前已经收过啦');
}

// ---------- 好友称号徽章 ----------
function titleById(id) {
  for (var i = 0; i < TITLES.length; i++) if (TITLES[i].id === id) return TITLES[i];
  return null;
}
function earnedTitleIds() {
  var out = [];
  if (state.owned.length >= 4) out.push('collector');
  if (daysTogether() >= 7) out.push('walker');
  if (Array.isArray(state.challengeDays) && state.challengeDays.length >= 3) out.push('checkin');
  if (challengeStreak() >= 7) out.push('seven');
  if (state.life && state.life.raiseBloom) out.push('raise');
  if (state.life && (state.life.wishes || 0) >= 3) out.push('wisher');
  if (Array.isArray(state.visits) && state.visits.length >= 3) out.push('visitor');
  if (state.life && (state.life.letters || 0) >= 3) out.push('writer');
  if (state.life && state.life.owl) out.push('owl');
  if (state.life && (state.life.sunset || 0) >= 1) out.push('sunset');
  if (state.life && (state.life.capsules || 0) >= 1) out.push('traveler');
  if (ownedDecos().length >= 5) out.push('decorator');
  return out;
}
function syncTitles() {
  if (!state.life || typeof state.life !== 'object') state.life = { wishes: 0, sunset: 0, capsules: 0, owl: false };
  var earned = earnedTitleIds();
  if (state.title && earned.indexOf(state.title) < 0) state.title = '';
  if (!state.title && earned.length) state.title = earned[0];
  return earned.length;
}
function chosenTitle() {
  var t = titleById(state.title);
  if (!t) return null;
  var earned = earnedTitleIds();
  if (earned.indexOf(t.id) < 0) return null;
  return t;
}
function openTitlesPanel() { closeOtherPanels(); ui.panel = 'titles'; }
function openSignPanel() { closeOtherPanels(); ui.panel = 'sign'; }
function pickTitle(id) {
  if (!id) { state.title = ''; save(); showToast('已收起称号'); return; }
  var earned = earnedTitleIds();
  if (earned.indexOf(id) < 0) { showToast('还差一点点，继续过慢日子就能点亮'); return; }
  var t = titleById(id);
  state.title = state.title === id ? '' : id;
  save();
  showToast(state.title ? '已戴上称号「' + (t ? t.name : '') + '」' : '已收起称号');
  reportScore(true);
}

// ---------- 慢日子月度手账 ----------
function monthSummary(mk) {
  mk = mk || monthKey();
  var parts = String(mk).split('-');
  var y = parseInt(parts[0], 10) || new Date().getFullYear();
  var m = parseInt(parts[1], 10) || (new Date().getMonth() + 1);
  var dim = new Date(y, m, 0).getDate();
  var first = new Date(y, m - 1, 1).getDay();
  var td = todayKey();
  var days = [];
  var activeDays = 0, pets = 0, notes = 0, photos = 0, draws = 0, totalSteps = 0;
  var marks = state.dayMarks || {};
  var stats = state.dailyStats || {};
  for (var d = 1; d <= dim; d++) {
    var key = mk + '-' + pad2(d);
    var st = stats[key] || null;
    var mk2 = marks[key] || null;
    var hasStat = !!(st && ((st.pets || 0) + (st.notes || 0) + (st.photos || 0) + (st.draws || 0) > 0));
    var hasAns = !!(state.dailyAnswers && state.dailyAnswers[key]);
    var active = !!(hasStat || hasAns || (mk2 && (mk2.c || mk2.n || mk2.a)));
    var item = {
      day: d, key: key, future: key > td, today: key === td,
      active: active, cap: (mk2 && mk2.c) || (active ? (state.active || 'blue') : ''),
      e: mk2 ? mk2.e : 0
    };
    if (active) activeDays++;
    if (st) {
      pets += st.pets || 0; notes += st.notes || 0; photos += st.photos || 0; draws += st.draws || 0;
      totalSteps += (st.pets || 0) + (st.notes || 0) + (st.photos || 0) + (st.draws || 0);
    }
    days.push(item);
  }
  var td2 = todayKey();
  if (td2.slice(0, 7) === mk) {
    var stToday = stats[td2];
    if (stToday) {
      // 今日也在循环里累计过，无需重复
    }
  }
  return {
    key: mk, y: y, m: m, dim: dim, first: first, days: days, today: td,
    activeDays: activeDays, pets: pets, notes: notes, photos: photos, draws: draws, totalSteps: totalSteps,
    streak: state.streak || 1, together: daysTogether(),
    caps: state.owned.length, title: (chosenTitle() || {}).name || '', term: (termFor() || {}).name || ''
  };
}
function openMonthPoster() {
  closeOtherPanels();
  openPoster('month');
  ui.poster.mk = monthKey();
  ui.panel = 'poster';
}

// ---------- 菇友档案 ----------
function openMatesPanel() { closeOtherPanels(); ui.matesScroll = 0; ui.panel = 'mates'; }
function askName() {
  var cur = myName();
  askText('给自己起个称呼吧', '朋友会看到这个名字', function (t) {
    setName(t);
  }, cur || '小菇友');
}

// ---------- 年度慢日子报告 ----------
function openYearPoster() {
  closeOtherPanels();
  openPoster('year');
  ui.panel = 'poster';
}
function yearReport() {
  var y = new Date().getFullYear();
  var keys = [];
  var stats = state.dailyStats || {};
  for (var k in stats) if (k.slice(0, 4) === String(y)) keys.push(k);
  var pets = 0, notes = 0, photos = 0, draws = 0, daysActive = 0;
  var minSteps = Infinity, minDay = '';
  for (var i = 0; i < keys.length; i++) {
    var s = stats[keys[i]];
    var st = (s.pets || 0) + (s.notes || 0) + (s.photos || 0) + (s.draws || 0);
    if (st > 0) {
      daysActive++;
      if (st < minSteps) { minSteps = st; minDay = keys[i]; }
    }
    pets += s.pets || 0; notes += s.notes || 0; photos += s.photos || 0; draws += s.draws || 0;
  }
  if (minDay === '') minSteps = 0;
  // 最常陪伴的小菇：按 owned 第一个（可按次数细化但保持轻量）
  var favCap = state.active || (state.owned[0] && state.owned[0].cap) || 'blue';
  var chDays = Array.isArray(state.challengeDays) ? state.challengeDays.length : 0;
  var letters = state.life ? (state.life.letters || 0) : 0;
  var mates = mateCount();
  var terms = Array.isArray(state.termStamps) ? state.termStamps.length : 0;
  return {
    y: y, days: daysTogether(), daysActive: daysActive,
    pets: pets, notes: notes, photos: photos, draws: draws,
    total: pets + notes + photos + draws, caps: state.owned.length,
    favCap: favCap, chDays: chDays, letters: letters, mates: mates,
    terms: terms, title: (chosenTitle() || {}).name || '',
    minDay: minDay, minSteps: minSteps, streak: state.streak || 1
  };
}

// ---------- 晚安卡 / 早安回信 ----------
function openNightPanel() {
  closeOtherPanels();
  ui.nightMsg = pickOne(NIGHT_LINES, hashStr('night|' + todayKey()));
  ui.panel = 'night';
}
function sendNightCard() {
  var msg = cleanText(ui.nightMsg, 40) || pickOne(NIGHT_LINES);
  doShare('night', { msg: msg, cap: state.active || 'blue', lid: newId('nt') });
  closeOtherPanels();
  showToast('晚安卡寄出去啦，愿朋友做个好梦');
  // 晨睡仪式（round 54）：寄晚安卡时顺手封一封本地早安胶囊，明早拆（只在寄卡时写，不寄不弹）。
  state.dawnCap = {
    d: nextDay(todayKey()),
    msg: msg,
    bless: dawnBlessFor(nextDay(todayKey()))
  };
  save();
  requestComeback();
}
// 情绪收纳（round 34）：把烦心事写进帽子，次日早上小菇回一句软话（私密、不分享）。
// 回信确定：ENERGY_REPLY_LINES 按 hashStr('energy|'+d+'|'+id) 取，同条目重开一致；无 AI 依赖。
function energyReplyFor(en) {
  var pool = ENERGY_REPLY_LINES;
  return pool[hashStr('energy|' + en.d + '|' + en.id) % pool.length];
}
// 心事回访（round 44）：扫已送达的 energyNotes，挑出「送达日距今 2~14 天」里最近的一条，
// 做气泡软问句。确定性无随机；无合格条目返回 null。同条目一辈子只问一次（由 tipOnce 去重）。
//   - en.reply 非空（已送达过回信）
//   - en.day 非空且 dayDiff(en.day, td) 在 [2, 14]，太久远就不再提（避免翻旧账打扰）
//   - 多条合格取 en.day 最大（最近送达的）
function energyBackPick(td) {
  if (!Array.isArray(state.energyNotes)) return null;
  var best = null;
  for (var i = 0; i < state.energyNotes.length; i++) {
    var en = state.energyNotes[i];
    if (!en || !en.reply || !en.day) continue;
    var gap = dayDiff(en.day, td);
    if (gap < 2 || gap > 14) continue;
    if (!best || (en.day > best.day)) best = en;
  }
  return best;
}
function stashEnergyNote(msg) {
  if (msg == null) msg = '';
  msg = cleanText(String(msg), 40);
  if (!msg) { showToast('写一句给它的悄悄话吧'); return; }
  if (!Array.isArray(state.energyNotes)) state.energyNotes = [];
  state.energyNotes.push({ id: newId('en'), msg: msg, d: todayKey(), day: addDays(todayKey(), 1), reply: '' });
  if (state.energyNotes.length > 20) state.energyNotes = state.energyNotes.slice(-20);
  playSfx('letter');
  buzz('light');
  burst(187, 240, '#E8D5C4', 8);
  showToast('小菇把烦心事抱进帽子里了');
  save();
}
function receiveNightCard(q) {
  var msg = cleanText(qVal(q, 'msg'), 40) || pickOne(NIGHT_LINES);
  var cap = capById(qVal(q, 'cap'));
  var lid = qVal(q, 'lid') || ('nt_' + cap.id + '_' + (qVal(q, 'd') || todayKey()));
  closeOtherPanels();
  ui.incoming = { kind: 'night', cap: cap.id, msg: msg, lid: lid, replied: hasClaimedGift('nr:' + lid) };
  ui.tab = 'home';
  ui.panel = 'incoming';
  showToast(cap.name + ' 的主人寄来一张晚安卡');
}
function replyNightCard() {
  var inc = ui.incoming;
  if (!inc || inc.kind !== 'night') return;
  if (inc.replied) { showToast('已经回过早安回信啦'); return; }
  markClaimedGift('nr:' + inc.lid);
  inc.replied = true;
  var rmsg = pickOne(NIGHT_REPLIES, hashStr('nightreply|' + inc.lid));
  doShare('morning', { msg: rmsg, cap: state.active || 'blue', lid: inc.lid, d: nextDay(todayKey()) });
  showToast('早安回信寄出去啦，明天早上送到朋友手里');
}
function receiveMorning(q) {
  var msg = cleanText(qVal(q, 'msg'), 40) || pickOne(NIGHT_REPLIES);
  var cap = capById(qVal(q, 'cap'));
  var lid = qVal(q, 'lid') || ('mr_' + cap.id + '_' + todayKey());
  var key = 'mr:' + lid;
  var isNew = false;
  if (!hasClaimedGift(key)) {
    markClaimedGift(key);
    isNew = true;
    if (!Array.isArray(state.mornings)) state.mornings = [];
    state.mornings.push({ id: lid, cap: cap.id, msg: msg, day: nextDay(todayKey()), read: false });
    if (state.mornings.length > 12) state.mornings = state.mornings.slice(-12);
    save();
  }
  closeOtherPanels();
  ui.incoming = { kind: 'morning', cap: cap.id, msg: msg, isNew: isNew, day: nextDay(todayKey()) };
  ui.tab = 'home';
  ui.panel = 'incoming';
  showToast(isNew ? '收到一封早安回信，明天早上送到你手上' : '这封早安回信之前已经收过啦');
}
// ---------- 晨睡仪式（round 54）：早安胶囊 ----------
// 寄晚安卡时顺手封一封本地「早安胶囊」：d=明天、msg=今晚的晚安句、bless=明天的祝福。
// 次日 dailyRefresh 到期交付一张 milestone 卡（kind 'dawn'），交付后清空——一天只一封。
// 纯本地、不依赖社交（社交早安回信走 state.mornings 独立通道，互不影响）；全 hashStr 确定性。
function dawnLineFor(td) {
  return DAWN_LINES[hashStr('dawn|' + (td || todayKey())) % DAWN_LINES.length];
}
function dawnBlessFor(td) {
  return DAWN_BLESSES[hashStr('dawnbless|' + (td || todayKey())) % DAWN_BLESSES.length];
}
// 夜 slot 台词条选句（si=7 偶拍）：同天同两拍窗一致。
function nightSlotLine(td, beat) {
  return NIGHT_SLOT_LINES[hashStr('nightslot|' + (td || todayKey()) + '|' + Math.floor(beat / 2)) % NIGHT_SLOT_LINES.length];
}

// ---------- 一起看日落 ----------
function currentSunset() {
  if (!state.sunset || typeof state.sunset !== 'object') return null;
  if (state.sunset.d !== todayKey()) return null;
  return state.sunset;
}
function openSunsetPanel() {
  closeOtherPanels();
  ui.sunsetIncoming = null;
  ui.panel = 'sunset';
}
function sendSunsetInvite() {
  var cur = currentSunset();
  if (!cur) {
    cur = { d: todayKey(), xid: newId('ss'), cap: state.active || 'blue', sent: true, watched: false, joins: 0 };
    state.sunset = cur;
  }
  cur.sent = true;
  save();
  doShare('sunset', { xid: cur.xid, cap: state.active || 'blue', watched: cur.watched ? 1 : '' });
  showToast(cur.watched ? '把今天一起看的日落分享给朋友吧' : '日落邀请寄出去啦，等朋友来一起看');
}
function receiveSunset(q) {
  var xid = qVal(q, 'xid') || ('ss_' + (qVal(q, 'd') || todayKey()));
  var cap = capById(qVal(q, 'cap'));
  closeOtherPanels();
  ui.sunsetIncoming = { xid: xid, cap: cap.id, joined: false, sent: false };
  ui.tab = 'home';
  ui.panel = 'sunset';
  showToast(cap.name + ' 的主人邀请你一起看日落');
}
function watchSunset() {
  var inc = ui.sunsetIncoming;
  if (!inc) return;
  if (inc.joined) { showToast('已经一起看过今天的日落啦'); return; }
  inc.joined = true;
  inc.sent = true;
  var key = 'ss:' + inc.xid;
  var first = false;
  if (!hasClaimedGift(key)) {
    markClaimedGift(key);
    first = true;
    if (!state.life || typeof state.life !== 'object') state.life = { wishes: 0, sunset: 0, capsules: 0, owl: false };
    state.life.sunset = (state.life.sunset || 0) + 1;
    if (tipOnce('sunset:' + todayKey())) state.coins += 2;
    bumpStat('sunset');
    syncTitles();
  }
  state.sunset = { d: todayKey(), xid: inc.xid, cap: state.active || 'blue', host: inc.cap, sent: true, watched: true, joins: 0 };
  save();
  burst(187, 260, '#F5B98B', 14);
  doShare('sunsetJoin', { xid: inc.xid, cap: state.active || 'blue' });
  showToast(first ? '一起看了今天的日落 · +2 菇币' : '一起看了今天的日落');
  if (first) pushMoment('和朋友一起看了日落', '两个人看了同一片橘子色的天，真好', state.active || 'blue', 'sunsetSeen', {});
}
function receiveSunsetJoin(q) {
  var cap = capById(qVal(q, 'cap'));
  var xid = qVal(q, 'xid') || ('ssj_' + cap.id + '_' + (qVal(q, 'd') || todayKey()));
  var key = 'ssj:' + xid;
  var isNew = false;
  if (!hasClaimedGift(key)) {
    markClaimedGift(key);
    isNew = true;
    if (!state.life || typeof state.life !== 'object') state.life = { wishes: 0, sunset: 0, capsules: 0, owl: false };
    state.life.sunset = (state.life.sunset || 0) + 1;
    if (tipOnce('sunsetJoin:' + xid)) state.coins += 2;
    bumpStat('sunset');
    syncTitles();
    save();
  }
  closeOtherPanels();
  ui.incoming = { kind: 'sunsetJoin', cap: cap.id, xid: xid, isNew: isNew };
  ui.tab = 'home';
  ui.panel = 'incoming';
  showToast(isNew ? cap.name + ' 的主人陪你看了日落 · +2 菇币' : '这次日落之前已经收过啦');
}

// ---------- 共同装扮菇窝（好友帮布置）----------
// 我发起「找好友帮布置」→ 好友看到我的菇窝预览 → 好友从自有装饰里挑一件（外加人人可送的 rug 兜底）→
// 好友回寄 → 我的菇窝多出一件带署名的心意件（gift:true，可收起但不在 decoOwned 里无法再摆）。
// 防经济漏洞：好友只能 copy 自有件（不消耗他的所有权）；rug 是唯一免费兜底件；
// gift 件可移除但移除后无法再摆（不在 decoOwned）；DECO_MAX 满则拒收（留重试）；nestSent 每日过期；ndone:<xid> 去重。
function sendNestInvite() {
  var xid = newId('nt');
  state.nestSent = { xid: xid, d: todayKey() };
  save();
  var dc = placedDecos().map(function (d) { return d.id; }).join(',');
  doShare('nestInvite', { xid: xid, dc: dc, cap: state.active || 'blue' });
  showToast('布置请求卡寄出去啦，等朋友帮你添一件心意');
}
function openNestPanel(q) {
  var xid = qVal(q, 'xid') || ('nt_' + (qVal(q, 'd') || todayKey()));
  var hostCap = gapCapFallback(qVal(q, 'cap'));
  var dc = qVal(q, 'dc') || '';
  var d = qVal(q, 'd') || todayKey();
  closeOtherPanels();
  ui.nestIncoming = { xid: xid, cap: hostCap, dc: dc, d: d, hostName: qVal(q, 'nm') || '朋友', expired: (d !== todayKey()), sent: false };
  ui.panel = 'nest';
  showToast(ui.nestIncoming.expired ? '这张布置卡来自另一天，已经过期啦' : '朋友想请你帮 TA 的菇窝添一件心意');
}
function sendNestGift(pickId) {
  var inc = ui.nestIncoming;
  if (!inc || inc.expired || inc.sent) return;
  // 好友端必须送自有件或 rug 兜底
  if (pickId !== 'rug' && !hasDeco(pickId)) { showToast('你还没有这件小物件哦'); return; }
  tipOnce('nestSent:' + inc.xid);
  inc.sent = true;
  doShare('nestDone', { xid: inc.xid, did: pickId, d: inc.d, cap: inc.cap });
  closeOtherPanels();
  showToast('心意寄出去啦，TA 的菇窝会多出这件小物件');
}
function receiveNestGift(q) {
  var xid = qVal(q, 'xid');
  var did = qVal(q, 'did') || 'rug';
  var d = qVal(q, 'd') || todayKey();
  var byUid = qVal(q, 'u');
  var byName = qVal(q, 'nm') || '朋友';
  var m = byUid ? mateOf(byUid, byName) : null;
  var by = (m && m.name) ? m.name : byName;
  var ok = true;
  if (!state.nestSent || state.nestSent.xid !== xid || state.nestSent.d !== d) {
    showToast('这张布置卡不是今天寄出的，收不到心意啦');
    ok = false;
  } else if (did !== 'rug' && !decoById(did)) {
    showToast('朋友挑的这件小物件看不清，让 TA 再挑一次吧');
    ok = false;
  }
  if (!ok) { closeOtherPanels(); ui.panel = 'incoming'; ui.incoming = { kind: 'nestDone', cap: gapCapFallback(qVal(q, 'cap')), did: did, by: by, fail: true }; return; }
  var key = 'ndone:' + xid;
  var isNew = true;
  if (hasClaimedGift(key)) {
    isNew = false;
  } else if (!Array.isArray(state.deco) || state.deco.length >= DECO_MAX) {
    // 菇窝摆满：不标记已领，留待收起一件后重试
    closeOtherPanels();
    ui.panel = 'incoming';
    ui.incoming = { kind: 'nestDone', cap: gapCapFallback(qVal(q, 'cap')), did: did, by: by, full: true };
    showToast('菇窝摆满啦，先收起一件再收心意');
    return;
  } else {
    // 追加一件心意件（gift 标记，不在 decoOwned）
    state.deco.push({ id: did, x: 0.15 + (hashStr(xid + '|gx') % 70) / 100, y: 0.55 + (hashStr(xid + '|gy') % 30) / 100, r: 0, gift: true, by: by });
    markClaimedGift(key);
    save();
    burst(187, 260, '#F0A6BE', 12);
  }
  closeOtherPanels();
  ui.panel = 'incoming';
  ui.incoming = { kind: 'nestDone', cap: gapCapFallback(qVal(q, 'cap')), did: did, by: by, isNew: isNew };
  showToast(isNew ? by + ' 给菇窝添了一件心意' : '这份心意之前已经收过啦');
}
function drawNestPanel(t) {
  var inc = ui.nestIncoming;
  if (!inc) { closeOtherPanels(); return; }
  var cardH = 380, cardY = clamp(Math.round((H - cardH) / 2), 90, 130);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('帮朋友布置菇窝', (inc.hostName || '朋友') + ' 的菇窝差一件你的心意', cardY + 28);
  // 预览区：朋友的场景框 + 小菇 + 他已摆装饰（示意）
  var pvX = 40, pvY = cardY + 64, pvW = 287, pvH = 116;
  var slotIdx = hashStr('nest|' + inc.d) % SLOTS.length;
  ctx.save();
  rr(pvX, pvY, pvW, pvH, 14); ctx.clip();
  drawScene(pvX, pvY, pvW, pvH, SLOTS[slotIdx].scene, t);
  drawMushroom(pvX + pvW / 2, pvY + pvH * 0.78, 0.4, capById(inc.cap), t, { mood: 'happy' });
  ctx.restore();
  rr(pvX, pvY, pvW, pvH, 14); ctx.strokeStyle = '#EADCC8'; ctx.lineWidth = 1; ctx.stroke();
  if (inc.expired) {
    fillRR(pvX, pvY + pvH / 2 - 14, pvW, 28, 14, 'rgba(255,253,249,0.9)');
    text('这张布置卡已经过期啦', pvX + pvW / 2, pvY + pvH / 2, 11, '#B06D5F', 'center', 'bold');
    drawButton(44, cardY + cardH - 52, 271, 30, '知道啦', '#EFE4D6', C.ink, 11, function () { closeOtherPanels(); });
    drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); });
    return;
  }
  // 已选送过
  if (inc.sent) {
    fillRR(44, cardY + 198, 287, 40, 12, '#FFF3DC', '#F0DFC0', 1);
    text('心意已寄出，TA 会收到这件小物件', 187, cardY + 222, 11, '#8A6A3C', 'center', 'bold');
    drawButton(44, cardY + cardH - 52, 271, 30, '知道啦', '#EFE4D6', C.ink, 11, function () { closeOtherPanels(); });
    drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); });
    return;
  }
  // 选件区：自己拥有的装饰 + rug 兜底
  text('从你的小物件里挑一件送过去', 187, cardY + 194, 10, C.ink2, 'center');
  var picks = ownedDecos().slice(0, 5);
  if (picks.indexOf('rug') < 0) picks.push('rug');
  picks = picks.slice(0, 6);
  var pW = 44, gap = 4, startX = 187 - (picks.length * (pW + gap) - gap) / 2;
  for (var i = 0; i < picks.length; i++) {
    var pX = startX + i * (pW + gap), pY = cardY + 210;
    fillRR(pX, pY, pW, 44, 10, '#FBF4E8', '#EADCC8', 1);
    if (!drawDecoNatItem(pX + pW / 2, pY + 36, 0.5, picks[i], t + i) && !drawDecoSeasonItem(pX + pW / 2, pY + 36, 0.5, picks[i], t + i)) drawDecoItem(pX + pW / 2, pY + 36, 0.5, picks[i], t + i);
    var dn = decoById(picks[i]);
    text(fitText(dn ? dn.name : '小地毯', pW - 4, 8.5), pX + pW / 2, pY + 8, 8.5, C.ink2, 'center');
    addHot(pX, pY, pW, 44, (function (id) { return function () { sendNestGift(id); }; })(picks[i]));
  }
  text('「小地毯」人人可送，新朋友也能表达心意', 187, cardY + 268, 9, C.ink2, 'center');
  drawButton(44, cardY + cardH - 52, 271, 30, '关 闭', '#EFE4D6', C.ink, 11, function () { closeOtherPanels(); });
  drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); });
}

// ---------- 合养一只「我们的小菇」 ----------
function raiseTotal(r) {
  r = r || state.raise;
  if (!r) return 0;
  return (r.mine || 0) + (r.mate || 0);
}
function raiseStageIdx(total) {
  var idx = 0;
  for (var i = 0; i < RAISE_STAGES.length; i++) if (total >= RAISE_STAGES[i].at) idx = i;
  return idx;
}
function currentRaise() {
  if (!state.raise || typeof state.raise !== 'object') return null;
  if (!isValidCap(state.raise.cap)) return null;
  return state.raise;
}
function raiseCareDoneToday(r) {
  r = r || currentRaise();
  if (!r) return false;
  return r.lastMine === todayKey();
}
function raiseBloomCheck(r) {
  if (!r) return false;
  var total = raiseTotal(r);
  if (total >= 12 && !r.bloomed) {
    r.bloomed = true;
    if (!state.life || typeof state.life !== 'object') state.life = { wishes: 0, sunset: 0, capsules: 0, owl: false };
    state.life.raiseBloom = true;
    if (tipOnce('raiseBloom:' + (r.id || 'r'))) state.coins += 20;
    syncTitles();
    return true;
  }
  return false;
}
function openRaisePanel() {
  closeOtherPanels();
  ui.raiseIncoming = null;
  if (!isValidCap(ui.raisePick)) ui.raisePick = state.active || 'blue';
  ui.panel = 'raise';
}
function shareRaiseInvite() {
  var r = currentRaise();
  if (!r) return;
  doShare('raise', { rc: r.cap, rid: r.id, cap: state.active || 'blue' });
  showToast('合养邀请寄出去啦');
}
function startRaise(capId) {
  if (currentRaise()) { showToast('已经在合养一只小菇啦'); return; }
  var cap = isValidCap(capId) ? capById(capId) : capById(state.active || 'blue');
  state.raise = { id: newId('rs'), cap: cap.id, mateCap: '', mine: 0, mate: 0, lastMine: '', lastMate: '', bloomed: false };
  save();
  doShare('raise', { rc: cap.id, rid: state.raise.id, cap: state.active || 'blue' });
  burst(187, 260, cap.hat, 12);
  showToast('合养邀请寄出去啦，等朋友来一起照顾');
}
function receiveRaiseInvite(q) {
  var cap = capById(qVal(q, 'rc') || qVal(q, 'cap'));
  var rid = qVal(q, 'rid') || ('rs_' + cap.id);
  closeOtherPanels();
  ui.raiseIncoming = { rid: rid, cap: cap.id, host: gapCapFallback(qVal(q, 'cap')), joined: false, sent: false };
  ui.tab = 'home';
  ui.panel = 'raise';
  showToast(cap.name + ' 的主人想和你一起养一只小菇');
}
function acceptRaiseInvite() {
  var inc = ui.raiseIncoming;
  if (!inc) return;
  if (inc.joined) { showToast('已经答应一起养啦'); return; }
  var td = todayKey();
  var cap = capById(inc.cap);
  state.raise = { id: inc.rid, cap: cap.id, mateCap: state.active || 'blue', mine: 1, lastMine: td, mate: 0, lastMate: '', bloomed: false };
  inc.joined = true;
  inc.sent = true;
  bumpStat('raise');
  save();
  doShare('raiseJoin', { rc: cap.id, rid: inc.rid, mine: 1, cap: state.active || 'blue' });
  burst(187, 240, cap.hat, 12);
  showToast('答应啦！你已经先给它浇了水');
}
function receiveRaiseJoin(q) {
  var rid = qVal(q, 'rid');
  var rc = capById(qVal(q, 'rc') || qVal(q, 'cap'));
  var guestCap = gapCapFallback(qVal(q, 'cap'));
  var given = clamp(parseInt(qVal(q, 'mine'), 10) || 1, 1, 99);
  var r = currentRaise();
  if (!r || (rid && r.id !== rid)) {
    r = state.raise = { id: rid || newId('rs'), cap: rc.id, mateCap: guestCap, mine: 0, mate: 0, lastMine: '', lastMate: '', bloomed: false };
  }
  r.mateCap = guestCap;
  r.mate = Math.max(r.mate || 0, given);
  r.lastMate = todayKey();
  var bloom = raiseBloomCheck(r);
  save();
  closeOtherPanels();
  ui.raiseIncoming = null;
  ui.panel = 'raise';
  showToast(bloom ? '合养的小菇开花啦 · +20 菇币' : capById(guestCap).name + ' 的主人答应一起养啦');
}
function raiseCare() {
  var r = currentRaise();
  if (!r) { showToast('先发起或加入一次合养吧'); return; }
  var td = todayKey();
  if (r.lastMine === td) { showToast('今天已经照顾过它啦，明天再来'); return; }
  r.mine = (r.mine || 0) + 1;
  r.lastMine = td;
  bumpStat('raise');
  var bloom = raiseBloomCheck(r);
  save();
  burst(187, 260, '#F5D98B', bloom ? 16 : 10);
  showToast(bloom ? '合养的小菇开花啦 · +20 菇币' : '今天照顾了它 · 成长值 +1');
  if (bloom) pushMoment('我们合养的小菇开花啦', '两个人一起把它养到开花，真了不起', r.cap, 'raiseBloom', { rc: r.cap });
}
function shareRaiseCare() {
  var r = currentRaise();
  if (!r) { showToast('还没有合养的小菇'); return; }
  doShare('raiseCare', { rc: r.cap, rid: r.id, mine: r.mine || 0, cap: state.active || 'blue' });
  showToast('把今天的照顾告诉了朋友');
}
function receiveRaiseCare(q) {
  var rid = qVal(q, 'rid');
  var rc = capById(qVal(q, 'rc') || qVal(q, 'cap'));
  var cap = capById(qVal(q, 'cap'));
  var given = clamp(parseInt(qVal(q, 'mine'), 10) || 0, 0, 99);
  var r = currentRaise();
  if (!r || (rid && r.id !== rid)) { showToast('这株合养小菇还没在你这里种下'); return; }
  if (given > (r.mate || 0)) { r.mate = given; r.lastMate = todayKey(); r.mateCap = cap.id; }
  var bloom = raiseBloomCheck(r);
  save();
  closeOtherPanels();
  ui.incoming = { kind: 'raiseCare', cap: cap.id, rc: rc.id, mine: r.mine || 0, mate: r.mate || 0, total: raiseTotal(r), bloomed: !!r.bloomed };
  ui.tab = 'home';
  ui.panel = 'incoming';
  showToast(bloom ? '合养的小菇开花啦 · +20 菇币' : cap.name + ' 的主人今天也照顾了小菇');
}

// ---------- 慢递时间胶囊 ----------
function capsuleById(id) {
  if (!id || !Array.isArray(state.capsules)) return null;
  for (var i = 0; i < state.capsules.length; i++) if (state.capsules[i].id === id) return state.capsules[i];
  return null;
}
function capsuleDue(c) {
  return !!(c && !c.opened && c.open && c.open <= todayKey());
}
function capsuleDueCount() {
  var n = 0;
  if (Array.isArray(state.capsules)) for (var i = 0; i < state.capsules.length; i++) if (capsuleDue(state.capsules[i])) n++;
  return n;
}
function openCapsulePanel() {
  closeOtherPanels();
  ui.capsuleId = '';
  ui.panel = 'capsule';
}
function openCapsuleCompose() {
  closeOtherPanels();
  ui.capsuleMsg = pickOne(CAPSULE_PRESETS, hashStr('capsule|' + todayKey()));
  ui.capsuleDaysIdx = 0;
  ui.panel = 'capsuleCompose';
}
function sealCapsule(withFriend) {
  var msg = cleanText(ui.capsuleMsg, 80) || pickOne(CAPSULE_PRESETS);
  var days = CAPSULE_DAYS[clamp(ui.capsuleDaysIdx || 0, 0, CAPSULE_DAYS.length - 1)];
  var open = addDays(todayKey(), days);
  var id = newId('cp');
  if (!Array.isArray(state.capsules)) state.capsules = [];
  state.capsules.unshift({ id: id, msg: msg, d: todayKey(), open: open, cap: state.active || 'blue', opened: false });
  if (state.capsules.length > 20) state.capsules.length = 20;
  save();
  if (withFriend) doShare('capsule', { msg: msg, open: open, lid: id, days: days, cap: state.active || 'blue' });
  closeOtherPanels();
  showToast('慢递信封好啦，' + open.slice(5).replace('-', '/') + ' 再拆开' + (withFriend ? '，也寄给了朋友' : ''));
  requestComeback();
}
function receiveCapsule(q) {
  var msg = cleanText(qVal(q, 'msg'), 80) || '写给未来的你：愿你被温柔对待';
  var open = qVal(q, 'open') || addDays(todayKey(), 7);
  var lid = qVal(q, 'lid') || ('cp_' + open + '_' + hashStr(msg));
  var cap = capById(qVal(q, 'cap'));
  closeOtherPanels();
  if (!capsuleById(lid)) {
    if (!Array.isArray(state.capsules)) state.capsules = [];
    state.capsules.unshift({ id: lid, msg: msg, d: todayKey(), open: open, cap: cap.id, opened: false, friend: true });
    if (state.capsules.length > 20) state.capsules.length = 20;
    save();
    showToast('收到一封慢递信 · ' + open.slice(5).replace('-', '/') + ' 再拆开');
  } else {
    showToast('这封慢递信已经收进胶囊盒啦');
  }
  ui.capsuleId = '';
  ui.panel = 'capsule';
}
function openCapsule(id) {
  var c = capsuleById(id);
  if (!c) return;
  if (c.open > todayKey()) { showToast('还没到拆开的时间哦，' + c.open.slice(5).replace('-', '/') + ' 再来'); return; }
  if (!c.opened) {
    c.opened = true;
    c.openedDay = todayKey();
    if (!state.life || typeof state.life !== 'object') state.life = { wishes: 0, sunset: 0, capsules: 0, owl: false };
    state.life.capsules = (state.life.capsules || 0) + 1;
    if (tipOnce('capsuleOpen:' + c.id)) state.coins += 3;
    syncTitles();
    save();
    burst(187, 260, '#F5D98B', 14);
    showToast('慢递信拆开啦 · +3 菇币');
  }
  ui.capsuleId = id;
}
function shareCapsuleOpen() {
  var c = ui.capsuleId ? capsuleById(ui.capsuleId) : null;
  if (!c && Array.isArray(state.capsules)) {
    for (var i = 0; i < state.capsules.length; i++) if (state.capsules[i].opened) { c = state.capsules[i]; break; }
  }
  if (!c) { showToast('先拆开一封慢递信吧'); return; }
  doShare('capsuleOpen', { msg: c.msg, open: c.open, lid: c.id, cap: c.cap });
  showToast('把拆开的慢递信分享给朋友吧');
}
function receiveCapsuleOpen(q) {
  var msg = cleanText(qVal(q, 'msg'), 80) || '写给未来的自己';
  var cap = capById(qVal(q, 'cap'));
  var open = qVal(q, 'open') || todayKey();
  closeOtherPanels();
  ui.incoming = { kind: 'capsuleOpen', cap: cap.id, msg: msg, open: open };
  ui.tab = 'home';
  ui.panel = 'incoming';
  showToast(cap.name + ' 的主人拆开了一封慢递信');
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
  playSfx('coin');
  buzz('light');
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
      var pmode = ui.poster && ui.poster.mode;
      var square = pmode === 'sticker';
      var destH = 800;
      if (square) destH = 500;
      else if (pmode === 'moment' || pmode === 'compat') destH = 840;
      else if (pmode === 'comic') destH = 900;
      else if (pmode === 'report' || pmode === 'month' || pmode === 'year') destH = 1070;
      return canvas.toTempFilePathSync({
        x: x, y: y, width: w, height: h,
        destWidth: square ? 500 : 600,
        destHeight: destH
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
  if (mode === 'compat') {
    var cf = posterToFile();
    doShare('compat', cf ? { cap: ui.poster.cap, with: ui.poster.other, pct: ui.poster.pct, imageUrl: cf } : { cap: ui.poster.cap, with: ui.poster.other, pct: ui.poster.pct });
    return;
  }
  if (mode === 'comic') { shareComic(); return; }
  if (mode === 'month') {
    var mf = posterToFile();
    var msum = monthSummary(ui.poster.mk);
    doShare('month', mf ? { m: msum.key, act: msum.total.activeDays, imageUrl: mf } : { m: msum.key, act: msum.total.activeDays });
    return;
  }
  if (mode === 'year') {
    var yf = posterToFile();
    var yrp = yearReport();
    doShare('year', yf ? { y: yrp.y, days: yrp.daysActive, imageUrl: yf } : { y: yrp.y, days: yrp.daysActive });
    return;
  }
  var file = posterToFile();
  var kind = mode === 'postcard' ? 'postcard' : 'sticker';
  doShare(kind, file ? { imageUrl: file } : {});
}
function savePoster() {
  var file = posterToFile();
  var mode = ui.poster && ui.poster.mode;
  var isMoment = mode === 'moment';
  if (!file) {
    var fk = mode === 'report' ? 'report' : (mode === 'compat' || mode === 'comic' ? 'compat' : (mode === 'month' || mode === 'year' ? 'daily' : mode));
    var fe = {};
    if (fk === 'report') fe.n = weeklyReport().total;
    if (fk === 'compat' && ui.poster) { fe.cap = ui.poster.cap; fe.with = ui.poster.other; fe.pct = ui.poster.pct; }
    shellShareFallback(fk || 'daily', fe, '已帮你打开发送，长图下次在真机导出');
    return;
  }
  if (isMoment) saveImageToAlbum(file, '保存好啦，打开朋友圈选这张图吧', function (act) { markMomentShared(act === 'share' ? 'share' : 'save'); });
  else if (ui.poster && ui.poster.mode === 'report') saveImageToAlbum(file, '周报长图保存好啦，可以发朋友圈啦');
  else if (ui.poster && ui.poster.mode === 'month') saveImageToAlbum(file, '月度手账长图保存好啦，可以发朋友圈啦');
  else if (ui.poster && ui.poster.mode === 'year') saveImageToAlbum(file, '年度报告长图保存好啦，可以发朋友圈啦');
  else saveImageToAlbum(file, '保存好啦，可以发给朋友或发圈啦');
}
function shareMomentPoster() {
  var file = posterToFile();
  if (!file) {
    var extra = {};
    if (ui.poster) {
      extra.cap = ui.poster.cap || state.active || 'blue';
      extra.e = todayEventIdx();
      var ans = (state.dailyAnswers && state.dailyAnswers[todayKey()]) || '';
      if (ans) extra.a = cleanText(ans, 24);
    }
    shellShareFallback('moment', extra, '已帮你打开发送，长图下次在真机导出');
    return;
  }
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
  if (IS_SHELL) { shellShareFallback('sticker', {}, '已帮你打开发送，表情下次在真机导出'); return; }
  openPosterPanel('sticker');
}
function sharePostcard() {
  if (IS_SHELL) { shellShareFallback('postcard', {}, '已帮你打开发送，明信片下次在真机导出'); return; }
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
// 陪伴成长阶段（主线）：按相伴天数派生的阶段轴，纯展示、不绑新解锁；
// 与现有外观节点对齐（7 天围巾/树桩、30/100 天斑点痕迹）。
var COMPANION_STAGES = [
  { at: 0, name: '初见', word: '帽尖轻轻歪了歪' },
  { at: 2, name: '凑近', word: '愿意往屏幕边挪半步' },
  { at: 3, name: '熟络', word: '开始记得你的手感' },
  { at: 5, name: '搭话', word: '偶尔主动冒一句碎念' },
  { at: 7, name: '相伴', word: '围巾软软的，正合适' },
  { at: 30, name: '长情', word: '伞盖上慢慢长出斑点' },
  { at: 100, name: '老友', word: '不用说话也懂今天' },
  { at: 365, name: '周年', word: '一起走过了一整年' }
];
function companionStage() {
  var days = daysTogether();
  var idx = 0;
  for (var i = 0; i < COMPANION_STAGES.length; i++) {
    if (days >= COMPANION_STAGES[i].at) idx = i;
  }
  var cur = COMPANION_STAGES[idx];
  var next = COMPANION_STAGES[idx + 1] || null;
  var prog = 1;
  var nextIn = 0;
  if (next) {
    prog = (days - cur.at) / (next.at - cur.at);
    nextIn = Math.max(0, next.at - days);
  }
  return { days: days, name: cur.name, word: cur.word, idx: idx, prog: clamp(prog, 0, 1), nextIn: nextIn, hasNext: !!next };
}
// 陪伴成长阶段条（主线）：header 与场景卡之间一条细带，显示当前阶段 / 天数 / 距下一阶段；点击进图鉴。
function drawCompanionStage(cardY) {
  var stg = companionStage();
  var bond = bondInfo(state.petCount || 0);
  var bandY = cardY - 18;
  fillRR(18, bandY, W - 36, 14, 7, 'rgba(255,253,249,0.72)');
  var bondName = (bond && bond.name) || '';
  var label = stg.name + ' · 第 ' + stg.days + ' 天' + (bondName && bondName !== stg.name ? ' · ' + bondName : '');
  text(fitText(label, 150, 9.5), 28, bandY + 10, 9.5, C.ink, 'left', 'bold');
  var dot0 = W - 156;
  for (var d = 0; d < COMPANION_STAGES.length; d++) {
    ctx.fillStyle = d <= stg.idx ? C.pink : '#EFE4D6';
    ctx.beginPath(); ctx.arc(dot0 + d * 8, bandY + 7, 2.4, 0, Math.PI * 2); ctx.fill();
  }
  var rightTxt = stg.hasNext ? ('再陪 ' + stg.nextIn + ' 天') : '满一年啦';
  text(rightTxt, W - 28, bandY + 10, 9, C.ink2, 'right');
  addHot(18, bandY, W - 36, 14, function () { openGrowthBookPanel(); });
}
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
// 节气节日陪伴（round 41）：节气当天首页台词条的应景话（按 fx 分组），
// 同一天同一节气所有设备看到同一句（hashStr 日期 + md 确定性），tm 为空返回空串
function termCompanyLine(tm) {
  if (!tm) return '';
  var pool = TERM_COMPANY_LINES[tm.fx] || TERM_COMPANY_LINES.sparkle;
  return pool[hashStr('termcompany|' + todayKey() + '|' + (tm.md || '')) % pool.length];
}
// 节日加深（round 51）：判定 tm 是否为节日（区别于纯节气）。立春/雨水/小寒等不算，
// 元旦/圣诞/跨年/除夕/春节/元宵/清明/端午/中秋/国庆/重阳/七夕/腊八/小年算。
// 只判 TERMS 里实际存在的条目名（TERM_COMPANY_LINES 通用句的节日覆盖走 HOLIDAY_LINES）。
function isHoliday(tm) {
  if (!tm || !tm.name) return false;
  return /元旦|圣诞|跨年|除夕|春节|新年|元宵|清明|端午|中秋|国庆|重阳|七夕|腊八|小年/.test(tm.name);
}
// 节日大场面装饰按 md 取：未命中返 null（走默认 termFor 粒子层，不重复装饰）
function holidayDecorFor(md) {
  if (!md) return null;
  return HOLIDAY_DECOR[md] || null;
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
// 日常天气：加权池 4:3:2:1（晴/多云/小雨/雾），按日期哈希选取，同一天全设备一致
var WEATHER_POOL = ['sunny', 'sunny', 'sunny', 'sunny', 'cloud', 'cloud', 'cloud', 'rain', 'rain', 'fog'];
function weatherOf(day) {
  var k = WEATHER_POOL[hashStr('weather|' + (day || todayKey())) % WEATHER_POOL.length];
  for (var i = 0; i < WEATHER.length; i++) if (WEATHER[i].k === k) return WEATHER[i];
  return WEATHER[0];
}
function todayWeather() { return weatherOf(todayKey()); }
// 天气收藏册（round 29）：按天气 key 查 WEATHER 表，未知 key 兜底第一项
function weatherById(k) {
  for (var i = 0; i < WEATHER.length; i++) if (WEATHER[i].k === k) return WEATHER[i];
  return WEATHER[0];
}
// 数 weatherSeen 里合法 key 个数（用于集齐四款判断）
function weatherSeenCount() {
  if (!state.weatherSeen || typeof state.weatherSeen !== 'object') return 0;
  var n = 0;
  for (var i = 0; i < WEATHER.length; i++) if (state.weatherSeen[WEATHER[i].k]) n++;
  return n;
}
// 走位天气偏置：按当天天气给 WALK_SPOTS 加偏好。返回一个数组（偏好点列表，可空）。
// rain：偏向檐下/灯下类点（k==='lamp'）；无檐下点时退化为偏小 y（靠上、近屋檐）。
// sunny：偏向光斑点（大 y、开阔位置，即 y >= 0.7 的点）。
// fog：偏向近景点（x 靠中，|x-0.5|<0.2）。
// cloud：无偏好（返回 null，走位用纯 hash 选点）。
function walkBiasFor(si, weatherKey) {
  if (weatherKey === 'rain') {
    var lit = [];
    for (var i = 0; i < WALK_SPOTS.length; i++) if (WALK_SPOTS[i].k === 'lamp') lit.push(WALK_SPOTS[i]);
    if (lit.length) return lit;
    // 无檐下点 → 退化为偏小 y（靠上）
    var top = [];
    for (var j = 0; j < WALK_SPOTS.length; j++) if (WALK_SPOTS[j].y < 0.6) top.push(WALK_SPOTS[j]);
    return top.length ? top : null;
  }
  if (weatherKey === 'sunny') {
    var open = [];
    for (var s = 0; s < WALK_SPOTS.length; s++) if (WALK_SPOTS[s].y >= 0.7) open.push(WALK_SPOTS[s]);
    return open.length ? open : null;
  }
  if (weatherKey === 'fog') {
    var mid = [];
    for (var f = 0; f < WALK_SPOTS.length; f++) if (Math.abs(WALK_SPOTS[f].x - 0.5) < 0.2) mid.push(WALK_SPOTS[f]);
    return mid.length ? mid : null;
  }
  return null; // cloud / 未知 → 无偏好
}
// 按当天种子 + 时段 + 心情 + 天气偏置 从 WALK_SPOTS 里确定性选目的地。
// 同一天同一时段同一台设备观感一致（用户红线：走位用受控确定随机）。
function walkTarget(si, moodKey, weatherKey) {
  var pool = WALK_SPOTS;
  var bias = walkBiasFor(si, weatherKey);
  var useBias = bias && bias.length > 0;
  if (useBias) pool = bias;
  var base = hashStr(todayKey() + '|walk|' + si + '|' + (moodKey || 'calm'));
  return pool[base % pool.length];
}
// 走位位置换算：WALK_SPOTS 比例点 → 场景卡逻辑坐标。
//   sx = 16 + x*343,  sy = cardY + 30 + y*(cardH-60)
// 与 drawHome 的场景卡 drawScene(16, cardY, 343, cardH, ...) 对齐，留 30px 顶/底边距避开状态胶囊与底部互动栏。
// 零分配：两个调用者（walkPos 内部）共用 _walkFrom/_walkTo 缓存对象，本函数只写字段。
// 蒲团联动（round 30）：摆了软蒲团时 mat 落脚点挪到蒲团脚下（drawDecoLayer 同款映射），
//   clamp 进场景卡内 ≥30px 边距；没蒲团时 mat 保持表内默认。
var _walkFrom = { x: 187, y: 0 };
var _walkTo = { x: 187, y: 0 };
function walkDecoCushion() {
  if (!Array.isArray(state.deco)) return null;
  for (var i = 0; i < state.deco.length; i++) {
    var d = state.deco[i];
    if (d && d.id === 'cushion') {
      // 普通件需拥有、gift 件无需拥有（placedDecos 同款口径）
      var owned = d.gift || (Array.isArray(state.decoOwned) && state.decoOwned.indexOf('cushion') >= 0);
      if (!owned) return null;
      return d;
    }
  }
  return null;
}
function walkSpotPos(spot, cardY, cardH, out) {
  var o = out || _walkFrom;
  if (!spot) { o.x = 187; o.y = cardY + cardH * 0.56; return o; }
  o.x = 16 + spot.x * 343;
  o.y = cardY + 30 + spot.y * (cardH - 60);
  if (spot.k === 'mat') {
    var cu = walkDecoCushion();
    if (cu) {
      o.x = 16 + (0.08 + (typeof cu.x === 'number' ? cu.x : 0.5) * 0.84) * 343;
      o.y = cardY + (0.3 + (typeof cu.y === 'number' ? cu.y : 0.5) * 0.6) * cardH + 18;
      o.x = clamp(o.x, 16 + 30, 16 + 343 - 30);
      o.y = clamp(o.y, cardY + 30, cardY + cardH - 30);
    }
  }
  return o;
}
// easeInOut（三次方）：t<0.5 → 4t^3，否则 1 - pow(-2t+2,3)/2。纯函数，不分配。
function easeInOut(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
// 推进走位状态机（每帧 drawHome 前调一次）。
// 返回 { spot, progress, walking, toSpot } ——
//   walking=false：停留在 spot（progress 为停留比例，可做呼吸用）；walking=true：从 fromSpot 走向 toSpot，progress 为插值进度。
// 手势/抱抱/落地回弹期间冻结（不推进 t0，保持原状态）。
// 零分配：复用 ui.walkState 单对象只改字段；返回值也复用 _walkStep 缓存对象。
var _walkStep = { spot: null, progress: 0, walking: false, toSpot: null };
function walkAdvance(t, si, moodKey, weatherKey) {
  var ws = ui.walkState;
  var wk = weatherKey || todayWeather().k;
  var hold = (si >= 6 ? WALK_HOLD * WALK_HOLD_NIGHT_MULT : WALK_HOLD);
  var st = _walkStep;
  // 冷启动：第一次进 home 时初始化到第一个目标并开始停留
  if (!ws.toSpot) {
    var init = walkTarget(si, moodKey, wk);
    ws.fromSpot = init;
    ws.toSpot = init;
    ws.t0 = t;
    ws.phase = 'hold';
    ws.progress = 0;
    st.spot = init; st.progress = 0; st.walking = false; st.toSpot = init;
    return st;
  }
  // 手势/抱抱/落地回弹期间冻结
  if (ui.lifted || ui.liftDrop || ui.holding || ui.hugGlow > 0) {
    st.spot = ws.toSpot; st.progress = 0; st.walking = false; st.toSpot = ws.toSpot;
    return st;
  }
  var elapsed = t - ws.t0;
  if (ws.phase === 'hold') {
    if (elapsed >= hold) {
      // 切换到走动相：fromSpot = 当前 toSpot，toSpot = 新确定性目标
      var next = walkTarget(si, moodKey, wk);
      // 主动凑近（round 44）：白天（si < 6）偶尔自己踱到门口/窗边，到位后挥挥帽。
      // 约 1/20 目标拍触发（Math.floor(t/WALK_HOLD) 为目标拍单位），确定性同天同拍同设备一致。
      // 在「避免原地」判定之前覆盖 next：扫 WALK_SPOTS 取 door/window 点，挑一个与当前 toSpot 不同的；
      // 找不到合格点则保持原 next（走确定性目标）。comingOver.t 留出 WALK_DUR 的走路时间 + 3.2s 挥帽。
      if (si < 6 && (hashStr(todayKey() + '|comeover|' + si + '|' + Math.floor(t / WALK_HOLD)) % 20) === 0) {
        var coIdx = -1, coAlt = -1;
        for (var ci = 0; ci < WALK_SPOTS.length; ci++) {
          var ck = WALK_SPOTS[ci].k;
          if (ck === 'door' || ck === 'window') {
            if (WALK_SPOTS[ci].k !== ws.toSpot.k) { coAlt = ci; if (coIdx < 0) coIdx = ci; }
          }
        }
        if (coIdx >= 0) {
          next = WALK_SPOTS[coIdx];
          ui.comingOver = { t: WALK_DUR + 3.2 };
        } else if (coAlt >= 0) {
          next = WALK_SPOTS[coAlt];
          ui.comingOver = { t: WALK_DUR + 3.2 };
        }
      }
      // 避免原地不动（同点重选）：若新目标与当前相同，换另一个不同点
      if (next.k === ws.toSpot.k && WALK_SPOTS.length > 1) {
        var altBase = hashStr(todayKey() + '|walk|' + si + '|' + (moodKey || 'calm') + '|alt');
        var idx = altBase % WALK_SPOTS.length;
        if (WALK_SPOTS[idx].k === ws.toSpot.k) idx = (idx + 1) % WALK_SPOTS.length;
        next = WALK_SPOTS[idx];
      }
      ws.fromSpot = ws.toSpot;
      ws.toSpot = next;
      ws.t0 = t;
      ws.phase = 'walk';
      ws.progress = 0;
      elapsed = 0;
    } else {
      ws.progress = hold > 0 ? elapsed / hold : 0;
      st.spot = ws.toSpot; st.progress = ws.progress; st.walking = false; st.toSpot = ws.toSpot;
      return st;
    }
  }
  if (ws.phase === 'walk') {
    var p = clamp(elapsed / WALK_DUR, 0, 1);
    ws.progress = p;
    if (p >= 1) {
      // 走完 → 切回停留相
      ws.phase = 'hold';
      ws.t0 = t;
      ws.progress = 0;
      st.spot = ws.toSpot; st.progress = 0; st.walking = false; st.toSpot = ws.toSpot;
      return st;
    }
    st.spot = ws.fromSpot; st.progress = p; st.walking = true; st.toSpot = ws.toSpot;
    return st;
  }
  st.spot = ws.toSpot; st.progress = 0; st.walking = false; st.toSpot = ws.toSpot;
  return st;
}
// 当前走位插值像素位置（含 easeInOut）。每帧零分配：复用 walkPos 缓存对象。
var _walkPosCache = { x: 187, y: 0 };
function walkPos(t, si, moodKey, weatherKey, cardY, cardH) {
  var st = walkAdvance(t, si, moodKey, weatherKey);
  if (!st.walking) {
    var p = walkSpotPos(st.spot, cardY, cardH, _walkPosCache);
    return p;
  }
  var from = walkSpotPos(st.spot, cardY, cardH, _walkFrom);
  var to = walkSpotPos(st.toSpot, cardY, cardH, _walkTo);
  var e = easeInOut(st.progress);
  _walkPosCache.x = from.x + (to.x - from.x) * e;
  _walkPosCache.y = from.y + (to.y - from.y) * e;
  return _walkPosCache;
}
// 走位台词条：走动期优先显示走位台词，到位停留期偶数拍显示天气池子的碎碎念。
//   walking=true  → 「正慢慢踱到 door 去」格式
//   walking=false & 偶数拍 & 有天气池 → WALK_WEATHER_LINES[wt][hash % len]
// 返回 null 表示没有走位台词，交给原有逻辑。
function walkLine(t, si, moodKey, weatherKey) {
  var ws = ui.walkState;
  if (!ws.toSpot) return null;
  var wk = weatherKey || todayWeather().k;
  var st = walkAdvance(t, si, moodKey, wk);
  if (st.walking) {
    var to = ws.toSpot;
    return '正慢慢踱到 ' + (to.k || '') + ' 去';
  }
  var beat = Math.floor(t / IDLE_PERIOD);
  if (beat % 2 !== 0) return null;
  // 坐蒲团（round 30）：停留相脚下是 mat 且摆了软蒲团 → 优先说坐垫句（不打断：null 走原有逻辑）
  if (st.spot && st.spot.k === 'mat' && walkDecoCushion()) {
    return SIT_LINES[hashStr('sit|' + todayKey() + '|' + si) % SIT_LINES.length];
  }
  var pool = WALK_WEATHER_LINES[wk];
  if (!pool || !pool.length) return null;
  var base = hashStr('walkline|' + todayKey() + '|' + si + '|' + wk);
  return pool[base % pool.length];
}
// ---------- 当下情绪气泡：绘制 + 冒泡驱动（round 24） ----------
// 轻气泡：半透明白底圆角小气泡 + 小尖角指向蘑菇，文字 9.5px，淡入淡出随生命值。
// 不注册全屏热点、不弹层、不打断；气泡显示期注册一个小热点（气泡 bbox ±4px），
// 必须在 petHot 之后注册（hit() 逆序命中后注册的赢），点气泡接话优先于摸菇。
// 每帧复用 ui.moodBubble 单对象只改字段（零分配）；measureText 宽度只在换句时算一次缓存到 b.w。
function drawHomeMoodBubble(t, si, mx, my, ms, cardY) {
  if (ui.lifted || ui.liftDrop) { ui.moodBubble = null; return; }
  var b = ui.moodBubble;
  // 该冒新的了吗：只在当前气泡已结束 / 还没有时判定。
  // 关键守门：只有「上一拍已结束（lastBubbleBeat < 当前 beat）且当前 beat 还没冒过」时才判冒，
  // 避免气泡 t 到 0 清空后同一拍内立刻重冒（会导致 bubble.t 在 frame 衰减清空后被 drawHomeMoodBubble
  // 立刻重置回 BUBBLE_LIFE，永不清空）。
  var curBeat = Math.floor(t / BUBBLE_INTERVAL);
  if (!b && ui.lastBubbleBeat < curBeat) {
    if (moodBubbleDue(t, si)) {
      var mk = liveMood(si, true);
      var bk = MOOD_BUBBLE_LINES[mk.key] ? mk.key : 'idle';
      var bline = moodBubbleLine(si, bk);
      // 心事回访（round 44）：交给它的事过了两天，用气泡软软问起一句（复用既有 spawn 路径，
      // 不新通道、不改 lastBubbleBeat/b.w/衰减契约）。每拍 1/3 概率 + tipOnce 一辈子只问一次。
      // 强情绪/手势期已被 moodBubbleDue 的既有门挡掉，不绕过。
      var en = energyBackPick(todayKey());
      if (en && (hashStr('eback|' + en.id + '|' + curBeat) % 3) === 0 && tipOnce('eback:' + en.id)) {
        bline = ENERGY_BACK_LINES[hashStr('ebackline|' + en.id + '|' + en.day) % ENERGY_BACK_LINES.length];
        bk = 'calm';
      }
      ui.moodBubble = b = { line: bline, key: bk, t: BUBBLE_LIFE, w: 0, x: mx, y: my - 78 * ms };
      ctx.font = 'normal 9.5px ' + FONT;
      b.w = clamp(ctx.measureText(b.line).width + 24, 46, 172);
    }
    ui.lastBubbleBeat = curBeat;
  }
  if (!b) { return; }
  // 气泡跟随蘑菇头顶（走位后 mx,my 已是当前位置）
  var bx = mx, by = my - 78 * ms;
  var bw = b.w || 80;
  // 注意：只更新位置坐标，不要重置 b.t（t 由 frame() 衰减块独占管理，否则会永不清空）
  b.x = bx; b.y = by;
  // 淡入淡出：前 0.4s 淡入、末 0.6s 淡出、中间满
  var age = BUBBLE_LIFE - b.t;
  var fade = 1;
  if (age < 0.4) fade = age / 0.4;
  else if (b.t < 0.6) fade = b.t / 0.6;
  ctx.save();
  ctx.globalAlpha = clamp(fade, 0, 1) * 0.92;
  // 半透明白底圆角小气泡（带小尖角指向蘑菇）
  var bxx = bx - bw / 2;
  var byy = by - 22;
  fillRR(bxx, byy, bw, 22, 11, 'rgba(255,253,249,0.94)', '#EBDFD1', 1);
  ctx.fillStyle = 'rgba(255,253,249,0.94)';
  ctx.beginPath();
  ctx.moveTo(bx - 4, byy + 22);
  ctx.lineTo(bx + 4, byy + 22);
  ctx.lineTo(bx, byy + 22 + 5);
  ctx.closePath(); ctx.fill();
  text(b.line, bx, byy + 11, 9.5, C.ink, 'center');
  ctx.restore();
  // 气泡小热点：只在气泡生命期内注册（ bbox ±4px ），后注册 → 逆序命优先于 petHot
  addHot(bxx - 4, byy - 4, bw + 8, 22 + 8 + 5, function () { respondBubble(); });
  // 标记气泡热点：让测试与未来路由能识别它（非 isPet、非全屏），与 petHot 区分
  hotspots[hotspots.length - 1].isBubble = true;
}
// 夜梦泡（round 49）：夜时段 si>=6 主菇小睡时头顶偶尔飘一个「云朵形」梦泡。
// 与情绪气泡同位置但形状区分（云朵轮廓 + 小 Z z），睡着专用语义：
//   - 不复用 ui.moodBubble 通道（moodBubbleDue 的 ev 让位逻辑属于情绪气泡，互不干扰）
//   - 无热点（睡着了叫不醒，纯观赏）；情绪气泡活着的那拍不 spawn
//   - t 由 frame() 独立衰减块独占管理，这里只更新 x/y 跟随走位，不重置 t
// 零每帧分配：复用 ui.dreamBubble 单对象，spawn 时一次赋值。
function drawHomeDreamBubble(t, si, mx, my, ms) {
  if (ui.lifted || ui.liftDrop || ui.holding || (ui.hugGlow > 0)) { return; }
  var td = todayKey();
  var b = ui.dreamBubble;
  if (!b && si >= 6 && !ui.moodBubble && dreamBubbleDue(td, si, t)) {
    ui.dreamBubble = b = { line: dreamBubbleLine(td, t), t: DREAM_BUBBLE_LIFE, w: 0, x: mx, y: my - 78 * ms };
    ctx.font = 'normal 9px ' + FONT;
    b.w = clamp(ctx.measureText(b.line).width + 26, 52, 178);
  }
  if (!b) return;
  // 只更新位置坐标，不要重置 b.t（t 由 frame() 衰减块独占管理，否则会永不清空）
  var bx = mx, by = my - 78 * ms;
  var bw = b.w || 88;
  b.x = bx; b.y = by;
  // 淡入淡出：前 0.5s 淡入、末 0.8s 淡出、中间满
  var age = DREAM_BUBBLE_LIFE - b.t;
  var fade = 1;
  if (age < 0.5) fade = age / 0.5;
  else if (b.t < 0.8) fade = b.t / 0.8;
  ctx.save();
  ctx.globalAlpha = clamp(fade, 0, 1) * 0.92;
  var bxx = bx - bw / 2;
  var byy = by - 24;
  // 云朵形小泡：3 个重叠圆弧组成云形轮廓（浅紫描边 + 近白底）
  ctx.beginPath();
  ctx.arc(bxx + bw * 0.26, byy + 14, 11, 0, Math.PI * 2);
  ctx.arc(bxx + bw * 0.5, byy + 8, 15, 0, Math.PI * 2);
  ctx.arc(bxx + bw * 0.74, byy + 14, 11, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(250,249,255,0.94)';
  ctx.fill();
  ctx.strokeStyle = '#C9BFE8';
  ctx.lineWidth = 1;
  ctx.stroke();
  // 底边封口（三弧之间的两个小缺口用小矩形补平）
  ctx.beginPath();
  ctx.moveTo(bxx + bw * 0.2, byy + 20);
  ctx.lineTo(bxx + bw * 0.8, byy + 20);
  ctx.lineTo(bxx + bw * 0.8, byy + 24);
  ctx.lineTo(bxx + bw * 0.2, byy + 24);
  ctx.closePath();
  ctx.fillStyle = 'rgba(250,249,255,0.94)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(bxx + bw * 0.2, byy + 20);
  ctx.lineTo(bxx + bw * 0.8, byy + 20);
  ctx.stroke();
  text(b.line, bx, byy + 15, 9, C.ink, 'center');
  // 右下角小 Z z 装饰（睡着专用语义）
  text('Z z', bxx + bw + 4, byy + 20, 7, '#B9AEE0', 'left');
  ctx.restore();
  // 无热点：睡着了叫不醒——纯观赏彩蛋，不注册 addHot、不与 petHot 抢命中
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
  if (!state.dayMarks || typeof state.dayMarks !== 'object') state.dayMarks = {};
  if (!state.dayMarks[td]) state.dayMarks[td] = { c: state.active || 'blue', e: todayEventIdx(), n: 0 };
  state.dayMarks[td].n = (state.dayMarks[td].n || 0) + 1;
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
// 本周高光：扫本周 7 天 dailyStats，找单日单值最高的那项；全 0 兜底「N 件小事」
// 同一周所有设备一致：用 hashStr('wkhl|'+weekKey()) 在同分候选里 tie-break
function weekHighlight() {
  var wk = weekKey();
  var keys = [];
  for (var k in (state.dailyStats || {})) if (k >= wk && k <= todayKey()) keys.push(k);
  var KIND_LABEL = { pets: '陪了它', notes: '写了便签', photos: '拍了合影', draws: '抽了盲盒' };
  var KIND_UNIT = { pets: '次', notes: '张', photos: '张', draws: '次' };
  var best = { kind: '', day: '', val: 0 };
  var ties = [];
  for (var i = 0; i < keys.length; i++) {
    var s = state.dailyStats[keys[i]] || {};
    var kd = ['pets', 'notes', 'photos', 'draws'];
    for (var j = 0; j < kd.length; j++) {
      var v = s[kd[j]] || 0;
      if (v > best.val) { best = { kind: kd[j], day: keys[i], val: v }; ties = [{ kind: kd[j], day: keys[i], val: v }]; }
      else if (v === best.val && v > 0) ties.push({ kind: kd[j], day: keys[i], val: v });
    }
  }
  var capId = state.active || (state.owned[0] && state.owned[0].cap) || 'blue';
  if (best.val <= 0) {
    // 全 0 兜底：本周累计「N 件小事」
    var total = 0;
    for (var t = 0; t < keys.length; t++) {
      var st = state.dailyStats[keys[t]] || {};
      total += (st.pets || 0) + (st.notes || 0) + (st.photos || 0) + (st.draws || 0);
    }
    if (total <= 0) total = 1;
    return { title: '这周一起慢慢过了 ' + total + ' 件小事', line: '不急，一件一件慢慢来', cap: capId, kind: 'idle' };
  }
  // tie-break：同分时按 hashStr('wkhl|'+weekKey()) 选
  var pick = ties[hashStr('wkhl|' + wk) % ties.length];
  // 星期几
  var pp = String(pick.day).split('-');
  var d0 = new Date(parseInt(pp[0], 10), parseInt(pp[1], 10) - 1, parseInt(pp[2], 10));
  var wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d0.getDay()];
  var label = KIND_LABEL[pick.kind] || '过了';
  var unit = KIND_UNIT[pick.kind] || '次';
  return {
    title: wd + label + ' ' + pick.val + ' ' + unit,
    line: '这一天，慢慢过得很用心',
    cap: capId, kind: pick.kind
  };
}
// 本月最暖回信：扫本月（当月 1 日到今天）state.letters，挑有 reply 的信
// hashStr('mwl|'+monthKey()) 决定挑最近还是最早，让本月内容稳定
function monthWarmLetter() {
  if (!Array.isArray(state.letters) || !state.letters.length) return null;
  var mk = monthKey();
  var cands = [];
  for (var i = 0; i < state.letters.length; i++) {
    var l = state.letters[i];
    if (!l || !l.reply) continue;
    var ld = String(l.d || '');
    if (ld.slice(0, 7) === mk) cands.push(l);
  }
  if (!cands.length) return null;
  // hashStr('mwl|'+monthKey()) 偶数取最近，奇数取最早
  var useLatest = (hashStr('mwl|' + mk) % 2 === 0);
  var pick = useLatest ? cands[0] : cands[cands.length - 1];
  return { msg: pick.msg || '', reply: pick.reply || '', cap: pick.cap || (state.active || 'blue'), day: pick.d || todayKey(), id: pick.id || '' };
}
// 本周（周一到现在）慢活步数，供周榜与年度报告使用
function weekStats7() {
  var wk = weekKey();
  var keys = [];
  for (var k in (state.dailyStats || {})) if (k >= wk && k <= todayKey()) keys.push(k);
  var n = 0;
  for (var i = 0; i < keys.length; i++) {
    var s = state.dailyStats[keys[i]];
    n += (s.pets || 0) + (s.notes || 0) + (s.photos || 0) + (s.draws || 0);
  }
  return n;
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
  var ct = chosenTitle();
  var wk = weekStats7();
  var nm = myName();
  return {
    d: todayKey(), c: (state.active || 'blue'), e: evIdx, et: evTitle, p: photo, b: bondIdx, a: ans,
    m: liveMood(si, true).label, v: g ? g.cap : '', w: wsh ? wsh.id : '', wl: wsh ? (wsh.lit || 0) : 0,
    t: ct ? ct.name : '', ch: todayChallenge().id,
    dt: daysTogether(), wk: wk, nm: nm ? nm : '', sg: signOf().k,
    dc: placedDecos().slice(0, DECO_MAX).map(function (d) { return d.id; })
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
  // 跨年倒计时卡：窗口内每天首次打开弹出
  var nycd2 = nyCountdown();
  if (nycd2 && tipOnce('nyCountdown:' + todayKey())) {
    var nycap = capById(state.active || 'blue');
    milestoneQueue.push({
      title: nycd2.name,
      line: nycd2.line,
      cap: nycap.id, shareKind: 'nyCountdown', shareExtra: { ny: nycd2.md }
    });
  }
}
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function capById(id) {
  for (var i = 0; i < CAPS.length; i++) if (CAPS[i].id === id) return CAPS[i];
  return CAPS[0];
}
// 当前小菇的口吻（兜底 blue）；capId 可传 id 字符串或 cap 对象
function capTone(capId) {
  var id = (capId && capId.id) ? capId.id : capId;
  return CAP_TONES[id] || CAP_TONES.blue;
}
// 个体小性格（round 43）：按 uid + 款式派生一个"小性子"，同设备同款永远一致，零存档字段。
// uid 为空时临时补一个（只改字段不调 save()，避免 boot 期提前触发 save/reportScore）；
// 实际 uid 由 myUid() 懒生成并持久化，这里只是兜底让 capNature 在 uid 还没生成时也有稳定返回。
function capNature(capId) {
  var id = (capId && capId.id) ? capId.id : capId;
  if (!id) id = 'blue';
  var uid = (state && state.uid) || '';
  if (!uid) { uid = state.uid = makeUid(); }
  return CAP_NATURES[hashStr('nature|' + uid + '|' + id) % CAP_NATURES.length];
}
// 摸菇台词：按 cap + 当天 + petCount 确定性选一条，同天同次序一致。
// round 43：约 30% 的摸菇台词换成"个体小性格"句（hashStr('petn|...') % 10 < 3），
// 其余仍是 round 13 的口吻池——保持口吻系统与历史版本逐字节兼容。
function petLine(cap) {
  var id = (cap && cap.id) ? cap.id : (state && state.active) || 'blue';
  var t = capTone(id);
  var pool = t.pet;
  var pc = (state && state.petCount) || 0;
  var nat = capNature(id);
  if (nat && nat.pet && nat.pet.length && hashStr('petn|' + todayKey() + '|' + pc) % 10 < 3) pool = nat.pet;
  return pool[hashStr('pet|' + todayKey() + '|' + pc) % pool.length];
}
// ---------- 部位级触摸（round 23）----------
// 部位台词所在的 pets 热点对象（onTouchEnd 命中后把 tap 落点记上去，petHot 内读取）
var petHotRef = null;
function zoneOfHotTap() {
  if (!petHotRef) return TOUCH_ZONES[0];
  var z = petHotRef;
  // 无落点信息（别的途径直接调 handler，如旧测试直接 fn()）：默认伞盖区
  if (!z.lastTap || typeof z.lastTap.y !== 'number') return zoneByKey('cap') || TOUCH_ZONES[0];
  return zoneOfY(z.lastTap.y, z);
}
// 从热点矩形自身推分区线（不依赖闭包里的 mx,my —— 为未来走位合并预留：
// 热点矩形本身以蘑菇当前位置注册，走位后 mx,my 换成 px,py 时分区线天然跟着走）。
// 矩形高 h = 130*ms（my-75*ms ~ my+55*ms），分区线在 my-35*ms 和 my+15*ms，
// 即比例 capLine = (75-35)/130 = 40/130，stemLine = (75+15)/130 = 90/130。
function zoneOfY(y, hot) {
  var h = hot && hot.h ? hot.h : 130;
  var capLine = hot.y + h * 40 / 130;
  var stemLine = hot.y + h * 90 / 130;
  if (y < capLine) return zoneByKey('cap') || TOUCH_ZONES[0];
  if (y < stemLine) return zoneByKey('cheek') || TOUCH_ZONES[1];
  return zoneByKey('stem') || TOUCH_ZONES[2];
}
function zoneByKey(k) {
  for (var i = 0; i < TOUCH_ZONES.length; i++) if (TOUCH_ZONES[i].k === k) return TOUCH_ZONES[i];
  return null;
}
// 部位台词：口吻前缀（capTone 保留）+ 部位句，按 (天, 部位, 当天第几次) 确定性选
function zoneLine(zone, cap, myTurn) {
  var pool = zone.lines;
  var line = pool[hashStr('touch|' + todayKey() + '|' + zone.k + '|' + myTurn) % pool.length];
  return capTone((cap && cap.id) ? cap.id : (state && state.active) || 'blue').p + '，' + line;
}
// 互动递进：把今天被摸的第几次（今天已记 pets 次数为 n，本次是第 n 次）翻成软文案前缀/后缀
function petProgressText(myTurn) {
  var todayPets = (state.dailyStats && state.dailyStats[todayKey()] && state.dailyStats[todayKey()].pets) || 0;
  var used = (typeof myTurn === 'number' && myTurn > 0) ? myTurn : todayPets;
  var out = { prefix: '', suffix: '' };
  // 第 2 次起且 <5 次：前缀一下
  if (used >= 2 && used < 5) out.prefix = '又来摸我啦 · ';
  // ≥5 次的偶数拍换这句；第 8 次的 +5 菇币 toast 由 petHot 主流程另行覆盖
  else if (used >= 5 && used % 2 === 0) out.prefix = '今天把手心都摸暖了 · ';
  var sd = (typeof state.petStreakDays === 'number') ? state.petStreakDays : 0;
  if (sd >= 3) out.suffix = '（第 ' + sd + ' 天都来陪你）';
  return out;
}
// 连续陪伴专属句（连续 ≥3 天的今天第一次摸菇时用它替代部位句，口吻前缀保留）
// 把模板里的 N 占位换成实际天数，让文案读起来自然（不显示成数值面板，只是软文案）
function streakLine(cap) {
  var sd = (typeof state.petStreakDays === 'number') ? state.petStreakDays : 0;
  var idx = hashStr('streak|' + todayKey() + '|' + sd) % STREAK_LINES.length;
  var line = STREAK_LINES[idx].replace('N', String(sd));
  return capTone((cap && cap.id) ? cap.id : (state && state.active) || 'blue').p + '，' + line;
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
  petStreakDays: 0,
  noteCount: 0,
  drawCount: 0,
  pity: 0,
  adCoinUsed: 0,
  adNoteUsed: 0,
  freeDraw: true,
  lastSign: '',
  firstDay: todayKey(),
  lastOpen: '',
  pendingMissed: null,
  missedDay: '',
  missedGap: 0,
  awaitNote: null,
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
  wish: null,
  raise: null,
  capsules: [],
  challengeDays: [],
  challengeCount: { d: '', n: 0 },
  lucky: null,
  luck: 0,
  title: '',
  mornings: [],
  sunset: null,
  comicNext: null,
  life: { wishes: 0, sunset: 0, capsules: 0, owl: false },
  dayMarks: {},
  uid: '',
  uname: '',
  mates: {},
  decoOwned: [],
  deco: [],
  nyWish: null,
  sfxOn: true,
  buzzOn: true,
  remindOn: true,
  subAskDay: '',
  outfit: { prop: '', scarf: '', bow: '', extras: [] },
  nestSent: null,
  cards: [],
  cardOwned: [],
  weatherSeen: {},
  daySnaps: [],
  petNames: {},
  numVol: 1,
  energyNotes: [],
  garden: [],
  decoUsed: {},
  // 晨睡仪式（round 54）：本地早安胶囊 {d 要拆的日期, msg 今晚的晚安句, bless 明天的祝福}，交付后清空。
  dawnCap: null
};
var saveLoadedFresh = false; // 存档损坏时本次启动用干净默认值（boot 后 toast 一次）
try {
  var raw = WX.getStorageSync(SAVE_KEY);
  if (raw && typeof raw === 'object') {
    for (var k in state) if (raw[k] !== undefined) state[k] = raw[k];
  }
} catch (e) {
  console.error(e);
  saveLoadedFresh = true; // 读取异常（损坏等）：归一化块照走，从默认值开始
}
if (!Array.isArray(state.owned)) state.owned = [];
if (!Array.isArray(state.notes)) state.notes = [];
else {
  // 多轮碎聊（round 52）：note.thread 追问数组归一化。旧 note 无 thread 视作空（逐字节兼容）；
  // 非数组清空；逐项滤掉非对象/缺 q 的项；超 2 项留最后 2 项。a 可为空字符串（还没回）。
  for (var _ntI = 0; _ntI < state.notes.length; _ntI++) {
    var _nt = state.notes[_ntI];
    if (!_nt || typeof _nt !== 'object') continue;
    if (_nt.thread) {
      if (!Array.isArray(_nt.thread)) _nt.thread = [];
      else {
        _nt.thread = _nt.thread.filter(function (t) { return t && typeof t.q === 'string'; }).slice(-2);
      }
    }
  }
}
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
if (!state.raise || typeof state.raise !== 'object') state.raise = null;
if (!Array.isArray(state.capsules)) state.capsules = [];
else state.capsules = state.capsules.filter(function (c) { return c && typeof c === 'object' && c.id; });
if (!Array.isArray(state.challengeDays)) state.challengeDays = [];
if (!state.challengeCount || typeof state.challengeCount !== 'object') state.challengeCount = { d: '', n: 0 };
if (!state.lucky || typeof state.lucky !== 'object') state.lucky = null;
if (typeof state.luck !== 'number' || state.luck < 0) state.luck = 0;
if (typeof state.title !== 'string') state.title = '';
if (!Array.isArray(state.mornings)) state.mornings = [];
if (!state.sunset || typeof state.sunset !== 'object') state.sunset = null;
if (!state.comicNext || typeof state.comicNext !== 'object') state.comicNext = null;
if (!state.life || typeof state.life !== 'object') state.life = { wishes: 0, sunset: 0, capsules: 0, owl: false };
state.life.wishes = state.life.wishes || 0;
state.life.sunset = state.life.sunset || 0;
state.life.capsules = state.life.capsules || 0;
state.life.letters = state.life.letters || 0;
state.life.owl = !!state.life.owl;
if (!state.dayMarks || typeof state.dayMarks !== 'object') state.dayMarks = {};
if (typeof state.uid !== 'string' || !state.uid) state.uid = '';
if (typeof state.uname !== 'string') state.uname = '';
// 个体小性格起名（round 43）：capId → 名字 ≤8 字。非对象兜 {}；只留合法 capId key，
// 值走 cleanText(v, 8)，清洗后为空删 key；上限 50 条，超了丢最早（按插入顺序遍历）。
if (!state.petNames || typeof state.petNames !== 'object' || Array.isArray(state.petNames)) {
  state.petNames = {};
} else {
  var _pnKeep = {};
  var _pnOrder = [];
  for (var _pnK in state.petNames) {
    if (!state.petNames.hasOwnProperty(_pnK)) continue;
    if (!isValidCap(_pnK)) continue;
    var _pnV = state.petNames[_pnK];
    if (typeof _pnV !== 'string') continue;
    _pnV = cleanText(_pnV, 8);
    if (!_pnV) continue;
    if (_pnKeep.hasOwnProperty(_pnK)) continue; // 重复 key 去重，留先出现的
    _pnKeep[_pnK] = _pnV;
    _pnOrder.push(_pnK);
  }
  while (_pnOrder.length > 50) {
    var _drop = _pnOrder.shift();
    delete _pnKeep[_drop];
  }
  state.petNames = _pnKeep;
}
if (typeof state.petStreakDays !== 'number' || state.petStreakDays < 0) state.petStreakDays = 0;
if (!state.mates || typeof state.mates !== 'object') state.mates = {};
if (!Array.isArray(state.decoOwned)) state.decoOwned = [];
else state.decoOwned = state.decoOwned.filter(function (id) { return typeof id === 'string' && id; });
if (!Array.isArray(state.deco)) state.deco = [];
normalizeDeco();
if (!state.nyWish || typeof state.nyWish !== 'object') state.nyWish = null;
if (!state.pendingMissed || typeof state.pendingMissed !== 'object' || !Array.isArray(state.pendingMissed.days)) state.pendingMissed = null;
if (typeof state.missedDay !== 'string') state.missedDay = '';
if (typeof state.missedGap !== 'number' || state.missedGap < 0) state.missedGap = 0;
// 离线时间胶囊（round 22）归一化：非对象 / 缺 d → null
if (state.awaitNote && typeof state.awaitNote === 'object' && typeof state.awaitNote.d === 'string' && state.awaitNote.d) {
  if (typeof state.awaitNote.read !== 'boolean') state.awaitNote.read = false;
  if (typeof state.awaitNote.gap !== 'number' || state.awaitNote.gap < 0) state.awaitNote.gap = 0;
  if (typeof state.awaitNote.from !== 'string') state.awaitNote.from = '';
  if (typeof state.awaitNote.mini !== 'string') state.awaitNote.mini = '';
  if (!Array.isArray(state.awaitNote.picks)) state.awaitNote.picks = [];
  else state.awaitNote.picks = state.awaitNote.picks.filter(function (s) { return typeof s === 'string' && s; }).slice(0, 2);
} else {
  state.awaitNote = null;
}
if (!Array.isArray(state.mornings)) state.mornings = [];
else state.mornings = state.mornings.filter(function (m) { return m && typeof m === 'object' && m.id; });
if (typeof state.sfxOn !== 'boolean') state.sfxOn = true;
if (typeof state.buzzOn !== 'boolean') state.buzzOn = true;
if (typeof state.remindOn !== 'boolean') state.remindOn = true;
if (typeof state.subAskDay !== 'string') state.subAskDay = '';
if (!state.outfit || typeof state.outfit !== 'object') state.outfit = { prop: '', scarf: '', bow: '', extras: [] };
if (typeof state.outfit.prop !== 'string') state.outfit.prop = '';
if (typeof state.outfit.scarf !== 'string') state.outfit.scarf = '';
if (typeof state.outfit.bow !== 'string') state.outfit.bow = '';
if (!Array.isArray(state.outfit.extras)) state.outfit.extras = [];
else state.outfit.extras = state.outfit.extras.filter(function (id) { return typeof id === 'string' && id && wardrobeById(id); });
if (!state.nestSent || typeof state.nestSent !== 'object' || !state.nestSent.xid) state.nestSent = null;
else { if (typeof state.nestSent.xid !== 'string') state.nestSent = null; }
if (!Array.isArray(state.cards)) state.cards = [];
else state.cards = state.cards.filter(function (s) { return typeof s === 'string' && s; }).slice(-200);
if (!Array.isArray(state.cardOwned)) state.cardOwned = [];
else state.cardOwned = state.cardOwned.filter(function (id) { return typeof id === 'string' && id; });
// 天气收藏册（round 29）归一化：非对象兜底 {}；只留 WEATHER 四款合法 key；每项 {d:字符串日期, n:非负数}
if (!state.weatherSeen || typeof state.weatherSeen !== 'object') state.weatherSeen = {};
else {
  var _wbKeep = {};
  for (var _wbI = 0; _wbI < WEATHER.length; _wbI++) {
    var _wbK = WEATHER[_wbI].k;
    var _wbRow = state.weatherSeen[_wbK];
    if (_wbRow && typeof _wbRow === 'object') {
      var _wbD = (typeof _wbRow.d === 'string' && _wbRow.d) ? _wbRow.d : '';
      var _wbN = (typeof _wbRow.n === 'number' && _wbRow.n > 0) ? Math.floor(_wbRow.n) : 1;
      if (_wbD) _wbKeep[_wbK] = { d: _wbD, n: _wbN };
    }
  }
  state.weatherSeen = _wbKeep;
}
// 那年今日快照流归一化：数组兜底 + 逐项过滤（d=YYYY-MM-DD、c 字符串、n 非负数）+ 按 d 去重排序 + 上限 366
if (!Array.isArray(state.daySnaps)) state.daySnaps = [];
else {
  var _ysClean = [];
  var _ysSeen = {};
  for (var _ysi = 0; _ysi < state.daySnaps.length; _ysi++) {
    var _ysr = state.daySnaps[_ysi];
    if (!_ysr || typeof _ysr !== 'object') continue;
    if (typeof _ysr.d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(_ysr.d)) continue;
    if (typeof _ysr.c !== 'string' || !_ysr.c) _ysr.c = 'blue';
    if (typeof _ysr.n !== 'number' || _ysr.n < 0 || !isFinite(_ysr.n)) _ysr.n = 0;
    if (_ysSeen[_ysr.d]) continue;
    _ysSeen[_ysr.d] = true;
    _ysClean.push({ d: _ysr.d, c: _ysr.c, n: _ysr.n });
  }
  _ysClean.sort(function (a, b) { return a.d < b.d ? -1 : (a.d > b.d ? 1 : 0); });
  state.daySnaps = _ysClean.slice(-366);
}
// 氛围白噪音量（round 35）：0~1 之间的衰减系数，默认 1；暂不暴露 UI，引擎统一乘它
if (typeof state.numVol !== 'number' || isNaN(state.numVol)) state.numVol = 1;
else if (state.numVol < 0) state.numVol = 0;
else if (state.numVol > 1) state.numVol = 1;
// 情绪收纳（round 34）归一化：数组兜底 + 逐项过滤（id 字符串 / msg 非空 / d 匹配日期）+ 按 id 去重 + 20 条上限
if (!Array.isArray(state.energyNotes)) state.energyNotes = [];
else {
  var _enClean = [];
  var _enSeen = {};
  for (var _eni = 0; _eni < state.energyNotes.length; _eni++) {
    var _enr = state.energyNotes[_eni];
    if (!_enr || typeof _enr !== 'object') continue;
    if (typeof _enr.id !== 'string' || !_enr.id) continue;
    if (typeof _enr.msg !== 'string' || !_enr.msg) continue;
    if (typeof _enr.d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(_enr.d)) continue;
    if (_enSeen[_enr.id]) continue;
    _enSeen[_enr.id] = true;
    _enClean.push({
      id: _enr.id,
      msg: String(_enr.msg).slice(0, 40),
      d: _enr.d,
      day: (typeof _enr.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(_enr.day)) ? _enr.day : addDays(_enr.d, 1),
      reply: (typeof _enr.reply === 'string') ? _enr.reply : ''
    });
  }
  state.energyNotes = _enClean.slice(-20);
}
// 窗台小花园（round 45）归一化：非数组 → []；逐项校验 k 合法、day/water 日期格式（缺 water 兜 day）；超 2 盆留最早种的 2 只。
if (!Array.isArray(state.garden)) state.garden = [];
else {
  var _gdClean = [];
  var _gdK = {};
  for (var _gdi = 0; _gdi < state.garden.length; _gdi++) {
    var _g = state.garden[_gdi];
    if (!_g || typeof _g !== 'object') continue;
    if (typeof _g.k !== 'string' || !gardenFlowerK(_g.k)) continue;
    if (typeof _g.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(_g.day)) continue;
    var _gdWater = (typeof _g.water === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(_g.water)) ? _g.water : _g.day;
    _gdClean.push({ k: _g.k, day: _g.day, water: _gdWater });
  }
  state.garden = _gdClean.slice(0, 2);
}
// 家具使用痕（round 50）归一化：非对象兜 {}；只留 DECOS 合法 id 的 key；值须正整数（0 或负数剔除）。
// 计数为 tap 时自增（tap handler 不 save，等下一次任意 save 自然捎上），19 款天然封顶无对象膨胀。
if (!state.decoUsed || typeof state.decoUsed !== 'object' || Array.isArray(state.decoUsed)) state.decoUsed = {};
else {
  var _duKeep = {};
  for (var _duI = 0; _duI < DECOS.length; _duI++) {
    var _duId = DECOS[_duI].id;
    var _duN = state.decoUsed[_duId];
    if (typeof _duN === 'number' && isFinite(_duN) && _duN >= 1) _duKeep[_duId] = Math.floor(_duN);
  }
  state.decoUsed = _duKeep;
}
// 晨睡仪式（round 54）归一化：早安胶囊非对象 / d 非日期 / msg、bless 非法字符串 → null（脏数据直接丢弃）。
if (state.dawnCap && typeof state.dawnCap === 'object' && !Array.isArray(state.dawnCap)) {
  var _dc = state.dawnCap;
  if (typeof _dc.d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(_dc.d)) state.dawnCap = null;
  else if (typeof _dc.msg !== 'string' || !_dc.msg) state.dawnCap = null;
  else if (typeof _dc.bless !== 'string' || !_dc.bless) state.dawnCap = null;
  else state.dawnCap = { d: _dc.d, msg: _dc.msg.slice(0, 40), bless: _dc.bless.slice(0, 24) };
} else state.dawnCap = null;
function save() {
  try { syncTitles(); } catch (e) {}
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
  if (kind === 'raise') {
    return '想和你一起养一只「' + capById(extra.cap).name + '」，一起照顾它吧';
  }
  if (kind === 'raiseJoin') {
    return '我答应和你一起养「' + capById(extra.cap).name + '」啦，今天先给它浇了水';
  }
  if (kind === 'raiseCare') {
    return '今天照顾了我们合养的「' + capById(extra.cap).name + '」，成长值 +1';
  }
  if (kind === 'capsule') {
    var op = String(extra.open || '').slice(5).replace('-', '/');
    return '给你封了一封慢递信' + (op ? '，' + op + ' 再拆开' : '，到那天再拆开');
  }
  if (kind === 'capsuleOpen') return '我拆开了一封慢递信：' + String(extra.msg || '写给未来的自己').slice(0, 20);
  if (kind === 'challenge') {
    var ch = challengeById(extra.ch) || todayChallenge();
    return '今日小挑战：' + ch.title + '，一起来打卡吧';
  }
  if (kind === 'lucky') return '我想要「' + capById(extra.wcap).name + '」，能借我一点好运吗？';
  if (kind === 'luckBack') return '借你一点好运，愿「' + capById(extra.wcap).name + '」早点来到你菇窝';
  if (kind === 'compatQuiz') return '默契问答：猜猜我最近的三件小事，看看我们有多默契';
  if (kind === 'compatQuizResult') return '我们的默契度是 ' + (extra.pct || 0) + '%，你也来测一测吧';
  if (kind === 'comic') return '我的小菇四格小剧场：' + String(extra.line || '').slice(0, 20);
  if (kind === 'comicNext') return '我帮你的小剧场接了下一格：' + String(extra.next || '').slice(0, 20);
  if (kind === 'night') return '晚安：' + String(extra.msg || '今天辛苦啦').slice(0, 24);
  if (kind === 'morning') return '早安回信：' + String(extra.msg || '新的一天慢慢来').slice(0, 24);
  // 晨睡仪式（round 54）：早安胶囊分享标题
  if (kind === 'dawn') return '早安 · ' + String(extra.bless || '愿今天慢慢来').slice(0, 24);
  if (kind === 'sunset') return '一起来看今天的橘子日落吧，坐一会儿就好';
  if (kind === 'sunsetJoin') return '我陪你看了日落，今天的天空真好看';
  if (kind === 'month') return '我的 ' + String(extra.m || '').slice(5).replace('-', ' ') + ' 月慢日子手账';
  if (kind === 'year') return '我的 ' + (extra.y || new Date().getFullYear()) + ' 年慢日子报告，慢慢走过这一年';
  if (kind === 'sign') return '今日一签「' + (signById(extra.sg) ? signById(extra.sg).t : signOf().t) + '」：' + (signById(extra.sg) ? signById(extra.sg).n : signOf().n);
  if (kind === 'weather') {
    var wW = weatherById(extra.k) || todayWeather();
    return '今天 ' + wW.g + ' ' + wW.name + ' · 和小菇一起遇过的第 ' + (extra.n || 1) + ' 次';
  }
  if (kind === 'nyCountdown') {
    var nyc = nyCountdownOf(extra.ny);
    return nyc ? (nyc.md === '01-01' ? '新年第一天，「小菇的慢日子」也开工啦' : nyc.name + '：' + nyc.line) : '一张来自一年的尾巴的跨年卡';
  }
  if (kind === 'nyWish') return '我的新年愿望：「' + String(extra.msg || '新的一年，也慢慢来').slice(0, 24) + '」来捞一捞吧';
  if (kind === 'nyBless') return '捞到你的新年愿望啦：' + String(extra.msg || '新的一年也会慢慢好起来的').slice(0, 24);
  if (kind === 'nestInvite') return '帮我布置一下菇窝吧，从你的小物件里挑一件心意';
  if (kind === 'nestDone') return '给你菇窝添了一件小物件：「' + (decoById(extra.did) ? decoById(extra.did).name : '小地毯') + '」，快去看看';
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
  if (kind === 'milestone' && extra && extra.egg) return '深夜的小菇 · ' + cap.name + ' 陪你一起醒着';
  if (kind === 'milestone' && extra && extra.ly) return '翻开 ' + (extra.n || 30) + ' 天前的今天：' + cap.name + ' 那时还在慢慢过日子';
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
  if (kind === 'diary') return '看看 ' + cap.name + ' 今天慢慢过完的一天';
  if (kind === 'calm') return cap.name + ' 的安静片刻，不赶时间也很好';
  if (kind === 'missed') return '我不在的 ' + (extra.n || 1) + ' 天，' + cap.name + ' 也有好好过日子';
  if (kind === 'await') return '我离开的 ' + (extra.n || 1) + ' 天，' + cap.name + ' 一直在等我';
  if (kind === 'life') return '翻到 ' + dayLabel(extra.d || todayKey()) + ' · 和小菇的一页流水册';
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
// ---------- 分享卡：按场景自动生成 5:4 分享图 + 二维码 ----------
var QR_RS_L = [
  [1, 26, 19],
  [1, 44, 34],
  [1, 70, 55],
  [1, 100, 80],
  [1, 134, 108],
  [2, 86, 68],
  [2, 98, 78],
  [2, 121, 97],
  [2, 146, 116],
  [2, 86, 68, 2, 87, 69],
  [4, 101, 81],
  [2, 116, 92, 2, 117, 93],
  [4, 133, 107],
  [3, 145, 115, 1, 146, 116],
  [5, 109, 87, 1, 110, 88]
];
var QR_ALIGN = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
  [6, 34, 62],
  [6, 26, 46, 66],
  [6, 26, 48, 70]
];
function qrGfMul(a, b) {
  var r = 0;
  while (b) {
    if (b & 1) r ^= a;
    a <<= 1;
    if (a & 0x100) a ^= 0x11d;
    b >>= 1;
  }
  return r;
}
function qrGenPoly(deg) {
  var g = [1];
  for (var i = 0; i < deg; i++) {
    var ng = [];
    for (var j = 0; j < g.length + 1; j++) ng.push(0);
    var root = 1;
    for (var r = 0; r < i; r++) root = qrGfMul(root, 2);
    for (var k = 0; k < g.length; k++) {
      ng[k] ^= g[k];
      ng[k + 1] ^= qrGfMul(g[k], root);
    }
    g = ng;
  }
  return g;
}
function qrDataCapacity(v) {
  var row = QR_RS_L[v - 1];
  var total = 0;
  for (var i = 0; i < row.length; i += 3) total += row[i] * row[i + 2];
  return total;
}
function qrPickVersion(len) {
  for (var v = 1; v <= 15; v++) {
    var needBits = 4 + (v < 10 ? 8 : 16) + len * 8;
    if (Math.ceil(needBits / 8) <= qrDataCapacity(v)) return v;
  }
  return 0;
}
function qrVersionBits(v) {
  var rem = v;
  for (var i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  return (v << 12) | rem;
}
function qrFormatBits(mask) {
  // 纠错等级 L = 01
  var data = (1 << 3) | mask;
  var d = data << 10;
  var g = 0x537;
  for (var i = 14; i >= 10; i--) {
    if (d & (1 << i)) d ^= g << (i - 10);
  }
  return ((data << 10) | d) ^ 0x5412;
}
function qrEncode(text) {
  var str = String(text == null ? '' : text);
  var bytes = [];
  for (var i = 0; i < str.length; i++) {
    var ch = str.charCodeAt(i);
    if (ch < 0x80) bytes.push(ch);
    else if (ch < 0x800) { bytes.push(0xc0 | (ch >> 6), 0x80 | (ch & 63)); }
    else { bytes.push(0xe0 | (ch >> 12), 0x80 | ((ch >> 6) & 63), 0x80 | (ch & 63)); }
  }
  var v = qrPickVersion(bytes.length);
  if (!v) return null;
  var countBits = v < 10 ? 8 : 16;
  var bits = [];
  function put(val, n) { for (var b = n - 1; b >= 0; b--) bits.push((val >> b) & 1); }
  put(4, 4);
  put(bytes.length, countBits);
  for (var bi = 0; bi < bytes.length; bi++) put(bytes[bi], 8);
  var capBits = qrDataCapacity(v) * 8;
  put(0, Math.min(4, capBits - bits.length));
  while (bits.length % 8) bits.push(0);
  var dataWords = [];
  for (var w = 0; w < bits.length; w += 8) {
    var bv = 0;
    for (var q = 0; q < 8; q++) bv = (bv << 1) | bits[w + q];
    dataWords.push(bv);
  }
  var pad = 0xec;
  while (dataWords.length < qrDataCapacity(v)) { dataWords.push(pad); pad = pad === 0xec ? 0x11 : 0xec; }
  var row = QR_RS_L[v - 1];
  var blocks = [];
  var idx = 0;
  var ecLen = row[1] - row[2];
  var gen = qrGenPoly(ecLen);
  for (var r = 0; r < row.length; r += 3) {
    var nb = row[r], nd = row[r + 2];
    for (var j = 0; j < nb; j++) {
      var dat = dataWords.slice(idx, idx + nd);
      idx += nd;
      var rem = dat.concat([]);
      for (var z = 0; z < ecLen; z++) rem.push(0);
      for (var p = 0; p < dat.length; p++) {
        var factor = rem[p];
        if (factor) {
          for (var g = 0; g < gen.length; g++) rem[p + g] ^= qrGfMul(gen[g], factor);
        }
      }
      blocks.push({ d: dat, e: rem.slice(dat.length) });
    }
  }
  var maxD = 0, maxE = 0;
  for (var m = 0; m < blocks.length; m++) {
    if (blocks[m].d.length > maxD) maxD = blocks[m].d.length;
    if (blocks[m].e.length > maxE) maxE = blocks[m].e.length;
  }
  var codewords = [];
  for (var a = 0; a < maxD; a++) for (var m2 = 0; m2 < blocks.length; m2++) if (a < blocks[m2].d.length) codewords.push(blocks[m2].d[a]);
  for (var b = 0; b < maxE; b++) for (var m3 = 0; m3 < blocks.length; m3++) if (b < blocks[m3].e.length) codewords.push(blocks[m3].e[b]);

  var n = 17 + 4 * v;
  var mat = [], res = [];
  for (var y = 0; y < n; y++) {
    mat.push([]); res.push([]);
    for (var x = 0; x < n; x++) { mat[y].push(0); res[y].push(0); }
  }
  function setFn(rr, cc, val) { if (rr >= 0 && rr < n && cc >= 0 && cc < n) { mat[rr][cc] = val; res[rr][cc] = 1; } }
  function finder(r0, c0) {
    for (var r1 = -1; r1 <= 7; r1++) for (var c1 = -1; c1 <= 7; c1++) {
      var r2 = r0 + r1, c2 = c0 + c1;
      if (r2 < 0 || r2 >= n || c2 < 0 || c2 >= n) continue;
      var inRing = r1 >= 0 && r1 <= 6 && c1 >= 0 && c1 <= 6;
      var dark = inRing && ((r1 === 0 || r1 === 6 || c1 === 0 || c1 === 6) || (r1 >= 2 && r1 <= 4 && c1 >= 2 && c1 <= 4));
      setFn(r2, c2, dark ? 1 : 0);
    }
  }
  finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
  for (var ti = 8; ti < n - 8; ti++) {
    setFn(6, ti, (ti % 2 === 0) ? 1 : 0);
    setFn(ti, 6, (ti % 2 === 0) ? 1 : 0);
  }
  var ap = QR_ALIGN[v - 1];
  for (var ai = 0; ai < ap.length; ai++) for (var aj = 0; aj < ap.length; aj++) {
    var ar = ap[ai], ac = ap[aj];
    if ((ar < 8 && ac < 8) || (ar < 8 && ac > n - 9) || (ar > n - 9 && ac < 8)) continue;
    for (var dr = -2; dr <= 2; dr++) for (var dc = -2; dc <= 2; dc++) {
      setFn(ar + dr, ac + dc, (Math.max(Math.abs(dr), Math.abs(dc)) !== 1) ? 1 : 0);
    }
  }
  // 预留格式信息 / 版本信息区域
  for (var fi = 0; fi <= 5; fi++) setFn(fi, 8, 0);
  setFn(7, 8, 0);
  setFn(8, 8, 0);
  setFn(8, 7, 0);
  for (var fi2 = 9; fi2 <= 14; fi2++) setFn(8, 14 - fi2, 0);
  for (var fj = 0; fj <= 7; fj++) setFn(8, n - 1 - fj, 0);
  for (var fk = 8; fk <= 14; fk++) setFn(n - 15 + fk, 8, 0);
  setFn(n - 8, 8, 1);
  if (v >= 7) {
    for (var vi = 0; vi < 18; vi++) {
      setFn(Math.floor(vi / 3), vi % 3 + n - 11, 0);
      setFn(vi % 3 + n - 11, Math.floor(vi / 3), 0);
    }
  }
  // 数据模块蛇形填充
  var bitIdx = 0;
  var totalBits = codewords.length * 8;
  var dir = -1;
  for (var col = n - 1; col >= 1; col -= 2) {
    if (col === 6) col = 5;
    for (var probe = 0; probe < n; probe++) {
      var row2 = dir === -1 ? n - 1 - probe : probe;
      for (var k2 = 0; k2 < 2; k2++) {
        var cc2 = col - k2;
        if (res[row2][cc2]) continue;
        var bit = 0;
        if (bitIdx < totalBits) {
          bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        mat[row2][cc2] = bit;
      }
    }
    dir = -dir;
  }
  function maskFn(mask, r3, c3) {
    switch (mask) {
      case 0: return (r3 + c3) % 2 === 0;
      case 1: return r3 % 2 === 0;
      case 2: return c3 % 3 === 0;
      case 3: return (r3 + c3) % 3 === 0;
      case 4: return (Math.floor(r3 / 2) + Math.floor(c3 / 3)) % 2 === 0;
      case 5: return ((r3 * c3) % 2) + ((r3 * c3) % 3) === 0;
      case 6: return (((r3 * c3) % 2) + ((r3 * c3) % 3)) % 2 === 0;
      default: return (((r3 + c3) % 2) + ((r3 * c3) % 3)) % 2 === 0;
    }
  }
  function applyMask(mask) {
    var out = [];
    for (var y1 = 0; y1 < n; y1++) out.push(mat[y1].slice());
    for (var y2 = 0; y2 < n; y2++) for (var x2 = 0; x2 < n; x2++) {
      if (!res[y2][x2] && maskFn(mask, y2, x2)) out[y2][x2] ^= 1;
    }
    var fb = qrFormatBits(mask);
    for (var i1 = 0; i1 <= 5; i1++) out[i1][8] = (fb >> i1) & 1;
    out[7][8] = (fb >> 6) & 1;
    out[8][8] = (fb >> 7) & 1;
    out[8][7] = (fb >> 8) & 1;
    for (var i2 = 9; i2 <= 14; i2++) out[8][14 - i2] = (fb >> i2) & 1;
    for (var j1 = 0; j1 <= 7; j1++) out[8][n - 1 - j1] = (fb >> j1) & 1;
    for (var k1 = 8; k1 <= 14; k1++) out[n - 15 + k1][8] = (fb >> k1) & 1;
    out[n - 8][8] = 1;
    if (v >= 7) {
      var vb = qrVersionBits(v);
      for (var j2 = 0; j2 < 18; j2++) {
        var mod2 = (vb >> j2) & 1;
        out[j2 % 3 + n - 11][Math.floor(j2 / 3)] = mod2;
        out[Math.floor(j2 / 3)][j2 % 3 + n - 11] = mod2;
      }
    }
    return out;
  }
  function hasFinderLike(arr, i3) {
    if (i3 + 6 >= arr.length) return false;
    if (!(arr[i3] && !arr[i3 + 1] && arr[i3 + 2] && arr[i3 + 3] && arr[i3 + 4] && !arr[i3 + 5] && arr[i3 + 6])) return false;
    var before = i3 - 4 >= 0 && !arr[i3 - 1] && !arr[i3 - 2] && !arr[i3 - 3] && !arr[i3 - 4];
    var after = i3 + 10 < arr.length && !arr[i3 + 7] && !arr[i3 + 8] && !arr[i3 + 9] && !arr[i3 + 10];
    return before || after;
  }
  function penalty(m) {
    var score = 0;
    for (var y3 = 0; y3 < n; y3++) {
      var run = 1;
      for (var x3 = 1; x3 < n; x3++) {
        if (m[y3][x3] === m[y3][x3 - 1]) { run++; if (run === 5) score += 3; else if (run > 5) score++; }
        else run = 1;
      }
      for (var x4 = 0; x4 < n; x4++) if (hasFinderLike(m[y3], x4)) { score += 40; break; }
    }
    for (var x5 = 0; x5 < n; x5++) {
      var run2 = 1;
      for (var y4 = 1; y4 < n; y4++) {
        if (m[y4][x5] === m[y4 - 1][x5]) { run2++; if (run2 === 5) score += 3; else if (run2 > 5) score++; }
        else run2 = 1;
      }
      var colArr = [];
      for (var y5 = 0; y5 < n; y5++) colArr.push(m[y5][x5]);
      for (var y6 = 0; y6 < n; y6++) if (hasFinderLike(colArr, y6)) { score += 40; break; }
    }
    for (var by1 = 0; by1 < n - 1; by1++) for (var bx1 = 0; bx1 < n - 1; bx1++) {
      var v0 = m[by1][bx1];
      if (v0 === m[by1][bx1 + 1] && v0 === m[by1 + 1][bx1] && v0 === m[by1 + 1][bx1 + 1]) score += 3;
    }
    var dark = 0;
    for (var yy3 = 0; yy3 < n; yy3++) for (var xx3 = 0; xx3 < n; xx3++) if (m[yy3][xx3]) dark++;
    score += Math.floor(Math.abs(dark * 100 / (n * n) - 50) / 5) * 10;
    return score;
  }
  var best = null, bestMask = 0, bestScore = Infinity;
  for (var mk = 0; mk < 8; mk++) {
    var cand = applyMask(mk);
    var sc = penalty(cand);
    if (sc < bestScore) { bestScore = sc; best = cand; bestMask = mk; }
  }
  return { version: v, size: n, mask: bestMask, matrix: best };
}
function drawQR(x, y, size, text, color) {
  var qr = qrEncode(text);
  if (!qr) return false;
  var n = qr.size;
  var quiet = 3;
  var total = n + quiet * 2;
  var ms = Math.max(1, Math.floor(size / total));
  var real = ms * total;
  var ox = x + Math.floor((size - real) / 2);
  var oy = y + Math.floor((size - real) / 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(ox, oy, real, real);
  ctx.fillStyle = color || '#4A3B32';
  for (var r = 0; r < n; r++) {
    var row = qr.matrix[r];
    for (var c = 0; c < n; c++) {
      if (row[c]) ctx.fillRect(ox + (quiet + c) * ms, oy + (quiet + r) * ms, ms, ms);
    }
  }
  return true;
}
// 二维码内的紧凑分享口令：GUGU1:scene=...&cap=...&d=...（总量控制在 96 字节内，二维码最多 version 5，保证小尺寸可扫）
var QR_FIELD_KEYS = ['gid', 'lid', 'wid', 'xid', 'rid', 'qid', 'ch', 'goal', 'wk', 'rc', 'wcap', 'want', 'with', 'host', 'id', 'md', 'ny', 'open', 'ev', 'ei', 'qi', 'e', 'pct', 'mine', 'acts', 'ans', 'days', 'm', 'act', 'a', 'next', 'line', 'lines', 'msg', 'wish', 'text', 'u', 'nm', 'did', 'dc', 'n', 'k', 'bless'];
var QR_SHORT_KEYS = { line: 1, msg: 1, text: 1, a: 1, wish: 1, lines: 1, next: 1, nm: 1, bless: 1 };
function qrShareQuery(kind, extra, fullQuery) {
  extra = extra || {};
  var prefix = 'GUGU1:';
  // 总量控制在 96 字节内（含前缀），二维码最多 version 5（37 模块），在分享卡上足够大
  var maxLen = 96;
  if (fullQuery && prefix.length + fullQuery.length <= maxLen) return prefix + fullQuery;
  var cap = extra.cap ? extra.cap : (state.active || 'blue');
  var d = extra.d ? extra.d : todayKey();
  var q = 'scene=' + enc(kind) + '&cap=' + enc(cap) + '&d=' + enc(d);
  for (var i = 0; i < QR_FIELD_KEYS.length; i++) {
    var k = QR_FIELD_KEYS[i];
    if (extra[k] === undefined || extra[k] === null || extra[k] === '') continue;
    var val = String(extra[k]);
    var head = '&' + k + '=';
    var part = head + enc(val);
    var left = maxLen - prefix.length - q.length;
    if (part.length <= left) { q += part; continue; }
    if (QR_SHORT_KEYS[k]) {
      var budget = left - head.length - 6;
      if (budget < 12) continue;
      var cut = '';
      for (var ci = 0; ci < val.length; ci++) {
        var trial = cut + val.charAt(ci);
        if (enc(trial).length > budget) break;
        cut = trial;
      }
      if (cut) q += head + enc(cut);
    }
  }
  return prefix + q;
}
function parseShareCode(text) {
  if (!text) return null;
  var str = String(text);
  // 实体菇菇卡：GUGUC- 开头走兑换分流，不经 handleLaunchQuery
  if (str.indexOf('GUGUC-') >= 0) return { scene: '__card', code: str };
  var idx = str.indexOf('GUGU1:');
  if (idx >= 0) str = str.slice(idx + 6);
  else {
    var si = str.indexOf('scene=');
    if (si < 0) return null;
    str = str.slice(si);
  }
  var out = {};
  var parts = str.split('&');
  for (var i = 0; i < parts.length; i++) {
    var eq = parts[i].indexOf('=');
    if (eq <= 0) continue;
    var k = parts[i].slice(0, eq);
    out[k] = parts[i].slice(eq + 1);
  }
  if (!out.scene) return null;
  return out;
}
function scanShareCode() {
  if (!WX.scanCode) { showToast('当前环境暂不支持扫码，先在聊天里点开好友的分享卡吧'); return; }
  try {
    WX.scanCode({
      onlyFromCamera: false,
      success: function (res) {
        var raw = res && (res.result || res.path || res.rawData);
        var q = parseShareCode(raw);
        if (!q) { showToast('这张码不是小菇的分享码哦'); return; }
        if (q.scene === '__card') { redeemCard(raw); return; }
        handledQueryKey = '';
        handleLaunchQuery(q);
      },
      fail: function () {}
    });
  } catch (e) { showToast('扫码没有成功，再试一次吧'); }
}

// ---------- 实体菇菇卡：GUGUC-XXXXXXXX-T-YY 卡密兑换 ----------
// 卡密格式：GUGUC-<8位大写字母数字>-<1位类型A-D>-<2位校验>
// 校验码 = ('0' + hashStr(<8位核心><类型>) % 97).slice(-2)
// redeemCard 归一化输入（大写、忽略多余连字符）后校验、去重、发奖。
function cardNormalize(s) {
  if (!s) return '';
  var t = String(s).toUpperCase().replace(/\s+/g, '');
  // 只保留 GUGUC 与字母数字段
  var i = t.indexOf('GUGUC-');
  if (i < 0) i = t.indexOf('GUGUC');
  if (i < 0) return '';
  t = t.slice(i);
  // 去掉所有连字符后按段拆：GUGUC + 8 位 + 类型 + 2 位
  var clean = t.replace(/-/g, '');
  if (clean.indexOf('GUGUC') !== 0) return '';
  var body = clean.slice(5); // 去掉 GUGUC
  if (body.length < 11) return '';
  var core = body.slice(0, 8);
  var type = body.slice(8, 9);
  var check = body.slice(9, 11);
  return 'GUGUC-' + core + '-' + type + '-' + check;
}
function cardCheck(s) {
  var norm = cardNormalize(s);
  if (!norm) return { ok: false };
  var parts = norm.split('-'); // [GUGUC, core, type, check]
  var core = parts[1], type = parts[2], check = parts[3];
  if (!/^[0-9A-Z]{8}$/.test(core)) return { ok: false };
  if (type !== 'A' && type !== 'B' && type !== 'C' && type !== 'D') return { ok: false };
  var expect = ('0' + (hashStr(core + type) % 97)).slice(-2);
  if (check !== expect) return { ok: false, norm: norm };
  return { ok: true, norm: norm, type: type };
}
function redeemCard(code) {
  var c = cardCheck(code);
  if (!c || !c.ok) { showToast('这不是有效的小菇卡密哦'); playSfx('error'); return false; }
  if (!Array.isArray(state.cards)) state.cards = [];
  if (state.cards.indexOf(c.norm) >= 0) { showToast('这张卡用过啦'); return false; }
  var r = CARD_REWARDS[c.type];
  if (!r) { showToast('这张卡好像不太对'); return false; }
  if (r.grant) {
    if (!Array.isArray(state.cardOwned)) state.cardOwned = [];
    if (state.cardOwned.indexOf(r.grant) < 0) state.cardOwned.push(r.grant);
    showToast('兑换成功：' + r.name + '（衣帽间可戴上）');
  } else if (r.coins) {
    state.coins += r.coins;
    showToast('兑换成功：' + r.name + ' · +' + r.coins + ' 菇币');
  }
  if (r.luck) {
    state.luck = Math.min(9, (state.luck || 0) + (r.luck || 0));
  }
  state.cards.push(c.norm);
  if (state.cards.length > 200) state.cards = state.cards.slice(-200);
  save();
  burst(187, H - navH - 140, '#F5D98B', 14);
  playSfx('coin');
  buzz('light');
  return true;
}
function openRedeemPanel() { closeOtherPanels(); ui.panel = 'redeem'; }
function drawRedeemPanel(t) {
  var cardH = Math.min(420, Math.max(320, H - navH - 96));
  var cardY = clamp(Math.round((H - cardH) / 2), 70, 110);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('实体菇菇卡', '买到的实体卡上有一串 GUGUC 卡密', cardY + 26);
  text('刮开涂层、扫码或手输卡密，就能兑一份限定小礼。', 187, cardY + 64, 10.5, C.ink2, 'center');
  text('一张卡一机一兑，重复兑换会被拒绝。', 187, cardY + 82, 9.5, '#B0A99A', 'center');
  // 说明卡：格式 GUGUC-XXXXXXXX-T-YY
  fillRR(44, cardY + 104, 287, 44, 10, '#FBF4E8', '#EFE3C6', 1);
  text('卡密示例', 187, cardY + 120, 10, C.ink2, 'center');
  text('GUGUC-AB3K9X7Z-A-YY', 187, cardY + 138, 12, C.ink, 'center', 'bold');
  var by = cardY + 168;
  if (WX.scanCode) {
    drawButton(44, by, 138, 38, '扫卡上的码', C.pink, '#FFFFFF', 11.5, function () { scanShareCode(); });
    drawButton(194, by, 137, 38, '手输卡密', '#EAF1E5', '#597A5C', 11.5, function () {
      askText('输入卡密', 'GUGUC-XXXXXXXX-T-YY', function (t2) { redeemCard(t2); }, '');
    });
  } else {
    drawButton(64, by, 247, 38, '手输卡密', '#EAF1E5', '#597A5C', 11.5, function () {
      askText('输入卡密', 'GUGUC-XXXXXXXX-T-YY', function (t2) { redeemCard(t2); }, '');
    });
  }
  drawButton(44, by + 56, 138, 30, '发一张分享卡', '#F8E9E1', '#B06D5F', 10.5, function () { doShare('daily'); });
  drawButton(194, by + 56, 137, 30, '关闭', '#EFE4D6', C.ink, 11, function () { closeOtherPanels(); playSfx('close'); });
  drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); playSfx('close'); });
}

// 每个分享场景对应一张自动生成的 5:4 分享卡（含小菇、场景、文案与二维码）
function shareCardSpec(kind, extra) {
  extra = extra || {};
  var slot = SLOTS[slotIndex(new Date().getHours())];
  var scene = slot.scene;
  var activeId = extra.cap || state.active || 'blue';
  var active = capById(activeId);
  var single = function (capId, opts) { return [{ id: capId, dx: 0, s: 0.64, opts: opts || wearOpts({ mood: 'happy' }) }]; };
  var pair = function (aId, bId) { return [{ id: aId, dx: -74, s: 0.52, opts: wearOpts({ mood: 'happy' }) }, { id: bId, dx: 74, s: 0.52, opts: { mood: 'happy' } }]; };
  var spec = shareCardBaseSpec(slot, activeId, single);
  shareCardApplyKind(spec, kind, extra, { slot: slot, scene: scene, activeId: activeId, active: active, single: single, pair: pair });
  return spec;
}
// 默认卡面：当前时段 + 当前小菇
function shareCardBaseSpec(slot, activeId, single) {
  return {
    scene: slot.scene,
    caps: single(activeId),
    tag: slot.name,
    title: capById(activeId).name + ' 的慢日子',
    sub: slot.act,
    note: '第 ' + daysTogether() + ' 天 · 收集 ' + state.owned.length + '/' + CAPS.length + ' 只小菇',
    accent: '#B06D5F'
  };
}
// 按 kind 改写卡面：一个大 switch 拆成几个小助手，按玩法类别分组
function shareCardApplyKind(spec, kind, extra, h) {
  if (shareCardKindVisit(spec, kind, extra, h)) return;
  if (shareCardKindExchange(spec, kind, extra, h)) return;
  if (shareCardKindRaise(spec, kind, extra, h)) return;
  if (shareCardKindWishFriend(spec, kind, extra, h)) return;
  if (shareCardKindDailyDiary(spec, kind, extra, h)) return;
  if (shareCardKindQuizComic(spec, kind, extra, h)) return;
  if (shareCardKindNightSun(spec, kind, extra, h)) return;
  if (shareCardKindNy(spec, kind, extra, h)) return;
  if (shareCardKindReport(spec, kind, extra, h)) return;
  if (shareCardKindNest(spec, kind, extra, h)) return;
  if (shareCardKindPoster(spec, kind, extra, h)) return;
  if (shareCardKindWeather(spec, kind, extra, h)) return;
  if (shareCardKindLife(spec, kind, extra, h)) return;
  if (shareCardKindDawn(spec, kind, extra, h)) return;
}
// 天气收藏册（round 29）
function shareCardKindWeather(spec, kind, extra, h) {
  if (kind !== 'weather') return false;
  var activeId = h.activeId, single = h.single;
  var w = weatherById(extra.k) || todayWeather();
  spec.tag = '天气收藏';
  spec.title = '和小菇遇过的天气';
  spec.sub = w.line;
  spec.note = '第 ' + (extra.n || 1) + ' 次一起 ' + w.name;
  spec.caps = single(activeId, wearOpts({ mood: 'happy' }));
  return true;
}
// 串门 / 回程 / 礼物
function shareCardKindVisit(spec, kind, extra, h) {
  var activeId = h.activeId, active = h.active, single = h.single;
  if (kind === 'visit') {
    var vc = capById(activeId);
    spec.tag = '来串门';
    spec.title = vc.name + ' 来你家串门啦';
    spec.sub = extra.msg || '路过你的菇窝，留下一点今天的好心情';
    spec.note = '陪它做三件小事，再寄张回程卡吧';
    return true;
  }
  if (kind === 'visitReturn') {
    spec.tag = '回程卡';
    spec.title = active.name + ' 从朋友家回来啦';
    spec.sub = extra.msg || '今天也被好好照顾了';
    spec.note = '完成了 ' + (extra.acts || 0) + '/3 件小事';
    return true;
  }
  if (kind === 'gift') {
    var gc = capById(extra.cap || activeId);
    spec.scene = 'meadow';
    spec.tag = '送你一只';
    spec.title = '送你一顶「' + gc.name + '」';
    spec.sub = gc.trait + ' · ' + gc.desc;
    spec.note = '点开分享卡就能收下这份小礼物';
    spec.caps = single(gc.id, { mood: 'happy', prop: gc.rare ? 'star' : '' });
    return true;
  }
  return false;
}
// 换一换 / 协力
function shareCardKindExchange(spec, kind, extra, h) {
  var activeId = h.activeId, pair = h.pair;
  if (kind === 'exchange') {
    var eo = capById(activeId), ew = capById(extra.want || CAPS[0].id);
    spec.scene = 'meadow';
    spec.tag = '换一换';
    spec.title = '用我的' + eo.name + '换你的' + ew.name;
    spec.sub = '多出来的一只，换一只还没遇见的';
    spec.note = '双方各得一只，换一换更开心';
    spec.caps = pair(eo.id, ew.id);
    spec.heart = true;
    return true;
  }
  if (kind === 'exchangeDone') {
    var ew2 = capById(extra.want || activeId);
    spec.scene = 'meadow';
    spec.tag = '换好啦';
    spec.title = '「' + ew2.name + '」换回来啦';
    spec.sub = '多出来的一只变成了新朋友';
    spec.note = '去图鉴看看它吧';
    spec.caps = h.single(ew2.id);
    return true;
  }
  if (kind === 'coop' || kind === 'coopJoin') {
    var cg = coopGoalById(extra.goal) || coopGoal();
    spec.scene = 'meadow';
    spec.tag = kind === 'coop' ? '协力邀请' : '加入协力';
    spec.title = kind === 'coop' ? '这周一起完成「' + cg.title + '」' : '我加入协力目标啦！';
    spec.sub = kind === 'coop' ? ('我已经走了 ' + (extra.mine || 0) + ' ' + cg.unit) : ('「' + cg.title + '」· 朋友已走 ' + (extra.mine || 0) + ' ' + cg.unit);
    spec.note = '双方进度相加达标，各得 +20 菇币';
    spec.caps = pair(activeId, 'red');
    spec.heart = false;
    return true;
  }
  return false;
}
// 合养小菇 / 慢递信
function shareCardKindRaise(spec, kind, extra, h) {
  var activeId = h.activeId, single = h.single;
  if (kind === 'raiseBloom') {
    var rbCap = capById(extra.rc || activeId);
    spec.scene = 'meadow';
    spec.tag = '开花啦';
    spec.title = '我们合养的小菇开花啦';
    spec.sub = rbCap.name + ' 被两个人一起照顾到了开花';
    spec.note = '一起养一只小菇，慢慢等它开花';
    spec.caps = single(rbCap.id, wearOpts({ mood: 'happy', prop: 'sprout', bloom: true }));
    spec.heart = true;
    return true;
  }
  if (kind === 'raise' || kind === 'raiseJoin' || kind === 'raiseCare') {
    var rcCap = capById(extra.rc || extra.cap || activeId);
    spec.scene = 'meadow';
    spec.caps = single(rcCap.id, wearOpts({ mood: 'happy', prop: 'sprout', bloom: kind === 'raiseCare' }));
    if (kind === 'raise') {
      spec.tag = '合养邀请';
      spec.title = '想和你一起养一只「' + rcCap.name + '」';
      spec.sub = '每天照顾一次，一起养到开花';
      spec.note = '开花时双方各得 +20 菇币';
    } else if (kind === 'raiseJoin') {
      spec.tag = '答应一起养';
      spec.title = '我答应一起养「' + rcCap.name + '」啦';
      spec.sub = '今天先给它浇了水 · 成长值 +1';
      spec.note = '接下来我们一起轮流照顾它';
    } else {
      spec.tag = '今日照顾';
      spec.title = '我们的小菇又长大一点';
      spec.sub = '今天照顾了它 · 成长值' + (extra.mine ? ' ' + extra.mine : ' +1');
      spec.note = '离开花不远啦';
    }
    return true;
  }
  if (kind === 'capsule' || kind === 'capsuleOpen') {
    spec.scene = 'night';
    spec.tag = kind === 'capsule' ? '慢递信' : '拆开慢递信';
    spec.title = kind === 'capsule' ? '给你封了一封慢递信' : '拆开了一封慢递信';
    var capOpen = String(extra.open || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(capOpen)) capOpen = addDays(todayKey(), parseInt(extra.days, 10) || 7);
    spec.sub = kind === 'capsule' ? ('到 ' + capOpen.slice(0, 4) + ' 年 ' + capOpen.slice(5).replace('-', ' 月 ') + ' 日再拆开') : String(extra.msg || '写给未来的自己');
    spec.note = kind === 'capsule' ? '慢递信会在那一天提醒你' : '时间真的会回答很多事';
    spec.caps = single(activeId, { mood: 'happy', prop: 'mail' });
    return true;
  }
  return false;
}
// 许愿 / 心愿 / 挑战 / 好运 / 默契问答
function shareCardKindWishFriend(spec, kind, extra, h) {
  var activeId = h.activeId, single = h.single;
  if (kind === 'wish' || kind === 'wishLit') {
    spec.scene = 'sunset';
    spec.tag = kind === 'wish' ? '心愿卡' : '点亮心愿';
    spec.title = kind === 'wish' ? '我的小小心愿' : '帮你点亮心愿啦 ✦';
    spec.sub = wishText(extra.id);
    spec.note = kind === 'wish' ? '点一下「点亮」，把这份心意寄回来' : '谢谢你的点亮，心愿又亮了一点';
    spec.caps = single(activeId);
    return true;
  }
  if (kind === 'challenge') {
    var ch = challengeById(extra.ch) || todayChallenge();
    spec.tag = '今日挑战';
    spec.title = ch.title;
    spec.sub = ch.line;
    spec.note = '一起打卡 +5 菇币 · 连续 7 天 +15 菇币';
    spec.caps = single(activeId);
    return true;
  }
  if (kind === 'lucky' || kind === 'luckBack') {
    var lc = capById(extra.wcap || activeId);
    spec.scene = 'night';
    spec.tag = kind === 'lucky' ? '借点好运' : '借你好运';
    spec.title = kind === 'lucky' ? '我想要「' + lc.name + '」' : '借你一点好运';
    spec.sub = kind === 'lucky' ? '能借我一点好运吗？' : ('愿「' + lc.name + '」早点来到你菇窝');
    spec.note = '好运能提升相遇机会';
    spec.caps = single(lc.id, { mood: 'happy', prop: lc.rare ? 'star' : '' });
    return true;
  }
  if (kind === 'compatQuiz') {
    spec.scene = 'meadow';
    spec.tag = '默契问答';
    spec.title = '猜猜我的三件小事';
    spec.sub = '看看我们有多默契';
    spec.note = '3 道小题 · 看看你能猜中几题';
    spec.caps = single(activeId);
    return true;
  }
  if (kind === 'compatQuizResult') {
    var qother = capById(extra.with || 'yellow');
    spec.scene = 'meadow';
    spec.tag = '默契结果';
    spec.title = '我们的默契度 ' + (extra.pct || 0) + '%';
    spec.sub = extra.pct >= 80 ? '好默契呀，几乎每一题都猜中了' : (extra.pct >= 60 ? '挺有默契的，再多聊几句吧' : '还有一点距离，慢慢熟悉吧');
    spec.note = '你也来测一测我们的默契吧';
    spec.caps = h.pair(activeId, qother.id);
    spec.heart = true;
    return true;
  }
  return false;
}
// 日记 / 治愈 / 错过补录 / 节气 / 信件
function shareCardKindDailyDiary(spec, kind, extra, h) {
  var activeId = h.activeId, active = h.active, single = h.single;
  if (kind === 'diary') {
    var dl = diaryLatest();
    spec.scene = dl.scene;
    spec.tag = '它的日记';
    spec.title = active.name + ' 慢慢过完的一天';
    spec.sub = dl.title + ' · ' + dl.line;
    spec.note = '点开看看它今天做了哪些小事';
    return true;
  }
  if (kind === 'calm') {
    var calmIdx = hashStr('calm|' + todayKey() + '|' + activeId) % CALM_LINES.length;
    spec.scene = hashStr('calmscene|' + todayKey()) % 2 ? 'coffee' : 'meadow';
    spec.tag = '治愈一刻';
    spec.title = active.name + ' 的安静片刻';
    spec.sub = CALM_LINES[calmIdx];
    spec.note = '不赶时间，也很好';
    return true;
  }
  if (kind === 'missed') {
    var mdays = (state.pendingMissed && state.pendingMissed.days) || [];
    var mfirst = mdays.length ? mdays[0] : null;
    var mpick = mfirst && mfirst.picks && mfirst.picks.length ? mfirst.picks[0] : diaryLatest();
    spec.scene = mpick.scene || active.scene || 'meadow';
    spec.tag = '你错过的事';
    spec.title = '你不在时，' + active.name + ' 也在慢慢过';
    spec.sub = (mfirst ? (mfirst.label || '') + ' · ' : '') + mpick.title + ' · ' + mpick.line;
    spec.note = '错过了 ' + (extra.n || (state.pendingMissed && state.pendingMissed.missed) || 1) + ' 天，它每天都有好好过日子';
    return true;
  }
  if (kind === 'await') {
    var awMini = (state.awaitNote && state.awaitNote.mini) ? state.awaitNote.mini : waitLineFor(state.awaitNote && state.awaitNote.from, todayKey());
    spec.scene = 'morning';
    spec.tag = '它一直在等你';
    spec.title = '你不在的 ' + (extra.n || 1) + ' 天里，' + active.name + ' 在等你';
    spec.sub = awMini || '它一直一直都在等你回来';
    spec.note = '点开看看它留给你的小纸条';
    spec.caps = single(activeId, wearOpts({ mood: 'miss', prop: 'note' }));
    return true;
  }
  if (kind === 'letter' || kind === 'letterReply') {
    spec.tag = kind === 'reply' || kind === 'letterReply' ? '回你一张小纸条' : '给你留了一张小纸条';
    spec.title = String(extra.msg || '今天也要慢慢来呀').slice(0, 16);
    spec.sub = kind === 'letterReply' ? '朋友回你一张小纸条，慢慢读' : '朋友寄来一张小纸条，慢慢读';
    spec.note = '打开小邮局回一句吧';
    spec.caps = single(activeId, wearOpts({ mood: 'happy', prop: 'note' }));
    return true;
  }
  if (kind === 'termcard') {
    var tm = termByMd(extra.md) || termFor();
    spec.tag = tm ? tm.name : '节气卡';
    spec.title = tm ? '「' + tm.name + '」节气明信片' : '寄给你一张节气明信片';
    spec.sub = extra.wish || (tm ? tm.line : '今天也要慢慢来呀');
    spec.note = '点开可以点亮这枚节气印记';
    spec.caps = single(activeId);
    return true;
  }
  if (kind === 'term') {
    var tm2 = termFor();
    spec.tag = '节气限定';
    spec.title = tm2 ? tm2.name : '今天是个特别的日子';
    spec.sub = tm2 ? tm2.line : '慢慢过好今天';
    spec.note = '节气当天打开小日子，会点亮一枚节气印记';
    spec.caps = single(activeId);
    return true;
  }
  return false;
}
// 小剧场 / 小测验 / 事件 / 便签
function shareCardKindQuizComic(spec, kind, extra, h) {
  var activeId = h.activeId, single = h.single, active = h.active;
  if (kind === 'comic' || kind === 'comicNext') {
    var ccap = capById(extra.cap || activeId);
    spec.scene = SLOTS[hashStr((extra.d || todayKey()) + '|comicslot') % SLOTS.length].scene;
    spec.tag = kind === 'comic' ? '四格小剧场' : '小剧场接龙';
    spec.title = kind === 'comic' ? ccap.name + ' 的慢日子' : '我帮你的小剧场接了下一格';
    spec.sub = kind === 'comic' ? (extra.line || '小菇在慢慢过完今天') : (extra.next || '小菇又遇见了一件新鲜事');
    spec.note = kind === 'comic' ? '点开看看四格故事，也来接一格吧' : '下一格写好了，回信告诉 TA';
    spec.caps = single(ccap.id);
    return true;
  }
  if (kind === 'quiz') {
    var zq = QUIZ_BANK[(parseInt(extra.qi, 10) || 0) % QUIZ_BANK.length];
    spec.tag = '小菇小测验';
    spec.title = zq.q;
    spec.sub = '你能答对吗？答对 +5 菇币';
    spec.note = '来挑战一下今日小测验吧';
    return true;
  }
  if (kind === 'relay') {
    var rlines = parseLines(extra.lines);
    spec.tag = '故事接龙';
    spec.title = '来接一句小菇的故事吧';
    spec.sub = rlines.length ? rlines[0] : relayStarter(extra.d || todayKey());
    spec.note = '一人接一句，看看小菇会去哪里';
    return true;
  }
  if (kind === 'event') {
    var ev = LIFE_EVENTS[(parseInt(extra.e, 10) || 0) % LIFE_EVENTS.length];
    spec.tag = '今日小事件';
    spec.title = ev.title;
    spec.sub = ev.line;
    spec.note = '你的小菇今天遇到什么了呢？';
    spec.caps = single(activeId);
    return true;
  }
  if (kind === 'note') {
    spec.tag = '便签回信';
    spec.title = active.name + ' 给便签回信啦';
    spec.sub = '来听听它对你说的话';
    spec.note = '写一张便签，听听你的小菇说什么';
    spec.caps = single(activeId, wearOpts({ mood: 'happy', prop: 'note' }));
    return true;
  }
  if (kind === 'answer') {
    spec.tag = '今日一问';
    spec.title = dailyQuestion(extra.d);
    spec.sub = extra.a ? '我的回答：' + extra.a : '我的答案是……';
    spec.note = '点开也答一句，看看我们想的一样吗';
    spec.caps = single(activeId, { mood: 'happy', prop: 'note' });
    return true;
  }
  if (kind === 'unlock') {
    spec.tag = '新朋友';
    spec.title = '终于遇见「' + active.name + '」';
    spec.sub = active.trait + ' · ' + active.desc;
    spec.note = '它开始在慢日子里陪着你';
    spec.caps = single(activeId, wearOpts({ mood: 'happy', prop: active.rare ? 'star' : '' }));
    return true;
  }
  return false;
}
// 晚安卡 / 早起回信 / 看日落
function shareCardKindNightSun(spec, kind, extra, h) {
  var activeId = h.activeId, single = h.single;
  if (kind === 'night') {
    spec.scene = 'night';
    spec.tag = '晚安卡';
    spec.title = '晚安呀';
    spec.sub = extra.msg || '今天辛苦啦，明天也会是软软的一天';
    spec.note = '回一张早安回信，明天早上送到你手里';
    spec.caps = single(activeId, { mood: 'sleepy', prop: 'blanket' });
    return true;
  }
  if (kind === 'morning') {
    spec.scene = 'morning';
    spec.tag = '早安回信';
    spec.title = '早安回信来啦';
    spec.sub = extra.msg || '早安呀，新的一天慢慢来';
    spec.note = '新的一天也要好好过呀';
    spec.caps = single(activeId);
    return true;
  }
  if (kind === 'sunset' || kind === 'sunsetJoin') {
    spec.scene = 'sunset';
    spec.tag = kind === 'sunset' ? '一起看日落' : '陪你看日落';
    spec.title = kind === 'sunset' ? '一起来看今天的橘子日落吧' : '我陪你看了日落';
    spec.sub = kind === 'sunset' ? '坐一会儿就好，两分钟也够' : '今天的天空真好看';
    spec.note = '朋友点开分享卡就能陪你一起看';
    spec.caps = kind === 'sunset' ? single(activeId) : h.pair(activeId, 'yellow');
    if (kind === 'sunsetJoin') {
      spec.title = '我也陪你看了今天的日落';
      spec.sub = '两个人看同一片橘子色的天，真好';
    } else if (extra.watched) {
      spec.title = '我们刚一起看完日落啦 ✦';
      spec.sub = '今天的天空真好看';
    }
    return true;
  }
  return false;
}
// 跨年倒计时 / 新年愿望瓶
function shareCardKindNy(spec, kind, extra, h) {
  var activeId = h.activeId, single = h.single;
  if (kind === 'nyCountdown') {
    var nycd = nyCountdownOf(extra.ny) || nyCountdown();
    spec.scene = nycd && nycd.md === '01-01' ? 'meadow' : 'night';
    spec.tag = nycd ? (nycd.md === '01-01' ? '新年快乐' : (nycd.md === '12-31' ? '跨年夜' : '跨年倒计时')) : '跨年倒计时';
    spec.title = nycd ? nycd.name : '跨年倒计时';
    spec.sub = nycd ? nycd.line : '这一年慢慢走完啦';
    spec.note = '新的一年，也要一起慢慢过';
    spec.caps = single(activeId, wearOpts({ mood: 'happy', prop: nycd && nycd.md === '01-01' ? 'star' : 'blanket' }));
    return true;
  }
  if (kind === 'nyWish') {
    spec.scene = 'seaside';
    spec.tag = '新年愿望瓶';
    spec.title = '一个新年愿望，装在瓶子里';
    spec.sub = '「' + String(extra.msg || '新的一年，也慢慢来').slice(0, 24) + '」';
    spec.note = '点开「捞一捞」，寄回一句新年祝福';
    spec.caps = single(activeId, wearOpts({ mood: 'happy', prop: 'note' }));
    spec.heart = true;
    return true;
  }
  if (kind === 'nyBless') {
    spec.scene = 'seaside';
    spec.tag = '捞到愿望啦';
    spec.title = '捞到了你的新年愿望';
    spec.sub = '「' + String(extra.msg || '新的一年也会慢慢好起来的').slice(0, 24) + '」';
    spec.note = '把这份心意收下吧';
    spec.caps = single(activeId, wearOpts({ mood: 'happy', prop: 'star' }));
    spec.heart = true;
    return true;
  }
  return false;
}
// 周报 / 月账 / 年报 / 一签 / 每日一签之外的数据卡
function shareCardKindReport(spec, kind, extra, h) {
  var activeId = h.activeId, single = h.single;
  if (kind === 'report') {
    spec.tag = '本周周报';
    spec.title = '这一周的慢日子';
    spec.sub = '共有 ' + (extra.n || 0) + ' 步慢日子 · 连续陪伴 ' + (state.streak || 1) + ' 天';
    spec.note = '点开看看朋友这一周都在做什么';
    spec.caps = single(activeId);
    return true;
  }
  if (kind === 'month') {
    spec.tag = '月度手账';
    var mkey = String(extra.m || '');
    spec.title = (mkey.length >= 7 ? mkey.slice(5).replace('-', ' ') : '本月') + ' 月慢日子手账';
    spec.sub = '一个月里，有 ' + (extra.act || 0) + ' 天在慢慢过';
    spec.note = '点开看看这个月的每一天';
    spec.caps = single(activeId);
    return true;
  }
  if (kind === 'year') {
    var yr2 = yearReport();
    spec.tag = '年度报告';
    spec.title = (extra.y || yr2.y) + ' 年慢日子报告';
    spec.sub = '慢慢走过 ' + yr2.days + ' 天 · 相遇 ' + yr2.caps + ' 只小菇';
    spec.note = '谢谢这一年有你陪小菇慢慢过';
    spec.caps = single(yr2.favCap || activeId, wearOpts({ mood: 'happy', prop: 'star' }));
    return true;
  }
  if (kind === 'sign') {
    var sgd = signById(extra.sg) || signOf();
    spec.scene = 'sunset';
    spec.tag = '每日一签';
    spec.title = '今日一签 · ' + sgd.t;
    spec.sub = sgd.n;
    spec.note = sgd.g;
    spec.caps = single(activeId, wearOpts({ mood: 'happy' }));
    return true;
  }
  if (kind === 'milestone' && extra && extra.egg) {
    spec.tag = '深夜';
    spec.title = '深夜的小菇';
    spec.sub = extra.line || '夜深了，它陪你一起醒着';
    spec.note = '慢日子里的小惊喜';
    spec.caps = single(activeId, wearOpts({ mood: 'sleepy' }));
    return true;
  }
  if (kind === 'milestone' && extra && extra.ly) {
    spec.tag = '那年今日';
    spec.title = (extra.n || 30) + ' 天前的今天，它也在好好过';
    spec.sub = '翻开旧时光，风还是软的';
    spec.note = '今天已相伴 ' + daysTogether() + ' 天';
    spec.caps = single(activeId, wearOpts({ mood: 'happy' }));
    return true;
  }
  if (kind === 'milestone') {
    spec.tag = '纪念日';
    spec.title = '和 ' + h.active.name + ' 相遇 ' + (extra.n || 1) + ' 天啦';
    spec.sub = '慢日子还在继续，谢谢你一直都在';
    spec.note = '已相伴 ' + daysTogether() + ' 天';
    spec.caps = single(activeId);
    return true;
  }
  if (kind === 'bond') {
    spec.tag = '亲近度';
    spec.title = '亲近度升到「' + (extra.bond || bondInfo(state.petCount).name) + '」啦';
    spec.sub = bondInfo(state.petCount).word;
    spec.note = '轻轻摸摸它，会更亲近一点';
    spec.caps = single(activeId);
    return true;
  }
  return false;
}
// 共同装扮菇窝：找好友帮布置 / 心意已寄到
function shareCardKindNest(spec, kind, extra, h) {
  var activeId = h.activeId, pair = h.pair, single = h.single;
  if (kind === 'nestInvite') {
    var hostCap = capById(activeId);
    spec.scene = 'meadow';
    spec.tag = '帮我布置菇窝';
    spec.title = hostCap.name + ' 的菇窝差一件你的心意';
    spec.sub = '从你的小物件里挑一件送过来吧';
    spec.note = '打开就能帮 TA 布置菇窝';
    spec.caps = single(activeId, wearOpts({ mood: 'happy' }));
    spec.heart = true;
    return true;
  }
  if (kind === 'nestDone') {
    var dnCap = capById(extra.cap || activeId);
    var dnInfo = decoById(extra.did) || decoById('rug');
    spec.scene = 'meadow';
    spec.tag = '心意已寄到';
    spec.title = '给 ' + (extra.by || '朋友') + ' 的菇窝添了一件心意';
    spec.sub = dnInfo ? dnInfo.name : '小地毯';
    spec.note = 'TA 的菇窝会多出这件小物件';
    spec.caps = single(dnCap.id, { mood: 'happy' });
    spec.heart = true;
    return true;
  }
  return false;
}
// 海报类小品：合拍 / 纪念 / 现状 / 表情包 / 明信片 / 感谢 / 朋友圈
function shareCardKindPoster(spec, kind, extra, h) {
  var activeId = h.activeId, single = h.single, active = h.active;
  if (kind === 'compat') {
    var otherC = capById(extra.with || CAPS[0].id);
    spec.scene = 'meadow';
    spec.tag = '今日合拍';
    spec.title = active.name + ' × ' + otherC.name;
    spec.sub = '今日合拍度 ' + (extra.pct || '') + '%';
    spec.note = '两只小菇今天也很合拍';
    spec.caps = h.pair(activeId, otherC.id);
    spec.heart = true;
    return true;
  }
  if (kind === 'photo') {
    spec.tag = '合影';
    spec.title = '带 ' + active.name + ' 拍了张合影';
    spec.sub = '今天的风很软，照片里都是好天气';
    spec.note = '去图鉴也可以选个地方拍照';
    return true;
  }
  if (kind === 'moment') {
    spec.tag = '朋友圈';
    spec.title = '今天的慢日子';
    spec.sub = extra.a ? ('今日一问：' + dailyQuestion() + ' · 答：' + extra.a) : lifeEvent(todayEventIdx()).title;
    spec.note = '已相伴 ' + daysTogether() + ' 天';
    return true;
  }
  if (kind === 'sticker') {
    spec.scene = 'meadow';
    spec.tag = '表情包';
    spec.title = active.name + ' 送来一张表情包';
    spec.sub = active.trait + '的小菇，今天也在慢慢过';
    spec.note = '点开也可以做一张属于你的';
    return true;
  }
  if (kind === 'postcard') {
    spec.scene = capById(activeId).scene || 'meadow';
    spec.tag = '明信片';
    spec.title = '寄给你一张 ' + active.name + ' 的明信片';
    spec.sub = h.slot.act;
    spec.note = '今天也要慢慢来呀';
    return true;
  }
  if (kind === 'thanks') {
    spec.scene = 'meadow';
    spec.tag = '感谢卡';
    spec.title = '谢谢你送的小菇';
    spec.sub = '今天也被温柔到了';
    spec.note = '小菇会好好陪着你';
    return true;
  }
  return false;
}
// 生活流水册（round 27）：按天翻一页「和它一起做过的小事」
function shareCardKindLife(spec, kind, extra, h) {
  var activeId = h.activeId, single = h.single;
  if (kind !== 'life') return false;
  var d = String((extra && extra.d) || todayKey());
  var ev = LIFE_EVENTS[hashStr(d + '|book|0') % LIFE_EVENTS.length];
  var wt = weatherOf(d);
  var st = (state.dailyStats && state.dailyStats[d]) || null;
  var pets = st ? (st.pets || 0) : 0;
  spec.scene = SLOTS[hashStr(d + '|bookslot') % SLOTS.length].scene;
  spec.tag = '我们的生活';
  spec.title = dayLabel(d) + ' 的一天';
  spec.sub = ev.title + ' · ' + ev.line;
  spec.note = '摸了 ' + pets + ' 下 · ' + wt.g + ' ' + wt.name;
  spec.caps = single(activeId);
  return true;
}
// 晨睡仪式（round 54）：早安胶囊分享卡（kind 'dawn'）——清晨场景 + 单菇 + 祝福/晚安句
function shareCardKindDawn(spec, kind, extra, h) {
  if (kind !== 'dawn') return false;
  var activeId = h.activeId, single = h.single;
  spec.scene = 'morning';
  spec.tag = '早安胶囊';
  spec.title = String(extra.bless || '愿今天慢慢来').slice(0, 24);
  spec.sub = String(extra.msg || '昨晚的晚安，今早还温着').slice(0, 24);
  spec.note = dawnLineFor(todayKey());
  spec.caps = single(activeId, wearOpts({ mood: 'happy' }));
  return true;
}
var _shareCardCanvas = null;
function renderOffscreen(w, h, drawFn) {
  if (IS_SHELL) return '';
  try {
    if (!WX.createCanvas) return '';
    if (!_shareCardCanvas) {
      var oc = WX.createCanvas();
      if (!oc || oc === canvas) return '';
      _shareCardCanvas = oc;
    }
    _shareCardCanvas.width = w;
    _shareCardCanvas.height = h;
    var octx = _shareCardCanvas.getContext('2d');
    if (!octx) return '';
    var prev = ctx;
    ctx = octx;
    try { drawFn(); } catch (e) {}
    ctx = prev;
    if (_shareCardCanvas.toTempFilePathSync) {
      try {
        return _shareCardCanvas.toTempFilePathSync({ x: 0, y: 0, width: w, height: h, destWidth: w, destHeight: h }) || '';
      } catch (e2) {}
    }
  } catch (e3) {}
  return '';
}
function drawShareCard(spec, w, h, t) {
  if (!spec) return false;
  w = w || 500; h = h || 400;
  fillRR(0, 0, w, h, 0, '#FFF9EC');
  fillRR(10, 10, w - 20, h - 20, 22, '#FFFDF9', '#EADCC8', 2);
  text('✦ 一日一菇 · 小菇的慢日子', 28, 34, 12, '#B06D5F', 'left', 'bold');
  if (spec.tag) {
    ctx.font = 'bold 12px ' + FONT;
    var tagW = Math.min(w - 220, ctx.measureText(spec.tag).width + 22);
    fillRR(w - 28 - tagW, 21, tagW, 26, 13, '#F8E9E1', '#EAD3C8', 1);
    text(fitText(spec.tag, tagW - 14, 12), w - 28 - tagW / 2, 34, 12, '#B06D5F', 'center', 'bold');
  }
  var sx = 28, sy = 50, sw = w - 56, sh = 162;
  ctx.save();
  rr(sx, sy, sw, sh, 18); ctx.clip();
  drawScene(sx, sy, sw, sh, spec.scene || 'meadow', t || 0);
  // 菇窝装修也出现在分享卡上（只在自己家的卡：daily/moment/postcard 默认带）
  if (spec.deco !== false) drawDecoLayer(sx, sy, sw, sh, t || 0);
  ctx.restore();
  rr(sx, sy, sw, sh, 18); ctx.strokeStyle = '#EADCC8'; ctx.lineWidth = 1.5; ctx.stroke();
  var caps = spec.caps || [];
  for (var i = 0; i < caps.length; i++) {
    var m = caps[i];
    drawMushroom(sx + sw * 0.5 + (m.dx || 0), sy + sh * 0.74 + (m.dy || 0), m.s || 0.62, capById(m.id), (t || 0) + i * 1.1, m.opts || {});
  }
  if (spec.heart) text('♥', sx + sw / 2, sy + sh * 0.52, 24, '#E8837A', 'center', 'bold');
  var hasQr = spec.qr !== false && !!spec.qrText;
  var textW = hasQr ? (w - 56 - 162) : (w - 56);
  var cx = sx + textW / 2;
  var titleLines = wrapText(spec.title || '', textW, 21);
  if (titleLines.length > 2) { titleLines = titleLines.slice(0, 2); titleLines[1] = fitText(titleLines[1] + '…', textW, 21); }
  for (var ti = 0; ti < titleLines.length && ti < 2; ti++) text(titleLines[ti], cx, 244 + ti * 26, 21, '#4A3B32', 'center', 'bold');
  var subY = 244 + Math.min(2, titleLines.length) * 26 + 4;
  if (spec.sub) {
    var subLines = wrapText(spec.sub, textW, 13.5);
    if (subLines.length > 2) { subLines = subLines.slice(0, 2); subLines[1] = fitText(subLines[1] + '…', textW, 13.5); }
    for (var si = 0; si < subLines.length && si < 2; si++) text(subLines[si], cx, subY + si * 20, 13.5, '#8B786B', 'center');
  }
  if (spec.note) text(fitText(spec.note, textW, 11), cx, h - 56, 11, spec.accent || '#B88A38', 'center', 'bold');
  text('微信搜索「小菇的慢日子」一起慢慢过', cx, h - 26, 10, '#B8A493', 'center');
  if (hasQr) {
    var qx = w - 24 - 142, qy = h - 22 - 156;
    fillRR(qx, qy, 142, 156, 14, '#FFFFFF', '#EADCC8', 1);
    drawQR(qx + 1, qy + 3, 140, spec.qrText, '#4A3B32');
    text('扫码一起玩', qx + 71, qy + 148, 9, '#B8A493', 'center');
  }
  return true;
}
function autoShareCard(kind, extra) {
  if (IS_SHELL) return '';
  extra = extra || {};
  var spec = shareCardSpec(kind, extra);
  if (!spec) return '';
  spec.qrText = qrShareQuery(kind, extra, shareQuery(kind, extra));
  return renderOffscreen(500, 400, function () { drawShareCard(spec, 500, 400, anim.t); });
}
function renderQrImage() {
  var text = qrShareQuery('daily', {}, shareQuery('daily', {}));
  return renderOffscreen(400, 460, function () {
    fillRR(0, 0, 400, 460, 0, '#FFF9EC');
    fillRR(10, 10, 380, 440, 22, '#FFFDF9', '#EADCC8', 2);
    text('✦ 一日一菇 · 小菇的慢日子', 200, 42, 14, '#B06D5F', 'center', 'bold');
    text('扫一扫，一起过慢日子', 200, 74, 20, '#4A3B32', 'center', 'bold');
    text('打开游戏 → 右上角「晒一晒」→ 扫一扫', 200, 102, 12, '#8B786B', 'center');
    fillRR(60, 124, 280, 280, 18, '#FFFFFF', '#EADCC8', 1);
    drawQR(68, 132, 264, text, '#4A3B32');
    var cap = capById(state.active || 'blue');
    text(cap.name + ' 在等你一起慢慢过', 200, 430, 12, '#B88A38', 'center', 'bold');
  });
}
function saveQrCard() {
  var file = renderQrImage();
  if (!file) { shellShareFallback('daily', {}, '已帮你打开发送，分享码下次在真机导出'); return; }
  saveImageToAlbum(file, '分享码保存好啦，发给朋友扫一扫吧');
}
function openQrCard() { closeOtherPanels(); ui.panel = 'qrcard'; }

function shareQuery(kind, extra) {
  var q = 'scene=' + enc(kind || 'daily');
  q += '&cap=' + enc(extra && extra.cap ? extra.cap : (state.active || 'blue'));
  q += '&d=' + enc(extra && extra.d ? extra.d : todayKey());
  // 每张分享卡都带上菇友身份，接收方据此建档
  q += '&u=' + enc(myUid());
  var nm = myName();
  if (nm) q += '&nm=' + enc(nm);
  if (extra) {
    for (var k in extra) {
      if (k === 'cap' || k === 'imageUrl' || k === 'd') continue;
      if (extra[k] === undefined || extra[k] === null || extra[k] === '') continue;
      q += '&' + k + '=' + enc(String(extra[k]));
    }
  }
  return q;
}
// ---------- 壳模式统一降级：图片导出依赖小游戏离屏 toTempFilePathSync，云端小程序预览下不可用 ----------
// 这类入口不再只弹「暂不支持」，也转发成页内 <button open-type="share"> 浮层；浮层本身
// 就是转发入口，所以 toast 不再教用户「要先转发」，只在转发成功后轻声确认一下。
// doShare 里 shareImage() 在壳模式截当前游戏帧（app.js 透传 live canvas 的 toTempFilePathSync），
// 转出去的卡带真实场景预览图，不再是无图的标题卡。
function shellShareFallback(kind, extra, tip) {
  doShare(kind, extra || {});
  if (tip) showToast(tip);
}
function doShare(kind, extra) {
  extra = extra || {};
  var query = shareQuery(kind, extra);
  var title = shareTitle(kind, extra);
  var cardImg = extra.imageUrl || autoShareCard(kind, extra) || shareImage();
  var opts = { title: title, query: query, imageUrl: cardImg };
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
    imageUrl: autoShareCard('moment', extra) || shareImage()
  };
}
try {
  if (WX.showShareMenu) {
    if (WX.onShareTimeline) WX.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] });
    else WX.showShareMenu({ menus: ['shareAppMessage'] });
  }
  if (WX.onShareAppMessage) WX.onShareAppMessage(function () {
    return { title: shareTitle('menu'), imageUrl: autoShareCard('daily', {}) || shareImage(), query: shareMenuQuery() };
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
// 上线前替换为真实「一次性订阅消息」模板 ID（回来提醒：慢递到期 / 早安回信）
var SUB_TEMPLATES = ['tmpl-capsule-due-placeholder', 'tmpl-morning-reply-placeholder'];
var rewardedAd = null;
var adPlaying = false;
var adPendingReward = null;

// ---------- AI 慢回信（可选后端） ----------
// 留空 = 纯本地（默认）：回信全部走 replyFor 确定性台词，行为与历史版本完全一致。
// 上线前可填微信云函数 url（如 https://<env>.tcb.qcloud.la/ask），见 docs/ai-backend.md。
// 任何网络/校验失败都回落 replyFor，不阻塞回信。
var AI_API_BASE = '';
var AI_API_TIMEOUT = 6000;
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

// ---------- AI 慢回信：askAI(kind, text, cb) ----------
// AI_API_BASE 为空 或 WX.request 不可用 → 同步 cb(null)（走本地确定性回信）。
// 否则 POST 一次，成功回 data.reply，失败/超时 cb(null)。done 标志防 success/fail 双回调。
function askAI(kind, text, cb) {
  if (!AI_API_BASE || !WX.request) { cb(null); return; }
  var done = false;
  var finish = function (reply) {
    if (done) return;
    done = true;
    cb(reply || null);
  };
  try {
    WX.request({
      url: AI_API_BASE,
      method: 'POST',
      data: { v: 1, kind: kind, text: text, uid: myUid() },
      timeout: AI_API_TIMEOUT,
      success: function (res) { finish(res && res.data && res.data.reply); },
      fail: function () { finish(null); }
    });
  } catch (e) { finish(null); }
}

// ---------- 微信能力：回来提醒（订阅消息管线，模板 ID 待上线替换） ----------
// 一天最多问一次（subAskDay 守卫，跨触发点共享）；API 缺失 / 壳模式 / 关闭时静默
function requestComeback() {
  if (!state || !state.remindOn) return;
  if (IS_SHELL || !WX.requestSubscribeMessage) return;
  var td = todayKey();
  if (state.subAskDay === td) return;
  try {
    WX.requestSubscribeMessage({
      tmplIds: SUB_TEMPLATES,
      success: function () {
        state.subAskDay = td;
        save();
        showToast('到时候叫你哦');
      },
      fail: function () {}
    });
  } catch (e) {}
}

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
      rankMode: ui.rankMode || 'collect',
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
  playSfx('coin');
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
        try {
          if (ui && ui.panel === 'wall') requestWall(true);
          else requestRank(true);
        } catch (e) { console.error(e); }
      },
      fail: function () {}
    });
  } catch (e) { console.error(e); }
}
function dailyRefresh() {
  var td = todayKey();
  if (state.lastOpen !== td) {
    var prevOpen = state.lastOpen;
    state.lastOpen = td;
    // 离开期见闻补录：隔了至少一整天没打开时，把小菇自己过的那些天收进待看卡
    var mdg = missedDigest(prevOpen, td);
    if (mdg) {
      state.pendingMissed = mergeMissedDigest(state.pendingMissed, mdg);
      state.missedDay = td;
      state.missedGap = mdg.missed;
      if (tipOnce('missed:' + td)) {
        pushMoment('你不在时，它也在慢慢过', '错过了 ' + mdg.missed + ' 天 · 来看看它的日子', state.active || 'blue', 'missed', { n: mdg.missed });
      }
    } else if (state.missedDay !== td) {
      state.missedDay = '';
      state.missedGap = 0;
    }
    // 离线时间胶囊（round 22）：上次打开与今天不相邻时，门口留一张小纸条
    // 与补录（missed）共存：补录说「它自己过了什么」（第三人称），纸条说「它一直在等你」（第二人称）
    var awaitGap = prevOpen ? (dayDiff(prevOpen, td) - 1) : 0;
    if (awaitGap >= 1) {
      var aMini = waitLineFor(prevOpen, td);
      var aPicks = [];
      try {
        var es = diaryEntries(td);
        var pa = hashStr(td + '|await1') % es.length;
        aPicks.push((es[pa] && es[pa].title) ? (es[pa].title + ' · ' + es[pa].line) : '');
        var pb = 3 + hashStr(td + '|await2') % Math.max(1, es.length - 3);
        if (es[pb] && es[pb].title) aPicks.push(es[pb].title + ' · ' + es[pb].line);
      } catch (e) {}
      aPicks = aPicks.filter(function (s) { return !!s; }).slice(0, 2);
      state.awaitNote = { d: td, gap: awaitGap, from: prevOpen || '', mini: aMini, picks: aPicks, read: false };
      if (tipOnce('await:' + td)) {
        pushMoment('你不在的日子里', '离开 ' + awaitGap + ' 天 · 门口有一张小纸条', state.active || 'blue', 'await', { n: awaitGap });
      }
    } else if (state.awaitNote && state.awaitNote.d !== td) {
      state.awaitNote = null;
    }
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
    // 互动递进记忆：昨天摸过（dailyStats.pets>0）则连续摸菇天数 +1，断了清零。
    // 只影响摸菇 toast 的软文案与开心 why（不显示数值、不进成就/面板/分享）。
    var yd = state.dailyStats && state.dailyStats[yKey];
    state.petStreakDays = (yd && (yd.pets || 0) > 0) ? (state.petStreakDays || 0) + 1 : 0;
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
    if (state.sunset && state.sunset.d !== td) state.sunset = null;
    if (state.lucky && state.lucky.d !== td) state.lucky = null;
    if (state.nestSent && state.nestSent.d !== td) state.nestSent = null;
    // 离线时间胶囊只在当天有效：次日清掉过期条目
    if (state.awaitNote && state.awaitNote.d !== td) state.awaitNote = null;
    // 跨年愿望瓶只在窗口内有效
    if (state.nyWish && !nyWindow()) state.nyWish = null;
    // 天气收藏（round 29）：今天见过的天气收进册子（每天每款至多一次，天然去重）
    try {
      var _wbK = weatherOf(td).k;
      if (!state.weatherSeen) state.weatherSeen = {};
      var _wbRow = state.weatherSeen[_wbK];
      if (!_wbRow) state.weatherSeen[_wbK] = { d: td, n: 1 };
      else if (_wbRow.d !== td) { _wbRow.n = (_wbRow.n || 1) + 1; _wbRow.d = _wbRow.d || td; }
      // 集齐四款，一辈子一次卡（tipOnce 键不走每日裁剪）
      if (weatherSeenCount() >= WEATHER.length && tipOnce('weatherAll')) {
        pushMoment('一起遇过四种天气', '晴、云、雨、雾，都是我们的日子', state.active || 'blue', 'calm', {});
      }
    } catch (e) {}
    // 自然小物（round 32）：翻新时检查三项自然条件（相伴 7 天 / 起过雾 / 深夜打开过）
    // 天气采集在前（可能刚刚记下今天起雾），owl 写入在下方 hrNow 行——为兜住深夜 owl 的情况，
    // boot 后还会再补调一次 checkNatDecos（幂等，tipOnce 去重）。
    try { checkNatDecos(td); } catch (e) {}
    // 窗台小花园（round 45）：翻新时检查有没有盆到开花档（stage 3），tipOnce 去重后弹 milestone 卡。
    try { checkGardenBloom(td); } catch (e) {}
    if (!state.dayMarks || typeof state.dayMarks !== 'object') state.dayMarks = {};
    if (!state.dayMarks[td]) state.dayMarks[td] = { c: state.active || 'blue', e: todayEventIdx() };
    var markKeys = [];
    for (var mkK in state.dayMarks) markKeys.push(mkK);
    if (markKeys.length > 70) { markKeys.sort(); while (markKeys.length > 70) delete state.dayMarks[markKeys.shift()]; }
    if (state.life) {
      var hrNow = new Date().getHours();
      if (hrNow >= 22 || hrNow < 6) state.life.owl = true;
    }
    if (state.relay && state.relay.day && state.relay.day !== td) state.relay = { day: td, lines: [] };
    // 清理按日过期的 tips 键，避免长期积累
    if (state.tips && typeof state.tips === 'object') {
      for (var tk in state.tips) {
        if ((tk.indexOf('term:') === 0 || tk.indexOf('quizReward:') === 0 || tk.indexOf('tasks:') === 0 || tk.indexOf('answerReward:') === 0 || tk.indexOf('momentReward:') === 0 || tk.indexOf('poke:') === 0 || tk.indexOf('luckyHit:') === 0 || tk.indexOf('challenge7:') === 0 || tk.indexOf('nyCountdown:') === 0 || tk.indexOf('missed:') === 0 || tk.indexOf('await:') === 0) && tk.slice(tk.indexOf(':') + 1) < td) delete state.tips[tk];
      }
    }
    // 补上昨天及更早未及回复的便签（AI 请求仍挂着的 note.aiPend 也在此兜底落本地回信）
    for (var qn = 0; qn < state.notes.length; qn++) {
      var oldNote = state.notes[qn];
      if (oldNote && !oldNote.reply && oldNote.day && oldNote.day !== td) {
        oldNote.aiPend = false;
        oldNote.reply = replyFor(oldNote.text);
      }
    }
    // 那年今日（round 28）：每天翻新时，把上一个打开日收进快照流
    try {
      if (prevOpen) {
        var _ysMark = state.dayMarks && state.dayMarks[prevOpen];
        state.daySnaps = pushSnap(state.daySnaps, { d: prevOpen, c: (_ysMark && _ysMark.c) || state.active || 'blue', n: (_ysMark && _ysMark.n) || 0 });
      }
    } catch (e) {}
    // 情绪收纳（round 34）：次日翻新时给已到期的烦心事生成回信，弹一张「帽子里的回信」卡。
    // reply 生成幂等（同 id 同句，写回前先查已有）；tipOnce('energy:'+id) 决定是否弹卡（幂等去重）。
    if (Array.isArray(state.energyNotes)) {
      for (var _enI = 0; _enI < state.energyNotes.length; _enI++) {
        var _en = state.energyNotes[_enI];
        if (!_en || _en.day > td || _en.reply) continue;
        _en.reply = energyReplyFor(_en);
        if (tipOnce('energy:' + _en.id)) {
          pushMoment('帽子里的回信', _en.reply, state.active || 'blue', 'energy', { msg: _en.msg, lid: _en.id });
        }
      }
    }
    checkMilestones();
    var tm = termFor(td);
    if (tm && tm.md) addTermStamp(tm.md);
    if (tm && tipOnce('term:' + td)) {
      // 节日加深（round 51）：节日时 milestone title 换「节日限定」、line 用 HOLIDAY_LINES 首句；
      // 非节日逐字节不变（isHoliday 守卫）。shareKind 仍 'term'、不增队列分支。
      if (isHoliday(tm) && HOLIDAY_LINES[tm.md]) {
        pushMoment(tm.name + ' · 节日限定', HOLIDAY_LINES[tm.md][0], state.active || 'blue', 'term', {});
      } else {
        pushMoment(tm.name + ' · 今日限定', tm.line, state.active || 'blue', 'term', {});
      }
    }
    // 慢递信到期的提醒
    if (Array.isArray(state.capsules)) {
      for (var ci = 0; ci < state.capsules.length; ci++) {
        var capItem = state.capsules[ci];
        if (capItem && capsuleDue(capItem) && tipOnce('capsuleDue:' + capItem.id)) {
          pushMoment('慢递信到时间啦', '有一封写给今天的你的信，去「慢递胶囊」拆开吧', capItem.cap || state.active || 'blue', 'capsuleOpen', { msg: capItem.msg, open: capItem.open, lid: capItem.id });
        }
      }
    }
    // 前一天夜里收到的早安回信，第二天早上送达
    if (Array.isArray(state.mornings)) {
      var keepM = [];
      for (var mi = 0; mi < state.mornings.length; mi++) {
        var mr = state.mornings[mi];
        if (!mr) continue;
        if (mr.day && mr.day <= td && !mr.read) {
          mr.read = true;
          pushMoment('早安回信来啦', mr.msg, mr.cap, 'morning', { msg: mr.msg, lid: mr.id });
        }
        if (!mr.read) keepM.push(mr);
      }
      state.mornings = keepM.slice(0, 12);
    }
    // 晨睡仪式（round 54）：本地早安胶囊到期交付（mornings 块之后、nightEgg 之前）。
    // 到期当天弹一张 kind 'dawn' 里程碑卡；tipOnce 去重 + 交付后清空，一天只一封、一次。
    // 用字符串日期比较 d <= td（同 mornings 的 mr.day <= td 写法）：未来日期不交付，今天/过去到期才交付。
    if (state.dawnCap && state.dawnCap.d && state.dawnCap.d <= td && tipOnce('dawnCap:' + td)) {
      pushMoment('早安 · ' + state.dawnCap.bless, state.dawnCap.msg + ' — ' + dawnLineFor(td), state.active || 'blue', 'dawn', { msg: state.dawnCap.msg, lid: 'dawn_' + td, bless: state.dawnCap.bless });
      state.dawnCap = null;
      save();
    }
    syncTitles();
    save();
  }
  // 深夜打开彩蛋（round 25）：夜时段（slotIndex>=6，星光小屋）当天首次打开时弹一张里程碑卡。
  // 走 tipOnce('nightEgg:'+td) 去重，复用 'milestone' kind 分享通道，不另开分享 kind / 不进存档额外字段。
  if (slotIndex(new Date().getHours()) >= 6 && tipOnce('nightEgg:' + td)) {
    var nightLine = EASTER_LINES[hashStr('easter|' + td + '|night|' + (state.petCount || 0)) % EASTER_LINES.length];
    pushMoment('深夜的小菇', nightLine, state.active || 'blue', 'milestone', { egg: 'night', line: nightLine });
  }
}
dailyRefresh();
// 自然小物（round 32）补触发：深夜打开时 owl 标记在翻新分支内刚写入、
// 但若今天早已翻新过（第二次 onShow 不进翻新分支），boot/每次唤醒都补查一次，幂等去重。
try { checkNatDecos(todayKey()); } catch (e) {}
if (saveLoadedFresh) setTimeout(function () { showToast('换了个新本子，重新慢慢记'); }, 0);

// ---------- 界面状态 ----------
var ui = {
  tab: 'home',
  albumTab: 'caps',
  rankMode: 'collect',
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
  coopIncoming: null,
  capsuleId: '',
  capsuleMsg: '',
  capsuleDaysIdx: 0,
  luckyPick: '',
  compatQ: null,
  comic: null,
  nightMsg: '',
  raiseBloom: false,
  sunsetIncoming: null,
  raiseIncoming: null,
  shareScroll: 0,
  matesScroll: 0,
  shopScroll: 0,
  diaryScroll: 0,
  missedScroll: 0,
  petGlow: 0,
  nyWishMsg: '',
  wardrobeScroll: 0,
  lifted: false,      // 拎起中：蘑菇跟手
  liftX: 0, liftY: 0, // 拎起时蘑菇中心（逻辑坐标）
  liftDrop: null,     // 落地回弹动画 { t, fromX, fromY }
  holding: false,     // 长按抱抱已触发（按压中）
  hugGlow: 0,         // 抱抱余韵（秒，按 dt 衰减）
  touchFx: null,      // 部位触摸瞬时反馈 { zone:'cap'|'cheek'|'stem', t }（t 秒按 dt 衰减）
  // 隐藏彩蛋瞬时反馈（round 25）：{ pose:'roll'|'hide', t }，独立衰减块；只首页主菇传给 drawMushroom。
  easterFx: null,
  // 自主走位状态机（round 21）：不进存档，页面进 home 冷启动；零分配复用单对象。
  // walkState = { fromSpot, toSpot, t0, phase, progress }
  //   phase: 'hold' 停留在 toSpot | 'walk' 从 fromSpot 走向 toSpot
  //   progress ∈ [0,1]：walk 相的插值进度；hold 相为停留比例
  walkState: { fromSpot: null, toSpot: null, t0: 0, phase: 'hold', progress: 0 },
  // 当下情绪气泡（round 24）：{line,key,t,w,x,y} 纯视觉不进存档；t 剩余生命秒按 dt 衰减，归零清空
  moodBubble: null,
  // 上一拍冒过气泡的 beat（Math.floor(t/BUBBLE_INTERVAL)），用于守门「一拍只冒一次」，
  // 防止气泡 t 到 0 清空后同拍立刻重冒（会导致 bubble.t 被 drawHomeMoodBubble 重置永不清空）
  lastBubbleBeat: -1,
  // 生活流水册滚动量（round 27）：面板内拖动，不进存档
  lifeBookScroll: 0,
  growthScroll: 0,
  // 情绪收纳滚动量（round 34）：面板内拖动，不进存档
  energyScroll: 0,
  // 发呆模式（round 33）：zenStart 为面板打开时刻 Date.now()，zenT 每帧由差值算秒；
  // 不进 frame 衰减块、不进 state、不进 todaySnapshot。
  zenStart: 0,
  zenT: 0,
  // 随机路过奇遇（round 37）：偶尔有小生灵漂过场景卡，纯视觉、不互动、不进存档。
  // 仅首页且无面板时活跃；复用 _encounterCache 单对象，不活跃时置 null。
  encounterState: null,
  // 主动凑近（round 44）：白天偶尔自己踱到门口/窗边，到位后挥挥帽。纯运行态不进存档；
  // walkAdvance 在 hold→walk 切换拍按 hashStr 置 { t }，frame 衰减块递减到 0 清空。走动期不画挥帽。
  comingOver: null,
  // 低打扰温柔提醒（round 36）：同一次连续坐姿里的互动累计，纯运行态不进存档。
  //   sessActs      这一段坐姿累计的互动次数（每日 stats 的增量之和）
  //   sessLastTotals 上一帧的每日统计总和，用来算本帧增量；null 表示还没初始化
  //   sessLastActive 最后一次有互动发生时的 anim.t（秒）；静置过久则重置
  //   sessBreakTold  这一段坐姿里是否已轻劝过一次，到阈值后只提醒一次
  sessActs: 0,
  sessLastTotals: null,
  sessLastActive: 0,
  sessBreakTold: false,
  // 窗台小花园（round 45）：当日 tap 结算的运行态缓存（防同帧重复结算），不进存档。
  gardenTapDay: '',
  gardenPotted: 0,
  gardenWatered: 0,
  // 纯派生羁绊组（round 47）：关系时间线滚动 + 成长对比照视图开关，均为运行态不进存档。
  timelineScroll: 0,
  timelineCompare: false,
  // 夜梦泡（round 49）：夜时段主菇小睡时头顶的云朵形梦泡，纯运行态不进存档；6.5 秒生命。
  dreamBubble: null,
  // 多轮碎聊（round 52）：追问面板 + 2 秒延迟回写运行态。followUpNoteId/followUpMsg 是
  // 面板字段；pendingFollowUp = {noteId, idx, t} 由 frame 衰减块独占管理到 0 触发回写。
  followUpNoteId: '',
  followUpMsg: '',
  pendingFollowUp: null
};
var particles = [];
var anim = { t: 0, blink: 0, heart: 0 };
var hotspots = [];

function addHot(x, y, w, h, fn) { hotspots.push({ x: x, y: y, w: w, h: h, fn: fn }); }
function showToast(msg) { ui.toast = msg; ui.toastTimer = 2.2; }
var PARTICLE_MAX = 120; // 粒子上限：越热闹越稳，超出丢最旧的
function burst(x, y, color, n) {
  for (var i = 0; i < (n || 10); i++) {
    if (particles.length >= PARTICLE_MAX) particles.splice(0, (n || 10));
    var a = (Math.PI * 2 * i) / (n || 10) + Math.random() * 0.5;
    var sp = 35 + Math.random() * 70;
    particles.push({
      x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
      life: 0.9 + Math.random() * 0.5, max: 1.4, size: 3 + Math.random() * 4,
      color: color || C.pink, type: i % 3 === 0 ? 'heart' : 'dot'
    });
  }
}

// ---------- 音效与轻震动（纯合成，无音频资源；不可用时静默降级） ----------
var sfxCtx = null;
var sfxTried = false;
function sfxInit() {
  if (sfxTried) return;
  sfxTried = true;
  try {
    if (WX.createWebAudioContext) sfxCtx = WX.createWebAudioContext();
    else if (typeof globalThis !== 'undefined' && globalThis.AudioContext) sfxCtx = new globalThis.AudioContext();
    else if (typeof globalThis !== 'undefined' && globalThis.webkitAudioContext) sfxCtx = new globalThis.webkitAudioContext();
  } catch (e) { sfxCtx = null; }
}
// 每种音一个极短包络：{ 频率, 波形, 时长, 音量, 次音(可选升调) }
var SFX_TABLE = {
  tap:       { f: 620, wave: 'sine',     dur: 0.09, vol: 0.05, to: 760 },
  coin:      { f: 720, wave: 'triangle', dur: 0.12, vol: 0.06, to: 960 },
  draw:      { f: 340, wave: 'triangle', dur: 0.14, vol: 0.05, to: 260 },
  reveal:    { f: 520, wave: 'sine',     dur: 0.22, vol: 0.07, to: 880 },
  letter:    { f: 480, wave: 'sine',     dur: 0.16, vol: 0.05, to: 640 },
  milestone: { f: 560, wave: 'sine',     dur: 0.20, vol: 0.07, to: 840 },
  close:     { f: 420, wave: 'sine',     dur: 0.07, vol: 0.04, to: 360 },
  error:     { f: 260, wave: 'triangle', dur: 0.11, vol: 0.05, to: 220 },
  pop:       { f: 660, wave: 'sine',     dur: 0.08, vol: 0.05, to: 880 }
};
function playSfx(name) {
  if (!state || !state.sfxOn) return;
  sfxInit();
  if (!sfxCtx) return;
  var s = SFX_TABLE[name];
  if (!s) return;
  try {
    var t0 = (sfxCtx.currentTime || 0);
    var osc = sfxCtx.createOscillator();
    var gain = sfxCtx.createGain();
    osc.type = s.wave || 'sine';
    // 极短滑音：起音 → 目标音，柔和又 recognisable
    osc.frequency.setValueAtTime(s.f, t0);
    if (osc.frequency.linearRampToValueAtTime) osc.frequency.linearRampToValueAtTime(s.to || s.f, t0 + s.dur);
    // 短包络：3ms 淡入避免爆音，末尾归零
    gain.gain.setValueAtTime(0.0001, t0);
    if (gain.gain.linearRampToValueAtTime) {
      gain.gain.linearRampToValueAtTime(s.vol, t0 + 0.004);
      gain.gain.linearRampToValueAtTime(0.0001, t0 + s.dur);
    }
    osc.connect(gain);
    if (sfxCtx.destination) gain.connect(sfxCtx.destination);
    osc.start(t0);
    osc.stop(t0 + s.dur + 0.02);
  } catch (e) {}
}
function buzz(level) {
  if (!state || !state.buzzOn) return;
  try {
    if (!WX.vibrateShort) return;
    WX.vibrateShort({ type: (level === 'heavy' || level === 'medium') ? level : 'light' });
  } catch (e) {}
}

// ---------- 氛围白噪（round 35） ----------
// 持续环境声：循环白噪 buffer → lowpass 滤波塑形 → gain（受 state.numVol 衰减）
//   → LFO 呼吸调制。参数写死在 NOISE_TABLE（确定性）。所有 Audio 调用包 try/catch
//   静默降级（老基础库 / 无 AudioContext / shell 模式均不抛错）。noiseKind 是
//   模块级运行态，不进存档——切后台重开默认无声，符合低打扰。
var NOISE_TABLE = {
  rain: { lp: 900, gain: 0.10, lfo: 0.40, lfoDepth: 0.035, name: '小雨' },
  sea:  { lp: 620, gain: 0.12, lfo: 0.09, lfoDepth: 0.050, name: '海边' },
  wind: { lp: 380, gain: 0.08, lfo: 0.16, lfoDepth: 0.028, name: '风'   }
};
var NOISE_NAME = { rain: '小雨', sea: '海边', wind: '风' };
var _noiseBuf = null;
function getNoiseBuf() {
  if (!sfxCtx) return null;
  if (_noiseBuf) return _noiseBuf;
  try {
    var len = Math.floor((sfxCtx.sampleRate || 44100) * 2);
    var buf = sfxCtx.createBuffer(1, len, sfxCtx.sampleRate || 44100);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    _noiseBuf = buf;
    return buf;
  } catch (e) { return null; }
}
var noiseNodes = null; // { src, filter, gain, lfo, lfoGain }
var noiseKind = '';
function stopNoise() {
  if (!noiseNodes) { noiseKind = ''; return; }
  try { if (noiseNodes.src) noiseNodes.src.stop(0); } catch (e) {}
  try { if (noiseNodes.lfo) noiseNodes.lfo.stop(0); } catch (e) {}
  try { if (noiseNodes.src) noiseNodes.src.disconnect(); } catch (e) {}
  try { if (noiseNodes.filter) noiseNodes.filter.disconnect(); } catch (e) {}
  try { if (noiseNodes.gain) noiseNodes.gain.disconnect(); } catch (e) {}
  try { if (noiseNodes.lfo) noiseNodes.lfo.disconnect(); } catch (e) {}
  try { if (noiseNodes.lfoGain) noiseNodes.lfoGain.disconnect(); } catch (e) {}
  noiseNodes = null;
  noiseKind = '';
}
function startNoise(kind) {
  if (!state || !state.sfxOn) return false;
  sfxInit();
  if (!sfxCtx) return false;
  var cfg = NOISE_TABLE[kind];
  if (!cfg) return false;
  stopNoise(); // 切换前先停旧
  try {
    var buf = getNoiseBuf();
    if (!buf) return false;
    var src = sfxCtx.createBufferSource();
    src.loop = true;
    src.buffer = buf;
    var filter = sfxCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cfg.lp;
    var vol = (typeof state.numVol === 'number') ? state.numVol : 1;
    if (vol < 0) vol = 0; else if (vol > 1) vol = 1;
    var g = sfxCtx.createGain();
    g.gain.value = cfg.gain * vol;
    // LFO 呼吸：低频振荡器 → lfoGain 调制深度 → 接到主 gain.gain（AudioParam）
    var lfo = sfxCtx.createOscillator();
    lfo.frequency.value = cfg.lfo;
    var lfoGain = sfxCtx.createGain();
    lfoGain.gain.value = cfg.lfoDepth;
    src.connect(filter);
    filter.connect(g);
    if (sfxCtx.destination) g.connect(sfxCtx.destination);
    lfo.connect(lfoGain);
    lfoGain.connect(g.gain);
    src.start(0);
    lfo.start(0);
    noiseNodes = { src: src, filter: filter, gain: g, lfo: lfo, lfoGain: lfoGain };
    noiseKind = kind;
    return true;
  } catch (e) {
    stopNoise();
    return false;
  }
}
// 点设置行循环：off → rain → sea → wind → off。同 kind 再点 = 关掉。
function toggleNoise(kind) {
  if (kind === noiseKind) { stopNoise(); return false; }
  var ok = startNoise(kind);
  if (!ok) showToast('这个环境放不了声音');
  return ok;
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
// 日常天气氛围：全部按 (wk,x,y,w,h,t) 纯函数推算，无持久状态，自适应任意场景尺寸
function drawWeatherFx(wk, x, y, w, h, t) {
  if (!wk) return;
  var groundY = y + h * 0.72;
  if (wk.k === 'sunny') {
    ctx.fillStyle = 'rgba(255,214,140,0.10)';
    ctx.fillRect(x, y, w, h);
    for (var i = 0; i < 3; i++) {
      var s1 = randBy(i * 9 + 3), s2 = randBy(i * 7 + 11);
      var gx = x + ((s1 * w + t * (10 + i * 6)) % (w + 60)) - 30;
      var gy = y + h * (0.16 + 0.3 * i) + Math.sin(t * 0.7 + i) * 6;
      ctx.globalAlpha = 0.10 + 0.06 * Math.abs(Math.sin(t * 1.3 + i * 2));
      ctx.fillStyle = '#FFE9A8';
      ctx.beginPath(); ctx.arc(gx, gy, 14 + s2 * 12, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (wk.k === 'cloud') {
    ctx.fillStyle = 'rgba(190,200,214,0.10)';
    ctx.fillRect(x, y, w, h);
    for (var ci = 0; ci < 3; ci++) {
      var cs = 0.5 + randBy(ci * 13 + 5) * 0.6;
      var cxw = x + ((randBy(ci * 3 + 2) * (w + 140) + t * (6 + ci * 4)) % (w + 140)) - 70;
      var cyw = y + h * (0.12 + 0.2 * ci) + Math.sin(t * 0.4 + ci) * 4;
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#FFFDF8';
      ctx.beginPath();
      ctx.arc(cxw - 20 * cs, cyw + 4 * cs, 15 * cs, 0, Math.PI * 2);
      ctx.arc(cxw, cyw - 4 * cs, 21 * cs, 0, Math.PI * 2);
      ctx.arc(cxw + 22 * cs, cyw + 4 * cs, 15 * cs, 0, Math.PI * 2);
      ctx.rect(cxw - 22 * cs, cyw + 4 * cs, 46 * cs, 15 * cs);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (wk.k === 'rain') {
    ctx.fillStyle = 'rgba(120,140,158,0.14)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (var ri = 0; ri < 14; ri++) {
      var rxw = x + randBy(ri * 5 + 17) * w;
      var ryw = y + ((randBy(ri * 3 + 4) * h + t * 70) % h);
      ctx.beginPath(); ctx.moveTo(rxw, ryw); ctx.lineTo(rxw - 2.5, ryw + 8); ctx.stroke();
    }
    for (var rp = 0; rp < 3; rp++) {
      var pxw = x + randBy(rp * 11 + 41) * w;
      var ripple = (t * 0.9 + rp * 0.37) % 1;
      if (ripple < 0.6) {
        ctx.globalAlpha = 0.5 * (1 - ripple / 0.6);
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.beginPath(); ctx.ellipse(pxw, groundY + 6 + rp * 10, 10 + ripple * 26, 2.5 + ripple * 5, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  } else if (wk.k === 'fog') {
    ctx.fillStyle = 'rgba(236,240,244,0.14)';
    ctx.fillRect(x, y, w, h);
    for (var fi = 0; fi < 2; fi++) {
      var fw = w * (0.75 + randBy(fi * 7 + 9) * 0.5);
      var fxw = x + ((Math.sin(t * 0.12 + fi * 2) * 0.5 + 0.5) * (w - fw * 0.5) + (fi ? fw * 0.25 : 0));
      var fyw = y + h * (fi ? 0.5 : 0.24);
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = '#FFFFFF';
      fillRR(fxw, fyw, fw, h * 0.2, h * 0.1, '#FFFFFF');
      ctx.globalAlpha = 1;
    }
  }
}

// ---------- 氛围光影（round 31）----------
// 时段 → 天色纱映射表：按真实时钟 slotIndex 给场景罩一层很轻的"天色"。
// 返回 {top, bottom}（rgba 字符串，叠成从上到下的线性渐变），或 null（不叠）。
// 纯函数、不读 t/w/h、不分配新对象（返回预写常量）；同小时所有设备一致。
// 规则：白天三段 si 1/2/3 不叠（保持明亮）；si 0 晨光从上淡入；si 4 地面染橘子色；
//       si 5 薄暮紫从下起；si 6 安眠，夜场景自己够暗返回 null，其余场景给深夜感；
//       si 7 或越界返回 null；scene==='night' 且 si>=6 一律返回 null。
var SCENE_AMBIENT_MORNING = { top: 'rgba(255,214,150,0.14)', bottom: 'rgba(255,214,150,0)' };
var SCENE_AMBIENT_SUNSET = { top: 'rgba(255,158,104,0)', bottom: 'rgba(255,158,104,0.16)' };
var SCENE_AMBIENT_DUSK = { top: 'rgba(104,92,150,0)', bottom: 'rgba(104,92,150,0.18)' };
var SCENE_AMBIENT_NIGHTFALL = { top: 'rgba(64,74,120,0.16)', bottom: 'rgba(64,74,120,0.16)' };
function sceneAmbientParams(si, scene) {
  if (si < 0 || si > 7) return null;
  if (si === 1 || si === 2 || si === 3) return null;
  if (si >= 6 && scene === 'night') return null;
  if (si === 0) return SCENE_AMBIENT_MORNING;
  if (si === 4) return SCENE_AMBIENT_SUNSET;
  if (si === 5) return SCENE_AMBIENT_DUSK;
  if (si === 6) return SCENE_AMBIENT_NIGHTFALL;
  return null; // si === 7
}
// 绘制：在 drawScene 的 clip 内、restore 之前画一层从上到下的线性渐变天色纱。
// 早退优先（白天三段与夜场景 si>=6 直接 return，不创建渐变）。零每帧分配（颜色来自预写常量）。
function drawSceneAmbient(x, y, w, h, scene) {
  var ap = sceneAmbientParams(slotIndex(new Date().getHours()), scene);
  if (!ap) return;
  var g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, ap.top);
  g.addColorStop(1, ap.bottom);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

// 雨雾天窗玻璃留痕（round 45）：rain/fog 天，带窗场景（coffee / kitchen / night）的窗子上蒙一层薄雾 + 两道擦痕；
// rain 天再叠 1~2 条往下淌的水线（sin(t) 微动）。纯 t 派生、零状态、零随机；小图（分享卡缩略）也照画，
// 这是「屋里也有天气」的那一点氛围事实，跟着 drawScene 走即自然。
// fog 天比 rain 天更浓（雾气更厚），rain 天水线明显。
function drawWindowFog(scene, wx, wy, ww, wh, t) {
  var wk = todayWeather().k;
  if (wk !== 'rain' && wk !== 'fog') return;
  if (scene !== 'coffee' && scene !== 'kitchen' && scene !== 'night') return;
  ctx.save();
  // 限制在窗子矩形内
  ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip();
  // 雾气浓度：fog 天更浓
  var fogA = wk === 'fog' ? 0.20 : 0.12;
  ctx.fillStyle = 'rgba(255,255,255,' + fogA + ')';
  ctx.fillRect(wx, wy, ww, wh);
  // 两道歪斜擦痕（像是有人随手抹过）
  ctx.strokeStyle = 'rgba(255,255,255,' + (fogA + 0.10) + ')';
  ctx.lineWidth = Math.max(1, ww * 0.012);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(wx + ww * 0.18, wy + wh * 0.10);
  ctx.lineTo(wx + ww * 0.42, wy + wh * 0.62);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(wx + ww * 0.66, wy + wh * 0.18);
  ctx.lineTo(wx + ww * 0.84, wy + wh * 0.58);
  ctx.stroke();
  // rain 天：1~2 条往下淌的水线，sin(t) 微动
  if (wk === 'rain') {
    ctx.strokeStyle = 'rgba(220,235,245,0.35)';
    ctx.lineWidth = Math.max(0.8, ww * 0.008);
    for (var li = 0; li < 2; li++) {
      var lx = wx + ww * (0.30 + li * 0.36) + Math.sin(t * 0.8 + li) * ww * 0.02;
      var lTop = wy + wh * 0.15;
      var lBot = wy + wh * (0.70 + 0.10 * Math.sin(t * 1.2 + li * 1.7));
      ctx.beginPath(); ctx.moveTo(lx, lTop); ctx.lineTo(lx, lBot); ctx.stroke();
    }
  }
  ctx.restore();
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
    drawWindowFog(scene, x + 48, groundY + 21, 10, 18, t);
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
      drawWindowFog(scene, sx, y + 48, 46, 42, t);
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
    drawWindowFog(scene, x + 42, y + 26, 130, 150, t);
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
  // 日常天气氛围：同一天全设备一致，叠在场景/节气氛围上（只画大场景，避免缩略图过密）
  if (w >= 200) drawWeatherFx(todayWeather(), x, y, w, h, t);
  // 菇窝装修：已摆放的小物件画在场景最上层（clip 之后、描边之前；小图不画避免拥挤）
  if (w >= 200) drawDecoLayer(x, y, w, h, t);
  // 氛围光影（round 31）：按时辰给场景罩一层很轻的天色纱（缩略图也叠，夹在 clip 内）
  drawSceneAmbient(x, y, w, h, scene);
  // 节日加深（round 51）：节日大场面装饰画在 clip 内（deco/天气/ambient 之上、粒子层之下），
  // 只大场景画（w>=200，与 fx 粒子层同门）；非节日/无装饰 md 走 null 不画。
  if (w >= 200) {
    var _tm51 = termFor();
    var _hd = isHoliday(_tm51) ? holidayDecorFor(_tm51.md) : null;
    if (_hd) { try { _hd.draw(x, y, w, h, t); } catch (e) {} }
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

// ---------- 缓慢成长痕迹（round 39）----------
// 伞盖斑点/纹路随相伴天数慢慢长出来（4 档，0 档没痕迹），再叠一枚当季小点。
// 坐标与 drawMushroom 原有斑点同一局部坐标系（已 translate 到蘑菇中心、已 scale）：
// 每项 [x, y, rx, ry, alpha]，全部落在伞盖范围内（x ∈ [-50,50]，y ∈ [-74,-10]）。
var CAP_GROWTH_MARKS = [
  [],
  [[14, -46, 2.6, 2.1, 0.75], [-16, -44, 2.2, 1.8, 0.7]],
  [[14, -46, 2.6, 2.1, 0.75], [-16, -44, 2.2, 1.8, 0.7], [-30, -50, 2.0, 1.6, 0.7], [32, -26, 2.4, 2.0, 0.72]],
  [[14, -46, 2.6, 2.1, 0.75], [-16, -44, 2.2, 1.8, 0.7], [-30, -50, 2.0, 1.6, 0.7], [32, -26, 2.4, 2.0, 0.72], [-8, -22, 1.8, 1.5, 0.68], [0, -62, 2.0, 1.6, 0.65]]
];
// 当季小点：index = seasonOfMonth(mon)（0 春 / 1 夏 / 2 秋 / 3 冬）
var CAP_SEASON_FLECK = [
  { x: -42, y: -40, r: 2.4, color: '#F6CDD0' },
  { x: 38, y: -50, r: 2.2, color: '#9DC99B' },
  { x: 44, y: -34, r: 2.4, color: '#E8B75B' },
  { x: -6, y: -64, r: 2.0, color: '#FFFFFF' }
];
// 相伴天数 → 成长档位：<7 天 0 档（没痕迹）/ <30 天 1 档 / <100 天 2 档 / ≥100 天 3 档
function capGrowthTier(days) {
  var d = (days === undefined) ? daysTogether() : days;
  if (typeof d !== 'number' || isNaN(d) || d < 0) return 0;
  if (d < 7) return 0;
  if (d < 30) return 1;
  if (d < 100) return 2;
  return 3;
}
// 画成长痕迹（在原有斑点之后、同一局部坐标系内；opts.growth 未传/0 时不会调用 → 旧调用零变化）
function drawMushroomGrowthMarks(tier, spotColor) {
  var marks = CAP_GROWTH_MARKS[tier];
  if (!marks || !marks.length) return;
  var col = spotColor || '#FFF5E6';
  ctx.save();
  // 乘上进入时的基础透明度（如 easter:'hide' 渐隐），避免把渐隐盖掉；正常绘制 baseA=1 时与历史一致
  var baseA = (typeof ctx.globalAlpha === 'number') ? ctx.globalAlpha : 1;
  for (var i = 0; i < marks.length; i++) {
    var m = marks[i];
    ctx.globalAlpha = baseA * ((typeof m[4] === 'number') ? m[4] : 0.75);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(m[0], m[1], m[2], m[3], 0.2, 0, Math.PI * 2);
    ctx.fill();
    // 浅纹路：每个斑点外再描一圈细弧线
    ctx.globalAlpha = baseA * 0.42;
    ctx.strokeStyle = col;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(m[0], m[1], m[2] + 1.6, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
// 画当季小点（同一局部坐标系内；opts.season 未传时不会调用）
function drawMushroomSeasonFleck(season) {
  var idx = clamp(season, 0, CAP_SEASON_FLECK.length - 1);
  var f = CAP_SEASON_FLECK[idx];
  if (!f) return;
  ctx.save();
  ctx.globalAlpha = ((typeof ctx.globalAlpha === 'number') ? ctx.globalAlpha : 1) * 0.85;
  ctx.fillStyle = f.color;
  ctx.beginPath();
  ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---------- 蘑菇绘制 ----------
function drawMushroom(cx, cy, s, cap, t, opts) {
  opts = opts || {};
  var breath = Math.sin(t * 2.2) * 0.025 + 1;
  var floatY = Math.sin(t * 1.6) * 2.5;
  var blink = (Math.sin(t * 0.9) > 0.986) || opts.blink;
  var mood = opts.mood || 'calm';
  var idleK = opts.idle || '';
  // 主动凑近（round 44）：到位后挥挥帽，覆盖原待机动作（复用 round9 'wave' 现成姿态）。
  // 走动期 drawHomeMushroom 已传 comingOver:0，这里不会覆盖 walk 视觉；拎起/抱抱/坐姿态由各自 opts 守门，不冲突。
  if (opts.comingOver === 1) idleK = 'wave';
  var idleP = typeof opts.idlePhase === 'number' ? clamp(opts.idlePhase, 0, 1) : 0;

  // 待机行为：小幅度的姿态变化，不改变整体布局
  var idleTilt = 0;
  var idleHop = 0;
  var idleStretch = 1;
  if (idleK === 'sway') idleTilt = Math.sin(t * 2.2) * 0.06;
  else if (idleK === 'listen') idleTilt = -0.05 + Math.sin(t * 1.3) * 0.012;
  else if (idleK === 'brim') idleTilt = 0.05;
  else if (idleK === 'nap') idleTilt = 0.07;
  else if (idleK === 'sniff') idleTilt = Math.sin(idleP * Math.PI * 2) * 0.04;
  else if (idleK === 'bounce') idleHop = -Math.abs(Math.sin(idleP * Math.PI)) * 7;
  else if (idleK === 'stretch') idleStretch = 1 + Math.sin(idleP * Math.PI) * 0.05;
  if (idleK === 'nap') blink = true;
  if (idleK === 'blink' && idleP > 0.35 && idleP < 0.62) blink = true;
  if (opts.blink) blink = true;
  // 走路视觉（round 21）：走动期轻微上下 bob + 小幅左右摇摆，落地即停。
  // walkProg ∈ (0,1]，bob 用 sin(progress*π*3)*2 像素，sway 用 sin(progress*π*2) 弧度。
  var walkProg = typeof opts.walk === 'number' ? clamp(opts.walk, 0, 1) : 0;
  var walkBob = 0, walkSway = 0;
  if (walkProg > 0 && !(opts.lifted || opts.liftDrop || opts.hug)) {
    walkBob = Math.sin(walkProg * Math.PI * 3) * 2;
    walkSway = Math.sin(walkProg * Math.PI * 2) * 0.04;
  }

  // 部位级触摸的瞬时反馈（round 23，round 12 只传给首页主菇）：
  // 进度 p 从 1 衰减到 0，用 sin 回弹曲线做压扁/弹跳。
  var tzK = opts.touchZone || '';
  var tzT = (typeof opts.touchFxT === 'number') ? opts.touchFxT : 0;
  var tzP = tzK ? clamp(tzT / 0.6, 0, 1) : 0; // 0(末) ~ 1(始)
  var tzScaleX = 1, tzScaleY = 1;
  if (tzK && tzP > 0) {
    var spring = Math.sin(tzP * Math.PI); // 起手最大、衰减到 0 的半波
    if (tzK === 'cap') tzScaleY = 1 - 0.06 * spring;          // 帽子压扁再回弹
    else if (tzK === 'stem') {
      var sq2 = 0.08 * spring;                               // 整只 squash 弹一下
      tzScaleX = 1 + sq2; tzScaleY = 1 - sq2;
    }
  }

  // 隐藏彩蛋瞬时形变（round 25）：触发态优先级最高，触发时压住 walk/touch 视觉。
  // 进度 p = 1 - easterT/maxT，起手最强→淡出。
  var easterK = opts.easter || '';
  var easterT = (typeof opts.easterT === 'number') ? opts.easterT : 0;
  var easterRot = 0, easterScale = 1, easterScaleY2 = 1, easterScaleHat = 1, easterAlpha = 1, easterMood = '';
  if (easterK && easterT > 0) {
    var maxT = easterK === 'hide' ? 1.4 : 1.2;
    var p = clamp(1 - easterT / maxT, 0, 1);
    if (easterK === 'roll') {
      // 翻身：轻微翻滚 + 变扁再回弹 + 困倦表情
      easterRot = Math.sin(p * Math.PI) * 0.5;
      easterScaleY2 = 1 - 0.15 * Math.sin(p * Math.PI);
      easterMood = 'sleepy';
    } else if (easterK === 'hide') {
      // 藏进伞：整只缩小藏起 + 帽子放大遮挡 + 渐隐
      easterScale = 1 - 0.3 * p;
      easterScaleHat = 1 + 0.4 * p;
      easterAlpha = 1 - 0.6 * p;
    }
  }

  // 坐蒲团（round 30）：停留相坐在软蒲团上时整只压扁（scaleY 0.86）并底部对齐；
  // 与 walk/touch/easter 变换叠加共存；分享卡不传 sit，不泄漏。
  var sitY = (opts.sit && !(opts.lifted || opts.liftDrop || opts.hug)) ? 0.86 : 1;

  ctx.save();
  if (easterAlpha < 1) ctx.globalAlpha = easterAlpha;
  ctx.translate(cx, cy + floatY + idleHop + walkBob + (sitY < 1 ? (1 - sitY) * 48 * s : 0));
  if (easterRot || idleTilt || walkSway) ctx.rotate(easterRot + idleTilt + walkSway);
  ctx.scale(s * breath * tzScaleX * easterScale, s * breath * idleStretch * tzScaleY * easterScaleY2 * easterScale * sitY);

  // 影子
  ctx.fillStyle = 'rgba(74,59,50,0.12)';
  ctx.beginPath(); ctx.ellipse(0, 48, 40, 9, 0, 0, Math.PI * 2); ctx.fill();

  // 脚
  ctx.fillStyle = '#EFE2CF';
  ctx.beginPath(); ctx.ellipse(-16, 43, 9, 5, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(16, 43, 9, 5, 0.2, 0, Math.PI * 2); ctx.fill();

  // 拎起/抱抱的视觉形变：在已 translate 到 cx,cy 的坐标系内额外加缩放/倾斜
  var lifted = !!opts.lifted;
  var drop = opts.liftDrop;
  var hug = !!opts.hug;
  if (lifted || drop || hug) {
    var lScaleX = 1, lScaleY = 1, lRot = 0;
    if (drop) {
      var p = clamp(drop.t / 0.32, 0, 1);
      var ease = 1 - (1 - p) * (1 - p);
      var bounce = Math.sin(p * Math.PI) * (1 - p) * 0.16;
      lScaleX = 1 + 0.08 * (1 - ease) + bounce;
      lScaleY = 1 - 0.08 * (1 - ease) - bounce;
    } else if (lifted) {
      lScaleX = 1.08; lScaleY = 1.08;
      lRot = Math.sin(t * 3) * 0.05;
    }
    if (hug) {
      // 抱抱：横向拉宽、纵向压扁，轻微左倾
      lScaleX *= 1.06; lScaleY *= 0.94; lRot += -0.06;
    }
    ctx.scale(lScaleX, lScaleY);
    if (lRot) ctx.rotate(lRot);
  }
  // 拎起时下方再加一个投影（落地点的暗示）
  if (lifted) {
    ctx.fillStyle = 'rgba(74,59,50,0.10)';
    ctx.beginPath(); ctx.ellipse(0, 52, 42, 9, 0, 0, Math.PI * 2); ctx.fill();
  }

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
  var lArmX = -28, lArmY = 14 + arm, lArmR = -0.5;
  var rArmX = 28, rArmY = 14 - arm, rArmR = 0.5;
  if (idleK === 'wave') { rArmX = 31; rArmY = 5 - Math.abs(Math.sin(t * 7)) * 5; rArmR = 0.9; }
  else if (idleK === 'stretch') { lArmX = -32; rArmX = 32; lArmY = 10; rArmY = 10; }
  ctx.fillStyle = '#FFF8EC';
  ctx.beginPath(); ctx.ellipse(lArmX, lArmY, 8, 5, lArmR, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(rArmX, rArmY, 8, 5, rArmR, 0, Math.PI * 2); ctx.fill();

  // 菌褶底
  ctx.fillStyle = '#E9D4BC';
  ctx.beginPath(); ctx.ellipse(0, -12, 46, 11, 0, 0, Math.PI * 2); ctx.fill();

  // 伞盖（带毛茸茸边）；hide 彩蛋时伞盖纵向放大（伞盖变成遮挡的大帽子）
  var capColor = cap.hat || C.pink;
  ctx.save();
  if (easterScaleHat !== 1) ctx.scale(1, easterScaleHat);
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
  // 缓慢成长痕迹（round 39）：伞盖斑点/纹路随相伴天数长出来 + 当季小点；未传 growth/season 零变化
  if (typeof opts.growth === 'number' && opts.growth >= 1) drawMushroomGrowthMarks(opts.growth, cap.spot);
  if (typeof opts.season === 'number') drawMushroomSeasonFleck(opts.season);

  // 眼睛
  var eyeOX = 0, eyeOY = 0, eyeS = 1;
  if (idleK === 'look') eyeOX = Math.sin(idleP * Math.PI * 2) * 2.2;
  else if (idleK === 'star') eyeOY = -2.4;
  if (mood === 'curious') eyeS = 1.14;
  else if (mood === 'excited') eyeS = 1.08;
  else if (mood === 'miss') { eyeOY = 1.2; eyeS = 0.95; }
  // 拎起时眼睛瞪大（惊讶/开心）
  if (opts.lifted) eyeS *= 1.22;
  // 抱抱时眼睛眯眯（满足）
  if (opts.hug) eyeS *= 0.7;
  if (blink) {
    ctx.strokeStyle = '#4A3B32'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-14 + eyeOX, 9); ctx.lineTo(-6 + eyeOX, 9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6 + eyeOX, 9); ctx.lineTo(14 + eyeOX, 9); ctx.stroke();
  } else {
    ctx.fillStyle = '#4A3B32';
    ctx.beginPath(); ctx.ellipse(-10 + eyeOX, 9 + eyeOY, 3.2 * eyeS, 4.4 * eyeS, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(10 + eyeOX, 9 + eyeOY, 3.2 * eyeS, 4.4 * eyeS, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(-11 + eyeOX, 7.5 + eyeOY, 1.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(9 + eyeOX, 7.5 + eyeOY, 1.2, 0, Math.PI * 2); ctx.fill();
  }

  // 腮红
  ctx.fillStyle = 'rgba(235,140,135,0.38)';
  ctx.beginPath(); ctx.ellipse(-19, 17, 6, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(19, 17, 6, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  // 部位级触摸：挠腮时脸侧淡淡粉晕（半透明，随反馈时间淡出；仅首页主菇会传 touchZone）
  if (tzK === 'cheek' && tzP > 0) {
    ctx.save();
    ctx.globalAlpha = 0.22 * tzP;
    ctx.fillStyle = '#F0A6BE';
    ctx.beginPath(); ctx.ellipse(-21, 17, 11, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(21, 17, 11, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // 嘴
  ctx.strokeStyle = '#8B6D5C'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  ctx.beginPath();
  if (opts.capMood === 'sleepy') mood = 'sleepy';
  if (easterMood === 'sleepy') {
    // 翻身彩蛋：困倦 w 形小嘴（两个连着的小半圆）
    ctx.arc(-2.6, 18, 2.6, 0.15, Math.PI - 0.15);
    ctx.moveTo(2.6 + 2.6, 18);
    ctx.arc(2.6, 18, 2.6, 0.15, Math.PI - 0.15);
  } else if (mood === 'sleepy' || idleK === 'nap') {
    ctx.arc(0, 20, 2.5, 0, Math.PI);
  } else if (mood === 'happy' || mood === 'excited' || idleK === 'hum') {
    ctx.arc(0, 15, 5, 0.15, Math.PI - 0.15);
  } else if (mood === 'curious') {
    ctx.arc(0, 17, 3.2, 0.3, Math.PI - 0.3);
  } else if (mood === 'miss') {
    ctx.arc(0, 19, 2.2, 0.2, Math.PI - 0.2);
  } else {
    ctx.arc(0, 17, 4, 0.2, Math.PI - 0.2);
  }
  ctx.stroke();

  // 道具
  var prop = opts.prop || '';
  if (opts.grow >= 2) drawMushroomGrow(opts.grow);
  // 围巾 / 蝴蝶结：outfit 优先（scarfColor/bowColor 非空时按颜色画），否则按 bond/streak 默认
  var scarfColor = opts.scarfColor || '#E8837A';
  var bowColor = opts.bowColor || '#F7D98A';
  if (opts.scarf) drawMushroomScarf(scarfColor);
  if (opts.bow) drawMushroomBow(bowColor);
  if (prop === 'sprout') drawMushroomSprout(opts.bloom);
  else if (prop === 'scarf') drawMushroomScarf(scarfColor);
  else if (prop === 'bow') drawMushroomBow(bowColor);
  else if (prop === 'pot') {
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
  } else if (prop === 'star') drawMushroomStarProp(t);
  else if (prop === 'note') {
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
  // 待机小动作的形态提示（轻量、不抢占道具）
  drawMushroomIdleHint(idleK, idleP, idleHop, t);
  if (opts.happyMark) {
    ctx.fillStyle = 'rgba(232,131,122,0.75)';
    var hmx = 36, hmy = -58 - Math.sin(t * 2.6) * 3;
    ctx.beginPath(); ctx.arc(hmx - 4, hmy, 2.6, 0, Math.PI * 2); ctx.arc(hmx + 4, hmy, 2.6, 0, Math.PI * 2); ctx.fill();
    text('♪', 46, hmy - 8, 10, '#E8837A', 'center', 'bold');
  }
  // 衣帽间 extras：眼镜 / 帽尖小花（在已 translate 到蘑菇中心、已 scale 的坐标系内）
  if (opts.extras && opts.extras.length) {
    for (var ei = 0; ei < opts.extras.length; ei++) {
      var ew = wardrobeById(opts.extras[ei]);
      if (!ew) continue;
      if (ew.id === 'extra-glasses') drawMushroomExtraGlasses();
      else if (ew.id === 'extra-goldGlasses') drawMushroomExtraGlasses('#D4A24A', '#8A6A2A');
      else if (ew.id === 'extra-flower') drawMushroomExtraFlower(t);
    }
  }
  // 抱抱：帽尖冒 2~3 个上浮爱心（确定性偏移，别真随机）
  if (opts.hug) {
    for (var hi = 0; hi < 3; hi++) {
      var hp = (t * 0.9 + hi * 0.4) % 1;
      var hx = -14 + hi * 14 + Math.sin((t + hi) * 2) * 3;
      var hy2 = -78 - hp * 26;
      ctx.globalAlpha = clamp(1 - hp, 0, 1) * 0.85;
      text('♥', hx, hy2, 10, '#F0A6BE', 'center', 'bold');
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (easterAlpha < 1) ctx.globalAlpha = 1;
}

// 衣帽间 extras 的小绘制助手（画在已 translate 到蘑菇中心、已 scale 的坐标系内）
function drawMushroomExtraGlasses(frameColor, lensColor) {
  ctx.strokeStyle = frameColor || '#5A4A3E'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(-9, 9, 7, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(9, 9, 7, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-2, 9); ctx.lineTo(2, 9); ctx.stroke();
  ctx.fillStyle = lensColor || 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.arc(-9, 9, 6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(9, 9, 6, 0, Math.PI * 2); ctx.fill();
}
function drawMushroomExtraFlower(t) {
  var fy = -72 + Math.sin(t * 2) * 2;
  ctx.fillStyle = '#F0A6BE';
  for (var p = 0; p < 5; p++) {
    var a = (Math.PI * 2 * p) / 5 - Math.PI / 2;
    ctx.beginPath(); ctx.arc(-30 + Math.cos(a) * 4, fy + Math.sin(a) * 4, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#F7D98A';
  ctx.beginPath(); ctx.arc(-30, fy, 2.4, 0, Math.PI * 2); ctx.fill();
}

// 蘑菇装饰/道具绘制助手：从 drawMushroom 拆出的小块，画在已 translate 到蘑菇中心、已 scale 的坐标系内
function drawMushroomGrow(grow) {
  ctx.strokeStyle = '#7FAF86'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -74); ctx.quadraticCurveTo(2, -86, 0, -94); ctx.stroke();
  ctx.fillStyle = '#9DC99B';
  ctx.beginPath(); ctx.ellipse(-7, -94, 7, 4, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(8, -96, 7, 4, 0.4, 0, Math.PI * 2); ctx.fill();
  if (grow >= 3) {
    ctx.fillStyle = '#F7D2C8';
    ctx.beginPath(); ctx.arc(0, -100, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#F5D98B';
    ctx.beginPath(); ctx.arc(0, -100, 2.2, 0, Math.PI * 2); ctx.fill();
  }
}
function drawMushroomSprout(bloom) {
  ctx.strokeStyle = '#7FAF86'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -74); ctx.quadraticCurveTo(2, -86, 0, -94); ctx.stroke();
  ctx.fillStyle = '#9DC99B';
  ctx.beginPath(); ctx.ellipse(-7, -94, 7, 4, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(8, -96, 7, 4, 0.4, 0, Math.PI * 2); ctx.fill();
  if (bloom) {
    ctx.fillStyle = '#F7D2C8';
    ctx.beginPath(); ctx.arc(0, -100, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#F5D98B';
    ctx.beginPath(); ctx.arc(0, -100, 2.2, 0, Math.PI * 2); ctx.fill();
  }
}
function drawMushroomScarf(color) {
  var c = color || '#E8837A';
  ctx.strokeStyle = c; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-18, -4); ctx.quadraticCurveTo(0, 6, 18, -4); ctx.stroke();
  fillRR(12, -2, 9, 24, 4, c, '#D26E66', 1);
}
function drawMushroomBow(color) {
  var c = color || '#F7D98A';
  ctx.fillStyle = c;
  ctx.beginPath(); ctx.ellipse(-12, -66, 10, 6, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(12, -66, 10, 6, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#E8B75B';
  ctx.beginPath(); ctx.arc(0, -66, 4.5, 0, Math.PI * 2); ctx.fill();
}
function drawMushroomStarProp(t) {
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
}
// 待机小动作的形态提示：从 drawMushroom 拆出，保持轻量、不抢占道具
function drawMushroomIdleHint(idleK, idleP, idleHop, t) {
  if (idleK === 'hum') {
    var hb = Math.sin(t * 4) * 2;
    ctx.fillStyle = '#E8837A';
    ctx.beginPath(); ctx.arc(34, -34 + hb, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(36, -48 + hb, 2.4, 15);
    ctx.beginPath(); ctx.ellipse(42, -47 + hb, 5, 3, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(232,131,122,0.55)';
    ctx.beginPath(); ctx.arc(18, -50 - hb, 2.4, 0, Math.PI * 2); ctx.fill();
  } else if (idleK === 'star') {
    ctx.fillStyle = '#F7D98A';
    var sx2 = 36 + Math.sin(idleP * Math.PI * 2) * 3;
    var sy2 = -66 - idleP * 10;
    ctx.beginPath();
    for (var sq = 0; sq < 10; sq++) {
      var sa = -Math.PI / 2 + (Math.PI * sq) / 5;
      var sr = sq % 2 === 0 ? 5 : 2.2;
      var spx = sx2 + Math.cos(sa) * sr, spy = sy2 + Math.sin(sa) * sr;
      if (sq === 0) ctx.moveTo(spx, spy); else ctx.lineTo(spx, spy);
    }
    ctx.closePath(); ctx.fill();
  } else if (idleK === 'sniff') {
    ctx.strokeStyle = 'rgba(232,131,122,0.65)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (var nq = 0; nq < 2; nq++) {
      var ny2 = 6 - nq * 7 - idleP * 3;
      ctx.beginPath(); ctx.moveTo(26, ny2); ctx.quadraticCurveTo(33, ny2 - 3, 40, ny2); ctx.stroke();
    }
  } else if (idleK === 'bounce' && idleHop < -1) {
    ctx.strokeStyle = 'rgba(232,131,122,0.5)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-34, 50); ctx.lineTo(-42, 54); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(34, 50); ctx.lineTo(42, 54); ctx.stroke();
  } else if (idleK === 'brim') {
    var hy = -8 + Math.sin(idleP * Math.PI) * 2;
    ctx.fillStyle = '#FFF8EC';
    ctx.beginPath(); ctx.ellipse(42, hy, 7, 5, 0.4, 0, Math.PI * 2); ctx.fill();
  } else if (idleK === 'nap') {
    text('Z', 34, -56 - Math.sin(t * 1.4) * 3, 13, '#B9A9C8', 'center', 'bold');
    text('z', 44, -68 - Math.sin(t * 1.4 + 1) * 3, 9, '#C9BBD6', 'center', 'bold');
  } else if (idleK === 'wave') {
    ctx.strokeStyle = 'rgba(232,131,122,0.55)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(40, 4, 8, -0.7, 0.5); ctx.stroke();
  }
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
  var hdrTitle = chosenTitle();
  if (hdrTitle) {
    ctx.font = 'normal 11px ' + FONT;
    var dlw = ctx.measureText(dateLine).width;
    var tbx = 18 + dlw + 8;
    if (tbx + 72 < W - 196) {
      fillRR(tbx, 48, 72, 18, 9, '#F8E9E1', '#EAD3C8', 1);
      text(fitText('✦ ' + hdrTitle.name, 62, 9), tbx + 36, 57, 9, '#B06D5F', 'center', 'bold');
    }
  }
  // 避开右上角微信系统胶囊（y < 44 不放自定义控件）
  fillRR(W - 190, 46, 74, 24, 12, '#F8E9E1', '#EAD3C8', 1);
  text('✦ 晒一晒', W - 153, 58, 10.5, '#B06D5F', 'center', 'bold');
  addHot(W - 190, 46, 74, 24, function () { openShareSheet(); });
  // 菇友档案快捷入口：放在晒一晒与菇币之间
  fillRR(W - 112, 46, 30, 24, 12, '#F3F0E8', '#E0D8CC', 1);
  text('友', W - 97, 58, 10.5, '#7A6353', 'center', 'bold');
  addHot(W - 112, 46, 30, 24, function () { openMatesPanel(); });
  fillRR(W - 78, 46, 60, 24, 12, '#FFF3DC', '#F0DFC0', 1);
  ctx.fillStyle = C.gold;
  ctx.beginPath(); ctx.arc(W - 68, 58, 6, 0, Math.PI * 2); ctx.fill();
  text('' + state.coins, W - 56, 58, 12.5, '#9A6E34', 'left', 'bold');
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
  // 小物件环境（round 30）：drawScene 里 drawDecoLayer 画物件时已需要主菇位置/钟点，
  // 故在 drawScene 之前挂上 DECO_ENV（指向 _decoEnvCache 复用对象，零分配）。
  // walkPos 此刻返回的位置与随后 drawHomeSceneCard 再算的位置一致（同一 t、同一状态，幂等）。
  var _mood0 = liveMood(si);
  var _wp0 = walkPos(t, si, _mood0.key, todayWeather().k, cardY, cardH);
  DECO_ENV = _decoEnvCache;
  _decoEnvCache.hour = now.getHours();
  _decoEnvCache.mx = _wp0.x;
  _decoEnvCache.my = _wp0.y;
  _decoEnvCache.w = 343;
  drawScene(16, cardY, 343, cardH, slot.scene, t);
  DECO_ENV = null; // 物件已画完，复位避免泄漏给非首页调用方
  var moodState = _mood0;
  var idleAct = idleActAt(si, moodState.key, t);
  // 状态胶囊 + 今日小事件 + 节气 / 跨年徽章 + 小菇
  drawHomeSceneCard(t, si, slot, cap, daySeed, cardY, cardH, moodState, idleAct);
  drawCompanionStage(cardY);
  // 台词条：情绪事件与待机小动作交替出现（先算好 beat，小红点按钮仍在下面画）
  var barY = cardY + cardH - 56;
  fillRR(28, barY, 319, 44, 14, 'rgba(255,253,249,0.92)');
  var beat = Math.floor(t / IDLE_PERIOD);
  var line = slot.act;
  // 拎起 / 落地 / 抱抱专属台词优先；其次走位台词（走动期 / 到位天气碎碎念）
  if (ui.lifted || ui.liftDrop) line = LIFT_LINES[hashStr('lift|' + todayKey() + '|' + beat) % LIFT_LINES.length];
  else if (ui.hugGlow > 0) line = HUG_LINES[hashStr('hug|' + todayKey() + '|' + beat) % HUG_LINES.length];
  else {
    var tmNow = termFor();
    var wsNow = ui.walkState;
    var sitNow = !!(wsNow && wsNow.phase !== 'walk' && wsNow.toSpot && wsNow.toSpot.k === 'mat' && walkDecoCushion() && !ui.holding);
    var wl = walkLine(t, si, moodState.key, todayWeather().k);
    // 优先级：拎起/抱抱（上面分支）> 走动期「正慢慢踱到…」/坐蒲团 SIT_LINES > 情绪事件偶拍 why
    //   > 午后小憩偶数拍 NAP_LINES（round 48，主菇命中窗且停留相）> 节气日偶数拍应景话
    //   > 停留相偶数拍天气碎碎念 > 奇数拍 idleAct / cap.desc。
    // 节气节日陪伴（round 41）；情绪事件（moodState.ev）优先于小憩/节气句/天气句，避免好客/想你/满足/开心被挤没。
    var _beatNap = Math.floor(t / IDLE_PERIOD);
    var _wsNap = ui.walkState;
    var _napNowLine = napDue(todayKey(), si, _beatNap) && _wsNap && _wsNap.phase !== 'walk' && !ui.lifted && !ui.liftDrop && !ui.holding && !(ui.hugGlow > 0) && !ui.easterFx && !ui.comingOver;
    if (wl && ((wsNow && wsNow.phase === 'walk') || sitNow)) line = wl;
    else if (moodState.ev && beat % 2 === 0) line = moodState.why;
    else if (_napNowLine && beat % 2 === 0) line = NAP_LINES[hashStr('napline|' + todayKey() + '|' + Math.floor(_beatNap / 6)) % NAP_LINES.length];
    // 节日加深（round 51）：节日偶数拍优先用 HOLIDAY_LINES 专属句，非节日日/无该 md 走通用 termCompanyLine 不变。
    else if (tmNow && isHoliday(tmNow) && beat % 2 === 0) line = (HOLIDAY_LINES[tmNow.md] || [termCompanyLine(tmNow)])[hashStr('holiday|' + todayKey() + '|' + Math.floor(beat / 2)) % (HOLIDAY_LINES[tmNow.md] ? HOLIDAY_LINES[tmNow.md].length : 1)];
    else if (tmNow && beat % 2 === 0) line = termCompanyLine(tmNow);
    // 晨睡仪式（round 54）：夜 slot（si=7）偶拍用安眠专属句，仍让位于情绪事件/节气偶拍；
    // 优先于通用天气句与奇数拍 idle。非 si=7 逐字节不变。
    else if (si === 7 && beat % 2 === 0) line = nightSlotLine(todayKey(), beat);
    else if (wl) line = wl;
    else if (moodState.ev) line = idleAct.text;
    else if (beat % 2 === 1) line = idleAct.text;
    else if (randBy(daySeed) > 0.6) line = cap.desc;
  }
  drawTextLines(line, 42, barY + 22, 290, 12, C.ink, 17, 'left');
  drawHomeBarExtras(barY);
  // 时光轴
  drawHomeTimeline(t, si, realIdx, cardY, cardH);
  // 互动按钮
  drawHomeQuickActions(cardY, cardH);
}
// 节气节日陪伴小物（round 41）：节气/节日当天场景卡左下角内侧画一件应景小手绘小物。
// 按 TERMS 条目的 fx 分四类（sparkle 小星 / snow 小雪堆+雪花 / petal 小花 / leaf 小橙叶）；
// 纯视觉、无热点、无奖励、零随机、不进存档/分享卡（drawShareCard 直接 drawScene 不经过这里）。
function drawTermOrnament(t, si, cardY, cardH) {
  var tm = termFor();
  if (!tm) return;
  var fx = tm.fx || 'sparkle';
  // 场景卡左下角内侧、台词条（drawHome 里 barY = cardY + cardH - 56 起 44 高）上方留 10px 的空位
  var ox = 38, oy = cardY + cardH - 66;
  ctx.save();
  if (fx === 'snow') {
    // 一小堆雪 + 一片小雪花（三条交叉线）
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath(); ctx.ellipse(ox, oy, 11, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(226,236,250,0.95)';
    ctx.beginPath(); ctx.ellipse(ox - 4, oy - 1, 5, 2.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
    var flkX = ox + 9, flkY = oy - 11 + Math.sin(t * 2) * 1.4;
    for (var a = 0; a < 3; a++) {
      var ang = (Math.PI / 3) * a;
      ctx.beginPath();
      ctx.moveTo(flkX - Math.cos(ang) * 4, flkY - Math.sin(ang) * 4);
      ctx.lineTo(flkX + Math.cos(ang) * 4, flkY + Math.sin(ang) * 4);
      ctx.stroke();
    }
  } else if (fx === 'petal') {
    // 小粉花（5 瓣 + 小绿茎）
    ctx.strokeStyle = '#7FAF86'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ox, oy + 5); ctx.quadraticCurveTo(ox + 1, oy, ox, oy - 5); ctx.stroke();
    ctx.fillStyle = '#9DC99B';
    ctx.beginPath(); ctx.ellipse(ox + 5, oy + 3, 4, 2, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#F6C7D0';
    for (var p = 0; p < 5; p++) {
      var pa = (Math.PI * 2 * p) / 5 - Math.PI / 2;
      ctx.beginPath(); ctx.arc(ox + Math.cos(pa) * 4.5, oy - 8 + Math.sin(pa) * 4.5, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#F7D98A';
    ctx.beginPath(); ctx.arc(ox, oy - 8, 2.2, 0, Math.PI * 2); ctx.fill();
  } else if (fx === 'leaf') {
    // 一小片橙叶（旋转椭圆 + 叶脉）
    var lrot = -0.5 + Math.sin(t * 1.2) * 0.08;
    ctx.save();
    ctx.translate(ox, oy - 4);
    ctx.rotate(lrot);
    ctx.fillStyle = '#E8B75B';
    ctx.beginPath(); ctx.ellipse(0, 0, 9, 4.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#C98E3C'; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(8, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-2, -2.4); ctx.lineTo(2, 0.4); ctx.moveTo(2, 2.4); ctx.lineTo(-2, -0.4); ctx.stroke();
    ctx.restore();
  } else {
    // sparkle：一颗小星星 + 两点闪烁（sin(t*2) 呼吸）
    var tw = 0.7 + 0.3 * Math.sin(t * 2);
    ctx.fillStyle = '#F7D98A';
    ctx.globalAlpha = tw;
    var sx = ox, sy = oy - 5;
    ctx.beginPath();
    for (var q = 0; q < 10; q++) {
      var qa = -Math.PI / 2 + (Math.PI * q) / 5;
      var qr = q % 2 === 0 ? 7 : 3;
      var qx = sx + Math.cos(qa) * qr, qy = sy + Math.sin(qa) * qr;
      if (q === 0) ctx.moveTo(qx, qy); else ctx.lineTo(qx, qy);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#FFF1C4';
    ctx.beginPath(); ctx.arc(ox - 9, oy - 9, 1.6 + 0.8 * Math.sin(t * 2 + 1), 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(ox + 9, oy - 10, 1.4 + 0.7 * Math.sin(t * 2 + 2), 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
// 场景卡：状态胶囊 + 今日小事件 + 节气 / 跨年徽章 + 小菇
function drawHomeSceneCard(t, si, slot, cap, daySeed, cardY, cardH, moodState, idleAct) {
  fillRR(28, cardY + 12, 88, 24, 12, 'rgba(255,253,249,0.88)');
  text(slot.name, 72, cardY + 24, 11, C.ink, 'center', 'bold');
  fillRR(122, cardY + 12, 62, 24, 12, 'rgba(255,253,249,0.75)');
  text(fitText(moodState.label, 50, 11), 153, cardY + 24, 11, C.ink2, 'center');
  fillRR(277, cardY + 12, 70, 24, 12, 'rgba(255,253,249,0.88)');
  // round 43：起名后优先显示玩家起的名字（本地私密，不进分享/好友榜），位置尺寸不变。
  text(fitText(petName(cap.id) || cap.name, 62, 11), 312, cardY + 24, 11, C.ink, 'center', 'bold');
  // 天气牌：当天天气（同一天全设备一致），宽度按实际文字计算
  var wt = todayWeather();
  ctx.font = 'normal 11px ' + FONT;
  var wtTxt = wt.g + ' ' + wt.name;
  var wtW = clamp(ctx.measureText(wtTxt).width + 14, 40, 60);
  fillRR(189, cardY + 12, wtW, 24, 12, 'rgba(255,253,249,0.75)');
  text(wtTxt, 189 + wtW / 2, cardY + 24, 11, C.ink2, 'center');
  // 天气牌可点开「天气收藏册」（round 29）：牌在卡顶 band，与中部摸菇热点不重叠
  addHot(189, cardY + 12, wtW, 24, function () { openWeatherBookPanel(); });
  var ev = lifeEvent(daySeed);
  fillRR(28, cardY + 42, 118, 20, 10, 'rgba(255,253,249,0.92)');
  text(fitText('✦ ' + capTone(cap).p + '，' + ev.title, 104, 9.5), 35, cardY + 52, 9.5, '#7A6353');
  // 节气/节日胶囊（同一天所有设备一致）
  var tm = termFor();
  if (tm) {
    fillRR(152, cardY + 42, 203, 20, 10, 'rgba(255,253,249,0.92)');
    text(fitText('❋ ' + tm.name + ' · ' + tm.line, 190, 9.5), 162, cardY + 52, 9.5, '#7A6353');
  }
  // 跨年倒计时徽章（窗口期内每天显示，点击打开倒计时卡）
  var ny = nyCountdown();
  if (ny) {
    var nyX = tm ? 28 : 152;
    fillRR(nyX, cardY + 42, tm ? 120 : 203, 20, 10, 'rgba(255,253,249,0.92)');
    text(fitText('✦ ' + ny.name, nyX === 28 ? 108 : 188, 9.5), nyX + 6, cardY + 52, 9.5, '#B06D5F', 'left', 'bold');
    addHot(nyX, cardY + 42, tm ? 122 : 205, 22, function () { openNyCountdownPanel(); });
  }
  // 场景卡小菇：摸摸互动 + 来客小菇 + 今日一问入口
  // 自主走位：主菇在场景卡里几个落脚点之间慢慢溜达（round 21）。
  // 基准位置由 walkPos 按 t 驱动算出；拎起/落地/抱抱期间冻结走位、画在固定位置。
  var mx = 187;
  var my = cardY + cardH * 0.56;
  var ms = Math.min(1.1, cardH / 270);
  var _wp = walkPos(t, si, moodState.key, todayWeather().k, cardY, cardH);
  mx = _wp.x;
  my = _wp.y;
  // 节气节日陪伴（round 41）：节气/节日当天场景卡左下角内侧多一件小手绘小物（无热点，画在蘑菇下层）
  drawTermOrnament(t, si, cardY, cardH);
  drawHomeMushroom(t, si, slot, cap, moodState, idleAct, mx, my, ms, cardY, cardH);
  // 首页小物件可点（round 30）：摆进菇窝的物件各有软台词；只在首页且无面板时响应。
  // 收益恒等：不加菇币/亲近度，只 showToast + tap 音 + 轻震 + 6 粒子。
  // 热点在摸菇热点之后注册；物件位置与 drawDecoLayer 同款映射，中心 ±25px。
  if (ui.panel === '' && !ui.milestone) {
    var placedNow = placedDecos();
    for (var pi = 0; pi < placedNow.length; pi++) {
      var pd = placedNow[pi];
      var pdx = 16 + (0.08 + pd.x * 0.84) * 343;
      var pdy = cardY + (0.3 + pd.y * 0.6) * cardH + 18;
      (function (did, hx, hy) {
        addHot(hx - 25, hy - 25, 50, 50, function () {
          var pool = DECO_TAP_LINES[did];
          if (!pool || !pool.length) return;
          // 家具使用痕（round 50）：累计 tap 计数（轻痕不 save，靠下次任意 save 捎上）；
          // 累计 ≥5 次后 tap 台词多一句 DECO_FAMILIAR_LINES 专属软话，合成 3 句池（hash % 3），
          // <5 次仍是原 2 句池逐字节不变（同款同次序确定性保持，round30 断言从 0 起 tap 不红）。
          var used = (state.decoUsed && state.decoUsed[did]) || 0;
          used = used + 1;
          if (!state.decoUsed || typeof state.decoUsed !== 'object') state.decoUsed = {};
          state.decoUsed[did] = used;
          var famLine = DECO_FAMILIAR_LINES[did];
          var fullPool = (used >= 5 && famLine) ? [pool[0], pool[1], famLine] : pool;
          showToast(fullPool[hashStr('decotap|' + todayKey() + '|' + did + '|' + (state.petCount || 0)) % fullPool.length]);
          playSfx('tap');
          buzz('light');
          burst(hx, hy - 16, '#F5D98B', 6);
        });
      })(pd.id, pdx, pdy);
    }
  }
}
// 场景卡里的小菇 + 摸摸互动 + 来客小菇 + 今日一问入口
function drawHomeMushroom(t, si, slot, cap, moodState, idleAct, mx, my, ms, cardY, cardH) {
  // 走位驱动：每帧 drawHome 在 mx,my 里已写入走位插值位置，本函数只读 mx,my 即可。
  // 蘑菇绘制位置：拎起跟手 / 落地回弹 / 默认走位位置
  var px = mx, py = my, ps = ms, pdrop = false;
  if (ui.lifted) { px = ui.liftX; py = ui.liftY; ps = ms * 1.08; }
  else if (ui.liftDrop) {
    var dp = clamp(ui.liftDrop.t / 0.32, 0, 1);
    var ease = 1 - (1 - dp) * (1 - dp);
    // 回弹目标用当前走位位置 mx,my（松手回到它此刻站的点，而不是固定中心）
    px = ui.liftDrop.fromX + (mx - ui.liftDrop.fromX) * ease;
    py = ui.liftDrop.fromY + (my - ui.liftDrop.fromY) * ease + Math.sin(dp * Math.PI) * (1 - dp) * -8;
    pdrop = true;
  }
  var prop = slot.scene === 'kitchen' ? 'pot' :
             slot.scene === 'coffee' ? 'cup' :
             slot.scene === 'forest' ? 'pinecone' :
             slot.scene === 'night' ? 'blanket' :
             cap.rare ? 'star' : (si % 3 === 0 ? 'note' : '');
  if (!prop && unreadLetters() > 0) prop = 'mail';
  // 衣帽间：outfit.prop 优先于场景/天气雨伞
  var ofProp = (state.outfit && state.outfit.prop) ? outfitPropOf(state.outfit.prop) : '';
  if (ofProp) prop = ofProp;
  // 小雨天彩蛋：没有道具（含 outfit）的小菇会自己撑一把小花伞（不覆盖既有道具/场景道具）
  if (!prop && !ofProp && todayWeather().k === 'rain') prop = 'umbrella';
  var idlePhase = (t / IDLE_PERIOD) % 1;
  // 走路视觉：走动期给 drawMushroom 加 walk 进度，落地即停
  var walkProg = 0;
  var ws = ui.walkState;
  if (ws && ws.phase === 'walk' && !ui.lifted && !ui.liftDrop && !ui.holding && !(ui.hugGlow > 0)) {
    walkProg = ws.progress;
  }
  // 午后小憩（round 48）：si===3 且命中窗、停留相、非手势/彩蛋时，主菇短暂 nap 姿态覆盖原待机。
  // 纯姿态（drawMushroom 现成 idle:'nap'），不碰收益、不进存档/分享卡；拎起/彩蛋等瞬时态天然优先。
  var _napBeat = Math.floor(t / IDLE_PERIOD);
  var _napNow = napDue(todayKey(), si, _napBeat) && ws && ws.phase !== 'walk' && !ui.lifted && !ui.liftDrop && !ui.holding && !(ui.hugGlow > 0) && !ui.easterFx && !ui.comingOver;
  var baseOpts = {
    prop: prop, mood: moodState.face, idle: _napNow ? 'nap' : idleAct.k, idlePhase: _napNow ? 0 : idlePhase,
    happyMark: moodState.key === 'happy' && ui.petGlow > 0,
    lifted: ui.lifted,
    liftDrop: ui.liftDrop,
    hug: ui.holding || ui.hugGlow > 0,
    // 部位级触摸的瞬时反馈（round 23）：只在首页主菇传，分享卡/图鉴/合影不传不泄漏
    touchZone: ui.touchFx ? ui.touchFx.zone : '',
    touchFxT: ui.touchFx ? clamp(ui.touchFx.t, 0, 0.6) : 0,
    // 自主走位（round 21）：只在首页主菇传，分享卡/图鉴不传
    walk: walkProg,
    // 隐藏彩蛋瞬时反馈（round 25）：只在首页主菇传，分享卡/图鉴/合影不传不泄漏
    easter: ui.easterFx ? ui.easterFx.pose : '',
    easterT: ui.easterFx ? clamp(ui.easterFx.t, 0, 1.4) : 0,
    // 主动凑近（round 44）：凑近到位后挥挥帽，复用 round9 现成 'wave' 姿态；走动期不覆盖（走路用 walk 视觉）。
    // 只首页主菇传；闲时 idle='wave' 覆盖原待机动作，其他 opts 不动。
    comingOver: ui.comingOver && (!ws || ws.phase !== 'walk') ? 1 : 0,
    // 坐蒲团（round 30）：停留相且脚下点是 mat 且摆了软蒲团 → 坐姿；拎起/落地/抱抱时不算
    sit: (ws && ws.phase !== 'walk' && ws.toSpot && ws.toSpot.k === 'mat' && walkDecoCushion() && !ui.lifted && !ui.liftDrop && !ui.holding && !(ui.hugGlow > 0)) ? 1 : 0
  };
  drawMushroom(px, py, ps, cap, t, outfitToOpts(wearOpts(baseOpts)));
  // 来串门的好友小菇（拎起/落地时不画，避免位置错乱）
  var gc = guestCap();
  if (gc && !ui.lifted && !ui.liftDrop) {
    drawMushroom(mx + 92, my + 16, Math.max(0.5, ms * 0.62), gc, t + 1.3, { mood: 'happy', prop: guestPropFor(slot, 'note') });
    var gn = guestActCount(currentGuest());
    fillRR(22, cardY + 66, 128, 22, 11, 'rgba(255,253,249,0.92)');
    text(fitText('✿ ' + gc.name + ' 来串门 ' + gn + '/3', 104, 9.5), 28, cardY + 77, 9.5, '#7A6353');
    addHot(22, cardY + 66, 128, 22, function () {
      closeOtherPanels();
      if (currentGuest()) ui.panel = 'visit';
    });
  }
  // 今日一问入口（有串门小菇时也保留，右移让出位置；拎起态不画，避免误触）
  var qx = gc ? 156 : 22;
  var qw = gc ? 170 : 152;
  if (!ui.lifted && !ui.liftDrop) {
    fillRR(qx, cardY + 66, qw, 22, 11, 'rgba(255,253,249,0.92)');
    var ansTxt = (state.dailyAnswers && state.dailyAnswers[todayKey()]) ? '已答：' + state.dailyAnswers[todayKey()] : dailyQuestion();
    text(fitText('问 ' + ansTxt, qw - 16, 9.5), qx + 6, cardY + 77, 9.5, '#7A6353');
    addHot(qx, cardY + 66, qw, 22, function () { openAnswer(); });
  }
  // 摸菇热点：拎起 / 落地 / 抱抱按压时不注册（避免重复 pet）
  if (!ui.lifted && !ui.liftDrop) {
    addHot(mx - 60, my - 75 * ms, 120, 130 * ms, function petHot() {
      // 部位分流（round 23）：收益恒定（petCount/coins/bump/petGlow 不变），只换台词/音效/粒子/形变。
      // 落点由 onTouchEnd 写进热点对象 lastTap，无落点时兜底伞盖区。
      var hotSelf = petHotRef || (hotspots[hotspots.length - 1]);
      var zone = zoneOfHotTap();
      var myTurn = (state.dailyStats && state.dailyStats[todayKey()] && state.dailyStats[todayKey()].pets) || 0;
      myTurn += 1; // 本次 bump 前 +1 = 今天第几次
      var before = bondInfo(state.petCount).name;
      state.petCount++;
      state.coins += 1;
      if (state.petCount % 8 === 0) state.coins += 5;
      bumpStat('pets');
      ui.petGlow = 2.6;
      ui.touchFx = { zone: zone.k, t: 0.6 };
      save();
      checkDailyTasks();
      playSfx(zone.sfx);
      buzz(zone.buzz);
      // 粒子位置/颜色按部位：伞盖在帽顶、脸腮在脸侧、伞柄在底部
      var pz = zone.k;
      var py2 = pz === 'cap' ? my - 60 : (pz === 'cheek' ? my - 5 : my + 20);
      burst(mx, py2, pz === 'cap' ? cap.hat : (pz === 'cheek' ? '#F0A6BE' : '#F5D98B'), state.petCount % 8 === 0 ? 16 : 10);
      var after = bondInfo(state.petCount);
      if (after.name !== before) {
        burst(mx, my - 30, '#F5D98B', 18);
        showToast('亲近度升到「' + after.name + '」· ' + after.word);
        if (tipOnce('bond:' + after.name)) {
          pushMoment('亲近度升到「' + after.name + '」', after.word, state.active || 'blue', 'bond', { bond: after.name });
        }
      } else {
        // 台词组装：口吻前缀 + 部位句（round 13 口吻系统保留），再叠互动递进前缀/后缀；
        // 连续 ≥3 天的今天第一次摸菇换连续陪伴专属句。
        var base;
        var sd = (typeof state.petStreakDays === 'number') ? state.petStreakDays : 0;
        if (sd >= 3 && myTurn === 1) base = streakLine(cap);
        else {
          base = zoneLine(zone, cap, myTurn);
          var prg = petProgressText(myTurn);
          base = prg.prefix + base + prg.suffix;
        }
        showToast(base + (state.petCount % 8 === 0 ? ' +5 菇币' : ' +1 菇币'));
      }
    });
    // 标记该热点为小菇热点（用于长按抱抱 / 拖拽拎起的识别）；petHotRef 供部位落点读取
    var petHotObj = hotspots[hotspots.length - 1];
    petHotObj.isPet = true;
    petHotRef = petHotObj;
  }
  // 多只同屏：已收集超过 1 只时，主菇旁补画最多 2 只「伙伴小菇」溜达待机。
  // 纯视觉生命感：无热点、不挡来客/今日一问位置；主菇被拎起时伙伴照常留守原地。
  drawHomeBuddies(t, si, mx, my, ms, cardY);
  // 当下情绪气泡（round 24）：安静时蘑菇头顶冒一句碎碎念，轻气泡，点它才接话。
  // 画在 drawHomeBuddies 之后、drawHomeAwaitNote 之前；气泡热点在 petHot 之后注册（逆序命优先）。
  drawHomeMoodBubble(t, si, mx, my, ms, cardY);
  // 夜梦泡（round 49）：夜时段主菇小睡时头顶偶尔飘一个云朵形梦泡，无热点纯观赏；
  // 画在情绪气泡之后（那拍 moodBubble 活着则不 spawn），位置语义同头顶。
  drawHomeDreamBubble(t, si, mx, my, ms);
  // 离线时间胶囊（round 22）：未读时蘑菇脚边画一张小纸条 + 呼吸红点；读过后收进面板不再悬浮
  drawHomeAwaitNote(t, mx, my, ms, cardY);
  // 随机路过奇遇（round 37）：偶尔有小生灵漂过场景卡，纯视觉不互动，仅首页且无面板时。
  drawHomeEncounter(t, si, cardY);
  // 窗台小花园（round 45）：场景卡右下角最多 2 只小陶盆，慢慢长，tap 浇水/埋种。
  drawHomeGarden(t, cardY, cardH);
  // 今日小食（round 53）：主菇脚边一碟当天+半天确定性的小食，纯观赏零互动。
  drawHomeSnack(t, si, mx, my, ms, cardY, cardH);
}
// 今日小食（round 53）：主菇脚边摆一小碟吃的（按 hashStr('snack|'+td+'|'+floor(si/2)) 派生，
// 同半天同设备一致、全设备同天同段一致）。纯视觉：无热点、无收益、不进存档/todaySnapshot/分享卡
// （分享卡走 drawScene 不经过这里，天然不泄漏）。拎起/落地回弹时蘑菇不在原地，不画；
// 有来客时碟子挪到主菇左侧错开（来客小菇在 mx+92）；蘑菇偏右（mx>250，接近花盆带）时碟子放左边避花盆。
function drawHomeSnack(t, si, mx, my, ms, cardY, cardH) {
  if (ui.lifted || ui.liftDrop || ui.holding) return;
  var td = todayKey();
  var snack = todaySnack(td, si);
  if (!snack) return;
  var hasGuest = !!guestCap();
  // 位置避让：默认主菇右后侧；蘑菇偏右（mx>250 接近花盆带 gx≈298）或来客占用右侧时挪左边。
  var sx = (mx > 250 || hasGuest) ? mx - 52 : mx + 34;
  var sy = my + 26;
  // 象牙白小碟（椭圆）+ 食物简笔画（≤14px，未知 k 画 cookie 兜底）
  ctx.save();
  ctx.fillStyle = '#FFF9EE';
  ctx.beginPath(); ctx.ellipse(sx, sy + 2, 11, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#EADCC8'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.ellipse(sx, sy + 2, 11, 3.5, 0, 0, Math.PI * 2); ctx.stroke();
  var k = snack.k;
  if (k === 'berry') {
    ctx.fillStyle = '#B2566B';
    ctx.beginPath(); ctx.arc(sx - 4, sy - 1, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + 1, sy - 2, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8E4A5C';
    ctx.beginPath(); ctx.arc(sx + 5, sy, 2.4, 0, Math.PI * 2); ctx.fill();
  } else if (k === 'cake') {
    fillRR(sx - 6, sy - 3, 12, 5, 2, '#F2C6A0', '#DBA87E', 1);
    fillRR(sx - 5, sy - 6, 10, 4, 2, '#FFF6EC');
    ctx.fillStyle = '#E86A6A';
    ctx.beginPath(); ctx.arc(sx, sy - 7, 1.3, 0, Math.PI * 2); ctx.fill();
  } else if (k === 'acorn') {
    ctx.fillStyle = '#B98A5E';
    ctx.beginPath(); ctx.ellipse(sx, sy, 4.5, 5.5, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7A5A3C';
    ctx.beginPath(); ctx.ellipse(sx, sy - 4, 5, 2.6, 0, 0, Math.PI * 2); ctx.fill();
  } else if (k === 'soup') {
    fillRR(sx - 6, sy - 4, 12, 6, 2, '#D98A5E', '#B76A44', 1);
    ctx.fillStyle = '#E8B75B';
    ctx.beginPath(); ctx.ellipse(sx, sy - 4, 5.5, 1.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(230,180,120,0.7)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(sx - 2, sy - 7); ctx.quadraticCurveTo(sx - 3, sy - 10, sx - 1, sy - 11 + Math.sin(t * 2) * 0.6); ctx.stroke();
  } else if (k === 'rice') {
    ctx.fillStyle = '#FFFDF6';
    ctx.beginPath(); ctx.moveTo(sx - 5.5, sy + 2); ctx.quadraticCurveTo(sx - 5, sy - 7, sx, sy - 7);
    ctx.quadraticCurveTo(sx + 5, sy - 7, sx + 5.5, sy + 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#E8E0D0';
    ctx.beginPath(); ctx.ellipse(sx, sy + 2, 5.5, 1.6, 0, 0, Math.PI * 2); ctx.fill();
  } else if (k === 'tea') {
    fillRR(sx - 5, sy - 5, 10, 7, 2, '#E8DCD0', '#C9A98A', 1);
    ctx.strokeStyle = '#C9A98A'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(sx + 6, sy - 2, 2.6, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,190,190,0.65)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(sx - 2, sy - 7); ctx.quadraticCurveTo(sx - 3.5, sy - 11, sx - 1, sy - 12 + Math.sin(t * 2.4) * 0.8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx + 1, sy - 7); ctx.quadraticCurveTo(sx + 0, sy - 11, sx + 2.5, sy - 13 + Math.cos(t * 2) * 0.8); ctx.stroke();
  } else if (k === 'pudding') {
    ctx.fillStyle = '#F6DFB8';
    ctx.beginPath(); ctx.arc(sx, sy + 1, 6, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#C98A4A';
    ctx.beginPath(); ctx.arc(sx, sy + 1, 6, Math.PI, Math.PI * 1.5); ctx.lineTo(sx + 6, sy + 1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#E86A6A';
    ctx.beginPath(); ctx.arc(sx, sy - 5.6, 1.4, 0, Math.PI * 2); ctx.fill();
  } else {
    // cookie 兜底（含未知 k）
    ctx.fillStyle = '#D9A967';
    ctx.beginPath(); ctx.arc(sx, sy - 1.5, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#B98A4E';
    ctx.beginPath(); ctx.arc(sx - 2, sy - 2.5, 0.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + 1.5, sy - 0.5, 0.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx - 0.5, sy - 4, 0.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
// 窗台小花园（round 45）：场景卡右下角贴边摆 2 只小陶盆（x=300/333 一带，避开左下 round 41 节气小物、
//   台词条、右侧物件热点、门口小纸条、来客小菇）。空盆位虚线暗示可埋种；有盆按档位画芽/叶/苞/花；
//   隔天没浇水只换灰调样子 + 一句 9px 灰字「有点渴了」（无状态扣减、无倒计时，回来浇就恢复）。
//   tap 热点约 28×28/盆：空位埋种（花种当天 hash 确定性）、有盆且今天没浇则浇水，今天已浇 toast 软提示。
//   收益恒等：不加菇币/亲近度/dailyStats，不进 todaySnapshot/分享卡（drawShareCard 直接 drawScene 不经过这里）。
function drawHomeGarden(t, cardY, cardH) {
  var td = todayKey();
  var pots = Array.isArray(state.garden) ? state.garden : [];
  for (var i = 0; i < 2; i++) {
    // 盆位：右下贴边、整只陶盆（potTop=gy+10，盆底 gy+23）落在台词条（cardY+cardH-56）上方留 ~4px
    var gx = 298 + i * 34, gy = cardY + cardH - 88;
    var g = pots[i];
    var stage = g ? gardenStage(g, td) : -1;
    // 今天浇过 → 盆土深色湿润；隔天没浇 → 灰调 + 「有点渴了」
    var thirsty = g && g.water !== td && dayDiff(g.water, td) >= 2;
    var wateredToday = g && g.water === td;
    ctx.save();
    // 陶盆（梯形感用两层圆角矩形拼）
    var potTop = gy + 10;
    fillRR(gx - 11, potTop, 22, 12, 3, '#C58F5E', '#A06A40', 1);
    fillRR(gx - 8, potTop + 11, 16, 6, 2, '#B37C4E', '#9C6238', 1);
    // 盆土：浇过湿润深色，否则浅色
    ctx.fillStyle = wateredToday ? '#6B4E33' : '#A98B67';
    ctx.beginPath(); ctx.ellipse(gx, potTop + 2, 9, 3, 0, 0, Math.PI * 2); ctx.fill();
    if (!g) {
      // 空盆位：虚线小圈 + 「点它埋一颗种子」暗示（9px 灰字贴盆边，不挡台词条 —— 台词条在 cardY+cardH-56 起）
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = '#C9BBA5'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(gx, gy - 2, 7, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      text('埋颗种子', gx, gy - 20, 8, '#B3A98D', 'center');
    } else {
      var flowerInfo = gardenFlower(g.k);
      var col = flowerInfo.col;
      // 渴了 → 整体灰调（只换样子，无状态扣减）
      if (thirsty) col = '#AFAF9E';
      var bob = Math.sin(t * 1.8 + i) * 0.8;
      if (stage >= 3) {
        // 开花：3~4 朵小花瓣 + 花心，轻微 sin 呼吸
        var openPulse = 1 + 0.06 * Math.sin(t * 2 + i);
        ctx.fillStyle = col;
        for (var p = 0; p < 4; p++) {
          var pa = p * Math.PI / 2 + i;
          ctx.beginPath();
          ctx.ellipse(gx + Math.cos(pa) * 4.4 * openPulse, gy - 12 + Math.sin(pa) * 2.8 * openPulse + bob, 3.4, 2.4, pa, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#FFF6D9';
        ctx.beginPath(); ctx.arc(gx, gy - 12 + bob, 2.6, 0, Math.PI * 2); ctx.fill();
        // 两片叶子
        ctx.fillStyle = thirsty ? '#9BA88F' : '#7FAF86';
        ctx.beginPath(); ctx.ellipse(gx - 5, gy + 6 + bob * 0.5, 4, 1.8, -0.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(gx + 5, gy + 7 + bob * 0.5, 4, 1.8, 0.5, 0, Math.PI * 2); ctx.fill();
      } else if (stage === 2) {
        // 花苞：茎 + 顶端一颗圆苞（苞尖带一点花色）
        ctx.strokeStyle = thirsty ? '#9BA88F' : '#7FAF86'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(gx, gy + 8); ctx.quadraticCurveTo(gx + 1, gy, gx, gy - 5 + bob); ctx.stroke();
        ctx.fillStyle = thirsty ? '#B8B8A8' : '#9DC49B';
        ctx.beginPath(); ctx.ellipse(gx, gy - 7 + bob, 3.2, 4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(gx, gy - 9.5 + bob, 1.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = thirsty ? '#9BA88F' : '#7FAF86';
        ctx.beginPath(); ctx.ellipse(gx - 4.5, gy + 5, 3.4, 1.6, -0.5, 0, Math.PI * 2); ctx.fill();
      } else if (stage === 1) {
        // 长叶：两片舒展叶子
        ctx.fillStyle = thirsty ? '#B8B8A8' : '#8FBF96';
        ctx.beginPath(); ctx.ellipse(gx - 4, gy + 4 + bob * 0.5, 5, 2.2, -0.6, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(gx + 4, gy + 5 + bob * 0.5, 5, 2.2, 0.6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = thirsty ? '#9BA88F' : '#7FAF86'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(gx, gy + 8); ctx.lineTo(gx, gy + 2); ctx.stroke();
      } else {
        // 冒芽（stage 0）：一颗小绿芽从土里探出头
        ctx.strokeStyle = thirsty ? '#B8B8A8' : '#8FBF96'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(gx, gy + 8); ctx.quadraticCurveTo(gx, gy + 2, gx + Math.sin(t + i) * 1.5, gy - 2); ctx.stroke();
        ctx.fillStyle = thirsty ? '#C4C4B4' : '#9DC49B';
        ctx.beginPath(); ctx.ellipse(gx + Math.sin(t + i) * 1.5, gy - 2, 2.4, 1.6, 0.4, 0, Math.PI * 2); ctx.fill();
      }
      if (thirsty) text('有点渴了', gx, gy - 20, 8, '#A89F8C', 'center');
    }
    ctx.restore();
    // tap 热点（与物件同 gate：面板开/里程碑弹卡时不注册）：
    // 花盆在右下贴边、花头偏上，但花瓣最高约 gy-16、盆底在 gy+17；
    // 蘑菇走位会经过窗边（toSpot=window 时 mx≈297），其 petHot 矩形覆盖整片花盆区域。
    // 由于 hit() 逆序命中、本热点在 petHot 之后注册 → 会偷走摸菇 tap。
    // 修复：只在「当前走位目标不是 window」时注册盆热点，蘑菇站窗边时不抢摸菇。
    // 其余情形（door/lamp/mat/grass 落脚点）mx 离盆 ≥30px，petHot 矩形不覆盖盆区，注册安全。
    if (ui.panel === '' && !ui.milestone) {
      var _ws = ui.walkState;
      var _atWindow = _ws && _ws.toSpot && _ws.toSpot.k === 'window';
      if (!_atWindow) {
        (function (idx, hx, hy) {
          addHot(hx - 14, hy - 22, 28, 44, function () { gardenTap(idx); });
        })(i, gx, gy);
      }
    }
  }
}
// 花盆 tap：空位埋种（花种当天 hash 确定性）/ 有盆且今天没浇 → 浇水 / 今天已浇 → 软提示。
// 收益恒等：不加菇币/亲近度/dailyStats；ui.gardenTapDay 只是防同帧重复结算的运行态缓存（不进存档）。
function gardenTap(idx) {
  var td = todayKey();
  if (ui.gardenTapDay !== td) { ui.gardenTapDay = td; ui.gardenPotted = 0; ui.gardenWatered = 0; }
  var pots = Array.isArray(state.garden) ? state.garden : [];
  var g = pots[idx];
  if (!g) {
    gardenPlant(idx);
    return;
  }
  if (g.water === td) {
    showToast('今天已经喝饱啦');
    return;
  }
  g.water = td;
  save();
  playSfx('tap');
  buzz('light');
  burst(298 + idx * 34, 260, '#8FBFDE', 6);
  showToast('咕嘟咕嘟，喝饱了');
}
// 埋一颗种子：花种按 hashStr('garden|'+todayKey()) % 3 当天确定性选（同一天所有 tap 同种花），落 {k, day, water}。
// 已满 2 盆（不该走到这 —— 空位才显示埋种）时守卫拒。粒子/音效/震动轻反馈，不加币。
function gardenPlant(idx) {
  var td = todayKey();
  if (!Array.isArray(state.garden)) state.garden = [];
  if (state.garden.length >= 2) { showToast('窗台上已经摆满啦'); return; }
  var fk = GARDEN_FLOWERS[hashStr('garden|' + td) % GARDEN_FLOWERS.length].k;
  state.garden.push({ k: fk, day: td, water: td });
  if (state.garden.length > 2) state.garden = state.garden.slice(0, 2);
  save();
  playSfx('tap');
  buzz('light');
  burst(298 + idx * 34, 260, '#F6D98B', 6);
  showToast(gardenFlower(fk).name + ' 的种子埋好啦，慢慢等它长');
}
// 开花弹卡：dailyRefresh 翻新分支里扫一遍，stage 到 3 且 tipOnce 未标记 → pushMoment 弹 milestone 卡（复用队列，无新面板）。
function checkGardenBloom(td) {
  if (!Array.isArray(state.garden)) return;
  for (var i = 0; i < state.garden.length; i++) {
    var g = state.garden[i];
    if (!g || gardenStage(g, td) < 3) continue;
    var f = gardenFlower(g.k);
    if (tipOnce('gardenBloom:' + g.k + ':' + g.day)) {
      pushMoment(f.name + ' 开花啦', f.line, state.active || 'blue', 'milestone', { flower: g.k });
    }
  }
}
// 首页门口小纸条：未读时画一张米白小纸条在蘑菇右脚边，带轻微上下浮动 + 呼吸红点
// 放在场景卡内右上低处（mx+58, my+44），不挡今日一问入口（cardY+66, h=22）与来客 pill
function drawHomeAwaitNote(t, mx, my, ms, cardY) {
  if (!state.awaitNote || state.awaitNote.d !== todayKey() || state.awaitNote.read) return;
  if (ui.lifted || ui.liftDrop) return;
  var bob = Math.sin(t * 2.4) * 1.2;
  var nx = mx + 58, ny = my + 44 + bob;
  // 避开来客小菇位置（mx+92, my+16，半径 ~ ms*0.5*60）
  if (guestCap() && nx < mx + 130 && ny < my + 50) {
    nx = mx - 76; ny = my + 50 + bob;
  }
  // 米白小纸条 + 折角
  ctx.save();
  fillRR(nx, ny, 24, 14, 2, '#FBF4E8', '#D9C7AE', 1);
  // 折角
  ctx.beginPath(); ctx.moveTo(nx + 24, ny); ctx.lineTo(nx + 18, ny); ctx.lineTo(nx + 24, ny + 6); ctx.closePath();
  ctx.fillStyle = '#E8D8BC'; ctx.fill();
  // 红绳
  ctx.fillStyle = '#E8837A';
  ctx.fillRect(nx + 10, ny - 1, 4, 16);
  // 呼吸红点（提示未读）
  var rr = 3 + Math.sin(t * 4) * 1;
  ctx.beginPath(); ctx.arc(nx + 20, ny + 4, Math.max(1.5, rr), 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  addHot(nx - 4, ny - 4, 32, 22, function () { openAwaitNotePanel(); });
}

// 随机路过奇遇（round 37）：偶尔有小生灵漂过场景卡。
//   仅首页且无面板时活跃（ui.tab==='home' && !ui.panel），不进存档、不进分享卡、不进 todaySnapshot。
//   出现与漂移全部 hashStr(todayKey + 遇 beat) 确定性派生 —— 同天同时段所有设备看到同一只、同一条路径。
//   生命推进照 walk 系/天气系的做法：把 t（anim.t 秒）记到 state.lastT，用差值做 dt，clamp 到 0..0.1 防跳帧爆冲。
//   零分配：活跃时 ui.encounterState 指向复用单对象 _encounterCache（只改字段），不活跃置 null。
//   无热点：纯路过，不与摸菇/气泡/物件热点抢占命中。
var _encounterCache = { kind: '', name: '', t: 0, x: 0, y: 0, vx: 0, vy: 0, line: '', lastT: 0, beat: -1 };
function drawHomeEncounter(t, si, cardY) {
  // 首页且无面板才出现（面板开时冻结而非清空 —— 关掉面板它还在原处继续漂，不突兀）
  if (ui.panel) return;
  var es = ui.encounterState;
  var now = new Date();
  var mon = now.getMonth() + 1;
  if (!es) {
    // 该冒一只了吗：每 ENCOUNTER_INTERVAL 秒一拍，一拍只判一次（beat 守门，照气泡 lastBubbleBeat 模式）。
    //   判过就算不冒也记 beat —— 避免拍到中途切面板再回来同拍重判。
    var beat = Math.floor(t / ENCOUNTER_INTERVAL);
    if (beat !== _encounterCache.beat) {
      _encounterCache.beat = beat;
      var h = hashStr(todayKey() + '|encounter|' + si + '|' + beat);
      if ((h % 3) < 2) {
        // 按当前时段 + 真实月份筛出今天可能的生灵，hash 确定性挑一只
        var matches = [];
        for (var ei = 0; ei < ENCOUNTERS.length; ei++) {
          var en = ENCOUNTERS[ei];
          if (en.slots.indexOf(si) >= 0 && en.seasons.indexOf(mon) >= 0) matches.push(en);
        }
        if (matches.length) {
          var pick = matches[h % matches.length];
          var edge = hashStr(todayKey() + '|encounter|' + si + '|' + beat + '|edge') % 2; // 0 左缘 1 右缘
          var yFrac = hashStr(todayKey() + '|encounter|' + si + '|' + beat + '|y') % 100 / 100;
          var startX = edge === 0 ? 24 : 351;
          var startY = cardY + 30 + yFrac * 60; // 场景卡上部活动带
          // 漂移速度：向对侧 8~16 px/s，纵向小幅起伏 ±6 px/s
          var vx = (8 + (h % 9)) * (edge === 0 ? 1 : -1);
          var vy = ((hashStr(todayKey() + '|encounter|' + si + '|' + beat + '|vy') % 13) - 6);
          _encounterCache.kind = pick.k;
          _encounterCache.name = pick.name;
          _encounterCache.t = ENCOUNTER_LIFE;
          _encounterCache.x = startX;
          _encounterCache.y = startY;
          _encounterCache.vx = vx;
          _encounterCache.vy = vy;
          _encounterCache.line = pick.line;
          _encounterCache.lastT = t;
          ui.encounterState = _encounterCache; // 活跃：指向复用对象（不分配）
        }
      }
    }
  } else {
    // 生命中：dt 由 t 差值推，clamp 0..0.1 防跳帧爆冲；到 0 清空回 null（不活跃不持对象）
    var dt = t - es.lastT;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.1) dt = 0.1;
    es.lastT = t;
    es.t -= dt;
    es.x += es.vx * dt;
    es.y += es.vy * dt;
    if (es.t <= 0) { ui.encounterState = null; return; }
    // 画这只小生灵：t 作微动相位（翅膀/摆动/明暗同帧率下不漂移）
    var et = t;
    ctx.save();
    ctx.translate(es.x, es.y);
    if (es.kind === 'butterfly') {
      // 两片翅膀轻拍 + 圆身
      var flap = Math.sin(et * 10) * 0.5 + 0.5;
      ctx.fillStyle = '#E8A87C';
      ctx.beginPath();
      ctx.ellipse(-4, 0, 4, 3 + flap * 2, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.ellipse(4, 0, 4, 3 + flap * 2, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6B4F3A';
      ctx.beginPath(); ctx.ellipse(0, 0, 1, 3, 0, 0, Math.PI * 2); ctx.fill();
    } else if (es.kind === 'leaf') {
      // 一片带弧度的小叶 + 缓慢摇摆旋转
      ctx.rotate(Math.sin(et * 1.2) * 0.5);
      ctx.fillStyle = '#D89B6A';
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.quadraticCurveTo(4, 0, 0, 5);
      ctx.quadraticCurveTo(-4, 0, 0, -5);
      ctx.fill();
      ctx.strokeStyle = '#B07B4F'; ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, 4); ctx.stroke();
    } else if (es.kind === 'firefly') {
      // 暗夜里一点一点的小光：呼吸明暗 + 一圈柔晕
      var glow = 0.35 + 0.5 * Math.abs(Math.sin(et * 3));
      ctx.globalAlpha = glow * 0.25;
      ctx.fillStyle = '#F5E9A8';
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = glow;
      ctx.beginPath(); ctx.arc(0, 0, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (es.kind === 'bird') {
      // 小小的「m」字飞鸟：两瓣翅膀轻扑
      var wing = Math.sin(et * 8) * 2;
      ctx.strokeStyle = '#7A8B99'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-6, 1 + wing * 0.5);
      ctx.quadraticCurveTo(-3, -2 - wing, 0, 0);
      ctx.quadraticCurveTo(3, -2 - wing, 6, 1 + wing * 0.5);
      ctx.stroke();
    } else if (es.kind === 'snowflake') {
      // 六瓣小雪花：细 spokes
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1;
      for (var sp = 0; sp < 6; sp++) {
        var ang = sp * Math.PI / 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang) * 4, Math.sin(ang) * 4);
        ctx.stroke();
      }
    } else if (es.kind === 'petal') {
      // 小花瓣：椭圆身 + 左右轻摆
      var sway = Math.sin(et * 2) * 0.35;
      ctx.rotate(sway);
      ctx.fillStyle = '#F2B8C6';
      ctx.beginPath(); ctx.ellipse(0, 0, 2.5, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#EDD3DA';
      ctx.beginPath(); ctx.ellipse(2.8, 1, 2, 3, 0.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

// 两只共处小动作（round 40 + round 48）：solo 各玩各的（原样）/ sit 并排坐 / bump 碰伞跳一跳 /
//   lean 靠一下 / sulk 背对背闹别扭 / makeup 并排坐和好（共享一颗小心心）。
// 每 2 个待机拍按 (当天, 时段, 拍/2) 确定性选一次——同天同时段同拍所有设备一致。
var BUDDY_TOGETHER = ['solo', 'sit', 'bump', 'lean', 'sulk', 'makeup'];
function buddyTogetherMode(td, si, beat, affinity) {
  var h = hashStr(td + '|buddyto|' + si + '|' + Math.floor(beat / 2));
  var m = BUDDY_TOGETHER[h % BUDDY_TOGETHER.length];
  // 合拍度高的两只不打 sulk：用去掉 sulk 的 5 元池重算（solo/sit/bump/lean/makeup）。
  // 不传 affinity（或 <4）时行为与旧版完全一致（hash 全 6 元池）。
  if (m === 'sulk' && typeof affinity === 'number' && affinity >= 4) {
    var _noSulk = ['solo', 'sit', 'bump', 'lean', 'makeup'];
    m = _noSulk[h % _noSulk.length];
  }
  return m;
}
// 伙伴合拍度（round 48）：一对伙伴小菇的当日确定性「合拍度」1~5，同天同对一致；
// sort 保证 A+B 与 B+A 相同（顺序无关）。>=4 的日子不打 sulk。
function buddyPairAffinity(td, capA, capB) {
  var pair = [String(capA || ''), String(capB || '')];
  pair.sort();
  return 1 + hashStr('buddypair|' + String(td || '') + '|' + pair.join('+')) % 5;
}
// 午后小憩判定（round 48）：si===3 且每 6 拍窗（约 28 秒）hash 1/5 命中；同窗同设备一致。
function napDue(td, si, beat) {
  if (si !== 3) return false;
  return hashStr('nap|' + String(td || '') + '|' + Math.floor(beat / 6)) % 5 === 0;
}
// 首页伙伴小菇：当天确定性出场阵容（hashStr 选定），两侧错落待机；有串门好友时只出 1 只且挪位避让。
function drawHomeBuddies(t, si, mx, my, ms, cardY) {
  if (!state.owned || state.owned.length <= 1) return;
  var td = todayKey();
  // 候选：已收集的非 active 小菇（按相遇顺序）
  var active = state.active || (state.owned[0] && state.owned[0].cap) || 'blue';
  var cand = [];
  for (var i = 0; i < state.owned.length; i++) {
    var cid = state.owned[i].cap;
    if (cid && cid !== active) {
      var c = capById(cid);
      if (c && cand.indexOf(c) < 0) cand.push(c);
    }
  }
  if (!cand.length) return;
  // 确定性选当天出场阵容：按 hashStr 在候选里挑最多 2 只
  var seed = hashStr(td + '|buddies|' + si);
  var picked = [];
  var pool = cand.slice();
  var n = Math.min(2, pool.length);
  for (var k = 0; k < n; k++) {
    var idx = (seed + k * 31) % pool.length;
    picked.push(pool.splice(idx, 1)[0]);
  }
  if (!picked.length) return;
  // 有串门好友时让位：只出 1 只，且挪到主菇左前侧避免与来客(mx+92,my+16)重叠
  var hasGuest = !!guestCap();
  if (hasGuest) picked = picked.slice(0, 1);
  // 两侧偏下位置（相对主菇）：避开今日一问入口 cardY+66（在场景框内底部，小菇偏下不撞）
  var bs = Math.max(0.45, ms * 0.6);
  var beat = Math.floor(t / IDLE_PERIOD);
  // 两只共处（round 40 + 48）：仅当真正两只伙伴（无来客）时按 buddyTogetherMode 选动作；
  // 单只/有客一律 'solo' → 走原样位置与待机（与原版本逐字节一致）。
  // round 48：两只时传当日合拍度 buddyPairAffinity（>=4 的日子不打 sulk）。
  var together = picked.length >= 2 ? buddyTogetherMode(td, si, beat, buddyPairAffinity(td, picked[0].id, picked[1].id)) : 'solo';
  for (var p = 0; p < picked.length; p++) {
    var bx, by;
    if (hasGuest) { bx = mx - 104; by = my + 30; }
    else if (p === 0) { bx = mx - 100; by = my + 30; }
    else { bx = mx + 110; by = my + 38; }
    // 各自确定性待机动作（复用 IDLE_ACTS 池，按当天+拍+cap 哈希挑）
    var actK = IDLE_ACTS[(hashStr(td + '|buddy|' + picked[p].id + '|' + Math.floor(beat / 2)) % IDLE_ACTS.length)].k;
    var idleK = actK;
    var idlePhase = (t / IDLE_PERIOD) % 1;
    var sits = 0;
    if (together !== 'solo') {
      if (together === 'sit') {
        // 并排坐：两只靠拢同一高度，坐姿（drawMushroom 的 sit → scaleY 0.86 + 底部对齐）
        bx = (p === 0) ? mx - 72 : mx + 82; by = my + 36; sits = 1;
      } else if (together === 'bump') {
        // 碰伞：两只稍靠拢，都用 bounce 跳，相位错开半拍交替顶伞
        bx = (p === 0) ? mx - 88 : mx + 98; by = my + 32;
        idleK = 'bounce'; idlePhase = ((t / IDLE_PERIOD) + (p ? 0.5 : 0)) % 1;
      } else if (together === 'lean') {
        // 靠一下：两只靠拢，右边那只轻轻歪靠（sway），左边保持原待机
        bx = (p === 0) ? mx - 84 : mx + 76; by = my + 34;
        if (p === 1) idleK = 'sway';
      } else if (together === 'sulk') {
        // 闹别扭：两只背对背——左边拉帽檐生闷气（brim），右边背过去听风（listen）
        bx = (p === 0) ? mx - 95 : mx + 108; by = (p === 0) ? my + 32 : my + 34;
        idleK = (p === 0) ? 'brim' : 'listen';
      } else if (together === 'makeup') {
        // 和好：两只靠得比 lean 更近，并排坐着
        bx = (p === 0) ? mx - 70 : mx + 70; by = my + 36; sits = 1;
      }
    }
    var opts = wearOpts({ prop: '', mood: 'happy', idle: idleK, idlePhase: idlePhase });
    if (sits) opts.sit = 1;
    drawMushroom(bx, by, bs, picked[p], t + (p ? 1.1 : 0.7), opts);
  }
  // 和好时的共享小心心（round 48）：只在 together==='makeup' 时画一颗呼吸的爱心在两菇中间偏上。
  // 纯字面量绘制（无新对象、无随机），不进分享卡（drawShareCard 直接 drawScene 不经过这里）。
  if (together === 'makeup') {
    var hx = mx, hy = my - 52, hs = 0.9 + Math.sin(t * 2) * 0.1;
    ctx.save();
    // 合拍心形透明度乘 ctx 当前 base（同 R39 review 基调——别用绝对值盖掉外层渐隐，如 easter hide）
    ctx.globalAlpha = (typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1) * 0.85;
    ctx.fillStyle = 'rgba(240,166,190,0.85)';
    ctx.beginPath();
    ctx.moveTo(hx, hy + 7 * hs);
    ctx.bezierCurveTo(hx - 10 * hs, hy - 6 * hs, hx - 10 * hs, hy + 4 * hs, hx, hy + 9 * hs);
    ctx.bezierCurveTo(hx + 10 * hs, hy + 4 * hs, hx + 10 * hs, hy - 6 * hs, hx, hy + 7 * hs);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
// 拎起落地：回弹动画 + 音效 + 震动 + 粒子
function dropMushroom() {
  ui.lifted = false;
  ui.liftDrop = { t: 0, fromX: ui.liftX, fromY: ui.liftY };
  playSfx('tap');
  buzz('light');
  // 落地点用当前走位位置做粒子（与回弹目标一致）
  var now = new Date();
  var si = ui.slotOverride >= 0 ? ui.slotOverride : slotIndex(now.getHours());
  var slot = SLOTS[si];
  var cap = capById(state.active || (state.owned[0] && state.owned[0].cap) || 'blue');
  var cardY = 84;
  var cardH = Math.min(286, Math.max(220, H - 410));
  var mx = 187, my = cardY + cardH * 0.56;
  // 走位位置：与 drawHomeSceneCard 同一公式，按当前 walkState 算
  var _wp = walkPos(anim.t, si, liveMood(si).key, todayWeather().k, cardY, cardH);
  mx = _wp.x; my = _wp.y;
  burst(mx, my - 10, cap.hat, 10);
  // 隐藏彩蛋（round 25）：拖到场景四角附近松手 →「藏进伞」。
  // 只认拎起后的这次落地（本函数只在 ui.lifted 为 true 时被 onTouchEnd 调用），
  // 松手位置 ui.liftX/liftY 是手指最终位置（逻辑坐标）；中段落地不触发。
  var lx = ui.liftX, ly = ui.liftY;
  if (lx < CORNER_PAD || lx > W - CORNER_PAD || ly < CORNER_PAD || ly > H + TOP - CORNER_PAD) {
    triggerEaster('hide', lx, ly);
  }
}
// 长按抱抱：+1 互动 + 爱心粒子 + 抱抱余韵 + 台词
function doHug() {
  var now = new Date();
  var si = ui.slotOverride >= 0 ? ui.slotOverride : slotIndex(now.getHours());
  var cap = capById(state.active || (state.owned[0] && state.owned[0].cap) || 'blue');
  var cardY = 84;
  var cardH = Math.min(286, Math.max(220, H - 410));
  // 抱抱粒子也用当前走位位置，与视觉一致
  var mx = 187, my = cardY + cardH * 0.56;
  var _wp = walkPos(anim.t, si, liveMood(si).key, todayWeather().k, cardY, cardH);
  mx = _wp.x; my = _wp.y;
  state.petCount++;
  ui.petGlow = 2.6;
  ui.hugGlow = 1.6;
  bumpStat('pets');
  playSfx('tap');
  buzz('medium');
  burst(mx, my - 20, '#F0A6BE', 14);
  save();
  checkDailyTasks();
  var beat = Math.floor(anim.t / IDLE_PERIOD);
  showToast(HUG_LINES[hashStr('hug|' + todayKey() + '|' + beat) % HUG_LINES.length]);
}
// 台词条上的每日一签小徽章
function drawHomeBarExtras(barY) {
  var sg = signOf();
  fillRR(278, barY + 8, 62, 28, 14, 'rgba(255,253,249,0.95)', '#EADCC8', 1);
  text('♠ ' + sg.t, 309, barY + 22, 9.5, '#B06D5F', 'center', 'bold');
  addHot(278, barY + 8, 64, 30, function () { openSignPanel(); });
}
// 时光轴：8 个时段圆点 + 约定/小邮局/节气卡 + 回到现在
function drawHomeTimeline(t, si, realIdx, cardY, cardH) {
  var ty = cardY + cardH + 12;
  fillRR(16, ty, 343, 122, 18, C.paper, C.line, 1);
  text('今日时光轴', 30, ty + 20, 12, C.ink, 'left', 'bold');
  if (haveMissed()) {
    fillRR(146, ty + 10, 98, 20, 10, '#FFF3DC', '#F0DFC0', 1);
    text('✦ 你错过的事', 195, ty + 20, 10, '#8A6A3C', 'center', 'bold');
    addHot(146, ty + 10, 98, 20, function () { openMissedPanel(); });
  }
  fillRR(250, ty + 10, 95, 20, 10, 'rgba(255,253,249,0.92)');
  text('✎ 它的日记', 297, ty + 20, 10, '#7A6353', 'center', 'bold');
  addHot(250, ty + 10, 95, 20, function () { openDiaryPanel(); });
  // 发呆模式入口（round 33）：chip 行下方第二行（y=ty+34），与上方 missed/日记 chip、
  // 下方时间轴圆点行（ty+62）都不重叠；样式与相邻 chip 一致。
  fillRR(28, ty + 34, 104, 18, 9, 'rgba(255,253,249,0.92)', '#EADCC8', 1);
  text('☁ 发呆一会儿', 80, ty + 43, 9, '#7A6353', 'center', 'bold');
  addHot(28, ty + 34, 104, 18, function () { openZenPanel(); });
  // 分享入口（round 46 + 48 微调）：紧挨发呆 chip 右侧，改成打开完整「晒一晒」菜单——
  // 用户反馈"分享还是要点右上角，不友好"：一键直达不如先进菜单可见全貌。
  // radius 补充：'shareThisMoment()' 保留（推荐头 fallback 与 doShare('moment') 直达仍在用）。
  fillRR(136, ty + 34, 104, 18, 9, '#F8E9E1', '#EAD3C8', 1);
  text('✈ 晒一晒', 188, ty + 43, 9, '#B06D5F', 'center', 'bold');
  addHot(136, ty + 34, 104, 18, function () { openShareSheet(); });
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
}

// 首页下方的快捷互动按钮组（屏幕高度不足时逐级隐藏）
function drawHomeQuickActions(cardY, cardH) {
  var by = cardY + cardH + 12 + 134;
  if (by + 48 < H - navH) {
    drawButton(16, by, 165, 46, '贴一张便签', C.pink, '#FFFFFF', 13, function () {
      ui.tab = 'notes';
      ui.inputOpen = true;
    });
    drawButton(194, by, 165, 46, '和它玩一下', '#EAF1E5', '#597A5C', 13, function () {
      state.coins += 3;
      state.petCount++;
      bumpStat('pets');
      ui.petGlow = 2.6;
      save();
      checkDailyTasks();
      playSfx('tap');
      buzz('light');
      burst(187, by - 60, '#E8B75B', 14);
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
    if (by + 140 < H - navH) {
      var chDone = challengeDoneToday();
      drawButton(16, by + 110, 165, 30, chDone ? '✓ 今日挑战已打卡' : '☀ 今日挑战 · ' + todayChallenge().title.slice(0, 6), chDone ? '#EAF1E5' : '#F8E9E1', chDone ? '#597A5C' : '#B06D5F', 10, function () { openChallengePanel(); });
      var dueN = capsuleDueCount();
      drawButton(194, by + 110, 165, 30, dueN > 0 ? ('✉ 慢递信到了 ' + dueN) : '✉ 慢递胶囊', dueN > 0 ? '#FFF3DC' : '#EFE4D6', dueN > 0 ? '#8A6A3C' : C.ink, 10, function () { openCapsulePanel(); });
    }
    if (by + 178 < H - navH) {
      drawButton(16, by + 146, 165, 30, '菇窝装修 · ' + placedDecos().length + '/' + DECO_MAX, '#F3EAE0', '#8A6A3C', 10.5, function () { openShopPanel(); });
      var sunN = state.sunset && state.sunset.watched ? '已看日落' : '一起看日落';
      drawButton(194, by + 146, 165, 30, '☀ ' + sunN, '#F8E9E1', '#B06D5F', 10.5, function () { openSunsetPanel(); });
      // 分享入口（用户反馈"分享还是要点右上角，不友好"）：底部拇指区也放一枚直达「晒一晒」，
      // 短屏逐级隐藏与上面几行同规则（by+220 仍在屏内才画）。
      if (by + 220 < H - navH) {
        drawButton(16, by + 182, 165, 30, '✈ 分享给朋友', '#F8E9E1', '#B06D5F', 10.5, function () { openShareSheet(); });
      }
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
  if (!free && state.coins < 30) { showToast('菇币不够啦，陪菇菇玩一会儿就能攒到'); playSfx('error'); return; }
  if (!free) state.coins -= 30;
  else state.freeDraw = false;
  var cap = pickCap();
  var had = false;
  for (var i = 0; i < state.owned.length; i++) if (state.owned[i].cap === cap.id) had = true;
  var lucky = currentLucky();
  var luckyHit = !!(lucky && lucky.cap === cap.id);
  ui.luckyHit = luckyHit;
  ui.luckBonus = false;
  if (luckyHit) {
    if (tipOnce('luckyHit:' + todayKey())) state.coins += 10;
    state.lucky = null;
    state.luck = 0;
  }
  if (!had) {
    state.owned.push({ cap: cap.id, day: todayKey() });
    state.active = cap.id;
    ui.isNew = true;
    ui.revealGift = null;
  } else {
    state.coins += 15;
    ui.isNew = false;
    if (!luckyHit && (state.luck || 0) >= 3) {
      state.coins += 5;
      state.luck -= 3;
      ui.luckBonus = true;
    }
    if (!state.dups || typeof state.dups !== 'object') state.dups = {};
    state.dups[cap.id] = dupCount(cap.id) + 1;
    // 重复款可以转送给好友：带 gid 的礼物卡，好友打开即可领取
    ui.revealGift = { id: newId('g'), cap: cap.id, d: todayKey() };
  }
  if (!luckyHit && lucky) state.luck = Math.min(9, (state.luck || 0) + 1);
  if (cap.rare) state.pity = 0;
  else state.pity++;
  state.drawCount++;
  bumpStat('draws');
  save();
  if (luckyHit) { state.lucky = null; }
  ui.revealCap = cap;
  ui.boxPhase = 'shake';
  ui.boxTimer = 0.85;
  playSfx('draw');
  buzz('medium');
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
    if (ui.luckyHit) banner = '✦ 好运成真 · 许愿的 ' + cap.name + ' 来啦 +10 菇币';
    else if (ui.luckBonus) banner = banner + ' · 好运抵扣 +5';
    text(fitText(banner, 262, 12), 187, areaY + 42, 12, ui.luckyHit ? '#B88A38' : (cap.rare ? '#B88A38' : C.ink2), 'center', 'bold');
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
    var lkInfo = currentLucky();
    fillRR(250, gy - 11, 108, 22, 11, lkInfo ? '#FFF3DC' : '#F8E9E1', lkInfo ? '#F0DFC0' : '#EAD3C8', 1);
    text(fitText(lkInfo ? ('♡ 许愿 ' + capById(lkInfo.cap).name) : '♡ 盲盒许愿', 96, 9.5), 304, gy, 9.5, lkInfo ? '#8A6A3C' : '#B06D5F', 'center', 'bold');
    addHot(250, gy - 11, 108, 22, function () { openLuckyPanel(); });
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
// 回信：关键词分支（吃/雨/累/晚安）逐字节保留，兜底分支接上下文（round 26）。
// 兜底组装：capReplyPrefix(msg) + (上下文句 + '，')? + REPLY_POOL[seed % len]
// 带不带上下文、带哪句、昨天哪条 diary，全部 hashStr 派生，同天同文同设备一致；
// 当 hashStr('replyCtx|...') % 4 === 3 时不带上下文，与历史版本逐字节一致。
function replyContextLine(td, msg) {
  try {
    var pick = hashStr('replyCtx|' + td + '|' + (msg || '')) % 4;
    if (pick === 3) return '';
    if (pick === 0) {
      // 今天天气一句
      var wt = todayWeather();
      var lines = WEATHER_REPLY_LINES[wt && wt.k];
      if (!lines || !lines.length) return '';
      return lines[hashStr('replyWt|' + td + '|' + (msg || '')) % lines.length];
    }
    // 昨天的小事一句
    var y = addDays(td, -1);
    var es = diaryEntries(y);
    if (!es || !es.length) return '';
    var si = hashStr('replyYest|' + td + '|' + (msg || '')) % es.length;
    var title = es[si] && es[si].title;
    if (!title) return '';
    var yl = YESTERDAY_REPLY_LINES[hashStr('replyYest2|' + td + '|' + (msg || '')) % YESTERDAY_REPLY_LINES.length];
    if (!yl) return '';
    return yl.replace('T', title);
  } catch (e) { return ''; }
}
function replyFor(msg) {
  if (msg.indexOf('吃') >= 0 || msg.indexOf('饼干') >= 0) return capReplyPrefix() + '分我一小口好不好？我会慢慢嚼，不急。';
  if (msg.indexOf('雨') >= 0 || msg.indexOf('天') >= 0) return capReplyPrefix() + '我把小伞放在门边了，晴天雨天都等你。';
  if (msg.indexOf('累') >= 0 || msg.indexOf('抱') >= 0) return capReplyPrefix() + '那就靠一会儿吧，我不说话，陪着你就好。';
  if (msg.indexOf('晚安') >= 0) return capReplyPrefix() + '晚安呀，我把星星叠好放在你枕边了。';
  var seed = hashStr(msg + todayKey());
  var ctx = replyContextLine(todayKey(), msg);
  if (ctx) return capReplyPrefix(msg) + ctx + '，' + REPLY_POOL[seed % REPLY_POOL.length];
  return capReplyPrefix(msg) + REPLY_POOL[seed % REPLY_POOL.length];
}
// 回信前缀：按当前小菇口吻 + 当天 + 原文确定性取；兜底 blue
function capReplyPrefix(msg) {
  var t = capTone(state && state.active || 'blue');
  var pool = t.reply;
  var seed = hashStr('reply|' + todayKey() + '|' + (msg || ''));
  return pool[seed % pool.length];
}
// 多轮碎聊（round 52）：追问口吻前缀池 ≥4 句，与 capReplyPrefix 叠加使用。
// 回信四分支（吃/雨/累/晚安）保持原句不动，只有兜底句换追问口吻。
var FOLLOWUP_PREFIX_LINES = [
  '接着说呀，',
  '嗯嗯，',
  '那个呀，',
  '我想想，'
];
// 追问本地确定性回信（round 52）：与 replyFor 同款四关键词分支 + 兜底组装。
//   - 关键词分支沿用 replyFor 的原句（逐字节复用），只换 capReplyPrefix(q) 取值；
//   - 兜底 = capReplyPrefix(q) + FOLLOWUP_PREFIX_LINES[seed%len] + REPLY_POOL[seed%len]。
//   - seed 混入 note.text：同一天同一张便签的追问更连贯（不同便签不撞句）。
// 不碰 replyFor 既有四分支/REPLY_POOL/capReplyPrefix/replyContextLine —— 本函数独立。
function followUpReplyFor(note, q) {
  q = q || '';
  var seed = hashStr((note && note.text) + '|' + q + '|' + todayKey());
  var base = '';
  if (q.indexOf('吃') >= 0 || q.indexOf('饼干') >= 0) base = '分我一小口好不好？我会慢慢嚼，不急。';
  else if (q.indexOf('雨') >= 0 || q.indexOf('天') >= 0) base = '我把小伞放在门边了，晴天雨天都等你。';
  else if (q.indexOf('累') >= 0 || q.indexOf('抱') >= 0) base = '那就靠一会儿吧，我不说话，陪着你就好。';
  else if (q.indexOf('晚安') >= 0) base = '晚安呀，我把星星叠好放在你枕边了。';
  else return capReplyPrefix(q) + FOLLOWUP_PREFIX_LINES[seed % FOLLOWUP_PREFIX_LINES.length] + REPLY_POOL[seed % REPLY_POOL.length];
  return capReplyPrefix(q) + base;
}
// 便签 by id 查找（round 52 followUp 面板/回写共用）
function noteById(id) {
  if (!Array.isArray(state.notes)) return null;
  for (var i = 0; i < state.notes.length; i++) {
    if (state.notes[i] && state.notes[i].id === id) return state.notes[i];
  }
  return null;
}
// 追问（round 52）：点某张已回信的便签 ↦ 开追问面板 → followUpNote(noteId, q)。
// 低打扰：不自动追问、不弹层红点；每张便签最多 2 轮追问（防无限对话）；
// 不另扣 noteLimit —— 追问是已有便签的延续，不 bumpStat('notes')。
function followUpNote(noteId, q) {
  var note = noteById(noteId);
  if (!note || !note.reply) { showToast('先等它回完再追问吧'); return; }
  if (!Array.isArray(note.thread)) note.thread = [];
  if (note.thread.length >= 2) { showToast('这张便签聊够啦，写张新的吧'); return; }
  q = cleanText(q, 40);
  if (!q) { showToast('写一句想追问的呀'); return; }
  note.thread.push({ q: q, a: '' });
  save();
  ui.pendingFollowUp = { noteId: note.id, idx: note.thread.length - 1, t: 2.0 };
  playSfx('letter');
  buzz('light');
  closeOtherPanels();
  showToast('追问贴好啦，它等会儿接着说');
}
// 追问面板（round 52）：照 drawCapsuleComposePanel 骨架，tap 便签卡片进入。
function openFollowUpCompose(noteId) {
  closeOtherPanels();
  ui.followUpNoteId = noteId || '';
  ui.followUpMsg = '';
  ui.panel = 'followUp';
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
  playSfx('letter');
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
      // 多轮碎聊（round 52）：有追问时卡片加高 22px/项（最多 +44）；旧 note 无 thread 逐字节兼容。
      var noteH = 118 + (Array.isArray(n.thread) ? Math.min(2, n.thread.length) * 22 : 0);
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
      // 多轮碎聊（round 52）：reply 行下方按序画追问对话；还没收追问回信的显示「它还在想……」。
      // 已回信的便签整卡可点 → openFollowUpCompose（低打扰：不自动追问，点了才聊）。
      if (Array.isArray(n.thread)) {
        for (var fi = 0; fi < n.thread.length; fi++) {
          var fe = n.thread[fi];
          var fy = -noteH / 2 + 94 + 22 * (fi + 1);
          text('我：' + fitText(fe.q, 262, 10), -142, fy, 10, C.ink, 'left');
          text(fe.a ? (n.to + '：' + fitText(fe.a, 262, 10)) : (n.to + ' 还在想……'), -142, fy + 11, 10, '#8A745F', 'left');
        }
      }
      if (n.reply) {
        // 追问热点在旋转坐标里注册不便，改在 restore 后用屏幕坐标注册（同卡片视觉矩形）
        (function (_nId, _ny, _nh) {
          addHot(27, _ny, 320, _nh - 12, function () { openFollowUpCompose(_nId); });
        })(n.id, ny, noteH);
      }
      ctx.restore();
      ny += noteH + 12;
    }
    ctx.restore();
    // 追问对话卡更高，按每张实际高度累计滚动上限（旧坑：固定 130 会在有 thread 时滚动不到底）
    var notesTotalH = 0;
    for (var nh2 = 0; nh2 < state.notes.length; nh2++) {
      var nn = state.notes[nh2];
      notesTotalH += 118 + (Array.isArray(nn.thread) ? Math.min(2, nn.thread.length) * 22 : 0) + 12;
    }
    var maxScroll = Math.max(0, notesTotalH - 12 - listH);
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
  // 多只同屏 · 全员合影：已收集 ≥ 2 只时，图鉴顶部排排站一张合影
  // （合影占 96+8 高；内容 tab 的 book 下移让出位置，避免被后续不透明背景盖住；
  //   rank tab 用整屏好友榜 sharedCanvas 覆盖，不画合影、book 不下移，保持与
  //   open-data drawBoard 固定行几何 128+78 对齐）
  var groupH = (state.owned.length >= 2 && ui.albumTab !== 'rank') ? 104 : 0;
  if (groupH) drawAlbumGroupShot(y, t);
  var by = y + groupH;
  if (ui.albumTab === 'caps') drawCapBook(by, t);
  else if (ui.albumTab === 'scenes') drawSceneBook(by, t);
  else if (ui.albumTab === 'photos') drawPhotoBook(by, t);
  else if (ui.albumTab === 'terms') drawTermBook(by, t);
  else {
    var rh = Math.max(220, H - navH - by - 14);
    fillRR(16, by, 343, rh, 18, C.paper, C.line, 1);
    text('好友菇窝榜', 30, by + 22, 12, C.ink, 'left', 'bold');
    // 榜单模式切换：收集榜 / 相伴榜 / 本周慢活榜
    var modes = [
      { k: 'collect', label: '收集' },
      { k: 'days', label: '相伴' },
      { k: 'week', label: '本周' }
    ];
    for (var mi = 0; mi < modes.length; mi++) {
      var mx = 200 + mi * 50;
      var mOn = (ui.rankMode || 'collect') === modes[mi].k;
      fillRR(mx, by + 10, 44, 22, 11, mOn ? C.pink : '#FFF9E7', mOn ? C.pink : C.line, 1);
      text(modes[mi].label, mx + 22, by + 21, 10, mOn ? '#FFFFFF' : C.ink2, 'center', mOn ? 'bold' : 'normal');
      (function (mk) { addHot(mx, by + 10, 44, 22, function () {
        ui.rankMode = mk;
        reportScore(true);
        requestRank(true);
      }); })(modes[mi].k);
    }
    ctx.strokeStyle = C.line; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(30, by + 40); ctx.lineTo(345, by + 40); ctx.stroke();
    fillRR(30, by + 52, 24, 24, 8, '#F5D98B');
    text('1', 42, by + 64, 11, '#6B5647', 'center', 'bold');
    ctx.fillStyle = C.pink;
    ctx.beginPath(); ctx.arc(78, by + 64, 15, 0, Math.PI * 2); ctx.fill();
    text('我', 78, by + 64, 12, '#FFFDF9', 'center', 'bold');
    var meLabel = (ui.rankMode || 'collect') === 'days' ? ('相伴 ' + daysTogether() + ' 天') :
                  ((ui.rankMode || 'collect') === 'week' ? ('本周 ' + weekStats7() + ' 步') : ('收集 ' + scoreOf() + ' 分'));
    text('我', 102, by + 60, 11.5, C.ink, 'left', 'bold');
    text(meLabel, 102, by + 77, 9.5, C.ink2);
    text('同玩好友榜单将在微信真机同步显示', 187, by + 126, 10.5, C.ink2, 'center');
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
// 多只同屏 · 图鉴顶部「全员合影」：把已收集的小菇排排站，配一行小字。owned<2 时不画。
function drawAlbumGroupShot(y, t) {
  var n = state.owned.length;
  if (n < 2) return;
  // 合影卡片
  var cardH = 96;
  fillRR(16, y, 343, cardH, 16, '#FDF7EF', C.line, 1);
  text('全员合影', 30, y + 18, 12, C.ink, 'left', 'bold');
  // 排排站：横排，最多 7 只，按相遇顺序
  var caps = [];
  for (var i = 0; i < state.owned.length; i++) {
    var c = capById(state.owned[i].cap);
    if (c && caps.indexOf(c) < 0) caps.push(c);
  }
  var cnt = Math.min(caps.length, 7);
  if (!cnt) return;
  // 整体居中布局，小菇错落 y 做合影感
  var totalW = 311; // 343 - 32
  var stepX = totalW / Math.max(1, cnt);
  var startX = 16 + 16 + stepX / 2;
  var baseY = y + cardH - 36;
  for (var k = 0; k < cnt; k++) {
    var bx = startX + k * stepX;
    var by = baseY + (k % 2 ? -3 : 3) + Math.sin(t * 1.5 + k) * 1.2;
    var moodK = (k % 3 === 0) ? 'happy' : (k % 3 === 1 ? 'calm' : 'curious');
    var actK = IDLE_ACTS[(hashStr(todayKey() + '|groupshot|' + k) % IDLE_ACTS.length)].k;
    drawMushroom(bx, by, 0.42, caps[k], t + k * 0.6, wearOpts({ prop: '', mood: moodK, idle: actK, idlePhase: (t / IDLE_PERIOD) % 1 }));
  }
  text('一起慢日子的 ' + n + ' 只', 187, y + cardH - 12, 9.5, C.ink2, 'center', 'normal');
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
      drawMushroom(cx + 38, cy + 42, 0.38, c, t, wearOpts({}));
      // round 43：起名后展示玩家起的名字（粗），原品种名并入 trait 行；性格名塞进相遇行前。
      var pn = petName(c.id);
      var nat = capNature(c.id);
      if (pn) {
        text(pn, cx + 72, cy + 26, 12.5, C.ink, 'left', 'bold');
        text(fitText((c.rare ? '· 隐藏 · ' : '') + c.name + ' · ' + c.trait, 80, 10), cx + 72, cy + 46, 10, c.rare ? '#B98A38' : C.ink2);
      } else {
        text(c.name, cx + 72, cy + 26, 12.5, C.ink, 'left', 'bold');
        text(fitText((c.rare ? '· 隐藏 · ' : '') + c.trait, 80, 10), cx + 72, cy + 46, 10, c.rare ? '#B98A38' : C.ink2);
      }
      var metDay = '';
      for (var o = 0; o < state.owned.length; o++) if (state.owned[o].cap === c.id) metDay = state.owned[o].day || '';
      var line2 = metDay ? metDay.slice(5).replace('-', '.') + ' 相遇' : '已收进菇窝';
      if (nat && nat.name) line2 = nat.name + ' · ' + line2;
      text(fitText(line2, 80, 9.5), cx + 72, cy + 66, 9.5, '#9CB69A');
      // ✎ 改名按钮（卡右上角内侧，≤16×16，不与帽子绘制 cx+38 / 名字行重叠）
      addHot(cx + 134, cy + 8, 16, 16, (function (cid) { return function () { renamePet(cid); }; })(c.id));
      ctx.font = 'normal 11px ' + FONT;
      ctx.fillStyle = '#B0A99A';
      ctx.fillText('✎', cx + 138, cy + 19);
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
// ---------- 真实照片合影（它来我家做客） ----------
var PHOTO_CACHE_MAX = 12; // 缓存上限：防长草大量合影内存涨，超出逐最旧
var photoImageCache = {};
var photoImageFailed = {};
var photoCacheOrder = []; // FIFO 键序（插入顺序）
function photoCacheTrim() {
  while (photoCacheOrder.length > PHOTO_CACHE_MAX) {
    var old = photoCacheOrder.shift();
    if (old !== undefined) delete photoImageCache[old];
  }
}
function loadPhotoImage(path, cb) {
  if (!path) { if (cb) cb(null); return; }
  var cached = photoImageCache[path];
  if (cached && cached.complete) { if (cb) cb(cached); return; }
  if (cached || photoImageFailed[path]) { if (cb) cb(null); return; }
  try {
    var img = (typeof WX.createImage === 'function') ? WX.createImage()
      : (typeof Image === 'function' ? new Image() : null);
    if (!img) { photoImageFailed[path] = true; if (cb) cb(null); return; }
    if (photoImageCache[path]) photoCacheOrder.splice(photoCacheOrder.indexOf(path), 1);
    photoImageCache[path] = img;
    photoCacheOrder.push(path);
    photoCacheTrim();
    img.onload = function () { img.complete = true; if (cb) cb(img); };
    img.onerror = function () {
      photoImageFailed[path] = true;
      var ix = photoCacheOrder.indexOf(path);
      if (ix >= 0) photoCacheOrder.splice(ix, 1);
      delete photoImageCache[path];
      if (cb) cb(null);
    };
    img.src = path;
  } catch (e) { photoImageFailed[path] = true; if (cb) cb(null); }
}
function photoImageReady(path) {
  var im = photoImageCache[path];
  return !!(im && im.complete);
}
// 照片背景 cover 填充并按相框圆角裁切；图片未就绪时懒加载，不可用时降级画预设场景
function drawPhotoBg(x, y, w, h, photo, t) {
  if (photo && photo.bg) {
    if (!photoImageReady(photo.bg)) loadPhotoImage(photo.bg, function () {});
    if (photoImageReady(photo.bg)) {
      var im = photoImageCache[photo.bg];
      var sw = im.width || im.naturalWidth, sh = im.height || im.naturalHeight;
      if (sw && sh) {
        var scale = Math.max(w / sw, h / sh);
        var dw = sw * scale, dh = sh * scale;
        ctx.save();
        rr(x, y, w, h, 8);
        ctx.clip();
        ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
        ctx.restore();
        return;
      }
    }
  }
  drawScene(x, y, w, h, (photo && photo.spot) || 'meadow', t);
}
function pickLocalPhoto(cb) {
  var fail = function () { showToast('没能打开相册，先在真机试试吧'); };
  if (WX.chooseMedia) {
    WX.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album'],
      success: function (res) {
        var f = res && res.tempFiles && res.tempFiles[0] ? res.tempFiles[0].tempFilePath : '';
        if (f) cb(f); else showToast('没有选到照片');
      }, fail: fail
    });
    return;
  }
  if (WX.chooseImage) {
    WX.chooseImage({
      count: 1, sourceType: ['album'],
      success: function (res) {
        var f = res && res.tempFilePaths && res.tempFilePaths[0] ? res.tempFilePaths[0] : '';
        if (f) cb(f); else showToast('没有选到照片');
      }, fail: fail
    });
    return;
  }
  showToast('当前环境暂不支持从相册选图');
}
function persistPhotoFile(path, cb) {
  try {
    var fs = WX.getFileSystemManager ? WX.getFileSystemManager() : null;
    if (fs) {
      if (typeof fs.saveFileSync === 'function') {
        var saved = fs.saveFileSync(path);
        if (saved) { cb(saved); return; }
      }
      if (typeof fs.copyFileSync === 'function') {
        var dir = (WX.env && WX.env.USER_DATA_PATH) || '';
        if (dir) {
          var target = dir + '/gugu_photo_' + Date.now() + '.jpg';
          fs.copyFileSync(path, target);
          cb(target);
          return;
        }
      }
    }
  } catch (e) {}
  cb(path);
}
function saveGuestPhoto(path) {
  var cap = capById(state.active || 'blue');
  persistPhotoFile(path, function (stored) {
    var finalPath = stored || path;
    loadPhotoImage(finalPath, function () {});
    state.photos.unshift({ bg: finalPath, spot: '', spotName: '我家', cap: cap.id, day: todayKey() });
    bumpStat('photos');
    if (state.photos.length > 18) state.photos.pop();
    save();
    showToast('咔嚓！它来你家做客啦，合影收进相册');
  });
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
  drawButton(205, pv + 58, 136, 30, '拍场景合影', C.pink, '#FFFFFF', 12, function () {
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
  drawButton(205, pv + 94, 136, 30, '✦ 相册带它来', '#EAF1E5', '#597A5C', 11, function () {
    pickLocalPhoto(function (path) { saveGuestPhoto(path); });
  });
  var navY = pv + 134;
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
    drawPhotoBg(px, gy, 100, 62, p, t);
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
  var sheetH = Math.min(520, Math.max(360, H - 70));
  var y0 = H - sheetH;
  fillRR(-2, y0 - 8, W + 4, sheetH + BOT + 10, 22, C.paper);
  text('和好友一起玩', 187, y0 + 24, 15, C.ink, 'center', 'bold');
  text('分享、串门、合拍，都是慢慢来的小事', 187, y0 + 44, 10, C.ink2, 'center');
  // 菜单分组：陪伴主线 / 它的小日子 / 社交支线 / 记录与回顾 / 工具。
  var groups = [
    { title: '陪伴主线', items: [
      { label: '今日约定', icon: '约', fn: function () { openTasksPanel(); } },
      { label: '今日一问', icon: '问', fn: function () { openAnswer(); } },
      { label: '衣帽间', icon: '衣', fn: function () { openWardrobePanel(); } },
      { label: '每日一签', icon: '签', fn: function () { openSignPanel(); } },
      { label: '治愈一刻', icon: '愈', fn: function () { closeOtherPanels(); doShare('calm'); } }
    ] },
    { title: '它的小日子', items: [
      { label: '晒小日子', icon: '晒', fn: function () { closeOtherPanels(); doShare('daily'); } },
      { label: '今日事件', icon: '事', fn: function () { closeOtherPanels(); doShare('event', { e: todayEventIdx() }); } },
      { label: '节气限定', icon: '节', fn: function () { openTermCard(); } },
      { label: '表情包', icon: '图', fn: function () { shareSticker(); } },
      { label: '明信片', icon: '信', fn: function () { sharePostcard(); } },
      { label: '发朋友圈', icon: '圈', fn: function () { openMomentPanel(); } },
      { label: '晚安卡', icon: '晚', fn: function () { openNightPanel(); } },
      { label: '菇窝装修', icon: '装', fn: function () { openShopPanel(); } },
      { label: '我的称号', icon: '称', fn: function () { openTitlesPanel(); } },
      { label: '菇友档案', icon: '友', fn: function () { openMatesPanel(); } },
      { label: '慢递胶囊', icon: '递', fn: function () { openCapsulePanel(); } },
      { label: '跨年倒计时', icon: '年', fn: function () { openNyCountdownPanel(); } },
      { label: '新年愿望瓶', icon: '瓶', fn: function () { openNyWishPanel(); } }
    ] },
    { title: '和好友一起玩', items: [
      { label: '去串门', icon: '访', fn: function () { openVisitCompose(); } },
      { label: '换一换', icon: '换', fn: function () { openExchangePanel(''); } },
      { label: '协力目标', icon: '力', fn: function () { openCoopPanel(); } },
      { label: '许愿池', icon: '愿', fn: function () { openWishPanel(); } },
      { label: '答案墙', icon: '墙', fn: function () { openWall(); } },
      { label: '今日合拍', icon: '合', fn: function () { openCompat(''); } },
      { label: '小邮局', icon: '邮', fn: function () { openMailbox(); } },
      { label: '故事接龙', icon: '龙', fn: function () { openRelay(); } },
      { label: '小菇小测验', icon: '测', fn: function () { openQuiz(); } },
      { label: '今日挑战', icon: '挑', fn: function () { openChallengePanel(); } },
      { label: '盲盒许愿', icon: '愿', fn: function () { openLuckyPanel(); } },
      { label: '默契问答', icon: '默', fn: function () { openCompatQuiz(); } },
      { label: '四格剧场', icon: '剧', fn: function () { openComicPanel(); } },
      { label: '一起看日落', icon: '落', fn: function () { openSunsetPanel(); } },
      { label: '合养小菇', icon: '养', fn: function () { openRaisePanel(); } }
    ] },
    { title: '记录与回顾', items: [
      { label: '我们的日子', icon: '册', fn: function () { openGrowthBookPanel(); } },
      { label: '它的日记', icon: '记', fn: function () { openDiaryPanel(); } },
      { label: '本周周报', icon: '周', fn: function () { openReport(); } },
      { label: '月度手账', icon: '账', fn: function () { openMonthPoster(); } },
      { label: '年度报告', icon: '年', fn: function () { openYearPoster(); } }
    ] },
    { title: '工具', items: [
      { label: '音效与震动', icon: '音', fn: function () { openSettingsPanel(); } },
      { label: '分享码', icon: '码', fn: function () { openQrCard(); } }
    ] }
  ];
  // 今日推荐头（round 46）：确定性挑今天最值得晒的 1~2 项，放在 39 项网格之上。
  // 推荐头占 recH 高，gridTop 下移、gridH 相应缩短；39 项网格本身一字不动。
  var recPicks = shareTodayPicks();
  var recH = recPicks.length ? 56 : 0;
  var recY = y0 + 60;
  if (recH) {
    text('今日推荐', 30, recY + 27, 11, C.ink, 'left', 'bold');
    // 推荐卡：暖色底突出，横向排布在标题右侧；W=375 内最多 2 张，右边距留 11px
    var cardW = 138, cardH2 = 38, cardY2 = recY + 8;
    var n = recPicks.length;
    for (var ri = 0; ri < n; ri++) {
      var rx = 80 + ri * (cardW + 8);
      fillRR(rx, cardY2, cardW, cardH2, 12, '#FFF3DC', '#F0DFC0', 1);
      fillRR(rx + 8, cardY2 + 7, 24, 24, 8, C.pink);
      text(recPicks[ri].icon, rx + 20, cardY2 + 19, 11, '#FFFFFF', 'center', 'bold');
      text(recPicks[ri].label, rx + 38, cardY2 + 19, 11, '#8A6A3C', 'left', 'bold');
      (function (rfn) {
        addHot(rx, cardY2, cardW, cardH2, function () { ui.shareScroll = 0; rfn(); });
      })(recPicks[ri].fn);
    }
  }
  var gridTop = y0 + 60 + recH;
  var footerH = 54;
  var gridH = sheetH - 60 - recH - footerH;
  var headH = 22, itemH = 56;
  var layout = [];
  var contentH = 0;
  for (var gi = 0; gi < groups.length; gi++) {
    layout.push({ head: true, title: groups[gi].title });
    contentH += headH;
    var gItems = groups[gi].items;
    var gRows = Math.ceil(gItems.length / 3);
    for (var gr = 0; gr < gRows; gr++) {
      layout.push({ head: false, cells: gItems.slice(gr * 3, gr * 3 + 3) });
      contentH += itemH;
    }
  }
  var maxScroll = Math.max(0, contentH - gridH);
  ui.shareScroll = clamp(ui.shareScroll || 0, 0, maxScroll);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, gridTop, W, gridH); ctx.clip();
  var ry = gridTop - ui.shareScroll;
  for (var li = 0; li < layout.length; li++) {
    var row = layout[li];
    if (row.head) {
      if (ry + headH > gridTop - 2 && ry < gridTop + gridH + 2) {
        text(row.title, 20, ry + 15, 10.5, C.ink2, 'left', 'bold');
      }
      ry += headH;
    } else {
      for (var ci = 0; ci < row.cells.length; ci++) {
        var cell = row.cells[ci];
        var bx = 16 + ci * 117, by = ry;
        if (by + 48 < gridTop - 2 || by > gridTop + gridH + 2) continue;
        fillRR(bx, by, 109, 48, 14, '#F8F0E5', '#EADCC8', 1);
        fillRR(bx + 10, by + 10, 28, 28, 9, C.pink);
        text(cell.icon, bx + 24, by + 24, 12, '#FFFFFF', 'center', 'bold');
        text(cell.label, bx + 48, by + 24, 9.5, C.ink, 'left', 'bold');
        (function (fn) {
          addHot(bx, by, 109, 48, function () { ui.shareScroll = 0; fn(); });
        })(cell.fn);
      }
      ry += itemH;
    }
  }
  ctx.restore();
  if (maxScroll > 0) {
    addHot(0, gridTop, W, gridH, function (x, y, sx, sy, moveY) {
      if (moveY) ui.shareScroll = clamp(ui.shareScroll - moveY, 0, maxScroll);
    });
    var sbH = Math.max(24, gridH * (gridH / contentH));
    var sbY = gridTop + (gridH - sbH) * (ui.shareScroll / maxScroll);
    fillRR(W - 7, sbY + 2, 3, sbH - 4, 2, 'rgba(180,160,140,0.45)');
  }
  var fy = y0 + sheetH - footerH + 8;
  if (WX.scanCode) {
    drawButton(44, fy, 138, 28, '扫一扫好友卡', '#EAF1E5', '#597A5C', 11, function () { ui.shareScroll = 0; closeOtherPanels(); scanShareCode(); });
  } else {
    drawButton(44, fy, 138, 28, '我的分享码', '#EAF1E5', '#597A5C', 11, function () { ui.shareScroll = 0; openQrCard(); });
  }
  drawButton(194, fy, 137, 28, '关闭', '#EFE4D6', C.ink, 11, function () { ui.shareScroll = 0; closeOtherPanels(); });
}
// ---------- 音效与震动设置面板 ----------
function openSettingsPanel() {
  closeOtherPanels();
  ui.panel = 'settings';
  playSfx('tap');
  buzz('light');
}
function drawSettingsRow(y, label, on, sub, fn) {
  fillRR(40, y, 287, 52, 14, '#FFF9E7', '#EFE3C6', 1);
  text(label, 60, y + 24, 12, C.ink, 'left', 'bold');
  text(sub, 60, y + 42, 9, C.ink2, 'left');
  // 软开关（iOS 风格小圆角滑块）
  var kx = on ? 288 : 268;
  fillRR(262, y + 18, 52, 16, 8, on ? '#E8C6B7' : '#E4D9CC');
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.arc(kx + 10, y + 26, 6, 0, Math.PI * 2); ctx.fill();
  addHot(40, y, 287, 52, fn);
}
function drawSettingsPanel(t) {
  var cardH = 412; // round 35：加白噪行后加高，四行行距 60 不变
  var cardY = clamp(Math.round((H - cardH) / 2), 80, 160);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('音效与震动', '都是轻轻的，不打扰慢日子', cardY + 28);
  drawSettingsRow(cardY + 64, '音效', !!state.sfxOn, 'WebAudio 合成的短音 · 无音频文件', function () {
    state.sfxOn = !state.sfxOn;
    save();
    if (state.sfxOn) { playSfx('tap'); buzz('light'); }
    else stopNoise(); // 关音效时顺手停白噪（共用一条音频通路的礼貌）
  });
  drawSettingsRow(cardY + 124, '轻震动', !!state.buzzOn, '关键反馈时轻轻震一下', function () {
    state.buzzOn = !state.buzzOn;
    save();
    if (state.buzzOn) { playSfx('tap'); buzz('light'); }
  });
  drawSettingsRow(cardY + 184, '回来提醒', !!state.remindOn, '慢递到期/早安回信时叫你 · 可随时关', function () {
    state.remindOn = !state.remindOn;
    save();
    if (state.remindOn) { playSfx('tap'); buzz('light'); requestComeback(); }
    else showToast('好，不打扰啦');
  });
  // 氛围白噪（round 35）：点一下循环 小雨 → 海边 → 风 → 停；正在放时开关亮着
  drawSettingsRow(cardY + 244, '氛围白噪', noiseKind !== '', noiseKind === '' ? '小雨 · 海边 · 风 · 点它切换' : ('正在听 · ' + (NOISE_NAME[noiseKind] || '')), function () {
    var next = noiseKind === '' ? 'rain' : (noiseKind === 'rain' ? 'sea' : (noiseKind === 'sea' ? 'wind' : ''));
    if (next === '') { stopNoise(); showToast('先安静一会儿'); }
    else if (toggleNoise(next)) { playSfx('tap'); buzz('light'); }
  });
  text('音效由极简振荡器现场合成，音量小、时值短；', 187, cardY + 306, 9.5, C.ink2, 'center');
  text('白噪是循环底噪很轻地铺着，四个开关互不影响。', 187, cardY + 324, 9.5, C.ink2, 'center');
  drawButton(44, cardY + 340, 271, 30, '好啦', '#EFE4D6', C.ink, 11, function () { closeOtherPanels(); playSfx('close'); });
  drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); playSfx('close'); });
}
// ---------- 衣帽间面板（tap-to-equip 换装）----------
function openWardrobePanel() {
  closeOtherPanels();
  ui.wardrobeScroll = 0;
  ui.panel = 'wardrobe';
  playSfx('tap');
  buzz('light');
}
// 在衣帽间小格子里画一件配饰的缩略
function drawWardrobeThumb(x, y, w) {
  var id = w.id, slot = w.slot;
  fillRR(x + 4, y + 4, 56, 56, 10, '#FBF4E8', '#EFE3C6', 1);
  ctx.save();
  ctx.translate(x + 32, y + 38);
  ctx.scale(0.42, 0.42);
  if (slot === 'prop') {
    var pkey = outfitPropOf(id);
    drawMushroom(0, 0, 1, { hat: '#E7847B', spot: '#FFF5E6' }, 0, { prop: pkey });
  } else if (slot === 'scarf') {
    drawMushroom(0, 0, 1, { hat: '#E7847B', spot: '#FFF5E6' }, 0, { scarf: true, scarfColor: outfitColorOf(id) });
  } else if (slot === 'bow') {
    drawMushroom(0, 0, 1, { hat: '#E7847B', spot: '#FFF5E6' }, 0, { bow: true, bowColor: outfitColorOf(id) });
  } else if (slot === 'extra') {
    drawMushroom(0, 0, 1, { hat: '#E7847B', spot: '#FFF5E6' }, 0, { extras: [id] });
  }
  ctx.restore();
}
function drawWardrobePanel(t) {
  var cardH = Math.min(540, Math.max(420, H - navH - 80));
  var cardY = clamp(Math.round((H - cardH) / 2), 70, 110);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('衣帽间', '轻点穿上、再点脱下 · 搭配会显示在首页', cardY + 28);
  // 预览：当前 outfit 的大号小菇
  var cap = capById(state.active || (state.owned[0] && state.owned[0].cap) || 'blue');
  var previewOpts = outfitToOpts({ mood: 'happy', idle: 'sway', idlePhase: (t / IDLE_PERIOD) % 1 });
  drawMushroom(187, cardY + 128, 1.1, cap, t, previewOpts);
  // 分组：prop / scarf / bow / extra
  var groups = [
    { label: '手持物', slot: 'prop' },
    { label: '围巾',   slot: 'scarf' },
    { label: '蝴蝶结', slot: 'bow' },
    { label: '小饰',   slot: 'extra' }
  ];
  var top = cardY + 200;
  var viewH = cardH - 200 - 64;
  var rowH = 74;
  var items = [];
  for (var gi = 0; gi < groups.length; gi++) {
    items.push({ group: groups[gi] });
    for (var wi = 0; wi < WARDROBE.length; wi++) {
      if (WARDROBE[wi].slot === groups[gi].slot) items.push({ w: WARDROBE[wi] });
    }
  }
  var contentH = items.length * rowH;
  if (!ui.wardrobeScroll) ui.wardrobeScroll = 0;
  ui.wardrobeScroll = clamp(ui.wardrobeScroll, 0, Math.max(0, contentH - viewH));
  ctx.save();
  ctx.beginPath(); ctx.rect(24, top, 327, viewH); ctx.clip();
  for (var ii = 0, ry = top; ii < items.length; ii++, ry += rowH) {
    var it = items[ii];
    var iy = ry - ui.wardrobeScroll;
    if (iy + rowH < top - 2 || iy > top + viewH + 2) continue;
    if (it.group) {
      text(it.group.label, 40, iy + 16, 11, C.ink, 'left', 'bold');
    } else {
      var wItem = it.w;
      var avail = !wItem.avail || wItem.avail();
      fillRR(40, iy + 4, 287, rowH - 8, 12, avail ? '#FBF4E8' : '#F3EEE6', '#EFE3C6', 1);
      drawWardrobeThumb(48, iy + 6, wItem);
      text(wItem.name, 112, iy + 24, 11.5, avail ? C.ink : '#B0A99A', 'left', 'bold');
      text(wItem.line, 112, iy + 40, 9, avail ? C.ink2 : '#C6BBAE', 'left');
      // 状态：是否已装备
      var equipped = isOutfitEquipped(wItem);
      if (equipped) {
        fillRR(248, iy + 18, 64, 28, 10, '#EAF1E5', '#CFE2C8', 1);
        text('✓ 已穿', 280, iy + 32, 10, '#597A5C', 'center', 'bold');
      } else if (avail) {
        fillRR(248, iy + 18, 64, 28, 10, '#FFF3DC', '#F0DFC0', 1);
        text('穿上', 280, iy + 32, 10, '#8A6A3C', 'center', 'bold');
      } else {
        fillRR(248, iy + 18, 64, 28, 10, '#EAE3D6', '#DDD5C6', 1);
        text('未解锁', 280, iy + 32, 10, '#B0A99A', 'center', 'bold');
      }
      if (avail) {
        (function (item) {
          addHot(40, iy + 4, 287, rowH - 8, function () { toggleOutfit(item); });
        })(wItem);
      }
    }
  }
  ctx.restore();
  if (contentH > viewH) {
    addHot(24, top, 327, viewH, function (x, y, sx, sy, moveY) {
      if (moveY) ui.wardrobeScroll = clamp(ui.wardrobeScroll - moveY, 0, contentH - viewH);
    });
  }
  drawButton(44, cardY + cardH - 50, 138, 30, '✦ 都脱下', '#EFE4D6', C.ink, 11, function () {
    state.outfit = { prop: '', scarf: '', bow: '', extras: [] };
    save();
    playSfx('tap');
    buzz('light');
    showToast('又恢复本来样子啦');
  });
  drawButton(194, cardY + cardH - 50, 138, 30, '好啦', '#F8E9E1', '#B06D5F', 11, function () { closeOtherPanels(); playSfx('close'); });
  drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); playSfx('close'); });
}
// 判断某件 WARDROBE 配饰是否已装备
function isOutfitEquipped(w) {
  if (!state.outfit) return false;
  if (w.slot === 'prop') return state.outfit.prop === w.id;
  if (w.slot === 'scarf') return state.outfit.scarf === w.id;
  if (w.slot === 'bow') return state.outfit.bow === w.id;
  if (w.slot === 'extra') return state.outfit.extras && state.outfit.extras.indexOf(w.id) >= 0;
  return false;
}
// 切换装备：已穿则脱下，未穿则穿上（prop/scarf/bow 互斥；extra 增删）
function toggleOutfit(w) {
  if (!state.outfit || typeof state.outfit !== 'object') state.outfit = { prop: '', scarf: '', bow: '', extras: [] };
  if (w.slot === 'prop') {
    state.outfit.prop = (state.outfit.prop === w.id) ? '' : w.id;
  } else if (w.slot === 'scarf') {
    state.outfit.scarf = (state.outfit.scarf === w.id) ? '' : w.id;
  } else if (w.slot === 'bow') {
    state.outfit.bow = (state.outfit.bow === w.id) ? '' : w.id;
  } else if (w.slot === 'extra') {
    if (!Array.isArray(state.outfit.extras)) state.outfit.extras = [];
    var idx = state.outfit.extras.indexOf(w.id);
    if (idx >= 0) state.outfit.extras.splice(idx, 1);
    else state.outfit.extras.push(w.id);
  }
  save();
  playSfx('tap');
  buzz('light');
  burst(187, 240, '#F0A6BE', 8);
}
// ---------- 今日日记面板 ----------
function drawDiaryPanel(t) {
  var entries = diaryEntries(todayKey());
  var cardH = Math.min(470, Math.max(360, H - navH - 96));
  var cardY = clamp(Math.round((H - cardH) / 2), 80, 108);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('它的今天 · 日记', '不用打扰，它自己慢慢过完这一天', cardY + 28);
  // 生活流水册入口（round 27）：标题行右侧一枚小按钮，不挤占既有按钮/行/scroll/关闭
  drawButton(223, cardY + 16, 120, 24, '✦ 我们的日子', '#F4F8EC', '#597A5C', 10, function () { openLifeBookPanel(); });
  var top = cardY + 64;
  var viewH = cardH - 64 - 100;
  var rowH = 62, contentH = entries.length * rowH;
  ui.diaryScroll = clamp(ui.diaryScroll || 0, 0, Math.max(0, contentH - viewH));
  ctx.save();
  ctx.beginPath(); ctx.rect(24, top, 327, viewH); ctx.clip();
  for (var i = 0; i < entries.length; i++) {
    var e = entries[i];
    var ry = top + i * rowH - ui.diaryScroll;
    if (ry + rowH < top - 2 || ry > top + viewH + 2) continue;
    fillRR(40, ry, 287, rowH - 6, 12, e.done ? '#FBF4E8' : '#F3EEE6', '#EFE3C6', 1);
    // 时段圆点
    ctx.fillStyle = e.done ? C.pink : '#D9CDBF';
    ctx.beginPath(); ctx.arc(62, ry + (rowH - 6) / 2, 7, 0, Math.PI * 2); ctx.fill();
    text(pad2(e.h) + ':00', 62, ry + (rowH - 6) / 2 + 16, 8.5, e.done ? C.ink2 : '#B9AC9E', 'center');
    var titleCol = e.done ? C.ink : '#B9AC9E';
    var lineCol = e.done ? C.ink2 : '#C6BBAE';
    text(fitText(e.title, 196, 11), 86, ry + 18, 11, titleCol, 'left', 'bold');
    if (e.done) {
      drawTextLines(e.line, 86, ry + 36, 196, 9, lineCol, 12, 'left');
    } else {
      text('还没发生，等它慢慢过', 86, ry + 38, 9, lineCol, 'left');
    }
  }
  ctx.restore();
  if (contentH > viewH) {
    addHot(24, top, 327, viewH, function (x, y, sx, sy, moveY) {
      if (moveY) ui.diaryScroll = clamp(ui.diaryScroll - moveY, 0, contentH - viewH);
    });
  }
  drawButton(44, cardY + cardH - 54, 138, 30, '✦ 晒今天的日记', '#F8E9E1', '#B06D5F', 11, function () { doShare('diary'); });
  drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); });
}

// ---------- 生活流水册面板（round 27）----------
// 行分两类：active/today = 有互动痕迹的一天（日期 + 小菇 + 事件/日记 + meta）；
// quiet = 这一天没遇见（窄分隔条，随缘）。全部数据派生自现有存档字段，零新增。
function drawLifeBookPanel(t) {
  var rows = lifeBookRows();
  var cardH = Math.min(470, Math.max(360, H - navH - 96));
  var cardY = clamp(Math.round((H - cardH) / 2), 80, 108);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('我们的日子 · 流水册', '把一起做过的小事，按天收起来', cardY + 28);
  // 心情曲线（round 47）：顶部 12 天活跃度小图，纯派生零新字段。12 根细竖条 + 一行灰字。
  var act = lifeBookActivity();
  var actMax = 0;
  for (var ai = 0; ai < act.length; ai++) if (act[ai].total > actMax) actMax = act[ai].total;
  var actX = 40, actY = cardY + 50, actW = 287, actBars = 12;
  var barW = 18, barGap = 5;
  var barTotalW = actBars * barW + (actBars - 1) * barGap; // 18*12+5*11 = 271 <= 287 ✓
  var actStartX = actX + (actW - barTotalW) / 2;
  text('这 12 天的轻重', actX, actY - 4, 9, C.ink2, 'left');
  for (var bi2 = 0; bi2 < act.length; bi2++) {
    var bh = actMax > 0 ? Math.round((act[bi2].total / actMax) * 18) : 2;
    if (act[bi2].total === 0) bh = 2;
    var bx = actStartX + bi2 * (barW + barGap);
    var by = actY + 20 - bh;
    fillRR(bx, by, barW, Math.max(2, bh), 3, act[bi2].state === 'today' ? C.pink : (act[bi2].state === 'active' ? '#E8C6B7' : '#E4D9CC'));
  }
  var top = cardY + 64 + 30;
  var viewH = cardH - 64 - 100 - 30;
  var rowH = 74, quietH = 30;
  var contentH = 0;
  for (var ri = 0; ri < rows.length; ri++) contentH += rows[ri].state === 'quiet' ? quietH : rowH;
  ui.lifeBookScroll = clamp(ui.lifeBookScroll || 0, 0, Math.max(0, contentH - viewH));
  ctx.save();
  ctx.beginPath(); ctx.rect(24, top, 327, viewH); ctx.clip();
  var ry = top - ui.lifeBookScroll;
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var h = r.state === 'quiet' ? quietH : rowH;
    if (ry + h >= top - 2 && ry <= top + viewH + 2) {
      if (r.state === 'quiet') {
        // 擦肩而过的一天：窄分隔条
        fillRR(60, ry + 4, 255, 22, 11, '#F3EEE6', '#EFE3C6', 1);
        text(fitText(r.day.slice(5).replace('-', '/') + ' —— 这一天擦肩而过', 220, 9.5), 64, ry + 19, 9.5, '#B9AC9E', 'left');
      } else {
        fillRR(40, ry, 287, h - 6, 12, '#FBF4E8', '#EFE3C6', 1);
        // 左侧小菇（mark.c 缺失时兜底当前帽）
        var cap = capById((r.mark && r.mark.c) || state.active || 'blue');
        drawMushroom(64, ry + 40, 0.34, cap, t, wearOpts({ mood: 'happy' }));
        // 左列日期短标签在卡内避开小菇；行内容从 100px 起
        var dayShort = r.day.slice(5).replace('-', '/');
        var wk = weekName(new Date(parseInt(r.day.slice(0, 4), 10), parseInt(r.day.slice(5, 7), 10) - 1, parseInt(r.day.slice(8, 10), 10)));
        text(fitText(dayShort + ' · ' + wk, 44, 9), 88, ry + 60, 9, C.line, 'left');
        text(fitText((r.ev && r.ev.title) || '', 196, 11), 100, ry + 18, 11, C.ink, 'left', 'bold');
        text(fitText((r.diary && r.diary.title) || '', 196, 9), 100, ry + 34, 9, C.ink2, 'left');
        // meta 行：有才显示，用 · 连接
        var metas = [];
        if (r.pets > 0) metas.push('摸了 ' + r.pets + ' 下');
        if (r.notes > 0) metas.push('写了 ' + r.notes + ' 张');
        if (r.photos > 0) metas.push('合了 ' + r.photos + ' 张影');
        metas.push(r.weather.g + ' ' + r.weather.name);
        var meta = metas.join(' · ');
        text(fitText(meta, 200, 8.5), 100, ry + 52, 8.5, '#9A8A76', 'left');
        // 节气徽章 / 信件徽章 / 今天标记
        var bx2 = 330;
        if (r.letters > 0) {
          text('✉', bx2, ry + 18, 10, '#B06D5F', 'right', 'bold');
          bx2 -= 16;
        }
        if (r.termName) {
          ctx.font = 'bold 8.5px ' + FONT;
          var tw = ctx.measureText(r.termName).width + 12;
          fillRR(bx2 - tw, ry + 8, tw, 16, 8, '#FFF3DC', '#F0DFC0', 1);
          text(r.termName, bx2 - 6, ry + 20, 8.5, '#8A6A3C', 'right', 'bold');
          bx2 -= tw + 4;
        }
        if (r.state === 'today') {
          text('今天', 322, ry + 52, 8.5, '#B06D5F', 'right', 'bold');
        }
      }
    }
    ry += h;
  }
  ctx.restore();
  if (contentH > viewH) {
    addHot(24, top, 327, viewH, function (x, y, sx, sy, moveY) {
      if (moveY) ui.lifeBookScroll = clamp(ui.lifeBookScroll - moveY, 0, contentH - viewH);
    });
  }
  // footer：晒最新一个 active 行的那天
  var shareDay = todayKey();
  for (var si = 0; si < rows.length; si++) {
    if (rows[si].state !== 'quiet') { shareDay = rows[si].day; break; }
  }
  drawButton(44, cardY + cardH - 54, 138, 30, '✦ 晒我们的日子', '#F4F8EC', '#597A5C', 11, function () { doShare('life', { d: shareDay }); });
  // 关系时间线（round 47）：footer 右侧入口，打开纯派生「我们的故事」面板（无分享按钮）
  drawButton(190, cardY + cardH - 54, 96, 30, '✦ 我们的故事', '#F8E9E1', '#B06D5F', 10.5, function () { openTimelinePanel(); });
  drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); });
}
// 关系时间线面板（round 47）：纯查看，timelineEntries 卡片列表 + 五参 drag 滚动，无分享按钮（零新分享 kind）。
function drawTimelinePanel(t) {
  var entries = timelineEntries();
  var cardH = Math.min(470, Math.max(360, H - navH - 96));
  var cardY = clamp(Math.round((H - cardH) / 2), 80, 108);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('我们的故事', '一起走过的那些第一次', cardY + 28);
  var top = cardY + 64;
  var viewH = cardH - 64 - 100;
  var rowH2 = 56;
  var contentH = entries.length * rowH2;
  ui.timelineScroll = clamp(ui.timelineScroll || 0, 0, Math.max(0, contentH - viewH));
  ctx.save();
  ctx.beginPath(); ctx.rect(24, top, 327, viewH); ctx.clip();
  var ry2 = top - ui.timelineScroll;
  for (var i = 0; i < entries.length; i++) {
    var e = entries[i];
    if (ry2 + rowH2 >= top - 2 && ry2 <= top + viewH + 2) {
      fillRR(40, ry2, 287, rowH2 - 6, 12, e.kind === 'term' ? '#FFF9E7' : '#FBF4E8', '#EFE3C6', 1);
      // 左侧小菇（按条目 cap，未知兜底当前帽）
      var c = capById(e.cap || state.active || 'blue');
      if (!c || !c.id) c = capById('blue');
      drawMushroom(64, ry2 + 28, 0.34, c, t, wearOpts({ mood: 'happy' }));
      // 右侧：标题 + 行 + 日期短标签
      text(fitText(e.title, 196, 11), 100, ry2 + 18, 11, C.ink, 'left', 'bold');
      text(fitText(e.line, 196, 9), 100, ry2 + 34, 9, C.ink2, 'left');
      text(fitText(String(e.date).slice(5).replace('-', '/'), 44, 8.5), 326, ry2 + 18, 8.5, '#B9AC9E', 'right');
      // 节气条目加一枚小胶囊色点（纯视觉）
      if (e.kind === 'term') {
        ctx.fillStyle = '#F0DFC0';
        ctx.beginPath(); ctx.arc(326, ry2 + 36, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
    ry2 += rowH2;
  }
  ctx.restore();
  if (contentH > viewH) {
    addHot(24, top, 327, viewH, function (x, y, sx, sy, moveY) {
      if (moveY) ui.timelineScroll = clamp(ui.timelineScroll - moveY, 0, contentH - viewH);
    });
  }
  drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); });
}

// ---------- 情绪收纳面板（round 34）：私密的旧收藏，不分享 ----------
function openEnergyPanel() { closeOtherPanels(); ui.energyScroll = 0; ui.panel = 'energy'; }
function drawEnergyPanel(t) {
  var notes = Array.isArray(state.energyNotes) ? state.energyNotes : [];
  var cardH = Math.min(470, Math.max(360, H - navH - 96));
  var cardY = clamp(Math.round((H - cardH) / 2), 80, 108);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('帽子里的收纳', '你交给它的事，它都轻轻放着', cardY + 28);
  var top = cardY + 64;
  var viewH = cardH - 64 - 100;
  var rowH = 78, contentH = notes.length ? notes.length * rowH : 0;
  ui.energyScroll = clamp(ui.energyScroll || 0, 0, Math.max(0, contentH - viewH));
  ctx.save();
  ctx.beginPath(); ctx.rect(24, top, 327, viewH); ctx.clip();
  if (!notes.length) {
    text('还没有交过心事给它', 187, top + viewH / 2 - 6, 11, C.ink2, 'center');
    text('晚安卡里可以写一句给它', 187, top + viewH / 2 + 12, 9, C.ink2, 'center');
  } else {
    for (var i = 0; i < notes.length; i++) {
      var en = notes[i];
      var ry = top + i * rowH - ui.energyScroll;
      if (ry + rowH < top - 2 || ry > top + viewH + 2) continue;
      fillRR(40, ry, 287, rowH - 6, 12, '#FBF4E8', '#EFE3C6', 1);
      text(dayLabel(en.d), 56, ry + 18, 9.5, '#8A6A3C', 'left', 'bold');
      drawTextLines(en.msg, 56, ry + 34, 255, 10, C.ink, 13, 'left', 'bold');
      if (en.reply) {
        drawTextLines('它：' + en.reply, 56, ry + 58, 255, 9.5, C.ink2, 13, 'left');
      } else {
        text('它还抱着一会儿', 56, ry + 58, 9, '#B0A99A', 'left');
      }
    }
  }
  ctx.restore();
  if (contentH > viewH) {
    addHot(24, top, 327, viewH, function (x, y, sx, sy, moveY) {
      if (moveY) ui.energyScroll = clamp(ui.energyScroll - moveY, 0, contentH - viewH);
    });
  }
  drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); });
}

// ---------- 离开期见闻补录面板 ----------
function drawMissedPanel(t) {
  var mm = state.pendingMissed;
  if (!mm || !mm.days || !mm.days.length) { closeOtherPanels(); return; }
  var cardH = Math.min(470, Math.max(360, H - navH - 96));
  var cardY = clamp(Math.round((H - cardH) / 2), 80, 108);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('你不在时 · 它的小日子', '错过了 ' + (mm.missed || mm.days.length) + ' 天，它每天都有好好过', cardY + 28);
  var top = cardY + 64;
  var viewH = cardH - 64 - 100;
  var rowH = 86, contentH = mm.days.length * rowH;
  ui.missedScroll = clamp(ui.missedScroll || 0, 0, Math.max(0, contentH - viewH));
  ctx.save();
  ctx.beginPath(); ctx.rect(24, top, 327, viewH); ctx.clip();
  for (var i = 0; i < mm.days.length; i++) {
    var d = mm.days[i];
    var ry = top + i * rowH - ui.missedScroll;
    if (ry + rowH < top - 2 || ry > top + viewH + 2) continue;
    fillRR(40, ry, 287, rowH - 8, 12, '#FBF4E8', '#EFE3C6', 1);
    text(d.label || '', 52, ry + 16, 10.5, C.ink, 'left', 'bold');
    if (d.term) {
      fillRR(284, ry + 6, 36, 16, 8, '#F8E9E1');
      text(fitText(d.term.name, 30, 8.5), 302, ry + 14, 8.5, '#B06D5F', 'center', 'bold');
    }
    var picks = d.picks || [];
    for (var j = 0; j < picks.length && j < 3; j++) {
      var pk = picks[j];
      if (!pk) continue;
      ctx.fillStyle = '#E8837A';
      ctx.beginPath(); ctx.arc(55, ry + 32 + j * 14, 2, 0, Math.PI * 2); ctx.fill();
      text(fitText(pad2(pk.h) + ':00 ' + pk.title + ' · ' + pk.line, 258, 9), 61, ry + 32 + j * 14, 9, C.ink2);
    }
  }
  ctx.restore();
  if (contentH > viewH) {
    addHot(24, top, 327, viewH, function (x, y, sx, sy, moveY) {
      if (moveY) ui.missedScroll = clamp(ui.missedScroll - moveY, 0, contentH - viewH);
    });
  }
  drawButton(44, cardY + cardH - 54, 138, 30, '✦ 晒这段日子', '#F8E9E1', '#B06D5F', 11, function () { doShare('missed', { n: mm.missed || mm.days.length }); });
  drawButton(194, cardY + cardH - 54, 137, 30, '知道啦', C.pink, '#FFFFFF', 11, function () { dismissMissed(); });
  drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); });
}

// ---------- 离线时间胶囊面板（round 22）----------
function openAwaitNotePanel() { closeOtherPanels(); ui.panel = 'awaitNote'; }
function dismissAwaitNote() {
  if (state.awaitNote) { state.awaitNote.read = true; save(); }
  closeOtherPanels();
}

// ---------- 那年今日（round 28）----------
// 档位 30/100/365：从大到小算 N 天前的今天，在 daySnaps 里找命中的那一天；找不到退而求最近一档。
// 返回 {row, gap, tier} 或 null。row = {d,c,n}。
function lastYearSnap() {
  var snaps = state.daySnaps;
  if (!Array.isArray(snaps) || !snaps.length) return null;
  var td = todayKey();
  var tiers = [365, 100, 30];
  for (var i = 0; i < tiers.length; i++) {
    var t = tiers[i];
    var target = addDays(td, -t);
    for (var j = 0; j < snaps.length; j++) {
      if (snaps[j].d === target) return { row: snaps[j], gap: t, tier: t };
    }
  }
  return null;
}
function openLastYearPanel() { closeOtherPanels(); ui.panel = 'lastYear'; }
function drawLastYearPanel(t) {
  var snap = lastYearSnap();
  var cardH = Math.min(420, Math.max(330, H - navH - 96));
  var cardY = clamp(Math.round((H - cardH) / 2), 70, 110);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('那年今日', '把日子往前翻一页', cardY + 28);
  if (!snap || !snap.row) {
    text(fitText('日子还太新——再过满 30 天', 260, 12), 187, cardY + cardH / 2 - 18, 12, C.ink, 'center', 'bold');
    text(fitText('这里就会翻开第一页旧时光', 260, 11), 187, cardY + cardH / 2 + 4, 11, C.ink2, 'center');
    drawButton(119, cardY + cardH - 56, 138, 30, '知道啦', C.pink, '#FFFFFF', 11, function () { closeOtherPanels(); });
    drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); });
    return;
  }
  var row = snap.row;
  var gap = snap.gap;
  // 小菇插画：用那一天戴的 cap
  var cap = capById(row.c || 'blue');
  var scY = cardY + 78;
  ctx.save();
  ctx.beginPath(); rr(44, scY, 287, 92, 14); ctx.clip();
  drawScene(44, scY, 287, 92, 'morning', t);
  ctx.restore();
  rr(44, scY, 287, 92, 14); ctx.strokeStyle = '#EADCC8'; ctx.lineWidth = 1; ctx.stroke();
  drawMushroom(187, scY + 70, 0.5, cap, t, wearOpts({ mood: 'happy' }));
  // 主标题：那一天 · N 天前的今天
  text(fitText(dayLabel(row.d) + ' · ' + gap + ' 天前的今天', 260, 13), 187, scY + 116, 13, C.ink, 'center', 'bold');
  // 派生小字：那天的天气 / 那天的日记
  var wt = weatherOf(row.d);
  text(fitText(wt.g + ' ' + wt.name + ' · ' + wt.line, 270, 10.5), 187, scY + 134, 10.5, C.ink2, 'center');
  var dEntry = null;
  try { dEntry = (diaryEntries(row.d) || [])[0]; } catch (e) { dEntry = null; }
  var dTitle = (dEntry && dEntry.title) ? dEntry.title : '慢慢过的一天';
  text(fitText('『' + dTitle + '』', 270, 10.5), 187, scY + 150, 10.5, C.ink2, 'center');
  // 互动一行：那一天摸了 N 下 · 当时已相伴 X 天
  var togetherThen = 1;
  try { togetherThen = dayDiff(state.firstDay || row.d, row.d) + 1; } catch (e) { togetherThen = 1; }
  text(fitText('那一天摸了 ' + (row.n || 0) + ' 下 · 当时已相伴 ' + Math.max(1, togetherThen) + ' 天', 270, 10), 187, scY + 168, 10, '#9A7A5C', 'center');
  // 软文案收尾
  var poem = LASTYEAR_LINES[hashStr(row.d + '|lastyear|poem') % LASTYEAR_LINES.length];
  text(fitText(poem, 270, 11), 187, scY + 188, 11, '#B06D5F', 'center', 'bold');
  // 节气小胶囊（如果那天正好是节气/节日）
  var tm = termByMd(row.d.slice(5));
  if (tm) {
    fillRR(104, cardY + cardH - 96, 166, 22, 11, 'rgba(255,253,249,0.92)');
    text(fitText('❋ ' + tm.name + ' · ' + tm.line, 150, 9.5), 187, cardY + cardH - 80, 9.5, '#7A6353', 'center');
  }
  // 成长对比照（round 47）：有快照且 daySnaps 存在同 cap 跨 ≥30 天的两条时，加一枚「看看它长开了」按钮。
  var pairs = growthComparePairs(todayKey());
  if (pairs.length && snap && snap.row) {
    drawButton(44, cardY + cardH - 88, 138, 26, ui.timelineCompare ? '✦ 回到那天' : '✦ 看看它长开了', '#F8E9E1', '#B06D5F', 10, function () { ui.timelineCompare = !ui.timelineCompare; });
  }
  if (ui.timelineCompare && pairs.length) {
    // 对比照视图：覆盖原内容区，并排画同 cap 旧/新两只小菇（R39 帽痕档位体现差异）
    var pTop = cardY + 64;
    var pH = cardH - 64 - 100;
    ctx.save();
    ctx.beginPath(); ctx.rect(24, pTop, 327, pH); ctx.clip();
    for (var pi = 0; pi < pairs.length; pi++) {
      var p = pairs[pi];
      var py3 = pTop + 8 + pi * 96;
      if (py3 + 88 > pTop + pH) break;
      // 同一只小菇：左旧右新，用 wearOpts({growth}) 让帽痕档位体现
      var pc = capById(p.cap || 'blue');
      var grFrom = capGrowthTier(dayDiff(state.firstDay || p.from.d, p.from.d));
      var grTo = capGrowthTier(dayDiff(state.firstDay || p.to.d, p.to.d));
      fillRR(40, py3, 287, 88, 12, '#FBF4E8', '#EFE3C6', 1);
      drawMushroom(96, py3 + 56, 0.4, pc, t, wearOpts({ mood: 'happy', growth: grFrom }));
      drawMushroom(232, py3 + 56, 0.4, pc, t, wearOpts({ mood: 'happy', growth: grTo }));
      // 中间：N 天 · 同一只 + 两端日期
      text(fitText(p.gap + ' 天 · 同一只', 120, 10), 187, py3 + 22, 10, '#B06D5F', 'center', 'bold');
      text(fitText(String(p.from.d).slice(5).replace('-', '/'), 60, 8.5), 96, py3 + 76, 8.5, '#B9AC9E', 'center');
      text(fitText(String(p.to.d).slice(5).replace('-', '/'), 60, 8.5), 232, py3 + 76, 8.5, '#B9AC9E', 'center');
      if (grFrom !== grTo) {
        text('帽尖悄悄长开了', 187, py3 + 40, 9, C.ink2, 'center');
      } else {
        text('还是老样子，慢慢长', 187, py3 + 40, 9, C.ink2, 'center');
      }
    }
    ctx.restore();
  } else {
  drawButton(44, cardY + cardH - 56, 138, 30, '✦ 晒这一天', '#F8E9E1', '#B06D5F', 11, function () { doShare('milestone', { n: gap, ly: 1 }); });
  drawButton(194, cardY + cardH - 56, 137, 30, '知道啦', C.pink, '#FFFFFF', 11, function () { closeOtherPanels(); });
  }
  drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); });
}
function drawAwaitNotePanel(t) {
  var aw = state.awaitNote;
  if (!aw || !aw.d || aw.d !== todayKey()) { closeOtherPanels(); return; }
  var gap = aw.gap || 1;
  var cardH = Math.min(420, Math.max(320, H - navH - 96));
  var cardY = clamp(Math.round((H - cardH) / 2), 70, 110);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('你不在的日子里', '离开 ' + gap + ' 天 · 门口等你回来的它', cardY + 28);
  // 小菇插画
  var cap = capById(state.active || (state.owned[0] && state.owned[0].cap) || 'blue');
  var scY = cardY + 78;
  ctx.save();
  ctx.beginPath(); rr(44, scY, 287, 92, 14); ctx.clip();
  drawScene(44, scY, 287, 92, 'morning', t);
  ctx.restore();
  rr(44, scY, 287, 92, 14); ctx.strokeStyle = '#EADCC8'; ctx.lineWidth = 1; ctx.stroke();
  drawMushroom(187, scY + 70, 0.5, cap, t, wearOpts({ mood: 'miss', prop: 'note' }));
  // 主文案
  var mini = aw.mini || waitLineFor(aw.from, aw.d) || '它一直一直都在等你回来';
  text(fitText(mini, 286, 14), 187, scY + 116, 14, C.ink, 'center', 'bold');
  // 小日记
  var picks = aw.picks || [];
  var ptop = scY + 134;
  if (picks.length) {
    fillRR(44, ptop, 287, Math.max(48, picks.length * 34 + 12), 12, '#FBF4E8', '#EFE3C6', 1);
    text('它一个人慢慢过的：', 56, ptop + 16, 10.5, C.ink2, 'left');
    for (var pi = 0; pi < picks.length; pi++) {
      ctx.fillStyle = '#E8837A';
      ctx.beginPath(); ctx.arc(58, ptop + 34 + pi * 24, 2, 0, Math.PI * 2); ctx.fill();
      text(fitText(picks[pi], 256, 10), 66, ptop + 34 + pi * 24, 10, C.ink2, 'left');
    }
  }
  // 落款
  text('—— 门口等你回来的它', 187, cardY + cardH - 78, 10.5, '#B0A99A', 'center');
  drawButton(44, cardY + cardH - 56, 138, 30, '✦ 晒给朋友', '#F8E9E1', '#B06D5F', 11, function () { doShare('await', { n: gap }); });
  drawButton(194, cardY + cardH - 56, 137, 30, '知道啦', C.pink, '#FFFFFF', 11, function () { dismissAwaitNote(); });
  drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); });
}

// ---------- 天气收藏册面板（round 29） ----------
function openWeatherBookPanel() { closeOtherPanels(); ui.panel = 'weatherBook'; }
function drawWeatherBookPanel(t) {
  var cardH = Math.min(470, Math.max(360, H - navH - 96));
  var cardY = clamp(Math.round((H - cardH) / 2), 80, 108);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('我们遇过的天气', '慢慢收集，随缘就好', cardY + 28);
  var full = weatherSeenCount() >= WEATHER.length;
  if (full) text('✦ 今天的天气也收好了 ✦', 187, cardY + 54, 10.5, '#B06D5F', 'center', 'bold');
  var rowH = 64;
  var top = cardY + 72;
  for (var i = 0; i < WEATHER.length; i++) {
    var w = WEATHER[i];
    var ry = top + i * rowH;
    var seen = state.weatherSeen && state.weatherSeen[w.k];
    // 左侧大图形圆底
    fillRR(40, ry, 44, rowH - 10, 22, seen ? '#F8E0E8' : '#EFE8DC', seen ? C.pink : '#D9CDBF', 1);
    text(w.g, 62, ry + 28, 22, seen ? '#B06D5F' : '#B9AC9E', 'center', 'bold');
    // 名称
    text(w.name, 96, ry + 16, 13, seen ? C.ink : '#B9AC9E', 'left', 'bold');
    // 描述
    text(fitText(w.line, 196, 10), 96, ry + 34, 10, seen ? C.ink2 : '#C6BBAE', 'left');
    // 收藏信息 / 未收占位
    if (seen) {
      var dayShort = String(seen.d || '').slice(5).replace('-', '/');
      text(fitText('第一次 ' + dayShort + ' · 一起遇过 ' + seen.n + ' 次', 196, 10), 96, ry + 50, 10, '#8A745F', 'left');
    } else {
      text(fitText('还没遇见 · 下次它来的时候记得回家看看', 196, 10), 96, ry + 50, 10, '#C6BBAE', 'left');
    }
  }
  var tdW = todayWeather().k;
  var nToday = (state.weatherSeen && state.weatherSeen[tdW]) ? (state.weatherSeen[tdW].n || 1) : 1;
  drawButton(44, cardY + cardH - 56, 138, 30, '✦ 晒给朋友', '#F8E9E1', '#B06D5F', 11, function () { doShare('weather', { k: tdW, n: nToday }); });
  drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); });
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
  // 主按钮文案：私密类（missed/await/energy）各有专属文案；其余默认「✦ 晒给朋友」
  var privKind = m.shareKind === 'missed' || m.shareKind === 'await' || m.shareKind === 'energy';
  var privLabel = m.shareKind === 'missed' ? '✦ 你错过的事' : (m.shareKind === 'await' ? '✦ 看小纸条' : '收下，好啦');
  drawButton(50, 330, 130, 38, privKind ? privLabel : '✦ 晒给朋友', C.pink, '#FFFFFF', 12, function () {
    var one = ui.milestone;
    closeOtherPanels();
    if (one) {
      if (one.shareKind === 'mates') openMatesPanel();
      else if (one.shareKind === 'missed') openMissedPanel();
      else if (one.shareKind === 'await') openAwaitNotePanel();
      else if (one.shareKind === 'energy') { showToast('它都记下了，也都在'); }
      else doShare(one.shareKind, one.shareExtra);
    }
  });
  drawButton(195, 330, 130, 38, privKind ? '等会儿看' : '收下啦', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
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
  // 串门叼小礼（round 49）：收到小叶子礼物的串门卡在留言框下、按钮区上补一行小字 + 小叶子图形；
  // 不改按钮布局（三按钮 y=390、两按钮 y=432、close 474 全保持）。
  // review 修复：原 prop 行在 372、gift 行在 376 只隔 4px 会叠字；同时在场时 prop 上移 364、gift 下移 380，留 16px 干净间距。
  if (g.gift) {
    if (g.prop) text('它留下了一份小物件：' + g.prop, 187, 364, 9.5, '#9A7A5C', 'center');
    text('叼来了一片小叶子送你 · +2 菇币', 187, 380, 9.5, '#9A7A5C', 'center');
    var _lfX = 187 + (ctx.measureText('叼来了一片小叶子送你 · +2 菇币').width / 2) + 18;
    var _lfY = 380 - 3;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(_lfX - 5, _lfY + 4);
    ctx.quadraticCurveTo(_lfX - 6, _lfY - 6, _lfX + 3, _lfY - 7);
    ctx.quadraticCurveTo(_lfX + 6, _lfY + 2, _lfX - 5, _lfY + 4);
    ctx.closePath();
    ctx.fillStyle = '#9DC99B';
    ctx.fill();
    ctx.strokeStyle = '#7FB57D';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(_lfX - 4, _lfY + 3);
    ctx.quadraticCurveTo(_lfX + 1, _lfY - 2, _lfX + 3, _lfY - 6);
    ctx.stroke();
    ctx.restore();
  }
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

// 多轮碎聊（round 52）：追问面板 —— 从便签墙 tap 一张已回信的便签进入。
// 照 drawCapsuleComposePanel 骨架：卡片 + 标题 + 原便签预览 + 追问输入 + 寄出 + 关闭。
function drawFollowUpPanel(t) {
  var note = noteById(ui.followUpNoteId);
  if (!note || !note.reply) { closeOtherPanels(); return; }
  var cardH = 340;
  var cardY = clamp(Math.round((H - cardH) / 2), 90, 132);
  drawDim(0.36);
  drawCardBox(28, cardY, 319, cardH);
  drawOverlayTitle('追问小菇', '轻轻再问一句，它慢慢接着说', cardY + 28);
  drawMushroom(187, cardY + 88, 0.36, capById(state.active || 'blue'), t, wearOpts({ mood: 'happy', prop: 'note' }));
  // 原便签预览 + 已有回信
  fillRR(48, cardY + 116, 279, 74, 14, '#FFF9E7', '#EFE3C6', 1);
  drawTextLines(note.text, 62, cardY + 138, 255, 10.5, C.ink, 14, 'left', 'bold');
  text(fitText(note.to + '：' + note.reply, 260, 10), 62, cardY + 172, 10, '#8A745F', 'left');
  // 已追问轮次提示（低打扰，只灰字）
  var turns = Array.isArray(note.thread) ? note.thread.length : 0;
  text(turns >= 2 ? '这张便签聊够啦（最多两轮）' : ('还能追问 ' + (2 - turns) + ' 句'), 187, cardY + 202, 9, C.ink2, 'center');
  // 追问输入：自己写一句（askText 套路）；直接给一发即弃按钮
  drawButton(44, cardY + 216, 138, 30, '自己写一句', '#EFE4D6', C.ink, 10.5, function () {
    askText('追问小菇', '再问一句轻轻的话', function (text) {
      ui.followUpMsg = cleanText(text, 40);
    }, ui.followUpMsg);
  });
  drawButton(44, cardY + 254, 138, 32, '✦ 追问寄出', C.pink, '#FFFFFF', 11.5, function () { followUpNote(note.id, ui.followUpMsg); });
  drawButton(194, cardY + 254, 137, 32, '先不问啦', '#EFE4D6', C.ink, 11, function () { closeOtherPanels(); });
  drawOverlayClose(cardY + cardH - 24, function () { closeOtherPanels(); });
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

function drawChallengePanel(t) {
  var ch = todayChallenge();
  var done = challengeDoneToday();
  var streak = challengeStreak();
  var totalDays = Array.isArray(state.challengeDays) ? state.challengeDays.length : 0;
  var cardH = 350;
  var cardY = clamp(Math.round((H - cardH) / 2), 100, 132);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('今日同款挑战', '同一天，所有好友做同一件小事', cardY + 30);
  drawMushroom(187, cardY + 116, 0.46, capById(state.active || 'blue'), t, wearOpts({ mood: 'happy', prop: 'sprout' }));
  fillRR(44, cardY + 148, 287, 46, 14, '#FFF9E7', '#EFE3C6', 1);
  text(fitText('☀ ' + ch.title, 264, 13), 187, cardY + 165, 13, C.ink, 'center', 'bold');
  text(fitText(ch.line, 264, 9.5), 187, cardY + 183, 9.5, C.ink2, 'center');
  fillRR(44, cardY + 204, 287, 34, 12, done ? '#F1F7EC' : '#FBF4E8', done ? '#D9E6D2' : '#EADCC8', 1);
  text(done ? ('✓ 今天已打卡 · 连续 ' + streak + ' 天 · 累计 ' + totalDays + ' 天') : ('今天还没打卡 · 连续 ' + streak + ' 天 · 累计 ' + totalDays + ' 天'), 187, cardY + 221, 10, done ? '#597A5C' : '#8A745F', 'center', 'bold');
  drawButton(44, cardY + 250, 138, 34, done ? '✓ 已打卡' : '✦ 完成打卡', done ? '#E2F0DC' : C.pink, done ? '#597A5C' : '#FFFFFF', 12, function () { doChallenge(); });
  drawButton(194, cardY + 250, 137, 34, '✦ 邀请好友打卡', '#EAF1E5', '#597A5C', 11.5, function () { shareChallenge(); });
  text('每日打卡 +5 菇币 · 连续 7 天 +15 菇币', 187, cardY + 302, 9, C.ink2, 'center');
  drawOverlayClose(cardY + 316, function () { closeOtherPanels(); });
}

function drawLuckyPanel(t) {
  var lk = currentLucky();
  var cardH = Math.min(440, Math.max(370, H - navH - 110));
  var cardY = clamp(Math.round((H - cardH) / 2), 100, 130);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('盲盒许愿池', lk ? ('今天许愿遇见「' + capById(lk.cap).name + '」') : '选一只想要的小菇许愿', cardY + 30);
  text('许愿后寄给朋友借好运 · 好运能提升相遇机会', 187, cardY + 56, 10, C.ink2, 'center');
  for (var i = 0; i < CAPS.length; i++) {
    var c = CAPS[i];
    var col = i % 3, row = Math.floor(i / 3);
    var bx = 40 + col * 102, by = cardY + 74 + row * 48;
    if (by + 42 > cardY + cardH - 176) break;
    var sel = lk ? lk.cap === c.id : ui.luckyPick === c.id;
    fillRR(bx, by, 95, 42, 12, sel ? '#FBEDE6' : '#FBF4E8', sel ? C.pink : '#EADCC8', sel ? 1.6 : 1);
    ctx.fillStyle = c.hat;
    ctx.beginPath(); ctx.arc(bx + 18, by + 21, 9, 0, Math.PI * 2); ctx.fill();
    text(c.name, bx + 62, by + 21, 10, sel ? '#B06D5F' : C.ink, 'center', sel ? 'bold' : 'normal');
    (function (id) { addHot(bx, by, 95, 42, function () { setLucky(id); }); })(c.id);
  }
  var infoY = cardY + 222;
  fillRR(44, infoY, 287, 34, 12, '#FFF9E7', '#EFE3C6', 1);
  var luck = state.luck || 0;
  if (lk) {
    text('✦ 好运值 ' + luck + ' · 已借出 ' + (lk.lent || 0) + ' 次 · ' + (lk.lent > 0 ? '朋友在为你加油' : '寄张好运卡吧'), 187, infoY + 17, 9.5, '#8A6A3C', 'center', 'bold');
  } else {
    text('♥ 好运值 ' + luck + ' · 重复款时可抵 3 点换 +5 菇币', 187, infoY + 17, 9.5, '#8A745F', 'center', 'bold');
  }
  text('好运值会在抽到许愿款式或重复款抵换后减少', 187, infoY + 50, 8.5, C.ink2, 'center');
  drawButton(44, cardY + cardH - 96, 138, 34, lk ? '✦ 寄好运卡' : (ui.luckyPick ? '✦ 就许这个愿' : '先选一只'), lk || ui.luckyPick ? C.pink : '#F3EAE0', lk || ui.luckyPick ? '#FFFFFF' : C.ink2, 11.5, function () {
    if (currentLucky()) sendLucky();
    else setLucky(ui.luckyPick);
  });
  drawButton(194, cardY + cardH - 96, 137, 34, '收下啦', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
  drawOverlayClose(cardY + cardH - 52, function () { closeOtherPanels(); });
}

function drawCompatQuizPanel(t) {
  var q = ui.compatQ;
  if (!q) { closeOtherPanels(); return; }
  var cardH = 388;
  var cardY = clamp(Math.round((H - cardH) / 2), 90, 120);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  if (q.phase === 'mine') {
    var qm = COMPAT_QUIZ[q.idx];
    drawOverlayTitle('默契问答 · 我的答案 (' + (q.idx + 1) + '/3)', '先答 3 个关于自己的小问题', cardY + 30);
    drawTextLines(qm.q, 48, cardY + 94, 279, 13, C.ink, 18, 'center', 'bold');
    for (var i = 0; i < qm.opts.length; i++) {
      var oy = cardY + 142 + i * 50;
      var picked = q.mine[q.idx] === i;
      fillRR(44, oy, 287, 42, 12, picked ? '#FBEDE6' : '#FBF4E8', picked ? C.pink : '#EADCC8', picked ? 1.6 : 1);
      text(qm.opts[i], 187, oy + 21, 12, C.ink, 'center', 'bold');
      (function (idx) { addHot(44, oy, 287, 42, function () { compatQAnswer(idx); }); })(i);
    }
    text('慢慢选，没有对错，只是你此刻的想法', 187, cardY + 324, 9.5, C.ink2, 'center');
    drawOverlayClose(cardY + 348, function () { closeOtherPanels(); });
  } else if (q.phase === 'ready') {
    drawOverlayTitle('默契问答 · 答好啦', '把 3 道题寄给朋友，看看 TA 多懂你', cardY + 30);
    drawMushroom(187, cardY + 132, 0.5, capById(state.active || 'blue'), t, wearOpts({ mood: 'happy', prop: 'note' }));
    fillRR(44, cardY + 176, 287, 62, 14, '#FBF4E8', '#EADCC8', 1);
    for (var j = 0; j < COMPAT_QUIZ.length; j++) {
      text(fitText((j + 1) + '. ' + COMPAT_QUIZ[j].q + ' → ' + COMPAT_QUIZ[j].opts[q.mine[j] == null ? 0 : q.mine[j]], 264, 9.5), 187, cardY + 192 + j * 16, 9.5, '#8A745F', 'center');
    }
    drawButton(44, cardY + 262, 287, 36, '✦ 发给朋友猜一猜', C.pink, '#FFFFFF', 13, function () { shareCompatQuiz(); });
    drawButton(44, cardY + 306, 287, 30, '再答一遍', '#EFE4D6', C.ink, 11, function () {
      ui.compatQ = { phase: 'mine', idx: 0, mine: [null, null, null], picks: [null, null, null], friendAns: null, fcap: '', pct: 0, scored: false };
    });
    drawOverlayClose(cardY + 348, function () { closeOtherPanels(); });
  } else if (q.phase === 'pick') {
    var qp = COMPAT_QUIZ[q.idx];
    drawOverlayTitle('猜猜朋友的选择 (' + (q.idx + 1) + '/3)', capById(q.fcap).name + ' 的主人已经答好啦', cardY + 30);
    drawTextLines(qp.q, 48, cardY + 94, 279, 13, C.ink, 18, 'center', 'bold');
    for (var k = 0; k < qp.opts.length; k++) {
      var py2 = cardY + 142 + k * 50;
      var pk = q.picks[q.idx] === k;
      fillRR(44, py2, 287, 42, 12, pk ? '#FBEDE6' : '#FBF4E8', pk ? C.pink : '#EADCC8', pk ? 1.6 : 1);
      text(qp.opts[k], 187, py2 + 21, 12, C.ink, 'center', 'bold');
      (function (idx) { addHot(44, py2, 287, 42, function () { compatQAnswer(idx); }); })(k);
    }
    text('凭你对朋友的了解来猜一猜吧', 187, cardY + 324, 9.5, C.ink2, 'center');
    drawOverlayClose(cardY + 348, function () { closeOtherPanels(); });
  } else {
    drawOverlayTitle('你们的默契度', capById(state.active || 'blue').name + ' × ' + capById(q.fcap).name, cardY + 30);
    drawMushroom(104, cardY + 130, 0.46, capById(state.active || 'blue'), t, wearOpts({ mood: 'happy' }));
    drawMushroom(270, cardY + 130, 0.46, capById(q.fcap), t, { mood: 'happy' });
    text('♥', 187, cardY + 126, 18, C.pink, 'center', 'bold');
    fillRR(44, cardY + 168, 287, 46, 14, '#FFF9E7', '#EFE3C6', 1);
    text(q.pct + '%', 187, cardY + 191, 24, C.pink, 'center', 'bold');
    text(q.pct >= 80 ? '好默契呀！几乎每一题都猜中了' : (q.pct >= 60 ? '挺有默契的，再多聊几句吧' : '还有一点点距离，慢慢熟悉吧'), 187, cardY + 232, 10, C.ink2, 'center');
    drawButton(44, cardY + 254, 138, 34, '✦ 寄回结果', C.pink, '#FFFFFF', 12, function () { shareCompatQuizResult(); });
    drawButton(194, cardY + 254, 137, 34, '✦ 合照海报', '#F8E9E1', '#B06D5F', 12, function () { openCompatPoster(state.active || 'blue', q.fcap); });
    drawButton(44, cardY + 298, 287, 30, '再来一组', '#EFE4D6', C.ink, 11, function () { openCompatQuiz(); });
    drawOverlayClose(cardY + 342, function () { closeOtherPanels(); });
  }
}

function drawComicPanel(t) {
  var c = ui.comic || buildComic(todayKey());
  var cardH = 428;
  var cardY = clamp(Math.round((H - cardH) / 2), 70, 100);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('小菇四格小剧场', capById(c.cap).name + ' 的慢日子 · ' + c.d.slice(5).replace('-', '/'), cardY + 28);
  var panelW = 139, panelH = 116;
  var scenes = [c.scene || 'meadow'];
  for (var si = 1; si < 4; si++) scenes.push(SCENES[hashStr(c.d + '|comicp' + si) % SCENES.length].id);
  for (var i = 0; i < 4; i++) {
    var col = i % 2, row = Math.floor(i / 2);
    var px = 38 + col * 151, py = cardY + 58 + row * 122;
    ctx.save();
    rr(px, py, panelW, panelH, 12); ctx.clip();
    drawScene(px, py, panelW, panelH - 28, scenes[i], t);
    drawMushroom(px + panelW / 2, py + 62, 0.3, capById(c.cap), t, { mood: i === 2 ? 'sleepy' : 'happy' });
    ctx.restore();
    rr(px, py, panelW, panelH, 12);
    ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.stroke();
    fillRR(px + 4, py + panelH - 26, panelW - 8, 22, 8, 'rgba(255,253,249,0.92)');
    var lineTxt = i === 3 && c.friendNext ? c.friendNext : c.lines[i];
    text(fitText(lineTxt, panelW - 18, 8.5), px + panelW / 2, py + panelH - 15, 8.5, C.ink, 'center');
  }
  fillRR(44, cardY + 306, 287, 28, 10, c.friendNext ? '#FFF3DC' : '#FBF4E8', c.friendNext ? '#F0DFC0' : '#EADCC8', 1);
  text(fitText(c.friendNext ? '朋友接的下一格：' + c.friendNext : '还差你的一格 · 点「接下一格」续写', 268, 9.5), 187, cardY + 320, 9.5, c.friendNext ? '#8A6A3C' : '#8A745F', 'center', 'bold');
  drawButton(44, cardY + 342, 138, 34, '✦ 分享小剧场', C.pink, '#FFFFFF', 11.5, function () { shareComic(); });
  drawButton(194, cardY + 342, 137, 34, c.friendNext ? '✦ 生成海报' : '✎ 接下一格', '#EAF1E5', '#597A5C', 11.5, function () {
    if (ui.comic && ui.comic.friendNext) openComicPoster();
    else acceptComicNext();
  });
  drawOverlayClose(cardY + 384, function () { closeOtherPanels(); });
}

function drawTitlesPanel(t) {
  var earned = earnedTitleIds();
  var sel = state.title || '';
  var cardH = Math.min(470, Math.max(360, H - navH - 100));
  var cardY = clamp(Math.round((H - cardH) / 2), 84, 110);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('我的称号徽章', '已点亮 ' + earned.length + ' / ' + TITLES.length + ' · 点一点戴上或收起', cardY + 30);
  var top = cardY + 58;
  var viewH = cardH - 58 - 62;
  var cols = 2, cellW = 143, cellH = 46, gapX = 8, gapY = 7;
  var rows = Math.ceil(TITLES.length / cols);
  var contentH = rows * (cellH + gapY) - gapY;
  ui.titleScroll = clamp(ui.titleScroll || 0, 0, Math.max(0, contentH - viewH));
  ctx.save();
  ctx.beginPath(); ctx.rect(24, top, 327, viewH); ctx.clip();
  for (var i = 0; i < TITLES.length; i++) {
    var ti = TITLES[i];
    var col = i % cols, row = Math.floor(i / cols);
    var bx = 40 + col * (cellW + gapX);
    var by = top + row * (cellH + gapY) - ui.titleScroll;
    if (by + cellH < top - 2 || by > top + viewH + 2) continue;
    var has = earned.indexOf(ti.id) >= 0;
    var on = sel === ti.id;
    fillRR(bx, by, cellW, cellH, 12, on ? '#FBEDE6' : (has ? '#FBF4E8' : '#F5F1EB'), on ? C.pink : (has ? '#EADCC8' : '#EAE5DE'), on ? 1.6 : 1);
    text((on ? '✦ ' : (has ? '♡ ' : '· ')) + ti.name, bx + cellW / 2, by + 15, 10.5, on ? '#B06D5F' : (has ? C.ink : '#B8A99A'), 'center', 'bold');
    text(fitText(ti.desc, cellW - 14, 8.5), bx + cellW / 2, by + 33, 8.5, has ? C.ink2 : '#C4B8AA', 'center');
    (function (id) { addHot(bx, by, cellW, cellH, function () { pickTitle(id); }); })(ti.id);
  }
  ctx.restore();
  if (contentH > viewH) {
    addHot(24, top, 327, viewH, function (x, y, sx, sy, moveY) {
      if (moveY) ui.titleScroll = clamp(ui.titleScroll - moveY, 0, contentH - viewH);
    });
  }
  drawButton(44, cardY + cardH - 52, 138, 32, '✦ 生成称号卡', C.pink, '#FFFFFF', 11.5, function () {
    if (!chosenTitle()) { showToast('先点亮并戴上一个称号吧'); return; }
    doShare('milestone', { n: daysTogether() });
  });
  drawButton(194, cardY + cardH - 52, 137, 32, '关闭', '#EFE4D6', C.ink, 11.5, function () { closeOtherPanels(); });
  drawOverlayClose(cardY + cardH - 16 - 26 + 4, function () { closeOtherPanels(); });
}

function drawSignPanel(t) {
  var sg = signOf();
  var cardH = 340;
  var cardY = clamp(Math.round((H - cardH) / 2), 100, 150);
  drawDim(0.36);
  drawCardBox(28, cardY, 319, cardH);
  drawOverlayTitle('每日一签 · ' + sg.t, '日期确定的一支软软的签', cardY + 28);
  drawScene(54, cardY + 56, 267, 110, 'sunset', t);
  drawMushroom(187, cardY + 128, 0.42, capById(state.active || 'blue'), t, wearOpts({ mood: 'happy' }));
  fillRR(48, cardY + 178, 279, 44, 14, '#FFF9E7', '#EFE3C6', 1);
  text(fitText(sg.n, 255, 13), 187, cardY + 200, 13, '#8A6A3C', 'center', 'bold');
  text(fitText(sg.g, 255, 10.5), 187, cardY + 224, 10.5, '#B8A493', 'center');
  drawButton(44, cardY + 240, 138, 32, '换一支签', '#EFE4D6', C.ink, 11, function () {
    var i = 0;
    for (var k = 0; k < LUCKY_SIGNS.length; k++) if (LUCKY_SIGNS[k].k === sg.k) i = k;
    var ns = LUCKY_SIGNS[(i + 1 + Math.floor(Math.random() * (LUCKY_SIGNS.length - 1))) % LUCKY_SIGNS.length];
    showToast('今日的签是「' + signOf().t + '」，这支是「' + ns.t + '」');
  });
  drawButton(194, cardY + 240, 137, 32, '✦ 分享这支签', C.pink, '#FFFFFF', 11, function () {
    doShare('sign', { sg: sg.k, cap: state.active || 'blue' });
  });
  drawButton(44, cardY + 282, 271, 30, '今天也会慢慢好起来的', '#F3EAE0', C.ink2, 10.5, function () { closeOtherPanels(); });
  drawOverlayClose(cardY + 320, function () { closeOtherPanels(); });
}

// ---------- 发呆模式（round 33）----------
// 一个全屏沉浸的"和小菇一起慢慢呼吸"的几分钟小空间。低打扰、无奖励、无红点、无倒计时逼迫。
// 不进 frame 衰减块：每帧用 Date.now() - ui.zenStart 算 ui.zenT（秒），呼吸节律固定 12 秒一轮。
function openZenPanel() { closeOtherPanels(); ui.zenStart = Date.now(); ui.zenT = 0; ui.panel = 'zen'; playSfx('close'); }
function closeZenPanel() { closeOtherPanels(); playSfx('close'); showToast('和你待的这一会儿，很好'); }
function drawZenPanel(t) {
  // 计时由 Date.now 差值推进（不依赖 frame 的 dt 衰减块）
  ui.zenT = (Date.now() - (ui.zenStart || Date.now())) / 1000;
  var phase = (ui.zenT % 12) / 12;
  var r = zenPhaseR(phase);
  var label = zenPhaseLabel(phase);
  var cy = H / 2 + 10;
  // 全屏阻塞热点（面板惯例）：阻断下层穿透
  addHot(0, -TOP, W, H + TOP + BOT, function () {});
  drawDim(0.55);
  // 沉静底色（按时段取一抹）
  ctx.save();
  ctx.fillStyle = zenBgColor();
  ctx.fillRect(0, -TOP, W, H + TOP + BOT);
  ctx.restore();
  // 外圈淡晕
  ctx.fillStyle = 'rgba(240,166,190,0.05)';
  ctx.beginPath(); ctx.arc(187, cy, r * 1.35, 0, Math.PI * 2); ctx.fill();
  // 主呼吸圈
  ctx.fillStyle = 'rgba(240,166,190,0.12)';
  ctx.beginPath(); ctx.arc(187, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(240,166,190,0.85)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(187, cy, r, 0, Math.PI * 2); ctx.stroke();
  // 呼吸引导字
  text(label, 187, cy - r - 26, 13, '#F4E9E4', 'center', 'bold');
  // 小菇坐在圈心：随呼吸圈轻轻起落（在 drawMushroom 前用 ctx.save/translate，不进 drawMushroom）
  var bob = Math.sin(phase * Math.PI * 2) * 4;
  ctx.save();
  ctx.translate(0, -bob);
  drawMushroom(187, cy + 34, 0.5, capById(state.active || 'blue'), t, { mood: 'calm' });
  ctx.restore();
  // 底部软计时（不倒计时、不催促）：已一起待了 N 分 M 秒 + 当天天气/节气
  var sec = Math.floor(ui.zenT);
  var mm = Math.floor(sec / 60);
  var ss = sec % 60;
  text('已一起待了 ' + mm + ' 分 ' + ss + ' 秒', 187, H - 96, 11, '#E8DCE4', 'center');
  var wt = todayWeather();
  var line = wt.g + ' ' + wt.name;
  var tm = termFor();
  if (tm) line += ' · ❋ ' + tm.name;
  text(line, 187, H - 78, 10, '#D8CCDA', 'center');
  // 退出
  drawButton(120, H - 56, 135, 34, '回来啦', '#EFE4D6', C.ink, 12, function () { closeZenPanel(); });
  drawOverlayClose(H - 36, function () { closeZenPanel(); });
}

function drawMatesPanel(t) {
  var cardH = Math.min(470, Math.max(360, H - navH - 96));
  var cardY = clamp(Math.round((H - cardH) / 2), 80, 108);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  var nm = myName();
  drawOverlayTitle('菇友档案', nm ? ('你叫「' + nm + '」· 认识 ' + mateCount() + ' 位菇友') : ('给自己起个称呼吧 · 认识 ' + mateCount() + ' 位菇友'), cardY + 28);
  // 自己的身份卡
  fillRR(44, cardY + 60, 287, 50, 14, '#FBEDE6', '#EAD3C8', 1);
  drawMushroom(72, cardY + 88, 0.34, capById(state.active || 'blue'), t, wearOpts({ mood: 'happy' }));
  text('我 · ' + (nm || '还没起称呼'), 100, cardY + 80, 11.5, '#B06D5F', 'left', 'bold');
  text('相伴 ' + daysTogether() + ' 天 · 收集 ' + state.owned.length + '/' + CAPS.length + ' · ' + (chosenTitle() ? chosenTitle().name : '还没有称号'), 100, cardY + 98, 9, C.ink2, 'left');
  drawButton(232, cardY + 70, 95, 30, nm ? '改个称呼' : '✦ 起个称呼', '#FFF3DC', '#8A6A3C', 10.5, function () { askName(); });
  // 菇友列表
  var top = cardY + 122;
  var viewH = cardH - 122 - 100;
  var keys = [];
  for (var k in state.mates) keys.push(k);
  keys.sort(function (a, b) { return (state.mates[b].acts || 0) - (state.mates[a].acts || 0); });
  var rowH = 46, contentH = keys.length * rowH;
  ui.matesScroll = clamp(ui.matesScroll || 0, 0, Math.max(0, contentH - viewH));
  ctx.save();
  ctx.beginPath(); ctx.rect(24, top, 327, viewH); ctx.clip();
  if (!keys.length) {
    text('还没有认识菇友', 187, top + viewH / 2 - 6, 11.5, C.ink2, 'center', 'bold');
    text('把分享卡发给朋友，TA 打开后就会出现在这里', 187, top + viewH / 2 + 14, 9.5, C.ink2, 'center');
  }
  for (var i = 0; i < keys.length; i++) {
    var m = state.mates[keys[i]];
    var ry = top + i * rowH - ui.matesScroll;
    if (ry + rowH < top - 2 || ry > top + viewH + 2) continue;
    fillRR(40, ry, 287, rowH - 4, 12, i % 2 ? '#FBF4E8' : '#FFF9E7', '#EFE3C6', 1);
    var mc = capById(m.cap || 'blue');
    drawMushroom(66, ry + 21, 0.26, mc, t, { mood: 'happy' });
    text(fitText(mateName(m), 130, 11), 96, ry + 14, 11, C.ink, 'left', 'bold');
    text('互动 ' + (m.acts || 0) + ' 次 · 相识 ' + String(m.met || '').slice(5).replace('-', '/'), 96, ry + 30, 8.5, C.ink2, 'left');
    // 搭子徽章：互动满 3/10/30/60 点亮一枚
    var badge = mateBadge(m.acts || 0);
    if (badge) {
      fillRR(96, ry + 36, Math.max(46, ctx.measureText(badge.name).width * 0 + 62), 14, 7, '#FBEDE6', '#EAD3C8', 1);
      text('✦ ' + badge.name, 127, ry + 43, 8, '#B06D5F', 'center', 'bold');
    } else {
      var next = mateBadgeNext(m.acts || 0);
      if (next) text('再 ' + (next.need - (m.acts || 0)) + ' 次成为「' + next.name + '」', 96, ry + 43, 7.5, '#B0A99A', 'left');
    }
    if (m.notes) text(fitText('最近：' + m.notes, 150, 8), 196, ry + 14, 8, '#9A8574', 'left');
  }
  ctx.restore();
  if (contentH > viewH) {
    addHot(24, top, 327, viewH, function (x, y, sx, sy, moveY) {
      if (moveY) ui.matesScroll = clamp(ui.matesScroll - moveY, 0, contentH - viewH);
    });
  }
  drawButton(44, cardY + cardH - 54, 138, 30, '✦ 发张分享卡', '#F8E9E1', '#B06D5F', 11, function () { doShare('daily'); });
  drawButton(194, cardY + cardH - 54, 137, 30, '关闭', '#EFE4D6', C.ink, 11, function () { closeOtherPanels(); });
  drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); });
}

function drawShopPanel(t) {
  var cardH = Math.min(540, Math.max(420, H - navH - 96));
  var cardY = clamp(Math.round((H - cardH) / 2), 70, 110);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('菇窝杂货铺', '买小物件 · 拖拽摆放 · 点 ↻ 旋转 · 点 ✕ 收起', cardY + 28);
  // 一键归位（round 32）：放在预览区右下角内侧，不盖说明文字行（cardY+54）也不挡已摆件拖动主路径
  drawButton(223, cardY + 166, 96, 20, '✦ 一键归位', '#FFF3DC', '#8A6A3C', 9, function () { tidyDecos(); });
  // 布置预览区：场景框 + 已摆放物件可拖动 + 每件带 ↻ 旋转 / ✕ 收起
  var pvX = 40, pvY = cardY + 58, pvW = 287, pvH = 132;
  ctx.save();
  rr(pvX, pvY, pvW, pvH, 14); ctx.clip();
  drawScene(pvX, pvY, pvW, pvH, SLOTS[slotIndex(new Date().getHours())].scene, t);
  drawMushroom(pvX + pvW / 2, pvY + pvH * 0.78, 0.42, capById(state.active || 'blue'), t, { mood: 'calm' });
  ctx.restore();
  rr(pvX, pvY, pvW, pvH, 14); ctx.strokeStyle = '#EADCC8'; ctx.lineWidth = 1; ctx.stroke();
  // 布置主题（round 53）：已摆物件组合命中主题时，预览区左上角亮一个小胶囊 + 一句软提示。
  // 纯软提示：无热点、无奖励、不进存档——只读 placedDecos。放左上角与右下「一键归位」（223,cardY+166）不同侧，
  // 也不盖预览区中央蘑菇（pvX+pvW/2）与各物件拖动主路径。
  var placed = placedDecos();
  var theme = placed.length ? decoThemeName() : null;
  if (theme) {
    fillRR(pvX + 8, pvY + 8, 74, 18, 9, '#FFF9E7', '#EFE3C6', 1);
    text('✦ ' + theme.name, pvX + 45, pvY + 19, 8.5, '#8A6A3C', 'center', 'bold');
    text(fitText(theme.line, 118, 8), pvX + 10, pvY + 34, 8, '#B0A99A', 'left');
  }
  // 自行绘制可拖拽物件（读 placedDecos 新格式，带旋转）
  text('已摆放 ' + placed.length + '/' + DECO_MAX + ' 件 · 拖动小物件摆位置', 287, cardY + 198, 8.5, C.ink2, 'right');
  var pvS = Math.max(0.5, Math.min(1.15, pvW / 343));
  for (var pi = 0; pi < placed.length; pi++) {
    var pe = placed[pi];
    var dinfo = decoById(pe.id);
    if (!dinfo && pe.id !== 'rug') continue;
    var dpx = pvX + (0.08 + pe.x * 0.84) * pvW;
    var dpy = pvY + (0.3 + pe.y * 0.6) * pvH + 18;
    ctx.save();
    ctx.translate(dpx, dpy);
    if (pe.r) ctx.rotate(pe.r * Math.PI / 180);
    if (!drawDecoNatItem(0, 0, pvS, pe.id, t + pi * 0.7) && !drawDecoSeasonItem(0, 0, pvS, pe.id, t + pi * 0.7)) drawDecoItem(0, 0, pvS, pe.id, t + pi * 0.7);
    if (pe.gift) { // 好友送的心意件：角标 ♥ + 署名
      ctx.fillStyle = '#F0A6BE';
      ctx.beginPath(); ctx.arc(pvS * 12, -pvS * 30, pvS * 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold ' + (7 * pvS) + 'px ' + FONT;
      ctx.fillText('♥', pvS * 12 - pvS * 2.5, -pvS * 27.5); ctx.font = 'normal ' + FONT;
      if (pe.by) text(fitText(pe.by, 70, 8), 0, -pvS * 38, 8, '#B06D5F', 'center');
    }
    ctx.restore();
    // 命中区（拖动 + 旋转/收起手柄覆盖在物件右下）
    var hitW = 54, hitH = 54;
    var hx = dpx - hitW / 2, hy = dpy - hitH / 2;
    // 按物件 id 反查 state.deco 原始下标，不依赖 placedDecos 返回的副本引用
    // （placedDecos 会做去重/过滤，副本与原数组下标可能错位，导致 move/rotate 改错件）
    var srcIdx = decoEntryIndex(pe.id);
    addHot(hx, hy, hitW, hitH, (function (id) {
      return function (x, y, sx, sy, moveY, moveX) {
        if (moveY || moveX) {
          var i2 = decoEntryIndex(id);
          if (i2 < 0) return;
          var nx = (moveX || 0) / (pvW * 0.84);
          var ny = (moveY || 0) / (pvH * 0.6);
          moveDeco(i2, state.deco[i2].x + nx, state.deco[i2].y + ny, false);
          ui.decoDragDirty = true;
        }
      };
    })(pe.id));
    // ↻ 旋转手柄
    var rotBX = dpx + 18, rotBY = dpy - 30;
    fillRR(rotBX - 9, rotBY - 9, 18, 18, 9, 'rgba(255,253,249,0.9)', '#EADCC8', 1);
    text('↻', rotBX, rotBY, 11, '#B06D5F', 'center', 'bold');
    addHot(rotBX - 11, rotBY - 11, 22, 22, (function (id) {
      return function () {
        var i2 = decoEntryIndex(id);
        if (i2 >= 0) { rotateDeco(i2, false); playSfx('tap'); buzz('light'); save(); }
      };
    })(pe.id));
    // ✕ 收起手柄
    var rmBX = dpx - 20, rmBY = dpy - 30;
    fillRR(rmBX - 9, rmBY - 9, 18, 18, 9, 'rgba(255,253,249,0.9)', '#EADCC8', 1);
    text('✕', rmBX, rmBY, 11, '#B06D5F', 'center', 'bold');
    addHot(rmBX - 11, rmBY - 11, 22, 22, (function (id) {
      return function () { togglePlaceDeco(id); };
    })(pe.id));
  }
  // 列表
  var top = cardY + 210;
  var viewH = cardH - 210 - 64;
  var rowH = 66, contentH = DECOS.length * rowH;
  ui.shopScroll = clamp(ui.shopScroll || 0, 0, Math.max(0, contentH - viewH));
  ctx.save();
  ctx.beginPath(); ctx.rect(24, top, 327, viewH); ctx.clip();
  for (var i = 0; i < DECOS.length; i++) {
    var d = DECOS[i];
    var ry = top + i * rowH - ui.shopScroll;
    if (ry + rowH < top - 2 || ry > top + viewH + 2) continue;
    fillRR(40, ry, 287, rowH - 6, 12, i % 2 ? '#FBF4E8' : '#FFF9E7', '#EFE3C6', 1);
    if (!drawDecoNatItem(72, ry + 36, 0.8, d.id, t + i) && !drawDecoSeasonItem(72, ry + 36, 0.8, d.id, t + i)) drawDecoItem(72, ry + 36, 0.8, d.id, t + i);
    var owned = hasDeco(d.id);
    var isPlaced = decoEntryIndex(d.id) >= 0;
    var isSeason = d.season !== undefined;
    var seasonReady = isSeason && seasonDecoReady(d);
    text(d.name, 108, ry + 16, 11.5, C.ink, 'left', 'bold');
    text(d.line, 108, ry + 30, 9, C.ink2, 'left');
    if (owned) {
      text(isPlaced ? '✓ 已摆放' : '✓ 已拥有', 108, ry + 43, 9, '#7AA86F', 'left', 'bold');
      // 家具使用痕（round 50）通道 A：已拥有件下方一行静态「用着的痕迹」小情书（纯文案，零状态零判定）。
      // review 修复：rowH 提至 66（框高 60），状态行 ry+43、痕迹行 ry+54 留 11px 间距不叠字；
      // fitText 限宽 138px 不穿进右侧按钮列（btnX=248），文本底缘 ry+58.3 在框内。
      var wearLine = DECO_WEAR_LINES[d.id];
      if (wearLine) text(fitText('用着的痕迹 · ' + wearLine, 138, 8.5), 108, ry + 54, 8.5, '#B0A99A', 'left');
    } else if (isSeason) {
      // 季节限定小物（round 38）：当季显示免费 · 当季限定，过季显示过季提示
      if (seasonReady) text('免费 · 当季限定', 108, ry + 43, 9, '#C98A4A', 'left', 'bold');
      else text('过季了 · ' + seasonDecoCondText(d), 108, ry + 43, 9, '#B0A99A', 'left', 'bold');
    } else if (d.nat) {
      // 自然小物（round 32）：未长出来前显示条件短语，不显示价格/重复款行
      text('自然会有 · ' + natDecoCondText(d), 108, ry + 43, 9, '#8FA08A', 'left', 'bold');
    } else {
      text(d.dup ? '一只重复款换' : (d.price + ' 菇币'), 108, ry + 43, 9, '#B06D5F', 'left', 'bold');
    }
    // 右侧按钮
    var btnW = 78, btnX = 248;
    if (owned && isPlaced) {
      drawButton(btnX, ry + 15, btnW, 30, '收起来', '#EFE4D6', C.ink, 10.5, (function (id) { return function () { togglePlaceDeco(id); }; })(d.id));
    } else if (owned) {
      drawButton(btnX, ry + 15, btnW, 30, '摆进菇窝', '#FFF3DC', '#8A6A3C', 10.5, (function (id) { return function () { togglePlaceDeco(id); }; })(d.id));
    } else if (isSeason) {
      if (seasonReady) {
        // 当季未拥有：免费领取按钮
        drawButton(btnX, ry + 15, btnW, 30, '领取', '#EAF1E5', '#597A5C', 11, (function (id) { return function () { claimSeasonDeco(id); }; })(d.id));
      } else {
        // 过季：淡灰标签，不注册热点
        fillRR(btnX, ry + 15 + 2, btnW, 30, 14, 'rgba(94,70,52,0.06)');
        fillRR(btnX, ry + 15, btnW, 30, 14, '#EAE3D6');
        text('待它自己来', btnX + btnW / 2, ry + 15 + 15, 10, '#B0A99A', 'center', 'bold');
      }
    } else if (d.nat) {
      // 自然小物未达成：淡灰标签，不注册热点
      fillRR(btnX, ry + 15 + 2, btnW, 30, 14, 'rgba(94,70,52,0.06)');
      fillRR(btnX, ry + 15, btnW, 30, 14, '#EAE3D6');
      text('待它自己来', btnX + btnW / 2, ry + 15 + 15, 10, '#B0A99A', 'center', 'bold');
    } else if (d.dup) {
      var canDup = dupCaps().length > 0;
      drawButton(btnX, ry + 15, btnW, 30, canDup ? '用重复款换' : '需重复款', canDup ? '#F8E9E1' : '#EAE3D6', canDup ? '#B06D5F' : '#B0A99A', 10, (function (id) { return function () { buyDeco(id); }; })(d.id));
    } else {
      var canBuy = state.coins >= d.price;
      drawButton(btnX, ry + 15, btnW, 30, canBuy ? '买下来' : '菇币不足', canBuy ? '#F8E9E1' : '#EAE3D6', canBuy ? '#B06D5F' : '#B0A99A', 10.5, (function (id) { return function () { buyDeco(id); }; })(d.id));
    }
  }
  ctx.restore();
  if (contentH > viewH) {
    addHot(24, top, 327, viewH, function (x, y, sx, sy, moveY) {
      if (moveY) ui.shopScroll = clamp(ui.shopScroll - moveY, 0, contentH - viewH);
    });
  }
  text('菇币 ' + state.coins, 287, cardY + cardH - 36, 9.5, C.ink2, 'right');
  drawButton(160, cardY + cardH - 50, 123, 30, '✦ 找好友帮布置', '#F8E9E1', '#B06D5F', 9.5, function () { sendNestInvite(); });
  drawButton(44, cardY + cardH - 50, 110, 30, '关闭', '#EFE4D6', C.ink, 11, function () { closeOtherPanels(); });
  drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); });
}

function drawNyCountdownPanel(t) {
  var ny = nyCountdown();
  if (!ny) { closeOtherPanels(); return; }
  var isEve = ny.md === '12-31';
  var isDay = ny.md === '01-01';
  var cardH = isEve ? 430 : 380;
  var cardY = clamp(Math.round((H - cardH) / 2), 90, 130);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle(isDay ? '新年第一天' : '跨年倒计时', ny.md.replace('-', '/') + ' · 跨年限定', cardY + 28);
  drawScene(46, cardY + 58, 283, 140, isDay ? 'meadow' : 'night', t);
  var cap = capById(state.active || 'blue');
  drawMushroom(187, cardY + 158, 0.6, cap, t, wearOpts({ mood: isDay ? 'happy' : 'calm', prop: isDay ? 'star' : 'blanket' }));
  text('✦ ' + ny.name, 187, cardY + 212, 14, C.ink, 'center', 'bold');
  drawTextLines(ny.line, 187, cardY + 240, 270, 11, C.ink2, 16, 'center');
  if (isEve) {
    // 跨年夜：许一个新年愿望
    var w = currentNyWish();
    fillRR(48, cardY + 264, 279, 36, 12, '#FFF9E7', '#EFE3C6', 1);
    text(fitText(w ? ('瓶中信：' + w.msg) : '今晚可以许一个新年愿望', 255, 10.5), 187, cardY + 282, 10.5, w ? C.ink : C.ink2, 'center', w ? 'bold' : 'normal');
    drawButton(44, cardY + 312, 138, 32, '✦ 许个新年愿', C.pink, '#FFFFFF', 11, function () { openNyWishPanel(); });
    drawButton(194, cardY + 312, 137, 32, '寄张跨年卡', '#EAF1E5', '#597A5C', 11, function () { doShare('nyCountdown', { ny: ny.md, cap: state.active || 'blue' }); });
  } else if (isDay) {
    // 元旦：新的一年第一天，寄一张新年卡
    drawButton(44, cardY + 264, 271, 34, '✦ 寄张新年卡', C.pink, '#FFFFFF', 12, function () { doShare('nyCountdown', { ny: ny.md, cap: state.active || 'blue' }); });
    text('新的一年，也要记得慢慢来呀', 187, cardY + 316, 10, C.ink2, 'center');
  } else {
    drawButton(44, cardY + 264, 138, 32, '✦ 新年愿望瓶', '#F8E9E1', '#B06D5F', 11, function () { openNyWishPanel(); });
    drawButton(194, cardY + 264, 137, 32, '寄张跨年卡', '#EAF1E5', '#597A5C', 11, function () { doShare('nyCountdown', { ny: ny.md, cap: state.active || 'blue' }); });
  }
  drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); });
}

function drawNyWishPanel(t) {
  if (!nyWindow()) { closeOtherPanels(); return; }
  var cardH = 396;
  var cardY = clamp(Math.round((H - cardH) / 2), 96, 130);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  var cur = currentNyWish();
  drawOverlayTitle('新年愿望瓶', cur ? ('今天的愿望 · 已被捞 ' + (cur.picks || 0) + ' 次') : '写一句新年愿望装进瓶子里', cardY + 28);
  drawScene(46, cardY + 58, 283, 118, 'seaside', t);
  drawMushroom(187, cardY + 140, 0.5, capById(state.active || 'blue'), t, wearOpts({ mood: 'happy', prop: 'note' }));
  fillRR(48, cardY + 188, 279, 40, 12, '#F3F0FA', '#DDD7EE', 1);
  var msg = cleanText(ui.nyWishMsg, 24) || nyWishOf();
  text(fitText('「' + msg + '」', 255, 11), 187, cardY + 208, 11, '#5E567F', 'center', 'bold');
  drawButton(44, cardY + 240, 138, 32, '换一句', '#EFE4D6', C.ink, 11, function () {
    var i = 0;
    for (var k = 0; k < NY_WISH_LINES.length; k++) if (NY_WISH_LINES[k] === ui.nyWishMsg) i = k;
    do { i = (i + 1) % NY_WISH_LINES.length; } while (NY_WISH_LINES[i] === ui.nyWishMsg && NY_WISH_LINES.length > 1);
    ui.nyWishMsg = NY_WISH_LINES[i];
  });
  drawButton(194, cardY + 240, 137, 32, '自己写一句', '#EFE4D6', C.ink, 11, function () {
    askText('新年愿望瓶', '写一句给新年的愿望', function (text) {
      ui.nyWishMsg = cleanText(text, 24);
    }, ui.nyWishMsg);
  });
  drawButton(44, cardY + 284, 287, 34, '✦ 寄给朋友捞一捞', C.pink, '#FFFFFF', 12, function () { sendNyWish(); });
  drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); });
}

function drawNightPanel(t) {
  var cardH = 336;
  var cardY = clamp(Math.round((H - cardH) / 2), 110, 140);
  drawDim(0.36);
  drawCardBox(28, cardY, 319, cardH);
  drawOverlayTitle('晚安卡', '睡前给朋友留一句晚安，明早收到早安回信', cardY + 28);
  // 情绪收纳（round 34）：副标题下数一下未回信的烦心事，只灰字轻提，不显示红点不催促
  var enPending = 0;
  if (Array.isArray(state.energyNotes)) {
    for (var ep = 0; ep < state.energyNotes.length; ep++) if (state.energyNotes[ep] && !state.energyNotes[ep].reply) enPending++;
  }
  if (enPending > 0) text('帽子里还有 ' + enPending + ' 件你交过来的事', 187, cardY + 46, 9, C.ink2, 'center');
  drawScene(54, cardY + 58, 267, 104, 'night', t);
  // 发呆模式入口（round 33）：场景区左上角一枚小角标，不盖小菇（center 187）也不影响下方文案区。
  drawButton(54, cardY + 64, 92, 18, '☁ 发呆一会儿', '#F4F8EC', '#597A5C', 8.5, function () { openZenPanel(); });
  drawMushroom(187, cardY + 124, 0.44, capById(state.active || 'blue'), t, { mood: 'sleepy', prop: 'blanket' });
  // 场景区右上角「旧收藏」入口（与左上角标对称，不挡晚安卡主流程）
  drawButton(229, cardY + 64, 92, 18, '旧收藏', '#FFF6E8', '#8A6A3C', 8.5, function () { openEnergyPanel(); });
  fillRR(48, cardY + 174, 279, 46, 14, '#F3F0FA', '#DDD7EE', 1);
  drawTextLines(ui.nightMsg || NIGHT_LINES[0], 187, cardY + 197, 255, 10.5, '#5E567F', 14, 'center');
  drawButton(44, cardY + 232, 138, 30, '换一句话', '#EFE4D6', C.ink, 10.5, function () {
    var i = 0;
    for (var k = 0; k < NIGHT_LINES.length; k++) if (NIGHT_LINES[k] === ui.nightMsg) i = k;
    ui.nightMsg = NIGHT_LINES[(i + 1) % NIGHT_LINES.length];
  });
  drawButton(194, cardY + 232, 137, 30, '自己写一句', '#EFE4D6', C.ink, 10.5, function () {
    askText('晚安卡', '写一句晚安给朋友', function (text) {
      ui.nightMsg = cleanText(text, 40);
    }, ui.nightMsg);
  });
  // 寄出晚安卡 + 把烦心事交给它：两枚按钮，左社交 / 右私密（情绪收纳）
  drawButton(44, cardY + 272, 170, 34, '✦ 寄出晚安卡', C.pink, '#FFFFFF', 12.5, function () { sendNightCard(); });
  drawButton(224, cardY + 272, 107, 34, '烦心事交给它', '#EAF1E5', '#597A5C', 10.5, function () {
    askText('情绪收纳', '把烦心事写给它，明早收到一句软话', function (text) { stashEnergyNote(text); });
  });
  drawOverlayClose(cardY + 314, function () { closeOtherPanels(); });
}

function drawSunsetPanel(t) {
  var inc = ui.sunsetIncoming;
  var cur = currentSunset();
  var cardH = 412;
  var cardY = clamp(Math.round((H - cardH) / 2), 76, 112);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  var slot = SLOTS[slotIndex(new Date().getHours())];
  if (inc) {
    drawOverlayTitle('一起看日落', capById(inc.cap).name + ' 的主人邀请你坐一会儿', cardY + 28);
    drawScene(46, cardY + 60, 283, 140, 'sunset', t);
    drawMushroom(138, cardY + 152, 0.42, capById(inc.cap), t, { mood: 'happy' });
    drawMushroom(238, cardY + 152, 0.42, capById(state.active || 'blue'), t, { mood: 'happy' });
    fillRR(48, cardY + 212, 279, 40, 12, inc.joined ? '#F1F7EC' : '#FFF9E7', inc.joined ? '#D9E6D2' : '#EFE3C6', 1);
    drawTextLines(inc.joined ? '你们看了同一片橘子色的天，真好看' : '夕阳正好，点一下和朋友一起看两分钟', 187, cardY + 232, 255, 10, inc.joined ? '#597A5C' : '#8A6A3C', 14, 'center', 'bold');
    drawButton(44, cardY + 264, 138, 34, inc.joined ? '✓ 已一起看' : '✦ 一起看日落', inc.joined ? '#E2F0DC' : C.pink, inc.joined ? '#597A5C' : '#FFFFFF', 11.5, function () { watchSunset(); });
    drawButton(194, cardY + 264, 137, 34, '收下啦', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
    text('看日落 +2 菇币 · 还会解锁「日落收藏家」称号', 187, cardY + 326, 9, C.ink2, 'center');
    drawOverlayClose(cardY + 362, function () { closeOtherPanels(); });
    return;
  }
  drawOverlayTitle('一起看日落', '把今天的橘子日落分享给朋友，坐一会儿就好', cardY + 28);
  drawScene(46, cardY + 60, 283, 140, 'sunset', t);
  drawMushroom(187, cardY + 152, 0.48, capById(state.active || 'blue'), t, wearOpts({ mood: 'happy' }));
  fillRR(48, cardY + 212, 279, 40, 12, cur && cur.watched ? '#F1F7EC' : '#FFF9E7', cur && cur.watched ? '#D9E6D2' : '#EFE3C6', 1);
  if (cur && cur.watched) {
    text('✓ 今天已经和朋友一起看过日落啦', 187, cardY + 232, 10.5, '#597A5C', 'center', 'bold');
  } else if (cur && cur.sent) {
    text('邀请已经寄出啦 · 等朋友来陪你看日落', 187, cardY + 232, 10, '#8A6A3C', 'center', 'bold');
  } else {
    text('邀请朋友一起看 · 双方各得 +2 菇币', 187, cardY + 232, 10, '#8A6A3C', 'center', 'bold');
  }
  drawButton(44, cardY + 264, 138, 34, (cur && (cur.sent || cur.watched)) ? '再邀请一次' : '✦ 邀请朋友看日落', cur && (cur.sent || cur.watched) ? '#EAF1E5' : C.pink, cur && (cur.sent || cur.watched) ? '#597A5C' : '#FFFFFF', 11, function () { sendSunsetInvite(); });
  drawButton(194, cardY + 264, 137, 34, '收下啦', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
  text('当前时段：' + slot.name + ' · ' + slot.act, 187, cardY + 326, 8.5, C.ink2, 'center');
  drawOverlayClose(cardY + 362, function () { closeOtherPanels(); });
}

function drawRaisePanel(t) {
  var inc = ui.raiseIncoming;
  var r = currentRaise();
  var cardH = 420;
  var cardY = clamp(Math.round((H - cardH) / 2), 70, 104);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  if (inc) {
    var ic = capById(inc.cap);
    drawOverlayTitle('一起养一只小菇', ic.name + ' 的主人想和你合养', cardY + 30);
    drawMushroom(187, cardY + 126, 0.56, ic, t, wearOpts({ prop: 'sprout', bloom: inc.joined, mood: 'happy' }));
    fillRR(44, cardY + 178, 287, 46, 14, '#FBF4E8', '#EADCC8', 1);
    drawTextLines(inc.joined ? '你们已经开始合养啦，记得每天照顾它一次' : '答应后两个人可以每天轮流照顾它，一起养到开花', 187, cardY + 201, 260, 10, '#8A745F', 14, 'center', 'bold');
    drawButton(44, cardY + 240, 138, 34, inc.joined ? '✓ 已答应' : '✦ 答应一起养', inc.joined ? '#E2F0DC' : C.pink, inc.joined ? '#597A5C' : '#FFFFFF', 11.5, function () { acceptRaiseInvite(); });
    drawButton(194, cardY + 240, 137, 34, inc.joined ? '去看看它' : '先不啦', '#EFE4D6', C.ink, 11.5, function () { if (inc.joined) openRaisePanel(); else closeOtherPanels(); });
    text('成长值到 12 开花 · 双方各得 +20 菇币', 187, cardY + 302, 9, C.ink2, 'center');
    drawOverlayClose(cardY + 368, function () { closeOtherPanels(); });
    return;
  }
  if (!r) {
    var pick = capById(isValidCap(ui.raisePick) ? ui.raisePick : (state.active || 'blue'));
    drawOverlayTitle('合养一只「我们的小菇」', '邀请一位好友，一起把它养到开花', cardY + 30);
    drawMushroom(187, cardY + 132, 0.56, pick, t, wearOpts({ prop: 'sprout', mood: 'happy' }));
    text(pick.name, 187, cardY + 194, 13, C.ink, 'center', 'bold');
    fillRR(44, cardY + 212, 287, 40, 12, '#FBF4E8', '#EADCC8', 1);
    text('每天照顾一次 +1 成长值，两个人一起养到 12 就开花', 187, cardY + 232, 9.5, '#8A745F', 'center');
    drawButton(44, cardY + 264, 138, 34, '换一只', '#EFE4D6', C.ink, 11.5, function () {
      var owned = state.owned.length ? state.owned : [{ cap: state.active || 'blue' }];
      var idx = 0;
      for (var oi = 0; oi < owned.length; oi++) if (owned[oi].cap === pick.id) idx = oi;
      ui.raisePick = owned[(idx + 1) % owned.length].cap;
    });
    drawButton(194, cardY + 264, 137, 34, '✦ 发起合养', C.pink, '#FFFFFF', 12, function () { startRaise(ui.raisePick || pick.id); });
    text('合养开花双方各得 +20 菇币，还会点亮「合养伙伴」称号', 187, cardY + 324, 8.5, C.ink2, 'center');
    drawOverlayClose(cardY + 376, function () { closeOtherPanels(); });
    return;
  }
  var total = raiseTotal(r);
  var si = raiseStageIdx(total);
  var stage = RAISE_STAGES[si];
  var rcap = capById(r.cap);
  var doneToday = raiseCareDoneToday(r);
  drawOverlayTitle('我们的小菇', '和 ' + (r.mateCap ? capById(r.mateCap).name : '朋友') + ' 的主人一起养', cardY + 30);
  drawMushroom(104, cardY + 126, 0.5, rcap, t, wearOpts({ prop: 'sprout', bloom: r.bloomed, mood: 'happy' }));
  text(stage.name, 232, cardY + 94, 14, C.ink, 'center', 'bold');
  drawTextLines(stage.line, 232, cardY + 116, 150, 9, C.ink2, 13, 'center');
  text('成长值 ' + total + ' / 12', 232, cardY + 156, 10, C.pink, 'center', 'bold');
  var barY = cardY + 178;
  fillRR(44, barY, 287, 14, 7, '#EFE5D8');
  fillRR(44, barY, Math.max(0, 287 * clamp(total / 12, 0, 1)), 14, 7, r.bloomed ? '#8FBE94' : C.pink);
  for (var m = 1; m < RAISE_STAGES.length; m++) {
    var tx = 44 + 287 * (RAISE_STAGES[m].at / 12);
    ctx.fillStyle = 'rgba(255,253,249,0.85)';
    ctx.beginPath(); ctx.arc(tx, barY + 7, 2, 0, Math.PI * 2); ctx.fill();
  }
  fillRR(44, cardY + 204, 287, 34, 12, r.bloomed ? '#F1F7EC' : (doneToday ? '#FBF4E8' : '#FFF3DC'), r.bloomed ? '#D9E6D2' : (doneToday ? '#EADCC8' : '#F0DFC0'), 1);
  text(r.bloomed ? '✦ 开花啦 · 双方各得 +20 菇币' : (doneToday ? '今天已经照顾过它啦，明天再来' : '今天还没照顾它 · 点下方按钮照顾'), 187, cardY + 221, 9.5, r.bloomed ? '#597A5C' : '#8A6A3C', 'center', 'bold');
  text('我 ' + (r.mine || 0) + ' 次 · 朋友 ' + (r.mate || 0) + ' 次', 187, cardY + 258, 9.5, C.ink2, 'center');
  drawButton(44, cardY + 274, 138, 34, doneToday ? '✓ 今日已照顾' : '✦ 照顾它', doneToday ? '#E2F0DC' : C.pink, doneToday ? '#597A5C' : '#FFFFFF', 12, function () { raiseCare(); });
  drawButton(194, cardY + 274, 137, 34, '✦ 告诉朋友', '#EAF1E5', '#597A5C', 12, function () { shareRaiseCare(); });
  drawButton(44, cardY + 314, 287, 28, '再邀请一位朋友合养', '#F3EAE0', C.ink, 10.5, function () { shareRaiseInvite(); });
  drawOverlayClose(cardY + 368, function () { closeOtherPanels(); });
}

function drawCapsulePanel(t) {
  var cardH = Math.min(440, Math.max(340, H - navH - 110));
  var cardY = clamp(Math.round((H - cardH) / 2), 96, 122);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  var list = Array.isArray(state.capsules) ? state.capsules : [];
  var sel = ui.capsuleId ? capsuleById(ui.capsuleId) : null;
  if (sel) {
    drawOverlayTitle('慢递信', '封于 ' + sel.d.slice(5).replace('-', '/') + ' · 开启于 ' + sel.open.slice(5).replace('-', '/'), cardY + 30);
    drawMushroom(187, cardY + 112, 0.42, capById(sel.cap || state.active || 'blue'), t, { mood: 'happy', prop: 'mail' });
    fillRR(44, cardY + 150, 287, 90, 14, '#FFF9E7', '#EFE3C6', 1);
    drawTextLines(sel.msg, 187, cardY + 176, 260, 11, C.ink, 16, 'center', 'bold');
    text(sel.opened ? ('已拆开 · ' + (sel.openedDay || todayKey()).slice(5).replace('-', '/')) : (sel.open > todayKey() ? ('还有 ' + Math.max(1, dayDiff(todayKey(), sel.open)) + ' 天才能拆开') : '今天可以拆开啦'), 187, cardY + 254, 9.5, sel.opened ? '#597A5C' : '#8A745F', 'center');
    if (sel.open <= todayKey() && !sel.opened) {
      drawButton(44, cardY + 276, 287, 34, '✦ 拆开这封慢递信', C.pink, '#FFFFFF', 12, function () { openCapsule(sel.id); });
    } else if (sel.opened) {
      drawButton(44, cardY + 276, 287, 34, '✦ 分享这封慢递信', '#EAF1E5', '#597A5C', 12, function () { shareCapsuleOpen(); });
    }
    drawButton(44, cardY + cardH - 92, 138, 32, '✎ 再写一封', '#EFE4D6', C.ink, 11, function () { openCapsuleCompose(); });
    drawButton(194, cardY + cardH - 92, 137, 32, '返回列表', '#EFE4D6', C.ink, 11, function () { ui.capsuleId = ''; });
    drawOverlayClose(cardY + cardH - 50, function () { closeOtherPanels(); });
    return;
  }
  drawOverlayTitle('慢递时间胶囊', '写给未来的自己，到那一天才能拆开', cardY + 30);
  var top = cardY + 58;
  var btnY = cardY + cardH - 92;
  var rowH = 68, gap = 8;
  var maxRows = Math.max(1, Math.min(3, Math.floor((btnY - 10 - top) / (rowH + gap))));
  if (!list.length) {
    var emptyY = top + Math.max(0, (btnY - 20 - top) / 2);
    drawMushroom(187, emptyY - 6, 0.52, capById(state.active || 'blue'), t, { prop: 'mail', mood: 'happy' });
    text('胶囊盒里空空的', 187, emptyY + 54, 13, C.ink, 'center', 'bold');
    text('写一封慢递信，寄给 7 / 30 / 100 天后的自己吧', 187, emptyY + 76, 10.5, C.ink2, 'center');
  } else {
    for (var i = 0; i < list.length && i < maxRows; i++) {
      var c = list[i];
      var ry = top + i * (rowH + gap);
      var due = capsuleDue(c);
      var remaining = dayDiff(todayKey(), c.open);
      fillRR(38, ry, 299, rowH, 14, c.opened ? '#FBF4E8' : (due ? '#FFF3DC' : '#F7F2EC'), c.opened ? '#EADCC8' : (due ? '#F0DFC0' : '#E8E0D6'), 1);
      fillRR(48, ry + 10, 34, 34, 10, c.opened ? '#E2F0DC' : (due ? '#F5D98B' : '#E6D3BB'));
      text(c.opened ? '拆' : '封', 65, ry + 27, 11, c.opened ? '#597A5C' : '#8A6A3C', 'center', 'bold');
      var status = c.opened ? '已拆开 · ' + (c.openedDay || todayKey()).slice(5).replace('-', '/') : (due ? '今天可以拆开啦' : '还有 ' + remaining + ' 天 · ' + c.open.slice(5).replace('-', '/') + ' 开启');
      text(status, 92, ry + 20, 10.5, c.opened ? '#597A5C' : (due ? '#B07D3B' : C.ink), 'left', 'bold');
      var preview = c.opened || due ? c.msg : '写给那一天的话，藏在信封里';
      text(fitText(preview, 232, 9.5), 92, ry + 40, 9.5, C.ink2);
      text(c.open.slice(5).replace('-', '/'), 328, ry + 54, 8, '#B8A493', 'right');
      (function (item) {
        addHot(38, ry, 299, rowH, function () {
          if (item.opened) { ui.capsuleId = item.id; return; }
          if (capsuleDue(item)) { openCapsule(item.id); ui.capsuleId = item.id; return; }
          showToast('还没到拆开的时间哦，' + item.open.slice(5).replace('-', '/') + ' 再来');
        });
      })(c);
    }
    if (list.length > maxRows) text('共 ' + list.length + ' 封慢递信 · 已显示最近 ' + maxRows + ' 封', 187, btnY - 14, 9, C.ink2, 'center');
  }
  drawButton(44, btnY, 138, 34, '✎ 写一封慢递', C.pink, '#FFFFFF', 11.5, function () { openCapsuleCompose(); });
  drawButton(194, btnY, 137, 34, '收下啦', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
  drawOverlayClose(cardY + cardH - 50, function () { closeOtherPanels(); });
}

function drawCapsuleComposePanel(t) {
  var cardH = 390;
  var cardY = clamp(Math.round((H - cardH) / 2), 80, 132);
  drawDim(0.36);
  drawCardBox(28, cardY, 319, cardH);
  drawOverlayTitle('写一封慢递信', '封好后，到那一天才能拆开', cardY + 28);
  drawMushroom(187, cardY + 92, 0.36, capById(state.active || 'blue'), t, wearOpts({ mood: 'happy', prop: 'mail' }));
  fillRR(48, cardY + 122, 279, 74, 14, '#FFF9E7', '#EFE3C6', 1);
  drawTextLines(ui.capsuleMsg || CAPSULE_PRESETS[0], 187, cardY + 148, 255, 10.5, C.ink, 15, 'center', 'bold');
  drawButton(44, cardY + 206, 138, 30, '换一句', '#EFE4D6', C.ink, 10.5, function () {
    var i = 0;
    for (var k = 0; k < CAPSULE_PRESETS.length; k++) if (CAPSULE_PRESETS[k] === ui.capsuleMsg) i = k;
    ui.capsuleMsg = CAPSULE_PRESETS[(i + 1) % CAPSULE_PRESETS.length];
  });
  drawButton(194, cardY + 206, 137, 30, '自己写一句', '#EFE4D6', C.ink, 10.5, function () {
    askText('慢递信', '写一句给未来的话', function (text) {
      ui.capsuleMsg = cleanText(text, 80);
    }, ui.capsuleMsg);
  });
  text('多久以后拆开', 187, cardY + 254, 10, C.ink2, 'center');
  for (var d = 0; d < CAPSULE_DAYS.length; d++) {
    var dx = 40 + d * 100;
    var on = (ui.capsuleDaysIdx || 0) === d;
    fillRR(dx, cardY + 266, 92, 32, 12, on ? '#FBEDE6' : '#FBF4E8', on ? C.pink : '#EADCC8', on ? 1.6 : 1);
    text(CAPSULE_DAYS[d] + ' 天后', dx + 46, cardY + 282, 10.5, on ? '#B06D5F' : C.ink, 'center', 'bold');
    (function (idx) { addHot(dx, cardY + 266, 92, 32, function () { ui.capsuleDaysIdx = idx; }); })(d);
  }
  var openDay = addDays(todayKey(), CAPSULE_DAYS[clamp(ui.capsuleDaysIdx || 0, 0, CAPSULE_DAYS.length - 1)]);
  text('预计 ' + openDay.slice(0, 4) + ' 年 ' + openDay.slice(5).replace('-', ' 月 ') + ' 日拆开', 187, cardY + 314, 9.5, '#8A745F', 'center', 'bold');
  drawButton(44, cardY + 326, 138, 34, '✦ 封存起来', C.pink, '#FFFFFF', 11.5, function () { sealCapsule(false); });
  drawButton(194, cardY + 326, 137, 34, '✦ 封存并寄给朋友', '#EAF1E5', '#597A5C', 10.5, function () { sealCapsule(true); });
  drawOverlayClose(cardY + cardH - 24, function () { closeOtherPanels(); });
}

function drawQrCardPanel(t) {
  var cardH = Math.min(470, Math.max(360, H - navH - 96));
  var cardY = clamp(Math.round((H - cardH) / 2), 80, 108);
  drawDim(0.36);
  drawCardBox(24, cardY, 327, cardH);
  drawOverlayTitle('我的分享码', WX.scanCode ? '朋友打开游戏 → 晒一晒 → 扫一扫' : '专属分享码 · 朋友在「晒一晒 → 扫一扫」里识别', cardY + 26);
  var qs = Math.min(226, cardH - 192);
  var qx = (W - qs) / 2, qy = cardY + 64;
  fillRR(qx - 8, qy - 8, qs + 16, qs + 16, 16, '#FFFFFF', '#EADCC8', 1);
  var qrText = qrShareQuery('daily', {}, shareQuery('daily', {}));
  drawQR(qx, qy, qs, qrText, '#4A3B32');
  drawButton(44, cardY + cardH - 96, 138, 34, '保存分享码', '#EAF1E5', '#597A5C', 11.5, function () { saveQrCard(); });
  if (WX.scanCode) {
    drawButton(194, cardY + cardH - 96, 137, 34, '✦ 扫一扫好友卡', C.pink, '#FFFFFF', 11, function () { scanShareCode(); });
  } else {
    drawButton(194, cardY + cardH - 96, 137, 34, '✦ 发一张分享卡', C.pink, '#FFFFFF', 11, function () { doShare('daily'); });
  }
  drawButton(44, cardY + cardH - 54, 138, 30, '发一张分享卡', '#F8E9E1', '#B06D5F', 10.5, function () { doShare('daily'); });
  drawButton(194, cardY + cardH - 54, 137, 30, '我有菇菇卡', '#EAF1E5', '#597A5C', 10.5, function () { openRedeemPanel(); });
  drawOverlayClose(cardY + cardH - 18, function () { closeOtherPanels(); playSfx('close'); });
}

function drawPosterPanel(t) {
  var p = ui.poster;
  if (!p) { closeOtherPanels(); return; }
  drawDim(0.42);
  var isSticker = p.mode === 'sticker';
  var isMoment = p.mode === 'moment';
  var isReport = p.mode === 'report';
  var isCompat = p.mode === 'compat';
  var isComic = p.mode === 'comic';
  var isMonth = p.mode === 'month';
  var isYear = p.mode === 'year';
  var pw = 280;
  var ph = isSticker ? 280 : (isMoment || isCompat ? 392 : (isReport || isMonth || isYear ? 500 : (isComic ? 420 : 372)));
  var px = (W - pw) / 2;
  var py = Math.max(100, (H - ph) / 2 - 30);
  var needBelow = (isReport || isMonth || isYear) ? 92 : (isMoment ? 84 : (isCompat || isComic ? 76 : 84));
  if (isReport || isMonth || isYear || isCompat || isComic) py = Math.max(12, Math.min(py, H - ph - needBelow));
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
  } else if (isMonth) {
    var msum = monthSummary(p.mk || monthKey());
    var mcap2 = capById(state.active || 'blue');
    fillRR(px + 2, py + 4, pw, ph, 18, 'rgba(40,30,24,0.25)');
    fillRR(px, py, pw, ph, 18, '#FFF9EC', '#EADCC8', 2);
    text('✦ 一日一菇', px + 18, py + 24, 10, '#B06D5F', 'left', 'bold');
    text(msum.y + ' · ' + msum.m + ' 月', px + pw - 18, py + 24, 9, C.ink2, 'right');
    text(msum.m + ' 月慢日子手账', px + pw / 2, py + 50, 15, C.ink, 'center', 'bold');
    text('和 ' + mcap2.name + ' 一起走过的日子', px + pw / 2, py + 68, 9, C.ink2, 'center');
    // 日历格子
    var wkNames = ['日', '一', '二', '三', '四', '五', '六'];
    var calX = px + 16, calY = py + 84, calW = pw - 32, cellW2 = calW / 7, cellH2 = 25;
    for (var wd = 0; wd < 7; wd++) text(wkNames[wd], calX + wd * cellW2 + cellW2 / 2, calY, 7.5, '#B8A493', 'center');
    var gridRows = Math.ceil((msum.first + msum.dim) / 7);
    for (var gi = 0; gi < msum.dim; gi++) {
      var dayItem = msum.days[gi];
      var gcol = (msum.first + gi) % 7;
      var grow = Math.floor((msum.first + gi) / 7);
      var gx = calX + gcol * cellW2;
      var gy = calY + 12 + grow * cellH2;
      var gActive = dayItem.active && !dayItem.future;
      fillRR(gx + 2, gy, cellW2 - 4, cellH2 - 4, 7, gActive ? (dayItem.today ? '#FBEDE6' : '#FBF1E2') : (dayItem.future ? '#F9F5EE' : '#FFFDF9'), gActive ? (dayItem.today ? C.pink : '#EADCC8') : '#F0E8DC', gActive && dayItem.today ? 1.2 : 0.8);
      text('' + dayItem.day, gx + cellW2 / 2, gy + (cellH2 - 4) / 2, 7.5, gActive ? (dayItem.today ? '#B06D5F' : C.ink) : (dayItem.future ? '#D5CABB' : '#BAA793'), 'center', gActive ? 'bold' : 'normal');
      if (gActive) {
        ctx.fillStyle = capById(dayItem.cap || state.active || 'blue').hat;
        ctx.beginPath(); ctx.arc(gx + cellW2 - 7, gy + 5, 2, 0, Math.PI * 2); ctx.fill();
      }
    }
    var statY = calY + 12 + gridRows * cellH2 + 10;
    fillRR(px + 14, statY, pw - 28, 56, 12, '#FBF4E8', '#EADCC8', 1);
    text('这个月有 ' + msum.activeDays + ' 天在慢慢过', px + pw / 2, statY + 16, 10, C.ink, 'center', 'bold');
    text('点一点 ' + msum.pets + ' · 便签 ' + msum.notes + ' · 合影 ' + msum.photos + ' · 盲盒 ' + msum.draws, px + pw / 2, statY + 33, 8.5, C.ink2, 'center');
    text('共 ' + msum.totalSteps + ' 步慢日子 · 连续陪伴 ' + msum.streak + ' 天', px + pw / 2, statY + 47, 8.5, C.ink2, 'center');
    var noteY = statY + 68;
    if (msum.title) {
      fillRR(px + 42, noteY, pw - 84, 22, 11, '#F8E9E1', '#EAD3C8', 1);
      text('「' + fitText(msum.title, pw - 110, 9.5) + '」', px + pw / 2, noteY + 11, 9.5, '#B06D5F', 'center', 'bold');
    } else {
      text('收集 ' + msum.caps + '/' + CAPS.length + ' 只小菇 · ' + (msum.term || '每一天都值得慢慢过'), px + pw / 2, noteY + 11, 8.5, C.ink2, 'center');
    }
    drawMushroom(px + pw / 2, noteY + 62, 0.34, mcap2, t, wearOpts({ mood: 'happy' }));
    text('每一天都被好好记住啦', px + pw / 2, py + 468, 8.5, '#B8A493', 'center');
    text('微信搜索「小菇的慢日子」一起慢慢过', px + pw / 2, py + 484, 7.5, '#C4B5A5', 'center');
  } else if (isYear) {
    var yr = yearReport();
    var ycap = capById(yr.favCap || 'blue');
    fillRR(px + 2, py + 4, pw, ph, 18, 'rgba(40,30,24,0.25)');
    fillRR(px, py, pw, ph, 18, '#FFF9EC', '#EADCC8', 2);
    text('✦ 一日一菇', px + 18, py + 24, 10, '#B06D5F', 'left', 'bold');
    text(yr.y + ' 年', px + pw - 18, py + 24, 9, C.ink2, 'right');
    text(yr.y + ' 年慢日子报告', px + pw / 2, py + 50, 15, C.ink, 'center', 'bold');
    text('和 ' + ycap.name + ' 一起走过了 ' + yr.days + ' 天', px + pw / 2, py + 68, 9.5, C.ink2, 'center');
    drawMushroom(px + pw / 2, py + 116, 0.5, ycap, t, wearOpts({ mood: 'happy' }));
    // 关键数字三联
    var bx3 = px + 16, bw3 = (pw - 48) / 3, by3 = py + 168, bh3 = 56;
    var nums = [
      { n: yr.daysActive, l: '在慢慢过的日子' },
      { n: yr.caps, l: '只小菇相遇' },
      { n: yr.mates, l: '位菇友' }
    ];
    for (var ni = 0; ni < 3; ni++) {
      fillRR(bx3 + ni * (bw3 + 8), by3, bw3, bh3, 12, '#FBF4E8', '#EADCC8', 1);
      text('' + nums[ni].n, bx3 + ni * (bw3 + 8) + bw3 / 2, by3 + 24, 20, '#B06D5F', 'center', 'bold');
      text(nums[ni].l, bx3 + ni * (bw3 + 8) + bw3 / 2, by3 + 44, 8.5, C.ink2, 'center');
    }
    // 统计条
    fillRR(px + 14, py + 236, pw - 28, 92, 12, '#FBF4E8', '#EADCC8', 1);
    text('点一点 ' + yr.pets + ' · 便签 ' + yr.notes + ' · 合影 ' + yr.photos + ' · 盲盒 ' + yr.draws, px + pw / 2, py + 254, 9, C.ink, 'center', 'bold');
    text('共 ' + yr.total + ' 步慢日子', px + pw / 2, py + 272, 9, C.ink2, 'center');
    text('连续陪伴 ' + yr.streak + ' 天 · 挑战打卡 ' + yr.chDays + ' 天', px + pw / 2, py + 288, 8.5, C.ink2, 'center');
    text('收到 ' + yr.letters + ' 封小纸条 · 点亮 ' + yr.terms + ' 个节气', px + pw / 2, py + 304, 8.5, C.ink2, 'center');
    // 最慢的一天
    fillRR(px + 16, py + 336, pw - 32, 44, 12, '#FFF3DC', '#F0DFC0', 1);
    var slowLine = yr.minDay ? ('最慢的一天是 ' + yr.minDay.slice(5).replace('-', '/') + '，只走了 ' + yr.minSteps + ' 步') : '每一天都在慢慢过';
    text('☁ 最慢的一天', px + pw / 2, py + 352, 10, '#8A6A3C', 'center', 'bold');
    text(fitText(slowLine, pw - 50, 9), px + pw / 2, py + 370, 9, '#8A6A3C', 'center');
    if (yr.title) {
      fillRR(px + 42, py + 392, pw - 84, 24, 12, '#F8E9E1', '#EAD3C8', 1);
      text('✦ ' + fitText(yr.title, pw - 110, 10), px + pw / 2, py + 405, 10, '#B06D5F', 'center', 'bold');
    } else {
      text('新的一年也慢慢来呀', px + pw / 2, py + 404, 10, '#B06D5F', 'center', 'bold');
    }
    text('谢谢这一年有你陪小菇慢慢过', px + pw / 2, py + 444, 9.5, C.ink2, 'center');
    text('微信搜索「小菇的慢日子」一起慢慢过', px + pw / 2, py + 484, 7.5, '#C4B5A5', 'center');
  } else if (isCompat) {
    var cpCap = capById(p.cap || state.active || 'blue');
    var cpOther = capById(p.other || CAPS[0].id);
    var cpPct = p.pct || compatOf(cpCap.id, cpOther.id, todayKey());
    fillRR(px + 2, py + 4, pw, ph, 18, 'rgba(40,30,24,0.25)');
    fillRR(px, py, pw, ph, 18, '#FFF9EC', '#EADCC8', 2);
    text('✦ 一日一菇', px + 18, py + 24, 10, '#B06D5F', 'left', 'bold');
    var cd0 = new Date();
    text((cd0.getMonth() + 1) + '月' + cd0.getDate() + '日 · 今日合拍', px + pw - 18, py + 24, 9, C.ink2, 'right');
    drawScene(px + 14, py + 40, pw - 28, 190, 'meadow', t);
    drawMushroom(px + 86, py + 160, 0.5, cpCap, t, wearOpts({ mood: 'happy' }));
    drawMushroom(px + pw - 86, py + 160, 0.5, cpOther, t, { mood: 'happy' });
    text('♥', px + pw / 2, py + 150, 18, C.pink, 'center', 'bold');
    fillRR(px + 30, py + 50, 64, 20, 10, 'rgba(255,253,249,0.9)');
    text('我 · ' + cpCap.name, px + 62, py + 60, 8.5, C.ink, 'center', 'bold');
    fillRR(px + pw - 94, py + 50, 64, 20, 10, 'rgba(255,253,249,0.9)');
    text('朋友 · ' + cpOther.name, px + pw - 62, py + 60, 8.5, C.ink, 'center', 'bold');
    fillRR(px + 40, py + 248, pw - 80, 40, 16, '#FBEDE6', '#EAD3C8', 1);
    text(cpPct + '%', px + pw / 2, py + 268, 20, C.pink, 'center', 'bold');
    text(cpCap.name + ' × ' + cpOther.name + ' · 今日合拍', px + pw / 2, py + 306, 10, C.ink, 'center', 'bold');
    text('两只小菇今天很合拍，一起慢慢过日子吧', px + pw / 2, py + 326, 8.5, C.ink2, 'center');
    text('已相伴 ' + daysTogether() + ' 天 · 收集 ' + state.owned.length + '/' + CAPS.length + ' 只小菇', px + pw / 2, py + 352, 8.5, C.ink2, 'center');
    text('微信搜索「小菇的慢日子」一起慢慢过', px + pw / 2, py + 374, 8, '#B8A493', 'center');
  } else if (isComic) {
    var ccm = p.comic || buildComic(todayKey());
    var ccCap = capById(ccm.cap);
    fillRR(px + 2, py + 4, pw, ph, 18, 'rgba(40,30,24,0.25)');
    fillRR(px, py, pw, ph, 18, '#FFF9EC', '#EADCC8', 2);
    text('✦ 一日一菇 · 四格小剧场', px + 18, py + 24, 10, '#B06D5F', 'left', 'bold');
    text(ccm.d.slice(5).replace('-', '/'), px + pw - 18, py + 24, 9, C.ink2, 'right');
    text(ccCap.name + ' 的慢日子', px + pw / 2, py + 46, 13, C.ink, 'center', 'bold');
    var ccScenes = [ccm.scene || 'meadow'];
    for (var csi = 1; csi < 4; csi++) ccScenes.push(SCENES[hashStr(ccm.d + '|comicp' + csi) % SCENES.length].id);
    for (var cpi = 0; cpi < 4; cpi++) {
      var ccol = cpi % 2, crow = Math.floor(cpi / 2);
      var cpx = px + 16 + ccol * 128, cpy = py + 62 + crow * 148;
      ctx.save();
      rr(cpx, cpy, 120, 140, 12); ctx.clip();
      drawScene(cpx, cpy, 120, 114, ccScenes[cpi], t);
      drawMushroom(cpx + 60, cpy + 72, 0.3, ccCap, t, { mood: cpi === 2 ? 'sleepy' : 'happy' });
      ctx.restore();
      rr(cpx, cpy, 120, 140, 12); ctx.strokeStyle = '#EADCC8'; ctx.lineWidth = 1; ctx.stroke();
      fillRR(cpx + 4, cpy + 114, 112, 22, 8, '#FBF4E8');
      var ccLine = cpi === 3 && ccm.friendNext ? ccm.friendNext : ccm.lines[cpi];
      text(fitText(ccLine, 102, 7.5), cpx + 60, cpy + 125, 7.5, C.ink, 'center');
    }
    text('微信搜索「小菇的慢日子」一起慢慢过', px + pw / 2, py + 394, 8, '#B8A493', 'center');
    text('你也来接下一格吧', px + pw / 2, py + 408, 8, '#B8A493', 'center');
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
  if (isReport || isMonth || isYear) {
    drawButton(30, by, 150, 36, '保存长图', '#EAF1E5', '#597A5C', 12, function () { savePoster(); });
    drawButton(195, by, 150, 36, '✦ 分享给朋友', C.pink, '#FFFFFF', 12, function () { sharePoster(); });
    drawOverlayClose(by + 48, function () { closePoster(); });
    return;
  }
  if (isCompat) {
    drawButton(30, by, 150, 36, '保存合照', '#EAF1E5', '#597A5C', 12, function () { savePoster(); });
    drawButton(195, by, 150, 36, '✦ 分享给朋友', C.pink, '#FFFFFF', 12, function () { sharePoster(); });
    drawOverlayClose(by + 44, function () { closePoster(); });
    return;
  }
  if (isComic) {
    drawButton(30, by, 104, 34, '保存', '#EAF1E5', '#597A5C', 11.5, function () { savePoster(); });
    drawButton(139, by, 104, 34, '✦ 分享', C.pink, '#FFFFFF', 11.5, function () { sharePoster(); });
    drawButton(248, by, 104, 34, '改一格', '#EFE4D6', C.ink, 11.5, function () {
      var ccm2 = ui.poster.comic;
      if (!ccm2) return;
      var lines = ccm2.lines.slice();
      var seed = hashStr('comicnext|' + ccm2.d + '|' + ccm2.cap + '|' + Date.now());
      ccm2.friendNext = COMIC_NEXT_LINES[seed % COMIC_NEXT_LINES.length];
      ui.poster.comic = ccm2;
    });
    drawOverlayClose(by + 42, function () { closePoster(); });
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
  // 慢生活回顾卡片区（drawReviewCards）：标题+两卡总高约 146pt。
  // 面板高度按屏幕动态加高，让回顾卡落在背景框内，避免与年度报告按钮同屏挤压。
  // 短屏 H 较小时卡片区起点上移，但仍保持背景能包住；极限短屏保证至少 200 余量。
  var reviewH = 150;
  var cardH = 410 + reviewH;
  var cardY = clamp(Math.round((H - cardH) / 2), 60, 118);
  drawDim(0.36);
  drawCardBox(20, cardY, 335, cardH);
  drawOverlayTitle('本周慢日子周报', '和 ' + capById(state.active || 'blue').name + ' 一起走过', cardY + 30);
  var cx = 48, cy = cardY + 92, cw = 279, ch = 120;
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
  text('点一点 ' + r.pets + ' · 便签 ' + r.notes + ' · 合影 ' + r.photos + ' · 盲盒 ' + r.draws, 187, cy + ch + 58, 10.5, C.ink, 'center', 'bold');
  text('已相伴 ' + r.daysCount + ' 天 · 连续陪伴 ' + (state.streak || 1) + ' 天', 187, cy + ch + 80, 10.5, C.ink2, 'center');
  var btnY = cy + ch + 98;
  drawButton(30, btnY, 96, 34, '✦ 分享周报', C.pink, '#FFFFFF', 11, function () {
    doShare('report', { n: r.total });
  });
  drawButton(136, btnY, 96, 34, '✦ 周报长图', '#EAF1E5', '#597A5C', 11, function () { openReportPoster(); });
  drawButton(242, btnY, 102, 34, '✦ 月度手账', '#FFF3DC', '#8A6A3C', 11, function () { openMonthPoster(); });
  drawButton(242, btnY + 38, 102, 28, '✦ 年度报告', '#F8E9E1', '#B06D5F', 10.5, function () { openYearPoster(); });
  // 那年今日（round 28）：周报第二行的空位入口，翻开 N 天前的快照
  drawButton(30, btnY + 38, 96, 28, '✦ 那年今日', '#F8E9E1', '#B06D5F', 10.5, function () { openLastYearPanel(); });
  drawOverlayClose(cardY + cardH - 34, function () { closeOtherPanels(); });
  // 慢生活回顾：两张软卡片（本周高光 + 本月最暖回信）紧贴按钮区下方
  drawReviewCards(t, btnY + 66);
}
// 慢生活回顾卡片：本周高光 + 本月最暖回信，复用 report/letter 分享
// 短屏整体上移，保证 close 按钮与两张卡片都落在可视区（卡片区总高 ~146）
function drawReviewCards(t, y0) {
  if (y0 == null) y0 = H - 204 < 530 ? H - 204 : 530;
  // 标题分隔
  text('慢生活回顾', 30, y0, 11, C.ink, 'left', 'bold');
  fillRR(28, y0 + 8, 319, 1, 1, '#F0E5D8');
  // 本周高光卡片
  var hl = weekHighlight();
  var hlY = y0 + 16;
  fillRR(28, hlY, 319, 58, 12, '#FFF9F0', '#F0E0CC', 1);
  drawMushroom(64, hlY + 34, 0.4, capById(hl.cap || 'blue'), t, wearOpts({ mood: 'happy' }));
  text('本周高光', 110, hlY + 16, 10.5, '#B06D5F', 'left', 'bold');
  text(fitText(hl.title, 175, 12), 110, hlY + 32, 12, C.ink, 'left', 'bold');
  text(fitText(hl.line, 175, 10), 110, hlY + 48, 10, C.ink2, 'left');
  drawButton(280, hlY + 28, 56, 22, '✦ 晒', C.pink, '#FFFFFF', 10, function () {
    doShare('report', { n: weeklyReport().total, highlight: hl.title });
  });
  // 本月最暖回信卡片
  var ml = monthWarmLetter();
  var mlY = hlY + 66;
  fillRR(28, mlY, 319, 58, 12, '#F4F8EC', '#D9E6D2', 1);
  text('本月最暖回信', 42, mlY + 16, 10.5, '#597A5C', 'left', 'bold');
  if (ml) {
    var dayShort = String(ml.day).slice(5).replace('-', '/');
    text(fitText(dayShort + ' · ' + ml.reply, 175, 12), 42, mlY + 32, 12, C.ink, 'left', 'bold');
    text(fitText('你写的：' + ml.msg, 175, 10), 42, mlY + 48, 10, C.ink2, 'left');
    drawButton(280, mlY + 28, 56, 22, '✦ 晒', '#EAF1E5', '#597A5C', 10, function () {
      doShare('letter', { msg: ml.msg, highlight: ml.reply });
    });
  } else {
    text(fitText('这个月还没收到回信～', 175, 12), 42, mlY + 34, 12, C.ink2, 'left');
    text(fitText('给它写一张小纸条吧', 175, 10), 42, mlY + 50, 10, C.ink2, 'left');
    drawButton(280, mlY + 28, 56, 22, '✉ 写', '#EFE4D6', C.ink, 10, function () { openMailbox(); });
  }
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
  } else if (inc.kind === 'challenge') {
    var chInfo = challengeById(inc.ch) || todayChallenge();
    drawOverlayTitle('朋友的今日挑战', cap.name + ' 的主人邀请你一起做', 180);
    drawMushroom(187, 232, 0.42, cap, t, { mood: 'happy' });
    fillRR(44, 264, 287, 40, 14, '#FFF9E7', '#EFE3C6', 1);
    text(fitText('☀ ' + chInfo.title, 258, 12), 187, 284, 12, C.ink, 'center', 'bold');
    text(fitText(chInfo.line, 258, 9.5), 187, 314, 9.5, C.ink2, 'center');
    text(inc.doneToday ? '你今天已经打过卡啦' : (inc.sameDay ? '今天一起完成它，打卡可得 +5 菇币' : '这是之前某天的挑战，来看看今天的吧'), 187, 334, 9, C.ink2, 'center');
    drawButton(44, 344, 138, 36, inc.doneToday ? '✓ 已打卡' : '✦ 我也打卡', inc.doneToday ? '#E2F0DC' : C.pink, inc.doneToday ? '#597A5C' : '#FFFFFF', 11.5, function () { acceptIncomingChallenge(); });
    drawButton(194, 344, 137, 36, '收下啦', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
  } else if (inc.kind === 'lucky') {
    drawOverlayTitle('朋友想借一点好运', cap.name + ' 的主人许愿', 180);
    drawMushroom(187, 232, 0.44, capById(inc.wcap), t, { mood: 'happy' });
    fillRR(44, 268, 287, 42, 14, '#FFF9E7', '#EFE3C6', 1);
    text(fitText('♡ 好想遇见「' + capById(inc.wcap).name + '」', 258, 11.5), 187, 289, 11.5, C.ink, 'center', 'bold');
    text(inc.lent ? '你已经把好运借给 TA 啦' : '借一点好运给 TA，让 TA 更容易抽到它', 187, 324, 9.5, inc.lent ? '#597A5C' : C.ink2, 'center');
    drawButton(44, 344, 138, 36, inc.lent ? '✓ 已借出好运' : '✦ 借 TA 好运', inc.lent ? '#E2F0DC' : C.pink, inc.lent ? '#597A5C' : '#FFFFFF', 11.5, function () { lendLuck(); });
    drawButton(194, 344, 137, 36, '收下啦', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
  } else if (inc.kind === 'luckBack') {
    drawOverlayTitle('朋友借你好运啦', cap.name + ' 的主人在为你加油', 180);
    drawMushroom(187, 232, 0.44, cap, t, { mood: 'happy' });
    fillRR(44, 268, 287, 42, 14, '#FFF9E7', '#EFE3C6', 1);
    text(fitText('✦ 愿「' + capById(inc.wcap).name + '」早日来到你菇窝', 258, 11.5), 187, 289, 11.5, C.ink, 'center', 'bold');
    text(inc.isNew ? '好运值 +1 · 当前好运 ' + inc.luck : '这份好运之前已经收过啦', 187, 324, 9.5, inc.isNew ? '#B88A38' : C.ink2, 'center');
    drawButton(44, 344, 138, 36, '✦ 去许个愿', '#EAF1E5', '#597A5C', 12, function () { closeOtherPanels(); openLuckyPanel(); });
    drawButton(194, 344, 137, 36, '收下啦', C.pink, '#FFFFFF', 12, function () { closeOtherPanels(); });
  } else if (inc.kind === 'compatQuizResult') {
    drawOverlayTitle('默契问答结果来啦', cap.name + ' 的主人猜完了', 180);
    drawMushroom(187, 228, 0.4, cap, t, { mood: 'happy' });
    fillRR(44, 260, 287, 50, 14, '#FFF9E7', '#EFE3C6', 1);
    text(inc.pct + '%', 187, 286, 22, C.pink, 'center', 'bold');
    text(inc.pct >= 80 ? '好默契呀！几乎每一题都猜中了' : (inc.pct >= 60 ? '挺有默契的，再多聊几句吧' : '还有一点点距离，慢慢熟悉吧'), 187, 326, 10, C.ink2, 'center');
    drawButton(44, 342, 138, 36, '✦ 也发一组', C.pink, '#FFFFFF', 12, function () { closeOtherPanels(); openCompatQuiz(); });
    drawButton(194, 342, 137, 36, '收下啦', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
  } else if (inc.kind === 'comicNext') {
    drawOverlayTitle('小剧场接龙来啦', cap.name + ' 的主人接了下一格', 180);
    drawMushroom(187, 228, 0.42, cap, t, { mood: 'happy' });
    fillRR(44, 262, 287, 46, 14, '#FFF9E7', '#EFE3C6', 1);
    drawTextLines(inc.line || '小菇又遇见了一件新鲜事', 187, 285, 260, 11, C.ink, 15, 'center', 'bold');
    text(inc.isNew ? '已收进今天的小剧场' : '这一格之前已经收过啦', 187, 324, 9.5, inc.isNew ? '#597A5C' : C.ink2, 'center');
    drawButton(44, 344, 138, 36, '✦ 看四格小剧场', '#EAF1E5', '#597A5C', 11.5, function () { closeOtherPanels(); openComicPanel(); });
    drawButton(194, 344, 137, 36, '收下啦', C.pink, '#FFFFFF', 12, function () { closeOtherPanels(); });
  } else if (inc.kind === 'night') {
    drawOverlayTitle('朋友寄来一张晚安卡', cap.name + ' 的主人想对你说', 180);
    drawMushroom(187, 226, 0.44, cap, t, { mood: 'sleepy' });
    fillRR(44, 262, 287, 52, 14, '#F3F0FA', '#DDD7EE', 1);
    drawTextLines(inc.msg || '晚安呀', 187, 288, 260, 11.5, '#5E567F', 15, 'center', 'bold');
    text(inc.replied ? '你已经回过早安回信啦' : '回一张早安回信，明天早上送到 TA 手里', 187, 330, 9.5, inc.replied ? '#597A5C' : C.ink2, 'center');
    drawButton(44, 348, 138, 36, inc.replied ? '✓ 已回信' : '✦ 回早安信', inc.replied ? '#E2F0DC' : C.pink, inc.replied ? '#597A5C' : '#FFFFFF', 11.5, function () { replyNightCard(); });
    drawButton(194, 348, 137, 36, '收下啦', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
  } else if (inc.kind === 'morning') {
    drawOverlayTitle('朋友的早安回信', cap.name + ' 的主人回你啦', 180);
    drawMushroom(187, 226, 0.44, cap, t, { mood: 'happy' });
    fillRR(44, 262, 287, 46, 14, '#FFF9E7', '#EFE3C6', 1);
    drawTextLines(inc.msg || '早安，新的一天慢慢来', 187, 285, 260, 11.5, C.ink, 15, 'center', 'bold');
    text(inc.isNew ? (inc.day > todayKey() ? '明天早上再来看看这封信吧' : '早安回信已送达') : '这封回信之前已经收过啦', 187, 324, 9.5, inc.isNew ? '#8A6A3C' : C.ink2, 'center');
    drawButton(44, 344, 138, 36, '✦ 也寄张晚安卡', '#EAF1E5', '#597A5C', 11.5, function () { closeOtherPanels(); openNightPanel(); });
    drawButton(194, 344, 137, 36, '收下啦', C.pink, '#FFFFFF', 12, function () { closeOtherPanels(); });
  } else if (inc.kind === 'sunsetJoin') {
    drawOverlayTitle('朋友陪你看日落啦', cap.name + ' 的主人坐在你旁边', 180);
    drawScene(60, 186, 255, 96, 'sunset', t);
    drawMushroom(130, 254, 0.36, capById(state.active || 'blue'), t, { mood: 'happy' });
    drawMushroom(244, 254, 0.36, cap, t, { mood: 'happy' });
    fillRR(44, 292, 287, 36, 12, '#FFF3DC', '#F0DFC0', 1);
    text(inc.isNew ? '两个人看了同一片橘子色的天 · +2 菇币' : '这次日落之前已经收过啦', 187, 310, 10, inc.isNew ? '#8A6A3C' : C.ink2, 'center', 'bold');
    drawButton(44, 340, 138, 36, '✦ 也邀请朋友', C.pink, '#FFFFFF', 12, function () { closeOtherPanels(); openSunsetPanel(); });
    drawButton(194, 340, 137, 36, '收下啦', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
  } else if (inc.kind === 'raiseCare') {
    drawOverlayTitle('朋友也照顾了小菇', cap.name + ' 的主人今天', 180);
    var rcap = capById(inc.rc);
    var rStage = raiseStageIdx(inc.total || 0);
    drawMushroom(187, 228, 0.46, rcap, t, wearOpts({ prop: 'sprout', bloom: rStage >= 3, mood: 'happy' }));
    fillRR(44, 264, 287, 42, 14, '#FBF4E8', '#EADCC8', 1);
    drawTextLines('你们合养的「' + rcap.name + '」成长值 ' + (inc.total || 0) + ' · ' + RAISE_STAGES[rStage].name, 187, 285, 260, 10.5, C.ink, 14, 'center', 'bold');
    text(inc.bloomed ? '已经开花啦，真了不起' : '再一起照顾几天，它就会长大', 187, 324, 9.5, inc.bloomed ? '#B88A38' : C.ink2, 'center');
    drawButton(44, 344, 138, 36, '✦ 去看看它', '#EAF1E5', '#597A5C', 12, function () { closeOtherPanels(); openRaisePanel(); });
    drawButton(194, 344, 137, 36, '收下啦', C.pink, '#FFFFFF', 12, function () { closeOtherPanels(); });
  } else if (inc.kind === 'capsuleOpen') {
    drawOverlayTitle('朋友拆开了一封慢递信', cap.name + ' 的主人 · 写给 ' + String(inc.open || '').slice(5).replace('-', '/'), 180);
    drawMushroom(187, 228, 0.44, cap, t, { mood: 'happy', prop: 'mail' });
    fillRR(44, 262, 287, 52, 14, '#FFF9E7', '#EFE3C6', 1);
    drawTextLines(inc.msg || '写给未来的自己', 187, 288, 260, 11, C.ink, 15, 'center', 'bold');
    drawButton(44, 344, 138, 36, '✦ 也写一封', '#EAF1E5', '#597A5C', 12, function () { closeOtherPanels(); openCapsuleCompose(); });
    drawButton(194, 344, 137, 36, '收下啦', C.pink, '#FFFFFF', 12, function () { closeOtherPanels(); });
  } else if (inc.kind === 'nestDone') {
    var dnCap = capById(inc.cap);
    var dnInfo = decoById(inc.did) || decoById('rug');
    var dnName = dnInfo ? dnInfo.name : '小地毯';
    if (inc.fail) {
      drawOverlayTitle('心意没收到', '这张布置卡不是今天寄出的', 180);
      drawMushroom(187, 234, 0.44, dnCap, t, { mood: 'calm' });
      fillRR(44, 268, 287, 40, 12, '#FBF4E8', '#EADCC8', 1);
      text(fitText('让朋友重新寄一张今天的布置卡吧', 260, 10.5), 187, 290, 10.5, C.ink, 'center', 'bold');
    } else if (inc.full) {
      drawOverlayTitle('菇窝摆满啦', dnCap.name + ' 的主人想先收起一件再收', 180);
      drawMushroom(187, 232, 0.42, dnCap, t, { mood: 'curious' });
      fillRR(44, 268, 287, 40, 12, '#FFF3DC', '#F0DFC0', 1);
      text(fitText('菇窝已摆 ' + DECO_MAX + ' 件 · 去杂货铺收起一件就能收 ' + dnName, 260, 10), 187, 290, 10, '#8A6A3C', 'center', 'bold');
      drawButton(44, 344, 138, 36, '✦ 去杂货铺', '#EAF1E5', '#597A5C', 11.5, function () { closeOtherPanels(); openShopPanel(); });
      drawButton(194, 344, 137, 36, '收下啦', C.pink, '#FFFFFF', 12, function () { closeOtherPanels(); });
    } else {
      drawOverlayTitle(inc.isNew ? (inc.by + ' 给菇窝添了心意') : '心意又来啦', '朋友送来一件「' + dnName + '」', 180);
      drawMushroom(187, 232, 0.42, dnCap, t, { mood: 'happy' });
      fillRR(44, 268, 287, 40, 12, '#FFF3DC', '#F0DFC0', 1);
      text(fitText((inc.isNew ? '♥ ' + inc.by + ' 的心意已摆进菇窝' : '这份心意之前已经收过啦'), 260, 10.5), 187, 290, 10.5, inc.isNew ? '#B06D5F' : C.ink2, 'center', 'bold');
      drawButton(44, 344, 138, 36, '✦ 也请 TA 帮我', '#EAF1E5', '#597A5C', 11.5, function () { closeOtherPanels(); openShopPanel(); });
      drawButton(194, 344, 137, 36, '收下啦', C.pink, '#FFFFFF', 12, function () { closeOtherPanels(); });
    }
  } else if (inc.kind === 'nyWish') {
    drawOverlayTitle('一个新年愿望瓶', cap.name + ' 的主人装好了愿望', 180);
    drawScene(60, 186, 255, 96, 'seaside', t);
    drawMushroom(187, 254, 0.36, cap, t, { mood: 'happy', prop: 'note' });
    fillRR(44, 262, 287, 44, 12, '#F3F0FA', '#DDD7EE', 1);
    text(fitText('「' + (inc.msg || '新年慢慢来') + '」', 255, 11), 187, 284, 11, '#5E567F', 'center', 'bold');
    text(inc.picked ? '你已经帮 TA 捞过这个愿望啦' : '点「捞一捞」把一句新年祝福寄回去', 187, 322, 9.5, inc.picked ? '#597A5C' : C.ink2, 'center');
    drawButton(44, 340, 138, 36, inc.picked ? '✓ 已捞到' : '✦ 捞一捞', inc.picked ? '#E2F0DC' : C.pink, inc.picked ? '#597A5C' : '#FFFFFF', 11.5, function () { pickNyBottle(); });
    drawButton(194, 340, 137, 36, '收下啦', '#EFE4D6', C.ink, 12, function () { closeOtherPanels(); });
  } else if (inc.kind === 'nyBless') {
    drawOverlayTitle('新年祝福来啦', cap.name + ' 的主人帮你捞到了愿望', 180);
    drawMushroom(187, 228, 0.44, cap, t, wearOpts({ mood: 'happy', prop: 'star' }));
    fillRR(44, 262, 287, 46, 14, '#FFF9E7', '#EFE3C6', 1);
    drawTextLines(inc.msg || '新的一年也会慢慢好起来的', 187, 285, 260, 11, C.ink, 15, 'center', 'bold');
    text(inc.isNew ? '你的新年愿望又多了一份祝福' : '这份祝福之前已经收过啦', 187, 324, 9.5, inc.isNew ? '#B88A38' : C.ink2, 'center');
    drawButton(44, 344, 138, 36, '✦ 我也许一个', '#EAF1E5', '#597A5C', 12, function () { closeOtherPanels(); openNyWishPanel(); });
    drawButton(194, 344, 137, 36, '收下啦', C.pink, '#FFFFFF', 12, function () { closeOtherPanels(); });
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
  else if (ui.panel === 'challenge') drawChallengePanel(t);
  else if (ui.panel === 'lucky') drawLuckyPanel(t);
  else if (ui.panel === 'compatQuiz') drawCompatQuizPanel(t);
  else if (ui.panel === 'comic') drawComicPanel(t);
  else if (ui.panel === 'titles') drawTitlesPanel(t);
  else if (ui.panel === 'sign') drawSignPanel(t);
  else if (ui.panel === 'mates') drawMatesPanel(t);
  else if (ui.panel === 'night') drawNightPanel(t);
  else if (ui.panel === 'sunset') drawSunsetPanel(t);
  else if (ui.panel === 'raise') drawRaisePanel(t);
  else if (ui.panel === 'capsule') drawCapsulePanel(t);
  else if (ui.panel === 'capsuleCompose') drawCapsuleComposePanel(t);
  else if (ui.panel === 'shop') drawShopPanel(t);
  else if (ui.panel === 'nest') drawNestPanel(t);
  else if (ui.panel === 'nyCountdown') drawNyCountdownPanel(t);
  else if (ui.panel === 'nyWish') drawNyWishPanel(t);
  else if (ui.panel === 'qrcard') drawQrCardPanel(t);
  else if (ui.panel === 'diary') drawDiaryPanel(t);
  else if (ui.panel === 'missed') drawMissedPanel(t);
  else if (ui.panel === 'settings') drawSettingsPanel(t);
  else if (ui.panel === 'wardrobe') drawWardrobePanel(t);
  else if (ui.panel === 'redeem') drawRedeemPanel(t);
  else if (ui.panel === 'awaitNote') drawAwaitNotePanel(t);
  else if (ui.panel === 'weatherBook') drawWeatherBookPanel(t);
  else if (ui.panel === 'lastYear') drawLastYearPanel(t);
  else if (ui.panel === 'lifeBook') drawLifeBookPanel(t);
  else if (ui.panel === 'timeline') drawTimelinePanel(t);
  else if (ui.panel === 'growthBook') drawGrowthBookPanel(t);
  else if (ui.panel === 'energy') drawEnergyPanel(t);
  else if (ui.panel === 'zen') drawZenPanel(t);
  else if (ui.panel === 'followUp') drawFollowUpPanel(t);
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
  if (ui.petGlow > 0) ui.petGlow = Math.max(0, ui.petGlow - dt);
  if (ui.hugGlow > 0) ui.hugGlow = Math.max(0, ui.hugGlow - dt);
  if (ui.touchFx) {
    ui.touchFx.t -= dt;
    if (ui.touchFx.t <= 0) ui.touchFx = null;
  }
  // 隐藏彩蛋瞬时反馈（round 25）：独立衰减块，不并进 touchFx；到 0 清空，复用单对象。
  if (ui.easterFx) {
    ui.easterFx.t -= dt;
    if (ui.easterFx.t <= 0) ui.easterFx = null;
  }
  if (ui.liftDrop) {
    ui.liftDrop.t += dt;
    if (ui.liftDrop.t > 0.32) ui.liftDrop = null;
  }
  // 当下情绪气泡生命衰减（round 24）：独立新衰减块，按 dt 递减到 0 清空（照 touchFx 衰减模式）
  if (ui.moodBubble) {
    ui.moodBubble.t -= dt;
    if (ui.moodBubble.t <= 0) ui.moodBubble = null;
  }
  // 夜梦泡生命衰减（round 49）：独立衰减块，不并进 moodBubble/easterFx/touchFx；到 0 清空。
  if (ui.dreamBubble) {
    ui.dreamBubble.t -= dt;
    if (ui.dreamBubble.t <= 0) ui.dreamBubble = null;
  }
  // 主动凑近余韵（round 44）：独立衰减块，不并进 touchFx/easterFx 既有块；到 0 清空。
  if (ui.comingOver) {
    ui.comingOver.t -= dt;
    if (ui.comingOver.t <= 0) ui.comingOver = null;
  }

  if (ui.boxPhase === 'shake') {
    ui.boxTimer -= dt;
    if (ui.boxTimer <= 0) {
      ui.boxPhase = 'reveal';
      playSfx('reveal');
      buzz('heavy');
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
      var aiOn = !!AI_API_BASE && !!WX.request;
      // 收集本帧要回信的便签（倒序，与原逻辑一致：旧信和待回的信一起补）
      var pendingNotes = [];
      for (var ni = state.notes.length - 1; ni >= 0; ni--) {
        var note = state.notes[ni];
        if (!note || note.reply) continue;
        if (note.day && note.day !== todayStr && (!ui.pendingReplyId || note.id !== ui.pendingReplyId)) continue;
        pendingNotes.push(note);
      }
      // AI 关闭：与历史版本逐字节等价 —— 同步赋本地回信、repliedNote 取第一条、原时序。
      if (!aiOn) {
        for (var pj = 0; pj < pendingNotes.length; pj++) {
          pendingNotes[pj].reply = replyFor(pendingNotes[pj].text);
        }
        if (pendingNotes.length) repliedNote = pendingNotes[0];
      } else {
        // AI 开启：每条独立异步请求，不立刻赋本地回信；aiPend 标记由 dailyRefresh 兜底。
        // 第一条同步标记 repliedNote（保持与原 pushMoment/burst 的时序语义一致），
        // AI 到达后在其回调里补 note.reply + save + pushMoment。
        for (var pa = 0; pa < pendingNotes.length; pa++) {
          (function (anote) {
            anote.aiPend = true;
            if (!repliedNote) repliedNote = anote;
            askAI('note', anote.text, function (ai) {
              anote.aiPend = false;
              anote.reply = ai || replyFor(anote.text);
              save();
              burst(187, H - navH - 140, '#E8B75B', 8);
              if (tipOnce('noteShare') && (!anote.day || anote.day === todayStr)) {
                pushMoment('收到小菇的回信啦', '「' + anote.reply + '」', state.active || 'blue', 'note', {});
              }
            });
          })(pendingNotes[pa]);
        }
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
  // 多轮碎聊（round 52）：追问 2 秒延迟回写 —— 独立块（不并进 pendingReply），到 0 触发。
  // AI 关闭：同步 followUpReplyFor 写回 entry.a + save/burst/pushMoment（tipOnce 去重）。
  // AI 开启：askAI('note', q, cb) 异步取回，失败/超时 cb(null) 回落本地；entry.a 写回后清 pendingFollowUp。
  if (ui.pendingFollowUp) {
    ui.pendingFollowUp.t -= dt;
    if (ui.pendingFollowUp.t <= 0) {
      var _fu = ui.pendingFollowUp;
      ui.pendingFollowUp = null;
      var _fuNote = noteById(_fu.noteId);
      if (_fuNote && Array.isArray(_fuNote.thread) && _fuNote.thread[_fu.idx]) {
        var _fuEntry = _fuNote.thread[_fu.idx];
        var _fuAiOn = !!AI_API_BASE && !!WX.request;
        var _fuFinish = function (ai) {
          _fuEntry.a = ai || followUpReplyFor(_fuNote, _fuEntry.q);
          save();
          burst(187, H - navH - 140, '#E8B75B', 8);
          if (tipOnce('followupShare:' + _fuNote.id + '|' + _fu.idx)) {
            pushMoment('小菇接着说', '「' + _fuEntry.a + '」', state.active || 'blue', 'note', {});
          }
        };
        if (!_fuAiOn) _fuFinish(null);
        else askAI('note', _fuEntry.q, _fuFinish);
      }
    }
  }
  // 触发式分享提示：里程碑 / 节气 / 纪念日等排队弹出一张小卡片
  if (!ui.panel && !ui.poster && !ui.milestone && milestoneQueue.length && ui.boxPhase !== 'shake') {
    ui.milestone = milestoneQueue.shift();
    ui.panel = 'milestone';
    playSfx('milestone');
    buzz('medium');
  }

  // 绘制段整体抗断：单帧出错不杀死循环（scheduleFrame 保证下一帧照常）。catch 用
  // console.error 保留（screens 套件靠它计数真错误），toast 只提示一次。
  try {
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
  } catch (e) {
    console.error(e);
    hotspots = [];
    if (!frameErrTold) {
      frameErrTold = true;
      showToast('画笔打了个小趔趄，继续慢慢画');
    }
  }
  // 低打扰温柔提醒（round 36）：独立新块，在绘制 try/catch 之后、scheduleFrame 之前。
  // 由 frame 的 anim.t 驱动（不另起定时器），每日统计的增量算「这一段坐姿」的互动量，
  // 静置 5 分钟（SESS_IDLE_RESET）视为换了一段、计数重来；到阈值只轻劝一次（sessBreakTold 门）。
  // 纯运行态不进存档；台词语气温柔、当天确定（hashStr('break|'+todayKey())），不弹层不红点。
  try {
    var _sessTd = todayKey();
    var _sessD = state.dailyStats && state.dailyStats[_sessTd];
    var _sessTot = 0;
    if (_sessD) {
      _sessTot = (_sessD.pets || 0) + (_sessD.notes || 0) + (_sessD.photos || 0)
        + (_sessD.draws || 0) + (_sessD.answers || 0) + (_sessD.letters || 0)
        + (_sessD.moments || 0);
    }
    if (_sessDay !== _sessTd) {
      // 跨天（含首次）：换了一天就是新的一段坐姿——清掉昨天的累计/已劝标记，
      // sessLastTotals 置 null 让下面的初始化把今天的当前总和记为基线（避免拿昨天的旧值比较）。
      _sessDay = _sessTd;
      ui.sessActs = 0;
      ui.sessBreakTold = false;
      ui.sessLastTotals = null;
      ui.sessLastActive = anim.t;
    }
    if (ui.sessLastTotals === null) {
      ui.sessLastTotals = _sessTot;
    } else if (_sessTot > ui.sessLastTotals) {
      ui.sessActs += _sessTot - ui.sessLastTotals;
      ui.sessLastActive = anim.t;
      ui.sessLastTotals = _sessTot;
    } else if (anim.t - ui.sessLastActive > SESS_IDLE_RESET) {
      ui.sessActs = 0;
      ui.sessBreakTold = false;
      ui.sessLastActive = anim.t;
    }
    if (ui.sessActs >= SESS_BREAK_THRESHOLD && !ui.sessBreakTold) {
      showToast(BREAK_LINES[hashStr('break|' + _sessTd) % BREAK_LINES.length]);
      ui.sessBreakTold = true;
      playSfx('tap');
      buzz('light');
    }
  } catch (e2) { /* 低打扰：任何意外都静默，不影响主循环 */ }
  scheduleFrame(frame);
}
var frameErrTold = false;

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
var touchLastX = 0;
var touchStartX = 0;
var touchStartHot = null;
var touchHoldTimer = null;
var dragged = false;
// 首页小菇热点识别：摸菇 handler 形参个数为 0（普通 tap），且坐标在场景卡内
function isPetHot(h) { return !!(h && h.isPet); }
WX.onTouchStart(function (e) {
  if (e.touches && e.touches.length) {
    touchStartX = e.touches[0].clientX / K;
    touchStartY = e.touches[0].clientY / K;
    touchLastY = touchStartY;
    touchLastX = touchStartX;
    var h = hit(e.touches[0].clientX / K, touchStartY - TOP);
    touchStartHot = h;
  }
  dragged = false;
  // 长按抱抱：起始点落在小菇热点上才起计时
  if (touchHoldTimer) { clearTimeout(touchHoldTimer); touchHoldTimer = null; }
  if (isPetHot(touchStartHot)) {
    ui.holding = false;
    touchHoldTimer = setTimeout(function () {
      if (!dragged) ui.holding = true;
    }, 400);
  }
});
WX.onTouchMove(function (e) {
  if (e.touches && e.touches.length) {
    var curX = e.touches[0].clientX / K;
    var curY = e.touches[0].clientY / K;
    if (Math.abs(curY - touchStartY) > 12 || Math.abs(curX - touchStartX) > 12) {
      if (!dragged) {
        // 第一次越过阈值：若起始是小菇热点，切到拎起态
        if (isPetHot(touchStartHot) && ui.tab === 'home') {
          ui.lifted = true;
          ui.liftX = touchStartX;
          ui.liftY = touchStartY - TOP;
          ui.holding = false;
        }
      }
      dragged = true;
      if (touchHoldTimer) { clearTimeout(touchHoldTimer); touchHoldTimer = null; }
    }
    // 拎起期间：蘑菇跟手
    if (ui.lifted) {
      ui.liftX = curX;
      ui.liftY = curY - TOP;
    }
    // 拖动回调接收本次移动增量（累计位移会让滚动多走好几倍）
    var stepY = curY - touchLastY;
    var stepX = curX - touchLastX;
    touchLastY = curY;
    touchLastX = curX;
    var h = hit(curX, curY - TOP);
    if (h && h.fn.length >= 5) h.fn(0, 0, 0, 0, stepY, stepX);
  }
});
WX.onTouchEnd(function (e) {
  if (touchHoldTimer) { clearTimeout(touchHoldTimer); touchHoldTimer = null; }
  // 家具拖拽松手：moveDeco 在拖拽期间只改内存字段（persist=false），这里统一落盘一次
  if (ui.decoDragDirty) { ui.decoDragDirty = false; save(); }
  // 拎起落地：优先处理
  if (ui.lifted) { dropMushroom(); return; }
  if (dragged) return;
  // 长按抱抱
  if (ui.holding) { ui.holding = false; doHug(); return; }
  var pt = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]);
  if (!pt) return;
  var tapX = pt.clientX / K, tapY = pt.clientY / K - TOP;
  var h = hit(tapX, tapY);
  if (h && h.fn.length < 5) {
    // 部位级触摸（round 23）：tap 落点记到命中的热点对象上，handler 内部自行读取分区。
    // fn 声明不带参（fn.length 语义、手势路由全部不变），仅透传一条软信息。
    h.lastTap = { x: tapX, y: tapY };
    h.fn();
    h.lastTap = null;
    // 隐藏彩蛋（round 25）：连续点 N 下 →「翻身」。模块级计数器（不进存档），
    // 只在 home tab 且命中的是摸菇热点时累计（h.isPet 由 petHot 标记，收益仍由 petHot 管，恒不加钱）。
    if (ui.tab === 'home' && isPetHot(h)) {
      if (petTapRun > 0 && anim.t - petTapRunT > PET_TAP_RUN_RESET) petTapRun = 0;
      petTapRun++;
      petTapRunT = anim.t;
      if (petTapRun >= PET_TAP_EGG) {
        petTapRun = 0;
        triggerEaster('roll', tapX, tapY);
      }
    }
  }
});
// 隐藏彩蛋触发（round 25）：置 ui.easterFx + 台词（EASTER_LINES 按 hashStr 确定性取）
// + 爱心粒子 + 音效 + 轻震。不额外加 coins/petCount（收益恒等，petHot/dropMushroom 各管各的）。
var petTapRun = 0, petTapRunT = -99;
function triggerEaster(pose, x, y) {
  ui.easterFx = { pose: pose, t: pose === 'hide' ? 1.4 : 1.2 };
  var td = todayKey();
  var line = EASTER_LINES[hashStr('easter|' + td + '|' + pose + '|' + (state.petCount || 0)) % EASTER_LINES.length];
  showToast('✦ ' + line);
  var cap = capById(state.active || 'blue');
  burst(x, y, cap.hat, 14);
  burst(x, y, '#F0A6BE', 8);
  playSfx('milestone');
  buzz('light');
}

var handledQueryKey = '';
function handledKeyFor(q) {
  return [q.scene || '', q.d || '', q.gid || '', q.cap || '', q.with || '', q.pct || '', q.a || '', q.lines || '', q.qi || '', q.msg || '', q.e || '', q.n || '', q.k || '', q.md || '', q.lid || '', q.wish || '', q.want || '', q.host || '', q.acts || '', q.xid || '', q.goal || '', q.wk || '', q.mine || '', q.id || '', q.wid || '', q.rc || '', q.rid || '', q.ans || '', q.wcap || '', q.ch || '', q.open || '', q.ev || '', q.line || '', q.next || '', q.act || '', q.m || '', q.qid || '', q.u || '', q.nm || '', q.ny || '', q.did || '', q.dc || '', q.ly || '', q.bless || ''].join('|');
}
function friendSceneHint(scene, capId, q) {
  var cap = capById(gapCapFallback(capId));
  var tm = termFor();
  if (scene === 'milestone') return { kind: 'note', cap: cap.id, title: '朋友和 ' + cap.name + ' 的慢日子又长大了一点\n去陪陪你的小菇吧' };
  if (scene === 'bond') return { kind: 'note', cap: cap.id, title: '朋友和 ' + cap.name + ' 更亲近啦\n你也去摸摸自己的小菇吧' };
  if (scene === 'note') return { kind: 'note', cap: cap.id, title: '朋友的 ' + cap.name + ' 给便签回信啦\n写一张便签，听听你的小菇说什么' };
  if (scene === 'report') return { kind: 'note', cap: cap.id, title: '朋友分享了这周的慢日子周报\n你的本周周报在“晒一晒”里' };
  if (scene === 'thanks') return { kind: 'note', cap: cap.id, title: '朋友收到了你的小菇，给你回了一张感谢卡\n今天也被温柔到了' };
  if (scene === 'sticker' || scene === 'postcard') return { kind: 'note', cap: cap.id, title: '朋友寄来了一张 ' + cap.name + ' 的卡片\n也做一张送给朋友吧' };
  if (scene === 'term') return { kind: 'note', cap: cap.id, title: tm ? tm.name + ' · ' + tm.line : '今天是个特别的日子' };
  if (scene === 'month') return { kind: 'note', cap: cap.id, title: '朋友分享了月度慢日子手账\n你的手账在「周报 / 晒一晒」里' };
  if (scene === 'year') return { kind: 'note', cap: cap.id, title: '朋友分享了 ' + (new Date().getFullYear()) + ' 年慢日子报告\n你的年度报告在「周报 / 晒一晒」里' };
  if (scene === 'sign') {
    var sgd2 = signById(qVal(q, 'sg'));
    var sgs = sgd2 ? sgd2 : signOf();
    return { kind: 'note', cap: cap.id, title: '朋友抽到「' + sgs.t + '」\n' + sgs.n + '\n你的今日一签在首页右下角' };
  }
  if (scene === 'nyCountdown') {
    var nycd2 = nyCountdownOf(qVal(q, 'ny')) || nyCountdown();
    return { kind: 'note', cap: cap.id, title: nycd2 ? ('朋友寄来一张跨年卡\n' + nycd2.name + ' · ' + nycd2.line) : '朋友寄来一张跨年卡' };
  }
  if (scene === 'nyBless') {
    var nybm = cleanText(qVal(q, 'msg'), 24) || pickOne(NY_BLESS_LINES);
    return { kind: 'note', cap: cap.id, title: '朋友捞到你的新年愿望啦\n「' + nybm + '」' };
  }
  if (scene === 'diary') {
    var dly = diaryLatest();
    return { kind: 'note', cap: cap.id, title: '朋友分享了 ' + cap.name + ' 今天的日记\n「' + dly.title + '」· 在首页「✎ 它的日记」看看你的' };
  }
  if (scene === 'calm') {
    var clm = CALM_LINES[hashStr('calm|' + todayKey() + '|' + cap.id) % CALM_LINES.length];
    return { kind: 'note', cap: cap.id, title: '朋友送来一刻安静时光\n「' + clm + '」' };
  }
  if (scene === 'life') {
    return { kind: 'note', cap: cap.id, title: '朋友翻出了 TA 和小菇的日子册\n去「它的日记」翻翻你们的' };
  }
  if (scene === 'missed') {
    return { kind: 'note', cap: cap.id, title: '朋友的 ' + cap.name + ' 在 TA 不在的 ' + (qVal(q, 'n') || '几') + ' 天里，也有好好过日子\n去首页陪陪你的小菇吧' };
  }
  if (scene === 'await') {
    return { kind: 'note', cap: cap.id, title: '朋友的 ' + cap.name + ' 在 TA 离开的 ' + (qVal(q, 'n') || '几') + ' 天里，一直在等 TA 回来\n回家看看你门口的小纸条吧' };
  }
  if (scene === 'dawn') {
    return { kind: 'note', cap: cap.id, title: '朋友收到了一封早安胶囊\n今天也慢慢醒来吧' };
  }
  if (scene === 'weather') {
    var wRecv = weatherById(qVal(q, 'k')) || todayWeather();
    return { kind: 'note', cap: cap.id, title: '朋友晒了 TA 和小菇遇过的天气\n你今天也是 ' + wRecv.name + ' 呢' };
  }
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
  // 菇友档案：每个进来的分享都为发送方建一条档案
  var fuid = qVal(q, 'u');
  var fname = qVal(q, 'nm');
  if (fuid) touchMate(fuid, fname, capId, scene);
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
  } else if (scene === 'raise') {
    receiveRaiseInvite(q);
  } else if (scene === 'raiseJoin') {
    receiveRaiseJoin(q);
  } else if (scene === 'raiseCare') {
    receiveRaiseCare(q);
  } else if (scene === 'capsule') {
    receiveCapsule(q);
  } else if (scene === 'capsuleOpen') {
    receiveCapsuleOpen(q);
  } else if (scene === 'challenge') {
    receiveChallenge(q);
  } else if (scene === 'lucky') {
    receiveLucky(q);
  } else if (scene === 'luckBack') {
    receiveLuckBack(q);
  } else if (scene === 'compatQuiz') {
    receiveCompatQuiz(q);
  } else if (scene === 'compatQuizResult') {
    receiveCompatQuizResult(q);
  } else if (scene === 'comic') {
    receiveComic(q);
  } else if (scene === 'comicNext') {
    receiveComicNext(q);
  } else if (scene === 'night') {
    receiveNightCard(q);
  } else if (scene === 'dawn') {
    // 晨睡仪式（round 54）：收到朋友的早安胶囊 → 落一张 incoming note 卡（纯展示，不发回）
    ui.tab = 'home';
    ui.incoming = friendSceneHint('dawn', capId, q);
    ui.panel = 'incoming';
  } else if (scene === 'morning') {
    receiveMorning(q);
  } else if (scene === 'sunset') {
    receiveSunset(q);
  } else if (scene === 'sunsetJoin') {
    receiveSunsetJoin(q);
  } else if (scene === 'nestInvite') {
    openNestPanel(q);
  } else if (scene === 'nestDone') {
    receiveNestGift(q);
  } else if (scene === 'nyWish') {
    receiveNyWish(q);
  } else if (scene === 'nyBless') {
    receiveNyBless(q);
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
    var hint = friendSceneHint(scene, capId, q);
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

