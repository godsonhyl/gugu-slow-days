// 开放数据域：好友菇窝榜（仅使用关系链托管数据）
// 开放数据域必须画在共享画布上，主域才能 drawImage 出来
var canvas = wx.getSharedCanvas ? wx.getSharedCanvas() : wx.createCanvas();
var ctx = canvas.getContext('2d');
var FONT = '"PingFang SC", "Microsoft YaHei", sans-serif';
var layout = null;

var CAP_NAMES = {
  red: '莓果菇', blue: '晴空菇', purple: '薰衣菇', yellow: '奶黄菇',
  green: '苔苔菇', pink: '桃桃菇', star: '星夜菇'
};
var WISHES = {
  sun: '想晒太阳', night: '想听一句晚安', dinner: '想有人陪吃晚饭',
  sunset: '想去看日落', pinecone: '想收到小松果', rest: '想安静发呆'
};
var EVENTS = [
  '捡到一片银杏叶', '小松鼠来串门', '云朵像棉花糖', '风带来了咖啡香',
  '遇见一只慢吞吞的蜗牛', '雨停了，地上有小水洼', '口袋里多了一颗小石子',
  '路灯一盏盏亮起来', '晒到了最软的一缕光', '听见远处有人吹口哨',
  '花盆里冒出新芽', '今天的月亮很圆'
];
var CHALLENGES = {
  sunset: '去看一次日落', water: '好好喝一杯水', stretch: '伸一个大懒腰',
  thanks: '对一个人说谢谢', walk: '出门走一小圈', photo: '拍一张天空',
  rest: '安静坐五分钟', msg: '给朋友发一句晚安', tidy: '收拾一小块地方',
  smile: '对着镜子笑一下'
};
var SIGNS = {
  sun: '晴天签', cloud: '云朵签', tea: '热茶签', leaf: '落叶签', snail: '蜗牛签',
  moon: '月光签', berry: '果子签', wind: '微风签', puddle: '水洼签', star: '星星签',
  pinecone: '松果签', lamp: '路灯签'
};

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
  ctx.fillStyle = color || '#4A3B32';
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function fitText(str, maxW, size) {
  ctx.font = 'normal ' + size + 'px ' + FONT;
  str = String(str == null ? '' : str);
  if (ctx.measureText(str).width <= maxW) return str;
  var out = str;
  while (out.length > 1 && ctx.measureText(out + '…').width > maxW) out = out.slice(0, -1);
  return out + '…';
}
function avatarColor(i) {
  var cols = ['#E7847B', '#7DB5E6', '#B89ADE', '#F0C46A', '#8BC09A', '#F0A6BE', '#70699F', '#C99C7C'];
  return cols[i % cols.length];
}
function kvValue(data, key) {
  var kv = data && data.KVDataList;
  if (!kv) return '';
  for (var i = 0; i < kv.length; i++) {
    if (kv[i].key === key) return kv[i].value || '';
  }
  return '';
}
function parseScore(data) {
  return parseInt(kvValue(data, 'guguScore'), 10) || 0;
}
function parseToday(data) {
  var raw = kvValue(data, 'guguToday');
  if (!raw) return null;
  try {
    var t = JSON.parse(raw);
    if (t && typeof t === 'object') return t;
  } catch (e) {}
  return null;
}
function todayLine(today, day) {
  if (!today || typeof today !== 'object') return '今天还没来晒小日子';
  if (day && today.d && today.d !== day) return '今天还没来晒小日子';
  var hasCap = !!(today.c && CAP_NAMES[today.c]);
  var capName = hasCap ? CAP_NAMES[today.c] : '小菇';
  var extra = '';
  if (today.m) extra += ' · ' + today.m;
  if (today.v && CAP_NAMES[today.v]) extra += ' · 来客 ' + CAP_NAMES[today.v];
  var wishLine = '';
  if (today.w && WISHES[today.w]) {
    wishLine = ' · ♡ ' + WISHES[today.w] + (today.wl > 0 ? '（' + today.wl + ' 人点亮）' : '');
  }
  var titleLine = today.t ? ' · ✦ ' + String(today.t) : '';
  var nameLine = today.nm ? ' · ' + String(today.nm) : '';
  var wkLine = (today.wk || 0) > 0 ? ' · 本周 ' + today.wk + ' 步' : '';
  var sgLine = '';
  if (today.sg && SIGNS[today.sg]) sgLine = ' · ♠ ' + SIGNS[today.sg];
  var decoLine = '';
  if (today.dc && today.dc.length) decoLine = ' · 装饰 ' + today.dc.length + ' 件';
  if (today.a) return '答：' + String(today.a).slice(0, 12) + extra + titleLine + wishLine;
  var ev = today.et || EVENTS[(parseInt(today.e, 10) || 0) % EVENTS.length];
  var chName = today.ch && CHALLENGES[today.ch];
  var chLine = chName ? ' · 挑战 ' + chName : '';
  if (!hasCap) return nameLine + '今天还没遇见小菇' + titleLine + extra + ' · ' + ev + chLine + wkLine + sgLine + decoLine + wishLine;
  return nameLine + '今天在' + capName + titleLine + extra + ' · ' + ev + chLine + wkLine + sgLine + decoLine + wishLine;
}
function isPoked(i) {
  var p = layout && layout.poked;
  if (!p || !p.length) return false;
  for (var j = 0; j < p.length; j++) if (parseInt(p[j], 10) === i) return true;
  return false;
}
function drawBoard(list) {
  if (!layout || !canvas.width || !canvas.height) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  var s = canvas.width / layout.W;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.translate(0, layout.TOP);
  var x = 16, y = layout.rankY, w = 343, h = layout.rankH;
  fillRR(x, y, w, h, 18, '#FFFDF9', '#EBDFD1', 1);
  // 榜单三模式标题与副标题
  var mode = layout.rankMode || 'collect';
  var titleText = mode === 'days' ? '好友相伴榜' : (mode === 'week' ? '本周慢活榜' : '好友菇窝榜');
  var subText = mode === 'days' ? '相伴日子长，慢慢走最稳' : (mode === 'week' ? '这周在慢慢走的日子' : '今天的小日子与收集进度');
  text(titleText, x + 14, y + 22, 12, '#4A3B32', 'left', 'bold');
  text(subText, x + w - 14, y + 22, 9.5, '#8B786B', 'right');
  ctx.strokeStyle = '#F0E5D8'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x + 14, y + 38); ctx.lineTo(x + w - 14, y + 38); ctx.stroke();

  // 今日一问：同一天所有好友看到同一个问题
  if (layout.question) {
    fillRR(x + 14, y + 46, w - 28, 24, 12, '#FBF4E8', '#EADCC8', 1);
    text(fitText('今日一问：' + layout.question, w - 52, 9.5), x + 24, y + 58, 9.5, '#7A6353');
  }

  if (!list.length) {
    text('还没有同玩好友上榜', x + w / 2, y + h * 0.46, 12, '#4A3B32', 'center', 'bold');
    text('把小菇晒给朋友，一起慢慢养吧', x + w / 2, y + h * 0.46 + 24, 10.5, '#8B786B', 'center');
    return;
  }
  var maxShow = Math.min(5, list.length);
  var top = y + (layout.question ? 78 : 48);
  var rowH = 62;
  for (var i = 0; i < maxShow; i++) {
    var row = list[i];
    var ry = top + i * rowH;
    if (ry + rowH - 6 > y + h - 8) break;
    var dispName = (row.today && row.today.nm) ? String(row.today.nm) : (row.nickName || '小菇友');
    fillRR(x + 12, ry, w - 24, rowH - 6, 12, row.isMe ? '#FBEDE6' : '#FDF8F2', row.isMe ? '#EAD3C8' : '#F2E8DC', 1);
    fillRR(x + 20, ry + 8, 22, 22, 7, i === 0 ? '#F5D98B' : (i === 1 ? '#E4E8EE' : '#F4E3D8'));
    text('' + (i + 1), x + 31, ry + 19, 10.5, '#6B5647', 'center', 'bold');
    ctx.fillStyle = avatarColor(i);
    ctx.beginPath(); ctx.arc(x + 62, ry + 19, 14, 0, Math.PI * 2); ctx.fill();
    text(dispName.slice(0, 1), x + 62, ry + 19, 11.5, '#FFFDF9', 'center', 'bold');
    text(fitText(dispName, 140, 11.5), x + 84, ry + 14, 11.5, '#4A3B32', 'left', row.isMe ? 'bold' : 'normal');
    // 榜单三模式下行的数值文案
    var rankValText = mode === 'days'
      ? '相伴 ' + (row.today && row.today.dt ? row.today.dt : 0) + ' 天'
      : mode === 'week'
      ? '本周 ' + (row.today && row.today.wk ? row.today.wk : 0) + ' 步'
      : '收集 ' + row.score + ' 分';
    text(rankValText, x + 84, ry + 31, 9, '#9A8574');
    if (row.isMe) {
      fillRR(x + w - 54, ry + 6, 38, 17, 8, '#F8E9E1');
      text('我', x + w - 35, ry + 15, 9.5, '#B06D5F', 'center', 'bold');
    } else if (isPoked(i)) {
      fillRR(x + w - 62, ry + 6, 46, 17, 8, '#FFF3DC');
      text('♥ 戳过', x + w - 39, ry + 15, 8.5, '#B07D3B', 'center', 'bold');
    }
    text(fitText(todayLine(row.today, layout.day), w - 42, 9.5), x + 22, ry + 46, 9.5, '#8B786B');
  }
}
function drawWall(list) {
  if (!layout || !canvas.width || !canvas.height) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  var s = canvas.width / layout.W;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.translate(0, layout.TOP);
  var x = 20, y = layout.wallY || 114, w = 335, h = layout.wallH || 340;
  fillRR(x, y, w, h, 20, '#FFFDF9', '#EBDFD1', 1);
  text('今日同题墙', x + 18, y + 26, 14, '#4A3B32', 'left', 'bold');
  text((layout.day || '').slice(5).replace('-', '/') + ' · 同一天同一个问题', x + w - 18, y + 26, 9.5, '#8B786B', 'right');
  fillRR(x + 16, y + 44, w - 32, 42, 12, '#FBF4E8', '#EADCC8', 1);
  var qLines = wrapWall('问：' + (layout.question || ''), w - 60, 10.5);
  for (var qi = 0; qi < qLines.length && qi < 2; qi++) text(qLines[qi], x + w / 2, y + 65 + qi * 16, 10.5, '#4A3B32', 'center', 'bold');
  // 只取今天已作答的好友 + 我
  var rows = [];
  for (var i = 0; i < list.length; i++) {
    var td = list[i].today;
    if (!td || (layout.day && td.d && td.d !== layout.day)) continue;
    if (!td.a) continue;
    rows.push(list[i]);
  }
  if (!rows.length) {
    text('今天还没有人写下答案', x + w / 2, y + h * 0.48, 12, '#4A3B32', 'center', 'bold');
    text('点下方的「我也答一句」，做第一个吧', x + w / 2, y + h * 0.48 + 24, 10.5, '#8B786B', 'center');
    return;
  }
  // 自己置顶，好友按收集分排序
  rows.sort(function (a, b) {
    return (b.isMe ? 1 : 0) - (a.isMe ? 1 : 0) || b.score - a.score;
  });
  var top = y + 98;
  var rowH = 54;
  var cardH = 44;
  var maxShow = Math.min(rows.length, Math.floor((y + h - 26 - top) / (rowH + 6)));
  for (var r = 0; r < maxShow; r++) {
    var row = rows[r];
    var ry = top + r * (rowH + 6);
    var dispName = (row.today && row.today.nm) ? String(row.today.nm) : (row.nickName || '小菇友');
    fillRR(x + 16, ry, w - 32, cardH, 12, row.isMe ? '#FBEDE6' : '#FDF8F2', row.isMe ? '#EAD3C8' : '#F2E8DC', 1);
    ctx.fillStyle = avatarColor((dispName || '菇').charCodeAt(0) + r);
    ctx.beginPath(); ctx.arc(x + 36, ry + cardH / 2, 11, 0, Math.PI * 2); ctx.fill();
    text(dispName.slice(0, 1), x + 36, ry + cardH / 2, 10.5, '#FFFDF9', 'center', 'bold');
    text(fitText(dispName, 96, 10), x + 54, ry + 14, 10, '#8B786B');
    if (row.isMe) {
      fillRR(x + w - 50, ry + 7, 26, 14, 7, '#F8E9E1');
      text('我', x + w - 37, ry + 14, 8.5, '#B06D5F', 'center', 'bold');
    } else if (row.today && row.today.t) {
      text(fitText('✦ ' + String(row.today.t), 120, 8.5), x + w - 28, ry + 14, 8.5, '#B06D5F', 'right', 'bold');
    } else if (row.today && row.today.c && CAP_NAMES[row.today.c]) {
      text(CAP_NAMES[row.today.c], x + w - 28, ry + 14, 8.5, '#B8A493', 'right');
    }
    text(fitText('「' + String(row.today.a || '') + '」', w - 86, 11), x + 54, ry + 31, 11, '#4A3B32', 'left', row.isMe ? 'bold' : 'normal');
  }
  if (rows.length > maxShow) {
    text('还有 ' + (rows.length - maxShow) + ' 位好友也作答了', x + w / 2, y + h - 14, 9, '#A89686', 'center');
  }
}
function wrapWall(str, maxW, size) {
  ctx.font = 'normal ' + size + 'px ' + FONT;
  str = String(str == null ? '' : str);
  var out = [];
  var line = '';
  for (var i = 0; i < str.length; i++) {
    var t = line + str[i];
    if (ctx.measureText(t).width > maxW && line) { out.push(line); line = str[i]; }
    else line = t;
  }
  if (line) out.push(line);
  return out;
}
function drawFallback() {
  if (layout && layout.mode === 'wall') {
    drawWall(layout.today && layout.today.a ? [{ nickName: '我', score: layout.score || 0, isMe: true, today: layout.today }] : []);
    return;
  }
  drawBoard([{ nickName: '我', score: layout.score || 0, isMe: true, today: layout.today || null }]);
}
function fetchFriends() {
  if (!wx.getFriendCloudStorage) return null;
  wx.getFriendCloudStorage({
    keyList: ['guguScore', 'guguToday'],
    success: function (res) {
      var arr = [];
      var d = (res && res.data) || [];
      for (var i = 0; i < d.length; i++) {
        arr.push({
          nickName: d[i].nickName || '小菇友',
          score: parseScore(d[i]),
          today: parseToday(d[i])
        });
      }
      arr.push({
        nickName: '我', score: layout.score || 0, isMe: true,
        today: layout.today || null
      });
      // 榜单三模式：collect=收集分(默认) / days=相伴天数 / week=本周慢活步数
      var mode = layout.rankMode || 'collect';
      arr.sort(function (a, b) {
        var av = mode === 'days' ? (a.today && a.today.dt ? a.today.dt : 0)
                : mode === 'week' ? (a.today && a.today.wk ? a.today.wk : 0)
                : (a.score || 0);
        var bv = mode === 'days' ? (b.today && b.today.dt ? b.today.dt : 0)
                : mode === 'week' ? (b.today && b.today.wk ? b.today.wk : 0)
                : (b.score || 0);
        return bv - av;
      });
      if (layout.mode === 'wall') drawWall(arr);
      else drawBoard(arr);
    },
    fail: function () {
      drawFallback();
    }
  });
  return true;
}
function start() {
  drawFallback();
  fetchFriends();
}
wx.onMessage(function (msg) {
  if (!msg || msg.type !== 'render') return;
  layout = msg;
  // 主域传入当前画布的设备像素尺寸，保证共享画布与主画布比例一致
  if (msg.pixelW > 0 && canvas.width !== msg.pixelW) canvas.width = msg.pixelW;
  if (msg.pixelH > 0 && canvas.height !== msg.pixelH) canvas.height = msg.pixelH;
  start();
});
