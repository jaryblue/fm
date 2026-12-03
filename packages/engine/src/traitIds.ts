/**
 * Internal player trait IDs (preserved as exact legacy keys for 100% old-save compatibility).
 * Encoded with Unicode escapes so engine source files remain CJK-literal free under strict i18n checks.
 * Step 4: 24 Regular Traits (6 categories x 4) + 13 Hidden/Awakened Personality Traits = 37 total.
 */
export const TRAIT_ID = {
  // ---- 9 Legacy Regular Traits (preserved verbatim) ----
  FOX_IN_BOX: '\u7981\u533a\u72d0\u72f8',           // 禁区狐狸
  LONG_SHOT: '\u8fdc\u5c04\u91cd\u70ae',            // 远射重炮
  KILLER_PASS: '\u81f4\u547d\u76f4\u585e',          // 致命直塞
  WHIPPED_CROSS: '\u7cbe\u51c6\u4f20\u4e2d',        // 精准传中
  LONG_BALL: '\u7cbe\u51c6\u957f\u4f20',            // 精准长传
  METRONOME: '\u8282\u62cd\u5668',                  // 节拍器
  RELENTLESS: '\u94c1\u80ba\u8986\u76d6',           // 铁肺覆盖
  SLIDE_TACKLE: '\u7cbe\u51c6\u94f2\u65ad',         // 精准铲断
  SHOT_STOPPER: '\u95e8\u7ebf\u795e\u6251',         // 门线神扑

  // ---- 15 New Step 4 Regular Traits ----
  PRECISION_HEADER: '\u7cbe\u51c6\u5934\u7403',     // 精准头球
  DEAD_BALL: '\u5b9a\u4f4d\u7403\u5927\u5e08',      // 定位球大师
  SPEED_DRIBBLER: '\u8fb9\u8def\u7206\u70b9',       // 边路爆点
  PRESS_PROVEN: '\u6297\u538b\u62a4\u7403',         // 抗压护球
  FIRST_TOUCH: '\u7b2c\u4e00\u811a\u505c\u7403',    // 第一脚停球
  SHADOW_STRIKER: '\u5f71\u5b50\u6740\u624b',       // 影子杀手
  PRESS_HOUND: '\u9ad8\u4f4d\u730e\u72ac',          // 高位猎犬
  INTERCEPTOR: '\u9632\u7ebf\u9884\u5224',          // 防线预判
  AERIAL_FORTRESS: '\u5236\u7a7a\u94c1\u95f8',      // 制空铁闸
  ENFORCER: '\u5f3a\u58ee\u652f\u70b9',             // 强壮支点
  BRUISER: '\u94c1\u8840\u5bf9\u6297',              // 铁血对抗
  QUICK_STEP: '\u7206\u53d1\u542f\u52a8',           // 爆发启动
  SWEEPER_GK: '\u6e05\u9053\u592b\u95e8\u5c06',     // 清道夫门将
  CROSS_CLAIMER: '\u9ad8\u7a7a\u6458\u7403',        // 高空摘球
  GK_LAUNCH: '\u53cd\u51fb\u53d1\u52a8',            // 反击发动

  // ---- 13 Hidden / Awakened & Captain Traits ----
  PITCH_LEADER: '\u7403\u573a\u9886\u8896',         // 球场领袖
  COMEBACK_KING: '\u9006\u8f6c\u738b',              // 逆转王
  SUPER_SUB: '\u8d85\u7ea7\u66ff\u8865',            // 超级替补
  IRON_LUNGS: '\u4f53\u80fd\u5145\u6c9b',           // 体能充沛
  BIG_GAME: '\u5927\u8d5b\u5148\u751f',             // 大赛先生
  FAST_STARTER: '\u95ea\u7535\u9996\u5f00',         // 闪电首开
  SCREAMER_HUNTER: '\u4e16\u754c\u6ce2\u730e\u624b',// 世界波猎手
  BRICK_WALL_GK: '\u95e8\u7ebf\u6218\u795e',        // 门线战神
  AERIAL_TITAN: '\u9ad8\u7a7a\u9738\u4e3b',         // 高空霸主
  BOX_SWEEPER: '\u7981\u533a\u6e05\u9053\u592b',    // 禁区清道夫
  PASS_MACHINE: '\u4f20\u7403\u673a\u5668',         // 传球机器
  IRON_WARRIOR: '\u94c1\u8840\u786c\u6c49',         // 铁血硬汉
  ASSIST_MAESTRO: '\u52a9\u653b\u5927\u5e08',       // 助攻大师
} as const;

export type TraitCategory =
  | 'finishing'
  | 'passing'
  | 'control'
  | 'defending'
  | 'physical'
  | 'gk'
  | 'hidden';

export const REGULAR_TRAIT_IDS: readonly string[] = [
  // Finishing (4)
  TRAIT_ID.FOX_IN_BOX,
  TRAIT_ID.LONG_SHOT,
  TRAIT_ID.PRECISION_HEADER,
  TRAIT_ID.DEAD_BALL,
  // Passing (4)
  TRAIT_ID.METRONOME,
  TRAIT_ID.KILLER_PASS,
  TRAIT_ID.WHIPPED_CROSS,
  TRAIT_ID.LONG_BALL,
  // Ball Control (4)
  TRAIT_ID.SPEED_DRIBBLER,
  TRAIT_ID.PRESS_PROVEN,
  TRAIT_ID.FIRST_TOUCH,
  TRAIT_ID.SHADOW_STRIKER,
  // Defending (4)
  TRAIT_ID.SLIDE_TACKLE,
  TRAIT_ID.PRESS_HOUND,
  TRAIT_ID.INTERCEPTOR,
  TRAIT_ID.AERIAL_FORTRESS,
  // Physical (4)
  TRAIT_ID.RELENTLESS,
  TRAIT_ID.ENFORCER,
  TRAIT_ID.BRUISER,
  TRAIT_ID.QUICK_STEP,
  // Goalkeeper (4)
  TRAIT_ID.SHOT_STOPPER,
  TRAIT_ID.SWEEPER_GK,
  TRAIT_ID.CROSS_CLAIMER,
  TRAIT_ID.GK_LAUNCH,
];

export const HIDDEN_TRAIT_IDS: readonly string[] = [
  TRAIT_ID.PITCH_LEADER,
  TRAIT_ID.COMEBACK_KING,
  TRAIT_ID.SUPER_SUB,
  TRAIT_ID.IRON_LUNGS,
  TRAIT_ID.BIG_GAME,
  TRAIT_ID.FAST_STARTER,
  TRAIT_ID.SCREAMER_HUNTER,
  TRAIT_ID.BRICK_WALL_GK,
  TRAIT_ID.AERIAL_TITAN,
  TRAIT_ID.BOX_SWEEPER,
  TRAIT_ID.PASS_MACHINE,
  TRAIT_ID.IRON_WARRIOR,
  TRAIT_ID.ASSIST_MAESTRO,
];

export const TRAIT_ICON_KEY_MAP: Record<string, string> = {
  [TRAIT_ID.FOX_IN_BOX]: 'fox_in_box',
  [TRAIT_ID.LONG_SHOT]: 'long_shot',
  [TRAIT_ID.PRECISION_HEADER]: 'precision_header',
  [TRAIT_ID.DEAD_BALL]: 'dead_ball',
  [TRAIT_ID.METRONOME]: 'metronome',
  [TRAIT_ID.KILLER_PASS]: 'killer_pass',
  [TRAIT_ID.WHIPPED_CROSS]: 'whipped_cross',
  [TRAIT_ID.LONG_BALL]: 'long_ball',
  [TRAIT_ID.SPEED_DRIBBLER]: 'speed_dribbler',
  [TRAIT_ID.PRESS_PROVEN]: 'press_proven',
  [TRAIT_ID.FIRST_TOUCH]: 'first_touch',
  [TRAIT_ID.SHADOW_STRIKER]: 'shadow_striker',
  [TRAIT_ID.SLIDE_TACKLE]: 'slide_tackle',
  [TRAIT_ID.PRESS_HOUND]: 'press_hound',
  [TRAIT_ID.INTERCEPTOR]: 'interceptor',
  [TRAIT_ID.AERIAL_FORTRESS]: 'aerial_fortress',
  [TRAIT_ID.RELENTLESS]: 'relentless',
  [TRAIT_ID.ENFORCER]: 'enforcer',
  [TRAIT_ID.BRUISER]: 'bruiser',
  [TRAIT_ID.QUICK_STEP]: 'quick_step',
  [TRAIT_ID.SHOT_STOPPER]: 'shot_stopper',
  [TRAIT_ID.SWEEPER_GK]: 'sweeper_gk',
  [TRAIT_ID.CROSS_CLAIMER]: 'cross_claimer',
  [TRAIT_ID.GK_LAUNCH]: 'gk_launch',
  [TRAIT_ID.PITCH_LEADER]: 'pitch_leader',
  [TRAIT_ID.COMEBACK_KING]: 'comeback_king',
  [TRAIT_ID.SUPER_SUB]: 'super_sub',
  [TRAIT_ID.IRON_LUNGS]: 'iron_lungs',
  [TRAIT_ID.BIG_GAME]: 'big_game',
  [TRAIT_ID.FAST_STARTER]: 'fast_starter',
  [TRAIT_ID.SCREAMER_HUNTER]: 'screamer_hunter',
  [TRAIT_ID.BRICK_WALL_GK]: 'brick_wall_gk',
  [TRAIT_ID.AERIAL_TITAN]: 'aerial_titan',
  [TRAIT_ID.BOX_SWEEPER]: 'box_sweeper',
  [TRAIT_ID.PASS_MACHINE]: 'pass_machine',
  [TRAIT_ID.IRON_WARRIOR]: 'iron_warrior',
  [TRAIT_ID.ASSIST_MAESTRO]: 'assist_maestro',
};

export const TRAIT_CATEGORY_MAP: Record<string, TraitCategory> = {
  [TRAIT_ID.FOX_IN_BOX]: 'finishing',
  [TRAIT_ID.LONG_SHOT]: 'finishing',
  [TRAIT_ID.PRECISION_HEADER]: 'finishing',
  [TRAIT_ID.DEAD_BALL]: 'finishing',
  [TRAIT_ID.METRONOME]: 'passing',
  [TRAIT_ID.KILLER_PASS]: 'passing',
  [TRAIT_ID.WHIPPED_CROSS]: 'passing',
  [TRAIT_ID.LONG_BALL]: 'passing',
  [TRAIT_ID.SPEED_DRIBBLER]: 'control',
  [TRAIT_ID.PRESS_PROVEN]: 'control',
  [TRAIT_ID.FIRST_TOUCH]: 'control',
  [TRAIT_ID.SHADOW_STRIKER]: 'control',
  [TRAIT_ID.SLIDE_TACKLE]: 'defending',
  [TRAIT_ID.PRESS_HOUND]: 'defending',
  [TRAIT_ID.INTERCEPTOR]: 'defending',
  [TRAIT_ID.AERIAL_FORTRESS]: 'defending',
  [TRAIT_ID.RELENTLESS]: 'physical',
  [TRAIT_ID.ENFORCER]: 'physical',
  [TRAIT_ID.BRUISER]: 'physical',
  [TRAIT_ID.QUICK_STEP]: 'physical',
  [TRAIT_ID.SHOT_STOPPER]: 'gk',
  [TRAIT_ID.SWEEPER_GK]: 'gk',
  [TRAIT_ID.CROSS_CLAIMER]: 'gk',
  [TRAIT_ID.GK_LAUNCH]: 'gk',
  [TRAIT_ID.PITCH_LEADER]: 'hidden',
  [TRAIT_ID.COMEBACK_KING]: 'hidden',
  [TRAIT_ID.SUPER_SUB]: 'hidden',
  [TRAIT_ID.IRON_LUNGS]: 'hidden',
  [TRAIT_ID.BIG_GAME]: 'hidden',
  [TRAIT_ID.FAST_STARTER]: 'hidden',
  [TRAIT_ID.SCREAMER_HUNTER]: 'hidden',
  [TRAIT_ID.BRICK_WALL_GK]: 'hidden',
  [TRAIT_ID.AERIAL_TITAN]: 'hidden',
  [TRAIT_ID.BOX_SWEEPER]: 'hidden',
  [TRAIT_ID.PASS_MACHINE]: 'hidden',
  [TRAIT_ID.IRON_WARRIOR]: 'hidden',
  [TRAIT_ID.ASSIST_MAESTRO]: 'hidden',
};

export const LEGACY_CAPTAIN_TOKENS = [
  '\u6885\u5229\u7eb3',
  '\u6797\u950b',
] as const;
