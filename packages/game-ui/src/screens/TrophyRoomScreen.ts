/**
 * 统一独立页面：主帅自由荣誉黑板 + 抽拉藏品夹板（Coach's Honor Chalkboard & Collection Binder）
 * - 主画布：全屏可自由拖拽、旋转、缩放、切图钉/胶带、切底板（战术绿黑板 / 复古软木墙 / 暖纸剪报墙）的荣誉白板
 * - 开局不空的秘密：默认预钉「梅利纳 2006 出道复古海报」与 2 件「落魄老俱乐部过往旧荣誉」（1998 丙级亚军发黄剪报 + 2006 地区杯褪色锦旗与旧票根），搭配粉笔手绘 T7→T1 冲超路线图
 * - 底部抽拉夹板：平时收起为 46px 窄夹板，点击展开完整 7 门类藏品图鉴（奖杯 21 / 圣物 12 / 绝技 16 / 卡包 20 / 球队旧物 3 / 生涯成就 24 / 编年史 7），支持一键贴上黑板与档案剪报详情
 * - 零 DOM、零 Emoji、零 shadowBlur / ctx.filter；保持 TROPHY_CATALOG / resolveShowcaseItem 导出供 PortalScreen 共用
 */

import { ACHIEVEMENTS } from '../../../core/src/Achievements';
import { formatAmount, t, tStyleName, tTierName } from '../../../core/src/i18n';
import { LeagueManager } from '../../../core/src/LeagueManager';
import { META_BRANCHES } from '../../../core/src/MetaTree';
import { getClubDisplayName } from '../../../core/src/regions';
import {
  HonorBoardCategory,
  HonorBoardItem,
  HonorBoardPinStyle,
  HonorBoardTheme,
  MetaBranch,
  NewspaperClipping,
  ShowcaseItemKind,
  ShowcasePinItem,
} from '../../../core/src/types';
import {
  getAllTacticalBooksProgress,
  getMasterySealLevelInfo,
  getRelicDescAtLevel,
  getRelicLevel,
  STYLE_LABELS,
  SYSTEM_LABELS,
  V6_RELICS,
} from '../../../core/src/v6/AstrolabeManager';
import { V6_DIRECTIVES, V6_DIRECTIVE_MAP } from '../../../core/src/v6/directivesCatalog';
import { V6_FUSION_KEYSTONES, V6_FUSION_MAP } from '../../../core/src/v6/passivesAndFusionsCatalog';
import { V6_ACTIVE_SKILLS, V6_ACTIVE_SKILL_MAP } from '../../../core/src/v6/skillsCatalog';
import type { V6RelicId } from '../../../core/src/v6/types';
import {
  ArtAssetId,
  AssetLoader,
  getDirectiveAssetId,
  getNewsPhotoLayers,
  getRelicAssetId,
  getSkillAssetId,
} from '../AssetLoader';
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
import { IS_MOBILE, THEME, VIEWPORT } from '../Theme';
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
  { id: 'league_t7', title: 'trophy.cat.league_t7.title', shortTitle: 'trophy.cat.league_t7.short', category: 'league', artId: 'trophy_league_t7_amateur', unlockHint: 'trophy.cat.league_t7.hint', lore: 'trophy.cat.league_t7.lore', accent: '#CD7F32' },
  { id: 'league_t6', title: 'trophy.cat.league_t6.title', shortTitle: 'trophy.cat.league_t6.short', category: 'league', artId: 'trophy_league_t6_district', unlockHint: 'trophy.cat.league_t6.hint', lore: 'trophy.cat.league_t6.lore', accent: '#D97706' },
  { id: 'league_t5', title: 'trophy.cat.league_t5.title', shortTitle: 'trophy.cat.league_t5.short', category: 'league', artId: 'trophy_league_t5_tier5', unlockHint: 'trophy.cat.league_t5.hint', lore: 'trophy.cat.league_t5.lore', accent: '#94A3B8' },
  { id: 'league_t4', title: 'trophy.cat.league_t4.title', shortTitle: 'trophy.cat.league_t4.short', category: 'league', artId: 'trophy_league_t4_tier4', unlockHint: 'trophy.cat.league_t4.hint', lore: 'trophy.cat.league_t4.lore', accent: '#CBD5E1' },
  { id: 'league_t3', title: 'trophy.cat.league_t3.title', shortTitle: 'trophy.cat.league_t3.short', category: 'league', artId: 'trophy_league_t3_tier3', unlockHint: 'trophy.cat.league_t3.hint', lore: 'trophy.cat.league_t3.lore', accent: '#F59E0B' },
  { id: 'league_t2', title: 'trophy.cat.league_t2.title', shortTitle: 'trophy.cat.league_t2.short', category: 'league', artId: 'trophy_league_t2_championship', unlockHint: 'trophy.cat.league_t2.hint', lore: 'trophy.cat.league_t2.lore', accent: '#FBBF24' },
  { id: 'league_t1', title: 'trophy.cat.league_t1.title', shortTitle: 'trophy.cat.league_t1.short', category: 'league', artId: 'trophy_league_t1_super', unlockHint: 'trophy.cat.league_t1.hint', lore: 'trophy.cat.league_t1.lore', accent: '#FDE047' },

  { id: 'golden_boot', title: 'trophy.cat.golden_boot.title', shortTitle: 'trophy.cat.golden_boot.short', category: 'milestone', artId: 'trophy_golden_boot', unlockHint: 'trophy.cat.golden_boot.hint', lore: 'trophy.cat.golden_boot.lore', accent: '#F59E0B' },
  { id: 'golden_glove', title: 'trophy.cat.golden_glove.title', shortTitle: 'trophy.cat.golden_glove.short', category: 'milestone', artId: 'trophy_golden_glove', unlockHint: 'trophy.cat.golden_glove.hint', lore: 'trophy.cat.golden_glove.lore', accent: '#34D399' },
  { id: 'golden_ball', title: 'trophy.cat.golden_ball.title', shortTitle: 'trophy.cat.golden_ball.short', category: 'milestone', artId: 'trophy_golden_ball', unlockHint: 'trophy.cat.golden_ball.hint', lore: 'trophy.cat.golden_ball.lore', accent: '#FDE047' },
  { id: 'salver_plate', title: 'trophy.cat.salver_plate.title', shortTitle: 'trophy.cat.salver_plate.short', category: 'milestone', artId: 'trophy_salver_plate', unlockHint: 'trophy.cat.salver_plate.hint', lore: 'trophy.cat.salver_plate.lore', accent: '#CBD5E1' },
  { id: 'dynasty_crown', title: 'trophy.cat.dynasty_crown.title', shortTitle: 'trophy.cat.dynasty_crown.short', category: 'milestone', artId: 'trophy_dynasty_crown', unlockHint: 'trophy.cat.dynasty_crown.hint', lore: 'trophy.cat.dynasty_crown.lore', accent: '#EF4444' },
  { id: 'tactical_master', title: 'trophy.cat.tactical_master.title', shortTitle: 'trophy.cat.tactical_master.short', category: 'milestone', artId: 'trophy_tactical_master', unlockHint: 'trophy.cat.tactical_master.hint', lore: 'trophy.cat.tactical_master.lore', accent: '#38BDF8' },
  { id: 'silver_urn', title: 'trophy.cat.silver_urn.title', shortTitle: 'trophy.cat.silver_urn.short', category: 'milestone', artId: 'trophy_silver_urn', unlockHint: 'trophy.cat.silver_urn.hint', lore: 'trophy.cat.silver_urn.lore', accent: '#94A3B8' },
  { id: 'bronze_wood', title: 'trophy.cat.bronze_wood.title', shortTitle: 'trophy.cat.bronze_wood.short', category: 'milestone', artId: 'trophy_bronze_wood', unlockHint: 'trophy.cat.bronze_wood.hint', lore: 'trophy.cat.bronze_wood.lore', accent: '#D97706' },
  { id: 'modern_spiral', title: 'trophy.cat.modern_spiral.title', shortTitle: 'trophy.cat.modern_spiral.short', category: 'milestone', artId: 'trophy_modern_spiral', unlockHint: 'trophy.cat.modern_spiral.hint', lore: 'trophy.cat.modern_spiral.lore', accent: '#A78BFA' },
  { id: 'twin_pillar', title: 'trophy.cat.twin_pillar.title', shortTitle: 'trophy.cat.twin_pillar.short', category: 'milestone', artId: 'trophy_twin_pillar', unlockHint: 'trophy.cat.twin_pillar.hint', lore: 'trophy.cat.twin_pillar.lore', accent: '#FBBF24' },

  { id: 'cup_fa', title: 'trophy.cat.cup_fa.title', shortTitle: 'trophy.cat.cup_fa.short', category: 'cup', artId: 'trophy_cup_fa', unlockHint: 'trophy.cat.cup_fa.hint', lore: 'trophy.cat.cup_fa.lore', accent: '#CBD5E1' },
  { id: 'cup_league', title: 'trophy.cat.cup_league.title', shortTitle: 'trophy.cat.cup_league.short', category: 'cup', artId: 'trophy_cup_league', unlockHint: 'trophy.cat.cup_league.hint', lore: 'trophy.cat.cup_league.lore', accent: THEME.BLUE_LIGHT },
  { id: 'cup_super', title: 'trophy.cat.cup_super.title', shortTitle: 'trophy.cat.cup_super.short', category: 'cup', artId: 'trophy_cup_super', unlockHint: 'trophy.cat.cup_super.hint', lore: 'trophy.cat.cup_super.lore', accent: '#F59E0B' },
  { id: 'cup_continental', title: 'trophy.cat.cup_continental.title', shortTitle: 'trophy.cat.cup_continental.short', category: 'cup', artId: 'trophy_cup_continental', unlockHint: 'trophy.cat.cup_continental.hint', lore: 'trophy.cat.cup_continental.lore', accent: '#FDE047' },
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
    title: 'trophy.her.meledona.title',
    shortTitle: 'trophy.her.meledona.short',
    yearTag: 'DEBUT 2006 · #10',
    subtitle: 'trophy.her.meledona.sub',
    lore: 'trophy.her.meledona.lore',
    artId: 'poster_merina_debut',
    accent: THEME.VERMILION,
  },
  {
    id: 'old_glory_1998',
    title: 'trophy.her.1998.title',
    shortTitle: 'trophy.her.1998.short',
    yearTag: 'trophy.her.1998.year',
    subtitle: 'trophy.her.1998.sub',
    lore: 'trophy.her.1998.lore',
    artId: 'prologue_04_hometown_club',
    accent: THEME.BRASS,
  },
  {
    id: 'old_cup_2006',
    title: 'trophy.her.2006.title',
    shortTitle: 'trophy.her.2006.short',
    yearTag: 'DIST. CUP · 2006',
    subtitle: 'trophy.her.2006.sub',
    lore: 'trophy.her.2006.lore',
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
  { id: 'skill_scalpel_pass', title: 'trophy.sk.skill_scalpel_pass.title', artId: 'skill_scalpel_pass', desc: 'trophy.sk.skill_scalpel_pass.desc', accent: '#22D3EE' },
  { id: 'skill_tiki_flow', title: 'trophy.sk.skill_tiki_flow.title', artId: 'skill_tiki_flow', desc: 'trophy.sk.skill_tiki_flow.desc', accent: '#06B6D4' },
  { id: 'skill_dribble_foul', title: 'trophy.sk.skill_dribble_foul.title', artId: 'skill_dribble_foul', desc: 'trophy.sk.skill_dribble_foul.desc', accent: '#38BDF8' },
  { id: 'skill_gegenpress_swarm', title: 'trophy.sk.skill_gegenpress_swarm.title', artId: 'skill_gegenpress_swarm', desc: 'trophy.sk.skill_gegenpress_swarm.desc', accent: '#F43F5E' },
  { id: 'skill_blitz_counter', title: 'trophy.sk.skill_blitz_counter.title', artId: 'skill_blitz_counter', desc: 'trophy.sk.skill_blitz_counter.desc', accent: '#A855F7' },
  { id: 'skill_solo_finish', title: 'trophy.sk.skill_solo_finish.title', artId: 'skill_solo_finish', desc: 'trophy.sk.skill_solo_finish.desc', accent: '#EF4444' },
  { id: 'skill_power_volley', title: 'trophy.sk.skill_power_volley.title', artId: 'skill_power_volley', desc: 'trophy.sk.skill_power_volley.desc', accent: '#F97316' },
  { id: 'skill_aerial_header', title: 'trophy.sk.skill_aerial_header.title', artId: 'skill_aerial_header', desc: 'trophy.sk.skill_aerial_header.desc', accent: '#F59E0B' },
  { id: 'skill_wing_switch', title: 'trophy.sk.skill_wing_switch.title', artId: 'skill_wing_switch', desc: 'trophy.sk.skill_wing_switch.desc', accent: '#EAB308' },
  { id: 'skill_long_ball', title: 'trophy.sk.skill_long_ball.title', artId: 'skill_long_ball', desc: 'trophy.sk.skill_long_ball.desc', accent: '#3B82F6' },
  { id: 'skill_gk_save', title: 'trophy.sk.skill_gk_save.title', artId: 'skill_gk_save', desc: 'trophy.sk.skill_gk_save.desc', accent: '#10B981' },
  { id: 'skill_gk_launch', title: 'trophy.sk.skill_gk_launch.title', artId: 'skill_gk_launch', desc: 'trophy.sk.skill_gk_launch.desc', accent: '#14B8A6' },
  { id: 'skill_slide_tackle', title: 'trophy.sk.skill_slide_tackle.title', artId: 'skill_slide_tackle', desc: 'trophy.sk.skill_slide_tackle.desc', accent: '#22C55E' },
  { id: 'skill_iron_fortress', title: 'trophy.sk.skill_iron_fortress.title', artId: 'skill_iron_fortress', desc: 'trophy.sk.skill_iron_fortress.desc', accent: '#16A34A' },
  { id: 'skill_captain_roar', title: 'trophy.sk.skill_captain_roar.title', artId: 'skill_captain_roar', desc: 'trophy.sk.skill_captain_roar.desc', accent: '#FBBF24' },
  { id: 'skill_total_football_ult', title: 'trophy.sk.skill_total_football_ult.title', artId: 'skill_total_football_ult', desc: 'trophy.sk.skill_total_football_ult.desc', accent: '#FDE047' },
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
  { id: 'v6_borrow_fusion', title: 'trophy.rw.v6_borrow_fusion.title', artId: 'v6_borrow_fusion', group: 'trophy.rw.grp.post', desc: 'trophy.rw.v6_borrow_fusion.desc', accent: '#FDE047' },
  { id: 'reward_stat_boost', title: 'trophy.rw.reward_stat_boost.title', artId: 'reward_stat_boost', group: 'trophy.rw.grp.post', desc: 'trophy.rw.reward_stat_boost.desc', accent: '#22C55E' },
  { id: 'reward_line_boost', title: 'trophy.rw.reward_line_boost.title', artId: 'reward_line_boost', group: 'trophy.rw.grp.post', desc: 'trophy.rw.reward_line_boost.desc', accent: '#3B82F6' },
  { id: 'reward_trait_forge', title: 'trophy.rw.reward_trait_forge.title', artId: 'reward_trait_forge', group: 'trophy.rw.grp.post', desc: 'trophy.rw.reward_trait_forge.desc', accent: '#A855F7' },
  { id: 'reward_tactical_pact', title: 'trophy.rw.reward_tactical_pact.title', artId: 'reward_tactical_pact', group: 'trophy.rw.grp.post', desc: 'trophy.rw.reward_tactical_pact.desc', accent: '#EF4444' },
  { id: 'reward_chemistry_forge', title: 'trophy.rw.reward_chemistry_forge.title', artId: 'reward_chemistry_forge', group: 'trophy.rw.grp.post', desc: 'trophy.rw.reward_chemistry_forge.desc', accent: '#10B981' },
  { id: 'reward_event_morale', title: 'trophy.rw.reward_event_morale.title', artId: 'reward_event_morale', group: 'trophy.rw.grp.post', desc: 'trophy.rw.reward_event_morale.desc', accent: '#F59E0B' },
  { id: 'perk_attack', title: 'trophy.rw.perk_attack.title', artId: 'perk_attack', group: 'trophy.rw.grp.perk', desc: 'trophy.rw.perk_attack.desc', accent: '#EF4444' },
  { id: 'perk_defense', title: 'trophy.rw.perk_defense.title', artId: 'perk_defense', group: 'trophy.rw.grp.perk', desc: 'trophy.rw.perk_defense.desc', accent: '#10B981' },
  { id: 'perk_control', title: 'trophy.rw.perk_control.title', artId: 'perk_control', group: 'trophy.rw.grp.perk', desc: 'trophy.rw.perk_control.desc', accent: '#3B82F6' },
  { id: 'pack_recruit', title: 'trophy.rw.pack_recruit.title', artId: 'pack_recruit', group: 'trophy.rw.grp.pack', desc: 'trophy.rw.pack_recruit.desc', accent: '#38BDF8' },
  { id: 'pack_tactics', title: 'trophy.rw.pack_tactics.title', artId: 'pack_tactics', group: 'trophy.rw.grp.pack', desc: 'trophy.rw.pack_tactics.desc', accent: '#F59E0B' },
  { id: 'pack_perk', title: 'trophy.rw.pack_perk.title', artId: 'pack_perk', group: 'trophy.rw.grp.pack', desc: 'trophy.rw.pack_perk.desc', accent: '#A855F7' },
  { id: 'pack_relic', title: 'trophy.rw.pack_relic.title', artId: 'pack_relic', group: 'trophy.rw.grp.pack', desc: 'trophy.rw.pack_relic.desc', accent: '#FDE047' },
  { id: 'pack_line', title: 'trophy.rw.pack_line.title', artId: 'pack_line', group: 'trophy.rw.grp.pack', desc: 'trophy.rw.pack_line.desc', accent: '#22C55E' },
  { id: 'pack_chemistry', title: 'trophy.rw.pack_chemistry.title', artId: 'pack_chemistry', group: 'trophy.rw.grp.pack', desc: 'trophy.rw.pack_chemistry.desc', accent: '#14B8A6' },
  { id: 'pack_gamble', title: 'trophy.rw.pack_gamble.title', artId: 'pack_gamble', group: 'trophy.rw.grp.pack', desc: 'trophy.rw.pack_gamble.desc', accent: '#EF4444' },
  { id: 'pack_pact', title: 'trophy.rw.pack_pact.title', artId: 'pack_pact', group: 'trophy.rw.grp.pack', desc: 'trophy.rw.pack_pact.desc', accent: '#F97316' },
  { id: 'pack_trait', title: 'trophy.rw.pack_trait.title', artId: 'pack_trait', group: 'trophy.rw.grp.pack', desc: 'trophy.rw.pack_trait.desc', accent: '#C084FC' },
  { id: 'pack_event', title: 'trophy.rw.pack_event.title', artId: 'pack_event', group: 'trophy.rw.grp.pack', desc: 'trophy.rw.pack_event.desc', accent: '#FBBF24' },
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
  ach_craft_card: { art: 'ach_craft_card', icon: 'craft', tint: THEME.BLUE_LIGHT },
  ach_recipe_5: { art: 'ach_recipe_5', icon: 'card', tint: '#C084FC' },
  ach_hidden_trait: { art: 'ach_hidden_trait', icon: 'sparkle', tint: THEME.GOLD_HOT },
  ach_synergy: { art: 'ach_synergy', icon: 'bolt', tint: THEME.LIME },
  ach_meta_lv3: { art: 'ach_meta_lv3', icon: 'talent', tint: THEME.GOLD },
  ach_secret_retire: { icon: 'star', tint: THEME.GOLD_LIGHT },
  ach_skill_rank3: { icon: 'bolt', tint: THEME.BLUE_LIGHT },
  ach_skill_mutate: { icon: 'sparkle', tint: '#C084FC' },
  ach_fusion_power: { icon: 'craft', tint: THEME.GOLD },
  ach_lv4_card: { icon: 'card', tint: THEME.GOLD_LIGHT },
  ach_corrupted_win: { icon: 'bolt', tint: THEME.VERMILION },
  ach_win_streak_5: { icon: 'trophy', tint: THEME.LIME },
  ach_big_win: { icon: 'ball', tint: THEME.GOLD_LIGHT },
  ach_comeback_win: { icon: 'bolt', tint: THEME.LIME },
  ach_triple_synergy: { icon: 'link', tint: '#A78BFA' },
  ach_scout_master: { icon: 'sparkle', tint: THEME.BLUE_LIGHT },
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
  infraSticker?: { branch: MetaBranch; level: number };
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

const STADIUM_POSTCARDS: Array<{
  tier: number;
  id: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  lore: string;
  artId: ArtAssetId;
  accent: string;
}> = [
  { tier: 7, id: 'stadium_t7', title: 'trophy.st.t7.title', shortTitle: 'trophy.st.t7.short', subtitle: 'trophy.st.t7.sub', lore: 'trophy.st.t7.lore', artId: 'bg_portal_stadium_t7', accent: '#CD7F32' },
  { tier: 6, id: 'stadium_t6', title: 'trophy.st.t6.title', shortTitle: 'trophy.st.t6.short', subtitle: 'trophy.st.t6.sub', lore: 'trophy.st.t6.lore', artId: 'bg_portal_stadium_t6', accent: '#D97706' },
  { tier: 5, id: 'stadium_t5', title: 'trophy.st.t5.title', shortTitle: 'trophy.st.t5.short', subtitle: 'trophy.st.t5.sub', lore: 'trophy.st.t5.lore', artId: 'bg_portal_stadium_t5', accent: '#94A3B8' },
  { tier: 4, id: 'stadium_t4', title: 'trophy.st.t4.title', shortTitle: 'trophy.st.t4.short', subtitle: 'trophy.st.t4.sub', lore: 'trophy.st.t4.lore', artId: 'bg_portal_stadium_t4', accent: '#CBD5E1' },
  { tier: 3, id: 'stadium_t3', title: 'trophy.st.t3.title', shortTitle: 'trophy.st.t3.short', subtitle: 'trophy.st.t3.sub', lore: 'trophy.st.t3.lore', artId: 'bg_portal_stadium_t3', accent: '#F59E0B' },
  { tier: 2, id: 'stadium_t2', title: 'trophy.st.t2.title', shortTitle: 'trophy.st.t2.short', subtitle: 'trophy.st.t2.sub', lore: 'trophy.st.t2.lore', artId: 'bg_portal_stadium_t2', accent: '#FBBF24' },
  { tier: 1, id: 'stadium_t1', title: 'trophy.st.t1.title', shortTitle: 'trophy.st.t1.short', subtitle: 'trophy.st.t1.sub', lore: 'trophy.st.t1.lore', artId: 'bg_portal_stadium_t1', accent: '#FDE047' },
];

const BOOK_SPINE_ART: Record<string, ArtAssetId> = {
  'style:tiki_taka': 'book_spine_tiki_taka',
  'style:gegenpress': 'book_spine_gegenpress',
  'style:wing_play': 'book_spine_wing_play',
  'style:counter': 'book_spine_counter',
  'style:park_bus': 'book_spine_park_bus',
  'style:balanced': 'book_spine_balanced',
  'system:4-back': 'book_spine_4back',
  'system:3-back': 'book_spine_3back',
  'system:5-back': 'book_spine_5back',
};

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
      title: t(hDef.title),
      shortTitle: t(hDef.shortTitle),
      subtitle: t(hDef.subtitle),
      description: t(hDef.lore),
      statusLabel: t('trophy.status_heritage'),
      artId: hDef.artId,
      isDieCut: false,
      unlocked: true,
      accent: hDef.accent,
    };
  }

  if (item.kind === 'stadium') {
    const sDef = STADIUM_POSTCARDS.find(s => s.id === item.id);
    if (!sDef) return null;
    const curTier = st.currentTier ?? 7;
    const unlocked = curTier <= sDef.tier || (hof.trophies?.[`league_t${sDef.tier}`]?.count ?? 0) > 0;
    return {
      kind: 'stadium',
      id: sDef.id,
      dateTag: t('trophy.stadium_tag', { tier: sDef.tier }),
      title: t(sDef.title),
      shortTitle: t(sDef.shortTitle),
      subtitle: unlocked ? t(sDef.subtitle) : t('trophy.stadium_locked', { tier: sDef.tier }),
      description: t(sDef.lore),
      statusLabel: unlocked ? t('trophy.status_home') : t('trophy.status_unreached'),
      artId: sDef.artId,
      isDieCut: false,
      unlocked,
      accent: sDef.accent,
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
      subtitle: t('trophy.clip_sub', { season: clip.season, round: clip.round, tag: clip.tag, date: clip.clippedAt }),
      description:
        clip.section === 'golden_boy' && clip.leaderboardLines?.length
          ? clip.leaderboardLines.join('\n')
          : clip.body || clip.summary,
      statusLabel: t('trophy.status_clip'),
      artId: layers.bg,
      isDieCut: false,
      unlocked: true,
      accent: THEME.VERMILION,
    };
  }

  if (item.kind === 'chronicle') {
    const chron = league.getChronicles().find(c => c.id === item.id);
    if (!chron) return null;
    const unlocked = chron.status !== 'locked';
    return {
      kind: 'chronicle',
      id: chron.id,
      dateTag: chron.status === 'completed' ? t('trophy.chron_done') : t('trophy.chron_ch', { cur: chron.chapter, max: chron.maxChapters }),
      title: chron.title,
      shortTitle: chron.title,
      subtitle: unlocked ? `${chron.statSnapshot}${chron.memorableMoment ? ` · ${chron.memorableMoment}` : ''}` : t('trophy.chron_unlock', { sub: chron.subtitle }),
      description: chron.subtitle,
      statusLabel: chron.status === 'completed' ? t('trophy.chron_done') : unlocked ? t('trophy.chron_ongoing') : t('trophy.chron_locked'),
      artId: chron.artId as ArtAssetId,
      isDieCut: false,
      unlocked,
      accent: chron.status === 'completed' ? THEME.BRASS : THEME.LIME,
    };
  }

  if (item.kind === 'book') {
    const books = getAllTacticalBooksProgress(ast);
    const bk = books.find(b => b.key === item.id);
    if (!bk) return null;
    const artId = BOOK_SPINE_ART[bk.key] ?? 'book_spine_balanced';
    return {
      kind: 'book',
      id: bk.key,
      dateTag: bk.completed ? t('trophy.book_done_tag') : `${bk.pct}%`,
      title: t('trophy.book_title', { title: bk.title }),
      shortTitle: bk.shortTitle,
      subtitle: bk.completed
        ? t('trophy.book_sub_done', { total: bk.total })
        : t('trophy.book_sub_prog', { unlocked: bk.unlocked, total: bk.total, pct: bk.pct }),
      description: bk.completed
        ? t('trophy.book_desc_done', { title: bk.title })
        : t('trophy.book_desc_prog', { title: bk.title, rem: bk.remaining }),
      statusLabel: bk.completed ? t('trophy.status_gold_book') : `${bk.pct}%`,
      artId,
      isDieCut: false,
      unlocked: bk.completed,
      accent: bk.color,
    };
  }

  if (item.kind === 'seal') {
    const sealInfo = getMasterySealLevelInfo(ast);
    const artId: ArtAssetId =
      sealInfo.level >= 9
        ? 'seal_rank_lv9'
        : sealInfo.level >= 6
          ? 'seal_rank_lv6_8'
          : sealInfo.level >= 3
            ? 'seal_rank_lv3_5'
            : sealInfo.level >= 1
              ? 'seal_rank_lv1_2'
              : 'seal_rank_lv0';
    return {
      kind: 'seal',
      id: 'mastery_seal',
      dateTag: `Lv.${sealInfo.level}`,
      title: t('trophy.seal_title', { lv: sealInfo.level, max: sealInfo.maxLevel }),
      shortTitle: t('trophy.seal_short', { lv: sealInfo.level }),
      subtitle: t('trophy.seal_sub', { done: sealInfo.completedBooks, sum: sealInfo.currentSummary }),
      description: t('trophy.seal_desc', { sum: sealInfo.currentSummary, next: sealInfo.nextMilestoneLabel }),
      statusLabel: sealInfo.level >= 1 ? t('trophy.status_seal_lv', { lv: sealInfo.level }) : t('trophy.status_unawakened'),
      artId,
      isDieCut: true,
      unlocked: sealInfo.level >= 1,
      accent: THEME.GOLD_LIGHT,
    };
  }

  if (item.kind === 'fusion') {
    const fDef = V6_FUSION_MAP[item.id];
    if (!fDef) return null;
    const unlocked = ast.unlockedFusions.includes(fDef.id);
    const stName = tStyleName(fDef.style);
    const sysName = SYSTEM_LABELS[fDef.system]?.name ?? fDef.system;
    return {
      kind: 'fusion',
      id: fDef.id,
      dateTag: `${stName}×${sysName.slice(0, 3)}`,
      title: t('trophy.fusion_title', { name: fDef.name }),
      shortTitle: fDef.name,
      subtitle: unlocked ? t('trophy.fusion_sub_on', { style: stName, sys: sysName }) : t('trophy.fusion_sub_off', { style: stName, sys: sysName }),
      description: `${fDef.branchA.label}: ${fDef.branchA.desc} | ${fDef.branchB.label}: ${fDef.branchB.desc}`,
      statusLabel: unlocked ? t('trophy.status_wax_on') : t('trophy.status_wax_off'),
      artId: 'stamp_fusion_wax',
      isDieCut: true,
      unlocked,
      accent: STYLE_LABELS[fDef.style]?.color ?? THEME.BRASS,
    };
  }

  if (item.kind === 'trophy') {
    const def = TROPHY_CATALOG.find(tr => tr.id === item.id);
    if (!def) return null;
    const rec = hof.trophies?.[def.id];
    const unlocked = !!rec && rec.count > 0;
    const instList = rec?.instances ?? [];
    const inst = item.instanceId
      ? instList.find(x => x.instanceId === item.instanceId) ?? instList[0]
      : instList[instList.length - 1];
    const seasonNum = inst?.seasonNumber ?? rec?.lastSeason ?? rec?.firstSeason ?? 1;
    const realDate = inst?.obtainedAt ?? '';
    const clubLabel = inst?.clubName || rec?.clubName || getClubDisplayName(league.getUserClub());
    const dateTag = unlocked
      ? realDate
        ? `S${seasonNum} · ${formatShortRealDate(realDate)}`
        : t('trophy.trophy_won_tag', { season: seasonNum })
      : undefined;
    const datePart = realDate ? ` · ${realDate}` : '';
    const cntPart = rec && rec.count > 1 ? t('trophy.trophy_cnt_suffix', { n: rec.count }) : '';
    const subtitle = unlocked
      ? item.instanceId
        ? t('trophy.trophy_sub_inst', { club: clubLabel, season: seasonNum, date: datePart })
        : t('trophy.trophy_sub_cnt', { club: clubLabel, season: seasonNum, date: datePart, cnt: cntPart })
      : t('trophy.unlock_cond', { hint: t(def.unlockHint) });
    const noteText = inst?.note || rec?.note || rec?.bestNote;
    const loreText = t(def.lore);
    return {
      kind: 'trophy',
      id: def.id,
      instanceId: inst?.instanceId,
      dateTag,
      title: t(def.title),
      shortTitle: t(def.shortTitle),
      subtitle,
      description: unlocked && noteText ? `${noteText}. ${loreText}` : loreText,
      statusLabel: unlocked ? (item.instanceId ? t('trophy.status_s_inst', { season: seasonNum }) : t('trophy.status_won_cnt', { n: rec.count })) : t('trophy.status_vacant'),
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
    const rarLabel = rDef.rarity === 'mythic' ? t('trophy.rar_mythic') : rDef.rarity === 'gold' ? t('trophy.rar_gold') : t('trophy.rar_epic');
    const rarCol = rDef.rarity === 'mythic' ? THEME.VERMILION : rDef.rarity === 'gold' ? THEME.BRASS : THEME.VIOLET;
    return {
      kind: 'relic',
      id: item.id,
      title: rDef.name,
      shortTitle: rDef.name,
      subtitle: `${rarLabel}${equipped ? t('trophy.relic_eq', { lv }) : collected ? t('trophy.relic_col') : t('trophy.relic_locked')}`,
      description: getRelicDescAtLevel(item.id as V6RelicId, lv),
      statusLabel: equipped ? t('trophy.status_relic_lv', { lv }) : collected ? t('trophy.status_collected') : t('trophy.status_uncollected'),
      artId,
      isDieCut: true,
      unlocked: collected,
      accent: rarCol,
    };
  }

  if (item.kind === 'skill') {
    const sk = V6_ACTIVE_SKILL_MAP[item.id];
    if (sk) {
      const artId = getSkillAssetId(sk.id, sk.style, sk.tendency);
      const unlocked = ast.unlockedSkills.includes(sk.id);
      const equipped = ast.equippedSkills.includes(sk.id);
      const styleLabel = sk.style ? tStyleName(sk.style) : t('trophy.core_ult_label');
      const accent = sk.style ? STYLE_LABELS[sk.style]?.color ?? THEME.GOLD_LIGHT : THEME.GOLD_LIGHT;
      return {
        kind: 'skill',
        id: sk.id,
        title: sk.name,
        shortTitle: sk.name,
        subtitle: equipped
          ? t('trophy.sk_sub_eq', { style: styleLabel })
          : unlocked
            ? t('trophy.sk_sub_unl', { style: styleLabel })
            : t('trophy.sk_sub_lock', { style: styleLabel }),
        description: `${sk.situationLabel} · ${sk.powerLabel} | ${sk.branchA.label} / ${sk.branchB.label}`,
        statusLabel: equipped ? t('trophy.status_equipped') : unlocked ? t('trophy.status_lit') : t('trophy.status_unlit'),
        artId,
        isDieCut: true,
        unlocked,
        accent,
      };
    }

    const sDef = SKILL_STICKER_DEFS.find(s => s.id === item.id);
    if (!sDef) return null;
    const unlockedArtSet = new Set<ArtAssetId>();
    const equippedArtSet = new Set<ArtAssetId>();
    for (const vsk of V6_ACTIVE_SKILLS) {
      const aid = getSkillAssetId(vsk.id, vsk.style, vsk.tendency);
      if (ast.unlockedSkills.includes(vsk.id)) unlockedArtSet.add(aid);
      if (ast.equippedSkills.includes(vsk.id)) equippedArtSet.add(aid);
    }
    const equipped = equippedArtSet.has(sDef.artId);
    const unlocked = unlockedArtSet.has(sDef.artId);
    return {
      kind: 'skill',
      id: sDef.id,
      title: t(sDef.title),
      shortTitle: t(sDef.title),
      subtitle: equipped ? t('trophy.sk_fb_eq') : unlocked ? t('trophy.sk_fb_unl') : t('trophy.sk_fb_lock'),
      description: t(sDef.desc),
      statusLabel: equipped ? t('trophy.status_equipped') : unlocked ? t('trophy.status_lit') : t('trophy.status_unlit'),
      artId: sDef.artId,
      isDieCut: true,
      unlocked,
      accent: sDef.accent,
    };
  }

  if (item.kind === 'directive') {
    const def = V6_DIRECTIVE_MAP[item.id];
    if (!def) return null;
    const artId = getDirectiveAssetId({
      id: def.id,
      source: def.source,
      style: def.style,
      system: def.defenseSystem,
      tendency: def.tendency,
      zone: def.zone,
    });
    const unlocked = ast.unlockedDirectives.includes(def.id);
    const sourceLabel =
      def.source === 'fusion'
        ? t('trophy.dir_src_fusion')
        : def.source === 'formation'
          ? t('trophy.dir_src_form', { form: def.formation ?? '' })
          : t('trophy.dir_src_style', { style: def.style ? tStyleName(def.style) : '' });
    const accent = def.source === 'fusion'
      ? THEME.GOLD_HOT
      : def.style
        ? STYLE_LABELS[def.style]?.color ?? THEME.BRASS
        : THEME.BLUE_LIGHT;
    const riskPart = def.riskSummary && def.riskSummary !== '\u65e0' && def.riskSummary !== 'None' ? t('trophy.dir_risk', { risk: def.riskSummary }) : '';
    return {
      kind: 'directive',
      id: def.id,
      dateTag: `${def.tpCost}TP`,
      title: def.name,
      shortTitle: def.name,
      subtitle: unlocked ? t('trophy.dir_sub_unl', { src: sourceLabel, cost: def.tpCost }) : t('trophy.dir_sub_lock', { src: sourceLabel }),
      description: t('trophy.dir_desc', { gain: def.benefitSummary, risk: riskPart }),
      statusLabel: unlocked ? (def.source === 'fusion' ? t('trophy.status_ace') : t('trophy.status_lit')) : t('trophy.status_unlit'),
      artId,
      isDieCut: false,
      unlocked,
      accent,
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
      subtitle: unlocked ? t('trophy.ach_sub_on', { pts: ach.metaReward }) : t('trophy.ach_sub_off', { pts: ach.metaReward }),
      description: ach.desc,
      statusLabel: unlocked ? t('trophy.status_unlocked') : t('trophy.status_locked'),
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
      title: t(rw.title),
      shortTitle: t(rw.title),
      subtitle: t('trophy.rw_sub', { grp: t(rw.group) }),
      description: t(rw.desc),
      statusLabel: hasProgress ? t('trophy.status_in_binder') : t('trophy.status_journey'),
      artId: rw.artId,
      isDieCut: true,
      unlocked: hasProgress,
      accent: rw.accent,
    };
  }

  if (item.kind === 'infra') {
    const [brRaw, lvRaw] = item.id.split(':');
    const branch = brRaw as MetaBranch;
    const level = Math.max(1, Math.min(8, Number(lvRaw) || 1));
    const bDef = META_BRANCHES.find(b => b.id === branch);
    if (!bDef) return null;
    const curLv = league.getMetaLevels()[branch] ?? 0;
    const unlocked = curLv >= level;
    const desc = bDef.levelDescriptions[level - 1] ?? '';
    return {
      kind: 'infra',
      id: item.id,
      dateTag: `Lv.${level}`,
      title: `${bDef.name} Lv.${level}`,
      shortTitle: `${bDef.name} Lv.${level}`,
      subtitle: unlocked ? t('trophy.infra_sub', { lv: level }) : t('trophy.infra_lock', { name: bDef.name, lv: level }),
      description: desc,
      statusLabel: unlocked ? t('trophy.status_unlocked') : t('trophy.status_locked'),
      artId: 'trophy_bronze_wood',
      infraSticker: { branch, level },
      isDieCut: true,
      unlocked,
      accent: bDef.accent,
    };
  }

  return null;
}

type MainHall = 'trophies' | 'stickers' | 'career' | 'chronicles';
type DrawerTab = 'trophy' | 'ach' | 'infra' | 'relic' | 'study' | 'skill' | 'directive' | 'reward' | 'heritage' | 'clipping' | 'career' | 'chronicles';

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
  private drawerSwipeStartX: number | null = null;
  private drawerSwipeStartY = 0;
  private drawerSwiped = false;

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

  public onDrawerPointerDown(x: number, y: number): void {
    if (this.detailItem || this.expandModalOpen || !this.lastLeagueRef) return;
    if (this.drawerOpen && y >= THEME.H - 432) {
      this.drawerSwipeStartX = x;
      this.drawerSwipeStartY = y;
      this.drawerSwiped = false;
    }
  }

  public onPointerDown(x: number, y: number): void {
    if (this.detailItem || this.expandModalOpen || !this.lastLeagueRef) return;
    if (this.drawerOpen && y >= THEME.H - 432) {
      this.drawerSwipeStartX = x;
      this.drawerSwipeStartY = y;
      this.drawerSwiped = false;
      return;
    }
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
    if (this.drawerSwipeStartX !== null && this.drawerOpen && !this.drawerSwiped) {
      const dx = x - this.drawerSwipeStartX;
      const dy = y - this.drawerSwipeStartY;
      if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        this.drawerSwiped = true;
        const step = dx < 0 ? 1 : -1;
        if (this.drawerTab === 'career') {
          const totalPages = Math.max(1, Math.ceil(ACHIEVEMENTS.length / 6));
          this.achPage = Math.max(0, Math.min(totalPages - 1, this.achPage + step));
        } else if (this.drawerTab === 'chronicles') {
          const totalPages = this.lastLeagueRef ? Math.max(1, Math.ceil(this.lastLeagueRef.getChronicles().length / 3)) : 3;
          this.chronPage = Math.max(0, Math.min(totalPages - 1, this.chronPage + step));
        } else if (this.lastLeagueRef) {
          const totalPages = Math.max(1, Math.ceil(this.getDrawerCollectibles(this.lastLeagueRef, this.drawerTab).length / 10));
          this.page = Math.max(0, Math.min(totalPages - 1, this.page + step));
        }
        SoundEngine.playClick();
        return;
      }
    }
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
    this.drawerSwipeStartX = null;
    this.drawerSwiped = false;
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
    if (item.kind === 'stadium') return { w: 194, h: 138 };
    if (item.kind === 'chronicle') return { w: 186, h: 140 };
    if (item.kind === 'clipping') return { w: 190, h: 154 };
    if (item.kind === 'book') return { w: 102, h: 144 };
    if (item.kind === 'directive') return { w: 118, h: 134 };
    if (item.kind === 'seal' || item.kind === 'fusion') return { w: 116, h: 128 };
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

    const activeCat = league.getActiveHonorCategory();
    if (items.length < 9) {
      if (activeCat === 'infra') {
        const meta = league.getMetaLevels();
        for (const b of META_BRANCHES) {
          const curLv = meta[b.id] ?? 0;
          for (let lv = curLv; lv >= 1; lv--) {
            const id = `${b.id}:${lv}`;
            if (!hasKey('infra', id) && items.length < 12) {
              items.push({ kind: 'infra', id, x: 0.5, y: 0.5, scale: 0.96, rotDeg: 0, pinStyle: 'tape' });
            }
          }
        }
      } else if (activeCat === 'clipping') {
        for (const c of league.getNewspaperClippings()) {
          if (!hasKey('clipping', c.id) && items.length < 12) {
            items.push({ kind: 'clipping', id: c.id, x: 0.5, y: 0.5, scale: 1.0, rotDeg: 0, pinStyle: 'pin' });
          }
        }
      } else if (activeCat === 'skills') {
        for (const sk of V6_ACTIVE_SKILLS) {
          if (league.getV6Astrolabe().unlockedSkills.includes(sk.id) && !hasKey('skill', sk.id) && items.length < 12) {
            items.push({ kind: 'skill', id: sk.id, x: 0.5, y: 0.5, scale: 0.96, rotDeg: 0, pinStyle: 'tape' });
          }
        }
      } else if (activeCat === 'directives') {
        for (const d of V6_DIRECTIVES) {
          if (league.getV6Astrolabe().unlockedDirectives.includes(d.id) && !hasKey('directive', d.id) && items.length < 12) {
            items.push({ kind: 'directive', id: d.id, x: 0.5, y: 0.5, scale: 0.94, rotDeg: 0, pinStyle: 'pin' });
          }
        }
      } else {
        for (const tr of TROPHY_CATALOG) {
          const rec = hof.trophies?.[tr.id];
          if (!rec || rec.count <= 0) continue;
          const insts = rec.instances ?? [];
          if (insts.length > 0) {
            for (const inst of insts) {
              if (!hasKey('trophy', tr.id, inst.instanceId) && items.length < 12) {
                items.push({ kind: 'trophy', id: tr.id, instanceId: inst.instanceId, x: 0.5, y: 0.5, scale: 1.0, rotDeg: 0, pinStyle: 'pin' });
              }
            }
          } else if (!hasKey('trophy', tr.id) && items.length < 12) {
            items.push({ kind: 'trophy', id: tr.id, x: 0.5, y: 0.5, scale: 1.0, rotDeg: 0, pinStyle: 'pin' });
          }
        }
        for (const achId of hof.unlockedAchievements ?? []) {
          if (!hasKey('ach', achId) && items.length < 12) {
            items.push({ kind: 'ach', id: achId, x: 0.5, y: 0.5, scale: 0.94, rotDeg: 0, pinStyle: 'pin' });
          }
        }
        for (const rid of hof.collectedRelics ?? []) {
          if (!hasKey('relic', rid) && items.length < 12) {
            items.push({ kind: 'relic', id: rid, x: 0.5, y: 0.5, scale: 0.96, rotDeg: 0, pinStyle: 'tape' });
          }
        }
      }
    }

    const mode = this.layoutPresetIdx % 3;
    this.layoutPresetIdx += 1;
    const modeNames = [t('trophy.layout_0'), t('trophy.layout_1'), t('trophy.layout_2')];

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
    actions.onToast?.(t('trophy.toast_layout', { name: modeNames[mode] }), THEME.GOLD_LIGHT);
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
      kicker: t('trophy.kicker'),
      title: t('trophy.header_title'),
      club: hasRail ? league.getUserClub() : undefined,
      onBack: hasRail ? undefined : actions.onBack,
      badge: t('trophy.header_badge', {
        cur: boardsInfo.activeIndex + 1,
        total: boardsInfo.boards.length,
        items: board.items.length,
        funds: formatAmount(league.getClubFunds()),
      }),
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
      const tipText = t('trophy.board_tip');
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
      drawText(ctx, t('trophy.board_club_title', { club: getClubDisplayName(club) }), ix + 34, iy + 78, {
        size: 16,
        bold: true,
        italic: true,
        color: '#E5EFE8',
      });
      drawText(ctx, t('trophy.board_motto'), ix + 34, iy + 100, {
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
      drawText(ctx, t('trophy.empty_board_title', { name: activePage?.name ?? t('trophy.empty_board_fallback') }), ix + iw / 2, iy + ih * 0.46, {
        size: 20,
        bold: true,
        color: titleColor,
        align: 'center',
      });
      drawText(ctx, t('trophy.empty_board_sub'), ix + iw / 2, iy + ih * 0.46 + 32, {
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
    const activeCat = league.getActiveHonorCategory();
    const catInfo = league.getHonorCategoryBoards(activeCat);

    // 左侧：一键摆墙
    drawButton(ctx, hits, bx + 18, cy, 104, 30, t('trophy.btn_auto_layout'), () => {
      this.applyAutoLayout(league, actions);
    }, { variant: 'gold', fontSize: 12, icon: 'sparkle' });

    // 中间：6 大主题展馆页签（首面全部免费开放，主墙自由混搭，其余 5 馆按品类聚焦）
    const categories: Array<{ key: HonorBoardCategory; defaultDrawer: DrawerTab; w: number }> = [
      { key: 'main', defaultDrawer: 'trophy', w: 90 },
      { key: 'trophies', defaultDrawer: 'trophy', w: 94 },
      { key: 'infra', defaultDrawer: 'infra', w: 94 },
      { key: 'clipping', defaultDrawer: 'clipping', w: 88 },
      { key: 'skills', defaultDrawer: 'skill', w: 102 },
      { key: 'directives', defaultDrawer: 'directive', w: 90 },
    ];
    const tabGap = 6;
    const totalTabsW = categories.reduce((s, c) => s + c.w, 0) + (categories.length - 1) * tabGap;
    const centerLeft = bx + 132;
    const centerRight = right - (62 * 3 + 12) - 10;
    let cx = Math.max(centerLeft, Math.round((centerLeft + centerRight - totalTabsW) / 2));

    for (const cat of categories) {
      const isActive = activeCat === cat.key;
      const lbl = t(`trophy.cat_tab.${cat.key}`);
      drawButton(ctx, hits, cx, cy, cat.w, 30, lbl, () => {
        const res = league.switchHonorCategory(cat.key, 0);
        if (res.ok) {
          this.selectedKey = null;
          this.drawerTab = cat.defaultDrawer;
          this.page = 0;
          SoundEngine.playClick();
          actions.onSave?.();
        }
      }, { variant: isActive ? 'gold' : 'ghost', fontSize: 11.5 });
      cx += cat.w + tabGap;
    }

    // 右侧：3 种底板材质切换
    const themes: Array<{ key: HonorBoardTheme; label: string; w: number }> = [
      { key: 'chalkboard', label: t('trophy.theme.chalkboard'), w: 62 },
      { key: 'corkboard', label: t('trophy.theme.corkboard'), w: 62 },
      { key: 'newsprint', label: t('trophy.theme.newsprint'), w: 62 },
    ];
    let tx = right - (62 * 3 + 12);
    for (const th of themes) {
      drawButton(ctx, hits, tx, cy, th.w, 30, th.label, () => {
        league.setHonorBoardTheme(th.key);
        SoundEngine.playClick();
        actions.onSave?.();
      }, { variant: theme === th.key ? 'lime' : 'ghost', fontSize: 11.5 });
      tx += th.w + 6;
    }

    // 馆内副板条（黑板左上内框：展示当前馆的第1面/第2面... + 按类付费加建副板按钮）
    const subY = by + 56;
    let sx = bx + 20;
    const pageCount = Math.max(1, catInfo.pages.length);
    for (let si = 0; si < pageCount; si++) {
      const isSubAct = si === catInfo.activeSubIndex;
      drawButton(ctx, hits, sx, subY, 64, 24, t('trophy.sub_board', { n: si + 1 }), () => {
        if (si === catInfo.activeSubIndex) return;
        league.switchHonorCategory(activeCat, si);
        this.selectedKey = null;
        SoundEngine.playClick();
        actions.onSave?.();
      }, { variant: isSubAct ? 'lime' : 'ghost', fontSize: 11 });
      sx += 70;
    }
    if (catInfo.nextExpandCost !== null) {
      const cost = catInfo.nextExpandCost;
      const canAfford = league.getClubFunds() >= cost;
      drawButton(ctx, hits, sx, subY, 120, 24, t('trophy.btn_add_sub_board', { cost: formatAmount(cost) }), () => {
        const res = league.expandHonorCategoryBoard(activeCat);
        if (res.ok) {
          this.selectedKey = null;
          SoundEngine.playRewardChime();
          actions.onSave?.();
          actions.onToast?.(
            t('trophy.toast_sub_expanded', {
              cat: t(`trophy.cat_tab.${activeCat}`),
              n: catInfo.pages.length + 1,
              cost: formatAmount(cost),
            }),
            THEME.GOLD_LIGHT
          );
        } else {
          SoundEngine.playWarning();
          actions.onToast?.(res.reason || '', THEME.RED_LIGHT);
        }
      }, { variant: canAfford ? 'primary' : 'ghost', fontSize: 11 });
      sx += 126;
    }

    const missingHeritage = HERITAGE_CATALOG.some(h => !board.items.some(it => it.kind === 'heritage' && it.id === h.id));
    if (activeCat === 'main' && catInfo.activeSubIndex === 0 && missingHeritage) {
      drawButton(ctx, hits, sx, subY, 84, 24, t('trophy.btn_restore_her'), () => {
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
        actions.onToast?.(t('trophy.toast_restored_her'), THEME.GOLD_LIGHT);
      }, { variant: 'ghost', fontSize: 11 });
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
    } else if (item.kind === 'stadium') {
      drawRoundRect(ctx, -w / 2 + shadowOff, -h / 2 + shadowOff, w, h, 4, 'rgba(0, 0, 0, 0.40)');
      drawRoundRect(ctx, -w / 2, -h / 2, w, h, 4, '#F4ECD8', THEME.INK_LINE, 2);
      const img = AssetLoader.get(resolved.artId);
      const pw = w - 14;
      const ph = h - 34;
      if (img && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(-pw / 2, -h / 2 + 7, pw, ph, 2);
        ctx.clip();
        ctx.drawImage(img, -pw / 2, -h / 2 + 7, pw, ph);
        ctx.restore();
      }
      drawStamp(ctx, resolved.dateTag ?? t('trophy.stamp_home_fb'), w / 2 - 34, -h / 2 + 24, THEME.VERMILION, -8, 0.54);
      drawText(ctx, fitText(ctx, resolved.shortTitle, w - 14, 11.5, true, true), 0, h / 2 - 13, {
        size: 11.5,
        bold: true,
        color: THEME.PAPER_INK,
        align: 'center',
        rawSize: true,
      });
    } else if (item.kind === 'chronicle') {
      drawRoundRect(ctx, -w / 2 + shadowOff, -h / 2 + shadowOff, w, h, 4, 'rgba(0, 0, 0, 0.38)');
      drawRoundRect(ctx, -w / 2, -h / 2, w, h, 4, '#EFE6D2', THEME.INK_LINE, 2);
      const pw = w - 16;
      const ph = h - 38;
      const img = AssetLoader.get(resolved.artId);
      if (img && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(-pw / 2, -h / 2 + 8, pw, ph, 3);
        ctx.clip();
        ctx.drawImage(img, -pw / 2, -h / 2 + 8, pw, ph);
        ctx.restore();
      }
      drawStamp(ctx, resolved.statusLabel, w / 2 - 36, -h / 2 + 24, THEME.VERMILION, -10, 0.55);
      drawText(ctx, fitText(ctx, resolved.shortTitle, w - 14, 11.5, true, true), 0, h / 2 - 14, {
        size: 11.5,
        bold: true,
        color: THEME.PAPER_INK,
        align: 'center',
        rawSize: true,
      });
    } else if (item.kind === 'book') {
      drawRoundRect(ctx, -w / 2 + shadowOff, -h / 2 + shadowOff, w, h, 5, 'rgba(0, 0, 0, 0.42)');
      const img = AssetLoader.get(resolved.artId);
      if (img && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(-w / 2, -h / 2, w, h - 18, 4);
        ctx.clip();
        ctx.drawImage(img, -w / 2, -h / 2, w, h - 18);
        const overlay = resolved.unlocked ? AssetLoader.get('book_spine_gold_overlay') : null;
        if (overlay) {
          ctx.drawImage(overlay, -w / 2, -h / 2, w, h - 18);
        }
        ctx.restore();
      } else {
        drawRoundRect(ctx, -w / 2, -h / 2, w, h - 18, 4, '#23322A', THEME.BRASS, 2);
      }
      drawRoundRect(ctx, -w / 2 - 2, h / 2 - 20, w + 4, 20, 4, THEME.BRASS, THEME.INK_LINE, 1.5);
      drawText(ctx, fitText(ctx, resolved.shortTitle, w - 6, 11, true, true), 0, h / 2 - 10, {
        size: 11,
        bold: true,
        color: THEME.PAPER_INK,
        align: 'center',
        rawSize: true,
      });
    } else if (item.kind === 'directive') {
      drawRoundRect(ctx, -w / 2 + shadowOff, -h / 2 + shadowOff, w, h, 5, 'rgba(0, 0, 0, 0.36)');
      drawRoundRect(ctx, -w / 2, -h / 2, w, h, 5, '#13211B', resolved.accent, 2);
      const artSize = Math.min(w - 16, h - 32);
      const img = AssetLoader.get(resolved.artId);
      if (img && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(-artSize / 2, -h / 2 + 8, artSize, artSize, 4);
        ctx.clip();
        ctx.drawImage(img, -artSize / 2, -h / 2 + 8, artSize, artSize);
        ctx.restore();
      }
      drawText(ctx, fitText(ctx, resolved.shortTitle, w - 10, 11, true, true), 0, h / 2 - 12, {
        size: 11,
        bold: true,
        color: THEME.TX1,
        align: 'center',
        rawSize: true,
      });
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
      // 圣物 / 绝技 / 卡包 / 宗师印 / 融合火漆 / 基建进化模切贴纸
      const img = resolved.infraSticker
        ? AssetLoader.getInfraStickerImage(resolved.infraSticker.branch, resolved.infraSticker.level)
        : AssetLoader.get(resolved.artId);
      const artSize = Math.round(w * 0.90);
      if (img && typeof ctx.drawImage === 'function') {
        ctx.drawImage(img, -artSize / 2, -h / 2 + 4, artSize, artSize);
      } else {
        drawIcon(ctx, 'sparkle', 0, -8, 36, resolved.accent);
      }
      const tagW = Math.min(w + 6, 122);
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
        ctx.fillStyle = THEME.BRASS;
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
        drawText(ctx, t('trophy.her_poster_cap'), 0, y0 + h - 32, {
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
      drawText(ctx, t('trophy.her_1998_hdr'), 0, y0 + 14, {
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

      drawText(ctx, t('trophy.her_1998_hl'), 0, y0 + 36, {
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

      drawText(ctx, t('trophy.her_1998_quote'), 0, y0 + h - 18, {
        size: 10.5,
        italic: true,
        color: '#5C4A33',
        align: 'center',
      });

      drawStamp(ctx, t('trophy.her_1998_stamp'), x0 + w - 38, y0 + 60, '#A8382B', -12, 0.62);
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
    drawText(ctx, t('trophy.her_2006_l1'), 0, y0 + 54, { size: 12, bold: true, color: '#E8C670', align: 'center' });
    drawText(ctx, t('trophy.her_2006_l2'), 0, y0 + 73, { size: 10, color: '#D8C3A0', align: 'center' });

    // 旗尾金流苏
    ctx.fillStyle = '#C8A355';
    ctx.beginPath();
    ctx.arc(0, y0 + h - 21, 5, 0, Math.PI * 2);
    ctx.fill();

    // 右下角叠放的旧主场票根
    ctx.save();
    ctx.translate(16, h / 2 - 22);
    ctx.rotate(-7 * (Math.PI / 180));
    drawRoundRect(ctx, -54, -14, 108, 28, 3, '#EFE3C6', '#3A2E20', 1.5);
    drawText(ctx, fitText(ctx, t('trophy.her_2006_stub1'), 98, 9.5, true, true), 0, -3, { size: 9.5, bold: true, color: '#8B2E24', align: 'center', mono: true });
    drawText(ctx, fitText(ctx, t('trophy.her_2006_stub2'), 98, 9), 0, 8, { size: 9, color: '#3A2E20', align: 'center' });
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
    drawText(ctx, t('trophy.clip_hdr', { s: clip.season, r: clip.round }), 0, y0 + 14, {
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
      drawText(ctx, t('trophy.clip_u21_hdr'), 0, by + 9, {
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

    drawStamp(ctx, clip.tag.slice(0, 4) || t('trophy.clip_stamp_fb'), x0 + w - 34, y0 + 54, '#A8382B', -11, 0.56);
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
    const scaleLabel = it.scale < 0.92 ? t('trophy.scale_s') : it.scale > 1.12 ? t('trophy.scale_l') : t('trophy.scale_m');
    const pinLabel = it.pinStyle === 'pin' ? t('trophy.pin_pin') : it.pinStyle === 'tape' ? t('trophy.pin_tape') : t('trophy.pin_none');

    const btns: Array<{ label: string; w: number; variant?: 'gold' | 'ghost' | 'danger'; onClick: () => void }> = [
      {
        label: '↺',
        w: 42,
        onClick: () => {
          it.rotDeg = Math.max(-24, it.rotDeg - 6);
          SoundEngine.playClick();
          actions.onSave?.();
        },
      },
      {
        label: '↻',
        w: 42,
        onClick: () => {
          it.rotDeg = Math.min(24, it.rotDeg + 6);
          SoundEngine.playClick();
          actions.onSave?.();
        },
      },
      {
        label: t('trophy.btn_scale', { s: scaleLabel }),
        w: 60,
        onClick: () => {
          it.scale = it.scale < 0.92 ? 1.0 : it.scale < 1.12 ? 1.2 : 0.84;
          SoundEngine.playClick();
          actions.onSave?.();
        },
      },
      {
        label: pinLabel,
        w: 54,
        onClick: () => {
          it.pinStyle = it.pinStyle === 'pin' ? 'tape' : it.pinStyle === 'tape' ? 'none' : 'pin';
          SoundEngine.playClick();
          actions.onSave?.();
        },
      },
      {
        label: t('trophy.btn_top'),
        w: 50,
        onClick: () => {
          league.bringHonorBoardItemToFront(it.kind, it.id, it.instanceId);
          SoundEngine.playClick();
          actions.onSave?.();
        },
      },
      ...(hasMultiBoards
        ? [
            {
              label: t('trophy.btn_move_board'),
              w: 50,
              onClick: () => {
                const nextIdx = (boardsInfo.activeIndex + 1) % boardsInfo.boards.length;
                const res = league.moveHonorBoardItemToBoard(it.kind, it.id, nextIdx, it.instanceId);
                if (res.ok) {
                  this.selectedKey = null;
                  SoundEngine.playRewardChime();
                  actions.onSave?.();
                  actions.onToast?.(t('trophy.toast_moved', { board: res.targetBoardName ?? '' }), THEME.GOLD_LIGHT);
                } else {
                  SoundEngine.playWarning();
                  actions.onToast?.(res.reason ?? t('trophy.toast_move_fail'), THEME.VERMILION);
                }
              },
            },
          ]
        : []),
      {
        label: t('trophy.btn_dossier'),
        w: 54,
        variant: 'gold',
        onClick: () => {
          SoundEngine.playClick();
          this.detailItem = { kind: it.kind, id: it.id, instanceId: it.instanceId };
        },
      },
      {
        label: t('trophy.btn_put_away'),
        w: 54,
        variant: 'danger',
        onClick: () => {
          league.removeHonorBoardItem(it.kind, it.id, it.instanceId);
          this.selectedKey = null;
          SoundEngine.playClick();
          actions.onSave?.();
          actions.onToast?.(t('trophy.toast_stored'), THEME.TX2);
        },
      },
    ];

    const gap = 6;
    const barW = btns.reduce((acc, b) => acc + b.w, 0) + gap * (btns.length - 1) + 12;
    const barH = 42;
    const tx = Math.max(bx + 12, Math.min(bx + bw - barW - 12, Math.round(box.cx - barW / 2)));
    const preferAbove = box.cy - box.h / 2 - barH - 14;
    const ty = preferAbove >= by + 54 ? preferAbove : Math.min(by + bh - barH - 14, Math.round(box.cy + box.h / 2 + 12));

    drawRoundRect(ctx, tx + 3, ty + 3, barW, barH, 8, THEME.HARD_SHADOW);
    drawRoundRect(ctx, tx, ty, barW, barH, 8, '#16120D', THEME.BRASS, 2);

    let curX = tx + 6;
    for (const b of btns) {
      drawButton(ctx, hits, curX, ty + 4, b.w, 34, b.label, b.onClick, {
        variant: b.variant ?? 'ghost',
        fontSize: 12,
      });
      curX += b.w + gap;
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

    const toggleLabel = this.drawerOpen ? t('trophy.drawer_close') : t('trophy.drawer_open');
    drawButton(ctx, hits, x + 12, dy + 7, this.drawerOpen ? 124 : 168, 34, toggleLabel, () => {
      this.drawerOpen = !this.drawerOpen;
      if (this.drawerOpen) this.selectedKey = null;
      SoundEngine.playClick();
    }, { variant: this.drawerOpen ? 'ghost' : 'gold', fontSize: 12.5 });

    const clippingCount = league.getNewspaperClippings().length;
    const ast = league.getV6Astrolabe();
    const completedBooks = getAllTacticalBooksProgress(ast).filter(b => b.completed).length;

    if (!this.drawerOpen && this.drawerAnim < 0.2) {
      // 收起态：简洁状态总览 + 直达「生涯成就」「编年史」快捷入口
      const summary = t('trophy.drawer_summary', {
        tr: stats.unlockedTrophies,
        trMax: TROPHY_CATALOG.length,
        re: stats.collectedRelics,
        bk: completedBooks,
        sk: V6_ACTIVE_SKILLS.length,
        dr: V6_DIRECTIVES.length,
        cl: clippingCount,
      });
      drawText(ctx, summary, x + 194, dy + 24, {
        size: 12,
        bold: true,
        color: '#D8CEBC',
      });
      drawButton(ctx, hits, x + w - 310, dy + 7, 158, 34, t('trophy.btn_career_ach', { u: stats.unlockedAchCount, t: ACHIEVEMENTS.length }), () => {
        this.drawerTab = 'career';
        this.drawerOpen = true;
        this.selectedKey = null;
        SoundEngine.playClick();
      }, { variant: 'ghost', fontSize: 12, icon: 'star' });
      drawButton(ctx, hits, x + w - 146, dy + 7, 136, 34, t('trophy.btn_chronicles', { c: stats.completedChronCount, t: stats.totalChronicles }), () => {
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

    // 夹板分类标签栏：主墙展示全品类方便自由混搭；主题分馆默认聚焦本馆品类
    const activeCat = league.getActiveHonorCategory();
    const infraUnlockedCnt = META_BRANCHES.reduce((sum, b) => sum + Math.min(8, league.getMetaLevels()[b.id] ?? 0), 0);
    const allTabs: Array<{ key: DrawerTab; label: string; w: number; cats: HonorBoardCategory[] }> = [
      { key: 'trophy', label: t('trophy.tab.trophy', { u: stats.unlockedTrophies }), w: 78, cats: ['main', 'trophies'] },
      { key: 'ach', label: t('trophy.tab.ach', { u: stats.unlockedAchCount, t: ACHIEVEMENTS.length }), w: 78, cats: ['main', 'trophies'] },
      { key: 'relic', label: t('trophy.tab.relic', { u: stats.collectedRelics }), w: 76, cats: ['main', 'trophies'] },
      { key: 'infra', label: t('trophy.tab.infra', { u: infraUnlockedCnt }), w: 78, cats: ['main', 'infra'] },
      { key: 'heritage', label: t('trophy.tab.heritage', { n: HERITAGE_CATALOG.length + STADIUM_POSTCARDS.length }), w: 68, cats: ['main', 'trophies', 'infra'] },
      { key: 'clipping', label: t('trophy.tab.clipping', { n: clippingCount }), w: 68, cats: ['main', 'clipping'] },
      { key: 'study', label: t('trophy.tab.study', { u: completedBooks }), w: 72, cats: ['main', 'skills'] },
      { key: 'skill', label: t('trophy.tab.skill', { n: V6_ACTIVE_SKILLS.length }), w: 66, cats: ['main', 'skills'] },
      { key: 'directive', label: t('trophy.tab.directive', { n: V6_DIRECTIVES.length }), w: 72, cats: ['main', 'directives'] },
      { key: 'reward', label: t('trophy.tab.reward'), w: 64, cats: ['main', 'directives'] },
      { key: 'career', label: t('trophy.tab.career', { u: stats.unlockedAchCount, t: ACHIEVEMENTS.length }), w: 84, cats: ['main', 'trophies'] },
      { key: 'chronicles', label: t('trophy.tab.chronicles', { c: stats.completedChronCount, t: stats.totalChronicles }), w: 82, cats: ['main', 'clipping'] },
    ];
    const tabs = activeCat === 'main' ? allTabs : allTabs.filter(tb => tb.cats.includes(activeCat));
    if (!tabs.some(tb => tb.key === this.drawerTab) && tabs.length > 0 && this.drawerTab !== 'career' && this.drawerTab !== 'chronicles') {
      this.drawerTab = tabs[0].key;
    }
    let tx = x + 144;
    const maxTabX = x + w - 12;
    for (const tab of tabs) {
      if (tx + tab.w > maxTabX) break;
      drawButton(ctx, hits, tx, dy + 7, tab.w, 34, tab.label, () => {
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
      this.renderDrawerChroniclesTab(ctx, hits, league, bodyX, bodyY, bodyW, bodyH, actions);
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
      drawButton(ctx, hits, x + w - 134, dy + 7, 38, 34, '◀', () => {
        this.page = Math.max(0, this.page - 1);
      }, { variant: 'ghost', disabled: this.page <= 0, fontSize: 12 });
      drawText(ctx, IS_MOBILE ? t('trophy.page_swipe', { cur: this.page + 1, tot: totalPages }) : `${this.page + 1}/${totalPages}`, x + w - 72, dy + 24, {
        size: 12,
        bold: true,
        color: THEME.TX1,
        align: 'center',
        mono: true,
      });
      drawButton(ctx, hits, x + w - 48, dy + 7, 38, 34, '▶', () => {
        this.page = Math.min(totalPages - 1, this.page + 1);
      }, { variant: 'ghost', disabled: this.page >= totalPages - 1, fontSize: 12 });
    }

    if (items.length === 0 && this.drawerTab === 'clipping') {
      drawRoundRect(ctx, bodyX, bodyY, bodyW, bodyH, 8, '#141D19', THEME.BORDER, 1.5);
      drawText(ctx, t('trophy.clips_empty_title'), bodyX + bodyW / 2, bodyY + bodyH / 2 - 16, {
        size: 16,
        bold: true,
        color: THEME.GOLD_LIGHT,
        align: 'center',
      });
      drawText(
        ctx,
        t('trophy.clips_empty_desc'),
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
        const img = stItem.infraSticker
          ? AssetLoader.getInfraStickerImage(stItem.infraSticker.branch, stItem.infraSticker.level)
          : AssetLoader.get(stItem.artId) ?? (stItem.artId === 'poster_merina_debut' ? AssetLoader.get('portrait_linfeng') : null);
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
          if (stItem.kind === 'book' && stItem.unlocked) {
            const overlay = AssetLoader.get('book_spine_gold_overlay');
            if (overlay) ctx.drawImage(overlay, artX, artY, artSize, artSize);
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
              ? t('trophy.btn_pin_multi', { cur: placedCopies.length, tot: totalCopies })
              : t('trophy.btn_all_pinned', { cur: placedCopies.length, tot: totalCopies })
            : isOnBoard
              ? t('trophy.btn_pinned_remove')
              : t('trophy.btn_pin_plus');

        drawButton(
          ctx,
          hits,
          cx + 10,
          btnY,
          cellW - 20,
          28,
          btnLabel,
          () => {
            if (!canPlaceMore) {
              const target = placedCopies[placedCopies.length - 1];
              league.removeHonorBoardItem(stItem.kind, stItem.id, target?.instanceId);
              const remKey = boardItemKey(stItem.kind, stItem.id, target?.instanceId);
              if (this.selectedKey === remKey) this.selectedKey = null;
              SoundEngine.playClick();
              actions.onSave?.();
              actions.onToast?.(t('trophy.toast_removed_one', { title: stItem.shortTitle }), THEME.TX2);
            } else {
              const count = league.getHonorBoard().items.length;
              if (count >= 24) {
                SoundEngine.playWarning();
                actions.onToast?.(t('trophy.toast_board_full'), THEME.BRASS);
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
                pinStyle:
                  stItem.kind === 'relic' || stItem.kind === 'skill' || stItem.kind === 'seal' || stItem.kind === 'fusion'
                    ? 'tape'
                    : 'pin',
              });
              this.selectedKey = boardItemKey(stItem.kind, stItem.id, chosenInstId);
              this.drawerOpen = false;
              SoundEngine.playRewardChime();
              actions.onSave?.();
              actions.onBurst?.(this.lastBoardRect.x + slotX * this.lastBoardRect.w, this.lastBoardRect.y + slotY * this.lastBoardRect.h, THEME.GOLD_LIGHT);
              actions.onToast?.(
                chosenInstId && nextUnplacedInst
                  ? t('trophy.toast_pinned_inst', { title: stItem.shortTitle, s: nextUnplacedInst.seasonNumber })
                  : t('trophy.toast_pinned', { title: stItem.shortTitle }),
                THEME.GOLD_LIGHT
              );
            }
          },
          { variant: canPlaceMore ? 'primary' : 'ghost', fontSize: 11.5 }
        );
      } else {
        drawBadge(ctx, cx + 10, btnY + 2, cellW - 20, 22, t('trophy.status_locked'), '#141A17', THEME.TX3);
      }
    });
  }

  private getDrawerCollectibles(league: LeagueManager, tab: DrawerTab): ResolvedShowcaseItem[] {
    if (tab === 'trophy') {
      return TROPHY_CATALOG
        .map(tr => resolveShowcaseItem(league, { kind: 'trophy', id: tr.id }))
        .filter((x): x is ResolvedShowcaseItem => !!x);
    }
    if (tab === 'ach') {
      return ACHIEVEMENTS
        .map(a => resolveShowcaseItem(league, { kind: 'ach', id: a.id }))
        .filter((x): x is ResolvedShowcaseItem => !!x)
        .sort((a, b) => Number(b.unlocked) - Number(a.unlocked));
    }
    if (tab === 'infra') {
      const items: ResolvedShowcaseItem[] = [];
      for (const b of META_BRANCHES) {
        for (let lv = 1; lv <= 8; lv++) {
          const r = resolveShowcaseItem(league, { kind: 'infra', id: `${b.id}:${lv}` });
          if (r) items.push(r);
        }
      }
      return items.sort((a, b) => Number(b.unlocked) - Number(a.unlocked));
    }
    if (tab === 'relic') {
      return (Object.keys(V6_RELICS) as V6RelicId[])
        .map(id => resolveShowcaseItem(league, { kind: 'relic', id }))
        .filter((x): x is ResolvedShowcaseItem => !!x);
    }
    if (tab === 'study') {
      const books = getAllTacticalBooksProgress(league.getV6Astrolabe());
      return [
        resolveShowcaseItem(league, { kind: 'seal', id: 'mastery_seal' }),
        ...books.map(b => resolveShowcaseItem(league, { kind: 'book', id: b.key })),
        ...V6_FUSION_KEYSTONES.map(f => resolveShowcaseItem(league, { kind: 'fusion', id: f.id })),
      ].filter((x): x is ResolvedShowcaseItem => !!x);
    }
    if (tab === 'skill') {
      return V6_ACTIVE_SKILLS
        .map(sk => resolveShowcaseItem(league, { kind: 'skill', id: sk.id }))
        .filter((x): x is ResolvedShowcaseItem => !!x)
        .sort((a, b) => Number(b.unlocked) - Number(a.unlocked));
    }
    if (tab === 'directive') {
      const aceLabel = t('trophy.status_ace');
      return V6_DIRECTIVES
        .map(d => resolveShowcaseItem(league, { kind: 'directive', id: d.id }))
        .filter((x): x is ResolvedShowcaseItem => !!x)
        .sort((a, b) => {
          const aRoyal = a.statusLabel === aceLabel ? 1 : 0;
          const bRoyal = b.statusLabel === aceLabel ? 1 : 0;
          if (a.unlocked !== b.unlocked) return Number(b.unlocked) - Number(a.unlocked);
          return bRoyal - aRoyal;
        });
    }
    if (tab === 'heritage') {
      return [
        ...HERITAGE_CATALOG.map(h => resolveShowcaseItem(league, { kind: 'heritage', id: h.id })),
        ...STADIUM_POSTCARDS.map(s => resolveShowcaseItem(league, { kind: 'stadium', id: s.id })),
      ].filter((x): x is ResolvedShowcaseItem => !!x);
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
    drawText(ctx, getClubDisplayName(club), x + 68, y + 27, { size: 15, bold: true, color: THEME.GOLD_LIGHT });
    drawText(ctx, `S${st.seasonNumber} · ${tTierName(tierInfo.tier)}`, x + 68, y + 46, { size: 12, color: THEME.TX2 });

    const statsGrid: Array<[string, string]> = [
      [t('trophy.stat.seasons'), `${hof.seasonsPlayed}`],
      [t('trophy.stat.titles'), `${hof.championships}`],
      [t('trophy.stat.wins'), `${hof.totalWins}`],
      [t('trophy.stat.goals'), `${hof.totalGoals}`],
    ];
    const sw = Math.floor((lw - 38) / 2);
    statsGrid.forEach(([lb, val], i) => {
      const sx = x + 14 + (i % 2) * (sw + 10);
      const sy = y + 70 + Math.floor(i / 2) * 44;
      drawRoundRect(ctx, sx, sy, sw, 38, 6, '#1B2822', THEME.BORDER, 1.2);
      drawText(ctx, lb, sx + 10, sy + 19, { size: 11.5, color: THEME.TX2 });
      drawText(ctx, val, sx + sw - 10, sy + 19, { size: 16, bold: true, color: THEME.GOLD_LIGHT, align: 'right', mono: true });
    });

    drawText(ctx, t('trophy.career_records', { n: hof.records.length }), x + 14, y + 174, { size: 12.5, bold: true, color: THEME.GOLD_LIGHT });
    if (hof.records.length === 0) {
      drawWrappedText(
        ctx,
        t('trophy.career_empty'),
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
        drawText(ctx, t('trophy.rec_rank_pts', { rank: rec.finalRank, pts: rec.points }), x + lw - 24, ry + 16, { size: 12, bold: true, color: THEME.GOLD_LIGHT, align: 'right' });
        drawText(ctx, fitText(ctx, t('trophy.rec_gf_ga', { title: rec.storylineTitle || t('trophy.rec_story_fb'), gf: rec.gf, ga: rec.ga }), lw - 52, 11), x + 24, ry + 35, { size: 11, color: THEME.TX2 });
      });
    }

    // 右栏：24 项成就（每页 6 项，2×3）
    const rx = x + lw + 12;
    const rw = w - lw - 12;
    const perPage = 6;
    const totalPages = Math.max(1, Math.ceil(ACHIEVEMENTS.length / perPage));
    this.achPage = Math.max(0, Math.min(totalPages - 1, this.achPage));

    drawText(ctx, t('trophy.ach_header', { u: unlockedSet.size, t: ACHIEVEMENTS.length }), rx + 4, y + 16, { size: 14, bold: true, color: THEME.GOLD_LIGHT });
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
        drawButton(ctx, hits, ax + achW - 86, ay + 14, 76, 24, isOnBoard ? t('trophy.btn_on_board') : t('trophy.btn_pin_short'), () => {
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
        drawBadge(ctx, ax + achW - 76, ay + 14, 66, 20, unlocked ? t('trophy.status_unlocked') : `+${ach.metaReward}pt`, unlocked ? THEME.BRASS : '#0B1612', unlocked ? THEME.PAPER_INK : THEME.GOLD_LIGHT);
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
    h: number,
    actions: TrophyRoomActions
  ): void {
    const chronicles = league.getChronicles();
    const board = league.getHonorBoard();
    const onBoardSet = new Set(board.items.map(it => `${it.kind}:${it.id}`));
    const perPage = 3;
    const totalPages = Math.max(1, Math.ceil(chronicles.length / perPage));
    this.chronPage = Math.max(0, Math.min(totalPages - 1, this.chronPage));

    drawText(ctx, t('trophy.chron_header', { c: chronicles.filter(c => c.status === 'completed').length, t: chronicles.length }), x + 4, y + 14, {
      size: 14,
      bold: true,
      color: THEME.GOLD_LIGHT,
    });
    drawButton(ctx, hits, x + w - 128, y, 38, 32, '◀', () => {
      this.chronPage = Math.max(0, this.chronPage - 1);
    }, { variant: 'ghost', disabled: this.chronPage <= 0, fontSize: 12 });
    drawText(ctx, `${this.chronPage + 1}/${totalPages}`, x + w - 66, y + 16, { size: 12, bold: true, color: THEME.TX1, align: 'center', mono: true });
    drawButton(ctx, hits, x + w - 42, y, 38, 32, '▶', () => {
      this.chronPage = Math.min(totalPages - 1, this.chronPage + 1);
    }, { variant: 'ghost', disabled: this.chronPage >= totalPages - 1, fontSize: 12 });

    const slice = chronicles.slice(this.chronPage * perPage, this.chronPage * perPage + perPage);
    const cardH = Math.floor((h - 38 - 20) / 3);
    slice.forEach((c, idx) => {
      const cy = y + 36 + idx * (cardH + 10);
      const isDone = c.status === 'completed';
      const isActive = c.status === 'active';
      const isOnBoard = onBoardSet.has(`chronicle:${c.id}`);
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
      drawWrappedText(ctx, c.status === 'locked' ? t('trophy.chron_unlock', { sub: c.subtitle }) : c.subtitle, tx0, cy + 44, w - iw - 210, 17, {
        size: 12,
        color: isDone ? THEME.PAPER_MUTED : THEME.TX2,
        maxLines: 2,
      });
      if (c.status !== 'locked') {
        drawText(ctx, fitText(ctx, t('trophy.chron_prog', { snap: c.statSnapshot, mom: c.memorableMoment ? ` · ${c.memorableMoment}` : '' }), w - iw - 210, 11.5), tx0, cy + cardH - 18, {
          size: 11.5,
          color: isDone ? '#9A6B12' : THEME.LIME,
        });
      }
      drawStamp(
        ctx,
        isDone ? t('trophy.chron_done') : isActive ? t('trophy.chron_ch', { cur: c.chapter, max: c.maxChapters }) : t('trophy.chron_locked'),
        x + w - 58,
        cy + 28,
        isDone ? THEME.VERMILION : isActive ? '#15803D' : THEME.PAPER_MUTED,
        -7,
        0.72
      );
      if (c.status !== 'locked') {
        drawButton(ctx, hits, x + w - 116, cy + cardH - 36, 102, 28, isOnBoard ? t('trophy.btn_on_board') : t('trophy.btn_pin_plus'), () => {
          if (isOnBoard) {
            league.removeHonorBoardItem('chronicle', c.id);
            SoundEngine.playClick();
            actions.onSave?.();
          } else {
            const count = league.getHonorBoard().items.length;
            league.upsertHonorBoardItem({
              kind: 'chronicle',
              id: c.id,
              x: 0.30 + ((count * 0.16) % 0.45),
              y: 0.34 + ((count * 0.15) % 0.35),
              scale: 1.0,
              rotDeg: ((count % 5) - 2) * 2,
              pinStyle: 'pin',
            });
            this.selectedKey = boardItemKey('chronicle', c.id);
            this.drawerOpen = false;
            SoundEngine.playRewardChime();
            actions.onSave?.();
            actions.onToast?.(t('trophy.toast_chron_pinned', { title: c.title }), THEME.GOLD_LIGHT);
          }
        }, { variant: isOnBoard ? 'ghost' : 'primary', fontSize: 11.5 });
      }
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
        ? t('trophy.modal.heritage')
        : resolved.kind === 'stadium'
          ? t('trophy.modal.stadium')
          : resolved.kind === 'chronicle'
            ? t('trophy.modal.chronicle')
            : resolved.kind === 'book'
              ? t('trophy.modal.book')
              : resolved.kind === 'seal'
                ? t('trophy.modal.seal')
                : resolved.kind === 'fusion'
                  ? t('trophy.modal.fusion')
                  : resolved.kind === 'directive'
                    ? t('trophy.modal.directive')
                    : resolved.kind === 'clipping'
                      ? t('trophy.modal.clipping')
                      : resolved.kind === 'trophy'
                        ? t('trophy.modal.trophy')
                        : resolved.kind === 'relic'
                          ? t('trophy.modal.relic')
                          : resolved.kind === 'skill'
                            ? t('trophy.modal.skill')
                            : resolved.kind === 'ach'
                              ? t('trophy.modal.achievement')
                              : t('trophy.modal.reward');

    drawText(ctx, kindTitle, mx + 18, my + 16, { size: 13, bold: true, color: THEME.PAPER_INK, mono: true });
    drawButton(ctx, hits, mx + mw - 88, my + 40, 72, 36, t('common.close'), () => {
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
      const img = resolved.infraSticker
        ? AssetLoader.getInfraStickerImage(resolved.infraSticker.branch, resolved.infraSticker.level)
        : AssetLoader.get(resolved.artId);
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
      drawText(ctx, fitText(ctx, t('trophy.history_prefix', { hist: historyStr }), rw, 11.5, true, true), rx, my + mh - 84, {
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
            ? t('trophy.btn_pin_board_multi', { cur: placedSet.size, tot: trophyInsts.length })
            : t('trophy.btn_pin_board')
          : t('trophy.btn_unpin_board'),
        () => {
          if (!shouldPlace) {
            league.removeHonorBoardItem(resolved.kind, resolved.id, targetInstId);
            if (this.selectedKey === boardItemKey(resolved.kind, resolved.id, targetInstId)) this.selectedKey = null;
            SoundEngine.playClick();
            actions.onSave?.();
            actions.onToast?.(t('trophy.toast_unpinned', { title: resolved.shortTitle }), THEME.TX2);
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
            actions.onToast?.(t('trophy.toast_pinned', { title: resolved.shortTitle }), THEME.GOLD_LIGHT);
          }
        },
        { variant: shouldPlace ? 'primary' : 'ghost', fontSize: 13.5, icon: 'star' }
      );

      drawButton(ctx, hits, rx + 226, btnY, 136, 44, t('trophy.btn_polish'), () => {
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
        ? t('trophy.theme_full.corkboard')
        : boardsInfo.nextBoardDefaultTheme === 'newsprint'
          ? t('trophy.theme_full.newsprint')
          : t('trophy.theme_full.chalkboard');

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

    drawText(ctx, t('trophy.exp_header'), mx + 18, my + 16, {
      size: 13,
      bold: true,
      color: THEME.PAPER_INK,
      mono: true,
    });
    drawButton(ctx, hits, mx + mw - 84, my + 42, 68, 34, t('common.close'), () => {
      this.expandModalOpen = false;
      SoundEngine.playClick();
    }, { variant: 'ghost', fontSize: 12.5, icon: 'close' });

    drawText(ctx, t('trophy.exp_title', { name: boardsInfo.nextBoardName }), mx + 24, my + 62, {
      size: 21,
      bold: true,
      color: THEME.PAPER_INK,
    });
    drawWrappedText(
      ctx,
      t('trophy.exp_desc', { num: boardsInfo.boards.length + 1, theme: themeLabel }),
      mx + 24,
      my + 92,
      mw - 48,
      22,
      { size: 13.5, color: THEME.PAPER_MUTED, maxLines: 3 }
    );

    // 费用与余额对比条
    const boxY = my + 168;
    drawRoundRect(ctx, mx + 24, boxY, mw - 48, 56, 6, THEME.PAPER_WARM, THEME.INK_LINE, 1.8);
    drawText(ctx, t('trophy.exp_cost_label'), mx + 40, boxY + 18, { size: 12, color: THEME.PAPER_MUTED });
    drawText(ctx, formatAmount(cost), mx + 40, boxY + 40, {
      size: 18,
      bold: true,
      color: THEME.VERMILION,
      mono: true,
    });
    drawText(ctx, t('trophy.exp_funds_label'), mx + mw - 40, boxY + 18, {
      size: 12,
      color: THEME.PAPER_MUTED,
      align: 'right',
    });
    drawText(ctx, formatAmount(funds), mx + mw - 40, boxY + 40, {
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
      canAfford ? t('trophy.exp_btn_ok', { cost: formatAmount(cost) }) : t('trophy.exp_btn_short', { short: formatAmount(cost - funds) }),
      () => {
        const res = league.expandHonorBoard();
        if (!res.ok) {
          SoundEngine.playWarning();
          actions.onToast?.(res.reason ?? t('trophy.exp_fail'), THEME.VERMILION);
          return;
        }
        this.expandModalOpen = false;
        this.selectedKey = null;
        SoundEngine.playRewardChime();
        actions.onSave?.();
        actions.onBurst?.(mx + mw / 2, my + mh / 2, THEME.GOLD_LIGHT);
        actions.onToast?.(t('trophy.exp_ok_toast', { name: res.board?.name ?? '', cost: formatAmount(res.cost ?? 0) }), THEME.GOLD_LIGHT);
      },
      { variant: canAfford ? 'gold' : 'ghost', disabled: !canAfford, fontSize: 14, icon: 'sparkle' }
    );

    drawButton(ctx, hits, mx + 322, btnY, 174, 44, t('trophy.exp_btn_cancel'), () => {
      this.expandModalOpen = false;
      SoundEngine.playClick();
    }, { variant: 'ghost', fontSize: 14 });
  }
}
