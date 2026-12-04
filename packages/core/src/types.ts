/**
 * @fm-league/core - FM27 风格轻度 Rogue 联赛核心类型
 */

import {
  FormationName,
  PlayerAttributes,
  PlayerDuty,
  PlayerInput,
  TacticalStyle,
} from '../../engine/src/types';
import { CommandCard, ElementId } from './CommandCards';
import type {
  V6AstrolabeState,
  V6DirectiveEnchantId,
  V6RelicId,
  V6SeasonRogueState,
} from './v6/types';
import type { PlayerBioCompact } from './PlayerBiography';

export type PlayerTier = 'S' | 'A' | 'B' | 'C';
export type PlayerMorale = 'low' | 'normal' | 'high';
export type YouthTicketTier = 'local' | 'regional' | 'overseas';
export type YouthRarity = 'bronze' | 'silver' | 'gold' | 'prismatic';

export interface TempTraitBuff {
  trait: string;
  tier: 'silver' | 'gold';
  remainingMatches: number;
}

export interface TempAttrBuff {
  id: string;
  label: string;
  attr?: keyof PlayerAttributes;
  delta?: number;
  /** 每场赛后额外体能损耗（如吹风机枷锁） */
  fitnessDrainPerMatch?: number;
  remainingRounds: number;
}

export interface DraftPlayer extends Omit<PlayerInput, 'formationFamiliarity'> {
  nameEn?: string;         // 英文/拉丁转写显示名（多语言展示用，不参与核心逻辑判断）
  ca: number;              // 综合能力 55 - 92
  cost: number;            // 选秀预算点 (40 - 130)
  tier: PlayerTier;
  age: number;
  trait?: string;          // 球员原型与特质展示文本
  traits?: string[];       // 实装引擎词条列表
  goldTraits?: string[];   // FC26 金标 PlayStyle+（2倍加成）
  silverTraits?: string[]; // FC26 银标 PlayStyle（基础加成）
  tempTraits?: TempTraitBuff[]; // 赛后肉鸽等获得的临时特质（持续若干轮后自动过期）
  tempAttrBuffs?: TempAttrBuff[]; // 赛后肉鸽/事件获得的限时属性爆发或枷锁
  hiddenTrait?: string;    // 触发式隐藏词条（未觉醒前不显示名称）
  seasonYellowsSinceBan?: number;
  suspendedRounds?: number;
  injuredRounds?: number;
  strainWarning?: boolean;
  morale?: PlayerMorale;
  isNewSigning?: boolean;
  pa?: number;             // 潜力上限 (Potential Ability, 45-96)
  scoutFogLevel?: 0 | 1 | 2; // 0=迷雾, 1=一阶体测, 2=二阶精测/已入队公开
  paEstMin?: number;       // 迷雾状态下 PA 下限预估
  paEstMax?: number;       // 迷雾状态下 PA 上限预估
  marketValue?: number;    // 动态转会估值缓存
  initialSnapshot?: { ca: number; marketValue: number; age: number; seasonJoined: number }; // 入队快照（用于成长对比）
  growthTitle?: string;    // 队内成长头衔（青训学徒/一线新星/队内王牌/联赛金童）
  lastCaDelta?: number;    // 上赛季结算 CA 涨跌变化
  seasonGrowthXp?: number;   // 赛季内逐场累积的成长进度 (0~100)
  seasonAttrGained?: number; // 赛季内已实时兑换的属性成长步数（用于赛季末差额补齐）
  devilTrainSuccessCount?: number; // 魔鬼特训生涯累计成功突破次数（上限 2 次）
  isAcademy?: boolean;     // 青训学院提拔新星（天生高阵型熟练度）
  paBreakthroughCount?: number;  // 青训破限累计触发次数（生涯上限 3 次）
  paBreakthroughSeason?: number; // 上次触发青训破限的赛季号（每季最多 1 次）
  youthTicketTier?: YouthTicketTier; // 青训刮刮乐试训券档位
  youthRarity?: YouthRarity;         // 青训刮刮乐品质（铜/银/金/彩稀世）
  youthScoutHint?: string;           // 刮开前可见的球探暗号 i18n 键
  youthScratched?: boolean;          // 是否已刮开银膜涂层
  youthScratchPct?: number;          // 当前刮开进度 (0..100)
  sourceClubId?: string;             // 真实来源俱乐部 ID（7 级金字塔）
  sourceClubName?: string;           // 真实来源俱乐部名
  sourceClubTier?: number;           // 真实来源俱乐部所属级别
  marketTag?: 'relegated_sale' | 'contract_year' | 'u21_loan' | 'tier_starter';
  isLoanedIn?: boolean;              // 本赛季租借加盟（季末自动归队或买断）
  loanFromClubId?: string;
  loanFromClubName?: string;
  loanBuyoutFee?: number;
  sellOnClausePct?: number;          // 20% 二次转会分成条款
  joinedSeason?: number;             // 外部引援入队赛季（本赛季新援须待满一赛季方可出售，青训与开档阵容不写入）
  isPrologueCaptain?: boolean; // 序章老队长 #10 梅利纳（首季游子归家碾压卡，季末退役转教练）
  isCaptainSuccessor?: boolean; // 继承老队长 #10 梅利纳衣钵的接班人
  formerUserClub?: boolean; // 曾效力玩家俱乐部（转投 AI 后触发旧将反戈提示）
  isStarred?: boolean;     // 玩家收藏/常用标记（换人与名单置顶）
  coreTag?: 'veteran' | 'balanced' | 'wonderkid'; // 开局三核开包原型标签
  agingArchetype?: 'prodigy_early' | 'standard' | 'late_bloomer' | 'gk_longevity'; // 差异化巅峰/衰老曲线模板
  careerInjuries?: number; // 生涯累计伤病次数（伤病越多断崖与退役越早）
  retiringAfterSeason?: boolean; // 新赛季开局标记：本赛季结束后正式退役（给玩家一整个赛季的换血预期）
  formationFamiliarity?: Partial<Record<FormationName, number>>; // 0-100 各阵型个人熟练度
  careerStats?: {
    seasons: number;
    appearances: number;
    goals: number;
    assists: number;
    cleanSheets: number;
    championships: number;
  };
  seasonStats: {
    appearances: number;
    goals: number;
    assists: number;
    cleanSheets: number;
    yellowCards: number;
    redCards: number;
    tackles?: number;
    interceptions?: number;
    passes?: number;
    passesSuccess?: number;
    distanceM?: number;
    saves?: number;
    ratingSum?: number;
    ratingMatches?: number;
  };
  /** 紧凑无上限球员生涯传记（逐季台账 + 重点事件 + 身价曲线） */
  bio?: PlayerBioCompact;
}

export type PerkCategory = 'attack' | 'defense' | 'control';

export interface TacticalPerk {
  id: string;
  name: string;
  description: string;
  category: PerkCategory;
  rarity: 'common' | 'rare' | 'epic';
  effect: {
    passingBonus?: number;
    shootingBonus?: number;
    defendingBonus?: number;
    paceBonus?: number;
    staminaBonus?: number;
    goalkeepingBonus?: number;
    dribblingBonus?: number;
    composureBonus?: number;
    strengthBonus?: number;
    positioningBonus?: number;
    startEnergyBonus?: number;
    elementDropBonus?: number;
    fitnessRecoveryBonus?: number;
    youthGrowthBonus?: number;
    corruptedCardBoost?: number;
  };
}

export type CrestShapeId =
  | 'classic_shield' | 'heater_shield' | 'pointed_shield' | 'banner_shield'
  | 'english_crest' | 'spanish_shield' | 'french_shield' | 'swiss_shield'
  | 'circle_seal' | 'double_ring' | 'laurel_circle' | 'oval_badge'
  | 'diamond_badge' | 'tall_diamond' | 'hexagon' | 'octagon'
  | 'pentagon' | 'ribbon_shield' | 'crown_shield' | 'retro_crest';

export type CrestPatternId =
  | 'solid' | 'split_v' | 'split_h' | 'quarters'
  | 'stripes_3' | 'stripes_5' | 'hoops_3' | 'hoops_5'
  | 'sash_right' | 'sash_left' | 'chevron_up' | 'chevron_down'
  | 'double_chevron' | 'cross' | 'saltire' | 'center_pale'
  | 'center_fess' | 'sunburst' | 'checker' | 'chief_band';

export type CrestEmblemId =
  | 'dragon' | 'bull' | 'eagle' | 'horse'
  | 'crown' | 'star' | 'triple_star' | 'laurel'
  | 'tower' | 'sword' | 'crossed_swords' | 'anchor'
  | 'flame' | 'bolt' | 'football' | 'compass'
  | 'oak_leaf' | 'lighthouse' | 'gem' | 'wing';

export type JerseyCollarId =
  | 'crew' | 'vneck' | 'polo' | 'mandarin'
  | 'raglan' | 'retro_lace' | 'y_collar' | 'split_v'
  | 'broad_v' | 'contrast_crew' | 'henley' | 'overlap_v';

export type JerseyPatternId =
  | 'solid' | 'vertical_stripes' | 'pinstripes' | 'center_stripe'
  | 'hoops' | 'thin_hoops' | 'chest_band' | 'sash_right'
  | 'sash_left' | 'half_split' | 'quarters' | 'chevron'
  | 'double_chevron' | 'v_yoke' | 'shoulder_yoke' | 'diamond_argyle'
  | 'diagonal_stripes' | 'gradient_fade' | 'checker_fade' | 'side_panels';

export type JerseyTrimId =
  | 'classic_cuff' | 'double_cuff' | 'piping_clean' | 'shoulder_stripes'
  | 'sponsor_bar' | 'sponsor_crest' | 'side_piping' | 'hem_band'
  | 'retro_shield_patch' | 'minimal_stitch' | 'gold_piping' | 'chevron_cuff'
  | 'athletic_mesh' | 'diagonal_cuff' | 'twin_chest_lines' | 'armband_accent'
  | 'collar_placket' | 'vintage_block' | 'club_stripe_cuff' | 'heritage_trim';

export interface ClubCrestConfig {
  shape: CrestShapeId;
  pattern: CrestPatternId;
  emblem: CrestEmblemId;
  baseColor: string;
  patternColor: string;
  frameColor: string;
  emblemColor: string;
  emblemAccentColor?: string;
}

export interface ClubKitConfig {
  collar: JerseyCollarId;
  pattern: JerseyPatternId;
  trim: JerseyTrimId;
  baseColor: string;
  patternColor: string;
  trimColor: string;
  numberColor?: string;
}

export interface ClubVisualConfig {
  crest: ClubCrestConfig;
  homeKit: ClubKitConfig;
  awayKit: ClubKitConfig;
}

export interface ClubDirectoryEntry {
  id: string;
  name: string;
  nameEn?: string;
  shortName: string;
  shortNameEn?: string;
  primaryColor: string;
  secondaryColor: string;
  awayPrimaryColor?: string;
  awaySecondaryColor?: string;
  visuals?: ClubVisualConfig;
  baseStrength: number;
  tier?: number;
  squad?: DraftPlayer[];
  formation?: FormationName;
  style?: TacticalStyle;
  ecoTag?: string;
  lastSeasonTier?: number;
  lastSeasonRank?: number;
  clubHistory?: Array<{ season: number; tier: number; rank: number; points: number }>;
}

export interface WorldTierFixture {
  round: number;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  goalScorerIds?: string[];
  assistPlayerIds?: string[];
}

export interface WorldTierSeasonState {
  tier: number;
  standings: StandingRow[];
  fixtures: WorldTierFixture[];
  currentRound: number;
  finished: boolean;
}

export interface LeagueTierDef {
  tier: number; // 1 = 最高级超级联赛, 7 = 最低级社区业余联赛
  name: string;
  shortLabel: string;
  teamCount: number;
  baseCA: number;
  promoteCount: number;
  relegateCount: number;
  metaMul: number;
}

export interface LeagueClub {
  id: string;
  name: string;
  nameEn?: string;
  shortName: string;
  shortNameEn?: string;
  primaryColor: string;
  secondaryColor: string;
  awayPrimaryColor?: string;
  awaySecondaryColor?: string;
  visuals?: ClubVisualConfig;
  isUser: boolean;
  formation: FormationName;
  style: TacticalStyle;
  squad: DraftPlayer[];        // 16~26人名单
  starterIds: string[];        // 11人首发ID（按阵型槽位顺序）
  captainId?: string;          // 场上队长袖标归属球员 ID
  perks: TacticalPerk[];       // 本赛季激活的 Rogue 战术词条
  ecoTag?: string;             // AI 球队生态招牌标签（青春风暴/铁血老兵/传控大师等）
  isRival?: boolean;           // 跨赛季宿敌标记
  gridSlots?: Record<number, { col: number; row: number }>; // FM27 5×6 格子微调坐标
  slotDuties?: Record<number, PlayerDuty>; // 各槽位同位置职责风格
}

export interface FixtureMatch {
  id: string;
  round: number;               // 1..34 常规赛双循环
  stage: 'regular' | 'semi' | 'final' | 'third';
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  homeXG: number;
  awayXG: number;
}

export interface StandingRow {
  clubId: string;
  clubName: string;
  isUser: boolean;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  form: Array<'W' | 'D' | 'L'>;
}

export type LeaguePhase =
  | 'INIT_DRAFT'
  | 'SUMMER_WINDOW'
  | 'WINTER_WINDOW'
  | 'REGULAR_SEASON'
  | 'RE_DRAFT'
  | 'PLAYOFF_SEMI'
  | 'PLAYOFF_FINAL'
  | 'SEASON_END';

export type CorePackLine = 'DEF' | 'MID' | 'ATT';

export interface CorePackDraftState {
  step: number; // 0=防守, 1=中场, 2=前锋, 3=完成
  lines: CorePackLine[];
  currentChoices: DraftPlayer[];
  pickedCores: DraftPlayer[];
}

export type BrokerOutcomeTier = 'bust' | 'solid' | 'gem' | 'superstar';

export interface PendingBrokerResult {
  boxTier: 'small' | 'large';
  outcome: BrokerOutcomeTier;
  outcomeLabel: string;
  player: DraftPlayer;
  sellPrice: number;
  note: string;
}

export type MetaBranch =
  | 'academy'
  | 'scout'
  | 'finance'
  | 'transfer'
  | 'medical'
  | 'training_ground'
  | 'stadium'
  | 'analytics';
export type MetaLevels = Record<MetaBranch, number>;

export interface TransferOffer {
  id: string;
  clubName: string;
  offerPrice: number;
  isGiant?: boolean;
}

export interface TransferListing {
  playerId: string;
  playerName: string;
  role: PlayerInput['role'];
  ca: number;
  pa: number;
  age: number;
  baseValue: number;
  offers: TransferOffer[];
}

export type YouthTargetPositionGroup = 'ALL' | 'GK' | 'DEF' | 'MID' | 'ATT';

export interface YouthAcademyTargetConfig {
  positionGroup: YouthTargetPositionGroup;
  formation: FormationName | 'AUTO';
  style: TacticalStyle | 'AUTO';
}

export interface YouthAcademyState {
  seasonNumber: number;
  freeRefreshesLeft: number;
  paidRefreshesUsed: number;
  candidates: DraftPlayer[];
  overseasPackUsed: boolean;
  targetConfig?: YouthAcademyTargetConfig;
}

export interface TransferNegotiationState {
  player: DraftPlayer;
  sellerClubId: string;
  sellerClubName: string;
  sellerTier: number;
  mode: 'buy' | 'loan';
  askingPrice: number;
  reservePrice: number;
  loanBuyoutFee?: number;
  patience: number;
  maxPatience: number;
  round: number;
  sellOnEnabled: boolean;
  rivalBidRaised?: boolean;
  lastFeedback?: string;
  status: 'open' | 'accepted' | 'collapsed';
}

export interface TransferMarketState {
  seasonNumber: number;
  freeRefreshesLeft: number;
  paidRefreshesUsed: number;
  marketPool: DraftPlayer[];
  listings: TransferListing[];
  windowListedIds?: string[];
  mysteryBoxSmallUsed: boolean;
  mysteryBoxLargeUsed: boolean;
  privateTrainCount: number;
  pendingBrokerResult?: PendingBrokerResult | null;
  activeNegotiation?: TransferNegotiationState | null;
  collapsedPlayerIds?: string[];
  negotiationPriceCache?: Record<string, { askingPrice: number; reservePrice: number }>;
}

export interface ScoutClubMission {
  clubId: string;
  clubName: string;
  clubTier: number;
  roundsLeft: number;
  gain: number;
}

export interface TacticalMasteryData {
  formations: Record<FormationName, number>;
  styles: Record<TacticalStyle, number>;
}

export type StorylineId = 'underdog' | 'revenge' | 'veteran' | 'wonderkid';

export interface SeasonStoryline {
  id: StorylineId;
  title: string;
  description: string;
  rivalClubId?: string;
  rivalClubName?: string;
}

export interface SeasonStoryProgressState {
  storylineId: StorylineId;
  /** 已完成幕数：0=未完成第1幕 .. 3=全3幕收官 */
  act: 0 | 1 | 2 | 3;
  /** 已满足数值条件、待在下一个非里程碑轮 3 选 1 弹出的幕次 */
  pendingAct?: 1 | 2 | 3;
  /** 触发时的顺逆境分支（决定剧情文案与 A/B/C 策略方向） */
  pendingBranch?: 'surge' | 'crisis';
  /** 触发原因摘要（展示于档案弹层横幅） */
  pendingReason?: string;
  /** 最近一次完成或触发主线卡的轮次 */
  lastActRound?: number;
  /** 若玩家在 3 选 1 放弃未选，进入冷却轮次 */
  cooldownRounds?: number;
  choicesMade: Array<{ act: 1 | 2 | 3; choiceKey: 'A' | 'B' | 'C'; label: string }>;
  /** 动态数值追踪器 */
  top4PointsEarned?: number;
  veteranGoalInvolvements?: number;
  veteranApps?: number;
  u23GoalInvolvements?: number;
  u23Apps?: number;
  u23StartCaMap?: Record<string, number>;
  rivalFirstMatchPlayed?: boolean;
  rivalFirstMatchWon?: boolean;
  rivalSecondMatchPlayed?: boolean;
  winStreak?: number;
  winlessStreak?: number;
  last3RoundPoints?: number[];
  /** 本轮是否击败强队（供逆袭剧本 3 选 1 稀有度上浮） */
  beatTop4ThisRound?: boolean;
  /** 本轮是否击败宿敌（供复仇剧本 3 选 2） */
  beatRivalThisRound?: boolean;
  /** 下轮是否对阵宿敌（供复仇剧本赛前刺刀卡） */
  nextOppIsRival?: boolean;
}

export interface StoryChoiceOption {
  id: string;
  label: string;
  effectDesc: string;
  effect?: TacticalPerk['effect'];
  metaPointsDelta?: number;
  youngBoost?: boolean;
  veteranBoost?: boolean;
}

export type ChronicleId =
  | 'pyramid_climb'
  | 'relegation_fight'
  | 'captain_torch'
  | 'scout_poach'
  | 'academy_roots'
  | 'tactician_path'
  | 'rival_chronicle';

export interface ChronicleProgress {
  id: ChronicleId;
  title: string;
  subtitle: string;
  artId: string;
  status: 'locked' | 'active' | 'completed';
  chapter: number;
  maxChapters: number;
  startSeason?: number;
  endSeason?: number;
  startTier?: number;
  endTier?: number;
  keyPeople: string[];
  choicesMade: string[];
  statSnapshot: string;
  memorableMoment?: string;
  flags: string[];
}

export type MatchWeather = 'sunny' | 'rain' | 'wind' | 'heat';
export type PrepTrainingKind = 'physio' | 'tactical' | 'mentor' | 'sharp';

export interface OpponentIntelRecord {
  clubId: string;
  familiarity: number;
  playedCount: number;
  wins: number;
  draws: number;
  losses: number;
  lastScore?: string;
}

export type ScoutingZoneId = 'defense' | 'wings' | 'midfield' | 'gk_core';
export type ScoutRewardKind = 'buff_debuff' | 'skill_overclock';
export type TacticalElementKey = 'press' | 'pass' | 'wing' | 'iron' | 'blitz';

export interface ScoutingZoneIntel {
  id: ScoutingZoneId;
  label: string;
  scanned: boolean;
  keyPlayerName: string;
  summary: string;
  anomalyTag?: string;
  isWeakZone: boolean;
}

export interface OpponentWeaknessDebuff {
  targetLine: 'GK' | 'DEF' | 'MID' | 'ATT' | 'ALL';
  pacePenalty?: number;
  defendingPenalty?: number;
  composurePenalty?: number;
  goalkeepingPenalty?: number;
  passingPenalty?: number;
  shootingPenalty?: number;
  label: string;
}

export interface OpponentClueItem {
  id: string;
  text: string;
  isSmoke?: boolean;
  confidence: 'high' | 'mid' | 'low';
  debunked?: boolean;
}

export interface OpponentCounterOption {
  id: string;
  label: string;
  desc: string;
  isCorrect: boolean;
  targetZone?: ScoutingZoneId;
  counterElements?: TacticalElementKey[];
  counterStyles?: TacticalStyle[];
  oppDebuff?: OpponentWeaknessDebuff;
  buff: {
    passingBonus?: number;
    shootingBonus?: number;
    defendingBonus?: number;
    paceBonus?: number;
    energyBonus?: number;
    note: string;
  };
}

export type ScoutOppTokenKind = 'weakness' | 'threat' | 'smoke' | 'solid';
export type ScoutMatchupOutcome = 'exploit' | 'lockdown' | 'overclock' | 'clash' | 'smoke_trap';

export interface ScoutBoardOppToken {
  zoneId: ScoutingZoneId;
  zoneLabel: string;
  playerName: string;
  shirtNumber: number;
  role: string;
  ca: number;
  statLabel: string;
  statValue: number;
  counterAttr: 'pace' | 'shooting' | 'passing' | 'defending' | 'composure';
  counterAttrLabel: string;
  kind: ScoutOppTokenKind;
  revealed: boolean;
  tag: string;
  detail: string;
  rewardZone: 'ATT' | 'MID' | 'DEF';
}

export interface ScoutBoardUserToken {
  playerId: string;
  playerName: string;
  shirtNumber: number;
  role: string;
  ca: number;
  slotTag: string;
  attrs: {
    pace: number;
    shooting: number;
    passing: number;
    defending: number;
    composure: number;
  };
  topStatLabel: string;
}

export interface ScoutMatchupLink {
  userPlayerId: string;
  userPlayerName: string;
  oppZoneId: ScoutingZoneId;
  oppPlayerName: string;
  outcome: ScoutMatchupOutcome;
  headline: string;
  compareText: string;
  rewardSummary: string;
  discountZone?: 'ATT' | 'MID' | 'DEF';
  bonusStartTp?: number;
  skillOverclock?: boolean;
}

export interface OpponentMatchupIntel {
  oppClubId: string;
  oppClubName: string;
  oppFormation?: FormationName;
  familiarity: number;
  recentFormText: string;
  h2hText: string;
  clues: OpponentClueItem[];
  counters: OpponentCounterOption[];
  chosenCounterId?: string;
  spotCorrect?: boolean;
  scoutedThisRound?: boolean;
  analysisPoints?: number;
  maxAnalysisPoints?: number;
  usedDebunk?: boolean;
  zones?: ScoutingZoneIntel[];
  chosenRewardKind?: ScoutRewardKind;
  mastery?: 'master' | 'standard';
  counterElements?: TacticalElementKey[];
  counterStyles?: TacticalStyle[];
  activeDebuff?: OpponentWeaknessDebuff;
  masteryBonusElement?: TacticalElementKey;
  /** 更衣室磁力对位黑板数据（旧版兼容） */
  oppTokens?: ScoutBoardOppToken[];
  userTokens?: ScoutBoardUserToken[];
  boardLinks?: ScoutMatchupLink[];
  maxBoardLinks?: number;
  boardLocked?: boolean;
  v6DiscountZones?: Array<'ATT' | 'MID' | 'DEF'>;
  v6BonusStartTp?: number;
  v6SkillOverclock?: boolean;
  /** 新版 11v11 战术推演：3 个阵型弱点 + 共享战术点（基础4 + 分析室0~2 + 熟悉度0~1 + 临时0~1 = 4~8点） */
  tacticalWeaknesses?: TacticalWeaknessNode[];
  tacticalMoves?: TacticalMoveRecord[];
  tacticalReinforces?: TacticalReinforceRecord[];
  maxTacticalMoves?: number;
  /** 本场临时额外战术点（深度侦察或高阶赛后情报卡提供，单场上限 +1） */
  tempBonusTacticalMoves?: number;
}

export type TacticalPitchLine = 'DEF' | 'MID' | 'ATT';

export interface TacticalWeaknessNode {
  id: string;
  oppSlotIdx: number;
  playerId: string;
  playerName: string;
  shirtNumber: number;
  role: string;
  line: TacticalPitchLine;
  weaknessTitle: string;
  weaknessDetail: string;
  dossierClue?: string;
  envelopeOpened?: boolean;
  rewardZone: 'ATT' | 'MID' | 'DEF';
  rewardType: 'discount_zone' | 'bonus_tp' | 'skill_overclock';
  rewardSummary: string;
  hit: boolean;
}

export interface TacticalMoveRecord {
  moveIndex: number;
  userSlotIdx: number;
  userPlayerId: string;
  userPlayerName: string;
  userShirtNumber: number;
  userRole: string;
  oppSlotIdx: number;
  oppPlayerName: string;
  oppShirtNumber: number;
  oppRole: string;
  hitWeaknessId?: string;
  hit: boolean;
  headline: string;
  rewardSummary: string;
}

export interface TacticalReinforceRecord {
  actionIndex: number;
  userSlotIdx: number;
  playerId: string;
  playerName: string;
  shirtNumber: number;
  role: string;
  line: TacticalPitchLine;
  helperSlotIndices: number[];
  headline: string;
  buffSummary: string;
}

export interface InterMatchPrepState {
  round: number;
  actionsLeft: number;
  doneTraining?: PrepTrainingKind;
  weather: MatchWeather;
  matchupIntel?: OpponentMatchupIntel | null;
  playerTalk?: {
    id: string;
    playerId: string;
    playerName: string;
    role: string;
    prompt: string;
    optA: { label: string; effectDesc: string; kind: 'promise_start' | 'promise_sub' | 'rest' | 'boost' };
    optB: { label: string; effectDesc: string; kind: 'promise_start' | 'promise_sub' | 'rest' | 'boost' };
    resolved?: boolean;
    chosenLabel?: string;
  } | null;
  nextMatchBuff?: {
    playerId?: string;
    passingBonus?: number;
    shootingBonus?: number;
    composureBonus?: number;
    defendingBonus?: number;
    paceBonus?: number;
    energyBonus?: number;
    note?: string;
  };
}

export interface PendingStoryEvent {
  id: string;
  kind: 'briefing' | 'choice';
  round: number;
  badge: string;
  title: string;
  body: string;
  chronicleId?: ChronicleId;
  artId?: string;
  options: StoryChoiceOption[];
}

export interface DraftState {
  targetSquadSize: number;     // 默认 16 人
  budgetTotal: number;         // 默认 1280 预算点 + Meta 财政加成
  budgetRemaining: number;
  currentSetIndex: number;     // 0..3 (4轮 Shuffle Set，每轮从20人池里选4人)
  picksInCurrentSet: number;
  refreshesRemaining: number;  // 局外球探天赋提供的候选池刷新次数
  currentPool: DraftPlayer[];  // 当前可见的候选池
}

export interface ReDraftOffer {
  roundCompleted: number;
  candidates: DraftPlayer[];   // 6名新候选球员
  perkChoices: TacticalPerk[]; // 3~4张 Rogue 战术词条卡
  maxSwaps: number;            // 本次最多替换人数（默认2，财政Lv3为3）
  swapsUsed: number;
  perkChosen: boolean;
}

export interface SeasonBonusOption {
  id: string;
  kind: 'v6_legacy' | 'youth_awaken' | 'meta_jackpot' | 'command_pack';
  title: string;
  subtitle: string;
  badge: string;
}

export type SeasonMemoryKind =
  | 'LATE_WINNER'
  | 'COMEBACK'
  | 'CONTROVERSY'
  | 'HEROIC'
  | 'UPSET'
  | 'GOAL_FEST'
  | 'RED_CARD_STAND'
  | 'AWAKENING'
  | 'TITLE_CLASH';

export interface SeasonMemory {
  id: string;
  round: number;
  kind: SeasonMemoryKind;
  badge: string;
  title: string;
  summary: string;
  scoreText: string;
  oppName: string;
  playerName?: string;
  oppPlayerName?: string;
  assistPlayerName?: string;
  userFormation?: string;
  oppFormation?: string;
  oppStyle?: string;
  xgText?: string;
  possessionText?: string;
  contextTag?: string;
  details?: string[];
  minute?: number;
  dramaScore: number;
  isPainful?: boolean;
}

export interface SeasonSummary {
  finalRank: number;
  isChampion: boolean;
  regularRank: number;
  points: number;
  gf: number;
  ga: number;
  metaPointsEarned: number;
  topScorer: { name: string; clubName: string; goals: number } | null;
  topAssister?: { name: string; clubName: string; assists: number } | null;
  goldenGlove?: { name: string; clubName: string; cleanSheets: number } | null;
  seasonMVP?: { name: string; role: string; ca: number; goals: number; assists: number } | null;
  metaBreakdown?: {
    rankBase: number;
    tierMul: number;
    promoBonus: number;
    champBonus: number;
    storyBonus: number;
  };
  seasonBonusOptions?: SeasonBonusOption[];
  seasonBonusClaimedId?: string | null;
  seasonBonusSummary?: string;
  memories?: SeasonMemory[];
  tier?: number;
  tierName?: string;
  promotionStatus?: 'promoted' | 'relegated' | 'stayed';
  newTier?: number;
  retiredLegend?: {
    name: string;
    age: number;
    appearances: number;
    goals: number;
    assists: number;
    note: string;
  } | null;
  captainSuccessor?: {
    pending: boolean;
    captainName: string;
    candidateIds: string[];
    chosenPlayerId?: string;
    chosenPlayerName?: string;
    grantedTrait?: string;
    note?: string;
  } | null;
  storyEpilogue?: {
    storylineId: StorylineId;
    title: string;
    act: number;
    isGlory: boolean;
    epilogueHeading: string;
    verdictBadge: string;
    verdictText: string;
    choicesSummary: string[];
  } | null;
}

export interface SeasonHistoryRecord {
  seasonNumber: number;
  clubName: string;
  finalRank: number;
  regularRank: number;
  points: number;
  gf: number;
  ga: number;
  isChampion: boolean;
  storylineTitle?: string;
  topScorer?: { name: string; goals: number } | null;
  topMemory?: SeasonMemory | null;
  tier?: number;
  promotionStatus?: 'promoted' | 'relegated' | 'stayed';
}

export interface TrophyInstanceRecord {
  instanceId: string;
  seasonNumber: number;
  /** 现实获得日期 YYYY-MM-DD */
  obtainedAt: string;
  clubName?: string;
  note?: string;
}

export interface TrophyShelfRecord {
  id: string;
  count: number;
  firstSeason: number;
  lastSeason: number;
  clubName?: string;
  note?: string;
  bestNote?: string;
  /** 每一次夺冠/获奖独立实例（支持在荣誉黑板摆放多座同款奖杯并铭刻各自获得时间） */
  instances?: TrophyInstanceRecord[];
}

export type ShowcaseItemKind =
  | 'trophy'
  | 'relic'
  | 'skill'
  | 'ach'
  | 'directive'
  | 'reward'
  | 'heritage'
  | 'clipping'
  | 'book'
  | 'fusion'
  | 'seal'
  | 'chronicle'
  | 'stadium'
  | 'infra';

export type HonorBoardCategory = 'main' | 'trophies' | 'infra' | 'clipping' | 'skills' | 'directives';

export type NewspaperClippingSection = 'lead' | 'brief' | 'golden_boy';

export interface NewspaperClipping {
  id: string;
  season: number;
  round: number;
  tier: number;
  section: NewspaperClippingSection;
  category: NewsCategory;
  tag: string;
  headline: string;
  summary: string;
  body: string;
  statsBadge?: string;
  photoSeed: number;
  /** U21 金童榜剪报快照行 */
  leaderboardLines?: string[];
  clippedAt: string;
}

export interface ShowcasePinItem {
  kind: ShowcaseItemKind;
  id: string;
  /** 多实例奖杯的独立实例 ID */
  instanceId?: string;
}

export type HonorBoardTheme = 'chalkboard' | 'corkboard' | 'newsprint';
export type HonorBoardPinStyle = 'pin' | 'tape' | 'none';

export interface HonorBoardItem {
  kind: ShowcaseItemKind;
  id: string;
  /** 多实例奖杯的独立实例 ID（同款奖杯多次夺冠可放多座上墙） */
  instanceId?: string;
  /** 黑板区域归一化坐标 (0..1) */
  x: number;
  y: number;
  /** 贴纸缩放倍率 (0.82=小 / 1.0=中 / 1.22=大) */
  scale: number;
  /** 旋转角度 (-24..24) */
  rotDeg: number;
  /** 固定样式：图钉 / 纸胶带 / 无 */
  pinStyle: HonorBoardPinStyle;
}

export interface HonorBoardPage {
  id: string;
  name: string;
  category?: HonorBoardCategory;
  theme: HonorBoardTheme;
  items: HonorBoardItem[];
}

export interface HonorBoardState {
  theme: HonorBoardTheme;
  items: HonorBoardItem[];
  initialized?: boolean;
  /** 多块可扩展荣誉黑板（默认 1 块，最多扩建至 5 块，每块上限 24 件） */
  boards?: HonorBoardPage[];
  activeBoardIndex?: number;
}

export interface HallOfFameData {
  seasonsPlayed: number;
  championships: number;
  totalWins: number;
  totalGoals: number;
  records: SeasonHistoryRecord[];
  unlockedAchievements: string[];
  /** 跨赛季奖杯陈列台账（联赛7级、单项金奖、王朝/特色奖杯） */
  trophies?: Record<string, TrophyShelfRecord>;
  /** 跨赛季累计获得过的战术圣物 ID（贴纸收藏墙持久化） */
  collectedRelics?: string[];
  /** 轻度自定义摆放/精选置顶展品（最多 6 席，按顺序展示于荣誉室展台与门户名片） */
  pinnedShowcase?: ShowcasePinItem[];
  /** 主帅自由荣誉黑板持久化布局（主题底板 + 自由摆放的奖杯/旧物/贴纸） */
  honorBoard?: HonorBoardState;
  /** 玩家从《绿茵快报》裁剪收藏的剪报库 */
  clippings?: NewspaperClipping[];
  /** R3：队史单场最高进球数（可选字段，向下兼容旧存档） */
  bestSingleMatchGoals?: number;
  /** R3：队史单场最高进球纪录元数据（可选字段） */
  bestSingleMatchMeta?: {
    season: number;
    oppName: string;
    scoreText: string;
  };
}

export interface TutorialProgress {
  draft?: boolean;
  portal_summer?: boolean;
  portal_summer_channels?: boolean;
  portal_prep?: boolean;
  portal_scout?: boolean;
  tactics?: boolean;
  cards?: boolean;
  match?: boolean;
  match_skill?: boolean;
  post_match?: boolean;
  meta?: boolean;
  transfer_hub?: boolean;
  skippedAll?: boolean;
}

export interface TacticalPresetSlot {
  id: string;
  name: string;
  formation: FormationName;
  style: TacticalStyle;
  starterIds: string[];
  gridSlots?: Record<number, { col: number; row: number }>;
  slotDuties?: Record<number, PlayerDuty>;
  captainId?: string;
}

export interface DeckPreset {
  id: string;
  name: string;
  cardIds: string[]; // 4~8 张消耗卡实例 ID（0 阶 4 张基础卡随当前 style 自动带入）
  orderedKeys?: string[]; // 玩家在卡组编排页自定义拖拽后的完整顺序（含 0 阶底牌与消耗卡 ID）
}

export interface CardShopOffer {
  id: string;
  card: CommandCard;
  price: number;
  sold?: boolean;
}

export interface LeagueSaveState {
  seasonNumber: number;
  /** 建档时选定的国家/地区风味 ID（如 CN / ENG / ESP / GER / BRA / JPN 等），仅影响命名风味，不影响数值平衡 */
  regionId?: string;
  currentTier?: number;
  leaguePyramid?: Record<number, ClubDirectoryEntry[]>;
  phase: LeaguePhase;
  currentRound: number;        // 1..34 常规赛双循环
  userClubId: string;
  clubs: LeagueClub[];
  fixtures: FixtureMatch[];
  draft: DraftState;
  corePackDraft?: CorePackDraftState | null;
  winterWindowDoneSeason?: number;
  reDraft: ReDraftOffer | null;
  metaPointsTotal: number;
  clubFunds?: number;
  bestTierReached?: number;
  metaLevels?: MetaLevels;
  youthAcademy?: YouthAcademyState | null;
  transferMarket?: TransferMarketState | null;
  seasonPrivateTrainedIds?: string[];
  storyline?: SeasonStoryline;
  seasonStoryState?: SeasonStoryProgressState | null;
  pendingStoryEvent?: PendingStoryEvent | null;
  storyLog?: string[];
  chronicles?: Record<ChronicleId, ChronicleProgress>;
  interMatchPrep?: InterMatchPrepState | null;
  opponentIntel?: Record<string, OpponentIntelRecord>;
  activeScoutMissions?: ScoutClubMission[];
  /** 玩家在联赛/转会中关注的外部球员 ID 清单（跨赛季持久化，展示在转会市场「我的关注」） */
  watchedPlayerIds?: string[];
  /** 玩家已单独花钱揭雾（球探精测）的外部球员 ID 清单，避免与 AI 阵容默认 scoutFogLevel=2 混淆 */
  decryptedPlayerIds?: string[];
  lastScoutMissionNotice?: string | null;
  lastMatchReview?: string | null;
  stayedTierCount?: number;
  winlessStreak?: number;
  chronicleSeasonAdvancedIds?: ChronicleId[];
  chronicleExtraUnlockedThisSeason?: boolean;
  elementInventory?: Record<ElementId, number>;
  coachDeck?: CommandCard[];
  coachLoadoutIds?: string[];
  deckPresets?: DeckPreset[];
  activeDeckPresetIdx?: number;
  onboardingDeckFull?: boolean;
  cardShopOffers?: CardShopOffer[];
  cardShopRound?: number;
  cardShopBuysThisRound?: number;
  tacticalPresets?: TacticalPresetSlot[];
  activeTacticalPresetIdx?: number;
  persistentSquad?: DraftPlayer[];
  clubRoster?: DraftPlayer[];
  rosterSelectedIds?: string[];
  rosterRefreshesRemaining?: number;
  tacticalMastery?: TacticalMasteryData;
  skillWebUnlocked?: string[];
  skillLoadoutIds?: string[];
  skillRanks?: Record<string, number>;
  skillMutations?: Record<string, 'A' | 'B'>;
  v6Astrolabe?: V6AstrolabeState;
  v6SeasonRogue?: V6SeasonRogueState;
  chemistryLinks?: Record<string, ChemistryLink>;
  seasonRewardDrafts?: DraftPlayer[];
  seasonTrainedIds?: string[];
  discoveredRecipes?: string[];
  hallOfFame?: HallOfFameData;
  tutorialDone?: TutorialProgress;
  pendingPostMatchReward?: PostMatchRewardState | null;
  recentRewardCategories?: PostMatchRewardCategory[];
  recentGambleEventIds?: string[];
  /** 跨轮次/跨赛季 A/B/C 足球名梗记忆事件状态机 */
  eventMemory?: Record<string, EventMemoryRecord>;
  /** Balatro 式延迟标签与跨轮次条件验收队列 */
  delayedRewardTags?: DelayedRewardTag[];
  /** 下次赛后 3 选 1 额外可选次数（如博斯曼标签触发 3 选 2） */
  postMatchExtraPicks?: number;
  /** 记忆事件重大结局待推送《绿茵快报》新闻队列 */
  pendingEventNews?: Array<{ headline: string; summary: string; body: string; tag?: string }>;
  /** 近期已出现的 A/B/C 记忆事件 ID（防连抽） */
  recentMemoryEventIds?: string[];
  seasonMemories?: SeasonMemory[];
  lastSummary: SeasonSummary | null;
  exUserPlayersPool?: DraftPlayer[];
  rivalClubIds?: string[];
  worldTierSeasons?: Record<number, WorldTierSeasonState>;
  prologueCompleted?: boolean;
  secretRetiredEnding?: boolean;
  seasonClubTrainCount?: number;
  pendingPoachOffers?: Array<{
    id: string;
    playerId: string;
    playerName: string;
    role: PlayerInput['role'];
    age: number;
    ca: number;
    pa: number;
    marketValue: number;
    clubName: string;
    clubTier: number;
    offerPrice: number;
    round: number;
    status: 'pending' | 'rejected' | 'accepted' | 'deferred';
    forcePoachRisk?: number;
    isAcademy?: boolean;
  }>;
  worldChronicle?: WorldChronicle;
  pendingStadiumReveal?: { fromTier: number; toTier: number } | null;
  /** 球员传记共享俱乐部名称字典（配合 DraftPlayer.bio 索引大幅节省体积） */
  bioClubDict?: string[];
}

export interface ChemistryLink {
  score: number;
  passes: number;
  assists: number;
  matches: number;
  title?: string;
}

export type PostMatchRoundCadence = 'normal' | 'focus' | 'crisis';
export type LeagueTierBracket = 'grassroots' | 'pro' | 'elite' | 'all';
export type GambleOutcomeTier = 'positive' | 'negative' | 'jackpot';

export type PostMatchPillar = 'build' | 'growth' | 'ops' | 'risk';

export interface EventMemoryRecord {
  eventId: string;
  stage: number;
  savedAmount?: number;
  savedRound?: number;
  savedSeason?: number;
  targetPlayerId?: string;
  targetPlayerName?: string;
  flags?: string[];
  lastSeenRound?: number;
  lastSeenSeason?: number;
  cooldownRounds?: number;
  /** 追踪条件进度（如期间赢球数、零封数、进球数、剩余枷锁轮数） */
  progress?: number;
  goal?: number;
  completed?: boolean;
}

export type DelayedTriggerKind =
  | 'extra_pick_next'       // 下次赛后 3 选 1 变为 3 选 2
  | 'win_streak_2'          // 接下来达成 2 连胜发奖
  | 'clean_sheet_within'    // 接下来 N 场内完成零封
  | 'player_goal_within'    // 指定球员在接下来 N 场内进球
  | 'unbeaten_after_min80'  // 下 N 场 80 分钟后不败
  | 'unbeaten_next'         // 下 1 场不败
  | 'next_win_double'       // 下 1 场赢球翻倍发奖
  | 'rounds_countdown';     // 经过 N 轮自动兑现

export interface DelayedRewardTag {
  id: string;
  label: string;
  desc: string;
  trigger: DelayedTriggerKind;
  remainingMatches: number;
  progress?: number;
  targetCount?: number;
  targetPlayerId?: string;
  linkedEventId?: string;
  reward: {
    fundsDelta?: number;
    metaDelta?: number;
    prepActionsDelta?: number;
    scoutIntelDelta?: number;
    extraPicks?: number;
    grantRelicUpgrade?: boolean;
    grantEnchant?: boolean;
    grantOverclock?: boolean;
    grantTempGoldTrait?: { trait: string; rounds: number };
    teamAttrDelta?: { attr: keyof PlayerAttributes; delta: number };
    memoryFlag?: string;
    newsHeadline?: string;
    newsSummary?: string;
  };
}

export interface InteractiveEventChoice {
  key: 'A' | 'B' | 'C';
  label: string;
  costText?: string;
  effectText: string;
  disabledReason?: string;
  requireFunds?: number;
  requirePrepActions?: number;
}

export interface InteractiveEventSpec {
  eventId: string;
  title: string;
  stage: number;
  stageBadge: string;
  artId?: string;
  /** 历史记忆状态提示条（如“当前信用社本息 ¥45 万”） */
  memoryBanner?: string;
  narrative: string;
  targetPlayerId?: string;
  targetPlayerName?: string;
  choices: InteractiveEventChoice[];
  chosenKey?: 'A' | 'B' | 'C';
  resolvedText?: string;
}

export interface RoleConversionSpec {
  mode: 'targeted_secondary' | 'promote_primary';
  /** 定向位置改造目标位置（如适配 532/三中卫的 ST/LWB/RWB/CDM），或由选人自动推断 */
  preferredRoles: Array<PlayerInput['role']>;
  description: string;
}

export interface DynamicContractSpec {
  costId: string;
  costLabel: string;
  rewardId: string;
  rewardLabel: string;
  flavorPrefix: string;
  cost: {
    fitnessDelta?: number;
    fundsDelta?: number;
    prepActionsDelta?: number;
    attShootPenalty?: number;
    vetStaminaPenalty?: number;
    lockFitness?: number;
    moraleShift?: PlayerMorale;
    shackleRounds?: number;
  };
  reward: {
    fundsDelta?: number;
    metaDelta?: number;
    prepActionsDelta?: number;
    scoutIntelDelta?: number;
    teamFamiliarityDelta?: number;
    pairChemistryDelta?: number;
    clearStrain?: boolean;
    staminaCapDelta?: number;
    attBoost?: { shooting?: number; pace?: number; rounds?: number };
    defBoost?: { defending?: number; goalkeeping?: number; rounds?: number };
    u23Boost?: number;
    vetBoost?: number;
    composureAll?: number;
  };
}

export interface GambleOutcomeEffect {
  fitnessDelta?: number;           // 全队或指定球员体能增减
  targetPlayerId?: string;
  moraleShift?: PlayerMorale;      // 士气变化
  injureStarterRounds?: number;    // 负面：随机1名首发轻伤轮次
  metaDelta?: number;              // Meta 点数变化（V6 新经济曲线：1~5pt）
  fundsDelta?: number;             // 俱乐部资金增减（万元）
  prepActionsDelta?: number;       // 备战行动点变化
  scoutIntelDelta?: number;        // 下轮对手了解度变化
  /** @deprecated V6 已废弃旧元素/消耗卡系统，仅保留字段兼容旧存档 */
  elementsGain?: number;
  /** @deprecated V6 已废弃旧元素/消耗卡系统，仅保留字段兼容旧存档 */
  grantCardLevel?: number;
  tempTrait?: { trait: string; tier: 'silver' | 'gold'; rounds: number };
  tempAttrBuff?: { attr: keyof PlayerAttributes; delta: number; rounds: number; scope: 'target' | 'all' | 'att' | 'def' | 'mid' };
  teamFamiliarityDelta?: number;   // 当前阵型熟练度增减
  pairChemistryDelta?: number;     // 随机首发连线默契增减
  attrDelta?: { attr: keyof PlayerAttributes; delta: number; scope: 'target' | 'u23' | 'veteran' | 'att' | 'def' };
  nextMatchBuff?: {
    passingBonus?: number;
    shootingBonus?: number;
    defendingBonus?: number;
    paceBonus?: number;
    composureBonus?: number;
    note: string;
  };
  delayedTag?: DelayedRewardTag;
}

export interface TriStateGambleOutcome {
  tier: GambleOutcomeTier;
  prob: number;     // 整数百分比 (0..100)，三态之和 = 100
  label: string;    // 简短结果标题
  summary: string;  // 结算说明
  effect: GambleOutcomeEffect;
}

export interface TriStateGambleSpec {
  eventId: string;
  bracket: LeagueTierBracket;
  tierMin: number;
  tierMax: number;
  positive: TriStateGambleOutcome; // x% 常规正收益
  negative: TriStateGambleOutcome; // y% 负面代价
  jackpot: TriStateGambleOutcome;  // z% 超额暴击收益
  modifierHint?: string;           // 玩家如何干预概率的提示
  rolledTier?: GambleOutcomeTier;
  rolledText?: string;
}

export type PostMatchRewardCategory =
  | 'player'
  | 'stat_boost'
  | 'line_boost'
  | 'craft_card'
  | 'event'
  | 'trait_forge'
  | 'tactical_pact'
  | 'chemistry_forge'
  | 'gamble'
  | 'season_perk'
  | 'ops'
  | 'memory_event'
  | 'role_convert'
  | 'delayed_tag';

export interface PostMatchRewardOption {
  id: string;
  category: PostMatchRewardCategory;
  /** 四大策略支柱：战术构筑 / 球队养成 / 俱乐部运营 / 风险博弈事件 */
  pillar?: PostMatchPillar;
  title: string;
  subtitle: string;
  rarity: 'common' | 'rare' | 'epic';
  /** 可选：P0/P1 美术资源提示 key，未加载时由 UI 回退矢量印章 */
  artHint?: string;
  /** 是否为本季剧本主线章节卡（3 幕剧） */
  isStorylineChapter?: boolean;
  storylineAct?: 1 | 2 | 3;
  player?: DraftPlayer;
  perk?: TacticalPerk;
  statBoost?: { attr: keyof PlayerAttributes; attrLabel: string; delta: number };
  tempAttrBoost?: {
    scope: 'single' | 'line';
    line?: 'GK' | 'DEF' | 'MID' | 'ATT';
    lineLabel?: string;
    attr: keyof PlayerAttributes;
    attrLabel: string;
    delta: number;
    rounds: number;
  };
  lineBoost?: { line: 'GK' | 'DEF' | 'MID' | 'ATT'; lineLabel: string; attr: keyof PlayerAttributes; attrLabel: string; delta: number };
  craftReward?: { kind: 'new_card' | 'upgrade_card' | 'elements' | 'refill_uses' | 'grant_affix'; card?: CommandCard; elements?: Array<{ id: ElementId; name: string; count: number }> };
  v6RogueReward?: {
    kind: 'enchant' | 'temp_enchant' | 'temp_satellite' | 'relic' | 'overclock_dir' | 'overload_skill' | 'borrow_fusion';
    targetId?: string;
    enchantId?: V6DirectiveEnchantId;
    satelliteKey?: 'A' | 'B' | 'C';
    durationRounds?: number;
    relicId?: V6RelicId;
    relicLevel?: 1 | 2 | 3;
    isRelicUpgrade?: boolean;
    fusionId?: string;
    fusionBranch?: 'A' | 'B';
    metaBonus: number;
    badge: string;
    description: string;
  };
  eventReward?: {
    kind:
      | 'heal_all'
      | 'reveal_hidden'
      | 'devil_training'
      | 'scout_meta'
      | 'team_familiarity'
      | 'pair_chemistry'
      | 'captain_mentor'
      | 'meta_grant'
      | 'prep_actions'
      | 'scout_intel';
    description: string;
    amount?: number;
  };
  opsReward?: {
    kind: 'funds' | 'scout_intel' | 'medical' | 'meta' | 'prep_stamina';
    fundsDelta?: number;
    scoutIntelDelta?: number;
    prepActionsDelta?: number;
    fitnessDelta?: number;
    clearStrain?: boolean;
    metaDelta?: number;
    description: string;
  };
  traitForge?: { kind: 'grant_silver' | 'upgrade_gold' | 'unlock_role'; trait?: string; durationRounds?: number; description: string };
  roleConversion?: RoleConversionSpec;
  pactReward?: { kind: 'blitz_overdrive' | 'iron_fortress' | 'youth_gamble' | 'veteran_last_dance' | 'black_market_alchemy' | 'stamina_limit_break'; description: string };
  dynamicContract?: DynamicContractSpec;
  chemReward?: { kind: 'golden_link' | 'formation_master' | 'spine_boost' | 'card_overclock'; description: string };
  delayedTagReward?: DelayedRewardTag;
  interactiveEvent?: InteractiveEventSpec;
  gamble?: TriStateGambleSpec;
}

export interface PostMatchRewardState {
  round: number;
  won: boolean;
  cadence?: PostMatchRoundCadence;
  /** 是否为里程碑强化轮（原 Re-Draft 轮次融合） */
  isMilestone?: boolean;
  rerollsLeft?: number;
  /** 本轮可选张数（默认 1，持有 3 选 2 标签时为 2） */
  picksRemaining?: number;
  pickedOptionIds?: string[];
  /** 旧存档兼容字段：一步到位模式下默认已展开 options */
  categories: PostMatchRewardCategory[];
  chosenCategory: PostMatchRewardCategory | null;
  options: PostMatchRewardOption[];
  pendingStatOptionId?: string | null;
  /** 选人抽屉模式：强化 / 位置改造 / 满编离队替换 */
  pendingPlayerSelectMode?: 'buff' | 'role_convert' | 'replace_drop' | null;
  /** 当前展开的 A/B/C 记忆事件卡片 ID */
  pendingEventOptionId?: string | null;
  completed: boolean;
  summaryText?: string;
  tutorialCardUnlock?: {
    card: CommandCard;
    tip: string;
    stage?: 'combo' | 'timing' | 'skill';
    openerName?: string;
    claimed?: boolean;
  };
}

// ==================== 世界编年史与《绿茵快报》系统 ====================

export type NewsCategory = 'poach' | 'growth' | 'scout' | 'match' | 'world' | 'rivalry' | 'alumni';
export type NewsColumnTone = 'headline' | 'tabloid' | 'datalab' | 'rival';

export interface NewsItem {
  id: string;
  category: NewsCategory;
  tone: NewsColumnTone;
  priority: number;
  headline: string;
  summary: string;
  body: string;
  playerId?: string;
  clubName?: string;
  statsBadge?: string;
  actionTab?: 'market' | 'sinks' | 'roster' | 'league' | 'academy';
  actionTier?: number;
  coachPrompt?: {
    question: string;
    optA: { label: string; effectNote: string; moraleShift?: 'high' | 'normal'; xpMul?: number };
    optB: { label: string; effectNote: string; moraleShift?: 'high' | 'normal'; xpMul?: number };
    chosen?: 'A' | 'B';
  };
}

export interface NewspaperIssue {
  season: number;
  round: number;
  tier: number;
  lead: NewsItem;
  briefs: NewsItem[];
  unread: boolean;
}

export interface MacroClubState {
  id: string;
  name: string;
  tier: number;
  persona: 'giant' | 'academy_factory' | 'tycoon' | 'dark_horse';
  preferredRole: 'ATT' | 'MID' | 'DEF';
  streak: number;
  points: number;
  coachNote?: string;
}

export interface AlumniRecord {
  playerId: string;
  name: string;
  role: PlayerInput['role'];
  age: number;
  soldPrice: number;
  soldSeason: number;
  soldCA: number;
  destClub: string;
  destTier: number;
  simCA: number;
  simValue: number;
  simGoals: number;
  simAssists: number;
  lastReportedSeason?: number;
}

export interface StoryArcState {
  id: string;
  kind: 'poach_saga' | 'slump_redemption';
  playerId: string;
  clubName?: string;
  clubTier?: number;
  stage: 1 | 2 | 3 | 4;
  startedRound: number;
  lastUpdatedRound: number;
}

export interface WorldChronicle {
  macroClubs: MacroClubState[];
  alumniWatch: AlumniRecord[];
  rivalries: Array<{ clubName: string; reason: string; season: number; intensity: number }>;
  activeArcs: StoryArcState[];
  recentHeadlinedPlayerIds: string[];
  issues: NewspaperIssue[];
}

