// 开放数据域：好友菇窝收集榜（仅使用关系链托管数据）
var canvas = wx.createCanvas();
var ctx = canvas.getContext('2d');
var FONT = '"PingFang SC", "Microsoft YaHei", sans-serif';
var layout = null;

function rr(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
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
function avatarColor(i) {
  var cols = ['#E7847B', '#7DB5E6', '#B89ADE', '#F0C46A', '#8BC09A', '#F0A6BE', '#70699F', '#C99C7C'];
  return cols[i % cols.length];
}
function parseScore(data) {
  var kv = data && data.KVDataList;
  if (!kv) return 0;
  for (var i = 0; i < kv.length; i++) {
    if (kv[i].key === 'guguScore') return parseInt(kv[i].value, 10) || 0;
  }
  return 0;
}
function drawBoard(list) {
  if (!layout) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  var s = canvas.width / layout.W;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.translate(0, layout.TOP);
  var x = 16, y = layout.rankY, w = 343, h = layout.rankH;
  fillRR(x, y, w, h, 18, '#FFFDF9', '#EBDFD1', 1);
  text('好友菇窝榜', x + 14, y + 22, 12, '#4A3B32', 'left', 'bold');
  text('按收集进度排一排', x + w - 14, y + 22, 10, '#8B786B', 'right');
  ctx.strokeStyle = '#F0E5D8'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x + 14, y + 40); ctx.lineTo(x + w - 14, y + 40); ctx.stroke();
  if (!list.length) {
    text('还没有同玩好友上榜', x + w / 2, y + h * 0.42, 12, '#4A3B32', 'center', 'bold');
    text('把小菇晒给朋友，一起慢慢养吧', x + w / 2, y + h * 0.42 + 24, 10.5, '#8B786B', 'center');
    return;
  }
  var maxShow = Math.min(8, list.length);
  for (var i = 0; i < maxShow; i++) {
    var row = list[i];
    var ry = y + 52 + i * 48;
    if (ry + 40 > y + h - 8) break;
    fillRR(x + 14, ry + 4, 24, 24, 8, i === 0 ? '#F5D98B' : (i === 1 ? '#E4E8EE' : '#F4E3D8'));
    text('' + (i + 1), x + 26, ry + 16, 11, '#6B5647', 'center', 'bold');
    ctx.fillStyle = avatarColor(i);
    ctx.beginPath(); ctx.arc(x + 62, ry + 16, 15, 0, Math.PI * 2); ctx.fill();
    text((row.nickName || '菇').slice(0, 1), x + 62, ry + 16, 12, '#FFFDF9', 'center', 'bold');
    text(row.nickName || '小菇友', x + 86, ry + 12, 11.5, '#4A3B32', 'left', row.isMe ? 'bold' : 'normal');
    text('收集 ' + row.score + ' 分', x + 86, ry + 29, 9.5, '#9A8574');
    if (row.isMe) {
      fillRR(x + w - 64, ry + 8, 48, 18, 9, '#F8E9E1');
      text('我', x + w - 40, ry + 17, 10, '#B06D5F', 'center', 'bold');
    }
  }
}
function start() {
  if (!wx.getFriendCloudStorage) {
    drawBoard([{ nickName: '我', score: layout.score || 0, isMe: true }]);
    return;
  }
  wx.getFriendCloudStorage({
    keyList: ['guguScore'],
    success: function (res) {
      var arr = [];
      var d = (res && res.data) || [];
      for (var i = 0; i < d.length; i++) {
        arr.push({ nickName: d[i].nickName || '小菇友', score: parseScore(d[i]) });
      }
      arr.push({ nickName: '我', score: layout.score || 0, isMe: true });
      arr.sort(function (a, b) { return b.score - a.score; });
      drawBoard(arr);
    },
    fail: function () {
      drawBoard([{ nickName: '我', score: layout.score || 0, isMe: true }]);
    }
  });
}
wx.onMessage(function (msg) {
  if (!msg || msg.type !== 'render') return;
  layout = msg;
  drawBoard([{ nickName: '我', score: msg.score || 0, isMe: true }]);
  start();
});
