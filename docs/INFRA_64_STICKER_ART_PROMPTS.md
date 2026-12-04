# 俱乐部基建 8×8 进化贴纸美术提示词文档（8 张 4×2 图集方案）

> **核心升级**：
> 1. **100% 贴合现有球场内外场画风（`bg_portal_stadium_t7..t1.webp` & `stadium_bowl_t7..t1.webp` & `relic_board_expand.webp`）**：严格沿用**暖红砖 → 暖米白混凝土 + 朱红/芥末金腰线 + 淡青玻璃雨棚 → 流线型象牙白/暖金雕塑外壳 + 暗朱红内衬 + 暖金透光玻璃大堂**的真实俱乐部演变语言，**严禁赛博霓虹、科幻悬浮光球等出戏元素**。
> 2. **多张合一再裁切（只需生成 8 张 4×2 图集）**：每个基建分支生成 **1 张 `2:1`（如 `2048×1024`）的 4 列 × 2 行贴纸图集**（上排 Lv.1~Lv.4，下排 Lv.5~Lv.8），同图生成确保 8 级画风、笔触、透视与升级递进 100% 连贯。
> 3. **一键自动裁切**：将 8 张图放入 `apps/steam/assets/art/infra_sheets/sheet_<branch>.png`，运行 `python3 scripts/slice_infra_sheets.py`，自动品红抠底、居中裁切为 64 张 `256×256` 透明 `.webp`（输出至 `apps/steam/assets/art/infra/infra_<branch>_lv1..lv8.webp`）。

---

## 0. 全局视觉锚点与生成参数（必读）

- **参考图挂载（强烈推荐）**：生成时在生图工具中同时挂载这 3 张游戏现有原画作为风格参考：
  - `apps/steam/assets/art/bg_portal_stadium_t7.webp`（Lv.1~2 红砖草根风锚点）
  - `apps/steam/assets/art/bg_portal_stadium_t4.webp`（Lv.3~5 米白混凝土+朱红金腰线职业风锚点）
  - `apps/steam/assets/art/bg_portal_stadium_t1.webp`（Lv.6~8 象牙白+暖金+暗朱红豪门地标风锚点）
  - `apps/steam/assets/art/relics/relic_board_expand.webp`（模切贴纸**暖米白外边 + 深墨外框线**锚点）
- **画幅与背景**：`2:1`（或 `16:9`），**纯品红单色背景 `#FF00FF`**（绝不用绿色底，避免与草坪/树丛冲突；不画任何网格分割线），8 个贴纸呈整齐 **4 列 × 2 行** 居中排布，彼此留足明显间距互不粘连。
- **零文字红线**：画面中**严禁任何中文、英文字母、数字、标牌文字、Lv 标签**（`absolutely no text, no numbers, no letters, no grid lines`）。

### 通用 4×2 图集框架前缀（每条 Prompt 开头直接复用）
```text
A clean 4 columns by 2 rows sprite sheet of 8 separate die-cut vinyl sticker icons arranged neatly with generous empty spacing between them, NO grid lines, NO borders between cells, isolated on a flat solid pure magenta (#FF00FF) chroma key background. Matching the exact European graphic novel architectural illustration style of a classic football club: crisp black ink outlines, muted flat comic shading with subtle halftone, thick warm off-white (#F4EFE4) die-cut sticker border with a thin dark ink outer cutline around each individual icon. Cohesive architectural progression across the 8 icons matching our stadium world: top row (Lv.1 to Lv.4) evolves from weathered terracotta red brick, dark iron gates, corrugated tin roofs, and olive trees into warm cream-beige concrete, muted crimson & mustard-gold trim bands, and pale-cyan glass canopies; bottom row (Lv.5 to Lv.8) evolves into grand sweeping sculptural ivory-cream and warm gold curves, deep crimson accent bands, warm golden backlit glass facades, and monumental stone plaza steps. Strictly grounded realistic football architecture — NO sci-fi neon, NO floating holograms, NO text, NO numbers, NO letters, NO labels anywhere.
```

---

## 1. 外场基建 · 4 张图集（匹配 `bg_portal_stadium_t7..t1`）

### 图集 1：`sheet_stadium.png`（主场球场 `stadium` · Lv.1~8）
```text
[通用 4×2 图集框架前缀]
Subject: 8-stage isometric 3/4 view evolution of the Club Home Stadium facade and stands.
Top row left to right:
1) Low weathered terracotta red-brick entrance gatehouse with dark iron turnstiles, simple brick perimeter wall, olive trees behind, two slender floodlight poles.
2) Upgraded red-brick community ground with a corrugated tin roof over the main stand, taller brick pillars, four steel floodlight poles.
3) Lower-league stadium with twin-sided red-brick and cream-concrete stands, gabled press box roof, brick corner towers, striped emerald pitch peek.
4) Professional enclosed stadium with warm cream-beige concrete upper tier, red-brick corner piers, muted crimson & mustard-gold fascia bands, pale-cyan glass entrance canopy, four steel truss floodlight towers.
Bottom row left to right:
5) Championship double-tier stadium with sweeping cream concrete cantilever roof, bold crimson-and-gold trim ribbons, wider glass lobby concourse, warm dusk glow.
6) Top-flight premier stadium bowl with curved ivory-cream roof shell, deep crimson under-roof bands, illuminated warm golden glass entrance, grand stone plaza steps.
7) Continental fortress stadium with sculptural swept ivory-and-gold curved wings, double-winged grand staircases, warm golden backlit glass atrium, flanking pennant flagpoles.
8) Apex iconic football cathedral matching T1 grand landmark: sweeping curved ivory-cream & warm gold roof crown, deep crimson architectural ribbons, grand golden-lit arched glass facade, ceremonial stone stairs and golden flagpole avenue.
```

### 图集 2：`sheet_finance.png`（商业财政 `finance` · Lv.1~8）
```text
[通用 4×2 图集框架前缀]
Subject: 8-stage isometric 3/4 view evolution of the Club Commercial & Ticket Plaza buildings.
Top row left to right:
1) Tiny weathered terracotta red-brick ticket booth kiosk with dark iron shutter window and striped crimson awning.
2) Small red-brick club shop cottage with wooden counter window, hanging scarves in crimson and gold, iron street lamp.
3) Neat two-story red-brick and cream-stone commercial office with arched windows, brass awning trim, cobblestone entrance.
4) Professional club flagship store with warm cream concrete facade, pale-cyan glass storefront canopy, crimson banner flags, tidy brick plaza.
Bottom row left to right:
5) Mid-rise commercial headquarters with cream stone colonnade, crimson-and-mustard horizontal trim bands, glass hospitality terrace.
6) Premier club commercial pavilion with curved ivory-cream facade, wide warm golden-lit glass showcase windows, brass architectural ribs.
7) Grand international club commercial house with sculptural ivory-and-gold curved roofline, deep crimson accent bands, stately stone steps and plaza.
8) Apex flagship football commerce rotunda: monumental curved ivory-cream & warm gold hall, radiant golden backlit glass atrium, crimson banners and ceremonial plaza.
```

### 图集 3：`sheet_academy.png`（青训学院 `academy` · Lv.1~8）
```text
[通用 4×2 图集框架前缀]
Subject: 8-stage isometric 3/4 view evolution of the Club Youth Academy campus.
Top row left to right:
1) Humble fenced red-brick youth corner pitch with olive trees, mini wooden goals, orange training cones, tiny brick tool shed.
2) Community youth field with weathered red-brick clubhouse cottage, corrugated tin shelter roof, neatly lined green grass.
3) Regional youth academy with twin green training pitches, red-brick dormitory wing with pitched roof, classic iron entry gate.
4) Professional youth campus with cream-concrete classroom and dorm building, pale-cyan glass entrance canopy, crimson trim, manicured emerald pitch.
Bottom row left to right:
5) Modern championship academy complex with curved cream-stone residence pavilion, covered indoor half-pitch hall, mustard-gold & crimson accents.
6) Premier national youth academy with sweeping ivory-cream arched indoor turf dome, sunlit stone courtyard, emerald pitches.
7) Elite continental wonderkid campus with sculptural ivory-and-gold main pavilion, mini-stadium youth show pitch, deep crimson fascia bands, cypress and olive trees.
8) Legendary football academy citadel: iconic curved ivory-cream & warm gold architectural ring embracing a lush striped emerald youth pitch, warm golden glass rotunda and stone steps.
```

### 图集 4：`sheet_transfer.png`（转会谈判室 `transfer` · Lv.1~8）
```text
[通用 4×2 图集框架前缀]
Subject: 8-stage isometric 3/4 view evolution of the Club Transfer Office & Negotiation Pavilion.
Top row left to right:
1) Humble red-brick back-office annex with dark iron door, vintage desk lamp glowing inside window, stacked paper folders by doorstep.
2) Classic red-brick club secretary cottage with wooden double doors, brass wall lantern, small stone steps and olive bush.
3) Tidy two-story red-brick & cream-stone director's office with arched windows, crimson awning, vintage iron railings.
4) Professional club executive wing with warm cream concrete facade, pale-cyan glass canopy entrance, crimson-and-gold wall pilasters.
Bottom row left to right:
5) Sleek championship executive suite building with wrap-around cream-stone balcony, tinted glass boardroom windows, brass architectural trim.
6) Premier negotiation pavilion with curved ivory-cream upper facade, warm golden backlit glass conference hall, crimson carpet entry steps.
7) Continental diplomatic football transfer house with sculptural ivory-and-gold sweeping canopy, deep crimson accent bands, grand stone plaza stairs.
8) Apex legendary football summit hall: monumental curved ivory-cream & warm gold rotunda with radiant golden glass atrium, ceremonial stone staircase and golden flagpoles.
```

---

## 2. 内场基建 · 4 张图集（匹配 `stadium_bowl_t7..t1` 深绿草坪与看台材质）

### 图集 5：`sheet_training_ground.png`（训练基地 `training_ground` · Lv.1~8）
```text
[通用 4×2 图集框架前缀]
Subject: 8-stage isometric 3/4 view evolution of the Club Interior Training Ground & Turf Facility.
Top row left to right:
1) Simple dark forest-green training patch enclosed by low red-brick wall, portable goal, cones, small wooden dugout bench.
2) Improved striped green grass pitch with red-brick perimeter wall, corrugated tin gear shelter, wooden free-kick mannequins.
3) Organized training ground with manicured two-tone green turf, red-brick gym cabin, corner floodlight poles, tactical pitch markings.
4) Professional training complex with warm cream concrete fitness hall, pale-cyan glass veranda, crimson-and-gold trim, crisp striped pitch.
Bottom row left to right:
5) Championship training base with sleek cream-and-crimson main pavilion, covered turf warmup strip, steel camera observation gantry.
6) Premier performance center with curved ivory-cream indoor pitch hangar, warm golden-lit glass gym facade, immaculate geometric green turf.
7) Elite continental training campus with sculptural ivory-and-gold curved roof canopy overlooking lush striped pitches, deep crimson architectural accents.
8) Apex world-class training sanctuary: grand curved ivory-cream & warm gold architectural pavilion embracing pristine emerald training pitches, warm golden glass halls.
```

### 图集 6：`sheet_medical.png`（运动医疗中心 `medical` · Lv.1~8）
```text
[通用 4×2 图集框架前缀]
Subject: 8-stage isometric 3/4 view evolution of the Club Sports Medical & Recovery Center.
Top row left to right:
1) Humble pitchside red-brick first-aid room with dark iron door, vintage white medical kit trunk, wooden stretcher bench outside.
2) Compact red-brick physio clinic cabin with corrugated roof, clean cream window frames, small crimson cross emblem on brick gable (no text).
3) Tidy lower-league sports clinic with red-brick and cream-stone facade, glass entrance door, outdoor cold-plunge recovery tub alcove.
4) Professional physiotherapy wing with warm cream concrete walls, pale-cyan glass canopy, muted crimson & forest-green trim, neat stone courtyard.
Bottom row left to right:
5) Modern championship sports medicine pavilion with sunlit cream-stone & glass hydrotherapy conservatory, warm brass frame trim.
6) Premier athletic recovery center with curved ivory-cream roof, warm golden-lit glass rehabilitation hall, emerald garden terrace.
7) Elite continental sports science clinic with sculptural ivory-and-gold sweeping wing, deep crimson architectural bands, tranquil stone recovery courtyard.
8) Apex legendary sports regeneration pavilion: monumental curved ivory-cream & warm gold glass rotunda, warm golden daylight atrium, lush olive-tree terrace.
```

### 图集 7：`sheet_scout.png`（球探网络 `scout` · Lv.1~8）
```text
[通用 4×2 图集框架前缀]
Subject: 8-stage isometric 3/4 view evolution of the Club Scouting Tower & Observation Hub.
Top row left to right:
1) Rustic wooden and red-brick pitchside scout watch-box with open viewing window, vintage brass binoculars on ledge, olive tree beside.
2) Elevated red-brick scout booth on steel legs with corrugated tin roof, narrow press-box glass window, small ladder.
3) Classic brick-and-cream regional scouting lodge with rooftop wooden observation deck, arched windows, iron railings.
4) Professional club scouting hub with warm cream concrete watchtower, pale-cyan panoramic glass observation room, crimson & mustard-gold trim.
Bottom row left to right:
5) Championship scouting command wing with elevated cream-stone glass gallery, rooftop broadcast dish, warm brass window mullions.
6) Premier continental scouting observatory with curved ivory-cream viewing deck, wrap-around warm golden-lit glass war-room, deep crimson trim.
7) Elite international talent scouting tower with sculptural ivory-and-gold sweeping wings, elevated panoramic glass rotunda, ceremonial stone base.
8) Apex legendary all-seeing scouting citadel: iconic curved ivory-cream & warm gold domed observatory with radiant golden glass gallery and brass roof finial.
```

### 图集 8：`sheet_analytics.png`（数据分析室 `analytics` · Lv.1~8）
```text
[通用 4×2 图集框架前缀]
Subject: 8-stage isometric 3/4 view evolution of the Club Tactical & Match Analytics Room.
Top row left to right:
1) Small weathered red-brick tactical shed with green chalkboard visible through open window, wooden easel, hanging stopwatch.
2) Cozy red-brick video-tape study room with corrugated roof, rooftop antenna, warm desk lamp glow in arched window.
3) Tidy brick-and-cream club film room with slanted theater roof, classic projector booth window, crimson door trim.
4) Professional match analysis suite with warm cream concrete facade, pale-cyan glass studio bay, crimson-and-mustard horizontal bands.
Bottom row left to right:
5) Modern championship tactical lab with elevated cream-stone glass press deck, sleek steel roof truss, warm interior screen glow.
6) Premier tactical command pavilion with curved ivory-cream overhang, panoramic warm golden-lit glass analysis deck overlooking green turf strip.
7) Elite continental match intelligence wing with sculptural ivory-and-gold curved facade, deep crimson architectural bands, grand glass control gallery.
8) Apex legendary master-strategist observatory: monumental curved ivory-cream & warm gold glass pavilion with radiant golden tactical gallery and brass roof crown.
```

---

## 3. 裁切与接入流程（2 步完成）

1. **生成并放入图集**：按上述 8 条 Prompt 生成 8 张 `4×2` 图集，保存到 `apps/steam/assets/art/infra_sheets/sheet_<branch>.png`（如 `sheet_stadium.png`）。
2. **一键裁切 + 启用**：
   ```bash
   python3 scripts/slice_infra_sheets.py
   ```
   确认 `apps/steam/assets/art/infra/` 下生成了 64 张 `infra_<branch>_lv1..lv8.webp` 后，在 `packages/game-ui/src/AssetLoader.ts` 中将 `infraStickersAllReady` 设为 `true`，重新 `npm run build:web` 即可生效。
