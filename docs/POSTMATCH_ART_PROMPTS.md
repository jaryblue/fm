# 《再开一局》赛后 3 选 1 ＆ 12 圣遗物美术出图提示词规范

> **版本**：PITCH PRINT v1.0（赛后奖励改版 ＆ 圣遗物 8 → 12 扩展批次）  
> **出图规模**：**21 张全新增透明底贴纸图** + **3 张存量盲盒封皮抠图（附可选重绘 Prompt）**，总计 **24 个 PNG 文件**  
> **视觉基准参考图**：请先打开项目内已有贴纸 `apps/steam/assets/art/relics/relic_board_expand.png`，所有新图的描边粗细、模切米白边框宽度、半调网点质感均以该图为统一标尺。

---

## 一、全局美术规范（Style Bible — 出图前必读）

### 1. 画风定位
- **核心风格**：PITCH PRINT v1.0 复古体育报刊印刷漫画 × 模切乙烯基贴纸（Vintage Football Zine Risograph Print / Die-Cut Vinyl Sticker）。
- **线条与光影**：粗黑硬墨线描边（`#111412`），平面二色调塞璐璐上色（Flat 2-tone cel shading），暗部与高光可叠加轻微复古印刷半调网点（subtle Ben-Day halftone dots）；**严禁 3D 渲染、玻璃拟态、柔焦霓虹渐变、写实照片质感**。
- **模切贴纸边框（关键一致性）**：主体外围必须包裹一圈**较粗的暖报刊米白边框 `#F4EFE4`**（模切贴纸白边），米白边最外缘带 1 层细黑墨线 `#111412` 勾边（可附极轻微的右下偏移硬阴影），确保贴在深绿球场底或米白卡片底上都有极强轮廓分离度。
- **文字红线**：画面内**严禁出现任何英文单词、汉字、数字或乱码伪文字**（`relic_captain_armband.png` 队长袖标上的单个清晰字母 `C` 为唯一允许项，如模型难以稳定生成则直接改为五角星/双杠徽章）。

### 2. 项目固定色板（Palette）
| 色名 | Hex | 用途 |
| :--- | :--- | :--- |
| 球场深绿 Pitch Deep | `#0A1A14` | 深色基底、阴影填充、AI 生图时的建议隔离底色 |
| 球场中绿 Pitch Mid | `#112920` | 战术板、球衣、暗绿道具 |
| 报刊米白 Newsprint Cream | `#F4EFE4` | **统一模切贴纸外边框**、纸张/羊皮纸/高光 |
| 硬黑墨线 Hard Ink | `#111412` | 所有外轮廓线、硬阴影、结构线 |
| 球场红 Stadium Red | `#E03A2E` | 进攻、博弈、契约蜡封、围巾、封条 |
| 奖杯金 Trophy Gold | `#D8A842` | 圣遗物金属件、奖杯、徽章、哨子、罗盘 |
| 荧光草绿 Lime Accent | `#C8F230` | 化学连线电流、高光能量、选中/激活动效色 |
| 钴蓝 / 紫罗兰（辅助） | `#2B6BE6` / `#7C3AED` | 防守/奇遇/草根紫色圣遗物点缀 |

### 3. 尺寸、构图与抠图交付标准
- **成品规格**：`512 × 512 px`（`1:1`），**透明背景 PNG（RGBA 32-bit）**，单张体积建议压缩至 `60 KB – 180 KB`（TinyPNG / pngquant 无损或高质量压缩）。
- **构图边距**：完整贴纸（含 `#F4EFE4` 米白模切边框）需居中放置，四周保留 **10%–12% 透明安全留白**，严禁贴边裁切。
- **AI 生图抠图技巧**：
  - 切忌在纯白背景上生成（`#FFFFFF` 会与 `#F4EFE4` 暖白贴纸边粘连，极难抠图）。
  - 下方所有 Prompt 已默认指定 `isolated on a solid flat dark charcoal #181818 background`，出图后用 PS / 剪映 / remove.bg / Bria RMBG 一键去底即可干净保留 `#F4EFE4` 贴纸外框。

### 4. 通用 Prompt 前后缀（可直接拼接复用）
- **通用风格后缀（Style Suffix）**：
  ```text
  vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```
- **全局反向提示词（Global Negative Prompt，每张图必填）**：
  ```text
  3d render, unreal engine, octane render, photorealistic, photography, cyberpunk, neon purple, blue sci-fi hologram, glossy plastic, soft airbrushed gradients, fantasy RPG armor, chibi, super deformed, anime moe, blurry, watermark, signature, extra limbs, distorted football, messy text, garbled letters, readable words, low contrast, cropped edges, white background
  ```

---

## 二、模块 1：存量 3 张盲盒封皮处理（抠图 / 可选重绘）

> **存放目录**：`apps/steam/assets/art/`  
> **说明**：项目里已有 `pack_recruit.jpg`、`pack_perk.jpg`、`pack_tactics.jpg`（不透明矩形 JPG）。**最低成本做法**是直接对原图主体抠图去底 + 外加 `#F4EFE4` 模切贴纸边并导出 `512×512` 透明 PNG；**若希望 10 个盲盒封皮质感 100% 统一**，可用下方可选 Prompt 重新生成。

| 序号 | 输出文件名 | 对应奖励类别 | 建议处理方式 |
| :---: | :--- | :--- | :--- |
| S1 | `pack_recruit.png` | `player`（新援盲盒） | 抠除原 `pack_recruit.jpg` 背景 + 加米白贴纸边，或用下方 Prompt 重绘 |
| S2 | `pack_perk.png` | `season_perk`（赛季词条盲盒） | 抠除原 `pack_perk.jpg` 背景 + 加米白贴纸边，或用下方 Prompt 重绘 |
| S3 | `pack_tactics.png` | `stat_boost`（单体特训盲盒） | 抠除原 `pack_tactics.jpg` 背景 + 加米白贴纸边，或用下方 Prompt 重绘 |

- **S1 `pack_recruit.png`（可选重绘 Prompt）**：
  ```text
  A sealed vintage foil football player card booster pack tilted at a dynamic angle, crimson red #E03A2E and deep pitch green #112920 geometric stripes, gold #D8A842 crest emblem silhouette in the center with a classic black-and-white soccer ball icon, jagged crimped top and bottom foil edges, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```
- **S2 `pack_perk.png`（可选重绘 Prompt）**：
  ```text
  A sealed vintage stadium tactic perk booster pack tilted slightly, royal cobalt blue #2B6BE6 and deep green #0A1A14 chevron stripes, bright lime #C8F230 lightning bolt and laurel wreath emblem in the center, metallic gold #D8A842 crimped tear-strip top edge, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```
- **S3 `pack_tactics.png`（可选重绘 Prompt）**：
  ```text
  A sealed retro sports training booster packet angled dynamically, trophy gold #D8A842 and dark pitch green #112920 diagonal stripes, bold icon of a classic stopwatch and upward arrow badge in the center, red #E03A2E tear-notch tab at the top corner, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

---

## 三、模块 2：7 张全新增盲盒封皮贴纸（未翻开卡面）

> **存放目录**：`apps/steam/assets/art/`  
> **设计要点**：7 张全部做成「密封卡包 / 档案袋 / 信封」形态，但通过**轮廓变化 + 主色调 + 中央徽标**一眼区分 7 种奖励类型，与翻开后的道具图形成“拆包前 → 拆包后”的爽感反差。

### 1. `pack_relic.png` — 星盘圣物 / 附魔盲盒（`craft_card`）
- **画面简报**：黑底烫金的复古硬壳圣物封袋，中央印着金色六边形足球星盘徽记，封口处有亮眼荧光绿 `#C8F230` 撕拉条。
- **英文 Prompt**：
  ```text
  A luxury sealed vintage collector booster pack tilted dynamically, deep obsidian green #0A1A14 matte wrapper with ornate trophy gold #D8A842 geometric linework, glowing hexagonal astrolabe star emblem with a stylized football core in the center, bright lime #C8F230 serrated tear strip along the top edge, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

### 2. `pack_line.png` — 整线共振强化盲盒（`line_boost`）
- **画面简报**：深绿战术板配色的卡包，封面画着三条并列推进的荧光绿 `#C8F230` 阵型箭头与三枚战术磁扣，体现“锋/中/后整条战线联动”。
- **英文 Prompt**：
  ```text
  A sealed vintage tactical formation card pack angled cleanly, pitch green #112920 wrapper with crisp chalk-white pitch line grid pattern, three bold parallel lime green #C8F230 upward formation arrows connecting three circular tactical tokens in the center, gold #D8A842 crimped foil edges, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

### 3. `pack_chemistry.png` — 化学连线盲盒（`chemistry_forge`）
- **画面简报**：荧光绿与深绿拼色的卡包，中央是两个互锁的六边形链环（带电弧火花），象征双人羁绊连线。
- **英文 Prompt**：
  ```text
  A sealed retro sports synergy booster pack tilted dynamically, vibrant lime #C8F230 and deep pitch green #0A1A14 split geometric design, bold emblem of two interlocking hexagonal chain links sparking with crisp electric bolts in the center, stadium red #E03A2E accent corner tab, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

### 4. `pack_gamble.png` — 风险博弈盲盒（`gamble`）
- **画面简报**：红黑斜纹警示感卡包，中央是复古双骰子与金色筹码/闪电徽记，一看就是高风险高回报的博弈包。
- **英文 Prompt**：
  ```text
  A high-stakes sealed vintage mystery pack angled dramatically, stadium red #E03A2E and hard ink black #111412 diagonal hazard stripes, bold central emblem of two classic tumbling dice and a gold #D8A842 star coin with crisp comic spark lines, serrated foil edges, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

### 5. `pack_pact.png` — 更衣室双刃契约盲盒（`tactical_pact`）
- **画面简报**：报刊米白牛皮纸质感的机密信封，用深红 `#E03A2E` 蜡封印章封口，封口旁压着一枚交叉双箭头/双刃徽记，体现“增益与代价并存”。
- **英文 Prompt**：
  ```text
  A sealed vintage kraft cream #F4EFE4 confidential locker-room envelope tilted at a slight angle, closed with a bold stadium red #E03A2E wax seal stamped with a double-edged crossed chevron icon, dark ink #111412 diagonal security border stripes and a gold #D8A842 brass paperclip on the corner, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

### 6. `pack_trait.png` — 临时徽章锻造盲盒（`trait_forge`）
- **画面简报**：紫金配色的金属感盲盒封袋，中央是一枚五角星盾牌徽章和锻造锤/星芒图标，代表特质锻造。
- **英文 Prompt**：
  ```text
  A sealed vintage badge collector packet angled cleanly, deep violet #7C3AED and trophy gold #D8A842 ornate geometric frame, bold central emblem of a faceted gold star shield crest with crisp metallic glint sparks, crimped top and bottom foil edges, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

### 7. `pack_event.png` — 更衣室奇遇盲盒（`event`）
- **画面简报**：复古球场牛皮档案袋（带红绳绕扣），夹着一张露出一角的战术剪贴纸，中央是醒目的金色问号盾徽，体现随机奇遇事件。
- **英文 Prompt**：
  ```text
  A sealed vintage manila football dossier folder tied with a stadium red #E03A2E string button closure, deep pitch green #112920 and cobalt #2B6BE6 corner tab accents, bold trophy gold #D8A842 shield emblem featuring a clean question mark silhouette in the center, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

---

## 四、模块 3：4 张全新增草根紫色圣遗物贴纸（8 → 12 扩展）

> **存放目录**：`apps/steam/assets/art/relics/`  
> **设计要点**：严格对齐同目录已有 8 张圣遗物（参考 `relic_board_expand.png`），突出**草根足球的烟火气与实用装备感**，点缀少量紫罗兰 `#7C3AED` 或奖杯金 `#D8A842` 强化「圣遗物」稀缺识别度。

### 8. `relic_home_crowd.png` — 社区啦啦队（主场氛围圣遗物）
- **画面简报**：复古红白手提扩音大喇叭 + 缠绕的绿红条纹球迷围巾 + 挥舞的三角形社区队旗，带漫画声波弧线。
- **英文 Prompt**：
  ```text
  A classic retro stadium handheld megaphone wrapped in a striped stadium red #E03A2E and deep green #112920 supporter football scarf, crossed with a fluttering gold #D8A842 triangular pennant flag and crisp comic soundwave arcs radiating from the horn, subtle violet #7C3AED ribbon accent, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

### 9. `relic_allweather_boots.png` — 全天候铁钉鞋（雨战/高强度圣遗物）
- **画面简报**：一双经典的复古黑皮三道杠铁钉足球靴（露出鞋底闪亮的金色金属鞋钉），周围伴随清爽的雨滴与荧光绿 `#C8F230` 速度闪电线。
- **英文 Prompt**：
  ```text
  A pair of classic vintage leather football cleats angled to clearly show gleaming metallic trophy gold #D8A842 screw-in studs on the sole, crisp stadium red #E03A2E and cream #F4EFE4 stripes on the dark boot, dynamic stylized cobalt #2B6BE6 raindrops and a sharp lime #C8F230 speed bolt around the heel, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

### 10. `relic_scout_wire.png` — 球探密电（转会/刷新圣遗物）
- **画面简报**：一副挂着皮带的复古球探双筒望远镜，镜头反光呈荧光绿，下方压着一张折角电报纸条（仅有抽象折线与红章，无文字）与复古无线电波弧线。
- **英文 Prompt**：
  ```text
  A pair of classic vintage field scout binoculars with gleaming lime #C8F230 tinted lenses and a dark ink #111412 leather strap, resting over a folded cream #F4EFE4 telegram slip marked with abstract dashed lines and a small stadium red #E03A2E circular stamp, crisp gold #D8A842 radio signal arcs above, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

### 11. `relic_captain_armband.png` — 草根队长袖标（领袖/核心圣遗物）
- **画面简报**：醒目的荧光绿与球场红拼色布面队长袖标（正中饰金色五角星/双杠徽章，避免 AI 出字翻车；若人工手绘可画清晰大写 `C`），旁挂一枚系着红绳的金色金属裁判哨。
- **英文 Prompt**：
  ```text
  A bold athletic football captain armband in vibrant lime #C8F230 and stadium red #E03A2E horizontal stripes featuring a crisp trophy gold #D8A842 five-point star shield emblem in the center, paired with a gleaming vintage gold metal coach whistle on a looped dark green #112920 lanyard, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

---

## 五、模块 4：10 张全新增翻开奖励卡 ＆ 赛季词条专属贴纸

> **存放目录**：`apps/steam/assets/art/rewards/`  
> **设计要点**：用于赛后 3 选 1 卡片**翻开后**的正面主视觉插画，直接替换原本粗糙的代码几何图标，让每一种奖励翻牌瞬间都有强烈的“抽到实打实道具”的仪式感。

### A. 7 张通用/专项翻开奖励贴纸

### 12. `v6_borrow_fusion.png` — 跨界奇点借用（高光稀有奖励）
- **画面简报**：散发荧光绿与金色光芒的六边形星盘奇点核心，两侧咬合着深绿与红色的双战术齿轮，电弧连接两颗微型足球星核，代表“跨体系借用核心机制”。
- **英文 Prompt**：
  ```text
  A radiant hexagonal tactical astrolabe singularity core glowing in vibrant lime #C8F230 and trophy gold #D8A842, flanked by two interlocking deep green #112920 and stadium red #E03A2E mechanical tactical gears with crisp comic energy arcs linking two miniature soccer ball orbs, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

### 13. `reward_stat_boost.png` — 单体特训（`stat_boost`）
- **画面简报**：经典金属机械秒表 + 两个橙红色训练标志桶 + 一段荧光绿敏捷梯，带向上的漫画提速箭头，传达“单兵专项加练”。
- **英文 Prompt**：
  ```text
  A classic brass trophy gold #D8A842 mechanical stopwatch with crisp dial ticks, paired with two bright stadium red #E03A2E football training cones and a folded lime #C8F230 agility ladder segment, dynamic upward comic speed lines behind, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

### 14. `reward_line_boost.png` — 整线强化（`line_boost`）
- **画面简报**：斜角俯视的深绿迷你战术草皮板，三枚金色磁力球员棋子排成一排，被三条凌厉的荧光绿 `#C8F230` 协同推进箭头串联。
- **英文 Prompt**：
  ```text
  An angled miniature deep pitch green #112920 magnetic tactical chalkboard with crisp cream #F4EFE4 pitch lines, three trophy gold #D8A842 circular player magnets lined up in formation and linked by sweeping vibrant lime #C8F230 synchronized attack arrows, stadium red #E03A2E corner pins, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

### 15. `reward_trait_forge.png` — 临时徽章锻造（`trait_forge`）
- **画面简报**：一枚正在被金色铁砧/印章锤锻打成型的盾形星芒徽章，四周迸溅荧光绿与金色的漫画火花。
- **英文 Prompt**：
  ```text
  A gleaming trophy gold #D8A842 pentagonal star crest badge being forged on a compact dark ink #111412 jeweler anvil, struck by a retro brass engraving hammer with sharp comic sparks in lime #C8F230 and stadium red #E03A2E, subtle violet #7C3AED ribbon beneath the crest, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

### 16. `reward_tactical_pact.png` — 更衣室双刃契约（`tactical_pact`）
- **画面简报**：展开一半的报刊米白契约卷轴（纸面仅有抽象虚线与战术简图，无文字），压着一支黑金钢笔和一枚鲜红 `#E03A2E` 滴蜡印章。
- **英文 Prompt**：
  ```text
  A partially unfurled cream #F4EFE4 vintage parchment pact scroll showing only abstract geometric tactical markings and dashed lines, crossed by a sleek dark ink #111412 and gold #D8A842 fountain pen, sealed at the bottom corner with a dripping stadium red #E03A2E wax stamp, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

### 17. `reward_chemistry_forge.png` — 化学连线（`chemistry_forge`）
- **画面简报**：两件并列悬空的复古球衣剪影（一红一绿），之间由一道耀眼的荧光绿 `#C8F230` 传球弧线与金色闪电节点紧密相连。
- **英文 Prompt**：
  ```text
  Two stylized vintage football jerseys side by side—one stadium red #E03A2E and one deep pitch green #112920—connected by a bold glowing lime #C8F230 curved passing arc with a bright trophy gold #D8A842 electric spark node in the middle, dynamic comic motion lines, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

### 18. `reward_event_morale.png` — 更衣室奇遇（`event`）
- **画面简报**：复古更衣室道具组合——一个装满冰块与运动水壶的蓝白冰桶、一块夹着战术纸的木质夹板、一杯冒着热气的教练马克杯，氛围接地气且有故事感。
- **英文 Prompt**：
  ```text
  A charming cluster of vintage football locker-room items: a cobalt blue #2B6BE6 physio ice bucket holding a cream #F4EFE4 sports water bottle, a wooden coach tactical clipboard with a red #E03A2E clip, and a steaming ceramic coffee mug in deep green #112920 with gold #D8A842 rim, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

---

### B. 3 张赛季词条分支专属贴纸（`season_perk` 按攻/防/控分流）

### 19. `perk_attack.png` — 进攻系赛季词条
- **画面简报**：一颗拖着球场红 `#E03A2E` 与奖杯金 `#D8A842` 漫画火焰尾迹的复古皮质足球，正轰穿球门网一角，视觉爆发力极强。
- **英文 Prompt**：
  ```text
  A classic stitched black-and-white vintage soccer ball blasting forward with sharp stylized comic flame trails in stadium red #E03A2E and trophy gold #D8A842, ripping dynamically through a section of crisp cream #F4EFE4 goal net with bold impact speed lines, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

### 20. `perk_defense.png` — 防守系赛季词条
- **画面简报**：一面深绿配钴蓝的铆钉钢铁盾牌，前方交错摆着一双高对比度的复古门将手套，稳重硬朗。
- **英文 Prompt**：
  ```text
  A sturdy riveted pitch green #112920 and cobalt blue #2B6BE6 iron defensive crest shield trimmed with trophy gold #D8A842 bolts, fronted by a pair of bold classic goalkeeper gloves in cream #F4EFE4 and stadium red #E03A2E blocking stance, crisp comic glint lines, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

### 21. `perk_control.png` — 控制/节奏系赛季词条
- **画面简报**：一枚精密的黄铜复古战术罗盘，与一根摆动中的荧光绿 `#C8F230` 节拍器指针叠合，象征掌控比赛节奏与空间。
- **英文 Prompt**：
  ```text
  An ornate vintage brass trophy gold #D8A842 tactical compass with a deep pitch green #112920 dial face, combined with a crisp swinging lime #C8F230 metronome pendulum needle and clean geometric orbit arcs symbolizing rhythm and field control, vintage football editorial print illustration, die-cut vinyl sticker design, thick warm cream #F4EFE4 die-cut sticker border with thin crisp #111412 ink outer hairline, bold clean #111412 black ink outlines, flat 2-tone cel shading, subtle retro halftone Ben-Day dot texture, centered composition with 12% margin, zero text, no letters, no numbers, isolated on a solid flat dark charcoal #181818 background
  ```

---

## 六、最终交付清单与 QA 验收红线

### 1. 文件命名与落盘路径清单（共 24 个 PNG）

| 分类 | 文件路径 | 规格 | 性质 |
| :--- | :--- | :--- | :--- |
| 存量盲盒（3） | `apps/steam/assets/art/pack_recruit.png` | `512×512` 透明 PNG | 抠图 / 可选重绘 |
| 存量盲盒（3） | `apps/steam/assets/art/pack_perk.png` | `512×512` 透明 PNG | 抠图 / 可选重绘 |
| 存量盲盒（3） | `apps/steam/assets/art/pack_tactics.png` | `512×512` 透明 PNG | 抠图 / 可选重绘 |
| 新增盲盒（7） | `apps/steam/assets/art/pack_relic.png` | `512×512` 透明 PNG | 全新增 |
| 新增盲盒（7） | `apps/steam/assets/art/pack_line.png` | `512×512` 透明 PNG | 全新增 |
| 新增盲盒（7） | `apps/steam/assets/art/pack_chemistry.png` | `512×512` 透明 PNG | 全新增 |
| 新增盲盒（7） | `apps/steam/assets/art/pack_gamble.png` | `512×512` 透明 PNG | 全新增 |
| 新增盲盒（7） | `apps/steam/assets/art/pack_pact.png` | `512×512` 透明 PNG | 全新增 |
| 新增盲盒（7） | `apps/steam/assets/art/pack_trait.png` | `512×512` 透明 PNG | 全新增 |
| 新增盲盒（7） | `apps/steam/assets/art/pack_event.png` | `512×512` 透明 PNG | 全新增 |
| 新增圣遗物（4） | `apps/steam/assets/art/relics/relic_home_crowd.png` | `512×512` 透明 PNG | 全新增 |
| 新增圣遗物（4） | `apps/steam/assets/art/relics/relic_allweather_boots.png` | `512×512` 透明 PNG | 全新增 |
| 新增圣遗物（4） | `apps/steam/assets/art/relics/relic_scout_wire.png` | `512×512` 透明 PNG | 全新增 |
| 新增圣遗物（4） | `apps/steam/assets/art/relics/relic_captain_armband.png` | `512×512` 透明 PNG | 全新增 |
| 翻开奖励（7） | `apps/steam/assets/art/rewards/v6_borrow_fusion.png` | `512×512` 透明 PNG | 全新增 |
| 翻开奖励（7） | `apps/steam/assets/art/rewards/reward_stat_boost.png` | `512×512` 透明 PNG | 全新增 |
| 翻开奖励（7） | `apps/steam/assets/art/rewards/reward_line_boost.png` | `512×512` 透明 PNG | 全新增 |
| 翻开奖励（7） | `apps/steam/assets/art/rewards/reward_trait_forge.png` | `512×512` 透明 PNG | 全新增 |
| 翻开奖励（7） | `apps/steam/assets/art/rewards/reward_tactical_pact.png` | `512×512` 透明 PNG | 全新增 |
| 翻开奖励（7） | `apps/steam/assets/art/rewards/reward_chemistry_forge.png` | `512×512` 透明 PNG | 全新增 |
| 翻开奖励（7） | `apps/steam/assets/art/rewards/reward_event_morale.png` | `512×512` 透明 PNG | 全新增 |
| 赛季词条（3） | `apps/steam/assets/art/rewards/perk_attack.png` | `512×512` 透明 PNG | 全新增 |
| 赛季词条（3） | `apps/steam/assets/art/rewards/perk_defense.png` | `512×512` 透明 PNG | 全新增 |
| 赛季词条（3） | `apps/steam/assets/art/rewards/perk_control.png` | `512×512` 透明 PNG | 全新增 |

### 2. 验收红线（5 项逐张检查）
1. **真透明底无脏边**：放到深绿 `#0A1A14` 和米白 `#F4EFE4` 两种底色上检查，边缘无残余灰边、白边锯齿或半透明污渍。
2. **米白模切边粗细统一**：24 张图并排平铺时，外圈 `#F4EFE4` 贴纸白边与 `#111412` 外黑线粗细与参考图 `relic_board_expand.png` 视觉一致。
3. **绝对无乱码文字**：不得出现 AI 生成的伪英文、扭曲汉字或无意义数字。
4. **构图居中不裁切**：四角留白充足（约 10%–12%），无任何贴纸边角被画布边缘切断。
5. **色彩克制合规**：整体遵循 PITCH PRINT v1.0 复古印刷感，不出现赛博霓虹光污染或 3D 塑料高光。
