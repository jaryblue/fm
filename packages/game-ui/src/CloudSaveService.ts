/**
 * 极简「单唯一码」云存档客户端服务（分包 4 强化版）
 * - 自动申请/找回永久唯一码（FM-XXXX-XXXX-XX），支持 localStorage + IndexedDB 双写防丢失
 * - 持久化 lastChecksums + 单槽位串行队列 + 内容一致短路 + 同设备 savedByDevice/savedAt 自动 Rebase
 * - 仅在真正跨设备分叉且内容不同时触发冲突弹窗，彻底根治同设备频繁误报冲突
 */

import { t as tr } from '../../core/src/i18n';
import { compressSaveString, decompressSaveString } from '../../core/src/SaveCompression';
import { PlatformAdapter } from './Platform';

export type CloudSyncState = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface CloudSlotMeta {
  slotId: string;
  revision: number;
  updatedAt: number;
  checksum: string;
  summary: string;
  savedAt?: number;
  savedByDevice?: string;
}

export interface CloudConflictInfo {
  slotId: string;
  serverMeta: CloudSlotMeta;
  localSummary: string;
  localRaw: string;
  localSavedAt?: number;
  cloudSavedAt?: number;
  serverRaw?: string;
}

export interface SaveStamp {
  savedAt: number;
  savedByDevice: string;
}

const CLOUD_CODE_KEY = 'fm_league_cloud_code_v1';
const CLOUD_REV_KEY = 'fm_league_cloud_revs_v1';
const CLOUD_CHECKSUM_KEY = 'fm_league_cloud_checksums_v1';
const LOCAL_DEVICE_ID_KEY = 'fm_league_device_id_v1';
const IDB_NAME = 'fm_league_cloud_idb';
const IDB_STORE = 'kv';
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export function normalizeCloudCode(raw: string): string | null {
  const upper = raw.toUpperCase();
  const embedded = upper.match(/FM[-\s]*([23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4})[-\s]*([23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4})[-\s]*([23456789ABCDEFGHJKMNPQRSTUVWXYZ]{2})/);
  if (embedded) {
    return `FM-${embedded[1]}-${embedded[2]}-${embedded[3]}`;
  }
  const cleaned = upper.replace(/[^A-Z0-9]/g, '');
  const body = cleaned.startsWith('FM') && cleaned.length === 12 ? cleaned.slice(2) : cleaned;
  if (body.length !== 10) return null;
  for (let i = 0; i < body.length; i++) {
    if (!ALPHABET.includes(body[i])) return null;
  }
  return `FM-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 10)}`;
}

export function formatSaveTimestamp(ts?: number): string {
  if (!ts || !Number.isFinite(ts) || ts <= 0) return tr('cloud.no_time');
  try {
    const d = new Date(ts);
    if (isNaN(d.getTime())) return tr('cloud.no_time');
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
  } catch {
    return tr('cloud.no_time');
  }
}

export function extractSaveStamp(raw: string | null): SaveStamp {
  if (!raw) return { savedAt: 0, savedByDevice: '' };
  try {
    const obj = JSON.parse(decompressSaveString(raw)) as { savedAt?: unknown; savedByDevice?: unknown };
    return {
      savedAt: typeof obj.savedAt === 'number' && Number.isFinite(obj.savedAt) ? obj.savedAt : 0,
      savedByDevice: typeof obj.savedByDevice === 'string' ? obj.savedByDevice : '',
    };
  } catch {
    return { savedAt: 0, savedByDevice: '' };
  }
}

export function stampSaveRaw(raw: string, deviceKey: string, nowMs = Date.now()): string {
  try {
    const obj = JSON.parse(decompressSaveString(raw)) as Record<string, unknown>;
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      obj.savedAt = nowMs;
      if (deviceKey) obj.savedByDevice = deviceKey;
      return compressSaveString(JSON.stringify(obj));
    }
  } catch {
    // 非 JSON 对象保持原样
  }
  return raw;
}

export function summarizeSaveRaw(raw: string | null): string {
  if (!raw) return tr('cloud.empty_slot');
  try {
    const obj = JSON.parse(decompressSaveString(raw)) as {
      seasonNumber?: number;
      currentRound?: number;
      phase?: string;
      userClubId?: string;
      clubs?: Array<{ id?: string; name?: string }>;
    };
    const uc = obj.clubs?.find((c) => c.id === obj.userClubId);
    const name = uc?.name || tr('cloud.new_club');
    const round = obj.phase === 'REGULAR_SEASON' && obj.currentRound ? tr('cloud.round_suffix', { round: obj.currentRound }) : '';
    return `S${obj.seasonNumber ?? 1} · ${name}${round}`;
  } catch {
    return tr('cloud.local_save');
  }
}

function fnv1aHex(str: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function idbGet(key: string): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(IDB_STORE)) {
          req.result.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        try {
          const tx = req.result.transaction(IDB_STORE, 'readonly');
          const getReq = tx.objectStore(IDB_STORE).get(key);
          getReq.onsuccess = () => resolve(typeof getReq.result === 'string' ? getReq.result : null);
          getReq.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function idbSet(key: string, val: string): void {
  if (typeof indexedDB === 'undefined') return;
  try {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      try {
        const tx = req.result.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(val, key);
      } catch {
        // ignore
      }
    };
  } catch {
    // ignore
  }
}

async function encodeJsonPayload(jsonStr: string): Promise<{ body: BodyInit; compressed: boolean }> {
  if (typeof CompressionStream !== 'undefined' && typeof Blob !== 'undefined') {
    try {
      const stream = new Blob([jsonStr]).stream().pipeThrough(new CompressionStream('gzip'));
      const buf = await new Response(stream).arrayBuffer();
      return { body: buf, compressed: true };
    } catch {
      // fallback to plain json
    }
  }
  return { body: jsonStr, compressed: false };
}

export class CloudSaveService {
  private platform: PlatformAdapter;
  private baseUrl: string;
  private cloudCode: string | null = null;
  private revisions: Record<string, number> = {};
  private lastChecksums: Record<string, string> = {};
  private localDeviceKey = '';
  private syncState: CloudSyncState = 'idle';
  private lastSyncAt = 0;
  private lastError = '';
  private pushTimers = new Map<string, number>();
  private slotQueues = new Map<string, Promise<unknown>>();
  private initPromise: Promise<string | null> | null = null;
  private resolveBaseUrlPromise: Promise<void> | null = null;

  constructor(platform: PlatformAdapter) {
    this.platform = platform;
    this.baseUrl = (platform.getCloudSaveBaseUrl?.() || '').replace(/\/+$/, '');
    this.loadLocalMeta();
    this.localDeviceKey = this.resolveOrCreateDeviceKey();
    if (!this.baseUrl) {
      void this.resolveBaseUrlFromOtaConfig();
    }
  }

  private resolveOrCreateDeviceKey(): string {
    const fromPlatform = (this.platform.getDeviceSyncKey?.() || '').trim();
    if (fromPlatform) return fromPlatform;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const existing = window.localStorage.getItem(LOCAL_DEVICE_ID_KEY);
        if (existing) return existing;
        const generated = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
        window.localStorage.setItem(LOCAL_DEVICE_ID_KEY, generated);
        return generated;
      }
    } catch {
      // ignore
    }
    return `dev_mem_${Math.random().toString(36).slice(2, 10)}`;
  }

  public getDeviceKey(): string {
    if (!this.localDeviceKey) {
      this.localDeviceKey = this.resolveOrCreateDeviceKey();
    }
    return this.localDeviceKey;
  }

  private loadLocalMeta(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const c = window.localStorage.getItem(CLOUD_CODE_KEY);
        if (c) this.cloudCode = normalizeCloudCode(c);
        const r = window.localStorage.getItem(CLOUD_REV_KEY);
        if (r) this.revisions = JSON.parse(r) as Record<string, number>;
        const cs = window.localStorage.getItem(CLOUD_CHECKSUM_KEY);
        if (cs) this.lastChecksums = JSON.parse(cs) as Record<string, string>;
      }
    } catch {
      // ignore
    }
  }

  private saveLocalCode(code: string): void {
    this.cloudCode = code;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(CLOUD_CODE_KEY, code);
      }
    } catch {
      // ignore
    }
    idbSet(CLOUD_CODE_KEY, code);
  }

  private saveLocalSyncMeta(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(CLOUD_REV_KEY, JSON.stringify(this.revisions));
        window.localStorage.setItem(CLOUD_CHECKSUM_KEY, JSON.stringify(this.lastChecksums));
      }
    } catch {
      // ignore
    }
  }

  /** 手动采纳某个槽位的云端版本与校验和（例如冲突弹窗确认覆盖本地后） */
  public adoptSlotMeta(slotId: string, revision: number, raw: string): void {
    this.revisions[slotId] = revision;
    this.lastChecksums[slotId] = fnv1aHex(raw);
    this.saveLocalSyncMeta();
  }

  private cancelPendingPush(slotId?: string): void {
    if (slotId) {
      const t = this.pushTimers.get(slotId);
      if (t) {
        window.clearTimeout(t);
        this.pushTimers.delete(slotId);
      }
      return;
    }
    for (const t of this.pushTimers.values()) {
      window.clearTimeout(t);
    }
    this.pushTimers.clear();
  }

  /** 单槽位串行互斥队列，杜绝同设备并发推拉导致的 409 竞态 */
  private enqueueSlotOp<T>(slotId: string, task: () => Promise<T>): Promise<T> {
    const prev = this.slotQueues.get(slotId) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(task);
    this.slotQueues.set(slotId, next);
    void next.finally(() => {
      if (this.slotQueues.get(slotId) === next) {
        this.slotQueues.delete(slotId);
      }
    });
    return next;
  }

  public isEnabled(): boolean {
    return this.baseUrl.length > 0;
  }

  public getCloudCode(): string | null {
    return this.cloudCode;
  }

  public getSyncState(): CloudSyncState {
    return this.syncState;
  }

  public getLastSyncAt(): number {
    return this.lastSyncAt;
  }

  public getLastError(): string {
    return this.lastError;
  }

  public async ensureCloudCode(): Promise<string | null> {
    if (!this.baseUrl) {
      await this.resolveBaseUrlFromOtaConfig();
    }
    if (!this.baseUrl) return null;
    if (this.cloudCode) return this.cloudCode;
    const fromIdb = await idbGet(CLOUD_CODE_KEY);
    if (fromIdb) {
      const norm = normalizeCloudCode(fromIdb);
      if (norm) {
        this.saveLocalCode(norm);
        return norm;
      }
    }
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.requestInitCode().finally(() => {
      this.initPromise = null;
    });
    return this.initPromise;
  }

  private async resolveBaseUrlFromOtaConfig(): Promise<void> {
    if (this.baseUrl || typeof fetch !== 'function') return;
    if (this.resolveBaseUrlPromise) return this.resolveBaseUrlPromise;
    this.resolveBaseUrlPromise = (async () => {
      try {
        const res = await fetch('./ota-config.json', { cache: 'no-store' });
        if (res.ok) {
          const cfg = (await res.json()) as { baseUrl?: string };
          if (cfg.baseUrl) {
            this.baseUrl = cfg.baseUrl.replace(/\/+$/, '').replace(/\/fm-ota$/, '/fm-save');
            return;
          }
        }
      } catch {
        // ignore
      }
      if (typeof window !== 'undefined' && window.location?.origin?.startsWith('http')) {
        this.baseUrl = `${window.location.origin}/fm-save`;
      }
    })().finally(() => {
      this.resolveBaseUrlPromise = null;
    });
    return this.resolveBaseUrlPromise;
  }

  private async requestInitCode(): Promise<string | null> {
    try {
      this.syncState = 'syncing';
      const deviceKey = this.getDeviceKey();
      const res = await fetch(`${this.baseUrl}/init`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceKey }),
      });
      if (!res.ok) {
        this.syncState = 'offline';
        return null;
      }
      const data = (await res.json()) as { code?: string };
      const code = data.code ? normalizeCloudCode(data.code) : null;
      if (code) {
        this.saveLocalCode(code);
        this.syncState = 'synced';
        this.lastSyncAt = Date.now();
        return code;
      }
      this.syncState = 'error';
      return null;
    } catch {
      this.syncState = 'offline';
      return null;
    }
  }

  public schedulePush(
    slotId: string,
    raw: string,
    onConflict?: (conflict: CloudConflictInfo) => void,
    onApplyCloudSlot?: (slotId: string, raw: string) => void
  ): void {
    const checksum = fnv1aHex(raw);
    if (this.lastChecksums[slotId] === checksum) return;
    this.cancelPendingPush(slotId);
    const t = window.setTimeout(() => {
      this.pushTimers.delete(slotId);
      void this.pushSlotNow(slotId, raw, false, onConflict, onApplyCloudSlot);
    }, 3000);
    this.pushTimers.set(slotId, t);
  }

  /** 仅拉取云端槽位内容，不直接修改本地 revision（供冲突核验与同设备 Rebase 判断） */
  private async fetchSlotRaw(code: string, slotId: string): Promise<{
    ok: boolean;
    raw?: string;
    meta?: CloudSlotMeta;
    error?: string;
  }> {
    try {
      const res = await fetch(`${this.baseUrl}/saves/${encodeURIComponent(code)}/${slotId}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        return { ok: false, error: tr('cloud.err_download', { status: res.status }) };
      }
      const data = (await res.json()) as {
        raw: string;
        revision: number;
        updatedAt: number;
        checksum: string;
        summary: string;
      };
      const stamp = extractSaveStamp(data.raw);
      return {
        ok: true,
        raw: data.raw,
        meta: {
          slotId,
          revision: data.revision,
          updatedAt: data.updatedAt,
          checksum: data.checksum || fnv1aHex(data.raw),
          summary: data.summary,
          savedAt: stamp.savedAt || data.updatedAt,
          savedByDevice: stamp.savedByDevice || undefined,
        },
      };
    } catch {
      return { ok: false, error: tr('cloud.err_offline') };
    }
  }

  private async pushSlotInner(
    slotId: string,
    raw: string,
    force: boolean,
    allowSameDeviceRebase: boolean,
    onConflict?: (conflict: CloudConflictInfo) => void,
    onApplyCloudSlot?: (slotId: string, raw: string) => void
  ): Promise<{ ok: boolean; conflict?: boolean; error?: string }> {
    if (!this.baseUrl) {
      await this.resolveBaseUrlFromOtaConfig();
    }
    if (!this.baseUrl) return { ok: false, error: tr('cloud.err_not_configured') };
    const code = await this.ensureCloudCode();
    if (!code) {
      this.syncState = 'offline';
      return { ok: false, error: tr('cloud.err_offline_saved_local') };
    }
    const checksum = fnv1aHex(raw);
    if (!force && this.lastChecksums[slotId] === checksum && (this.revisions[slotId] ?? 0) > 0) {
      return { ok: true };
    }
    const summary = summarizeSaveRaw(raw);
    const localStamp = extractSaveStamp(raw);
    const baseRevision = this.revisions[slotId] ?? 0;

    try {
      this.syncState = 'syncing';
      const jsonStr = JSON.stringify({
        raw,
        checksum,
        summary,
        baseRevision,
        force,
        savedAt: localStamp.savedAt || Date.now(),
        savedByDevice: localStamp.savedByDevice || this.getDeviceKey(),
      });
      const { body, compressed } = await encodeJsonPayload(jsonStr);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (compressed) headers['Content-Encoding'] = 'gzip';

      const res = await fetch(`${this.baseUrl}/saves/${encodeURIComponent(code)}/${slotId}`, {
        method: 'PUT',
        headers,
        body,
      });

      if (res.status === 409) {
        const errData = (await res.json()) as { serverMeta?: CloudSlotMeta };
        const serverMeta = errData.serverMeta;

        // 1. 内容一致短路：两端完全一样，直接静默对齐版本号
        if (serverMeta && serverMeta.checksum === checksum) {
          this.revisions[slotId] = serverMeta.revision;
          this.lastChecksums[slotId] = checksum;
          this.saveLocalSyncMeta();
          this.syncState = 'synced';
          this.lastSyncAt = Date.now();
          return { ok: true };
        }

        // 2. 拉取服务端快照核验是否同设备写入（防止刷新/竞态导致同设备弹冲突）
        const dl = await this.fetchSlotRaw(code, slotId);
        if (dl.ok && dl.raw && dl.meta) {
          if (fnv1aHex(dl.raw) === checksum) {
            this.revisions[slotId] = dl.meta.revision;
            this.lastChecksums[slotId] = checksum;
            this.saveLocalSyncMeta();
            this.syncState = 'synced';
            this.lastSyncAt = Date.now();
            return { ok: true };
          }
          const myDevice = this.getDeviceKey();
          const serverDevice = dl.meta.savedByDevice || serverMeta?.savedByDevice || '';
          if (allowSameDeviceRebase && serverDevice && serverDevice === myDevice) {
            const serverTs = dl.meta.savedAt || dl.meta.updatedAt || 0;
            if (localStamp.savedAt >= serverTs) {
              // 同设备本地更新：对齐 revision 后静默重试一次
              this.revisions[slotId] = dl.meta.revision;
              this.saveLocalSyncMeta();
              return this.pushSlotInner(slotId, raw, false, false, onConflict, onApplyCloudSlot);
            }
            if (onApplyCloudSlot) {
              // 同设备云端更新：静默拉取覆盖本地
              this.revisions[slotId] = dl.meta.revision;
              this.lastChecksums[slotId] = fnv1aHex(dl.raw);
              this.saveLocalSyncMeta();
              onApplyCloudSlot(slotId, dl.raw);
              this.syncState = 'synced';
              this.lastSyncAt = Date.now();
              return { ok: true };
            }
          }
        }

        this.syncState = 'idle';
        const effectiveMeta = dl.meta ?? serverMeta;
        if (effectiveMeta && onConflict) {
          onConflict({
            slotId,
            serverMeta: effectiveMeta,
            localSummary: summary,
            localRaw: raw,
            localSavedAt: localStamp.savedAt || undefined,
            cloudSavedAt: effectiveMeta.savedAt || effectiveMeta.updatedAt || undefined,
            serverRaw: dl.raw,
          });
        }
        return { ok: false, conflict: true, error: tr('cloud.err_newer_version') };
      }

      if (!res.ok) {
        this.syncState = 'error';
        this.lastError = `HTTP ${res.status}`;
        return { ok: false, error: tr('cloud.err_sync_failed', { status: res.status }) };
      }

      const okData = (await res.json()) as { revision?: number; updatedAt?: number };
      if (typeof okData.revision === 'number') {
        this.revisions[slotId] = okData.revision;
      }
      this.lastChecksums[slotId] = checksum;
      this.saveLocalSyncMeta();
      this.syncState = 'synced';
      this.lastSyncAt = Date.now();
      this.lastError = '';
      return { ok: true };
    } catch {
      this.syncState = 'offline';
      return { ok: false, error: tr('cloud.err_offline') };
    }
  }

  public pushSlotNow(
    slotId: string,
    raw: string,
    force = false,
    onConflict?: (conflict: CloudConflictInfo) => void,
    onApplyCloudSlot?: (slotId: string, raw: string) => void
  ): Promise<{ ok: boolean; conflict?: boolean; error?: string }> {
    this.cancelPendingPush(slotId);
    return this.enqueueSlotOp(slotId, () =>
      this.pushSlotInner(slotId, raw, force, true, onConflict, onApplyCloudSlot)
    );
  }

  public async fetchMeta(rawCode?: string): Promise<{
    ok: boolean;
    code?: string;
    slots?: Record<string, CloudSlotMeta | null>;
    error?: string;
  }> {
    if (!this.baseUrl) {
      await this.resolveBaseUrlFromOtaConfig();
    }
    if (!this.baseUrl) return { ok: false, error: tr('cloud.err_not_configured') };
    const code = rawCode ? normalizeCloudCode(rawCode) : await this.ensureCloudCode();
    if (!code) {
      return { ok: false, error: rawCode ? tr('cloud.err_invalid_code') : tr('cloud.err_no_code') };
    }
    try {
      const res = await fetch(`${this.baseUrl}/saves/${encodeURIComponent(code)}/meta`, {
        cache: 'no-store',
      });
      if (res.status === 404) {
        return { ok: false, error: tr('cloud.err_not_found') };
      }
      if (res.status === 429) {
        return { ok: false, error: tr('cloud.err_rate_limit') };
      }
      if (!res.ok) {
        return { ok: false, error: tr('cloud.err_query_failed', { status: res.status }) };
      }
      const data = (await res.json()) as { code: string; slots: Record<string, CloudSlotMeta | null> };
      return { ok: true, code: data.code, slots: data.slots };
    } catch {
      return { ok: false, error: tr('cloud.err_network_check') };
    }
  }

  public async pullSlot(code: string, slotId: string): Promise<{ ok: boolean; raw?: string; meta?: CloudSlotMeta; error?: string }> {
    if (!this.baseUrl) {
      await this.resolveBaseUrlFromOtaConfig();
    }
    if (!this.baseUrl) return { ok: false, error: tr('cloud.err_not_configured') };
    const dl = await this.fetchSlotRaw(code, slotId);
    if (!dl.ok || !dl.raw || !dl.meta) return dl;
    this.revisions[slotId] = dl.meta.revision;
    this.lastChecksums[slotId] = fnv1aHex(dl.raw);
    this.saveLocalSyncMeta();
    return dl;
  }

  public async syncAllSlots(
    getLocalRaw: (slotId: string) => string | null,
    onApplyCloudSlot: (slotId: string, raw: string) => void,
    onConflict?: (conflict: CloudConflictInfo) => void
  ): Promise<{ pulled: number; pushed: number; error?: string }> {
    // 拉取前取消所有待发防抖上传，防止旧 baseRevision 与同步撞车
    this.cancelPendingPush();
    const metaRes = await this.fetchMeta();
    if (!metaRes.ok || !metaRes.code || !metaRes.slots) {
      this.syncState = 'offline';
      return { pulled: 0, pushed: 0, error: metaRes.error };
    }
    let pulled = 0;
    let pushed = 0;
    this.syncState = 'syncing';
    const myDevice = this.getDeviceKey();

    for (const slotId of ['slot_1', 'slot_2', 'slot_3']) {
      await this.enqueueSlotOp(slotId, async () => {
        const cloudMeta = metaRes.slots![slotId];
        const localRaw = getLocalRaw(slotId);
        const localRev = this.revisions[slotId] ?? 0;
        const localChecksum = localRaw ? fnv1aHex(localRaw) : '';

        // 1. 内容完全一致：直接静默对齐版本号与校验和，绝不弹冲突
        if (cloudMeta && localRaw && localChecksum === cloudMeta.checksum) {
          this.revisions[slotId] = Math.max(localRev, cloudMeta.revision);
          this.lastChecksums[slotId] = localChecksum;
          this.saveLocalSyncMeta();
          return;
        }

        if (cloudMeta && cloudMeta.revision > localRev) {
          const localHasUnpushedChanges =
            Boolean(localRaw) &&
            localRev > 0 &&
            this.lastChecksums[slotId] !== localChecksum;

          if (!localHasUnpushedChanges) {
            const dl = await this.pullSlot(metaRes.code!, slotId);
            if (dl.ok && dl.raw) {
              onApplyCloudSlot(slotId, dl.raw);
              pulled += 1;
            }
            return;
          }

          // 拉取云端快照核验是否同设备或内容一致
          const dl = await this.fetchSlotRaw(metaRes.code!, slotId);
          if (!dl.ok || !dl.raw || !dl.meta) return;

          if (fnv1aHex(dl.raw) === localChecksum) {
            this.revisions[slotId] = dl.meta.revision;
            this.lastChecksums[slotId] = localChecksum;
            this.saveLocalSyncMeta();
            return;
          }

          const localStamp = extractSaveStamp(localRaw);
          const serverDevice = dl.meta.savedByDevice || cloudMeta.savedByDevice || '';
          const serverTs = dl.meta.savedAt || dl.meta.updatedAt || cloudMeta.updatedAt || 0;

          if (serverDevice && serverDevice === myDevice) {
            if (localStamp.savedAt >= serverTs && localRaw) {
              // 同设备本地更新：对齐版本号并静默推送
              this.revisions[slotId] = dl.meta.revision;
              this.saveLocalSyncMeta();
              const up = await this.pushSlotInner(slotId, localRaw, false, false, onConflict, onApplyCloudSlot);
              if (up.ok) pushed += 1;
            } else {
              // 同设备云端更新：静默覆盖本地
              this.revisions[slotId] = dl.meta.revision;
              this.lastChecksums[slotId] = fnv1aHex(dl.raw);
              this.saveLocalSyncMeta();
              onApplyCloudSlot(slotId, dl.raw);
              pulled += 1;
            }
            return;
          }

          // 真正跨设备冲突：弹出带双端时间戳的冲突确认窗
          if (onConflict && localRaw) {
            onConflict({
              slotId,
              serverMeta: dl.meta,
              localSummary: summarizeSaveRaw(localRaw),
              localRaw,
              localSavedAt: localStamp.savedAt || undefined,
              cloudSavedAt: serverTs || undefined,
              serverRaw: dl.raw,
            });
          }
          return;
        }

        if (localRaw && (!cloudMeta || localRev === 0 || this.lastChecksums[slotId] !== localChecksum)) {
          const up = await this.pushSlotInner(slotId, localRaw, false, true, onConflict, onApplyCloudSlot);
          if (up.ok) pushed += 1;
        }
      });
    }

    this.syncState = 'synced';
    this.lastSyncAt = Date.now();
    return { pulled, pushed };
  }

  public async bindAndPullCode(
    newCodeRaw: string,
    onApplyCloudSlot: (slotId: string, raw: string) => void
  ): Promise<{ ok: boolean; code?: string; pulledCount: number; error?: string }> {
    this.cancelPendingPush();
    const metaRes = await this.fetchMeta(newCodeRaw);
    if (!metaRes.ok || !metaRes.code || !metaRes.slots) {
      return { ok: false, pulledCount: 0, error: metaRes.error };
    }
    this.saveLocalCode(metaRes.code);
    this.revisions = {};
    this.lastChecksums = {};
    this.saveLocalSyncMeta();

    let pulledCount = 0;
    for (const slotId of ['slot_1', 'slot_2', 'slot_3']) {
      if (metaRes.slots[slotId]) {
        const dl = await this.pullSlot(metaRes.code, slotId);
        if (dl.ok && dl.raw) {
          onApplyCloudSlot(slotId, dl.raw);
          pulledCount += 1;
        }
      }
    }
    this.syncState = 'synced';
    this.lastSyncAt = Date.now();
    return { ok: true, code: metaRes.code, pulledCount };
  }
}
