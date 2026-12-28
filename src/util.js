// src/util.js —— 纯工具函数（从 game.js 迁出）。零依赖：只用内建（Math/Date/String/encodeURIComponent）。
// 不引用 ctx/state/WX，也不引用数据表（如需 SLOTS/TERMS 等仍留在 game.js 的工具函数不放这里）。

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

function monthKey(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
}

function weekName(d) {
  var a = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return a[d.getDay()];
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

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

function qVal(q, key) {
  if (!q || q[key] === undefined || q[key] === null) return '';
  var v = String(q[key]);
  try { return decodeURIComponent(v); } catch (e) { return v; }
}

function newId(prefix) {
  return (prefix || '') + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36);
}

// 日期标签：12月24日 · 周四
function dayLabel(dayKey) {
  var p = String(dayKey || todayKey()).split('-');
  var m = parseInt(p[1], 10) || 1, d = parseInt(p[2], 10) || 1;
  var dt = new Date(parseInt(p[0], 10) || 2000, m - 1, d);
  return m + '月' + d + '日 · ' + weekName(dt);
}

// CommonJS 导出
module.exports = {
  pad2: pad2,
  cleanText: cleanText,
  enc: enc,
  todayKey: todayKey,
  weekKey: weekKey,
  addDays: addDays,
  nextDay: nextDay,
  dayDiff: dayDiff,
  monthKey: monthKey,
  weekName: weekName,
  hashStr: hashStr,
  randBy: randBy,
  clamp: clamp,
  qVal: qVal,
  newId: newId,
  dayLabel: dayLabel,
};
