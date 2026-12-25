var bridge = getApp().gugu;
var sys = wx.getSystemInfoSync();

Page({
  data: {
    winW: sys.windowWidth,
    winH: sys.windowHeight
  },

  onLoad: function () {
    try { require('../../game.js'); }
    catch (err) { console.error('[gugu] game bootstrap failed:', err); }
  },

  onReady: function () {
    wx.createSelectorQuery()
      .select('#gugu-canvas')
      .fields({ node: true, size: true })
      .exec(function (res) {
        if (res && res[0] && res[0].node) {
          bridge.attach(res[0].node);
        } else {
          console.error('[gugu] canvas node not found', res);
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
