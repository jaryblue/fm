# 《再开一局》可插拔 DLC 架构与首发前预埋改造清单

> **定位原则**：本项目采用 **“核心模块化随仓开发 + 编译期 Tree-Shaking 物理拔除 + 运行期平台鉴权开关”** 的可插拔 DLC 架构。
> - **开发与测试期**：在同一仓库内正常开发 DLC 业务模块，通过环境变量 / URL 参数随时热切换“开 DLC / 关 DLC”做对照体验测试。
> - **首发纯净包**：通过 `esbuild --define` 编译期常量将未发布 DLC 的代码与入口整棵剪除，防止拆包剧透，确保本体零侵入、零包体负担。
> - **老存档无缝衔接**：首发玩家打通的 T1 存档，后续购买 DLC 1 后无需重开，读取存档即可在下赛季自动挂载杯赛与洲际赛程。

---

## 一、三层架构总览

1. **存档隔离层（`packages/core/src/types.ts`）**：增加 `schemaVersion`、`enabledDlcIds` 与 `dlcData: Record<string, unknown>`，所有 DLC 持久化状态严格收口在 `dlcData[dlcId]` 下，不污染本体字段。
2. **模块插槽层（`packages/core/src/dlc/`）**：通过 `DlcModule` 生命周期钩子接入 `LeagueManager`（赛季开局、常规赛轮次后拦截、赛季结算）与 `GameApp` 路由分发；关闭 DLC 时本体零分支执行。
3. **平台鉴权与构建拔插层（`apps/steam/electron/*` + `package.json`）**：三端（Steam / Android / 微信小游戏）统一消费 `getOwnedDlcs()` 协议；`esbuild` 提供纯净首发构建与 DLC 开发构建双脚本。

---

## 二、具体代码改造清单（共 6 个改动点）

### 1. 存档类型与阶段预留：`packages/core/src/types.ts`

定位 `LeaguePhase` 及 `LeagueSaveState`（约第 1084 行）：

- 在 `LeaguePhase` 中预留杯赛插入阶段：
  ```ts
  export type LeaguePhase =
    | 'INIT_DRAFT'
    | 'SUMMER_WINDOW'
    | 'REGULAR_SEASON'
    | 'WINTER_WINDOW'
    | 'RE_DRAFT'
    | 'CUP_MATCH'      // 预留：国内杯赛 / 洲际淘汰赛插入周
    | 'PLAYOFF_SEMI'
    | 'PLAYOFF_FINAL'
    | 'SEASON_END';
  ```
- 在 `LeagueSaveState` 顶层新增 3 个可选字段：
  ```ts
  /** 存档结构版本号（首发基线 = 1，便于后续 DLC 增量迁移） */
  schemaVersion?: number;
  /** 本存档历史激活过的 DLC ID（用于老存档提示与兼容迁移） */
  enabledDlcIds?: string[];
  /** 各 DLC 独立持久化容器，按 dlcId 分桶（如 dlcData['cup_dynasty']） */
  dlcData?: Record<string, unknown>;
  ```

### 2. 新增 DLC 注册中心：`packages/core/src/dlc/registry.ts`

```ts
import type { LeagueSaveState } from '../types';

export type DlcId = 'cup_dynasty' | 'legend_scenarios';

export interface DlcModule {
  readonly id: DlcId;
  /** 赛季开始（含跨季续玩 carryOver=true）时初始化或结转 dlcData[id] */
  onSeasonStart?(state: LeagueSaveState, carryOver: boolean): void;
  /**
   * 常规赛某轮结束后拦截：
   * 返回 true 表示由该 DLC 接管 phase（如切入 CUP_MATCH），暂停递增联赛 currentRound
   */
  onAfterLeagueRound?(
    state: LeagueSaveState,
    completedRound: number,
    totalRounds: number
  ): boolean;
  /** 赛季末结算时补充额外奖杯、荣誉室陈列或跨季资格 */
  onFinalizeSeason?(state: LeagueSaveState, userRank: number): void;
}

const registry = new Map<DlcId, DlcModule>();
let ownedDlcIds = new Set<DlcId>();

export function setOwnedDlcs(ids: string[]): void {
  ownedDlcIds = new Set(ids as DlcId[]);
}

export function registerDlcModule(mod: DlcModule): void {
  registry.set(mod.id, mod);
}

export function isDlcActive(id: DlcId): boolean {
  return registry.has(id) && ownedDlcIds.has(id);
}

export function getActiveDlcModules(): DlcModule[] {
  return Array.from(registry.values()).filter((m) => ownedDlcIds.has(m.id));
}
```

### 3. 新增编译期拔插入口：`packages/core/src/dlc/bootstrap.ts`

```ts
declare const __ENABLE_DLC_CUP__: boolean;
declare const __ENABLE_DLC_SCENARIOS__: boolean;

export function registerCompiledDlcs(): void {
  if (typeof __ENABLE_DLC_CUP__ !== 'undefined' && __ENABLE_DLC_CUP__) {
    // DLC 1 开发时在此注册：registerDlcModule(cupDynastyModule);
  }
  if (typeof __ENABLE_DLC_SCENARIOS__ !== 'undefined' && __ENABLE_DLC_SCENARIOS__) {
    // DLC 2 开发时在此注册：registerDlcModule(legendScenariosModule);
  }
}
```

> **Tree-Shaking 说明**：当 `esbuild` 传入 `--define:__ENABLE_DLC_CUP__=false` 时，静态死代码消除会把 `if (false)` 分支及对应的模块 `import` 完整剔除出最终 bundle。

### 4. 联赛管理器钩子与迁移兜底：`packages/core/src/LeagueManager.ts`

1. **`migrateState()` 开头**：补齐基线字段与降级兜底，防止关闭 DLC 后加载旧存档卡死：
   ```ts
   if (this.state.schemaVersion === undefined) this.state.schemaVersion = 1;
   if (!this.state.dlcData) this.state.dlcData = {};
   if (this.state.phase === 'CUP_MATCH' && !isDlcActive('cup_dynasty')) {
     this.state.phase = 'REGULAR_SEASON';
   }
   ```
2. **`startNewSeason()` 末尾**：透传 `prevDlcData`（仅 `carryOverSquad === true` 时保留），并调用：
   ```ts
   for (const dlc of getActiveDlcModules()) {
     dlc.onSeasonStart?.(this.state, carryOverSquad);
   }
   ```
3. **`advanceAfterRound()`（约第 7673 行）**：在冬窗判断之后、`this.state.currentRound = r + 1;` 之前插入拦截钩子：
   ```ts
   for (const dlc of getActiveDlcModules()) {
     if (dlc.onAfterLeagueRound?.(this.state, r, totalRounds)) {
       return;
     }
   }
   ```
4. **`finalizeSeason()` 末尾**：
   ```ts
   for (const dlc of getActiveDlcModules()) {
     dlc.onFinalizeSeason?.(this.state, userRank);
   }
   ```

### 5. UI 路由兜底：`packages/game-ui/src/GameApp.ts`

在 `syncRouteFromPhase()`（约第 403 行）中补全 `CUP_MATCH` 分支：

```ts
} else if (phase === 'CUP_MATCH') {
  if (isDlcActive('cup_dynasty')) {
    // 后续接入杯赛专属对阵/备战视图；当前阶段先安全落回门户
    this.setRoute('portal', 'CUP MATCH');
  } else {
    this.league.getState().phase = 'REGULAR_SEASON';
    this.setRoute('portal', t('app.route.portal'));
  }
}
```

### 6. 桌面端鉴权桥接与双模式构建脚本

#### 6.1 `apps/steam/electron/preload.cjs`
在 `contextBridge.exposeInMainWorld('electronBridge', { ... })` 中新增：
```js
getOwnedDlcsSync: () => ipcRenderer.sendSync('fm:get-owned-dlcs-sync'),
```

#### 6.2 `apps/steam/electron/main.cjs`
新增 IPC 响应（开发态支持环境变量热切换，正式态后续无缝切换为 `steamworks.js`）：
```js
ipcMain.on('fm:get-owned-dlcs-sync', (event) => {
  const devEnv = String(process.env.FM_DEV_DLCS || '').trim();
  if (devEnv && !app.isPackaged) {
    event.returnValue = devEnv.split(',').map((s) => s.trim()).filter(Boolean);
    return;
  }
  // 接入 steamworks.js 后替换为：
  // event.returnValue = STEAM_DLC_MAP
  //   .filter((d) => steamClient.apps.isDlcInstalled(d.appId))
  //   .map((d) => d.id);
  event.returnValue = [];
});
```

#### 6.3 前端启动引导（`apps/steam/src/main.ts`）
在实例化 `GameApp` 之前初始化：
```ts
import { registerCompiledDlcs, setOwnedDlcs } from '@fm-league/core';

registerCompiledDlcs();
const bridgeDlcs = window.electronBridge?.getOwnedDlcsSync?.() ?? [];
// 浏览器开发态可选支持 ?dlc=cup_dynasty 热开对比
const urlDlcs =
  typeof location !== 'undefined' && location.protocol !== 'file:'
    ? (new URLSearchParams(location.search).get('dlc') || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
setOwnedDlcs(Array.from(new Set([...bridgeDlcs, ...urlDlcs])));
```

#### 6.4 根目录 `package.json` 构建脚本
- **首发纯净包（`build:web`）**：在 `esbuild` 命令后追加：
  ```bash
  --define:__ENABLE_DLC_CUP__=false --define:__ENABLE_DLC_SCENARIOS__=false
  ```
- **DLC 开发测试包（新增 `build:web:dlc` 与 `electron:dev:dlc`）**：
  ```bash
  --define:__ENABLE_DLC_CUP__=true --define:__ENABLE_DLC_SCENARIOS__=true
  ```
  开发对照测试命令：
  ```bash
  # 开 DLC 1 启动
  FM_DEV_DLCS=cup_dynasty npm run electron:dev:dlc
  # 关 DLC 启动（同包热拔对比）
  npm run electron:dev:dlc
  ```

---

## 三、首发前验收清单

- [ ] **纯净包回归**：执行 `npm run verify`（含 `typecheck`、`audit:palette`、`test:r3`、`cli:e2e`、`test:ui:fast`）全绿。
- [ ] **零泄露校验**：对 `npm run build:web` 产出的 `apps/steam/steam.bundle.js` 执行关键字搜索，确认不包含 DLC 业务模块代码。
- [ ] **存档前向兼容**：用纯净包创建存档并打完 1 轮 → 切到 DLC 开发包加载，确认 `schemaVersion = 1` 与 `dlcData = {}` 自动补齐、无报错。
- [ ] **存档降级兜底**：将测试存档手动设为 `phase: "CUP_MATCH"` → 切回纯净包加载，确认 `migrateState()` 自动回退到 `REGULAR_SEASON` 且能正常继续下一轮联赛。
