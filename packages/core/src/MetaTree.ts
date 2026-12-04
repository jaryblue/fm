/**
 * 8 分支俱乐部基建系统 (Lv.1~8 · 全部消耗 clubFunds · Lv.6~8 绑定联赛阶梯) + 教练阵型/战术熟练度体系
 */

import { FormationName, TacticalStyle } from '../../engine/src/types';
import { t } from './i18n';
import { MetaBranch, MetaLevels, TacticalMasteryData } from './types';

export interface MetaBranchDef {
  id: MetaBranch;
  name: string;
  icon: string;
  accent: string;
  maxLevel: number;
  costs: number[];
  minTierRequired: number[];
  levelDescriptions: string[];
}

export const INFRA_COSTS: number[] = [180, 320, 520, 800, 1150, 1600, 2200, 3000];
export const INFRA_MIN_TIERS: number[] = [7, 7, 7, 7, 7, 5, 3, 1];

function makeBranch(id: MetaBranch, icon: string, accent: string): MetaBranchDef {
  return {
    id,
    get name() { return t(`meta.branch.${id}.name`); },
    icon,
    accent,
    maxLevel: 8,
    costs: INFRA_COSTS,
    minTierRequired: INFRA_MIN_TIERS,
    get levelDescriptions() {
      return [1, 2, 3, 4, 5, 6, 7, 8].map(lv => t(`meta.branch.${id}.d${lv}`));
    },
  };
}

export const META_BRANCHES: MetaBranchDef[] = [
  makeBranch('academy', 'sparkle', '#F97316'),
  makeBranch('scout', 'search', '#38BDF8'),
  makeBranch('finance', 'coin', '#D4A843'),
  makeBranch('transfer', 'chart', '#A855F7'),
  makeBranch('medical', 'bolt', '#22C55E'),
  makeBranch('training_ground', 'clipboard', '#EC4899'),
  makeBranch('stadium', 'shield', '#EAB308'),
  makeBranch('analytics', 'tactics', '#06B6D4'),
];

export function createDefaultMetaLevels(): MetaLevels {
  return {
    academy: 0,
    scout: 0,
    finance: 0,
    transfer: 0,
    medical: 0,
    training_ground: 0,
    stadium: 0,
    analytics: 0,
  };
}

export function getMetaUpgradeRequirement(
  branch: MetaBranch,
  currentLevel: number
): { cost: number; minTier: number } | null {
  const def = META_BRANCHES.find(b => b.id === branch);
  if (!def || currentLevel >= def.maxLevel) return null;
  return {
    cost: def.costs[currentLevel],
    minTier: def.minTierRequired[currentLevel] ?? 7,
  };
}

export function getMetaUpgradeCost(branch: MetaBranch, currentLevel: number): number | null {
  return getMetaUpgradeRequirement(branch, currentLevel)?.cost ?? null;
}

/**
 * 主场球场外观阶梯 (T7 → T1) 扩建进度规则：
 * - 每个基建分支每升 1 级均累加主场扩建进度（主场球场 +2 点/级，其余 7 项基建各 +1 点/级）
 * - 进度达到对应阈值即触发球场升级，但外观阶数上限受历史最高联赛级别 `bestTierReached` 约束
 */
export const STADIUM_EXPANSION_THRESHOLDS: Record<number, number> = {
  7: 0,
  6: 4,
  5: 9,
  4: 15,
  3: 22,
  2: 31,
  1: 42,
};

export const STADIUM_TIER_NAMES: Record<number, string> = {
  get 7() { return t('meta.stadium.t7'); },
  get 6() { return t('meta.stadium.t6'); },
  get 5() { return t('meta.stadium.t5'); },
  get 4() { return t('meta.stadium.t4'); },
  get 3() { return t('meta.stadium.t3'); },
  get 2() { return t('meta.stadium.t2'); },
  get 1() { return t('meta.stadium.t1'); },
};

export function getBranchExpansionWeight(branch: MetaBranch): number {
  return branch === 'stadium' ? 2 : 1;
}

export interface StadiumExpansionStatus {
  /** 实际生效的球场内外视觉阶数（7=T7 .. 1=T1），受历史最高联赛级别约束 */
  visualTier: number;
  /** 仅按基建进度点数已达到的理论阶数（7..1） */
  progressTier: number;
  /** 历史最高联赛级别上限（7..1） */
  bestTierReached: number;
  /** 当前球场外观名称 */
  tierName: string;
  /** 下一阶球场外观名称（满级时为 null） */
  nextTierName: string | null;
  /** 当前累计基建扩建进度点数 */
  progressPoints: number;
  /** 当前阶数起始点数 */
  currentTierStart: number;
  /** 下一阶所需总进度点数（T1 满级时为 null） */
  nextTierThreshold: number | null;
  /** 当前阶数进度条填充比例 (0..1) */
  progressRatio: number;
  /** 是否因历史最高联赛级别不足而被封顶 */
  isCappedByLeague: boolean;
  /** 若被联赛封顶，升级下一阶所需达到的联赛级别 */
  nextUnlockLeagueTier: number | null;
  /** 是否已达 T1 顶级大教堂 */
  isMaxTier: boolean;
}

export function computeStadiumExpansionStatus(
  metaLevels: MetaLevels,
  bestTierReached: number
): StadiumExpansionStatus {
  const safeBestTier = Math.max(1, Math.min(7, Math.round(bestTierReached || 7)));
  let progressPoints = 0;
  for (const b of META_BRANCHES) {
    const lv = Math.max(0, metaLevels[b.id] ?? 0);
    progressPoints += lv * getBranchExpansionWeight(b.id);
  }

  let progressTier = 7;
  for (let tTier = 6; tTier >= 1; tTier--) {
    if (progressPoints >= STADIUM_EXPANSION_THRESHOLDS[tTier]) {
      progressTier = tTier;
    }
  }

  const visualTier = Math.max(safeBestTier, progressTier);
  const isMaxTier = visualTier <= 1;
  const nextTier = isMaxTier ? null : visualTier - 1;
  const currentTierStart = STADIUM_EXPANSION_THRESHOLDS[visualTier] ?? 0;
  const nextTierThreshold = nextTier !== null ? STADIUM_EXPANSION_THRESHOLDS[nextTier] : null;
  const span = nextTierThreshold !== null ? Math.max(1, nextTierThreshold - currentTierStart) : 1;
  const progressRatio = isMaxTier
    ? 1
    : Math.max(0, Math.min(1, (progressPoints - currentTierStart) / span));
  const isCappedByLeague = progressTier < safeBestTier;

  return {
    visualTier,
    progressTier,
    bestTierReached: safeBestTier,
    tierName: STADIUM_TIER_NAMES[visualTier] ?? t('meta.stadium.fallback', { tier: visualTier }),
    nextTierName: nextTier !== null ? (STADIUM_TIER_NAMES[nextTier] ?? t('meta.stadium.fallback', { tier: nextTier })) : null,
    progressPoints,
    currentTierStart,
    nextTierThreshold,
    progressRatio,
    isCappedByLeague,
    nextUnlockLeagueTier: isCappedByLeague ? safeBestTier - 1 : null,
    isMaxTier,
  };
}

export function createDefaultTacticalMastery(): TacticalMasteryData {
  return {
    formations: {
      '4-3-3': 0, '4-2-3-1': 0, '4-4-2': 0, '4-1-2-1-2': 0,
      '4-4-1-1': 0, '4-1-4-1': 0, '4-2-2-2': 0, '4-3-2-1': 0,
      '3-5-2': 0, '3-4-3': 0, '3-4-2-1': 0, '3-4-1-2': 0,
      '5-4-1': 0, '5-3-2': 0, '5-2-3': 0, '5-2-1-2': 0,
    },
    styles: { tiki_taka: 0, gegenpress: 0, balanced: 0, wing_play: 0, counter: 0, park_bus: 0 },
  };
}

export interface MasteryInfo {
  xp: number;
  level: 1 | 2 | 3;
  title: string;
  nextXp: number | null;
  bonusDesc: string;
}

const KNOWN_FORMATIONS = new Set<FormationName>([
  '4-3-3', '4-2-3-1', '4-4-2', '4-1-2-1-2',
  '4-4-1-1', '4-1-4-1', '4-2-2-2', '4-3-2-1',
  '3-5-2', '3-4-3', '3-4-2-1', '3-4-1-2',
  '5-4-1', '5-3-2', '5-2-3', '5-2-1-2',
]);

export function getMasteryLevel(xp: number): { level: 1 | 2 | 3; title: string; nextXp: number | null } {
  if (xp >= 15) return { level: 3, title: t('meta.mastery.lv3'), nextXp: null };
  if (xp >= 6) return { level: 2, title: t('meta.mastery.lv2'), nextXp: 15 };
  return { level: 1, title: t('meta.mastery.lv1'), nextXp: 6 };
}

export function getFormationMasteryInfo(formation: FormationName, xp: number): MasteryInfo {
  const lv = getMasteryLevel(xp);
  const bonusDesc = KNOWN_FORMATIONS.has(formation)
    ? t(`meta.fm.${formation}.${lv.level}`)
    : t(`meta.mastery.fb${lv.level}`);
  return { ...lv, xp, bonusDesc };
}

export function getStyleMasteryInfo(style: TacticalStyle, xp: number): MasteryInfo {
  const lv = getMasteryLevel(xp);
  return { ...lv, xp, bonusDesc: t(`meta.st.${style}.${lv.level}`) };
}
