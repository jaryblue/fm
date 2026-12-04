/**
 * @fm-league/steam - Steam 桌面端 / 浏览器桌面入口
 * - 支持 Retina HiDPI (`devicePixelRatio`) 16:9 等比缩放
 * - 移除浏览器口令门与 window.prompt，接入 Canvas 内置输入法桥接
 * - 支持 3 档多存档槽位：Electron 桌面端直存 userData/saves/*.json，浏览器端回退 localStorage
 */

import { getLocale, setLocale, t, UserLocale } from '../../../packages/core/src/i18n';
import { AssetLoader } from '../../../packages/game-ui/src/AssetLoader';
import { GameApp, PlatformAdapter, SAVE_KEY, SaveSlotSnapshot, THEME } from '../../../packages/game-ui/src/index';
import { IS_MOBILE, updateRenderScale, updateViewport } from '../../../packages/game-ui/src/Theme';
import { mountClientDownloadOverlay } from './clientDownloadOverlay';

interface ElectronBridge {
  isDesktop: boolean;
  loadSaveSync(slotId: string): string | null;
  writeSave(slotId: string, data: string): void;
  deleteSave(slotId: string): void;
  loadSettingsSync(): string | null;
  saveSettings(data: string): void;
  isFullscreenSync(): boolean;
  toggleFullscreen(): void;
  quitApp(): void;
}

const gWin = globalThis as unknown as { electronBridge?: ElectronBridge };
const bridge = gWin.electronBridge;

const canvas = document.getElementById('gameCanvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d', { alpha: false })!;

let currentDpr = 1;
let renderScale = 1;
let offsetX = 0;
let offsetY = 0;
let isPortraitRotated = false;
let viewportW = window.innerWidth || THEME.W;
let viewportH = window.innerHeight || THEME.H;
let viewportLeft = 0;
let viewportTop = 0;
let qualityMode: 'eco' | 'hd' | 'ultra' = IS_MOBILE ? 'eco' : 'hd';

function getVisualViewportMetrics(): { w: number; h: number; left: number; top: number } {
  const vv = window.visualViewport;
  const w = Math.max(1, Math.round(vv?.width || window.innerWidth || THEME.W));
  const h = Math.max(1, Math.round(vv?.height || window.innerHeight || THEME.H));
  return {
    w,
    h,
    left: Math.round(vv?.offsetLeft || 0),
    top: Math.round(vv?.offsetTop || 0),
  };
}

function isBrowserFullscreen(): boolean {
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null;
    msFullscreenElement?: Element | null;
  };
  return !!(doc.fullscreenElement || doc.webkitFullscreenElement || doc.msFullscreenElement);
}

async function lockLandscapeOrientation(): Promise<boolean> {
  try {
    const orient = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
    if (orient && typeof orient.lock === 'function') {
      await orient.lock('landscape');
      return true;
    }
  } catch {
    // 浏览器不支持或未处于全屏态时静默回退至 CSS 90° 自动横屏
  }
  return false;
}

async function requestLandscapeFullscreen(): Promise<boolean> {
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
    msRequestFullscreen?: () => Promise<void> | void;
  };
  let entered = false;
  try {
    if (typeof el.requestFullscreen === 'function') {
      await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
      entered = true;
    } else if (typeof el.webkitRequestFullscreen === 'function') {
      await el.webkitRequestFullscreen();
      entered = true;
    } else if (typeof el.msRequestFullscreen === 'function') {
      await el.msRequestFullscreen();
      entered = true;
    }
  } catch {
    entered = false;
  }
  await lockLandscapeOrientation();
  try {
    window.scrollTo(0, 1);
  } catch {
    // ignore
  }
  window.setTimeout(applyHiDPI, 80);
  window.setTimeout(applyHiDPI, 260);
  return entered || isBrowserFullscreen();
}

function exitLandscapeFullscreen(): void {
  try {
    screen.orientation?.unlock?.();
  } catch {
    // ignore
  }
  const doc = document as Document & {
    webkitExitFullscreen?: () => Promise<void> | void;
    msExitFullscreen?: () => Promise<void> | void;
  };
  try {
    if (typeof doc.exitFullscreen === 'function') {
      void doc.exitFullscreen().catch(() => {});
    } else if (typeof doc.webkitExitFullscreen === 'function') {
      doc.webkitExitFullscreen();
    } else if (typeof doc.msExitFullscreen === 'function') {
      doc.msExitFullscreen();
    }
  } catch {
    // ignore
  }
}

function applyHiDPI(): void {
  const maxDpr = qualityMode === 'eco' ? 1.5 : qualityMode === 'hd' ? 2.0 : 3.5;
  const dpr = Math.min(maxDpr, Math.max(1, window.devicePixelRatio || 1));
  const vv = getVisualViewportMetrics();
  viewportW = vv.w;
  viewportH = vv.h;
  viewportLeft = vv.left;
  viewportTop = vv.top;

  // 手机浏览器竖屏打开时自动旋转 90° 满屏横屏渲染（彻底解决 iOS Safari / 微信无法锁定横屏的问题）
  isPortraitRotated = IS_MOBILE && !bridge?.isDesktop && viewportH > viewportW;

  const cw = isPortraitRotated ? viewportH : viewportW;
  const ch = isPortraitRotated ? viewportW : viewportH;

  canvas.style.left = `${viewportLeft + viewportW * 0.5}px`;
  canvas.style.top = `${viewportTop + viewportH * 0.5}px`;
  canvas.style.width = `${cw}px`;
  canvas.style.height = `${ch}px`;
  canvas.style.transform = isPortraitRotated
    ? 'translate(-50%, -50%) rotate(90deg)'
    : 'translate(-50%, -50%)';

  const targetW = Math.round(cw * dpr);
  const targetH = Math.round(ch * dpr);
  currentDpr = dpr;
  renderScale = Math.min(cw / THEME.W, ch / THEME.H);
  offsetX = (cw - THEME.W * renderScale) * 0.5;
  offsetY = (ch - THEME.H * renderScale) * 0.5;
  updateViewport(cw, ch);
  updateRenderScale(currentDpr * renderScale);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = qualityMode === 'eco' ? 'medium' : 'high';
  repositionImeBridge();
}

let activeImeRect: { x: number; y: number; w: number; h: number } | null = null;
let activeImeMode: 'text' | 'code' = 'text';

function repositionImeBridge(): void {
  if (!activeImeRect) return;
  const el = document.getElementById('imeBridge') as HTMLInputElement | null;
  if (!el) return;
  const width = Math.max(120, Math.round(activeImeRect.w * renderScale));
  const height = Math.max(24, Math.round(activeImeRect.h * renderScale));
  const basePx = activeImeMode === 'code' ? 16 : 19;
  const fontSize = Math.max(12, Math.min(20, Math.round(basePx * renderScale)));
  el.style.boxSizing = 'border-box';
  el.style.width = `${width}px`;
  el.style.height = `${height}px`;
  el.style.fontSize = `${fontSize}px`;
  el.style.lineHeight = `${height}px`;

  if (isPortraitRotated) {
    const cxLocal = offsetX + (activeImeRect.x + activeImeRect.w * 0.5) * renderScale;
    const cyLocal = offsetY + (activeImeRect.y + activeImeRect.h * 0.5) * renderScale;
    const screenX = viewportLeft + (viewportW - cyLocal);
    const screenY = viewportTop + cxLocal;
    el.style.left = `${Math.round(screenX - width * 0.5)}px`;
    el.style.top = `${Math.round(screenY - height * 0.5)}px`;
    el.style.transform = 'rotate(90deg)';
  } else {
    const cRect = canvas.getBoundingClientRect();
    const left = cRect.left + offsetX + activeImeRect.x * renderScale;
    const top = cRect.top + offsetY + activeImeRect.y * renderScale;
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.transform = '';
  }
}

applyHiDPI();
window.addEventListener('resize', applyHiDPI);
window.visualViewport?.addEventListener('resize', applyHiDPI);
window.visualViewport?.addEventListener('scroll', applyHiDPI);
window.addEventListener('orientationchange', () => {
  window.setTimeout(applyHiDPI, 80);
  window.setTimeout(applyHiDPI, 260);
});
document.addEventListener('fullscreenchange', () => window.setTimeout(applyHiDPI, 80));
document.addEventListener('webkitfullscreenchange', () => window.setTimeout(applyHiDPI, 80));

const SLOT_IDS = ['slot_1', 'slot_2', 'slot_3'] as const;
const ACTIVE_SLOT_KEY = 'fm_league_active_slot';
const SETTINGS_KEY = 'fm_league_settings_v1';

function slotStorageKey(slotId: string): string {
  return `${SAVE_KEY}_${slotId}`;
}

function readSlotRaw(slotId: string): string | null {
  if (bridge) {
    try {
      return bridge.loadSaveSync(slotId);
    } catch {
      return null;
    }
  }
  try {
    return window.localStorage.getItem(slotStorageKey(slotId));
  } catch {
    return null;
  }
}

function writeSlotRaw(slotId: string, data: string): void {
  if (bridge) {
    try {
      bridge.writeSave(slotId, data);
    } catch {
      // ignore
    }
  }
  try {
    window.localStorage.setItem(slotStorageKey(slotId), data);
  } catch {
    // ignore storage quota errors
  }
}

function deleteSlotRaw(slotId: string): void {
  if (bridge) {
    try {
      bridge.deleteSave(slotId);
    } catch {
      // ignore
    }
  }
  try {
    window.localStorage.removeItem(slotStorageKey(slotId));
  } catch {
    // ignore
  }
}

let activeSlotId = 'slot_1';
try {
  const savedSlot = window.localStorage.getItem(ACTIVE_SLOT_KEY);
  if (savedSlot && (SLOT_IDS as readonly string[]).includes(savedSlot)) {
    activeSlotId = savedSlot;
  }
} catch {
  // ignore
}

// 兼容迁移旧版单槽位存档 (fm_league_save_v1) 到 slot_1
try {
  const legacy = window.localStorage.getItem(SAVE_KEY);
  if (legacy && !readSlotRaw('slot_1')) {
    writeSlotRaw('slot_1', legacy);
  }
} catch {
  // ignore
}

let imeActive = false;

const steamPlatform: PlatformAdapter = {
  name: 'steam',
  isDesktop: !!bridge?.isDesktop,
  loadSave(_key: string): string | null {
    return readSlotRaw(activeSlotId);
  },
  writeSave(_key: string, data: string): void {
    writeSlotRaw(activeSlotId, data);
  },
  clearSave(_key: string): void {
    deleteSlotRaw(activeSlotId);
  },
  getSafeArea() {
    return { left: 0, top: 0, right: 0, bottom: 0 };
  },
  getActiveSlotId(): string {
    return activeSlotId;
  },
  setActiveSlotId(slotId: string): void {
    if ((SLOT_IDS as readonly string[]).includes(slotId)) {
      activeSlotId = slotId;
      try {
        window.localStorage.setItem(ACTIVE_SLOT_KEY, slotId);
      } catch {
        // ignore
      }
    }
  },
  listSaveSlots(): SaveSlotSnapshot[] {
    return SLOT_IDS.map(slotId => ({ slotId, raw: readSlotRaw(slotId) }));
  },
  isFullscreen(): boolean {
    if (bridge) {
      try {
        return bridge.isFullscreenSync();
      } catch {
        return false;
      }
    }
    return isBrowserFullscreen();
  },
  toggleFullscreen(): void {
    if (bridge) {
      bridge.toggleFullscreen();
      return;
    }
    if (!isBrowserFullscreen()) {
      void requestLandscapeFullscreen();
    } else {
      exitLandscapeFullscreen();
    }
  },
  quitApp: bridge ? () => bridge.quitApp() : undefined,
  loadSettings(): string | null {
    if (bridge) {
      try {
        const s = bridge.loadSettingsSync();
        if (s) return s;
      } catch {
        // ignore
      }
    }
    try {
      return window.localStorage.getItem(SETTINGS_KEY);
    } catch {
      return null;
    }
  },
  saveSettings(data: string): void {
    if (bridge) {
      try {
        bridge.saveSettings(data);
      } catch {
        // ignore
      }
    }
    try {
      window.localStorage.setItem(SETTINGS_KEY, data);
    } catch {
      // ignore
    }
  },
  setQualityMode(mode: 'eco' | 'hd' | 'ultra'): void {
    if (qualityMode !== mode) {
      qualityMode = mode;
      applyHiDPI();
    }
  },
  getDeviceSyncKey(): string | null {
    try {
      const nativeBridge = (globalThis as unknown as { AndroidOtaBridge?: { getDeviceSyncKey?: () => string } }).AndroidOtaBridge;
      const nativeKey = nativeBridge?.getDeviceSyncKey?.();
      if (nativeKey && nativeKey.trim().length > 0) return nativeKey.trim();
    } catch {
      // ignore
    }
    try {
      const keyName = 'fm_league_device_sync_key_v1';
      let localKey = window.localStorage.getItem(keyName);
      if (!localKey && typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        localKey = crypto.randomUUID();
        window.localStorage.setItem(keyName, localKey);
      }
      return localKey;
    } catch {
      return null;
    }
  },
  bindImeInput(initialValue, maxLen, onChange, onSubmit, onCancel, opts) {
    const el = document.getElementById('imeBridge') as HTMLInputElement | null;
    if (!el) return () => {};
    imeActive = true;
    el.value = initialValue;
    el.maxLength = maxLen;
    el.dir = 'ltr';
    el.placeholder = opts?.placeholder ?? '';
    if (opts?.mode === 'code') {
      el.setAttribute('autocapitalize', 'characters');
      el.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      el.style.letterSpacing = '0.5px';
    } else {
      el.setAttribute('autocapitalize', 'off');
      el.style.fontFamily = '';
      el.style.letterSpacing = '';
    }
    activeImeMode = opts?.mode ?? 'text';
    activeImeRect = opts?.rect ?? { x: 420, y: 334, w: 356, h: 46 };
    el.classList.add('active');
    repositionImeBridge();
    let composing = false;

    const handleInput = () => {
      // 不在输入回调中回写 el.value，避免移动端 WebView 光标重置到 0 导致倒序输入
      onChange(el.value.slice(0, maxLen));
    };
    const handlePaste = (e: ClipboardEvent) => {
      if (opts?.mode !== 'code') return;
      const text = e.clipboardData?.getData('text');
      if (!text) return;
      e.preventDefault();
      const cleaned = text.trim().replace(/\s+/g, '');
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? el.value.length;
      const merged = (el.value.slice(0, start) + cleaned + el.value.slice(end)).slice(0, maxLen);
      el.value = merged;
      const caret = Math.min(merged.length, start + cleaned.length);
      try {
        el.setSelectionRange(caret, caret);
      } catch {
        // ignore
      }
      onChange(merged);
    };
    const handleCompStart = () => {
      composing = true;
    };
    const handleCompEnd = () => {
      composing = false;
      onChange(el.value.slice(0, maxLen));
    };
    const handleKey = (e: KeyboardEvent) => {
      if (composing) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        onSubmit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    };

    el.addEventListener('input', handleInput);
    el.addEventListener('paste', handlePaste);
    el.addEventListener('compositionstart', handleCompStart);
    el.addEventListener('compositionend', handleCompEnd);
    el.addEventListener('keydown', handleKey);
    window.setTimeout(() => {
      el.focus();
      const len = el.value.length;
      try {
        el.setSelectionRange(len, len);
      } catch {
        // ignore
      }
    }, 30);

    return () => {
      imeActive = false;
      activeImeRect = null;
      activeImeMode = 'text';
      el.classList.remove('active');
      el.style.left = '';
      el.style.top = '';
      el.style.width = '';
      el.style.height = '';
      el.style.fontSize = '';
      el.style.lineHeight = '';
      el.style.fontFamily = '';
      el.style.letterSpacing = '';
      el.placeholder = '';
      el.removeEventListener('input', handleInput);
      el.removeEventListener('paste', handlePaste);
      el.removeEventListener('compositionstart', handleCompStart);
      el.removeEventListener('compositionend', handleCompEnd);
      el.removeEventListener('keydown', handleKey);
      el.blur();
    };
  },
  syncImeInputValue(val: string): void {
    const el = document.getElementById('imeBridge') as HTMLInputElement | null;
    if (!el || !imeActive) return;
    el.value = val;
    el.focus();
    try {
      el.setSelectionRange(val.length, val.length);
    } catch {
      // ignore
    }
  },
};

function toDesignCoord(clientX: number, clientY: number): { x: number; y: number } {
  if (isPortraitRotated) {
    const lx = clientY - viewportTop;
    const ly = viewportW - (clientX - viewportLeft);
    return {
      x: (lx - offsetX) / renderScale,
      y: (ly - offsetY) / renderScale,
    };
  }
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left - offsetX) / renderScale,
    y: (clientY - rect.top - offsetY) / renderScale,
  };
}

function mountMobileFullscreenPill(): void {
  if (!IS_MOBILE || bridge?.isDesktop) return;
  const g = globalThis as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
    AndroidOtaBridge?: unknown;
  };
  if (g.Capacitor?.isNativePlatform?.() || g.AndroidOtaBridge) return;
  if (navigator.webdriver === true) return;
  if ((navigator as unknown as { standalone?: boolean }).standalone === true) return;
  if (window.matchMedia?.('(display-mode: standalone)')?.matches) return;
  if (document.getElementById('fmMobileFsPill')) return;

  const pill = document.createElement('div');
  pill.id = 'fmMobileFsPill';
  pill.style.cssText = [
    'position:fixed',
    'right:12px',
    'bottom:12px',
    'z-index:9550',
    'display:inline-flex',
    'align-items:center',
    'gap:6px',
    'padding:7px 12px',
    'border-radius:999px',
    'background:rgba(10,26,20,0.9)',
    'border:1px solid rgba(200,242,48,0.6)',
    'color:#F4EFE6',
    'font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif',
    'font-size:12px',
    'font-weight:700',
    'box-shadow:0 6px 18px rgba(0,0,0,0.45)',
    'backdrop-filter:blur(6px)',
    '-webkit-backdrop-filter:blur(6px)',
  ].join(';');

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = t('steam.fs_btn');
  btn.style.cssText = 'background:none;border:none;color:#C8F230;font:inherit;cursor:pointer;padding:0;';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', t('steam.fs_hide_aria'));
  closeBtn.style.cssText = 'background:none;border:none;color:rgba(244,239,230,0.65);font-size:15px;line-height:1;cursor:pointer;padding:0 2px;';

  let dismissed = false;
  const syncVisibility = () => {
    if (dismissed || isBrowserFullscreen()) {
      pill.style.display = 'none';
    } else {
      pill.style.display = 'inline-flex';
    }
  };

  btn.addEventListener('click', async () => {
    const ok = await requestLandscapeFullscreen();
    syncVisibility();
    if (!ok) {
      btn.textContent = t('steam.fs_ios_hint');
      window.setTimeout(() => {
        btn.textContent = t('steam.fs_btn');
      }, 3200);
    }
  });
  closeBtn.addEventListener('click', () => {
    dismissed = true;
    syncVisibility();
  });

  pill.appendChild(btn);
  pill.appendChild(closeBtn);
  document.body.appendChild(pill);

  document.addEventListener('fullscreenchange', syncVisibility);
  document.addEventListener('webkitfullscreenchange', syncVisibility);
  syncVisibility();
}

function boot(): void {
  document.getElementById('bootSplash')?.remove();
  mountClientDownloadOverlay();
  mountMobileFullscreenPill();
  const app = new GameApp(steamPlatform);

  // 真机自动化测试桥接：默认不挂载。
  // 通过 URL ?e2e=1 或 localStorage.fm_e2e=1 开启，仅供开发/CI 使用。
  let e2eEnabled = false;
  try {
    e2eEnabled =
      new URLSearchParams(window.location.search).get('e2e') === '1' ||
      window.localStorage.getItem('fm_e2e') === '1';
  } catch {
    e2eEnabled = false;
  }
  if (e2eEnabled) {
    const cjkLog = new Set<string>();
    const cjkRe = /[\u4e00-\u9fff]/;
    const origFillText = ctx.fillText.bind(ctx);
    const origStrokeText = ctx.strokeText.bind(ctx);
    ctx.fillText = (text: string, x: number, y: number, maxWidth?: number) => {
      if (typeof text === 'string' && cjkRe.test(text)) cjkLog.add(text);
      return maxWidth !== undefined ? origFillText(text, x, y, maxWidth) : origFillText(text, x, y);
    };
    ctx.strokeText = (text: string, x: number, y: number, maxWidth?: number) => {
      if (typeof text === 'string' && cjkRe.test(text)) cjkLog.add(text);
      return maxWidth !== undefined ? origStrokeText(text, x, y, maxWidth) : origStrokeText(text, x, y);
    };

    const g = globalThis as unknown as Record<string, unknown>;
    g.__FM_TEST__ = {
      version: '1.0',
      // 设计坐标（1280×720）点击，走真实 GameApp 事件链，等价于玩家触摸
      tap: (x: number, y: number) => {
        app.onPointerDown(x, y);
        app.onPointerUp(x, y);
        return true;
      },
      move: (x: number, y: number) => {
        app.onPointerMove(x, y);
        return true;
      },
      key: (code: string, key: string) => {
        app.onKeyDown(code, key);
        return true;
      },
      getRoute: () => (app as unknown as { route: string }).route,
      getState: () => (app as unknown as { league: { getState: () => unknown } }).league.getState(),
      // 当前帧所有可点热区。Canvas 没有 DOM 定位器，自动化只能靠它枚举
      // 「这一页到底有哪些可点区域」，否则只能靠源码里手抄坐标，极易漂移。
      getHits: () => {
        const hits = (app as unknown as { hits?: { regions?: Array<{ x: number; y: number; w: number; h: number }> } }).hits;
        return (hits?.regions ?? []).map(r => ({ x: r.x, y: r.y, w: r.w, h: r.h }));
      },
      // 当前打开了哪些弹窗，用于断言「弹窗确实开了 / 确实关了」
      getModals: () => {
        const a = app as unknown as Record<string, { isOpen?: () => boolean } | undefined>;
        const names = ['playerModal', 'confirmModal', 'settingsModal', 'saveSlotModal', 'textInputModal'];
        const open = names.filter(n => a[n]?.isOpen?.());
        const storyPending = !!(app as unknown as { league: { getState: () => { pendingStoryEvent?: unknown } } })
          .league.getState().pendingStoryEvent;
        if (storyPending) open.push('storyModal');
        return open;
      },
      // 新手引导进度：TutorialOverlay 按 step 判定是否遮挡，进度全在 LeagueManager
      getTutorial: () => (app as unknown as { league: { getTutorialProgress: () => Record<string, unknown> } })
        .league.getTutorialProgress(),
      // 比赛内部调试状态：Canvas 游戏没有 DOM 定位器，序章强制教程（“打出某张卡/换人”）
      // 只能靠这个接口让自动化脚本知道该点哪张牌，否则只能盲等 180s 超时。
      getMatchDebug: () => {
        const ms = (app as unknown as {
          matchScreen?: {
            engine?: { getState: () => Record<string, unknown>; getPrologueTutorialState: () => Record<string, unknown> };
            handCards?: Array<{ id: string; name: string }>;
            usedCardIds?: Set<string>;
            isPrologueMode?: boolean;
          };
        }).matchScreen;
        if (!ms || !ms.engine) return null;
        const st = ms.engine.getState();
        return {
          isPrologue: !!ms.isPrologueMode,
          phase: String(st.phase ?? ''),
          minute: st.minute ?? st.currentMinute ?? null,
          score: `${st.homeScore ?? 0}:${st.awayScore ?? 0}`,
          tutorial: ms.isPrologueMode ? ms.engine.getPrologueTutorialState() : null,
          hand: (ms.handCards ?? []).slice(0, 4).map((c, i) => ({
            index: i,
            id: c.id,
            name: c.name,
            x: 500 + i * 128 + 60,
            y: 608 + 51,
            used: !!ms.usedCardIds?.has(c.id),
          })),
        };
      },
      clearCjkLog: () => {
        cjkLog.clear();
        return true;
      },
      getCjkLog: () => Array.from(cjkLog),
      setLocale: (loc: UserLocale) => {
        setLocale(loc);
        (app as unknown as { userLocale?: UserLocale }).userLocale = loc;
        return getLocale();
      },
      setPortalLayout: (mode: 'stadium' | 'classic') => {
        (app as unknown as { portalLayout?: 'stadium' | 'classic' }).portalLayout = mode;
        return mode;
      },
      getAuditSnapshot: () => {
        const a = app as unknown as {
          route: string;
          portalLayout: string;
          league: { getState: () => Record<string, unknown>; getUserClub: () => Record<string, unknown> };
        };
        const st = a.league.getState();
        const uc = a.league.getUserClub?.() ?? {};
        return {
          route: a.route,
          phase: String(st.phase ?? ''),
          locale: getLocale(),
          isMobile: IS_MOBILE,
          portalLayout: a.portalLayout,
          canvasSize: { width: canvas.width, height: canvas.height },
          assets: AssetLoader.getAuditStats(),
          userClub: {
            id: uc.id,
            name: uc.name,
            formation: uc.formation,
            style: uc.style,
            squadCount: Array.isArray(uc.squad) ? uc.squad.length : 0,
            starterCount: Array.isArray(uc.starterIds) ? uc.starterIds.length : 0,
          },
          v6Astrolabe: st.v6Astrolabe ?? null,
        };
      },
      getRunningVersion: () => (window as unknown as { __FM_NATIVE_VERSION__?: string }).__FM_NATIVE_VERSION__ ?? null,
      getCanvasSize: () => ({ width: canvas.width, height: canvas.height }),
      screenshot: () => canvas.toDataURL('image/png'),
    };
    console.log('[FM-TEST] bridge ready');
  }

  let lastInteractionMs = performance.now();
  const markActive = () => {
    lastInteractionMs = performance.now();
  };

  const activePointers = new Map<number, { x: number; y: number }>();
  let lastPinchDist = 0;

  const getPinchMetrics = () => {
    const pts = Array.from(activePointers.values());
    if (pts.length < 2) return null;
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    return {
      dist: Math.hypot(dx, dy),
      cx: (pts[0].x + pts[1].x) * 0.5,
      cy: (pts[0].y + pts[1].y) * 0.5,
    };
  };

  canvas.addEventListener('pointerdown', (e) => {
    markActive();
    const pt = toDesignCoord(e.clientX, e.clientY);
    activePointers.set(e.pointerId, pt);
    if (activePointers.size === 2) {
      const m = getPinchMetrics();
      lastPinchDist = m ? m.dist : 0;
      app.onPointerUp?.(pt.x, pt.y);
      return;
    }
    if (activePointers.size === 1) {
      app.onPointerDown(pt.x, pt.y);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    markActive();
    const pt = toDesignCoord(e.clientX, e.clientY);
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, pt);
    }
    if (activePointers.size >= 2) {
      const m = getPinchMetrics();
      if (m && lastPinchDist > 4 && m.dist > 4) {
        const factor = m.dist / lastPinchDist;
        if (Math.abs(factor - 1) > 0.005) {
          app.onPinchZoom?.(factor, m.cx, m.cy);
          lastPinchDist = m.dist;
        }
      }
      return;
    }
    app.onPointerMove(pt.x, pt.y);
  });

  const handlePointerEnd = (e: PointerEvent) => {
    markActive();
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) {
      lastPinchDist = 0;
    }
    const pt = toDesignCoord(e.clientX, e.clientY);
    app.onPointerUp?.(pt.x, pt.y);
  };

  canvas.addEventListener('pointerup', handlePointerEnd);
  canvas.addEventListener('pointercancel', handlePointerEnd);

  canvas.addEventListener('wheel', (e) => {
    markActive();
    const pt = toDesignCoord(e.clientX, e.clientY);
    if (app.onWheel?.(e.deltaY, pt.x, pt.y)) {
      e.preventDefault();
    }
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    markActive();
    if (imeActive) return;
    if (e.code === 'F11') {
      e.preventDefault();
    }
    app.onKeyDown(e.code, e.key);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      (app as unknown as { onBackgroundPause?: () => void }).onBackgroundPause?.();
    } else {
      (app as unknown as { onForegroundResume?: () => void }).onForegroundResume?.();
    }
  });

  window.addEventListener('blur', () => {
    (app as unknown as { onBackgroundPause?: () => void }).onBackgroundPause?.();
  });

  let lastRenderTs = performance.now();
  function loop(now: number) {
    const highFps = app.needsHighFps() || (now - lastInteractionMs) < 750;
    const minFrameMs = qualityMode === 'ultra'
      ? (highFps ? 0 : 24)
      : highFps
      ? (IS_MOBILE ? 16 : 0)
      : (IS_MOBILE ? 160 : 40);
    const elapsedMs = now - lastRenderTs;
    if (elapsedMs < minFrameMs) {
      requestAnimationFrame(loop);
      return;
    }
    const dtSec = Math.min(0.05, elapsedMs / 1000);
    lastRenderTs = now;
    app.update(dtSec);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = THEME.BG_DEEP;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(currentDpr * renderScale, 0, 0, currentDpr * renderScale, currentDpr * offsetX, currentDpr * offsetY);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = qualityMode === 'eco' ? 'medium' : 'high';
    app.render(ctx);
    ctx.restore();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
}

boot();
