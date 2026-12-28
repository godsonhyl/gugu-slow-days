// src/data.js —— 纯数据表（从 game.js 迁出，game.js 顶部 require 引入）
// 约束：这个文件里只允许字面量表（数组/对象/字符串/数字），
// 不允许函数表达式、不允许引用 state/ctx/WX 等运行时（WARDROBE / HOLIDAY_DECOR
// 因含 function 字段仍留在 game.js）。修改表内容时同步更新 tests 里对表条数的断言。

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

// 发呆底色：按时段 slot 的 mKey 取一抹沉静色（写死表，确定不移）
var ZEN_BG = {
  sleepy:   'rgba(90,110,140,0.5)',
  calm:     'rgba(120,140,150,0.45)',
  curious:  'rgba(150,160,130,0.4)',
  happy:    'rgba(140,120,110,0.4)',
  excited:  'rgba(140,120,110,0.4)'
};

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

// 实体菇菇卡奖励表：GUGUC-XXXXXXXX-A-YY 卡密类型 → 奖励
var CARD_REWARDS = {
  A: { name: '金丝眼镜', grant: 'extra-goldGlasses' },
  B: { name: '绒绒围巾', grant: 'scarf-velvet' },
  C: { name: '66 菇币',   coins: 66 },
  D: { name: '小惊喜',    coins: 23, luck: 1 }
};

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

// ---------- 菇友纪念卡 ----------
// 与同一位菇友互动满 N 次点亮一枚搭子徽章（按 acts 累计）
var MATE_BADGES = [
  { need: 3,  name: '点头之交', line: '每一面都是慢慢熟悉的开始' },
  { need: 10, name: '熟面孔',   line: '分享一来一回，就成了老朋友' },
  { need: 30, name: '老搭档',   line: '慢日子里一直有 TA 的一份' },
  { need: 60, name: '灵魂搭子', line: '两个人把日子过成了同一首慢歌' }
];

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

// ---------- 窗台小花园（round 45）----------
// 最多 2 只小陶盆摆在场景卡右下角窗台边，慢慢长（0 冒芽 → 2 长叶 → 4 花苞 → ≥5 开花）。
// 开花那天弹一张 milestone 卡（tipOnce 去重）；蔫了只换灰调样子，绝不扣状态、绝无倒计时。
var GARDEN_FLOWERS = [
  { k: 'pansy',   name: '三色堇', col: '#B98AC9', line: '三种颜色开在一只小盆里，漂亮吧' },
  { k: 'bell',    name: '风铃草', col: '#8FB6DE', line: '风一过，它就轻轻点了一下头' },
  { k: 'daisy',   name: '小雏菊', col: '#F6D98B', line: '最普通也最亮的一小朵，送你' }
];

var GARDEN_STAGES = ['冒芽了', '长出叶子', '结了花苞', '开花啦'];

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

// 二维码内的紧凑分享口令：GUGU1:scene=...&cap=...&d=...（总量控制在 96 字节内，二维码最多 version 5，保证小尺寸可扫）
var QR_FIELD_KEYS = ['gid', 'lid', 'wid', 'xid', 'rid', 'qid', 'ch', 'goal', 'wk', 'rc', 'wcap', 'want', 'with', 'host', 'id', 'md', 'ny', 'open', 'ev', 'ei', 'qi', 'e', 'pct', 'mine', 'acts', 'ans', 'days', 'm', 'act', 'a', 'next', 'line', 'lines', 'msg', 'wish', 'text', 'u', 'nm', 'did', 'dc', 'n', 'k', 'bless'];

var QR_SHORT_KEYS = { line: 1, msg: 1, text: 1, a: 1, wish: 1, lines: 1, next: 1, nm: 1, bless: 1 };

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

// 两只共处小动作（round 40 + round 48）：solo 各玩各的（原样）/ sit 并排坐 / bump 碰伞跳一跳 /
//   lean 靠一下 / sulk 背对背闹别扭 / makeup 并排坐和好（共享一颗小心心）。
// 每 2 个待机拍按 (当天, 时段, 拍/2) 确定性选一次——同天同时段同拍所有设备一致。
var BUDDY_TOGETHER = ['solo', 'sit', 'bump', 'lean', 'sulk', 'makeup'];

// 多轮碎聊（round 52）：追问口吻前缀池 ≥4 句，与 capReplyPrefix 叠加使用。
// 回信四分支（吃/雨/累/晚安）保持原句不动，只有兜底句换追问口吻。
var FOLLOWUP_PREFIX_LINES = [
  '接着说呀，',
  '嗯嗯，',
  '那个呀，',
  '我想想，'
];

// CommonJS 导出（微信小游戏/小程序均支持 require 基本子集）
module.exports = {
  C: C,
  FONT: FONT,
  CAPS: CAPS,
  CAP_TONES: CAP_TONES,
  CAP_NATURES: CAP_NATURES,
  SLOTS: SLOTS,
  SCENES: SCENES,
  PHOTO_SPOTS: PHOTO_SPOTS,
  WEATHER: WEATHER,
  WALK_SPOTS: WALK_SPOTS,
  WALK_HOLD: WALK_HOLD,
  WALK_DUR: WALK_DUR,
  WALK_HOLD_NIGHT_MULT: WALK_HOLD_NIGHT_MULT,
  WALK_WEATHER_LINES: WALK_WEATHER_LINES,
  SIT_LINES: SIT_LINES,
  TODAY_SNACKS: TODAY_SNACKS,
  NAP_LINES: NAP_LINES,
  SESS_IDLE_RESET: SESS_IDLE_RESET,
  SESS_BREAK_THRESHOLD: SESS_BREAK_THRESHOLD,
  BREAK_LINES: BREAK_LINES,
  ENCOUNTERS: ENCOUNTERS,
  ENCOUNTER_INTERVAL: ENCOUNTER_INTERVAL,
  ENCOUNTER_LIFE: ENCOUNTER_LIFE,
  ZEN_BG: ZEN_BG,
  QUICK_NOTES: QUICK_NOTES,
  REPLY_POOL: REPLY_POOL,
  WEATHER_REPLY_LINES: WEATHER_REPLY_LINES,
  YESTERDAY_REPLY_LINES: YESTERDAY_REPLY_LINES,
  LASTYEAR_LINES: LASTYEAR_LINES,
  ENERGY_REPLY_LINES: ENERGY_REPLY_LINES,
  PET_LINES: PET_LINES,
  WAIT_LINES: WAIT_LINES,
  LIFT_LINES: LIFT_LINES,
  HUG_LINES: HUG_LINES,
  TOUCH_ZONES: TOUCH_ZONES,
  STREAK_LINES: STREAK_LINES,
  EASTER_LINES: EASTER_LINES,
  PET_TAP_EGG: PET_TAP_EGG,
  PET_TAP_RUN_RESET: PET_TAP_RUN_RESET,
  CORNER_PAD: CORNER_PAD,
  CARD_REWARDS: CARD_REWARDS,
  IDLE_PERIOD: IDLE_PERIOD,
  IDLE_ACTS: IDLE_ACTS,
  IDLE_MOOD_PREF: IDLE_MOOD_PREF,
  MOOD_BUBBLE_LINES: MOOD_BUBBLE_LINES,
  MOOD_BUBBLE_RESPOND: MOOD_BUBBLE_RESPOND,
  ENERGY_BACK_LINES: ENERGY_BACK_LINES,
  BUBBLE_INTERVAL: BUBBLE_INTERVAL,
  BUBBLE_LIFE: BUBBLE_LIFE,
  DREAM_BUBBLE_LINES: DREAM_BUBBLE_LINES,
  DREAM_BUBBLE_INTERVAL: DREAM_BUBBLE_INTERVAL,
  DREAM_BUBBLE_LIFE: DREAM_BUBBLE_LIFE,
  LIFE_EVENTS: LIFE_EVENTS,
  DIARY_POOL: DIARY_POOL,
  CALM_LINES: CALM_LINES,
  BOND_LEVELS: BOND_LEVELS,
  DAILY_QUESTIONS: DAILY_QUESTIONS,
  TERMS: TERMS,
  TERM_COMPANY_LINES: TERM_COMPANY_LINES,
  HOLIDAY_LINES: HOLIDAY_LINES,
  VISIT_MSGS: VISIT_MSGS,
  STICKER_LINES: STICKER_LINES,
  RELAY_STARTERS: RELAY_STARTERS,
  LETTER_LINES: LETTER_LINES,
  TERM_WISHES: TERM_WISHES,
  MOMENT_LINES: MOMENT_LINES,
  VISIT_RETURN_LINES: VISIT_RETURN_LINES,
  GUEST_ACTS: GUEST_ACTS,
  COOP_GOALS: COOP_GOALS,
  WISH_POOL: WISH_POOL,
  RAISE_STAGES: RAISE_STAGES,
  CAPSULE_DAYS: CAPSULE_DAYS,
  CAPSULE_PRESETS: CAPSULE_PRESETS,
  CHALLENGES: CHALLENGES,
  COMPAT_QUIZ: COMPAT_QUIZ,
  NIGHT_LINES: NIGHT_LINES,
  NIGHT_REPLIES: NIGHT_REPLIES,
  DAWN_LINES: DAWN_LINES,
  DAWN_BLESSES: DAWN_BLESSES,
  NIGHT_SLOT_LINES: NIGHT_SLOT_LINES,
  TITLES: TITLES,
  COMIC_NEXT_LINES: COMIC_NEXT_LINES,
  LUCKY_SIGNS: LUCKY_SIGNS,
  MATE_BADGES: MATE_BADGES,
  DECOS: DECOS,
  DECO_MAX: DECO_MAX,
  DECO_TAP_LINES: DECO_TAP_LINES,
  DECO_WEAR_LINES: DECO_WEAR_LINES,
  DECO_FAMILIAR_LINES: DECO_FAMILIAR_LINES,
  GARDEN_FLOWERS: GARDEN_FLOWERS,
  GARDEN_STAGES: GARDEN_STAGES,
  DECO_THEMES: DECO_THEMES,
  NY_COUNTDOWN: NY_COUNTDOWN,
  NY_WISH_LINES: NY_WISH_LINES,
  NY_BLESS_LINES: NY_BLESS_LINES,
  QUIZ_BANK: QUIZ_BANK,
  COMPANION_STAGES: COMPANION_STAGES,
  QR_RS_L: QR_RS_L,
  QR_ALIGN: QR_ALIGN,
  QR_FIELD_KEYS: QR_FIELD_KEYS,
  QR_SHORT_KEYS: QR_SHORT_KEYS,
  SFX_TABLE: SFX_TABLE,
  NOISE_TABLE: NOISE_TABLE,
  NOISE_NAME: NOISE_NAME,
  SCENE_AMBIENT_MORNING: SCENE_AMBIENT_MORNING,
  SCENE_AMBIENT_SUNSET: SCENE_AMBIENT_SUNSET,
  SCENE_AMBIENT_DUSK: SCENE_AMBIENT_DUSK,
  SCENE_AMBIENT_NIGHTFALL: SCENE_AMBIENT_NIGHTFALL,
  CAP_GROWTH_MARKS: CAP_GROWTH_MARKS,
  CAP_SEASON_FLECK: CAP_SEASON_FLECK,
  BUDDY_TOGETHER: BUDDY_TOGETHER,
  FOLLOWUP_PREFIX_LINES: FOLLOWUP_PREFIX_LINES,
};
