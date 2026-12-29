// src/funcs.js —— 纯函数（从 game.js 迁出，game.js 顶部 require 引入）
// 约束：只依赖 src/data.js 的数据表与 src/util.js 的纯工具函数；
// 不引用 state/ui/ctx/WX/anim/hotspots，也不读写存档。需要运行时状态的函数仍留在 game.js。

// ---------- 数据表与工具（按需引入）----------
var _data = require('./data.js');
var BOND_LEVELS = _data.BOND_LEVELS, CAPS = _data.CAPS, CAP_TONES = _data.CAP_TONES, CHALLENGES = _data.CHALLENGES;
var COMPAT_QUIZ = _data.COMPAT_QUIZ, COOP_GOALS = _data.COOP_GOALS, DAILY_QUESTIONS = _data.DAILY_QUESTIONS, DAWN_BLESSES = _data.DAWN_BLESSES;
var DAWN_LINES = _data.DAWN_LINES, DECOS = _data.DECOS, DREAM_BUBBLE_INTERVAL = _data.DREAM_BUBBLE_INTERVAL, DREAM_BUBBLE_LINES = _data.DREAM_BUBBLE_LINES;
var ENERGY_REPLY_LINES = _data.ENERGY_REPLY_LINES, GARDEN_FLOWERS = _data.GARDEN_FLOWERS, GUEST_ACTS = _data.GUEST_ACTS, IDLE_ACTS = _data.IDLE_ACTS;
var IDLE_MOOD_PREF = _data.IDLE_MOOD_PREF, LIFE_EVENTS = _data.LIFE_EVENTS, LUCKY_SIGNS = _data.LUCKY_SIGNS, MATE_BADGES = _data.MATE_BADGES;
var NIGHT_SLOT_LINES = _data.NIGHT_SLOT_LINES, NY_COUNTDOWN = _data.NY_COUNTDOWN, NY_WISH_LINES = _data.NY_WISH_LINES, QR_ALIGN = _data.QR_ALIGN;
var QR_RS_L = _data.QR_RS_L, QUIZ_BANK = _data.QUIZ_BANK, RAISE_STAGES = _data.RAISE_STAGES, RELAY_STARTERS = _data.RELAY_STARTERS;
var SCENES = _data.SCENES, SCENE_AMBIENT_DUSK = _data.SCENE_AMBIENT_DUSK, SCENE_AMBIENT_MORNING = _data.SCENE_AMBIENT_MORNING, SCENE_AMBIENT_NIGHTFALL = _data.SCENE_AMBIENT_NIGHTFALL;
var SCENE_AMBIENT_SUNSET = _data.SCENE_AMBIENT_SUNSET, TERMS = _data.TERMS, TITLES = _data.TITLES, TODAY_SNACKS = _data.TODAY_SNACKS;
var TOUCH_ZONES = _data.TOUCH_ZONES, WAIT_LINES = _data.WAIT_LINES, WALK_SPOTS = _data.WALK_SPOTS, WEATHER = _data.WEATHER;
var WISH_POOL = _data.WISH_POOL;
var _data;  // 释放引用（仅初始化用）
var _util = require('./util.js');
var clamp = _util.clamp, dayDiff = _util.dayDiff, hashStr = _util.hashStr, todayKey = _util.todayKey, weekKey = _util.weekKey;
var _util;  // 释放引用（仅初始化用）

function todaySnack(td, si) {
  return TODAY_SNACKS[hashStr('snack|' + String(td || '') + '|' + Math.floor((si || 0) / 2)) % TODAY_SNACKS.length];
}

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

function mateName(m) {
  return (m && m.name) ? m.name : '小菇友';
}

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

function decoById(id) {
  for (var i = 0; i < DECOS.length; i++) if (DECOS[i].id === id) return DECOS[i];
  return null;
}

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

// 自然小物的解锁条件短语（杂货铺未达成行展示）
function natDecoCondText(d) {
  if (d.nat === 'days') return '相伴满 7 天';
  if (d.nat === 'fog') return '起雾的清晨';
  if (d.nat === 'night') return '深夜打开过';
  return '';
}

// 过季文案：这件属于哪个季节（用于"过季了 · 下个X再来"的软提示）
function seasonDecoCondText(d) {
  if (!d || d.season === undefined) return '';
  if (d.season === 0) return '春天限定';
  if (d.season === 1) return '夏天限定';
  if (d.season === 2) return '秋天限定';
  return '冬天限定';
}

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

function lifeEvent(seed) { return LIFE_EVENTS[seed % LIFE_EVENTS.length]; }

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

// 梦泡选句：同拍确定性（与 dreamBubbleDue 同一拍窗），永远落在 DREAM_BUBBLE_LINES 池内
function dreamBubbleLine(td, t) {
  return DREAM_BUBBLE_LINES[hashStr('dreamline|' + td + '|' + Math.floor(t / DREAM_BUBBLE_INTERVAL)) % DREAM_BUBBLE_LINES.length];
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

function relayStarter(day) {
  return RELAY_STARTERS[hashStr('relay|' + (day || todayKey())) % RELAY_STARTERS.length];
}

function quizIdxFor(day) {
  return hashStr('quiz|' + (day || todayKey())) % QUIZ_BANK.length;
}

// 入参归一化（不读 state/全局；仅当入参缺 acts 时就地补一份默认 {feed,pat,photo}，
// 供 doGuestAct / drawVisitPanel 直接读写，保持拆分前行为）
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

function nextCapId(id) {
  for (var i = 0; i < CAPS.length; i++) {
    if (CAPS[i].id === id) return CAPS[(i + 1) % CAPS.length].id;
  }
  return CAPS[0].id;
}

function coopGoal() {
  return COOP_GOALS[hashStr('coop|' + weekKey()) % COOP_GOALS.length];
}

function coopGoalById(id) {
  for (var i = 0; i < COOP_GOALS.length; i++) if (COOP_GOALS[i].id === id) return COOP_GOALS[i];
  return null;
}

function wishById(id) {
  for (var i = 0; i < WISH_POOL.length; i++) if (WISH_POOL[i].id === id) return WISH_POOL[i];
  return null;
}

function wishText(id) {
  var w = wishById(id);
  return w ? w.text : '一个小小心愿';
}

function challengeById(id) {
  for (var i = 0; i < CHALLENGES.length; i++) if (CHALLENGES[i].id === id) return CHALLENGES[i];
  return null;
}

function todayChallenge(day) {
  return CHALLENGES[hashStr('challenge|' + (day || todayKey())) % CHALLENGES.length];
}

function compatQuizPct(answers, picks) {
  var hit = 0;
  if (answers && picks) {
    for (var i = 0; i < COMPAT_QUIZ.length; i++) if (String(answers[i]) === String(picks[i])) hit++;
  }
  var map = [40, 60, 80, 100];
  return map[clamp(hit, 0, 3)];
}

function sceneNameById(id) {
  for (var i = 0; i < SCENES.length; i++) if (SCENES[i].id === id) return SCENES[i].name;
  return '小世界';
}

function titleById(id) {
  for (var i = 0; i < TITLES.length; i++) if (TITLES[i].id === id) return TITLES[i];
  return null;
}

// 情绪收纳（round 34）：把烦心事写进帽子，次日早上小菇回一句软话（私密、不分享）。
// 回信确定：ENERGY_REPLY_LINES 按 hashStr('energy|'+d+'|'+id) 取，同条目重开一致；无 AI 依赖。
function energyReplyFor(en) {
  var pool = ENERGY_REPLY_LINES;
  return pool[hashStr('energy|' + en.d + '|' + en.id) % pool.length];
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

function raiseStageIdx(total) {
  var idx = 0;
  for (var i = 0; i < RAISE_STAGES.length; i++) if (total >= RAISE_STAGES[i].at) idx = i;
  return idx;
}

function capsuleDue(c) {
  return !!(c && !c.opened && c.open && c.open <= todayKey());
}

function daysSince(dayKey) {
  try {
    return Math.max(1, Math.floor((Date.now() - new Date(dayKey + 'T00:00:00').getTime()) / 86400000) + 1);
  } catch (e) { return 1; }
}

function dailyQuestion(day) {
  return DAILY_QUESTIONS[hashStr('q|' + (day || todayKey())) % DAILY_QUESTIONS.length];
}

function termByMd(md) {
  if (!md) return null;
  md = String(md);
  if (md.length > 5) md = md.slice(5);
  for (var i = 0; i < TERMS.length; i++) if (TERMS[i].md === md) return TERMS[i];
  return null;
}

// 节日加深（round 51）：判定 tm 是否为节日（区别于纯节气）。立春/雨水/小寒等不算，
// 元旦/圣诞/跨年/除夕/春节/元宵/清明/端午/中秋/国庆/重阳/七夕/腊八/小年算。
// 只判 TERMS 里实际存在的条目名（TERM_COMPANY_LINES 通用句的节日覆盖走 HOLIDAY_LINES）。
function isHoliday(tm) {
  if (!tm || !tm.name) return false;
  return /元旦|圣诞|跨年|除夕|春节|新年|元宵|清明|端午|中秋|国庆|重阳|七夕|腊八|小年/.test(tm.name);
}

function compatOf(a, b, day) {
  var pair = a < b ? (a + '|' + b) : (b + '|' + a);
  return 60 + (hashStr(pair + '|' + (day || todayKey())) % 41);
}

// 天气收藏册（round 29）：按天气 key 查 WEATHER 表，未知 key 兜底第一项
function weatherById(k) {
  for (var i = 0; i < WEATHER.length; i++) if (WEATHER[i].k === k) return WEATHER[i];
  return WEATHER[0];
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

// easeInOut（三次方）：t<0.5 → 4t^3，否则 1 - pow(-2t+2,3)/2。纯函数，不分配。
function easeInOut(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function isValidCap(id) {
  for (var i = 0; i < CAPS.length; i++) if (CAPS[i].id === id) return true;
  return false;
}

function capById(id) {
  for (var i = 0; i < CAPS.length; i++) if (CAPS[i].id === id) return CAPS[i];
  return CAPS[0];
}

// 当前小菇的口吻（兜底 blue）；capId 可传 id 字符串或 cap 对象
function capTone(capId) {
  var id = (capId && capId.id) ? capId.id : capId;
  return CAP_TONES[id] || CAP_TONES.blue;
}

function zoneByKey(k) {
  for (var i = 0; i < TOUCH_ZONES.length; i++) if (TOUCH_ZONES[i].k === k) return TOUCH_ZONES[i];
  return null;
}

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

// 首页小菇热点识别：摸菇 handler 形参个数为 0（普通 tap），且坐标在场景卡内
function isPetHot(h) { return !!(h && h.isPet); }

function gapCapFallback(capId) { return isValidCap(capId) ? capId : 'blue'; }

// CommonJS 导出
module.exports = {
  todaySnack: todaySnack,
  waitTierFor: waitTierFor,
  waitLineFor: waitLineFor,
  signOf: signOf,
  signById: signById,
  makeUid: makeUid,
  mateName: mateName,
  mateBadge: mateBadge,
  mateBadgeNext: mateBadgeNext,
  mateAnnivDays: mateAnnivDays,
  decoById: decoById,
  gardenFlower: gardenFlower,
  gardenFlowerK: gardenFlowerK,
  gardenStage: gardenStage,
  natDecoCondText: natDecoCondText,
  seasonDecoCondText: seasonDecoCondText,
  nyWindow: nyWindow,
  nyCountdownOf: nyCountdownOf,
  nyCountdown: nyCountdown,
  nyWishOf: nyWishOf,
  pushSnap: pushSnap,
  lifeEvent: lifeEvent,
  idleActByKey: idleActByKey,
  idlePoolFor: idlePoolFor,
  idlePrefFor: idlePrefFor,
  dreamBubbleLine: dreamBubbleLine,
  mergeMissedDigest: mergeMissedDigest,
  bondInfo: bondInfo,
  bondLevelIdx: bondLevelIdx,
  pickOne: pickOne,
  parseLines: parseLines,
  relayStarter: relayStarter,
  quizIdxFor: quizIdxFor,
  ensureGuestActs: ensureGuestActs,
  guestActCount: guestActCount,
  guestPropFor: guestPropFor,
  nextCapId: nextCapId,
  coopGoal: coopGoal,
  coopGoalById: coopGoalById,
  wishById: wishById,
  wishText: wishText,
  challengeById: challengeById,
  todayChallenge: todayChallenge,
  compatQuizPct: compatQuizPct,
  sceneNameById: sceneNameById,
  titleById: titleById,
  energyReplyFor: energyReplyFor,
  dawnLineFor: dawnLineFor,
  dawnBlessFor: dawnBlessFor,
  nightSlotLine: nightSlotLine,
  raiseStageIdx: raiseStageIdx,
  capsuleDue: capsuleDue,
  daysSince: daysSince,
  dailyQuestion: dailyQuestion,
  termByMd: termByMd,
  isHoliday: isHoliday,
  compatOf: compatOf,
  weatherById: weatherById,
  walkBiasFor: walkBiasFor,
  walkTarget: walkTarget,
  easeInOut: easeInOut,
  isValidCap: isValidCap,
  capById: capById,
  capTone: capTone,
  zoneByKey: zoneByKey,
  qrGfMul: qrGfMul,
  qrGenPoly: qrGenPoly,
  qrDataCapacity: qrDataCapacity,
  qrPickVersion: qrPickVersion,
  qrVersionBits: qrVersionBits,
  qrFormatBits: qrFormatBits,
  qrEncode: qrEncode,
  parseShareCode: parseShareCode,
  cardNormalize: cardNormalize,
  cardCheck: cardCheck,
  shareCardKindVisit: shareCardKindVisit,
  shareCardKindExchange: shareCardKindExchange,
  shareCardKindWishFriend: shareCardKindWishFriend,
  shareCardKindNightSun: shareCardKindNightSun,
  sceneAmbientParams: sceneAmbientParams,
  buddyPairAffinity: buddyPairAffinity,
  napDue: napDue,
  isPetHot: isPetHot,
  gapCapFallback: gapCapFallback,
};
