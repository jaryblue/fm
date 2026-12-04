/**
 * @fm-league/game-ui 主应用控制器
 * 统一调度全页面路由、启动加载动画、广播级斜切转场、屏幕震动、粒子系统、快捷键与双端资源加载
 */

import { ACHIEVEMENTS } from '../../core/src/Achievements';
import { detectSystemLocale, getLocale, isCJKLocale, setLocale, t, UserLocale } from '../../core/src/i18n';
import { LeagueManager, NewSeasonOptions } from '../../core/src/LeagueManager';
import { ArtAssetId, AssetLoader } from './AssetLoader';
import { drawBackdrop, drawRoundRect, drawText, HitRegistry, NavRailTab, ParticleSystem } from './CanvasKit';
import { CloudConflictInfo, CloudSaveService, formatSaveTimestamp, normalizeCloudCode, stampSaveRaw } from './CloudSaveService';
import { ConfirmModal } from './ConfirmModal';
import { BootIntro, RouteTransition, ScreenShake, StadiumFlyover } from './Motion';
import { PlatformAdapter } from './Platform';
import { PlayerModal } from './PlayerModal';
import { RadioOverlay } from './RadioOverlay';
import { getOtaStatus, getRunningVersion, restartAppForUpdate, subscribeOtaReady } from './RuntimeInfo';
import { SaveSlotModal } from './SaveSlotModal';
import { PortalLayoutMode, QualityMode, SettingsModal } from './SettingsModal';
import { AudioMode, RadioPersistConfig, SoundEngine } from './SoundEngine';
import { StoryModal } from './StoryModal';
import { TextInputModal } from './TextInputModal';
import { IS_MOBILE, THEME } from './Theme';
import { TutorialAnchors, TutorialOverlay } from './TutorialOverlay';
import { ClubRosterScreen } from './screens/ClubRosterScreen';
import { DraftScreen } from './screens/DraftScreen';
import { LeagueScreen } from './screens/LeagueScreen';
import { MatchDayScreen } from './screens/MatchDayScreen';
import { MetaScreen } from './screens/MetaScreen';
import { PortalScreen } from './screens/PortalScreen';
import { PostMatchReDraftScreen } from './screens/PostMatchReDraftScreen';
import { PrologueScreen } from './screens/PrologueScreen';
import { SeasonEndScreen } from './screens/SeasonEndScreen';
import { TacticsScreen } from './screens/TacticsScreen';
import { TitleScreen } from './screens/TitleScreen';
import { TrophyRoomScreen } from './screens/TrophyRoomScreen';

export type ActiveRoute =
  | 'title'
  | 'prologue'
  | 'meta'
  | 'roster'
  | 'hof'
  | 'cards'
  | 'draft'
  | 'portal'
  | 'league'
  | 'tactics'
  | 'match'
  | 'post_match'
  | 'season_end';

export const SAVE_KEY = 'fm_league_save_v1';

export class GameApp {
  private league: LeagueManager;
  private platform: PlatformAdapter;
  private hits = new HitRegistry();
  private route: ActiveRoute = 'title';
  private metaReturnRoute: ActiveRoute = 'title';
  private rosterReturnRoute: ActiveRoute = 'title';
  private routeCooldownMs = 0;
  private elapsedTime = 0;
  private grantCaptainHeirloomOnNextSeason = false;
  private prologueMatchMode = false;
  private prologueResumeFromMatch = false;
  private playerModal = new PlayerModal();
  private confirmModal = new ConfirmModal();
  private storyModal = new StoryModal();
  private textInputModal = new TextInputModal();
  private settingsModal = new SettingsModal();
  private radioOverlay = new RadioOverlay();
  private portalLayout: PortalLayoutMode = 'stadium';
  private qualityMode: QualityMode = IS_MOBILE ? 'eco' : 'hd';
  private userLocale: UserLocale = 'zh-CN';
  private aiDifficultyPct = 100;
  private saveSlotModal = new SaveSlotModal();
  private cloudSave: CloudSaveService;
  private lastCloudResumeCheckMs = 0;
  private otaPromptShown = false;
  private otaToastShown = false;
  private pendingOtaVersion: string | null = null;
  private otaCheckTimers: number[] = [];
  private tutorialOverlay = new TutorialOverlay();

  private knownAchievements = new Set<string>();
  private toast: { text: string; color: string; timer: number } | null = null;
  private particles = new ParticleSystem();
  private shake = new ScreenShake();
  private transition = new RouteTransition();
  private stadiumFlyover = new StadiumFlyover();
  private bootIntro: BootIntro;

  private titleScreen = new TitleScreen();
  private prologueScreen = new PrologueScreen();
  private clubRosterScreen = new ClubRosterScreen();
  private metaScreen = new MetaScreen();
  private trophyRoomScreen = new TrophyRoomScreen();
  private draftScreen = new DraftScreen();
  private portalScreen = new PortalScreen();
  private leagueScreen = new LeagueScreen();
  private tacticsScreen = new TacticsScreen();
  private matchScreen = new MatchDayScreen();
  private postMatchScreen = new PostMatchReDraftScreen();
  private seasonEndScreen = new SeasonEndScreen();

  constructor(platform: PlatformAdapter) {
    this.platform = platform;
    this.cloudSave = new CloudSaveService(platform);
    void this.initRemoteAssetFallback().finally(() => {
      AssetLoader.preloadAll();
      SoundEngine.preloadRadioTracks();
    });
    this.loadPersistedSettings();
    const saved = this.platform.loadSave(SAVE_KEY);
    if (saved) {
      try {
        this.league = LeagueManager.deserialize(saved);
      } catch {
        this.league = new LeagueManager();
      }
    } else {
      this.league = new LeagueManager();
    }
    this.league.setAiDifficultyPct(this.aiDifficultyPct);
    this.knownAchievements = new Set(this.league.getState().hallOfFame?.unlockedAchievements ?? []);
    this.route = 'title';
    this.bootIntro = new BootIntro(() => {
      this.titleScreen.resetEnterAnim();
    });
    this.scheduleOtaChecks();
    window.setTimeout(() => void this.syncCloudQuietly(), 1500);
  }

  /**
   * 最小包模式远程资源兜底：读取 ota-config.json 的 baseUrl（若存在），
   * 当本地未打入全量美术或电台音乐时，自动从远程按需/后台补全，不阻塞进入游戏
   */
  private async initRemoteAssetFallback(): Promise<void> {
    try {
      if (typeof fetch !== 'function') return;
      const resp = await fetch('ota-config.json');
      if (!resp.ok) return;
      const cfg = (await resp.json()) as { baseUrl?: string; assetBaseUrl?: string };
      const base = (cfg.assetBaseUrl || cfg.baseUrl || '').trim();
      if (base) {
        AssetLoader.setRemoteFallbackBase(base);
        SoundEngine.setRemoteFallbackBase(base);
      }
    } catch {
      // 无远程配置或离线时静默忽略
    }
  }

  /**
   * OTA 检查：同时支持桌面端主进程主动推送（fm:ota-ready）与兜底轮询，
   * 下载完成即提示；若玩家已在局内则先发轻量 Toast，返回标题页后弹出重启确认。
   */
  private scheduleOtaChecks(): void {
    subscribeOtaReady((status) => {
      if (status?.pendingVersion) {
        this.pendingOtaVersion = status.pendingVersion;
        this.tryPromptPendingOta();
      }
    });
    for (const delay of [1200, 5000, 15000, 30000]) {
      const t = window.setTimeout(() => void this.checkOtaOnce(), delay);
      this.otaCheckTimers.push(t);
    }
  }

  private tryPromptPendingOta(): void {
    if (!this.pendingOtaVersion || this.otaPromptShown) return;
    if (this.pendingOtaVersion === getRunningVersion()) {
      this.pendingOtaVersion = null;
      return;
    }
    if (this.route !== 'title') {
      if (!this.otaToastShown) {
        this.otaToastShown = true;
        this.showToast(t('app.ota_ready_toast', { ver: this.pendingOtaVersion }), THEME.LIME);
      }
      return;
    }
    if (this.confirmModal.isOpen()) return;
    this.otaPromptShown = true;
    for (const timer of this.otaCheckTimers) window.clearTimeout(timer);
    this.otaCheckTimers = [];
    this.confirmModal.open(
      t('app.ota_title'),
      t('app.ota_msg', { ver: this.pendingOtaVersion }),
      () => {
        this.save();
        restartAppForUpdate();
      },
      t('app.ota_btn'),
      'primary'
    );
  }

  private async checkOtaOnce(): Promise<void> {
    if (this.otaPromptShown) return;
    if (this.pendingOtaVersion) {
      this.tryPromptPendingOta();
      return;
    }
    const status = await getOtaStatus();
    if (!status?.pendingVersion || this.otaPromptShown) return;
    this.pendingOtaVersion = status.pendingVersion;
    this.tryPromptPendingOta();
  }

  private loadPersistedSettings(): void {
    let resolvedLocale: UserLocale = detectSystemLocale();
    const raw = this.platform.loadSettings?.();
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as {
          audioMode?: AudioMode;
          bgmVolume?: number;
          sfxVolume?: number;
          portalLayout?: PortalLayoutMode;
          qualityMode?: QualityMode;
          locale?: UserLocale;
          aiDifficultyPct?: number;
          radio?: RadioPersistConfig;
        };
        if (parsed.radio) SoundEngine.applyRadioPersistConfig(parsed.radio);
        if (typeof parsed.bgmVolume === 'number') SoundEngine.setBgmVolume(parsed.bgmVolume);
        if (typeof parsed.sfxVolume === 'number') SoundEngine.setSfxVolume(parsed.sfxVolume);
        if (parsed.audioMode === 'all' || parsed.audioMode === 'sfx_only' || parsed.audioMode === 'muted') {
          SoundEngine.setAudioMode(parsed.audioMode);
        }
        if (parsed.portalLayout === 'stadium' || parsed.portalLayout === 'classic') {
          this.portalLayout = parsed.portalLayout;
        }
        if (parsed.qualityMode === 'eco' || parsed.qualityMode === 'hd' || parsed.qualityMode === 'ultra') {
          this.qualityMode = parsed.qualityMode;
        }
        if (typeof parsed.aiDifficultyPct === 'number') {
          this.aiDifficultyPct = Math.max(100, Math.min(150, Math.round(parsed.aiDifficultyPct / 5) * 5));
        }
        if (parsed.locale === 'zh-CN' || parsed.locale === 'en') {
          resolvedLocale = parsed.locale;
        }
      } catch {
        // ignore invalid settings
      }
    }
    this.userLocale = resolvedLocale;
    setLocale(resolvedLocale);
    // 开发期支持 ?lang=pseudo / ?lang=en / ?lang=zh-CN 快速覆写
    try {
      if (typeof window !== 'undefined' && window.location?.search) {
        const qLang = new URLSearchParams(window.location.search).get('lang');
        if (qLang === 'pseudo' || qLang === 'en' || qLang === 'zh-CN') {
          setLocale(qLang);
          if (qLang === 'en' || qLang === 'zh-CN') this.userLocale = qLang;
        }
      }
    } catch {
      // ignore
    }
    this.platform.setQualityMode?.(this.qualityMode);
  }

  private applyUserLocale(next: UserLocale): void {
    this.userLocale = next;
    setLocale(next);
    this.persistSettings();
    const langLabel = next === 'zh-CN' ? t('settings.lang_zh') : t('settings.lang_en');
    this.showToast(t('settings.toast_lang_switched', { lang: langLabel }), THEME.GOLD_LIGHT);
  }

  private persistSettings(): void {
    this.platform.saveSettings?.(
      JSON.stringify({
        audioMode: SoundEngine.audioMode,
        bgmVolume: SoundEngine.getBgmVolume(),
        sfxVolume: SoundEngine.getSfxVolume(),
        portalLayout: this.portalLayout,
        qualityMode: this.qualityMode,
        locale: this.userLocale,
        aiDifficultyPct: this.aiDifficultyPct,
        radio: SoundEngine.getRadioPersistConfig(),
      })
    );
  }

  private reloadFromActiveSlot(): void {
    const saved = this.platform.loadSave(SAVE_KEY);
    if (saved) {
      try {
        this.league = LeagueManager.deserialize(saved);
      } catch {
        this.league = new LeagueManager();
      }
    } else {
      this.league = new LeagueManager();
    }
    this.league.setAiDifficultyPct(this.aiDifficultyPct);
    this.knownAchievements = new Set(this.league.getState().hallOfFame?.unlockedAchievements ?? []);
    this.grantCaptainHeirloomOnNextSeason = false;
    this.titleScreen.resetEnterAnim();
  }

  public showToast(text: string, color: string = THEME.GOLD_LIGHT): void {
    this.toast = { text, color, timer: 2.2 };
  }

  private setRoute(next: ActiveRoute, transitionLabel = ''): void {
    if (this.route !== next) {
      SoundEngine.stopVoice();
      this.transition.trigger(() => {
        this.route = next;
        if (next === 'title') {
          this.titleScreen.resetEnterAnim();
          SoundEngine.setScene('title');
          window.setTimeout(() => void this.checkOtaOnce(), 350);
        } else if (next === 'prologue') {
          if (this.prologueResumeFromMatch) {
            this.prologueResumeFromMatch = false;
            this.prologueScreen.resumeAfterAct2Match();
          } else {
            this.prologueScreen.reset();
          }
          SoundEngine.setScene('prologue');
        } else if (next === 'season_end') {
          this.seasonEndScreen.resetIntro();
          SoundEngine.setScene('celebration');
        } else if (next === 'tactics') {
          this.tacticsScreen.resetEnterAnim();
          SoundEngine.setScene('portal');
        } else if (next === 'league') {
          this.leagueScreen.resetEnterAnim();
          SoundEngine.setScene('portal');
        } else if (next === 'meta') {
          this.metaScreen.resetEnterAnim();
          SoundEngine.setScene('portal');
        } else if (next !== 'match') {
          SoundEngine.setScene('portal');
        }
      }, transitionLabel);
    }
  }

  private checkNewAchievements(): void {
    const unlocked = this.league.getState().hallOfFame?.unlockedAchievements ?? [];
    for (const id of unlocked) {
      if (!this.knownAchievements.has(id)) {
        this.knownAchievements.add(id);
        const def = ACHIEVEMENTS.find(a => a.id === id);
        if (def) {
          this.showToast(t('app.ach_unlocked_toast', { title: def.title, pts: def.metaReward }), THEME.GOLD_LIGHT);
          this.particles.burst(640, 120, THEME.GOLD_LIGHT, 22);
        }
      }
    }
  }

  private navigateFromRail(tab: NavRailTab, opts?: { tier?: number }): void {
    const isSeasonTab = this.route === 'portal' || this.route === 'league' || this.route === 'tactics' || this.route === 'cards' || this.route === 'roster';
    if (tab === 'title') {
      this.portalScreen.setInfraMode(false);
      this.setRoute('title');
    } else if (tab === 'infra') {
      this.portalScreen.setInfraMode(true);
      this.setRoute('portal', t('app.route.infra'));
    } else if (tab === 'portal') {
      this.portalScreen.setInfraMode(false);
      this.setRoute('portal');
    } else if (tab === 'cards') {
      this.tacticsScreen.setMainTab('loadout');
      this.setRoute('tactics', t('app.route.tactics'));
    } else if (tab === 'meta') {
      this.metaReturnRoute = isSeasonTab ? this.route : 'portal';
      this.setRoute('meta');
    } else if (tab === 'hof') {
      this.metaReturnRoute = isSeasonTab ? this.route : 'portal';
      this.setRoute('hof', t('app.route.hof'));
    } else if (tab === 'transfer_hub') {
      const tutNow = this.league.getTutorialProgress();
      if (this.route === 'portal' && !tutNow.portal_summer_channels) {
        this.league.markTutorialStep('portal_summer_channels');
      }
      if (this.route !== 'roster') {
        this.clubRosterScreen.openOverview(true);
      }
      this.rosterReturnRoute = this.route === 'roster' ? this.rosterReturnRoute : (isSeasonTab ? this.route : 'portal');
      if (this.route !== 'roster') {
        this.setRoute('roster', t('app.route.transfer'));
      }
    } else {
      if (tab === 'tactics') {
        this.tacticsScreen.setMainTab('pitch');
      } else if (tab === 'league' && opts?.tier) {
        this.leagueScreen.setSelectedTier(opts.tier);
      }
      this.setRoute(tab);
    }
  }

  private syncRouteFromPhase(): void {
    const st = this.league.getState();
    const phase = st.phase;
    if (phase === 'INIT_DRAFT') this.setRoute('draft', t('app.route.draft'));
    else if (phase === 'SUMMER_WINDOW') {
      this.setRoute('portal', t('app.route.summer'));
    } else if (phase === 'WINTER_WINDOW') {
      this.clubRosterScreen.openOverview(true);
      this.rosterReturnRoute = 'portal';
      this.setRoute('roster', t('app.route.winter'));
    } else if (st.pendingPostMatchReward && !st.pendingPostMatchReward.completed) {
      this.setRoute('post_match', t('app.route.post_match'));
    } else if (phase === 'RE_DRAFT') {
      // 兼容旧版存档：RE_DRAFT 已融合进赛后三选一，自动收尾并回到门户
      this.league.finishReDraft();
      this.setRoute('portal', t('app.route.portal'));
    } else if (phase === 'SEASON_END') this.setRoute('season_end', 'SEASON FINALE');
    else this.setRoute('portal', t('app.route.portal'));
  }

  private getLocalSlotRaw(slotId: string): string | null {
    const slots = this.platform.listSaveSlots?.();
    if (slots) {
      return slots.find(s => s.slotId === slotId)?.raw ?? null;
    }
    return slotId === 'slot_1' ? this.platform.loadSave(SAVE_KEY) : null;
  }

  private applyCloudSlotRaw(slotId: string, raw: string): void {
    const prevActive = this.platform.getActiveSlotId?.() ?? 'slot_1';
    this.platform.setActiveSlotId?.(slotId);
    this.platform.writeSave(SAVE_KEY, raw);
    this.platform.setActiveSlotId?.(prevActive);
    if (slotId === prevActive) {
      this.reloadFromActiveSlot();
    }
  }

  private handleCloudConflict(conflict: CloudConflictInfo): void {
    if (this.confirmModal.isOpen()) return;
    const slotNum = conflict.slotId.replace('slot_', '');
    const cloudTime = formatSaveTimestamp(conflict.cloudSavedAt ?? conflict.serverMeta.updatedAt);
    const localTime = formatSaveTimestamp(conflict.localSavedAt);
    this.confirmModal.open(
      t('app.cloud.conflict_title', { slot: slotNum }),
      t('app.cloud.conflict_msg', {
        cloudSum: conflict.serverMeta.summary || t('app.cloud.unknown'),
        cloudTime,
        localSum: conflict.localSummary,
        localTime,
      }),
      () => {
        if (conflict.serverRaw) {
          this.cloudSave.adoptSlotMeta(conflict.slotId, conflict.serverMeta.revision, conflict.serverRaw);
          this.applyCloudSlotRaw(conflict.slotId, conflict.serverRaw);
          this.showToast(t('app.cloud.updated_slot', { slot: slotNum }), THEME.LIME);
          return;
        }
        const code = this.cloudSave.getCloudCode();
        if (!code) return;
        void this.cloudSave.pullSlot(code, conflict.slotId).then(dl => {
          if (dl.ok && dl.raw) {
            this.applyCloudSlotRaw(conflict.slotId, dl.raw);
            this.showToast(t('app.cloud.updated_slot', { slot: slotNum }), THEME.LIME);
          }
        });
      },
      t('app.cloud.use_cloud'),
      'primary'
    );
  }

  public onBackgroundPause(): void {
    if (this.route === 'match') {
      this.matchScreen.pauseForBackground();
    }
  }

  public onForegroundResume(): void {
    const now = Date.now();
    if (now - this.lastCloudResumeCheckMs < 30_000) return;
    this.lastCloudResumeCheckMs = now;
    void this.syncCloudQuietly();
  }

  private async syncCloudQuietly(): Promise<void> {
    const res = await this.cloudSave.syncAllSlots(
      slotId => this.getLocalSlotRaw(slotId),
      (slotId, raw) => this.applyCloudSlotRaw(slotId, raw),
      conflict => this.handleCloudConflict(conflict)
    );
    if (res.pulled > 0 && this.route === 'title') {
      this.showToast(t('app.cloud.auto_pulled', { n: res.pulled }), '#38BDF8');
    }
  }

  private async handleSyncCloudNow(): Promise<void> {
    this.showToast(t('app.cloud.syncing'), '#38BDF8');
    const res = await this.cloudSave.syncAllSlots(
      slotId => this.getLocalSlotRaw(slotId),
      (slotId, raw) => this.applyCloudSlotRaw(slotId, raw),
      conflict => this.handleCloudConflict(conflict)
    );
    if (res.error) {
      this.showToast(res.error, '#FBBF24');
      return;
    }
    const code = this.cloudSave.getCloudCode();
    if (res.pulled > 0 || res.pushed > 0) {
      this.showToast(t('app.cloud.sync_done', { pulled: res.pulled, pushed: res.pushed }), THEME.LIME);
    } else {
      this.showToast(t('app.cloud.up_to_date', { code: code ?? '' }), THEME.LIME);
    }
  }

  private handleCopyCloudCode(): void {
    const code = this.cloudSave.getCloudCode();
    if (!code) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).then(
        () => this.showToast(t('app.cloud.copied', { code }), THEME.LIME),
        () => this.showToast(t('app.cloud.your_code', { code }), THEME.GOLD_LIGHT)
      );
    } else {
      this.showToast(t('app.cloud.your_code', { code }), THEME.GOLD_LIGHT);
    }
  }

  private handleEnterCloudCode(): void {
    this.saveSlotModal.close();
    this.textInputModal.open(
      t('app.cloud.bind_prompt'),
      '',
      rawInput => {
        const norm = normalizeCloudCode(rawInput);
        if (!norm) {
          this.showToast(t('app.cloud.invalid_code'), THEME.RED_LIGHT);
          return;
        }
        void this.cloudSave.fetchMeta(norm).then(metaRes => {
          if (!metaRes.ok || !metaRes.code || !metaRes.slots) {
            this.showToast(metaRes.error || t('app.cloud.not_found'), THEME.RED_LIGHT);
            return;
          }
          const lines = ['slot_1', 'slot_2', 'slot_3']
            .map((id, idx) => {
              const m = metaRes.slots?.[id];
              return m ? t('app.cloud.slot_has', { n: idx + 1, sum: m.summary || t('app.cloud.slot_has_fb') }) : t('app.cloud.slot_empty', { n: idx + 1 });
            })
            .join('\n');
          this.confirmModal.open(
            t('app.cloud.bind_title', { code: metaRes.code }),
            t('app.cloud.bind_msg', { lines }),
            () => {
              void this.cloudSave
                .bindAndPullCode(metaRes.code!, (slotId, raw) => this.applyCloudSlotRaw(slotId, raw))
                .then(res => {
                  if (res.ok) {
                    this.showToast(t('app.cloud.bind_ok', { code: res.code ?? '', n: res.pulledCount ?? 0 }), THEME.LIME);
                  } else {
                    this.showToast(res.error || t('app.cloud.pull_fail'), THEME.RED_LIGHT);
                  }
                });
            },
            t('app.cloud.bind_btn'),
            'gold'
          );
        });
      },
      {
        maxLen: 24,
        platform: this.platform,
        hideRandomBtn: true,
        showPasteBtn: true,
        mode: 'code',
        placeholder: t('app.cloud.placeholder'),
      }
    );
  }

  private save(): void {
    this.checkNewAchievements();
    const serialized = stampSaveRaw(this.league.serialize(), this.cloudSave.getDeviceKey());
    this.platform.writeSave(SAVE_KEY, serialized);
    const activeSlot = this.platform.getActiveSlotId?.() ?? 'slot_1';
    this.cloudSave.schedulePush(
      activeSlot,
      serialized,
      conflict => this.handleCloudConflict(conflict),
      (slotId, raw) => this.applyCloudSlotRaw(slotId, raw)
    );
  }

  public onPointerMove(x: number, y: number): void {
    this.hits.hoverX = x;
    this.hits.hoverY = y;
    if (this.settingsModal.isOpen()) {
      this.settingsModal.onPointerMove(x, y, () => this.persistSettings());
      return;
    }
    if (this.route === 'meta') {
      this.metaScreen.onPointerMove(x, y);
    } else if (this.route === 'hof') {
      this.trophyRoomScreen.onPointerMove(x, y);
    } else if (this.route === 'tactics') {
      this.tacticsScreen.onPointerMove(x, y);
    } else if (this.route === 'league') {
      this.leagueScreen.onPointerMove(x, y);
    } else if (this.route === 'match') {
      this.matchScreen.onPointerMove(x, y);
    }
  }

  public onPointerDown(x: number, y: number): void {
    SoundEngine.unlock();
    this.hits.pointerDown = true;
    if (this.bootIntro.isBlocking()) {
      this.hits.hoverX = x;
      this.hits.hoverY = y;
      if (!this.hits.handleClick(x, y)) {
        this.bootIntro.skip();
      }
      return;
    }
    if (this.stadiumFlyover.isActive()) {
      this.stadiumFlyover.skip();
      return;
    }
    if (this.transition.isActive() || this.routeCooldownMs > 0) return;
    const prevRoute = this.route;
    this.hits.hoverX = x;
    this.hits.hoverY = y;
    const modalOpen = this.radioOverlay.isOpen() || this.settingsModal.isOpen() || this.saveSlotModal.isOpen() || this.textInputModal.isOpen() || this.confirmModal.isOpen() || this.playerModal.isOpen();
    if (this.route === 'meta' && !modalOpen) {
      this.metaScreen.onPointerDown(x, y);
    } else if (this.route === 'hof' && !modalOpen) {
      this.trophyRoomScreen.onDrawerPointerDown(x, y);
    } else if (this.route === 'tactics' && !modalOpen) {
      this.tacticsScreen.onPointerDown(x, y);
    } else if (this.route === 'league' && !modalOpen) {
      this.leagueScreen.onPointerDown(x, y);
    } else if (this.route === 'match' && !modalOpen) {
      this.matchScreen.onPointerDown(x, y);
    }
    const hitHandled = this.hits.handleClick(x, y);
    if (!hitHandled && this.route === 'hof' && !modalOpen) {
      this.trophyRoomScreen.onPointerDown(x, y);
    }
    if (this.route !== prevRoute) {
      this.routeCooldownMs = 150;
    }
  }

  public onPointerUp(x: number, y: number): void {
    this.hits.pointerDown = false;
    if (this.settingsModal.isOpen()) {
      this.settingsModal.onPointerUp();
    }
    if (this.route === 'meta') {
      this.metaScreen.onPointerUp();
    } else if (this.route === 'hof') {
      this.trophyRoomScreen.onPointerUp(x, y, () => this.save());
    } else if (this.route === 'tactics') {
      this.tacticsScreen.onPointerUp(x, y);
    } else if (this.route === 'league') {
      this.leagueScreen.onPointerUp();
    } else if (this.route === 'match') {
      this.matchScreen.onPointerUp(x, y);
    }
  }

  public onWheel(deltaY: number, x: number, y: number): boolean {
    if (this.radioOverlay.isOpen() || this.settingsModal.isOpen() || this.saveSlotModal.isOpen() || this.textInputModal.isOpen()) {
      return true;
    }
    if (this.route === 'meta') {
      return this.metaScreen.onWheel(deltaY, x, y);
    }
    if (this.route === 'league') {
      return this.leagueScreen.onWheel(deltaY);
    }
    if (this.route === 'tactics') {
      return this.tacticsScreen.onWheel(deltaY);
    }
    if (this.route === 'hof') {
      return this.trophyRoomScreen.onWheel(deltaY);
    }
    return false;
  }

  public onPinchZoom(factor: number, x: number, y: number): void {
    if (this.radioOverlay.isOpen() || this.settingsModal.isOpen() || this.saveSlotModal.isOpen() || this.textInputModal.isOpen()) {
      return;
    }
    if (this.route === 'meta') {
      this.metaScreen.onPinchZoom(factor, x, y);
    }
  }

  public onKeyDown(code: string, key?: string): void {
    if (this.bootIntro.isBlocking()) {
      if (code === 'Space' || code === 'Enter' || code === 'Escape') {
        this.bootIntro.skip();
      }
      return;
    }
    if (this.stadiumFlyover.isActive()) {
      if (code === 'Space' || code === 'Enter' || code === 'Escape') {
        this.stadiumFlyover.skip();
      }
      return;
    }
    if (this.textInputModal.isOpen()) {
      this.textInputModal.onKeyDown(code, key);
      return;
    }
    if (code === 'F11' && this.platform.toggleFullscreen) {
      this.platform.toggleFullscreen();
      return;
    }
    if (code === 'Escape') {
      if (this.confirmModal.isOpen()) {
        this.confirmModal.close();
        return;
      }
      if (this.radioOverlay.isOpen()) {
        this.radioOverlay.close();
        return;
      }
      if (this.settingsModal.isOpen()) {
        this.settingsModal.close();
        return;
      }
      if (this.saveSlotModal.isOpen()) {
        this.saveSlotModal.close();
        return;
      }
      if (this.playerModal.isOpen()) {
        this.playerModal.close();
        return;
      }
      if (this.route === 'title' && this.titleScreen.handleEscape()) {
        return;
      }
      if (this.route === 'portal' && this.portalScreen.handleEscape()) {
        return;
      }
      if (this.route === 'tactics' && this.tacticsScreen.handleEscape()) {
        return;
      }
      if (this.route === 'meta' && this.metaScreen.handleEscape()) {
        return;
      }
      if (this.route === 'hof' && this.trophyRoomScreen.handleEscape()) {
        return;
      }
      if (this.route === 'roster' && this.clubRosterScreen.handleEscape()) {
        return;
      }
      if (this.route === 'league' && this.leagueScreen.handleEscape()) {
        return;
      }
    }
    if (!this.confirmModal.isOpen() && this.route !== 'prologue') {
      if (code === 'KeyM') {
        SoundEngine.unlock();
        this.radioOverlay.toggle();
        return;
      }
      if (code === 'KeyR') {
        SoundEngine.unlock();
        if (SoundEngine.audioMode !== 'all') SoundEngine.setAudioMode('all');
        SoundEngine.cycleRadioStation();
        this.persistSettings();
        return;
      }
      if (code === 'BracketRight') {
        SoundEngine.unlock();
        if (SoundEngine.audioMode !== 'all') SoundEngine.setAudioMode('all');
        SoundEngine.nextTrack(false);
        this.persistSettings();
        return;
      }
      if (code === 'BracketLeft') {
        SoundEngine.unlock();
        if (SoundEngine.audioMode !== 'all') SoundEngine.setAudioMode('all');
        SoundEngine.prevTrack(false);
        this.persistSettings();
        return;
      }
    }
    if (this.radioOverlay.isOpen()) return;
    if (this.route === 'match') {
      this.matchScreen.onKeyDown(code);
    } else if (this.route === 'prologue') {
      this.prologueScreen.onKeyDown(code);
    }
  }

  public needsHighFps(): boolean {
    if (this.hits.pointerDown || !this.bootIntro.isDone() || this.transition.isActive() || this.stadiumFlyover.isActive() || this.toast !== null || this.textInputModal.isOpen() || this.radioOverlay.isAnimating()) {
      return true;
    }
    if (this.route === 'title' && this.titleScreen.isAnimating()) {
      return true;
    }
    if (this.route === 'meta' && this.metaScreen.isAnimating()) {
      return true;
    }
    if (this.route === 'hof' && this.trophyRoomScreen.isAnimating()) {
      return true;
    }
    if (this.route === 'tactics' && this.tacticsScreen.isAnimating()) {
      return true;
    }
    if (this.route === 'portal' && this.portalScreen.isAnimating()) {
      return true;
    }
    return this.route === 'match' || this.route === 'prologue' || this.route === 'league';
  }

  public update(dtSec: number): void {
    this.elapsedTime += dtSec;
    this.bootIntro.update(dtSec);
    this.textInputModal.update(dtSec);
    this.radioOverlay.update(dtSec);

    if (this.routeCooldownMs > 0) {
      this.routeCooldownMs = Math.max(0, this.routeCooldownMs - dtSec * 1000);
    }
    if (this.toast) {
      this.toast.timer -= dtSec;
      if (this.toast.timer <= 0) this.toast = null;
    }
    this.particles.update(dtSec);
    this.shake.update(dtSec);
    this.transition.update(dtSec);
    if (this.stadiumFlyover.isActive()) {
      this.stadiumFlyover.update(dtSec);
      return;
    }
    if (this.route === 'title') {
      this.titleScreen.update(dtSec);
    } else if (this.route === 'portal') {
      this.portalScreen.update(dtSec);
    } else if (this.route === 'prologue') {
      this.prologueScreen.update(dtSec);
    } else if (this.route === 'meta') {
      this.metaScreen.update(dtSec);
    } else if (this.route === 'hof') {
      this.trophyRoomScreen.update(dtSec);
    } else if (this.route === 'draft') {
      this.draftScreen.update(dtSec);
    } else if (this.route === 'match') {
      this.matchScreen.update(dtSec);
    } else if (this.route === 'post_match') {
      this.postMatchScreen.update(dtSec);
    } else if (this.route === 'season_end') {
      this.seasonEndScreen.update(dtSec);
    } else if (this.route === 'roster') {
      this.clubRosterScreen.update(dtSec);
    } else if (this.route === 'tactics') {
      this.tacticsScreen.update(dtSec);
    } else if (this.route === 'league') {
      this.leagueScreen.update(dtSec);
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    this.hits.clear();
    TutorialAnchors.clear();

    if (this.bootIntro.isBlocking()) {
      this.bootIntro.render(ctx, THEME.W, THEME.H, this.hits);
      return;
    }

    if (this.stadiumFlyover.isActive()) {
      const flyState = this.stadiumFlyover.getState();
      this.portalScreen.render(ctx, this.hits, this.league, {
        portalLayout: this.portalLayout,
        flyover: flyState,
        onNavigate: () => {},
        onStartMatch: () => {},
      });
      this.matchScreen.renderFlyoverBowl(ctx, flyState.bowlScale, flyState.bowlY, flyState.bowlAlpha);
      this.stadiumFlyover.renderAtmosphereVeil(ctx, flyState);
      this.hits.clear();
      return;
    }

    const shakeOff = this.shake.getOffset();
    const reveal = this.transition.getContentReveal();
    ctx.save();
    if (shakeOff.x !== 0 || shakeOff.y !== 0) {
      ctx.translate(shakeOff.x, shakeOff.y);
    }

    const skipGlobalBackdrop =
      this.route === 'league' ||
      this.route === 'meta' ||
      (this.route === 'tactics' && this.tacticsScreen.hasActiveCameraIntro());

    if (!skipGlobalBackdrop) {
      const bgId: ArtAssetId =
        this.route === 'season_end'
          ? 'bg_season_ceremony'
          : this.route === 'meta'
          ? 'bg_tactics'
          : this.route === 'title' ||
            this.route === 'portal' ||
            this.route === 'match' ||
            this.route === 'hof'
          ? 'stadium_bg'
          : this.route === 'tactics'
          ? 'bg_tactics'
          : this.route === 'draft' || this.route === 'post_match'
          ? 'bg_draft'
          : 'bg_portal';
      const brightenBg =
        this.route === 'title' ||
        this.route === 'portal' ||
        this.route === 'tactics' ||
        this.route === 'hof' ||
        this.route === 'meta' ||
        this.route === 'season_end';
      drawBackdrop(ctx, bgId, this.elapsedTime, brightenBg);
    }

    ctx.save();
    if (reveal.offsetY !== 0) {
      ctx.translate(0, reveal.offsetY);
    }
    if (reveal.alpha < 1) {
      ctx.globalAlpha = reveal.alpha;
    }

    if (this.route === 'title') {
      this.titleScreen.render(ctx, this.hits, this.league, {
        onContinue: () => this.syncRouteFromPhase(),
        onOpenPrologue: () => {
          this.setRoute('prologue', t('app.route.prologue'));
        },
        onStartNewSeason: (opts: NewSeasonOptions) => {
          this.league.startNewSeason(opts);
          const stNow = this.league.getState();
          const gotHeirloom =
            this.grantCaptainHeirloomOnNextSeason ||
            (stNow.seasonNumber === 1 && !!stNow.prologueCompleted && !stNow.secretRetiredEnding);
          if (gotHeirloom) {
            this.league.grantReturningCaptainPlayer();
            this.grantCaptainHeirloomOnNextSeason = false;
          }
          this.save();
          this.setRoute('draft', t('app.route.draft'));
          const clubLabel = opts.customName || t('app.new_club_fb');
          this.showToast(
            gotHeirloom
              ? t('prologue.captain_toast', { club: clubLabel })
              : t('prologue.new_club_toast', { club: clubLabel }),
            gotHeirloom ? THEME.GOLD_LIGHT : THEME.GREEN
          );
        },
        onOpenMeta: () => {
          this.metaReturnRoute = 'title';
          this.setRoute('meta');
        },
        onOpenRoster: () => {
          this.rosterReturnRoute = 'title';
          this.setRoute('roster', t('app.route.roster'));
        },
        onOpenHallOfFame: () => {
          this.metaReturnRoute = 'title';
          this.setRoute('hof', t('app.route.hof'));
        },
        onResetSave: () => {
          this.confirmModal.open(
            t('app.reset_title'),
            t('app.reset_msg'),
            () => {
              this.platform.clearSave?.(SAVE_KEY);
              this.league = new LeagueManager();
              this.league.setAiDifficultyPct(this.aiDifficultyPct);
              this.knownAchievements.clear();
              this.grantCaptainHeirloomOnNextSeason = false;
              this.setRoute('prologue', t('app.route.new_career'));
              this.showToast(t('app.reset_toast'), '#38BDF8');
            },
            t('app.reset_btn')
          );
        },
        onEditName: (current, apply) => {
          this.textInputModal.open(t('app.custom_club_title'), current, apply, {
            maxLen: isCJKLocale() ? 12 : 22,
            platform: this.platform,
          });
        },
        onToggleLocale: () => {
          const next: UserLocale = getLocale() === 'zh-CN' ? 'en' : 'zh-CN';
          this.applyUserLocale(next);
        },
        onOpenSettings: () => this.settingsModal.open(),
        onOpenSaveSlots: this.platform.listSaveSlots ? () => this.saveSlotModal.open() : undefined,
        onQuitApp: this.platform.quitApp
          ? () => {
              this.confirmModal.open(
                t('app.exit_title'),
                t('app.exit_msg'),
                () => this.platform.quitApp!(),
                t('app.exit_btn'),
                'danger'
              );
            }
          : undefined,
        activeSlotLabel: (() => {
          const id = this.platform.getActiveSlotId?.() ?? 'slot_1';
          const n = id.replace('slot_', '');
          return t('app.slot_label', { n });
        })(),
        hasSavedGame: Boolean(this.platform.loadSave(SAVE_KEY)),
      });
    } else if (this.route === 'prologue') {
      this.prologueScreen.render(ctx, this.hits, {
        onEnterAct2Match: () => {
          this.prologueMatchMode = true;
          this.matchScreen.startPrologueMatch(
            this.league,
            () => {
              this.prologueMatchMode = false;
              this.prologueResumeFromMatch = true;
              this.matchScreen.dispose();
              this.setRoute('prologue', t('app.route.midnight_call'));
            },
            () => {
              this.shake.trigger(8, 0.30);
              this.particles.burst(640, 140, THEME.GOLD_LIGHT, 30);
            },
            (intensity, dur) => this.shake.trigger(intensity, dur),
            (bx, by, col) => this.particles.burst(bx, by, col || THEME.GOLD_LIGHT, 28)
          );
          this.setRoute('match', t('app.route.act2'));
        },
        onAcceptHometown: () => {
          this.league.markPrologueCompleted();
          this.grantCaptainHeirloomOnNextSeason = true;
          this.save();
          this.titleScreen.openNewSeasonWizard();
          this.setRoute('title', t('app.route.hometown'));
          this.showToast(t('app.meledona_ready_toast'), THEME.GOLD_LIGHT);
        },
        onDeclineSecretEnding: () => {
          this.league.markSecretRetiredEnding();
          this.save();
        },
        onReturnTitle: () => {
          this.setRoute('title', t('app.route.the_end'));
        },
        onSkipPrologue: () => {
          this.league.markPrologueCompleted();
          this.save();
          this.titleScreen.openNewSeasonWizard();
          this.setRoute('title', t('app.route.shuffle'));
        },
        onBurst: (bx, by, col) => this.particles.burst(bx, by, col || THEME.GOLD_LIGHT, 28),
        onShake: (intensity, dur) => this.shake.trigger(intensity, dur),
      });
    } else if (this.route === 'roster') {
      const fromSeason = this.rosterReturnRoute !== 'title';
      this.clubRosterScreen.render(ctx, this.hits, this.league, {
        onBack: () => this.setRoute(this.rosterReturnRoute),
        onNavigate: fromSeason ? (tab) => this.navigateFromRail(tab) : undefined,
        activeRailTab: 'transfer_hub',
        onStartSeasonFromRoster: () => {
          const res = this.league.startSeasonFromRoster();
          if (res.ok) {
            this.save();
            this.setRoute('portal', t('app.route.new_season'));
            this.showToast(t('app.carryover_toast'), THEME.GREEN);
          } else {
            this.showToast(res.reason || t('app.cannot_start_season'), THEME.RED_LIGHT);
          }
        },
        onSeasonStarted: () => {
          this.save();
          this.setRoute('portal', t('app.route.kickoff'));
          this.showToast(t('app.squad_reg_toast'), THEME.GREEN);
          this.particles.burst(640, 220, THEME.GREEN, 26);
        },
        onWinterClosed: () => {
          this.save();
          this.setRoute('portal', t('app.route.second_half'));
          this.showToast(t('app.winter_closed_toast'), '#38BDF8');
        },
        onInspectPlayer: (p, opts) => this.playerModal.open(p, opts),
        onSave: () => this.save(),
        onToast: (msg, col) => this.showToast(msg, col),
      });
      if (!this.playerModal.isOpen() && !this.confirmModal.isOpen()) {
        this.tutorialOverlay.render(ctx, this.hits, this.league, 'transfer_hub', () => this.save());
      }
    } else if (this.route === 'meta') {
      const fromSeason = this.metaReturnRoute !== 'title';
      this.metaScreen.render(ctx, this.hits, this.league, {
        onBack: () => this.setRoute(this.metaReturnRoute),
        onNavigate: fromSeason ? (tab) => this.navigateFromRail(tab) : undefined,
        onSave: () => {
          this.save();
          this.showToast(t('app.study_saved_toast'), '#38BDF8');
          this.particles.burst(640, 360, '#38BDF8', 18);
        },
      });
      if (!this.playerModal.isOpen() && !this.confirmModal.isOpen()) {
        this.tutorialOverlay.render(ctx, this.hits, this.league, 'meta', () => this.save());
      }
    } else if (this.route === 'hof') {
      const fromSeason = this.metaReturnRoute !== 'title' && this.metaReturnRoute !== 'season_end';
      this.trophyRoomScreen.render(ctx, this.hits, this.league, {
        onBack: () => this.setRoute(this.metaReturnRoute),
        onNavigate: fromSeason ? (tab) => this.navigateFromRail(tab) : undefined,
        onSave: () => this.save(),
        onToast: (msg, col) => this.showToast(msg, col),
        onBurst: (bx, by, col) => this.particles.burst(bx, by, col || THEME.GOLD_LIGHT, 20),
      });
    } else if (this.route === 'cards') {
      this.tacticsScreen.setMainTab('loadout');
      this.route = 'tactics';
    } else if (this.route === 'draft') {
      this.draftScreen.render(ctx, this.hits, this.league, {
        onDone: () => {
          this.setRoute('portal', t('app.route.summer'));
          this.showToast(t('app.core_signed_toast'), THEME.GOLD_LIGHT);
          this.particles.burst(640, 220, THEME.GOLD_LIGHT, 26);
        },
        onSave: () => this.save(),
        onInspectPlayer: (p) => this.playerModal.open(p),
        onBurst: (bx, by, col) => this.particles.burst(bx, by, col || THEME.GOLD_LIGHT, 16),
        onRequestAutoComplete: () => {
          this.confirmModal.open(
            t('app.autofill_title'),
            t('app.autofill_msg'),
            () => {
              this.league.autoCompleteDraft();
              this.save();
              this.showToast(t('app.autofill_toast'), THEME.GREEN);
              this.particles.burst(1080, 220, THEME.GREEN, 20);
            },
            t('app.autofill_btn'),
            'gold'
          );
        },
      });
      if (!this.playerModal.isOpen() && !this.confirmModal.isOpen()) {
        this.tutorialOverlay.render(ctx, this.hits, this.league, 'draft', () => this.save());
      }
    } else if (this.route === 'portal') {
      this.portalScreen.render(ctx, this.hits, this.league, {
        portalLayout: this.portalLayout,
        onOpenSettings: () => this.settingsModal.open(),
        onNavigate: (tab, opts) => this.navigateFromRail(tab, opts),
        onSave: () => this.save(),
        onToast: (msg, col) => this.showToast(msg, col),
        onSeasonStarted: () => {
          this.save();
          this.showToast(t('app.squad_reg_toast'), THEME.GREEN);
          this.particles.burst(640, 220, THEME.GREEN, 26);
        },
        onBurst: (bx, by, col) => this.particles.burst(bx, by, col || THEME.GOLD_LIGHT, 26),
        onShake: (intensity, dur) => this.shake.trigger(intensity, dur),
        onQuickSim: () => {
          this.confirmModal.open(
            t('app.skip_title'),
            t('app.skip_msg'),
            () => {
              const res = this.league.simulateUserRound();
              if (res.ok) {
                SoundEngine.playWhistle('fulltime');
                this.save();
                this.syncRouteFromPhase();
                const g = res.userGoals ?? 0;
                const o = res.oppGoals ?? 0;
                const tag = g > o ? t('app.skip_win') : g === o ? t('app.skip_draw') : t('app.skip_loss');
                this.showToast(t('app.skip_toast', { g, o, tag, opp: res.oppName || '' }), g > o ? THEME.GREEN : g === o ? THEME.GOLD_LIGHT : '#FCA5A5');
              }
            },
            t('app.skip_btn'),
            'primary'
          );
        },
        onStartMatch: () => {
          this.matchScreen.start(
            this.league,
            () => {
              this.shake.trigger(7, 0.28);
              this.particles.burst(640, 140, THEME.GOLD_LIGHT, 28);
            },
            (intensity, dur) => this.shake.trigger(intensity, dur),
            (bx, by, col) => this.particles.burst(bx, by, col || THEME.GOLD_LIGHT, 26)
          );
          if (this.portalLayout !== 'classic') {
            SoundEngine.stopVoice();
            this.matchScreen.prewarmStadiumBowl();
            SoundEngine.pulseCrowd(0.75, 1.8);
            this.stadiumFlyover.trigger(() => {
              this.route = 'match';
            });
          } else {
            this.setRoute('match', 'MATCH DAY · KICKOFF');
          }
        },
      });
      if (!this.playerModal.isOpen() && !this.confirmModal.isOpen() && !this.league.getState().pendingStoryEvent) {
        if (this.portalScreen.isScoutModalOpen()) {
          this.tutorialOverlay.render(ctx, this.hits, this.league, 'portal_scout', () => this.save());
        } else {
          const curPhase = this.league.getState().phase;
          if (curPhase === 'SUMMER_WINDOW') {
            this.tutorialOverlay.render(ctx, this.hits, this.league, 'portal_summer', () => this.save());
          } else if (curPhase === 'REGULAR_SEASON') {
            this.tutorialOverlay.render(ctx, this.hits, this.league, 'portal_prep', () => this.save());
          }
        }
      }
    } else if (this.route === 'league') {
      this.leagueScreen.render(ctx, this.hits, this.league, {
        onNavigate: (tab, opts) => this.navigateFromRail(tab, opts),
        onSave: () => this.save(),
        onInspectPlayer: (p, opts) => this.playerModal.open(p, opts),
        onToast: (msg, col) => this.showToast(msg, col),
        onOpenNegotiation: () => {
          this.clubRosterScreen.setSubTab('market');
          this.rosterReturnRoute = 'league';
          this.setRoute('roster', t('app.route.roster'));
        },
        onStartMatch: () => {
          this.matchScreen.start(
            this.league,
            () => {
              this.shake.trigger(7, 0.28);
              this.particles.burst(640, 140, THEME.GOLD_LIGHT, 28);
            },
            (intensity, dur) => this.shake.trigger(intensity, dur),
            (bx, by, col) => this.particles.burst(bx, by, col || THEME.GOLD_LIGHT, 26)
          );
          this.setRoute('match', 'MATCH DAY · KICKOFF');
        },
      });
    } else if (this.route === 'tactics') {
      this.tacticsScreen.render(ctx, this.hits, this.league, {
        onNavigate: (tab) => this.navigateFromRail(tab),
        onStartMatch: () => {
          this.matchScreen.start(
            this.league,
            () => {
              this.shake.trigger(7, 0.28);
              this.particles.burst(640, 140, THEME.GOLD_LIGHT, 28);
            },
            (intensity, dur) => this.shake.trigger(intensity, dur),
            (bx, by, col) => this.particles.burst(bx, by, col || THEME.GOLD_LIGHT, 26)
          );
          this.setRoute('match', 'MATCH DAY · KICKOFF');
        },
        onSave: () => {
          this.save();
        },
        onInspectPlayer: (p) => this.playerModal.open(p),
        onOpenRoster: () => {
          this.rosterReturnRoute = 'tactics';
          this.setRoute('roster', t('app.route.roster'));
        },
      });
      if (!this.playerModal.isOpen() && !this.confirmModal.isOpen()) {
        this.tutorialOverlay.render(ctx, this.hits, this.league, 'tactics', () => this.save());
      }

    } else if (this.route === 'match') {
      this.matchScreen.render(ctx, this.hits, this.league, (result) => {
        SoundEngine.setScene('portal');
        if (this.prologueMatchMode) {
          this.prologueMatchMode = false;
          this.prologueResumeFromMatch = true;
          this.matchScreen.dispose();
          this.setRoute('prologue', t('app.route.midnight_call'));
          return;
        }
        this.league.consumePlayedCardUses(this.matchScreen.consumePlayedCardIds());
        this.league.completeCurrentRoundWithUserResult(result);
        const scoutNotice = this.league.consumeLastScoutMissionNotice();
        if (scoutNotice) {
          this.showToast(scoutNotice, THEME.GOLD_LIGHT);
        }
        this.postMatchScreen.setLastMatch(result);
        this.matchScreen.dispose();
        this.save();
        if (this.league.getState().phase === 'SEASON_END') {
          this.postMatchScreen.dispose();
          this.setRoute('season_end', 'SEASON FINALE');
        } else {
          this.setRoute('post_match', t('app.route.full_time'));
        }
      });
      if (!this.prologueMatchMode) {
        this.tutorialOverlay.render(ctx, this.hits, this.league, 'match', () => this.save());
        this.tutorialOverlay.render(ctx, this.hits, this.league, 'match_skill', () => this.save());
      }
    } else if (this.route === 'post_match') {
      this.postMatchScreen.render(
        ctx,
        this.hits,
        this.league,
        () => {
          this.postMatchScreen.dispose();
          this.syncRouteFromPhase();
        },
        () => this.save(),
        {
          onBurst: (bx, by, col) => this.particles.burst(bx, by, col || THEME.GOLD_LIGHT, 28),
          onShake: (intensity, dur) => this.shake.trigger(intensity, dur),
          onInspectPlayer: (p) => this.playerModal.open(p),
        }
      );
      if (!this.playerModal.isOpen() && !this.confirmModal.isOpen()) {
        this.tutorialOverlay.render(ctx, this.hits, this.league, 'post_match', () => this.save());
      }
    } else if (this.route === 'season_end') {
      this.seasonEndScreen.render(ctx, this.hits, this.league, {
        onNewSeason: (carryOver = false) => {
          const curClub = this.league.getUserClub();
          this.league.startNewSeason(
            {
              clubId: curClub.id,
              customName: curClub.name,
              primaryColor: curClub.primaryColor,
              secondaryColor: curClub.secondaryColor,
              awayPrimaryColor: curClub.awayPrimaryColor,
              awaySecondaryColor: curClub.awaySecondaryColor,
              visuals: curClub.visuals ? JSON.parse(JSON.stringify(curClub.visuals)) : undefined,
              formation: curClub.formation,
              style: curClub.style,
            },
            curClub.formation,
            curClub.style,
            carryOver
          );
          this.save();
          this.syncRouteFromPhase();
          if (carryOver) {
            this.showToast(t('app.new_season_carry_toast'), THEME.GREEN);
          } else {
            this.showToast(t('app.new_season_draft_toast'), THEME.GOLD_LIGHT);
          }
        },
        onOpenMeta: () => {
          this.metaReturnRoute = 'season_end';
          this.setRoute('meta');
        },
        onOpenTrophyRoom: () => {
          this.metaReturnRoute = 'season_end';
          this.trophyRoomScreen.setMainHall('trophies');
          this.setRoute('hof', t('app.route.hof'));
        },
        onGoTitle: () => this.setRoute('title'),
        onSave: () => this.save(),
        onToast: (msg, col) => this.showToast(msg, col),
        onBurst: (bx, by, col) => this.particles.burst(bx, by, col || THEME.GOLD_LIGHT, 30),
      });
    }

    if (!(this.route === 'portal' && this.portalScreen.hasModalOpen())) {
      this.radioOverlay.renderMiniCapsule(ctx, this.hits, this.route, () => this.persistSettings());
    }
    this.radioOverlay.renderNowPlayingBanner(ctx, this.route);

    if (this.route === 'portal' && !this.playerModal.isOpen() && !this.confirmModal.isOpen()) {
      this.storyModal.render(ctx, this.hits, this.league, () => this.save());
    }

    this.playerModal.render(ctx, this.hits, {
      league: this.league,
      onSave: () => this.save(),
      onToast: (msg, col) => this.showToast(msg, col),
    });
    this.saveSlotModal.render(ctx, this.hits, {
      platform: this.platform,
      cloudCode: this.cloudSave.getCloudCode(),
      cloudState: this.cloudSave.getSyncState(),
      onCopyCloudCode: () => this.handleCopyCloudCode(),
      onSyncCloudNow: () => void this.handleSyncCloudNow(),
      onEnterCloudCode: () => this.handleEnterCloudCode(),
      onSelectSlot: (slotId) => {
        this.platform.setActiveSlotId?.(slotId);
        this.reloadFromActiveSlot();
        const n = slotId.replace('slot_', '');
        this.showToast(t('app.switched_slot_toast', { n }), '#38BDF8');
      },
      onDeleteSlot: (slotId, label) => {
        this.confirmModal.open(
          t('app.del_slot_title', { label }),
          t('app.del_slot_msg', { label }),
          () => {
            const active = this.platform.getActiveSlotId?.() ?? 'slot_1';
            this.platform.setActiveSlotId?.(slotId);
            this.platform.clearSave?.(SAVE_KEY);
            this.platform.setActiveSlotId?.(active);
            this.reloadFromActiveSlot();
            this.showToast(t('app.del_slot_toast', { label }), '#FCA5A5');
          },
          t('app.del_slot_btn'),
          'danger'
        );
      },
    });
    this.settingsModal.render(ctx, this.hits, {
      platform: this.platform,
      locale: this.userLocale,
      onChangeLocale: (loc) => this.applyUserLocale(loc),
      portalLayout: this.portalLayout,
      onChangePortalLayout: (mode) => {
        this.portalLayout = mode;
        this.showToast(mode === 'stadium' ? t('app.portal_stadium_toast') : t('app.portal_classic_toast'), THEME.LIME);
      },
      qualityMode: this.qualityMode,
      onChangeQualityMode: (mode) => {
        this.qualityMode = mode;
        this.platform.setQualityMode?.(mode);
        const qMsg =
          mode === 'eco'
            ? t('app.perf_eco_toast')
            : mode === 'hd'
            ? t('app.perf_hd_toast')
            : t('app.perf_ultra_toast');
        this.showToast(qMsg, mode === 'ultra' ? THEME.GOLD_LIGHT : THEME.LIME);
      },
      aiDifficultyPct: this.aiDifficultyPct,
      onChangeAiDifficulty: (pct) => {
        this.aiDifficultyPct = pct;
        this.league.setAiDifficultyPct(pct);
      },
      onPersistSettings: () => this.persistSettings(),
      onResetTutorial: () => {
        this.league.resetTutorial();
        this.save();
        this.showToast(t('app.tut_reset_toast'), THEME.LIME);
      },
      onRequestQuit: this.platform.quitApp
        ? () => {
            this.confirmModal.open(
              t('app.exit_title'),
              t('app.exit_msg'),
              () => this.platform.quitApp!(),
              t('app.exit_btn'),
              'danger'
            );
          }
        : undefined,
    });
    this.radioOverlay.renderDrawer(ctx, this.hits, () => this.persistSettings());
    this.textInputModal.render(ctx, this.hits);
    this.confirmModal.render(ctx, this.hits);
    ctx.restore();

    this.particles.render(ctx);

    if (this.toast) {
      // 底部居中安全区 PITCH PRINT 胶囊 Toast（彻底避免遮挡任意页面顶部标题与 Tab 栏）
      const alpha = Math.min(1, this.toast.timer * 4);
      const slide = (1 - alpha) * 10;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `bold 13px ${THEME.FONT_FAMILY}`;
      const tw = Math.min(620, Math.max(260, ctx.measureText(this.toast.text).width + 52));
      const tx = 640 - tw / 2;
      const topSafe =
        this.route === 'post_match' ||
        this.route === 'season_end' ||
        this.route === 'meta' ||
        this.route === 'portal' ||
        this.route === 'hof';
      const ty = (topSafe ? 74 : THEME.H - 52) + slide;
      drawRoundRect(ctx, tx + 3, ty + 3, tw, 34, 6, THEME.HARD_SHADOW);
      drawRoundRect(ctx, tx, ty, tw, 34, 6, THEME.BG_DEEP, this.toast.color || THEME.BRASS, 2);
      ctx.fillStyle = this.toast.color;
      ctx.beginPath();
      ctx.arc(tx + 18, ty + 17, 4, 0, Math.PI * 2);
      ctx.fill();
      drawText(ctx, this.toast.text, 640 + 8, ty + 17, {
        size: 13,
        bold: true,
        color: THEME.TX1,
        align: 'center',
      });
      ctx.restore();
    }

    this.transition.render(ctx, THEME.W, THEME.H);
    if (!this.bootIntro.isDone()) {
      this.bootIntro.render(ctx, THEME.W, THEME.H);
    }
    ctx.restore();
  }
}
