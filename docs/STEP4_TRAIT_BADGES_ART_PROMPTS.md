# 《再开一局》Step 4 特质金银标 & 隐藏徽章出图提示词手册

> 对应设计文档：[STEP4_PLAYER_DIFFERENTIATION_AND_SYNERGY.md](./STEP4_PLAYER_DIFFERENTIATION_AND_SYNERGY.md)  
> 风格完全对齐 [TACTICAL_BOOKSHELF_ART_PROMPTS.md](./TACTICAL_BOOKSHELF_ART_PROMPTS.md) 的 **PITCH PRINT v1.0 透明贴纸规范**（纯黑 `#080808` 底 + 奶白外描边/粗墨线，交付到 `raw_sheets/` 后由切图脚本自动裁切抠底为 `128×128` WebP）。

---

## 一、为什么采用「底座 + 图标分离」的 6 张拼图方案？

- **痛点规避**：如果把 24 个特质分别出「24 个银标 + 24 个金标」，AI 很难保证同一个特质在金/银两张图里的剪影完全一致，玩家升级银→金时会脸盲。
- **最优解法**：
  1. 出 **1 张通用底座拼图**（`3×1`：银标六边形底座 / 金标+双层月桂星芒底座 / 隐藏觉醒黑金朱红底座）；
  2. 出 **3 张常规特质核心徽章拼图**（`4×2` × 3 = 24 格，**暖象牙白 `#F4EFE4` + 粗墨线 `#111412` + 极简单色点缀**，纯图形无外框，程序叠在银底座上就是银标，叠在金底座上+微调金染就是金标+）；
  3. 出 **2 张隐藏性格特质徽章拼图**（`4×2` × 2 = 13 格 + 3 空格）。
- **总出图量仅 6 张**，一次性覆盖全游戏 **61 种徽章形态**（24 银 + 24 金 + 13 隐藏），且在 2D 球场 `24×24px` 缩略图下辨识度最高！

---

## 二、通用英文 Style Prefix（直接拼接在每条提示词最前面）

### 前缀 A：徽章底座专用（仅用于 `sheet_trait_frames.png`）
```text
Die-cut metallic sports badge frame, PITCH PRINT risograph comic style, bold crisp black ink outlines (#111412), thick warm cream outer sticker border (#F4EFE4), flat matte cel-shading with subtle print grain, completely EMPTY solid deep pine-green center (#0A1A14) for icon overlay, isolated on a SOLID PURE DARK CHARCOAL (#080808) background with wide empty margins, NO symbols inside center, NO text, NO letters, NO numbers, NO 3D render, NO neon glow.
```

### 前缀 B：特质核心图标专用（用于 5 张 `4×2` 图标拼图）
```text
Minimalist high-contrast football trait emblem icon, PITCH PRINT sports editorial risograph style, bold crisp black ink outlines (#111412), clean iconic silhouette in warm ivory (#F4EFE4) with subtle matte brass gold (#D8A842) or vermilion (#E03A2E) single accent, centered square composition with NO outer shield or border frame, flat vector print look readable at small 32px size, isolated on a SOLID PURE DARK CHARCOAL (#080808) background with wide empty gaps between cells, NO text, NO letters, NO numbers, NO 3D render, NO neon glow.
```

---

## 三、Batch 1：徽章底座（1 张 · `3×1` · `1536×512`）

### F1. `raw_sheets/sheet_trait_frames.png`
```text
[前缀 A] A clean 3-column by 1-row horizontal strip of 3 separate empty hexagonal football PlayStyle badge frames with wide pure black (#080808) spacing between them:
- Col 1 (Silver Base Frame): Clean sharp matte brushed-silver (#CBD5E1 and #64748B) hexagonal shield frame with crisp inner bezel and completely empty dark pine-green (#0A1A14) center.
- Col 2 (Gold+ Prestige Frame): Prestigious matte brass-gold (#E5B84B and #B47B1B) double-layered hexagonal crest frame flanked by minimal symmetrical gold laurel leaves and a tiny four-point spark star on the top apex, completely empty dark pine-green (#0A1A14) center.
- Col 3 (Hidden Awakened Frame): Ceremonial matte obsidian-black and vermilion red (#E03A2E) trimmed diamond-crest badge frame with subtle brass corner rivets and a tiny top flame notch, completely empty dark charcoal (#111412) center.
```

---

## 四、Batch 2：24 个常规特质核心图标（3 张 `4×2` · 每张 `2048×1024`）

> 顺序严格按：**第一行左→右（Col 1~4），第二行左→右（Col 1~4）**，切图后直接映射 `TRAIT_ID`。

### R1. `raw_sheets/sheet_traits_reg_1.png`（终结 4 + 传球 4）
```text
[前缀 B] A clean 4-column by 2-row grid of 8 separate minimalist football trait emblem icons on SOLID PURE DARK CHARCOAL (#080808) background with wide empty gaps between every icon:
- Row 1 Col 1 (FOX_IN_BOX): Sleek cunning fox head silhouette merged with a football poised inside a sharp geometric goal-box corner.
- Row 1 Col 2 (LONG_SHOT): Blazing football cannonball shooting diagonally upward with bold comic speed streaks and impact shockwave ring.
- Row 1 Col 3 (PRECISION_HEADER): Stylized player head silhouette striking a football cleanly downward with crisp target crosshair arcs.
- Row 1 Col 4 (DEAD_BALL): Classic football sitting on a chalk spot launching in a dramatic curving arc over a minimal three-bar defensive wall.
- Row 2 Col 1 (METRONOME): Vintage ticking metronome pendulum swinging symmetrically over a small football at its base.
- Row 2 Col 2 (KILLER_PASS): Razor-sharp arrow-like through-ball slicing cleanly between two tilted geometric defender bars.
- Row 2 Col 3 (WHIPPED_CROSS): Football curving tightly along a dramatic sweeping sickle-shaped whip arc from the flank.
- Row 2 Col 4 (LONG_BALL): Football soaring on a high towering parabolic rainbow arc across two distant pitch marker lines.
```

### R2. `raw_sheets/sheet_traits_reg_2.png`（控球突破 4 + 防守对抗 4）
```text
[前缀 B] A clean 4-column by 2-row grid of 8 separate minimalist football trait emblem icons on SOLID PURE DARK CHARCOAL (#080808) background with wide empty gaps between every icon:
- Row 1 Col 1 (SPEED_DRIBBLER): Winged football boot bursting forward with sharp zigzag dribbling trail lines.
- Row 1 Col 2 (PRESS_PROVEN): Calm centered football protected inside a steady circular balance aura deflecting two outward impact arrows.
- Row 1 Col 3 (FIRST_TOUCH): Stylized football boot softly cushioning a falling football with a crisp single-touch shock-absorb ripple.
- Row 1 Col 4 (SHADOW_STRIKER): Stealthy ghost-like runner silhouette darting diagonally past a decoy marker toward a goal target.
- Row 2 Col 1 (SLIDE_TACKLE): Dynamic low-angle football boot sweeping cleanly across a ball with crisp grass-spray sparks.
- Row 2 Col 2 (PRESS_HOUND): Fierce stylized hound head silhouette lunging forward with three tight converging press arrows.
- Row 2 Col 3 (INTERCEPTOR): Sharp hawk eye and outstretched intercepting chevron snapping a dashed pass line cleanly in half.
- Row 2 Col 4 (AERIAL_FORTRESS): Heavy crenellated castle tower shield rising upward to block an incoming aerial football.
```

### R3. `raw_sheets/sheet_traits_reg_3.png`（身体体能 4 + 门将 4）
```text
[前缀 B] A clean 4-column by 2-row grid of 8 separate minimalist football trait emblem icons on SOLID PURE DARK CHARCOAL (#080808) background with wide empty gaps between every icon:
- Row 1 Col 1 (RELENTLESS): Minimalist anatomical twin lungs emblem wrapped by an infinity-loop running track arrow.
- Row 1 Col 2 (ENFORCER): Broad-shouldered anvil-shaped torso silhouette shielding a football firmly behind it.
- Row 1 Col 3 (BRUISER): Heavy armored shoulder-ram shield colliding with a crisp comic impact burst.
- Row 1 Col 4 (QUICK_STEP): Explosive lightning-bolt sprint footprint launching out of starting blocks with burst lines.
- Row 2 Col 1 (SHOT_STOPPER): Pair of bold goalkeeper gloves clamping fiercely onto a speeding football with radial save sparks.
- Row 2 Col 2 (SWEEPER_GK): Goalkeeper glove sweeping outward past a penalty-box arc line to intercept a loose ball.
- Row 2 Col 3 (CROSS_CLAIMER): Single heroic outstretched goalkeeper glove rising high above two small silhouettes to snatch a high ball.
- Row 2 Col 4 (GK_LAUNCH): Goalkeeper glove hurling a football forward into a long rocket-like counter-attack arrow.
```

---

## 五、Batch 3：13 个隐藏觉醒特质核心图标（2 张 `4×2` · 每张 `2048×1024`）

### H1. `raw_sheets/sheet_traits_hid_1.png`（隐藏特质 1~8）
```text
[前缀 B] A clean 4-column by 2-row grid of 8 separate minimalist football hidden-personality emblem icons on SOLID PURE DARK CHARCOAL (#080808) background with wide empty gaps between every icon:
- Row 1 Col 1 (PITCH_LEADER): Classic captain armband topped with a sharp minimalist five-point crown.
- Row 1 Col 2 (COMEBACK_KING): Rising phoenix-wing arrow reversing sharply upward from a dipped trough.
- Row 1 Col 3 (SUPER_SUB): Stylized substitution double-arrow erupting into a bright burst star.
- Row 1 Col 4 (IRON_LUNGS): High-charge twin-bar battery heart pulsing with steady endurance waves.
- Row 2 Col 1 (BIG_GAME): Grand championship trophy cup framed by dramatic spotlight beams.
- Row 2 Col 2 (FAST_STARTER): Stopwatch dial struck by a sharp first-minute lightning bolt.
- Row 2 Col 3 (SCREAMER_HUNTER): Flaming meteor football tearing straight into the top-right corner of a goal frame.
- Row 2 Col 4 (BRICK_WALL_GK): Solid fortified brick wall directly behind a pair of crossed goalkeeper gloves.
```

### H2. `raw_sheets/sheet_traits_hid_2.png`（隐藏特质 9~13 · 第 2 行后 3 格留空）
```text
[前缀 B] A clean 4-column by 2-row grid of 5 separate minimalist football hidden-personality emblem icons (leave Row 2 Col 2, Row 2 Col 3, and Row 2 Col 4 COMPLETELY EMPTY SOLID PURE DARK CHARCOAL #080808) with wide empty gaps between icons:
- Row 1 Col 1 (AERIAL_TITAN): Colossal crown-topped mountain peak soaring high to meet a football in mid-air.
- Row 1 Col 2 (BOX_SWEEPER): Crisp sweeping broom-blade arc clearing a football cleanly out of a penalty box corner.
- Row 1 Col 3 (PASS_MACHINE): Interlocking precision clockwork gears radiating three clean passing arrows.
- Row 1 Col 4 (IRON_WARRIOR): Heavy riveted iron helmet crest with bold battle-scar slash mark.
- Row 2 Col 1 (ASSIST_MAESTRO): Elegant orchestra conductor baton tracing a golden curved assist ribbon to a star.
- Row 2 Col 2: (LEAVE COMPLETELY EMPTY BLACK).
- Row 2 Col 3: (LEAVE COMPLETELY EMPTY BLACK).
- Row 2 Col 4: (LEAVE COMPLETELY EMPTY BLACK).
```

---

## 六、交付与切图核对清单

- [ ] `raw_sheets/sheet_trait_frames.png`（`3×1`，3 个空心底座）
- [ ] `raw_sheets/sheet_traits_reg_1.png`（`4×2`，终结 4 + 传球 4）
- [ ] `raw_sheets/sheet_traits_reg_2.png`（`4×2`，控球 4 + 防守 4）
- [ ] `raw_sheets/sheet_traits_reg_3.png`（`4×2`，身体 4 + 门将 4）
- [ ] `raw_sheets/sheet_traits_hid_1.png`（`4×2`，隐藏 1~8）
- [ ] `raw_sheets/sheet_traits_hid_2.png`（`4×2`，隐藏 9~13 + 3 空格）
- [ ] 出图后放到 `raw_sheets/` 即可，我来写自动切图抠底脚本直接生成 `assets/traits/*.webp` 并接入 Canvas 渲染。
