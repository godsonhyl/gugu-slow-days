var bridge = getApp().gugu;
var sys = wx.getSystemInfoSync();

Page({
  data: {
    winW: sys.windowWidth,
    winH: sys.windowHeight,
    diag: ''
  },

  onLoad: function () {
    var adapter = bridge.makeWX(wx);
    bridge.wxAdapter = adapter;
    var g = typeof globalThis !== 'undefined' ? globalThis : null;
    if (g) g.__guguWX = adapter;
    try { wx.__guguWX = adapter; } catch (e) {}
    try { require('../../game.js'); }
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

  onShareAppMessage: function () {
    return bridge.share();
  },

  onTouchStart: function (e) { bridge.emitTouch('start', e); },
  onTouchMove: function (e) { bridge.emitTouch('move', e); },
  onTouchEnd: function (e) { bridge.emitTouch('end', e); },
  onTouchCancel: function (e) { bridge.emitTouch('end', e); }
});
