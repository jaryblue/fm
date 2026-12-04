/**
 * 二档通用词根构词引擎（Root-Morph Engine）
 * 驱动 20+ 主流足球国家/地区：纯数据配置，统一执行双语姓名拼接、地名词根构词、前缀/后缀排版与黑名单校验。
 */

import { isBlacklistedClubName, isBlacklistedPlayerName, makeChineseShortName, makeEnglishShortCode } from '../blacklist';
import { GeneratedBilingualName, GeneratedClubIdentity, RootMorphRegionData } from '../types';

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

const DEFAULT_PALETTES: Array<[string, string]> = [
  ['#DC2626', '#F8FAFC'], ['#2563EB', '#F8FAFC'], ['#15803D', '#FACC15'],
  ['#EA580C', '#0F172A'], ['#7C3AED', '#F8FAFC'], ['#0284C7', '#E2E8F0'],
];

export function generateRootMorphPlayerName(
  data: RootMorphRegionData,
  usedNames?: Set<string>
): GeneratedBilingualName {
  const { nameOrder, nameSeparator } = data.descriptor;
  for (let attempt = 0; attempt < 25; attempt++) {
    const s = pick(data.surnames);
    const g = pick(data.givenNames);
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
  const s = data.surnames[0];
  const g = data.givenNames[0];
  return {
    zh: nameOrder === 'family_first' ? `${s.zh}${nameSeparator.zh}${g.zh}` : `${g.zh}${nameSeparator.zh}${s.zh}`,
    en: nameOrder === 'family_first' ? `${s.en}${nameSeparator.en}${g.en}` : `${g.en}${nameSeparator.en}${s.en}`,
  };
}

export function generateRootMorphClubIdentity(
  data: RootMorphRegionData,
  usedNames?: Set<string>
): GeneratedClubIdentity {
  const palettes = data.paletteWeights && data.paletteWeights.length > 0 ? data.paletteWeights : DEFAULT_PALETTES;
  for (let attempt = 0; attempt < 40; attempt++) {
    const pre = pick(data.clubPlacePrefix);
    const suf = pick(data.clubPlaceSuffix);
    const affix = pick(data.clubAffixes);

    const placeEn = `${pre.en}${suf.en}`;
    const placeZh = `${pre.zh}${suf.zh}`;
    const isPrefix = affix.position === 'prefix';

    const en = isPrefix ? `${affix.en} ${placeEn}` : `${placeEn} ${affix.en}`;
    const zh = isPrefix ? `${placeZh}${affix.zh}` : `${placeZh}${affix.zh}`;

    if (isBlacklistedClubName(zh, en)) continue;
    if (!usedNames || (!usedNames.has(zh) && !usedNames.has(en))) {
      usedNames?.add(zh);
      usedNames?.add(en);
      const [primaryColor, secondaryColor] = pick(palettes);
      return {
        name: { zh, en },
        shortName: {
          zh: makeChineseShortName(placeZh, zh),
          en: makeEnglishShortCode(placeEn, en),
        },
        primaryColor,
        secondaryColor,
      };
    }
  }
  const pre = data.clubPlacePrefix[0];
  const suf = data.clubPlaceSuffix[0];
  const placeEn = `${pre.en}${suf.en}`;
  const placeZh = `${pre.zh}${suf.zh}`;
  const [primaryColor, secondaryColor] = palettes[0];
  return {
    name: { zh: `${placeZh}FC`, en: `${placeEn} FC` },
    shortName: { zh: makeChineseShortName(placeZh, `${placeZh}FC`), en: makeEnglishShortCode(placeEn, `${placeEn} FC`) },
    primaryColor,
    secondaryColor,
  };
}
