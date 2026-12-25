var bridge = getApp().gugu;
var sys = wx.getSystemInfoSync();

Page({
  data: {
    winW: sys.windowWidth,
    winH: sys.windowHeight,
    diag: ''
  },

  onLoad: function (options) {
    var adapter = bridge.makeWX(wx);
    bridge.wxAdapter = adapter;
    var g = typeof globalThis !== 'undefined' ? globalThis : null;
    if (g) g.__guguWX = adapter;
    try { wx.__guguWX = adapter; } catch (e) {}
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

  onShareAppMessage: function () {
    return bridge.share();
  },

  onShareTimeline: function () {
    return bridge.shareTimeline();
  },

  onTouchStart: function (e) { bridge.emitTouch('start', e); },
  onTouchMove: function (e) { bridge.emitTouch('move', e); },
  onTouchEnd: function (e) { bridge.emitTouch('end', e); },
  onTouchCancel: function (e) { bridge.emitTouch('end', e); }
});
