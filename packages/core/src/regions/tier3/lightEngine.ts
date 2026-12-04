/**
 * 三档轻量模板 / 语系共享引擎（Light / Shared-Lang Engine）
 * 复用邻近或同语系一/二档姓名池（可选叠加本国特色姓/名）+ 本土虚构城市表 + 通用足球后缀。
 */

import { isBlacklistedClubName, isBlacklistedPlayerName, makeChineseShortName, makeEnglishShortCode } from '../blacklist';
import { BilingualToken, ClubAffixToken, GeneratedBilingualName, GeneratedClubIdentity, LightRegionData } from '../types';

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

const GENERIC_AFFIXES: ClubAffixToken[] = [
  { en: 'FC', zh: 'FC', position: 'suffix' },
  { en: 'SC', zh: 'SC', position: 'suffix' },
  { en: 'United', zh: '联队', position: 'suffix' },
  { en: 'City', zh: '城', position: 'suffix' },
  { en: 'Athletic', zh: '竞技', position: 'suffix' },
  { en: 'Sporting', zh: '体育', position: 'prefix' },
];

const LIGHT_PALETTES: Array<[string, string]> = [
  ['#DC2626', '#F8FAFC'], ['#2563EB', '#F8FAFC'], ['#15803D', '#FACC15'],
  ['#0F766E', '#E2E8F0'], ['#EA580C', '#1E293B'], ['#4F46E5', '#F8FAFC'],
];

export interface SharedNamePool {
  surnames: BilingualToken[];
  givenNames: BilingualToken[];
}

export function generateLightPlayerName(
  data: LightRegionData,
  sharedPool: SharedNamePool,
  usedNames?: Set<string>
): GeneratedBilingualName {
  const { nameOrder, nameSeparator } = data.descriptor;
  const extraS = data.extraSurnames ?? [];
  const extraG = data.extraGivenNames ?? [];

  for (let attempt = 0; attempt < 25; attempt++) {
    // 55% 优先抽取本国特色姓/名，其余复用同语系大池以保证组合容量
    const s = extraS.length > 0 && Math.random() < 0.55 ? pick(extraS) : pick(sharedPool.surnames);
    const g = extraG.length > 0 && Math.random() < 0.55 ? pick(extraG) : pick(sharedPool.givenNames);

    const zh =
      nameOrder === 'family_first'
        ? `${s.zh}${nameSeparator.zh}${g.zh}`
        : `${g.zh}${nameSeparator.zh}${s.zh}`;
    const en =
      nameOrder === 'family_first'
        ? `${s.en}${nameSeparator.en}${g.en}`
        : `${g.en}${nameSeparator.en}${s.en}`;

    if (isBlacklistedPlayerName(zh, en)) continue;
    if (!usedNames || (!usedNames.has(zh) && !usedNames.has(en))) {
      usedNames?.add(zh);
      usedNames?.add(en);
      return { zh, en };
    }
  }
  const s = extraS[0] ?? sharedPool.surnames[0];
  const g = extraG[0] ?? sharedPool.givenNames[0];
  return {
    zh: nameOrder === 'family_first' ? `${s.zh}${nameSeparator.zh}${g.zh}` : `${g.zh}${nameSeparator.zh}${s.zh}`,
    en: nameOrder === 'family_first' ? `${s.en}${nameSeparator.en}${g.en}` : `${g.en}${nameSeparator.en}${s.en}`,
  };
}

export function generateLightClubIdentity(
  data: LightRegionData,
  usedNames?: Set<string>
): GeneratedClubIdentity {
  const affixes = data.clubAffixes && data.clubAffixes.length > 0 ? data.clubAffixes : GENERIC_AFFIXES;
  const palettes = data.paletteWeights && data.paletteWeights.length > 0 ? data.paletteWeights : LIGHT_PALETTES;

  for (let attempt = 0; attempt < 40; attempt++) {
    const city = pick(data.cities);
    const affix = pick(affixes);
    const isPrefix = affix.position === 'prefix';
    const en = isPrefix ? `${affix.en} ${city.en}` : `${city.en} ${affix.en}`;
    const zh = `${city.zh}${affix.zh}`;

    if (isBlacklistedClubName(zh, en)) continue;
    if (!usedNames || (!usedNames.has(zh) && !usedNames.has(en))) {
      usedNames?.add(zh);
      usedNames?.add(en);
      const [primaryColor, secondaryColor] = pick(palettes);
      return {
        name: { zh, en },
        shortName: {
          zh: makeChineseShortName(city.zh, zh),
          en: makeEnglishShortCode(city.en, en),
        },
        primaryColor,
        secondaryColor,
      };
    }
  }
  const city = data.cities[0];
  const [primaryColor, secondaryColor] = palettes[0];
  return {
    name: { zh: `${city.zh}FC`, en: `${city.en} FC` },
    shortName: { zh: makeChineseShortName(city.zh, `${city.zh}FC`), en: makeEnglishShortCode(city.en, `${city.en} FC`) },
    primaryColor,
    secondaryColor,
  };
}
