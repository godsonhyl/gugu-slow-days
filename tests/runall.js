const { execFileSync } = require('child_process');
const path = require('path');
const NODE = process.execPath; // 当前 node 可执行文件，跨平台（不再写死 Linux 绝对路径）
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const tests = [
  'gugu_test','gugu_round3_test','gugu_round4_test','gugu_round4_extra','gugu_round4_screens',
  'gugu_round5_test','gugu_round5_screens','gugu_moments_test','gugu_review_test','gugu_sharecard_test',
  'gugu_round6_test','gugu_round6_screens','gugu_round7_test','gugu_round7_screens',
  'gugu_round8_test','gugu_round8_screens','gugu_round9_test','gugu_round9_screens',
  'gugu_round10_test','gugu_round10_screens','gugu_round11_test','gugu_round11_screens',
  'gugu_round12_test','gugu_round12_screens','gugu_round13_test','gugu_round13_screens',
  'gugu_round14_test','gugu_round14_screens','gugu_round15_test','gugu_round15_screens',
  'gugu_round16_test','gugu_round16_screens','gugu_round17_test','gugu_round17_screens',
  'gugu_round18_test','gugu_round18_screens','gugu_round19_test','gugu_round19_screens',
  'gugu_round20_test','gugu_round20_screens','gugu_moments_screens','gugu_es5_audit',
  'gugu_round21_test','gugu_round21_screens',
  'gugu_round22_test','gugu_round22_screens',
  'gugu_round23_test','gugu_round23_screens',
  'gugu_round24_test','gugu_round24_screens',
  'gugu_round25_test','gugu_round25_screens',
  'gugu_round26_test','gugu_round26_screens',
  'gugu_round27_test','gugu_round27_screens',
  'gugu_round28_test','gugu_round28_screens',
  'gugu_round29_test','gugu_round29_screens',
  'gugu_round30_test','gugu_round30_screens',
  'gugu_round31_test','gugu_round31_screens',
  'gugu_round32_test','gugu_round32_screens',
  'gugu_round33_test','gugu_round33_screens',
  'gugu_round34_test','gugu_round34_screens',
  'gugu_round35_test','gugu_round35_screens',
  'gugu_round36_test','gugu_round36_screens',
  'gugu_round37_test','gugu_round37_screens',
  'gugu_round38_test','gugu_round38_screens',
  'gugu_round39_test','gugu_round39_screens',
  'gugu_round40_test','gugu_round40_screens',
  'gugu_round41_test','gugu_round41_screens',
  'gugu_round42_test',
  'gugu_round43_test',
  'gugu_round44_test','gugu_round44_screens',
  'gugu_round45_test','gugu_round45_screens',
  'gugu_round46_test','gugu_round46_screens',
  'gugu_round47_test','gugu_round47_screens',
  'gugu_round48_test','gugu_round48_screens',
  'gugu_round49_test','gugu_round49_screens',
  'gugu_round50_test','gugu_round50_screens',
  'gugu_round51_test','gugu_round51_screens',
  'gugu_round52_test','gugu_round52_screens',
  'gugu_round53_test','gugu_round53_screens',
  'gugu_round54_test','gugu_round54_screens',
  'gugu_round55_test'
];
let fail = 0;
for (const t of tests) {
  const file = path.join(__dirname, t + '.js');
  try {
    const out = execFileSync(NODE, [file, ROOT], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const lines = out.trim().split('\n');
    const okLine = lines.find(l => /OK/.test(l));
    const badLine = lines.find(l => /^FAIL/.test(l));
    if (badLine) { console.log('FAIL ' + t + ' (:: ' + badLine + ')'); fail++; }
    else { console.log('ok  ' + t + (okLine ? ' :: ' + okLine : '')); }
  } catch (e) {
    const out = (e.stdout || '') + (e.stderr || '');
    const last = out.trim().split('\n').pop();
    console.log('FAIL ' + t + ' (exit ' + e.status + ') :: ' + last.substring(0, 160));
    fail++;
  }
}
// opendata needs the open-data path as argv[2]
try {
  const out = execFileSync(NODE, [path.join(__dirname, 'gugu_opendata_test.js'), path.join(ROOT, 'open-data/index.js')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const last = out.trim().split('\n').pop();
  if (/OK/i.test(last)) console.log('ok  gugu_opendata_test');
  else { console.log('FAIL gugu_opendata_test :: ' + last); fail++; }
} catch (e) {
  const out = (e.stdout || '') + (e.stderr || '');
  console.log('FAIL gugu_opendata_test :: ' + out.trim().split('\n').pop());
  fail++;
}
console.log('FAILCOUNT=' + fail);
process.exit(fail ? 1 : 0);
