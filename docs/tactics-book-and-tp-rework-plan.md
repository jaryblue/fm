# 战术书系统优化、初始 4pt 与跨流派对冲删除线开发方案

> 更新时间：2026-12-01  
> 适用项目：`fm-league`（《再开一局》，路径 `/Users/jary/WorkBuddy/zaikaiyiju`）

---

## 一、需求总览

### 1. 书架、摊开书本与右侧笔记布局（已完成设计对齐）
- **三栏布局**：左侧书架 + 中间摊开的书 + 右侧笔记。
- **抽书动效**：从左侧书架抽出书本、放到桌面展示封面后再翻开。
- **第十本书《足球大师》**：打开后展示其余九本书的解锁进度与宗师印等级。
- **摊开书本结构**：防守节点在左、进攻节点在右，中间保留**单一流派起点**与完成度百分比展示。
- **视觉重做要求**：
  1. 摊开书底图去掉中间折痕，支持跨页大图展示；
  2. 书皮为深绿色，占据画面视觉重心；
  3. 节点改为**插图贴纸**形式，脱离传统技能树连线感；
  4. 右侧笔记整体调暗，进一步突出中间书本；
  5. 删除右侧笔记顶部的宗师印图标。

### 2. 跨流派机制与宗师印阶梯
- 取消“只能使用本流派技能”的旧限制，改为随**宗师印等级**逐步解锁跨流派能力：
  - `Lv.0` 不允许跨流派，各阶梯整体向后推 `1–2` 级，最终在 `Lv.6` 开放全流派。
- **核心策略玩法**：允许用 B 流派的被动节点抵消 A 流派手牌的负面代价；同时卫星节点同步放大正面收益与负面代价。
- **硬核体验红线**：**禁止添加任何“可对冲提示”**，不剧透联动关系，留给高阶玩家自行发现。

### 3. 新手开局 `4 pt` 与场内 `TP` 成长曲线
- **开局改为自主加点**：停止为新手自动点亮初始被动、手牌和主动技能，改为初始赠送 **`4 pt`** 解锁点数（`metaPointsTotal = 4`），由玩家自行选择开局构筑。
- **明确手牌与技能分布，避免前期浪费场内 `TP`**：
  - 每个流派共有 **8 个被动**（4 攻 + 4 防；起点 `1 pt`、普通 `1 pt`、稀有 `2 pt`）、**12 张手牌**、**6 个主动技能**（`2 pt`）+ **1 个宗师技能**（100% 完成度自动解锁，`0 pt`）。
  - **场内 `TP` 消耗分布**：每流派 12 张手牌中，6 张稳健卡（`steady`）为 **`1 TP`**（解锁 `1 pt`），6 张博弈卡（`gamble`）为 **`2 TP`**（解锁 `2 pt`）；纯流派分支无 `3 TP` 卡（`3 TP` 卡全部在 18 张跨流派融合手牌中，解锁 `3 pt`）。
  - **前期节奏匹配**：场内默认每段 **`3 TP`**、最多出 **2 张牌**、最多结转 **`2 TP`**。开局 **`4 pt`** 刚好支持 `起点被动 (1 pt) + 1 TP 稳健牌 (1 pt) + 2 TP 博弈牌 (2 pt)`，第 1 场即可 `1 + 2 = 3 TP` 打满单段预算；或走 `起点 (1 pt) + 1 TP 牌 (1 pt) + 主动技能 (2 pt)` 路线。

### 4. 跨流派被动对冲手牌负面效果的“删除线”反馈
- 当玩家解锁了可抵消手牌负面效果的跨流派被动时，在界面上对原负面数值加**删除线**，并在后面紧跟抵消后的实际净值（例如：`体能消耗×1.30` 划掉 → `×1.12`，`对手直塞+10%` 划掉 → `+5%`）。
- **触发条件**：仅当 `getCrossStyleAllowance(state).allowCrossStylePassives`（宗师印 `Lv.2+`）为 `true`，且对应跨流派被动**已解锁**时才显示删除线；未解锁前绝不提前展示。

---

## 二、前期已完成的工作（调研与方案定位）

截至目前，尚未修改源码，已完成全部相关模块的代码通读、数值核对与改动点精确定位：

1. **核心数据与点数逻辑核查**：
   - 通读 `/Users/jary/WorkBuddy/zaikaiyiju/packages/core/src/v6/AstrolabeManager.ts`，确认了默认空状态、存档兼容逻辑、洗点退还逻辑以及 `Lv.2+` 跨流派被动开关位置。
   - 定位 `/Users/jary/WorkBuddy/zaikaiyiju/packages/core/src/LeagueManager.ts` 中自动填充新手手牌与默认 `metaPointsTotal` 的 4 处入口（`autoFillV6LoadoutForClub`、`startNewSeason`、`createNewSeasonState`、`updateUserTactics`）。
2. **跨流派对冲数值与文案格式核查**：
   - 核对 `passivesAndFusionsCatalog.ts` 与 `directivesCatalog.ts`，确认可被跨流派被动抵消的 5 类负面指标及实际数值：
     - `staminaDrainMul`（体能消耗倍率）：如 `ps_tt_d3` (0.86)、`ps_gp_d3` (0.84)、`ps_wp_d1` (0.85)、`ps_ct_d1` (0.85)、`ps_bl_d2` (0.86)
     - `oppThroughPassBonus`（对手直塞加成）：如 `ps_tt_d2` (-0.05)、`ps_wp_d2` (-0.05)、`ps_ct_d1` (-0.05)、`ps_pb_d2` (-0.06)
     - `foulRateMul`（犯规率倍率）：如 `ps_gp_d1` (0.82)、`ps_bl_d1` (0.82)、`ps_bl_d3` (0.85)
     - `oppShotXgPenalty`（对手射门 xG 惩罚）：如 `ps_pb_d2` (0.12)
     - `statDelta`（传球、射门、防守、速度属性惩罚）
   - 核实 `riskSummary` 文本格式：`体能消耗×1.30`、`体能×1.45`、`对手直塞+10%`、`中路直塞+6%`、`犯规×1.50`、`犯规率×1.60`、`前锋速度-6`、`全队传球-6`、`前锋射门-8`、`防线防守-6`、`射门-2`、`传球-2`。
3. **UI 渲染入口定位**：
   - 完整阅读 `CanvasKit.ts`、`MetaScreen.ts`、`TacticsScreen.ts`、`MatchDayScreen.ts`，确定所有展示手牌代价（`riskSummary`）的绘制点与封装方案。
4. **构建环境确认**：
   - 确认需通过 `export PATH="/usr/local/bin:$PATH" && npm run typecheck && npm run build:ota` 进行类型检查与打包验证。

---

## 三、接下来要做的事情（待执行清单）

### 阶段 1：初始 4 pt 改造（核心逻辑）
1. **`packages/core/src/v6/AstrolabeManager.ts`**
   - `createDefaultAstrolabeState`：清空 `unlockedPassives`、`unlockedDirectives`、`unlockedSkills`、`checkpointPools`、`equippedSkills`、`skillBranchChoice`。
   - `ensureV6AstrolabeState`：允许 `[]` 空数组合法保留，不再在数组为空时回退填充旧默认节点。
   - `calcRefundablePoints`：洗点退还全部已解锁节点点数，移除旧的新手节点豁免扣除。
2. **`packages/core/src/LeagueManager.ts`**
   - `autoFillV6LoadoutForClub`：移除自动解锁 2 张 `steady` 手牌的逻辑。
   - `startNewSeason` & `createNewSeasonState`：将初始/兜底 `metaPointsTotal` 由 `0` 改为 `4`。
   - `updateUserTactics`：移除 `0pt 兜底` 自动解锁新手手牌与技能的代码块。

### 阶段 2：跨流派对冲删除线计算与 UI 渲染
3. **`packages/core/src/v6/AstrolabeManager.ts`**
   - 导出 `RiskDisplaySegment` 接口与 `getDirectiveRiskDisplaySegments(directiveId, state, currentStyle?)` 函数。
   - 仅当 `getCrossStyleAllowance(state).allowCrossStylePassives` 为 `true` 且存在已解锁的跨流派抵消被动时，将对应负面片段拆分为 `{ text: 原值, strike: true }` + `{ text: 净值, color: 高亮色 }`。
4. **`packages/game-ui/src/CanvasKit.ts`**
   - 在 `drawWrappedText` 后新增 `drawStrikeTextSegments` 工具方法，支持分段文本自动换行与 `strike: true` 片段的水平删除线绘制。
5. **`packages/game-ui/src/screens/MetaScreen.ts`**
   - `renderDirectiveNote` 中将原 `代价：${def.riskSummary}` 替换为 `getDirectiveRiskDisplaySegments` + `drawStrikeTextSegments`。
6. **`packages/game-ui/src/screens/TacticsScreen.ts`**
   - 在 `renderLoadoutStudio` 卡槽、右侧检视面板与 `renderPresetModal` 中接入 `drawStrikeTextSegments`。
7. **`packages/game-ui/src/screens/MatchDayScreen.ts`**
   - 为 `v6ActiveCapsules` 补充 `directiveId?: string` 字段，并在激活胶囊栏与 `hoverV6` 详情浮窗中接入删除线渲染。

### 阶段 3：验证与交付
8. 执行 `export PATH="/usr/local/bin:$PATH" && npm run typecheck && npm run build:ota`，确保零 TypeScript 错误并完成构建。
