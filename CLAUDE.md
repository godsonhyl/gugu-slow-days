# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

「一日一菇 · 小菇的慢日子」— a WeChat Mini Game (小游戏) drawn entirely with Canvas 2D, no bitmaps or audio. Nearly all logic lives in one ~2800-line file, `game.js`. The repository also ships a WeChat Mini Program shell (`app.js` + `pages/index/*`) that boots the same `game.js` so it can run in cloud previews where `compileType` is `miniprogram`.

## Commands

There is no package.json, build step, linter, or test suite. Verification is manual:

- **Preview (current mode: 小程序壳)**: open the repo in WeChat DevTools as a Mini Program. `project.config.json` has `compileType: "miniprogram"` and `miniprogramRoot: "./"`. Requires a Mini Program / cloud-preview-capable environment; real device features (rewarded ads, open-data friend rank, share cards) only work with a game-category AppID.
- **Native 小游戏 mode (production target)**: import as a Mini Game in WeChat DevTools, change `project.config.json` `compileType` to game (and point to a game-category AppID), add `"openDataContext": "open-data"` back to `game.json` for the friend rank.
- **Syntax check** (when Node is available): `node --check game.js app.js pages/index/index.js open-data/index.js`. Note: `node` is not installed in this environment.
- **Screenshots** (optional, not in repo): README images were produced by headless Chrome using `.weixin-minigame-helper/shots/harness.html` + `shoot.js`, which are gitignored.
- DevTools "编译" is the only real runtime check; there is no automated smoke test.

## Architecture

### Two runtimes, one game

`game.js` must run both as a native Mini Game (global `wx`, OffscreenCanvas via `wx.createCanvas`) and inside the Mini Program shell. To support both, **never call global `wx` directly in `game.js`** — always use the `WX` variable defined at the top of the file:

```js
var WX = globalThis.__guguWX || getApp().gugu.wxAdapter || wx.__guguWX || wx || {};
```

- `app.js` builds an injected adapter (`globalThis.__guguWX` and `getApp().gugu.wxAdapter`) around the host `wx`, because the host `wx` may be read-only in the Mini Program runtime. It also proxies `createCanvas` to the page's `<canvas type="2d">` node (with per-owner bound-method caching in `makeCtxProxy`), collects touch/share/`onShow` handlers, converts `share()` results from `query` to `path: '/pages/index/index?...'`, wraps `timelineHandler` via `bridge.shareTimeline()` for `onShareTimeline` (returns `{title, query, imageUrl}`), and falls back `requestAnimationFrame` to `setTimeout`. `App.onShow` and the page's `onShow`/`onLoad(options)` call `bridge.emitShow({query})` so `game.js`'s `WX.onShow` (daily refresh + launch query routing) works in shell mode.
- `pages/index/index.js` runs `require('../../game.js')` on `onLoad` (before the real canvas node exists — drawing is buffered by the proxy) and calls `bridge.attach(node)` on `onReady`; it forwards touch events via `bridge.emitTouch`, shares via `bridge.share`, and exports `onShareTimeline` → `bridge.shareTimeline()`.
- The `if (!wx.xxx) patch(...)` calls in `app.js` are a best-effort fallback; the adapter is the real mechanism. Keep `NATIVE_KEYS` in sync if `game.js` starts using a new wx API.
- `open-data/index.js` is the open-data context for the friend rank and the answer wall. `game.js` sends `{ type:'render', mode?, score, today, question, day, layout..., pixelW, pixelH }` with `openCtx.postMessage`: `requestRank(force)` (throttled to once per 3s unless `force`) draws the board, while `requestWall(force)` (throttled to once per 3s unless `force`) sends `mode:'wall'` with `wallY/wallH`; the open-data script draws onto the shared canvas (`wx.getSharedCanvas()`, sized from `pixelW/pixelH`) and the main domain renders it via `ctx.drawImage(sharedCanvas, ...)` in `drawAlbum` (rank) or clipped to `wallGeom()` in `drawWallPanel`. With `mode:'wall'` it lists today's answered friends (its own answer pinned first, friends sorted by score), hiding stale-day or unanswered rows. The board reads both `guguScore` and `guguToday` (JSON snapshot from `todaySnapshot()`: `{d,c,e,et,p,b,a}`) so each row shows the friend's收集分数 plus today's question answer / active cap / event (title from `et`, falling back to the `EVENTS` table). It degrades to a solo fallback board/wall when `getOpenDataContext` / `getFriendCloudStorage` is unavailable (shell mode).

### Immediate-mode Canvas UI (`game.js`)

There are no DOM/widget objects; every frame redraws everything:

1. `frame()` sets the transform (`dpr * K`, translate by `TOP`), resets `hotspots = []`, calls the active tab's draw function (`drawHome` / `drawBlind` / `drawNotes` / `drawAlbum`), then `drawTabbar()`, `drawParticles()`, `drawPanels(anim.t)` (overlays), `drawToast()`, and schedules the next frame. Milestone popups are queued in `milestoneQueue` and shown as `ui.panel = 'milestone'` only when no other panel is open and the box is not shaking.
2. Draw functions register hit targets with `addHot(x, y, w, h, fn)` in logical coordinates. Handlers are called with no arguments on tap; a handler with 5+ formal parameters is treated as a drag handler and receives `(0, 0, 0, 0, dy)` during touch move where `dy` is the per-move delta since the previous touch-move event (used for note-wall and term-book scrolling).
3. `hit()` scans `hotspots` in reverse (last registered wins) and `WX.onTouchEnd` invokes the handler unless the gesture moved >12px (`dragged`). Touch coordinates are divided by `K` and shifted by `-TOP`.
4. Toasts (`showToast`), particles (`burst`), and timed transitions (box shake→reveal, delayed note reply in `ui.pendingReply`) are advanced inside `frame()` using `dt`; there is no state machine library.

Layout uses a 375-wide logical coordinate system: `K = realW / 375`, `W = 375`, and `H = realH / K - TOP - BOT` where `TOP`/`BOT` come from `safeArea` with notched-screen fallbacks. Header controls stay below `y = 44` to avoid the WeChat capsule; tabbar height is `navH = 70` (declared near the top of the file before any boot-time `reportScore` callbacks), and page content must leave `navH + BOT` clear at the bottom. All shapes go through `rr()`/`fillRR()` (non-negative clamps prevent `IndexSizeError` on real Canvas), and text through `text()` / `drawTextLines()` with `FONT` (PingFang SC).

### Data and state

- Top-of-file data tables are the single source of truth for content and tuning: `C` (palette), `CAPS` (7 mushroom styles, weights, scene, `rare`), `SLOTS` (8 day periods by hour, driving home scene/mood/line from the real clock), `SCENES`, `PHOTO_SPOTS`, `QUICK_NOTES`, `REPLY_POOL`, `LIFE_EVENTS`, `BOND_LEVELS`, `DAILY_QUESTIONS`, `TERMS` (solar terms/festivals with `md`, `name`, `line`, `fx`), `VISIT_MSGS`, `LETTER_LINES`, `TERM_WISHES`, `MOMENT_LINES`, `STICKER_LINES`, `RELAY_STARTERS`, `QUIZ_BANK`. Adding a style or scene means updating these tables plus the `drawScene` branch if a new scene id is added.
- `state` is a flat object persisted as JSON under `gugu_days_save_v1` via `WX.setStorageSync`. `save()` also triggers `reportScore(false)`. Daily resets happen in `dailyRefresh()` (on boot, `WX.onShow`, and the frame loop on date rollover) by comparing `state.lastOpen` with `todayKey()`: resets `freeDraw`, `adCoinUsed`, `adNoteUsed`, grants +10 coins, updates `streak`/`lastVisitDay`, prunes `dailyAnswers` to 7 days and stale `tips` keys (`term:` / `quizReward:` / `tasks:` / `answerReward:` / `momentReward:`), clears stale `guest` and `relay`, fills replies for old unanswered notes, runs `checkMilestones()`, and queues a solar-term moment via `tipOnce('term:'+td)`. `state.seenScenes` records real-time slot scenes visited for `unlockedScenes()` (also derived from owned caps and overlapping photo spots). `state.letters` holds up to 30 received letters `{id,cap,msg,d,read,reply,kind}` (`kind:'reply'` for `letterReply`); `state.termStamps` is a list of lit term `md` keys (lit on opening the app on a term day or receiving a `termcard` share); `state.taskRewardDay` records the date the 今日约定 +12 reward was claimed. Daily 今日约定 (`dailyTasks()`/`checkDailyTasks()`) checks `dailyStats.pets>0`, `dailyAnswers[today]`, and `dailyStats.letters>0`; call `checkDailyTasks()` after petting, answering, or sending/relying a letter. First today's-question answer grants +5 coins via `tipOnce('answerReward:'+td)` and bumps `dailyStats.answers`. Moment sharing (`markMomentShared(action)`) bumps `dailyStats.moments` and grants +5 coins once per day via `tipOnce('momentReward:'+td)`; `todayMomentShared()` reads that tip.
- Determinism: the day's "今日小事件" (home) uses `hashStr(todayKey() + '|' + slotIndex)`; note replies use `hashStr(msg + todayKey())`; daily question uses `hashStr('q|'+day)`; quiz index uses `hashStr('quiz|'+day)`; compat percentage uses `60 + hashStr(pair+'|'+day) % 41`; relay starter uses `hashStr('relay|'+day)`; visit prop uses `hashStr('visit|'+day+'|'+capId)`. Keep same-day shared content deterministic.
- Gacha: `pickCap()` does cumulative weighted pick over `CAPS`; when `state.pity >= 9` it returns the first `rare` cap (hard 10th-draw guarantee), and UI "保底 N 抽" reads `state.pity`. `doDraw` increments `pity` on every non-rare draw (resets on rare) and sets `ui.revealGift = {id,cap,d}` on duplicates (shown in the reveal card with a "送给朋友" share).
- Rewarded ads: `watchAdFor(rewardFn)` only fires the reward from `onClose` when `res.isEnded` (or `res === undefined`). `AD_UNIT_REWARDED` is a placeholder and must be replaced before release. When unavailable, it toasts and does nothing.
- Sharing: `doShare(kind, extra)` builds `title` (see `shareTitle`), `query` (`scene`/`cap`/`d` plus `extra` fields, see `shareQuery`), and a 5:4 `imageUrl` from the live canvas (`toTempFilePathSync`, absent in shell); `extra.imageUrl` overrides it (posters). `handleLaunchQuery(q)` dedupes by `handledKeyFor(q)` (includes `msg`, `md`, `lid`, etc.) and routes scenes: `unlock`/`photo` (tab jump), `gift` (`openGiftPanel`/claim with `gid` dedupe), `visit` (`receiveVisit`), `letter`/`letterReply` (`receiveLetter`, dedupe by `lid`, lands on `mail`), `termcard` (`receiveTermCard`, lights `state.termStamps`, carries `wish`, lands on `incoming` kind `termcard`), `answer`, `compat`, `relay`, `quiz`, `event`, and `moment` (from `onShareTimeline` / 发朋友圈, lands on `ui.incoming` kind `moment` with `e`/`a`/`md`), and a `friendSceneHint` fallback for milestone/bond/note/report/thanks/sticker/postcard/term/daily → `ui.incoming`. `timelinePayload()` builds the `onShareTimeline` `{title, query, imageUrl}` (today's cap, answer `a`, event `e`, term `md`); `WX.showShareMenu` requests `['shareAppMessage','shareTimeline']` when `WX.onShareTimeline` exists.
- Overlay panels: `ui.panel` selects `drawShareSheet` (15 entries opened from `✦ 晒一晒`, including `发朋友圈`), `milestone`, `compat`, `relay`, `quiz`, `gift`, `visit`, `visitCompose`, `poster`, `report`, `answered`, `incoming`, `mail`, `letter`, `letterCompose`, `wall`, `termcard`, `tasks`, dispatched in `drawPanels`. Every panel draws a full-screen blocking hotspot first; close via `closeOtherPanels()` (which also clears `ui.milestone`). Posters (`openPosterPanel('sticker'|'postcard')` and `openMomentPanel()` which opens `mode:'moment'`, 280×392, deterministic line from `MOMENT_LINES` via `hashStr('moment|'+today+'|'+cap)`) record `ui.posterRect` so `posterToFile()` can crop the live canvas (moment poster exports 600×840); `shareSticker`/`sharePostcard` refuse in `IS_SHELL` mode. `savePoster()` for moment uses `saveImageToAlbum(..., onOk)` → `markMomentShared`; `shareMomentPoster()` uses `showShareImageMenu({path, success})` and falls back to album save; the moment poster also has a `分享给朋友` button that calls `doShare('moment', extra)` with the cropped `imageUrl`.
- Stats/reports: `bumpStat(key)` increments `state.dailyStats[todayKey()][key]` (keys: `pets`, `notes`, `photos`, `draws`, `letters`, `answers`, `moments`; call it in every corresponding action). `weeklyReport()` sums the trailing 7 days. `checkMilestones()` queues anniversaries `[7,30,100,365]` days and streaks `[3,7,30]` guarded by `tipOnce`.
- Bond visuals: `wearOpts(extra)` computes `grow` from `bondLevelIdx(state.petCount)`, `scarf: daysTogether() >= 7`, `bow: (state.streak||0) >= 3`; pass it to `drawMushroom` so accessories appear consistently.

## Conventions and gotchas

- Use `var` and ES5-style functions everywhere in `game.js`, `app.js`, `pages/index/index.js`, and `open-data/index.js`; the code deliberately targets older WeChat base libraries (some shell envs rely on the Proxy/typed bridging, but do not introduce modern syntax).
- All visual style changes belong in `game.js` data tables and draw functions — no image assets are used (`assets/avatar-144.png` is only a placeholder avatar).
- `reportScore(false)` success callback refreshes the rank board only when `ui.panel !== 'wall'` (otherwise it re-sends `mode:'wall'`), so saving while the wall is open does not overwrite it with the board.
- `state.adNoteBonus` was replaced by `state.adNoteUsed` in `noteLimit()` (`3 + (adNoteUsed >= 1 ? 1 : 0)`), so the daily note limit is capped at 4 and resets each day; do not reintroduce an unbounded accumulator.
- `drawGiftPanel`/`drawVisitPanel` etc. read `ui.giftPayload`, `ui.compat`, `ui.quiz`; initialize fields in `ui` and clear `ui.milestone` in `closeOtherPanels()` so a dismissed milestone does not re-open.
- Most working tree files use CRLF line endings while `HEAD` blobs are LF; plain `git diff` therefore shows whole-file rewrites. Use `git diff --ignore-cr-at-eol` to see real changes, and normalize/commit without CR so committed blobs stay LF (files already committed with LF, e.g. `game.js`, `app.js`, `open-data/index.js`, `README.md`, are now LF in the working tree too).
- `docs/screenshots/` are documentation only; screenshot tooling is gitignored and not available in this checkout.

## Pre-release config to replace

| File | Field | Current | Needed |
| --- | --- | --- | --- |
| `project.config.json` | `appid` | `wx815a2efc26867c01` (trial) | Game-category Mini Game AppID |
| `game.js` | `AD_UNIT_REWARDED` | `adunit-rewarded-placeholder` | Real `adunit-` ID from 流量主 |
| `game.json` | `openDataContext` | absent | Add `"open-data"` for real-device friend rank |
| `project.config.json` | `compileType` | `miniprogram` | `game` for native mini-game release |
