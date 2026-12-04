# 《再开一局》V1 / V2 / V4 剪辑脚本（逐秒可执行版）

> **用途**：交给剪辑执行方，逐秒照做即可出片。
> **素材源**：`shots/promo/v3_footage_zh-CN/` 与 `v3_footage_en/`（各 11 条 clip，1280×720，manifest 齐全）
> **字幕源**：`docs/PROMO_VIDEOS_BRIEF_V3.md` 中英双语字幕，逐字使用，不得改写
> **输出**：每条片 16:9 横屏主版（Steam / B站 / YouTube），可选 9:16 竖版（中心安全区裁切）
> **剪辑注意**：底栏指令牌的收益标签在 1280×720 下有轻微叠字——用局部放大躲开底栏，或给底栏打轻微模糊+字幕覆盖；不要改 UI 代码

---

## V1 主 Trailer《脱下球衣之后》｜58 秒

**情绪**：传承重量感 + 逆袭爽感｜**结构**：一个人的两次绝杀
**素材映射**：
- `clip_01a`（16s）：序章比赛 3:3 → 4:3 胜利、#10 梅利纳 MVP
- `clip_01b`（9.43s）：更衣室来电 → 回乡抉择
- `clip_02`（9.99s）：青训提拔
- `clip_04`（12.38s）：战术书房
- `clip_06a`（10.13s）：0:0→1:0 进球（中期号）
- `clip_08`（6.4s）：王朝荣誉室 17/21 奖杯
- 插画：`story_veteran.webp`（可选开场）、`story_underdog_glory.webp`（夺冠）、`game_logo.webp`（片尾）

| 时间 | 素材 | 剪辑动作 | 中文字幕 | 英文字幕 |
|---|---|---|---|---|
| 0–3s | `clip_01a` 0–3s（3:3 比分、老将 #10 在场） | 冷开场，不加字幕，让比分和"序章决战实况"自己说话；音量只留球场环境音 | 无 | 无 |
| 3–10s | `clip_01a` 3–16s（4:3 胜利、#10 MVP 9.5 分） | 推镜到 MVP 卡片"梅利纳(老队长) #10 / 2粒进球"；BGM 低沉抒情起 | 38 岁，第 612 场。<br>90+2 分钟，雨幕里轰进最后一脚。<br>**他用自己的绝杀，告别了球员时代。** | 38. 612 appearances.<br>One last strike in stoppage time.<br>**He closed his playing career with a winner.** |
| 10–17s | `clip_01b` 0–7s（更衣室来电文本框） | 淡入转场；镜头停来电台词 | 挂靴那晚，老恩师来电：<br>"镇上那支你踢青训出来的草根队，七级联赛垫底，没人愿意接。"<br>"回来带这群孩子打回来吧。" | The night he hung up his boots, his old mentor called:<br>"Your hometown academy side is bottom of the seventh tier. No one will take them." |
| 17–22s | `clip_01b` 7–9.4s（清晨泥地球场抉择） | 慢推镜；鼓点渐入 | （承接上句）"回来带这群孩子打回来吧。" | "Come back and bring these kids back." |
| 22–30s | `clip_02` 0–8s（青训刮涂层、提拔小妖） | 硬切；局部放大到属性上涨 | 没有石油金主，那就亲手把青训小妖练成核心。 | No billionaire backing—build your golden generation from the academy. |
| 30–35s | `clip_04` 0–5s（战术书房翻书） | 翻书镜头接特训；节奏收紧 | 纸面不如豪门？用对手看不懂的战术掀桌子。 | Outgunned on paper? Rewrite the playbook. |
| 35–48s | `clip_06a` 0–13s（0:0→拍牌→1:0 GOAL 回放） | **全片高潮**：前半段正常速度看跑位，进球瞬间放慢 + 推镜到比分牌；副歌爆发 | **这一次，进球的不是他。**<br>场边拍牌——收益写在正面，代价写在背面。<br>决定由你下，球由他们进。 | **This time, he doesn't score.**<br>Slam a tactical card: the upside on one side, the price on the other.<br>You call it. They finish it. |
| 48–55s | `story_underdog_glory.webp` + `clip_08` 0–6s | 插画定格 → 实机荣誉室奖杯柜慢摇 | **【时间字幕：一年后】**<br>当年他脱下球衣离开的地方，<br>如今以主帅的身份赢了回来。 | **["One year later"]**<br>He left this pitch as a player.<br>He conquered it as a boss. |
| 55–58s | `game_logo.webp` | Logo 砸落定格 + BGM 淡出 | 《再开一局》 | ONE MORE MATCH |

**BGM**：`nostalgic_rock_ballad.m4a`（前半段）→ `matchday_climax.m4a`（35–48s 高潮）→ `trophy_lift_anthem.m4a`（48–58s 收尾）

---

## V2 钩子片《这一次，你不上场》｜22 秒

**情绪**：认知反转 + 掌控感｜**结构**：局部→全局的镜头反转
**素材映射**：`clip_06b`（王朝号 0:0→1:0，16.6s）为唯一素材
**关键**：前 3 秒的声音异物感是钩子成立的前提——用实时球场环境音，不用战报音

| 时间 | 素材 | 剪辑动作 | 中文字幕 | 英文字幕 |
|---|---|---|---|---|
| 0–3s | `clip_06b` 0–3s | **只取画面中心球场局部**（裁切到中间 1/3），看似 FM 战报；声音用实时球场环境音（球鞋摩擦草皮、球迷声浪、击球声） | 一封战报？ | Just another match report? |
| 3–6s | 同一素材，镜头猛地缩放拉远 | 快速 zoom out 露出全局 11 人实时跑位；环境音骤然放大 + 倒吸气 | **这不是在看球 —— 是在指挥球。** | **You're not watching. You're calling it.** |
| 6–18s | `clip_06b` 3–15s | 拍牌"咔"声 → 球员破门 → 比分 1:0 → GOAL 回放；副歌爆发 | **你不上场。你拍牌，他们绝杀。**<br>收益写在正面，代价写在背面。<br>每一张牌都是一次赌博。 | **You don't play it. You call it. They finish it.**<br>Upside on one side, price on the other.<br>Every card is a gamble. |
| 18–22s | `clip_06b` 尾帧 + `game_logo.webp` | Logo 砸落 + 收尾重击 | 足球游戏还能这样玩？《再开一局》 | A football game like this? ONE MORE MATCH |

**BGM**：`deckbuilders_swagger.m4a` 或 `relentless_drop_d_hard_rock.m4a`，在 3s 处做 drop 炸场

---

## V4 王朝片《更强一局》｜45 秒

**情绪**：沉淀感 + 传承温暖｜**结构**：时间的故事（跨赛季）
**素材映射**：
- `clip_05`（10.01s）：转会谈判
- `clip_09`（9.67s）：第 4 赛季报纸递进
- `clip_06b`（16.6s）：王朝号进球
- `clip_08`（6.4s）：王朝荣誉室 17/21 奖杯
- `clip_07`（13.69s）：赛季末衣钵传承

**关键**：`clip_09` 是 S4 乙级，`clip_08` 是 T1 王朝——**不能放在同一段连续叙事**，用"五年后"字幕分隔

| 时间 | 素材 | 剪辑动作 | 中文字幕 | 英文字幕 |
|---|---|---|---|---|
| 0–5s | `clip_05` 0–5s（转会谈判） | 冷开场，谈判决策瞬间定格 | 三轮报价，压价太狠对方就掀桌。 | Three rounds of negotiation. Lowball and they walk. |
| 5–12s | `clip_09` 0–7s（第 4 赛季报纸、王座加冕） | 报纸翻页推镜，赛季数字特写 | 每一期头版，都能剪下来钉进荣誉室。<br>从社区红砖球场，到乙级联赛。 | Clip every headline. Pin it to the honor board.<br>From a brick pitch to the second tier. |
| 12–17s | `clip_09` 7–9.7s（赛季传承锦囊） | 快速蒙太奇：S1→S4 报纸叠加闪切 | 一个赛季，比一个赛季强。 | Stronger, season after season. |
| 17–20s | 黑场 + 字幕卡 | **【时间字幕：五年后】** —— 必须，否则级别倒退穿帮 | 五年后。 | Five years later. |
| 20–28s | `clip_06b` 0–8s（王朝号比赛、1:0） | 情绪峰值：进球回放 + 球场声浪 | **冲级成功！**<br>从社区红砖球场，到王朝殿堂。 | **Promoted!**<br>From a brick pitch to a dynasty. |
| 28–38s | `clip_08` 0–6.4s（17/21 奖杯柜、T1 金杯） | 奖杯柜慢摇，推到 T1 超级联赛金杯特写 | 十七座奖杯，一整个王朝。 | Seventeen trophies. One dynasty. |
| 38–43s | `clip_07` 0–5s（老队长退役传承） | 老队长挂靴 → 钦点传人；温情 BGM | 老队长挂靴，你挑一个继承衣钵。<br>**那个孩子，踢进了锁定冠军的球。** | The captain hangs up his boots. You pick an heir.<br>**That kid scored the title-clinching goal.** |
| 43–45s | `game_logo.webp` | Logo 定格 + 淡出 | 打完一季，把底蕴与传奇带进下一季。《再开一局》 | Finish a season. Carry the legacy into the next. ONE MORE MATCH |

**BGM**：`training_ground_grit.m4a`（起）→ `championship_triumph.m4a`（20–38s 峰值）→ `nostalgic_rock_ballad.m4a`（38–45s 温情）

---

## 通用执行规范

1. **字幕**：ASS 字幕或 Pillow 渲染透明 PNG 叠加（避免 ffmpeg drawtext 中文乱码）；macOS 粗黑体 PingFang SC Semibold；1080p 下 ≥64px，4px 深色硬描边 + 硬投影；关键字用亮荧光绿 #C8F230 或朱砂红 #E03A2E
2. **横竖双版**：先做 16:9（1280×720），所有核心动作与大字幕落在中央安全区；9:16 竖版中心裁切到 720×1280
3. **音画**：BGM 统一 loudnorm -14 LUFS；片尾 1.5s 淡出；进球瞬间音效峰值不超 -6 dB
4. **红线**：不出现选秀开包/翻牌 UI、无新手引导弹窗、教练只下指令破门的是球员
5. **验收**：每条出片后抽帧检查（V1：3s/19s/41s/52s；V2：2s/4.5s/12s/20s；V4：3s/14s/24s/40s），确认无裁切错误、无字幕乱码、无机制错误

---

## 与旧管线的关系

`scripts/build_promo_v1.mjs` + `promo_render_v1.m` 是**旧的 22 秒快剪片管线**（已作废的分镜结构），不能直接套用新三条片。本脚本是执行指令，剪辑方可按此在剪映/PR/FFmpeg 中手工或半自动完成；如需全自动渲染，需另写适配三条片时间轴的合成器（本轮未包含）。

---

以上为行业通用方法论参考，具体效果受游戏品质、市场环境、执行力度等多重因素影响，不承诺审核结果与具体销量。
