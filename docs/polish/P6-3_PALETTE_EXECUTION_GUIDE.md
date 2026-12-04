# 色板尾债 · 实操改造手册 · 《再开一局 / FM-League》

> 这份文档回答一个问题：**1272 处硬编码颜色，具体怎么改、从哪改起、改完怎么验。**
> 它是 `P6-3_palette_spec.md`（规格/为什么）的配套操作册（怎么做）。只改渲染色值，不碰玩法逻辑。
> 数据采集：2026-12-04，工作树 `main @ 9ea82f6`，工具 `node scripts/audit_palette.mjs` + 逐文件 grep。

---

## 0. 先做这道选择题：你真要全清吗？

**结论先行：不要试图一次清掉 1272 处。** 理由：

- 609 个唯一色值里，TOP 30 高频色占了绝大多数次数，长尾是几百个只出现 1–2 次的"一次性色"。
- 审计闸门现在的状态是 **PASS**（`screens=1272/1290`，还有 18 处余量），也就是说**它不逼你清零**，只拦"回涨"和"禁色回潮"。
- 这些硬编码色**不影响显示、不影响玩法**，是"格式不规范"而不是"错误"。

**推荐策略（投入产出比最高）**：只做**第 1 批**（高频色批量替换），把 1272 降到约 700；剩下的长尾按屏幕逐个改，作为 P7 首迭代的边角工作。全程不需要"归零"。

| 目标 | 工作量 | 收益 |
|---|---|---|
| 只做第 1 批高频色 | 半天，约 400 处替换 | 消灭最扎眼的混用，计数降到 ~700 |
| 全清到 0 | 数天，逐处判断语义 | 只剩"洁癖价值"，视觉零变化 |

---

## 1. 现状数据（照着这份清单定位）

### 1.1 按文件分布（screen 层，共 1272）

| 屏幕 | 硬编码数 | 优先级 |
|---|---:|---|
| `MetaScreen.ts` | 267 | 第 1 批 |
| `PortalScreen.ts` | 214 | 第 1 批 |
| `TrophyRoomScreen.ts` | 166 | 第 1 批 |
| `MatchDayScreen.ts` | 131 | 第 2 批（**只改渲染色，严禁碰比赛逻辑**） |
| `LeagueScreen.ts` | 117 | 第 2 批 |
| `ClubRosterScreen.ts` | 99 | 第 2 批 |
| `SeasonEndScreen.ts` | 91 | 第 2 批 |
| `TacticsScreen.ts` | 77 | 第 2 批 |
| `TitleScreen.ts` | 62 | 第 3 批 |
| `PostMatchReDraftScreen.ts` | 34 | 第 3 批 |
| `PrologueScreen.ts` | 15 | 第 3 批 |
| `DraftScreen.ts` | 3 | 第 3 批 |

> 前三屏（Meta/Portal/Trophy）合计 647 处，占一半。**从这三个下手，见效最快。**

### 1.2 TOP 高频色（全 game-ui，拿这张表批量替换）

| 色值 | 次数 | 语义判断 | 目标 |
|---|---:|---|---|
| `#38BDF8` | 86 | 转播 LED 天蓝 | 新增 `THEME.SKY` |
| `#FFFFFF` | 62 | 纯白刺眼 | `THEME.PAPER_CREAM` / `THEME.TX1` |
| `#15803D` | 60 | 暖纸底正向绿 | 新增 `THEME.FORM_POS` |
| `#7DD3FC` | 46 | 天蓝亮部 | 新增 `THEME.SKY_LIGHT` |
| `#FACC15` | 43 | 警示黄 | 新增 `THEME.CAUTION` |
| `#FCA5A5` | 37 | 浅红 | `THEME.RED_LIGHT` |
| `#94A3B8` | 36 | SaaS 石板灰 | `THEME.TX2` |
| `#CBD5E1` | 35 | 浅石板灰 | `THEME.PAPER_MUTED` / `TX2` |
| `#0F172A` | 28 | 旧深蓝底 | `THEME.BG_DEEP` |
| `#FDE047` | 25 | 亮黄 | `THEME.GOLD_LIGHT` / `CAUTION` |
| `#1A1917` | 25 | 近黑 | `THEME.INK_LINE` |
| `#F3D27A` | 23 | 皮革亮 | 新增 `THEME.LEATHER_LIGHT` |
| `#B45309` | 23 | 皮革深 | 新增 `THEME.LEATHER` |
| `#1C1914` | 22 | 近黑 | `THEME.INK_LINE` |
| `#F8FAFC` | 21 | 近白 | `THEME.PAPER_CREAM` |
| `#92400E` | 21 | 皮革棕 | `THEME.LEATHER` |
| `#FBBF24` | 19 | 警示黄近亲 | `THEME.CAUTION` |
| `#1E293B` | 19 | 旧深蓝底 | `THEME.BG_CARD_DARK` |
| `#FDE68A` | 17 | 暖黄 | `THEME.GOLD_LIGHT` |
| `#B91C1C` | 17 | 深红 | `THEME.VERMILION` |
| `#86EFAC` | 17 | 浅绿 | `THEME.LIME` / `FORM_POS` |
| `#475569` | 17 | 石板灰深 | `THEME.PAPER_MUTED` |
| `#334155` | 17 | 石板灰 | `THEME.TX3` |
| `#166534` | 17 | 正向深绿 | `THEME.FORM_POS` |
| `#E2E8F0` | 16 | 浅灰 | `THEME.PAPER_WARM` |
| `#78350F` | 16 | 皮革棕深 | `THEME.LEATHER` |
| `#F5D576` | 15 | 黄铜亮 | `THEME.GOLD_LIGHT` |
| `#F2EAD6` | 15 | 米纸影 | 新增 `THEME.PAPER_SHADE` |
| `#EF4444` | 15 | 红 | `THEME.VERMILION` |
| `#4ADE80` | 15 | 绿 | `THEME.LIME` / `FORM_POS` |

> 完整 609 色见 §5.1 的扫描命令，自己跑就有。**不要手工逐个查——用脚本批量。**

### 1.3 高频色集中在哪些文件（前三个）

| 文件 | 主要扎堆的色 |
|---|---|
| `MetaScreen.ts` (267) | `#86EFAC`×17、`#F3D27A`×16、`#92400E`×16、`#F2EAD6`×15、`#FACC15`×14、`#B45309`×14、`#FCA5A5`×12 |
| `PortalScreen.ts` (214) | `#7DD3FC`×23、`#1A1917`×21、`#38BDF8`×20、`#15803D`×18 |
| `TrophyRoomScreen.ts` (166) | `#FDE047`×8、`#F59E0B`×7、`#FBBF24`×5、`#EF4444`×5、`#D97706`×4 |

---

## 2. 开改前先补 7 个 token（一次性底座）

在 `packages/game-ui/src/Theme.ts` 的 `THEME` 对象里，`L1 暖纸` / `L2 信号` 段落追加以下键。**只新增，不删、不改已有键**：

```ts
  // L1b 暖纸 shades & 皮革（手账/奖杯场景的既有美术用色，转正为 token）
  PAPER_SHADE: '#F2EAD6',   // 米纸阴影、内嵌块
  LEATHER: '#92400E',       // 皮革深棕（奖杯盒、手账封面）
  LEATHER_LIGHT: '#F3D27A', // 皮革烫金亮部
  // L2b 独立语义信号色（现有 COBALT/LIME 无法等价替代）
  SKY: '#38BDF8',           // 转播 LED / 海蓝天色
  SKY_LIGHT: '#7DD3FC',     // SKY 亮部
  FORM_POS: '#15803D',      // 暖纸底正向色（深底用 LIME，暖纸底用 FORM_POS）
  CAUTION: '#FACC15',       // 警示黄（黄牌/注意），收敛 5 个近似黄
```

> 命名规范：全大写下划线、语义优先于色相（`FORM_POS` 不叫 `DARK_GREEN`）。一个语义一个 token。新增后在这里注释清楚"语义+使用场景"。

---

## 3. 逐处怎么改（三种改法，照抄即可）

打开目标文件，找到硬编码 hex，按场景选一种：

### 改法 A · 直接替换（最常见）

```ts
// 改前
ctx.fillStyle = '#FACC15';
// 改后
ctx.fillStyle = THEME.CAUTION;
```

前提：该文件已 `import { THEME } from '../Theme'`（大部分 screen 都有）。没有就补一行 import。

### 改法 B · 三元/条件里的混用（重点！这是最脏的一类）

```ts
// 改前：一半 token 一半 hex
color: isUrgent ? THEME.VERMILION : '#15803D',
const rankCol = idx === 0 ? THEME.BRASS : idx === 1 ? '#CBD5E1' : idx === 2 ? '#D97706' : THEME.TX3;

// 改后：整行统一走 token
color: isUrgent ? THEME.VERMILION : THEME.FORM_POS,
const rankCol = idx === 0 ? THEME.BRASS : idx === 1 ? THEME.TX3 : idx === 2 ? THEME.LEATHER : THEME.TX3;
```

> 判断规则：**暖纸底上的正向色用 `FORM_POS`，深底上用 `LIME`；石板灰一律按文字层级映射到 `TX2`/`TX3`/`PAPER_MUTED`。**

### 改法 C · 渐变色标（谨慎）

```ts
// 改前
const g = ctx.createLinearGradient(0, 0, 0, 100);
g.addColorStop(0, '#F3D27A');
g.addColorStop(1, '#92400E');
// 改后：色标也用 token 值
g.addColorStop(0, THEME.LEATHER_LIGHT);
g.addColorStop(1, THEME.LEATHER);
```

> PITCH PRINT 规范禁用橙金浮雕渐变与柔光。如果遇到的是"装饰性渐变"，优先评估能否直接改成纯色 token，而不是替换色标。

### 绝对不要做的

- ❌ 不要用正则一键 `sed` 全局替换——同一色值在不同上下文语义可能不同（比如 `#FACC15` 有时是黄牌、有时是装饰）。
- ❌ 不要碰 `MatchDayScreen.ts` 里比赛逻辑相关的代码，只改渲染色值行。
- ❌ 不要删任何已有 THEME 键（有外部引用）。
- ❌ 不要改 `packages/core/src` 下的数据层色值——那是另一个话题，本手册不涉及。

---

## 4. 分批执行顺序（照着这个节奏走）

| 批次 | 改什么 | 怎么验证 | 预期结果 |
|---|---|---|---|
| **第 0 步** | 补 §2 的 7 个 token | `npm run typecheck` | 编译通过 |
| **第 1 批** | MetaScreen / PortalScreen / TrophyRoomScreen 的 TOP 高频色（§1.2 表） | `node scripts/audit_palette.mjs` | screens 从 1272 降到 ~700 |
| **第 2 批** | MatchDay / League / ClubRoster / SeasonEnd / Tactics 的高频色 | 同上 + `npm run cli:e2e` | screens 降到 ~300 |
| **第 3 批** | 其余屏幕 + 剩余长尾（可选） | 同上 + `npm run cli:ui -- --no-shots` | 越低越好，不要求归零 |

**每批之间跑一次审计**，确认数字在下降、没有禁色回潮。数字回涨说明改错了，立刻停。

---

## 5. 验证与自查脚本

### 5.1 看当前总数与余量

```bash
cd /Users/jary/WorkBuddy/zaikaiyiju
node scripts/audit_palette.mjs
# 期望：PASS: 0 forbidden colors, 0 ctx.filter, ...
# 基线：total 2454/2470，screens 1272/1290（只允许下降）
```

### 5.2 看哪个文件还有多少

```bash
for f in packages/game-ui/src/screens/*.ts; do
  n=$(grep -oE '#[0-9A-Fa-f]{6}\b' "$f" | wc -l | tr -d ' ')
  [ "$n" -gt 0 ] && echo "$n $(basename $f)"
done | sort -rn
```

### 5.3 看某个文件具体哪些色、各多少次

```bash
# 把 MetaScreen 换成你要查的文件名
grep -oE '#[0-9A-Fa-f]{6}\b' packages/game-ui/src/screens/MetaScreen.ts \
  | tr 'a-f' 'A-F' | sort | uniq -c | sort -rn
```

### 5.4 全量唯一色清单（609 个）

```bash
grep -rhoE '#[0-9A-Fa-f]{6}\b' packages/game-ui/src --include='*.ts' \
  | tr 'a-f' 'A-F' | sort -u
```

### 5.5 检查有没有漏网的禁色（必须永远 0）

```bash
grep -rn -E '#F2B705|#2EB872|#161E29' packages/game-ui/src --include='*.ts'
# 期望：无输出
```

### 5.6 每批改完的回归

```bash
npm run typecheck                    # 编译
node scripts/audit_palette.mjs       # 色板闸门
npm run cli:e2e                      # 完整流程 8/8
npm run cli:ui -- --no-shots         # UI 回归 16/16
```

> 注意：**不要跑 `npm run verify`**——它含 `build:web` 会重建 bundle 和 manifest。用上面的拆分命令等价替代。

---

## 6. 避坑清单（血泪经验）

1. **禁色已经清零了，别重复改**。三个明令禁色 `#F2B705`/`#2EB872`/`#161E29` 在当前工作树 0 命中，HEAD 里才有。别照着旧报告再找一遍。
2. **别误伤 `#161E1C`**。`AstrolabeVisuals.ts` 里的这个色和禁色 `#161E29` 长得像，但它是合法用色。
3. **审计脚本数的是字面量出现次数，不是屏幕数**。同一行两个 hex 算两次；注释行不算（脚本跳过 `//` 和 `*` 开头）。
4. **`#FFFFFF` 不是"错的"**，是"不够暖"。映射到 `PAPER_CREAM` 是风格统一，不是修 bug——改完肉眼几乎无差别，别指望看到显著变化。
5. **改完数字不降反升？** 说明你可能把某个 token 又写回了字面量，或者新加的代码带了 hex。用 §5.2 定位回涨文件。
6. **别为了过闸门而删色**。闸门基线 1290 是上限不是目标；把 hex 改成 `''` 或删掉绘制代码来"降数字"是自欺欺人。
7. **core 数据层约 700 处色值不碰**。那涉及存档和游戏数据，风险等级完全不同，需要单独立项。

---

## 7. 完成标准（怎样算这一轮改好了）

- [ ] 7 个新 token 已加入 `Theme.ts`，typecheck 通过
- [ ] MetaScreen / PortalScreen / TrophyRoomScreen 的 TOP 高频色全部替换
- [ ] `node scripts/audit_palette.mjs` PASS，screens 计数明显下降（目标 ~700 以下）
- [ ] 禁色仍 0 命中
- [ ] `cli:e2e` 8/8、`cli:ui` 16/16 无回归
- [ ] 没有删除任何已有 THEME 键、没有触碰 core 数据层、没有改比赛逻辑

**不要求**：screens 归零、609 色全清、core 层收敛。这三项都不是本轮目标。

---

## 附：一句话给决策者

这不是一个"游戏有问题"的缺陷，是一个"代码不够整齐"的整洁度债务。它排在 P3（最低优先级）是准确的。如果你时间紧，**这一整项都可以留到 P7 之后甚至不做**——玩家永远不会因为 `#38BDF8` 没写成 `THEME.SKY` 而感觉到任何区别。
