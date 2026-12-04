# GAME_PIPELINE · 《再开一局》

> 按 `minigame-skills` 的 8 阶段制作流程建档。本项目为本轮 QA 首次建档，阶段 1–7 为追认状态。

## 阶段状态（追认）

| 阶段 | 名称 | 状态 | 依据 |
|------|------|------|------|
| 1 | 玩法创意 | 已完成（本轮建档） | package.json description、TitleScreen、docs/PROMO_VIDEO_PRODUCTION_PLAN.md |
| 2 | 核心循环 | 已完成 | MatchEngine.applyCommandCard → pushEvent → PostMatchReward → 下一轮 |
| 3 | 风格与 UI | 已完成（未收口） | docs/PITCH_PRINT_ART_AND_MOTION_SPEC.md、Theme.ts |
| 4 | 庆祝演出 | 已完成（有缺口） | Motion.ts、MatchDayScreen.ts、SeasonEndScreen.ts |
| 5 | 音频 | 已完成 | SoundEngine.ts、RadioManifest.ts、28 首 m4a |
| 6 | 素材 | 已完成 | apps/steam/assets/art 493 文件 |
| 7 | 动画原则 | 已完成（部分） | Motion.ts、CanvasKit.ts |
| 8 | 雄心复盘 | **漏项** | 无四问书面回答、无重写提示词执行记录 |

一句话卖点：**3 秒成军的足球肉鸽，从草根到王朝，打完一局更强一局**（25 字内版本：3 秒成军的足球肉鸽）。

---

## 质检记录 · 2026-12-01

质检方式：按 `minigame-qa` 流程，读取 8 阶段细则逐项取证；不采信既有报告，重跑 e2e 与 UI 全量回归；证据来自源码路径+行号、素材清单、实机自动化脚本输出。

### 实机复验结果

| 测试 | 结果 | 说明 |
|------|------|------|
| `npm run cli:e2e` | **8/8 PASS** | 标题→选秀→夏窗→战术→比赛→结算→联赛全流程，ERROR_LOGS=0、MISSING_ASSETS=0 |
| `npm run cli:ui -- --no-shots` | **11/16 PASS** | 上次 7/15；5 项失败集中在「夏窗→导航→球员→比赛→收官」同一连锁段 |

> 说明：UI 回归 5 项失败均为测试脚本热区/等待条件与当前 UI 不匹配（e2e 用同一版本能正常走完对应流程），判定为**自动化脚本需同步更新**，而非游戏本体卡死；但因无法用该脚本完成全界面取证，相关项按「无法验证」处理。

### 逐阶段判定

| # | 阶段 | 状态 | 证据 | 问题 |
|---|------|------|------|------|
| 1 | 玩法创意 | 通过 | 卖点见上；核心动词唯一＝拍板出牌（`MatchDayScreen.ts:3499-3606`）；紫牛差异在玩法（球赛 10Hz 模拟+手牌+赛季 Roguelike 构筑） | 卖点此前未落盘，本轮补记 |
| 2 | 核心循环 | 通过 | 行动 `MatchEngine.ts:903` → 反馈 `:1304` → 奖励 `LeagueManager.ts:5292` → 新目标 `PostMatchReDraftScreen.ts:494`；风险回报 `directivesCatalog.ts:66`；失败归因 `OpponentScouting.ts:59-159`；重开 1 步 `SeasonEndScreen.ts:951` | 序章 5 个强制节点冻结时钟（`MatchEngine.ts:1328-1331,1698-1713`），卡住时无兜底提示；局级目标在比赛页不常驻 |
| 3 | 风格与 UI | **不通过** | 规范完整落盘（`PITCH_PRINT_ART_AND_MOTION_SPEC.md`+`Theme.ts:11-77`）；13 路由/12 screen 全覆盖、无占位 | screen 层约 1428 处硬编码 hex，`LeagueScreen.ts` 仍用规范明令禁止的 `#F2B705`/`#161E29`；3 处 <12px 小字（MetaScreen:2400/2490、PortalScreen:2960）；`clientDownloadOverlay.ts` 用 HTML DOM 弹窗，风格与 Canvas 主体断裂 |
| 4 | 庆祝演出 | **不通过** | 分级明显：进球全屏 Cut-In+慢放（`MatchDayScreen.ts:1417-1423`）、夺冠全屏剧场+彩带（`SeasonEndScreen.ts:199-258`）、小事件 toast/印章 | 连击无递增反馈（`MatchDayScreen.ts:630-642` 固定横幅）；破纪录无专门演出；结算页无分数滚动/破纪录徽章 |
| 5 | 音频 | 通过 | 28 首 m4a 电台轮播+550ms 交叉淡入（`SoundEngine.ts:613-641`）；事件音效全由 WebAudio 合成，覆盖出牌/进球/换人/翻牌/哨音等；静音三态+持久化（`GameApp.ts:209-253`）；首次交互解锁（`GameApp.ts:569`）；密钥全历史检索 0 命中 | `.gitignore` 未含 `.env*`（当前无 .env，属防御性建议） |
| 6 | 素材 | 通过 | 493 个 webp、无占位图、同名混用 0 组；最大单张 796KB（`app_icon_mac.png`）；动效全代码驱动，无帧动画文件 | 无 |
| 7 | 动画原则 | **不通过** | 缓入缓出（5 个 easing，`Motion.ts:11-36`）、时间节奏（45ms 顿帧 `MatchDayScreen.ts:655`）、夸张、扎实造型（等比 scale+HiDPI）证据完整 | 12 条中 8 条仅部分符合：无体积守恒 X/Y 反向缩放、无输入缓冲/土狼时间、无急停余动、飘字直线非弧线、无跑动尘土/待机眨眼、剪影可分无验收证据 |
| 8 | 雄心复盘 | **漏项** | — | 无四问书面回答、无重写提示词及执行记录；第三方证据缺真人盲测/试玩录像、缺真机帧率实测（现有截图与审计报告均为开发流程自产） |

### 基础项

| 子项 | 状态 | 证据/问题 |
|------|------|-----------|
| 完整流程 | 通过 | e2e 8/8，标题→结算无卡死 |
| 性能 | 无法验证 | 无真机 FPS 数值报告；仅有 60fps 设计红线 |
| 输入 | 通过 | Pointer Events 统一触屏/键鼠（`main.ts:498-561`），移动端热区 44px（`CanvasKit.ts:44-58`） |
| 适配 | 通过 | IS_MOBILE 分支、动态视口、HiDPI、横竖屏重算（`Theme.ts:6-9,79-127`、`main.ts:36-82`） |
| 报错 | 通过 | e2e ERROR_LOGS=0 |
| 失焦 | 不通过 | 音频在 `visibilitychange` 暂停（`SoundEngine.ts:176-198`），但游戏逻辑不显式暂停、无 `window blur` 处理；仅靠 rAF 停帧+dt 钳位 |

### 质检结论

**不可发布（3 项不通过，2 项漏项）**

需说明判定口径：本 skill 面向「从零制作的小游戏」全流程建档检查。`不通过/漏项` 中，阶段 8 与建档类属于**流程记录缺失**，并非游戏缺陷；真正影响体验的缺陷集中在**阶段 3 色板收口、阶段 4 反馈完整性、阶段 7 动画细节、失焦暂停**四项。

### 修复清单（按阶段顺序）

1. **[阶段 1]** 本文件已建立建档骨架；补齐阶段 2–7 的实际制作记录。
2. **[阶段 3]** `LeagueScreen.ts` 中 `#F2B705`/`#2EB872`/`#161E29` 等禁色替换为 `THEME` token；全局收敛 1428 处硬编码 hex。
3. **[阶段 3]** `MetaScreen.ts:2400/2490`、`PortalScreen.ts:2960` 三处 <12px 字提升到 12px 硬下限。
4. **[阶段 3]** `clientDownloadOverlay.ts` 的 DOM 弹窗改为 Canvas 绘制，或明确登记为"系统外壳例外"并统一样式。
5. **[阶段 4]** 连击按次数递增音高/粒子/数字；结算页增加破纪录徽章与数值滚动。
6. **[阶段 7]** 补体积守恒挤压、输入缓冲、急停余动、弧线飘字、待机次要动作；补一轮剪影可分验收。
7. **[基础项]** `visibilitychange`/`blur` 时显式暂停比赛时钟并登记恢复状态。
8. **[基础项]** 补真机帧率实测报告（在目标设备上跑比赛高峰 3 分钟记录 FPS）。
9. **[阶段 8]** 书面回答雄心四问，产出并执行重写提示词，补第三方证据（真人盲测录屏/真机数据）。
10. **[基础项]** 更新 `capture_ui_all.mjs` 中失效的热区/等待条件，使全界面回归回到全绿，以便后续 QA 可完整取证。
