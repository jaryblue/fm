/**
 * 架空球队库、基于“角色原型 + 独立属性随机 + 实装/隐藏词条”的球员生成器
 * 包含 Perk 协同与反噬计算、单赛季故事线生成
 */

import { FormationName, PlayerAttributes, PlayerRole, TacticalStyle } from '../../engine/src/types';
import { HIDDEN_TRAIT_IDS, TRAIT_ID } from '../../engine/src/traitIds';
import { getLeagueTierInfo, getTierTeamCount, TOTAL_TIERS } from './LeagueScheduler';
import { ClubDirectoryEntry, DraftPlayer, PerkCategory, PlayerTier, SeasonStoryline, TacticalPerk, YouthRarity, YouthTicketTier } from './types';
import { PROLOGUE_CAPTAIN_NAME, t, tTrait, tTraitDesc } from './i18n';
import {
  DEFAULT_REGION_ID,
  generateRegionClubIdentity,
  generateRegionPlayerName,
  getClubDisplayName,
} from './regions';

let activeGenerationRegionId: string = DEFAULT_REGION_ID;

export function setActiveGenerationRegion(regionId?: string): void {
  activeGenerationRegionId = regionId || DEFAULT_REGION_ID;
}

export function getActiveGenerationRegion(): string {
  return activeGenerationRegionId;
}

export interface ClubTemplate {
  id: string;
  name: string;
  nameEn?: string;
  shortName: string;
  shortNameEn?: string;
  primaryColor: string;
  secondaryColor: string;
  awayPrimaryColor?: string;
  awaySecondaryColor?: string;
}

export const FICTIONAL_CLUBS: ClubTemplate[] = [
  { id: 'club_star',  get name() { return t('club.fictional.star.name'); },  nameEn: 'Starlight United', get shortName() { return t('club.fictional.star.short'); },  shortNameEn: 'STL', primaryColor: '#DC2626', secondaryColor: '#FACC15', awayPrimaryColor: '#F8FAFC', awaySecondaryColor: '#DC2626' },
  { id: 'club_iron',  get name() { return t('club.fictional.iron.name'); },  nameEn: 'Ironwall City',    get shortName() { return t('club.fictional.iron.short'); },  shortNameEn: 'IRW', primaryColor: '#2563EB', secondaryColor: '#E2E8F0', awayPrimaryColor: '#F8FAFC', awaySecondaryColor: '#1E3A8A' },
  { id: 'club_eagle', get name() { return t('club.fictional.eagle.name'); }, nameEn: 'Blue Eagle SC',    get shortName() { return t('club.fictional.eagle.short'); }, shortNameEn: 'BLE', primaryColor: '#0284C7', secondaryColor: '#F8FAFC', awayPrimaryColor: '#0F172A', awaySecondaryColor: '#38BDF8' },
  { id: 'club_flame', get name() { return t('club.fictional.flame.name'); }, nameEn: 'Crimson Port FC',  get shortName() { return t('club.fictional.flame.short'); }, shortNameEn: 'CRP', primaryColor: '#EA580C', secondaryColor: '#1E293B', awayPrimaryColor: '#F8FAFC', awaySecondaryColor: '#EA580C' },
  { id: 'club_oak',   get name() { return t('club.fictional.oak.name'); },   nameEn: 'Royal Oak FC',     get shortName() { return t('club.fictional.oak.short'); },   shortNameEn: 'ROK', primaryColor: '#15803D', secondaryColor: '#FDE047', awayPrimaryColor: '#FEFCE8', awaySecondaryColor: '#15803D' },
  { id: 'club_light', get name() { return t('club.fictional.light.name'); }, nameEn: 'Northsea Beacon',  get shortName() { return t('club.fictional.light.short'); }, shortNameEn: 'NSB', primaryColor: '#4F46E5', secondaryColor: '#CBD5E1', awayPrimaryColor: '#F1F5F9', awaySecondaryColor: '#4338CA' },
  { id: 'club_jade',  get name() { return t('club.fictional.jade.name'); },  nameEn: 'Jade Valley FC',   get shortName() { return t('club.fictional.jade.short'); },  shortNameEn: 'JDV', primaryColor: '#059669', secondaryColor: '#ECFDF5', awayPrimaryColor: '#1E293B', awaySecondaryColor: '#34D399' },
  { id: 'club_storm', get name() { return t('club.fictional.storm.name'); }, nameEn: 'Storm Miners FC',  get shortName() { return t('club.fictional.storm.short'); }, shortNameEn: 'STM', primaryColor: '#7C3AED', secondaryColor: '#F59E0B', awayPrimaryColor: '#FEF3C7', awaySecondaryColor: '#5B21B6' },
];

const PYRAMID_COLORS: Array<[string, string, string, string]> = [
  ['#DC2626', '#FACC15', '#F8FAFC', '#DC2626'], ['#2563EB', '#E2E8F0', '#FEF3C7', '#1E3A8A'], ['#0284C7', '#F8FAFC', '#0F172A', '#38BDF8'],
  ['#EA580C', '#1E293B', '#F8FAFC', '#EA580C'], ['#15803D', '#FDE047', '#F8FAFC', '#166534'], ['#4F46E5', '#CBD5E1', '#FEF9C3', '#3730A3'],
  ['#059669', '#ECFDF5', '#0F172A', '#34D399'], ['#7C3AED', '#F59E0B', '#F8FAFC', '#6D28D9'], ['#BE123C', '#FDE68A', '#F1F5F9', '#9F1239'],
  ['#0F766E', '#E2E8F0', '#FEF3C7', '#115E59'], ['#B45309', '#FEF3C7', '#0F172A', '#F59E0B'], ['#4338CA', '#E0E7FF', '#F8FAFC', '#312E81'],
];

export const DAWN_CLUB_ID = 'club_dawn';
export const CHEN_XIAOYU_ID = 'prologue_st_19';

const WORLD_AI_FORMATIONS: FormationName[] = ['4-3-3', '4-2-3-1', '4-4-2', '4-1-2-1-2', '3-5-2', '3-4-2-1', '5-4-1', '5-3-2'];
const WORLD_AI_STYLES: TacticalStyle[] = ['balanced', 'tiki_taka', 'gegenpress', 'counter', 'wing_play'];

export function stripRedundantAIPlayerFields(p: DraftPlayer): DraftPlayer {
  const rec = p as unknown as Record<string, unknown>;
  delete rec.trait;
  delete rec.paEstMin;
  delete rec.paEstMax;
  delete rec.formationFamiliarity;
  delete rec.hiddenTrait;
  delete rec.scoutFogLevel;
  delete rec.cost;
  if (!rec.seasonYellowsSinceBan) delete rec.seasonYellowsSinceBan;
  if (!rec.suspendedRounds) delete rec.suspendedRounds;
  if (rec.fitness === 100) delete rec.fitness;
  if (p.id !== CHEN_XIAOYU_ID && !p.formerUserClub) {
    delete rec.secondaryRoles;
  }
  if (Array.isArray(p.goldTraits) && p.goldTraits.length === 0) delete rec.goldTraits;
  if (Array.isArray(p.silverTraits) && p.silverTraits.length === 0) delete rec.silverTraits;
  if ((p.goldTraits?.length ?? 0) + (p.silverTraits?.length ?? 0) > 0) {
    delete rec.traits;
  }
  delete rec.marketValue;
  if (rec.agingArchetype === 'standard') delete rec.agingArchetype;
  if (p.seasonStats) {
    const st = p.seasonStats as unknown as Record<string, number>;
    if (!st.cleanSheets) delete st.cleanSheets;
    if (!st.yellowCards) delete st.yellowCards;
    if (!st.redCards) delete st.redCards;
    if (!st.ratingSum) delete st.ratingSum;
    if (!st.ratingMatches) delete st.ratingMatches;
  }
  return p;
}

export function createChenXiaoyuPlayer(): DraftPlayer {
  const attributes: PlayerAttributes = {
    passing: 72,
    shooting: 77,
    dribbling: 75,
    pace: 79,
    strength: 71,
    defending: 40,
    positioning: 76,
    composure: 75,
    stamina: 78,
    goalkeeping: 20,
  };
  const ca = computeWeightedCA('ST', attributes);
  return {
    id: CHEN_XIAOYU_ID,
    name: t('md.pro_chen_name'),
    nameEn: 'Chen Xiaoyu',
    role: 'ST',
    secondaryRoles: ['LW', 'RW', 'CAM'],
    shirtNumber: 19,
    attributes,
    traits: [TRAIT_ID.METRONOME, TRAIT_ID.FOX_IN_BOX],
    goldTraits: [],
    silverTraits: [TRAIT_ID.METRONOME, TRAIT_ID.FOX_IN_BOX],
    seasonYellowsSinceBan: 0,
    suspendedRounds: 0,
    fitness: 100,
    ca,
    pa: 93,
    scoutFogLevel: 2,
    marketValue: calcTransferValue({ ca, pa: 93, age: 21, tier: 'A' }),
    cost: 80,
    tier: 'A',
    age: 21,
    agingArchetype: 'standard',
    seasonStats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      yellowCards: 0,
      redCards: 0,
      ratingSum: 0,
      ratingMatches: 0,
    },
  };
}

export function generateCompactAISquad(baseStrength = 44): DraftPlayer[] {
  const roles18: PlayerRole[] = [
    'GK', 'GK',
    'CB', 'CB', 'CB', 'LB', 'RB',
    'CDM', 'CM', 'CM', 'CAM', 'LM', 'RM',
    'LW', 'RW', 'ST', 'ST', 'ST',
  ];
  return roles18.map((role) => {
    const variance = Math.floor(Math.random() * 5) - 2;
    const ca = Math.max(32, Math.min(92, baseStrength + variance * 2));
    return stripRedundantAIPlayerFields(generateDraftPlayer(role, ca));
  });
}

export function computeClubEcoTag(squad: DraftPlayer[], style: TacticalStyle): string {
  const avgAge = squad.length > 0 ? squad.reduce((s, p) => s + (p.age ?? 25), 0) / squad.length : 25;
  if (avgAge <= 23.2) return t('pool.eco.youth');
  if (avgAge >= 27.0) return t('pool.eco.veteran');
  if (style === 'gegenpress') return t('pool.eco.gegenpress');
  if (style === 'tiki_taka') return t('pool.eco.tiki_taka');
  if (style === 'counter' || style === 'park_bus') return t('pool.eco.counter');
  return t('pool.eco.balanced');
}

export function generateTierPyramid(
  userClubId: string,
  userClubTemplate?: ClubTemplate,
  regionId?: string
): Record<number, ClubDirectoryEntry[]> {
  const effectiveRegion = regionId || activeGenerationRegionId;
  const pyramid: Record<number, ClubDirectoryEntry[]> = {};
  const usedNames = new Set<string>(FICTIONAL_CLUBS.map(c => c.name));
  const dawnDefault = t('world.dawn_name');
  usedNames.add(dawnDefault);
  usedNames.add('Dawn Athletic');
  if (userClubTemplate?.name) usedNames.add(userClubTemplate.name);
  if (userClubTemplate?.nameEn) usedNames.add(userClubTemplate.nameEn);
  const dawnName = userClubTemplate?.name === dawnDefault ? t('world.dawn_name_new') : dawnDefault;
  const dawnNameEn = userClubTemplate?.nameEn === 'Dawn Athletic' ? 'New Dawn Athletic' : 'Dawn Athletic';
  let seq = 1;
  for (let tier = 1; tier <= TOTAL_TIERS; tier++) {
    const tierInfo = getLeagueTierInfo(tier);
    const tierTeams = getTierTeamCount(tier);
    const list: ClubDirectoryEntry[] = [];
    const t1FictionalPool = tier === 1 && effectiveRegion === 'CN' ? FICTIONAL_CLUBS.filter(c => c.id !== userClubId) : [];
    let fictionalIdx = 0;
    for (let i = 0; i < tierTeams; i++) {
      if (tier === 7 && i === 0) {
        const base = userClubTemplate ?? FICTIONAL_CLUBS.find(c => c.id === userClubId) ?? FICTIONAL_CLUBS[0];
        list.push({
          id: userClubId,
          name: base.name,
          nameEn: base.nameEn,
          shortName: base.shortName,
          shortNameEn: base.shortNameEn,
          primaryColor: base.primaryColor,
          secondaryColor: base.secondaryColor,
          awayPrimaryColor: base.awayPrimaryColor ?? '#F8FAFC',
          awaySecondaryColor: base.awaySecondaryColor ?? base.primaryColor,
          baseStrength: tierInfo.baseCA,
          tier,
          squad: [],
          lastSeasonTier: tier,
          clubHistory: [],
        });
        continue;
      }
      const aiForm = WORLD_AI_FORMATIONS[(i + tier) % WORLD_AI_FORMATIONS.length];
      const aiStyle = WORLD_AI_STYLES[(i + tier) % WORLD_AI_STYLES.length];
      if (tier === 1 && i === 0 && userClubId !== DAWN_CLUB_ID) {
        const baseStr = tierInfo.baseCA + 3;
        const squad = generateCompactAISquad(baseStr);
        const stIdx = squad.findIndex(p => p.role === 'ST');
        const xiaoyu = createChenXiaoyuPlayer();
        if (stIdx >= 0) squad[stIdx] = xiaoyu;
        else squad[squad.length - 1] = xiaoyu;
        list.push({
          id: DAWN_CLUB_ID,
          name: dawnName,
          nameEn: dawnNameEn,
          shortName: t('world.dawn_short'),
          shortNameEn: 'DWN',
          primaryColor: '#B91C1C',
          secondaryColor: '#F59E0B',
          awayPrimaryColor: '#F8FAFC',
          awaySecondaryColor: '#B91C1C',
          baseStrength: baseStr,
          tier: 1,
          squad,
          formation: '4-2-3-1',
          style: 'tiki_taka',
          ecoTag: computeClubEcoTag(squad, 'tiki_taka'),
          lastSeasonTier: 1,
          clubHistory: [],
        });
        continue;
      }
      if (tier === 1 && fictionalIdx < t1FictionalPool.length) {
        const fc = t1FictionalPool[fictionalIdx++];
        const baseStr = tierInfo.baseCA + ((i % 5) - 2);
        const squad = generateCompactAISquad(baseStr);
        list.push({
          id: fc.id,
          name: fc.name,
          nameEn: fc.nameEn,
          shortName: fc.shortName,
          shortNameEn: fc.shortNameEn,
          primaryColor: fc.primaryColor,
          secondaryColor: fc.secondaryColor,
          awayPrimaryColor: fc.awayPrimaryColor ?? '#F8FAFC',
          awaySecondaryColor: fc.awaySecondaryColor ?? fc.primaryColor,
          baseStrength: baseStr,
          tier: 1,
          squad,
          formation: aiForm,
          style: aiStyle,
          ecoTag: computeClubEcoTag(squad, aiStyle),
          lastSeasonTier: 1,
          clubHistory: [],
        });
        continue;
      }
      const clubIdentity = generateRegionClubIdentity(effectiveRegion, usedNames);
      const [pc, sc, apc, asc] = PYRAMID_COLORS[(seq + i) % PYRAMID_COLORS.length];
      const baseStr = tierInfo.baseCA + ((i % 5) - 2);
      const squad = generateCompactAISquad(baseStr);
      list.push({
        id: `club_t${tier}_${seq++}`,
        name: clubIdentity.name.zh,
        nameEn: clubIdentity.name.en,
        shortName: clubIdentity.shortName.zh,
        shortNameEn: clubIdentity.shortName.en,
        primaryColor: clubIdentity.primaryColor ?? pc,
        secondaryColor: clubIdentity.secondaryColor ?? sc,
        awayPrimaryColor: apc,
        awaySecondaryColor: asc,
        baseStrength: baseStr,
        tier,
        squad,
        formation: aiForm,
        style: aiStyle,
        ecoTag: computeClubEcoTag(squad, aiStyle),
        lastSeasonTier: tier,
        clubHistory: [],
      });
    }
    pyramid[tier] = list;
  }
  return pyramid;
}

export const TRAIT_DESCRIPTIONS: Record<string, string> = {
  get [TRAIT_ID.FOX_IN_BOX]() { return tTraitDesc(TRAIT_ID.FOX_IN_BOX); },
  get [TRAIT_ID.LONG_SHOT]() { return tTraitDesc(TRAIT_ID.LONG_SHOT); },
  get [TRAIT_ID.PRECISION_HEADER]() { return tTraitDesc(TRAIT_ID.PRECISION_HEADER); },
  get [TRAIT_ID.DEAD_BALL]() { return tTraitDesc(TRAIT_ID.DEAD_BALL); },
  get [TRAIT_ID.METRONOME]() { return tTraitDesc(TRAIT_ID.METRONOME); },
  get [TRAIT_ID.KILLER_PASS]() { return tTraitDesc(TRAIT_ID.KILLER_PASS); },
  get [TRAIT_ID.WHIPPED_CROSS]() { return tTraitDesc(TRAIT_ID.WHIPPED_CROSS); },
  get [TRAIT_ID.LONG_BALL]() { return tTraitDesc(TRAIT_ID.LONG_BALL); },
  get [TRAIT_ID.SPEED_DRIBBLER]() { return tTraitDesc(TRAIT_ID.SPEED_DRIBBLER); },
  get [TRAIT_ID.PRESS_PROVEN]() { return tTraitDesc(TRAIT_ID.PRESS_PROVEN); },
  get [TRAIT_ID.FIRST_TOUCH]() { return tTraitDesc(TRAIT_ID.FIRST_TOUCH); },
  get [TRAIT_ID.SHADOW_STRIKER]() { return tTraitDesc(TRAIT_ID.SHADOW_STRIKER); },
  get [TRAIT_ID.SLIDE_TACKLE]() { return tTraitDesc(TRAIT_ID.SLIDE_TACKLE); },
  get [TRAIT_ID.PRESS_HOUND]() { return tTraitDesc(TRAIT_ID.PRESS_HOUND); },
  get [TRAIT_ID.INTERCEPTOR]() { return tTraitDesc(TRAIT_ID.INTERCEPTOR); },
  get [TRAIT_ID.AERIAL_FORTRESS]() { return tTraitDesc(TRAIT_ID.AERIAL_FORTRESS); },
  get [TRAIT_ID.RELENTLESS]() { return tTraitDesc(TRAIT_ID.RELENTLESS); },
  get [TRAIT_ID.ENFORCER]() { return tTraitDesc(TRAIT_ID.ENFORCER); },
  get [TRAIT_ID.BRUISER]() { return tTraitDesc(TRAIT_ID.BRUISER); },
  get [TRAIT_ID.QUICK_STEP]() { return tTraitDesc(TRAIT_ID.QUICK_STEP); },
  get [TRAIT_ID.SHOT_STOPPER]() { return tTraitDesc(TRAIT_ID.SHOT_STOPPER); },
  get [TRAIT_ID.SWEEPER_GK]() { return tTraitDesc(TRAIT_ID.SWEEPER_GK); },
  get [TRAIT_ID.CROSS_CLAIMER]() { return tTraitDesc(TRAIT_ID.CROSS_CLAIMER); },
  get [TRAIT_ID.GK_LAUNCH]() { return tTraitDesc(TRAIT_ID.GK_LAUNCH); },
  get [TRAIT_ID.PITCH_LEADER]() { return tTraitDesc(TRAIT_ID.PITCH_LEADER); },
  get [TRAIT_ID.COMEBACK_KING]() { return tTraitDesc(TRAIT_ID.COMEBACK_KING); },
  get [TRAIT_ID.SUPER_SUB]() { return tTraitDesc(TRAIT_ID.SUPER_SUB); },
  get [TRAIT_ID.IRON_LUNGS]() { return tTraitDesc(TRAIT_ID.IRON_LUNGS); },
  get [TRAIT_ID.BIG_GAME]() { return tTraitDesc(TRAIT_ID.BIG_GAME); },
  get [TRAIT_ID.FAST_STARTER]() { return tTraitDesc(TRAIT_ID.FAST_STARTER); },
  get [TRAIT_ID.SCREAMER_HUNTER]() { return tTraitDesc(TRAIT_ID.SCREAMER_HUNTER); },
  get [TRAIT_ID.BRICK_WALL_GK]() { return tTraitDesc(TRAIT_ID.BRICK_WALL_GK); },
  get [TRAIT_ID.AERIAL_TITAN]() { return tTraitDesc(TRAIT_ID.AERIAL_TITAN); },
  get [TRAIT_ID.BOX_SWEEPER]() { return tTraitDesc(TRAIT_ID.BOX_SWEEPER); },
  get [TRAIT_ID.PASS_MACHINE]() { return tTraitDesc(TRAIT_ID.PASS_MACHINE); },
  get [TRAIT_ID.IRON_WARRIOR]() { return tTraitDesc(TRAIT_ID.IRON_WARRIOR); },
  get [TRAIT_ID.ASSIST_MAESTRO]() { return tTraitDesc(TRAIT_ID.ASSIST_MAESTRO); },
};

export const HIDDEN_TRAIT_POOL = [
  TRAIT_ID.COMEBACK_KING,
  TRAIT_ID.SUPER_SUB,
  TRAIT_ID.IRON_LUNGS,
  TRAIT_ID.BIG_GAME,
  TRAIT_ID.FAST_STARTER,
  TRAIT_ID.SCREAMER_HUNTER,
  TRAIT_ID.BRICK_WALL_GK,
  TRAIT_ID.AERIAL_TITAN,
  TRAIT_ID.BOX_SWEEPER,
  TRAIT_ID.PASS_MACHINE,
  TRAIT_ID.IRON_WARRIOR,
  TRAIT_ID.ASSIST_MAESTRO,
] as const;

export const TACTICAL_PERKS: TacticalPerk[] = [
  // Attack (8)
  { id: 'perk_finisher', get name() { return t('perk.perk_finisher.name'); }, get description() { return t('perk.perk_finisher.desc'); }, category: 'attack', rarity: 'common', effect: { shootingBonus: 5 } },
  { id: 'perk_turbo', get name() { return t('perk.perk_turbo.name'); }, get description() { return t('perk.perk_turbo.desc'); }, category: 'attack', rarity: 'rare', effect: { paceBonus: 5, staminaBonus: 5 } },
  { id: 'perk_dribble_king', get name() { return t('perk.perk_dribble_king.name'); }, get description() { return t('perk.perk_dribble_king.desc'); }, category: 'attack', rarity: 'rare', effect: { dribblingBonus: 5, paceBonus: 3 } },
  { id: 'perk_aerial_target', get name() { return t('perk.perk_aerial_target.name'); }, get description() { return t('perk.perk_aerial_target.desc'); }, category: 'attack', rarity: 'common', effect: { strengthBonus: 6, shootingBonus: 3 } },
  { id: 'perk_blitz', get name() { return t('perk.perk_blitz.name'); }, get description() { return t('perk.perk_blitz.desc'); }, category: 'attack', rarity: 'rare', effect: { startEnergyBonus: 1, paceBonus: 4 } },
  { id: 'perk_ice_veins', get name() { return t('perk.perk_ice_veins.name'); }, get description() { return t('perk.perk_ice_veins.desc'); }, category: 'attack', rarity: 'rare', effect: { composureBonus: 6, shootingBonus: 3 } },
  { id: 'perk_clinical_strike', get name() { return t('perk.perk_clinical_strike.name'); }, get description() { return t('perk.perk_clinical_strike.desc'); }, category: 'attack', rarity: 'epic', effect: { shootingBonus: 5, dribblingBonus: 4, composureBonus: 3 } },
  { id: 'perk_sniper', get name() { return t('perk.perk_sniper.name'); }, get description() { return t('perk.perk_sniper.desc'); }, category: 'attack', rarity: 'epic', effect: { shootingBonus: 7, composureBonus: 3 } },
  // Defense (8)
  { id: 'perk_wall', get name() { return t('perk.perk_wall.name'); }, get description() { return t('perk.perk_wall.desc'); }, category: 'defense', rarity: 'common', effect: { defendingBonus: 4, goalkeepingBonus: 4 } },
  { id: 'perk_keeper', get name() { return t('perk.perk_keeper.name'); }, get description() { return t('perk.perk_keeper.desc'); }, category: 'defense', rarity: 'rare', effect: { goalkeepingBonus: 9 } },
  { id: 'perk_offside_trap', get name() { return t('perk.perk_offside_trap.name'); }, get description() { return t('perk.perk_offside_trap.desc'); }, category: 'defense', rarity: 'rare', effect: { positioningBonus: 6, defendingBonus: 3 } },
  { id: 'perk_iron_body', get name() { return t('perk.perk_iron_body.name'); }, get description() { return t('perk.perk_iron_body.desc'); }, category: 'defense', rarity: 'common', effect: { strengthBonus: 6, staminaBonus: 4 } },
  { id: 'perk_cryo_recovery', get name() { return t('perk.perk_cryo_recovery.name'); }, get description() { return t('perk.perk_cryo_recovery.desc'); }, category: 'defense', rarity: 'rare', effect: { fitnessRecoveryBonus: 10, staminaBonus: 3 } },
  { id: 'perk_sweep_line', get name() { return t('perk.perk_sweep_line.name'); }, get description() { return t('perk.perk_sweep_line.desc'); }, category: 'defense', rarity: 'rare', effect: { paceBonus: 4, defendingBonus: 5 } },
  { id: 'perk_brick_castle', get name() { return t('perk.perk_brick_castle.name'); }, get description() { return t('perk.perk_brick_castle.desc'); }, category: 'defense', rarity: 'epic', effect: { defendingBonus: 6, composureBonus: 4 } },
  { id: 'perk_sweeper_gk', get name() { return t('perk.perk_sweeper_gk.name'); }, get description() { return t('perk.perk_sweeper_gk.desc'); }, category: 'defense', rarity: 'epic', effect: { goalkeepingBonus: 6, passingBonus: 3, positioningBonus: 3 } },
  // Control (8)
  { id: 'perk_tiki', get name() { return t('perk.perk_tiki.name'); }, get description() { return t('perk.perk_tiki.desc'); }, category: 'control', rarity: 'common', effect: { passingBonus: 5 } },
  { id: 'perk_gegen', get name() { return t('perk.perk_gegen.name'); }, get description() { return t('perk.perk_gegen.desc'); }, category: 'control', rarity: 'epic', effect: { passingBonus: 4, shootingBonus: 4, defendingBonus: 4 } },
  { id: 'perk_tactical_atelier', get name() { return t('perk.perk_tactical_atelier.name'); }, get description() { return t('perk.perk_tactical_atelier.desc'); }, category: 'control', rarity: 'rare', effect: { passingBonus: 4, positioningBonus: 4, fitnessRecoveryBonus: 4 } },
  { id: 'perk_youth_mentor', get name() { return t('perk.perk_youth_mentor.name'); }, get description() { return t('perk.perk_youth_mentor.desc'); }, category: 'control', rarity: 'rare', effect: { youthGrowthBonus: 3, composureBonus: 3 } },
  { id: 'perk_metronome', get name() { return t('perk.perk_metronome.name'); }, get description() { return t('perk.perk_metronome.desc'); }, category: 'control', rarity: 'common', effect: { passingBonus: 4, dribblingBonus: 4 } },
  { id: 'perk_maestro_energy', get name() { return t('perk.perk_maestro_energy.name'); }, get description() { return t('perk.perk_maestro_energy.desc'); }, category: 'control', rarity: 'epic', effect: { startEnergyBonus: 1, composureBonus: 5, passingBonus: 3 } },
  { id: 'perk_total_prep', get name() { return t('perk.perk_total_prep.name'); }, get description() { return t('perk.perk_total_prep.desc'); }, category: 'control', rarity: 'rare', effect: { fitnessRecoveryBonus: 6, positioningBonus: 4, staminaBonus: 4 } },
  { id: 'perk_architect', get name() { return t('perk.perk_architect.name'); }, get description() { return t('perk.perk_architect.desc'); }, category: 'control', rarity: 'epic', effect: { passingBonus: 6, dribblingBonus: 4, positioningBonus: 3 } },
];

export interface PerkSynergySummary {
  counts: Record<PerkCategory, number>;
  synergies: string[];
  penalties: string[];
  shootingDelta: number;
  passingDelta: number;
  defendingDelta: number;
  paceDelta: number;
  staminaDelta: number;
  goalkeepingDelta: number;
  dribblingDelta: number;
  composureDelta: number;
  positioningDelta: number;
}

export function computePerkSynergies(perks: TacticalPerk[]): PerkSynergySummary {
  const counts: Record<PerkCategory, number> = { attack: 0, defense: 0, control: 0 };
  for (const p of perks) {
    const cat = p.category || 'control';
    counts[cat]++;
  }
  const synergies: string[] = [];
  const penalties: string[] = [];
  let shootingDelta = 0;
  let passingDelta = 0;
  let defendingDelta = 0;
  let paceDelta = 0;
  let staminaDelta = 0;
  let goalkeepingDelta = 0;
  let dribblingDelta = 0;
  let composureDelta = 0;
  let positioningDelta = 0;

  if (counts.attack >= 2) {
    synergies.push(t('perk.syn.atk2'));
    shootingDelta += 4;
    paceDelta += 4;
    if (counts.attack >= 3) {
      synergies.push(t('perk.syn.atk3'));
      shootingDelta += 4;
      composureDelta += 3;
    }
    if (counts.defense === 0) {
      penalties.push(t('perk.pen.atk'));
      defendingDelta -= 4;
    }
  }
  if (counts.defense >= 2) {
    synergies.push(t('perk.syn.def2'));
    defendingDelta += 4;
    goalkeepingDelta += 4;
    if (counts.defense >= 3) {
      synergies.push(t('perk.syn.def3'));
      defendingDelta += 4;
      positioningDelta += 4;
    }
    if (counts.attack === 0) {
      penalties.push(t('perk.pen.def'));
      shootingDelta -= 4;
    }
  }
  if (counts.control >= 2) {
    synergies.push(t('perk.syn.ctl2'));
    passingDelta += 5;
    if (counts.control >= 3) {
      synergies.push(t('perk.syn.ctl3'));
      passingDelta += 4;
      dribblingDelta += 4;
    }
    if (counts.defense === 0) {
      penalties.push(t('perk.pen.ctl'));
      staminaDelta -= 3;
    }
  }
  if (counts.attack >= 1 && counts.defense >= 1 && counts.control >= 1) {
    synergies.push(t('perk.syn.tri'));
    passingDelta += 3;
    shootingDelta += 3;
    defendingDelta += 3;
    composureDelta += 3;
  }
  return {
    counts,
    synergies,
    penalties,
    shootingDelta,
    passingDelta,
    defendingDelta,
    paceDelta,
    staminaDelta,
    goalkeepingDelta,
    dribblingDelta,
    composureDelta,
    positioningDelta,
  };
}

export function rollSeasonStoryline(
  userClubId: string,
  opts?: {
    seasonNumber?: number;
    clubs?: Array<{ id: string; name: string; nameEn?: string; isUser?: boolean; baseStrength?: number; squad?: DraftPlayer[] }>;
    squad?: DraftPlayer[];
  }
): SeasonStoryline {
  // 第 1 赛季固定为「老将告别」（契合 38 岁游子归家老队长最后一舞）
  if (opts?.seasonNumber === 1) {
    return {
      id: 'veteran',
      title: t('storyline.veteran.title'),
      description: t('storyline.veteran.desc_s1'),
    };
  }

  // 从当前同级真实对手中挑选纸面战力前 3 的劲旅作为宿敌（修复旧版跨级抽不到宿敌的问题）
  const sameTierOpps = (opts?.clubs ?? []).filter(c => !c.isUser && c.id !== userClubId);
  let rival: { id: string; name: string; nameEn?: string } | undefined;
  if (sameTierOpps.length > 0) {
    const sortedOpps = [...sameTierOpps].sort((a, b) => {
      const sa = a.baseStrength ?? (a.squad?.length ? a.squad.reduce((s, p) => s + p.ca, 0) / a.squad.length : 50);
      const sb = b.baseStrength ?? (b.squad?.length ? b.squad.reduce((s, p) => s + p.ca, 0) / b.squad.length : 50);
      return sb - sa;
    });
    const topOpps = sortedOpps.slice(0, Math.min(3, sortedOpps.length));
    rival = topOpps[Math.floor(Math.random() * topOpps.length)];
  } else {
    const fallback = FICTIONAL_CLUBS.filter(c => c.id !== userClubId);
    rival = fallback[Math.floor(Math.random() * fallback.length)];
  }

  const squad = opts?.squad ?? [];
  const vetCount = squad.filter(p => p.age >= 28).length;
  const u23Count = squad.filter(p => p.age <= 23).length;

  const pool: SeasonStoryline[] = [
    {
      id: 'underdog',
      title: t('storyline.underdog.title'),
      description: t('storyline.underdog.desc'),
    },
  ];
  if (rival) {
    const rivalName = getClubDisplayName(rival);
    pool.push({
      id: 'revenge',
      title: t('storyline.revenge.title'),
      description: t('storyline.revenge.desc', { rival: rivalName }),
      rivalClubId: rival.id,
      rivalClubName: rivalName,
    });
  }
  // 阵容资格校验：有足够目标人群（或尚在选秀前空名单）才进入对应剧本池
  if (squad.length === 0 || vetCount >= 2) {
    pool.push({
      id: 'veteran',
      title: t('storyline.veteran.title'),
      description: t('storyline.veteran.desc'),
    });
  }
  if (squad.length === 0 || u23Count >= 2) {
    pool.push({
      id: 'wonderkid',
      title: t('storyline.wonderkid.title'),
      description: t('storyline.wonderkid.desc'),
    });
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

type RoleGroup = 'GK' | 'CB' | 'FB' | 'MID' | 'ATT';

interface ArchetypeDef {
  label: string;
  biases: Partial<Record<keyof PlayerAttributes, number>>;
  traitPool: string[];
}

// Step 4: 零和偏科原型（强项 +14~+18，明确短板 -10~-16）与 24 常规特质专属原型池
const ARCHETYPES: Record<RoleGroup, ArchetypeDef[]> = {
  GK: [
    { get label() { return t('pool.arch.gk_guardian'); }, biases: { goalkeeping: 16, composure: 10, positioning: 8, passing: -14, pace: -14 }, traitPool: [TRAIT_ID.SHOT_STOPPER, TRAIT_ID.CROSS_CLAIMER, TRAIT_ID.GK_LAUNCH] },
    { get label() { return t('pool.arch.gk_sweeper'); }, biases: { goalkeeping: 10, passing: 14, pace: 10, positioning: 10, strength: -10 }, traitPool: [TRAIT_ID.SWEEPER_GK, TRAIT_ID.GK_LAUNCH, TRAIT_ID.LONG_BALL, TRAIT_ID.SHOT_STOPPER] },
  ],
  CB: [
    { get label() { return t('pool.arch.cb_tower'); }, biases: { defending: 16, strength: 18, positioning: 10, pace: -16, dribbling: -16, passing: -8 }, traitPool: [TRAIT_ID.AERIAL_FORTRESS, TRAIT_ID.BRUISER, TRAIT_ID.SLIDE_TACKLE] },
    { get label() { return t('pool.arch.cb_ballplaying'); }, biases: { defending: 10, passing: 16, composure: 14, strength: -10, pace: -6 }, traitPool: [TRAIT_ID.INTERCEPTOR, TRAIT_ID.LONG_BALL, TRAIT_ID.PRESS_PROVEN, TRAIT_ID.METRONOME] },
    { get label() { return t('pool.arch.cb_stopper'); }, biases: { defending: 12, pace: 16, stamina: 10, strength: -12, passing: -10 }, traitPool: [TRAIT_ID.SLIDE_TACKLE, TRAIT_ID.INTERCEPTOR, TRAIT_ID.PRESS_HOUND, TRAIT_ID.BRUISER] },
  ],
  FB: [
    { get label() { return t('pool.arch.fb_wingback'); }, biases: { pace: 16, dribbling: 12, passing: 12, stamina: 12, defending: -10, strength: -12 }, traitPool: [TRAIT_ID.WHIPPED_CROSS, TRAIT_ID.SPEED_DRIBBLER, TRAIT_ID.RELENTLESS, TRAIT_ID.QUICK_STEP] },
    { get label() { return t('pool.arch.fb_defensive'); }, biases: { defending: 16, positioning: 12, strength: 10, dribbling: -14, shooting: -16, passing: -8 }, traitPool: [TRAIT_ID.SLIDE_TACKLE, TRAIT_ID.INTERCEPTOR, TRAIT_ID.BRUISER, TRAIT_ID.AERIAL_FORTRESS] },
  ],
  MID: [
    { get label() { return t('pool.arch.mid_metronome'); }, biases: { passing: 18, composure: 16, dribbling: 8, pace: -14, strength: -12, defending: -8 }, traitPool: [TRAIT_ID.METRONOME, TRAIT_ID.KILLER_PASS, TRAIT_ID.PRESS_PROVEN, TRAIT_ID.DEAD_BALL] },
    { get label() { return t('pool.arch.mid_b2b'); }, biases: { stamina: 18, defending: 14, strength: 10, shooting: -14, dribbling: -12 }, traitPool: [TRAIT_ID.RELENTLESS, TRAIT_ID.PRESS_HOUND, TRAIT_ID.SLIDE_TACKLE, TRAIT_ID.INTERCEPTOR] },
    { get label() { return t('pool.arch.mid_shooter'); }, biases: { shooting: 16, positioning: 12, dribbling: 10, defending: -18, strength: -10 }, traitPool: [TRAIT_ID.LONG_SHOT, TRAIT_ID.SHADOW_STRIKER, TRAIT_ID.DEAD_BALL, TRAIT_ID.KILLER_PASS] },
  ],
  ATT: [
    { get label() { return t('pool.arch.att_speed'); }, biases: { pace: 18, dribbling: 14, shooting: 6, strength: -14, passing: -12 }, traitPool: [TRAIT_ID.SPEED_DRIBBLER, TRAIT_ID.QUICK_STEP, TRAIT_ID.WHIPPED_CROSS, TRAIT_ID.FIRST_TOUCH] },
    { get label() { return t('pool.arch.att_poacher'); }, biases: { shooting: 16, positioning: 14, composure: 12, strength: -10, passing: -12, pace: -4 }, traitPool: [TRAIT_ID.FOX_IN_BOX, TRAIT_ID.FIRST_TOUCH, TRAIT_ID.SHADOW_STRIKER, TRAIT_ID.LONG_SHOT] },
    { get label() { return t('pool.arch.att_target'); }, biases: { strength: 18, shooting: 14, positioning: 10, pace: -16, dribbling: -14 }, traitPool: [TRAIT_ID.PRECISION_HEADER, TRAIT_ID.ENFORCER, TRAIT_ID.FOX_IN_BOX, TRAIT_ID.DEAD_BALL] },
  ],
};

export function getArchetypeTraitPool(role: PlayerRole): string[] {
  const group = getRoleGroup(role);
  const set = new Set<string>();
  for (const arch of ARCHETYPES[group]) {
    for (const tr of arch.traitPool) set.add(tr);
  }
  return Array.from(set);
}

export type StyleFitGrade = 'elite' | 'good' | 'weak' | 'mismatch';

export interface StyleFitResult {
  score: number;
  grade: StyleFitGrade;
  label: string;
  keyAttrs: Array<keyof PlayerAttributes>;
  effectiveDelta: number;
  penaltyExempt: boolean;
}

/** Step 4: 计算球员与当前战术风格的体系契合度（极佳/合适/偏弱/错配；T7 免除错配惩罚，T6 起生效） */
export function computeStyleFitScore(
  player: Pick<DraftPlayer, 'role' | 'ca' | 'attributes'>,
  style: TacticalStyle,
  slotRole?: PlayerRole,
  leagueTier = 7
): StyleFitResult {
  const role = slotRole ?? player.role;
  const g = getRoleGroup(role);
  const a = player.attributes;
  let keyAttrs: Array<keyof PlayerAttributes>;
  if (g === 'GK') {
    keyAttrs = style === 'tiki_taka' || style === 'gegenpress'
      ? ['goalkeeping', 'passing', 'positioning']
      : ['goalkeeping', 'positioning', 'composure'];
  } else if (style === 'tiki_taka') {
    keyAttrs = ['passing', 'composure', 'dribbling'];
  } else if (style === 'gegenpress') {
    keyAttrs = ['stamina', 'defending', 'pace'];
  } else if (style === 'counter') {
    keyAttrs = g === 'ATT' || g === 'FB' ? ['pace', 'shooting', 'dribbling'] : ['passing', 'defending', 'pace'];
  } else if (style === 'wing_play') {
    keyAttrs = g === 'ATT' ? ['strength', 'positioning', 'shooting'] : ['pace', 'passing', 'stamina'];
  } else if (style === 'park_bus') {
    keyAttrs = g === 'ATT' ? ['strength', 'composure', 'pace'] : ['defending', 'positioning', 'strength'];
  } else {
    keyAttrs = ['composure', 'positioning', 'passing'];
  }
  const keyAvg = keyAttrs.reduce((s, k) => s + (a[k] ?? 50), 0) / keyAttrs.length;
  const diff = Math.round(keyAvg - player.ca);
  let grade: StyleFitGrade;
  let rawDelta: number;
  if (style === 'balanced') {
    grade = diff >= 4 ? 'elite' : 'good';
    rawDelta = diff >= 4 ? 3 : 1;
  } else if (diff >= 5) {
    grade = 'elite';
    rawDelta = Math.min(7, 4 + Math.floor((diff - 5) / 3));
  } else if (diff >= -3) {
    grade = 'good';
    rawDelta = diff >= 1 ? 2 : 0;
  } else if (diff >= -9) {
    grade = 'weak';
    rawDelta = -2;
  } else {
    grade = 'mismatch';
    rawDelta = -4;
  }
  const penaltyExempt = leagueTier >= 7 && rawDelta < 0;
  const effectiveDelta = penaltyExempt ? 0 : rawDelta;
  return {
    score: Math.max(20, Math.min(99, Math.round(68 + diff * 2.2))),
    grade,
    label: t(`fit.${grade}`),
    keyAttrs,
    effectiveDelta,
    penaltyExempt,
  };
}

export const SECONDARY_ROLE_POOL: Record<PlayerRole, PlayerRole[]> = {
  GK: [],
  CB: ['CDM', 'LB', 'RB'],
  LB: ['LWB', 'LM', 'CB', 'RB'],
  RB: ['RWB', 'RM', 'CB', 'LB'],
  LWB: ['LB', 'LM', 'LW'],
  RWB: ['RB', 'RM', 'RW'],
  CDM: ['CM', 'CB'],
  CM: ['CDM', 'CAM', 'LM', 'RM'],
  CAM: ['CM', 'LW', 'RW', 'ST'],
  LM: ['LW', 'LWB', 'CM', 'RM'],
  RM: ['RW', 'RWB', 'CM', 'LM'],
  LW: ['LM', 'RW', 'CAM', 'ST'],
  RW: ['RM', 'LW', 'CAM', 'ST'],
  ST: ['LW', 'RW', 'CAM'],
};

export function rollSecondaryRoles(role: PlayerRole, tier: PlayerTier): PlayerRole[] {
  const pool = [...(SECONDARY_ROLE_POOL[role] ?? [])];
  if (pool.length === 0) return [];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const count = tier === 'S' || tier === 'A' || Math.random() < 0.55 ? Math.min(2, pool.length) : 1;
  return pool.slice(0, count);
}

let playerSeq = 0;

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function clampAttr(v: number): number {
  return Math.max(20, Math.min(99, Math.round(v)));
}

function getRoleGroup(role: PlayerRole): RoleGroup {
  if (role === 'GK') return 'GK';
  if (role === 'CB') return 'CB';
  if (['LB', 'RB', 'LWB', 'RWB'].includes(role)) return 'FB';
  if (['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(role)) return 'MID';
  return 'ATT';
}

export function computeWeightedCA(role: PlayerRole, a: PlayerAttributes): number {
  const g = getRoleGroup(role);
  if (g === 'GK') {
    return Math.round(a.goalkeeping * 0.52 + a.positioning * 0.18 + a.composure * 0.15 + a.passing * 0.15);
  }
  if (g === 'CB') {
    return Math.round(a.defending * 0.34 + a.strength * 0.22 + a.positioning * 0.20 + a.pace * 0.12 + a.passing * 0.12);
  }
  if (g === 'FB') {
    return Math.round(a.pace * 0.24 + a.defending * 0.24 + a.passing * 0.18 + a.stamina * 0.18 + a.dribbling * 0.16);
  }
  if (g === 'MID') {
    return Math.round(a.passing * 0.26 + a.positioning * 0.16 + a.dribbling * 0.16 + a.stamina * 0.14 + a.defending * 0.12 + a.shooting * 0.10 + a.composure * 0.06);
  }
  return Math.round(a.shooting * 0.28 + a.pace * 0.20 + a.dribbling * 0.18 + a.positioning * 0.16 + a.composure * 0.12 + a.strength * 0.06);
}

export function calcRelativeTier(ca: number, tierBaseCA: number): { label: string; stars: 1 | 2 | 3 | 4 } {
  const diff = ca - tierBaseCA;
  if (diff >= 9) return { label: t('pool.rel_tier.gold'), stars: 4 };
  if (diff >= 3) return { label: t('pool.rel_tier.silver'), stars: 3 };
  if (diff >= -3) return { label: t('pool.rel_tier.bronze'), stars: 2 };
  return { label: t('pool.rel_tier.prospect'), stars: 1 };
}

function calcTier(ca: number): PlayerTier {
  if (ca >= 83) return 'S';
  if (ca >= 75) return 'A';
  if (ca >= 68) return 'B';
  return 'C';
}

function rollHiddenTraitForRole(role: string): string {
  const weighted: string[] =
    role === 'GK'
      ? [TRAIT_ID.BRICK_WALL_GK, TRAIT_ID.BRICK_WALL_GK, TRAIT_ID.BRICK_WALL_GK, TRAIT_ID.IRON_LUNGS, TRAIT_ID.BIG_GAME, TRAIT_ID.PASS_MACHINE, TRAIT_ID.IRON_WARRIOR]
      : role === 'CB'
      ? [TRAIT_ID.BOX_SWEEPER, TRAIT_ID.BOX_SWEEPER, TRAIT_ID.AERIAL_TITAN, TRAIT_ID.IRON_WARRIOR, TRAIT_ID.COMEBACK_KING, TRAIT_ID.IRON_LUNGS, TRAIT_ID.BIG_GAME]
      : ['LB', 'RB', 'LWB', 'RWB'].includes(role)
      ? [TRAIT_ID.BOX_SWEEPER, TRAIT_ID.IRON_LUNGS, TRAIT_ID.ASSIST_MAESTRO, TRAIT_ID.IRON_WARRIOR, TRAIT_ID.PASS_MACHINE, TRAIT_ID.SUPER_SUB]
      : ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(role)
      ? [TRAIT_ID.PASS_MACHINE, TRAIT_ID.PASS_MACHINE, TRAIT_ID.ASSIST_MAESTRO, TRAIT_ID.SCREAMER_HUNTER, TRAIT_ID.IRON_LUNGS, TRAIT_ID.BOX_SWEEPER, TRAIT_ID.COMEBACK_KING, TRAIT_ID.BIG_GAME]
      : [TRAIT_ID.FAST_STARTER, TRAIT_ID.FAST_STARTER, TRAIT_ID.SCREAMER_HUNTER, TRAIT_ID.AERIAL_TITAN, TRAIT_ID.SUPER_SUB, TRAIT_ID.COMEBACK_KING, TRAIT_ID.BIG_GAME, TRAIT_ID.ASSIST_MAESTRO];
  return weighted[randInt(0, weighted.length - 1)];
}

export interface TierProgressionCap {
  tier: number;
  baseCA: number;
  caMin: number;
  caMax: number;
  regularPaCap: number;
  rarePaCap: number;
  devilPaCap: number;
}

export const TIER_PROGRESSION_CAPS: Record<number, TierProgressionCap> = {
  7: { tier: 7, baseCA: 42, caMin: 36, caMax: 46, regularPaCap: 54, rarePaCap: 62, devilPaCap: 64 },
  6: { tier: 6, baseCA: 48, caMin: 42, caMax: 52, regularPaCap: 60, rarePaCap: 68, devilPaCap: 70 },
  5: { tier: 5, baseCA: 54, caMin: 48, caMax: 58, regularPaCap: 66, rarePaCap: 74, devilPaCap: 76 },
  4: { tier: 4, baseCA: 63, caMin: 56, caMax: 66, regularPaCap: 73, rarePaCap: 80, devilPaCap: 82 },
  3: { tier: 3, baseCA: 70, caMin: 64, caMax: 73, regularPaCap: 79, rarePaCap: 85, devilPaCap: 86 },
  2: { tier: 2, baseCA: 76, caMin: 70, caMax: 79, regularPaCap: 84, rarePaCap: 89, devilPaCap: 90 },
  1: { tier: 1, baseCA: 82, caMin: 76, caMax: 86, regularPaCap: 88, rarePaCap: 92, devilPaCap: 94 },
};

export function getTierProgressionCaps(currentTier = 7): TierProgressionCap {
  const clamped = Math.max(1, Math.min(7, Math.round(currentTier || 7)));
  return TIER_PROGRESSION_CAPS[clamped] ?? TIER_PROGRESSION_CAPS[7];
}

export function clampPlayerPAForTier(player: DraftPlayer, currentTier: number, allowRare = false): DraftPlayer {
  const caps = getTierProgressionCaps(currentTier);
  const rareRoll = allowRare && Math.random() < 0.04;
  const paCap = rareRoll ? caps.rarePaCap : caps.regularPaCap;
  const curPA = player.pa ?? computeInitialPA(player.ca, player.age, player.age <= 19, currentTier);
  player.pa = Math.max(player.ca, Math.min(paCap, curPA));
  if (player.paEstMax !== undefined) player.paEstMax = Math.min(paCap, player.paEstMax);
  if (player.paEstMin !== undefined) player.paEstMin = Math.min(player.pa, player.paEstMin);
  player.marketValue = calcTransferValue(player);
  return player;
}

export function computeInitialPA(ca: number, age: number, isYouth = false, currentTier?: number): number {
  const hardCap = currentTier !== undefined ? getTierProgressionCaps(currentTier).regularPaCap : 92;
  if (isYouth) {
    const roll = Math.random();
    const upside =
      roll < 0.04 ? randInt(16, 22) :
      roll < 0.25 ? randInt(10, 16) :
      roll < 0.70 ? randInt(6, 11) :
      randInt(2, 6);
    const cap = currentTier !== undefined && roll < 0.04 ? getTierProgressionCaps(currentTier).rarePaCap : hardCap;
    return Math.min(cap, Math.max(ca + 2, ca + upside));
  }
  let bonus = 0;
  if (age <= 20) bonus = randInt(5, 13);
  else if (age <= 23) bonus = randInt(3, 9);
  else if (age <= 27) bonus = randInt(1, 5);
  else if (age <= 30) bonus = randInt(0, 2);
  else bonus = 0;
  return Math.min(hardCap, Math.max(ca, ca + bonus));
}

export function calcTransferValue(player: Pick<DraftPlayer, 'ca' | 'pa' | 'age' | 'tier'>): number {
  const ca = player.ca;
  const pa = player.pa ?? ca;
  const lowBase = Math.pow(Math.max(1, ca - 24), 1.55) * 1.45;
  const highPremium = ca > 64 ? Math.pow(ca - 64, 1.55) * 3.8 : 0;
  const base = Math.max(30, Math.round(lowBase + highPremium));
  const upside = Math.max(0, pa - ca);
  const ageFactor =
    player.age <= 20 ? 1.38 :
    player.age <= 23 ? 1.24 :
    player.age <= 27 ? 1.08 :
    player.age <= 30 ? 0.85 :
    0.58;
  const paTierScale = ca >= 65 ? 1.0 : ca >= 50 ? 0.65 : 0.35;
  const paBonus = upside * (player.age <= 22 ? 5.5 : player.age <= 26 ? 3.2 : 1.0) * paTierScale;
  const tierMul = player.tier === 'S' ? 1.22 : player.tier === 'A' ? 1.1 : 1.0;
  return Math.max(35, Math.round((base * ageFactor + paBonus) * tierMul));
}

export function generateDraftPlayer(role: PlayerRole, targetBand?: number, forcedAge?: number): DraftPlayer {
  playerSeq++;
  const group = getRoleGroup(role);
  const archList = ARCHETYPES[group];
  const arch = archList[randInt(0, archList.length - 1)];

  const baseLevel = targetBand ?? randInt(64, 83);
  const rollAttr = (key: keyof PlayerAttributes, defaultBias = 0) => {
    const bias = (arch.biases[key] ?? defaultBias);
    return clampAttr(baseLevel + bias + randInt(-4, 4));
  };

  const attributes: PlayerAttributes = {
    passing: rollAttr('passing'),
    shooting: rollAttr('shooting', group === 'CB' || group === 'GK' ? -22 : 0),
    dribbling: rollAttr('dribbling', group === 'GK' ? -25 : 0),
    pace: rollAttr('pace'),
    strength: rollAttr('strength'),
    defending: rollAttr('defending', group === 'ATT' ? -28 : 0),
    positioning: rollAttr('positioning'),
    composure: rollAttr('composure'),
    stamina: rollAttr('stamina', 4),
    goalkeeping: group === 'GK' ? rollAttr('goalkeeping') : randInt(20, 35),
  };

  // Step 4: 保持加权 CA 守恒在 targetBand ±2，同时保留 25~35 点小属性偏科极差
  let ca = computeWeightedCA(role, attributes);
  if (Math.abs(ca - baseLevel) > 2) {
    const fix = baseLevel - ca;
    const nudgeKeys: Array<keyof PlayerAttributes> =
      group === 'GK'
        ? ['goalkeeping', 'positioning', 'composure', 'passing']
        : ['passing', 'shooting', 'dribbling', 'pace', 'strength', 'defending', 'positioning', 'composure', 'stamina'];
    for (const k of nudgeKeys) attributes[k] = clampAttr(attributes[k] + fix);
    ca = computeWeightedCA(role, attributes);
  }
  const tier = calcTier(ca);
  const cost = Math.max(30, Math.round(32 + Math.max(0, ca - 35) * 1.9));
  const age = forcedAge ?? randInt(19, 32);
  const pa = computeInitialPA(ca, age, age <= 19);
  const marketValue = calcTransferValue({ ca, pa, age, tier });

  // Step 4: 严格从原型专属池抽取，按 PA 分档收敛到最多 2 个常规特质槽（+1 隐藏槽）
  const shuffledTraits = [...arch.traitPool];
  for (let i = shuffledTraits.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledTraits[i], shuffledTraits[j]] = [shuffledTraits[j], shuffledTraits[i]];
  }
  let goldCount = 0;
  let totalCount = 1;
  if (pa >= 90) {
    goldCount = Math.random() < 0.55 ? 2 : 1;
    totalCount = 2;
  } else if (pa >= 87) {
    goldCount = 1;
    totalCount = 2;
  } else if (pa >= 79) {
    goldCount = Math.random() < 0.65 ? 1 : 0;
    totalCount = Math.random() < 0.70 ? 2 : 1;
  } else if (pa >= 65) {
    goldCount = 0;
    totalCount = Math.random() < 0.25 ? 2 : 1;
  } else {
    goldCount = 0;
    totalCount = Math.random() < 0.68 ? 1 : 0;
  }
  totalCount = Math.min(2, shuffledTraits.length, totalCount);
  goldCount = Math.min(goldCount, totalCount);
  const goldTraits = shuffledTraits.slice(0, goldCount);
  const silverTraits = shuffledTraits.slice(goldCount, totalCount);
  const traits = [...goldTraits, ...silverTraits];

  const secondaryRoles = rollSecondaryRoles(role, tier);
  const generatedName = generateRegionPlayerName(activeGenerationRegionId);
  const hiddenTrait = rollHiddenTraitForRole(role);

  return {
    id: `p_${playerSeq}`,
    name: generatedName.zh,
    nameEn: generatedName.en,
    role,
    secondaryRoles,
    shirtNumber: randInt(1, 99),
    attributes,
    traits,
    goldTraits,
    silverTraits,
    hiddenTrait,
    seasonYellowsSinceBan: 0,
    suspendedRounds: 0,
    fitness: 100,
    ca,
    pa,
    scoutFogLevel: 0,
    marketValue,
    cost,
    tier,
    age,
    trait: `${arch.label} · ${traits.map(tr => tTrait(tr)).join(' / ')}`,
    seasonStats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      yellowCards: 0,
      redCards: 0,
    },
  };
}

function pickYouthScoutHint(p: DraftPlayer): string {
  if (p.role === 'GK') return p.attributes.goalkeeping >= p.attributes.positioning ? 'youth.hint.gk_reflex' : 'youth.hint.gk_command';
  const a = p.attributes;
  if (a.pace >= a.shooting && a.pace >= a.passing && a.pace >= a.defending) return 'youth.hint.speedster';
  if (a.shooting >= a.passing && a.shooting >= a.defending) return 'youth.hint.finisher';
  if (a.passing >= a.defending) return 'youth.hint.playmaker';
  if (a.strength >= a.defending) return 'youth.hint.physical';
  return 'youth.hint.stopper';
}

export function generateYouthProspect(
  academyLv: number,
  currentTier: number,
  scoutLv = 0,
  bandBonus = 0,
  ticketTier: YouthTicketTier = 'local',
  target?: { allowedRoles?: PlayerRole[]; targetStyle?: TacticalStyle }
): DraftPlayer {
  const defaultRoles: PlayerRole[] = ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];
  const rolePool = target?.allowedRoles && target.allowedRoles.length > 0 ? target.allowedRoles : defaultRoles;
  const role = rolePool[randInt(0, rolePool.length - 1)];
  const caps = getTierProgressionCaps(currentTier);
  const acaBonus = Math.min(6, academyLv * 0.8);

  // 按试训券档位 + 青训基建抽刮刮乐品质（铜 / 银 / 金 / 彩稀世）
  const roll = Math.random() * 100;
  const prismPct = ticketTier === 'overseas' ? Math.min(14, 8 + academyLv * 0.6) : ticketTier === 'regional' ? Math.min(7, 4 + academyLv * 0.4) : Math.min(4, 2 + academyLv * 0.25);
  const goldPct = ticketTier === 'overseas' ? 36 : ticketTier === 'regional' ? 22 + academyLv : 10 + academyLv * 1.2;
  const silverPct = ticketTier === 'overseas' ? 38 : ticketTier === 'regional' ? 42 : 34;
  let rarity: YouthRarity;
  if (roll < prismPct) rarity = 'prismatic';
  else if (roll < prismPct + goldPct) rarity = 'gold';
  else if (roll < prismPct + goldPct + silverPct) rarity = 'silver';
  else rarity = 'bronze';

  const rarityCaBias = rarity === 'prismatic' ? 2 : rarity === 'gold' ? 1 : rarity === 'silver' ? 0 : -2;
  const band = Math.min(
    caps.caMax - 1,
    Math.max(32, Math.round(caps.caMin - 2 + acaBonus * 0.6 + bandBonus * 0.5 + rarityCaBias + randInt(-2, 2)))
  );
  const age = randInt(16, 18);
  const p = generateDraftPlayer(role, band, age);

  // 定向战术流派属性倾斜（不打破级别战力上限，确保高体系契合度）
  if (target?.targetStyle && role !== 'GK') {
    const st = target.targetStyle;
    const bump = (k: keyof DraftPlayer['attributes'], delta: number) => {
      p.attributes[k] = Math.max(25, Math.min(92, p.attributes[k] + delta));
    };
    if (st === 'tiki_taka') {
      bump('passing', 4);
      bump('composure', 3);
      bump('dribbling', 2);
    } else if (st === 'gegenpress') {
      bump('stamina', 4);
      bump('pace', 3);
      bump('defending', 2);
    } else if (st === 'wing_play') {
      bump('pace', 4);
      bump('dribbling', 3);
      bump('passing', 2);
    } else if (st === 'counter') {
      bump('pace', 4);
      bump('shooting', 3);
      bump('positioning', 2);
    } else if (st === 'park_bus') {
      bump('defending', 4);
      bump('strength', 3);
      bump('positioning', 3);
    } else {
      bump('passing', 2);
      bump('stamina', 2);
      bump('positioning', 2);
    }
    p.ca = Math.min(caps.caMax - 1, computeWeightedCA(role, p.attributes));
  }

  let targetPA: number;
  if (rarity === 'prismatic') {
    targetPA = randInt(Math.max(caps.regularPaCap + 2, caps.rarePaCap - 2), caps.rarePaCap);
  } else if (rarity === 'gold') {
    targetPA = randInt(Math.max(p.ca + 6, caps.regularPaCap - 2), Math.min(caps.rarePaCap - 2, caps.regularPaCap + 3));
  } else if (rarity === 'silver') {
    targetPA = randInt(Math.max(p.ca + 4, caps.regularPaCap - 6), caps.regularPaCap - 1);
  } else {
    targetPA = randInt(Math.max(p.ca + 2, caps.regularPaCap - 10), Math.max(p.ca + 4, caps.regularPaCap - 4));
  }
  p.pa = Math.max(p.ca + 2, Math.min(caps.rarePaCap, targetPA));

  const styleTraitPick = (): string => {
    if (role === 'GK') return TRAIT_ID.SHOT_STOPPER;
    if (target?.targetStyle === 'tiki_taka') return TRAIT_ID.KILLER_PASS;
    if (target?.targetStyle === 'gegenpress') return TRAIT_ID.SLIDE_TACKLE;
    if (target?.targetStyle === 'wing_play') return TRAIT_ID.FAST_STARTER;
    if (target?.targetStyle === 'counter') return TRAIT_ID.FOX_IN_BOX;
    if (target?.targetStyle === 'park_bus') return TRAIT_ID.SLIDE_TACKLE;
    return ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(role)
      ? TRAIT_ID.SLIDE_TACKLE
      : ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(role)
        ? TRAIT_ID.KILLER_PASS
        : TRAIT_ID.FOX_IN_BOX;
  };

  // 稀世/金卡附带额外招牌特质，增强刮奖爽感
  if (rarity === 'prismatic' && (p.goldTraits?.length ?? 0) === 0) {
    const starTrait = styleTraitPick();
    p.goldTraits = [starTrait];
    p.traits = Array.from(new Set([starTrait, ...(p.traits ?? [])]));
  } else if (rarity === 'gold' && (p.silverTraits?.length ?? 0) === 0) {
    const sTrait = role === 'GK' ? TRAIT_ID.SHOT_STOPPER : target?.targetStyle ? styleTraitPick() : TRAIT_ID.METRONOME;
    p.silverTraits = [sTrait];
    p.traits = Array.from(new Set([sTrait, ...(p.traits ?? [])]));
  }

  p.youthTicketTier = ticketTier;
  p.youthRarity = rarity;
  p.youthScoutHint = pickYouthScoutHint(p);
  p.youthScratched = false;
  p.youthScratchPct = 0;
  p.isAcademy = true;
  p.marketValue = calcTransferValue(p);

  const fog: 0 | 1 | 2 = scoutLv >= 7 ? 1 : 0;
  p.scoutFogLevel = fog;
  const spread = fog === 0 ? 7 : 4;
  const paVal = p.pa ?? p.ca;
  p.paEstMin = Math.max(p.ca, paVal - randInt(2, spread));
  p.paEstMax = Math.min(caps.rarePaCap, Math.max(p.paEstMin, paVal + randInt(2, spread)));
  return p;
}

export function generateInitialSkeleton8(currentTier: number): DraftPlayer[] {
  return generateInitialSkeleton11(currentTier);
}

export function createReturningCaptainLinFeng(): DraftPlayer {
  const attributes: PlayerAttributes = {
    passing: 84,
    shooting: 88,
    dribbling: 82,
    pace: 72,
    strength: 80,
    defending: 76,
    positioning: 86,
    composure: 92,
    stamina: 76,
    goalkeeping: 25,
  };
  const ca = computeWeightedCA('ST', attributes);
  return {
    id: 'captain_lin_feng',
    name: PROLOGUE_CAPTAIN_NAME.zh,
    nameEn: PROLOGUE_CAPTAIN_NAME.en,
    role: 'ST',
    secondaryRoles: ['CAM', 'CM', 'CDM', 'CB'],
    shirtNumber: 10,
    attributes,
    traits: [TRAIT_ID.LONG_SHOT, TRAIT_ID.BIG_GAME, TRAIT_ID.METRONOME, TRAIT_ID.FOX_IN_BOX],
    goldTraits: [TRAIT_ID.LONG_SHOT, TRAIT_ID.BIG_GAME],
    silverTraits: [TRAIT_ID.METRONOME, TRAIT_ID.FOX_IN_BOX],
    hiddenTrait: undefined,
    seasonYellowsSinceBan: 0,
    suspendedRounds: 0,
    fitness: 100,
    ca,
    pa: ca,
    scoutFogLevel: 2,
    paEstMin: ca,
    paEstMax: ca,
    marketValue: 0,
    cost: 0,
    tier: 'S',
    age: 38,
    coreTag: 'veteran',
    isPrologueCaptain: true,
    isNewSigning: true,
    trait: t('pool.captain_trait'),
    seasonStats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      yellowCards: 0,
      redCards: 0,
    },
  };
}

export function generateInitialSkeleton11(currentTier: number): DraftPlayer[] {
  const tierBase = Math.max(36, 38 + (7 - Math.max(1, Math.min(7, currentTier))) * 6);
  const skeletonRoles: PlayerRole[] = ['GK', 'CB', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];
  const shirtNums = [1, 4, 5, 3, 2, 6, 8, 18, 11, 7, 9];
  return skeletonRoles.map((role, idx) => {
    const band = Math.max(32, tierBase - 3 + randInt(-2, 3));
    const p = generateDraftPlayer(role, band, randInt(20, 29));
    p.shirtNumber = shirtNums[idx] ?? (idx + 1);
    p.scoutFogLevel = 2;
    p.paEstMin = p.pa;
    p.paEstMax = p.pa;
    return p;
  });
}

export function generateCorePackChoices(line: 'DEF' | 'MID' | 'ATT', currentTier: number): DraftPlayer[] {
  const tierBase = Math.max(38, 38 + (7 - Math.max(1, Math.min(7, currentTier))) * 6);
  const roleSets: Record<'DEF' | 'MID' | 'ATT', PlayerRole[]> = {
    DEF: ['CB', 'CB', 'LB', 'RB', 'GK'],
    MID: ['CDM', 'CM', 'CM', 'CAM', 'LM'],
    ATT: ['ST', 'ST', 'LW', 'RW', 'CAM'],
  };
  const roles = [...roleSets[line]];
  for (let i = roles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [roles[i], roles[j]] = [roles[j], roles[i]];
  }

  // 5 张卡梯度：1 名即战力老将 + 2 名当打中坚 + 2 名高潜小妖（每包 5 选 3）
  const specs: Array<{
    tag: 'veteran' | 'balanced' | 'wonderkid';
    ageMin: number;
    ageMax: number;
    caBand: number;
  }> = [
    {
      // 即战力老将：唯一越级大腿（第7级约 51~54 CA），但 PA = CA 零成长且季末衰老
      tag: 'veteran',
      ageMin: 29,
      ageMax: 33,
      caBand: Math.min(88, tierBase + randInt(11, 14)),
    },
    {
      // 当打中坚 1：略高于同级联赛基准(42)，第7级严格控制在 43~48 CA（不超过 50）
      tag: 'balanced',
      ageMin: 23,
      ageMax: 26,
      caBand: Math.min(83, tierBase + randInt(4, 7)),
    },
    {
      // 当打中坚 2：第7级约 42~47 CA
      tag: 'balanced',
      ageMin: 22,
      ageMax: 25,
      caBand: Math.min(82, tierBase + randInt(3, 6)),
    },
    {
      // 高潜小妖 1：第7级约 34~38 CA，但拥有全队最高 PA 天花板
      tag: 'wonderkid',
      ageMin: 17,
      ageMax: 19,
      caBand: Math.max(33, tierBase - randInt(3, 5)),
    },
    {
      // 高潜小妖 2：17~19 岁高潜彩票
      tag: 'wonderkid',
      ageMin: 17,
      ageMax: 19,
      caBand: Math.max(32, tierBase - randInt(4, 6)),
    },
  ];

  const nudgePlayerCA = (p: DraftPlayer, delta: number) => {
    if (delta === 0) return;
    const keys: Array<keyof PlayerAttributes> =
      p.role === 'GK'
        ? ['goalkeeping', 'positioning', 'composure', 'passing', 'stamina']
        : ['passing', 'shooting', 'dribbling', 'pace', 'strength', 'defending', 'positioning', 'composure', 'stamina'];
    for (const k of keys) p.attributes[k] = clampAttr(p.attributes[k] + delta);
    p.ca = computeWeightedCA(p.role, p.attributes);
    p.tier = calcTier(p.ca);
  };

  const players = specs.map((spec, idx) => {
    const role = roles[idx];
    const p = generateDraftPlayer(role, spec.caBand, randInt(spec.ageMin, spec.ageMax));
    if (spec.tag === 'veteran') {
      p.attributes.composure = clampAttr(p.attributes.composure + 5);
      p.attributes.positioning = clampAttr(p.attributes.positioning + 4);
      p.ca = computeWeightedCA(role, p.attributes);
      p.tier = calcTier(p.ca);
    }
    p.coreTag = spec.tag;
    p.scoutFogLevel = 2;
    p.isNewSigning = true;
    return p;
  });

  const vet = players[0];
  const bals = [players[1], players[2]];
  const kids = [players[3], players[4]];

  // 严格卡死三档 CA 区间：第7级(tierBase=38) 小妖 34~38 / 中坚 42~48 (<=50) / 老将 51~55
  const balMaxCA = Math.min(84, tierBase + 10);
  const kidMaxCA = Math.min(80, tierBase + 1);
  for (const kid of kids) {
    if (kid.ca > kidMaxCA) {
      nudgePlayerCA(kid, kidMaxCA - randInt(1, 3) - kid.ca);
    }
  }
  const maxKidCA = Math.max(...kids.map(k => k.ca));
  for (const bal of bals) {
    if (bal.ca <= maxKidCA + 3) {
      nudgePlayerCA(bal, maxKidCA + 4 - bal.ca);
    }
    if (bal.ca > balMaxCA) {
      nudgePlayerCA(bal, balMaxCA - randInt(0, 2) - bal.ca);
    }
  }
  const maxBalCA = Math.max(...bals.map(b => b.ca));
  if (vet.ca <= maxBalCA + 4) {
    nudgePlayerCA(vet, maxBalCA + 5 - vet.ca);
  }

  // 严格按 7 级联赛上限拉开 PA 生态位：老将 PA = CA < 中坚 PA <= regularPaCap < 小妖 PA <= rarePaCap
  const caps = getTierProgressionCaps(currentTier);
  vet.pa = vet.ca;
  for (const bal of bals) {
    bal.pa = Math.min(caps.regularPaCap, Math.max(bal.ca + 4, caps.regularPaCap - randInt(0, 4)));
  }
  for (const kid of kids) {
    kid.pa = Math.min(caps.rarePaCap, Math.max(kid.ca + 10, caps.rarePaCap - randInt(0, 4)));
  }

  for (const p of players) {
    p.paEstMin = p.pa;
    p.paEstMax = p.pa;
    p.marketValue = calcTransferValue(p);
  }
  return players;
}

export function rollBrokerRecommendation(
  currentTier: number,
  boxTier: 'small' | 'large',
  medLv = 0,
  opts?: { posLine?: 'ATT' | 'MID' | 'DEF' | 'GK'; style?: TacticalStyle }
): import('./types').PendingBrokerResult {
  const lineRoles: Record<'ATT' | 'MID' | 'DEF' | 'GK', PlayerRole[]> = {
    ATT: ['ST', 'LW', 'RW'],
    MID: ['CDM', 'CM', 'CAM', 'LM', 'RM'],
    DEF: ['CB', 'LB', 'RB', 'LWB', 'RWB'],
    GK: ['GK'],
  };
  const roles: PlayerRole[] = opts?.posLine
    ? lineRoles[opts.posLine]
    : ['CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST', 'GK'];
  const role = roles[randInt(0, roles.length - 1)];
  const tierBaseCA = Math.max(40, 38 + (7 - Math.max(1, Math.min(7, currentTier))) * 6);
  const tierBasePA = Math.min(92, tierBaseCA + 14);
  const packCost = boxTier === 'large' ? 450 : 220;

  const r = Math.random() * 100;
  let outcome: import('./types').BrokerOutcomeTier;
  let caMulMin: number;
  let caMulMax: number;
  let paMulMin: number;
  let paMulMax: number;
  let sellMulMin: number;
  let sellMulMax: number;
  let outcomeLabel: string;
  let note: string;

  if (boxTier === 'small') {
    if (r < 55) {
      outcome = 'bust';
      caMulMin = 0.80; caMulMax = 0.95;
      paMulMin = 0.90; paMulMax = 1.05;
      sellMulMin = 0.30; sellMulMax = 0.50;
      outcomeLabel = t('pool.broker.s_bust.label');
      note = t('pool.broker.s_bust.note');
    } else if (r < 85) {
      outcome = 'solid';
      caMulMin = 1.00; caMulMax = 1.08;
      paMulMin = 1.05; paMulMax = 1.12;
      sellMulMin = 0.65; sellMulMax = 0.82;
      outcomeLabel = t('pool.broker.s_solid.label');
      note = t('pool.broker.s_solid.note');
    } else if (r < 97) {
      outcome = 'gem';
      caMulMin = 1.10; caMulMax = 1.18;
      paMulMin = 1.15; paMulMax = 1.22;
      sellMulMin = 1.15; sellMulMax = 1.40;
      outcomeLabel = t('pool.broker.s_gem.label');
      note = t('pool.broker.s_gem.note');
    } else {
      outcome = 'superstar';
      caMulMin = 1.22; caMulMax = 1.30;
      paMulMin = 1.25; paMulMax = 1.35;
      sellMulMin = 1.85; sellMulMax = 2.30;
      outcomeLabel = t('pool.broker.s_star.label');
      note = t('pool.broker.s_star.note');
    }
  } else {
    if (r < 48) {
      outcome = 'bust';
      caMulMin = 0.85; caMulMax = 1.00;
      paMulMin = 0.95; paMulMax = 1.08;
      sellMulMin = 0.32; sellMulMax = 0.52;
      outcomeLabel = t('pool.broker.l_bust.label');
      note = t('pool.broker.l_bust.note');
    } else if (r < 80) {
      outcome = 'solid';
      caMulMin = 1.05; caMulMax = 1.14;
      paMulMin = 1.10; paMulMax = 1.18;
      sellMulMin = 0.70; sellMulMax = 0.88;
      outcomeLabel = t('pool.broker.l_solid.label');
      note = t('pool.broker.l_solid.note');
    } else if (r < 94) {
      outcome = 'gem';
      caMulMin = 1.15; caMulMax = 1.22;
      paMulMin = 1.18; paMulMax = 1.28;
      sellMulMin = 1.22; sellMulMax = 1.50;
      outcomeLabel = t('pool.broker.l_gem.label');
      note = t('pool.broker.l_gem.note');
    } else {
      outcome = 'superstar';
      caMulMin = 1.25; caMulMax = 1.35;
      paMulMin = 1.28; paMulMax = 1.40;
      sellMulMin = 1.95; sellMulMax = 2.45;
      outcomeLabel = t('pool.broker.l_star.label');
      note = t('pool.broker.l_star.note');
    }
  }

  const caMul = caMulMin + Math.random() * (caMulMax - caMulMin);
  const paMul = paMulMin + Math.random() * (paMulMax - paMulMin);
  const caps = getTierProgressionCaps(currentTier);
  const targetBand = Math.max(caps.caMin - 4, Math.min(caps.caMax + (outcome === 'superstar' ? 4 : 2), Math.round(tierBaseCA * caMul)));
  const age = outcome === 'bust' ? randInt(25, 31) : outcome === 'superstar' ? randInt(19, 24) : randInt(20, 27);

  // 若开启流派定向，则多轮抽取偏科原型并择优选取最契合该流派的候选人
  let p = generateDraftPlayer(role, targetBand, age);
  if (opts?.style) {
    let bestFit = computeStyleFitScore(p, opts.style, role, currentTier).score;
    const wantElite = outcome === 'gem' || outcome === 'superstar';
    for (let attempt = 0; attempt < 8; attempt++) {
      if (wantElite ? bestFit >= 85 : bestFit >= 72) break;
      const cand = generateDraftPlayer(role, targetBand, age);
      const fitScore = computeStyleFitScore(cand, opts.style, role, currentTier).score;
      if (fitScore > bestFit) {
        p = cand;
        bestFit = fitScore;
      }
    }
  }

  const brokerPaCap = outcome === 'superstar' || outcome === 'gem' ? caps.rarePaCap : caps.regularPaCap;
  p.pa = Math.max(p.ca, Math.min(brokerPaCap, Math.round(tierBasePA * paMul)));

  // Step 4: 按经纪人开箱档位绑定金/银标与隐藏特质（严格遵守 2 常规槽上限）
  const archPool = getArchetypeTraitPool(role);
  const pickFromPool = (exclude: string[]): string | undefined => {
    const avail = archPool.filter(tr => !exclude.includes(tr));
    return avail.length > 0 ? avail[randInt(0, avail.length - 1)] : undefined;
  };
  p.goldTraits = (p.goldTraits ?? []).slice(0, 2);
  p.silverTraits = (p.silverTraits ?? []).filter(tr => !p.goldTraits!.includes(tr)).slice(0, Math.max(0, 2 - p.goldTraits.length));

  if (outcome === 'superstar') {
    while (p.goldTraits.length < 2) {
      const next = p.silverTraits.shift() ?? pickFromPool([...p.goldTraits, ...p.silverTraits]);
      if (!next) break;
      p.goldTraits.push(next);
    }
    p.silverTraits = [];
    if (!p.hiddenTrait && Math.random() < 0.60) {
      p.hiddenTrait = HIDDEN_TRAIT_IDS[randInt(0, HIDDEN_TRAIT_IDS.length - 1)];
    }
  } else if (outcome === 'gem') {
    if (p.goldTraits.length < 1) {
      const next = p.silverTraits.shift() ?? pickFromPool([...p.goldTraits, ...p.silverTraits]);
      if (next) p.goldTraits.push(next);
    }
    if (p.goldTraits.length + p.silverTraits.length < 2) {
      const sNext = pickFromPool([...p.goldTraits, ...p.silverTraits]);
      if (sNext) p.silverTraits.push(sNext);
    }
  } else if (outcome === 'solid') {
    if (p.goldTraits.length + p.silverTraits.length < 1) {
      const sNext = pickFromPool([...p.goldTraits, ...p.silverTraits]);
      if (sNext) p.silverTraits.push(sNext);
    }
  } else if (outcome === 'bust') {
    if (p.goldTraits.length + p.silverTraits.length < 1) {
      const sNext = pickFromPool([...p.goldTraits, ...p.silverTraits]);
      if (sNext) p.silverTraits.push(sNext);
    }
    const glassChance = Math.max(0.12, 0.35 - medLv * 0.02);
    if (Math.random() < glassChance) {
      p.injuredRounds = 2;
      p.strainWarning = true;
      note = t('pool.broker.glass_note');
    }
  }
  p.traits = Array.from(new Set([...p.goldTraits, ...p.silverTraits]));

  p.marketValue = calcTransferValue(p);
  p.scoutFogLevel = 2;
  p.paEstMin = p.pa;
  p.paEstMax = p.pa;
  p.isNewSigning = true;

  const sellMul = sellMulMin + Math.random() * (sellMulMax - sellMulMin);
  const sellPrice = Math.max(25, Math.round(packCost * sellMul));

  return {
    boxTier,
    outcome,
    outcomeLabel,
    player: p,
    sellPrice,
    note,
  };
}

export function generateBlackMarketPlayer(currentTier: number, _minCA = 66): DraftPlayer {
  return rollBrokerRecommendation(currentTier, 'small', 0).player;
}

/**
 * 生成一组平衡的 Shuffle Draft 候选池（默认 20 人）
 */
export function generateShuffleSet(size = 20, minBand = 63, maxBand = 85): DraftPlayer[] {
  const roleDistribution: PlayerRole[] = [
    'GK', 'GK',
    'CB', 'CB', 'CB', 'LB', 'RB',
    'CDM', 'CM', 'CM', 'CAM', 'LM', 'RM',
    'LW', 'RW', 'ST', 'ST',
    'CB', 'CM', 'ST',
  ];
  const shuffledRoles = [...roleDistribution];
  for (let i = shuffledRoles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledRoles[i], shuffledRoles[j]] = [shuffledRoles[j], shuffledRoles[i]];
  }
  const pool: DraftPlayer[] = [];
  const span = Math.max(4, maxBand - minBand);
  const midLow = minBand + Math.round(span * 0.35);
  const midHigh = minBand + Math.round(span * 0.72);
  for (let i = 0; i < size; i++) {
    const role = shuffledRoles[i % shuffledRoles.length];
    const roll = Math.random();
    const band =
      roll < 0.16 ? randInt(midHigh, maxBand) :
      roll < 0.56 ? randInt(midLow, midHigh) :
      randInt(minBand, midLow);
    pool.push(generateDraftPlayer(role, band));
  }
  return pool.sort((a, b) => b.ca - a.ca);
}
