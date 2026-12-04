# P6-7 动画原则补齐规格 · 《再开一局 / FM-League》

> 负责人：林绘澄（art-director） · 交付对象：engineering-lead · 日期：2026-12-04
> 阶段：P6 打磨收尾冲刺 · 对应 QA 阶段 7「动画原则」不通过项（12 条中 8 条仅部分符合）
> **本文件是规格，不是改动**。本轮严禁修改 `.ts/.js/.mjs`、严禁 commit、严禁发版。

---

## 0. 证据基线与复用基础设施

### 0.1 现状取证（QA 报告 + 源码实取）

| 动画原则 | QA 判定 | 源码实证 |
|---|---|---|
| 缓入缓出 | 通过 | `Motion.ts:12-37` 五个 easing：`easeOutCubic` / `easeInCubic` / `easeOutQuart` / `easeInOutCubic` / `easeOutBack` |
| 时间节奏 / 顿帧 | 通过 | `MatchDayScreen.ts:130` `hitStopTimer`，`:613/713/750` 触发 25~45ms 顿帧，`:1302-1303` 帧循环扣减 |
| 夸张 | 通过 | `MangaCutIn` / `StampSlam` / `ValuePulse` |
| 扎实造型 | 通过 | 等比 scale + HiDPI（`Theme.ts:108-122` `RENDER_METRICS`） |
| **体积守恒** | 不通过 | 全库仅等比 `ctx.scale(s,s)`；`StampSlam.getTransform()`（`:224-235`）只返回单一 `scale`，无 X/Y 反向缩放 |
| **输入缓冲 / 土狼时间** | 不通过 | `onPointerDown/Move/Up`（`:4172-4218`）即时判定，无 pending 队列、无宽限期 |
| **急停余动** | 不通过 | 球员朝向用 `renderFacing` 角插值死区（`:2635-2646`），但无「停后过冲回弹」；无速度归零后的惯性余动 |
| **弧线飘字** | 不通过 | `playerFloatTags` 渲染（`:2797-2825`）`liftY = progress * 20`，纯线性直线上升 |
| **跑动尘土 / 待机眨眼** | 不通过 | `ParticleSystem`（`CanvasKit.ts:1484-1552`）已具备硬边纸屑粒子，但只在爆发时用；无按帧持续发射；球员为静态圆形棋子（`:2611-2633`），无眨眼/呼吸 |
| 剪影可分 | 无验收证据 | 需补一轮验收（见 §6） |

### 0.2 复用清单（**严禁另起炉灶**）

| 基础设施 | 位置 | 本轮如何用 |
|---|---|---|
| 5 个 easing 函数 | `Motion.ts:12-37` | 五项补齐优先复用现有 5 个；只在确有必要时「建议新增」，不覆盖原函数 |
| `ScreenShake` | `Motion.ts:166-192` | 体积守恒落地时联动，不新建震屏 |
| `StampSlam` / `ValuePulse` | `Motion.ts:197-272` | 在其返回结构里**扩展**字段（向后兼容），不新写同类 |
| `ParticleSystem` | `CanvasKit.ts:1484-1552` | 尘土/纸屑复用 `burst()` 或新增 `emit()`，`MAX_PARTICLES=40` 上限不变 |
| `MatchDayScreen.update(dtSec)` | `:1252-1330` | 所有新计时器统一在此扣减，禁止另开 rAF |
| `elapsedSec` | `:1255` | 待机眨眼/呼吸的相位时钟，天然全局同步 |
| `playerFloatTags` / `playerPulses` | `:175-176` | 弧线飘字在现有结构加字段，不新建数组 |
| `hitStopTimer` | `:130` | 急停余动的触发源之一 |

**性能红线（规范 §5.3）**：零 `ctx.filter`、零每帧 `shadowBlur`；粒子同屏 ≤ 40；阴影用 `THEME.HARD_SHADOW` 纯色偏移。

---

## 1. 补齐项 ① 体积守恒挤压（Squash & Stretch）

### 1.1 触发条件
- 拍牌落桌（`StampSlam.trigger()`，`MatchDayScreen.ts:1257` 更新处）；
- 进球 Cut-In 的球员特写砸落；
- 结算数值弹跳（`ValuePulse.getScale()` 峰值时刻）。

### 1.2 持续时间与缓动
- 总时长 **180ms**，与 `StampSlam.duration = 0.18` 对齐。
- 压扁相（60ms）：`easeOutCubic` 到达最大挤压；
- 回弹相（120ms）：`easeInOutCubic` 从最大挤压回到等比 1.0（**不要**用 `easeOutBack`，会二次过冲显脏）。

### 1.3 数值参数（X/Y 反向、面积近似守恒）

| 阶段 | scaleX | scaleY | 面积 sx·sy |
|---|---|---|---|
| t=0（砸落前） | 0.86 | 1.18 | ≈1.01 |
| t=60ms（最大挤压） | 1.18 | 0.86 | ≈1.01 |
| t=180ms（回落） | 1.00 | 1.00 | 1.00 |

- 挤压幅度 `k = 0.18`，公式：`scaleX = 1 + k·p`, `scaleY = 1 − k/(1+k)·p`（`p` 为压扁相进度），保证面积守恒。
- 锚点：从**底部中心**挤压（`ctx.translate(x, yBottom); ctx.scale(sx, sy)`），模拟落地压扁；不要从中心缩放。

### 1.4 复用与实现提示
- **扩展 `StampSlam.getTransform()`** 返回 `{ scaleX, scaleY, scale, alpha, active, settled }`，保留原 `scale` 字段兼容调用方；或新增导出 `class SquashStretch`，内部复用 `easeOutCubic`/`easeInOutCubic`。
- `ValuePulse` 的 `getScale()` 保持单值 API，新增 `getSquash()` 返回 `{sx, sy}`，`isFlash()` 不变。
- 与 `ScreenShake.trigger(2.5, 0.10)` 联动（规范 §5.2 第 3 项已定义）。

### 1.5 迪士尼 12 原则对应
- **Squash & Stretch（挤压与拉伸）**主条目；
- **Follow Through / Overlapping（跟随与重叠）**：压扁回弹晚于位移停止；
- **Timing（时间节奏）**：180ms 与盖章砸落同拍。

---

## 2. 补齐项 ② 输入缓冲 / 土狼时间（Input Buffer & Coyote Time）

### 2.1 触发条件
- **输入缓冲**：玩家在「不可出牌窗口」点击指令卡——即 `hitStopTimer > 0`、`mangaCutIn.isActive()`、`routeTransition.isActive()` 或 `isPaused` 期间（`:1302/1256`）；
- **土狼时间**：出牌请求落空（无可出牌目标 / 手牌正在入场动画 < 120ms）后，在宽限窗内重新满足条件的瞬间自动兑现。

### 2.2 持续时间与缓动
- 缓冲窗 **140ms**（`BUFFER_WINDOW = 0.14`），与 `MangaCutIn` 划出 200ms 内的可打断窗口重叠但更短，避免误吞。
- 土狼宽限 **100ms**（`COYOTE_WINDOW = 0.10`）。
- 兑现瞬间走 **即时响应**（无缓动），仅 UI 提示用 `easeOutCubic` 110ms 淡入（复用规范 §5.2 第 2 项按压回弹节奏）。

### 2.3 数值参数与状态机

```
状态：IDLE → (点击命中不可出牌窗口) → BUFFERED(cardId, ts) 
     → [窗口内条件满足] → FLUSH → engine.applyCommandCard(...)
     → [超过 140ms 未满足] → DROP + 播放"无效"轻提示（新音效交阮和鸣，本规格不定义）
```

| 参数 | 值 | 说明 |
|---|---|---|
| `BUFFER_WINDOW` | 0.14s | 最多缓存 1 个输入（队列深度 1），防连点堆积 |
| `COYOTE_WINDOW` | 0.10s | 从「条件落空」时刻起算 |
| 缓存键 | `cardId` + 时间戳 | 同一卡重复点击以最后一次为准 |
| UI 反馈 | 卡片描边高亮 `THEME.LIME`，110ms `easeOutCubic` | 明确告知玩家「已记住」，符合可打断原则 |

### 2.4 复用与实现提示
- 在 `MatchDayScreen` 新增私有字段 `pendingCard: { id: string; ts: number } | null` 与 `coyoteTimer = 0`，统一在 `update(dtSec)`（`:1252`）按秒扣减、到期 flush/drop。
- 出牌触发点（`:486/503/567/642`）抽出一个 `tryPlayCard(cardId)` 判定函数：不可出牌时写 `pendingCard` 而非丢弃；窗口恢复时优先 flush。
- **严禁改 `engine.applyCommandCard` 签名与比赛引擎逻辑**——缓冲只在 UI 层，flush 时仍走原有调用。
- 与 `hitStopTimer` 联调：顿帧期间点击也必须进缓冲，而非被吞。

### 2.5 迪士尼 12 原则对应
- **Anticipation（预备动作）**：高亮提示让「即将出牌」可见；
- **Timing（时间节奏）**：140/100ms 两个窗口与顿帧/Cut-In 节奏咬合；
- **Staging（ staging）**：缓冲不打断正在进行的演出，保持主次分明。

---

## 3. 补齐项 ③ 急停余动（Settle / Follow-through on Stop）

### 3.1 触发条件
- 球员速度从 `speedMag > 4.2`（`:2647` 高速冲刺尾迹阈值）骤降到 `< 0.85`（`:2637` 死区阈值）时——即「急停」；
- 或 `hitStopTimer` 从 > 0 归零的那一帧（`:1302`），触发全局微顿后余动。

### 3.2 持续时间与缓动
- 余动 **220ms**；过冲段 80ms `easeOutCubic`，回正段 140ms `easeInOutCubic`。
- 朝向角沿用 `renderFacing` 的 0.22 插值系数（`:2644`），**不改动该逻辑**（已能杜绝原地打转）。

### 3.3 数值参数

| 参数 | 值 | 说明 |
|---|---|---|
| `SETTLE_DURATION` | 0.22s | 单个球员的余动计时器 |
| `LEAN_MAX` | 12° | 沿原运动方向的躯干前倾过冲（棋子用椭圆压扁近似，不旋转文字标签） |
| `SQUASH_K` | 0.10 | 急停瞬间 `scaleX 1.10 / scaleY 0.91`，回正到 1.0（比落地挤压 0.18 轻一档） |
| `DUST_PUFF` | 3~5 粒 | 急停时脚底扬起粉笔灰，复用 §5 尘土发射 |
| 触发去抖 | 同一球员 300ms 内只触发一次 | 防抖 |

- 叠加规则：余动期间若再次进入高速（`> 4.2`），立即中断余动、清零计时器，避免与冲刺尾迹打架。

### 3.4 复用与实现提示
- 球员渲染循环（`:2522-2633`）已有 `p.vel` / `renderFacing` / `dotR = 13.5~14.5`，在其后追加余动 transform：`ctx.translate(sp.x, sp.y + dotR); ctx.rotate(leanRad); ctx.scale(sx, sy); ctx.translate(0, -dotR)`（以脚底为锚）。
- 用 `Map<playerId, { timer: number }>` 存余动计时器，在 `update(dtSec)` 统一扣减。
- 尘粒直接 `this.particles.burst(sp.x, sp.y + dotR, THEME.PAPER_MUTED, 4)`（若 `ParticleSystem` 实例已在 MatchDayScreen 中存在；否则复用 CanvasKit 导出的类）。

### 3.5 迪士尼 12 原则对应
- **Follow Through / Overlapping Action（跟随与重叠）**主条目；
- **Squash & Stretch**：急停压扁是轻量版体积守恒；
- **Secondary Action**：脚下粉笔灰为附属次级动作。

---

## 4. 补齐项 ④ 弧线飘字（Arc-shaped Floating Text）

### 4.1 触发条件
- 现有 `playerFloatTags.push(...)` 全部触发点：`:406/409/607/1473` 等（特质标签、区域提示、接球评价）；
- 结构见 `:176`：`{ playerId, text, color, timer, maxTimer, priority?, traitId?, traitTier? }`，无需改结构即可加轨迹。

### 4.2 持续时间与缓动
- 维持现有 `maxTimer = 1.5s`（部分 1.3s），不拉长。
- 垂直：`easeOutCubic`（先快后慢上浮）；
- 水平：`Math.sin(progress · π)` 单峰抛物弧，左右摆幅由 `playerId` 哈希决定正负（用现有 `hashSeed`，MetaScreen 已有同名工具；MatchDayScreen 若无则用 `playerId.length % 2` 定方向）。

### 4.3 数值参数（替换 `:2801-2822` 的线性实现）

| 变量 | 现值 | 目标值 | 说明 |
|---|---|---|---|
| `progress` | `1 − timer/maxTimer` | 不变 | 0→1 归一化 |
| `liftY` | `progress * 20`（线性） | `20 * easeOutCubic(progress)` | 先快后慢，落点相同（20px） |
| `driftX`（新增） | 无 | `12 * Math.sin(progress * Math.PI) * dir` | 单峰弧线，最大水平偏移 ±12px |
| `alpha` | `min(1, timer/0.35)` | 不变 | 末 350ms 淡出 |
| `arcPeak` | — | `progress ≈ 0.5` | 弧顶在半程，符合抛物线观感 |

- 绘制坐标改为 `sp.x + driftX, sp.y − 24 − liftY`（普通标签）/ `sp.y − 16 − liftY`（特质标签，保持与 `drawTraitBadge` 的相对位置）。

### 4.4 复用与实现提示
- 只改 `MatchDayScreen.ts:2801-2822` 渲染段；`easeOutCubic` 从 `Motion.ts` 导入（确认是否已 import，若无则加具名导入，不复制函数体）。
- 不改变 `playerFloatTags` 的 push / 优先级裁剪 / 计时逻辑（`:1327-1329`、`:1450-1473`）。
- 字号保持 `size: 12`/`10.5` `rawSize`（本次不动小字，属 P6-3 范畴）。

### 4.5 迪士尼 12 原则对应
- **Arcs（弧形运动）**主条目；
- **Timing（时间节奏）**：`easeOutCubic` 上浮 + 末段淡出；
- **Staging（舞台调度）**：弧线让飘字避开球员本体，可读性提升。

---

## 5. 补齐项 ⑤ 待机次要动作（Idle Blink / Breathing + 跑动尘土）

### 5.1 触发条件
- **待机眨眼**：球员处于低速（`speedMag ≤ 0.85`）且无 `playerFloatTags` 关联该球员时，按 `elapsedSec` 相位触发；
- **呼吸**：同上待机态，持续微缩放；
- **跑动尘土**：`speedMag > 2.2` 时按固定间隔从脚底发射粉笔灰粒子。

### 5.2 持续时间与缓动
- 眨眼 **120ms**：闭眼 45ms `easeInCubic` + 睁眼 75ms `easeOutCubic`；相位周期 **2.8~4.2s**（按 `playerId` 哈希错开，避免全场同步眨眼）。
- 呼吸：周期 **2.4s**，幅度 `scaleY ±0.02`，`Math.sin(elapsedSec·2π/2.4)`，零缓动（正弦天然平滑）。
- 尘土：每 **110ms** 发射 1 粒，寿命 **0.3s**，重力沿用 `ParticleSystem.update` 的 `260 px/s²`。

### 5.3 数值参数

| 参数 | 值 | 说明 |
|---|---|---|
| `BLINK_CLOSE` | 0.045s | 闭眼相 |
| `BLINK_OPEN` | 0.075s | 睁眼相 |
| `BLINK_PERIOD` | 2.8 + hash(playerId)%1.4 s | 每人错相 |
| `BREATH_AMP` | 0.02 | `scaleY` 幅度 |
| `BREATH_PERIOD` | 2.4s | 呼吸周期 |
| `DUST_INTERVAL` | 0.11s | 跑动发射间隔 |
| `DUST_COLOR` | `THEME.PAPER_MUTED` `#556159` / `THEME.BG_PITCH_ALT` | 粉笔灰/草屑两色轮换 |
| `DUST_SIZE` | 3~5px 硬边方块/三角 | 复用 `ParticleSystem` 的 shape |
| 群体预算 | 同屏尘粒 ≤ 12，`MAX_PARTICLES=40` 硬上限不变 | 22 名球员不得刷屏 |

### 5.4 复用与实现提示
- 棋子是半径 13.5~14.5 的圆（`:2609`），**不画写实眼睛**：用 `THEME.INK_LINE` 在圆内画一条 1.6px 短横线表示「闭眼」，睁眼时不画（极简符号化，符合 PITCH PRINT 硬墨线语言）。
- 呼吸 `scaleY` 用 `:2609` 后的 transform 叠加，锚点为棋子底部；与 §3 急停余动共用同一个 `Map<playerId, ...>` 状态容器，避免多套 transform 打架。
- 尘土发射复用 `ParticleSystem`：若其 `burst()` 的随机角度不适合「脚底轻扬」，**扩展**一个 `emit(x, y, opts)` 方法（指定初速度向上 + 小水平散、`gravity` 沿用默认），保留 `burst()` 原签名。
- 计时器全部在 `update(dtSec)` 扣减；眨眼相位用 `elapsedSec` 直接取模，不新增独立时钟。
- 性能：待机呼吸对 22 名棋子每帧多 2 次 `ctx.scale` + 1 次 `translate`，成本可忽略；尘粒受 12 粒软上限约束。

### 5.5 迪士尼 12 原则对应
- **Secondary Action（次要动作）**主条目；
- **Follow Through / Overlapping**：尘粒滞后于脚步；
- **Slow In / Slow Out**：呼吸正弦、眨眼两端缓动。

---

## 6. 补齐项 ⑥ 剪影可分验收（无证据项，需补一轮）

QA 判定「剪影可分无验收证据」。建议低成本补证：
- 取 12 名不同位置/肤色/发型的球员，用现有 `AvatarRenderer`（`256×320` 离屏）渲染后转纯黑剪影；
- 验收标准：仅凭剪影能区分 GK / 后卫 / 前锋的轮廓差异（体型/发型/球衣领口）；
- 产出物：一张对比图（12 人剪影 + 对照彩图），归档到 `docs/polish/` 由 QA 附到阶段 7 证据链。
- **本轮只出规格与验收方法，不出图**；出图由后续 QA 任务执行。

---

## 7. 优先级排序（性价比从高到低）

| 顺序 | 补齐项 | 改动面 | 收益 | 风险 | 建议批次 |
|---|---|---|---|---|---|
| **1** | ④ 弧线飘字 | `MatchDayScreen.ts:2801-2822` 一段渲染代码 | 高（每球可见） | 极低（纯坐标公式） | P0 首批 |
| **2** | ① 体积守恒 | `Motion.ts` 扩展 2 个返回字段 + `MatchDayScreen` 盖章调用 | 高（拍牌手感质变） | 低（向后兼容字段） | P0 首批 |
| **3** | ⑤ 待机次要动作 | `MatchDayScreen` 渲染循环 + `ParticleSystem.emit()` | 中高（场上"活"起来） | 中（22 人 transform 叠加需实测帧率） | P0 次批 |
| **4** | ③ 急停余动 | `MatchDayScreen` 球员 transform + 1 个计时器 Map | 中 | 中（与呼吸 transform 需共用状态容器） | P1 |
| **5** | ② 输入缓冲 / 土狼时间 | `MatchDayScreen` 输入层 + `update` 状态机 | 中（防误触，手感提升） | 中高（涉及出牌时机，须回归 e2e 8/8） | P1（最后做，独立回归） |
| **6** | ⑥ 剪影验收 | 验收产出，无源码改动 | 证据补齐 | 无 | 与 P0 并行由 QA 执行 |

> 排序理由：④① 改动最小、视觉/手感收益最大；⑤③ 需共用 transform 状态容器，建议连续做；② 触及出牌时机，必须最后做并单跑 `npm run cli:e2e` 确认 8/8 不回退。

---

## 8. 交付验收清单（engineering-lead 逐条打勾）

- [ ] 五项补齐各自实现，且**全部复用** `Motion.ts` easing、`ParticleSystem`、`update(dtSec)` 时钟，无新增 rAF、无复制 easing。
- [ ] 零 `ctx.filter`、零每帧 `shadowBlur`；粒子同屏 ≤ 40（尘土 ≤ 12）。
- [ ] ① 面积守恒：`scaleX·scaleY ≈ 1` 在压扁峰值验证通过。
- [ ] ② 缓冲窗内点击 100% 兑现，超窗 100% 丢弃；`npm run cli:e2e` 仍 8/8 PASS。
- [ ] ③ 急停余动不与 `renderFacing` 死区逻辑冲突；高速重入能中断余动。
- [ ] ④ 飘字轨迹为单峰弧线（`driftX` 在 progress=0.5 达峰），非直线。
- [ ] ⑤ 眨眼相位按 playerId 错开，非全场同步；真机比赛高峰 3 分钟 FPS 达标（与 P6-T5 帧率报告联动）。
- [ ] ⑥ 剪影对比图产出并归档。
- [ ] 全程未改比赛引擎 / core / 存档结构，未删任何现有导出符号。

---

## 9. 开放问题（需主理人 / engineering-lead 拍板）

1. **transform 状态容器**：⑤呼吸 + ③急停余动 + ①挤压都改棋子 transform，是否统一为一个 `playerMotionState: Map<playerId, {...}>` 集中管理？建议：是，避免三套 transform 叠加导致缩放/旋转错乱。
2. **`ParticleSystem` 归属**：该文件在 `CanvasKit.ts`，`MatchDayScreen` 是否已持有实例？若没有，是新增实例还是导出全局？建议 engineering-lead 核查后决定，优先复用。
3. **新 easing 是否允许**：本文全部复用现有 5 个 easing，未新增。若实现中发现 `easeInOutCubic` 压扁回弹仍显脏，是否允许新增 `easeOutElastic`（轻微）？建议：先不加，宁可复用。
4. **土狼时间语义**：本文按「出牌落空宽限」定义；若主理人本意是「球员移动/换人容错窗」，需重新界定触发源。
5. **帧率预算归属**：⑤的 22 人呼吸 + 尘粒需真机 FPS 验证，与 P6-T5「真机帧率方案」任务重叠，建议两任务共享同一份实测报告。
