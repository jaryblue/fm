# 《再开一局》季末剧场版 · 主线故事美术需求与生图提示词

> **适用范围**：季末结算双屏场景化重构（第 1 屏「全屏主线终章剧场」+ 第 2 屏「主帅赛后办公桌」），并统一替换最早一批与现行画风不符的 4 张 `story_*.webp`。
> **输出目录**：`apps/steam/assets/art/`（直接覆盖同名旧图或新增对应 `.webp` 文件）

---

## 一、画风锚点与交付规范

### 1. 风格参考垫图（Style Reference）
出图时请直接挂载项目内最新标杆主视觉作为风格参考：
- `apps/steam/assets/art/bg_title_00_veteran.webp`（人物墨线、光影比例、复古漫画质感标杆）
- `apps/steam/assets/art/bg_title_08_dynasty.webp`（高对比暗墨绿 + 暖金聚光灯 + 彩带动态构图标杆）

### 2. 核心视觉特征（PITCH PRINT 复古欧洲体育漫画印刷风）
- **线条**：粗犷利落的纯黑钢笔墨线勾边（bold hand-inked black outlines），配合硬朗的漫画交叉排线阴影（comic cross-hatching）。
- **色调**：严格收敛在四色系——深墨绿暗影 `#0B1A13`、暖黄铜/球场泛光金 `#E8B84B`、复古朱红点缀 `#C83E2B`、暖米白新闻纸高光 `#F4ECD8`。
- **纹理**：经典复古印刷网点（Ben-Day halftone dots）与轻微哑光报刊纸质感。
- **严禁风格**：拒绝光滑 3D 渲染、AI 写实厚涂、霓虹蓝橙赛博光污染、日系光滑赛璐璐二次元。

### 3. 尺寸、格式与构图安全区
- **画幅比例**：`16:9` 横版（推荐原图 `1920×1080` 或 `1280×720`，最终导出 `.webp`，单张体积建议控制在 `80KB ~ 180KB`）。
- **字幕安全区**：第 1 屏底部约 **25% 高度**将叠加电影终章字幕卡，人物面部与核心戏剧动作请置于画面**中上部**，底部自然压暗为深墨绿阴影或草坪暗部。
- **纯净画面**：画面内**不要出现任何文字、球衣号码字样、真实品牌 Logo 或水印**。

### 4. 通用负向词（Negative Prompt）
```text
photorealistic, 3D render, Unreal Engine, glossy anime, smooth digital airbrush, neon cyan-orange sci-fi glow, modern UI, text, letters, numbers, watermark, brand logos, distorted hands, extra limbs, blurry face
```

---

## 二、8 张主线双结局场景图（完整剧场版）

> 每条提示词已拼好统一画风后缀，**可直接整段复制使用**。

### 1. 逆袭故事 · 荣耀终章（新增）
- **文件名**：`story_underdog_glory.webp`
- **用途**：逆袭剧本达成冲级或夺冠时的第 1 屏全屏终章演出
- **画面说明**：雨夜灯光下的老旧社区球场，身着泥泞红白球衣的草根球员相拥冲向沸腾看台，围巾与金红彩带漫天飞舞，暖金泛光灯刺破雨雾。
- **完整 Prompt**：
```text
Underdog football players in mud-stained red and cream kits sprinting and hugging toward a packed rustic community stadium stand under pouring rain, warm golden floodlight beams cutting through mist, flying scarves and vermilion-gold confetti, ecstatic grassroots promotion celebration, dynamic wide-angle low shot, vintage European graphic novel sports illustration, bold hand-inked black outlines, dramatic comic cross-hatching and deep pitch-green (#0B1A13) shadows, warm amber-gold (#E8B84B) stadium floodlight rim lighting, subtle vermilion red (#C83E2B) and warm cream newsprint accents, classic Ben-Day halftone print texture, matte retro sports poster aesthetic, 16:9 widescreen cinematic composition, darker bottom 25% area for subtitle readability, no text, no watermark, no logos
```

### 2. 逆袭故事 · 开篇 / 未竟余韵（替换旧图）
- **文件名**：`story_underdog.webp`
- **用途**：逆袭剧本开局简报 + 未冲级/遗憾止步时的第 1 屏终章演出
- **画面说明**：黄昏雨后的泥泞社区球场铁丝网后，三名身穿旧红球衣的草根球员并肩而立，凝望远方地平线上灯火通明的顶级大球场。
- **完整 Prompt**：
```text
Three determined grassroots football players in worn red jerseys standing on a damp muddy community pitch behind a chain-link fence at dusk, looking toward distant glowing giant stadium floodlights on the horizon, underdog grit and quiet resolve, atmospheric wide shot, vintage European graphic novel sports illustration, bold hand-inked black outlines, dramatic comic cross-hatching and deep pitch-green (#0B1A13) shadows, warm amber-gold (#E8B84B) stadium floodlight rim lighting, subtle vermilion red (#C83E2B) and warm cream newsprint accents, classic Ben-Day halftone print texture, matte retro sports poster aesthetic, 16:9 widescreen cinematic composition, darker bottom 25% area for subtitle readability, no text, no watermark, no logos
```

### 3. 复仇故事 · 荣耀终章（新增）
- **文件名**：`story_revenge_glory.webp`
- **用途**：复仇剧本雪耻夺冠或压制宿敌时的第 1 屏全屏终章演出
- **画面说明**：德比终场哨响，场边穿深色风衣的主帅紧握右拳振臂咆哮，身后金色聚光灯下球员相拥狂欢，远处宿敌看台沉入死寂暗影。
- **完整 Prompt**：
```text
A football manager in a dark trench coat clenching his fist in fierce triumph on the touchline at the final whistle of a tense derby match, players celebrating in a warm golden spotlight behind him, silent darkened rival away stand in deep shadow, intense cathartic rivalry victory, vintage European graphic novel sports illustration, bold hand-inked black outlines, dramatic comic cross-hatching and deep pitch-green (#0B1A13) shadows, warm amber-gold (#E8B84B) stadium floodlight rim lighting, subtle vermilion red (#C83E2B) and warm cream newsprint accents, classic Ben-Day halftone print texture, matte retro sports poster aesthetic, 16:9 widescreen cinematic composition, darker bottom 25% area for subtitle readability, no text, no watermark, no logos
```

### 4. 复仇故事 · 开篇 / 未竟余韵（替换旧图）
- **文件名**：`story_revenge.webp`
- **用途**：复仇剧本开局简报 + 恩怨未了时的第 1 屏终章演出
- **画面说明**：狭窄阴冷的客队水泥球员通道，四分之三背影的队长紧握双拳，迎着前方刺眼暖光与敌对看台剪影迈步走出，身后更衣柜搭着红围巾。
- **完整 Prompt**：
```text
A tense football captain seen from a dramatic three-quarter back angle inside a narrow dark concrete away tunnel, fists clenched, stepping toward blinding warm stadium lights and hostile crowd silhouettes, red scarf draped over a locker behind, brooding derby revenge atmosphere, vintage European graphic novel sports illustration, bold hand-inked black outlines, dramatic comic cross-hatching and deep pitch-green (#0B1A13) shadows, warm amber-gold (#E8B84B) stadium floodlight rim lighting, subtle vermilion red (#C83E2B) and warm cream newsprint accents, classic Ben-Day halftone print texture, matte retro sports poster aesthetic, 16:9 widescreen cinematic composition, darker bottom 25% area for subtitle readability, no text, no watermark, no logos
```

### 5. 告别故事 · 荣耀终章（新增）
- **文件名**：`story_veteran_glory.webp`
- **用途**：老将告别剧本夺冠/冲级时的第 1 屏全屏终章演出
- **画面说明**：温暖夕阳洒满中圈草皮，鬓角微霜的老队长佩戴袖标单膝跪地轻抚草坪，抬头向鼓掌的看台挥手致意，看台上方高悬冠军旗帜。
- **完整 Prompt**：
```text
An aging veteran football captain with subtle grey hair and a captain armband kneeling on one knee at the center circle, gently touching the grass under warm golden sunset light, waving toward applauding stands with championship banners hanging high, bittersweet heroic farewell, vintage European graphic novel sports illustration, bold hand-inked black outlines, dramatic comic cross-hatching and deep pitch-green (#0B1A13) shadows, warm amber-gold (#E8B84B) stadium floodlight rim lighting, subtle vermilion red (#C83E2B) and warm cream newsprint accents, classic Ben-Day halftone print texture, matte retro sports poster aesthetic, 16:9 widescreen cinematic composition, darker bottom 25% area for subtitle readability, no text, no watermark, no logos
```

### 6. 告别故事 · 开篇 / 未竟余韵（替换旧图）
- **文件名**：`story_veteran.webp`
- **用途**：老将告别剧本开局简报 + 遗憾谢幕时的第 1 屏终章演出
- **画面说明**：赛后空荡安静的木质更衣室长椅，疲惫的老队长微微低头缓缓卸下队长袖标，脚边放着沾满草屑的旧皮球靴，一盏暖黄顶灯投下修长暗影。
- **完整 Prompt**：
```text
An exhausted veteran football captain sitting alone on a wooden locker room bench after a match, head slightly bowed as he slowly unwraps his captain armband beside muddy leather boots, single warm overhead lamp casting long dramatic shadows across quiet lockers, dignified twilight of a career, vintage European graphic novel sports illustration, bold hand-inked black outlines, dramatic comic cross-hatching and deep pitch-green (#0B1A13) shadows, warm amber-gold (#E8B84B) stadium floodlight rim lighting, subtle vermilion red (#C83E2B) and warm cream newsprint accents, classic Ben-Day halftone print texture, matte retro sports poster aesthetic, 16:9 widescreen cinematic composition, darker bottom 25% area for subtitle readability, no text, no watermark, no logos
```

### 7. 新星故事 · 荣耀终章（新增）
- **文件名**：`story_wonderkid_glory.webp`
- **用途**：青春风暴剧本夺冠/冲级时的第 1 屏全屏终章演出
- **画面说明**：金色聚光灯直照领奖台，一群身穿红衣的年轻青训小将簇拥在一起高举黄铜冠军奖杯，朱红与金色丝带在空中飞旋。
- **完整 Prompt**：
```text
A jubilant group of young academy football players in red kits hoisting a brass championship trophy together on a podium under a dramatic golden spotlight beam, vermilion and gold ribbons swirling through the air, fearless golden generation crowning moment, vintage European graphic novel sports illustration, bold hand-inked black outlines, dramatic comic cross-hatching and deep pitch-green (#0B1A13) shadows, warm amber-gold (#E8B84B) stadium floodlight rim lighting, subtle vermilion red (#C83E2B) and warm cream newsprint accents, classic Ben-Day halftone print texture, matte retro sports poster aesthetic, 16:9 widescreen cinematic composition, darker bottom 25% area for subtitle readability, no text, no watermark, no logos
```

### 8. 新星故事 · 开篇 / 未竟余韵（替换旧图）
- **文件名**：`story_wonderkid.webp`
- **用途**：青春风暴剧本开局简报 + 历练成长结局的第 1 屏终章演出
- **画面说明**：深夜薄雾笼罩的空旷训练场，独自加练的青训少年身披训练背心高速带球，高耸的暖黄泛光灯在他身后拉出修长剪影。
- **完整 Prompt**：
```text
A lone young academy footballer in a training bib dribbling a football across a quiet mist-covered training pitch late at night, tall warm floodlight tower casting a dramatic long shadow behind him, youth ambition and raw potential, moody wide composition, vintage European graphic novel sports illustration, bold hand-inked black outlines, dramatic comic cross-hatching and deep pitch-green (#0B1A13) shadows, warm amber-gold (#E8B84B) stadium floodlight rim lighting, subtle vermilion red (#C83E2B) and warm cream newsprint accents, classic Ben-Day halftone print texture, matte retro sports poster aesthetic, 16:9 widescreen cinematic composition, darker bottom 25% area for subtitle readability, no text, no watermark, no logos
```

---

## 三、编年史事件旧图翻新（4 张，覆盖 `Nov 22` 旧画风）

> 这 4 张图目前仍在 `Chronicles.ts` 与剧情弹窗 `StoryModal.ts` 中高频使用，旧版属于早期霓虹科幻 / 光滑日漫风，**强烈建议一并重绘覆盖**，彻底统一全游戏画风。

### 9. 保级泥潭 / 门线死守（覆盖旧图）
- **文件名**：`story_relegation.webp`
- **用途**：保级苦战编年史与绝境扑救剧情弹窗
- **画面说明**：倾盆大雨的保级生死战，红衣门将飞身横扑指尖极限封堵皮球，球门线泥水四溅，球门柱与远景看台隐没在深墨绿暗影中。
- **完整 Prompt**：
```text
A red-kit football goalkeeper making a desperate full-stretch fingertip save in pouring rain during a tense relegation battle, mud and water splashing off the goal line, dramatic low-angle action shot, vintage European graphic novel sports illustration, bold hand-inked black outlines, dramatic comic cross-hatching and deep pitch-green (#0B1A13) shadows, warm amber-gold (#E8B84B) stadium floodlight rim lighting, subtle vermilion red (#C83E2B) and warm cream newsprint accents, classic Ben-Day halftone print texture, matte retro sports poster aesthetic, 16:9 widescreen cinematic composition, darker bottom 25% area for subtitle readability, no text, no watermark, no logos
```

### 10. 青训基地 / 晨练新苗（覆盖旧图，移除旧版霓虹科幻锥筒）
- **文件名**：`story_academy.webp`
- **用途**：青训根基编年史与青训提拔剧情弹窗
- **画面说明**：清晨薄雾中的复古红砖青训基地草坪，几名年轻小将绕着老式橘红训练标志筒冲刺热身，远处老主帅抱着战术板在场边注视，暖金晨光破雾而出。
- **完整 Prompt**：
```text
Young academy football players in red and cream training kits sprinting around classic orange training cones on a misty grass training pitch at dawn, brick clubhouse and bare winter trees in the background, a veteran coach watching from the touchline with a clipboard, warm golden morning sunlight breaking through mist, vintage European graphic novel sports illustration, bold hand-inked black outlines, dramatic comic cross-hatching and deep pitch-green (#0B1A13) shadows, warm amber-gold (#E8B84B) rim lighting, subtle vermilion red (#C83E2B) and warm cream newsprint accents, classic Ben-Day halftone print texture, matte retro sports poster aesthetic, 16:9 widescreen cinematic composition, darker bottom 25% area for subtitle readability, no text, no watermark, no logos
```

### 11. 豪门挖角 / 球探密约（覆盖旧图）
- **文件名**：`story_poach.webp`
- **用途**：豪门挖角拉锯战编年史与转会风波弹窗
- **画面说明**：雨夜球场外停着一辆黑色复古轿车，穿风衣的球探将一份带蜡封的转会报价文件递给年轻球员，昏黄路灯下两人的影子被拉得很长。
- **完整 Prompt**：
```text
Outside a rainy stadium gate under a warm yellow streetlamp at night, a scout in a trench coat and fedora handing a sealed transfer contract envelope to a young footballer beside a dark vintage sedan, long dramatic shadows on wet cobblestones, tense football poaching intrigue, vintage European graphic novel sports illustration, bold hand-inked black outlines, dramatic comic cross-hatching and deep pitch-green (#0B1A13) shadows, warm amber-gold (#E8B84B) rim lighting, subtle vermilion red (#C83E2B) and warm cream newsprint accents, classic Ben-Day halftone print texture, matte retro sports poster aesthetic, 16:9 widescreen cinematic composition, darker bottom 25% area for subtitle readability, no text, no watermark, no logos
```

### 12. 战术大师 / 深夜推演（覆盖旧图）
- **文件名**：`story_tactician.webp`
- **用途**：战术大师之路编年史与临场变阵突破弹窗
- **画面说明**：深夜主帅办公室，一盏黄铜台灯照亮铺满阵型棋子与粉笔连线的绿呢战术板，桌边放着半杯黑咖啡与旧比赛笔记，主帅伏案推演。
- **完整 Prompt**：
```text
Inside a quiet manager's office late at night, a football tactician leaning over a green felt magnetic tactics board covered with wooden player tokens and chalk arrows under a warm brass desk lamp, half-empty ceramic coffee mug and old match notes beside him, intense strategic focus, vintage European graphic novel sports illustration, bold hand-inked black outlines, dramatic comic cross-hatching and deep pitch-green (#0B1A13) shadows, warm amber-gold (#E8B84B) rim lighting, subtle vermilion red (#C83E2B) and warm cream newsprint accents, classic Ben-Day halftone print texture, matte retro sports poster aesthetic, 16:9 widescreen cinematic composition, darker bottom 25% area for subtitle readability, no text, no watermark, no logos
```

---

## 四、可选加配：第 2 屏主帅办公桌底图（1 张）

### 13. 主帅赛后办公桌场景底图（可选）
- **文件名**：`bg_manager_desk.webp`
- **用途**：第 2 屏「主帅赛后办公桌」全屏背景（桌面左铺《绿茵快报》赛季特刊、右上放支票与 3 选 1 锦囊、右下角压记忆明信片）。
- **构图要求**：画面中央 75% 保持干净平整的深墨绿桌垫与深胡桃木纹理，装饰物件（台灯、哨子、粉笔）仅放在四角边缘，避免与界面上的报纸/票卡打架。
- **完整 Prompt**：
```text
Top-down slightly angled view of a vintage football manager's dark walnut wooden desk with a classic deep forest-green felt blotter mat in the center, warm brass banker's lamp glow from the top left corner, subtle tactical chalk pencil and old brass whistle resting at the far edge, clean uncluttered central workspace surface, vintage European graphic novel illustration, bold ink outlines, warm amber-gold (#E8B84B) and deep pitch-green (#0B1A13) palette, classic Ben-Day halftone print texture, 16:9 widescreen, no text, no paper sheets, no watermark
```

---

## 五、交付验收清单

- [ ] `apps/steam/assets/art/story_underdog_glory.webp`（16:9，无文字）
- [ ] `apps/steam/assets/art/story_underdog.webp`（16:9，覆盖旧图）
- [ ] `apps/steam/assets/art/story_revenge_glory.webp`（16:9，无文字）
- [ ] `apps/steam/assets/art/story_revenge.webp`（16:9，覆盖旧图）
- [ ] `apps/steam/assets/art/story_veteran_glory.webp`（16:9，无文字）
- [ ] `apps/steam/assets/art/story_veteran.webp`（16:9，覆盖旧图）
- [ ] `apps/steam/assets/art/story_wonderkid_glory.webp`（16:9，无文字）
- [ ] `apps/steam/assets/art/story_wonderkid.webp`（16:9，覆盖旧图）
- [ ] `apps/steam/assets/art/story_relegation.webp`（16:9，覆盖旧图）
- [ ] `apps/steam/assets/art/story_academy.webp`（16:9，覆盖旧图）
- [ ] `apps/steam/assets/art/story_poach.webp`（16:9，覆盖旧图）
- [ ] `apps/steam/assets/art/story_tactician.webp`（16:9，覆盖旧图）
- [ ] `apps/steam/assets/art/bg_manager_desk.webp`（可选，16:9，中央留空平整）
