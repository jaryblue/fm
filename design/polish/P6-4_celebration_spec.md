# P6-4 庆祝演出补齐规格 · 《再开一局 / FM-League》

| 项 | 值 |
|---|---|
| 任务 | P6-T2（阶段 4「庆祝演出」缺口补齐） |
| 角色 | design-strategist（文策渊）· 玩法反馈与 UX 设计方向 |
| 状态 | **规格定稿，待主理人审批 / engineering-lead 落地** |
| 适用基准 | `1280×720` 唯一设计坐标；PITCH PRINT v1.0（`docs/PITCH_PRINT_ART_AND_MOTION_SPEC.md`） |
| 本轮约束 | 本文件为唯一交付物；**不改任何 `.ts/.js/.mjs`、不 commit、不发版** |
| 证据基线 | `GAME_PIPELINE.md:42,71`；源码实测（2026-12-04） |

> **路径修正**：派单写的是 `apps/steam/src/...`，实测源码位于 `packages/game-ui/src/`。本文所有行号以实际路径为准。

---

## 0. 证据基线：现有实现 vs QA 判定（重要，避免重复造轮子）

QA 报告判定阶段 4 不通过，列了 3 个缺口。逐条回源码取证后，**缺口比 QA 描述更窄**，已有可复用基础如下。engineering-lead 请按「补齐 + 升级」而非「从零实现」理解本规格。

| QA 缺口 | 实测已有 | 真实缺口 |
|---|---|---|
| 连击无递增反馈（`MatchDayScreen.ts:630-642` 固定横幅） | ① `matchComboStreak` 计数与重置已在 `MatchDayScreen.ts:101,611-624,711-738,914-915,1060-1061`<br>② **音高已递增**：`SoundEngine.ts:2117-2137`，`pitchMul = 2^(min(5,comboCount)×2/12)`，combo≥2 追加 880Hz 音、`gain` 随连击放大<br>③ 顿帧/冲击/涟漪半径/涟漪颜色**已分级**（`:613,614,618,621`、`:713,714,718,721`）<br>④ 横幅文本已带 `×{n}`（`i18n/zh-CN.ts:2639,2644`） | **数字本体没有视觉递级**：`×N` 固定在 `520×32` 横幅里、字号 `12.5px`（`:3085-3096`）；无粒子爆发、无字号/缩放递增、无档位色彩语义 |
| 破纪录无专门演出 | ① 判定已有：`SeasonEndScreen.ts:486-489` 用 `hallOfFame.records` 比 `points`/`gf`<br>② i18n 已有：`season_end.rec_pts/rec_gf/record_badge`（`zh-CN.ts:596-597,633`）<br>③ 静态徽章已有：`:548-549`、`:744` | **没有"演出"**：只有静态 `drawBadge`；且与夺冠剧场无差异化设计 |
| 结算页无分数滚动/破纪录徽章 | ① 赛后比分滚动已有：`PostMatchReDraftScreen.ts:520-522,705-706`（0.35s `easeOutCubic`）<br>② MVP 评分滚动已有：`:849`<br>③ 赛季积分滚动已有：`SeasonEndScreen.ts:484-485`（0.9s `easeOutCubic`）<br>④ 赛季破纪录徽章已有（见上） | ① 赛后页**无破纪录徽章**；② 滚动是单段线性感、无收尾峰值；③ `gf/ga` 不滚动；④ 徽章无"砸落"仪式 |

**结论**：本轮只补 4 件事 —— (a) 连击数字/粒子递级；(b) 破纪录仪式演出；(c) 赛后页徽章与两段式滚动；(d) 三者的互斥仲裁。音高、判定、存档结构均**不动**。

---

## 1. 全局设计约束（不可越线）

1. **MangaCutIn 红线**：`docs/PITCH_PRINT_ART_AND_MOTION_SPEC.md:130` 规定 `MangaCutIn` **严格限定仅限进球 / 招牌绝技 / 夺冠**。→ 连击、破纪录**一律不得**用 `MangaCutIn`；破纪录走独立仪式（见 §3）。
2. **信号色 10% 纪律**（规范 §1.1）：高连击不得满屏金/黄。递级只用单一主色 + 硬阴影，禁止大半径发光。
3. **60fps 红线**：禁止 `ctx.filter`、禁止每帧 `shadowBlur`；粒子总数 `<= 40`（`CanvasKit.ts:1482` `MAX_PARTICLES`）。
4. **可打断**：所有演出点击秒跳；同一次点击只消费一个演出（见 §5 仲裁）。
5. **文案下限**：所有新增文本 `>= 12px`（`MICRO` 硬下限），主数字用 `FONT.HERO_NUM`（32~48px）。
6. **零核心改动**：不得改 `packages/core/` 的存档结构、胜负判定、经济公式；本规格不引入新的资源产出。

---

## 2. 连击递增反馈（Combo Escalation）

### 2.1 目标与范围

核心动词是「拍板出牌」（`GAME_PIPELINE.md:39`）。连击是这一动词的高频即时反馈，本项是**爽感密度提升最大**的一项。仅加视觉层与粒子层，**音高逻辑沿用 `SoundEngine.playCommandCard` 现成实现**。

### 2.2 连击口径

- 计数源：`matchComboStreak`，由 `res.comboActivated`（引擎判定）或 V6 检查点 `segPlaysNow >= 2` 递增（`MatchDayScreen.ts:611-624,710-723`）。
- 重置：进入/重置比赛时归零（`:914-915,1060-1061`）。**这是场内连击，不是跨场连胜**。
- 不改触发条件、不改计数阈值 —— 避免主导策略（更Low成本卡刷连击）与经济失衡。

### 2.3 分级表（触发条件 / 音高 / 粒子 / 数字缩放）

| 档 | 触发条件 | 音高倍率（现有，不外改） | 新增粒子数 | `×N` 基准字号 | `ValuePulse` 峰值 | 主色（THEME token） | 数字持续 | 震屏 |
|---|---|---|---|---|---|---|---|---|
| T0 单拍 | combo = 0 / 1 | 1.00× | 0 | — | — | — | — | 沿用现状 |
| T1 连锁 | combo = 2 | 1.26×（+4 半音） | 8 | 34px | 1.16 | `VIOLET #7C3AED` | 0.70s | 沿用 `onImpact` |
| T2 沸腾 | combo = 3~4 | 1.41×~1.59×（+6~8 半音） | 14 | 40px | 1.20 | `BRASS #D8A842` | 0.85s | + `ScreenShake(2, 0.08)` |
| T3 超载 | combo ≥ 5 | 1.78×（现有封顶于 5） | 20 | 46px | 1.22 | `VERMILION #E03A2E` + `LIME` 描边 | 1.00s | + `ScreenShake(3.5, 0.12)` |

- 粒子数上限 20 < `MAX_PARTICLES=40`，且须满足 §5 互斥（进球 Cut-In 期间为 0）。
- 音高封顶 5 是**现有行为**，T3 不追加音高层（避免刺耳）；如主理人要求 T3 再升调，见开放问题 Q3。
- 颜色改用 THEME token 而非现状硬编码 `#FDE047/#F472B6/#C084FC`（`:618,718,724,627,735`）—— 后者偏离 PITCH PRINT 信号色，属**支柱漂移**。

### 2.4 与现有固定横幅的关系：**叠加，不替换**

- **保留** `cardBanner`（`520×32`，文本含 `×{n}`）作为语义行。理由：该字段被折扣、词条、侦察共振等多种事件共用（`:625-629,725-737,1426,1500,...`），替换会丢语义并造成文案碰撞。
- **叠加**一个独立连击数字徽记 `comboFx`，绘制在 `cardBanner` 文本之后：
  - 锚点 `(372, 96)` 右对齐、`textBaseline='middle'`（横幅左边缘 `x=380`，见 `:3087`）；长文本扩宽时随 `bannerLeft - 12` 联动。
  - 绘制顺序：先 `drawTranslucentBroadcastBar` → 再 banner 文本 → **最后**画徽记（否则被横幅盖住）。
  - 横幅保持 `2.6s` 不变；徽记独立生命周期（见下表），淡出用 `Math.min(1, timer/0.3)` 对齐现有横幅淡出。
- **禁止**出现第二条全宽横幅（认知过载）。

### 2.5 状态机：`idle → trigger → play → fallback → idle`

| 状态 | 进入条件 | 行为 | 退出 |
|---|---|---|---|
| `idle` | 初始 / 演出结束 | 不绘制徽记、不占粒子预算 | combo 事件到达 |
| `trigger` | `comboActivated && combo>=2`，且未处于 §5 互斥窗口 | 读 `comboTier` → 查 §2.3 表；预留粒子预算；`ValuePulse.trigger()`；`SoundEngine.playCommandCard(...,tier)`（已有） | 同帧进入 `play` |
| `play` | trigger 完成 | 每帧 `update(dt)`；`ValuePulse.getScale()` 缩放 `×N`；`isFlash()` 时前 80ms 用 `THEME.LIME` 高亮；`ParticleSystem.burst` 一次性爆发 | `timer >= duration` 或点击打断 |
| `fallback` | ① 进球 Cut-In 活跃 ② `goalReplay.isPlaying()` ③ 性能降级 ④ combo<2 | 吞掉粒子/震屏/音高附加；只写 `matchComboStreak` 与 banner 文本；数字徽记不绘制 | 条件解除回 `idle`（**不补播**，防认知过载） |

- 新增字段建议：`private comboFx: { tier: number; timer: number; maxTimer: number } | null = null`（挂在 `MatchDayScreen`，与 `cardBanner` 并列于 `:100`）。
- 在 `update()` 的 `cardBanner.timer` 递减处（`:1278-1280`）同步递减 `comboFx.timer`；在 `reset()`/进入比赛处（`:914-915,1060-1061`）一并清空。

### 2.6 参数表

| 参数 | 值 | 单位/备注 |
|---|---|---|
| `T1/T2/T3.duration` | 0.70 / 0.85 / 1.00 | 秒 |
| `baseFont` | 34 / 40 / 46 | px（PITCH PRINT `HERO_NUM` 32~48 内） |
| `pulsePeak` | 1.16 / 1.20 / 1.22 | 倍（`ValuePulse` 峰值，可给其加可选参数，默认 1.22 保持兼容） |
| `burstCount` | 8 / 14 / 20 | 枚（硬边方/三角，复用 `ParticleSystem`） |
| `flashWindow` | 0.08 | 秒（`ValuePulse.isFlash()` 已有） |
| `anchor` | (372, 96) | px，右对齐 |
| `shake` | 0 / (2,0.08) / (3.5,0.12) | (强度, 秒) |

### 2.7 降级方案

- **性能不足**（低端机 / 测试低帧标志）：粒子数减半（T1→4、T2→7、T3→10），`pulsePeak` 钳到 1.10，取消 `ScreenShake`；数字与色彩**必须保留**（反馈底线）。
- **静音**（`SoundEngine.audioMode === 'muted' | 'sfx_only'`）：`SoundEngine` 内部已自行短路，UI 无需分支；视觉全量保留。
- **数据缺失**（combo=0/1）：走 `fallback`，不显示徽记，不报错。
- **粒子预算已满**：`ParticleSystem.burst` 自带 `budget` 钳制（`CanvasKit.ts:1488-1489`），直接调用即可，无需额外判断。

### 2.8 复用清单

`ValuePulse`（`Motion.ts:241-272`）、`ScreenShake`（`:166-192`）、`easeOutCubic`（`:12-15`）、`ParticleSystem.burst`（`CanvasKit.ts:1484-1508`）、`drawText`（`FONT.HERO_NUM`）、`THEME` token、`SoundEngine.playCommandCard`（`SoundEngine.ts:2117`）。

### 2.9 验收标准

1. 连续拍板 2/3/5 张时，数字 `×N` 与字号/色彩出现可辨识三档差异。
2. 音高随连击上行的既有行为**不被破坏**（回归听测 T0→T3）。
3. 进球 Cut-In 活跃期间无连击粒子/徽记叠加；Cut-In 关闭后不出现补播堆积。
4. 全比赛 3 分钟峰值帧率无掉帧到 60fps 以下（`ctx.filter`/`shadowBlur` 零新增）。
5. 三档文案与数字不全被横幅遮挡；`>=12px` 检查通过。

---

## 3. 破纪录专项演出（Record Breakthrough）

### 3.1 「破纪录」定义（必须先定口径）

| 类型 | 精确口径 | 数据源 | 归属屏幕 | 本轮 |
|---|---|---|---|---|
| **R1 历史最高（队史赛季纪录）** | 当前赛季 `summary.points` 或 `summary.gf` **严格大于**所有 `seasonNumber < 当前` 的历史记录的同类最大值 | `hallOfFame.records`（`types.ts:898-912`、`SeasonSummary:842-860`）；判定逻辑已在 `SeasonEndScreen.ts:486-489` | SeasonEndScreen | ✅ **做**（复用判定，零核心改动） |
| **R2 赛季最佳（当赛季单场新高）** | 本场我方进球数 > 本会话已记录的赛季最高单场 | session-only 变量，**不落盘、跨存档重启丢失** | PostMatchReDraftScreen | ⚠️ 只给徽章，不做全演出（见 §4.3） |
| **R3 单场得分历史纪录** | 单场进球数的历史最高 | `HallOfFameData.bestSingleMatchGoals`（已新增） | 两屏 | ✅ **追认：本轮已实现**（主理人亲自实施，见 §10） |

> **口径（已定稿）**：MVP 认 **R1**（队史赛季纪录，有持久化数据支撑）+ **R3**（队史单场纪录，2026-12-04 经主理人追认本轮已实现，见 §10）。R2 作为 session 级轻量彩蛋。三者的存档/演出实现状态见 §10 决策记录。

### 3.2 触发时机与前置门

- 时机：`enterTimer >= 0.95s`（等积分滚动 `0.9s` 结束后再起，见 `SeasonEndScreen.ts:484`），且 R1 命中。
- **让位规则**：`isGlory`（夺冠/升级，`SeasonEndScreen.ts:184-186,107-113`）为真时**完全抑制**本演出，只保留静态徽章。避免与夺冠剧场雷同 + 情绪过载。
- 首赛季无历史记录时 `priorRecords.length === 0`，现有判定天然不触发，无需额外保护（`:487`）。

### 3.3 演出组合与差异化（对比夺冠剧场）

| 维度 | 夺冠剧场（现状，`:204-263`） | 破纪录专项（新增） |
|---|---|---|
| 画布 | 全屏 16:9 插画 Ken Burns + 2.35:1 黑边 + 底部渐晕 | **中部暖纸"号外"卡 ≈520×180**，不全屏、不加黑边 |
| 粒子 | 24 枚飘落彩带（手写循环 `:246-262`） | 12~20 枚黄铜硬边纸屑，走 `ParticleSystem.burst` |
| 主色 | `GOLD_LIGHT` / `VERMILION`，非荣耀结局冷暗调 | `BRASS` + `PAPER_CREAM` + `VERMILION` 印章 |
| 缓动 | 缓慢推镜 `enterTimer×0.0045` | `StampSlam` 1.48→1.0（180ms）+ 卡片 `scale 1.14→1.0`（260ms `easeOutBack`） |
| 音效 | `SoundEngine.playFanfare()`（`:109`） | `playCraftSuccess()` → 错峰 0.18s `playBreakthrough()`；**禁用 `playFanfare`** |
| 时长 | 常驻 theater 视图，无明确终点 | **1.1s，点击秒跳** |
| 文本 | 剧情大标题 | 号外标题 `队史新高！` + 副行 `积分 {points} / 进球 {gf}` + 红章 `破纪录 ★` |
| 互斥 | 高优先级 | 让位：`isGlory` 为真 → 只显示静态徽章 |

> 差异化设计依据：夺冠是**全屏叙事**（Ken Burns + 彩带 + 黑边 + 号角），破纪录是**档案仪式**（暖纸印章 + 黄铜扫光 + 上行琶音）。形态、音型、时长、触发点全不同，杜绝雷同。

### 3.4 状态机：`idle → trigger → play → fallback → idle`

| 状态 | 进入条件 | 行为 | 退出 |
|---|---|---|---|
| `idle` | 初始 / `resetIntro()`（`:45-54`） | 不绘制 | R1 命中且门控通过 |
| `trigger` | `enterTimer>=0.95 && R1 && !isGlory && !recordFxDone` | 锁定 `recordFxDone=true`（防重入）；选主文案（积分优先于进球，与 `:489` 一致）；`StampSlam.trigger()` | 同帧 `play` |
| `play` | trigger 完成 | 0~180ms 印章砸落；180~440ms 卡片回弹；440~1100ms 停留 + `drawFoilShimmer` 单道扫光；粒子在 180ms 一次性爆发 | `timer>=1.1` 或点击 |
| `fallback` | ① `isGlory` ② `muted` ③ 性能降级 ④ 无历史记录 | 跳过仪式，直接保留现有静态 `drawBadge`（`:548-549,744`）；`recordFxDone=true` | 回 `idle` |

- 新增字段建议（挂 `SeasonEndScreen`，与 `ceremonyBurstDone` 并列于 `:39`）：`private recordFxDone = false; private recordFxTimer = 0;`。`resetIntro()` 中一并清零。

### 3.5 参数表

| 参数 | 值 | 备注 |
|---|---|---|
| 触发时刻 | `enterTimer >= 0.95` | 秒 |
| 总时长 | 1.10 | 秒，点击秒跳 |
| 印章砸落 | 0.18 | 秒，`easeOutBack` |
| 卡片回弹 | 0.26 | 秒，`easeOutBack`，1.14→1.0 |
| 扫光 | 0.35 | 秒，单道，复用 `drawFoilShimmer` |
| 粒子 | 12~20 | 枚，`BRASS` / `GOLD_HOT` |
| 卡片盒 | 520×180 | px，居中 `(380, 270)` |
| 标题字号 | 28~32 | px（`HEADLINE`） |
| 数字字号 | 40 | px（`HERO_NUM`） |
| 徽章字号 | 13.5 | px（`LABEL`） |

### 3.6 降级方案

- **性能不足**：粒子归零、扫光关闭、卡片回弹缩到 0.14s；保留印章 + 数字 + 徽章。
- **静音**：视觉全量保留，`SoundEngine` 已处理静音短路。
- **与夺冠同屏**：强制走 `fallback`（静态徽章），不叠加两层演出。
- **首赛季 / 无记录**：走 `fallback`，不显示"破纪录"文案（避免误导）。

### 3.7 复用清单

`StampSlam`（`Motion.ts:197-236`）、`easeOutBack`（`:32-37`）、`drawPrintCard` / `drawStamp` / `drawFoilShimmer` / `drawBadge`（`CanvasKit.ts`）、`ParticleSystem.burst`、`SoundEngine.playCraftSuccess`（`:2139-2155`）/ `playBreakthrough`（`:2157-2173`）、现有 i18n `season_end.rec_pts/rec_gf/record_badge`。

### 3.8 验收标准

1. R1 命中且非夺冠时，1.1s 仪式完整播放；点击可秒跳。
2. 夺冠 / 升级赛季只出现静态徽章，**无**全屏二次演出（无雷同）。
3. 首赛季零历史记录时不触发。
4. 破纪录文案与 `SeasonEndScreen.ts:489` 的 `recordLabel` 口径一致（积分优先、进球次之）。
5. 不新增 `ctx.filter` / 每帧 `shadowBlur`；粒子峰值 `<=40`。

---

## 4. 结算页数值滚动 + 破纪录徽章

覆盖两屏：`PostMatchReDraftScreen`（赛后战报，每场）与 `SeasonEndScreen` desk（赛季结算，每赛季）。

### 4.1 滚动曲线与时长（升级现有单段为两段式）

**统一两段式公式**（单位：秒，`p` 为显示值占终值比例）：

```
设 D = 总时长, A = 0.52×D（快速段）, B = D − A（缓停段）
t ∈ [0, A):   p = 0.86 × easeOutCubic(t / A)
t ∈ [A, D]:   p = 0.86 + 0.14 × easeOutCubic((t − A) / B)
t >= D:       p = 1（强制写终值，消除 round 漂移）
```

| 屏幕 | 字段 | 现状 | 新 D | 错峰 | 备注 |
|---|---|---|---|---|---|
| PostMatch | 比分 `homeScore/awayScore`（`:705-706`） | 0.35s 单段 | **0.62s** | away +0.08s | 终值时对 `ValuePulse.trigger()` 一次（比分框 `:707-713`） |
| PostMatch | MVP 评分（`:849`） | 随 `pMvp` | **0.62s** | +0.10s | 保留 `toFixed(1)` |
| SeasonEnd | 积分 `points`（`:484-485`） | 0.9s 单段 | **0.9s（保留）** | — | 套两段式，收尾更有力 |
| SeasonEnd | `gf` / `ga` | 静态 | **0.9s** | gf +0.12s / ga +0.20s | 新增滚动，与 `points` 同步收尾 |

- 沿用 `easeOutCubic`（`Motion.ts:12-15`），不引入新缓动函数。
- 终值强制赋值必须在 `p>=1` 分支，避免 `Math.round(score × 0.999)` 少 1。

### 4.2 破纪录徽章：出现条件与位置

| 屏幕 | 徽章 | 条件 | 位置 / 时机 |
|---|---|---|---|
| PostMatch | `pm.record_badge`（新 i18n key） | R2（本会话赛季单场新高）命中；R3 未落盘故不判 | 比分框右侧 `(478, 108)`，尺寸 ≈92×22；在比分滚动 `t>=0.62` 时 `StampSlam` 砸下 |
| SeasonEnd desk | 复用 `season_end.record_badge` | R1 命中（既有 `:489`） | 复用既有位置 `:548-549` / `:744`；把静态 `drawBadge` 换成 `StampSlam` 驱动（180ms） |

- 徽章与既有标签区不重叠：PostMatch 顶部标签在 `x=32..~390, y=84`（`:690-692`），比分框 `x=342..470, y=100..146`（`:707`）；徽章放 `x=478` 起，避开客队队徽 `x=662`（`:723`）。
- 徽章层级：绘制在比分框之后、任何弹窗之前；`z` 序低于 modal。

### 4.3 状态机（两屏共用一套）：`idle → trigger → play → fallback → idle`

| 状态 | 进入条件 | 行为 | 退出 |
|---|---|---|---|
| `idle` | `setLastMatch()`（PostMatch `:84-99`）/ `resetIntro()`（SeasonEnd `:45-54`） | 计时器清零、徽章未命中 | 屏进入 |
| `trigger` | 首帧 `render` 或 `recapEnterTimer` 起算 | 缓存终值；判定 R1/R2；初始化两段曲线参数 | 同帧 `play` |
| `play` | trigger 完成 | 每帧按 §4.1 算 `p` 并绘制；终值时触发 `ValuePulse` + 徽章 `StampSlam` | `t>=D` 或点击跳过 |
| `fallback` | ① 无记录 ② 静音 ③ 性能降级 ④ 点击提前跳过 | 直接写终值、跳过扫光/粒子；**徽章仍显示**（徽章是信息，不是特效） | 回 `idle` |

- 点击跳过：在滚动区域/整屏点击时把 `t` 直接置 `D`，保留徽章；不得因跳过丢失信息。

### 4.4 参数表

| 参数 | 值 | 备注 |
|---|---|---|
| `D`（PostMatch 比分/MVP） | 0.62 | 秒 |
| `D`（SeasonEnd 积分/gf/ga） | 0.90 | 秒 |
| 快速段占比 | 0.52 | 比例 |
| 快速段终点比例 | 0.86 | 比例 |
| 徽章砸落 | 0.18 | 秒，`StampSlam` |
| 终值脉冲 | 0.22 | 秒，`ValuePulse` |
| 徽章尺寸 | 92×22 | px（PostMatch） |
| 徽章字号 | 13.5 | px（`LABEL`，>=12） |

### 4.5 降级方案

- **性能不足**：关 `ValuePulse` 与扫光、徽章缩放钳到 1.0；滚动与徽章文字保留。
- **静音**：无影响（滚动无声；如需 tick 音，须先补 `SoundEngine` API，本轮不做）。
- **点击跳过 / 数据缺失**：走 `fallback`，直接终值 + 徽章（若有）。
- **信息层级兼容**：现有层级为「胜平负横幅 → 队徽比分 → 双向统计条 → MVP 卡」（`PostMatchReDraftScreen.ts:3`）。徽章插在比分框右侧空隙，**不新增行、不挤压统计条**；赛季屏复用既有徽章位，零布局改动。

### 4.6 复用清单

`easeOutCubic`（`Motion.ts:12`）、`ValuePulse`（`:241`）、`StampSlam`（`:197`）、现有滚动代码（`:705-706,849`、`:484-485`）、`drawBadge`/`drawStamp`/`drawPrintCard`、`THEME` token。

### 4.7 验收标准

1. 比分/评分/积分/gf/ga 滚动终点值精确等于真实值（无 `round` 少 1）。
2. 点击可跳过且徽章不丢。
3. 徽章不与顶部标签、比分框、客队队徽、统计条重叠。
4. R1/R2 未命中时不出现徽章；命中口径与 §3.1 一致。
5. 赛季屏布局零回归（`capture_ui_all.mjs` 对比通过）。

---

## 5. 演出互斥与仲裁（防冲突，必做）

出牌连击与进球 Cut-In 可能同帧发生（拍板 → 10Hz 模拟推进 → 进球事件）。现有结构：`goalBanner` 与 `cardBanner` 已是 `if/else if` 链（`MatchDayScreen.ts:3054,3085`），`mangaCutIn` 在最上层绘制并 50% 压暗（`:4164-4167`，`Motion.ts:334`）。

| 优先级 | 演出 | 活跃时对其他演出的处理 |
|---|---|---|
| 1（最高） | 进球 `MangaCutIn` / `goalReplay` | 吞掉连击粒子/徽记/震屏；吞掉赛后演出（不在同屏） |
| 2 | 连击 `comboFx` | `goalBanner` 活跃时不绘制（已被 `else if` 保证） |
| 3 | 破纪录仪式 | 与夺冠剧场互斥（§3.2 让位规则） |

**硬规则**：

1. `mangaCutIn.isActive() || goalReplay.isPlaying()` 时，连击进 `fallback`；**不补播**（Cut-In 结束后不追放，防堆积）。
2. `goalReplay.isPlaying()` 期间**不写 `hitStopTimer`**（`:613,713`），避免与慢放叠加导致帧插值错乱。
3. 点击优先级：`mangaCutIn.dismiss()`（`:4164-4167` 已实现）优先；同一次点击不再触发 `comboFx` 的额外反馈。
4. 粒子预算：连击 20 + 进球爆发最多 40 可能被 `MAX_PARTICLES` 钳制 —— 由 §1 规则 1 保证进球期间连击粒子为 0，不会争抢。
5. `comboFx` 与 `cardBanner` 同生命周期管理（同一处清空），避免残影跨场。

---

## 6. 复用与新增符号总表（交 engineering-lead）

| 类别 | 直接复用（不改签名） | 可选微调（保持向后兼容） | 新增 |
|---|---|---|---|
| `Motion.ts` | `easeOutCubic`、`easeOutBack`、`ValuePulse`、`StampSlam`、`ScreenShake`、`drawFoilShimmer` | `ValuePulse` 可加可选 `peakScale` 参数（默认 1.22） | 无新类（破纪录仪式建议写在 `SeasonEndScreen` 内部状态机，避免污染 Motion 公共 API） |
| `SoundEngine.ts` | `playCommandCard`（**音高已递增，勿改**）、`playCraftSuccess`、`playBreakthrough` | 无 | 无 |
| `CanvasKit.ts` | `ParticleSystem.burst`、`drawText`、`drawBadge`、`drawStamp`、`drawPrintCard`、`FONT.HERO_NUM` | 无 | 无 |
| i18n | `season_end.rec_pts/rec_gf/record_badge`、`md.combo_prefix/banner_combo` | 无 | `pm.record_badge`、`record.headline`、`record.subline` —— **zh-CN.ts 与 en.ts 双写** |
| 核心 | 无 | 无 | 无（严禁改 core/save） |

---

## 7. 优先级排序（对「打得爽」提升）

| 序 | 项 | 理由 | 改动量 / 风险 |
|---|---|---|---|
| **1 · P0** | **连击递增视觉**（§2） | 每场触发数十次，直接作用于核心动词「拍板出牌」；音高已在，只补视觉，性价比最高 | 小 / 低；主要是 `MatchDayScreen` 绘制层 + 状态字段 |
| **2 · P1** | **结算数值滚动 + 徽章**（§4） | 每场一次的情绪收尾；滚动代码已存在，只调曲线 + 加徽章 | 中 / 低；两屏局部改动，布局不动 |
| **3 · P2** | **破纪录专项演出**（§3） | 每赛季一次的峰值记忆点，但频次低；需新状态机与互斥门控 | 中 / 中；依赖 R1 口径确认与 `isGlory` 让位 |

> 若主理人更看重「炫耀 / 留存」而非「打击感」，可将 P1/P2 对调 —— 这是唯一需要拍板的排序取舍。三项均**不引入主导策略**（不改数值/经济），且互相独立可分批落地。

---

## 8. 开放问题（需主理人决策）

| # | 问题 | 建议 |
|---|---|---|
| **Q2** | R2「赛季单场新高」用 session-only 变量（跨存档重启丢失），是否接受？ | 建议接受为轻量彩蛋；若要持久化，同 R3 走 P7 立项 |
| **Q3** | T3（5 连+）是否要在现有封顶音高之上再升调？ | 建议**不追加**（现有 1.78× 已够亮，再升刺耳且需改 `SoundEngine`）；如要，需单独听测 |
| **Q4** | 优先级 P1/P2 是否对调（炫耀留存 vs 打击感）？ | 默认按 §7 排序；请主理人确认 |
| **Q5** | 破纪录演出文案是否要走完整 i18n 审校（含 en）？ | 建议 zh-CN/en 双写，沿用 `season_end.*` 命名，零新语种 |

> Q1（R3）已于 2026-12-04 决策完毕，移出本表，见 §10。

---

## 9. 落地验收清单（engineering-lead 自检）

- [ ] `npm run typecheck && npm run build:web && npm run verify` 全绿。
- [ ] 无新增 `ctx.filter`、无每帧 `shadowBlur`；粒子峰值 `<=40`。
- [ ] 连击 T1/T2/T3 三档视效可辨识；音高递增回归通过。
- [ ] 进球 Cut-In / 慢放期间连击特效被正确吞掉，无补播堆积。
- [ ] R1 命中且非夺冠 → 破纪录仪式 1.1s 可播放可跳过；夺冠 → 只剩静态徽章。
- [ ] 首赛季 / 无历史记录不误触发破纪录。
- [ ] 两类结算页滚动终点值精确；点击跳过不丢徽章；布局零回归。
- [ ] 新增文案 zh-CN/en 双写且 `>=12px`。
- [ ] 重跑 `GAME_PIPELINE.md` 阶段 4 取证，确认「庆祝演出」可由「不通过」转「通过」。

---

## 10. 决策记录

| # | 决策项 | 结论 | 决策人 / 日期 |
|---|---|---|---|
| D1 | R3「单场得分历史纪录」 | **追认：本轮已实现（由主理人亲自实施）** | 主理人 / 2026-12-04 |

**决策变更说明**：
- **原决策（2026-12-04 11:43）**：R3 本轮不做、P7 单独立项。理由是存档格式变更有误伤老存档的风险。
- **变更（2026-12-04 14:04）**：主理人确认 R3 代码为其本人于 13:11–13:16 亲自实施（非 AI 门控评审产物），既然已做且带兼容测试，**追认为本轮实现**，不回滚。
- **取证**：`types.ts:1033-1041` 新增可选字段 `bestSingleMatchGoals`/`bestSingleMatchMeta`；`LeagueManager.ts:5474-5515` 写入逻辑 + 旧存档冷启动保护；`scripts/test_record_r3_compat.mjs` 兼容测试（老档冷启动/往返保真）。字段均为 optional，旧存档无此字段时走 `?? 0` 兜底，无丢档风险。
- **上线状态**：R3 代码写于 13:11 之后，线上 OTA 包为 11:43，**R3 尚未上线**。本次追认仅针对本地实现，发版前仍需跑一次兼容测试确认。

**执行口径（更新后）**：
- 本轮（P6）范围 = R1 破纪录号外演出 + R2 session 级徽章 + R3 队史单场纪录（已实施，待追认后的门控复验）。
- R3 的存档兼容测试 `scripts/test_record_r3_compat.mjs` 纳入 verify 验收链。
- 门控报告 P1-4「R3 越界」随之关闭，详见 `docs/polish/P6_GATE_REPORT.md`。
