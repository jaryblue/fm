# 球场内外场统一美术提示词规范（21:9 高清适配版 · T7 → T1）

> **适用资源**：
> - **内场俯视图**（7 张）：`apps/steam/assets/art/stadium_bowl_t7.webp` ~ `stadium_bowl_t1.webp`
> - **外场立面图**（7 张）：`apps/steam/assets/art/bg_portal_stadium_t7.webp` ~ `bg_portal_stadium_t1.webp`
>
> **目标比例与尺寸**：统一采用原生 **`21:9` 超宽画幅**（建议生成后保持 `2048×877` 或 `2560×1097` 级别高分辨率，最终压缩为 `.webp`），一次生成完整覆盖 `16:9`、`16:10`（MacBook）和 `21:9` 带鱼屏，**彻底告别左右镜像/拉伸扩图**。

---

## 一、内外场统一视觉风格锁定（Style Lock）

所有 14 张图必须共用完全一致的 **PITCH PRINT v1.0** 美术语言，确保玩家在基建页「外景 ↔ 内场」或进入「比赛日」切换时像同一座球场的不同机位：

- **画风**：欧陆清晰线条（Franco-Belgian *ligne claire*），均匀清晰的 `#111412` 黑色硬墨线勾边，平涂双色调赛璐璐阴影（flat 2-tone cel shading），叠加轻微复古体育画报印刷网点（halftone print texture）与暖纸肌理。
- **统一色板**：
  - 草皮深绿 `#0A1A14` / `#112920` · 暖白石灰/看台 `#F4EFE4` · 俱乐部朱红 `#E03A2E` · 冠军黄铜金 `#D8A842` · 老牌红砖 `#9E4738`
- **光照**：统一清朗中性日光（clean balanced daylight），避免赛博霓虹、紫蓝全息光、3D 写实渲染或照片质感。
- **通用负面提示词（Global Negative Prompt，14 张图通用）**：
```text
3d render, unreal engine, octane render, photorealistic, photography, fisheye, tilted camera, diagonal angle, mirrored edges, stretched pixels, duplicated side trees, cyberpunk, neon purple, blue sci-fi hologram, text, letters, numbers, scoreboard digits, logos, players on pitch, crowd close-up, watermark, signature, blurry, messy ink lines
```

---

## 二、关键构图硬锁定规范

### 1. 外场立面图（`bg_portal_stadium_t7..t1`）— LED 空屏绝对槽位
配合 [PortalScreen.ts](file:///Users/jary/WorkBuddy/zaikaiyiju/packages/game-ui/src/screens/PortalScreen.ts) 中的 `STADIUM_LED_NORM = { rx: 0.39, ry: 0.29618, rw: 0.22, rh: 0.23206 }`：
- **机位**：正视平拍（Strict straight-on eye-level front elevation），**水平居中、零透视斜角**。
- **LED 屏位置与比例**：
  - 横向范围：**`39% ~ 61%`**（宽占整图 `22%`，严格水平居中）
  - 纵向范围：**`29.6% ~ 52.8%`**（高占整图 `23.2%`，位于主看台顶棚正中央）
  - **屏内要求**：必须为纯平哑光深炭灰空屏（`#101815`），零文字、零数字、零队徽。
- **背景与留白**：
  - 上方 `0% ~ 28%` 留出干净天空/透明通道（或纯净浅蓝晴空以便抠图透明化），**避免遮挡顶部广播栏与右上战术夹板浮标**。
  - 下方 `82% ~ 100%` 为简洁平缓的球场入口广场地面（#192622 ~ #273632 灰绿石板地），承托底部三联工作台。
  - 两侧 `0% ~ 22%` 与 `78% ~ 100%` 自然延伸球场侧翼建筑、红砖围墙与树影，**严禁纯色截断或镜像**。

> **强烈建议垫图**：先画一张 `21:9` 线框参考图，在 `(x: 39%, y: 29.6%, w: 22%, h: 23.2%)` 处画一个纯黑矩形框，用 `image_references` / ControlNet 锁定外场 7 张图，确保 LED 框像素零偏移。

### 2. 内场俯视图（`stadium_bowl_t7..t1`）— 球场白线绝对槽位
配合 [MatchDayScreen.ts](file:///Users/jary/WorkBuddy/zaikaiyiju/packages/game-ui/src/screens/MatchDayScreen.ts) 固定 `PITCH_RECT (748×440)` 与 [StadiumBowlRenderer.ts](file:///Users/jary/WorkBuddy/zaikaiyiju/packages/game-ui/src/StadiumBowlRenderer.ts)：
- **机位**：严格 `90°` 垂直正俯视（Strict 90-degree top-down overhead），**四边平行于画布边缘、零透视梯形畸变**。
- **草皮白线精确占比**：
  - 横向范围：**`28.5% ~ 71.5%`**（草皮宽占整图 **`43.0%`**，严格水平居中）
  - 纵向范围：**`19.5% ~ 82.0%`**（草皮高占整图 **`62.5%`**，中圈中心落在 `(50.0%, 50.75%)`）
  - **白线完整度**：中线、中圈、左右大禁区、小禁区、点球点、角球弧、左右球门网必须完整清晰、左右对称。
- **外围四向延展（无镜像红线）**：
  - 上（北 `0% ~ 19.5%`）、下（南 `82% ~ 100%`）：主看台、教练席与场边挡板。
  - 左（西 `0% ~ 28.5%`）、右（东 `71.5% ~ 100%`）：必须**原生绘制**东西两侧看台、角旗区外围步道、灯塔、停车场或广场/城市街区，**不得对称镜像或拉伸填充**。

> **强烈建议垫图**：以我们刚生成的 T7 `21:9` 样张（或一张仅含白线草皮框的 `21:9` 模板图）作为 `image_references` 参考图批量重绘 T6–T1，可把 7 张内场图的白线偏移压到极低；入库后我再按实测像素微调 `STADIUM_BOWL_CALIBRATION`。

---

## 三、T7 → T1 建筑进化联动对照表（内外场同源材质）

| 阶位 | 球场定位 | 内外场统一材质与建筑特征 |
| :--- | :--- | :--- |
| **T7** | 社区红砖球场 | 百年老牌落魄红砖拱门/围墙 + 风化木铁单层看台 + 褪色 `#E03A2E`/`#F4EFE4` 栏杆 + 4 根老式细铁桁架灯柱 + 外围公园绿树与复古停放车辆 |
| **T6** | 地区联赛看台 | 翻新红砖与深铁绿钢架单层看台 + 崭新朱红/暖白涂装 + 波纹钢板雨棚 + 升级四柱灯塔 + 场边木质静态广告挡板 |
| **T5** | 丙级职业看台 | 红砖混凝土职业单层看台 + 几何三角形钢桁架顶棚 + 玻璃顶棚替补席与球员通道 + 标准职业高杆灯塔 + 整齐环场广告牌 |
| **T4** | 乙级联排球场 | 主看台与东西侧翼看台顺畅联排半包围 + `#112920` 深绿钢梁配 `#E03A2E`/`#D8A842` 冠军金镶边 + 高耸灯塔 + 规整广场步道 |
| **T3** | 甲级双层球场 | 现代化双层悬臂钢结构看台 + 上下层间整排玻璃媒体/VIP 包厢 + 顶棚前沿连续灯带 + 70% 满座红白看台氛围 |
| **T2** | 冠军拱顶球场 | 宏伟双层全环抱专业碗形球场 + 大跨度流线型暖白/深绿拱形钢架穹顶 + 密集高空泛光灯阵 + 85% 满座看台与助威横幅 |
| **T1** | 超级联赛圣殿 | 三层超级碗传奇殿堂 + 标志性暖白与 `#D8A842` 冠军金几何穹顶天幕 + 环场 LED 广告带 + 95%+ 满座红金荣耀氛围 |

---

## 四、外场立面图 Prompt 清单（`bg_portal_stadium_t7..t1`，21:9）

> 统一前缀（每条已包含）：`Ultra-wide 21:9 architectural sports illustration, PITCH PRINT graphic novel style, Franco-Belgian ligne claire crisp #111412 black ink outlines, flat 2-tone cel shading, vintage sports print halftone texture and subtle paper grain. STRICT STRAIGHT-ON EYE-LEVEL FRONT ELEVATION CAMERA, zero perspective tilt.`

### T7 外场 (`bg_portal_stadium_t7`)
```text
Ultra-wide 21:9 architectural sports illustration, PITCH PRINT graphic novel style, Franco-Belgian ligne claire crisp #111412 black ink outlines, flat 2-tone cel shading, vintage sports print halftone texture and subtle paper grain. STRICT STRAIGHT-ON EYE-LEVEL FRONT ELEVATION CAMERA, zero perspective tilt. A dignified historic fallen-giant red-brick community football stadium (Tier 7) viewed from the entrance plaza. Centered aged red-brick arched facade and weathered dark-green (#112920) timber-and-iron single-tier roofed stand with faded crimson (#E03A2E) and cream (#F4EFE4) trim, slender old lattice steel floodlight poles, mature park trees extending naturally to the far left and far right edges without mirroring, clean clear sky above and calm dark slate entrance plaza at the bottom 18%. FIXED LED SCREEN SLOT: mounted completely flat and straight-on at the horizontal center (39% to 61% horizontally, 29.6% to 52.8% vertically) atop the central stand roof is a riveted cast-iron and aged-brass rectangular scoreboard frame with a COMPLETELY BLANK solid flat matte dark charcoal (#101815) screen interior, zero text, zero numbers, zero logos. --ar 21:9
```

### T6 外场 (`bg_portal_stadium_t6`)
```text
Ultra-wide 21:9 architectural sports illustration, PITCH PRINT graphic novel style, Franco-Belgian ligne claire crisp #111412 black ink outlines, flat 2-tone cel shading, vintage sports print halftone texture and subtle paper grain. STRICT STRAIGHT-ON EYE-LEVEL FRONT ELEVATION CAMERA, zero perspective tilt. A newly refurbished historic district football stadium (Tier 6) viewed from the front plaza. Freshly repainted red-brick and dark forest-green (#112920) steel-truss grandstand with crisp crimson (#E03A2E) and cream (#F4EFE4) club fascia stripes, neat corrugated steel roof canopy, upgraded four-column lattice floodlight towers flanking left and right, tidy brick perimeter walls and park trees extending naturally to both outer edges, clean clear sky above and neat dark stone plaza at bottom 18%. FIXED LED SCREEN SLOT: mounted completely flat and straight-on at the horizontal center (39% to 61% horizontally, 29.6% to 52.8% vertically) on the central roof truss is a dark forest-green steel lightbox frame with a COMPLETELY BLANK solid flat matte dark charcoal (#101815) screen interior, zero text, zero numbers. --ar 21:9
```

### T5 外场 (`bg_portal_stadium_t5`)
```text
Ultra-wide 21:9 architectural sports illustration, PITCH PRINT graphic novel style, Franco-Belgian ligne claire crisp #111412 black ink outlines, flat 2-tone cel shading, vintage sports print halftone texture and subtle paper grain. STRICT STRAIGHT-ON EYE-LEVEL FRONT ELEVATION CAMERA, zero perspective tilt. A solid lower-division professional football stadium (Tier 5) viewed straight-on from the front concourse. Expanded red-brick and concrete main grandstand with geometric steel roof trusses, crimson (#E03A2E) and cream (#F4EFE4) accents, visible main turnstile gates and glass-canopy club entrance, tall professional floodlight pylons, low flanking wings and trees extending naturally to the far left and right edges, clean clear sky above and calm dark plaza at bottom 18%. FIXED LED SCREEN SLOT: integrated completely flat and straight-on at the horizontal center (39% to 61% horizontally, 29.6% to 52.8% vertically) into the central roof fascia is a gunmetal steel professional scoreboard housing with a COMPLETELY BLANK solid flat matte dark charcoal (#101815) screen interior, zero text, zero digits. --ar 21:9
```

### T4 外场 (`bg_portal_stadium_t4`)
```text
Ultra-wide 21:9 architectural sports illustration, PITCH PRINT graphic novel style, Franco-Belgian ligne claire crisp #111412 black ink outlines, flat 2-tone cel shading, vintage sports print halftone texture and subtle paper grain. STRICT STRAIGHT-ON EYE-LEVEL FRONT ELEVATION CAMERA, zero perspective tilt. An expanded mid-tier professional football stadium (Tier 4) viewed straight-on. Wide concrete-and-steel main grandstand seamlessly connected to flanking side stands extending across the ultra-wide frame, bold deep pitch-green (#112920) structural beams accented with crimson (#E03A2E) and warm brass gold (#D8A842) stripes, high stadium floodlight towers rising into a clean clear sky, neat paved concourse at bottom 18%. FIXED LED SCREEN SLOT: mounted completely flat and straight-on at the horizontal center (39% to 61% horizontally, 29.6% to 52.8% vertically) on the upper roof beam is a wide dark-steel LED display housing with brass-gold top trim and a COMPLETELY BLANK solid flat matte dark charcoal (#101815) screen interior, zero text, zero graphics. --ar 21:9
```

### T3 外场 (`bg_portal_stadium_t3`)
```text
Ultra-wide 21:9 architectural sports illustration, PITCH PRINT graphic novel style, Franco-Belgian ligne claire crisp #111412 black ink outlines, flat 2-tone cel shading, vintage sports print halftone texture and subtle paper grain. STRICT STRAIGHT-ON EYE-LEVEL FRONT ELEVATION CAMERA, zero perspective tilt. A sleek modern two-tier professional football stadium (Tier 3) viewed straight-on. Double-deck cantilevered steel-and-glass main grandstand with continuous glass executive skyboxes, crisp roof-edge warm-white (#F4EFE4) and gold (#D8A842) trim, crimson (#E03A2E) architectural support columns, wide side wings extending naturally to both outer edges, spacious clear sky above and smooth dark plaza at bottom 18%. FIXED LED SCREEN SLOT: mounted completely flat and straight-on at the horizontal center (39% to 61% horizontally, 29.6% to 52.8% vertically) along the cantilevered roof fascia is a sleek modern dark-steel LED jumbotron frame with thin metallic bezel and a COMPLETELY BLANK solid flat matte dark charcoal (#101815) screen interior, zero text, zero numbers. --ar 21:9
```

### T2 外场 (`bg_portal_stadium_t2`)
```text
Ultra-wide 21:9 architectural sports illustration, PITCH PRINT graphic novel style, Franco-Belgian ligne claire crisp #111412 black ink outlines, flat 2-tone cel shading, vintage sports print halftone texture and subtle paper grain. STRICT STRAIGHT-ON EYE-LEVEL FRONT ELEVATION CAMERA, zero perspective tilt. A grand championship-level curved bowl football stadium (Tier 2) viewed straight-on. Monumental two-tier wrap-around arena crowned by a sweeping arched structural steel roof truss in cream-white (#F4EFE4) and deep forest green (#112920), dense banks of gleaming floodlights along the arch, prestige crimson (#E03A2E) and championship gold (#D8A842) facade accents extending across the full 21:9 width, clean clear sky above and dark stadium plaza at bottom 18%. FIXED LED SCREEN SLOT: suspended completely flat and straight-on at the horizontal center (39% to 61% horizontally, 29.6% to 52.8% vertically) from the central roof arch is a grand widescreen dark-metal LED jumbotron casing with a COMPLETELY BLANK solid flat matte dark charcoal (#101815) screen interior, zero text, zero graphics. --ar 21:9
```

### T1 外场 (`bg_portal_stadium_t1`)
```text
Ultra-wide 21:9 architectural sports illustration, PITCH PRINT graphic novel style, Franco-Belgian ligne claire crisp #111412 black ink outlines, flat 2-tone cel shading, vintage sports print halftone texture and subtle paper grain. STRICT STRAIGHT-ON EYE-LEVEL FRONT ELEVATION CAMERA, zero perspective tilt. An iconic world-class Super League cathedral football stadium (Tier 1) viewed straight-on. Monumental three-tier wrap-around arena topped with a sweeping architectural dome roof in warm cream (#F4EFE4) and championship gold (#D8A842) ribs, prestige crimson (#E03A2E) and gold heraldic facade colonnades extending naturally across the entire 21:9 frame, gleaming floodlight ring, clean clear sky above and grand dark stone plaza at bottom 18%. FIXED LED SCREEN SLOT: suspended completely flat and straight-on at the horizontal center (39% to 61% horizontally, 29.6% to 52.8% vertically) on the grand roof fascia is an ultra-slim dark-metallic suspended Super League LED jumbotron frame with a COMPLETELY BLANK solid flat matte dark charcoal (#101815) screen interior, zero text, zero logos. --ar 21:9
```

---

## 五、内场俯视图 Prompt 清单（`stadium_bowl_t7..t1`，21:9）

> 统一前缀（每条已包含）：`Top-down 90-degree overhead architectural sports illustration, PITCH PRINT graphic novel style, Franco-Belgian ligne claire crisp #111412 black ink outlines, flat 2-tone cel shading, vintage sports print halftone texture. STRICT STRAIGHT 90-DEGREE TOP-DOWN VIEW, zero perspective distortion. Centered manicured deep-green (#112920/#0A1A14) striped football pitch spanning 28.5% to 71.5% horizontally (43% width) and 19.5% to 82.0% vertically (62.5% height), with crisp symmetrical white chalk lines, center circle at (50%, 50.75%), penalty boxes, and goal nets.`

### T7 内场 (`stadium_bowl_t7`)
```text
Top-down 90-degree overhead architectural sports illustration, PITCH PRINT graphic novel style, Franco-Belgian ligne claire crisp #111412 black ink outlines, flat 2-tone cel shading, vintage sports print halftone texture. STRICT STRAIGHT 90-DEGREE TOP-DOWN VIEW, zero perspective distortion. Centered manicured deep-green (#112920/#0A1A14) striped football pitch spanning 28.5% to 71.5% horizontally (43% width) and 19.5% to 82.0% vertically (62.5% height), with crisp symmetrical white chalk lines, center circle at (50%, 50.75%), penalty boxes, and goal nets. Tier 7 historic community red-brick club ground: low aged red-brick perimeter walls, weathered timber-and-corrugated-iron stands with faded crimson (#E03A2E) and cream (#F4EFE4) trim on north, west, and east sides, two simple wooden dugouts on south touchline, four slender lattice floodlight poles at corners, and natural varied park trees, brick paths, and small parked vintage cars organically filling the wide outer left (0%-28.5%) and right (71.5%-100%) areas without mirroring or stretching. Zero players, zero text. --ar 21:9
```

### T6 内场 (`stadium_bowl_t6`)
```text
Top-down 90-degree overhead architectural sports illustration, PITCH PRINT graphic novel style, Franco-Belgian ligne claire crisp #111412 black ink outlines, flat 2-tone cel shading, vintage sports print halftone texture. STRICT STRAIGHT 90-DEGREE TOP-DOWN VIEW, zero perspective distortion. Centered manicured deep-green (#112920/#0A1A14) striped football pitch spanning 28.5% to 71.5% horizontally (43% width) and 19.5% to 82.0% vertically (62.5% height), with crisp symmetrical white chalk lines, center circle at (50%, 50.75%), penalty boxes, and goal nets. Tier 6 newly refurbished district stadium: freshly repainted red-brick walls and dark forest-green steel-truss single-tier stands with crisp crimson (#E03A2E) and cream (#F4EFE4) roof stripes on all four sides, neat static perimeter ad boards, small covered dugouts on south touchline, four upgraded lattice floodlight towers, and tidy paved paths, manicured hedges, and park trees naturally filling the outer left and right areas without mirroring or stretching. Zero players, zero text. --ar 21:9
```

### T5 内场 (`stadium_bowl_t5`)
```text
Top-down 90-degree overhead architectural sports illustration, PITCH PRINT graphic novel style, Franco-Belgian ligne claire crisp #111412 black ink outlines, flat 2-tone cel shading, vintage sports print halftone texture. STRICT STRAIGHT 90-DEGREE TOP-DOWN VIEW, zero perspective distortion. Centered manicured deep-green (#112920/#0A1A14) striped football pitch spanning 28.5% to 71.5% horizontally (43% width) and 19.5% to 82.0% vertically (62.5% height), with crisp symmetrical white chalk lines, center circle at (50%, 50.75%), penalty boxes, and goal nets. Tier 5 lower-division professional stadium: solid brick-and-concrete single-tier stands with geometric steel roof trusses on north, west, and east sides, continuous perimeter ad boards, modern glass-roofed dugouts and central players tunnel on south touchline, tall professional floodlight pylons, and clean outer concourse, brick walkways, and urban trees naturally filling the outer left and right areas without mirroring. Zero players, zero text. --ar 21:9
```

### T4 内场 (`stadium_bowl_t4`)
```text
Top-down 90-degree overhead architectural sports illustration, PITCH PRINT graphic novel style, Franco-Belgian ligne claire crisp #111412 black ink outlines, flat 2-tone cel shading, vintage sports print halftone texture. STRICT STRAIGHT 90-DEGREE TOP-DOWN VIEW, zero perspective distortion. Centered manicured deep-green (#112920/#0A1A14) striped football pitch spanning 28.5% to 71.5% horizontally (43% width) and 19.5% to 82.0% vertically (62.5% height), with crisp symmetrical white chalk lines, center circle at (50%, 50.75%), penalty boxes, and goal nets. Tier 4 mid-tier professional stadium: wide connected concrete-and-steel bowl stands wrapping around all four sides, deep pitch-green (#112920) roof beams accented with crimson (#E03A2E) and warm brass gold (#D8A842) stripes, vibrant seated crowd dots (60% density), tall corner floodlight towers, and wide paved outer stadium plaza with light landscaping naturally filling the outer left and right edges without mirroring. Zero players, zero text. --ar 21:9
```

### T3 内场 (`stadium_bowl_t3`)
```text
Top-down 90-degree overhead architectural sports illustration, PITCH PRINT graphic novel style, Franco-Belgian ligne claire crisp #111412 black ink outlines, flat 2-tone cel shading, vintage sports print halftone texture. STRICT STRAIGHT 90-DEGREE TOP-DOWN VIEW, zero perspective distortion. Centered manicured deep-green (#112920/#0A1A14) striped football pitch spanning 28.5% to 71.5% horizontally (43% width) and 19.5% to 82.0% vertically (62.5% height), with crisp symmetrical white chalk lines, center circle at (50%, 50.75%), penalty boxes, and goal nets. Tier 3 modern two-tier professional stadium: sleek cantilevered steel roofs with integrated warm-white (#F4EFE4) and gold (#D8A842) edge trim enclosing a double-deck four-sided bowl, colorful 75% full crowd stipple, continuous perimeter ad boards, sleek technical area dugouts, and wide stadium exterior concourse and access roads naturally extending to the far left and right edges without mirroring. Zero players, zero text. --ar 21:9
```

### T2 内场 (`stadium_bowl_t2`)
```text
Top-down 90-degree overhead architectural sports illustration, PITCH PRINT graphic novel style, Franco-Belgian ligne claire crisp #111412 black ink outlines, flat 2-tone cel shading, vintage sports print halftone texture. STRICT STRAIGHT 90-DEGREE TOP-DOWN VIEW, zero perspective distortion. Centered manicured deep-green (#112920/#0A1A14) checker-mown football pitch spanning 28.5% to 71.5% horizontally (43% width) and 19.5% to 82.0% vertically (62.5% height), with crisp symmetrical white chalk lines, center circle at (50%, 50.75%), penalty boxes, and goal nets. Tier 2 grand championship curved bowl stadium: monumental two-tier wrap-around arena topped with sweeping arched structural steel roof trusses in cream-white (#F4EFE4) and dark forest green (#112920), 85% full crimson-and-gold crowd dots, dense floodlight banks, LED perimeter ribbon, and wide architectural plaza aprons extending naturally to the far left and right edges without mirroring. Zero players, zero text. --ar 21:9
```

### T1 内场 (`stadium_bowl_t1`)
```text
Top-down 90-degree overhead architectural sports illustration, PITCH PRINT graphic novel style, Franco-Belgian ligne claire crisp #111412 black ink outlines, flat 2-tone cel shading, vintage sports print halftone texture. STRICT STRAIGHT 90-DEGREE TOP-DOWN VIEW, zero perspective distortion. Centered manicured deep-green (#112920/#0A1A14) checker-mown football pitch spanning 28.5% to 71.5% horizontally (43% width) and 19.5% to 82.0% vertically (62.5% height), with crisp symmetrical white chalk lines, center circle at (50%, 50.75%), penalty boxes, and goal nets. Tier 1 iconic world-class Super League cathedral arena: monumental three-tier continuous wrap-around stadium crowned by a sweeping geometric dome roof in warm cream (#F4EFE4) and championship gold (#D8A842) ribs, 95% full vibrant crowd stipple with crimson-and-gold banners, glowing LED perimeter ribbon, prestige floodlight ring, and grand stadium plaza apron extending cleanly to the far left and right edges without mirroring. Zero players, zero text. --ar 21:9
```
