// tests/loader.js — 无头回归套件共享的 CommonJS require 垫片。
//
// 拆分后 game.js 顶部会 `require('./src/data.js')`。但 109 个套件用 vm.runInThisContext /
// runInNewContext 加载 game.js 源码，沙箱里没有 require。本垫片往沙箱注入一个 require，
// 按仓库根解析相对路径、带模块缓存，让拆分前后的套件都能加载 game.js。
//
// 用法（每个套件在 vm.run* 之前加一行）：
//   const { injectRequire } = require('./loader');
//   injectRequire(sandbox, ROOT);   // sandbox 是你传给 vm 的那个对象
//   vm.runInNewContext(src, sandbox, { filename: 'game.js' });
//
// 对 runInThisContext 套件：先把 vm.runInThisContext 改成 vm.runInNewContext，
// sandbox 传一个继承 globalThis 的对象（见 migrate 脚本），再调 injectRequire。

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

var _cache = Object.create(null);

function makeRequire(rootDir) {
  function req(rel) {
    var full = path.resolve(rootDir, rel);
    if (!/\.js$/.test(full)) throw new Error('loader: only .js supported: ' + rel);
    if (_cache[full]) return _cache[full].exports;
    var src = fs.readFileSync(full, 'utf8');
    var mod = { exports: {} };
    _cache[full] = mod;
    var wrap = '(function (exports, require, module, __filename) {\n' + src + '\n})';
    var fn = vm.runInThisContext(wrap, { filename: full });
    fn(mod.exports, makeRequire(rootDir), mod, full);
    return mod.exports;
  }
  return req;
}

// 往沙箱注入 require（runInNewContext 套件）。
function injectRequire(sandbox, rootDir) {
  if (!sandbox || typeof sandbox !== 'object') return;
  sandbox.require = makeRequire(rootDir);
  sandbox.module = sandbox.module || { exports: {} };
  sandbox.exports = sandbox.module.exports;
  // __filename 指向 game.js，让 game.js 内部 require 的相对路径以仓库根为基准
  sandbox.__filename = path.join(rootDir, 'game.js');
}

module.exports = { makeRequire: makeRequire, injectRequire: injectRequire };

// runInThisContext 套件的兜底：临时把 global.require 换成 ROOT 绑定版，跑完恢复。
// 用法：
//   const { withRootRequire, makeRequire } = require('./loader');
//   withRootRequire(ROOT, () => { vm.runInThisContext(src, { filename: 'game.js' }); });
function withRootRequire(rootDir, fn) {
  var prev = global.require;
  global.require = makeRequire(rootDir);
  try { fn(); } finally { global.require = prev; }
}
module.exports.withRootRequire = withRootRequire;
