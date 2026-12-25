// 小程序壳兼容层：让原生小游戏 game.js 在小程序预览/运行环境中直接工作
(function () {
  var bridge = {
    realCanvas: null,
    canvas: null,
    touch: { start: [], move: [], end: [] },
    shareHandler: null
  };

  // requestAnimationFrame 兜底（部分小程序基础库未提供全局实现）
  var G = typeof globalThis !== 'undefined' ? globalThis : null;
  if (G && !G.requestAnimationFrame) {
    G.requestAnimationFrame = function (cb) {
      return setTimeout(function () { cb(Date.now()); }, 16);
    };
  }

  // Canvas 2D 代理：game.js 在 require 阶段即创建画布，真实节点在页面 onReady 后接管
  function makeCtxProxy(getReal) {
    var props = {};
    return new Proxy({}, {
      get: function (_, k) {
        if (k in props) return props[k];
        var r = getReal();
        if (r) {
          if (typeof r[k] === 'function') return r[k].bind(r);
          if (k in r) return r[k];
        }
        if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
          return function () { return { addColorStop: function () {} }; };
        }
        if (k === 'measureText') {
          return function (s) { return { width: ('' + s).length * 11 }; };
        }
        return function () {};
      },
      set: function (_, k, v) {
        props[k] = v;
        var r = getReal();
        if (r) r[k] = v;
        return true;
      }
    });
  }

  function makeCanvasProxy() {
    var w = 0, h = 0, ctx = null;
    var c = {
      get width() { return w; },
      set width(v) {
        w = v;
        if (bridge.realCanvas) bridge.realCanvas.width = v;
      },
      get height() { return h; },
      set height(v) {
        h = v;
        if (bridge.realCanvas) bridge.realCanvas.height = v;
      },
      getContext: function () {
        if (!ctx) ctx = makeCtxProxy(function () { return bridge.realCanvas && bridge.realCanvas.getContext('2d'); });
        return ctx;
      }
    };
    return c;
  }

  try {
    var nativeCreateCanvas = wx.createCanvas;
    if (!nativeCreateCanvas) {
      wx.createCanvas = function () {
        if (!bridge.canvas) bridge.canvas = makeCanvasProxy();
        return bridge.canvas;
      };
    } else {
      bridge.canvas = nativeCreateCanvas();
    }
    wx.onTouchStart = function (fn) { bridge.touch.start.push(fn); };
    wx.onTouchMove = function (fn) { bridge.touch.move.push(fn); };
    wx.onTouchEnd = function (fn) { bridge.touch.end.push(fn); };
    wx.onShareAppMessage = function (fn) { bridge.shareHandler = fn; };
    wx.shareAppMessage = function () {
      wx.showToast({ title: '点右上角转发给朋友', icon: 'none' });
    };
    if (!wx.setUserCloudStorage) wx.setUserCloudStorage = function () {};
    if (!wx.getOpenDataContext) wx.getOpenDataContext = function () { return null; };
  } catch (e) {}

  bridge.attach = function (node) {
    bridge.realCanvas = node;
    if (bridge.canvas) {
      node.width = bridge.canvas.width;
      node.height = bridge.canvas.height;
    }
  };
  bridge.emitTouch = function (type, e) {
    var list = bridge.touch[type] || [];
    for (var i = 0; i < list.length; i++) {
      try { list[i](e); } catch (err) {}
    }
  };
  bridge.share = function () {
    try { return bridge.shareHandler ? bridge.shareHandler() : { title: '小菇的慢日子' }; }
    catch (e) { return { title: '小菇的慢日子' }; }
  };

  App({ gugu: bridge });
})();
