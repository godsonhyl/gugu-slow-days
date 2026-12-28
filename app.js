// 小程序壳兼容层：让原生小游戏 game.js 在小程序预览/运行环境中直接工作
(function () {
  var bridge = {
    realCanvas: null,
    canvas: null,
    touch: { start: [], move: [], end: [] },
    shareHandler: null,
    timelineHandler: null,
    show: [],
    pendingShare: null,
    shareRequest: null,
    lastTouch: { x: 0, y: 0 }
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
    var methods = {};
    var methodOwner = null;
    return new Proxy({}, {
      get: function (_, k) {
        if (k in props) return props[k];
        var r = getReal();
        if (r) {
          if (typeof r[k] === 'function') {
            if (methodOwner !== r) { methods = {}; methodOwner = r; }
            if (!methods[k]) methods[k] = r[k].bind(r);
            return methods[k];
          }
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
      },
      // 壳模式分享预览图：透传页面 <canvas type="2d"> 节点的 toTempFilePathSync，
      // 让 game.js 的 shareImage() 能截到当前游戏帧作为转发卡预览图。
      // 云端小程序预览里离屏画布 toTempFilePathSync 不可用，但页面 live canvas 节点原生支持；
      // 分享由用户点按钮触发（onReady 已跑、realCanvas 已接管），调用时机安全。
      toTempFilePathSync: function (opts) {
        try {
          if (bridge.realCanvas && typeof bridge.realCanvas.toTempFilePathSync === 'function') {
            return bridge.realCanvas.toTempFilePathSync(opts || {});
          }
        } catch (e) {}
        return '';
      }
    };
    return c;
  }

  // 逐项安装，避免单个只读属性导致后续兼容层整体失效
  function patch(key, fn) {
    try { wx[key] = fn; } catch (e) {}
  }
  // 小程序壳始终使用页面上的 <canvas type="2d"> 节点，不能落到离屏画布
  patch('createCanvas', function () {
    if (!bridge.canvas) bridge.canvas = makeCanvasProxy();
    return bridge.canvas;
  });
  patch('onTouchStart', function (fn) { bridge.touch.start.push(fn); });
  patch('onTouchMove', function (fn) { bridge.touch.move.push(fn); });
  patch('onTouchEnd', function (fn) { bridge.touch.end.push(fn); });
  patch('onShareAppMessage', function (fn) { bridge.shareHandler = fn; });
  patch('onShareTimeline', function (fn) { bridge.timelineHandler = fn; });
  patch('onShow', function (fn) { bridge.show.push(fn); });
  function requestShare(opts) {
    bridge.pendingShare = opts || null;
    try { if (bridge.shareRequest) bridge.shareRequest(bridge.pendingShare); } catch (e) {}
  }
  patch('shareAppMessage', function (opts) { requestShare(opts); });
  if (!wx.setUserCloudStorage) patch('setUserCloudStorage', function () {});
  if (!wx.getOpenDataContext) patch('getOpenDataContext', function () { return null; });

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
  bridge.clearShare = function () { bridge.pendingShare = null; };
  bridge.share = function (fromButton) {
    var res = null;
    // 页内 <button open-type="share"> 触发时，优先使用玩家刚点那一项的分享卡内容
    if (fromButton && bridge.pendingShare) {
      res = bridge.pendingShare;
      bridge.pendingShare = null;
    } else {
      try { res = bridge.shareHandler ? bridge.shareHandler() : null; }
      catch (e) { res = null; }
    }
    res = res || { title: '小菇的慢日子' };
    // 小程序 onShareAppMessage 需要 path，而不能只返回小游戏的 query
    var out = { title: res.title || '小菇的慢日子' };
    if (res.imageUrl) out.imageUrl = res.imageUrl;
    if (res.path) out.path = res.path;
    else if (res.query) out.path = '/pages/index/index?' + res.query;
    return out;
  };
  // 朋友圈分享：小程序 onShareTimeline 同样需要 query 字符串（不带 ?）
  bridge.shareTimeline = function () {
    var res = null;
    try { res = bridge.timelineHandler ? bridge.timelineHandler() : null; }
    catch (e) { res = null; }
    res = res || { title: '小菇的慢日子', query: 'scene=daily' };
    var out = { title: res.title || '小菇的慢日子' };
    if (res.query) out.query = res.query;
    if (res.imageUrl) out.imageUrl = res.imageUrl;
    return out;
  };
  bridge.emitShow = function (res) {
    for (var i = 0; i < bridge.show.length; i++) {
      try { bridge.show[i](res || {}); } catch (err) {}
    }
  };

  // 注入式 wx 适配对象：即使宿主 wx 为只读对象也能完整工作
  var NATIVE_KEYS = [
    'getSystemInfoSync', 'getStorageSync', 'setStorageSync', 'showModal', 'showToast',
    'showShareMenu', 'createRewardedVideoAd', 'getLaunchOptionsSync', 'onShow',
    'getOpenDataContext', 'setUserCloudStorage',
    'saveImageToPhotosAlbum', 'showShareImageMenu', 'scanCode',
    'chooseMedia', 'chooseImage', 'getFileSystemManager',
    'vibrateShort', 'createWebAudioContext', 'requestSubscribeMessage', 'request'
  ];
  bridge.makeWX = function (native) {
    var o = {};
    for (var i = 0; i < NATIVE_KEYS.length; i++) {
      var k = NATIVE_KEYS[i];
      try {
        if (typeof native[k] === 'function') o[k] = native[k].bind(native);
      } catch (e) {}
    }
    o.createCanvas = function () {
      if (!bridge.canvas) bridge.canvas = makeCanvasProxy();
      return bridge.canvas;
    };
    o.createImage = function () {
      if (bridge.realCanvas && typeof bridge.realCanvas.createImage === 'function') return bridge.realCanvas.createImage();
      if (typeof native.createImage === 'function') return native.createImage();
      return null;
    };
    if (native.env) o.env = native.env;
    o.onTouchStart = function (fn) {
      bridge.touch.start.push(function (e) {
        var t = e && e.touches && e.touches[0];
        if (t && typeof t.clientX === 'number') {
          bridge.lastTouch = { x: t.clientX, y: t.clientY };
        }
        return fn(e);
      });
    };
    o.onTouchMove = function (fn) { bridge.touch.move.push(fn); };
    o.onTouchEnd = function (fn) { bridge.touch.end.push(fn); };
    o.onShareAppMessage = function (fn) { bridge.shareHandler = fn; };
    o.onShareTimeline = function (fn) { bridge.timelineHandler = fn; };
    o.shareAppMessage = function (opts) { requestShare(opts); };
    o.onShow = function (fn) { bridge.show.push(fn); };
    if (!o.getSystemInfoSync) o.getSystemInfoSync = function () {
      return { pixelRatio: 2, windowWidth: 375, windowHeight: 667, safeArea: { top: 20, bottom: 667, left: 0, right: 375 } };
    };
    if (!o.getStorageSync) o.getStorageSync = function () { return null; };
    if (!o.setStorageSync) o.setStorageSync = function () {};
    if (!o.setUserCloudStorage) o.setUserCloudStorage = function () {};
    return o;
  };

  App({
    gugu: bridge,
    onShow: function (res) {
      // 冷启动时 game.js 尚未加载，监听为空；从后台/分享卡片回前台时交给 game.js 刷新与路由
      bridge.emitShow(res || {});
    }
  });
})();
