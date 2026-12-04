/**
 * @fm-league/engine - 核心类型与球场常量定义
 * 零平台依赖，适用于 Node / 浏览器 / Steam / 微信小游戏
 */
import { et } from './i18nBridge';
export const PITCH = {
    LENGTH: 105,
    WIDTH: 68,
    HALF_X: 52.5,
    HALF_Y: 34,
    GOAL_Y: 34,
    GOAL_HALF_WIDTH: 3.66,
    PENALTY_BOX_DEPTH: 16.5,
    PENALTY_BOX_HALF_W: 20.16,
    SIX_YARD_DEPTH: 5.5,
    PENALTY_SPOT: 11,
};
export const SIM_CONFIG = {
    TICK_DT: 0.1, // 每 tick 物理时间 0.1 秒 (10Hz)
    TICKS_PER_MINUTE: 30, // 30 ticks = 1 比赛分钟 (90分钟 = 2700 ticks)
    DECISION_INTERVAL: 3, // 持球决策节拍：每 3 ticks (0.3s) 评估一次核心动作
};
export const TACTICAL_PRESETS = {
    balanced: {
        get name() { return et('style.balanced', 'Balanced'); },
        lineHeight: 2,
        widthScale: 1.0,
        directness: 0.50,
        tempo: 1.01,
        pressDistance: 12,
        pressIntensity: 1.00,
        shootBias: 1.02,
    },
    tiki_taka: {
        get name() { return et('style.tiki_taka', 'Tiki-Taka'); },
        lineHeight: 4,
        widthScale: 0.90,
        directness: 0.46,
        tempo: 1.15,
        pressDistance: 15,
        pressIntensity: 1.15,
        shootBias: 1.12,
    },
    gegenpress: {
        get name() { return et('style.gegenpress', 'Gegenpress'); },
        lineHeight: 6,
        widthScale: 1.02,
        directness: 0.60,
        tempo: 1.22,
        pressDistance: 19,
        pressIntensity: 1.32,
        shootBias: 1.12,
    },
    counter: {
        get name() { return et('style.counter', 'Counter'); },
        lineHeight: -4,
        widthScale: 0.96,
        directness: 0.72,
        tempo: 1.10,
        pressDistance: 12,
        pressIntensity: 0.95,
        shootBias: 1.16,
    },
    wing_play: {
        get name() { return et('style.wing_play', 'Wing Play'); },
        lineHeight: 4,
        widthScale: 1.07,
        directness: 0.57,
        tempo: 1.07,
        pressDistance: 14,
        pressIntensity: 1.04,
        shootBias: 1.08,
    },
    park_bus: {
        get name() { return et('style.park_bus', 'Park the Bus'); },
        lineHeight: -6,
        widthScale: 0.90,
        directness: 0.78,
        tempo: 1.04,
        pressDistance: 11,
        pressIntensity: 0.95,
        shootBias: 1.03,
    },
};
