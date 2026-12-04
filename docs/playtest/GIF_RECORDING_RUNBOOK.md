# E2E 出 GIF 动图 · 执行人交接手册

> 这份文档给执行人用：**照着做就能跑出游戏玩法的 GIF 动图**。
> 不需要懂游戏源码，不需要懂 GIF 编码原理。
> 文档版本：2026-12-04 · 基于已实测跑通的单条录制脚本。

---

## 0. 先看清楚：现在能用的只有一个命令

| 功能 | 状态 | 命令 | 说明 |
|---|---|---|---|
| **单条全流程演示 GIF** | ✅ **已跑通，现在就能用** | `npm run record:gif` | 录一条从标题页到联赛演播室的完整演示，约 10 秒 |
| 批量分玩法 GIF（10–14 段） | ❌ **尚未实现** | `npm run record:all-gif` ← **这个命令现在不存在，别跑** | 方案在 `GIF_RECORDING_PLAN.md`，需要 AI 先写脚本 |

**给执行人的一句话**：如果你是来"把各玩法都录一遍"的，先看第 6 节——那部分脚本还没写，需要先让 AI 写好脚本你再跑。如果你只是要一条演示 GIF，跑 `npm run record:gif` 就行。

---

## 1. 这套东西是干嘛的

用自动化脚本模拟玩家点击游戏，在关键操作处密集截图，再把截图拼成 GIF 动图。

- **能证明**：游戏流程能跑通、画面确实在动、操作反馈确实出现
- **不能证明**：游戏"好玩"、真人的实际操作感受（脚本按固定坐标点击，不是真人在玩）

一句话定位：**操作演示动图**，不是试玩录像。

---

## 2. 环境准备（只需一次）

```bash
cd /Users/jary/WorkBuddy/zaikaiyiju

# 1) 确认 Node 版本（已验证 v22.22.2）
node --version

# 2) 安装依赖（gifenc 已在 package.json，装一次即可）
npm install

# 3) 确认 gifenc 装好了
node -e "const g=require('gifenc'); console.log('gifenc OK', typeof g.GIFEncoder)"
```

**不需要**：ffmpeg、ImageMagick、gifsicle（都不用装）。
**不要跑**：`npm run verify`、`npm run deploy:ota`、`npm run build:ota`——这些会重建 bundle 或发版，与录制无关。

---

## 3. 跑录制（单条 GIF）

```bash
npm run record:gif
```

### 预期终端输出

```
=== FM-League 操作演示 GIF 录制 ===
输出目录: /Users/jary/WorkBuddy/zaikaiyiju/shots/gif
  [MARK] 片头 · 标题页
  [MARK] 继续赛季
  [MARK] 选秀完成 · 签入 3 人
  [MARK] 夏窗 · 补齐青训并开赛
  [MARK] 更衣室 · 战术推演黑板
  [MARK] 侦察弱点 · 拆机密档案袋
  [MARK] 战术室
  [MARK] 比赛日 · 飞越入场
  [MARK] 实时比赛 · 10Hz 模拟
  [MARK] 拍板出牌 · 核心动词
  [MARK] 快速完赛
  [MARK] 赛后复盘
  [MARK] 赛后奖励 · 三选一
  [MARK] 联赛演播室 · 7 级世界
录制完成: 122 帧
正在编码 GIF...
抽帧后: 122 → 61 帧
  编码 20/61
  编码 40/61
  编码 60/61

=== 完成 ===
GIF: .../shots/gif/demo_<时间戳>.gif
帧目录: .../shots/gif/frames_<时间戳>
时间轴: .../shots/gif/demo_<时间戳>_manifest.json
大小: ~2056 KB
```

**耗时**：约 1–2 分钟。14 个 MARK 全打印出来、最后 `EXIT=0` 才算成功。

---

## 4. 产物在哪、是什么

跑完在 `shots/gif/` 下生成三样东西：

| 文件 | 是什么 | 用途 |
|---|---|---|
| `demo_<时间戳>.gif` | 最终动图，480×270、61 帧、约 9.8 秒、约 2MB | 给客户/团队看的操作演示 |
| `frames_<时间戳>/` | 122 张原始 PNG 帧 | 出问题时复核用，平时不用管 |
| `demo_<时间戳>_manifest.json` | 14 个关键节点的时间轴 | 想知道第几秒是什么操作时看它 |

### 录制的 14 个关键节点

片头标题页 → 继续赛季 → 选秀签人 → 夏窗补齐青训 → 侦察黑板 → 拆机密档案袋 → 战术室 → 比赛日飞越入场 → 实时比赛 10Hz → **拍板出牌（连拍 6 帧，核心动作）** → 快速完赛 → 赛后复盘 → 三选一奖励 → 联赛演播室。

---

## 5. 验收（跑完做这三步）

### 5.1 看退出码

终端最后必须是 `EXIT=0`，且打印了 `=== 完成 ===`。

### 5.2 用 PIL 验证 GIF（最可靠）

```bash
python3 -c "
from PIL import Image
import glob, os
f = sorted(glob.glob('shots/gif/demo_*.gif'), key=os.path.getmtime)[-1]
im = Image.open(f); n = 0
try:
    while True: im.seek(n); n += 1
except EOFError: pass
print(f'{os.path.basename(f)}: {im.size[0]}x{im.size[1]}, {n} 帧, {n*160/1000:.1f}s, {os.path.getsize(f)/1024:.0f}KB')
"
```

**合格标准**：尺寸 `480x270`、帧数 `61`、时长 `9.8s`、体积约 `2056KB`。

> ⚠️ 不要用自己写的字节解析器去数帧——之前手写解析器连续误判两次（说"0 帧"，实际是 61 帧）。**只用 PIL 或直接用看图软件打开确认。**

### 5.3 肉眼看一遍

用任意看图软件打开 GIF，确认：画面在动、没有花屏、没有卡在某一帧。

---

## 6. 批量分玩法录制（还没实现，先看这里）

规划文档 `GIF_RECORDING_PLAN.md` 里写的"10–14 段独立 GIF"目前**只有方案，没有脚本**。执行人现在跑 `npm run record:all-gif` 会报"命令不存在"。

### 要做这件事，流程是：

1. **先找 AI 写脚本**——告诉 AI "按 GIF_RECORDING_PLAN.md 实现批量录制"，AI 会新增 `scripts/record_all_gif.mjs` 和 `npm run record:all-gif` 入口
2. 脚本写好后，执行人跑：
   ```bash
   npm run record:all-gif
   ```
3. 产物在 `shots/gif/` 下，每段一个 `gameplay_<stage>.gif`，并生成 `INDEX.md` 索引

### 批量脚本会录什么（14 个 stage，推荐 10 段）

标题页、序章叙事、序章比赛（含换人+绝杀技）、捧杯双抉择、建队向导、核心开包 5选3、夏窗、导航五页一镜到底、比赛日与赛后复盘、赛季收官。

**不覆盖**：换人单独演示、子弹时间 F 键释放、侦察红利对照、合成器、三选一分支——这些脚本没有可靠路径，需要真人玩时另录。

---

## 7. 常见问题

| 现象 | 原因 | 处理 |
|---|---|---|
| `Cannot find package 'playwright'` | 脚本用了多路径加载，缓存浏览器版本不匹配 | 把完整报错交给 AI，不要自己装 playwright |
| 退出码 `137`（被 SIGTERM） | 内存不足 | 交给 AI 调抽帧参数（`FRAME_STRIDE`）或分辨率 |
| GIF 尺寸显示 `18759x14406` 之类的怪值 | 旧版本脚本用了不存在的 `writeHeader()` API | 当前脚本已修复；若再出现，交给 AI |
| 某段 MARK 没打印出来就停了 | 该步骤点击路径失效（UI 改版） | 记下最后打印的 MARK 名 + 报错原文，交给 AI |
| `npm run record:all-gif` 报命令不存在 | 批量脚本还没写 | 见第 6 节，先找 AI 写脚本 |
| 想改 GIF 尺寸/播放速度 | 参数在脚本顶部 | 交给 AI 改，不要直接 sed（脚本里有抽帧与内存联动） |

---

## 8. 硬性边界（务必遵守）

- ❌ 不要改游戏源码（`.ts` 文件）——录制脚本只读游戏、不改游戏
- ❌ 不要 `git commit`、`git add`——产物留在工作区即可
- ❌ 不要跑发版命令（`deploy:ota` / `build:ota` / `android:sync`）
- ❌ 不要跑 `npm run verify`（含 `build:web`，会重建 bundle）
- ✅ 产物目录 `shots/gif/` 可以随便看、随便复制

---

## 9. 一句话总结给执行人

> 单条演示 GIF：跑 `npm run record:gif`，看 14 个 MARK 全打印 + `EXIT=0`，用 PIL 验证 61 帧，完事。
> 批量分玩法 GIF：脚本还没写，先找 AI 写好再来跑。

---

*相关文档：`GIF_RECORDING_PLAN.md`（方案）、`EXPERT_PLAYTEST_REVIEW.md`（体验评估）、`PLAYTEST_EVIDENCE_APPENDIX.md`（证据附录）*
