# 《再开一局》全局美术与 UI 统一规范（v2.0）

> **适用范围**：`packages/game-ui` 全端界面（Steam 桌面端 / Android / Web / 微信小游戏）  
> **基准文档**：整合 [PITCH_PRINT_ART_AND_MOTION_SPEC.md](./PITCH_PRINT_ART_AND_MOTION_SPEC.md) 与当前各模块落地现状  
> **更新日期**：2026-11-30

---

## 一、现状诊断：四大视觉方言与收口原则

### 1.1 当前页面视觉方言盘点
项目主视觉规范为 **PITCH PRINT v1.0**（70% 深松石绿 `#0A1A14/#112920` + 20% 暖象牙印刷纸 `#F4EFE4` + 10% 高能信号色 `#E03A2E / #C8F230 / #D8A842` + 硬墨线偏移阴影），但随着各玩法模块独立迭代，当前界面出现了四套明显分化的视觉方言：

1. **标准 PITCH PRINT（门户 / 比赛日 / 赛后三选一 / 选秀）**：深松石底 + 暖纸实体卡 + 硬墨线偏移阴影。
2. **教练战术书房（`MetaScreen`）**：精装大书 + 手稿纸 + 楷体/宋体衬线字体（`HAND_FONT`）+ 水彩/粉笔质感；内部统一性极佳，但外围控件（底部出战条小按钮）与全局 HUD 存在尺寸断层。
3. **复古电视演播室（`LeagueScreen`）**：独立自建了 `ON AIR / PITCH TV` 顶栏，使用亮黄 `#F2B705`、青绿 `#2EB872` 与偏蓝灰 `#161E29` 表格底色，未接入全局 `drawBroadcastHeader` 与 `THEME` 色板。
4. **战术板与荣誉黑板（`TacticsScreen` / `TrophyRoomScreen`）**：`TacticsScreen` 的磁铁与状态徽章偏向高饱和现代扁平风；`TrophyRoomScreen` 黑板内部复古，但顶部工具条为现代硬边按钮，且全局底部 Toast 会遮挡门户页与荣誉室底部元素。

### 1.2 收口铁律：**「外壳统一，舞台沉浸」**
* **全局外壳 100% 统一**：所有带有左侧导航轨的页面，其顶栏（`drawBroadcastHeader`）、左侧导航（`drawNavRail`）、全局电台胶囊（`RadioOverlay`）、全局 Toast（`GameApp`）以及标准弹窗边框（`drawPrintCard`）必须严格使用 `THEME` Token，禁止各页面私自重绘一套顶栏或返回键。
* **场景舞台允许材质化，但须遵守色温与墨线规范**：
  * `MetaScreen`（书房）：允许使用精装书皮革、奶白纸张与 `HAND_FONT`（楷体/宋体）作为**书页与笔记正文**的专属字体；外围出战条与顶栏保持无衬线系统字体。
  * `LeagueScreen`（演播室）：保留胡桃木复古电视机外壳与 CRT 屏幕氛围，但内部高亮色、按钮色、表格行底色须逐步对齐 `THEME.BRASS`（`#D8A842`）、`THEME.LIME`（`#C8F230`）与深松石暗底（`#0E231B`），消除冷蓝灰 SaaS 表格感。
  * `TacticsScreen`（战术板）：球场磁铁棋子与侦察沙盘统一采用「粗墨线 `#111412` + 硬偏移阴影 `#07100C`」，去掉霓虹青发光边框。
  * `TrophyRoomScreen`（荣誉室）：黑板/软木墙/剪报墙三种底板保留实物材质，夹板抽屉与悬浮工具条统一使用暖纸卡与黄铜镶边。

---

## 二、全局组件与安全区规范

### 2.1 色彩与字体双轨边界
| 层级 | 色板 / 字体 | 适用范围 | 禁止事项 |
| :--- | :--- | :--- | :--- |
| **系统 HUD 与通用卡片** | `THEME`（`#0A1A14` / `#F4EFE4` / `#D8A842` / `#E03A2E` / `#C8F230`）+ `FONT_FAMILY`（无衬线） | 顶栏、导航轨、按钮、表格、球员卡、比赛 HUD、荣誉夹板 | 禁止使用未定义的 `#F2B705` / `#161E29` 等游离色值 |
| **手稿与档案正文** | `HAND_FONT`（`STKaiti / Songti SC / Georgia`）+ `#1F2421` / `#F2EAD6` | `MetaScreen` 书页节点与笔记批注、荣誉室剪报与旧物题签 | 禁止在通用表格或顶栏中混用手写衬线体 |

### 2.2 全局 Toast 与电台胶囊安全区
* **Toast 垂直安全区**：
  * 在底部存在常驻功能栏、夹板抽屉或大卡片的页面（`portal`、`hof`、`meta`、`post_match`、`season_end`），Toast 统一展示在**顶部主栏正下方（`y = 74`）**，彻底杜绝遮挡门户「队医与体能」卡片或荣誉室底部夹板摘要。
  * 其余底部留白充足的页面（`title`、`draft`、`roster` 等），Toast 保持在 `y = THEME.H - 52`。
* **电台胶囊（`RadioOverlay`）**：固定最大宽度并用 `fitText` 规范截断歌名，避免出现跨页截断长度不一的情况。

---

## 三、移动端（横屏 20:9 / 6 英寸）体验统一标准

横屏手机（如 `780×360 CSS px`）将 `1280×720` 设计稿等比缩小至约 **0.55×**。所有新老页面必须满足以下 4 条硬标准：

### 3.1 字号硬底线（设计像素 `>= 12px`）
* `CanvasKit.drawText`、`drawWrappedText` 与 `MetaScreen.drawHandText` 在 `IS_MOBILE` 下必须执行最小字号兜底（`>= 12px`，核心正文 `>= 13.5px`），严禁 `9.5px / 10.5px / 11px` 小字在手机端缩成 `5~6 CSS px`。

### 3.2 触控热区与防重叠间距
* **最小热区 `>= 44×44` 设计像素**：所有按钮（包括 `MetaScreen.drawPaperButton`、页签、翻页箭头、荣誉室悬浮工具条）统一走 `hits.addTouchTarget`。
* **相邻按钮间距 `>= 6px`、工具栏按钮高度 `>= 32px`**：防止 `addTouchTarget` 扩边后相邻按钮热区互相吞并（重点治理 `MetaScreen` 的 `S1~S4` 赛段按钮、`改通用/按赛段配`、抽屉翻页按钮，以及 `TrophyRoomScreen` 选中物件的悬浮编辑条）。

### 3.3 零纯悬停依赖（No Hover-Only）
* `IS_MOBILE` 下严禁把核心信息或引导文案藏在 `hits.isHovered(...)` 中：
  * `MetaScreen` 书架缩略卡直接展示清晰书名与完成度进度条，不依赖悬停提示。
  * 装备抽屉底部提示在移动端改为引导点击或滑动翻页（而非「悬停卡片在右侧看详情」）。

### 3.4 触屏滑动翻页兜底
* 所有支持鼠标滚轮（`onWheel`）的面板（`MetaScreen` 装备抽屉、`TrophyRoomScreen` 藏品夹板、`LeagueScreen` 榜单），必须同步支持**手指拖拽滑动翻页**（`onPointerDown` / `onPointerMove` / `onPointerUp`）。

---

## 四、荣誉室（`TrophyRoomScreen`）全量收藏接入规范

为让荣誉黑板成为真正的「主帅生涯博物馆」，将已有核心系统数据与 203 张战术书房/主界面美术资源全面接入荣誉室：

| 展品类型 (`ShowcaseItemKind`) | 数据源 | 复用美术资源 | 夹板归属与黑板形态 |
| :--- | :--- | :--- | :--- |
| **新版主动绝技 (`skill`)** | `V6_ACTIVE_SKILLS`（全量 59 技）+ `ast.unlockedSkills` | `sk_<skill_id>.webp`（59 张全量贴纸） | 替换旧版 16 张硬编码，支持全量 59 绝技贴墙与详情查看 |
| **临场战术手牌 (`directive`)** | `V6_DIRECTIVES`（122 张，含 18 张 3TP 皇家融合牌） | `dir_<directive_id>.webp`（122 张插画） | 新增「手牌」分栏，已解锁牌可贴墙并展示 TP 费用与区域标签 |
| **战术典籍 (`book`)** | `getAllTacticalBooksProgress(ast)`（9 本书） | `book_spine_*` + `book_spine_gold_overlay` | 新增「典籍」分栏，100% 完本后解锁金框典藏封面贴墙 |
| **双书合参火漆 (`fusion`)** | `V6_FUSION_KEYSTONES`（18 枚）+ `ast.unlockedFusions` | `stamp_fusion_wax` | 收录于「典籍」分栏，展示红火漆印章与合参套路铭牌 |
| **执教宗师章 (`seal`)** | `getMasterySealLevelInfo(ast)`（Lv.0–9） | `seal_rank_lv0` ~ `seal_rank_lv9` | 收录于「典籍」分栏，随完本数自动升级的金属徽章 |
| **编年史海报 (`chronicle`)** | `league.getChronicles()`（7 篇跨赛季编年史） | `chronicle.artId` | 「编年史」分栏新增「贴上黑板 +」，已开启/圆满章节可上墙 |
| **球场升级明信片 (`stadium`)** | `league.getBestTierReached()`（T7→T1） | `bg_portal_stadium_t1` ~ `t7` | 归入「旧物」分栏，每解锁新联赛级别获得对应主场纪念明信片 |
