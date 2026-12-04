# P6 质量门控评审报告 · 《再开一局 / FM-League》

> **复验版本 2026-12-04 14:38，取代 14:00 初版。** 本报告为 P6-GATE-RECHECK（Full 强度 · 正式翻案评审）产出。初版「FAIL」判定已撤销，下方结论为当前真实证据下的新判定。初版内容不再作为放行依据，仅作历史记录。

| 项 | 值 |
|---|---|
| 任务 | P6-GATE-RECHECK · P6 打磨阶段质量门控复验（Full 强度） |
| 角色 | quality-lead（严守真）· 门控复验 / 测试取证 |
| 初版判定 | 2026-12-04 14:00 **FAIL**（P0-1 R1 号外缺失、P0-2 连击未递级） |
| 复验时间 | 2026-12-04 14:38 |
| 工作树 | 主工作树 `main` @ `9ea82f6`，544 个在途未提交改动（复验前后数量不变） |
| 依据方案 | `design/polish/P6-4_celebration_spec.md`、`design/polish/P6-7_animation_spec.md`、`docs/polish/P6-3_palette_spec.md` |
| 本轮约束 | 未改任何源码、未 commit、未发版、未跑 deploy:ota / build:ota / android:sync；唯一写入文件为本报告（另有测试脚本自动产生的 `shots/` 截图） |

---

## 一、复验门控结论

> **CONCERNS（翻案：FAIL 撤销，实质「有条件放行」）。** 当初造成 FAIL 的两个 P0 硬根因——R1 破纪录号外演出与连击三档递级——已由用户于 14:15–14:17 亲自补齐，源码、i18n 与现有 bundle 三方一致；e2e 连续 3 次首跑 8/8、`ERROR_LOGS:0`，UI 16/16，`typecheck`/`audit:palette`/`test:r3` 全绿。**但**初版放行条件第 5、6 条（阶段 8 四问、真机 FPS 报告）仍未补档，且第 7 条的 `verify` 链因避免重建 bundle 未跑 `build:web` 那一步，故不给无条件 PASS。门控为建议性（advisory），最终放行由用户拍板。

一句话证据链：`SeasonEndScreen.ts:51-55` 五态字段 + `:610-617` 触发门控 + `:1093-1171` 520×180 号外卡/1.10s/点击秒跳 + 中英 `record.*` 双写；`MatchDayScreen.ts:231-243` 字号 34/40/46、时长 0.70/0.85/1.00、粒子 8/14/20 —— 初版两条 P0 的「0 命中 / 固定 14px」证据已全部失效。

---

## 二、8 条阻塞项当前状态（原判定 → 现判定）

| 优先级 | 阻塞项 | 原判定 | 现判定 | 源码 / 测试实证 |
|---|---|---|---|---|
| **P0-1** | R1 破纪录号外演出完全缺失 | FAIL · 未实现 | **已关闭（CLOSED）** | `SeasonEndScreen.ts:51-55` 五个状态字段；`:80-84` `resetIntro()` 全部清零；`:95-100` `update()` 1.10s 计时并自动收尾；`:604-617` 触发门控 `!isGloryNow && !this.recordFxDone` + 防重入 + `playCraftSuccess()`；`:1093-1171` 完整绘制：520×180 暖纸卡 `(380,270)`、0.18s 入场 / 0.26s 回弹 / 0.96s 起淡出、`0.18s` 错峰 `playBreakthrough()` 与 `onBurst(640,360)`、0.44–0.79s 单道 `drawFoilShimmer`、`:1167-1170` 全屏点击秒跳。i18n `zh-CN.ts:638-639` / `en.ts:638-639` 双写 `record.headline`/`record.subline`。粒子经 `GameApp.ts:1366` 为 30 枚，满足 §3.8 验收「峰值 ≤40」，无 `ctx.filter`/每帧 `shadowBlur`。`steam.bundle.js:98816+` 已含同一状态机。 |
| **P0-2** | 连击三档数字未递级 | FAIL · 部分实现 | **已关闭（CLOSED）** | `MatchDayScreen.ts:224` `comboFx` 增加 `tier`/`fontSize`；`:230` `streak>=5→3, >=3→2, else 1`；`:231` `fontSize = 46/40/34`；`:232` `maxTimer = 1.00/0.85/0.70`；`:233` `burstCount = 20/14/8`；`:240-244` T2/T3 `onImpactCallback(2.0)/(3.5)` 触发 ScreenShake；`:3259` 绘制使用 `cfx.fontSize`（不再是固定 14px）；`:3249` 保留 Cut-In / 回放 / 进球横幅互斥门。bundle 已含 `tier === 3 ? 46 : tier === 2 ? 40 : 34`。 |
| **P1-3** | e2e flaky（`net::ERR_TIMED_TIMEOUT`） | 未修 · 首跑 6/8 | **已关闭（CLOSED）** | 本次连续 **3 次首跑均 8/8 PASS**，`ERROR_LOGS: 0 []`、`MISSING_ASSETS: 0 []`（详见 §三）。初版判定条件「连续 3 次首跑即 8/8」已达标；偶发超时在当前工作树未复现，作为历史 flaky 记录留存，不再阻塞。 |
| ~~P1-4~~ | ~~R3 越界实现~~ | 已关闭（14:04 追认） | **确认关闭（不再判越界）** | 主理人 14:04 已追认，`P6-4 §10 D1` 回填；本次 `npm run test:r3` PASS（legacy load / cold-start guard / R3 club record / R2 season high / JSON round-trip 全验）。此项不再列入 CONCERNS。 |
| **P2-5** | 阶段 8 雄心复盘漏项 | 未修 · 漏项 | **未关闭（OPEN）** | 全库检索「四问书面回答 / 重写提示词执行记录 / 第三方证据」仅命中 `GAME_PIPELINE.md:16,46,75`（仍标注**漏项**）与本报告；`minigame-skills/` 下为方法文档而非本项目答案。无补档。属流程记录缺失、非游戏缺陷。 |
| **P2-6** | 真机 FPS 实测报告缺失 | 未修 · 无法验证 | **未关闭（OPEN）** | `docs/`、`design/` 下无任何 `fps`/`perf`/帧率报告文件；仅存 60fps 设计红线。比赛高峰 3 分钟真机数值仍缺证。 |
| **P3-7** | 阶段 3 色板收敛尾债 | 未修 · CONCERNS | **部分改善（尾债，非阻塞）** | `audit:palette` PASS：0 禁色、0 `ctx.filter`，硬编码 hex **2454/2470**（初版 2468）、screen 层 **1272/1290**（初版 1286）；原残留 `PostMatchReDraftScreen.ts:808 minSize:11` 现已 0 命中。距「趋近 allowlist」仍有尾部字面量，按初版放行条件第 8 条留 P7 首迭代。 |
| **P3-8** | 阶段 7 待机眨眼未实现 | 未修 · 0 命中 | **已关闭（CLOSED）——初版为误判** | 用更宽关键词复核：`MatchDayScreen.ts:2772-2783` 明确实现 P6-7 §5 待机眨眼——`speedMag < 0.6` 时 `blinkCycle = (elapsedSec + ms.phase*1.7) % 3.6`，`< 0.12`（120ms）画 `INK_LINE` 1.6px 闭眼短横线，按 `playerId` 相位错开。初版「0 命中」系关键词只取 `eye`/`closedLid` 而未取 `blink`/`blinkCycle` 导致的**假阴性**，特此更正，不冤枉此项。 |

**统计：8 条中关闭 5 条（P0-1、P0-2、P1-3、P1-4、P3-8），部分改善 1 条（P3-7），仍开放 2 条（P2-5、P2-6）。** 两个 P0 全部关闭。

---

## 三、拆分测试实测结果

> 严格按约束**未跑 `npm run verify`**（其 `test:ui:fast` 会触发 `build:web` 并重建 `steam.bundle.js` 与 `ota-manifest.json`）。改跑等价拆分集合；仅 `build:web` 这一步未执行，其余步骤全覆盖。

| 命令 | 结果 | 实测输出摘要 |
|---|---|---|
| `npm run typecheck` | **PASS** | `tsc -p tsconfig.json`，exit 0，零诊断。 |
| `npm run audit:palette` | **PASS** | `[audit_palette] PASS: 0 forbidden colors, 0 ctx.filter, hardcoded hex total=2454/2470, screens=1272/1290`。 |
| `npm run test:r3` | **PASS** | `[test_record_r3_compat] PASS: legacy load, cold-start guard, R3 club record, R2 season high, JSON round-trip all verified.` |
| `npm run cli:e2e`（第 1 次） | **PASS 8/8** | 全 8 项 PASS；`ERROR_LOGS: 0 []`、`MISSING_ASSETS: 0 []`。 |
| `npm run cli:e2e`（第 2 次） | **PASS 8/8** | 同上，`ERROR_LOGS: 0`、`MISSING_ASSETS: 0`。 |
| `npm run cli:e2e`（第 3 次） | **PASS 8/8** | 同上，`ERROR_LOGS: 0`、`MISSING_ASSETS: 0`。 |
| `npm run cli:ui -- --no-shots` | **PASS 16/16** | 标题→设置→存档位→序章→捧杯双抉择→建队向导→核心开包→夏窗→导航→球员详情→比赛日/赛后复盘→赛季收官→确认弹窗全通过。脚本尾部仍打印「截图 47 张」但其头部明确 `--no-shots，不落盘`，属输出文案问题，不影响判定。 |

**关于未跑 `build:web` 的影响**：现有 `apps/steam/steam.bundle.js` mtime 为 2026-12-04 14:20:37，晚于两处源码修复（SeasonEndScreen 14:15、MatchDayScreen 14:17），且 grep 已确认 bundle 内含完整 `recordFx*` 状态机、`record.headline` / `NEW CLUB RECORD!` 文案与 `tier === 3 ? 46 : tier === 2 ? 40 : 34` 字号逻辑——**bundle 已是最新修复版本**，重跑 `build:web` 内容上应为幂等。因此本次跳过该步不影响功能态判定；但严格意义上 `verify` 链的「构建→产物一致性」这一步没有实测证据，这是本次只给 CONCERNS 而非 PASS 的原因之一。**未在复验中重新构建、未改写任何产物。**

---

## 四、P0 源码取证补充说明

**P0-1 对应 `P6-4 §3.8` 五条验收：**

1. ✅ R1 命中且非夺冠时完整播放 1.10s、点击秒跳 —— `:97` 计时收尾、`:1167-1170` 点击置 `recordFxActive=false`。
2. ✅ 夺冠/冲级只静态徽章 —— `:604` `isGloryNow` 参与门控，真时不进入号外分支，仅 `:605-627` 静态 `drawBadge` + `StampSlam`。
3. ✅ 首赛季不误触发 —— `:538` `priorRecords.length > 0` 为 `isPtsRecord` 前置条件，`recordLabel` 为 null 则整个分支不进。
4. ✅ 文案口径一致（积分优先）—— `:540` `recordLabel = isPtsRecord ? rec_pts : isGfRecord ? rec_gf : null`；号外 `:1140` hero 值同源。
5. ✅ 无新增 `ctx.filter`/每帧 `shadowBlur`；粒子峰值 30 ≤ 40（`GameApp.ts:1366`）。**minor**：§3.5 参数表建议 12~20 枚，实为 30 枚，与参数表有出入但未违反 §3.8 验收阈值，记为 minor 偏差不阻塞。

**P0-2 对应 `P6-4 §2.9` 验收**：字号三档 34/40/46px、时长 0.70/0.85/1.00s、粒子 8/14/20、T2/T3 ScreenShake 2.0/3.5、`:3249` Cut-In/回放/横幅互斥门保留——逐条通过。

---

## 五、剩余真缺口清单

| 缺口 | 性质 | 影响 | 建议处置 |
|---|---|---|---|
| **阶段 8 雄心四问 + 重写提示词执行记录 + 第三方证据** | 流程记录缺失，非游戏缺陷 | 不影响 Steam/Android 玩家体验；影响流程完整性 | P7 启动前由制作方补书面四问与执行记录；真人盲测/试玩录像可并入首个里程碑 |
| **真机比赛高峰 3 分钟 FPS 报告** | 证据缺口（非已证实缺陷） | 60fps 红线无数据背书；Android 中低端机风险未知 | P7 在 Steam 桌面与目标 Android 机型各跑一轮 3 分钟高峰采样，产出 `docs/polish/P6_PERF_FPS_REPORT.md` |
| **色板字面 hex 尾债（screen 1272/1290）** | 技术债，持续收敛中 | 无功能影响；禁色与 `ctx.filter` 已归零 | P7 首迭代按 `P6-3 §3` 分批替换为 THEME token |
| **`verify` 链 `build:web` 未实测** | 本次取证路径限制 | bundle grep 已证明含最新修复，风险低 | 下次触发构建时（正常发版流程）自然覆盖，无需为本门控单独重建 |
| **`clientDownloadOverlay.ts` DOM 弹窗** | 用户已登记「系统外壳例外」 | Web 下载外壳，非游戏内 UI；Electron/Android/e2e 不出现 | 保持例外登记，样式对齐留技术债 |

---

## 六、P7 放行条件更新（聚焦 Steam 桌面 + Android 两平台）

原第 1–4、8 条已满足或降级；余下条件重列如下，**面向 Steam 桌面与 Android 两个发布平台**：

1. ✅ **P0-1**：R1 号外演出 §3.8 五条验收逐条通过（本次源码 + bundle 双证）。
2. ✅ **P0-2**：连击三档递级 §2.9 验收通过（本次源码 + bundle 双证）。
3. ✅ **P1-3**：`cli:e2e` 连续 3 次首跑 8/8、`ERROR_LOGS:0`、`MISSING_ASSETS:0`（本次实测）。
4. ✅ **P1-4**：R3 追认完成，`test:r3` PASS（本次实测）。
5. ⬜ **P2-5**：补阶段 8 四问书面回答 + 重写提示词执行记录 + 第三方证据。**建议作为 P7 启动前的流程动作，不阻塞 Steam/Android 技术放行。**
6. ⬜ **P2-6**：**平台专项**——在 Steam 桌面与目标 Android 机型分别跑比赛高峰 3 分钟 FPS 采样并产出报告；Android 若低于 60fps 红线需先降级特效（可参考 §3.6 性能降级方案）再进 P7 后期。
7. ⚠️ **回归链**：`typecheck` / `audit:palette` / `test:r3` / `cli:e2e` / `cli:ui --no-shots` 本次全绿；`verify` 中唯一未跑的是 `build:web`（`test:ui:fast` 的前置），因避免重建 bundle 与 ota-manifest 而跳过，bundle 内容已 grep 确认最新。**下一次正常构建流程将自然覆盖此步。**
8. ✅ **P3-7/P3-8**：色板尾债留 P7 首迭代；待机眨眼已复核为已实现，从缺口中移除。
9. **发布动作（需人工审批）**：`android:sync` / `build:ota` / `deploy:ota` / Electron 打包均**未执行**，本门控不涉及任何上线签字；用户确认后再走发布流程。

> 门控为建议性（advisory）：本次判定 **CONCERNS** = 「FAIL 已翻案、两个 P0 已清零、自动化测试全绿；余下为流程记录与真机性能取证缺口」。是否直接放行进入 P7 由用户拍板。

---

## 七、方法与边界声明

- 证据来源：8 阶段细则逐项对照三份 P6 方案文档；源码符号名 + 实时行号扫描（Grep/Read）；自动化脚本实跑输出；现有 bundle 的 grep 比对（**未重新构建**）。
- 待机眨眼一项因初版关键词过窄造成假阴性，本次以 `blink`/`blinkCycle`/`闭眼`/`眨眼`/`lid`/`eye` 宽口径复核并更正。
- **本次复验未改任何源码（`.ts`/`.js`/`.mjs`/`.json` 一律未动）、未 commit、未发版**；工作树在途改动数复验前后均为 544。唯一写入文件为 `docs/polish/P6_GATE_REPORT.md`；`shots/` 下截图由测试脚本自动产生，属测试产物。
- 未执行 `npm run verify`、`deploy:ota`、`build:ota`、`android:sync`、`build:web` 等任何写产物或发布命令。
