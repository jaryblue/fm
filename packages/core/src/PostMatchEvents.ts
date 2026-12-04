/**
 * @fm-league/core - 赛后分层肉鸽事件池、动态契约工厂与三态概率博弈系统 (V6 定型版)
 * - 彻底清除老版本 elementsGain / grantCardLevel / 老 PT 数值残留
 * - 扩充至 32 条分层三态博弈事件 + 动态确定性契约工厂（10 代价 × 12 收益 × 3 档风味）
 * - 统一重导出 20 条跨轮次 A/B/C 记忆事件引擎
 */

import { TRAIT_ID } from '../../engine/src/traitIds';
import { formatAmount, t, tTrait } from './i18n';
import {
  DynamicContractSpec,
  GambleOutcomeTier,
  LeagueClub,
  LeagueTierBracket,
  MetaLevels,
  PostMatchRewardOption,
  PostMatchRoundCadence,
  TriStateGambleSpec,
} from './types';

export {
  MEMORY_EVENTS,
  MEMORY_EVENT_MAP,
  rollMemoryEventOption,
  resolveMemoryEventChoice,
  type MemoryEventGenContext,
  type MemoryEventResolveHelpers,
} from './PostMatchMemoryEvents';

export interface GambleGenContext {
  tier: number;
  round: number;
  won: boolean;
  winlessStreak: number;
  club: LeagueClub;
  metaLevels: MetaLevels;
  recentEventIds: string[];
}

interface TierGambleTemplate {
  id: string;
  bracket: LeagueTierBracket;
  tierMin: number;
  tierMax: number;
  cadences: PostMatchRoundCadence[];
  rarity: 'common' | 'rare' | 'epic';
  build: (ctx: GambleGenContext) => PostMatchRewardOption;
}

export function getRoundCadence(round: number, winlessStreak: number): PostMatchRoundCadence {
  if (winlessStreak >= 2) return 'crisis';
  if (round % 4 === 0) return 'focus';
  return 'normal';
}

export function getTierBracket(tier: number): Exclude<LeagueTierBracket, 'all'> {
  if (tier >= 6) return 'grassroots';
  if (tier >= 3) return 'pro';
  return 'elite';
}

export function computeAdjustedProbs(
  base: { pos: number; neg: number; jack: number },
  adjust: { jackBonus?: number; negReduce?: number }
): { pos: number; neg: number; jack: number } {
  const jAdd = Math.max(0, Math.min(20, Math.round(adjust.jackBonus ?? 0)));
  const nSub = Math.max(0, Math.min(base.neg - 8, Math.round(adjust.negReduce ?? 0)));
  const neg = Math.max(8, base.neg - nSub);
  const jack = Math.min(45, base.jack + jAdd);
  const pos = Math.max(10, 100 - neg - jack);
  return { pos, neg, jack };
}

export function rollTriStateGamble(spec: TriStateGambleSpec): GambleOutcomeTier {
  const roll = Math.random() * 100;
  if (roll < spec.jackpot.prob) return 'jackpot';
  if (roll < spec.jackpot.prob + spec.negative.prob) return 'negative';
  return 'positive';
}

function pickKeyPlayers(club: LeagueClub) {
  const squad = club.squad;
  const starterSet = new Set(club.starterIds);
  const starters = squad.filter(p => starterSet.has(p.id));
  const captain = squad.find(p => p.id === club.captainId) ?? starters[0] ?? squad[0];
  const topScorer = [...squad].sort((a, b) => b.seasonStats.goals - a.seasonStats.goals || b.ca - a.ca)[0] ?? squad[0];
  const u23 = [...squad].filter(p => p.age <= 23).sort((a, b) => b.ca - a.ca)[0] ?? squad[0];
  const veteran = [...squad].filter(p => p.age >= 27).sort((a, b) => b.ca - a.ca)[0] ?? squad[0];
  const gk = squad.find(p => p.role === 'GK') ?? squad[0];
  return { captain, topScorer, u23, veteran, gk };
}

export const TIER_GAMBLE_TEMPLATES: TierGambleTemplate[] = [
  // ==================== 1. 草根与地区联赛专属 (Tier 7 ~ 6, 9 条) ====================
  {
    id: 'gr_part_time_extra',
    bracket: 'grassroots',
    tierMin: 6,
    tierMax: 7,
    cadences: ['normal', 'focus', 'crisis'],
    rarity: 'rare',
    build: (ctx) => {
      const { u23 } = pickKeyPlayers(ctx.club);
      const p = computeAdjustedProbs({ pos: 55, neg: 25, jack: 20 }, { jackBonus: ctx.won ? 5 : 0, negReduce: ctx.metaLevels.medical * 2 });
      const traitName = tTrait(TRAIT_ID.FOX_IN_BOX);
      return {
        id: `pm_gb_gr_part_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.gr_part_time_extra.title', { name: u23.name }),
        subtitle: t('pme.g.gr_part_time_extra.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'rare',
        gamble: {
          eventId: 'gr_part_time_extra',
          bracket: 'grassroots',
          tierMin: 6,
          tierMax: 7,
          modifierHint: t('pme.g.gr_part_time_extra.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.gr_part_time_extra.pos_lbl'), summary: t('pme.g.gr_part_time_extra.pos_sum', { name: u23.name }), effect: { nextMatchBuff: { passingBonus: 2, shootingBonus: 2, note: t('pme.g.gr_part_time_extra.pos_note') } } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.gr_part_time_extra.neg_lbl'), summary: t('pme.g.gr_part_time_extra.neg_sum', { name: u23.name }), effect: { targetPlayerId: u23.id, fitnessDelta: -15, moraleShift: 'low' } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.gr_part_time_extra.jack_lbl'), summary: t('pme.g.gr_part_time_extra.jack_sum', { name: u23.name, trait: traitName }), effect: { targetPlayerId: u23.id, tempTrait: { trait: TRAIT_ID.FOX_IN_BOX, tier: 'silver', rounds: 4 }, nextMatchBuff: { shootingBonus: 3, note: t('pme.g.gr_part_time_extra.jack_note') } } },
        },
      };
    },
  },
  {
    id: 'gr_sponsor_bet',
    bracket: 'grassroots',
    tierMin: 6,
    tierMax: 7,
    cadences: ['normal', 'focus'],
    rarity: 'common',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 54, neg: 26, jack: 20 }, { jackBonus: ctx.metaLevels.finance * 3, negReduce: ctx.metaLevels.finance * 2 });
      const amt20 = formatAmount(20);
      const amt40 = formatAmount(40);
      return {
        id: `pm_gb_gr_spon_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.gr_sponsor_bet.title'),
        subtitle: t('pme.g.gr_sponsor_bet.sub', { pos: p.pos, neg: p.neg, jack: p.jack, amt20, amt40 }),
        rarity: 'common',
        artHint: 'reward_funds_sponsor',
        gamble: {
          eventId: 'gr_sponsor_bet',
          bracket: 'grassroots',
          tierMin: 6,
          tierMax: 7,
          modifierHint: t('pme.g.gr_sponsor_bet.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.gr_sponsor_bet.pos_lbl'), summary: t('pme.g.gr_sponsor_bet.pos_sum', { amt20 }), effect: { fundsDelta: 20, metaDelta: 1 } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.gr_sponsor_bet.neg_lbl'), summary: t('pme.g.gr_sponsor_bet.neg_sum'), effect: { prepActionsDelta: -1 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.gr_sponsor_bet.jack_lbl'), summary: t('pme.g.gr_sponsor_bet.jack_sum', { amt40 }), effect: { fundsDelta: 40, metaDelta: 2, prepActionsDelta: 1 } },
        },
      };
    },
  },
  {
    id: 'gr_mud_pitch',
    bracket: 'grassroots',
    tierMin: 6,
    tierMax: 7,
    cadences: ['normal', 'crisis'],
    rarity: 'rare',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 55, neg: 25, jack: 20 }, { jackBonus: ctx.metaLevels.medical * 3, negReduce: ctx.metaLevels.medical * 3 });
      return {
        id: `pm_gb_gr_mud_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.gr_mud_pitch.title'),
        subtitle: t('pme.g.gr_mud_pitch.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'rare',
        artHint: 'reward_medical_recovery',
        gamble: {
          eventId: 'gr_mud_pitch',
          bracket: 'grassroots',
          tierMin: 6,
          tierMax: 7,
          modifierHint: t('pme.g.gr_mud_pitch.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.gr_mud_pitch.pos_lbl'), summary: t('pme.g.gr_mud_pitch.pos_sum'), effect: { fitnessDelta: 18 } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.gr_mud_pitch.neg_lbl'), summary: t('pme.g.gr_mud_pitch.neg_sum'), effect: { injureStarterRounds: 1 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.gr_mud_pitch.jack_lbl'), summary: t('pme.g.gr_mud_pitch.jack_sum'), effect: { fitnessDelta: 35, nextMatchBuff: { defendingBonus: 3, note: t('pme.g.gr_mud_pitch.jack_note') } } },
        },
      };
    },
  },
  {
    id: 'gr_midnight_barbecue',
    bracket: 'grassroots',
    tierMin: 6,
    tierMax: 7,
    cadences: ['normal', 'focus'],
    rarity: 'common',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 56, neg: 22, jack: 22 }, { jackBonus: ctx.metaLevels.training_ground * 2, negReduce: ctx.metaLevels.medical * 2 });
      return {
        id: `pm_gb_gr_bbq_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.gr_midnight_barbecue.title'),
        subtitle: t('pme.g.gr_midnight_barbecue.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'common',
        gamble: {
          eventId: 'gr_midnight_barbecue',
          bracket: 'grassroots',
          tierMin: 6,
          tierMax: 7,
          modifierHint: t('pme.g.gr_midnight_barbecue.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.gr_midnight_barbecue.pos_lbl'), summary: t('pme.g.gr_midnight_barbecue.pos_sum'), effect: { fitnessDelta: 12, moraleShift: 'high' } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.gr_midnight_barbecue.neg_lbl'), summary: t('pme.g.gr_midnight_barbecue.neg_sum'), effect: { injureStarterRounds: 1 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.gr_midnight_barbecue.jack_lbl'), summary: t('pme.g.gr_midnight_barbecue.jack_sum'), effect: { pairChemistryDelta: 12, moraleShift: 'high', metaDelta: 2 } },
        },
      };
    },
  },
  {
    id: 'gr_charity_match',
    bracket: 'grassroots',
    tierMin: 6,
    tierMax: 7,
    cadences: ['normal', 'crisis'],
    rarity: 'common',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 54, neg: 26, jack: 20 }, { jackBonus: ctx.metaLevels.finance * 2, negReduce: ctx.metaLevels.medical * 2 });
      const amt22 = formatAmount(22);
      const amt40 = formatAmount(40);
      return {
        id: `pm_gb_gr_char_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.gr_charity_match.title'),
        subtitle: t('pme.g.gr_charity_match.sub', { pos: p.pos, neg: p.neg, jack: p.jack, amt22, amt40 }),
        rarity: 'common',
        artHint: 'reward_funds_sponsor',
        gamble: {
          eventId: 'gr_charity_match',
          bracket: 'grassroots',
          tierMin: 6,
          tierMax: 7,
          modifierHint: t('pme.g.gr_charity_match.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.gr_charity_match.pos_lbl'), summary: t('pme.g.gr_charity_match.pos_sum', { amt22 }), effect: { fundsDelta: 22 } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.gr_charity_match.neg_lbl'), summary: t('pme.g.gr_charity_match.neg_sum'), effect: { fitnessDelta: -10 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.gr_charity_match.jack_lbl'), summary: t('pme.g.gr_charity_match.jack_sum', { amt40 }), effect: { fundsDelta: 40, metaDelta: 2 } },
        },
      };
    },
  },
  {
    id: 'gr_old_captain_notes',
    bracket: 'grassroots',
    tierMin: 6,
    tierMax: 7,
    cadences: ['focus', 'crisis'],
    rarity: 'rare',
    build: (ctx) => {
      const { captain } = pickKeyPlayers(ctx.club);
      const p = computeAdjustedProbs({ pos: 52, neg: 26, jack: 22 }, { jackBonus: ctx.metaLevels.training_ground * 2, negReduce: ctx.metaLevels.training_ground * 2 });
      return {
        id: `pm_gb_gr_note_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.gr_old_captain_notes.title'),
        subtitle: t('pme.g.gr_old_captain_notes.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'rare',
        gamble: {
          eventId: 'gr_old_captain_notes',
          bracket: 'grassroots',
          tierMin: 6,
          tierMax: 7,
          modifierHint: t('pme.g.gr_old_captain_notes.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.gr_old_captain_notes.pos_lbl'), summary: t('pme.g.gr_old_captain_notes.pos_sum'), effect: { teamFamiliarityDelta: 8 } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.gr_old_captain_notes.neg_lbl'), summary: t('pme.g.gr_old_captain_notes.neg_sum'), effect: { prepActionsDelta: -1 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.gr_old_captain_notes.jack_lbl'), summary: t('pme.g.gr_old_captain_notes.jack_sum', { name: captain.name, trait: tTrait(TRAIT_ID.BIG_GAME) }), effect: { targetPlayerId: captain.id, teamFamiliarityDelta: 14, tempTrait: { trait: TRAIT_ID.BIG_GAME, tier: 'silver', rounds: 3 } } },
        },
      };
    },
  },
  {
    id: 'gr_bus_breakdown',
    bracket: 'grassroots',
    tierMin: 6,
    tierMax: 7,
    cadences: ['normal', 'crisis'],
    rarity: 'common',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 56, neg: 24, jack: 20 }, { jackBonus: ctx.metaLevels.finance * 2, negReduce: ctx.metaLevels.medical * 2 });
      const amt28 = formatAmount(28);
      return {
        id: `pm_gb_gr_bus_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.gr_bus_breakdown.title'),
        subtitle: t('pme.g.gr_bus_breakdown.sub', { pos: p.pos, neg: p.neg, jack: p.jack, amt28 }),
        rarity: 'common',
        gamble: {
          eventId: 'gr_bus_breakdown',
          bracket: 'grassroots',
          tierMin: 6,
          tierMax: 7,
          modifierHint: t('pme.g.gr_bus_breakdown.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.gr_bus_breakdown.pos_lbl'), summary: t('pme.g.gr_bus_breakdown.pos_sum'), effect: { pairChemistryDelta: 8 } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.gr_bus_breakdown.neg_lbl'), summary: t('pme.g.gr_bus_breakdown.neg_sum'), effect: { fitnessDelta: -10 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.gr_bus_breakdown.jack_lbl'), summary: t('pme.g.gr_bus_breakdown.jack_sum', { amt28 }), effect: { fundsDelta: 28, moraleShift: 'high' } },
        },
      };
    },
  },
  {
    id: 'gr_local_radio',
    bracket: 'grassroots',
    tierMin: 6,
    tierMax: 7,
    cadences: ['normal', 'focus'],
    rarity: 'common',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 55, neg: 25, jack: 20 }, { jackBonus: ctx.metaLevels.scout * 2, negReduce: ctx.metaLevels.finance * 2 });
      const amt15 = formatAmount(15);
      const amt32 = formatAmount(32);
      return {
        id: `pm_gb_gr_radio_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.gr_local_radio.title'),
        subtitle: t('pme.g.gr_local_radio.sub', { pos: p.pos, neg: p.neg, jack: p.jack, amt15, amt32 }),
        rarity: 'common',
        gamble: {
          eventId: 'gr_local_radio',
          bracket: 'grassroots',
          tierMin: 6,
          tierMax: 7,
          modifierHint: t('pme.g.gr_local_radio.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.gr_local_radio.pos_lbl'), summary: t('pme.g.gr_local_radio.pos_sum', { amt15 }), effect: { scoutIntelDelta: 25, fundsDelta: 15 } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.gr_local_radio.neg_lbl'), summary: t('pme.g.gr_local_radio.neg_sum'), effect: { scoutIntelDelta: -15 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.gr_local_radio.jack_lbl'), summary: t('pme.g.gr_local_radio.jack_sum', { amt32 }), effect: { fundsDelta: 32, metaDelta: 2 } },
        },
      };
    },
  },
  {
    id: 'gr_gk_gloves_bargain',
    bracket: 'grassroots',
    tierMin: 6,
    tierMax: 7,
    cadences: ['normal', 'crisis'],
    rarity: 'rare',
    build: (ctx) => {
      const { gk } = pickKeyPlayers(ctx.club);
      const p = computeAdjustedProbs({ pos: 55, neg: 25, jack: 20 }, { jackBonus: ctx.metaLevels.scout * 2, negReduce: ctx.metaLevels.finance * 2 });
      const traitName = tTrait(TRAIT_ID.SHOT_STOPPER);
      return {
        id: `pm_gb_gr_gk_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.gr_gk_gloves_bargain.title', { name: gk.name }),
        subtitle: t('pme.g.gr_gk_gloves_bargain.sub', { pos: p.pos, neg: p.neg, jack: p.jack, trait: traitName }),
        rarity: 'rare',
        gamble: {
          eventId: 'gr_gk_gloves_bargain',
          bracket: 'grassroots',
          tierMin: 6,
          tierMax: 7,
          modifierHint: t('pme.g.gr_gk_gloves_bargain.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.gr_gk_gloves_bargain.pos_lbl'), summary: t('pme.g.gr_gk_gloves_bargain.pos_sum', { name: gk.name }), effect: { targetPlayerId: gk.id, tempAttrBuff: { attr: 'goalkeeping', delta: 3, rounds: 3, scope: 'target' } } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.gr_gk_gloves_bargain.neg_lbl'), summary: t('pme.g.gr_gk_gloves_bargain.neg_sum'), effect: { nextMatchBuff: { defendingBonus: -2, note: t('pme.g.gr_gk_gloves_bargain.neg_note') } } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.gr_gk_gloves_bargain.jack_lbl'), summary: t('pme.g.gr_gk_gloves_bargain.jack_sum', { name: gk.name, trait: traitName }), effect: { targetPlayerId: gk.id, tempTrait: { trait: TRAIT_ID.SHOT_STOPPER, tier: 'silver', rounds: 5 } } },
        },
      };
    },
  },

  // ==================== 2. 职业中游联赛专属 (Tier 5 ~ 3, 9 条) ====================
  {
    id: 'pro_black_scout',
    bracket: 'pro',
    tierMin: 3,
    tierMax: 5,
    cadences: ['normal', 'focus'],
    rarity: 'rare',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 52, neg: 28, jack: 20 }, { jackBonus: ctx.metaLevels.scout * 3, negReduce: ctx.metaLevels.scout * 2 });
      return {
        id: `pm_gb_pro_scout_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.pro_black_scout.title'),
        subtitle: t('pme.g.pro_black_scout.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'rare',
        artHint: 'reward_scout_intel',
        gamble: {
          eventId: 'pro_black_scout',
          bracket: 'pro',
          tierMin: 3,
          tierMax: 5,
          modifierHint: t('pme.g.pro_black_scout.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.pro_black_scout.pos_lbl'), summary: t('pme.g.pro_black_scout.pos_sum'), effect: { scoutIntelDelta: 40, metaDelta: 2 } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.pro_black_scout.neg_lbl'), summary: t('pme.g.pro_black_scout.neg_sum'), effect: { scoutIntelDelta: -20, prepActionsDelta: -1 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.pro_black_scout.jack_lbl'), summary: t('pme.g.pro_black_scout.jack_sum'), effect: { scoutIntelDelta: 70, prepActionsDelta: 2, metaDelta: 3 } },
        },
      };
    },
  },
  {
    id: 'pro_media_mindgame',
    bracket: 'pro',
    tierMin: 3,
    tierMax: 5,
    cadences: ['normal', 'focus', 'crisis'],
    rarity: 'rare',
    build: (ctx) => {
      const { captain } = pickKeyPlayers(ctx.club);
      const capHigh = captain.morale === 'high';
      const p = computeAdjustedProbs({ pos: 55, neg: 25, jack: 20 }, { jackBonus: capHigh ? 6 : 0, negReduce: capHigh ? 8 : 0 });
      return {
        id: `pm_gb_pro_media_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.pro_media_mindgame.title', { name: captain.name }),
        subtitle: t('pme.g.pro_media_mindgame.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'rare',
        gamble: {
          eventId: 'pro_media_mindgame',
          bracket: 'pro',
          tierMin: 3,
          tierMax: 5,
          modifierHint: t('pme.g.pro_media_mindgame.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.pro_media_mindgame.pos_lbl'), summary: t('pme.g.pro_media_mindgame.pos_sum'), effect: { pairChemistryDelta: 8 } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.pro_media_mindgame.neg_lbl'), summary: t('pme.g.pro_media_mindgame.neg_sum', { name: captain.name }), effect: { targetPlayerId: captain.id, moraleShift: 'low' } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.pro_media_mindgame.jack_lbl'), summary: t('pme.g.pro_media_mindgame.jack_sum'), effect: { teamFamiliarityDelta: 12, prepActionsDelta: 1, metaDelta: 3 } },
        },
      };
    },
  },
  {
    id: 'pro_schedule_sprint',
    bracket: 'pro',
    tierMin: 3,
    tierMax: 5,
    cadences: ['focus', 'crisis'],
    rarity: 'epic',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 50, neg: 30, jack: 20 }, { jackBonus: ctx.metaLevels.training_ground * 2, negReduce: ctx.metaLevels.medical * 2 });
      return {
        id: `pm_gb_pro_sprint_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.pro_schedule_sprint.title'),
        subtitle: t('pme.g.pro_schedule_sprint.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'epic',
        gamble: {
          eventId: 'pro_schedule_sprint',
          bracket: 'pro',
          tierMin: 3,
          tierMax: 5,
          modifierHint: t('pme.g.pro_schedule_sprint.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.pro_schedule_sprint.pos_lbl'), summary: t('pme.g.pro_schedule_sprint.pos_sum'), effect: { teamFamiliarityDelta: 8, nextMatchBuff: { passingBonus: 2, note: t('pme.g.pro_schedule_sprint.pos_note') } } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.pro_schedule_sprint.neg_lbl'), summary: t('pme.g.pro_schedule_sprint.neg_sum'), effect: { fitnessDelta: -14 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.pro_schedule_sprint.jack_lbl'), summary: t('pme.g.pro_schedule_sprint.jack_sum'), effect: { teamFamiliarityDelta: 15, nextMatchBuff: { passingBonus: 3, composureBonus: 3, defendingBonus: 3, note: t('pme.g.pro_schedule_sprint.jack_note') } } },
        },
      };
    },
  },
  {
    id: 'pro_rain_camp',
    bracket: 'pro',
    tierMin: 3,
    tierMax: 5,
    cadences: ['normal', 'crisis'],
    rarity: 'common',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 55, neg: 25, jack: 20 }, { jackBonus: ctx.metaLevels.training_ground * 2, negReduce: ctx.metaLevels.medical * 2 });
      return {
        id: `pm_gb_pro_rain_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.pro_rain_camp.title'),
        subtitle: t('pme.g.pro_rain_camp.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'common',
        gamble: {
          eventId: 'pro_rain_camp',
          bracket: 'pro',
          tierMin: 3,
          tierMax: 5,
          modifierHint: t('pme.g.pro_rain_camp.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.pro_rain_camp.pos_lbl'), summary: t('pme.g.pro_rain_camp.pos_sum'), effect: { nextMatchBuff: { passingBonus: 3, defendingBonus: 3, note: t('pme.g.pro_rain_camp.pos_note') } } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.pro_rain_camp.neg_lbl'), summary: t('pme.g.pro_rain_camp.neg_sum'), effect: { fitnessDelta: -12 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.pro_rain_camp.jack_lbl'), summary: t('pme.g.pro_rain_camp.jack_sum'), effect: { tempAttrBuff: { attr: 'defending', delta: 3, rounds: 3, scope: 'def' }, fitnessDelta: 10 } },
        },
      };
    },
  },
  {
    id: 'pro_spy_drone',
    bracket: 'pro',
    tierMin: 3,
    tierMax: 5,
    cadences: ['normal', 'focus'],
    rarity: 'rare',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 52, neg: 26, jack: 22 }, { jackBonus: ctx.metaLevels.scout * 2, negReduce: ctx.metaLevels.finance * 2 });
      return {
        id: `pm_gb_pro_spy_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.pro_spy_drone.title'),
        subtitle: t('pme.g.pro_spy_drone.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'rare',
        artHint: 'reward_scout_intel',
        gamble: {
          eventId: 'pro_spy_drone',
          bracket: 'pro',
          tierMin: 3,
          tierMax: 5,
          modifierHint: t('pme.g.pro_spy_drone.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.pro_spy_drone.pos_lbl'), summary: t('pme.g.pro_spy_drone.pos_sum'), effect: { scoutIntelDelta: 30 } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.pro_spy_drone.neg_lbl'), summary: t('pme.g.pro_spy_drone.neg_sum'), effect: { prepActionsDelta: -1, moraleShift: 'low' } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.pro_spy_drone.jack_lbl'), summary: t('pme.g.pro_spy_drone.jack_sum'), effect: { scoutIntelDelta: 55, nextMatchBuff: { composureBonus: 5, paceBonus: 3, note: t('pme.g.pro_spy_drone.jack_note') } } },
        },
      };
    },
  },
  {
    id: 'pro_agent_recommendation',
    bracket: 'pro',
    tierMin: 3,
    tierMax: 5,
    cadences: ['focus', 'crisis'],
    rarity: 'epic',
    build: (ctx) => {
      const { topScorer } = pickKeyPlayers(ctx.club);
      const p = computeAdjustedProbs({ pos: 50, neg: 28, jack: 22 }, { jackBonus: ctx.metaLevels.scout * 2, negReduce: ctx.metaLevels.training_ground * 2 });
      const traitName = tTrait(TRAIT_ID.FOX_IN_BOX);
      return {
        id: `pm_gb_pro_agent_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.pro_agent_recommendation.title'),
        subtitle: t('pme.g.pro_agent_recommendation.sub', { pos: p.pos, neg: p.neg, jack: p.jack, trait: traitName }),
        rarity: 'epic',
        gamble: {
          eventId: 'pro_agent_recommendation',
          bracket: 'pro',
          tierMin: 3,
          tierMax: 5,
          modifierHint: t('pme.g.pro_agent_recommendation.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.pro_agent_recommendation.pos_lbl'), summary: t('pme.g.pro_agent_recommendation.pos_sum', { name: topScorer.name, trait: traitName }), effect: { targetPlayerId: topScorer.id, tempTrait: { trait: TRAIT_ID.FOX_IN_BOX, tier: 'silver', rounds: 3 } } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.pro_agent_recommendation.neg_lbl'), summary: t('pme.g.pro_agent_recommendation.neg_sum'), effect: { moraleShift: 'low' } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.pro_agent_recommendation.jack_lbl'), summary: t('pme.g.pro_agent_recommendation.jack_sum', { name: topScorer.name, trait: traitName }), effect: { targetPlayerId: topScorer.id, tempTrait: { trait: TRAIT_ID.FOX_IN_BOX, tier: 'gold', rounds: 3 }, attrDelta: { attr: 'shooting', delta: 2, scope: 'att' } } },
        },
      };
    },
  },
  {
    id: 'pro_tv_rights_bonus',
    bracket: 'pro',
    tierMin: 3,
    tierMax: 5,
    cadences: ['normal', 'focus'],
    rarity: 'rare',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 54, neg: 24, jack: 22 }, { jackBonus: ctx.metaLevels.finance * 3, negReduce: ctx.metaLevels.finance * 2 });
      const amt30 = formatAmount(30);
      const amt55 = formatAmount(55);
      return {
        id: `pm_gb_pro_tv_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.pro_tv_rights_bonus.title'),
        subtitle: t('pme.g.pro_tv_rights_bonus.sub', { pos: p.pos, neg: p.neg, jack: p.jack, amt30, amt55 }),
        rarity: 'rare',
        artHint: 'reward_funds_sponsor',
        gamble: {
          eventId: 'pro_tv_rights_bonus',
          bracket: 'pro',
          tierMin: 3,
          tierMax: 5,
          modifierHint: t('pme.g.pro_tv_rights_bonus.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.pro_tv_rights_bonus.pos_lbl'), summary: t('pme.g.pro_tv_rights_bonus.pos_sum', { amt30 }), effect: { fundsDelta: 30 } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.pro_tv_rights_bonus.neg_lbl'), summary: t('pme.g.pro_tv_rights_bonus.neg_sum'), effect: { prepActionsDelta: -1 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.pro_tv_rights_bonus.jack_lbl'), summary: t('pme.g.pro_tv_rights_bonus.jack_sum', { amt55 }), effect: { fundsDelta: 55, metaDelta: 2 } },
        },
      };
    },
  },
  {
    id: 'pro_cryo_chamber',
    bracket: 'pro',
    tierMin: 3,
    tierMax: 5,
    cadences: ['normal', 'crisis'],
    rarity: 'common',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 58, neg: 22, jack: 20 }, { jackBonus: ctx.metaLevels.medical * 3, negReduce: ctx.metaLevels.medical * 2 });
      return {
        id: `pm_gb_pro_cryo_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.pro_cryo_chamber.title'),
        subtitle: t('pme.g.pro_cryo_chamber.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'common',
        artHint: 'reward_medical_recovery',
        gamble: {
          eventId: 'pro_cryo_chamber',
          bracket: 'pro',
          tierMin: 3,
          tierMax: 5,
          modifierHint: t('pme.g.pro_cryo_chamber.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.pro_cryo_chamber.pos_lbl'), summary: t('pme.g.pro_cryo_chamber.pos_sum'), effect: { fitnessDelta: 20 } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.pro_cryo_chamber.neg_lbl'), summary: t('pme.g.pro_cryo_chamber.neg_sum'), effect: { nextMatchBuff: { paceBonus: -2, note: t('pme.g.pro_cryo_chamber.neg_note') } } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.pro_cryo_chamber.jack_lbl'), summary: t('pme.g.pro_cryo_chamber.jack_sum'), effect: { fitnessDelta: 100, tempAttrBuff: { attr: 'pace', delta: 2, rounds: 3, scope: 'all' } } },
        },
      };
    },
  },
  {
    id: 'pro_setpiece_coach',
    bracket: 'pro',
    tierMin: 3,
    tierMax: 5,
    cadences: ['normal', 'focus'],
    rarity: 'rare',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 54, neg: 24, jack: 22 }, { jackBonus: ctx.metaLevels.training_ground * 2, negReduce: ctx.metaLevels.training_ground * 2 });
      return {
        id: `pm_gb_pro_sp_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.pro_setpiece_coach.title'),
        subtitle: t('pme.g.pro_setpiece_coach.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'rare',
        gamble: {
          eventId: 'pro_setpiece_coach',
          bracket: 'pro',
          tierMin: 3,
          tierMax: 5,
          modifierHint: t('pme.g.pro_setpiece_coach.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.pro_setpiece_coach.pos_lbl'), summary: t('pme.g.pro_setpiece_coach.pos_sum'), effect: { nextMatchBuff: { shootingBonus: 3, passingBonus: 3, note: t('pme.g.pro_setpiece_coach.pos_note') } } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.pro_setpiece_coach.neg_lbl'), summary: t('pme.g.pro_setpiece_coach.neg_sum'), effect: { pairChemistryDelta: -5 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.pro_setpiece_coach.jack_lbl'), summary: t('pme.g.pro_setpiece_coach.jack_sum'), effect: { tempAttrBuff: { attr: 'shooting', delta: 2, rounds: 3, scope: 'all' }, metaDelta: 3 } },
        },
      };
    },
  },

  // ==================== 3. 豪门与顶级联赛专属 (Tier 2 ~ 1, 7 条) ====================
  {
    id: 'el_star_ego_clash',
    bracket: 'elite',
    tierMin: 1,
    tierMax: 2,
    cadences: ['normal', 'focus', 'crisis'],
    rarity: 'epic',
    build: (ctx) => {
      const { topScorer } = pickKeyPlayers(ctx.club);
      const p = computeAdjustedProbs({ pos: 50, neg: 30, jack: 20 }, { jackBonus: ctx.won ? 6 : 0, negReduce: ctx.metaLevels.training_ground * 2 });
      return {
        id: `pm_gb_el_ego_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.el_star_ego_clash.title', { name: topScorer.name }),
        subtitle: t('pme.g.el_star_ego_clash.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'epic',
        gamble: {
          eventId: 'el_star_ego_clash',
          bracket: 'elite',
          tierMin: 1,
          tierMax: 2,
          modifierHint: t('pme.g.el_star_ego_clash.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.el_star_ego_clash.pos_lbl'), summary: t('pme.g.el_star_ego_clash.pos_sum', { name: topScorer.name, trait: tTrait(TRAIT_ID.KILLER_PASS) }), effect: { targetPlayerId: topScorer.id, moraleShift: 'high', tempTrait: { trait: TRAIT_ID.KILLER_PASS, tier: 'gold', rounds: 3 } } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.el_star_ego_clash.neg_lbl'), summary: t('pme.g.el_star_ego_clash.neg_sum'), effect: { fitnessDelta: -10, pairChemistryDelta: -4 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.el_star_ego_clash.jack_lbl'), summary: t('pme.g.el_star_ego_clash.jack_sum', { name: topScorer.name, trait: tTrait(TRAIT_ID.FOX_IN_BOX) }), effect: { targetPlayerId: topScorer.id, moraleShift: 'high', tempTrait: { trait: TRAIT_ID.FOX_IN_BOX, tier: 'gold', rounds: 5 }, nextMatchBuff: { shootingBonus: 4, paceBonus: 4, note: t('pme.g.el_star_ego_clash.jack_note') } } },
        },
      };
    },
  },
  {
    id: 'el_bio_overclock',
    bracket: 'elite',
    tierMin: 1,
    tierMax: 2,
    cadences: ['focus', 'crisis'],
    rarity: 'epic',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 52, neg: 28, jack: 20 }, { jackBonus: ctx.metaLevels.medical * 3, negReduce: ctx.metaLevels.medical * 2 });
      return {
        id: `pm_gb_el_bio_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.el_bio_overclock.title'),
        subtitle: t('pme.g.el_bio_overclock.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'epic',
        artHint: 'reward_medical_recovery',
        gamble: {
          eventId: 'el_bio_overclock',
          bracket: 'elite',
          tierMin: 1,
          tierMax: 2,
          modifierHint: t('pme.g.el_bio_overclock.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.el_bio_overclock.pos_lbl'), summary: t('pme.g.el_bio_overclock.pos_sum'), effect: { fitnessDelta: 25, nextMatchBuff: { paceBonus: 2, note: t('pme.g.el_bio_overclock.pos_note') } } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.el_bio_overclock.neg_lbl'), summary: t('pme.g.el_bio_overclock.neg_sum'), effect: { injureStarterRounds: 1 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.el_bio_overclock.jack_lbl'), summary: t('pme.g.el_bio_overclock.jack_sum'), effect: { fitnessDelta: 100, nextMatchBuff: { shootingBonus: 3, passingBonus: 3, paceBonus: 3, defendingBonus: 3, note: t('pme.g.el_bio_overclock.jack_note') } } },
        },
      };
    },
  },
  {
    id: 'el_champions_dinner',
    bracket: 'elite',
    tierMin: 1,
    tierMax: 2,
    cadences: ['normal', 'focus'],
    rarity: 'rare',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 54, neg: 24, jack: 22 }, { jackBonus: ctx.metaLevels.training_ground * 2, negReduce: ctx.metaLevels.training_ground * 2 });
      return {
        id: `pm_gb_el_din_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.el_champions_dinner.title'),
        subtitle: t('pme.g.el_champions_dinner.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'rare',
        gamble: {
          eventId: 'el_champions_dinner',
          bracket: 'elite',
          tierMin: 1,
          tierMax: 2,
          modifierHint: t('pme.g.el_champions_dinner.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.el_champions_dinner.pos_lbl'), summary: t('pme.g.el_champions_dinner.pos_sum'), effect: { pairChemistryDelta: 10, moraleShift: 'high' } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.el_champions_dinner.neg_lbl'), summary: t('pme.g.el_champions_dinner.neg_sum'), effect: { pairChemistryDelta: -8 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.el_champions_dinner.jack_lbl'), summary: t('pme.g.el_champions_dinner.jack_sum'), effect: { pairChemistryDelta: 18, teamFamiliarityDelta: 8, metaDelta: 4 } },
        },
      };
    },
  },
  {
    id: 'el_var_pressure',
    bracket: 'elite',
    tierMin: 1,
    tierMax: 2,
    cadences: ['focus', 'crisis'],
    rarity: 'epic',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 50, neg: 26, jack: 24 }, { jackBonus: ctx.metaLevels.training_ground * 2, negReduce: ctx.metaLevels.finance * 2 });
      return {
        id: `pm_gb_el_var_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.el_var_pressure.title'),
        subtitle: t('pme.g.el_var_pressure.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'epic',
        gamble: {
          eventId: 'el_var_pressure',
          bracket: 'elite',
          tierMin: 1,
          tierMax: 2,
          modifierHint: t('pme.g.el_var_pressure.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.el_var_pressure.pos_lbl'), summary: t('pme.g.el_var_pressure.pos_sum'), effect: { nextMatchBuff: { composureBonus: 4, passingBonus: 3, note: t('pme.g.el_var_pressure.pos_note') } } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.el_var_pressure.neg_lbl'), summary: t('pme.g.el_var_pressure.neg_sum'), effect: { moraleShift: 'low', nextMatchBuff: { passingBonus: -2, note: t('pme.g.el_var_pressure.neg_note') } } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.el_var_pressure.jack_lbl'), summary: t('pme.g.el_var_pressure.jack_sum'), effect: { metaDelta: 4, nextMatchBuff: { shootingBonus: 5, composureBonus: 5, note: t('pme.g.el_var_pressure.jack_note') } } },
        },
      };
    },
  },
  {
    id: 'el_tactical_revolution',
    bracket: 'elite',
    tierMin: 1,
    tierMax: 2,
    cadences: ['normal', 'focus'],
    rarity: 'epic',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 50, neg: 28, jack: 22 }, { jackBonus: ctx.metaLevels.analytics * 2, negReduce: ctx.metaLevels.training_ground * 2 });
      return {
        id: `pm_gb_el_rev_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.el_tactical_revolution.title'),
        subtitle: t('pme.g.el_tactical_revolution.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'epic',
        gamble: {
          eventId: 'el_tactical_revolution',
          bracket: 'elite',
          tierMin: 1,
          tierMax: 2,
          modifierHint: t('pme.g.el_tactical_revolution.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.el_tactical_revolution.pos_lbl'), summary: t('pme.g.el_tactical_revolution.pos_sum'), effect: { teamFamiliarityDelta: 8, scoutIntelDelta: 30 } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.el_tactical_revolution.neg_lbl'), summary: t('pme.g.el_tactical_revolution.neg_sum'), effect: { teamFamiliarityDelta: -6 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.el_tactical_revolution.jack_lbl'), summary: t('pme.g.el_tactical_revolution.jack_sum'), effect: { attrDelta: { attr: 'passing', delta: 2, scope: 'u23' }, metaDelta: 5 } },
        },
      };
    },
  },
  {
    id: 'el_global_tour_deal',
    bracket: 'elite',
    tierMin: 1,
    tierMax: 2,
    cadences: ['normal', 'focus'],
    rarity: 'rare',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 54, neg: 26, jack: 20 }, { jackBonus: ctx.metaLevels.finance * 3, negReduce: ctx.metaLevels.medical * 2 });
      const amt40 = formatAmount(40);
      const amt65 = formatAmount(65);
      return {
        id: `pm_gb_el_tour_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.el_global_tour_deal.title'),
        subtitle: t('pme.g.el_global_tour_deal.sub', { pos: p.pos, neg: p.neg, jack: p.jack, amt40, amt65 }),
        rarity: 'rare',
        artHint: 'reward_funds_sponsor',
        gamble: {
          eventId: 'el_global_tour_deal',
          bracket: 'elite',
          tierMin: 1,
          tierMax: 2,
          modifierHint: t('pme.g.el_global_tour_deal.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.el_global_tour_deal.pos_lbl'), summary: t('pme.g.el_global_tour_deal.pos_sum', { amt40 }), effect: { fundsDelta: 40 } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.el_global_tour_deal.neg_lbl'), summary: t('pme.g.el_global_tour_deal.neg_sum'), effect: { fitnessDelta: -15 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.el_global_tour_deal.jack_lbl'), summary: t('pme.g.el_global_tour_deal.jack_sum', { amt65 }), effect: { fundsDelta: 65, metaDelta: 3 } },
        },
      };
    },
  },
  {
    id: 'el_super_scout_leak',
    bracket: 'elite',
    tierMin: 1,
    tierMax: 2,
    cadences: ['focus', 'crisis'],
    rarity: 'epic',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 52, neg: 26, jack: 22 }, { jackBonus: ctx.metaLevels.scout * 3, negReduce: ctx.metaLevels.analytics * 2 });
      return {
        id: `pm_gb_el_leak_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.el_super_scout_leak.title'),
        subtitle: t('pme.g.el_super_scout_leak.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'epic',
        artHint: 'reward_scout_intel',
        gamble: {
          eventId: 'el_super_scout_leak',
          bracket: 'elite',
          tierMin: 1,
          tierMax: 2,
          modifierHint: t('pme.g.el_super_scout_leak.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.el_super_scout_leak.pos_lbl'), summary: t('pme.g.el_super_scout_leak.pos_sum'), effect: { scoutIntelDelta: 50, prepActionsDelta: 1 } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.el_super_scout_leak.neg_lbl'), summary: t('pme.g.el_super_scout_leak.neg_sum'), effect: { prepActionsDelta: -1 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.el_super_scout_leak.jack_lbl'), summary: t('pme.g.el_super_scout_leak.jack_sum'), effect: { scoutIntelDelta: 85, nextMatchBuff: { passingBonus: 3, shootingBonus: 3, defendingBonus: 3, note: t('pme.g.el_super_scout_leak.jack_note') } } },
        },
      };
    },
  },

  // ==================== 4. 全等级通用参数化博弈 (Tier 7 ~ 1, 7 条) ====================
  {
    id: 'all_veteran_gamble',
    bracket: 'all',
    tierMin: 1,
    tierMax: 7,
    cadences: ['normal', 'focus', 'crisis'],
    rarity: 'rare',
    build: (ctx) => {
      const { veteran } = pickKeyPlayers(ctx.club);
      const p = computeAdjustedProbs({ pos: 56, neg: 24, jack: 20 }, { jackBonus: ctx.won ? 4 : 0, negReduce: ctx.metaLevels.medical * 2 });
      const traitName = tTrait(TRAIT_ID.METRONOME);
      return {
        id: `pm_gb_all_vet_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.all_veteran_gamble.title', { name: veteran.name }),
        subtitle: t('pme.g.all_veteran_gamble.sub', { pos: p.pos, neg: p.neg, jack: p.jack, trait: traitName }),
        rarity: 'rare',
        gamble: {
          eventId: 'all_veteran_gamble',
          bracket: 'all',
          tierMin: 1,
          tierMax: 7,
          modifierHint: t('pme.g.all_veteran_gamble.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.all_veteran_gamble.pos_lbl'), summary: t('pme.g.all_veteran_gamble.pos_sum', { name: veteran.name }), effect: { nextMatchBuff: { composureBonus: 3, passingBonus: 2, note: t('pme.g.all_veteran_gamble.pos_note') } } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.all_veteran_gamble.neg_lbl'), summary: t('pme.g.all_veteran_gamble.neg_sum', { name: veteran.name }), effect: { targetPlayerId: veteran.id, fitnessDelta: -18 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.all_veteran_gamble.jack_lbl'), summary: t('pme.g.all_veteran_gamble.jack_sum', { name: veteran.name, trait: traitName }), effect: { targetPlayerId: veteran.id, tempTrait: { trait: TRAIT_ID.METRONOME, tier: 'gold', rounds: 4 }, pairChemistryDelta: 8 } },
        },
      };
    },
  },
  {
    id: 'all_tactical_alchemy',
    bracket: 'all',
    tierMin: 1,
    tierMax: 7,
    cadences: ['normal', 'focus'],
    rarity: 'rare',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 54, neg: 26, jack: 20 }, { jackBonus: ctx.metaLevels.training_ground * 2, negReduce: ctx.metaLevels.finance * 2 });
      return {
        id: `pm_gb_all_alch_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.all_tactical_alchemy.title'),
        subtitle: t('pme.g.all_tactical_alchemy.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'rare',
        gamble: {
          eventId: 'all_tactical_alchemy',
          bracket: 'all',
          tierMin: 1,
          tierMax: 7,
          modifierHint: t('pme.g.all_tactical_alchemy.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.all_tactical_alchemy.pos_lbl'), summary: t('pme.g.all_tactical_alchemy.pos_sum'), effect: { metaDelta: 2, teamFamiliarityDelta: 8 } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.all_tactical_alchemy.neg_lbl'), summary: t('pme.g.all_tactical_alchemy.neg_sum'), effect: { prepActionsDelta: -1 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.all_tactical_alchemy.jack_lbl'), summary: t('pme.g.all_tactical_alchemy.jack_sum'), effect: { metaDelta: 5, prepActionsDelta: 1 } },
        },
      };
    },
  },
  {
    id: 'all_youth_spark',
    bracket: 'all',
    tierMin: 1,
    tierMax: 7,
    cadences: ['normal', 'focus'],
    rarity: 'common',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 58, neg: 22, jack: 20 }, { jackBonus: ctx.metaLevels.academy * 2, negReduce: ctx.metaLevels.medical * 2 });
      return {
        id: `pm_gb_all_u23_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.all_youth_spark.title'),
        subtitle: t('pme.g.all_youth_spark.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'common',
        gamble: {
          eventId: 'all_youth_spark',
          bracket: 'all',
          tierMin: 1,
          tierMax: 7,
          modifierHint: t('pme.g.all_youth_spark.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.all_youth_spark.pos_lbl'), summary: t('pme.g.all_youth_spark.pos_sum'), effect: { attrDelta: { attr: 'pace', delta: 1, scope: 'u23' }, fitnessDelta: 8 } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.all_youth_spark.neg_lbl'), summary: t('pme.g.all_youth_spark.neg_sum'), effect: { fitnessDelta: -8 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.all_youth_spark.jack_lbl'), summary: t('pme.g.all_youth_spark.jack_sum'), effect: { attrDelta: { attr: 'pace', delta: 2, scope: 'u23' }, metaDelta: 3 } },
        },
      };
    },
  },
  {
    id: 'all_emergency_physio',
    bracket: 'all',
    tierMin: 1,
    tierMax: 7,
    cadences: ['normal', 'crisis'],
    rarity: 'common',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 60, neg: 20, jack: 20 }, { jackBonus: ctx.metaLevels.medical * 2, negReduce: ctx.metaLevels.medical * 2 });
      return {
        id: `pm_gb_all_phys_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.all_emergency_physio.title'),
        subtitle: t('pme.g.all_emergency_physio.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'common',
        artHint: 'reward_medical_recovery',
        gamble: {
          eventId: 'all_emergency_physio',
          bracket: 'all',
          tierMin: 1,
          tierMax: 7,
          modifierHint: t('pme.g.all_emergency_physio.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.all_emergency_physio.pos_lbl'), summary: t('pme.g.all_emergency_physio.pos_sum'), effect: { fitnessDelta: 16 } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.all_emergency_physio.neg_lbl'), summary: t('pme.g.all_emergency_physio.neg_sum'), effect: { injureStarterRounds: 1 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.all_emergency_physio.jack_lbl'), summary: t('pme.g.all_emergency_physio.jack_sum'), effect: { fitnessDelta: 30, moraleShift: 'high', prepActionsDelta: 1 } },
        },
      };
    },
  },
  {
    id: 'all_locker_bet',
    bracket: 'all',
    tierMin: 1,
    tierMax: 7,
    cadences: ['normal', 'focus', 'crisis'],
    rarity: 'rare',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 52, neg: 26, jack: 22 }, { jackBonus: ctx.metaLevels.finance * 2, negReduce: ctx.metaLevels.training_ground * 2 });
      const amt20 = formatAmount(20);
      const amt40 = formatAmount(40);
      return {
        id: `pm_gb_all_bet_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.all_locker_bet.title'),
        subtitle: t('pme.g.all_locker_bet.sub', { pos: p.pos, neg: p.neg, jack: p.jack, amt20, amt40 }),
        rarity: 'rare',
        artHint: 'reward_funds_sponsor',
        gamble: {
          eventId: 'all_locker_bet',
          bracket: 'all',
          tierMin: 1,
          tierMax: 7,
          modifierHint: t('pme.g.all_locker_bet.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.all_locker_bet.pos_lbl'), summary: t('pme.g.all_locker_bet.pos_sum', { amt20 }), effect: { metaDelta: 2, fundsDelta: 20 } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.all_locker_bet.neg_lbl'), summary: t('pme.g.all_locker_bet.neg_sum'), effect: { moraleShift: 'low' } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.all_locker_bet.jack_lbl'), summary: t('pme.g.all_locker_bet.jack_sum', { amt40 }), effect: { metaDelta: 4, fundsDelta: 40 } },
        },
      };
    },
  },
  {
    id: 'all_fan_tifo_fund',
    bracket: 'all',
    tierMin: 1,
    tierMax: 7,
    cadences: ['normal', 'focus'],
    rarity: 'common',
    build: (ctx) => {
      const p = computeAdjustedProbs({ pos: 58, neg: 22, jack: 20 }, { jackBonus: ctx.metaLevels.stadium * 2, negReduce: ctx.metaLevels.finance * 2 });
      const amt12 = formatAmount(12);
      const amt35 = formatAmount(35);
      return {
        id: `pm_gb_all_tifo_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.all_fan_tifo_fund.title'),
        subtitle: t('pme.g.all_fan_tifo_fund.sub', { pos: p.pos, neg: p.neg, jack: p.jack, amt12, amt35 }),
        rarity: 'common',
        gamble: {
          eventId: 'all_fan_tifo_fund',
          bracket: 'all',
          tierMin: 1,
          tierMax: 7,
          modifierHint: t('pme.g.all_fan_tifo_fund.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.all_fan_tifo_fund.pos_lbl'), summary: t('pme.g.all_fan_tifo_fund.pos_sum'), effect: { moraleShift: 'high', nextMatchBuff: { composureBonus: 2, note: t('pme.g.all_fan_tifo_fund.pos_note') } } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.all_fan_tifo_fund.neg_lbl'), summary: t('pme.g.all_fan_tifo_fund.neg_sum', { amt12 }), effect: { fundsDelta: -12 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.all_fan_tifo_fund.jack_lbl'), summary: t('pme.g.all_fan_tifo_fund.jack_sum', { amt35 }), effect: { fundsDelta: 35, nextMatchBuff: { composureBonus: 4, note: t('pme.g.all_fan_tifo_fund.jack_note') } } },
        },
      };
    },
  },
  {
    id: 'all_penalty_shootout_bet',
    bracket: 'all',
    tierMin: 1,
    tierMax: 7,
    cadences: ['normal', 'focus', 'crisis'],
    rarity: 'rare',
    build: (ctx) => {
      const { topScorer } = pickKeyPlayers(ctx.club);
      const p = computeAdjustedProbs({ pos: 54, neg: 24, jack: 22 }, { jackBonus: ctx.won ? 5 : 0, negReduce: ctx.metaLevels.training_ground * 2 });
      return {
        id: `pm_gb_all_pen_${ctx.round}`,
        category: 'gamble',
        pillar: 'risk',
        title: t('pme.g.all_penalty_shootout_bet.title', { name: topScorer.name }),
        subtitle: t('pme.g.all_penalty_shootout_bet.sub', { pos: p.pos, neg: p.neg, jack: p.jack }),
        rarity: 'rare',
        gamble: {
          eventId: 'all_penalty_shootout_bet',
          bracket: 'all',
          tierMin: 1,
          tierMax: 7,
          modifierHint: t('pme.g.all_penalty_shootout_bet.hint'),
          positive: { tier: 'positive', prob: p.pos, label: t('pme.g.all_penalty_shootout_bet.pos_lbl'), summary: t('pme.g.all_penalty_shootout_bet.pos_sum'), effect: { tempAttrBuff: { attr: 'shooting', delta: 2, rounds: 3, scope: 'att' } } },
          negative: { tier: 'negative', prob: p.neg, label: t('pme.g.all_penalty_shootout_bet.neg_lbl'), summary: t('pme.g.all_penalty_shootout_bet.neg_sum', { name: topScorer.name }), effect: { targetPlayerId: topScorer.id, fitnessDelta: -12 } },
          jackpot: { tier: 'jackpot', prob: p.jack, label: t('pme.g.all_penalty_shootout_bet.jack_lbl'), summary: t('pme.g.all_penalty_shootout_bet.jack_sum', { name: topScorer.name }), effect: { targetPlayerId: topScorer.id, tempAttrBuff: { attr: 'shooting', delta: 4, rounds: 3, scope: 'target' }, metaDelta: 3 } },
        },
      };
    },
  },
];

/**
 * 按当前联赛 Tier、稀有度与防重复记录抽取三态概率博弈选项
 */
export function rollTieredGambleOptions(
  ctx: GambleGenContext,
  count = 1,
  targetRarity?: 'common' | 'rare' | 'epic'
): PostMatchRewardOption[] {
  const cadence = getRoundCadence(ctx.round, ctx.winlessStreak);
  const recentSet = new Set(ctx.recentEventIds);

  const eligible = TIER_GAMBLE_TEMPLATES.filter(
    tpl => ctx.tier >= tpl.tierMin && ctx.tier <= tpl.tierMax
  );

  const weighted = eligible.map(tpl => {
    let w = tpl.bracket !== 'all' ? 2.2 : 1.0;
    if (tpl.cadences.includes(cadence)) w += 0.9;
    if (targetRarity) {
      if (tpl.rarity === targetRarity) w *= 2.8;
      else if (targetRarity === 'common' && tpl.rarity === 'epic') w *= 0.15;
    }
    if (recentSet.has(tpl.id)) w *= 0.15;
    return { tpl, score: w * (0.6 + Math.random() * 0.8) };
  });

  weighted.sort((a, b) => b.score - a.score);
  return weighted.slice(0, count).map(w => {
    const opt = w.tpl.build(ctx);
    if (targetRarity) opt.rarity = targetRarity;
    return opt;
  });
}

// ==================== 动态确定性契约工厂（10 代价 × 12 收益 × 3 档风味） ====================

interface ContractCostTpl {
  id: string;
  tier: 1 | 2 | 3; // 1=Common, 2=Rare, 3=Epic
  label: string;
  cost: DynamicContractSpec['cost'];
}

interface ContractRewardTpl {
  id: string;
  tier: 1 | 2 | 3;
  label: string;
  reward: DynamicContractSpec['reward'];
}

const CONTRACT_COSTS: ContractCostTpl[] = [
  { id: 'c_fit_8', tier: 1, get label() { return t('pme.cost.c_fit_8'); }, cost: { fitnessDelta: -5 } },
  { id: 'c_fund_15', tier: 1, get label() { return t('pme.cost.c_fund_15', { amt: formatAmount(15) }); }, cost: { fundsDelta: 15 } },
  { id: 'c_prep_1', tier: 1, get label() { return t('pme.cost.c_prep_1'); }, cost: { prepActionsDelta: -1 } },
  { id: 'c_fit_14', tier: 2, get label() { return t('pme.cost.c_fit_14'); }, cost: { fitnessDelta: -9 } },
  { id: 'c_fund_25', tier: 2, get label() { return t('pme.cost.c_fund_25', { amt: formatAmount(25) }); }, cost: { fundsDelta: 25 } },
  { id: 'c_vet_stam', tier: 2, get label() { return t('pme.cost.c_vet_stam'); }, cost: { vetStaminaPenalty: 10 } },
  { id: 'c_lock_74', tier: 2, get label() { return t('pme.cost.c_lock_74'); }, cost: { lockFitness: 80 } },
  { id: 'c_fit_18', tier: 3, get label() { return t('pme.cost.c_fit_18'); }, cost: { fitnessDelta: -12 } },
  { id: 'c_fund_35', tier: 3, get label() { return t('pme.cost.c_fund_35', { amt: formatAmount(35) }); }, cost: { fundsDelta: 35 } },
  { id: 'c_att_pen', tier: 3, get label() { return t('pme.cost.c_att_pen'); }, cost: { attShootPenalty: 1 } },
];

const CONTRACT_REWARDS: ContractRewardTpl[] = [
  { id: 'r_meta_2', tier: 1, get label() { return t('pme.rew.r_meta_2'); }, reward: { metaDelta: 3, teamFamiliarityDelta: 8 } },
  { id: 'r_intel_35', tier: 1, get label() { return t('pme.rew.r_intel_35'); }, reward: { scoutIntelDelta: 45, prepActionsDelta: 1 } },
  { id: 'r_fund_28', tier: 1, get label() { return t('pme.rew.r_fund_28', { amt: formatAmount(38) }); }, reward: { fundsDelta: 38 } },
  { id: 'r_chem_12', tier: 1, get label() { return t('pme.rew.r_chem_12'); }, reward: { pairChemistryDelta: 18, teamFamiliarityDelta: 8 } },
  { id: 'r_att_3', tier: 2, get label() { return t('pme.rew.r_att_3'); }, reward: { attBoost: { shooting: 5, pace: 5, rounds: 4 } } },
  { id: 'r_def_3', tier: 2, get label() { return t('pme.rew.r_def_3'); }, reward: { defBoost: { defending: 5, goalkeeping: 5, rounds: 4 } } },
  { id: 'r_meta_3_prep', tier: 2, get label() { return t('pme.rew.r_meta_3_prep'); }, reward: { metaDelta: 5, prepActionsDelta: 2 } },
  { id: 'r_clear_stam', tier: 2, get label() { return t('pme.rew.r_clear_stam'); }, reward: { clearStrain: true, staminaCapDelta: 3, metaDelta: 2 } },
  { id: 'r_u23_2', tier: 3, get label() { return t('pme.rew.r_u23_2'); }, reward: { u23Boost: 3, metaDelta: 3 } },
  { id: 'r_vet_4', tier: 3, get label() { return t('pme.rew.r_vet_4'); }, reward: { vetBoost: 3, metaDelta: 3 } },
  { id: 'r_meta_5_comp', tier: 3, get label() { return t('pme.rew.r_meta_5_comp'); }, reward: { metaDelta: 7, composureAll: 2 } },
  { id: 'r_intel_70_prep', tier: 3, get label() { return t('pme.rew.r_intel_70_prep'); }, reward: { scoutIntelDelta: 80, prepActionsDelta: 2, metaDelta: 4 } },
];

const CONTRACT_FLAVOR_KEYS: Record<'grassroots' | 'pro' | 'elite', string[]> = {
  grassroots: ['pme.flavor.grassroots.0', 'pme.flavor.grassroots.1', 'pme.flavor.grassroots.2'],
  pro: ['pme.flavor.pro.0', 'pme.flavor.pro.1', 'pme.flavor.pro.2'],
  elite: ['pme.flavor.elite.0', 'pme.flavor.elite.1', 'pme.flavor.elite.2'],
};

/**
 * 动态生成确定性双刃剑契约（按稀有度价值守恒配对，避免“花钱换钱”无效配对）
 */
export function generateDynamicContractOption(
  tier: number,
  round: number,
  rarity: 'common' | 'rare' | 'epic'
): PostMatchRewardOption {
  const rank: 1 | 2 | 3 = rarity === 'epic' ? 3 : rarity === 'rare' ? 2 : 1;
  const costs = CONTRACT_COSTS.filter(c => c.tier === rank);
  const costTpl = costs[Math.floor(Math.random() * costs.length)] ?? CONTRACT_COSTS[0];
  const rewards = CONTRACT_REWARDS.filter(r => {
    if (r.tier !== rank) return false;
    if (costTpl.cost.fundsDelta && r.reward.fundsDelta) return false;
    if (costTpl.cost.prepActionsDelta && r.reward.prepActionsDelta) return false;
    return true;
  });
  const rewardTpl = rewards[Math.floor(Math.random() * rewards.length)] ?? CONTRACT_REWARDS[0];
  const bracket = getTierBracket(tier);
  const flavorKeys = CONTRACT_FLAVOR_KEYS[bracket];
  const flavorPrefix = t(flavorKeys[Math.floor(Math.random() * flavorKeys.length)]);
  const costLabel = costTpl.label;
  const rewardLabel = rewardTpl.label;

  const spec: DynamicContractSpec = {
    costId: costTpl.id,
    costLabel,
    rewardId: rewardTpl.id,
    rewardLabel,
    flavorPrefix,
    cost: costTpl.cost,
    reward: rewardTpl.reward,
  };

  return {
    id: `pm_dc_${costTpl.id}_${rewardTpl.id}_r${round}`,
    category: 'tactical_pact',
    pillar: 'risk',
    title: t('pme.contract.title', { flavor: flavorPrefix, reward: rewardLabel }),
    subtitle: t('pme.contract.sub', { cost: costLabel, reward: rewardLabel }),
    rarity,
    artHint: 'reward_tactical_pact',
    dynamicContract: spec,
  };
}
