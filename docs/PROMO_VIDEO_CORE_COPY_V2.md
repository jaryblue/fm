# 《再开一局》四条宣传片核心文案 v2.1（宣发评审稿）

> **用途**：宣发层面评审——每条视频的主线、功能串联、核心文案与情绪落点。
> **相对 v1 的修正**：v1 脚本（PROMO_FEATURES_AND_STORY_SCRIPT_V1.md）第 4 幕写了"场边拍板，亲手打进绝杀球"，与游戏机制不符——**教练下指令，破门的是场上球员**。本版已按仓库实际实现重写，并在每条标注功能依据。
> **v2.1 相对 v2.0 的修正**：
> 1. V1 幕5 加时间字幕"一年后"，解决"球员→主帅"的时间线跳跃；
> 2. V2 前 3 秒改为**局部 FM 式画面 + 实时球场环境音埋异物感 → 缩放拉远露全局**，用镜头语言讲反转，删掉"普通比赛"平铺开场；
> 3. V3 砍掉六流派报菜名，全片只打"五后卫×疯狂高压"一个反常识组合；
> 4. V4 补夺冠冲级爽镜头做情绪峰值，结尾改为"继承人踢进锁定冠军的球"。
> **依据文件**：`packages/game-ui/src/screens/PrologueScreen.ts`、`packages/core/src/i18n/locales/zh-CN.ts`、`zh-CN-world.ts`、`zh-CN-manager.ts`、`zh-CN-match.ts`、`zh-CN-v6skills.ts`、`zh-CN-cards.ts`。

---

## 〇、四条视频的情绪总纲

| 编号 | 定位 | 时长 | 平台 | 一句话情绪目标 | 情绪类型 |
|---|---|---|---|---|---|
| **V1** | 主 Trailer《脱下球衣之后》 | 55–60s | Steam / B站 / YouTube | 让人记住"同一个人，两次绝杀" | 传承的重量感 + 逆袭爽感 |
| **V2** | 钩子片《这一次，你不上场》 | 20–25s | 抖音 / TikTok / 视频号 | 前 3 秒让手指停住 | 认知反转的惊讶 + 掌控感 |
| **V3** | 构筑片《掀翻豪门的战术书》 | 40–50s | Steam / B站 / YouTube | 让人想立刻开一局试套路 | 智斗的优越感 + 构筑贪欲 |
| **V4** | 王朝片《更强一局》 | 35–45s | Steam / B站 / YouTube | 让人想"再开一季" | 沉淀感 + 代际传承的温暖 |

**情绪主线**：V1 建立"这个人值得追随" → V2 用反差拉新 → V3 证明"有深度" → V4 证明"能长期玩"。四条共用同一套 PITCH PRINT 视觉，但**每条只打一种情绪**，不混。

---

## 一、V1 主 Trailer《脱下球衣之后》

- **主线**：球员绝杀谢幕 → 恩师来电 → 回乡执教 → 场边拍牌 → 以主帅身份赢回来
- **功能串联**：序章绝杀（情绪）→ 恩师来电/分岔抉择（叙事）→ 青训提拔 + 战术书房（建队）→ 比赛日拍牌（核心玩法）→ 冲级夺冠/荣誉室（闭环）
- **怎么串**：**两次绝杀的呼应**——开场他自己踢进 90+2' 绝杀，高潮他拍牌让年轻人踢进绝杀。同一座球场，两种身份。这个呼应既是情绪钩子，也天然解释了"拍牌≠自己射门"。
- **红线**：不出现开包/翻牌 UI；不出现新手引导弹窗。

| 幕 | 画面依据 | 中文字幕 | 英文字幕 | 情绪落点 |
|---|---|---|---|---|
| **1 终场绝唱** | `prologue_02_last_kick` 暴雨 + 子弹时间准星 + 凌空爆射 + 金纸屑 | 38 岁，第 612 场。<br>90+2 分钟，雨幕里轰进最后一脚。<br>**他用自己的绝杀，告别了球员时代。** | 38. 612 appearances.<br>One last strike in stoppage time.<br>**He closed his playing career with a winner.** | 震撼 → 不舍 |
| **2 未接来电** | `prologue_03_farewell_phone` 更衣室来电 + `prologue_04_hometown_club` 清晨泥地球场 | 挂靴那晚，老恩师来电：<br>"镇上那支你踢青训出来的草根队，七级联赛垫底，没人愿意接。"<br>"回来带这群孩子打回来吧。" | The night he hung up his boots, his old mentor called:<br>"Your hometown academy side is bottom of the seventh tier. No one will take them."<br>"Come back and bring these kids back." | 沉静 → 被召唤 |
| **3 青训与战术** | 青训营提拔小妖 + 战术书房书页 + 双环天赋对齐 | 没有石油金主，那就亲手把青训小妖练成核心。<br>纸面不如豪门？用对手看不懂的战术掀桌子。 | No billionaire backing—build your golden generation from the academy.<br>Outgunned on paper? Rewrite the playbook. | 憋屈 → 蓄力 |
| **4 场边拍牌** | `MatchDayScreen` 10Hz 对抗 + 卡牌正反面收益/代价 + 拍牌 + 球员破门 | **这一次，进球的不是他。**<br>场边拍牌——收益写在正面，代价写在背面。<br>决定由你下，球由他们进。 | **This time, he doesn't score.**<br>Slam a tactical card: the upside on one side, the price on the other.<br>You call it. They finish it. | 掌控 → 爆发 |
| **5 重回巅峰** | `story_underdog_glory` 雨夜夺冠 + 《绿茵快报》头条 + 荣誉室 + Logo | **【时间字幕：一年后】**<br>当年他脱下球衣离开的地方，<br>如今以主帅的身份赢了回来。<br>《再开一局》 | **["One year later"]**<br>He left this pitch as a player.<br>He conquered it as a boss.<br>ONE MORE MATCH | 凯旋 → 余韵 |

**功能依据**：序章文案 `prologue.s0_body`（"职业生涯第 612 场"）、`prologue.s1_goal_body`（球员本人绝杀后挂靴）、`prologue.s2_body`（恩师来电与草根队七级联赛垫底）；拍牌语义 `eng.card_played_normal`（"教练打出【X】临场指令生效"）。

---

## 二、V2 钩子片《这一次，你不上场》

- **主线**（v2.1 重写）：局部 FM 式画面 → 镜头缩放拉远露全局 → 拍牌掌控（**只讲拍牌一件事**）
- **功能串联**：比赛日 10Hz 全局实时模拟 → 卡牌收益/代价 → 球员破门 → 比分跳变。不铺陈剧情、不串其他系统。
- **怎么串**：**用镜头语言讲反转**——先只截画面中心的球场局部，看起来像一封平平无奇的 FM 战报；字幕出现的同时镜头猛地拉远，露出 11 人全局实时跑位，观众自己发现"这不是在看球，是在指挥球"。**声音先埋异物感**：FM 是文字战报+静态音效，本片用实时球场环境音（球鞋摩擦草皮、球迷声浪、击球声），让耳朵先觉得"不对"，眼睛才会留下来找原因。
- **红线**：前 3 秒**禁用选秀开包画面**（旧版 `PROMO_VIDEO_PRODUCTION_PLAN.md` 的 0–3s 翻牌开场必须改掉）。

| 时段 | 画面 | 声音 | 中文字幕 | 英文字幕 |
|---|---|---|---|---|
| 0–3s | 只截画面中心的球场局部，看似 FM 模拟画面 | **实时球场环境音**（球鞋摩擦草皮、球迷声浪、击球声），不用 FM 战报音 | 一封战报？ | Just another match report? |
| 3–6s | 镜头猛地缩放拉远，露出全局 11 人实时跑位 | 环境音骤然放大 + 倒吸气 | **这不是在看球 —— 是在指挥球。** | **You're not watching. You're calling it.** |
| 6–20s | 悬停看卡牌正反面 → 拍牌 → 球员破门 → 比分跳变 | 拍牌"咔"声 + 音效爆发 | **你不上场。你拍牌，他们绝杀。**<br>收益写在正面，代价写在背面。<br>每一张牌都是一次赌博。 | **You don't play it. You call it. They finish it.**<br>Upside on one side, price on the other.<br>Every card is a gamble. |
| 20–22s | Logo 砸落 | 收尾重击 | 足球游戏还能这样玩？《再开一局》 | A football game like this? ONE MORE MATCH |

---

## 三、V3 构筑片《掀翻豪门的战术书》

- **主线**（v2.1 重写）：抛反常识命题 → 对手看不懂 → 揭示怎么做到 → 滚雪球
- **功能串联**：五后卫阵型 × 高位逼抢 → 内外双环天赋对齐点亮融合奇点 → 赛后三选一战利品 → 越往后越强
- **怎么串**：**单点击穿**——全片只打"五后卫×疯狂高压"这一个反常识组合，砍掉六流派报菜名（一口气念六个流派是功能说明书，不是情绪）。情绪线：**怀疑 → 惊讶 → 恍然大悟 → 贪欲**，每一幕都服务于"智斗优越感"。
- **注意**：泛用户看不懂 3TP、双环等术语，文案里不出现这些字样，只说"对齐两套天赋、点亮融合奇点"。

| 段落 | 画面 | 中文字幕 | 英文字幕 |
|---|---|---|---|
| 起（抛反常识） | 战术板：五后卫阵型 vs 对手高压（数值对比） | **五后卫，踢疯狂高压？** | Five at the back. High press. Really? |
| 承（对手看不懂） | 实机：对手持球推进，我方五后卫突然整体前压反抢断球 | 对手算不到这一步。 | They never saw it coming. |
| 转（怎么做到） | 内外双环旋转对齐 → 融合奇点发光 | 对齐两套天赋，点亮融合奇点——<br>把不可能的组合，变成你的武器。 | Align two talent rings. Unlock the fusion—<br>turn the impossible into your weapon. |
| 合（滚雪球） | 赛后战利品三选一 → 下一场 | 赢一场，拿一张牌。<br>越往后，你的套路越无解。 | Win a match, take a card.<br>Every round, your build gets nastier. |
| 尾 | Logo | 《再开一局》——每局都是新套路。 | ONE MORE MATCH — a new build every run. |

**功能依据**：`style.tiki_taka` 等六流派定义（`zh-CN.ts`）；`trophy.fusion_sub_off`（"{style} × {sys} · 在双环天赋对齐后解锁"）；`pm.cta_reward_3choose1`（"领取赛后战利品 (3选1)"）。

---

## 四、V4 王朝片《更强一局》

- **主线**（v2.1 重写）：从草根到王朝，把底蕴带进下一季
- **功能串联**：球探迷雾（刮涂层）→ 三轮报价谈判 → 《绿茵快报》剪报 → 荣誉室 → **夺冠冲级爽镜头（情绪峰值）** → 老队长衣钵传承
- **怎么串**：**时间跨度 + 一个峰值**——用 Season 1 → 2 → 3 的跳跃串起；v2.0 全程是管理动作、情绪曲线是平的，v2.1 在"转"段插入夺冠冲级爽镜头做峰值，结尾让"继承人踢进锁定冠军的球"，把传承落在一个具体瞬间而不是一句字幕。情绪线：**沉淀 → 蓄力 → 爆发 → 温暖**。
- **注意**：衣钵传承必须绑定一个具体进球瞬间，否则又变成冷冰冰的功能说明。

| 段落 | 画面 | 中文字幕 | 英文字幕 |
|---|---|---|---|
| 起 | 球探报告刮开银膜涂层 | 看不清的潜力，刮开才知道。 | You won't see the potential until you scratch it. |
| 承 | 转会谈判三轮报价档位 | 三轮报价，压价太狠对方就掀桌。<br>小球会的转会生存战。 | Three rounds of negotiation. Lowball and they walk.<br>Survival tactics for a small club. |
| 转（**情绪峰值**） | 《绿茵快报》夺冠冲级头版 → 雨夜庆祝 → 剪报钉入荣誉室黑板 | **冲级成功！**<br>从社区红砖球场，到王朝殿堂。 | **Promoted!**<br>From a brick pitch to a dynasty. |
| 合 | 老队长挂靴 → 指定新星继承衣钵 → **继承人踢进锁定冠军的球** | 老队长挂靴，你挑一个继承衣钵。<br>**那个孩子，踢进了锁定冠军的球。** | The captain hangs up his boots. You pick an heir.<br>**That kid scored the title-clinching goal.** |
| 尾 | Logo | 打完一季，把底蕴与传奇带进下一季。<br>《再开一局》——更强一局。 | Finish a season. Carry the legacy into the next.<br>ONE MORE MATCH — stronger every season. |

**功能依据**：`roster.ya_scratch_foil`（"点击刮开银膜涂层 · 揭晓品质与潜力"）；`roster.neg_opening_hint`（"首轮报价档位，对方耐心有限；压价过低可能导致谈判破裂"）；`trophy.clips_empty_desc`（剪报钉入荣誉黑板）；`season_end.succ_sub`（"老队长已挂靴转任主教练，请从 n 名新星中指定接班人"）；`bio.ev.heir`（"继承老队长 #10 衣钵"）。

---

## 五、核心情绪自检表（v2.1 已逐条过一遍）

| 视频 | 目标情绪 | v2.1 承载点 | 判断 | 残留风险 |
|---|---|---|---|---|
| V1 | 传承重量感 + 逆袭爽感 | 幕1 自己绝杀 / 幕4 让球员绝杀 + 幕5"一年后"字幕 | ✅ 到位 | 幕2 恩师来电信息量大，5 幕全塞可能超 60s |
| V2 | 认知反转 + 掌控感 | 局部→全局缩放 + 实时球场环境音埋异物感 | ✅ 到位（按用户方案重写） | "赌博"一词在部分地区商店文案需谨慎，可视情况改"赌注" |
| V3 | 智斗优越感 + 构筑贪欲 | 单打"五后卫×疯狂高压"，怀疑→惊讶→恍然→贪欲 | ✅ 到位（已砍报菜名） | 需确认实机真能演出"五后卫整体前压反抢"的画面 |
| V4 | 沉淀感 + 传承温暖 | 夺冠冲级做峰值 + 继承人踢进锁定冠军的球 | ✅ 到位（已补峰值） | 情绪镜头最多的一条，需控制不超 45s |

---

## 六、边界说明

以上为行业通用方法论参考，具体效果受游戏品质、市场环境、执行力度等多重因素影响，不承诺审核结果与具体销量。所有"功能依据"均来自当前仓库代码，若后续版本调整机制，文案需同步复核。
