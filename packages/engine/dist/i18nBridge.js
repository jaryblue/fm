/**
 * Lightweight zero-dependency i18n bridge for @fm-league/engine.
 * Keeps engine.iife.js decoupled from core dictionaries while enabling
 * live locale hot-switching when running inside the full application.
 */
let translator = null;
let traitTranslator = null;
export function registerEngineTranslator(fn) {
    translator = fn;
}
export function registerEngineTraitTranslator(fn) {
    traitTranslator = fn;
}
function interpolateFallback(template, params) {
    if (!params)
        return template;
    return template.replace(/\{([A-Za-z0-9_]+)\}/g, (_m, k) => {
        const val = params[k];
        return val !== undefined && val !== null ? String(val) : `{${k}}`;
    });
}
export function et(key, fallback, params) {
    if (translator) {
        const res = translator(key, params);
        if (res && res !== key)
            return res;
    }
    return interpolateFallback(fallback, params);
}
export function etTrait(internalKey) {
    if (traitTranslator) {
        const res = traitTranslator(internalKey);
        if (res)
            return res;
    }
    return internalKey;
}
