# 联赛页场景化改版设计文档：复古足球电视演播室 × 全 7 级真实持久世界

> **适用范围**：`packages/game-ui/src/screens/LeagueScreen.ts`、`packages/game-ui/src/GameApp.ts`、`packages/game-ui/src/AssetLoader.ts`、`packages/game-ui/src/screens/PortalScreen.ts`、`packages/core/src/LeagueManager.ts`、`packages/core/src/LeagueScheduler.ts`、`packages/core/src/PlayerPool.ts`、`packages/core/src/NewsGenerator.ts`、`packages/core/src/types.ts`  
> **设计风格**：PITCH PRINT v1.0（丝网印刷 × 复古足球电视演播室 / 赛后评球节目现场）  
> **基准分辨率**：1280 × 720（逻辑坐标，支持 `VIEWPORT` 超宽屏左右出血延展与移动端缩放）

---

## 一、现状诊断与核心痛点

1. **视觉与场景感断层**：
   - 门户页（桌案票根 × 早报）与比赛日（随级别进化的球场碗 × 边线电子换人牌）已完成深度场景化，而当前 `LeagueScreen.ts` 仍停留在“左积分榜 + 右榜单”的通用双栏表格面板，缺少物理空间与转播氛围。
2. **多级别世界“穿帮”问题（最核心体验漏洞）**：
   - 当前 `LeagueSaveState.leaguePyramid` 仅存储了各级别俱乐部的静态元数据（`id`、`name`、`baseStrength` 等），并未为非玩家级别持续模拟赛季、积分与球员数据。
   - 升入新级别（如 **T7 → T6**）时，`LeagueManager.ts` 仅做局部 `splice` 替换并重新调用 `generateAIDraftSquad()` 生成全新随机阵容，导致玩家此前观察到的 T6 球队名录、阵容与强弱关系在升级后出现断层甚至“换了一批人”。
   - 同时，`LEAGUE_TIERS` 当前存在跨级名额不守恒隐患（例如 `T4` 升 2 降 3，而 `T3` 升 2 降 3），一旦做全金字塔联动会导致各级别球队数逐季失衡。
3. **球员生命周期与转会去向缺失**：
   - AI 俱乐部缺少跨赛季固定阵容（`squad`），`listPlayerForAuction` 买家池仍硬编码 `FICTIONAL_CLUBS`（8 支 T1 豪门），玩家卖出球员后进入 `exUserPlayersPool` 却未真正落户目标级别的实体俱乐部参与真实赛程。
   - `NewsGenerator.ts` 目前的 `alumniWatch` 与 `macroClubs` 依赖随机数推进，与实际积分榜和球员表现脱节。
4. **序章人物缺少顶级联赛长线呼应**：
   - 序章中老队长 `#10 梅利纳` 托付给主角的年轻前锋 `#19 陈小宇`（`prologue_st_19`，21 岁，ST，曙光竞技），目前在玩家离开序章后既未在 `generateTierPyramid` 的 T1 名录中落位，也缺乏在 **T1 超级联赛** 逐季成长并登上《绿茵快报》与演播室榜单的后台暗线。

---

## 二、总体设计目标

1. **演播室空间沉浸**：将 `LeagueScreen` 打造为 **“复古足球电视演播室 / 赛后评球节目现场”**——顶棚桁架聚光灯与 `ON AIR` 红灯、两侧监视器墙、前方评球主播台与滚动新闻跑马灯，视线聚焦中央的**弧形转播主大屏**。
2. **全 7 级频道自由切台**：玩家可在主大屏左侧随时切换 **T1–T7 共 7 个级别联赛**，查看任意级别的积分榜、赛程/赛果、射手榜、助攻榜与金童榜。
3. **全金字塔零穿帮持久化（106 队 Clubs + Squads + Alumni）**：
   - **俱乐部固化**：对齐 `LEAGUE_TIERS` 现有梯形规模，全 7 级共 **106 支球队**（T1–T3 各 18 队、T4 16 队、T5 14 队、T6 12 队、T7 10 队）的 ID、队徽、历史排名与守恒升降级轨迹全存档期锁定。
   - **球员固化**：每支 AI 俱乐部拥有真实的持久化 `squad: DraftPlayer[]`（轻量精简为 18 人以控制存档体积），仅通过**引援、售卖、退役、青训提拔**发生变化；玩家卖出的球员真实落户买家俱乐部并踢满全季。
4. **T1 序章彩蛋暗线 × 《绿茵快报》全金字塔叙事联动**：
   - `曙光竞技` 固定落位 T1 超级联赛，`#19 陈小宇` 作为暗线随赛季推进稳步成长为 **CA 88–93 超级巨星（带金色 PlayStyle+ 特技）**。
   - 《绿茵快报》取消假随机世界新闻，改为读取全 7 级真实赛果与数据，持续报道**陈小宇与曙光竞技的 T1 征程、跨级别爆冷/黑马/金童故事、以及旧将真实战绩**，并支持点击新闻一键切台直达对应演播室频道。

---

## 三、视觉与空间架构：复古足球电视演播室

### 3.1 1280 × 720 空间分区规划与宽屏/导航适配

> **顶栏与导航栏兼容规范**：
> 1. `LeagueScreen` **隐藏通用的 `drawBroadcastHeader`**（避免与演播室顶棚 `y: 0..54` 重叠），将“进入比赛日 / 返回门户 / 声音开关”整合进演播室顶棚右侧控制台。
> 2. 保留左侧 `drawNavRail` 安全区 `x: 0..84`（超宽屏下 `NavRail` 会随 `VIEWPORT.bleedX` 自动外移至 `Math.max(VIEWPORT.left + 20, -68)`）。
> 3. **超宽屏出血延展（20:9 移动端 `VIEWPORT.left = -160 .. right = 1440`）**：演播室底图采用 `drawBackdrop` 的 `coverScale` 全屏铺满；顶棚灯架条、主播台桌面及底部跑马灯带在绘制时横向铺满 `VIEWPORT.left .. VIEWPORT.right`，中央主大屏（`x: 204..1076`）保持居中安全。

| 区域 | 逻辑坐标 `(x, y, w, h)` | 视觉元素与交互职责 |
| :--- | :--- | :--- |
| **演播室顶棚与控制台** | `(84, 0, 1196, 54)` *(背景延展至全视口)* | 复古演播室桁架轮廓、暖钨丝聚光灯锥（静态烘焙于底图）、左上 `ON AIR` 脉冲红灯（低频呼吸）、节目台标 `PITCH TV · S{X} 第{Y}轮赛后综述`、右上整合按钮组（`声音` / `返回门户` / `进入比赛日`） |
| **左侧导播监视器墙（装饰/快捷）** | `(88, 62, 108, 566)` | 垂直排列的小型 CRT 监视器边框（含本轮焦点战比分缩略、T1 领头羊快讯、老队长/旧将雷达小窗），点击可快捷切台至对应级别或弹出详情 |
| **中央弧形转播主大屏（核心交互区）** | `(204, 62, 872, 566)` | 复古深色金属框 + 微弧形玻璃高光边缘（静态绘制），内部包含 **左侧 7 级频道条** + **顶部视图标签栏** + **主数据视口**（详见第四节） |
| **右侧演播室战术监视器墙** | `(1084, 62, 182, 566)` | 演播室侧方“战术副屏”：展示当前选中级别的核心摘要——升降级线说明、当前级别金靴/助攻王头像卡、以及**旧将/陈小宇焦点追踪卡片** |
| **前景评球主播台 & 跑马灯** | `(84, 636, 1196, 84)` *(桌面与底条延展至全视口)* | 上层（`y: 636..682`）：主播台木纹/丝印桌面轮廓、两位简笔评论员剪影话筒与当轮一句“赛后锐评”；下层（`y: 682..720`）：经典红/黑金电视底部 **News Ticker 滚动新闻条**（播报各级别真实爆冷、转会、陈小宇 T1 表现、旧将破门等） |

### 3.2 PITCH PRINT v1.0 渲染红线

- **严禁每帧 `ctx.filter` 或 `shadowBlur > 0`**：演播室聚光灯晕、CRT 扫描线、屏幕内阴影与金属包边全部采用预烘焙底图或 `CanvasKit` 多层半透明几何填充实现。
- **字体可读性**：主大屏内所有表格文字、比分、球员姓名严格保持 **`>= 12px`**（复用 `drawText` / `mobileFontSize` 硬下限）。
- **配色体系**：
  - 演播室暗场背景：`#10151C` / `#161D27`（深播音室炭蓝）
  - 主大屏底色：`#1A2330` 配合 2px 浅灰丝印网格 `#243040`
  - 强调色：节目红 `#E03C31`（`ON AIR` / 降级区）、转播金 `#F2B705`（T1 专属 / 冠军 / 超级巨星）、草坪绿 `#2EB872`（升级区 / 我队 `LIVE` 标识）

---

## 四、中央弧形转播主大屏布局规范

主大屏总区域 `(204, 62, 872, 566)` 内部拆分为三大结构：

```text
+-----------------------------------------------------------------------------------+
| [左侧频道条 124px] | [顶部视图标签栏 h=46px: 积分榜 | 赛程 | 射手榜 | 助攻榜 | 金童榜]  |
|  T1 超级联赛 [★]   |---------------------------------------------------------------|
|  T2 冠军联赛       |                                                               |
|  T3 甲级联赛       |                   主数据视口 (w=732px, h=504px)                |
|  T4 乙级联赛       |   - 支持滚轮（按各级别队数动态计算 maxScroll）与触屏上下拖拽    |
|  T5 丙级联赛       |   - 点击球队行：弹出球队详情（真实固定阵容 / 近期战绩 / 主客配色）  |
|  T6 地区联赛       |   - 点击球员行：弹出球员档案（CA/PA、特技、履历、是否我队旧将）     |
|  T7 业余联赛 [LIVE]|                                                               |
+-----------------------------------------------------------------------------------+
```

### 4.1 左侧：7 级联赛频道切换条 (`w: 124px`)

- 纵向排列 **T1 至 T7** 共 7 个频道按钮（每个按钮高度 `70px` 满足 `>= 44×44` 触控热区，间距 `6px`）：
  - **层级编号与简称**：如 `CH-1 · T1 超级`、`CH-2 · T2 冠军` … `CH-7 · T7 业余`。
  - **玩家所在级别高亮**：自动标注绿色 **`LIVE · 我队`** 徽章与微弱信号条，切屏后顶部仍保留“返回我队频道”快捷按钮。
  - **关注标记**：若某级别存在**玩家卖出的旧将**或 **T1 序章彩蛋人物（陈小宇）**，在对应频道按钮右下角显示小巧的 **`旧将` / `★焦点`** 提示点。
  - **切台微动效**：切换频道时触发 `140ms` 的轻量水平扫描线闪过效果（纯矩形条位移，零性能开销），强化电视切台手感。

### 4.2 顶部：内容视图标签栏 (`h: 46px`) & 交互滚动规范

横向排列 5 个转播数据切页，全部支持滚轮翻页（`LeagueScreen.onWheel` 需按当前 `tier` 的实际队数/条目数动态计算 `maxScroll`，替代旧版写死的 `maxScroll = 9`）与触屏上下拖拽：
1. **`积分榜`（Standings）**：排名、升降级色带（T1 冠军/降级区、其余级别升级/降级区）、队徽色块、球队名称（含 `↑升班马` / `↓降班马` 标签）、赛/胜/平/负、净胜球、积分、近 5 轮走势圆点（`W/D/L`）。
2. **`赛程`（Fixtures & Results）**：支持在视口顶部切换轮次（`< 第 N 轮 >`，默认定位到当前最新已完赛轮次 & 下轮预告），展示该级别本轮所有场次对阵、比分、进球者与重要事件标记。
3. **`射手榜`（Top Scorers）**：排名、球员名（旧将标注 `[旧将]`、陈小宇标注 `[★]`）、所属俱乐部、年龄、出场、进球数（含点球）、场均评分（基于 `seasonStats.ratingSum`）。
4. **`助攻榜`（Top Assisters）**：排名、球员名、所属俱乐部、年龄、出场、助攻数、场均评分。
5. **`金童榜`（U21 Golden Boy）**：筛选当前选中级别（或全金字塔 U21 焦点）21 岁及以下新星，展示 CA 走势、身价与赛季贡献。

---

## 五、全 7 级真实持久世界架构（防穿帮核心）

### 5.1 金字塔规模与升降级守恒修正（`LeagueScheduler.ts`）

对齐现有梯形规模（全 7 级共 **106 支球队**），并修复相邻级别升降级名额不守恒的问题，确保任意级别每赛季球队总数严格恒定（`Tier[k].promoteCount === Tier[k-1].relegateCount`）：

| 级别 | 联赛名称 | 球队数 | 常规赛轮数 | 升级名额 | 降级名额 | 基准 CA |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **T1** | 第1级 · 超级联赛 | 18 | 34 轮 | 0 | **3** | 82 |
| **T2** | 第2级 · 冠军联赛 | 18 | 34 轮 | **3** | **3** | 76 |
| **T3** | 第3级 · 甲级联赛 | 18 | 34 轮 | **3** | **3** | 70 |
| **T4** | 第4级 · 乙级联赛 | 16 | 30 轮 | **3** | **3** | 63 |
| **T5** | 第5级 · 丙级联赛 | 14 | 26 轮 | **3** | **3** | 54 |
| **T6** | 第6级 · 地区联赛 | 12 | 22 轮 | **3** | **3** | 48 |
| **T7** | 第7级 · 社区业余联赛 | 10 | 18 轮 | **3** | 0 | 42 |

> **关键对齐**：由于各级别轮次不同（18–34 轮），玩家每打完 1 轮，其余未结束的级别同步推进 1 轮；当玩家所在级别常规赛率先打完进入赛季结算时（例如 T7 打完第 18 轮），后台将 **尚未完赛的其余级别剩余轮次（第 19–34 轮）一次性快速模拟至终盘**，然后再统一执行全金字塔升降级交接。

### 5.2 数据模型扩展（`packages/core/src/types.ts`）

#### 1) 球员赛季统计补充评分字段 `DraftPlayer.seasonStats`
```ts
seasonStats: {
  // ...现有字段保留
  ratingSum?: number;      // 赛季累计比赛评分（用于计算射手榜/助攻榜场均评分）
  ratingMatches?: number;  // 有效评分场次
}
```

#### 2) 俱乐部持久名录扩展 `ClubDirectoryEntry`
```ts
export interface ClubDirectoryEntry {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  awayPrimaryColor?: string;
  awaySecondaryColor?: string;
  baseStrength: number;
  // === 新增持久化字段 ===
  tier: number;                      // 当前所属级别 1..7
  squad: DraftPlayer[];              // 该俱乐部真实持久化的阵容（非玩家 AI 队精简为 18 人）
  formation?: FormationName;         // 常用阵型，如 '4-3-3' / '4-4-2'
  style?: TacticalStyle;             // 常用战术风格
  ecoTag?: string;                   // 建队生态标签
  lastSeasonTier?: number;           // 上赛季所在级别（用于计算 ↑升班马 / ↓降班马 标签）
  lastSeasonRank?: number;           // 上赛季最终排名
  clubHistory?: { season: number; tier: number; rank: number; points: number }[];
}
```

#### 3) 非玩家级别轻量赛季状态 `WorldTierSeasonState`
```ts
export interface WorldTierFixture {
  round: number;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  goalScorerIds?: string[];          // 对应 squad 中真实球员 id
  assistPlayerIds?: string[];        // 对应 squad 中真实球员 id
}

export interface WorldTierSeasonState {
  tier: number;
  standings: StandingRow[];          // 与玩家级别完全同构的积分榜结构
  fixtures: WorldTierFixture[];      // 当前赛季双循环赛程（跨季结算后清理，仅保留摘要）
  currentRound: number;
  finished: boolean;
}
```
在 `LeagueSaveState` 中新增：
- `worldTierSeasons?: Record<number, WorldTierSeasonState>`（存储除玩家当前级别外的其余 6 个级别的实时赛季状态）。

#### 4) 新闻直达频道字段 `NewsItem`
```ts
export interface NewsItem {
  // ...现有字段保留
  actionTier?: number;               // 点击新闻前往演播室时自动切台的目标级别 (1..7)
}
```

### 5.3 存档体积控制与多端存储保护（防 `localStorage` 爆仓）

全 7 级 106 队如果每队按 26 人完整存储再加 1,562 场赛程，单个存档 JSON 会达到 `2.5–3.2 MB`，在浏览器端 3 槽位 `localStorage`（5MB 上限）下极易触发 `QuotaExceededError`。因此执行以下硬性瘦身策略：
1. **非玩家 AI 阵容精简为 18 人**：足够覆盖 11 名首发 + 7 名替补与伤停轮换（106 × 18 = 1,908 人），仅当玩家所在级别需要建队且某 AI 队不足 26 人时按需从梯队补足。
2. **剥离非玩家球员冗余字段**：非玩家 `ClubDirectoryEntry.squad` 不持久化长文本 `trait`、`paEstMin/Max` 与空的 `formationFamiliarity` 对象，需要展示时由属性与词条实时推导。
3. **跨季清理旧赛程**：进入新赛季时重置 `worldTierSeasons` 的 `fixtures` 明细，仅在 `ClubDirectoryEntry.clubHistory` 保留简明历史战绩（每队最多保留最近 10 季）。
4. **Web 端压缩兜底**：`apps/steam/src/main.ts` 在写入 `localStorage` 时如检测到接近配额或大存档，支持轻量字符串压缩或仅在本地保留完整多槽位。

### 5.4 世界初始化、跨级模拟与零重抽原则

1. **开档一次性生成全 7 级完整阵容**：
   - 在新档初始化 `generateTierPyramid` 时，按各级别 `baseCA` 为全 7 级共 106 支球队一次性生成真实 `squad`（18 人/队）并写入 `leaguePyramid`。
   - **向后兼容旧存档**：读取旧存档时，若发现某支 `ClubDirectoryEntry` 缺少 `squad` 或 `worldTierSeasons` 未初始化，仅补生成一次并立即持久化，后续不再重抽。
2. **玩家升/降级时直接读取目标级别真实班底**：
   - 玩家从 T7 升入 T6 时，`startNewSeason()` 直接从 `leaguePyramid[6]` 取出经过真实赛季结算与升降级交接后的 11 支 AI 球队及其真实 `squad` 组建新赛季联赛，实现 **100% 人物与战力连续性**。
3. **跨级别同步轮次模拟（< 1ms）**：
   - 玩家每推进 1 轮，`LeagueManager` 调用 `simulateWorldRound(round)` 为其余 6 个未完赛级别各推进 1 轮：
   - 按主客队首发平均 CA + 主场加成做轻量泊松进球模拟，按位置与 CA/特技权重分配 `goalScorerIds` 与 `assistPlayerIds`，累加至 `squad` 球员的 `seasonStats`（含 `ratingSum`）并更新 `WorldTierSeasonState.standings`。

### 5.5 AI 俱乐部球员生命周期：引援、退役与旧将真实落户

1. **AI 球员成长与衰老退役**：
   - 赛季末统一结算全 7 级所有球员年龄 `+1`，依据 `PA` 与本季出场/进球计算 `CA` 增减（33 岁以上触发退役判定，从 `squad` 移除；若低于 18 人自动提拔 17–19 岁青训新星补齐）。
2. **AI 间转会撮合**：
   - 每个休赛期在全金字塔触发 20–35 笔真实跨队转会（强队挖角低级高光射手/新星，或补强短板位置），真实从原队 `squad` 移入新队 `squad`，同步播报至演播室跑马灯与《绿茵快报》。
3. **玩家卖出球员真实落户买家俱乐部**：
   - 改造 `LeagueManager.listPlayerForAuction()` 与 `sellPlayerToMarket()`：买家池直接从 `leaguePyramid` 真实筛选同级或更高级别有意向的俱乐部。
   - 成交后，将该球员（带 `formerUserClub = true`）**真实 `push` 进目标俱乐部的 `ClubDirectoryEntry.squad`**，并同步写入 `worldChronicle.alumniWatch` 关联真实 `playerId` 与 `clubId`。此后该旧将在买家俱乐部踢满全季，演播室对应频道榜单与《绿茵快报》直接读取其真实出场与进球数据。

---

## 六、顶级联赛（T1）序章彩蛋暗线：#19 陈小宇 × 曙光竞技

### 6.1 T1 固定落位与角色延续

- **曙光竞技入驻 T1**：在 `PlayerPool.ts` 的 `generateTierPyramid` 初始化 T1 时，固定将 **曙光竞技**（`club_dawn`，沿用序章深红/琥珀金配色；若玩家自定义队名恰好叫“曙光竞技”则自动改为“新曙光竞技”避让）写入 T1 第 1 档强队序列。
- **陈小宇延续**：将序章 `prologue_st_19`（21 岁，ST，初始 CA 76 / PA 93）作为曙光竞技的持久化首发前锋写入其 `squad`，保留其序章经历与老队长 `#10 梅利纳` 的传承标记。

### 6.2 跨赛季自动成长曲线（暗线引擎）

| 时期 | 年龄 | CA 区间 | 演播室与 T1 赛场表现 |
| :--- | :---: | :---: | :--- |
| **S1–S2（新星崛起）** | 21–22 | 76 → 82 | 站稳 T1 曙光竞技主力，登上 T1 射手榜前 10；演播室与报纸偶有报道。 |
| **S3–S4（核心锋霸）** | 23–24 | 83 → 87 | 解锁第 1 个金色 `PlayStyle+`（**禁区狐狸+** / **远射重炮+**），常驻 T1 射手榜前三、争夺金靴。 |
| **S5+（超级巨星）** | 25+ | 88 → 93 | 觉醒双金标超级巨星形态（`★ SUPERSTAR`），并随年份自然接过曙光竞技 `#10` 袖标，稳定输出单季 22+ 进球。 |

### 6.3 演播室曝光与 T1 重逢剧情

1. **T1 频道专属露出**：玩家在 T7–T2 期间切台至 **CH-1 · T1 频道**时，曙光竞技阵中陈小宇名字旁带有金色 **`[★ 序章故人]`** 徽章；点击其档案可查看逐季真实数据履历与老队长寄语。
2. **升入 T1 巅峰重逢（Milestone Event）**：当玩家首次带队升入 **T1 超级联赛** 的赛季初，触发一次演播室特别新闻与邮件事件——**《顶峰相见》**，并在首回合对阵曙光竞技前夕制造宿命对决氛围。

---

## 七、全金字塔《绿茵快报》叙事联动（`NewsGenerator.ts`）

将《绿茵快报》从单级局内新闻升级为**全 7 级真实持久世界的媒体窗口**，并与演播室实现一键切台联动：

### 7.1 真实事件抓取源（替代假随机生成）
1. **陈小宇 × 曙光竞技专题追踪**：
   - 读取 T1 曙光竞技与 `prologue_st_19` 的真实比赛与赛季数据，在关键节点生成专属报道（优先级仅次于“豪门挖角”与“本队金标觉醒”）：
     - **高光场次**：陈小宇在 T1 单场梅开二度/帽子戏法、或攻破 T1 卫冕冠军球门；
     - **成长里程碑**：陈小宇觉醒金色 `PlayStyle+`、跨入 `CA 88+` 巨星行列、或季中领跑 T1 射手榜；
     - **情怀联动**：当玩家从 T7 升至 T4/T2 时，报道穿插采访彩蛋（如“25 岁陈小宇蝉联 T1 月最佳，坦言仍在关注昔日恩师在低级别联赛的逆袭之路”）；若玩家与陈小宇同在 T1 争冠，报道直接升级为“师徒重逢 / 榜首德比前瞻”。
2. **跨级别真实故事（T1–T7 全景扫描）**：
   - 从 `worldTierSeasons` 各级别本轮真实赛果与积分榜中提取戏剧性事件：
     - **爆冷与屠杀**：如 `【T2 爆冷】榜尾升班马客场 3:0 掀翻领头羊铁壁城`；
     - **连胜与保级泥潭**：某级别球队豪取 5 连胜或深陷降级区；
     - **金童与转会风云**：某低级别 U21 小妖单季 12 球被 T1/T2 豪门重金挖走；
     - **旧将真实战报**：玩家卖出的旧将在真实买家俱乐部进球、助攻或登顶该级射手榜（读取真实 `squad` 统计，不再随机编造）。

### 7.2 报纸 → 演播室一键切台交互
- 在 `NewsItem` 中增加 `actionTab: 'league'` 与 `actionTier?: number`（例如陈小宇新闻固定带 `actionTier: 1`，旧将新闻带买家所在 `tier`）。
- 玩家在门户页阅读《绿茵快报》点击**「前往演播室查看」**时，直接进入 `LeagueScreen` 并自动切台到 `actionTier` 对应频道，形成“**看早报发现故事 → 切演播室频道查真实积分榜与球员档案**”的完整闭环。

---

## 八、美术资产需求（PITCH PRINT 演播室底图）

需生成 1 张 **1280 × 720** 静态场景底图（如 `assets/art/bg_league_studio.webp`），并在 `AssetLoader.ts` 注册 `bg_league_studio`，作为 `LeagueScreen` 的基础环境层，所有动态屏幕内容（文字、积分榜、高亮框、脉冲灯）均由 Canvas 在代码层精准叠加渲染。

### 美术生成 Prompt（PITCH PRINT v1.0 规范）

> **Prompt**:  
> `2D stylized vector illustration in PITCH PRINT screenprint football editorial style, wide interior shot of a retro 1990s-inspired football TV broadcast studio and post-match punditry set, 1280x720 composition. Upper ceiling features dark steel lighting truss with warm amber tungsten floodlights casting subtle geometric light beams. Center focal point is a large wide curved dark-slate broadcast main screen frame (empty dark interior #1A2330, clean unobstructed rectangle area from x=204 to x=1076, y=62 to y=628 for UI overlay). Left and right flanking studio walls have retro dark CRT monitor frames. Foreground bottom features a sleek dark wood and brushed metal football punditry desk with two subtle silhouette microphones and an empty horizontal dark ticker bar strip along the very bottom edge. Deep charcoal navy background (#10151C), crisp screenprint linework, subtle halftone paper grain texture, muted retro red and warm gold accents, zero text, zero numbers, zero logos, flat clean UI-ready dark screen interiors.`

---

## 九、性能控制与验收标准

### 9.1 性能与存储约束
- **帧率与内存**：演播室底图单张懒加载缓存，切台 `140ms` 过渡动画仅重绘主大屏局部区域，禁止逐帧全屏滤镜或高斯模糊。
- **跨端适配**：左侧 7 级频道条与顶部 5 个视图 Tab 的点击热区均不小于 `44×44` 逻辑像素，支持滚轮与触屏拖拽，超宽屏左右无黑边。
- **存档体积红线**：全 7 级 106 队持久化后的单存档序列化体积控制在 **`< 1.2 MB`**（非玩家 AI 队 18 人 + 精简冗余字段 + 跨季清赛程），保障浏览器端 `localStorage` 多槽位稳定读写。

### 9.2 核心验收清单（QA Checklist）
1. **视觉布局验收**：
   - 演播室场景完整呈现顶棚灯架、`ON AIR` 指示灯、左右监视器、前景主播台与底部滚动新闻条，顶棚右上角控制台与左侧 `NavRail` 无任何遮挡重叠。
   - 中央弧形转播主大屏 **左侧为 T1–T7 频道切换条**，**顶部为积分榜/赛程/射手榜/助攻榜/金童榜标签**，20:9 宽屏下两侧自然出血铺满。
2. **全 7 级持久化防穿帮验收**：
   - 检查 `LEAGUE_TIERS` 全 7 级升降级名额严格守恒（每级球队数跨多赛季不变）。
   - 开档后在 T7 观察并记录 T6 某支球队的队名、积分与当家射手；升入 T6 后，新赛季 T6 联赛中该球队（除正常升入 T5 或降入 T7 的球队外）及该名射手依然存在且履历连续。
   - 玩家卖出球员后，切台到演播室对应买家频道，可在该买家俱乐部的 `squad` 与射手榜中查到该旧将的真实出场与进球数据。
3. **T1 序章彩蛋 × 《绿茵快报》联动验收**：
   - 推进 3–5 个赛季后，切台至 **CH-1 · T1 频道**，可在 **曙光竞技** 阵中及 T1 射手榜稳定检索到 **陈小宇**，其年龄随赛季同步增长、CA 达到超级巨星水平且带有金色 `PlayStyle+` 徽章。
   - 《绿茵快报》可真实刊登陈小宇、曙光竞技及跨级别爆冷/旧将新闻，点击新闻跳转按钮可直接打开演播室并自动切台至对应级别频道。
4. **工程门禁**：
   - `npm run typecheck`、`npm run build:web`、`npm run cli:e2e` 全部通过，且零控制台报错。
