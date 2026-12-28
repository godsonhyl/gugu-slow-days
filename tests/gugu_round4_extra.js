const fs = require('fs'); const vm = require('vm'); const path = require('path');
const { withRootRequire } = require('./loader');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
function makeCtx() { const noop = function(){};
  const ctx = { font:'', measureText:s=>({width:String(s).length*10}), createLinearGradient:()=>({addColorStop:noop}), createRadialGradient:()=>({addColorStop:noop}), createPattern:()=>({}) };
  ['beginPath','moveTo','lineTo','arc','arcTo','ellipse','rect','clip','closePath','fill','stroke','fillRect','clearRect','save','restore','translate','rotate','scale','setTransform','quadraticCurveTo','bezierCurveTo','fillText','strokeText','drawImage','setLineDash','strokeRect'].forEach(n=>ctx[n]=noop);
  return new Proxy(ctx,{set(t,k,v){t[k]=v;return true;},get(t,k){return k in t?t[k]:noop;}});
}
const store={}; let frameCb=null;
global.requestAnimationFrame=cb=>{frameCb=cb;return 1;}; global.setTimeout=()=>1; global.setInterval=()=>1;
global.wx={ getSystemInfoSync:()=>({pixelRatio:2,windowWidth:375,windowHeight:812,safeArea:{top:44,bottom:778,left:0,right:375}}),
  getStorageSync:k=>store[k], setStorageSync:(k,v)=>{store[k]=JSON.parse(JSON.stringify(v));},
  createCanvas:()=>({width:0,height:0,getContext:()=>makeCtx(),toTempFilePathSync:()=> 'tmp://x.png'}),
  showModal:()=>{}, showToast:()=>{}, showShareMenu:()=>{}, createRewardedVideoAd:()=>null, getLaunchOptionsSync:()=>({query:{}}), onShow:()=>{},
  getOpenDataContext:()=>null, onTouchStart:()=>{}, onTouchMove:()=>{}, onTouchEnd:()=>{}, setUserCloudStorage:o=>{if(o.success)o.success();},
  saveImageToPhotosAlbum:o=>{if(o.success)o.success();}, showShareImageMenu:()=>{}, shareAppMessage:()=>{} };
let errors=[]; const oe=console.error; console.error=(...a)=>{errors.push(a.join(' '));};
withRootRequire(ROOT, function () { vm.runInThisContext(src, { filename: 'game.js' }); });
const assert=(c,m)=>{ if(!c) errors.push('ASSERT: '+m); };
const g = global; const wk = g.weekKey(); const goal = g.coopGoal();
g.state.coop = null; g.state.claimedGifts = []; g.state.dailyStats = {}; g.state.coins = 100;
// Join friend's coop: state persists for later panel
g.openCoopIncoming({ scene:'coop', cap:'red', goal:goal.id, mine:'5', wk:wk, xid:'cx9' });
assert(g.ui.coopIncoming && g.ui.coopIncoming.friendProgress === 5, 'incoming');
g.finishCoopIncoming(true);
assert(g.state.coop && g.state.coop.xid === 'cx9' && g.state.coop.mate === 5 && g.state.coop.mateCap === 'red', 'joined persisted ' + JSON.stringify(g.state.coop));
assert(g.state.coop.rewarded === false, 'not rewarded yet');
// close then reopen panel: shows joined state (mate 5)
g.closeOtherPanels();
assert(g.ui.coopIncoming === null, 'closeOtherPanels clears coopIncoming');
g.openCoopPanel();
assert(g.ui.panel === 'coop' && g.ui.coopIncoming === null, 'reopen panel');
// frame render in joined state
if (frameCb) { const cb = frameCb; frameCb = null; cb(Date.now()); }
// Now add enough progress -> coopCheckReward grants +20 once
const def = g.coopGoal();
const stats = g.state.dailyStats[g.todayKey()] = { pets: 999, notes: 999, photos: 999, draws: 999 };
g.state.coins = 100;
g.openCoopPanel();
assert(g.state.coins === 120 && g.state.coop.rewarded === true, 'reward on reopen ' + g.state.coins);
g.closeOtherPanels(); g.openCoopPanel();
assert(g.state.coins === 120, 'reward once');
// finished incoming for another xid after already rewarded should reset rewarded properly
g.openCoopIncoming({ scene:'coop', cap:'blue', goal:def.id, mine:'1', wk:wk, xid:'cx10' });
g.finishCoopIncoming(false);
assert(g.state.coop.xid === 'cx10' && g.state.coop.rewarded === false && g.state.coop.mate === 1, 'new xid resets state ' + JSON.stringify(g.state.coop));
if (errors.length) { console.log('EXTRA ERRORS:', errors.length); errors.forEach(e=>console.log(' -',e)); process.exit(2); }
console.log('ROUND4 EXTRA OK');
