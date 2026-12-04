# 《再开一局》DLC 1《杯赛与洲际王朝》美术资源 AI 生图 Prompt 统一规范

> **对应设计文档**：`docs/DLC1_CUPS_AND_CONTINENTAL_DESIGN.md`
> **视觉圣经版本**：`PITCH PRINT v1.0`（法比清线 *ligne claire* × 欧洲复古体育画报 Risograph 孔版印刷）
> **交付总量**：共 **25 张**（P0 核心必出 17 张 + P1 氛围与圣物 8 张）；不重复生产仓库内已存在的 `trophy_cup_fa.webp` / `trophy_cup_league.webp` / `trophy_cup_continental.webp` / `trophy_cup_super.webp`。

---

## 0. 全局视觉锚点与统一生图规范

### 0.1 仓库参考图挂载建议（Image-to-Image / Style Reference）

在 Midjourney (`--sref`)、Flux / ComfyUI 或 Gemini Imagen 生成时，按品类挂载以下既有成品作为风格锚点，可显著收敛线宽与上色质感：

| 本次品类 | 推荐挂载参考图 | 锚定要素 |
| :--- | :--- | :--- |
| 赛事徽标（6 枚）& Boss 词条徽章（9 枚） | `apps/steam/assets/art/traits/` 任意 2 张 + `docs/POSTMATCH_MEDALS_32_ART_PROMPTS.md` 成品 | 硬朗 `#111412` 描边粗细、平涂珐琅金属质感、零文字图标化 |
| 洲际奖杯（2 座） | `apps/steam/assets/art/trophy_cup_continental.webp` | 金属哑光高光切面、暗底底座比例、手绘印刷网点 |
| 神话圣物（6 枚） | `apps/steam/assets/art/relics/relic_board_expand.webp` | 粗 `#F4EFE4` 报刊奶白模切白边 + 外圈 `#111412` 细黑线、居中贴纸构图 |
| 标题海报（1 张） | `apps/steam/assets/art/bg_title_08_dynasty.webp` | 欧洲复古足球海报版画构图、UI 留白区、暖金/深绿对比 |
| 洲际夜景大球场（1 张） | `apps/steam/assets/art/stadium_bowl_t1.webp` | 严格 90° 正俯视、草皮白线精确坐标槽位（`28.5%–71.5%` × `19.5%–82.0%`） |

### 0.2 固定色板（PITCH PRINT v1.0 Palette）

| 色名 | Hex | 主要用途 |
| :--- | :--- | :--- |
| Pitch Deep | `#0A1A14` | 夜景草皮深色条纹、深底衬色 |
| Pitch Mid | `#112920` | 球场绿底、协会杯辅助底色 |
| Newsprint Cream | `#F4EFE4` | 圣物模切贴纸外白边、复古高光 |
| Hard Ink | `#111412` | 全品类统一主轮廓黑线、硬阴影 |
| Stadium Red / Vermilion | `#E03A2E` | 足协杯、Boss 警示边、狂热火焰与红丝带 |
| Matte Brass / Trophy Gold | `#D8A842` / `#E5B84B` | 冠军杯、超级杯、奖杯与三冠王高光 |
| Antique Bronze | `#B47B1B` | 联盟杯金属、古老齿轮与铜墙质感 |
| Brushed Silver | `#CBD5E1` | 足协杯银饰、协会杯与铁桶锁链 |
| Pitch Lime | `#C8F230` | 协会杯主点缀、桑巴流光、定位球战术弧线 |
| Vintage Cobalt | `#2B6BE6` / `#2563EB` | 联赛杯、冠军杯夜空蓝、铁桶底盾 |
| Royal Violet | `#7C3AED` | 超级杯、银河板凳深度高阶徽章 |

### 0.3 全局通用英文词缀与负向词

- **徽标 / 徽章通用前缀（Enamel Emblem Prefix）**：
  ```text
  PITCH PRINT v1.0 style, Franco-Belgian ligne claire and vintage European sports editorial Risograph print, bold crisp #111412 black ink outlines, flat 2-tone cel shading, subtle retro Ben-Day halftone dot texture, enamel badge illustration, clean iconic silhouette, centered symmetrical composition
  ```
- **圣物模切贴纸通用前缀（Die-Cut Sticker Prefix）**：
  ```text
  PITCH PRINT v1.0 style, Franco-Belgian ligne claire comic illustration, vintage European football editorial print, die-cut vinyl sticker with thick uniform newsprint cream #F4EFE4 outer border and thin #111412 outer hairline, bold crisp #111412 ink outlines, flat 2-tone cel shading, subtle halftone print grain, centered with 12% margin, isolated on solid flat dark charcoal #181818 background
  ```
- **全局负向词（Global Negative Prompt — 所有 25 张强制附加）**：
  ```text
  text, letters, words, numbers, digits, typography, watermark, signature, logo text, labels, 3D render, CGI, glossy plastic, mobile game bevel, neon cyberpunk, sci-fi glow, photorealistic, photo, blurry, messy sketch, white #FFFFFF background, drop shadow outside border, cropped edges
  ```

> **抠图隔离底色规范**：
> - **拼图批量出图（Sprite Sheet）**：统一使用纯品红 `#FF00FF` 平涂背景（无网格线、无分隔框），与 `POSTMATCH_MEDALS_32_ART_PROMPTS.md` 自动化切图脚本完全一致。
> - **单张圣物 / 奖杯精修出图**：使用深炭灰 `#181818` 平涂背景（避免 `#F4EFE4` 奶白模切边与浅底粘连），与 `POSTMATCH_ART_PROMPTS.md` 一致。

---

## 1. P0 — 6 枚赛事官方徽标（`apps/steam/assets/art/cups/logo_cup_*.webp`）

- **成品规格**：`256×256` 透明底 WebP（建议 `512×512` 生成后缩放）。
- **省时拼图方案（可选）**：可将下方 6 枚按 `3×2` 网格、横版 `1536×1024`、纯品红 `#FF00FF` 底一次性出图，再用切图脚本按 3 列 × 2 行裁切并去品红底；若追求主视觉精致度，推荐直接逐张单出。

### 1.1 `logo_cup_fa.webp` — 国内足协杯
- **路径**：`apps/steam/assets/art/cups/logo_cup_fa.webp`
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire and vintage European sports editorial Risograph print, bold crisp #111412 black ink outlines, flat 2-tone cel shading, subtle halftone texture. A heritage domestic football cup official crest emblem: classic pointed heraldic shield in deep stadium red #E03A2E with brushed silver #CBD5E1 trim, centered antique two-handled silver challenge cup silhouette framed by symmetrical matte brass #D8A842 oak and laurel branches, small three-point heritage crown at top. Clean iconic vector-like balance, zero text or letters, centered with 12% margin on solid flat #FF00FF pure magenta background.
```

### 1.2 `logo_cup_league.webp` — 国内联赛杯（商业杯）
- **路径**：`apps/steam/assets/art/cups/logo_cup_league.webp`
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire and vintage European sports editorial Risograph print, bold crisp #111412 black ink outlines, flat 2-tone cel shading, subtle halftone texture. A crisp modern-retro domestic league cup official emblem: bold geometric pentagon shield in vintage cobalt #2B6BE6 and deep ink #111412, featuring a sleek three-handled brushed silver #CBD5E1 chalice flanked by sharp diagonal stadium red #E03A2E speed chevrons and a single newsprint cream #F4EFE4 star above. High readability at small icon size, zero text or numbers, centered with 12% margin on solid flat #FF00FF pure magenta background.
```

### 1.3 `logo_cup_ucl.webp` — 洲际冠军杯（欧冠级）
- **路径**：`apps/steam/assets/art/cups/logo_cup_ucl.webp`
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire and vintage European sports editorial Risograph print, bold crisp #111412 black ink outlines, flat 2-tone cel shading, subtle halftone texture. A prestigious top-tier continental champions cup official crest: circular midnight-indigo #0E1B3A and vintage cobalt #2563EB medallion rimmed in matte trophy gold #E5B84B, centerpiece stylized football formed by interlocking five-pointed newsprint cream #F4EFE4 and gold stars, encircled by triumphant golden laurel wreath arcs. Regal European night aura without neon glow, zero text or letters, centered with 12% margin on solid flat #FF00FF pure magenta background.
```

### 1.4 `logo_cup_uel.webp` — 洲际联盟杯（欧联级）
- **路径**：`apps/steam/assets/art/cups/logo_cup_uel.webp`
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire and vintage European sports editorial Risograph print, bold crisp #111412 black ink outlines, flat 2-tone cel shading, subtle halftone texture. A fierce second-tier continental cup official crest: tall beveled shield in burnt vermilion #E03A2E and deep ink #111412 with antique bronze #B47B1B and matte gold #D8A842 border, centered stylized fluted handleless silver-bronze chalice rising from radiating geometric sun-ray stripes. Bold dynamic sports editorial emblem, zero text or numbers, centered with 12% margin on solid flat #FF00FF pure magenta background.
```

### 1.5 `logo_cup_uecl.webp` — 洲际协会杯（欧协联级）
- **路径**：`apps/steam/assets/art/cups/logo_cup_uecl.webp`
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire and vintage European sports editorial Risograph print, bold crisp #111412 black ink outlines, flat 2-tone cel shading, subtle halftone texture. A fresh third-tier continental conference cup official crest: crisp hexagonal shield in deep pitch green #0A1A14 with bold pitch lime #C8F230 inner rim, centerpiece sleek brushed silver #CBD5E1 architectural trophy embraced by twin curving pitch-lime ribbon wings forming an upward arc. Sharp modern-vintage print aesthetic, zero text or letters, centered with 12% margin on solid flat #FF00FF pure magenta background.
```

### 1.6 `logo_cup_super.webp` — 洲际超级杯
- **路径**：`apps/steam/assets/art/cups/logo_cup_super.webp`
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire and vintage European sports editorial Risograph print, bold crisp #111412 black ink outlines, flat 2-tone cel shading, subtle halftone texture. An elite continental super cup official emblem: ornate diamond-lozenge crest in royal violet #7C3AED and matte brass gold #E5B84B, featuring twin crossed championship banners in vintage cobalt #2B6BE6 and vermilion #E03A2E behind a single radiant golden eight-pointed star and miniature crown crest. Celebratory apex-match feel, zero text or letters, centered with 12% margin on solid flat #FF00FF pure magenta background.
```

---

## 2. P0 — 9 枚洲际 Boss 词条徽章（`apps/steam/assets/art/cups/boss_*.webp`）

- **成品规格**：`256×256`（运行时缩放至 `128×128` 清晰显示）透明底 WebP。
- **统一视觉识别**：全部采用**重框珐琅警示徽章**造型（外圈统一厚 `#111412` 墨线 + 细 `#E03A2E` 或 `#D8A842` 警示内框），在赛前豪门卡片与比赛日标题栏中一眼可辨“敌方 Boss 特质”。
- **省时拼图方案（推荐）**：可将 9 枚排成 **`3×3` 正方形网格（`1536×1536`）**、纯品红 `#FF00FF` 底一次性生成，保证 9 枚外框尺寸与线条粗细 100% 统一；下方先给出整版 `3×3` 拼图总 Prompt，再附 9 枚独立精修 Prompt。

### 2.0 批量 `3×3` 拼图总 Prompt（一次出齐 9 枚）
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire vintage European sports enamel warning badges, bold crisp #111412 black ink outlines, flat 2-tone cel shading, subtle Ben-Day halftone print grain. A clean 3x3 grid sprite sheet of 9 distinct football boss trait hexagonal enamel badges with uniform size and equal spacing, NO grid lines, NO borders between cells, isolated on solid flat #FF00FF pure magenta background. Every badge shares a thick #111412 ink outline and crimson #E03A2E inner warning rim, strictly ZERO text, ZERO letters, ZERO numbers:
Row 1 Left: jagged snow-capped alpine mountain peak with swirling thin-air wind gusts in cobalt #2B6BE6 and cream #F4EFE4.
Row 1 Center: heavy riveted iron padlock wrapped in interlocking steel chains #CBD5E1 over deep cobalt #2563EB shield.
Row 1 Right: twin jagged vermilion #E03A2E lightning bolts striking a pitch-lime #C8F230 shockwave ring.
Row 2 Left: classic vintage brass #D8A842 referee stopwatch with a glowing red #E03A2E wedge on the final slice and motion ticks, NO digits on dial.
Row 2 Center: golden #E5B84B classic football trailing flamboyant curving pitch-lime #C8F230 and cobalt #2B6BE6 samba ribbons.
Row 2 Right: crisp corner flag and brass drafting compass with dashed pitch-lime #C8F230 parabolic arc targeting a crosshair over pitch green #112920.
Row 3 Left: roaring stadium cauldron bowl erupting with stylized vermilion #E03A2E and gold #E5B84B flame tongues and soundwave arcs.
Row 3 Center: constellation of five gleaming matte-gold #E5B84B stars orbiting a royal violet #7C3AED velvet crest.
Row 3 Right: red-and-black striped fortress battlement wall behind outstretched vintage leather goalkeeper gloves in cream #F4EFE4 and brass #D8A842.
```

### 2.1–2.9 单张精修 Prompt（按需补绘/重绘单枚）

#### 2.1 `boss_altitude.webp` — 高原魔鬼主场
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire enamel warning badge, bold crisp #111412 outlines, flat 2-tone cel shading, halftone grain. Hexagonal badge with #111412 rim and #E03A2E warning trim: jagged steep alpine mountain peaks in slate-cobalt #2563EB with newsprint cream #F4EFE4 snow caps, dramatic swirling icy wind currents representing thin high-altitude air. Zero text or numbers, centered with 12% margin on solid #FF00FF pure magenta background.
```

#### 2.2 `boss_catenaccio.webp` — 链式铁桶阵
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire enamel warning badge, bold crisp #111412 outlines, flat 2-tone cel shading, halftone grain. Hexagonal badge with #111412 rim and #E03A2E warning trim: heavy riveted iron padlock in brushed silver #CBD5E1 tightly wrapped in thick interlocking steel chains over a deep vintage cobalt #2563EB fortress backdrop. Impenetrable defense motif, zero text or numbers, centered with 12% margin on solid #FF00FF pure magenta background.
```

#### 2.3 `boss_heavy_metal.webp` — 重金属高压
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire enamel warning badge, bold crisp #111412 outlines, flat 2-tone cel shading, halftone grain. Hexagonal badge with #111412 rim and #E03A2E warning trim: twin jagged vermilion #E03A2E and matte gold #E5B84B lightning bolts slamming downward into a pulsing pitch-lime #C8F230 acoustic shockwave ring on deep #0A1A14 background. Relentless gegenpress energy, zero text or numbers, centered with 12% margin on solid #FF00FF pure magenta background.
```

#### 2.4 `boss_fergie_heritage.webp` — 90+5' 玄学遗产
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire enamel warning badge, bold crisp #111412 outlines, flat 2-tone cel shading, halftone grain. Hexagonal badge with #111412 rim and #E03A2E warning trim: classic vintage matte brass #D8A842 referee mechanical stopwatch with plain tick marks ONLY (strictly NO digits or numbers), a dramatic crimson #E03A2E danger wedge painted on the final upper-right slice with bold ink motion lines. Stoppage-time dread motif, zero text, centered with 12% margin on solid #FF00FF pure magenta background.
```

#### 2.5 `boss_joga_bonito.webp` — 桑巴魔术师
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire enamel warning badge, bold crisp #111412 outlines, flat 2-tone cel shading, halftone grain. Hexagonal badge with #111412 rim and #D8A842 gold trim: classic paneled trophy-gold #E5B84B football spinning at center, trailed by flamboyant dynamic ribbons in pitch lime #C8F230, vintage cobalt #2B6BE6, and newsprint cream #F4EFE4 sparkles. Dazzling technical flair, zero text or numbers, centered with 12% margin on solid #FF00FF pure magenta background.
```

#### 2.6 `boss_setpiece_lab.webp` — 定位球工厂
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire enamel warning badge, bold crisp #111412 outlines, flat 2-tone cel shading, halftone grain. Hexagonal badge with #111412 rim and #E03A2E warning trim: angled red corner flag #E03A2E and vintage brass drafting compass #D8A842 over dark pitch green #112920, tracing a crisp dashed pitch-lime #C8F230 parabolic flight arc into a clean crosshair bullseye. Surgical set-piece precision, zero text or numbers, centered with 12% margin on solid #FF00FF pure magenta background.
```

#### 2.7 `boss_cauldron.webp` — 魔鬼狂热主场
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire enamel warning badge, bold crisp #111412 outlines, flat 2-tone cel shading, halftone grain. Hexagonal badge with #111412 rim and #E03A2E warning trim: stylized stepped stadium bowl silhouette erupting like a fiery cauldron with bold vermilion #E03A2E and brass-gold #E5B84B flame tongues and echoing cream #F4EFE4 crowd soundwave arcs. Hostile away atmosphere, zero text or numbers, centered with 12% margin on solid #FF00FF pure magenta background.
```

#### 2.8 `boss_galacticos_bench.webp` — 银河板凳深度
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire enamel warning badge, bold crisp #111412 outlines, flat 2-tone cel shading, halftone grain. Hexagonal badge with #111412 rim and matte gold #E5B84B trim: royal violet #7C3AED velvet inner field featuring a triumphant constellation of five gleaming matte-gold #E5B84B five-pointed stars arranged in an ascending diagonal arc with crisp cream #F4EFE4 star glints. Elite squad depth motif, zero text or numbers, centered with 12% margin on solid #FF00FF pure magenta background.
```

#### 2.9 `boss_san_siro_wall.webp` — 圣西罗铜墙
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire enamel warning badge, bold crisp #111412 outlines, flat 2-tone cel shading, halftone grain. Hexagonal badge with #111412 rim and #E03A2E warning trim: towering stone fortress battlement wall painted with vertical vermilion #E03A2E and hard ink #111412 stripes, fronted by a pair of bold outstretched vintage cream #F4EFE4 and brass #D8A842 goalkeeper gloves blocking a shot. Fortress mentality motif, zero text or numbers, centered with 12% margin on solid #FF00FF pure magenta background.
```

---

## 3. P0 — 2 座新增洲际奖杯（`apps/steam/assets/art/trophy_cup_*.webp`）

- **成品规格**：`512×512` 透明底 WebP（与仓库现有 `trophy_cup_continental.webp` 尺寸、俯仰视角和陈列室底座高度严格对齐）。
- **隔离背景**：使用纯炭灰 `#181818`（避免银色/浅金高光与白底混淆，便于精准抠图）。

### 3.1 `trophy_cup_uel.webp` — 洲际联盟杯奖杯
- **路径**：`apps/steam/assets/art/trophy_cup_uel.webp`
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire and vintage European sports editorial Risograph print, bold crisp #111412 black ink outlines, flat 2-tone cel shading, subtle retro Ben-Day halftone print grain. A prestigious second-tier continental football trophy, front straight-on museum elevation: heavy sculptural handleless fluted chalice crafted from brushed silver #CBD5E1 with antique bronze #B47B1B and matte gold #D8A842 geometric band reliefs, rising gracefully from a solid dark slate-and-vermilion #E03A2E stepped octagonal plinth. Crisp cel-shaded metallic specular strips, zero text or engraving letters, centered with 12% margin on solid flat dark charcoal #181818 background.
```

### 3.2 `trophy_cup_uecl.webp` — 洲际协会杯奖杯
- **路径**：`apps/steam/assets/art/trophy_cup_uecl.webp`
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire and vintage European sports editorial Risograph print, bold crisp #111412 black ink outlines, flat 2-tone cel shading, subtle retro Ben-Day halftone print grain. A distinctive third-tier continental conference football trophy, front straight-on museum elevation: modern-architectural brushed silver #CBD5E1 trophy built from graceful curving vertical hexagonal ribs that twist upward around an inner pitch-lime #C8F230 and matte brass #D8A842 fluted core, anchored on a deep pitch-green #0A1A14 and ink #111412 circular stepped base. Clean geometric silhouette distinct from traditional handled cups, zero text or numbers, centered with 12% margin on solid flat dark charcoal #181818 background.
```

---

## 4. P1 — 6 枚杯赛/洲际神话圣物（`apps/steam/assets/art/relics/relic_cup_*.webp`）

- **成品规格**：`512×512` 透明底 WebP，严格沿用 `docs/POSTMATCH_ART_PROMPTS.md` 与 `relic_board_expand.webp` 的**模切奶白边贴纸**规范：
  - 外圈厚且均匀的 `#F4EFE4`（Newsprint Cream）模切白边 + 最外层 `#111412` 极细黑线。
  - 背景统一平涂深炭灰 `#181818`，四周保留 `12%` 安全边距。

### 4.1 `relic_cup_big_game.webp` — 大场面先生
- **路径**：`apps/steam/assets/art/relics/relic_cup_big_game.webp`
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire comic illustration, vintage European football editorial print, die-cut vinyl sticker with thick uniform newsprint cream #F4EFE4 outer border and thin #111412 outer hairline, bold crisp #111412 ink outlines, flat 2-tone cel shading, subtle halftone print grain. Iconic football relic object: a vintage matte brass #D8A842 stadium floodlight lamp casting a warm stylized cream beam across a folded stadium red #E03A2E captain armband pinned with a gleaming golden #E5B84B five-pointed star. Zero text or letters, centered with 12% margin on solid flat dark charcoal #181818 background.
```

### 4.2 `relic_cup_penalty_king.webp` — 十二码大师
- **路径**：`apps/steam/assets/art/relics/relic_cup_penalty_king.webp`
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire comic illustration, vintage European football editorial print, die-cut vinyl sticker with thick uniform newsprint cream #F4EFE4 outer border and thin #111412 outer hairline, bold crisp #111412 ink outlines, flat 2-tone cel shading, subtle halftone print grain. Iconic football relic object: a classic stitched leather football resting on a bright newsprint cream #F4EFE4 chalked penalty spot over a patch of deep pitch green #112920, framed by a precision matte-gold #E5B84B crosshair reticle and subtle pitch-lime #C8F230 top-corner trajectory arrow. Zero text or numbers, centered with 12% margin on solid flat dark charcoal #181818 background.
```

### 4.3 `relic_cup_double_engine.webp` — 双线铁军
- **路径**：`apps/steam/assets/art/relics/relic_cup_double_engine.webp`
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire comic illustration, vintage European football editorial print, die-cut vinyl sticker with thick uniform newsprint cream #F4EFE4 outer border and thin #111412 outer hairline, bold crisp #111412 ink outlines, flat 2-tone cel shading, subtle halftone print grain. Iconic football relic object: twin interlocking antique brass #D8A842 and bronze #B47B1B clockwork endurance gears threaded with a taut dynamic vermilion #E03A2E and pitch-lime #C8F230 figure-eight ribbon, radiating subtle vintage mechanical motion ticks. Symbol of relentless multi-front stamina, zero text or numbers, centered with 12% margin on solid flat dark charcoal #181818 background.
```

### 4.4 `relic_cup_giant_slayer.webp` — 屠龙战靴
- **路径**：`apps/steam/assets/art/relics/relic_cup_giant_slayer.webp`
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire comic illustration, vintage European football editorial print, die-cut vinyl sticker with thick uniform newsprint cream #F4EFE4 outer border and thin #111412 outer hairline, bold crisp #111412 ink outlines, flat 2-tone cel shading, subtle halftone print grain. Iconic football relic object: a battle-scarred vintage dark-leather football boot with gleaming matte-gold #E5B84B metallic studs and stadium red #E03A2E laces, mid-strike shattering an oversized brushed-silver #CBD5E1 iron crown into crisp comic shards. Underdog cup-upset triumph, zero text or letters, centered with 12% margin on solid flat dark charcoal #181818 background.
```

### 4.5 `relic_cup_away_fortress.webp` — 客场静默者
- **路径**：`apps/steam/assets/art/relics/relic_cup_away_fortress.webp`
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire comic illustration, vintage European football editorial print, die-cut vinyl sticker with thick uniform newsprint cream #F4EFE4 outer border and thin #111412 outer hairline, bold crisp #111412 ink outlines, flat 2-tone cel shading, subtle halftone print grain. Iconic football relic object: an ornate antique iron-and-brass #D8A842 fortress skeleton key crossed diagonally with a brushed-silver #CBD5E1 vintage referee whistle tied with a deep cobalt #2B6BE6 cord and crimson #E03A2E wax seal. Composure in hostile away stadiums, zero text or letters, centered with 12% margin on solid flat dark charcoal #181818 background.
```

### 4.6 `relic_cup_treble_banner.webp` — 三冠王旗帜
- **路径**：`apps/steam/assets/art/relics/relic_cup_treble_banner.webp`
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire comic illustration, vintage European football editorial print, die-cut vinyl sticker with thick uniform newsprint cream #F4EFE4 outer border and thin #111412 outer hairline, bold crisp #111412 ink outlines, flat 2-tone cel shading, subtle halftone print grain. Iconic football relic object: a ceremonial three-tailed velvet pennant banner in stadium red #E03A2E, royal violet #7C3AED, and vintage cobalt #2B6BE6 suspended from a matte-brass #E5B84B crossbar, adorned with three gleaming golden laurel rings and three braided gold tassels along the bottom tips. Supreme continental treble glory, zero text or numbers, centered with 12% margin on solid flat dark charcoal #181818 background.
```

---

## 5. P1 — 2 张场景与海报大图（`apps/steam/assets/art/`）

### 5.1 `bg_title_09_treble.webp` — 三冠王 / 洲际王朝标题海报
- **路径**：`apps/steam/assets/art/bg_title_09_treble.webp`
- **规格**：`16:9`（建议 `1920×1080` 或 `2560×1440` 生成，导出 WebP ≤ 450KB）
- **构图要点**：右侧/中右为主视觉焦点（三座奖杯剪影 + 欧冠夜场灯光柱 + 漫天彩带），**左侧 38% 区域保持低对比度深夜空与柔和灯光晕**，留给游戏主菜单标题与按钮叠加，无任何文字。
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire and vintage European sports editorial Risograph poster illustration, bold crisp #111412 ink linework, flat 2-tone cel shading, authentic halftone screen print grain and warm newsprint paper texture. Wide 16:9 celebratory title screen artwork for a continental treble football dynasty: on the right two-thirds, a grand floodlit European championship stadium at midnight, warm golden #E5B84B and newsprint cream #F4EFE4 floodlight beams slicing through a deep indigo #0E1B3A and pitch-deep #0A1A14 night sky; in the lower-right foreground, three iconic trophy silhouettes (league shield, domestic cup, grand continental cup) elevated on a ceremonial brass-and-cream dais showered by drifting vermilion #E03A2E, cobalt #2B6BE6, and gold #E5B84B ticker-tape confetti ribbons, silhouetted ecstatic crowd tiers cheering behind. The left 38% of the composition remains calm dark midnight sky and subtle geometric halftone shadow to provide clean negative space for UI overlays. Strictly NO text, NO letters, NO numbers, NO logos, NO neon cyberpunk glow.
```

### 5.2 `stadium_bowl_continental.webp` — 洲际决赛夜景大球场内场俯视图
- **路径**：`apps/steam/assets/art/stadium_bowl_continental.webp`
- **规格**：`21:9` 超宽屏（`2520×1080` 或 `2048×878`，与 `docs/STADIUM_ART_PROMPTS_21X9.md` 及 `stadium_bowl_t1.webp` 完全对齐）
- **硬性坐标锁死（务必检查）**：
  - 严格 `90°` 垂直正俯视（zero perspective tilt），草皮白线水平占画面 **`28.5%–71.5%`**（宽 `43%`），垂直占 **`19.5%–82.0%`**（高 `62.5%`），中圈圆心位于 **`(50.0%, 50.75%)`**。
  - 左右两侧 `0%–28.5%` 与 `71.5%–100%` 为原生绘制的双层看台顶棚、转播塔与夜场广场（不得镜像拉伸）。
  - 场上**零球员、零足球、零文字广告牌**。
```text
PITCH PRINT v1.0 style, Franco-Belgian ligne claire and vintage European sports editorial architectural illustration, crisp #111412 ink outlines, flat cel shading, subtle retro halftone grain. Ultra-wide 21:9 strict 90-degree flat top-down overhead architectural view (zero perspective distortion, orthographic map projection) of a prestigious European Continental Champions Final super-stadium at night.
EXACT PITCH GEOMETRY: A perfectly centered rectangular football pitch with crisp newsprint cream #F4EFE4 regulation white markings (touchlines, penalty boxes, six-yard boxes, penalty spots, center line, center circle) occupying EXACTLY 28.5% to 71.5% horizontally and 19.5% to 82.0% vertically, with the center circle centered at (50.0%, 50.75%). Rich alternating vertical mowed turf stripes in deep night-lit pitch green #0A1A14 and #112920.
STADIUM & NIGHT ATMOSPHERE: Surrounding the pitch seamlessly across the entire 21:9 frame (native architecture filling 0%-28.5% left and 71.5%-100% right without mirroring) are massive multi-tiered enclosed curved grandstands packed with stylized miniature spectator dot-patterns in vintage cobalt #2563EB, vermilion #E03A2E, and cream #F4EFE4, topped by sleek cantilevered metallic roof canopies, four towering corner floodlight pylons casting soft warm matte-gold #E5B84B and cream illumination cones onto the pitch, ceremonial blue-and-gold #D8A842 perimeter boards (pure geometric star/stripe motifs, NO text), and midnight-indigo outer stadium concourses with warm streetlamp pools.
Strictly ZERO players, ZERO balls, ZERO text, ZERO letters, ZERO numbers, NO photorealism, NO cyberpunk neon glow.
```

---

## 6. 交付路径、规格与 QA 验收清单（共 25 张）

| 序号 | 优先级 | 文件路径（相对 `apps/steam/assets/art/`） | 推荐生成比例/尺寸 | 成品目标规格 | 背景隔离色 |
| :---: | :---: | :--- | :---: | :---: | :---: |
| 1 | P0 | `cups/logo_cup_fa.webp` | `1:1` (`512×512`) | `256×256` 透明 WebP | `#FF00FF` |
| 2 | P0 | `cups/logo_cup_league.webp` | `1:1` (`512×512`) | `256×256` 透明 WebP | `#FF00FF` |
| 3 | P0 | `cups/logo_cup_ucl.webp` | `1:1` (`512×512`) | `256×256` 透明 WebP | `#FF00FF` |
| 4 | P0 | `cups/logo_cup_uel.webp` | `1:1` (`512×512`) | `256×256` 透明 WebP | `#FF00FF` |
| 5 | P0 | `cups/logo_cup_uecl.webp` | `1:1` (`512×512`) | `256×256` 透明 WebP | `#FF00FF` |
| 6 | P0 | `cups/logo_cup_super.webp` | `1:1` (`512×512`) | `256×256` 透明 WebP | `#FF00FF` |
| 7 | P0 | `cups/boss_altitude.webp` | `1:1` 或 `3×3` 拼图 | `256×256` 透明 WebP | `#FF00FF` |
| 8 | P0 | `cups/boss_catenaccio.webp` | `1:1` 或 `3×3` 拼图 | `256×256` 透明 WebP | `#FF00FF` |
| 9 | P0 | `cups/boss_heavy_metal.webp` | `1:1` 或 `3×3` 拼图 | `256×256` 透明 WebP | `#FF00FF` |
| 10 | P0 | `cups/boss_fergie_heritage.webp` | `1:1` 或 `3×3` 拼图 | `256×256` 透明 WebP | `#FF00FF` |
| 11 | P0 | `cups/boss_joga_bonito.webp` | `1:1` 或 `3×3` 拼图 | `256×256` 透明 WebP | `#FF00FF` |
| 12 | P0 | `cups/boss_setpiece_lab.webp` | `1:1` 或 `3×3` 拼图 | `256×256` 透明 WebP | `#FF00FF` |
| 13 | P0 | `cups/boss_cauldron.webp` | `1:1` 或 `3×3` 拼图 | `256×256` 透明 WebP | `#FF00FF` |
| 14 | P0 | `cups/boss_galacticos_bench.webp` | `1:1` 或 `3×3` 拼图 | `256×256` 透明 WebP | `#FF00FF` |
| 15 | P0 | `cups/boss_san_siro_wall.webp` | `1:1` 或 `3×3` 拼图 | `256×256` 透明 WebP | `#FF00FF` |
| 16 | P0 | `trophy_cup_uel.webp` | `1:1` (`1024×1024`) | `512×512` 透明 WebP | `#181818` |
| 17 | P0 | `trophy_cup_uecl.webp` | `1:1` (`1024×1024`) | `512×512` 透明 WebP | `#181818` |
| 18 | P1 | `relics/relic_cup_big_game.webp` | `1:1` (`1024×1024`) | `512×512` 透明 WebP | `#181818` |
| 19 | P1 | `relics/relic_cup_penalty_king.webp` | `1:1` (`1024×1024`) | `512×512` 透明 WebP | `#181818` |
| 20 | P1 | `relics/relic_cup_double_engine.webp` | `1:1` (`1024×1024`) | `512×512` 透明 WebP | `#181818` |
| 21 | P1 | `relics/relic_cup_giant_slayer.webp` | `1:1` (`1024×1024`) | `512×512` 透明 WebP | `#181818` |
| 22 | P1 | `relics/relic_cup_away_fortress.webp` | `1:1` (`1024×1024`) | `512×512` 透明 WebP | `#181818` |
| 23 | P1 | `relics/relic_cup_treble_banner.webp` | `1:1` (`1024×1024`) | `512×512` 透明 WebP | `#181818` |
| 24 | P1 | `bg_title_09_treble.webp` | `16:9` (`1920×1080`) | `1920×1080` WebP | 满版无透明 |
| 25 | P1 | `stadium_bowl_continental.webp` | `21:9` (`2520×1080`) | `2520×1080` WebP | 满版无透明 |

### 入库前 5 项 QA 验收红线

1. **零文字/数字检查**：尤其重点复查 `boss_fergie_heritage.webp`（秒表表盘严禁出现阿拉伯数字）、6 枚赛事徽标与 `stadium_bowl_continental.webp` 场边挡板，发现乱码字符一律重绘或局部修补。
2. **抠图边缘检查**：`#FF00FF` 品红去底后不得残留品红溢色（建议做 1px 色彩去溢/收缩羽化）；6 枚圣物外圈必须完整保留 `#F4EFE4` 奶白模切边与 `#111412` 细黑线，不可把奶白边误抠。
3. **小尺寸清晰度测试**：将 6 枚赛事徽标与 9 枚 Boss 词条徽章缩放到 `32×32` 预览，确认核心轮廓与主色仍能一眼区分。
4. **球场槽位叠图校验**：将 `stadium_bowl_continental.webp` 与现有 `stadium_bowl_t1.webp` 在图层工具中 50% 透明度叠加，验证禁区、边线与中圈完全重合（偏差 ≤ 1%），防止比赛日 2D 球员跑出边线。
5. **WebP 压缩入库**：全部入库至对应路径后，在项目根目录执行 `npm run art:optimize`（或既定 WebP 压缩管线）统一检查单图体积与命名一致性。
