# P6-3 色板收口规格 · 《再开一局 / FM-League》

> 负责人：林绘澄（art-director） · 交付对象：engineering-lead · 日期：2026-12-04
> 阶段：P6 打磨收尾冲刺 · 对应 QA 阶段 3「风格与 UI」不通过项
> **本文件是规格，不是改动**。本轮严禁修改 `.ts/.js/.mjs`、严禁 commit、严禁发版。

---

## 0. 证据基线与口径校准（务必先读）

规格不能凭 QA 报告的行号直接落地——**QA 报告快照与当前工作树已经漂移**。以下为本次实取证据：

| 项 | QA 报告（2026-12-01） | 当前工作树（2026-12-04 实取） | 结论 |
|---|---|---|---|
| 硬编码 hex | screen 层约 1428 处 | `packages/game-ui/src/screens` **1395 处**；`packages+apps` 全量 **2606 处** | 量级一致，数字随文件改动浮动，**以脚本实时扫描为准**，不要写死 1428 |
| 禁色 `#F2B705` | LeagueScreen 仍在用 | 工作树 **0 命中**；`HEAD` 为 **28 命中**（含 `LeagueScreen.ts:409/473/536/548/...`） | 已被工作树未提交改动清理；**仍需补扫描闸门防回归** |
| 禁色 `#2EB872` | LeagueScreen 仍在用 | 工作树 **0 命中**；`HEAD` 为 **15 命中** | 同上 |
| 禁色 `#161E29` | LeagueScreen 仍在用 | 工作树 **0 命中**；`HEAD` 为 **4 命中** | 同上；注意 `AstrolabeVisuals.ts:359` 的 `#161E1C` 是不同色值，**不在禁色名单** |
| `<12px` 小字 3 处 | `MetaScreen:2400/2490`、`PortalScreen:2960` | 上述行号在 HEAD 与工作树均**不指向小字**（实为流派铭牌绘制/拓扑注释/球票表面）；真正泄漏点见 §4 | 行号已漂移，必须按符号名 + 实时扫描定位 |

> 工作树现状：`LeagueScreen.ts`、`MetaScreen.ts`、`PortalScreen.ts` 均为已修改未提交状态（`git diff` 显示 LeagueScreen 361 行、MetaScreen 8147 行、PortalScreen 2145 行变更）。engineering-lead 落地前**先 `git status` 确认**，避免与在途改动冲突。

---

## 1. THEME token 契约

单一事实源：`packages/game-ui/src/Theme.ts`（`THEME` 导出，`as const`）。**任何屏幕层颜色必须引用 `THEME.<TOKEN>`，不得写字面 hex。**

### 1.1 现有 token 清单（22 组，按语义分层）

| 层 | Token（现值） | 语义与允许用途 |
|---|---|---|
| L0 战术底 70% | `BG_DEEP` `#0A1A14` | 最底层全屏底、硬影外衬、路由幕布 |
| | `BG_MID` `#0E231B` | 舞台底、渐变中段 |
| | `BG_PANEL` `#112920` | 主容器、草皮主条纹 |
| | `BG_CARD` / `BG_CARD_DARK` `#16231D` | 辅助卡、次级按钮（两键同值，向后兼容） |
| | `BG_CARD_HOVER` `#1E3128` | hover 态 |
| | `BG_PITCH` `#112920` / `BG_PITCH_ALT` `#163529` | 球场草皮条纹 |
| L1 暖纸 20% | `PAPER_CREAM` `#F4EFE4` | 焦点实体卡、正文底 |
| | `PAPER_WARM` `#E7DEC9` | 暖纸内嵌块、副区 |
| | `PAPER_INK` `#141916` | 暖纸主文字 |
| | `PAPER_MUTED` `#556159` | 暖纸次文字 |
| | `INK_LINE` `#111412` | 全局硬墨线（2~3px） |
| | `HARD_SHADOW` `#07100C` | `4px 4px 0` 硬投影 |
| L2 信号 10% | `VERMILION`/`FLAME`/`RED` `#E03A2E` | 主 CTA、红章、我方主色（三键同值） |
| | `FLAME_LIGHT` `#F25C50` / `RED_LIGHT` `#F87171` | hover / 浅红 |
| | `LIME`/`GREEN` `#C8F230` | 焦点、导航选中、传球轨迹 |
| | `BRASS`/`GOLD` `#D8A842` | 黄铜线雕、奖杯 |
| | `GOLD_LIGHT` `#E7C266` / `GOLD_HOT` `#FEF08A` | 黄铜亮部 |
| | `COBALT`/`BLUE` `#2B6BE6` / `BLUE_LIGHT` `#60A5FA` | 客队、中坚、防守 |
| | `VIOLET`/`PURPLE` `#7C3AED` | 高潜小妖、肉鸽词条 |
| 深底文字 | `TX1` `#F4EFE4` / `TX2` `#9AB0A3` / `TX3` `#6E8578` | 深松石底主/次/弱字 |
| 边框 | `BORDER` / `BORDER_GOLD` | 墨线、黄铜半透明边 |
| HUD 玻璃 | `HUD_BAR` / `HUD_PANEL` / `HUD_PANEL_DEEP` / `HUD_CARD` / `HUD_CARD_HOVER` / `HUD_BORDER` / `HUD_BORDER_GOLD` / `HUD_SHADOW` | 半透明战术 HUD，零 `shadowBlur` |
| 字体 | `FONT_FAMILY` / `FONT_FAMILY_EN` / `NUM_FONT_FAMILY` / `DISPLAY_FONT_CN` / `DISPLAY_FONT_EN` / `DISPLAY_FONT_NUM` | 字体族，不动 |

### 1.2 缺失 token 建议（现代化命名，按需新增，禁止改名已有键）

对 screen 层 TOP 硬编码色按**「先归并、后新增」**裁定——多数是 Tailwind 遗留色，**应映射到现有 token，而非全部提升为新 token**：

| 高频硬编码（工作树实取次数） | 裁定 | 目标 / 新 token 名 | 理由 |
|---|---|---|---|
| `#38BDF8`（69）、`#7DD3FC`（43） | **新增** | `SKY` `#38BDF8`、`SKY_LIGHT` `#7DD3FC` | 转播 LED / 海蓝天色是独立语义，现有 COBALT 偏靛蓝不能替代 |
| `#15803D`（56） | **归并** | `THEME.LIME`（深底）/ 新增 `FORM_POS` `#15803D`（暖纸底正向色） | 暖纸底上 `#C8F230` 对比不足，需深绿专色 |
| `#FACC15`（34）、`#FDE047`（24）、`#FEF08A`（16）、`#FBBF24`（13）、`#F59E0B`（10） | **归并** | `THEME.GOLD_LIGHT` / `THEME.GOLD_HOT` / 新增 `CAUTION` `#FACC15` | 黄牌/警示语义统一，禁止 5 个近似黄并存 |
| `#FCA5A5`（32）、`#EF4444`（13） | **归并** | `THEME.RED_LIGHT` / `THEME.VERMILION` | 与 `FLAME_LIGHT` 语义重复 |
| `#94A3B8`（32）、`#CBD5E1`（18）、`#334155`（14）、`#1E293B`（9）、`#64748B`、`#475569` | **归并** | `THEME.TX2` / `THEME.TX3` / `THEME.PAPER_MUTED` / `THEME.BG_CARD_DARK` | 典型 SaaS 石板灰，是 PITCH PRINT 要淘汰的底色 |
| `#FFFFFF`（33）、`#FFFDF7`（9） | **归并** | `THEME.PAPER_CREAM` / `THEME.TX1` | 纯白刺眼，违反夜间护眼铁律 |
| `#B45309`（22）、`#92400E`（17）、`#78350F`（14）、`#F3D27A`（19）、`#F2EAD6`（15） | **新增** | `LEATHER` `#92400E`、`LEATHER_LIGHT` `#F3D27A`、`PAPER_SHADE` `#F2EAD6` | 手账/皮革/米 shades 是当前美术风格的实际用色，值得转正 |
| `#86EFAC`（17）、`#4ADE80`（14）、`#14532D`（14） | **归并** | `THEME.LIME` / `FORM_POS` / `THEME.BG_PITCH_ALT` | 同上，去除绿色近亲 |
| `#1A1917`（25）、`#1C1914`（22）、`#0B0F15`、`#2B384A` 等其他深色 | **归并** | `THEME.INK_LINE` / `THEME.BG_DEEP` / `THEME.BG_CARD_DARK` | 深色近亲全部收敛 |

> 命名规范：全大写下划线、语义优先于色相（`FORM_POS` 而非 `DARK_GREEN`）、一个语义一个 token、别名可保留但值必须与主 token 一致。新增 token 后须在 `Theme.ts` 注释中标注「语义 + 使用场景」。

### 1.3 Token 契约硬约束（写进 code review checklist）

1. **不删键**：`THEME`、`FONT`、`ButtonVariant`、`CanvasKit.ts` 任一已有导出键名不得删除，只能重映射值或新增。
2. **不写字面 hex**：屏幕层 `ctx.fillStyle = '#xxxxxx'`、`drawText({color:'#xxx'})`、`drawRoundRect(..., '#xxx')` 一律视为违规，除非 §3.4 登记例外。
3. **不用渐变替代纯色**：PITCH PRINT 禁用橙金浮雕渐变与柔光；黄铜用 `THEME.BRASS` 纯色。
4. **零 `shadowBlur` / `ctx.filter`**：投影一律 `THEME.HARD_SHADOW` 纯色偏移。

---

## 2. 禁色清单与替换映射表

### 2.1 明令禁色 → THEME token（唯一权威映射）

| 禁色 | 语义角色 | 替换 token | 替换后色值 | 注意事项 |
|---|---|---|---|---|
| `#F2B705`（旧橙金） | CTA / 高亮 / 表头 / LIVE 章 | `THEME.BRASS` | `#D8A842` | 哑光黄铜，禁用旧橙金浮雕渐变；暖纸底上换 `BRASS` + `PAPER_INK` 字 |
| `#2EB872`（旧亮绿） | 升级 / 正向 / 胜 / 平 | `THEME.LIME` | `#C8F230` | 深底用 `LIME`；暖纸底上若对比不足改用新增 `FORM_POS` `#15803D` |
| `#161E29`（旧深蓝底） | 行底 / 面板底 | `THEME.BG_CARD_DARK` | `#16231D` | 按层级也可选 `THEME.BG_PANEL` `#112920`；**不可**误伤 `AstrolabeVisuals.ts:359` 的 `#161E1C` |

### 2.2 连带禁色（同一批遗留，一并清理）

| 遗留色 | 替换 token | 说明 |
|---|---|---|
| `#E03C31` | `THEME.VERMILION` `#E03A2E` | 与规范朱红仅差 2 个单位，属拼写漂移，必须统一 |
| `#E8F78A` / `#F6D878` / `#F3D27A`（黄铜亮部混用） | `THEME.GOLD_LIGHT` / 新增 `LEATHER_LIGHT` | 亮部只保留一个语义 |
| `#0B0F15` / `#10161F` / `#1E293B` / `#2A3647` | `THEME.BG_DEEP` / `THEME.BG_CARD_DARK` | 旧深蓝 SaaS 底，全部收敛 |

### 2.3 当前状态与回归闸门

- 三个明令禁色在**当前工作树已 0 命中**（HEAD 尚 47 命中），说明在途改动已清理。**不要重复改一遍**，但必须补一道扫描闸门防再次引入。
- 在 `scripts/audit_art_style.mjs` 或新增 `scripts/audit_palette.mjs` 中加入硬失败规则：任一禁色命中即 `process.exit(1)`，并打印 `文件:行号:色值`。
- 接入 `npm run verify`（现有脚本链见 `package.json`），使色板检查成为提交前必过项。

---

## 3. 硬编码 hex 收敛策略与优先级分批

### 3.1 现状盘点（工作树实时扫描，`grep -rhoE '#[0-9A-Fa-f]{6}\b|#[0-9A-Fa-f]{3}\b'`）

| 范围 | 数量 | TOP 文件（次数） |
|---|---|---|
| `packages/game-ui/src/screens` | **1395** | MetaScreen 209、PortalScreen 199、TrophyRoomScreen 162、MatchDayScreen 128、LeagueScreen 102、SeasonEndScreen 73、ClubRosterScreen 72、TacticsScreen 66 |
| `packages/game-ui/src` 其他 | 约 500 | AstrolabeVisuals 130、ClubVisuals 67、AvatarRenderer 64、Theme.ts 34（token 定义，合法） |
| `packages/core/src` | 约 700 | SkillWeb 124、regions/tier2/data 24、PlayerBiography 20 …… |
| `apps/*` | 若干 | 含 Web DOM overlay 内联样式（见 §5） |

> 说明：QA 的 1428 是「screen 层约数」；全量 2606 含 core 数据与 token 定义，**不能要求全库归零**。验收口径锁定在 **screen 层 + game-ui 渲染模块**。

### 3.2 分批优先级（按「视觉影响 × 改动风险」排序）

| 批次 | 范围 | 目标 | 风险/说明 |
|---|---|---|---|
| **P0（先做，性价比最高）** | `LeagueScreen.ts`（102） | 禁色归零 + 高频近亲色归并；该文件是 QA 点名重灾区，且工作树已改，顺手收口 | 低：纯渲染色值替换，不碰引擎 |
| **P0** | `CanvasKit.ts` / `Theme.ts` | 落地 §1.2 新 token + §2 扫描闸门 | 低：底座改动一次，全屏受益 |
| **P1** | `MatchDayScreen.ts`（128）、`PortalScreen.ts`（199） | 高频黄/蓝/绿近亲色归并到 token；同步 §4 小字 | 中：MatchDayScreen 严禁碰比赛引擎逻辑，只改渲染色值 |
| **P1** | `MetaScreen.ts`（209）、`TrophyRoomScreen.ts`（162）、`AstrolabeVisuals.ts`（130） | 手账/黄铜色转正为新 token；深色近亲归并 | 中：文件大、手绘基元多，逐函数替换 |
| **P2** | 其余 screen：`SeasonEnd`、`ClubRoster`、`Tactics`、`Title`、`PostMatchReDraft` 等 | 剩余字面 hex 全量归零 | 低：机械替换 |
| **P3（可选，需主理人决策）** | `packages/core/src`（SkillWeb 等数据层色值） | 数据层若承载展示色，建议抽到 game-ui 映射表，core 只存语义 key | **高**：触碰 core 违反规范 §9.1 护栏，本轮不建议动 |

### 3.3 收敛手法（每处怎么改）

1. **直接替换**：`ctx.fillStyle = '#16231D'` → `ctx.fillStyle = THEME.BG_CARD_DARK`（确认 `THEME` 已 import）。
2. **条件色**：`isChamp ? '#F2B705' : '#2EB872'` → `isChamp ? THEME.BRASS : THEME.LIME`。
3. **近亲色归并**：先用 §1.2 表查目标 token；无对应者**先评估是否新增语义 token**，不要就近乱套。
4. **渐变**：`createLinearGradient` 里的色标也要换成 token 值（或按规范直接改纯色）。
5. **禁止**用 `// eslint-disable` 或字符串拼接绕过扫描。

### 3.4 例外登记（白名单，最小化）

仅以下情形允许保留字面 hex，且必须在 `scripts/palette-allowlist.json` 登记「文件:行号:色值:理由」：
- 纯数学插值中间色（如 `rgba()` 动态 alpha 由变量计算）——但底色仍须来自 token。
- 第三方资产原始色（如 logo 内嵌 `#C9332B`）——若属 `Motion.ts` 矢量 Logo，建议也改 `THEME.VERMILION`。
- 测试快照 / 数据 mock 中的色值。

### 3.5 验证无遗漏（三步闸门）

```bash
# 步骤 1：全库扫描禁色（期望 0 命中）
grep -rniE '#f2b705|#2eb872|#161e29' --include='*.ts' --include='*.js' --include='*.mjs' packages apps | grep -v node_modules

# 步骤 2：screen 层字面 hex 计数（逐批下降，P2 完成后期期望 0，token 定义除外）
grep -rhoE '#[0-9A-Fa-f]{6}\b|#[0-9A-Fa-f]{3}\b' --include='*.ts' packages/game-ui/src/screens | sort | uniq -c | sort -rn

# 步骤 3：定位残留（输出 文件:行号:色值）
grep -rnE '#[0-9A-Fa-f]{6}\b|#[0-9A-Fa-f]{3}\b' --include='*.ts' packages/game-ui/src/screens | grep -v 'THEME\.'
```

建议落地的 `scripts/audit_palette.mjs` 验收规则：
- 禁色命中 → 直接失败；
- screen 层字面 hex 数 > allowlist 条目数 → 失败；
- 每次 `npm run verify` 自动执行并输出计数趋势。

---

## 4. 三处 `<12px` 小字：精确定位与提升方案

### 4.1 QA 锚点核验（行号已漂移，不要照抄）

| QA 报告锚点 | 当前实取内容 | 判定 |
|---|---|---|
| `MetaScreen.ts:2400` | 流派流派铭牌绘制区（`drawBezelPlaque` / `STYLE_LABELS`） | 非小字调用，行号已漂移 |
| `MetaScreen.ts:2490` | 拓扑注释 `// ==================== Pass 1 ...` | 非小字调用，行号已漂移 |
| `PortalScreen.ts:2960` | 球票表面 `drawTicketSurface(...)` | 非小字调用，行号已漂移 |

### 4.2 真正的 `<12px` 泄漏根因（实证）

**根因 A（主）**：`MetaScreen.ts:450-480` 私有 `drawHandText()`：

```ts
const size = IS_MOBILE ? Math.max(12, rawSize) : rawSize;   // 第 466 行
```

`IS_MOBILE` 为 false（Web 桌面 / Electron / Steam）时**完全不钳位**，`size: 9.5 / 10 / 10.5 / 11 / 11.5` 会原样渲染。此类调用约 50 处，典型：

| 当前行号 | 调用 | 桌面实际字号 |
|---|---|---|
| `MetaScreen.ts:1600` | `drawHandText(... t('meta.completed_short') ... { size: 9.5 })` | 9.5px |
| `MetaScreen.ts:1750/1756` | `{ size: 9.5 }` | 9.5px |
| `MetaScreen.ts:1897/1902` | `{ size: 9.5 }` | 9.5px |
| `MetaScreen.ts:2343/2349` | 书页地脚 `{ size: 10.5 }` | 10.5px |
| `MetaScreen.ts:2693` | `{ size: 10.5 }` | 10.5px |
| `MetaScreen.ts:3131` | `{ size: 10.5 }` + `fitText(..., 10.5)` | 10.5px |
| `MetaScreen.ts:3359` | `{ size: 10 }` | 10px |
| `MetaScreen.ts:3772/3800/3956` | `{ size: 9.5 }` | 9.5px |

**根因 B（次）**：`CanvasKit.ts` 的兜底下限在 CJK / 西文模式下低于 12：
- `fitTextWithShrink` 第 524 行：`isCJKLocale() ? 11.5 : 10`
- `drawBadge` 第 1398 行：`isCJKLocale() ? 11.5 : 9.5`
- `drawButton` 第 1031 行：`isCJKLocale() ? 11.5 : 10`
- `drawNavRail` 第 1295 行：`isCJKLocale() ? 11.5 : 10`

**根因 C**：`PortalScreen.ts:2516/1601/1715` 等 `{ size: 11, rawSize: true }`——`drawText` 的 `rawSize` 分支经 `Math.max(floor=12, raw)` 兜底后**实际渲染为 12px**，属安全；但源码字面量仍易被静态扫描误报，建议统一抬到 `FONT.MICRO`（12）以消除歧义。

### 4.3 提升方案（按性价比排序）

1. **P0 一处根治**：`MetaScreen.ts:466` 改为无条件钳位——`const size = Math.max(12, rawSize);`（删掉 `IS_MOBILE` 分叉）。一处改动消灭约 50 个桌面端小字，性价比最高。
2. **P0 底座兜底**：`CanvasKit.ts` 四个 `minSize` 默认下限统一抬到 `12`（`FONT.MICRO`）。注意侧效：`fitTextWithShrink` 用于长名压缩，抬到 12 后长文本会更早触发省略号——需按规范 §3.2 的降密分页配合，不得靠继续缩字解决溢出。
3. **P1 字面量抬升**：把 `<12` 的 `size:` 字面量统一改为 `token: 'MICRO'` 或 `size: FONT.MICRO`；按函数名定位，不再依赖 QA 行号。
4. **P1 视觉复核**：字号抬升后必须重跑 `npm run cli:ui -- --no-shots` 与全量截图，确认无撞框/截断（规范 §8.3 硬标准：零 `<12px`、零溢出）。

> 规范依据：`PITCH_PRINT_ART_AND_MOTION_SPEC.md` §3.1 `MICRO` 12px 硬下限、§8.3 第 1 条、§9.1 第 4 条。

---

## 5. `clientDownloadOverlay.ts` DOM 弹窗处置

### 5.1 事实取证

文件：`apps/steam/src/clientDownloadOverlay.ts`（325 行）。确为纯 DOM 实现：
- `document.createElement('div'/'style')`、`innerHTML` 模板字符串、`classList.add('open')`、`appendChild`（第 65-68、248-302 行）；
- 内联 CSS 含 `backdrop-filter: blur(8px/6px)`、`box-shadow`、`linear-gradient`、`border-radius: 999px`（第 87-89、127-140 行）；
- CSS 内含 `<12px` 字号：`font-size: 10px`（badge，208）、`11px`（card-sub 218 / link-desc 223）、`12px`（pill 84 / sub 162 / ol 242）；
- 用色为旧金 `#D4AF35`(rgba 212,175,55) / `#F6D878`、`#F4EFE6`——**与 THEME 不一致的又一套色板**；
- 仅在普通浏览器 Web 版显示，`isRunningInsideShellOrStandalone()`（第 36-58 行）在 Electron / Capacitor / 独立 PWA / e2e 下自动隐藏。

### 5.2 两条路线权衡

| 维度 | 方案 A：改成 Canvas 绘制 | 方案 B：登记「系统外壳例外」 |
|---|---|---|
| 视觉一致性 | 完全统一 PITCH PRINT（墨线、硬影、暖纸） | 需另写一份 CSS 变量对齐 token，风格靠约定 |
| 外链下载行为 | 需自建点击命中 + `window.open`，丢失 `<a download>` 原生语义、右键另存、新标签打开 | 保留原生 `<a href download>`，下载体验无损 |
| 可访问性 | 需重建键盘 Tab / 焦点 / ARIA | 原生 `role="dialog"`、`aria-modal`、`aria-label`、Esc 关闭已具备 |
| 工作量 / 风险 | 高：要接入 HitRegistry、命中区、绘制、焦点管理；且该层只在 Web 出现，收益面窄 | 低：改 CSS 变量 + 字号 + 配色即可 |
| 与 Canvas 主体断裂 | 消除 | 仍存在，但可把视觉差异压到最小 |

### 5.3 明确建议：**方案 B —— 登记为「系统外壳例外」，但强制样式对齐**

**理由**：该层是**下载分发外壳**而非游戏内 UI，`<a download>` 的原生语义（右键另存、新标签打开、浏览器下载管理器）是 Canvas 无法等价替代的；且它在 Electron / Android / e2e 下完全不出现，不是 QA 全界面取证对象。为它重写一套 Canvas 交互属于高成本低收益。

**但「例外」不等于「放任」**，落地要求：

1. 在 `docs/PITCH_PRINT_ART_AND_MOTION_SPEC.md` 或本文件登记例外：「Web 发行外壳 · 非游戏内 UI · 允许 DOM，须样式对齐」。
2. 把内联 CSS 的硬编码色改为从 token 派生的 CSS 变量（在 `:root` 定义 `--fm-brass: #D8A842; --fm-paper: #F4EFE4; --fm-ink: #111412; ...`）：
   - `#D4AF35`/`#F6D878` → `var(--fm-brass)` / `var(--fm-brass-light)`
   - `#F4EFE6` → `var(--fm-paper)`（与 `PAPER_CREAM` `#F4EFE4` 对齐）
   - `linear-gradient(160deg, #10261E, #0A1812)` → 纯色 `var(--fm-bg-deep)`，符合禁用渐变铁律
3. 去掉 `backdrop-filter: blur(...)` 与 `box-shadow`，改 `2.5px var(--fm-ink)` 硬墨线 + `4px 4px 0 var(--fm-hard-shadow)` 硬投影（移动端 60fps 红线）。
4. 字号 `<12px` 的 `10px`/`11px` 一律抬到 `12px`，与全局 MICRO 硬下限一致。
5. `border-radius: 999px` 药丸改为硬墨线直角/小圆角（`4px`），与「启用硬墨线、淘汰柔光药丸」一致。
6. 保留原生 `role="dialog"` / `aria-modal` / Esc 关闭 / `<a download>`，不要为了「像 Canvas」牺牲可访问性。

> 若主理人坚持「全游戏零 DOM」，则走方案 A，但须单列任务、预算 HitRegistry 接入与外链语义补偿，并明确它只在 Web 发行版出现。

---

## 6. 交付验收清单（engineering-lead 逐条打勾）

- [ ] `npm run verify` 通过；禁色扫描 0 命中，并已接入脚本闸门。
- [ ] P0~P2 批次完成后，screen 层字面 hex 数降到 allowlist 条目数以内（趋势：1395 → 0）。
- [ ] `MetaScreen.ts:466` 无条件钳位到 12；`CanvasKit.ts` 四个 `minSize` 抬到 12；静态扫描 `<12px` 0 命中。
- [ ] 字号抬升后全量 UI 截图无撞框、无截断。
- [ ] `clientDownloadOverlay.ts` 完成「系统外壳例外」登记 + 样式对齐（或按决策改 Canvas）。
- [ ] 全程未改 core / engine 逻辑，未删任何 THEME / CanvasKit 导出键。

---

## 7. 开放问题（需主理人 / engineering-lead 拍板）

1. **在途改动冲突**：`LeagueScreen/MetaScreen/PortalScreen` 工作树已大改且未提交。是否等其落定后再收口色板？建议：先只做底座 token + 扫描闸门，屏幕层替换待在途改动提交后进行。
2. **core 数据层色值**：`packages/core/src/SkillWeb.ts` 等 700+ 处色值是否纳入本轮？规范护栏禁止碰 core，建议**本轮不纳入**，仅在 allowlist 登记。
3. **DOM 弹窗路线**：确认方案 B（登记例外 + 样式对齐）还是方案 A（改 Canvas）。本文推荐 B。
4. **新 token 数量**：§1.2 建议新增 8 个 token；若希望更激进收敛（只新增 3 个：SKY / FORM_POS / LEATHER），请拍板以控制 token 膨胀。
