# 国际化迁移进度交接与 Phase 3 实施手册

> 更新时间：2026-12-02  
> 关联总方案：`docs/I18N_AND_REGION_GENERATOR_DESIGN.md`  
> 目标平台：Steam + Android APK（纯 Canvas 2D `1280×720`，零 DOM 依赖）

---

## 1. 当前进度总览（Phase 1 & Phase 2 已闭环）

### 已完成里程碑
- **Phase 1（基础设施与 3 档地区生成器）**：
  - 零依赖同步 i18n 核心：`packages/core/src/i18n/`（支持 `zh-CN` / `en` / `pseudo` 热切换）。
  - 3 档地区生成引擎：`packages/core/src/regions/`（一档 6 国定制引擎 `CN/ENG/ESP/GER/BRA/JPN` + 二档 24 国词根构词 + 三档 22 国轻量池 = 52 地区）。
  - 彩蛋队长 `#10`：`梅利纳` / `Meledona`（截取自梅西 / 贝利 / 马拉多纳）。
  - `CanvasKit.ts` 溢出防御、`Theme.ts` 英文字体回退、`LeagueManager.ts` `regionId` 持久化、`scripts/check-i18n-chinese.mjs --strict` 严格守卫脚本。
- **Phase 2（核心管理界面与通用弹窗全量双语化）**：
  - 共 **19 个文件**完成全量迁移并纳入 `STRICT_GUARD_FILES` 严格守护（零残留界面中文）：
    - **通用弹窗与壳层（10）**：`SettingsModal.ts`、`ConfirmModal.ts`、`StoryModal.ts`、`SaveSlotModal.ts`、`PlayerModal.ts`、`TutorialOverlay.ts`、`RadioOverlay.ts`、`TextInputModal.ts`、`ClubVisuals.ts`、`GameApp.ts`
    - **核心管理界面（9）**：`TitleScreen.ts`、`DraftScreen.ts`、`LeagueScreen.ts`、`SeasonEndScreen.ts`、`TacticsScreen.ts`、`MetaScreen.ts`、`ClubRosterScreen.ts`、`TrophyRoomScreen.ts`、`PortalScreen.ts`

- **Phase 3A（剩余界面、辅助 UI 与 Steam 壳层 — 已完成）**：
  - 共 **14 个文件**全部迁移完成并纳入 `STRICT_GUARD_FILES`：`MatchDayScreen.ts`、`PostMatchReDraftScreen.ts`、`PrologueScreen.ts`、`RadioManifest.ts`、`CloudSaveService.ts`、`CrestEmblemPaths.ts`、`clientDownloadOverlay.ts`、`Motion.ts`、`MatchBroadcastController.ts`、`main.ts`、`AstrolabeVisuals.ts`、`SoundEngine.ts`、`AvatarRenderer.ts`、`CanvasKit.ts`。

- **Phase 3B（核心玩法数据目录与战术体系 — 已完成）**：
  - 共 **13 个文件**全部迁移完成并纳入 `STRICT_GUARD_FILES`：`types.ts`、`Chemistry.ts`、`Achievements.ts`、`formations.ts`、`CommandCards.ts`、`MetaTree.ts`、`Chronicles.ts`、`skillsCatalog.ts`、`passivesAndFusionsCatalog.ts`、`AstrolabeManager.ts`、`CardCatalog.ts`、`SkillWeb.ts`、`directivesCatalog.ts`。
  - 新增引擎零耦合翻译桥接 `packages/engine/src/i18nBridge.ts`，并拆出 7 对模块化词典（`catalog` / `meta` / `v6skills` / `astrolabe` / `cards` / `skillweb` / `v6directives`）；全部目录对象采用可枚举动态 getter，支持运行时中英文热切换。
- **Phase 3C（比赛引擎与实时文字解说 — 已完成）**：
  - 共 **4 个核心引擎文件 + `traitIds.ts`** 全部迁移完成并纳入 `STRICT_GUARD_FILES`：`decision.ts`、`evaluator.ts`、`CommentaryEngine.ts`、`MatchEngine.ts`、`traitIds.ts`。
  - 扩展 `i18nBridge.ts` 支持 `etTrait(...)` 特质展示名动态翻译，内部特质键通过 Unicode 转义保持 100% 旧存档兼容；新增 `zh-CN-match.ts` / `en-match.ts` 词典模块（214 键）。
- **Phase 3D（动态叙事、球探、新闻与核心管理器 — 已完成）**：
  - 共 **11 个核心文件**全部迁移完成并纳入 `STRICT_GUARD_FILES`：`LeagueScheduler.ts`、`WorldSimulator.ts`、`PlayerBiography.ts`、`NewsGenerator.ts`、`PostMatchRewardEngine.ts`、`PlayerPool.ts`、`StoryEvents.ts`、`PostMatchEvents.ts`、`OpponentScouting.ts`、`PostMatchMemoryEvents.ts`、`LeagueManager.ts`。
  - 新增 `world`、`narrative`、`scouting`、`memory`、`manager` 等模块化词典（共 14 对中英文词典模块）；`HONOR_BOARD_PRESETS` 等常量改为动态 getter，特质逻辑统一走 `TRAIT_ID.*` 保证旧存档 100% 兼容。

### 最终验收基线（Phase 1 ~ Phase 3 全部闭环）
- `npm run typecheck`：**0 错误**
- `node scripts/check-i18n-chinese.mjs --strict`：**62 个严格守护文件 100% 通过**（仅剩 5 个豁免/CLI 文件：`en.ts`、`i18n/index.ts`、`sim-100.ts`、`sim-matrix.ts`、`sim-season.ts`，共 52 行）
- `npm run build:web`：**打包通过**（`apps/steam/steam.bundle.js`、`apps/steam/engine.iife.js` 与 OTA 清单均生成正常）
- 词典与热切换审计：`EN_MESSAGES` / `ZH_CN_MESSAGES` 均为 **8,918 键**（0 重复、0 跨文件冲突、100% 对齐，仅 2 处语言切换按钮文案含中文），`EN_TRAITS` / `ZH_CN_TRAITS` 均为 **22 键**（100% 对齐）；`jiti` 运行时 `zh-CN` ↔ `en` 热切换冒烟测试 0 泄漏。

---

## 2. Phase 3 任务清单（Batch 3A ~ 3D 全部已完成）

> Batch 3A / 3B / 3C / 3D 全部 43 个文件已迁移完毕并纳入 `STRICT_GUARD_FILES`（全库共 62 个严格守护文件）。

### ~~Batch 3A：剩余界面、辅助 UI 与 Steam 壳层（14 文件 / 669 行）~~ ✅ 已完成
**目标**：补齐主游玩链路剩余全部 Canvas 界面，完成后玩家从序章到比赛日、赛后结算全程无界面硬编码中文。

| 文件路径 | 剩余中文行数 | 迁移要点 |
|---|---:|---|
| `packages/game-ui/src/screens/MatchDayScreen.ts` | 334 | 比赛日 HUD、记分牌、赛段指令牌、F1-F4 绝技条、换人面板、赛后统计弹窗 |
| `packages/game-ui/src/screens/PostMatchReDraftScreen.ts` | 152 | 赛后 3 选 1 奖励翻牌、圣物/附魔/事件/特训卡片展示 |
| `packages/game-ui/src/screens/PrologueScreen.ts` | 52 | 序章分镜对白与 `#10` 队长回归彩蛋（注意同步使用 `t('prologue.captain_name')`） |
| `packages/game-ui/src/RadioManifest.ts` | 36 | PITCH FM 电台台名与曲目描述（存储 key，渲染时 `t(...)`） |
| `packages/game-ui/src/CloudSaveService.ts` | 21 | 云存档错误提示与状态文案 |
| `packages/game-ui/src/CrestEmblemPaths.ts` | 20 | 队徽图案名称（与 `ClubVisuals.ts` 一致改存 `vis.emb.*` key） |
| `apps/steam/src/clientDownloadOverlay.ts` | 17 | OTA 更新/下载进度浮层文案 |
| `packages/game-ui/src/Motion.ts` | 14 | 转场横幅/动画内文案 |
| `packages/game-ui/src/MatchBroadcastController.ts` | 7 | 比赛播报控制器提示 |
| `apps/steam/src/main.ts` | 4 | 启动入口错误提示/标题 |
| `packages/game-ui/src/AstrolabeVisuals.ts` | 3 | 战术星盘辅助标签 |
| `packages/game-ui/src/SoundEngine.ts` | 3 | 音频错误/状态日志（若为 UI 提示则迁移） |
| `packages/game-ui/src/AvatarRenderer.ts` | 1 | 头像绘制兜底标签 |
| `packages/game-ui/src/CanvasKit.ts` | 1 | 通用绘制组件残余中文检查 |

### ~~Batch 3B：核心玩法数据目录与战术体系（13 文件 / 1,647 行）~~ ✅ 已完成
**目标**：让所有指令卡、主动绝技、被动/融合、圣物、基建、成就、编年史与阵型描述支持热切换双语。

| 文件路径 | 剩余中文行数 | 迁移要点 |
|---|---:|---|
| `packages/core/src/v6/directivesCatalog.ts` | 438 | 临场指令卡名、收益/风险摘要、强化节点描述 |
| `packages/core/src/CardCatalog.ts` | 224 | 卡牌/词条目录名称与效果说明 |
| `packages/core/src/SkillWeb.ts` | 205 | 教练天赋树/战术典籍节点名称与描述 |
| `packages/core/src/v6/AstrolabeManager.ts` | 140 | 赛季圣物（`V6_RELICS`）名称、分级描述、段位上限提示 |
| `packages/core/src/v6/passivesAndFusionsCatalog.ts` | 136 | 流派被动与融合体系名称、A/B 方案描述 |
| `packages/core/src/Chronicles.ts` | 118 | 跨赛季编年史、天气表 `WEATHER_INFO` 标签与提示 |
| `packages/core/src/MetaTree.ts` | 107 | 8 大基建分支 `META_BRANCHES` 名称、分级描述、主场档位名 `STADIUM_TIER_NAMES` |
| `packages/core/src/v6/skillsCatalog.ts` | 102 | 16 个 F1-F4 主动绝技名称、触发条件与 A/B 分支描述 |
| `packages/core/src/CommandCards.ts` | 56 | 指令卡辅助文案 |
| `packages/engine/src/formations.ts` | 41 | 16 种阵型风格说明与定位描述 |
| `packages/core/src/Achievements.ts` | 24 | 生涯成就名称、解锁条件与提示 |
| `packages/core/src/Chemistry.ts` | 10 | 化学反应等级与连线说明 |
| `packages/engine/src/types.ts` | 6 | 引擎战术风格/枚举展示名 |

### ~~Batch 3C：比赛引擎与实时文字解说（4 文件 / 258 行）~~ ✅ 已完成
**目标**：确保英文模式下比赛内解说滚动条、进球/红黄牌/换人/绝技事件流完全英文化。

| 文件路径 | 剩余中文行数 | 迁移要点 |
|---|---:|---|
| `packages/engine/src/MatchEngine.ts` | 165 | 比赛事件播报、伤病/换人/体力/绝技触发日志 |
| `packages/engine/src/CommentaryEngine.ts` | 85 | 实时解说模板库（射门、扑救、直塞、传中、世界波、绝杀等） |
| `packages/engine/src/decision.ts` | 4 | 决策原因短标签 |
| `packages/engine/src/evaluator.ts` | 4 | 赛后评分/简评标签 |

### ~~Batch 3D：动态叙事、球探、新闻与管理器文案（11 文件 / 2,499 行）~~ ✅ 已完成
**目标**：迁移所有动态生成文本（赛前沟通、赛后事件、球探线索、新闻快报、球员传记与管理器 Toast/错误原因）。

| 文件路径 | 剩余中文行数 | 迁移要点 |
|---|---:|---|
| `packages/core/src/LeagueManager.ts` | 624 | 操作失败原因 `reason`、赛前轻训练反馈、转会/球探/战术黑板动态文案、赛季结算 |
| `packages/core/src/PostMatchMemoryEvents.ts` | 520 | 长效记忆事件链（信用社、吹风机、教父笔记本等） |
| `packages/core/src/OpponentScouting.ts` | 511 | 对手球探简报、弱点线索模板、加固 Buff 摘要 |
| `packages/core/src/PostMatchEvents.ts` | 218 | 赛后随机更衣室/媒体事件 |
| `packages/core/src/StoryEvents.ts` | 211 | 赛季主线剧本（三幕剧）与门户进度胶囊 |
| `packages/core/src/PlayerPool.ts` | 144 | 赛季词条（Perks）与羁绊（Synergy）名称及说明 |
| `packages/core/src/PostMatchRewardEngine.ts` | 141 | 赛后 3 选 1 奖励标题、副标题与效果文案 |
| `packages/core/src/NewsGenerator.ts` | 63 | 《绿茵快报》头版、同轮简讯、主帅采访提问与选项 |
| `packages/core/src/PlayerBiography.ts` | 49 | 球员生涯里程碑（首秀、首球、帽子戏法、绝杀、觉醒） |
| `packages/core/src/WorldSimulator.ts` | 11 | 金字塔世界事件简讯 |
| `packages/core/src/LeagueScheduler.ts` | 7 | 赛程/阶段标签 |

### 可豁免或仅需微调的文件（6 文件 / 53 行）
- **i18n 内部映射（无需消除，可加入扫描脚本白名单）**：
  - `packages/core/src/i18n/locales/en.ts`（24 行：`EN_TRAITS` 以旧中文特质名作为查找键）
  - `packages/core/src/i18n/index.ts`（3 行：内部回退逻辑）
  - `packages/core/src/types.ts`（1 行：类型字面量）
- **开发期 CLI 模拟脚本（不进入客户端打包，按需忽略）**：
  - `packages/engine/src/sim-100.ts`（10 行）
  - `packages/engine/src/sim-matrix.ts`（9 行）
  - `packages/core/src/sim-season.ts`（6 行）

---

## 3. 架构约束与避坑指南（Phase 3 必读）

1. **禁止在模块顶层静态求值 `t(...)`**：
   - `MetaTree.ts`、`Chronicles.ts`、`directivesCatalog.ts`、`skillsCatalog.ts` 等目录对象在应用启动时即被初始化。若在常量定义里直接写 `name: t('...')`，玩家在设置中切换语言后这些文本**不会刷新**。
   - **正确做法**：常量中保留稳定 ID 或 key（或提供 `getLocalizedXxx(id)` helper），在 UI 渲染或方法调用时实时调用 `t(...)`。
2. **统一复用已有 Helper，不造重复轮子**：
   - 金额统一用 `formatAmount(...)`（注意导出名是 `formatAmount`，不是 `formatFunds`）。
   - 联赛层级统一用 `tTierName(1..7)`（严禁使用真实联赛商标名）。
   - 俱乐部/球员显示名统一用 `getClubDisplayName(...)` / `getPlayerDisplayName(...)`。
   - 战术风格/属性/特质/阶段统一用 `tStyleName`、`tAttrShort`、`tAttrFull`、`tTrait`、`tPhaseName`。
3. **旧存档与字符串比较兼容**：
   - 若核心逻辑存在类似 `riskSummary !== '无'` 的历史判定，优先改为结构化字段判断；如必须兼容旧数据，可用 Unicode 转义（如 `'\u65e0'`）避免触发严格中文扫描误报。
4. **Canvas 2D 英文宽度预算与 `t` 变量遮蔽**：
   - 英文文本通常比中文长 30%–50%，按钮与窄卡片务必配合 `fitText(...)` 或 `drawWrappedText(...)`，并在验收时用 `setLocale('pseudo')` 检查截断。
   - 注意排查函数内局部变量名 `const t = ...`（动画插值常见命名），避免遮蔽导入的 `t(...)` 函数。
5. **词典拆分建议（可选优化）**：
   - 当前 `en.ts` 与 `zh-CN.ts` 已达 ~2,120 键。进入 Batch 3B/3D（新增约 1,500–2,000 键）时，可按模块拆分到 `packages/core/src/i18n/locales/en/`（如 `ui.ts`、`catalog.ts`、`match.ts`、`events.ts`）再由 `en.ts` / `zh-CN.ts` 汇总导出，提升维护效率。

---

## 4. 每批验收标准与复用命令

每完成一个 Batch，均需执行以下 4 项检查并全部通过：

```bash
# 1. 类型检查（0 错误）
npm run typecheck

# 2. 严格中文守护扫描（所有已加入 STRICT_GUARD_FILES 的文件 0 残留）
node scripts/check-i18n-chinese.mjs --strict

# 3. Web / Steam 打包构建
npm run build:web

# 4. 词典键 100% 对齐与零重复检查（确认 EN_MESSAGES / ZH_CN_MESSAGES 键完全一致）
node -e '
const fs = require("fs");
function getKeys(f, name) {
  const s = fs.readFileSync(f, "utf8");
  const a = s.indexOf("export const " + name), b = s.indexOf("\n};", a);
  const ks = [...s.slice(a, b).matchAll(/^\s*\x27([^\x27]+)\x27\s*:/gm)].map(m => m[1]);
  const set = new Set(ks);
  return { ks, set, dupes: ks.length - set.size };
}
const en = getKeys("packages/core/src/i18n/locales/en.ts", "EN_MESSAGES");
const zh = getKeys("packages/core/src/i18n/locales/zh-CN.ts", "ZH_CN_MESSAGES");
const missEn = zh.ks.filter(k => !en.set.has(k));
const missZh = en.ks.filter(k => !zh.set.has(k));
console.log({ en: en.ks.length, zh: zh.ks.length, enDupes: en.dupes, zhDupes: zh.dupes, missEn: missEn.length, missZh: missZh.length });
if (en.dupes || zh.dupes || missEn.length || missZh.length) process.exit(1);
'
```

### 下次开工推荐口令
> 稍后继续时，直接说：**「按 `docs/I18N_PHASE3_HANDOFF.md` 启动 Batch 3A」** 即可无缝衔接。
