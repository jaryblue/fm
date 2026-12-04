# PITCH PRINT 老版写实 CG / 特效替换出图提示词规范

本文档用于将项目中最后 12 张老版写实厚涂 CG / 霓虹粒子素材统一替换为 **`PITCH PRINT` 复古足球画报手绘漫画风**，与现有的 `cmd_*` 指令卡、`skills/`、`traits/`、`pack_*` 实现 100% 风格闭环。

## 产出清单与放图规范

出图完成后直接放入项目根目录 `/Users/jary/WorkBuddy/zaikaiyiju/`，按以下文件名保存即可（后续由切图脚本自动裁剪、转 `.webp` 覆盖并归档原图至 `raw_sheets/`）：

| 根目录文件名 | 版式与建议比例 | 切图目标文件（`apps/steam/assets/art/`） |
|---|---|---|
| `prologue_sheet.png` | 3 列 × 2 行六宫格（`16:9`） | `prologue_01_tunnel.webp`、`prologue_02_last_kick.webp`、`prologue_03_farewell_phone.webp`、`prologue_04_hometown_club.webp`、`prologue_05_retired_ending.webp`、`fx_prologue_last_dance.webp` |
| `cutin_sheet.png` | 1 列 × 3 行宽幅三连条（`4:3`） | `fx_skill_cutin_att.webp`、`fx_skill_cutin_def.webp`、`fx_skill_cutin_ult.webp` |
| `reward_sheet.png` | 1 列 × 2 行宽幅双横幅（`4:3`） | `reward_win.webp`、`reward_draw.webp` |
| `pack_burst_fx.png` | 单张方形（`1:1`，纯黑底） | `pack_burst_fx.webp` |

---

## 图 1：`prologue_sheet.png`（3×2 六宫格 · 建议比例 `16:9`）

对应顺序（从左到右、从上到下）：
1. `(1,1)` `prologue_01_tunnel`（球员通道背影）
2. `(1,2)` `prologue_02_last_kick`（雨中最后一脚射门）
3. `(1,3)` `prologue_03_farewell_phone`（更衣室告别电话）
4. `(2,1)` `prologue_04_hometown_club`（回到家乡草根球场）
5. `(2,2)` `prologue_05_retired_ending`（夕阳阳台退役结局）
6. `(2,3)` `fx_prologue_last_dance`（林锋最后一舞漫画大特写）

```text
A clean 3-column by 2-row grid sheet of 6 distinct vintage football story illustration panels, separated by thick solid dark charcoal (#111815) gutters of even width, full-bleed inside each panel (no cream border around panels), strictly NO text, NO letters, NO numbers, NO watermarks.

UNIFIED ART STYLE (PITCH PRINT):
1970s European matchday programme graphic novel illustration style. Bold hand-inked black outlines, flat cel-shaded colors with subtle vintage halftone print grain and warm newsprint paper undertones. Muted retro palette: deep pitch green (#1A4D38), warm cream (#F3EFE6), vermilion red (#C83E2B), antique brass gold (#D8A842), slate navy (#243B53). Strictly NO 3D rendering, NO photorealism, NO cinematic lens flares, NO neon glow.

6 PANELS (left to right, top to bottom):
Row 1, Col 1: Veteran footballer walking from behind down a dark concrete stadium tunnel toward the bright warm amber glow of the green pitch ahead, dramatic silhouetted shoulders, nostalgic comic ink mood.
Row 1, Col 2: Dramatic close-up of a classic black leather football boot striking a stitched vintage football cleanly in the rain, bold comic impact starburst and flying turf and water droplets.
Row 1, Col 3: Quiet wooden vintage locker room after the final whistle — a folded red jersey and gold captain armband resting on a wooden bench beside an old rotary desk phone, warm evening lamp light.
Row 2, Col 1: Misty golden dawn over a grassroots community football pitch with small wooden stands — young players training in the distance while a manager in a dark trench coat watches from the touchline in silhouette.
Row 2, Col 2: Peaceful warm sunset view from a cozy balcony — a retired older footballer seen from behind sitting beside a wooden table with a vintage leather ball and mug of tea, overlooking a neighborhood green pitch.
Row 2, Col 3: Heroic dynamic action close-up of a veteran red-jersey captain wearing a gold armband unleashing a soaring volley strike, explosive retro comic halftone sunburst rays in vermilion red and antique gold behind him.
```

---

## 图 2：`cutin_sheet.png`（1 列 × 3 行宽幅三连条 · 建议比例 `4:3`）

对应顺序（从上到下）：
1. 第 1 行：`fx_skill_cutin_att`（进攻主动技切入条）
2. 第 2 行：`fx_skill_cutin_def`（防守主动技切入条）
3. 第 3 行：`fx_skill_cutin_ult`（终极主动技切入条）

```text
A clean 1-column by 3-row vertical stack of 3 ultra-wide horizontal comic action cut-in banners (each banner about 2.4:1 wide), separated by thick solid dark charcoal (#111815) horizontal gutters, full-bleed inside each banner, strictly NO text, NO letters, NO numbers, NO watermarks.

UNIFIED ART STYLE (PITCH PRINT):
Bold 1970s Japanese/European sports manga and retro print-poster motion background strips. Crisp hand-inked black speed lines, diagonal graphic slashes, Ben-Day halftone dots, warm vintage paper grain. Strictly NO 3D rendering, NO photorealistic sparks, NO sci-fi neon plasma.

3 WIDE BANNERS (top to bottom):
Row 1 (Attack Skill Cut-In): Explosive diagonal speed-line slash sweeping left-to-right in vermilion red (#C83E2B), warm amber gold (#D8A842), and cream white (#F3EFE6) over a deep charcoal-green ink backdrop, dynamic comic impact streak.
Row 2 (Defense Skill Cut-In): Crisp geometric interlocking comic shield chevrons and diagonal halftone speed lines in deep emerald pitch green (#1A4D38), slate teal (#2A6F68), and warm cream ink highlights over dark forest charcoal.
Row 3 (Ultimate Skill Cut-In): Grand sweeping golden sunburst speed lines and bold curved ink swoosh bands in antique brass gold (#D8A842), warm cream (#F3EFE6), and deep vermilion accents over rich dark ink charcoal.
```

---

## 图 3：`reward_sheet.png`（1 列 × 2 行宽幅双横幅 · 建议比例 `4:3`）

对应顺序（从上到下）：
1. 第 1 行：`reward_win`（赛后胜利横幅背景）
2. 第 2 行：`reward_draw`（赛后平局横幅背景）

```text
A clean 1-column by 2-row vertical stack of 2 wide horizontal vintage football scene banners (each about 2.2:1 wide), separated by a thick solid dark charcoal (#111815) horizontal gutter, full-bleed inside each banner, strictly NO text, NO letters, NO numbers, NO watermarks.

UNIFIED ART STYLE (PITCH PRINT):
1970s European matchday programme comic-book illustration style. Bold hand-inked black outlines, flat cel-shaded colors, subtle vintage halftone print grain and warm newsprint tones. Muted retro palette: deep pitch green (#1A4D38), warm cream (#F3EFE6), vermilion red (#C83E2B), antique brass gold (#D8A842), slate navy (#243B53). Strictly NO 3D rendering, NO photorealism, NO lens flares.

2 WIDE BANNERS (top to bottom):
Row 1 (Match Victory): Jubilant red-jersey football players celebrating with arms raised on the green pitch under warm golden stadium floodlights while crowd scarves wave in the vintage terrace stands, festive paper confetti dots.
Row 2 (Match Draw): Atmospheric post-match dusk over an empty quiet green pitch seen from the touchline wooden dugout — a tactical clipboard, whistle, and football resting on the bench under cool slate-green twilight sky.
```

---

## 图 4：`pack_burst_fx.png`（单张方形爆发底效 · 建议比例 `1:1`）

对应：`pack_burst_fx.webp`（开包爆发光效，纯黑底用于叠加混合）

```text
A single centered symmetrical retro comic-book starburst explosion graphic isolated on a pure solid black (#000000) background (for additive screen blending), square 1:1 aspect ratio, strictly NO text, NO letters, NO numbers, NO watermarks.

DESIGN & STYLE (PITCH PRINT):
Vintage 1970s print-poster radial halftone burst: crisp bold hand-inked rays radiating from the center in warm cream (#F3EFE6), antique brass gold (#D8A842), and vermilion orange (#C83E2B) accents, surrounded by stylized comic speed-line spikes and graphic halftone dots fading cleanly to pure black at all four edges. Flat graphic ink print aesthetic, strictly NO 3D glow orbs, NO photorealistic purple/pink magic nebula particles.
```
