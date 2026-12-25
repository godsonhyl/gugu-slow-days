# AI 慢回信（可选后端）

「小菇的慢日子」默认是纯本地小游戏，回信全部由 `game.js` 里的 `replyFor` 确定性生成（按当前小菇口吻 `CAP_TONES` + 当天 + 原文哈希取一句）。**不配置任何后端时，回信行为与历史版本逐字节一致。**

如果想让小菇的回信更像"手写"，可以接一个云端大模型，让 AI 按蘑菇人设回信。这是一条**完全可选**的接线，下面是部署步骤。

## 1. 开通微信云开发

- 在微信开发者工具里打开「云开发」面板，新建一个环境（记下环境 ID，形如 `gugu-xxxxx`）。
- 在 `project.config.json` 里把 `cloudfunctionRoot` 指向 `cloudfunctions/`（或手动上传函数）。
- 在云开发后台「设置 → 权限设置」里把 `ask` 函数设为 `所有用户可访问`（匿名调用即可，回信不需要登录态）。

## 2. 部署 ask 云函数

本仓库已带模板 `cloudfunctions/ask/index.js`：

- 依赖：`wx-server-sdk`（用于微信内容安全 `msgSecCheck`）。在函数目录执行 `npm i wx-server-sdk@latest` 后上传部署。
- 零其他第三方依赖（`https` 为 Node 内建）。

在云开发「云函数 → ask → 配置」里设置环境变量：

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `AI_KEY` | 是 | OpenAI 兼容端点的 API Key。缺失时函数直接返回 `{reply:null}`，客户端回落本地 `replyFor`。 |
| `AI_URL` | 否 | OpenAI 兼容端点地址，默认 `https://api.openai.com/v1/chat/completions`。可换成任何兼容端点。 |
| `AI_MODEL` | 否 | 模型名，默认 `gpt-4o-mini`。 |
| `AI_PROMPT` | 否 | 覆盖 system prompt。建议延续蘑菇人设（见下）。 |

部署后拿到函数的 HTTP 触发 URL（形如 `https://<env>.tcb.qcloud.la/ask`）。

## 3. 在 game.js 里填上 URL

```js
var AI_API_BASE = 'https://<env>.tcb.qcloud.la/ask';
```

填上后，玩家寄出的便签会先等 2 秒（现有 `ui.pendingReply` 延迟），然后 POST 到这个 URL；成功就把 AI 回的文本填进 `note.reply`，失败/超时/未配置则自动回落 `replyFor` 的确定性台词。**游戏其他部分不受任何影响。**

> 留空 `AI_API_BASE = ''` 即可随时关闭 AI，回到纯本地。

## 4. Prompt 设计建议

模板默认 prompt：

> 你是玩家养的一只小蘑菇，温柔、慢节奏、话少而暖。玩家给你写了一句便签，请用它第一人称的口吻回一句不超过 40 字的短回信。不要客套、不要列表、不要 emoji 堆砌。

如果想按当前小菇品种细分口吻（延续 `CAP_TONES` 人设），可在客户端 POST 时把品种 id 也带上，或在 `AI_PROMPT` 里列 7 款人设：

- 莓果菇（爱做饭）：灶台、汤、热气
- 晴空菇（爱散步）：数云、风
- 薰衣菇（爱发呆）：看海、风停
- 奶黄菇（爱晒太阳）：晒光、暖烘烘
- 苔苔菇（爱探险）：怪石头、松果
- 桃桃菇（爱写便签）：折纸条
- 星夜菇（话很少）：装星星、安静

客户端传给云函数的字段是 `{v, kind, text, uid}`，可在 `askAI` 里按需扩展一个 `capId` 字段并拼进 prompt（本模板未实现，留给运营按需接线）。

## 5. 内容安全

模板里对**玩家输入**和**AI 输出**都调用了微信内容安全接口 `cloud.openapi.security.msgSecCheck`：

- 命中违规 → 回信置为安全兜底句（`SAFE_REPLY`）。
- 这一步是必须的：小游戏文本类 AI 输出过审时会被检查，不能裸跑第三方模型。

## 6. 费用提醒

- 每条便签一次大模型调用（`max_tokens: 120`，温度 0.8）。按玩家日均 1–3 张便签估算，月活 1 万的量级月成本通常在百元内，但仍请按实际模型定价核算。
- 云函数调用次数本身也计费，建议在客户端做最小节流（现有 `noteLimit` 每日 3–4 张已经够省）。

## 7. 离线 / 网络异常

- `AI_API_BASE` 为空 → `askAI` 同步回调 `null`，回信完全走本地 `replyFor`。
- 请求失败 / 超时（6 秒）/ 内容安全拦截 → 回调 `null`，`note.reply` 落 `replyFor(text)`。
- 请求挂起时用户关掉 app，`note.reply` 仍为空；第二天 `dailyRefresh` 的「补上昨天未回的便签」会兜底补本地回信（`note.aiPend` 也被清掉）。这条退化路径保证 AI 慢回信永远不会让一封信永久无回信。
