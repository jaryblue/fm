# 全系统跨界面 UI 盘点与组件收敛方案

> 生成日期：2026-12-03  
> E2E 实测基线：`desktop-zh`（1280×720 桌面中文）、`mobile-zh`（1280×720 `IS_MOBILE=true` 移动端中文）、`desktop-en`（1280×720 桌面英文 `?lang=en`），共 96 张实机截图与诊断数据（归档于 `shots/ui-audit/` 与 `shots/ui-audit/report.json`）。

---

## 1. 盘点总览与测试结果

| 维度 | `desktop-zh` | `mobile-zh` | `desktop-en` | 说明 |
| :--- | :---: | :---: | :---: | :--- |
| 覆盖路由与子状态截图数 | 32 | 32 | 32 | 覆盖 12 个主路由 + 7 个弹窗 + 双门户布局（`stadium`/`classic`）+ 页内子 Tab/抽屉 |
| JS 运行时异常（`pageerror` / `console.error`） | 0 / 0 | 0 / 0 | 0 / 0 | 无未捕获运行时报错 |
| 本地静态资源 404 / `AssetLoader` 失败 | 0 / 0 | 0 / 0 | 0 / 0 | 所有清单资源可正常命中 |
| 英文模式 Canvas 渲染中文残留 | — | — | **4 个界面** | 运行期动态数据泄漏中文（详见第 3.1 节） |
| 配图内嵌中文字符抽检 | — | — | 0 处（已抽检） | `goal_banner`、`stamp_completed_100`、`stamp_fusion_wax`、`poster_merina_debut`、`seal_rank_lv9` 均无中文 |

---

## 2. 多入口未收敛矩阵（按“核心系统 × 界面入口”）

### 2.1 技能槽 / 绝技槽
- **出现位置**：
  - `MetaScreen.ts`：底部出战条（F1~F4 横向迷你卡槽）+ 原地替换抽屉 + 流派大书内页画册
  - `TacticsScreen.ts`：`loadout` 子页签右上 2×2 绝技槽（含贴纸、`A/B` 分支切换、`×` 卸下）+ 下方绝技库 + 右下高清检视台
  - `MatchDayScreen.ts`：0.25x 子弹时间主动技触发横幅
  - `TitleScreen.ts`：建队向导代表技能预览
  - `PortalScreen.ts`：战术摘要角标
- **现状问题**：
  1. 槽位结构与视觉不统一：`MetaScreen` 底部条为极简横卡（未装配时显示 `+ F1 Skill` 空白虚线框），`TacticsScreen` 为带贴纸+分支切换的 2×2 实体卡。
  2. 文案计数口径不统一：
     - `PortalScreen`（`stadium`）：`绝技 2/4`
     - `PortalScreen`（`classic`）：`Skills 2/4`
     - `MetaScreen`：`F1-F4 Skills · 4+0`
     - `TacticsScreen`：`指令与绝技 (通用 0/4 · 0/4)`
- **收敛目标**：抽成 `packages/game-ui/src/components/SkillSlotView.ts`，统一读取 `V6ActiveSkillDef` 与装备/冷却/分支状态，仅通过 `variant: 'slot' | 'mini' | 'inspect'` 与 `scale` 参数控制不同界面的尺寸与按钮密度。

### 2.2 手牌槽 / 指令卡
- **出现位置**：
  - `MetaScreen.ts`：底部出战条（3+1 手牌槽）+ 原地替换抽屉 + 流派大书画册
  - `TacticsScreen.ts`：`loadout` 子页签 90 分钟时间轴 4 赛段槽位 + 牌库浏览器 + 右下高清检视台
  - `MatchDayScreen.ts`：底部扇面手牌 + 抽出悬浮预览卡 + 序章手牌
  - `PostMatchReDraftScreen.ts`：赛后三选一构筑卡（含暗金蜡封与卫星附魔标）
  - `TitleScreen.ts`：建队向导代表手牌预览
- **现状问题**：
  1. **新开局首战空手牌槽**：玩家未前往 `MetaScreen` 解锁或未在 `TacticsScreen` 点击自动装配前，进入第 1 场 `MatchDayScreen` 时 `cpCards` 为空，底部仅渲染一整块空绿框（`23_matchday_hud.png`）。
  2. **多套卡面绘制代码**：漫画原画裁剪、TP 费徽章、绿/红双刃剑词条（含删除线对冲）、暗金附魔/三星超频标签在 `MetaScreen`、`TacticsScreen`、`MatchDayScreen` 各自维护一套绘制逻辑。
- **收敛目标**：抽成 `packages/game-ui/src/components/DirectiveCardView.ts`，统一卡面渲染、角标、词条删除线与印章态，通过 `mode: 'fan' | 'slot' | 'library' | 'inspect'` 和 `scale` 适配各界面。

### 2.3 球员卡 / 头像 / 特质徽章
- **出现位置**：
  - `TacticsScreen.ts`：球场首发磁贴（116×64）+ 右侧替补卡（240×134）
  - `ClubRosterScreen.ts`：档案墙卡片 + 转会市场卡片
  - `DraftScreen.ts`：5 选 3 试训卡
  - `MatchDayScreen.ts`：换人弹窗首发棋子 + 替补席卡片
  - `PlayerModal.ts`、`SeasonEndScreen.ts`
- **现状问题**：
  1. **移动端首帧特质徽章降级**：`mobile-zh` 下 `TacticsScreen`（`17_tactics_loadout.png`）所有特质徽章仅渲染降级纯色圆点、无图标。原因是 `AssetLoader.ts` 在 `IS_MOBILE` 分支仅预加载 10 项核心资源，40 张特质框与图标懒加载未完成前直接回退圆点。
  2. 各界面球员卡片高度、属性排布、特质徽章锚点（压底边 vs 内嵌）各自实现。
- **收敛目标**：抽成 `packages/game-ui/src/components/PlayerCardView.ts`（`mode: 'magnet' | 'compact' | 'full'`），并将 `trait_frame_*` 及高频 `trait_icon_*` 纳入移动端高优加载队列。

### 2.4 阵型与球场战术板
- **出现位置**：`TitleScreen.ts`（建队迷你球场）、`TacticsScreen.ts`（主战术板 + 弹窗迷你预览）、`PortalScreen.ts`（更衣室 11v11 黑板）、`MatchDayScreen.ts`（换人弹窗球场）。
- **现状问题**：坐标归一化映射与球员点位在 4 个文件中分别编写。
- **收敛目标**：抽成 `packages/game-ui/src/components/TacticalPitchView.ts`，统一坐标映射、球衣点位与可选粉笔战术意图层。

### 2.5 门户双布局与跨界面文案口径
- **出现位置**：`PortalScreen.ts`（`stadium` 球场视角 vs `classic` 经典视角）。
- **现状问题**：同一批下轮对手、战术预案、绝技/手牌计数在两套布局下分别排版与拼接文案，且 `classic` 布局中存在按钮遮挡提示文字的问题。
- **收敛目标**：抽离门户核心信息卡的共享数据模型与子卡渲染函数，消除双布局差异导致的 Bug。

---

## 3. E2E 实测发现的 Bug 与内容缺失明细

### 3.1 英文模式中文字符泄漏（P0）
虽然 `scripts/check-i18n-chinese.mjs --strict` 静态检查通过，但运行期动态生成的文本仍有 4 个界面渲染出中文：

| 界面 / 截图 | 拦截到的中文内容 | 根因定位 |
| :--- | :--- | :--- |
| `PortalScreen` 更衣室黑板<br>（`13_portal_scout_board.png` / `13b`） | 20 处中文：`橡威克联队`、`本·汗`、`科尔曼`、`帕特尔`、`梅利纳`、`杰登·金`、`·贝尔`、`·罗斯` 等 | 黑板渲染直接读取了 `club.name` / `player.name`（或 `OpponentScouting` 缓存名），未走 `getClubDisplayName` / `getPlayerDisplayName` |
| `PostMatchReDraftScreen` 赛后复盘<br>（`25_postmatch_recap.png`） | `Key Link: 梅利纳 · Fam +12 Chem +22.8` | 默契连线或老队长名字硬编码/未走本地化显示名 |
| `SeasonEndScreen` 赛季收官<br>（`27_season_end.png`） | `#10 梅利纳 Retires · Name Your Next Heir`<br>`杰登·特纳 led the veterans...` | 退役交接标题硬编码 `梅利纳`（未使用 `getPrologueCaptainName()`），老将总结文案拼接了未本地化的 `player.name` |

### 3.2 布局遮挡、溢出与内容空缺（P0）

1. **`MatchDayScreen` 首战底部手牌槽全空（`23_matchday_hud.png`）**
   - 表现：新开局首轮直接进比赛日时，底部手牌区仅渲染 `0'-20' · TP 3 · Plays 0/2` 顶栏与下方空白绿框。
   - 建议修复：开局建队/夏窗结束时自动按流派装配默认 4 张基础指令卡 + 2 个基础绝技（或进比赛日前检测槽位为空时自动补齐默认卡组）。

2. **`RadioOverlay` 顶部电台胶囊全局遮挡（`05_wizard_step1.png`、`07_wizard_step2.png`、`23_matchday_hud.png`）**
   - 表现：顶部居中的 `NOW PLAYING · FM 98.6 / 106.8` 胶囊在建队向导遮挡 `2. Tactics & Style` 步骤按钮，在比赛日遮挡顶栏对手队名。
   - 建议修复：在 `title` 向导态与 `match` 路由调整胶囊锚点（移至右上空区或与顶栏状态合并）或在遮挡路由自动收起为最小图标。

3. **`MetaScreen` 书脊贴图遮挡大书左页 + 英文节点名截断（`18_meta_study.png`、`18c_meta_book_detail.png`）**
   - 表现：点选左侧 `Wings` 书本展开详情时，`book_spine_wing_play.webp` 竖直压在左页节点树之上，挡住 `Corner-Flag` 与 `Touchline` 节点；英文模式下节点名大量截断（`Final-Third B...`、`Front Counte...`、`★Possess...`）。
   - 建议修复：移除/移出展开态左页的书脊叠层，并对英文节点名启用两行折行或 `fitTextWithShrink` 缩字。

4. **`PlayerModal` 特质栏蓝标重叠（`20_modal_player.png`）**
   - 表现：`Player Traits (★ Gold [Good] r Standard)` 中间叠入蓝色 `Good` 徽章，遮住 `Silver` 文字。
   - 建议修复：将契合度 `Good` 徽章移至右上对齐或紧跟完整标题宽度后方放置。

5. **`PortalScreen` 经典布局按钮遮挡 & 基建 Tab 重叠（`14_portal_infra.png`、`15_portal_classic.png`）**
   - 表现：`classic` 布局下 `Tactical Board` 按钮遮住左侧 `Use [Gegenpress] or [Iron Wall]...` 文本；基建底栏 `Exterior · Plaza & Stan...` 与 `Interior · Pitch & Faciliti...` 文字尾部均与 `Lv.0` 徽章重叠。
   - 建议修复：缩短左侧文案可用宽度并提前折行；基建 Tab 预留右侧 `Lv.0` 徽章安全宽度。

6. **`TrophyRoomScreen` 锦旗文字重叠 & `SeasonEndScreen` 贴边（`22_hof.png`、`27_season_end.png`）**
   - 表现：荣誉室右侧锦旗贴纸 `STAND B · $5 / Meledona Win` 与底层深色字 `89...ner` 重叠；赛季收官 `Awaken Gold [Big-Game Player]` 贴近内框右边界。

---

## 4. 后续实施路线图

### Phase 1（P0：修英文残留、空手牌槽与遮挡 Bug） — ✅ 已完成并验证
1. 已修复 `PortalScreen` 黑板、`PostMatchReDraftScreen`、`SeasonEndScreen` 的英文模式中文泄漏与 `TitleScreen` 徽章 i18n Key。
2. 已修复开局首战 `MatchDayScreen` 底部手牌槽全空问题（`LeagueManager.ts` 夏窗开赛自动补齐默认卡组与基础技能）。
3. 已修复 `RadioOverlay`、`MetaScreen` 书脊、`PlayerModal` 徽章、`PortalScreen` 按钮/Tab、`TrophyRoomScreen` 锦旗等布局重叠与截断。
4. 已将特质徽章贴图加入 `AssetLoader` 移动端高优加载队列，消除首帧纯色圆点降级。

### Phase 2（P1：按“单一共享组件 + 缩放/紧凑参数”收敛） — ✅ 核心组件抽离与首批接线已完成
1. 已抽离 `packages/game-ui/src/components/SkillSlotView.ts`（`renderSkillSlot`），并已接入 `TacticsScreen.ts`、`MetaScreen.ts`、`PortalScreen.ts`。
2. 已抽离 `packages/game-ui/src/components/DirectiveCardView.ts`（`renderDirectiveCardSlot`），并已接入 `TacticsScreen.ts`、`MetaScreen.ts`、`PortalScreen.ts`。
3. 已抽离 `packages/game-ui/src/components/PlayerCardView.ts`（`renderPlayerCard`），并已接入 `TacticsScreen.ts`（球场磁贴 `variant: 'magnet'` 与替补大卡 `variant: 'bench'`）。
4. 已抽离 `packages/game-ui/src/components/TacticalPitchView.ts`（`drawPitchSurface`、`drawTacticalChalkLayer`、`renderFormationPitchPreview`），并已接入 `TacticsScreen.ts` 与 `TitleScreen.ts`。
5. 全量 E2E 验证（`desktop-zh` / `mobile-zh` / `desktop-en`）：`check-i18n-chinese.mjs --strict`、`npm run typecheck`、`npm run build:web`、`node scripts/audit_ui_full.mjs` 全部通过（每端 `shots=29 pageErr=0 enCJK=0 missing=0`）。

### Phase 3（P2：E2E 巡检能力固化与剩余界面扩展接入） — ✅ 剩余核心界面收敛已完成并验证
- 已固化三端 + 英文 Canvas 中文拦截脚本至 `scripts/audit_ui_full.mjs`（走 `http://fm.test` 路由拦截，无需监听本地端口）。
- 已将 `TacticalPitchView`（`drawPitchSurface` 扩展 `surface: 'transparent'` 与 `dashedHalfway`）接入 `MatchDayScreen.ts` 换人弹窗球场与 `PortalScreen.ts` 球探战术黑板。
- 已将 `DirectiveCardView`（新增 `variant: 'match_fan'`）接入 `MatchDayScreen.ts` 底部 V6 指令卡扇面，统一 4 处手牌渲染入口。
- 已将 `PlayerCardView`（新增 `variant: 'picker'`）接入 `PostMatchReDraftScreen.ts` 赛后补强球员选择网格。
- 已抽离 `packages/game-ui/src/components/RelicSlotView.ts`（`renderRelicSlot`），并已接入 `TacticsScreen.ts`（圣物条）、`PortalScreen.ts`（战术夹板圣物槽）与 `MatchDayScreen.ts`（比赛日圣物贴纸条）。
- 全量验证通过：`check-i18n-chinese.mjs --strict`、`npm run typecheck`、`npm run build:web`、`node scripts/audit_ui_full.mjs`（`desktop-zh` / `mobile-zh` / `desktop-en` 三端均 `shots=29 pageErr=0 enCJK=0 missing=0`）。
