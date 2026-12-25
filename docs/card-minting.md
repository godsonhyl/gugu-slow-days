# 实体菇菇卡（GUGUC 卡密）

对标「一日一菇」实体卡玩的轻量离线版：实体卡片上印一串 `GUGUC-XXXXXXXX-T-YY` 卡密，玩家在游戏里扫码或手输兑换限定奖励。

## 卡密格式

```
GUGUC-<8位大写字母数字>-<1位类型>-<2位校验>
         core(8)        type(1)  check(2)
```

- `core`：8 位大写字母数字（`[0-9A-Z]`），每张卡唯一，由发行方生成。
- `type`：奖励档位，`A` / `B` / `C` / `D` 之一，见下表。
- `check`：2 位校验码 = `('0' + (hashStr(core + type) % 97)).slice(-2)`。`hashStr` 是 `game.js` 顶部的字符串哈希函数（djb2 变体，32 位带符号）。

校验逻辑在 `game.js` 的 `cardCheck(s)` 里：归一化输入（大写、忽略多余连字符与空白）→ 校验长度/字符集/类型/校验位。

## 奖励表（`CARD_REWARDS`）

| type | 奖励 | 落地 |
| --- | --- | --- |
| `A` | 金丝眼镜 | `state.cardOwned` 加 `extra-goldGlasses`，衣帽间可戴上（限定款 `extra`，金色镜框） |
| `B` | 绒绒围巾 | `state.cardOwned` 加 `scarf-velvet`，衣帽间可戴上（限定款 `scarf`，深红色） |
| `C` | 66 菇币 | `state.coins += 66` |
| `D` | 小惊喜 | `state.coins += 23`，`state.luck += 1`（上限 9） |

A/B 是**仅实体卡解锁**的限定配饰，不进好友榜进度、不影响称号点亮（`TITLES` / `CAPS` 权重均不动）。

## 兑换

- 入口：「晒一晒 → 分享码 → 我有菇菇卡」，或扫到含 `GUGUC-` 前缀的码时自动分流。
- `redeemCard(code)`：校验 → `state.cards` 去重（单卡一机一兑）→ 按类型发奖 → 存档。
- `state.cards` 最多保留最近 200 条（截断）。
- 扫码：`scanShareCode` 识别到 `GUGUC-` 前缀直接走 `redeemCard`，不再走 `handleLaunchQuery`（`parseShareCode` 加了 `scene: '__card'` 分流）。
- 手输：复用现有 `askText`（`WX.showModal` 的 `editable`）输入法，与回信 / 便签 / 称呼设置同一机制；shell 环境不支持 `showModal` 时该路径不可用，只留扫码。

## 生成卡密（线下印卡）

卡密完全可由发行方按上面的公式离线批量生成，不需要联网校验。下面是一段可直接跑的示例：

### Node

```js
function hashStr(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = (((h << 5) + h) ^ s.charCodeAt(i)) >>> 0; return h; }
var CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function cardCode(core, type) {
  var check = ('0' + (hashStr(core + type) % 97)).slice(-2);
  return 'GUGUC-' + core + '-' + type + '-' + check;
}
// 随机生成一张 A 档
var core = ''; for (var i = 0; i < 8; i++) core += CHARS[Math.floor(Math.random() * CHARS.length)];
console.log(cardCode(core, 'A'));
```

### Python

```python
def hash_str(s):
    h = 5381
    for c in s:
        h = (((h << 5) + h) ^ ord(c)) & 0xffffffff
    return h

import random, string
chars = string.digits + string.ascii_uppercase
core = ''.join(random.choice(chars) for _ in range(8))
t = 'A'
check = '%02d' % (hash_str(core + t) % 97)
print(f'GUGUC-{core}-{t}-{check}')
```

## 限制说明（如实写明）

这套卡密是**离线防伪 + 单机去重**：

- ✅ 能防"瞎编卡密"（校验位 + 字符集校验）。
- ✅ 能防"同一张卡在同一台手机上重复兑换"（`state.cards` 去重）。
- ❌ **不能防"一卡多设备"**：同一张有效卡密可以在不同手机上各兑一次。真防伪需要上线后加服务端绑定（卡密首次兑换时绑定 uid，后续拒绝），属于"上线后"工作。
- ❌ **不能防批量印刷泄露**：卡密生成在发行方本地，印卡厂一旦泄露就是整批泄露，需要发行方侧的批次管理 / 盲发流程。

上线后如果要升级到"真防伪"，roadmap：

1. 加一个 `cloudfunctions/redeem` 云函数，`redeemCard` 改为先 POST 校验（带 uid），服务端在数据库里记 `{code, uid, ts}`，重复兑换拒绝。
2. 客户端保留离线校验作为快速预检 + 网络不可用时的降级（但降级时不再 grant，只 toast「连上网再兑哦」）。
3. 印卡批次表（哪一批 core 段是有效的）由服务端维护，便于作废整批。
