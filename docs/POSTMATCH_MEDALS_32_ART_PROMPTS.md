# 《再开一局》赛后战术高光勋章 32 枚美术出图提示词手册（方案 B · 4 张 4×2 图集）

> **适用界面**：方案 B 赛后复盘左栏 **「战后荣誉台」**（单场展示 1~3 枚 `56×56px` 大尺寸复古珐琅勋章卡片，后续荣誉陈列室展示 `72×72px`）。  
> **风格完全对齐**：[STEP4_TRAIT_BADGES_ART_PROMPTS.md](./STEP4_TRAIT_BADGES_ART_PROMPTS.md) 与 [INFRA_64_STICKER_ART_PROMPTS.md](./INFRA_64_STICKER_ART_PROMPTS.md) 的 **PITCH PRINT v1.0** 欧式体育画报 / 孔版印刷（Risograph）复古珐琅模切贴纸规范。  
> **出图量**：仅需生成 **4 张 `4×2` 拼图**（每张 `2048×1024`，`2:1`），放入 `apps/steam/assets/art/medal_sheets/sheet_postmatch_medals_1..4.png`，即可通过自动切图脚本一键品红抠底输出全部 **32 张 `256×256` 透明 `.webp`**。

---

## 0. 全局视觉锚点与生成参数（必读）

- **参考图挂载（强烈推荐）**：生成 4 张图集时，在生图工具中同时挂载以下游戏现有素材作为画风锚点，确保线宽、色温与模切白边 100% 统一：
  - `apps/steam/assets/art/relics/relic_board_expand.webp`（**暖米白模切外边 `#F4EFE4` + 细深墨外切线 `#111412`** 锚点）
  - `apps/steam/assets/art/traits/` 下任意 2~3 张现有特质徽章（**粗墨线、哑光黄铜金 `#E5B84B` / 深松绿 `#0A1A14` / 朱红 `#E03A2E` / 钴蓝 `#2563EB` 配色与平涂印刷质感**锚点）
- **为什么采用「一体成形复古珐琅章」而非「底座+图标分离」**：
  - 球员特质标在球场上仅 `24×24px` 且存在「银→金」同形升级需求，适合底座分离；
  - 赛后勋章在方案 B 荣誉台以 **`56×56px` 大徽章**登场，每枚都是独立收藏品（盾徽、月桂圆章、丝带勋章、八角珐琅别针、奖花徽章等），外轮廓各具特色，玩家连续打完 30 场也不会审美疲劳。
- **画幅与抠底背景**：
  - 比例 `2:1`（推荐 `2048×1024`），整齐 **4 列 × 2 行** 排布，单元格之间留足宽阔空白，**绝不画网格线或分隔框**。
  - 统一使用 **纯品红单色背景 `#FF00FF`**（与 `INFRA_64_STICKER_ART_PROMPTS.md` 最新管线一致）：勋章内部大量使用深松绿 `#0A1A14` 与粗墨线 `#111412`，纯品红底可实现零误伤的完美边缘抠除。
- **三档金属视觉分层（与程序端边框/光效联动）**：
  - **传奇金章（Gold）**：哑光黄铜金 `#E5B84B` / 古铜暗部 `#B47B1B` 外框 + 深松绿 `#0A1A14` 或朱红 `#E03A2E` 珐琅底 + 暖象牙白 `#F4EFE4` 主图腾 + 月桂叶/垂尾丝带。
  - **战术银章（Silver）**：哑光拉丝银 `#CBD5E1` / 钢灰 `#64748B` 外框 + 复古钴蓝 `#2563EB` 或深松绿 `#0A1A14` 珐琅底 + 暖象牙白 `#F4EFE4` 与点缀金 `#D8A842`。
  - **血性铜/朱红章（Grit / Valiant）**：古铜 `#B47B1B` 与朱红 `#E03A2E` 外框 + 炭黑 `#111412` 或深松绿 `#0A1A14` 珐琅底 + 暖米白 `#F4EFE4` 主图腾（用于逆境、铁血与「虽败犹荣」情绪补偿勋章，体面、热血而不灰暗）。
- **硬性红线（严禁违规）**：
  - **零文字、零数字、零字母**（如「读秒绝杀」画表盘指针压哨爆裂，绝不出现 `90'`；「十人应战」画红牌衬底与不屈盾牌，绝不出现 `10`；「帽子戏法」画高顶礼帽与三颗足球，绝不出现 `3`）。
  - **严禁 3D 渲染、严禁手游高光塑料质感、严禁科幻霓虹发光、严禁真实照片感**。
  - **56px 小图可读性**：每枚勋章仅保留 1 个强剪影核心意象 + 1 层清晰复古徽章外框，构图饱满居中。

---

## 1. 通用英文 Style Prefix（每张图集 Prompt 开头直接拼接）

```text
A clean 4 columns by 2 rows sprite sheet of 8 separate vintage European football collectible enamel medal badges arranged neatly with generous empty spacing between them, NO grid lines, NO cell borders, isolated on a flat solid pure magenta (#FF00FF) chroma key background. PITCH PRINT v1.0 European sports editorial risograph comic style: bold crisp black ink outlines (#111412), thick warm off-white (#F4EFE4) die-cut vinyl sticker outer border with a thin dark ink cutline around each individual medal, flat matte cel-shading with subtle vintage print grain and halftone texture. Palette anchored to matte brass gold (#E5B84B), antique bronze (#B47B1B), brushed silver (#CBD5E1), deep pine-green (#0A1A14), vermilion red (#E03A2E), vintage cobalt (#2563EB), pitch lime (#C8F230), and warm ivory (#F4EFE4). Bold iconic silhouette readable even at small 56px size, authentic hand-illustrated enamel lapel pin & club crest craftsmanship. Strictly NO 3D render, NO glossy mobile-game bevels, NO sci-fi neon glow, NO text, NO letters, NO numbers, NO digits, NO labels anywhere.
```

---

## 2. 图集 1：`sheet_postmatch_medals_1.png`（绝杀与剧本 6 枚 + 战术博弈前 2 枚）

> 顺序：**上排左→右（Col 1~4），下排左→右（Col 1~4）**。

```text
[通用英文 Style Prefix]
Subject: 8 distinct vintage commemorative football match medals (clutch drama & tactical exploit series).
Top row left to right:
- Row 1 Col 1 (medal_late_winner · Gold): Circular matte brass-gold enamel medal with small crimson ribbon tails at bottom; inside a deep pine-green (#0A1A14) center, a vintage brass referee stopwatch dial whose needle strikes the very final tick with a sharp vermilion comic lightning burst (strictly no numbers on dial).
- Row 1 Col 2 (medal_comeback · Gold): Classic crested shield medal in matte brass-gold and deep pine-green with twin mini laurel sprigs; center shows a bold warm-ivory football rising sharply upward out of a dark crimson trough along a sweeping curved comeback arrow.
- Row 1 Col 3 (medal_super_comeback · Gold): Prestigious double-rimmed scalloped gold medallion topped by a tiny five-point brass star; center shows a stylized ivory-and-vermilion phoenix rising with spread wings clutching a classic football over deep pine-green enamel.
- Row 1 Col 4 (medal_blitz_start · Silver): Sleek pointed pennant shield badge in brushed silver and vintage cobalt (#2563EB); center shows a blazing warm-ivory football shooting out of a starting whistle accompanied by a sharp pitch-lime (#C8F230) lightning bolt.
Bottom row left to right:
- Row 2 Col 1 (medal_ten_men_win · Grit): Heavy riveted antique-bronze and vermilion hexagonal battle-crest badge; center shows an unyielding ivory steel heater shield standing firm in front of a tilted crimson referee red-card silhouette on dark charcoal enamel.
- Row 2 Col 2 (medal_giant_killer · Gold): Ornate vintage brass-gold heraldic crest with subtle crimson banner curl at base; center shows a small nimble ivory football slingshot-striking and cracking a towering dark-iron royal crown in half on deep pine-green enamel.
- Row 2 Col 3 (medal_exploit_goal · Gold): Octagonal matte brass-gold tactical medal with pine-green enamel core; center shows a crisp vermilion sniper crosshair reticle locked directly onto a shattered weak-spot gap in a goal net with a streaking ivory football.
- Row 2 Col 4 (medal_exploit_surge · Silver): Brushed-silver and deep pine-green notched shield medal; center shows three parallel vermilion spearhead arrows piercing cleanly through a cracked geometric defensive wall block.
```

---

## 3. 图集 2：`sheet_postmatch_medals_2.png`（战术博弈后 4 枚 + 进攻火力前 4 枚）

```text
[通用英文 Style Prefix]
Subject: 8 distinct vintage commemorative football match medals (tactical execution & attacking firepower series).
Top row left to right:
- Row 1 Col 1 (medal_exploit_dribble · Silver): Sleek tilted diamond-shaped brushed-silver enamel pin with vintage cobalt (#2563EB) core; center shows a vintage leather football boot with a swift pitch-lime (#C8F230) zigzag dribble trail weaving past a toppled training cone silhouette.
- Row 1 Col 2 (medal_exploit_tackle · Silver): Sturdy flat-top hexagonal brushed-silver and deep pine-green medal; center shows a bold crossed steel scissor-clamp snapping cleanly onto a rolling ivory football with crisp vermilion impact sparks.
- Row 1 Col 3 (medal_ult_clutch · Gold): Ceremonial matte brass-gold sunburst rosette medal with dark charcoal enamel center; center shows a dramatic vintage brass tactical whistle unleashing radiant pitch-lime and gold shockwave rings.
- Row 1 Col 4 (medal_sub_impact · Silver): Brushed-silver shield medal accented with a crimson diagonal sash; center shows stylized ivory substitution double-arrows erupting into a bright brass-gold four-point star spark on pine-green enamel.
Bottom row left to right:
- Row 2 Col 1 (medal_hattrick · Gold): Prestigious matte brass-gold circular medal framed by symmetrical gold laurel leaves; center shows a classic dapper dark-charcoal magician's top hat tipped stylishly with three gleaming warm-ivory footballs arcing above it on deep pine-green enamel.
- Row 2 Col 2 (medal_brace · Silver): Classic rounded-bottom brushed-silver crest with cobalt-blue enamel field; center shows two twin warm-ivory footballs streaking side-by-side with crisp brass-gold comic speed trails.
- Row 2 Col 3 (medal_goal_feast · Gold): Bold scalloped matte brass-gold and vermilion-trimmed medal; center shows a vintage cast-iron cannon barrel firing a blazing volley of ivory footballs with bold retro comic blast clouds on deep pine-green enamel.
- Row 2 Col 4 (medal_clinical · Gold): Sharp geometric octagonal brass-gold badge with pine-green center; center shows a precision ivory bullseye target ring pierced dead-center by a sleek brass-gold feathered arrow tipped with a tiny football.
```

---

## 4. 图集 3：`sheet_postmatch_medals_3.png`（进攻火力后 2 枚 + 传控化学 5 枚 + 防守门线第 1 枚）

```text
[通用英文 Style Prefix]
Subject: 8 distinct vintage commemorative football match medals (shooting craft, passing chemistry & defensive mastery series).
Top row left to right:
- Row 1 Col 1 (medal_long_ranger · Gold): Matte brass-gold comet-crest shield with deep pine-green enamel; center shows a flaming vermilion-and-ivory meteor football tearing on a steep diagonal trajectory into the top corner of a minimalist ivory goal frame.
- Row 1 Col 2 (medal_set_piece · Silver): Brushed-silver classic pennant badge with cobalt-blue enamel; center shows a vintage corner flag fluttering beside a football curving in a dramatic golden-brass banana arc over a low defensive line.
- Row 1 Col 3 (medal_tiki_taka · Silver): Circular brushed-silver enamel coin medal with deep pine-green center; center shows three clean ivory footballs linked in a crisp geometric passing triangle with smooth pitch-lime directional flow arrows.
- Row 1 Col 4 (medal_chem_link · Gold): Matte brass-gold hexagonal crest with pine-green enamel; center shows two interlocking vintage brass chain links glowing warmly around a central ivory football with subtle golden spark dots.
Bottom row left to right:
- Row 2 Col 1 (medal_trait_surge · Gold): Ornate matte brass-gold star-topped medallion with crimson-and-pine enamel bands; center shows a vintage glass chemistry flask / alembic overflowing with bright pitch-lime and brass-gold lightning sparks.
- Row 2 Col 2 (medal_playmaker · Silver): Elegant scalloped brushed-silver medal with vintage cobalt (#2563EB) center; center shows a classic orchestra conductor's ivory baton tracing a sweeping brass-gold ribbon curve that delivers a tiny football into a star.
- Row 2 Col 3 (medal_iron_lungs · Grit): Heavy antique-bronze and deep pine-green shield medal with corner rivets; center shows a stylized ivory runner's winged boot striding over an endless looping brass track ribbon.
- Row 2 Col 4 (medal_clean_sheet · Gold): Monumental flat-top matte brass-gold fortress shield with pine-green enamel; center shows a gleaming ivory-and-brass steel padlock firmly sealing a pristine goal-net diamond mesh, untouched and spotless.
```

---

## 5. 图集 4：`sheet_postmatch_medals_4.png`（防守门线后 3 枚 + 逆境与惜败情绪补偿 5 枚）

```text
[通用英文 Style Prefix]
Subject: 8 distinct vintage commemorative football match medals (goalkeeping wall, grit & valiant-in-defeat honor series).
Top row left to right:
- Row 1 Col 1 (medal_gk_wall · Gold): Heavy matte brass-gold circular medal with crimson ribbon notches; center shows a bold pair of vintage ivory-and-vermilion goalkeeper gloves clamping fiercely onto a speeding football in front of a fortified pine-green brick wall.
- Row 1 Col 2 (medal_bus_parked · Grit): Chunky square-shouldered antique-bronze and charcoal armored badge with brass rivets; center shows a stout classic retro European double-decker team bus parked solidly across an ivory goalmouth line on pine-green enamel.
- Row 1 Col 3 (medal_clean_game · Silver): Refined circular brushed-silver medal with subtle silver olive-branch wreath; center shows two classic ivory gentleman's shaking hands above a spotless football on calm cobalt-blue enamel.
- Row 1 Col 4 (medal_valiant_lead · Grit): Dignified antique-bronze and vermilion ribbon-draped shield medal; center shows a proud brass-gold club pennant flag standing upright on a windswept hilltop despite dramatic slanted rain streaks on dark charcoal enamel.
Bottom row left to right:
- Row 2 Col 1 (medal_valiant_close · Grit): Antique-bronze hexagonal honor pin with vermilion inner bezel; center shows an ivory football grazing the very outer edge of a gleaming brass goal post with a tiny bright spark of inches-away tension on dark pine-green enamel.
- Row 2 Col 2 (medal_tactical_edge · Silver): Brushed-silver and deep pine-green rectangular tactical-board crest; center shows a minimalist vintage ivory chess knight piece standing commandingly over a chalk-drawn pitch arc with brass tactical arrows.
- Row 2 Col 3 (medal_heroic_draw · Grit): Sturdy antique-bronze circular shield with crimson accent band; center shows a clenched ivory gauntlet holding a glowing brass lantern steady against crashing stylized dark waves on deep pine-green enamel.
- Row 2 Col 4 (medal_unlucky_xg · Grit): Whimsical yet dignified antique-bronze and cobalt-blue vintage medal; center shows a classic brass horseshoe and a slightly rattled ivory goal crossbar vibrating with comic echo lines as a football bounces just off the woodwork.
```

---

## 6. 32 枚勋章 ID、稀有度与触发条件映射总表（100% 复用现有 `MatchState`）

> 方案 B 荣誉台单场最多展示 **3 枚**；若本场触发超过 3 枚，按 **优先级降序** 取 Top 3（优先保留传奇金章与情绪强共鸣章）。

| 图集 | 格位 | 勋章 ID | 中文名 | 视觉档位 | 触发判定（`MatchState` 实据） | 优先级 |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| Sheet 1 | R1C1 | `medal_late_winner` | 读秒绝杀 | 金 | 胜场且 85'+ 打入制胜球 / `LATE_WINNER` | 100 |
| Sheet 1 | R1C2 | `medal_comeback` | 绝地逆转 | 金 | 曾落后最终反超取胜 | 94 |
| Sheet 1 | R1C3 | `medal_super_comeback` | 史诗翻盘 | 金 | 曾落后 ≥ 2 球最终反败为胜（替代 `comeback`） | 99 |
| Sheet 1 | R1C4 | `medal_blitz_start` | 闪电破门 | 银 | 开场 10' 内由我方首开纪录 | 74 |
| Sheet 1 | R2C1 | `medal_ten_men_win` | 十人应战 | 铜/朱红 | 我方吃到红牌后仍保持不败或取胜 | 96 |
| Sheet 1 | R2C2 | `medal_giant_killer` | 以下克上 | 金 | 击败积分榜前 3 或总评显著高于我方的对手 | 92 |
| Sheet 1 | R2C3 | `medal_exploit_goal` | 破绽制胜 | 金 | 侦察弱点直接转化进球 `exploitGoals >= 1` | 91 |
| Sheet 1 | R2C4 | `medal_exploit_surge` | 破绽击穿 | 银 | 针对弱点连续施压打击 ≥ 8 次 | 80 |
| Sheet 2 | R1C1 | `medal_exploit_dribble` | 单点爆破 | 银 | 针对弱点成功过人 `targetedBeatDefenders >= 4` | 76 |
| Sheet 2 | R1C2 | `medal_exploit_tackle` | 精准绞杀 | 银 | 针对弱点精准抢断 `targetedTackles >= 4` | 76 |
| Sheet 2 | R1C3 | `medal_ult_clutch` | 子弹决胜 | 金 | 主动战术技释放 ≥ 2 次且赢球或直接造球 | 84 |
| Sheet 2 | R1C4 | `medal_sub_impact` | 神级换人 | 银 | 替补登场球员本场贡献进球或助攻 | 86 |
| Sheet 2 | R2C1 | `medal_hattrick` | 帽子戏法 | 金 | 单名球员单场进 ≥ 3 球（替代 `brace`） | 97 |
| Sheet 2 | R2C2 | `medal_brace` | 梅开二度 | 银 | 单名球员单场进 2 球 | 78 |
| Sheet 2 | R2C3 | `medal_goal_feast` | 火力全开 | 金 | 全队单场总进球 ≥ 4 球 | 88 |
| Sheet 2 | R2C4 | `medal_clinical` | 弹无虚发 | 金 | 我方进球数超出预期进球 `goals - xG >= 1.0` | 82 |
| Sheet 3 | R1C1 | `medal_long_ranger` | 世界波 | 金 | 远射方式破门（`attackGoalPatterns` 远射） | 83 |
| Sheet 3 | R1C2 | `medal_set_piece` | 定位球专家 | 银 | 角球 ≥ 6 且定位球/传中破门 | 75 |
| Sheet 3 | R1C3 | `medal_tiki_taka` | 传控大师 | 银 | 控球率 ≥ 60% 且传球成功率 ≥ 85% | 79 |
| Sheet 3 | R1C4 | `medal_chem_link` | 默契连线 | 金 | 羁绊化学连线传球 `chemPasses >= 8` | 81 |
| Sheet 3 | R2C1 | `medal_trait_surge` | 特质爆发 | 金 | 全队球员特质触发总计 `traitTriggers >= 15` | 80 |
| Sheet 3 | R2C2 | `medal_playmaker` | 喂饼大师 | 银 | 单名球员单场助攻 ≥ 2 次 | 77 |
| Sheet 3 | R2C3 | `medal_iron_lungs` | 铁血跑动 | 铜/朱红 | 全队抢断 + 拦截 ≥ 28 次 | 72 |
| Sheet 3 | R2C4 | `medal_clean_sheet` | 零封铁壁 | 金 | 本场 0 失球完成零封 | 87 |
| Sheet 4 | R1C1 | `medal_gk_wall` | 门神降临 | 金 | 我方门将单场扑救 ≥ 5 次 | 85 |
| Sheet 4 | R1C2 | `medal_bus_parked` | 铁桶抗压 | 铜/朱红 | 控球 ≤ 42% 且对手 xG 更高却零封或取胜 | 89 |
| Sheet 4 | R1C3 | `medal_clean_game` | 绅士之师 | 银 | 全场 0 黄牌 0 红牌且取胜 | 70 |
| Sheet 4 | R1C4 | `medal_valiant_lead` | 虽败犹荣 · 曾领先 | 铜/朱红 | 输球但比赛中曾率先领先（情绪补偿） | 90 |
| Sheet 4 | R2C1 | `medal_valiant_close` | 虽败犹荣 · 毫厘之差 | 铜/朱红 | 仅输 1 球且射正次数不低于对手（情绪补偿） | 86 |
| Sheet 4 | R2C2 | `medal_tactical_edge` | 战术占优 | 银 | 未赢球但控球 ≥ 56% 或 xG 压制对手 | 83 |
| Sheet 4 | R2C3 | `medal_heroic_draw` | 顽强逼平 | 铜/朱红 | 平局且曾落后扳平，或门将 4+ 扑救抢下 1 分 | 84 |
| Sheet 4 | R2C4 | `medal_unlucky_xg` | 欠缺运气 | 铜/朱红 | 未赢球但 `myXG - oppXG >= 0.6`（情绪补偿） | 85 |

---

## 7. 交付路径与接入核对清单

- [ ] `apps/steam/assets/art/medal_sheets/sheet_postmatch_medals_1.png`（`4×2`，`2048×1024`，纯品红底 `#FF00FF`）
- [ ] `apps/steam/assets/art/medal_sheets/sheet_postmatch_medals_2.png`（`4×2`，`2048×1024`，纯品红底 `#FF00FF`）
- [ ] `apps/steam/assets/art/medal_sheets/sheet_postmatch_medals_3.png`（`4×2`，`2048×1024`，纯品红底 `#FF00FF`）
- [ ] `apps/steam/assets/art/medal_sheets/sheet_postmatch_medals_4.png`（`4×2`，`2048×1024`，纯品红底 `#FF00FF`）
- [ ] 自动切图脚本 `scripts/slice_medal_sheets.py`：一键品红抠底 + 居中裁切，输出 32 张 `256×256` 透明 WebP 到 `apps/steam/assets/art/medals/medal_<id>.webp`
- [ ] 接入 `AssetLoader.ts` 贴图槽位 + 方案 B `PostMatchReDraftScreen.ts`「战后荣誉台」与 32 枚勋章判定引擎（支持图片未就绪时优雅回退至高清矢量底座，出图放入后零改代码无缝亮起）
