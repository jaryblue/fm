/**
 * @fm-league/core - 20 条跨轮次 A/B/C 足球名梗记忆事件链状态机引擎
 * - 持久化于 LeagueSaveState.eventMemory（跨赛季保留）
 * - 支持多阶段推进、复遇结算、利息滚动、条件验收联动与《绿茵快报》趣味新闻推送
 */

import { TRAIT_ID } from '../../engine/src/traitIds';
import {
  DelayedRewardTag,
  DraftPlayer,
  EventMemoryRecord,
  InteractiveEventSpec,
  LeagueClub,
  LeagueSaveState,
  PostMatchRewardOption,
} from './types';
import { computeWeightedCA, generateShuffleSet, generateYouthProspect, getTierProgressionCaps } from './PlayerPool';
import { type V6RelicId } from './v6';
import { formatAmount, t, tTrait } from './i18n';
import { getClubDisplayName } from './regions';

export interface MemoryEventGenContext {
  state: LeagueSaveState;
  club: LeagueClub;
  tier: number;
  round: number;
  season: number;
  funds: number;
  prepActionsLeft: number;
  recentMemoryEventIds: string[];
}

export interface MemoryEventResolveHelpers {
  addClubFunds: (amount: number) => void;
  spendClubFunds: (amount: number) => boolean;
  addMeta: (amount: number) => void;
  addScoutIntel: (amount: number) => void;
  addPrepActions: (amount: number) => void;
  addDelayedTag: (tag: DelayedRewardTag) => void;
  grantRelicOrUpgrade: (preferredIds?: V6RelicId[], allowMythic?: boolean) => string;
  grantRandomEnchant: () => string;
  grantRandomOverclock: () => string;
  grantRandomSkillOverload: () => string;
  grantBorrowedFusion: () => string;
  recruitPlayer: (p: DraftPlayer) => void;
  pushEventNews: (headline: string, summary: string, body: string, tag?: string) => void;
}

interface MemoryEventDef {
  id: string;
  readonly title: string;
  tierMin: number;
  tierMax: number;
  rarity: 'common' | 'rare' | 'epic';
  artId: string;
  weight?: number; // 默认 1.0，天胡彩蛋极低概率如 0.12
  build: (ctx: MemoryEventGenContext, mem?: EventMemoryRecord) => InteractiveEventSpec;
  resolve: (
    ctx: MemoryEventGenContext,
    mem: EventMemoryRecord,
    choice: 'A' | 'B' | 'C',
    h: MemoryEventResolveHelpers
  ) => { ok: boolean; summary: string; reason?: string };
}

function clampAttr(v: number): number {
  return Math.max(20, Math.min(99, v));
}

function pickStarPlayer(club: LeagueClub, mem?: EventMemoryRecord): DraftPlayer {
  if (mem?.targetPlayerId) {
    const found = club.squad.find(p => p.id === mem.targetPlayerId);
    if (found) return found;
  }
  const starters = club.starterIds
    .map(id => club.squad.find(p => p.id === id))
    .filter((p): p is DraftPlayer => !!p && p.role !== 'GK');
  return [...(starters.length ? starters : club.squad)].sort((a, b) => b.ca - a.ca)[0];
}

function pickYouthOrTalent(club: LeagueClub, mem?: EventMemoryRecord): DraftPlayer {
  if (mem?.targetPlayerId) {
    const found = club.squad.find(p => p.id === mem.targetPlayerId);
    if (found) return found;
  }
  const attMid = club.squad.filter(p => p.role !== 'GK' && p.age <= 24);
  const pool = attMid.length ? attMid : club.squad.filter(p => p.role !== 'GK');
  return [...(pool.length ? pool : club.squad)].sort((a, b) => (b.pa ?? b.ca) - (a.pa ?? a.ca) || b.ca - a.ca)[0];
}

function addTempAttr(
  p: DraftPlayer,
  id: string,
  label: string,
  attr: keyof DraftPlayer['attributes'] | undefined,
  delta: number | undefined,
  rounds: number,
  fitnessDrainPerMatch?: number
): void {
  p.tempAttrBuffs = p.tempAttrBuffs ?? [];
  p.tempAttrBuffs = p.tempAttrBuffs.filter(b => b.id !== id);
  p.tempAttrBuffs.push({ id, label, attr, delta, fitnessDrainPerMatch, remainingRounds: rounds });
}

function addTempTrait(p: DraftPlayer, trait: string, tier: 'silver' | 'gold', rounds: number): void {
  p.tempTraits = p.tempTraits ?? [];
  const ex = p.tempTraits.find(tr => tr.trait === trait);
  if (ex) {
    if (tier === 'gold') ex.tier = 'gold';
    ex.remainingMatches = Math.max(ex.remainingMatches, rounds);
  } else {
    p.tempTraits.push({ trait, tier, remainingMatches: rounds });
  }
}

function calcCreditBalance(mem: EventMemoryRecord | undefined, season: number, round: number): number {
  if (!mem || !mem.savedAmount) return 0;
  const elapsed = Math.max(1, (season - (mem.savedSeason ?? season)) * 12 + (round - (mem.savedRound ?? round)));
  const interest = Math.min(Math.round(mem.savedAmount * 1.4), Math.round(mem.savedAmount * 0.14 * elapsed));
  return mem.savedAmount + interest;
}

export const MEMORY_EVENTS: MemoryEventDef[] = [
  // 1. 《社区足球信用社》 T7+
  {
    id: 'mem_credit_union',
    get title() { return t('mem.credit_union.title'); },
    tierMin: 1,
    tierMax: 7,
    rarity: 'rare',
    artId: 'event_credit_union',
    build: (ctx, mem) => {
      if (mem && mem.stage >= 1 && (mem.savedAmount ?? 0) > 0) {
        const balance = calcCreditBalance(mem, ctx.season, ctx.round);
        const interest = Math.max(10, balance - (mem.savedAmount ?? 0));
        const bal = formatAmount(balance);
        const prin = formatAmount(mem.savedAmount ?? 0);
        const intStr = formatAmount(interest);
        return {
          eventId: 'mem_credit_union',
          title: t('mem.credit_union.s2_title'),
          stage: 2,
          stageBadge: t('mem.credit_union.s2_badge'),
          artId: 'event_credit_union',
          memoryBanner: t('mem.credit_union.s2_banner', { bal, prin, int: intStr }),
          narrative: t('mem.credit_union.s2_nar'),
          choices: [
            { key: 'A', label: t('mem.credit_union.s2_a_lbl', { bal }), effectText: t('mem.credit_union.s2_a_eff', { bal }) },
            { key: 'B', label: t('mem.credit_union.s2_b_lbl'), effectText: t('mem.credit_union.s2_b_eff', { bal }) },
            { key: 'C', label: t('mem.credit_union.s2_c_lbl'), effectText: t('mem.credit_union.s2_c_eff', { prin }) },
          ],
        };
      }
      const amt25 = formatAmount(25);
      const amt50 = formatAmount(50);
      const amt15 = formatAmount(15);
      return {
        eventId: 'mem_credit_union',
        title: t('mem.credit_union.title'),
        stage: 1,
        stageBadge: t('mem.credit_union.s1_badge'),
        artId: 'event_credit_union',
        narrative: t('mem.credit_union.s1_nar'),
        choices: [
          {
            key: 'A',
            label: t('mem.credit_union.s1_a_lbl', { amt: amt25 }),
            costText: t('mem.credit_union.s1_a_cost', { amt: amt25 }),
            effectText: t('mem.credit_union.s1_a_eff'),
            requireFunds: 25,
            disabledReason: ctx.funds < 25 ? t('mem.err.no_funds', { amt: amt25 }) : undefined,
          },
          {
            key: 'B',
            label: t('mem.credit_union.s1_b_lbl', { amt: amt50 }),
            costText: t('mem.credit_union.s1_b_cost', { amt: amt50 }),
            effectText: t('mem.credit_union.s1_b_eff'),
            requireFunds: 50,
            disabledReason: ctx.funds < 50 ? t('mem.err.no_funds', { amt: amt50 }) : undefined,
          },
          {
            key: 'C',
            label: t('mem.credit_union.s1_c_lbl'),
            effectText: t('mem.credit_union.s1_c_eff', { amt: amt15 }),
          },
        ],
      };
    },
    resolve: (ctx, mem, choice, h) => {
      if (mem.stage >= 1 && (mem.savedAmount ?? 0) > 0) {
        const balance = calcCreditBalance(mem, ctx.season, ctx.round);
        const bal = formatAmount(balance);
        if (choice === 'A') {
          h.addClubFunds(balance);
          mem.savedAmount = 0;
          mem.stage = 0;
          mem.cooldownRounds = 5;
          return { ok: true, summary: t('mem.credit_union.r2_a', { bal }) };
        }
        if (choice === 'B') {
          mem.savedAmount = balance;
          mem.savedRound = ctx.round;
          mem.savedSeason = ctx.season;
          mem.stage = 2;
          mem.cooldownRounds = 3;
          h.addMeta(2);
          return { ok: true, summary: t('mem.credit_union.r2_b', { bal }) };
        }
        mem.savedRound = ctx.round;
        mem.savedSeason = ctx.season;
        mem.cooldownRounds = 3;
        h.addScoutIntel(55);
        h.addPrepActions(1);
        return { ok: true, summary: t('mem.credit_union.r2_c', { prin: formatAmount(mem.savedAmount ?? 0) }) };
      }
      if (choice === 'A') {
        const amt25 = formatAmount(25);
        if (!h.spendClubFunds(25)) return { ok: false, summary: '', reason: t('mem.err.no_funds', { amt: amt25 }) };
        mem.stage = 1;
        mem.savedAmount = 25;
        mem.savedRound = ctx.round;
        mem.savedSeason = ctx.season;
        mem.cooldownRounds = 3;
        return { ok: true, summary: t('mem.credit_union.r1_a', { amt: amt25 }) };
      }
      if (choice === 'B') {
        const amt50 = formatAmount(50);
        if (!h.spendClubFunds(50)) return { ok: false, summary: '', reason: t('mem.err.no_funds', { amt: amt50 }) };
        mem.stage = 1;
        mem.savedAmount = 50;
        mem.savedRound = ctx.round;
        mem.savedSeason = ctx.season;
        mem.cooldownRounds = 3;
        h.addMeta(1);
        return { ok: true, summary: t('mem.credit_union.r1_b', { amt: amt50 }) };
      }
      h.addClubFunds(15);
      for (const p of ctx.club.squad) p.fitness = Math.min(100, (p.fitness ?? 100) + 8);
      mem.cooldownRounds = 4;
      return { ok: true, summary: t('mem.credit_union.r1_c', { amt: formatAmount(15) }) };
    },
  },

  // 2. 《草根球场的“共享大灯”》 T7–T5
  {
    id: 'mem_shared_floodlight',
    get title() { return t('mem.shared_floodlight.title'); },
    tierMin: 5,
    tierMax: 7,
    rarity: 'common',
    artId: 'event_floodlight_youth',
    build: (ctx, mem) => {
      const amt15 = formatAmount(15);
      if (mem && mem.stage === 1) {
        return {
          eventId: 'mem_shared_floodlight',
          title: t('mem.shared_floodlight.s2_title'),
          stage: 2,
          stageBadge: t('mem.shared_floodlight.s2_badge'),
          artId: 'event_floodlight_youth',
          memoryBanner: t('mem.shared_floodlight.s2_banner', { amt: amt15 }),
          narrative: t('mem.shared_floodlight.s2_nar'),
          choices: [
            { key: 'A', label: t('mem.shared_floodlight.s2_a_lbl'), effectText: t('mem.shared_floodlight.s2_a_eff', { amt: formatAmount(45) }) },
            { key: 'B', label: t('mem.shared_floodlight.s2_b_lbl'), effectText: t('mem.shared_floodlight.s2_b_eff') },
            { key: 'C', label: t('mem.shared_floodlight.s2_c_lbl'), effectText: t('mem.shared_floodlight.s2_c_eff') },
          ],
        };
      }
      return {
        eventId: 'mem_shared_floodlight',
        title: t('mem.shared_floodlight.title'),
        stage: 1,
        stageBadge: t('mem.shared_floodlight.s1_badge'),
        artId: 'event_floodlight_youth',
        narrative: t('mem.shared_floodlight.s1_nar'),
        choices: [
          {
            key: 'A',
            label: t('mem.shared_floodlight.s1_a_lbl', { amt: amt15 }),
            costText: t('mem.shared_floodlight.s1_a_cost', { amt: amt15 }),
            effectText: t('mem.shared_floodlight.s1_a_eff'),
            requireFunds: 15,
            disabledReason: ctx.funds < 15 ? t('mem.err.no_funds', { amt: amt15 }) : undefined,
          },
          {
            key: 'B',
            label: t('mem.shared_floodlight.s1_b_lbl'),
            effectText: t('mem.shared_floodlight.s1_b_eff', { amt: formatAmount(10) }),
          },
          {
            key: 'C',
            label: t('mem.shared_floodlight.s1_c_lbl'),
            effectText: t('mem.shared_floodlight.s1_c_eff'),
          },
        ],
      };
    },
    resolve: (ctx, mem, choice, h) => {
      if (mem.stage === 1) {
        mem.stage = 2;
        mem.completed = true;
        mem.cooldownRounds = 8;
        if (choice === 'A') {
          h.addClubFunds(45);
          h.addMeta(1);
          return { ok: true, summary: t('mem.shared_floodlight.r2_a', { amt: formatAmount(45) }) };
        }
        if (choice === 'B') {
          const msg = h.grantRelicOrUpgrade(['home_crowd', 'captain_armband'], false);
          return { ok: true, summary: t('mem.shared_floodlight.r2_b', { msg }) };
        }
        const caps = getTierProgressionCaps(ctx.tier);
        const youth = generateYouthProspect(ctx.state.metaLevels?.academy ?? 1, ctx.tier, ctx.state.metaLevels?.scout ?? 0, 1, 'regional');
        youth.pa = Math.min(caps.rarePaCap, Math.max(youth.ca + 2, (youth.pa ?? youth.ca + 8) + 2));
        youth.scoutFogLevel = 2;
        youth.youthScratched = true;
        youth.youthScratchPct = 100;
        youth.paEstMin = youth.pa;
        youth.paEstMax = youth.pa;
        youth.isAcademy = true;
        h.recruitPlayer(youth);
        return {
          ok: true,
          summary: t('mem.shared_floodlight.r2_c', { name: youth.name, role: youth.role, ca: youth.ca, pa: youth.pa }),
        };
      }
      if (choice === 'A') {
        const amt15 = formatAmount(15);
        if (!h.spendClubFunds(15)) return { ok: false, summary: '', reason: t('mem.err.no_funds', { amt: amt15 }) };
        mem.stage = 1;
        mem.cooldownRounds = 3;
        return { ok: true, summary: t('mem.shared_floodlight.r1_a', { amt: amt15 }) };
      }
      if (choice === 'B') {
        h.addClubFunds(10);
        for (const p of ctx.club.squad) {
          p.formationFamiliarity = p.formationFamiliarity ?? {};
          p.formationFamiliarity[ctx.club.formation] = Math.min(100, (p.formationFamiliarity[ctx.club.formation] ?? 65) + 6);
        }
        mem.cooldownRounds = 5;
        return { ok: true, summary: t('mem.shared_floodlight.r1_b', { amt: formatAmount(10) }) };
      }
      h.addPrepActions(1);
      if (ctx.state.interMatchPrep) {
        ctx.state.interMatchPrep.nextMatchBuff = {
          ...(ctx.state.interMatchPrep.nextMatchBuff ?? {}),
          passingBonus: (ctx.state.interMatchPrep.nextMatchBuff?.passingBonus ?? 0) + 2,
          composureBonus: (ctx.state.interMatchPrep.nextMatchBuff?.composureBonus ?? 0) + 2,
          note: t('mem.shared_floodlight.r1_c_note'),
        };
      }
      mem.cooldownRounds = 5;
      return { ok: true, summary: t('mem.shared_floodlight.r1_c') };
    },
  },

  // 3. 《更衣室吹风机与飞靴》 T7+
  {
    id: 'mem_hairdryer_boot',
    get title() { return t('mem.hairdryer_boot.title'); },
    tierMin: 1,
    tierMax: 7,
    rarity: 'rare',
    artId: 'event_hairdryer',
    build: (ctx, mem) => {
      const star = pickStarPlayer(ctx.club, mem);
      if (mem && mem.stage === 1) {
        return {
          eventId: 'mem_hairdryer_boot',
          title: t('mem.hairdryer_boot.s2_title'),
          stage: 2,
          stageBadge: t('mem.hairdryer_boot.s2_badge'),
          artId: 'event_hairdryer',
          memoryBanner: t('mem.hairdryer_boot.s2_banner', { name: star.name }),
          targetPlayerId: star.id,
          targetPlayerName: star.name,
          narrative: t('mem.hairdryer_boot.s2_nar', { name: star.name }),
          choices: [
            {
              key: 'A',
              label: t('mem.hairdryer_boot.s2_a_lbl', { name: star.name }),
              effectText: t('mem.hairdryer_boot.s2_a_eff', { name: star.name, trait: tTrait(TRAIT_ID.BIG_GAME) }),
            },
            { key: 'B', label: t('mem.hairdryer_boot.s2_b_lbl'), effectText: t('mem.hairdryer_boot.s2_b_eff') },
            { key: 'C', label: t('mem.hairdryer_boot.s2_c_lbl'), effectText: t('mem.hairdryer_boot.s2_c_eff', { amt: formatAmount(35) }) },
          ],
        };
      }
      return {
        eventId: 'mem_hairdryer_boot',
        title: t('mem.hairdryer_boot.title'),
        stage: 1,
        stageBadge: t('mem.hairdryer_boot.s1_badge'),
        artId: 'event_hairdryer',
        targetPlayerId: star.id,
        targetPlayerName: star.name,
        narrative: t('mem.hairdryer_boot.s1_nar', { name: star.name }),
        choices: [
          {
            key: 'A',
            label: t('mem.hairdryer_boot.s1_a_lbl', { name: star.name }),
            costText: t('mem.hairdryer_boot.s1_a_cost', { name: star.name }),
            effectText: t('mem.hairdryer_boot.s1_a_eff'),
          },
          { key: 'B', label: t('mem.hairdryer_boot.s1_b_lbl'), effectText: t('mem.hairdryer_boot.s1_b_eff', { amt: formatAmount(25) }) },
          { key: 'C', label: t('mem.hairdryer_boot.s1_c_lbl'), effectText: t('mem.hairdryer_boot.s1_c_eff', { name: star.name }) },
        ],
      };
    },
    resolve: (ctx, mem, choice, h) => {
      const star = pickStarPlayer(ctx.club, mem);
      if (mem.stage === 1) {
        mem.stage = 2;
        mem.completed = true;
        mem.cooldownRounds = 8;
        if (choice === 'A') {
          star.attributes.composure = clampAttr(star.attributes.composure + 2);
          star.attributes.shooting = clampAttr(star.attributes.shooting + 1);
          star.attributes.passing = clampAttr(star.attributes.passing + 1);
          star.ca = Math.min(star.pa ?? star.ca, computeWeightedCA(star.role, star.attributes));
          addTempTrait(star, TRAIT_ID.BIG_GAME, 'gold', 4);
          star.morale = 'high';
          const traitLabel = tTrait(TRAIT_ID.BIG_GAME);
          h.pushEventNews(
            t('mem.hairdryer_boot.r2_a_news_h', { name: star.name }),
            t('mem.hairdryer_boot.r2_a_news_s', { name: star.name, trait: traitLabel }),
            t('mem.hairdryer_boot.r2_a_news_b', { name: star.name }),
            t('mem.hairdryer_boot.r2_a_news_tag')
          );
          return { ok: true, summary: t('mem.hairdryer_boot.r2_a', { name: star.name, trait: traitLabel }) };
        }
        if (choice === 'B') {
          for (const p of ctx.club.squad) {
            p.morale = 'high';
            p.formationFamiliarity = p.formationFamiliarity ?? {};
            p.formationFamiliarity[ctx.club.formation] = Math.min(100, (p.formationFamiliarity[ctx.club.formation] ?? 65) + 10);
          }
          h.addMeta(2);
          return { ok: true, summary: t('mem.hairdryer_boot.r2_b') };
        }
        h.addClubFunds(35);
        h.addMeta(1);
        return { ok: true, summary: t('mem.hairdryer_boot.r2_c', { amt: formatAmount(35) }) };
      }
      if (choice === 'A') {
        mem.stage = 1;
        mem.targetPlayerId = star.id;
        mem.targetPlayerName = star.name;
        mem.cooldownRounds = 3;
        addTempAttr(star, 'hairdryer_shackle', t('mem.hairdryer_boot.r1_a_buff'), undefined, undefined, 3, 8);
        star.morale = 'low';
        return { ok: true, summary: t('mem.hairdryer_boot.r1_a', { name: star.name }) };
      }
      if (choice === 'B') {
        h.addClubFunds(25);
        for (const p of ctx.club.squad) p.fitness = Math.min(100, (p.fitness ?? 100) + 10);
        mem.cooldownRounds = 5;
        return { ok: true, summary: t('mem.hairdryer_boot.r1_b', { amt: formatAmount(25) }) };
      }
      star.morale = 'high';
      addTempAttr(star, 'hairdryer_calm', t('mem.hairdryer_boot.r1_c_buff'), 'composure', 3, 3);
      mem.cooldownRounds = 5;
      return { ok: true, summary: t('mem.hairdryer_boot.r1_c', { name: star.name }) };
    },
  },

  // 4. 《“脸都不要了”演播室》 T7+
  {
    id: 'mem_tv_studio',
    get title() { return t('mem.tv_studio.title'); },
    tierMin: 1,
    tierMax: 7,
    rarity: 'rare',
    artId: 'event_tv_studio',
    build: (_ctx, mem) => {
      const wonDuring = (mem?.flags ?? []).includes('won_after_roast');
      if (mem && mem.stage === 1) {
        return {
          eventId: 'mem_tv_studio',
          title: t('mem.tv_studio.s2_title'),
          stage: 2,
          stageBadge: wonDuring ? t('mem.tv_studio.s2_badge_win') : t('mem.tv_studio.s2_badge_lose'),
          artId: 'event_tv_studio',
          memoryBanner: wonDuring ? t('mem.tv_studio.s2_banner_win') : t('mem.tv_studio.s2_banner_lose'),
          narrative: wonDuring ? t('mem.tv_studio.s2_nar_win') : t('mem.tv_studio.s2_nar_lose'),
          choices: wonDuring
            ? [
                { key: 'A', label: t('mem.tv_studio.s2_w_a_lbl'), effectText: t('mem.tv_studio.s2_w_a_eff', { amt: formatAmount(50) }) },
                { key: 'B', label: t('mem.tv_studio.s2_w_b_lbl'), effectText: t('mem.tv_studio.s2_w_b_eff') },
                { key: 'C', label: t('mem.tv_studio.s2_w_c_lbl'), effectText: t('mem.tv_studio.s2_w_c_eff') },
              ]
            : [
                { key: 'A', label: t('mem.tv_studio.s2_l_a_lbl'), effectText: t('mem.tv_studio.s2_l_a_eff', { amt: formatAmount(25) }) },
                { key: 'B', label: t('mem.tv_studio.s2_l_b_lbl'), effectText: t('mem.tv_studio.s2_l_b_eff') },
                { key: 'C', label: t('mem.tv_studio.s2_l_c_lbl'), effectText: t('mem.tv_studio.s2_l_c_eff') },
              ],
        };
      }
      return {
        eventId: 'mem_tv_studio',
        title: t('mem.tv_studio.title'),
        stage: 1,
        stageBadge: t('mem.tv_studio.s1_badge'),
        artId: 'event_tv_studio',
        narrative: t('mem.tv_studio.s1_nar'),
        choices: [
          { key: 'A', label: t('mem.tv_studio.s1_a_lbl'), effectText: t('mem.tv_studio.s1_a_eff', { amt: formatAmount(50) }) },
          { key: 'B', label: t('mem.tv_studio.s1_b_lbl'), effectText: t('mem.tv_studio.s1_b_eff', { amt: formatAmount(25) }) },
          { key: 'C', label: t('mem.tv_studio.s1_c_lbl'), effectText: t('mem.tv_studio.s1_c_eff') },
        ],
      };
    },
    resolve: (ctx, mem, choice, h) => {
      const wonDuring = (mem.flags ?? []).includes('won_after_roast');
      if (mem.stage === 1) {
        mem.stage = 2;
        mem.completed = true;
        mem.cooldownRounds = 7;
        if (wonDuring) {
          h.pushEventNews(
            t('mem.tv_studio.r2_w_news_h'),
            t('mem.tv_studio.r2_w_news_s', { club: getClubDisplayName(ctx.club) }),
            t('mem.tv_studio.r2_w_news_b'),
            t('mem.tv_studio.r2_w_news_tag')
          );
          if (choice === 'A') {
            h.addClubFunds(50);
            h.addMeta(2);
            return { ok: true, summary: t('mem.tv_studio.r2_w_a', { amt: formatAmount(50) }) };
          }
          if (choice === 'B') {
            h.addScoutIntel(75);
            h.addPrepActions(2);
            return { ok: true, summary: t('mem.tv_studio.r2_w_b') };
          }
          for (const p of ctx.club.squad) {
            p.morale = 'high';
            addTempAttr(p, 'studio_fire_s', t('mem.tv_studio.r2_w_c_buff_s'), 'shooting', 2, 3);
            addTempAttr(p, 'studio_fire_c', t('mem.tv_studio.r2_w_c_buff_c'), 'composure', 2, 3);
          }
          return { ok: true, summary: t('mem.tv_studio.r2_w_c') };
        }
        if (choice === 'A') {
          h.addClubFunds(25);
          return { ok: true, summary: t('mem.tv_studio.r2_l_a', { amt: formatAmount(25) }) };
        }
        if (choice === 'B') {
          for (const p of ctx.club.squad) {
            addTempAttr(p, 'studio_grit_d', t('mem.tv_studio.r2_l_b_buff_d'), 'defending', 2, 3);
            addTempAttr(p, 'studio_grit_c', t('mem.tv_studio.r2_l_b_buff_c'), 'composure', 2, 3);
          }
          return { ok: true, summary: t('mem.tv_studio.r2_l_b') };
        }
        h.addPrepActions(1);
        h.addMeta(2);
        return { ok: true, summary: t('mem.tv_studio.r2_l_c') };
      }
      if (choice === 'A') {
        mem.stage = 1;
        mem.flags = [];
        mem.cooldownRounds = 2;
        h.addDelayedTag({
          id: `tag_tv_roast_${ctx.round}`,
          label: t('mem.tv_studio.r1_a_tag_lbl'),
          desc: t('mem.tv_studio.r1_a_tag_desc'),
          trigger: 'next_win_double',
          remainingMatches: 3,
          linkedEventId: 'mem_tv_studio',
          reward: { memoryFlag: 'won_after_roast' },
        });
        return { ok: true, summary: t('mem.tv_studio.r1_a') };
      }
      if (choice === 'B') {
        h.addClubFunds(25);
        h.addPrepActions(-1);
        mem.cooldownRounds = 5;
        return { ok: true, summary: t('mem.tv_studio.r1_b', { amt: formatAmount(25) }) };
      }
      for (const p of ctx.club.squad) p.fitness = Math.min(100, (p.fitness ?? 100) + 15);
      if (ctx.state.interMatchPrep) {
        ctx.state.interMatchPrep.nextMatchBuff = {
          ...(ctx.state.interMatchPrep.nextMatchBuff ?? {}),
          composureBonus: (ctx.state.interMatchPrep.nextMatchBuff?.composureBonus ?? 0) + 3,
          note: t('mem.tv_studio.r1_c_note'),
        };
      }
      mem.cooldownRounds = 5;
      return { ok: true, summary: t('mem.tv_studio.r1_c') };
    },
  },

  // 5. 《自律狂魔的“水煮鸡胸肉”》 T7+
  {
    id: 'mem_boiled_chicken',
    get title() { return t('mem.boiled_chicken.title'); },
    tierMin: 1,
    tierMax: 7,
    rarity: 'common',
    artId: 'reward_medical_recovery',
    build: (ctx, mem) => {
      const star = pickStarPlayer(ctx.club, mem);
      if (mem && mem.stage === 1) {
        return {
          eventId: 'mem_boiled_chicken',
          title: t('mem.boiled_chicken.s2_title'),
          stage: 2,
          stageBadge: t('mem.boiled_chicken.s2_badge'),
          artId: 'reward_medical_recovery',
          memoryBanner: t('mem.boiled_chicken.s2_banner'),
          narrative: t('mem.boiled_chicken.s2_nar'),
          choices: [
            { key: 'A', label: t('mem.boiled_chicken.s2_a_lbl'), effectText: t('mem.boiled_chicken.s2_a_eff') },
            {
              key: 'B',
              label: t('mem.boiled_chicken.s2_b_lbl', { name: star.name }),
              effectText: t('mem.boiled_chicken.s2_b_eff', { name: star.name, trait: tTrait(TRAIT_ID.RELENTLESS) }),
            },
            { key: 'C', label: t('mem.boiled_chicken.s2_c_lbl'), effectText: t('mem.boiled_chicken.s2_c_eff', { amt: formatAmount(35) }) },
          ],
        };
      }
      return {
        eventId: 'mem_boiled_chicken',
        title: t('mem.boiled_chicken.title'),
        stage: 1,
        stageBadge: t('mem.boiled_chicken.s1_badge'),
        artId: 'reward_medical_recovery',
        narrative: t('mem.boiled_chicken.s1_nar'),
        choices: [
          { key: 'A', label: t('mem.boiled_chicken.s1_a_lbl'), effectText: t('mem.boiled_chicken.s1_a_eff') },
          { key: 'B', label: t('mem.boiled_chicken.s1_b_lbl'), effectText: t('mem.boiled_chicken.s1_b_eff') },
          { key: 'C', label: t('mem.boiled_chicken.s1_c_lbl'), effectText: t('mem.boiled_chicken.s1_c_eff') },
        ],
      };
    },
    resolve: (ctx, mem, choice, h) => {
      const star = pickStarPlayer(ctx.club, mem);
      if (mem.stage === 1) {
        mem.stage = 2;
        mem.completed = true;
        mem.cooldownRounds = 8;
        if (choice === 'A') {
          for (const p of ctx.club.squad) {
            p.attributes.stamina = clampAttr(p.attributes.stamina + 1);
            p.fitness = 100;
            p.strainWarning = false;
            p.ca = Math.min(p.pa ?? p.ca, computeWeightedCA(p.role, p.attributes));
          }
          return { ok: true, summary: t('mem.boiled_chicken.r2_a') };
        }
        if (choice === 'B') {
          addTempTrait(star, TRAIT_ID.RELENTLESS, 'silver', 5);
          star.attributes.pace = clampAttr(star.attributes.pace + 1);
          star.ca = Math.min(star.pa ?? star.ca, computeWeightedCA(star.role, star.attributes));
          return { ok: true, summary: t('mem.boiled_chicken.r2_b', { name: star.name, trait: tTrait(TRAIT_ID.RELENTLESS) }) };
        }
        h.addClubFunds(35);
        for (const p of ctx.club.squad) p.fitness = Math.min(100, (p.fitness ?? 100) + 20);
        return { ok: true, summary: t('mem.boiled_chicken.r2_c', { amt: formatAmount(35) }) };
      }
      if (choice === 'A') {
        for (const p of ctx.club.squad) {
          p.fitness = 100;
          p.strainWarning = false;
        }
        mem.stage = 1;
        mem.cooldownRounds = 3;
        return { ok: true, summary: t('mem.boiled_chicken.r1_a') };
      }
      if (choice === 'B') {
        for (const p of ctx.club.squad) p.strainWarning = false;
        if (ctx.state.interMatchPrep) {
          ctx.state.interMatchPrep.nextMatchBuff = {
            ...(ctx.state.interMatchPrep.nextMatchBuff ?? {}),
            paceBonus: (ctx.state.interMatchPrep.nextMatchBuff?.paceBonus ?? 0) + 2,
            note: t('mem.boiled_chicken.r1_b_note'),
          };
        }
        mem.cooldownRounds = 4;
        return { ok: true, summary: t('mem.boiled_chicken.r1_b') };
      }
      for (const p of ctx.club.squad) p.morale = 'high';
      h.addMeta(2);
      mem.cooldownRounds = 4;
      return { ok: true, summary: t('mem.boiled_chicken.r1_c') };
    },
  },

  // 6. 《保级大师的“大巴手册”》 T7+
  {
    id: 'mem_bus_manual',
    get title() { return t('mem.bus_manual.title'); },
    tierMin: 1,
    tierMax: 7,
    rarity: 'rare',
    artId: 'event_bus_tactics',
    build: (_ctx, mem) => {
      const keptClean = (mem?.flags ?? []).includes('bus_clean_sheet');
      if (mem && mem.stage === 1) {
        return {
          eventId: 'mem_bus_manual',
          title: t('mem.bus_manual.s2_title'),
          stage: 2,
          stageBadge: keptClean ? t('mem.bus_manual.s2_badge_cs') : t('mem.bus_manual.s2_badge_no'),
          artId: 'event_bus_tactics',
          memoryBanner: keptClean ? t('mem.bus_manual.s2_banner_cs') : t('mem.bus_manual.s2_banner_no'),
          narrative: keptClean ? t('mem.bus_manual.s2_nar_cs') : t('mem.bus_manual.s2_nar_no'),
          choices: keptClean
            ? [
                { key: 'A', label: t('mem.bus_manual.s2_cs_a_lbl'), effectText: t('mem.bus_manual.s2_cs_a_eff') },
                { key: 'B', label: t('mem.bus_manual.s2_cs_b_lbl'), effectText: t('mem.bus_manual.s2_cs_b_eff') },
                { key: 'C', label: t('mem.bus_manual.s2_cs_c_lbl'), effectText: t('mem.bus_manual.s2_cs_c_eff', { amt: formatAmount(40) }) },
              ]
            : [
                { key: 'A', label: t('mem.bus_manual.s2_no_a_lbl'), effectText: t('mem.bus_manual.s2_no_a_eff') },
                { key: 'B', label: t('mem.bus_manual.s2_no_b_lbl'), effectText: t('mem.bus_manual.s2_no_b_eff') },
                { key: 'C', label: t('mem.bus_manual.s2_no_c_lbl'), effectText: t('mem.bus_manual.s2_no_c_eff') },
              ],
        };
      }
      return {
        eventId: 'mem_bus_manual',
        title: t('mem.bus_manual.title'),
        stage: 1,
        stageBadge: t('mem.bus_manual.s1_badge'),
        artId: 'event_bus_tactics',
        narrative: t('mem.bus_manual.s1_nar'),
        choices: [
          { key: 'A', label: t('mem.bus_manual.s1_a_lbl'), effectText: t('mem.bus_manual.s1_a_eff') },
          { key: 'B', label: t('mem.bus_manual.s1_b_lbl'), effectText: t('mem.bus_manual.s1_b_eff') },
          { key: 'C', label: t('mem.bus_manual.s1_c_lbl'), effectText: t('mem.bus_manual.s1_c_eff') },
        ],
      };
    },
    resolve: (ctx, mem, choice, h) => {
      const keptClean = (mem.flags ?? []).includes('bus_clean_sheet');
      if (mem.stage === 1) {
        mem.stage = 2;
        mem.completed = true;
        mem.cooldownRounds = 8;
        if (keptClean) {
          if (choice === 'A') {
            const msg = h.grantRelicOrUpgrade(['san_siro_gloves', 'allweather_boots', 'captain_armband'], true);
            h.addMeta(2);
            return { ok: true, summary: t('mem.bus_manual.r2_cs_a', { msg }) };
          }
          if (choice === 'B') {
            for (const p of ctx.club.squad) {
              if (p.role === 'GK' || ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p.role)) {
                p.attributes.positioning = clampAttr(p.attributes.positioning + 1);
                p.attributes.defending = clampAttr(p.attributes.defending + 1);
                p.ca = Math.min(p.pa ?? p.ca, computeWeightedCA(p.role, p.attributes));
              }
            }
            return { ok: true, summary: t('mem.bus_manual.r2_cs_b') };
          }
          h.addClubFunds(40);
          h.addScoutIntel(35);
          return { ok: true, summary: t('mem.bus_manual.r2_cs_c', { amt: formatAmount(40) }) };
        }
        if (choice === 'A') {
          for (const p of ctx.club.squad) {
            p.formationFamiliarity = p.formationFamiliarity ?? {};
            p.formationFamiliarity[ctx.club.formation] = Math.min(100, (p.formationFamiliarity[ctx.club.formation] ?? 65) + 8);
          }
          h.addMeta(2);
          return { ok: true, summary: t('mem.bus_manual.r2_no_a') };
        }
        if (choice === 'B') {
          h.addScoutIntel(45);
          return { ok: true, summary: t('mem.bus_manual.r2_no_b') };
        }
        for (const p of ctx.club.squad) addTempAttr(p, 'bus_counter_pace', t('mem.bus_manual.r2_no_c_buff'), 'pace', 2, 3);
        return { ok: true, summary: t('mem.bus_manual.r2_no_c') };
      }
      if (choice === 'A') {
        for (const p of ctx.club.squad) {
          if (p.role === 'GK') addTempAttr(p, 'bus_gk', t('mem.bus_manual.r1_a_buff_gk'), 'goalkeeping', 3, 3);
          else if (['CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM'].includes(p.role)) addTempAttr(p, 'bus_def', t('mem.bus_manual.r1_a_buff_def'), 'defending', 3, 3);
        }
        mem.stage = 1;
        mem.flags = [];
        mem.cooldownRounds = 3;
        h.addDelayedTag({
          id: `tag_bus_cs_${ctx.round}`,
          label: t('mem.bus_manual.r1_a_tag_lbl'),
          desc: t('mem.bus_manual.r1_a_tag_desc'),
          trigger: 'clean_sheet_within',
          remainingMatches: 3,
          linkedEventId: 'mem_bus_manual',
          reward: { memoryFlag: 'bus_clean_sheet' },
        });
        return { ok: true, summary: t('mem.bus_manual.r1_a') };
      }
      if (choice === 'B') {
        h.addScoutIntel(45);
        h.addPrepActions(1);
        mem.cooldownRounds = 5;
        return { ok: true, summary: t('mem.bus_manual.r1_b') };
      }
      for (const p of ctx.club.squad) {
        if (['ST', 'LW', 'RW', 'CAM'].includes(p.role)) addTempAttr(p, 'bus_atk', t('mem.bus_manual.r1_c_buff'), 'shooting', 2, 3);
      }
      h.addMeta(1);
      mem.cooldownRounds = 5;
      return { ok: true, summary: t('mem.bus_manual.r1_c') };
    },
  },

  // 7. 《社区“大空翼”少年杯》 T7+
  {
    id: 'mem_tsubasa_cup',
    get title() { return t('mem.tsubasa_cup.title'); },
    tierMin: 1,
    tierMax: 7,
    rarity: 'rare',
    artId: 'event_floodlight_youth',
    build: (ctx, mem) => {
      const amt20 = formatAmount(20);
      if (mem && mem.stage === 1) {
        return {
          eventId: 'mem_tsubasa_cup',
          title: t('mem.tsubasa_cup.s2_title'),
          stage: 2,
          stageBadge: t('mem.tsubasa_cup.s2_badge'),
          artId: 'event_floodlight_youth',
          memoryBanner: t('mem.tsubasa_cup.s2_banner', { amt: amt20 }),
          narrative: t('mem.tsubasa_cup.s2_nar'),
          choices: [
            { key: 'A', label: t('mem.tsubasa_cup.s2_a_lbl'), effectText: t('mem.tsubasa_cup.s2_a_eff') },
            { key: 'B', label: t('mem.tsubasa_cup.s2_b_lbl'), effectText: t('mem.tsubasa_cup.s2_b_eff', { amt: formatAmount(45) }) },
            { key: 'C', label: t('mem.tsubasa_cup.s2_c_lbl'), effectText: t('mem.tsubasa_cup.s2_c_eff') },
          ],
        };
      }
      return {
        eventId: 'mem_tsubasa_cup',
        title: t('mem.tsubasa_cup.title'),
        stage: 1,
        stageBadge: t('mem.tsubasa_cup.s1_badge'),
        artId: 'event_floodlight_youth',
        narrative: t('mem.tsubasa_cup.s1_nar'),
        choices: [
          {
            key: 'A',
            label: t('mem.tsubasa_cup.s1_a_lbl', { amt: amt20 }),
            costText: t('mem.tsubasa_cup.s1_a_cost', { amt: amt20 }),
            effectText: t('mem.tsubasa_cup.s1_a_eff', { amt: formatAmount(45) }),
            requireFunds: 20,
            disabledReason: ctx.funds < 20 ? t('mem.err.no_funds', { amt: amt20 }) : undefined,
          },
          { key: 'B', label: t('mem.tsubasa_cup.s1_b_lbl'), effectText: t('mem.tsubasa_cup.s1_b_eff') },
          { key: 'C', label: t('mem.tsubasa_cup.s1_c_lbl'), effectText: t('mem.tsubasa_cup.s1_c_eff', { amt: formatAmount(18) }) },
        ],
      };
    },
    resolve: (ctx, mem, choice, h) => {
      if (mem.stage === 1) {
        mem.stage = 2;
        mem.completed = true;
        mem.cooldownRounds = 8;
        if (choice === 'A') {
          const caps = getTierProgressionCaps(ctx.tier);
          const p = generateYouthProspect((ctx.state.metaLevels?.academy ?? 1) + 1, ctx.tier, ctx.state.metaLevels?.scout ?? 0, 2, 'regional');
          p.pa = Math.min(caps.rarePaCap, Math.max(p.ca + 3, (p.pa ?? p.ca + 10) + 2));
          p.scoutFogLevel = 2;
          p.youthScratched = true;
          p.youthScratchPct = 100;
          p.paEstMin = p.pa;
          p.paEstMax = p.pa;
          p.isAcademy = true;
          h.recruitPlayer(p);
          return { ok: true, summary: t('mem.tsubasa_cup.r2_a', { name: p.name, role: p.role, ca: p.ca, pa: p.pa }) };
        }
        if (choice === 'B') {
          h.addClubFunds(45);
          h.addMeta(2);
          return { ok: true, summary: t('mem.tsubasa_cup.r2_b', { amt: formatAmount(45) }) };
        }
        for (const p of ctx.club.squad) {
          if (p.age <= 23) {
            p.attributes.passing = clampAttr(p.attributes.passing + 1);
            p.attributes.shooting = clampAttr(p.attributes.shooting + 1);
            p.attributes.pace = clampAttr(p.attributes.pace + 1);
            p.ca = Math.min(p.pa ?? p.ca, computeWeightedCA(p.role, p.attributes));
          }
          p.fitness = Math.min(100, (p.fitness ?? 100) + 15);
        }
        return { ok: true, summary: t('mem.tsubasa_cup.r2_c') };
      }
      if (choice === 'A') {
        const amt20 = formatAmount(20);
        if (!h.spendClubFunds(20)) return { ok: false, summary: '', reason: t('mem.err.no_funds', { amt: amt20 }) };
        mem.stage = 1;
        mem.cooldownRounds = 3;
        return { ok: true, summary: t('mem.tsubasa_cup.r1_a', { amt: amt20 }) };
      }
      if (choice === 'B') {
        h.addMeta(2);
        for (const p of ctx.club.squad) {
          p.formationFamiliarity = p.formationFamiliarity ?? {};
          p.formationFamiliarity[ctx.club.formation] = Math.min(100, (p.formationFamiliarity[ctx.club.formation] ?? 65) + 6);
        }
        mem.cooldownRounds = 5;
        return { ok: true, summary: t('mem.tsubasa_cup.r1_b') };
      }
      h.addClubFunds(18);
      mem.cooldownRounds = 5;
      return { ok: true, summary: t('mem.tsubasa_cup.r1_c', { amt: formatAmount(18) }) };
    },
  },

  // 8. 《博斯曼酒吧的神秘经纪人》 T7+
  {
    id: 'mem_bosman_bar',
    get title() { return t('mem.bosman_bar.title'); },
    tierMin: 1,
    tierMax: 7,
    rarity: 'epic',
    artId: 'reward_delayed_tag',
    build: (_ctx, _mem) => ({
      eventId: 'mem_bosman_bar',
      title: t('mem.bosman_bar.title'),
      stage: 1,
      stageBadge: t('mem.bosman_bar.s1_badge'),
      artId: 'reward_delayed_tag',
      narrative: t('mem.bosman_bar.s1_nar'),
      choices: [
        { key: 'A', label: t('mem.bosman_bar.s1_a_lbl'), effectText: t('mem.bosman_bar.s1_a_eff') },
        { key: 'B', label: t('mem.bosman_bar.s1_b_lbl'), effectText: t('mem.bosman_bar.s1_b_eff', { amt: formatAmount(65) }) },
        { key: 'C', label: t('mem.bosman_bar.s1_c_lbl'), effectText: t('mem.bosman_bar.s1_c_eff', { amt: formatAmount(25) }) },
      ],
    }),
    resolve: (ctx, mem, choice, h) => {
      mem.cooldownRounds = 5;
      if (choice === 'A') {
        ctx.state.postMatchExtraPicks = (ctx.state.postMatchExtraPicks ?? 0) + 1;
        h.addDelayedTag({
          id: `tag_bosman_pick2_${ctx.round}`,
          label: t('mem.bosman_bar.r1_a_tag_lbl'),
          desc: t('mem.bosman_bar.r1_a_tag_desc'),
          trigger: 'extra_pick_next',
          remainingMatches: 1,
          reward: { extraPicks: 1 },
        });
        return { ok: true, summary: t('mem.bosman_bar.r1_a') };
      }
      if (choice === 'B') {
        const amt65 = formatAmount(65);
        h.addDelayedTag({
          id: `tag_bosman_ws2_${ctx.round}`,
          label: t('mem.bosman_bar.r1_b_tag_lbl'),
          desc: t('mem.bosman_bar.r1_b_tag_desc', { amt: amt65 }),
          trigger: 'win_streak_2',
          remainingMatches: 3,
          progress: 0,
          targetCount: 2,
          reward: {
            fundsDelta: 65,
            metaDelta: 4,
            newsHeadline: t('mem.bosman_bar.r1_b_news_h', { amt: amt65 }),
            newsSummary: t('mem.bosman_bar.r1_b_news_s'),
          },
        });
        return { ok: true, summary: t('mem.bosman_bar.r1_b', { amt: amt65 }) };
      }
      h.addClubFunds(25);
      h.addScoutIntel(30);
      return { ok: true, summary: t('mem.bosman_bar.r1_c', { amt: formatAmount(25) }) };
    },
  },

  // 9. 《温格的 4000 万零 1 镑》 T5+
  {
    id: 'mem_wenger_40m1',
    get title() { return t('mem.wenger_40m1.title'); },
    tierMin: 1,
    tierMax: 5,
    rarity: 'rare',
    artId: 'event_black_shop_scout',
    build: (ctx, mem) => {
      const amt1 = formatAmount(1);
      if (mem && mem.stage === 1) {
        return {
          eventId: 'mem_wenger_40m1',
          title: t('mem.wenger_40m1.s2_title'),
          stage: 2,
          stageBadge: t('mem.wenger_40m1.s2_badge'),
          artId: 'event_black_shop_scout',
          memoryBanner: t('mem.wenger_40m1.s2_banner', { amt: amt1 }),
          narrative: t('mem.wenger_40m1.s2_nar'),
          choices: [
            { key: 'A', label: t('mem.wenger_40m1.s2_a_lbl'), effectText: t('mem.wenger_40m1.s2_a_eff', { amt: formatAmount(20) }) },
            { key: 'B', label: t('mem.wenger_40m1.s2_b_lbl'), effectText: t('mem.wenger_40m1.s2_b_eff', { amt: formatAmount(45) }) },
            { key: 'C', label: t('mem.wenger_40m1.s2_c_lbl'), effectText: t('mem.wenger_40m1.s2_c_eff') },
          ],
        };
      }
      return {
        eventId: 'mem_wenger_40m1',
        title: t('mem.wenger_40m1.title'),
        stage: 1,
        stageBadge: t('mem.wenger_40m1.s1_badge'),
        artId: 'event_black_shop_scout',
        narrative: t('mem.wenger_40m1.s1_nar', { amt: amt1 }),
        choices: [
          {
            key: 'A',
            label: t('mem.wenger_40m1.s1_a_lbl', { amt: amt1 }),
            costText: t('mem.wenger_40m1.s1_a_cost', { amt: amt1 }),
            effectText: t('mem.wenger_40m1.s1_a_eff', { amt: formatAmount(45) }),
            requireFunds: 1,
            disabledReason: ctx.funds < 1 ? t('mem.err.no_funds', { amt: amt1 }) : undefined,
          },
          { key: 'B', label: t('mem.wenger_40m1.s1_b_lbl'), effectText: t('mem.wenger_40m1.s1_b_eff') },
          { key: 'C', label: t('mem.wenger_40m1.s1_c_lbl'), effectText: t('mem.wenger_40m1.s1_c_eff') },
        ],
      };
    },
    resolve: (ctx, mem, choice, h) => {
      if (mem.stage === 1) {
        mem.stage = 2;
        mem.completed = true;
        mem.cooldownRounds = 8;
        if (choice === 'A') {
          if (Math.random() < 0.65) {
            const tierBase = 38 + (7 - Math.max(1, Math.min(7, ctx.tier))) * 6;
            const p = generateShuffleSet(1, tierBase + 8, tierBase + 16)[0];
            p.isNewSigning = true;
            h.recruitPlayer(p);
            h.pushEventNews(
              t('mem.wenger_40m1.r2_a_news_h', { amt: formatAmount(1), name: p.name }),
              t('mem.wenger_40m1.r2_a_news_s', { club: getClubDisplayName(ctx.club), ca: p.ca }),
              t('mem.wenger_40m1.r2_a_news_b', { name: p.name }),
              t('mem.wenger_40m1.r2_a_news_tag')
            );
            return { ok: true, summary: t('mem.wenger_40m1.r2_a_win', { name: p.name, role: p.role, ca: p.ca }) };
          }
          h.addClubFunds(20);
          return { ok: true, summary: t('mem.wenger_40m1.r2_a_fail', { amt: formatAmount(20) }) };
        }
        if (choice === 'B') {
          h.addClubFunds(45);
          h.addMeta(2);
          return { ok: true, summary: t('mem.wenger_40m1.r2_b', { amt: formatAmount(45) }) };
        }
        h.addScoutIntel(65);
        h.addPrepActions(1);
        return { ok: true, summary: t('mem.wenger_40m1.r2_c') };
      }
      if (choice === 'A') {
        const amt1 = formatAmount(1);
        if (!h.spendClubFunds(1)) return { ok: false, summary: '', reason: t('mem.err.no_funds', { amt: amt1 }) };
        mem.stage = 1;
        mem.cooldownRounds = 3;
        return { ok: true, summary: t('mem.wenger_40m1.r1_a', { amt: amt1 }) };
      }
      if (choice === 'B') {
        h.addScoutIntel(40);
        h.addMeta(2);
        mem.cooldownRounds = 5;
        return { ok: true, summary: t('mem.wenger_40m1.r1_b') };
      }
      for (const p of ctx.club.squad) {
        p.fitness = Math.min(100, (p.fitness ?? 100) + 15);
        p.formationFamiliarity = p.formationFamiliarity ?? {};
        p.formationFamiliarity[ctx.club.formation] = Math.min(100, (p.formationFamiliarity[ctx.club.formation] ?? 65) + 6);
      }
      mem.cooldownRounds = 5;
      return { ok: true, summary: t('mem.wenger_40m1.r1_c') };
    },
  },

  // 10. 《午夜 23:59 的传真机》 T5+
  {
    id: 'mem_fax_machine',
    get title() { return t('mem.fax_machine.title'); },
    tierMin: 1,
    tierMax: 5,
    rarity: 'epic',
    artId: 'event_fax_machine',
    build: (_ctx, mem) => {
      if (mem && mem.stage === 1) {
        return {
          eventId: 'mem_fax_machine',
          title: t('mem.fax_machine.s2_title'),
          stage: 2,
          stageBadge: t('mem.fax_machine.s2_badge'),
          artId: 'event_fax_machine',
          memoryBanner: t('mem.fax_machine.s2_banner'),
          narrative: t('mem.fax_machine.s2_nar'),
          choices: [
            { key: 'A', label: t('mem.fax_machine.s2_a_lbl'), effectText: t('mem.fax_machine.s2_a_eff', { amt: formatAmount(45) }) },
            { key: 'B', label: t('mem.fax_machine.s2_b_lbl'), effectText: t('mem.fax_machine.s2_b_eff', { amt: formatAmount(30) }) },
            { key: 'C', label: t('mem.fax_machine.s2_c_lbl'), effectText: t('mem.fax_machine.s2_c_eff', { amt: formatAmount(60) }) },
          ],
        };
      }
      return {
        eventId: 'mem_fax_machine',
        title: t('mem.fax_machine.title'),
        stage: 1,
        stageBadge: t('mem.fax_machine.s1_badge'),
        artId: 'event_fax_machine',
        narrative: t('mem.fax_machine.s1_nar'),
        choices: [
          {
            key: 'A',
            label: t('mem.fax_machine.s1_a_lbl'),
            costText: t('mem.fax_machine.s1_a_cost'),
            effectText: t('mem.fax_machine.s1_a_eff', { amt: formatAmount(45) }),
          },
          { key: 'B', label: t('mem.fax_machine.s1_b_lbl'), effectText: t('mem.fax_machine.s1_b_eff', { amt: formatAmount(25) }) },
          { key: 'C', label: t('mem.fax_machine.s1_c_lbl'), effectText: t('mem.fax_machine.s1_c_eff') },
        ],
      };
    },
    resolve: (ctx, mem, choice, h) => {
      if (mem.stage === 1) {
        mem.stage = 2;
        mem.completed = true;
        mem.cooldownRounds = 8;
        h.pushEventNews(
          t('mem.fax_machine.r2_news_h'),
          t('mem.fax_machine.r2_news_s', { club: getClubDisplayName(ctx.club) }),
          t('mem.fax_machine.r2_news_b'),
          t('mem.fax_machine.r2_news_tag')
        );
        if (choice === 'A') {
          h.addClubFunds(45);
          const enchMsg = h.grantRandomEnchant();
          return { ok: true, summary: t('mem.fax_machine.r2_a', { amt: formatAmount(45), msg: enchMsg }) };
        }
        if (choice === 'B') {
          h.addClubFunds(30);
          const fusMsg = h.grantBorrowedFusion();
          return { ok: true, summary: t('mem.fax_machine.r2_b', { amt: formatAmount(30), msg: fusMsg }) };
        }
        h.addClubFunds(60);
        h.addMeta(3);
        return { ok: true, summary: t('mem.fax_machine.r2_c', { amt: formatAmount(60) }) };
      }
      if (choice === 'A') {
        mem.stage = 1;
        mem.cooldownRounds = 3;
        if (ctx.state.interMatchPrep) {
          ctx.state.interMatchPrep.nextMatchBuff = {
            ...(ctx.state.interMatchPrep.nextMatchBuff ?? {}),
            composureBonus: (ctx.state.interMatchPrep.nextMatchBuff?.composureBonus ?? 0) - 2,
            note: t('mem.fax_machine.r1_a_note'),
          };
        }
        return { ok: true, summary: t('mem.fax_machine.r1_a') };
      }
      if (choice === 'B') {
        h.addClubFunds(25);
        for (const p of ctx.club.squad) p.fitness = Math.min(100, (p.fitness ?? 100) + 12);
        mem.cooldownRounds = 5;
        return { ok: true, summary: t('mem.fax_machine.r1_b', { amt: formatAmount(25) }) };
      }
      h.addPrepActions(1);
      h.addMeta(2);
      mem.cooldownRounds = 5;
      return { ok: true, summary: t('mem.fax_machine.r1_c') };
    },
  },

  // 11. 《葡超“黑店”球探合伙信》 T5+
  {
    id: 'mem_black_shop_scout',
    get title() { return t('mem.black_shop_scout.title'); },
    tierMin: 1,
    tierMax: 5,
    rarity: 'rare',
    artId: 'event_black_shop_scout',
    build: (ctx, mem) => {
      if (mem && mem.stage >= 1) {
        const isGold = mem.stage >= 2;
        const cashOut = isGold ? 115 : 65;
        const amtCash = formatAmount(cashOut);
        return {
          eventId: 'mem_black_shop_scout',
          title: isGold ? t('mem.black_shop_scout.s2_title_gold') : t('mem.black_shop_scout.s2_title_std'),
          stage: mem.stage + 1,
          stageBadge: isGold ? t('mem.black_shop_scout.s2_badge_gold') : t('mem.black_shop_scout.s2_badge_std'),
          artId: 'event_black_shop_scout',
          memoryBanner: t('mem.black_shop_scout.s2_banner', { amt: amtCash }),
          narrative: isGold ? t('mem.black_shop_scout.s2_nar_gold') : t('mem.black_shop_scout.s2_nar_std', { amt: formatAmount(65) }),
          choices: [
            { key: 'A', label: t('mem.black_shop_scout.s2_a_lbl', { amt: amtCash }), effectText: t('mem.black_shop_scout.s2_a_eff', { amt: amtCash }) },
            { key: 'B', label: t('mem.black_shop_scout.s2_b_lbl'), effectText: t('mem.black_shop_scout.s2_b_eff', { ca: isGold ? 7 : 4 }) },
            {
              key: 'C',
              label: isGold ? t('mem.black_shop_scout.s2_c_lbl_gold') : t('mem.black_shop_scout.s2_c_lbl_std'),
              effectText: isGold
                ? t('mem.black_shop_scout.s2_c_eff_gold', { amt: formatAmount(80) })
                : t('mem.black_shop_scout.s2_c_eff_std', { amt: formatAmount(115) }),
            },
          ],
        };
      }
      const amt25 = formatAmount(25);
      return {
        eventId: 'mem_black_shop_scout',
        title: t('mem.black_shop_scout.title'),
        stage: 1,
        stageBadge: t('mem.black_shop_scout.s1_badge'),
        artId: 'event_black_shop_scout',
        narrative: t('mem.black_shop_scout.s1_nar', { amt: amt25 }),
        choices: [
          {
            key: 'A',
            label: t('mem.black_shop_scout.s1_a_lbl', { amt: amt25 }),
            costText: t('mem.black_shop_scout.s1_a_cost', { amt: amt25 }),
            effectText: t('mem.black_shop_scout.s1_a_eff', { min: formatAmount(65), max: formatAmount(115) }),
            requireFunds: 25,
            disabledReason: ctx.funds < 25 ? t('mem.err.no_funds', { amt: amt25 }) : undefined,
          },
          { key: 'B', label: t('mem.black_shop_scout.s1_b_lbl'), effectText: t('mem.black_shop_scout.s1_b_eff') },
          { key: 'C', label: t('mem.black_shop_scout.s1_c_lbl'), effectText: t('mem.black_shop_scout.s1_c_eff', { amt: formatAmount(20) }) },
        ],
      };
    },
    resolve: (ctx, mem, choice, h) => {
      if (mem.stage >= 1) {
        const isGold = mem.stage >= 2;
        const cashOut = isGold ? 115 : 65;
        if (choice === 'A') {
          h.addClubFunds(cashOut);
          h.addMeta(2);
          mem.stage = 0;
          mem.cooldownRounds = 7;
          return { ok: true, summary: t('mem.black_shop_scout.r2_a', { amt: formatAmount(cashOut) }) };
        }
        if (choice === 'B') {
          const tierBase = 38 + (7 - Math.max(1, Math.min(7, ctx.tier))) * 6;
          const p = generateShuffleSet(1, tierBase + (isGold ? 7 : 4), tierBase + (isGold ? 14 : 10))[0];
          p.age = 20;
          p.pa = Math.min(96, Math.max(p.pa ?? p.ca + 10, p.ca + 12));
          p.isNewSigning = true;
          h.recruitPlayer(p);
          mem.stage = 0;
          mem.cooldownRounds = 7;
          return { ok: true, summary: t('mem.black_shop_scout.r2_b', { name: p.name, role: p.role, ca: p.ca, pa: p.pa }) };
        }
        if (isGold) {
          h.addClubFunds(80);
          h.addPrepActions(2);
          h.addMeta(3);
          mem.stage = 0;
          mem.cooldownRounds = 7;
          return { ok: true, summary: t('mem.black_shop_scout.r2_c_gold', { amt: formatAmount(80) }) };
        }
        mem.stage = 2;
        mem.cooldownRounds = 3;
        h.addMeta(1);
        return { ok: true, summary: t('mem.black_shop_scout.r2_c_std', { amt: formatAmount(115) }) };
      }
      if (choice === 'A') {
        const amt25 = formatAmount(25);
        if (!h.spendClubFunds(25)) return { ok: false, summary: '', reason: t('mem.err.no_funds', { amt: amt25 }) };
        mem.stage = 1;
        mem.cooldownRounds = 3;
        return { ok: true, summary: t('mem.black_shop_scout.r1_a', { amt: amt25 }) };
      }
      if (choice === 'B') {
        h.addScoutIntel(45);
        h.addMeta(2);
        mem.cooldownRounds = 5;
        return { ok: true, summary: t('mem.black_shop_scout.r1_b') };
      }
      h.addClubFunds(20);
      mem.cooldownRounds = 5;
      return { ok: true, summary: t('mem.black_shop_scout.r1_c', { amt: formatAmount(20) }) };
    },
  },

  // 12. 《金元时代的“欠薪白条”》 T5–T3
  {
    id: 'mem_unpaid_iou',
    get title() { return t('mem.unpaid_iou.title'); },
    tierMin: 3,
    tierMax: 5,
    rarity: 'rare',
    artId: 'event_credit_union',
    build: (ctx, mem) => {
      const amt25 = formatAmount(25);
      if (mem && mem.stage === 1) {
        return {
          eventId: 'mem_unpaid_iou',
          title: t('mem.unpaid_iou.s2_title'),
          stage: 2,
          stageBadge: t('mem.unpaid_iou.s2_badge'),
          artId: 'event_credit_union',
          memoryBanner: t('mem.unpaid_iou.s2_banner', { amt: amt25 }),
          narrative: t('mem.unpaid_iou.s2_nar'),
          choices: [
            { key: 'A', label: t('mem.unpaid_iou.s2_a_lbl'), effectText: t('mem.unpaid_iou.s2_a_eff') },
            { key: 'B', label: t('mem.unpaid_iou.s2_b_lbl'), effectText: t('mem.unpaid_iou.s2_b_eff', { amt: formatAmount(55) }) },
            { key: 'C', label: t('mem.unpaid_iou.s2_c_lbl'), effectText: t('mem.unpaid_iou.s2_c_eff') },
          ],
        };
      }
      return {
        eventId: 'mem_unpaid_iou',
        title: t('mem.unpaid_iou.title'),
        stage: 1,
        stageBadge: t('mem.unpaid_iou.s1_badge'),
        artId: 'event_credit_union',
        narrative: t('mem.unpaid_iou.s1_nar', { amt: amt25 }),
        choices: [
          {
            key: 'A',
            label: t('mem.unpaid_iou.s1_a_lbl', { amt: amt25 }),
            costText: t('mem.unpaid_iou.s1_a_cost', { amt: amt25 }),
            effectText: t('mem.unpaid_iou.s1_a_eff', { amt: formatAmount(55) }),
            requireFunds: 25,
            disabledReason: ctx.funds < 25 ? t('mem.err.no_funds', { amt: amt25 }) : undefined,
          },
          { key: 'B', label: t('mem.unpaid_iou.s1_b_lbl'), effectText: t('mem.unpaid_iou.s1_b_eff') },
          { key: 'C', label: t('mem.unpaid_iou.s1_c_lbl'), effectText: t('mem.unpaid_iou.s1_c_eff') },
        ],
      };
    },
    resolve: (ctx, mem, choice, h) => {
      if (mem.stage === 1) {
        mem.stage = 2;
        mem.completed = true;
        mem.cooldownRounds = 8;
        if (choice === 'A') {
          const tierBase = 38 + (7 - Math.max(1, Math.min(7, ctx.tier))) * 6;
          const p = generateShuffleSet(1, tierBase + 6, tierBase + 13)[0];
          p.isNewSigning = true;
          h.recruitPlayer(p);
          return { ok: true, summary: t('mem.unpaid_iou.r2_a', { name: p.name, role: p.role, ca: p.ca }) };
        }
        if (choice === 'B') {
          h.addClubFunds(55);
          h.addMeta(1);
          return { ok: true, summary: t('mem.unpaid_iou.r2_b', { amt: formatAmount(55) }) };
        }
        for (const p of ctx.club.squad) {
          p.fitness = 100;
          p.strainWarning = false;
          p.attributes.stamina = clampAttr(p.attributes.stamina + 1);
          p.ca = Math.min(p.pa ?? p.ca, computeWeightedCA(p.role, p.attributes));
        }
        return { ok: true, summary: t('mem.unpaid_iou.r2_c') };
      }
      if (choice === 'A') {
        const amt25 = formatAmount(25);
        if (!h.spendClubFunds(25)) return { ok: false, summary: '', reason: t('mem.err.no_funds', { amt: amt25 }) };
        mem.stage = 1;
        mem.cooldownRounds = 3;
        return { ok: true, summary: t('mem.unpaid_iou.r1_a', { amt: amt25 }) };
      }
      if (choice === 'B') {
        for (const p of ctx.club.squad) {
          p.fitness = 100;
          p.strainWarning = false;
        }
        mem.cooldownRounds = 5;
        return { ok: true, summary: t('mem.unpaid_iou.r1_b') };
      }
      h.addScoutIntel(35);
      h.addMeta(2);
      mem.cooldownRounds = 5;
      return { ok: true, summary: t('mem.unpaid_iou.r1_c') };
    },
  },

  // 13. 《VAR 小黑屋“体毛越位”》 T5+
  {
    id: 'mem_var_offside',
    get title() { return t('mem.var_offside.title'); },
    tierMin: 1,
    tierMax: 5,
    rarity: 'common',
    artId: 'event_var_room',
    build: (ctx, mem) => {
      if (mem && mem.stage === 1) {
        return {
          eventId: 'mem_var_offside',
          title: t('mem.var_offside.s2_title'),
          stage: 2,
          stageBadge: t('mem.var_offside.s2_badge'),
          artId: 'event_var_room',
          memoryBanner: t('mem.var_offside.s2_banner'),
          narrative: t('mem.var_offside.s2_nar'),
          choices: [
            { key: 'A', label: t('mem.var_offside.s2_a_lbl'), effectText: t('mem.var_offside.s2_a_eff') },
            { key: 'B', label: t('mem.var_offside.s2_b_lbl'), effectText: t('mem.var_offside.s2_b_eff', { amt: formatAmount(35) }) },
            { key: 'C', label: t('mem.var_offside.s2_c_lbl'), effectText: t('mem.var_offside.s2_c_eff') },
          ],
        };
      }
      return {
        eventId: 'mem_var_offside',
        title: t('mem.var_offside.title'),
        stage: 1,
        stageBadge: t('mem.var_offside.s1_badge'),
        artId: 'event_var_room',
        narrative: t('mem.var_offside.s1_nar'),
        choices: [
          {
            key: 'A',
            label: t('mem.var_offside.s1_a_lbl'),
            costText: t('mem.var_offside.s1_a_cost'),
            effectText: t('mem.var_offside.s1_a_eff', { amt: formatAmount(35) }),
            requirePrepActions: 1,
            disabledReason: ctx.prepActionsLeft < 1 ? t('mem.err.no_prep') : undefined,
          },
          { key: 'B', label: t('mem.var_offside.s1_b_lbl'), effectText: t('mem.var_offside.s1_b_eff', { amt: formatAmount(25) }) },
          { key: 'C', label: t('mem.var_offside.s1_c_lbl'), effectText: t('mem.var_offside.s1_c_eff') },
        ],
      };
    },
    resolve: (ctx, mem, choice, h) => {
      if (mem.stage === 1) {
        mem.stage = 2;
        mem.completed = true;
        mem.cooldownRounds = 7;
        if (choice === 'A') {
          if (ctx.state.interMatchPrep) {
            ctx.state.interMatchPrep.nextMatchBuff = {
              ...(ctx.state.interMatchPrep.nextMatchBuff ?? {}),
              composureBonus: (ctx.state.interMatchPrep.nextMatchBuff?.composureBonus ?? 0) + 4,
              shootingBonus: (ctx.state.interMatchPrep.nextMatchBuff?.shootingBonus ?? 0) + 3,
              note: t('mem.var_offside.r2_a_note'),
            };
          }
          return { ok: true, summary: t('mem.var_offside.r2_a') };
        }
        if (choice === 'B') {
          h.addClubFunds(35);
          h.addMeta(1);
          return { ok: true, summary: t('mem.var_offside.r2_b', { amt: formatAmount(35) }) };
        }
        h.addScoutIntel(50);
        h.addPrepActions(1);
        return { ok: true, summary: t('mem.var_offside.r2_c') };
      }
      if (choice === 'A') {
        if (ctx.prepActionsLeft < 1) return { ok: false, summary: '', reason: t('mem.err.no_prep') };
        h.addPrepActions(-1);
        mem.stage = 1;
        mem.cooldownRounds = 3;
        return { ok: true, summary: t('mem.var_offside.r1_a') };
      }
      if (choice === 'B') {
        h.addClubFunds(25);
        mem.cooldownRounds = 5;
        return { ok: true, summary: t('mem.var_offside.r1_b', { amt: formatAmount(25) }) };
      }
      for (const p of ctx.club.squad) {
        if (['ST', 'LW', 'RW'].includes(p.role)) {
          addTempAttr(p, 'var_pace', t('mem.var_offside.r1_c_buff_p'), 'pace', 2, 3);
          addTempAttr(p, 'var_pos', t('mem.var_offside.r1_c_buff_pos'), 'positioning', 2, 3);
        }
      }
      mem.cooldownRounds = 5;
      return { ok: true, summary: t('mem.var_offside.r1_c') };
    },
  },

  // 14. 《克洛普的“碎眼镜与重金属”》 T5+
  {
    id: 'mem_klopp_glasses',
    get title() { return t('mem.klopp_glasses.title'); },
    tierMin: 1,
    tierMax: 5,
    rarity: 'rare',
    artId: 'event_hairdryer',
    build: (_ctx, mem) => {
      if (mem && mem.stage === 1) {
        return {
          eventId: 'mem_klopp_glasses',
          title: t('mem.klopp_glasses.s2_title'),
          stage: 2,
          stageBadge: t('mem.klopp_glasses.s2_badge'),
          artId: 'event_hairdryer',
          memoryBanner: t('mem.klopp_glasses.s2_banner'),
          narrative: t('mem.klopp_glasses.s2_nar'),
          choices: [
            { key: 'A', label: t('mem.klopp_glasses.s2_a_lbl'), effectText: t('mem.klopp_glasses.s2_a_eff') },
            { key: 'B', label: t('mem.klopp_glasses.s2_b_lbl'), effectText: t('mem.klopp_glasses.s2_b_eff', { amt: formatAmount(40) }) },
            { key: 'C', label: t('mem.klopp_glasses.s2_c_lbl'), effectText: t('mem.klopp_glasses.s2_c_eff') },
          ],
        };
      }
      return {
        eventId: 'mem_klopp_glasses',
        title: t('mem.klopp_glasses.title'),
        stage: 1,
        stageBadge: t('mem.klopp_glasses.s1_badge'),
        artId: 'event_hairdryer',
        narrative: t('mem.klopp_glasses.s1_nar'),
        choices: [
          { key: 'A', label: t('mem.klopp_glasses.s1_a_lbl'), effectText: t('mem.klopp_glasses.s1_a_eff') },
          { key: 'B', label: t('mem.klopp_glasses.s1_b_lbl'), effectText: t('mem.klopp_glasses.s1_b_eff', { amt: formatAmount(35) }) },
          { key: 'C', label: t('mem.klopp_glasses.s1_c_lbl'), effectText: t('mem.klopp_glasses.s1_c_eff') },
        ],
      };
    },
    resolve: (ctx, mem, choice, h) => {
      if (mem.stage === 1) {
        mem.stage = 2;
        mem.completed = true;
        mem.cooldownRounds = 8;
        if (choice === 'A') {
          for (const p of ctx.club.squad) {
            p.fitness = 100;
            p.strainWarning = false;
          }
          const msg = h.grantRelicOrUpgrade(['hairdryer', 'clutch_clock', 'super_bench'], true);
          return { ok: true, summary: t('mem.klopp_glasses.r2_a', { msg }) };
        }
        if (choice === 'B') {
          h.addClubFunds(40);
          h.addMeta(2);
          return { ok: true, summary: t('mem.klopp_glasses.r2_b', { amt: formatAmount(40) }) };
        }
        for (const p of ctx.club.squad) {
          p.formationFamiliarity = p.formationFamiliarity ?? {};
          p.formationFamiliarity[ctx.club.formation] = Math.min(100, (p.formationFamiliarity[ctx.club.formation] ?? 65) + 10);
          addTempAttr(p, 'klopp_rock_p', t('mem.klopp_glasses.r2_c_buff_p'), 'pace', 2, 3);
          addTempAttr(p, 'klopp_rock_s', t('mem.klopp_glasses.r2_c_buff_s'), 'shooting', 2, 3);
        }
        return { ok: true, summary: t('mem.klopp_glasses.r2_c') };
      }
      if (choice === 'A') {
        for (const p of ctx.club.squad) addTempAttr(p, 'klopp_tape_pace', t('mem.klopp_glasses.r1_a_buff'), 'pace', 2, 3);
        mem.stage = 1;
        mem.cooldownRounds = 3;
        return { ok: true, summary: t('mem.klopp_glasses.r1_a') };
      }
      if (choice === 'B') {
        h.addClubFunds(35);
        mem.cooldownRounds = 5;
        return { ok: true, summary: t('mem.klopp_glasses.r1_b', { amt: formatAmount(35) }) };
      }
      h.addScoutIntel(35);
      h.addMeta(2);
      mem.cooldownRounds = 5;
      return { ok: true, summary: t('mem.klopp_glasses.r1_c') };
    },
  },

  // 15. 《瓜帅的欧冠“无锋阵整活”》 T3+
  {
    id: 'mem_pep_falsenine',
    get title() { return t('mem.pep_falsenine.title'); },
    tierMin: 1,
    tierMax: 3,
    rarity: 'epic',
    artId: 'event_bus_tactics',
    build: (_ctx, mem) => {
      const survived = (mem?.flags ?? []).includes('pep_unbeaten');
      if (mem && mem.stage === 1) {
        return {
          eventId: 'mem_pep_falsenine',
          title: t('mem.pep_falsenine.s2_title'),
          stage: 2,
          stageBadge: survived ? t('mem.pep_falsenine.s2_badge_ok') : t('mem.pep_falsenine.s2_badge_no'),
          artId: 'event_bus_tactics',
          memoryBanner: survived ? t('mem.pep_falsenine.s2_banner_ok') : t('mem.pep_falsenine.s2_banner_no'),
          narrative: survived ? t('mem.pep_falsenine.s2_nar_ok') : t('mem.pep_falsenine.s2_nar_no'),
          choices: survived
            ? [
                { key: 'A', label: t('mem.pep_falsenine.s2_ok_a_lbl'), effectText: t('mem.pep_falsenine.s2_ok_a_eff') },
                { key: 'B', label: t('mem.pep_falsenine.s2_ok_b_lbl'), effectText: t('mem.pep_falsenine.s2_ok_b_eff', { amt: formatAmount(55) }) },
                { key: 'C', label: t('mem.pep_falsenine.s2_ok_c_lbl'), effectText: t('mem.pep_falsenine.s2_ok_c_eff', { trait: tTrait(TRAIT_ID.METRONOME) }) },
              ]
            : [
                { key: 'A', label: t('mem.pep_falsenine.s2_no_a_lbl'), effectText: t('mem.pep_falsenine.s2_no_a_eff') },
                { key: 'B', label: t('mem.pep_falsenine.s2_no_b_lbl'), effectText: t('mem.pep_falsenine.s2_no_b_eff') },
                { key: 'C', label: t('mem.pep_falsenine.s2_no_c_lbl'), effectText: t('mem.pep_falsenine.s2_no_c_eff', { amt: formatAmount(30) }) },
              ],
        };
      }
      return {
        eventId: 'mem_pep_falsenine',
        title: t('mem.pep_falsenine.title'),
        stage: 1,
        stageBadge: t('mem.pep_falsenine.s1_badge'),
        artId: 'event_bus_tactics',
        narrative: t('mem.pep_falsenine.s1_nar'),
        choices: [
          {
            key: 'A',
            label: t('mem.pep_falsenine.s1_a_lbl'),
            costText: t('mem.pep_falsenine.s1_a_cost'),
            effectText: t('mem.pep_falsenine.s1_a_eff'),
          },
          { key: 'B', label: t('mem.pep_falsenine.s1_b_lbl'), effectText: t('mem.pep_falsenine.s1_b_eff') },
          { key: 'C', label: t('mem.pep_falsenine.s1_c_lbl'), effectText: t('mem.pep_falsenine.s1_c_eff') },
        ],
      };
    },
    resolve: (ctx, mem, choice, h) => {
      const survived = (mem.flags ?? []).includes('pep_unbeaten');
      if (mem.stage === 1) {
        mem.stage = 2;
        mem.completed = true;
        mem.cooldownRounds = 8;
        if (survived) {
          if (choice === 'A') {
            for (const p of ctx.club.squad) {
              p.attributes.passing = clampAttr(p.attributes.passing + 1);
              p.ca = Math.min(p.pa ?? p.ca, computeWeightedCA(p.role, p.attributes));
            }
            const ocMsg = h.grantRandomOverclock();
            return { ok: true, summary: t('mem.pep_falsenine.r2_ok_a', { msg: ocMsg }) };
          }
          if (choice === 'B') {
            h.addClubFunds(55);
            h.addMeta(4);
            return { ok: true, summary: t('mem.pep_falsenine.r2_ok_b', { amt: formatAmount(55) }) };
          }
          const mid = ctx.club.squad.find(p => ['CM', 'CAM', 'CDM'].includes(p.role)) ?? pickStarPlayer(ctx.club);
          addTempTrait(mid, TRAIT_ID.METRONOME, 'gold', 5);
          for (const p of ctx.club.squad) {
            p.formationFamiliarity = p.formationFamiliarity ?? {};
            p.formationFamiliarity[ctx.club.formation] = Math.min(100, (p.formationFamiliarity[ctx.club.formation] ?? 65) + 15);
          }
          return { ok: true, summary: t('mem.pep_falsenine.r2_ok_c', { name: mid.name, trait: tTrait(TRAIT_ID.METRONOME) }) };
        }
        if (choice === 'A') {
          for (const p of ctx.club.squad) {
            p.formationFamiliarity = p.formationFamiliarity ?? {};
            p.formationFamiliarity[ctx.club.formation] = Math.min(100, (p.formationFamiliarity[ctx.club.formation] ?? 65) + 8);
          }
          h.addMeta(2);
          return { ok: true, summary: t('mem.pep_falsenine.r2_no_a') };
        }
        if (choice === 'B') {
          for (const p of ctx.club.squad) {
            if (['ST', 'LW', 'RW'].includes(p.role)) addTempAttr(p, 'pep_fix_shoot', t('mem.pep_falsenine.r2_no_b_buff'), 'shooting', 3, 3);
          }
          return { ok: true, summary: t('mem.pep_falsenine.r2_no_b') };
        }
        h.addClubFunds(30);
        return { ok: true, summary: t('mem.pep_falsenine.r2_no_c', { amt: formatAmount(30) }) };
      }
      if (choice === 'A') {
        mem.stage = 1;
        mem.flags = [];
        mem.cooldownRounds = 2;
        if (ctx.state.interMatchPrep) {
          ctx.state.interMatchPrep.nextMatchBuff = {
            ...(ctx.state.interMatchPrep.nextMatchBuff ?? {}),
            shootingBonus: (ctx.state.interMatchPrep.nextMatchBuff?.shootingBonus ?? 0) - 2,
            note: t('mem.pep_falsenine.r1_a_note'),
          };
        }
        h.addDelayedTag({
          id: `tag_pep_unbeaten_${ctx.round}`,
          label: t('mem.pep_falsenine.r1_a_tag_lbl'),
          desc: t('mem.pep_falsenine.r1_a_tag_desc'),
          trigger: 'unbeaten_next',
          remainingMatches: 1,
          linkedEventId: 'mem_pep_falsenine',
          reward: { memoryFlag: 'pep_unbeaten' },
        });
        return { ok: true, summary: t('mem.pep_falsenine.r1_a') };
      }
      if (choice === 'B') {
        if (ctx.state.interMatchPrep) {
          ctx.state.interMatchPrep.nextMatchBuff = {
            ...(ctx.state.interMatchPrep.nextMatchBuff ?? {}),
            passingBonus: (ctx.state.interMatchPrep.nextMatchBuff?.passingBonus ?? 0) + 3,
            note: t('mem.pep_falsenine.r1_b_note'),
          };
        }
        for (const p of ctx.club.squad) {
          p.formationFamiliarity = p.formationFamiliarity ?? {};
          p.formationFamiliarity[ctx.club.formation] = Math.min(100, (p.formationFamiliarity[ctx.club.formation] ?? 65) + 6);
        }
        mem.cooldownRounds = 5;
        return { ok: true, summary: t('mem.pep_falsenine.r1_b') };
      }
      h.addPrepActions(1);
      h.addMeta(2);
      mem.cooldownRounds = 5;
      return { ok: true, summary: t('mem.pep_falsenine.r1_c') };
    },
  },

  // 16. 《伊斯坦布尔中场更衣室》 T3+
  {
    id: 'mem_istanbul_halftime',
    get title() { return t('mem.istanbul_halftime.title'); },
    tierMin: 1,
    tierMax: 3,
    rarity: 'epic',
    artId: 'event_hairdryer',
    build: (_ctx, _mem) => ({
      eventId: 'mem_istanbul_halftime',
      title: t('mem.istanbul_halftime.title'),
      stage: 1,
      stageBadge: t('mem.istanbul_halftime.s1_badge'),
      artId: 'event_hairdryer',
      narrative: t('mem.istanbul_halftime.s1_nar'),
      choices: [
        { key: 'A', label: t('mem.istanbul_halftime.s1_a_lbl'), effectText: t('mem.istanbul_halftime.s1_a_eff', { amt: formatAmount(45) }) },
        { key: 'B', label: t('mem.istanbul_halftime.s1_b_lbl'), effectText: t('mem.istanbul_halftime.s1_b_eff') },
        { key: 'C', label: t('mem.istanbul_halftime.s1_c_lbl'), effectText: t('mem.istanbul_halftime.s1_c_eff', { amt: formatAmount(40) }) },
      ],
    }),
    resolve: (ctx, mem, choice, h) => {
      mem.cooldownRounds = 6;
      const star = pickStarPlayer(ctx.club);
      if (choice === 'A') {
        const amt45 = formatAmount(45);
        h.addDelayedTag({
          id: `tag_istanbul_ws2_${ctx.round}`,
          label: t('mem.istanbul_halftime.r1_a_tag_lbl'),
          desc: t('mem.istanbul_halftime.r1_a_tag_desc', { amt: amt45 }),
          trigger: 'win_streak_2',
          remainingMatches: 3,
          progress: 0,
          targetCount: 2,
          targetPlayerId: star.id,
          reward: {
            fundsDelta: 45,
            metaDelta: 3,
            grantTempGoldTrait: { trait: TRAIT_ID.COMEBACK_KING, rounds: 4 },
            newsHeadline: t('mem.istanbul_halftime.r1_a_news_h'),
            newsSummary: t('mem.istanbul_halftime.r1_a_news_s', {
              name: star.name,
              trait: tTrait(TRAIT_ID.COMEBACK_KING),
              amt: amt45,
            }),
          },
        });
        return { ok: true, summary: t('mem.istanbul_halftime.r1_a', { name: star.name, amt: amt45 }) };
      }
      if (choice === 'B') {
        for (const p of ctx.club.squad) {
          addTempAttr(p, 'ist_def', t('mem.istanbul_halftime.r1_b_buff_d'), 'defending', 2, 3);
          addTempAttr(p, 'ist_comp', t('mem.istanbul_halftime.r1_b_buff_c'), 'composure', 2, 3);
        }
        h.addPrepActions(1);
        return { ok: true, summary: t('mem.istanbul_halftime.r1_b') };
      }
      h.addClubFunds(40);
      for (const p of ctx.club.squad) p.morale = 'high';
      return { ok: true, summary: t('mem.istanbul_halftime.r1_c', { amt: formatAmount(40) }) };
    },
  },

  // 17. 《南美天才的“午夜派对”》 T3+
  {
    id: 'mem_midnight_party',
    get title() { return t('mem.midnight_party.title'); },
    tierMin: 1,
    tierMax: 3,
    rarity: 'rare',
    artId: 'event_tv_studio',
    build: (ctx, mem) => {
      const talent = pickYouthOrTalent(ctx.club, mem);
      const scored = (mem?.flags ?? []).includes('party_scored');
      if (mem && mem.stage === 1) {
        const amt20 = formatAmount(20);
        return {
          eventId: 'mem_midnight_party',
          title: scored ? t('mem.midnight_party.s2_title_ok') : t('mem.midnight_party.s2_title_no'),
          stage: 2,
          stageBadge: scored ? t('mem.midnight_party.s2_badge_ok') : t('mem.midnight_party.s2_badge_no'),
          artId: 'event_tv_studio',
          memoryBanner: scored
            ? t('mem.midnight_party.s2_banner_ok', { name: talent.name })
            : t('mem.midnight_party.s2_banner_no', { name: talent.name }),
          targetPlayerId: talent.id,
          targetPlayerName: talent.name,
          narrative: scored
            ? t('mem.midnight_party.s2_nar_ok', { name: talent.name })
            : t('mem.midnight_party.s2_nar_no', { name: talent.name }),
          choices: scored
            ? [
                {
                  key: 'A',
                  label: t('mem.midnight_party.s2_ok_a_lbl', { name: talent.name }),
                  effectText: t('mem.midnight_party.s2_ok_a_eff', { name: talent.name, trait: tTrait(TRAIT_ID.FOX_IN_BOX) }),
                },
                { key: 'B', label: t('mem.midnight_party.s2_ok_b_lbl'), effectText: t('mem.midnight_party.s2_ok_b_eff', { amt: formatAmount(45) }) },
                { key: 'C', label: t('mem.midnight_party.s2_ok_c_lbl'), effectText: t('mem.midnight_party.s2_ok_c_eff') },
              ]
            : [
                {
                  key: 'A',
                  label: t('mem.midnight_party.s2_no_a_lbl', { amt: amt20 }),
                  costText: t('mem.midnight_party.s2_no_a_cost', { amt: amt20 }),
                  effectText: t('mem.midnight_party.s2_no_a_eff'),
                  requireFunds: 20,
                  disabledReason: ctx.funds < 20 ? t('mem.err.no_funds', { amt: amt20 }) : undefined,
                },
                { key: 'B', label: t('mem.midnight_party.s2_no_b_lbl'), effectText: t('mem.midnight_party.s2_no_b_eff', { amt: formatAmount(15) }) },
                { key: 'C', label: t('mem.midnight_party.s2_no_c_lbl'), effectText: t('mem.midnight_party.s2_no_c_eff', { name: talent.name }) },
              ],
        };
      }
      return {
        eventId: 'mem_midnight_party',
        title: t('mem.midnight_party.title'),
        stage: 1,
        stageBadge: t('mem.midnight_party.s1_badge'),
        artId: 'event_tv_studio',
        targetPlayerId: talent.id,
        targetPlayerName: talent.name,
        narrative: t('mem.midnight_party.s1_nar', { name: talent.name }),
        choices: [
          {
            key: 'A',
            label: t('mem.midnight_party.s1_a_lbl', { name: talent.name }),
            costText: t('mem.midnight_party.s1_a_cost', { name: talent.name }),
            effectText: t('mem.midnight_party.s1_a_eff'),
          },
          { key: 'B', label: t('mem.midnight_party.s1_b_lbl'), effectText: t('mem.midnight_party.s1_b_eff') },
          { key: 'C', label: t('mem.midnight_party.s1_c_lbl'), effectText: t('mem.midnight_party.s1_c_eff', { amt: formatAmount(25) }) },
        ],
      };
    },
    resolve: (ctx, mem, choice, h) => {
      const talent = pickYouthOrTalent(ctx.club, mem);
      const scored = (mem.flags ?? []).includes('party_scored');
      if (mem.stage === 1) {
        mem.stage = 2;
        mem.completed = true;
        mem.cooldownRounds = 8;
        if (scored) {
          if (choice === 'A') {
            talent.silverTraits = talent.silverTraits ?? [];
            talent.traits = talent.traits ?? [];
            if (!talent.silverTraits.includes(TRAIT_ID.FOX_IN_BOX) && !(talent.goldTraits ?? []).includes(TRAIT_ID.FOX_IN_BOX)) {
              talent.silverTraits.push(TRAIT_ID.FOX_IN_BOX);
              if (!talent.traits.includes(TRAIT_ID.FOX_IN_BOX)) talent.traits.push(TRAIT_ID.FOX_IN_BOX);
            } else {
              addTempTrait(talent, TRAIT_ID.FOX_IN_BOX, 'gold', 5);
            }
            talent.attributes.dribbling = clampAttr(talent.attributes.dribbling + 1);
            talent.ca = Math.min(talent.pa ?? talent.ca, computeWeightedCA(talent.role, talent.attributes));
            return { ok: true, summary: t('mem.midnight_party.r2_ok_a', { name: talent.name, trait: tTrait(TRAIT_ID.FOX_IN_BOX) }) };
          }
          if (choice === 'B') {
            h.addClubFunds(45);
            h.addMeta(2);
            return { ok: true, summary: t('mem.midnight_party.r2_ok_b', { amt: formatAmount(45) }) };
          }
          for (const p of ctx.club.squad) {
            addTempAttr(p, 'party_drib', t('mem.midnight_party.r2_ok_c_buff_d'), 'dribbling', 2, 3);
            addTempAttr(p, 'party_pass', t('mem.midnight_party.r2_ok_c_buff_p'), 'passing', 2, 3);
          }
          return { ok: true, summary: t('mem.midnight_party.r2_ok_c') };
        }
        if (choice === 'A') {
          const amt20 = formatAmount(20);
          if (!h.spendClubFunds(20)) return { ok: false, summary: '', reason: t('mem.err.no_funds', { amt: amt20 }) };
          h.addMeta(2);
          return { ok: true, summary: t('mem.midnight_party.r2_no_a', { amt: amt20 }) };
        }
        if (choice === 'B') {
          h.addClubFunds(15);
          talent.morale = 'low';
          return { ok: true, summary: t('mem.midnight_party.r2_no_b', { amt: formatAmount(15), name: talent.name }) };
        }
        talent.morale = 'high';
        h.addPrepActions(-1);
        return { ok: true, summary: t('mem.midnight_party.r2_no_c', { name: talent.name }) };
      }
      if (choice === 'A') {
        addTempAttr(talent, 'party_shoot', t('mem.midnight_party.r1_a_buff_s'), 'shooting', 4, 3);
        addTempAttr(talent, 'party_drib', t('mem.midnight_party.r1_a_buff_d'), 'dribbling', 4, 3);
        talent.fitness = Math.max(40, (talent.fitness ?? 100) - 15);
        mem.stage = 1;
        mem.targetPlayerId = talent.id;
        mem.targetPlayerName = talent.name;
        mem.flags = [];
        mem.cooldownRounds = 3;
        h.addDelayedTag({
          id: `tag_party_goal_${ctx.round}`,
          label: t('mem.midnight_party.r1_a_tag_lbl', { name: talent.name }),
          desc: t('mem.midnight_party.r1_a_tag_desc', { name: talent.name }),
          trigger: 'player_goal_within',
          remainingMatches: 3,
          targetPlayerId: talent.id,
          linkedEventId: 'mem_midnight_party',
          reward: { memoryFlag: 'party_scored' },
        });
        return { ok: true, summary: t('mem.midnight_party.r1_a', { name: talent.name }) };
      }
      if (choice === 'B') {
        for (const p of ctx.club.squad) p.fitness = Math.min(100, (p.fitness ?? 100) + 15);
        mem.cooldownRounds = 5;
        return { ok: true, summary: t('mem.midnight_party.r1_b') };
      }
      h.addClubFunds(25);
      for (const p of ctx.club.squad) p.morale = 'high';
      mem.cooldownRounds = 5;
      return { ok: true, summary: t('mem.midnight_party.r1_c', { amt: formatAmount(25) }) };
    },
  },

  // 18. 《“玄学”欧冠 DNA 护身符》 T3+
  {
    id: 'mem_ucl_dna_charm',
    get title() { return t('mem.ucl_dna_charm.title'); },
    tierMin: 1,
    tierMax: 3,
    rarity: 'epic',
    artId: 'reward_delayed_tag',
    build: (_ctx, _mem) => ({
      eventId: 'mem_ucl_dna_charm',
      title: t('mem.ucl_dna_charm.title'),
      stage: 1,
      stageBadge: t('mem.ucl_dna_charm.s1_badge'),
      artId: 'reward_delayed_tag',
      narrative: t('mem.ucl_dna_charm.s1_nar'),
      choices: [
        { key: 'A', label: t('mem.ucl_dna_charm.s1_a_lbl'), effectText: t('mem.ucl_dna_charm.s1_a_eff') },
        { key: 'B', label: t('mem.ucl_dna_charm.s1_b_lbl'), effectText: t('mem.ucl_dna_charm.s1_b_eff', { amt: formatAmount(45) }) },
        { key: 'C', label: t('mem.ucl_dna_charm.s1_c_lbl'), effectText: t('mem.ucl_dna_charm.s1_c_eff') },
      ],
    }),
    resolve: (ctx, mem, choice, h) => {
      mem.cooldownRounds = 6;
      if (choice === 'A') {
        h.addDelayedTag({
          id: `tag_ucl_dna_${ctx.round}`,
          label: t('mem.ucl_dna_charm.r1_a_tag_lbl'),
          desc: t('mem.ucl_dna_charm.r1_a_tag_desc'),
          trigger: 'unbeaten_after_min80',
          remainingMatches: 2,
          progress: 0,
          targetCount: 2,
          reward: {
            grantRelicUpgrade: true,
            grantEnchant: true,
            newsHeadline: t('mem.ucl_dna_charm.r1_a_news_h'),
            newsSummary: t('mem.ucl_dna_charm.r1_a_news_s'),
          },
        });
        return { ok: true, summary: t('mem.ucl_dna_charm.r1_a') };
      }
      if (choice === 'B') {
        h.addClubFunds(45);
        return { ok: true, summary: t('mem.ucl_dna_charm.r1_b', { amt: formatAmount(45) }) };
      }
      h.addMeta(3);
      if (ctx.state.interMatchPrep) {
        ctx.state.interMatchPrep.nextMatchBuff = {
          ...(ctx.state.interMatchPrep.nextMatchBuff ?? {}),
          composureBonus: (ctx.state.interMatchPrep.nextMatchBuff?.composureBonus ?? 0) + 4,
          note: t('mem.ucl_dna_charm.r1_c_note'),
        };
      }
      return { ok: true, summary: t('mem.ucl_dna_charm.r1_c') };
    },
  },

  // 19. 《意甲“神秘电话”的试探》 T3+
  {
    id: 'mem_seriea_call',
    get title() { return t('mem.seriea_call.title'); },
    tierMin: 1,
    tierMax: 3,
    rarity: 'epic',
    artId: 'reward_scout_intel',
    build: (_ctx, mem) => {
      if (mem && mem.stage === 1) {
        return {
          eventId: 'mem_seriea_call',
          title: t('mem.seriea_call.s2_title'),
          stage: 2,
          stageBadge: t('mem.seriea_call.s2_badge'),
          artId: 'reward_scout_intel',
          memoryBanner: t('mem.seriea_call.s2_banner'),
          narrative: t('mem.seriea_call.s2_nar'),
          choices: [
            { key: 'A', label: t('mem.seriea_call.s2_a_lbl'), effectText: t('mem.seriea_call.s2_a_eff', { amt: formatAmount(55) }) },
            { key: 'B', label: t('mem.seriea_call.s2_b_lbl'), effectText: t('mem.seriea_call.s2_b_eff') },
            { key: 'C', label: t('mem.seriea_call.s2_c_lbl'), effectText: t('mem.seriea_call.s2_c_eff') },
          ],
        };
      }
      return {
        eventId: 'mem_seriea_call',
        title: t('mem.seriea_call.title'),
        stage: 1,
        stageBadge: t('mem.seriea_call.s1_badge'),
        artId: 'reward_scout_intel',
        narrative: t('mem.seriea_call.s1_nar'),
        choices: [
          { key: 'A', label: t('mem.seriea_call.s1_a_lbl'), effectText: t('mem.seriea_call.s1_a_eff', { amt: formatAmount(55) }) },
          { key: 'B', label: t('mem.seriea_call.s1_b_lbl'), effectText: t('mem.seriea_call.s1_b_eff') },
          { key: 'C', label: t('mem.seriea_call.s1_c_lbl'), effectText: t('mem.seriea_call.s1_c_eff') },
        ],
      };
    },
    resolve: (ctx, mem, choice, h) => {
      if (mem.stage === 1) {
        mem.stage = 2;
        mem.completed = true;
        mem.cooldownRounds = 9;
        h.pushEventNews(
          t('mem.seriea_call.r2_news_h'),
          t('mem.seriea_call.r2_news_s', { club: getClubDisplayName(ctx.club) }),
          t('mem.seriea_call.r2_news_b'),
          t('mem.seriea_call.r2_news_tag')
        );
        if (choice === 'A') {
          h.addClubFunds(55);
          h.addMeta(3);
          return { ok: true, summary: t('mem.seriea_call.r2_a', { amt: formatAmount(55) }) };
        }
        if (choice === 'B') {
          h.addScoutIntel(75);
          h.addPrepActions(2);
          return { ok: true, summary: t('mem.seriea_call.r2_b') };
        }
        for (const p of ctx.club.squad) {
          p.attributes.composure = clampAttr(p.attributes.composure + 1);
          p.morale = 'high';
          p.ca = Math.min(p.pa ?? p.ca, computeWeightedCA(p.role, p.attributes));
        }
        return { ok: true, summary: t('mem.seriea_call.r2_c') };
      }
      if (choice === 'A') {
        mem.stage = 1;
        mem.cooldownRounds = 3;
        return { ok: true, summary: t('mem.seriea_call.r1_a') };
      }
      if (choice === 'B') {
        h.addScoutIntel(50);
        h.addPrepActions(1);
        mem.cooldownRounds = 6;
        return { ok: true, summary: t('mem.seriea_call.r1_b') };
      }
      for (const p of ctx.club.squad) p.morale = 'high';
      if (ctx.state.interMatchPrep) {
        ctx.state.interMatchPrep.nextMatchBuff = {
          ...(ctx.state.interMatchPrep.nextMatchBuff ?? {}),
          defendingBonus: (ctx.state.interMatchPrep.nextMatchBuff?.defendingBonus ?? 0) + 3,
          composureBonus: (ctx.state.interMatchPrep.nextMatchBuff?.composureBonus ?? 0) + 3,
          note: t('mem.seriea_call.r1_c_note'),
        };
      }
      mem.cooldownRounds = 6;
      return { ok: true, summary: t('mem.seriea_call.r1_c') };
    },
  },

  // 20. 《传奇教父的泛黄战术本》 T3+（极低概率天胡彩蛋）
  {
    id: 'mem_godfather_notebook',
    get title() { return t('mem.godfather_notebook.title'); },
    tierMin: 1,
    tierMax: 3,
    rarity: 'epic',
    artId: 'event_godfather_notebook',
    weight: 0.14,
    build: (_ctx, _mem) => ({
      eventId: 'mem_godfather_notebook',
      title: t('mem.godfather_notebook.title'),
      stage: 1,
      stageBadge: t('mem.godfather_notebook.s1_badge'),
      artId: 'event_godfather_notebook',
      memoryBanner: t('mem.godfather_notebook.s1_banner'),
      narrative: t('mem.godfather_notebook.s1_nar'),
      choices: [
        { key: 'A', label: t('mem.godfather_notebook.s1_a_lbl'), effectText: t('mem.godfather_notebook.s1_a_eff') },
        { key: 'B', label: t('mem.godfather_notebook.s1_b_lbl'), effectText: t('mem.godfather_notebook.s1_b_eff') },
        { key: 'C', label: t('mem.godfather_notebook.s1_c_lbl'), effectText: t('mem.godfather_notebook.s1_c_eff', { amt: formatAmount(80) }) },
      ],
    }),
    resolve: (_ctx, mem, choice, h) => {
      mem.completed = true;
      mem.cooldownRounds = 16;
      h.pushEventNews(
        t('mem.godfather_notebook.r1_news_h'),
        t('mem.godfather_notebook.r1_news_s'),
        t('mem.godfather_notebook.r1_news_b'),
        t('mem.godfather_notebook.r1_news_tag')
      );
      if (choice === 'A') {
        const oc = h.grantRandomOverclock();
        const ov = h.grantRandomSkillOverload();
        return { ok: true, summary: t('mem.godfather_notebook.r1_a', { oc, ov }) };
      }
      if (choice === 'B') {
        const rel = h.grantRelicOrUpgrade(['board_expand', 'comeback_gene', 'clutch_clock', 'rich_budget'], true);
        h.addMeta(5);
        return { ok: true, summary: t('mem.godfather_notebook.r1_b', { rel }) };
      }
      h.addClubFunds(80);
      h.addMeta(2);
      return { ok: true, summary: t('mem.godfather_notebook.r1_c', { amt: formatAmount(80) }) };
    },
  },
];

export const MEMORY_EVENT_MAP: Record<string, MemoryEventDef> = Object.fromEntries(
  MEMORY_EVENTS.map(e => [e.id, e])
);

/**
 * 抽取 1 张跨轮次 A/B/C 记忆事件卡（优先召回已处于待复遇阶段且冷却结束的事件链）
 */
export function rollMemoryEventOption(
  ctx: MemoryEventGenContext,
  targetRarity: 'common' | 'rare' | 'epic'
): PostMatchRewardOption | null {
  const memMap = ctx.state.eventMemory ?? {};
  const recentSet = new Set(ctx.recentMemoryEventIds ?? []);

  // 1. 检查是否有“已开启待复遇”且过了冷却的记忆事件（高权重优先复遇，保证跨轮次爽感闭环）
  const activeFollowups = MEMORY_EVENTS.filter(ev => {
    const rec = memMap[ev.id];
    if (!rec || rec.completed || rec.stage < 1) return false;
    if ((rec.cooldownRounds ?? 0) > 0) return false;
    if (recentSet.has(ev.id)) return false;
    return true;
  });

  if (activeFollowups.length > 0 && Math.random() < 0.72) {
    const picked = activeFollowups[Math.floor(Math.random() * activeFollowups.length)];
    const rec = memMap[picked.id];
    const spec = picked.build(ctx, rec);
    return {
      id: `pm_mem_${picked.id}_r${ctx.round}`,
      category: 'memory_event',
      pillar: 'risk',
      title: spec.title,
      subtitle: spec.memoryBanner
        ? t('mem.roll.subtitle_banner', { banner: spec.memoryBanner })
        : t('mem.roll.subtitle_stage', { badge: spec.stageBadge }),
      rarity: picked.rarity === 'common' && targetRarity !== 'common' ? targetRarity : picked.rarity,
      artHint: picked.artId,
      interactiveEvent: spec,
    };
  }

  // 2. 否则按当前联赛等级开放池抽取新事件
  const eligible = MEMORY_EVENTS.filter(ev => {
    if (ctx.tier < ev.tierMin || ctx.tier > ev.tierMax) return false;
    const rec = memMap[ev.id];
    if (rec?.completed && ev.id !== 'mem_credit_union' && ev.id !== 'mem_black_shop_scout') return false;
    if ((rec?.cooldownRounds ?? 0) > 0) return false;
    if (recentSet.has(ev.id)) return false;
    return true;
  });

  if (eligible.length === 0) return null;

  const weighted = eligible.map(ev => {
    let w = ev.weight ?? 1.0;
    if (ev.rarity === targetRarity) w *= 2.2;
    else if (targetRarity === 'common' && ev.rarity === 'epic') w *= 0.15;
    else if (targetRarity === 'epic' && ev.rarity === 'common') w *= 0.4;
    return { ev, score: w * (0.5 + Math.random()) };
  });
  weighted.sort((a, b) => b.score - a.score);
  const picked = weighted[0].ev;
  const rec = memMap[picked.id];
  const spec = picked.build(ctx, rec);

  return {
    id: `pm_mem_${picked.id}_r${ctx.round}`,
    category: 'memory_event',
    pillar: 'risk',
    title: spec.title,
    subtitle: t('mem.roll.subtitle_archive', { badge: spec.stageBadge }),
    rarity: targetRarity,
    artHint: picked.artId,
    interactiveEvent: spec,
  };
}

/**
 * 结算 A/B/C 记忆事件选择并持久化更新 LeagueSaveState.eventMemory
 */
export function resolveMemoryEventChoice(
  ctx: MemoryEventGenContext,
  eventId: string,
  choiceKey: 'A' | 'B' | 'C',
  helpers: MemoryEventResolveHelpers
): { ok: boolean; summary: string; reason?: string } {
  const def = MEMORY_EVENT_MAP[eventId];
  if (!def) return { ok: false, summary: '', reason: t('mem.err.not_found') };

  ctx.state.eventMemory = ctx.state.eventMemory ?? {};
  const mem: EventMemoryRecord = ctx.state.eventMemory[eventId] ?? {
    eventId,
    stage: 0,
    flags: [],
  };

  const res = def.resolve(ctx, mem, choiceKey, helpers);
  if (!res.ok) return res;

  mem.lastSeenRound = ctx.round;
  mem.lastSeenSeason = ctx.season;
  ctx.state.eventMemory[eventId] = mem;
  ctx.state.recentMemoryEventIds = [...(ctx.state.recentMemoryEventIds ?? []), eventId].slice(-6);
  return res;
}
