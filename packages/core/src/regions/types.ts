/**
 * 三档国家/地区命名与风味生成引擎核心类型
 * - 一档（Tier 1）：专属定制引擎（CN / ENG / ESP / GER / BRA / JPN）
 * - 二档（Tier 2）：通用词根构词引擎（24 个主流足球国家/地区）
 * - 三档（Tier 3）：轻量模板 / 语系共享引擎（其余全球国家/地区）
 * 注意：档位仅影响命名与风味生成精细度，所有地区数值与玩法 100% 公平一致。
 */

export interface BilingualToken {
  zh: string;
  en: string;
}

export type RegionEngineTier = 1 | 2 | 3;

export type RegionGroup = 'featured' | 'europe' | 'americas' | 'asia_africa';

export interface GeneratedBilingualName {
  zh: string;
  en: string;
}

export interface GeneratedClubIdentity {
  name: GeneratedBilingualName;
  shortName: GeneratedBilingualName;
  primaryColor?: string;
  secondaryColor?: string;
}

export interface RegionDescriptor {
  id: string;
  tier: RegionEngineTier;
  group: RegionGroup;
  label: BilingualToken;
  nameOrder: 'family_first' | 'given_first';
  nameSeparator: { zh: string; en: string };
  fallbackNamePoolId?: string;
}

export interface ClubAffixToken extends BilingualToken {
  position?: 'prefix' | 'suffix';
}

export interface RootMorphRegionData {
  descriptor: RegionDescriptor;
  surnames: BilingualToken[];
  givenNames: BilingualToken[];
  clubPlacePrefix: BilingualToken[];
  clubPlaceSuffix: BilingualToken[];
  clubAffixes: ClubAffixToken[];
  paletteWeights?: Array<[string, string]>;
}

export interface LightRegionData {
  descriptor: RegionDescriptor;
  extraSurnames?: BilingualToken[];
  extraGivenNames?: BilingualToken[];
  cities: BilingualToken[];
  clubAffixes?: ClubAffixToken[];
  paletteWeights?: Array<[string, string]>;
}
