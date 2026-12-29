const path = require('path');
const fs = require('fs');
const vm = require('vm');
const { withRootRequire } = require('./loader');
const src = fs.readFileSync(process.argv[2], 'utf8');
function makeCtx() {
  const noop = function () {};
  const ctx = { measureText: s => ({ width: String(s).length * 10 }) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','fillText','drawImage'].forEach(n => ctx[n] = noop);
  const calls = [];
  return new Proxy(ctx, { set(t,k,v){ t[k]=v; return true; }, get(t,k){ if (k in t) return t[k]; return noop; } });
}
let msgCb = null;
const shared = { width: 750, height: 1624, getContext: () => makeCtx() };
let friends = [
  { nickName: '小明', KVDataList: [{ key: 'guguScore', value: '120' }, { key: 'guguToday', value: JSON.stringify({ d: '2026-12-25', c: 'red', a: '听了一下午的歌', dt: 30, wk: 12 }) }] },
  { nickName: '小红', KVDataList: [{ key: 'guguScore', value: '300' }, { key: 'guguToday', value: JSON.stringify({ d: '2026-12-25', c: 'blue', a: '慢慢走回家', dt: 5, wk: 40 }) }] },
  { nickName: '昨日', KVDataList: [{ key: 'guguScore', value: '500' }, { key: 'guguToday', value: JSON.stringify({ d: '2026-12-24', c: 'blue', a: '昨天答的', dt: 100, wk: 0 }) }] },
  { nickName: '沉默', KVDataList: [{ key: 'guguScore', value: '80' }, { key: 'guguToday', value: JSON.stringify({ d: '2026-12-25', c: 'blue', a: '', dt: 1, wk: 3 }) }] }
];
let mode = 'ok';
global.wx = {
  getSharedCanvas: () => shared,
  getFriendCloudStorage: (o) => {
    if (mode === 'fail') { if (o.fail) o.fail(); return; }
    o.success({ data: friends });
  },
  onMessage: (fn) => { msgCb = fn; }
};
const errors = [];
try { withRootRequire(path.dirname(process.argv[2]), function () { vm.runInThisContext(src, { filename: 'open-data/index.js' }); }); } catch (e) { errors.push('boot: ' + e.stack); }
function send(msg) { try { msgCb(msg); } catch (e) { errors.push('msg: ' + e.stack); } }
const base = { type: 'render', score: 100, today: { d: '2026-12-25', c: 'red', a: '我的回答' }, question: '最近在循环听什么歌？', day: '2026-12-25', TOP: 44, K: 1, dpr: 2, H: 734, W: 375, navH: 70, rankY: 128, rankH: 400, wallY: 114, wallH: 400, pixelW: 750, pixelH: 1624 };
send(Object.assign({}, base, { mode: 'wall' }));
send(Object.assign({}, base));
send({ type: 'render', mode: 'wall', score: 100, today: null, question: 'Q', day: '2026-12-25', TOP: 44, K: 1, W: 375, H: 600, wallY: 114, wallH: 260, pixelW: 750, pixelH: 1200 });
mode = 'fail';
send(Object.assign({}, base, { mode: 'wall' }));
send(Object.assign({}, base));
mode = 'ok';
// 榜单三模式：days 按 dt 排、week 按 wk 排、默认 collect 按收集分
send(Object.assign({}, base, { rankMode: 'days' }));
send(Object.assign({}, base, { rankMode: 'week' }));
send(Object.assign({}, base, { rankMode: 'collect' }));
// 数据漂移守卫（review 修复）：open-data 自带的小表必须和 src/data.js 同步
try {
  const data = require(path.resolve(path.dirname(process.argv[2]), '..', 'src', 'data.js'));
  const dataEvents = data.LIFE_EVENTS.map(e => e.title);
  if (dataEvents.length !== global.EVENTS.length) errors.push('EVENTS length drift: open-data ' + global.EVENTS.length + ' vs data ' + dataEvents.length);
  for (let i = 0; i < Math.min(dataEvents.length, global.EVENTS.length); i++) {
    if (dataEvents[i] !== global.EVENTS[i]) errors.push('EVENTS[' + i + '] drift: open-data "' + global.EVENTS[i] + '" vs data "' + dataEvents[i] + '"');
  }
  if (data.CAPS.length !== Object.keys(global.CAP_NAMES).length) errors.push('CAP_NAMES count drift');
  data.CAPS.forEach(c => { if (global.CAP_NAMES[c.id] !== c.name) errors.push('CAP_NAMES[' + c.id + '] drift: ' + global.CAP_NAMES[c.id] + ' vs ' + c.name); });
  const wishIds = data.WISH_POOL.map(w => w.id);
  const odWishIds = Object.keys(global.WISHES);
  if (wishIds.length !== odWishIds.length || wishIds.some(id => odWishIds.indexOf(id) < 0)) errors.push('WISHES keys drift: ' + odWishIds.join(',') + ' vs ' + wishIds.join(','));
  odWishIds.forEach(id => { if (typeof global.WISHES[id] !== 'string' || !global.WISHES[id]) errors.push('WISHES[' + id + '] empty'); });
  data.CHALLENGES.forEach(ch => { if (global.CHALLENGES[ch.id] !== ch.title) errors.push('CHALLENGES[' + ch.id + '] drift: ' + global.CHALLENGES[ch.id] + ' vs ' + ch.title); });
  if (Object.keys(global.CHALLENGES).length !== data.CHALLENGES.length) errors.push('CHALLENGES count drift');
  data.LUCKY_SIGNS.forEach(s => { if (global.SIGNS[s.k] !== s.t) errors.push('SIGNS[' + s.k + '] drift: ' + global.SIGNS[s.k] + ' vs ' + s.t); });
  if (Object.keys(global.SIGNS).length !== data.LUCKY_SIGNS.length) errors.push('SIGNS count drift');
} catch (e) { errors.push('drift check: ' + e.stack); }
// todayLine：空 c（还没遇见小菇）不显示「今天在小菇」，正常 c 文案不变，跨天仍隐藏
try {
  const tlEmpty = global.todayLine({ d: '2026-12-25', c: '', a: '', e: 10, et: '' }, '2026-12-25');
  if (tlEmpty.indexOf('还没遇见小菇') < 0) errors.push('todayLine empty c missing 还没遇见小菇: ' + tlEmpty);
  if (tlEmpty.indexOf('今天在小菇') >= 0) errors.push('todayLine empty c should not say 今天在小菇: ' + tlEmpty);
  const tlOk = global.todayLine({ d: '2026-12-25', c: 'red', a: '', e: 10, et: '' }, '2026-12-25');
  if (tlOk.indexOf('今天在莓果菇') < 0) errors.push('todayLine valid c missing 今天在莓果菇: ' + tlOk);
  if (tlOk.indexOf('花盆里冒出新芽') < 0) errors.push('todayLine event 10 drift: ' + tlOk);
  const tlStale = global.todayLine({ d: '2026-12-24', c: 'red', a: '' }, '2026-12-25');
  if (tlStale !== '今天还没来晒小日子') errors.push('todayLine stale day: ' + tlStale);
} catch (e) { errors.push('todayLine check: ' + e.stack); }
if (errors.length) { console.log('OPENDATA ERRORS:', errors.length); errors.slice(0,10).forEach(e => console.log(' -', e.split('\n').slice(0,3).join(' | '))); process.exit(2); }
console.log('OPENDATA OK');
