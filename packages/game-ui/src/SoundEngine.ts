/**
 * PITCH FM 双轨流式车载电台 + WebAudio 现场音效/声浪/调频白噪合成引擎
 * - 4 大主题电台（28 首原音质 .m4a）+ AUTO 智能随场景切台，双 <audio> 0.55s 交叉淡入淡出
 * - 切台附带 120ms FM 调频白噪扫频，支持单曲点播、跳过/屏蔽、解说闪避、最小包远程回退与后台自动暂停
 */

import { t } from '../../core/src/i18n';
import {
  EXTERNAL_SFX_FILES,
  EXTERNAL_VOICE_FILES,
  ExternalSfxId,
  VoiceAssetId,
} from './AudioManifest';
import {
  getTrackById,
  getTracksByStation,
  RADIO_STATION_MAP,
  RADIO_STATIONS,
  RADIO_TRACKS,
  RadioMode,
  RadioStation,
  RadioStationId,
  RadioTrack,
  resolveAutoStation,
  resolvePreferredTrackForScene,
} from './RadioManifest';
import { IS_MOBILE } from './Theme';

export type BgmScene =
  | 'title'
  | 'prologue'
  | 'portal'
  | 'menu'
  | 'match'
  | 'match_climax'
  | 'celebration';
export type WeatherAudioKind = 'sunny' | 'rain' | 'wind' | 'heat';
export type AudioMode = 'all' | 'sfx_only' | 'muted';

export type BgmStyle = 'title' | 'prologue' | 'portal' | 'celebration' | 'match' | 'match_climax';
export type RockStyle = BgmStyle;

export interface RadioSnapshot {
  mode: RadioMode;
  activeStation: RadioStation;
  currentTrack: RadioTrack | null;
  isPlaying: boolean;
  isPaused: boolean;
  currentTime: number;
  duration: number;
  blockedTrackIds: ReadonlySet<string>;
  nowPlayingSeq: number;
  audioEnabled: boolean;
}

export interface RadioPersistConfig {
  mode?: RadioMode;
  blockedTrackIds?: string[];
}

interface RockProgression {
  roots: number[];       // 4 小节根音频率 (Hz)
  scaleOffsets: number[]; // 主音音阶半音偏移
}

// 复古硬摇滚和弦进行池（118 BPM，经典体育场硬摇滚）
const HARD_ROCK_PROGRESSIONS: RockProgression[] = [
  // E5 -> G5 -> A5 -> D5
  { roots: [82.41, 98.00, 110.00, 73.42], scaleOffsets: [0, 3, 5, 7, 10, 12, 15] },
  // A5 -> C5 -> D5 -> G5
  { roots: [110.00, 130.81, 146.83, 98.00], scaleOffsets: [0, 3, 5, 6, 7, 10, 12] },
  // D5 -> C5 -> G5 -> A5
  { roots: [73.42, 65.41, 98.00, 110.00], scaleOffsets: [0, 2, 3, 5, 7, 10, 12] },
];

// 热血日系动漫摇滚进行池（146 BPM，王道进行 + 疾走上行）
const ANIME_ROCK_BRIGHT: RockProgression[] = [
  // 王道进行 F5 -> G5 -> E5 -> A5
  { roots: [87.31, 98.00, 82.41, 110.00], scaleOffsets: [0, 2, 4, 7, 9, 12, 14, 16] },
  // 热血上行 F5 -> G5 -> A5 -> C5
  { roots: [87.31, 98.00, 110.00, 130.81], scaleOffsets: [0, 2, 4, 5, 7, 9, 12, 14] },
  // 疾走冲刺 D5 -> E5 -> F5 -> G5
  { roots: [73.42, 82.41, 87.31, 98.00], scaleOffsets: [0, 2, 3, 5, 7, 10, 12, 14] },
];

// 雨夜/强风比赛日偏暗涌的日系金属/疾走小调进行
const ANIME_ROCK_STORMY: RockProgression[] = [
  // E5 -> C5 -> D5 -> B4
  { roots: [82.41, 65.41, 73.42, 61.74], scaleOffsets: [0, 2, 3, 5, 7, 8, 10, 12] },
  // A5 -> F5 -> G5 -> E5
  { roots: [110.00, 87.31, 98.00, 82.41], scaleOffsets: [0, 2, 3, 5, 7, 8, 12, 15] },
];

// 序章雨夜告别：78 BPM 温暖忧郁电钢/弦乐进行
const PROLOGUE_PROGRESSIONS: RockProgression[] = [
  { roots: [110.00, 87.31, 130.81, 98.00], scaleOffsets: [0, 2, 3, 5, 7, 8, 10, 12] },
  { roots: [82.41, 65.41, 98.00, 73.42], scaleOffsets: [0, 2, 3, 5, 7, 10, 12, 14] },
];

// 门户/战术室备战：104 BPM 现代战术律动
const PORTAL_PROGRESSIONS: RockProgression[] = [
  { roots: [73.42, 87.31, 98.00, 82.41], scaleOffsets: [0, 2, 3, 5, 7, 10, 12, 14] },
  { roots: [82.41, 98.00, 110.00, 98.00], scaleOffsets: [0, 3, 5, 7, 10, 12, 15] },
];

// 赛季夺冠/庆典：128 BPM 明亮大调进行
const CELEBRATION_PROGRESSIONS: RockProgression[] = [
  { roots: [130.81, 98.00, 110.00, 87.31], scaleOffsets: [0, 2, 4, 7, 9, 12, 14, 16] },
];

class SoundEngineImpl {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private crowdSrc: AudioBufferSourceNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private crowdGain: GainNode | null = null;
  private crowdDecayTimer: ReturnType<typeof setTimeout> | null = null;
  private weatherSources: AudioBufferSourceNode[] = [];
  private weatherNodes: AudioNode[] = [];
  private weatherLfo: OscillatorNode | null = null;
  private rainDropTimer: ReturnType<typeof setInterval> | null = null;
  private lastTackleAt = 0;

  // 摇滚引擎总线与音序器状态
  private masterBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private voiceBus: GainNode | null = null;
  private decodedCache = new Map<string, AudioBuffer>();
  private loadingCache = new Map<string, Promise<AudioBuffer | null>>();
  private voiceSrc: AudioBufferSourceNode | null = null;
  private voiceCooldown = new Map<VoiceAssetId, number>();

  // PITCH FM 双轨流式电台状态
  private radioMode: RadioMode = 'auto';
  private activeStationId: RadioStationId = 'glam';
  private currentTrack: RadioTrack | null = null;
  private stationCursor = new Map<RadioStationId, number>();
  private blockedTrackIds = new Set<string>();
  private radioPaused = false;
  private radioPendingPlay = false;
  private radioHiddenPaused = false;
  private nowPlayingSeq = 0;
  private radioDecks: Array<HTMLAudioElement | null> = [null, null];
  private activeDeckIdx: 0 | 1 = 0;
  private fadeTimer: ReturnType<typeof setInterval> | null = null;
  private fadeAlpha = 1;

  // Web 端电台音乐后台静默预加载状态（不阻塞进游戏）
  private radioPreloadBlobUrls = new Map<string, string>();
  private radioPreloadQueue: RadioTrack[] = [];
  private radioPreloadLoading = new Set<string>();
  private radioPreloadLoaded = new Set<string>();
  private radioPreloadFailed = new Set<string>();
  private radioPreloadTotal = 0;
  private remoteFallbackBase = '';

  private rockDriveCurve: Float32Array | null = null;
  private bgmTimer: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;
  private activeProg: RockProgression = HARD_ROCK_PROGRESSIONS[0];
  private riffPattern: number[] = [];
  private leadMotif: Array<number | null> = [];
  private fillStyle = 0;

  private currentScene: BgmScene = 'title';
  private currentWeather: WeatherAudioKind = 'sunny';
  private highTension = false;
  private bgmVolume = 0.78;
  private sfxVolume = 0.88;
  private bgmDucked = false;
  public audioMode: AudioMode = 'all';

  constructor() {
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.pauseRadioForHidden();
          this.stopVoice();
          this.stopCrowdAmbience();
          this.stopWeatherAmbience();
          if (this.ctx && this.ctx.state === 'running') {
            this.ctx.suspend().catch(() => {});
          }
        } else if (!this.muted) {
          if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
          }
          this.resumeRadioFromHidden();
          if (this.currentScene === 'match' || this.currentScene === 'match_climax') {
            this.startCrowdAmbience();
            this.startWeatherAmbience(this.currentWeather);
          }
        }
      });
    }
  }

  public get muted(): boolean {
    return this.audioMode === 'muted';
  }

  public getAudioModeLabel(): string {
    if (this.audioMode === 'sfx_only') return t('sound.mode_sfx_only');
    if (this.audioMode === 'muted') return t('sound.mode_muted');
    return t('sound.mode_all');
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }
    try {
      const g = globalThis as unknown as {
        AudioContext?: typeof AudioContext;
        webkitAudioContext?: typeof AudioContext;
      };
      const Ctor = g.AudioContext || g.webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private getMasterBus(ctx: AudioContext): AudioNode {
    if (this.masterBus) return this.masterBus;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-16, ctx.currentTime);
    comp.knee.setValueAtTime(12, ctx.currentTime);
    comp.ratio.setValueAtTime(4, ctx.currentTime);
    comp.attack.setValueAtTime(0.004, ctx.currentTime);
    comp.release.setValueAtTime(0.18, ctx.currentTime);

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.88, ctx.currentTime);
    bus.connect(comp).connect(ctx.destination);
    this.masterBus = bus;
    return bus;
  }

  private getBgmBus(ctx: AudioContext): GainNode {
    if (this.bgmBus) return this.bgmBus;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.68 * this.bgmVolume, ctx.currentTime);
    g.connect(this.getMasterBus(ctx));
    this.bgmBus = g;
    return g;
  }

  private getSfxBus(ctx: AudioContext): GainNode {
    if (this.sfxBus) return this.sfxBus;
    const g = ctx.createGain();
    g.gain.setValueAtTime(this.sfxVolume, ctx.currentTime);
    g.connect(this.getMasterBus(ctx));
    this.sfxBus = g;
    return g;
  }

  private getAmbienceBus(ctx: AudioContext): GainNode {
    if (this.ambienceBus) return this.ambienceBus;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.92 * this.sfxVolume, ctx.currentTime);
    g.connect(this.getMasterBus(ctx));
    this.ambienceBus = g;
    return g;
  }

  private getVoiceBus(ctx: AudioContext): GainNode {
    if (this.voiceBus) return this.voiceBus;
    const g = ctx.createGain();
    g.gain.setValueAtTime(this.sfxVolume, ctx.currentTime);
    g.connect(this.getMasterBus(ctx));
    this.voiceBus = g;
    return g;
  }

  public getBgmVolume(): number {
    return this.bgmVolume;
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public setBgmVolume(vol: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, vol));
    this.syncRadioDeckVolumes();
    if (this.ctx && this.bgmBus) {
      const base = this.bgmDucked ? 0.24 : 0.68;
      try {
        this.bgmBus.gain.setTargetAtTime(base * this.bgmVolume, this.ctx.currentTime, 0.03);
      } catch {
        this.bgmBus.gain.value = base * this.bgmVolume;
      }
    }
  }

  public setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.sfxBus) { try { this.sfxBus.gain.setTargetAtTime(this.sfxVolume, now, 0.03); } catch { this.sfxBus.gain.value = this.sfxVolume; } }
      if (this.ambienceBus) { try { this.ambienceBus.gain.setTargetAtTime(0.92 * this.sfxVolume, now, 0.03); } catch { this.ambienceBus.gain.value = 0.92 * this.sfxVolume; } }
      if (this.voiceBus) { try { this.voiceBus.gain.setTargetAtTime(this.sfxVolume, now, 0.03); } catch { this.voiceBus.gain.value = this.sfxVolume; } }
    }
  }

  private loadBuffer(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
    const cached = this.decodedCache.get(url);
    if (cached) return Promise.resolve(cached);
    const pending = this.loadingCache.get(url);
    if (pending) return pending;
    const req = (async () => {
      try {
        if (typeof fetch !== 'function') return null;
        const resp = await fetch(url);
        if (!resp.ok) return null;
        const arr = await resp.arrayBuffer();
        const buf = await ctx.decodeAudioData(arr);
        this.decodedCache.set(url, buf);
        return buf;
      } catch {
        return null;
      } finally {
        this.loadingCache.delete(url);
      }
    })();
    this.loadingCache.set(url, req);
    return req;
  }

  private duckBgm(ctx: AudioContext, ducked: boolean): void {
    this.bgmDucked = ducked;
    this.syncRadioDeckVolumes();
    const bus = this.getBgmBus(ctx);
    const target = (ducked ? 0.24 : 0.68) * this.bgmVolume;
    try {
      bus.gain.setTargetAtTime(target, ctx.currentTime, ducked ? 0.06 : 0.22);
    } catch {
      bus.gain.value = target;
    }
  }

  public stopVoice(): void {
    try {
      this.voiceSrc?.stop();
      this.voiceSrc?.disconnect();
    } catch {
      // ignore
    }
    this.voiceSrc = null;
    if (this.ctx) this.duckBgm(this.ctx, false);
  }

  public playVoice(id: VoiceAssetId, cooldownMs = 2800): boolean {
    if (this.muted) return false;
    const url = EXTERNAL_VOICE_FILES[id];
    if (!url) return false;
    const nowMs = Date.now();
    const last = this.voiceCooldown.get(id) ?? 0;
    if (nowMs - last < cooldownMs) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;
    this.voiceCooldown.set(id, nowMs);

    void this.loadBuffer(ctx, url).then((buf) => {
      if (!buf || this.muted) return;
      this.stopVoice();
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.getVoiceBus(ctx));
      this.duckBgm(ctx, true);
      src.onended = () => {
        if (this.voiceSrc === src) {
          this.voiceSrc = null;
          this.duckBgm(ctx, false);
        }
      };
      src.start();
      this.voiceSrc = src;
    });
    return true;
  }

  public playExternalSfx(id: ExternalSfxId, volume = 0.85): boolean {
    if (this.muted) return false;
    const url = EXTERNAL_SFX_FILES[id];
    if (!url) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;
    void this.loadBuffer(ctx, url).then((buf) => {
      if (!buf || this.muted) return;
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      src.buffer = buf;
      src.connect(gain).connect(this.getSfxBus(ctx));
      src.start();
    });
    return true;
  }

  private getDistortionCurve(amount = 22): Float32Array {
    if (this.rockDriveCurve) return this.rockDriveCurve;
    const samples = 1024;
    const curve = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      // 柔和电子管饱和曲线（避免刺耳数码削波）
      curve[i] = Math.tanh(x * (1 + amount * 0.14));
    }
    this.rockDriveCurve = curve;
    return curve;
  }

  // ==================== PITCH FM 车载电台双轨流式引擎 ====================

  private isWxMiniGame(): boolean {
    try {
      const g = globalThis as unknown as { wx?: { createImage?: unknown } };
      return !!(g.wx && typeof g.wx.createImage === 'function');
    } catch {
      return false;
    }
  }

  public setRemoteFallbackBase(url: string): void {
    this.remoteFallbackBase = url.replace(/\/+$/, '');
  }

  private getResolvedTrackUrl(track: RadioTrack): string {
    return this.radioPreloadBlobUrls.get(track.id) ?? track.url;
  }

  /**
   * 仅预加载 2 首核心开场曲（约 4.5 MB）保证标题页/序章秒开，
   * 其余 26 首电台曲目交由双轨 <audio> 按需流式播放，避免全量 fetch 成 Blob 长期驻留 65–84 MB 内存
   */
  private static readonly CORE_RADIO_TRACK_IDS = ['glam_rock_anthem', 'nostalgic_rock_ballad'] as const;

  public preloadRadioTracks(): void {
    if (this.isWxMiniGame() || typeof fetch !== 'function' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      this.radioPreloadTotal = 0;
      return;
    }
    const coreIds: readonly string[] = SoundEngineImpl.CORE_RADIO_TRACK_IDS;
    const targets = RADIO_TRACKS.filter(tr => coreIds.includes(tr.id));
    targets.sort((a, b) => coreIds.indexOf(a.id) - coreIds.indexOf(b.id));

    this.radioPreloadTotal = targets.length;
    this.radioPreloadQueue = [];
    this.radioPreloadFailed.clear();
    for (const tr of targets) {
      if (this.radioPreloadBlobUrls.has(tr.id)) {
        this.radioPreloadLoaded.add(tr.id);
      } else if (!this.radioPreloadLoading.has(tr.id)) {
        this.radioPreloadQueue.push(tr);
      }
    }
    this.pumpRadioPreloadQueue();
  }

  public retryFailedRadioPreloads(): void {
    if (this.radioPreloadFailed.size === 0) return;
    const failedIds = new Set(this.radioPreloadFailed);
    this.radioPreloadFailed.clear();
    for (const tr of RADIO_TRACKS) {
      if (failedIds.has(tr.id) && !this.radioPreloadBlobUrls.has(tr.id) && !this.radioPreloadLoading.has(tr.id)) {
        this.radioPreloadQueue.push(tr);
      }
    }
    this.pumpRadioPreloadQueue();
  }

  /** 最小启动包核心 BGM 进度（仅追踪 2 首核心开场曲，约 4.5 MB） */
  public getCoreRadioPreloadProgress(): { loaded: number; failed: number; total: number; done: boolean } {
    if (this.radioPreloadTotal === 0) {
      return { loaded: 0, failed: 0, total: 0, done: true };
    }
    const coreIds = SoundEngineImpl.CORE_RADIO_TRACK_IDS;
    let loaded = 0;
    let failed = 0;
    for (const id of coreIds) {
      if (this.radioPreloadLoaded.has(id)) loaded++;
      else if (this.radioPreloadFailed.has(id)) failed++;
    }
    const total = coreIds.length;
    return { loaded, failed, total, done: loaded + failed >= total };
  }

  public getRadioPreloadProgress(): { loaded: number; failed: number; total: number; done: boolean } {
    if (this.radioPreloadTotal === 0) {
      return { loaded: 0, failed: 0, total: 0, done: true };
    }
    const loaded = this.radioPreloadLoaded.size;
    const failed = this.radioPreloadFailed.size;
    const total = this.radioPreloadTotal;
    return {
      loaded,
      failed,
      total,
      done: loaded + failed >= total,
    };
  }

  private pumpRadioPreloadQueue(): void {
    const maxConc = IS_MOBILE ? 2 : 3;
    while (this.radioPreloadLoading.size < maxConc && this.radioPreloadQueue.length > 0) {
      const tr = this.radioPreloadQueue.shift()!;
      if (!this.radioPreloadBlobUrls.has(tr.id) && !this.radioPreloadLoading.has(tr.id)) {
        void this.fetchRadioTrack(tr, 0, false);
      }
    }
  }

  private async fetchRadioTrack(track: RadioTrack, attempt: number, useRemoteFallback = false): Promise<void> {
    this.radioPreloadLoading.add(track.id);
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = typeof window !== 'undefined' && controller
      ? window.setTimeout(() => controller.abort(), 30_000)
      : undefined;
    try {
      const base = useRemoteFallback && this.remoteFallbackBase
        ? `${this.remoteFallbackBase}/${track.url}`
        : track.url;
      const url = attempt > 0 ? `${base}${base.includes('?') ? '&' : '?'}retry=${attempt}` : base;
      const resp = await fetch(url, controller ? { signal: controller.signal } : undefined);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const arr = await resp.arrayBuffer();
      const blob = new Blob([arr], { type: 'audio/mp4' });
      const blobUrl = URL.createObjectURL(blob);
      this.radioPreloadBlobUrls.set(track.id, blobUrl);
      this.radioPreloadLoaded.add(track.id);
      this.radioPreloadFailed.delete(track.id);
      this.radioPreloadLoading.delete(track.id);
      this.pumpRadioPreloadQueue();
    } catch {
      this.radioPreloadLoading.delete(track.id);
      if (!useRemoteFallback && this.remoteFallbackBase) {
        void this.fetchRadioTrack(track, 0, true);
        return;
      }
      if (attempt < 2 && typeof window !== 'undefined') {
        window.setTimeout(() => {
          void this.fetchRadioTrack(track, attempt + 1, useRemoteFallback);
        }, 400 * (attempt + 1));
      } else {
        this.radioPreloadFailed.add(track.id);
        this.pumpRadioPreloadQueue();
      }
    } finally {
      if (timer !== undefined && typeof window !== 'undefined') {
        window.clearTimeout(timer);
      }
    }
  }

  private getEffectiveRadioGain(): number {
    if (this.audioMode !== 'all') return 0;
    const duckMul = this.bgmDucked ? 0.30 : 1.0;
    return Math.max(0, Math.min(1, this.bgmVolume * 0.72 * duckMul));
  }

  private ensureRadioDeck(slot: 0 | 1): HTMLAudioElement | null {
    if (this.radioDecks[slot]) return this.radioDecks[slot];
    if (typeof Audio === 'undefined') return null;
    try {
      const el = new Audio();
      el.preload = 'metadata';
      el.loop = false;
      el.volume = 0;
      el.addEventListener('ended', () => {
        if (this.activeDeckIdx === slot && this.audioMode === 'all' && !this.radioPaused) {
          this.nextTrack(false);
        }
      });
      el.addEventListener('error', () => {
        // 最小包模式：本地音轨缺失时自动切换到远程基址流式播放
        if (this.remoteFallbackBase && this.currentTrack && !el.src.startsWith(this.remoteFallbackBase)) {
          el.src = `${this.remoteFallbackBase}/${this.currentTrack.url}`;
          if (this.audioMode === 'all' && !this.radioPaused && this.activeDeckIdx === slot) {
            el.play().catch(() => { this.radioPendingPlay = true; });
          }
          return;
        }
        if (this.activeDeckIdx === slot) {
          this.radioPendingPlay = false;
        }
      });
      this.radioDecks[slot] = el;
      return el;
    } catch {
      return null;
    }
  }

  private syncRadioDeckVolumes(): void {
    const target = this.getEffectiveRadioGain();
    const act = this.radioDecks[this.activeDeckIdx];
    const prev = this.radioDecks[this.activeDeckIdx === 0 ? 1 : 0];
    if (act) act.volume = Math.max(0, Math.min(1, target * this.fadeAlpha));
    if (prev) prev.volume = Math.max(0, Math.min(1, target * (1 - this.fadeAlpha)));
  }

  private startCrossfade(prevDeck: HTMLAudioElement | null, durationMs = 550): void {
    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    this.fadeAlpha = 0.04;
    this.syncRadioDeckVolumes();
    const steps = Math.max(6, Math.round(durationMs / 35));
    let step = 0;
    this.fadeTimer = setInterval(() => {
      step++;
      this.fadeAlpha = Math.min(1, step / steps);
      this.syncRadioDeckVolumes();
      if (step >= steps) {
        if (this.fadeTimer) {
          clearInterval(this.fadeTimer);
          this.fadeTimer = null;
        }
        if (prevDeck && prevDeck !== this.radioDecks[this.activeDeckIdx]) {
          try {
            prevDeck.pause();
            prevDeck.currentTime = 0;
          } catch {
            // ignore
          }
        }
      }
    }, 35);
  }

  private pickTrackForStation(stationId: RadioStationId, stepDelta = 0, preferredTrackId?: string | null): RadioTrack | null {
    const all = getTracksByStation(stationId);
    if (all.length === 0) return null;
    if (preferredTrackId) {
      const prefIdx = all.findIndex(t => t.id === preferredTrackId && !this.blockedTrackIds.has(t.id));
      if (prefIdx >= 0) {
        this.stationCursor.set(stationId, prefIdx);
        return all[prefIdx];
      }
    }
    const unblocked = all.filter(t => !this.blockedTrackIds.has(t.id));
    const pool = unblocked.length > 0 ? unblocked : all;
    const curRaw = this.stationCursor.get(stationId);
    let idx = curRaw !== undefined ? curRaw : 0;
    if (stepDelta !== 0) {
      if (this.currentTrack && this.currentTrack.stationId === stationId) {
        const curInPool = pool.findIndex(t => t.id === this.currentTrack!.id);
        if (curInPool >= 0) idx = curInPool + stepDelta;
        else idx = idx + stepDelta;
      } else {
        idx = idx + stepDelta;
      }
    }
    idx = ((idx % pool.length) + pool.length) % pool.length;
    const chosen = pool[idx];
    const fullIdx = all.findIndex(t => t.id === chosen.id);
    this.stationCursor.set(stationId, fullIdx >= 0 ? fullIdx : 0);
    return chosen;
  }

  private startRadioTrack(track: RadioTrack, crossfadeMs = 550): void {
    this.currentTrack = track;
    this.activeStationId = track.stationId;
    this.nowPlayingSeq++;
    if (this.audioMode !== 'all' || this.radioPaused) {
      this.radioPendingPlay = false;
      return;
    }
    if (typeof document !== 'undefined' && document.hidden) {
      this.radioHiddenPaused = true;
      return;
    }
    const prevDeck = this.radioDecks[this.activeDeckIdx];
    const nextSlot: 0 | 1 = this.activeDeckIdx === 0 ? 1 : 0;
    const nextDeck = this.ensureRadioDeck(nextSlot);
    if (!nextDeck) return;

    this.activeDeckIdx = nextSlot;
    try {
      nextDeck.pause();
      nextDeck.src = this.getResolvedTrackUrl(track);
      nextDeck.currentTime = 0;
      nextDeck.volume = 0;
      const playPromise = nextDeck.play();
      if (playPromise && typeof playPromise.then === 'function') {
        this.radioPendingPlay = false;
        playPromise.catch(() => {
          this.radioPendingPlay = true;
        });
      }
      this.startCrossfade(prevDeck, crossfadeMs);
    } catch {
      this.radioPendingPlay = true;
    }
  }

  private pauseRadioForHidden(): void {
    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    const act = this.radioDecks[this.activeDeckIdx];
    if (act && !act.paused) {
      this.radioHiddenPaused = true;
      try { act.pause(); } catch { /* ignore */ }
    }
    const other = this.radioDecks[this.activeDeckIdx === 0 ? 1 : 0];
    if (other && !other.paused) {
      try { other.pause(); } catch { /* ignore */ }
    }
  }

  private resumeRadioFromHidden(): void {
    if (this.audioMode !== 'all' || this.radioPaused) return;
    if (this.radioHiddenPaused) {
      this.radioHiddenPaused = false;
      const act = this.radioDecks[this.activeDeckIdx];
      if (act && act.src) {
        this.fadeAlpha = 1;
        this.syncRadioDeckVolumes();
        act.play().catch(() => { this.radioPendingPlay = true; });
        return;
      }
    }
    if (!this.currentTrack) {
      const stId = this.radioMode === 'auto' ? resolveAutoStation(this.currentScene) : this.radioMode;
      const tr = this.pickTrackForStation(stId, 0, this.radioMode === 'auto' ? resolvePreferredTrackForScene(this.currentScene) : null);
      if (tr) this.startRadioTrack(tr, 450);
    }
  }

  private stopRadioDecks(): void {
    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    this.radioPendingPlay = false;
    for (const deck of this.radioDecks) {
      if (!deck) continue;
      try {
        deck.pause();
      } catch {
        // ignore
      }
    }
  }

  /** FM 调频白噪滋啦声（120ms 车载旋钮切台质感） */
  public playRadioStatic(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(780, now);
      bp.frequency.exponentialRampToValueAtTime(2650, now + 0.06);
      bp.frequency.exponentialRampToValueAtTime(980, now + 0.12);
      bp.Q.setValueAtTime(1.8, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.085, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.125);
      src.connect(bp).connect(gain).connect(this.getSfxBus(ctx));
      src.onended = () => {
        src.disconnect();
        bp.disconnect();
        gain.disconnect();
      };
      src.start(now);
      src.stop(now + 0.13);
    } catch {
      // ignore
    }
  }

  public getRadioState(): RadioSnapshot {
    const act = this.radioDecks[this.activeDeckIdx];
    const isPlaying = Boolean(
      this.audioMode === 'all' &&
      !this.radioPaused &&
      act &&
      !act.paused &&
      !act.ended &&
      this.currentTrack
    );
    return {
      mode: this.radioMode,
      activeStation: RADIO_STATION_MAP[this.activeStationId],
      currentTrack: this.currentTrack,
      isPlaying,
      isPaused: this.radioPaused,
      currentTime: act && Number.isFinite(act.currentTime) ? act.currentTime : 0,
      duration: act && Number.isFinite(act.duration) && act.duration > 0 ? act.duration : 0,
      blockedTrackIds: this.blockedTrackIds,
      nowPlayingSeq: this.nowPlayingSeq,
      audioEnabled: this.audioMode === 'all',
    };
  }

  public setRadioMode(mode: RadioMode, withStatic = true): void {
    const prevMode = this.radioMode;
    this.radioMode = mode;
    this.radioPaused = false;
    if (withStatic) this.playRadioStatic();
    const targetStation: RadioStationId = mode === 'auto' ? resolveAutoStation(this.currentScene) : mode;
    const needSwitch = !this.currentTrack || this.currentTrack.stationId !== targetStation || prevMode !== mode;
    if (needSwitch) {
      const pref = mode === 'auto' ? resolvePreferredTrackForScene(this.currentScene) : null;
      const tr = this.pickTrackForStation(targetStation, 0, pref);
      if (tr) {
        if (this.audioMode !== 'all') {
          this.currentTrack = tr;
          this.activeStationId = tr.stationId;
          this.nowPlayingSeq++;
        } else {
          this.startRadioTrack(tr, 480);
        }
      }
    }
  }

  public cycleRadioStation(): RadioMode {
    const order: RadioMode[] = ['auto', ...RADIO_STATIONS.map(s => s.id)];
    const idx = order.indexOf(this.radioMode);
    const next = order[(idx + 1) % order.length];
    this.setRadioMode(next, true);
    return next;
  }

  public nextTrack(withStatic = false): void {
    this.radioPaused = false;
    if (withStatic) this.playRadioStatic();
    const stId: RadioStationId = this.radioMode === 'auto' ? resolveAutoStation(this.currentScene) : this.radioMode;
    const tr = this.pickTrackForStation(stId, 1);
    if (tr) this.startRadioTrack(tr, 420);
  }

  public prevTrack(withStatic = false): void {
    this.radioPaused = false;
    if (withStatic) this.playRadioStatic();
    const stId: RadioStationId = this.radioMode === 'auto' ? resolveAutoStation(this.currentScene) : this.radioMode;
    const tr = this.pickTrackForStation(stId, -1);
    if (tr) this.startRadioTrack(tr, 420);
  }

  public playTrackById(trackId: string, withStatic = false): void {
    const tr = getTrackById(trackId);
    if (!tr) return;
    this.radioPaused = false;
    if (this.blockedTrackIds.has(trackId)) {
      this.blockedTrackIds.delete(trackId);
    }
    if (this.radioMode !== 'auto' && this.radioMode !== tr.stationId) {
      this.radioMode = tr.stationId;
    } else if (this.radioMode === 'auto' && resolveAutoStation(this.currentScene) !== tr.stationId) {
      this.radioMode = tr.stationId;
    }
    const stationTracks = getTracksByStation(tr.stationId);
    const idx = stationTracks.findIndex(t => t.id === tr.id);
    if (idx >= 0) this.stationCursor.set(tr.stationId, idx);
    if (withStatic) this.playRadioStatic();
    this.startRadioTrack(tr, 400);
  }

  public toggleRadioPause(): boolean {
    if (this.audioMode !== 'all') {
      this.setAudioMode('all');
      this.radioPaused = false;
      return false;
    }
    this.radioPaused = !this.radioPaused;
    const act = this.radioDecks[this.activeDeckIdx];
    if (this.radioPaused) {
      try { act?.pause(); } catch { /* ignore */ }
    } else if (act && act.src) {
      this.fadeAlpha = 1;
      this.syncRadioDeckVolumes();
      act.play().catch(() => { this.radioPendingPlay = true; });
    } else {
      const stId = this.radioMode === 'auto' ? resolveAutoStation(this.currentScene) : this.radioMode;
      const tr = this.pickTrackForStation(stId, 0);
      if (tr) this.startRadioTrack(tr, 350);
    }
    return this.radioPaused;
  }

  public toggleTrackBlocked(trackId: string): boolean {
    if (this.blockedTrackIds.has(trackId)) {
      this.blockedTrackIds.delete(trackId);
      return false;
    }
    this.blockedTrackIds.add(trackId);
    if (this.currentTrack?.id === trackId && this.audioMode === 'all' && !this.radioPaused) {
      this.nextTrack(false);
    }
    return true;
  }

  public getRadioPersistConfig(): RadioPersistConfig {
    return {
      mode: this.radioMode,
      blockedTrackIds: Array.from(this.blockedTrackIds),
    };
  }

  public applyRadioPersistConfig(cfg?: RadioPersistConfig): void {
    if (!cfg) return;
    if (cfg.mode === 'auto' || (cfg.mode && RADIO_STATION_MAP[cfg.mode])) {
      this.radioMode = cfg.mode;
      if (cfg.mode !== 'auto') this.activeStationId = cfg.mode;
    }
    if (Array.isArray(cfg.blockedTrackIds)) {
      this.blockedTrackIds = new Set(cfg.blockedTrackIds.filter(id => typeof id === 'string'));
    }
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (this.audioMode === 'all' && !this.radioPaused) {
      const act = this.radioDecks[this.activeDeckIdx];
      if (this.radioPendingPlay && act && act.src) {
        this.radioPendingPlay = false;
        this.fadeAlpha = 1;
        this.syncRadioDeckVolumes();
        act.play().catch(() => { this.radioPendingPlay = true; });
      } else if (!this.currentTrack || !act || act.paused) {
        this.setScene(this.currentScene, this.currentWeather);
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  public setAudioMode(mode: AudioMode): void {
    this.audioMode = mode;
    if (mode === 'muted') {
      this.stopBgm();
      this.stopVoice();
      this.stopCrowdAmbience();
      this.stopWeatherAmbience();
    } else if (mode === 'sfx_only') {
      this.stopBgm();
    } else {
      this.radioPaused = false;
      const act = this.radioDecks[this.activeDeckIdx];
      if (this.currentTrack && act && act.src) {
        this.fadeAlpha = 1;
        this.syncRadioDeckVolumes();
        act.play().catch(() => { this.radioPendingPlay = true; });
      } else {
        this.setScene(this.currentScene, this.currentWeather);
      }
    }
  }

  public cycleAudioMode(): AudioMode {
    if (this.audioMode === 'all') {
      this.setAudioMode('sfx_only');
      this.playClick();
    } else if (this.audioMode === 'sfx_only') {
      this.setAudioMode('muted');
    } else {
      this.setAudioMode('all');
      this.playClick();
    }
    return this.audioMode;
  }

  public toggleMute(): boolean {
    this.cycleAudioMode();
    return this.muted;
  }

  public setMatchTension(high: boolean): void {
    this.highTension = high;
  }

  public setScene(scene: BgmScene, weather?: WeatherAudioKind): void {
    const nextWeather = weather ?? this.currentWeather;
    this.currentScene = scene;
    this.currentWeather = nextWeather;
    const isMatchScene = scene === 'match' || scene === 'match_climax';
    if (!isMatchScene) this.highTension = false;
    else if (scene === 'match_climax') this.highTension = true;

    if (this.muted) return;
    this.ensureContext();

    if (this.audioMode === 'all' && !this.radioPaused) {
      this.startBgmLoop();
    } else if (this.audioMode !== 'all') {
      this.stopBgm();
    }
    if (isMatchScene) {
      this.startCrowdAmbience();
      this.startWeatherAmbience(nextWeather);
    } else {
      this.stopCrowdAmbience();
      this.stopWeatherAmbience();
    }
  }

  private getActiveStyle(): BgmStyle {
    if (this.currentScene === 'match_climax') return 'match_climax';
    if (this.currentScene === 'match') return 'match';
    if (this.currentScene === 'prologue') return 'prologue';
    if (this.currentScene === 'portal' || this.currentScene === 'menu') return 'portal';
    if (this.currentScene === 'celebration') return 'celebration';
    return 'title';
  }

  private rollPhraseVariation(forceFirst = false): void {
    const style = this.getActiveStyle();
    const pool =
      style === 'prologue'
        ? PROLOGUE_PROGRESSIONS
        : style === 'portal'
        ? PORTAL_PROGRESSIONS
        : style === 'celebration'
        ? CELEBRATION_PROGRESSIONS
        : style === 'title'
        ? HARD_ROCK_PROGRESSIONS
        : (this.currentWeather === 'rain' || this.currentWeather === 'wind')
        ? ANIME_ROCK_STORMY
        : ANIME_ROCK_BRIGHT;

    if (forceFirst || pool.length === 1) {
      this.activeProg = pool[Math.floor(Math.random() * pool.length)];
    } else {
      const others = pool.filter(p => p !== this.activeProg);
      this.activeProg = others[Math.floor(Math.random() * others.length)] || pool[0];
    }

    if (style === 'prologue') {
      this.riffPattern = [2, 0, 0, 0, 0, 0, 1, 0, 2, 0, 0, 0, 1, 0, 0, 0];
    } else if (style === 'portal') {
      this.riffPattern = [2, 0, 1, 0, 0, 1, 2, 0, 1, 0, 1, 0, 2, 0, 1, 0];
    } else if (style === 'celebration') {
      this.riffPattern = [2, 0, 2, 1, 2, 0, 1, 1, 2, 0, 2, 1, 2, 1, 2, 0];
    } else if (style === 'title') {
      const presets = [
        [2, 0, 1, 1, 2, 0, 1, 0, 2, 0, 1, 1, 2, 0, 2, 0],
        [2, 1, 0, 2, 0, 1, 2, 0, 1, 1, 2, 0, 1, 0, 2, 1],
        [2, 0, 2, 0, 1, 1, 2, 0, 2, 0, 1, 1, 0, 2, 0, 1],
      ];
      this.riffPattern = presets[Math.floor(Math.random() * presets.length)];
    } else {
      const presets = [
        [2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 2, 1],
        [2, 0, 2, 1, 2, 0, 2, 1, 2, 1, 1, 2, 0, 2, 1, 2],
        [2, 1, 2, 1, 0, 2, 1, 2, 2, 1, 2, 1, 2, 1, 2, 2],
      ];
      this.riffPattern = presets[Math.floor(Math.random() * presets.length)];
    }

    const scaleLen = this.activeProg.scaleOffsets.length;
    const motif: Array<number | null> = new Array(16).fill(null);
    let cursor = Math.floor(Math.random() * Math.min(4, scaleLen));
    const isMatch = style === 'match' || style === 'match_climax';
    const density = style === 'prologue' ? 0.34 : style === 'portal' ? 0.44 : isMatch ? 0.56 : 0.45;
    for (let s = 0; s < 16; s += 2) {
      if (s === 0 || Math.random() < density) {
        motif[s] = cursor;
        const stepMove = [-2, -1, 1, 1, 2][Math.floor(Math.random() * 5)];
        cursor = Math.max(0, Math.min(scaleLen - 1, cursor + stepMove));
        if ((isMatch || style === 'celebration') && Math.random() < 0.35 && s + 1 < 16) {
          motif[s + 1] = cursor;
        }
      }
    }
    this.leadMotif = motif;
    this.fillStyle = Math.floor(Math.random() * 3);
  }

  private startProceduralBgm(ctx: AudioContext): void {
    this.stopProceduralBgm();
    this.stepIndex = 0;
    this.nextStepTime = ctx.currentTime + 0.05;

    const scheduleAheadSec = 0.16;
    const tick = () => {
      if (this.audioMode !== 'all') return;
      if (typeof document !== 'undefined' && document.hidden) return;
      const c = this.ensureContext();
      if (!c) return;

      const style = this.getActiveStyle();
      const bpm =
        style === 'prologue'
          ? 78
          : style === 'portal'
          ? 104
          : style === 'celebration'
          ? 128
          : style === 'title'
          ? 118
          : style === 'match_climax' || this.highTension
          ? 152
          : this.currentWeather === 'rain'
          ? 138
          : 146;
      const stepDur = 60 / bpm / 4;

      if (this.nextStepTime < c.currentTime - 0.25) {
        this.nextStepTime = c.currentTime + 0.03;
      }

      while (this.nextStepTime < c.currentTime + scheduleAheadSec) {
        this.scheduleRockStep(c, this.stepIndex, this.nextStepTime, stepDur, style);
        this.nextStepTime += stepDur;
        this.stepIndex = (this.stepIndex + 1) % 64;
        if (this.stepIndex === 0) {
          this.rollPhraseVariation(false);
        }
      }
    };

    tick();
    this.bgmTimer = setInterval(tick, 60);
  }

  private startBgmLoop(): void {
    if (typeof document !== 'undefined' && document.hidden) return;
    if (this.audioMode !== 'all' || this.radioPaused) return;
    this.stopProceduralBgm();

    const targetStation: RadioStationId =
      this.radioMode === 'auto' ? resolveAutoStation(this.currentScene) : this.radioMode;
    const act = this.radioDecks[this.activeDeckIdx];
    const alreadyPlayingSameStation =
      this.currentTrack !== null &&
      this.currentTrack.stationId === targetStation &&
      act !== null &&
      !act.paused &&
      !act.ended;
    if (alreadyPlayingSameStation) return;

    if (this.currentTrack && this.currentTrack.stationId === targetStation && act && act.src && act.paused) {
      this.fadeAlpha = 1;
      this.syncRadioDeckVolumes();
      act.play().catch(() => { this.radioPendingPlay = true; });
      return;
    }

    const pref = this.radioMode === 'auto' ? resolvePreferredTrackForScene(this.currentScene) : null;
    const nextTrack = this.pickTrackForStation(targetStation, 0, pref);
    if (nextTrack) {
      this.startRadioTrack(nextTrack, 550);
    }
  }

  private scheduleRockStep(
    ctx: AudioContext,
    step: number,
    time: number,
    stepDur: number,
    style: BgmStyle
  ): void {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const root = this.activeProg.roots[bar] ?? this.activeProg.roots[0];
    const bus = this.getBgmBus(ctx);

    try {
      if (style === 'prologue') {
        if (s === 0 || s === 8) {
          this.triggerWarmPadChord(ctx, bus, time, root * 2, stepDur * 7.2, 0.038);
          this.triggerWarmBass(ctx, bus, time, root, stepDur * 6.5, 0.065);
          this.triggerKick(ctx, bus, time, 0.055);
        }
        if (s % 4 === 2) {
          this.triggerHiHat(ctx, bus, time, 0.025, 0.008);
        }
        const motifNote = this.leadMotif[s];
        if (motifNote !== null && motifNote !== undefined) {
          const semi = this.activeProg.scaleOffsets[motifNote] ?? 0;
          const freq = 329.63 * Math.pow(2, semi / 12);
          this.triggerElectricPianoNote(ctx, bus, time, freq, stepDur * 3.2, 0.042);
        }
        return;
      }

      if (style === 'portal') {
        if (s === 0 || s === 6 || s === 8) {
          this.triggerKick(ctx, bus, time, 0.085);
        }
        if (s === 4 || s === 12) {
          this.triggerSnare(ctx, bus, time, 0.042);
        }
        if (s % 2 === 0) {
          this.triggerHiHat(ctx, bus, time, 0.024, s % 4 === 2 ? 0.014 : 0.008);
          this.triggerWarmBass(ctx, bus, time, root * (s % 4 === 2 ? 2 : 1), stepDur * 1.6, 0.072);
        }
        if (s === 0) {
          this.triggerWarmPadChord(ctx, bus, time, root * 2, stepDur * 13, 0.026);
        }
        if (s % 2 === 0) {
          const arpIdx = (s / 2) % Math.max(3, this.activeProg.scaleOffsets.length);
          const semi = this.activeProg.scaleOffsets[arpIdx] ?? 0;
          const freq = 261.63 * Math.pow(2, semi / 12);
          this.triggerSynthPluck(ctx, bus, time, freq, stepDur * 1.4, 0.026);
        }
        const motifNote = this.leadMotif[s];
        if (motifNote !== null && motifNote !== undefined && (bar === 1 || bar === 3)) {
          const semi = this.activeProg.scaleOffsets[motifNote] ?? 0;
          const freq = 440 * Math.pow(2, semi / 12);
          this.triggerElectricPianoNote(ctx, bus, time, freq, stepDur * 2.1, 0.032);
        }
        return;
      }

      if (style === 'celebration') {
        if (s === 0 || s === 4 || s === 8 || s === 12) {
          this.triggerKick(ctx, bus, time, 0.11);
        }
        if (s === 4 || s === 12 || (bar === 3 && s >= 13)) {
          this.triggerSnare(ctx, bus, time, 0.075);
        }
        if (s === 0 && (bar === 0 || bar === 2)) {
          this.triggerCrash(ctx, bus, time, 0.05);
        } else if (s % 2 === 0) {
          this.triggerHiHat(ctx, bus, time, 0.03, 0.015);
        }
        if (s % 2 === 0) {
          this.triggerRockBass(ctx, bus, time, root * (s % 4 === 2 ? 2 : 1), stepDur * 1.7, 0.078);
        }
        const riffCode = this.riffPattern[s] ?? 0;
        if (riffCode > 0) {
          this.triggerWarmPadChord(ctx, bus, time, root * 4, stepDur * 2.2, riffCode === 2 ? 0.044 : 0.026);
        }
        const motifNote = this.leadMotif[s];
        if (motifNote !== null && motifNote !== undefined) {
          const semi = this.activeProg.scaleOffsets[motifNote] ?? 0;
          const freq = 523.25 * Math.pow(2, semi / 12);
          this.triggerSynthPluck(ctx, bus, time, freq, stepDur * 2.1, 0.042);
        }
        return;
      }

      const isAnimeRock = style === 'match' || style === 'match_climax';
      const isDoubleKick = style === 'match_climax' || (isAnimeRock && this.highTension);
      const kickHit =
        !isAnimeRock
          ? s === 0 || s === 6 || s === 8 || (s === 10 && Math.random() < 0.45)
          : isDoubleKick
          ? s === 0 || s === 2 || s === 3 || s === 6 || s === 8 || s === 10 || s === 11 || s === 14
          : s === 0 || s === 3 || s === 6 || s === 8 || s === 10 || (s === 14 && bar === 3);

      if (kickHit) {
        this.triggerKick(ctx, bus, time, isAnimeRock ? 0.13 : 0.12);
      }

      const isFillBar = bar === 3 && s >= 12;
      const snareHit = isFillBar
        ? (this.fillStyle === 0 ? s % 2 === 0 : this.fillStyle === 1 ? s >= 13 : s === 12 || s === 14 || s === 15)
        : s === 4 || s === 12 || (isAnimeRock && s === 15 && bar % 2 === 1 && Math.random() < 0.55);

      if (snareHit) {
        this.triggerSnare(ctx, bus, time, isFillBar ? 0.065 : 0.085);
      }

      if (s === 0 && (bar === 0 || (this.highTension && bar === 2))) {
        this.triggerCrash(ctx, bus, time, 0.045);
      } else if (isAnimeRock || s % 2 === 0) {
        const openHat = s === 14 && bar === 1;
        this.triggerHiHat(ctx, bus, time, openHat ? 0.11 : 0.032, openHat ? 0.028 : 0.016);
      }

      if (s % 2 === 0) {
        const bassMult =
          isAnimeRock
            ? s % 4 === 2
              ? 2
              : s === 14 && bar === 3
              ? 1.5
              : 1
            : s === 14 && Math.random() < 0.4
            ? 1.5
            : 1;
        this.triggerRockBass(ctx, bus, time, root * bassMult, stepDur * 1.7, isAnimeRock ? 0.085 : 0.09);
      }

      const riffCode = this.riffPattern[s] ?? 0;
      if (riffCode > 0) {
        const isPalmMute = riffCode === 1;
        const gDur = isPalmMute ? stepDur * 0.78 : stepDur * 2.1;
        const cabCut =
          !isAnimeRock
            ? isPalmMute ? 1250 : 2250
            : this.currentWeather === 'rain'
            ? isPalmMute ? 1350 : 2150
            : isPalmMute ? 1600 : this.highTension ? 3000 : 2650;
        this.triggerPowerChord(
          ctx,
          bus,
          time,
          root * 2,
          gDur,
          cabCut,
          isPalmMute ? 0.034 : 0.048
        );
      }

      const motifNote = this.leadMotif[s];
      if (motifNote !== null && motifNote !== undefined && (bar === 0 || bar === 1 || bar === 3 || Math.random() < 0.65)) {
        const mutate = bar === 1 && Math.random() < 0.35 ? 1 : bar === 3 && s >= 8 ? 2 : 0;
        const idx = Math.min(this.activeProg.scaleOffsets.length - 1, motifNote + mutate);
        const semi = this.activeProg.scaleOffsets[idx];
        const baseLead = isAnimeRock ? 440 : 329.63;
        const freq = baseLead * Math.pow(2, semi / 12);
        const bend = !isAnimeRock && s % 4 === 0 && Math.random() < 0.45;
        this.triggerLeadGuitar(ctx, bus, time, freq, stepDur * 1.85, bend, isAnimeRock ? 0.036 : 0.032);
      }
    } catch {
      // ignore audio scheduling errors
    }
  }

  private triggerWarmPadChord(ctx: AudioContext, dest: AudioNode, time: number, rootFreq: number, dur: number, vol: number): void {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + Math.min(0.08, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1150, time);
    lp.connect(g).connect(dest);
    let ended = 0;
    [1, 1.2, 1.498].forEach((mult) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(rootFreq * mult, time);
      osc.connect(lp);
      osc.onended = () => {
        osc.disconnect();
        ended++;
        if (ended === 3) {
          lp.disconnect();
          g.disconnect();
        }
      };
      osc.start(time);
      osc.stop(time + dur + 0.02);
    });
  }

  private triggerWarmBass(ctx: AudioContext, dest: AudioNode, time: number, freq: number, dur: number, vol: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(360, time);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(lp).connect(g).connect(dest);
    osc.onended = () => {
      osc.disconnect();
      lp.disconnect();
      g.disconnect();
    };
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private triggerElectricPianoNote(ctx: AudioContext, dest: AudioNode, time: number, freq: number, dur: number, vol: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    const overtone = ctx.createOscillator();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, time);
    const og = ctx.createGain();
    og.gain.setValueAtTime(vol * 0.25, time);
    og.gain.exponentialRampToValueAtTime(0.001, time + Math.min(0.18, dur * 0.5));
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(g).connect(dest);
    overtone.connect(og).connect(g);
    osc.onended = () => {
      osc.disconnect();
      overtone.disconnect();
      og.disconnect();
      g.disconnect();
    };
    osc.start(time);
    overtone.start(time);
    osc.stop(time + dur + 0.02);
    overtone.stop(time + dur + 0.02);
  }

  private triggerSynthPluck(ctx: AudioContext, dest: AudioNode, time: number, freq: number, dur: number, vol: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, time);
    lp.frequency.exponentialRampToValueAtTime(480, time + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(lp).connect(g).connect(dest);
    osc.onended = () => {
      osc.disconnect();
      lp.disconnect();
      g.disconnect();
    };
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private triggerKick(ctx: AudioContext, dest: AudioNode, time: number, vol: number): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(128, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.085);
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
    osc.connect(g).connect(dest);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
    osc.start(time);
    osc.stop(time + 0.15);
  }

  private triggerSnare(ctx: AudioContext, dest: AudioNode, time: number, vol: number): void {
    // 噪声响弦
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1900, time);
    bp.Q.setValueAtTime(0.8, time);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(vol, time);
    ng.gain.exponentialRampToValueAtTime(0.001, time + 0.13);
    src.connect(bp).connect(ng).connect(dest);
    src.onended = () => {
      src.disconnect();
      bp.disconnect();
      ng.disconnect();
    };
    src.start(time);
    src.stop(time + 0.14);

    // 鼓腔基频
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, time);
    osc.frequency.exponentialRampToValueAtTime(115, time + 0.06);
    og.gain.setValueAtTime(vol * 0.75, time);
    og.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
    osc.connect(og).connect(dest);
    osc.onended = () => {
      osc.disconnect();
      og.disconnect();
    };
    osc.start(time);
    osc.stop(time + 0.09);
  }

  private triggerHiHat(ctx: AudioContext, dest: AudioNode, time: number, dur: number, vol: number): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6800, time);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    src.connect(hp).connect(g).connect(dest);
    src.onended = () => {
      src.disconnect();
      hp.disconnect();
      g.disconnect();
    };
    src.start(time);
    src.stop(time + dur + 0.01);
  }

  private triggerCrash(ctx: AudioContext, dest: AudioNode, time: number, vol: number): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(4200, time);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.55);
    src.connect(hp).connect(g).connect(dest);
    src.onended = () => {
      src.disconnect();
      hp.disconnect();
      g.disconnect();
    };
    src.start(time);
    src.stop(time + 0.58);
  }

  private triggerRockBass(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    freq: number,
    dur: number,
    vol: number
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, time);
    lp.frequency.exponentialRampToValueAtTime(220, time + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(lp).connect(g).connect(dest);
    osc.onended = () => {
      osc.disconnect();
      lp.disconnect();
      g.disconnect();
    };
    osc.start(time);
    osc.stop(time + dur + 0.01);
  }

  private triggerPowerChord(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    rootFreq: number,
    dur: number,
    cutoff: number,
    vol: number
  ): void {
    const shaper = ctx.createWaveShaper();
    shaper.curve = this.getDistortionCurve(20) as Float32Array<ArrayBuffer>;
    const cab = ctx.createBiquadFilter();
    cab.type = 'lowpass';
    cab.frequency.setValueAtTime(cutoff, time);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    shaper.connect(cab).connect(g).connect(dest);

    let ended = 0;
    // 强力五度和弦：Root + 5th + Octave
    [1, 1.498, 2].forEach((mult, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(rootFreq * mult, time);
      osc.detune.setValueAtTime(i === 1 ? -5 : i === 2 ? 5 : 0, time);
      osc.connect(shaper);
      osc.onended = () => {
        osc.disconnect();
        ended++;
        if (ended === 3) {
          shaper.disconnect();
          cab.disconnect();
          g.disconnect();
        }
      };
      osc.start(time);
      osc.stop(time + dur + 0.02);
    });
  }

  private triggerLeadGuitar(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    freq: number,
    dur: number,
    bendUp: boolean,
    vol: number
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    if (bendUp) {
      osc.frequency.setValueAtTime(freq * 0.94, time);
      osc.frequency.exponentialRampToValueAtTime(freq, time + 0.06);
    } else {
      osc.frequency.setValueAtTime(freq, time);
    }

    const shaper = ctx.createWaveShaper();
    shaper.curve = this.getDistortionCurve(14) as Float32Array<ArrayBuffer>;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, time);
    bp.Q.setValueAtTime(0.9, time);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(shaper).connect(bp).connect(g).connect(dest);
    osc.onended = () => {
      osc.disconnect();
      shaper.disconnect();
      bp.disconnect();
      g.disconnect();
    };
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private stopProceduralBgm(): void {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private stopBgm(): void {
    this.stopProceduralBgm();
    this.stopRadioDecks();
  }

  private startWeatherAmbience(weather: WeatherAudioKind): void {
    this.stopWeatherAmbience();
    if (weather === 'sunny') return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const bus = this.getAmbienceBus(ctx);
      const pink = this.getPinkNoiseBuffer(ctx);
      const now = ctx.currentTime;

      if (weather === 'rain') {
        // 1. 粉噪雨幕主体（320Hz - 3.1kHz 温润带通，去除白噪刺耳高频）
        const bodySrc = ctx.createBufferSource();
        bodySrc.buffer = pink;
        bodySrc.loop = true;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(320, now);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(3100, now);
        const bodyGain = ctx.createGain();
        bodyGain.gain.setValueAtTime(0.042, now);
        bodySrc.connect(hp).connect(lp).connect(bodyGain).connect(bus);
        bodySrc.start(now);

        // 2. 顶棚/草皮低频雨势呼吸层（420Hz 低通 + 0.14Hz 慢速 LFO 阵雨起伏）
        const rumbleSrc = ctx.createBufferSource();
        rumbleSrc.buffer = pink;
        rumbleSrc.loop = true;
        rumbleSrc.loopStart = 1.2;
        const rumbleLp = ctx.createBiquadFilter();
        rumbleLp.type = 'lowpass';
        rumbleLp.frequency.setValueAtTime(420, now);
        const rumbleGain = ctx.createGain();
        rumbleGain.gain.setValueAtTime(0.028, now);

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.setValueAtTime(0.14, now);
        lfoGain.gain.setValueAtTime(0.008, now);
        lfo.connect(lfoGain).connect(rumbleGain.gain);
        lfo.start(now);
        this.weatherLfo = lfo;

        rumbleSrc.connect(rumbleLp).connect(rumbleGain).connect(bus);
        rumbleSrc.start(now);

        this.weatherSources.push(bodySrc, rumbleSrc);
        this.weatherNodes.push(hp, lp, bodyGain, rumbleLp, rumbleGain, lfoGain);

        // 3. 随机雨滴敲击微粒（轻量定时调度，避免高消耗连续振荡）
        this.rainDropTimer = setInterval(() => {
          if (this.muted) return;
          if (typeof document !== 'undefined' && document.hidden) return;
          const c = this.ctx;
          if (!c || c.state !== 'running') return;
          const count = Math.random() < 0.45 ? 2 : 1;
          for (let i = 0; i < count; i++) {
            try {
              const t = c.currentTime + Math.random() * 0.12;
              const dropSrc = c.createBufferSource();
              dropSrc.buffer = this.getNoiseBuffer(c);
              const bp = c.createBiquadFilter();
              bp.type = 'bandpass';
              bp.frequency.setValueAtTime(1600 + Math.random() * 1800, t);
              bp.Q.setValueAtTime(2.4, t);
              const dg = c.createGain();
              const peak = 0.011 + Math.random() * 0.008;
              dg.gain.setValueAtTime(0.0005, t);
              dg.gain.linearRampToValueAtTime(peak, t + 0.004);
              dg.gain.exponentialRampToValueAtTime(0.0005, t + 0.032);
              dropSrc.connect(bp).connect(dg).connect(this.getAmbienceBus(c));
              dropSrc.onended = () => {
                dropSrc.disconnect();
                bp.disconnect();
                dg.disconnect();
              };
              dropSrc.start(t, Math.random() * 1.1, 0.035);
            } catch {
              // ignore
            }
          }
        }, 170);
      } else if (weather === 'wind') {
        // 粉噪宽带风声（降低 Q 值消除笛鸣啸叫，温和阵风扫频）
        const src = ctx.createBufferSource();
        src.buffer = pink;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(360, now);
        filter.Q.setValueAtTime(1.5, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.028, now);

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.setValueAtTime(0.16, now);
        lfoGain.gain.setValueAtTime(150, now);
        lfo.connect(lfoGain).connect(filter.frequency);
        lfo.start(now);
        this.weatherLfo = lfo;

        src.connect(filter).connect(gain).connect(bus);
        src.start(now);
        this.weatherSources.push(src);
        this.weatherNodes.push(filter, gain, lfoGain);
      } else {
        // heat: 粉噪超低频闷热空气嗡鸣
        const src = ctx.createBufferSource();
        src.buffer = pink;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(220, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.018, now);
        src.connect(filter).connect(gain).connect(bus);
        src.start(now);
        this.weatherSources.push(src);
        this.weatherNodes.push(filter, gain);
      }
    } catch {
      // ignore
    }
  }

  private stopWeatherAmbience(): void {
    if (this.rainDropTimer) {
      clearInterval(this.rainDropTimer);
      this.rainDropTimer = null;
    }
    try {
      this.weatherLfo?.stop();
      this.weatherLfo?.disconnect();
    } catch {
      // ignore
    }
    this.weatherLfo = null;
    for (const src of this.weatherSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    this.weatherSources = [];
    for (const node of this.weatherNodes) {
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.weatherNodes = [];
  }

  public startCrowdAmbience(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.crowdSrc) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(340, ctx.currentTime);
      filter.Q.setValueAtTime(0.7, ctx.currentTime);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.016, ctx.currentTime);
      src.connect(filter).connect(gain).connect(this.getAmbienceBus(ctx));
      src.start();
      this.crowdSrc = src;
      this.crowdFilter = filter;
      this.crowdGain = gain;
    } catch {
      // ignore audio errors
    }
  }

  public pulseCrowd(intensity = 0.6, durationSec = 1.1): void {
    if (this.muted || !this.crowdGain || !this.crowdFilter) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const clamped = Math.max(0.1, Math.min(1.0, intensity));
    const targetGain = 0.016 + clamped * 0.048;
    const targetFreq = 340 + clamped * 620;
    try {
      const now = ctx.currentTime;
      this.crowdGain.gain.setTargetAtTime(targetGain, now, 0.08);
      this.crowdFilter.frequency.setTargetAtTime(targetFreq, now, 0.09);
      if (this.crowdDecayTimer) clearTimeout(this.crowdDecayTimer);
      this.crowdDecayTimer = setTimeout(() => {
        if (!this.crowdGain || !this.crowdFilter || !this.ctx) return;
        const t = this.ctx.currentTime;
        this.crowdGain.gain.setTargetAtTime(this.highTension ? 0.024 : 0.016, t, 0.45);
        this.crowdFilter.frequency.setTargetAtTime(this.highTension ? 460 : 340, t, 0.45);
      }, Math.round(durationSec * 1000));
    } catch {
      // ignore
    }
  }

  public stopCrowdAmbience(): void {
    if (this.crowdDecayTimer) {
      clearTimeout(this.crowdDecayTimer);
      this.crowdDecayTimer = null;
    }
    try {
      this.crowdSrc?.stop();
      this.crowdSrc?.disconnect();
      this.crowdFilter?.disconnect();
      this.crowdGain?.disconnect();
    } catch {
      // ignore
    }
    this.crowdSrc = null;
    this.crowdFilter = null;
    this.crowdGain = null;
  }

  public playRewardChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.055;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.06, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain).connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = ctx.sampleRate * 1.5;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  /** 4 秒无缝循环粉红噪声（Paul Kellet 7 阶滤波 + 首尾 40ms 交叉淡化，用于自然雨声/风声） */
  private getPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.pinkNoiseBuffer && this.pinkNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.pinkNoiseBuffer;
    }
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      data[i] = Math.max(-1, Math.min(1, pink));
    }
    const fadeLen = Math.min(Math.floor(ctx.sampleRate * 0.04), Math.floor(len / 8));
    for (let i = 0; i < fadeLen; i++) {
      const t = i / fadeLen;
      const head = data[i];
      const tail = data[len - fadeLen + i];
      data[i] = head * t + tail * (1 - t);
    }
    this.pinkNoiseBuffer = buf;
    return buf;
  }

  public playClick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.045);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain).connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.055);
  }

  private playSingleWhistle(ctx: AudioContext, startTime: number, duration: number): void {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(2680, startTime);
    osc2.frequency.setValueAtTime(2765, startTime);

    lfo.frequency.setValueAtTime(36, startTime);
    lfoGain.gain.setValueAtTime(75, startTime);
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);
    lfoGain.connect(osc2.frequency);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(0.075, startTime + 0.02);
    gain.gain.setValueAtTime(0.075, startTime + duration - 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.getSfxBus(ctx));

    osc1.start(startTime);
    osc2.start(startTime);
    lfo.start(startTime);
    osc1.stop(startTime + duration + 0.01);
    osc2.stop(startTime + duration + 0.01);
    lfo.stop(startTime + duration + 0.01);
  }

  public playWhistle(kind: 'kickoff' | 'halftime' | 'fulltime' | 'foul'): void {
    const extKey: ExternalSfxId = kind === 'foul' ? 'sfx_whistle_short' : 'sfx_whistle_long';
    if (this.playExternalSfx(extKey, kind === 'fulltime' ? 0.9 : 0.75)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (kind === 'kickoff' || kind === 'foul') {
      this.playSingleWhistle(ctx, now, kind === 'foul' ? 0.16 : 0.24);
    } else if (kind === 'halftime') {
      this.playSingleWhistle(ctx, now, 0.16);
      this.playSingleWhistle(ctx, now + 0.24, 0.32);
    } else {
      this.playSingleWhistle(ctx, now, 0.14);
      this.playSingleWhistle(ctx, now + 0.20, 0.14);
      this.playSingleWhistle(ctx, now + 0.40, 0.42);
    }
  }

  public playShot(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain).connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playSave(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(filter).connect(gain).connect(this.getSfxBus(ctx));
    src.start(now);
    src.stop(now + 0.1);
  }

  public playCard(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(840, now);
    osc.frequency.setValueAtTime(620, now + 0.08);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain).connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playGoalCheer(): void {
    this.playExternalSfx('sfx_goal_roar', 0.85);
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. 球场欢呼声浪（带通滤波噪声包络）
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(650, now);
    filter.frequency.linearRampToValueAtTime(1150, now + 0.35);
    filter.Q.setValueAtTime(0.9, now);

    const crowdGain = ctx.createGain();
    crowdGain.gain.setValueAtTime(0.001, now);
    crowdGain.gain.linearRampToValueAtTime(0.14, now + 0.18);
    crowdGain.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
    src.connect(filter).connect(crowdGain).connect(this.getSfxBus(ctx));
    src.start(now);
    src.stop(now + 1.4);

    // 2. 进球提示音大三和弦
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t = now + idx * 0.06;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.07, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(g).connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playSub(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 587.33].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.055;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.055, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain).connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  public playCommandCard(corrupted = false, comboCount = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pitchMul = comboCount > 0 ? Math.pow(2, (Math.min(5, comboCount) * 2) / 12) : 1;
    const baseNotes = corrupted ? [392, 466.16, 311.13] : [440, 554.37, 659.25];
    const notes = comboCount >= 2 && !corrupted ? [...baseNotes, 880] : baseNotes;
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.038;
      osc.type = corrupted ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq * pitchMul, t);
      const peakGain = (corrupted ? 0.045 : 0.06) * (comboCount > 0 ? Math.min(1.35, 1 + comboCount * 0.08) : 1);
      gain.gain.setValueAtTime(peakGain, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18 + (comboCount >= 2 ? 0.04 : 0));
      osc.connect(gain).connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playCraftSuccess(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.045;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.055, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain).connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playBreakthrough(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 739.99, 880, 1174.66].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.04;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.065, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain).connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playWarning(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [240, 185].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.08;
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.04, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(gain).connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  public playFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const seq = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    seq.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.08;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.07, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain).connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  public playChronicleChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.085;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.065, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
      osc.connect(gain).connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }

  public playPackRip(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(600, now);
    filter.frequency.exponentialRampToValueAtTime(2800, now + 0.28);
    filter.Q.setValueAtTime(1.4, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    src.connect(filter).connect(gain).connect(this.getSfxBus(ctx));
    src.start(now);
    src.stop(now + 0.36);

    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.26);
    oGain.gain.setValueAtTime(0.05, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(oGain).connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playCardFlip(rarity: 'common' | 'rare' | 'epic' = 'common'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs =
      rarity === 'epic'
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : rarity === 'rare'
        ? [440, 554.37, 659.25, 880]
        : [392, 523.25];
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.035;
      osc.type = rarity === 'epic' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(rarity === 'epic' ? 0.065 : 0.05, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (rarity === 'epic' ? 0.36 : 0.18));
      osc.connect(gain).connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  /** 八卦星盘双环旋转：石盘/黄铜齿轮摩擦 + 棘轮卡位声 + 奇点对齐星辉共鸣 */
  public playAstrolabeRotate(ring: 'outer' | 'inner' = 'outer'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const isOuter = ring === 'outer';

    // 1. 齿轮石盘滑动摩擦（带通噪声扫频）
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isOuter ? 240 : 420, now);
    bp.frequency.exponentialRampToValueAtTime(isOuter ? 620 : 980, now + 0.16);
    bp.Q.setValueAtTime(2.6, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(isOuter ? 0.11 : 0.09, now + 0.04);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    noise.connect(bp).connect(nGain).connect(this.getSfxBus(ctx));
    noise.start(now);
    noise.stop(now + 0.24);

    // 2. 齿轮棘轮分段咔哒声（3 连微棘齿 + 最终落锁重击）
    const ticks = [0.03, 0.09, 0.16];
    ticks.forEach((dt, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t = now + dt;
      osc.type = idx === 2 ? 'triangle' : 'square';
      const baseF = isOuter ? 160 + idx * 45 : 240 + idx * 65;
      osc.frequency.setValueAtTime(baseF, t);
      osc.frequency.exponentialRampToValueAtTime(58, t + (idx === 2 ? 0.09 : 0.04));
      g.gain.setValueAtTime(idx === 2 ? 0.095 : 0.035, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (idx === 2 ? 0.11 : 0.045));
      osc.connect(g).connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.12);
    });

    // 3. 奇点对齐星辉泛音（卡位瞬间响起）
    const chord = isOuter ? [523.25, 783.99, 1046.5] : [587.33, 880.0, 1174.66];
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t = now + 0.17 + i * 0.025;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.042, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(g).connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  /** 八卦星盘落锁共鸣（厚重低频钟鸣 + 金色和弦） */
  public playAstrolabeLock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bass = ctx.createOscillator();
    const bGain = ctx.createGain();
    bass.type = 'triangle';
    bass.frequency.setValueAtTime(130.81, now);
    bass.frequency.exponentialRampToValueAtTime(65.41, now + 0.45);
    bGain.gain.setValueAtTime(0.14, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    bass.connect(bGain).connect(this.getSfxBus(ctx));
    bass.start(now);
    bass.stop(now + 0.58);

    [392.0, 523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t = now + 0.04 + i * 0.04;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.055, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
      osc.connect(g).connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }

  /** 比赛微音效：抢断/拦截的草皮碰撞声（带冷却防刷屏） */
  public playTackle(): void {
    const nowMs = Date.now();
    if (nowMs - this.lastTackleAt < 450) return;
    this.lastTackleAt = nowMs;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(560, now);
    bp.Q.setValueAtTime(1.1, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    src.connect(bp).connect(g).connect(this.getSfxBus(ctx));
    src.start(now);
    src.stop(now + 0.095);

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.06);
    og.gain.setValueAtTime(0.07, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(og).connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.07);
  }

  /** 更衣室黑板：磁铁棋子吸附/翻牌清脆咔哒声 */
  public playMagnetSnap(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.038);
    g.gain.setValueAtTime(0.095, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g).connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.06);

    const ring = ctx.createOscillator();
    const rg = ctx.createGain();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(1920, now + 0.008);
    rg.gain.setValueAtTime(0.032, now + 0.008);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    ring.connect(rg).connect(this.getSfxBus(ctx));
    ring.start(now + 0.008);
    ring.stop(now + 0.095);
  }

  /** 更衣室黑板：粉笔划出对位箭头的干爽摩擦声 */
  public playChalkStroke(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2100, now);
    bp.frequency.exponentialRampToValueAtTime(3600, now + 0.14);
    bp.Q.setValueAtTime(2.8, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.068, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(bp).connect(g).connect(this.getSfxBus(ctx));
    src.start(now);
    src.stop(now + 0.17);

    const pop = ctx.createOscillator();
    const pg = ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(520, now + 0.11);
    pop.frequency.exponentialRampToValueAtTime(780, now + 0.16);
    pg.gain.setValueAtTime(0.045, now + 0.11);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    pop.connect(pg).connect(this.getSfxBus(ctx));
    pop.start(now + 0.11);
    pop.stop(now + 0.20);
  }
}

export const SoundEngine = new SoundEngineImpl();
