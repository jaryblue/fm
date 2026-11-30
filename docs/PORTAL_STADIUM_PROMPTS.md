# 门户页 T7 → T1 七阶主场球场插画 · AI 生图提示词规范

> **配套设计文档**：`docs/PORTAL_TRAINING_GROUND_DESIGN.md`（v2.1）
> **视觉基调**：PITCH PRINT v1.0（欧陆清晰线条 *ligne claire* + 复古体育画报印刷网点 + 2-tone 硬边赛璐璐 + `#111412` 粗墨线）
> **叙事核心**：**落魄豪门复兴之旅**——即便在 `T7 社区业余联赛`，我们也不是草台班子或无名小卒，而是一家**昔日辉煌、如今暂时落魄的老牌俱乐部**，从饱经风霜但骨子里透着底蕴的红砖老主场出发，一步步扩建重登 `T1 超级联赛` 传奇圣殿。

---

## 一、7 张图强制统一的构图与 LED 屏硬规范（1280 × 720 / 16:9）

### 1. 绝对固定槽位坐标（7 图严格对齐）

```text
画布尺寸：1280 × 720 (16:9)
┌────────────────────────────────────────────────────────────────────────┐
│ y: 0..68     顶部半透明广播栏安全区（天空/顶棚边缘，避免杂乱高亮）         │
├────┬───────────────────────────────────────────────────┬───────────────┤
│左导│                  ┌─────────────────────────┐      │ 右上浮标区     │
│航栏│                  │  LED 空屏硬锁定区域      │      │ (x:848..1262  │
│0.. │                  │  x: 348 .. 818 (w:470)  │      │  y:78..126)   │
│82  │                  │  y: 108 .. 248 (h:140)  │      │ 留净空天空     │
│    │                  │  纯深炭灰空屏 #101815    │      │               │
│    │                  └─────────────────────────┘      │               │
│    │      【主看台立面 · 泛光灯塔 · 未来锦旗/雕像/广告牌扩展区】            │
│    │                     (y: 250 .. 455)                               │
│    ├───────────────────────────────────────────────────────────────────┤
│    │  y: 460..720  底部前景安全区（自然压暗的近景训练草皮，承托三联底卡）   │
└────┴───────────────────────────────────────────────────────────────────┘
```

- **LED 屏精确占比**：
  - 横向范围：`27.2% ~ 63.9%`（宽 `36.7%`，中心偏左落在 `45.5%` 处，专门避开右上角排名与战术夹板浮标）
  - 纵向范围：`15.0% ~ 34.4%`（高 `19.4%`，宽高比约 **`3.36 : 1`**）
- **出图四大铁律**：
  1. **正视平拍机位（Straight-on Eye-Level Elevation）**：主看台与 LED 屏框**必须正对镜头、水平居中微偏左、零斜角透视畸变**，这样代码才能用标准矩形 `clip` 无缝贴入红蓝海报。
  2. **纯色空屏红线**：LED 框内部必须为**完全平整的纯深炭灰/墨黑空屏（`#101815`）**，**严禁出现任何字母、数字、比分、队徽或假光条**。
  3. **底部草皮压暗区（`y: 460..720`，下方 36%）**：保持干净、柔和压暗的近景绿茵草皮（不要堆放高对比杂物或人物），让底部三联卡片自然压在草皮上。
  4. **统一中性偏暖日光基调**：7 张图本身采用干净清朗的自然日景/柔光，休赛期盛夏强暖阳与比赛期雨/风/雾氛围由 Canvas 实时叠层控制。

### 2. 全局通用风格前缀（每条 Prompt 均已内置）

- **核心色板**：Pitch Deep `#0A1A14` · Pitch Mid `#112920` · Newsprint Cream `#F4EFE4` · Stadium Red `#E03A2E` · Trophy Gold `#D8A842` · Hard Ink `#111412`
- **全局负面提示词（Global Negative Prompt，7 张图统一粘贴）**：
```text
3d render, unreal engine, octane render, photorealistic, photography, fisheye, angled perspective, tilted scoreboard, diagonal camera, cyberpunk, neon purple, blue sci-fi hologram, glossy plastic, soft airbrushed gradients, dilapidated ruin, trash, overgrown weeds, muddy wasteland, text, letters, numbers, scoreboard digits, logos, crowd faces close-up, players on pitch, watermark, signature, blurry, messy lines, low contrast
```

> **工业化对齐小技巧（强烈建议）**：如果使用支持垫图/参考图的工具（如 Midjourney `--sref`/ControlNet/Flux），可以先用纯色画一张 `1280×720` 线框占位图（在 `x:348, y:108, w:470, h:140` 画一个纯黑矩形框）作为构图参考，能把 7 张图的 LED 位置误差压到 2px 以内；出图后再在画布上叠 `strokeRect(348, 108, 470, 140)` 一键验收。

---

## 二、T7 → T1 七阶主场球场提示词清单

### 01. T7 · 第 7 级社区业余联赛（`bg_portal_stadium_t7.jpg`）
- **定位：落魄老牌豪门的百年红砖故地**（绝不破败邋遢，而是“风华褪色但筋骨犹存”的骄傲老主场）
- **建筑与 LED 外框**：保留英伦/欧陆传统红砖拱门立面与漆面略微斑驳的木铁结构单层老看台、褪色但依然端正的朱红与暖白围栏、保养干净的绿茵草皮、复古四柱老铁塔泛光灯；顶部固定位是一块**厚重铸铁与做旧黄铜包边的复古巨型记分牌空屏框**。
- **English Prompt**：
```text
Wide 16:9 architectural sports illustration, PITCH PRINT graphic novel style, Franco-Belgian ligne claire clean black (#111412) ink outlines, crisp 2-tone cel shading, vintage sports magazine print halftone dot texture and subtle paper grain. STRICT STRAIGHT-ON FRONT ELEVATION CAMERA looking across a well-kept training pitch toward a dignified fallen-giant heritage football ground (Tier 7 fallen historic club, NOT a ruined slum, weathered but proud). Main stand in the upper-middle features classic aged red-brick arches, vintage dark-green (#112920) and weathered cream (#F4EFE4) timber-and-iron roofed grandstand with faded crimson (#E03A2E) trim, old-fashioned lattice steel floodlight poles flanking left and right, mature park trees peeking behind the brick wall under a calm clear morning sky (leaving the upper-right sky clean and uncluttered). FIXED SCOREBOARD SLOT: mounted flat and straight-on atop the center-left roofline of the main stand (spanning roughly 27% to 64% horizontally and 15% to 34% vertically, wide 3.4:1 horizontal rectangle) is a sturdy vintage riveted iron-and-aged-brass rectangular scoreboard frame with a COMPLETELY BLANK solid flat matte dark charcoal (#101815) empty screen interior, zero text, zero numbers, zero graphics inside the screen. Lower 36% foreground is calm, slightly darkened manicured deep green (#112920 to #0A1A14) grass turf with clean white chalk touchline and a few neat training cones at the far edges, uncluttered for UI cards. No players, no text --ar 16:9
```

---

### 02. T6 · 第 6 级地区联赛（`bg_portal_stadium_t6.jpg`）
- **定位：重新粉刷启航的地区老球场**
- **建筑与 LED 外框**：老红砖主看台完成第一轮翻新，屋檐与栏杆刷上崭新的朱红（`#E03A2E`）与暖白（`#F4EFE4`）俱乐部条纹，看台顶棚加宽为规整的波纹钢板雨棚，两侧铁塔泛光灯升级为双排灯头，场边出现整齐的广告挡板骨架；顶部固定位进化为**刷新深铁绿漆面的角铁桁架大型灯箱空屏框**。
- **English Prompt**：
```text
Wide 16:9 architectural sports illustration, PITCH PRINT graphic novel style, Franco-Belgian ligne claire crisp black (#111412) ink outlines, 2-tone cel shading, subtle halftone print texture and warm paper grain. STRICT STRAIGHT-ON FRONT ELEVATION CAMERA looking across a crisp grass training pitch toward a newly refurbished historic district football stadium (Tier 6). Centered brick-and-steel single-tier grandstand freshly repainted with proud crimson red (#E03A2E) and cream (#F4EFE4) fascia stripes, neat corrugated steel roof canopy, upgraded four-column steel lattice floodlight towers flanking both sides, tidy perimeter pitch boards and clean small club dugouts along the touchline, bright clear daylight sky with uncluttered upper-right corner. FIXED LED SLOT: mounted flat and straight-on atop the center-left roof truss of the main stand (spanning roughly 27% to 64% horizontally and 15% to 34% vertically, wide 3.4:1 horizontal rectangle) is a freshly painted dark forest-green steel truss lightbox scoreboard frame with a COMPLETELY BLANK solid flat matte dark charcoal (#101815) empty screen interior, zero text, zero numbers, zero logos inside. Lower 36% foreground is smooth, gently shaded deep emerald (#112920 to #0A1A14) mown grass turf with crisp white touchline, uncluttered for bottom UI overlay. No players, no text --ar 16:9
```

---

### 03. T5 · 第 5 级丙级联赛（`bg_portal_stadium_t5.jpg`）
- **定位：重返职业联赛门槛的标准单层球场**
- **建筑与 LED 外框**：主看台扩建为厚实的红砖混凝土职业看台，顶部采用规整的三角形钢桁架屋顶，看台下方可见整齐的球员通道入口与玻璃顶棚教练席，草皮剪出清晰横条纹；顶部固定位升级为**钢结构檐顶一体化职业记分大屏空屏框**。
- **English Prompt**：
```text
Wide 16:9 architectural sports illustration, PITCH PRINT graphic novel style, clean #111412 comic ink outlines, crisp 2-tone cel shading, subtle editorial halftone dots and paper grain. STRICT STRAIGHT-ON FRONT ELEVATION CAMERA facing a solid lower-division professional football stadium (Tier 5). Expanded brick-and-concrete single-tier main grandstand with structured geometric steel roof trusses, crimson (#E03A2E) and cream (#F4EFE4) club seat rows visible under the canopy, proper players tunnel entrance at pitch level flanked by modern glass-roofed dugouts, tall standard professional floodlight pylons on left and right, crisp sky with clean upper-right space. FIXED LED SLOT: integrated flat and straight-on into the center-left roof fascia of the main stand (spanning roughly 27% to 64% horizontally and 15% to 34% vertically, wide 3.4:1 horizontal rectangle) is a rigid gunmetal steel-framed professional scoreboard housing with a COMPLETELY BLANK solid flat matte dark charcoal (#101815) empty screen interior, zero text, zero digits. Lower 36% foreground is deep shaded manicured striped pitch grass (#112920 to #0A1A14) with clean chalk lines, uncluttered for UI dock. No players, no text --ar 16:9
```

---

### 04. T4 · 第 4 级乙级联赛（`bg_portal_stadium_t4.jpg`）
- **定位：完成东西侧翼扩建的成熟职业主场**
- **建筑与 LED 外框**：主看台显著拉宽并与左右两侧角旗区看台顺畅衔接，形成半包围气势；屋檐饰有冠军暖金（`#D8A842`）与朱红俱乐部条带，钢塔泛光灯更高更挺拔，草皮细腻平整；顶部固定位升级为**带金色顶梁镶边的宽幅职业 LED 巨幕空屏框**。
- **English Prompt**：
```text
Wide 16:9 architectural sports illustration, PITCH PRINT graphic novel style, crisp black (#111412) ink linework, flat 2-tone cel shading, vintage sports poster halftone grain. STRICT STRAIGHT-ON FRONT ELEVATION CAMERA facing an expanded mid-tier professional football stadium (Tier 4). Wide concrete-and-steel main grandstand seamlessly connecting to flanking side stands on the far left and right, bold deep pitch-green (#112920) structural beams accented with crimson (#E03A2E) and warm brass gold (#D8A842) trim stripes, prominent high stadium floodlight towers rising into a bright sky with clean upper-right space, crisp stadium perimeter boards. FIXED LED SLOT: mounted flat and straight-on at the center-left upper roof beam (spanning roughly 27% to 64% horizontally and 15% to 34% vertically, wide 3.4:1 horizontal rectangle) is a wide dark-steel LED display housing with subtle brass-gold top trim and a COMPLETELY BLANK solid flat matte dark charcoal (#101815) empty screen interior, zero text, zero graphics. Lower 36% foreground is neatly striped, gently darkened lush green turf (#112920 to #0A1A14) for clean UI readability. No players, no text --ar 16:9
```

---

### 05. T3 · 第 3 级甲级联赛（`bg_portal_stadium_t3.jpg`）
- **定位：现代化双层看台专业足球场**
- **建筑与 LED 外框**：正式跨入**双层专业看台**时代！上下两层看台之间嵌有一整排玻璃媒体包厢与主帅观战席，顶部为利落的现代悬臂钢结构顶棚，顶棚前沿自带高亮度连续灯带；顶部固定位进化为**深铁绿拉丝金属框现代高清 LED 巨幕空屏框**。
- **English Prompt**：
```text
Wide 16:9 architectural sports illustration, PITCH PRINT graphic novel style, sharp #111412 ligne claire ink outlines, 2-tone cel shading, print halftone shading and paper texture. STRICT STRAIGHT-ON FRONT ELEVATION CAMERA facing a sleek modern two-tier professional football stadium (Tier 3). Impressive double-deck main grandstand with a row of sleek glass executive and press boxes between the lower and upper tiers, crisp modern cantilevered steel roof with integrated warm-white (#F4EFE4) and gold (#D8A842) roof-edge floodlight strips, crimson (#E03A2E) architectural accent columns, spacious clear sky keeping the upper-right area uncluttered. FIXED LED SLOT: mounted flat and straight-on along the center-left cantilevered roof edge (spanning roughly 27% to 64% horizontally and 15% to 34% vertically, wide 3.4:1 horizontal rectangle) is a sleek modern dark-steel LED jumbotron frame with thin metallic bezel and a COMPLETELY BLANK solid flat matte dark charcoal (#101815) empty screen interior, zero text, zero numbers. Lower 36% foreground is immaculate professionally striped emerald grass (#112920 to #0A1A14) smoothly shaded darker toward the bottom edge. No players, no text --ar 16:9
```

---

### 06. T2 · 第 2 级冠军联赛（`bg_portal_stadium_t2.jpg`）
- **定位：气势恢宏的环抱式冠军级专业碗形球场**
- **建筑与 LED 外框**：宏伟的双层环抱式专业球场，上空架起极具辨识度的**大跨度流线型拱形钢架穹顶**，密集的高空泛光灯阵与看台助威横幅位清晰可见，整体散发“离顶级殿堂一步之遥”的厚重与压迫感；顶部固定位为**悬挑式超宽高清 LED 巨幕空屏框**。
- **English Prompt**：
```text
Wide 16:9 architectural sports illustration, PITCH PRINT graphic novel style, bold clean #111412 ink outlines, dramatic 2-tone cel shading, editorial halftone dots and subtle paper grain. STRICT STRAIGHT-ON FRONT ELEVATION CAMERA facing a grand championship-level curved bowl football stadium (Tier 2). Monumental two-tier continuous wrap-around grandstand crowned by a sweeping arched structural steel roof truss in cream-white (#F4EFE4) and dark forest green (#112920), dense banks of gleaming stadium floodlights along the arch, prestige crimson (#E03A2E) and gold (#D8A842) architectural accents across the tier facades, expansive sky with clean upper-right negative space. FIXED LED SLOT: suspended flat and straight-on from the center-left upper roof arch (spanning roughly 27% to 64% horizontally and 15% to 34% vertically, wide 3.4:1 horizontal rectangle) is a grand cantilevered widescreen stadium LED jumbotron casing with crisp dark metal bezel and a COMPLETELY BLANK solid flat matte dark charcoal (#101815) empty screen interior, zero text, zero graphics. Lower 36% foreground is pristine deeply shaded championship pitch turf (#112920 to #0A1A14) with crisp touchlines. No players, no text --ar 16:9
```

---

### 07. T1 · 第 1 级超级联赛（`bg_portal_stadium_t1.jpg`）
- **定位：重登欧洲之巅的传奇足球圣殿**
- **建筑与 LED 外框**：三层宏伟环场超级碗看台、标志性流线型暖白与冠军金（`#D8A842`）几何穹顶天幕、外立面隐约透出朱红与金色的豪门荣耀光带、顶级镜面级剪草条纹草皮；顶部固定位为**殿堂级极窄边框悬吊巨型 LED 天幕空屏框**，庄严大气、一眼王者气象。
- **English Prompt**：
```text
Wide 16:9 architectural sports illustration, PITCH PRINT graphic novel style, museum-grade #111412 ligne claire ink outlines, crisp 2-tone cel shading, refined halftone print dots and subtle paper grain. STRICT STRAIGHT-ON FRONT ELEVATION CAMERA facing an iconic world-class Super League cathedral football stadium (Tier 1 pinnacle). Monumental three-tier wrap-around arena topped with a breathtaking sweeping architectural dome roof in warm cream (#F4EFE4) and championship gold (#D8A842) ribs, gleaming prestige floodlight ring, subtle crimson red (#E03A2E) and gold heraldic facade accents, majestic bright horizon sky keeping the upper-right area clean and uncluttered. FIXED LED SLOT: suspended flat and straight-on at the center-left grand roof fascia (spanning roughly 27% to 64% horizontally and 15% to 34% vertically, wide 3.4:1 horizontal rectangle) is a flagship ultra-slim dark-metallic suspended Super League LED jumbotron frame with a COMPLETELY BLANK solid flat matte dark charcoal (#101815) empty screen interior, zero text, zero numbers, zero logos. Lower 36% foreground is flawless world-class emerald striped turf gently darkened (#112920 to #0A1A14) toward the bottom edge for UI overlay. No players, no text --ar 16:9
```

---

## 三、交付验收 Checklist

1. **命名与路径**：`apps/steam/assets/art/bg_portal_stadium_t7.jpg` ~ `bg_portal_stadium_t1.jpg`（共 7 张，`1280 × 720`，单张控制在 `160–220 KB`）。
2. **LED 框硬对齐校验**：每张图叠上 `x=348, y=108, w=470, h=140` 的红框校验线，确认空屏完整包住该区域、无透视倾斜、屏内无杂字。
3. **底部草皮可读性**：`y=460..720` 区域无高亮杂物，叠放三联工作台后文字清晰锐利。
4. **阶梯成长感验收**：将 T7 → T1 七张图排成一行缩略图对比，确认呈现出**“落魄百年红砖老主场 → 翻新重启 → 职业单层 → 扩建联排 → 现代双层 → 冠军拱顶碗 → 超级联赛圣殿”**的连贯建筑进化弧线。
