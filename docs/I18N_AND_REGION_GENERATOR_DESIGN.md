# 多语言（i18n）与国家/地区随机生成设计方案

> 适用项目：`fm-league`（《再开一局》）  
> 适用平台：Steam（Electron / 桌面端）、Android（Capacitor APK）  
> 渲染模式：纯 Canvas 2D（设计分辨率 `1280×720` + 动态安全区出血，零 DOM 依赖）

---

## 1. 背景与现状盘点

经扫描，项目目前无内置 i18n 基础设施，全量硬编码中文分布如下：

| 模块目录 | 含中文文件数 | 含中文代码行 | 主要内容 |
| :--- | :---: | :---: | :--- |
| `packages/core/src` | 25 / 30 | 4,357 | 联赛/转会逻辑、赛后记忆与剧情事件、球探报告、V6 指令与手牌库、姓名/队名池 |
| `packages/game-ui/src` | 31 / 40 | 2,579 | 建队、门户、比赛日、荣誉室、阵容、球员卡、设置界面 |
| `packages/engine/src` | 8 / 10 | 386 | 比赛实时解说、事件播报、特质触发文案 |
| `apps/steam/src` | 2 / 2 | 21 | 启动入口与窗口标题 |
| **合计** | **66 / 82** | **7,343** | 约 10,600+ 处字符串字面量 |

---

## 2. 核心设计原则与范围边界

### 2.1 两大维度解耦
- **界面语言（`locale`）**：全局设置项，控制所有 UI、解说、剧情、数字单位与双语人名/队名的显示语言，游戏过程中可随时切换并即时生效。
- **联赛国家/地区（`regionId`）**：存档级选项，仅在新建俱乐部时选择并写入存档，只控制该存档世界的**球员姓名风格**与**俱乐部名称/视觉生成池**。
- 两者互不绑死：玩家可以用中文界面玩英格兰/西班牙/日本风味的世界，也可以用英文界面玩中国风味的世界。

### 2.2 明确的“不做”边界（避坑与合规红线）
1. **不做现实联赛分级名本地化**：7 级联赛沿用游戏原有的原创通用分级体系（仅按界面语言直译，如 `Tier 7` / `业余组`），不模仿现实中英超、西甲、德甲等联赛名称，彻底规避商标侵权风险。
2. **不做地区足球风格/能力权重**：不同国家/地区的球员属性、潜力与特质概率完全一致，保证各地区玩法绝对公平（下文“一二三档”仅指命名/风味生成引擎的精细度分层，不影响任何数值强度）。
3. **不做国籍构成与外援比例**：不引入跨国转会抽样或外援名额规则，所选地区直接决定该档的姓名与队名生成池。
4. **不按地区绑定货币符号**：资金不随所选国家/地区切换 `£ / € / $` 或做汇率换算，而是**按界面语言适配数字量级单位习惯**（如中文「万 / 亿」，英文「K / M / B」）。

---

## 3. 模块一：多语言系统（i18n）架构

### 3.1 零依赖同步内核（`packages/core/src/i18n/`）
为保证 Steam 离线环境与 Android APK 本地启动零延迟、包体精简且无异步加载闪烁，不引入 `i18next` 等第三方库，自建极简同步模块：

```text
packages/core/src/i18n/
  index.ts           # Locale 类型、getLocale/setLocale、t(key, params)、formatAmount、tTrait
  glossary.md        # 中英核心足球术语对照表（CA/PA、TP、阵型熟练度、金银特质等统一译法）
  locales/
    zh-CN.ts         # 简体中文（基准字典，作为缺省回退）
    en.ts            # 英文词典（按模块分片导入）
    pseudo.ts        # 开发期伪本地化生成器（自动拉长 1.8× 用于检测爆框）
```

核心 API 设计：
```ts
export type Locale = 'zh-CN' | 'en'; // 后续可扩展 'zh-TW' | 'ja' | 'ko'

export function getLocale(): Locale;
export function setLocale(locale: Locale): void;

// 支持 {name} 占位插值，缺失 key 自动回退 zh-CN
export function t(key: string, params?: Record<string, string | number>): string;

// 展示层映射：保持内部中文特质 key 不变，不破坏旧存档与引擎逻辑
export function tTrait(internalKey: string): string;
export function tTraitDesc(internalKey: string): string;
```

### 3.2 语言探测、入口与持久化
- **存储位置**：复用现有 `fm_league_settings_v1` JSON，新增 `locale?: Locale` 字段。
- **首次启动探测**：优先读取已保存的 `locale`；若为空，则依次读取 Steam 客户端语言（Electron / Steamworks）或系统/WebView `navigator.language`（`zh*` 映射 `zh-CN`，其余默认 `en`）。
- **UI 入口**：
  - 标题页右上角增加一个轻量语言切换胶囊（如 `中文 / EN`）。
  - `SettingsModal.ts` 新增「语言 / Language」分段选项。
  - 因为是纯 Canvas 每帧重绘架构，切换后下一帧全界面即时刷新，无需重启或重载存档。

### 3.3 数字与资金单位本地化（不按地区切货币，按语言换单位）
项目内部资金与身价的基准数值 `amount` 为「万」单位（即 `amount = 1` 代表 `1万 = 10,000`）。现状中 `packages/game-ui/src/CanvasKit.ts` 的 `formatFunds(amount)` 硬编码了 `¥${Math.round(amount)}万`；改造后与 `PlayerBiography.ts` 中的身价格式化函数统一收口到 `formatAmount(amountInWan, locale)`：

| 内部数值 `amount` | 中文（`zh-CN`） | 英文（`en`） | 说明 |
| :---: | :---: | :---: | :--- |
| `8` | `¥8万` | `$80K` | 低于 100 万（1M）用 `K` |
| `85` | `¥85万` | `$850K` | 保持紧凑，最多 4–5 字符 |
| `120` | `¥120万` | `$1.2M` | `>= 100万` 在英文下转 `M` |
| `1250` | `¥1,250万` | `$12.5M` | 中英文均无长串零 |
| `12000` | `¥1.2亿` | `$120M` | 中文 `>= 1亿` 进位「亿」 |

> 注：符号仅按界面语言固定（中文 `¥`、英文通用 `$` 或在带资金图标的胶囊中传 `withSymbol = false` 省略符号），绝不随所选国家/地区切换 `£ / €` 或做汇率换算。

### 3.4 旧存档兼容、彩蛋保留与去字符串耦合
1. **内部 Key 零变更**：球员特质（如 `'禁区狐狸'`、`'节拍器'`）、阵型 ID、卡牌 `mechanic` 等全部保留现有字符串 Key，仅在展示层通过字典映射翻译。
2. **序章老队长彩蛋统一保留**：
   - 序章 #10 老队长 **「梅利纳」** 是由 **梅**西 + 贝**利** + 马拉多**纳** 三位球王姓名截取拼接而成的专属彩蛋，**各地区存档与各语言均统一保留该彩蛋设定**。
   - 英文模式下对应彩蛋名建议使用 **`Meledona`**（取自 **Me**ssi + Pe**le** + Mara**dona**），既完整延续三位球王拼名彩蛋，又符合真实足坛姓氏读感。
3. **解除业务代码中的中文字符串硬匹配**：
   - 现状中 `AvatarRenderer.ts`、`MatchDayScreen.ts`、`MatchEngine.ts`、`CanvasKit.ts` 存在若干 `name.includes('梅利纳')`、`name.includes('林锋')`、`card.name.includes('老队长')` 逻辑判断（其中 `AvatarRenderer.ts` 仅靠名字匹配老队长头像）。
   - Phase 1 必须将上述判断统一收口到结构化标识（`id === 'prologue_vet_10'`、`isPrologueCaptain`、`card.id === 'card_captain_roar'`），彻底消除切换语言或改名导致的隐蔽失效。
4. **结构化历史与已落盘文本**：
   - `PlayerBiography.ts` 仅存储整数事件码与荣誉码（`BIO_EVENT` / `BIO_HONOR`），切换语言后历史生涯故事自动以新语言重新渲染。
   - 带 ID 的实时界面（阵容、积分榜、赛程、转会市场、球探面板）通过 `getClubDisplayName(clubId, fallback)` / `getPlayerDisplayName(playerId, fallback)` 按当前语言反查双语名，避免因 `StandingRow.clubName`、`TransferOffer.clubName` 等冗余快照字段导致切语言后出现中英混排。
   - 已落盘的历史纯文本快照（往期《绿茵快报》、旧记忆事件日志、剪报正文）保持生成时的语言不强行改写；新触发事件与新报道按当前语言输出。

---

## 4. 模块二：Canvas 2D 防文本过长撑开方案

英文文本平均比中文长 **1.5×–2.2×**。由于纯 Canvas 2D 缺乏自动弹性布局，采用 **4 层硬防御**确保全界面不溢出、不重叠、不截断关键语义。

### 第 1 层：组件级自动缩字 + 解锁 12px 钳位（代码硬兜底）
在 `packages/game-ui/src/CanvasKit.ts` 新增统一测宽缩字工具，并接入 `drawButton`、`drawBadge`、`drawNavRail`、`drawBroadcastHeader`：

```ts
/**
 * 在 [minSize, baseSize] 区间内自动寻找不超出 maxWidth 的最大字号；
 * 若降至 minSize 仍超宽，则配合 fitText 截断并补省略号。
 */
export function fitTextWithShrink(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  baseSize: number,
  minSize: number,
  bold = false,
  fontFamily = THEME.FONT_FAMILY
): { text: string; fontSize: number }
```

- **关键前置改造（解锁硬钳位）**：当前 `CanvasKit.ts` 中的 `mobileFontSize()`、`drawText()` 与 `fitText()` 均对字号做了 `Math.max(12, raw)` 硬钳位。必须为 `drawText` 与 `fitText` 新增 `minSize?: number`（默认 `12`）或 `allowCompact?: boolean` 参数，仅在 `fitTextWithShrink` 及窄槽位显式传入 `minSize`（如 `10.5` / `11` / `11.5`）时允许突破 `12px`，避免缩字结果被静默钳回 `12px`。
- **按钮（`drawButton`）**：默认允许从 `14px` 自动缩至 `11.5px`，左右各留 `8px` 安全内边距；带图标的按钮自动扣除 `iconSize + gap` 再测宽。
- **徽章（`drawBadge`）**：在现有 `[13.5, 12.5, 12]` 候选字号基础上补充 `11px` 兜底档。
- **顶栏（`drawBroadcastHeader`）**：标题、副标、资金胶囊和右侧按钮按实际测量宽度动态计算间距，避免英文长标题撞上徽章。

### 第 2 层：极窄槽位紧凑字体与字号特例
在 `packages/game-ui/src/Theme.ts` 中按语言提供动态字体栈：
- **英文常规**：`-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif`
- **英文窄槽位（`FONT_CONDENSED`）**：`"SF Pro Condensed", "Roboto Condensed", "Arial Narrow", "Helvetica Neue", sans-serif`（比常规字体节省约 **15%–20%** 水平宽度，Android 与桌面端均具备良好可用性）
- **字号下限策略**：正文与卡片描述继续坚守移动端 `>= 12px` 规范；仅对 **56px 宽左侧导航栏（`drawNavRail`）** 与 **表格极窄列头** 在非 CJK 语言下允许下探至 `10.5px` 并启用 `FONT_CONDENSED`。

### 第 3 层：多行词边界换行补强
`CanvasKit.ts` 中的 `wrapTextLines` 已具备基础英文分词，补充三项细节：
1. 将连字符词与撇号词纳入完整 Token（如 `box-to-box`、`don't`），避免在标点处生硬劈开。
2. 对单个超过 `maxWidth` 的超长英文单词做字符级安全折行，避免单行穿透面板右边界。
3. 所有动态文本卡片（赛后战报、剧情弹窗、特质说明）先用 `wrapTextLines` 预计算行数，再按实际行数微调卡片高度或启用局部滚动。

### 第 4 层：足球原生短词预算 + 伪本地化自动巡检
编写英文词典时遵循**足球游戏（FM / FIFA）原生短词规范**，并受限于各槽位字符预算：

| UI 槽位 | 宽度参考 | 英文字符预算 | 中文 → 英文对照示例 |
| :--- | :---: | :---: | :--- |
| 左侧导航栏（`drawNavRail`） | 56px | `<= 7 字母` | `门户→Home`、`联赛→League`、`战术→Tactics`、`引援→Market`、`天赋→Perks`、`基建→Club`、`荣誉→Trophy`、`主页→Title` |
| 表格属性列头 | 36–48px | `<= 3 字母` | `射门→SHO`、`传球→PAS`、`盘带→DRI`、`防守→DEF`、`体能→STA`、`评分→OVR`、`身价→VAL`、`年龄→AGE` |
| 主操作按钮 | 100–160px | `<= 14 字母` | `继续生涯→Continue`、`自动排阵→Auto Pick`、`进入比赛→Kick Off`、`开始新赛季→New Season` |
| 印章 / 状态标签 | 64–96px | `<= 10 字母` | `首发→XI`、`替补→SUB`、`伤停→INJ`、`帽子戏法→HAT-TRICK` |

**自动化爆框巡检（Pseudo-Localization）**：
- 开发模式下切换 `locale = 'pseudo'`，自动将所有 `t()` 输出扩展约 1.8 倍并包裹 `[...]` 标记（例如 `门户` → `[门户~~~~]`）。
- 在开发模式下的 `drawText` / `drawButton` 中记录超出容器宽度的调用，输出 `[UI_OVERFLOW]` 控制台告警，配合 Playwright 截图脚本一键扫出所有潜在爆框界面。

---

## 5. 模块三：国家/地区选择器与三档分层生成引擎

### 5.1 入口设计与交互流
- **放置位置**：在已精简的建队第一步（`TitleScreen.ts`）顶部标题栏右侧或三卡正上方，放置一个紧凑胶囊选择器（例如 `地区：中国 ▾`），点击展开轻量浮层列表（支持按「热门联赛地区」与「更多国家/地区」分组浏览）。
- **不增加建队复杂度**：保留「主场球衣 | 队徽+队名 | 客场球衣」三卡对称结构不变；默认选中与当前界面语言匹配的地区（`zh-CN` 默认 `CN`，`en` 默认 `ENG`），玩家不改也能直接点「确定建队」。
- **联动反馈**：切换地区时，自动按新地区引擎重新随机一次默认队名（若玩家尚未手动编辑过队名），给玩家直观的即时反馈。

### 5.2 三档（Tier 1 / 2 / 3）分层生成引擎设计
国家/地区不再局限于少数几国。由于目标平台已收口为 **Steam + Android APK**（无微信小游戏 4MB 主包限制），采用 **三档差异化生成引擎**，将全球主流足球国家与地区按文化深度和玩家关注度分层：

> 再次强调：三档划分仅代表**命名与风味生成引擎的精细度**，所有地区在球员能力、潜力、特质概率上 **100% 公平一致**。

| 档位 | 引擎类型 | 核心生成能力与特征 | 维护成本 / 单区体积 | 覆盖地区规划 |
| :---: | :--- | :--- | :---: | :--- |
| **一档** | **专属定制引擎**<br>（Custom Engine） | • 各国独有高密度文化构词模型与多套概率模板（真实地理/大区意象 + 本土主题词池 + 特色前后缀语序）<br>• 定制化姓名语法（如中文 35% 两字/65% 三字 + 复姓规则、西班牙双姓比例、德国前置缩写与年份后缀 `04 / 09 / 1899`、巴西单名/爱称化 `-inho` 习惯、日本自然风物词根 + 外来语后缀）<br>• 专属 `shortName` 与经典球衣色盘权重 | 高（专属定制逻辑 + 独立深度词库）<br>约 `30–50 KB` | **6 大核心定制区**：<br>`CN`（中国，沿用并升级 `namePool.ts`）、`ENG`（英格兰）、`ESP`（西班牙）、`GER`（德国）、`BRA`（巴西）、`JPN`（日本） |
| **二档** | **通用词根构词引擎**<br>（Root-Morph Engine） | • 独立高辨识度双语姓名池（120–200 姓 + 120–200 名，含姓名顺序与分隔符）<br>• 本土语系虚构地名双词根构词（`clubPlacePrefix + clubPlaceSuffix`）+ 当地传统足球后缀（`FC / AC / AS / SC / CF / Sporting / Athletic` 等）<br>• 语系级 `shortName` 生成规则 + 黑名单防撞名 + 可选球衣色盘推荐 | 中（纯数据配置，零新代码）<br>约 `18–22 KB` | **20+ 个主流足球国家/地区**：<br>`FRA`（法国）、`ITA`（意大利）、`ARG`（阿根廷）、`POR`（葡萄牙）、`NED`（荷兰）、`BEL`（比利时）、`KOR`（韩国）、`MEX`（墨西哥）、`USA`（美国）、`SCO`（苏格兰）、`TUR`（土耳其）、`SAU`（沙特）、`MAR`（摩洛哥）、`COL`（哥伦比亚）、`URU`（乌拉圭）、`CRO`（克罗地亚）、`POL`（波兰）、`SWE`（瑞典）、`DEN`（丹麦）、`SUI`（瑞士）、`AUT`（奥地利）、`AUS`（澳大利亚）、`NGA`（尼日利亚）、`EGY`（埃及）等 |
| **三档** | **轻量模板 / 语系共享引擎**<br>（Light / Shared-Lang Engine） | • **复用同语系/邻近一、二档姓名池**（可选叠加 20–50 个本国特色姓/名权重），无需从零维护完整姓名库<br>• 15–30 个本土风格虚构城市名 + 通用足球后缀模板（`FC / SC / Athletic / City / United`）<br>• 统一 `shortName` 与黑名单校验 | 极低（几十分钟即可新增一国）<br>约 `2–4 KB` | **其余所有国家/地区**：<br>其余欧洲、美洲、亚非及大洋洲足协成员（如 `NOR / FIN / CZE / GRE / ROU / SRB / UKR / CHI / PER / ECU / CAN / CRC / THA / VIE / IDN / IRN / QAT / SEN / GHA / CIV / RSA / NZL` 等数十国，按需批量上架） |

### 5.3 统一接口与数据结构设计（`packages/core/src/regions/`）
所有档位对外暴露完全一致的生成接口，上层 `PlayerPool.ts`、`LeagueManager.ts`、`TitleScreen.ts` 无需感知内部档位差异：

```ts
export interface BilingualToken {
  zh: string; // 中文显示（本土词或地道中文音译）
  en: string; // 英文显示（拉丁原文或中文拼音）
}

export type RegionEngineTier = 1 | 2 | 3;

export interface GeneratedBilingualName {
  zh: string;
  en: string;
}

export interface GeneratedClubIdentity {
  name: GeneratedBilingualName;      // 全称，如 { zh: '橡桥流浪者', en: 'Oakbridge Rovers' }
  shortName: GeneratedBilingualName; // 简称，如 { zh: '橡桥', en: 'OAK' }（比分板与赛程表专用）
  primaryColor?: string;
  secondaryColor?: string;
}

export interface RegionDescriptor {
  id: string;                        // 如 'CN' | 'ENG' | 'ESP' | 'GER' | 'BRA' | 'JPN' | 'POR' ...
  tier: RegionEngineTier;
  group: 'featured' | 'europe' | 'americas' | 'asia_africa';
  label: BilingualToken;             // 如 { zh: '英格兰', en: 'England' }
  nameOrder: 'family_first' | 'given_first';
  nameSeparator: { zh: string; en: string }; // 东亚中文为 ''，欧美中文音译为 '·'，英文为 ' '
  fallbackNamePoolId?: string;       // 三档专用：复用哪个一/二档地区的姓名池
}

// 统一对外生成入口（内部按 tier 路由至 Custom / Root-Morph / Light 三套引擎）
export function generateRegionPlayerName(regionId: string, usedNames?: Set<string>): GeneratedBilingualName;
export function generateRegionClubIdentity(regionId: string, usedNames?: Set<string>): GeneratedClubIdentity;
```

**`shortName` 生成规范（防止比分板截断畸形）**：
- **中文**：优先取地名词根前 2–3 字（如 `橡桥流浪者` → `橡桥`、`华海联队` → `华海`）。
- **英文**：优先取主地名词前 3 个大写字母作为转播级 3 字母代码（如 `Oakbridge Rovers` → `OAK`、`Sakuragawa FC` → `SAK`），若同联赛撞码则自动取首尾辅音或第二词首字母消歧（如 `OBR`）。

### 5.4 各档代表地区与命名风味示例

| 档位 | 地区 ID | 中文 / 英文名 | 姓名顺序与特色语法 | 俱乐部命名与简称示例（英 / 中） |
| :---: | :---: | :--- | :--- | :--- |
| 一档 | `CN` | 中国 / China | 姓 + 名（35% 两字 / 65% 三字 + 复姓） | `Huahai Tigers FC` (`HHT`) / `华海猛虎FC` (`华海`)（沿用 `namePool.ts` 34 省市 + 7 大主题池并补全英文） |
| 一档 | `ENG` | 英格兰 / England | 名 + 姓（英伦郡/港/工业词根） | `Oakbridge Rovers` (`OAK`) / `橡桥流浪者` (`橡桥`)、`Northham Albion` (`NOR`) / `诺斯汉姆阿尔比恩` (`诺斯汉姆`) |
| 一档 | `ESP` | 西班牙 / Spain | 名 + 姓（支持西式双姓比例） | `Real Valdeoro CF` (`VAL`) / `皇家瓦尔德奥罗CF` (`瓦尔德`)、`Deportivo Solera` (`SOL`) / `索莱拉体育` (`索莱拉`) |
| 一档 | `GER` | 德国 / Germany | 名 + 姓（前置缩写 + 年份后缀） | `SV Eisenbach 04` (`EIS`) / `艾森巴赫04` (`艾森`)、`VfB Waldfeld` (`WAL`) / `瓦尔德费尔德VfB` (`瓦尔德`) |
| 一档 | `BRA` | 巴西 / Brazil | 名 + 姓（含单名/昵称化 `-inho`） | `EC Riomar` (`RIO`) / `里奥马尔EC` (`里奥`)、`Grêmio Palmeira` (`PAL`) / `帕尔梅拉格雷米奥` (`帕尔梅拉`) |
| 一档 | `JPN` | 日本 / Japan | 姓 + 名（汉字/罗马音 + 外来语后缀） | `Aoba United` (`AOB`) / `青叶联` (`青叶`)、`Sakuragawa Marinos` (`SAK`) / `樱川水手` (`樱川`) |
| 二档 | `POR / ARG / MEX / NED / USA / SCO / TUR / SAU / MAR` 等 20+ 国 | 葡萄牙 / 阿根廷 / 墨西哥 / 荷兰 / 美国 / 苏格兰 / 土耳其 / 沙特 / 摩洛哥等 | 各国独立双语姓名池 + 通用词根构词 | 独立高频姓/名库 + 本土语系虚构地名词根 + 当地传统足球后缀（如 `SC Portomar`、`CA Solviento`、`Al-Noor SC`） |
| 三档 | 其余国家/地区 | 北欧 / 东欧 / 东南亚 / 中亚 / 非洲等其余足协成员 | 复用同语系/邻近姓名池 + 特色姓叠加 | 轻量虚构城市名 + 通用后缀模板（`FC / SC / City / United`），按需批量覆盖全球 |

### 5.5 数据来源、合规校验与包体体积
所有词库均采用**开发期离线清洗 + 静态内置打包**，运行时**零外部 API、零第三方库、全离线可用**：

1. **球员姓名数据来源（公共领域统计 + MIT 开源语料）**
   - **人口统计公开表（Public Domain）**：各国统计机构公开的高频姓氏与男性名榜单（英国 ONS、西班牙 INE、美国 SSA、德国官方人口统计、巴西 IBGE、日本法务省常用姓氏/人名统计等）。
   - **开源本地化词表（MIT License）**：开发期可参考 `@faker-js/faker` 的本地化姓名词库，通过一次性清洗脚本剔除生僻字、超长复姓与容易引发歧义的名字，一/二档每地区精选 **120–200 个姓 + 120–200 个名**（组合容量 `14,400–40,000`，足够 7 级联赛数十赛季消耗）。
2. **俱乐部名构词与版权黑名单过滤**
   - 一档使用各国专属定制构词模板，二档使用通用词根构词引擎拼接当地传统足球后缀，三档使用本土虚构城市表拼接通用后缀。
   - **版权黑名单校验**：在统一生成出口加一份真实知名俱乐部全名与现役知名球星全名黑名单，若随机组合恰好撞名则自动重抽，彻底规避商标与 FIFPro 肖像权风险。
3. **包体体积评估**
   - 6 个一档定制区 + 20+ 个二档词根区 + 三档其余国家/地区完整双语词库原始 JSON 约 **550–700 KB**，构建压缩后约 **130–180 KB**，对 Steam 桌面端与 Android APK 几乎无负担。

---

## 6. 分期实施路线图与验收清单

### Phase 1：基建 + 防撑开 + 三档地区引擎骨架
- 新建 `packages/core/src/i18n/`（`t()`、`setLocale()`、`formatAmount()`、`tTrait()`、`pseudo` 模式）与核心足球术语表 `glossary.md`。
- 解除 `AvatarRenderer.ts`、`MatchDayScreen.ts`、`MatchEngine.ts`、`CanvasKit.ts` 中对中文姓名/卡名的字符串硬匹配，改用结构化 `id` / `isPrologueCaptain` 判断，并确定序章老队长双语彩蛋名（`梅利纳` / `Meledona`）。
- 升级 `CanvasKit.ts`（解锁 `drawText`/`fitText` 12px 钳位、`fitTextWithShrink`、`drawButton`/`drawNavRail`/`drawBroadcastHeader` 自适应、`wrapTextLines` 连字符/长词修复、`formatFunds` 收口至 `formatAmount`）与 `Theme.ts`（多语言字体栈）。
- 在标题页与 `SettingsModal.ts` 接入语言切换并持久化到 `fm_league_settings_v1`（适配 Steam / Android 系统语言探测）。
- 新建 `packages/core/src/regions/` 三档分层引擎骨架（一档 6 国定制引擎 `CN / ENG / ESP / GER / BRA / JPN`、二档通用词根引擎及 20+ 国数据接入、三档语系共享引擎），接入 `PlayerPool.ts`、`LeagueManager.ts` 与建队第一步地区选择胶囊。
- 新增 `scripts/check-i18n-chinese.mjs` 残留中文扫描脚本（按模块白名单逐文件清零）。
- **验收标准**：`npm run typecheck` 及 Steam / Android 构建通过；建队页可自由切换中/英文与一二三档地区，新档生成对应风格队名（含 `shortName`）与球员名，旧存档读取与老队长彩蛋无回归。

### Phase 2：核心管理界面全量双语化
- 完成建队、门户（`PortalScreen.ts`）、阵容（`ClubRosterScreen.ts`）、战术（`TacticsScreen.ts`）、球员卡与生涯故事（`PlayerModal.ts` / `PlayerBiography.ts`）、联赛积分榜、引援市场、基建与荣誉室全量词条提取与英文翻译，并纳入残留中文扫描白名单。
- **验收标准**：主循环所有管理页面在中/英及 `pseudo` 模式下零 `[UI_OVERFLOW]` 爆框，已迁移文件零残留中文硬编码。

### Phase 3：比赛日、构筑与叙事全覆盖
- 完成比赛日 HUD（`MatchDayScreen.ts`）、引擎实时解说（`packages/engine/src`）、手牌与 V6 指令库（`CardCatalog.ts` / `directivesCatalog.ts`）、球探报告、赛后记忆与剧情事件（`PostMatchMemoryEvents.ts` / `StoryEvents.ts`）双语化。
- **验收标准**：英文模式完整打完至少 1 场联赛 + 赛后事件 + 转会 + 跨赛季结算，Steam 桌面端与 Android APK 真机/模拟器均无残留中文硬编码、无 UI 溢出。
