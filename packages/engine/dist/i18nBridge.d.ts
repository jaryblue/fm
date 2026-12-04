/**
 * Lightweight zero-dependency i18n bridge for @fm-league/engine.
 * Keeps engine.iife.js decoupled from core dictionaries while enabling
 * live locale hot-switching when running inside the full application.
 */
export type EngineTranslatorFn = (key: string, params?: Record<string, string | number>) => string;
export type EngineTraitTranslatorFn = (internalKey: string) => string;
export declare function registerEngineTranslator(fn: EngineTranslatorFn): void;
export declare function registerEngineTraitTranslator(fn: EngineTraitTranslatorFn): void;
export declare function et(key: string, fallback: string, params?: Record<string, string | number>): string;
export declare function etTrait(internalKey: string): string;
