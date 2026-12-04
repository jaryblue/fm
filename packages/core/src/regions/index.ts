/**
 * 国家/地区三档分层生成引擎统一入口
 * - 一档（6 国）：CN / ENG / ESP / GER / BRA / JPN（专属定制引擎）
 * - 二档（24 国）：FRA / ITA / ARG / POR / NED / BEL / KOR / MEX / USA / SCO / TUR / SAU / MAR 等（通用词根引擎）
 * - 三档（22 国）：NOR / FIN / CZE / GRE / ROU / SRB / UKR / CHI / PER / ECU / CAN / THA / VIE 等（轻量语系共享引擎）
 */

import { getLocale, Locale, pickLocalizedText } from '../i18n';
import { CN_DESCRIPTOR, generateCnClubIdentity, generateCnPlayerName } from './tier1/cnEngine';
import {
  generateTier1CustomClubIdentity,
  generateTier1CustomPlayerName,
  getTier1NamePool,
  TIER1_CUSTOM_DESCRIPTORS,
} from './tier1/customEngines';
import { TIER2_REGION_MAP, TIER2_REGIONS } from './tier2/data';
import { generateRootMorphClubIdentity, generateRootMorphPlayerName } from './tier2/rootMorphEngine';
import { TIER3_REGION_MAP, TIER3_REGIONS } from './tier3/data';
import { generateLightClubIdentity, generateLightPlayerName, SharedNamePool } from './tier3/lightEngine';
import { GeneratedBilingualName, GeneratedClubIdentity, RegionDescriptor, RegionEngineTier } from './types';

export * from './types';

export const DEFAULT_REGION_ID = 'CN';

export const ALL_REGION_DESCRIPTORS: RegionDescriptor[] = [
  CN_DESCRIPTOR,
  ...TIER1_CUSTOM_DESCRIPTORS,
  ...TIER2_REGIONS.map(r => r.descriptor),
  ...TIER3_REGIONS.map(r => r.descriptor),
];

const DESCRIPTOR_MAP: Record<string, RegionDescriptor> = Object.fromEntries(
  ALL_REGION_DESCRIPTORS.map(d => [d.id, d])
);

export function getRegionDescriptor(regionId?: string): RegionDescriptor {
  if (regionId && DESCRIPTOR_MAP[regionId]) {
    return DESCRIPTOR_MAP[regionId];
  }
  return CN_DESCRIPTOR;
}

export function getRegionsByTier(tier: RegionEngineTier): RegionDescriptor[] {
  return ALL_REGION_DESCRIPTORS.filter(d => d.tier === tier);
}

export function getDefaultRegionForLocale(locale: Locale = getLocale()): string {
  return locale === 'zh-CN' ? 'CN' : 'ENG';
}

export function getRegionLabel(regionId?: string, locale: Locale = getLocale()): string {
  const desc = getRegionDescriptor(regionId);
  return pickLocalizedText(desc.label.zh, desc.label.en, locale);
}

function resolveSharedPool(fallbackId?: string): SharedNamePool {
  if (fallbackId) {
    const t1 = getTier1NamePool(fallbackId);
    if (t1) return { surnames: t1.surnames, givenNames: t1.givenNames };
    const t2 = TIER2_REGION_MAP[fallbackId];
    if (t2) return { surnames: t2.surnames, givenNames: t2.givenNames };
  }
  const eng = getTier1NamePool('ENG')!;
  return { surnames: eng.surnames, givenNames: eng.givenNames };
}

/**
 * 统一按地区档位生成双语球员姓名
 */
export function generateRegionPlayerName(
  regionId?: string,
  usedNames?: Set<string>
): GeneratedBilingualName {
  const desc = getRegionDescriptor(regionId);
  if (desc.tier === 1) {
    if (desc.id === 'CN') return generateCnPlayerName(usedNames);
    return generateTier1CustomPlayerName(desc.id, usedNames);
  }
  if (desc.tier === 2) {
    const data = TIER2_REGION_MAP[desc.id];
    if (data) return generateRootMorphPlayerName(data, usedNames);
  }
  const light = TIER3_REGION_MAP[desc.id];
  if (light) {
    if (light.descriptor.fallbackNamePoolId === 'CN') {
      const base = generateCnPlayerName(usedNames);
      if (light.extraSurnames && light.extraSurnames.length > 0 && Math.random() < 0.6) {
        const s = light.extraSurnames[Math.floor(Math.random() * light.extraSurnames.length)];
        const givenEn = base.en.split(' ').slice(1).join(' ') || 'Minh';
        const givenZh = base.zh.slice(1) || '明';
        return { zh: `${s.zh}${givenZh}`, en: `${s.en} ${givenEn}` };
      }
      return base;
    }
    return generateLightPlayerName(light, resolveSharedPool(light.descriptor.fallbackNamePoolId), usedNames);
  }
  return generateCnPlayerName(usedNames);
}

/**
 * 统一按地区档位生成双语俱乐部名称、简称与推荐色盘
 */
export function generateRegionClubIdentity(
  regionId?: string,
  usedNames?: Set<string>
): GeneratedClubIdentity {
  const desc = getRegionDescriptor(regionId);
  if (desc.tier === 1) {
    if (desc.id === 'CN') return generateCnClubIdentity(usedNames);
    return generateTier1CustomClubIdentity(desc.id, usedNames);
  }
  if (desc.tier === 2) {
    const data = TIER2_REGION_MAP[desc.id];
    if (data) return generateRootMorphClubIdentity(data, usedNames);
  }
  const light = TIER3_REGION_MAP[desc.id];
  if (light) {
    return generateLightClubIdentity(light, usedNames);
  }
  return generateCnClubIdentity(usedNames);
}

/**
 * 按当前界面语言返回俱乐部展示名（兼容旧存档无 nameEn 时自动回退 name）
 */
export function getClubDisplayName(
  club: { name: string; nameEn?: string } | null | undefined,
  locale: Locale = getLocale()
): string {
  if (!club) return '';
  return pickLocalizedText(club.name, club.nameEn, locale);
}

/**
 * 按当前界面语言返回俱乐部简称（兼容旧存档无 shortNameEn 时回退 shortName）
 */
export function getClubDisplayShortName(
  club: { shortName: string; shortNameEn?: string; name?: string; nameEn?: string } | null | undefined,
  locale: Locale = getLocale()
): string {
  if (!club) return '';
  return pickLocalizedText(club.shortName, club.shortNameEn ?? club.shortName, locale);
}

/**
 * 按当前界面语言返回球员展示名（兼容旧存档无 nameEn 时自动回退 name）
 */
export function getPlayerDisplayName(
  player: { name: string; nameEn?: string } | null | undefined,
  locale: Locale = getLocale()
): string {
  if (!player) return '';
  return pickLocalizedText(player.name, player.nameEn, locale);
}
