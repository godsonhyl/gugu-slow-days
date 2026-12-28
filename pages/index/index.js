var bridge = getApp().gugu;
var sys = wx.getSystemInfoSync();

Page({
  data: {
    winW: sys.windowWidth,
    winH: sys.windowHeight,
    diag: '',
    shareSheet: false,
    shareTitle: '',
    sharePopX: 20,
    sharePopY: 120
  },

  onLoad: function (options) {
    var self = this;
    var adapter = bridge.makeWX(wx);
    bridge.wxAdapter = adapter;
    var g = typeof globalThis !== 'undefined' ? globalThis : null;
    if (g) g.__guguWX = adapter;
    try { wx.__guguWX = adapter; } catch (e) {}
    // 游戏调用 wx.shareAppMessage 时，弹出原生 <button open-type="share">，
    // 让分享能页内一键拉起微信转发面板，不必再引导「点右上角」
    bridge.shareRequest = function (opts) {
      var t = bridge.lastTouch || { x: sys.windowWidth / 2, y: sys.windowHeight / 2 };
      var popW = 236, popH = 152;
      var x = Math.max(12, Math.min(sys.windowWidth - popW - 12, t.x - popW / 2));
      var y = Math.max(56, Math.min(sys.windowHeight - popH - 24, t.y - popH - 18));
      self.setData({
        shareSheet: true,
        shareTitle: (opts && opts.title) || '小菇的慢日子',
        sharePopX: x,
        sharePopY: y
      });
    };
    try {
      require('../../game.js');
      // 已启动过的页面再次通过分享卡片打开时，把本次 query 交给 game.js 处理
      bridge.emitShow({ query: options || {} });
    }
    catch (err) {
      console.error('[gugu] game bootstrap failed:', err);
      this.setData({ diag: '启动失败：' + (err && err.message ? err.message : String(err)) });
    }
  },

  onReady: function () {
    var self = this;
    wx.createSelectorQuery()
      .select('#gugu-canvas')
      .fields({ node: true, size: true })
      .exec(function (res) {
        if (res && res[0] && res[0].node) {
          bridge.attach(res[0].node);
        } else {
          console.error('[gugu] canvas node not found', res);
          self.setData({ diag: '画布节点不可用，请检查预览环境是否支持 canvas 2d' });
        }
      });
  },

  onShow: function () {
    // 从后台回到前台：通知 game.js 做每日刷新与时段恢复
    bridge.emitShow({ query: {} });
  },

  onHide: function () {
    this.onShareClose();
  },

  onUnload: function () {
    bridge.shareRequest = null;
    bridge.clearShare();
  },

  onShareAppMessage: function (res) {
    var fromButton = !!(res && res.from === 'button');
    var payload = bridge.share(fromButton);
    this.onShareClose();
    return payload;
  },

  onShareTimeline: function () {
    return bridge.shareTimeline();
  },

  onShareClose: function () {
    bridge.clearShare();
    if (this.data.shareSheet) this.setData({ shareSheet: false });
  },

  onPopTap: function () {},

  onTouchStart: function (e) { bridge.emitTouch('start', e); },
  onTouchMove: function (e) { bridge.emitTouch('move', e); },
  onTouchEnd: function (e) { bridge.emitTouch('end', e); },
  onTouchCancel: function (e) { bridge.emitTouch('end', e); }
});
