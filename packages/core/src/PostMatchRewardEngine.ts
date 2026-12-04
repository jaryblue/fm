/**
 * @fm-league/core - 赛后一步到位 3 选 1 发牌引擎 (V6 定型版)
 * - 7 级联赛概率阶梯 + 80% 同稀有度 / 20% 2R1E + 焦点轮上浮 + 危机轮保底 Rare+ 救火
 * - 三大互不重复支柱（战术构筑 / 球队养成或俱乐部运营 / 风险博弈与跨轮次记忆事件）
 * - 里程碑轮（原 Re-Draft 轮次）自动融合为【赛季词条 / 王牌新援 / V6 核心突破】
 */

import { FORMATIONS } from '../../engine/src/formations';
import { TRAIT_ID } from '../../engine/src/traitIds';
import { PlayerAttributes, PlayerInput } from '../../engine/src/types';
import { formatAmount, t, tTrait, tTraitDesc } from './i18n';
import {
  generateDynamicContractOption,
  getRoundCadence,
  rollMemoryEventOption,
  rollTieredGambleOptions,
  type MemoryEventGenContext,
} from './PostMatchEvents';
import { clampPlayerPAForTier, generateShuffleSet, getTierProgressionCaps } from './PlayerPool';
import { createReDraftOffer } from './ShuffleDraft';
import { buildSeasonStoryChapterOption } from './StoryEvents';
import {
  DelayedRewardTag,
  LeagueClub,
  LeagueSaveState,
  MetaLevels,
  PostMatchRewardOption,
  PostMatchRoundCadence,
} from './types';
import {
  getMaxRelicLevelForTier,
  getRelicDescAtLevel,
  getRelicLevel,
  getV6TierCaps,
  V6_ACTIVE_SKILL_MAP,
  V6_DIRECTIVE_ENCHANTS,
  V6_DIRECTIVE_MAP,
  V6_FUSION_KEYSTONES,
  V6_RELICS,
  type V6AstrolabeState,
  type V6DirectiveEnchantId,
  type V6RelicId,
  type V6RelicLevel,
  type V6SatelliteKey,
  type V6SeasonRogueState,
} from './v6';

export type RewardRarity = 'common' | 'rare' | 'epic';

export interface DealPostMatchContext {
  state: LeagueSaveState;
  club: LeagueClub;
  ast: V6AstrolabeState;
  rogue: V6SeasonRogueState;
  metaLevels: MetaLevels;
  tier: number;
  bestTier: number;
  round: number;
  season: number;
  won: boolean;
  winlessStreak: number;
  isMilestone: boolean;
  funds: number;
  prepActionsLeft: number;
}

const SINGLE_ATTRS: Array<{ attr: keyof PlayerAttributes; readonly label: string }> = [
  { attr: 'shooting', get label() { return t('pmr.attr.shooting'); } },
  { attr: 'pace', get label() { return t('pmr.attr.pace'); } },
  { attr: 'passing', get label() { return t('pmr.attr.passing'); } },
  { attr: 'defending', get label() { return t('pmr.attr.defending'); } },
  { attr: 'dribbling', get label() { return t('pmr.attr.dribbling'); } },
  { attr: 'stamina', get label() { return t('pmr.attr.stamina'); } },
  { attr: 'composure', get label() { return t('pmr.attr.composure'); } },
  { attr: 'positioning', get label() { return t('pmr.attr.positioning'); } },
];

const LINE_DEFS: Array<{ line: 'GK' | 'DEF' | 'MID' | 'ATT'; readonly lineLabel: string; attr: keyof PlayerAttributes; readonly attrLabel: string }> = [
  { line: 'ATT', get lineLabel() { return t('pmr.line.ATT'); }, attr: 'shooting', get attrLabel() { return t('pmr.attr_short.shooting'); } },
  { line: 'ATT', get lineLabel() { return t('pmr.line.ATT'); }, attr: 'pace', get attrLabel() { return t('pmr.attr_short.pace'); } },
  { line: 'MID', get lineLabel() { return t('pmr.line.MID'); }, attr: 'passing', get attrLabel() { return t('pmr.attr_short.passing'); } },
  { line: 'MID', get lineLabel() { return t('pmr.line.MID'); }, attr: 'stamina', get attrLabel() { return t('pmr.attr_short.stamina'); } },
  { line: 'DEF', get lineLabel() { return t('pmr.line.DEF'); }, attr: 'defending', get attrLabel() { return t('pmr.attr_short.defending'); } },
  { line: 'GK', get lineLabel() { return t('pmr.line.GK'); }, attr: 'goalkeeping', get attrLabel() { return t('pmr.attr_short.goalkeeping'); } },
];

const SILVER_TRAIT_POOL = [
  { trait: TRAIT_ID.LONG_SHOT, get desc() { return tTraitDesc(TRAIT_ID.LONG_SHOT); } },
  { trait: TRAIT_ID.KILLER_PASS, get desc() { return tTraitDesc(TRAIT_ID.KILLER_PASS); } },
  { trait: TRAIT_ID.FOX_IN_BOX, get desc() { return tTraitDesc(TRAIT_ID.FOX_IN_BOX); } },
  { trait: TRAIT_ID.SLIDE_TACKLE, get desc() { return tTraitDesc(TRAIT_ID.SLIDE_TACKLE); } },
  { trait: TRAIT_ID.RELENTLESS, get desc() { return tTraitDesc(TRAIT_ID.RELENTLESS); } },
  { trait: TRAIT_ID.WHIPPED_CROSS, get desc() { return tTraitDesc(TRAIT_ID.WHIPPED_CROSS); } },
  { trait: TRAIT_ID.METRONOME, get desc() { return tTraitDesc(TRAIT_ID.METRONOME); } },
];

function pickOne<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** 根据当前阵型推断最稀缺的目标位置（供定向位置改造使用） */
export function computeFormationNeededRoles(club: LeagueClub): Array<PlayerInput['role']> {
  const slots = FORMATIONS[club.formation] ?? FORMATIONS['4-3-3'];
  const needed = new Set<PlayerInput['role']>();
  for (const sl of slots) {
    if (sl.role !== 'GK') needed.add(sl.role);
  }
  return Array.from(needed);
}

/** 按 7 级联赛概率阶梯抽取基准稀有度 */
function rollBaseRarity(tier: number, cadence: PostMatchRoundCadence): RewardRarity {
  const r = Math.random() * 100;
  let base: RewardRarity;
  if (tier >= 6) {
    // T7–T6: Common 58% / Rare 35% / Epic 7%
    base = r < 58 ? 'common' : r < 93 ? 'rare' : 'epic';
  } else if (tier >= 3) {
    // T5–T3: Common 36% / Rare 47% / Epic 17%
    base = r < 36 ? 'common' : r < 83 ? 'rare' : 'epic';
  } else {
    // T2–T1: Common 16% / Rare 48% / Epic 36%
    base = r < 16 ? 'common' : r < 64 ? 'rare' : 'epic';
  }
  if (cadence === 'focus') {
    if (base === 'common') return 'rare';
    if (base === 'rare' && Math.random() < 0.65) return 'epic';
  }
  if (cadence === 'crisis' && base === 'common') {
    return 'rare';
  }
  return base;
}

/** 决定本轮 3 个槽位的稀有度组合：80% 严格同稀有度，20% 2 Rare + 1 Epic 博弈 */
function rollThreeSlotRarities(tier: number, cadence: PostMatchRoundCadence): [RewardRarity, RewardRarity, RewardRarity] {
  if (Math.random() < 0.2) {
    return ['rare', 'rare', 'epic'];
  }
  const r = rollBaseRarity(tier, cadence);
  return [r, r, r];
}

// ==================== 支柱 1：V6 战术构筑 + 延迟标签 ====================

function buildV6BuildOption(ctx: DealPostMatchContext, rarity: RewardRarity, uid: string): PostMatchRewardOption {
  const { ast, rogue, tier, bestTier, round } = ctx;
  const activePoolIds = Array.from(
    new Set([
      ...ast.checkpointPools.s1,
      ...ast.checkpointPools.s2,
      ...ast.checkpointPools.s3,
      ...ast.checkpointPools.s4,
      ...ast.unlockedDirectives,
    ])
  ).filter(id => !!V6_DIRECTIVE_MAP[id]);

  // Common：手牌临时附魔 (3轮) / 单个卫星临时激活 (3轮)
  if (rarity === 'common') {
    const dirId = pickOne(activePoolIds);
    const dir = dirId ? V6_DIRECTIVE_MAP[dirId] : undefined;
    if (dir && Math.random() < 0.52) {
      const enchIds: V6DirectiveEnchantId[] = ['long_duration', 'lead_fortress', 'trail_frenzy', 'cd_charge', 'minus_cost'];
      const eId = pickOne(enchIds);
      const ench = V6_DIRECTIVE_ENCHANTS[eId];
      return {
        id: `pm_b_tench_${uid}`,
        category: 'craft_card',
        pillar: 'build',
        title: t('pmr.tench.title', { dir: dir.name, ench: ench.name }),
        subtitle: t('pmr.tench.sub', { tag: ench.shortTag }),
        rarity: 'common',
        v6RogueReward: {
          kind: 'temp_enchant',
          targetId: dir.id,
          enchantId: eId,
          durationRounds: 3,
          metaBonus: 1,
          badge: t('pmr.tench.badge'),
          description: t('pmr.tench.desc', { desc: ench.desc }),
        },
      };
    }
    if (dir) {
      const unlockedSats = new Set(ast.directiveSatellites[dir.id] ?? []);
      const missingSats = (['A', 'B', 'C'] as V6SatelliteKey[]).filter(k => !unlockedSats.has(k));
      const satKey = missingSats.length > 0 ? pickOne(missingSats) : 'B';
      const satDef = dir.satellites[satKey];
      return {
        id: `pm_b_tsat_${uid}`,
        category: 'craft_card',
        pillar: 'build',
        title: t('pmr.tsat.title', { dir: dir.name, sat: satKey }),
        subtitle: t('pmr.tsat.sub', { sat: satKey, desc: satDef.desc }),
        rarity: 'common',
        v6RogueReward: {
          kind: 'temp_satellite',
          targetId: dir.id,
          satelliteKey: satKey,
          durationRounds: 3,
          metaBonus: 1,
          badge: t('pmr.tsat.badge', { sat: satKey }),
          description: satDef.desc,
        },
      };
    }
  }

  // Rare：赛季圣物 Lv.1 / 圣物升星 Lv.1→2 / 整季暗金附魔 / 延迟标签（单倍）
  if (rarity === 'rare') {
    const roll = Math.random();
    const maxRelics = getV6TierCaps(bestTier).maxRelics;
    const maxRelicLv = getMaxRelicLevelForTier(tier);
    const allRelicIds = Object.keys(V6_RELICS) as V6RelicId[];
    const availNew = allRelicIds.filter(rid => {
      if (rogue.seasonRelics.includes(rid)) return false;
      if (V6_RELICS[rid].rarity === 'mythic') return false;
      return true;
    });
    const upgradable = rogue.seasonRelics.filter(rid => getRelicLevel(rogue, rid) < Math.min(2, maxRelicLv));

    if (roll < 0.36 && (upgradable.length > 0 || (rogue.seasonRelics.length < maxRelics && availNew.length > 0))) {
      if (upgradable.length > 0 && (rogue.seasonRelics.length >= maxRelics || Math.random() < 0.45)) {
        const rid = pickOne(upgradable);
        const curLv = getRelicLevel(rogue, rid);
        const nextLv = Math.min(maxRelicLv, curLv + 1) as V6RelicLevel;
        const relic = V6_RELICS[rid];
        const desc = getRelicDescAtLevel(rid, nextLv);
        return {
          id: `pm_b_relup_${rid}_${uid}`,
          category: 'craft_card',
          pillar: 'build',
          title: t('pmr.relup.title', { relic: relic.name, nextLv }),
          subtitle: t('pmr.relup.sub', { desc, curLv, nextLv }),
          rarity: 'rare',
          v6RogueReward: {
            kind: 'relic',
            relicId: rid,
            relicLevel: nextLv,
            isRelicUpgrade: true,
            metaBonus: 1,
            badge: t('pmr.relup.badge', { nextLv }),
            description: desc,
          },
        };
      }
      if (availNew.length > 0) {
        const rid = pickOne(availNew);
        const relic = V6_RELICS[rid];
        const desc = getRelicDescAtLevel(rid, 1);
        return {
          id: `pm_b_rel_${rid}_${uid}`,
          category: 'craft_card',
          pillar: 'build',
          title: t('pmr.rel.title', { relic: relic.name }),
          subtitle: t('pmr.rel.sub', { desc, cur: rogue.seasonRelics.length + 1, max: maxRelics }),
          rarity: 'rare',
          v6RogueReward: {
            kind: 'relic',
            relicId: rid,
            relicLevel: 1,
            isRelicUpgrade: false,
            metaBonus: 1,
            badge: t('pmr.rel.badge'),
            description: desc,
          },
        };
      }
    }

    if (roll < 0.78 && activePoolIds.length > 0) {
      const unenchanted = activePoolIds.filter(did => !rogue.directiveEnchants[did]);
      const dirId = pickOne(unenchanted.length > 0 ? unenchanted : activePoolIds);
      const dir = V6_DIRECTIVE_MAP[dirId];
      const eId = pickOne(Object.keys(V6_DIRECTIVE_ENCHANTS) as V6DirectiveEnchantId[]);
      const ench = V6_DIRECTIVE_ENCHANTS[eId];
      return {
        id: `pm_b_ench_${dir.id}_${uid}`,
        category: 'craft_card',
        pillar: 'build',
        title: t('pmr.ench.title', { dir: dir.name, ench: ench.name }),
        subtitle: t('pmr.ench.sub', { desc: ench.desc }),
        rarity: 'rare',
        v6RogueReward: {
          kind: 'enchant',
          targetId: dir.id,
          enchantId: eId,
          metaBonus: 1,
          badge: t('pmr.ench.badge'),
          description: ench.desc,
        },
      };
    }

    // 延迟标签（单倍）
    const bonusAmtStr = formatAmount(45);
    const tag: DelayedRewardTag = {
      id: `tag_win_bonus_${round}_${uid}`,
      label: t('pmr.tag_win.label'),
      desc: t('pmr.tag_win.desc', { amt: bonusAmtStr }),
      trigger: 'next_win_double',
      remainingMatches: 1,
      reward: { fundsDelta: 45, metaDelta: 3 },
    };
    return {
      id: `pm_b_tag_${uid}`,
      category: 'delayed_tag',
      pillar: 'build',
      title: t('pmr.tag_win.title'),
      subtitle: t('pmr.tag_win.sub', { amt: bonusAmtStr }),
      rarity: 'rare',
      artHint: 'reward_delayed_tag',
      delayedTagReward: tag,
    };
  }

  // Epic：Mythic 圣物 / 升星 Lv.3 / 手牌三星超频 / 主动技双支过载 / 跨界奇点借用 / 延迟标签（下次 3 选 2）
  const epicChoices: Array<() => PostMatchRewardOption | null> = [];
  const maxRelics = getV6TierCaps(bestTier).maxRelics;
  const maxRelicLv = getMaxRelicLevelForTier(tier);
  const allRelicIds = Object.keys(V6_RELICS) as V6RelicId[];

  // Mythic 圣物（T5+ 解锁）或升星 Lv.3
  const mythicAvail = tier <= 5
    ? allRelicIds.filter(rid => !rogue.seasonRelics.includes(rid) && V6_RELICS[rid].rarity === 'mythic')
    : [];
  const up3 = rogue.seasonRelics.filter(rid => getRelicLevel(rogue, rid) < maxRelicLv);
  if (up3.length > 0) {
    epicChoices.push(() => {
      const rid = pickOne(up3);
      const curLv = getRelicLevel(rogue, rid);
      const nextLv = Math.min(maxRelicLv, curLv + 1) as V6RelicLevel;
      const relic = V6_RELICS[rid];
      const desc = getRelicDescAtLevel(rid, nextLv);
      return {
        id: `pm_b_erelup_${rid}_${uid}`,
        category: 'craft_card',
        pillar: 'build',
        title: t('pmr.erelup.title', { relic: relic.name, nextLv }),
        subtitle: t('pmr.erelup.sub', { desc, curLv, nextLv }),
        rarity: 'epic',
        v6RogueReward: { kind: 'relic', relicId: rid, relicLevel: nextLv, isRelicUpgrade: true, metaBonus: 2, badge: t('pmr.relup.badge', { nextLv }), description: desc },
      };
    });
  }
  if (rogue.seasonRelics.length < maxRelics && mythicAvail.length > 0) {
    epicChoices.push(() => {
      const rid = pickOne(mythicAvail);
      const relic = V6_RELICS[rid];
      const desc = getRelicDescAtLevel(rid, 1);
      return {
        id: `pm_b_emyth_${rid}_${uid}`,
        category: 'craft_card',
        pillar: 'build',
        title: t('pmr.emyth.title', { relic: relic.name }),
        subtitle: t('pmr.emyth.sub', { desc }),
        rarity: 'epic',
        v6RogueReward: { kind: 'relic', relicId: rid, relicLevel: 1, isRelicUpgrade: false, metaBonus: 2, badge: t('pmr.emyth.badge'), description: desc },
      };
    });
  }

  // 手牌三星超频
  const unOc = activePoolIds.filter(did => !rogue.overclockedDirectives.includes(did) && (ast.directiveSatellites[did]?.length ?? 0) < 3);
  if (unOc.length > 0) {
    epicChoices.push(() => {
      const did = pickOne(unOc);
      const def = V6_DIRECTIVE_MAP[did];
      return {
        id: `pm_b_eoc_${did}_${uid}`,
        category: 'craft_card',
        pillar: 'build',
        title: t('pmr.eoc.title', { dir: def.name }),
        subtitle: t('pmr.eoc.sub', { desc: def.satellites.C.desc }),
        rarity: 'epic',
        v6RogueReward: { kind: 'overclock_dir', targetId: did, metaBonus: 2, badge: t('pmr.eoc.badge'), description: def.satellites.C.desc },
      };
    });
  }

  // 绝技双支过载（T3–T2 起解锁）
  const unOv = ast.equippedSkills.filter(sid => !rogue.overloadedSkills.includes(sid));
  if (tier <= 3 && unOv.length > 0) {
    epicChoices.push(() => {
      const sid = pickOne(unOv);
      const sk = V6_ACTIVE_SKILL_MAP[sid];
      if (!sk) return null;
      return {
        id: `pm_b_eov_${sid}_${uid}`,
        category: 'craft_card',
        pillar: 'build',
        title: t('pmr.eov.title', { skill: sk.name }),
        subtitle: t('pmr.eov.sub'),
        rarity: 'epic',
        v6RogueReward: { kind: 'overload_skill', targetId: sid, metaBonus: 2, badge: t('pmr.eov.badge'), description: `${sk.branchA.label} + ${sk.branchB.label}` },
      };
    });
  }

  // 跨界奇点借用（T5+ 解锁）
  if (tier <= 5) {
    const candFusions = V6_FUSION_KEYSTONES.filter(f => !ast.unlockedFusions.includes(f.id) && rogue.borrowedFusion?.id !== f.id);
    if (candFusions.length > 0) {
      epicChoices.push(() => {
        const f = pickOne(candFusions);
        const br: 'A' | 'B' = Math.random() < 0.55 ? 'A' : 'B';
        const brDef = br === 'B' ? f.branchB : f.branchA;
        return {
          id: `pm_b_efus_${f.id}_${uid}`,
          category: 'craft_card',
          pillar: 'build',
          title: t('pmr.efus.title', { fusion: f.name, br }),
          subtitle: t('pmr.efus.sub', { desc: brDef.desc }),
          rarity: 'epic',
          v6RogueReward: { kind: 'borrow_fusion', fusionId: f.id, fusionBranch: br, metaBonus: 2, badge: t('pmr.efus.badge'), description: brDef.desc },
        };
      });
    }
  }

  // Balatro 式延迟标签：下次赛后 3 选 2
  epicChoices.push(() => ({
    id: `pm_b_epick2_${uid}`,
    category: 'delayed_tag',
    pillar: 'build',
    title: t('pmr.epick2.title'),
    subtitle: t('pmr.epick2.sub'),
    rarity: 'epic',
    artHint: 'reward_delayed_tag',
    delayedTagReward: {
      id: `tag_pick2_${round}_${uid}`,
      label: t('pmr.epick2.label'),
      desc: t('pmr.epick2.desc'),
      trigger: 'extra_pick_next',
      remainingMatches: 1,
      reward: { extraPicks: 1 },
    },
  }));

  for (let tries = 0; tries < 5; tries++) {
    const built = pickOne(epicChoices)();
    if (built) return built;
  }
  return buildV6BuildOption(ctx, 'rare', uid);
}

// ==================== 支柱 2A：球队养成（属性/位置改造/徽章/新援/默契） ====================

function buildGrowthOption(ctx: DealPostMatchContext, rarity: RewardRarity, uid: string): PostMatchRewardOption {
  const { club, tier, won } = ctx;
  const neededRoles = computeFormationNeededRoles(club);
  const tierBase = 38 + (7 - Math.max(1, Math.min(7, tier))) * 6;

  if (rarity === 'common') {
    const r = Math.random();
    if (r < 0.28) {
      const a = pickOne(SINGLE_ATTRS);
      return {
        id: `pm_g_perm1_${uid}`,
        category: 'stat_boost',
        pillar: 'growth',
        title: t('pmr.g.perm1.title', { attr: a.label }),
        subtitle: t('pmr.g.perm1.sub'),
        rarity: 'common',
        artHint: 'reward_stat_boost',
        statBoost: { attr: a.attr, attrLabel: a.label, delta: 1 },
      };
    }
    if (r < 0.56) {
      const a = pickOne(SINGLE_ATTRS);
      return {
        id: `pm_g_burst3_${uid}`,
        category: 'stat_boost',
        pillar: 'growth',
        title: t('pmr.g.burst3.title', { attr: a.label }),
        subtitle: t('pmr.g.burst3.sub'),
        rarity: 'common',
        artHint: 'reward_stat_boost',
        tempAttrBoost: { scope: 'single', attr: a.attr, attrLabel: a.label, delta: 3, rounds: 3 },
      };
    }
    if (r < 0.78) {
      return {
        id: `pm_g_fam8_${uid}`,
        category: 'event',
        pillar: 'growth',
        title: t('pmr.g.fam8.title'),
        subtitle: t('pmr.g.fam8.sub', { form: club.formation }),
        rarity: 'common',
        artHint: 'reward_chemistry_forge',
        eventReward: { kind: 'team_familiarity', amount: 8, description: t('pmr.g.fam8.desc') },
      };
    }
    return {
      id: `pm_g_chem12_${uid}`,
      category: 'event',
      pillar: 'growth',
      title: t('pmr.g.chem12.title'),
      subtitle: t('pmr.g.chem12.sub'),
      rarity: 'common',
      artHint: 'reward_chemistry_forge',
      eventReward: { kind: 'pair_chemistry', amount: 12, description: t('pmr.g.chem12.desc') },
    };
  }

  if (rarity === 'rare') {
    const r = Math.random();
    if (r < 0.22) {
      const targetRoleStr = neededRoles.slice(0, 3).join('/');
      return {
        id: `pm_g_roleconv_${uid}`,
        category: 'role_convert',
        pillar: 'growth',
        title: t('pmr.g.roleconv.title'),
        subtitle: t('pmr.g.roleconv.sub', { form: club.formation, roles: targetRoleStr }),
        rarity: 'rare',
        artHint: 'reward_role_convert',
        roleConversion: {
          mode: 'targeted_secondary',
          preferredRoles: neededRoles,
          description: t('pmr.g.roleconv.desc', { form: club.formation }),
        },
      };
    }
    if (r < 0.40) {
      const a = pickOne(SINGLE_ATTRS);
      return {
        id: `pm_g_perm2_${uid}`,
        category: 'stat_boost',
        pillar: 'growth',
        title: t('pmr.g.perm2.title', { attr: a.label }),
        subtitle: t('pmr.g.perm2.sub'),
        rarity: 'rare',
        artHint: 'reward_stat_boost',
        statBoost: { attr: a.attr, attrLabel: a.label, delta: 2 },
      };
    }
    if (r < 0.56) {
      const ld = pickOne(LINE_DEFS);
      return {
        id: `pm_g_line3_${uid}`,
        category: 'line_boost',
        pillar: 'growth',
        title: t('pmr.g.line3.title', { line: ld.lineLabel, attr: ld.attrLabel }),
        subtitle: t('pmr.g.line3.sub', { line: ld.lineLabel, attr: ld.attrLabel }),
        rarity: 'rare',
        artHint: 'reward_line_boost',
        tempAttrBoost: { scope: 'line', line: ld.line, lineLabel: ld.lineLabel, attr: ld.attr, attrLabel: ld.attrLabel, delta: 2, rounds: 3 },
      };
    }
    if (r < 0.72) {
      const tr = pickOne(SILVER_TRAIT_POOL);
      return {
        id: `pm_g_silver_${uid}`,
        category: 'trait_forge',
        pillar: 'growth',
        title: t('pmr.g.silver.title', { trait: tTrait(tr.trait) }),
        subtitle: t('pmr.g.silver.sub', { desc: tr.desc }),
        rarity: 'rare',
        artHint: 'reward_trait_forge',
        traitForge: { kind: 'grant_silver', trait: tr.trait, durationRounds: 5, description: tr.desc },
      };
    }
    if (r < 0.88) {
      const caps = getTierProgressionCaps(ctx.tier);
      const p = clampPlayerPAForTier(generateShuffleSet(1, caps.caMin, caps.caMax + (won ? 1 : 0))[0], ctx.tier, false);
      const sec = p.secondaryRoles?.length ? t('pmr.g.sec_roles', { roles: p.secondaryRoles.join('/') }) : '';
      return {
        id: `pm_g_scoutA_${p.id}_${uid}`,
        category: 'player',
        pillar: 'growth',
        title: t('pmr.g.scoutA.title', { name: p.name, role: p.role, ca: p.ca }),
        subtitle: t('pmr.g.scoutA.sub', { age: p.age, pa: p.pa ?? p.ca, sec }),
        rarity: 'rare',
        player: p,
      };
    }
    return {
      id: `pm_g_hidden_${uid}`,
      category: 'event',
      pillar: 'growth',
      title: t('pmr.g.hidden.title'),
      subtitle: t('pmr.g.hidden.sub'),
      rarity: 'rare',
      artHint: 'reward_trait_forge',
      eventReward: { kind: 'reveal_hidden', description: t('pmr.g.hidden.desc') },
    };
  }

  // Epic：临时金标+ (3轮) / 代打扶正 / 黄金连线 (+25) / 中轴共鸣 / 王牌新援 (S级)
  const r = Math.random();
  if (r < 0.22) {
    return {
      id: `pm_g_promote_${uid}`,
      category: 'role_convert',
      pillar: 'growth',
      title: t('pmr.g.promote.title'),
      subtitle: t('pmr.g.promote.sub'),
      rarity: 'epic',
      artHint: 'reward_role_convert',
      roleConversion: {
        mode: 'promote_primary',
        preferredRoles: neededRoles,
        description: t('pmr.g.promote.desc'),
      },
    };
  }
  if (r < 0.44) {
    return {
      id: `pm_g_gold3_${uid}`,
      category: 'trait_forge',
      pillar: 'growth',
      title: t('pmr.g.gold3.title'),
      subtitle: t('pmr.g.gold3.sub'),
      rarity: 'epic',
      artHint: 'reward_trait_forge',
      traitForge: { kind: 'upgrade_gold', durationRounds: 3, description: t('pmr.g.gold3.desc') },
    };
  }
  if (r < 0.64) {
    return {
      id: `pm_g_goldlink_${uid}`,
      category: 'chemistry_forge',
      pillar: 'growth',
      title: t('pmr.g.goldlink.title'),
      subtitle: t('pmr.g.goldlink.sub'),
      rarity: 'epic',
      artHint: 'reward_chemistry_forge',
      chemReward: { kind: 'golden_link', description: t('pmr.g.goldlink.desc') },
    };
  }
  if (r < 0.82) {
    return {
      id: `pm_g_spine_${uid}`,
      category: 'chemistry_forge',
      pillar: 'growth',
      title: t('pmr.g.spine.title'),
      subtitle: t('pmr.g.spine.sub'),
      rarity: 'epic',
      artHint: 'reward_chemistry_forge',
      chemReward: { kind: 'spine_boost', description: t('pmr.g.spine.desc') },
    };
  }
  const caps = getTierProgressionCaps(ctx.tier);
  const ace = clampPlayerPAForTier(generateShuffleSet(1, caps.baseCA, caps.caMax + 2)[0], ctx.tier, true);
  return {
    id: `pm_g_ace_${ace.id}_${uid}`,
    category: 'player',
    pillar: 'growth',
    title: t('pmr.g.ace.title', { name: ace.name, role: ace.role, ca: ace.ca }),
    subtitle: t('pmr.g.ace.sub', { age: ace.age, pa: ace.pa ?? ace.ca }),
    rarity: 'epic',
    player: ace,
  };
}

// ==================== 支柱 2B：俱乐部运营（资金/情报/理疗/Meta） ====================

function buildOpsOption(ctx: DealPostMatchContext, rarity: RewardRarity, uid: string, forceRescue = false): PostMatchRewardOption {
  const { club, tier } = ctx;
  const tiredCount = club.squad.filter(p => (p.fitness ?? 100) < 74 || p.strainWarning).length;

  if (forceRescue && tiredCount >= 2) {
    return {
      id: `pm_o_rescue_med_${uid}`,
      category: 'ops',
      pillar: 'ops',
      title: t('pmr.o.rescue.title'),
      subtitle: t('pmr.o.rescue.sub'),
      rarity: rarity === 'common' ? 'rare' : rarity,
      artHint: 'reward_medical_recovery',
      opsReward: { kind: 'medical', fitnessDelta: 100, clearStrain: true, metaDelta: 1, description: t('pmr.o.rescue.desc') },
    };
  }

  if (rarity === 'common') {
    const r = Math.random();
    if (r < 0.30) {
      const amtStr = formatAmount(20);
      return {
        id: `pm_o_fund20_${uid}`,
        category: 'ops',
        pillar: 'ops',
        title: t('pmr.o.fund20.title', { amt: amtStr }),
        subtitle: t('pmr.o.fund20.sub'),
        rarity: 'common',
        artHint: 'reward_funds_sponsor',
        opsReward: { kind: 'funds', fundsDelta: 20, description: t('pmr.o.fund_desc', { amt: amtStr }) },
      };
    }
    if (r < 0.56) {
      return {
        id: `pm_o_intel25_${uid}`,
        category: 'ops',
        pillar: 'ops',
        title: t('pmr.o.intel25.title'),
        subtitle: t('pmr.o.intel25.sub'),
        rarity: 'common',
        artHint: 'reward_scout_intel',
        opsReward: { kind: 'scout_intel', scoutIntelDelta: 25, description: t('pmr.o.intel25.desc') },
      };
    }
    if (r < 0.80) {
      return {
        id: `pm_o_prepfit_${uid}`,
        category: 'ops',
        pillar: 'ops',
        title: t('pmr.o.prepfit.title'),
        subtitle: t('pmr.o.prepfit.sub'),
        rarity: 'common',
        artHint: 'reward_medical_recovery',
        opsReward: { kind: 'prep_stamina', prepActionsDelta: 1, fitnessDelta: 20, description: t('pmr.o.prepfit.desc') },
      };
    }
    return {
      id: `pm_o_meta2_${uid}`,
      category: 'ops',
      pillar: 'ops',
      title: t('pmr.o.meta2.title'),
      subtitle: t('pmr.o.meta2.sub'),
      rarity: 'common',
      artHint: 'reward_event_morale',
      opsReward: { kind: 'meta', metaDelta: 2, description: t('pmr.o.meta_desc', { pts: 2 }) },
    };
  }

  if (rarity === 'rare') {
    const r = Math.random();
    if (r < 0.32) {
      const amtStr = formatAmount(35);
      return {
        id: `pm_o_fund35_${uid}`,
        category: 'ops',
        pillar: 'ops',
        title: t('pmr.o.fund35.title', { amt: amtStr }),
        subtitle: t('pmr.o.fund35.sub'),
        rarity: 'rare',
        artHint: 'reward_funds_sponsor',
        opsReward: { kind: 'funds', fundsDelta: 35, description: t('pmr.o.fund_desc', { amt: amtStr }) },
      };
    }
    if (r < 0.58) {
      return {
        id: `pm_o_intel45_${uid}`,
        category: 'ops',
        pillar: 'ops',
        title: t('pmr.o.intel45.title'),
        subtitle: t('pmr.o.intel45.sub'),
        rarity: 'rare',
        artHint: 'reward_scout_intel',
        opsReward: { kind: 'scout_intel', scoutIntelDelta: 45, prepActionsDelta: 1, description: t('pmr.o.intel45.desc') },
      };
    }
    if (r < 0.80) {
      return {
        id: `pm_o_med100_${uid}`,
        category: 'ops',
        pillar: 'ops',
        title: t('pmr.o.med100.title'),
        subtitle: t('pmr.o.med100.sub'),
        rarity: 'rare',
        artHint: 'reward_medical_recovery',
        opsReward: { kind: 'medical', fitnessDelta: 100, clearStrain: true, description: t('pmr.o.med100.desc') },
      };
    }
    return {
      id: `pm_o_meta3_${uid}`,
      category: 'ops',
      pillar: 'ops',
      title: t('pmr.o.meta3.title'),
      subtitle: t('pmr.o.meta3.sub'),
      rarity: 'rare',
      artHint: 'reward_event_morale',
      opsReward: { kind: 'meta', metaDelta: 3, description: t('pmr.o.meta_desc', { pts: 3 }) },
    };
  }

  // Epic：顶级转播分红 +¥50万 (T3+ 优先，低级为 ¥45万+1pt) / 绝密情报网 +75%+2备战 / Meta +5pt
  const r = Math.random();
  if (r < 0.40) {
    const amt = tier <= 3 ? 55 : 50;
    const amtStr = formatAmount(amt);
    return {
      id: `pm_o_tv50_${uid}`,
      category: 'ops',
      pillar: 'ops',
      title: t('pmr.o.tv50.title', { amt: amtStr }),
      subtitle: t('pmr.o.tv50.sub'),
      rarity: 'epic',
      artHint: 'reward_funds_sponsor',
      opsReward: { kind: 'funds', fundsDelta: amt, description: t('pmr.o.fund_desc', { amt: amtStr }) },
    };
  }
  if (r < 0.72) {
    return {
      id: `pm_o_intel75_${uid}`,
      category: 'ops',
      pillar: 'ops',
      title: t('pmr.o.intel75.title'),
      subtitle: t('pmr.o.intel75.sub'),
      rarity: 'epic',
      artHint: 'reward_scout_intel',
      opsReward: { kind: 'scout_intel', scoutIntelDelta: 75, prepActionsDelta: 2, description: t('pmr.o.intel75.desc') },
    };
  }
  return {
    id: `pm_o_meta5_${uid}`,
    category: 'ops',
    pillar: 'ops',
    title: t('pmr.o.meta5.title'),
    subtitle: t('pmr.o.meta5.sub'),
    rarity: 'epic',
    artHint: 'reward_event_morale',
    opsReward: { kind: 'meta', metaDelta: 5, description: t('pmr.o.meta_desc', { pts: 5 }) },
  };
}

// ==================== 支柱 3：风险博弈 / 动态契约 / 跨轮次 A/B/C 记忆事件 ====================

function buildRiskOption(ctx: DealPostMatchContext, rarity: RewardRarity, uid: string): PostMatchRewardOption {
  const memCtx: MemoryEventGenContext = {
    state: ctx.state,
    club: ctx.club,
    tier: ctx.tier,
    round: ctx.round,
    season: ctx.season,
    funds: ctx.funds,
    prepActionsLeft: ctx.prepActionsLeft,
    recentMemoryEventIds: ctx.state.recentMemoryEventIds ?? [],
  };

  // 有待复遇的记忆事件时高概率优先推出，否则按 42% 记忆事件 / 30% 动态契约 / 28% 三态博弈分配
  const hasReadyFollowup = Object.values(ctx.state.eventMemory ?? {}).some(
    m => m && !m.completed && m.stage >= 1 && (m.cooldownRounds ?? 0) <= 0
  );
  const roll = Math.random();

  if (hasReadyFollowup || roll < 0.44) {
    const memOpt = rollMemoryEventOption(memCtx, rarity);
    if (memOpt) return memOpt;
  }

  if (roll < 0.74) {
    return generateDynamicContractOption(ctx.tier, ctx.round, rarity);
  }

  const gambles = rollTieredGambleOptions(
    {
      tier: ctx.tier,
      round: ctx.round,
      won: ctx.won,
      winlessStreak: ctx.winlessStreak,
      club: ctx.club,
      metaLevels: ctx.metaLevels,
      recentEventIds: ctx.state.recentGambleEventIds ?? [],
    },
    1,
    rarity
  );
  if (gambles[0]) return gambles[0];
  return generateDynamicContractOption(ctx.tier, ctx.round, rarity);
}

// ==================== 里程碑强化轮（融合原 Re-Draft） ====================

function dealMilestoneOptions(ctx: DealPostMatchContext, uid: string): PostMatchRewardOption[] {
  const { club, tier, metaLevels, round } = ctx;
  // 槽位 1：高适配赛季词条（归入俱乐部光环/运营支柱，确保 3 槽支柱互不重复）
  const offer = createReDraftOffer(round, club.perks.map(p => p.id), metaLevels, tier);
  const perk = offer.perkChoices[0];
  const catLabel = perk
    ? (perk.category === 'attack' ? t('pmr.ms.perk.cat_attack') : perk.category === 'defense' ? t('pmr.ms.perk.cat_defense') : t('pmr.ms.perk.cat_control'))
    : '';
  const slot1: PostMatchRewardOption = perk
    ? {
        id: `pm_ms_perk_${perk.id}_${uid}`,
        category: 'season_perk',
        pillar: 'ops',
        title: t('pmr.ms.perk.title', { name: perk.name }),
        subtitle: `[${catLabel}] ${perk.description}`,
        rarity: 'epic',
        perk,
      }
    : buildOpsOption(ctx, 'epic', `${uid}_1`);

  // 槽位 2：高阶王牌新援（Rare/Epic，受当前联赛级别 CA/PA 天花板约束）
  const caps = getTierProgressionCaps(tier);
  const ace = clampPlayerPAForTier(generateShuffleSet(1, caps.baseCA, caps.caMax + 2)[0], tier, true);
  const aceSec = ace.secondaryRoles?.length ? t('pmr.g.sec_roles', { roles: ace.secondaryRoles.join('/') }) : '';
  const slot2: PostMatchRewardOption = {
    id: `pm_ms_ace_${ace.id}_${uid}`,
    category: 'player',
    pillar: 'growth',
    title: t('pmr.ms.ace.title', { name: ace.name, role: ace.role, ca: ace.ca }),
    subtitle: t('pmr.ms.ace.sub', { age: ace.age, pa: ace.pa ?? ace.ca, sec: aceSec }),
    rarity: ace.tier === 'S' ? 'epic' : 'rare',
    player: ace,
  };

  // 槽位 3：V6 核心构筑突破（圣物升星 / Mythic / 跨界奇点）
  const slot3 = buildV6BuildOption(ctx, 'epic', `${uid}_3`);

  return [slot1, slot2, slot3];
}

// ==================== 主发牌入口：一步到位 3 张互不重复支柱实体卡 ====================

export function dealDirectPostMatchOptions(ctx: DealPostMatchContext): PostMatchRewardOption[] {
  const uid = `${ctx.round}_${Math.floor(Math.random() * 10000)}`;
  if (ctx.isMilestone) {
    return dealMilestoneOptions(ctx, uid);
  }

  const cadence = getRoundCadence(ctx.round, ctx.winlessStreak);
  let [r1, r2, r3] = rollThreeSlotRarities(ctx.tier, cadence);

  // 赛季剧本日常联动：逆袭剧本击败强队当轮，3 张卡稀有度整体上浮一档
  const slId = ctx.state.storyline?.id;
  const ss = ctx.state.seasonStoryState;
  if (slId === 'underdog' && ss?.beatTop4ThisRound) {
    const bump = (r: RewardRarity): RewardRarity => (r === 'common' ? 'rare' : 'epic');
    r1 = bump(r1); r2 = bump(r2); r3 = bump(r3);
  }

  // 槽位 1：战术构筑 (V6 Build + 延迟标签)
  const slot1 = buildV6BuildOption(ctx, r1, `${uid}_1`);

  // 槽位 2：球队养成 vs 俱乐部运营（结合队内短板 + 赛季剧本发牌偏向）
  const tiredCount = ctx.club.squad.filter(p => (p.fitness ?? 100) < 74 || p.strainWarning).length;
  const needOps = cadence === 'crisis' || tiredCount >= 3 || ctx.funds < 180;
  let slot2: PostMatchRewardOption;
  if (slId === 'revenge' && ss?.nextOppIsRival) {
    // 复仇剧本：宿敌战前一轮必出「宿敌备战刺刀卡」
    slot2 = {
      id: `pm_rev_prep_${uid}`,
      category: 'ops',
      pillar: 'ops',
      title: t('pmr.rev.title'),
      subtitle: t('pmr.rev.sub', { rival: ctx.state.storyline?.rivalClubName ?? t('pmr.rev.rival_fallback') }),
      rarity: r2 === 'common' ? 'rare' : r2,
      artHint: 'reward_scout_intel',
      opsReward: { kind: 'scout_intel', scoutIntelDelta: 50, prepActionsDelta: 1, description: t('pmr.rev.desc') },
    };
  } else if (slId === 'veteran' && tiredCount >= 1 && Math.random() < 0.55) {
    // 告别剧本：偏向老将理疗护航
    slot2 = buildOpsOption(ctx, r2, `${uid}_2`, true);
  } else if (slId === 'wonderkid' && Math.random() < 0.65) {
    // 新星剧本：偏向球队养成（定向改造/特训/觉醒）
    slot2 = buildGrowthOption(ctx, r2, `${uid}_2`);
  } else {
    const useOps = needOps ? Math.random() < 0.65 : Math.random() < 0.45;
    slot2 = useOps
      ? buildOpsOption(ctx, r2, `${uid}_2`, cadence === 'crisis')
      : buildGrowthOption(ctx, r2, `${uid}_2`);
  }

  // 槽位 3：若本季主线章节卡已命中动态数值条件且冷却完毕，优先在非里程碑轮推出「剧本主线 · 第 X 幕」
  let slot3: PostMatchRewardOption | null = null;
  if (ss?.pendingAct && (ss.cooldownRounds ?? 0) <= 0) {
    slot3 = buildSeasonStoryChapterOption(ctx.state, ctx.club, ctx.round);
  }
  if (!slot3) {
    slot3 = buildRiskOption(ctx, r3, `${uid}_3`);
  }

  return [slot1, slot2, slot3];
}
