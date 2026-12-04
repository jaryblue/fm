# Step 3 实施手册：AI 满体能与难度滑块 × 联赛球探迷雾 × 轻量真实转会

> 适用项目：`fm-league`（《再开一局》）  
> 前置状态：Step 1（7 级 CA/PA 天花板 + 魔鬼特训重塑）与 Step 2（青训刮刮乐）已全部合入并验证通过；`packages/core/src/types.ts` 中的转会/租借/谈判字段以及 `zh-CN-manager.ts` / `en-manager.ts` 的双语词条已预先补齐，可直接复用。

---

## 一、AI 球队体能机制重塑与难度滑块（替代复杂轮换修补）

### 1.1 背景与根因
此前 AI 在第 6~8 轮以后开场全员红条，根源在于 AI 只有 18 人名单、赛后恢复偏低（`+17 / +36`），且 `replaceUnavailableStarters` 位置加分（同位 `+1000` vs 同线 `+300`）压过了体能权重。与其维护一套容易失衡的 AI 跨轮轮换算法，不如采用更干净的方案：**取消 AI 跨轮疲劳累积 + 提供可破上限的 AI 难度滑块**。

### 1.2 AI 每场满体能开局（`LeagueManager.ts`）
- **跨轮重置、单场照常消耗**：
  - 在 `completeCurrentRoundWithUserResult` 结算每轮赛后（以及 `buildTeamSetup` 赛前兜底）时，对所有 `!club.isUser` 的 AI 球队，将未伤停球员的 `fitness` 重置为 `100`、`strainWarning = false`。
  - **比赛 90 分钟内体能消耗逻辑保持不变**：AI 球员在单场比赛中依然会因高位逼抢、冲刺而掉体力，玩家下半场换生力军冲击对手体能槽的战术价值完全保留。
- **简化 `replaceUnavailableStarters`**：AI 不再因体能疲劳排除主力，仅在球员伤病或停赛时启用替补填补空缺。

### 1.3 设置项：AI 球队难度滑块（`100% ~ 150%`，可突破属性上限）
- **档位与持久化**：
  - 滑块范围 **`100% ~ 150%`**（步长 `5%`，默认 `100%`），UI 附带直观参考标签：`100% 标准` / `115% 进阶` / `130% 困难` / `150% 地狱`。
  - 存储在游戏设置中（如 `aiDifficultyPct?: number`，默认 `100`），支持随时调整。
- **纯运行时缩放，严禁污染存档**：
  - **只在 `buildTeamSetup` 为 `!club.isUser` 生成比赛阵容快照时**，将球员各项能力属性乘以 `mult = aiDifficultyPct / 100`。
  - 绝对不修改 `club.squad` 或 `leaguePyramid` 中的持久化 `ca` 与 `attributes`，彻底杜绝“拉高难度 → 买走超模 AI 球员 → 调回 100%”的白嫖漏洞，并保证随时调回 `100%` 无损还原。
- **完全线性直乘 + 关键边界属性保护**：
  - 常规对抗/技术属性（`passing`、`dribbling`、`strength`、`defending`、`positioning`、`composure`、`stamina`）允许**完全线性直乘 `mult` 并突破 99 上限**（150% 就直接乘 1.5），让高难度 AI 呈现出真正的压迫感。
  - 对直接决定物理极值或极端概率的 3 项关键属性（`shooting`、`goalkeeping`、`pace`）做折中保护（如超 99 部分降权或设安全封顶，同时在比赛引擎的射门距离/命中率与门将扑救率公式上做硬 `clamp`），避免出现“后场直接远射必进”“门将 100% 扑救场场 0-0”“物理瞬移”等破坏观感的情况。
- **挑战荣誉反馈（可选加分）**：当赛季在 `aiDifficultyPct >= 115` 下夺冠/升级时，在赛季结算与荣誉记录中附带难度徽章。

---

## 二、Step 3 模块一：联赛球探迷雾（复用 `opponentIntel` + `PlayerModal.scoutFog`）

### 2.1 设计原则
- **零新增存档字段**：直接复用 `state.opponentIntel[clubId].familiarity`（0~100）与 `metaLevels.scout`。
- **豁免规则**：玩家本俱乐部球员、`formerUserClub === true`（本队旧将）永久返回 `fog = 2`（全透明）。

### 2.2 迷雾分档规则

| 对目标俱乐部了解度（`familiarity`） | 迷雾档位 | 联赛榜单 / 俱乐部名单显示 | `PlayerModal` 详情显示 |
| :---: | :---: | :--- | :--- |
| **0% ~ 29%**（陌生 / 跨级未交手） | `0` | `CA ~XX`（5 分段粗估） / `PA ???` | `scoutFog: true, revealCount: 3` |
| **30% ~ 69%**（交手过 / 初次考察 / 本级且球探部 Lv.4+） | `1` | 精确 `CA` / 确定性模糊 `PA min~max`（`±6`） | `scoutFog: true, revealCount: 6` |
| **70% ~ 100%**（多次交手 / 深度考察 / 本级且球探部 Lv.8+） | `2` | 精确 `CA / PA` | `scoutFog: false, revealCount: 10` |

- **确定性 `PA ±6` 区间（防切页跳动泄密）**：`fog = 1` 时的模糊区间禁止在渲染时随机偏移，必须基于 `player.id` 做确定性哈希偏移（或直接复用 `DraftPlayer` 已有的 `paEstMin` / `paEstMax`），保证每次打开显示一致。

### 2.3 需新增的 `LeagueManager.ts` 方法
1. `getClubIntelFamiliarity(clubId: string): number`
   - 若 `clubId === this.state.userClubId` 返回 `100`；否则返回 `this.state.opponentIntel?.[clubId]?.familiarity ?? 0`。
2. `getClubScoutFogLevel(clubId: string, player?: DraftPlayer): 0 | 1 | 2`
   - 本队或 `player?.formerUserClub` → `2`；
   - `fam >= 70` 或 `(sameTier && scoutLv >= 8)` → `2`；
   - `fam >= 30` 或 `(sameTier && scoutLv >= 4)` → `1`；
   - 其余 → `0`。
3. `getScoutClubCost(clubId: string, clubTier?: number): number`
   - 基础费用 `35 + Math.max(0, (this.state.currentTier ?? 7) - (clubTier ?? this.state.currentTier ?? 7)) * 8`（跨级考察略贵），乘以球探部折扣（`scoutLv >= 8 ? 0.5 : scoutLv >= 5 ? 0.65 : scoutLv >= 4 ? 0.8 : 1.0`）。
   - 若当前 `familiarity >= 50`（仅剩最后冲刺深度解锁），二次考察享 **7 折优惠**，避免差 5%~15% 却付全价的亏感。
4. **3 轮延时球探考察（`activeScoutMissions`）**：
   - 球探槽位挂钩球探部等级：`Lv.0~3` 同时 1 队、`Lv.4~7` 同时 2 队、`Lv.8+` 同时 3 队；单次耗时默认 **3 轮**（`scoutLv >= 6` 缩至 **2 轮**），完成后了解度 **`+40%`**（两次稳破 70% 全透明）。
   - `scoutLeagueClub(clubId: string, clubTier?: number)`：校验非本队、了解度 `< 100`、未在考察队列中、有空闲槽位且资金充足 → 扣费。
   - **转会窗加急即时交付**：若当前处于 `SUMMER_WINDOW` 或 `WINTER_WINDOW`（无比赛轮次推进），视作加急球探报告当场交付 `+40%`；赛季进行中则推入 `state.activeScoutMissions`。
   - **每轮推进与季末自动结项**：每轮赛后递减 `roundsLeft`，归零时自动结算 `+40%` 并写入完成提示（若该队恰好是下一轮对手，同步刷新 `interMatchPrep.matchupIntel`）；赛季末进入休赛期时自动结项所有未完任务。
5. **跨赛季熟悉度自然衰减（`startNewSeason`）**：
   - 跨赛季继承 `opponentIntel` 时（`LeagueManager.ts` L2286 附近），对所有记录执行自然衰减：`rec.familiarity = Math.max(0, rec.familiarity - 20)`（新赛季球队阵容更迭，往季情报逐步过时）。

### 2.4 `LeagueScreen.ts` UI 改造点
- **榜单区（`renderPlayerBoardViewport` L1338 附近）**：
  - 按 `row.clubId` 计算 `fog = league.getClubScoutFogLevel(row.clubId, row.player)`。
  - `fog === 0` 时 CA 列显示 `~${Math.round(p.ca / 5) * 5}`；按 CA 排序时对 `fog === 0` 球员使用展示模糊值参与排序（避免通过精确顺序倒推真实 CA）。
  - 点击球员透传 `actions.onInspectPlayer(p, { scoutFog: fog < 2, revealCount: fog === 2 ? 10 : fog === 1 ? 6 : 3 })`（同步扩展 `LeagueRenderActions.onInspectPlayer` 签名并在 `GameApp.ts` 透传给 `playerModal.open`）。
- **俱乐部详情弹窗（`renderClubDetailModal` L1380 附近）**：
  - 顶部副标旁显示了解度徽章（`t('league.club_fam', { fam })`）与 **「派球探考察」** 按钮（`t('league.club_scout_btn', { cost })`，满 100% 显示 `t('league.club_scout_done')`）。
  - 球员行按 `fog` 显示 `CA ~XX / PA ???`、`CA XX / PA min~max` 或 `CA XX / PA XX`。
  - 当转会窗开放且非本队时，每行右侧展示 **「询价」** 或 **「租借」** 快捷按钮（点后调用 `startTransferNegotiation` 并跳转至转会市场谈判浮层）。

---

## 三、Step 3 模块二：轻量真实世界转会 × 租借 × 3 轮谈判 × 新援保护期

### 3.1 数据模型（`packages/core/src/types.ts`）
- **已预置字段**：
  - `DraftPlayer`：`sourceClubId`、`sourceClubName`、`sourceClubTier`、`marketTag`（`'relegated_sale' | 'contract_year' | 'u21_loan' | 'tier_starter'`）、`isLoanedIn`、`loanFromClubId`、`loanFromClubName`、`loanBuyoutFee`、`sellOnClausePct`。
  - `TransferMarketState`：`activeNegotiation?: TransferNegotiationState | null`。
- **需补充 3 个轻量字段**：
  - `DraftPlayer.joinedSeason?: number`：记录新援入队赛季（用于“本赛季新援待满一赛季方可出售”的精准判定，不与 UI 高亮用的 `isNewSigning` 耦合）。
  - `TransferMarketState.collapsedPlayerIds?: string[]`：记录本转会窗内谈崩锁定的球员 ID，换窗清空。
  - `TransferMarketState.negotiationPriceCache?: Record<string, { askingPrice: number; reservePrice: number }>`：缓存本转会窗内对同一球员已生成的标价与隐藏底价，防止退出重开反复刷底价，换窗清空。

### 3.2 真实世界转会池（替代凭空刷假人）
在 `LeagueManager.ts` 新增 `private buildRealWorldTransferPool(tier, shelfSize, trLv, scoutLv): DraftPlayer[]`，供 `getTransferMarketState`、`refreshTransferShelfForWindow`、`refreshTransferShelf` 统一调用：
1. 调用 `ensureWorldPyramidIntegrity(this.state)`，从 `this.state.leaguePyramid` 收集非本队真实球员（排除已退役、陈小宇及已在用户阵中的 ID）：
   - **降级抛售（`relegated_sale`）**：来自 `tier` 中 `lastSeasonTier < tier` 的降级队主力（标价 90% 折让）。
   - **上级可租借 U21（`u21_loan`）**：来自 `Math.max(1, tier - 2)` ~ `Math.max(1, tier - 1)` 中 `age <= 21` 且非队内前 11 CA 的边缘新星（支持低价单赛季租借）。
   - **合同年折价（`contract_year`）**：来自同级或下 1 级球队中 `age >= 24` 的主力（标价 85% 折让）。
   - **联赛即战力（`tier_starter`）**：来自同级与相邻级别球队的常规轮换/主力。
2. 每个抽中的球员深拷贝一份放入 `tm.marketPool`，写入 `sourceClubId` / `sourceClubName` / `sourceClubTier` / `marketTag`，其 `scoutFogLevel` 直接由 `getClubScoutFogLevel(sourceClubId, p)` 决定（不再硬编码 1 或 2）。
3. 数量不足 `shelfSize` 时才用 `generateShuffleSet` + `clampPlayerPAForTier(p, tier, true)` 兜底补齐。

### 3.3 声望意愿墙 + 3 轮快捷谈判 + 租借 + 20% 二转分成

1. **`startTransferNegotiation(playerId, sourceClubId?, mode = 'buy')`**
   - 校验转会窗开放、大名单未满 `MAX_CLUB_ROSTER`、且 `playerId` 不在 `tm.collapsedPlayerIds` 中。
   - 从 `tm.marketPool` 或 `leaguePyramid` 找到目标球员与所属俱乐部（`sellerTier`）。
   - **声望意愿墙**：若 `mode === 'buy'` 且 `sellerTier <= curTier - 2`（高 2 级及以上），直接返回 `{ ok: false, reason: t('lm.neg.err_rep_wall', ...) }`。
   - **租借资格**：若 `mode === 'loan'`，仅允许 `p.age <= 21` 且 `sellerTier <= curTier`（同级或上级 U21）。
   - **定价与底价缓存**：
     - 若 `tm.negotiationPriceCache[cacheKey]` 已存在，直接复用；否则生成并缓存：
     - `buy`：`askingPrice = Math.round(marketValue * tagDiscount * getBuyDiscountRate())`，隐藏底价 `reservePrice = Math.round(askingPrice * (0.82 + Math.random() * 0.13))`（区间 `82% ~ 95%`，确保三档报价均有真实博弈空间）。
     - `loan`：`askingPrice = Math.max(18, Math.round(marketValue * 0.24))`，`reservePrice = Math.round(askingPrice * 0.88)`，`loanBuyoutFee = Math.round(marketValue * 1.05)`。
   - 写入 `tm.activeNegotiation`（`patience: 3, maxPatience: 3, round: 1, sellOnEnabled: false, status: 'open'`）。

2. **`toggleNegotiationSellOn()`**
   - 仅限 **`mode === 'buy'` 且 `player.age <= 24`** 时可勾选 `sellOnEnabled`（高龄即战力卖家不接受二转分成条款，防白嫖 15% 折扣）。
   - 开启后当期现金要价与底价统一打 **85 折**，成交后写入 `p.sellOnClausePct = 20`。

3. **`submitNegotiationBid(bidTier: 'low' | 'mid' | 'full')`**
   - 有效标价 `effAsk = sellOnEnabled ? Math.round(askingPrice * 0.85) : askingPrice`，有效底价 `effRes = sellOnEnabled ? Math.round(reservePrice * 0.85) : reservePrice`。
   - 三档快捷报价：**`low = 84%`**、**`mid = 91%`**、**`full = 100%`**（均基于 `effAsk`，配合 `82%~95%` 底价区间，消除“低报价必败”死按钮）。
   - 校验 `clubFunds >= bidAmt`。
   - **15% 偶发 AI 截胡抬价**（第 1 轮且 `!rivalBidRaised` 且 `bidTier !== 'full'`）：`askingPrice` 和 `reservePrice` 上浮 8%（同步更新缓存），标记 `rivalBidRaised = true`，返回 `t('lm.neg.rival_raised', ...)`。
   - **成交判定**：`bidAmt >= effRes || bidTier === 'full'` → 扣款、将球员写入用户 `clubRoster`（写入 `joinedSeason = this.state.seasonNumber`；租借时标记 `isLoanedIn: true`、`loanFromClubId`、`loanBuyoutFee`；二转时标记 `sellOnClausePct: 20`），若处于 `SUMMER_WINDOW` / `WINTER_WINDOW` 同步调用 `syncWindowRosterToClub()`。
   - **双端移除同步（防同级“分身球员” Bug）**：调用 `removePlayerFromWorldClub(sellerClubId, playerId)`，从 `leaguePyramid` 对应俱乐部移除该球员并补入 1 名青训新秀；**若卖方同时存在于本赛季 `this.state.clubs`（同级别对手）**，同步从 `club.squad` 移除该球员、清理 `starterIds` / `captainId` 残留引用，并补入同一名新秀，最后从 `tm.marketPool` 移除。
   - **被拒判定**：`patience -= 1`；若 `patience <= 0` 则 `status = 'collapsed'`，并将 `playerId` 写入 `tm.collapsedPlayerIds`（本窗不可再谈该球员）。

4. **新援保护期、二转分成全入口结算 & 租借全生命周期防护**
   - **本赛季新援禁止出售（青训自产豁免）**：在 **`quickSellRosterPlayer`** 与 **`listPlayerForSale`** 两处统一校验 `p.joinedSeason === this.state.seasonNumber`，满足时拒绝出售并提示「本赛季新援，需待满一个赛季后方可出售」。仅外部引援（转会市场、3 轮谈判、经纪人等）写入 `joinedSeason`；**开档初始阵容与本赛季从自家青训提拔的新人**均不写 `joinedSeason`，允许当季直接出售套现。
   - **租借球员禁止出售**：在 `quickSellRosterPlayer` 与 `listPlayerForSale` 两处统一拦截 `p.isLoanedIn === true`。
   - **二转分成全入口兑现**：在 **`acceptTransferOffer`** 与 **`quickSellRosterPlayer`** 两处结算卖人收益时统一检查 `sold?.sellOnClausePct > 0`，扣除 `cut = Math.round(gross * pct / 100)`，实收 `gross - cut`，提示追加 `t('lm.neg.sell_on_deduct', { cut })`。
   - **季末买断前置与租借归队**：
     - 在赛季结算 / 休赛期总结界面为到期租借球员提供 **「触发买断（`loanBuyoutFee`）」** 按钮（调用 `buyoutLoanedPlayer(playerId)`，扣款后将 `isLoanedIn = false`，保留球员继续效力）。
     - 在 `startNewSeason(..., carryOverSquad = true)` 跨季继承 `prevRoster` / `prevPersistent` 时，过滤掉仍为 `p.isLoanedIn === true` 的到期租借球员，将其（保留成长后的 CA/属性）归还至 `loanFromClubId`，同步清理 `rosterSelectedIds` / 队长引用并校验最低人数与门将兜底。

### 3.4 `ClubRosterScreen.ts` 谈判浮层与出售锁 UI
- 转会货架每张球员卡新增来源俱乐部名（`p.sourceClubName (T?)`）与 `marketTag` 彩色标签（`t('lm.tm.tag.' + p.marketTag)`）；若 `p.formerUserClub === true` 可额外展示轻量「旧将」徽章。
- 原「签下」按钮改为调用 `league.startTransferNegotiation(p.id, p.sourceClubId, p.marketTag === 'u21_loan' ? 'loan' : 'buy')`，弹出居中谈判浮层（`renderNegotiationModal`）：
  - 顶部：球员头像、姓名、CA/PA（遵循迷雾）、所属俱乐部与当前标价；
  - 中部：3 格耐心进度条 + 上轮反馈文案 +（仅买断模式且 `age <= 24`）可切换的「20% 二转分成（现价立减 15%）」勾选按钮；
  - 底部：三档快捷报价按钮（`压价 84%` / `小刀 91%` / `一口价 100%`）+ `退出谈判`。
- 阵容管理页中，对 `p.isLoanedIn` 或 `p.joinedSeason === seasonNumber` 的球员置灰出售/挂牌按钮并展示对应锁定原因。

---

## 四、实施顺序与验收清单

建议按以下 3 步顺序落地，每步独立可验：

1. **Step 0：AI 满体能 + AI 难度滑块（`100% ~ 150%`）**
   - 改造 `LeagueManager.ts` AI 赛后/赛前体能重置与 `buildTeamSetup` 运行时属性缩放（软上限 `130`），补设置页滑块 UI 与持久化；核查比赛引擎概率 `clamp`；用 `cli:play` 分别跑 `100%` 与 `130%` 赛季验证无异常/无 0-0 僵局。
2. **Step 1：联赛球探迷雾**
   - 在 `LeagueManager.ts` 补 4 个迷雾/考察方法（含确定性 `PA ±6`、二次考察 7 折、赛前情报联动），改造 `LeagueScreen.ts` 榜单与俱乐部弹窗。
3. **Step 2：真实世界转会 × 租借 × 3 轮谈判 × 新援保护期**
   - 补齐 `types.ts` 3 个字段；接入 `buildRealWorldTransferPool`、双端移除同步、底价缓存与谈崩锁、`age <= 24` 二转分成、双入口卖人分成扣除与新援/租借禁售拦截、季末买断与归队逻辑；改造 `ClubRosterScreen.ts` 谈判浮层并打通 `LeagueScreen.ts` 询价/租借入口。

### 验收命令
```bash
# 1. 类型检查（0 错误）
npm run typecheck

# 2. 严格中文残留扫描（62 个守护文件 0 残留）
node scripts/check-i18n-chinese.mjs --strict

# 3. 打包构建
npm run build:web

# 4. 完整赛季无头体检（确认 AI 满体能、难度滑块与转会链路无异常）
npm run cli:play
```
