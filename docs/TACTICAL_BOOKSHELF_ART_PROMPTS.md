# 《再开一局》战术书房 & 1:1 手牌/绝技全量出图提示词手册

> 对应需求文档：[TACTICAL_BOOKSHELF_OVERHAUL_AND_ART_SPEC.md](./TACTICAL_BOOKSHELF_OVERHAUL_AND_ART_SPEC.md)  
> 总产出：**203 张最终资源**（22 张书房单图 + 9 张绝技拼图含 59 格 + 19 张手牌拼图含 122 格 = **共 50 次出图任务**，全部采用稳定的单图或双行网格拼图，出完后由程序脚本自动裁切、抠图并压缩为 WebP）。

---

## 一、出图总则与交付规范（必读）

### 1. 统一画风（PITCH PRINT v1.0）
- **风格**：现代印刷体足球战术绘本 / 体育漫画 Risograph 丝网版画风。
- **核心配色**：70% 深松石绿 `#0A1A14` / `#112920`、20% 暖象牙纸 `#F4EFE4` / `#E7DEC9`、10% 朱红 `#E03A2E` + 荧光绿 `#C8F230` + 哑光黄铜 `#D8A842`。
- **线稿与质感**：粗墨线描边（`#111412`）、轻微纸张颗粒肌理、硬阴影；**严禁** 3D 渲染、写实照片、霓虹光污染、赛博朋克发光模糊。
- **绝对禁令**：**所有画面内禁止出现任何中文、英文、数字编号或水印**（文字均由游戏引擎代码叠加）。

### 2. 拼图网格铁律（便于自动切图）
- 本手册所有拼图统一为 **双行网格**（`3×2` = 6 格，或 `4×2` = 8 格），**每格之间必须留出明显纯色空隙**，主体绝对不要跨格溢出。
- 格子顺序严格按 **第一行从左到右（1→3 或 1→4）、第二行从左到右（4→6 或 5→8）** 排列。
- 交付文件按下方指定的 **目标文件名** 放入项目根目录 `raw_sheets/`（或直接发给开发），即可一键切图入库。

### 3. 通用英文 Style Prefix（可直接拼接在每条提示词最前面）
- **通用插画前缀（用于 B01~B13、手牌拼图）**：
  `PITCH PRINT style, modern sports editorial risograph illustration, bold crisp black ink outlines (#111412), flat matte cel-shading with subtle paper grain texture, deep pine green (#0A1A14), warm ivory paper (#F4EFE4), vermilion red (#E03A2E), matte brass gold (#D8A842), lime green (#C8F230), NO text, NO letters, NO numbers, NO watermarks, NO 3D render, NO neon glow.`
- **透明贴纸前缀（用于 B14~B22、绝技拼图）**：
  `Die-cut sticker badge, PITCH PRINT sports comic style, bold black ink outlines with thick warm cream sticker border (#F4EFE4) cleanly isolating the icon, flat risograph shading, isolated on a SOLID PURE DARK CHARCOAL (#080808) background with wide empty margins, NO text, NO letters, NO numbers, NO drop shadow blending into background.`

---

## 二、Batch 1：战术书房专属视觉件（22 张单出图 · P0 最优先）

> 说明：B01~B13 为实底图（含背景/书脊），B14~B22 为纯色底贴纸/印章图（交付后脚本自动抠透明底）。

| 编号 | 文件名 | 比例 / 尺寸 | 提示词（复制使用） |
| :--- | :--- | :--- | :--- |
| **B01** | `bg_study_desk.png` | `16:9` (`1280×720`+) | `[通用插画前缀] Top-down flat-lay view of a football head coach's tactical study desk, deep pine-green chalkboard surface (#0A1A14) with very faint white chalk tactical pitch lines and subtle worn corners vignette, minimal clean empty center for UI overlay.` |
| **B02** | `study_shelf_rail.png` | `8:1` 或 `16:3` (`760×96`) | `[通用插画前缀] Horizontal close-up of a dark walnut wood bookshelf rail with matte brass corner brackets (#D8A842) and dark iron bookend rivets, front-facing flat elevation view, clean straight horizontal bar.` |
| **B03** | `study_manuscript_bg.png` | `2:1` (`760×380`) | `[通用插画前缀] Open tactical manuscript page spread, deep pine-green matte paper texture (#112920) with subtle faint grid lines, tiny stitched binding holes along the left edge, clean unobstructed center.` |
| **B04** | `study_notebook_paper.png` | `2:3` (`440×640`) | `[通用插画前缀] Vertical page of a coach's warm ivory archive notebook (#F4EFE4), subtle aged paper fiber texture, one thin vertical vermilion red margin line (#E03A2E) on the left and very faint horizontal ruled lines, clean empty center.` |
| **B05** | `book_spine_tiki_taka.png` | `1:1` (`512×512`) | `[通用插画前缀] Square hardcover tactical book cover emblem for Tiki-Taka possession football, teal-blue cloth cover (#0E7490) with matte brass geometric triangle short-pass diagram engraved in center, stitched binding edge on left.` |
| **B06** | `book_spine_gegenpress.png` | `1:1` (`512×512`) | `[通用插画前缀] Square hardcover tactical book cover emblem for Gegenpress high-pressing football, vermilion red cloth cover (#B91C1C) with three aggressive converging press arrows engraved in matte gold, stitched binding edge on left.` |
| **B07** | `book_spine_wing_play.png` | `1:1` (`512×512`) | `[通用插画前缀] Square hardcover tactical book cover emblem for Wing Play football, amber gold cloth cover (#B45309) with twin curved wing-overlap crossing arcs engraved in black ink and cream, stitched binding edge on left.` |
| **B08** | `book_spine_counter.png` | `1:1` (`512×512`) | `[通用插画前缀] Square hardcover tactical book cover emblem for Counter-Attack football, deep violet cloth cover (#6D28D9) with sharp lightning bolt through-pass arrow engraved in lime-yellow, stitched binding edge on left.` |
| **B09** | `book_spine_park_bus.png` | `1:1` (`512×512`) | `[通用插画前缀] Square hardcover tactical book cover emblem for Park-the-Bus iron defense, deep pine-green cloth cover (#15803D) with heavy iron gate shield and defensive wall lines engraved in brass, stitched binding edge on left.` |
| **B10** | `book_spine_balanced.png` | `1:1` (`512×512`) | `[通用插画前缀] Square hardcover tactical book cover emblem for Balanced All-Round football, cobalt blue cloth cover (#1D4ED8) with classic tactical diamond and balance scale motif engraved in ivory and gold, stitched binding edge on left.` |
| **B11** | `book_spine_4back.png` | `1:1` (`512×512`) | `[通用插画前缀] Square tactical blueprint book cover for 4-Back Defense System, dark slate-navy cover (#1E293B) with four aligned circular defender magnet dots connected by a crisp horizontal line in ivory and brass.` |
| **B12** | `book_spine_3back.png` | `1:1` (`512×512`) | `[通用插画前缀] Square tactical blueprint book cover for 3-Back Defense System, dark slate-navy cover (#1E293B) with three center-back dots and two high wing-back forward arrows in ivory and lime green.` |
| **B13** | `book_spine_5back.png` | `1:1` (`512×512`) | `[通用插画前缀] Square tactical blueprint book cover for 5-Back Defense System, dark slate-navy cover (#1E293B) with five curved iron-chain defender dots forming an impenetrable arc in ivory and vermilion.` |
| **B14** | `book_spine_gold_overlay.png` | `1:1` (`512×512`) | `Ornate matte gold foil-stamped square book-cover corner frame and a single small five-pointed star badge in top-right corner, hollow dark pure charcoal center (#080808), flat vector risograph print look, NO text, NO numbers.` |
| **B15** | `stamp_completed_100.png` | `1:1` (`512×512`) | `Tilted circular vermilion red rubber ink stamp (#E03A2E) with distressed ink texture, laurel wreath ring and tactical crown emblem inside, isolated on SOLID PURE WHITE (#FFFFFF) background, NO text, NO letters, NO numbers.` |
| **B16** | `stamp_fusion_wax.png` | `1:1` (`512×512`) | `[透明贴纸前缀] Matte brass-gold wax seal emblem (#D8A842) stamped with an interlocking twin-book and star-singularity crest, irregular organic wax rim.` |
| **B17** | `seal_rank_lv0.png` | `1:1` (`512×512`) | `[透明贴纸前缀] Unsealed matte black-iron coaching crest badge, minimal engraved football shield silhouette, muted charcoal and dark steel tones, dormant austere look.` |
| **B18** | `seal_rank_lv1_2.png` | `1:1` (`512×512`) | `[透明贴纸前缀] Bronze-tier football master coach crest medallion, warm antique bronze shield with crossed tactical whistle and compass motif.` |
| **B19** | `seal_rank_lv3_5.png` | `1:1` (`512×512`) | `[透明贴纸前缀] Silver-tier Total Football master coach crest medallion, polished matte silver shield with dynamic circular passing arrows and star core.` |
| **B20** | `seal_rank_lv6_8.png` | `1:1` (`512×512`) | `[透明贴纸前缀] Matte gold-tier tactical grandmaster crest medallion, gilded brass football shield flanked by olive laurel branches and sharp ink linework.` |
| **B21** | `seal_rank_lv9.png` | `1:1` (`512×512`) | `[透明贴纸前缀] Grand Slam Lv.9 supreme gold crown and laurel wreath football crest with flowing vermilion red ribbon (#E03A2E), ceremonial vintage print aesthetic.` |
| **B22** | `study_redpen_star.png` | `1:1` (`256×256`) | `Hand-drawn red fountain-pen five-pointed star sketch with a loose circular annotation loop around it, vermilion red ink (#E03A2E), isolated on SOLID PURE WHITE (#FFFFFF) background, NO text.` |

---

## 三、Batch 2 + 4：59 个主动绝技（9 张透明贴纸拼图）

> 说明：统一使用 **透明贴纸前缀** + **双行网格**，每格一个清晰的高对比度动作剪影/徽章图标，带粗墨线 + 奶白外描边，全图纯黑 `#080808` 底，格间留宽间距。

### S1. `sheet_skills_tt.png`（传控渗透 · `3×2` 网格 · 6 格 · `1536×1024`）
`[透明贴纸前缀] A clean 3-column by 2-row grid of 6 separate die-cut tactical skill sticker icons for Tiki-Taka passing football, wide empty pure black (#080808) spacing between every icon:`
- **Row 1 Col 1 (`sk_tt_1`)**：A glowing scalpel-sharp through-ball slicing cleanly between two defending silhouettes.
- **Row 1 Col 2 (`sk_tt_2`)**：An agile playmaker dribbling past two tacklers, drawing a referee whistle free-kick icon.
- **Row 1 Col 3 (`sk_tt_3`)**：Five crisp geometric triangle passing lines linking players in rapid one-touch rhythm.
- **Row 2 Col 1 (`sk_tt_4`)**：Immediate counter-pressing lunge snapping the ball back in midfield with sharp motion lines.
- **Row 2 Col 2 (`sk_tt_5`)**：A long curved diagonal lofted pass launching cleanly from deep defense over pressing opponents.
- **Row 2 Col 3 (`sk_tt_6`)**：A calm defender/keeper trapping a dangerous ball inside the penalty box and pivoting to keep possession.

### S2. `sheet_skills_gp.png`（高位逼抢 · `3×2` 网格 · 6 格 · `1536×1024`）
`[透明贴纸前缀] A clean 3-column by 2-row grid of 6 separate die-cut tactical skill sticker icons for Gegenpress high-pressing football, wide empty pure black (#080808) spacing between every icon:`
- **Row 1 Col 1 (`sk_gp_1`)**：Winning the ball high up and blasting an immediate ferocious strike into the top corner.
- **Row 1 Col 2 (`sk_gp_2`)**：Three fierce pressing player silhouettes closing a tight suffocating triangle trap around a ball carrier.
- **Row 1 Col 3 (`sk_gp_3`)**：Heavy-metal lightning bolt straight pass piercing forward immediately after a tackle.
- **Row 2 Col 1 (`sk_gp_4`)**：Midfielder executing a decisive tactical shirt-pull / trip stop at the center circle to halt a breakaway.
- **Row 2 Col 2 (`sk_gp_5`)**：Backline stepping up in unison with a raised offside flag and whistle snapping an attack dead.
- **Row 2 Col 3 (`sk_gp_6`)**：Full-speed desperate recovery sprint and last-ditch lunging tackle saving the penalty area.

### S3. `sheet_skills_wp.png`（两翼齐飞 · `3×2` 网格 · 6 格 · `1536×1024`）
`[透明贴纸前缀] A clean 3-column by 2-row grid of 6 separate die-cut tactical skill sticker icons for Wing Play football, wide empty pure black (#080808) spacing between every icon:`
- **Row 1 Col 1 (`sk_wp_1`)**：Towering striker leaping above defenders to smash a whipped wing cross into the net with a bullet header.
- **Row 1 Col 2 (`sk_wp_2`)**：Speedy winger bursting down the touchline past a defender, forcing the ball out for a corner flag kick.
- **Row 1 Col 3 (`sk_wp_3`)**：Massive 50-meter sweeping cross-field diagonal pass arcing from left touchline to right wing.
- **Row 2 Col 1 (`sk_wp_4`)**：Crisp touchline sliding tackle cleanly winning the ball near the sideline chalk.
- **Row 2 Col 2 (`sk_wp_5`)**：Wing-back sprinting like a jet along the flank corridor with twin speed-trail arrows.
- **Row 2 Col 3 (`sk_wp_6`)**：Full-back lunging with outstretched boot to block a dangerous wing cross at the edge of the box.

### S4. `sheet_skills_ct.png`（快速反击 · `3×2` 网格 · 6 格 · `1536×1024`）
`[透明贴纸前缀] A clean 3-column by 2-row grid of 6 separate die-cut tactical skill sticker icons for Counter-Attack football, wide empty pure black (#080808) spacing between every icon:`
- **Row 1 Col 1 (`sk_ct_1`)**：Lone striker in a 1v1 breakaway calmly slotting a precision low finish past an advancing goalkeeper.
- **Row 1 Col 2 (`sk_ct_2`)**：Forward tracking back fast to intercept a midfield pass from behind and launch a turnover.
- **Row 1 Col 3 (`sk_ct_3`)**：Cheetah-fast midfielder intercepting and hitting an instant one-touch lobbed pass over the defense.
- **Row 2 Col 1 (`sk_ct_4`)**：Two midfielders snapping a center-circle pocket trap shut and firing a sharp counter arrow forward.
- **Row 2 Col 2 (`sk_ct_5`)**：Goalkeeper launching a rocket long throw / side-volley missile straight toward a sprinting forward.
- **Row 2 Col 3 (`sk_ct_6`)**：Center-back clearing the ball from the box directly into a high counter-attacking trajectory.

### S5. `sheet_skills_pb.png`（铁桶防反 · `3×2` 网格 · 6 格 · `1536×1024`）
`[透明贴纸前缀] A clean 3-column by 2-row grid of 6 separate die-cut tactical skill sticker icons for Park-the-Bus defensive football, wide empty pure black (#080808) spacing between every icon:`
- **Row 1 Col 1 (`sk_pb_1`)**：Twin giant center-backs rising from a corner kick to hammer a thunderous set-piece header.
- **Row 1 Col 2 (`sk_pb_2`)**：Clever forward shielding the ball near the corner and drawing a tactical foul to burn match clock.
- **Row 1 Col 3 (`sk_pb_3`)**：Gritty iron-blooded counter charge erupting forward immediately after conceding, clenched fist & forward arrow.
- **Row 2 Col 1 (`sk_pb_4`)**：Heavy iron padlock and crunching midfield block tackle shutting down an opponent attack.
- **Row 2 Col 2 (`sk_pb_5`)**：Acrobatic goalkeeper flying full-stretch to tip a top-corner shot over the crossbar with one gloved hand.
- **Row 2 Col 3 (`sk_pb_6`)**：Heroic defender executing a desperate goal-line sliding clearance right on the white goal line.

### S6. `sheet_skills_bl.png`（均衡阵地 · `3×2` 网格 · 6 格 · `1536×1024`）
`[透明贴纸前缀] A clean 3-column by 2-row grid of 6 separate die-cut tactical skill sticker icons for Balanced All-Round football, wide empty pure black (#080808) spacing between every icon:`
- **Row 1 Col 1 (`sk_bl_1`)**：Midfielder striking a dipping knuckleball long-shot rocket from outside the penalty arc.
- **Row 1 Col 2 (`sk_bl_2`)**：Veteran captain wearing an armband roaring rally cries, energizing teammates with stamina boost aura.
- **Row 1 Col 3 (`sk_bl_3`)**：Central maestro orchestrating play with radiating tactical pass lines from the center circle.
- **Row 2 Col 1 (`sk_bl_4`)**：Calm clock-and-ball metronome emblem symbolizing tempo control and protecting a late lead.
- **Row 2 Col 2 (`sk_bl_5`)**：Instant equalizer lightning strike from kickoff circle straight toward the goal.
- **Row 2 Col 3 (`sk_bl_6`)**：Defensive formation snapping back into a tight compact shield barrier in front of the goalmouth.

### S7. `sheet_skills_mastery.png`（宗师完本 & 全军破限终极技 · `4×2` 网格 · 7 格+第8格留空 · `2048×1024`）
`[透明贴纸前缀] A clean 4-column by 2-row grid of 7 separate supreme golden-rimmed die-cut ultimate skill badges (leave Row 2 Col 4 completely empty pure black), wide empty pure black (#080808) spacing:`
- **Row 1 Col 1 (`sk_m_tt`)**：Dream-team infinite short-pass web forming a glowing golden star around the ball.
- **Row 1 Col 2 (`sk_m_gp`)**：Fiery volcanic pressing vortex of multiple players suffocating the pitch.
- **Row 1 Col 3 (`sk_m_wp`)**：Twin hurricane wing gusts sweeping curved golden crosses into the penalty box.
- **Row 1 Col 4 (`sk_m_ct`)**：Ten-second supersonic sword-thrust arrow piercing cleanly into the goal net.
- **Row 2 Col 1 (`sk_m_pb`)**：San Siro impenetrable iron fortress wall with golden goalkeeper gloves.
- **Row 2 Col 2 (`sk_m_bl`)**：Stoppage-time miracle crown and blazing late-winner volley shot.
- **Row 2 Col 3 (`sk_ult_core`)**：Supreme Total Football symphony emblem: golden 11-star constellation orbiting a radiant football crest.
- **Row 2 Col 4**：`(LEAVE COMPLETELY EMPTY BLACK)`.

### S8. `sheet_skills_form_a.png`（四后卫 8 套阵型绝技 · `4×2` 网格 · 8 格 · `2048×1024`）
`[透明贴纸前缀] A clean 4-column by 2-row grid of 8 separate die-cut formation skill sticker icons for 4-back formations, wide empty pure black (#080808) spacing:`
- **Row 1 Col 1 (`sk_f_433`)**：Three-pronged trident spear piercing forward in a lethal 3-forward triangle combo.
- **Row 1 Col 2 (`sk_f_4231`)**：Playmaker #10 firing a razor-sharp low daisy-cutter shot from the edge of the D.
- **Row 1 Col 3 (`sk_f_442`)**：Twin towering strikers combining with a header knockdown into a fierce volley.
- **Row 1 Col 4 (`sk_f_41212`)**：Diamond midfield one-two wall pass splitting two central defenders wide open.
- **Row 2 Col 1 (`sk_f_4411`)**：Shadow striker surging late from deep to unleash a thunderbolt outside the box.
- **Row 2 Col 2 (`sk_f_4141`)**：Lone anchor defensive midfielder throwing a heroic block right in front of the penalty arc.
- **Row 2 Col 3 (`sk_f_4222`)**：Twin #10 attacking midfielders weaving through the half-space to win a dangerous free-kick.
- **Row 2 Col 4 (`sk_f_4321`)**：Christmas-tree formation curling a sublime bending free-kick around a wall into top bins.

### S9. `sheet_skills_form_b.png`（三/五后卫 8 套阵型绝技 · `4×2` 网格 · 8 格 · `2048×1024`）
`[透明贴纸前缀] A clean 4-column by 2-row grid of 8 separate die-cut formation skill sticker icons for 3-back & 5-back formations, wide empty pure black (#080808) spacing:`
- **Row 1 Col 1 (`sk_f_352`)**：Wing-back overlapping to whip a cross toward two leaping twin strikers.
- **Row 1 Col 2 (`sk_f_343`)**：Five-player aggressive front-press wolfpack swarming the ball carrier.
- **Row 1 Col 3 (`sk_f_3421`)**：Twin inside-forwards slipping a diagonal cutback pass to an overlapping wing-back.
- **Row 1 Col 4 (`sk_f_3412`)**：Central #10 threading a double-splitting through pass for two sprinting strikers.
- **Row 2 Col 1 (`sk_f_541`)**：Nine-man iron defensive brick wall stacked across the six-yard goalmouth.
- **Row 2 Col 2 (`sk_f_532`)**：Goalkeeper flying save instantly transitioning into a twin-striker counter launch.
- **Row 2 Col 3 (`sk_f_523`)**：High arcing long ball from deep defense over the top to three sprinting forwards.
- **Row 2 Col 4 (`sk_f_5212`)**：Lone playmaker pivot firing a lethal killer through-ball out of a deep 5-back shell.

---

## 四、Batch 3 + 4：122 张临场手牌插画（19 张双行网格拼图）

> 说明：每张拼图均为 **2 行**（`3×2` 或 `4×2`），**每格为圆角矩形黑框的独立漫画插画**，底色为暖象牙纸 `#F4EFE4`，格间留足纯白/纯黑间隙方便精确裁切为 `256×256` WebP。

### D1. `sheet_dir_tt_atk.png`（传控渗透 · 进攻线 6 张 · `3×2` · `1536×1024`）
`[通用插画前缀] A clean 3-column by 2-row grid of 6 separate square comic tactical card illustrations with rounded black ink borders on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`tt_a_atk_1`)**：Three teammates passing in a crisp half-space triangle near the penalty box corner.
- **Row 1 Col 2 (`tt_a_atk_2`)**：Rapid one-two wall-pass penetrating right inside the six-yard box.
- **Row 1 Col 3 (`tt_m_atk_1`)**：Midfield maestro threading a surgical scalpel pass through a tiny gap in defense.
- **Row 2 Col 1 (`tt_m_atk_2`)**：Entire midfield pushing high and cutting a low pull-back cross to the penalty spot.
- **Row 2 Col 2 (`tt_d_atk_1`)**：Calm center-backs playing clean progressive ground passes out from the back.
- **Row 2 Col 3 (`tt_d_atk_2`)**：Sweeper-keeper stepping way outside the box to act as an extra playmaker.

### D2. `sheet_dir_tt_def.png`（传控渗透 · 防守线 6 张 · `3×2` · `1536×1024`）
`[通用插画前缀] A clean 3-column by 2-row grid of 6 separate square comic tactical card illustrations with rounded black ink borders on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`tt_a_def_1`)**：Forwards surrounding an opponent defender to delay their buildup without diving in.
- **Row 1 Col 2 (`tt_a_def_2`)**：Attackers shielding and pinning the ball near the opponent corner flag to lock possession.
- **Row 1 Col 3 (`tt_m_def_1`)**：Midfielders trading calm horizontal passes at slow tempo to control the match clock.
- **Row 2 Col 1 (`tt_m_def_2`)**：Tight hexagonal passing web in the center circle suffocating opponent touches.
- **Row 2 Col 2 (`tt_d_def_1`)**：Goalkeeper and two center-backs forming a safe back-triangle pass loop near goal.
- **Row 2 Col 3 (`tt_d_def_2`)**：Minimalist possession-as-defense diagram: team keeping 100% ball control in deep half.

### D3. `sheet_dir_gp_atk.png`（高位逼抢 · 进攻线 6 张 · `3×2` · `1536×1024`）
`[通用插画前缀] A clean 3-column by 2-row grid of 6 separate square comic tactical card illustrations with rounded black ink borders on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`gp_a_atk_1`)**：Whole attacking line surging forward in a relentless wave toward the opponent box.
- **Row 1 Col 2 (`gp_a_atk_2`)**：Three ferocious forwards sprinting simultaneously like hounds to strip the ball and shoot.
- **Row 1 Col 3 (`gp_m_atk_1`)**：Midfielder snapping a steal and triggering an instant multi-arrow forward rush.
- **Row 2 Col 1 (`gp_m_atk_2`)**：Heavy-metal midfield tsunami: four players charging forward with explosive shockwaves.
- **Row 2 Col 2 (`gp_d_atk_1`)**：Center-back stepping into midfield to win a header and start an instant attack.
- **Row 2 Col 3 (`gp_d_atk_2`)**：Entire defensive line pushed boldly past the halfway line in all-out gamble press.

### D4. `sheet_dir_gp_def.png`（高位逼抢 · 防守线 6 张 · `3×2` · `1536×1024`）
`[通用插画前缀] A clean 3-column by 2-row grid of 6 separate square comic tactical card illustrations with rounded black ink borders on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`gp_a_def_1`)**：Strikers blocking passing lanes with outstretched arms to cut off opponent buildup.
- **Row 1 Col 2 (`gp_a_def_2`)**：Striker charging straight at the opponent goalkeeper trying to clear the ball.
- **Row 1 Col 3 (`gp_m_def_1`)**：Close-quarters man-to-man midfield tussle with intense pressing pressure rings.
- **Row 2 Col 1 (`gp_m_def_2`)**：Physical rugged midfield battle, players clashing shoulder-to-shoulder to break rhythm.
- **Row 2 Col 2 (`gp_d_def_1`)**：Four defenders stepping forward together in a crisp straight offside trap line.
- **Row 2 Col 3 (`gp_d_def_2`)**：Inverted full-backs tucking inside to clamp down central counter-pressing zones.

### D5. `sheet_dir_wp_atk.png`（两翼齐飞 · 进攻线 6 张 · `3×2` · `1536×1024`）
`[通用插画前缀] A clean 3-column by 2-row grid of 6 separate square comic tactical card illustrations with rounded black ink borders on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`wp_a_atk_1`)**：Winger exploding down the wide touchline corridor leaving dust clouds behind.
- **Row 1 Col 2 (`wp_a_atk_2`)**：Bombardment of multiple high arcing crosses raining into the penalty box toward tall forwards.
- **Row 1 Col 3 (`wp_m_atk_1`)**：Playmaker swinging a huge diagonal switch across the width of the pitch.
- **Row 2 Col 1 (`wp_m_atk_2`)**：Wide midfielder cutting inside from the touchline and unleashing a fierce curler shot.
- **Row 2 Col 2 (`wp_d_atk_1`)**：Both left and right wing-backs sprinting high up both flanks simultaneously.
- **Row 2 Col 3 (`wp_d_atk_2`)**：Full-back overlapping outside the winger in an all-out flank blitz.

### D6. `sheet_dir_wp_def.png`（两翼齐飞 · 防守线 6 张 · `3×2` · `1536×1024`）
`[通用插画前缀] A clean 3-column by 2-row grid of 6 separate square comic tactical card illustrations with rounded black ink borders on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`wp_a_def_1`)**：Winger shielding the ball right by the corner flag to drain match time.
- **Row 1 Col 2 (`wp_a_def_2`)**：Winger sprinting back to double-team an opposing overlapping full-back on the touchline.
- **Row 1 Col 3 (`wp_m_def_1`)**：Full-back and wide midfielder forming a tight two-man shield sealing the sideline.
- **Row 2 Col 1 (`wp_m_def_2`)**：Midfielders compacting inward to seal half-spaces while forcing opponents wide.
- **Row 2 Col 2 (`wp_d_def_1`)**：Wing-back locking down an opposing winger in a 1v1 touchline standoff.
- **Row 2 Col 3 (`wp_d_def_2`)**：Five defenders stretched wide across the box edge forming an anti-cross net.

### D7. `sheet_dir_ct_atk.png`（快速反击 · 进攻线 6 张 · `3×2` · `1536×1024`）
`[通用插画前缀] A clean 3-column by 2-row grid of 6 separate square comic tactical card illustrations with rounded black ink borders on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`ct_a_atk_1`)**：Lightning-fast striker sprinting into wide open space behind a high defensive line.
- **Row 1 Col 2 (`ct_a_atk_2`)**：Striker timing a razor-edge run on the offside line like a sprinter out of blocks.
- **Row 1 Col 3 (`ct_m_atk_1`)**：Midfielder hitting a single lofted over-the-top pass over a crowd of defenders.
- **Row 2 Col 1 (`ct_m_atk_2`)**：Three-second blitz arrow shooting straight from own half to the opponent penalty spot.
- **Row 2 Col 2 (`ct_d_atk_1`)**：Goalkeeper punting a laser-guided long ball toward a sprinting forward.
- **Row 2 Col 3 (`ct_d_atk_2`)**：Center-back bypassing midfield completely with a direct long pass to the striker.

### D8. `sheet_dir_ct_def.png`（快速反击 · 防守线 6 张 · `3×2` · `1536×1024`）
`[通用插画前缀] A clean 3-column by 2-row grid of 6 separate square comic tactical card illustrations with rounded black ink borders on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`ct_a_def_1`)**：Striker dropping back to harass opponent holding midfielders from behind.
- **Row 1 Col 2 (`ct_a_def_2`)**：Single lone striker holding up two center-backs to buy time for teammates.
- **Row 1 Col 3 (`ct_m_def_1`)**：Midfielders retreating smoothly like a spring, luring opponents into a trap zone.
- **Row 2 Col 1 (`ct_m_def_2`)**：Sacrificing the center circle to bait opponents forward into an ambush pocket.
- **Row 2 Col 2 (`ct_d_def_1`)**：Coiled spring defensive block absorbing pressure deep in own half, ready to launch.
- **Row 2 Col 3 (`ct_d_def_2`)**：Compact tortoise shell defense suddenly snapping out a sharp counter-bite arrow.

### D9. `sheet_dir_pb_atk.png`（铁桶防反 · 进攻线 6 张 · `3×2` · `1536×1024`）
`[通用插画前缀] A clean 3-column by 2-row grid of 6 separate square comic tactical card illustrations with rounded black ink borders on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`pb_a_atk_1`)**：Giant target-man forward towering above defenders to win a long aerial bombardment.
- **Row 1 Col 2 (`pb_a_atk_2`)**：Every tall defender crowding into the opponent box for an all-out set-piece siege.
- **Row 1 Col 3 (`pb_m_atk_1`)**：Midfielder hoisting a high hopeful long ball directly toward a big striker's head.
- **Row 2 Col 1 (`pb_m_atk_2`)**：Gritty team charging forward in a physical late-game counter push.
- **Row 2 Col 2 (`pb_d_atk_1`)**：Sneaky quick free-kick taken by a defender catching the opponent off guard.
- **Row 2 Col 3 (`pb_d_atk_2`)**：Goalkeeper smashing a towering goal-kick straight into the opponent penalty area.

### D10. `sheet_dir_pb_def.png`（铁桶防反 · 防守线 6 张 · `3×2` · `1536×1024`）
`[通用插画前缀] A clean 3-column by 2-row grid of 6 separate square comic tactical card illustrations with rounded black ink borders on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`pb_a_def_1`)**：Forward drawing a soft foul near midfield to slow the game down and catch breath.
- **Row 1 Col 2 (`pb_a_def_2`)**：All ten outfield players packed tight inside own defensive third like a fortress.
- **Row 1 Col 3 (`pb_m_def_1`)**：Twin defensive midfielders acting as twin iron gatekeepers blocking the center.
- **Row 2 Col 1 (`pb_m_def_2`)**：Barbed-wire defensive midfield barrier tangling up opponent playmakers.
- **Row 2 Col 2 (`pb_d_def_1`)**：Double-layered brick and iron wall parked solidly in front of the penalty box.
- **Row 2 Col 3 (`pb_d_def_2`)**：Defenders throwing their bodies in front of shots right on the goal line.

### D11. `sheet_dir_bl_atk.png`（均衡阵地 · 进攻线 6 张 · `3×2` · `1536×1024`）
`[通用插画前缀] A clean 3-column by 2-row grid of 6 separate square comic tactical card illustrations with rounded black ink borders on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`bl_a_atk_1`)**：Striker unleashing a thunderous long-range cannon shot from 25 yards out.
- **Row 1 Col 2 (`bl_a_atk_2`)**：Stoppage-time frenzy with attackers throwing everything at the goal in final minutes.
- **Row 1 Col 3 (`bl_m_atk_1`)**：All-action box-to-box midfielder driving the team's tempo forward in rhythm.
- **Row 2 Col 1 (`bl_m_atk_2`)**：Central spine of defender, midfielder, and striker pushing up together in unison.
- **Row 2 Col 2 (`bl_d_atk_1`)**：Calm flexible ball progression from backline through midfield channels.
- **Row 2 Col 3 (`bl_d_atk_2`)**：Ball-playing wide center-back carrying the ball boldly forward into midfield.

### D12. `sheet_dir_bl_def.png`（均衡阵地 · 防守线 6 张 · `3×2` · `1536×1024`）
`[通用插画前缀] A clean 3-column by 2-row grid of 6 separate square comic tactical card illustrations with rounded black ink borders on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`bl_a_def_1`)**：Forwards recycling the ball calmly in the final third to keep steady control.
- **Row 1 Col 2 (`bl_a_def_2`)**：Fresh energetic substitute charging onto the pitch to press tired defenders.
- **Row 1 Col 3 (`bl_m_def_1`)**：Midfielder raising a hand to slow the tempo and settle the team's breathing.
- **Row 2 Col 1 (`bl_m_def_2`)**：Smart tactical check foul in midfield stopping a dangerous transition cleanly.
- **Row 2 Col 2 (`bl_d_def_1`)**：Disciplined four-man line holding perfect spacing and calm posture.
- **Row 2 Col 3 (`bl_d_def_2`)**：Composed veteran center-back directing the backline like a calm anchor.

---

### D13~D15. 18 张双书合参 · 3TP 融合奇点王牌手牌（3 张 `3×2` 拼图）

#### D13. `sheet_dir_fu_4back.png`（四后卫体系 × 6 流派 · `3×2` · `1536×1024`）
`[通用插画前缀] A clean 3-column by 2-row grid of 6 separate prestigious gold-trimmed square comic tactical illustrations on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`fu_4_tt`)**：Dream-team intricate web of golden passes suffocating the opponent box.
- **Row 1 Col 2 (`fu_4_gp`)**：Electric heavy-metal full-team press storming forward with lightning sparks.
- **Row 1 Col 3 (`fu_4_wp`)**：Twin full-backs and wingers roaring down both flanks in unstoppable tandem.
- **Row 2 Col 1 (`fu_4_ct`)**：Galactico white-and-gold supersonic 3-second counter-attack arrow piercing goal.
- **Row 2 Col 2 (`fu_4_pb`)**：Classic Italian catenaccio iron-chain 4-back fortress wall locking out shots.
- **Row 2 Col 3 (`fu_4_bl`)**：European champions central spine symphony: conductor baton & golden crown over midfield.

#### D14. `sheet_dir_fu_3back.png`（三中卫体系 × 6 流派 · `3×2` · `1536×1024`）
`[通用插画前缀] A clean 3-column by 2-row grid of 6 separate prestigious gold-trimmed square comic tactical illustrations on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`fu_3_tt`)**：Dynamic inverted full-back stepping into midfield to form a 3-2-4-1 passing box.
- **Row 1 Col 2 (`fu_3_gp`)**：Fearless full-pitch man-to-man pressing duels across every zone.
- **Row 1 Col 3 (`fu_3_wp`)**：Perpetual-motion twin wing-backs flying endlessly up and down both touchlines.
- **Row 2 Col 1 (`fu_3_ct`)**：Three center-backs launching twin strikers into lethal two-pronged counter daggers.
- **Row 2 Col 2 (`fu_3_pb`)**：Three towering giant forwards dominating the penalty area for aerial nuclear strikes.
- **Row 2 Col 3 (`fu_3_bl`)**：Fluid morphing 3-back shape shifting seamlessly between attack and defense.

#### D15. `sheet_dir_fu_5back.png`（五后卫体系 × 6 流派 · `3×2` · `1536×1024`）
`[通用插画前缀] A clean 3-column by 2-row grid of 6 separate prestigious gold-trimmed square comic tactical illustrations on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`fu_5_tt`)**：Five defenders playfully passing circles around frustrated pressing strikers in own half.
- **Row 1 Col 2 (`fu_5_gp`)**：Five-shield backline backing up a ferocious midfield meat-grinder press.
- **Row 1 Col 3 (`fu_5_wp`)**：Five-back shell catapulting both wing-backs forward to morph into a 3-4-3 attack.
- **Row 2 Col 1 (`fu_5_ct`)**：2004 underdog Greek myth: rock-solid five-back fortress snatching a golden counter goal.
- **Row 2 Col 2 (`fu_5_pb`)**：Absolute impregnable citadel wall defending a narrow lead under heavy siege.
- **Row 2 Col 3 (`fu_5_bl`)**：Five-shield grandmaster bastion combining iron defense with balanced counter precision.

---

### D16~D19. 32 张阵型专属手牌（4 张 `4×2` 拼图）

#### D16. `sheet_dir_fm_4a.png`（`4-3-3 / 4-2-3-1 / 4-4-2 / 4-1-2-1-2` · `4×2` · `2048×1024`）
`[通用插画前缀] A clean 4-column by 2-row grid of 8 separate square comic tactical illustrations with rounded black ink borders on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`fm_433_atk`)**：Three forwards criss-crossing smoothly in front of goal.
- **Row 1 Col 2 (`fm_433_def`)**：Three forwards closing a tight front pressing trap together.
- **Row 1 Col 3 (`fm_4231_atk`)**：Creative #10 playmaker with free license to shoot from the arc.
- **Row 1 Col 4 (`fm_4231_def`)**：Double-pivot defensive midfielders locking down the top of the box.
- **Row 2 Col 1 (`fm_442_atk`)**：Big-and-fast striker duo attacking crosses side by side.
- **Row 2 Col 2 (`fm_442_def`)**：Classic two-bank four-plus-four defensive chain standing firm.
- **Row 2 Col 3 (`fm_41212_atk`)**：Narrow diamond midfielders playing rapid central wall-passes.
- **Row 2 Col 4 (`fm_41212_def`)**：Single deep anchor shielding a narrow diamond trap.

#### D17. `sheet_dir_fm_4b.png`（`4-4-1-1 / 4-1-4-1 / 4-2-2-2 / 4-3-2-1` · `4×2` · `2048×1024`）
`[通用插画前缀] A clean 4-column by 2-row grid of 8 separate square comic tactical illustrations with rounded black ink borders on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`fm_4411_atk`)**：Second striker dropping into pockets and darting past defenders.
- **Row 1 Col 2 (`fm_4411_def`)**：Nine players forming a compact, elastic mid-low defensive block.
- **Row 1 Col 3 (`fm_4141_atk`)**：Five midfielders surging forward together like a rolling wave.
- **Row 1 Col 4 (`fm_4141_def`)**：Fan-shaped five-man midfield belt choking off passing lanes.
- **Row 2 Col 1 (`fm_4222_atk`)**：Twin #10 wizards linking up in magical box-midfield triangles.
- **Row 2 Col 2 (`fm_4222_def`)**：Double-pivot and twin playmakers forming a tight central box cage.
- **Row 2 Col 3 (`fm_4321_atk`)**：Christmas-tree attacking trio firing long shots from the arc.
- **Row 2 Col 4 (`fm_4321_def`)**：Three holding midfielders forming a dense central iron curtain.

#### D18. `sheet_dir_fm_3.png`（`3-5-2 / 3-4-3 / 3-4-2-1 / 3-4-1-2` · `4×2` · `2048×1024`）
`[通用插画前缀] A clean 4-column by 2-row grid of 8 separate square comic tactical illustrations with rounded black ink borders on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`fm_352_atk`)**：Twin wing-backs whipping crosses onto the heads of two strikers.
- **Row 1 Col 2 (`fm_352_def`)**：Five midfielders sealing the pitch center in an airtight net.
- **Row 1 Col 3 (`fm_343_atk`)**：Five wide attackers pressing across the entire width of the pitch.
- **Row 1 Col 4 (`fm_343_def`)**：Wing-backs dropping beside three center-backs to form a back five.
- **Row 2 Col 1 (`fm_3421_atk`)**：Twin inside forwards slipping clever angled through-balls into half-spaces.
- **Row 2 Col 2 (`fm_3421_def`)**：Half-space pocket ambush trapping opposing wingers cleanly.
- **Row 2 Col 3 (`fm_3412_atk`)**：Central #10 feeding two sprinting forwards on the break.
- **Row 2 Col 4 (`fm_3412_def`)**：Sweeper center-back sweeping cleanly behind two stoppers.

#### D19. `sheet_dir_fm_5.png`（`5-4-1 / 5-3-2 / 5-2-3 / 5-2-1-2` · `4×2` · `2048×1024`）
`[通用插画前缀] A clean 4-column by 2-row grid of 8 separate square comic tactical illustrations with rounded black ink borders on warm ivory paper (#F4EFE4), clear empty gaps between frames:`
- **Row 1 Col 1 (`fm_541_atk`)**：Lone heroic striker breaking away on a solo counter mission.
- **Row 1 Col 2 (`fm_541_def`)**：Nine-man steel bus parked solidly right across the goalmouth.
- **Row 1 Col 3 (`fm_532_atk`)**：Five-back shell springing twin strikers forward at high speed.
- **Row 1 Col 4 (`fm_532_def`)**：Three central midfielders plus five defenders locking down the middle.
- **Row 2 Col 1 (`fm_523_atk`)**：Laser-guided long balls from deep five-back launching three forwards.
- **Row 2 Col 2 (`fm_523_def`)**：Five defenders and two holding mids sealing the penalty box zone.
- **Row 2 Col 3 (`fm_5212_atk`)**：Playmaker #10 acting as the lone springboard launching counters out of defense.
- **Row 2 Col 4 (`fm_5212_def`)**：Deep five-back diamond bunker absorbing waves of attacks calmly.

---

## 五、交付检查清单（出图人核对用）

- [ ] **Batch 1（22 张）**：`bg_study_desk.png` ~ `study_redpen_star.png`
- [ ] **Batch 2+4（9 张绝技拼图）**：`sheet_skills_tt/gp/wp/ct/pb/bl.png`、`sheet_skills_mastery.png`、`sheet_skills_form_a/b.png`
- [ ] **Batch 3+4（19 张手牌拼图）**：`sheet_dir_*_atk/def.png`（12 张）、`sheet_dir_fu_4back/3back/5back.png`（3 张）、`sheet_dir_fm_4a/4b/3/5.png`（4 张）
- [ ] 确认每张图内**无任何文字、序号、水印**，拼图每格之间**留有明显纯色间隙**。
