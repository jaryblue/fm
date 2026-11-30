# 《再开一局》养成体验升级与《绿茵快报》深度叙事系统完整方案

## 一、设计目标与核心痛点解决

1. **解决“养不起来、点了肉痛”**：将单局内球员特训 `trainPlayer` 与局外星盘货币 `PT` 彻底解耦，改为消耗俱乐部资金，并在常规赛常驻开放；保留魔鬼特训作为突破 `PA` 上限的专属通道。
2. **解决“只有数值 +1/+2、缺乏质变”**：引入**赛场高光破限**（可突破赛季自动成长封顶）与**属性 75/85 门槛永久词条觉醒/升金**机制。
3. **解决“练了白练、低段位塌陷”**：将目前在 `computeWeightedCA` 中占 18%–20% 权重却在引擎 0 读取的 `positioning` 真正接入进攻跑位、防线延阻与门将扑救；重构 `calcTransferValue` 低段位曲线并增加本级相对星标。
4. **解决“缺少世界反馈、新闻模板化”**：引入 `initialSnapshot` 入队对比快照、**上级豪门主动挖角报价**、**U21 金童榜**，并在门户页打造**“收起只看标题 → 点击折痕展开全版”的《绿茵快报》**，底层由**世界编年史账本 + 活体上级豪门沙盒 + 旧将追踪 + 连续剧状态机**驱动，杜绝重复填空感。

---

## 二、零撞车界面与流程分工

| 界面 / 阶段 | 已有核心功能 | 本次融入的新内容（互不干扰） |
| :--- | :--- | :--- |
| **赛后结算 (`PostMatchReDraftScreen`)** | 肉鸽三态 3 选 1 博弈 | **纯展示、不加新选择**：在本场战报区顺带播报“高光破限 +1”“75/85 词条觉醒” |
| **门户页 (`PortalScreen`)** | 赛前备战、`赛季词条与脉络` 卡 | 右栏下方卡片升级为 **`[ 体育早报 | 词条脉络 ]` 左右切换卡**；早报收起态**只显示标题**，点击触发折痕展开动画进入全屏双栏报纸 Modal（支持主帅表态互动与直达跳转） |
| **俱乐部 · 大名单 (`ClubRosterScreen` `roster`)** | 阵容管理、队内榜 | 卡片直接对比 **`入队 CA/身价 → 当前 CA/身价`**、显示本级相对星标与动态头衔 |
| **俱乐部 · 特训与经纪人 (`ClubRosterScreen` `sinks`)** | 经纪人盲盒、魔鬼特训 | 上半区常驻开放**常规赛资金定向特训**（4 方向）；下半区保留**魔鬼特训**（冬/夏窗破 PA 上限） |
| **俱乐部 · 转会市场 (`ClubRosterScreen` `market`)** | 买人、主动挂牌卖人 | 共用 `TransferOffer` 卡片，接收**上级豪门主动挖角报价**（非卖品拒绝加士气 / 溢价套现 / 留半季再议） |
| **联赛中心 (`LeagueScreen`)** | 积分榜、射手榜 | 新增轻量级 **`U21 金童榜`** Tab，展示本级联赛涨幅与表现 Top 5 新星 |
| **赛季末 (`SeasonEndScreen`)** | 奖杯、退役传承 | 展示**赛季成长总复盘**（涨点王、身价飙升王、词条觉醒回顾） |

---

## 三、分阶段实施规划

### Phase 1：底层数值与引擎底座（当前进行中）
1. **`packages/core/src/types.ts`**：
   - `DraftPlayer` 新增 `initialSnapshot?: { ca: number; marketValue: number; age: number; seasonJoined: number }` 与 `growthTitle?: string`。
   - 新增 `WorldChronicle`、`MacroClubState`、`AlumniRecord`、`StoryArcState`、`NewspaperIssue`、`NewsItem` 等核心类型定义，为 Phase 2/3 提供强类型契约。
   - 微调 `computeWeightedCA`：`ATT` 分 6% 权重给 `strength`，`MID` 分 6% 权重给 `composure`。
2. **`packages/core/src/PlayerPool.ts`**：
   - 重构 `calcTransferValue` 低段位曲线（起算点下移至 `ca - 24` 并做分段平滑缩放，保证 T7 替补 ~¥35万 vs 练起的小妖 ~¥140万+，同时保持 T2–T1 高段位千万级估值）。
   - 新增 `calcRelativeTier(ca, tierBaseCA)` 工具函数，用于展示本级相对星标（王牌金星 / 主力银星 / 轮换铜星）。
3. **比赛引擎实装 `positioning`**：
   - `packages/engine/src/decision.ts`：`updateOffBallTargets` 进攻前插与无球防线延阻 `jockey` 接入 `positioning`。
   - `packages/engine/src/evaluator.ts`：`evaluatePassCompletion` 中接球人受压迫度按 `positioning` 进行减免（体现无球找空当能力）。
   - `packages/engine/src/MatchEngine.ts`：门将扑救基准由单一 `goalkeeping` 调整为 `goalkeeping * 0.78 + positioning * 0.22`。

### Phase 2：养成核心循环与主动挖角逻辑
1. **货币解耦与常规赛资金定向特训（`LeagueManager.ts`）**：
   - `trainPlayer` 改吃俱乐部资金（按 Tier 缩放 `T7 ¥40万` → `T1 ¥180万`，受 `training_ground` 折扣），全队每季基础 `4 次`（Lv.3/6 扩至 `6/8 次`），单人每季最多 `3 次`，常规赛随时可用，不占用 `seasonAttrGained` 自动成长上限。
   - `privateDevilTraining` 费用按 Tier 缩放，失败不再永久记入 `careerInjuries`。
2. **高光破限与 75/85 永久词条觉醒（`LeagueManager.ts`）**：
   - 单场戴帽 / 2+ 助 / 门将连续 3 场零封触发 1 次高光破限（无视 `seasonCap` 额外 `+1` 属性，受 `PA` 约束）。
   - 核心属性首次突破 `75` 自动觉醒匹配银标，`85` 自动晋升金标（生涯通过觉醒最多持有 `2 金 + 3 银`）。
3. **AI 豪门主动挖角（`LeagueManager.ts`）**：
   - 在焦点轮或转会窗自动扫描高成长/高光 U23 球员，生成高 1–2 级 AI 球队的 `1.4x ~ 2.4x` 溢价 `TransferOffer`，支持“非卖品拒绝（士气飙升+下场属性+2）/ 接受套现 / 暂缓”。

### Phase 3：《绿茵快报》深度叙事引擎与全端 UI 接入
1. **`packages/core/src/NewsGenerator.ts`**：
   - 构建 `WorldChronicle`：活体上级豪门沙盒（T1–T6 固定性格俱乐部 + 轻量战绩推进）、旧将追踪 `alumniWatch`、恩怨/苦主账本、多幕连续剧状态机（挖角三部曲、新星撞墙与打脸）。
   - 多专栏口吻（头版权威 / 看台八卦 / 数据实验室 / 对手阵营）+ 积木拼装，支持跨级别赛果与豪门邀请新闻。
2. **UI 落地**：
   - `PortalScreen.ts`：`[ 体育早报 | 词条脉络 ]` 左右切换卡（收起态只显示标题）+ 折痕展开动画的全屏双栏报纸 Modal（含往期翻阅、数据对比框、主帅表态互动与直达按钮）。
   - `ClubRosterScreen.ts`：展示 `initialSnapshot` 入队至今涨幅、相对星标、常规赛资金特训面板及主动挖角报价处理。
   - `LeagueScreen.ts`：新增 `U21 金童榜` Tab。
   - `PostMatchReDraftScreen.ts` & `SeasonEndScreen.ts`：接入高光破限、词条觉醒播报与赛季成长总复盘。
