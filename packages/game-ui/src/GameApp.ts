/**
 * @fm-league/game-ui 主应用控制器
 * 统一调度全页面路由、启动加载动画、广播级斜切转场、屏幕震动、粒子系统、快捷键与双端资源加载
 */

import { ACHIEVEMENTS } from '../../core/src/Achievements';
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
import { TutorialOverlay } from './TutorialOverlay';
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
        this.showToast(`新版本 ${this.pendingOtaVersion} 已就绪，返回主界面即可重启更新`, THEME.LIME);
      }
      return;
    }
    if (this.confirmModal.isOpen()) return;
    this.otaPromptShown = true;
    for (const t of this.otaCheckTimers) window.clearTimeout(t);
    this.otaCheckTimers = [];
    this.confirmModal.open(
      '发现新版本',
      `新版本 ${this.pendingOtaVersion} 已下载完成，重启后立即生效。当前进度已自动保存，是否现在重启？`,
      () => {
        this.save();
        restartAppForUpdate();
      },
      '立即重启',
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
    const raw = this.platform.loadSettings?.();
    if (!raw) {
      this.platform.setQualityMode?.(this.qualityMode);
      return;
    }
    try {
      const parsed = JSON.parse(raw) as {
        audioMode?: AudioMode;
        bgmVolume?: number;
        sfxVolume?: number;
        portalLayout?: PortalLayoutMode;
        qualityMode?: QualityMode;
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
    } catch {
      // ignore invalid settings
    }
    this.platform.setQualityMode?.(this.qualityMode);
  }

  private persistSettings(): void {
    this.platform.saveSettings?.(
      JSON.stringify({
        audioMode: SoundEngine.audioMode,
        bgmVolume: SoundEngine.getBgmVolume(),
        sfxVolume: SoundEngine.getSfxVolume(),
        portalLayout: this.portalLayout,
        qualityMode: this.qualityMode,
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
          this.showToast(`解锁成就：${def.title} (+${def.metaReward}pt)`, THEME.GOLD_LIGHT);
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
      this.setRoute('portal', 'STADIUM INFRASTRUCTURE · 主场基建');
    } else if (tab === 'portal') {
      this.portalScreen.setInfraMode(false);
      this.setRoute('portal');
    } else if (tab === 'cards') {
      this.tacticsScreen.setMainTab('loadout');
      this.setRoute('tactics', 'TACTICAL LOADOUT · 临场指令配装');
    } else if (tab === 'meta') {
      this.metaReturnRoute = isSeasonTab ? this.route : 'portal';
      this.setRoute('meta');
    } else if (tab === 'hof') {
      this.metaReturnRoute = isSeasonTab ? this.route : 'portal';
      this.setRoute('hof', 'CLUB MUSEUM · 球队荣誉陈列馆');
    } else if (tab === 'transfer_hub') {
      const tutNow = this.league.getTutorialProgress();
      if (this.route === 'portal' && !tutNow.portal_summer) {
        this.league.markTutorialStep('portal_summer');
      }
      if (this.route !== 'roster') {
        this.clubRosterScreen.openOverview(true);
      }
      this.rosterReturnRoute = this.route === 'roster' ? this.rosterReturnRoute : (isSeasonTab ? this.route : 'portal');
      if (this.route !== 'roster') {
        this.setRoute('roster', 'TRANSFER HUB · 引援中心');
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
    if (phase === 'INIT_DRAFT') this.setRoute('draft', 'CORE PACKS · 核心开包');
    else if (phase === 'SUMMER_WINDOW') {
      this.setRoute('portal', 'SUMMER WINDOW · 季前备战门户');
    } else if (phase === 'WINTER_WINDOW') {
      this.clubRosterScreen.openOverview(true);
      this.rosterReturnRoute = 'portal';
      this.setRoute('roster', 'WINTER WINDOW · 冬季转会窗');
    } else if (phase === 'RE_DRAFT' || (st.pendingPostMatchReward && !st.pendingPostMatchReward.completed)) {
      this.setRoute('post_match', 'POST MATCH · 赛后补强');
    } else if (phase === 'SEASON_END') this.setRoute('season_end', 'SEASON FINALE');
    else this.setRoute('portal', 'CLUB PORTAL · 赛季门户');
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
      `存档位 ${slotNum} 跨设备冲突`,
      `云端：${conflict.serverMeta.summary || '未知'} (保存于 ${cloudTime})\n本地：${conflict.localSummary} (保存于 ${localTime})\n确认要使用云端最新存档覆盖本地吗？（点取消保留本地，可在存档管理中手动同步）`,
      () => {
        if (conflict.serverRaw) {
          this.cloudSave.adoptSlotMeta(conflict.slotId, conflict.serverMeta.revision, conflict.serverRaw);
          this.applyCloudSlotRaw(conflict.slotId, conflict.serverRaw);
          this.showToast(`存档位 ${slotNum} 已更新为云端最新存档`, THEME.LIME);
          return;
        }
        const code = this.cloudSave.getCloudCode();
        if (!code) return;
        void this.cloudSave.pullSlot(code, conflict.slotId).then(dl => {
          if (dl.ok && dl.raw) {
            this.applyCloudSlotRaw(conflict.slotId, dl.raw);
            this.showToast(`存档位 ${slotNum} 已更新为云端最新存档`, THEME.LIME);
          }
        });
      },
      '使用云端存档',
      'primary'
    );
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
      this.showToast(`已从云端自动同步 ${res.pulled} 个最新存档`, '#38BDF8');
    }
  }

  private async handleSyncCloudNow(): Promise<void> {
    this.showToast('正在同步云存档...', '#38BDF8');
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
      this.showToast(`云同步完成：拉取 ${res.pulled} 档 · 上传 ${res.pushed} 档`, THEME.LIME);
    } else {
      this.showToast(`云端已是最新 (${code ?? ''})`, THEME.LIME);
    }
  }

  private handleCopyCloudCode(): void {
    const code = this.cloudSave.getCloudCode();
    if (!code) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).then(
        () => this.showToast(`已复制唯一码：${code}`, THEME.LIME),
        () => this.showToast(`你的唯一码：${code}`, THEME.GOLD_LIGHT)
      );
    } else {
      this.showToast(`你的唯一码：${code}`, THEME.GOLD_LIGHT);
    }
  }

  private handleEnterCloudCode(): void {
    this.saveSlotModal.close();
    this.textInputModal.open(
      '输入其他设备的云存档唯一码',
      '',
      rawInput => {
        const norm = normalizeCloudCode(rawInput);
        if (!norm) {
          this.showToast('唯一码格式无效，请检查后重试', THEME.RED_LIGHT);
          return;
        }
        void this.cloudSave.fetchMeta(norm).then(metaRes => {
          if (!metaRes.ok || !metaRes.code || !metaRes.slots) {
            this.showToast(metaRes.error || '未找到该唯一码的云存档', THEME.RED_LIGHT);
            return;
          }
          const lines = ['slot_1', 'slot_2', 'slot_3']
            .map((id, idx) => {
              const m = metaRes.slots?.[id];
              return m ? `存档位${idx + 1}：${m.summary || '有存档'}` : `存档位${idx + 1}：空`;
            })
            .join('\n');
          this.confirmModal.open(
            `绑定唯一码 ${metaRes.code}`,
            `检测到云端存档：\n${lines}\n\n确认绑定此唯一码并拉取最新存档覆盖本机吗？`,
            () => {
              void this.cloudSave
                .bindAndPullCode(metaRes.code!, (slotId, raw) => this.applyCloudSlotRaw(slotId, raw))
                .then(res => {
                  if (res.ok) {
                    this.showToast(`已绑定 ${res.code} 并拉取 ${res.pulledCount} 个最新存档！`, THEME.LIME);
                  } else {
                    this.showToast(res.error || '拉取失败', THEME.RED_LIGHT);
                  }
                });
            },
            '确认拉取并绑定',
            'gold'
          );
        });
      },
      { maxLen: 16, platform: this.platform, hideRandomBtn: true }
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
    } else if (this.route === 'tactics' && !modalOpen) {
      this.tacticsScreen.onPointerDown(x, y);
    } else if (this.route === 'league' && !modalOpen) {
      this.leagueScreen.onPointerDown(x, y);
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
      (this.route === 'tactics' && this.tacticsScreen.hasActiveCameraIntro());

    if (!skipGlobalBackdrop) {
      const bgId: ArtAssetId =
        this.route === 'season_end'
          ? 'bg_season_ceremony'
          : this.route === 'meta'
          ? 'bg_astrolabe_movement'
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
          this.setRoute('prologue', 'PROLOGUE · 老将归来');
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
          this.setRoute('draft', 'CORE PACKS · 核心开包');
          this.showToast(
            gotHeirloom
              ? `${opts.customName || '新俱乐部'} 建队完成 · 老队长 #10 梅利纳（中轴全能 80+）游子归家压阵首季！`
              : `${opts.customName || '新俱乐部'} 建队完成，开启 3 轮核心开包！`,
            gotHeirloom ? THEME.GOLD_LIGHT : THEME.GREEN
          );
        },
        onOpenMeta: () => {
          this.metaReturnRoute = 'title';
          this.setRoute('meta');
        },
        onOpenRoster: () => {
          this.rosterReturnRoute = 'title';
          this.setRoute('roster', 'CLUB ROSTER · 俱乐部大名单');
        },
        onOpenHallOfFame: () => {
          this.metaReturnRoute = 'title';
          this.setRoute('hof', 'CLUB MUSEUM · 球队荣誉陈列馆');
        },
        onResetSave: () => {
          this.confirmModal.open(
            '重置全部存档',
            '将清除本地保存的赛季进度、常驻班底与天赋点数并重新开始，确认吗？',
            () => {
              this.platform.clearSave?.(SAVE_KEY);
              this.league = new LeagueManager();
              this.knownAchievements.clear();
              this.grantCaptainHeirloomOnNextSeason = false;
              this.setRoute('prologue', 'PROLOGUE · 全新生涯开启');
              this.showToast('存档已重置，从老将序章开启全新生涯！', '#38BDF8');
            },
            '确认重置'
          );
        },
        onEditName: (current, apply) => {
          this.textInputModal.open('自定义俱乐部名称', current, apply, {
            maxLen: 12,
            platform: this.platform,
          });
        },
        onOpenSettings: () => this.settingsModal.open(),
        onOpenSaveSlots: this.platform.listSaveSlots ? () => this.saveSlotModal.open() : undefined,
        onQuitApp: this.platform.quitApp
          ? () => {
              this.confirmModal.open(
                '退出游戏',
                '当前进度已自动保存，确认退出《再开一局》吗？',
                () => this.platform.quitApp!(),
                '确认退出',
                'danger'
              );
            }
          : undefined,
        activeSlotLabel: (() => {
          const id = this.platform.getActiveSlotId?.() ?? 'slot_1';
          const n = id.replace('slot_', '');
          return `存档位 ${n}`;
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
              this.setRoute('prologue', 'MIDNIGHT CALL · 更衣室未接来电');
            },
            () => {
              this.shake.trigger(8, 0.30);
              this.particles.burst(640, 140, THEME.GOLD_LIGHT, 30);
            },
            (intensity, dur) => this.shake.trigger(intensity, dur),
            (bx, by, col) => this.particles.burst(bx, by, col || THEME.GOLD_LIGHT, 28)
          );
          this.setRoute('match', 'ACT II · 终场绝唱');
        },
        onAcceptHometown: () => {
          this.league.markPrologueCompleted();
          this.grantCaptainHeirloomOnNextSeason = true;
          this.save();
          this.titleScreen.openNewSeasonWizard();
          this.setRoute('title', 'HOMETOWN CLUB · 重返家乡');
          this.showToast('老队长 #10 梅利纳（80+中轴全能）已整装待发！请为家乡球队定名启程', THEME.GOLD_LIGHT);
        },
        onDeclineSecretEnding: () => {
          this.league.markSecretRetiredEnding();
          this.save();
        },
        onReturnTitle: () => {
          this.setRoute('title', 'THE END · 传奇落幕');
        },
        onSkipPrologue: () => {
          this.league.markPrologueCompleted();
          this.save();
          this.titleScreen.openNewSeasonWizard();
          this.setRoute('title', 'SHUFFLE BUILD · 快速建队');
        },
        onBurst: (bx, by, col) => this.particles.burst(bx, by, col || THEME.GOLD_LIGHT, 28),
        onShake: (intensity, dur) => this.shake.trigger(intensity, dur),
      });
    } else if (this.route === 'roster') {
      const stPhase = this.league.getState().phase;
      const fromSeason = this.rosterReturnRoute !== 'title';
      this.clubRosterScreen.render(ctx, this.hits, this.league, {
        onBack: () => this.setRoute(this.rosterReturnRoute),
        onNavigate: fromSeason ? (tab) => this.navigateFromRail(tab) : undefined,
        activeRailTab: 'transfer_hub',
        onStartSeasonFromRoster: () => {
          const res = this.league.startSeasonFromRoster();
          if (res.ok) {
            this.save();
            this.setRoute('portal', 'NEW SEASON · 出征名单已确认');
            this.showToast('已将全队大名单带入新赛季，可在战术室自由轮换首发与替补！', THEME.GREEN);
          } else {
            this.showToast(res.reason || '无法开启新赛季', THEME.RED_LIGHT);
          }
        },
        onSeasonStarted: () => {
          this.save();
          this.setRoute('portal', 'SEASON KICKOFF · 新赛季开赛');
          this.showToast('26 人大名单注册完毕，新赛季正式打响！', THEME.GREEN);
          this.particles.burst(640, 220, THEME.GREEN, 26);
        },
        onWinterClosed: () => {
          this.save();
          this.setRoute('portal', 'SECOND HALF · 下半程开启');
          this.showToast('冬季转会窗已关闭，继续下半程征程！', '#38BDF8');
        },
        onInspectPlayer: (p, opts) => this.playerModal.open(p, opts),
        onSave: () => this.save(),
        onToast: (msg, col) => this.showToast(msg, col),
      });
    } else if (this.route === 'meta') {
      const fromSeason = this.metaReturnRoute !== 'title';
      this.metaScreen.render(ctx, this.hits, this.league, {
        onBack: () => this.setRoute(this.metaReturnRoute),
        onNavigate: fromSeason ? (tab) => this.navigateFromRail(tab) : undefined,
        onSave: () => {
          this.save();
          this.showToast('天赋树升级已保存', '#38BDF8');
          this.particles.burst(640, 360, '#38BDF8', 18);
        },
      });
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
          this.setRoute('portal', 'SUMMER WINDOW · 季前备战门户');
          this.showToast('3 名核心球员已入队！请在门户页引导下前往引援中心凑齐 26 人大名单', THEME.GOLD_LIGHT);
          this.particles.burst(640, 220, THEME.GOLD_LIGHT, 26);
        },
        onSave: () => this.save(),
        onInspectPlayer: (p) => this.playerModal.open(p),
        onBurst: (bx, by, col) => this.particles.burst(bx, by, col || THEME.GOLD_LIGHT, 16),
        onRequestAutoComplete: () => {
          this.confirmModal.open(
            '智能补齐阵容',
            '将自动花费剩余预算从候选池补齐至 26 名球员，补齐后仍可退选微调再确认开赛，确认继续吗？',
            () => {
              this.league.autoCompleteDraft();
              this.save();
              this.showToast('阵容已补齐 26 人，可退选调整或确认开赛', THEME.GREEN);
              this.particles.burst(1080, 220, THEME.GREEN, 20);
            },
            '确认补齐',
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
          this.showToast('26 人大名单注册完毕，新赛季正式打响！', THEME.GREEN);
          this.particles.burst(640, 220, THEME.GREEN, 26);
        },
        onBurst: (bx, by, col) => this.particles.burst(bx, by, col || THEME.GOLD_LIGHT, 26),
        onShake: (intensity, dur) => this.shake.trigger(intensity, dur),
        onQuickSim: () => {
          this.confirmModal.open(
            '跳过本轮比赛',
            '将直接模拟本轮比赛结果并推进赛程，无法撤销。确认跳过吗？',
            () => {
              const res = this.league.simulateUserRound();
              if (res.ok) {
                SoundEngine.playWhistle('fulltime');
                this.save();
                this.syncRouteFromPhase();
                const g = res.userGoals ?? 0;
                const o = res.oppGoals ?? 0;
                const tag = g > o ? '取胜' : g === o ? '战平' : '惜败';
                this.showToast(`本轮快进：${g}:${o} ${tag} ${res.oppName || ''}`, g > o ? THEME.GREEN : g === o ? THEME.GOLD_LIGHT : '#FCA5A5');
              }
            },
            '确认跳过',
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
        const tut = this.league.getTutorialProgress();
        if (this.league.getState().phase === 'SUMMER_WINDOW') {
          if (!tut.portal_summer) {
            this.tutorialOverlay.render(ctx, this.hits, this.league, 'portal_summer', () => this.save());
          }
        } else {
          if (!tut.portal_prep) {
            this.tutorialOverlay.render(ctx, this.hits, this.league, 'portal_prep', () => this.save());
          } else if (!tut.portal_scout) {
            this.tutorialOverlay.render(ctx, this.hits, this.league, 'portal_scout', () => this.save());
          }
        }
      }
    } else if (this.route === 'league') {
      this.leagueScreen.render(ctx, this.hits, this.league, {
        onNavigate: (tab, opts) => this.navigateFromRail(tab, opts),
        onSave: () => this.save(),
        onInspectPlayer: (p) => this.playerModal.open(p),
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
          this.setRoute('roster', 'CLUB ROSTER · 俱乐部大名单');
        },
      });
      if (!this.playerModal.isOpen()) {
        this.tutorialOverlay.render(ctx, this.hits, this.league, 'tactics', () => this.save());
      }
    } else if (this.route === 'match') {
      this.matchScreen.render(ctx, this.hits, this.league, (result) => {
        SoundEngine.setScene('portal');
        if (this.prologueMatchMode) {
          this.prologueMatchMode = false;
          this.prologueResumeFromMatch = true;
          this.matchScreen.dispose();
          this.setRoute('prologue', 'MIDNIGHT CALL · 更衣室未接来电');
          return;
        }
        this.league.consumePlayedCardUses(this.matchScreen.consumePlayedCardIds());
        this.league.completeCurrentRoundWithUserResult(result);
        this.postMatchScreen.setLastMatch(result);
        this.matchScreen.dispose();
        this.save();
        if (this.league.getState().phase === 'SEASON_END') {
          this.postMatchScreen.dispose();
          this.setRoute('season_end', 'SEASON FINALE');
        } else {
          this.setRoute('post_match', 'FULL TIME · 赛后复盘');
        }
      });
      if (!this.prologueMatchMode) {
        this.tutorialOverlay.render(ctx, this.hits, this.league, 'match', () => this.save());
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
      this.tutorialOverlay.render(ctx, this.hits, this.league, 'post_match', () => this.save());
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
            this.showToast('已保留常驻班底，进入新赛季夏季转会窗！', THEME.GREEN);
          } else {
            this.showToast('新赛季开启，开始 3 轮核心开包！', THEME.GOLD_LIGHT);
          }
        },
        onOpenMeta: () => {
          this.metaReturnRoute = 'season_end';
          this.setRoute('meta');
        },
        onOpenTrophyRoom: () => {
          this.metaReturnRoute = 'season_end';
          this.trophyRoomScreen.setMainHall('trophies');
          this.setRoute('hof', 'CLUB MUSEUM · 球队荣誉陈列馆');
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
        this.showToast(`已切换至存档位 ${n}`, '#38BDF8');
      },
      onDeleteSlot: (slotId, label) => {
        this.confirmModal.open(
          `删除 ${label}`,
          `确定要永久删除 ${label} 的全部赛季与天赋数据吗？此操作不可撤销。`,
          () => {
            const active = this.platform.getActiveSlotId?.() ?? 'slot_1';
            this.platform.setActiveSlotId?.(slotId);
            this.platform.clearSave?.(SAVE_KEY);
            this.platform.setActiveSlotId?.(active);
            this.reloadFromActiveSlot();
            this.showToast(`${label} 已清空`, '#FCA5A5');
          },
          '确认删除',
          'danger'
        );
      },
    });
    this.settingsModal.render(ctx, this.hits, {
      platform: this.platform,
      portalLayout: this.portalLayout,
      onChangePortalLayout: (mode) => {
        this.portalLayout = mode;
        this.showToast(mode === 'stadium' ? '已切换为「球场门户 · 全景主场」' : '已切换为「经典门户 · 票根高效版」', THEME.LIME);
      },
      qualityMode: this.qualityMode,
      onChangeQualityMode: (mode) => {
        this.qualityMode = mode;
        this.platform.setQualityMode?.(mode);
        const qMsg =
          mode === 'eco'
            ? '已切换为「省电流畅 (1.5x)」'
            : mode === 'hd'
            ? '已切换为「高清锐利 (2.0x)」'
            : '已开启「高性能超清 (原生全 DPR + 满帧)」';
        this.showToast(qMsg, mode === 'ultra' ? THEME.GOLD_LIGHT : THEME.LIME);
      },
      onPersistSettings: () => this.persistSettings(),
      onRequestQuit: this.platform.quitApp
        ? () => {
            this.confirmModal.open(
              '退出游戏',
              '当前进度已自动保存，确认退出《再开一局》吗？',
              () => this.platform.quitApp!(),
              '确认退出',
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
      const topSafe = this.route === 'post_match' || this.route === 'season_end';
      const ty = (topSafe ? 76 : THEME.H - 52) + slide;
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
