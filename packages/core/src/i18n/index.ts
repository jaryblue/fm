/**
 * 零依赖同步 i18n 内核（适用 Steam 桌面端 & Android APK）
 * - 支持 zh-CN / en 及开发期 pseudo 伪本地化模式
 * - 支持 {param} 占位插值，缺失 key 自动回退 zh-CN
 * - 统一收口资金/身价格式化（中文 ¥万/亿，英文 $K/M/B，不随国家/地区切换货币）
 */

import { registerEngineTraitTranslator, registerEngineTranslator } from '../../../engine/src/i18nBridge';
import { EN_MESSAGES, EN_TRAITS } from './locales/en';
import { toPseudoString } from './locales/pseudo';
import { ZH_CN_MESSAGES, ZH_CN_TRAITS } from './locales/zh-CN';

export type UserLocale = 'zh-CN' | 'en';
export type Locale = UserLocale | 'pseudo';

/** 序章 #10 老队长三球王拼名彩蛋（梅西 + 贝利 + 马拉多纳） */
export const PROLOGUE_CAPTAIN_NAME = {
  zh: '梅利纳',
  en: 'Meledona',
} as const;

let currentLocale: Locale = 'zh-CN';

export function getLocale(): Locale {
  return currentLocale;
}

export function setLocale(locale: Locale): void {
  if (locale === 'zh-CN' || locale === 'en' || locale === 'pseudo') {
    currentLocale = locale;
  }
}

export function isCJKLocale(locale: Locale = currentLocale): boolean {
  return locale === 'zh-CN';
}

export function isPseudoLocale(locale: Locale = currentLocale): boolean {
  return locale === 'pseudo';
}

/**
 * 探测初始语言（Steam 客户端 / Electron / 系统 WebView navigator.language）
 * zh* 映射为 zh-CN，其余默认 en
 */
export function detectSystemLocale(): UserLocale {
  try {
    const g = globalThis as unknown as {
      electronBridge?: { getSteamLanguage?: () => string | null; getLocale?: () => string | null };
      navigator?: { language?: string; languages?: readonly string[] };
    };
    const raw =
      g.electronBridge?.getSteamLanguage?.() ||
      g.electronBridge?.getLocale?.() ||
      g.navigator?.language ||
      g.navigator?.languages?.[0] ||
      '';
    const lower = String(raw).toLowerCase();
    if (!lower) return 'zh-CN';
    if (lower.startsWith('zh') || lower === 'schinese' || lower === 'tchinese') {
      return 'zh-CN';
    }
    return 'en';
  } catch {
    return 'zh-CN';
  }
}

export function getPrologueCaptainName(locale: Locale = currentLocale): string {
  const base = locale === 'zh-CN' ? PROLOGUE_CAPTAIN_NAME.zh : PROLOGUE_CAPTAIN_NAME.en;
  return locale === 'pseudo' ? toPseudoString(base) : base;
}

function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (_match, k: string) => {
    const val = params[k];
    return val !== undefined && val !== null ? String(val) : `{${k}}`;
  });
}

/**
 * 同步翻译函数：支持 {name} 插值，缺失 key 自动回退 zh-CN
 */
export function t(key: string, params?: Record<string, string | number>, locale: Locale = currentLocale): string {
  if (locale === 'pseudo') {
    const base = EN_MESSAGES[key] ?? ZH_CN_MESSAGES[key] ?? key;
    return toPseudoString(interpolate(base, params));
  }
  const dict = locale === 'en' ? EN_MESSAGES : ZH_CN_MESSAGES;
  const tpl = dict[key] ?? ZH_CN_MESSAGES[key] ?? key;
  return interpolate(tpl, params);
}

/**
 * 展示层特质名称翻译（保持内部中文 Key 不变）
 */
export function tTrait(internalKey: string, locale: Locale = currentLocale): string {
  if (locale === 'zh-CN') {
    return ZH_CN_TRAITS[internalKey]?.name ?? internalKey;
  }
  const translated = EN_TRAITS[internalKey]?.name ?? internalKey;
  return locale === 'pseudo' ? toPseudoString(translated) : translated;
}

/**
 * 展示层特质说明翻译
 */
export function tTraitDesc(internalKey: string, locale: Locale = currentLocale): string {
  if (locale === 'zh-CN') {
    return ZH_CN_TRAITS[internalKey]?.desc ?? '';
  }
  const translated = EN_TRAITS[internalKey]?.desc ?? ZH_CN_TRAITS[internalKey]?.desc ?? '';
  return locale === 'pseudo' ? toPseudoString(translated) : translated;
}

/**
 * 统一资金 / 身价格式化（输入基准单位为「万」，即 1 = 10,000）
 * - zh-CN: ¥8万 / ¥1,250万 / ¥1.2亿
 * - en:    $80K / $1.2M / $12.5M / $1.2B
 * - 不随国家/地区切换货币符号
 */
export function formatAmount(
  amountInWan: number,
  opts?: { locale?: Locale; withSymbol?: boolean }
): string {
  const loc = opts?.locale ?? currentLocale;
  const withSymbol = opts?.withSymbol !== false;
  const safe = Number.isFinite(amountInWan) ? amountInWan : 0;
  const sign = safe < 0 ? '-' : '';
  const absWan = Math.abs(safe);

  if (loc === 'zh-CN') {
    const sym = withSymbol ? '¥' : '';
    if (absWan >= 10000) {
      const yi = absWan / 10000;
      const yiStr = yi >= 100 ? Math.round(yi).toString() : yi.toFixed(1).replace(/\.0$/, '');
      return `${sign}${sym}${yiStr}亿`;
    }
    const rounded = Math.round(absWan);
    const numStr = rounded >= 1000 ? rounded.toLocaleString('en-US') : String(rounded);
    return `${sign}${sym}${numStr}万`;
  }

  const sym = withSymbol ? '$' : '';
  const rawUnits = absWan * 10000; // 1万 = 10,000
  let formatted: string;
  if (rawUnits >= 1_000_000_000) {
    const b = rawUnits / 1_000_000_000;
    formatted = `${b >= 100 ? Math.round(b) : b.toFixed(1).replace(/\.0$/, '')}B`;
  } else if (rawUnits >= 1_000_000) {
    const m = rawUnits / 1_000_000;
    formatted = `${m >= 100 ? Math.round(m) : m.toFixed(1).replace(/\.0$/, '')}M`;
  } else if (rawUnits >= 1_000) {
    formatted = `${Math.round(rawUnits / 1_000)}K`;
  } else {
    formatted = String(Math.round(rawUnits));
  }
  const out = `${sign}${sym}${formatted}`;
  return loc === 'pseudo' ? `[${out}]` : out;
}

/**
 * 双语名称展示辅助：非中文模式下优先返回 en，缺失则回退 zh
 */
export function pickLocalizedText(zh: string, en?: string, locale: Locale = currentLocale): string {
  if (locale === 'zh-CN') return zh;
  const chosen = en && en.trim().length > 0 ? en : zh;
  return locale === 'pseudo' ? toPseudoString(chosen) : chosen;
}

/**
 * 7 级联赛通用名称本地化（严格不模仿现实联赛名）
 */
export function tTierName(tier: number, locale: Locale = currentLocale): string {
  const clamped = Math.max(1, Math.min(7, Math.round(tier)));
  return t(`tier.t${clamped}`, undefined, locale);
}

/**
 * 战术流派名称本地化
 */
export function tStyleName(style: string, locale: Locale = currentLocale): string {
  return t(`style.${style}`, undefined, locale);
}

/**
 * 球员属性短称（<= 3 字母，窄表头/卡片条专用）
 */
export function tAttrShort(attr: string, locale: Locale = currentLocale): string {
  return t(`attr.short.${attr}`, undefined, locale);
}

/**
 * 球员属性全称（详情弹窗专用）
 */
export function tAttrFull(attr: string, locale: Locale = currentLocale): string {
  return t(`attr.full.${attr}`, undefined, locale);
}

/**
 * 赛季阶段名称本地化
 */
export function tPhaseName(phase: string, locale: Locale = currentLocale): string {
  return t(`phase.${phase}`, undefined, locale);
}

registerEngineTranslator((key, params) => t(key, params));
registerEngineTraitTranslator((id) => tTrait(id));
