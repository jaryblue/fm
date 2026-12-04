/**
 * @fm-league/core - 轻度 Rogue 联赛总控中枢
 * 负责：开局选秀 -> 7轮常规赛 -> 第2/4/6轮 Re-Draft -> 前4名季后赛 -> 结算与存档序列化
 */

import { FORMATIONS, getDefenseSystem } from '../../engine/src/formations';
import { TRAIT_ID } from '../../engine/src/traitIds';
import { formatAmount, t, tStyleName, tTrait } from './i18n';
import { MatchEngine } from '../../engine/src/MatchEngine';
import {
  ActiveLegendaryAspect,
  CommandCardEffect,
  EquippedActiveSkill,
  FormationName,
  MatchState,
  PerkSkillSynergyFlags,
  PlayerAttributes,
  PlayerDuty,
  PlayerInput,
  ScoutExploitConfig,
  SkillBranchChoice,
  TacticalStyle,
  TeamSetup,
} from '../../engine/src/types';
import {
  calcRefundablePoints,
  canUnlockCore,
  canUnlockMasterySeal,
  canUnlockV6Node,
  compileAstrolabeToMatchSetup,
  compileDirectiveToEffect,
  getAligned12OClock,
  getCrossStyleAllowance,
  getMaxRelicLevelForTier,
  getRelicDescAtLevel,
  getRelicLevel,
  getV6TierCaps,
  createDefaultAstrolabeState,
  createEmptySeasonRogueState,
  ensureV6AstrolabeState,
  getAlignedFusions,
  INNER_RING_SYSTEMS,
  isDirectiveAllowedInExclusiveSlots,
  isSkillAllowedInExclusiveSlots,
  OUTER_RING_STYLES,
  STYLE_LABELS,
  syncBookshelfMasteryUnlocks,
  V6_ACTIVE_SKILLS,
  V6_ACTIVE_SKILL_MAP,
  V6_DIRECTIVES,
  V6_DIRECTIVE_ENCHANTS,
  V6_DIRECTIVE_MAP,
  V6_FUSION_KEYSTONES,
  V6_FUSION_MAP,
  V6_MASTERY_SEAL_MAP,
  V6_PASSIVE_MAP,
  V6_RELICS,
  type V6AstrolabeState,
  type V6CheckpointKey,
  type V6CompiledDirectiveEntry,
  type V6DirectiveDef,
  type V6DirectiveEnchantId,
  type V6RelicId,
  type V6RelicLevel,
  type V6SatelliteKey,
  type V6SeasonRogueState,
} from './v6';
import {
  calcTransferValue,
  CHEN_XIAOYU_ID,
  clampPlayerPAForTier,
  computeInitialPA,
  computePerkSynergies,
  computeStyleFitScore,
  computeWeightedCA,
  createReturningCaptainLinFeng,
  DAWN_CLUB_ID,
  FICTIONAL_CLUBS,
  generateBlackMarketPlayer,
  generateCorePackChoices,
  generateInitialSkeleton8,
  generateShuffleSet,
  generateTierPyramid,
  generateYouthProspect,
  getArchetypeTraitPool,
  getTierProgressionCaps,
  rollBrokerRecommendation,
  rollSeasonStoryline,
  rollSecondaryRoles,
  SECONDARY_ROLE_POOL,
  setActiveGenerationRegion,
} from './PlayerPool';
import {
  computeStadiumExpansionStatus,
  createDefaultMetaLevels,
  createDefaultTacticalMastery,
  getFormationMasteryInfo,
  getMetaUpgradeCost,
  getMetaUpgradeRequirement,
  getStyleMasteryInfo,
  META_BRANCHES,
  type StadiumExpansionStatus,
} from './MetaTree';
import {
  canUnlockNode,
  computeSkillBonusRank,
  computeSkillWebMods,
  getActiveLegendaryAspects,
  getOriginForFormation,
  getOriginForStyle,
  getSkillTotalInvestedPoints,
  getUnlockedActiveSkillNodes,
  isNodeResonating,
  SKILL_RANK_UPGRADE_COSTS,
  SKILL_WEB_NODES,
  toEquippedActiveSkill,
} from './SkillWeb';
import {
  computeCentralSpineInfo,
  decayChemistryOffSeason,
  getFormationLinks,
  getOrCreateChemistryLink,
  getPlayerFormationFamiliarity,
  pairKey,
} from './Chemistry';
import {
  createInitialSeasonStoryState,
  createOpeningBriefing,
  evaluateSeasonStoryAfterMatch,
  getStoryActChronicleSummary,
  resolveSeasonStoryChoice,
} from './StoryEvents';
import {
  createInterMatchPrep,
  ensureChronicles,
  evaluateChronicleTrigger,
  recordChronicleChoice,
  recordChronicleMoment,
  triggerSeasonStartChronicle,
} from './Chronicles';
import {
  buildOpponentMatchupIntel,
  buildUserScoutTokens,
  evaluateScoutMatchup,
  generatePostMatchReview,
  getOpponentIntelRecord,
  buildTacticalWeaknesses,
  updateOpponentIntelAfterMatch,
} from './OpponentScouting';
import {
  CommandCard,
  computeDeckArchetypeGene,
  CraftFocus,
  craftFromReactor,
  createCaptainRoarCard,
  createInitialElements,
  createStarterCoachDeck,
  ElementId,
  fuseTwoCards,
  getStyleBaseCards,
  inferCardElement,
  instantiateV5Card,
  POSITIVE_AFFIXES,
  previewReactor,
  ReactorPreview,
  pickStyleOnboardingCard,
  rollStyleConsumableCard,
  synthesizeChemistry,
  TACTICAL_ELEMENTS,
  upgradeCommandCard,
  V5_CHEMICAL_CARDS,
} from './CommandCards';
import { createDefaultHallOfFame, tryUnlockAchievement } from './Achievements';
import {
  autoSelectStarters,
  createInitialDraftState,
  createReDraftOffer,
  DRAFT_PICKS_PER_SET,
  DRAFT_SETS_TOTAL,
  generateAIDraftSquad,
} from './ShuffleDraft';
import { computeStandings, generateRoundRobinFixtures, getLeagueTierInfo, getTierRegularRounds, TOTAL_TIERS } from './LeagueScheduler';
import {
  generateDynamicContractOption,
  getRoundCadence,
  resolveMemoryEventChoice,
  rollMemoryEventOption,
  rollTieredGambleOptions,
  rollTriStateGamble,
  type MemoryEventGenContext,
  type MemoryEventResolveHelpers,
} from './PostMatchEvents';
import { dealDirectPostMatchOptions } from './PostMatchRewardEngine';
import { ensureWorldChronicle, generateRoundNewspaperIssue, generateStadiumRenovationIssue } from './NewsGenerator';
import {
  advanceWorldOffSeason,
  ensureWorldPyramidIntegrity,
  getWorldTierEntries,
  getWorldTierStandings,
  getWorldTierTotalRounds,
  placeSoldUserPlayerInPyramid,
  simulateWorldRound,
  syncUserTierToPyramidAndPromoteAll,
} from './WorldSimulator';
import { decompressSaveString } from './SaveCompression';
import {
  BIO_EVENT,
  BIO_HONOR,
  BIO_VAL_TAG,
  ensurePlayerBioSeeded,
  recordBioEvent,
  recordBioSeasonLog,
  recordBioValuePoint,
} from './PlayerBiography';
import {
  CardShopOffer,
  ChemistryLink,
  ChronicleProgress,
  ClubDirectoryEntry,
  ClubVisualConfig,
  CorePackDraftState,
  DeckPreset,
  DelayedRewardTag,
  DraftPlayer,
  FixtureMatch,
  GambleOutcomeTier,
  HallOfFameData,
  HonorBoardCategory,
  HonorBoardItem,
  HonorBoardPage,
  HonorBoardState,
  HonorBoardTheme,
  InterMatchPrepState,
  LeagueClub,
  LeagueSaveState,
  MetaBranch,
  MetaLevels,
  NewspaperClipping,
  OpponentIntelRecord,
  PendingBrokerResult,
  PostMatchRewardCategory,
  PostMatchRewardOption,
  PostMatchRewardState,
  PrepTrainingKind,
  RoleConversionSpec,
  ScoutClubMission,
  ScoutingZoneId,
  ScoutRewardKind,
  SeasonBonusOption,
  SeasonMemory,
  SeasonSummary,
  ShowcaseItemKind,
  ShowcasePinItem,
  StandingRow,
  TacticalMoveRecord,
  TacticalPitchLine,
  TacticalPresetSlot,
  TacticalReinforceRecord,
  TransferListing,
  TransferMarketState,
  TransferNegotiationState,
  TransferOffer,
  TrophyInstanceRecord,
  TrophyShelfRecord,
  TutorialProgress,
  YouthAcademyState,
  YouthAcademyTargetConfig,
} from './types';
import { getClubDisplayName, getPlayerDisplayName } from './regions';

export interface NewSeasonOptions {
  clubId?: string;
  customName?: string;
  primaryColor?: string;
  secondaryColor?: string;
  awayPrimaryColor?: string;
  awaySecondaryColor?: string;
  visuals?: ClubVisualConfig;
  formation?: FormationName;
  style?: TacticalStyle;
  regionId?: string;
}

const AI_FORMATIONS: FormationName[] = ['4-3-3', '4-2-3-1', '4-4-2', '4-1-2-1-2', '3-5-2', '3-4-2-1', '5-4-1', '5-3-2'];
const AI_STYLES: TacticalStyle[] = ['balanced', 'tiki_taka', 'gegenpress', 'counter', 'wing_play'];
const RE_DRAFT_ROUNDS = new Set([8, 16, 24]);
export const TOTAL_REGULAR_ROUNDS = 34;
export const MAX_CLUB_ROSTER = 40;
export const SEASON_SQUAD_SIZE = 26;
export const MAX_HONOR_BOARDS = 5;
export const HONOR_BOARD_UNLOCK_COSTS: readonly number[] = [0, 200, 400, 700, 1000];
const HONOR_BOARD_PRESETS: ReadonlyArray<{ readonly name: string; readonly fullName: string; defaultTheme: HonorBoardTheme }> = [
  { get name() { return t('lm.board.1.name'); }, get fullName() { return t('lm.board.1.full'); }, defaultTheme: 'chalkboard' },
  { get name() { return t('lm.board.2.name'); }, get fullName() { return t('lm.board.2.full'); }, defaultTheme: 'corkboard' },
  { get name() { return t('lm.board.3.name'); }, get fullName() { return t('lm.board.3.full'); }, defaultTheme: 'newsprint' },
  { get name() { return t('lm.board.4.name'); }, get fullName() { return t('lm.board.4.full'); }, defaultTheme: 'chalkboard' },
  { get name() { return t('lm.board.5.name'); }, get fullName() { return t('lm.board.5.full'); }, defaultTheme: 'corkboard' },
];

export interface PlayerMatchGrowth {
  famGain: number;
  chemGain: number;
  caGain?: number;
  paGain?: number;
  isAcademyBreakthrough?: boolean;
  bestPartner?: string;
  unlockedTrait?: string;
  isCaptain?: boolean;
}

export interface LastMatchSummary {
  roundNumber: number;
  fundsEarned: number;
  metaGain: number;
  rankBefore: number;
  rankAfter: number;
  totalTeams: number;
}

/** P6-4 单场破纪录反馈（R3 队史单场纪录 / R2 本赛季单场新高） */
export interface MatchRecordBreak {
  kind: 'club_history' | 'season_high';
  goals: number;
  previousBest: number;
  oppName?: string;
  scoreText?: string;
}

export class LeagueManager {
  private state: LeagueSaveState;
  private lastMatchGrowth: Record<string, PlayerMatchGrowth> = {};
  private lastMatchSummary: LastMatchSummary | null = null;
  private lastMatchRecordBreak: MatchRecordBreak | null = null;
  private aiDifficultyPct = 100;

  public getAiDifficultyPct(): number {
    return this.aiDifficultyPct;
  }

  public setAiDifficultyPct(pct: number): void {
    const clamped = Math.max(100, Math.min(150, Math.round(pct / 5) * 5));
    this.aiDifficultyPct = clamped;
  }

  constructor(initialState?: LeagueSaveState) {
    if (initialState) {
      this.state = JSON.parse(JSON.stringify(initialState));
      this.migrateState();
    } else {
      this.state = this.createNewSeasonState();
    }
  }

  /**
   * 旧存档自动迁移：补全化学合成、出战卡槽、荣誉室、26人大名单与休赛期字段
   */
  private migrateState(): void {
    if (!this.state.regionId) this.state.regionId = 'CN';
    setActiveGenerationRegion(this.state.regionId);
    if (this.state.currentTier === undefined) this.state.currentTier = 7;
    if (this.state.bestTierReached === undefined) {
      this.state.bestTierReached = this.state.currentTier ?? 7;
    }
    if (this.state.clubFunds === undefined) {
      this.state.clubFunds = 500;
    }
    if (!this.state.seasonPrivateTrainedIds) this.state.seasonPrivateTrainedIds = [];
    ensureWorldPyramidIntegrity(this.state);
    if (!this.state.metaLevels) {
      this.state.metaLevels = createDefaultMetaLevels();
    } else {
      const rawMeta = this.state.metaLevels as unknown as Record<string, number>;
      const def = createDefaultMetaLevels();
      if (rawMeta.medical === undefined && rawMeta.fitness !== undefined) {
        rawMeta.medical = rawMeta.fitness;
      }
      if (rawMeta.training_ground === undefined && rawMeta.coaching !== undefined) {
        rawMeta.training_ground = rawMeta.coaching;
      }
      for (const k of Object.keys(def) as MetaBranch[]) {
        if (rawMeta[k] === undefined) rawMeta[k] = 0;
      }
      delete rawMeta.coaching;
      delete rawMeta.fitness;
    }
    if (!this.state.tacticalMastery) this.state.tacticalMastery = createDefaultTacticalMastery();
    const defMastery = createDefaultTacticalMastery();
    for (const fk of Object.keys(defMastery.formations) as FormationName[]) {
      if (this.state.tacticalMastery.formations[fk] === undefined) {
        this.state.tacticalMastery.formations[fk] = 0;
      }
    }
    if (!this.state.skillWebUnlocked || this.state.skillWebUnlocked.length === 0) {
      const uc = this.state.clubs?.find(c => c.id === this.state.userClubId);
      this.state.skillWebUnlocked = [
        getOriginForStyle(uc?.style ?? 'tiki_taka'),
        getOriginForFormation(uc?.formation ?? '4-3-3'),
      ];
    }
    {
      const uc = this.state.clubs?.find(c => c.id === this.state.userClubId);
      this.state.v6Astrolabe = ensureV6AstrolabeState(
        this.state.v6Astrolabe,
        uc?.style ?? 'tiki_taka',
        uc?.formation ?? '4-3-3'
      );
    }
    if (!this.state.hallOfFame) this.state.hallOfFame = createDefaultHallOfFame();
    if (!this.state.tutorialDone) this.state.tutorialDone = {};
    if (!this.state.elementInventory) this.state.elementInventory = createInitialElements();
    if (!this.state.discoveredRecipes) this.state.discoveredRecipes = [];
    if (!this.state.seasonTrainedIds) this.state.seasonTrainedIds = [];

    if (!this.state.clubRoster) {
      if (this.state.persistentSquad && this.state.persistentSquad.length > 0) {
        this.state.clubRoster = JSON.parse(JSON.stringify(this.state.persistentSquad));
      } else {
        const uc = this.state.clubs?.find(c => c.id === this.state.userClubId);
        this.state.clubRoster = uc && uc.squad.length > 0 ? JSON.parse(JSON.stringify(uc.squad)) : [];
      }
    }

    const userStyle = this.state.clubs?.find(c => c.id === this.state.userClubId)?.style ?? 'tiki_taka';
    if (!this.state.coachDeck || this.state.coachDeck.length === 0) {
      this.state.coachDeck = createStarterCoachDeck(userStyle);
    } else {
      for (const c of this.state.coachDeck) {
        if (!c.level) c.level = 1;
        if (!c.targetLine) c.targetLine = 'ALL';
        if (!c.isBase && c.id !== 'card_captain_roar') {
          if (c.tier === undefined) c.tier = c.level >= 3 ? 2 : 1;
          if (c.maxUses === undefined) c.maxUses = c.tier === 3 ? 1 : c.tier === 2 ? 2 : 3;
          if (c.remainingUses === undefined) c.remainingUses = c.maxUses;
          if (!c.gene) c.gene = inferCardElement(c);
        }
      }
      this.state.coachDeck = this.state.coachDeck.filter(c => c.isBase || c.id === 'card_captain_roar' || (c.remainingUses ?? 1) > 0);
    }
    // V5 旧存档迁移：残留元素按 2:1 折算为 1 阶消耗卡
    if (this.state.elementInventory) {
      const totalElems = Object.values(this.state.elementInventory).reduce((s, n) => s + (n || 0), 0);
      const convertCards = Math.floor(totalElems / 2);
      if (convertCards > 0) {
        for (let i = 0; i < convertCards && this.state.coachDeck.length < 60; i++) {
          this.state.coachDeck.push(rollStyleConsumableCard(userStyle, 1));
        }
        this.state.elementInventory = createInitialElements();
      }
    }
    while (this.state.coachDeck.filter(c => !c.isBase && c.id !== 'card_captain_roar').length < 4) {
      this.state.coachDeck.push(rollStyleConsumableCard(userStyle, 1));
    }
    if (!this.state.clubs || this.state.clubs.length === 0) {
      const fresh = this.createNewSeasonState();
      this.state = fresh;
      return;
    }
    for (const c of this.state.clubs) {
      if (!c.awayPrimaryColor) c.awayPrimaryColor = '#F8FAFC';
      if (!c.awaySecondaryColor) c.awaySecondaryColor = c.primaryColor;
      for (const p of c.squad) {
        if (!p.secondaryRoles) p.secondaryRoles = rollSecondaryRoles(p.role, p.tier);
        if (p.pa === undefined) p.pa = computeInitialPA(p.ca, p.age ?? 24, (p.age ?? 24) <= 19);
        p.pa = Math.max(p.pa, p.ca);
        if (p.scoutFogLevel === undefined) p.scoutFogLevel = 2;
        if (p.marketValue === undefined) p.marketValue = calcTransferValue(p);
      }
    }
    for (const p of this.state.clubRoster ?? []) {
      if (!p.secondaryRoles) p.secondaryRoles = rollSecondaryRoles(p.role, p.tier);
      if (p.pa === undefined) p.pa = computeInitialPA(p.ca, p.age ?? 24, (p.age ?? 24) <= 19);
      p.pa = Math.max(p.pa, p.ca);
      if (p.scoutFogLevel === undefined) p.scoutFogLevel = 2;
      if (p.marketValue === undefined) p.marketValue = calcTransferValue(p);
    }
    if (!this.state.clubs.some(c => c.id === this.state.userClubId)) {
      const fallback = this.state.clubs.find(c => c.isUser) ?? this.state.clubs[0];
      this.state.userClubId = fallback.id;
      fallback.isUser = true;
    }
    if (this.state.phase === 'INIT_DRAFT' && this.state.draft && this.state.draft.targetSquadSize < 26) {
      this.state.draft.targetSquadSize = 26;
      this.state.draft.budgetTotal += 800;
      this.state.draft.budgetRemaining += 800;
    }
    ensureChronicles(this.state);
    if ((this.state.currentTier ?? 7) === 1) {
      tryUnlockAchievement(this.state, 'ach_top_tier');
    }
    if (this.state.stayedTierCount === undefined) this.state.stayedTierCount = 0;
    if (this.state.winlessStreak === undefined) this.state.winlessStreak = 0;
    if (!this.state.seasonMemories) this.state.seasonMemories = [];
    if (this.state.phase === 'RE_DRAFT') {
      this.state.reDraft = null;
      this.state.phase = 'REGULAR_SEASON';
      this.state.currentRound = Math.min(this.getTotalRegularRounds(), (this.state.currentRound ?? 1) + 1);
    }
    const uc = this.getUserClub();
    // 防御性修复：若旧存档跨季时 clubRoster 残留了上赛季的 seasonStats，按本季实际已打场次自动清零
    if (uc) {
      const playedUserMatches = (this.state.fixtures ?? []).filter(
        f => f.played && (f.homeClubId === this.state.userClubId || f.awayClubId === this.state.userClubId)
      ).length;
      const mustZeroAll =
        this.state.phase === 'SUMMER_WINDOW' ||
        this.state.phase === 'INIT_DRAFT' ||
        (this.state.phase === 'REGULAR_SEASON' && playedUserMatches === 0);
      const zeroSeasonStats = (p: DraftPlayer) => {
        p.seasonStats = {
          appearances: 0, goals: 0, assists: 0, cleanSheets: 0, yellowCards: 0, redCards: 0,
          tackles: 0, interceptions: 0, passes: 0, passesSuccess: 0, distanceM: 0, saves: 0,
          ratingSum: 0, ratingMatches: 0,
        };
      };
      let repairedAny = false;
      for (const p of uc.squad) {
        const st = p.seasonStats;
        if (mustZeroAll && st && (st.appearances > 0 || st.goals > 0 || st.assists > 0)) {
          zeroSeasonStats(p);
          repairedAny = true;
        } else if (this.state.phase === 'REGULAR_SEASON' && st && st.appearances > playedUserMatches) {
          zeroSeasonStats(p);
          repairedAny = true;
        }
      }
      for (const rp of this.state.clubRoster ?? []) {
        const st = rp.seasonStats;
        if (mustZeroAll && st && (st.appearances > 0 || st.goals > 0 || st.assists > 0)) {
          zeroSeasonStats(rp);
          repairedAny = true;
        } else if (this.state.phase === 'REGULAR_SEASON' && st && st.appearances > playedUserMatches) {
          zeroSeasonStats(rp);
          repairedAny = true;
        }
      }
      if (repairedAny && this.state.interMatchPrep?.playerTalk?.id?.startsWith('talk_hot_')) {
        this.state.interMatchPrep = createInterMatchPrep(this.state, uc);
      }
    }
    if (this.state.phase === 'REGULAR_SEASON' && !this.state.interMatchPrep) {
      this.state.interMatchPrep = createInterMatchPrep(this.state, this.getUserClub());
    }
    if (
      this.state.seasonNumber === 1 &&
      this.state.prologueCompleted &&
      !this.state.secretRetiredEnding &&
      this.state.phase !== 'SEASON_END' &&
      uc &&
      !uc.squad.some(p => p.isPrologueCaptain || p.id === 'captain_lin_feng')
    ) {
      this.grantReturningCaptainPlayer();
    }
    if (uc && uc.starterIds.length === 11) {
      this.replaceUnavailableStarters(uc);
    }
    if (
      this.state.activeTacticalPresetIdx === undefined ||
      !Number.isInteger(this.state.activeTacticalPresetIdx) ||
      this.state.activeTacticalPresetIdx < 0 ||
      this.state.activeTacticalPresetIdx > 3
    ) {
      this.state.activeTacticalPresetIdx = 0;
    }
    this.getLoadoutIds();
  }

  public getState(): LeagueSaveState {
    return this.state;
  }

  public getCurrentTierInfo() {
    return getLeagueTierInfo(this.state.currentTier ?? 7);
  }

  public getTotalRegularRounds(): number {
    const count = this.state?.clubs?.length ?? 0;
    if (count >= 2) return (count - 1) * 2;
    return getTierRegularRounds(this.state?.currentTier ?? 7);
  }

  public getMidSeasonRound(): number {
    return Math.max(1, Math.floor(this.getTotalRegularRounds() / 2));
  }

  private getReDraftRounds(): Set<number> {
    const total = this.getTotalRegularRounds();
    if (total === 34) return RE_DRAFT_ROUNDS;
    return new Set([
      Math.max(4, Math.round(total * 0.25)),
      this.getMidSeasonRound(),
      Math.min(total - 2, Math.round(total * 0.72)),
    ]);
  }

  public getUserClub(): LeagueClub {
    return (
      this.state.clubs.find(c => c.id === this.state.userClubId) ??
      this.state.clubs.find(c => c.isUser) ??
      this.state.clubs[0]
    );
  }

  public getLastMatchGrowth(): Record<string, PlayerMatchGrowth> {
    return this.lastMatchGrowth;
  }

  public getLastMatchSummary(): LastMatchSummary | null {
    return this.lastMatchSummary;
  }

  public getStandings(): StandingRow[] {
    return computeStandings(this.state.clubs, this.state.fixtures);
  }

  public getCurrentRoundFixtures(): FixtureMatch[] {
    return this.state.fixtures.filter(f => f.round === this.state.currentRound);
  }

  public getUserCurrentFixture(): FixtureMatch | null {
    return (
      this.state.fixtures.find(
        f =>
          f.round === this.state.currentRound &&
          !f.played &&
          (f.homeClubId === this.state.userClubId || f.awayClubId === this.state.userClubId)
      ) || null
    );
  }

  /**
   * 赛前球探情报简报：分析对手战术克制建议、最弱位置线与头号得分威胁
   */
  public getOpponentBriefing(oppClubId: string): {
    styleName: string;
    counterTip: string;
    weakLineLabel: string;
    keyThreat: string;
    ecoTag?: string;
    isRival?: boolean;
    formerPlayerName?: string;
  } {
    const opp = this.state.clubs.find(c => c.id === oppClubId);
    if (!opp) {
      return {
        styleName: tStyleName('balanced'),
        counterTip: t('lm.brief.default_tip'),
        weakLineLabel: t('lm.brief.no_weak'),
        keyThreat: t('lm.brief.balanced_team'),
      };
    }
    const counterTips: Record<TacticalStyle, string> = {
      tiki_taka: t('lm.brief.tip.tiki_taka'),
      gegenpress: t('lm.brief.tip.gegenpress'),
      balanced: t('lm.brief.tip.balanced'),
      wing_play: t('lm.brief.tip.wing_play'),
      counter: t('lm.brief.tip.counter'),
      park_bus: t('lm.brief.tip.park_bus'),
    };
    const squadMap = new Map(opp.squad.map(p => [p.id, p]));
    const starters = opp.starterIds.map(id => squadMap.get(id)).filter((p): p is DraftPlayer => !!p);
    const avgOf = (roles: string[]) => {
      const list = starters.filter(p => roles.includes(p.role));
      return list.length ? Math.round(list.reduce((s, p) => s + p.ca, 0) / list.length) : 60;
    };
    const defAvg = avgOf(['GK', 'CB', 'LB', 'RB', 'LWB', 'RWB']);
    const midAvg = avgOf(['CDM', 'CM', 'CAM', 'LM', 'RM']);
    const attAvg = avgOf(['LW', 'RW', 'ST']);
    const minVal = Math.min(defAvg, midAvg, attAvg);
    const weakLineLabel =
      minVal === defAvg ? t('lm.brief.weak_def', { avg: defAvg }) :
      minVal === midAvg ? t('lm.brief.weak_mid', { avg: midAvg }) : t('lm.brief.weak_att', { avg: attAvg });

    const threat = [...opp.squad]
      .filter(p => p.role !== 'GK')
      .sort((a, b) => (b.seasonStats.goals !== a.seasonStats.goals ? b.seasonStats.goals - a.seasonStats.goals : b.ca - a.ca))[0];
    const keyThreat = threat
      ? `${getPlayerDisplayName(threat)} (${threat.role} CA${threat.ca}${threat.seasonStats.goals > 0 ? t('lm.brief.threat_goals', { g: threat.seasonStats.goals }) : ''})`
      : t('lm.brief.no_threat');

    const former = opp.squad.find(p => p.formerUserClub);
    const isRival = !!opp.isRival || (this.state.rivalClubIds ?? []).includes(opp.id);
    return {
      styleName: tStyleName(opp.style),
      counterTip: counterTips[opp.style] || t('lm.brief.tip_fallback'),
      weakLineLabel,
      keyThreat,
      ecoTag: opp.ecoTag,
      isRival,
      formerPlayerName: former ? `${getPlayerDisplayName(former)}(${former.role}·CA${former.ca})` : undefined,
    };
  }

  /**
   * 序列化存档（兼容本地 JSON 与微信云开发数据库）
   */
  public serialize(): string {
    return JSON.stringify(this.state);
  }

  public static deserialize(raw: string | LeagueSaveState): LeagueManager {
    const parsed = typeof raw === 'string' ? JSON.parse(decompressSaveString(raw)) : raw;
    return new LeagueManager(parsed);
  }

  public getMetaLevels(): MetaLevels {
    return this.state.metaLevels ?? createDefaultMetaLevels();
  }

  public getHallOfFame(): HallOfFameData {
    if (!this.state.hallOfFame) {
      this.state.hallOfFame = createDefaultHallOfFame();
    }
    const hof = this.state.hallOfFame;
    if (!hof.trophies) hof.trophies = {};
    if (!hof.collectedRelics) hof.collectedRelics = [];
    if (!hof.pinnedShowcase) hof.pinnedShowcase = [];
    this.syncHallOfFameCollections();
    return hof;
  }

  /** 获取上一场刚触发的单场破纪录信息（R3 队史单场 / R2 本赛季单场新高） */
  public getLastMatchRecordBreak(): MatchRecordBreak | null {
    return this.lastMatchRecordBreak;
  }

  /** 实时从本赛季已赛 fixtures 计算 R2（本赛季单场最高进球），无需额外存档字段 */
  public getSeasonBestSingleMatchGoals(): number {
    let best = 0;
    const uid = this.state.userClubId;
    for (const fx of this.state.fixtures) {
      if (!fx.played) continue;
      if (fx.homeClubId === uid) best = Math.max(best, fx.homeGoals);
      else if (fx.awayClubId === uid) best = Math.max(best, fx.awayGoals);
    }
    return best;
  }

  private formatRealDate(d = new Date()): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  public recordTrophyWin(trophyId: string, seasonNumber: number, clubName: string, note?: string): void {
    if (!this.state.hallOfFame) {
      this.state.hallOfFame = createDefaultHallOfFame();
    }
    const trophies = (this.state.hallOfFame.trophies ??= {});
    const prev = trophies[trophyId];
    const today = this.formatRealDate();
    if (!prev) {
      const inst: TrophyInstanceRecord = {
        instanceId: `t_${trophyId}_s${seasonNumber}_1`,
        seasonNumber,
        obtainedAt: today,
        clubName,
        note,
      };
      trophies[trophyId] = {
        id: trophyId,
        count: 1,
        firstSeason: seasonNumber,
        lastSeason: seasonNumber,
        clubName,
        note,
        instances: [inst],
      };
    } else {
      prev.count += 1;
      prev.firstSeason = Math.min(prev.firstSeason, seasonNumber);
      prev.lastSeason = Math.max(prev.lastSeason, seasonNumber);
      prev.clubName = clubName;
      if (note) prev.note = note;
      const list = (prev.instances ??= []);
      list.push({
        instanceId: `t_${trophyId}_s${seasonNumber}_${list.length + 1}`,
        seasonNumber,
        obtainedAt: today,
        clubName,
        note,
      });
    }
  }

  private ensureTrophyAtLeast(trophyId: string, minCount: number, seasonNumber: number, clubName: string, note?: string): void {
    if (minCount <= 0) return;
    if (!this.state.hallOfFame) return;
    const trophies = (this.state.hallOfFame.trophies ??= {});
    const prev = trophies[trophyId];
    const today = this.formatRealDate();
    if (!prev) {
      const instances: TrophyInstanceRecord[] = [];
      for (let i = 0; i < minCount; i++) {
        instances.push({
          instanceId: `t_${trophyId}_s${seasonNumber}_${i + 1}`,
          seasonNumber,
          obtainedAt: today,
          clubName,
          note,
        });
      }
      trophies[trophyId] = {
        id: trophyId,
        count: minCount,
        firstSeason: seasonNumber,
        lastSeason: seasonNumber,
        clubName,
        note,
        instances,
      };
    } else {
      if (prev.count < minCount) {
        prev.count = minCount;
        prev.lastSeason = Math.max(prev.lastSeason, seasonNumber);
        if (!prev.note && note) prev.note = note;
      }
      const list = (prev.instances ??= []);
      while (list.length < prev.count) {
        const idx = list.length + 1;
        list.push({
          instanceId: `t_${trophyId}_s${seasonNumber}_${idx}`,
          seasonNumber: idx === 1 ? prev.firstSeason : seasonNumber,
          obtainedAt: today,
          clubName: prev.clubName || clubName,
          note: prev.note || note,
        });
      }
    }
  }

  public recordCollectedRelic(relicId: string): void {
    if (!this.state.hallOfFame) {
      this.state.hallOfFame = createDefaultHallOfFame();
    }
    const list = (this.state.hallOfFame.collectedRelics ??= []);
    if (!list.includes(relicId)) {
      list.push(relicId);
    }
  }

  public syncHallOfFameCollections(): void {
    const hof = this.state.hallOfFame;
    if (!hof) return;
    if (!hof.trophies) hof.trophies = {};
    if (!hof.collectedRelics) hof.collectedRelics = [];
    if (!hof.pinnedShowcase) hof.pinnedShowcase = [];

    const seasonRelics = this.state.v6SeasonRogue?.seasonRelics ?? [];
    for (const rid of seasonRelics) {
      if (!hof.collectedRelics.includes(rid)) {
        hof.collectedRelics.push(rid);
      }
    }

    const fallbackClub = this.state.clubs.find(c => c.id === this.state.userClubId)?.name ?? t('lm.hof.fallback_club');
    const tierChampCounts: Record<number, { count: number; firstSeason: number; lastSeason: number; clubName: string }> = {};
    let regWinnerCount = 0;
    let lastSeason = this.state.seasonNumber;
    for (const r of hof.records) {
      lastSeason = Math.max(lastSeason, r.seasonNumber);
      if (r.isChampion) {
        const tierNum = Math.max(1, Math.min(7, r.tier ?? 7));
        const cur = tierChampCounts[tierNum];
        if (!cur) {
          tierChampCounts[tierNum] = { count: 1, firstSeason: r.seasonNumber, lastSeason: r.seasonNumber, clubName: r.clubName };
        } else {
          cur.count += 1;
          cur.firstSeason = Math.min(cur.firstSeason, r.seasonNumber);
          cur.lastSeason = Math.max(cur.lastSeason, r.seasonNumber);
          cur.clubName = r.clubName;
        }
      }
      if (r.regularRank === 1) regWinnerCount += 1;
    }
    for (const [tierStr, info] of Object.entries(tierChampCounts)) {
      const tid = `league_t${tierStr}`;
      this.ensureTrophyAtLeast(tid, info.count, info.lastSeason, info.clubName, t('lm.hof.season_champ', { s: info.lastSeason }));
      if (hof.trophies[tid]) {
        hof.trophies[tid].firstSeason = Math.min(hof.trophies[tid].firstSeason, info.firstSeason);
      }
    }
    if (regWinnerCount > 0) {
      this.ensureTrophyAtLeast('salver_plate', regWinnerCount, lastSeason, fallbackClub, t('lm.hof.salver_note'));
    }
    if (hof.championships >= 2) {
      this.ensureTrophyAtLeast('dynasty_crown', 1, lastSeason, fallbackClub, t('lm.hof.dynasty_note', { n: hof.championships }));
      this.ensureTrophyAtLeast('cup_super', hof.championships - 1, lastSeason, fallbackClub, t('lm.hof.super_note'));
    }
    if (tierChampCounts[1]?.count) {
      this.ensureTrophyAtLeast('cup_continental', tierChampCounts[1].count, tierChampCounts[1].lastSeason, tierChampCounts[1].clubName, t('lm.hof.continental_note'));
    }
    const today = this.formatRealDate();
    for (const [tid, rec] of Object.entries(hof.trophies)) {
      if (!rec || rec.count <= 0) continue;
      const list = (rec.instances ??= []);
      while (list.length < rec.count) {
        const idx = list.length + 1;
        const sn = idx === 1 ? rec.firstSeason : rec.lastSeason;
        list.push({
          instanceId: `t_${tid}_s${sn}_${idx}`,
          seasonNumber: sn,
          obtainedAt: today,
          clubName: rec.clubName || fallbackClub,
          note: rec.note || rec.bestNote,
        });
      }
    }
  }

  public getPinnedShowcase(): ShowcasePinItem[] {
    const hof = this.getHallOfFame();
    return [...(hof.pinnedShowcase ?? [])];
  }

  public togglePinShowcaseItem(item: ShowcasePinItem): { pinned: boolean; full?: boolean; items: ShowcasePinItem[] } {
    const hof = this.getHallOfFame();
    const list = (hof.pinnedShowcase ??= []);
    const idx = list.findIndex(x => x.kind === item.kind && x.id === item.id);
    if (idx >= 0) {
      list.splice(idx, 1);
      return { pinned: false, items: [...list] };
    }
    if (list.length >= 6) {
      return { pinned: false, full: true, items: [...list] };
    }
    list.push({ kind: item.kind, id: item.id });
    return { pinned: true, items: [...list] };
  }

  public movePinnedShowcaseItem(kind: ShowcaseItemKind, id: string, delta: -1 | 1): ShowcasePinItem[] {
    const hof = this.getHallOfFame();
    const list = (hof.pinnedShowcase ??= []);
    const idx = list.findIndex(x => x.kind === kind && x.id === id);
    const nextIdx = idx + delta;
    if (idx < 0 || nextIdx < 0 || nextIdx >= list.length) return [...list];
    const [picked] = list.splice(idx, 1);
    list.splice(nextIdx, 0, picked);
    return [...list];
  }

  public clearPinnedShowcase(): ShowcasePinItem[] {
    const hof = this.getHallOfFame();
    hof.pinnedShowcase = [];
    return [];
  }

  public autoFillPinnedShowcase(): ShowcasePinItem[] {
    const hof = this.getHallOfFame();
    const next: ShowcasePinItem[] = [];
    const pushUnique = (kind: ShowcaseItemKind, id: string) => {
      if (next.length >= 6) return;
      if (!next.some(x => x.kind === kind && x.id === id)) {
        next.push({ kind, id });
      }
    };
    const trophyPriority = [
      'league_t1', 'cup_continental', 'dynasty_crown', 'league_t2', 'league_t3',
      'league_t4', 'league_t5', 'league_t6', 'league_t7', 'golden_ball',
      'golden_boot', 'golden_glove', 'cup_super', 'salver_plate', 'tactical_master',
      'cup_fa', 'cup_league', 'silver_urn', 'bronze_wood', 'modern_spiral', 'twin_pillar',
    ];
    for (const tid of trophyPriority) {
      if (hof.trophies?.[tid]?.count) pushUnique('trophy', tid);
    }
    for (const rid of this.state.v6SeasonRogue?.seasonRelics ?? []) {
      pushUnique('relic', rid);
    }
    for (const rid of hof.collectedRelics ?? []) {
      pushUnique('relic', rid);
    }
    for (const aid of hof.unlockedAchievements) {
      pushUnique('ach', aid);
    }
    hof.pinnedShowcase = next;
    return [...next];
  }

  public getHonorBoard(): HonorBoardState {
    const hof = this.getHallOfFame();
    if (!hof.honorBoard || !hof.honorBoard.initialized) {
      const defaultItems: HonorBoardItem[] = [
        { kind: 'heritage', id: 'merina_debut_2006', x: 0.21, y: 0.48, scale: 1.06, rotDeg: -4, pinStyle: 'tape' },
        { kind: 'heritage', id: 'old_glory_1998', x: 0.50, y: 0.43, scale: 1.0, rotDeg: 2, pinStyle: 'pin' },
        { kind: 'heritage', id: 'old_cup_2006', x: 0.78, y: 0.48, scale: 1.0, rotDeg: -2, pinStyle: 'pin' },
      ];
      const wonEntries: Array<{ tid: string; instanceId?: string }> = [];
      for (const [tid, rec] of Object.entries(hof.trophies ?? {})) {
        if (!rec || rec.count <= 0) continue;
        const insts = rec.instances ?? [];
        if (insts.length > 0) {
          for (const inst of insts) wonEntries.push({ tid, instanceId: inst.instanceId });
        } else {
          wonEntries.push({ tid });
        }
      }
      const extraSlots: Array<{ x: number; y: number; rot: number }> = [
        { x: 0.36, y: 0.77, rot: -2 },
        { x: 0.54, y: 0.78, rot: 2 },
        { x: 0.71, y: 0.77, rot: -1 },
      ];
      wonEntries.slice(0, 3).forEach((ent, idx) => {
        const sl = extraSlots[idx];
        defaultItems.push({ kind: 'trophy', id: ent.tid, instanceId: ent.instanceId, x: sl.x, y: sl.y, scale: 1.0, rotDeg: sl.rot, pinStyle: 'pin' });
      });
      const firstPage: HonorBoardPage = {
        id: 'board_main_1',
        name: t('trophy.cat_tab.main'),
        category: 'main',
        theme: 'chalkboard',
        items: defaultItems,
      };
      hof.honorBoard = {
        theme: firstPage.theme,
        items: firstPage.items,
        initialized: true,
        boards: [firstPage],
        activeBoardIndex: 0,
      };
    } else {
      // 旧存档迁移至主题分馆结构
      if (!hof.honorBoard.boards || hof.honorBoard.boards.length === 0) {
        hof.honorBoard.boards = [
          {
            id: 'board_main_1',
            name: t('trophy.cat_tab.main'),
            category: 'main',
            theme: hof.honorBoard.theme || 'chalkboard',
            items: Array.isArray(hof.honorBoard.items) ? hof.honorBoard.items : [],
          },
        ];
        hof.honorBoard.activeBoardIndex = 0;
      }
      for (const page of hof.honorBoard.boards) {
        if (!page.category) page.category = 'main';
      }
      const activeIdx = Math.max(0, Math.min(hof.honorBoard.boards.length - 1, hof.honorBoard.activeBoardIndex ?? 0));
      hof.honorBoard.activeBoardIndex = activeIdx;
      for (const page of hof.honorBoard.boards) {
        for (const it of page.items) {
          if (it.kind === 'trophy' && !it.instanceId) {
            const firstInst = hof.trophies?.[it.id]?.instances?.[0]?.instanceId;
            if (firstInst) it.instanceId = firstInst;
          }
        }
      }
      const activePage = hof.honorBoard.boards[activeIdx];
      hof.honorBoard.theme = activePage.theme;
      hof.honorBoard.items = activePage.items;
    }
    return hof.honorBoard;
  }

  public getActiveHonorCategory(): HonorBoardCategory {
    const board = this.getHonorBoard();
    const boards = board.boards ?? [];
    const active = boards[board.activeBoardIndex ?? 0];
    return active?.category ?? 'main';
  }

  public isHonorCategoryUnlocked(_category: HonorBoardCategory): { unlocked: boolean; hint: string } {
    // 6 大主题展馆首面全部默认免费开放，避免误解或卡住藏品整理；仅各馆第 2 面起支持按类付费加建
    return { unlocked: true, hint: '' };
  }

  public getHonorCategoryConfig(category: HonorBoardCategory): {
    defaultTheme: HonorBoardTheme;
    maxBoards: number;
    expandCosts: number[];
  } {
    switch (category) {
      case 'main':
        return { defaultTheme: 'chalkboard', maxBoards: 3, expandCosts: [0, 200, 350] };
      case 'trophies':
        return { defaultTheme: 'chalkboard', maxBoards: 3, expandCosts: [0, 200, 350] };
      case 'infra':
        return { defaultTheme: 'corkboard', maxBoards: 4, expandCosts: [0, 200, 350, 500] };
      case 'clipping':
        return { defaultTheme: 'newsprint', maxBoards: 4, expandCosts: [0, 200, 350, 500] };
      case 'skills':
        return { defaultTheme: 'chalkboard', maxBoards: 4, expandCosts: [0, 200, 350, 500] };
      case 'directives':
        return { defaultTheme: 'newsprint', maxBoards: 5, expandCosts: [0, 200, 350, 500, 700] };
    }
  }

  public getHonorCategoryBoards(category: HonorBoardCategory): {
    category: HonorBoardCategory;
    unlocked: boolean;
    hint: string;
    pages: Array<{ page: HonorBoardPage; globalIndex: number; subIndex: number }>;
    activeSubIndex: number;
    maxBoards: number;
    nextExpandCost: number | null;
  } {
    const board = this.getHonorBoard();
    const boards = board.boards ?? [];
    const { unlocked, hint } = this.isHonorCategoryUnlocked(category);
    const cfg = this.getHonorCategoryConfig(category);
    const pages: Array<{ page: HonorBoardPage; globalIndex: number; subIndex: number }> = [];
    boards.forEach((pg, gi) => {
      if ((pg.category ?? 'main') === category) {
        pages.push({ page: pg, globalIndex: gi, subIndex: pages.length });
      }
    });
    const activeGlobal = board.activeBoardIndex ?? 0;
    const foundSub = pages.findIndex(p => p.globalIndex === activeGlobal);
    const nextSub = Math.max(1, pages.length);
    const nextExpandCost = unlocked && nextSub < cfg.maxBoards ? (cfg.expandCosts[nextSub] ?? 350) : null;
    return {
      category,
      unlocked,
      hint,
      pages,
      activeSubIndex: foundSub >= 0 ? foundSub : 0,
      maxBoards: cfg.maxBoards,
      nextExpandCost,
    };
  }

  public switchHonorCategory(
    category: HonorBoardCategory,
    subIndex = 0
  ): { ok: boolean; reason?: string; activeIndex: number } {
    const { unlocked, hint } = this.isHonorCategoryUnlocked(category);
    const board = this.getHonorBoard();
    const boards = (board.boards ??= []);
    if (!unlocked) {
      return { ok: false, reason: hint, activeIndex: board.activeBoardIndex ?? 0 };
    }
    let catPages = boards
      .map((pg, gi) => ({ pg, gi }))
      .filter(x => (x.pg.category ?? 'main') === category);
    if (catPages.length === 0) {
      const cfg = this.getHonorCategoryConfig(category);
      const newPage: HonorBoardPage = {
        id: `board_${category}_1`,
        name: t(`trophy.cat_tab.${category}`),
        category,
        theme: cfg.defaultTheme,
        items: [],
      };
      boards.push(newPage);
      catPages = [{ pg: newPage, gi: boards.length - 1 }];
    }
    const picked = catPages[Math.max(0, Math.min(catPages.length - 1, subIndex))];
    board.activeBoardIndex = picked.gi;
    board.theme = picked.pg.theme;
    board.items = picked.pg.items;
    return { ok: true, activeIndex: picked.gi };
  }

  public expandHonorCategoryBoard(category: HonorBoardCategory): {
    ok: boolean;
    board?: HonorBoardPage;
    index?: number;
    cost?: number;
    reason?: string;
  } {
    const { unlocked, hint } = this.isHonorCategoryUnlocked(category);
    if (!unlocked) return { ok: false, reason: hint };
    const board = this.getHonorBoard();
    const boards = (board.boards ??= []);
    const cfg = this.getHonorCategoryConfig(category);
    const existingCount = boards.filter(pg => (pg.category ?? 'main') === category).length;
    if (existingCount === 0) {
      this.switchHonorCategory(category, 0);
      return { ok: true, index: board.activeBoardIndex ?? 0, cost: 0 };
    }
    if (existingCount >= cfg.maxBoards) {
      return { ok: false, reason: t('lm.board.err_max', { max: cfg.maxBoards }) };
    }
    const cost = cfg.expandCosts[existingCount] ?? 350;
    const curFunds = this.getClubFunds();
    if (curFunds < cost) {
      return { ok: false, cost, reason: t('lm.board.err_funds', { need: formatAmount(cost), cur: formatAmount(curFunds) }) };
    }
    this.spendClubFunds(cost);
    const nextNum = existingCount + 1;
    const newPage: HonorBoardPage = {
      id: `board_${category}_${nextNum}`,
      name: `${t(`trophy.cat_tab.${category}`)} #${nextNum}`,
      category,
      theme: cfg.defaultTheme,
      items: [],
    };
    boards.push(newPage);
    const idx = boards.length - 1;
    board.activeBoardIndex = idx;
    board.theme = newPage.theme;
    board.items = newPage.items;
    return { ok: true, board: newPage, index: idx, cost };
  }

  public getHonorBoardsInfo(): {
    boards: HonorBoardPage[];
    activeIndex: number;
    maxBoards: number;
    nextExpandCost: number | null;
    nextBoardName: string | null;
    nextBoardDefaultTheme: HonorBoardTheme | null;
  } {
    const board = this.getHonorBoard();
    const boards = board.boards ?? [];
    const activeIndex = Math.max(0, Math.min(boards.length - 1, board.activeBoardIndex ?? 0));
    const nextIdx = boards.length;
    const canExpand = nextIdx < MAX_HONOR_BOARDS;
    return {
      boards,
      activeIndex,
      maxBoards: MAX_HONOR_BOARDS,
      nextExpandCost: canExpand ? HONOR_BOARD_UNLOCK_COSTS[nextIdx] : null,
      nextBoardName: canExpand ? HONOR_BOARD_PRESETS[nextIdx].fullName : null,
      nextBoardDefaultTheme: canExpand ? HONOR_BOARD_PRESETS[nextIdx].defaultTheme : null,
    };
  }

  public switchHonorBoard(index: number): { ok: boolean; activeIndex: number; board?: HonorBoardPage } {
    const board = this.getHonorBoard();
    const boards = board.boards ?? [];
    if (index < 0 || index >= boards.length) {
      return { ok: false, activeIndex: board.activeBoardIndex ?? 0 };
    }
    board.activeBoardIndex = index;
    board.theme = boards[index].theme;
    board.items = boards[index].items;
    return { ok: true, activeIndex: index, board: boards[index] };
  }

  public expandHonorBoard(): {
    ok: boolean;
    board?: HonorBoardPage;
    index?: number;
    cost?: number;
    reason?: string;
  } {
    const board = this.getHonorBoard();
    const boards = (board.boards ??= []);
    const nextIdx = boards.length;
    if (nextIdx >= MAX_HONOR_BOARDS) {
      return { ok: false, reason: t('lm.board.err_max', { max: MAX_HONOR_BOARDS }) };
    }
    const cost = HONOR_BOARD_UNLOCK_COSTS[nextIdx];
    const curFunds = this.getClubFunds();
    if (curFunds < cost) {
      return { ok: false, cost, reason: t('lm.board.err_funds', { need: formatAmount(cost), cur: formatAmount(curFunds) }) };
    }
    this.spendClubFunds(cost);
    const preset = HONOR_BOARD_PRESETS[nextIdx] ?? {
      name: t('lm.board.n_name', { n: nextIdx + 1 }),
      fullName: t('lm.board.n_name', { n: nextIdx + 1 }),
      defaultTheme: 'chalkboard' as HonorBoardTheme,
    };
    const newPage: HonorBoardPage = {
      id: `board_${nextIdx + 1}`,
      name: preset.name,
      theme: preset.defaultTheme,
      items: [],
    };
    boards.push(newPage);
    board.activeBoardIndex = nextIdx;
    board.theme = newPage.theme;
    board.items = newPage.items;
    return { ok: true, board: newPage, index: nextIdx, cost };
  }

  public moveHonorBoardItemToBoard(
    kind: ShowcaseItemKind,
    id: string,
    targetBoardIndex: number,
    instanceId?: string
  ): { ok: boolean; targetBoardName?: string; reason?: string } {
    const board = this.getHonorBoard();
    const boards = board.boards ?? [];
    const curIdx = board.activeBoardIndex ?? 0;
    if (targetBoardIndex < 0 || targetBoardIndex >= boards.length || targetBoardIndex === curIdx) {
      return { ok: false, reason: t('lm.board.err_target') };
    }
    const curPage = boards[curIdx];
    const targetPage = boards[targetBoardIndex];
    if (targetPage.items.length >= 24) {
      return { ok: false, reason: t('lm.board.err_full', { name: targetPage.name }) };
    }
    const targetInst = instanceId ?? '';
    const idx = curPage.items.findIndex(
      x => x.kind === kind && x.id === id && (x.instanceId ?? '') === targetInst
    );
    if (idx < 0) return { ok: false, reason: t('lm.board.err_not_found') };
    const [moved] = curPage.items.splice(idx, 1);
    const duplicateInTarget = targetPage.items.some(
      x => x.kind === moved.kind && x.id === moved.id && (x.instanceId ?? '') === (moved.instanceId ?? '')
    );
    if (!duplicateInTarget) {
      targetPage.items.push(moved);
    }
    board.items = curPage.items;
    return { ok: true, targetBoardName: targetPage.name };
  }

  public setHonorBoardTheme(theme: HonorBoardTheme): void {
    const board = this.getHonorBoard();
    const activePage = board.boards?.[board.activeBoardIndex ?? 0];
    if (activePage) activePage.theme = theme;
    board.theme = theme;
  }

  public upsertHonorBoardItem(item: HonorBoardItem): HonorBoardItem[] {
    const board = this.getHonorBoard();
    const activePage = board.boards?.[board.activeBoardIndex ?? 0];
    const items = activePage ? activePage.items : board.items;
    const safeX = Number.isFinite(item.x) ? item.x : 0.5;
    const safeY = Number.isFinite(item.y) ? item.y : 0.5;
    const safeScale = Number.isFinite(item.scale) ? item.scale : 1.0;
    const safeRot = Number.isFinite(item.rotDeg) ? item.rotDeg : 0;
    const clamped: HonorBoardItem = {
      ...item,
      x: Math.max(0.07, Math.min(0.93, safeX)),
      y: Math.max(0.12, Math.min(0.88, safeY)),
      scale: Math.max(0.75, Math.min(1.32, safeScale)),
      rotDeg: Math.max(-24, Math.min(24, safeRot)),
    };
    const targetInst = clamped.instanceId ?? '';
    const idx = items.findIndex(
      x => x.kind === clamped.kind && x.id === clamped.id && (x.instanceId ?? '') === targetInst
    );
    if (idx >= 0) {
      items[idx] = clamped;
    } else if (items.length < 24) {
      items.push(clamped);
    }
    board.items = items;
    return [...items];
  }

  public bringHonorBoardItemToFront(kind: ShowcaseItemKind, id: string, instanceId?: string): HonorBoardItem[] {
    const board = this.getHonorBoard();
    const activePage = board.boards?.[board.activeBoardIndex ?? 0];
    const items = activePage ? activePage.items : board.items;
    const targetInst = instanceId ?? '';
    const idx = items.findIndex(
      x => x.kind === kind && x.id === id && (x.instanceId ?? '') === targetInst
    );
    if (idx >= 0 && idx < items.length - 1) {
      const [picked] = items.splice(idx, 1);
      items.push(picked);
    }
    board.items = items;
    return [...items];
  }

  public removeHonorBoardItem(kind: ShowcaseItemKind, id: string, instanceId?: string): HonorBoardItem[] {
    const board = this.getHonorBoard();
    const activePage = board.boards?.[board.activeBoardIndex ?? 0];
    const targetInst = instanceId ?? '';
    const filtered = (activePage ? activePage.items : board.items).filter(
      x => !(x.kind === kind && x.id === id && (x.instanceId ?? '') === targetInst)
    );
    if (activePage) activePage.items = filtered;
    board.items = filtered;
    return [...filtered];
  }

  public setHonorBoardItems(items: HonorBoardItem[]): HonorBoardItem[] {
    const board = this.getHonorBoard();
    const activePage = board.boards?.[board.activeBoardIndex ?? 0];
    const next = items.slice(0, 24).map(it => ({
      ...it,
      x: Math.max(0.07, Math.min(0.93, Number.isFinite(it.x) ? it.x : 0.5)),
      y: Math.max(0.12, Math.min(0.88, Number.isFinite(it.y) ? it.y : 0.5)),
      scale: Math.max(0.75, Math.min(1.32, Number.isFinite(it.scale) ? it.scale : 1.0)),
      rotDeg: Math.max(-24, Math.min(24, Number.isFinite(it.rotDeg) ? it.rotDeg : 0)),
    }));
    if (activePage) activePage.items = next;
    board.items = next;
    return [...next];
  }

  public getNewspaperClippings(): NewspaperClipping[] {
    const hof = this.getHallOfFame();
    if (!hof.clippings) hof.clippings = [];
    return hof.clippings;
  }

  public hasNewspaperClipping(clippingId: string): boolean {
    return this.getNewspaperClippings().some(c => c.id === clippingId);
  }

  public saveNewspaperClipping(
    clip: Omit<NewspaperClipping, 'clippedAt'> & { clippedAt?: string },
    pinToBoard = true
  ): { ok: boolean; alreadyExists?: boolean; pinnedToBoard?: boolean; clipping: NewspaperClipping } {
    const list = this.getNewspaperClippings();
    const existing = list.find(c => c.id === clip.id);
    const record: NewspaperClipping = existing ?? {
      ...clip,
      clippedAt: clip.clippedAt ?? this.formatRealDate(),
    };
    if (!existing) {
      list.unshift(record);
      if (list.length > 60) list.length = 60;
    }
    let pinnedToBoard = false;
    if (pinToBoard) {
      const board = this.getHonorBoard();
      const boards = board.boards ?? [];
      const alreadyOnAnyBoard = boards.some(pg => pg.items.some(it => it.kind === 'clipping' && it.id === record.id));
      if (alreadyOnAnyBoard) {
        pinnedToBoard = true;
      } else if (board.items.length < 24) {
        const cnt = board.items.length;
        this.upsertHonorBoardItem({
          kind: 'clipping',
          id: record.id,
          x: 0.24 + ((cnt * 0.17) % 0.56),
          y: 0.30 + ((cnt * 0.19) % 0.42),
          scale: 1.0,
          rotDeg: ((cnt % 5) - 2) * 2.5,
          pinStyle: 'tape',
        });
        pinnedToBoard = true;
      } else {
        const sparePage = boards.find(pg => pg.items.length < 24);
        if (sparePage) {
          const cnt = sparePage.items.length;
          sparePage.items.push({
            kind: 'clipping',
            id: record.id,
            x: 0.24 + ((cnt * 0.17) % 0.56),
            y: 0.30 + ((cnt * 0.19) % 0.42),
            scale: 1.0,
            rotDeg: ((cnt % 5) - 2) * 2.5,
            pinStyle: 'tape',
          });
          pinnedToBoard = true;
        }
      }
    }
    return { ok: true, alreadyExists: !!existing, pinnedToBoard, clipping: record };
  }

  public getTutorialProgress(): TutorialProgress {
    if (!this.state.tutorialDone) {
      this.state.tutorialDone = {};
    }
    return this.state.tutorialDone;
  }

  public markTutorialStep(
    step:
      | 'draft'
      | 'portal_summer'
      | 'portal_summer_channels'
      | 'portal_prep'
      | 'portal_scout'
      | 'tactics'
      | 'cards'
      | 'match'
      | 'match_skill'
      | 'post_match'
      | 'meta'
      | 'transfer_hub'
      | 'skipAll'
  ): void {
    const tut = this.getTutorialProgress();
    if (step === 'skipAll') {
      tut.skippedAll = true;
    } else {
      tut[step] = true;
    }
  }

  public resetTutorial(): void {
    this.state.tutorialDone = {};
  }

  public isPrologueCompleted(): boolean {
    return !!this.state.prologueCompleted;
  }

  public markPrologueCompleted(): void {
    this.state.prologueCompleted = true;
  }

  public markSecretRetiredEnding(): void {
    this.state.secretRetiredEnding = true;
    tryUnlockAchievement(this.state, 'ach_secret_retire');
  }

  public grantCaptainRoarCard(): boolean {
    this.state.coachDeck ??= createStarterCoachDeck();
    const exists = this.state.coachDeck.some(c => c.id === 'card_captain_roar');
    if (!exists) {
      const card = createCaptainRoarCard();
      if (this.state.coachDeck.length >= 12) {
        this.state.coachDeck[0] = card;
      } else {
        this.state.coachDeck.unshift(card);
      }
    }
    const loadout = (this.state.coachLoadoutIds ?? this.state.coachDeck.slice(0, 4).map(c => c.id))
      .filter(id => id !== 'card_captain_roar');
    this.state.coachLoadoutIds = ['card_captain_roar', ...loadout].slice(0, 4);
    return true;
  }

  public grantReturningCaptainPlayer(): boolean {
    const club = this.getUserClub();
    const roster = this.getClubRoster();
    if (club.squad.some(p => p.isPrologueCaptain || p.id === 'captain_lin_feng')) {
      return true;
    }
    const linFeng = createReturningCaptainLinFeng();
    const linCopy = JSON.parse(JSON.stringify(linFeng)) as DraftPlayer;
    const replaceIdx = club.squad.findIndex(p => p.role === 'ST');
    if (replaceIdx >= 0) {
      const removedId = club.squad[replaceIdx].id;
      club.squad[replaceIdx] = linFeng;
      const rIdx = roster.findIndex(r => r.id === removedId);
      if (rIdx >= 0) roster[rIdx] = linCopy;
      else roster.unshift(linCopy);
      const sIdx = club.starterIds.indexOf(removedId);
      if (sIdx >= 0) club.starterIds[sIdx] = linFeng.id;
      if (this.state.rosterSelectedIds) {
        const rsIdx = this.state.rosterSelectedIds.indexOf(removedId);
        if (rsIdx >= 0) this.state.rosterSelectedIds[rsIdx] = linFeng.id;
      }
    } else {
      club.squad.unshift(linFeng);
      roster.unshift(linCopy);
    }
    club.captainId = linFeng.id;
    return true;
  }

  public getClubFunds(): number {
    if (this.state.clubFunds === undefined) this.state.clubFunds = 500;
    return this.state.clubFunds;
  }

  public addClubFunds(amount: number): number {
    if (!Number.isFinite(amount)) return this.getClubFunds();
    this.state.clubFunds = Math.max(0, Math.round(this.getClubFunds() + amount));
    return this.state.clubFunds;
  }

  public spendClubFunds(amount: number): boolean {
    if (!Number.isFinite(amount) || amount < 0) return false;
    const cur = this.getClubFunds();
    if (cur < amount) return false;
    this.state.clubFunds = Math.round(cur - amount);
    return true;
  }

  public getBestTierReached(): number {
    if (this.state.bestTierReached === undefined) {
      this.state.bestTierReached = this.state.currentTier ?? 7;
    }
    return this.state.bestTierReached;
  }

  public getStadiumExpansionStatus(): StadiumExpansionStatus {
    return computeStadiumExpansionStatus(this.getMetaLevels(), this.getBestTierReached());
  }

  public consumePendingStadiumReveal(): { fromTier: number; toTier: number } | null {
    const pending = this.state.pendingStadiumReveal ?? null;
    this.state.pendingStadiumReveal = null;
    return pending;
  }

  public upgradeMetaBranch(branch: MetaBranch): {
    ok: boolean;
    reason?: string;
    stadiumUpgraded?: { fromTier: number; toTier: number; tierName: string };
  } {
    if (!this.state.metaLevels) {
      this.state.metaLevels = createDefaultMetaLevels();
    }
    const curLv = this.state.metaLevels[branch] ?? 0;
    const req = getMetaUpgradeRequirement(branch, curLv);
    if (!req) return { ok: false, reason: t('lm.meta.err_max') };
    const bestTier = this.getBestTierReached();
    if (bestTier > req.minTier) {
      return { ok: false, reason: t('lm.meta.err_tier', { minTier: req.minTier, bestTier }) };
    }
    const funds = this.getClubFunds();
    if (funds < req.cost) {
      return { ok: false, reason: t('lm.meta.err_funds', { need: formatAmount(req.cost), cur: formatAmount(funds) }) };
    }
    const beforeStatus = this.getStadiumExpansionStatus();
    this.state.clubFunds = funds - req.cost;
    this.state.metaLevels[branch] = curLv + 1;
    if (this.state.metaLevels[branch] >= 3) {
      tryUnlockAchievement(this.state, 'ach_meta_lv3');
    }
    const afterStatus = this.getStadiumExpansionStatus();
    let stadiumUpgraded: { fromTier: number; toTier: number; tierName: string } | undefined;
    if (afterStatus.visualTier < beforeStatus.visualTier) {
      this.state.pendingStadiumReveal = { fromTier: beforeStatus.visualTier, toTier: afterStatus.visualTier };
      const branchName = META_BRANCHES.find(d => d.id === branch)?.name ?? t('lm.meta.default_branch');
      generateStadiumRenovationIssue(
        this.state,
        beforeStatus.visualTier,
        afterStatus.visualTier,
        afterStatus.tierName,
        branchName
      );
      stadiumUpgraded = {
        fromTier: beforeStatus.visualTier,
        toTier: afterStatus.visualTier,
        tierName: afterStatus.tierName,
      };
    }
    return { ok: true, stadiumUpgraded };
  }

  public getTacticalMastery() {
    if (!this.state.tacticalMastery) {
      this.state.tacticalMastery = createDefaultTacticalMastery();
    }
    return this.state.tacticalMastery;
  }

  public studyTacticalMastery(
    kind: 'formation' | 'style',
    key: FormationName | TacticalStyle
  ): { ok: boolean; newXp?: number; reason?: string } {
    if (this.state.metaPointsTotal < 10) {
      return { ok: false, reason: t('lm.mastery.err_pts') };
    }
    const m = this.getTacticalMastery();
    const cur = kind === 'formation'
      ? (m.formations[key as FormationName] ?? 0)
      : (m.styles[key as TacticalStyle] ?? 0);
    if (cur >= 15) return { ok: false, reason: t('lm.mastery.err_max') };
    this.state.metaPointsTotal -= 10;
    const next = Math.min(15, cur + 5);
    if (kind === 'formation') m.formations[key as FormationName] = next;
    else m.styles[key as TacticalStyle] = next;
    return { ok: true, newXp: next };
  }

  public getSkillWebUnlocked(): string[] {
    if (!this.state.skillWebUnlocked || this.state.skillWebUnlocked.length === 0) {
      const uc = this.state.clubs?.find(c => c.id === this.state.userClubId);
      this.state.skillWebUnlocked = [
        getOriginForStyle(uc?.style ?? 'tiki_taka'),
        getOriginForFormation(uc?.formation ?? '4-3-3'),
      ];
    }
    return this.state.skillWebUnlocked;
  }

  public unlockSkillWebNode(nodeId: string): { ok: boolean; nodeName?: string; reason?: string } {
    const node = SKILL_WEB_NODES.find(n => n.id === nodeId);
    if (!node) return { ok: false, reason: t('lm.sw.err_not_found') };
    const unlocked = this.getSkillWebUnlocked();
    if (unlocked.includes(nodeId)) return { ok: false, reason: t('lm.sw.err_unlocked') };
    if (!canUnlockNode(nodeId, unlocked)) {
      return { ok: false, reason: t('lm.sw.err_adj') };
    }
    if (this.state.metaPointsTotal < node.cost) {
      return { ok: false, reason: t('lm.sw.err_pts', { cost: node.cost }) };
    }
    this.state.metaPointsTotal -= node.cost;
    unlocked.push(nodeId);
    return { ok: true, nodeName: node.name };
  }

  public resetSkillWeb(): { ok: boolean; refunded: number; reason?: string } {
    const uc = this.getUserClub();
    const freeStyleOrigin = getOriginForStyle(uc?.style ?? 'tiki_taka');
    const freeFormOrigin = getOriginForFormation(uc?.formation ?? '4-3-3');
    const keepSet = new Set([freeStyleOrigin, freeFormOrigin]);
    const unlocked = this.getSkillWebUnlocked();
    const nodeMap = new Map(SKILL_WEB_NODES.map(n => [n.id, n]));
    let refunded = getSkillTotalInvestedPoints(unlocked, this.state.skillRanks);
    for (const id of unlocked) {
      if (keepSet.has(id)) continue;
      const n = nodeMap.get(id);
      if (n) refunded += n.cost;
    }
    if (refunded === 0 && unlocked.length <= 2) {
      return { ok: false, refunded: 0, reason: t('lm.sw.err_origin_only') };
    }
    this.state.metaPointsTotal += refunded;
    this.state.skillWebUnlocked = Array.from(keepSet);
    this.state.skillLoadoutIds = (this.state.skillLoadoutIds ?? []).filter(id => keepSet.has(id));
    this.state.skillRanks = {};
    this.state.skillMutations = {};
    return { ok: true, refunded };
  }

  public getUserPerkSynergyFlags(): PerkSkillSynergyFlags {
    const uc = this.getUserClub();
    const syn = computePerkSynergies(uc?.perks ?? []);
    return {
      attackTier: syn.counts.attack >= 2 ? 1 : 0,
      defenseTier: syn.counts.defense >= 2 ? 1 : 0,
      controlTier: syn.counts.control >= 2 ? 1 : 0,
    };
  }

  public getSkillRank(nodeId: string): number {
    if (!this.getSkillWebUnlocked().includes(nodeId)) return 0;
    return Math.max(1, Math.min(3, this.state.skillRanks?.[nodeId] ?? 1));
  }

  public getSkillMutation(nodeId: string): SkillBranchChoice {
    return this.state.skillMutations?.[nodeId] ?? 'A';
  }

  public getSkillProgressInfo(nodeId: string): {
    unlocked: boolean;
    baseRank: number;
    bonusRank: number;
    effectiveRank: number;
    maxBaseRank: number;
    nextUpgradeCost: number | null;
    mutationChoice: SkillBranchChoice;
    mutationUnlocked: boolean;
  } {
    const unlockedIds = this.getSkillWebUnlocked();
    const unlocked = unlockedIds.includes(nodeId);
    const node = SKILL_WEB_NODES.find(n => n.id === nodeId);
    if (!unlocked || !node?.activeSkill) {
      return {
        unlocked,
        baseRank: 0,
        bonusRank: 0,
        effectiveRank: 0,
        maxBaseRank: 3,
        nextUpgradeCost: null,
        mutationChoice: 'A',
        mutationUnlocked: false,
      };
    }
    const baseRank = this.getSkillRank(nodeId);
    const uc = this.getUserClub();
    const formation = uc?.formation ?? '4-3-3';
    const style = uc?.style ?? 'tiki_taka';
    const mastery = this.getTacticalMastery();
    const fmLv = getFormationMasteryInfo(formation, mastery.formations[formation] ?? 0).level;
    const stLv = getStyleMasteryInfo(style, mastery.styles[style] ?? 0).level;
    const bonusRank = computeSkillBonusRank(node, {
      formation,
      style,
      unlockedIds,
      formationMasteryLv: fmLv,
      styleMasteryLv: stLv,
      perkSynergies: this.getUserPerkSynergyFlags(),
    });
    const effectiveRank = Math.min(5, baseRank + bonusRank);
    const nextUpgradeCost = baseRank < 3 ? SKILL_RANK_UPGRADE_COSTS[(baseRank + 1) as 2 | 3] : null;
    return {
      unlocked: true,
      baseRank,
      bonusRank,
      effectiveRank,
      maxBaseRank: 3,
      nextUpgradeCost,
      mutationChoice: this.getSkillMutation(nodeId),
      mutationUnlocked: effectiveRank >= 2,
    };
  }

  public upgradeSkillRank(nodeId: string): { ok: boolean; newRank?: number; cost?: number; reason?: string } {
    if (!this.getSkillWebUnlocked().includes(nodeId)) {
      return { ok: false, reason: t('lm.sw.err_need_unlock') };
    }
    const node = SKILL_WEB_NODES.find(n => n.id === nodeId);
    if (!node?.activeSkill) return { ok: false, reason: t('lm.sw.err_active_only') };
    const curRank = this.getSkillRank(nodeId);
    if (curRank >= 3) {
      return { ok: false, reason: t('lm.sw.err_rank_max') };
    }
    const nextRank = (curRank + 1) as 2 | 3;
    const cost = SKILL_RANK_UPGRADE_COSTS[nextRank];
    if (this.state.metaPointsTotal < cost) {
      return { ok: false, reason: t('lm.sw.err_rank_pts', { rank: nextRank, cost }) };
    }
    this.state.metaPointsTotal -= cost;
    this.state.skillRanks ??= {};
    this.state.skillRanks[nodeId] = nextRank;
    if (nextRank >= 3) {
      tryUnlockAchievement(this.state, 'ach_skill_rank3');
    }
    if (nextRank >= 2) {
      this.state.skillMutations ??= {};
      if (!this.state.skillMutations[nodeId]) this.state.skillMutations[nodeId] = 'A';
    }
    return { ok: true, newRank: nextRank, cost };
  }

  public setSkillMutation(nodeId: string, choice: SkillBranchChoice): { ok: boolean; reason?: string } {
    const info = this.getSkillProgressInfo(nodeId);
    if (!info.unlocked) return { ok: false, reason: t('lm.sw.err_need_unlock') };
    const node = SKILL_WEB_NODES.find(n => n.id === nodeId);
    if (!node?.activeSkill?.mutations) return { ok: false, reason: t('lm.sw.err_no_mut') };
    if (!info.mutationUnlocked) return { ok: false, reason: t('lm.sw.err_mut_lv') };
    this.state.skillMutations ??= {};
    this.state.skillMutations[nodeId] = choice;
    tryUnlockAchievement(this.state, 'ach_skill_mutate');
    return { ok: true };
  }

  public getActiveLegendaryAspects(): ActiveLegendaryAspect[] {
    const uc = this.getUserClub();
    return getActiveLegendaryAspects(
      this.getSkillWebUnlocked(),
      uc?.formation ?? '4-3-3',
      uc?.style ?? 'tiki_taka'
    );
  }

  public getSkillLoadoutIds(): string[] {
    const unlockedActive = getUnlockedActiveSkillNodes(this.getSkillWebUnlocked());
    const validIds = new Set(unlockedActive.map(n => n.id));
    if (!this.state.skillLoadoutIds) {
      this.state.skillLoadoutIds = unlockedActive.slice(0, 4).map(n => n.id);
    } else {
      this.state.skillLoadoutIds = this.state.skillLoadoutIds.filter(id => validIds.has(id)).slice(0, 4);
      if (this.state.skillLoadoutIds.length === 0 && unlockedActive.length > 0) {
        this.state.skillLoadoutIds = unlockedActive.slice(0, 4).map(n => n.id);
      }
    }
    return this.state.skillLoadoutIds;
  }

  public toggleSkillLoadout(nodeId: string): { ok: boolean; equipped?: boolean; reason?: string } {
    const unlocked = this.getSkillWebUnlocked();
    if (!unlocked.includes(nodeId)) return { ok: false, reason: t('lm.sw.err_need_unlock') };
    const node = SKILL_WEB_NODES.find(n => n.id === nodeId);
    if (!node?.activeSkill) return { ok: false, reason: t('lm.sw.err_passive_node') };
    const ids = this.getSkillLoadoutIds();
    const idx = ids.indexOf(nodeId);
    if (idx >= 0) {
      ids.splice(idx, 1);
      return { ok: true, equipped: false };
    }
    if (ids.length >= 4) return { ok: false, reason: t('lm.sw.err_slot_full') };
    ids.push(nodeId);
    return { ok: true, equipped: true };
  }

  public getEquippedActiveSkills(): EquippedActiveSkill[] {
    const ids = this.getSkillLoadoutIds();
    const map = new Map(SKILL_WEB_NODES.map(n => [n.id, n]));
    const res: EquippedActiveSkill[] = [];
    for (const id of ids) {
      const node = map.get(id);
      if (!node) continue;
      const info = this.getSkillProgressInfo(id);
      const eq = toEquippedActiveSkill(node, {
        rank: info.baseRank,
        bonusRank: info.bonusRank,
        mutationChoice: info.mutationChoice,
      });
      if (eq) res.push(eq);
    }
    return res;
  }

  // ==================== V6 锁定式五层八卦星盘总控 API ====================

  public getV6Astrolabe(): V6AstrolabeState {
    const uc = this.getUserClub();
    this.state.v6Astrolabe = ensureV6AstrolabeState(
      this.state.v6Astrolabe,
      uc?.style ?? 'tiki_taka',
      uc?.formation ?? '4-3-3'
    );
    return this.state.v6Astrolabe;
  }

  public rotateV6Astrolabe(ring: 'outer' | 'inner', delta: number): { ok: boolean; reason?: string } {
    if (!Number.isFinite(delta)) return { ok: false };
    const step = Math.round(delta);
    const ast = this.getV6Astrolabe();
    if (ast.locked) return { ok: false, reason: t('lm.v6.err_locked') };
    if (ring === 'outer') ast.outerRingStep = ((ast.outerRingStep + step) % 6 + 6) % 6;
    else ast.innerRingStep = ((ast.innerRingStep + step) % 3 + 3) % 3;
    return { ok: true };
  }

  public lockV6Astrolabe(): { ok: boolean } {
    const ast = this.getV6Astrolabe();
    ast.locked = true;
    return { ok: true };
  }

  public respecV6Astrolabe(): { ok: boolean; refunded: number; costFunds: number; reason?: string } {
    const ast = this.getV6Astrolabe();
    const uc = this.getUserClub();
    const style = uc?.style ?? 'tiki_taka';
    const form = uc?.formation ?? '4-3-3';
    const refunded = calcRefundablePoints(ast, style, form);
    let costFunds = 0;
    if (!ast.freeRespecAvailable) {
      costFunds = 80;
      if (!this.spendClubFunds(costFunds)) {
        return { ok: false, refunded: 0, costFunds, reason: t('lm.v6.err_respec_funds', { cost: formatAmount(costFunds) }) };
      }
    }
    this.state.metaPointsTotal += refunded;
    const fresh = createDefaultAstrolabeState(style, form);
    fresh.fogCleared = ast.fogCleared;
    fresh.freeRespecAvailable = false;
    this.state.v6Astrolabe = fresh;
    return { ok: true, refunded, costFunds };
  }

  public clearV6AstrolabeFog(): void {
    this.getV6Astrolabe().fogCleared = true;
  }

  public selectV6Book(
    book: { kind: 'style'; style: TacticalStyle } | { kind: 'system'; system: '4-back' | '3-back' | '5-back' }
  ): void {
    const ast = this.getV6Astrolabe();
    if (book.kind === 'style') {
      const idx = OUTER_RING_STYLES.indexOf(book.style);
      if (idx >= 0) ast.outerRingStep = (6 - idx) % 6;
    } else {
      const idx = INNER_RING_SYSTEMS.indexOf(book.system);
      if (idx >= 0) ast.innerRingStep = (3 - idx) % 3;
    }
  }

  public unlockV6Passive(passiveId: string): { ok: boolean; reason?: string } {
    const ast = this.getV6Astrolabe();
    const p = V6_PASSIVE_MAP[passiveId];
    if (!p) return { ok: false, reason: t('lm.v6.err_no_passive') };
    if (ast.unlockedPassives.includes(passiveId)) return { ok: false, reason: t('lm.v6.err_lit') };
    const prereq = canUnlockV6Node(ast, 'passive', passiveId);
    if (!prereq.ok) return { ok: false, reason: prereq.reason };
    if (this.state.metaPointsTotal < p.unlockCost) return { ok: false, reason: t('lm.v6.err_pts', { cost: p.unlockCost }) };
    this.state.metaPointsTotal -= p.unlockCost;
    ast.locked = true;
    ast.unlockedPassives.push(passiveId);
    syncBookshelfMasteryUnlocks(ast);
    return { ok: true };
  }

  public unlockV6Directive(directiveId: string): { ok: boolean; reason?: string } {
    const ast = this.getV6Astrolabe();
    const d = V6_DIRECTIVE_MAP[directiveId];
    if (!d) return { ok: false, reason: t('lm.v6.err_no_dir') };
    if (ast.unlockedDirectives.includes(directiveId)) return { ok: false, reason: t('lm.v6.err_unlocked') };
    const prereq = canUnlockV6Node(ast, 'directive', directiveId);
    if (!prereq.ok) return { ok: false, reason: prereq.reason };
    if (this.state.metaPointsTotal < d.unlockCost) return { ok: false, reason: t('lm.v6.err_pts', { cost: d.unlockCost }) };
    this.state.metaPointsTotal -= d.unlockCost;
    ast.locked = true;
    ast.unlockedDirectives.push(directiveId);
    syncBookshelfMasteryUnlocks(ast);
    return { ok: true };
  }

  public unlockV6DirectiveSatellite(directiveId: string, sat: V6SatelliteKey): { ok: boolean; reason?: string } {
    const ast = this.getV6Astrolabe();
    const d = V6_DIRECTIVE_MAP[directiveId];
    if (!d) return { ok: false, reason: t('lm.v6.err_no_card') };
    if (!ast.unlockedDirectives.includes(directiveId)) return { ok: false, reason: t('lm.v6.err_need_card') };
    const cur = ast.directiveSatellites[directiveId] ?? [];
    if (cur.includes(sat)) return { ok: false, reason: t('lm.v6.err_sat_lit') };
    const cost = d.satellites[sat].cost;
    if (this.state.metaPointsTotal < cost) return { ok: false, reason: t('lm.v6.err_pts', { cost }) };
    this.state.metaPointsTotal -= cost;
    ast.locked = true;
    ast.directiveSatellites[directiveId] = [...cur, sat];
    return { ok: true };
  }

  public unlockV6Skill(skillId: string): { ok: boolean; reason?: string } {
    const ast = this.getV6Astrolabe();
    const sk = V6_ACTIVE_SKILL_MAP[skillId];
    if (!sk) return { ok: false, reason: t('lm.v6.err_no_skill') };
    if (ast.unlockedSkills.includes(skillId)) return { ok: false, reason: t('lm.v6.err_unlocked') };
    if (sk.source === 'mastery' || sk.source === 'core') {
      return { ok: false, reason: t('lm.v6.err_ult_only') };
    }
    const prereq = canUnlockV6Node(ast, 'skill', skillId);
    if (!prereq.ok) return { ok: false, reason: prereq.reason };
    if (this.state.metaPointsTotal < sk.unlockCost) return { ok: false, reason: t('lm.v6.err_pts', { cost: sk.unlockCost }) };
    this.state.metaPointsTotal -= sk.unlockCost;
    ast.locked = true;
    ast.unlockedSkills.push(skillId);
    ast.skillBranchChoice[skillId] = 'A';
    if (ast.equippedSkills.length < 4) ast.equippedSkills.push(skillId);
    syncBookshelfMasteryUnlocks(ast);
    return { ok: true };
  }

  public setV6SkillBranch(skillId: string, choice: SkillBranchChoice): { ok: boolean; reason?: string } {
    const ast = this.getV6Astrolabe();
    if (!ast.unlockedSkills.includes(skillId)) return { ok: false, reason: t('lm.v6.err_need_skill') };
    ast.skillBranchChoice[skillId] = choice;
    return { ok: true };
  }

  public unlockV6Fusion(fusionId: string): { ok: boolean; reason?: string } {
    const ast = this.getV6Astrolabe();
    const f = V6_FUSION_MAP[fusionId];
    if (!f) return { ok: false, reason: t('lm.v6.err_no_fusion') };
    if (ast.unlockedFusions.includes(fusionId)) return { ok: false, reason: t('lm.v6.err_lit') };
    const prereq = canUnlockV6Node(ast, 'fusion', fusionId);
    if (!prereq.ok) return { ok: false, reason: prereq.reason };
    if (this.state.metaPointsTotal < f.unlockCost) return { ok: false, reason: t('lm.v6.err_pts', { cost: f.unlockCost }) };
    this.state.metaPointsTotal -= f.unlockCost;
    ast.locked = true;
    ast.unlockedFusions.push(fusionId);
    ast.fusionBranchChoice[fusionId] = 'A';
    if (!ast.unlockedDirectives.includes(f.royalDirectiveId)) {
      ast.unlockedDirectives.push(f.royalDirectiveId);
    }
    return { ok: true };
  }

  public setV6FusionBranch(fusionId: string, choice: 'A' | 'B'): { ok: boolean; reason?: string } {
    const ast = this.getV6Astrolabe();
    if (!ast.unlockedFusions.includes(fusionId)) return { ok: false, reason: t('lm.v6.err_need_fusion') };
    ast.fusionBranchChoice[fusionId] = choice;
    return { ok: true };
  }

  public unlockV6MasterySeal(sealId: string): { ok: boolean; reason?: string } {
    const ast = this.getV6Astrolabe();
    const seal = V6_MASTERY_SEAL_MAP[sealId];
    if (!seal) return { ok: false, reason: t('lm.v6.err_no_seal') };
    if (ast.unlockedMasterySeals.includes(sealId)) return { ok: false, reason: t('lm.v6.err_lit') };
    const check = canUnlockMasterySeal(ast, seal.style);
    if (!check.ok) return check;
    if (this.state.metaPointsTotal < seal.unlockCost) return { ok: false, reason: t('lm.v6.err_pts', { cost: seal.unlockCost }) };
    this.state.metaPointsTotal -= seal.unlockCost;
    ast.locked = true;
    ast.unlockedMasterySeals.push(sealId);
    if (!ast.unlockedSkills.includes(seal.activeSkillId)) {
      ast.unlockedSkills.push(seal.activeSkillId);
      ast.skillBranchChoice[seal.activeSkillId] = 'A';
    }
    return { ok: true };
  }

  public unlockV6Core(): { ok: boolean; reason?: string } {
    const ast = this.getV6Astrolabe();
    if (ast.coreUnlocked) return { ok: false, reason: t('lm.v6.err_core_done') };
    const check = canUnlockCore(ast);
    if (!check.ok) return { ok: false, reason: check.reason };
    if (this.state.metaPointsTotal < 5) return { ok: false, reason: t('lm.v6.err_core_pts') };
    this.state.metaPointsTotal -= 5;
    ast.locked = true;
    ast.coreUnlocked = true;
    if (!ast.unlockedSkills.includes('sk_ult_core')) {
      ast.unlockedSkills.push('sk_ult_core');
      ast.skillBranchChoice['sk_ult_core'] = 'A';
    }
    return { ok: true };
  }

  public getV6SeasonRogue(): V6SeasonRogueState {
    if (!this.state.v6SeasonRogue) {
      this.state.v6SeasonRogue = createEmptySeasonRogueState();
    }
    const r = this.state.v6SeasonRogue;
    r.directiveEnchants = r.directiveEnchants ?? {};
    r.seasonRelics = Array.isArray(r.seasonRelics) ? r.seasonRelics : [];
    r.seasonRelicLevels = r.seasonRelicLevels ?? {};
    for (const rid of r.seasonRelics) {
      if (!r.seasonRelicLevels[rid]) r.seasonRelicLevels[rid] = 1;
    }
    r.overclockedDirectives = Array.isArray(r.overclockedDirectives) ? r.overclockedDirectives : [];
    r.overloadedSkills = Array.isArray(r.overloadedSkills) ? r.overloadedSkills : [];
    return r;
  }

  public toggleV6CheckpointCard(checkpoint: V6CheckpointKey, directiveId: string): { ok: boolean; equipped?: boolean; reason?: string } {
    const ast = this.getV6Astrolabe();
    if (!ast.unlockedDirectives.includes(directiveId)) return { ok: false, reason: t('lm.v6.err_unlock_dir_first') };
    const targetKey: V6CheckpointKey = ast.useUniversalPool ? 's1' : checkpoint;
    const list = ast.checkpointPools[targetKey];
    const idx = list.indexOf(directiveId);
    if (idx >= 0) {
      list.splice(idx, 1);
      if (ast.useUniversalPool) {
        ast.checkpointPools.s2 = [...list];
        ast.checkpointPools.s3 = [...list];
        ast.checkpointPools.s4 = [...list];
      }
      return { ok: true, equipped: false };
    }
    if (list.length >= 4) return { ok: false, reason: t('lm.v6.err_seg_full') };
    const alignedStyle = getAligned12OClock(ast).style;
    const allowance = getCrossStyleAllowance(ast);
    const def = V6_DIRECTIVE_MAP[directiveId];
    const isExclusive = !!(def && isDirectiveAllowedInExclusiveSlots(def, alignedStyle));
    const wildcardCount = list.filter(id => {
      const d = V6_DIRECTIVE_MAP[id];
      return !d || !isDirectiveAllowedInExclusiveSlots(d, alignedStyle);
    }).length;
    if (!isExclusive && wildcardCount >= allowance.maxWildcardDirectives) {
      return {
        ok: false,
        reason:
          allowance.maxWildcardDirectives === 0
            ? t('lm.v6.err_wild_dir_0', { style: STYLE_LABELS[alignedStyle].short })
            : t('lm.v6.err_wild_dir_n', { lv: allowance.level, label: allowance.label, max: allowance.maxWildcardDirectives, style: STYLE_LABELS[alignedStyle].short }),
      };
    }
    list.push(directiveId);
    list.sort((a, b) => {
      const da = V6_DIRECTIVE_MAP[a];
      const db = V6_DIRECTIVE_MAP[b];
      const ea = da && isDirectiveAllowedInExclusiveSlots(da, alignedStyle) ? 0 : 1;
      const eb = db && isDirectiveAllowedInExclusiveSlots(db, alignedStyle) ? 0 : 1;
      return ea - eb;
    });
    if (ast.useUniversalPool) {
      ast.checkpointPools.s2 = [...list];
      ast.checkpointPools.s3 = [...list];
      ast.checkpointPools.s4 = [...list];
    }
    return { ok: true, equipped: true };
  }

  public setV6UniversalPool(enabled: boolean): void {
    const ast = this.getV6Astrolabe();
    ast.useUniversalPool = enabled;
    if (enabled) {
      ast.checkpointPools.s2 = [...ast.checkpointPools.s1];
      ast.checkpointPools.s3 = [...ast.checkpointPools.s1];
      ast.checkpointPools.s4 = [...ast.checkpointPools.s1];
    }
  }

  /** 按当前俱乐部阵型与 12 点钟对齐流派一键智能推荐装配四赛段手牌与主动技（按宗师印跨流派配额约束） */
  public autoFillV6LoadoutForClub(): { filledDirectives: number; filledSkills: number } {
    const ast = this.getV6Astrolabe();
    const club = this.getUserClub();
    const rogue = this.getV6SeasonRogue();
    const alignedStyle = getAligned12OClock(ast).style;
    const allowance = getCrossStyleAllowance(ast);

    const scoreDir = (id: string, seg: V6CheckpointKey): number => {
      const def = V6_DIRECTIVE_MAP[id];
      if (!def) return -999;
      let sc = 0;
      if (def.formation === club.formation) sc += 50;
      if (def.style === alignedStyle) sc += 45;
      if (def.source === 'fusion') sc += 35;
      sc += (ast.directiveSatellites[id]?.length ?? 0) * 8;
      if (rogue.overclockedDirectives.includes(id)) sc += 20;
      if (rogue.directiveEnchants[id]) sc += 18;
      if (seg === 's1' && def.route === 'steady') sc += 10;
      if (seg === 's4' && (def.tpCost >= 2 || def.tendency === 'ATK')) sc += 12;
      return sc;
    };

    const pickFour = (seg: V6CheckpointKey): string[] => {
      const sorted = [...ast.unlockedDirectives].sort((a, b) => scoreDir(b, seg) - scoreDir(a, seg));
      const exclusivePool = sorted.filter(id => {
        const d = V6_DIRECTIVE_MAP[id];
        return !!(d && isDirectiveAllowedInExclusiveSlots(d, alignedStyle));
      });
      const wildcardPool = sorted.filter(id => !exclusivePool.includes(id));
      const minExDir = Math.max(0, 4 - allowance.maxWildcardDirectives);

      const chosenExclusive: string[] = [];
      if (minExDir > 0) {
        const steadyOne = exclusivePool.find(id => V6_DIRECTIVE_MAP[id]?.tpCost === 1);
        if (steadyOne) chosenExclusive.push(steadyOne);
        const atkOne = exclusivePool.find(id => !chosenExclusive.includes(id) && V6_DIRECTIVE_MAP[id]?.tendency === 'ATK');
        if (atkOne && chosenExclusive.length < minExDir) chosenExclusive.push(atkOne);
        const defOne = exclusivePool.find(id => !chosenExclusive.includes(id) && V6_DIRECTIVE_MAP[id]?.tendency === 'DEF');
        if (defOne && chosenExclusive.length < minExDir) chosenExclusive.push(defOne);
        for (const id of exclusivePool) {
          if (chosenExclusive.length >= minExDir) break;
          if (!chosenExclusive.includes(id)) chosenExclusive.push(id);
        }
      }
      const chosen = [...chosenExclusive];
      if (chosen.length < 4) {
        const remEx = exclusivePool.filter(id => !chosen.includes(id));
        const remAll = (allowance.maxWildcardDirectives > 0 ? [...remEx, ...wildcardPool] : remEx)
          .sort((a, b) => scoreDir(b, seg) - scoreDir(a, seg));
        let wildUsed = 0;
        for (const id of remAll) {
          if (chosen.length >= 4) break;
          const isWild = !exclusivePool.includes(id);
          if (isWild) {
            if (wildUsed >= allowance.maxWildcardDirectives) continue;
            wildUsed++;
          }
          chosen.push(id);
        }
      }
      return chosen.slice(0, 4);
    };

    if (ast.useUniversalPool) {
      const uni = pickFour('s1');
      ast.checkpointPools = { s1: [...uni], s2: [...uni], s3: [...uni], s4: [...uni] };
    } else {
      ast.checkpointPools = {
        s1: pickFour('s1'),
        s2: pickFour('s2'),
        s3: pickFour('s3'),
        s4: pickFour('s4'),
      };
    }

    const scoreS = (id: string) => {
      const sk = V6_ACTIVE_SKILL_MAP[id];
      return (sk?.source === 'core' ? 60 : sk?.source === 'mastery' ? 50 : sk?.formation === club.formation ? 45 : sk?.style === alignedStyle ? 40 : 10) +
        (rogue.overloadedSkills.includes(id) ? 20 : 0);
    };
    const sortedSkills = [...ast.unlockedSkills].sort((a, b) => scoreS(b) - scoreS(a));
    const exclusiveSkills = sortedSkills.filter(id => {
      const sk = V6_ACTIVE_SKILL_MAP[id];
      return !!(sk && isSkillAllowedInExclusiveSlots(sk, alignedStyle));
    });
    const wildcardSkills = sortedSkills.filter(id => !exclusiveSkills.includes(id));
    const minExSkills = Math.max(0, 4 - allowance.maxWildcardSkills);
    const chosenSkills = exclusiveSkills.slice(0, minExSkills);
    const remSkillPool = (allowance.maxWildcardSkills > 0
      ? [...exclusiveSkills.slice(minExSkills), ...wildcardSkills]
      : exclusiveSkills.slice(minExSkills)
    ).sort((a, b) => scoreS(b) - scoreS(a));
    let wildSkillsUsed = 0;
    for (const id of remSkillPool) {
      if (chosenSkills.length >= 4) break;
      const isWild = !exclusiveSkills.includes(id);
      if (isWild) {
        if (wildSkillsUsed >= allowance.maxWildcardSkills) continue;
        wildSkillsUsed++;
      }
      chosenSkills.push(id);
    }
    ast.equippedSkills = chosenSkills.slice(0, 4);

    return {
      filledDirectives: ast.checkpointPools.s1.length,
      filledSkills: ast.equippedSkills.length,
    };
  }

  public toggleV6EquippedSkill(skillId: string): { ok: boolean; equipped?: boolean; reason?: string } {
    const ast = this.getV6Astrolabe();
    if (!ast.unlockedSkills.includes(skillId)) return { ok: false, reason: t('lm.v6.err_unlock_sk_first') };
    const idx = ast.equippedSkills.indexOf(skillId);
    if (idx >= 0) {
      ast.equippedSkills.splice(idx, 1);
      return { ok: true, equipped: false };
    }
    if (ast.equippedSkills.length >= 4) return { ok: false, reason: t('lm.v6.err_sk_full') };
    const alignedStyle = getAligned12OClock(ast).style;
    const allowance = getCrossStyleAllowance(ast);
    const sk = V6_ACTIVE_SKILL_MAP[skillId];
    const isExclusive = !!(sk && isSkillAllowedInExclusiveSlots(sk, alignedStyle));
    const wildcardCount = ast.equippedSkills.filter(id => {
      const sdef = V6_ACTIVE_SKILL_MAP[id];
      return !sdef || !isSkillAllowedInExclusiveSlots(sdef, alignedStyle);
    }).length;
    if (!isExclusive && wildcardCount >= allowance.maxWildcardSkills) {
      return {
        ok: false,
        reason:
          allowance.maxWildcardSkills === 0
            ? t('lm.v6.err_wild_sk_0', { style: STYLE_LABELS[alignedStyle].short })
            : t('lm.v6.err_wild_sk_n', { lv: allowance.level, label: allowance.label, max: allowance.maxWildcardSkills, style: STYLE_LABELS[alignedStyle].short }),
      };
    }
    ast.equippedSkills.push(skillId);
    ast.equippedSkills.sort((a, b) => {
      const sa = V6_ACTIVE_SKILL_MAP[a];
      const sb = V6_ACTIVE_SKILL_MAP[b];
      const ea = sa && isSkillAllowedInExclusiveSlots(sa, alignedStyle) ? 0 : 1;
      const eb = sb && isSkillAllowedInExclusiveSlots(sb, alignedStyle) ? 0 : 1;
      return ea - eb;
    });
    return { ok: true, equipped: true };
  }

  public getV6CheckpointDirectives(checkpoint: V6CheckpointKey): V6CompiledDirectiveEntry[] {
    const ast = this.getV6Astrolabe();
    const rogue = this.getV6SeasonRogue();
    const club = this.getUserClub();
    let ids = ast.useUniversalPool ? ast.checkpointPools.s1 : ast.checkpointPools[checkpoint];
    if ((!ids || ids.length === 0) && ast.unlockedDirectives.length === 0) {
      ids = V6_DIRECTIVES
        .filter(d => d.source === 'style' && d.style === club.style && d.route === 'steady')
        .slice(0, 2)
        .map(d => d.id);
    }
    const out: V6CompiledDirectiveEntry[] = [];
    for (const id of (ids ?? []).slice(0, 4)) {
      const def = V6_DIRECTIVE_MAP[id];
      const effect = compileDirectiveToEffect(id, ast, club.style, club.formation, rogue);
      if (def && effect) {
        const isOverclocked = rogue.overclockedDirectives.includes(id);
        const tempEnch = rogue.tempDirectiveEnchants?.[id];
        const enchant = rogue.directiveEnchants[id] ?? (tempEnch && tempEnch.remainingRounds > 0 ? tempEnch.enchantId : undefined);
        const tempSatKeys = (rogue.tempDirectiveSatellites?.[id] ?? [])
          .filter(s => s.remainingRounds > 0)
          .map(s => s.key);
        const mergedSats = isOverclocked
          ? (['A', 'B', 'C'] as V6SatelliteKey[])
          : Array.from(new Set([...(ast.directiveSatellites[id] ?? []), ...tempSatKeys]));
        const isGreenSynergy = !!(
          (def.style && def.style === club.style) ||
          (def.formation && def.formation === club.formation)
        );
        let effectiveTpCost: number = def.tpCost;
        if (enchant === 'minus_cost') effectiveTpCost = Math.max(0, effectiveTpCost - 1);
        if (enchant === 'fergie_time' && checkpoint === 's4') effectiveTpCost = Math.max(0, effectiveTpCost - 1);
        out.push({
          def,
          effect,
          satellites: mergedSats,
          effectiveTpCost,
          enchant,
          isOverclocked,
          isGreenSynergy,
        });
      }
    }
    return out;
  }

  public getV6MatchRuntimeConfig(): {
    checkpointTpBase: number;
    maxCarryTp: number;
    maxPlaysPerSegment: number;
    hasEmergencyCall: boolean;
    totalFootballMaster: boolean;
    relics: V6RelicId[];
    relicLevels: Partial<Record<V6RelicId, V6RelicLevel>>;
  } {
    const ast = this.getV6Astrolabe();
    const rogue = this.getV6SeasonRogue();
    const club = this.getUserClub();
    const compiled = compileAstrolabeToMatchSetup(ast, club.formation, club.style, rogue);
    return {
      checkpointTpBase: compiled.checkpointTpBase,
      maxCarryTp: compiled.maxCarryTp,
      maxPlaysPerSegment: compiled.maxPlaysPerSegment,
      hasEmergencyCall: compiled.hasEmergencyCall,
      totalFootballMaster: compiled.v6TotalFootballMaster,
      relics: compiled.relics,
      relicLevels: compiled.relicLevels,
    };
  }

  public getChemistryLinks(): Record<string, ChemistryLink> {
    if (!this.state.chemistryLinks) {
      this.state.chemistryLinks = {};
    }
    return this.state.chemistryLinks;
  }

  public getPlayerFamiliarity(player: DraftPlayer, formation?: FormationName): number {
    const club = this.getUserClub();
    return getPlayerFormationFamiliarity(player, formation ?? club.formation, this.getSkillWebUnlocked());
  }

  public getTacticsChemistrySummary() {
    const club = this.getUserClub();
    const links = this.getChemistryLinks();
    const squadMap = new Map(club.squad.map(p => [p.id, p]));
    const specs = getFormationLinks(club, squadMap).map(sp => {
      const link = getOrCreateChemistryLink(links, sp.playerA, sp.playerB);
      return { ...sp, link };
    });
    const spineInfo = computeCentralSpineInfo(club, links);
    return { specs, spineInfo };
  }

  /**
   * 开启新赛季（支持保留常驻班底跳过重抽，或重新选秀开局）
   */
  public startNewSeason(
    clubOrOpts: string | NewSeasonOptions = 'club_star',
    formation: FormationName = '4-3-3',
    style: TacticalStyle = 'tiki_taka',
    carryOverSquad = false
  ): LeagueSaveState {
    if (
      carryOverSquad &&
      this.state?.phase === 'SEASON_END' &&
      this.state.lastSummary?.captainSuccessor?.pending &&
      this.state.lastSummary.captainSuccessor.candidateIds.length > 0
    ) {
      this.selectCaptainSuccessor(this.state.lastSummary.captainSuccessor.candidateIds[0]);
    }
    const baseClub = this.state ? this.getUserClub() : null;
    const rawOpts: NewSeasonOptions = typeof clubOrOpts === 'string'
      ? {
          clubId: clubOrOpts === 'club_star' && carryOverSquad && baseClub ? baseClub.id : clubOrOpts,
          customName: carryOverSquad && baseClub ? baseClub.name : undefined,
          primaryColor: carryOverSquad && baseClub ? baseClub.primaryColor : undefined,
          secondaryColor: carryOverSquad && baseClub ? baseClub.secondaryColor : undefined,
          awayPrimaryColor: carryOverSquad && baseClub ? baseClub.awayPrimaryColor : undefined,
          awaySecondaryColor: carryOverSquad && baseClub ? baseClub.awaySecondaryColor : undefined,
          visuals: carryOverSquad && baseClub?.visuals ? JSON.parse(JSON.stringify(baseClub.visuals)) : undefined,
          formation: carryOverSquad && baseClub ? baseClub.formation : formation,
          style: carryOverSquad && baseClub ? baseClub.style : style,
        }
      : { ...clubOrOpts };
    const opts: NewSeasonOptions = {
      ...rawOpts,
      regionId: rawOpts.regionId ?? (carryOverSquad ? this.state?.regionId : undefined) ?? 'CN',
    };
    const prevMeta = this.state?.metaPointsTotal ?? 4;
    const prevFunds = this.state?.clubFunds ?? 500;
    const prevBestTier = this.state?.bestTierReached ?? 7;
    const prevLevels = this.state?.metaLevels ? { ...this.state.metaLevels } : createDefaultMetaLevels();
    const prevHof = this.state?.hallOfFame ? JSON.parse(JSON.stringify(this.state.hallOfFame)) : createDefaultHallOfFame();
    const prevTut = this.state?.tutorialDone ? { ...this.state.tutorialDone } : {};
    const prevPrologue = this.state?.prologueCompleted;
    const prevSecretEnded = this.state?.secretRetiredEnding;
    const prevSeason = this.state?.seasonNumber ?? 0;
    const prevPersistent = carryOverSquad ? this.state?.persistentSquad : undefined;
    const prevElements = this.state?.elementInventory ? { ...this.state.elementInventory } : undefined;
    const prevDeck = this.state?.coachDeck ? JSON.parse(JSON.stringify(this.state.coachDeck)) : undefined;
    const prevLoadout = this.state?.coachLoadoutIds ? [...this.state.coachLoadoutIds] : undefined;
    const prevDeckPresets = this.state?.deckPresets ? JSON.parse(JSON.stringify(this.state.deckPresets)) : undefined;
    const prevActivePresetIdx = this.state?.activeDeckPresetIdx;
    const prevRecipes = this.state?.discoveredRecipes ? [...this.state.discoveredRecipes] : undefined;
    const prevRoster = this.state?.clubRoster ? JSON.parse(JSON.stringify(this.state.clubRoster)) : undefined;
    const prevRosterSel = this.state?.rosterSelectedIds ? [...this.state.rosterSelectedIds] : undefined;
    const prevRosterRefreshes = this.state?.rosterRefreshesRemaining;
    const prevSkillWeb = this.state?.skillWebUnlocked ? [...this.state.skillWebUnlocked] : undefined;
    const prevWorldChronicle = carryOverSquad && this.state?.worldChronicle
      ? JSON.parse(JSON.stringify(this.state.worldChronicle))
      : undefined;
    const prevSkillLoadout = this.state?.skillLoadoutIds ? [...this.state.skillLoadoutIds] : undefined;
    const prevSkillRanks = this.state?.skillRanks ? { ...this.state.skillRanks } : undefined;
    const prevSkillMutations = this.state?.skillMutations ? { ...this.state.skillMutations } : undefined;
    const prevV6Astrolabe = this.state?.v6Astrolabe ? JSON.parse(JSON.stringify(this.state.v6Astrolabe)) as V6AstrolabeState : undefined;
    const prevTier = carryOverSquad ? (this.state?.currentTier ?? 7) : 7;
    const prevPyramid = carryOverSquad && this.state?.leaguePyramid ? JSON.parse(JSON.stringify(this.state.leaguePyramid)) : undefined;
    const prevChronicles = carryOverSquad && this.state?.chronicles ? JSON.parse(JSON.stringify(this.state.chronicles)) : undefined;
    const prevIntel = carryOverSquad && this.state?.opponentIntel ? JSON.parse(JSON.stringify(this.state.opponentIntel)) : undefined;
    const prevChemLinks = carryOverSquad && this.state?.chemistryLinks ? JSON.parse(JSON.stringify(this.state.chemistryLinks)) : undefined;
    const prevStayedTier = carryOverSquad ? (this.state?.stayedTierCount ?? 0) : 0;
    const prevExPool = carryOverSquad && this.state?.exUserPlayersPool ? JSON.parse(JSON.stringify(this.state.exUserPlayersPool)) : undefined;
    const prevRivals = carryOverSquad && this.state?.rivalClubIds ? [...this.state.rivalClubIds] : undefined;
    const prevTacticalPresets = carryOverSquad && this.state?.tacticalPresets ? JSON.parse(JSON.stringify(this.state.tacticalPresets)) : undefined;
    const prevActiveTacticalPresetIdx = carryOverSquad ? this.state?.activeTacticalPresetIdx : undefined;
    const prevEventMemory = carryOverSquad && this.state?.eventMemory ? JSON.parse(JSON.stringify(this.state.eventMemory)) : undefined;
    const prevDelayedTags = carryOverSquad && this.state?.delayedRewardTags ? JSON.parse(JSON.stringify(this.state.delayedRewardTags)) : undefined;
    const prevExtraPicks = carryOverSquad ? (this.state?.postMatchExtraPicks ?? 0) : 0;

    this.state = this.createNewSeasonState(
      opts,
      carryOverSquad ? prevSeason + 1 : 1,
      prevMeta,
      prevLevels,
      prevHof,
      prevTut,
      prevPersistent,
      prevTier,
      prevPyramid,
      carryOverSquad ? prevFunds : 900 + (prevLevels.finance ?? 0) * 150,
      Math.min(prevBestTier, prevTier)
    );
    if (prevElements) this.state.elementInventory = prevElements;
    if (prevDeck) this.state.coachDeck = prevDeck;
    if (prevLoadout) this.state.coachLoadoutIds = prevLoadout;
    if (prevDeckPresets) this.state.deckPresets = prevDeckPresets;
    if (prevActivePresetIdx !== undefined) this.state.activeDeckPresetIdx = prevActivePresetIdx;
    if (prevRecipes) this.state.discoveredRecipes = prevRecipes;
    if (carryOverSquad && prevRoster) {
      const returnedLoanIds = new Set<string>();
      const keptRoster: DraftPlayer[] = [];
      for (const rawP of prevRoster as DraftPlayer[]) {
        if (rawP.isLoanedIn) {
          returnedLoanIds.add(rawP.id);
          const returnedCopy: DraftPlayer = JSON.parse(JSON.stringify(rawP));
          const destClubId = returnedCopy.loanFromClubId;
          delete returnedCopy.isLoanedIn;
          delete returnedCopy.loanFromClubId;
          delete returnedCopy.loanFromClubName;
          delete returnedCopy.loanBuyoutFee;
          delete returnedCopy.joinedSeason;
          returnedCopy.fitness = 100;
          returnedCopy.suspendedRounds = 0;
          returnedCopy.injuredRounds = 0;
          if (destClubId && this.state.leaguePyramid) {
            for (const tierKey of Object.keys(this.state.leaguePyramid)) {
              const entries = this.state.leaguePyramid[Number(tierKey)] ?? [];
              const targetClub = entries.find(c => c.id === destClubId);
              if (targetClub) {
                targetClub.squad = targetClub.squad ?? [];
                if (!targetClub.squad.some(x => x.id === returnedCopy.id)) {
                  targetClub.squad.push(returnedCopy);
                }
                break;
              }
            }
          }
          continue;
        }
        keptRoster.push({
          ...rawP,
          fitness: 100,
          suspendedRounds: 0,
          seasonYellowsSinceBan: 0,
          seasonGrowthXp: 0,
          seasonAttrGained: 0,
          tempTraits: [],
          tempAttrBuffs: [],
          seasonStats: {
            appearances: 0, goals: 0, assists: 0, cleanSheets: 0, yellowCards: 0, redCards: 0,
            tackles: 0, interceptions: 0, passes: 0, passesSuccess: 0, distanceM: 0, saves: 0,
            ratingSum: 0, ratingMatches: 0,
          },
        });
      }
      if (!keptRoster.some(p => p.role === 'GK')) {
        const fallbackGk = generateYouthProspect(this.getMetaLevels().academy ?? 0, this.state.currentTier ?? 7, this.getMetaLevels().scout ?? 0, 2);
        fallbackGk.role = 'GK';
        fallbackGk.isAcademy = true;
        keptRoster.push(fallbackGk);
      }
      this.state.clubRoster = keptRoster;
      if (returnedLoanIds.size > 0) {
        if (this.state.persistentSquad) {
          this.state.persistentSquad = this.state.persistentSquad.filter(p => !returnedLoanIds.has(p.id));
        }
        const ucNew = this.getUserClub();
        ucNew.squad = ucNew.squad.filter(p => !returnedLoanIds.has(p.id));
        if (ucNew.captainId && returnedLoanIds.has(ucNew.captainId)) ucNew.captainId = undefined;
        this.replaceUnavailableStarters(ucNew);
      }
      if (prevRosterSel) {
        this.state.rosterSelectedIds = prevRosterSel.filter(id => !returnedLoanIds.has(id));
      }
    } else if (carryOverSquad && prevRosterSel) {
      this.state.rosterSelectedIds = prevRosterSel;
    }
    if (prevRosterRefreshes !== undefined) this.state.rosterRefreshesRemaining = prevRosterRefreshes;
    if (prevChronicles) this.state.chronicles = prevChronicles;
    if (carryOverSquad && prevWorldChronicle) this.state.worldChronicle = prevWorldChronicle;
    if (prevIntel) {
      const decayed: Record<string, OpponentIntelRecord> = {};
      for (const [cid, rec] of Object.entries(prevIntel as Record<string, OpponentIntelRecord>)) {
        decayed[cid] = { ...rec, familiarity: Math.max(0, (rec.familiarity ?? 0) - 20) };
      }
      this.state.opponentIntel = decayed;
    }
    this.state.activeScoutMissions = [];
    this.state.lastScoutMissionNotice = null;
    if (prevExPool) this.state.exUserPlayersPool = prevExPool;
    if (prevRivals) this.state.rivalClubIds = prevRivals;
    if (prevChemLinks) this.state.chemistryLinks = prevChemLinks;
    if (prevTacticalPresets) this.state.tacticalPresets = prevTacticalPresets;
    if (prevActiveTacticalPresetIdx !== undefined) this.state.activeTacticalPresetIdx = prevActiveTacticalPresetIdx;
    if (prevEventMemory) this.state.eventMemory = prevEventMemory;
    if (prevDelayedTags) this.state.delayedRewardTags = prevDelayedTags;
    if (prevExtraPicks > 0) this.state.postMatchExtraPicks = prevExtraPicks;
    if (prevPrologue) this.state.prologueCompleted = true;
    if (prevSecretEnded) this.state.secretRetiredEnding = true;
    this.state.stayedTierCount = prevStayedTier;
    this.state.chronicleSeasonAdvancedIds = [];
    this.state.chronicleExtraUnlockedThisSeason = false;
    ensureChronicles(this.state);
    if ((this.state.currentTier ?? 7) === 1) {
      tryUnlockAchievement(this.state, 'ach_top_tier');
    }
    ensureWorldPyramidIntegrity(this.state);
    if (this.state.phase === 'REGULAR_SEASON') {
      const ucNow = this.getUserClub();
      this.markPreSeasonRetiringNotices(ucNow);
      this.state.interMatchPrep = createInterMatchPrep(this.state, ucNow);
      const startChr = triggerSeasonStartChronicle(this.state, ucNow);
      if (startChr) this.state.pendingStoryEvent = startChr;
      if ((this.state.currentTier ?? 7) === 1 && !this.state.storyLog?.includes('t1_reunion_chen')) {
        const dawnClub = this.state.clubs.find(c => c.id === DAWN_CLUB_ID && !c.isUser);
        const xiaoyu = dawnClub?.squad.find(p => p.id === CHEN_XIAOYU_ID);
        if (dawnClub && xiaoyu) {
          this.state.storyLog = [...(this.state.storyLog ?? []), 't1_reunion_chen'];
          this.state.pendingStoryEvent = {
            id: `t1_reunion_${this.state.seasonNumber}`,
            kind: 'briefing',
            round: 1,
            badge: t('lm.reunion.badge'),
            title: t('lm.reunion.title'),
            body: t('lm.reunion.body', { club: getClubDisplayName(dawnClub), num: xiaoyu.shirtNumber, ca: xiaoyu.ca }),
            artId: 'portrait_xiaoyu',
            options: [
              { id: 'reunion_ack', label: t('lm.reunion.opt_lbl'), effectDesc: t('lm.reunion.opt_desc'), effect: { composureBonus: 1 } },
            ],
          };
        }
      }
    } else {
      this.markPreSeasonRetiringNotices(this.getUserClub());
    }
    if (prevSkillWeb && prevSkillWeb.length > 0) {
      const seasonStyleOrigin = getOriginForStyle(opts.style ?? 'tiki_taka');
      const seasonFormOrigin = getOriginForFormation(opts.formation ?? '4-3-3');
      this.state.skillWebUnlocked = Array.from(new Set([...prevSkillWeb, seasonStyleOrigin, seasonFormOrigin]));
      if (prevSkillLoadout) {
        const unlockedSet = new Set(this.state.skillWebUnlocked);
        this.state.skillLoadoutIds = prevSkillLoadout.filter(id => unlockedSet.has(id)).slice(0, 4);
      }
      if (prevSkillRanks) this.state.skillRanks = prevSkillRanks;
      if (prevSkillMutations) this.state.skillMutations = prevSkillMutations;
    }
    if (prevV6Astrolabe && (carryOverSquad || prevMeta > 0 || prevV6Astrolabe.locked)) {
      prevV6Astrolabe.freeRespecAvailable = true;
      this.state.v6Astrolabe = ensureV6AstrolabeState(prevV6Astrolabe, opts.style ?? 'tiki_taka', opts.formation ?? '4-3-3');
    } else {
      this.state.v6Astrolabe = createDefaultAstrolabeState(opts.style ?? 'tiki_taka', opts.formation ?? '4-3-3');
    }
    this.state.v6SeasonRogue = createEmptySeasonRogueState();
    return this.state;
  }

  private createNewSeasonState(
    opts: NewSeasonOptions = {},
    seasonNumber = 1,
    metaPointsTotal = 4,
    metaLevels: MetaLevels = createDefaultMetaLevels(),
    hallOfFame: HallOfFameData = createDefaultHallOfFame(),
    tutorialDone: TutorialProgress = {},
    carryOverPersistent?: DraftPlayer[],
    currentTier = 7,
    existingPyramid?: Record<number, ClubDirectoryEntry[]>,
    clubFunds = 900 + (metaLevels.finance ?? 0) * 150,
    bestTierReached = currentTier
  ): LeagueSaveState {
    const regionId = opts.regionId || 'CN';
    setActiveGenerationRegion(regionId);
    const userClubTemplateId = opts.clubId ?? 'club_star';
    const formation = opts.formation ?? '4-3-3';
    const style = opts.style ?? 'tiki_taka';
    const hasCarryOver = !!(carryOverPersistent && carryOverPersistent.length >= 16);
    const carriedSquad: DraftPlayer[] = hasCarryOver
      ? carryOverPersistent!.map(p => ({
          ...JSON.parse(JSON.stringify(p)),
          fitness: 100,
          suspendedRounds: 0,
          seasonYellowsSinceBan: 0,
          seasonGrowthXp: 0,
          seasonAttrGained: 0,
          seasonStats: {
            appearances: 0, goals: 0, assists: 0, cleanSheets: 0, yellowCards: 0, redCards: 0,
            tackles: 0, interceptions: 0, passes: 0, passesSuccess: 0, distanceM: 0, saves: 0,
          },
        }))
      : generateInitialSkeleton8(currentTier);

    const baseTpl = FICTIONAL_CLUBS.find(c => c.id === userClubTemplateId) ?? FICTIONAL_CLUBS[0];
    const userTpl = {
      ...baseTpl,
      name: opts.customName || baseTpl.name,
      shortName: opts.customName ? opts.customName.slice(0, 2) : baseTpl.shortName,
      primaryColor: opts.primaryColor || baseTpl.primaryColor,
      secondaryColor: opts.secondaryColor || baseTpl.secondaryColor,
      awayPrimaryColor: opts.awayPrimaryColor || baseTpl.awayPrimaryColor || '#F8FAFC',
      awaySecondaryColor: opts.awaySecondaryColor || baseTpl.awaySecondaryColor || (opts.primaryColor || baseTpl.primaryColor),
      visuals: opts.visuals ? JSON.parse(JSON.stringify(opts.visuals)) : undefined,
    };
    const pyramid = existingPyramid ?? generateTierPyramid(userClubTemplateId, userTpl, regionId);
    const tierEntries = pyramid[currentTier] ?? pyramid[7];
    const curTierBaseCA = getLeagueTierInfo(currentTier).baseCA;
    const totalEntries = Math.max(1, tierEntries.length - 1);

    const clubs: LeagueClub[] = tierEntries.map((entry, idx) => {
      const isUser = entry.id === userClubTemplateId;
      const aiForm = entry.formation ?? AI_FORMATIONS[(idx + seasonNumber) % AI_FORMATIONS.length];
      const aiStyle = entry.style ?? AI_STYLES[(idx + seasonNumber) % AI_STYLES.length];
      const ratio = idx / totalEntries;
      const [minCA, maxCA] =
        ratio <= 0.22
          ? [curTierBaseCA + (currentTier === 1 ? 3 : 2), curTierBaseCA + (currentTier === 1 ? 6 : currentTier === 2 ? 5 : 4)]
          : ratio <= 0.67
          ? [curTierBaseCA - 1, curTierBaseCA + 2]
          : ratio <= 0.85
          ? [curTierBaseCA - 3, curTierBaseCA - 1]
          : [curTierBaseCA - 5, curTierBaseCA - 3];
      const clampedAiBase = Math.max(minCA, Math.min(maxCA, entry.baseStrength));
      if (!isUser) entry.baseStrength = clampedAiBase;
      let aiSquad: DraftPlayer[];
      if (isUser) {
        aiSquad = carriedSquad;
      } else if (entry.squad && entry.squad.length >= 14) {
        aiSquad = (JSON.parse(JSON.stringify(entry.squad)) as DraftPlayer[]).map(p => ({
          ...p,
          goldTraits: p.goldTraits ?? [],
          silverTraits: p.silverTraits ?? [],
          traits: p.traits ?? [...(p.goldTraits ?? []), ...(p.silverTraits ?? [])],
          secondaryRoles: p.secondaryRoles ?? [],
          fitness: 100,
          suspendedRounds: 0,
          seasonYellowsSinceBan: 0,
          seasonStats: {
            appearances: 0, goals: 0, assists: 0, cleanSheets: 0, yellowCards: 0, redCards: 0, ratingSum: 0, ratingMatches: 0,
          },
        }));
      } else {
        aiSquad = generateAIDraftSquad(Math.max(32, Math.min(93, clampedAiBase)), 18);
        entry.squad = JSON.parse(JSON.stringify(aiSquad));
      }
      const avgAge = aiSquad.length > 0 ? aiSquad.reduce((s, p) => s + p.age, 0) / aiSquad.length : 25;
      const ecoTag = isUser ? undefined : (entry.ecoTag ?? (
        avgAge <= 23.2 ? t('lm.eco.youth') :
        avgAge >= 27.0 ? t('lm.eco.veteran') :
        aiStyle === 'gegenpress' ? t('lm.eco.press') :
        aiStyle === 'tiki_taka' ? t('lm.eco.tiki') :
        aiStyle === 'counter' || aiStyle === 'park_bus' ? t('lm.eco.counter') : t('lm.eco.balanced')
      ));
      const name = isUser && opts.customName ? opts.customName : entry.name;
      return {
        id: entry.id,
        name,
        nameEn: isUser && opts.customName ? undefined : entry.nameEn,
        shortName: isUser && opts.customName ? opts.customName.slice(0, 2) : entry.shortName,
        shortNameEn: isUser && opts.customName ? undefined : entry.shortNameEn,
        primaryColor: isUser && opts.primaryColor ? opts.primaryColor : entry.primaryColor,
        secondaryColor: isUser && opts.secondaryColor ? opts.secondaryColor : entry.secondaryColor,
        awayPrimaryColor: isUser && opts.awayPrimaryColor ? opts.awayPrimaryColor : (entry.awayPrimaryColor ?? '#F8FAFC'),
        awaySecondaryColor: isUser && opts.awaySecondaryColor ? opts.awaySecondaryColor : (entry.awaySecondaryColor ?? entry.primaryColor),
        visuals: isUser && opts.visuals ? JSON.parse(JSON.stringify(opts.visuals)) : (entry.visuals ? JSON.parse(JSON.stringify(entry.visuals)) : undefined),
        isUser,
        formation: isUser ? formation : aiForm,
        style: isUser ? style : aiStyle,
        ecoTag,
        squad: aiSquad,
        starterIds: isUser ? (hasCarryOver ? autoSelectStarters(carriedSquad, formation) : []) : autoSelectStarters(aiSquad, aiForm),
        perks: [],
      };
    });

    const fixtures = generateRoundRobinFixtures(clubs.map(c => c.id), true);
    const storyline = rollSeasonStoryline(userClubTemplateId, { seasonNumber, clubs, squad: carriedSquad });
    const seasonStoryState = createInitialSeasonStoryState(storyline, carriedSquad);
    const userClubName = clubs.find(c => c.isUser)?.name ?? t('lm.club.default_name');
    const corePackDraft: CorePackDraftState | null = hasCarryOver
      ? null
      : {
          step: 0,
          lines: ['DEF', 'MID', 'ATT'],
          currentChoices: generateCorePackChoices('DEF', currentTier),
          pickedCores: [],
        };
    return {
      seasonNumber,
      phase: hasCarryOver ? 'SUMMER_WINDOW' : 'INIT_DRAFT',
      currentRound: 1,
      userClubId: userClubTemplateId,
      clubs,
      fixtures,
      draft: createInitialDraftState(metaLevels, currentTier),
      corePackDraft,
      reDraft: null,
      metaPointsTotal,
      clubFunds,
      bestTierReached,
      metaLevels,
      seasonPrivateTrainedIds: [],
      storyline,
      seasonStoryState,
      pendingStoryEvent: null,
      storyLog: [],
      elementInventory: createInitialElements(),
      coachDeck: createStarterCoachDeck(style),
      persistentSquad: hasCarryOver ? carriedSquad : undefined,
      clubRoster: JSON.parse(JSON.stringify(carriedSquad)),
      skillWebUnlocked: [getOriginForStyle(style), getOriginForFormation(formation)],
      v6Astrolabe: createDefaultAstrolabeState(style, formation),
      seasonRewardDrafts: undefined,
      seasonTrainedIds: [],
      discoveredRecipes: [],
      hallOfFame,
      tutorialDone,
      seasonMemories: [],
      lastSummary: null,
      currentTier,
      leaguePyramid: pyramid,
      regionId,
    };
  }

  // ==================== 教练场外指挥卡牌与元素合成 ====================

  public getElementInventory(): Record<ElementId, number> {
    if (!this.state.elementInventory) {
      this.state.elementInventory = createInitialElements();
    }
    return this.state.elementInventory;
  }

  public getCoachDeck(): CommandCard[] {
    if (!this.state.coachDeck || this.state.coachDeck.length === 0) {
      const style = this.state.clubs?.find(c => c.id === this.state.userClubId)?.style ?? 'tiki_taka';
      this.state.coachDeck = createStarterCoachDeck(style);
    }
    return this.state.coachDeck;
  }

  // ==================== V5 卡组预设（3~4套 × 8~12张）、耐久损耗、残血回收与商店 ====================

  public getDeckPresets(): DeckPreset[] {
    const deck = this.getCoachDeck();
    const validIds = new Set(deck.filter(c => !c.isBase && c.id !== 'card_captain_roar').map(c => c.id));
    if (!this.state.deckPresets || this.state.deckPresets.length === 0) {
      const initIds = Array.from(validIds).slice(0, 6);
      this.state.deckPresets = [
        { id: 'preset_1', name: t('lm.deck.preset_1'), cardIds: [...initIds] },
        { id: 'preset_2', name: t('lm.deck.preset_2'), cardIds: [...initIds] },
        { id: 'preset_3', name: t('lm.deck.preset_3'), cardIds: [...initIds] },
      ];
      this.state.activeDeckPresetIdx = 0;
    }
    for (const pr of this.state.deckPresets) {
      pr.cardIds = pr.cardIds.filter(id => validIds.has(id)).slice(0, 8);
    }
    const mainPreset = this.state.deckPresets[0];
    if (mainPreset && mainPreset.cardIds.length < 6) {
      const userStyle = this.getUserClub().style;
      const sortedIds = [...deck]
        .filter(c => validIds.has(c.id))
        .sort((a, b) => ((b.styleTag === userStyle ? 1 : 0) - (a.styleTag === userStyle ? 1 : 0)) || ((b.tier ?? 1) - (a.tier ?? 1)))
        .map(c => c.id);
      for (const id of sortedIds) {
        if (mainPreset.cardIds.length >= 6) break;
        if (!mainPreset.cardIds.includes(id)) mainPreset.cardIds.push(id);
      }
    }
    return this.state.deckPresets;
  }

  public getActiveDeckPresetIdx(): number {
    const presets = this.getDeckPresets();
    const idx = this.state.activeDeckPresetIdx ?? 0;
    if (idx < 0 || idx >= presets.length) {
      this.state.activeDeckPresetIdx = 0;
      return 0;
    }
    return idx;
  }

  public setActiveDeckPreset(idx: number): { ok: boolean; reason?: string } {
    const presets = this.getDeckPresets();
    if (idx < 0 || idx >= presets.length) return { ok: false, reason: t('lm.deck.err_idx') };
    this.state.activeDeckPresetIdx = idx;
    return { ok: true };
  }

  public renameDeckPreset(idx: number, name: string): { ok: boolean } {
    const presets = this.getDeckPresets();
    if (idx < 0 || idx >= presets.length || !name.trim()) return { ok: false };
    presets[idx].name = name.trim().slice(0, 12);
    return { ok: true };
  }

  public addDeckPreset(name?: string): { ok: boolean; preset?: DeckPreset; reason?: string } {
    const presets = this.getDeckPresets();
    if (presets.length >= 4) return { ok: false, reason: t('lm.deck.err_max_presets') };
    const next: DeckPreset = {
      id: `preset_${presets.length + 1}`,
      name: name?.trim().slice(0, 12) || t('lm.deck.preset_n', { n: presets.length + 1 }),
      cardIds: [...(presets[0]?.cardIds ?? [])],
    };
    presets.push(next);
    return { ok: true, preset: next };
  }

  public toggleCardInPreset(presetIdx: number, cardId: string): { ok: boolean; equipped?: boolean; reason?: string } {
    const presets = this.getDeckPresets();
    const pr = presets[presetIdx];
    if (!pr) return { ok: false, reason: t('lm.deck.err_no_preset') };
    const card = this.getCoachDeck().find(c => c.id === cardId);
    if (!card) return { ok: false, reason: t('lm.deck.err_not_in_bag') };
    if (card.isBase || card.id === 'card_captain_roar') {
      return { ok: false, reason: t('lm.deck.err_base_auto') };
    }
    const idx = pr.cardIds.indexOf(cardId);
    if (idx >= 0) {
      pr.cardIds.splice(idx, 1);
      return { ok: true, equipped: false };
    }
    if (pr.cardIds.length >= 8) return { ok: false, reason: t('lm.deck.err_free_full') };
    pr.cardIds.push(cardId);
    return { ok: true, equipped: true };
  }

  public isOnboardingDeckFull(): boolean {
    return (
      !!this.state.onboardingDeckFull ||
      (this.state.currentTier ?? 7) < 7 ||
      this.state.seasonNumber > 1 ||
      this.state.currentRound >= 4
    );
  }

  public skipOnboardingDeck(): void {
    this.state.onboardingDeckFull = true;
    this.autoFillDeckPreset();
  }

  public getActiveMatchDeck(): CommandCard[] {
    const club = this.getUserClub();
    const baseCards = getStyleBaseCards(club?.style ?? 'tiki_taka');
    const deck = this.getCoachDeck();
    const presets = this.getDeckPresets();
    const activePreset = presets[this.getActiveDeckPresetIdx()] ?? presets[0];

    if (!this.isOnboardingDeckFull()) {
      const r = Math.max(1, this.state.currentRound);
      const opener = baseCards[0];
      const support = baseCards[2] ?? baseCards[1];
      const unlockedCons = (activePreset?.cardIds ?? [])
        .map(id => deck.find(c => c.id === id))
        .filter((c): c is CommandCard => !!c)
        .slice(0, Math.max(0, r - 1));
      const baseSubset = [opener, support].filter((c): c is CommandCard => !!c);
      const combined = [...baseSubset, ...unlockedCons];
      const order = activePreset?.orderedKeys;
      if (order && order.length > 0) {
        const rankMap = new Map<string, number>();
        order.forEach((k, idx) => rankMap.set(k, idx));
        combined.sort((a, b) => (rankMap.get(a.id) ?? 999) - (rankMap.get(b.id) ?? 999));
      }
      return combined;
    }

    const freeIds = [...(activePreset?.cardIds ?? [])];
    if (freeIds.length < 4) {
      for (const c of deck) {
        if (freeIds.length >= 4) break;
        if (!c.isBase && c.id !== 'card_captain_roar' && !freeIds.includes(c.id)) {
          freeIds.push(c.id);
        }
      }
    }
    const freeCards = freeIds
      .map(id => deck.find(c => c.id === id))
      .filter((c): c is CommandCard => !!c)
      .slice(0, 8);
    const captainRoar = deck.find(c => c.id === 'card_captain_roar');
    const combined = captainRoar ? [...baseCards, captainRoar, ...freeCards] : [...baseCards, ...freeCards];
    const order = activePreset?.orderedKeys;
    if (order && order.length > 0) {
      const rankMap = new Map<string, number>();
      order.forEach((k, idx) => rankMap.set(k, idx));
      combined.sort((a, b) => (rankMap.get(a.id) ?? 999) - (rankMap.get(b.id) ?? 999));
    }
    return combined;
  }

  public moveDeckCard(presetIdx: number, fromIdx: number, toIdx: number): boolean {
    const presets = this.getDeckPresets();
    const pr = presets[presetIdx];
    if (!pr) return false;
    const prevIdx = this.getActiveDeckPresetIdx();
    this.state.activeDeckPresetIdx = presetIdx;
    const ordered = this.getActiveMatchDeck().map(c => c.id);
    this.state.activeDeckPresetIdx = prevIdx;
    if (fromIdx < 0 || fromIdx >= ordered.length || toIdx < 0 || toIdx >= ordered.length || fromIdx === toIdx) {
      return false;
    }
    const [moved] = ordered.splice(fromIdx, 1);
    ordered.splice(toIdx, 0, moved);
    pr.orderedKeys = ordered;
    return true;
  }

  public consumePlayedCardUses(playedCardIds: string[]): { depletedNames: string[]; remainingCount: number } {
    const deck = this.getCoachDeck();
    const depletedNames: string[] = [];
    const removedIds = new Set<string>();
    const counts = new Map<string, number>();
    for (const id of playedCardIds) counts.set(id, (counts.get(id) ?? 0) + 1);

    for (const c of deck) {
      const usedTimes = counts.get(c.id) ?? 0;
      if (usedTimes <= 0) continue;
      if (c.isBase || c.id === 'card_captain_roar' || (c.tier ?? 1) === 0) continue;
      const cur = c.remainingUses ?? c.maxUses ?? 1;
      const next = Math.max(0, cur - usedTimes);
      c.remainingUses = next;
      if (next <= 0) {
        removedIds.add(c.id);
        depletedNames.push(c.name);
      }
    }

    if (removedIds.size > 0) {
      this.state.coachDeck = deck.filter(c => !removedIds.has(c.id));
      for (const pr of this.getDeckPresets()) {
        pr.cardIds = pr.cardIds.filter(id => !removedIds.has(id));
      }
      if (this.state.coachLoadoutIds) {
        this.state.coachLoadoutIds = this.state.coachLoadoutIds.filter(id => !removedIds.has(id));
      }
    }
    return { depletedNames, remainingCount: this.state.coachDeck?.length ?? 0 };
  }

  public recycleDamagedCard(cardId: string): { ok: boolean; fundsGained?: number; cardName?: string; reason?: string } {
    const deck = this.getCoachDeck();
    const idx = deck.findIndex(c => c.id === cardId);
    if (idx < 0) return { ok: false, reason: t('lm.deck.err_no_card') };
    const card = deck[idx];
    if (card.isBase || card.id === 'card_captain_roar') {
      return { ok: false, reason: t('lm.deck.err_base_no_recycle') };
    }
    const rem = card.remainingUses ?? card.maxUses ?? 1;
    if (rem > 1) {
      return { ok: false, reason: t('lm.deck.err_only_last_use') };
    }
    deck.splice(idx, 1);
    for (const pr of this.getDeckPresets()) {
      pr.cardIds = pr.cardIds.filter(id => id !== cardId);
    }
    if (this.state.coachLoadoutIds) {
      this.state.coachLoadoutIds = this.state.coachLoadoutIds.filter(id => id !== cardId);
    }
    const fundsGained = 20;
    this.addClubFunds(fundsGained);
    return { ok: true, fundsGained, cardName: card.name };
  }

  public autoFillDeckPreset(presetIdx?: number): { ok: boolean; added: number; total: number } {
    const presets = this.getDeckPresets();
    const idx = presetIdx ?? this.getActiveDeckPresetIdx();
    const pr = presets[idx];
    if (!pr) return { ok: false, added: 0, total: 0 };
    const deck = this.getCoachDeck();
    const userStyle = this.getUserClub().style;
    const candidates = deck
      .filter(c => !c.isBase && c.id !== 'card_captain_roar' && !pr.cardIds.includes(c.id))
      .sort((a, b) => {
        const aScore = (a.tier ?? 1) * 10 + (a.styleTag === userStyle ? 8 : 0) + (a.isChemical ? 12 : 0) + (a.affix?.kind === 'positive' || a.affix?.kind === 'easter_egg' ? 5 : 0) + (a.remainingUses ?? 1);
        const bScore = (b.tier ?? 1) * 10 + (b.styleTag === userStyle ? 8 : 0) + (b.isChemical ? 12 : 0) + (b.affix?.kind === 'positive' || b.affix?.kind === 'easter_egg' ? 5 : 0) + (b.remainingUses ?? 1);
        return bScore - aScore;
      });
    let added = 0;
    for (const c of candidates) {
      if (pr.cardIds.length >= 8) break;
      pr.cardIds.push(c.id);
      added++;
    }
    return { ok: true, added, total: pr.cardIds.length };
  }

  public tidyAndAutoFillDeck(presetIdx?: number): { recycledCount: number; fundsGained: number; addedCount: number; totalDeckSize: number } {
    const deck = this.getCoachDeck();
    const toRecycle = deck.filter(c => !c.isBase && c.id !== 'card_captain_roar' && (c.tier ?? 1) <= 2 && (c.remainingUses ?? c.maxUses ?? 1) === 1);
    let recycledCount = 0;
    let fundsGained = 0;
    for (const c of toRecycle) {
      const res = this.recycleDamagedCard(c.id);
      if (res.ok) {
        recycledCount++;
        fundsGained += res.fundsGained ?? 20;
      }
    }
    const fill = this.autoFillDeckPreset(presetIdx);
    return {
      recycledCount,
      fundsGained,
      addedCount: fill.added,
      totalDeckSize: fill.total,
    };
  }

  public previewV5Reactor(cardIds: string[]): ReactorPreview {
    const deck = this.getCoachDeck();
    const cards = cardIds.map(id => deck.find(c => c.id === id)).filter((c): c is CommandCard => !!c);
    if (cards.length !== cardIds.length) {
      return { valid: false, reason: t('lm.deck.err_missing_some'), odds: { purePct: 100, positivePct: 0, negativePct: 0, easterEggPct: 0 }, genes: [] };
    }
    return previewReactor(cards);
  }

  public isReactorUnlocked(): boolean {
    return (this.state.currentTier ?? 7) <= 6;
  }

  public craftV5ReactorCards(
    cardIds: string[],
    preferredSameGeneCatalogId?: string
  ): { ok: boolean; card?: CommandCard; affix?: CommandCard['affix']; reason?: string } {
    if (!this.isReactorUnlocked()) {
      return { ok: false, reason: t('lm.deck.err_reactor_lock') };
    }
    const deck = this.getCoachDeck();
    const cards = cardIds.map(id => deck.find(c => c.id === id)).filter((c): c is CommandCard => !!c);
    if (cards.length !== cardIds.length) return { ok: false, reason: t('lm.deck.err_missing_mat') };
    const res = craftFromReactor(cards, preferredSameGeneCatalogId);
    if (!res.ok || !res.card) return { ok: false, reason: res.reason };

    const removeSet = new Set(cardIds);
    this.state.coachDeck = deck.filter(c => !removeSet.has(c.id));
    this.state.coachDeck.push(res.card);
    for (const pr of this.getDeckPresets()) {
      pr.cardIds = pr.cardIds.filter(id => !removeSet.has(id));
    }
    const activePr = this.getDeckPresets()[this.getActiveDeckPresetIdx()];
    if (activePr && activePr.cardIds.length < 8) {
      activePr.cardIds.push(res.card.id);
    }
    this.state.discoveredRecipes = this.state.discoveredRecipes ?? [];
    const key = res.card.recipeKey ?? inferCardElement(res.card);
    if (!this.state.discoveredRecipes.includes(key)) {
      this.state.discoveredRecipes.push(key);
    }
    tryUnlockAchievement(this.state, 'ach_craft_card');
    if (this.state.discoveredRecipes.length >= 5) tryUnlockAchievement(this.state, 'ach_recipe_5');
    if ((res.card.tier ?? 1) >= 3 || (res.card.level ?? 1) >= 4) tryUnlockAchievement(this.state, 'ach_lv4_card');
    return { ok: true, card: res.card, affix: res.affix };
  }

  public getCardShopOffers(): CardShopOffer[] {
    const curRound = this.state.currentRound ?? 1;
    if (!this.state.cardShopOffers || this.state.cardShopRound !== curRound) {
      const style = this.getUserClub()?.style ?? 'tiki_taka';
      const c1 = rollStyleConsumableCard(style, 1);
      const c2 = rollStyleConsumableCard(style, 1);
      const c3 = rollStyleConsumableCard(style, 2);
      this.state.cardShopOffers = [
        { id: `shop_r${curRound}_1`, card: c1, price: 70, sold: false },
        { id: `shop_r${curRound}_2`, card: c2, price: 70, sold: false },
        { id: `shop_r${curRound}_3`, card: c3, price: 140, sold: false },
      ];
      this.state.cardShopRound = curRound;
      this.state.cardShopBuysThisRound = 0;
    }
    return this.state.cardShopOffers;
  }

  public buyCardFromShop(offerId: string): { ok: boolean; card?: CommandCard; price?: number; reason?: string } {
    const offers = this.getCardShopOffers();
    if ((this.state.cardShopBuysThisRound ?? 0) >= 2) {
      return { ok: false, reason: t('lm.deck.err_shop_limit') };
    }
    const offer = offers.find(o => o.id === offerId);
    if (!offer || offer.sold) return { ok: false, reason: t('lm.deck.err_shop_sold') };
    const deck = this.getCoachDeck();
    if (deck.length >= 60) return { ok: false, reason: t('lm.deck.err_bag_full') };
    if (!this.spendClubFunds(offer.price)) {
      return { ok: false, reason: t('lm.deck.err_funds', { amt: formatAmount(offer.price) }) };
    }
    offer.sold = true;
    this.state.cardShopBuysThisRound = (this.state.cardShopBuysThisRound ?? 0) + 1;
    const bought = JSON.parse(JSON.stringify(offer.card)) as CommandCard;
    deck.push(bought);
    const activePr = this.getDeckPresets()[this.getActiveDeckPresetIdx()];
    if (activePr && activePr.cardIds.length < 8) activePr.cardIds.push(bought.id);
    return { ok: true, card: bought, price: offer.price };
  }

  public getLoadoutIds(): string[] {
    const activePr = this.getDeckPresets()[this.getActiveDeckPresetIdx()];
    if (activePr) {
      this.state.coachLoadoutIds = [...activePr.cardIds];
      return this.state.coachLoadoutIds;
    }
    const deck = this.getCoachDeck();
    this.state.coachLoadoutIds = deck.slice(0, 4).map(c => c.id);
    return this.state.coachLoadoutIds;
  }

  public getMatchLoadout(): CommandCard[] {
    return this.getActiveMatchDeck();
  }

  public toggleLoadoutCard(cardId: string): { ok: boolean; equipped?: boolean; reason?: string } {
    return this.toggleCardInPreset(this.getActiveDeckPresetIdx(), cardId);
  }

  public craftChemistryCard(
    elements: ElementId[],
    focus: CraftFocus = 'balanced',
    autoEquip = false
  ): { ok: boolean; card?: CommandCard; reason?: string } {
    if (elements.length < 1 || elements.length > 4) {
      return { ok: false, reason: t('lm.deck.err_elem_count') };
    }
    const deck = this.getCoachDeck();
    if (deck.length >= 12) return { ok: false, reason: t('lm.deck.err_lib_full') };

    const inv = this.getElementInventory();
    const need: Record<ElementId, number> = { press: 0, pass: 0, wing: 0, iron: 0, blitz: 0 };
    for (const e of elements) need[e]++;
    for (const e of Object.keys(need) as ElementId[]) {
      if ((inv[e] ?? 0) < need[e]) {
        const name = TACTICAL_ELEMENTS.find(el => el.id === e)?.name ?? e;
        return { ok: false, reason: t('lm.deck.err_elem_short', { name, need: need[e] }) };
      }
    }
    for (const e of Object.keys(need) as ElementId[]) {
      inv[e] -= need[e];
    }

    const res = synthesizeChemistry(elements, focus, true);
    deck.push(res.card);
    if (autoEquip) {
      const loadout = this.getLoadoutIds();
      if (loadout.length < 4) loadout.push(res.card.id);
    }

    this.state.discoveredRecipes = this.state.discoveredRecipes ?? [];
    const key = [...elements].sort().join('+');
    if (!this.state.discoveredRecipes.includes(key)) {
      this.state.discoveredRecipes.push(key);
    }
    tryUnlockAchievement(this.state, 'ach_craft_card');
    if (this.state.discoveredRecipes.length >= 5) {
      tryUnlockAchievement(this.state, 'ach_recipe_5');
    }
    if ((res.card.level ?? 1) >= 4) {
      tryUnlockAchievement(this.state, 'ach_lv4_card');
    }
    return { ok: true, card: res.card };
  }

  public craftCoachCard(
    a: ElementId,
    b: ElementId,
    focus: CraftFocus = 'balanced'
  ): { ok: boolean; card?: CommandCard; reason?: string } {
    return this.craftChemistryCard([a, b], focus);
  }

  public fuseCoachCards(cardIdA: string, cardIdB: string): { ok: boolean; card?: CommandCard; reason?: string } {
    if (cardIdA === cardIdB) return { ok: false, reason: t('lm.deck.err_same_fuse') };
    const deck = this.getCoachDeck();
    const cardA = deck.find(c => c.id === cardIdA);
    const cardB = deck.find(c => c.id === cardIdB);
    if (!cardA || !cardB) return { ok: false, reason: t('lm.deck.err_no_fuse') };

    const fused = fuseTwoCards(cardA, cardB);
    const loadout = this.getLoadoutIds();
    const wasEquipped = loadout.includes(cardIdA) || loadout.includes(cardIdB);
    this.state.coachDeck = deck.filter(c => c.id !== cardIdA && c.id !== cardIdB);
    this.state.coachDeck.push(fused);
    this.state.coachLoadoutIds = loadout.filter(id => id !== cardIdA && id !== cardIdB);
    if (wasEquipped && this.state.coachLoadoutIds.length < 4) {
      this.state.coachLoadoutIds.push(fused.id);
    }
    tryUnlockAchievement(this.state, 'ach_craft_card');
    tryUnlockAchievement(this.state, 'ach_fusion_power');
    if ((fused.level ?? 1) >= 4) {
      tryUnlockAchievement(this.state, 'ach_lv4_card');
    }
    return { ok: true, card: fused };
  }

  public upgradeCoachCard(cardId: string): { ok: boolean; card?: CommandCard; costElem?: ElementId; reason?: string } {
    const deck = this.getCoachDeck();
    const card = deck.find(c => c.id === cardId);
    if (!card) return { ok: false, reason: t('lm.deck.err_no_cmd') };
    if ((card.level ?? 1) >= 4) return { ok: false, reason: t('lm.deck.err_max_lv') };

    const inv = this.getElementInventory();
    const preferred = (card.recipeKey?.split('+')[0] as ElementId | undefined)
      ?? (card.id.includes('press') ? 'press' : 'pass');
    const costElem: ElementId | undefined = (inv[preferred] ?? 0) > 0
      ? preferred
      : (TACTICAL_ELEMENTS.find(e => (inv[e.id] ?? 0) > 0)?.id);

    if (!costElem) return { ok: false, reason: t('lm.deck.err_no_elem_up') };
    inv[costElem] -= 1;
    upgradeCommandCard(card);
    if ((card.level ?? 1) >= 4) {
      tryUnlockAchievement(this.state, 'ach_lv4_card');
    }
    return { ok: true, card, costElem };
  }

  public dismantleCoachCard(cardId: string): { ok: boolean; refunded?: ElementId; count?: number; reason?: string } {
    const deck = this.getCoachDeck();
    if (deck.length <= 2) return { ok: false, reason: t('lm.deck.err_min_2') };
    const idx = deck.findIndex(c => c.id === cardId);
    if (idx < 0) return { ok: false, reason: t('lm.deck.err_no_cmd') };
    const [removed] = deck.splice(idx, 1);
    if (this.state.coachLoadoutIds) {
      this.state.coachLoadoutIds = this.state.coachLoadoutIds.filter(id => id !== cardId);
    }
    const refundId = (removed.recipeKey?.split('+')[0] as ElementId | undefined)
      ?? (removed.id.includes('press') ? 'press' : 'pass');
    const count = removed.isCorrupted ? 2 : 1;
    const inv = this.getElementInventory();
    inv[refundId] = (inv[refundId] ?? 0) + count;
    return { ok: true, refunded: refundId, count };
  }

  public removeCoachCard(cardId: string): void {
    this.dismantleCoachCard(cardId);
  }

  // ==================== 1. 开局 Shuffle Draft 选秀 ====================

  /**
   * 消耗球探天赋提供的刷新次数，重新生成当前 Shuffle 候选池
   */
  public refreshDraftPool(): { ok: boolean; reason?: string } {
    if (this.state.phase !== 'INIT_DRAFT') return { ok: false, reason: t('lm.draft.err_phase') };
    const d = this.state.draft;
    const rem = d.refreshesRemaining ?? 0;
    if (rem <= 0) return { ok: false, reason: t('lm.draft.err_no_refresh') };
    const meta = this.getMetaLevels();
    const tier = this.state.currentTier ?? 7;
    const tierBase = 38 + (7 - Math.max(1, Math.min(7, tier))) * 6;
    const minBand = tierBase + meta.scout + (meta.medical >= 3 ? 2 : 0);
    const maxBand = tierBase + 14 + (meta.scout >= 3 ? 2 : 0);
    d.refreshesRemaining = rem - 1;
    d.currentPool = generateShuffleSet(20, minBand, maxBand);
    return { ok: true };
  }

  /**
   * 从当前候选池选中一名球员加入球队
   */
  public pickDraftPlayer(playerId: string): { ok: boolean; reason?: string } {
    if (this.state.phase !== 'INIT_DRAFT') {
      return { ok: false, reason: t('lm.draft.err_phase') };
    }
    const d = this.state.draft;
    const club = this.getUserClub();
    if (club.squad.length >= d.targetSquadSize) {
      return { ok: false, reason: t('lm.draft.err_full') };
    }

    const idx = d.currentPool.findIndex(p => p.id === playerId);
    if (idx < 0) {
      return { ok: false, reason: t('lm.draft.err_no_pool_p') };
    }

    const player = d.currentPool[idx];
    const remainingSlotsAfterPick = d.targetSquadSize - club.squad.length - 1;
    // 确保选完这名球员后，剩余预算至少够买最低档(30/人)凑满 16 人
    if (d.budgetRemaining - player.cost < remainingSlotsAfterPick * 30) {
      return { ok: false, reason: t('lm.draft.err_budget') };
    }

    d.currentPool.splice(idx, 1);
    d.budgetRemaining -= player.cost;
    club.squad.push(player);
    d.picksInCurrentSet++;

    if (club.squad.length >= d.targetSquadSize) {
      return { ok: true };
    }

    // 选满当前 Shuffle Set 的 4 人，自动刷新下一组 20 人候选池
    if (d.picksInCurrentSet >= DRAFT_PICKS_PER_SET && d.currentSetIndex < DRAFT_SETS_TOTAL - 1) {
      const meta = this.getMetaLevels();
      const tier = this.state.currentTier ?? 7;
      const tierBase = 38 + (7 - Math.max(1, Math.min(7, tier))) * 6;
      const minBand = tierBase + meta.scout + (meta.medical >= 3 ? 2 : 0);
      const maxBand = tierBase + 14 + (meta.scout >= 3 ? 2 : 0);
      d.currentSetIndex++;
      d.picksInCurrentSet = 0;
      d.currentPool = generateShuffleSet(20, minBand, maxBand);
    }

    return { ok: true };
  }

  /**
   * 选秀阶段退选一名已选球员并返还预算，方便补齐后微调阵容
   */
  public releaseDraftPlayer(playerId: string): { ok: boolean; reason?: string; refunded?: number } {
    if (this.state.phase !== 'INIT_DRAFT') {
      return { ok: false, reason: t('lm.draft.err_phase') };
    }
    const club = this.getUserClub();
    const d = this.state.draft;
    const idx = club.squad.findIndex(p => p.id === playerId);
    if (idx < 0) return { ok: false, reason: t('lm.draft.err_no_squad_p') };
    const [removed] = club.squad.splice(idx, 1);
    d.budgetRemaining = Math.min(d.budgetTotal, d.budgetRemaining + removed.cost);
    if (!d.currentPool.some(p => p.id === removed.id)) {
      d.currentPool.unshift(removed);
    }
    return { ok: true, refunded: removed.cost };
  }

  /**
   * 一键智能补齐剩余选秀名额（仅补齐至 26 人，保留给玩家自行调整后再确认开赛）
   */
  public autoCompleteDraft(): void {
    if (this.state.phase !== 'INIT_DRAFT') return;
    const club = this.getUserClub();
    const d = this.state.draft;
    const tier = this.state.currentTier ?? 7;
    const tierBase = 38 + (7 - Math.max(1, Math.min(7, tier))) * 6;

    while (club.squad.length < d.targetSquadSize) {
      if (d.currentPool.length === 0) {
        d.currentPool = generateShuffleSet(20, tierBase, tierBase + 12);
      }
      const needGK = !club.squad.some(p => p.role === 'GK');
      const remainingAfter = d.targetSquadSize - club.squad.length - 1;
      const maxAffordable = d.budgetRemaining - remainingAfter * 30;

      const affordable = d.currentPool
        .filter(p => p.cost <= maxAffordable)
        .sort((a, b) => b.ca - a.ca);

      let chosen = needGK
        ? affordable.find(p => p.role === 'GK') || affordable[0]
        : affordable[0];

      if (!chosen) {
        chosen = d.currentPool.sort((a, b) => a.cost - b.cost)[0];
      }

      const idx = d.currentPool.findIndex(p => p.id === chosen.id);
      if (idx >= 0) d.currentPool.splice(idx, 1);
      d.budgetRemaining = Math.max(0, d.budgetRemaining - chosen.cost);
      club.squad.push(chosen);
    }
  }

  /**
   * 玩家确认 26 人选秀名单并正式开启赛季
   */
  public confirmInitialDraft(): { ok: boolean; reason?: string } {
    if (this.state.phase !== 'INIT_DRAFT') {
      return { ok: false, reason: t('lm.draft.err_phase') };
    }
    const club = this.getUserClub();
    const d = this.state.draft;
    if (club.squad.length < d.targetSquadSize) {
      return { ok: false, reason: t('lm.draft.err_short', { n: d.targetSquadSize - club.squad.length }) };
    }
    if (!club.squad.some(p => p.role === 'GK')) {
      return { ok: false, reason: t('lm.draft.err_need_gk') };
    }
    this.finishInitialDraft();
    return { ok: true };
  }

  private finishInitialDraft(): void {
    const club = this.getUserClub();
    club.starterIds = autoSelectStarters(club.squad, club.formation);
    const ast = this.getV6Astrolabe();
    if (ast.checkpointPools.s1.length === 0 || ast.equippedSkills.length === 0) {
      this.autoFillV6LoadoutForClub();
    }
    this.state.phase = 'REGULAR_SEASON';
    this.state.currentRound = 1;
    ensureChronicles(this.state);
    if ((this.state.currentTier ?? 7) === 1) {
      tryUnlockAchievement(this.state, 'ach_top_tier');
    }
    this.state.chronicleSeasonAdvancedIds = [];
    this.state.chronicleExtraUnlockedThisSeason = false;
    triggerSeasonStartChronicle(this.state, club);
    this.state.interMatchPrep = createInterMatchPrep(this.state, club);
    tryUnlockAchievement(this.state, 'ach_first_draft');
    if (this.state.storyline) {
      this.state.pendingStoryEvent = createOpeningBriefing(this.state.storyline, getClubDisplayName(club));
    }
  }

  // ==================== 1.5 开局 3 次核心开包 + 夏窗 / 冬窗系统 ====================

  public getCorePackDraftState(): CorePackDraftState {
    if (!this.state.corePackDraft) {
      const tier = this.state.currentTier ?? 7;
      this.state.corePackDraft = {
        step: 0,
        lines: ['DEF', 'MID', 'ATT'],
        currentChoices: generateCorePackChoices('DEF', tier),
        pickedCores: [],
      };
    }
    return this.state.corePackDraft;
  }

  public pickCorePackPlayer(playerId: string): { ok: boolean; player?: DraftPlayer; completed?: boolean; reason?: string } {
    return this.pickCorePackPlayers([playerId]);
  }

  public pickCorePackPlayers(playerIds: string[]): { ok: boolean; player?: DraftPlayer; players?: DraftPlayer[]; completed?: boolean; reason?: string } {
    if (this.state.phase !== 'INIT_DRAFT') {
      return { ok: false, reason: t('lm.core.err_phase') };
    }
    const cpd = this.getCorePackDraftState();
    if (cpd.step >= 3) {
      return { ok: false, reason: t('lm.core.err_done') };
    }
    const uniqueIds = Array.from(new Set(playerIds));
    const chosenList = uniqueIds
      .map(id => cpd.currentChoices.find(p => p.id === id))
      .filter((p): p is DraftPlayer => !!p);
    if (chosenList.length === 0 || chosenList.length !== uniqueIds.length) {
      return { ok: false, reason: t('lm.core.err_not_found') };
    }

    const club = this.getUserClub();
    const roster = this.getClubRoster();
    const added: DraftPlayer[] = [];
    for (const chosen of chosenList) {
      const copy1 = JSON.parse(JSON.stringify(chosen)) as DraftPlayer;
      const copy2 = JSON.parse(JSON.stringify(chosen)) as DraftPlayer;
      club.squad.push(copy1);
      roster.push(copy2);
      cpd.pickedCores.push(copy1);
      added.push(copy1);
    }
    cpd.step += 1;

    if (cpd.step < 3) {
      const nextLine = cpd.lines[cpd.step];
      cpd.currentChoices = generateCorePackChoices(nextLine, this.state.currentTier ?? 7);
      return { ok: true, player: added[0], players: added, completed: false };
    }

    cpd.currentChoices = [];
    club.starterIds = autoSelectStarters(club.squad, club.formation);
    this.state.phase = 'SUMMER_WINDOW';
    this.getYouthAcademyState();
    this.getTransferMarketState();
    tryUnlockAchievement(this.state, 'ach_first_draft');
    return { ok: true, player: added[0], players: added, completed: true };
  }

  public getTransferWindowState(): {
    isOpen: boolean;
    window: 'summer' | 'winter' | 'closed';
    roundsToNextWindow: number;
    label: string;
  } {
    const ph = this.state.phase;
    if (ph === 'SUMMER_WINDOW' || ph === 'SEASON_END') {
      return { isOpen: true, window: 'summer', roundsToNextWindow: 0, label: t('lm.win.summer_open') };
    }
    if (ph === 'WINTER_WINDOW') {
      return { isOpen: true, window: 'winter', roundsToNextWindow: 0, label: t('lm.win.winter_open') };
    }
    const r = this.state.currentRound ?? 1;
    const midRound = this.getMidSeasonRound();
    const totalRounds = this.getTotalRegularRounds();
    if (r <= midRound) {
      return {
        isOpen: false,
        window: 'closed',
        roundsToNextWindow: Math.max(1, midRound + 1 - r),
        label: t('lm.win.closed_winter', { n: Math.max(1, midRound + 1 - r) }),
      };
    }
    return {
      isOpen: false,
      window: 'closed',
      roundsToNextWindow: Math.max(1, totalRounds - r + 1),
      label: t('lm.win.closed_summer', { n: Math.max(1, totalRounds - r + 1) }),
    };
  }

  /**
   * 兜底免签梯队自由身球员（0 费用，防止夏窗资金耗尽凑不够 26 人卡死）
   */
  public signFreeAcademyFill(fillAll = false): { ok: boolean; added: number; reason?: string } {
    const win = this.getTransferWindowState();
    if (!win.isOpen) return { ok: false, added: 0, reason: t('lm.win.err_closed_free') };
    const roster = this.getClubRoster();
    if (roster.length >= SEASON_SQUAD_SIZE && fillAll) {
      return { ok: false, added: 0, reason: t('lm.win.err_squad_full', { max: SEASON_SQUAD_SIZE }) };
    }
    if (roster.length >= MAX_CLUB_ROSTER) {
      return { ok: false, added: 0, reason: t('lm.win.err_roster_max', { max: MAX_CLUB_ROSTER }) };
    }
    const tier = this.state.currentTier ?? 7;
    const tierBase = Math.max(34, 38 + (7 - Math.max(1, Math.min(7, tier))) * 6);
    const count = fillAll ? Math.max(1, SEASON_SQUAD_SIZE - roster.length) : 1;
    let added = 0;
    for (let i = 0; i < count; i++) {
      if (roster.length >= MAX_CLUB_ROSTER) break;
      const needGK = !roster.some(p => p.role === 'GK');
      const pool = generateShuffleSet(6, Math.max(30, tierBase - 6), Math.max(36, tierBase - 1));
      const p = (needGK ? pool.find(x => x.role === 'GK') : pool[0]) ?? pool[0];
      p.scoutFogLevel = 2;
      p.paEstMin = p.pa;
      p.paEstMax = p.pa;
      p.isNewSigning = true;
      roster.push(p);
      added++;
    }
    if (this.state.phase === 'SUMMER_WINDOW' || this.state.phase === 'WINTER_WINDOW') {
      this.syncWindowRosterToClub();
    }
    return { ok: true, added };
  }

  private syncWindowRosterToClub(): void {
    const club = this.getUserClub();
    const roster = this.getClubRoster();
    const sel = this.getRosterSelectedIds();
    if (roster.length <= SEASON_SQUAD_SIZE) {
      club.squad = JSON.parse(JSON.stringify(roster));
    } else if (sel.length === SEASON_SQUAD_SIZE) {
      club.squad = sel.map(id => roster.find(p => p.id === id)).filter((p): p is DraftPlayer => !!p).map(p => JSON.parse(JSON.stringify(p)));
    } else {
      const sorted = [...roster].sort((a, b) => b.ca - a.ca).slice(0, SEASON_SQUAD_SIZE);
      club.squad = JSON.parse(JSON.stringify(sorted));
    }
    club.starterIds = autoSelectStarters(club.squad, club.formation);
  }

  public finishSummerWindowAndStartSeason(): { ok: boolean; reason?: string } {
    if (this.state.phase !== 'SUMMER_WINDOW') {
      return { ok: false, reason: t('lm.win.err_not_summer') };
    }
    const roster = this.getClubRoster();
    if (roster.length < SEASON_SQUAD_SIZE) {
      return { ok: false, reason: t('lm.win.err_summer_short', { need: SEASON_SQUAD_SIZE - roster.length, max: SEASON_SQUAD_SIZE }) };
    }
    if (!roster.some(p => p.role === 'GK')) {
      return { ok: false, reason: t('lm.win.err_need_gk') };
    }
    if (this.state.transferMarket?.pendingBrokerResult) {
      return { ok: false, reason: t('lm.win.err_broker_pending') };
    }
    if (this.getRosterSelectedIds().length < SEASON_SQUAD_SIZE) {
      this.autoSelectSeason16FromRoster();
    }
    this.syncWindowRosterToClub();
    this.finishInitialDraft();
    return { ok: true };
  }

  public closeWinterWindow(): { ok: boolean; reason?: string } {
    if (this.state.phase !== 'WINTER_WINDOW') {
      return { ok: false, reason: t('lm.win.err_not_winter') };
    }
    const roster = this.getClubRoster();
    if (roster.length < SEASON_SQUAD_SIZE) {
      return { ok: false, reason: t('lm.win.err_winter_short', { max: SEASON_SQUAD_SIZE }) };
    }
    if (this.state.transferMarket?.pendingBrokerResult) {
      return { ok: false, reason: t('lm.win.err_broker_pending') };
    }
    this.syncWindowRosterToClub();
    this.state.phase = 'REGULAR_SEASON';
    this.state.currentRound = this.getMidSeasonRound() + 1;
    this.state.winterWindowDoneSeason = this.state.seasonNumber;
    this.state.interMatchPrep = createInterMatchPrep(this.state, this.getUserClub());
    return { ok: true };
  }

  // ==================== 2. 阵型与首发管理 ====================

  public updateUserTactics(
    formation: FormationName,
    style: TacticalStyle,
    starterIds?: string[]
  ): void {
    const club = this.getUserClub();
    const oldStyle = club.style;
    const formationChanged = club.formation !== formation;
    const ast = this.getV6Astrolabe();

    // 切换战术前，将当前配置快照存入对应流派记忆槽
    ast.styleLoadouts = ast.styleLoadouts ?? {};
    ast.styleLoadouts[oldStyle] = {
      checkpointPools: {
        s1: [...ast.checkpointPools.s1],
        s2: [...ast.checkpointPools.s2],
        s3: [...ast.checkpointPools.s3],
        s4: [...ast.checkpointPools.s4],
      },
      equippedSkills: [...ast.equippedSkills],
    };

    club.formation = formation;
    club.style = style;
    if (formationChanged) {
      club.gridSlots = undefined;
      club.slotDuties = undefined;
    }
    if (starterIds && starterIds.length === 11) {
      club.starterIds = [...starterIds];
    } else {
      club.starterIds = autoSelectStarters(club.squad, formation);
    }
    this.replaceUnavailableStarters(club);

    // 未锁盘时，星盘 12 点钟自动对齐新战术流派与防线体系
    if (!ast.locked && (oldStyle !== style || formationChanged)) {
      const sIdx = OUTER_RING_STYLES.indexOf(style);
      if (sIdx >= 0) ast.outerRingStep = (6 - sIdx) % 6;
      const sys = getDefenseSystem(formation);
      const sysIdx = INNER_RING_SYSTEMS.indexOf(sys);
      if (sysIdx >= 0) ast.innerRingStep = (3 - sysIdx) % 3;
    }

    // 若流派发生变化，恢复新流派记忆配置并按 unlockedDirectives/unlockedSkills 与宗师印跨流派配额过滤；无记忆则兜底 0pt 稳健牌
    if (oldStyle !== style) {
      const alignedStyle = getAligned12OClock(ast).style;
      const allowance = getCrossStyleAllowance(ast);
      const sanitizePool = (rawPool: string[] | undefined): string[] => {
        const valid = (rawPool ?? []).filter(id => ast.unlockedDirectives.includes(id) && !!V6_DIRECTIVE_MAP[id]);
        const ex: string[] = [];
        const wilds: string[] = [];
        for (const id of valid) {
          const def = V6_DIRECTIVE_MAP[id];
          if (def && isDirectiveAllowedInExclusiveSlots(def, alignedStyle)) {
            ex.push(id);
          } else if (wilds.length < allowance.maxWildcardDirectives) {
            wilds.push(id);
          }
        }
        const minEx = Math.max(0, 4 - allowance.maxWildcardDirectives);
        const out = ex.slice(0, minEx);
        for (const w of wilds) {
          if (out.length >= 4) break;
          out.push(w);
        }
        for (const e of ex.slice(minEx)) {
          if (out.length >= 4) break;
          out.push(e);
        }
        return out.slice(0, 4);
      };

      const saved = ast.styleLoadouts[style];
      if (saved) {
        ast.checkpointPools = {
          s1: sanitizePool(saved.checkpointPools?.s1),
          s2: sanitizePool(saved.checkpointPools?.s2),
          s3: sanitizePool(saved.checkpointPools?.s3),
          s4: sanitizePool(saved.checkpointPools?.s4),
        };
        const validSkills = (saved.equippedSkills ?? []).filter(id => ast.unlockedSkills.includes(id) && !!V6_ACTIVE_SKILL_MAP[id]);
        const exSkills: string[] = [];
        const wildSkills: string[] = [];
        for (const id of validSkills) {
          const sk = V6_ACTIVE_SKILL_MAP[id];
          if (sk && isSkillAllowedInExclusiveSlots(sk, alignedStyle)) exSkills.push(id);
          else if (wildSkills.length < allowance.maxWildcardSkills) wildSkills.push(id);
        }
        const minExSk = Math.max(0, 4 - allowance.maxWildcardSkills);
        const nextSkills = exSkills.slice(0, minExSk);
        for (const w of wildSkills) {
          if (nextSkills.length >= 4) break;
          nextSkills.push(w);
        }
        for (const e of exSkills.slice(minExSk)) {
          if (nextSkills.length >= 4) break;
          nextSkills.push(e);
        }
        ast.equippedSkills = nextSkills.slice(0, 4);
      } else {
        ast.checkpointPools = { s1: [], s2: [], s3: [], s4: [] };
        ast.equippedSkills = [];
      }
    }
    this.syncActiveTacticalPreset();
  }

  /**
   * 仅替换首发名单中的伤停、停赛、缺失或指定轮休槽位，保留其余健康首发位置不变
   */
  public replaceUnavailableStarters(
    club: LeagueClub,
    extraExcludeIds?: Set<string>
  ): Array<{ outName: string; inName: string; role: string }> {
    const slots = FORMATIONS[club.formation];
    const squadMap = new Map(club.squad.map(p => [p.id, p]));
    const nextIds = [...club.starterIds];
    const usedIds = new Set<string>();
    const needReplaceIndices: number[] = [];
    const outNames = new Map<number, string>();

    const isAvailable = (p: DraftPlayer | undefined): p is DraftPlayer =>
      !!p &&
      (p.suspendedRounds ?? 0) <= 0 &&
      (p.injuredRounds ?? 0) <= 0 &&
      !(extraExcludeIds?.has(p.id));

    for (let i = 0; i < 11; i++) {
      const pid = nextIds[i];
      const p = pid ? squadMap.get(pid) : undefined;
      if (isAvailable(p) && !usedIds.has(p.id)) {
        usedIds.add(p.id);
      } else {
        needReplaceIndices.push(i);
        outNames.set(i, p?.name ?? t('lm.squad.vacant'));
      }
    }

    const lineOf = (r: string) =>
      r === 'GK' ? 'GK' :
      ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(r) ? 'DEF' :
      ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(r) ? 'MID' : 'ATT';

    const changes: Array<{ outName: string; inName: string; role: string }> = [];
    for (const idx of needReplaceIndices) {
      const slotRole = slots[idx]?.role ?? 'CM';
      const slotLine = lineOf(slotRole);
      const candidates = club.squad.filter(p => !usedIds.has(p.id) && isAvailable(p));
      const pool = candidates.length > 0
        ? candidates
        : club.squad.filter(p => !usedIds.has(p.id) && (p.suspendedRounds ?? 0) <= 0 && (p.injuredRounds ?? 0) <= 0);
      if (pool.length === 0) continue;

      const scoreOf = (p: DraftPlayer) => {
        const fit = p.fitness ?? 100;
        let s = p.ca * 1.2 + fit * (club.isUser ? 0.6 : 1.6) + (p.strainWarning ? 0 : 120);
        if (!club.isUser) {
          if (fit < 62) s -= 420;
          else if (fit < 74) s -= 180;
        }
        if (p.role === slotRole) s += 1000;
        else if (slotRole !== 'GK' && p.role !== 'GK' && (p.secondaryRoles?.includes(slotRole) ?? false)) s += 600;
        else if (slotRole !== 'GK' && p.role !== 'GK' && lineOf(p.role) === slotLine) s += 300;
        else if ((slotRole === 'GK') !== (p.role === 'GK')) s -= 600;
        return s;
      };

      const best = [...pool].sort((a, b) => scoreOf(b) - scoreOf(a))[0];
      if (best) {
        nextIds[idx] = best.id;
        usedIds.add(best.id);
        changes.push({ outName: outNames.get(idx) ?? t('lm.squad.vacant'), inName: best.name, role: slotRole });
      }
    }

    if (nextIds.length === 11) {
      club.starterIds = nextIds;
    }
    this.getCaptainId(club);
    return changes;
  }

  public setClubGridSlot(slotIdx: number, col: number, row: number): void {
    if (slotIdx <= 0 || slotIdx > 10) return;
    const club = this.getUserClub();
    club.gridSlots = club.gridSlots ?? {};
    club.gridSlots[slotIdx] = {
      col: Math.max(0, Math.min(4, Math.round(col))),
      row: Math.max(0, Math.min(5, Math.round(row))),
    };
    this.syncActiveTacticalPreset();
  }

  public setClubSlotDuty(slotIdx: number, duty: PlayerDuty): void {
    if (slotIdx < 0 || slotIdx > 10) return;
    const club = this.getUserClub();
    club.slotDuties = club.slotDuties ?? {};
    club.slotDuties[slotIdx] = duty;
    this.syncActiveTacticalPreset();
  }

  public resetClubGridAndDuties(): void {
    const club = this.getUserClub();
    club.gridSlots = undefined;
    club.slotDuties = undefined;
    this.syncActiveTacticalPreset();
  }

  public getCaptainId(targetClub?: LeagueClub): string | undefined {
    const club = targetClub ?? this.getUserClub();
    const starters = club.starterIds
      .map(id => club.squad.find(p => p.id === id))
      .filter((p): p is DraftPlayer => !!p && (p.suspendedRounds ?? 0) <= 0 && (p.injuredRounds ?? 0) <= 0);
    if (club.captainId && starters.some(p => p.id === club.captainId)) {
      return club.captainId;
    }
    const fallback = [...starters].sort(
      (a, b) => (b.attributes.composure + b.age * 0.5) - (a.attributes.composure + a.age * 0.5)
    )[0] ?? club.squad[0];
    if (fallback) club.captainId = fallback.id;
    return club.captainId;
  }

  public toggleStarPlayer(playerId: string): boolean {
    const club = this.getUserClub();
    const roster = this.getClubRoster();
    let next = false;
    const cp = club.squad.find(x => x.id === playerId);
    if (cp) { next = !cp.isStarred; cp.isStarred = next; }
    const rp = roster.find(x => x.id === playerId);
    if (rp) { next = cp ? next : !rp.isStarred; rp.isStarred = next; }
    return next;
  }

  public setCaptain(playerId: string): { ok: boolean; msg?: string } {
    const club = this.getUserClub();
    const p = club.squad.find(x => x.id === playerId);
    if (!p) return { ok: false, msg: t('lm.squad.err_no_player') };
    if ((p.suspendedRounds ?? 0) > 0 || (p.injuredRounds ?? 0) > 0) {
      return { ok: false, msg: t('lm.squad.err_cap_unavail') };
    }
    const changed = club.captainId !== playerId;
    club.captainId = playerId;
    if (changed) {
      recordBioEvent(this.state, p, this.state.seasonNumber, this.state.currentRound, BIO_EVENT.CAPTAIN, club.name, p.age ?? 25);
      const rp = this.getClubRoster().find(x => x.id === playerId);
      if (rp && rp !== p) rp.bio = JSON.parse(JSON.stringify(p.bio));
    }
    this.syncActiveTacticalPreset();
    return { ok: true, msg: t('lm.squad.cap_set', { name: p.name }) };
  }

  public setPlayerShirtNumber(playerId: string, rawNumber: number): { ok: boolean; msg: string } {
    if (!Number.isFinite(rawNumber)) return { ok: false, msg: t('lm.squad.err_no_player') };
    const club = this.getUserClub();
    const p = club.squad.find(x => x.id === playerId);
    if (!p) return { ok: false, msg: t('lm.squad.err_no_player') };
    const nextNum = Math.max(1, Math.min(99, Math.round(rawNumber)));
    if (p.shirtNumber === nextNum) {
      return { ok: true, msg: t('lm.squad.num_same', { name: p.name, num: nextNum }) };
    }
    const prevNum = p.shirtNumber;
    const conflict = club.squad.find(x => x.id !== playerId && x.shirtNumber === nextNum);
    if (conflict) {
      conflict.shirtNumber = prevNum;
    }
    p.shirtNumber = nextNum;
    const roster = this.getClubRoster();
    const rp = roster.find(x => x.id === playerId);
    if (rp) rp.shirtNumber = nextNum;
    if (conflict) {
      const rConflict = roster.find(x => x.id === conflict.id);
      if (rConflict) rConflict.shirtNumber = prevNum;
      return { ok: true, msg: t('lm.squad.num_swap', { name: p.name, num: nextNum, other: conflict.name }) };
    }
    return { ok: true, msg: t('lm.squad.num_set', { name: p.name, num: nextNum }) };
  }

  public getPlayerStoryTag(player: DraftPlayer): string | null {
    const chrons = this.state.chronicles;
    if (chrons) {
      if (chrons.captain_torch?.status === 'active' && chrons.captain_torch.keyPeople.includes(player.name)) {
        return t('lm.tag.torch');
      }
      if (chrons.scout_poach?.status === 'active' && chrons.scout_poach.keyPeople.includes(player.name)) {
        return t('lm.tag.scout_focus');
      }
      if (chrons.academy_roots?.status === 'active' && player.age <= 23) {
        return t('lm.tag.academy');
      }
    }
    const sl = this.state.storyline;
    if (sl?.id === 'wonderkid' && player.age <= 23) return t('lm.tag.wonderkid');
    if (sl?.id === 'veteran' && player.age >= 28) return t('lm.tag.veteran');
    return null;
  }

  /**
   * 获取 4 个赛前预置战术槽位（每个预案包含阵型、11名首发球员、战术风格）
   */
  public getTacticalPresets(): TacticalPresetSlot[] {
    const club = this.getUserClub();
    if (!this.state.tacticalPresets || this.state.tacticalPresets.length < 4) {
      const curStarters = club.starterIds.length === 11 ? [...club.starterIds] : autoSelectStarters(club.squad, club.formation);
      const curGridSlots = club.gridSlots
        ? Object.fromEntries(Object.entries(club.gridSlots).map(([k, v]) => [Number(k), { col: v.col, row: v.row }]))
        : undefined;
      const curSlotDuties = club.slotDuties ? { ...club.slotDuties } : undefined;
      const defaults: TacticalPresetSlot[] = [
        {
          id: 'preset_1',
          name: t('lm.tpreset.1'),
          formation: club.formation,
          style: club.style,
          starterIds: curStarters,
          gridSlots: curGridSlots,
          slotDuties: curSlotDuties,
          captainId: club.captainId,
        },
        { id: 'preset_2', name: t('lm.tpreset.2'), formation: '4-2-3-1', style: 'gegenpress', starterIds: autoSelectStarters(club.squad, '4-2-3-1') },
        { id: 'preset_3', name: t('lm.tpreset.3'), formation: '4-3-3', style: 'wing_play', starterIds: autoSelectStarters(club.squad, '4-3-3') },
        { id: 'preset_4', name: t('lm.tpreset.4'), formation: '5-3-2', style: 'park_bus', starterIds: autoSelectStarters(club.squad, '5-3-2') },
      ];
      const existing = this.state.tacticalPresets ?? [];
      this.state.tacticalPresets = [0, 1, 2, 3].map(i => existing[i] ?? defaults[i]);
    }
    return this.state.tacticalPresets;
  }

  public getActiveTacticalPresetIdx(): number {
    this.getTacticalPresets();
    const raw = this.state.activeTacticalPresetIdx;
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0 || raw > 3) {
      this.state.activeTacticalPresetIdx = 0;
      return 0;
    }
    return raw;
  }

  private syncActiveTacticalPreset(): void {
    const idx = this.getActiveTacticalPresetIdx();
    const presets = this.getTacticalPresets();
    const club = this.getUserClub();
    const starterIds = club.starterIds.length === 11 ? [...club.starterIds] : autoSelectStarters(club.squad, club.formation);
    const existing = presets[idx];
    const gridSlots = club.gridSlots
      ? Object.fromEntries(Object.entries(club.gridSlots).map(([k, v]) => [Number(k), { col: v.col, row: v.row }]))
      : undefined;
    const slotDuties = club.slotDuties ? { ...club.slotDuties } : undefined;
    presets[idx] = {
      id: existing?.id ?? `preset_${idx + 1}`,
      name: existing?.name || t('lm.tpreset.n', { n: idx + 1 }),
      formation: club.formation,
      style: club.style,
      starterIds,
      gridSlots,
      slotDuties,
      captainId: club.captainId,
    };
  }

  public saveTacticalPreset(slotIndex: number, name?: string): { ok: boolean; preset?: TacticalPresetSlot } {
    if (slotIndex < 0 || slotIndex > 3) return { ok: false };
    const presets = this.getTacticalPresets();
    const club = this.getUserClub();
    const starterIds = club.starterIds.length === 11 ? [...club.starterIds] : autoSelectStarters(club.squad, club.formation);
    const gridSlots = club.gridSlots
      ? Object.fromEntries(Object.entries(club.gridSlots).map(([k, v]) => [Number(k), { col: v.col, row: v.row }]))
      : undefined;
    const slotDuties = club.slotDuties ? { ...club.slotDuties } : undefined;
    const next: TacticalPresetSlot = {
      id: `preset_${slotIndex + 1}`,
      name: name?.trim() || presets[slotIndex].name || t('lm.tpreset.n', { n: slotIndex + 1 }),
      formation: club.formation,
      style: club.style,
      starterIds,
      gridSlots,
      slotDuties,
      captainId: club.captainId,
    };
    presets[slotIndex] = next;
    this.state.activeTacticalPresetIdx = slotIndex;
    return { ok: true, preset: next };
  }

  public applyTacticalPreset(slotIndex: number): { ok: boolean; preset?: TacticalPresetSlot } {
    if (slotIndex < 0 || slotIndex > 3) return { ok: false };
    const presets = this.getTacticalPresets();
    const preset = presets[slotIndex];
    if (!preset) return { ok: false };
    this.state.activeTacticalPresetIdx = slotIndex;
    const club = this.getUserClub();
    const healthyMap = new Map(
      club.squad
        .filter(p => (p.suspendedRounds ?? 0) <= 0 && (p.injuredRounds ?? 0) <= 0)
        .map(p => [p.id, p])
    );
    const validStarters = preset.starterIds.filter(id => healthyMap.has(id));
    const finalStarters = validStarters.length === 11 ? validStarters : autoSelectStarters(club.squad, preset.formation);
    this.updateUserTactics(preset.formation, preset.style, finalStarters);
    club.gridSlots = preset.gridSlots
      ? Object.fromEntries(Object.entries(preset.gridSlots).map(([k, v]) => [Number(k), { col: v.col, row: v.row }]))
      : undefined;
    club.slotDuties = preset.slotDuties ? { ...preset.slotDuties } : undefined;
    if (preset.captainId && club.starterIds.includes(preset.captainId) && healthyMap.has(preset.captainId)) {
      club.captainId = preset.captainId;
    } else {
      this.getCaptainId(club);
    }
    this.syncActiveTacticalPreset();
    return { ok: true, preset: presets[slotIndex] };
  }

  public renameTacticalPreset(slotIndex: number, name: string): boolean {
    if (slotIndex < 0 || slotIndex > 3 || !name.trim()) return false;
    const presets = this.getTacticalPresets();
    presets[slotIndex].name = name.trim().slice(0, 8);
    return true;
  }

  /**
   * 休赛期专项特训（方案 A：仅赛季结算期可用）：消耗 10 Meta 点数定向提升 3 项核心属性 +2，每名球员每季限训 1 次
   */
  public getClubTrainQuota(): { used: number; max: number; cost: number } {
    const tgLv = this.getMetaLevels().training_ground ?? 0;
    const max = tgLv >= 6 ? 8 : tgLv >= 3 ? 6 : 4;
    const used = this.state.seasonClubTrainCount ?? 0;
    const tier = this.state.currentTier ?? 7;
    const baseByTier: Record<number, number> = { 7: 40, 6: 55, 5: 75, 4: 95, 3: 120, 2: 150, 1: 180 };
    const rawCost = baseByTier[tier] ?? 75;
    const discount = tgLv >= 6 ? 0.65 : tgLv >= 3 ? 0.80 : 1.0;
    return { used, max, cost: Math.round(rawCost * discount) };
  }

  public ensurePlayerSnapshot(p: DraftPlayer): void {
    if (!p.initialSnapshot) {
      p.initialSnapshot = {
        ca: p.ca,
        marketValue: p.marketValue ?? calcTransferValue(p),
        age: p.age ?? 22,
        seasonJoined: this.state.seasonNumber ?? 1,
      };
    }
    const tierBase = getLeagueTierInfo(this.state.currentTier ?? 7).baseCA;
    const caGain = p.ca - p.initialSnapshot.ca;
    if ((p.age ?? 24) <= 21 && caGain >= 8) p.growthTitle = t('lm.growth.golden_boy');
    else if (p.ca >= tierBase + 9) p.growthTitle = t('lm.growth.club_ace');
    else if (caGain >= 4 || p.ca >= tierBase + 3) p.growthTitle = t('lm.growth.rising_star');
    else if (p.isAcademy) p.growthTitle = t('lm.growth.apprentice');
  }

  private checkAndAwakenTraits(p: DraftPlayer): { awakened?: string; promoted?: string } {
    p.silverTraits = p.silverTraits ?? [];
    p.goldTraits = p.goldTraits ?? [];
    p.traits = p.traits ?? [];

    const rules: Array<{ attr: keyof DraftPlayer['attributes']; silver: string; gold: string }> = [
      { attr: 'shooting', silver: TRAIT_ID.FOX_IN_BOX, gold: TRAIT_ID.FOX_IN_BOX },
      { attr: 'passing', silver: TRAIT_ID.METRONOME, gold: TRAIT_ID.METRONOME },
      { attr: 'defending', silver: TRAIT_ID.SLIDE_TACKLE, gold: TRAIT_ID.SLIDE_TACKLE },
      { attr: 'pace', silver: TRAIT_ID.FAST_STARTER, gold: TRAIT_ID.FAST_STARTER },
      { attr: 'goalkeeping', silver: TRAIT_ID.SHOT_STOPPER, gold: TRAIT_ID.SHOT_STOPPER },
    ];

    this.ensurePlayerSnapshot(p);
    const caGain = p.initialSnapshot ? p.ca - p.initialSnapshot.ca : 0;
    let awakened: string | undefined;
    let promoted: string | undefined;
    for (const r of rules) {
      if (r.attr === 'goalkeeping' && p.role !== 'GK') continue;
      if (r.attr !== 'goalkeeping' && p.role === 'GK') continue;
      const val = p.attributes[r.attr];
      if (val >= 85 && p.silverTraits.includes(r.silver) && !p.goldTraits.includes(r.gold) && p.goldTraits.length < 2) {
        p.silverTraits = p.silverTraits.filter(t => t !== r.silver);
        p.goldTraits.push(r.gold);
        if (!p.traits.includes(r.gold)) p.traits.push(r.gold);
        promoted = r.gold;
        recordBioEvent(this.state, p, this.state.seasonNumber, this.state.currentRound, BIO_EVENT.TRAIT_GOLD, undefined, p.ca, 0, r.gold);
        recordBioValuePoint(p, this.state.seasonNumber, this.state.currentRound, p.marketValue ?? calcTransferValue(p), p.ca, BIO_VAL_TAG.AWAKEN);
        break;
      }
      const regularSlotsUsed = p.goldTraits.length + p.silverTraits.length;
      if ((val >= 75 || (caGain >= 8 && val >= 55)) && !p.silverTraits.includes(r.silver) && !p.goldTraits.includes(r.silver) && regularSlotsUsed < 2) {
        p.silverTraits.push(r.silver);
        if (!p.traits.includes(r.silver)) p.traits.push(r.silver);
        awakened = r.silver;
        recordBioEvent(this.state, p, this.state.seasonNumber, this.state.currentRound, BIO_EVENT.TRAIT_SILVER, undefined, p.ca, 0, r.silver);
        recordBioValuePoint(p, this.state.seasonNumber, this.state.currentRound, p.marketValue ?? calcTransferValue(p), p.ca, BIO_VAL_TAG.AWAKEN);
        break;
      }
    }
    return { awakened, promoted };
  }

  /** Step 4: 定向特质特训（将已有银标升为金标+，或在空槽习得 1 个原型池银标，严格上限 2 常规槽位） */
  public trainPlayerTrait(
    playerId: string,
    traitId: string
  ): { ok: boolean; mode?: 'upgrade' | 'learn'; player?: DraftPlayer; traitId?: string; reason?: string } {
    const quota = this.getClubTrainQuota();
    if (quota.used >= quota.max) {
      return { ok: false, reason: t('lm.train.err_quota', { used: quota.used, max: quota.max }) };
    }
    const club = this.getUserClub();
    const roster = this.getClubRoster();
    const p = club.squad.find(x => x.id === playerId) ?? roster.find(x => x.id === playerId);
    if (!p) return { ok: false, reason: t('lm.squad.err_no_player') };

    p.goldTraits = p.goldTraits ?? [];
    p.silverTraits = p.silverTraits ?? [];
    p.traits = p.traits ?? [];

    const isUpgrade = p.silverTraits.includes(traitId) && !p.goldTraits.includes(traitId);
    let mode: 'upgrade' | 'learn';
    let cost: number;
    if (isUpgrade) {
      mode = 'upgrade';
      cost = Math.round(quota.cost * 1.5);
    } else {
      if (p.goldTraits.includes(traitId)) {
        return { ok: false, reason: t('roster.trait_train_full') };
      }
      if (p.goldTraits.length + p.silverTraits.length >= 2) {
        return { ok: false, reason: t('roster.trait_train_full') };
      }
      const pool = getArchetypeTraitPool(p.role);
      if (!pool.includes(traitId)) {
        return { ok: false, reason: t('roster.trait_train_full') };
      }
      mode = 'learn';
      cost = quota.cost;
    }

    if (!this.spendClubFunds(cost)) {
      return { ok: false, reason: t('lm.deck.err_funds', { amt: formatAmount(cost) }) };
    }
    this.state.seasonClubTrainCount = quota.used + 1;

    if (mode === 'upgrade') {
      p.silverTraits = p.silverTraits.filter(x => x !== traitId);
      p.goldTraits.push(traitId);
      if (!p.traits.includes(traitId)) p.traits.push(traitId);
      recordBioEvent(this.state, p, this.state.seasonNumber, this.state.currentRound, BIO_EVENT.TRAIT_GOLD, undefined, p.ca, 0, traitId);
    } else {
      p.silverTraits.push(traitId);
      if (!p.traits.includes(traitId)) p.traits.push(traitId);
      recordBioEvent(this.state, p, this.state.seasonNumber, this.state.currentRound, BIO_EVENT.TRAIT_SILVER, undefined, p.ca, 0, traitId);
    }
    p.marketValue = calcTransferValue(p);
    recordBioValuePoint(p, this.state.seasonNumber, this.state.currentRound, p.marketValue, p.ca, BIO_VAL_TAG.AWAKEN);

    const syncCopy = (arr?: DraftPlayer[]) => {
      const idx = arr?.findIndex(x => x.id === playerId) ?? -1;
      if (arr && idx >= 0) arr[idx] = JSON.parse(JSON.stringify(p));
    };
    syncCopy(club.squad);
    syncCopy(this.state.persistentSquad);
    syncCopy(this.state.clubRoster);
    return { ok: true, mode, player: p, traitId };
  }

  public trainPlayer(
    playerId: string,
    focus: 'auto' | 'attack' | 'playmake' | 'defense' | 'fitness' = 'auto'
  ): { ok: boolean; player?: DraftPlayer; oldCA?: number; newCA?: number; gainedText?: string; awakenedTrait?: string; promotedTrait?: string; reason?: string } {
    const quota = this.getClubTrainQuota();
    if (quota.used >= quota.max) {
      return { ok: false, reason: t('lm.train.err_quota', { used: quota.used, max: quota.max }) };
    }
    this.state.seasonTrainedIds = this.state.seasonTrainedIds ?? [];
    const trainedCount = this.state.seasonTrainedIds.filter(id => id === playerId).length;
    if (trainedCount >= 3) {
      return { ok: false, reason: t('lm.train.err_player_max', { n: trainedCount }) };
    }
    const club = this.getUserClub();
    const roster = this.getClubRoster();
    const p = club.squad.find(x => x.id === playerId) ?? roster.find(x => x.id === playerId);
    if (!p) return { ok: false, reason: t('lm.squad.err_no_player') };
    this.ensurePlayerSnapshot(p);
    const pa = p.pa ?? computeInitialPA(p.ca, p.age ?? 24, (p.age ?? 24) <= 19);
    p.pa = pa;
    if (p.ca >= pa) return { ok: false, reason: t('lm.train.err_pa_max', { pa }) };
    if (!this.spendClubFunds(quota.cost)) {
      return { ok: false, reason: t('lm.deck.err_funds', { amt: formatAmount(quota.cost) }) };
    }

    const oldCA = p.ca;
    this.state.seasonClubTrainCount = quota.used + 1;
    const clamp = (v: number) => Math.min(99, v);

    let mode = focus;
    if (mode === 'auto') {
      if (p.role === 'GK' || ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p.role)) mode = 'defense';
      else if (['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.role)) mode = 'playmake';
      else mode = 'attack';
    }

    let gainedText = '';
    if (p.role === 'GK' && mode === 'defense') {
      p.attributes.goalkeeping = clamp(p.attributes.goalkeeping + 2);
      p.attributes.positioning = clamp(p.attributes.positioning + 2);
      p.attributes.composure = clamp(p.attributes.composure + 2);
      gainedText = t('lm.train.gain_gk');
    } else if (mode === 'defense') {
      p.attributes.defending = clamp(p.attributes.defending + 2);
      p.attributes.strength = clamp(p.attributes.strength + 2);
      p.attributes.positioning = clamp(p.attributes.positioning + 1);
      gainedText = t('lm.train.gain_def');
    } else if (mode === 'playmake') {
      p.attributes.passing = clamp(p.attributes.passing + 2);
      p.attributes.dribbling = clamp(p.attributes.dribbling + 2);
      p.attributes.composure = clamp(p.attributes.composure + 1);
      gainedText = t('lm.train.gain_mid');
    } else if (mode === 'fitness') {
      p.attributes.pace = clamp(p.attributes.pace + 2);
      p.attributes.stamina = clamp(p.attributes.stamina + 2);
      gainedText = t('lm.train.gain_fit');
    } else {
      p.attributes.shooting = clamp(p.attributes.shooting + 2);
      p.attributes.composure = clamp(p.attributes.composure + 2);
      p.attributes.dribbling = clamp(p.attributes.dribbling + 1);
      gainedText = t('lm.train.gain_att');
    }

    p.ca = Math.min(pa, computeWeightedCA(p.role, p.attributes));
    p.marketValue = calcTransferValue(p);
    const { awakened, promoted } = this.checkAndAwakenTraits(p);
    this.state.seasonTrainedIds.push(playerId);

    const syncCopy = (arr?: DraftPlayer[]) => {
      const idx = arr?.findIndex(x => x.id === playerId) ?? -1;
      if (arr && idx >= 0) arr[idx] = JSON.parse(JSON.stringify(p));
    };
    syncCopy(club.squad);
    syncCopy(this.state.persistentSquad);
    syncCopy(this.state.clubRoster);
    return { ok: true, player: p, oldCA, newCA: p.ca, gainedText, awakenedTrait: awakened, promotedTrait: promoted };
  }

  // ==================== 2.5 俱乐部 26 人常驻大名单与 16 人出战注册 ====================

  public getClubRoster(): DraftPlayer[] {
    if (!this.state.clubRoster) {
      this.state.clubRoster = [];
    }
    return this.state.clubRoster;
  }

  /**
   * 判断当前是否有正在进行的赛季（常规赛/Re-Draft/季后赛/已开选秀）
   * 赛季进行中必须锁死俱乐部大名单，禁止休赛期外的招募、改名额或重开赛季
   */
  public isSeasonInProgress(): boolean {
    const ph = this.state.phase;
    if (ph === 'REGULAR_SEASON' || ph === 'RE_DRAFT' || ph === 'PLAYOFF_SEMI' || ph === 'PLAYOFF_FINAL') {
      return true;
    }
    if (ph === 'INIT_DRAFT') {
      const uc = this.getUserClub();
      return uc.squad.length > 0 || (this.state.seasonNumber ?? 1) > 1;
    }
    return false;
  }

  public getRosterRefreshesRemaining(): number {
    if (this.state.rosterRefreshesRemaining === undefined) {
      this.state.rosterRefreshesRemaining = 3 + (this.getMetaLevels().scout ?? 0);
    }
    return this.state.rosterRefreshesRemaining;
  }

  public consumeRosterRefresh(): { ok: boolean; remaining: number; reason?: string } {
    if (this.isSeasonInProgress()) {
      return { ok: false, remaining: this.getRosterRefreshesRemaining(), reason: t('lm.roster.err_locked') };
    }
    const rem = this.getRosterRefreshesRemaining();
    if (rem <= 0) {
      return { ok: false, remaining: 0, reason: t('lm.roster.err_no_refresh') };
    }
    this.state.rosterRefreshesRemaining = rem - 1;
    return { ok: true, remaining: this.state.rosterRefreshesRemaining };
  }

  public getRosterSelectedIds(): string[] {
    const roster = this.getClubRoster();
    const rosterIds = new Set(roster.map(p => p.id));
    this.state.rosterSelectedIds = (this.state.rosterSelectedIds ?? []).filter(id => rosterIds.has(id)).slice(0, SEASON_SQUAD_SIZE);
    if (this.state.rosterSelectedIds.length === 0 && roster.length >= SEASON_SQUAD_SIZE) {
      this.autoSelectSeason16FromRoster();
    }
    return this.state.rosterSelectedIds;
  }

  public autoSelectSeason16FromRoster(): string[] {
    if (this.isSeasonInProgress()) {
      return this.getRosterSelectedIds();
    }
    const roster = [...this.getClubRoster()].sort((a, b) => b.ca - a.ca);
    const chosen: DraftPlayer[] = [];
    const pick = (pred: (p: DraftPlayer) => boolean, limit: number) => {
      for (const p of roster) {
        if (chosen.length >= SEASON_SQUAD_SIZE) break;
        if (chosen.some(c => c.id === p.id)) continue;
        if (pred(p)) {
          chosen.push(p);
          if (chosen.filter(pred).length >= limit) break;
        }
      }
    };
    pick(p => p.role === 'GK', 3);
    pick(p => ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p.role), 8);
    pick(p => ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.role), 8);
    pick(p => ['LW', 'RW', 'ST'].includes(p.role), 7);
    for (const p of roster) {
      if (chosen.length >= SEASON_SQUAD_SIZE) break;
      if (!chosen.some(c => c.id === p.id)) chosen.push(p);
    }
    this.state.rosterSelectedIds = chosen.map(p => p.id);
    return this.state.rosterSelectedIds;
  }

  public toggleRosterSelection(playerId: string): { ok: boolean; selected?: boolean; reason?: string } {
    if (this.isSeasonInProgress()) {
      return { ok: false, reason: t('lm.roster.err_locked_adjust') };
    }
    const roster = this.getClubRoster();
    if (!roster.some(p => p.id === playerId)) return { ok: false, reason: t('lm.roster.err_not_in') };
    const ids = this.getRosterSelectedIds();
    const idx = ids.indexOf(playerId);
    if (idx >= 0) {
      ids.splice(idx, 1);
      return { ok: true, selected: false };
    }
    if (ids.length >= SEASON_SQUAD_SIZE) {
      return { ok: false, reason: t('lm.roster.err_reg_full', { max: SEASON_SQUAD_SIZE }) };
    }
    ids.push(playerId);
    return { ok: true, selected: true };
  }

  public addCandidateToClubRoster(player: DraftPlayer): { ok: boolean; reason?: string } {
    if (this.isSeasonInProgress()) {
      return { ok: false, reason: t('lm.roster.err_locked_sign') };
    }
    const roster = this.getClubRoster();
    if (roster.length >= MAX_CLUB_ROSTER) {
      return { ok: false, reason: t('lm.roster.err_cap_full', { max: MAX_CLUB_ROSTER }) };
    }
    if (roster.some(p => p.id === player.id)) {
      return { ok: false, reason: t('lm.roster.err_dup') };
    }
    roster.push(JSON.parse(JSON.stringify(player)));
    if (roster.length === SEASON_SQUAD_SIZE) {
      this.autoSelectSeason16FromRoster();
    }
    return { ok: true };
  }

  public autoFillClubRoster26(): { added: number; reason?: string } {
    if ((this.state.seasonNumber ?? 1) > 1) {
      return { added: 0, reason: t('lm.roster.err_s1_only') };
    }
    if (this.isSeasonInProgress()) {
      return { added: 0, reason: t('lm.roster.err_in_season_fill') };
    }
    const roster = this.getClubRoster();
    const meta = this.getMetaLevels();
    const tier = this.state.currentTier ?? 7;
    const tierBase = 38 + (7 - Math.max(1, Math.min(7, tier))) * 6;
    const minBand = tierBase + meta.scout;
    const maxBand = tierBase + 14 + meta.scout;
    let added = 0;
    const pool = generateShuffleSet(60, minBand, maxBand).sort((a, b) => b.ca - a.ca);

    const ensureRoleCount = (pred: (p: DraftPlayer) => boolean, target: number) => {
      while (roster.length < MAX_CLUB_ROSTER && roster.filter(pred).length < target) {
        const idx = pool.findIndex(pred);
        if (idx < 0) break;
        roster.push(pool.splice(idx, 1)[0]);
        added++;
      }
    };
    ensureRoleCount(p => p.role === 'GK', 4);
    ensureRoleCount(p => ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p.role), 13);
    ensureRoleCount(p => ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.role), 13);
    ensureRoleCount(p => ['LW', 'RW', 'ST'].includes(p.role), 10);

    while (roster.length < MAX_CLUB_ROSTER) {
      const extra = pool.shift() ?? generateShuffleSet(1, minBand, maxBand)[0];
      roster.push(extra);
      added++;
    }
    this.autoSelectSeason16FromRoster();
    return { added };
  }

  public startSeasonFromRoster(opts?: NewSeasonOptions): { ok: boolean; reason?: string } {
    if (this.isSeasonInProgress()) {
      return { ok: false, reason: t('lm.roster.err_in_progress') };
    }
    const roster = this.getClubRoster();
    if (roster.length < SEASON_SQUAD_SIZE) {
      return { ok: false, reason: t('lm.roster.err_short', { max: SEASON_SQUAD_SIZE }) };
    }
    const selIds = this.getRosterSelectedIds();
    const selectedPlayers = selIds.length === SEASON_SQUAD_SIZE
      ? selIds.map(id => roster.find(p => p.id === id)).filter((p): p is DraftPlayer => !!p)
      : roster.slice(0, SEASON_SQUAD_SIZE);
    if (!selectedPlayers.some(p => p.role === 'GK')) {
      return { ok: false, reason: t('lm.roster.err_reg_gk') };
    }
    this.state.persistentSquad = JSON.parse(JSON.stringify(selectedPlayers));
    const club = this.getUserClub();
    this.startNewSeason(
      opts ?? {
        clubId: club.id,
        customName: club.name,
        primaryColor: club.primaryColor,
        secondaryColor: club.secondaryColor,
        formation: club.formation,
        style: club.style,
      },
      club.formation,
      club.style,
      true
    );
    return { ok: true };
  }

  /**
   * 赛季末新秀处理：若 26 人大名单未满则直接补充入队，若已达 26 人上限则一对一替换
   */
  public recruitSeasonRewardToRoster(rewardPlayerId: string, replacePlayerId?: string): { ok: boolean; mode?: 'added' | 'replaced'; reason?: string } {
    if (this.state.phase !== 'SEASON_END' || !this.state.seasonRewardDrafts) {
      return { ok: false, reason: t('lm.roster.err_not_end') };
    }
    const rIdx = this.state.seasonRewardDrafts.findIndex(p => p.id === rewardPlayerId);
    if (rIdx < 0) return { ok: false, reason: t('lm.roster.err_no_reward_p') };

    const roster = this.getClubRoster();
    if (roster.length < MAX_CLUB_ROSTER && !replacePlayerId) {
      const [incoming] = this.state.seasonRewardDrafts.splice(rIdx, 1);
      incoming.isNewSigning = true;
      roster.push(incoming);
      return { ok: true, mode: 'added' };
    }

    if (!replacePlayerId) {
      return { ok: false, reason: t('lm.roster.err_full_replace', { max: MAX_CLUB_ROSTER }) };
    }
    const oIdx = roster.findIndex(p => p.id === replacePlayerId);
    if (oIdx < 0) return { ok: false, reason: t('lm.roster.err_no_replace') };

    const [incoming] = this.state.seasonRewardDrafts.splice(rIdx, 1);
    incoming.isNewSigning = true;
    roster[oIdx] = incoming;

    // 若同时在当前赛季 16 人阵容中，同步更新
    const club = this.getUserClub();
    const cIdx = club.squad.findIndex(p => p.id === replacePlayerId);
    if (cIdx >= 0) {
      club.squad[cIdx] = incoming;
      const sIdx = club.starterIds.indexOf(replacePlayerId);
      if (sIdx >= 0) club.starterIds[sIdx] = incoming.id;
    }
    this.state.persistentSquad = JSON.parse(JSON.stringify(club.squad));
    return { ok: true, mode: 'replaced' };
  }

  /**
   * 赛季末新老球员交换：用赛季奖励新秀替换队内一名老球员并持久化
   */
  public swapSeasonRewardPlayer(oldPlayerId: string, rewardPlayerId: string): { ok: boolean; reason?: string } {
    if (this.state.phase !== 'SEASON_END' || !this.state.seasonRewardDrafts) {
      return { ok: false, reason: t('lm.roster.err_not_swap') };
    }
    const rIdx = this.state.seasonRewardDrafts.findIndex(p => p.id === rewardPlayerId);
    if (rIdx < 0) return { ok: false, reason: t('lm.roster.err_no_reward_p') };
    const club = this.getUserClub();
    const oIdx = club.squad.findIndex(p => p.id === oldPlayerId);
    if (oIdx < 0) return { ok: false, reason: t('lm.roster.err_no_club_p') };

    const [incoming] = this.state.seasonRewardDrafts.splice(rIdx, 1);
    incoming.isNewSigning = true;
    club.squad[oIdx] = incoming;
    const sIdx = club.starterIds.indexOf(oldPlayerId);
    if (sIdx >= 0) club.starterIds[sIdx] = incoming.id;
    this.state.persistentSquad = JSON.parse(JSON.stringify(club.squad));
    return { ok: true };
  }

  // ==================== 3. 比赛驱动与轮次推进 ====================

  private buildTeamSetup(club: LeagueClub, opponentClubId?: string): TeamSetup {
    this.replaceUnavailableStarters(club);
    const squadMap = new Map(club.squad.map(p => [p.id, p]));
    let starters = club.starterIds
      .map(id => squadMap.get(id))
      .filter((p): p is DraftPlayer => !!p && (p.suspendedRounds ?? 0) <= 0 && (p.injuredRounds ?? 0) <= 0);

    if (starters.length < 11) {
      club.starterIds = autoSelectStarters(club.squad, club.formation);
      starters = club.starterIds.map(id => squadMap.get(id)!).filter(Boolean);
    }

    const meta = club.isUser ? this.getMetaLevels() : null;
    const mastery = club.isUser ? this.getTacticalMastery() : null;
    const formLv = mastery ? getFormationMasteryInfo(club.formation, mastery.formations[club.formation] ?? 0).level : 1;
    const styleLv = mastery ? getStyleMasteryInfo(club.style, mastery.styles[club.style] ?? 0).level : 1;
    const synergy = computePerkSynergies(club.perks);
    const storyline = club.isUser ? this.state.storyline : undefined;
    const standings = storyline?.id === 'underdog' ? this.getStandings() : null;
    const oppInTop4 = !!(standings && opponentClubId && standings.slice(0, 4).some(r => r.clubId === opponentClubId));
    const isRevengeMatch = !!(storyline?.id === 'revenge' && opponentClubId && storyline.rivalClubId === opponentClubId);
    const clampAttr = (v: number) => Math.max(25, Math.min(99, v));

    // 叠加多位置适应度 + Rogue 词条 + 协同/反噬 + 故事线 + Meta 天赋 + 阵型/战术熟练度
    const formSlots = FORMATIONS[club.formation];
    const players: PlayerInput[] = starters.map((p, idx) => {
      const attrs: PlayerAttributes = { ...p.attributes };
      const slotRole = formSlots[idx]?.role ?? p.role;
      const isNatural = p.role === slotRole;
      const isSecondary = !isNatural && (p.secondaryRoles?.includes(slotRole) ?? false);
      if (!isNatural) {
        if (isSecondary) {
          attrs.positioning = clampAttr(attrs.positioning - 2);
        } else {
          attrs.positioning = clampAttr(attrs.positioning - 8);
          attrs.composure = clampAttr(attrs.composure - 6);
          attrs.passing = clampAttr(attrs.passing - 5);
          attrs.defending = clampAttr(attrs.defending - 5);
        }
      }
      if (meta) {
        if (meta.training_ground > 0) {
          attrs.passing = clampAttr(attrs.passing + Math.min(3, Math.ceil(meta.training_ground / 2)));
          attrs.shooting = clampAttr(attrs.shooting + Math.min(3, Math.ceil(meta.training_ground / 2)));
          if (meta.training_ground >= 3) attrs.defending = clampAttr(attrs.defending + Math.min(2, Math.floor(meta.training_ground / 3)));
        }
        if (meta.medical > 0) {
          attrs.stamina = clampAttr(attrs.stamina + Math.min(3, Math.ceil(meta.medical / 2)) * 3);
          if (meta.medical >= 2) attrs.pace = clampAttr(attrs.pace + Math.min(2, Math.floor(meta.medical / 3)));
        }
      }
      // 阵型熟练度 Lv.2 / Lv.3 加成
      const defSys = getDefenseSystem(club.formation);
      if (formLv >= 2) {
        if (defSys === '4-back') {
          if (['LW', 'RW', 'CM', 'CAM', 'ST'].includes(p.role)) { attrs.passing = clampAttr(attrs.passing + 2); attrs.pace = clampAttr(attrs.pace + 2); }
        } else if (defSys === '3-back') {
          if (['LWB', 'RWB', 'CM', 'CDM', 'CAM'].includes(p.role)) { attrs.pace = clampAttr(attrs.pace + 3); attrs.stamina = clampAttr(attrs.stamina + 4); }
        } else {
          if (['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p.role)) attrs.defending = clampAttr(attrs.defending + 3);
          if (p.role === 'GK') attrs.goalkeeping = clampAttr(attrs.goalkeeping + 2);
        }
      }
      if (formLv >= 3) {
        attrs.positioning = clampAttr(attrs.positioning + 2);
        attrs.composure = clampAttr(attrs.composure + 2);
        if (defSys === '4-back') attrs.shooting = clampAttr(attrs.shooting + 2);
        else attrs.defending = clampAttr(attrs.defending + 2);
      }
      // 战术风格熟练度 Lv.2 / Lv.3 加成
      if (styleLv >= 2) {
        if (club.style === 'tiki_taka') { attrs.passing = clampAttr(attrs.passing + 3); attrs.dribbling = clampAttr(attrs.dribbling + 2); }
        else if (club.style === 'gegenpress') { attrs.pace = clampAttr(attrs.pace + 2); attrs.defending = clampAttr(attrs.defending + 2); attrs.stamina = clampAttr(attrs.stamina + 3); }
        else if (club.style === 'wing_play') { attrs.pace = clampAttr(attrs.pace + 3); attrs.passing = clampAttr(attrs.passing + 2); }
        else if (club.style === 'counter') { attrs.pace = clampAttr(attrs.pace + 3); attrs.composure = clampAttr(attrs.composure + 2); }
        else if (club.style === 'park_bus') { attrs.defending = clampAttr(attrs.defending + 3); if (p.role === 'GK') attrs.goalkeeping = clampAttr(attrs.goalkeeping + 3); }
        else { attrs.passing = clampAttr(attrs.passing + 2); attrs.positioning = clampAttr(attrs.positioning + 2); }
      }
      if (styleLv >= 3) {
        if (club.style === 'tiki_taka') { attrs.composure = clampAttr(attrs.composure + 3); attrs.stamina = clampAttr(attrs.stamina + 4); }
        else if (club.style === 'gegenpress' || club.style === 'wing_play') { attrs.shooting = clampAttr(attrs.shooting + 3); attrs.pace = clampAttr(attrs.pace + 1); }
        else if (club.style === 'counter') { attrs.shooting = clampAttr(attrs.shooting + 4); }
        else if (club.style === 'park_bus') { attrs.defending = clampAttr(attrs.defending + 2); attrs.stamina = clampAttr(attrs.stamina + 4); }
        else { attrs.shooting = clampAttr(attrs.shooting + 2); attrs.defending = clampAttr(attrs.defending + 2); }
      }
      for (const perk of club.perks) {
        if (perk.effect.passingBonus) attrs.passing = clampAttr(attrs.passing + perk.effect.passingBonus);
        if (perk.effect.shootingBonus) attrs.shooting = clampAttr(attrs.shooting + perk.effect.shootingBonus);
        if (perk.effect.defendingBonus) attrs.defending = clampAttr(attrs.defending + perk.effect.defendingBonus);
        if (perk.effect.paceBonus) attrs.pace = clampAttr(attrs.pace + perk.effect.paceBonus);
        if (perk.effect.staminaBonus) attrs.stamina = clampAttr(attrs.stamina + perk.effect.staminaBonus);
        if (perk.effect.goalkeepingBonus && p.role === 'GK') {
          attrs.goalkeeping = clampAttr(attrs.goalkeeping + perk.effect.goalkeepingBonus);
        }
        if (perk.effect.dribblingBonus) attrs.dribbling = clampAttr(attrs.dribbling + perk.effect.dribblingBonus);
        if (perk.effect.composureBonus) attrs.composure = clampAttr(attrs.composure + perk.effect.composureBonus);
        if (perk.effect.strengthBonus) attrs.strength = clampAttr(attrs.strength + perk.effect.strengthBonus);
        if (perk.effect.positioningBonus) attrs.positioning = clampAttr(attrs.positioning + perk.effect.positioningBonus);
      }
      // 赛后肉鸽/记忆事件限时 3 轮属性爆发与枷锁
      for (const tb of p.tempAttrBuffs ?? []) {
        if (tb.remainingRounds <= 0 || !tb.attr || !tb.delta) continue;
        attrs[tb.attr] = clampAttr(attrs[tb.attr] + tb.delta);
      }
      // 战术技能网已点亮节点永久加成（单维被动上限 +12，防止 124 节点无限膨胀）
      if (club.isUser) {
        const webUnlocked = this.getSkillWebUnlocked();
        const swDelta: Partial<Record<keyof PlayerAttributes, number>> = {};
        for (const nid of webUnlocked) {
          const node = SKILL_WEB_NODES.find(n => n.id === nid);
          if (!node) continue;
          if (node.targetRoles && !node.targetRoles.includes(p.role)) continue;
          const mul = isNodeResonating(node, club.formation, club.style) ? 2 : 1;
          const ef = node.effect;
          const addSw = (k: keyof PlayerAttributes, val?: number) => {
            if (val) swDelta[k] = (swDelta[k] ?? 0) + val * mul;
          };
          addSw('passing', ef.passing);
          addSw('shooting', ef.shooting);
          addSw('dribbling', ef.dribbling);
          addSw('pace', ef.pace);
          addSw('defending', ef.defending);
          addSw('positioning', ef.positioning);
          addSw('composure', ef.composure);
          addSw('stamina', ef.stamina);
          addSw('strength', ef.strength);
          if (p.role === 'GK') addSw('goalkeeping', ef.goalkeeping);
        }
        for (const k of Object.keys(swDelta) as Array<keyof PlayerAttributes>) {
          const capped = Math.min(12, swDelta[k] ?? 0);
          attrs[k] = clampAttr(attrs[k] + capped);
        }
      }

      // Perk 协同与反噬
      attrs.shooting = clampAttr(attrs.shooting + synergy.shootingDelta);
      attrs.passing = clampAttr(attrs.passing + synergy.passingDelta);
      attrs.defending = clampAttr(attrs.defending + synergy.defendingDelta);
      attrs.pace = clampAttr(attrs.pace + synergy.paceDelta);
      attrs.stamina = clampAttr(attrs.stamina + synergy.staminaDelta);
      attrs.dribbling = clampAttr(attrs.dribbling + synergy.dribblingDelta);
      attrs.composure = clampAttr(attrs.composure + synergy.composureDelta);
      attrs.positioning = clampAttr(attrs.positioning + synergy.positioningDelta);
      if (p.role === 'GK') {
        attrs.goalkeeping = clampAttr(attrs.goalkeeping + synergy.goalkeepingDelta);
      }

      // 已觉醒隐藏特质的常驻战力增益
      const pTraits = p.traits ?? [];
      if (pTraits.includes(TRAIT_ID.COMEBACK_KING)) { attrs.shooting = clampAttr(attrs.shooting + 3); attrs.composure = clampAttr(attrs.composure + 4); }
      if (pTraits.includes(TRAIT_ID.BIG_GAME)) { attrs.shooting = clampAttr(attrs.shooting + 4); attrs.composure = clampAttr(attrs.composure + 4); }
      if (pTraits.includes(TRAIT_ID.FAST_STARTER)) { attrs.pace = clampAttr(attrs.pace + 4); attrs.shooting = clampAttr(attrs.shooting + 3); }
      if (pTraits.includes(TRAIT_ID.SCREAMER_HUNTER)) { attrs.shooting = clampAttr(attrs.shooting + 4); }
      if (pTraits.includes(TRAIT_ID.BRICK_WALL_GK) && p.role === 'GK') { attrs.goalkeeping = clampAttr(attrs.goalkeeping + 5); }
      if (pTraits.includes(TRAIT_ID.AERIAL_TITAN)) { attrs.strength = clampAttr(attrs.strength + 5); attrs.shooting = clampAttr(attrs.shooting + 3); }
      if (pTraits.includes(TRAIT_ID.BOX_SWEEPER)) { attrs.defending = clampAttr(attrs.defending + 4); attrs.positioning = clampAttr(attrs.positioning + 3); }
      if (pTraits.includes(TRAIT_ID.PASS_MACHINE)) { attrs.passing = clampAttr(attrs.passing + 4); attrs.composure = clampAttr(attrs.composure + 3); }
      if (pTraits.includes(TRAIT_ID.IRON_WARRIOR)) { attrs.strength = clampAttr(attrs.strength + 4); attrs.stamina = clampAttr(attrs.stamina + 4); }
      if (pTraits.includes(TRAIT_ID.ASSIST_MAESTRO)) { attrs.passing = clampAttr(attrs.passing + 4); attrs.dribbling = clampAttr(attrs.dribbling + 3); }

      // 赛季故事线加成
      if (oppInTop4) {
        attrs.pace = clampAttr(attrs.pace + 4);
        attrs.composure = clampAttr(attrs.composure + 4);
      }
      if (isRevengeMatch) {
        attrs.shooting = clampAttr(attrs.shooting + 5);
        attrs.defending = clampAttr(attrs.defending + 5);
      }
      if (storyline?.id === 'veteran' && p.age >= 28) {
        attrs.passing = clampAttr(attrs.passing + 4);
        attrs.shooting = clampAttr(attrs.shooting + 4);
        attrs.defending = clampAttr(attrs.defending + 4);
        attrs.composure = clampAttr(attrs.composure + 4);
      }

      // 球员士气加成（高昂 +2 传射冷静，低迷 -2）
      if (p.morale === 'high') {
        attrs.passing = clampAttr(attrs.passing + 2);
        attrs.shooting = clampAttr(attrs.shooting + 2);
        attrs.composure = clampAttr(attrs.composure + 2);
      } else if (p.morale === 'low') {
        attrs.passing = clampAttr(attrs.passing - 2);
        attrs.shooting = clampAttr(attrs.shooting - 2);
        attrs.composure = clampAttr(attrs.composure - 2);
      }

      // 赛间整备（玩家谈话、轻训练与抓破绽）对下一场的即时加成
      if (club.isUser && this.state.interMatchPrep?.nextMatchBuff) {
        const buff = this.state.interMatchPrep.nextMatchBuff;
        if (!buff.playerId || buff.playerId === p.id) {
          if (buff.passingBonus) attrs.passing = clampAttr(attrs.passing + buff.passingBonus);
          if (buff.shootingBonus) attrs.shooting = clampAttr(attrs.shooting + buff.shootingBonus);
          if (buff.composureBonus) attrs.composure = clampAttr(attrs.composure + buff.composureBonus);
          if (buff.defendingBonus) attrs.defending = clampAttr(attrs.defending + buff.defendingBonus);
          if (buff.paceBonus) attrs.pace = clampAttr(attrs.pace + buff.paceBonus);
        }
      }

      // 赛前 11v11 战术推演：我方单人加固（100% 稳健兑现本场单人定向增益）
      if (club.isUser && this.state.interMatchPrep?.matchupIntel?.tacticalReinforces?.length) {
        const re = this.state.interMatchPrep.matchupIntel.tacticalReinforces.find(r => r.playerId === p.id);
        if (re) {
          if (re.line === 'DEF') {
            if (p.role === 'GK') attrs.goalkeeping = clampAttr(attrs.goalkeeping + 2);
            else attrs.defending = clampAttr(attrs.defending + 2);
          } else if (re.line === 'MID') {
            attrs.passing = clampAttr(attrs.passing + 2);
          } else {
            attrs.shooting = clampAttr(attrs.shooting + 2);
            attrs.pace = clampAttr(attrs.pace + 1);
          }
        }
      }

      // L3 静态总加成软上限（+15 以内全额生效，超过部分按 0.5 折算，总增益封顶 +24）
      if (club.isUser) {
        for (const k of Object.keys(attrs) as Array<keyof PlayerAttributes>) {
          const baseVal = p.attributes[k];
          const delta = attrs[k] - baseVal;
          if (delta > 15) {
            const softDelta = Math.min(24, 15 + Math.round((delta - 15) * 0.5));
            attrs[k] = clampAttr(baseVal + softDelta);
          }
        }
      } else {
        // L3 分级 AI 战术素养补正（第 7~6 级 +0，第 5~1 级逐级提升 +2 ~ +10）
        const curTier = this.state.currentTier ?? 7;
        const aiTierBonus = curTier <= 5 ? (6 - curTier) * 2 : 0;
        if (aiTierBonus > 0) {
          attrs.passing = clampAttr(attrs.passing + aiTierBonus);
          attrs.shooting = clampAttr(attrs.shooting + aiTierBonus);
          attrs.defending = clampAttr(attrs.defending + aiTierBonus);
          attrs.positioning = clampAttr(attrs.positioning + aiTierBonus);
          attrs.composure = clampAttr(attrs.composure + aiTierBonus);
          if (p.role === 'GK') attrs.goalkeeping = clampAttr(attrs.goalkeeping + aiTierBonus);
        }

        // 赛前侦查/磁力黑板破绽减益（针对对手弱点位置/全队削弱对应属性）
        const scoutIntel = this.state.interMatchPrep?.matchupIntel;
        if (
          scoutIntel?.oppClubId === club.id &&
          scoutIntel.spotCorrect &&
          (scoutIntel.boardLocked || (scoutIntel.chosenRewardKind ?? 'buff_debuff') === 'buff_debuff') &&
          scoutIntel.activeDebuff
        ) {
          const db = scoutIntel.activeDebuff;
          const pLine =
            p.role === 'GK'
              ? 'GK'
              : ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p.role)
              ? 'DEF'
              : ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.role)
              ? 'MID'
              : 'ATT';
          if (db.targetLine === 'ALL' || db.targetLine === pLine) {
            const famVal = scoutIntel.familiarity ?? 0;
            const famExtra = famVal >= 75 ? 2 : famVal >= 45 ? 1 : 0;
            if (db.pacePenalty) attrs.pace = clampAttr(attrs.pace - (db.pacePenalty + famExtra));
            if (db.defendingPenalty) attrs.defending = clampAttr(attrs.defending - (db.defendingPenalty + famExtra));
            if (db.composurePenalty) attrs.composure = clampAttr(attrs.composure - (db.composurePenalty + famExtra));
            if (db.goalkeepingPenalty && p.role === 'GK') {
              attrs.goalkeeping = clampAttr(attrs.goalkeeping - (db.goalkeepingPenalty + famExtra));
            }
            if (db.passingPenalty) attrs.passing = clampAttr(attrs.passing - (db.passingPenalty + famExtra));
            if (db.shootingPenalty) attrs.shooting = clampAttr(attrs.shooting - (db.shootingPenalty + famExtra));
          }
        }
      }

      const mergedTraits = p.traits ? [...p.traits] : [];
      const mergedGold = p.goldTraits ? [...p.goldTraits] : [];
      const mergedSilver = p.silverTraits ? [...p.silverTraits] : [];
      for (const tt of p.tempTraits ?? []) {
        if (tt.remainingMatches <= 0) continue;
        if (!mergedTraits.includes(tt.trait)) mergedTraits.push(tt.trait);
        if (tt.tier === 'gold') {
          if (!mergedGold.includes(tt.trait)) mergedGold.push(tt.trait);
        } else if (!mergedSilver.includes(tt.trait) && !mergedGold.includes(tt.trait)) {
          mergedSilver.push(tt.trait);
        }
      }

      return {
        id: p.id,
        name: getPlayerDisplayName(p),
        role: p.role,
        shirtNumber: p.shirtNumber,
        attributes: attrs,
        traits: mergedTraits,
        goldTraits: mergedGold,
        silverTraits: mergedSilver,
        hiddenTrait: p.hiddenTrait,
        fitness: club.isUser ? p.fitness : 100,
        strainWarning: club.isUser ? p.strainWarning : false,
        isCaptain: p.id === this.getCaptainId(club),
        formationFamiliarity: club.isUser ? this.getPlayerFamiliarity(p, club.formation) : undefined,
        secondaryRoles: p.secondaryRoles ? [...p.secondaryRoles] : [],
        pa: p.pa,
        isStarred: !!p.isStarred,
      };
    });

    const starterSet = new Set(club.starterIds);
    const subs: PlayerInput[] = club.squad
      .filter(p => !starterSet.has(p.id) && (p.suspendedRounds ?? 0) <= 0 && (p.injuredRounds ?? 0) <= 0)
      .map(p => {
        const sTraits = p.traits ? [...p.traits] : [];
        const sGold = p.goldTraits ? [...p.goldTraits] : [];
        const sSilver = p.silverTraits ? [...p.silverTraits] : [];
        for (const tt of p.tempTraits ?? []) {
          if (tt.remainingMatches <= 0) continue;
          if (!sTraits.includes(tt.trait)) sTraits.push(tt.trait);
          if (tt.tier === 'gold') {
            if (!sGold.includes(tt.trait)) sGold.push(tt.trait);
          } else if (!sSilver.includes(tt.trait) && !sGold.includes(tt.trait)) {
            sSilver.push(tt.trait);
          }
        }
        return {
          id: p.id,
          name: getPlayerDisplayName(p),
          role: p.role,
          shirtNumber: p.shirtNumber,
          attributes: { ...p.attributes },
          traits: sTraits,
          goldTraits: sGold,
          silverTraits: sSilver,
          hiddenTrait: p.hiddenTrait,
          fitness: club.isUser ? p.fitness : 100,
          strainWarning: club.isUser ? p.strainWarning : false,
          isCaptain: p.id === this.getCaptainId(club),
          formationFamiliarity: club.isUser ? this.getPlayerFamiliarity(p, club.formation) : undefined,
          secondaryRoles: p.secondaryRoles ? [...p.secondaryRoles] : [],
          pa: p.pa,
          isStarred: !!p.isStarred,
        };
      });

    const v6Payload = club.isUser
      ? compileAstrolabeToMatchSetup(this.getV6Astrolabe(), club.formation, club.style, this.getV6SeasonRogue())
      : null;
    if (v6Payload && v6Payload.lineStatDeltas.length > 0) {
      const lineOf = (r: PlayerInput['role']) =>
        r === 'GK' ? 'GK' : ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(r) ? 'DEF' : ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(r) ? 'MID' : 'ATT';
      for (const pl of players) {
        for (const sd of v6Payload.lineStatDeltas) {
          if (sd.targetLine && sd.targetLine !== 'ALL' && lineOf(pl.role) !== sd.targetLine) continue;
          if (sd.passing) pl.attributes.passing = clampAttr(pl.attributes.passing + sd.passing);
          if (sd.shooting) pl.attributes.shooting = clampAttr(pl.attributes.shooting + sd.shooting);
          if (sd.defending) pl.attributes.defending = clampAttr(pl.attributes.defending + sd.defending);
          if (sd.pace) pl.attributes.pace = clampAttr(pl.attributes.pace + sd.pace);
          if (sd.composure) pl.attributes.composure = clampAttr(pl.attributes.composure + sd.composure);
          if (sd.goalkeeping && pl.role === 'GK') pl.attributes.goalkeeping = clampAttr(pl.attributes.goalkeeping + sd.goalkeeping);
        }
      }
    }
    const tacticalMods = club.isUser
      ? { ...computeSkillWebMods(this.getSkillWebUnlocked(), club.formation, club.style), ...(v6Payload?.tacticalMods ?? {}) }
      : undefined;

    const curTier = this.state.currentTier ?? 7;
    const aiTierLv = !club.isUser && curTier <= 4 ? 5 - curTier : 0;
    const aiSquadAvgCA = club.squad.length > 0 ? club.squad.reduce((s, p) => s + p.ca, 0) / club.squad.length : 60;
    const aiIsContender = aiTierLv > 0 && aiSquadAvgCA >= getLeagueTierInfo(curTier).baseCA + 7;

    if (aiTierLv > 0) {
      // 隐藏对阵增幅（仅作用于 MatchEngine 计算，不改写 club.squad，UI 面板不可见且可突破 99 上限）
      const hiddenCap = 118;
      const clampHidden = (v: number) => Math.max(25, Math.min(hiddenCap, v));
      const hiddenBonus = aiTierLv * 2 + (aiIsContender ? (aiTierLv >= 4 ? 3 : aiTierLv >= 3 ? 2 : 1) : 0);
      for (const pl of players) {
        if (pl.role === 'GK') {
          pl.attributes.goalkeeping = clampHidden(pl.attributes.goalkeeping + hiddenBonus);
          pl.attributes.composure = clampHidden(pl.attributes.composure + Math.ceil(hiddenBonus * 0.8));
          pl.attributes.positioning = clampHidden(pl.attributes.positioning + Math.ceil(hiddenBonus * 0.8));
        } else {
          pl.attributes.passing = clampHidden(pl.attributes.passing + hiddenBonus);
          pl.attributes.shooting = clampHidden(pl.attributes.shooting + hiddenBonus);
          pl.attributes.dribbling = clampHidden(pl.attributes.dribbling + hiddenBonus);
          pl.attributes.pace = clampHidden(pl.attributes.pace + hiddenBonus);
          pl.attributes.defending = clampHidden(pl.attributes.defending + hiddenBonus);
          pl.attributes.positioning = clampHidden(pl.attributes.positioning + hiddenBonus);
          pl.attributes.composure = clampHidden(pl.attributes.composure + hiddenBonus);
          pl.attributes.strength = clampHidden(pl.attributes.strength + Math.ceil(hiddenBonus * 0.7));
        }
      }
    }

    // AI 球队难度滑块（100%~150%）：仅运行时缩放比赛快照，绝不污染 club.squad / leaguePyramid 存档
    if (!club.isUser && this.aiDifficultyPct > 100) {
      const mult = this.aiDifficultyPct / 100;
      const scaleLinear = (v: number) => Math.max(25, Math.round(v * mult));
      const scaleGuarded = (v: number, cap: number) => {
        const raw = v * mult;
        return raw <= 99 ? Math.max(25, Math.round(raw)) : Math.min(cap, Math.round(99 + (raw - 99) * 0.45));
      };
      for (const pl of [...players, ...subs]) {
        pl.attributes.passing = scaleLinear(pl.attributes.passing);
        pl.attributes.dribbling = scaleLinear(pl.attributes.dribbling);
        pl.attributes.strength = scaleLinear(pl.attributes.strength);
        pl.attributes.defending = scaleLinear(pl.attributes.defending);
        pl.attributes.positioning = scaleLinear(pl.attributes.positioning);
        pl.attributes.composure = scaleLinear(pl.attributes.composure);
        pl.attributes.stamina = scaleLinear(pl.attributes.stamina);
        pl.attributes.shooting = scaleGuarded(pl.attributes.shooting, 114);
        pl.attributes.goalkeeping = scaleGuarded(pl.attributes.goalkeeping, 114);
        pl.attributes.pace = scaleGuarded(pl.attributes.pace, 112);
      }
    }

    const aiSegmentCards: TeamSetup['aiSegmentCards'] = [];
    if (aiTierLv > 0) {
      const styleDirs = Object.values(V6_DIRECTIVE_MAP).filter(
        d => d.source === 'style' && d.style === club.style && d.route === 'steady'
      );
      if (styleDirs.length > 0) {
        const cardCount = aiTierLv + (aiIsContender ? 2 : 0);
        const mins = [2, 24, 48, 72, 12, 60].slice(0, cardCount).sort((a, b) => a - b);
        for (let i = 0; i < mins.length; i++) {
          const dirDef = styleDirs[i % styleDirs.length];
          aiSegmentCards.push({
            minute: mins[i],
            effect: {
              id: `ai_${dirDef.id}_${i}`,
              name: dirDef.name,
              durationMinutes: dirDef.durationMinutes,
              ...dirDef.baseEffect,
            },
          });
        }
      }
    }

    const spineBonus = club.isUser
      ? computeCentralSpineInfo(club, this.getChemistryLinks()).bonus
      : aiTierLv >= 4 ? 3 : aiTierLv >= 2 ? 2 : aiTierLv >= 1 ? 1 : 0;
    let teamFamAvg = aiTierLv > 0 ? Math.min(95, 62 + aiTierLv * 6 + (aiIsContender ? 4 : 0)) : 50;
    let teamChemAvg = aiTierLv > 0 ? Math.min(90, 44 + aiTierLv * 8 + (aiIsContender ? 6 : 0)) : 30;
    if (club.isUser) {
      teamFamAvg = players.length > 0
        ? Math.round(players.reduce((s, pl) => s + (pl.formationFamiliarity ?? 40), 0) / players.length)
        : 40;
      const chemSummary = this.getTacticsChemistrySummary();
      teamChemAvg = chemSummary.specs.length > 0
        ? Math.round(chemSummary.specs.reduce((s, sp) => s + sp.link.score, 0) / chemSummary.specs.length)
        : 30;
    }

    let userEquippedSkills = club.isUser
      ? (v6Payload && v6Payload.equippedSkills.length > 0 ? v6Payload.equippedSkills : this.getEquippedActiveSkills())
      : undefined;
    if (
      club.isUser &&
      userEquippedSkills &&
      userEquippedSkills.length > 0 &&
      this.state.interMatchPrep?.matchupIntel?.spotCorrect &&
      (this.state.interMatchPrep.matchupIntel.v6SkillOverclock || this.state.interMatchPrep.matchupIntel.chosenRewardKind === 'skill_overclock')
    ) {
      const counterStyles = this.state.interMatchPrep.matchupIntel.counterStyles ?? [];
      let matchedAny = false;
      userEquippedSkills = userEquippedSkills.map(sk => {
        if (sk.styleTag && counterStyles.includes(sk.styleTag)) {
          matchedAny = true;
          return {
            ...sk,
            effectiveRank: Math.min(5, (sk.effectiveRank ?? 1) + 1),
            firstTriggerFreeCd: true,
            scoutOverclocked: true,
          };
        }
        return sk;
      });
      if (!matchedAny) {
        userEquippedSkills[0] = {
          ...userEquippedSkills[0],
          effectiveRank: Math.min(5, (userEquippedSkills[0].effectiveRank ?? 1) + 1),
          firstTriggerFreeCd: true,
          scoutOverclocked: true,
        };
      }
    }

    let scoutExploit: ScoutExploitConfig | undefined;
    if (club.isUser) {
      const intel = this.state.interMatchPrep?.matchupIntel;
      const hitWeaknesses = (intel?.tacticalWeaknesses ?? []).filter(w => w.hit);
      if (intel && (!opponentClubId || intel.oppClubId === opponentClubId) && (intel.spotCorrect || hitWeaknesses.length > 0)) {
        const targetPlayerIds = Array.from(new Set(hitWeaknesses.map(w => w.playerId).filter(Boolean)));
        const lineSet = new Set<'GK' | 'DEF' | 'MID' | 'ATT'>();
        for (const w of hitWeaknesses) {
          lineSet.add(w.role === 'GK' ? 'GK' : w.line);
        }
        const debuffLine = intel.activeDebuff?.targetLine;
        if (debuffLine && debuffLine !== 'ALL') {
          lineSet.add(debuffLine);
        }
        let targetFlank: 'left' | 'center' | 'right' | undefined;
        const hitRoles = hitWeaknesses.map(w => w.role);
        const hitOppLeft = hitRoles.some(r => r === 'LB' || r === 'LWB' || r === 'LM' || r === 'LW');
        const hitOppRight = hitRoles.some(r => r === 'RB' || r === 'RWB' || r === 'RM' || r === 'RW');
        if (hitOppLeft && !hitOppRight) targetFlank = 'right';
        else if (hitOppRight && !hitOppLeft) targetFlank = 'left';
        else if (hitRoles.some(r => r === 'CB' || r === 'CDM' || r === 'CM' || r === 'CAM' || r === 'ST')) targetFlank = 'center';
        else if (debuffLine === 'DEF' || debuffLine === 'MID') targetFlank = 'center';

        const fam = intel.familiarity ?? 0;
        const famBonus = fam >= 75 ? 0.15 : fam >= 45 ? 0.08 : 0;
        const hitBonus = hitWeaknesses.length >= 2 ? 0.15 : 0;
        const potency = Math.min(1.3, Number((1.0 + famBonus + hitBonus).toFixed(2)));
        const label = intel.activeDebuff?.label || hitWeaknesses[0]?.weaknessTitle || t('lm.match.scout_exploit');
        scoutExploit = {
          targetPlayerIds,
          targetLines: Array.from(lineSet),
          targetFlank,
          label,
          potency,
        };
      }
    }

    const leagueTier = this.state.currentTier ?? 7;
    const styleFitDeltas: Record<string, { delta: number; keyAttrs: Array<keyof PlayerAttributes> }> = {};
    for (const pl of players) {
      const caEst = computeWeightedCA(pl.role, pl.attributes);
      const fit = computeStyleFitScore({ role: pl.role, ca: caEst, attributes: pl.attributes }, club.style, pl.role, leagueTier);
      if (fit.effectiveDelta !== 0) {
        styleFitDeltas[pl.id] = { delta: fit.effectiveDelta, keyAttrs: fit.keyAttrs };
      }
    }
    const goldenPairs: string[] = [];
    if (club.isUser) {
      const links = this.getChemistryLinks();
      for (let i = 0; i < players.length; i++) {
        for (let j = i + 1; j < players.length; j++) {
          const aId = players[i].id;
          const bId = players[j].id;
          const key = aId < bId ? `${aId}|${bId}` : `${bId}|${aId}`;
          if ((links[key]?.score ?? 0) >= 85) {
            goldenPairs.push(key);
          }
        }
      }
    }

    return {
      name: getClubDisplayName(club),
      formation: club.formation,
      style: club.style,
      players,
      subs,
      tacticalMods,
      centralSpineBonus: spineBonus,
      equippedSkills: userEquippedSkills,
      activeAspects: club.isUser ? this.getActiveLegendaryAspects() : undefined,
      perkSynergies: club.isUser ? this.getUserPerkSynergyFlags() : undefined,
      teamFamiliarityAvg: club.isUser || aiTierLv > 0 ? teamFamAvg : undefined,
      teamChemistryAvg: club.isUser || aiTierLv > 0 ? teamChemAvg : undefined,
      scoutCounterLabel: scoutExploit?.label ?? (club.isUser && this.state.interMatchPrep?.matchupIntel?.spotCorrect ? t('lm.match.scout_exploit') : undefined),
      scoutExploit,
      gridSlots: club.gridSlots,
      slotDuties: club.slotDuties,
      weather: this.state.interMatchPrep?.weather ?? 'sunny',
      deckArchetypeGene: club.isUser ? computeDeckArchetypeGene(this.getActiveMatchDeck()) : undefined,
      v6PassiveHooks: v6Payload?.v6PassiveHooks,
      v6ImmunityFlags: v6Payload?.v6ImmunityFlags,
      v6TotalFootballMaster: v6Payload?.v6TotalFootballMaster,
      v6SkillTempRankBonus: v6Payload?.v6SkillTempRankBonus,
      v6SkillDualBranch: v6Payload?.v6SkillDualBranch,
      v6StartingShields: v6Payload?.v6StartingShields ?? (aiTierLv >= 3 ? 1 : undefined),
      v6MaxCounterStacks: v6Payload?.v6MaxCounterStacks,
      aiSegmentCards: aiSegmentCards.length > 0 ? aiSegmentCards : undefined,
      hiddenAttrCap: !club.isUser && (aiTierLv > 0 || this.aiDifficultyPct > 100)
        ? Math.max(aiTierLv > 0 ? 118 : 99, Math.ceil(118 * (this.aiDifficultyPct / 100)))
        : undefined,
      goldenPairs: goldenPairs.length > 0 ? goldenPairs : undefined,
      leagueTier,
      styleFitDeltas,
    };
  }

  /**
   * 为玩家本轮比赛实例化一个全新的纯 2D 实时 MatchEngine
   */
  public createUserMatchEngine(): MatchEngine {
    const fixture = this.getUserCurrentFixture();
    if (!fixture) throw new Error(t('lm.match.err_no_fixture'));
    const home = this.state.clubs.find(c => c.id === fixture.homeClubId)!;
    const away = this.state.clubs.find(c => c.id === fixture.awayClubId)!;
    return new MatchEngine(this.buildTeamSetup(home, away.id), this.buildTeamSetup(away, home.id));
  }

  /**
   * 序章第二幕：创建 45 分钟下半场 0:3 落后开局、通过战术卡连追两球至 2:3，随后老队长 #10 替补登场两度触发主动技完成 4:3 绝杀夺冠的剧本比赛引擎
   */
  public createPrologueMatchEngine(): MatchEngine {
    const roles11: Array<PlayerInput['role']> = ['GK', 'LB', 'CB', 'CB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];
    const makeAttrs = (base: number): PlayerAttributes => ({
      passing: base, shooting: base, dribbling: base, pace: base, strength: base,
      defending: base, positioning: base, composure: base, stamina: 76, goalkeeping: base,
    });
    const homePlayers: PlayerInput[] = roles11.map((role, idx) => {
      const isSt = role === 'ST';
      const numMap = [1, 2, 4, 5, 3, 6, 8, 18, 11, 7, 19];
      return {
        id: isSt ? 'prologue_st_19' : `prologue_h_${idx}`,
        name: isSt ? t('lm.pro.chen') : t('lm.pro.dawn_p', { n: idx + 1 }),
        role,
        shirtNumber: numMap[idx] ?? idx + 2,
        attributes: isSt
          ? { passing: 72, shooting: 76, dribbling: 74, pace: 78, strength: 70, defending: 40, positioning: 75, composure: 74, stamina: 72, goalkeeping: 20 }
          : makeAttrs(72),
        traits: [TRAIT_ID.METRONOME],
        goldTraits: [],
        silverTraits: [TRAIT_ID.METRONOME],
        fitness: 72,
        isCaptain: false,
      };
    });
    const veteranSub: PlayerInput = {
      id: 'prologue_vet_10',
      name: t('lm.pro.vet'),
      role: 'ST',
      shirtNumber: 10,
      attributes: { passing: 82, shooting: 90, dribbling: 82, pace: 68, strength: 78, defending: 42, positioning: 88, composure: 94, stamina: 76, goalkeeping: 20 },
      traits: [TRAIT_ID.LONG_SHOT, TRAIT_ID.BIG_GAME],
      goldTraits: [TRAIT_ID.LONG_SHOT],
      silverTraits: [TRAIT_ID.BIG_GAME],
      fitness: 82,
      isCaptain: true,
    };
    const awayPlayers: PlayerInput[] = roles11.map((role, idx) => ({
      id: `prologue_a_${idx}`,
      name: t('lm.pro.rival_p', { n: idx + 1 }),
      role,
      shirtNumber: idx + 1,
      attributes: makeAttrs(role === 'GK' ? 66 : 70),
      traits: [],
      fitness: 72,
    }));
    const homeSetup: TeamSetup = {
      name: t('lm.pro.dawn_fc'),
      formation: '4-2-3-1',
      style: 'tiki_taka',
      players: homePlayers,
      subs: [veteranSub],
      prologueScripted: true,
      weather: 'rain',
      equippedSkills: [
        {
          id: 'sk_prologue_longshot',
          name: t('lm.pro.skill_name'),
          situation: 'trailing_late',
          situationLabel: t('lm.pro.skill_sit'),
          powerLabel: t('lm.pro.skill_pow'),
          minFamiliarity: 0,
          minChemistry: 0,
          cooldownMinutes: 0,
          maxPerMatch: 2,
          durationMinutes: 10,
          instantAction: 'force_shot_on_target',
          instantLabel: t('lm.pro.skill_inst'),
          vfxTheme: 'ult',
          effectiveRank: 3,
          effect: {
            id: 'sk_prologue_longshot',
            name: t('lm.pro.skill_name'),
            durationMinutes: 10,
            targetLine: 'ALL',
            shootingDelta: 15,
            paceDelta: 8,
          },
        },
      ],
    };
    const awaySetup: TeamSetup = {
      name: t('lm.pro.iron_fc'),
      formation: '4-4-2',
      style: 'park_bus',
      players: awayPlayers,
      subs: [],
      weather: 'rain',
    };
    return new MatchEngine(homeSetup, awaySetup);
  }

  /**
   * 快捷模拟玩家赛中的保守自动执教：在四个阶段节点各按局势从对应槽位池拍板 1 张三区手牌，
   * 并最多自动响应 2 次主动技弹窗（保留手操多卡连携与关键时机释放的更高上限）。
   */
  private simulateUserMatchWithAutoCoach(engine: MatchEngine, userSide: 'home' | 'away'): MatchState {
    const ast = this.getV6Astrolabe();
    const rogue = this.getV6SeasonRogue();
    const uClub = this.getUserClub();
    const checkpoints: Array<{ key: V6CheckpointKey; min: number }> = [
      { key: 's1', min: 1 },
      { key: 's2', min: 23 },
      { key: 's3', min: 46 },
      { key: 's4', min: 68 },
    ];
    let cpIdx = 0;
    let lastUsedDirId = '';
    let autoSkillsUsed = 0;

    while (engine.getState().phase !== 'full_time') {
      const st = engine.getState();
      while (cpIdx < checkpoints.length && st.minute >= checkpoints[cpIdx].min) {
        const cp = checkpoints[cpIdx++];
        const rawPool = ast.checkpointPools?.[cp.key]?.length
          ? ast.checkpointPools[cp.key]
          : ast.unlockedDirectives.length > 0
            ? ast.unlockedDirectives.slice(0, 4)
            : this.getV6CheckpointDirectives(cp.key).map(entry => entry.def.id);
        const pool = rawPool.filter(id => !!V6_DIRECTIVE_MAP[id]);
        if (pool.length > 0) {
          const myScore = userSide === 'home' ? st.homeScore : st.awayScore;
          const oppScore = userSide === 'home' ? st.awayScore : st.homeScore;
          let bestId = pool[0];
          let bestScore = -1e9;
          for (const id of pool) {
            const d = V6_DIRECTIVE_MAP[id];
            if (!d) continue;
            let sc = 0;
            if (myScore > oppScore && (cp.key === 's3' || cp.key === 's4')) {
              if (d.tendency === 'DEF') sc += 30;
            } else if (myScore < oppScore) {
              if (d.tendency === 'ATK') sc += 30;
            } else if (cp.key === 's1' && d.route === 'steady') {
              sc += 10;
            }
            if (d.source === 'fusion') sc += 18;
            else if (d.source === 'formation') sc += 10;
            sc += d.tpCost * 4;
            if (id === lastUsedDirId) sc -= 25;
            if (sc > bestScore) {
              bestScore = sc;
              bestId = id;
            }
          }
          const eff = compileDirectiveToEffect(bestId, ast, uClub.style, uClub.formation, rogue);
          if (eff) {
            engine.applyCommandCard(userSide, eff);
            lastUsedDirId = bestId;
          }
        }
      }
      if (st.activeSkillPrompt && autoSkillsUsed < 2) {
        const skRes = engine.triggerActiveSkill(userSide, st.activeSkillPrompt.skillId);
        if (skRes.ok) autoSkillsUsed++;
      }
      engine.step();
    }
    return engine.getState();
  }

  /**
   * 快捷模拟玩家本轮比赛并推进赛程（适用于 34 轮长赛季快速推进）
   */
  public simulateUserRound(): { ok: boolean; reason?: string; userGoals?: number; oppGoals?: number; oppName?: string } {
    const fx = this.getUserCurrentFixture();
    if (!fx) return { ok: false, reason: t('lm.match.err_no_sim') };
    const isHome = fx.homeClubId === this.state.userClubId;
    const userSide: 'home' | 'away' = isHome ? 'home' : 'away';
    const engine = this.createUserMatchEngine();
    const res = this.simulateUserMatchWithAutoCoach(engine, userSide);
    this.completeCurrentRoundWithUserResult(res);
    const oppId = isHome ? fx.awayClubId : fx.homeClubId;
    const oppName = this.state.clubs.find(c => c.id === oppId)?.name ?? t('lm.match.opp_fallback');
    return {
      ok: true,
      userGoals: isHome ? fx.homeGoals : fx.awayGoals,
      oppGoals: isHome ? fx.awayGoals : fx.homeGoals,
      oppName,
    };
  }

  /**
   * 连续快速模拟多轮（遇到 Re-Draft、剧情抉择或赛季结束时自动停止）
   */
  public simulateMultipleRounds(count = 5): { simulated: number; stoppedReason?: string } {
    let simulated = 0;
    for (let i = 0; i < count; i++) {
      if (this.state.phase !== 'REGULAR_SEASON' || this.state.pendingStoryEvent) {
        break;
      }
      const res = this.simulateUserRound();
      if (!res.ok) break;
      simulated++;
      const nextPhase = this.state.phase as string;
      if (nextPhase !== 'REGULAR_SEASON' || this.state.pendingStoryEvent) {
        return {
          simulated,
          stoppedReason:
            nextPhase === 'RE_DRAFT' ? t('lm.match.stop_redraft') :
            nextPhase === 'SEASON_END' ? t('lm.match.stop_end') :
            t('lm.match.stop_story'),
        };
      }
    }
    return { simulated };
  }

  /**
   * 提交玩家本轮比赛结果，同步模拟同轮其他 AI 比赛并推进赛程
   */
  public completeCurrentRoundWithUserResult(userMatchResult: MatchState): void {
    const userFixture = this.getUserCurrentFixture();
    if (!userFixture) return;

    const rankBefore = this.getStandings().findIndex(r => r.isUser) + 1;
    this.applyMatchOutcome(userFixture, userMatchResult);

    // 模拟本轮其余场次（包括 AI 对阵）
    const pendingInRound = this.state.fixtures.filter(
      f => f.round === this.state.currentRound && !f.played
    );
    const aiMatchFitness = new Map<string, number>();
    for (const fx of pendingInRound) {
      const h = this.state.clubs.find(c => c.id === fx.homeClubId)!;
      const a = this.state.clubs.find(c => c.id === fx.awayClubId)!;
      const engine = new MatchEngine(this.buildTeamSetup(h, a.id), this.buildTeamSetup(a, h.id));
      const res = engine.simulateMatch();
      for (const mp of [...res.players, ...(res.subbedOutPlayers ?? [])]) aiMatchFitness.set(mp.id, mp.fitness);
      this.applyMatchOutcome(fx, res);
    }


    // 赛后体能恢复、体能疲惫/轻伤判定与士气浮动（玩家与 AI 采用对称体能规则）
    const userSquadIds = new Set(this.getUserClub().squad.map(p => p.id));
    const userEndFitness = new Map<string, number>();
    for (const mp of [...userMatchResult.players, ...(userMatchResult.subbedOutPlayers ?? [])]) {
      if (userSquadIds.has(mp.id)) {
        userEndFitness.set(mp.id, mp.fitness);
      } else {
        aiMatchFitness.set(mp.id, mp.fitness);
      }
    }
    const userIsHome = userFixture.homeClubId === this.state.userClubId;
    const myGoals = userIsHome ? userFixture.homeGoals : userFixture.awayGoals;
    const oppGoals = userIsHome ? userFixture.awayGoals : userFixture.homeGoals;
    const userWon = myGoals > oppGoals;
    const fitLv = this.getMetaLevels().medical ?? 0;
    const userPerks = this.getUserClub().perks ?? [];
    const perkRecovery = userPerks.reduce((s, pk) => s + (pk.effect.fitnessRecoveryBonus ?? 0), 0);
    const perkElemDrops = userPerks.reduce((s, pk) => s + (pk.effect.elementDropBonus ?? 0), 0);
    const perkYouthGrowth = userPerks.reduce((s, pk) => s + (pk.effect.youthGrowthBonus ?? 0), 0);
    const activeRecover = 20 + fitLv * 3 + perkRecovery;
    const restRecover = 46 + fitLv * 5 + perkRecovery;
    for (const c of this.state.clubs) {
      for (const p of c.squad) {
        if ((p.injuredRounds ?? 0) > 0) {
          p.injuredRounds = Math.max(0, (p.injuredRounds ?? 0) - 1);
        }
        if (c.isUser) {
          const endFit = userEndFitness.get(p.id);
          if (endFit !== undefined) {
            const hadStrain = !!p.strainWarning;
            p.fitness = Math.min(100, Math.round(endFit + activeRecover));
            if (hadStrain && endFit < 56 && Math.random() < 0.45) {
              p.injuredRounds = 1;
              p.careerInjuries = (p.careerInjuries ?? 0) + 1;
              if (p.careerInjuries >= 3) {
                p.attributes.pace = Math.max(30, p.attributes.pace - 1);
              }
              p.strainWarning = false;
              p.morale = 'low';
              recordBioEvent(this.state, p, this.state.seasonNumber, userFixture.round, BIO_EVENT.INJURY, c.name, p.careerInjuries);
            } else {
              p.strainWarning = p.fitness < 68;
            }
            if (userWon) {
              p.morale = p.morale === 'low' ? 'normal' : Math.random() < 0.45 ? 'high' : (p.morale ?? 'normal');
            } else if (myGoals < oppGoals && Math.random() < 0.35) {
              p.morale = p.morale === 'high' ? 'normal' : 'low';
            }
          } else {
            p.fitness = Math.min(100, Math.round((p.fitness ?? 100) + restRecover));
            p.strainWarning = false;
          }
        } else {
          // AI 跨轮满体能重置（单场 90 分钟内照常消耗体能，保证对手开场满状态迎战）
          p.fitness = 100;
          p.strainWarning = false;
        }
      }
      if (!c.isUser) {
        this.replaceUnavailableStarters(c);
      }
    }
    const oppClubId = userIsHome ? userFixture.awayClubId : userFixture.homeClubId;
    updateOpponentIntelAfterMatch(this.state, oppClubId, myGoals, oppGoals);
    this.tickScoutMissions();
    const userClubTmp = this.getUserClub();
    this.replaceUnavailableStarters(userClubTmp);
    const matchIntel = this.state.interMatchPrep?.matchupIntel;
    const scoutedCorrect = !!matchIntel?.spotCorrect;
    const hitWeaknessesForReview = (matchIntel?.tacticalWeaknesses ?? [])
      .filter(w => w.hit)
      .map(w => ({
        shirtNumber: w.shirtNumber,
        playerName: w.playerName,
        role: w.role,
        weaknessTitle: w.weaknessTitle,
      }));
    const oppClubForReview = this.state.clubs.find(c => c.id === oppClubId)?.name;
    this.state.lastMatchReview = generatePostMatchReview(userMatchResult, userClubTmp.name, {
      scoutedCorrect,
      hitWeaknesses: hitWeaknessesForReview,
      oppClubName: oppClubForReview,
    });
    const hof = this.getHallOfFame();
    hof.totalGoals += myGoals;
    // P6-4 R3（队史单场最高进球）+ R2（本赛季单场新高）判定，含旧存档冷启动保护
    {
      const uid = this.state.userClubId;
      let prevSeasonBest = 0;
      let priorSeasonCount = 0;
      for (const fx of this.state.fixtures) {
        if (!fx.played || fx === userFixture) continue;
        if (fx.homeClubId === uid) {
          priorSeasonCount++;
          prevSeasonBest = Math.max(prevSeasonBest, fx.homeGoals);
        } else if (fx.awayClubId === uid) {
          priorSeasonCount++;
          prevSeasonBest = Math.max(prevSeasonBest, fx.awayGoals);
        }
      }
      const isLegacyColdStart = hof.bestSingleMatchGoals === undefined && hof.seasonsPlayed > 0;
      const prevClubBest = hof.bestSingleMatchGoals ?? 0;
      const scoreText = `${myGoals}:${oppGoals}`;
      if (myGoals > prevClubBest) {
        hof.bestSingleMatchGoals = myGoals;
        hof.bestSingleMatchMeta = {
          season: this.state.seasonNumber,
          oppName: oppClubForReview ?? '',
          scoreText,
        };
        const shouldCelebrateClubRecord =
          (!isLegacyColdStart && prevClubBest > 0) ||
          (prevClubBest === 0 && myGoals >= 3);
        if (shouldCelebrateClubRecord) {
          this.lastMatchRecordBreak = {
            kind: 'club_history',
            goals: myGoals,
            previousBest: prevClubBest,
            oppName: oppClubForReview,
            scoreText,
          };
        } else if (priorSeasonCount > 0 && myGoals > prevSeasonBest && myGoals >= 2) {
          this.lastMatchRecordBreak = {
            kind: 'season_high',
            goals: myGoals,
            previousBest: prevSeasonBest,
            oppName: oppClubForReview,
            scoreText,
          };
        } else {
          this.lastMatchRecordBreak = null;
        }
      } else if (priorSeasonCount > 0 && myGoals > prevSeasonBest && myGoals >= 2) {
        this.lastMatchRecordBreak = {
          kind: 'season_high',
          goals: myGoals,
          previousBest: prevSeasonBest,
          oppName: oppClubForReview,
          scoreText,
        };
      } else {
        this.lastMatchRecordBreak = null;
      }
    }
    if (userWon) {
      hof.totalWins += 1;
      tryUnlockAchievement(this.state, 'ach_first_win');
      if (oppGoals === 0) tryUnlockAchievement(this.state, 'ach_clean_sheet');
      if (myGoals - oppGoals >= 4) tryUnlockAchievement(this.state, 'ach_big_win');
      if (this.getMatchLoadout().some(c => c.isCorrupted)) {
        tryUnlockAchievement(this.state, 'ach_corrupted_win');
      }
      let runH = 0;
      let runA = 0;
      let trailed = false;
      for (const ev of userMatchResult.events || []) {
        if (ev.type !== 'goal') continue;
        if (ev.team === 'home') runH++;
        else runA++;
        if ((userIsHome && runH < runA) || (!userIsHome && runA < runH)) {
          trailed = true;
        }
      }
      if (trailed) tryUnlockAchievement(this.state, 'ach_comeback_win');
      const playedUserFx = this.state.fixtures
        .filter(f => f.played && (f.homeClubId === this.state.userClubId || f.awayClubId === this.state.userClubId))
        .sort((a, b) => a.round - b.round);
      let streak = 0;
      for (let i = playedUserFx.length - 1; i >= 0; i--) {
        const fx = playedUserFx[i];
        const uh = fx.homeClubId === this.state.userClubId;
        const wonFx = uh ? fx.homeGoals > fx.awayGoals : fx.awayGoals > fx.homeGoals;
        if (wonFx) streak++;
        else break;
      }
      if (streak >= 5) tryUnlockAchievement(this.state, 'ach_win_streak_5');
    }
    const userSide = userIsHome ? 'home' : 'away';
    if (userMatchResult.players.some(p => p.team === userSide && p.matchStats.goals >= 3)) {
      tryUnlockAchievement(this.state, 'ach_hattrick');
    }
    if ((userMatchResult.unlockedHiddenTraits || []).some(u => u.team === userSide)) {
      tryUnlockAchievement(this.state, 'ach_hidden_trait');
    }
    // V5 赛后保底卡牌掉落：胜场 +2 张 1 阶消耗卡，平/负 +1 张（叠加词条额外掉落）
    const drops = (userWon ? 2 : 1) + perkElemDrops;
    const deckNow = this.getCoachDeck();
    const activePreset = this.getDeckPresets()[this.getActiveDeckPresetIdx()];
    const styleForDrop = this.getUserClub().style;
    for (let i = 0; i < drops; i++) {
      if (deckNow.length < 60) {
        const dropped = rollStyleConsumableCard(styleForDrop, 1);
        deckNow.push(dropped);
        if (activePreset && activePreset.cardIds.length < 6) {
          activePreset.cardIds.push(dropped.id);
        }
      } else {
        this.addClubFunds(20);
      }
    }

    // 积累当前阵型与战术风格熟练度经验（胜场+2，平负+1；战术幕僚Lv.5翻倍）
    const userClubNow = this.getUserClub();
    const mastery = this.getTacticalMastery();
    const tgLv = this.getMetaLevels().training_ground ?? 0;
    const xpMul = tgLv >= 5 ? 2 : 1;
    const xpGain = (userWon ? 2 : 1) * xpMul;
    mastery.formations[userClubNow.formation] = Math.min(15, (mastery.formations[userClubNow.formation] ?? 0) + xpGain);
    mastery.styles[userClubNow.style] = Math.min(15, (mastery.styles[userClubNow.style] ?? 0) + xpGain);

    // 赛后俱乐部资金入账（门票 + 胜平基础奖金 + 球场主场加成 + 财政加成）
    const metaNow = this.getMetaLevels();
    const tierNow = this.state.currentTier ?? 7;
    const tierFundScale = 1 + (7 - tierNow) * 0.12;
    const baseMatchFunds = userWon ? 60 : myGoals === oppGoals ? 35 : 20;
    const stadBonusRates = [0, 0.2, 0.35, 0.5, 0.5, 0.7, 0.85, 1.0, 1.2];
    const finBonusRates = [0, 0.15, 0.25, 0.35, 0.35, 0.35, 0.35, 0.5, 0.6];
    const homeMul = userIsHome ? 1 + (stadBonusRates[metaNow.stadium ?? 0] ?? 0) : 1;
    const finMul = 1 + (finBonusRates[metaNow.finance ?? 0] ?? 0);
    const fundsEarned = Math.round(baseMatchFunds * tierFundScale * homeMul * finMul);
    this.addClubFunds(fundsEarned);
    // 已移除单场胜平 PT 产出，天赋点改由赛季末结算、成就及赛后事件投放
    const v6MetaGain = 0;
    const rankAfter = this.getStandings().findIndex(r => r.isUser) + 1;
    this.lastMatchSummary = {
      roundNumber: userFixture.round,
      fundsEarned,
      metaGain: v6MetaGain,
      rankBefore: rankBefore > 0 ? rankBefore : rankAfter,
      rankAfter,
      totalTeams: this.state.clubs.length,
    };

    // 慢热成长：个人阵型熟练度 + 随比赛进度逐场积累属性成长（受赛季总上限约束，防止低级联赛超模）
    this.lastMatchGrowth = {};
    const unlockedTraitMap = new Map<string, string>();
    const awakenedTraitKindMap = new Map<string, 'silver' | 'gold'>();
    for (const u of userMatchResult.unlockedHiddenTraits || []) {
      if (u.team === userSide) unlockedTraitMap.set(u.playerId, u.trait);
    }
    const matchStatsByPlayer = new Map(
      [...userMatchResult.players, ...(userMatchResult.subbedOutPlayers ?? [])]
        .filter(mp => mp.team === userSide)
        .map(mp => [mp.id, mp.matchStats])
    );
    const webUnlocked = this.getSkillWebUnlocked();
    const hasFormNode = webUnlocked.includes(`fm_${userClubNow.formation}`);
    const famMul = tgLv >= 5 ? 1.5 : 1;
    const rosterMapForGrowth = this.state.clubRoster
      ? new Map(this.state.clubRoster.map(r => [r.id, r]))
      : null;
    for (const p of userClubNow.squad) {
      const curFam = this.getPlayerFamiliarity(p, userClubNow.formation);
      const isStarter = userEndFitness.has(p.id);
      const youthExtra = p.age <= 23 ? perkYouthGrowth : 0;
      const baseAdd = (isStarter ? (12 + (hasFormNode ? 3 : 0)) : 4) + youthExtra;
      const gain = Math.round(baseAdd * famMul);
      p.formationFamiliarity = p.formationFamiliarity ?? {};
      const nextFam = Math.min(100, curFam + gain);
      p.formationFamiliarity[userClubNow.formation] = nextFam;

      let caGainThisMatch = 0;
      const pa = p.pa ?? computeInitialPA(p.ca, p.age ?? 24, (p.age ?? 24) <= 19);
      p.pa = pa;
      if (isStarter && p.ca < pa && (p.age ?? 24) <= 28) {
        const pst = p.seasonStats;
        const goodSeasonPerf = pst.goals >= 8 || pst.assists >= 6 || pst.cleanSheets >= 8;
        const seasonCap = this.computeSeasonTargetAttrGain(p, p.age ?? 24, goodSeasonPerf, tgLv);
        const gainedSoFar = p.seasonAttrGained ?? 0;
        const mStats = matchStatsByPlayer.get(p.id);
        const isSuperHighlight = !!mStats && (mStats.goals >= 3 || mStats.assists >= 2 || (p.role === 'GK' && oppGoals === 0 && (mStats.saves ?? 0) >= 4));
        if (gainedSoFar < seasonCap || isSuperHighlight) {
          const matchHighlight = !!mStats && (mStats.goals > 0 || mStats.assists > 0 || (p.role === 'GK' && oppGoals === 0));
          const ageBaseXp = (p.age ?? 24) < 18 ? 18 : (p.age ?? 24) <= 23 ? 32 : 15;
          const storyXp = this.state.storyline?.id === 'wonderkid' && (p.age ?? 24) <= 23 ? 10 : 0;
          const roundPaceMul = 34 / Math.max(10, this.getTotalRegularRounds());
          const xpAdd = isSuperHighlight ? 100 : Math.round((ageBaseXp + (matchHighlight ? 12 : 0) + Math.round(tgLv * 1.5) + storyXp) * roundPaceMul);
          p.seasonGrowthXp = (p.seasonGrowthXp ?? 0) + xpAdd;
          while (p.seasonGrowthXp >= 100 && ((p.seasonAttrGained ?? 0) < seasonCap || isSuperHighlight) && p.ca < pa) {
            p.seasonGrowthXp -= 100;
            const beforeCa = p.ca;
            for (const k of this.getRoleWeightedKeys(p.role)) {
              p.attributes[k] = Math.min(99, p.attributes[k] + 1);
            }
            p.ca = Math.min(pa, computeWeightedCA(p.role, p.attributes));
            p.marketValue = calcTransferValue(p);
            const { awakened, promoted } = this.checkAndAwakenTraits(p);
            if (awakened) { unlockedTraitMap.set(p.id, t('lm.post.awake_silver', { trait: tTrait(awakened) })); awakenedTraitKindMap.set(p.id, 'silver'); }
            if (promoted) { unlockedTraitMap.set(p.id, t('lm.post.awake_gold', { trait: tTrait(promoted) })); awakenedTraitKindMap.set(p.id, 'gold'); }
            p.seasonAttrGained = (p.seasonAttrGained ?? 0) + 1;
            caGainThisMatch += Math.max(0, p.ca - beforeCa);
            if (isSuperHighlight && (p.seasonAttrGained ?? 0) > seasonCap) break;
          }
        }
      }
      // 青训破限（动态 PA + 首破升金特质）：仅限 isAcademy、年龄 <=23、每季最多 1 次、生涯最多 3 次
      let paGainThisMatch = 0;
      let isAcademyBreakthrough = false;
      const btCount = p.paBreakthroughCount ?? 0;
      if (
        isStarter &&
        p.isAcademy &&
        (p.age ?? 24) <= 23 &&
        btCount < 3 &&
        p.paBreakthroughSeason !== this.state.seasonNumber
      ) {
        const appsNow = p.seasonStats?.appearances ?? 0;
        const ratingMatches = p.seasonStats?.ratingMatches ?? 0;
        const avgRating = ratingMatches > 0 ? (p.seasonStats?.ratingSum ?? 0) / ratingMatches : 0;
        if (appsNow >= 6 && avgRating >= 7.2) {
          const prevPa = p.pa ?? p.ca;
          const nextPa = Math.min(95, prevPa + 5);
          paGainThisMatch = Math.max(0, nextPa - prevPa);
          p.pa = nextPa;
          p.paEstMin = nextPa;
          p.paEstMax = nextPa;
          p.paBreakthroughCount = btCount + 1;
          p.paBreakthroughSeason = this.state.seasonNumber;
          isAcademyBreakthrough = true;

          // 破限即刻兑现 +2 CA 核心属性转化
          const beforeCaBt = p.ca;
          for (let step = 0; step < 2 && p.ca < nextPa; step++) {
            for (const k of this.getRoleWeightedKeys(p.role)) {
              p.attributes[k] = Math.min(99, p.attributes[k] + 1);
            }
            p.ca = Math.min(nextPa, computeWeightedCA(p.role, p.attributes));
          }
          caGainThisMatch += Math.max(0, p.ca - beforeCaBt);

          // 首次破限：将 1 个银特质直接升格为金特质（无银特质则按位置觉醒 1 个金特质）
          if (btCount === 0) {
            p.silverTraits = p.silverTraits ?? [];
            p.goldTraits = p.goldTraits ?? [];
            p.traits = p.traits ?? [];
            let promotedTrait: string | undefined;
            if (p.silverTraits.length > 0 && p.goldTraits.length < 3) {
              promotedTrait = p.silverTraits.shift()!;
              if (!p.goldTraits.includes(promotedTrait)) p.goldTraits.push(promotedTrait);
            } else if (p.goldTraits.length < 3) {
              const roleGold =
                p.role === 'GK'
                  ? TRAIT_ID.SHOT_STOPPER
                  : ['CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM'].includes(p.role)
                    ? TRAIT_ID.SLIDE_TACKLE
                    : ['CM', 'CAM'].includes(p.role)
                      ? TRAIT_ID.METRONOME
                      : ['LW', 'RW', 'LM', 'RM'].includes(p.role)
                        ? TRAIT_ID.FAST_STARTER
                        : TRAIT_ID.FOX_IN_BOX;
              if (!p.goldTraits.includes(roleGold)) {
                p.goldTraits.push(roleGold);
                promotedTrait = roleGold;
              }
            }
            if (promotedTrait) {
              if (!p.traits.includes(promotedTrait)) p.traits.push(promotedTrait);
              unlockedTraitMap.set(p.id, promotedTrait);
              awakenedTraitKindMap.set(p.id, 'gold');
              recordBioEvent(this.state, p, this.state.seasonNumber, userFixture.round, BIO_EVENT.TRAIT_GOLD, undefined, p.ca, 0, promotedTrait);
            }
          }
          p.marketValue = calcTransferValue(p);
          recordBioValuePoint(p, this.state.seasonNumber, userFixture.round, p.marketValue, p.ca, BIO_VAL_TAG.AWAKEN);
        }
      }

      if (userFixture.round === this.getMidSeasonRound() || caGainThisMatch > 0) {
        recordBioValuePoint(
          p,
          this.state.seasonNumber,
          userFixture.round,
          p.marketValue ?? calcTransferValue(p),
          p.ca,
          userFixture.round === this.getMidSeasonRound() ? BIO_VAL_TAG.WINTER : BIO_VAL_TAG.REGULAR
        );
      }
      if (rosterMapForGrowth) {
        const rp = rosterMapForGrowth.get(p.id);
        if (rp) {
          rp.attributes = { ...p.attributes };
          rp.ca = p.ca;
          rp.pa = p.pa;
          rp.paEstMin = p.paEstMin;
          rp.paEstMax = p.paEstMax;
          rp.paBreakthroughCount = p.paBreakthroughCount;
          rp.paBreakthroughSeason = p.paBreakthroughSeason;
          rp.silverTraits = p.silverTraits ? [...p.silverTraits] : rp.silverTraits;
          rp.goldTraits = p.goldTraits ? [...p.goldTraits] : rp.goldTraits;
          rp.traits = p.traits ? [...p.traits] : rp.traits;
          rp.marketValue = p.marketValue;
          rp.seasonGrowthXp = p.seasonGrowthXp;
          rp.seasonAttrGained = p.seasonAttrGained;
          if (p.bio) rp.bio = JSON.parse(JSON.stringify(p.bio));
        }
      }

      this.lastMatchGrowth[p.id] = {
        famGain: Math.max(0, nextFam - curFam),
        chemGain: 0,
        caGain: caGainThisMatch > 0 ? caGainThisMatch : undefined,
        paGain: paGainThisMatch > 0 ? paGainThisMatch : undefined,
        isAcademyBreakthrough: isAcademyBreakthrough || undefined,
        unlockedTrait: unlockedTraitMap.get(p.id),
      };
    }

    // 生成本轮《绿茵快报》与焦点轮豪门主动挖角报价
    const highlightPlayers = userClubNow.squad
      .map(p => {
        const ms = matchStatsByPlayer.get(p.id);
        const traitMsg = unlockedTraitMap.get(p.id);
        const isAwakened = awakenedTraitKindMap.get(p.id) === 'silver';
        const isPromoted = awakenedTraitKindMap.get(p.id) === 'gold';
        const goals = ms?.goals ?? 0;
        const assists = ms?.assists ?? 0;
        if (!traitMsg && goals < 2 && assists < 2) return null;
        return {
          player: p,
          goals,
          assists,
          awakenedTrait: isAwakened ? traitMsg : undefined,
          promotedTrait: isPromoted ? traitMsg : undefined,
        };
      })
      .filter((x): x is NonNullable<typeof x> => !!x);
    const newPoachOffers = (userFixture.round % 4 === 0 || userFixture.round === this.getMidSeasonRound())
      ? this.generatePoachOffersIfEligible()
      : [];
    // 同步推进其余 6 个级别的本轮比赛，确保《绿茵快报》能抓取真实跨级与陈小宇战报
    simulateWorldRound(this.state);

    const oppIdForNews = userIsHome ? userFixture.awayClubId : userFixture.homeClubId;
    const oppNameForNews = this.state.clubs.find(c => c.id === oppIdForNews)?.name ?? t('lm.match.opp_fallback');
    generateRoundNewspaperIssue(this.state, {
      round: userFixture.round,
      userWon,
      userGoals: myGoals,
      oppGoals,
      oppClubName: oppNameForNews,
      highlightPlayers,
      newPoachOffers,
    });

    // 搭档默契度成长：并肩首发 + 比赛真实传球连线 + 助攻破门
    const links = this.getChemistryLinks();
    const capId = this.getCaptainId(userClubNow);
    const starterList = userClubNow.starterIds
      .map(id => userClubNow.squad.find(p => p.id === id))
      .filter((p): p is DraftPlayer => !!p);
    const pairPasses = userMatchResult.pairPasses ?? {};
    const pairAssists = userMatchResult.pairAssists ?? {};
    const bestPartnerDelta = new Map<string, { name: string; score: number }>();
    for (let i = 0; i < starterList.length; i++) {
      for (let j = i + 1; j < starterList.length; j++) {
        const a = starterList[i];
        const b = starterList[j];
        const lk = getOrCreateChemistryLink(links, a, b);
        const k = pairKey(a.id, b.id);
        const mPasses = pairPasses[k] ?? 0;
        const mAssists = pairAssists[k] ?? 0;
        lk.matches += 1;
        lk.passes += mPasses;
        lk.assists += mAssists;
        const capBonus = (a.id === capId || b.id === capId) ? 1.5 : 1;
        const delta = 1.5 * capBonus + Math.floor(mPasses / 8) + mAssists * 4;
        const prevScore = lk.score;
        lk.score = Math.min(100, Math.round((lk.score + delta) * 10) / 10);
        const actualDelta = Math.max(0, lk.score - prevScore);
        if (this.lastMatchGrowth[a.id]) this.lastMatchGrowth[a.id].chemGain += actualDelta;
        if (this.lastMatchGrowth[b.id]) this.lastMatchGrowth[b.id].chemGain += actualDelta;
        const pairWeight = mPasses + mAssists * 10 + actualDelta;
        const prevA = bestPartnerDelta.get(a.id);
        if (!prevA || pairWeight > prevA.score) bestPartnerDelta.set(a.id, { name: getPlayerDisplayName(b), score: pairWeight });
        const prevB = bestPartnerDelta.get(b.id);
        if (!prevB || pairWeight > prevB.score) bestPartnerDelta.set(b.id, { name: getPlayerDisplayName(a), score: pairWeight });
        if (lk.score >= 85 || lk.assists >= 3) {
          lk.title = t('lm.post.gold_link');
        }
      }
    }
    for (const p of starterList) {
      const g = this.lastMatchGrowth[p.id];
      if (g) {
        g.chemGain = Math.round(g.chemGain * 10) / 10;
        g.bestPartner = bestPartnerDelta.get(p.id)?.name;
        g.isCaptain = p.id === capId;
      }
    }

    this.state.winlessStreak = userWon ? 0 : (this.state.winlessStreak ?? 0) + 1;
    if (userWon && myGoals - oppGoals >= 3) {
      const hero = userMatchResult.players
        .filter(p => p.team === userSide && p.matchStats.goals > 0)
        .sort((a, b) => b.matchStats.goals - a.matchStats.goals)[0];
      recordChronicleMoment(
        this.state,
        'pyramid_climb',
        t('lm.post.moment_rout', { s: this.state.seasonNumber, r: this.state.currentRound, my: myGoals, opp: oppGoals, hero: hero ? t('lm.post.moment_hero', { name: hero.name }) : '' })
      );
    }
    if (userWon && oppGoals === 0 && (this.state.winlessStreak ?? 0) === 0) {
      recordChronicleMoment(
        this.state,
        'relegation_fight',
        t('lm.post.moment_cs', { s: this.state.seasonNumber, r: this.state.currentRound, my: myGoals, opp: oppGoals })
      );
    }

    for (const p of userClubNow.squad) {
      if (p.tempTraits && p.tempTraits.length > 0) {
        p.tempTraits = p.tempTraits
          .map(t => ({ ...t, remainingMatches: t.remainingMatches - 1 }))
          .filter(t => t.remainingMatches > 0);
      }
      if (p.tempAttrBuffs && p.tempAttrBuffs.length > 0) {
        for (const tb of p.tempAttrBuffs) {
          if (tb.fitnessDrainPerMatch && tb.remainingRounds > 0) {
            p.fitness = Math.max(25, (p.fitness ?? 100) - tb.fitnessDrainPerMatch);
          }
        }
        p.tempAttrBuffs = p.tempAttrBuffs
          .map(b => ({ ...b, remainingRounds: b.remainingRounds - 1 }))
          .filter(b => b.remainingRounds > 0);
      }
    }

    // 衰减 V6 限时 3 轮附魔、临时卫星与记忆事件冷却
    const rogueNow = this.getV6SeasonRogue();
    if (rogueNow.tempDirectiveEnchants) {
      for (const did of Object.keys(rogueNow.tempDirectiveEnchants)) {
        const entry = rogueNow.tempDirectiveEnchants[did];
        if (!entry || entry.remainingRounds <= 1) {
          delete rogueNow.tempDirectiveEnchants[did];
        } else {
          entry.remainingRounds -= 1;
        }
      }
    }
    if (rogueNow.tempDirectiveSatellites) {
      for (const did of Object.keys(rogueNow.tempDirectiveSatellites)) {
        const nextList = (rogueNow.tempDirectiveSatellites[did] ?? [])
          .map(s => ({ ...s, remainingRounds: s.remainingRounds - 1 }))
          .filter(s => s.remainingRounds > 0);
        if (nextList.length > 0) rogueNow.tempDirectiveSatellites[did] = nextList;
        else delete rogueNow.tempDirectiveSatellites[did];
      }
    }
    if (this.state.eventMemory) {
      for (const mem of Object.values(this.state.eventMemory)) {
        if (mem && (mem.cooldownRounds ?? 0) > 0) {
          mem.cooldownRounds = Math.max(0, (mem.cooldownRounds ?? 0) - 1);
        }
      }
    }

    // 验收延迟标签与跨轮次事件条件（2连胜、零封、指定球员进球、80分钟后不败等）
    this.evaluateDelayedRewardTags(userFixture, userMatchResult, userWon, myGoals, oppGoals, userSide);

    this.captureSeasonMemory(userFixture, userMatchResult, userClubNow);

    const completedRound = this.state.currentRound;
    this.advanceAfterRound();
    if (this.state.phase !== 'SEASON_END') {
      const nextFx = this.getUserCurrentFixture();
      const nextOppId = nextFx ? (nextFx.homeClubId === userClubNow.id ? nextFx.awayClubId : nextFx.homeClubId) : undefined;
      // 严谨扫描本场赛况与球员成长数值，动态触发本季 3 幕主线章节卡
      evaluateSeasonStoryAfterMatch({
        state: this.state,
        club: userClubNow,
        fixture: userFixture,
        matchResult: userMatchResult,
        standings: this.getStandings(),
        totalRounds: this.getTotalRegularRounds(),
        completedRound,
        userWon,
        userDrew: myGoals === oppGoals,
        myGoals,
        oppGoals,
        userSide,
        nextOpponentClubId: nextOppId,
      });
      this.state.interMatchPrep = createInterMatchPrep(this.state, userClubNow);
      this.state.pendingPostMatchReward = this.createPostMatchRewardState(userWon, completedRound);
      if (this.state.phase === 'REGULAR_SEASON' && !this.state.pendingStoryEvent) {
        const chrEvent = evaluateChronicleTrigger(this.state, userClubNow, this.getStandings());
        if (chrEvent) this.state.pendingStoryEvent = chrEvent;
      }
    } else {
      this.state.pendingPostMatchReward = null;
      this.state.interMatchPrep = null;
    }
  }

  public claimTutorialCardUnlock(): boolean {
    const rw = this.state.pendingPostMatchReward;
    const tc = rw?.tutorialCardUnlock;
    if (!tc || tc.claimed) return false;

    const club = this.getUserClub();
    const deck = this.getCoachDeck();
    if (!deck.some(c => c.id === tc.card.id)) {
      deck.push(tc.card);
    }
    const presets = this.getDeckPresets();
    const activePr = presets[this.getActiveDeckPresetIdx()] ?? presets[0];
    if (activePr) {
      if (!activePr.cardIds.includes(tc.card.id)) {
        activePr.cardIds.unshift(tc.card.id);
      }
      const base0 = getStyleBaseCards(club.style)[0]?.id;
      if (base0) {
        const prevOrd = activePr.orderedKeys?.filter(k => k !== tc.card.id) ?? [];
        const bIdx = prevOrd.indexOf(base0);
        if (bIdx >= 0) {
          prevOrd.splice(bIdx + 1, 0, tc.card.id);
          activePr.orderedKeys = prevOrd;
        }
      }
    }
    tc.claimed = true;
    return true;
  }

  private addScoutIntelSynced(delta: number): void {
    const prep = this.state.interMatchPrep;
    const intel = prep?.matchupIntel;
    if (!prep || !intel) return;
    const club = this.getUserClub();
    const rec = getOpponentIntelRecord(this.state, intel.oppClubId);
    rec.familiarity = Math.max(0, Math.min(100, rec.familiarity + delta));
    const prevWeather = prep.weather;
    const refreshed = buildOpponentMatchupIntel(this.state, club);
    if (refreshed) {
      refreshed.chosenCounterId = intel.chosenCounterId;
      refreshed.spotCorrect = intel.spotCorrect;
      refreshed.scoutedThisRound = intel.scoutedThisRound;
      const prevTemp = intel.tempBonusTacticalMoves ?? 0;
      const nextTemp = Math.min(1, delta >= 40 ? Math.max(prevTemp, 1) : prevTemp);
      refreshed.tempBonusTacticalMoves = nextTemp;
      const analyticsLv = this.getMetaLevels().analytics ?? 0;
      const newCap = 4 + (analyticsLv >= 3 ? 1 : 0) + (analyticsLv >= 7 ? 1 : 0) + (rec.familiarity >= 65 ? 1 : 0) + nextTemp;
      refreshed.maxTacticalMoves = Math.max(intel.maxTacticalMoves ?? 4, newCap);
      prep.matchupIntel = refreshed;
      prep.weather = prevWeather;
    }
  }

  private buildMemoryEventContext(): MemoryEventGenContext {
    return {
      state: this.state,
      club: this.getUserClub(),
      tier: this.state.currentTier ?? 7,
      round: this.state.currentRound,
      season: this.state.seasonNumber ?? 1,
      funds: this.getClubFunds(),
      prepActionsLeft: this.state.interMatchPrep?.actionsLeft ?? 0,
      recentMemoryEventIds: this.state.recentMemoryEventIds ?? [],
    };
  }

  private buildMemoryEventHelpers(): MemoryEventResolveHelpers {
    const club = this.getUserClub();
    const roster = this.getClubRoster();
    const ast = this.getV6Astrolabe();
    const rogue = this.getV6SeasonRogue();
    const tier = this.state.currentTier ?? 7;

    return {
      addClubFunds: (amt: number) => { this.addClubFunds(amt); },
      spendClubFunds: (amt: number) => this.spendClubFunds(amt),
      addMeta: (amt: number) => { this.state.metaPointsTotal = Math.max(0, this.state.metaPointsTotal + amt); },
      addScoutIntel: (amt: number) => { this.addScoutIntelSynced(amt); },
      addPrepActions: (amt: number) => {
        if (this.state.interMatchPrep) {
          this.state.interMatchPrep.actionsLeft = Math.max(0, this.state.interMatchPrep.actionsLeft + amt);
        }
      },
      addDelayedTag: (tag: DelayedRewardTag) => {
        this.state.delayedRewardTags = this.state.delayedRewardTags ?? [];
        this.state.delayedRewardTags.push(tag);
      },
      grantRelicOrUpgrade: (preferredIds?: V6RelicId[], allowMythic = true): string => {
        const maxRelics = getV6TierCaps(this.getBestTierReached()).maxRelics;
        const maxLv = getMaxRelicLevelForTier(tier);
        const allIds = (preferredIds?.length ? preferredIds : (Object.keys(V6_RELICS) as V6RelicId[]))
          .filter(id => !!V6_RELICS[id] && (allowMythic || V6_RELICS[id].rarity !== 'mythic'));
        rogue.seasonRelicLevels = rogue.seasonRelicLevels ?? {};
        const ownedUp = allIds.find(id => rogue.seasonRelics.includes(id) && getRelicLevel(rogue, id) < maxLv);
        if (ownedUp) {
          const nextLv = Math.min(maxLv, getRelicLevel(rogue, ownedUp) + 1) as V6RelicLevel;
          rogue.seasonRelicLevels[ownedUp] = nextLv;
          this.recordCollectedRelic(ownedUp);
          return t('lm.helper.relic_up', { name: V6_RELICS[ownedUp].name, lv: nextLv });
        }
        const newPick = allIds.find(id => !rogue.seasonRelics.includes(id));
        if (newPick && rogue.seasonRelics.length < maxRelics) {
          rogue.seasonRelics.push(newPick);
          rogue.seasonRelicLevels[newPick] = 1;
          this.recordCollectedRelic(newPick);
          return t('lm.helper.relic_new', { name: V6_RELICS[newPick].name });
        }
        const anyUp = rogue.seasonRelics.find(id => getRelicLevel(rogue, id) < maxLv);
        if (anyUp) {
          const nextLv = Math.min(maxLv, getRelicLevel(rogue, anyUp) + 1) as V6RelicLevel;
          rogue.seasonRelicLevels[anyUp] = nextLv;
          return t('lm.helper.relic_up', { name: V6_RELICS[anyUp].name, lv: nextLv });
        }
        this.addClubFunds(80);
        return t('lm.helper.relic_full');
      },
      grantRandomEnchant: (): string => {
        const pool = Array.from(new Set([...ast.checkpointPools.s1, ...ast.unlockedDirectives])).filter(id => !!V6_DIRECTIVE_MAP[id]);
        const targetId = pool.find(id => !rogue.directiveEnchants[id]) ?? pool[0];
        if (!targetId) {
          this.addClubFunds(50);
          return t('lm.helper.meta_fallback');
        }
        const eIds = Object.keys(V6_DIRECTIVE_ENCHANTS) as V6DirectiveEnchantId[];
        const eId = eIds[Math.floor(Math.random() * eIds.length)];
        rogue.directiveEnchants[targetId] = eId;
        return t('lm.helper.enchant', { card: V6_DIRECTIVE_MAP[targetId].name, ench: V6_DIRECTIVE_ENCHANTS[eId].name });
      },
      grantRandomOverclock: (): string => {
        const pool = Array.from(new Set([...ast.checkpointPools.s1, ...ast.unlockedDirectives])).filter(id => !!V6_DIRECTIVE_MAP[id]);
        const targetId = pool.find(id => !rogue.overclockedDirectives.includes(id)) ?? pool[0];
        if (!targetId) {
          this.addClubFunds(50);
          return t('lm.helper.meta_fallback');
        }
        if (!rogue.overclockedDirectives.includes(targetId)) rogue.overclockedDirectives.push(targetId);
        return t('lm.helper.overclock', { card: V6_DIRECTIVE_MAP[targetId].name });
      },
      grantRandomSkillOverload: (): string => {
        const sid = ast.equippedSkills.find(id => !rogue.overloadedSkills.includes(id)) ?? ast.equippedSkills[0];
        if (!sid || !V6_ACTIVE_SKILL_MAP[sid]) {
          this.addClubFunds(50);
          return t('lm.helper.meta_fallback');
        }
        if (!rogue.overloadedSkills.includes(sid)) rogue.overloadedSkills.push(sid);
        return t('lm.helper.overload', { skill: V6_ACTIVE_SKILL_MAP[sid].name });
      },
      grantBorrowedFusion: (): string => {
        const cands = V6_FUSION_KEYSTONES.filter(f => !ast.unlockedFusions.includes(f.id) && rogue.borrowedFusion?.id !== f.id);
        const f = cands[Math.floor(Math.random() * Math.max(1, cands.length))] ?? V6_FUSION_KEYSTONES[0];
        const br: 'A' | 'B' = Math.random() < 0.5 ? 'A' : 'B';
        rogue.borrowedFusion = { id: f.id, branch: br };
        return t('lm.helper.fusion', { name: f.name, br });
      },
      recruitPlayer: (p: DraftPlayer) => {
        const copy = JSON.parse(JSON.stringify(p)) as DraftPlayer;
        copy.isNewSigning = true;
        if (club.squad.length < MAX_CLUB_ROSTER) {
          club.squad.push(copy);
        } else {
          const starterSet = new Set(club.starterIds);
          const dropIdx = club.squad
            .map((x, idx) => ({ idx, ca: x.ca, starter: starterSet.has(x.id) }))
            .filter(x => !x.starter && club.squad[x.idx].role !== 'GK')
            .sort((a, b) => a.ca - b.ca)[0]?.idx ?? (club.squad.length - 1);
          club.squad[dropIdx] = copy;
        }
        if (roster.length < MAX_CLUB_ROSTER) {
          roster.push(JSON.parse(JSON.stringify(copy)));
        }
      },
      pushEventNews: (headline: string, summary: string, body: string, tag?: string) => {
        this.state.pendingEventNews = this.state.pendingEventNews ?? [];
        this.state.pendingEventNews.push({ headline, summary, body, tag });
      },
    };
  }

  private evaluateDelayedRewardTags(
    _fixture: FixtureMatch,
    matchRes: MatchState,
    userWon: boolean,
    myGoals: number,
    oppGoals: number,
    userSide: 'home' | 'away'
  ): void {
    const tags = this.state.delayedRewardTags;
    if (!tags || tags.length === 0) return;

    const club = this.getUserClub();
    const helpers = this.buildMemoryEventHelpers();
    const unbeaten = myGoals >= oppGoals;
    const cleanSheet = oppGoals === 0;

    // 计算 80 分钟后是否丢球/落后：检查 80 分钟后我方净胜球 >= 0 且最终不败
    let oppGoalsAfter80 = 0;
    let myGoalsAfter80 = 0;
    for (const ev of matchRes.events ?? []) {
      if (ev.type === 'goal' && ev.minute >= 80) {
        if (ev.team === userSide) myGoalsAfter80++;
        else oppGoalsAfter80++;
      }
    }
    const unbeatenAfter80 = unbeaten && myGoalsAfter80 >= oppGoalsAfter80;

    const scorerIds = new Set(
      [...matchRes.players, ...(matchRes.subbedOutPlayers ?? [])]
        .filter(p => p.team === userSide && p.matchStats.goals > 0)
        .map(p => p.id)
    );

    const remaining: DelayedRewardTag[] = [];
    for (const tag of tags) {
      if (tag.trigger === 'extra_pick_next') {
        remaining.push(tag);
        continue;
      }

      let fulfilled = false;
      tag.remainingMatches -= 1;

      if (tag.trigger === 'next_win_double') {
        if (userWon) fulfilled = true;
      } else if (tag.trigger === 'unbeaten_next') {
        if (unbeaten) fulfilled = true;
      } else if (tag.trigger === 'clean_sheet_within') {
        if (cleanSheet) fulfilled = true;
      } else if (tag.trigger === 'player_goal_within') {
        if (tag.targetPlayerId && scorerIds.has(tag.targetPlayerId)) fulfilled = true;
      } else if (tag.trigger === 'win_streak_2') {
        tag.progress = userWon ? (tag.progress ?? 0) + 1 : 0;
        if (tag.progress >= (tag.targetCount ?? 2)) fulfilled = true;
      } else if (tag.trigger === 'unbeaten_after_min80') {
        tag.progress = unbeatenAfter80 ? (tag.progress ?? 0) + 1 : 0;
        if (tag.progress >= (tag.targetCount ?? 2)) fulfilled = true;
      } else if (tag.trigger === 'rounds_countdown') {
        if (tag.remainingMatches <= 0) fulfilled = true;
      }

      if (fulfilled) {
        const rw = tag.reward;
        if (rw.fundsDelta) helpers.addClubFunds(rw.fundsDelta);
        if (rw.metaDelta) helpers.addMeta(rw.metaDelta);
        if (rw.prepActionsDelta) helpers.addPrepActions(rw.prepActionsDelta);
        if (rw.scoutIntelDelta) helpers.addScoutIntel(rw.scoutIntelDelta);
        if (rw.extraPicks) {
          this.state.postMatchExtraPicks = (this.state.postMatchExtraPicks ?? 0) + rw.extraPicks;
        }
        if (rw.grantRelicUpgrade) helpers.grantRelicOrUpgrade(undefined, true);
        if (rw.grantEnchant) helpers.grantRandomEnchant();
        if (rw.grantOverclock) helpers.grantRandomOverclock();
        if (rw.grantTempGoldTrait) {
          const tp = (tag.targetPlayerId ? club.squad.find(p => p.id === tag.targetPlayerId) : undefined)
            ?? [...club.squad].sort((a, b) => b.ca - a.ca)[0];
          if (tp) {
            tp.tempTraits = tp.tempTraits ?? [];
            tp.tempTraits.push({ trait: rw.grantTempGoldTrait.trait, tier: 'gold', remainingMatches: rw.grantTempGoldTrait.rounds });
          }
        }
        if (rw.teamAttrDelta) {
          for (const p of club.squad) {
            p.attributes[rw.teamAttrDelta.attr] = Math.min(99, p.attributes[rw.teamAttrDelta.attr] + rw.teamAttrDelta.delta);
            p.ca = Math.min(p.pa ?? p.ca, computeWeightedCA(p.role, p.attributes));
          }
        }
        if (rw.memoryFlag && tag.linkedEventId) {
          this.state.eventMemory = this.state.eventMemory ?? {};
          const mem = this.state.eventMemory[tag.linkedEventId];
          if (mem) {
            mem.flags = Array.from(new Set([...(mem.flags ?? []), rw.memoryFlag]));
            mem.cooldownRounds = 0; // 条件达成后尽快复遇兑现
          }
        }
        if (rw.newsHeadline) {
          helpers.pushEventNews(rw.newsHeadline, rw.newsSummary ?? tag.desc, t('lm.tag.fulfilled_body', { label: tag.label, desc: tag.desc }), t('lm.tag.fulfilled_tag'));
        }
      } else if (tag.remainingMatches > 0) {
        remaining.push(tag);
      }
    }
    this.state.delayedRewardTags = remaining;
  }

  private dealDirectOptionsForCurrentState(won: boolean, completedRound: number, isMilestone: boolean): PostMatchRewardOption[] {
    const options = dealDirectPostMatchOptions({
      state: this.state,
      club: this.getUserClub(),
      ast: this.getV6Astrolabe(),
      rogue: this.getV6SeasonRogue(),
      metaLevels: this.getMetaLevels(),
      tier: this.state.currentTier ?? 7,
      bestTier: this.getBestTierReached(),
      round: completedRound,
      season: this.state.seasonNumber ?? 1,
      won,
      winlessStreak: this.state.winlessStreak ?? 0,
      isMilestone,
      funds: this.getClubFunds(),
      prepActionsLeft: this.state.interMatchPrep?.actionsLeft ?? 0,
    });
    const usedGambles = options.map(o => o.gamble?.eventId).filter((x): x is string => !!x);
    if (usedGambles.length > 0) {
      this.state.recentGambleEventIds = [...(this.state.recentGambleEventIds ?? []), ...usedGambles].slice(-12);
    }
    return options;
  }

  private createPostMatchRewardState(won: boolean, completedRound = this.state.currentRound): PostMatchRewardState {
    const cadence = getRoundCadence(completedRound, this.state.winlessStreak ?? 0);
    const isMilestone = this.getReDraftRounds().has(completedRound);
    const rogue = this.getV6SeasonRogue();
    const scoutWireLv = rogue.seasonRelics.includes('scout_wire') ? getRelicLevel(rogue, 'scout_wire') : 0;
    const baseRerolls = 1 + (scoutWireLv >= 2 ? 2 : scoutWireLv === 1 ? 1 : 0);

    // 消耗“下次 3 选 2”延迟标签；复仇剧本击败宿敌当轮自动升级为 3 选 2
    const rivalWinBonus = this.state.storyline?.id === 'revenge' && this.state.seasonStoryState?.beatRivalThisRound ? 1 : 0;
    const extraPicks = Math.min(2, (this.state.postMatchExtraPicks ?? 0) + rivalWinBonus);
    if ((this.state.postMatchExtraPicks ?? 0) > 0) {
      this.state.postMatchExtraPicks = 0;
      if (this.state.delayedRewardTags) {
        this.state.delayedRewardTags = this.state.delayedRewardTags.filter(t => t.trigger !== 'extra_pick_next');
      }
    }

    const options = this.dealDirectOptionsForCurrentState(won, completedRound, isMilestone);
    const cats = options.map(o => o.category);
    this.state.recentRewardCategories = cats;

    return {
      round: completedRound,
      won,
      cadence,
      isMilestone,
      rerollsLeft: baseRerolls,
      picksRemaining: 1 + extraPicks,
      pickedOptionIds: [],
      categories: cats,
      chosenCategory: cats[0] ?? 'craft_card',
      options,
      pendingStatOptionId: null,
      pendingPlayerSelectMode: null,
      pendingEventOptionId: null,
      completed: false,
    };
  }

  public rerollPostMatchReward(): { ok: boolean; costLabel?: string; reason?: string } {
    const rw = this.state.pendingPostMatchReward;
    if (!rw || rw.completed) return { ok: false, reason: t('lm.rw.err_no_reroll') };
    if (rw.pendingStatOptionId || rw.pendingEventOptionId) return { ok: false, reason: t('lm.rw.err_busy') };
    if ((rw.rerollsLeft ?? 0) <= 0) return { ok: false, reason: t('lm.rw.err_reroll_empty') };

    let costLabel = '';
    const rogue = this.getV6SeasonRogue();
    const scoutWireLv = rogue.seasonRelics.includes('scout_wire') ? getRelicLevel(rogue, 'scout_wire') : 0;
    if (scoutWireLv >= 3 && (rw.rerollsLeft ?? 0) >= 3) {
      costLabel = t('lm.rw.cost_scout3');
    } else if (this.state.metaPointsTotal >= 2) {
      this.state.metaPointsTotal -= 2;
      costLabel = t('lm.rw.cost_meta');
    } else {
      return { ok: false, reason: t('lm.rw.err_reroll_cost') };
    }

    rw.rerollsLeft = (rw.rerollsLeft ?? 1) - 1;
    const options = this.dealDirectOptionsForCurrentState(rw.won, rw.round, !!rw.isMilestone);
    rw.options = options;
    rw.categories = options.map(o => o.category);
    rw.chosenCategory = rw.categories[0] ?? 'craft_card';
    rw.pickedOptionIds = [];
    return { ok: true, costLabel };
  }

  /**
   * 旧版两步盲盒兼容垫片：一步到位模式下 options 已直接就绪
   */
  public pickPostMatchRewardCategory(cat: PostMatchRewardCategory): { ok: boolean; reason?: string } {
    const rw = this.state.pendingPostMatchReward;
    if (!rw || rw.completed) return { ok: false, reason: t('lm.rw.err_none') };
    if (rw.options && rw.options.length > 0) {
      rw.chosenCategory = cat;
      return { ok: true };
    }
    const options = this.dealDirectOptionsForCurrentState(rw.won, rw.round, !!rw.isMilestone);
    rw.options = options;
    rw.categories = options.map(o => o.category);
    rw.chosenCategory = cat;
    return { ok: true };
  }

  public closePendingPostMatchEvent(): void {
    const rw = this.state.pendingPostMatchReward;
    if (rw) {
      rw.pendingEventOptionId = null;
      rw.pendingStatOptionId = null;
      rw.pendingPlayerSelectMode = null;
    }
  }

  private finalizePostMatchPick(rw: PostMatchRewardState, optionId: string, summary: string): void {
    rw.pickedOptionIds = Array.from(new Set([...(rw.pickedOptionIds ?? []), optionId]));
    rw.pendingStatOptionId = null;
    rw.pendingPlayerSelectMode = null;
    rw.pendingEventOptionId = null;
    const left = Math.max(0, (rw.picksRemaining ?? 1) - 1);
    rw.picksRemaining = left;
    rw.summaryText = rw.summaryText && left === 0 && rw.pickedOptionIds.length > 1
      ? `${rw.summaryText} ｜ ${summary}`
      : summary;
    if (left <= 0 || rw.pickedOptionIds.length >= rw.options.length) {
      rw.completed = true;
      // 若本轮刷出了剧本主线章节卡但玩家放弃未选，进入冷却后仍可再次触发
      const offeredStoryOpt = rw.options.find(o => o.isStorylineChapter);
      if (offeredStoryOpt && !rw.pickedOptionIds.includes(offeredStoryOpt.id) && this.state.seasonStoryState) {
        this.state.seasonStoryState.cooldownRounds = this.getTotalRegularRounds() <= 10 ? 1 : 2;
      }
    }
  }

  public resolvePostMatchEventChoice(
    optionId: string,
    choiceKey: 'A' | 'B' | 'C'
  ): { ok: boolean; summary?: string; reason?: string } {
    const rw = this.state.pendingPostMatchReward;
    if (!rw || rw.completed) return { ok: false, reason: t('lm.rw.err_done') };
    const opt = rw.options.find(o => o.id === optionId);
    if (!opt?.interactiveEvent) return { ok: false, reason: t('lm.rw.err_no_event') };
    if ((rw.pickedOptionIds ?? []).includes(optionId)) return { ok: false, reason: t('lm.rw.err_picked') };

    const res = opt.isStorylineChapter && opt.storylineAct
      ? resolveSeasonStoryChoice(
          this.state,
          this.getUserClub(),
          opt.storylineAct,
          choiceKey,
          this.buildMemoryEventHelpers()
        )
      : resolveMemoryEventChoice(
          this.buildMemoryEventContext(),
          opt.interactiveEvent.eventId,
          choiceKey,
          this.buildMemoryEventHelpers()
        );
    if (!res.ok) return { ok: false, reason: (res as { reason?: string }).reason ?? t('lm.rw.err_resolve_fail') };

    opt.interactiveEvent.chosenKey = choiceKey;
    opt.interactiveEvent.resolvedText = res.summary;
    this.finalizePostMatchPick(rw, optionId, res.summary);
    return { ok: true, summary: res.summary };
  }

  public applyRoleConversion(
    playerId: string,
    spec: RoleConversionSpec
  ): { ok: boolean; summary?: string; reason?: string } {
    const club = this.getUserClub();
    const roster = this.getClubRoster();
    const target = club.squad.find(p => p.id === playerId);
    if (!target) return { ok: false, reason: t('lm.rw.err_no_target') };
    if (target.role === 'GK') return { ok: false, reason: t('lm.rw.err_gk_convert') };
    const clampAttr = (v: number) => Math.max(20, Math.min(99, v));

    if (spec.mode === 'promote_primary') {
      const secList = target.secondaryRoles ?? [];
      const formTarget = secList.find(r => spec.preferredRoles.includes(r)) ?? secList[0];
      if (formTarget) {
        const oldPrimary = target.role;
        target.role = formTarget;
        target.secondaryRoles = Array.from(new Set([oldPrimary, ...secList.filter(r => r !== formTarget)]));
        target.attributes.positioning = clampAttr(target.attributes.positioning + 1);
        target.attributes.composure = clampAttr(target.attributes.composure + 1);
        target.ca = Math.min(target.pa ?? target.ca, computeWeightedCA(target.role, target.attributes));
        const rIdx = roster.findIndex(r => r.id === target.id);
        if (rIdx >= 0) roster[rIdx] = JSON.parse(JSON.stringify(target));
        return {
          ok: true,
          summary: t('lm.rw.convert_promote', { name: target.name, next: formTarget, old: oldPrimary, ca: target.ca }),
        };
      }
      // 无次选位时直接按阵型定向扶正
      const fallbackRole = spec.preferredRoles.find(r => r !== target.role) ?? 'CM';
      const oldPrimary = target.role;
      target.role = fallbackRole;
      target.secondaryRoles = Array.from(new Set([oldPrimary, ...(target.secondaryRoles ?? [])]));
      target.attributes.positioning = clampAttr(target.attributes.positioning + 1);
      target.attributes.composure = clampAttr(target.attributes.composure + 1);
      target.ca = Math.min(target.pa ?? target.ca, computeWeightedCA(target.role, target.attributes));
      const rIdx = roster.findIndex(r => r.id === target.id);
      if (rIdx >= 0) roster[rIdx] = JSON.parse(JSON.stringify(target));
      return {
        ok: true,
        summary: t('lm.rw.convert_primary', { name: target.name, next: fallbackRole, ca: target.ca }),
      };
    }

    // targeted_secondary：优先习得当前阵型需要但该球员尚未拥有的位置（例如边锋 LW/RW -> ST/LWB/RWB）
    const existing = new Set([target.role, ...(target.secondaryRoles ?? [])]);
    const compatPool = SECONDARY_ROLE_POOL[target.role] ?? [];
    const formPick =
      spec.preferredRoles.find(r => !existing.has(r) && compatPool.includes(r)) ??
      spec.preferredRoles.find(r => !existing.has(r)) ??
      compatPool.find(r => !existing.has(r));

    target.secondaryRoles = [...(target.secondaryRoles ?? [])];
    if (formPick && !target.secondaryRoles.includes(formPick)) {
      target.secondaryRoles.push(formPick);
    }
    target.attributes.positioning = clampAttr(target.attributes.positioning + 1);
    target.attributes.passing = clampAttr(target.attributes.passing + 1);
    target.ca = Math.min(target.pa ?? target.ca, computeWeightedCA(target.role, target.attributes));
    const rIdx = roster.findIndex(r => r.id === target.id);
    if (rIdx >= 0) roster[rIdx] = JSON.parse(JSON.stringify(target));

    return {
      ok: true,
      summary: formPick
        ? t('lm.rw.convert_sec', { name: target.name, role: formPick, ca: target.ca })
        : t('lm.rw.convert_all', { name: target.name, ca: target.ca }),
    };
  }

  public applyPostMatchRewardOption(
    optionId: string,
    targetPlayerId?: string
  ): { ok: boolean; needsTarget?: boolean; needsEventChoice?: boolean; summary?: string; gambleTier?: GambleOutcomeTier; reason?: string } {
    const rw = this.state.pendingPostMatchReward;
    if (!rw || rw.completed) return { ok: false, reason: t('lm.rw.err_done') };
    if ((rw.pickedOptionIds ?? []).includes(optionId)) return { ok: false, reason: t('lm.rw.err_picked_round') };
    const opt = rw.options.find(o => o.id === optionId);
    if (!opt) return { ok: false, reason: t('lm.rw.err_no_opt') };

    const club = this.getUserClub();
    const roster = this.getClubRoster();
    const clampAttr = (v: number) => Math.max(20, Math.min(99, v));

    // 1. A/B/C 记忆事件：展开档案决策弹层
    if (opt.interactiveEvent) {
      rw.pendingEventOptionId = opt.id;
      return { ok: true, needsEventChoice: true };
    }

    // 2. 定向位置改造 / 代打扶正：打开选人抽屉
    if (opt.roleConversion) {
      if (!targetPlayerId) {
        rw.pendingStatOptionId = opt.id;
        rw.pendingPlayerSelectMode = 'role_convert';
        return { ok: true, needsTarget: true };
      }
      const res = this.applyRoleConversion(targetPlayerId, opt.roleConversion);
      if (!res.ok) return res;
      this.finalizePostMatchPick(rw, opt.id, res.summary!);
      return { ok: true, summary: res.summary };
    }

    // 3. 俱乐部运营卡（资金 / 情报 / 医疗 / 备战 / Meta）
    if (opt.opsReward) {
      const op = opt.opsReward;
      if (op.fundsDelta) this.addClubFunds(op.fundsDelta);
      if (op.metaDelta) this.state.metaPointsTotal += op.metaDelta;
      if (op.prepActionsDelta && this.state.interMatchPrep) {
        this.state.interMatchPrep.actionsLeft = Math.max(0, this.state.interMatchPrep.actionsLeft + op.prepActionsDelta);
      }
      if (op.scoutIntelDelta) this.addScoutIntelSynced(op.scoutIntelDelta);
      if (op.fitnessDelta || op.clearStrain) {
        for (const p of club.squad) {
          if (op.fitnessDelta) p.fitness = Math.min(100, (p.fitness ?? 100) + op.fitnessDelta);
          if (op.clearStrain) p.strainWarning = false;
        }
      }
      this.finalizePostMatchPick(rw, opt.id, op.description);
      return { ok: true, summary: op.description };
    }

    // 4. Balatro 式延迟标签卡
    if (opt.delayedTagReward) {
      const tag = JSON.parse(JSON.stringify(opt.delayedTagReward)) as DelayedRewardTag;
      if (tag.trigger === 'extra_pick_next') {
        this.state.postMatchExtraPicks = (this.state.postMatchExtraPicks ?? 0) + (tag.reward.extraPicks ?? 1);
      }
      this.state.delayedRewardTags = this.state.delayedRewardTags ?? [];
      this.state.delayedRewardTags.push(tag);
      const summary = t('lm.rw.tag_mounted', { label: tag.label, desc: tag.desc });
      this.finalizePostMatchPick(rw, opt.id, summary);
      return { ok: true, summary };
    }

    // 5. 动态确定性契约卡
    if (opt.dynamicContract) {
      const dc = opt.dynamicContract;
      const c = dc.cost;
      const r = dc.reward;
      if (c.fundsDelta && !this.spendClubFunds(c.fundsDelta)) {
        return { ok: false, reason: t('lm.deck.err_funds', { amt: formatAmount(c.fundsDelta) }) };
      }
      if (c.fitnessDelta) {
        for (const p of club.squad) p.fitness = Math.max(25, (p.fitness ?? 100) + c.fitnessDelta);
      }
      if (c.lockFitness) {
        for (const p of club.squad) p.fitness = c.lockFitness;
      }
      if (c.prepActionsDelta && this.state.interMatchPrep) {
        this.state.interMatchPrep.actionsLeft = Math.max(0, this.state.interMatchPrep.actionsLeft + c.prepActionsDelta);
      }
      if (c.vetStaminaPenalty) {
        for (const p of club.squad) {
          if (p.age >= 28) p.fitness = Math.max(25, (p.fitness ?? 100) - c.vetStaminaPenalty);
        }
      }
      if (c.attShootPenalty) {
        for (const p of club.squad) {
          if (['ST', 'LW', 'RW'].includes(p.role)) {
            p.tempAttrBuffs = p.tempAttrBuffs ?? [];
            p.tempAttrBuffs.push({ id: `dc_pen_${rw.round}`, label: t('lm.rw.dc_pen'), attr: 'shooting', delta: -c.attShootPenalty, remainingRounds: 3 });
          }
        }
      }

      if (r.fundsDelta) this.addClubFunds(r.fundsDelta);
      if (r.metaDelta) this.state.metaPointsTotal += r.metaDelta;
      if (r.prepActionsDelta && this.state.interMatchPrep) {
        this.state.interMatchPrep.actionsLeft += r.prepActionsDelta;
      }
      if (r.scoutIntelDelta) this.addScoutIntelSynced(r.scoutIntelDelta);
      if (r.teamFamiliarityDelta) {
        for (const p of club.squad) {
          p.formationFamiliarity = p.formationFamiliarity ?? {};
          p.formationFamiliarity[club.formation] = Math.min(100, this.getPlayerFamiliarity(p, club.formation) + r.teamFamiliarityDelta);
        }
      }
      if (r.pairChemistryDelta) {
        const links = this.getChemistryLinks();
        const squadMap = new Map(club.squad.map(p => [p.id, p]));
        const specs = getFormationLinks(club, squadMap);
        if (specs.length > 0) {
          const picked = specs[Math.floor(Math.random() * specs.length)];
          const lk = getOrCreateChemistryLink(links, picked.playerA, picked.playerB);
          lk.score = Math.min(100, lk.score + r.pairChemistryDelta);
          if (lk.score >= 85) lk.title = t('lm.post.gold_link');
        }
      }
      if (r.clearStrain || r.staminaCapDelta) {
        for (const p of club.squad) {
          if (r.clearStrain) p.strainWarning = false;
          if (r.staminaCapDelta) {
            p.attributes.stamina = clampAttr(p.attributes.stamina + r.staminaCapDelta);
            p.ca = Math.min(p.pa ?? p.ca, computeWeightedCA(p.role, p.attributes));
          }
        }
      }
      if (r.attBoost) {
        const rds = r.attBoost.rounds ?? 3;
        for (const p of club.squad) {
          if (['ST', 'LW', 'RW', 'CAM', 'CM', 'LM', 'RM'].includes(p.role)) {
            p.tempAttrBuffs = p.tempAttrBuffs ?? [];
            if (r.attBoost.shooting) p.tempAttrBuffs.push({ id: `dc_as_${rw.round}`, label: t('lm.rw.dc_as'), attr: 'shooting', delta: r.attBoost.shooting, remainingRounds: rds });
            if (r.attBoost.pace) p.tempAttrBuffs.push({ id: `dc_ap_${rw.round}`, label: t('lm.rw.dc_ap'), attr: 'pace', delta: r.attBoost.pace, remainingRounds: rds });
          }
        }
      }
      if (r.defBoost) {
        const rds = r.defBoost.rounds ?? 3;
        for (const p of club.squad) {
          p.tempAttrBuffs = p.tempAttrBuffs ?? [];
          if (p.role === 'GK' && r.defBoost.goalkeeping) {
            p.tempAttrBuffs.push({ id: `dc_dg_${rw.round}`, label: t('lm.rw.dc_dg'), attr: 'goalkeeping', delta: r.defBoost.goalkeeping, remainingRounds: rds });
          } else if (['CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM'].includes(p.role) && r.defBoost.defending) {
            p.tempAttrBuffs.push({ id: `dc_dd_${rw.round}`, label: t('lm.rw.dc_dd'), attr: 'defending', delta: r.defBoost.defending, remainingRounds: rds });
          }
        }
      }
      if (r.u23Boost) {
        for (const p of club.squad) {
          if (p.age <= 23) {
            p.attributes.passing = clampAttr(p.attributes.passing + r.u23Boost);
            p.attributes.shooting = clampAttr(p.attributes.shooting + r.u23Boost);
            p.attributes.pace = clampAttr(p.attributes.pace + r.u23Boost);
            p.ca = Math.min(p.pa ?? p.ca, computeWeightedCA(p.role, p.attributes));
          }
        }
      }
      if (r.vetBoost) {
        for (const p of club.squad) {
          if (p.age >= 27) {
            p.attributes.composure = clampAttr(p.attributes.composure + r.vetBoost);
            p.attributes.passing = clampAttr(p.attributes.passing + r.vetBoost);
            p.attributes.shooting = clampAttr(p.attributes.shooting + r.vetBoost);
            p.ca = Math.min(p.pa ?? p.ca, computeWeightedCA(p.role, p.attributes));
          }
        }
      }
      if (r.composureAll) {
        for (const p of club.squad) {
          p.attributes.composure = clampAttr(p.attributes.composure + r.composureAll);
          p.ca = Math.min(p.pa ?? p.ca, computeWeightedCA(p.role, p.attributes));
        }
      }
      const summary = t('lm.rw.dc_summary', { prefix: dc.flavorPrefix, cost: dc.costLabel, reward: dc.rewardLabel });
      this.finalizePostMatchPick(rw, opt.id, summary);
      return { ok: true, summary };
    }

    // 6. 新援入队（满编时弹窗选择离队替补替换）
    if (opt.category === 'player' && opt.player) {
      if (club.squad.length >= MAX_CLUB_ROSTER && !targetPlayerId) {
        rw.pendingStatOptionId = opt.id;
        rw.pendingPlayerSelectMode = 'replace_drop';
        return { ok: true, needsTarget: true };
      }
      const p = JSON.parse(JSON.stringify(opt.player)) as DraftPlayer;
      p.isNewSigning = true;
      let summary = t('lm.rw.player_in', { name: p.name, role: p.role, ca: p.ca });
      if (club.squad.length < MAX_CLUB_ROSTER) {
        club.squad.push(p);
        if (roster.length < MAX_CLUB_ROSTER) roster.push(JSON.parse(JSON.stringify(p)));
      } else {
        const dropIdx = club.squad.findIndex(x => x.id === targetPlayerId);
        const safeIdx = dropIdx >= 0 ? dropIdx : (club.squad.length - 1);
        const dropped = club.squad[safeIdx];
        club.squad[safeIdx] = p;
        const sIdx = club.starterIds.indexOf(dropped.id);
        if (sIdx >= 0) club.starterIds[sIdx] = p.id;
        const rIdx = roster.findIndex(x => x.id === dropped.id);
        if (rIdx >= 0) roster[rIdx] = JSON.parse(JSON.stringify(p));
        summary = t('lm.rw.player_swap', { name: p.name, role: p.role, ca: p.ca, old: dropped.name });
      }
      this.finalizePostMatchPick(rw, opt.id, summary);
      return { ok: true, summary };
    }

    // 7. 赛季词条
    if (opt.category === 'season_perk' && opt.perk) {
      club.perks.push(opt.perk);
      const syn = computePerkSynergies(club.perks);
      if (syn.synergies.length > 0) tryUnlockAchievement(this.state, 'ach_synergy');
      if (syn.counts.attack >= 1 && syn.counts.defense >= 1 && syn.counts.control >= 1) {
        tryUnlockAchievement(this.state, 'ach_triple_synergy');
      }
      const summary = t('lm.rw.perk_active', { name: opt.perk.name, desc: opt.perk.description });
      this.finalizePostMatchPick(rw, opt.id, summary);
      return { ok: true, summary };
    }

    // 8. 单体永久特训卡
    if (opt.statBoost) {
      if (!targetPlayerId) {
        rw.pendingStatOptionId = opt.id;
        rw.pendingPlayerSelectMode = 'buff';
        return { ok: true, needsTarget: true };
      }
      const target = club.squad.find(p => p.id === targetPlayerId);
      if (!target) return { ok: false, reason: t('lm.rw.err_no_target') };
      const oldCa = target.ca;
      const wkExtra = this.state.storyline?.id === 'wonderkid' && target.age <= 23 ? 1 : 0;
      const gain = opt.statBoost.delta + wkExtra;
      target.attributes[opt.statBoost.attr] = clampAttr(target.attributes[opt.statBoost.attr] + gain);
      target.ca = Math.min(target.pa ?? target.ca, computeWeightedCA(target.role, target.attributes));
      const rIdx = roster.findIndex(r => r.id === target.id);
      if (rIdx >= 0) roster[rIdx] = JSON.parse(JSON.stringify(target));
      const summary = t('lm.rw.stat_perm', { name: target.name, attr: opt.statBoost.attrLabel, gain, extra: wkExtra > 0 ? t('lm.rw.stat_wk_extra') : '', old: oldCa, cur: target.ca });
      this.finalizePostMatchPick(rw, opt.id, summary);
      return { ok: true, summary };
    }

    // 9. 限时 3 轮属性爆发（单体 / 整线）
    if (opt.tempAttrBoost) {
      const tb = opt.tempAttrBoost;
      if (tb.scope === 'single') {
        if (!targetPlayerId) {
          rw.pendingStatOptionId = opt.id;
          rw.pendingPlayerSelectMode = 'buff';
          return { ok: true, needsTarget: true };
        }
        const target = club.squad.find(p => p.id === targetPlayerId);
        if (!target) return { ok: false, reason: t('lm.rw.err_no_target') };
        target.tempAttrBuffs = target.tempAttrBuffs ?? [];
        target.tempAttrBuffs.push({
          id: `tb_${opt.id}`,
          label: `${tb.attrLabel}+${tb.delta}`,
          attr: tb.attr,
          delta: tb.delta,
          remainingRounds: tb.rounds,
        });
        const summary = t('lm.rw.temp_single', { name: target.name, rounds: tb.rounds, attr: tb.attrLabel, delta: tb.delta });
        this.finalizePostMatchPick(rw, opt.id, summary);
        return { ok: true, summary };
      }
      let cnt = 0;
      for (const p of club.squad) {
        const pLine =
          p.role === 'GK' ? 'GK' :
          ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p.role) ? 'DEF' :
          ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.role) ? 'MID' : 'ATT';
        if (pLine === tb.line) {
          p.tempAttrBuffs = p.tempAttrBuffs ?? [];
          p.tempAttrBuffs.push({
            id: `tbl_${opt.id}`,
            label: `${tb.lineLabel}${tb.attrLabel}+${tb.delta}`,
            attr: tb.attr,
            delta: tb.delta,
            remainingRounds: tb.rounds,
          });
          cnt++;
        }
      }
      const summary = t('lm.rw.temp_line', { line: tb.lineLabel ?? '', cnt, rounds: tb.rounds, attr: tb.attrLabel, delta: tb.delta });
      this.finalizePostMatchPick(rw, opt.id, summary);
      return { ok: true, summary };
    }

    // 10. 临时徽章锻造
    if (opt.category === 'trait_forge' && opt.traitForge) {
      if (!targetPlayerId) {
        rw.pendingStatOptionId = opt.id;
        rw.pendingPlayerSelectMode = 'buff';
        return { ok: true, needsTarget: true };
      }
      const target = club.squad.find(p => p.id === targetPlayerId);
      if (!target) return { ok: false, reason: t('lm.rw.err_no_target') };
      const tf = opt.traitForge;
      const dur = tf.durationRounds ?? 5;
      target.tempTraits = target.tempTraits ? [...target.tempTraits] : [];

      const upsertTempTrait = (trait: string, tier: 'silver' | 'gold', rounds: number) => {
        const existing = target.tempTraits!.find(t => t.trait === trait);
        if (existing) {
          if (tier === 'gold') existing.tier = 'gold';
          existing.remainingMatches = Math.max(existing.remainingMatches, rounds);
        } else {
          target.tempTraits!.push({ trait, tier, remainingMatches: rounds });
        }
      };

      let summary = '';
      if (tf.kind === 'grant_silver' && tf.trait) {
        const trait = target.role === 'GK' && tf.trait !== TRAIT_ID.LONG_BALL && tf.trait !== TRAIT_ID.METRONOME ? TRAIT_ID.SHOT_STOPPER : tf.trait;
        const alreadyGold = target.goldTraits?.includes(trait);
        const alreadySilver = target.silverTraits?.includes(trait) || target.traits?.includes(trait);
        if (alreadyGold) {
          target.attributes.composure = clampAttr(target.attributes.composure + 2);
          target.ca = Math.min(target.pa ?? target.ca, computeWeightedCA(target.role, target.attributes));
          summary = t('lm.rw.trait_has_gold', { name: target.name, trait: tTrait(trait), ca: target.ca });
        } else if (alreadySilver) {
          upsertTempTrait(trait, 'gold', Math.max(3, dur - 2));
          summary = t('lm.rw.trait_up_gold', { name: target.name, trait: tTrait(trait), dur: Math.max(3, dur - 2) });
        } else {
          upsertTempTrait(trait, 'silver', dur);
          summary = t('lm.rw.trait_silver', { name: target.name, trait: tTrait(trait), dur });
        }
      } else if (tf.kind === 'upgrade_gold') {
        const promotable = target.silverTraits?.[0] ?? target.traits?.find(tr => !(target.goldTraits ?? []).includes(tr));
        if (promotable) {
          upsertTempTrait(promotable, 'gold', dur);
          summary = t('lm.rw.trait_promote', { name: target.name, trait: tTrait(promotable), dur });
        } else {
          const fallbackGold = target.role === 'GK' ? TRAIT_ID.SHOT_STOPPER : ['CB', 'LB', 'RB'].includes(target.role) ? TRAIT_ID.SLIDE_TACKLE : TRAIT_ID.METRONOME;
          upsertTempTrait(fallbackGold, 'gold', dur);
          summary = t('lm.rw.trait_awake_gold', { name: target.name, trait: tTrait(fallbackGold), dur });
        }
      } else {
        const res = this.applyRoleConversion(target.id, { mode: 'targeted_secondary', preferredRoles: [], description: '' });
        summary = res.summary ?? t('lm.rw.convert_done', { name: target.name });
      }

      const rIdx = roster.findIndex(r => r.id === target.id);
      if (rIdx >= 0) roster[rIdx] = JSON.parse(JSON.stringify(target));
      this.finalizePostMatchPick(rw, opt.id, summary);
      return { ok: true, summary };
    }

    // 11. 整线永久强化（旧档兼容）
    if (opt.category === 'line_boost' && opt.lineBoost) {
      const lb = opt.lineBoost;
      let count = 0;
      for (const p of club.squad) {
        const pLine =
          p.role === 'GK' ? 'GK' :
          ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p.role) ? 'DEF' :
          ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.role) ? 'MID' : 'ATT';
        if (pLine === lb.line) {
          p.attributes[lb.attr] = clampAttr(p.attributes[lb.attr] + lb.delta);
          p.ca = Math.min(p.pa ?? p.ca, computeWeightedCA(p.role, p.attributes));
          count++;
        }
      }
      const summary = t('lm.rw.line_boost', { line: lb.lineLabel, cnt: count, attr: lb.attrLabel, delta: lb.delta });
      this.finalizePostMatchPick(rw, opt.id, summary);
      return { ok: true, summary };
    }

    // 12. V6 战术构筑（圣物/升星/整季附魔/临时3轮附魔/临时3轮单卫星/超频/双支过载/跨界奇点）
    if (opt.v6RogueReward) {
      const vr = opt.v6RogueReward;
      const rogue = this.getV6SeasonRogue();
      this.state.metaPointsTotal += vr.metaBonus;
      let summary = '';
      if (vr.kind === 'temp_enchant' && vr.targetId && vr.enchantId) {
        rogue.tempDirectiveEnchants = rogue.tempDirectiveEnchants ?? {};
        rogue.tempDirectiveEnchants[vr.targetId] = { enchantId: vr.enchantId, remainingRounds: vr.durationRounds ?? 3 };
        const dName = V6_DIRECTIVE_MAP[vr.targetId]?.name ?? t('lm.rw.card_fb');
        const eName = V6_DIRECTIVE_ENCHANTS[vr.enchantId].name;
        summary = t('lm.rw.v6_temp_ench', { card: dName, ench: eName, dur: vr.durationRounds ?? 3, meta: vr.metaBonus });
      } else if (vr.kind === 'temp_satellite' && vr.targetId && vr.satelliteKey) {
        rogue.tempDirectiveSatellites = rogue.tempDirectiveSatellites ?? {};
        const cur = (rogue.tempDirectiveSatellites[vr.targetId] ?? []).filter(s => s.key !== vr.satelliteKey);
        cur.push({ key: vr.satelliteKey, remainingRounds: vr.durationRounds ?? 3 });
        rogue.tempDirectiveSatellites[vr.targetId] = cur;
        const dName = V6_DIRECTIVE_MAP[vr.targetId]?.name ?? t('lm.rw.card_fb');
        summary = t('lm.rw.v6_temp_sat', { card: dName, sat: vr.satelliteKey, dur: vr.durationRounds ?? 3, meta: vr.metaBonus });
      } else if (vr.kind === 'relic' && vr.relicId) {
        const maxRelics = getV6TierCaps(this.getBestTierReached()).maxRelics;
        const maxRelicLv = getMaxRelicLevelForTier(this.state.currentTier ?? 7);
        const relic = V6_RELICS[vr.relicId];
        rogue.seasonRelicLevels = rogue.seasonRelicLevels ?? {};
        if (rogue.seasonRelics.includes(vr.relicId)) {
          const curLv = getRelicLevel(rogue, vr.relicId);
          const nextLv = Math.min(maxRelicLv, vr.relicLevel ?? (curLv + 1)) as V6RelicLevel;
          rogue.seasonRelicLevels[vr.relicId] = nextLv;
          this.recordCollectedRelic(vr.relicId);
          summary = t('lm.rw.v6_relic_up', { name: relic.name, lv: nextLv, desc: getRelicDescAtLevel(vr.relicId, nextLv), meta: vr.metaBonus });
        } else if (rogue.seasonRelics.length < maxRelics) {
          rogue.seasonRelics.push(vr.relicId);
          rogue.seasonRelicLevels[vr.relicId] = 1;
          this.recordCollectedRelic(vr.relicId);
          summary = t('lm.rw.v6_relic_new', { name: relic.name, cur: rogue.seasonRelics.length, max: maxRelics, meta: vr.metaBonus });
        } else {
          this.recordCollectedRelic(vr.relicId);
          summary = t('lm.rw.v6_relic_full', { meta: vr.metaBonus });
        }
      } else if (vr.kind === 'enchant' && vr.targetId && vr.enchantId) {
        rogue.directiveEnchants[vr.targetId] = vr.enchantId;
        const dName = V6_DIRECTIVE_MAP[vr.targetId]?.name ?? t('lm.rw.card_fb');
        const eName = V6_DIRECTIVE_ENCHANTS[vr.enchantId].name;
        summary = t('lm.rw.v6_ench', { card: dName, ench: eName, meta: vr.metaBonus });
      } else if (vr.kind === 'overclock_dir' && vr.targetId) {
        if (!rogue.overclockedDirectives.includes(vr.targetId)) rogue.overclockedDirectives.push(vr.targetId);
        const dName = V6_DIRECTIVE_MAP[vr.targetId]?.name ?? t('lm.rw.card_fb');
        summary = t('lm.rw.v6_overclock', { card: dName, meta: vr.metaBonus });
      } else if (vr.kind === 'overload_skill' && vr.targetId) {
        if (!rogue.overloadedSkills.includes(vr.targetId)) rogue.overloadedSkills.push(vr.targetId);
        const sName = V6_ACTIVE_SKILL_MAP[vr.targetId]?.name ?? t('lm.rw.skill_fb');
        summary = t('lm.rw.v6_overload', { skill: sName, meta: vr.metaBonus });
      } else if (vr.kind === 'borrow_fusion' && vr.fusionId) {
        const br = vr.fusionBranch ?? 'A';
        rogue.borrowedFusion = { id: vr.fusionId, branch: br };
        const fName = V6_FUSION_MAP[vr.fusionId]?.name ?? t('lm.rw.fusion_fb');
        summary = t('lm.rw.v6_fusion', { name: fName, br, meta: vr.metaBonus });
      }
      this.finalizePostMatchPick(rw, opt.id, summary);
      return { ok: true, summary };
    }

    // 13. 化学连线 / 黄金连线 / 中轴共鸣
    if (opt.chemReward) {
      const cr = opt.chemReward;
      let summary = '';
      if (cr.kind === 'golden_link') {
        const links = this.getChemistryLinks();
        const squadMap = new Map(club.squad.map(p => [p.id, p]));
        const specs = getFormationLinks(club, squadMap);
        const picked = specs.sort((a, b) =>
          getOrCreateChemistryLink(links, a.playerA, a.playerB).score -
          getOrCreateChemistryLink(links, b.playerA, b.playerB).score
        )[0];
        if (picked) {
          const lk = getOrCreateChemistryLink(links, picked.playerA, picked.playerB);
          lk.score = Math.min(100, lk.score + 25);
          lk.title = t('lm.post.gold_link');
          summary = t('lm.rw.chem_gold', { a: picked.playerA.name, b: picked.playerB.name, score: lk.score });
        } else {
          this.state.metaPointsTotal += 4;
          summary = t('lm.rw.chem_fb4');
        }
      } else if (cr.kind === 'spine_boost') {
        const spineRoles = new Set(['GK', 'CB', 'CDM', 'CM', 'CAM', 'ST']);
        const boosted: string[] = [];
        const starterList = club.starterIds
          .map(id => club.squad.find(p => p.id === id))
          .filter((p): p is DraftPlayer => !!p && spineRoles.has(p.role))
          .slice(0, 4);
        for (const p of starterList) {
          p.attributes.composure = clampAttr(p.attributes.composure + 1);
          p.attributes.positioning = clampAttr(p.attributes.positioning + 1);
          p.ca = Math.min(p.pa ?? p.ca, computeWeightedCA(p.role, p.attributes));
          boosted.push(p.name);
        }
        const links = this.getChemistryLinks();
        for (let i = 0; i < starterList.length; i++) {
          for (let j = i + 1; j < starterList.length; j++) {
            const lk = getOrCreateChemistryLink(links, starterList[i], starterList[j]);
            lk.score = Math.min(100, lk.score + 12);
          }
        }
        summary = t('lm.rw.chem_spine', { roles: boosted.join('/') });
      } else {
        for (const p of club.squad) {
          p.formationFamiliarity = p.formationFamiliarity ?? {};
          p.formationFamiliarity[club.formation] = Math.min(100, this.getPlayerFamiliarity(p, club.formation) + 12);
        }
        this.state.metaPointsTotal += 3;
        summary = t('lm.rw.chem_fam12', { form: club.formation });
      }
      this.finalizePostMatchPick(rw, opt.id, summary);
      return { ok: true, summary };
    }

    // 14. 通用养成事件（阵型合练 / 默契 / 隐藏特质）
    if (opt.eventReward) {
      const ev = opt.eventReward;
      let summary = ev.description;
      if (ev.kind === 'team_familiarity') {
        const amt = ev.amount ?? 8;
        for (const p of club.squad) {
          p.formationFamiliarity = p.formationFamiliarity ?? {};
          p.formationFamiliarity[club.formation] = Math.min(100, this.getPlayerFamiliarity(p, club.formation) + amt);
        }
        summary = t('lm.rw.ev_fam', { form: club.formation, amt });
      } else if (ev.kind === 'pair_chemistry') {
        const amt = ev.amount ?? 12;
        const links = this.getChemistryLinks();
        const squadMap = new Map(club.squad.map(p => [p.id, p]));
        const specs = getFormationLinks(club, squadMap);
        if (specs.length > 0) {
          const picked = specs[Math.floor(Math.random() * specs.length)];
          const lk = getOrCreateChemistryLink(links, picked.playerA, picked.playerB);
          lk.score = Math.min(100, lk.score + amt);
          if (lk.score >= 85) lk.title = t('lm.post.gold_link');
          summary = t('lm.rw.ev_pair', { a: picked.playerA.name, b: picked.playerB.name, amt, score: lk.score });
        } else {
          this.state.metaPointsTotal += 2;
          summary = t('lm.rw.ev_pair_fb');
        }
      } else if (ev.kind === 'reveal_hidden') {
        const cand = club.squad.find(p => p.hiddenTrait && !(p.traits ?? []).includes(p.hiddenTrait));
        if (cand && cand.hiddenTrait) {
          cand.traits = Array.from(new Set([...(cand.traits ?? []), cand.hiddenTrait]));
          summary = t('lm.rw.ev_hidden', { name: cand.name, trait: tTrait(cand.hiddenTrait) });
        } else {
          this.state.metaPointsTotal += 3;
          summary = t('lm.rw.ev_hidden_fb');
        }
      } else if (ev.kind === 'heal_all') {
        for (const p of club.squad) {
          p.fitness = 100;
          p.strainWarning = false;
        }
        summary = t('lm.rw.ev_heal');
      } else if (ev.kind === 'scout_intel') {
        this.addScoutIntelSynced(ev.amount ?? 45);
        summary = t('lm.rw.ev_intel', { amt: ev.amount ?? 45 });
      } else if (ev.kind === 'prep_actions' && this.state.interMatchPrep) {
        this.state.interMatchPrep.actionsLeft += ev.amount ?? 2;
        summary = t('lm.rw.ev_prep', { amt: ev.amount ?? 2 });
      } else if (ev.kind === 'meta_grant') {
        this.state.metaPointsTotal += ev.amount ?? 3;
        summary = t('lm.rw.ev_meta', { amt: ev.amount ?? 3 });
      }
      this.finalizePostMatchPick(rw, opt.id, summary);
      return { ok: true, summary };
    }

    // 15. 三态概率博弈结算（已彻底清洗旧元素/消耗卡残留）
    if (opt.category === 'gamble' && opt.gamble) {
      const rolledTier = rollTriStateGamble(opt.gamble);
      const outcome = opt.gamble[rolledTier];
      opt.gamble.rolledTier = rolledTier;
      opt.gamble.rolledText = outcome.summary;
      const ef = outcome.effect;
      const target = ef.targetPlayerId ? club.squad.find(p => p.id === ef.targetPlayerId) : undefined;

      if (ef.fitnessDelta !== undefined) {
        const list = target ? [target] : club.squad;
        for (const p of list) {
          p.fitness = Math.max(20, Math.min(100, (p.fitness ?? 100) + ef.fitnessDelta));
          if (p.fitness >= 70) p.strainWarning = false;
        }
      }
      if (ef.moraleShift) {
        const list = target ? [target] : club.squad;
        for (const p of list) p.morale = ef.moraleShift;
      }
      if (ef.injureStarterRounds && ef.injureStarterRounds > 0) {
        const starterSet = new Set(club.starterIds);
        const pool = club.squad.filter(p => starterSet.has(p.id) && (p.injuredRounds ?? 0) === 0);
        const victim = pool[Math.floor(Math.random() * pool.length)];
        if (victim) {
          victim.injuredRounds = (victim.injuredRounds ?? 0) + ef.injureStarterRounds;
          this.replaceUnavailableStarters(club);
        }
      }
      if (ef.metaDelta !== undefined) {
        this.state.metaPointsTotal = Math.max(0, this.state.metaPointsTotal + ef.metaDelta);
      }
      if (ef.fundsDelta !== undefined) {
        if (ef.fundsDelta >= 0) this.addClubFunds(ef.fundsDelta);
        else this.spendClubFunds(Math.abs(ef.fundsDelta));
      }
      if (ef.prepActionsDelta !== undefined && this.state.interMatchPrep) {
        this.state.interMatchPrep.actionsLeft = Math.max(0, this.state.interMatchPrep.actionsLeft + ef.prepActionsDelta);
      }
      if (ef.scoutIntelDelta !== undefined) {
        this.addScoutIntelSynced(ef.scoutIntelDelta);
      }
      const traitTarget = target ?? club.squad.find(p => p.id === club.captainId) ?? club.squad[0];
      if (ef.tempTrait && traitTarget) {
        traitTarget.tempTraits = traitTarget.tempTraits ? [...traitTarget.tempTraits] : [];
        const existing = traitTarget.tempTraits.find(t => t.trait === ef.tempTrait!.trait);
        if (existing) {
          if (ef.tempTrait.tier === 'gold') existing.tier = 'gold';
          existing.remainingMatches = Math.max(existing.remainingMatches, ef.tempTrait.rounds);
        } else {
          traitTarget.tempTraits.push({
            trait: ef.tempTrait.trait,
            tier: ef.tempTrait.tier,
            remainingMatches: ef.tempTrait.rounds,
          });
        }
      }
      if (ef.tempAttrBuff) {
        const tb = ef.tempAttrBuff;
        const targets =
          tb.scope === 'target' ? (target ? [target] : []) :
          tb.scope === 'all' ? club.squad :
          tb.scope === 'att' ? club.squad.filter(p => ['LW', 'RW', 'ST', 'CAM'].includes(p.role)) :
          tb.scope === 'mid' ? club.squad.filter(p => ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.role)) :
          club.squad.filter(p => ['GK', 'CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM'].includes(p.role));
        for (const p of targets) {
          p.tempAttrBuffs = p.tempAttrBuffs ?? [];
          p.tempAttrBuffs.push({ id: `gb_tb_${rw.round}_${tb.attr}`, label: t('lm.rw.gamble_buff'), attr: tb.attr, delta: tb.delta, remainingRounds: tb.rounds });
        }
      }
      if (ef.attrDelta) {
        const { attr, delta, scope } = ef.attrDelta;
        const targets =
          scope === 'target' ? (target ? [target] : []) :
          scope === 'u23' ? club.squad.filter(p => p.age <= 23) :
          scope === 'veteran' ? club.squad.filter(p => p.age >= 27) :
          scope === 'att' ? club.squad.filter(p => ['LW', 'RW', 'ST', 'CAM'].includes(p.role)) :
          club.squad.filter(p => ['GK', 'CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM'].includes(p.role));
        for (const p of targets) {
          p.attributes[attr] = clampAttr(p.attributes[attr] + delta);
          p.ca = Math.min(p.pa ?? p.ca, computeWeightedCA(p.role, p.attributes));
        }
      }
      if (ef.teamFamiliarityDelta !== undefined) {
        for (const p of club.squad) {
          p.formationFamiliarity = p.formationFamiliarity ?? {};
          p.formationFamiliarity[club.formation] = Math.max(0, Math.min(100, this.getPlayerFamiliarity(p, club.formation) + ef.teamFamiliarityDelta));
        }
      }
      if (ef.pairChemistryDelta !== undefined) {
        const links = this.getChemistryLinks();
        const squadMap = new Map(club.squad.map(p => [p.id, p]));
        const specs = getFormationLinks(club, squadMap);
        if (specs.length > 0) {
          const picked = specs[Math.floor(Math.random() * specs.length)];
          const lk = getOrCreateChemistryLink(links, picked.playerA, picked.playerB);
          lk.score = Math.max(0, Math.min(100, lk.score + ef.pairChemistryDelta));
          if (lk.score >= 85) lk.title = t('lm.post.gold_link');
        }
      }
      if (ef.nextMatchBuff && this.state.interMatchPrep) {
        const prev = this.state.interMatchPrep.nextMatchBuff ?? {};
        this.state.interMatchPrep.nextMatchBuff = {
          ...prev,
          passingBonus: (prev.passingBonus ?? 0) + (ef.nextMatchBuff.passingBonus ?? 0),
          shootingBonus: (prev.shootingBonus ?? 0) + (ef.nextMatchBuff.shootingBonus ?? 0),
          defendingBonus: (prev.defendingBonus ?? 0) + (ef.nextMatchBuff.defendingBonus ?? 0),
          paceBonus: (prev.paceBonus ?? 0) + (ef.nextMatchBuff.paceBonus ?? 0),
          composureBonus: (prev.composureBonus ?? 0) + (ef.nextMatchBuff.composureBonus ?? 0),
          note: ef.nextMatchBuff.note,
        };
      }
      if (ef.delayedTag) {
        this.state.delayedRewardTags = this.state.delayedRewardTags ?? [];
        this.state.delayedRewardTags.push(ef.delayedTag);
      }

      const tierTag = rolledTier === 'jackpot' ? t('lm.rw.tier_jackpot') : rolledTier === 'negative' ? t('lm.rw.tier_negative') : t('lm.rw.tier_positive');
      const summary = `[${tierTag}] ${outcome.label}：${outcome.summary}`;
      this.finalizePostMatchPick(rw, opt.id, summary);
      return { ok: true, summary, gambleTier: rolledTier };
    }

    return { ok: false, reason: t('lm.rw.err_unknown') };
  }


  private applyMatchOutcome(fixture: FixtureMatch, res: MatchState): void {
    let homeGoals = res.homeScore;
    let awayGoals = res.awayScore;

    // 季后赛淘汰赛不允许平局（点球分胜负）
    if (fixture.stage !== 'regular' && homeGoals === awayGoals) {
      if (Math.random() < 0.5) homeGoals += 1;
      else awayGoals += 1;
    }

    fixture.played = true;
    fixture.homeGoals = homeGoals;
    fixture.awayGoals = awayGoals;
    fixture.homeXG = res.stats.home.xG;
    fixture.awayXG = res.stats.away.xG;

    // 本轮已执行停赛的球员扣减停赛场次
    const homeClub = this.state.clubs.find(c => c.id === fixture.homeClubId);
    const awayClub = this.state.clubs.find(c => c.id === fixture.awayClubId);
    for (const c of [homeClub, awayClub]) {
      if (!c) continue;
      for (const p of c.squad) {
        if ((p.suspendedRounds ?? 0) > 0) {
          p.suspendedRounds = (p.suspendedRounds ?? 0) - 1;
        }
      }
    }

    // 回写球员个人赛季统计、隐藏词条觉醒与两黄/红牌停赛
    const playerMap = new Map<string, DraftPlayer>();
    for (const c of this.state.clubs) {
      for (const p of c.squad) playerMap.set(p.id, p);
    }
    for (const u of res.unlockedHiddenTraits || []) {
      const dp = playerMap.get(u.playerId);
      if (dp) {
        dp.hiddenTrait = undefined;
        dp.traits = dp.traits ? [...dp.traits] : [];
        if (!dp.traits.includes(u.trait)) dp.traits.push(u.trait);
      }
    }
    // 识别 85'+ 读秒绝杀进球者
    let lateWinnerPlayerId: string | null = null;
    let lateWinnerMinute = 0;
    let lateWinnerSide: 'home' | 'away' | null = null;
    if (homeGoals !== awayGoals && Math.abs(homeGoals - awayGoals) === 1) {
      const winSide: 'home' | 'away' = homeGoals > awayGoals ? 'home' : 'away';
      const goalEvents = (res.events ?? []).filter(ev => ev.type === 'goal' && ev.team === winSide);
      const lastGoal = goalEvents[goalEvents.length - 1];
      if (lastGoal && lastGoal.minute >= 85 && lastGoal.playerId) {
        lateWinnerPlayerId = lastGoal.playerId;
        lateWinnerMinute = Math.round(lastGoal.minute);
        lateWinnerSide = winSide;
      }
    }

    const seenPlayedIds = new Set<string>();
    for (const mp of [...res.players, ...(res.subbedOutPlayers ?? [])]) {
      if (seenPlayedIds.has(mp.id)) continue;
      seenPlayedIds.add(mp.id);
      const dp = playerMap.get(mp.id);
      if (!dp) continue;
      const prevSeasonApps = dp.seasonStats.appearances;
      const prevSeasonGoals = dp.seasonStats.goals;
      dp.seasonStats.appearances++;
      dp.seasonStats.goals += mp.matchStats.goals;
      dp.seasonStats.assists += mp.matchStats.assists;
      dp.seasonStats.yellowCards += mp.yellowCards;
      dp.seasonStats.tackles = (dp.seasonStats.tackles ?? 0) + mp.matchStats.tackles;
      dp.seasonStats.interceptions = (dp.seasonStats.interceptions ?? 0) + mp.matchStats.interceptions;
      dp.seasonStats.passes = (dp.seasonStats.passes ?? 0) + mp.matchStats.passes;
      dp.seasonStats.passesSuccess = (dp.seasonStats.passesSuccess ?? 0) + mp.matchStats.passesSuccess;
      dp.seasonStats.distanceM = (dp.seasonStats.distanceM ?? 0) + mp.matchStats.distanceM;
      dp.seasonStats.saves = (dp.seasonStats.saves ?? 0) + mp.matchStats.saves;
      const myScore = mp.team === 'home' ? homeGoals : awayGoals;
      const concededForTeam = mp.team === 'home' ? awayGoals : homeGoals;
      const oppName = mp.team === 'home' ? (awayClub?.name ?? t('lm.match.opp_fallback')) : (homeClub?.name ?? t('lm.match.opp_fallback'));
      const teamWon = myScore > concededForTeam;
      const teamDrew = homeGoals === awayGoals;
      const baseR = teamWon ? 6.9 : teamDrew ? 6.5 : 6.1;
      const mRating = Math.max(5.0, Math.min(10.0, baseR + mp.matchStats.goals * 0.9 + mp.matchStats.assists * 0.55 + (dp.role === 'GK' && concededForTeam === 0 ? 0.7 : 0)));
      dp.seasonStats.ratingSum = Math.round(((dp.seasonStats.ratingSum ?? 0) + mRating) * 10) / 10;
      dp.seasonStats.ratingMatches = (dp.seasonStats.ratingMatches ?? 0) + 1;

      // 球员故事重点事件自动采集（玩家队 + 同级 AI 俱乐部全部记录，无条数上限）
      const isUserPlayer = (mp.team === 'home' ? homeClub?.isUser : awayClub?.isUser) ?? false;
      const seasonNo = this.state.seasonNumber;
      const roundNo = fixture.round;
      const encodedScore = myScore * 100 + concededForTeam;
      if (isUserPlayer && (dp.careerStats?.appearances ?? 0) === 0 && prevSeasonApps === 0) {
        const hasDebut = (dp.bio?.e ?? []).some(ev => ev[2] === BIO_EVENT.DEBUT);
        if (!hasDebut) {
          recordBioEvent(this.state, dp, seasonNo, roundNo, BIO_EVENT.DEBUT, oppName, myScore, concededForTeam);
        }
      }
      if (isUserPlayer && mp.matchStats.goals > 0 && (dp.careerStats?.goals ?? 0) === 0 && prevSeasonGoals === 0) {
        const hasFirstGoal = (dp.bio?.e ?? []).some(ev => ev[2] === BIO_EVENT.FIRST_GOAL);
        if (!hasFirstGoal) {
          recordBioEvent(this.state, dp, seasonNo, roundNo, BIO_EVENT.FIRST_GOAL, oppName, myScore, concededForTeam);
        }
      }
      if (mp.matchStats.goals >= 3) {
        recordBioEvent(this.state, dp, seasonNo, roundNo, BIO_EVENT.HAT_TRICK, oppName, mp.matchStats.goals, encodedScore);
      } else if (isUserPlayer && mRating >= 9.0) {
        recordBioEvent(this.state, dp, seasonNo, roundNo, BIO_EVENT.MASTERCLASS, oppName, Math.round(mRating * 10), mp.matchStats.goals * 10 + mp.matchStats.assists);
      }
      if (lateWinnerPlayerId === mp.id && lateWinnerSide === mp.team) {
        recordBioEvent(this.state, dp, seasonNo, roundNo, BIO_EVENT.LATE_WINNER, oppName, lateWinnerMinute, encodedScore);
      }
      if (dp.role === 'GK' && concededForTeam === 0 && mp.matchStats.saves >= 5) {
        recordBioEvent(this.state, dp, seasonNo, roundNo, BIO_EVENT.GK_WALL, oppName, mp.matchStats.saves, Math.round(mRating * 10));
      }

      if (mp.redCard) {
        dp.seasonStats.redCards++;
        dp.suspendedRounds = (dp.suspendedRounds ?? 0) + 1;
        dp.seasonYellowsSinceBan = 0;
      } else if (mp.yellowCards > 0) {
        dp.seasonYellowsSinceBan = (dp.seasonYellowsSinceBan ?? 0) + mp.yellowCards;
        if (dp.seasonYellowsSinceBan >= 2) {
          dp.suspendedRounds = (dp.suspendedRounds ?? 0) + 1;
          dp.seasonYellowsSinceBan -= 2;
        }
      }
      if (dp.role === 'GK') {
        const conceded = mp.team === 'home' ? awayGoals : homeGoals;
        if (conceded === 0) dp.seasonStats.cleanSheets++;
      }
    }

    // 同步玩家球队的本赛季统计、停赛状态与球员传记回 clubRoster
    const userClub = this.getUserClub();
    if (userClub && this.state.clubRoster) {
      const rosterMap = new Map(this.state.clubRoster.map(r => [r.id, r]));
      for (const sp of userClub.squad) {
        const rp = rosterMap.get(sp.id);
        if (rp) {
          rp.seasonStats = { ...sp.seasonStats };
          rp.suspendedRounds = sp.suspendedRounds;
          rp.seasonYellowsSinceBan = sp.seasonYellowsSinceBan;
          rp.traits = sp.traits ? [...sp.traits] : rp.traits;
          rp.hiddenTrait = sp.hiddenTrait;
          rp.fitness = sp.fitness;
          if (sp.bio) rp.bio = JSON.parse(JSON.stringify(sp.bio));
        }
      }
    }
  }

  private captureSeasonMemory(fixture: FixtureMatch, res: MatchState, userClub: LeagueClub): void {
    const userIsHome = fixture.homeClubId === this.state.userClubId;
    const userSide: 'home' | 'away' = userIsHome ? 'home' : 'away';
    const oppSide: 'home' | 'away' = userIsHome ? 'away' : 'home';
    const oppClubId = userIsHome ? fixture.awayClubId : fixture.homeClubId;
    const oppClub = this.state.clubs.find(c => c.id === oppClubId);
    const oppName = oppClub?.name ?? t('lm.match.opp_fallback');
    const myGoals = userIsHome ? fixture.homeGoals : fixture.awayGoals;
    const oppGoals = userIsHome ? fixture.awayGoals : fixture.homeGoals;
    const scoreText = `${myGoals}:${oppGoals}`;
    const round = this.state.currentRound;
    const margin = Math.abs(myGoals - oppGoals);

    const styleLabels: Record<TacticalStyle, string> = {
      tiki_taka: tStyleName('tiki_taka'),
      gegenpress: tStyleName('gegenpress'),
      balanced: tStyleName('balanced'),
      wing_play: tStyleName('wing_play'),
      counter: tStyleName('counter'),
      park_bus: tStyleName('park_bus'),
    };
    const userFormation = userClub.formation;
    const oppFormation = oppClub?.formation ?? (userIsHome ? res.awayFormation : res.homeFormation) ?? '4-4-2';
    const oppStyle = oppClub ? styleLabels[oppClub.style] : undefined;

    const myStats = userIsHome ? res.stats.home : res.stats.away;
    const oppStats = userIsHome ? res.stats.away : res.stats.home;
    const totPoss = (myStats.possessionTicks + oppStats.possessionTicks) || 1;
    const myPossPct = Math.round((myStats.possessionTicks / totPoss) * 100);
    const xgText = `xG ${myStats.xG.toFixed(2)} : ${oppStats.xG.toFixed(2)}`;
    const possessionText = t('lm.mem.poss', { my: myPossPct, opp: 100 - myPossPct });

    const standings = this.getStandings();
    const userRank = standings.findIndex(s => s.clubId === this.state.userClubId) + 1;
    const oppRank = standings.findIndex(s => s.clubId === oppClubId) + 1;

    // 找出敌方焦点球员与我方关键助攻手
    const oppStandout = [...res.players]
      .filter(p => p.team === oppSide)
      .sort((a, b) =>
        (b.matchStats.goals * 4 + b.matchStats.assists * 2 + (b.redCard ? 2 : 0) + b.matchStats.saves * 0.5) -
        (a.matchStats.goals * 4 + a.matchStats.assists * 2 + (a.redCard ? 2 : 0) + a.matchStats.saves * 0.5)
      )[0];
    const oppPlayerLabel = oppStandout
      ? `${oppStandout.name}(${oppStandout.matchStats.goals > 0 ? t('lm.mem.standout_goals', { g: oppStandout.matchStats.goals }) : oppStandout.redCard ? t('lm.mem.standout_red') : oppStandout.role === 'GK' ? t('lm.mem.standout_saves', { s: oppStandout.matchStats.saves }) : oppStandout.role})`
      : undefined;

    const userTopAssister = [...res.players]
      .filter(p => p.team === userSide && p.matchStats.assists > 0)
      .sort((a, b) => b.matchStats.assists - a.matchStats.assists)[0];

    const baseMeta = {
      oppPlayerName: oppPlayerLabel,
      assistPlayerName: userTopAssister?.name,
      userFormation,
      oppFormation,
      oppStyle,
      xgText,
      possessionText,
    };

    const candidates: SeasonMemory[] = [];
    const goalEvents = res.events.filter(e => e.type === 'goal');

    // 追踪比赛过程中的最大落后/领先分差，用于逆转判定
    let hScore = 0;
    let aScore = 0;
    let maxUserDeficit = 0;
    let maxUserLead = 0;
    for (const ev of goalEvents) {
      if (ev.team === 'home') hScore++;
      else aScore++;
      const diff = userIsHome ? (hScore - aScore) : (aScore - hScore);
      if (diff < 0 && -diff > maxUserDeficit) maxUserDeficit = -diff;
      if (diff > 0 && diff > maxUserLead) maxUserLead = diff;
    }

    // 1. LATE_WINNER: 85'+ 决定胜负/绝平的关键进球
    if (margin <= 1 && goalEvents.length > 0) {
      const lastGoal = goalEvents[goalEvents.length - 1];
      if (lastGoal.minute >= 85) {
        const userScored = lastGoal.team === userSide;
        if (userScored && myGoals >= oppGoals) {
          const isWin = myGoals > oppGoals;
          const assister = lastGoal.targetName ?? userTopAssister?.name;
          candidates.push({
            id: `mem_s${this.state.seasonNumber}_r${round}_late`,
            round,
            kind: 'LATE_WINNER',
            badge: isWin ? t('lm.mem.late_win_badge') : t('lm.mem.late_draw_badge'),
            title: isWin ? t('lm.mem.late_win_title', { min: lastGoal.minute, name: lastGoal.playerName }) : t('lm.mem.late_draw_title', { min: lastGoal.minute, name: lastGoal.playerName }),
            summary: t('lm.mem.late_sum', { r: round, ha: userIsHome ? t('lm.mem.home') : t('lm.mem.away'), opp: oppName, form: oppFormation, ast: assister ? t('lm.mem.assist_prefix', { name: assister }) : '', name: lastGoal.playerName, min: lastGoal.minute, score: scoreText }),
            scoreText,
            oppName,
            playerName: lastGoal.playerName,
            ...baseMeta,
            assistPlayerName: assister,
            contextTag: userIsHome ? t('lm.mem.late_ctx_home') : t('lm.mem.late_ctx_away'),
            minute: lastGoal.minute,
            dramaScore: (isWin ? 95 : 89) + Math.min(5, lastGoal.minute - 85),
            isPainful: false,
          });
        } else if (!userScored && myGoals <= oppGoals) {
          const isLoss = myGoals < oppGoals;
          candidates.push({
            id: `mem_s${this.state.seasonNumber}_r${round}_late_pain`,
            round,
            kind: 'LATE_WINNER',
            badge: isLoss ? t('lm.mem.concede_loss_badge') : t('lm.mem.concede_draw_badge'),
            title: t('lm.mem.concede_title', { min: lastGoal.minute, opp: oppName, name: lastGoal.playerName }),
            summary: t('lm.mem.concede_sum', { r: round, opp: oppName, name: lastGoal.playerName, score: scoreText }),
            scoreText,
            oppName,
            playerName: lastGoal.playerName,
            ...baseMeta,
            oppPlayerName: t('lm.mem.concede_opp', { name: lastGoal.playerName, min: lastGoal.minute }),
            contextTag: t('lm.mem.concede_ctx'),
            minute: lastGoal.minute,
            dramaScore: (isLoss ? 92 : 85) + Math.min(5, lastGoal.minute - 85),
            isPainful: true,
          });
        }
      }
    }

    // 2. COMEBACK: 落后2球及以上完成翻盘/追平，或领先2球及以上被翻盘
    if (maxUserDeficit >= 2 && myGoals >= oppGoals) {
      const won = myGoals > oppGoals;
      candidates.push({
        id: `mem_s${this.state.seasonNumber}_r${round}_comeback`,
        round,
        kind: 'COMEBACK',
        badge: won ? t('lm.mem.cb_win_badge') : t('lm.mem.cb_draw_badge'),
        title: won ? t('lm.mem.cb_win_title', { d: maxUserDeficit, opp: oppName }) : t('lm.mem.cb_draw_title', { d: maxUserDeficit, opp: oppName }),
        summary: t('lm.mem.cb_sum', { r: round, d: maxUserDeficit, club: getClubDisplayName(userClub), form: userFormation, score: scoreText }),
        scoreText,
        oppName,
        ...baseMeta,
        contextTag: t('lm.mem.cb_ctx', { d: maxUserDeficit }),
        dramaScore: won ? 91 : 85,
        isPainful: false,
      });
    } else if (maxUserLead >= 2 && myGoals < oppGoals) {
      candidates.push({
        id: `mem_s${this.state.seasonNumber}_r${round}_choke`,
        round,
        kind: 'COMEBACK',
        badge: t('lm.mem.blown_badge'),
        title: t('lm.mem.blown_title', { opp: oppName }),
        summary: t('lm.mem.blown_sum', { r: round, d: maxUserLead, oppPart: oppPlayerLabel ? t('lm.mem.blown_opp_prefix', { oppP: oppPlayerLabel }) : '', score: scoreText }),
        scoreText,
        oppName,
        ...baseMeta,
        contextTag: t('lm.mem.blown_ctx'),
        dramaScore: 87,
        isPainful: true,
      });
    }

    // 3. UPSET: 以下克上 / 爆冷翻车 (排名相差 >= 5 名)
    if (round >= 5 && userRank > 0 && oppRank > 0) {
      if (myGoals > oppGoals && userRank - oppRank >= 5) {
        candidates.push({
          id: `mem_s${this.state.seasonNumber}_r${round}_upset`,
          round,
          kind: 'UPSET',
          badge: t('lm.mem.upset_badge'),
          title: t('lm.mem.upset_title', { ur: userRank, or: oppRank, opp: oppName }),
          summary: t('lm.mem.upset_sum', { r: round, club: getClubDisplayName(userClub), form: userFormation, score: scoreText, or: oppRank, opp: oppName }),
          scoreText,
          oppName,
          ...baseMeta,
          contextTag: t('lm.mem.upset_ctx', { ur: userRank, or: oppRank }),
          dramaScore: 88,
          isPainful: false,
        });
      } else if (myGoals < oppGoals && oppRank - userRank >= 6 && userRank <= 4) {
        candidates.push({
          id: `mem_s${this.state.seasonNumber}_r${round}_upset_pain`,
          round,
          kind: 'UPSET',
          badge: t('lm.mem.shock_badge'),
          title: t('lm.mem.shock_title', { or: oppRank, opp: oppName }),
          summary: t('lm.mem.shock_sum', { r: round, club: getClubDisplayName(userClub), score: scoreText, opp: oppName, oppPart: oppPlayerLabel ? `(${oppPlayerLabel})` : '' }),
          scoreText,
          oppName,
          ...baseMeta,
          contextTag: t('lm.mem.shock_ctx', { or: oppRank }),
          dramaScore: 84,
          isPainful: true,
        });
      }
    }

    // 4. RED_CARD_STAND: 少打一人抢分/失利
    const userRedPlayer = res.players.find(p => p.team === userSide && p.redCard);
    const oppRedPlayer = res.players.find(p => p.team === oppSide && p.redCard);
    if (userRedPlayer && myGoals >= oppGoals) {
      candidates.push({
        id: `mem_s${this.state.seasonNumber}_r${round}_red_stand`,
        round,
        kind: 'RED_CARD_STAND',
        badge: t('lm.mem.red_grit_badge'),
        title: myGoals > oppGoals ? t('lm.mem.red_grit_title_w', { name: userRedPlayer.name, opp: oppName }) : t('lm.mem.red_grit_title_d', { name: userRedPlayer.name, opp: oppName }),
        summary: t('lm.mem.red_grit_sum', { r: round, name: userRedPlayer.name, score: scoreText }),
        scoreText,
        oppName,
        playerName: userRedPlayer.name,
        ...baseMeta,
        contextTag: t('lm.mem.red_grit_ctx'),
        dramaScore: myGoals > oppGoals ? 89 : 83,
        isPainful: false,
      });
    } else if (oppRedPlayer && myGoals < oppGoals) {
      candidates.push({
        id: `mem_s${this.state.seasonNumber}_r${round}_red_pain`,
        round,
        kind: 'RED_CARD_STAND',
        badge: t('lm.mem.red_fail_badge'),
        title: t('lm.mem.red_fail_title', { opp: oppName }),
        summary: t('lm.mem.red_fail_sum', { r: round, opp: oppName, name: oppRedPlayer.name, score: scoreText }),
        scoreText,
        oppName,
        ...baseMeta,
        contextTag: t('lm.mem.red_fail_ctx'),
        dramaScore: 81,
        isPainful: true,
      });
    }

    // 5. TITLE_CLASH: 天王山之战 / 宿敌死磕
    const isRival = this.state.storyline?.id === 'revenge' && this.state.storyline.rivalClubId === oppClubId;
    const isTopClash = round >= 8 && userRank > 0 && oppRank > 0 && userRank <= 3 && oppRank <= 3;
    if ((isTopClash || isRival) && myGoals !== oppGoals) {
      candidates.push({
        id: `mem_s${this.state.seasonNumber}_r${round}_clash`,
        round,
        kind: 'TITLE_CLASH',
        badge: isRival ? t('lm.mem.clash_rival_badge') : t('lm.mem.clash_top_badge'),
        title: t('lm.mem.clash_title', { kind: isRival ? t('lm.mem.clash_kind_rival') : t('lm.mem.clash_kind_top'), res: myGoals > oppGoals ? t('lm.mem.clash_res_w') : t('lm.mem.clash_res_l'), opp: oppName }),
        summary: t('lm.mem.clash_sum', { r: round, desc: isTopClash ? t('lm.mem.clash_desc_top', { ur: userRank, or: oppRank }) : t('lm.mem.clash_desc_rival'), score: scoreText }),
        scoreText,
        oppName,
        ...baseMeta,
        contextTag: isRival ? t('lm.mem.clash_ctx_rival') : t('lm.mem.clash_ctx_top', { n: Math.max(userRank, oppRank) }),
        dramaScore: myGoals > oppGoals ? 86 : 82,
        isPainful: myGoals < oppGoals,
      });
    }

    // 6. CONTROVERSY: 红牌+点球 或 75'+ 点球且分差<=1
    const hasRed = res.events.some(e => e.type === 'red_card');
    const penaltyEv = res.events.find(e => /\u70b9\u7403|penalty/i.test(e.text ?? ''));
    if (margin <= 1 && ((hasRed && penaltyEv) || (penaltyEv && penaltyEv.minute >= 75))) {
      const painful = myGoals < oppGoals;
      candidates.push({
        id: `mem_s${this.state.seasonNumber}_r${round}_var`,
        round,
        kind: 'CONTROVERSY',
        badge: t('lm.mem.pen_badge'),
        title: painful ? t('lm.mem.pen_title_l', { opp: oppName }) : t('lm.mem.pen_title_w', { opp: oppName }),
        summary: t('lm.mem.pen_sum', { r: round, red: hasRed ? t('lm.mem.pen_red_prefix') : '', score: scoreText }),
        scoreText,
        oppName,
        ...baseMeta,
        contextTag: hasRed ? t('lm.mem.pen_ctx_both') : t('lm.mem.pen_ctx_pen'),
        minute: penaltyEv?.minute,
        dramaScore: 82,
        isPainful: painful,
      });
    }

    // 7. GOAL_FEST: 进球大战(>=6球) 或 >=4球屠杀/惨败
    const totalGoals = myGoals + oppGoals;
    if (totalGoals >= 6 || margin >= 4) {
      const isRoutWin = myGoals - oppGoals >= 4;
      const isRoutLoss = oppGoals - myGoals >= 4;
      candidates.push({
        id: `mem_s${this.state.seasonNumber}_r${round}_fest`,
        round,
        kind: 'GOAL_FEST',
        badge: isRoutWin ? t('lm.mem.fest_w_badge') : isRoutLoss ? t('lm.mem.fest_l_badge') : t('lm.mem.fest_d_badge'),
        title: isRoutWin ? t('lm.mem.fest_w_title', { score: scoreText, opp: oppName }) : isRoutLoss ? t('lm.mem.fest_l_title', { score: scoreText, opp: oppName }) : t('lm.mem.fest_d_title', { score: scoreText, opp: oppName }),
        summary: t('lm.mem.fest_sum', { r: round, total: totalGoals, xg: xgText }),
        scoreText,
        oppName,
        ...baseMeta,
        contextTag: t('lm.mem.fest_ctx', { total: totalGoals }),
        dramaScore: isRoutWin ? 85 : isRoutLoss ? 83 : 82,
        isPainful: isRoutLoss,
      });
    }

    // 8. AWAKENING: 隐藏特质觉醒夜
    const awakened = (res.unlockedHiddenTraits || []).find(u => u.team === userSide);
    if (awakened && myGoals >= oppGoals) {
      candidates.push({
        id: `mem_s${this.state.seasonNumber}_r${round}_awaken`,
        round,
        kind: 'AWAKENING',
        badge: t('lm.mem.awake_badge'),
        title: t('lm.mem.awake_title', { name: awakened.playerName, trait: tTrait(awakened.trait) }),
        summary: t('lm.mem.awake_sum', { r: round, opp: oppName, name: awakened.playerName, trait: tTrait(awakened.trait), score: scoreText }),
        scoreText,
        oppName,
        playerName: awakened.playerName,
        ...baseMeta,
        contextTag: t('lm.mem.awake_ctx', { trait: tTrait(awakened.trait) }),
        dramaScore: 84,
        isPainful: false,
      });
    }

    // 9. HEROIC: 帽子戏法 或 门将单场>=8次扑救零封/取胜
    const hatHero = res.players
      .filter(p => p.team === userSide && p.matchStats.goals >= 3)
      .sort((a, b) => b.matchStats.goals - a.matchStats.goals)[0];
    if (hatHero) {
      candidates.push({
        id: `mem_s${this.state.seasonNumber}_r${round}_hat`,
        round,
        kind: 'HEROIC',
        badge: t('lm.mem.hat_badge'),
        title: t('lm.mem.hat_title', { name: hatHero.name }),
        summary: t('lm.mem.hat_sum', { r: round, name: hatHero.name, g: hatHero.matchStats.goals, score: scoreText, opp: oppName }),
        scoreText,
        oppName,
        playerName: hatHero.name,
        ...baseMeta,
        contextTag: t('lm.mem.hat_ctx', { g: hatHero.matchStats.goals }),
        dramaScore: 87,
        isPainful: false,
      });
    } else {
      const gkHero = res.players
        .filter(p => p.team === userSide && p.role === 'GK' && p.matchStats.saves >= 8)
        .sort((a, b) => b.matchStats.saves - a.matchStats.saves)[0];
      if (gkHero && (myGoals > oppGoals || oppGoals === 0)) {
        candidates.push({
          id: `mem_s${this.state.seasonNumber}_r${round}_gk`,
          round,
          kind: 'HEROIC',
          badge: t('lm.mem.gk_badge'),
          title: t('lm.mem.gk_title', { name: gkHero.name, saves: gkHero.matchStats.saves }),
          summary: t('lm.mem.gk_sum', { r: round, opp: oppName, name: gkHero.name, saves: gkHero.matchStats.saves, score: scoreText }),
          scoreText,
          oppName,
          playerName: gkHero.name,
          ...baseMeta,
          contextTag: t('lm.mem.gk_ctx', { saves: gkHero.matchStats.saves }),
          dramaScore: 81,
          isPainful: false,
        });
      }
    }

    if (candidates.length === 0) return;
    candidates.sort((a, b) => b.dramaScore - a.dramaScore);
    const best = candidates[0];
    if (!this.state.seasonMemories) this.state.seasonMemories = [];
    this.state.seasonMemories.push(best);
    // 按戏剧分排序，保留最多 4 条高光记忆（优先不同类型多样性）
    this.state.seasonMemories.sort((a, b) => b.dramaScore - a.dramaScore);
    if (this.state.seasonMemories.length > 4) {
      this.state.seasonMemories = this.state.seasonMemories.slice(0, 4);
    }
  }

  private advanceAfterRound(): void {
    const r = this.state.currentRound;
    const tier = this.state.currentTier ?? 7;
    const totalRounds = this.getTotalRegularRounds();
    const midRound = this.getMidSeasonRound();

    // 常规赛阶段节点结束后，AI 球队同步补强（玩家侧的赛季词条与强援已并入赛后 3 选 1）
    if (this.state.phase === 'REGULAR_SEASON' && this.getReDraftRounds().has(r)) {
      for (const aiClub of this.state.clubs) {
        if (aiClub.isUser) continue;
        const aiOffer = createReDraftOffer(r, aiClub.perks.map(p => p.id), undefined, tier);
        const sortedCand = [...aiOffer.candidates].sort((a, b) => b.ca - a.ca);
        const lowestIndices = aiClub.squad
          .map((p, idx) => ({ idx, ca: p.ca, role: p.role }))
          .filter(x => x.role !== 'GK')
          .sort((a, b) => a.ca - b.ca)
          .slice(0, 2);
        for (let k = 0; k < lowestIndices.length && k < sortedCand.length; k++) {
          if (sortedCand[k].ca > aiClub.squad[lowestIndices[k].idx].ca) {
            aiClub.squad[lowestIndices[k].idx] = sortedCand[k];
          }
        }
        if (aiOffer.perkChoices.length > 0) {
          aiClub.perks.push(aiOffer.perkChoices[0]);
        }
        aiClub.starterIds = autoSelectStarters(aiClub.squad, aiClub.formation);
      }
    }

    // 双循环常规赛全部结束 -> 直接按积分榜排名结算并执行 7 级联赛升降级
    if (this.state.phase === 'REGULAR_SEASON' && r >= totalRounds) {
      const standings = this.getStandings();
      const userRank = standings.findIndex(s => s.clubId === this.state.userClubId) + 1;
      this.finalizeSeason(userRank);
      return;
    }

    // 半程结束 -> 开启冬季转会窗（青训成长+自然揭雾+补招至6人，刷新冬窗货架）
    if (this.state.phase === 'REGULAR_SEASON' && r === midRound && this.state.winterWindowDoneSeason !== this.state.seasonNumber) {
      this.state.phase = 'WINTER_WINDOW';
      this.advanceYouthAcademyMidSeason();
      this.refreshTransferShelfForWindow();
      return;
    }

    // 常规赛下一轮（赛季剧本中期抉择已升级为动态数值触发，融入赛后 3 选 1 剧本主线章节卡）
    this.state.currentRound = r + 1;
  }

  // ==================== 4. Re-Draft 补强 ====================

  public swapPlayerInReDraft(dropPlayerId: string, pickCandidateId: string): { ok: boolean; reason?: string } {
    if (this.state.phase !== 'RE_DRAFT' || !this.state.reDraft) {
      return { ok: false, reason: t('lm.redraft.err_phase') };
    }
    const rd = this.state.reDraft;
    if (rd.swapsUsed >= rd.maxSwaps) {
      return { ok: false, reason: t('lm.redraft.err_limit') };
    }

    const club = this.getUserClub();
    const dropIdx = club.squad.findIndex(p => p.id === dropPlayerId);
    const pickIdx = rd.candidates.findIndex(p => p.id === pickCandidateId);
    if (dropIdx < 0 || pickIdx < 0) {
      return { ok: false, reason: t('lm.redraft.err_invalid') };
    }

    const picked = rd.candidates.splice(pickIdx, 1)[0];
    picked.isNewSigning = true;
    club.squad[dropIdx] = picked;
    // 若被替换的是首发，则新援直接接替该首发槽位；若替换的是替补，则新援进入替补席可供战术换人
    const starterIdx = club.starterIds.indexOf(dropPlayerId);
    if (starterIdx >= 0) {
      club.starterIds[starterIdx] = picked.id;
    }
    if (this.state.persistentSquad) {
      this.state.persistentSquad = JSON.parse(JSON.stringify(club.squad));
    }
    rd.swapsUsed++;
    return { ok: true };
  }

  public chooseReDraftPerk(perkId: string): { ok: boolean } {
    if (this.state.phase !== 'RE_DRAFT' || !this.state.reDraft) return { ok: false };
    const perk = this.state.reDraft.perkChoices.find(p => p.id === perkId);
    if (!perk) return { ok: false };
    const club = this.getUserClub();
    club.perks.push(perk);
    this.state.reDraft.perkChosen = true;
    const syn = computePerkSynergies(club.perks);
    if (syn.synergies.length > 0) {
      tryUnlockAchievement(this.state, 'ach_synergy');
    }
    if (syn.counts.attack >= 1 && syn.counts.defense >= 1 && syn.counts.control >= 1) {
      tryUnlockAchievement(this.state, 'ach_triple_synergy');
    }
    return { ok: true };
  }

  public finishReDraft(): void {
    if (this.state.phase !== 'RE_DRAFT') return;
    const club = this.getUserClub();
    const squadIds = new Set(club.squad.map(p => p.id));
    const validStarters = club.starterIds.filter(id => squadIds.has(id));
    if (validStarters.length !== 11) {
      club.starterIds = autoSelectStarters(club.squad, club.formation);
    }
    this.state.reDraft = null;
    this.state.phase = 'REGULAR_SEASON';
    this.state.currentRound++;
  }

  public resolveStoryEvent(optionId: string): { ok: boolean } {
    const ev = this.state.pendingStoryEvent;
    if (!ev) return { ok: false };
    const opt = ev.options.find(o => o.id === optionId) || ev.options[0];
    if (!opt) return { ok: false };

    const club = this.getUserClub();
    const clamp = (v: number) => Math.max(25, Math.min(99, v));
    for (const p of club.squad) {
      if (opt.effect) {
        if (opt.effect.passingBonus) p.attributes.passing = clamp(p.attributes.passing + opt.effect.passingBonus);
        if (opt.effect.shootingBonus) p.attributes.shooting = clamp(p.attributes.shooting + opt.effect.shootingBonus);
        if (opt.effect.defendingBonus) p.attributes.defending = clamp(p.attributes.defending + opt.effect.defendingBonus);
        if (opt.effect.paceBonus) p.attributes.pace = clamp(p.attributes.pace + opt.effect.paceBonus);
        if (opt.effect.staminaBonus) p.attributes.stamina = clamp(p.attributes.stamina + opt.effect.staminaBonus);
        if (opt.effect.goalkeepingBonus && p.role === 'GK') {
          p.attributes.goalkeeping = clamp(p.attributes.goalkeeping + opt.effect.goalkeepingBonus);
        }
      }
      if (opt.youngBoost && p.age <= 23) {
        p.attributes.passing = clamp(p.attributes.passing + 2);
        p.attributes.shooting = clamp(p.attributes.shooting + 2);
      }
      if (opt.veteranBoost && p.age >= 28) {
        p.attributes.defending = clamp(p.attributes.defending + 3);
        p.attributes.composure = clamp(p.attributes.composure + 3);
      }
      p.ca = Math.min(p.pa ?? p.ca, computeWeightedCA(p.role, p.attributes));
    }

    if (opt.metaPointsDelta) {
      const scaledDelta = opt.metaPointsDelta > 6 ? Math.max(2, Math.round(opt.metaPointsDelta / 5)) : opt.metaPointsDelta;
      this.state.metaPointsTotal += scaledDelta;
    }
    recordChronicleChoice(this.state, ev, opt.label);
    this.state.storyLog = this.state.storyLog ?? [];
    this.state.storyLog.push(`R${ev.round}: ${ev.title} -> ${opt.label}`);
    this.state.pendingStoryEvent = null;
    return { ok: true };
  }

  // ==================== 4.5 跨赛季编年史与赛间缓和期（整备 + 球员沟通） ====================

  public getChronicles(): ChronicleProgress[] {
    const map = ensureChronicles(this.state);
    return Object.values(map);
  }

  public getInterMatchPrep(): InterMatchPrepState | null {
    if (this.state.phase !== 'REGULAR_SEASON') return null;
    if (!this.state.interMatchPrep) {
      this.state.interMatchPrep = createInterMatchPrep(this.state, this.getUserClub());
    }
    return this.state.interMatchPrep;
  }

  public applyPrepTraining(kind: PrepTrainingKind): { ok: boolean; msg?: string } {
    const prep = this.getInterMatchPrep();
    if (!prep) return { ok: false, msg: t('lm.prep.err_phase') };
    if (prep.actionsLeft <= 0) return { ok: false, msg: t('lm.prep.err_empty') };
    const club = this.getUserClub();
    const clamp = (v: number) => Math.max(25, Math.min(99, v));
    let msg = '';
    if (kind === 'physio') {
      const tired = [...club.squad].sort((a, b) => (a.strainWarning ? -1 : 0) - (b.strainWarning ? -1 : 0) || (a.fitness ?? 100) - (b.fitness ?? 100)).slice(0, 3);
      for (const p of tired) {
        p.fitness = Math.min(100, (p.fitness ?? 100) + 14);
        p.strainWarning = false;
        if ((p.injuredRounds ?? 0) > 0) p.injuredRounds = Math.max(0, (p.injuredRounds ?? 0) - 1);
      }
      msg = t('lm.prep.physio_msg', { names: tired.map(p => p.name).join(', ') });
    } else if (kind === 'tactical') {
      for (const p of club.squad) {
        const cur = this.getPlayerFamiliarity(p, club.formation);
        p.formationFamiliarity = p.formationFamiliarity ?? {};
        p.formationFamiliarity[club.formation] = Math.min(100, cur + 4);
      }
      prep.nextMatchBuff = {
        ...(prep.nextMatchBuff ?? {}),
        passingBonus: (prep.nextMatchBuff?.passingBonus ?? 0) + 2,
        defendingBonus: (prep.nextMatchBuff?.defendingBonus ?? 0) + 2,
        note: t('lm.prep.tactical_note'),
      };
      msg = t('lm.prep.tactical_msg');
    } else if (kind === 'mentor') {
      const rookies = club.squad.filter(p => p.age <= 22);
      if (rookies.length > 0) {
        const pick = rookies[Math.floor(Math.random() * rookies.length)];
        pick.attributes.passing = clamp(pick.attributes.passing + 1);
        pick.attributes.composure = clamp(pick.attributes.composure + 1);
        pick.ca = Math.min(pick.pa ?? pick.ca, computeWeightedCA(pick.role, pick.attributes));
        msg = t('lm.prep.mentor_youth', { name: pick.name });
      } else {
        const pick = club.squad[Math.floor(Math.random() * club.squad.length)];
        pick.attributes.composure = clamp(pick.attributes.composure + 1);
        msg = t('lm.prep.mentor_all', { name: pick.name });
      }
    } else {
      prep.nextMatchBuff = {
        ...(prep.nextMatchBuff ?? {}),
        shootingBonus: (prep.nextMatchBuff?.shootingBonus ?? 0) + 2,
        composureBonus: (prep.nextMatchBuff?.composureBonus ?? 0) + 2,
        note: t('lm.prep.sharp_note'),
      };
      msg = t('lm.prep.sharp_msg');
    }
    prep.doneTraining = kind;
    prep.actionsLeft -= 1;
    return { ok: true, msg };
  }

  public scoutOpponent(): { ok: boolean; msg?: string } {
    const prep = this.getInterMatchPrep();
    if (!prep || !prep.matchupIntel) return { ok: false, msg: t('lm.scout.err_no_intel') };
    if (prep.actionsLeft <= 0) return { ok: false, msg: t('lm.scout.err_no_act') };
    if (prep.matchupIntel.scoutedThisRound) return { ok: false, msg: t('lm.scout.err_done_round') };
    const prev = prep.matchupIntel;
    const rec = getOpponentIntelRecord(this.state, prev.oppClubId);
    rec.familiarity = Math.min(100, rec.familiarity + 30);
    const refreshed = buildOpponentMatchupIntel(this.state, this.getUserClub(), prep.weather);
    if (refreshed) {
      refreshed.scoutedThisRound = true;
      refreshed.chosenCounterId = prev.chosenCounterId;
      refreshed.spotCorrect = prev.spotCorrect;
      refreshed.usedDebunk = prev.usedDebunk;
      refreshed.chosenRewardKind = prev.chosenRewardKind;
      refreshed.mastery = prev.mastery;
      refreshed.counterElements = prev.counterElements;
      refreshed.counterStyles = prev.counterStyles;
      refreshed.activeDebuff = prev.activeDebuff;
      refreshed.masteryBonusElement = prev.masteryBonusElement;
      refreshed.tacticalWeaknesses = prev.tacticalWeaknesses;
      refreshed.tacticalMoves = prev.tacticalMoves;
      refreshed.tacticalReinforces = prev.tacticalReinforces;
      refreshed.v6DiscountZones = prev.v6DiscountZones;
      refreshed.v6BonusStartTp = prev.v6BonusStartTp;
      refreshed.v6SkillOverclock = prev.v6SkillOverclock;
      refreshed.boardLocked = prev.boardLocked;
      const nextTemp = Math.min(1, Math.max(prev.tempBonusTacticalMoves ?? 0, 1));
      refreshed.tempBonusTacticalMoves = nextTemp;
      const analyticsLv = this.getMetaLevels().analytics ?? 0;
      const newCap = 4 + (analyticsLv >= 3 ? 1 : 0) + (analyticsLv >= 7 ? 1 : 0) + (rec.familiarity >= 65 ? 1 : 0) + nextTemp;
      refreshed.maxTacticalMoves = Math.max(prev.maxTacticalMoves ?? 4, newCap);
      if (prev.analysisPoints !== undefined && refreshed.analysisPoints !== undefined) {
        refreshed.analysisPoints = Math.min(refreshed.maxAnalysisPoints ?? 3, prev.analysisPoints + 1);
      }
      if (prev.zones && refreshed.zones) {
        const scannedSet = new Set(prev.zones.filter(z => z.scanned).map(z => z.id));
        refreshed.zones = refreshed.zones.map(z => ({ ...z, scanned: z.scanned || scannedSet.has(z.id) }));
      }
      prep.matchupIntel = refreshed;
    }
    prep.actionsLeft -= 1;
    return { ok: true, msg: t('lm.scout.deep_ok', { opp: prep.matchupIntel.oppClubName, fam: rec.familiarity }) };
  }

  public scanOpponentZone(zoneId: ScoutingZoneId): { ok: boolean; msg?: string } {
    const prep = this.getInterMatchPrep();
    const intel = prep?.matchupIntel;
    if (!prep || !intel) return { ok: false, msg: t('lm.scout.err_no_intel') };
    const zones = intel.zones ?? [];
    const zone = zones.find(z => z.id === zoneId);
    if (!zone) return { ok: false, msg: t('lm.scout.err_no_zone') };
    if (zone.scanned) return { ok: true, msg: `${zone.label}：${zone.summary}` };
    const ap = intel.analysisPoints ?? 2;
    if (ap <= 0) return { ok: false, msg: t('lm.scout.err_no_ap') };

    intel.analysisPoints = ap - 1;
    zone.scanned = true;
    const rec = getOpponentIntelRecord(this.state, intel.oppClubId);
    rec.familiarity = Math.min(100, rec.familiarity + 10);
    intel.familiarity = rec.familiarity;
    const analyticsLv = this.getMetaLevels().analytics ?? 0;
    const tempBonus = Math.min(1, intel.tempBonusTacticalMoves ?? 0);
    const newCap = 4 + (analyticsLv >= 3 ? 1 : 0) + (analyticsLv >= 7 ? 1 : 0) + (rec.familiarity >= 65 ? 1 : 0) + tempBonus;
    if ((intel.maxTacticalMoves ?? 4) < newCap) {
      intel.maxTacticalMoves = newCap;
    }

    return {
      ok: true,
      msg: zone.isWeakZone
        ? t('lm.scout.scan_hit', { label: zone.label, sum: zone.summary })
        : t('lm.scout.scan_clean', { label: zone.label, sum: zone.summary }),
    };
  }

  public debunkSmokeClue(): { ok: boolean; msg?: string } {
    const prep = this.getInterMatchPrep();
    const intel = prep?.matchupIntel;
    if (!prep || !intel) return { ok: false, msg: t('lm.scout.err_no_intel') };
    if (intel.chosenCounterId) return { ok: false, msg: t('lm.scout.err_counter_done') };
    const smoke = intel.clues.find(c => c.isSmoke && !c.debunked);
    if (!smoke) return { ok: false, msg: t('lm.scout.err_no_smoke') };
    const ap = intel.analysisPoints ?? 2;
    if (ap <= 0) return { ok: false, msg: t('lm.scout.err_no_ap_verify') };

    intel.analysisPoints = ap - 1;
    intel.usedDebunk = true;
    smoke.debunked = true;
    return { ok: true, msg: t('lm.scout.verify_ok') };
  }

  public chooseOpponentCounter(counterId: string): { ok: boolean; correct?: boolean; mastery?: 'master' | 'standard'; msg?: string } {
    const prep = this.getInterMatchPrep();
    const intel = prep?.matchupIntel;
    if (!prep || !intel) return { ok: false, msg: t('lm.scout.err_no_intel') };
    if (intel.chosenCounterId) return { ok: false, msg: t('lm.scout.err_counter_done') };
    const opt = intel.counters.find(c => c.id === counterId);
    if (!opt) return { ok: false, msg: t('lm.scout.err_counter_opt') };
    intel.chosenCounterId = opt.id;
    intel.spotCorrect = opt.isCorrect;
    if (opt.isCorrect) {
      intel.counterElements = opt.counterElements;
      intel.counterStyles = opt.counterStyles;
      intel.activeDebuff = opt.oppDebuff;
      intel.mastery = !intel.usedDebunk ? 'master' : 'standard';
      if (intel.mastery === 'master') {
        tryUnlockAchievement(this.state, 'ach_scout_master');
      }
      let masteryBonusCardName = '';
      if (intel.mastery === 'master' && opt.counterElements?.[0]) {
        const bonusGene = opt.counterElements[0] as ElementId;
        const bonusCard = rollStyleConsumableCard(this.getUserClub().style, 1, bonusGene);
        const deckS = this.getCoachDeck();
        if (deckS.length < 60) deckS.push(bonusCard);
        masteryBonusCardName = bonusCard.name;
        intel.masteryBonusElement = opt.counterElements[0];
      }
      prep.nextMatchBuff = {
        ...(prep.nextMatchBuff ?? {}),
        passingBonus: (prep.nextMatchBuff?.passingBonus ?? 0) + (opt.buff.passingBonus ?? 0),
        shootingBonus: (prep.nextMatchBuff?.shootingBonus ?? 0) + (opt.buff.shootingBonus ?? 0),
        defendingBonus: (prep.nextMatchBuff?.defendingBonus ?? 0) + (opt.buff.defendingBonus ?? 0),
        paceBonus: (prep.nextMatchBuff?.paceBonus ?? 0) + (opt.buff.paceBonus ?? 0),
        energyBonus: (prep.nextMatchBuff?.energyBonus ?? 0) + (opt.buff.energyBonus ?? 0),
        note: opt.buff.note,
      };
      return {
        ok: true,
        correct: true,
        mastery: intel.mastery,
        msg:
          intel.mastery === 'master'
            ? t('lm.scout.counter_master', { card: masteryBonusCardName || t('lm.scout.card_fb') })
            : t('lm.scout.counter_ok', { note: opt.buff.note }),
      };
    }
    return { ok: true, correct: false, msg: t('lm.scout.counter_miss') };
  }

  public chooseScoutReward(kind: ScoutRewardKind): { ok: boolean; msg?: string } {
    const prep = this.getInterMatchPrep();
    const intel = prep?.matchupIntel;
    if (!prep || !intel) return { ok: false, msg: t('lm.scout.err_no_intel') };
    if (!intel.spotCorrect) return { ok: false, msg: t('lm.scout.err_not_hit') };
    if (intel.chosenRewardKind) return { ok: false, msg: t('lm.scout.err_reward_locked') };

    intel.chosenRewardKind = kind;
    const tagMsg =
      kind === 'buff_debuff'
        ? t('lm.scout.rw_buff', { debuff: intel.activeDebuff?.label || t('lm.scout.debuff_fb') })
        : t('lm.scout.rw_skill');
    prep.nextMatchBuff = {
      ...(prep.nextMatchBuff ?? {}),
      note: `${prep.nextMatchBuff?.note ? `${prep.nextMatchBuff.note} · ` : ''}${tagMsg}`,
    };
    return { ok: true, msg: tagMsg };
  }

  /** 确保战术推演数据已就绪（兼容旧存档并补齐 11v11 3 弱点与 3 步推演状态） */
  public ensureScoutBoardReady(): void {
    const prep = this.getInterMatchPrep();
    const intel = prep?.matchupIntel;
    if (!prep || !intel) return;
    if (!intel.oppTokens || intel.oppTokens.length === 0) {
      const rebuilt = buildOpponentMatchupIntel(this.state, this.getUserClub(), prep.weather);
      if (rebuilt) {
        intel.oppTokens = rebuilt.oppTokens;
        intel.userTokens = rebuilt.userTokens;
        intel.boardLinks = intel.boardLinks ?? [];
        intel.maxBoardLinks = rebuilt.maxBoardLinks;
        intel.boardLocked = !!intel.chosenCounterId;
      }
    } else if (!intel.boardLocked) {
      intel.userTokens = buildUserScoutTokens(this.getUserClub());
      const validUserIds = new Set(intel.userTokens.map(t => t.playerId));
      if (intel.boardLinks) {
        intel.boardLinks = intel.boardLinks.filter(lk => validUserIds.has(lk.userPlayerId));
      }
    }
    const roundSeed = this.state.seasonNumber * 41 + this.state.currentRound * 17;
    if (!intel.tacticalWeaknesses || intel.tacticalWeaknesses.length === 0) {
      const opp = this.state.clubs.find(c => c.id === intel.oppClubId);
      if (opp) {
        intel.tacticalWeaknesses = buildTacticalWeaknesses(opp, roundSeed, prep.weather);
      }
    } else if (intel.tacticalWeaknesses.some(w => !w.dossierClue)) {
      const opp = this.state.clubs.find(c => c.id === intel.oppClubId);
      if (opp) {
        const fresh = buildTacticalWeaknesses(opp, roundSeed, prep.weather);
        intel.tacticalWeaknesses.forEach((w, idx) => {
          if (!w.dossierClue) {
            w.dossierClue = fresh.find(f => f.oppSlotIdx === w.oppSlotIdx)?.dossierClue ?? fresh[idx]?.dossierClue ?? w.weaknessDetail;
          }
        });
      }
    }
    if (!intel.tacticalMoves) intel.tacticalMoves = [];
    if (!intel.tacticalReinforces) intel.tacticalReinforces = [];
    const analyticsLv = this.getMetaLevels().analytics ?? 0;
    const famVal = intel.familiarity ?? 0;
    const tempBonus = Math.min(1, intel.tempBonusTacticalMoves ?? 0);
    const targetTotal = 4 + (analyticsLv >= 3 ? 1 : 0) + (analyticsLv >= 7 ? 1 : 0) + (famVal >= 65 ? 1 : 0) + tempBonus;
    if (
      !intel.maxTacticalMoves ||
      intel.maxTacticalMoves < targetTotal ||
      (intel.maxTacticalMoves > targetTotal && intel.tacticalMoves.length === 0 && intel.tacticalReinforces.length === 0)
    ) {
      intel.maxTacticalMoves = targetTotal;
    }
  }

  /** 计算 11v11 战术推演剩余共享战术点（基础4 + 分析室0~2 + 熟悉度0~1 + 临时0~1 = 4~8点；拆袋 1/2/2 递增） */
  public getTacticalPointsLeft(): {
    left: number;
    total: number;
    openedCount: number;
    movesCount: number;
    reinforcesCount: number;
    nextEnvelopeCost: number;
    breakdown: { base: number; analytics: number; familiarity: number; temp: number };
  } {
    this.ensureScoutBoardReady();
    const intel = this.getInterMatchPrep()?.matchupIntel;
    const analyticsLv = this.getMetaLevels().analytics ?? 0;
    const base = 4;
    const analytics = (analyticsLv >= 3 ? 1 : 0) + (analyticsLv >= 7 ? 1 : 0);
    const familiarity = (intel?.familiarity ?? 0) >= 65 ? 1 : 0;
    const temp = Math.min(1, intel?.tempBonusTacticalMoves ?? 0);
    const total = Math.max(intel?.maxTacticalMoves ?? 4, base + analytics + familiarity + temp);
    const openedCount = (intel?.tacticalWeaknesses ?? []).filter(w => w.envelopeOpened).length;
    const envelopeSpent = openedCount <= 0 ? 0 : 1 + (openedCount - 1) * 2;
    const nextEnvelopeCost = openedCount <= 0 ? 1 : 2;
    const movesCount = (intel?.tacticalMoves ?? []).length;
    const reinforcesCount = (intel?.tacticalReinforces ?? []).length;
    return {
      left: Math.max(0, total - envelopeSpent - movesCount - reinforcesCount),
      total,
      openedCount,
      movesCount,
      reinforcesCount,
      nextEnvelopeCost,
      breakdown: { base, analytics, familiarity, temp },
    };
  }

  /** 拆开右侧牛皮纸机密袋（第 1 袋消耗 1 点，第 2/3 袋各消耗 2 点，查看近几场战报并按分析室等级点亮黑板提示） */
  public openTacticalEnvelope(weaknessId: string): { ok: boolean; clue?: string; pointsLeft?: number; cost?: number; msg?: string } {
    this.ensureScoutBoardReady();
    const intel = this.getInterMatchPrep()?.matchupIntel;
    if (!intel?.tacticalWeaknesses) return { ok: false, msg: t('lm.scout.err_no_board') };
    if (intel.boardLocked) return { ok: false, pointsLeft: 0, msg: t('lm.scout.err_board_done') };
    const target = intel.tacticalWeaknesses.find(w => w.id === weaknessId);
    if (!target) return { ok: false, msg: t('lm.scout.err_no_env') };
    if (target.envelopeOpened || target.hit) return { ok: true, clue: target.dossierClue, pointsLeft: this.getTacticalPointsLeft().left };

    const pts = this.getTacticalPointsLeft();
    const cost = pts.nextEnvelopeCost;
    if (pts.left < cost) {
      return {
        ok: false,
        pointsLeft: pts.left,
        cost,
        msg: pts.left <= 0
          ? t('lm.scout.err_pts_empty', { total: pts.total })
          : t('lm.scout.err_env_cost', { n: pts.openedCount + 1, cost, left: pts.left }),
      };
    }
    target.envelopeOpened = true;
    const afterLeft = Math.max(0, pts.left - cost);
    if (afterLeft === 0) {
      intel.boardLocked = true;
      intel.chosenCounterId = intel.chosenCounterId ?? 'tactical_rehearsal_done';
    }
    return { ok: true, clue: target.dossierClue, pointsLeft: afterLeft, cost };
  }

  /**
   * 11v11 战术推演：执行一步走棋（与拆纸袋共享 4 个战术点，命中对手 3 个阵型弱点之一立即生效对应 V6 红利）
   */
  public executeTacticalMove(
    userSlotIdx: number,
    oppSlotIdx: number
  ): { ok: boolean; move?: TacticalMoveRecord; movesLeft?: number; hitCount?: number; msg?: string } {
    this.ensureScoutBoardReady();
    const prep = this.getInterMatchPrep();
    const intel = prep?.matchupIntel;
    if (!prep || !intel || !intel.tacticalWeaknesses) return { ok: false, msg: t('lm.scout.err_no_board') };
    intel.tacticalMoves = intel.tacticalMoves ?? [];
    const ptsBefore = this.getTacticalPointsLeft();
    if (ptsBefore.left <= 0 || intel.boardLocked) {
      return { ok: false, movesLeft: 0, msg: t('lm.scout.err_all_pts_used', { total: ptsBefore.total }) };
    }

    const club = this.getUserClub();
    const opp = this.state.clubs.find(c => c.id === intel.oppClubId);
    if (!opp) return { ok: false, msg: t('lm.scout.err_no_opp') };

    const userSlots = FORMATIONS[club.formation] ?? FORMATIONS['4-4-2'];
    const oppSlots = FORMATIONS[opp.formation] ?? FORMATIONS['4-4-2'];
    const uIdx = Math.max(0, Math.min(userSlots.length - 1, userSlotIdx));
    const oIdx = Math.max(0, Math.min(oppSlots.length - 1, oppSlotIdx));

    if (intel.tacticalMoves.some(m => m.oppSlotIdx === oIdx)) {
      return { ok: false, movesLeft: ptsBefore.left, msg: t('lm.scout.err_already_probed') };
    }

    const uPlayer = club.squad.find(p => p.id === club.starterIds[uIdx]) ?? club.squad[uIdx] ?? club.squad[0];
    const oPlayer = opp.squad.find(p => p.id === opp.starterIds[oIdx]) ?? opp.squad[oIdx] ?? opp.squad[0];
    const matchedWeak = intel.tacticalWeaknesses.find(w => w.oppSlotIdx === oIdx && !w.hit);
    const hit = !!matchedWeak;

    const move: TacticalMoveRecord = {
      moveIndex: intel.tacticalMoves.length + 1,
      userSlotIdx: uIdx,
      userPlayerId: uPlayer.id,
      userPlayerName: uPlayer.name,
      userShirtNumber: uPlayer.shirtNumber,
      userRole: userSlots[uIdx]?.role ?? uPlayer.role,
      oppSlotIdx: oIdx,
      oppPlayerName: oPlayer.name,
      oppShirtNumber: oPlayer.shirtNumber,
      oppRole: oppSlots[oIdx]?.role ?? oPlayer.role,
      hitWeaknessId: matchedWeak?.id,
      hit,
      headline: hit ? t('lm.scout.move_hit_h', { title: matchedWeak!.weaknessTitle }) : t('lm.scout.move_miss_h'),
      rewardSummary: hit ? matchedWeak!.rewardSummary : t('lm.scout.move_miss_r'),
    };
    intel.tacticalMoves.push(move);

    if (matchedWeak) {
      matchedWeak.hit = true;
      intel.v6DiscountZones = intel.v6DiscountZones ?? [];
      if (matchedWeak.rewardType === 'discount_zone') {
        if (!intel.v6DiscountZones.includes(matchedWeak.rewardZone)) {
          intel.v6DiscountZones.push(matchedWeak.rewardZone);
        }
      } else if (matchedWeak.rewardType === 'bonus_tp') {
        intel.v6BonusStartTp = Math.min(1, (intel.v6BonusStartTp ?? 0) + 1);
      } else if (matchedWeak.rewardType === 'skill_overclock') {
        intel.v6SkillOverclock = true;
      }
      intel.spotCorrect = true;
      intel.chosenRewardKind = intel.v6SkillOverclock ? 'skill_overclock' : 'buff_debuff';
      const winCounter = intel.counters.find(c => c.isCorrect);
      if (winCounter) {
        intel.counterElements = winCounter.counterElements;
        intel.counterStyles = winCounter.counterStyles;
        intel.activeDebuff = winCounter.oppDebuff;
      }
      const rec = getOpponentIntelRecord(this.state, intel.oppClubId);
      rec.familiarity = Math.min(100, rec.familiarity + 8);
      intel.familiarity = rec.familiarity;
      const analyticsLv = this.getMetaLevels().analytics ?? 0;
      const tempBonus = Math.min(1, intel.tempBonusTacticalMoves ?? 0);
      const newCap = 4 + (analyticsLv >= 3 ? 1 : 0) + (analyticsLv >= 7 ? 1 : 0) + (rec.familiarity >= 65 ? 1 : 0) + tempBonus;
      if ((intel.maxTacticalMoves ?? 4) < newCap) {
        intel.maxTacticalMoves = newCap;
      }

      // 命中弱点边际收益递减：第1中 +2、第2中 +1、第3中 +0（全队 Buff 总上限 +3，第3中专注提供功能性红利）
      const hitCountNow = intel.tacticalWeaknesses.filter(w => w.hit).length;
      const stepBuff = hitCountNow === 1 ? 2 : hitCountNow === 2 ? 1 : 0;
      const buffCap = 3;
      const hitNotes = intel.tacticalWeaknesses.filter(w => w.hit).map(w => w.rewardSummary);
      const nextBuff: NonNullable<typeof prep.nextMatchBuff> = {
        ...(prep.nextMatchBuff ?? {}),
        passingBonus: Math.min(buffCap, (prep.nextMatchBuff?.passingBonus ?? 0) + stepBuff),
        shootingBonus: Math.min(buffCap, (prep.nextMatchBuff?.shootingBonus ?? 0) + stepBuff),
        paceBonus: Math.min(buffCap, (prep.nextMatchBuff?.paceBonus ?? 0) + stepBuff),
        note: t('lm.scout.move_note', { n: hitNotes.length, notes: hitNotes.join(' · ') }),
      };
      if (rec.familiarity >= 65 && hitCountNow <= 2) {
        nextBuff.composureBonus = Math.min(2, (prep.nextMatchBuff?.composureBonus ?? 0) + 1);
      }
      prep.nextMatchBuff = nextBuff;
    }

    const hitCount = intel.tacticalWeaknesses.filter(w => w.hit).length;
    const movesLeft = this.getTacticalPointsLeft().left;
    if (hitCount >= 3) {
      intel.mastery = 'master';
      tryUnlockAchievement(this.state, 'ach_scout_master');
    } else if (hitCount > 0) {
      intel.mastery = 'standard';
    }
    if (movesLeft === 0) {
      intel.boardLocked = true;
      intel.chosenCounterId = intel.chosenCounterId ?? 'tactical_rehearsal_done';
    }

    return {
      ok: true,
      move,
      movesLeft,
      hitCount,
      msg: hit
        ? t('lm.scout.move_hit_msg', { idx: move.moveIndex, title: matchedWeak!.weaknessTitle, reward: matchedWeak!.rewardSummary })
        : t('lm.scout.move_miss_msg', { idx: move.moveIndex, name: oPlayer.name, role: move.oppRole, left: movesLeft }),
    };
  }

  /**
   * 11v11 战术推演：加固我方一名首发球员（消耗 1 战术点，4 点内不限次数，同一球员最多加固 1 次，100% 稳定兑现本场定向增益）
   */
  public reinforceTacticalPlayer(
    userSlotIdx: number
  ): { ok: boolean; reinforce?: TacticalReinforceRecord; pointsLeft?: number; msg?: string } {
    this.ensureScoutBoardReady();
    const prep = this.getInterMatchPrep();
    const intel = prep?.matchupIntel;
    if (!prep || !intel) return { ok: false, msg: t('lm.scout.err_no_board') };
    intel.tacticalReinforces = intel.tacticalReinforces ?? [];
    const ptsBefore = this.getTacticalPointsLeft();
    if (ptsBefore.left <= 0 || intel.boardLocked) {
      return { ok: false, pointsLeft: 0, msg: t('lm.scout.err_all_pts_used', { total: ptsBefore.total }) };
    }
    if (intel.tacticalReinforces.length >= 3) {
      return { ok: false, pointsLeft: ptsBefore.left, msg: t('lm.scout.err_reinforce_max') };
    }

    const club = this.getUserClub();
    const userSlots = FORMATIONS[club.formation] ?? FORMATIONS['4-4-2'];
    const uIdx = Math.max(0, Math.min(userSlots.length - 1, userSlotIdx));
    if (intel.tacticalReinforces.some(r => r.userSlotIdx === uIdx)) {
      return { ok: false, pointsLeft: ptsBefore.left, msg: t('lm.scout.err_reinforce_dup') };
    }

    const uPlayer = club.squad.find(p => p.id === club.starterIds[uIdx]) ?? club.squad[uIdx] ?? club.squad[0];
    const role = userSlots[uIdx]?.role ?? uPlayer.role;
    const line: TacticalPitchLine =
      role === 'GK' || ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(role)
        ? 'DEF'
        : ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(role)
          ? 'MID'
          : 'ATT';

    // 计算阵型上距离最近的 2 名我方队友用于协防收拢演练动画
    const targetSlot = userSlots[uIdx];
    const helperSlotIndices = userSlots
      .map((s, idx) => ({
        idx,
        dist: Math.hypot((s.baseX ?? 50) - (targetSlot?.baseX ?? 50), (s.baseY ?? 34) - (targetSlot?.baseY ?? 34)),
      }))
      .filter(x => x.idx !== uIdx)
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 2)
      .map(x => x.idx);

    let headline = '';
    let buffSummary = '';
    if (line === 'DEF') {
      const fatigued = (uPlayer.fitness ?? 100) < 90;
      if (fatigued) {
        uPlayer.fitness = Math.min(100, Math.round((uPlayer.fitness ?? 100) + 4));
        if (uPlayer.fitness >= 68) uPlayer.strainWarning = false;
      }
      headline = role === 'GK' ? t('lm.scout.re_gk_h') : t('lm.scout.re_def_h');
      buffSummary = role === 'GK'
        ? (fatigued ? t('lm.scout.re_gk_b_fat') : t('lm.scout.re_gk_b'))
        : (fatigued ? t('lm.scout.re_def_b_fat') : t('lm.scout.re_def_b'));
    } else if (line === 'MID') {
      headline = t('lm.scout.re_mid_h');
      buffSummary = t('lm.scout.re_mid_b');
    } else {
      headline = t('lm.scout.re_att_h');
      buffSummary = t('lm.scout.re_att_b');
    }

    const actionIndex = (intel.tacticalMoves?.length ?? 0) + intel.tacticalReinforces.length + 1;
    const reinforce: TacticalReinforceRecord = {
      actionIndex,
      userSlotIdx: uIdx,
      playerId: uPlayer.id,
      playerName: uPlayer.name,
      shirtNumber: uPlayer.shirtNumber,
      role,
      line,
      helperSlotIndices,
      headline,
      buffSummary,
    };
    intel.tacticalReinforces.push(reinforce);

    const pointsLeft = this.getTacticalPointsLeft().left;
    if (pointsLeft === 0) {
      intel.boardLocked = true;
      intel.chosenCounterId = intel.chosenCounterId ?? 'tactical_rehearsal_done';
    }

    return {
      ok: true,
      reinforce,
      pointsLeft,
      msg: t('lm.scout.re_ok', { num: uPlayer.shirtNumber, name: uPlayer.name, role, buff: buffSummary, left: pointsLeft }),
    };
  }

  /** 翻开黑板上一枚对手暗棋磁扣（消耗 1 点免费翻牌点，不抢占赛前整备点） */
  public flipScoutOppToken(zoneId: ScoutingZoneId): { ok: boolean; kind?: string; msg?: string } {
    this.ensureScoutBoardReady();
    const prep = this.getInterMatchPrep();
    const intel = prep?.matchupIntel;
    if (!prep || !intel || !intel.oppTokens) return { ok: false, msg: t('lm.scout.err_no_tokens') };
    const tok = intel.oppTokens.find(t => t.zoneId === zoneId);
    if (!tok) return { ok: false, msg: t('lm.scout.err_no_tok') };
    if (tok.revealed) return { ok: true, kind: tok.kind, msg: `${tok.zoneLabel} · ${tok.playerName}：${tok.detail}` };
    const ap = intel.analysisPoints ?? 2;
    if (ap <= 0) return { ok: false, msg: t('lm.scout.err_flip_empty') };

    intel.analysisPoints = ap - 1;
    tok.revealed = true;
    const zObj = intel.zones?.find(z => z.id === zoneId);
    if (zObj) zObj.scanned = true;
    const rec = getOpponentIntelRecord(this.state, intel.oppClubId);
    rec.familiarity = Math.min(100, rec.familiarity + 10);
    intel.familiarity = rec.familiarity;

    const msg =
      tok.kind === 'weakness'
        ? t('lm.scout.flip_weak', { name: tok.playerName, detail: tok.detail })
        : tok.kind === 'threat'
          ? t('lm.scout.flip_core', { name: tok.playerName, detail: tok.detail })
          : tok.kind === 'smoke'
            ? t('lm.scout.flip_smoke', { name: tok.playerName, detail: tok.detail })
            : `【${tok.playerName}】${tok.detail}`;
    return { ok: true, kind: tok.kind, msg };
  }

  /** 在更衣室磁力黑板上拉起或撤销一根粉笔对位箭头 */
  public toggleScoutBoardLink(userPlayerId: string, oppZoneId: ScoutingZoneId): { ok: boolean; linked?: boolean; msg?: string } {
    this.ensureScoutBoardReady();
    const prep = this.getInterMatchPrep();
    const intel = prep?.matchupIntel;
    if (!prep || !intel || !intel.oppTokens || !intel.userTokens) return { ok: false, msg: t('lm.scout.err_no_matchup') };
    if (intel.boardLocked) return { ok: false, msg: t('lm.scout.err_locked_board') };

    const uTok = intel.userTokens.find(t => t.playerId === userPlayerId);
    const oTok = intel.oppTokens.find(t => t.zoneId === oppZoneId);
    if (!uTok || !oTok) return { ok: false, msg: t('lm.scout.err_bad_tok') };

    intel.boardLinks = intel.boardLinks ?? [];
    const existingIdx = intel.boardLinks.findIndex(l => l.userPlayerId === userPlayerId && l.oppZoneId === oppZoneId);
    if (existingIdx >= 0) {
      intel.boardLinks.splice(existingIdx, 1);
      return { ok: true, linked: false, msg: t('lm.scout.chalk_erased', { u: uTok.playerName, o: oTok.playerName }) };
    }

    // 若该我方球员或该对手节点已有箭头，先替换之；若超过上限，顶替最早一条
    intel.boardLinks = intel.boardLinks.filter(l => l.userPlayerId !== userPlayerId && l.oppZoneId !== oppZoneId);
    const maxLinks = intel.maxBoardLinks ?? 1;
    while (intel.boardLinks.length >= maxLinks) {
      intel.boardLinks.shift();
    }

    const winCounter = intel.counters.find(c => c.isCorrect);
    const link = evaluateScoutMatchup(uTok, oTok, winCounter?.oppDebuff?.label);
    intel.boardLinks.push(link);

    const previewMsg = oTok.revealed
      ? t('lm.scout.chalk_known', { u: uTok.playerName, o: oTok.playerName, headline: link.headline })
      : t('lm.scout.chalk_blind', { u: uTok.playerName, zone: oTok.zoneLabel });
    return { ok: true, linked: true, msg: previewMsg };
  }

  /** 拍板定局：锁定黑板上的所有粉笔对位，翻开暗棋并兑现 V6 比赛日战术红利 */
  public lockScoutBoard(): { ok: boolean; hitGood?: boolean; mastery?: 'master' | 'standard'; msg?: string } {
    this.ensureScoutBoardReady();
    const prep = this.getInterMatchPrep();
    const intel = prep?.matchupIntel;
    if (!prep || !intel || !intel.oppTokens || !intel.userTokens) return { ok: false, msg: t('lm.scout.err_no_matchup') };
    if (intel.boardLocked) return { ok: false, msg: t('lm.scout.err_locked_board') };
    const links = intel.boardLinks ?? [];
    if (links.length === 0) return { ok: false, msg: t('lm.scout.err_need_chalk') };

    // 记录是否盲猜抓破绽（有未翻开的棋子就敢拍板）
    const hadHiddenTokens = intel.oppTokens.some(t => !t.revealed);
    const winCounter = intel.counters.find(c => c.isCorrect);

    // 重新用真实底牌结算全部箭头，并翻开黑板所有对手棋子
    const finalLinks = links.map(lk => {
      const uTok = intel.userTokens!.find(t => t.playerId === lk.userPlayerId)!;
      const oTok = intel.oppTokens!.find(t => t.zoneId === lk.oppZoneId)!;
      return evaluateScoutMatchup(uTok, oTok, winCounter?.oppDebuff?.label);
    });
    for (const oTok of intel.oppTokens) oTok.revealed = true;

    intel.boardLinks = finalLinks;
    intel.boardLocked = true;
    intel.chosenCounterId = winCounter?.id ?? 'board_locked';

    const discountSet = new Set<'ATT' | 'MID' | 'DEF'>();
    let bonusStartTp = 0;
    let skillOverclock = false;
    let hitWeakness = false;
    let hitGood = false;

    for (const lk of finalLinks) {
      if (lk.discountZone) discountSet.add(lk.discountZone);
      if (lk.bonusStartTp) bonusStartTp += lk.bonusStartTp;
      if (lk.skillOverclock) skillOverclock = true;
      if (lk.outcome === 'exploit' || lk.outcome === 'overclock') hitWeakness = true;
      if (lk.outcome === 'exploit' || lk.outcome === 'lockdown' || lk.outcome === 'overclock') hitGood = true;
    }

    intel.v6DiscountZones = Array.from(discountSet);
    intel.v6BonusStartTp = Math.min(2, bonusStartTp);
    intel.v6SkillOverclock = skillOverclock;
    intel.spotCorrect = hitGood;
    intel.chosenRewardKind = skillOverclock ? 'skill_overclock' : 'buff_debuff';
    if (hitGood && winCounter) {
      intel.counterElements = winCounter.counterElements;
      intel.counterStyles = winCounter.counterStyles;
      intel.activeDebuff = winCounter.oppDebuff;
    }

    if (hitWeakness && hadHiddenTokens) {
      intel.mastery = 'master';
      tryUnlockAchievement(this.state, 'ach_scout_master');
    } else if (hitGood) {
      intel.mastery = 'standard';
    }

    const rewardNotes: string[] = [];
    if (intel.v6DiscountZones.length > 0) {
      const zNames = intel.v6DiscountZones.map(z => t(`astro.zone.${z}`)).join('/');
      rewardNotes.push(t('lm.scout.zone_disc', { zones: zNames }));
    }
    if (intel.v6BonusStartTp > 0) rewardNotes.push(t('lm.scout.bonus_tp', { n: intel.v6BonusStartTp }));
    if (intel.v6SkillOverclock) rewardNotes.push(t('lm.scout.skill_oc'));

    if (hitGood) {
      prep.nextMatchBuff = {
        ...(prep.nextMatchBuff ?? {}),
        passingBonus: (prep.nextMatchBuff?.passingBonus ?? 0) + (winCounter?.buff.passingBonus ?? 2),
        shootingBonus: (prep.nextMatchBuff?.shootingBonus ?? 0) + (winCounter?.buff.shootingBonus ?? 2),
        paceBonus: (prep.nextMatchBuff?.paceBonus ?? 0) + (winCounter?.buff.paceBonus ?? 2),
        note: t('lm.scout.lock_note', { notes: rewardNotes.join(' · ') }),
      };
      return {
        ok: true,
        hitGood: true,
        mastery: intel.mastery,
        msg: t('lm.scout.lock_ok', { prefix: intel.mastery === 'master' ? t('lm.scout.lock_master') : t('lm.scout.lock_hit'), notes: rewardNotes.join(' · ') }),
      };
    }

    const hitSmoke = finalLinks.some(l => l.outcome === 'smoke_trap');
    return {
      ok: true,
      hitGood: false,
      msg: hitSmoke ? t('lm.scout.lock_smoke') : t('lm.scout.lock_even'),
    };
  }

  public resolvePlayerTalk(choice: 'A' | 'B'): { ok: boolean; msg?: string } {
    const prep = this.getInterMatchPrep();
    if (!prep || !prep.playerTalk || prep.playerTalk.resolved) {
      return { ok: false, msg: t('lm.talk.err_none') };
    }
    const talk = prep.playerTalk;
    const opt = choice === 'A' ? talk.optA : talk.optB;
    const club = this.getUserClub();
    const player = club.squad.find(p => p.id === talk.playerId);
    let extraNote = '';
    if (opt.kind === 'rest' && player) {
      player.fitness = Math.min(100, (player.fitness ?? 100) + 18);
      player.strainWarning = false;
      player.morale = player.morale === 'low' ? 'normal' : 'high';
      if (club.starterIds.includes(player.id)) {
        const swaps = this.replaceUnavailableStarters(club, new Set([player.id]));
        if (swaps.length > 0) {
          extraNote = t('lm.talk.auto_rest', { name: swaps[0].inName });
        }
      }
    } else if (opt.kind === 'promise_sub' && player) {
      if (talk.id.startsWith('talk_hot_')) {
        prep.nextMatchBuff = { ...(prep.nextMatchBuff ?? {}), passingBonus: (prep.nextMatchBuff?.passingBonus ?? 0) + 2 };
      } else {
        player.fitness = 100;
        if (player.morale === 'low') player.morale = 'normal';
      }
    } else if (opt.kind === 'promise_start') {
      if (player) player.morale = 'high';
      prep.nextMatchBuff = {
        ...(prep.nextMatchBuff ?? {}),
        playerId: talk.playerId,
        shootingBonus: (prep.nextMatchBuff?.shootingBonus ?? 0) + 4,
        passingBonus: (prep.nextMatchBuff?.passingBonus ?? 0) + 4,
      };
    } else if (opt.kind === 'boost') {
      prep.nextMatchBuff = {
        ...(prep.nextMatchBuff ?? {}),
        playerId: talk.playerId,
        shootingBonus: (prep.nextMatchBuff?.shootingBonus ?? 0) + (talk.id.startsWith('talk_hot_') ? 5 : 0),
        composureBonus: (prep.nextMatchBuff?.composureBonus ?? 0) + 4,
        defendingBonus: (prep.nextMatchBuff?.defendingBonus ?? 0) + 4,
      };
    }
    talk.resolved = true;
    talk.chosenLabel = opt.label;
    return { ok: true, msg: `${talk.playerName}：${opt.effectDesc}${extraNote}` };
  }

  // ==================== 5. 赛季结算与排行榜 ====================

  public getTopScorers(limit = 5): Array<{ playerName: string; clubName: string; goals: number; assists: number }> {
    const all: Array<{ playerName: string; clubName: string; goals: number; assists: number }> = [];
    for (const c of this.state.clubs) {
      const cName = getClubDisplayName(c);
      for (const p of c.squad) {
        if (p.seasonStats.goals > 0 || p.seasonStats.assists > 0) {
          all.push({
            playerName: getPlayerDisplayName(p),
            clubName: cName,
            goals: p.seasonStats.goals,
            assists: p.seasonStats.assists,
          });
        }
      }
    }
    return all
      .sort((a, b) => (b.goals !== a.goals ? b.goals - a.goals : b.assists - a.assists))
      .slice(0, limit);
  }

  public getTopAssisters(limit = 5): Array<{ playerName: string; clubName: string; assists: number; goals: number }> {
    const all: Array<{ playerName: string; clubName: string; assists: number; goals: number }> = [];
    for (const c of this.state.clubs) {
      const cName = getClubDisplayName(c);
      for (const p of c.squad) {
        if (p.seasonStats.assists > 0 || p.seasonStats.goals > 0) {
          all.push({
            playerName: getPlayerDisplayName(p),
            clubName: cName,
            assists: p.seasonStats.assists,
            goals: p.seasonStats.goals,
          });
        }
      }
    }
    return all
      .sort((a, b) => (b.assists !== a.assists ? b.assists - a.assists : b.goals - a.goals))
      .slice(0, limit);
  }

  public getUserTeamSeasonStats(): {
    played: number;
    won: number;
    drawn: number;
    lost: number;
    gf: number;
    ga: number;
    xgFor: number;
    xgAgainst: number;
    cleanSheets: number;
    yellows: number;
    reds: number;
    topScorer: DraftPlayer | null;
    topAssister: DraftPlayer | null;
    topKeeper: DraftPlayer | null;
    ironMan: DraftPlayer | null;
  } {
    const club = this.getUserClub();
    const row = this.getStandings().find(r => r.isUser);
    let xgFor = 0;
    let xgAgainst = 0;
    let cleanSheets = 0;
    for (const fx of this.state.fixtures) {
      if (!fx.played) continue;
      if (fx.homeClubId === club.id) {
        xgFor += fx.homeXG ?? 0;
        xgAgainst += fx.awayXG ?? 0;
        if (fx.awayGoals === 0) cleanSheets++;
      } else if (fx.awayClubId === club.id) {
        xgFor += fx.awayXG ?? 0;
        xgAgainst += fx.homeXG ?? 0;
        if (fx.homeGoals === 0) cleanSheets++;
      }
    }
    const yellows = club.squad.reduce((s, p) => s + p.seasonStats.yellowCards, 0);
    const reds = club.squad.reduce((s, p) => s + p.seasonStats.redCards, 0);
    const topScorer = [...club.squad].sort((a, b) => b.seasonStats.goals - a.seasonStats.goals || b.ca - a.ca)[0] ?? null;
    const topAssister = [...club.squad].sort((a, b) => b.seasonStats.assists - a.seasonStats.assists || b.ca - a.ca)[0] ?? null;
    const topKeeper = [...club.squad].filter(p => p.role === 'GK').sort((a, b) => b.seasonStats.cleanSheets - a.seasonStats.cleanSheets || (b.seasonStats.saves ?? 0) - (a.seasonStats.saves ?? 0))[0] ?? null;
    const ironMan = [...club.squad].sort((a, b) => b.seasonStats.appearances - a.seasonStats.appearances || b.ca - a.ca)[0] ?? null;

    return {
      played: row?.played ?? 0,
      won: row?.won ?? 0,
      drawn: row?.drawn ?? 0,
      lost: row?.lost ?? 0,
      gf: row?.gf ?? 0,
      ga: row?.ga ?? 0,
      xgFor,
      xgAgainst,
      cleanSheets,
      yellows,
      reds,
      topScorer,
      topAssister,
      topKeeper,
      ironMan,
    };
  }

  private getRoleWeightedKeys(role: DraftPlayer['role']): Array<keyof PlayerAttributes> {
    if (role === 'GK') return ['goalkeeping', 'positioning', 'composure', 'passing'];
    if (role === 'CB') return ['defending', 'strength', 'positioning', 'pace', 'passing'];
    if (['LB', 'RB', 'LWB', 'RWB'].includes(role)) return ['pace', 'defending', 'passing', 'stamina', 'dribbling'];
    if (['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(role)) return ['passing', 'positioning', 'dribbling', 'stamina', 'defending', 'shooting'];
    return ['shooting', 'pace', 'dribbling', 'positioning', 'composure'];
  }

  private computeSeasonTargetAttrGain(p: DraftPlayer, seasonAge: number, goodPerf: boolean, tgLv: number): number {
    const pa = p.pa ?? Math.min(96, p.ca + (seasonAge <= 23 ? 16 : seasonAge <= 27 ? 8 : 3));
    const effectiveCa = Math.max(20, p.ca - (p.seasonAttrGained ?? 0));
    const gap = Math.max(0, pa - effectiveCa);
    if (gap <= 0) return 0;
    if (seasonAge < 18) {
      const perfBonus = goodPerf ? 1 : 0;
      const tgBonus = tgLv >= 6 ? 1 : 0;
      return Math.min(gap, 3 + (gap >= 20 ? 1 : 0) + perfBonus + tgBonus);
    }
    if (seasonAge <= 23) {
      const perfBonus = goodPerf ? 2 : 0;
      const tgBonus = tgLv >= 8 ? 2 : tgLv >= 3 ? 1 : 0;
      const storyBonus = this.state.storyline?.id === 'wonderkid' ? 1 : 0;
      return Math.min(gap, 5 + Math.min(4, Math.ceil(gap / 6)) + perfBonus + tgBonus + storyBonus);
    }
    const perfBonus = goodPerf ? 1 : 0;
    return Math.min(gap, 2 + Math.min(3, Math.floor(gap / 6)) + perfBonus);
  }

  public getRetiringNoticePlayers(): DraftPlayer[] {
    const uc = this.getUserClub();
    const roster = this.getClubRoster();
    const map = new Map<string, DraftPlayer>();
    for (const p of [...uc.squad, ...roster]) {
      if (p.retiringAfterSeason) map.set(p.id, p);
    }
    return Array.from(map.values());
  }

  private markPreSeasonRetiringNotices(club: LeagueClub): void {
    const checkList = [...club.squad, ...this.getClubRoster()];
    for (const p of checkList) {
      if (p.isPrologueCaptain || p.id === 'captain_lin_feng') {
        p.retiringAfterSeason = true;
        continue;
      }
      const prof = this.resolvePlayerAgingProfile(p);
      p.retiringAfterSeason = ((p.age ?? 24) + 1) >= prof.retireAge;
    }
  }

  private resolvePlayerAgingProfile(p: DraftPlayer): {
    archetype: 'prodigy_early' | 'standard' | 'late_bloomer' | 'gk_longevity';
    cliffAge: number;
    retireAge: number;
  } {
    let archetype = p.agingArchetype;
    if (!archetype) {
      if (p.role === 'GK') {
        archetype = 'gk_longevity';
      } else if (
        p.goldTraits?.includes(TRAIT_ID.RELENTLESS) ||
        p.traits?.includes(TRAIT_ID.RELENTLESS) ||
        p.traits?.includes(TRAIT_ID.BIG_GAME) ||
        p.traits?.includes('\u5927\u5fc3\u810f')
      ) {
        archetype = 'late_bloomer';
      } else {
        let h = 0;
        for (let i = 0; i < p.id.length; i++) h = (h * 31 + p.id.charCodeAt(i)) | 0;
        const mod = Math.abs(h) % 100;
        archetype = mod < 18 ? 'prodigy_early' : mod < 38 ? 'late_bloomer' : 'standard';
      }
      p.agingArchetype = archetype;
    }
    const base =
      archetype === 'prodigy_early'
        ? { cliff: 30, retire: 33 }
        : archetype === 'late_bloomer'
        ? { cliff: 34, retire: 37 }
        : archetype === 'gk_longevity'
        ? { cliff: 35, retire: 38 }
        : { cliff: 32, retire: 35 };
    const injuries = p.careerInjuries ?? 0;
    const injShift = injuries >= 3 ? 2 : injuries === 2 ? 1 : 0;
    return {
      archetype,
      cliffAge: base.cliff - injShift,
      retireAge: base.retire - injShift,
    };
  }

  private finalizeSeason(finalRank: number): void {
    const standings = this.getStandings();
    const regularRank = standings.findIndex(s => s.clubId === this.state.userClubId) + 1;
    const userRow = standings[regularRank - 1];
    const tier = this.state.currentTier ?? 7;
    const tierInfo = getLeagueTierInfo(tier);

    // 7 级联赛同步完赛 + 全金字塔守恒 3 升 3 降交接
    const { promotionStatus, newTier } = syncUserTierToPyramidAndPromoteAll(this.state, standings);
    this.state.bestTierReached = Math.min(this.state.bestTierReached ?? 7, newTier);
    this.state.stayedTierCount = promotionStatus === 'stayed' ? (this.state.stayedTierCount ?? 0) + 1 : 0;
    if (promotionStatus === 'promoted') {
      recordChronicleMoment(
        this.state,
        'pyramid_climb',
        t('lm.end.chr_promo', { s: this.state.seasonNumber, tier, rank: regularRank }),
        tier === 1 && finalRank === 1
      );
      recordChronicleMoment(
        this.state,
        'relegation_fight',
        t('lm.end.chr_underdog', { s: this.state.seasonNumber, tier: newTier }),
        true
      );
    } else if (tier === 1 && finalRank === 1) {
      recordChronicleMoment(
        this.state,
        'pyramid_climb',
        t('lm.end.chr_t1', { s: this.state.seasonNumber }),
        true
      );
    } else if (promotionStatus === 'stayed') {
      recordChronicleMoment(
        this.state,
        'relegation_fight',
        t('lm.end.chr_survive', { s: this.state.seasonNumber, tier, rank: regularRank }),
        true
      );
    }

    const rankBase =
      finalRank === 1 ? 16 :
      finalRank === 2 ? 12 :
      finalRank === 3 ? 10 :
      finalRank <= 6 ? 7 : Math.max(3, 6 - Math.floor((finalRank - 6) / 2));
    const tierScaled = Math.round(rankBase * tierInfo.metaMul);
    const promoBonus = promotionStatus === 'promoted' ? 6 : 0;
    const champBonus = tier === 1 && finalRank === 1 ? 15 : 0;
    let metaEarned = tierScaled + promoBonus + champBonus;
    if ((this.state.metaLevels?.finance ?? 0) >= 8) {
      metaEarned = Math.round(metaEarned * 1.15);
    }
    let storyBonus = 0;
    if (this.state.storyline?.id === 'underdog') {
      const next = Math.round(metaEarned * 1.25);
      storyBonus = next - metaEarned;
      metaEarned = next;
    }

    this.state.metaPointsTotal += metaEarned;
    const finLv = this.state.metaLevels?.finance ?? 0;
    const broadcastBase = Math.round((160 + Math.max(0, 14 - regularRank) * 18 + (promotionStatus === 'promoted' ? 140 : 0) + (finalRank === 1 ? 180 : 0)) * (1 + (7 - tier) * 0.25));
    const broadcastMul = finLv >= 7 ? 1.4 : finLv >= 5 ? 1.25 : 1.0;
    const interestBonus = finLv >= 6 ? Math.min(300, Math.round(this.getClubFunds() * 0.05)) : 0;
    this.addClubFunds(Math.round(broadcastBase * broadcastMul) + interestBonus);
    const top = this.getTopScorers(1)[0];
    const topAst = this.getTopAssisters(1)[0];
    const hof = this.getHallOfFame();
    hof.seasonsPlayed += 1;
    if (finalRank === 1) {
      hof.championships += 1;
      tryUnlockAchievement(this.state, 'ach_champion');
      if (hof.championships >= 2) tryUnlockAchievement(this.state, 'ach_dynasty');
    }
    if (regularRank <= 3) {
      tryUnlockAchievement(this.state, 'ach_playoffs');
    }
    if (tier === 1 || newTier === 1) {
      tryUnlockAchievement(this.state, 'ach_top_tier');
    }
    const memories = [...(this.state.seasonMemories ?? [])]
      .sort((a, b) => b.dramaScore - a.dramaScore)
      .slice(0, 3);
    hof.records.push({
      seasonNumber: this.state.seasonNumber,
      clubName: this.getUserClub().name,
      finalRank,
      regularRank,
      points: userRow?.points ?? 0,
      gf: userRow?.gf ?? 0,
      ga: userRow?.ga ?? 0,
      isChampion: finalRank === 1,
      storylineTitle: this.state.storyline?.title,
      topScorer: top ? { name: top.playerName, goals: top.goals } : null,
      tier,
      promotionStatus,
      topMemory: memories[0] ?? null,
    });

    const userClub = this.getUserClub();
    const metaLv = this.getMetaLevels();
    const clampAttr = (v: number) => Math.max(20, Math.min(99, v));

    // 计算金手套与队内赛季 MVP
    const userClubDisplayName = getClubDisplayName(userClub);
    let goldenGlove: { name: string; clubName: string; cleanSheets: number } | null = null;
    for (const c of this.state.clubs) {
      for (const gp of c.squad) {
        if (gp.role !== 'GK') continue;
        if (!goldenGlove || gp.seasonStats.cleanSheets > goldenGlove.cleanSheets) {
          goldenGlove = { name: getPlayerDisplayName(gp), clubName: getClubDisplayName(c), cleanSheets: gp.seasonStats.cleanSheets };
        }
      }
    }
    const mvpPlayer = [...userClub.squad].sort((a, b) => {
      const sa = a.seasonStats.goals * 3 + a.seasonStats.assists * 2 + a.seasonStats.cleanSheets * 2 + a.ca * 0.25;
      const sb = b.seasonStats.goals * 3 + b.seasonStats.assists * 2 + b.seasonStats.cleanSheets * 2 + b.ca * 0.25;
      return sb - sa;
    })[0];

    if (finalRank === 1) {
      this.recordTrophyWin(`league_t${tier}`, this.state.seasonNumber, userClubDisplayName, t('lm.hof.tier_champ', { s: this.state.seasonNumber, tier }));
      if (mvpPlayer) {
        this.recordTrophyWin('golden_ball', this.state.seasonNumber, userClubDisplayName, t('lm.hof.mvp_note', { name: getPlayerDisplayName(mvpPlayer) }));
      }
    }
    if (regularRank === 1) {
      this.recordTrophyWin('salver_plate', this.state.seasonNumber, userClubDisplayName, t('lm.hof.salver_pts', { pts: userRow?.points ?? 0 }));
    }
    if (top && top.clubName === userClubDisplayName && top.goals > 0) {
      this.recordTrophyWin('golden_boot', this.state.seasonNumber, userClubDisplayName, t('lm.hof.boot_note', { name: top.playerName, goals: top.goals }));
    }
    if (goldenGlove && goldenGlove.clubName === userClubDisplayName && goldenGlove.cleanSheets > 0) {
      this.recordTrophyWin('golden_glove', this.state.seasonNumber, userClubDisplayName, t('lm.hof.glove_note', { name: goldenGlove.name, cs: goldenGlove.cleanSheets }));
    }
    this.syncHallOfFameCollections();

    const roleWeightedKeys = (role: DraftPlayer['role']) => this.getRoleWeightedKeys(role);

    // 赛季末动态能力结算：全队年龄 +1 岁，老将自然衰退；按赛季目标增幅扣除「赛季中已涨步数」一次性差额补齐
    for (const p of userClub.squad) {
      const oldCa = p.ca;
      const pst = p.seasonStats;
      const seasonAge = p.age ?? 24;
      p.age = seasonAge + 1;
      const pa = p.pa ?? Math.min(96, p.ca + (p.age <= 23 ? 16 : p.age <= 27 ? 8 : 3));
      p.pa = pa;

      // 1. 出场过少（<=5场）：21岁以下新星免于倒扣，仅微幅磨合；成年球员状态下滑
      if (pst.appearances <= 5) {
        if (p.age <= 21) {
          if (p.ca < pa && (p.seasonAttrGained ?? 0) === 0) {
            for (const k of roleWeightedKeys(p.role)) {
              p.attributes[k] = clampAttr(p.attributes[k] + 1);
            }
          }
        } else {
          const drop = (metaLv.medical ?? 0) >= 4 ? 1 : 2;
          p.attributes.pace = clampAttr(p.attributes.pace - drop);
          p.attributes.stamina = clampAttr(p.attributes.stamina - drop);
          p.attributes.composure = clampAttr(p.attributes.composure - 1);
        }
      } else if (
        pst.appearances >= 12 &&
        (['ST', 'LW', 'RW', 'CAM'].includes(p.role) && pst.goals === 0 && pst.assists === 0) &&
        p.age > 23
      ) {
        // 2. 成年主力攻击手长期哑火（>=12场0球0助），状态下滑
        p.attributes.shooting = clampAttr(p.attributes.shooting - 1);
        p.attributes.composure = clampAttr(p.attributes.composure - 1);
      } else if (pst.appearances >= Math.max(6, Math.round(this.getTotalRegularRounds() * 0.30)) && p.ca < pa && p.age <= 28) {
        // 3. 赛季末差额补齐：按赛季总轮数动态折算主力门槛，出场率不足则打折
        const totalR = this.getTotalRegularRounds();
        const fullStarterApps = Math.max(10, Math.round(totalR * 0.65));
        const goodPerf = pst.goals >= Math.max(4, Math.round(totalR * 0.22)) || pst.assists >= Math.max(3, Math.round(totalR * 0.17)) || pst.cleanSheets >= Math.max(4, Math.round(totalR * 0.22));
        const tgLv = metaLv.training_ground ?? 0;
        const rawTargetGain = this.computeSeasonTargetAttrGain(p, seasonAge, goodPerf, tgLv);
        const appRatio = Math.min(1, pst.appearances / fullStarterApps);
        const discountedTarget = Math.max(1, Math.round(rawTargetGain * appRatio));
        const alreadyGained = p.seasonAttrGained ?? 0;
        const remainingGain = Math.max(0, Math.min(pa - p.ca, discountedTarget - alreadyGained));
        if (remainingGain > 0) {
          for (const k of roleWeightedKeys(p.role)) {
            p.attributes[k] = clampAttr(p.attributes[k] + remainingGain);
          }
        }
      }

      // 4. 差异化断崖式衰老（按位置/模板/伤病史决定断崖与退役年龄，保护 28~31 岁巅峰期不提前下滑）
      const profile = this.resolvePlayerAgingProfile(p);
      if (p.age >= profile.cliffAge) {
        const yearsPast = p.age - profile.cliffAge;
        const medShield = (metaLv.medical ?? 0) >= 6 ? 1 : 0;
        const physDrop = Math.max(2, (yearsPast === 0 ? 5 : 4) - medShield);
        const techDrop = Math.max(1, (yearsPast === 0 ? 2 : 3) - medShield);
        p.attributes.pace = clampAttr(p.attributes.pace - physDrop);
        p.attributes.stamina = clampAttr(p.attributes.stamina - physDrop);
        for (const k of roleWeightedKeys(p.role)) {
          p.attributes[k] = clampAttr(p.attributes[k] - techDrop);
        }
        p.ca = Math.min(pa, computeWeightedCA(p.role, p.attributes));
        p.pa = Math.min(pa, p.ca);
      } else {
        p.ca = Math.min(pa, computeWeightedCA(p.role, p.attributes));
      }
      p.marketValue = calcTransferValue(p);
      p.lastCaDelta = p.ca - oldCa;
      p.seasonGrowthXp = 0;
      p.seasonAttrGained = 0;

      const prevCareer = p.careerStats ?? { seasons: 0, appearances: 0, goals: 0, assists: 0, cleanSheets: 0, championships: 0 };
      p.careerStats = {
        seasons: prevCareer.seasons + 1,
        appearances: prevCareer.appearances + pst.appearances,
        goals: prevCareer.goals + pst.goals,
        assists: prevCareer.assists + pst.assists,
        cleanSheets: prevCareer.cleanSheets + pst.cleanSheets,
        championships: prevCareer.championships + (finalRank === 1 ? 1 : 0),
      };

      // 归档本赛季完整台账、荣誉与季末身价曲线点
      let honorMask = 0;
      if (finalRank === 1) honorMask |= BIO_HONOR.CHAMPION;
      if (top && top.clubName === userClub.name && top.playerName === p.name && top.goals > 0) honorMask |= BIO_HONOR.GOLDEN_BOOT;
      if (goldenGlove && goldenGlove.clubName === userClub.name && goldenGlove.name === p.name && goldenGlove.cleanSheets > 0) honorMask |= BIO_HONOR.GOLDEN_GLOVE;
      if (mvpPlayer && mvpPlayer.id === p.id) honorMask |= BIO_HONOR.MVP;
      if (promotionStatus === 'promoted') honorMask |= BIO_HONOR.PROMOTED;
      else if (promotionStatus === 'relegated') honorMask |= BIO_HONOR.RELEGATED;
      const avgRating = pst.ratingMatches && pst.ratingMatches > 0 ? (pst.ratingSum ?? 0) / pst.ratingMatches : 0;
      recordBioSeasonLog(this.state, p, {
        season: this.state.seasonNumber,
        tier,
        clubName: userClub.name,
        appearances: pst.appearances,
        goals: pst.goals,
        assists: pst.assists,
        cleanSheets: pst.cleanSheets,
        avgRating,
        ca: p.ca,
        marketValue: p.marketValue ?? calcTransferValue(p),
        honorMask,
      });
      recordBioValuePoint(p, this.state.seasonNumber, this.getTotalRegularRounds(), p.marketValue ?? calcTransferValue(p), p.ca, BIO_VAL_TAG.SEASON_END);
      const majorHonor = honorMask & (BIO_HONOR.CHAMPION | BIO_HONOR.GOLDEN_BOOT | BIO_HONOR.GOLDEN_GLOVE | BIO_HONOR.MVP | BIO_HONOR.PROMOTED);
      if (majorHonor > 0 && pst.appearances > 0) {
        recordBioEvent(this.state, p, this.state.seasonNumber, this.getTotalRegularRounds(), BIO_EVENT.TROPHY, userClub.name, majorHonor, tier);
      }
    }

    // 同步归档同级所有 AI 球队球员的本赛季台账与季末身价点
    for (const c of this.state.clubs) {
      if (c.isUser) continue;
      for (const ap of c.squad) {
        const ast = ap.seasonStats;
        if (!ast || ast.appearances <= 0) continue;
        const avgR = ast.ratingMatches && ast.ratingMatches > 0 ? (ast.ratingSum ?? 0) / ast.ratingMatches : 0;
        const mv = ap.marketValue ?? calcTransferValue(ap);
        recordBioSeasonLog(this.state, ap, {
          season: this.state.seasonNumber,
          tier,
          clubName: c.name,
          appearances: ast.appearances,
          goals: ast.goals,
          assists: ast.assists,
          cleanSheets: ast.cleanSheets,
          avgRating: avgR,
          ca: ap.ca,
          marketValue: mv,
        });
        recordBioValuePoint(ap, this.state.seasonNumber, this.getTotalRegularRounds(), mv, ap.ca, BIO_VAL_TAG.SEASON_END);
      }
    }

    // 同步至 40 人大名单：U21 梯队小将受青训学院庇护按位置核心属性成长 (+2~4 CA)，非 U21 枯坐板凳轻微掉状态
    const activeIds = new Set(userClub.squad.map(p => p.id));
    const roster = this.getClubRoster();
    const acaLv = metaLv.academy ?? 0;
    for (const rp of roster) {
      if (!activeIds.has(rp.id)) {
        const oldCa = rp.ca;
        rp.age = (rp.age ?? 24) + 1;
        const rPa = rp.pa ?? computeInitialPA(rp.ca, rp.age, rp.age <= 21);
        rp.pa = rPa;
        if (rp.age <= 21 && rp.ca < rPa) {
          const u21Boost = Math.min(rPa - rp.ca, 2 + (acaLv >= 8 ? 2 : acaLv >= 4 ? 1 : 0));
          for (const k of roleWeightedKeys(rp.role)) {
            rp.attributes[k] = clampAttr(rp.attributes[k] + u21Boost);
          }
          rp.ca = Math.min(rPa, computeWeightedCA(rp.role, rp.attributes));
        } else if (rp.age > 21) {
          rp.attributes.stamina = clampAttr(rp.attributes.stamina - 1);
          rp.attributes.pace = clampAttr(rp.attributes.pace - 1);
          rp.ca = Math.min(rp.pa ?? rp.ca, computeWeightedCA(rp.role, rp.attributes));
        }
        rp.marketValue = calcTransferValue(rp);
        rp.lastCaDelta = rp.ca - oldCa;
      }
    }
    for (const p of userClub.squad) {
      const idx = roster.findIndex(r => r.id === p.id);
      if (idx >= 0) {
        roster[idx] = JSON.parse(JSON.stringify(p));
      } else if (roster.length < MAX_CLUB_ROSTER) {
        roster.push(JSON.parse(JSON.stringify(p)));
      }
    }

    // 青训学院：每季末自动提拔 1 名 U19 新星入 40 人大名单（按目标联赛等级缩放CA）
    const rewardBase = 40 + (7 - newTier) * 6;
    if (metaLv.academy > 0 && roster.length < MAX_CLUB_ROSTER) {
      const minAca = rewardBase + metaLv.academy * 2;
      const maxAca = rewardBase + 10 + metaLv.academy * 3;
      const prospect = generateShuffleSet(1, minAca, maxAca)[0];
      prospect.age = 18 + Math.floor(Math.random() * 2);
      prospect.pa = Math.min(96, prospect.ca + 16 + metaLv.academy * 2);
      prospect.isNewSigning = true;
      prospect.isAcademy = true;
      prospect.formationFamiliarity = { [userClub.formation]: 82 };
      roster.push(prospect);
    }

    // 休赛期默契度微幅回落
    decayChemistryOffSeason(this.getChemistryLinks());

    // 游子归家老队长 #10 梅利纳：首季圆满落幕，传奇挂靴转任主教练并传承【老队长的怒吼】+50 Meta + 钦点衣钵传人
    let retiredLegend: SeasonSummary['retiredLegend'] = null;
    let captainSuccessor: SeasonSummary['captainSuccessor'] = null;
    const capIdx = userClub.squad.findIndex(p => p.isPrologueCaptain || p.id === 'captain_lin_feng');
    const rosterCapIdx = roster.findIndex(p => p.isPrologueCaptain || p.id === 'captain_lin_feng');
    const capEntity = capIdx >= 0 ? userClub.squad[capIdx] : rosterCapIdx >= 0 ? roster[rosterCapIdx] : null;
    if (capEntity) {
      retiredLegend = {
        name: getPlayerDisplayName(capEntity),
        age: Math.max(38, capEntity.age),
        appearances: capEntity.seasonStats.appearances,
        goals: capEntity.seasonStats.goals,
        assists: capEntity.seasonStats.assists,
        note: t('lm.end.captain_retire'),
      };
      if (capIdx >= 0) userClub.squad.splice(capIdx, 1);
      if (rosterCapIdx >= 0) roster.splice(rosterCapIdx, 1);
      userClub.starterIds = userClub.starterIds.filter(id => id !== capEntity.id);
      if (userClub.captainId === capEntity.id) userClub.captainId = undefined;
      if (this.state.rosterSelectedIds) {
        this.state.rosterSelectedIds = this.state.rosterSelectedIds.filter(id => id !== capEntity.id);
      }
      this.grantCaptainRoarCard();
      this.state.metaPointsTotal += 8;
      metaEarned += 8;
    }

    // 常规老将到期退役换血（玻璃人早退、常青树晚退，至少保留 1 名门将）
    const retiredIds = new Set<string>();
    let vetMetaBonus = 0;
    for (const p of [...userClub.squad]) {
      if (p.isPrologueCaptain || p.id === 'captain_lin_feng') continue;
      const prof = this.resolvePlayerAgingProfile(p);
      if ((p.age ?? 24) >= prof.retireAge) {
        if (p.role === 'GK' && userClub.squad.filter(x => x.role === 'GK' && !retiredIds.has(x.id)).length <= 1) {
          continue;
        }
        retiredIds.add(p.id);
        if ((p.careerStats?.appearances ?? 0) >= 10 && vetMetaBonus < 6) {
          vetMetaBonus += 2;
        }
      }
    }
    if (retiredIds.size > 0) {
      userClub.squad = userClub.squad.filter(p => !retiredIds.has(p.id));
      userClub.starterIds = userClub.starterIds.filter(id => !retiredIds.has(id));
      if (userClub.captainId && retiredIds.has(userClub.captainId)) userClub.captainId = undefined;
      for (let i = roster.length - 1; i >= 0; i--) {
        if (retiredIds.has(roster[i].id)) roster.splice(i, 1);
      }
      if (this.state.rosterSelectedIds) {
        this.state.rosterSelectedIds = this.state.rosterSelectedIds.filter(id => !retiredIds.has(id));
      }
      this.state.metaPointsTotal += vetMetaBonus;
      metaEarned += vetMetaBonus;
    }

    if (capEntity) {
      const pool = userClub.squad.length > 0 ? userClub.squad : roster;
      const u23Outfield = pool
        .filter(p => p.role !== 'GK' && (p.age ?? 24) <= 23)
        .sort((a, b) => (b.pa ?? b.ca) - (a.pa ?? a.ca) || a.age - b.age || b.ca - a.ca);
      const fallbackOutfield = pool
        .filter(p => p.role !== 'GK' && !u23Outfield.some(u => u.id === p.id))
        .sort((a, b) => a.age - b.age || (b.pa ?? b.ca) - (a.pa ?? a.ca));
      const candidates = [...u23Outfield, ...fallbackOutfield].slice(0, 4);
      if (candidates.length > 0) {
        captainSuccessor = {
          pending: true,
          captainName: getPlayerDisplayName(capEntity),
          candidateIds: candidates.map(c => c.id),
        };
      }
    }

    this.state.persistentSquad = JSON.parse(JSON.stringify(userClub.squad));
    const rewardCount = metaLv.scout >= 4 ? 4 : 3;
    this.state.seasonRewardDrafts = generateShuffleSet(rewardCount, rewardBase, rewardBase + 14);

    const jackpotMeta = finalRank <= 3 || promotionStatus === 'promoted' ? 12 : 8;
    const sl = this.state.storyline;
    const ss = this.state.seasonStoryState;
    const storyAct = ss?.act ?? 0;
    let storyEpilogue: SeasonSummary['storyEpilogue'] = null;
    if (sl) {
      const isGlory = finalRank === 1 || promotionStatus === 'promoted';
      const isSolid = !isGlory && finalRank <= Math.ceil(this.state.clubs.length / 2);
      const starName = (mvpPlayer ? getPlayerDisplayName(mvpPlayer) : undefined) ?? top?.playerName ?? t('lm.end.star_fb');
      const vetPlayer = userClub.squad.filter(p => p.age >= 28).sort((a, b) => b.ca - a.ca)[0];
      const leadVet = (vetPlayer ? getPlayerDisplayName(vetPlayer) : undefined) ?? (retiredLegend ? getPlayerDisplayName(retiredLegend) : undefined) ?? t('lm.end.vet_fb');
      const u23Player = userClub.squad.filter(p => p.age <= 23).sort((a, b) => (b.pa ?? b.ca) - (a.pa ?? a.ca))[0];
      const leadU23 = (u23Player ? getPlayerDisplayName(u23Player) : undefined) ?? starName;
      const rivalClub = sl.rivalClubId ? this.state.clubs.find(c => c.id === sl.rivalClubId) : undefined;
      const rivalName = (rivalClub ? getClubDisplayName(rivalClub) : undefined) ?? sl.rivalClubName ?? t('lm.end.rival_fb');
      const userClubDisplay = getClubDisplayName(userClub);
      const verdictBadge =
        storyAct >= 3 && isGlory ? t('lm.end.badge_epic') :
        isGlory ? t('lm.end.badge_glory') :
        storyAct >= 3 ? t('lm.end.badge_act3') :
        isSolid ? t('lm.end.badge_solid') : t('lm.end.badge_unfin');

      const headingByStory: Record<typeof sl.id, string> = {
        underdog: isGlory ? t('lm.end.head_ud_g') : isSolid ? t('lm.end.head_ud_s') : t('lm.end.head_ud_l'),
        revenge: (isGlory || ss?.rivalFirstMatchWon) ? t('lm.end.head_rev_g') : t('lm.end.head_rev_l'),
        veteran: isGlory ? t('lm.end.head_vet_g') : t('lm.end.head_vet_l'),
        wonderkid: isGlory ? t('lm.end.head_wk_g') : t('lm.end.head_wk_l'),
      };

      const verdictByStory: Record<typeof sl.id, string> = {
        underdog: isGlory
          ? t('lm.end.v_ud_g', { club: userClubDisplay, pts: userRow?.points ?? 0, gf: userRow?.gf ?? 0, rank: finalRank, star: starName })
          : isSolid
          ? t('lm.end.v_ud_s', { act: storyAct, club: userClubDisplay, rank: finalRank })
          : t('lm.end.v_ud_l', { club: userClubDisplay, rank: finalRank }),
        revenge: isGlory
          ? t('lm.end.v_rev_g', { rival: rivalName, club: userClubDisplay, rank: finalRank, pts: userRow?.points ?? 0 })
          : ss?.rivalFirstMatchWon
          ? t('lm.end.v_rev_s', { rank: finalRank, rival: rivalName })
          : t('lm.end.v_rev_l', { rival: rivalName, rank: finalRank }),
        veteran: isGlory
          ? t('lm.end.v_vet_g', { vet: leadVet, club: userClubDisplay, rank: finalRank })
          : isSolid
          ? t('lm.end.v_vet_s', { vet: leadVet, act: storyAct, rank: finalRank })
          : t('lm.end.v_vet_l', { rank: finalRank }),
        wonderkid: isGlory
          ? t('lm.end.v_wk_g', { u23: leadU23, pts: userRow?.points ?? 0, rank: finalRank, club: userClubDisplay })
          : isSolid
          ? t('lm.end.v_wk_s', { u23: leadU23, act: storyAct, rank: finalRank })
          : t('lm.end.v_wk_l', { rank: finalRank }),
      };
      storyEpilogue = {
        storylineId: sl.id,
        title: sl.title,
        act: storyAct,
        isGlory,
        epilogueHeading: headingByStory[sl.id],
        verdictBadge,
        verdictText: verdictByStory[sl.id],
        choicesSummary: (ss?.choicesMade ?? []).map(c => getStoryActChronicleSummary(sl.id, c.act, c.choiceKey, c.label)),
      };
    }

    const seasonBonusOptions: SeasonBonusOption[] = [
      {
        id: 'sb_v6_legacy',
        kind: 'v6_legacy',
        badge: t('lm.bonus.notes_badge'),
        title: t('lm.bonus.notes_title'),
        subtitle: t('lm.bonus.notes_sub', { amt: formatAmount(120) }),
      },
      {
        id: 'sb_youth_awaken',
        kind: 'youth_awaken',
        badge: t('lm.bonus.youth_badge'),
        title: t('lm.bonus.youth_title'),
        subtitle: t('lm.bonus.youth_sub'),
      },
      {
        id: 'sb_meta_jackpot',
        kind: 'meta_jackpot',
        badge: t('lm.bonus.meta_badge'),
        title: t('lm.bonus.meta_title', { pts: jackpotMeta }),
        subtitle: t('lm.bonus.meta_sub'),
      },
    ];

    const summary: SeasonSummary = {
      finalRank,
      isChampion: finalRank === 1,
      regularRank,
      points: userRow?.points ?? 0,
      gf: userRow?.gf ?? 0,
      ga: userRow?.ga ?? 0,
      metaPointsEarned: metaEarned,
      topScorer: top ? { name: top.playerName, clubName: top.clubName, goals: top.goals } : null,
      topAssister: topAst ? { name: topAst.playerName, clubName: topAst.clubName, assists: topAst.assists } : null,
      goldenGlove,
      seasonMVP: mvpPlayer
        ? {
            name: mvpPlayer.name,
            role: mvpPlayer.role,
            ca: mvpPlayer.ca,
            goals: mvpPlayer.seasonStats.goals,
            assists: mvpPlayer.seasonStats.assists,
          }
        : null,
      metaBreakdown: {
        rankBase: tierScaled,
        tierMul: tierInfo.metaMul,
        promoBonus,
        champBonus,
        storyBonus,
      },
      seasonBonusOptions,
      seasonBonusClaimedId: null,
      tier,
      tierName: tierInfo.name,
      promotionStatus,
      newTier,
      memories,
      retiredLegend,
      captainSuccessor,
      storyEpilogue,
    };

    this.completeAllActiveScoutMissions();
    this.state.lastSummary = summary;
    this.state.phase = 'SEASON_END';
    this.state.seasonPrivateTrainedIds = [];
    this.state.seasonClubTrainCount = 0;
    advanceWorldOffSeason(this.state);
    this.advanceYouthAcademyEndSeason();
    this.state.transferMarket = null;
    this.getTransferMarketState();
  }

  public selectCaptainSuccessor(playerId: string): { ok: boolean; playerName?: string; grantedTrait?: string; reason?: string } {
    const sum = this.state.lastSummary;
    if (this.state.phase !== 'SEASON_END' || !sum?.captainSuccessor) {
      return { ok: false, reason: t('lm.succ.err_none') };
    }
    if (!sum.captainSuccessor.pending) {
      return { ok: false, reason: t('lm.succ.err_done') };
    }
    const club = this.getUserClub();
    const roster = this.getClubRoster();
    const target = club.squad.find(p => p.id === playerId) ?? roster.find(p => p.id === playerId);
    if (!target) {
      return { ok: false, reason: t('lm.succ.err_not_found') };
    }
    const clampAttr = (v: number) => Math.max(20, Math.min(99, v));
    const applyInheritance = (p: DraftPlayer, grantedTrait: string) => {
      p.attributes.passing = clampAttr(p.attributes.passing + 3);
      p.attributes.composure = clampAttr(p.attributes.composure + 3);
      if (p.role === 'CB' || p.role === 'LB' || p.role === 'RB' || p.role === 'LWB' || p.role === 'RWB' || p.role === 'CDM') {
        p.attributes.defending = clampAttr(p.attributes.defending + 3);
      } else if (p.role === 'GK') {
        p.attributes.goalkeeping = clampAttr(p.attributes.goalkeeping + 3);
      } else {
        p.attributes.shooting = clampAttr(p.attributes.shooting + 3);
      }
      p.pa = Math.min(99, Math.max(p.pa ?? p.ca + 4, p.ca + 5));
      p.ca = Math.min(p.pa, computeWeightedCA(p.role, p.attributes));
      p.goldTraits = Array.from(new Set([...(p.goldTraits ?? []), grantedTrait]));
      p.traits = Array.from(new Set([...(p.traits ?? []), grantedTrait]));
      p.isCaptainSuccessor = true;
    };
    const existingGold = new Set(target.goldTraits ?? []);
    const grantedTrait = !existingGold.has(TRAIT_ID.BIG_GAME) ? TRAIT_ID.BIG_GAME : !existingGold.has(TRAIT_ID.LONG_SHOT) ? TRAIT_ID.LONG_SHOT : TRAIT_ID.PITCH_LEADER;
    const inSquad = club.squad.find(p => p.id === playerId);
    if (inSquad) applyInheritance(inSquad, grantedTrait);
    const inRoster = roster.find(p => p.id === playerId);
    if (inRoster) applyInheritance(inRoster, grantedTrait);
    if (this.state.persistentSquad) {
      const inPersist = this.state.persistentSquad.find(p => p.id === playerId);
      if (inPersist) applyInheritance(inPersist, grantedTrait);
    }
    sum.captainSuccessor = {
      ...sum.captainSuccessor,
      pending: false,
      chosenPlayerId: target.id,
      chosenPlayerName: target.name,
      grantedTrait,
      note: t('lm.succ.note', { name: target.name, cap: sum.captainSuccessor.captainName, trait: tTrait(grantedTrait) }),
    };
    return { ok: true, playerName: target.name, grantedTrait };
  }

  public pickSeasonBonusReward(optionId: string): { ok: boolean; summary?: string; reason?: string } {
    const sum = this.state.lastSummary;
    if (this.state.phase !== 'SEASON_END' || !sum) {
      return { ok: false, reason: t('lm.roster.err_not_end') };
    }
    if (sum.seasonBonusClaimedId) {
      return { ok: false, reason: t('lm.bonus.err_claimed') };
    }
    const opt = sum.seasonBonusOptions?.find(o => o.id === optionId);
    if (!opt) return { ok: false, reason: t('lm.bonus.err_opt') };

    const club = this.getUserClub();
    const roster = this.getClubRoster();
    const clampAttr = (v: number) => Math.max(20, Math.min(99, v));

    if (opt.kind === 'v6_legacy') {
      this.state.metaPointsTotal += 6;
      this.addClubFunds(120);
      sum.seasonBonusSummary = t('lm.bonus.sum_notes', { amt: formatAmount(120) });
    } else if (opt.kind === 'command_pack') {
      this.state.metaPointsTotal += 6;
      this.addClubFunds(120);
      sum.seasonBonusSummary = t('lm.bonus.sum_notes', { amt: formatAmount(120) });
    } else if (opt.kind === 'youth_awaken') {
      const youths = club.squad.filter(p => p.age <= 24);
      if (youths.length > 0) {
        for (const p of youths) {
          p.pa = Math.min(99, (p.pa ?? p.ca + 6) + 4);
          p.attributes.passing = clampAttr(p.attributes.passing + 2);
          p.attributes.shooting = clampAttr(p.attributes.shooting + 2);
          p.attributes.defending = clampAttr(p.attributes.defending + 2);
          p.ca = Math.min(p.pa ?? p.ca, computeWeightedCA(p.role, p.attributes));
          const rIdx = roster.findIndex(r => r.id === p.id);
          if (rIdx >= 0) roster[rIdx] = JSON.parse(JSON.stringify(p));
        }
        sum.seasonBonusSummary = t('lm.bonus.sum_youth', { n: youths.length });
      } else {
        for (const p of club.squad) {
          p.attributes.composure = clampAttr(p.attributes.composure + 2);
          p.ca = Math.min(p.pa ?? p.ca, computeWeightedCA(p.role, p.attributes));
        }
        sum.seasonBonusSummary = t('lm.bonus.sum_vet');
      }
      this.state.persistentSquad = JSON.parse(JSON.stringify(club.squad));
    } else {
      const jackpotMeta = sum.finalRank <= 3 || sum.promotionStatus === 'promoted' ? 12 : 8;
      this.state.metaPointsTotal += jackpotMeta;
      sum.seasonBonusSummary = t('lm.bonus.sum_meta', { pts: jackpotMeta });
    }

    sum.seasonBonusClaimedId = opt.id;
    return { ok: true, summary: sum.seasonBonusSummary };
  }

  // ==================== 6. 青训试训池（迷雾球探/自然成长/超19岁解约）与转会市场 ====================

  public getYouthAcademyState(): YouthAcademyState {
    const meta = this.getMetaLevels();
    const seasonNum = this.state.seasonNumber ?? 1;
    const tier = this.state.currentTier ?? 7;
    const acaLv = meta.academy ?? 0;
    const scoutLv = meta.scout ?? 0;
    if (!this.state.youthAcademy) {
      const cands = this.generateYouthPool(acaLv, tier, scoutLv, 6);
      this.state.youthAcademy = {
        seasonNumber: seasonNum,
        freeRefreshesLeft: 1 + (acaLv >= 3 ? 3 : acaLv >= 2 ? 2 : acaLv >= 1 ? 1 : 0),
        paidRefreshesUsed: 0,
        candidates: cands,
        overseasPackUsed: false,
      };
    }
    return this.state.youthAcademy;
  }

  public getYouthTargetConfig(): YouthAcademyTargetConfig {
    const ya = this.getYouthAcademyState();
    if (!ya.targetConfig) {
      ya.targetConfig = { positionGroup: 'ALL', formation: 'AUTO', style: 'AUTO' };
    }
    return ya.targetConfig;
  }

  public setYouthTargetConfig(patch: Partial<YouthAcademyTargetConfig>): YouthAcademyTargetConfig {
    const ya = this.getYouthAcademyState();
    const cur = ya.targetConfig ?? { positionGroup: 'ALL', formation: 'AUTO', style: 'AUTO' };
    ya.targetConfig = { ...cur, ...patch };
    return ya.targetConfig;
  }

  private resolveYouthTarget(cfg?: YouthAcademyTargetConfig): {
    allowedRoles: DraftPlayer['role'][];
    resolvedFormation: FormationName;
    resolvedStyle: TacticalStyle;
  } {
    const uc = this.getUserClub();
    const effective = cfg ?? this.state.youthAcademy?.targetConfig ?? { positionGroup: 'ALL', formation: 'AUTO', style: 'AUTO' };
    const resolvedFormation: FormationName = effective.formation === 'AUTO' ? uc.formation : effective.formation;
    const resolvedStyle: TacticalStyle = effective.style === 'AUTO' ? uc.style : effective.style;
    const formRoles = Array.from(new Set((FORMATIONS[resolvedFormation] ?? FORMATIONS['4-4-2']).map(s => s.role)));

    const groupMap: Record<'GK' | 'DEF' | 'MID' | 'ATT', DraftPlayer['role'][]> = {
      GK: ['GK'],
      DEF: ['CB', 'LB', 'RB', 'LWB', 'RWB'],
      MID: ['CDM', 'CM', 'CAM', 'LM', 'RM'],
      ATT: ['LW', 'RW', 'ST'],
    };

    if (effective.positionGroup === 'ALL') {
      return { allowedRoles: formRoles, resolvedFormation, resolvedStyle };
    }
    const groupRoles = groupMap[effective.positionGroup];
    const intersected = formRoles.filter(r => groupRoles.includes(r));
    return {
      allowedRoles: intersected.length > 0 ? intersected : groupRoles,
      resolvedFormation,
      resolvedStyle,
    };
  }

  private generateYouthPool(acaLv: number, tier: number, scoutLv: number, count = 6): DraftPlayer[] {
    const caps = getTierProgressionCaps(tier);
    const regionalSlots = acaLv >= 5 ? 3 : acaLv >= 2 ? 2 : 1;
    const target = this.resolveYouthTarget();
    const list: DraftPlayer[] = [];
    for (let i = 0; i < count; i++) {
      const ticketTier = i < regionalSlots ? 'regional' : 'local';
      const p = generateYouthProspect(acaLv, tier, scoutLv, acaLv >= 2 ? 1 : 0, ticketTier, {
        allowedRoles: target.allowedRoles,
        targetStyle: target.resolvedStyle,
      });
      if (acaLv >= 6 && (p.traits?.length ?? 0) === 0) {
        p.traits = [TRAIT_ID.METRONOME];
        p.silverTraits = [TRAIT_ID.METRONOME];
      }
      if (acaLv >= 7 && i === 0) {
        const minGolden = Math.min(caps.rarePaCap, caps.regularPaCap + (acaLv >= 8 ? 4 : 2));
        p.pa = Math.min(caps.rarePaCap, Math.max(p.pa ?? caps.regularPaCap, minGolden));
        p.youthRarity = p.pa >= caps.rarePaCap - 2 ? 'prismatic' : 'gold';
        p.marketValue = calcTransferValue(p);
        if (p.scoutFogLevel === 2) { p.paEstMin = p.pa; p.paEstMax = p.pa; }
      }
      list.push(p);
    }
    return list;
  }

  /**
   * 冬窗（第 17 轮后）青训自然成长：在训小妖 CA +1~2，迷雾自动提升 1 级 (0->1 / 1->2)，并补招至 6 人
   */
  public advanceYouthAcademyMidSeason(): void {
    const ya = this.getYouthAcademyState();
    const meta = this.getMetaLevels();
    const acaLv = meta.academy ?? 0;
    const scoutLv = meta.scout ?? 0;
    const tier = this.state.currentTier ?? 7;
    const clampAttr = (v: number) => Math.min(99, v);

    for (const p of ya.candidates) {
      const pa = p.pa ?? computeInitialPA(p.ca, p.age, true);
      p.pa = pa;
      if (p.ca < pa) {
        const gain = 1 + (acaLv >= 5 ? 1 : 0);
        if (p.role === 'GK') {
          p.attributes.goalkeeping = clampAttr(p.attributes.goalkeeping + gain);
          p.attributes.positioning = clampAttr(p.attributes.positioning + 1);
        } else {
          p.attributes.passing = clampAttr(p.attributes.passing + gain);
          p.attributes.dribbling = clampAttr(p.attributes.dribbling + gain);
          p.attributes.composure = clampAttr(p.attributes.composure + 1);
        }
        p.ca = Math.min(pa, computeWeightedCA(p.role, p.attributes));
        p.marketValue = calcTransferValue(p);
      }
      const curFog = p.scoutFogLevel ?? 0;
      if (curFog < 2) {
        const nextFog = (curFog + 1) as 1 | 2;
        p.scoutFogLevel = nextFog;
        if (nextFog === 1) {
          p.paEstMin = Math.max(p.ca, pa - 4);
          p.paEstMax = Math.min(99, pa + 4);
        } else {
          p.paEstMin = pa;
          p.paEstMax = pa;
        }
      }
    }

    if (ya.candidates.length < 6) {
      const need = 6 - ya.candidates.length;
      ya.candidates.push(...this.generateYouthPool(acaLv, tier, scoutLv, need));
    }
    ya.freeRefreshesLeft = Math.max(ya.freeRefreshesLeft, 1);
  }

  /**
   * 赛季末青训结算：在训小妖年龄 +1、CA 自然成长 +1~3、迷雾升至 Lv.2，超过 19 岁自动解约离队，补招 16~18 岁新秀至 6 人
   */
  public advanceYouthAcademyEndSeason(): { releasedNames: string[] } {
    const ya = this.getYouthAcademyState();
    const meta = this.getMetaLevels();
    const acaLv = meta.academy ?? 0;
    const scoutLv = meta.scout ?? 0;
    const tier = this.state.currentTier ?? 7;
    const clampAttr = (v: number) => Math.min(99, v);

    const releasedNames: string[] = [];
    const kept: DraftPlayer[] = [];
    for (const p of ya.candidates) {
      p.age = (p.age ?? 17) + 1;
      if (p.age > 19) {
        releasedNames.push(p.name);
        continue;
      }
      const pa = p.pa ?? computeInitialPA(p.ca, p.age, true);
      p.pa = pa;
      if (p.ca < pa) {
        const gain = 1 + (acaLv >= 6 ? 2 : acaLv >= 3 ? 1 : 0);
        if (p.role === 'GK') {
          p.attributes.goalkeeping = clampAttr(p.attributes.goalkeeping + gain);
          p.attributes.positioning = clampAttr(p.attributes.positioning + 1);
        } else {
          p.attributes.passing = clampAttr(p.attributes.passing + gain);
          p.attributes.dribbling = clampAttr(p.attributes.dribbling + gain);
          p.attributes.shooting = clampAttr(p.attributes.shooting + 1);
          p.attributes.composure = clampAttr(p.attributes.composure + 1);
        }
        p.ca = Math.min(pa, computeWeightedCA(p.role, p.attributes));
        p.marketValue = calcTransferValue(p);
      }
      p.scoutFogLevel = 2;
      p.paEstMin = pa;
      p.paEstMax = pa;
      kept.push(p);
    }

    if (kept.length < 6) {
      kept.push(...this.generateYouthPool(acaLv, tier, scoutLv, 6 - kept.length));
    }
    ya.candidates = kept;
    ya.seasonNumber = (this.state.seasonNumber ?? 1) + 1;
    ya.freeRefreshesLeft = 1 + (acaLv >= 3 ? 3 : acaLv >= 2 ? 2 : acaLv >= 1 ? 1 : 0);
    ya.paidRefreshesUsed = 0;
    ya.overseasPackUsed = false;
    return { releasedNames };
  }

  public rerollYouthProspects(paid = false): { ok: boolean; cost?: number; reason?: string } {
    const win = this.getTransferWindowState();
    if (!win.isOpen) return { ok: false, reason: t('lm.ya.err_closed_refresh', { label: win.label }) };
    const ya = this.getYouthAcademyState();
    const meta = this.getMetaLevels();
    const acaLv = meta.academy ?? 0;
    const scoutLv = meta.scout ?? 0;
    const tier = this.state.currentTier ?? 7;
    if (!paid && ya.freeRefreshesLeft > 0) {
      ya.freeRefreshesLeft -= 1;
      ya.candidates = this.generateYouthPool(acaLv, tier, scoutLv, 6);
      return { ok: true, cost: 0 };
    }
    const rawCost = 60 * Math.pow(2, ya.paidRefreshesUsed);
    const discount = scoutLv >= 8 ? 0.5 : scoutLv >= 5 ? 0.65 : scoutLv >= 4 ? 0.8 : 1.0;
    const cost = Math.round(rawCost * discount);
    if (!this.spendClubFunds(cost)) {
      return { ok: false, reason: t('lm.ya.err_funds', { amt: formatAmount(cost) }) };
    }
    ya.paidRefreshesUsed += 1;
    ya.candidates = this.generateYouthPool(acaLv, tier, scoutLv, 6);
    return { ok: true, cost };
  }

  public scoutYouthProspect(playerId: string): { ok: boolean; newLevel?: number; cost?: number; reason?: string } {
    const ya = this.getYouthAcademyState();
    const p = ya.candidates.find(c => c.id === playerId);
    if (!p) return { ok: false, reason: t('lm.ya.err_not_found') };
    const cur = p.scoutFogLevel ?? 0;
    if (cur >= 2) return { ok: false, reason: t('lm.ya.err_max_scout') };
    const scoutLv = this.getMetaLevels().scout ?? 0;
    const baseCost = cur === 0 ? 35 : 75;
    const discount = scoutLv >= 8 ? 0.5 : scoutLv >= 5 ? 0.65 : scoutLv >= 4 ? 0.8 : 1.0;
    const cost = Math.round(baseCost * discount);
    if (!this.spendClubFunds(cost)) {
      return { ok: false, reason: t('lm.ya.err_scout_funds', { amt: formatAmount(cost) }) };
    }
    const nextLv = (cur + 1) as 1 | 2;
    p.scoutFogLevel = nextLv;
    const pa = p.pa ?? computeInitialPA(p.ca, p.age, true);
    p.pa = pa;
    if (nextLv === 1) {
      const spread = scoutLv >= 7 ? 3 : 5;
      p.paEstMin = Math.max(p.ca, pa - Math.floor(Math.random() * spread + 1));
      p.paEstMax = Math.min(99, pa + Math.floor(Math.random() * spread + 1));
    } else {
      p.paEstMin = pa;
      p.paEstMax = pa;
    }
    return { ok: true, newLevel: nextLv, cost };
  }

  public scratchYouthCard(
    playerId: string,
    pct = 100
  ): { ok: boolean; revealed?: boolean; player?: DraftPlayer; rarity?: DraftPlayer['youthRarity']; reason?: string } {
    const ya = this.getYouthAcademyState();
    const p = ya.candidates.find(c => c.id === playerId);
    if (!p) return { ok: false, reason: t('lm.ya.err_not_found') };
    if (p.youthScratched) {
      return { ok: true, revealed: false, player: p, rarity: p.youthRarity ?? 'silver' };
    }
    const nextPct = Math.max(p.youthScratchPct ?? 0, Math.min(100, Math.round(pct)));
    p.youthScratchPct = nextPct;
    if (nextPct >= 55) {
      p.youthScratched = true;
      p.youthScratchPct = 100;
      if ((p.scoutFogLevel ?? 0) < 1) {
        p.scoutFogLevel = 1;
        const pa = p.pa ?? computeInitialPA(p.ca, p.age, true, this.state.currentTier ?? 7);
        const caps = getTierProgressionCaps(this.state.currentTier ?? 7);
        const spread = (this.getMetaLevels().scout ?? 0) >= 5 ? 3 : 5;
        p.paEstMin = Math.max(p.ca, pa - spread);
        p.paEstMax = Math.min(caps.rarePaCap, pa + spread);
      }
      return { ok: true, revealed: true, player: p, rarity: p.youthRarity ?? 'silver' };
    }
    return { ok: true, revealed: false, player: p, rarity: p.youthRarity ?? 'silver' };
  }

  public scratchAllYouthCards(): { ok: boolean; count: number; bestRarity?: DraftPlayer['youthRarity'] } {
    const ya = this.getYouthAcademyState();
    const rank: Record<string, number> = { bronze: 1, silver: 2, gold: 3, prismatic: 4 };
    let count = 0;
    let best: DraftPlayer['youthRarity'] = 'bronze';
    for (const p of ya.candidates) {
      if (!p.youthScratched) {
        const res = this.scratchYouthCard(p.id, 100);
        if (res.revealed) {
          count++;
          const r = res.rarity ?? 'silver';
          if ((rank[r] ?? 0) > (rank[best ?? 'bronze'] ?? 0)) best = r;
        }
      }
    }
    return { ok: true, count, bestRarity: count > 0 ? best : undefined };
  }

  public getYouthCompensationFee(p: DraftPlayer): number {
    const rarityMul = p.youthRarity === 'prismatic' ? 1.85 : p.youthRarity === 'gold' ? 1.35 : p.youthRarity === 'silver' ? 1.0 : 0.72;
    const base = Math.max(18, Math.round((p.ca - 30) * 1.6 + Math.max(0, (p.pa ?? p.ca) - p.ca) * 1.1));
    return Math.max(15, Math.round(base * rarityMul));
  }

  public sellYouthProspect(_playerId: string): { ok: boolean; revenue?: number; playerName?: string; reason?: string } {
    return { ok: false, reason: t('lm.ya.err_no_direct_sell') };
  }

  public signYouthProspect(playerId: string): { ok: boolean; player?: DraftPlayer; cost?: number; reason?: string } {
    const win = this.getTransferWindowState();
    if (!win.isOpen) return { ok: false, reason: t('lm.ya.err_closed_sign', { label: win.label }) };
    const ya = this.getYouthAcademyState();
    const idx = ya.candidates.findIndex(c => c.id === playerId);
    if (idx < 0) return { ok: false, reason: t('lm.ya.err_no_player') };
    const roster = this.getClubRoster();
    if (roster.length >= MAX_CLUB_ROSTER) {
      return { ok: false, reason: t('lm.roster.err_cap_full', { max: MAX_CLUB_ROSTER }) };
    }
    const p = ya.candidates[idx];
    const acaLv = this.getMetaLevels().academy ?? 0;
    const tgLv = this.getMetaLevels().training_ground ?? 0;
    const feeMul = acaLv >= 5 ? 0.75 : acaLv >= 3 ? 0.85 : 1.0;
    const signCost = Math.round(Math.max(25, (p.ca - 32) * 2.4) * feeMul);
    if (!this.spendClubFunds(signCost)) {
      return { ok: false, reason: t('lm.ya.err_sign_funds', { amt: formatAmount(signCost) }) };
    }
    ya.candidates.splice(idx, 1);
    p.youthScratched = true;
    p.youthScratchPct = 100;
    p.scoutFogLevel = 2;
    p.paEstMin = p.pa;
    p.paEstMax = p.pa;
    p.isNewSigning = true;
    p.isAcademy = true;
    const uc = this.getUserClub();
    const { resolvedFormation } = this.resolveYouthTarget();
    const initFam = 65 + (tgLv >= 7 ? 25 : tgLv >= 5 ? 10 : 0);
    p.formationFamiliarity = {
      [uc.formation]: Math.min(95, initFam),
      [resolvedFormation]: Math.min(95, initFam + 10),
    };
    ensurePlayerBioSeeded(this.state, p, uc.name, 'academy', signCost);
    roster.push(JSON.parse(JSON.stringify(p)));
    if (this.state.phase === 'SUMMER_WINDOW' || this.state.phase === 'WINTER_WINDOW') {
      this.syncWindowRosterToClub();
    }
    return { ok: true, player: p, cost: signCost };
  }

  // ==================== 5B. 联赛球探迷雾 & 3 轮延时球探考察 ====================

  public getClubIntelFamiliarity(clubId: string): number {
    if (clubId === this.state.userClubId) return 100;
    return this.state.opponentIntel?.[clubId]?.familiarity ?? 0;
  }

  public getClubScoutFogLevel(clubId: string, player?: DraftPlayer): 0 | 1 | 2 {
    if (clubId === this.state.userClubId || player?.formerUserClub) return 2;
    if (player && (this.state.decryptedPlayerIds ?? []).includes(player.id)) return 2;
    const fam = this.getClubIntelFamiliarity(clubId);
    const scoutLv = this.getMetaLevels().scout ?? 0;
    const sameTier = this.state.clubs.some(c => c.id === clubId);
    if (fam >= 70 || (sameTier && scoutLv >= 8)) return 2;
    if (fam >= 30 || (sameTier && scoutLv >= 4)) return 1;
    return 0;
  }

  /** 基于 player.id 的确定性 PA 模糊区间（避免切页渲染跳动泄密） */
  public getFoggedPaRange(player: DraftPlayer): { min: number; max: number } {
    const ca = player.ca;
    const pa = Math.max(ca, player.pa ?? ca);
    let h = 0;
    for (let i = 0; i < player.id.length; i++) {
      h = ((h * 31) + player.id.charCodeAt(i)) | 0;
    }
    const shift = (Math.abs(h) % 5) - 2; // -2..+2 稳定偏移
    const min = Math.max(ca, pa - 6 + shift);
    const max = Math.min(99, Math.max(min + 2, pa + 6 + shift));
    return { min, max };
  }

  public getMaxScoutMissions(): number {
    const scoutLv = this.getMetaLevels().scout ?? 0;
    return scoutLv >= 8 ? 3 : scoutLv >= 4 ? 2 : 1;
  }

  public getScoutMissionDuration(): number {
    const scoutLv = this.getMetaLevels().scout ?? 0;
    return scoutLv >= 6 ? 2 : 3;
  }

  public getActiveScoutMissions(): ScoutClubMission[] {
    return this.state.activeScoutMissions ?? [];
  }

  public getClubScoutMission(clubId: string): ScoutClubMission | undefined {
    return (this.state.activeScoutMissions ?? []).find(m => m.clubId === clubId);
  }

  public consumeLastScoutMissionNotice(): string | null {
    const msg = this.state.lastScoutMissionNotice ?? null;
    this.state.lastScoutMissionNotice = null;
    return msg;
  }

  public getScoutClubCost(clubId: string, clubTier?: number): number {
    const curTier = this.state.currentTier ?? 7;
    const targetTier = clubTier ?? curTier;
    const scoutLv = this.getMetaLevels().scout ?? 0;
    const scoutDiscount = scoutLv >= 8 ? 0.5 : scoutLv >= 5 ? 0.65 : scoutLv >= 4 ? 0.8 : 1.0;
    const fam = this.getClubIntelFamiliarity(clubId);
    const repeatDiscount = fam >= 50 ? 0.7 : 1.0;
    const base = 35 + Math.max(0, curTier - targetTier) * 8;
    return Math.max(12, Math.round(base * scoutDiscount * repeatDiscount));
  }

  private applyScoutFamiliarityGain(clubId: string, gain: number): number {
    const rec = getOpponentIntelRecord(this.state, clubId);
    rec.familiarity = Math.min(100, (rec.familiarity ?? 0) + gain);
    if (this.state.interMatchPrep?.matchupIntel?.oppClubId === clubId) {
      this.state.interMatchPrep.matchupIntel.familiarity = rec.familiarity;
    }
    return rec.familiarity;
  }

  public scoutLeagueClub(
    clubId: string,
    clubTier?: number
  ): { ok: boolean; immediate?: boolean; familiarity?: number; roundsLeft?: number; cost?: number; message?: string; reason?: string } {
    if (clubId === this.state.userClubId) {
      return { ok: false, reason: t('lm.scout.club_err_self') };
    }
    const fam = this.getClubIntelFamiliarity(clubId);
    if (fam >= 100) {
      return { ok: false, reason: t('lm.scout.club_err_max') };
    }
    const existing = this.getClubScoutMission(clubId);
    if (existing) {
      return { ok: false, reason: t('lm.scout.mission_err_active', { rounds: existing.roundsLeft }) };
    }
    const isWindow = this.state.phase === 'SUMMER_WINDOW' || this.state.phase === 'WINTER_WINDOW';
    const missions = this.state.activeScoutMissions ?? [];
    const maxSlots = this.getMaxScoutMissions();
    if (!isWindow && missions.length >= maxSlots) {
      return { ok: false, reason: t('lm.scout.mission_err_slots', { cur: missions.length, max: maxSlots }) };
    }
    const cost = this.getScoutClubCost(clubId, clubTier);
    if (!this.spendClubFunds(cost)) {
      return { ok: false, reason: t('lm.scout.club_err_funds', { amt: formatAmount(cost) }) };
    }

    let clubName = clubId;
    const liveClub = this.state.clubs.find(c => c.id === clubId);
    if (liveClub) {
      clubName = getClubDisplayName(liveClub);
    } else if (this.state.leaguePyramid) {
      for (const list of Object.values(this.state.leaguePyramid)) {
        const hit = list.find(e => e.id === clubId);
        if (hit) {
          clubName = getClubDisplayName(hit);
          break;
        }
      }
    }

    const gain = 40;
    if (isWindow) {
      const nextFam = this.applyScoutFamiliarityGain(clubId, gain);
      const msg = t('lm.scout.club_ok', { club: clubName, fam: nextFam });
      return { ok: true, immediate: true, familiarity: nextFam, cost, message: msg };
    }

    const duration = this.getScoutMissionDuration();
    this.state.activeScoutMissions = [...missions, {
      clubId,
      clubName,
      clubTier: clubTier ?? (this.state.currentTier ?? 7),
      roundsLeft: duration,
      gain,
    }];
    const msg = t('lm.scout.mission_dispatched', { club: clubName, rounds: duration });
    return { ok: true, immediate: false, roundsLeft: duration, cost, message: msg };
  }

  private tickScoutMissions(): void {
    const missions = this.state.activeScoutMissions ?? [];
    if (missions.length === 0) return;
    const remaining: ScoutClubMission[] = [];
    const doneNotices: string[] = [];
    for (const m of missions) {
      const left = m.roundsLeft - 1;
      if (left <= 0) {
        const nextFam = this.applyScoutFamiliarityGain(m.clubId, m.gain);
        doneNotices.push(t('lm.scout.mission_done', { club: m.clubName, fam: nextFam }));
      } else {
        remaining.push({ ...m, roundsLeft: left });
      }
    }
    this.state.activeScoutMissions = remaining;
    if (doneNotices.length > 0) {
      this.state.lastScoutMissionNotice = doneNotices[doneNotices.length - 1];
    }
  }

  private completeAllActiveScoutMissions(): void {
    const missions = this.state.activeScoutMissions ?? [];
    if (missions.length === 0) return;
    for (const m of missions) {
      this.applyScoutFamiliarityGain(m.clubId, m.gain);
    }
    this.state.activeScoutMissions = [];
  }

  // ==================== 6. 真实世界转会市场 × 3 轮谈判 × 租借 ====================

  private buildRealWorldTransferPool(tier: number, shelfSize: number, trLv: number, scoutLv: number): DraftPlayer[] {
    ensureWorldPyramidIntegrity(this.state);
    const caps = getTierProgressionCaps(tier);
    const rosterIds = new Set(this.getClubRoster().map(p => p.id));
    for (const p of this.getUserClub().squad) rosterIds.add(p.id);
    const picked: DraftPlayer[] = [];
    const pickedIds = new Set<string>();

    const wrapCandidate = (
      src: DraftPlayer,
      club: ClubDirectoryEntry,
      clubTier: number,
      tag: DraftPlayer['marketTag']
    ): DraftPlayer => {
      const copy: DraftPlayer = JSON.parse(JSON.stringify(src));
      copy.sourceClubId = club.id;
      copy.sourceClubName = getClubDisplayName(club);
      copy.sourceClubTier = clubTier;
      copy.marketTag = tag;
      copy.pa = copy.pa ?? computeInitialPA(copy.ca, copy.age, copy.age <= 19, clubTier);
      const fog = this.getClubScoutFogLevel(club.id, copy);
      copy.scoutFogLevel = fog;
      if (fog >= 2) {
        copy.paEstMin = copy.pa;
        copy.paEstMax = copy.pa;
      } else {
        const rng = this.getFoggedPaRange(copy);
        copy.paEstMin = rng.min;
        copy.paEstMax = rng.max;
      }
      copy.marketValue = copy.marketValue ?? calcTransferValue(copy);
      return copy;
    };

    const collectFromTier = (tNum: number) =>
      getWorldTierEntries(this.state, tNum).filter(e => e.id !== this.state.userClubId && (e.squad?.length ?? 0) > 12);

    const isEligible = (p: DraftPlayer) =>
      !p.retiringAfterSeason &&
      p.id !== CHEN_XIAOYU_ID &&
      !rosterIds.has(p.id) &&
      !pickedIds.has(p.id);

    const shuffleArr = <T,>(arr: T[]): T[] => {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };

    // 1. 降级抛售（本级中上赛季刚降级的球队主力，最多 2 人）
    const relegatedCands: Array<{ p: DraftPlayer; c: ClubDirectoryEntry; t: number }> = [];
    for (const c of collectFromTier(tier)) {
      if (c.lastSeasonTier !== undefined && c.lastSeasonTier < tier) {
        const top = [...(c.squad ?? [])].filter(isEligible).sort((a, b) => b.ca - a.ca).slice(0, 6);
        for (const p of top) relegatedCands.push({ p, c, t: tier });
      }
    }
    for (const item of shuffleArr(relegatedCands).slice(0, 2)) {
      if (picked.length >= shelfSize) break;
      pickedIds.add(item.p.id);
      picked.push(wrapCandidate(item.p, item.c, item.t, 'relegated_sale'));
    }

    // 2. 上级可租借 U21（tier-2 ~ tier-1 中 age <= 21 且非前 11 CA，最多 3 人）
    const u21Cands: Array<{ p: DraftPlayer; c: ClubDirectoryEntry; t: number }> = [];
    for (let up = Math.max(1, tier - 2); up <= Math.max(1, tier - 1); up++) {
      if (up === tier) continue;
      for (const c of collectFromTier(up)) {
        const sorted = [...(c.squad ?? [])].sort((a, b) => b.ca - a.ca);
        const top11 = new Set(sorted.slice(0, 11).map(x => x.id));
        for (const p of sorted) {
          if (p.age <= 21 && !top11.has(p.id) && isEligible(p)) {
            u21Cands.push({ p, c, t: up });
          }
        }
      }
    }
    for (const item of shuffleArr(u21Cands).slice(0, 3)) {
      if (picked.length >= shelfSize) break;
      pickedIds.add(item.p.id);
      picked.push(wrapCandidate(item.p, item.c, item.t, 'u21_loan'));
    }

    // 3. 合同年折价（同级或下 1 级中 age >= 24 主力，最多 3 人）
    const contractCands: Array<{ p: DraftPlayer; c: ClubDirectoryEntry; t: number }> = [];
    for (const tNum of [tier, Math.min(7, tier + 1)]) {
      for (const c of collectFromTier(tNum)) {
        const top = [...(c.squad ?? [])].filter(p => p.age >= 24 && isEligible(p)).sort((a, b) => b.ca - a.ca).slice(0, 8);
        for (const p of top) contractCands.push({ p, c, t: tNum });
      }
    }
    for (const item of shuffleArr(contractCands).slice(0, 3)) {
      if (picked.length >= shelfSize) break;
      pickedIds.add(item.p.id);
      picked.push(wrapCandidate(item.p, item.c, item.t, 'contract_year'));
    }

    // 4. 联赛即战力（同级及相邻级别常规主力/轮换，补足货架）
    const regCands: Array<{ p: DraftPlayer; c: ClubDirectoryEntry; t: number }> = [];
    const tierSpan = Array.from(new Set([tier, Math.max(1, tier - 1), Math.min(7, tier + 1)]));
    for (const tNum of tierSpan) {
      for (const c of collectFromTier(tNum)) {
        for (const p of (c.squad ?? [])) {
          if (isEligible(p)) regCands.push({ p, c, t: tNum });
        }
      }
    }
    for (const item of shuffleArr(regCands)) {
      if (picked.length >= shelfSize) break;
      pickedIds.add(item.p.id);
      picked.push(wrapCandidate(item.p, item.c, item.t, 'tier_starter'));
    }

    // 兜底补齐
    if (picked.length < shelfSize) {
      const need = shelfSize - picked.length;
      const minBand = caps.caMin;
      const maxBand = Math.min(90, caps.caMax + (trLv >= 6 ? 2 : 0));
      const extra = generateShuffleSet(need, minBand, maxBand).map(p => {
        p.scoutFogLevel = scoutLv >= 7 ? 2 : 1;
        p.pa = computeInitialPA(p.ca, p.age, p.age <= 19, tier);
        clampPlayerPAForTier(p, tier, true);
        const rng = this.getFoggedPaRange(p);
        p.paEstMin = p.scoutFogLevel >= 2 ? p.pa : rng.min;
        p.paEstMax = p.scoutFogLevel >= 2 ? p.pa : rng.max;
        p.marketValue = calcTransferValue(p);
        p.marketTag = 'tier_starter';
        return p;
      });
      picked.push(...extra);
    }

    return picked;
  }

  private removePlayerFromWorldClub(sellerClubId: string, playerId: string, sellerTier: number): void {
    const replacement = generateYouthProspect(1, sellerTier, 1, 2);
    replacement.isAcademy = true;

    // 1. 从 leaguePyramid 移除并补青训
    if (this.state.leaguePyramid) {
      for (const entries of Object.values(this.state.leaguePyramid)) {
        const entry = entries.find(e => e.id === sellerClubId);
        if (entry && entry.squad) {
          const idx = entry.squad.findIndex(p => p.id === playerId);
          if (idx >= 0) {
            entry.squad.splice(idx, 1);
            entry.squad.push(JSON.parse(JSON.stringify(replacement)));
          }
          break;
        }
      }
    }

    // 2. 同级别双写同步：若卖方在当前赛季 this.state.clubs 中，同步移除并清理首发/队长引用
    const liveClub = this.state.clubs.find(c => c.id === sellerClubId && !c.isUser);
    if (liveClub) {
      const idx = liveClub.squad.findIndex(p => p.id === playerId);
      if (idx >= 0) {
        liveClub.squad.splice(idx, 1);
        liveClub.squad.push(JSON.parse(JSON.stringify(replacement)));
        liveClub.starterIds = liveClub.starterIds.filter(id => id !== playerId);
        if (liveClub.captainId === playerId) liveClub.captainId = undefined;
        this.replaceUnavailableStarters(liveClub);
      }
    }
  }

  public getTransferMarketState(): TransferMarketState {
    const meta = this.getMetaLevels();
    const seasonNum = this.state.seasonNumber ?? 1;
    const tier = this.state.currentTier ?? 7;
    const trLv = meta.transfer ?? 0;
    const scoutLv = meta.scout ?? 0;
    if (!this.state.transferMarket || this.state.transferMarket.seasonNumber !== seasonNum) {
      const shelfSize = trLv >= 6 ? 14 : trLv >= 3 ? 12 : trLv >= 2 ? 10 : trLv >= 1 ? 9 : 8;
      const pool = this.buildRealWorldTransferPool(tier, shelfSize, trLv, scoutLv);
      this.state.transferMarket = {
        seasonNumber: seasonNum,
        freeRefreshesLeft: 1 + Math.min(3, scoutLv),
        paidRefreshesUsed: 0,
        marketPool: pool,
        listings: [],
        mysteryBoxSmallUsed: false,
        mysteryBoxLargeUsed: false,
        privateTrainCount: 0,
        pendingBrokerResult: null,
        activeNegotiation: null,
        collapsedPlayerIds: [],
        negotiationPriceCache: {},
      };
    }
    return this.state.transferMarket;
  }

  private refreshTransferShelfForWindow(): void {
    const tm = this.getTransferMarketState();
    tm.windowListedIds = [];
    tm.listings = [];
    tm.activeNegotiation = null;
    tm.collapsedPlayerIds = [];
    tm.negotiationPriceCache = {};
    const meta = this.getMetaLevels();
    const trLv = meta.transfer ?? 0;
    const scoutLv = meta.scout ?? 0;
    const tier = this.state.currentTier ?? 7;
    const shelfSize = trLv >= 6 ? 14 : trLv >= 3 ? 12 : trLv >= 2 ? 10 : trLv >= 1 ? 9 : 8;
    tm.marketPool = this.buildRealWorldTransferPool(tier, shelfSize, trLv, scoutLv);
    tm.freeRefreshesLeft = Math.max(tm.freeRefreshesLeft, 1);
    tm.mysteryBoxSmallUsed = false;
    tm.mysteryBoxLargeUsed = false;
  }

  public isPlayerWatched(playerId: string): boolean {
    return (this.state.watchedPlayerIds ?? []).includes(playerId);
  }

  public toggleWatchPlayer(playerId: string, displayName?: string): { ok: boolean; watched: boolean; message: string } {
    const ownSquad = this.getClubRoster();
    if (ownSquad.some(x => x.id === playerId) || this.getUserClub().squad.some(x => x.id === playerId)) {
      return { ok: false, watched: false, message: t('lm.watch.err_own') };
    }
    this.state.watchedPlayerIds = this.state.watchedPlayerIds ?? [];
    const idx = this.state.watchedPlayerIds.indexOf(playerId);
    const resolvedName = displayName || this.findExternalPlayerName(playerId) || playerId;
    if (idx >= 0) {
      this.state.watchedPlayerIds.splice(idx, 1);
      return { ok: true, watched: false, message: t('lm.watch.removed', { name: resolvedName }) };
    }
    const MAX_WATCH = 12;
    if (this.state.watchedPlayerIds.length >= MAX_WATCH) {
      return { ok: false, watched: false, message: t('lm.watch.err_full', { max: MAX_WATCH }) };
    }
    this.state.watchedPlayerIds.push(playerId);
    return { ok: true, watched: true, message: t('lm.watch.added', { name: resolvedName }) };
  }

  private findExternalPlayerName(playerId: string): string | null {
    const tm = this.state.transferMarket;
    const inPool = tm?.marketPool?.find(x => x.id === playerId);
    if (inPool) return getPlayerDisplayName(inPool);
    for (const c of this.state.clubs) {
      if (c.id === this.state.userClubId) continue;
      const f = c.squad.find(x => x.id === playerId);
      if (f) return getPlayerDisplayName(f);
    }
    if (this.state.leaguePyramid) {
      for (const entries of Object.values(this.state.leaguePyramid)) {
        for (const e of entries) {
          if (e.id === this.state.userClubId) continue;
          const f = (e.squad ?? []).find(x => x.id === playerId);
          if (f) return getPlayerDisplayName(f);
        }
      }
    }
    return null;
  }

  public getWatchedPlayers(): DraftPlayer[] {
    const ids = this.state.watchedPlayerIds ?? [];
    if (ids.length === 0) return [];
    const ownIds = new Set([
      ...this.getClubRoster().map(x => x.id),
      ...this.getUserClub().squad.map(x => x.id),
    ]);
    const tm = this.getTransferMarketState();
    const curTier = this.state.currentTier ?? 7;
    const out: DraftPlayer[] = [];
    const seen = new Set<string>();

    for (const pid of ids) {
      if (ownIds.has(pid) || seen.has(pid)) continue;
      let found: DraftPlayer | null = null;
      let clubId = '';
      let clubName = '';
      let clubTier = curTier;

      // 优先从当前市场池匹配（保留其市场标签与已揭雾状态）
      const poolHit = tm.marketPool.find(x => x.id === pid);
      if (poolHit) {
        found = JSON.parse(JSON.stringify(poolHit));
        clubId = poolHit.sourceClubId ?? '';
        clubName = poolHit.sourceClubName ?? '';
        clubTier = poolHit.sourceClubTier ?? curTier;
      }

      // 其次从当季同级联赛俱乐部查找
      if (!found) {
        for (const c of this.state.clubs) {
          if (c.id === this.state.userClubId) continue;
          const hit = c.squad.find(x => x.id === pid);
          if (hit) {
            found = JSON.parse(JSON.stringify(hit));
            clubId = c.id;
            clubName = getClubDisplayName(c);
            clubTier = curTier;
            break;
          }
        }
      }

      // 最后从全金字塔俱乐部查找
      if (!found && this.state.leaguePyramid) {
        for (const [tKey, entries] of Object.entries(this.state.leaguePyramid)) {
          const tNum = Number(tKey);
          for (const e of entries) {
            if (e.id === this.state.userClubId) continue;
            const hit = (e.squad ?? []).find(x => x.id === pid);
            if (hit) {
              found = JSON.parse(JSON.stringify(hit));
              clubId = e.id;
              clubName = getClubDisplayName(e);
              clubTier = tNum;
              break;
            }
          }
          if (found) break;
        }
      }

      if (!found) continue;
      seen.add(pid);
      if (clubId) found.sourceClubId = clubId;
      if (clubName) found.sourceClubName = clubName;
      found.sourceClubTier = clubTier;
      const clubFog = clubId ? this.getClubScoutFogLevel(clubId, found) : 0;
      const poolFog = poolHit ? (poolHit.scoutFogLevel ?? 0) : 0;
      const mergedFog = Math.max(poolFog, clubFog) as 0 | 1 | 2;
      found.scoutFogLevel = mergedFog;
      if (mergedFog === 1) {
        const range = this.getFoggedPaRange(found);
        found.paEstMin = range.min;
        found.paEstMax = range.max;
      } else if (mergedFog === 0) {
        delete found.paEstMin;
        delete found.paEstMax;
      }
      if (!found.marketTag && found.age <= 21 && clubTier < curTier) {
        found.marketTag = 'u21_loan';
      }
      out.push(found);
    }
    return out;
  }

  public scoutTransferPlayer(playerId: string): { ok: boolean; cost?: number; reason?: string } {
    const tm = this.getTransferMarketState();
    const poolP = tm.marketPool.find(x => x.id === playerId);
    let externalTargets: DraftPlayer[] = [];
    let sourceClubId = poolP?.sourceClubId ?? '';

    for (const c of this.state.clubs) {
      if (c.id === this.state.userClubId) continue;
      const hit = c.squad.find(x => x.id === playerId);
      if (hit) {
        externalTargets.push(hit);
        if (!sourceClubId) sourceClubId = c.id;
      }
    }
    if (this.state.leaguePyramid) {
      for (const entries of Object.values(this.state.leaguePyramid)) {
        for (const e of entries) {
          if (e.id === this.state.userClubId) continue;
          const hit = (e.squad ?? []).find(x => x.id === playerId);
          if (hit) {
            externalTargets.push(hit);
            if (!sourceClubId) sourceClubId = e.id;
          }
        }
      }
    }

    const refP = poolP ?? externalTargets[0];
    if (!refP) return { ok: false, reason: t('lm.tm.err_not_found') };
    const clubFog = sourceClubId ? this.getClubScoutFogLevel(sourceClubId, refP) : 0;
    const curFog = Math.max(poolP ? (poolP.scoutFogLevel ?? 0) : 0, clubFog);
    if (curFog >= 2) return { ok: false, reason: t('lm.tm.err_clear') };

    const scoutLv = this.getMetaLevels().scout ?? 0;
    const lvDiscount = scoutLv >= 8 ? 0.5 : scoutLv >= 5 ? 0.65 : scoutLv >= 4 ? 0.8 : 1.0;
    const intelDiscount = sourceClubId && this.getClubIntelFamiliarity(sourceClubId) >= 50 ? 0.7 : 1.0;
    const cost = Math.max(10, Math.round(35 * lvDiscount * intelDiscount));
    if (!this.spendClubFunds(cost)) return { ok: false, reason: t('lm.tm.err_scout_funds', { amt: formatAmount(cost) }) };

    this.state.decryptedPlayerIds = this.state.decryptedPlayerIds ?? [];
    if (!this.state.decryptedPlayerIds.includes(playerId)) {
      this.state.decryptedPlayerIds.push(playerId);
    }
    if (poolP) {
      poolP.scoutFogLevel = 2;
      poolP.paEstMin = poolP.pa ?? poolP.ca;
      poolP.paEstMax = poolP.pa ?? poolP.ca;
    }
    return { ok: true, cost };
  }

  public refreshTransferShelf(paid = false): { ok: boolean; cost?: number; reason?: string } {
    const win = this.getTransferWindowState();
    if (!win.isOpen) return { ok: false, reason: t('lm.tm.err_closed_refresh', { label: win.label }) };
    const tm = this.getTransferMarketState();
    const meta = this.getMetaLevels();
    const trLv = meta.transfer ?? 0;
    const scoutLv = meta.scout ?? 0;
    const tier = this.state.currentTier ?? 7;
    if (!paid && tm.freeRefreshesLeft > 0) {
      tm.freeRefreshesLeft -= 1;
    } else {
      const rawCost = 80 + tm.paidRefreshesUsed * 50;
      const discount = scoutLv >= 8 ? 0.5 : scoutLv >= 5 ? 0.65 : scoutLv >= 4 ? 0.8 : 1.0;
      const cost = Math.round(rawCost * discount);
      if (!this.spendClubFunds(cost)) return { ok: false, reason: t('lm.tm.err_refresh_funds', { amt: formatAmount(cost) }) };
      tm.paidRefreshesUsed += 1;
    }
    const shelfSize = trLv >= 6 ? 14 : trLv >= 3 ? 12 : trLv >= 2 ? 10 : trLv >= 1 ? 9 : 8;
    tm.marketPool = this.buildRealWorldTransferPool(tier, shelfSize, trLv, scoutLv);
    return { ok: true };
  }

  public startTransferNegotiation(
    playerId: string,
    sourceClubId?: string,
    mode: 'buy' | 'loan' = 'buy'
  ): { ok: boolean; negotiation?: TransferNegotiationState; reason?: string } {
    const win = this.getTransferWindowState();
    if (!win.isOpen) return { ok: false, reason: t('lm.neg.err_closed', { label: win.label }) };
    const roster = this.getClubRoster();
    if (roster.length >= MAX_CLUB_ROSTER) {
      return { ok: false, reason: t('lm.roster.err_cap_full', { max: MAX_CLUB_ROSTER }) };
    }
    const tm = this.getTransferMarketState();
    tm.collapsedPlayerIds = tm.collapsedPlayerIds ?? [];
    if (tm.collapsedPlayerIds.includes(playerId)) {
      return { ok: false, reason: t('lm.neg.err_collapsed') };
    }

    const curTier = this.state.currentTier ?? 7;
    let target: DraftPlayer | undefined = tm.marketPool.find(p => p.id === playerId);
    let sellerClubId = sourceClubId ?? target?.sourceClubId ?? '';
    let sellerClubName = target?.sourceClubName ?? '';
    let sellerTier = target?.sourceClubTier ?? curTier;

    if (!target || !sellerClubId) {
      ensureWorldPyramidIntegrity(this.state);
      if (this.state.leaguePyramid) {
        for (const [tKey, entries] of Object.entries(this.state.leaguePyramid)) {
          const tNum = Number(tKey);
          for (const e of entries) {
            if (e.id === this.state.userClubId) continue;
            if (sourceClubId && e.id !== sourceClubId) continue;
            const found = (e.squad ?? []).find(p => p.id === playerId);
            if (found) {
              target = target ?? JSON.parse(JSON.stringify(found));
              sellerClubId = e.id;
              sellerClubName = getClubDisplayName(e);
              sellerTier = tNum;
              break;
            }
          }
          if (target && sellerClubId) break;
        }
      }
    }

    if (!target) return { ok: false, reason: t('lm.neg.err_not_found') };
    if (!sellerClubName) sellerClubName = getLeagueTierInfo(sellerTier).name;

    if (mode === 'buy' && sellerTier <= curTier - 2) {
      return { ok: false, reason: t('lm.neg.err_rep_wall', { club: sellerClubName, tier: sellerTier }) };
    }
    if (mode === 'loan' && (target.age > 21 || sellerTier > curTier)) {
      return { ok: false, reason: t('lm.neg.err_loan_age') };
    }

    const playerCopy: DraftPlayer = JSON.parse(JSON.stringify(target));
    playerCopy.sourceClubId = sellerClubId || undefined;
    playerCopy.sourceClubName = sellerClubName;
    playerCopy.sourceClubTier = sellerTier;
    const fog = sellerClubId ? this.getClubScoutFogLevel(sellerClubId, playerCopy) : (playerCopy.scoutFogLevel ?? 1);
    const inMarketPool = tm.marketPool.find(x => x.id === playerId);
    playerCopy.scoutFogLevel = Math.max(inMarketPool ? (inMarketPool.scoutFogLevel ?? 0) : 0, fog) as 0 | 1 | 2;

    const mv = playerCopy.marketValue ?? calcTransferValue(playerCopy);
    const tagDiscount =
      playerCopy.marketTag === 'contract_year' ? 0.85 :
      playerCopy.marketTag === 'relegated_sale' ? 0.90 : 1.0;

    tm.negotiationPriceCache = tm.negotiationPriceCache ?? {};
    const cacheKey = `${playerId}_${mode}`;
    let askingPrice: number;
    let reservePrice: number;
    let loanBuyoutFee: number | undefined;

    if (tm.negotiationPriceCache[cacheKey]) {
      askingPrice = tm.negotiationPriceCache[cacheKey].askingPrice;
      reservePrice = tm.negotiationPriceCache[cacheKey].reservePrice;
      if (mode === 'loan') loanBuyoutFee = Math.round(mv * 1.05);
    } else if (mode === 'loan') {
      askingPrice = Math.max(18, Math.round(mv * 0.24));
      reservePrice = Math.round(askingPrice * 0.88);
      loanBuyoutFee = Math.round(mv * 1.05);
      tm.negotiationPriceCache[cacheKey] = { askingPrice, reservePrice };
    } else {
      askingPrice = Math.max(20, Math.round(mv * tagDiscount * this.getBuyDiscountRate()));
      reservePrice = Math.round(askingPrice * (0.82 + Math.random() * 0.13));
      tm.negotiationPriceCache[cacheKey] = { askingPrice, reservePrice };
    }

    const neg: TransferNegotiationState = {
      player: playerCopy,
      sellerClubId,
      sellerClubName,
      sellerTier,
      mode,
      askingPrice,
      reservePrice,
      loanBuyoutFee,
      patience: 3,
      maxPatience: 3,
      round: 1,
      sellOnEnabled: false,
      rivalBidRaised: false,
      status: 'open',
    };
    tm.activeNegotiation = neg;
    return { ok: true, negotiation: neg };
  }

  public toggleNegotiationSellOn(): { ok: boolean; sellOnEnabled?: boolean; reason?: string } {
    const tm = this.getTransferMarketState();
    const neg = tm.activeNegotiation;
    if (!neg || neg.status !== 'open') return { ok: false, reason: t('lm.neg.err_no_active') };
    if (neg.mode !== 'buy' || neg.player.age > 24) {
      return { ok: false, reason: t('lm.neg.err_sellon_age') };
    }
    neg.sellOnEnabled = !neg.sellOnEnabled;
    return { ok: true, sellOnEnabled: neg.sellOnEnabled };
  }

  public cancelNegotiation(): void {
    const tm = this.getTransferMarketState();
    tm.activeNegotiation = null;
  }

  public submitNegotiationBid(
    bidTier: 'low' | 'mid' | 'full'
  ): { ok: boolean; status?: 'open' | 'accepted' | 'collapsed'; message?: string; player?: DraftPlayer; cost?: number; reason?: string } {
    const tm = this.getTransferMarketState();
    const neg = tm.activeNegotiation;
    if (!neg || neg.status !== 'open') return { ok: false, reason: t('lm.neg.err_no_active') };

    const effAsk = neg.sellOnEnabled ? Math.round(neg.askingPrice * 0.85) : neg.askingPrice;
    const effRes = neg.sellOnEnabled ? Math.round(neg.reservePrice * 0.85) : neg.reservePrice;
    const bidRatio = bidTier === 'low' ? 0.84 : bidTier === 'mid' ? 0.91 : 1.0;
    const bidAmt = Math.max(1, Math.round(effAsk * bidRatio));

    if ((this.state.clubFunds ?? 0) < bidAmt) {
      return { ok: false, reason: t('lm.neg.err_funds', { amt: formatAmount(bidAmt) }) };
    }

    // 第 1 轮非一口价有 15% 概率触发竞争对手截胡抬价
    if (neg.round === 1 && !neg.rivalBidRaised && bidTier !== 'full' && Math.random() < 0.15) {
      neg.askingPrice = Math.round(neg.askingPrice * 1.08);
      neg.reservePrice = Math.round(neg.reservePrice * 1.08);
      neg.rivalBidRaised = true;
      neg.round += 1;
      const cacheKey = `${neg.player.id}_${neg.mode}`;
      if (tm.negotiationPriceCache?.[cacheKey]) {
        tm.negotiationPriceCache[cacheKey] = { askingPrice: neg.askingPrice, reservePrice: neg.reservePrice };
      }
      const nextEffAsk = neg.sellOnEnabled ? Math.round(neg.askingPrice * 0.85) : neg.askingPrice;
      neg.lastFeedback = t('lm.neg.rival_raised', { amt: formatAmount(nextEffAsk) });
      return { ok: true, status: 'open', message: neg.lastFeedback };
    }

    if (bidAmt >= effRes || bidTier === 'full') {
      if (!this.spendClubFunds(bidAmt)) {
        return { ok: false, reason: t('lm.neg.err_funds', { amt: formatAmount(bidAmt) }) };
      }
      const roster = this.getClubRoster();
      const signed: DraftPlayer = JSON.parse(JSON.stringify(neg.player));
      signed.scoutFogLevel = 2;
      signed.pa = signed.pa ?? signed.ca;
      signed.paEstMin = signed.pa;
      signed.paEstMax = signed.pa;
      signed.isNewSigning = true;
      signed.joinedSeason = this.state.seasonNumber;
      if (neg.mode === 'loan') {
        signed.isLoanedIn = true;
        signed.loanFromClubId = neg.sellerClubId;
        signed.loanFromClubName = neg.sellerClubName;
        signed.loanBuyoutFee = neg.loanBuyoutFee ?? Math.round((signed.marketValue ?? calcTransferValue(signed)) * 1.05);
      } else if (neg.sellOnEnabled) {
        signed.sellOnClausePct = 20;
      }
      const ucBuy = this.getUserClub();
      const tgLv = this.getMetaLevels().training_ground ?? 0;
      if (tgLv >= 4) {
        signed.formationFamiliarity = { [ucBuy.formation]: tgLv >= 8 ? 75 : tgLv >= 7 ? 65 : 55 };
      }
      recordBioEvent(this.state, signed, this.state.seasonNumber, this.state.currentRound, BIO_EVENT.JOIN_TRANSFER, ucBuy.name, bidAmt, this.state.currentTier ?? 7);
      recordBioValuePoint(signed, this.state.seasonNumber, this.state.currentRound, signed.marketValue ?? bidAmt, signed.ca, BIO_VAL_TAG.TRANSFER);
      roster.push(signed);
      if (this.state.phase === 'SUMMER_WINDOW' || this.state.phase === 'WINTER_WINDOW') {
        this.syncWindowRosterToClub();
      }
      if (neg.sellerClubId) {
        this.removePlayerFromWorldClub(neg.sellerClubId, signed.id, neg.sellerTier);
      }
      const poolIdx = tm.marketPool.findIndex(p => p.id === signed.id);
      if (poolIdx >= 0) tm.marketPool.splice(poolIdx, 1);

      neg.status = 'accepted';
      tm.activeNegotiation = null;
      const msg = neg.mode === 'loan'
        ? t('lm.neg.deal_loan', {
            amt: formatAmount(bidAmt),
            club: neg.sellerClubName,
            name: getPlayerDisplayName(signed),
            buyout: formatAmount(signed.loanBuyoutFee ?? 0),
          })
        : t('lm.neg.deal_buy', {
            amt: formatAmount(bidAmt),
            club: neg.sellerClubName,
            name: getPlayerDisplayName(signed),
            clause: neg.sellOnEnabled ? t('lm.neg.clause_tag') : '',
          });
      return { ok: true, status: 'accepted', message: msg, player: signed, cost: bidAmt };
    }

    neg.patience -= 1;
    neg.round += 1;
    if (neg.patience <= 0) {
      neg.status = 'collapsed';
      tm.collapsedPlayerIds = tm.collapsedPlayerIds ?? [];
      if (!tm.collapsedPlayerIds.includes(neg.player.id)) {
        tm.collapsedPlayerIds.push(neg.player.id);
      }
      const msg = t('lm.neg.collapsed', { name: getPlayerDisplayName(neg.player) });
      neg.lastFeedback = msg;
      tm.activeNegotiation = null;
      return { ok: true, status: 'collapsed', message: msg };
    }

    neg.lastFeedback = t('lm.neg.counter_low', { amt: formatAmount(bidAmt) });
    return { ok: true, status: 'open', message: neg.lastFeedback };
  }

  public buyoutLoanedPlayer(playerId: string): { ok: boolean; cost?: number; message?: string; reason?: string } {
    const roster = this.getClubRoster();
    const p = roster.find(x => x.id === playerId && x.isLoanedIn);
    if (!p) return { ok: false, reason: t('lm.roster.err_not_in') };
    const fee = p.loanBuyoutFee ?? Math.round((p.marketValue ?? calcTransferValue(p)) * 1.05);
    if (!this.spendClubFunds(fee)) {
      return { ok: false, reason: t('lm.loan.buyout_err_funds', { name: getPlayerDisplayName(p), amt: formatAmount(fee) }) };
    }
    delete p.isLoanedIn;
    delete p.loanFromClubId;
    delete p.loanFromClubName;
    delete p.loanBuyoutFee;
    p.joinedSeason = this.state.seasonNumber;
    const sqP = this.getUserClub().squad.find(x => x.id === playerId);
    if (sqP) {
      delete sqP.isLoanedIn;
      delete sqP.loanFromClubId;
      delete sqP.loanFromClubName;
      delete sqP.loanBuyoutFee;
      sqP.joinedSeason = this.state.seasonNumber;
    }
    if (this.state.phase === 'SUMMER_WINDOW' || this.state.phase === 'WINTER_WINDOW') {
      this.syncWindowRosterToClub();
    }
    return {
      ok: true,
      cost: fee,
      message: t('lm.loan.buyout_ok', { amt: formatAmount(fee), name: getPlayerDisplayName(p) }),
    };
  }

  public getBuyDiscountRate(): number {
    const trLv = this.getMetaLevels().transfer ?? 0;
    if (trLv >= 8) return 0.80;
    if (trLv >= 7) return 0.84;
    if (trLv >= 3) return 0.88;
    if (trLv >= 2) return 0.92;
    if (trLv >= 1) return 0.95;
    return 1.0;
  }

  public buyTransferPlayer(playerId: string): { ok: boolean; player?: DraftPlayer; cost?: number; reason?: string } {
    const win = this.getTransferWindowState();
    if (!win.isOpen) return { ok: false, reason: t('lm.tm.err_closed_sign', { label: win.label }) };
    const tm = this.getTransferMarketState();
    const idx = tm.marketPool.findIndex(p => p.id === playerId);
    if (idx < 0) return { ok: false, reason: t('lm.tm.err_not_found') };
    const roster = this.getClubRoster();
    if (roster.length >= MAX_CLUB_ROSTER) return { ok: false, reason: t('lm.roster.err_cap_full', { max: MAX_CLUB_ROSTER }) };
    const p = tm.marketPool[idx];
    const baseVal = p.marketValue ?? calcTransferValue(p);
    const cost = Math.round(baseVal * this.getBuyDiscountRate());
    if (!this.spendClubFunds(cost)) return { ok: false, reason: t('lm.tm.err_sign_funds', { amt: formatAmount(cost) }) };
    tm.marketPool.splice(idx, 1);
    p.scoutFogLevel = 2;
    p.paEstMin = p.pa;
    p.paEstMax = p.pa;
    p.isNewSigning = true;
    p.joinedSeason = this.state.seasonNumber;
    const ucBuy = this.getUserClub();
    const tgLv = this.getMetaLevels().training_ground ?? 0;
    if (tgLv >= 4) {
      p.formationFamiliarity = { [ucBuy.formation]: tgLv >= 8 ? 75 : tgLv >= 7 ? 65 : 55 };
    }
    recordBioEvent(this.state, p, this.state.seasonNumber, this.state.currentRound, BIO_EVENT.JOIN_TRANSFER, ucBuy.name, cost, this.state.currentTier ?? 7);
    recordBioValuePoint(p, this.state.seasonNumber, this.state.currentRound, p.marketValue ?? baseVal, p.ca, BIO_VAL_TAG.TRANSFER);
    roster.push(JSON.parse(JSON.stringify(p)));
    if (this.state.phase === 'SUMMER_WINDOW' || this.state.phase === 'WINTER_WINDOW') {
      this.syncWindowRosterToClub();
    }
    return { ok: true, player: p, cost };
  }

  public quickSellRosterPlayer(playerId: string): { ok: boolean; revenue?: number; sellOnCut?: number; playerName?: string; reason?: string } {
    const win = this.getTransferWindowState();
    if (!win.isOpen) return { ok: false, reason: t('lm.tm.err_closed_sell', { label: win.label }) };
    const roster = this.getClubRoster();
    const minKeep = this.state.phase === 'SUMMER_WINDOW' ? 11 : SEASON_SQUAD_SIZE;
    if (roster.length <= minKeep) return { ok: false, reason: t('lm.tm.err_min_keep', { min: minKeep }) };
    const idx = roster.findIndex(p => p.id === playerId);
    if (idx < 0) return { ok: false, reason: t('lm.roster.err_not_in') };
    const p = roster[idx];
    if (p.isLoanedIn) {
      return { ok: false, reason: t('lm.tm.err_loan_no_sell') };
    }
    if (p.joinedSeason !== undefined && p.joinedSeason === this.state.seasonNumber) {
      return { ok: false, reason: t('lm.tm.err_new_signing_sell') };
    }
    if (p.isPrologueCaptain || p.id === 'captain_lin_feng') {
      return { ok: false, reason: t('lm.tm.err_cap_no_sell') };
    }
    if (p.role === 'GK' && roster.filter(x => x.role === 'GK').length <= 1) {
      return { ok: false, reason: t('lm.tm.err_last_gk_sell') };
    }
    const trLv = this.getMetaLevels().transfer ?? 0;
    const rate = trLv >= 5 ? 0.92 : trLv >= 4 ? 0.89 : 0.85;
    const grossRevenue = Math.round((p.marketValue ?? calcTransferValue(p)) * rate);
    const sellOnCut = p.sellOnClausePct && p.sellOnClausePct > 0 ? Math.round(grossRevenue * p.sellOnClausePct / 100) : 0;
    const revenue = Math.max(0, grossRevenue - sellOnCut);
    const [sold] = roster.splice(idx, 1);
    if (sold) {
      const exCopy = JSON.parse(JSON.stringify(sold)) as DraftPlayer;
      exCopy.formerUserClub = true;
      delete exCopy.sellOnClausePct;
      delete exCopy.joinedSeason;
      const dest = placeSoldUserPlayerInPyramid(this.state, exCopy);
      recordBioEvent(this.state, exCopy, this.state.seasonNumber, this.state.currentRound, BIO_EVENT.SOLD_OUT, dest.clubName, grossRevenue, dest.tier);
      recordBioValuePoint(exCopy, this.state.seasonNumber, this.state.currentRound, grossRevenue, exCopy.ca, BIO_VAL_TAG.TRANSFER);
      this.state.exUserPlayersPool = [exCopy, ...(this.state.exUserPlayersPool ?? [])].slice(0, 12);
      const wc = ensureWorldChronicle(this.state);
      wc.alumniWatch.unshift({
        playerId: sold.id,
        name: sold.name,
        role: sold.role,
        age: sold.age,
        soldPrice: grossRevenue,
        soldSeason: this.state.seasonNumber,
        soldCA: sold.ca,
        destClub: dest.clubName,
        destTier: dest.tier,
        simCA: sold.ca,
        simValue: grossRevenue,
        simGoals: 0,
        simAssists: 0,
      });
      wc.alumniWatch = wc.alumniWatch.slice(0, 12);
    }
    this.state.rosterSelectedIds = (this.state.rosterSelectedIds ?? []).filter(id => id !== playerId);
    this.addClubFunds(revenue);
    if (this.state.phase === 'SUMMER_WINDOW' || this.state.phase === 'WINTER_WINDOW') {
      this.syncWindowRosterToClub();
    }
    return { ok: true, revenue, sellOnCut, playerName: p.name };
  }

  public listPlayerForAuction(playerId: string): { ok: boolean; listing?: TransferListing; reason?: string } {
    const win = this.getTransferWindowState();
    if (!win.isOpen) return { ok: false, reason: t('lm.tm.err_closed_list', { label: win.label }) };
    const tm = this.getTransferMarketState();
    tm.windowListedIds = tm.windowListedIds ?? [];
    if (tm.windowListedIds.includes(playerId) || tm.listings.some(l => l.playerId === playerId)) {
      return { ok: false, reason: t('lm.tm.err_already_listed') };
    }
    const roster = this.getClubRoster();
    const minKeep = this.state.phase === 'SUMMER_WINDOW' ? 11 : SEASON_SQUAD_SIZE;
    if (roster.length <= minKeep) return { ok: false, reason: t('lm.tm.err_min_keep', { min: minKeep }) };
    const p = roster.find(x => x.id === playerId);
    if (!p) return { ok: false, reason: t('lm.squad.err_no_player') };
    if (p.isLoanedIn) {
      return { ok: false, reason: t('lm.tm.err_loan_no_sell') };
    }
    if (p.joinedSeason !== undefined && p.joinedSeason === this.state.seasonNumber) {
      return { ok: false, reason: t('lm.tm.err_new_signing_sell') };
    }
    if (p.isPrologueCaptain || p.id === 'captain_lin_feng') {
      return { ok: false, reason: t('lm.tm.err_cap_no_list') };
    }
    if (p.role === 'GK' && roster.filter(x => x.role === 'GK').length <= 1) return { ok: false, reason: t('lm.tm.err_last_gk_list') };

    const trLv = this.getMetaLevels().transfer ?? 0;
    const tierBase = getLeagueTierInfo(this.state.currentTier ?? 7).baseCA;
    const ageScore = p.age <= 21 ? 26 : p.age <= 25 ? 14 : p.age <= 28 ? 0 : p.age <= 30 ? -18 : -34;
    const caScore = (p.ca - tierBase) * 3;
    const upsideScore = Math.min(24, Math.max(0, ((p.pa ?? p.ca) - p.ca) * 1.5));
    const perfScore = Math.min(18, (p.seasonStats?.goals ?? 0) * 3 + (p.seasonStats?.assists ?? 0) * 2 + (p.seasonStats?.cleanSheets ?? 0) * 2);
    const interestScore = 24 + ageScore + caScore + upsideScore + perfScore + trLv * 4;

    const r = Math.random();
    let offerCount = 0;
    if (interestScore < 18) {
      offerCount = r < 0.55 ? 0 : 1;
    } else if (interestScore < 48) {
      offerCount = r < 0.15 ? 0 : r < 0.80 ? 1 : 2;
    } else if (interestScore < 78) {
      offerCount = r < 0.10 ? 1 : r < 0.65 ? 2 : 3;
    } else {
      offerCount = r < 0.60 ? 2 : 3;
    }

    const baseValue = p.marketValue ?? calcTransferValue(p);
    const maxMul = trLv >= 8 ? 1.38 : trLv >= 7 ? 1.30 : 1.20;
    const offers: TransferOffer[] = [];
    const curTier = this.state.currentTier ?? 7;
    const buyerPool: ClubDirectoryEntry[] = [];
    for (let t = Math.max(1, curTier - 2); t <= curTier; t++) {
      for (const e of getWorldTierEntries(this.state, t)) {
        if (e.id !== this.state.userClubId) buyerPool.push(e);
      }
    }
    const aiClubs = buyerPool.length > 0 ? buyerPool : FICTIONAL_CLUBS.filter(c => c.id !== this.state.userClubId);
    for (let i = 0; i < offerCount; i++) {
      const club = aiClubs[Math.floor(Math.random() * aiClubs.length)];
      const isGiant = interestScore >= 68 && Math.random() < 0.45;
      const minMul = interestScore < 18 ? 0.78 : 0.90;
      const mul = minMul + Math.random() * (maxMul - minMul) + (isGiant ? 0.14 : 0);
      offers.push({
        id: `offer_${Date.now()}_${i}`,
        clubName: club.name,
        offerPrice: Math.round(baseValue * mul),
        isGiant,
      });
    }
    const listing: TransferListing = {
      playerId: p.id,
      playerName: p.name,
      role: p.role,
      ca: p.ca,
      pa: p.pa ?? p.ca,
      age: p.age,
      baseValue,
      offers: offers.sort((a, b) => b.offerPrice - a.offerPrice),
    };
    tm.windowListedIds.push(playerId);
    tm.listings.unshift(listing);
    return { ok: true, listing };
  }

  public acceptTransferOffer(playerId: string, offerId: string): { ok: boolean; revenue?: number; sellOnCut?: number; buyer?: string; reason?: string } {
    const win = this.getTransferWindowState();
    if (!win.isOpen) return { ok: false, reason: t('lm.tm.err_closed_deal', { label: win.label }) };
    const tm = this.getTransferMarketState();
    const lIdx = tm.listings.findIndex(l => l.playerId === playerId);
    if (lIdx < 0) return { ok: false, reason: t('lm.tm.err_no_listing') };
    const listing = tm.listings[lIdx];
    const offer = listing.offers.find(o => o.id === offerId);
    if (!offer) return { ok: false, reason: t('lm.tm.err_no_offer') };
    const roster = this.getClubRoster();
    const rIdx = roster.findIndex(p => p.id === playerId);
    const [soldAuc] = rIdx >= 0 ? roster.splice(rIdx, 1) : [undefined];
    const sellOnCut = soldAuc?.sellOnClausePct && soldAuc.sellOnClausePct > 0
      ? Math.round(offer.offerPrice * soldAuc.sellOnClausePct / 100)
      : 0;
    const netRevenue = Math.max(0, offer.offerPrice - sellOnCut);
    if (soldAuc) {
      const exCopy = JSON.parse(JSON.stringify(soldAuc)) as DraftPlayer;
      exCopy.formerUserClub = true;
      delete exCopy.sellOnClausePct;
      delete exCopy.joinedSeason;
      const dest = placeSoldUserPlayerInPyramid(this.state, exCopy, offer.clubName);
      recordBioEvent(this.state, exCopy, this.state.seasonNumber, this.state.currentRound, BIO_EVENT.SOLD_OUT, dest.clubName, offer.offerPrice, dest.tier);
      recordBioValuePoint(exCopy, this.state.seasonNumber, this.state.currentRound, offer.offerPrice, exCopy.ca, BIO_VAL_TAG.TRANSFER);
      this.state.exUserPlayersPool = [exCopy, ...(this.state.exUserPlayersPool ?? [])].slice(0, 12);
      const wc = ensureWorldChronicle(this.state);
      wc.alumniWatch.unshift({
        playerId: soldAuc.id,
        name: soldAuc.name,
        role: soldAuc.role,
        age: soldAuc.age,
        soldPrice: offer.offerPrice,
        soldSeason: this.state.seasonNumber,
        soldCA: soldAuc.ca,
        destClub: dest.clubName,
        destTier: dest.tier,
        simCA: soldAuc.ca,
        simValue: offer.offerPrice,
        simGoals: 0,
        simAssists: 0,
      });
      wc.alumniWatch = wc.alumniWatch.slice(0, 12);
    }
    this.state.rosterSelectedIds = (this.state.rosterSelectedIds ?? []).filter(id => id !== playerId);
    tm.listings.splice(lIdx, 1);
    this.addClubFunds(netRevenue);
    if (this.state.phase === 'SUMMER_WINDOW' || this.state.phase === 'WINTER_WINDOW') {
      this.syncWindowRosterToClub();
    }
    return { ok: true, revenue: netRevenue, sellOnCut, buyer: offer.clubName };
  }

  /** 计算挂牌流拍球员的解约违约金（按身价 35%，保底 15 万） */
  public getPlayerReleaseFee(playerId: string): number {
    const roster = this.getClubRoster();
    const p = roster.find(x => x.id === playerId);
    if (!p) return 15;
    return Math.max(15, Math.round((p.marketValue ?? calcTransferValue(p)) * 0.35));
  }

  /** 挂牌后无人问津（0 份报价）的球员：支付违约金解约离队，防止低 CA 垃圾合同锁死大名单 */
  public releaseListedPlayer(playerId: string): { ok: boolean; fee?: number; playerName?: string; reason?: string } {
    const win = this.getTransferWindowState();
    if (!win.isOpen) return { ok: false, reason: t('lm.tm.err_closed_sell', { label: win.label }) };
    const tm = this.getTransferMarketState();
    const listingIdx = tm.listings.findIndex(l => l.playerId === playerId && l.offers.length === 0);
    if (listingIdx < 0) return { ok: false, reason: t('lm.tm.err_not_unsold') };

    const roster = this.getClubRoster();
    const minKeep = this.state.phase === 'SUMMER_WINDOW' ? 11 : SEASON_SQUAD_SIZE;
    if (roster.length <= minKeep) return { ok: false, reason: t('lm.tm.err_min_keep', { min: minKeep }) };
    const idx = roster.findIndex(x => x.id === playerId);
    if (idx < 0) return { ok: false, reason: t('lm.roster.err_not_in') };
    const p = roster[idx];
    if (p.isLoanedIn) return { ok: false, reason: t('lm.tm.err_loan_no_sell') };
    if (p.isPrologueCaptain || p.id === 'captain_lin_feng') return { ok: false, reason: t('lm.tm.err_cap_no_sell') };
    if (p.role === 'GK' && roster.filter(x => x.role === 'GK').length <= 1) return { ok: false, reason: t('lm.tm.err_last_gk_sell') };

    const fee = this.getPlayerReleaseFee(playerId);
    if (!this.spendClubFunds(fee)) {
      return { ok: false, reason: t('lm.ya.err_scout_funds', { amt: formatAmount(fee) }) };
    }

    roster.splice(idx, 1);
    tm.listings.splice(listingIdx, 1);
    const club = this.getUserClub();
    club.squad = club.squad.filter(x => x.id !== playerId);
    club.starterIds = club.starterIds.filter(id => id !== playerId);
    if (this.state.persistentSquad) {
      this.state.persistentSquad = this.state.persistentSquad.filter(x => x.id !== playerId);
    }
    this.state.rosterSelectedIds = (this.state.rosterSelectedIds ?? []).filter(id => id !== playerId);
    if (this.state.phase === 'SUMMER_WINDOW' || this.state.phase === 'WINTER_WINDOW') {
      this.syncWindowRosterToClub();
    }
    return { ok: true, fee, playerName: getPlayerDisplayName(p) };
  }

  // ==================== 7. 经纪人密荐（不限次数 + 位置/流派双定向翻倍 + 当场买/卖二选一） ====================

  public openBrokerPackage(
    boxTier: 'small' | 'large',
    opts?: { posLine?: 'ATT' | 'MID' | 'DEF' | 'GK'; style?: TacticalStyle }
  ): { ok: boolean; result?: PendingBrokerResult; cost?: number; reason?: string } {
    const win = this.getTransferWindowState();
    if (!win.isOpen) return { ok: false, reason: t('lm.tm.err_closed_broker', { label: win.label }) };
    const tm = this.getTransferMarketState();
    if (tm.pendingBrokerResult) return { ok: false, reason: t('lm.tm.err_broker_pending') };
    const filterCount = (opts?.posLine ? 1 : 0) + (opts?.style ? 1 : 0);
    const cost = (boxTier === 'small' ? 220 : 450) * Math.pow(2, filterCount);
    if (!this.spendClubFunds(cost)) return { ok: false, reason: t('lm.ya.err_scout_funds', { amt: formatAmount(cost) }) };

    const curTier = this.state.currentTier ?? 7;
    const medLv = this.getMetaLevels().medical ?? 0;
    const res = rollBrokerRecommendation(curTier, boxTier, medLv, opts);
    tm.pendingBrokerResult = res;
    return { ok: true, result: res, cost };
  }

  public resolveBrokerResult(action: 'sign' | 'sell'): { ok: boolean; revenue?: number; player?: DraftPlayer; reason?: string } {
    const tm = this.getTransferMarketState();
    const pending = tm.pendingBrokerResult;
    if (!pending) return { ok: false, reason: t('lm.tm.err_no_pending') };

    if (action === 'sell') {
      tm.pendingBrokerResult = null;
      this.addClubFunds(pending.sellPrice);
      return { ok: true, revenue: pending.sellPrice, player: pending.player };
    }

    const roster = this.getClubRoster();
    if (roster.length >= MAX_CLUB_ROSTER) {
      return { ok: false, reason: t('lm.tm.err_broker_full', { max: MAX_CLUB_ROSTER }) };
    }
    const signedBroker: DraftPlayer = JSON.parse(JSON.stringify(pending.player));
    signedBroker.joinedSeason = this.state.seasonNumber;
    roster.push(signedBroker);
    tm.pendingBrokerResult = null;
    if (this.state.phase === 'SUMMER_WINDOW' || this.state.phase === 'WINTER_WINDOW') {
      this.syncWindowRosterToClub();
    }
    return { ok: true, player: pending.player };
  }

  public openMysteryBox(boxTier: 'small' | 'large'): { ok: boolean; player?: DraftPlayer; note?: string; reason?: string } {
    const openRes = this.openBrokerPackage(boxTier);
    if (!openRes.ok || !openRes.result) return { ok: false, reason: openRes.reason };
    const signRes = this.resolveBrokerResult('sign');
    if (!signRes.ok) return { ok: false, reason: signRes.reason };
    return { ok: true, player: openRes.result.player, note: openRes.result.note };
  }

  public getDevilTrainCost(): number {
    const tier = this.state.currentTier ?? 7;
    return Math.round(120 + (7 - Math.max(1, Math.min(7, tier))) * 38);
  }

  public privateDevilTraining(playerId: string): { ok: boolean; success?: boolean; paBreak?: number; note?: string; reason?: string } {
    const win = this.getTransferWindowState();
    if (!win.isOpen) return { ok: false, reason: t('lm.tm.err_closed_devil', { label: win.label }) };
    const tm = this.getTransferMarketState();
    if (tm.privateTrainCount >= 2) return { ok: false, reason: t('lm.tm.err_devil_max') };
    this.state.seasonPrivateTrainedIds = this.state.seasonPrivateTrainedIds ?? [];
    if (this.state.seasonPrivateTrainedIds.includes(playerId)) {
      return { ok: false, reason: t('lm.tm.err_devil_dup') };
    }
    const roster = this.getClubRoster();
    const club = this.getUserClub();
    const p = club.squad.find(x => x.id === playerId) ?? roster.find(x => x.id === playerId);
    if (!p) return { ok: false, reason: t('lm.squad.err_no_player') };
    if ((p.devilTrainSuccessCount ?? 0) >= 2) {
      return { ok: false, reason: t('lm.tm.err_devil_life_max') };
    }
    const curTier = this.state.currentTier ?? 7;
    const caps = getTierProgressionCaps(curTier);
    const maxDevilPA = Math.min(caps.devilPaCap, 94);
    const curPA = p.pa ?? computeInitialPA(p.ca, p.age, p.age <= 19, curTier);
    if (curPA >= maxDevilPA) {
      return { ok: false, reason: t('lm.tm.err_devil_cap', { cap: maxDevilPA }) };
    }
    const devilCost = this.getDevilTrainCost();
    if (!this.spendClubFunds(devilCost)) return { ok: false, reason: t('lm.tm.err_devil_funds', { amt: formatAmount(devilCost) }) };

    tm.privateTrainCount += 1;
    this.state.seasonPrivateTrainedIds.push(playerId);
    const tgLv = this.getMetaLevels().training_ground ?? 0;
    const medLv = this.getMetaLevels().medical ?? 0;
    const successRate = Math.min(0.75, 0.48 + (tgLv >= 5 ? 0.15 : tgLv >= 2 ? 0.1 : tgLv >= 1 ? 0.05 : 0));
    if (Math.random() < successRate) {
      const rawGain = tgLv >= 6 ? 2 : 1;
      const nextPA = Math.min(maxDevilPA, curPA + rawGain);
      const paGain = Math.max(1, nextPA - curPA);
      p.pa = nextPA;
      p.devilTrainSuccessCount = (p.devilTrainSuccessCount ?? 0) + 1;
      p.attributes.composure = Math.min(99, p.attributes.composure + 1);
      p.attributes.stamina = Math.min(99, p.attributes.stamina + 1);
      p.ca = Math.min(p.pa, computeWeightedCA(p.role, p.attributes));
      p.marketValue = calcTransferValue(p);
      this.ensurePlayerSnapshot(p);
      const syncTarget = (arr?: DraftPlayer[]) => {
        const target = arr?.find(x => x.id === playerId);
        if (target) Object.assign(target, JSON.parse(JSON.stringify(p)));
      };
      syncTarget(club.squad);
      syncTarget(roster);
      return { ok: true, success: true, paBreak: paGain, note: t('lm.tm.devil_ok', { name: getPlayerDisplayName(p), gain: paGain, pa: p.pa }) };
    } else {
      p.fitness = Math.max(50, (p.fitness ?? 100) - (medLv >= 7 ? 12 : 24));
      p.injuredRounds = 1;
      if (medLv < 4) {
        p.tempAttrBuffs = p.tempAttrBuffs ?? [];
        p.tempAttrBuffs.push({
          id: `devil_overtrain_${this.state.seasonNumber}_${this.state.currentRound}`,
          label: t('lm.tm.devil_overtrain_tag'),
          attr: 'stamina',
          delta: -3,
          remainingRounds: 2,
        });
      }
      const syncTarget = (arr?: DraftPlayer[]) => {
        const target = arr?.find(x => x.id === playerId);
        if (target) {
          target.fitness = p.fitness;
          target.injuredRounds = p.injuredRounds;
          target.tempAttrBuffs = p.tempAttrBuffs ? JSON.parse(JSON.stringify(p.tempAttrBuffs)) : undefined;
        }
      };
      syncTarget(club.squad);
      syncTarget(roster);
      return { ok: true, success: false, note: t('lm.tm.devil_rest', { name: getPlayerDisplayName(p) }) };
    }
  }

  public generatePoachOffersIfEligible(): Array<NonNullable<LeagueSaveState['pendingPoachOffers']>[number]> {
    const curTier = this.state.currentTier ?? 7;
    if (curTier <= 1) return [];
    const round = this.state.currentRound ?? 1;
    const roster = this.getClubRoster();
    this.state.pendingPoachOffers = (this.state.pendingPoachOffers ?? []).filter(o => o.status === 'pending' || o.status === 'deferred');
    const existingIds = new Set(this.state.pendingPoachOffers.map(o => o.playerId));

    const candidates = roster.filter(p => {
      if (p.isPrologueCaptain || p.id === 'captain_lin_feng' || existingIds.has(p.id)) return false;
      if ((p.age ?? 24) > 23) return false;
      this.ensurePlayerSnapshot(p);
      const caGain = p.ca - (p.initialSnapshot?.ca ?? p.ca);
      const contrib = (p.seasonStats?.goals ?? 0) + (p.seasonStats?.assists ?? 0);
      return caGain >= 4 || contrib >= 4 || (p.pa ?? p.ca) >= 78;
    });

    if (candidates.length === 0) return [];
    const target = [...candidates].sort((a, b) => (b.ca - (b.initialSnapshot?.ca ?? b.ca)) - (a.ca - (a.initialSnapshot?.ca ?? a.ca)) || b.ca - a.ca)[0];
    const targetTier = Math.max(1, curTier - (Math.random() < 0.45 ? 2 : 1));
    const pyramidClubs = this.state.leaguePyramid?.[targetTier] ?? [];
    const clubName = pyramidClubs.length > 0
      ? pyramidClubs[Math.floor(Math.random() * pyramidClubs.length)].name
      : t('lm.poach.club_fb', { tier: getLeagueTierInfo(targetTier).shortLabel });
    const baseVal = target.marketValue ?? calcTransferValue(target);
    const offerPrice = Math.round(baseVal * (1.45 + Math.random() * 0.75));

    const poach = {
      id: `poach_${this.state.seasonNumber}_${round}_${target.id}`,
      playerId: target.id,
      playerName: target.name,
      role: target.role,
      age: target.age,
      ca: target.ca,
      pa: target.pa ?? target.ca,
      marketValue: baseVal,
      clubName,
      clubTier: targetTier,
      offerPrice,
      round,
      status: 'pending' as const,
      isAcademy: !!target.isAcademy,
      forcePoachRisk: 0,
    };
    poach.forcePoachRisk = this.computePoachForceRisk(poach, target);
    this.state.pendingPoachOffers.push(poach);
    return [poach];
  }

  /**
   * 计算豪门报价拒绝后的明牌强挖风险（0..35%）：
   * - 仅跨级豪门且报价 >= 1.85x 身价时触发；阵容<=18人/唯一门将/序章老队长恒为 0
   * - 青训提拔球员享有 75% 忠诚减免（低于 5% 直接归 0）
   */
  public computePoachForceRisk(
    poach: Pick<NonNullable<LeagueSaveState['pendingPoachOffers']>[number], 'playerId' | 'clubTier' | 'offerPrice' | 'marketValue' | 'isAcademy'>,
    player?: DraftPlayer
  ): number {
    const roster = this.getClubRoster();
    const club = this.getUserClub();
    const p = player ?? club.squad.find(x => x.id === poach.playerId) ?? roster.find(x => x.id === poach.playerId);
    if (roster.length <= 18) return 0;
    if (p?.role === 'GK' && roster.filter(x => x.role === 'GK').length <= 1) return 0;
    if (p?.isPrologueCaptain || p?.id === 'captain_lin_feng') return 0;

    const curTier = this.state.currentTier ?? 7;
    const tierGap = curTier - poach.clubTier;
    const ratio = poach.offerPrice / Math.max(1, poach.marketValue);
    if (tierGap <= 0 || ratio < 1.85) return 0;

    let risk = tierGap >= 2 ? 16 : 8;
    if (ratio >= 2.05) risk += 8;
    if (p?.morale === 'low') risk += 12;

    const userRank = this.getStandings().findIndex(r => r.isUser) + 1;
    if (userRank > 0 && userRank <= 3) risk -= 6;
    if (p && this.getCaptainId(club) === p.id) risk -= 10;

    risk = Math.max(0, Math.min(35, risk));
    if (p?.isAcademy || poach.isAcademy) {
      risk = Math.round(risk * 0.25);
      if (risk < 5) risk = 0;
    }
    return risk;
  }

  public respondToPoachOffer(poachId: string, decision: 'reject' | 'accept' | 'defer'): { ok: boolean; note: string; forced?: boolean } {
    const list = this.state.pendingPoachOffers ?? [];
    const item = list.find(o => o.id === poachId);
    if (!item) return { ok: false, note: t('lm.poach.err_not_found') };
    const roster = this.getClubRoster();
    const club = this.getUserClub();
    const p = club.squad.find(x => x.id === item.playerId) ?? roster.find(x => x.id === item.playerId);

    const finalizeDeparture = (forced: boolean): { ok: boolean; note: string; forced?: boolean } => {
      item.status = 'accepted';
      const rIdx = roster.findIndex(x => x.id === item.playerId);
      if (rIdx >= 0) roster.splice(rIdx, 1);
      const sIdx = club.squad.findIndex(x => x.id === item.playerId);
      if (sIdx >= 0) {
        club.squad.splice(sIdx, 1);
        club.starterIds = autoSelectStarters(club.squad, club.formation);
      }
      this.state.rosterSelectedIds = (this.state.rosterSelectedIds ?? []).filter(id => id !== item.playerId);
      this.addClubFunds(item.offerPrice);
      if (p) {
        recordBioEvent(this.state, p, this.state.seasonNumber, this.state.currentRound, BIO_EVENT.SOLD_OUT, item.clubName, item.offerPrice, item.clubTier);
        recordBioValuePoint(p, this.state.seasonNumber, this.state.currentRound, item.offerPrice, p.ca, BIO_VAL_TAG.TRANSFER);
        placeSoldUserPlayerInPyramid(this.state, p, item.clubName, item.clubTier);
        const wc = ensureWorldChronicle(this.state);
        wc.alumniWatch.unshift({
          playerId: p.id,
          name: p.name,
          role: p.role,
          age: p.age,
          soldPrice: item.offerPrice,
          soldSeason: this.state.seasonNumber,
          soldCA: p.ca,
          destClub: item.clubName,
          destTier: item.clubTier,
          simCA: p.ca,
          simValue: item.offerPrice,
          simGoals: 0,
          simAssists: 0,
        });
        wc.alumniWatch = wc.alumniWatch.slice(0, 8);
      }
      return {
        ok: true,
        forced,
        note: forced
          ? t('lm.poach.forced_out', { club: item.clubName, player: item.playerName, amt: formatAmount(item.offerPrice) })
          : t('lm.poach.accepted', { player: item.playerName, amt: formatAmount(item.offerPrice), club: item.clubName }),
      };
    };

    if (decision === 'reject') {
      const risk = this.computePoachForceRisk(item, p);
      if (risk > 0 && Math.random() * 100 < risk) {
        return finalizeDeparture(true);
      }
      item.status = 'rejected';
      if (p) {
        const tenseHold = risk >= 15 && !p.isAcademy;
        p.morale = tenseHold ? 'normal' : 'high';
        if (!tenseHold) {
          p.attributes.composure = Math.min(99, p.attributes.composure + 2);
        }
        recordBioEvent(this.state, p, this.state.seasonNumber, this.state.currentRound, BIO_EVENT.POACH_STAY, item.clubName, item.offerPrice, item.clubTier);
        const rP = roster.find(x => x.id === p.id);
        if (rP) {
          rP.morale = p.morale;
          rP.attributes.composure = p.attributes.composure;
          if (p.bio) rP.bio = JSON.parse(JSON.stringify(p.bio));
        }
        if (tenseHold) {
          return { ok: true, note: t('lm.poach.reject_tense', { club: item.clubName, player: item.playerName }) };
        }
      }
      return { ok: true, note: t('lm.poach.reject_bold', { club: item.clubName, player: item.playerName }) };
    }
    if (decision === 'defer') {
      item.status = 'deferred';
      return { ok: true, note: t('lm.poach.reject_polite', { club: item.clubName }) };
    }

    if (roster.length <= 18) {
      return { ok: false, note: t('lm.poach.err_min18') };
    }
    if (p?.role === 'GK' && roster.filter(x => x.role === 'GK').length <= 1) {
      return { ok: false, note: t('lm.poach.err_last_gk') };
    }
    return finalizeDeparture(false);
  }

  public getLatestNewspaperIssue() {
    const wc = ensureWorldChronicle(this.state);
    return wc.issues[0] ?? null;
  }

  public getNewspaperIssues() {
    const wc = ensureWorldChronicle(this.state);
    return wc.issues;
  }

  public markNewspaperRead(round: number): void {
    const wc = ensureWorldChronicle(this.state);
    const issue = wc.issues.find(i => i.round === round && i.season === (this.state.seasonNumber ?? 1));
    if (issue) issue.unread = false;
  }

  public answerNewsCoachPrompt(round: number, choice: 'A' | 'B'): { ok: boolean; note?: string } {
    const wc = ensureWorldChronicle(this.state);
    const issue = wc.issues.find(i => i.round === round && i.season === (this.state.seasonNumber ?? 1));
    const item = issue?.lead.coachPrompt ? issue.lead : issue?.briefs.find(b => b.coachPrompt);
    if (!item?.coachPrompt || item.coachPrompt.chosen) return { ok: false };
    item.coachPrompt.chosen = choice;
    const chosenOpt = choice === 'A' ? item.coachPrompt.optA : item.coachPrompt.optB;
    if (chosenOpt.moraleShift && item.playerId) {
      const club = this.getUserClub();
      const p = club.squad.find(x => x.id === item.playerId);
      if (p) p.morale = chosenOpt.moraleShift;
    }
    return { ok: true, note: chosenOpt.effectNote };
  }

  public getPendingPoachOffers() {
    return (this.state.pendingPoachOffers ?? []).filter(o => o.status === 'pending' || o.status === 'deferred');
  }

  public getU21GoldenBoyLeaderboard(limit = 5): Array<{
    playerId: string;
    name: string;
    clubName: string;
    isUser: boolean;
    role: string;
    age: number;
    ca: number;
    goals: number;
    assists: number;
    score: number;
  }> {
    const rows: Array<{
      playerId: string;
      name: string;
      clubName: string;
      isUser: boolean;
      role: string;
      age: number;
      ca: number;
      goals: number;
      assists: number;
      score: number;
    }> = [];
    for (const c of this.state.clubs) {
      for (const p of c.squad) {
        if ((p.age ?? 24) > 21) continue;
        const g = p.seasonStats?.goals ?? 0;
        const a = p.seasonStats?.assists ?? 0;
        const caGain = p.initialSnapshot ? Math.max(0, p.ca - p.initialSnapshot.ca) : 0;
        const score = g * 4 + a * 3 + caGain * 2 + Math.round(p.ca * 0.25);
        rows.push({
          playerId: p.id,
          name: p.name,
          clubName: c.name,
          isUser: c.isUser,
          role: p.role,
          age: p.age,
          ca: p.ca,
          goals: g,
          assists: a,
          score,
        });
      }
    }
    return rows.sort((x, y) => y.score - x.score || y.ca - x.ca).slice(0, limit);
  }

  // ==================== 8. 全 7 级演播室跨级别数据查询 API ====================

  public getTierClubs(tier: number): ClubDirectoryEntry[] {
    const curTier = this.state.currentTier ?? 7;
    if (tier === curTier && this.state.phase !== 'SEASON_END') {
      const entries = getWorldTierEntries(this.state, tier);
      return this.state.clubs.map(c => {
        const dir = entries.find(e => e.id === c.id);
        return {
          id: c.id,
          name: c.name,
          nameEn: c.nameEn ?? dir?.nameEn,
          shortName: c.shortName,
          shortNameEn: c.shortNameEn ?? dir?.shortNameEn,
          primaryColor: c.primaryColor,
          secondaryColor: c.secondaryColor,
          awayPrimaryColor: c.awayPrimaryColor,
          awaySecondaryColor: c.awaySecondaryColor,
          visuals: c.visuals ?? dir?.visuals,
          baseStrength: Math.round(c.squad.reduce((s, p) => s + p.ca, 0) / Math.max(1, c.squad.length)),
          tier,
          squad: c.squad,
          formation: c.formation,
          style: c.style,
          ecoTag: c.ecoTag,
          lastSeasonTier: dir?.lastSeasonTier ?? tier,
          lastSeasonRank: dir?.lastSeasonRank,
          clubHistory: dir?.clubHistory,
        };
      });
    }
    return getWorldTierEntries(this.state, tier);
  }

  public getTierStandings(tier: number): StandingRow[] {
    return getWorldTierStandings(this.state, tier, this.getStandings());
  }

  public getTierTotalRounds(tier: number): number {
    if (tier === (this.state.currentTier ?? 7)) return this.getTotalRegularRounds();
    return getWorldTierTotalRounds(this.state, tier);
  }

  public getTierCurrentRound(tier: number): number {
    if (tier === (this.state.currentTier ?? 7)) return this.state.currentRound;
    ensureWorldPyramidIntegrity(this.state);
    return this.state.worldTierSeasons?.[tier]?.currentRound ?? 1;
  }

  public getTierFixtures(tier: number, round?: number): Array<{
    round: number;
    homeClubId: string;
    awayClubId: string;
    played: boolean;
    homeGoals: number;
    awayGoals: number;
  }> {
    const targetRound = round ?? this.getTierCurrentRound(tier);
    if (tier === (this.state.currentTier ?? 7)) {
      return this.state.fixtures
        .filter(f => f.stage === 'regular' && f.round === targetRound)
        .map(f => ({
          round: f.round,
          homeClubId: f.homeClubId,
          awayClubId: f.awayClubId,
          played: f.played,
          homeGoals: f.homeGoals,
          awayGoals: f.awayGoals,
        }));
    }
    ensureWorldPyramidIntegrity(this.state);
    const ws = this.state.worldTierSeasons?.[tier];
    if (!ws) return [];
    return ws.fixtures
      .filter(f => f.round === targetRound)
      .map(f => ({
        round: f.round,
        homeClubId: f.homeClubId,
        awayClubId: f.awayClubId,
        played: f.played,
        homeGoals: f.homeGoals ?? 0,
        awayGoals: f.awayGoals ?? 0,
      }));
  }

  private getTierPlayerRows(tier: number): Array<{
    player: DraftPlayer;
    clubId: string;
    clubName: string;
    isUserClub: boolean;
    avgRating: number;
  }> {
    const entries = this.getTierClubs(tier);
    const rows: Array<{ player: DraftPlayer; clubId: string; clubName: string; isUserClub: boolean; avgRating: number }> = [];
    for (const c of entries) {
      const isUser = c.id === this.state.userClubId;
      for (const p of c.squad ?? []) {
        const rm = p.seasonStats?.ratingMatches ?? 0;
        const rs = p.seasonStats?.ratingSum ?? 0;
        const avgRating = rm > 0 ? Math.round((rs / rm) * 10) / 10 : 6.5;
        rows.push({ player: p, clubId: c.id, clubName: c.name, isUserClub: isUser, avgRating });
      }
    }
    return rows;
  }

  public getTierTopScorers(tier: number, limit = 15) {
    return this.getTierPlayerRows(tier)
      .filter(r => (r.player.seasonStats?.goals ?? 0) > 0 || (r.player.seasonStats?.appearances ?? 0) > 0)
      .sort((a, b) =>
        (b.player.seasonStats.goals - a.player.seasonStats.goals) ||
        (b.player.seasonStats.assists - a.player.seasonStats.assists) ||
        (b.player.ca - a.player.ca)
      )
      .slice(0, limit);
  }

  public getTierTopAssisters(tier: number, limit = 15) {
    return this.getTierPlayerRows(tier)
      .filter(r => (r.player.seasonStats?.assists ?? 0) > 0 || (r.player.seasonStats?.appearances ?? 0) > 0)
      .sort((a, b) =>
        (b.player.seasonStats.assists - a.player.seasonStats.assists) ||
        (b.player.seasonStats.goals - a.player.seasonStats.goals) ||
        (b.player.ca - a.player.ca)
      )
      .slice(0, limit);
  }

  public getTierGoldenBoy(tier: number, limit = 15) {
    return this.getTierPlayerRows(tier)
      .filter(r => (r.player.age ?? 24) <= 21)
      .map(r => {
        const g = r.player.seasonStats?.goals ?? 0;
        const a = r.player.seasonStats?.assists ?? 0;
        const score = g * 4 + a * 3 + Math.round(r.player.ca * 0.3);
        return { ...r, score };
      })
      .sort((a, b) => (b.score - a.score) || (b.player.ca - a.player.ca))
      .slice(0, limit);
  }

  public hasAlumniInTier(tier: number): boolean {
    return this.getTierClubs(tier).some(c => c.id !== this.state.userClubId && (c.squad ?? []).some(p => p.formerUserClub));
  }

  public hasChenXiaoyuInTier(tier: number): boolean {
    return this.getTierClubs(tier).some(c => (c.squad ?? []).some(p => p.id === CHEN_XIAOYU_ID));
  }
}
