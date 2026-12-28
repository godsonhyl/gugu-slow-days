// ES5 审计：acorn ecmaVersion:5 解析 4 个入口文件，报出非 ES5 构造。非零退出。
// 用法: node gugu_es5_audit.js <root>  (root 默认 .)
const fs = require('fs');
const path = require('path');
const root = process.argv[2] || path.resolve(__dirname, '..');
const acorn = require('./vendor/acorn');
const files = ['game.js', 'app.js', 'pages/index/index.js', 'open-data/index.js', 'src/data.js', 'src/util.js', 'src/funcs.js'];
let bad = 0;
function check(file) {
  const full = path.join(root, file);
  if (!fs.existsSync(full)) { console.log('MISS', file); return; }
  const src = fs.readFileSync(full, 'utf8');
  let ast;
  try {
    ast = acorn.parse(src, { ecmaVersion: 5, sourceType: 'script', locations: true, allowReturnOutsideFunction: true });
  } catch (e) {
    // 解析失败：先尝试 sourceType:module（app.js 等可能用 import/export）的降级不适用于 ES5；
    // 若 acorn 在 ecmaVersion:5 下解析失败，说明有 ES5 不接受的语法。
    console.log('PARSE-ERROR', file, e.message);
    bad++;
    return;
  }
  // 遍历，抓 ES5 不允许的节点类型
  function visit(node) {
    if (!node || typeof node.type !== 'string') return;
    const t = node.type;
    let hit = null;
    switch (t) {
      case 'VariableDeclaration':
        if (node.kind !== 'var') hit = node.kind + ' declaration';
        break;
      case 'ArrowFunctionExpression': hit = 'arrow function'; break;
      case 'TemplateLiteral': hit = 'template literal'; break;
      case 'TaggedTemplateExpression': hit = 'tagged template'; break;
      case 'ClassDeclaration': case 'ClassExpression': hit = 'class'; break;
      case 'AssignmentPattern': hit = 'default param (assignment pattern)'; break;
      case 'RestElement': case 'RestProperty': hit = 'rest/spread'; break;
      case 'SpreadElement': hit = 'spread element'; break;
      case 'ObjectPattern': case 'ArrayPattern': hit = 'destructuring'; break;
      case 'YieldExpression': hit = 'yield'; break;
      case 'AwaitExpression': hit = 'await'; break;
      case 'ImportDeclaration': case 'ImportExpression': hit = 'import'; break;
      case 'ExportDeclaration': case 'ExportNamedDeclaration': case 'ExportDefaultDeclaration': hit = 'export'; break;
      case 'ChainExpression': hit = 'optional chaining'; break;
      case 'PrivateIdentifier': hit = 'private id'; break;
      case 'MetaProperty': hit = 'meta property (import.meta/new.target)'; break;
    }
    if (hit) {
      console.log('ES5-VIOLATION', file, (node.loc && node.loc.start) ? node.loc.start.line : '?', hit);
      bad++;
    }
    for (const k in node) {
      const v = node[k];
      if (Array.isArray(v)) v.forEach(visit);
      else if (v && typeof v === 'object' && v.type) visit(v);
    }
  }
  visit(ast);
}
for (const f of files) check(f);
console.log(bad ? ('ES5 AUDIT FAILED ' + bad) : 'ES5 AUDIT OK');
process.exit(bad ? 2 : 0);
