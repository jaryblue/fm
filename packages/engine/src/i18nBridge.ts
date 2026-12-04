/**
 * Lightweight zero-dependency i18n bridge for @fm-league/engine.
 * Keeps engine.iife.js decoupled from core dictionaries while enabling
 * live locale hot-switching when running inside the full application.
 */

export type EngineTranslatorFn = (
  key: string,
  params?: Record<string, string | number>
) => string;

export type EngineTraitTranslatorFn = (internalKey: string) => string;

let translator: EngineTranslatorFn | null = null;
let traitTranslator: EngineTraitTranslatorFn | null = null;

export function registerEngineTranslator(fn: EngineTranslatorFn): void {
  translator = fn;
}

export function registerEngineTraitTranslator(fn: EngineTraitTranslatorFn): void {
  traitTranslator = fn;
}

function interpolateFallback(
  template: string,
  params?: Record<string, string | number>
): string {
  if (!params) return template;
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (_m, k: string) => {
    const val = params[k];
    return val !== undefined && val !== null ? String(val) : `{${k}}`;
  });
}

export function et(
  key: string,
  fallback: string,
  params?: Record<string, string | number>
): string {
  if (translator) {
    const res = translator(key, params);
    if (res && res !== key) return res;
  }
  return interpolateFallback(fallback, params);
}

export function etTrait(internalKey: string): string {
  if (traitTranslator) {
    const res = traitTranslator(internalKey);
    if (res) return res;
  }
  return internalKey;
}
