/**
 * 页面 4：Match Day 实时 2D 比赛日
 * - 10Hz 逻辑 + 60fps 插值
 * - 球员脚下体能条 + 进球高光横幅 + 中场休息复盘提示
 * - 临场 Tactical Tweaks + 临场换人面板 (最多5人)
 */

import { FORMATION_SYSTEMS, FORMATIONS, getDefenseSystem, getDynamicAnchor } from '../../../engine/src/formations';
import { MatchEngine } from '../../../engine/src/MatchEngine';
import {
  DefenseSystem,
  FormationName,
  MatchState,
  PITCH,
  SkillVfxTheme,
  TACTICAL_PRESETS,
  TacticalStyle,
  TeamSide,
} from '../../../engine/src/types';
import { LeagueManager } from '../../../core/src/LeagueManager';
import { getPrologueCaptainName, isCJKLocale, t as tr, tStyleName, tTrait } from '../../../core/src/i18n';
import { WEATHER_INFO } from '../../../core/src/Chronicles';
import { TacticalPresetSlot } from '../../../core/src/types';
import { CommandCard, evaluateAdjacencySynergy, evaluateCardEffectiveCost, formatCardHumanIntent, inferCardElement, STANCE_LABELS } from '../../../core/src/CommandCards';
import {
  compileDirectiveToEffect,
  getDirectiveRiskDisplaySegments,
  V6_DIRECTIVE_ENCHANTS,
  V6_SEGMENTS,
  type V6CheckpointKey,
  type V6CompiledDirectiveEntry,
  type V6RelicId,
  type V6RelicLevel,
} from '../../../core/src/v6';
import { type ArtAssetId, AssetLoader, drawTraitBadge, getDirectiveAssetId, getRelicAssetId, getSkillAssetId } from '../AssetLoader';
import { renderDirectiveCardSlot } from '../components/DirectiveCardView';
import { renderRelicSlot } from '../components/RelicSlotView';
import { drawPitchSurface } from '../components/TacticalPitchView';
import { drawPlayerAvatar } from '../AvatarRenderer';
import {
  drawBadge,
  drawButton,
  drawChamferPanel,
  drawFoilShimmer,
  drawHudGlassPanel,
  drawPrintCard,
  drawRoundRect,
  drawStamp,
  drawStrikeTextSegments,
  drawText,
  drawWrappedText,
  fitText,
  fitTextWithShrink,
  FONT,
  getCommandCardArtId,
  getCommandCardElemId,
  getHalftonePattern,
  HitRegistry,
  ParticleSystem,
  wrapTextLines,
} from '../CanvasKit';
import { colorDistance, drawClubCrest, isLightHex, resolveMatchKits } from '../ClubVisuals';
import { GoalReplayController, SpeedRampController } from '../MatchBroadcastController';
import { drawGameLogoEmblem, easeOutBack, easeOutCubic, MangaCutIn, StampSlam, ValuePulse } from '../Motion';
import { SoundEngine } from '../SoundEngine';
import { resolveStadiumDecorConfig, StadiumBowlRenderer } from '../StadiumBowlRenderer';
import { IS_MOBILE, RENDER_METRICS, THEME, VIEWPORT } from '../Theme';
import { renderContextualGuideNote, TutorialAnchorRect, TutorialAnchors } from '../TutorialOverlay';
import { drawIcon, drawSkillGlyph, IconName, SkillGlyphKind } from '../VectorIcons';

const SYS_CYCLE: DefenseSystem[] = ['4-back', '3-back', '5-back'];
const STYLES_SHORT: TacticalStyle[] = ['tiki_taka', 'gegenpress', 'balanced', 'wing_play', 'counter', 'park_bus'];
const SHORT_LINE_MAP: Record<string, string> = {
  GK: 'md.line.GK',
  DEF: 'md.line.DEF',
  MID: 'md.line.MID',
  ATT: 'md.line.ATT',
  ALL: 'md.line.ALL',
};

export class MatchDayScreen {
  private engine: MatchEngine | null = null;
  private isPaused = false;
  private speedRamp = new SpeedRampController();
  private goalReplay = new GoalReplayController();
  private replayBallTrail: Array<{ x: number; y: number }> = [];
  private tickAcc = 0;
  private renderPlayers = new Map<string, { x: number; y: number }>();
  private renderFacing = new Map<string, number>();
  private renderBall = { x: 52.5, y: 34, z: 0 };
  private userSide: TeamSide = 'home';

  // 细节增强状态
  private rightTab: 'stats' | 'subs' = 'stats';
  /** 比赛日左右数据抽屉展开状态：默认 false（沉浸式转播视图，完整露出四面看台）；Tab 键或右上角[数据]按钮一键切换 */
  private hudDataExpanded = false;
  private selectedOutId: string | null = null;
  private selectedBenchId: string | null = null;
  private halftimeNotified = false;
  private goalBanner: { text: string; timer: number; maxTimer: number; team: TeamSide; accent: string; subTag?: string } | null = null;
  private cardBanner: { text: string; color: string; timer: number } | null = null;
  private matchComboStreak = 0;
  private lastEventCount = 0;
  private lastHiddenCount = 0;
  private handCards: CommandCard[] = [];
  private drawPile: CommandCard[] = [];
  private discardPile: CommandCard[] = [];
  private deckOrderIds: string[] = [];
  private lastPlayedCard: CommandCard | null = null;
  private playedCardIds: string[] = [];
  private lastPeriodicTickMinute = 0;
  private saveDrawHalf1 = false;
  private saveDrawHalf2 = false;
  private subDrawCount = 0;
  private matchPresets: TacticalPresetSlot[] = [];
  private tacticalEnergy = 2;
  private corruptedCardBoost = 0;
  private nextCardDiscount = 0;
  private usedCardIds = new Set<string>();
  private selectedCardId: string | null = null;
  private skillCutIn: {
    name: string;
    instantSummary: string;
    theme: SkillVfxTheme;
    glyphKind: SkillGlyphKind;
    rank: number;
    mutationLabel?: string;
    timer: number;
    maxTimer: number;
  } | null = null;
  private hitStopTimer = 0;
  private scoutCounterElements = new Set<string>();
  private scoutExploitLabel = '';
  private scoutCorridorTimer = 0;
  private scoutTargetFlashMap = new Map<string, number>();
  private chemGroundLinks: Array<{ x1: number; y1: number; x2: number; y2: number; timer: number; maxTimer: number; isGoldenPair?: boolean }> = [];
  private fullTimeTriggered = false;
  private fullTimeTimer = 0;
  private fullTimeDismissed = false;
  private fullTimeSnapCanvas: HTMLCanvasElement | null = null;
  private fullTimeSnapKey = '';
  private onCelebrationBurst?: (x: number, y: number, color?: string) => void;
  private pitchTacticalVfx: Array<{
    kind: 'triangle' | 'press_ring' | 'def_wall' | 'ult_wave';
    x: number;
    y: number;
    points?: Array<{ x: number; y: number }>;
    color: string;
    timer: number;
    maxTimer: number;
  }> = [];
  private selectedPitchPlayerId: string | null = null;
  private tacticalModalOpen = false;
  private wasPausedBeforeModal = false;
  private modalSysTab: DefenseSystem = '4-back';
  private draftForm: FormationName = '4-3-3';
  private draftStyle: TacticalStyle = 'tiki_taka';
  private modalSelectedPitchId: string | null = null;
  private modalSwapMode = false;
  private benchFilter: 'ALL' | 'MATCH' | 'STAR' | 'GK' | 'DEF' | 'MID' | 'ATT' = 'ALL';
  private benchPage = 0;
  private modalBanner = '';
  private modalPitchBoxes: Array<{ id: string; name: string; role: string; shirtNumber: number; x: number; y: number; w: number; h: number; cx: number; cy: number }> = [];
  private modalBenchBoxes: Array<{ id: string; name: string; role: string; shirtNumber: number; x: number; y: number; w: number; h: number }> = [];
  private modalDrag: { kind: 'pitch' | 'bench'; id: string; name: string; role: string; shirtNumber: number; startX: number; startY: number; x: number; y: number; active: boolean } | null = null;
  private modalSwapRipple: { x: number; y: number; startMs: number } | null = null;
  private modalSuppressNextClick = false;
  private onGoalCallback?: (team: TeamSide) => void;
  private onImpactCallback?: (intensity: number, dur: number) => void;
  private ballTrail: Array<{ x: number; y: number }> = [];
  // 渲染层即时反馈特效（战术目标幽灵环、球员脉冲光环、头顶属性飘字）
  private tacticGhostTimer = 0;
  private goalFlashTimer = 0;
  private goalFlashSide: 'left' | 'right' | null = null;
  private tacticGhostTargets = new Map<string, { x: number; y: number }>();
  private playerPulses: Array<{ playerId: string; color: string; timer: number; maxTimer: number }> = [];
  private playerFloatTags: Array<{ playerId: string; text: string; color: string; timer: number; maxTimer: number; priority?: number; traitId?: string; traitTier?: 'gold' | 'silver' | 'hidden' }> = [];
  private pitchRipples: Array<{ x: number; y: number; color: string; timer: number; maxTimer: number; maxR: number }> = [];
  private storyTags = new Map<string, string>();
  private playerCaMap = new Map<string, number>();
  private elapsedSec = 0;
  private prologueWaitTimer = 0;
  private goalScorePopTimer = 0;
  private goalSheenTimer = 0;
  private goalSheenTeam: TeamSide = 'home';
  private memoryHighlightTimer = 0;
  private kickoffIntroTimer = 0;
  private readonly kickoffDuration = 2.2;
  private isPrologueMode = false;
  private prologueChampionModal = false;
  private prologueCoronationTimer = 0;
  private prologueCoronationVideo: HTMLVideoElement | null = null;
  private prologueCoronationVideoFailed = false;
  private prologueCoronationVideoTriedRemote = false;
  private storyBeatBanner: { speaker: string; text: string; color: string; timer: number; maxTimer: number } | null = null;
  private onPrologueComplete?: () => void;

  // V6 四赛段自由拍板 (0'-20' / 21'-45' / 46'-70' / 71'-90'+) 与 2D 球场光幕状态
  private leagueRef: LeagueManager | null = null;
  private v6Checkpoints: Record<V6CheckpointKey, V6CompiledDirectiveEntry[]> = { s1: [], s2: [], s3: [], s4: [] };
  private v6TpBase = 3;
  private v6MaxCarryTp = 2;
  private v6MaxPlaysPerSegment = 2;
  private v6BonusPlayCap = 0;
  private v6Tp = 3;
  private v6CurrentSegment: V6CheckpointKey = 's1';
  private v6TriggeredCheckpoints = new Set<V6CheckpointKey>();
  private v6CheckpointPlayedCount = 0;
  private v6CheckpointUsedIds = new Set<string>();
  private v6HasEmergencyCall = false;
  private v6EmergencyUsed = false;
  private v6HairdryerDiscountsLeft = 0;
  private v6ScoutDiscountZones = new Set<'ATT' | 'MID' | 'DEF'>();
  private v6ScoutBonusTp = 0;
  private v6PerkStartTp = 0;
  private v6ScoutBannerNote = '';
  private v6Relics = new Set<V6RelicId>();
  private v6RelicLevels: Partial<Record<V6RelicId, V6RelicLevel>> = {};
  private v6HoveringCard = false;
  private v6HoveredZone: 'ATT' | 'MID' | 'DEF' | null = null;
  private selectedV6CardId: string | null = null;
  private autoCoachStats = { used: false, cards: 0, skills: 0 };
  private mangaCutIn = new MangaCutIn();
  private cardPlayStamp = new StampSlam();
  private stadiumBowl = new StadiumBowlRenderer();
  // P6-4 连击三档递级浮标（含互斥仲裁）+ P6-7 球场粒子/球员微动效/指令卡输入缓冲与土狼时间
  private pitchParticles = new ParticleSystem();
  private comboFx: { streak: number; tier: 1 | 2 | 3; timer: number; maxTimer: number; color: string; fontSize: number; strokeColor?: string } | null = null;
  private comboPulse = new ValuePulse();

  private triggerComboFx(streak: number): void {
    if (streak < 2) return;
    if (this.mangaCutIn.isActive() || this.goalReplay.isPlaying()) return;
    const tier: 1 | 2 | 3 = streak >= 5 ? 3 : streak >= 3 ? 2 : 1;
    const fontSize = tier === 3 ? 46 : tier === 2 ? 40 : 34;
    const maxTimer = tier === 3 ? 1.00 : tier === 2 ? 0.85 : 0.70;
    const burstCount = tier === 3 ? 20 : tier === 2 ? 14 : 8;
    const color = tier === 3 ? THEME.VERMILION : tier === 2 ? THEME.BRASS : THEME.PURPLE;
    const strokeColor = tier === 3 ? THEME.LIME : undefined;
    const peakScale = tier === 3 ? 1.22 : tier === 2 ? 1.20 : 1.16;
    this.comboFx = { streak, tier, timer: maxTimer, maxTimer, color, fontSize, strokeColor };
    this.comboPulse.trigger(peakScale);
    this.pitchParticles.burst(352, 96, color, burstCount);
    if (tier === 2) {
      this.onImpactCallback?.(2.0, 0.08);
    } else if (tier === 3) {
      this.onImpactCallback?.(3.5, 0.12);
    }
  }
  private playerMotionState = new Map<string, { prevSpeed: number; stopLeanTimer: number; stopDirX: number; stopDirY: number; dustCooldown: number; phase: number }>();
  private pendingCardInput: ({ kind: 'v6'; entry: V6CompiledDirectiveEntry; expiresAt: number } | { kind: 'card'; card: CommandCard; expiresAt: number }) | null = null;
  private cardCoyoteTimer = 0;
  private lastStampedV6Id: string | null = null;
  private v6ZoneCurtains: Array<{
    zone: 'ATT' | 'MID' | 'DEF';
    tendency: 'ATK' | 'DEF';
    label: string;
    lineShift?: number;
    dualOverlap?: boolean;
    timer: number;
    maxTimer: number;
  }> = [];
  private v6ActiveCapsules: Array<{
    directiveId?: string;
    name: string;
    zone: 'ATT' | 'MID' | 'DEF';
    benefit: string;
    risk: string;
    endMinute: number;
  }> = [];

  private ensurePrologueCoronationVideo(): HTMLVideoElement | null {
    if (this.prologueCoronationVideoFailed) return null;
    if (this.prologueCoronationVideo) return this.prologueCoronationVideo;
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;

    const video = document.createElement('video');
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');

    const relPath = 'assets/video/bg_prologue_coronation.mp4';
    video.onerror = () => {
      if (this.prologueCoronationVideo !== video) return;
      if (!this.prologueCoronationVideoTriedRemote && AssetLoader.hasRemoteFallback()) {
        this.prologueCoronationVideoTriedRemote = true;
        video.crossOrigin = 'anonymous';
        video.src = AssetLoader.resolveUrl(relPath, true);
        video.load();
        return;
      }
      this.stopPrologueCoronationVideo(true, false);
      this.prologueCoronationVideoFailed = true;
    };

    video.src = AssetLoader.resolveUrl(relPath, false);
    video.load();
    this.prologueCoronationVideo = video;
    return video;
  }

  private openPrologueCoronationModal(): void {
    this.prologueChampionModal = true;
    this.prologueCoronationTimer = 0;
    this.fullTimeDismissed = false;
    SoundEngine.playFanfare();
    this.onCelebrationBurst?.(640, 220, THEME.GOLD_LIGHT);

    const video = this.ensurePrologueCoronationVideo();
    if (video) {
      try {
        video.currentTime = 0;
      } catch {
        // Ignore seek errors before metadata is ready
      }
      const playPromise = video.play?.();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {});
      }
    }
  }

  private stopPrologueCoronationVideo(release = false, resetFailure = true): void {
    const video = this.prologueCoronationVideo;
    if (video) {
      try {
        video.pause();
      } catch {
        // Ignore pause errors
      }
      if (release) {
        video.onerror = null;
        video.removeAttribute('src');
        try {
          video.load();
        } catch {
          // Ignore reset errors
        }
        this.prologueCoronationVideo = null;
      }
    }
    if (release && resetFailure) {
      this.prologueCoronationVideoTriedRemote = false;
      this.prologueCoronationVideoFailed = false;
    }
  }

  public dispose(): void {
    this.engine = null;
    this.leagueRef = null;
    this.isPrologueMode = false;
    this.prologueChampionModal = false;
    this.prologueCoronationTimer = 0;
    this.stopPrologueCoronationVideo(true);
    this.storyBeatBanner = null;
    this.onPrologueComplete = undefined;
    this.renderPlayers.clear();
    this.renderFacing.clear();
    this.tacticGhostTargets.clear();
    this.storyTags.clear();
    this.playerCaMap.clear();
    this.ballTrail = [];
    this.replayBallTrail = [];
    this.goalReplay.reset();
    this.speedRamp.reset(this.speedRamp.getUserTargetSpeed());
    this.playerPulses = [];
    this.playerFloatTags = [];
    this.pitchRipples = [];
    this.v6Checkpoints = { s1: [], s2: [], s3: [], s4: [] };
    this.v6TriggeredCheckpoints.clear();
    this.v6CurrentSegment = 's1';
    this.v6Tp = 0;
    this.v6CheckpointPlayedCount = 0;
    this.v6CheckpointUsedIds.clear();
    this.v6BonusPlayCap = 0;
    this.autoCoachStats = { used: false, cards: 0, skills: 0 };
    this.v6EmergencyUsed = false;
    this.v6HairdryerDiscountsLeft = 0;
    this.v6ScoutDiscountZones.clear();
    this.v6ScoutBonusTp = 0;
    this.v6PerkStartTp = 0;
    this.v6ScoutBannerNote = '';
    this.v6Relics.clear();
    this.v6RelicLevels = {};
    this.v6HoveringCard = false;
    this.v6HoveredZone = null;
    this.selectedV6CardId = null;
    this.lastStampedV6Id = null;
    this.mangaCutIn.dismiss();
    this.cardPlayStamp.reset();
    this.v6ZoneCurtains = [];
    this.v6ActiveCapsules = [];
    this.pitchTacticalVfx = [];
    this.usedCardIds.clear();
    this.drawPile = [];
    this.discardPile = [];
    this.playedCardIds = [];
    this.scoutCounterElements.clear();
    this.scoutExploitLabel = '';
    this.fullTimeSnapCanvas = null;
    this.fullTimeSnapKey = '';
  }

  public consumePlayedCardIds(): string[] {
    const out = [...this.playedCardIds];
    this.playedCardIds = [];
    return out;
  }

  private drawCardsFromDeck(count: number): void {
    if (this.isPrologueMode) return;
    for (let i = 0; i < count; i++) {
      if (this.handCards.length >= 4) break;
      if (this.drawPile.length === 0) {
        const baseBack = this.discardPile.filter(c => c.isBase || c.id === 'card_captain_roar');
        if (baseBack.length === 0) break;
        this.discardPile = this.discardPile.filter(c => !c.isBase && c.id !== 'card_captain_roar');
        for (let j = baseBack.length - 1; j > 0; j--) {
          const k = Math.floor(Math.random() * (j + 1));
          [baseBack[j], baseBack[k]] = [baseBack[k], baseBack[j]];
        }
        this.drawPile.push(...baseBack);
      }
      const next = this.drawPile.shift();
      if (next) this.handCards.push(next);
    }
  }

  private isScoutResonantCard(card: CommandCard): boolean {
    if (this.scoutCounterElements.size === 0) return false;
    const mainEl = inferCardElement(card);
    if (this.scoutCounterElements.has(mainEl)) return true;
    return (card.recipeKey ?? '').split('+').some(el => this.scoutCounterElements.has(el));
  }

  private resolveCutInGlyph(styleTag?: TacticalStyle, vfxTheme?: SkillVfxTheme): SkillGlyphKind {
    if (styleTag === 'gegenpress') return 'press';
    if (styleTag === 'tiki_taka') return 'tiki';
    if (styleTag === 'wing_play') return 'wing';
    if (styleTag === 'counter') return 'counter';
    if (styleTag === 'park_bus') return 'bus';
    if (styleTag === 'balanced') return 'balanced';
    return vfxTheme === 'att' ? 'press' : vfxTheme === 'def' ? 'bus' : 'fusion';
  }

  private getLineOfRole(role: string): 'GK' | 'DEF' | 'MID' | 'ATT' {
    if (role === 'GK') return 'GK';
    if (['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(role)) return 'DEF';
    if (['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(role)) return 'MID';
    return 'ATT';
  }

  private triggerTacticsFeedback(newForm?: string, newStyle?: TacticalStyle): void {
    if (!this.engine) return;
    const st = this.engine.getState();
    const form = (this.userSide === 'home' ? st.homeFormation : st.awayFormation);
    const style = (this.userSide === 'home' ? st.homeStyle : st.awayStyle);
    const dir = this.userSide === 'home' ? st.homeAttackDir : (st.homeAttackDir === 1 ? -1 : 1);
    const slots = FORMATIONS[form];
    const holder = st.ball.holderId ? st.players.find(p => p.id === st.ball.holderId) : null;
    const hasPoss = holder ? holder.team === this.userSide : (st.ball.lastTouchTeam ? st.ball.lastTouchTeam === this.userSide : null);

    this.tacticGhostTargets.clear();
    for (const p of st.players) {
      if (p.team !== this.userSide || p.redCard) continue;
      const slot = slots[p.slotIndex] || slots[0];
      const anchor = getDynamicAnchor(slot, st.ball.pos, dir, hasPoss, style, form);
      this.tacticGhostTargets.set(p.id, anchor);
      this.playerPulses.push({ playerId: p.id, color: '#38BDF8', timer: 0.9, maxTimer: 0.9 });
    }
    this.tacticGhostTimer = 1.6;
    if (!this.isPaused && this.speedRamp.getUserTargetSpeed() >= 4) {
      this.speedRamp.triggerSoftInterrupt({
        kind: 'tactic',
        label: newForm ? tr('md.tactic_form_tag', { form: newForm }) : tr('md.tactic_switch_tag'),
        accent: '#38BDF8',
        focusSec: 1.4,
        minute: st.minute,
        team: this.userSide,
      });
    }

    if (newForm) {
      this.cardBanner = { text: tr('md.banner_form_switch', { form: newForm }), color: '#38BDF8', timer: 1.8 };
    } else if (newStyle) {
      const pr = TACTICAL_PRESETS[newStyle];
      const lh = pr.lineHeight >= 0 ? `+${pr.lineHeight}m` : `${pr.lineHeight}m`;
      this.cardBanner = {
        text: tr('md.banner_style_switch', { name: tStyleName(newStyle), lh, press: Math.round(pr.pressIntensity * 100) }),
        color: THEME.GOLD_LIGHT,
        timer: 2.0,
      };
    }
    SoundEngine.playClick();
  }

  private triggerCardFeedback(card: CommandCard): void {
    if (!this.engine) return;
    const st = this.engine.getState();
    const targetLine = card.targetLine ?? 'ALL';
    const parts: string[] = [];
    if (card.shootingDelta) parts.push(tr('md.float_sho', { n: card.shootingDelta }));
    if (card.passingDelta) parts.push(tr('md.float_pas', { n: card.passingDelta }));
    if (card.paceDelta) parts.push(tr('md.float_pac', { n: card.paceDelta }));
    if (card.defendingDelta) parts.push(tr('md.float_def', { n: card.defendingDelta }));
    if (card.goalkeepingDelta) parts.push(tr('md.float_gk', { n: card.goalkeepingDelta }));
    if (card.composureDelta) parts.push(tr('md.float_cmp', { n: card.composureDelta }));
    if (card.fitnessInstantDelta) parts.push(tr('md.float_fit', { n: card.fitnessInstantDelta }));
    const tagText = parts.slice(0, 2).join(' ') || tr('md.float_boost_fallback');
    const tagColor = card.isCorrupted ? '#FCA5A5' : card.chainEffect ? '#C084FC' : THEME.GOLD_LIGHT;

    for (const p of st.players) {
      if (p.team !== this.userSide || p.redCard) continue;
      const match = targetLine === 'ALL' || this.getLineOfRole(p.role) === targetLine;
      if (match) {
        this.playerPulses.push({ playerId: p.id, color: tagColor, timer: 1.2, maxTimer: 1.2 });
        this.playerFloatTags.push({ playerId: p.id, text: tagText, color: tagColor, timer: 1.5, maxTimer: 1.5 });
      } else if (card.chainEffect?.type === 'spread_all') {
        this.playerPulses.push({ playerId: p.id, color: '#38BDF8', timer: 1.0, maxTimer: 1.0 });
        this.playerFloatTags.push({ playerId: p.id, text: tr('md.float_spread_all'), color: '#38BDF8', timer: 1.3, maxTimer: 1.3 });
      }
    }
  }

  /**
   * 助教托管推演剩余比赛（不动变速节奏）：
   * 逐帧推进至终场，并在四赛段切换时按玩家赛前手牌脚本自动打出可用指令卡、自动响应子弹时间绝技。
   */
  private runAutoCoachToFullTime(): void {
    if (!this.engine) return;
    this.goalReplay.skip();
    this.replayBallTrail = [];
    this.autoCoachStats.used = true;
    const maxPlaysBase = () => 2 + this.v6BonusPlayCap + ((this.v6RelicLevels.board_expand ?? 0) >= 1 ? 1 : 0);

    let guard = 0;
    while (this.engine.getState().phase !== 'full_time' && guard < 12000) {
      guard++;
      const st = this.engine.getState();

      if (!this.isPrologueMode) {
        if (st.minute >= 71 && !this.v6TriggeredCheckpoints.has('s4')) {
          this.advanceV6Segment('s4', true);
        } else if (st.phase === 'second_half' && st.minute >= 45 && !this.v6TriggeredCheckpoints.has('s3')) {
          this.advanceV6Segment('s3', true);
        } else if (st.minute >= 21 && !this.v6TriggeredCheckpoints.has('s2')) {
          this.advanceV6Segment('s2', true);
        }

        // 自动响应子弹时间主动绝技
        if (st.activeSkillPrompt) {
          this.activatePromptSkill();
          this.autoCoachStats.skills += 1;
        }

        // 按赛段脚本自动打出可用 V6 指令卡
        const cpCards = this.v6Checkpoints[this.v6CurrentSegment] ?? [];
        const maxPlays = maxPlaysBase();
        if (this.v6CheckpointPlayedCount < maxPlays && cpCards.length > 0) {
          for (const entry of cpCards) {
            if (this.v6CheckpointPlayedCount >= maxPlays) break;
            if (this.v6CheckpointUsedIds.has(entry.def.id)) continue;
            const effCost = this.getEffectiveV6CardCost(entry);
            if (this.v6Tp >= effCost) {
              this.playV6Directive(entry);
              this.autoCoachStats.cards += 1;
            }
          }
        }
      }

      this.engine.step();
    }
    this.isPaused = false;
  }

  private advanceV6Segment(seg: V6CheckpointKey, silent = false): void {
    if (this.v6TriggeredCheckpoints.has(seg)) return;
    const isFirst = this.v6TriggeredCheckpoints.size === 0;
    this.v6TriggeredCheckpoints.add(seg);
    const carryOver = isFirst ? 0 : Math.min(this.v6MaxCarryTp, this.v6Tp);
    const richLv = this.v6RelicLevels.rich_budget ?? 0;
    const scoutStartTp = isFirst ? this.v6ScoutBonusTp : 0;
    const perkStartTp = isFirst ? this.v6PerkStartTp : 0;
    this.v6Tp = carryOver + this.v6TpBase + (isFirst && richLv === 2 ? 1 : 0) + scoutStartTp + perkStartTp;
    this.v6CurrentSegment = seg;
    this.v6CheckpointPlayedCount = 0;
    this.v6BonusPlayCap = 0;
    this.v6CheckpointUsedIds.clear();
    if (this.scoutExploitLabel) {
      this.scoutCorridorTimer = 3.2;
    }

    if (seg === 's3' && this.v6Relics.has('hairdryer') && this.engine) {
      const hdLv = this.v6RelicLevels.hairdryer ?? 1;
      this.v6HairdryerDiscountsLeft = hdLv >= 3 ? 2 : 1;
      this.engine.applyCommandCard(this.userSide, {
        id: 'relic_hairdryer_heal',
        name: tr('md.relic_hairdryer_name', { lv: hdLv }),
        durationMinutes: hdLv >= 2 ? 12 : 2,
        targetLine: 'ALL',
        fitnessInstantDelta: hdLv >= 3 ? 14 : hdLv === 2 ? 10 : 6,
        shootingDelta: hdLv >= 3 ? 6 : hdLv === 2 ? 4 : 0,
      });
    }
    if (seg === 's4' && this.v6Relics.has('clutch_clock') && this.engine) {
      const ccLv = this.v6RelicLevels.clutch_clock ?? 1;
      const stNow = this.engine.getState();
      const myScore = this.userSide === 'home' ? stNow.homeScore : stNow.awayScore;
      const oppScore = this.userSide === 'home' ? stNow.awayScore : stNow.homeScore;
      if (ccLv >= 3 || myScore <= oppScore) {
        if (ccLv >= 2) this.v6Tp += 1;
        const boost = ccLv >= 3 ? 14 : ccLv === 2 ? 12 : 8;
        this.engine.applyCommandCard(this.userSide, {
          id: 'relic_clutch_clock',
          name: tr('md.relic_clutch_clock_name', { lv: ccLv }),
          durationMinutes: 18,
          targetLine: 'ALL',
          shootingDelta: boost,
          paceDelta: boost,
          mechanic: 'blood_frenzy',
        });
      }
    }

    if (!silent) {
      SoundEngine.playClick();
      const segInfo = V6_SEGMENTS.find(s => s.key === seg);
      const carryTxt = carryOver > 0 ? tr('md.seg_carry', { n: carryOver }) : '';
      this.cardBanner = {
        text: tr('md.seg_enter_banner', { title: segInfo?.title ?? tr('md.seg_new_fallback'), range: segInfo?.range ?? '', tp: this.v6Tp, carry: carryTxt }),
        color: '#38BDF8',
        timer: 2.5,
      };
    }
  }

  private getEffectiveV6CardCost(entry: V6CompiledDirectiveEntry): number {
    let cost = entry.effectiveTpCost;
    if (this.v6ScoutDiscountZones.has(entry.def.zone)) {
      cost = Math.max(0, cost - 1);
    }
    if (this.v6CurrentSegment === 's3' && this.v6HairdryerDiscountsLeft > 0) {
      cost = Math.max(0, cost - 1);
    }
    if ((this.v6RelicLevels.board_expand ?? 0) >= 2 && this.v6CheckpointPlayedCount >= 2) {
      cost = Math.max(0, cost - 1);
    }
    return cost;
  }

  private playV6Directive(entry: V6CompiledDirectiveEntry): void {
    if (!this.engine || !this.leagueRef) return;
    // P6-7 输入缓冲：顿帧、漫画切入或进球回放期间暂存拍牌指令（350ms 窗口），结束瞬间自动触发
    if (this.hitStopTimer > 0 || this.mangaCutIn.isActive() || this.goalReplay.isPlaying()) {
      this.pendingCardInput = { kind: 'v6', entry, expiresAt: this.elapsedSec + 0.35 };
      SoundEngine.playClick();
      return;
    }
    const def = entry.def;
    const effCost = this.getEffectiveV6CardCost(entry);
    const maxPlays = this.v6MaxPlaysPerSegment + this.v6BonusPlayCap;
    if (this.v6Tp < effCost || this.v6CheckpointPlayedCount >= maxPlays || this.v6CheckpointUsedIds.has(def.id)) {
      SoundEngine.playWarning();
      return;
    }
    const stNow = this.engine.getState();
    const curForm = this.userSide === 'home' ? stNow.homeFormation : stNow.awayFormation;
    const curStyle = this.userSide === 'home' ? stNow.homeStyle : stNow.awayStyle;
    const ast = this.leagueRef.getV6Astrolabe();
    const rogue = this.leagueRef.getV6SeasonRogue();
    const eff = compileDirectiveToEffect(def.id, ast, curStyle, curForm, rogue);
    if (!eff) return;

    // 暗金词条《弗格森时间》：决胜总攻段拍出正面属性翻倍
    if (entry.enchant === 'fergie_time' && this.v6CurrentSegment === 's4') {
      if ((eff.passingDelta ?? 0) > 0) eff.passingDelta! *= 2;
      if ((eff.shootingDelta ?? 0) > 0) eff.shootingDelta! *= 2;
      if ((eff.defendingDelta ?? 0) > 0) eff.defendingDelta! *= 2;
      if ((eff.paceDelta ?? 0) > 0) eff.paceDelta! *= 2;
      if ((eff.composureDelta ?? 0) > 0) eff.composureDelta! *= 2;
    }

    const res = this.engine.applyCommandCard(this.userSide, eff);
    if (!res.ok) {
      SoundEngine.playWarning();
      return;
    }
    if (this.v6CurrentSegment === 's3' && this.v6HairdryerDiscountsLeft > 0) {
      this.v6HairdryerDiscountsLeft -= 1;
    }
    this.v6Tp -= effCost;
    this.v6CheckpointPlayedCount += 1;
    this.v6CheckpointUsedIds.add(def.id);
    this.leagueRef.markTutorialStep('match');
    this.selectedV6CardId = null;
    this.lastStampedV6Id = def.id;
    this.cardPlayStamp.trigger();
    this.stadiumBowl.triggerZoneRipple(def.zone === 'ATT' ? 'att' : def.zone === 'DEF' ? 'def' : 'mid');
    const zCol = def.zone === 'ATT' ? THEME.VERMILION : def.zone === 'MID' ? THEME.COBALT : '#15803D';
    this.v6ZoneCurtains.push({
      zone: def.zone,
      tendency: def.tendency,
      label: `${def.name} (${def.zone === 'ATT' ? tr('md.zone_att') : def.zone === 'MID' ? tr('md.zone_mid') : tr('md.zone_def')}·${def.tendency === 'ATK' ? tr('md.tend_atk') : tr('md.tend_def')})`,
      lineShift: eff.tacticalMod?.lineShift,
      dualOverlap: eff.tacticalMod?.dualOverlap,
      timer: 2.2,
      maxTimer: 2.2,
    });
    const riskZeroed = entry.enchant === 'zero_risk' || (entry.satellites.includes('A') && def.satellites.A.removeRisk);
    this.v6ActiveCapsules.push({
      directiveId: riskZeroed ? undefined : def.id,
      name: def.name,
      zone: def.zone,
      benefit: def.benefitSummary,
      risk: riskZeroed ? tr('md.risk_immune') : def.riskSummary,
      endMinute: stNow.minute + eff.durationMinutes,
    });
    if (this.v6ActiveCapsules.length > 3) this.v6ActiveCapsules.shift();
    for (const p of stNow.players) {
      if (p.team !== this.userSide || p.redCard) continue;
      if (this.getLineOfRole(p.role) === def.zone || def.zone === 'MID') {
        this.playerPulses.push({ playerId: p.id, color: zCol, timer: 1.2, maxTimer: 1.2 });
        this.playerFloatTags.push({ playerId: p.id, text: def.name.slice(0, 6), color: zCol, timer: 1.5, maxTimer: 1.5 });
      }
    }
    const segPlaysNow = this.v6CheckpointPlayedCount;
    const comboCol = this.matchComboStreak + 1 >= 3 ? THEME.GOLD_HOT : this.matchComboStreak + 1 === 2 ? THEME.FLAME_LIGHT : THEME.PURPLE;
    if (segPlaysNow >= 2) {
      this.matchComboStreak += 1;
      if (!this.mangaCutIn.isActive() && !this.goalReplay.isPlaying()) {
        this.hitStopTimer = Math.max(this.hitStopTimer, 0.025 + Math.min(3, this.matchComboStreak) * 0.012);
      }
      this.onImpactCallback?.(2.4 + Math.min(4, this.matchComboStreak) * 1.0, 0.16);
      this.pitchRipples.push({
        x: stNow.ball.pos.x,
        y: stNow.ball.pos.y,
        color: comboCol,
        timer: 0.75,
        maxTimer: 0.75,
        maxR: 28 + Math.min(3, this.matchComboStreak) * 8,
      });
      this.triggerComboFx(this.matchComboStreak);
    }
    const comboPrefix = segPlaysNow >= 2 ? tr('md.combo_prefix', { n: this.matchComboStreak }) : tr('md.zone_dir_prefix');
    this.cardBanner = {
      text: `${comboPrefix}[${def.name}] (${eff.durationMinutes}') · 🟢${def.benefitSummary.slice(0, 20)}`,
      color: segPlaysNow >= 2 ? comboCol : zCol,
      timer: segPlaysNow >= 2 ? 2.8 : 2.5,
    };
    SoundEngine.playCommandCard(def.route === 'gamble', segPlaysNow >= 2 ? this.matchComboStreak : 0);
  }

  private playCommandCard(card: CommandCard): void {
    if (this.hitStopTimer > 0 || this.mangaCutIn.isActive() || this.goalReplay.isPlaying()) {
      this.pendingCardInput = { kind: 'card', card, expiresAt: this.elapsedSec + 0.35 };
      SoundEngine.playClick();
      return;
    }
    const stNow = this.engine!.getState();
    const scoutResonant = this.isScoutResonantCard(card);
    const evalCost = evaluateCardEffectiveCost(card, stNow, this.userSide, scoutResonant);
    const effCost = Math.max(0, evalCost.cost - this.nextCardDiscount);
    const mul = card.isCorrupted && this.corruptedCardBoost > 0 ? 1 + this.corruptedCardBoost : 1;
    const scalePos = (v?: number) => (v && v > 0 ? Math.round(v * mul) : v);
    const curStyleNow = stNow.teamStance?.[this.userSide] ?? (this.userSide === 'home' ? stNow.homeStyle : stNow.awayStyle);
    const adjBonus = this.lastPlayedCard && evaluateAdjacencySynergy(this.lastPlayedCard, card, curStyleNow).active ? 2 : 0;
    const res = this.engine!.applyCommandCard(this.userSide, {
      ...card,
      passingDelta: scalePos(card.passingDelta),
      shootingDelta: scalePos(card.shootingDelta),
      defendingDelta: scalePos(card.defendingDelta),
      paceDelta: scalePos(card.paceDelta),
      composureDelta: scalePos(card.composureDelta),
      goalkeepingDelta: scalePos(card.goalkeepingDelta),
      fitnessInstantDelta: scalePos(card.fitnessInstantDelta),
      durationMinutes: card.durationMinutes + (scoutResonant ? 5 : 0) + adjBonus,
      element: inferCardElement(card),
    });
    if (!res.ok) {
      SoundEngine.playWarning();
      this.cardBanner = { text: tr('md.card_not_ready'), color: '#FBBF24', timer: 2.2 };
      return;
    }
    this.tacticalEnergy -= effCost;
    if (this.nextCardDiscount > 0) this.nextCardDiscount = 0;
    this.selectedCardId = null;
    if (this.isPrologueMode) {
      this.usedCardIds.add(card.id);
      const pZone: 'ATT' | 'MID' | 'DEF' = card.targetLine === 'ATT' ? 'ATT' : card.targetLine === 'DEF' ? 'DEF' : 'MID';
      this.lastStampedV6Id = card.id;
      this.cardPlayStamp.trigger();
      this.stadiumBowl.triggerZoneRipple(pZone === 'ATT' ? 'att' : pZone === 'DEF' ? 'def' : 'mid');
      this.v6ZoneCurtains.push({
        zone: pZone,
        tendency: 'ATK',
        label: `${card.name} (${pZone === 'ATT' ? tr('md.zone_att') : pZone === 'DEF' ? tr('md.zone_def') : tr('md.zone_mid')}·${tr('md.tend_atk')})`,
        lineShift: 4,
        dualOverlap: card.id === 'prologue_card_wing_stance',
        timer: 2.2,
        maxTimer: 2.2,
      });
      this.v6ActiveCapsules.push({
        name: card.name,
        zone: pZone,
        benefit: card.summary.split('·')[0].trim(),
        risk: tr('md.prologue_risk'),
        endMinute: stNow.minute + card.durationMinutes,
      });
      if (this.v6ActiveCapsules.length > 2) this.v6ActiveCapsules.shift();
    } else {
      this.playedCardIds.push(card.id);
      const hIdx = this.handCards.findIndex(c => c.id === card.id);
      if (hIdx >= 0) this.handCards.splice(hIdx, 1);
      this.discardPile.push(card);
      // 若卡组顺序中下一张卡与当前卡存在连携且仍在牌库，优先置顶准备摸取
      const ordIdx = this.deckOrderIds.indexOf(card.id);
      if (ordIdx >= 0 && ordIdx + 1 < this.deckOrderIds.length) {
        const nextId = this.deckOrderIds[ordIdx + 1];
        const dpIdx = this.drawPile.findIndex(c => c.id === nextId);
        if (dpIdx > 0) {
          const [nextCard] = this.drawPile.splice(dpIdx, 1);
          if (evaluateAdjacencySynergy(card, nextCard, curStyleNow).active) {
            this.drawPile.unshift(nextCard);
          } else {
            this.drawPile.splice(dpIdx, 0, nextCard);
          }
        }
      }
    }
    this.lastPlayedCard = card;
    if (res.energyRefund) this.tacticalEnergy = Math.min(5, this.tacticalEnergy + res.energyRefund);
    this.triggerCardFeedback(card);
    const stanceTxt = card.stance ? tr('md.stance_switch_suffix', { stance: STANCE_LABELS[card.stance] }) : '';
    let comboTier = 0;
    if (res.comboActivated) {
      this.matchComboStreak += 1;
      comboTier = this.matchComboStreak;
    }
    const comboColor = comboTier >= 3 ? THEME.GOLD_HOT : comboTier === 2 ? THEME.FLAME_LIGHT : THEME.PURPLE;
    if (res.comboActivated) {
      if (!this.mangaCutIn.isActive() && !this.goalReplay.isPlaying()) {
        this.hitStopTimer = Math.max(this.hitStopTimer, 0.03 + Math.min(3, comboTier) * 0.014);
      }
      this.onImpactCallback?.(2.6 + Math.min(4, comboTier) * 1.1, 0.16);
      this.pitchRipples.push({
        x: stNow.ball.pos.x,
        y: stNow.ball.pos.y,
        color: comboColor,
        timer: 0.8,
        maxTimer: 0.8,
        maxR: 30 + Math.min(3, comboTier) * 8,
      });
      this.triggerComboFx(comboTier);
    }
    this.cardBanner = {
      text: res.comboActivated
        ? tr('md.banner_combo', { n: comboTier, name: card.name, stance: stanceTxt })
        : evalCost.discounted && evalCost.reason
        ? `${evalCost.reason} · ${card.name}${stanceTxt}`
        : scoutResonant
        ? tr('md.banner_scout_res', { name: card.name })
        : card.affix?.kind === 'negative'
        ? tr('md.banner_affix_neg', { name: card.name, affix: card.affix.name })
        : tr('md.banner_cmd_active', { name: card.name, stance: stanceTxt }),
      color: res.comboActivated ? comboColor : evalCost.discounted ? THEME.LIME : card.affix?.kind === 'negative' ? THEME.RED_LIGHT : THEME.GOLD_LIGHT,
      timer: res.comboActivated ? 2.6 : 2.2,
    };
    SoundEngine.playCommandCard(!!card.isCorrupted, comboTier);
  }

  private activatePromptSkill(): void {
    if (!this.engine) return;
    const stNow = this.engine.getState();
    if (!stNow.activeSkillPrompt || stNow.phase === 'full_time') return;
    const prm = stNow.activeSkillPrompt;
    const res = this.engine.triggerActiveSkill(this.userSide, prm.skillId);
    if (res.triggered) {
      this.leagueRef?.markTutorialStep('match_skill');
      SoundEngine.playCommandCard(false);
      this.hitStopTimer = 0.045;
      this.onImpactCallback?.(4.2, 0.18);
      this.pitchRipples.push({
        x: stNow.ball.pos.x,
        y: stNow.ball.pos.y,
        color: res.isCardBoosted ? THEME.GOLD_LIGHT : '#38BDF8',
        timer: 0.9,
        maxTimer: 0.9,
        maxR: 42,
      });

      // 球场实景战术投影 VFX（紧贴草皮画在圆点下方）
      const userPitch = stNow.players.filter(p => p.team === this.userSide && !p.redCard);
      const userDir = this.userSide === 'home' ? stNow.homeAttackDir : (stNow.homeAttackDir === 1 ? -1 : 1);
      if (res.instantAction === 'tempo_burst_intercept' || res.styleTag === 'gegenpress') {
        const oppBall = stNow.players.find(p => p.team !== this.userSide && p.hasBall);
        this.pitchTacticalVfx.push({
          kind: 'press_ring',
          x: oppBall?.pos.x ?? stNow.ball.pos.x,
          y: oppBall?.pos.y ?? stNow.ball.pos.y,
          color: '#EF4444',
          timer: 1.5,
          maxTimer: 1.5,
        });
      } else if (res.instantAction === 'clear_danger' || res.instantAction === 'GK_save_boost' || res.vfxTheme === 'def') {
        const defX = userDir === 1 ? 18 : 87;
        this.pitchTacticalVfx.push({
          kind: 'def_wall',
          x: defX,
          y: PITCH.HALF_Y,
          color: '#22D3EE',
          timer: 1.65,
          maxTimer: 1.65,
        });
      } else if (
        res.instantAction === 'force_through_ball' ||
        res.instantAction === 'instant_counter_pass' ||
        res.styleTag === 'tiki_taka' ||
        res.styleTag === 'wing_play'
      ) {
        const frontThree = [...userPitch]
          .sort((a, b) => (b.pos.x - a.pos.x) * userDir)
          .slice(0, 3)
          .map(p => ({ x: p.pos.x, y: p.pos.y }));
        this.pitchTacticalVfx.push({
          kind: 'triangle',
          x: stNow.ball.pos.x,
          y: stNow.ball.pos.y,
          points: [{ x: stNow.ball.pos.x, y: stNow.ball.pos.y }, ...frontThree].slice(0, 4),
          color: THEME.GOLD_LIGHT,
          timer: 1.6,
          maxTimer: 1.6,
        });
      } else {
        this.pitchTacticalVfx.push({
          kind: 'ult_wave',
          x: PITCH.HALF_X,
          y: PITCH.HALF_Y,
          color: res.isCardBoosted ? '#FACC15' : '#38BDF8',
          timer: 1.6,
          maxTimer: 1.6,
        });
      }

      this.skillCutIn = null;
      this.mangaCutIn.trigger({
        title: res.skillName,
        subtitle: res.instantSummary,
        tag: res.isCardBoosted ? tr('md.cutin_tag_boosted') : tr('md.cutin_tag_skill'),
        accent: res.vfxTheme === 'def' ? THEME.COBALT : THEME.VERMILION,
        artId: getSkillAssetId(prm.skillId, res.styleTag),
      });
      this.cardBanner = {
        text: res.isCardBoosted
          ? tr('md.banner_skill_boosted', { name: res.skillName, rank: res.effectiveRank, summary: res.instantSummary })
          : tr('md.banner_skill_normal', { name: res.skillName, rank: res.effectiveRank, summary: res.instantSummary }),
        color: res.isCardBoosted ? THEME.GOLD_LIGHT : '#38BDF8',
        timer: 2.4,
      };
    }
  }

  public onKeyDown(code: string): void {
    if (!this.engine) return;
    if (this.kickoffIntroTimer > 0 && (code === 'Space' || code === 'Enter' || code === 'Escape')) {
      this.kickoffIntroTimer = 0;
      SoundEngine.playWhistle('kickoff');
      this.pitchRipples.push({ x: PITCH.HALF_X, y: PITCH.HALF_Y, color: '#FACC15', timer: 0.9, maxTimer: 0.9, maxR: 52 });
      return;
    }
    if (this.goalReplay.isPlaying() && (code === 'Space' || code === 'Enter' || code === 'Escape')) {
      this.goalReplay.skip();
      this.replayBallTrail = [];
      this.speedRamp.startSmoothRampFrom(1.0);
      SoundEngine.playClick();
      return;
    }
    if (code === 'Escape') {
      if (this.tacticalModalOpen) {
        this.tacticalModalOpen = false;
        this.isPaused = this.wasPausedBeforeModal;
        return;
      }
      this.selectedCardId = null;
      this.selectedPitchPlayerId = null;
      return;
    }
    if (this.tacticalModalOpen) return;
    if (code === 'Space') this.isPaused = !this.isPaused;
    else if (code === 'Digit1') this.speedRamp.setUserTargetSpeed(1);
    else if (code === 'Digit2') this.speedRamp.setUserTargetSpeed(2);
    else if (code === 'Digit3') this.speedRamp.setUserTargetSpeed(4);
    else if (code === 'Digit4') this.speedRamp.setUserTargetSpeed(8);
    else if (code === 'Tab') {
      this.hudDataExpanded = !this.hudDataExpanded;
      SoundEngine.playClick();
    } else if (code === 'KeyF') {
      this.activatePromptSkill();
    }
  }

  /** 切后台或窗口失焦时显式暂停实时比赛，防止切回瞬间漏操作或丢球 */
  public pauseForBackground(): boolean {
    if (!this.engine) return false;
    const st = this.engine.getState();
    if (st.phase === 'full_time' || this.isPaused) return false;
    this.isPaused = true;
    this.cardBanner = {
      text: tr('md.bg_paused'),
      color: THEME.BRASS,
      timer: 4.5,
    };
    return true;
  }

  public startPrologueMatch(
    league: LeagueManager,
    onComplete: () => void,
    onGoal?: (team: TeamSide) => void,
    onImpact?: (intensity: number, dur: number) => void,
    onBurst?: (x: number, y: number, color?: string) => void
  ): void {
    this.userSide = 'home';
    this.engine = league.createPrologueMatchEngine();
    this.isPrologueMode = true;
    this.prologueChampionModal = false;
    this.prologueCoronationTimer = 0;
    this.stopPrologueCoronationVideo(true);
    this.ensurePrologueCoronationVideo();
    this.onPrologueComplete = onComplete;
    this.isPaused = false;
    this.speedRamp.reset(2);
    this.goalReplay.reset();
    this.replayBallTrail = [];
    this.tickAcc = 0;
    this.rightTab = 'stats';
    this.hudDataExpanded = false;
    this.v6ZoneCurtains = [];
    this.v6ActiveCapsules = [];
    this.v6HoveringCard = false;
    this.v6HoveredZone = null;
    this.lastStampedV6Id = null;
    this.renderFacing.clear();
    this.selectedOutId = null;
    this.selectedBenchId = null;
    this.halftimeNotified = true;
    this.goalBanner = null;
    this.cardBanner = null;
    this.matchComboStreak = 0;
    this.comboFx = null;
    this.pendingCardInput = null;
    this.cardCoyoteTimer = 0;
    this.playerMotionState.clear();
    this.storyBeatBanner = {
      speaker: tr('md.pro_speaker_sideline'),
      text: tr('md.pro_open_text'),
      color: THEME.GOLD_LIGHT,
      timer: 4.0,
      maxTimer: 4.0,
    };
    this.skillCutIn = null;
    this.hitStopTimer = 0;
    this.scoutCorridorTimer = 0;
    this.scoutTargetFlashMap.clear();
    this.chemGroundLinks = [];
    this.fullTimeTriggered = false;
    this.fullTimeTimer = 0;
    this.fullTimeDismissed = false;
    this.fullTimeSnapCanvas = null;
    this.fullTimeSnapKey = '';
    this.pitchTacticalVfx = [];
    this.scoutCounterElements.clear();
    this.scoutExploitLabel = '';
    this.lastEventCount = 0;
    this.lastHiddenCount = 0;
    this.corruptedCardBoost = 0;
    this.tacticalEnergy = 4;
    this.nextCardDiscount = 0;
    this.usedCardIds.clear();
    this.selectedCardId = null;
    this.selectedPitchPlayerId = null;
    this.onGoalCallback = onGoal;
    this.onImpactCallback = onImpact;
    this.onCelebrationBurst = onBurst;
    this.ballTrail = [];
    this.goalFlashTimer = 0;
    this.goalFlashSide = null;
    this.kickoffIntroTimer = 0;
    this.playerPulses = [];
    this.playerFloatTags = [];
    this.tacticalModalOpen = false;
    this.modalSelectedPitchId = null;
    this.drawPile = [];
    this.discardPile = [];
    this.handCards = [
      {
        id: 'prologue_card_wing_stance',
        catalogId: 'b_wp_1',
        name: tr('md.pro_card1_name'),
        tier: 0,
        gene: 'wing',
        isBase: true,
        cost: 1,
        level: 1,
        element: 'wing',
        targetLine: 'ALL',
        durationMinutes: 15,
        paceDelta: 6,
        stance: 'wing_play',
        tacticalMod: { widthScaleDelta: 0.12, crossBias: 0.15 },
        mechanic: 'wing_overload',
        summary: tr('md.pro_card1_sum'),
      },
      {
        id: 'prologue_card_wing_combo',
        catalogId: 's_wp_1',
        name: tr('md.pro_card2_name'),
        tier: 2,
        gene: 'wing',
        cost: 1,
        level: 2,
        maxUses: 2,
        remainingUses: 2,
        element: 'wing',
        targetLine: 'ATT',
        durationMinutes: 12,
        paceDelta: 10,
        shootingDelta: 8,
        comboRule: { requiresStance: 'wing_play', energyRefund: 1, extraBoxCrash: 1, label: tr('md.pro_card2_combo') },
        tacticalMod: { cornerRateMul: 1.75 },
        mechanic: 'wing_overload',
        summary: tr('md.pro_card2_sum'),
      },
      {
        id: 'prologue_card_captain_roar',
        catalogId: 'b_g_roar',
        name: tr('md.pro_card3_name'),
        tier: 0,
        gene: 'blitz',
        isBase: true,
        cost: 1,
        level: 3,
        element: 'blitz',
        targetLine: 'ALL',
        durationMinutes: 15,
        shootingDelta: 8,
        paceDelta: 6,
        composureDelta: 10,
        fitnessInstantDelta: 10,
        timingCondition: 'late_70_not_leading',
        timingDiscount: 1,
        mechanic: 'blood_frenzy',
        summary: tr('md.pro_card3_sum'),
      },
    ];
    this.matchPresets = league.getTacticalPresets().map(p => ({ ...p, starterIds: [...p.starterIds] }));
    this.storyTags.clear();
    this.playerCaMap.clear();
    this.renderPlayers.clear();
    const st = this.engine.getState();
    const homeClub = league.getState().clubs.find(c => c.name === st.homeName) ?? league.getUserClub();
    this.stadiumBowl.configure(
      resolveStadiumDecorConfig({
        tier: 1,
        stadiumLv: 10,
        homePrimary: homeClub.primaryColor,
        homeSecondary: homeClub.secondaryColor,
        clubName: st.homeName,
        weather: 'rain',
      })
    );
    SoundEngine.setScene('match_climax', st.weather ?? 'sunny');
    for (const p of st.players) {
      this.renderPlayers.set(p.id, { x: p.pos.x, y: p.pos.y });
    }
    this.renderBall = { x: st.ball.pos.x, y: st.ball.pos.y, z: st.ball.pos.z };
  }

  public start(
    league: LeagueManager,
    onGoal?: (team: TeamSide) => void,
    onImpact?: (intensity: number, dur: number) => void,
    onBurst?: (x: number, y: number, color?: string) => void,
    debugBowlTier?: number
  ): void {
    const fx = league.getUserCurrentFixture();
    this.userSide = fx && fx.awayClubId === league.getState().userClubId ? 'away' : 'home';
    this.engine = league.createUserMatchEngine();
    this.isPrologueMode = false;
    this.onPrologueComplete = undefined;
    this.isPaused = false;
    this.tickAcc = 0;
    this.rightTab = 'stats';
    this.selectedOutId = null;
    this.selectedBenchId = null;
    this.halftimeNotified = false;
    this.goalBanner = null;
    this.cardBanner = null;
    this.matchComboStreak = 0;
    this.comboFx = null;
    this.pendingCardInput = null;
    this.cardCoyoteTimer = 0;
    this.playerMotionState.clear();
    this.skillCutIn = null;
    this.hitStopTimer = 0;
    this.scoutCorridorTimer = 0;
    this.scoutTargetFlashMap.clear();
    this.chemGroundLinks = [];
    this.fullTimeTriggered = false;
    this.fullTimeTimer = 0;
    this.fullTimeDismissed = false;
    this.fullTimeSnapCanvas = null;
    this.fullTimeSnapKey = '';
    this.pitchTacticalVfx = [];
    this.scoutCounterElements.clear();
    this.scoutExploitLabel = '';
    this.v6ScoutDiscountZones.clear();
    this.v6ScoutBonusTp = 0;
    this.v6ScoutBannerNote = '';
    const intel = league.getInterMatchPrep()?.matchupIntel;
    if (intel?.spotCorrect) {
      this.scoutExploitLabel = intel.activeDebuff?.label ?? tr('md.scout_hit_fallback');
      this.scoutCorridorTimer = 3.6;
      const parts: string[] = [];
      for (const z of intel.v6DiscountZones ?? []) {
        this.v6ScoutDiscountZones.add(z);
      }
      if (this.v6ScoutDiscountZones.size > 0) {
        const zTxt = Array.from(this.v6ScoutDiscountZones).map(z => (z === 'ATT' ? tr('md.zone_att') : z === 'MID' ? tr('md.zone_mid') : tr('md.zone_def'))).join('/');
        parts.push(tr('md.scout_zone_disc', { zones: zTxt }));
      }
      if ((intel.v6BonusStartTp ?? 0) > 0) {
        this.v6ScoutBonusTp = intel.v6BonusStartTp ?? 0;
        parts.push(tr('md.scout_bonus_tp', { n: this.v6ScoutBonusTp }));
      }
      if (intel.v6SkillOverclock) {
        parts.push(tr('md.scout_skill_oc'));
      }
      if (parts.length > 0) {
        this.v6ScoutBannerNote = parts.join(' · ');
      }
      if ((intel.chosenRewardKind ?? 'buff_debuff') === 'buff_debuff') {
        for (const el of intel.counterElements ?? []) {
          this.scoutCounterElements.add(el);
        }
      }
    }
    this.lastEventCount = 0;
    this.lastHiddenCount = 0;
    const perks = league.getUserClub().perks ?? [];
    const perkStartEnergy = perks.reduce((s, pk) => s + (pk.effect.startEnergyBonus ?? 0), 0);
    this.v6PerkStartTp = perkStartEnergy;
    this.corruptedCardBoost = perks.reduce((s, pk) => s + (pk.effect.corruptedCardBoost ?? 0), 0);
    this.tacticalEnergy = Math.min(5, 2 + (league.getInterMatchPrep()?.nextMatchBuff?.energyBonus ?? 0) + perkStartEnergy);
    this.nextCardDiscount = 0;
    this.usedCardIds.clear();
    this.playedCardIds = [];
    this.lastPeriodicTickMinute = 0;
    this.saveDrawHalf1 = false;
    this.saveDrawHalf2 = false;
    this.subDrawCount = 0;
    this.selectedCardId = null;
    this.selectedPitchPlayerId = null;
    this.onGoalCallback = onGoal;
    this.onImpactCallback = onImpact;
    this.onCelebrationBurst = onBurst;
    this.ballTrail = [];
    this.replayBallTrail = [];
    this.goalReplay.reset();
    this.speedRamp.reset(this.speedRamp.getUserTargetSpeed());
    this.goalFlashTimer = 0;
    this.goalFlashSide = null;
    this.kickoffIntroTimer = this.kickoffDuration;
    this.playerPulses = [];
    this.playerFloatTags = [];
    this.tacticalModalOpen = false;
    this.modalSelectedPitchId = null;
    const fullDeck = league.getActiveMatchDeck().map(c => ({ ...c }));
    this.deckOrderIds = fullDeck.map(c => c.id);
    this.lastPlayedCard = null;
    const innateFirst = fullDeck.filter(c => c.affix?.innateOpeningHand);
    const orderedRest = fullDeck.filter(c => !c.affix?.innateOpeningHand);
    this.drawPile = [...innateFirst, ...orderedRest];
    this.discardPile = [];
    this.handCards = [];
    this.drawCardsFromDeck(3);
    this.leagueRef = league;
    const v6Cfg = league.getV6MatchRuntimeConfig();
    this.v6TpBase = v6Cfg.checkpointTpBase;
    this.v6MaxCarryTp = v6Cfg.maxCarryTp;
    this.v6MaxPlaysPerSegment = v6Cfg.maxPlaysPerSegment;
    this.v6HasEmergencyCall = v6Cfg.hasEmergencyCall;
    this.v6EmergencyUsed = false;
    this.v6HairdryerDiscountsLeft = 0;
    this.v6Relics = new Set<V6RelicId>(v6Cfg.relics);
    this.v6RelicLevels = { ...(v6Cfg.relicLevels ?? {}) };
    if (
      league.getV6CheckpointDirectives('s1').length === 0 &&
      league.getV6Astrolabe().unlockedDirectives.length > 0
    ) {
      league.autoFillV6LoadoutForClub();
    }
    this.v6Checkpoints = {
      s1: league.getV6CheckpointDirectives('s1'),
      s2: league.getV6CheckpointDirectives('s2'),
      s3: league.getV6CheckpointDirectives('s3'),
      s4: league.getV6CheckpointDirectives('s4'),
    };
    this.v6TriggeredCheckpoints.clear();
    this.v6HoveringCard = false;
    this.v6HoveredZone = null;
    this.v6ZoneCurtains = [];
    this.v6ActiveCapsules = [];
    // 开场即进入第 1 赛段 (0'-20')，0 秒即可自由拍板出牌！
    this.advanceV6Segment('s1', true);
    if (this.v6ScoutBannerNote) {
      this.cardBanner = {
        text: tr('md.scout_banner', { note: this.v6ScoutBannerNote }),
        color: THEME.LIME,
        timer: 3.6,
      };
    }
    this.matchPresets = league.getTacticalPresets().map(p => ({ ...p, starterIds: [...p.starterIds] }));
    this.storyTags.clear();
    this.playerCaMap.clear();
    for (const pl of league.getUserClub().squad) {
      this.playerCaMap.set(pl.id, pl.ca);
      const stTag = league.getPlayerStoryTag(pl);
      if (stTag) this.storyTags.set(pl.id, stTag);
    }
    this.renderPlayers.clear();
    this.renderFacing.clear();
    const st = this.engine.getState();
    const homeClub = league.getState().clubs.find(c => c.name === st.homeName) ?? league.getUserClub();
    const mappedWeather = st.weather === 'rain' ? 'rain' : st.weather === 'heat' ? 'heat' : st.weather === 'wind' ? 'overcast' : 'sunny';
    const overrideTier = debugBowlTier && debugBowlTier >= 1 && debugBowlTier <= 7 ? debugBowlTier : 0;
    const stadiumTier = overrideTier || league.getStadiumExpansionStatus().visualTier;
    this.stadiumBowl.configure(
      resolveStadiumDecorConfig({
        tier: stadiumTier,
        stadiumLv: 0,
        homePrimary: homeClub.primaryColor,
        homeSecondary: homeClub.secondaryColor,
        clubName: st.homeName,
        weather: mappedWeather,
      })
    );
    SoundEngine.setScene('match', st.weather ?? 'sunny');
    for (const p of st.players) {
      this.renderPlayers.set(p.id, { x: p.pos.x, y: p.pos.y });
    }
    this.renderBall = { x: st.ball.pos.x, y: st.ball.pos.y, z: st.ball.pos.z };
    this.goalReplay.recordFrame(st);
  }

  /** 预热正俯视球场碗离屏缓存，确保飞入转场首帧零卡顿 */
  public prewarmStadiumBowl(): void {
    if (typeof document === 'undefined') return;
    const dummy = document.createElement('canvas');
    dummy.width = 4;
    dummy.height = 4;
    const dctx = dummy.getContext('2d');
    if (!dctx) return;
    this.stadiumBowl.renderStaticBowl(
      dctx,
      { x: VIEWPORT.left, y: VIEWPORT.top, w: VIEWPORT.w, h: VIEWPORT.h },
      { x: 266, y: 132, w: 748, h: 440 }
    );
  }

  /** 在门户飞入比赛日转场期间，仅以单次离屏拷贝绘制俯冲落位中的球场内场底图 */
  public renderFlyoverBowl(
    ctx: CanvasRenderingContext2D,
    scale: number,
    offsetY: number,
    alpha: number
  ): void {
    if (alpha <= 0.005) return;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.fillStyle = '#0B1410';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    ctx.translate(THEME.W * 0.5, THEME.H * 0.5 + offsetY);
    ctx.scale(scale, scale);
    ctx.translate(-THEME.W * 0.5, -THEME.H * 0.5);
    this.stadiumBowl.renderStaticBowl(
      ctx,
      { x: VIEWPORT.left, y: VIEWPORT.top, w: VIEWPORT.w, h: VIEWPORT.h },
      { x: 266, y: 132, w: 748, h: 440 }
    );
    ctx.restore();
  }

  public update(dtSec: number): void {
    if (!this.engine) return;
    const st = this.engine.getState();
    this.elapsedSec += dtSec;
    if (this.isPrologueMode && this.prologueChampionModal) {
      this.prologueCoronationTimer += dtSec;
    }
    this.mangaCutIn.update(dtSec);
    this.cardPlayStamp.update(dtSec);
    this.stadiumBowl.update(dtSec);
    if (this.goalScorePopTimer > 0) {
      this.goalScorePopTimer = Math.max(0, this.goalScorePopTimer - dtSec);
    }
    if (this.goalSheenTimer > 0) {
      this.goalSheenTimer = Math.max(0, this.goalSheenTimer - dtSec);
    }
    if (this.memoryHighlightTimer > 0) {
      this.memoryHighlightTimer = Math.max(0, this.memoryHighlightTimer - dtSec);
    }
    const isClimax = st.minute >= 75 && Math.abs(st.homeScore - st.awayScore) <= 1 && st.phase !== 'full_time';
    SoundEngine.setMatchTension(isClimax);
    if (isClimax) {
      SoundEngine.setScene('match_climax', st.weather ?? 'sunny');
    }

    if (this.goalBanner) {
      this.goalBanner.timer -= dtSec;
      if (this.goalBanner.timer <= 0) this.goalBanner = null;
    }
    if (this.cardBanner) {
      this.cardBanner.timer -= dtSec;
      if (this.cardBanner.timer <= 0) this.cardBanner = null;
    }
    if (this.skillCutIn) {
      this.skillCutIn.timer -= dtSec;
      if (this.skillCutIn.timer <= 0) this.skillCutIn = null;
    }
    if (this.scoutCorridorTimer > 0) {
      this.scoutCorridorTimer = Math.max(0, this.scoutCorridorTimer - dtSec);
    }
    for (const [pid, t] of this.scoutTargetFlashMap.entries()) {
      const next = t - dtSec;
      if (next <= 0) this.scoutTargetFlashMap.delete(pid);
      else this.scoutTargetFlashMap.set(pid, next);
    }
    for (let i = this.chemGroundLinks.length - 1; i >= 0; i--) {
      this.chemGroundLinks[i].timer -= dtSec;
      if (this.chemGroundLinks[i].timer <= 0) this.chemGroundLinks.splice(i, 1);
    }
    for (let i = this.pitchTacticalVfx.length - 1; i >= 0; i--) {
      this.pitchTacticalVfx[i].timer -= dtSec;
      if (this.pitchTacticalVfx[i].timer <= 0) this.pitchTacticalVfx.splice(i, 1);
    }
    this.pitchParticles.update(dtSec);
    this.comboPulse.update(dtSec);
    if (this.comboFx) {
      this.comboFx.timer -= dtSec;
      if (this.comboFx.timer <= 0) this.comboFx = null;
    }
    if (this.cardCoyoteTimer > 0) {
      this.cardCoyoteTimer = Math.max(0, this.cardCoyoteTimer - dtSec);
    }
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dtSec);
      this.cardCoyoteTimer = Math.max(this.cardCoyoteTimer, 0.15);
    }
    // P6-7 指令卡输入缓冲消费：顿帧/漫画切入/回放结束瞬间自动执行已缓冲的拍牌输入
    if (
      this.pendingCardInput &&
      this.hitStopTimer <= 0 &&
      !this.mangaCutIn.isActive() &&
      !this.goalReplay.isPlaying() &&
      !this.isPaused
    ) {
      const buffered = this.pendingCardInput;
      this.pendingCardInput = null;
      if (this.elapsedSec <= buffered.expiresAt) {
        if (buffered.kind === 'v6') this.playV6Directive(buffered.entry);
        else this.playCommandCard(buffered.card);
      }
    }
    if (this.tacticGhostTimer > 0) {
      this.tacticGhostTimer = Math.max(0, this.tacticGhostTimer - dtSec);
    }
    const replayTick = this.goalReplay.update(dtSec, this.isPaused);
    if (replayTick.justFinished) {
      this.replayBallTrail = [];
      this.speedRamp.startSmoothRampFrom(1.0);
    }
    if (this.goalReplay.isPlaying()) {
      const rf = this.goalReplay.getInterpolatedFrame();
      if (rf && (rf.ball.mode === 'shot' || rf.ball.mode === 'pass')) {
        this.replayBallTrail.push({ x: rf.ball.x, y: rf.ball.y });
        if (this.replayBallTrail.length > 10) this.replayBallTrail.shift();
      } else if (this.replayBallTrail.length > 0) {
        this.replayBallTrail.shift();
      }
      return;
    }
    for (let i = this.playerPulses.length - 1; i >= 0; i--) {
      this.playerPulses[i].timer -= dtSec;
      if (this.playerPulses[i].timer <= 0) this.playerPulses.splice(i, 1);
    }
    for (let i = this.playerFloatTags.length - 1; i >= 0; i--) {
      this.playerFloatTags[i].timer -= dtSec;
      if (this.playerFloatTags[i].timer <= 0) this.playerFloatTags.splice(i, 1);
    }
    if (this.storyBeatBanner) {
      this.storyBeatBanner.timer -= dtSec;
      if (this.storyBeatBanner.timer <= 0) this.storyBeatBanner = null;
    }
    if (st.unlockedHiddenTraits.length > this.lastHiddenCount) {
      const latest = st.unlockedHiddenTraits[st.unlockedHiddenTraits.length - 1];
      this.lastHiddenCount = st.unlockedHiddenTraits.length;
      if (latest) {
        this.cardBanner = {
          text: tr('md.hidden_trait_awake', { player: latest.playerName, trait: tTrait(latest.trait) }),
          color: '#38BDF8',
          timer: 2.6,
        };
      }
    }

    // V6 光幕衰减与过期双色胶囊清理
    for (let i = this.v6ZoneCurtains.length - 1; i >= 0; i--) {
      this.v6ZoneCurtains[i].timer -= dtSec;
      if (this.v6ZoneCurtains[i].timer <= 0) this.v6ZoneCurtains.splice(i, 1);
    }
    this.v6ActiveCapsules = this.v6ActiveCapsules.filter(c => st.minute < c.endMinute);

    // V6 四赛段区间自然流转 (0'-20' / 21'-45' / 46'-70' / 71'-90'+)：段内任意时刻均可出牌，绝不强制打断顺风局
    if (!this.isPrologueMode && st.phase !== 'full_time') {
      if (st.minute >= 71 && !this.v6TriggeredCheckpoints.has('s4')) {
        this.advanceV6Segment('s4');
      } else if (st.phase === 'second_half' && st.minute >= 45 && !this.v6TriggeredCheckpoints.has('s3')) {
        this.advanceV6Segment('s3');
      } else if (st.minute >= 21 && !this.v6TriggeredCheckpoints.has('s2')) {
        this.advanceV6Segment('s2');
      }
    }

    // 半场自动暂停提示一次
    if (st.phase === 'half_time' && !this.halftimeNotified) {
      this.halftimeNotified = true;
      this.isPaused = true;
    }

    if (this.kickoffIntroTimer > 0) {
      this.kickoffIntroTimer = Math.max(0, this.kickoffIntroTimer - dtSec);
      if (this.kickoffIntroTimer === 0) {
        SoundEngine.playWhistle('kickoff');
        this.pitchRipples.push({ x: PITCH.HALF_X, y: PITCH.HALF_Y, color: '#FACC15', timer: 0.9, maxTimer: 0.9, maxR: 52 });
      }
    } else if (!this.isPaused && st.phase !== 'full_time' && this.hitStopTimer <= 0) {
      this.speedRamp.observeDeadBall(st, this.isPrologueMode);
      this.speedRamp.update(dtSec, st, this.isPaused);
      const tutState = this.isPrologueMode ? this.engine.getPrologueTutorialState() : null;
      const isWaitingPrologue = !!(this.isPrologueMode && (tutState?.waitingForSub || tutState?.waitingForCard || st.activeSkillPrompt));
      this.prologueWaitTimer = isWaitingPrologue ? this.prologueWaitTimer + dtSec : 0;
      const rampSpeed = this.speedRamp.getEffectiveSpeed();
      const effSpeed = st.activeSkillPrompt ? 0.25 : (tutState?.waitingForSub || tutState?.waitingForCard) ? 0.55 : this.v6HoveringCard ? 0.25 : rampSpeed;
      this.tickAcc += dtSec * 10 * effSpeed;
      let steps = 0;
      while (this.tickAcc >= 1 && steps < 20) {
        this.engine.step();
        const nextSt = this.engine.getState();
        if (!this.isPrologueMode) {
          this.goalReplay.recordFrame(nextSt);
        }
        this.tickAcc -= 1;
        steps++;
        if (this.speedRamp.observeDeadBall(nextSt, this.isPrologueMode)) {
          this.tickAcc = 0;
          break;
        }
      }
    }

    if (st.phase === 'full_time') {
      if (!this.fullTimeTriggered) {
        this.fullTimeTriggered = true;
        this.fullTimeTimer = 0;
        const myG = this.userSide === 'home' ? st.homeScore : st.awayScore;
        const opG = this.userSide === 'home' ? st.awayScore : st.homeScore;
        if (myG > opG) {
          SoundEngine.playFanfare();
          this.onCelebrationBurst?.(440, 260, THEME.GOLD_LIGHT);
          this.onCelebrationBurst?.(840, 260, THEME.GREEN);
        }
      } else {
        this.fullTimeTimer += dtSec;
      }
    }

    const coachRewards = this.engine.consumeCoachRewards();
    for (const rw of coachRewards) {
      if (rw.energyRefund) this.tacticalEnergy = Math.min(5, this.tacticalEnergy + rw.energyRefund);
      if (rw.nextCardDiscount) this.nextCardDiscount = Math.min(2, this.nextCardDiscount + rw.nextCardDiscount);
      if (rw.refreshUsedCard && this.usedCardIds.size > 0) {
        const firstUsed = this.usedCardIds.values().next().value;
        if (firstUsed) this.usedCardIds.delete(firstUsed);
      }
      this.cardBanner = { text: rw.bannerText, color: rw.tone || THEME.GOLD_LIGHT, timer: 2.4 };
    }
    const callouts = this.engine.consumeTacticalCallouts();
    for (const tc of callouts) {
      // 默契连线：普通默契 0.45s 淡蓝虚线；黄金搭档 0.85s 金色弧线光效
      if (tc.kind === 'chemistry') {
        if (tc.targetPos && this.chemGroundLinks.length < 4) {
          const dur = tc.isGoldenPair ? 0.85 : 0.45;
          this.chemGroundLinks.push({
            x1: tc.pos.x,
            y1: tc.pos.y,
            x2: tc.targetPos.x,
            y2: tc.targetPos.y,
            timer: dur,
            maxTimer: dur,
            isGoldenPair: tc.isGoldenPair,
          });
        }
        continue;
      }
      if (tc.kind === 'scout' && tc.targetPlayerId) {
        this.scoutTargetFlashMap.set(tc.targetPlayerId, 1.15);
        this.playerPulses.push({ playerId: tc.targetPlayerId, color: THEME.RED_LIGHT, timer: 0.85, maxTimer: 0.85 });
      }
      if (this.playerFloatTags.some(ft => ft.playerId === tc.playerId && ft.timer > 0.55)) continue;
      const prio = tc.kind === 'scout' ? 1 : tc.kind === 'trait' ? 2 : 3;
      const col =
        tc.kind === 'scout' ? THEME.RED_LIGHT :
        tc.kind === 'trait' ? (tc.traitTier === 'gold' ? '#FACC15' : tc.traitTier === 'hidden' ? '#C084FC' : '#E2E8F0') : '#4ADE80';
      // 全局同屏头顶飘字最多保留 2 条，按优先级 破绽(1) > 特质(2) > 战术克制(3) 抢占
      if (this.playerFloatTags.length >= 2) {
        let worstIdx = -1;
        let worstPrio = prio;
        for (let fi = 0; fi < this.playerFloatTags.length; fi++) {
          const fp = this.playerFloatTags[fi].priority ?? 4;
          if (fp > worstPrio) {
            worstPrio = fp;
            worstIdx = fi;
          }
        }
        if (worstIdx >= 0) {
          this.playerFloatTags.splice(worstIdx, 1);
        } else {
          continue;
        }
      }
      const dur = tc.kind === 'scout' ? 1.65 : tc.kind === 'trait' && tc.traitId ? 0.85 : 1.35;
      this.playerFloatTags.push({
        playerId: tc.playerId,
        text: tc.label,
        color: col,
        timer: dur,
        maxTimer: dur,
        priority: prio,
        traitId: tc.traitId,
        traitTier: tc.traitTier,
      });
    }

    if (this.goalFlashTimer > 0) {
      this.goalFlashTimer = Math.max(0, this.goalFlashTimer - dtSec);
    }
    for (let i = this.pitchRipples.length - 1; i >= 0; i--) {
      this.pitchRipples[i].timer -= dtSec;
      if (this.pitchRipples[i].timer <= 0) this.pitchRipples.splice(i, 1);
    }

    // 检查新事件触发高光横幅、绝杀慢放、造越位返还能量与 WebAudio 比赛音效
    if (st.events.length > this.lastEventCount) {
      const delta = st.events.length - this.lastEventCount;
      for (let i = this.lastEventCount; i < st.events.length; i++) {
        const ev = st.events[i];
        if (ev.type === 'commentary' && ev.team === this.userSide && (ev.text.includes('\u9020\u8d8a\u4f4d\u9677\u9631\u6210\u529f') || ev.text.toLowerCase().includes('offside trap'))) {
          this.tacticalEnergy = Math.min(5, this.tacticalEnergy + 1);
          this.cardBanner = { text: ev.text, color: '#38BDF8', timer: 2.0 };
        }
        if (ev.type === 'goal') {
          const prefix = this.isPrologueMode
            ? (ev.team === 'home' && st.homeScore >= 4
                ? tr('md.goal_pro_win')
                : ev.team === 'home' && st.homeScore === 3
                ? tr('md.goal_pro_equalizer')
                : tr('md.goal_pro_prefix'))
            : (ev.narrativeTag === 'HATTRICK' ? tr('md.goal_hattrick') :
               ev.narrativeTag === 'LATE_WINNER' ? tr('md.goal_late') :
               ev.narrativeTag === 'BRACE' ? tr('md.goal_brace') : 'GOAL · ');
          const isMem =
            !this.isPrologueMode && (
              ev.narrativeTag === 'LATE_WINNER' ||
              ev.narrativeTag === 'HATTRICK' ||
              (ev.minute >= 85 && Math.abs(st.homeScore - st.awayScore) <= 1)
            );
          if (isMem) {
            this.memoryHighlightTimer = 2.8;
          }
          const isDirectExploitGoal = ev.team === this.userSide && ev.narrativeTag === 'SCOUT_EXPLOIT';
          const hasExploit = ev.team === this.userSide && !!this.scoutExploitLabel;
          const subTag = this.isPrologueMode
            ? undefined
            : isMem
            ? tr('md.goal_sub_mem')
            : isDirectExploitGoal
            ? tr('md.goal_sub_exploit', { label: this.scoutExploitLabel })
            : hasExploit
            ? tr('md.goal_sub_plan', { label: this.scoutExploitLabel })
            : undefined;
          const bannerDur = this.isPrologueMode ? 1.5 : 2.8;
          this.goalBanner = {
            text: `${prefix}${ev.playerName} (${ev.minute}')`,
            timer: bannerDur,
            maxTimer: bannerDur,
            team: ev.team,
            accent: THEME.GOLD_HOT,
            subTag,
          };
          this.goalFlashTimer = 1.4;
          this.goalScorePopTimer = 0.65;
          this.goalSheenTimer = 0.48;
          this.goalSheenTeam = ev.team;
          this.stadiumBowl.triggerGoal(ev.team === this.userSide ? THEME.GOLD_LIGHT : THEME.VERMILION);
          this.goalFlashSide = ev.pos.x > PITCH.HALF_X ? 'right' : 'left';
          this.pitchRipples.push({ x: ev.pos.x, y: ev.pos.y, color: THEME.LIME, timer: 0.9, maxTimer: 0.9, maxR: 38 });
          if (ev.team === this.userSide) {
            this.mangaCutIn.trigger({
              title: 'GOAL!!',
              subtitle: `${ev.playerName} (${ev.minute}')`,
              tag: prefix.replace(' · ', '') || tr('md.goal_tag_fallback'),
              accent: THEME.VERMILION,
            });
          }
          if (!this.isPrologueMode && ev.team !== this.userSide && this.v6Relics.has('comeback_gene')) {
            const myNow = this.userSide === 'home' ? st.homeScore : st.awayScore;
            const oppNow = this.userSide === 'home' ? st.awayScore : st.homeScore;
            if (myNow < oppNow) {
              const cgLv = this.v6RelicLevels.comeback_gene ?? 1;
              const tpGain = cgLv >= 3 ? 2 : 1;
              this.v6Tp += tpGain;
              if (cgLv >= 2 && this.engine) {
                this.engine.applyCommandCard(this.userSide, {
                  id: 'relic_comeback_gene_boost',
                  name: tr('md.relic_comeback_name', { lv: cgLv }),
                  durationMinutes: 12,
                  targetLine: 'ALL',
                  composureDelta: cgLv >= 3 ? 6 : 4,
                  shootingDelta: cgLv >= 3 ? 6 : 0,
                });
              }
              this.cardBanner = {
                text: tr('md.relic_comeback_banner', { lv: cgLv, tp: tpGain }),
                color: '#C084FC',
                timer: 2.6,
              };
            }
          }
          if (!this.isPrologueMode && delta <= 6) {
            this.goalReplay.scheduleGoalReplay({
              scorerName: ev.playerName,
              minute: ev.minute,
              team: ev.team,
              tag: prefix.replace(' · ', '') || tr('md.goal_tag_fallback'),
              homeScore: st.homeScore,
              awayScore: st.awayScore,
            });
          }
          if (ev.minute >= 80 && Math.abs(st.homeScore - st.awayScore) <= 1 && !this.isPaused && this.speedRamp.getUserTargetSpeed() >= 4) {
            this.speedRamp.triggerSoftInterrupt({
              kind: 'climax_goal',
              label: tr('md.climax_goal_lbl'),
              accent: '#FACC15',
              focusSec: 1.4,
              minute: ev.minute,
              team: ev.team,
            });
          }
          this.onGoalCallback?.(ev.team);
          if (this.isPrologueMode) {
            const capName = getPrologueCaptainName();
            if (ev.team === 'home') {
              if (st.homeScore === 1) {
                this.storyBeatBanner = {
                  speaker: tr('md.pro_beat1_spk'),
                  text: tr('md.pro_beat1_txt'),
                  color: '#38BDF8',
                  timer: 3.6,
                  maxTimer: 3.6,
                };
              } else if (st.homeScore === 2) {
                this.storyBeatBanner = {
                  speaker: tr('md.pro_beat2_spk'),
                  text: tr('md.pro_beat2_txt', { captain: capName }),
                  color: '#FBBF24',
                  timer: 3.8,
                  maxTimer: 3.8,
                };
              } else if (st.homeScore === 3) {
                this.storyBeatBanner = {
                  speaker: tr('md.pro_beat3_spk'),
                  text: tr('md.pro_beat3_txt'),
                  color: THEME.GOLD_LIGHT,
                  timer: 3.6,
                  maxTimer: 3.6,
                };
                this.onCelebrationBurst?.(640, 240, THEME.GOLD_LIGHT);
              } else if (st.homeScore >= 4) {
                this.storyBeatBanner = {
                  speaker: tr('md.pro_beat4_spk'),
                  text: tr('md.pro_beat4_txt'),
                  color: THEME.GOLD_HOT,
                  timer: 4.8,
                  maxTimer: 4.8,
                };
                this.onCelebrationBurst?.(500, 220, THEME.GOLD_LIGHT);
                this.onCelebrationBurst?.(780, 220, THEME.GREEN);
              }
            } else {
              if (st.awayScore === 2) {
                this.storyBeatBanner = {
                  speaker: tr('md.pro_beat_opp2_spk'),
                  text: tr('md.pro_beat_opp2_txt'),
                  color: '#FCA5A5',
                  timer: 3.2,
                  maxTimer: 3.2,
                };
              } else if (st.awayScore >= 3) {
                this.storyBeatBanner = {
                  speaker: tr('md.pro_beat_opp3_spk'),
                  text: tr('md.pro_beat_opp3_txt'),
                  color: '#EF4444',
                  timer: 3.6,
                  maxTimer: 3.6,
                };
              }
            }
          }
        } else if (ev.type === 'substitution' && this.isPrologueMode && (ev.playerId === 'prologue_vet_10' || ev.playerName.includes('\u6885\u5229\u7eb3') || ev.playerName.includes('\u6797\u950b') || ev.playerName.toLowerCase().includes('meledona'))) {
          this.storyBeatBanner = {
            speaker: tr('md.pro_sub_spk', { captain: getPrologueCaptainName() }),
            text: tr('md.pro_sub_txt'),
            color: THEME.GOLD_LIGHT,
            timer: 3.8,
            maxTimer: 3.8,
          };
          this.onCelebrationBurst?.(640, 320, THEME.GOLD_LIGHT);
        } else if (ev.type === 'substitution' && !this.isPrologueMode && ev.team === this.userSide) {
          if (this.v6Relics.has('super_bench')) {
            const sbLv = this.v6RelicLevels.super_bench ?? 1;
            if (sbLv >= 3 || st.minute >= 45) {
              this.v6Tp += 1;
              if (sbLv >= 2 && this.engine) {
                this.engine.applyCommandCard(this.userSide, {
                  id: 'relic_super_bench_boost',
                  name: tr('md.relic_superbench_name', { lv: sbLv }),
                  durationMinutes: 10,
                  targetLine: 'ATT',
                  shootingDelta: 4,
                });
              }
              this.cardBanner = {
                text: tr('md.relic_superbench_banner', { lv: sbLv }),
                color: '#4ADE80',
                timer: 2.2,
              };
            }
          }
        } else if (ev.type === 'shot') {
          this.pitchRipples.push({ x: ev.pos.x, y: ev.pos.y, color: '#FDE047', timer: 0.45, maxTimer: 0.45, maxR: 16 });
          this.onImpactCallback?.(2.0, 0.10);
        } else if (ev.type === 'miss' && (ev.text.includes('\u95e8\u67f1') || ev.text.includes('\u6a2a\u6881') || ev.text.includes('\u95e8\u6846') || ev.text.toLowerCase().includes('post') || ev.text.toLowerCase().includes('bar'))) {
          this.cardBanner = {
            text: tr('md.woodwork_banner', { player: ev.playerName, min: ev.minute }),
            color: '#FBBF24',
            timer: 2.0,
          };
        } else if (ev.type === 'save') {
          // V6 由引擎原子总线钩子统一处理门将扑救事件
          this.pitchRipples.push({ x: ev.pos.x, y: ev.pos.y, color: '#38BDF8', timer: 0.55, maxTimer: 0.55, maxR: 22 });
          this.onImpactCallback?.(3.2, 0.14);
          if (ev.level === 'important' || ev.level === 'critical' || (ev.xG ?? 0) >= 0.25 || ev.text.includes('\u795e\u6251') || ev.text.includes('\u70b9\u7403') || ev.text.toLowerCase().includes('save') || ev.text.toLowerCase().includes('penalty')) {
            this.goalBanner = {
              text: tr('md.save_banner', { player: ev.playerName, min: ev.minute }),
              timer: 2.3,
              maxTimer: 2.3,
              team: ev.team,
              accent: '#38BDF8',
            };
          }
        } else if (ev.type === 'injury') {
          this.goalBanner = {
            text: tr('md.injury_banner', { player: ev.playerName, min: ev.minute }),
            timer: 2.5,
            maxTimer: 2.5,
            team: ev.team,
            accent: '#FBBF24',
          };
        } else if (ev.type === 'foul' || ev.type === 'yellow_card' || ev.type === 'red_card') {
          this.pitchRipples.push({
            x: ev.pos.x,
            y: ev.pos.y,
            color: ev.type === 'red_card' ? '#EF4444' : '#FBBF24',
            timer: 0.55,
            maxTimer: 0.55,
            maxR: 18,
          });
          if (ev.type === 'red_card') {
            this.onImpactCallback?.(4.5, 0.22);
            this.goalBanner = {
              text: tr('md.red_banner', { player: ev.playerName, min: ev.minute }),
              timer: 2.8,
              maxTimer: 2.8,
              team: ev.team,
              accent: THEME.RED_LIGHT,
            };
            if (!this.isPrologueMode && delta <= 6) {
              this.speedRamp.triggerSoftInterrupt({
                kind: 'red_card',
                label: tr('md.red_lbl'),
                accent: THEME.RED_LIGHT,
                focusSec: 1.5,
                minute: ev.minute,
                team: ev.team,
              });
            }
          }
        }
        if (delta <= 6) {
          if (ev.type === 'goal') {
            SoundEngine.playGoalCheer();
            SoundEngine.pulseCrowd(1.0, 2.2);
            const goalVo =
              ev.narrativeTag === 'HATTRICK'
                ? 'vo_goal_hattrick'
                : ev.narrativeTag === 'LATE_WINNER'
                ? 'vo_goal_late'
                : ev.narrativeTag === 'BRACE'
                ? 'vo_goal_brace'
                : 'vo_goal';
            SoundEngine.playVoice(goalVo, 3500);
          } else if (ev.type === 'shot') {
            SoundEngine.playShot();
            SoundEngine.pulseCrowd(0.55, 0.9);
          } else if (ev.type === 'save') {
            SoundEngine.playSave();
            SoundEngine.pulseCrowd(0.7, 1.1);
            SoundEngine.playVoice('vo_save', 5000);
          } else if (ev.type === 'substitution') {
            SoundEngine.playSub();
          } else if ((ev.type === 'tackle' || ev.type === 'interception') && this.speedRamp.getUserTargetSpeed() <= 4) {
            SoundEngine.playTackle();
          } else if (ev.type === 'foul') SoundEngine.playWhistle('foul');
          else if (ev.type === 'yellow_card') {
            SoundEngine.playCard();
            SoundEngine.playVoice('vo_foul_yellow', 6000);
          } else if (ev.type === 'red_card') {
            SoundEngine.playCard();
            SoundEngine.pulseCrowd(0.8, 1.4);
            SoundEngine.playVoice('vo_card_red', 4000);
          } else if (ev.type === 'kickoff') {
            SoundEngine.playWhistle('kickoff');
            SoundEngine.playVoice('vo_kickoff', 10000);
          } else if (ev.type === 'halftime') SoundEngine.playWhistle('halftime');
          else if (ev.type === 'fulltime') {
            SoundEngine.playWhistle('fulltime');
            SoundEngine.stopCrowdAmbience();
          }
        }
      }
      if (delta > 6 && st.phase === 'full_time') {
        SoundEngine.playWhistle('fulltime');
        SoundEngine.stopCrowdAmbience();
      }
      this.lastEventCount = st.events.length;
    }

    // 60fps 平滑插值
    const lerp = 0.30;
    for (const p of st.players) {
      const cur = this.renderPlayers.get(p.id) || { x: p.pos.x, y: p.pos.y };
      cur.x += (p.pos.x - cur.x) * lerp;
      cur.y += (p.pos.y - cur.y) * lerp;
      this.renderPlayers.set(p.id, cur);
    }
    this.renderBall.x += (st.ball.pos.x - this.renderBall.x) * 0.45;
    this.renderBall.y += (st.ball.pos.y - this.renderBall.y) * 0.45;
    this.renderBall.z += (st.ball.pos.z - this.renderBall.z) * 0.45;
    if (st.ball.mode === 'shot' || st.ball.mode === 'pass') {
      this.ballTrail.push({ x: this.renderBall.x, y: this.renderBall.y });
      if (this.ballTrail.length > 8) this.ballTrail.shift();
    } else if (this.ballTrail.length > 0) {
      this.ballTrail.shift();
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    onMatchFinished: (result: MatchState) => void
  ): void {
    if (!this.engine) return;
    const st = this.engine.getState();

    const clubs = league.getState().clubs;
    const homeClub = clubs.find(c => c.name === st.homeName) || { id: 'club_star', primaryColor: THEME.RED, secondaryColor: '#FFFFFF' };
    const awayClub = clubs.find(c => c.name === st.awayName) || { id: 'club_iron', primaryColor: THEME.BLUE, secondaryColor: '#FFFFFF' };
    const { homeKit, awayKit } = resolveMatchKits(homeClub, awayClub);

    // 0. 满出血 16:9 正俯视球场碗底图层（完整保留 748×440 球场尺寸，垂直居中至 y=132 让南北看台与四角灯塔全貌入画）
    const PITCH_RECT = { x: 266, y: 132, w: 748, h: 440 };
    const FULL_BOWL_RECT = { x: VIEWPORT.left, y: VIEWPORT.top, w: VIEWPORT.w, h: VIEWPORT.h };
    ctx.fillStyle = '#0B1410';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    this.stadiumBowl.renderStaticBowl(ctx, FULL_BOWL_RECT, PITCH_RECT);

    // 1. 顶部左右分体式悬浮转播 HUD（中段 x=524..840 完全留空，完整露出北看台主看台与球场顶棚）
    const phaseShort =
      st.phase === 'first_half' ? tr('md.phase_1h') :
      st.phase === 'half_time' ? tr('md.phase_ht') :
      st.phase === 'second_half' ? tr('md.phase_2h') : tr('md.phase_ft');

    // 左上紧凑转播比分角标 (x: 14..544, y: 10..58)
    drawHudGlassPanel(ctx, 14, 10, 530, 48, { radius: 8, accentColor: THEME.LIME, deep: true });
    if (this.goalSheenTimer > 0) {
      const sp = 1 - this.goalSheenTimer / 0.48;
      const sheenCol = this.goalSheenTeam === 'home' ? homeKit.primary : awayKit.primary;
      const bandX = 14 - 110 + sp * (530 + 220);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(14, 10, 530, 48, 8);
      ctx.clip();
      ctx.globalAlpha = Math.sin(sp * Math.PI) * 0.55;
      ctx.fillStyle = sheenCol;
      ctx.beginPath();
      ctx.moveTo(bandX, 10);
      ctx.lineTo(bandX + 86, 10);
      ctx.lineTo(bandX + 54, 58);
      ctx.lineTo(bandX - 32, 58);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = Math.sin(sp * Math.PI) * 0.42;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(bandX + 34, 10);
      ctx.lineTo(bandX + 54, 10);
      ctx.lineTo(bandX + 22, 58);
      ctx.lineTo(bandX + 2, 58);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    const isLive = st.phase !== 'full_time' && !this.isPaused;
    ctx.fillStyle = st.phase === 'full_time' ? THEME.TX3 : this.isPaused ? THEME.BRASS : THEME.LIME;
    ctx.globalAlpha = isLive ? 0.6 + 0.4 * Math.sin(this.elapsedSec * 5) : 0.95;
    ctx.beginPath();
    ctx.arc(28, 34, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const clockTxt = st.phase === 'half_time' || st.phase === 'full_time' ? phaseShort : `${phaseShort} ${st.minute}'`;
    drawText(ctx, clockTxt, 38, 34, { size: 14, bold: true, color: THEME.LIME, mono: true, rawSize: true });
    const wInfo = WEATHER_INFO[st.weather ?? 'sunny'];
    drawBadge(ctx, 98, 23, 68, 22, wInfo.label, 'rgba(10, 22, 18, 0.85)', wInfo.color);

    ctx.fillStyle = homeKit.primary;
    ctx.fillRect(172, 19, 4, 30);
    drawClubCrest(ctx, 190, 34, 12, homeClub);
    const homeLabel = fitText(ctx, st.homeName + (this.userSide === 'home' ? tr('md.me_tag') : ''), 92, 13.5, true, true);
    drawText(ctx, homeLabel, 298, 34, {
      size: 13.5,
      bold: true,
      align: 'right',
      color: this.userSide === 'home' ? THEME.LIME : THEME.TX1,
      rawSize: true,
    });

    const scorePop = this.goalScorePopTimer > 0 ? 1 + 0.14 * Math.sin((this.goalScorePopTimer / 0.65) * Math.PI) : 1;
    ctx.save();
    ctx.translate(344, 34);
    ctx.scale(scorePop, scorePop);
    ctx.translate(-344, -34);
    drawPrintCard(ctx, 304, 14, 80, 40, {
      paper: true,
      radius: 5,
      shadowOffset: 2,
      strokeColor: this.goalScorePopTimer > 0 ? THEME.VERMILION : THEME.INK_LINE,
      lineWidth: 2,
    });
    drawText(ctx, `${st.homeScore}:${st.awayScore}`, 344, 34, {
      size: 25,
      bold: true,
      italic: true,
      align: 'center',
      color: this.goalScorePopTimer > 0 ? THEME.VERMILION : THEME.PAPER_INK,
      mono: true,
      rawSize: true,
    });
    ctx.restore();

    const awayLabel = fitText(ctx, st.awayName + (this.userSide === 'away' ? tr('md.me_tag') : ''), 92, 13.5, true, true);
    drawText(ctx, awayLabel, 390, 34, {
      size: 13.5,
      bold: true,
      align: 'left',
      color: this.userSide === 'away' ? THEME.LIME : THEME.TX1,
      rawSize: true,
    });
    drawClubCrest(ctx, 516, 34, 12, awayClub);
    ctx.fillStyle = awayKit.primary;
    ctx.fillRect(532, 19, 4, 30);

    // 右上紧凑播控与数据切换胶囊 (x: 840..1266, y: 10..58)
    drawHudGlassPanel(ctx, 840, 10, 426, 48, { radius: 8, accentColor: THEME.BRASS, deep: true });
    drawButton(ctx, hits, 848, 14, 70, 40, SoundEngine.getAudioModeLabel(), () => {
      SoundEngine.cycleAudioMode();
    }, { variant: 'ghost', fontSize: 12, icon: SoundEngine.muted ? 'sound_off' : 'sound_on' });

    if (st.phase === 'full_time') {
      drawButton(ctx, hits, 924, 14, 72, 40, this.hudDataExpanded ? tr('md.btn_collapse') : tr('md.btn_data'), () => {
        this.hudDataExpanded = !this.hudDataExpanded;
      }, { active: this.hudDataExpanded, variant: 'ghost', fontSize: 12.5 });
      drawButton(ctx, hits, 1002, 14, 256, 40, this.isPrologueMode ? tr('md.btn_pro_trophy') : tr('md.btn_ft_recap'), () => {
        if (this.isPrologueMode) {
          this.openPrologueCoronationModal();
        } else {
          onMatchFinished(st);
        }
      }, { variant: 'gold', fontSize: 13.5 });
    } else if (this.isPrologueMode) {
      const capX = 924;
      const capY = 14;
      const capW = 122;
      const capH = 40;
      drawRoundRect(ctx, capX, capY, capW, capH, 6, 'rgba(14, 32, 25, 0.85)', THEME.HUD_BORDER, 1.5);
      const hovPause = hits.isHovered(capX, capY, 62, capH);
      drawText(ctx, this.isPaused ? tr('md.btn_resume') : tr('md.btn_pause'), capX + 31, capY + 20, {
        size: 12.5,
        bold: true,
        color: this.isPaused ? THEME.LIME : hovPause ? THEME.TX1 : THEME.PAPER_CREAM,
        align: 'center',
        rawSize: true,
      });
      ctx.fillStyle = THEME.HUD_BORDER;
      ctx.fillRect(capX + 62, capY + 6, 1.5, capH - 12);
      drawText(ctx, '2x', capX + 92, capY + 20, {
        size: 13,
        bold: true,
        color: THEME.BRASS,
        align: 'center',
        mono: true,
        rawSize: true,
      });
      hits.addTouchTarget(capX, capY, 62, capH, () => {
        SoundEngine.playClick();
        this.isPaused = !this.isPaused;
      });
      drawButton(ctx, hits, 1052, 14, 72, 40, this.hudDataExpanded ? tr('md.btn_collapse') : tr('md.btn_data'), () => {
        this.hudDataExpanded = !this.hudDataExpanded;
      }, { active: this.hudDataExpanded, variant: 'ghost', fontSize: 12.5 });
      drawBadge(ctx, 1130, 20, 128, 28, tr('md.badge_pro_live'), THEME.BG_PITCH_ALT, THEME.LIME);
    } else {
      // 紧凑播控胶囊（暂停 | 倍速）
      const capX = 924;
      const capY = 14;
      const capW = 122;
      const capH = 40;
      drawRoundRect(ctx, capX, capY, capW, capH, 6, 'rgba(14, 32, 25, 0.85)', THEME.HUD_BORDER, 1.5);
      const hovPause = hits.isHovered(capX, capY, 62, capH);
      const hovSpd = hits.isHovered(capX + 62, capY, 60, capH);
      drawText(ctx, this.isPaused ? tr('md.btn_resume') : tr('md.btn_pause'), capX + 31, capY + 20, {
        size: 12.5,
        bold: true,
        color: this.isPaused ? THEME.LIME : hovPause ? THEME.TX1 : THEME.PAPER_CREAM,
        align: 'center',
        rawSize: true,
      });
      ctx.fillStyle = THEME.HUD_BORDER;
      ctx.fillRect(capX + 62, capY + 6, 1.5, capH - 12);
      const targetSpd = this.speedRamp.getUserTargetSpeed();
      const isRamping = this.speedRamp.isRampingOrFocusing();
      const spdLabel = this.goalReplay.isPlaying()
        ? '0.6x'
        : isRamping
        ? `${this.speedRamp.getEffectiveSpeed().toFixed(1)}x`
        : `${targetSpd}x▾`;
      drawText(ctx, spdLabel, capX + 92, capY + 20, {
        size: 13,
        bold: true,
        color: this.goalReplay.isPlaying() ? THEME.RED_LIGHT : isRamping ? THEME.LIME : hovSpd ? THEME.TX1 : THEME.BRASS,
        align: 'center',
        mono: true,
        rawSize: true,
      });
      hits.addTouchTarget(capX, capY, 62, capH, () => {
        SoundEngine.playClick();
        this.isPaused = !this.isPaused;
      });
      hits.addTouchTarget(capX + 62, capY, 60, capH, () => {
        SoundEngine.playClick();
        if (this.goalReplay.isPlaying()) {
          this.goalReplay.skip();
          this.replayBallTrail = [];
        }
        this.speedRamp.cycleUserTargetSpeed();
      });

      drawButton(ctx, hits, 1052, 14, 72, 40, this.hudDataExpanded ? tr('md.btn_collapse') : tr('md.btn_data'), () => {
        this.hudDataExpanded = !this.hudDataExpanded;
      }, { active: this.hudDataExpanded, variant: 'ghost', fontSize: 12.5 });

      // 覆盖 (1152, 42) 兼容自动化测试热区；视觉降级为次级按钮「助教托管」并自动执行赛前手牌与绝技脚本
      drawButton(ctx, hits, 1130, 14, 128, 40, tr('md.btn_sim'), () => {
        this.runAutoCoachToFullTime();
      }, { variant: 'ghost', icon: 'play', fontSize: 13 });
    }

    // 2. 左侧文字直播（默认折叠为左下 2 行悬浮战报条，西看台 100% 透出；按 Tab 或点[数据]展开完整半透明抽屉）
    const nonPassEvents = st.events.filter(e => e.type !== 'pass');
    if (this.hudDataExpanded) {
      drawHudGlassPanel(ctx, 12, 66, 204, 642, { radius: 8, accentColor: THEME.BRASS, deep: true });
      ctx.save();
      ctx.fillStyle = st.phase === 'full_time' ? THEME.TX3 : THEME.VERMILION;
      ctx.globalAlpha = st.phase === 'full_time' ? 0.65 : 0.65 + 0.35 * Math.sin(this.elapsedSec * 4.5);
      ctx.beginPath();
      ctx.arc(26, 86, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawText(ctx, tr('md.comm_title'), 38, 86, { size: 14, bold: true, color: THEME.BRASS, rawSize: true });
      drawButton(ctx, hits, 156, 74, 52, 24, tr('md.btn_collapse'), () => {
        this.hudDataExpanded = false;
      }, { variant: 'ghost', fontSize: 12 });

      const events = nonPassEvents.slice(-9).reverse();
      const commLineH = 21;
      let cy = 108;
      for (const ev of events) {
        const isGoal = ev.type === 'goal';
        const isSub = ev.type === 'substitution';
        const isRed = ev.type === 'red_card';
        const isYellow = ev.type === 'yellow_card';
        const isShot = ev.type === 'shot';
        const isSave = ev.type === 'save';
        const isMomentum = ev.narrativeTag === 'MOMENTUM';
        const isLull = ev.narrativeTag === 'LULL';
        const isHighlighted = isGoal || isRed || isYellow || isSub || isMomentum;

        const textCol =
          isGoal ? THEME.LIME :
          isRed ? '#FCA5A5' :
          isYellow ? '#FDE047' :
          isMomentum ? '#7DD3FC' :
          isSub ? THEME.LIME :
          isShot || isSave ? THEME.TX1 :
          isLull ? THEME.TX3 : THEME.TX2;

        const accentCol =
          isGoal ? THEME.BRASS :
          isRed ? THEME.VERMILION :
          isYellow ? '#FACC15' :
          isSub ? THEME.LIME :
          isMomentum ? '#38BDF8' :
          isShot ? '#FDE047' :
          isSave ? '#38BDF8' :
          isLull ? THEME.TX3 :
          ev.team === 'home' ? homeKit.primary : awayKit.primary;

        const wrapX = isHighlighted ? 64 : 52;
        const wrapW = isHighlighted ? 140 : 152;
        const lines = wrapTextLines(ctx, ev.text, wrapW, 13.5, isGoal || isMomentum, 4, true);
        const boxH = Math.max(30, lines.length * commLineH + 10);
        if (cy + boxH > 700) break;

        if (isGoal) {
          drawRoundRect(ctx, 18, cy, 192, boxH, 6, 'rgba(22, 53, 41, 0.85)', THEME.BRASS, 1.8);
          ctx.fillStyle = THEME.BRASS;
          ctx.fillRect(19, cy + 4, 4, boxH - 8);
        } else if (isRed || isYellow || isSub || isMomentum) {
          drawRoundRect(ctx, 18, cy, 192, boxH, 5, 'rgba(14, 32, 25, 0.78)', accentCol, 1.4);
          ctx.fillStyle = accentCol;
          ctx.fillRect(19, cy + 4, 4, boxH - 8);
        }

        drawText(ctx, `${ev.minute}'`, 24, cy + 13, {
          size: 11.5,
          bold: true,
          color: accentCol,
          mono: true,
          rawSize: true,
        });

        if (isGoal) {
          drawIcon(ctx, 'ball', 54, cy + 13, 11.5, THEME.BRASS);
        } else if (isRed || isYellow) {
          drawRoundRect(ctx, 49, cy + 6, 8, 12, 1.5, isRed ? THEME.VERMILION : '#FACC15', THEME.INK_LINE, 1);
        } else if (isSub) {
          drawIcon(ctx, 'refresh', 54, cy + 13, 11.5, THEME.LIME);
        } else if (isMomentum) {
          drawIcon(ctx, 'bolt', 54, cy + 13, 11.5, '#38BDF8');
        }

        ctx.font = `${isGoal || isMomentum ? 'bold ' : ''}13.5px ${THEME.FONT_FAMILY}`;
        ctx.fillStyle = textCol;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        for (let li = 0; li < lines.length; li++) {
          ctx.fillText(lines[li], wrapX, cy + 5 + li * commLineH);
        }

        cy += boxH + 6;
      }
    } else {
      // 默认沉浸态：左上极简悬浮实时战报胶囊（x: 14..244, y: 66..152），与右上数据统计胶囊（x: 1036..1266, y: 66..152）一左一右严格对称
      drawHudGlassPanel(ctx, 14, 66, 230, 86, { radius: 8, accentColor: THEME.VERMILION });
      ctx.save();
      ctx.fillStyle = st.phase === 'full_time' ? THEME.TX3 : THEME.VERMILION;
      ctx.globalAlpha = st.phase === 'full_time' ? 0.65 : 0.65 + 0.35 * Math.sin(this.elapsedSec * 4.5);
      ctx.beginPath();
      ctx.arc(26, 81, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawText(ctx, tr('md.comm_mini_title'), 36, 81, { size: 12.5, bold: true, color: THEME.BRASS, rawSize: true });
      drawButton(ctx, hits, 162, 70, 74, 22, tr('md.btn_expand_tab'), () => {
        this.hudDataExpanded = true;
      }, { variant: 'ghost', fontSize: 12 });

      const miniEvents = nonPassEvents.slice(-2).reverse();
      let my = 97;
      if (miniEvents.length === 0) {
        drawText(ctx, tr('md.comm_waiting'), 24, 120, { size: 12, color: THEME.TX2, rawSize: true });
      } else {
        for (const ev of miniEvents) {
          const availLines = Math.floor((148 - my) / 15);
          if (availLines <= 0) break;
          const isGoal = ev.type === 'goal';
          const accentCol = isGoal ? THEME.BRASS : ev.team === 'home' ? homeKit.primary : awayKit.primary;
          drawText(ctx, `${ev.minute}'`, 22, my + 7, { size: 11.5, bold: true, color: accentCol, mono: true, rawSize: true });
          const lines = wrapTextLines(ctx, ev.text, 186, 12, isGoal, Math.min(2, availLines), true);
          ctx.font = `${isGoal ? 'bold ' : ''}12px ${THEME.FONT_FAMILY}`;
          ctx.fillStyle = isGoal ? THEME.LIME : THEME.TX1;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          for (let li = 0; li < lines.length; li++) {
            ctx.fillText(lines[li], 48, my + li * 15);
          }
          my += Math.max(20, lines.length * 15 + 5);
        }
      }
    }

    // 3. 中央 2D 全尺寸球场交互坐标映射（底图已在 Layer 0 满出血绘制并 1:1 贴合 PITCH_RECT）
    const toScreen = (px: number, py: number) => ({
      x: PITCH_RECT.x + (px / PITCH.LENGTH) * PITCH_RECT.w,
      y: PITCH_RECT.y + (py / PITCH.WIDTH) * PITCH_RECT.h,
    });
    const toPitch = (sx: number, sy: number) => ({
      x: Math.max(3, Math.min(PITCH.LENGTH - 3, ((sx - PITCH_RECT.x) / PITCH_RECT.w) * PITCH.LENGTH)),
      y: Math.max(3, Math.min(PITCH.WIDTH - 3, ((sy - PITCH_RECT.y) / PITCH_RECT.h) * PITCH.WIDTH)),
    });

    if (this.selectedPitchPlayerId && st.phase !== 'full_time') {
      hits.add(PITCH_RECT.x, PITCH_RECT.y, PITCH_RECT.w, PITCH_RECT.h, () => {
        const pt = toPitch(hits.hoverX, hits.hoverY);
        const selP = st.players.find(pl => pl.id === this.selectedPitchPlayerId);
        if (selP && this.engine!.setPlayerPitchTarget(this.userSide, selP.id, pt.x, pt.y)) {
          this.cardBanner = {
            text: tr('md.pos_nudge_banner', { name: selP.name, role: selP.role }),
            color: '#38BDF8',
            timer: 1.8,
          };
          SoundEngine.playClick();
        }
        this.selectedPitchPlayerId = null;
      });
    }

    const goalH = (7.32 / PITCH.WIDTH) * PITCH_RECT.h;
    const goalTop = PITCH_RECT.y + (PITCH_RECT.h - goalH) / 2;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 0.7;
    for (let ny = goalTop + 4; ny < goalTop + goalH; ny += 5) {
      ctx.beginPath();
      ctx.moveTo(PITCH_RECT.x - 6, ny);
      ctx.lineTo(PITCH_RECT.x, ny);
      ctx.moveTo(PITCH_RECT.x + PITCH_RECT.w, ny);
      ctx.lineTo(PITCH_RECT.x + PITCH_RECT.w + 6, ny);
      ctx.stroke();
    }
    ctx.restore();

    if (this.goalFlashTimer > 0 && this.goalFlashSide) {
      const gx = this.goalFlashSide === 'left' ? PITCH_RECT.x - 3 : PITCH_RECT.x + PITCH_RECT.w + 3;
      const gy = PITCH_RECT.y + PITCH_RECT.h / 2;
      const p = 1 - this.goalFlashTimer / 1.4;
      const alpha = Math.max(0, 1 - p);
      ctx.save();
      ctx.strokeStyle = `rgba(250, 204, 21, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.strokeRect(this.goalFlashSide === 'left' ? PITCH_RECT.x - 6 : PITCH_RECT.x + PITCH_RECT.w, gy - goalH / 2, 6, goalH);
      ctx.beginPath();
      ctx.arc(gx, gy, 12 + p * 46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    for (const rp of this.pitchRipples) {
      const sp = toScreen(rp.x, rp.y);
      const prog = 1 - rp.timer / rp.maxTimer;
      const alpha = Math.max(0, 1 - prog);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 4 + prog * rp.maxR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }


    // 进球回放帧（激活时球场圆点、足球与轨迹切换为 0.6x 慢放插值帧）
    const replayFrame = this.goalReplay.getInterpolatedFrame();
    const activeTrail = replayFrame ? this.replayBallTrail : this.ballTrail;

    // 足球轨迹残影
    if (activeTrail.length > 1) {
      for (let ti = 0; ti < activeTrail.length; ti++) {
        const tp = toScreen(activeTrail[ti].x, activeTrail[ti].y);
        const alpha = ((ti + 1) / activeTrail.length) * (replayFrame ? 0.55 : 0.35);
        ctx.fillStyle = replayFrame ? `rgba(248, 113, 113, ${alpha.toFixed(2)})` : `rgba(250, 204, 21, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, 2 + (ti / activeTrail.length) * (replayFrame ? 3.2 : 2.5), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const pickGkColors = (homeHex: string, awayHex: string): [string, string] => {
      const candidates = ['#FACC15', '#E2E8F0', '#A855F7', '#EC4899', '#14B8A6'];
      const safe = candidates.filter(c => colorDistance(c, homeHex) > 160 && colorDistance(c, awayHex) > 160);
      if (safe.length >= 2) return [safe[0], safe[1]];
      const ranked = [...candidates].sort(
        (a, b) => Math.min(colorDistance(b, homeHex), colorDistance(b, awayHex)) - Math.min(colorDistance(a, homeHex), colorDistance(a, awayHex))
      );
      return [ranked[0], ranked[1] ?? ranked[0]];
    };
    const [homeGkColor, awayGkColor] = pickGkColors(homeKit.primary, awayKit.primary);

    // 战术切换幽灵站位环与虚线位移指引（1.6s 淡出）
    if (this.tacticGhostTimer > 0) {
      const alpha = Math.min(1, this.tacticGhostTimer / 0.8) * 0.65;
      ctx.save();
      ctx.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]);
      for (const p of st.players) {
        if (p.team !== this.userSide || p.redCard) continue;
        const target = this.tacticGhostTargets.get(p.id);
        if (!target) continue;
        const rp = this.renderPlayers.get(p.id) || p.pos;
        const sp = toScreen(rp.x, rp.y);
        const tp = toScreen(target.x, target.y);
        if (Math.hypot(tp.x - sp.x, tp.y - sp.y) > 8) {
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y);
          ctx.lineTo(tp.x, tp.y);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, 8, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // V6 2D 球场三区战术光幕预览 & 2秒拍板光幕+阵型线箭头（正式赛与序章共用）
    {
      const uDir = this.userSide === 'home' ? st.homeAttackDir : (st.homeAttackDir === 1 ? -1 : 1);
      const getZoneRect = (z: 'ATT' | 'MID' | 'DEF') => {
        const thirdW = PITCH_RECT.w / 3;
        if (z === 'MID') return { x: PITCH_RECT.x + thirdW, w: thirdW };
        const isRight = (z === 'ATT' && uDir === 1) || (z === 'DEF' && uDir === -1);
        return { x: isRight ? PITCH_RECT.x + thirdW * 2 : PITCH_RECT.x, w: thirdW };
      };
      if (this.v6HoveredZone) {
        const zr = getZoneRect(this.v6HoveredZone);
        const hCol = this.v6HoveredZone === 'ATT' ? 'rgba(244,63,94,0.16)' : this.v6HoveredZone === 'MID' ? 'rgba(56,189,248,0.16)' : 'rgba(34,197,94,0.16)';
        const bCol = this.v6HoveredZone === 'ATT' ? '#F43F5E' : this.v6HoveredZone === 'MID' ? '#38BDF8' : '#22C55E';
        ctx.save();
        ctx.fillStyle = hCol;
        ctx.fillRect(zr.x, PITCH_RECT.y, zr.w, PITCH_RECT.h);
        ctx.strokeStyle = bCol;
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 5]);
        ctx.strokeRect(zr.x + 2, PITCH_RECT.y + 2, zr.w - 4, PITCH_RECT.h - 4);
        ctx.restore();
      }
      for (const cur of this.v6ZoneCurtains) {
        const zr = getZoneRect(cur.zone);
        const p = Math.max(0, Math.min(1, cur.timer / cur.maxTimer));
        const baseCol = cur.tendency === 'ATK' ? '#F43F5E' : '#22C55E';
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 1.3);
        ctx.fillStyle = cur.tendency === 'ATK' ? 'rgba(244, 63, 94, 0.22)' : 'rgba(34, 197, 94, 0.22)';
        ctx.fillRect(zr.x, PITCH_RECT.y, zr.w, PITCH_RECT.h);
        ctx.strokeStyle = baseCol;
        ctx.lineWidth = 2.6;
        ctx.strokeRect(zr.x + 2, PITCH_RECT.y + 2, zr.w - 4, PITCH_RECT.h - 4);
        if (cur.lineShift && cur.lineShift !== 0) {
          const arrowDir = cur.lineShift > 0 ? uDir : -uDir;
          const lineX = zr.x + zr.w * 0.5;
          ctx.strokeStyle = THEME.GOLD_HOT;
          ctx.lineWidth = 2.2;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(lineX, PITCH_RECT.y + 30);
          ctx.lineTo(lineX, PITCH_RECT.y + PITCH_RECT.h - 30);
          ctx.stroke();
          ctx.setLineDash([]);
          for (let ay = PITCH_RECT.y + 90; ay <= PITCH_RECT.y + PITCH_RECT.h - 90; ay += 95) {
            const tipX = lineX + arrowDir * 28;
            ctx.beginPath();
            ctx.moveTo(lineX, ay);
            ctx.lineTo(tipX, ay);
            ctx.lineTo(tipX - arrowDir * 8, ay - 6);
            ctx.moveTo(tipX, ay);
            ctx.lineTo(tipX - arrowDir * 8, ay + 6);
            ctx.stroke();
          }
        }
        if (cur.dualOverlap) {
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 2.4;
          [PITCH_RECT.y + 36, PITCH_RECT.y + PITCH_RECT.h - 36].forEach(wy => {
            const sx = zr.x + (uDir === 1 ? 16 : zr.w - 16);
            const ex = zr.x + (uDir === 1 ? zr.w - 16 : 16);
            ctx.beginPath();
            ctx.moveTo(sx, wy);
            ctx.lineTo(ex, wy);
            ctx.stroke();
          });
        }
        const curBadgeW = Math.min(zr.w - 10, 236);
        drawBadge(ctx, zr.x + (zr.w - curBadgeW) / 2, PITCH_RECT.y + 38, curBadgeW, 26, cur.label, THEME.BG_DEEP, THEME.LIME);
        ctx.restore();
      }
    }

    // 球场实景战术投影 VFX（始终置于 FM 球员圆点下方，绝不遮挡圆点）
    for (const vfx of this.pitchTacticalVfx) {
      const p = Math.max(0, Math.min(1, vfx.timer / vfx.maxTimer));
      ctx.save();
      ctx.globalAlpha = Math.min(1, p * 1.45);
      if (vfx.kind === 'triangle' && vfx.points && vfx.points.length >= 2) {
        const sPts = vfx.points.map(pt => toScreen(pt.x, pt.y));
        ctx.strokeStyle = vfx.color;
        ctx.lineWidth = 2.4;
        ctx.setLineDash([8, 5]);
        ctx.lineDashOffset = -(1 - p) * 60;
        ctx.beginPath();
        ctx.moveTo(sPts[0].x, sPts[0].y);
        for (let i = 1; i < sPts.length; i++) ctx.lineTo(sPts[i].x, sPts[i].y);
        if (sPts.length >= 3) ctx.closePath();
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
        ctx.fill();
      } else if (vfx.kind === 'press_ring') {
        const sc = toScreen(vfx.x, vfx.y);
        const rad = 18 + p * 54;
        ctx.strokeStyle = vfx.color;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(sc.x, sc.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sc.x, sc.y, Math.max(12, rad * 0.56), 0, Math.PI * 2);
        ctx.stroke();
      } else if (vfx.kind === 'def_wall') {
        const sc = toScreen(vfx.x, PITCH.HALF_Y);
        const wallH = 110;
        ctx.strokeStyle = THEME.INK_LINE;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(sc.x, sc.y - wallH / 2);
        ctx.lineTo(sc.x, sc.y + wallH / 2);
        ctx.stroke();
        ctx.strokeStyle = vfx.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(sc.x, sc.y - wallH / 2);
        ctx.lineTo(sc.x, sc.y + wallH / 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
        ctx.fillRect(sc.x - 10, sc.y - wallH / 2, 20, wallH);
      } else if (vfx.kind === 'ult_wave') {
        const sc = toScreen(vfx.x, vfx.y);
        const waveR = 30 + (1 - p) * 260;
        ctx.strokeStyle = vfx.color;
        ctx.lineWidth = 3 * p;
        ctx.beginPath();
        ctx.arc(sc.x, sc.y, waveR, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 赛前推演粉笔主攻走廊（仅开球与四赛段初段 3.2s 淡淡扫过，随后自动淡出）
    if (!this.isPrologueMode && this.scoutCorridorTimer > 0 && st.scoutExploit?.targetFlank) {
      const uDir = this.userSide === 'home' ? st.homeAttackDir : (st.homeAttackDir === 1 ? -1 : 1);
      const alpha = Math.min(1, this.scoutCorridorTimer / 0.85) * 0.42;
      const flank = st.scoutExploit.targetFlank;
      const yTop = flank === 'left' ? 4 : flank === 'right' ? PITCH.WIDTH - 22 : PITCH.HALF_Y - 11;
      const yBot = flank === 'left' ? 22 : flank === 'right' ? PITCH.WIDTH - 4 : PITCH.HALF_Y + 11;
      const xStart = uDir === 1 ? 38 : PITCH.LENGTH - 38;
      const xEnd = uDir === 1 ? PITCH.LENGTH - 12 : 12;
      const pTL = toScreen(Math.min(xStart, xEnd), yTop);
      const pBR = toScreen(Math.max(xStart, xEnd), yBot);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(248, 113, 113, 0.16)';
      ctx.fillRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y);
      ctx.strokeStyle = 'rgba(254, 202, 202, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(pTL.x + 1, pTL.y + 1, pBR.x - pTL.x - 2, pBR.y - pTL.y - 2);
      ctx.setLineDash([]);
      const midY = (pTL.y + pBR.y) / 2;
      const sweep = ((this.elapsedSec * 1.4) % 1);
      for (let ci = 0; ci < 3; ci++) {
        const frac = ((ci / 3) + sweep * 0.33) % 1;
        const ax = uDir === 1 ? pTL.x + 20 + frac * (pBR.x - pTL.x - 40) : pBR.x - 20 - frac * (pBR.x - pTL.x - 40);
        ctx.beginPath();
        ctx.moveTo(ax - uDir * 8, midY - 7);
        ctx.lineTo(ax, midY);
        ctx.lineTo(ax - uDir * 8, midY + 7);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 默契连线：普通默契淡蓝短虚线；黄金搭档金色弧线光效
    for (const lk of this.chemGroundLinks) {
      const a = toScreen(lk.x1, lk.y1);
      const b = toScreen(lk.x2, lk.y2);
      const ratio = Math.max(0, Math.min(1, lk.timer / lk.maxTimer));
      ctx.save();
      if (lk.isGoldenPair) {
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const curveLift = Math.min(28, dist * 0.22);
        const cx = mx - (dy / dist) * curveLift;
        const cy = my + (dx / dist) * curveLift;
        ctx.globalAlpha = ratio * 0.38;
        ctx.strokeStyle = THEME.GOLD_HOT;
        ctx.lineWidth = 5.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(cx, cy, b.x, b.y);
        ctx.stroke();
        ctx.globalAlpha = ratio * 0.92;
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(cx, cy, b.x, b.y);
        ctx.stroke();
      } else {
        ctx.globalAlpha = ratio * 0.58;
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    const activeUserBuffs = (st.activeBuffs || []).filter(b => b.team === this.userSide);

    // 标准 FM 圆点双通道渲染：Pass 1 画圆点/光环/体能条，Pass 2 做位置标签碰撞避让
    const replayMap = replayFrame ? new Map(replayFrame.players.map(rp => [rp.id, rp])) : null;
    const pitchEntries = st.players
      .filter(p => !(replayMap?.get(p.id)?.redCard ?? p.redCard))
      .map(p => {
        const rs = replayMap?.get(p.id);
        if (rs) {
          return {
            p: {
              ...p,
              pos: { x: rs.x, y: rs.y },
              vel: { x: rs.vx, y: rs.vy },
              hasBall: rs.hasBall,
              yellowCards: rs.yellowCards,
              subbedIn: rs.subbedIn,
              fitness: rs.fitness,
            },
            sp: toScreen(rs.x, rs.y),
          };
        }
        const rp = this.renderPlayers.get(p.id) || p.pos;
        return { p, sp: toScreen(rp.x, rp.y) };
      });

    const drawOrder = [...pitchEntries].sort((a, b) => {
      const pa = (this.selectedPitchPlayerId === a.p.id ? 2 : 0) + (a.p.hasBall ? 1 : 0);
      const pb = (this.selectedPitchPlayerId === b.p.id ? 2 : 0) + (b.p.hasBall ? 1 : 0);
      if (pa !== pb) return pa - pb;
      return a.sp.y - b.sp.y;
    });

    const weakTargetIds = !this.isPrologueMode && st.scoutExploit ? st.scoutExploit.targetPlayerIds : [];
    for (const { p, sp } of drawOrder) {
      const isPitchSel = this.selectedPitchPlayerId === p.id;
      if (isPitchSel) {
        ctx.save();
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      // 对手被推演锁定的薄弱球员：脚下克制红虚线靶环（平时 0.35 透明，持球/被击穿瞬间脉冲高亮，零常驻文字）
      if (p.team !== this.userSide && weakTargetIds.includes(p.id)) {
        const flashT = this.scoutTargetFlashMap.get(p.id) ?? 0;
        const isHot = p.hasBall || flashT > 0;
        const pulse = isHot ? 0.85 + 0.15 * Math.sin(this.elapsedSec * 14) : 0.35;
        const ringR = isHot ? 15.5 + (flashT > 0 ? Math.sin(flashT * 10) * 1.5 : 0) : 14;
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = isHot ? THEME.RED_LIGHT : '#EF4444';
        ctx.lineWidth = isHot ? 2.1 : 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, ringR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        if (isHot) {
          const tick = 4;
          ctx.beginPath();
          ctx.moveTo(sp.x - ringR - tick, sp.y); ctx.lineTo(sp.x - ringR + 1, sp.y);
          ctx.moveTo(sp.x + ringR - 1, sp.y); ctx.lineTo(sp.x + ringR + tick, sp.y);
          ctx.moveTo(sp.x, sp.y - ringR - tick); ctx.lineTo(sp.x, sp.y - ringR + 1);
          ctx.moveTo(sp.x, sp.y + ringR - 1); ctx.lineTo(sp.x, sp.y + ringR + tick);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (p.team === this.userSide && activeUserBuffs.length > 0) {
        const pLine = this.getLineOfRole(p.role);
        const buffed = activeUserBuffs.some(b => {
          const tl = b.effect.targetLine ?? 'ALL';
          return tl === 'ALL' || tl === pLine;
        });
        if (buffed) {
          ctx.save();
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 14.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
      if (p.hasBall) {
        const pulseR = 14 + Math.sin(this.elapsedSec * 7) * 1.4;
        const halo = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, 20);
        halo.addColorStop(0, 'rgba(250, 204, 21, 0.34)');
        halo.addColorStop(1, 'rgba(250, 204, 21, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 20, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = THEME.GOLD_LIGHT;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, pulseR, 0, Math.PI * 2);
        ctx.stroke();
      }

      const teamKit = p.team === 'home' ? homeKit : awayKit;
      const kitColor = p.role === 'GK' ? (p.team === 'home' ? homeGkColor : awayGkColor) : teamKit.primary;
      const trimColor = p.role === 'GK' ? teamKit.primary : teamKit.secondary;
      const isLightKit = isLightHex(kitColor);
      const dotR = p.role === 'GK' ? 14.5 : 13.5;

      // P6-7 统一球员微动效状态（待机呼吸 + 奔跑草屑尘土 + 急停惯性前倾）
      const speedMag = Math.hypot(p.vel.x, p.vel.y);
      let ms = this.playerMotionState.get(p.id);
      if (!ms) {
        const seed = p.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
        ms = { prevSpeed: speedMag, stopLeanTimer: 0, stopDirX: 0, stopDirY: 0, dustCooldown: 0, phase: (seed % 31) * 0.2 };
        this.playerMotionState.set(p.id, ms);
      }
      if (ms.prevSpeed > 3.6 && speedMag < 1.2 && ms.stopLeanTimer <= 0) {
        ms.stopLeanTimer = 0.22;
        const inv = 1 / Math.max(0.01, ms.prevSpeed);
        ms.stopDirX = p.vel.x * inv;
        ms.stopDirY = p.vel.y * inv;
      }
      if (ms.stopLeanTimer > 0) ms.stopLeanTimer = Math.max(0, ms.stopLeanTimer - 1 / 60);
      if (ms.dustCooldown > 0) ms.dustCooldown = Math.max(0, ms.dustCooldown - 1 / 60);
      ms.prevSpeed = speedMag;

      // 朝向小三角与高速冲刺尾迹（带速度滞回死区与平滑角插值，彻底杜绝停球/等球时原地打转）
      const targetAng = speedMag > 0.85
        ? Math.atan2(p.vel.y, p.vel.x)
        : Math.atan2(st.ball.pos.y - p.pos.y, st.ball.pos.x - p.pos.x);
      const prevAng = this.renderFacing.get(p.id);
      let ang = targetAng;
      if (prevAng !== undefined) {
        const diff = Math.atan2(Math.sin(targetAng - prevAng), Math.cos(targetAng - prevAng));
        ang = prevAng + diff * 0.22;
      }
      this.renderFacing.set(p.id, ang);

      if (speedMag > 4.0 && ms.dustCooldown <= 0 && !this.isPaused) {
        ms.dustCooldown = 0.14;
        this.pitchParticles.emit({
          x: sp.x - Math.cos(ang) * (dotR * 0.85) + (Math.random() - 0.5) * 4,
          y: sp.y - Math.sin(ang) * (dotR * 0.85) + 4,
          vx: -Math.cos(ang) * (16 + Math.random() * 14),
          vy: -Math.sin(ang) * (10 + Math.random() * 10) - 4,
          color: 'rgba(244, 239, 228, 0.48)',
          size: 3.5 + Math.random() * 2,
          maxLife: 0.30,
          shape: 'circle',
          gravity: 0,
          noStroke: true,
        });
      }

      const breathScale = speedMag < 0.6 ? 1 + Math.sin(this.elapsedSec * 2.8 + ms.phase) * 0.025 : 1;
      const leanK = ms.stopLeanTimer > 0 ? Math.sin((ms.stopLeanTimer / 0.22) * Math.PI) : 0;
      const pxDraw = sp.x + ms.stopDirX * leanK * 2.4;
      const pyDraw = sp.y + ms.stopDirY * leanK * 2.4;
      const sxDraw = breathScale * (1 + leanK * 0.07);
      const syDraw = (2 - breathScale) * (1 - leanK * 0.05);

      // 磁性战术棋子硬偏移阴影
      ctx.fillStyle = THEME.HARD_SHADOW;
      ctx.beginPath();
      ctx.arc(pxDraw + 3, pyDraw + 3, dotR, 0, Math.PI * 2);
      ctx.fill();

      // 磁性棋子主体 + 粗墨线描边 + 内部队色圈（带微呼吸与急停微形变）
      ctx.save();
      ctx.translate(pxDraw, pyDraw);
      ctx.scale(sxDraw, syDraw);
      ctx.fillStyle = kitColor;
      ctx.beginPath();
      ctx.arc(0, 0, dotR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = trimColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, dotR - 2.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, dotR, 0, Math.PI * 2);
      ctx.strokeStyle = THEME.INK_LINE;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // P6-7 §5 低速待机偶发眨眼（120ms 闭眼短横线，按 playerId 错开相位）
      if (speedMag < 0.6) {
        const blinkCycle = (this.elapsedSec + ms.phase * 1.7) % 3.6;
        if (blinkCycle < 0.12) {
          ctx.strokeStyle = THEME.INK_LINE;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-4, -dotR * 0.44);
          ctx.lineTo(4, -dotR * 0.44);
          ctx.stroke();
        }
      }
      ctx.restore();

      if (speedMag > 4.2) {
        ctx.save();
        ctx.strokeStyle = trimColor;
        ctx.globalAlpha = Math.min(0.45, (speedMag - 4.2) * 0.12);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sp.x - Math.cos(ang) * (dotR + 2), sp.y - Math.sin(ang) * (dotR + 2));
        ctx.lineTo(sp.x - Math.cos(ang) * (dotR + 10), sp.y - Math.sin(ang) * (dotR + 10));
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.fillStyle = trimColor;
      ctx.beginPath();
      ctx.moveTo(sp.x + Math.cos(ang) * (dotR + 4), sp.y + Math.sin(ang) * (dotR + 4));
      ctx.lineTo(sp.x + Math.cos(ang + 0.35) * (dotR - 0.5), sp.y + Math.sin(ang + 0.35) * (dotR - 0.5));
      ctx.lineTo(sp.x + Math.cos(ang - 0.35) * (dotR - 0.5), sp.y + Math.sin(ang - 0.35) * (dotR - 0.5));
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      drawText(ctx, String(p.shirtNumber), sp.x, sp.y + 0.5, {
        size: 12,
        bold: true,
        align: 'center',
        color: isLightKit ? THEME.PAPER_INK : THEME.PAPER_CREAM,
        rawSize: true,
      });

      if (p.yellowCards > 0) {
        drawRoundRect(ctx, sp.x + 9, sp.y - 14, 7, 10, 1.5, '#FACC15', THEME.INK_LINE, 1);
      }
      if (p.isCaptain) {
        drawRoundRect(ctx, sp.x + 8, sp.y + 3, 14, 14, 3, THEME.BRASS, THEME.INK_LINE, 1);
        drawText(ctx, 'C', sp.x + 15, sp.y + 10, { size: 12, bold: true, color: THEME.PAPER_INK, align: 'center', rawSize: true });
      }
      if (p.subbedIn) {
        drawText(ctx, '↑', sp.x - 14, sp.y - 9, { size: 12, bold: true, color: THEME.LIME, align: 'center', rawSize: true });
      }

      const fitRatio = Math.max(0, Math.min(1, p.fitness / 100));
      const fitColor = fitRatio > 0.65 ? THEME.LIME : fitRatio > 0.42 ? THEME.BRASS : THEME.VERMILION;
      const barW = 26;
      const barH = 4;
      const barY = sp.y - 20;
      ctx.fillStyle = THEME.HARD_SHADOW;
      ctx.fillRect(sp.x - barW / 2, barY, barW, barH);
      ctx.fillStyle = fitColor;
      ctx.fillRect(sp.x - barW / 2, barY, barW * fitRatio, barH);

      if (p.team === this.userSide && st.phase !== 'full_time') {
        hits.addTouchTarget(sp.x - 22, sp.y - 22, 44, 44, () => {
          SoundEngine.playClick();
          if (!this.selectedPitchPlayerId) {
            this.selectedPitchPlayerId = p.id;
          } else if (this.selectedPitchPlayerId === p.id) {
            this.selectedPitchPlayerId = null;
          } else {
            const prevP = st.players.find(x => x.id === this.selectedPitchPlayerId);
            if (prevP && this.engine!.swapPlayerSlots(this.userSide, prevP.id, p.id)) {
              this.cardBanner = {
                text: tr('md.swap_banner', { a: prevP.name, b: p.name, ra: p.role, rb: prevP.role }),
                color: '#38BDF8',
                timer: 2.0,
              };
            }
            this.selectedPitchPlayerId = null;
          }
        });
      }
    }

    // Pass 2：位置标签碰撞避让（>= 12px 可读字号）
    type LabelBox = { x: number; y: number; w: number; h: number };
    const rectsOverlap = (a: LabelBox, b: LabelBox) =>
      a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    const occHalfW = 16;
    const occupiedRects: LabelBox[] = pitchEntries.map(({ sp }) => ({
      x: sp.x - occHalfW,
      y: sp.y - 21,
      w: occHalfW * 2,
      h: 36,
    }));
    const labelOrder = [...pitchEntries].sort((a, b) => {
      const rank = (pl: typeof a.p) =>
        this.selectedPitchPlayerId === pl.id ? 3 : pl.hasBall ? 2 : pl.team === this.userSide ? 1 : 0;
      return rank(b.p) - rank(a.p);
    });
    const minLX = PITCH_RECT.x + 2;
    const maxLX = PITCH_RECT.x + PITCH_RECT.w - 2;
    const minLY = PITCH_RECT.y + 2;
    const maxLY = PITCH_RECT.y + PITCH_RECT.h - 2;
    for (const { p, sp } of labelOrder) {
      ctx.font = `bold 12px ${THEME.FONT_FAMILY}`;
      const lw = Math.max(30, Math.ceil(ctx.measureText(p.role).width) + 10);
      const lh = 17;
      const candidates = [
        { cx: sp.x, cy: sp.y + 23 },
        { cx: sp.x, cy: sp.y - 28 },
        { cx: sp.x + 18 + lw / 2, cy: sp.y + 1 },
        { cx: sp.x - 18 - lw / 2, cy: sp.y + 1 },
      ];
      let chosen: LabelBox | null = null;
      let chosenCenter: { cx: number; cy: number } | null = null;
      for (const cand of candidates) {
        const box: LabelBox = { x: cand.cx - lw / 2, y: cand.cy - lh / 2, w: lw, h: lh };
        if (box.x < minLX || box.x + box.w > maxLX || box.y < minLY || box.y + box.h > maxLY) continue;
        if (!occupiedRects.some(o => rectsOverlap(box, o))) {
          chosen = box;
          chosenCenter = cand;
          break;
        }
      }
      const isPriority = p.hasBall || this.selectedPitchPlayerId === p.id;
      if (!chosen && isPriority) {
        const cx = Math.max(minLX + lw / 2, Math.min(maxLX - lw / 2, sp.x));
        const cy = Math.max(minLY + lh / 2, Math.min(maxLY - lh / 2, sp.y + 20));
        chosen = { x: cx - lw / 2, y: cy - lh / 2, w: lw, h: lh };
        chosenCenter = { cx, cy };
      }
      if (chosen && chosenCenter) {
        occupiedRects.push(chosen);
        drawRoundRect(ctx, chosen.x, chosen.y, chosen.w, chosen.h, 3, THEME.BG_DEEP, THEME.INK_LINE, 1);
        drawText(ctx, p.role, chosenCenter.cx, chosenCenter.cy, {
          size: 12,
          rawSize: true,
          bold: isPriority,
          color: p.customOffset ? '#38BDF8' : p.hasBall ? THEME.LIME : THEME.PAPER_CREAM,
          align: 'center',
        });
      }
    }

    // 脉冲波纹与头顶属性飘字渲染
    for (const pulse of this.playerPulses) {
      const rp = this.renderPlayers.get(pulse.playerId);
      if (!rp) continue;
      const sp = toScreen(rp.x, rp.y);
      const progress = 1 - pulse.timer / pulse.maxTimer;
      const radius = 12 + progress * 18;
      const alpha = Math.max(0, 1 - progress);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = pulse.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // P6-7 球场草屑/连击粒子层
    this.pitchParticles.render(ctx);
    // P6-7 弧线飘字（easeOutCubic 减速上浮 + 正弦横向漂移，12px 字号封底）
    for (const ft of this.playerFloatTags) {
      const rp = this.renderPlayers.get(ft.playerId);
      if (!rp) continue;
      const sp = toScreen(rp.x, rp.y);
      const progress = Math.max(0, Math.min(1, 1 - ft.timer / ft.maxTimer));
      const eased = easeOutCubic(progress);
      const liftY = eased * 28;
      const sideSign = (ft.playerId.charCodeAt(ft.playerId.length - 1) % 2 === 0 ? 1 : -1);
      const driftX = Math.sin(progress * Math.PI) * 10 * sideSign;
      const alpha = Math.max(0, Math.min(1, ft.timer / 0.35));
      ctx.save();
      ctx.globalAlpha = alpha;
      if (ft.traitId && ft.traitTier) {
        drawTraitBadge(ctx, ft.traitId, ft.traitTier, sp.x + driftX, sp.y - 34 - liftY, 26);
        drawText(ctx, ft.text, sp.x + driftX, sp.y - 16 - liftY, {
          size: 12,
          bold: true,
          color: ft.color,
          align: 'center',
          rawSize: true,
        });
      } else {
        drawText(ctx, ft.text, sp.x + driftX, sp.y - 24 - liftY, {
          size: 12,
          bold: true,
          color: ft.color,
          align: 'center',
          rawSize: true,
        });
      }
      ctx.restore();
    }

    if (this.selectedPitchPlayerId) {
      const selP = st.players.find(pl => pl.id === this.selectedPitchPlayerId);
      if (selP) {
        drawRoundRect(ctx, 380, 506, 520, 28, 6, THEME.BG_DEEP, '#38BDF8', 1.5);
        drawText(ctx, tr('md.pitch_sel_hint', { name: selP.name, role: selP.role }), 640, 520, {
          size: 12,
          bold: true,
          color: '#7DD3FC',
          align: 'center',
          rawSize: true,
        });
      }
    }

    // 序章场上叙事微标记（#19 陈小宇抽筋警告 + #10 林锋老队长金色光环）
    if (this.isPrologueMode) {
      for (const { p, sp } of pitchEntries) {
        if (p.team === this.userSide && p.id === 'prologue_st_19' && p.fitness <= 35) {
          const pulse = 0.55 + 0.45 * Math.sin(this.elapsedSec * 9);
          ctx.save();
          ctx.globalAlpha = pulse;
          drawBadge(ctx, sp.x - 18, sp.y - 34, 36, 14, tr('md.cramp_badge'), '#7F1D1D', '#FCA5A5');
          ctx.restore();
        } else if (p.id === 'prologue_vet_10' || p.id === 'captain_lin_feng' || p.name.includes('\u6885\u5229\u7eb3') || p.name.includes('\u6797\u950b') || p.name.toLowerCase().includes('meledona')) {
          ctx.save();
          const auraR = 17 + Math.sin(this.elapsedSec * 5) * 2.5;
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.82)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, auraR, 0, Math.PI * 2);
          ctx.stroke();
          drawBadge(ctx, sp.x - 26, sp.y - 34, 52, 14, `#10 ${getPrologueCaptainName()}`, '#78350F', THEME.GOLD_LIGHT);
          ctx.restore();
        }
      }
    }

    // 足球与 Z 阴影
    const activeBall = replayFrame ? replayFrame.ball : this.renderBall;
    const sb = toScreen(activeBall.x, activeBall.y);
    const zLift = Math.max(0, Math.min(18, activeBall.z * 3.5));
    const ballRadius = Math.max(2, 5 + zLift * 0.12);
    const shadowAlpha = Math.max(0.18, 0.48 - zLift * 0.015);
    const shadowRx = 5.5 + zLift * 0.12;
    ctx.fillStyle = `rgba(0,0,0,${shadowAlpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(sb.x, sb.y + 2, shadowRx, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(sb.x, sb.y - zLift, ballRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(sb.x - ballRadius * 0.3, sb.y - zLift - ballRadius * 0.3, Math.max(1.1, ballRadius * 0.28), 0, Math.PI * 2);
    ctx.fill();

    // 进球回放转播框 HUD 或 死球软中断聚焦角标
    if (replayFrame) {
      const rx = PITCH_RECT.x;
      const ry = PITCH_RECT.y;
      const rw = PITCH_RECT.w;
      const rh = PITCH_RECT.h;
      ctx.save();
      // 球场回放电影感上下窄黑边与金色边框
      ctx.fillStyle = 'rgba(7, 16, 12, 0.48)';
      ctx.fillRect(rx, ry, rw, 16);
      ctx.fillRect(rx, ry + rh - 16, rw, 16);
      ctx.strokeStyle = THEME.GOLD_LIGHT;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(rx + 1, ry + 1, rw - 2, rh - 2);

      // 左上角 REPLAY 闪烁转播角标
      drawHudGlassPanel(ctx, rx + 12, ry + 22, 286, 36, { radius: 6, accentColor: THEME.VERMILION, deep: true });
      const blink = 0.45 + 0.55 * Math.abs(Math.sin(this.elapsedSec * 5.5));
      ctx.fillStyle = `rgba(239, 68, 68, ${blink.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(rx + 26, ry + 40, 5, 0, Math.PI * 2);
      ctx.fill();
      drawText(ctx, `REPLAY 0.6x · ${replayFrame.meta.scorerName} (${replayFrame.meta.minute}')`, rx + 38, ry + 40, {
        size: 13,
        bold: true,
        color: THEME.GOLD_LIGHT,
        rawSize: true,
      });

      // 底部居中进度条 + 一键跳过按钮（>= 44px 触控高度）
      const barW = 240;
      const barX = rx + rw / 2 - 196;
      const barY = ry + rh - 52;
      drawHudGlassPanel(ctx, barX - 10, barY - 6, 404, 46, { radius: 8, accentColor: THEME.GOLD_LIGHT, deep: true });
      drawText(ctx, tr('md.replay_tag', { tag: replayFrame.meta.tag }), barX, barY + 8, { size: 12, bold: true, color: THEME.TX1, rawSize: true });
      drawRoundRect(ctx, barX, barY + 22, barW, 7, 3, 'rgba(10, 22, 18, 0.9)', THEME.HUD_BORDER, 1);
      drawRoundRect(ctx, barX + 1, barY + 23, Math.max(4, Math.round((barW - 2) * replayFrame.progress)), 5, 2, THEME.GOLD_LIGHT);
      ctx.restore();

      drawButton(ctx, hits, barX + barW + 14, barY - 4, 130, 44, tr('md.replay_skip'), () => {
        this.goalReplay.skip();
        this.replayBallTrail = [];
        this.speedRamp.startSmoothRampFrom(1.0);
        SoundEngine.playClick();
      }, { variant: 'gold', fontSize: 12.5 });
    } else if (!this.isPrologueMode && st.phase !== 'full_time') {
      const activeInt = this.speedRamp.getActiveInterrupt();
      if (activeInt) {
        const eff = this.speedRamp.getEffectiveSpeed();
        const tgt = this.speedRamp.getUserTargetSpeed();
        const pillTxt = activeInt.released
          ? tr('md.ramp_speed', { eff: eff.toFixed(1), tgt })
          : tgt > 1
          ? tr('md.focus_1x', { label: activeInt.label })
          : tr('md.deadball_lbl', { label: activeInt.label });
        const pillW = 196;
        drawHudGlassPanel(ctx, PITCH_RECT.x + 10, PITCH_RECT.y + 10, pillW, 28, { radius: 6, accentColor: activeInt.accent, deep: true });
        ctx.save();
        ctx.fillStyle = activeInt.accent;
        ctx.beginPath();
        ctx.arc(PITCH_RECT.x + 22, PITCH_RECT.y + 24, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        drawText(ctx, pillTxt, PITCH_RECT.x + 32, PITCH_RECT.y + 24, {
          size: 12,
          bold: true,
          color: activeInt.released ? THEME.LIME : activeInt.accent,
          mono: true,
          rawSize: true,
        });
      }
    }

    // 2D 球场转播级天气光学氛围层（序章强制雨夜决战氛围）
    const weatherKind = this.isPrologueMode ? 'rain' : (st.weather ?? 'sunny');
    const wt = this.elapsedSec;
    ctx.save();
    ctx.beginPath();
    ctx.rect(PITCH_RECT.x, PITCH_RECT.y, PITCH_RECT.w, PITCH_RECT.h);
    ctx.clip();
    if (weatherKind === 'rain') {
      const rVig = ctx.createRadialGradient(
        PITCH_RECT.x + PITCH_RECT.w / 2,
        PITCH_RECT.y + PITCH_RECT.h / 2,
        PITCH_RECT.w * 0.25,
        PITCH_RECT.x + PITCH_RECT.w / 2,
        PITCH_RECT.y + PITCH_RECT.h / 2,
        PITCH_RECT.w * 0.72
      );
      rVig.addColorStop(0, 'rgba(15, 23, 42, 0.08)');
      rVig.addColorStop(1, 'rgba(8, 15, 32, 0.28)');
      ctx.fillStyle = rVig;
      ctx.fillRect(PITCH_RECT.x, PITCH_RECT.y, PITCH_RECT.w, PITCH_RECT.h);
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.14)';
      ctx.lineWidth = 0.8;
      for (let i = 0; i < 28; i++) {
        const rx = PITCH_RECT.x + ((i * 89 + wt * 460) % (PITCH_RECT.w + 80)) - 40;
        const ry = PITCH_RECT.y + ((i * 67 + wt * 920) % (PITCH_RECT.h + 80)) - 40;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 18, ry + 42);
        ctx.stroke();
      }
    } else if (weatherKind === 'wind') {
      for (let i = 0; i < 3; i++) {
        const bandX = PITCH_RECT.x + ((wt * (240 + i * 55) + i * 280) % (PITCH_RECT.w + 360)) - 220;
        const bandY = PITCH_RECT.y + 70 + i * 150;
        const wGrad = ctx.createLinearGradient(bandX, bandY, bandX + 220, bandY);
        wGrad.addColorStop(0, 'rgba(226, 232, 240, 0)');
        wGrad.addColorStop(0.5, 'rgba(226, 232, 240, 0.055)');
        wGrad.addColorStop(1, 'rgba(226, 232, 240, 0)');
        ctx.fillStyle = wGrad;
        ctx.fillRect(bandX, bandY, 220, 36);
      }
    } else if (weatherKind === 'heat') {
      const pulse = 0.12 + 0.04 * Math.sin(wt * 1.6);
      const hGrad = ctx.createRadialGradient(
        PITCH_RECT.x + PITCH_RECT.w / 2,
        PITCH_RECT.y + PITCH_RECT.h / 2,
        PITCH_RECT.w * 0.28,
        PITCH_RECT.x + PITCH_RECT.w / 2,
        PITCH_RECT.y + PITCH_RECT.h / 2,
        PITCH_RECT.w * 0.72
      );
      hGrad.addColorStop(0, 'rgba(251, 191, 36, 0.02)');
      hGrad.addColorStop(1, `rgba(245, 158, 11, ${pulse.toFixed(2)})`);
      ctx.fillStyle = hGrad;
      ctx.fillRect(PITCH_RECT.x, PITCH_RECT.y, PITCH_RECT.w, PITCH_RECT.h);
    } else {
      const sGrad = ctx.createLinearGradient(PITCH_RECT.x, PITCH_RECT.y, PITCH_RECT.x + PITCH_RECT.w * 0.6, PITCH_RECT.y + PITCH_RECT.h);
      sGrad.addColorStop(0, 'rgba(254, 240, 138, 0.09)');
      sGrad.addColorStop(0.45, 'rgba(254, 240, 138, 0.03)');
      sGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = sGrad;
      ctx.fillRect(PITCH_RECT.x, PITCH_RECT.y, PITCH_RECT.w, PITCH_RECT.h);
    }
    ctx.restore();

    // 重要事件贴顶半透明转播条（S级：进球/红牌/神扑/伤退；A级：指挥卡/门框/特质觉醒/主动技结算）
    const drawTranslucentBroadcastBar = (x: number, y: number, w: number, h: number, accent: string, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      const bgGrad = ctx.createLinearGradient(x, y, x + w, y);
      bgGrad.addColorStop(0, 'rgba(10, 26, 20, 0.16)');
      bgGrad.addColorStop(0.18, 'rgba(10, 26, 20, 0.90)');
      bgGrad.addColorStop(0.82, 'rgba(10, 26, 20, 0.90)');
      bgGrad.addColorStop(1, 'rgba(10, 26, 20, 0.16)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(x, y, w, h);

      const lineGrad = ctx.createLinearGradient(x, y, x + w, y);
      lineGrad.addColorStop(0, 'rgba(255,255,255,0)');
      lineGrad.addColorStop(0.15, accent);
      lineGrad.addColorStop(0.85, accent);
      lineGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.moveTo(x, y + h);
      ctx.lineTo(x + w, y + h);
      ctx.stroke();
      ctx.restore();
    };

    if (!this.tacticalModalOpen && st.phase !== 'full_time') {
      if (this.goalBanner) {
        const gb = this.goalBanner;
        const age = gb.maxTimer - gb.timer;
        const slide = age < 0.20 ? (1 - Math.pow(1 - age / 0.20, 3)) : 1;
        const fade = Math.min(1, gb.timer / 0.35, age / 0.15);
        const bx = 370;
        const by = 78 - (1 - slide) * 12;
        const bw = 540;
        const bh = 40;
        const actorClub = gb.team === 'home' ? homeClub : awayClub;

        drawTranslucentBroadcastBar(bx, by, bw, bh, gb.accent, fade);
        ctx.save();
        ctx.globalAlpha = fade;
        drawClubCrest(ctx, bx + 42, by + bh / 2, 13, actorClub);
        const hasSubTag = !!gb.subTag;
        const textX = hasSubTag ? bx + bw / 2 - 42 : 646;
        drawText(ctx, gb.text, textX, by + bh / 2, {
          size: 16,
          bold: true,
          italic: true,
          color: gb.accent === '#FACC15' ? THEME.GOLD_HOT : gb.accent,
          align: 'center',
        });
        if (gb.subTag) {
          const isExpTag = gb.subTag.includes('\u7834\u7efd') || gb.subTag.toLowerCase().includes('exploit');
          const tagBg = isExpTag ? '#14532D' : '#78350F';
          const tagCol = isExpTag ? '#4ADE80' : THEME.GOLD_HOT;
          drawBadge(ctx, bx + bw - 148, by + 9, 128, 22, gb.subTag, tagBg, tagCol);
        }
        ctx.restore();
      } else if (this.cardBanner) {
        const fade = Math.min(1, this.cardBanner.timer / 0.3);
        drawTranslucentBroadcastBar(380, 80, 520, 32, this.cardBanner.color, fade);
        ctx.save();
        ctx.globalAlpha = fade;
        drawText(ctx, this.cardBanner.text, 640, 96, {
          size: 12.5,
          bold: true,
          color: this.cardBanner.color,
          align: 'center',
        });
        ctx.restore();
      } else if (st.skillResolution) {
        const sr = st.skillResolution;
        const col = sr.isPositive ? THEME.GREEN : THEME.GOLD_LIGHT;
        drawTranslucentBroadcastBar(340, 80, 600, 32, col, 0.95);
        drawText(ctx, `⚡ [${sr.skillName}] ${sr.outcomeText}`, 640, 96, { size: 12.5, bold: true, color: col, align: 'center' });
      }
      // P6-4 §2 连击三档递级数字浮标：叠在 cardBanner 左侧 (372, 96)，不替代 cardBanner，互斥让位给漫画切入/回放/进球横幅
      if (this.comboFx && !this.goalBanner && !this.mangaCutIn.isActive() && !this.goalReplay.isPlaying()) {
        const cfx = this.comboFx;
        const fade = Math.min(1, cfx.timer / 0.3);
        const sc = this.comboPulse.getScale();
        const fillCol = this.comboPulse.isFlash() ? THEME.LIME : cfx.color;
        const txt = `×${cfx.streak}`;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(372, 96);
        ctx.scale(sc, sc);
        ctx.font = `italic 900 ${cfx.fontSize}px ${THEME.DISPLAY_FONT_NUM}`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = THEME.HARD_SHADOW;
        ctx.fillText(txt, 3, 3);
        if (cfx.strokeColor) {
          ctx.strokeStyle = cfx.strokeColor;
          ctx.lineWidth = 2.5;
          ctx.lineJoin = 'round';
          ctx.strokeText(txt, 0, 0);
        }
        ctx.fillStyle = fillCol;
        ctx.fillText(txt, 0, 0);
        ctx.restore();
      }
    }

    // 序章 0.25x 子弹时间英雄聚光灯（暗角聚焦 #10 梅利纳）
    if (this.isPrologueMode && st.activeSkillPrompt && st.phase !== 'full_time') {
      const vet = st.players.find(p => p.team === this.userSide && p.shirtNumber === 10)
        ?? st.players.find(p => p.team === this.userSide && p.hasBall);
      if (vet) {
        const vp = this.renderPlayers.get(vet.id) ?? vet.pos;
        const vs = toScreen(vp.x, vp.y);
        ctx.save();
        ctx.beginPath();
        ctx.rect(PITCH_RECT.x, PITCH_RECT.y, PITCH_RECT.w, PITCH_RECT.h);
        ctx.clip();
        const spot = ctx.createRadialGradient(vs.x, vs.y, 18, vs.x, vs.y, 155);
        spot.addColorStop(0, 'rgba(250, 204, 21, 0.16)');
        spot.addColorStop(0.42, 'rgba(8, 13, 24, 0.08)');
        spot.addColorStop(1, 'rgba(4, 8, 18, 0.56)');
        ctx.fillStyle = spot;
        ctx.fillRect(PITCH_RECT.x, PITCH_RECT.y, PITCH_RECT.w, PITCH_RECT.h);
        ctx.restore();
      }
    }

    // 序章电影级场边剧情字幕条（不与 Goal/Card 横幅同时堆叠）
    if (this.isPrologueMode && this.storyBeatBanner && !this.goalBanner && !this.cardBanner && st.phase !== 'full_time') {
      const sbData = this.storyBeatBanner;
      const age = sbData.maxTimer - sbData.timer;
      const alpha = Math.min(1, age / 0.25, sbData.timer / 0.35);
      const by = 80;
      const bx = 294;
      const bw = 692;
      const bh = 48;
      const isMerinaSpeaker = sbData.speaker.includes('\u6885\u5229\u7eb3') || sbData.speaker.includes('\u6797\u950b') || sbData.speaker.toLowerCase().includes('meledona');
      const isChenSpeaker = sbData.speaker.includes('\u9648\u5c0f\u5b87') || sbData.speaker.toLowerCase().includes('chen');
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      drawPrintCard(ctx, bx, by, bw, bh, { paper: false, topBandColor: sbData.color, topBandHeight: 4, radius: 8, shadowOffset: 4, strokeColor: THEME.INK_LINE, lineWidth: 2 });
      let contentX = bx + 14;
      if (isMerinaSpeaker || isChenSpeaker) {
        drawPlayerAvatar(
          ctx,
          bx + 10,
          by + 8,
          32,
          34,
          isMerinaSpeaker
            ? { id: 'captain_lin_feng', name: getPrologueCaptainName(), age: 38, role: 'ST', tier: 'S', isCaptain: true }
            : { id: 'prologue_st_19', name: tr('md.pro_chen_name'), age: 21, role: 'ST', tier: 'A' },
          homeClub,
          { radius: 5, showFrame: true }
        );
        contentX = bx + 50;
      }
      drawBadge(ctx, contentX, by + 13, 128, 22, sbData.speaker, THEME.BG_DEEP, sbData.color);
      drawText(ctx, fitText(ctx, sbData.text, bx + bw - contentX - 144, 12.5, true), contentX + 136, by + 24, {
        size: 12.5,
        bold: true,
        color: THEME.TX1,
      });
      ctx.restore();
    }

    // 中场休息浮层提示
    if (st.phase === 'half_time' && this.isPaused) {
      drawPrintCard(ctx, 390, 240, 500, 152, { paper: false, topBandColor: THEME.BRASS, radius: 10, shadowOffset: 6, strokeColor: THEME.INK_LINE, lineWidth: 2.5 });
      drawText(ctx, tr('md.ht_title', { h: st.homeScore, a: st.awayScore }), 640, 274, {
        size: 20,
        bold: true,
        color: THEME.GOLD_LIGHT,
        align: 'center',
      });
      const tiredPlayer = st.players
        .filter(p => p.team === this.userSide && !p.redCard && p.role !== 'GK')
        .sort((a, b) => a.fitness - b.fitness)[0];
      const availSubs = (this.userSide === 'home' ? st.homeSubs : st.awaySubs).filter(s => s.role !== 'GK');
      const subsUsedNow = this.userSide === 'home' ? st.homeSubsUsed : st.awaySubsUsed;
      drawText(
        ctx,
        tiredPlayer
          ? tr('md.ht_tired', { name: tiredPlayer.name, fit: Math.round(tiredPlayer.fitness) })
          : tr('md.ht_default'),
        640,
        306,
        { size: 12, color: THEME.TX2, align: 'center' }
      );
      if (tiredPlayer && availSubs.length > 0 && subsUsedNow < 5) {
        const bestSub = availSubs[0];
        const shortPName = (nm: string) => isCJKLocale() ? nm.slice(0, 4) : (nm.split(' ').pop() || nm).slice(0, 10);
        drawButton(ctx, hits, 416, 338, 240, 36, tr('md.ht_quick_sub', { out: shortPName(tiredPlayer.name), in: shortPName(bestSub.name) }), () => {
          this.engine!.substitute(this.userSide, tiredPlayer.id, bestSub.id);
          this.stadiumBowl.triggerSubBoard(`#${tiredPlayer.shirtNumber}`, tiredPlayer.name, `#${bestSub.shirtNumber}`, bestSub.name);
        }, { variant: 'primary', fontSize: 12, icon: 'refresh' });
        drawButton(ctx, hits, 672, 338, 192, 36, tr('md.ht_start_2h'), () => {
          this.isPaused = false;
        }, { variant: 'gold', fontSize: 13 });
      } else {
        drawButton(ctx, hits, 550, 338, 180, 36, tr('md.ht_start_2h'), () => {
          this.isPaused = false;
        }, { variant: 'gold' });
      }
    }

    // 场上生效中的三区双刃剑指令胶囊（正式赛与序章统一，与进球/拍板/绝技横幅互斥，杜绝双条重叠）
    if (this.v6ActiveCapsules.length > 0 && !this.goalBanner && !this.cardBanner && !st.skillResolution) {
      this.v6ActiveCapsules.slice(0, 2).forEach((cap, ci) => {
        const bx = 274 + ci * 368;
        const rem = Math.max(1, cap.endMinute - st.minute);
        const zCol = cap.zone === 'ATT' ? THEME.VERMILION : cap.zone === 'MID' ? THEME.COBALT : THEME.LIME;
        drawRoundRect(ctx, bx, 89, 360, 26, 6, THEME.BG_DEEP, THEME.INK_LINE, 1.6);
        ctx.fillStyle = zCol;
        ctx.fillRect(bx + 2, 92, 4, 20);
        drawText(ctx, `${cap.name} ${rem}'`, bx + 12, 102, { size: 12, bold: true, color: THEME.GOLD_LIGHT });
        drawText(ctx, fitText(ctx, `+${cap.benefit}`, 120, 12), bx + 114, 102, { size: 12, bold: true, color: THEME.LIME });
        const capRiskSegs =
          cap.directiveId && this.leagueRef
            ? [{ text: '-' }, ...getDirectiveRiskDisplaySegments(cap.directiveId, this.leagueRef.getV6Astrolabe(), this.leagueRef.getUserClub().style)]
            : [{ text: `-${cap.risk}` }];
        drawStrikeTextSegments(ctx, capRiskSegs, bx + 240, 95, 114, 14, {
          size: 12,
          color: '#FCA5A5',
          highlightColor: '#4ADE80',
          maxLines: 1,
        });
      });
    } else if (!this.goalBanner && !this.cardBanner && !st.skillResolution) {
      const userBuffs = (st.activeBuffs || []).filter(b => b.team === this.userSide);
      userBuffs.slice(0, 2).forEach((bf, bi) => {
        const bx = 278 + bi * 194;
        drawRoundRect(ctx, bx, 92, 186, 24, 5, 'rgba(14,22,40,0.85)', THEME.GOLD_LIGHT);
        drawIcon(ctx, 'card', bx + 14, 104, 12, THEME.GOLD_LIGHT);
        drawText(ctx, `${bf.name} (${Math.max(1, bf.endMinute - st.minute)}')`, bx + 100, 104, {
          size: 12,
          bold: true,
          color: THEME.GOLD_LIGHT,
          align: 'center',
        });
      });
    }

    // 右上球场边角：已装备赛季圣物模切贴纸条 & 传奇融合威能 HUD（有顶部转播条时自动避让）
    if (!this.isPrologueMode && this.v6Relics.size > 0 && !this.goalBanner && !this.cardBanner && !st.skillResolution) {
      const activeRelicList = Array.from(this.v6Relics).slice(0, 5);
      const rStartX = 1004 - activeRelicList.length * 32;
      activeRelicList.forEach((rId, ri) => {
        renderRelicSlot(ctx, hits, {
          x: rStartX + ri * 32,
          y: 88,
          w: 28,
          h: 28,
          slotIndex: ri,
          variant: 'match_hud',
          relicId: rId,
          level: this.v6RelicLevels[rId] ?? 1,
        });
      });
    }
    const aspCount = st.activeAspects?.length ?? 0;
    const aspStacks = st.aspectStacks;
    if (!this.goalBanner && !this.cardBanner && !st.skillResolution && (aspCount > 0 || (aspStacks?.shieldCharges ?? 0) > 0 || (aspStacks?.counterCharges ?? 0) > 0)) {
      let ax = 672;
      if (aspCount > 0) {
        drawBadge(ctx, ax, 92, 92, 24, tr('md.asp_power', { n: aspCount }), 'rgba(120, 53, 15, 0.88)', THEME.GOLD_LIGHT);
        ax += 98;
      }
      if ((aspStacks?.shieldCharges ?? 0) > 0) {
        drawBadge(ctx, ax, 92, 92, 24, tr('md.asp_shield', { n: aspStacks!.shieldCharges }), 'rgba(6, 78, 59, 0.90)', '#34D399');
        ax += 98;
      }
      if ((aspStacks?.counterCharges ?? 0) > 0) {
        drawBadge(ctx, ax, 92, 92, 24, tr('md.asp_counter', { n: aspStacks!.counterCharges }), 'rgba(124, 45, 18, 0.90)', '#FB923C');
      }
    }

    // 主动技释放 Cut-In VFX 暗黑转播横幅（碳纤斜切框 + 左侧雕纹底座 + 中央高对比文字区）
    if (this.skillCutIn) {
      const cut = this.skillCutIn;
      const enterP = Math.min(1, (cut.maxTimer - cut.timer) / 0.18);
      const fadeOutP = Math.min(1, cut.timer / 0.28);
      const alpha = Math.max(0, Math.min(1, easeOutCubic(enterP) * fadeOutP));
      const slideX = (1 - easeOutCubic(enterP)) * -90;
      const cx0 = 270 + slideX;
      const cy0 = 182;
      const cw0 = 740;
      const ch0 = 86;
      const c1 = cut.theme === 'att' ? '#EF4444' : cut.theme === 'def' ? '#10B981' : '#F59E0B';
      const c2 = cut.theme === 'att' ? '#F59E0B' : cut.theme === 'def' ? '#22D3EE' : '#FDE047';
      const cutArtId = this.isPrologueMode
        ? 'fx_prologue_last_dance'
        : cut.theme === 'att' ? 'fx_skill_cutin_att' : cut.theme === 'def' ? 'fx_skill_cutin_def' : 'fx_skill_cutin_ult';
      const cutArt = AssetLoader.get(cutArtId) ?? AssetLoader.get('fx_skill_cutin_ult');
      ctx.save();
      ctx.globalAlpha = alpha;
      drawChamferPanel(ctx, cx0, cy0, cw0, ch0, 10, 'rgba(8, 12, 22, 0.94)', c1, 1.8, c2);

      if (cutArt && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.beginPath();
        ctx.rect(cx0 + 2, cy0 + 2, cw0 - 4, ch0 - 4);
        ctx.clip();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = alpha * 0.84;
        const sweepOff = ((cut.maxTimer - cut.timer) * 44) % 56;
        ctx.drawImage(cutArt, cx0 - 20 + sweepOff, cy0 - 18, cw0 + 40, ch0 + 36);
        ctx.restore();
      }

      // 中央深暗文字可读底带，保证高速斜切光芒下文字依然锐利
      const centerGrad = ctx.createLinearGradient(cx0, cy0, cx0 + cw0, cy0);
      centerGrad.addColorStop(0, 'rgba(8, 12, 22, 0.08)');
      centerGrad.addColorStop(0.24, 'rgba(8, 12, 22, 0.72)');
      centerGrad.addColorStop(0.76, 'rgba(8, 12, 22, 0.72)');
      centerGrad.addColorStop(1, 'rgba(8, 12, 22, 0.08)');
      ctx.fillStyle = centerGrad;
      ctx.fillRect(cx0 + 4, cy0 + 4, cw0 - 8, ch0 - 8);

      // 上下金属导轨
      const lineGrad = ctx.createLinearGradient(cx0, cy0, cx0 + cw0, cy0);
      lineGrad.addColorStop(0, 'rgba(255,255,255,0)');
      lineGrad.addColorStop(0.18, c1);
      lineGrad.addColorStop(0.82, c2);
      lineGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx0, cy0 + 2);
      ctx.lineTo(cx0 + cw0, cy0 + 2);
      ctx.moveTo(cx0, cy0 + ch0 - 2);
      ctx.lineTo(cx0 + cw0, cy0 + ch0 - 2);
      ctx.stroke();

      // 左侧高清雕纹圆形徽章槽位
      const badgeCx = cx0 + 54;
      const badgeCy = cy0 + ch0 / 2;
      drawRoundRect(ctx, badgeCx - 27, badgeCy - 27, 54, 54, 27, '#090E1C', c2, 2);
      drawRoundRect(ctx, badgeCx - 22, badgeCy - 22, 44, 44, 22, 'rgba(15, 23, 42, 0.9)', c1, 1);
      drawSkillGlyph(ctx, cut.glyphKind, badgeCx, badgeCy, 34, THEME.GOLD_HOT, c2);

      // 文字主体区（居中偏向右侧避开左徽章）
      const textCx = cx0 + cw0 / 2 + 18;
      drawText(ctx, `${cut.name}   R${cut.rank}${cut.mutationLabel ? ` · ${cut.mutationLabel}` : ''}`, textCx, cy0 + 29, {
        size: 19.5,
        bold: true,
        italic: true,
        color: c2,
        align: 'center',
      });
      drawText(ctx, cut.instantSummary, textCx, cy0 + 58, {
        size: 13.5,
        bold: true,
        color: THEME.GOLD_HOT,
        align: 'center',
      });
      ctx.restore();
    }

    // 0.25x 子弹时间主动技免费触发横幅
    if (st.activeSkillPrompt && st.phase !== 'full_time') {
      const prm = st.activeSkillPrompt;
      const remTicks = Math.max(0, prm.expiresTick - st.tick);
      const ratio = Math.max(0.05, Math.min(1, remTicks / 12));
      const bx = 328;
      const by = 462;
      const bw = 624;
      const bh = 80;
      if (!this.isPrologueMode && !this.tacticalModalOpen) {
        TutorialAnchors.set('match_skill', { x: bx - 4, y: by - 4, w: bw + 8, h: bh + 8, prefer: 'top' });
      }
      if (this.isPrologueMode) {
        const skTip = tr('md.pro_skill_tip');
        drawPrintCard(ctx, 326, 404, 628, 48, { paper: false, topBandColor: THEME.BRASS, topBandHeight: 4, radius: 8, shadowOffset: 4, strokeColor: THEME.INK_LINE, lineWidth: 2 });
        drawBadge(ctx, 338, 417, 84, 22, tr('md.pro_skill_badge'), '#78350F', THEME.GOLD_LIGHT);
        drawText(ctx, skTip, 432, 428, { size: 12, bold: true, color: THEME.GOLD_HOT });
      }
      drawPrintCard(ctx, bx, by, bw, bh, { paper: false, radius: 10, shadowOffset: 5, topBandColor: prm.isCardBoosted ? THEME.BRASS : THEME.COBALT, strokeColor: THEME.INK_LINE, lineWidth: 2.5 });
      const prmSkImg = AssetLoader.get(getSkillAssetId(prm.skillId));
      const skOffX = prmSkImg ? 56 : 0;
      if (prmSkImg && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.translate(bx + 36, by + 38);
        ctx.rotate(-2 * Math.PI / 180);
        ctx.drawImage(prmSkImg, -26, -26, 52, 52);
        ctx.restore();
      }
      drawBadge(ctx, bx + 12 + skOffX, by + 10, 94, 20, tr('md.bullet_time'), THEME.BG_DEEP, THEME.LIME);
      let tagX = bx + 112 + skOffX;
      drawBadge(ctx, tagX, by + 10, 34, 20, `R${prm.effectiveRank ?? 1}`, THEME.BG_PANEL, THEME.GOLD_LIGHT);
      tagX += 40;
      if (prm.mutationLabel) {
        drawBadge(ctx, tagX, by + 10, 86, 20, prm.mutationLabel.slice(0, 7), '#065F46', '#6EE7B7');
        tagX += 92;
      } else {
        drawBadge(ctx, tagX, by + 10, 54, 20, tr('md.skill_free'), '#14532D', THEME.LIME);
        tagX += 60;
      }
      if (prm.isCardBoosted) {
        drawBadge(ctx, tagX, by + 10, 78, 20, tr('md.skill_gene_dual'), '#78350F', THEME.GOLD_LIGHT);
        tagX += 84;
      }
      const maxNameW = Math.max(60, bx + bw - 204 - tagX);
      drawText(ctx, fitText(ctx, prm.name, maxNameW, 14, true), tagX, by + 20, { size: 14, bold: true, color: THEME.GOLD_LIGHT });
      drawText(ctx, fitText(ctx, tr('md.skill_instant', { text: prm.instantLabel ?? prm.situationLabel }), bw - 216 - skOffX, 12, true), bx + 14 + skOffX, by + 40, { size: 12, bold: true, color: THEME.PAPER_CREAM });
      drawText(ctx, fitText(ctx, `${prm.situationLabel} · ${prm.powerLabel}`, bw - 216 - skOffX, 12, false), bx + 14 + skOffX, by + 56, { size: 12, color: THEME.TX2 });

      drawRoundRect(ctx, bx + 14, by + 69, bw - 28, 4, 2, THEME.BG_DEEP);
      drawRoundRect(ctx, bx + 14, by + 69, Math.round((bw - 28) * ratio), 4, 2, prm.isCardBoosted ? THEME.BRASS : THEME.LIME);

      drawButton(ctx, hits, bx + bw - 196, by + 18, 122, 38, tr('md.btn_trigger_f'), () => {
        this.activatePromptSkill();
      }, { variant: 'gold', fontSize: 12, icon: 'bolt' });
      drawButton(ctx, hits, bx + bw - 68, by + 18, 54, 38, tr('md.btn_skip'), () => {
        this.engine!.dismissActiveSkillPrompt();
      }, { variant: 'ghost', fontSize: 12 });
    }

    // 渲染球场碗动态叠加层（三区拍板粉笔波纹、进球看台光浪闪光、雨丝、第四官员发光电子换人牌）
    this.stadiumBowl.renderDynamicOverlays(ctx, FULL_BOWL_RECT, PITCH_RECT, this.elapsedSec);

    // 4. 底部悬浮指挥 HUD（序章与正式赛统一为左侧 214×116 玻璃胶囊 + 右侧 V6 悬浮手牌扇面）
    const curForm = this.userSide === 'home' ? st.homeFormation : st.awayFormation;
    const curStyle = this.userSide === 'home' ? st.homeStyle : st.awayStyle;
    if (this.isPrologueMode) {
      drawHudGlassPanel(ctx, 266, 590, 214, 116, { radius: 8, accentColor: THEME.BRASS });
      const pHdr = fitText(ctx, `${curForm}·${tStyleName(curStyle)}`, 128, 12, true, true);
      drawText(ctx, pHdr, 276, 606, { size: 12, rawSize: true, bold: true, color: THEME.BRASS });
      drawBadge(ctx, 412, 596, 60, 20, tr('md.pro_badge_finale'), THEME.BG_PITCH_ALT, THEME.LIME);
      const stageHint = st.homeScore < 1
        ? tr('md.pro_hint_1')
        : st.awayScore >= 3 && st.homeScore < 2
        ? tr('md.pro_hint_2')
        : st.homeScore === 2
        ? tr('md.pro_hint_3')
        : st.homeScore === 3
        ? tr('md.pro_hint_4')
        : tr('md.pro_hint_5');
      drawRoundRect(ctx, 274, 622, 198, 48, 6, 'rgba(14, 32, 25, 0.72)', THEME.HUD_BORDER, 1.2);
      drawWrappedText(ctx, stageHint, 282, 628, 182, 18, { size: 12, bold: true, color: THEME.PAPER_CREAM, maxLines: 2 });
      const chenNow = st.players.find(p => p.team === this.userSide && p.id === 'prologue_st_19');
      const vetNow = st.players.find(p => p.team === this.userSide && (p.id === 'prologue_vet_10' || p.id === 'captain_lin_feng' || p.name.includes('\u6885\u5229\u7eb3') || p.name.toLowerCase().includes('meledona')));
      const focusLine = vetNow
        ? tr('md.pro_focus_vet', { captain: getPrologueCaptainName() })
        : chenNow && chenNow.fitness <= 35
        ? tr('md.pro_focus_cramp')
        : tr('md.pro_focus_fit', { fit: Math.round(chenNow?.fitness ?? 85) });
      drawText(ctx, focusLine, 276, 688, {
        size: 12,
        rawSize: true,
        bold: true,
        color: vetNow ? THEME.GOLD_LIGHT : chenNow && chenNow.fitness <= 35 ? '#FCA5A5' : THEME.LIME,
      });
    } else {
      // 底部左侧紧凑悬浮预案玻璃胶囊 (x: 266..480, y: 590..706)
      drawHudGlassPanel(ctx, 266, 590, 214, 116, { radius: 8, accentColor: THEME.BRASS });
      const presetHdr = fitText(ctx, `${curForm}·${tStyleName(curStyle)}`, 118, 12, true, true);
      drawText(ctx, presetHdr, 276, 606, { size: 12, rawSize: true, bold: true, color: THEME.BRASS });
      if (st.phase !== 'full_time') {
        drawButton(ctx, hits, 400, 594, 72, 24, tr('md.btn_tweak'), () => {
          this.openTacticalModal(st);
        }, { variant: 'primary', fontSize: 12, icon: 'gear' });
      }

      this.matchPresets.slice(0, 4).forEach((pr, pi) => {
        const col = pi % 2;
        const row = Math.floor(pi / 2);
        const bx = 274 + col * 100;
        const by = 624 + row * 40;
        const isAct = curForm === pr.formation && curStyle === pr.style;
        const rawLbl = isCJKLocale() ? `${pi + 1}.${pr.name.slice(0, 3)}` : `${pi + 1}.${pr.name}`;
        const label = isCJKLocale() ? rawLbl : fitTextWithShrink(ctx, rawLbl, 84, 10.5, { minSize: 9, bold: true }).text;
        drawButton(ctx, hits, bx, by, 96, 36, label, () => {
          this.engine!.setTactics(this.userSide, pr.formation, pr.style);
          this.triggerTacticsFeedback(pr.formation, pr.style);
          this.cardBanner = { text: tr('md.preset_switch', { name: pr.name, form: pr.formation, style: tStyleName(pr.style) }), color: '#38BDF8', timer: 2.0 };
        }, { active: isAct, variant: isAct ? 'primary' : 'ghost', fontSize: isCJKLocale() ? 12 : 10 });
      });
    }

    const prologueTut = this.isPrologueMode ? this.engine.getPrologueTutorialState() : null;
    const targetPrologueCardId = prologueTut?.waitingForCard === 1
      ? 'prologue_card_wing_stance'
      : prologueTut?.waitingForCard === 2
      ? 'prologue_card_wing_combo'
      : null;
    const firstPlayableCard = targetPrologueCardId
      ? this.handCards.find(c => c.id === targetPrologueCardId && !this.usedCardIds.has(c.id)) ?? null
      : null;
    const firstPlayableCardId = firstPlayableCard?.id ?? null;

    // 竖版实体教练手牌槽：序章与正式赛统一悬浮于南看台之上，无厚重黑底盒遮挡
    this.v6HoveredZone = null;
    this.v6HoveringCard = false;
    const cmdBackImg = AssetLoader.get('command_card_back');
    const curStance = st.teamStance?.[this.userSide] ?? curStyle;
    if (!this.isPrologueMode) {
      if (
        st.phase !== 'full_time' &&
        !this.tacticalModalOpen &&
        this.kickoffIntroTimer <= 0 &&
        !this.mangaCutIn.isActive() &&
        !st.activeSkillPrompt
      ) {
        TutorialAnchors.set('match_hand', { x: 492, y: 570, w: 522, h: 142, prefer: 'top' });
      }
      const curSeg = this.v6CurrentSegment;
      const segInfo = V6_SEGMENTS.find(s => s.key === curSeg) ?? V6_SEGMENTS[0];
      const cpCards = this.v6Checkpoints[curSeg] ?? [];
      const maxPlays = this.v6MaxPlaysPerSegment + this.v6BonusPlayCap;

      // 顶部悬浮紧凑赛段/TP 玻璃条 (x: 494..1012, y: 572..596)
      drawHudGlassPanel(ctx, 494, 572, 518, 24, { radius: 6, deep: true });
      V6_SEGMENTS.forEach((seg, si) => {
        const isCur = seg.key === curSeg;
        const isPast = this.v6TriggeredCheckpoints.has(seg.key) && !isCur;
        const sx = 500 + si * 62;
        const segTxt = seg.shortLabel.replace('+', '');
        drawBadge(
          ctx,
          sx,
          574,
          58,
          20,
          segTxt,
          isCur ? THEME.BRASS : isPast ? 'rgba(10, 22, 18, 0.72)' : 'rgba(17, 41, 32, 0.75)',
          isCur ? THEME.PAPER_INK : isPast ? THEME.TX3 : THEME.TX2
        );
      });
      drawText(ctx, tr('md.tp_bar', { tp: this.v6Tp, used: this.v6CheckpointPlayedCount, max: maxPlays }), 754, 584, {
        size: 12.5,
        rawSize: true,
        bold: true,
        color: this.v6Tp > 0 ? THEME.LIME : THEME.TX2,
        mono: true,
      });
      if (this.v6HasEmergencyCall && !this.v6EmergencyUsed && st.phase !== 'full_time') {
        drawButton(ctx, hits, 916, 572, 90, 24, tr('md.btn_burst_tp'), () => {
          this.v6EmergencyUsed = true;
          this.v6Tp += 2;
          this.v6BonusPlayCap += 1;
          SoundEngine.playRewardChime();
          this.cardBanner = {
            text: tr('md.emergency_banner'),
            color: THEME.BRASS,
            timer: 2.5,
          };
        }, { variant: 'gold', fontSize: 12 });
      }

      let hoverV6: { entry: V6CompiledDirectiveEntry; x: number; y: number; effCost: number; canPlay: boolean } | null = null;
      const fanAngles = [-2.0, -0.6, 0.6, 2.0];
      const fanArcY = [3, 0, 0, 3];
      cpCards.slice(0, 4).forEach((entry, ci) => {
        const { def } = entry;
        const effCost = this.getEffectiveV6CardCost(entry);
        const cx = 500 + ci * 128;
        const cy = 608 + (fanArcY[ci] ?? 0);
        const cw = 120;
        const ch = 102;
        const used = this.v6CheckpointUsedIds.has(def.id);
        const playCapFull = this.v6CheckpointPlayedCount >= maxPlays;
        const canPlay = !used && !playCapFull && st.phase !== 'full_time' && this.v6Tp >= effCost;
        const isSel = this.selectedV6CardId === def.id && canPlay;
        const isHov = hits.isHovered(cx, cy - 16, cw, ch + 16);
        if (isSel || isHov) {
          this.v6HoveredZone = def.zone;
          if (!used && st.phase !== 'full_time') this.v6HoveringCard = true;
          hoverV6 = { entry, x: cx, y: cy, effCost, canPlay };
        }
        const liftY = isSel ? -10 : isHov && canPlay ? -6 : isHov ? -3 : 0;
        const tiltDeg = isSel ? 0 : (fanAngles[ci] ?? 0);
        const isScoutDisc = !used && this.v6ScoutDiscountZones.has(def.zone) && effCost < def.tpCost;
        const stampTf = used && this.lastStampedV6Id === def.id ? this.cardPlayStamp.getTransform() : { scale: 1, alpha: 0.96 };

        renderDirectiveCardSlot(ctx, hits, {
          x: cx,
          y: cy,
          w: cw,
          h: ch,
          slotIndex: ci,
          variant: 'match_fan',
          compiled: entry,
          isSelected: isSel,
          isHovered: isHov,
          tiltDeg,
          liftY,
          isUsed: used,
          isPlayCapFull: playCapFull,
          canPlay,
          isScoutDiscount: isScoutDisc,
          effectiveCost: effCost,
          stampTransform: stampTf,
          onClick: () => {
            if (this.selectedV6CardId === def.id) {
              this.playV6Directive(entry);
            } else {
              SoundEngine.playClick();
              this.selectedV6CardId = def.id;
            }
          },
        });
      });

      // 抽出预览大号高清战术详情浮窗（暖纸卡 + 确认拍板按钮）
      if (hoverV6) {
        const { entry, x, effCost, canPlay } = hoverV6 as {
          entry: V6CompiledDirectiveEntry;
          x: number;
          y: number;
          effCost: number;
          canPlay: boolean;
        };
        const { def, effect } = entry;
        const zCol = def.zone === 'ATT' ? THEME.VERMILION : def.zone === 'MID' ? THEME.COBALT : '#15803D';
        const fw = 388;
        const fh = entry.enchant || entry.satellites.length > 0 ? 142 : 122;
        const tx = Math.min(626, Math.max(492, x - 90));
        const ty = 570 - fh;
        drawPrintCard(ctx, tx, ty, fw, fh, { paper: true, topBandColor: zCol, radius: 8, shadowOffset: 5 });
        drawBadge(
          ctx,
          tx + 12,
          ty + 14,
          72,
          22,
          `${def.zone === 'ATT' ? tr('md.zone_att') : def.zone === 'MID' ? tr('md.zone_mid') : tr('md.zone_def')}·${def.tendency === 'ATK' ? tr('md.tend_atk') : tr('md.tend_def')}`,
          THEME.BG_PANEL,
          THEME.LIME
        );
        drawText(ctx, def.name, tx + 90, ty + 25, { size: 15, bold: true, color: THEME.PAPER_INK, rawSize: true });
        drawText(ctx, `${tr('md.cost_tp', { n: effCost })} · ${effect.durationMinutes}'`, tx + fw - 14, ty + 25, {
          size: 13,
          bold: true,
          color: effCost < def.tpCost ? '#15803D' : THEME.PAPER_INK,
          align: 'right',
          mono: true,
          rawSize: true,
        });
        const hoverDirImg = AssetLoader.get(getDirectiveAssetId({ id: def.id, source: def.source, style: def.style, system: def.defenseSystem, tendency: def.tendency, zone: def.zone }));
        const hOx = hoverDirImg ? 64 : 0;
        if (hoverDirImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(tx + 12, ty + 42, 54, 54, 4);
          ctx.clip();
          ctx.drawImage(hoverDirImg, tx + 12, ty + 42, 54, 54);
          ctx.restore();
          drawRoundRect(ctx, tx + 12, ty + 42, 54, 54, 4, undefined, THEME.INK_LINE, 1.5);
        }
        drawText(ctx, fitText(ctx, tr('md.benefit_prefix', { text: def.benefitSummary }), fw - 28 - hOx, 13.5, true, true), tx + 14 + hOx, ty + 54, {
          size: 13.5,
          bold: true,
          color: '#15803D',
          rawSize: true,
        });
        const riskZeroed = entry.enchant === 'zero_risk' || (entry.satellites.includes('A') && def.satellites.A.removeRisk);
        if (riskZeroed) {
          drawText(
            ctx,
            fitText(ctx, tr('md.risk_cleared'), fw - 28 - hOx, 13, false, true),
            tx + 14 + hOx,
            ty + 78,
            { size: 13, color: THEME.COBALT, rawSize: true }
          );
        } else {
          const hRiskSegs = this.leagueRef
            ? getDirectiveRiskDisplaySegments(def.id, this.leagueRef.getV6Astrolabe(), this.leagueRef.getUserClub().style)
            : [{ text: def.riskSummary }];
          drawStrikeTextSegments(
            ctx,
            [{ text: tr('md.risk_prefix') }, ...hRiskSegs],
            tx + 14 + hOx,
            ty + 71,
            fw - 28 - hOx,
            16,
            { size: 13, color: THEME.VERMILION, highlightColor: '#15803D', maxLines: 1, rawSize: true }
          );
        }
        if (entry.enchant || entry.satellites.length > 0) {
          const enchTxt = entry.enchant ? `✦${V6_DIRECTIVE_ENCHANTS[entry.enchant].name}` : '';
          const satTxt = entry.satellites.length > 0 ? tr('md.sat_var_prefix', { sats: entry.satellites.join('+') }) : '';
          drawText(ctx, fitText(ctx, [enchTxt, satTxt].filter(Boolean).join(' · '), fw - 140, 12, true, true), tx + 14, ty + 102, {
            size: 12,
            bold: true,
            color: THEME.VIOLET,
            rawSize: true,
          });
        }
        if (this.selectedV6CardId === def.id && canPlay) {
          drawButton(ctx, hits, tx + fw - 118, ty + fh - 46, 106, 38, tr('md.btn_confirm_play'), () => {
            this.playV6Directive(entry);
          }, { variant: 'primary', fontSize: 13 });
        } else {
          drawText(ctx, tr('md.seg_previewing', { title: segInfo.title }), tx + fw - 14, ty + fh - 16, {
            size: 12,
            color: THEME.PAPER_MUTED,
            align: 'right',
            rawSize: true,
          });
        }
      }
    } else {
      // 序章统一采用 V6 悬浮四赛段条 + 扇形暖纸拍板手牌（与正式赛 1:1 视觉语言一致）
      const pCurSeg: V6CheckpointKey = st.minute >= 71 ? 's4' : 's3';
      const pSegInfo = V6_SEGMENTS.find(s => s.key === pCurSeg) ?? V6_SEGMENTS[2];
      drawHudGlassPanel(ctx, 494, 572, 518, 24, { radius: 6, deep: true });
      V6_SEGMENTS.forEach((seg, si) => {
        const isCur = seg.key === pCurSeg;
        const isPast = seg.key === 's1' || seg.key === 's2' || (pCurSeg === 's4' && seg.key === 's3');
        const sx = 500 + si * 62;
        const segTxt = seg.shortLabel.replace('+', '');
        drawBadge(
          ctx,
          sx,
          574,
          58,
          20,
          segTxt,
          isCur ? THEME.BRASS : isPast ? 'rgba(10, 22, 18, 0.72)' : 'rgba(17, 41, 32, 0.75)',
          isCur ? THEME.PAPER_INK : isPast ? THEME.TX3 : THEME.TX2
        );
      });
      drawText(ctx, tr('md.pro_tp_bar', { tp: this.tacticalEnergy }), 754, 584, {
        size: 12.5,
        rawSize: true,
        bold: true,
        color: this.tacticalEnergy > 0 ? THEME.LIME : THEME.TX2,
        mono: true,
      });

      let previewPrologue: { card: CommandCard; x: number; effCost: number; canPlay: boolean; zone: 'ATT' | 'MID' | 'DEF'; artId: ArtAssetId } | null = null;
      let prologueTutCardAnchor: TutorialAnchorRect | null = null;
      const fanAngles = [-1.8, 0, 1.8, 2.2];
      const fanArcY = [2, 0, 2, 4];
      this.handCards.slice(0, 4).forEach((card, ci) => {
        const cx = 500 + ci * 128;
        const cy = 608 + (fanArcY[ci] ?? 0);
        const cw = 120;
        const ch = 102;
        const used = this.usedCardIds.has(card.id);
        const evalCost = evaluateCardEffectiveCost(card, st, this.userSide, false);
        const effCost = Math.max(0, evalCost.cost - this.nextCardDiscount);
        const isTutTarget = firstPlayableCardId === card.id;
        const prologueLocked = !used && !isTutTarget;
        const canPlay = !used && st.phase !== 'full_time' && this.tacticalEnergy >= effCost && !prologueLocked;
        const isSel = (this.selectedCardId === card.id && canPlay) || isTutTarget;
        const isHov = hits.isHovered(cx, cy - 16, cw, ch + 16);
        const pZone: 'ATT' | 'MID' | 'DEF' = card.targetLine === 'ATT' ? 'ATT' : card.targetLine === 'DEF' ? 'DEF' : 'MID';
        const printArtId: ArtAssetId = card.id === 'prologue_card_wing_stance'
          ? 'dir_wp_atk'
          : card.id === 'prologue_card_wing_combo'
          ? 'dir_fu_setpiece_clutch'
          : card.id === 'prologue_card_captain_roar'
          ? 'dir_gp_atk'
          : getCommandCardArtId(card);
        if (isHov || (this.selectedCardId === card.id && canPlay)) {
          this.v6HoveredZone = pZone;
          if (!used && st.phase !== 'full_time') this.v6HoveringCard = true;
          previewPrologue = { card, x: cx, effCost, canPlay, zone: pZone, artId: printArtId };
        }
        const zCol = pZone === 'ATT' ? THEME.VERMILION : pZone === 'MID' ? THEME.COBALT : '#15803D';
        const liftY = isSel ? -10 : isHov && canPlay ? -6 : isHov ? -3 : 0;
        const cyL = cy + liftY;
        const isSignature = card.id === 'prologue_card_wing_combo';

        ctx.save();
        const tiltDeg = isSel ? 0 : (fanAngles[ci] ?? 0);
        ctx.translate(cx + cw / 2, cyL + ch / 2);
        ctx.rotate((tiltDeg * Math.PI) / 180);
        ctx.translate(-(cx + cw / 2), -(cyL + ch / 2));

        if (used) {
          drawPrintCard(ctx, cx, cyL, cw, ch, { paper: false, glass: true, radius: 7, shadowOffset: 2, strokeColor: THEME.HUD_BORDER, lineWidth: 1.5 });
        } else {
          drawPrintCard(ctx, cx, cyL, cw, ch, {
            paper: true,
            topBandColor: isTutTarget ? THEME.BRASS : isSignature ? THEME.BRASS : zCol,
            radius: 7,
            shadowOffset: isSel ? 6 : 4,
            strokeColor: isTutTarget ? '#FACC15' : isSel ? THEME.LIME : THEME.INK_LINE,
            lineWidth: isSel ? 3 : 2.5,
          });
          if (isSignature || isTutTarget) {
            ctx.fillStyle = 'rgba(216, 168, 66, 0.20)';
            ctx.fillRect(cx + 3, cyL + 7, cw - 6, ch - 10);
          }
        }

        ctx.save();
        if (used) ctx.globalAlpha = 0.24;
        else if (prologueLocked) ctx.globalAlpha = 0.78;
        drawBadge(
          ctx,
          cx + 6,
          cyL + 9,
          52,
          19,
          `${pZone === 'ATT' ? tr('md.zone_att_short') : pZone === 'MID' ? tr('md.zone_mid_short') : tr('md.zone_def_short')}·${tr('md.tend_atk')}`,
          used ? THEME.BG_DEEP : THEME.BG_PANEL,
          used ? THEME.TX3 : THEME.LIME
        );
        drawBadge(
          ctx,
          cx + cw - 48,
          cyL + 9,
          42,
          19,
          tr('md.cost_tp', { n: effCost }),
          used ? THEME.BG_DEEP : canPlay ? THEME.VERMILION : THEME.PAPER_WARM,
          used ? THEME.TX3 : canPlay ? THEME.PAPER_CREAM : THEME.PAPER_MUTED
        );

        const dirArtImg = AssetLoader.get(printArtId) ?? cmdBackImg;
        if (dirArtImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(cx + 6, cyL + 32, 34, 34, 3);
          ctx.clip();
          ctx.drawImage(dirArtImg, cx + 6, cyL + 32, 34, 34);
          ctx.restore();
          drawRoundRect(ctx, cx + 6, cyL + 32, 34, 34, 3, undefined, THEME.INK_LINE, 1.5);
        }
        const dirTitleX = dirArtImg ? cx + 44 : cx + 8;
        const dirTitleW = dirArtImg ? cw - 50 : cw - 16;
        drawWrappedText(ctx, card.name, dirTitleX, cyL + 32, dirTitleW, 16, {
          size: 12.5,
          rawSize: true,
          bold: true,
          color: used ? THEME.TX3 : THEME.PAPER_INK,
          maxLines: 2,
        });

        const routeTag = card.id === 'prologue_card_wing_combo' ? tr('md.route_fusion') : card.id === 'prologue_card_captain_roar' ? tr('md.pro_route_roar') : tr('md.pro_route_wing');
        drawText(ctx, routeTag, cx + cw / 2, cyL + 79, {
          size: 12,
          rawSize: true,
          bold: true,
          color: used ? THEME.TX3 : THEME.PAPER_MUTED,
          align: 'center',
        });

        const statusTxt = used
          ? tr('md.card_used')
          : isTutTarget
          ? tr('md.card_tap_play')
          : prologueLocked
          ? tr('md.card_wait_timing')
          : tr('md.card_preview');
        drawText(ctx, statusTxt, cx + cw / 2, cyL + 94, {
          size: 12,
          rawSize: true,
          bold: true,
          color: used ? THEME.TX3 : isTutTarget ? THEME.VERMILION : THEME.PAPER_MUTED,
          align: 'center',
        });
        ctx.restore();

        if (used) {
          const stTf = this.lastStampedV6Id === card.id ? this.cardPlayStamp.getTransform() : { scale: 1, alpha: 0.96 };
          ctx.save();
          ctx.globalAlpha = Math.max(0.2, stTf.alpha);
          drawStamp(ctx, tr('md.stamp_played'), cx + cw / 2, cyL + ch / 2 + 4, THEME.VERMILION, -10, stTf.scale * 0.88);
          ctx.restore();
        }
        if (isTutTarget) {
          prologueTutCardAnchor = { x: cx - 4, y: cyL - 4, w: cw + 8, h: ch + 8, prefer: 'top' };
        }
        ctx.restore();

        if (canPlay) {
          hits.addTouchTarget(cx, cy - 24, cw, ch + 24, () => {
            if (isTutTarget || this.selectedCardId === card.id) {
              this.playCommandCard(card);
            } else {
              SoundEngine.playClick();
              this.selectedCardId = card.id;
            }
          });
        } else if (prologueLocked && st.phase !== 'full_time') {
          hits.addTouchTarget(cx, cy - 24, cw, ch + 24, () => {
            SoundEngine.playWarning();
            this.cardBanner = {
              text: tr('md.pro_wait_warn'),
              color: '#FBBF24',
              timer: 2.4,
            };
          });
        }
      });

      if (prologueTut?.waitingForCard && prologueTutCardAnchor && st.phase !== 'full_time' && !this.tacticalModalOpen) {
        const cardBadge = prologueTut.waitingForCard === 1 ? tr('md.pro_tut_badge1') : tr('md.pro_tut_badge2');
        const tipMsg = prologueTut.waitingForCard === 1
          ? tr('md.pro_tut_tip1', { card: firstPlayableCard?.name ?? tr('md.pro_card1_name') })
          : tr('md.pro_tut_tip2', { card: firstPlayableCard?.name ?? tr('md.pro_card2_name') });
        renderContextualGuideNote(ctx, prologueTutCardAnchor, {
          badge: cardBadge,
          title: this.prologueWaitTimer >= 25 ? tr('md.pro_tut_nudge', { card: firstPlayableCard?.name ?? tr('md.pro_card_fallback') }) : tipMsg,
          accent: THEME.BRASS,
          compactStrip: true,
          elapsedSec: this.elapsedSec,
          stripMaxY: 562,
        });
      }

      if (previewPrologue && !st.activeSkillPrompt) {
        const { card, x, effCost, canPlay, zone, artId } = previewPrologue as {
          card: CommandCard;
          x: number;
          effCost: number;
          canPlay: boolean;
          zone: 'ATT' | 'MID' | 'DEF';
          artId: ArtAssetId;
        };
        const zCol = zone === 'ATT' ? THEME.VERMILION : zone === 'MID' ? THEME.COBALT : '#15803D';
        const fw = 388;
        const fh = 122;
        const tx = Math.min(626, Math.max(492, x - 90));
        const ty = 570 - fh;
        drawPrintCard(ctx, tx, ty, fw, fh, { paper: true, topBandColor: zCol, radius: 8, shadowOffset: 5 });
        drawBadge(
          ctx,
          tx + 12,
          ty + 14,
          72,
          22,
          `${zone === 'ATT' ? tr('md.zone_att') : zone === 'MID' ? tr('md.zone_mid') : tr('md.zone_def')}·${tr('md.tend_atk')}`,
          THEME.BG_PANEL,
          THEME.LIME
        );
        drawText(ctx, card.name, tx + 90, ty + 25, { size: 15, bold: true, color: THEME.PAPER_INK, rawSize: true });
        drawText(ctx, `${tr('md.cost_tp', { n: effCost })} · ${card.durationMinutes}'`, tx + fw - 14, ty + 25, {
          size: 13,
          bold: true,
          color: THEME.PAPER_INK,
          align: 'right',
          mono: true,
          rawSize: true,
        });
        const hoverDirImg = AssetLoader.get(artId) ?? cmdBackImg;
        const hOx = hoverDirImg ? 64 : 0;
        if (hoverDirImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(tx + 12, ty + 42, 54, 54, 4);
          ctx.clip();
          ctx.drawImage(hoverDirImg, tx + 12, ty + 42, 54, 54);
          ctx.restore();
          drawRoundRect(ctx, tx + 12, ty + 42, 54, 54, 4, undefined, THEME.INK_LINE, 1.5);
        }
        drawText(ctx, fitText(ctx, tr('md.benefit_prefix', { text: card.summary }), fw - 28 - hOx, 13.5, true, true), tx + 14 + hOx, ty + 54, {
          size: 13.5,
          bold: true,
          color: '#15803D',
          rawSize: true,
        });
        drawText(
          ctx,
          fitText(ctx, tr('md.intent_prefix', { text: formatCardHumanIntent(card) }), fw - 28 - hOx, 13, false, true),
          tx + 14 + hOx,
          ty + 78,
          { size: 13, color: THEME.COBALT, rawSize: true }
        );
        if (canPlay) {
          drawButton(ctx, hits, tx + fw - 118, ty + fh - 46, 106, 38, tr('md.btn_confirm_play'), () => {
            this.playCommandCard(card);
          }, { variant: 'primary', fontSize: 13 });
        } else {
          drawText(ctx, tr('md.seg_waiting', { title: pSegInfo.title }), tx + fw - 14, ty + fh - 16, {
            size: 12,
            color: THEME.PAPER_MUTED,
            align: 'right',
            rawSize: true,
          });
        }
      }
    }

    // 5. 右侧面板（默认折叠为右上紧凑迷你统计胶囊，东看台 100% 透出；按 Tab 或点[详细统计]展开完整半透明抽屉）
    const subsUsed = this.userSide === 'home' ? st.homeSubsUsed : st.awaySubsUsed;
    const hStat = st.stats.home;
    const aStat = st.stats.away;
    const totTicksMini = hStat.possessionTicks + aStat.possessionTicks || 1;
    const hPossMini = Math.round((hStat.possessionTicks / totTicksMini) * 100);

    if (!this.hudDataExpanded) {
      // 默认沉浸态：右上迷你数据 + 换人胶囊 (x: 1036..1266, y: 66..152)
      drawHudGlassPanel(ctx, 1036, 66, 230, 86, { radius: 8, accentColor: THEME.COBALT });
      drawText(ctx, tr('md.mini_poss', { h: hPossMini, a: 100 - hPossMini }), 1048, 82, { size: 12, bold: true, color: THEME.TX1, mono: true, rawSize: true });
      drawText(ctx, tr('md.mini_shots', { h: hStat.shots, a: aStat.shots }), 1148, 82, { size: 12, bold: true, color: THEME.LIME, align: 'center', mono: true, rawSize: true });
      drawText(ctx, `xG ${hStat.xG.toFixed(1)}:${aStat.xG.toFixed(1)}`, 1254, 82, { size: 12, bold: true, color: THEME.GOLD_LIGHT, align: 'right', mono: true, rawSize: true });

      const possRatio = Math.max(0.08, Math.min(0.92, hPossMini / 100));
      drawRoundRect(ctx, 1048, 96, 206, 6, 3, 'rgba(10, 22, 18, 0.8)', THEME.HUD_BORDER, 1);
      drawRoundRect(ctx, 1049, 97, 204 * possRatio, 4, 2, homeKit.primary);
      drawRoundRect(ctx, 1049 + 204 * possRatio, 97, 204 * (1 - possRatio), 4, 2, awayKit.primary);

      drawButton(ctx, hits, 1046, 110, 102, 34, tr('md.btn_full_stats'), () => {
        this.hudDataExpanded = true;
        this.rightTab = 'stats';
      }, { variant: 'ghost', fontSize: 12 });
      const canCompactSub = !this.isPrologueMode || !!prologueTut?.waitingForSub;
      drawButton(ctx, hits, 1154, 110, 102, 34, tr('md.btn_subs_count', { used: subsUsed }), () => {
        if (st.phase !== 'full_time' && canCompactSub) this.openTacticalModal(st);
      }, { variant: canCompactSub ? 'primary' : 'ghost', disabled: st.phase === 'full_time' || !canCompactSub, fontSize: 12 });
    } else {
    drawHudGlassPanel(ctx, 1064, 66, 204, 642, { radius: 8, accentColor: THEME.COBALT, deep: true });
    if (this.isPrologueMode) {
      const canPrologueSub = !!prologueTut?.waitingForSub;
      drawButton(
        ctx,
        hits,
        1074,
        80,
        186,
        40,
        canPrologueSub ? tr('md.btn_sub_tactics', { used: subsUsed }) : tr('md.btn_sub_wait'),
        () => {
          if (st.phase !== 'full_time' && canPrologueSub) this.openTacticalModal(st);
        },
        { variant: canPrologueSub ? 'gold' : 'primary', disabled: st.phase === 'full_time' || !canPrologueSub, fontSize: 12 }
      );

      drawText(ctx, tr('md.pro_focus_title'), 1076, 138, { size: 13.5, bold: true, color: THEME.BRASS, rawSize: true });
      const chen = st.players.find(p => p.team === this.userSide && p.id === 'prologue_st_19');
      const linOnPitch = st.players.find(p => p.team === this.userSide && (p.id === 'prologue_vet_10' || p.id === 'captain_lin_feng' || p.name.includes('\u6885\u5229\u7eb3') || p.name.includes('\u6797\u950b') || p.name.toLowerCase().includes('meledona')));
      const linSub = (this.userSide === 'home' ? st.homeSubs : st.awaySubs).find(p => p.id === 'prologue_vet_10' || p.id === 'captain_lin_feng' || p.name.includes('\u6885\u5229\u7eb3') || p.name.includes('\u6797\u950b') || p.name.toLowerCase().includes('meledona'));
      const linObj = linOnPitch ?? linSub;
      if (chen) {
        const fit = Math.round(chen.fitness);
        const isCramped = fit <= 35;
        drawRoundRect(ctx, 1074, 156, 186, 94, 6, THEME.BG_CARD_DARK, isCramped ? THEME.VERMILION : THEME.INK_LINE, 2);
        drawPlayerAvatar(ctx, 1080, 164, 38, 42, { id: 'prologue_st_19', name: tr('md.pro_chen_name'), age: 21, role: 'ST', tier: 'A' }, homeClub, { radius: 6 });
        drawText(ctx, `#19 ${tr('md.pro_chen_name')}`, 1124, 174, { size: 12.5, bold: true, color: THEME.TX1, rawSize: true });
        drawText(ctx, isCramped ? tr('md.cramp_badge') : tr('md.fit_pct', { fit }), 1252, 196, { size: 11.5, bold: true, color: isCramped ? '#FCA5A5' : THEME.LIME, align: 'right', rawSize: true });
        drawText(ctx, tr('md.goals_cnt', { n: chen.matchStats.goals }), 1124, 196, { size: 11.5, color: '#93C5FD', rawSize: true });
        drawText(ctx, isCramped ? tr('md.pro_chen_cramp_desc') : tr('md.pro_chen_desc'), 1082, 228, { size: 11.5, color: isCramped ? '#FCA5A5' : THEME.TX2, rawSize: true });
      }
      if (linObj) {
        drawRoundRect(ctx, 1074, 262, 186, 102, 6, THEME.BG_CARD_DARK, linOnPitch ? THEME.BRASS : THEME.INK_LINE, 2);
        drawPlayerAvatar(ctx, 1080, 270, 40, 44, { id: 'prologue_vet_10', name: getPrologueCaptainName(), age: 38, role: 'ST', tier: 'S', isCaptain: true }, homeClub, { radius: 6 });
        drawText(ctx, `#10 ${getPrologueCaptainName()}`, 1126, 282, { size: 12.5, bold: true, color: THEME.BRASS, rawSize: true });
        drawText(ctx, linOnPitch ? tr('md.pro_vet_on') : tr('md.pro_vet_bench'), 1126, 304, { size: 11.5, bold: true, color: linOnPitch ? THEME.LIME : THEME.BRASS, rawSize: true });
        drawText(ctx, tr('md.pro_vet_role'), 1082, 332, { size: 11.5, color: THEME.TX1, rawSize: true });
        drawText(ctx, linOnPitch ? tr('md.pro_vet_on_desc') : tr('md.pro_vet_bench_desc'), 1082, 350, { size: 11.5, color: THEME.BRASS, rawSize: true });
      }
      const totShotsH = st.stats.home.shots;
      const totShotsA = st.stats.away.shots;
      drawRoundRect(ctx, 1074, 378, 186, 70, 6, THEME.BG_CARD_DARK, THEME.INK_LINE, 2);
      drawText(ctx, tr('md.brief_title'), 1084, 394, { size: 12, bold: true, color: THEME.TX2, rawSize: true });
      drawText(ctx, `${tr('md.mini_shots', { h: totShotsH, a: totShotsA })} | xG ${st.stats.home.xG.toFixed(1)}:${st.stats.away.xG.toFixed(1)}`, 1167, 424, { size: 12, bold: true, color: THEME.LIME, align: 'center', mono: true, rawSize: true });
    } else {
      drawButton(ctx, hits, 1072, 76, 88, 36, tr('md.btn_live_stats'), () => {
        this.rightTab = 'stats';
      }, { active: this.rightTab === 'stats', fontSize: 12 });
      drawButton(ctx, hits, 1166, 76, 94, 36, tr('md.btn_subs_count', { used: subsUsed }), () => {
        if (st.phase !== 'full_time') this.openTacticalModal(st);
      }, { variant: 'primary', disabled: st.phase === 'full_time', fontSize: 12 });

      if (this.rightTab === 'stats') {
        const h = st.stats.home;
        const a = st.stats.away;
        const tot = h.possessionTicks + a.possessionTicks || 1;
        const hPoss = Math.round((h.possessionTicks / tot) * 100);
        const hAcc = h.passes > 0 ? Math.round((h.passesSuccess / h.passes) * 100) : 0;
        const aAcc = a.passes > 0 ? Math.round((a.passesSuccess / a.passes) * 100) : 0;

        const rows: Array<[string, string, string, number]> = [
          [tr('md.st_poss'), `${hPoss}%`, `${100 - hPoss}%`, hPoss / 100],
          [tr('md.st_shots'), `${h.shots}(${h.shotsOnTarget})`, `${a.shots}(${a.shotsOnTarget})`, h.shots / Math.max(1, h.shots + a.shots)],
          [tr('md.st_xg'), h.xG.toFixed(2), a.xG.toFixed(2), h.xG / Math.max(0.01, h.xG + a.xG)],
          [tr('md.st_pass'), `${h.passes}(${hAcc}%)`, `${a.passes}(${aAcc}%)`, h.passes / Math.max(1, h.passes + a.passes)],
          [tr('md.st_tackles'), `${h.tackles}`, `${a.tackles}`, h.tackles / Math.max(1, h.tackles + a.tackles)],
          [tr('md.st_int'), `${h.interceptions}`, `${a.interceptions}`, h.interceptions / Math.max(1, h.interceptions + a.interceptions)],
          [tr('md.st_saves'), `${h.saves}`, `${a.saves}`, h.saves / Math.max(1, h.saves + a.saves)],
          [tr('md.st_corners'), `${h.corners}`, `${a.corners}`, h.corners / Math.max(1, h.corners + a.corners)],
          [tr('md.st_fouls'), `${h.fouls}(${h.yellowCards})`, `${a.fouls}(${a.yellowCards})`, h.fouls / Math.max(1, h.fouls + a.fouls)],
        ];

        let ry = 136;
        for (const [label, hv, av, ratio] of rows) {
          drawText(ctx, hv, 1076, ry, { size: 14, bold: true, mono: true, color: THEME.TX1, rawSize: true });
          drawText(ctx, av, 1258, ry, { size: 14, bold: true, align: 'right', mono: true, color: THEME.TX1, rawSize: true });
          drawText(ctx, label, 1167, ry, { size: 11.5, rawSize: true, color: THEME.TX2, align: 'center' });
          drawRoundRect(ctx, 1076, ry + 16, 182, 7, 2, 'rgba(10, 22, 18, 0.78)', THEME.HUD_BORDER, 1);
          const r = Math.max(0.05, Math.min(0.95, isNaN(ratio) ? 0.5 : ratio));
          drawRoundRect(ctx, 1077, ry + 17, 180 * r, 5, 1, homeKit.primary);
          drawRoundRect(ctx, 1077 + 180 * r, ry + 17, 180 * (1 - r), 5, 1, awayKit.primary);
          ry += 60;
        }
      } else {
        drawText(ctx, tr('md.dugout_pick_out'), 1076, 134, { size: 11.5, bold: true, color: THEME.GOLD_LIGHT });
        const onPitch = st.players
          .filter(p => p.team === this.userSide && !p.redCard)
          .sort((a, b) => a.fitness - b.fitness);

        onPitch.slice(0, 11).forEach((p, i) => {
          const py = 148 + i * 28;
          const sel = this.selectedOutId === p.id;
          drawRoundRect(ctx, 1074, py, 186, 24, 4, sel ? '#3B1E24' : THEME.BG_CARD, sel ? THEME.RED_LIGHT : THEME.BORDER);
          drawBadge(ctx, 1078, py + 4, 28, 16, p.role, '#1E293B', THEME.TX2);
          drawText(ctx, p.name.slice(0, 5), 1110, py + 12, { size: 11.5 });
          drawText(ctx, `${Math.round(p.fitness)}%`, 1254, py + 12, {
            size: 11.5,
            bold: true,
            color: p.fitness < 55 ? THEME.RED_LIGHT : THEME.GREEN,
            align: 'right',
            mono: true,
          });
          hits.addTouchTarget(1074, py, 186, 24, () => {
            this.selectedOutId = p.id;
          });
        });

        drawText(ctx, this.selectedOutId ? tr('md.dugout_pick_in') : tr('md.dugout_wait_out'), 1076, 472, {
          size: 11.5,
          color: this.selectedOutId ? THEME.GREEN : THEME.TX2,
        });
        const subs = this.userSide === 'home' ? st.homeSubs : st.awaySubs;
        subs.slice(0, 5).forEach((sub, i) => {
          const sy = 486 + i * 38;
          const canSub = !!this.selectedOutId && subsUsed < 5;
          drawRoundRect(ctx, 1074, sy, 186, 32, 5, THEME.BG_CARD, canSub ? THEME.GREEN : THEME.BORDER);
          drawBadge(ctx, 1078, sy + 7, 28, 18, sub.role, '#1E293B', THEME.TX2);
          drawText(ctx, sub.name.slice(0, 5), 1112, sy + 16, { size: 11.5, bold: true });
          drawText(ctx, `${sub.traits?.[0] ? tTrait(sub.traits[0]) : ''}`, 1254, sy + 16, { size: 11, color: THEME.BLUE_LIGHT, align: 'right' });
          if (canSub) {
            hits.addTouchTarget(1074, sy, 186, 32, () => {
              const outP = onPitch.find(x => x.id === this.selectedOutId);
              this.engine!.substitute(this.userSide, this.selectedOutId!, sub.id);
              this.stadiumBowl.triggerSubBoard(outP ? `#${outP.shirtNumber}` : '', outP?.name || '', `#${sub.shirtNumber}`, sub.name);
              this.selectedOutId = null;
            });
          }
        });
      }
    }
    }

    if (prologueTut?.waitingForSub && st.phase !== 'full_time' && !this.tacticalModalOpen) {
      const subsUsedNow = this.userSide === 'home' ? st.homeSubsUsed : st.awaySubsUsed;
      drawRoundRect(ctx, 1036, 90, 222, 44, 8, THEME.BG_DEEP, THEME.GOLD_LIGHT, 2.2);
      drawButton(ctx, hits, 1042, 96, 210, 32, tr('md.btn_sub_tactics', { used: subsUsedNow }), () => {
        if (st.phase !== 'full_time') this.openTacticalModal(st);
      }, { variant: 'gold', fontSize: 12 });
      renderContextualGuideNote(ctx, { x: 1036, y: 90, w: 222, h: 44, prefer: 'left' }, {
        badge: tr('md.pro_sub_badge'),
        title: tr('md.pro_sub_guide_title'),
        body: tr('md.pro_sub_guide_body'),
        accent: THEME.BRASS,
        elapsedSec: this.elapsedSec,
      });
    }

    if (this.kickoffIntroTimer > 0) {
      this.renderKickoffOverlay(ctx, hits, st, homeClub, awayClub);
    } else if (st.phase === 'full_time' && !this.fullTimeDismissed && !this.tacticalModalOpen) {
      this.renderFullTimeOverlay(ctx, hits, st, league, homeClub, awayClub, onMatchFinished);
    }

    if (this.tacticalModalOpen) {
      this.renderTacticalModal(ctx, hits, st);
    }

    if (this.mangaCutIn.isActive()) {
      this.mangaCutIn.render(ctx, THEME.W, THEME.H);
      hits.add(0, 0, THEME.W, THEME.H, () => {
        this.mangaCutIn.dismiss();
      });
    }
  }

  public onPointerDown(x: number, y: number): void {
    if (!this.tacticalModalOpen || !this.engine) return;
    this.modalSuppressNextClick = false;
    const st = this.engine.getState();
    const subsUsed = this.userSide === 'home' ? st.homeSubsUsed : st.awaySubsUsed;
    for (const pb of this.modalPitchBoxes) {
      if (x >= pb.x && x <= pb.x + pb.w && y >= pb.y && y <= pb.y + pb.h) {
        this.modalDrag = { kind: 'pitch', id: pb.id, name: pb.name, role: pb.role, shirtNumber: pb.shirtNumber, startX: x, startY: y, x, y, active: false };
        return;
      }
    }
    if (subsUsed < 5) {
      for (const bb of this.modalBenchBoxes) {
        if (x >= bb.x && x <= bb.x + bb.w && y >= bb.y && y <= bb.y + bb.h) {
          this.modalDrag = { kind: 'bench', id: bb.id, name: bb.name, role: bb.role, shirtNumber: bb.shirtNumber, startX: x, startY: y, x, y, active: false };
          return;
        }
      }
    }
  }

  public onPointerMove(x: number, y: number): void {
    if (!this.modalDrag) return;
    this.modalDrag.x = x;
    this.modalDrag.y = y;
    if (!this.modalDrag.active && Math.hypot(x - this.modalDrag.startX, y - this.modalDrag.startY) >= 8) {
      this.modalDrag.active = true;
      this.modalSuppressNextClick = true;
    }
  }

  public onPointerUp(x: number, y: number): void {
    const drag = this.modalDrag;
    this.modalDrag = null;
    if (!drag || !drag.active || !this.tacticalModalOpen || !this.engine) return;
    const st = this.engine.getState();
    const subsUsed = this.userSide === 'home' ? st.homeSubsUsed : st.awaySubsUsed;
    const testPts: Array<[number, number]> = [[x, y], [x, y - 28]];

    if (drag.kind === 'bench' && subsUsed < 5) {
      for (const [tx, ty] of testPts) {
        const target = this.modalPitchBoxes.find(pb => tx >= pb.x && tx <= pb.x + pb.w && ty >= pb.y && ty <= pb.y + pb.h);
        if (target) {
          const res = this.engine.substitute(this.userSide, target.id, drag.id);
          if (res.ok) {
            SoundEngine.playClick();
            this.stadiumBowl.triggerSubBoard(`#${target.shirtNumber}`, target.name, `#${drag.shirtNumber}`, drag.name);
            this.modalSwapRipple = { x: target.cx, y: target.cy, startMs: performance.now() };
            this.modalBanner = tr('md.modal_sub_done', { out: target.name, in: drag.name });
            this.selectedOutId = null;
            this.selectedBenchId = null;
            this.modalSelectedPitchId = null;
            this.modalSwapMode = false;
          }
          return;
        }
      }
    } else if (drag.kind === 'pitch') {
      for (const [tx, ty] of testPts) {
        const targetPitch = this.modalPitchBoxes.find(pb => pb.id !== drag.id && tx >= pb.x && tx <= pb.x + pb.w && ty >= pb.y && ty <= pb.y + pb.h);
        if (targetPitch) {
          if (this.engine.swapPlayerSlots(this.userSide, drag.id, targetPitch.id)) {
            SoundEngine.playClick();
            this.modalSwapRipple = { x: targetPitch.cx, y: targetPitch.cy, startMs: performance.now() };
            this.modalBanner = tr('md.modal_swap_done', { a: drag.name, b: targetPitch.name });
            this.selectedOutId = null;
            this.modalSelectedPitchId = null;
            this.modalSwapMode = false;
          }
          return;
        }
        if (subsUsed < 5) {
          const targetBench = this.modalBenchBoxes.find(bb => tx >= bb.x && tx <= bb.x + bb.w && ty >= bb.y && ty <= bb.y + bb.h);
          if (targetBench) {
            const res = this.engine.substitute(this.userSide, drag.id, targetBench.id);
            if (res.ok) {
              SoundEngine.playClick();
              this.stadiumBowl.triggerSubBoard(`#${drag.shirtNumber}`, drag.name, `#${targetBench.shirtNumber}`, targetBench.name);
              this.modalSwapRipple = { x: targetBench.x + targetBench.w / 2, y: targetBench.y + targetBench.h / 2, startMs: performance.now() };
              this.modalBanner = tr('md.modal_sub_done', { out: drag.name, in: targetBench.name });
              this.selectedOutId = null;
              this.selectedBenchId = null;
              this.modalSelectedPitchId = null;
              this.modalSwapMode = false;
            }
            return;
          }
        }
      }
    }
  }

  private openTacticalModal(st: MatchState): void {
    this.wasPausedBeforeModal = this.isPaused;
    this.isPaused = true;
    this.draftForm = this.userSide === 'home' ? st.homeFormation : st.awayFormation;
    this.draftStyle = this.userSide === 'home' ? st.homeStyle : st.awayStyle;
    this.modalSysTab = getDefenseSystem(this.draftForm);
    this.modalSelectedPitchId = null;
    this.modalSwapMode = false;
    this.selectedOutId = null;
    this.selectedBenchId = null;
    this.modalDrag = null;
    this.modalSuppressNextClick = false;
    this.benchFilter = 'ALL';
    this.benchPage = 0;
    this.modalBanner = tr('md.modal_banner_default');
    this.tacticalModalOpen = true;
    SoundEngine.playClick();
  }

  private renderTacticalModal(ctx: CanvasRenderingContext2D, hits: HitRegistry, st: MatchState): void {
    ctx.fillStyle = 'rgba(7, 16, 12, 0.88)';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    hits.clear();
    this.modalPitchBoxes = [];
    this.modalBenchBoxes = [];

    const mx = 24;
    const my = 18;
    const mw = 1232;
    const mh = 684;
    drawPrintCard(ctx, mx, my, mw, mh, { paper: false, topBandColor: THEME.BRASS, radius: 12, shadowOffset: 6, strokeColor: THEME.INK_LINE, lineWidth: 2.5 });

    const modalPrologueTut = this.isPrologueMode && this.engine ? this.engine.getPrologueTutorialState() : null;
    const vetOnPitch = this.isPrologueMode && st.players.some(p => p.team === this.userSide && (p.id === 'prologue_vet_10' || p.id === 'captain_lin_feng' || p.name.includes('\u6885\u5229\u7eb3') || p.name.includes('\u6797\u950b') || p.name.toLowerCase().includes('meledona')));
    const capName = getPrologueCaptainName();
    const modalSubTip = modalPrologueTut?.waitingForSub
      ? !this.selectedOutId
        ? tr('md.modal_pro_tip1', { captain: capName })
        : tr('md.modal_pro_tip2', { captain: capName })
      : vetOnPitch
      ? tr('md.modal_pro_tip_done')
      : (this.modalBanner || tr('md.modal_banner_default'));

    drawText(ctx, tr('md.modal_title', { min: st.minute }), mx + 24, my + 28, { size: 19, bold: true, color: THEME.GOLD_LIGHT });
    drawText(ctx, modalSubTip, mx + 24, my + 52, {
      size: 12,
      bold: !!(modalPrologueTut?.waitingForSub || vetOnPitch),
      color: (modalPrologueTut?.waitingForSub || vetOnPitch) ? THEME.GOLD_HOT : THEME.LIME,
    });

    drawButton(ctx, hits, mx + mw - 300, my + 16, 92, 34, tr('md.btn_cancel'), () => {
      this.tacticalModalOpen = false;
      this.modalDrag = null;
      this.isPaused = this.wasPausedBeforeModal;
    }, { variant: 'ghost', fontSize: 12 });

    const saveBtnRect = { x: mx + mw - 196, y: my + 16, w: 174, h: 34 };
    drawButton(ctx, hits, saveBtnRect.x, saveBtnRect.y, saveBtnRect.w, saveBtnRect.h, tr('md.btn_save_resume'), () => {
      const prevForm = this.userSide === 'home' ? st.homeFormation : st.awayFormation;
      const prevStyle = this.userSide === 'home' ? st.homeStyle : st.awayStyle;
      const changedForm = prevForm !== this.draftForm ? this.draftForm : undefined;
      const changedStyle = prevStyle !== this.draftStyle ? this.draftStyle : undefined;
      this.engine!.setTactics(this.userSide, this.draftForm, this.draftStyle);
      if (changedForm || changedStyle) {
        this.triggerTacticsFeedback(changedForm, changedStyle);
      }
      this.tacticalModalOpen = false;
      this.modalDrag = null;
      this.isPaused = false;
      SoundEngine.playClick();
    }, { variant: 'gold', fontSize: 12, icon: 'save' });
    let modalGuideAnchor: { rect: TutorialAnchorRect; badge: string; title: string; body: string } | null = null;
    if (vetOnPitch && !modalPrologueTut?.waitingForSub) {
      modalGuideAnchor = {
        rect: { x: saveBtnRect.x - 3, y: saveBtnRect.y - 3, w: saveBtnRect.w + 6, h: saveBtnRect.h + 6, prefer: 'bottom' },
        badge: tr('md.pro_sub_badge'),
        title: tr('md.modal_pro_done_title'),
        body: tr('md.modal_pro_done_body'),
      };
    }

    drawChamferPanel(ctx, 40, 82, 304, 604, 10, THEME.BG_CARD, THEME.BORDER);
    drawText(ctx, tr('md.modal_sec1'), 56, 102, { size: 12, bold: true, color: THEME.GOLD_LIGHT });
    SYS_CYCLE.forEach((sys, si) => {
      const lbl = sys === '4-back' ? tr('md.sys_4') : sys === '3-back' ? tr('md.sys_3') : tr('md.sys_5');
      drawButton(ctx, hits, 56 + si * 92, 118, 86, 24, lbl, () => {
        this.modalSysTab = sys;
      }, { active: this.modalSysTab === sys, fontSize: 12 });
    });
    const sysForms = FORMATION_SYSTEMS[this.modalSysTab].formations;
    sysForms.forEach((f, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      drawButton(ctx, hits, 56 + col * 138, 150 + row * 28, 130, 24, f, () => {
        this.draftForm = f;
        this.modalSysTab = getDefenseSystem(f);
      }, { active: this.draftForm === f, fontSize: 12 });
    });

    drawText(ctx, tr('md.modal_sec2'), 56, 272, { size: 12, bold: true, color: THEME.GOLD_LIGHT });
    STYLES_SHORT.forEach((s, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      drawButton(ctx, hits, 56 + col * 138, 288 + row * 34, 130, 28, tStyleName(s), () => {
        this.draftStyle = s;
      }, { active: this.draftStyle === s, fontSize: 12 });
    });

    const pr = TACTICAL_PRESETS[this.draftStyle];
    drawRoundRect(ctx, 56, 398, 272, 92, 8, 'rgba(11, 17, 30, 0.85)', THEME.BORDER_GOLD);
    drawText(ctx, `${this.draftForm} · ${tStyleName(this.draftStyle)}`, 68, 414, { size: 12, bold: true, color: THEME.GOLD_LIGHT });
    drawText(ctx, tr('md.modal_style_l1', { lh: `${pr.lineHeight >= 0 ? '+' : ''}${pr.lineHeight}`, press: Math.round(pr.pressIntensity * 100) }), 68, 438, { size: 12, color: '#38BDF8', mono: true });
    drawText(ctx, tr('md.modal_style_l2', { tempo: pr.tempo.toFixed(2), dir: Math.round(pr.directness * 100) }), 68, 460, { size: 12, color: THEME.GREEN, mono: true });

    drawText(ctx, tr('md.modal_sec3'), 56, 510, { size: 12, bold: true, color: THEME.GOLD_LIGHT });
    this.matchPresets.slice(0, 4).forEach((pre, pi) => {
      const col = pi % 2;
      const row = Math.floor(pi / 2);
      const preLbl = isCJKLocale() ? `${pre.name.slice(0, 4)} (${pre.formation})` : `${pre.name} (${pre.formation})`;
      drawButton(ctx, hits, 56 + col * 138, 528 + row * 40, 130, 32, preLbl, () => {
        this.draftForm = pre.formation;
        this.draftStyle = pre.style;
        this.modalSysTab = getDefenseSystem(pre.formation);
        this.modalBanner = tr('md.modal_preset_applied', { name: pre.name, form: pre.formation, style: tStyleName(pre.style) });
      }, { active: this.draftForm === pre.formation && this.draftStyle === pre.style, fontSize: 12 });
    });

    const px = 356, py = 82, pw = 514, ph = 604;
    drawChamferPanel(ctx, px, py, pw, ph, 10, '#0B1810', THEME.BORDER);
    drawText(ctx, tr('md.modal_pitch_hdr'), px + 16, py + 20, { size: 12, bold: true, color: this.modalSelectedPitchId ? THEME.GREEN : THEME.GOLD_LIGHT });
    drawButton(ctx, hits, px + pw - 96, py + 8, 84, 24, tr('md.btn_reset_pos'), () => {
      this.engine!.resetPlayerOffsets(this.userSide);
      this.modalSelectedPitchId = null;
      this.modalBanner = tr('md.modal_reset_done');
    }, { variant: 'ghost', fontSize: 12 });

    const pitchX = px + 20, pitchY = py + 42, pitchW = pw - 40, pitchH = ph - 58;
    drawPitchSurface(ctx, {
      x: pitchX,
      y: pitchY,
      w: pitchW,
      h: pitchH,
      orientation: 'vertical',
      stripes: 8,
      halftone: false,
      penaltyBoxes: true,
    });

    const dir = this.userSide === 'home' ? st.homeAttackDir : (st.homeAttackDir === 1 ? -1 : 1);
    const toModalPitch = (sx: number, sy: number) => {
      const relX = (1 - (sy - pitchY) / pitchH) * PITCH.LENGTH;
      const absX = dir === 1 ? relX : PITCH.LENGTH - relX;
      const absY = ((sx - pitchX) / pitchW) * PITCH.WIDTH;
      return { x: absX, y: absY };
    };

    if (this.modalSelectedPitchId) {
      hits.add(pitchX, pitchY, pitchW, pitchH, () => {
        const pt = toModalPitch(hits.hoverX, hits.hoverY);
        const selP = st.players.find(pl => pl.id === this.modalSelectedPitchId);
        if (selP && this.engine!.setPlayerPitchTarget(this.userSide, selP.id, pt.x, pt.y)) {
          this.modalBanner = tr('md.modal_pos_moved', { name: selP.name });
          SoundEngine.playClick();
        }
        this.modalSelectedPitchId = null;
      });
    }

    const slots = FORMATIONS[this.draftForm];
    const onPitch = st.players.filter(p => p.team === this.userSide && !p.redCard);
    onPitch.forEach((p) => {
      const slot = slots[p.slotIndex] || slots[0];
      const offX = p.customOffset ? p.customOffset.x : 0;
      const offY = p.customOffset ? p.customOffset.y : 0;
      const sx = pitchX + (Math.max(4, Math.min(PITCH.WIDTH - 4, slot.baseY + offY)) / PITCH.WIDTH) * pitchW;
      const sy = pitchY + (1 - Math.max(4, Math.min(PITCH.LENGTH - 4, slot.baseX + offX)) / PITCH.LENGTH) * pitchH;
      const isSel = this.modalSelectedPitchId === p.id || this.selectedOutId === p.id;
      const isTutOutPitch = !!modalPrologueTut?.waitingForSub && !this.selectedOutId && (p.id === 'prologue_st_19' || p.role === 'ST');
      const isDragTarget = !!(this.modalDrag?.active && (this.modalDrag.kind === 'bench' || this.modalDrag.id !== p.id));
      const isBeingDragged = !!(this.modalDrag?.active && this.modalDrag.kind === 'pitch' && this.modalDrag.id === p.id);
      const fitCol = p.fitness < 50 ? THEME.RED_LIGHT : p.fitness < 70 ? THEME.GOLD_LIGHT : THEME.LIME;

      this.modalPitchBoxes.push({ id: p.id, name: p.name, role: slot.role, shirtNumber: p.shirtNumber, x: sx - 38, y: sy - 26, w: 76, h: 52, cx: sx, cy: sy });

      ctx.save();
      if (isBeingDragged) ctx.globalAlpha = 0.35;
      drawRoundRect(
        ctx,
        sx - 38,
        sy - 26,
        76,
        52,
        7,
        isSel ? 'rgba(22, 62, 46, 0.96)' : isTutOutPitch ? 'rgba(120, 53, 15, 0.58)' : 'rgba(16, 36, 28, 0.92)',
        isSel ? THEME.LIME : isDragTarget ? THEME.LIME : isTutOutPitch ? THEME.BRASS : p.customOffset ? '#38BDF8' : THEME.BRASS,
        isSel || isTutOutPitch || isDragTarget ? 2.2 : 1.4
      );
      drawText(ctx, `${slot.role} #${p.shirtNumber}`, sx, sy - 14, { size: 12, bold: true, color: THEME.GOLD_LIGHT, align: 'center' });
      if (p.isCaptain) {
        drawBadge(ctx, sx + 22, sy - 25, 14, 12, 'C', '#FACC15', '#080C14');
      }
      drawText(ctx, p.name.slice(0, 5), sx, sy + 1, { size: 12, bold: true, color: THEME.TX1, align: 'center' });
      drawRoundRect(ctx, sx - 26, sy + 13, 52, 5, 2, 'rgba(10, 22, 18, 0.85)');
      drawRoundRect(ctx, sx - 26, sy + 13, Math.round(52 * Math.max(0.1, p.fitness / 100)), 5, 2, fitCol);
      ctx.restore();
      if (isSel) {
        ctx.save();
        ctx.strokeStyle = THEME.LIME;
        ctx.lineWidth = 2;
        ctx.strokeRect(sx - 41, sy - 29, 82, 58);
        ctx.restore();
      } else if (this.modalSwapMode && this.modalSelectedPitchId) {
        const pulse = 0.55 + 0.45 * Math.sin(this.elapsedSec * 7);
        ctx.save();
        ctx.strokeStyle = `rgba(34, 197, 94, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 2.2;
        ctx.strokeRect(sx - 41, sy - 29, 82, 58);
        ctx.restore();
      } else if (isTutOutPitch && !modalGuideAnchor) {
        modalGuideAnchor = {
          rect: { x: sx - 41, y: sy - 29, w: 82, h: 58, prefer: 'bottom' },
          badge: tr('md.pro_sub_badge'),
          title: tr('md.modal_pro_pick_chen_title'),
          body: tr('md.modal_pro_pick_chen_body', { captain: capName }),
        };
      }

      hits.add(sx - 38, sy - 26, 76, 52, () => {
        if (this.modalSuppressNextClick) { this.modalSuppressNextClick = false; return; }
        SoundEngine.playClick();
        const subsUsedNow = this.userSide === 'home' ? st.homeSubsUsed : st.awaySubsUsed;
        if (this.selectedBenchId && subsUsedNow < 5) {
          const inSub = (this.userSide === 'home' ? st.homeSubs : st.awaySubs).find(x => x.id === this.selectedBenchId);
          const res = this.engine!.substitute(this.userSide, p.id, this.selectedBenchId);
          if (res.ok && inSub) {
            this.stadiumBowl.triggerSubBoard(`#${p.shirtNumber}`, p.name, `#${inSub.shirtNumber}`, inSub.name);
            this.modalBanner = tr('md.modal_sub_done', { out: p.name, in: inSub.name });
          }
          this.selectedBenchId = null;
          this.selectedOutId = null;
          this.modalSelectedPitchId = null;
          this.modalSwapMode = false;
          return;
        }
        if (this.modalSwapMode && this.modalSelectedPitchId) {
          if (this.modalSelectedPitchId === p.id) {
            this.modalSwapMode = false;
          } else {
            const prevP = onPitch.find(x => x.id === this.modalSelectedPitchId);
            if (prevP && this.engine!.swapPlayerSlots(this.userSide, prevP.id, p.id)) {
              this.modalBanner = tr('md.modal_swap_done', { a: prevP.name, b: p.name });
            }
            this.modalSelectedPitchId = null;
            this.selectedOutId = null;
            this.modalSwapMode = false;
          }
          return;
        }
        if (this.modalSelectedPitchId === p.id) {
          this.modalSelectedPitchId = null;
          this.selectedOutId = null;
          this.modalSwapMode = false;
        } else {
          this.modalSelectedPitchId = p.id;
          this.selectedOutId = p.id;
          this.modalSwapMode = false;
          this.modalBanner = tr('md.modal_sel_pitch', { name: p.name });
        }
      });
    });

    if (this.modalSelectedPitchId) {
      const selP = onPitch.find(x => x.id === this.modalSelectedPitchId);
      if (selP) {
        const slot = slots[selP.slotIndex] || slots[0];
        const offX = selP.customOffset ? selP.customOffset.x : 0;
        const offY = selP.customOffset ? selP.customOffset.y : 0;
        const sx = pitchX + (Math.max(4, Math.min(PITCH.WIDTH - 4, slot.baseY + offY)) / PITCH.WIDTH) * pitchW;
        const sy = pitchY + (1 - Math.max(4, Math.min(PITCH.LENGTH - 4, slot.baseX + offX)) / PITCH.LENGTH) * pitchH;
        const popW = 166;
        const popH = 34;
        const popX = Math.max(pitchX + 4, Math.min(pitchX + pitchW - popW - 4, Math.round(sx - popW / 2)));
        const popY = sy + 32 + popH > pitchY + pitchH - 4 ? Math.round(sy - 32 - popH) : Math.round(sy + 32);
        drawRoundRect(ctx, popX, popY, popW, popH, 7, 'rgba(9, 15, 29, 0.96)', this.modalSwapMode ? THEME.GREEN : THEME.GOLD_LIGHT, 1.4);
        hits.add(popX, popY, popW, popH, () => {});
        drawButton(ctx, hits, popX + 5, popY + 4, 92, 26, this.modalSwapMode ? tr('md.btn_cancel_swap') : tr('md.btn_swap_pitch'), () => {
          this.modalSwapMode = !this.modalSwapMode;
          this.modalBanner = this.modalSwapMode
            ? tr('md.modal_swap_mode', { name: selP.name })
            : tr('md.modal_swap_off', { name: selP.name });
        }, { variant: this.modalSwapMode ? 'green' : 'primary', fontSize: 12 });
        drawButton(ctx, hits, popX + 102, popY + 4, 58, 26, tr('md.btn_cancel'), () => {
          this.modalSelectedPitchId = null;
          this.selectedOutId = null;
          this.modalSwapMode = false;
        }, { variant: 'ghost', fontSize: 12 });
      }
    }

    const subsUsed = this.userSide === 'home' ? st.homeSubsUsed : st.awaySubsUsed;
    drawChamferPanel(ctx, 884, 82, 356, 604, 10, THEME.BG_CARD, THEME.BORDER);
    drawText(ctx, tr('md.bench_hdr', { used: subsUsed }), 900, 102, { size: 13.5, bold: true, color: THEME.GOLD_LIGHT });
    const selectedPitchPlayer = this.selectedOutId ? onPitch.find(x => x.id === this.selectedOutId) : null;
    const selectedBenchPlayer = this.selectedBenchId
      ? (this.userSide === 'home' ? st.homeSubs : st.awaySubs).find(x => x.id === this.selectedBenchId)
      : null;
    drawText(
      ctx,
      selectedPitchPlayer
        ? tr('md.bench_hint_out', { name: selectedPitchPlayer.name })
        : selectedBenchPlayer
        ? tr('md.bench_hint_in', { name: selectedBenchPlayer.name })
        : tr('md.bench_hint_both'),
      900,
      124,
      { size: 12, bold: !!(selectedPitchPlayer || selectedBenchPlayer), color: (selectedPitchPlayer || selectedBenchPlayer) ? THEME.GREEN : THEME.TX2 }
    );

    const allSubs = this.userSide === 'home' ? st.homeSubs : st.awaySubs;
    const outRole = selectedPitchPlayer?.role;
    const isRoleMatch = (s: typeof allSubs[0]) => !!outRole && (s.role === outRole || (s.secondaryRoles?.includes(outRole) ?? false));
    const matchBenchPos = (s: typeof allSubs[0]) => {
      if (this.benchFilter === 'ALL') return true;
      if (this.benchFilter === 'MATCH') return outRole ? isRoleMatch(s) : true;
      if (this.benchFilter === 'STAR') return !!s.isStarred;
      if (this.benchFilter === 'GK') return s.role === 'GK';
      if (this.benchFilter === 'DEF') return ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(s.role);
      if (this.benchFilter === 'MID') return ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(s.role);
      return ['LW', 'RW', 'ST'].includes(s.role);
    };
    const filteredSubs = [...allSubs]
      .filter(s => matchBenchPos(s))
      .sort((a, b) => {
        if (outRole) {
          const ma = a.role === outRole ? 2 : a.secondaryRoles?.includes(outRole) ? 1 : 0;
          const mb = b.role === outRole ? 2 : b.secondaryRoles?.includes(outRole) ? 1 : 0;
          if (ma !== mb) return mb - ma;
        }
        const sa = a.isStarred ? 1 : 0;
        const sb = b.isStarred ? 1 : 0;
        if (sa !== sb) return sb - sa;
        const ga = a.role === 'GK' ? 1 : 0;
        const gb = b.role === 'GK' ? 1 : 0;
        if (ga !== gb) return ga - gb;
        return (b.fitness ?? 100) - (a.fitness ?? 100);
      });

    const bFilters: Array<['ALL' | 'MATCH' | 'STAR' | 'ATT' | 'MID' | 'DEF' | 'GK', string]> = [
      ['ALL', tr('md.flt_all')],
      ['MATCH', tr('md.flt_match')],
      ['STAR', tr('md.flt_star')],
      ['ATT', tr('md.flt_att')],
      ['MID', tr('md.flt_mid')],
      ['DEF', tr('md.flt_def')],
      ['GK', tr('md.flt_gk')],
    ];
    bFilters.forEach(([fk, fl], fi) => {
      drawButton(ctx, hits, 896 + fi * 48, 142, 45, 24, fl, () => {
        this.benchFilter = fk;
        this.benchPage = 0;
      }, { active: this.benchFilter === fk, fontSize: 12 });
    });

    const bPageSize = 8;
    const bTotalPages = Math.max(1, Math.ceil(filteredSubs.length / bPageSize));
    if (this.benchPage >= bTotalPages) this.benchPage = bTotalPages - 1;
    const visibleSubs = filteredSubs.slice(this.benchPage * bPageSize, (this.benchPage + 1) * bPageSize);

    if (visibleSubs.length === 0) {
      drawRoundRect(ctx, 898, 180, 328, 110, 10, 'rgba(11, 17, 30, 0.72)', THEME.BORDER);
      drawText(ctx, tr('md.bench_empty'), 1062, 235, { size: 12, color: THEME.TX3, align: 'center' });
    }

    visibleSubs.forEach((sub, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cw = 160;
      const ch = 92;
      const sx = 898 + col * 168;
      const sy = 178 + row * 100;
      const canSubWithPitch = !!this.selectedOutId && subsUsed < 5;
      const canSelectBench = !this.selectedOutId && subsUsed < 5;
      const isBenchSelected = this.selectedBenchId === sub.id;
      const canSub = canSubWithPitch || canSelectBench;
      const subCa = this.playerCaMap.get(sub.id);
      const subPa = sub.pa ?? subCa;
      const a = sub.attributes;
      const fitVal = Math.round(sub.fitness ?? 100);
      const fitColor = fitVal < 55 ? THEME.RED_LIGHT : fitVal < 75 ? THEME.GOLD_LIGHT : THEME.GREEN;
      const isNaturalMatch = !!outRole && sub.role === outRole;
      const isSecMatch = !!outRole && !isNaturalMatch && (sub.secondaryRoles?.includes(outRole) ?? false);
      const isTutInTarget = !!modalPrologueTut?.waitingForSub && !!this.selectedOutId && (sub.id === 'prologue_vet_10' || sub.id === 'captain_lin_feng' || sub.name.includes('\u6885\u5229\u7eb3') || sub.name.includes('\u6797\u950b') || sub.name.toLowerCase().includes('meledona'));

      const borderCol = isBenchSelected ? THEME.GREEN : isTutInTarget ? THEME.GOLD_LIGHT : isNaturalMatch ? THEME.GREEN : isSecMatch ? '#38BDF8' : canSubWithPitch ? 'rgba(74,222,128,0.45)' : THEME.BORDER;
      const bgCol = isBenchSelected ? 'rgba(20, 83, 45, 0.50)' : isTutInTarget ? 'rgba(120, 53, 15, 0.44)' : canSubWithPitch ? 'rgba(14, 28, 46, 0.94)' : 'rgba(11, 17, 30, 0.88)';
      drawRoundRect(ctx, sx, sy, cw, ch, 8, bgCol, borderCol, isBenchSelected || isTutInTarget || isNaturalMatch ? 2.0 : canSubWithPitch ? 1.3 : 1);

      const roleW = Math.min(40, Math.max(30, sub.role.length * 7 + 8));
      drawBadge(ctx, sx + 5, sy + 5, roleW, 15, sub.role, '#1E3A5F', THEME.TX1);
      if (isNaturalMatch) {
        drawBadge(ctx, sx + 5 + roleW + 3, sy + 5, 30, 15, tr('md.badge_match'), '#14532D', THEME.GREEN);
      } else if (isSecMatch) {
        drawBadge(ctx, sx + 5 + roleW + 3, sy + 5, 30, 15, tr('md.badge_sec'), '#0C4A6E', '#7DD3FC');
      } else if (sub.isStarred) {
        drawBadge(ctx, sx + 5 + roleW + 3, sy + 5, 20, 15, '★', '#78350F', THEME.GOLD_LIGHT);
      }
      drawText(ctx, subCa ? `${subCa}/${subPa ?? subCa}` : `#${sub.shirtNumber}`, sx + cw - 6, sy + 12.5, {
        size: 12,
        bold: true,
        color: THEME.GOLD_LIGHT,
        align: 'right',
        mono: true,
      });

      drawPlayerAvatar(
        ctx,
        sx + 6,
        sy + 23,
        28,
        34,
        {
          id: sub.id,
          name: sub.name,
          age: (sub.id === 'prologue_vet_10' || sub.name.includes('\u6885\u5229\u7eb3') || sub.name.toLowerCase().includes('meledona')) ? 38 : 24,
          role: sub.role,
          tier: (sub.id === 'prologue_vet_10' || sub.name.includes('\u6885\u5229\u7eb3') || sub.name.toLowerCase().includes('meledona') || (subCa ?? 75) >= 82) ? 'S' : (subCa ?? 75) >= 72 ? 'A' : 'B',
          isCaptain: sub.shirtNumber === 10,
        },
        undefined,
        { radius: 5, showFrame: true }
      );
      drawText(ctx, fitText(ctx, sub.name, cw - 46, 12, true), sx + 38, sy + 33, {
        size: 12,
        bold: true,
        color: isTutInTarget ? THEME.GOLD_LIGHT : THEME.TX1,
      });
      const secTxt = sub.secondaryRoles && sub.secondaryRoles.length > 0 ? tr('md.sec_roles', { roles: sub.secondaryRoles.slice(0, 2).join('/') }) : tr('md.role_spec');
      drawText(ctx, `${sub.isStarred ? '★' : ''}#${sub.shirtNumber} · ${secTxt}`, sx + 38, sy + 48, {
        size: 12,
        color: sub.secondaryRoles?.length ? '#7DD3FC' : THEME.TX2,
      });

      const attrLine = sub.role === 'GK'
        ? tr('md.mini_gk_3', { gk: a.goalkeeping, pos: a.positioning, cmp: a.composure })
        : tr('pm.mini_out', { pac: a.pace, sho: a.shooting, pas: a.passing, def: a.defending });
      drawText(ctx, attrLine, sx + 7, sy + 64, {
        size: 12,
        color: '#93C5FD',
        mono: true,
      });

      const benchFooterLabel = isBenchSelected
        ? tr('md.bench_sel_ok')
        : canSubWithPitch
        ? tr('md.bench_tap_in')
        : subsUsed < 5
        ? tr('md.bench_tap_sel')
        : tr('md.bench_full');
      drawText(ctx, benchFooterLabel, sx + 7, sy + ch - 10, {
        size: 12,
        bold: canSubWithPitch || isBenchSelected,
        color: isBenchSelected ? THEME.GOLD_LIGHT : canSubWithPitch ? THEME.GREEN : THEME.TX3,
      });
      drawText(ctx, tr('md.fit_short', { fit: fitVal }), sx + cw - 7, sy + ch - 10, {
        size: 12,
        bold: true,
        color: fitColor,
        align: 'right',
        mono: true,
      });

      this.modalBenchBoxes.push({ id: sub.id, name: sub.name, role: sub.role, shirtNumber: sub.shirtNumber, x: sx, y: sy, w: cw, h: ch });
      if (isTutInTarget && !modalGuideAnchor) {
        modalGuideAnchor = {
          rect: { x: sx - 3, y: sy - 3, w: cw + 6, h: ch + 6, prefer: 'left' },
          badge: tr('md.pro_sub_badge'),
          title: tr('md.modal_pro_sub_vet_title', { captain: capName }),
          body: tr('md.modal_pro_sub_vet_body'),
        };
      }
      if (canSub) {
        hits.add(sx, sy, cw, ch, () => {
          if (this.modalSuppressNextClick) { this.modalSuppressNextClick = false; return; }
          if (this.selectedOutId) {
            const outP = onPitch.find(x => x.id === this.selectedOutId);
            const res = this.engine!.substitute(this.userSide, this.selectedOutId, sub.id);
            if (res.ok) {
              this.stadiumBowl.triggerSubBoard(outP ? `#${outP.shirtNumber}` : '', outP?.name || '', `#${sub.shirtNumber}`, sub.name);
              this.modalSwapRipple = { x: sx + cw / 2, y: sy + ch / 2, startMs: performance.now() };
              this.modalBanner = tr('md.modal_sub_done', { out: outP?.name || '', in: sub.name });
              SoundEngine.playClick();
            }
            this.selectedOutId = null;
            this.selectedBenchId = null;
            this.modalSelectedPitchId = null;
          } else {
            this.selectedBenchId = this.selectedBenchId === sub.id ? null : sub.id;
            this.modalBanner = this.selectedBenchId
              ? tr('md.modal_bench_sel', { name: sub.name })
              : tr('md.modal_bench_unsel');
            SoundEngine.playClick();
          }
        });
      }
    });

    if (bTotalPages > 1) {
      drawButton(ctx, hits, 898, 650, 86, 26, tr('pm.page_prev_full'), () => {
        this.benchPage = Math.max(0, this.benchPage - 1);
      }, { disabled: this.benchPage === 0, fontSize: 12 });
      drawText(ctx, tr('md.page_short', { cur: this.benchPage + 1, total: bTotalPages }), 1062, 663, { size: 12, color: THEME.TX2, align: 'center' });
      drawButton(ctx, hits, 1140, 650, 86, 26, tr('pm.page_next_full'), () => {
        this.benchPage = Math.min(bTotalPages - 1, this.benchPage + 1);
      }, { disabled: this.benchPage >= bTotalPages - 1, fontSize: 12 });
    }

    // 换人/换位成功扩散涟漪（与战术室视觉一致）
    if (this.modalSwapRipple) {
      const elapsed = performance.now() - this.modalSwapRipple.startMs;
      if (elapsed < 420) {
        const p = elapsed / 420;
        const rad = 18 + p * 44;
        ctx.save();
        ctx.globalAlpha = (1 - p) * 0.85;
        ctx.strokeStyle = THEME.LIME;
        ctx.lineWidth = 3 * (1 - p * 0.5);
        ctx.beginPath();
        ctx.arc(this.modalSwapRipple.x, this.modalSwapRipple.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else {
        this.modalSwapRipple = null;
      }
    }

    // 拖拽幽灵暖纸卡（与战术室 1:1 手感）
    if (this.modalDrag?.active) {
      const gW = 112;
      const gH = 58;
      const gx = this.modalDrag.x - gW / 2;
      const gy = this.modalDrag.y - gH / 2 - 28;
      ctx.save();
      ctx.globalAlpha = 0.94;
      drawPrintCard(ctx, gx, gy, gW, gH, {
        paper: true,
        topBandColor: this.modalDrag.kind === 'bench' ? THEME.LIME : THEME.BRASS,
        topBandHeight: 4,
        radius: 6,
        shadowOffset: 6,
        strokeColor: THEME.INK_LINE,
        lineWidth: 2,
      });
      drawText(ctx, `${this.modalDrag.role} #${this.modalDrag.shirtNumber}`, gx + gW / 2, gy + 21, {
        size: 12,
        bold: true,
        color: THEME.PAPER_MUTED,
        align: 'center',
      });
      drawText(ctx, this.modalDrag.name.slice(0, 6), gx + gW / 2, gy + 41, {
        size: 13,
        bold: true,
        color: THEME.PAPER_INK,
        align: 'center',
      });
      ctx.restore();
    }

    // 统一暖纸序章换人引导便签（置顶渲染，不遮挡目标）
    if (modalGuideAnchor) {
      renderContextualGuideNote(ctx, modalGuideAnchor.rect, {
        badge: modalGuideAnchor.badge,
        title: modalGuideAnchor.title,
        body: modalGuideAnchor.body,
        accent: THEME.BRASS,
        elapsedSec: this.elapsedSec,
      });
    }
  }

  private renderKickoffOverlay(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    st: MatchState,
    homeClub: { id: string; primaryColor: string; secondaryColor: string },
    awayClub: { id: string; primaryColor: string; secondaryColor: string }
  ): void {
    const t = this.kickoffDuration - this.kickoffIntroTimer;
    const inProg = easeOutBack(Math.min(1, t / 0.48));
    const outFade = this.kickoffIntroTimer < 0.35 ? easeOutCubic(this.kickoffIntroTimer / 0.35) : 1;
    const alpha = Math.max(0, Math.min(1, outFade));

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(10, 26, 20, 0.80)';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    hits.clear();

    const cx = THEME.W / 2;
    const cy = 352;

    const wInfo = WEATHER_INFO[st.weather ?? 'sunny'];
    drawGameLogoEmblem(ctx, cx, cy - 214, 68, this.elapsedSec, 'showcase');
    drawText(ctx, tr('md.ko_kicker'), cx, cy - 98, {
      size: 12.5,
      bold: true,
      color: THEME.GOLD_LIGHT,
      align: 'center',
      mono: true,
    });
    drawBadge(ctx, cx - 64, cy - 78, 128, 24, tr('md.ko_weather', { weather: wInfo.label }), THEME.BG_DEEP, wInfo.color);

    const cardW = 360;
    const cardH = 148;
    const slideOffset = Math.round((1 - inProg) * 180);

    const hx = cx - 410 - slideOffset;
    drawPrintCard(ctx, hx, cy - 42, cardW, cardH, {
      paper: true,
      radius: 12,
      shadowOffset: 6,
      topBandColor: homeClub.primaryColor,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2.5,
    });
    drawClubCrest(ctx, hx + 66, cy + 32, 36, homeClub);
    drawText(ctx, this.userSide === 'home' ? tr('md.ko_home_you') : tr('md.ko_home'), hx + 118, cy - 4, {
      size: 12,
      bold: true,
      color: this.userSide === 'home' ? THEME.VERMILION : THEME.PAPER_MUTED,
    });
    drawText(ctx, st.homeName, hx + 118, cy + 26, { size: 22, bold: true, color: THEME.PAPER_INK });
    drawText(ctx, `${st.homeFormation} · ${tStyleName(st.homeStyle)}`, hx + 118, cy + 58, {
      size: 13,
      bold: true,
      color: THEME.PAPER_MUTED,
    });

    const ax = cx + 50 + slideOffset;
    drawPrintCard(ctx, ax, cy - 42, cardW, cardH, {
      paper: true,
      radius: 12,
      shadowOffset: 6,
      topBandColor: awayClub.primaryColor,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2.5,
    });
    drawClubCrest(ctx, ax + cardW - 66, cy + 32, 36, awayClub);
    drawText(ctx, this.userSide === 'away' ? tr('md.ko_away_you') : tr('md.ko_away'), ax + cardW - 118, cy - 4, {
      size: 12,
      bold: true,
      color: this.userSide === 'away' ? THEME.VERMILION : THEME.PAPER_MUTED,
      align: 'right',
    });
    drawText(ctx, st.awayName, ax + cardW - 118, cy + 26, {
      size: 22,
      bold: true,
      color: THEME.PAPER_INK,
      align: 'right',
    });
    drawText(ctx, `${st.awayFormation} · ${tStyleName(st.awayStyle)}`, ax + cardW - 118, cy + 58, {
      size: 13,
      bold: true,
      color: THEME.PAPER_MUTED,
      align: 'right',
    });

    const vsScale = easeOutBack(Math.min(1, Math.max(0, (t - 0.16) / 0.4)));
    ctx.save();
    ctx.translate(cx, cy + 32);
    ctx.scale(vsScale, vsScale);
    drawRoundRect(ctx, -44, -44, 88, 88, 44, THEME.BG_DEEP, THEME.INK_LINE, 3);
    drawRoundRect(ctx, -39, -39, 78, 78, 39, THEME.BG_PANEL, THEME.LIME, 2);
    drawText(ctx, 'VS', 0, -8, { size: 26, bold: true, italic: true, color: THEME.LIME, align: 'center', mono: true });
    drawText(ctx, 'KICK OFF', 0, 20, { size: 12, bold: true, color: THEME.PAPER_CREAM, align: 'center', mono: true });
    ctx.restore();

    drawText(ctx, tr('md.ko_skip_hint'), cx, cy + 168, {
      size: 12.5,
      color: THEME.TX2,
      align: 'center',
    });
    hits.add(0, 0, THEME.W, THEME.H, () => {
      this.kickoffIntroTimer = 0;
      SoundEngine.playWhistle('kickoff');
      this.pitchRipples.push({ x: PITCH.HALF_X, y: PITCH.HALF_Y, color: '#FACC15', timer: 0.9, maxTimer: 0.9, maxR: 52 });
    });
    ctx.restore();
  }

  private renderFullTimeOverlay(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    st: MatchState,
    league: LeagueManager,
    homeClub: { id: string; primaryColor: string; secondaryColor: string },
    awayClub: { id: string; primaryColor: string; secondaryColor: string },
    onMatchFinished: (result: MatchState) => void
  ): void {
    if (this.isPrologueMode && this.prologueChampionModal) {
      ctx.save();
      hits.clear();
      const t = this.prologueCoronationTimer;
      const stageP = (delay: number, dur = 0.38): number =>
        easeOutCubic(Math.max(0, Math.min(1, (t - delay) / dur)));

      // 1. Deep full-bleed cinematic canvas base
      ctx.fillStyle = THEME.BG_DEEP;
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);

      // 2. Widescreen coronation hero: live MP4 video with seamless fallback to static Ken Burns artwork
      const heroX = VIEWPORT.left;
      const heroY = VIEWPORT.top;
      const heroW = VIEWPORT.w;
      const heroH = 472;
      const bgCeremony = AssetLoader.get('bg_prologue_coronation') ?? AssetLoader.get('bg_season_ceremony');
      const video = this.prologueCoronationVideo;
      const videoReady = !!(
        video &&
        !this.prologueCoronationVideoFailed &&
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        video.videoHeight > 0 &&
        typeof ctx.drawImage === 'function'
      );

      ctx.save();
      ctx.beginPath();
      ctx.rect(heroX, heroY, heroW, heroH);
      ctx.clip();

      if (videoReady && video) {
        if (video.paused && !video.ended) {
          const p = video.play?.();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
        const vidW = video.videoWidth;
        const vidH = video.videoHeight;
        const baseScale = Math.max(heroW / vidW, heroH / vidH);
        const drawW = vidW * baseScale;
        const drawH = vidH * baseScale;
        const dx = heroX + (heroW - drawW) * 0.5;
        const dy = heroY + (heroH - drawH) * 0.34;
        ctx.drawImage(video, dx, dy, drawW, drawH);

        // 2a. Subtle golden trophy halo over video
        const trophyPulse = 0.09 + 0.04 * Math.sin(t * 2.1);
        const trophyGlow = ctx.createRadialGradient(640, 128, 12, 640, 128, 220);
        trophyGlow.addColorStop(0, `rgba(250, 204, 21, ${trophyPulse.toFixed(3)})`);
        trophyGlow.addColorStop(0.55, `rgba(253, 224, 71, ${(trophyPulse * 0.35).toFixed(3)})`);
        trophyGlow.addColorStop(1, 'rgba(250, 204, 21, 0)');
        ctx.fillStyle = trophyGlow;
        ctx.fillRect(heroX, heroY, heroW, heroH);

        // 2b. Light foreground golden foil confetti
        for (let i = 0; i < 16; i++) {
          const seed = i * 53.17;
          const fallSpeed = 52 + (i % 6) * 14;
          const baseX = heroX + 40 + ((seed * 23.9) % (heroW - 80));
          const cy = heroY - 16 + ((t * fallSpeed + seed * 17.1) % (heroH + 36));
          const cx = baseX + Math.sin(t * (1.2 + (i % 5) * 0.35) + seed) * 24;
          const rot = t * (1.8 + (i % 4) * 0.6) + seed;
          const flip = Math.cos(t * (3.2 + (i % 3) * 1.1) + seed);
          const w = 5.5 + (i % 3) * 1.8;
          const h = 3.2 + (i % 2) * 1.4;
          const cAlpha = 0.52 + (i % 3) * 0.08;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(rot);
          ctx.scale(Math.max(0.18, Math.abs(flip)), 1);
          ctx.fillStyle = i % 5 === 0
            ? `rgba(244, 239, 228, ${cAlpha.toFixed(2)})`
            : i % 2 === 0
            ? `rgba(250, 204, 21, ${cAlpha.toFixed(2)})`
            : `rgba(253, 224, 71, ${cAlpha.toFixed(2)})`;
          ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
          ctx.restore();
        }
      } else {
        if (bgCeremony && typeof ctx.drawImage === 'function') {
          const imgW = bgCeremony.width || 1280;
          const imgH = bgCeremony.height || 720;
          const baseScale = Math.max(heroW / imgW, heroH / imgH);
          const zoom = 1.0 + 0.068 * easeOutCubic(Math.min(1, t / 8.5)) + Math.sin(t * 0.55) * 0.006;
          const drawW = imgW * baseScale * zoom;
          const drawH = imgH * baseScale * zoom;
          const driftY = -easeOutCubic(Math.min(1, t / 8.5)) * 8;
          const dx = heroX + (heroW - drawW) * 0.5;
          const dy = heroY + (heroH - drawH) * 0.34 + driftY;
          ctx.drawImage(bgCeremony, dx, dy, drawW, drawH);
        }

        // 2a. Trophy golden halo & stadium floodlight flares
        const trophyPulse = 0.16 + 0.07 * Math.sin(t * 2.1);
        const trophyGlow = ctx.createRadialGradient(640, 128, 12, 640, 128, 220);
        trophyGlow.addColorStop(0, `rgba(250, 204, 21, ${trophyPulse.toFixed(3)})`);
        trophyGlow.addColorStop(0.55, `rgba(253, 224, 71, ${(trophyPulse * 0.38).toFixed(3)})`);
        trophyGlow.addColorStop(1, 'rgba(250, 204, 21, 0)');
        ctx.fillStyle = trophyGlow;
        ctx.fillRect(heroX, heroY, heroW, heroH);

        const floodPts: [number, number, number][] = [
          [210, 74, 0],
          [1070, 74, 1.9],
        ];
        for (const [fx, fy, ph] of floodPts) {
          const fa = 0.11 + 0.05 * Math.sin(t * 1.6 + ph);
          const fg = ctx.createRadialGradient(fx, fy, 8, fx, fy, 175);
          fg.addColorStop(0, `rgba(254, 240, 138, ${fa.toFixed(3)})`);
          fg.addColorStop(1, 'rgba(254, 240, 138, 0)');
          ctx.fillStyle = fg;
          ctx.fillRect(heroX, heroY, heroW, heroH);
        }

        // 2b. Subtle stadium fireworks bursts in upper sky
        const fwBursts: [number, number, number][] = [
          [430, 88, 0.0],
          [850, 82, 0.9],
          [640, 62, 1.8],
        ];
        for (const [bx, by, offset] of fwBursts) {
          const cyc = ((t + offset) % 2.8) / 2.8;
          if (cyc < 0.72) {
            const p = easeOutCubic(cyc / 0.72);
            const alpha = (1 - cyc / 0.72) * 0.62;
            const rad = 14 + p * 66;
            for (let s = 0; s < 10; s++) {
              const ang = (s / 10) * Math.PI * 2 + offset;
              const sx = bx + Math.cos(ang) * rad;
              const sy = by + Math.sin(ang) * rad * 0.72 + p * p * 12;
              ctx.fillStyle = s % 2 === 0
                ? `rgba(253, 224, 71, ${alpha.toFixed(3)})`
                : `rgba(244, 239, 228, ${(alpha * 0.85).toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(sx, sy, 1.8 * (1 - p * 0.4), 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        // 2c. Diagonal stadium rain streaks
        ctx.lineWidth = 1.1;
        for (let i = 0; i < 36; i++) {
          const seed = i * 97.31;
          const speed = 420 + (i % 7) * 38;
          const startX = ((seed * 13.7) % (heroW + 160)) - 40;
          const prog = ((t * speed + seed * 19.3) % (heroH + 90)) - 45;
          const rx = startX - prog * 0.24;
          const ry = heroY + prog;
          const rAlpha = 0.16 + (i % 4) * 0.045;
          ctx.strokeStyle = `rgba(186, 230, 253, ${rAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 9, ry + 36);
          ctx.stroke();
        }

        // 2d. Tumbling golden foil confetti
        for (let i = 0; i < 44; i++) {
          const seed = i * 53.17;
          const fallSpeed = 52 + (i % 6) * 14;
          const baseX = heroX + 40 + ((seed * 23.9) % (heroW - 80));
          const cy = heroY - 16 + ((t * fallSpeed + seed * 17.1) % (heroH + 36));
          const cx = baseX + Math.sin(t * (1.2 + (i % 5) * 0.35) + seed) * 24;
          const rot = t * (1.8 + (i % 4) * 0.6) + seed;
          const flip = Math.cos(t * (3.2 + (i % 3) * 1.1) + seed);
          const w = 5.5 + (i % 3) * 1.8;
          const h = 3.2 + (i % 2) * 1.4;
          const cAlpha = 0.68 + (i % 3) * 0.1;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(rot);
          ctx.scale(Math.max(0.18, Math.abs(flip)), 1);
          ctx.fillStyle = i % 5 === 0
            ? `rgba(244, 239, 228, ${cAlpha.toFixed(2)})`
            : i % 2 === 0
            ? `rgba(250, 204, 21, ${cAlpha.toFixed(2)})`
            : `rgba(253, 224, 71, ${cAlpha.toFixed(2)})`;
          ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
          ctx.restore();
        }
      }

      // 2e. Top edge vignette & smooth bottom melt into dark stage
      const topVig = ctx.createLinearGradient(0, heroY, 0, heroY + 68);
      topVig.addColorStop(0, 'rgba(7, 16, 12, 0.40)');
      topVig.addColorStop(1, 'rgba(7, 16, 12, 0)');
      ctx.fillStyle = topVig;
      ctx.fillRect(heroX, heroY, heroW, 68);

      const botMelt = ctx.createLinearGradient(0, heroY + heroH - 148, 0, heroY + heroH + 2);
      botMelt.addColorStop(0, 'rgba(7, 16, 12, 0)');
      botMelt.addColorStop(0.55, 'rgba(7, 16, 12, 0.72)');
      botMelt.addColorStop(1, THEME.BG_DEEP);
      ctx.fillStyle = botMelt;
      ctx.fillRect(heroX, heroY + heroH - 148, heroW, 150);
      ctx.restore();

      // 3. Staged cinematic typography & comeback timeline
      const p1 = stageP(0.18, 0.36);
      if (p1 > 0.01) {
        ctx.save();
        ctx.globalAlpha = p1;
        const dy1 = (1 - p1) * 12;
        ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
        ctx.fillRect(592, 422 + dy1, 96, 2);
        drawText(ctx, 'SUPER LEAGUE CHAMPIONS', 640, 442 + dy1, { size: 11.5, bold: true, color: THEME.LIME, align: 'center' });
        drawText(ctx, tr('md.pro_champ_title'), 640, 474 + dy1, { size: 27, bold: true, color: THEME.PAPER_CREAM, align: 'center' });
        ctx.restore();
      }

      const p2 = stageP(0.46, 0.36);
      if (p2 > 0.01) {
        ctx.save();
        ctx.globalAlpha = p2;
        const dy2 = (1 - p2) * 10;
        const nodes = [tr('md.pro_tl_1'), tr('md.pro_tl_2'), tr('md.pro_tl_3'), tr('md.pro_tl_4')];
        const pillW = 148;
        const pillH = 26;
        const gap = 26;
        const totalW = nodes.length * pillW + (nodes.length - 1) * gap;
        const startX = 640 - totalW * 0.5;
        const pillY = 502 + dy2;
        for (let i = 0; i < nodes.length; i++) {
          const px = startX + i * (pillW + gap);
          const isFinal = i === 3;
          const isBrink = i === 2;
          const fillCol = isFinal
            ? 'rgba(217, 74, 56, 0.28)'
            : isBrink
            ? 'rgba(217, 74, 56, 0.12)'
            : 'rgba(255, 255, 255, 0.06)';
          const strokeCol = isFinal
            ? THEME.GOLD_HOT
            : isBrink
            ? 'rgba(239, 68, 68, 0.45)'
            : 'rgba(244, 239, 228, 0.22)';
          drawRoundRect(ctx, px, pillY, pillW, pillH, 13, fillCol, strokeCol, isFinal ? 1.6 : 1);
          drawText(ctx, nodes[i], px + pillW * 0.5, pillY + 17.5, {
            size: 12,
            bold: isFinal,
            color: isFinal ? THEME.GOLD_LIGHT : THEME.TX2,
            align: 'center',
          });
          if (i < nodes.length - 1) {
            drawText(ctx, '→', px + pillW + gap * 0.5, pillY + 17.5, {
              size: 12,
              color: THEME.TX3,
              align: 'center',
            });
          }
        }
        ctx.restore();
      }

      const p3 = stageP(0.80, 0.36);
      if (p3 > 0.01) {
        ctx.save();
        ctx.globalAlpha = p3;
        const dy3 = (1 - p3) * 8;
        drawText(ctx, tr('md.pro_champ_line1', { captain: getPrologueCaptainName() }), 640, 560 + dy3, {
          size: 14.5,
          bold: true,
          color: THEME.GOLD_LIGHT,
          align: 'center',
        });
        drawText(ctx, tr('md.pro_champ_line2'), 640, 590 + dy3, {
          size: 13.5,
          color: THEME.TX2,
          align: 'center',
        });
        ctx.restore();
      }

      const p4 = stageP(1.12, 0.36);
      ctx.save();
      ctx.globalAlpha = Math.max(0.01, p4);
      drawButton(ctx, hits, 450, 622, 380, 50, tr('md.pro_champ_cta'), () => {
        SoundEngine.playClick();
        this.stopPrologueCoronationVideo(true);
        this.isPrologueMode = false;
        this.prologueChampionModal = false;
        this.prologueCoronationTimer = 0;
        const cb = this.onPrologueComplete;
        this.onPrologueComplete = undefined;
        cb?.();
      }, { variant: 'gold', fontSize: 16 });
      ctx.restore();

      ctx.restore();
      return;
    }
    const enterP = easeOutCubic(Math.min(1, this.fullTimeTimer / 0.38));
    const slideScale = 0.94 + 0.06 * easeOutBack(Math.min(1, this.fullTimeTimer / 0.45));
    const isEntering = this.fullTimeTimer < 0.45;

    ctx.save();
    ctx.fillStyle = `rgba(7, 16, 12, ${(0.82 * enterP).toFixed(2)})`;
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    hits.clear();

    const cx = THEME.W / 2;
    const cy = THEME.H / 2;
    const mx = 216;
    const my = 96;
    const mw = 848;
    const mh = 528;

    // 终场结算弹入动效期间：将整张结算卡烤为 1 张 HiDPI 超清离屏快照，缩放淡入期间每帧仅执行 1 次 drawImage
    if (isEntering && typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const cs = RENDER_METRICS.cacheScale;
      const pad = 16;
      const snapW = mw + pad * 2;
      const snapH = mh + pad * 2;
      const snapKey = `${st.homeName}_${st.awayName}_${st.homeScore}_${st.awayScore}_${this.isPrologueMode ? 1 : 0}_${cs}`;
      if (!this.fullTimeSnapCanvas || this.fullTimeSnapKey !== snapKey) {
        const off = document.createElement('canvas');
        off.width = Math.ceil(snapW * cs);
        off.height = Math.ceil(snapH * cs);
        const octx = off.getContext('2d');
        if (octx) {
          octx.scale(cs, cs);
          octx.translate(-(mx - pad), -(my - pad));
          this.renderFullTimeCardBody(octx, new HitRegistry(), st, league, homeClub, awayClub, onMatchFinished, mx, my, mw, mh);
          this.fullTimeSnapCanvas = off;
          this.fullTimeSnapKey = snapKey;
        }
      }
      if (this.fullTimeSnapCanvas) {
        ctx.translate(cx, cy);
        ctx.scale(slideScale, slideScale);
        ctx.translate(-cx, -cy);
        ctx.globalAlpha = Math.max(0.05, enterP);
        ctx.drawImage(this.fullTimeSnapCanvas, mx - pad, my - pad, snapW, snapH);
        ctx.restore();
        return;
      }
    }

    // 落位后释放离屏快照显存并恢复 100% 实时交互绘制
    if (this.fullTimeSnapCanvas) {
      this.fullTimeSnapCanvas = null;
      this.fullTimeSnapKey = '';
    }

    ctx.translate(cx, cy);
    ctx.scale(slideScale, slideScale);
    ctx.translate(-cx, -cy);
    ctx.globalAlpha = Math.max(0.05, enterP);
    this.renderFullTimeCardBody(ctx, hits, st, league, homeClub, awayClub, onMatchFinished, mx, my, mw, mh);
    ctx.restore();
  }

  private renderFullTimeCardBody(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    st: MatchState,
    league: LeagueManager,
    homeClub: { id: string; primaryColor: string; secondaryColor: string },
    awayClub: { id: string; primaryColor: string; secondaryColor: string },
    onMatchFinished: (result: MatchState) => void,
    mx: number,
    my: number,
    mw: number,
    mh: number
  ): void {
    const cx = THEME.W / 2;
    const myG = this.userSide === 'home' ? st.homeScore : st.awayScore;
    const opG = this.userSide === 'home' ? st.awayScore : st.homeScore;
    const isWin = myG > opG;
    const isDraw = myG === opG;

    const accentCol = isWin ? THEME.LIME : isDraw ? THEME.BRASS : THEME.VERMILION;
    const outcomeKicker = isWin ? 'FULL TIME · VICTORY' : isDraw ? 'FULL TIME · DRAW' : 'FULL TIME · DEFEAT';
    const outcomeTitle = isWin ? tr('md.ft_win') : isDraw ? tr('md.ft_draw') : tr('md.ft_loss');

    const userGoals = st.events.filter(e => e.type === 'goal' && e.team === this.userSide);
    const hasLateWin = isWin && userGoals.some(g => g.minute >= 85) && myG - opG <= 1;
    const narrativeTag = hasLateWin
      ? tr('md.ft_tag_late')
      : isWin && opG === 0
      ? tr('md.ft_tag_cs')
      : isWin && myG - opG >= 3
      ? tr('md.ft_tag_rout')
      : isDraw
      ? tr('md.ft_tag_draw')
      : tr('md.ft_tag_default');

    drawPrintCard(ctx, mx, my, mw, mh, {
      paper: true,
      radius: 14,
      shadowOffset: 8,
      topBandColor: accentCol,
      strokeColor: THEME.INK_LINE,
      lineWidth: 3,
    });

    drawBadge(ctx, mx + 28, my + 24, 174, 24, outcomeKicker, THEME.BG_DEEP, accentCol);
    drawBadge(ctx, mx + mw - 202, my + 24, 174, 24, narrativeTag, THEME.PAPER_WARM, THEME.PAPER_INK);
    drawText(ctx, outcomeTitle, cx, my + 74, { size: 24, bold: true, color: THEME.PAPER_INK, align: 'center' });

    // 主客队徽与头版大比分卡
    drawPrintCard(ctx, mx + 36, my + 94, mw - 72, 152, {
      paper: false,
      radius: 10,
      shadowOffset: 4,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2.5,
    });
    drawClubCrest(ctx, mx + 172, my + 138, 26, homeClub);
    drawText(ctx, fitText(ctx, st.homeName, 170, 15.5, true), mx + 172, my + 180, {
      size: 15.5,
      bold: true,
      color: this.userSide === 'home' ? THEME.LIME : THEME.TX1,
      align: 'center',
    });

    drawPrintCard(ctx, cx - 86, my + 106, 172, 68, {
      paper: true,
      radius: 8,
      shadowOffset: 3,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2.2,
    });
    drawText(ctx, `${st.homeScore}  :  ${st.awayScore}`, cx, my + 140, {
      size: 34,
      bold: true,
      italic: true,
      color: THEME.PAPER_INK,
      align: 'center',
      mono: true,
    });

    drawClubCrest(ctx, mx + mw - 172, my + 138, 26, awayClub);
    drawText(ctx, fitText(ctx, st.awayName, 170, 15.5, true), mx + mw - 172, my + 180, {
      size: 15.5,
      bold: true,
      color: this.userSide === 'away' ? THEME.LIME : THEME.TX1,
      align: 'center',
    });

    const hs = st.stats.home;
    const as = st.stats.away;
    const totTicks = hs.possessionTicks + as.possessionTicks || 1;
    const hp = Math.round((hs.possessionTicks / totTicks) * 100);
    drawRoundRect(ctx, mx + 56, my + 196, mw - 112, 24, 6, THEME.BG_DEEP, THEME.INK_LINE, 1.4);
    const ftSummary = tr('md.ft_summary', { hp, ap: 100 - hp, hs: hs.shots, hst: hs.shotsOnTarget, as: as.shots, ast: as.shotsOnTarget, hxg: hs.xG.toFixed(2), axg: as.xG.toFixed(2) });
    drawText(
      ctx,
      fitText(ctx, ftSummary, mw - 128, 12, false, true),
      cx,
      my + 208,
      { size: 12, color: THEME.LIME, align: 'center', mono: true }
    );
    const ts = st.tacticalStats;
    const es = st.scoutExploitStats;
    if (ts && (ts.traitTriggers + ts.chemPasses + ts.scoutCounters) > 0) {
      const scoutDetailParts: string[] = [];
      if (es?.targetedBeatDefenders) scoutDetailParts.push(tr('md.sc_beat', { n: es.targetedBeatDefenders }));
      if (es?.targetedTackles) scoutDetailParts.push(tr('md.sc_tackle', { n: es.targetedTackles }));
      if (es?.targetedPasses) scoutDetailParts.push(tr('md.sc_pass', { n: es.targetedPasses }));
      if (es?.targetedShots) scoutDetailParts.push(tr('md.sc_shot', { n: es.targetedShots }));
      if (es && es.exploitGoals > 0) scoutDetailParts.push(tr('md.sc_goal', { n: es.exploitGoals }));
      const scoutText = scoutDetailParts.length > 0
        ? tr('md.ft_scout_hit', { cnt: ts.scoutCounters, details: scoutDetailParts.slice(0, 3).join(' · '), tr: ts.traitTriggers, ch: ts.chemPasses })
        : tr('md.ft_scout_sum', { tr: ts.traitTriggers, ch: ts.chemPasses, cnt: ts.scoutCounters });
      drawText(
        ctx,
        fitText(ctx, scoutText, mw - 112, 12, true),
        cx,
        my + 232,
        { size: 12, bold: true, color: scoutDetailParts.length > 0 ? THEME.LIME : THEME.GOLD_LIGHT, align: 'center' }
      );
    }

    // 本场我方 MVP 暖纸头版卡
    const userStarters = st.players.filter(p => p.team === this.userSide);
    const rated = userStarters.map(p => {
      const m = p.matchStats;
      const raw =
        5.9 +
        (isWin ? 0.5 : isDraw ? 0.1 : -0.1) +
        m.goals * 1.4 +
        m.assists * 0.9 +
        m.shots * 0.12 +
        m.passesSuccess * 0.035 +
        (m.tackles + m.interceptions) * 0.25 +
        m.saves * 0.45 +
        (p.role === 'GK' && opG === 0 ? 0.75 : 0);
      return { p, rating: Math.max(5.5, Math.min(9.9, Math.round(raw * 10) / 10)) };
    }).sort((a, b) => b.rating - a.rating);
    const mvpEntry = rated[0];

    drawPrintCard(ctx, mx + 36, my + 260, mw - 72, 140, {
      paper: true,
      radius: 10,
      shadowOffset: 4,
      topBandColor: THEME.BRASS,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2.2,
    });
    drawBadge(ctx, mx + 54, my + 274, 152, 24, tr('pm.mvp_badge'), THEME.BG_DEEP, THEME.LIME);
    if (mvpEntry) {
      const mvp = mvpEntry.p;
      const userClubObj = league.getUserClub();
      const mvpDraft = userClubObj.squad.find(sq => sq.id === mvp.id);
      if (mvpDraft) {
        drawPlayerAvatar(ctx, mx + 56, my + 306, 66, 82, mvpDraft, userClubObj, { radius: 8 });
      } else {
        drawRoundRect(ctx, mx + 56, my + 306, 66, 82, 8, THEME.BG_DEEP, THEME.INK_LINE, 2);
        drawText(ctx, mvp.role, mx + 89, my + 347, { size: 18, bold: true, color: THEME.LIME, align: 'center' });
      }
      drawBadge(ctx, mx + 138, my + 314, 42, 22, mvp.role, THEME.INK_LINE, THEME.PAPER_CREAM);
      drawText(ctx, `${mvp.name} (#${mvp.shirtNumber})`, mx + 188, my + 325, { size: 20, bold: true, color: THEME.PAPER_INK });

      const statSegs: string[] = [];
      const ms = mvp.matchStats;
      if (ms.goals > 0) statSegs.push(tr('md.mvp_goals', { n: ms.goals }));
      if (ms.assists > 0) statSegs.push(tr('md.mvp_assists', { n: ms.assists }));
      if (mvp.role === 'GK') statSegs.push(tr('md.mvp_saves', { n: ms.saves }));
      else statSegs.push(tr('md.mvp_passes', { n: ms.passesSuccess }));
      if (ms.tackles + ms.interceptions > 0) statSegs.push(tr('md.mvp_def', { n: ms.tackles + ms.interceptions }));
      drawText(ctx, statSegs.join('  ·  '), mx + 138, my + 360, { size: 13.5, bold: true, color: THEME.PAPER_MUTED });

      drawRoundRect(ctx, mx + mw - 184, my + 294, 128, 84, 10, THEME.BG_DEEP, THEME.INK_LINE, 2);
      drawText(ctx, tr('md.mvp_rating_lbl'), mx + mw - 120, my + 314, { size: 12, color: THEME.TX2, align: 'center' });
      drawText(ctx, mvpEntry.rating.toFixed(1), mx + mw - 120, my + 348, { size: 30, bold: true, italic: true, color: THEME.LIME, align: 'center', mono: true });
    }

    if (this.autoCoachStats.used) {
      drawText(
        ctx,
        tr('md.autocoach_summary', { cards: this.autoCoachStats.cards, skills: this.autoCoachStats.skills }),
        mx + mw / 2,
        my + mh - 92,
        { size: 12.5, bold: true, color: THEME.GOLD_LIGHT, align: 'center' }
      );
    }

    // 底部主要去向按钮
    drawButton(ctx, hits, mx + 36, my + mh - 74, 250, 48, tr('md.ft_stay_btn'), () => {
      this.fullTimeDismissed = true;
      SoundEngine.playClick();
    }, { variant: 'ghost', fontSize: 13 });
    drawButton(ctx, hits, mx + 304, my + mh - 74, mw - 340, 48, this.isPrologueMode ? tr('md.btn_pro_trophy') : tr('md.ft_recap_btn'), () => {
      SoundEngine.playClick();
      if (this.isPrologueMode) {
        this.openPrologueCoronationModal();
      } else {
        onMatchFinished(st);
      }
    }, { variant: 'gold', fontSize: 16 });
  }
}
