/**
 * 统一独立页面：主帅自由荣誉黑板 + 抽拉藏品夹板（Coach's Honor Chalkboard & Collection Binder）
 * - 主画布：全屏可自由拖拽、旋转、缩放、切图钉/胶带、切底板（战术绿黑板 / 复古软木墙 / 暖纸剪报墙）的荣誉白板
 * - 开局不空的秘密：默认预钉「梅利纳 2006 出道复古海报」与 2 件「落魄老俱乐部过往旧荣誉」（1998 丙级亚军发黄剪报 + 2006 地区杯褪色锦旗与旧票根），搭配粉笔手绘 T7→T1 冲超路线图
 * - 底部抽拉夹板：平时收起为 46px 窄夹板，点击展开完整 7 门类藏品图鉴（奖杯 21 / 圣物 12 / 绝技 16 / 卡包 20 / 球队旧物 3 / 生涯成就 24 / 编年史 7），支持一键贴上黑板与档案剪报详情
 * - 零 DOM、零 Emoji、零 shadowBlur / ctx.filter；保持 TROPHY_CATALOG / resolveShowcaseItem 导出供 PortalScreen 共用
 */

import { ACHIEVEMENTS } from '../../../core/src/Achievements';
import { LeagueManager } from '../../../core/src/LeagueManager';
import {
  HonorBoardItem,
  HonorBoardPinStyle,
  HonorBoardTheme,
  NewspaperClipping,
  ShowcaseItemKind,
  ShowcasePinItem,
} from '../../../core/src/types';
import { getRelicDescAtLevel, getRelicLevel, V6_RELICS } from '../../../core/src/v6/AstrolabeManager';
import { V6_ACTIVE_SKILLS } from '../../../core/src/v6/skillsCatalog';
import type { V6RelicId } from '../../../core/src/v6/types';
import { ArtAssetId, AssetLoader, getNewsPhotoLayers, getRelicAssetId, getSkillAssetId } from '../AssetLoader';
import {
  drawBadge,
  drawBroadcastHeader,
  drawButton,
  drawFoilShimmer,
  drawNavRail,
  drawPrintCard,
  drawRoundRect,
  drawStamp,
  drawText,
  drawWrappedText,
  fitText,
  getPaperGrainPattern,
  HitRegistry,
  NavRailTab,
} from '../CanvasKit';
import { drawClubCrest } from '../ClubVisuals';
import { SoundEngine } from '../SoundEngine';
import { THEME, VIEWPORT } from '../Theme';
import { drawIcon, IconName } from '../VectorIcons';

export interface TrophyCatalogEntry {
  id: string;
  title: string;
  shortTitle: string;
  category: 'league' | 'milestone' | 'cup';
  artId: ArtAssetId;
  unlockHint: string;
  lore: string;
  accent: string;
}

export const TROPHY_CATALOG: TrophyCatalogEntry[] = [
  { id: 'league_t7', title: 'T7 社区业余联赛冠军杯', shortTitle: 'T7 业余冠军', category: 'league', artId: 'trophy_league_t7_amateur', unlockHint: '夺得第 7 级社区业余联赛总冠军', lore: '锈迹与草皮泥点见证梦开始的地方，每一座王朝都从社区球场起步。', accent: '#CD7F32' },
  { id: 'league_t6', title: 'T6 地区联赛冠军杯', shortTitle: 'T6 地区冠军', category: 'league', artId: 'trophy_league_t6_district', unlockHint: '夺得第 6 级地区联赛总冠军', lore: '走出街区、称霸整座城市的铜质高脚杯，看台上第一次响起整齐的助威歌。', accent: '#D97706' },
  { id: 'league_t5', title: 'T5 丙级联赛冠军杯', shortTitle: 'T5 丙级冠军', category: 'league', artId: 'trophy_league_t5_tier5', unlockHint: '夺得第 5 级丙级联赛总冠军', lore: '迈入职业足球序列的首座正式银杯，标志着俱乐部告别半职业时代。', accent: '#94A3B8' },
  { id: 'league_t4', title: 'T4 乙级联赛冠军杯', shortTitle: 'T4 乙级冠军', category: 'league', artId: 'trophy_league_t4_tier4', unlockHint: '夺得第 4 级乙级联赛总冠军', lore: '双耳纯银奖杯，唯有经受住漫长双循环赛程考验的铁血之师方能举起。', accent: '#CBD5E1' },
  { id: 'league_t3', title: 'T3 甲级联赛冠军杯', shortTitle: 'T3 甲级冠军', category: 'league', artId: 'trophy_league_t3_tier3', unlockHint: '夺得第 3 级甲级联赛总冠军', lore: '鎏金束腰杯身，距离次级巅峰与全国转播聚光灯仅一步之遥。', accent: '#F59E0B' },
  { id: 'league_t2', title: 'T2 冠军联赛金杯', shortTitle: 'T2 冠联金杯', category: 'league', artId: 'trophy_league_t2_championship', unlockHint: '夺得第 2 级冠军联赛总冠军', lore: '最残酷的冲超修罗场桂冠，捧起它便拿到了顶级联赛的入场券。', accent: '#FBBF24' },
  { id: 'league_t1', title: 'T1 超级联赛大耳朵圣杯', shortTitle: 'T1 超级联赛', category: 'league', artId: 'trophy_league_t1_super', unlockHint: '夺得第 1 级超级联赛总冠军', lore: '足球金字塔之巅的至高荣耀，刻满冠军年份的纯金底座将永载史册。', accent: '#FDE047' },

  { id: 'golden_boot', title: '赛季联赛金靴奖', shortTitle: '联赛金靴', category: 'milestone', artId: 'trophy_golden_boot', unlockHint: '本队球员荣膺单赛季联赛射手王', lore: '纯金锻造的战靴雕塑，献给在禁区内一剑封喉的顶级杀手。', accent: '#F59E0B' },
  { id: 'golden_glove', title: '赛季联赛金手套奖', shortTitle: '联赛金手套', category: 'milestone', artId: 'trophy_golden_glove', unlockHint: '本队门将荣膺单赛季零封王', lore: '属于最后一道铁闸的最高褒奖，用一次次神扑守护球门不失。', accent: '#34D399' },
  { id: 'golden_ball', title: '赛季最佳金球奖', shortTitle: '赛季金球', category: 'milestone', artId: 'trophy_golden_ball', unlockHint: '率队夺得联赛冠军并诞生赛季 MVP', lore: '璀璨金球加冕队内绝对核心，记录一个近乎完美的夺冠赛季。', accent: '#FDE047' },
  { id: 'salver_plate', title: '常规赛优胜银盘', shortTitle: '常规赛银盘', category: 'milestone', artId: 'trophy_salver_plate', unlockHint: '常规赛阶段排名第 1', lore: '雕花纯银礼盘，嘉奖整个常规赛最稳定、最具统治力的领跑者。', accent: '#CBD5E1' },
  { id: 'dynasty_crown', title: '双冠王朝皇冠', shortTitle: '王朝皇冠', category: 'milestone', artId: 'trophy_dynasty_crown', unlockHint: '执教生涯累计夺得 2 座及以上总冠军', lore: '镶嵌红宝石的复古王冠，象征俱乐部已建立难以撼动的铁血王朝。', accent: '#EF4444' },
  { id: 'tactical_master', title: '战术宗师纪念杯', shortTitle: '战术宗师', category: 'milestone', artId: 'trophy_tactical_master', unlockHint: '解锁成就「流派成型」或「配方大师」', lore: '献给将阵型哲学、手牌连携与词条共振融会贯通的绿茵棋手。', accent: '#38BDF8' },
  { id: 'silver_urn', title: '零封铁闸银壶', shortTitle: '铁闸银壶', category: 'milestone', artId: 'trophy_silver_urn', unlockHint: '解锁成就「零封铁闸」', lore: '古典双耳银壶，铭刻密不透风的防守纪律与全队协防意识。', accent: '#94A3B8' },
  { id: 'bronze_wood', title: '戴帽锋线橡木盾', shortTitle: '戴帽橡木盾', category: 'milestone', artId: 'trophy_bronze_wood', unlockHint: '解锁成就「戴帽时刻」', lore: '青铜浮雕配胡桃木盾座，纪念单场连入三球的个人英雄主义之夜。', accent: '#D97706' },
  { id: 'modern_spiral', title: '觉醒潜能螺旋杯', shortTitle: '觉醒螺旋杯', category: 'milestone', artId: 'trophy_modern_spiral', unlockHint: '解锁成就「慧眼识珠」', lore: '流线型现代雕塑杯，见证隐藏特质在绿茵场上绽放的瞬间。', accent: '#A78BFA' },
  { id: 'twin_pillar', title: '名帅基石双柱杯', shortTitle: '名帅双柱杯', category: 'milestone', artId: 'trophy_twin_pillar', unlockHint: '解锁成就「名帅之路」', lore: '双柱擎天之姿，表彰在青训、球探与财政建设上达到满级造诣的主帅。', accent: '#FBBF24' },

  { id: 'cup_fa', title: '季后赛争冠典藏杯', shortTitle: '争冠典藏杯', category: 'cup', artId: 'trophy_cup_fa', unlockHint: '任意赛季常规赛排名前 3 晋级冲级/争冠区', lore: '古典足总杯形制，纪念俱乐部跻身赛季最高舞台的荣耀征程。', accent: '#CBD5E1' },
  { id: 'cup_league', title: '火力全开联赛杯', shortTitle: '火力联赛杯', category: 'cup', artId: 'trophy_cup_league', unlockHint: '单赛季联赛总进球达到 35 球及以上', lore: '三耳银杯，专门授予用狂风骤雨般进攻火力征服观众席的球队。', accent: '#60A5FA' },
  { id: 'cup_super', title: '卫冕传奇超级杯', shortTitle: '卫冕超级杯', category: 'cup', artId: 'trophy_cup_super', unlockHint: '执教生涯累计夺得 2 次及以上联赛总冠军', lore: '鎏金盾形高杯，属于一次次站上巅峰并捍卫王者尊严的冠军之师。', accent: '#F59E0B' },
  { id: 'cup_continental', title: '洲际荣耀圣杯', shortTitle: '洲际圣杯', category: 'cup', artId: 'trophy_cup_continental', unlockHint: '称霸 T1 超级联赛，代表联赛站上洲际之巅', lore: '镶金带翼的传世圣杯，是整个荣誉陈列馆最耀眼的镇馆之宝。', accent: '#FDE047' },
];

export interface HeritageKeepsakeEntry {
  id: 'merina_debut_2006' | 'old_glory_1998' | 'old_cup_2006';
  title: string;
  shortTitle: string;
  yearTag: string;
  subtitle: string;
  lore: string;
  artId: ArtAssetId;
  accent: string;
}

export const HERITAGE_CATALOG: HeritageKeepsakeEntry[] = [
  {
    id: 'merina_debut_2006',
    title: '梅利纳 2006 出道复古海报',
    shortTitle: '梅利纳出道海报',
    yearTag: 'DEBUT 2006 · #10',
    subtitle: '俱乐部青训旧藏 · 18 岁一线队首秀纪念',
    lore: '2006 年秋，18 岁的梅利纳身披 10 号球衣在这座老球场完成一线队首秀，一记 30 米落叶球至今仍是老球迷茶余饭后的谈资。二十年后他重返故土，海报却一直留在主帅战术黑板上。',
    artId: 'poster_merina_debut',
    accent: THEME.VERMILION,
  },
  {
    id: 'old_glory_1998',
    title: '1998 丙级联赛亚军 · 发黄剪报',
    shortTitle: '1998 丙级亚军剪报',
    yearTag: '城市体育报 · 1998.05',
    subtitle: '俱乐部历史最高排名 · 老球场最后荣光',
    lore: '“差一分冲乙！”——1998 年那个雨夜，老看台最后一次座无虚席。此后二十年因资金断链与青训流失，俱乐部一路跌回第 7 级社区业余联赛，只剩这张沾着茶渍的剪报证明它曾经辉煌过。',
    artId: 'prologue_04_hometown_club',
    accent: THEME.BRASS,
  },
  {
    id: 'old_cup_2006',
    title: '2006 地区杯冠军 · 褪色锦旗与旧票根',
    shortTitle: '2006 地区杯旧锦旗',
    yearTag: 'DIST. CUP · 2006',
    subtitle: '陈列室最后一座锦标 · 89 分钟绝杀留念',
    lore: '俱乐部陈列室里最后一座像样的锦标——2006 年地区杯决赛第 89 分钟，18 岁的梅利纳替补绝杀。锦旗流苏已经泛白，附带一张 ¥5 主场 B 区旧票根，那之后奖杯柜空了整整二十年。',
    artId: 'trophy_bronze_wood',
    accent: '#D97706',
  },
];

interface SkillStickerDef {
  id: string;
  title: string;
  artId: ArtAssetId;
  desc: string;
  accent: string;
}

const SKILL_STICKER_DEFS: SkillStickerDef[] = [
  { id: 'skill_scalpel_pass', title: '手术刀直塞', artId: 'skill_scalpel_pass', desc: '撕裂对手防线肋部的精准地面渗透传球。', accent: '#22D3EE' },
  { id: 'skill_tiki_flow', title: '传控行云流水', artId: 'skill_tiki_flow', desc: '高频一脚出球与三角传递，牢牢掌控中场节奏。', accent: '#06B6D4' },
  { id: 'skill_dribble_foul', title: '灵巧过人造犯规', artId: 'skill_dribble_foul', desc: '禁区前沿变向摆脱，迫使对手交出致命定位球。', accent: '#38BDF8' },
  { id: 'skill_gegenpress_swarm', title: '高位围猎反抢', artId: 'skill_gegenpress_swarm', desc: '丢球后三秒就地合围，将对手压死在半场出球点。', accent: '#F43F5E' },
  { id: 'skill_blitz_counter', title: '闪电防反突击', artId: 'skill_blitz_counter', desc: '断球瞬间全速纵向推进，直插对手身后空当。', accent: '#A855F7' },
  { id: 'skill_solo_finish', title: '单刀冷静终结', artId: 'skill_solo_finish', desc: '面对出击门将从容推射远角，一锤定音。', accent: '#EF4444' },
  { id: 'skill_power_volley', title: '重炮凌空世界波', artId: 'skill_power_volley', desc: '禁区外迎球怒射，皮球如出膛炮弹直挂死角。', accent: '#F97316' },
  { id: 'skill_aerial_header', title: '空霸强力头槌', artId: 'skill_aerial_header', desc: '后点力压中卫高高跃起，精准砸向球门死角。', accent: '#F59E0B' },
  { id: 'skill_wing_switch', title: '两翼大范围转移', artId: 'skill_wing_switch', desc: '跨越球场的精准斜长传，瞬间拉开边路走廊。', accent: '#EAB308' },
  { id: 'skill_long_ball', title: '过顶长传制导', artId: 'skill_long_ball', desc: '越过中场缠斗的精确制导长传，直接连线锋线尖刀。', accent: '#3B82F6' },
  { id: 'skill_gk_save', title: '门神极限扑救', artId: 'skill_gk_save', desc: '舒展双臂单掌托出必进球，提振整条后防士气。', accent: '#10B981' },
  { id: 'skill_gk_launch', title: '门将手抛快发', artId: 'skill_gk_launch', desc: '没收皮球后第一时间精准手抛，瞬间发动反击。', accent: '#14B8A6' },
  { id: 'skill_slide_tackle', title: '精准倒地铲断', artId: 'skill_slide_tackle', desc: '电光火石间干净利落地断下对手脚下球。', accent: '#22C55E' },
  { id: 'skill_iron_fortress', title: '禁区钢铁防线', artId: 'skill_iron_fortress', desc: '全员落位封堵射门线路，筑起密不透风的城墙。', accent: '#16A34A' },
  { id: 'skill_captain_roar', title: '老队长的怒吼', artId: 'skill_captain_roar', desc: '振臂高呼唤醒全队斗志，逆境中稳住军心。', accent: '#FBBF24' },
  { id: 'skill_total_football_ult', title: '全攻全守终极奥义', artId: 'skill_total_football_ult', desc: '十一人无间换位与压迫，足球哲学的终极形态。', accent: '#FDE047' },
];

interface RewardStickerDef {
  id: string;
  title: string;
  artId: ArtAssetId;
  group: string;
  desc: string;
  accent: string;
}

const REWARD_STICKER_DEFS: RewardStickerDef[] = [
  { id: 'v6_borrow_fusion', title: '跨界奇点借用', artId: 'v6_borrow_fusion', group: '肉鸽补强', desc: '单赛季临时借用未解锁的天赋融合奇点，打造奇兵流派。', accent: '#FDE047' },
  { id: 'reward_stat_boost', title: '核心属性精训', artId: 'reward_stat_boost', group: '肉鸽补强', desc: '赛后特训强化关键球员的核心比赛属性。', accent: '#22C55E' },
  { id: 'reward_line_boost', title: '整条战线升格', artId: 'reward_line_boost', group: '肉鸽补强', desc: '锋线、中场或防线整体获得赛季战力增幅。', accent: '#3B82F6' },
  { id: 'reward_trait_forge', title: '特质熔炉觉醒', artId: 'reward_trait_forge', group: '肉鸽补强', desc: '为队内核心锻造或觉醒稀有比赛特质。', accent: '#A855F7' },
  { id: 'reward_tactical_pact', title: '战术密约契书', artId: 'reward_tactical_pact', group: '肉鸽补强', desc: '签下高风险高回报的赛季战术契约。', accent: '#EF4444' },
  { id: 'reward_chemistry_forge', title: '更衣室默契锻造', artId: 'reward_chemistry_forge', group: '肉鸽补强', desc: '大幅提升首发搭档之间的绿线化学反应。', accent: '#10B981' },
  { id: 'reward_event_morale', title: '士气沸腾时刻', artId: 'reward_event_morale', group: '肉鸽补强', desc: '赛后更衣室嘉奖与媒体造势，令全队士气高涨。', accent: '#F59E0B' },
  { id: 'perk_attack', title: '进攻流派词条', artId: 'perk_attack', group: '流派词条', desc: '强化射门终结、边路突击与禁区抢点的进攻词条系。', accent: '#EF4444' },
  { id: 'perk_defense', title: '铁血防守词条', artId: 'perk_defense', group: '流派词条', desc: '强化拦截封堵、门将扑救与防线抗压的防守词条系。', accent: '#10B981' },
  { id: 'perk_control', title: '节奏掌控词条', artId: 'perk_control', group: '流派词条', desc: '强化传导组织、体能续航与临场指令效率的掌控词条系。', accent: '#3B82F6' },
  { id: 'pack_recruit', title: '球探引援盲盒', artId: 'pack_recruit', group: '赛后卡包', desc: '开启球探推荐的潜力股与即战力球员包。', accent: '#38BDF8' },
  { id: 'pack_tactics', title: '战术大师卡包', artId: 'pack_tactics', group: '赛后卡包', desc: '获取临场指令附魔与手牌超频强化的战术包。', accent: '#F59E0B' },
  { id: 'pack_perk', title: '流派词条盲盒', artId: 'pack_perk', group: '赛后卡包', desc: '三选一赛季 Rogue 词条，凑齐同系激活共振。', accent: '#A855F7' },
  { id: 'pack_relic', title: '战术传承宝箱', artId: 'pack_relic', group: '赛后卡包', desc: '开出改变整季规则的强力战术传承或传承升星。', accent: '#FDE047' },
  { id: 'pack_line', title: '战线特训卡包', artId: 'pack_line', group: '赛后卡包', desc: '定向强化门将、后卫、中场或前锋线的集体能力。', accent: '#22C55E' },
  { id: 'pack_chemistry', title: '默契羁绊卡包', artId: 'pack_chemistry', group: '赛后卡包', desc: '催化锋线双煞与中后场铁三角的默契连线。', accent: '#14B8A6' },
  { id: 'pack_gamble', title: '豪赌奇兵卡包', artId: 'pack_gamble', group: '赛后卡包', desc: '高波动、高上限的搏命型补强盲盒。', accent: '#EF4444' },
  { id: 'pack_pact', title: '禁区密约卡包', artId: 'pack_pact', group: '赛后卡包', desc: '与神秘经纪人或战术顾问缔结特殊赛季协议。', accent: '#F97316' },
  { id: 'pack_trait', title: '特质觉醒卡包', artId: 'pack_trait', group: '赛后卡包', desc: '激发队内关键球员隐藏潜能的稀有卡包。', accent: '#C084FC' },
  { id: 'pack_event', title: '更衣室奇遇包', artId: 'pack_event', group: '赛后卡包', desc: '触发俱乐部突发事件与额外声望红利。', accent: '#FBBF24' },
];

const ACH_ART_IDS: Array<{ id: string; artId: ArtAssetId }> = [
  { id: 'ach_first_draft', artId: 'ach_first_draft' },
  { id: 'ach_first_win', artId: 'ach_first_win' },
  { id: 'ach_playoffs', artId: 'ach_playoffs' },
  { id: 'ach_champion', artId: 'ach_champion' },
  { id: 'ach_dynasty', artId: 'ach_dynasty' },
  { id: 'ach_hattrick', artId: 'ach_hattrick' },
  { id: 'ach_clean_sheet', artId: 'ach_clean_sheet' },
  { id: 'ach_craft_card', artId: 'ach_craft_card' },
  { id: 'ach_recipe_5', artId: 'ach_recipe_5' },
  { id: 'ach_hidden_trait', artId: 'ach_hidden_trait' },
  { id: 'ach_synergy', artId: 'ach_synergy' },
  { id: 'ach_meta_lv3', artId: 'ach_meta_lv3' },
];

const ACH_VISUAL_MAP: Record<string, { art?: ArtAssetId; icon: IconName; tint: string }> = {
  ach_first_draft: { art: 'ach_first_draft', icon: 'sparkle', tint: THEME.GOLD_LIGHT },
  ach_first_win: { art: 'ach_first_win', icon: 'ball', tint: THEME.GOLD_LIGHT },
  ach_playoffs: { art: 'ach_playoffs', icon: 'bolt', tint: THEME.GOLD_LIGHT },
  ach_champion: { art: 'ach_champion', icon: 'trophy', tint: THEME.GOLD_LIGHT },
  ach_dynasty: { art: 'ach_dynasty', icon: 'star', tint: THEME.GOLD_LIGHT },
  ach_hattrick: { art: 'ach_hattrick', icon: 'ball', tint: THEME.GOLD_LIGHT },
  ach_clean_sheet: { art: 'ach_clean_sheet', icon: 'shield', tint: THEME.LIME },
  ach_craft_card: { art: 'ach_craft_card', icon: 'craft', tint: '#60A5FA' },
  ach_recipe_5: { art: 'ach_recipe_5', icon: 'card', tint: '#C084FC' },
  ach_hidden_trait: { art: 'ach_hidden_trait', icon: 'sparkle', tint: THEME.GOLD_HOT },
  ach_synergy: { art: 'ach_synergy', icon: 'bolt', tint: THEME.LIME },
  ach_meta_lv3: { art: 'ach_meta_lv3', icon: 'talent', tint: THEME.GOLD },
  ach_secret_retire: { icon: 'star', tint: THEME.GOLD_LIGHT },
  ach_skill_rank3: { icon: 'bolt', tint: '#60A5FA' },
  ach_skill_mutate: { icon: 'sparkle', tint: '#C084FC' },
  ach_fusion_power: { icon: 'craft', tint: THEME.GOLD },
  ach_lv4_card: { icon: 'card', tint: THEME.GOLD_LIGHT },
  ach_corrupted_win: { icon: 'bolt', tint: THEME.VERMILION },
  ach_win_streak_5: { icon: 'trophy', tint: THEME.LIME },
  ach_big_win: { icon: 'ball', tint: THEME.GOLD_LIGHT },
  ach_comeback_win: { icon: 'bolt', tint: THEME.LIME },
  ach_triple_synergy: { icon: 'link', tint: '#A78BFA' },
  ach_scout_master: { icon: 'sparkle', tint: '#60A5FA' },
  ach_top_tier: { icon: 'trophy', tint: THEME.GOLD_LIGHT },
};

export interface ResolvedShowcaseItem {
  kind: ShowcaseItemKind;
  id: string;
  instanceId?: string;
  dateTag?: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  description: string;
  statusLabel: string;
  artId: ArtAssetId;
  isDieCut: boolean;
  unlocked: boolean;
  count?: number;
  accent: string;
}

function boardItemKey(kind: ShowcaseItemKind, id: string, instanceId?: string): string {
  return `${kind}:${id}:${instanceId ?? ''}`;
}

function formatShortRealDate(iso?: string): string {
  if (!iso) return '';
  const parts = iso.split('-');
  if (parts.length >= 2) return `${parts[0]}.${parts[1]}`;
  return iso;
}

/** 供荣誉黑板与门户页共用：将任意展品解析为可渲染的美术与文案信息 */
export function resolveShowcaseItem(league: LeagueManager, item: ShowcasePinItem): ResolvedShowcaseItem | null {
  const hof = league.getHallOfFame();
  const rogue = league.getV6SeasonRogue();
  const ast = league.getV6Astrolabe();
  const st = league.getState();

  if (item.kind === 'heritage') {
    const hDef = HERITAGE_CATALOG.find(h => h.id === item.id);
    if (!hDef) return null;
    return {
      kind: 'heritage',
      id: hDef.id,
      title: hDef.title,
      shortTitle: hDef.shortTitle,
      subtitle: hDef.subtitle,
      description: hDef.lore,
      statusLabel: '球队旧藏',
      artId: hDef.artId,
      isDieCut: false,
      unlocked: true,
      accent: hDef.accent,
    };
  }

  if (item.kind === 'clipping') {
    const clip = league.getNewspaperClippings().find(c => c.id === item.id);
    if (!clip) return null;
    const layers = getNewsPhotoLayers(clip.category, clip.photoSeed);
    return {
      kind: 'clipping',
      id: clip.id,
      dateTag: `S${clip.season}·R${clip.round}`,
      title: clip.headline,
      shortTitle: clip.headline,
      subtitle: `《绿茵快报》第 ${clip.season} 季第 ${clip.round} 轮 · ${clip.tag} · ${clip.clippedAt}`,
      description:
        clip.section === 'golden_boy' && clip.leaderboardLines?.length
          ? clip.leaderboardLines.join('\n')
          : clip.body || clip.summary,
      statusLabel: '剪报典藏',
      artId: layers.bg,
      isDieCut: false,
      unlocked: true,
      accent: THEME.VERMILION,
    };
  }

  if (item.kind === 'trophy') {
    const def = TROPHY_CATALOG.find(t => t.id === item.id);
    if (!def) return null;
    const rec = hof.trophies?.[def.id];
    const unlocked = !!rec && rec.count > 0;
    const instList = rec?.instances ?? [];
    const inst = item.instanceId
      ? instList.find(x => x.instanceId === item.instanceId) ?? instList[0]
      : instList[instList.length - 1];
    const seasonNum = inst?.seasonNumber ?? rec?.lastSeason ?? rec?.firstSeason ?? 1;
    const realDate = inst?.obtainedAt ?? '';
    const clubLabel = inst?.clubName || rec?.clubName || league.getUserClub().name;
    const dateTag = unlocked
      ? realDate
        ? `S${seasonNum} · ${formatShortRealDate(realDate)}`
        : `S${seasonNum} 夺冠`
      : undefined;
    const subtitle = unlocked
      ? item.instanceId
        ? `${clubLabel} · 第 ${seasonNum} 赛季${realDate ? ` · ${realDate}` : ''}`
        : `${clubLabel} · 第 ${seasonNum} 赛季${realDate ? ` · ${realDate}` : ''}${rec.count > 1 ? ` · 共 ${rec.count} 座` : ''}`
      : `解锁条件：${def.unlockHint}`;
    const noteText = inst?.note || rec?.note || rec?.bestNote;
    return {
      kind: 'trophy',
      id: def.id,
      instanceId: inst?.instanceId,
      dateTag,
      title: def.title,
      shortTitle: def.shortTitle,
      subtitle,
      description: unlocked && noteText ? `${noteText}。${def.lore}` : def.lore,
      statusLabel: unlocked ? (item.instanceId ? `S${seasonNum} 典藏` : `已获得 ×${rec.count}`) : '虚位以待',
      artId: def.artId,
      isDieCut: true,
      unlocked,
      count: rec?.count ?? 0,
      accent: def.accent,
    };
  }

  if (item.kind === 'relic') {
    const rDef = V6_RELICS[item.id as V6RelicId];
    const artId = getRelicAssetId(item.id);
    if (!rDef || !artId) return null;
    const equipped = rogue.seasonRelics.includes(item.id as V6RelicId);
    const collected = equipped || (hof.collectedRelics ?? []).includes(item.id);
    const lv = equipped ? getRelicLevel(rogue, item.id as V6RelicId) : 1;
    const rarLabel = rDef.rarity === 'mythic' ? '神话传承' : rDef.rarity === 'gold' ? '传说传承' : '史诗传承';
    const rarCol = rDef.rarity === 'mythic' ? THEME.VERMILION : rDef.rarity === 'gold' ? THEME.BRASS : THEME.VIOLET;
    return {
      kind: 'relic',
      id: item.id,
      title: rDef.name,
      shortTitle: rDef.name,
      subtitle: `${rarLabel}${equipped ? ` · 本季装备 Lv.${lv}` : collected ? ' · 已永久收录图鉴' : ' · 赛后传承盲盒获取'}`,
      description: getRelicDescAtLevel(item.id as V6RelicId, lv),
      statusLabel: equipped ? `本季 Lv.${lv}` : collected ? '已收藏' : '未收录',
      artId,
      isDieCut: true,
      unlocked: collected,
      accent: rarCol,
    };
  }

  if (item.kind === 'skill') {
    const sDef = SKILL_STICKER_DEFS.find(s => s.id === item.id);
    if (!sDef) return null;
    const unlockedArtSet = new Set<ArtAssetId>();
    const equippedArtSet = new Set<ArtAssetId>();
    for (const sk of V6_ACTIVE_SKILLS) {
      const aid = getSkillAssetId(sk.id, sk.style, sk.tendency);
      if (ast.unlockedSkills.includes(sk.id)) unlockedArtSet.add(aid);
      if (ast.equippedSkills.includes(sk.id)) equippedArtSet.add(aid);
    }
    const equipped = equippedArtSet.has(sDef.artId);
    const unlocked = unlockedArtSet.has(sDef.artId);
    return {
      kind: 'skill',
      id: sDef.id,
      title: sDef.title,
      shortTitle: sDef.title,
      subtitle: equipped ? '当前已装备至比赛 F1-F4 绝技槽' : unlocked ? '已在战术天赋点亮' : '在教练天赋解锁对应流派主动技',
      description: sDef.desc,
      statusLabel: equipped ? '已装备' : unlocked ? '已点亮' : '未点亮',
      artId: sDef.artId,
      isDieCut: true,
      unlocked,
      accent: sDef.accent,
    };
  }

  if (item.kind === 'ach') {
    const ach = ACHIEVEMENTS.find(a => a.id === item.id);
    const artDef = ACH_ART_IDS.find(a => a.id === item.id);
    if (!ach || !artDef) return null;
    const unlocked = hof.unlockedAchievements.includes(ach.id);
    return {
      kind: 'ach',
      id: ach.id,
      title: ach.title,
      shortTitle: ach.title,
      subtitle: unlocked ? `已解锁里程碑成就 · 奖励 +${ach.metaReward} 天赋点` : `未解锁 · 奖励 +${ach.metaReward} 天赋点`,
      description: ach.desc,
      statusLabel: unlocked ? '已解锁' : '未解锁',
      artId: artDef.artId,
      isDieCut: false,
      unlocked,
      accent: THEME.BRASS,
    };
  }

  if (item.kind === 'reward') {
    const rw = REWARD_STICKER_DEFS.find(r => r.id === item.id);
    if (!rw) return null;
    const hasProgress =
      hof.seasonsPlayed > 0 ||
      hof.totalWins > 0 ||
      st.currentRound > 1 ||
      league.getUserClub().squad.length > 0;
    return {
      kind: 'reward',
      id: rw.id,
      title: rw.title,
      shortTitle: rw.title,
      subtitle: `${rw.group} · 赛季征程模切贴纸`,
      description: rw.desc,
      statusLabel: hasProgress ? '图鉴收录' : '征程解锁',
      artId: rw.artId,
      isDieCut: true,
      unlocked: hasProgress,
      accent: rw.accent,
    };
  }

  return null;
}

type MainHall = 'trophies' | 'stickers' | 'career' | 'chronicles';
type DrawerTab = 'trophy' | 'relic' | 'skill' | 'reward' | 'heritage' | 'clipping' | 'career' | 'chronicles';

export interface TrophyRoomActions {
  onBack: () => void;
  onNavigate?: (tab: NavRailTab) => void;
  onSave?: () => void;
  onToast?: (msg: string, color?: string) => void;
  onBurst?: (x: number, y: number, color?: string) => void;
}

interface BoardRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface RenderedBoardItemBox {
  item: HonorBoardItem;
  cx: number;
  cy: number;
  w: number;
  h: number;
}

export class TrophyRoomScreen {
  private drawerOpen = false;
  private drawerAnim = 0; // 0 = 收起, 1 = 展开
  private drawerTab: DrawerTab = 'trophy';
  private page = 0;
  private achPage = 0;
  private chronPage = 0;
  private detailItem: ShowcasePinItem | null = null;
  private expandModalOpen = false;
  private selectedKey: string | null = null;
  private layoutPresetIdx = 0;
  private polishShimmerId: string | null = null;
  private polishShimmerUntil = 0;

  // 指针拖拽状态
  private lastBoardRect: BoardRect = { x: 20, y: 74, w: 1240, h: 590 };
  private lastRenderedBoxes: RenderedBoardItemBox[] = [];
  private lastLeagueRef: LeagueManager | null = null;
  private draggingItem: HonorBoardItem | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragOriginItemX = 0;
  private dragOriginItemY = 0;
  private dragMoved = false;

  public setMainHall(hall: MainHall): void {
    if (hall === 'career') {
      this.drawerTab = 'career';
      this.drawerOpen = true;
    } else if (hall === 'chronicles') {
      this.drawerTab = 'chronicles';
      this.drawerOpen = true;
    } else if (hall === 'stickers') {
      this.drawerTab = 'relic';
      this.drawerOpen = false;
    } else {
      this.drawerTab = 'trophy';
      this.drawerOpen = false;
    }
    this.page = 0;
  }

  public isAnimating(): boolean {
    const target = this.drawerOpen ? 1 : 0;
    return (
      Math.abs(this.drawerAnim - target) > 0.008 ||
      this.draggingItem !== null ||
      performance.now() < this.polishShimmerUntil
    );
  }

  public update(dtSec: number): void {
    const target = this.drawerOpen ? 1 : 0;
    if (Math.abs(this.drawerAnim - target) > 0.004) {
      const speed = 9.5;
      this.drawerAnim += (target - this.drawerAnim) * Math.min(1, dtSec * speed);
      if (Math.abs(this.drawerAnim - target) <= 0.005) {
        this.drawerAnim = target;
      }
    }
  }

  public handleEscape(): boolean {
    if (this.expandModalOpen) {
      this.expandModalOpen = false;
      return true;
    }
    if (this.detailItem) {
      this.detailItem = null;
      return true;
    }
    if (this.drawerOpen) {
      this.drawerOpen = false;
      return true;
    }
    if (this.selectedKey) {
      this.selectedKey = null;
      return true;
    }
    return false;
  }

  public onWheel(deltaY: number): boolean {
    if (this.detailItem || this.expandModalOpen) return true;
    if (!this.drawerOpen) return false;
    const step = deltaY > 0 ? 1 : -1;
    if (this.drawerTab === 'career') {
      const totalPages = Math.max(1, Math.ceil(ACHIEVEMENTS.length / 6));
      this.achPage = Math.max(0, Math.min(totalPages - 1, this.achPage + step));
      return true;
    }
    if (this.drawerTab === 'chronicles') {
      this.chronPage = Math.max(0, this.chronPage + step);
      return true;
    }
    this.page = Math.max(0, this.page + step);
    return true;
  }

  public onPointerDown(x: number, y: number): void {
    if (this.detailItem || this.expandModalOpen || !this.lastLeagueRef) return;
    // 若抽屉处于展开状态且点击了黑板上半区，先允许拖拽或点击黑板；点击黑板空白处收起抽屉
    const b = this.lastBoardRect;
    const insideBoard = x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    if (!insideBoard) return;

    // 逆序命中（最上层元素优先）
    for (let i = this.lastRenderedBoxes.length - 1; i >= 0; i--) {
      const box = this.lastRenderedBoxes[i];
      const dx = x - box.cx;
      const dy = y - box.cy;
      const rad = (-box.item.rotDeg * Math.PI) / 180;
      const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
      if (Math.abs(lx) <= box.w / 2 + 6 && Math.abs(ly) <= box.h / 2 + 6) {
        this.selectedKey = boardItemKey(box.item.kind, box.item.id, box.item.instanceId);
        this.lastLeagueRef.bringHonorBoardItemToFront(box.item.kind, box.item.id, box.item.instanceId);
        const board = this.lastLeagueRef.getHonorBoard();
        const live =
          board.items.find(
            it => boardItemKey(it.kind, it.id, it.instanceId) === this.selectedKey
          ) ?? box.item;
        this.draggingItem = live;
        this.dragStartX = x;
        this.dragStartY = y;
        this.dragOriginItemX = live.x;
        this.dragOriginItemY = live.y;
        this.dragMoved = false;
        SoundEngine.playClick();
        return;
      }
    }

    // 点中黑板空白处：取消选中，并顺手收起展开中的夹板
    this.selectedKey = null;
    if (this.drawerOpen) {
      this.drawerOpen = false;
    }
  }

  public onPointerMove(x: number, y: number): void {
    if (!this.draggingItem) return;
    const dx = x - this.dragStartX;
    const dy = y - this.dragStartY;
    if (!this.dragMoved && Math.hypot(dx, dy) < 6) return;
    this.dragMoved = true;
    const b = this.lastBoardRect;
    const nx = this.dragOriginItemX + dx / Math.max(1, b.w);
    const ny = this.dragOriginItemY + dy / Math.max(1, b.h);
    this.draggingItem.x = Math.max(0.07, Math.min(0.93, nx));
    this.draggingItem.y = Math.max(0.13, Math.min(0.87, ny));
  }

  public onPointerUp(_x: number, _y: number, onSave: () => void): void {
    if (!this.draggingItem) return;
    const didMove = this.dragMoved;
    this.draggingItem = null;
    this.dragMoved = false;
    if (didMove) {
      onSave();
    }
  }

  private getItemBaseSize(item: HonorBoardItem): { w: number; h: number } {
    if (item.kind === 'heritage') {
      if (item.id === 'merina_debut_2006') return { w: 148, h: 196 };
      if (item.id === 'old_glory_1998') return { w: 184, h: 146 };
      return { w: 152, h: 158 };
    }
    if (item.kind === 'clipping') return { w: 190, h: 154 };
    if (item.kind === 'trophy') return { w: 122, h: 144 };
    if (item.kind === 'ach') return { w: 118, h: 132 };
    return { w: 108, h: 124 };
  }

  private applyAutoLayout(league: LeagueManager, actions: TrophyRoomActions): void {
    const board = league.getHonorBoard();
    const hof = league.getHallOfFame();
    const items = [...board.items];
    const hasKey = (k: ShowcaseItemKind, id: string, instanceId?: string) =>
      items.some(x => boardItemKey(x.kind, x.id, x.instanceId) === boardItemKey(k, id, instanceId));

    // 若黑板件数较少，顺手把已解锁但还没上墙的奖杯实例/圣物自动带上来
    if (items.length < 9) {
      for (const t of TROPHY_CATALOG) {
        const rec = hof.trophies?.[t.id];
        if (!rec || rec.count <= 0) continue;
        const insts = rec.instances ?? [];
        if (insts.length > 0) {
          for (const inst of insts) {
            if (!hasKey('trophy', t.id, inst.instanceId) && items.length < 12) {
              items.push({ kind: 'trophy', id: t.id, instanceId: inst.instanceId, x: 0.5, y: 0.5, scale: 1.0, rotDeg: 0, pinStyle: 'pin' });
            }
          }
        } else if (!hasKey('trophy', t.id) && items.length < 12) {
          items.push({ kind: 'trophy', id: t.id, x: 0.5, y: 0.5, scale: 1.0, rotDeg: 0, pinStyle: 'pin' });
        }
      }
      for (const rid of hof.collectedRelics ?? []) {
        if (!hasKey('relic', rid) && items.length < 12) {
          items.push({ kind: 'relic', id: rid, x: 0.5, y: 0.5, scale: 0.96, rotDeg: 0, pinStyle: 'tape' });
        }
      }
    }

    const mode = this.layoutPresetIdx % 3;
    this.layoutPresetIdx += 1;
    const modeNames = ['复古剪报墙', '金字塔阵型', '整齐陈列'];

    const n = items.length;
    if (mode === 0) {
      // 复古剪报墙：错落有致，微倾斜，贴纸/图钉混搭
      const cols = Math.min(5, Math.max(3, Math.ceil(Math.sqrt(n * 1.4))));
      const rows = Math.max(1, Math.ceil(n / cols));
      items.forEach((it, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const rowCount = row === rows - 1 ? n - row * cols : cols;
        const xSpan = 0.72;
        const xStart = 0.5 - xSpan / 2;
        it.x = rowCount === 1 ? 0.5 : xStart + (col / Math.max(1, rowCount - 1)) * xSpan;
        it.y = rows === 1 ? 0.48 : 0.34 + (row / Math.max(1, rows - 1)) * 0.40 + (col % 2 === 0 ? -0.025 : 0.025);
        it.rotDeg = ((i * 5 + row * 3) % 7 - 3) * 2;
        it.pinStyle = it.id === 'merina_debut_2006' || i % 3 === 0 ? 'tape' : 'pin';
      });
    } else if (mode === 1) {
      // 金字塔阵型：上少下多，居中稳重
      const slots: Array<{ x: number; y: number; rot: number }> = [
        { x: 0.50, y: 0.34, rot: 0 },
        { x: 0.30, y: 0.48, rot: -3 },
        { x: 0.70, y: 0.48, rot: 3 },
        { x: 0.18, y: 0.68, rot: -2 },
        { x: 0.40, y: 0.70, rot: -1 },
        { x: 0.60, y: 0.70, rot: 1 },
        { x: 0.82, y: 0.68, rot: 2 },
        { x: 0.28, y: 0.28, rot: -4 },
        { x: 0.72, y: 0.28, rot: 4 },
      ];
      items.forEach((it, i) => {
        const sl = slots[i % slots.length];
        it.x = sl.x;
        it.y = sl.y;
        it.rotDeg = sl.rot;
      });
    } else {
      // 整齐陈列：0° 水平对齐网格
      const cols = Math.min(5, Math.max(3, Math.ceil(n / 2)));
      const rows = Math.max(1, Math.ceil(n / cols));
      items.forEach((it, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const rowCount = row === rows - 1 ? n - row * cols : cols;
        it.x = rowCount === 1 ? 0.5 : 0.16 + (col / Math.max(1, rowCount - 1)) * 0.68;
        it.y = rows === 1 ? 0.48 : 0.34 + (row / Math.max(1, rows - 1)) * 0.40;
        it.rotDeg = 0;
        it.pinStyle = 'pin';
      });
    }

    league.setHonorBoardItems(items);
    SoundEngine.playRewardChime();
    actions.onSave?.();
    actions.onBurst?.(this.lastBoardRect.x + this.lastBoardRect.w / 2, this.lastBoardRect.y + this.lastBoardRect.h / 2, THEME.GOLD_LIGHT);
    actions.onToast?.(`已切换布局：「${modeNames[mode]}」`, THEME.GOLD_LIGHT);
  }

  public render(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: TrophyRoomActions
  ): void {
    this.lastLeagueRef = league;
    const st = league.getState();
    const hof = league.getHallOfFame();
    const board = league.getHonorBoard();
    const boardsInfo = league.getHonorBoardsInfo();
    const hasRail = !!actions.onNavigate;

    const unlockedTrophies = TROPHY_CATALOG.filter(t => (hof.trophies?.[t.id]?.count ?? 0) > 0).length;
    const collectedRelics = (hof.collectedRelics ?? []).length;
    const unlockedAchCount = hof.unlockedAchievements.length;
    const chronicles = league.getChronicles();
    const completedChronCount = chronicles.filter(c => c.status === 'completed').length;

    drawBroadcastHeader(ctx, hits, {
      kicker: 'COACH HONOR BOARD · 战术室自由荣誉黑板',
      title: '主帅荣誉黑板',
      club: hasRail ? league.getUserClub() : undefined,
      onBack: hasRail ? undefined : actions.onBack,
      badge: `黑板 ${boardsInfo.activeIndex + 1}/${boardsInfo.boards.length} · 本板 ${board.items.length}/24 · 资金 ¥${league.getClubFunds()}万`,
      metaPoints: st.metaPointsTotal,
      showSoundToggle: true,
    });

    if (actions.onNavigate) {
      drawNavRail(ctx, hits, 'hof', actions.onNavigate);
    }

    const LX = hasRail ? 96 : 16;
    const W = 1264 - LX;

    // 黑板占满主视觉区 (y: 72 .. 662)
    const boardX = LX;
    const boardY = 72;
    const boardW = W;
    const boardH = 590;
    this.lastBoardRect = { x: boardX, y: boardY, w: boardW, h: boardH };

    this.renderHonorBoardSurface(ctx, league, boardX, boardY, boardW, boardH, board.theme);

    // 顶部悬浮精简控制条（一键摆墙 + 多黑板切换/扩建 + 底板切换）
    this.renderBoardTopControls(ctx, hits, league, boardX, boardY, boardW, board.theme, actions);

    // 渲染所有自由摆放的荣誉物件（旧物海报/剪报/锦旗、透明奖杯、圣物/绝技/卡包贴纸、成就相片）
    this.lastRenderedBoxes = [];
    for (const item of board.items) {
      this.renderBoardItem(ctx, league, item, boardX, boardY, boardW, boardH);
    }

    // 选中物件的悬浮编辑条（旋转 / 缩放 / 图钉胶带 / 置顶 / 移板 / 档案 / 收起）
    if (this.selectedKey && !this.detailItem && !this.expandModalOpen && this.drawerAnim < 0.25) {
      const selBox = this.lastRenderedBoxes.find(
        b => boardItemKey(b.item.kind, b.item.id, b.item.instanceId) === this.selectedKey
      );
      if (selBox) {
        this.renderSelectedItemToolbar(ctx, hits, league, selBox, boardX, boardY, boardW, boardH, actions);
      }
    }

    // 右下角轻量拖拽提示（仅在未展开夹板且未选中时显示）
    if (!this.selectedKey && this.drawerAnim < 0.1) {
      const tipText = '拖拽任意物件自由摆墙 · 点击可旋转 / 缩放 / 换图钉胶带 / 看故事';
      const tipW = 412;
      const tipX = boardX + boardW - tipW - 18;
      const tipY = boardY + boardH - 34;
      drawRoundRect(ctx, tipX, tipY, tipW, 24, 12, 'rgba(11, 22, 18, 0.72)', 'rgba(231, 194, 102, 0.35)', 1);
      drawText(ctx, tipText, tipX + tipW / 2, tipY + 12, {
        size: 11.5,
        color: '#E5DEC9',
        align: 'center',
      });
    }

    // ==================== 底部抽拉「藏品图鉴夹板」 ====================
    this.renderCollectionBinderDrawer(
      ctx,
      hits,
      league,
      LX,
      W,
      { unlockedTrophies, collectedRelics, unlockedAchCount, completedChronCount, totalChronicles: chronicles.length },
      actions
    );

    // ==================== 档案剪报详情弹窗 ====================
    if (this.detailItem) {
      this.renderDetailModal(ctx, hits, league, this.detailItem, actions);
    }

    // ==================== 扩建荣誉黑板确认弹窗 ====================
    if (this.expandModalOpen) {
      this.renderExpandBoardModal(ctx, hits, league, actions);
    }
  }

  /** 绘制黑板 / 软木墙 / 暖纸剪报墙三种质感的实体边框与底板粉笔涂鸦 */
  private renderHonorBoardSurface(
    ctx: CanvasRenderingContext2D,
    league: LeagueManager,
    x: number,
    y: number,
    w: number,
    h: number,
    theme: HonorBoardTheme
  ): void {
    const club = league.getUserClub();
    const curTier = league.getState().currentTier ?? 7;

    // 外层胡桃木画框 + 投影
    drawRoundRect(ctx, x + 5, y + 6, w, h, 10, THEME.HARD_SHADOW);
    drawRoundRect(ctx, x, y, w, h, 10, '#2B1B11', THEME.INK_LINE, 3);
    // 木框内沿高光
    ctx.strokeStyle = 'rgba(216, 168, 66, 0.34)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);

    const ix = x + 12;
    const iy = y + 12;
    const iw = w - 24;
    const ih = h - 24;

    if (theme === 'chalkboard') {
      const grad = ctx.createLinearGradient(ix, iy, ix + iw, iy + ih);
      grad.addColorStop(0, '#163226');
      grad.addColorStop(0.5, '#11271E');
      grad.addColorStop(1, '#0E2119');
      drawRoundRect(ctx, ix, iy, iw, ih, 5, grad, '#09140F', 2);

      // 粉笔灰柔光晕（模拟擦过的战术黑板）
      ctx.save();
      const dust = ctx.createRadialGradient(ix + iw * 0.48, iy + ih * 0.46, 30, ix + iw * 0.48, iy + ih * 0.46, iw * 0.48);
      dust.addColorStop(0, 'rgba(235, 245, 238, 0.065)');
      dust.addColorStop(0.6, 'rgba(220, 235, 225, 0.025)');
      dust.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
      ctx.fillStyle = dust;
      ctx.fillRect(ix, iy, iw, ih);

      // 粉笔手绘暗纹：球队队徽水印 + 冲超路线 T7 -> T1 蓝图
      ctx.globalAlpha = 0.11;
      drawClubCrest(ctx, ix + iw * 0.50, iy + ih * 0.49, 108, club);
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = '#DCECE2';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 5]);
      // 左侧简易足球战术半场线
      ctx.strokeRect(ix + 24, iy + 58, iw - 48, ih - 104);
      ctx.beginPath();
      ctx.arc(ix + iw / 2, iy + ih * 0.49, 76, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 左上粉笔手写标语
      ctx.globalAlpha = 0.42;
      drawText(ctx, `${club.name} · 复兴作战荣誉墙`, ix + 34, iy + 78, {
        size: 16,
        bold: true,
        italic: true,
        color: '#E5EFE8',
      });
      drawText(ctx, '“哪怕跌回谷底，也要把奖杯一座座赢回来。”', ix + 34, iy + 100, {
        size: 12,
        italic: true,
        color: '#B8D0C2',
      });

      // 底部粉笔手绘 T7 → T1 攀登阶梯
      const ladderY = iy + ih - 24;
      const tiers = [7, 6, 5, 4, 3, 2, 1];
      const stepStart = ix + 48;
      const stepSpan = 500;
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#C9DDD0';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(stepStart, ladderY);
      ctx.lineTo(stepStart + stepSpan, ladderY);
      ctx.stroke();
      tiers.forEach((t, idx) => {
        const tx = stepStart + (idx / (tiers.length - 1)) * stepSpan;
        const reached = t >= curTier;
        const isCurrent = t === curTier;
        ctx.fillStyle = isCurrent ? THEME.GOLD_LIGHT : reached ? '#9CD5B0' : '#4C6B5C';
        ctx.beginPath();
        ctx.arc(tx, ladderY, isCurrent ? 5.5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
        if (isCurrent) {
          ctx.strokeStyle = THEME.GOLD_LIGHT;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(tx, ladderY, 9.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        drawText(ctx, `T${t}`, tx, ladderY - 14, {
          size: 11,
          bold: isCurrent,
          color: isCurrent ? THEME.GOLD_LIGHT : '#C9DDD0',
          align: 'center',
          mono: true,
        });
      });
      ctx.restore();

      // 黑板底部木质粉笔槽 + 白色/黄色粉笔与板擦
      const ledgeY = y + h - 10;
      drawRoundRect(ctx, x + 72, ledgeY, 168, 9, 3, '#4B301E', THEME.INK_LINE, 1.5);
      // 白粉笔 & 黄粉笔
      drawRoundRect(ctx, x + 88, ledgeY + 2, 34, 4, 2, '#F1F5F9');
      drawRoundRect(ctx, x + 128, ledgeY + 2, 26, 4, 2, '#FDE047');
      // 黑板擦
      drawRoundRect(ctx, x + 180, ledgeY - 2, 44, 8, 2, '#78350F', THEME.INK_LINE, 1.2);
      ctx.fillStyle = '#334155';
      ctx.fillRect(x + 182, ledgeY + 4, 40, 2);
    } else if (theme === 'corkboard') {
      const grad = ctx.createLinearGradient(ix, iy, ix + iw, iy + ih);
      grad.addColorStop(0, '#9B6F47');
      grad.addColorStop(0.5, '#8B603A');
      grad.addColorStop(1, '#79512E');
      drawRoundRect(ctx, ix, iy, iw, ih, 5, grad, '#4D3119', 2);

      // 软木颗粒感点阵
      ctx.save();
      for (let gx = ix + 18; gx < ix + iw - 12; gx += 26) {
        for (let gy = iy + 18; gy < iy + ih - 12; gy += 24) {
          const hash = ((gx * 37 + gy * 17) % 11) - 5;
          ctx.fillStyle = hash > 0 ? 'rgba(65, 38, 16, 0.16)' : 'rgba(245, 220, 185, 0.11)';
          ctx.fillRect(gx + hash, gy - hash * 0.5, 2.5, 2.5);
        }
      }
      ctx.globalAlpha = 0.12;
      drawClubCrest(ctx, ix + iw * 0.50, iy + ih * 0.49, 104, club);
      ctx.restore();
    } else {
      // 暖纸剪报墙
      drawRoundRect(ctx, ix, iy, iw, ih, 5, THEME.PAPER_CREAM, '#786855', 2);
      const grain = getPaperGrainPattern(ctx);
      if (grain) {
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = grain;
        ctx.fillRect(ix + 2, iy + 2, iw - 4, ih - 4);
        ctx.restore();
      }
      ctx.save();
      ctx.strokeStyle = 'rgba(17, 20, 18, 0.065)';
      ctx.lineWidth = 1;
      for (let gx = ix + 36; gx < ix + iw - 16; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, iy + 8);
        ctx.lineTo(gx, iy + ih - 8);
        ctx.stroke();
      }
      for (let gy = iy + 36; gy < iy + ih - 16; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(ix + 8, gy);
        ctx.lineTo(ix + iw - 8, gy);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.08;
      drawClubCrest(ctx, ix + iw * 0.50, iy + ih * 0.49, 108, club);
      ctx.restore();
    }

    // 空黑板欢迎提示（新扩建的黑板或清空时显示）
    const activeBoard = league.getHonorBoard();
    if (activeBoard.items.length === 0) {
      const boardsInfo = league.getHonorBoardsInfo();
      const activePage = boardsInfo.boards[boardsInfo.activeIndex];
      const titleColor = theme === 'newsprint' ? '#4A3B28' : '#EFE6D2';
      const subColor = theme === 'newsprint' ? '#6B5A45' : '#C9DDD0';
      ctx.save();
      ctx.globalAlpha = 0.85;
      drawText(ctx, `${activePage?.name ?? '新荣誉黑板'} · 虚位以待`, ix + iw / 2, iy + ih * 0.46, {
        size: 20,
        bold: true,
        color: titleColor,
        align: 'center',
      });
      drawText(ctx, '点击底部「展开藏品图鉴夹板」贴入奖杯 / 传承 / 剪报，或在旧黑板选中物件点「移板」', ix + iw / 2, iy + ih * 0.46 + 32, {
        size: 13,
        color: subColor,
        align: 'center',
      });
      ctx.restore();
    }

    // 四角黄铜角码铆钉
    const corners: Array<[number, number]> = [
      [x + 6, y + 6],
      [x + w - 6, y + 6],
      [x + 6, y + h - 6],
      [x + w - 6, y + h - 6],
    ];
    ctx.fillStyle = THEME.BRASS;
    for (const [rx, ry] of corners) {
      ctx.beginPath();
      ctx.arc(rx, ry, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** 黑板顶部轻量化悬浮控制栏（左侧一键摆墙 + 中间多黑板切换/扩建 + 右侧底板材质） */
  private renderBoardTopControls(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    bx: number,
    by: number,
    bw: number,
    theme: HonorBoardTheme,
    actions: TrophyRoomActions
  ): void {
    const cy = by + 18;
    const right = bx + bw - 18;
    const board = league.getHonorBoard();
    const boardsInfo = league.getHonorBoardsInfo();

    // 左侧：一键摆墙 & 恢复旧物（仅1号板显示挂回旧物）
    drawButton(ctx, hits, bx + 20, cy, 96, 30, '一键摆墙', () => {
      this.applyAutoLayout(league, actions);
    }, { variant: 'gold', fontSize: 12, icon: 'sparkle' });

    const missingHeritage = HERITAGE_CATALOG.some(h => !board.items.some(it => it.kind === 'heritage' && it.id === h.id));
    if (boardsInfo.activeIndex === 0 && missingHeritage) {
      drawButton(ctx, hits, bx + 122, cy, 86, 30, '挂回旧物', () => {
        const defaults: HonorBoardItem[] = [
          { kind: 'heritage', id: 'merina_debut_2006', x: 0.21, y: 0.48, scale: 1.06, rotDeg: -4, pinStyle: 'tape' },
          { kind: 'heritage', id: 'old_glory_1998', x: 0.50, y: 0.43, scale: 1.0, rotDeg: 2, pinStyle: 'pin' },
          { kind: 'heritage', id: 'old_cup_2006', x: 0.78, y: 0.48, scale: 1.0, rotDeg: -2, pinStyle: 'pin' },
        ];
        for (const d of defaults) {
          if (!board.items.some(it => it.kind === 'heritage' && it.id === d.id)) {
            league.upsertHonorBoardItem(d);
          }
        }
        SoundEngine.playRewardChime();
        actions.onSave?.();
        actions.onToast?.('已将球队旧藏重新钉回荣誉黑板！', THEME.GOLD_LIGHT);
      }, { variant: 'ghost', fontSize: 12 });
    }

    // 中间：多黑板切换页签 + 花费资金扩建黑板按钮
    const tabW = 64;
    const tabGap = 6;
    const expandW = boardsInfo.nextExpandCost !== null ? 132 : 76;
    const totalCenterW = boardsInfo.boards.length * (tabW + tabGap) + expandW;
    const centerAreaLeft = bx + 216;
    const centerAreaRight = right - (64 * 3 + 12) - 10;
    let cx = Math.max(centerAreaLeft, Math.round((centerAreaLeft + centerAreaRight - totalCenterW) / 2));

    boardsInfo.boards.forEach((pg, idx) => {
      const isActive = idx === boardsInfo.activeIndex;
      drawButton(ctx, hits, cx, cy, tabW, 30, pg.name, () => {
        if (idx === boardsInfo.activeIndex) return;
        league.switchHonorBoard(idx);
        this.selectedKey = null;
        SoundEngine.playClick();
        actions.onSave?.();
      }, { variant: isActive ? 'gold' : 'ghost', fontSize: 12 });
      cx += tabW + tabGap;
    });

    if (boardsInfo.nextExpandCost !== null) {
      const cost = boardsInfo.nextExpandCost;
      const canAfford = league.getClubFunds() >= cost;
      drawButton(ctx, hits, cx, cy, expandW, 30, `+ 扩建 ¥${cost}万`, () => {
        this.selectedKey = null;
        this.drawerOpen = false;
        this.expandModalOpen = true;
        SoundEngine.playClick();
      }, { variant: canAfford ? 'primary' : 'ghost', fontSize: 12 });
    } else {
      drawBadge(ctx, cx, cy + 4, expandW, 22, `已满 ${boardsInfo.maxBoards}/${boardsInfo.maxBoards}`, '#13241C', THEME.GOLD_LIGHT);
    }

    // 右侧：3 种底板材质切换
    const themes: Array<{ key: HonorBoardTheme; label: string; w: number }> = [
      { key: 'chalkboard', label: '绿黑板', w: 64 },
      { key: 'corkboard', label: '软木墙', w: 64 },
      { key: 'newsprint', label: '剪报墙', w: 64 },
    ];
    let tx = right - (64 * 3 + 12);
    for (const t of themes) {
      drawButton(ctx, hits, tx, cy, t.w, 30, t.label, () => {
        league.setHonorBoardTheme(t.key);
        SoundEngine.playClick();
        actions.onSave?.();
      }, { variant: theme === t.key ? 'lime' : 'ghost', fontSize: 12 });
      tx += t.w + 6;
    }
  }

  /** 在黑板上绘制单个自由摆放的物件（旧物海报/剪报/锦旗、透明奖杯、圣物/绝技/卡包贴纸、成就相片） */
  private renderBoardItem(
    ctx: CanvasRenderingContext2D,
    league: LeagueManager,
    item: HonorBoardItem,
    bx: number,
    by: number,
    bw: number,
    bh: number
  ): void {
    const resolved = resolveShowcaseItem(league, { kind: item.kind, id: item.id, instanceId: item.instanceId });
    if (!resolved) return;

    const base = this.getItemBaseSize(item);
    const w = Math.round(base.w * item.scale);
    const h = Math.round(base.h * item.scale);
    const cx = Math.round(bx + item.x * bw);
    const cy = Math.round(by + item.y * bh);
    const key = boardItemKey(item.kind, item.id, item.instanceId);
    const isSelected = this.selectedKey === key;
    const isDragging =
      this.draggingItem !== null &&
      boardItemKey(this.draggingItem.kind, this.draggingItem.id, this.draggingItem.instanceId) === key &&
      this.dragMoved;

    this.lastRenderedBoxes.push({ item, cx, cy, w, h });

    ctx.save();
    ctx.translate(cx, cy + (isDragging ? -6 : 0));
    ctx.rotate((item.rotDeg * Math.PI) / 180);

    const shadowOff = isDragging ? 9 : 4;

    if (item.kind === 'heritage') {
      this.drawHeritageKeepsake(ctx, item.id as HeritageKeepsakeEntry['id'], w, h, shadowOff);
    } else if (item.kind === 'clipping') {
      const clip = league.getNewspaperClippings().find(c => c.id === item.id);
      if (clip) this.drawNewspaperClippingCard(ctx, clip, w, h, shadowOff);
    } else if (item.kind === 'trophy') {
      // 透明抠图奖杯：直接贴黑板，下方配双行镌刻黄铜铭牌（奖杯名 + 游戏内赛季·现实日期）
      const img = AssetLoader.get(resolved.artId);
      const artSize = Math.round(w * 0.90);
      const artY = -h / 2 + 2;
      if (img && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.ellipse(3, artY + artSize - 8, artSize * 0.34, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.drawImage(img, -artSize / 2, artY, artSize, artSize);
      } else {
        drawIcon(ctx, 'trophy', 0, -12, 44, resolved.accent);
      }
      const plateW = Math.min(w + 14, 138);
      const plateH = resolved.dateTag ? 31 : 22;
      const plateY = h / 2 - plateH;
      drawRoundRect(ctx, -plateW / 2 + 2, plateY + 2, plateW, plateH, 3, 'rgba(0,0,0,0.45)');
      drawRoundRect(ctx, -plateW / 2, plateY, plateW, plateH, 3, THEME.BRASS, THEME.INK_LINE, 1.6);
      drawText(ctx, fitText(ctx, resolved.shortTitle, plateW - 10, 11, true, true), 0, plateY + (resolved.dateTag ? 10 : 11), {
        size: 11,
        bold: true,
        color: THEME.PAPER_INK,
        align: 'center',
        rawSize: true,
      });
      if (resolved.dateTag) {
        drawText(ctx, fitText(ctx, resolved.dateTag, plateW - 10, 9.5, true, true), 0, plateY + 23, {
          size: 9.5,
          bold: true,
          color: '#3D2709',
          align: 'center',
          mono: true,
          rawSize: true,
        });
      }
    } else if (item.kind === 'ach') {
      // 成就徽章：复古拍立得白边相片
      drawRoundRect(ctx, -w / 2 + shadowOff, -h / 2 + shadowOff, w, h, 4, 'rgba(0, 0, 0, 0.36)');
      drawRoundRect(ctx, -w / 2, -h / 2, w, h, 4, '#FAF6EC', THEME.INK_LINE, 2);
      const photoSize = w - 14;
      const img = AssetLoader.get(resolved.artId);
      if (img && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(-photoSize / 2, -h / 2 + 7, photoSize, photoSize, 3);
        ctx.clip();
        ctx.drawImage(img, -photoSize / 2, -h / 2 + 7, photoSize, photoSize);
        ctx.restore();
      }
      drawText(ctx, fitText(ctx, resolved.shortTitle, w - 12, 11, true, true), 0, h / 2 - 12, {
        size: 11,
        bold: true,
        color: THEME.PAPER_INK,
        align: 'center',
        rawSize: true,
      });
    } else {
      // 圣物 / 绝技 / 卡包模切贴纸
      const img = AssetLoader.get(resolved.artId);
      const artSize = Math.round(w * 0.90);
      if (img && typeof ctx.drawImage === 'function') {
        ctx.drawImage(img, -artSize / 2, -h / 2 + 4, artSize, artSize);
      } else {
        drawIcon(ctx, 'sparkle', 0, -8, 36, resolved.accent);
      }
      const tagW = Math.min(w + 6, 118);
      const tagY = h / 2 - 20;
      drawRoundRect(ctx, -tagW / 2, tagY, tagW, 19, 4, 'rgba(13, 24, 19, 0.88)', resolved.accent, 1.3);
      drawText(ctx, fitText(ctx, resolved.shortTitle, tagW - 8, 11, true, true), 0, tagY + 9.5, {
        size: 11,
        bold: true,
        color: THEME.TX1,
        align: 'center',
        rawSize: true,
      });
    }

    // 图钉 / 纸胶带固定件
    this.drawPinOrTape(ctx, item.pinStyle, w, h);

    // 选中态粉笔虚线框 + 四角把手
    if (isSelected) {
      ctx.strokeStyle = THEME.GOLD_LIGHT;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12);
      ctx.setLineDash([]);
      const pts: Array<[number, number]> = [
        [-w / 2 - 6, -h / 2 - 6],
        [w / 2 + 6, -h / 2 - 6],
        [-w / 2 - 6, h / 2 + 6],
        [w / 2 + 6, h / 2 + 6],
      ];
      ctx.fillStyle = THEME.GOLD_LIGHT;
      for (const [px, py] of pts) {
        ctx.fillRect(px - 3, py - 3, 6, 6);
      }
    }

    ctx.restore();
  }

  /** 绘制三件「落魄俱乐部」默认预钉旧物：梅利纳 2006 出道复古海报 / 1998 丙级亚军发黄剪报 / 2006 地区杯褪色锦旗 */
  private drawHeritageKeepsake(
    ctx: CanvasRenderingContext2D,
    id: HeritageKeepsakeEntry['id'],
    w: number,
    h: number,
    shadowOff: number
  ): void {
    const x0 = -w / 2;
    const y0 = -h / 2;

    if (id === 'merina_debut_2006') {
      // 梅利纳 2006 出道复古印刷海报（优先使用独立海报插画 poster_merina_debut，缺失时自动回退至统一立绘复古合成版）
      drawRoundRect(ctx, x0 + shadowOff, y0 + shadowOff, w, h, 3, 'rgba(0, 0, 0, 0.42)');
      drawRoundRect(ctx, x0, y0, w, h, 3, '#EFE4CB', '#2B2218', 2.2);

      const fullPoster = AssetLoader.get('poster_merina_debut');
      if (fullPoster && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x0 + 3, y0 + 3, w - 6, h - 6, 2);
        ctx.clip();
        ctx.drawImage(fullPoster, x0 + 3, y0 + 3, w - 6, h - 6);
        ctx.restore();
      } else {
        // 顶部朱红刊头
        ctx.fillStyle = '#B8332A';
        ctx.fillRect(x0 + 6, y0 + 7, w - 12, 24);
        drawText(ctx, 'DEBUT · 2006', 0, y0 + 19, {
          size: 12,
          bold: true,
          color: '#FAF3E1',
          align: 'center',
          mono: true,
        });

        const px = x0 + 10;
        const py = y0 + 36;
        const pw = w - 20;
        const ph = h - 84;
        drawRoundRect(ctx, px, py, pw, ph, 3, '#1C2822', '#2B2218', 1.8);
        const portrait = AssetLoader.get('portrait_linfeng');
        if (portrait && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(px + 2, py + 2, pw - 4, ph - 4, 2);
          ctx.clip();
          ctx.drawImage(portrait, px + 2, py + 2, pw - 4, ph - 4);
          ctx.fillStyle = 'rgba(218, 175, 96, 0.18)';
          ctx.fillRect(px + 2, py + 2, pw - 4, ph - 4);
          ctx.restore();
        }
        ctx.fillStyle = '#D8A842';
        ctx.beginPath();
        ctx.arc(px + pw - 16, py + 16, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1B1610';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        drawText(ctx, '#10', px + pw - 16, py + 16, {
          size: 10.5,
          bold: true,
          color: '#1B1610',
          align: 'center',
          mono: true,
        });
        drawText(ctx, '梅利纳 · 18岁首秀', 0, y0 + h - 32, {
          size: 12.5,
          bold: true,
          color: '#1F1A14',
          align: 'center',
        });
        drawText(ctx, 'HOMEGROWN WONDERKID', 0, y0 + h - 15, {
          size: 9.5,
          bold: true,
          color: '#8B3A2B',
          align: 'center',
          mono: true,
        });
      }

      // 十字折痕（老海报折叠痕迹）
      ctx.strokeStyle = 'rgba(70, 52, 32, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0 + 4, 0);
      ctx.lineTo(x0 + w - 4, 0);
      ctx.moveTo(0, y0 + 4);
      ctx.lineTo(0, y0 + h - 4);
      ctx.stroke();
      return;
    }

    if (id === 'old_glory_1998') {
      // 1998 丙级联赛亚军发黄剪报
      drawRoundRect(ctx, x0 + shadowOff, y0 + shadowOff, w, h, 3, 'rgba(0, 0, 0, 0.38)');
      drawRoundRect(ctx, x0, y0, w, h, 3, '#E8DBBD', '#4A3B28', 2);

      // 报头分隔线
      drawText(ctx, '城市体育报 · 1998.05.24', 0, y0 + 14, {
        size: 10,
        bold: true,
        color: '#5C4A33',
        align: 'center',
        mono: true,
      });
      ctx.strokeStyle = '#3B2E1E';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x0 + 10, y0 + 23);
      ctx.lineTo(x0 + w - 10, y0 + 23);
      ctx.stroke();

      drawText(ctx, '差一步冲乙！丙级联赛亚军', 0, y0 + 36, {
        size: 12,
        bold: true,
        color: '#1F1912',
        align: 'center',
      });

      // 老球场历史剪报配图
      const imgX = x0 + 10;
      const imgY = y0 + 47;
      const imgW = w - 20;
      const imgH = h - 82;
      drawRoundRect(ctx, imgX, imgY, imgW, imgH, 2, '#2B251D', '#4A3B28', 1.4);
      const stadiumImg = AssetLoader.get('prologue_04_hometown_club');
      if (stadiumImg && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.beginPath();
        ctx.rect(imgX + 1, imgY + 1, imgW - 2, imgH - 2);
        ctx.clip();
        ctx.drawImage(stadiumImg, imgX + 1, imgY + 1, imgW - 2, imgH - 2);
        ctx.fillStyle = 'rgba(198, 168, 112, 0.34)';
        ctx.fillRect(imgX + 1, imgY + 1, imgW - 2, imgH - 2);
        ctx.restore();
      }

      // 咖啡杯茶渍环
      ctx.save();
      ctx.strokeStyle = 'rgba(138, 92, 42, 0.22)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(x0 + w - 24, y0 + h - 22, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      drawText(ctx, '“老球场最后一次座无虚席”', 0, y0 + h - 18, {
        size: 10.5,
        italic: true,
        color: '#5C4A33',
        align: 'center',
      });

      drawStamp(ctx, '旧日荣光', x0 + w - 38, y0 + 60, '#A8382B', -12, 0.62);
      return;
    }

    // 2006 地区杯冠军 · 褪色三角锦旗 + 旧球票根
    ctx.save();
    // 顶部横木杆
    drawRoundRect(ctx, x0 + 10, y0 + 6, w - 20, 7, 3, '#5C3A21', '#1B140E', 1.5);
    // 锦旗阴影
    ctx.beginPath();
    ctx.moveTo(x0 + 16 + shadowOff, y0 + 13 + shadowOff);
    ctx.lineTo(x0 + w - 16 + shadowOff, y0 + 13 + shadowOff);
    ctx.lineTo(shadowOff, y0 + h - 24 + shadowOff);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.fill();

    // 褪色深红/金边锦旗主体
    ctx.beginPath();
    ctx.moveTo(x0 + 16, y0 + 13);
    ctx.lineTo(x0 + w - 16, y0 + 13);
    ctx.lineTo(0, y0 + h - 24);
    ctx.closePath();
    ctx.fillStyle = '#7C2D28';
    ctx.fill();
    ctx.strokeStyle = '#C8A355';
    ctx.lineWidth = 3;
    ctx.stroke();

    // 旗面老旧年份文字
    drawText(ctx, '2006', 0, y0 + 34, { size: 15, bold: true, color: '#F3E5C2', align: 'center', mono: true });
    drawText(ctx, '地区杯冠军', 0, y0 + 54, { size: 12, bold: true, color: '#E8C670', align: 'center' });
    drawText(ctx, '最后一座锦标', 0, y0 + 73, { size: 10, color: '#D8C3A0', align: 'center' });

    // 旗尾金流苏
    ctx.fillStyle = '#C8A355';
    ctx.beginPath();
    ctx.arc(0, y0 + h - 21, 5, 0, Math.PI * 2);
    ctx.fill();

    // 右下角叠放的旧主场票根
    ctx.save();
    ctx.translate(16, h / 2 - 22);
    ctx.rotate(-7 * (Math.PI / 180));
    drawRoundRect(ctx, -44, -14, 88, 28, 3, '#EFE3C6', '#3A2E20', 1.5);
    drawText(ctx, '主场B区 · ¥5', 0, -3, { size: 9.5, bold: true, color: '#8B2E24', align: 'center', mono: true });
    drawText(ctx, '89\' 梅利纳绝杀', 0, 8, { size: 9, color: '#3A2E20', align: 'center' });
    ctx.restore();
    ctx.restore();
  }

  /** 渲染三层通用黑白新闻配图（背景 + 中景 + 前景） */
  private drawThreeLayerNewsPhoto(
    ctx: CanvasRenderingContext2D,
    category: string | undefined,
    seed: number,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    ctx.fillStyle = '#DED3BC';
    ctx.fillRect(x, y, w, h);
    const layers = getNewsPhotoLayers(category, seed);
    const bgImg = AssetLoader.get(layers.bg);
    const midImg = AssetLoader.get(layers.mid);
    const fgImg = AssetLoader.get(layers.fg);
    if (bgImg && typeof ctx.drawImage === 'function') {
      const srcW = bgImg.naturalWidth || bgImg.width || 640;
      const srcH = bgImg.naturalHeight || bgImg.height || 320;
      const scale = Math.max(w / srcW, h / srcH);
      const dw = srcW * scale;
      const dh = srcH * scale;
      const dx = x + (w - dw) / 2;
      const dy = y + (h - dh) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.drawImage(bgImg, dx, dy, dw, dh);
      if (midImg) ctx.drawImage(midImg, dx, dy, dw, dh);
      if (fgImg) ctx.drawImage(fgImg, dx, dy, dw, dh);
      ctx.fillStyle = 'rgba(235, 226, 206, 0.08)';
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    }
    ctx.strokeStyle = '#3B2E1E';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  /** 在荣誉黑板上绘制玩家裁剪下来的《绿茵快报》锯齿边剪报卡 */
  private drawNewspaperClippingCard(
    ctx: CanvasRenderingContext2D,
    clip: NewspaperClipping,
    w: number,
    h: number,
    shadowOff: number
  ): void {
    const x0 = -w / 2;
    const y0 = -h / 2;
    const traceSerrated = (ox: number, oy: number) => {
      const teeth = 14;
      const step = w / teeth;
      const amp = 2.6;
      ctx.beginPath();
      ctx.moveTo(x0 + ox, y0 + oy + amp);
      for (let i = 0; i < teeth; i++) {
        ctx.lineTo(x0 + ox + (i + 0.5) * step, y0 + oy);
        ctx.lineTo(x0 + ox + (i + 1) * step, y0 + oy + amp);
      }
      ctx.lineTo(x0 + ox + w, y0 + oy + h - amp);
      for (let i = teeth - 1; i >= 0; i--) {
        ctx.lineTo(x0 + ox + (i + 0.5) * step, y0 + oy + h);
        ctx.lineTo(x0 + ox + i * step, y0 + oy + h - amp);
      }
      ctx.closePath();
    };

    // 桌面硬影 + 暖灰泛黄新闻纸底
    traceSerrated(shadowOff, shadowOff);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.fill();

    traceSerrated(0, 0);
    ctx.fillStyle = '#EFE6D2';
    ctx.fill();
    ctx.strokeStyle = '#3B2E1E';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 迷你报头
    drawText(ctx, `绿茵快报 · S${clip.season} 第${clip.round}轮`, 0, y0 + 14, {
      size: 9.5,
      bold: true,
      color: '#5C4A33',
      align: 'center',
      mono: true,
      rawSize: true,
    });
    ctx.strokeStyle = '#1A1917';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0 + 10, y0 + 22);
    ctx.lineTo(x0 + w - 10, y0 + 22);
    ctx.stroke();

    drawText(ctx, fitText(ctx, clip.headline, w - 18, 11.5, true, true), 0, y0 + 35, {
      size: 11.5,
      bold: true,
      color: '#1A1917',
      align: 'center',
      rawSize: true,
    });

    if (clip.section === 'golden_boy' && clip.leaderboardLines && clip.leaderboardLines.length > 0) {
      const bx = x0 + 10;
      const by = y0 + 46;
      const bw = w - 20;
      const bh = h - 64;
      drawRoundRect(ctx, bx, by, bw, bh, 2, 'rgba(216, 168, 66, 0.14)', '#1A1917', 1.2);
      ctx.fillStyle = '#1A1917';
      ctx.fillRect(bx, by, bw, 18);
      drawText(ctx, 'U21 金童榜 · 剪报快照', 0, by + 9, {
        size: 9.5,
        bold: true,
        color: '#F1E9D6',
        align: 'center',
        rawSize: true,
      });
      clip.leaderboardLines.slice(0, 3).forEach((ln, idx) => {
        drawText(ctx, fitText(ctx, ln, bw - 10, 9.5, false, true), bx + 5, by + 30 + idx * 20, {
          size: 9.5,
          bold: idx === 0,
          color: '#1F1912',
          rawSize: true,
        });
      });
    } else {
      const imgX = x0 + 10;
      const imgY = y0 + 46;
      const imgW = w - 20;
      const imgH = Math.max(44, h - 76);
      this.drawThreeLayerNewsPhoto(ctx, clip.category, clip.photoSeed, imgX, imgY, imgW, imgH);
      drawText(ctx, fitText(ctx, clip.summary, w - 20, 9.5, false, true), 0, y0 + h - 16, {
        size: 9.5,
        color: '#5C4A33',
        align: 'center',
        rawSize: true,
      });
    }

    drawStamp(ctx, clip.tag.slice(0, 4) || '剪报', x0 + w - 34, y0 + 54, '#A8382B', -11, 0.56);
  }

  /** 绘制图钉或半透明纸胶带 */
  private drawPinOrTape(ctx: CanvasRenderingContext2D, style: HonorBoardPinStyle, w: number, h: number): void {
    if (style === 'none') return;
    if (style === 'pin') {
      const py = -h / 2 + 4;
      // 针影
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.arc(3, py + 4, 6.5, 0, Math.PI * 2);
      ctx.fill();
      // 红铜图钉头
      ctx.fillStyle = '#C8372D';
      ctx.beginPath();
      ctx.arc(0, py, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1B140E';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 240, 210, 0.65)';
      ctx.beginPath();
      ctx.arc(-2, py - 2, 2.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 斜贴的半透明暖色纸胶带
      ctx.save();
      ctx.translate(0, -h / 2 + 2);
      ctx.rotate(-4 * (Math.PI / 180));
      ctx.fillStyle = 'rgba(235, 222, 186, 0.72)';
      ctx.fillRect(-26, -7, 52, 14);
      ctx.strokeStyle = 'rgba(120, 102, 74, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-26, -7, 52, 14);
      ctx.restore();
    }
  }

  /** 选中黑板物件后弹出的紧凑悬浮编辑栏 */
  private renderSelectedItemToolbar(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    box: RenderedBoardItemBox,
    bx: number,
    by: number,
    bw: number,
    bh: number,
    actions: TrophyRoomActions
  ): void {
    const it = box.item;
    const boardsInfo = league.getHonorBoardsInfo();
    const hasMultiBoards = boardsInfo.boards.length > 1;
    const barW = hasMultiBoards ? 420 : 368;
    const barH = 34;
    const tx = Math.max(bx + 16, Math.min(bx + bw - barW - 16, Math.round(box.cx - barW / 2)));
    const preferAbove = box.cy - box.h / 2 - barH - 14;
    const ty = preferAbove >= by + 54 ? preferAbove : Math.min(by + bh - barH - 14, Math.round(box.cy + box.h / 2 + 12));

    drawRoundRect(ctx, tx + 3, ty + 3, barW, barH, 8, THEME.HARD_SHADOW);
    drawRoundRect(ctx, tx, ty, barW, barH, 8, '#16120D', THEME.BRASS, 2);

    const scaleLabel = it.scale < 0.92 ? '小' : it.scale > 1.12 ? '大' : '中';
    const pinLabel = it.pinStyle === 'pin' ? '图钉' : it.pinStyle === 'tape' ? '胶带' : '无钉';

    const btns: Array<{ label: string; w: number; variant?: 'gold' | 'ghost' | 'danger'; onClick: () => void }> = [
      {
        label: '↺',
        w: 36,
        onClick: () => {
          it.rotDeg = Math.max(-24, it.rotDeg - 6);
          SoundEngine.playClick();
          actions.onSave?.();
        },
      },
      {
        label: '↻',
        w: 36,
        onClick: () => {
          it.rotDeg = Math.min(24, it.rotDeg + 6);
          SoundEngine.playClick();
          actions.onSave?.();
        },
      },
      {
        label: `尺:${scaleLabel}`,
        w: 56,
        onClick: () => {
          it.scale = it.scale < 0.92 ? 1.0 : it.scale < 1.12 ? 1.2 : 0.84;
          SoundEngine.playClick();
          actions.onSave?.();
        },
      },
      {
        label: pinLabel,
        w: 50,
        onClick: () => {
          it.pinStyle = it.pinStyle === 'pin' ? 'tape' : it.pinStyle === 'tape' ? 'none' : 'pin';
          SoundEngine.playClick();
          actions.onSave?.();
        },
      },
      {
        label: '置顶',
        w: 48,
        onClick: () => {
          league.bringHonorBoardItemToFront(it.kind, it.id, it.instanceId);
          SoundEngine.playClick();
          actions.onSave?.();
        },
      },
      ...(hasMultiBoards
        ? [
            {
              label: '移板',
              w: 48,
              onClick: () => {
                const nextIdx = (boardsInfo.activeIndex + 1) % boardsInfo.boards.length;
                const res = league.moveHonorBoardItemToBoard(it.kind, it.id, nextIdx, it.instanceId);
                if (res.ok) {
                  this.selectedKey = null;
                  SoundEngine.playRewardChime();
                  actions.onSave?.();
                  actions.onToast?.(`已移至【${res.targetBoardName}】`, THEME.GOLD_LIGHT);
                } else {
                  SoundEngine.playWarning();
                  actions.onToast?.(res.reason ?? '移板失败', THEME.VERMILION);
                }
              },
            },
          ]
        : []),
      {
        label: '档案',
        w: 52,
        variant: 'gold',
        onClick: () => {
          SoundEngine.playClick();
          this.detailItem = { kind: it.kind, id: it.id, instanceId: it.instanceId };
        },
      },
      {
        label: '收起',
        w: 52,
        variant: 'danger',
        onClick: () => {
          league.removeHonorBoardItem(it.kind, it.id, it.instanceId);
          this.selectedKey = null;
          SoundEngine.playClick();
          actions.onSave?.();
          actions.onToast?.('已收回藏品夹板，随时可重新贴上', THEME.TX2);
        },
      },
    ];

    let curX = tx + 6;
    for (const b of btns) {
      drawButton(ctx, hits, curX, ty + 4, b.w, 26, b.label, b.onClick, {
        variant: b.variant ?? 'ghost',
        fontSize: 11.5,
      });
      curX += b.w + 4;
    }
  }

  /** 底部可展开/收起的「藏品图鉴夹板」抽屉 */
  private renderCollectionBinderDrawer(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    x: number,
    w: number,
    stats: {
      unlockedTrophies: number;
      collectedRelics: number;
      unlockedAchCount: number;
      completedChronCount: number;
      totalChronicles: number;
    },
    actions: TrophyRoomActions
  ): void {
    const collapsedH = 48;
    const expandedH = 426;
    const curH = Math.round(collapsedH + (expandedH - collapsedH) * this.drawerAnim);
    const dy = THEME.H - curH - 6;

    // 抽屉展开时给上方黑板加一点暗幕衬托层次，但保留上方可点击收起
    if (this.drawerAnim > 0.05) {
      ctx.fillStyle = `rgba(8, 16, 13, ${(0.42 * this.drawerAnim).toFixed(3)})`;
      ctx.fillRect(x, 72, w, dy - 72);
    }

    // 夹板金属拉手与牛皮纸夹主体
    drawRoundRect(ctx, x + 4, dy + 3, w, curH, 10, THEME.HARD_SHADOW);
    drawRoundRect(ctx, x, dy, w, curH, 10, '#1D1610', THEME.INK_LINE, 2.5);
    ctx.fillStyle = THEME.BRASS;
    ctx.fillRect(x + 2, dy + 2, w - 4, 4);

    // 顶部夹板条（始终可点击展开/收起）
    const headerH = 44;
    // 居中金属文件夹扣
    drawRoundRect(ctx, x + w / 2 - 36, dy - 6, 72, 10, 4, THEME.BRASS, THEME.INK_LINE, 1.5);

    const toggleLabel = this.drawerOpen ? '▼ 收起藏品夹板' : '▲ 展开藏品图鉴夹板';
    drawButton(ctx, hits, x + 14, dy + 9, 168, 30, toggleLabel, () => {
      this.drawerOpen = !this.drawerOpen;
      if (this.drawerOpen) this.selectedKey = null;
      SoundEngine.playClick();
    }, { variant: this.drawerOpen ? 'ghost' : 'gold', fontSize: 12.5 });

    const clippingCount = league.getNewspaperClippings().length;

    if (!this.drawerOpen && this.drawerAnim < 0.2) {
      // 收起态：简洁状态总览 + 直达「生涯成就」「编年史」快捷入口
      const summary = `冠军奖杯 ${stats.unlockedTrophies}/${TROPHY_CATALOG.length}  ·  传承 ${stats.collectedRelics}/12  ·  绝技 16  ·  剪报 ${clippingCount}`;
      drawText(ctx, summary, x + 196, dy + 24, {
        size: 12.5,
        bold: true,
        color: '#D8CEBC',
      });
      drawButton(ctx, hits, x + w - 280, dy + 9, 132, 30, `生涯成就 (${stats.unlockedAchCount}/${ACHIEVEMENTS.length})`, () => {
        this.drawerTab = 'career';
        this.drawerOpen = true;
        this.selectedKey = null;
        SoundEngine.playClick();
      }, { variant: 'ghost', fontSize: 12, icon: 'star' });
      drawButton(ctx, hits, x + w - 140, dy + 9, 126, 30, `编年史 (${stats.completedChronCount}/${stats.totalChronicles})`, () => {
        this.drawerTab = 'chronicles';
        this.drawerOpen = true;
        this.selectedKey = null;
        SoundEngine.playClick();
      }, { variant: 'ghost', fontSize: 12, icon: 'book' });
      return;
    }

    // 展开态：拦截抽屉内点击避免穿透到黑板
    hits.add(x, dy + headerH, w, curH - headerH, () => {});

    if (this.drawerAnim < 0.45) return;

    // 夹板分类标签栏
    const tabs: Array<{ key: DrawerTab; label: string; w: number }> = [
      { key: 'trophy', label: `奖杯 ${stats.unlockedTrophies}/21`, w: 86 },
      { key: 'relic', label: `传承 ${stats.collectedRelics}/12`, w: 84 },
      { key: 'skill', label: '绝技 16', w: 68 },
      { key: 'reward', label: '卡包 20', w: 68 },
      { key: 'heritage', label: '旧物 3', w: 64 },
      { key: 'clipping', label: `剪报 ${clippingCount}`, w: 72 },
      { key: 'career', label: `成就 ${stats.unlockedAchCount}/${ACHIEVEMENTS.length}`, w: 92 },
      { key: 'chronicles', label: `编年史 ${stats.completedChronCount}/${stats.totalChronicles}`, w: 86 },
    ];
    let tx = x + 188;
    for (const tab of tabs) {
      drawButton(ctx, hits, tx, dy + 9, tab.w, 30, tab.label, () => {
        this.drawerTab = tab.key;
        this.page = 0;
        SoundEngine.playClick();
      }, { variant: this.drawerTab === tab.key ? 'lime' : 'ghost', fontSize: 11.5 });
      tx += tab.w + 5;
    }

    const bodyX = x + 14;
    const bodyY = dy + 48;
    const bodyW = w - 28;
    const bodyH = curH - 58;

    if (this.drawerTab === 'career') {
      this.renderDrawerCareerTab(ctx, hits, league, bodyX, bodyY, bodyW, bodyH, actions);
      return;
    }
    if (this.drawerTab === 'chronicles') {
      this.renderDrawerChroniclesTab(ctx, hits, league, bodyX, bodyY, bodyW, bodyH);
      return;
    }

    // 视觉藏品网格（5×2 每页 10 项，一键「贴上黑板」/「已在黑板」）
    const items = this.getDrawerCollectibles(league, this.drawerTab);
    const perPage = 10;
    const totalPages = Math.max(1, Math.ceil(items.length / perPage));
    this.page = Math.max(0, Math.min(totalPages - 1, this.page));
    const slice = items.slice(this.page * perPage, this.page * perPage + perPage);

    // 翻页控件放右上角
    if (totalPages > 1) {
      drawButton(ctx, hits, x + w - 134, dy + 9, 36, 30, '◀', () => {
        this.page = Math.max(0, this.page - 1);
      }, { variant: 'ghost', disabled: this.page <= 0, fontSize: 12 });
      drawText(ctx, `${this.page + 1}/${totalPages}`, x + w - 74, dy + 24, {
        size: 12.5,
        bold: true,
        color: THEME.TX1,
        align: 'center',
        mono: true,
      });
      drawButton(ctx, hits, x + w - 50, dy + 9, 36, 30, '▶', () => {
        this.page = Math.min(totalPages - 1, this.page + 1);
      }, { variant: 'ghost', disabled: this.page >= totalPages - 1, fontSize: 12 });
    }

    if (items.length === 0 && this.drawerTab === 'clipping') {
      drawRoundRect(ctx, bodyX, bodyY, bodyW, bodyH, 8, '#141D19', THEME.BORDER, 1.5);
      drawText(ctx, '尚未收藏《绿茵快报》剪报', bodyX + bodyW / 2, bodyY + bodyH / 2 - 16, {
        size: 16,
        bold: true,
        color: THEME.GOLD_LIGHT,
        align: 'center',
      });
      drawText(
        ctx,
        '前往门户首页展开《绿茵快报》，点击右上角「✂ 剪报」即可一键裁剪头版、简讯或 U21 金童榜并贴入荣誉黑板！',
        bodyX + bodyW / 2,
        bodyY + bodyH / 2 + 16,
        { size: 13, color: THEME.TX2, align: 'center' }
      );
      return;
    }

    const board = league.getHonorBoard();
    const onBoardSet = new Set(board.items.map(it => `${it.kind}:${it.id}`));

    const cols = 5;
    const gapX = 12;
    const gapY = 12;
    const cellW = Math.floor((bodyW - gapX * (cols - 1)) / cols);
    const cellH = Math.floor((bodyH - gapY) / 2);

    slice.forEach((stItem, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = bodyX + col * (cellW + gapX);
      const cy = bodyY + row * (cellH + gapY);
      const key = `${stItem.kind}:${stItem.id}`;
      const isOnBoard = onBoardSet.has(key);
      const hov = hits.isHovered(cx, cy, cellW, cellH);

      drawPrintCard(ctx, cx, cy, cellW, cellH, {
        paper: stItem.unlocked,
        radius: 7,
        shadowOffset: 3,
        topBandColor: isOnBoard ? THEME.LIME : stItem.unlocked ? stItem.accent : undefined,
        topBandHeight: 5,
        strokeColor: hov ? THEME.GOLD_LIGHT : THEME.INK_LINE,
        lineWidth: hov ? 2.2 : 1.6,
      });

      const artSize = 72;
      const artX = cx + 10;
      const artY = cy + 16;
      if (stItem.kind === 'clipping') {
        const clip = league.getNewspaperClippings().find(c => c.id === stItem.id);
        if (clip) {
          this.drawThreeLayerNewsPhoto(ctx, clip.category, clip.photoSeed, artX, artY, artSize, artSize);
        }
      } else {
        const img = AssetLoader.get(stItem.artId) ?? (stItem.artId === 'poster_merina_debut' ? AssetLoader.get('portrait_linfeng') : null);
        if (img && typeof ctx.drawImage === 'function') {
          ctx.save();
          if (!stItem.unlocked) ctx.globalAlpha = 0.22;
          if (stItem.isDieCut) {
            ctx.drawImage(img, artX, artY, artSize, artSize);
          } else {
            ctx.beginPath();
            ctx.roundRect(artX, artY, artSize, artSize, 5);
            ctx.clip();
            ctx.drawImage(img, artX, artY, artSize, artSize);
          }
          ctx.restore();
        } else {
          drawIcon(ctx, 'trophy', artX + artSize / 2, artY + artSize / 2, 28, stItem.unlocked ? stItem.accent : THEME.TX3);
        }
      }
      if (!stItem.unlocked) {
        drawIcon(ctx, 'lock', artX + artSize / 2, artY + artSize / 2, 16, THEME.TX2);
      }

      const tx0 = artX + artSize + 8;
      const tw = cellW - artSize - 24;
      drawText(ctx, fitText(ctx, stItem.shortTitle, tw, 13, true, true), tx0, cy + 28, {
        size: 13,
        bold: true,
        color: stItem.unlocked ? THEME.PAPER_INK : THEME.TX2,
        rawSize: true,
      });
      drawWrappedText(ctx, stItem.unlocked ? stItem.description : stItem.subtitle, tx0, cy + 46, tw, 16, {
        size: 11,
        color: stItem.unlocked ? THEME.PAPER_MUTED : THEME.TX3,
        maxLines: 3,
      });

      // 点击卡片上半部分打开档案详情
      hits.add(cx, cy, cellW, cellH - 36, () => {
        SoundEngine.playClick();
        this.detailItem = { kind: stItem.kind, id: stItem.id };
      });

      // 底部操作按钮：奖杯支持多座独立实例同时上墙，其余物件单次贴上/收起
      const btnY = cy + cellH - 34;
      if (stItem.unlocked) {
        const trophyRec = stItem.kind === 'trophy' ? league.getHallOfFame().trophies?.[stItem.id] : undefined;
        const trophyInsts = trophyRec?.instances ?? [];
        const totalCopies = stItem.kind === 'trophy' ? Math.max(1, trophyInsts.length || trophyRec?.count || 1) : 1;
        const placedCopies = board.items.filter(it => it.kind === stItem.kind && it.id === stItem.id);
        const placedInstSet = new Set(placedCopies.map(it => it.instanceId ?? ''));
        const nextUnplacedInst = stItem.kind === 'trophy'
          ? trophyInsts.find(inst => !placedInstSet.has(inst.instanceId))
          : undefined;
        const canPlaceMore = stItem.kind === 'trophy' ? placedCopies.length < totalCopies : !isOnBoard;
        const btnLabel =
          stItem.kind === 'trophy' && totalCopies > 1
            ? canPlaceMore
              ? `贴上黑板 + (${placedCopies.length}/${totalCopies})`
              : `已全摆上 ✓ (${placedCopies.length}/${totalCopies})`
            : isOnBoard
              ? '已在黑板 ✓ (点此收起)'
              : '贴上黑板 +';

        drawButton(
          ctx,
          hits,
          cx + 10,
          btnY,
          cellW - 20,
          26,
          btnLabel,
          () => {
            if (!canPlaceMore) {
              const target = placedCopies[placedCopies.length - 1];
              league.removeHonorBoardItem(stItem.kind, stItem.id, target?.instanceId);
              const remKey = boardItemKey(stItem.kind, stItem.id, target?.instanceId);
              if (this.selectedKey === remKey) this.selectedKey = null;
              SoundEngine.playClick();
              actions.onSave?.();
              actions.onToast?.(`已从黑板收回一座《${stItem.shortTitle}》`, THEME.TX2);
            } else {
              const count = league.getHonorBoard().items.length;
              if (count >= 24) {
                SoundEngine.playWarning();
                actions.onToast?.('黑板最多同时摆放 24 件藏品，请先收起一件', THEME.BRASS);
                return;
              }
              const slotX = 0.22 + ((count * 0.17) % 0.62);
              const slotY = 0.30 + ((count * 0.19) % 0.44);
              const chosenInstId = nextUnplacedInst?.instanceId ?? (stItem.kind === 'trophy' ? trophyInsts[0]?.instanceId : undefined);
              league.upsertHonorBoardItem({
                kind: stItem.kind,
                id: stItem.id,
                instanceId: chosenInstId,
                x: slotX,
                y: slotY,
                scale: 1.0,
                rotDeg: ((count % 5) - 2) * 2,
                pinStyle: stItem.kind === 'relic' || stItem.kind === 'skill' ? 'tape' : 'pin',
              });
              this.selectedKey = boardItemKey(stItem.kind, stItem.id, chosenInstId);
              this.drawerOpen = false;
              SoundEngine.playRewardChime();
              actions.onSave?.();
              actions.onBurst?.(this.lastBoardRect.x + slotX * this.lastBoardRect.w, this.lastBoardRect.y + slotY * this.lastBoardRect.h, THEME.GOLD_LIGHT);
              actions.onToast?.(
                chosenInstId && nextUnplacedInst
                  ? `已将《${stItem.shortTitle}》(S${nextUnplacedInst.seasonNumber}) 贴上荣誉黑板！`
                  : `已将《${stItem.shortTitle}》贴上荣誉黑板！`,
                THEME.GOLD_LIGHT
              );
            }
          },
          { variant: canPlaceMore ? 'primary' : 'ghost', fontSize: 11.5 }
        );
      } else {
        drawBadge(ctx, cx + 10, btnY + 2, cellW - 20, 22, '未解锁', '#141A17', THEME.TX3);
      }
    });
  }

  private getDrawerCollectibles(league: LeagueManager, tab: DrawerTab): ResolvedShowcaseItem[] {
    if (tab === 'trophy') {
      return TROPHY_CATALOG
        .map(t => resolveShowcaseItem(league, { kind: 'trophy', id: t.id }))
        .filter((x): x is ResolvedShowcaseItem => !!x);
    }
    if (tab === 'relic') {
      return (Object.keys(V6_RELICS) as V6RelicId[])
        .map(id => resolveShowcaseItem(league, { kind: 'relic', id }))
        .filter((x): x is ResolvedShowcaseItem => !!x);
    }
    if (tab === 'skill') {
      return SKILL_STICKER_DEFS
        .map(s => resolveShowcaseItem(league, { kind: 'skill', id: s.id }))
        .filter((x): x is ResolvedShowcaseItem => !!x);
    }
    if (tab === 'heritage') {
      return HERITAGE_CATALOG
        .map(h => resolveShowcaseItem(league, { kind: 'heritage', id: h.id }))
        .filter((x): x is ResolvedShowcaseItem => !!x);
    }
    if (tab === 'clipping') {
      return league
        .getNewspaperClippings()
        .map(c => resolveShowcaseItem(league, { kind: 'clipping', id: c.id }))
        .filter((x): x is ResolvedShowcaseItem => !!x);
    }
    return REWARD_STICKER_DEFS
      .map(r => resolveShowcaseItem(league, { kind: 'reward', id: r.id }))
      .filter((x): x is ResolvedShowcaseItem => !!x);
  }

  /** 夹板内：生涯档案 + 24 项成就 */
  private renderDrawerCareerTab(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    x: number,
    y: number,
    w: number,
    h: number,
    actions: TrophyRoomActions
  ): void {
    const st = league.getState();
    const hof = league.getHallOfFame();
    const club = league.getUserClub();
    const tierInfo = league.getCurrentTierInfo();
    const unlockedSet = new Set(hof.unlockedAchievements);
    const board = league.getHonorBoard();
    const onBoardSet = new Set(board.items.map(it => `${it.kind}:${it.id}`));

    // 左栏：执教生涯简报
    const lw = 340;
    drawRoundRect(ctx, x, y, lw, h, 8, '#121B17', THEME.BORDER, 1.5);
    drawRoundRect(ctx, x + 14, y + 14, 44, 44, 7, THEME.PAPER_CREAM, THEME.INK_LINE, 1.8);
    drawClubCrest(ctx, x + 36, y + 36, 16, club);
    drawText(ctx, club.name, x + 68, y + 27, { size: 15, bold: true, color: THEME.GOLD_LIGHT });
    drawText(ctx, `S${st.seasonNumber} · ${tierInfo.name}`, x + 68, y + 46, { size: 12, color: THEME.TX2 });

    const statsGrid: Array<[string, string]> = [
      ['执教赛季', `${hof.seasonsPlayed}`],
      ['冠军数', `${hof.championships}`],
      ['累计胜场', `${hof.totalWins}`],
      ['累计进球', `${hof.totalGoals}`],
    ];
    const sw = Math.floor((lw - 38) / 2);
    statsGrid.forEach(([lb, val], i) => {
      const sx = x + 14 + (i % 2) * (sw + 10);
      const sy = y + 70 + Math.floor(i / 2) * 44;
      drawRoundRect(ctx, sx, sy, sw, 38, 6, '#1B2822', THEME.BORDER, 1.2);
      drawText(ctx, lb, sx + 10, sy + 19, { size: 11.5, color: THEME.TX2 });
      drawText(ctx, val, sx + sw - 10, sy + 19, { size: 16, bold: true, color: THEME.GOLD_LIGHT, align: 'right', mono: true });
    });

    drawText(ctx, `历届赛季履历 (${hof.records.length})`, x + 14, y + 174, { size: 12.5, bold: true, color: THEME.GOLD_LIGHT });
    if (hof.records.length === 0) {
      drawWrappedText(
        ctx,
        '首个赛季正在进行中，赛季完赛后最终排名、夺冠记忆与奖杯记录将自动封存于此。',
        x + 14,
        y + 196,
        lw - 28,
        19,
        { size: 12, color: THEME.TX2, maxLines: 4 }
      );
    } else {
      [...hof.records].reverse().slice(0, 3).forEach((rec, i) => {
        const ry = y + 192 + i * 54;
        drawRoundRect(ctx, x + 14, ry, lw - 28, 48, 6, rec.isChampion ? '#2B2214' : '#18241E', rec.isChampion ? THEME.BRASS : THEME.BORDER, 1.2);
        drawText(ctx, `S${rec.seasonNumber} ${rec.clubName}`, x + 24, ry + 16, { size: 12.5, bold: true, color: THEME.TX1 });
        drawText(ctx, `第${rec.finalRank}名 · ${rec.points}分`, x + lw - 24, ry + 16, { size: 12, bold: true, color: THEME.GOLD_LIGHT, align: 'right' });
        drawText(ctx, fitText(ctx, `${rec.storylineTitle || '常规赛季'} · 进${rec.gf}失${rec.ga}`, lw - 52, 11), x + 24, ry + 35, { size: 11, color: THEME.TX2 });
      });
    }

    // 右栏：24 项成就（每页 6 项，2×3）
    const rx = x + lw + 12;
    const rw = w - lw - 12;
    const perPage = 6;
    const totalPages = Math.max(1, Math.ceil(ACHIEVEMENTS.length / perPage));
    this.achPage = Math.max(0, Math.min(totalPages - 1, this.achPage));

    drawText(ctx, `里程碑成就 (${unlockedSet.size}/${ACHIEVEMENTS.length})`, rx + 4, y + 16, { size: 14, bold: true, color: THEME.GOLD_LIGHT });
    drawButton(ctx, hits, rx + rw - 124, y + 2, 36, 28, '◀', () => {
      this.achPage = Math.max(0, this.achPage - 1);
    }, { variant: 'ghost', disabled: this.achPage <= 0, fontSize: 12 });
    drawText(ctx, `${this.achPage + 1}/${totalPages}`, rx + rw - 64, y + 16, { size: 12, bold: true, color: THEME.TX1, align: 'center', mono: true });
    drawButton(ctx, hits, rx + rw - 40, y + 2, 36, 28, '▶', () => {
      this.achPage = Math.min(totalPages - 1, this.achPage + 1);
    }, { variant: 'ghost', disabled: this.achPage >= totalPages - 1, fontSize: 12 });

    const slice = ACHIEVEMENTS.slice(this.achPage * perPage, this.achPage * perPage + perPage);
    const achW = Math.floor((rw - 12) / 2);
    const achH = Math.floor((h - 40 - 20) / 3);
    slice.forEach((ach, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const ax = rx + col * (achW + 12);
      const ay = y + 38 + row * (achH + 10);
      const unlocked = unlockedSet.has(ach.id);
      const vis = ACH_VISUAL_MAP[ach.id] ?? { icon: 'trophy' as IconName, tint: THEME.GOLD_LIGHT };
      const hasArt = !!vis.art;
      const isOnBoard = hasArt && onBoardSet.has(`ach:${ach.id}`);

      drawPrintCard(ctx, ax, ay, achW, achH, {
        paper: unlocked,
        radius: 7,
        shadowOffset: 2,
        topBandColor: unlocked ? THEME.BRASS : undefined,
        topBandHeight: 4,
      });

      const img = vis.art ? AssetLoader.get(vis.art) : null;
      if (img && typeof ctx.drawImage === 'function') {
        drawRoundRect(ctx, ax + 10, ay + 18, 52, 52, 6, '#FAF7F0', THEME.INK_LINE, 1.5);
        ctx.save();
        ctx.globalAlpha = unlocked ? 1 : 0.28;
        ctx.beginPath();
        ctx.roundRect(ax + 12, ay + 20, 48, 48, 4);
        ctx.clip();
        ctx.drawImage(img, ax + 12, ay + 20, 48, 48);
        ctx.restore();
      } else {
        drawRoundRect(ctx, ax + 10, ay + 18, 52, 52, 6, '#0B1612', unlocked ? THEME.BRASS : THEME.BORDER, 1.4);
        drawIcon(ctx, vis.icon, ax + 36, ay + 44, 20, unlocked ? vis.tint : THEME.TX3);
      }

      drawText(ctx, fitText(ctx, ach.title, achW - 160, 13.5, true, true), ax + 72, ay + 26, {
        size: 13.5,
        bold: true,
        color: unlocked ? THEME.PAPER_INK : THEME.TX1,
      });
      drawWrappedText(ctx, ach.desc, ax + 72, ay + 46, achW - 84, 16, {
        size: 11.5,
        color: unlocked ? THEME.PAPER_MUTED : THEME.TX2,
        maxLines: 2,
      });

      if (hasArt && unlocked) {
        drawButton(ctx, hits, ax + achW - 86, ay + 14, 76, 24, isOnBoard ? '已贴墙 ✓' : '贴上黑板', () => {
          if (isOnBoard) {
            league.removeHonorBoardItem('ach', ach.id);
          } else {
            league.upsertHonorBoardItem({ kind: 'ach', id: ach.id, x: 0.45, y: 0.55, scale: 1.0, rotDeg: -2, pinStyle: 'pin' });
            this.drawerOpen = false;
          }
          SoundEngine.playClick();
          actions.onSave?.();
        }, { variant: isOnBoard ? 'ghost' : 'primary', fontSize: 11 });
      } else {
        drawBadge(ctx, ax + achW - 76, ay + 14, 66, 20, unlocked ? '已解锁' : `+${ach.metaReward}pt`, unlocked ? THEME.BRASS : '#0B1612', unlocked ? THEME.PAPER_INK : THEME.GOLD_LIGHT);
      }
    });
  }

  /** 夹板内：俱乐部编年史 (7 篇) */
  private renderDrawerChroniclesTab(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    const chronicles = league.getChronicles();
    const perPage = 3;
    const totalPages = Math.max(1, Math.ceil(chronicles.length / perPage));
    this.chronPage = Math.max(0, Math.min(totalPages - 1, this.chronPage));

    drawText(ctx, `俱乐部跨赛季编年史 (${chronicles.filter(c => c.status === 'completed').length}/${chronicles.length})`, x + 4, y + 14, {
      size: 14,
      bold: true,
      color: THEME.GOLD_LIGHT,
    });
    drawButton(ctx, hits, x + w - 124, y, 36, 28, '◀', () => {
      this.chronPage = Math.max(0, this.chronPage - 1);
    }, { variant: 'ghost', disabled: this.chronPage <= 0, fontSize: 12 });
    drawText(ctx, `${this.chronPage + 1}/${totalPages}`, x + w - 64, y + 14, { size: 12, bold: true, color: THEME.TX1, align: 'center', mono: true });
    drawButton(ctx, hits, x + w - 40, y, 36, 28, '▶', () => {
      this.chronPage = Math.min(totalPages - 1, this.chronPage + 1);
    }, { variant: 'ghost', disabled: this.chronPage >= totalPages - 1, fontSize: 12 });

    const slice = chronicles.slice(this.chronPage * perPage, this.chronPage * perPage + perPage);
    const cardH = Math.floor((h - 38 - 20) / 3);
    slice.forEach((c, idx) => {
      const cy = y + 36 + idx * (cardH + 10);
      const isDone = c.status === 'completed';
      const isActive = c.status === 'active';
      drawPrintCard(ctx, x, cy, w, cardH, {
        paper: isDone,
        radius: 7,
        shadowOffset: 2,
        topBandColor: isDone ? THEME.BRASS : isActive ? THEME.LIME : undefined,
        topBandHeight: 5,
      });

      const iw = 136;
      const ih = cardH - 22;
      const artImg = AssetLoader.get(c.artId as ArtAssetId);
      drawRoundRect(ctx, x + 12, cy + 12, iw, ih, 5, '#0B1612', THEME.INK_LINE, 1.5);
      if (artImg && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.globalAlpha = c.status === 'locked' ? 0.24 : 1;
        ctx.beginPath();
        ctx.roundRect(x + 13, cy + 13, iw - 2, ih - 2, 4);
        ctx.clip();
        ctx.drawImage(artImg, x + 13, cy + 13, iw - 2, ih - 2);
        ctx.restore();
      }

      const tx0 = x + iw + 26;
      drawText(ctx, c.title, tx0, cy + 24, { size: 15, bold: true, color: isDone ? THEME.PAPER_INK : THEME.TX1 });
      drawWrappedText(ctx, c.status === 'locked' ? `解锁条件：${c.subtitle}` : c.subtitle, tx0, cy + 44, w - iw - 150, 17, {
        size: 12,
        color: isDone ? THEME.PAPER_MUTED : THEME.TX2,
        maxLines: 2,
      });
      if (c.status !== 'locked') {
        drawText(ctx, fitText(ctx, `进度：${c.statSnapshot}${c.memorableMoment ? ` · ${c.memorableMoment}` : ''}`, w - iw - 150, 11.5), tx0, cy + cardH - 18, {
          size: 11.5,
          color: isDone ? '#9A6B12' : THEME.LIME,
        });
      }
      drawStamp(
        ctx,
        isDone ? '圆满归档' : isActive ? `第${c.chapter}/${c.maxChapters}章` : '未开启',
        x + w - 58,
        cy + 34,
        isDone ? THEME.VERMILION : isActive ? '#15803D' : THEME.PAPER_MUTED,
        -7,
        0.74
      );
    });
  }

  /** 档案剪报详情弹窗（支持一键贴上/撤下黑板 & 置顶门户名片） */
  private renderDetailModal(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    pin: ShowcasePinItem,
    actions: TrophyRoomActions
  ): void {
    const resolved = resolveShowcaseItem(league, pin);
    if (!resolved) {
      this.detailItem = null;
      return;
    }

    ctx.fillStyle = 'rgba(10, 22, 18, 0.84)';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    hits.clear();

    const mw = 700;
    const mh = 412;
    const mx = Math.round((THEME.W - mw) / 2);
    const my = Math.round((THEME.H - mh) / 2);

    hits.add(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h, () => {
      this.detailItem = null;
      SoundEngine.playClick();
    });

    drawPrintCard(ctx, mx, my, mw, mh, {
      paper: true,
      topBandColor: resolved.unlocked ? THEME.BRASS : THEME.PAPER_MUTED,
      topBandHeight: 32,
      radius: 8,
      shadowOffset: 7,
      strokeColor: THEME.INK_LINE,
      lineWidth: 3,
    });
    hits.add(mx, my, mw, mh, () => {});

    const kindTitle =
      resolved.kind === 'heritage'
        ? 'CLUB HERITAGE · 落魄老俱乐部旧藏档案'
        : resolved.kind === 'clipping'
          ? 'NEWSPAPER CLIPPING · 《绿茵快报》珍藏剪报'
          : resolved.kind === 'trophy'
            ? 'CLUB MUSEUM · 奖杯剪报档案'
            : resolved.kind === 'relic'
              ? 'STICKER ARCHIVE · 战术传承图鉴'
              : resolved.kind === 'skill'
                ? 'STICKER ARCHIVE · 主动绝技图鉴'
                : resolved.kind === 'ach'
                  ? 'MILESTONE BADGE · 成就徽章'
                  : 'SEASON STICKER · 征程贴纸';

    drawText(ctx, kindTitle, mx + 18, my + 16, { size: 13, bold: true, color: THEME.PAPER_INK, mono: true });
    drawButton(ctx, hits, mx + mw - 88, my + 40, 72, 36, '关闭', () => {
      this.detailItem = null;
    }, { variant: 'ghost', fontSize: 13, icon: 'close' });

    const artX = mx + 24;
    const artY = my + 54;
    const artBox = 248;
    drawRoundRect(ctx, artX, artY, artBox, artBox, 10, resolved.isDieCut ? '#152B21' : THEME.PAPER_WARM, THEME.INK_LINE, 2.5);

    if (resolved.kind === 'heritage') {
      ctx.save();
      ctx.translate(artX + artBox / 2, artY + artBox / 2);
      const sz = resolved.id === 'merina_debut_2006' ? { w: 158, h: 208 } : resolved.id === 'old_glory_1998' ? { w: 204, h: 162 } : { w: 176, h: 184 };
      this.drawHeritageKeepsake(ctx, resolved.id as HeritageKeepsakeEntry['id'], sz.w, sz.h, 5);
      ctx.restore();
    } else if (resolved.kind === 'clipping') {
      const clip = league.getNewspaperClippings().find(c => c.id === resolved.id);
      if (clip) {
        ctx.save();
        ctx.translate(artX + artBox / 2, artY + artBox / 2);
        this.drawNewspaperClippingCard(ctx, clip, 214, 174, 5);
        ctx.restore();
      }
    } else {
      const img = AssetLoader.get(resolved.artId);
      if (img && typeof ctx.drawImage === 'function') {
        ctx.save();
        if (!resolved.unlocked) ctx.globalAlpha = 0.28;
        if (resolved.isDieCut) {
          ctx.translate(artX + artBox / 2, artY + artBox / 2);
          ctx.rotate(-2 * (Math.PI / 180));
          ctx.drawImage(img, -104, -104, 208, 208);
        } else {
          ctx.beginPath();
          ctx.roundRect(artX + 6, artY + 6, artBox - 12, artBox - 12, 8);
          ctx.clip();
          ctx.drawImage(img, artX + 6, artY + 6, artBox - 12, artBox - 12);
        }
        ctx.restore();
      }
    }

    if (resolved.unlocked && this.polishShimmerId === resolved.id && performance.now() < this.polishShimmerUntil) {
      drawFoilShimmer(ctx, artX, artY, artBox, artBox, performance.now() / 360, 'rgba(253, 224, 71, 0.36)');
    }
    drawStamp(
      ctx,
      resolved.statusLabel,
      artX + artBox - 52,
      artY + 26,
      resolved.unlocked ? THEME.VERMILION : THEME.PAPER_MUTED,
      -8,
      0.86
    );

    const rx = artX + artBox + 24;
    const rw = mx + mw - rx - 24;
    drawText(ctx, fitText(ctx, resolved.title, rw - 76, 21, true, true), rx, my + 72, {
      size: 21,
      bold: true,
      color: THEME.PAPER_INK,
      rawSize: true,
    });
    drawText(ctx, fitText(ctx, resolved.subtitle, rw, 13, true, true), rx, my + 104, {
      size: 13,
      bold: true,
      color: resolved.unlocked ? '#9A6B12' : THEME.PAPER_MUTED,
      rawSize: true,
    });

    ctx.strokeStyle = 'rgba(17, 20, 18, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(rx, my + 124);
    ctx.lineTo(rx + rw, my + 124);
    ctx.stroke();

    drawWrappedText(ctx, resolved.description, rx, my + 140, rw, 24, {
      size: 14,
      color: THEME.PAPER_INK,
      maxLines: 6,
    });

    const board = league.getHonorBoard();
    const trophyRec = resolved.kind === 'trophy' ? league.getHallOfFame().trophies?.[resolved.id] : undefined;
    const trophyInsts = trophyRec?.instances ?? [];
    if (resolved.kind === 'trophy' && trophyInsts.length > 0) {
      const historyStr = trophyInsts
        .slice(-4)
        .map(x => `S${x.seasonNumber}(${x.obtainedAt})`)
        .join(' · ');
      drawText(ctx, fitText(ctx, `夺冠记录：${historyStr}`, rw, 11.5, true, true), rx, my + mh - 84, {
        size: 11.5,
        bold: true,
        color: '#8B5E12',
        mono: true,
        rawSize: true,
      });
    }

    const targetInstId = pin.instanceId ?? resolved.instanceId;
    const isExactOnBoard = board.items.some(
      it => boardItemKey(it.kind, it.id, it.instanceId) === boardItemKey(resolved.kind, resolved.id, targetInstId)
    );
    const placedSet = new Set(
      board.items.filter(it => it.kind === resolved.kind && it.id === resolved.id).map(it => it.instanceId ?? '')
    );
    const nextUnplaced = resolved.kind === 'trophy'
      ? trophyInsts.find(x => !placedSet.has(x.instanceId))
      : undefined;
    const shouldPlace = resolved.kind === 'trophy' && !pin.instanceId ? !!nextUnplaced : !isExactOnBoard;
    const btnY = my + mh - 64;

    if (resolved.unlocked) {
      drawButton(
        ctx,
        hits,
        rx,
        btnY,
        214,
        44,
        shouldPlace
          ? resolved.kind === 'trophy' && trophyInsts.length > 1
            ? `贴上荣誉黑板 + (${placedSet.size}/${trophyInsts.length})`
            : '贴上荣誉黑板 +'
          : '从黑板收起',
        () => {
          if (!shouldPlace) {
            league.removeHonorBoardItem(resolved.kind, resolved.id, targetInstId);
            if (this.selectedKey === boardItemKey(resolved.kind, resolved.id, targetInstId)) this.selectedKey = null;
            SoundEngine.playClick();
            actions.onSave?.();
            actions.onToast?.(`已收回《${resolved.shortTitle}》`, THEME.TX2);
          } else {
            const useInstId = pin.instanceId ?? nextUnplaced?.instanceId ?? targetInstId;
            const cnt = board.items.length;
            league.upsertHonorBoardItem({
              kind: resolved.kind,
              id: resolved.id,
              instanceId: useInstId,
              x: 0.34 + ((cnt * 0.14) % 0.42),
              y: 0.48 + ((cnt * 0.11) % 0.24),
              scale: 1.0,
              rotDeg: ((cnt % 5) - 2) * 2,
              pinStyle: resolved.kind === 'heritage' ? 'tape' : 'pin',
            });
            this.selectedKey = boardItemKey(resolved.kind, resolved.id, useInstId);
            this.detailItem = null;
            this.drawerOpen = false;
            SoundEngine.playRewardChime();
            actions.onSave?.();
            actions.onBurst?.(mx + mw / 2, my + mh / 2, THEME.GOLD_LIGHT);
            actions.onToast?.(`已将《${resolved.shortTitle}》贴上荣誉黑板！`, THEME.GOLD_LIGHT);
          }
        },
        { variant: shouldPlace ? 'primary' : 'ghost', fontSize: 13.5, icon: 'star' }
      );

      drawButton(ctx, hits, rx + 226, btnY, 136, 44, '拭亮藏品', () => {
        SoundEngine.playRewardChime();
        this.polishShimmerId = resolved.id;
        this.polishShimmerUntil = performance.now() + 1200;
        actions.onBurst?.(artX + artBox / 2, artY + artBox / 2, THEME.GOLD_LIGHT);
      }, { variant: 'gold', fontSize: 13.5, icon: 'sparkle' });
    }
  }

  /** 扩建荣誉黑板确认弹窗（消耗俱乐部资金解锁新黑板） */
  private renderExpandBoardModal(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: TrophyRoomActions
  ): void {
    const boardsInfo = league.getHonorBoardsInfo();
    if (boardsInfo.nextExpandCost === null || !boardsInfo.nextBoardName) {
      this.expandModalOpen = false;
      return;
    }
    const cost = boardsInfo.nextExpandCost;
    const funds = league.getClubFunds();
    const canAfford = funds >= cost;
    const themeLabel =
      boardsInfo.nextBoardDefaultTheme === 'corkboard'
        ? '复古软木墙'
        : boardsInfo.nextBoardDefaultTheme === 'newsprint'
          ? '暖纸剪报墙'
          : '战术绿黑板';

    ctx.fillStyle = 'rgba(10, 22, 18, 0.84)';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    hits.clear();

    const mw = 520;
    const mh = 312;
    const mx = Math.round((THEME.W - mw) / 2);
    const my = Math.round((THEME.H - mh) / 2);

    hits.add(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h, () => {
      this.expandModalOpen = false;
      SoundEngine.playClick();
    });

    drawPrintCard(ctx, mx, my, mw, mh, {
      paper: true,
      topBandColor: THEME.BRASS,
      topBandHeight: 32,
      radius: 8,
      shadowOffset: 7,
      strokeColor: THEME.INK_LINE,
      lineWidth: 3,
    });
    hits.add(mx, my, mw, mh, () => {});

    drawText(ctx, 'HONOR BOARD EXPANSION · 荣誉室扩建', mx + 18, my + 16, {
      size: 13,
      bold: true,
      color: THEME.PAPER_INK,
      mono: true,
    });
    drawButton(ctx, hits, mx + mw - 84, my + 42, 68, 34, '关闭', () => {
      this.expandModalOpen = false;
      SoundEngine.playClick();
    }, { variant: 'ghost', fontSize: 12.5, icon: 'close' });

    drawText(ctx, `扩建【${boardsInfo.nextBoardName}】`, mx + 24, my + 62, {
      size: 21,
      bold: true,
      color: THEME.PAPER_INK,
    });
    drawWrappedText(
      ctx,
      `新增第 ${boardsInfo.boards.length + 1} 块独立荣誉黑板（默认材质：${themeLabel}），额外提供 24 个自由摆件席位；支持独立切换底板材质，并可在黑板之间一键移板。`,
      mx + 24,
      my + 92,
      mw - 48,
      22,
      { size: 13.5, color: THEME.PAPER_MUTED, maxLines: 3 }
    );

    // 费用与余额对比条
    const boxY = my + 168;
    drawRoundRect(ctx, mx + 24, boxY, mw - 48, 56, 6, THEME.PAPER_WARM, THEME.INK_LINE, 1.8);
    drawText(ctx, '扩建费用', mx + 40, boxY + 18, { size: 12, color: THEME.PAPER_MUTED });
    drawText(ctx, `¥${cost}万`, mx + 40, boxY + 40, {
      size: 18,
      bold: true,
      color: THEME.VERMILION,
      mono: true,
    });
    drawText(ctx, '俱乐部当前资金', mx + mw - 40, boxY + 18, {
      size: 12,
      color: THEME.PAPER_MUTED,
      align: 'right',
    });
    drawText(ctx, `¥${funds}万`, mx + mw - 40, boxY + 40, {
      size: 18,
      bold: true,
      color: canAfford ? '#15803D' : THEME.VERMILION,
      align: 'right',
      mono: true,
    });

    const btnY = my + mh - 62;
    drawButton(
      ctx,
      hits,
      mx + 24,
      btnY,
      286,
      44,
      canAfford ? `确认扩建 (-¥${cost}万)` : `资金不足（还差 ¥${cost - funds}万）`,
      () => {
        const res = league.expandHonorBoard();
        if (!res.ok) {
          SoundEngine.playWarning();
          actions.onToast?.(res.reason ?? '扩建失败', THEME.VERMILION);
          return;
        }
        this.expandModalOpen = false;
        this.selectedKey = null;
        SoundEngine.playRewardChime();
        actions.onSave?.();
        actions.onBurst?.(mx + mw / 2, my + mh / 2, THEME.GOLD_LIGHT);
        actions.onToast?.(`已扩建【${res.board?.name}】（花费 ¥${res.cost}万），可自由装饰新黑板！`, THEME.GOLD_LIGHT);
      },
      { variant: canAfford ? 'gold' : 'ghost', disabled: !canAfford, fontSize: 14, icon: 'sparkle' }
    );

    drawButton(ctx, hits, mx + 322, btnY, 174, 44, '暂不扩建', () => {
      this.expandModalOpen = false;
      SoundEngine.playClick();
    }, { variant: 'ghost', fontSize: 14 });
  }
}
