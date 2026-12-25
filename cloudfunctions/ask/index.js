// WeChat 云函数模板：ask —— 小菇 AI 慢回信
// 部署步骤见 docs/ai-backend.md；仅在 game.js 的 AI_API_BASE 配置了本函数 URL 后生效，
// 不配置则游戏完全走本地确定性回信。
//
// 依赖：npm i wx-server-sdk（用于内容安全 msgSecCheck；https 为 Node 内建，无其他三方依赖）
// 环境变量：
//   AI_KEY    OpenAI 兼容端点的 API Key（必填，缺失时直接返回 {reply:null} → 客户端回落本地回信）
//   AI_MODEL  模型名，默认 gpt-4o-mini
//   AI_URL    OpenAI 兼容端点地址，默认 https://api.openai.com/v1/chat/completions
//   AI_PROMPT system prompt 覆盖（建议延续 CAP_TONES 各款小菇人设，见 docs/ai-backend.md）
var cloud = require('wx-server-sdk');
var https = require('https');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

var SAFE_REPLY = '今天的信我慢慢看完啦，也想慢慢回你。先说一句：今天也要好好吃饭哦。';

function callLLM(prompt, userText, cb) {
  var key = process.env.AI_KEY;
  if (!key) { cb(null); return; }
  var model = process.env.AI_MODEL || 'gpt-4o-mini';
  var urlStr = process.env.AI_URL || 'https://api.openai.com/v1/chat/completions';
  var body = JSON.stringify({
    model: model,
    max_tokens: 120,
    temperature: 0.8,
    messages: [
      { role: 'system', content: prompt },
      { role: 'user', content: userText }
    ]
  });
  var u = new URL(urlStr);
  var req = https.request({
    hostname: u.hostname,
    port: u.port || 443,
    path: u.pathname + (u.search || ''),
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + key,
      'Content-Length': Buffer.byteLength(body)
    },
    timeout: 8000
  }, function (res) {
    var chunks = [];
    res.on('data', function (c) { chunks.push(c); });
    res.on('end', function () {
      try {
        var data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        var reply = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
        cb(typeof reply === 'string' ? reply.trim().slice(0, 60) : null);
      } catch (e) { cb(null); }
    });
  });
  req.on('timeout', function () { req.destroy(); cb(null); });
  req.on('error', function () { cb(null); });
  req.write(body);
  req.end();
}

// 微信内容安全：user + AI 输出全量过一遍 msgSecCheck；命中则回 SAFE_REPLY 兜底句
function secCheck(text, openid, cb) {
  try {
    cloud.openapi.security.msgSecCheck({
      openid: openid,
      content: String(text || '').slice(0, 2500)
    }).then(function (res) {
      cb(!res || res.errCode === 0 || res.errcode === 0);
    }).catch(function () { cb(false); });
  } catch (e) { cb(false); }
}

exports.main = async function (event) {
  var kind = event.kind || 'note';
  var text = String(event.text || '').slice(0, 120);
  var uid = String(event.uid || '').slice(0, 40);
  if (!text) return { reply: null };
  var prompt = process.env.AI_PROMPT || ('你是玩家养的一只小蘑菇，温柔、慢节奏、话少而暖。玩家给你写了一句便签，'
    + '请用它第一人称的口吻回一句不超过 40 字的短回信。不要客套、不要列表、不要 emoji 堆砌。');
  return new Promise(function (resolve) {
    callLLM(prompt, '[' + kind + '] ' + text, function (reply) {
      if (!reply) { resolve({ reply: null }); return; }
      secCheck(text, uid, function (userOk) {
        if (!userOk) { resolve({ reply: SAFE_REPLY }); return; }
        secCheck(reply, uid, function (replyOk) {
          resolve({ reply: replyOk ? reply : SAFE_REPLY });
        });
      });
    });
  });
};
