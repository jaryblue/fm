import {
  getDefenseSystem,
  type CommandCardEffect,
  type DefenseSystem,
  type EquippedActiveSkill,
  type EventHookRule,
  type FormationName,
  type ImmunityFlags,
  type TacticalMods,
  type TacticalStyle,
} from '@fm-league/engine';
import { V6_DIRECTIVES, V6_DIRECTIVE_MAP } from './directivesCatalog';
import { V6_ACTIVE_SKILLS, V6_ACTIVE_SKILL_MAP } from './skillsCatalog';
import {
  V6_ALL_PASSIVES,
  V6_FUSION_KEYSTONES,
  V6_FUSION_MAP,
  V6_MASTERY_SEALS,
  V6_MASTERY_SEAL_MAP,
  V6_PASSIVE_MAP,
  V6_STYLE_PASSIVES,
  V6_SYSTEM_PASSIVES,
} from './passivesAndFusionsCatalog';
import { t } from '../i18n';
import type {
  V6ActiveSkillDef,
  V6AstrolabeState,
  V6CheckpointKey,
  V6DirectiveDef,
  V6DirectiveEnchantId,
  V6FusionKeystoneDef,
  V6RelicId,
  V6RelicLevel,
  V6SatelliteKey,
  V6SeasonRogueState,
} from './types';

export const V6_SEGMENTS: Array<{
  key: V6CheckpointKey;
  range: string;
  shortLabel: string;
  title: string;
  minStart: number;
  minEnd: number;
}> = [
  { key: 's1', range: "0'-20'", shortLabel: "0'-20'", get title() { return t('v6.seg.s1'); }, minStart: 0, minEnd: 20 },
  { key: 's2', range: "21'-45'", shortLabel: "21'-45'", get title() { return t('v6.seg.s2'); }, minStart: 21, minEnd: 45 },
  { key: 's3', range: "46'-70'", shortLabel: "46'-70'", get title() { return t('v6.seg.s3'); }, minStart: 46, minEnd: 70 },
  { key: 's4', range: "71'-90'+", shortLabel: "71'-90'+", get title() { return t('v6.seg.s4'); }, minStart: 71, minEnd: 99 },
];

function makeEnchant(id: V6DirectiveEnchantId, rarity: 'purple' | 'gold' | 'mythic') {
  return {
    id,
    get name() { return t(`v6.ench.${id}.name`); },
    rarity,
    get shortTag() { return t(`v6.ench.${id}.tag`); },
    get desc() { return t(`v6.ench.${id}.desc`); },
  };
}

export const V6_DIRECTIVE_ENCHANTS: Record<
  V6DirectiveEnchantId,
  { id: V6DirectiveEnchantId; name: string; rarity: 'purple' | 'gold' | 'mythic'; shortTag: string; desc: string }
> = {
  fergie_time: makeEnchant('fergie_time', 'mythic'),
  zero_risk: makeEnchant('zero_risk', 'mythic'),
  minus_cost: makeEnchant('minus_cost', 'gold'),
  long_duration: makeEnchant('long_duration', 'purple'),
  lead_fortress: makeEnchant('lead_fortress', 'purple'),
  trail_frenzy: makeEnchant('trail_frenzy', 'purple'),
  cd_charge: makeEnchant('cd_charge', 'purple'),
};

export interface V6RelicDef {
  id: V6RelicId;
  name: string;
  rarity: 'purple' | 'gold' | 'mythic';
  desc: string;
  tierDescs: [string, string, string];
}

function makeRelic(id: V6RelicId, rarity: 'purple' | 'gold' | 'mythic', customDescKey?: string): V6RelicDef {
  return {
    id,
    get name() { return t(`v6.relic.${id}.name`); },
    rarity,
    get desc() { return t(customDescKey ?? `v6.relic.${id}.d1`); },
    get tierDescs(): [string, string, string] {
      return [t(`v6.relic.${id}.d1`), t(`v6.relic.${id}.d2`), t(`v6.relic.${id}.d3`)];
    },
  };
}

export const V6_RELICS: Record<V6RelicId, V6RelicDef> = {
  board_expand: makeRelic('board_expand', 'mythic'),
  rich_budget: makeRelic('rich_budget', 'gold'),
  hairdryer: makeRelic('hairdryer', 'gold'),
  comeback_gene: makeRelic('comeback_gene', 'mythic'),
  deadball_mage: makeRelic('deadball_mage', 'purple'),
  san_siro_gloves: makeRelic('san_siro_gloves', 'gold', 'v6.relic.san_siro_gloves.desc'),
  super_bench: makeRelic('super_bench', 'purple'),
  clutch_clock: makeRelic('clutch_clock', 'mythic'),
  home_crowd: makeRelic('home_crowd', 'purple'),
  allweather_boots: makeRelic('allweather_boots', 'purple'),
  scout_wire: makeRelic('scout_wire', 'purple'),
  captain_armband: makeRelic('captain_armband', 'purple'),
};

export function getMaxRelicLevelForTier(tier: number): V6RelicLevel {
  return tier >= 4 ? 2 : 3;
}

export function getRelicLevel(rogue: V6SeasonRogueState | undefined, relicId: V6RelicId): V6RelicLevel {
  const raw = rogue?.seasonRelicLevels?.[relicId];
  return raw === 3 ? 3 : raw === 2 ? 2 : 1;
}

export function getRelicDescAtLevel(relicId: V6RelicId, level: V6RelicLevel = 1): string {
  const def = V6_RELICS[relicId];
  if (!def) return '';
  return def.tierDescs[Math.max(0, Math.min(2, level - 1))] ?? def.desc;
}

export function createEmptySeasonRogueState(): V6SeasonRogueState {
  return {
    directiveEnchants: {},
    tempDirectiveEnchants: {},
    tempDirectiveSatellites: {},
    seasonRelics: [],
    seasonRelicLevels: {},
    overclockedDirectives: [],
    overloadedSkills: [],
    borrowedFusion: null,
  };
}

export const OUTER_RING_STYLES: TacticalStyle[] = [
  'tiki_taka',
  'gegenpress',
  'wing_play',
  'counter',
  'park_bus',
  'balanced',
];

export const INNER_RING_SYSTEMS: DefenseSystem[] = ['4-back', '3-back', '5-back'];

export const STYLE_LABELS: Record<TacticalStyle, { name: string; color: string; short: string }> = {
  tiki_taka: { get name() { return t('style.tiki_taka'); }, color: '#22D3EE', get short() { return t('v6.style.tiki_taka.short'); } },
  gegenpress: { get name() { return t('style.gegenpress'); }, color: '#F43F5E', get short() { return t('v6.style.gegenpress.short'); } },
  wing_play: { get name() { return t('style.wing_play'); }, color: '#F59E0B', get short() { return t('v6.style.wing_play.short'); } },
  counter: { get name() { return t('style.counter'); }, color: '#A855F7', get short() { return t('v6.style.counter.short'); } },
  park_bus: { get name() { return t('style.park_bus'); }, color: '#10B981', get short() { return t('v6.style.park_bus.short'); } },
  balanced: { get name() { return t('style.balanced'); }, color: '#3B82F6', get short() { return t('v6.style.balanced.short'); } },
};

export const SYSTEM_LABELS: Record<DefenseSystem, { name: string; color: string }> = {
  '4-back': { get name() { return t('form.sys.4-back'); }, color: '#60A5FA' },
  '3-back': { get name() { return t('form.sys.3-back'); }, color: '#FBBF24' },
  '5-back': { get name() { return t('form.sys.5-back'); }, color: '#34D399' },
};

export const SYSTEM_FORMATIONS: Record<DefenseSystem, FormationName[]> = {
  '4-back': ['4-3-3', '4-2-3-1', '4-4-2', '4-1-2-1-2', '4-4-1-1', '4-1-4-1', '4-2-2-2', '4-3-2-1'],
  '3-back': ['3-5-2', '3-4-3', '3-4-2-1', '3-4-1-2'],
  '5-back': ['5-4-1', '5-3-2', '5-2-3', '5-2-1-2'],
};

export const STYLE_ORIGIN_PASSIVE: Record<TacticalStyle, string> = {
  tiki_taka: 'ps_tt_a1',
  gegenpress: 'ps_gp_a1',
  wing_play: 'ps_wp_a1',
  counter: 'ps_ct_a1',
  park_bus: 'ps_pb_d1',
  balanced: 'ps_bl_a1',
};

export const SYSTEM_ORIGIN_PASSIVE: Record<DefenseSystem, string> = {
  '4-back': 'sys_4_1',
  '3-back': 'sys_3_1',
  '5-back': 'sys_5_1',
};

const STYLE_CODE: Record<TacticalStyle, string> = {
  tiki_taka: 'tt',
  gegenpress: 'gp',
  wing_play: 'wp',
  counter: 'ct',
  park_bus: 'pb',
  balanced: 'bl',
};

export interface V6PrereqRef {
  kind: 'passive' | 'directive' | 'skill' | 'fusion';
  id: string;
  label: string;
}

function makeRef(kind: V6PrereqRef['kind'], id: string): V6PrereqRef {
  const label =
    kind === 'passive'
      ? V6_PASSIVE_MAP[id]?.name ?? id
      : kind === 'directive'
      ? V6_DIRECTIVE_MAP[id]?.name ?? id
      : kind === 'skill'
      ? V6_ACTIVE_SKILL_MAP[id]?.name ?? id
      : V6_FUSION_MAP[id]?.name ?? id;
  return { kind, id, label };
}

/**
 * 返回任意 V6 星盘节点的显式前置连线（Build 玩法流派双子树拓扑）：
 * - 每条子树（左翼进攻 Build / 右翼控场防反 Build）严格遵循「被动 ➔ 同区1TP手牌 ➔ 分叉[2TP爆发 / 同区F键大招] ➔ 下一阶被动 ➔ 末端★稀有质变」
 * - 消除跨区乱挂（前场连前场、中场连中场、后场连后场），点完一条子树即成型一套完整打法闭环
 */
export function getV6NodePrerequisites(
  kind: 'passive' | 'directive' | 'skill' | 'fusion',
  id: string
): { mode: 'all' | 'any'; requiresLock?: boolean; prereqs: V6PrereqRef[] } {
  if (kind === 'passive') {
    const p = V6_PASSIVE_MAP[id];
    if (!p || p.tier === 'origin') return { mode: 'all', prereqs: [] };
    if (p.source === 'style' && p.style) {
      const code = STYLE_CODE[p.style];
      const originId = STYLE_ORIGIN_PASSIVE[p.style];
      const m = id.match(/^ps_[a-z]+_([ad])([1-4])$/);
      if (m) {
        const branch = m[1];
        const step = Number(m[2]);
        const tend = branch === 'a' ? 'atk' : 'def';
        if (step === 1) {
          return { mode: 'all', prereqs: [makeRef('passive', originId)] };
        }
        // Build 双子树纵深递进：前场1TP稳健 -> 2阶被动；中场1TP稳健 -> 3阶被动；后场1TP稳健 -> 4阶★稀有质变冠冕
        const prevZone = step === 2 ? 'a' : step === 3 ? 'm' : 'd';
        const prevDirId = `${code}_${prevZone}_${tend}_1`;
        if (V6_DIRECTIVE_MAP[prevDirId]) {
          return { mode: 'all', prereqs: [makeRef('directive', prevDirId)] };
        }
        return { mode: 'all', prereqs: [makeRef('passive', `ps_${code}_${branch}${step - 1}`)] };
      }
    }
    if (p.source === 'system' && p.system) {
      const m = id.match(/^sys_([345])_([1-4])$/);
      if (m) {
        const sysNum = m[1];
        const step = Number(m[2]);
        if (step > 1) {
          return { mode: 'all', prereqs: [makeRef('passive', `sys_${sysNum}_${step - 1}`)] };
        }
      }
    }
    if (p.source === 'formation' && p.formation) {
      const sys = getDefenseSystem(p.formation);
      return { mode: 'all', prereqs: [makeRef('passive', SYSTEM_ORIGIN_PASSIVE[sys])] };
    }
    return { mode: 'all', prereqs: [] };
  }

  if (kind === 'directive') {
    const d = V6_DIRECTIVE_MAP[id];
    if (!d) return { mode: 'all', prereqs: [] };
    if (d.source === 'style' && d.style) {
      const code = STYLE_CODE[d.style];
      if (d.route === 'gamble') {
        const steadyId = id.replace(/_2$/, '_1');
        if (V6_DIRECTIVE_MAP[steadyId]) {
          return { mode: 'all', prereqs: [makeRef('directive', steadyId)] };
        }
      }
      const branch = d.tendency === 'ATK' ? 'a' : 'd';
      const step = d.zone === 'ATT' ? 1 : d.zone === 'MID' ? 2 : 3;
      return { mode: 'all', prereqs: [makeRef('passive', `ps_${code}_${branch}${step}`)] };
    }
    if (d.source === 'formation' && d.formation) {
      const fmKey = d.formation.replace(/-/g, '');
      const pid = d.tendency === 'ATK' ? `pf_${fmKey}_a` : `pf_${fmKey}_d`;
      return { mode: 'all', prereqs: [makeRef('passive', pid)] };
    }
    if (d.source === 'fusion' && d.defenseSystem && d.style) {
      const fuse = V6_FUSION_KEYSTONES.find(f => f.system === d.defenseSystem && f.style === d.style);
      if (fuse) {
        return { mode: 'all', requiresLock: true, prereqs: [makeRef('fusion', fuse.id)] };
      }
    }
    return { mode: 'all', prereqs: [] };
  }

  if (kind === 'skill') {
    const sk = V6_ACTIVE_SKILL_MAP[id];
    if (!sk) return { mode: 'all', prereqs: [] };
    if (sk.source === 'style' && sk.style) {
      const code = STYLE_CODE[sk.style];
      const tend = sk.tendency === 'DEF' ? 'def' : 'atk';
      const zCode = sk.zone === 'ATT' ? 'a' : sk.zone === 'DEF' ? 'd' : 'm';
      const hubDirId = `${code}_${zCode}_${tend}_1`;
      if (V6_DIRECTIVE_MAP[hubDirId]) {
        return { mode: 'all', prereqs: [makeRef('directive', hubDirId)] };
      }
      const branch = sk.tendency === 'DEF' ? 'd' : 'a';
      const step = sk.zone === 'ATT' ? 2 : sk.zone === 'MID' ? 3 : 4;
      return { mode: 'all', prereqs: [makeRef('passive', `ps_${code}_${branch}${step}`)] };
    }
    if (sk.source === 'formation' && sk.formation) {
      const fmKey = sk.formation.replace(/-/g, '');
      return {
        mode: 'any',
        prereqs: [makeRef('passive', `pf_${fmKey}_a`), makeRef('passive', `pf_${fmKey}_d`)],
      };
    }
    return { mode: 'all', prereqs: [] };
  }

  if (kind === 'fusion') {
    const f = V6_FUSION_MAP[id];
    if (!f) return { mode: 'all', prereqs: [] };
    return {
      mode: 'all',
      requiresLock: true,
      prereqs: [
        makeRef('passive', STYLE_ORIGIN_PASSIVE[f.style]),
        makeRef('passive', SYSTEM_ORIGIN_PASSIVE[f.system]),
      ],
    };
  }

  return { mode: 'all', prereqs: [] };
}

/** 校验某节点是否满足前置连通条件（禁止跨级/断链解锁） */
export interface V6TierCaps {
  maxPassives: number;
  maxSkills: number;
  maxDirectives: number;
  maxSatelliteLevel: 0 | 2 | 3;
  maxRelics: number;
  allowFusion: boolean;
  allowMastery: boolean;
}

/** 仅对单赛季肉鸽圣物槽位做级别阶梯；星盘节点解锁由前置连线与 Meta 点数自然约束，不再在第一赛季卡死 */
export function getV6TierCaps(bestTier: number): V6TierCaps {
  const maxRelics = bestTier >= 6 ? 2 : bestTier >= 4 ? 3 : 4;
  return {
    maxPassives: 999,
    maxSkills: 99,
    maxDirectives: 999,
    maxSatelliteLevel: 3,
    maxRelics,
    allowFusion: true,
    allowMastery: true,
  };
}

export function canUnlockV6Node(
  state: V6AstrolabeState,
  kind: 'passive' | 'directive' | 'skill' | 'fusion',
  id: string
): { ok: boolean; reason?: string; missing: V6PrereqRef[] } {
  const exists =
    kind === 'passive'
      ? !!V6_PASSIVE_MAP[id]
      : kind === 'directive'
      ? !!V6_DIRECTIVE_MAP[id]
      : kind === 'skill'
      ? !!V6_ACTIVE_SKILL_MAP[id]
      : !!V6_FUSION_MAP[id];
  if (!exists) {
    return { ok: false, reason: t('v6.unlock.unknown'), missing: [] };
  }
  const { mode, requiresLock, prereqs } = getV6NodePrerequisites(kind, id);
  if (requiresLock && !state.locked) {
    return { ok: false, reason: t('v6.unlock.need_lock'), missing: prereqs };
  }
  if (kind === 'fusion') {
    const aligned = getAlignedFusions(state.outerRingStep, state.innerRingStep).some(x => x.fusion.id === id);
    if (!aligned) {
      return { ok: false, reason: t('v6.unlock.not_aligned'), missing: prereqs };
    }
  }
  const hasRef = (ref: V6PrereqRef): boolean => {
    if (ref.kind === 'passive') return state.unlockedPassives.includes(ref.id);
    if (ref.kind === 'directive') return state.unlockedDirectives.includes(ref.id);
    if (ref.kind === 'skill') return state.unlockedSkills.includes(ref.id);
    return state.unlockedFusions.includes(ref.id);
  };
  const missing = prereqs.filter(r => !hasRef(r));
  if (mode === 'any') {
    if (prereqs.length > 0 && missing.length === prereqs.length) {
      return {
        ok: false,
        reason: t('v6.unlock.need_any', { list: prereqs.map(r => `[${r.label}]`).join(t('v6.unlock.or')) }),
        missing,
      };
    }
    return { ok: true, missing: [] };
  }
  if (missing.length > 0) {
    return {
      ok: false,
      reason: t('v6.unlock.need_all', { list: missing.map(r => `[${r.label}]`).join(' + ') }),
      missing,
    };
  }
  return { ok: true, missing: [] };
}

/** 计算当前双环角度下，6 个方向（12/2/4/6/8/10 点）各自正对生成的 6 个融合奇点 */
export function getAlignedFusions(outerStep: number, innerStep: number): Array<{
  clockIndex: number;
  style: TacticalStyle;
  system: DefenseSystem;
  fusion: V6FusionKeystoneDef;
}> {
  const out: Array<{ clockIndex: number; style: TacticalStyle; system: DefenseSystem; fusion: V6FusionKeystoneDef }> = [];
  for (let k = 0; k < 6; k++) {
    const style = OUTER_RING_STYLES[((k - outerStep) % 6 + 6) % 6];
    const system = INNER_RING_SYSTEMS[((Math.floor(k / 2) - innerStep) % 3 + 3) % 3];
    const fusion = V6_FUSION_KEYSTONES.find(f => f.system === system && f.style === style)!;
    out.push({ clockIndex: k, style, system, fusion });
  }
  return out;
}

/** 获取当前星盘 12 点钟正对的打法与防线体系 */
export function getAligned12OClock(
  state: Pick<V6AstrolabeState, 'outerRingStep' | 'innerRingStep'>
): { style: TacticalStyle; system: DefenseSystem } {
  const style = OUTER_RING_STYLES[((0 - state.outerRingStep) % 6 + 6) % 6];
  const system = INNER_RING_SYSTEMS[((0 - state.innerRingStep) % 3 + 3) % 3];
  return { style, system };
}

/** 3+1 专属槽位校验：前 3 槽仅限当前 12 点钟对齐流派（及阵型专属牌） */
export function isDirectiveAllowedInExclusiveSlots(def: V6DirectiveDef, alignedStyle: TacticalStyle): boolean {
  return def.style === alignedStyle || def.source === 'formation';
}

/** 3+1 专属技能槽校验：F1~F3 仅限当前 12 点钟对齐流派（及阵型/核心技能） */
export function isSkillAllowedInExclusiveSlots(sk: V6ActiveSkillDef, alignedStyle: TacticalStyle): boolean {
  return sk.style === alignedStyle || sk.source === 'formation' || sk.source === 'core';
}

/** 创建默认 V6 战术书状态（自动对齐开局打法与防线体系，不预解锁任何节点，由开局 4pt 自由构筑） */
export function createDefaultAstrolabeState(
  initialStyle: TacticalStyle = 'balanced',
  initialFormation: FormationName = '4-3-3'
): V6AstrolabeState {
  const styleIdx = Math.max(0, OUTER_RING_STYLES.indexOf(initialStyle));
  const sys = getDefenseSystem(initialFormation);
  const sysIdx = Math.max(0, INNER_RING_SYSTEMS.indexOf(sys));
  const outerRingStep = (6 - styleIdx) % 6;
  const innerRingStep = (3 - sysIdx) % 3;

  return {
    outerRingStep,
    innerRingStep,
    locked: false,
    unlockedPassives: [],
    unlockedDirectives: [],
    directiveSatellites: {},
    unlockedSkills: [],
    skillBranchChoice: {},
    unlockedFusions: [],
    fusionBranchChoice: {},
    unlockedMasterySeals: [],
    coreUnlocked: false,
    checkpointPools: {
      s1: [],
      s2: [],
      s3: [],
      s4: [],
    },
    useUniversalPool: true,
    equippedSkills: [],
    styleLoadouts: {},
    fogCleared: false,
    freeRespecAvailable: true,
  };
}

/** 规范化存档中的 V6 星盘（兼容旧存档与 p20/p45/p70 存档平滑迁移，保留空数组不回填默认节点） */
export function ensureV6AstrolabeState(
  raw: Partial<V6AstrolabeState> | undefined,
  fallbackStyle: TacticalStyle,
  fallbackFormation: FormationName
): V6AstrolabeState {
  const base = createDefaultAstrolabeState(fallbackStyle, fallbackFormation);
  if (!raw) return base;
  const rawPools = (raw.checkpointPools ?? {}) as Partial<Record<string, string[]>>;
  const pS1 = rawPools.s1 ?? rawPools.p20 ?? base.checkpointPools.s1;
  const pS2 = rawPools.s2 ?? rawPools.p20 ?? base.checkpointPools.s2;
  const pS3 = rawPools.s3 ?? rawPools.p45 ?? base.checkpointPools.s3;
  const pS4 = rawPools.s4 ?? rawPools.p70 ?? base.checkpointPools.s4;
  return {
    ...base,
    ...raw,
    unlockedPassives: Array.isArray(raw.unlockedPassives) ? raw.unlockedPassives : base.unlockedPassives,
    unlockedDirectives: Array.isArray(raw.unlockedDirectives) ? raw.unlockedDirectives : base.unlockedDirectives,
    directiveSatellites: raw.directiveSatellites ?? {},
    unlockedSkills: Array.isArray(raw.unlockedSkills) ? raw.unlockedSkills : base.unlockedSkills,
    skillBranchChoice: raw.skillBranchChoice ?? base.skillBranchChoice,
    unlockedFusions: Array.isArray(raw.unlockedFusions) ? raw.unlockedFusions : [],
    fusionBranchChoice: raw.fusionBranchChoice ?? {},
    unlockedMasterySeals: Array.isArray(raw.unlockedMasterySeals) ? raw.unlockedMasterySeals : [],
    checkpointPools: {
      s1: pS1.slice(0, 4),
      s2: pS2.slice(0, 4),
      s3: pS3.slice(0, 4),
      s4: pS4.slice(0, 4),
    },
    equippedSkills: Array.isArray(raw.equippedSkills) ? raw.equippedSkills.slice(0, 4) : base.equippedSkills,
    styleLoadouts: raw.styleLoadouts ?? {},
  };
}

/** T7 新手渐进解雾判断 */
export function isStyleVisibleInFog(
  state: V6AstrolabeState,
  style: TacticalStyle,
  clubTier: number,
  primaryStyle: TacticalStyle
): boolean {
  if (state.fogCleared || clubTier <= 5) return true;
  const pIdx = OUTER_RING_STYLES.indexOf(primaryStyle);
  const sIdx = OUTER_RING_STYLES.indexOf(style);
  if (clubTier === 6) {
    const dist = Math.min((sIdx - pIdx + 6) % 6, (pIdx - sIdx + 6) % 6);
    return dist <= 1;
  }
  return style === primaryStyle;
}

/** 检查某流派宗师印是否满足前置（点亮该流派≥2张满3卫星手牌 + ≥2个该流派主动技） */
export function canUnlockMasterySeal(state: V6AstrolabeState, style: TacticalStyle): { ok: boolean; reason?: string } {
  const maxedDirs = state.unlockedDirectives.filter(id => {
    const d = V6_DIRECTIVE_MAP[id];
    const sats = state.directiveSatellites[id] ?? [];
    return d?.style === style && sats.length >= 3;
  }).length;
  const styleSkills = state.unlockedSkills.filter(id => V6_ACTIVE_SKILL_MAP[id]?.style === style).length;
  if (maxedDirs < 2) return { ok: false, reason: t('v6.seal.need_dirs', { style: STYLE_LABELS[style].short, cur: maxedDirs }) };
  if (styleSkills < 2) return { ok: false, reason: t('v6.seal.need_skills', { style: STYLE_LABELS[style].short, cur: styleSkills }) };
  return { ok: true };
}

export type TacticalBookRef =
  | { kind: 'style'; style: TacticalStyle }
  | { kind: 'system'; system: DefenseSystem };

export interface TacticalBookProgress {
  book: TacticalBookRef;
  key: string;
  title: string;
  shortTitle: string;
  color: string;
  unlocked: number;
  total: number;
  remaining: number;
  pct: number;
  completed: boolean;
}

export interface MasterySealLevelInfo {
  level: number;
  maxLevel: number;
  completedBooks: number;
  allStatBonus: number;
  totalFootballUnlocked: boolean;
  extraSegmentTp: number;
  extraStartingShields: number;
  currentSummary: string;
  nextMilestoneLabel: string;
}

/** 轻快版单本手稿完成度计算（点亮该书全部基础节点即达 100%，3 阶卫星作为额外精修金星不卡完成度） */
export function getTacticalBookProgress(
  state: V6AstrolabeState,
  book: TacticalBookRef
): TacticalBookProgress {
  if (book.kind === 'style') {
    const info = STYLE_LABELS[book.style];
    const passives = V6_STYLE_PASSIVES.filter(p => p.style === book.style);
    const dirs = V6_DIRECTIVES.filter(d => d.source === 'style' && d.style === book.style);
    const skills = V6_ACTIVE_SKILLS.filter(s => s.source === 'style' && s.style === book.style);
    const total = passives.length + dirs.length + skills.length;
    const unlocked =
      passives.filter(p => state.unlockedPassives.includes(p.id)).length +
      dirs.filter(d => state.unlockedDirectives.includes(d.id)).length +
      skills.filter(s => state.unlockedSkills.includes(s.id)).length;
    const pct = total > 0 ? Math.min(100, Math.round((unlocked / total) * 100)) : 0;
    return {
      book,
      key: `style:${book.style}`,
      title: info.name,
      shortTitle: info.short,
      color: info.color,
      unlocked,
      total,
      remaining: Math.max(0, total - unlocked),
      pct,
      completed: total > 0 && unlocked >= total,
    };
  }
  const info = SYSTEM_LABELS[book.system];
  const passives = V6_SYSTEM_PASSIVES.filter(p => p.system === book.system);
  const total = passives.length;
  const unlocked = passives.filter(p => state.unlockedPassives.includes(p.id)).length;
  const pct = total > 0 ? Math.min(100, Math.round((unlocked / total) * 100)) : 0;
  return {
    book,
    key: `system:${book.system}`,
    title: info.name,
    shortTitle: t(`v6.sys.${book.system}.short`),
    color: info.color,
    unlocked,
    total,
    remaining: Math.max(0, total - unlocked),
    pct,
    completed: total > 0 && unlocked >= total,
  };
}

/** 书架全部 9 本手稿（6 战术流派 + 3 基础防线）完成度列表 */
export function getAllTacticalBooksProgress(state: V6AstrolabeState): TacticalBookProgress[] {
  return [
    ...OUTER_RING_STYLES.map(style => getTacticalBookProgress(state, { kind: 'style', style })),
    ...INNER_RING_SYSTEMS.map(system => getTacticalBookProgress(state, { kind: 'system', system })),
  ];
}

export interface CrossStyleAllowance {
  level: number;
  maxWildcardDirectives: number;
  maxWildcardSkills: number;
  allowCrossStylePassives: boolean;
  label: string;
}

/**
 * 宗师印跨流派解锁阶梯（Lv.0~Lv.6+）：
 * - Lv.0: 0 跨流派槽位 (4+0 仅限本流派)
 * - Lv.1: 1 张跨流派手牌 + 1 个跨流派主动技 (3+1)
 * - Lv.2: 跨流派已解锁被动在比赛中全面生效
 * - Lv.3: 2 张跨流派手牌 + 2 个跨流派主动技 (2+2) · 觉醒全攻全守
 * - Lv.4~5: 3 张跨流派手牌 + 3 个跨流派主动技 (1+3)
 * - Lv.6+: 4/4 全流派无限制自由混搭 · 每赛段 +1 TP
 */
export function getCrossStyleAllowance(state: V6AstrolabeState): CrossStyleAllowance {
  const { level } = getMasterySealLevelInfo(state);
  if (level >= 6) {
    return { level, maxWildcardDirectives: 4, maxWildcardSkills: 4, allowCrossStylePassives: true, label: t('v6.cross.all') };
  }
  if (level >= 4) {
    return { level, maxWildcardDirectives: 3, maxWildcardSkills: 3, allowCrossStylePassives: true, label: '1+3' };
  }
  if (level >= 3) {
    return { level, maxWildcardDirectives: 2, maxWildcardSkills: 2, allowCrossStylePassives: true, label: '2+2' };
  }
  if (level >= 2) {
    return { level, maxWildcardDirectives: 1, maxWildcardSkills: 1, allowCrossStylePassives: true, label: '3+1' };
  }
  if (level >= 1) {
    return { level, maxWildcardDirectives: 1, maxWildcardSkills: 1, allowCrossStylePassives: false, label: '3+1' };
  }
  return { level, maxWildcardDirectives: 0, maxWildcardSkills: 0, allowCrossStylePassives: false, label: '4+0' };
}

/**
 * 宗师印总等级（Lv.0 ~ Lv.9）：
 * - 每将 1 本手稿练满 100%（轻快版），宗师印自动 +1 级（兼容旧存档已点亮的 unlockedMasterySeals）
 * - 每升 1 级永久全队五维 +1（传/射/防/速/冷静）
 * - Lv.1 解锁 3+1 跨流派手牌与主动技；Lv.2 解锁跨流派被动生效
 * - Lv.3 解锁 2+2 跨流派并觉醒【★ 超级宗师 · 全攻全守】与终极技《全军破限》
 * - Lv.4 解锁 1+3 跨流派；Lv.6 解锁全流派 4/4 自由混搭且每赛段基础补给 +1 TP（3→4 TP）
 * - Lv.9 满级烫金宗师印：开局额外 +1 层【绝杀护盾】
 */
export function getMasterySealLevelInfo(state: V6AstrolabeState): MasterySealLevelInfo {
  const books = getAllTacticalBooksProgress(state);
  const completedBooks = books.filter(b => b.completed).length;
  const level = Math.min(9, Math.max(completedBooks, state.unlockedMasterySeals.length));
  const totalFootballUnlocked = state.coreUnlocked || level >= 3;
  const extraSegmentTp = level >= 6 || state.unlockedMasterySeals.length >= 6 ? 1 : 0;
  const extraStartingShields = level >= 9 ? 1 : 0;

  const perks: string[] = [];
  if (level > 0) perks.push(t('v6.perk.all_stat', { lv: level }));
  if (level >= 6) perks.push(t('v6.perk.cross_all'));
  else if (level >= 4) perks.push(t('v6.perk.cross_13'));
  else if (level >= 3) perks.push(t('v6.perk.cross_22'));
  else if (level >= 1) perks.push(t('v6.perk.cross_31'));
  if (level >= 2) perks.push(t('v6.perk.cross_passive'));
  if (totalFootballUnlocked) perks.push(t('v6.perk.total_football'));
  if (extraSegmentTp > 0) perks.push(t('v6.perk.extra_tp'));
  if (extraStartingShields > 0) perks.push(t('v6.perk.extra_shield'));
  const currentSummary = perks.length > 0 ? perks.join(' · ') : t('v6.perk.default_summary');

  let nextMilestoneLabel = t('v6.mile.max');
  if (level === 0) {
    nextMilestoneLabel = t('v6.mile.lv1');
  } else if (level === 1) {
    nextMilestoneLabel = t('v6.mile.lv2');
  } else if (level === 2) {
    nextMilestoneLabel = t('v6.mile.lv3');
  } else if (level === 3) {
    nextMilestoneLabel = t('v6.mile.lv4');
  } else if (level < 6) {
    nextMilestoneLabel = t('v6.mile.to6', { next: level + 1 });
  } else if (level < 9) {
    nextMilestoneLabel = t('v6.mile.to9', { next: level + 1 });
  }

  return {
    level,
    maxLevel: 9,
    completedBooks,
    allStatBonus: level,
    totalFootballUnlocked,
    extraSegmentTp,
    extraStartingShields,
    currentSummary,
    nextMilestoneLabel,
  };
}

/** 解锁节点后自动检测 100% 完本并同步宗师印等级、流派宗师终极技与 Lv.3 全攻全守觉醒 */
export function syncBookshelfMasteryUnlocks(state: V6AstrolabeState): {
  newlyCompletedTitles: string[];
  level: number;
} {
  const newlyCompletedTitles: string[] = [];
  for (const style of OUTER_RING_STYLES) {
    const prog = getTacticalBookProgress(state, { kind: 'style', style });
    if (!prog.completed) continue;
    const seal = V6_MASTERY_SEALS.find(s => s.style === style);
    if (seal && !state.unlockedMasterySeals.includes(seal.id)) {
      state.unlockedMasterySeals.push(seal.id);
      if (!state.unlockedSkills.includes(seal.activeSkillId)) {
        state.unlockedSkills.push(seal.activeSkillId);
        state.skillBranchChoice[seal.activeSkillId] = 'A';
      }
      newlyCompletedTitles.push(prog.title);
    }
  }
  const info = getMasterySealLevelInfo(state);
  if (info.level >= 3 && !state.coreUnlocked) {
    state.coreUnlocked = true;
    if (!state.unlockedSkills.includes('sk_ult_core')) {
      state.unlockedSkills.push('sk_ult_core');
      state.skillBranchChoice['sk_ult_core'] = 'A';
    }
  }
  return { newlyCompletedTitles, level: info.level };
}

/** 圆心【★ 超级宗师】解锁判定（宗师印 Lv.3 或兼容旧双轨条件） */
export function canUnlockCore(state: V6AstrolabeState): { ok: boolean; track?: 'multi' | 'mono'; reason: string } {
  const sealInfo = getMasterySealLevelInfo(state);
  if (sealInfo.level >= 3) {
    return { ok: true, track: 'multi', reason: t('v6.core.ok_multi', { lv: sealInfo.level }) };
  }
  for (const sealId of state.unlockedMasterySeals) {
    const seal = V6_MASTERY_SEAL_MAP[sealId];
    if (!seal) continue;
    const fusionsOfStyle = state.unlockedFusions.filter(fid => V6_FUSION_MAP[fid]?.style === seal.style).length;
    const maxedDirsOfStyle = state.unlockedDirectives.filter(did => {
      const d = V6_DIRECTIVE_MAP[did];
      return d?.style === seal.style && (state.directiveSatellites[did]?.length ?? 0) >= 3;
    }).length;
    if (fusionsOfStyle >= 2 && maxedDirsOfStyle >= 6) {
      return { ok: true, track: 'mono', reason: t('v6.core.ok_mono', { style: STYLE_LABELS[seal.style].short }) };
    }
  }
  return {
    ok: false,
    reason: t('v6.core.need', { lv: sealInfo.level }),
  };
}

/** 计算已消耗的可退还点数（仅返还实际付费解锁节点；跳过完本/融合免费附赠的宗师印、终极技、融合专属牌与自动觉醒圆心） */
export function calcRefundablePoints(
  state: V6AstrolabeState,
  _initialStyle?: TacticalStyle,
  _initialFormation?: FormationName
): number {
  let total = 0;
  for (const pid of state.unlockedPassives) {
    total += V6_PASSIVE_MAP[pid]?.unlockCost ?? 1;
  }
  const unlockedFusionRoyalDirs = new Set<string>();
  for (const fid of state.unlockedFusions) {
    const f = V6_FUSION_MAP[fid];
    total += f?.unlockCost ?? 3;
    if (f?.royalDirectiveId) unlockedFusionRoyalDirs.add(f.royalDirectiveId);
  }
  for (const did of state.unlockedDirectives) {
    const d = V6_DIRECTIVE_MAP[did];
    // 融合奇点解锁时免费附赠的 royalDirectiveId 不重复退点（其卫星强化若手动点亮则正常退还）
    if (d?.source !== 'fusion' && !unlockedFusionRoyalDirs.has(did)) {
      total += d?.unlockCost ?? 2;
    }
    for (const sat of state.directiveSatellites[did] ?? []) {
      total += d?.satellites?.[sat]?.cost ?? (sat === 'C' ? 2 : 1);
    }
  }
  for (const sid of state.unlockedSkills) {
    const sk = V6_ACTIVE_SKILL_MAP[sid];
    // 宗师终极技与圆心终极技均为随宗师印/圆心免费附赠，不可单独购买也不应重复退点
    if (sk?.source === 'mastery' || sk?.source === 'core') continue;
    total += sk?.unlockCost ?? 2;
  }
  // 统计由 100% 完本自动免费点亮的宗师印与圆心，防止洗点刷点
  const completedStyles = new Set<TacticalStyle>();
  let completedBooks = 0;
  for (const book of getAllTacticalBooksProgress(state)) {
    if (book.completed) {
      completedBooks++;
      if (book.book.kind === 'style') completedStyles.add(book.book.style);
    }
  }
  for (const mid of state.unlockedMasterySeals) {
    const seal = V6_MASTERY_SEAL_MAP[mid];
    if (seal && completedStyles.has(seal.style)) continue;
    total += seal?.unlockCost ?? 3;
  }
  if (state.coreUnlocked && completedBooks < 3) {
    total += 5;
  }
  return total;
}

export interface RiskDisplaySegment {
  text: string;
  strike?: boolean;
  color?: string;
}

/**
 * 计算某张临场指令的负面代价展示分段（跨流派被动对冲删除线）：
 * - 仅当宗师印达 Lv.2+（allowCrossStylePassives === true）且已解锁的跨流派被动实际抵消了该手牌负面词条时，
 *   才对原负面数值加删除线并紧跟对冲后的净值；
 * - 绝不对未解锁被动提供任何提前剧透或对冲提示。
 */
export function getDirectiveRiskDisplaySegments(
  directiveId: string,
  state: V6AstrolabeState,
  currentStyle?: TacticalStyle
): RiskDisplaySegment[] {
  const def = V6_DIRECTIVE_MAP[directiveId];
  if (!def || !def.riskSummary) return [];
  const raw = def.riskSummary;

  const crossAllowance = getCrossStyleAllowance(state);
  if (!crossAllowance.allowCrossStylePassives) {
    return [{ text: raw }];
  }

  const activeStyle = currentStyle ?? getAligned12OClock(state).style;
  let crossStaminaMul = 1;
  let crossOppThroughDelta = 0;
  let crossFoulMul = 1;
  let crossOppShotXgPenalty = 0;
  const crossStatBonuses: Array<NonNullable<(typeof V6_PASSIVE_MAP)[string]['statDelta']>> = [];

  for (const pid of state.unlockedPassives) {
    const p = V6_PASSIVE_MAP[pid];
    if (!p || p.source !== 'style' || !p.style || p.style === activeStyle) continue;
    if (p.tacticalMod?.staminaDrainMul && p.tacticalMod.staminaDrainMul < 1) {
      crossStaminaMul *= p.tacticalMod.staminaDrainMul;
    }
    if (p.tacticalMod?.oppThroughPassBonus && p.tacticalMod.oppThroughPassBonus < 0) {
      crossOppThroughDelta += p.tacticalMod.oppThroughPassBonus;
    }
    if (p.tacticalMod?.foulRateMul && p.tacticalMod.foulRateMul < 1) {
      crossFoulMul *= p.tacticalMod.foulRateMul;
    }
    if (p.oppShotXgPenalty && p.oppShotXgPenalty > 0) {
      crossOppShotXgPenalty += p.oppShotXgPenalty;
    }
    if (p.tacticalMod?.oppShotXgPenalty && p.tacticalMod.oppShotXgPenalty > 0) {
      crossOppShotXgPenalty += p.tacticalMod.oppShotXgPenalty;
    }
    if (p.statDelta) {
      crossStatBonuses.push(p.statDelta);
    }
  }

  const HIGHLIGHT = '#4ADE80';
  type Replacement = { start: number; end: number; strikeText: string; netText: string };
  const replacements: Replacement[] = [];

  if (crossStaminaMul < 0.999) {
    const re = /((?:\u4f53\u80fd(?:\u6d88\u8017)?|Stamina(?:\s*drain)?)\s*×)(\d+(?:\.\d+)?)/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(raw)) !== null) {
      const orig = parseFloat(m[2]);
      if (orig > 1) {
        const net = orig * crossStaminaMul;
        replacements.push({
          start: m.index,
          end: m.index + m[0].length,
          strikeText: m[0],
          netText: ` ×${net.toFixed(2)}`,
        });
      }
    }
  }

  if (crossOppThroughDelta < -0.001) {
    const re = /(?:(?:\u5bf9\u624b)?\u76f4\u585e|(?:Enemy\s+)?Through\s*balls?\s*)\+(\d+)%/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(raw)) !== null) {
      const origPct = parseInt(m[1], 10);
      if (origPct > 0) {
        const netPct = Math.max(0, Math.round(origPct + crossOppThroughDelta * 100));
        replacements.push({
          start: m.index,
          end: m.index + m[0].length,
          strikeText: m[0],
          netText: netPct === 0 ? t('v6.risk.offset') : ` +${netPct}%`,
        });
      }
    }
  }

  if (crossFoulMul < 0.999) {
    const re = /((?:\u72af\u89c4(?:\u7387)?|Fouls?)\s*×)(\d+(?:\.\d+)?)/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(raw)) !== null) {
      const orig = parseFloat(m[2]);
      if (orig > 1) {
        const net = orig * crossFoulMul;
        replacements.push({
          start: m.index,
          end: m.index + m[0].length,
          strikeText: m[0],
          netText: ` ×${net.toFixed(2)}`,
        });
      }
    }
  }

  if (crossStatBonuses.length > 0) {
    const statKeyMap: Record<string, 'passing' | 'shooting' | 'defending' | 'pace'> = {
      '\u4f20\u7403': 'passing',
      '\u5c04\u95e8': 'shooting',
      '\u9632\u5b88': 'defending',
      '\u901f\u5ea6': 'pace',
      PAS: 'passing',
      SHO: 'shooting',
      DEF: 'defending',
      PAC: 'pace',
    };
    const re = /(\u524d\u950b|\u524d\u573a|\u4e2d\u573a|\u9632\u7ebf|\u5168\u961f|ATT|MID|DEF|Team)?\s*(\u4f20\u7403|\u5c04\u95e8|\u9632\u5b88|\u901f\u5ea6|PAS|SHO|DEF|PAC)\s*-(\d+)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(raw)) !== null) {
      const prefix = m[1] ?? '';
      const statKey = statKeyMap[m[2]];
      const origPen = parseInt(m[3], 10);
      if (!statKey || origPen <= 0) continue;
      const line: 'ATT' | 'MID' | 'DEF' | 'ALL' =
        prefix === '\u524d\u950b' || prefix === '\u524d\u573a' || prefix === 'ATT'
          ? 'ATT'
          : prefix === '\u4e2d\u573a' || prefix === 'MID'
          ? 'MID'
          : prefix === '\u9632\u7ebf' || prefix === 'DEF'
          ? 'DEF'
          : prefix === '\u5168\u961f' || prefix === 'Team'
          ? 'ALL'
          : (def.baseEffect.targetLine === 'ATT' || def.baseEffect.targetLine === 'MID' || def.baseEffect.targetLine === 'DEF'
            ? def.baseEffect.targetLine
            : 'ALL');
      let offset = 0;
      for (const sd of crossStatBonuses) {
        const val = sd[statKey] ?? 0;
        if (val <= 0) continue;
        const applies = !sd.targetLine || sd.targetLine === 'ALL' || (line !== 'ALL' && sd.targetLine === line);
        if (applies) offset += val;
      }
      if (offset > 0) {
        const netPen = origPen - offset;
        replacements.push({
          start: m.index,
          end: m.index + m[0].length,
          strikeText: m[0],
          netText: netPen <= 0 ? t('v6.risk.offset') : ` -${netPen}`,
        });
      }
    }
  }

  if (crossOppShotXgPenalty > 0.001) {
    const zhMarker = '\u7981\u533a\u9ad8\u5371';
    const enMarker = 'Box Danger';
    const idxZh = raw.indexOf(zhMarker);
    const idxEn = raw.indexOf(enMarker);
    const idx = idxZh >= 0 ? idxZh : idxEn;
    const marker = idxZh >= 0 ? zhMarker : enMarker;
    if (idx >= 0) {
      replacements.push({
        start: idx,
        end: idx + marker.length,
        strikeText: marker,
        netText: t('v6.risk.eased'),
      });
    }
  }

  if (replacements.length === 0) {
    return [{ text: raw }];
  }

  replacements.sort((a, b) => a.start - b.start);
  const segments: RiskDisplaySegment[] = [];
  let cursor = 0;
  for (const rep of replacements) {
    if (rep.start < cursor) continue;
    if (rep.start > cursor) {
      segments.push({ text: raw.slice(cursor, rep.start) });
    }
    segments.push({ text: rep.strikeText, strike: true });
    segments.push({ text: rep.netText, color: HIGHLIGHT });
    cursor = rep.end;
  }
  if (cursor < raw.length) {
    segments.push({ text: raw.slice(cursor) });
  }
  return segments;
}

/** 将某张 V6 三区双刃剑手牌（叠加卫星 A/B/C、契合加成与单赛季暗金附魔/超频）编译为 MatchEngine 可直接执行的 CommandCardEffect */
export function compileDirectiveToEffect(
  directiveId: string,
  state: V6AstrolabeState,
  currentStyle: TacticalStyle,
  currentFormation: FormationName,
  rogue?: V6SeasonRogueState
): CommandCardEffect | null {
  const def: V6DirectiveDef | undefined = V6_DIRECTIVE_MAP[directiveId];
  if (!def) return null;

  const isOverclocked = !!rogue?.overclockedDirectives?.includes(directiveId);
  const tempSatKeys = (rogue?.tempDirectiveSatellites?.[directiveId] ?? [])
    .filter(s => s.remainingRounds > 0)
    .map(s => s.key);
  const sats = new Set<V6SatelliteKey>(
    isOverclocked ? ['A', 'B', 'C'] : [...(state.directiveSatellites[directiveId] ?? []), ...tempSatKeys]
  );
  const tempEnch = rogue?.tempDirectiveEnchants?.[directiveId];
  const enchant = rogue?.directiveEnchants?.[directiveId]
    ?? (tempEnch && tempEnch.remainingRounds > 0 ? tempEnch.enchantId : undefined);
  const effect: CommandCardEffect = {
    id: def.id,
    name: def.name,
    zone: def.zone,
    tendency: def.tendency,
    durationMinutes: def.durationMinutes,
    ...def.baseEffect,
    tacticalMod: def.baseEffect.tacticalMod ? { ...def.baseEffect.tacticalMod } : {},
    immunityFlags: def.baseEffect.immunityFlags ? { ...def.baseEffect.immunityFlags } : {},
    eventHooks: def.baseEffect.eventHooks ? [...def.baseEffect.eventHooks] : [],
  };

  // 同打法/同阵型绿色契合自动减免 20% 负面风险；第4槽绝活位跨流派无惩罚
  const isGreenSynergy =
    (def.style && def.style === currentStyle) ||
    (def.formation && def.formation === currentFormation);
  if (isGreenSynergy && effect.tacticalMod) {
    if ((effect.tacticalMod.oppThroughPassBonus ?? 0) > 0) {
      effect.tacticalMod.oppThroughPassBonus = Math.round(effect.tacticalMod.oppThroughPassBonus! * 0.8 * 100) / 100;
    }
    if ((effect.tacticalMod.staminaDrainMul ?? 1) > 1) {
      effect.tacticalMod.staminaDrainMul = 1 + (effect.tacticalMod.staminaDrainMul! - 1) * 0.8;
    }
  }

  // 卫星 A：双刃同步增幅（正面收益与负面代价同步放大）
  if (sats.has('A')) {
    const sA = def.satellites.A;
    if (sA.extraEffect) mergeCardEffect(effect, sA.extraEffect);
    if (sA.extraHooks?.length) effect.eventHooks = [...(effect.eventHooks ?? []), ...sA.extraHooks];
    if (sA.extraImmunity) effect.immunityFlags = { ...effect.immunityFlags, ...sA.extraImmunity };
  }

  // 卫星 B：强化正面效果
  if (sats.has('B')) {
    const sB = def.satellites.B;
    if (sB.extraEffect) mergeCardEffect(effect, sB.extraEffect);
    if (sB.extraImmunity) effect.immunityFlags = { ...effect.immunityFlags, ...sB.extraImmunity };
  }

  // 卫星 C：宗师质变（挂入事件总线钩子）
  if (sats.has('C')) {
    const sC = def.satellites.C;
    if (sC.extraEffect) mergeCardEffect(effect, sC.extraEffect);
    if (sC.extraHooks?.length) effect.eventHooks = [...(effect.eventHooks ?? []), ...sC.extraHooks];
    if (sC.extraImmunity) effect.immunityFlags = { ...effect.immunityFlags, ...sC.extraImmunity };
  }

  // 单赛季肉鸽暗金附魔加成
  let extraDur = 0;
  if (enchant === 'zero_risk') {
    if (effect.tacticalMod) {
      if ((effect.tacticalMod.oppThroughPassBonus ?? 0) > 0) effect.tacticalMod.oppThroughPassBonus = 0;
      if ((effect.tacticalMod.oppLongShotBonus ?? 0) > 0) effect.tacticalMod.oppLongShotBonus = 0;
      if ((effect.tacticalMod.staminaDrainMul ?? 1) > 1) effect.tacticalMod.staminaDrainMul = 1.0;
      if ((effect.tacticalMod.foulRateMul ?? 1) > 1) effect.tacticalMod.foulRateMul = 1.0;
    }
    if ((effect.passingDelta ?? 0) < 0) effect.passingDelta = 0;
    if ((effect.shootingDelta ?? 0) < 0) effect.shootingDelta = 0;
    if ((effect.defendingDelta ?? 0) < 0) effect.defendingDelta = 0;
    if ((effect.paceDelta ?? 0) < 0) effect.paceDelta = 0;
  } else if (enchant === 'long_duration') {
    extraDur += 10;
  } else if (enchant === 'lead_fortress') {
    effect.defendingDelta = (effect.defendingDelta ?? 0) + 6;
    effect.tacticalMod = effect.tacticalMod ?? {};
    effect.tacticalMod.blockBonus = (effect.tacticalMod.blockBonus ?? 0) + 0.12;
  } else if (enchant === 'trail_frenzy') {
    effect.shootingDelta = (effect.shootingDelta ?? 0) + 8;
    if (!effect.mechanic) effect.mechanic = 'blood_frenzy';
  } else if (enchant === 'cd_charge') {
    effect.eventHooks = [
      ...(effect.eventHooks ?? []),
      { trigger: 'onShot', action: 'cutSkillCd', value: 2, maxPerBuff: 2 },
      { trigger: 'onTackle', action: 'cutSkillCd', value: 2, maxPerBuff: 2 },
    ];
  }

  // 阵型/奇点/宗师印持续时长加成
  for (const pid of state.unlockedPassives) {
    const p = V6_PASSIVE_MAP[pid];
    if (p?.formation === currentFormation && p.directiveDurationBonus && (!p.directiveZoneBonus || p.directiveZoneBonus === def.zone)) {
      extraDur += p.directiveDurationBonus;
    }
  }
  for (const fid of state.unlockedFusions) {
    const f = V6_FUSION_MAP[fid];
    const br = state.fusionBranchChoice[fid] === 'B' ? f?.branchB : f?.branchA;
    if (br?.directiveDurationBonus) extraDur += br.directiveDurationBonus;
  }
  if (def.style === 'tiki_taka' && state.unlockedMasterySeals.includes('seal_tt')) {
    extraDur += 5;
  }
  if (state.unlockedMasterySeals.includes('seal_gp') && effect.tacticalMod && (effect.tacticalMod.staminaDrainMul ?? 1) > 1) {
    effect.tacticalMod.staminaDrainMul = 1 + (effect.tacticalMod.staminaDrainMul! - 1) * 0.75;
  }
  effect.durationMinutes += extraDur;

  return effect;
}

function mergeCardEffect(target: CommandCardEffect, patch: Partial<CommandCardEffect>): void {
  if (patch.passingDelta) target.passingDelta = (target.passingDelta ?? 0) + patch.passingDelta;
  if (patch.shootingDelta) target.shootingDelta = (target.shootingDelta ?? 0) + patch.shootingDelta;
  if (patch.defendingDelta) target.defendingDelta = (target.defendingDelta ?? 0) + patch.defendingDelta;
  if (patch.paceDelta) target.paceDelta = (target.paceDelta ?? 0) + patch.paceDelta;
  if (patch.composureDelta) target.composureDelta = (target.composureDelta ?? 0) + patch.composureDelta;
  if (patch.goalkeepingDelta) target.goalkeepingDelta = (target.goalkeepingDelta ?? 0) + patch.goalkeepingDelta;
  if (patch.fitnessInstantDelta) target.fitnessInstantDelta = (target.fitnessInstantDelta ?? 0) + patch.fitnessInstantDelta;
  if (patch.penaltyAllDefDelta !== undefined) target.penaltyAllDefDelta = (target.penaltyAllDefDelta ?? 0) + patch.penaltyAllDefDelta;
  if (patch.mechanic) target.mechanic = patch.mechanic;
  if (patch.chemistryMod) {
    target.chemistryMod = {
      scope: patch.chemistryMod.scope,
      delta: (target.chemistryMod?.delta ?? 0) + patch.chemistryMod.delta,
    };
  }
  if (patch.oppDebuff) {
    target.oppDebuff = {
      oppFitnessDelta: (target.oppDebuff?.oppFitnessDelta ?? 0) + (patch.oppDebuff.oppFitnessDelta ?? 0),
      oppComposureDelta: (target.oppDebuff?.oppComposureDelta ?? 0) + (patch.oppDebuff.oppComposureDelta ?? 0),
    };
  }
  if (patch.affix) target.affix = patch.affix;
  if (patch.tacticalMod) {
    target.tacticalMod = target.tacticalMod ?? {};
    const tm = target.tacticalMod;
    const pm = patch.tacticalMod;
    if (pm.lineShift) tm.lineShift = (tm.lineShift ?? 0) + pm.lineShift;
    if (pm.overlapDepthBonus) tm.overlapDepthBonus = (tm.overlapDepthBonus ?? 0) + pm.overlapDepthBonus;
    if (pm.dualOverlap) tm.dualOverlap = true;
    if (pm.boxCrashBonus) tm.boxCrashBonus = (tm.boxCrashBonus ?? 0) + pm.boxCrashBonus;
    if (pm.pressDistBonus) tm.pressDistBonus = (tm.pressDistBonus ?? 0) + pm.pressDistBonus;
    if (pm.shortPassBias) tm.shortPassBias = (tm.shortPassBias ?? 0) + pm.shortPassBias;
    if (pm.throughPassBias) tm.throughPassBias = (tm.throughPassBias ?? 0) + pm.throughPassBias;
    if (pm.crossBias) tm.crossBias = (tm.crossBias ?? 0) + pm.crossBias;
    if (pm.longShotBias) tm.longShotBias = (tm.longShotBias ?? 0) + pm.longShotBias;
    if (pm.gkQuickLaunch) tm.gkQuickLaunch = true;
    if (pm.staminaDrainMul) tm.staminaDrainMul = (tm.staminaDrainMul ?? 1) * pm.staminaDrainMul;
    if (pm.tempoMul) tm.tempoMul = (tm.tempoMul ?? 1) * pm.tempoMul;
    if (pm.foulRateMul) tm.foulRateMul = (tm.foulRateMul ?? 1) * pm.foulRateMul;
    if (pm.cornerRateMul) tm.cornerRateMul = (tm.cornerRateMul ?? 1) * pm.cornerRateMul;
    if (pm.freeKickRateMul) tm.freeKickRateMul = (tm.freeKickRateMul ?? 1) * pm.freeKickRateMul;
    if (pm.blockBonus) tm.blockBonus = (tm.blockBonus ?? 0) + pm.blockBonus;
    if (pm.oppThroughPassBonus) tm.oppThroughPassBonus = (tm.oppThroughPassBonus ?? 0) + pm.oppThroughPassBonus;
    if (pm.oppLongShotBonus) tm.oppLongShotBonus = (tm.oppLongShotBonus ?? 0) + pm.oppLongShotBonus;
    if (pm.interceptRangeBonus) tm.interceptRangeBonus = (tm.interceptRangeBonus ?? 0) + pm.interceptRangeBonus;
    if (pm.offsideTrapBonus) tm.offsideTrapBonus = (tm.offsideTrapBonus ?? 0) + pm.offsideTrapBonus;
    if (pm.oppStaminaDrainPerMin) tm.oppStaminaDrainPerMin = (tm.oppStaminaDrainPerMin ?? 0) + pm.oppStaminaDrainPerMin;
  }
}

export interface CompiledV6MatchPayload {
  tacticalMods: TacticalMods;
  v6PassiveHooks: EventHookRule[];
  v6ImmunityFlags: ImmunityFlags;
  v6TotalFootballMaster: boolean;
  v6SkillTempRankBonus: number;
  v6SkillDualBranch: boolean;
  v6StartingShields: number;
  v6MaxCounterStacks: number;
  equippedSkills: EquippedActiveSkill[];
  checkpointTpBase: number;
  maxCarryTp: number;
  maxPlaysPerSegment: number;
  hasEmergencyCall: boolean;
  relics: V6RelicId[];
  relicLevels: Partial<Record<V6RelicId, V6RelicLevel>>;
  lineStatDeltas: Array<{
    targetLine?: CommandCardEffect['targetLine'];
    passing?: number;
    shooting?: number;
    defending?: number;
    pace?: number;
    composure?: number;
    goalkeeping?: number;
  }>;
}

/** 赛前一键编译整个 V6 星盘（被动 + 融合奇点 + 宗师印 + 圆心 + 装备主动技 + 单赛季肉鸽圣物）为 MatchEngine 注入包 */
export function compileAstrolabeToMatchSetup(
  state: V6AstrolabeState,
  currentFormation: FormationName,
  currentStyle: TacticalStyle,
  rogue?: V6SeasonRogueState
): CompiledV6MatchPayload {
  const curSys = getDefenseSystem(currentFormation);
  const relics = new Set<V6RelicId>(rogue?.seasonRelics ?? []);
  const relicLevels: Partial<Record<V6RelicId, V6RelicLevel>> = {};
  for (const rid of relics) {
    relicLevels[rid] = getRelicLevel(rogue, rid);
  }
  const overloadedSkillSet = new Set<string>(rogue?.overloadedSkills ?? []);
  const tacticalMods: TacticalMods = {};
  const v6PassiveHooks: EventHookRule[] = [];
  const v6ImmunityFlags: ImmunityFlags = {};
  let v6SkillTempRankBonus = 0;
  let v6SkillDualBranch = false;
  const glovesLv = relicLevels.san_siro_gloves ?? 0;
  let v6StartingShields = glovesLv >= 3 ? 1 : 0;
  let v6MaxCounterStacks = 2;
  const lineStatDeltas: CompiledV6MatchPayload['lineStatDeltas'] = [];

  const addMod = (m?: Partial<TacticalMods>) => {
    if (!m) return;
    if (m.lineShift) tacticalMods.lineShift = (tacticalMods.lineShift ?? 0) + m.lineShift;
    if (m.overlapDepthBonus) tacticalMods.overlapDepthBonus = (tacticalMods.overlapDepthBonus ?? 0) + m.overlapDepthBonus;
    if (m.dualOverlap) tacticalMods.dualOverlap = true;
    if (m.falseNineDrop) tacticalMods.falseNineDrop = (tacticalMods.falseNineDrop ?? 0) + m.falseNineDrop;
    if (m.boxCrashBonus) tacticalMods.boxCrashBonus = (tacticalMods.boxCrashBonus ?? 0) + m.boxCrashBonus;
    if (m.pressDistBonus) tacticalMods.pressDistBonus = (tacticalMods.pressDistBonus ?? 0) + m.pressDistBonus;
    if (m.extraPresser) tacticalMods.extraPresser = true;
    if (m.shortPassBias) tacticalMods.shortPassBias = (tacticalMods.shortPassBias ?? 0) + m.shortPassBias;
    if (m.throughPassBias) tacticalMods.throughPassBias = (tacticalMods.throughPassBias ?? 0) + m.throughPassBias;
    if (m.crossBias) tacticalMods.crossBias = (tacticalMods.crossBias ?? 0) + m.crossBias;
    if (m.longShotBias) tacticalMods.longShotBias = (tacticalMods.longShotBias ?? 0) + m.longShotBias;
    if (m.gkQuickLaunch) tacticalMods.gkQuickLaunch = true;
    if (m.staminaDrainMul) tacticalMods.staminaDrainMul = (tacticalMods.staminaDrainMul ?? 1) * m.staminaDrainMul;
    if (m.cornerRateMul) tacticalMods.cornerRateMul = (tacticalMods.cornerRateMul ?? 1) * m.cornerRateMul;
    if (m.freeKickRateMul) tacticalMods.freeKickRateMul = (tacticalMods.freeKickRateMul ?? 1) * m.freeKickRateMul;
    if (m.blockBonus) tacticalMods.blockBonus = (tacticalMods.blockBonus ?? 0) + m.blockBonus;
    if (m.tempoMul) tacticalMods.tempoMul = (tacticalMods.tempoMul ?? 1) * m.tempoMul;
    if (m.foulRateMul) tacticalMods.foulRateMul = (tacticalMods.foulRateMul ?? 1) * m.foulRateMul;
    if (m.oppShotXgPenalty) tacticalMods.oppShotXgPenalty = (tacticalMods.oppShotXgPenalty ?? 0) + m.oppShotXgPenalty;
    if (m.oppThroughPassBonus) tacticalMods.oppThroughPassBonus = (tacticalMods.oppThroughPassBonus ?? 0) + m.oppThroughPassBonus;
    if (m.interceptRangeBonus) tacticalMods.interceptRangeBonus = (tacticalMods.interceptRangeBonus ?? 0) + m.interceptRangeBonus;
    if (m.interceptProbBonus) tacticalMods.interceptProbBonus = (tacticalMods.interceptProbBonus ?? 0) + m.interceptProbBonus;
    if (m.oppLongShotBonus) tacticalMods.oppLongShotBonus = (tacticalMods.oppLongShotBonus ?? 0) + m.oppLongShotBonus;
    if (m.offsideTrapBonus) tacticalMods.offsideTrapBonus = (tacticalMods.offsideTrapBonus ?? 0) + m.offsideTrapBonus;
    if (m.oppStaminaDrainPerMin) tacticalMods.oppStaminaDrainPerMin = (tacticalMods.oppStaminaDrainPerMin ?? 0) + m.oppStaminaDrainPerMin;
  };

  if (relics.has('comeback_gene')) {
    const cgLv = relicLevels.comeback_gene ?? 1;
    v6PassiveHooks.push({ trigger: 'onConcede', action: 'cutSkillCd', value: cgLv >= 3 ? 8 : cgLv === 2 ? 6 : 4 });
  }
  if (relics.has('super_bench')) {
    v6PassiveHooks.push({ trigger: 'onSubIn', action: 'triggerMiniBuff', miniBuffPreset: 'pace_burst' });
  }
  if (relics.has('deadball_mage')) {
    const dbLv = relicLevels.deadball_mage ?? 1;
    const mul = dbLv >= 3 ? 1.52 : dbLv === 2 ? 1.38 : 1.25;
    addMod({ cornerRateMul: mul, freeKickRateMul: mul });
  }
  if (glovesLv >= 1) {
    lineStatDeltas.push({ targetLine: 'GK', goalkeeping: glovesLv >= 2 ? 6 : 4 });
    addMod({ blockBonus: glovesLv >= 3 ? 0.08 : glovesLv === 2 ? 0.07 : 0.04 });
  }
  if (relics.has('clutch_clock')) {
    const ccLv = relicLevels.clutch_clock ?? 1;
    lineStatDeltas.push({ targetLine: 'ALL', composure: ccLv * 2 });
  }
  if (relics.has('home_crowd')) {
    const hcLv = relicLevels.home_crowd ?? 1;
    lineStatDeltas.push({
      targetLine: 'ALL',
      composure: hcLv >= 3 ? 6 : hcLv === 2 ? 4 : 2,
      pace: hcLv >= 3 ? 3 : hcLv === 2 ? 2 : 1,
      passing: hcLv >= 3 ? 2 : 0,
    });
  }
  if (relics.has('allweather_boots')) {
    const abLv = relicLevels.allweather_boots ?? 1;
    addMod({ staminaDrainMul: abLv >= 3 ? 0.78 : abLv === 2 ? 0.85 : 0.92 });
    if (abLv >= 3) lineStatDeltas.push({ targetLine: 'ALL', pace: 2 });
  }
  if (relics.has('captain_armband')) {
    const caLv = relicLevels.captain_armband ?? 1;
    lineStatDeltas.push({
      targetLine: 'ALL',
      passing: caLv >= 3 ? 5 : caLv === 2 ? 3 : 2,
      composure: caLv >= 3 ? 5 : caLv === 2 ? 3 : 2,
      defending: caLv >= 3 ? 3 : caLv === 2 ? 2 : 0,
    });
  }

  // 1. 汇总已解锁且生效的被动（宗师印 Lv.2 起允许跨流派已解锁被动在比赛中生效）
  const crossAllowance = getCrossStyleAllowance(state);
  for (const pid of state.unlockedPassives) {
    const p = V6_PASSIVE_MAP[pid];
    if (!p) continue;
    if (p.source === 'system' && p.system !== curSys) continue;
    if (p.source === 'formation' && p.formation !== currentFormation) continue;
    if (p.source === 'style' && p.style && p.style !== currentStyle && !crossAllowance.allowCrossStylePassives) continue;
    addMod(p.tacticalMod);
    addMod({
      cornerRateMul: p.cornerRateMul,
      freeKickRateMul: p.freeKickRateMul,
      oppShotXgPenalty: p.oppShotXgPenalty,
      blockBonus: p.blockBonus,
    });
    if (p.statDelta) lineStatDeltas.push(p.statDelta);
    if (p.hooks?.length) v6PassiveHooks.push(...p.hooks);
    if (p.immunityFlags) Object.assign(v6ImmunityFlags, p.immunityFlags);
    if (p.startingShields) v6StartingShields += p.startingShields;
    if (p.maxCounterStacks) v6MaxCounterStacks = Math.max(v6MaxCounterStacks, p.maxCounterStacks);
  }

  // 2. 汇总当前盘面正对且已解锁的融合奇点 + 本赛季跨界借用奇点
  const alignedIds = new Set(getAlignedFusions(state.outerRingStep, state.innerRingStep).map(a => a.fusion.id));
  const applyFusionBranch = (fid: string, branchKey: 'A' | 'B') => {
    const f = V6_FUSION_MAP[fid];
    if (!f) return;
    const br = branchKey === 'B' ? f.branchB : f.branchA;
    addMod(br.tacticalMod);
    if (br.hooks?.length) v6PassiveHooks.push(...br.hooks);
    if (br.immunityFlags) Object.assign(v6ImmunityFlags, br.immunityFlags);
    if (br.startingShields) v6StartingShields += br.startingShields;
    if (br.maxCounterStacks) v6MaxCounterStacks = Math.max(v6MaxCounterStacks, br.maxCounterStacks);
    if (br.skillDualBranch) v6SkillDualBranch = true;
    if (br.skillTempRankBonus) v6SkillTempRankBonus += br.skillTempRankBonus;
  };
  for (const fid of state.unlockedFusions) {
    if (!alignedIds.has(fid)) continue;
    applyFusionBranch(fid, state.fusionBranchChoice[fid] === 'B' ? 'B' : 'A');
  }
  if (rogue?.borrowedFusion && !state.unlockedFusions.includes(rogue.borrowedFusion.id)) {
    applyFusionBranch(rogue.borrowedFusion.id, rogue.borrowedFusion.branch);
  }

  // 3. 汇总宗师印（含 9 本手稿 100% 完本驱动的 Lv.1~Lv.9 永久成长与旧存档无缝兼容）
  const sealLevelInfo = getMasterySealLevelInfo(state);
  if (sealLevelInfo.allStatBonus > 0) {
    lineStatDeltas.push({
      targetLine: 'ALL',
      passing: sealLevelInfo.allStatBonus,
      shooting: sealLevelInfo.allStatBonus,
      defending: sealLevelInfo.allStatBonus,
      pace: sealLevelInfo.allStatBonus,
      composure: sealLevelInfo.allStatBonus,
    });
  }
  v6StartingShields += sealLevelInfo.extraStartingShields;
  let hasEmergencyCall = false;
  for (const mid of state.unlockedMasterySeals) {
    const m = V6_MASTERY_SEAL_MAP[mid];
    if (!m) continue;
    if (m.startingShields) v6StartingShields += m.startingShields;
    if (m.extraEmergencyCall) hasEmergencyCall = true;
    if (m.staminaDiscount) addMod({ staminaDrainMul: Math.max(0.65, 1 - m.staminaDiscount) });
    if (m.cornerMulBonus) addMod({ cornerRateMul: m.cornerMulBonus });
    if (m.hooks?.length) v6PassiveHooks.push(...m.hooks);
  }
  v6StartingShields = Math.min(2, v6StartingShields);

  // 4. 编译最多 4 个已装备的主动技
  const equippedSkills: EquippedActiveSkill[] = [];
  for (const sid of state.equippedSkills.slice(0, 4)) {
    const def = V6_ACTIVE_SKILL_MAP[sid];
    if (!def) continue;
    const isOverloaded = overloadedSkillSet.has(sid);
    const choice = state.skillBranchChoice[sid] ?? 'A';
    const primary = choice === 'B' ? def.branchB : def.branchA;
    const secondary = choice === 'B' ? def.branchA : def.branchB;
    const dualActive = v6SkillDualBranch || isOverloaded;
    const eff: CommandCardEffect = {
      id: `sk_${def.id}`,
      name: def.name,
      durationMinutes: def.durationMinutes * (primary.tag === 'double_duration' || (dualActive && secondary.tag === 'double_duration') ? 2 : 1),
      ...def.baseEffect,
    };
    if (primary.extraEffect) mergeCardEffect(eff, primary.extraEffect);
    if (dualActive && secondary.extraEffect) mergeCardEffect(eff, secondary.extraEffect);
    equippedSkills.push({
      id: def.id,
      name: def.name,
      situation: def.situation,
      situationLabel: def.situationLabel,
      minFamiliarity: 20,
      minChemistry: 15,
      cooldownMinutes: Math.max(4, def.cooldownMinutes + 3 - (isOverloaded ? 3 : 0)),
      maxPerMatch: Math.max(1, def.maxPerMatch + (isOverloaded ? 1 : 0)),
      durationMinutes: eff.durationMinutes,
      powerLabel: def.powerLabel,
      effect: eff,
      rank: 1,
      effectiveRank: Math.min(3, 1 + v6SkillTempRankBonus + (isOverloaded ? 1 : 0)),
      mutationChoice: choice,
      mutationTag: primary.tag,
      secondaryMutationTag: secondary.tag,
      mutationLabel: dualActive ? `${primary.label}+${secondary.label}` : primary.label,
      instantAction: def.instantAction,
      instantLabel: def.instantLabel,
      vfxTheme: def.vfxTheme,
      styleTag: def.style ?? currentStyle,
    });
  }

  // 四赛段 TP 规则：默认每段 3 TP（4段共 12 TP），宗师印 Lv.6 / 集齐6印 +1 TP，圣物《充裕指挥预算》按星级 +1/+1/+2 TP
  const richLv = relicLevels.rich_budget ?? 0;
  const boardLv = relicLevels.board_expand ?? 0;
  const checkpointTpBase = 3 + sealLevelInfo.extraSegmentTp + (richLv >= 3 ? 2 : richLv >= 1 ? 1 : 0);
  const maxCarryTp = richLv >= 2 ? 4 : richLv >= 1 ? 3 : 2;
  const maxPlaysPerSegment = 2 + (boardLv >= 3 ? 2 : boardLv >= 1 ? 1 : 0) + (richLv >= 3 ? 1 : 0);

  return {
    tacticalMods,
    v6PassiveHooks,
    v6ImmunityFlags,
    v6TotalFootballMaster: sealLevelInfo.totalFootballUnlocked,
    v6SkillTempRankBonus,
    v6SkillDualBranch,
    v6StartingShields,
    v6MaxCounterStacks,
    equippedSkills,
    checkpointTpBase,
    maxCarryTp,
    maxPlaysPerSegment,
    hasEmergencyCall,
    relics: Array.from(relics),
    relicLevels,
    lineStatDeltas,
  };
}
