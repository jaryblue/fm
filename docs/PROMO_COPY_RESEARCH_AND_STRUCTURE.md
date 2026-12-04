# 《再开一局》宣发文案调研与重写稿

> **文档目的**：把 Steam 短描述、胶囊图副标和视频封面的文案彻底改成**玩家一眼能懂的人话**，不再用“策划黑话”和“营销方法论”自我感动。  
> **更新日期**：2026-12-05（基于新一轮 Steam 实盘调研 + 代码真实数值核对重写）

## 一、先说清楚：之前那版文档到底哪儿“不说人话”

1. **文档本身像汇报 PPT，不像写给玩家的**  
   满篇“四模块结构”“差异承诺句”“内容量句”“情绪化标签”，套完公式之后，写出来的句子生硬得像填空题。
2. **嘴上说不外泄内部术语，正文里照样全是术语**  
   比如“刮开球探迷雾”“在战术书房配好流派”“每套战术都有代价——但另一本战术书的被动节点能把它堵上”。没玩过游戏的人看到“另一本战术书的被动节点”，根本不知道你在说什么。
3. **只看了几个没卖动的竞品，漏掉了真正跑出来的标杆**  
   旧文档只列了 RULEBALL（2 篇评测）和 Tactilite（6 篇评测），得出“同赛道没人跑出来”的结论。其实 Steam 上有**真卖得动的直接参考**（见第二节），它们全都在老老实实说人话。
4. **把游戏里的数字写错了**  
   核对过代码后发现：旧文档写的“17 座奖杯、9 级金字塔”都不准。当前代码里是 **7 级联赛金字塔**（`LeagueScheduler.ts`，T7 业余到 T1 超级联赛）和 **21 座奖杯**（`TrophyRoomScreen.ts`，7 座联赛杯 + 10 座里程碑杯 + 4 座杯赛，旧图里的 17/21 只是某次存档的解锁进度）。

## 二、新一轮调研：真正卖得动的游戏怎么说话

这次不再拿没人玩的冷门竞品凑数，直接看**足球/教练策略**和**肉鸽构筑**里真正跑出来的 Steam 商店页原文。

### 1. 同赛道真跑出来的标杆

| 游戏 | 市场表现 | Steam 短描述原文（节选/全文） | 它好在哪（人话拆解） |
| :--- | :--- | :--- | :--- |
| **Football, Tactics & Glory** | 4,009 篇评测，87% 特别好评 | *"XCOM meets Football Manager. Here, veterans of turn-based games outplay seasoned football managers. **Your opponent has better players? You have better tactics.** Combine your tactical edge with smart club management and take a little-known club to the top of world football."* | 整段最抓人的一句就是大白话：**“对手球员比你好？你战术比他强。”** 不讲任何系统名词，直接给足“以弱胜强”的爽感。 |
| **NUTMEG!**（2026-03 发售） | 420 篇评测，90% 特别好评 | *"NUTMEG! is a nostalgic football manager game with a deckbuilding twist, set in the '80s and '90s. Relive the days when the tackles were as hard as the mullets were long and football was about football."* | 2026 年刚跑出来的“复古足球经理 + 牌组构筑”。第一句直接报品类，第二句全讲人味和时代感，**零系统黑话**。至于“没时间玩 FM 的最佳平替”，是《福布斯》评测帮它说的，不是它自己硬蹭。 |
| **《电竞教父》**（Esports Godfather） | 1,115+ 英文评测（94% 好评），中文区爆款 | *"《电竞教父》是一款以MOBA竞技为题材的策略类卡牌游戏。在这里，你将化身为一名电竞俱乐部的教练，亲自打造属于你的战队！从零组建，你将会为战队制订怎样的打法风格？不断变化的版本环境，你又能否得出致胜的独特理解？"* | 同为“当教练 + 卡牌构筑”。全文不提“费率”“词条”“被动树”，就问玩家两个带入感极强的问题：你带队怎么打？版本变了你怎么赢？ |

### 2. 头部肉鸽怎么把复杂机制讲成大白话

| 游戏 | 市场表现 | Steam 短描述原文 | 值得学的点 |
| :--- | :--- | :--- | :--- |
| **Balatro（小丑牌）** | 10 万+ 评测，98% 好评如潮 | *"The poker roguelike. Balatro is a hypnotically satisfying deckbuilder where you play illegal poker hands, discover game-changing jokers, and trigger adrenaline-pumping, outrageous combos."*（中文：打非法牌局、发掘改变局势的小丑牌、引爆连锁效应） | 它从不解释“倍率槽”“乘法区怎么叠加”，只说**结果和爽感**——打非法牌局、爆连锁。 |
| **Backpack Battles（背包乱斗）** | 5,600+ 评测，92% 特别好评 | *"A PvP inventory management auto battler! Buy and craft powerful items, then carefully arrange them in your backpack."* | 两句话，小学生都能看懂，没一句废话。 |
| **Slay the Spire（杀戮尖塔）** | 头部标杆 | *"我们将卡牌游戏与Roguelike游戏融为一体，制作出了这款最棒的单机组牌游戏。打造出独一无二的牌组、遇见无数离奇的生物、发现威力强大的遗物、去屠戮这座高塔吧！"* | 直接告诉你玩什么、干什么、最后去干掉谁。 |

### 3. 反面教材（之前调研过但没跑出来的同赛道）

- **RULEBALL**（2 篇评测，在线峰值 1 人）& **Tactilite**（6 篇评测）：写法偏说明书，且自身产品没跑出来，不值得照抄句式（比如 *"You don't play the match. You..."* 这种句式就别去撞了）。

### 4. Steam 短描述的硬规则（不是玄学）

综合 Steamworks 规范与 SteamPageAnalyzer（2026 年 373 个商店页实测）、Presskit.gg 指南：

- **上限 300 字符，纯文本**：不能换行、不能加粗、不能放链接。它会直接出现在搜索页、推荐栏、Discord 分享卡片和 Google 搜索结果里。
- **字数是上限，不是 KPI**：英文版建议压在 **200–250 字符**（实测中位数 232 字符；写到 290 并不比 210 转化高，反而容易在多语言翻译或外部卡片里被截断）。中文 70–100 字最舒服。
- **唯一检验标准——“微信群安利测试”**：假设你刚玩上头，要在群里用两三句话把这游戏安利给哥们，你会怎么打字？凡是平时聊天绝不会说出口的词（比如“被动节点”“流派构筑奇点”“球探迷雾”），一律砍掉。

## 三、把我们游戏的卖点翻译成“人话”

先对齐代码里的**真实家底**：7 级联赛金字塔（T7 草根到 T1 超级联赛）、21 座奖杯、6 大流派 + 3 套阵型战术书、青训提拔小妖 + 球探侦察、比赛 2D 实时对抗 + 场边出指令牌 + 绝技翻盘。

下面这张表专门用来**杀黑话**：

| 策划/内部说法（别往外写） | 玩家一听就懂的人话 |
| :--- | :--- |
| 刮开球探迷雾提拔小妖 | 没钱买巨星，就自己去青训营挖苗子、练核心 |
| 在战术书房配好流派 / 3TP 融合奇点 | 把不同流派的招数混着拼，攒出对手看不懂的怪战术 |
| 每套战术都有代价——但另一本战术书的被动节点能把它堵上 | 猛招都有破绽，但拿另一套战术去补短板，弱旅也能掀翻豪门 |
| 场边实时拍牌（内部叫法“拍牌”） | 比赛踢起来了也不用干看着，场边直接出牌换打法、改写比分 |
| 9 级金字塔、17 座奖杯（旧版写错了） | 从七级草根踢到超级联赛、集齐 21 座奖杯（按代码实装口径） |
| 追着 FM 打 / FM 里你只能看 | **绝不提 FM**。把痛点变成我们自己的爽点：“不用苦熬几十小时”“比赛不再只能干看着” |

## 四、精简后的写作结构（3 步就行，别硬凑 4 块）

Steam 短描述就干三件事，顺序自然，读起来像人说话：

1. **一句亮明身份**：让想玩这类游戏的人三秒认出来（足球肉鸽 / 快节奏足球教练游戏）。
2. **讲清玩起来爽在哪**：挑最抓人的 2–3 个具体动作——挖小妖、拼怪战术、比赛时亲手出牌翻盘。**说效果，不解释底层机制**。
3. **给个奔头和体量感**：从七级草根打到超级联赛，半小时一局，随时能再开一局。

> 至于“36 岁老将挂靴回乡带队”的温情故事，**留给宣传片开场和商店长描述**。短描述只有几秒阅读时间，先让玩家知道这游戏怎么玩、为什么爽，比讲背景故事重要得多。

## 五、三套可直接拍板的短描述成稿（中英双语）

三套方案都不提 FM、不含内部黑话，英文版全部压在 **200–215 字符**（远低于 300 字符上限，留足翻译和外链预览余量）。

### 方案 A：最稳 · 玩法直给（推荐首选）

- **中文（82 字）**：  
  一款快节奏足球肉鸽。没钱买巨星，就自己挖青训小妖、拼出对手看不懂的怪战术；比赛踢起来了也不用干看着，场边直接出牌改打法。半小时一局，带七级草根球队一路踢上超级联赛。
- **英文（201 字符）**：  
  `A fast-paced football roguelite. Scout hidden wonderkids, mix unorthodox tactics, and play live cards from the touchline to flip the match. Take a 7th-tier underdog to the top flight in 30-minute runs.`
- **适合场景**：冷启动转化最稳，兼顾球迷和肉鸽玩家，三秒能懂。

### 方案 B：强差异 · 专打“比赛只能干看着”的爽点

- **中文（85 字）**：  
  一款比赛不用干看着的足球肉鸽。场边实时出牌改打法，把不同套路混着拼，专治纸面实力比你强的豪门。从七级业余联赛起步，挖小妖、攒战术、掀翻强队，半小时就能踢完一局。
- **英文（214 字符）**：  
  `A football roguelite where you don't just watch the match. Play live tactical cards from the touchline, combine wild playstyles to beat richer clubs, and lead a grassroots team across 7 divisions in 30-minute runs.`
- **适合场景**：主打“临场指挥 + 以弱胜强”，对玩过传统足球经理但嫌太闷的玩家杀伤力最大。

### 方案 C：有画面感 · 穷球会逆袭味

- **中文（84 字）**：  
  没有石油金主，只有一支七级垫底球队和你的战术板。在这款足球肉鸽里，自己养青训核心、拼出奇葩战术组合，比赛关键时刻场边出牌绝杀对手。半小时一局，把 21 座奖杯全赢回来。
- **英文（213 字符）**：  
  `No billionaire owner. Just a 7th-tier club, a youth academy, and your playbook. In this football roguelite, build crazy tactical combos, call live plays from the touchline, and chase 21 trophies in 30-minute runs.`
- **适合场景**：情绪和画面感最强，和《再开一局》复古漫画画风、荣誉黑板收集感最贴。

## 六、顺手同步：胶囊图副标与视频封面（同样说人话）

短描述定下来之后，主图和封面不用另起炉灶，直接拆短句用（绝不提 FM）：

| 物料 | 中文短句 | 英文短句 |
| :--- | :--- | :--- |
| **主胶囊图副标 A（节奏向）** | 半小时一局，带草根队踢上超级联赛 | Take a 7th-tier club to the top in 30 minutes. |
| **主胶囊图副标 B（玩法向）** | 比赛不用干看着，场边出牌改写比分 | Don't just watch. Play live cards to flip the match. |
| **主宣传片封面（故事向）** | 脱下球衣之后，以主帅身份赢回来 | He left as a player. He won it back as a boss. |
| **玩法短片封面（爽点向）** | 没有石油金主，靠怪战术掀翻豪门 | No billionaire owner. Outsmart the giants. |

## 七、现在只需要拍板这 3 件事

1. **短描述选方案 A、B 还是 C**（或者挑其中两句拼一版）。
2. **核对“半小时一局”是否符合实际体感**：目前 7 级联赛每季 18–34 轮，普通玩家打完一局（一赛季或一次冲级循环）真实耗时如果是 20 分钟还是 40 分钟，按真实体感改这个数字，别让玩家进来觉得被骗。
3. **定稿后同步替换**：把选定的口径同步到 `docs/PROMO_ART_COPY.md`（去掉里面残余的“FM 里你只能看”等直接点名句）以及 Steam 商店页中英文配置；上线后再拿胶囊图 A/B 测点击率。
