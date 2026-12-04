# 《主教练战术书房》美术返修出图提示词包（包一）

> 统一画风基准：**PITCH PRINT v1.0**（复古足球战术刊物 / 暖米档案纸 / 扁平 Risograph 印刷油墨与手绘粉笔线条）。严禁 3D 金属浮雕、暗黑奇幻发光、厚重渐变与复杂花边。

---

## 1. 右侧《主教练笔记》干净暖纸底图（优先返修）

- **替换目标文件**：`apps/steam/assets/art/study/study_notebook_paper.webp`
- **建议生成尺寸**：`672 × 936`（竖版 `3:4` 比例，对应页面渲染框 `336 × 468` 的 2x 高清）
- **文件格式**：不透明背景（`.png` 导出后转 `.webp`）
- **返修原因**：原图四周装饰过重（顶部 5 颗星、左右红绿箭头边带、右侧球场线、底部秒表），挤压正文排版宽度并抢夺中央大书的视线焦点。

### English Prompt (推荐直接粘贴生图)
```text
Top-down flat scan of a clean vintage football coach's archival notebook page, warm cream ivory textured cotton paper (#F2EAD6), faint horizontal ruled lines in muted warm grey, one single thin vertical crimson margin line near the left edge, subtle minimal monochrome fountain-pen ink sketch of a referee whistle watermark in the very top-left corner only. Over 85% of the center and right area is completely clean empty ruled paper with generous blank margins, soft natural paper grain, flat Risograph editorial print aesthetic, zero borders, zero stars, zero chevrons, zero stopwatches, zero pitch diagrams, zero text, crisp 2D flat lighting.
```

### 中文补充约束
- 中央与右侧 **85% 以上区域必须是干净的暖米色细横格纸面**，不要任何五星、红绿锯齿边、球场线、秒表或折线装饰。
- 仅保留左侧一条细红装订竖线 + 左上角极轻的单色钢笔口哨小水印，确保文字排版清晰、主次不抢中央战术大书。

---

## 2. 「双书合参 · 奇点」扁平印刷火漆/橡胶印章（建议返修）

- **替换目标文件**：`apps/steam/assets/art/study/stamp_fusion_wax.webp`
- **建议生成尺寸**：`256 × 256`（`1:1` 正方形）
- **文件格式**：**透明底 PNG**（`alpha` 通道干净无白边，导出后转 `.webp`）
- **返修原因**：原图偏 3D 暗黑奇幻金属硬币质感，与墨绿格战术手稿纸的扁平印刷/粉笔手绘风略有违和。

### English Prompt (推荐直接粘贴生图)
```text
Isolated flat 2D rubber ink stamp emblem on pure transparent background, PITCH PRINT vintage football editorial Risograph style, muted vermilion crimson (#B91C1C) and warm brass gold (#C89B3C) two-tone flat ink, double-ring circular seal border containing a clean minimalist crossed tactical arrows crest inside, slight organic archival ink stamp grain, flat vector print look, NO 3D bevel, NO metallic shine, NO dark fantasy style, NO drop shadow, NO text.
```

### 中文补充约束
- 必须是**纯透明背景、无外投影、无 3D 金属高光**的扁平朱红/暖铜双色印章。
- 中心图案为极简交叉战术箭头，方便直接盖印在墨绿黑板手稿纸的天头处。

---

## 3. （可选）手稿节点纯白/暖金粉笔小图标

> 说明：代码包二已经将手稿中所有被动/原点/阵型/完本印节点统一替换为**纯代码手绘扁平粉笔矢量线**，已消除原本的 3D 暗黑奇幻图标违和感。如后续希望进一步替换为手绘笔触 PNG，可按以下规范出图：

- **建议尺寸**：`128 × 128`（`1:1` 透明底 PNG → `.webp`）
- **统一通用 Prompt 模板**：
```text
Isolated flat 2D hand-drawn white and warm-gold chalk icon on pure transparent background, minimalist football tactics chalkboard sketch style, crisp single-weight chalk linework with subtle organic chalk texture, [REPLACE WITH SUBJECT: e.g. "three-player passing triangle with arrows" / "four-man backline defensive formation dots" / "tactical target crosshair"], flat graphic, NO circle frame, NO background, NO 3D shading, NO glow, NO text.
```
