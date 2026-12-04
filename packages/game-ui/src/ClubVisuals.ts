/**
 * 队徽与球衣 2.0 三层自由拼接矢量引擎（SVG 路径统一数据源 + Canvas 2D 高清渲染）
 * - 队徽 2.0：L1 盾形 (20款) × L2 底纹 (20款) × L3 图腾 (20款，含 4 款开源精修生物纹章) = 8,000 种组合，各层独立配色
 * - 球衣 2.0：L1 领口剪裁 (12款) × L2 球衣花纹 (20款) × L3 袖口饰纹 (20款) = 4,800 种组合，主/客场各层独立配色
 * - 100% 兼容旧存档与 Steam / Web / Android OTA / 微信小游戏
 */

import type {
  ClubCrestConfig,
  ClubKitConfig,
  ClubVisualConfig,
  CrestEmblemId,
  CrestPatternId,
  CrestShapeId,
  JerseyCollarId,
  JerseyPatternId,
  JerseyTrimId,
} from '../../core/src/types';
import { CREST_EMBLEM_DEFS, CREST_EMBLEM_IDS } from './CrestEmblemPaths';

export type {
  ClubCrestConfig,
  ClubKitConfig,
  ClubVisualConfig,
  CrestEmblemId,
  CrestPatternId,
  CrestShapeId,
  JerseyCollarId,
  JerseyPatternId,
  JerseyTrimId,
};
export { CREST_EMBLEM_DEFS, CREST_EMBLEM_IDS };

// 旧版 1.0 类型导出保持 100% 向后兼容
export type CrestShape = 'shield' | 'circle' | 'diamond' | 'hexagon';
export type CrestPattern = 'split' | 'stripe' | 'diagonal' | 'chevron';
export type CrestEmblem = 'star' | 'tower' | 'wing' | 'flame' | 'crown' | 'beacon' | 'gem' | 'bolt';
export type JerseyPattern = 'solid' | 'vertical' | 'hoops' | 'sash';

export interface ClubVisualStyle {
  shape: CrestShape;
  pattern: CrestPattern;
  emblem: CrestEmblem;
  jerseyPattern: JerseyPattern;
}

export interface CrestShapeDef {
  id: CrestShapeId;
  name: string;
  d: string;
  innerD?: string;
  hasDoubleRing?: boolean;
  hasLaurel?: boolean;
  hasCrownTop?: boolean;
  emblemOffsetY?: number;
  emblemScale?: number;
}

export interface CrestPatternDef {
  id: CrestPatternId;
  name: string;
  paths: string[];
}

export interface JerseyCollarDef {
  id: JerseyCollarId;
  name: string;
}

export interface JerseyPatternDef {
  id: JerseyPatternId;
  name: string;
  paths: string[];
}

export interface JerseyTrimDef {
  id: JerseyTrimId;
  name: string;
}

/** 复古编辑部足球纹章推荐色盘（高识别度、不刺眼） */
export const CLUB_VISUAL_PALETTE: ReadonlyArray<{ hex: string; name: string }> = [
  { hex: '#14382A', name: 'vis.col.forest' },
  { hex: '#B91C1C', name: 'vis.col.crimson' },
  { hex: '#1E3A8A', name: 'vis.col.royal' },
  { hex: '#0F172A', name: 'vis.col.ink' },
  { hex: '#D97706', name: 'vis.col.amber' },
  { hex: '#F4C430', name: 'vis.col.glory' },
  { hex: '#F5EFE0', name: 'vis.col.cream' },
  { hex: '#FFFFFF', name: 'vis.col.white' },
  { hex: '#7F1D1D', name: 'vis.col.claret' },
  { hex: '#0F766E', name: 'vis.col.teal' },
  { hex: '#0284C7', name: 'vis.col.sky' },
  { hex: '#4C1D95', name: 'vis.col.violet' },
  { hex: '#EA580C', name: 'vis.col.flame' },
  { hex: '#15803D', name: 'vis.col.emerald' },
  { hex: '#64748B', name: 'vis.col.steel' },
  { hex: '#CBD5E1', name: 'vis.col.silver' },
];

// ==================== L1: 20 款队徽盾形（0..100 坐标系） ====================

export const CREST_SHAPES: readonly CrestShapeDef[] = [
  {
    id: 'classic_shield',
    name: 'vis.shape.classic_shield',
    d: 'M14 10 H86 V52 C86 75 68 88 50 94 C32 88 14 75 14 52 Z',
    innerD: 'M20 16 H80 V51 C80 70 65 82 50 87 C35 82 20 70 20 51 Z',
  },
  {
    id: 'heater_shield',
    name: 'vis.shape.heater_shield',
    d: 'M16 8 H84 V44 C84 72 67 86 50 95 C33 86 16 72 16 44 Z',
    innerD: 'M22 14 H78 V44 C78 67 64 79 50 87 C36 79 22 67 22 44 Z',
  },
  {
    id: 'pointed_shield',
    name: 'vis.shape.pointed_shield',
    d: 'M16 14 L50 6 L84 14 V50 C84 74 66 87 50 95 C34 87 16 74 16 50 Z',
    innerD: 'M22 19 L50 12 L78 19 V50 C78 69 63 81 50 88 C37 81 22 69 22 50 Z',
  },
  {
    id: 'banner_shield',
    name: 'vis.shape.banner_shield',
    d: 'M16 8 H84 V70 L50 94 L16 70 Z',
    innerD: 'M22 14 H78 V67 L50 86 L22 67 Z',
  },
  {
    id: 'english_crest',
    name: 'vis.shape.english_crest',
    d: 'M14 14 Q32 6 50 14 Q68 6 86 14 V52 C86 74 68 88 50 94 C32 88 14 74 14 52 Z',
    innerD: 'M20 20 Q34 14 50 20 Q66 14 80 20 V52 C80 69 65 81 50 87 C35 81 20 69 20 52 Z',
    emblemOffsetY: 2,
  },
  {
    id: 'spanish_shield',
    name: 'vis.shape.spanish_shield',
    d: 'M14 10 H86 V56 A36 36 0 0 1 14 56 Z',
    innerD: 'M20 16 H80 V55 A30 30 0 0 1 20 55 Z',
  },
  {
    id: 'french_shield',
    name: 'vis.shape.french_shield',
    d: 'M14 10 H86 V64 C86 78 72 86 58 88 L50 95 L42 88 C28 86 14 78 14 64 Z',
    innerD: 'M20 16 H80 V63 C80 74 69 80 56 82 L50 88 L44 82 C31 80 20 74 20 63 Z',
  },
  {
    id: 'swiss_shield',
    name: 'vis.shape.swiss_shield',
    d: 'M18 10 H82 L86 20 V62 C86 78 70 88 50 93 C30 88 14 78 14 62 V20 Z',
    innerD: 'M23 16 H77 L80 23 V61 C80 73 67 82 50 86 C33 82 20 73 20 61 V23 Z',
  },
  {
    id: 'circle_seal',
    name: 'vis.shape.circle_seal',
    d: 'M50 6 A44 44 0 1 0 50 94 A44 44 0 1 0 50 6 Z',
    innerD: 'M50 13 A37 37 0 1 0 50 87 A37 37 0 1 0 50 13 Z',
    emblemScale: 0.92,
  },
  {
    id: 'double_ring',
    name: 'vis.shape.double_ring',
    d: 'M50 6 A44 44 0 1 0 50 94 A44 44 0 1 0 50 6 Z',
    innerD: 'M50 16 A34 34 0 1 0 50 84 A34 34 0 1 0 50 16 Z',
    hasDoubleRing: true,
    emblemScale: 0.84,
  },
  {
    id: 'laurel_circle',
    name: 'vis.shape.laurel_circle',
    d: 'M50 10 A40 40 0 1 0 50 90 A40 40 0 1 0 50 10 Z',
    innerD: 'M50 17 A33 33 0 1 0 50 83 A33 33 0 1 0 50 17 Z',
    hasLaurel: true,
    emblemScale: 0.82,
  },
  {
    id: 'oval_badge',
    name: 'vis.shape.oval_badge',
    d: 'M50 6 A34 44 0 1 0 50 94 A34 44 0 1 0 50 6 Z',
    innerD: 'M50 13 A28 37 0 1 0 50 87 A28 37 0 1 0 50 13 Z',
    emblemScale: 0.84,
  },
  {
    id: 'diamond_badge',
    name: 'vis.shape.diamond_badge',
    d: 'M50 6 L92 50 L50 94 L8 50 Z',
    innerD: 'M50 14 L84 50 L50 86 L16 50 Z',
    emblemScale: 0.78,
  },
  {
    id: 'tall_diamond',
    name: 'vis.shape.tall_diamond',
    d: 'M50 4 L86 50 L50 96 L14 50 Z',
    innerD: 'M50 13 L78 50 L50 87 L22 50 Z',
    emblemScale: 0.76,
  },
  {
    id: 'hexagon',
    name: 'vis.shape.hexagon',
    d: 'M50 6 L88 28 V72 L50 94 L12 72 V28 Z',
    innerD: 'M50 13 L82 32 V68 L50 87 L18 68 V32 Z',
    emblemScale: 0.88,
  },
  {
    id: 'octagon',
    name: 'vis.shape.octagon',
    d: 'M32 8 H68 L92 32 V68 L68 92 H32 L8 68 V32 Z',
    innerD: 'M35 14 H65 L86 35 V65 L65 86 H35 L14 65 V35 Z',
    emblemScale: 0.88,
  },
  {
    id: 'pentagon',
    name: 'vis.shape.pentagon',
    d: 'M50 6 L92 36 L76 90 H24 L8 36 Z',
    innerD: 'M50 14 L84 39 L71 84 H29 L16 39 Z',
    emblemOffsetY: 3,
    emblemScale: 0.82,
  },
  {
    id: 'ribbon_shield',
    name: 'vis.shape.ribbon_shield',
    d: 'M12 18 L22 8 H78 L88 18 L84 54 C84 74 68 88 50 94 C32 88 16 74 16 54 Z',
    innerD: 'M19 21 L26 14 H74 L81 21 L78 53 C78 69 65 81 50 87 C35 81 22 69 22 53 Z',
  },
  {
    id: 'crown_shield',
    name: 'vis.shape.crown_shield',
    d: 'M16 20 H84 V56 C84 76 68 88 50 95 C32 88 16 76 16 56 Z',
    innerD: 'M22 26 H78 V55 C78 71 65 82 50 88 C35 82 22 71 22 55 Z',
    hasCrownTop: true,
    emblemOffsetY: 6,
    emblemScale: 0.86,
  },
  {
    id: 'retro_crest',
    name: 'vis.shape.retro_crest',
    d: 'M16 12 Q50 22 84 12 L88 30 Q80 42 84 56 C82 76 66 88 50 95 C34 88 18 76 16 56 Q20 42 12 30 Z',
    innerD: 'M22 19 Q50 27 78 19 L81 31 Q74 42 78 55 C76 71 63 82 50 88 C37 82 24 71 22 55 Q26 42 19 31 Z',
    emblemOffsetY: 4,
    emblemScale: 0.86,
  },
];

export const CREST_SHAPE_MAP: Record<CrestShapeId, CrestShapeDef> = Object.fromEntries(
  CREST_SHAPES.map(s => [s.id, s])
) as Record<CrestShapeId, CrestShapeDef>;

// ==================== L2: 20 款队徽底纹（0..100 坐标系，裁剪在 L1 盾内） ====================

export const CREST_PATTERNS: readonly CrestPatternDef[] = [
  { id: 'solid', name: 'vis.cpat.solid', paths: [] },
  { id: 'split_v', name: 'vis.cpat.split_v', paths: ['M50 0 H100 V100 H50 Z'] },
  { id: 'split_h', name: 'vis.cpat.split_h', paths: ['M0 50 H100 V100 H0 Z'] },
  { id: 'quarters', name: 'vis.cpat.quarters', paths: ['M50 0 H100 V50 H50 Z', 'M0 50 H50 V100 H0 Z'] },
  { id: 'stripes_3', name: 'vis.cpat.stripes_3', paths: ['M20 0 H36 V100 H20 Z', 'M64 0 H80 V100 H64 Z'] },
  { id: 'stripes_5', name: 'vis.cpat.stripes_5', paths: ['M10 0 H22 V100 H10 Z', 'M34 0 H46 V100 H34 Z', 'M58 0 H70 V100 H58 Z', 'M82 0 H94 V100 H82 Z'] },
  { id: 'hoops_3', name: 'vis.cpat.hoops_3', paths: ['M0 22 H100 V38 H0 Z', 'M0 62 H100 V78 H0 Z'] },
  { id: 'hoops_5', name: 'vis.cpat.hoops_5', paths: ['M0 10 H100 V22 H0 Z', 'M0 34 H100 V46 H0 Z', 'M0 58 H100 V70 H0 Z', 'M0 82 H100 V94 H0 Z'] },
  { id: 'sash_right', name: 'vis.cpat.sash_right', paths: ['M-10 72 L72 -10 L102 20 L20 102 Z'] },
  { id: 'sash_left', name: 'vis.cpat.sash_left', paths: ['M-2 20 L28 -10 L110 72 L80 102 Z'] },
  { id: 'chevron_up', name: 'vis.cpat.chevron_up', paths: ['M0 64 L50 24 L100 64 V86 L50 46 L0 86 Z'] },
  { id: 'chevron_down', name: 'vis.cpat.chevron_down', paths: ['M0 26 L50 66 L100 26 V48 L50 88 L0 48 Z'] },
  { id: 'double_chevron', name: 'vis.cpat.double_chevron', paths: ['M0 18 L50 52 L100 18 V32 L50 66 L0 32 Z', 'M0 44 L50 78 L100 44 V58 L50 92 L0 58 Z'] },
  { id: 'cross', name: 'vis.cpat.cross', paths: ['M40 0 H60 V100 H40 Z', 'M0 40 H100 V60 H0 Z'] },
  { id: 'saltire', name: 'vis.cpat.saltire', paths: ['M-8 10 L10 -8 L108 90 L90 108 Z', 'M90 -8 L108 10 L10 108 L-8 90 Z'] },
  { id: 'center_pale', name: 'vis.cpat.center_pale', paths: ['M36 0 H64 V100 H36 Z'] },
  { id: 'center_fess', name: 'vis.cpat.center_fess', paths: ['M0 36 H100 V64 H0 Z'] },
  {
    id: 'sunburst',
    name: 'vis.cpat.sunburst',
    paths: [
      'M50 50 L36 0 H64 Z',
      'M50 50 L100 36 V64 Z',
      'M50 50 L64 100 H36 Z',
      'M50 50 L0 64 V36 Z',
      'M50 50 L85 0 L100 15 Z',
      'M50 50 L100 85 L85 100 Z',
      'M50 50 L15 100 L0 85 Z',
      'M50 50 L0 15 L15 0 Z',
    ],
  },
  {
    id: 'checker',
    name: 'vis.cpat.checker',
    paths: [
      'M0 0 H25 V25 H0 Z', 'M50 0 H75 V25 H50 Z',
      'M25 25 H50 V50 H25 Z', 'M75 25 H100 V50 H75 Z',
      'M0 50 H25 V75 H0 Z', 'M50 50 H75 V75 H50 Z',
      'M25 75 H50 V100 H25 Z', 'M75 75 H100 V100 H75 Z',
    ],
  },
  { id: 'chief_band', name: 'vis.cpat.chief_band', paths: ['M0 0 H100 V32 H0 Z'] },
];

export const CREST_PATTERN_MAP: Record<CrestPatternId, CrestPatternDef> = Object.fromEntries(
  CREST_PATTERNS.map(p => [p.id, p])
) as Record<CrestPatternId, CrestPatternDef>;

// ==================== 球衣 2.0：12 领口 × 20 花纹 × 20 饰纹 ====================

export const JERSEY_COLLARS: readonly JerseyCollarDef[] = [
  { id: 'crew', name: 'vis.collar.crew' },
  { id: 'vneck', name: 'vis.collar.vneck' },
  { id: 'polo', name: 'vis.collar.polo' },
  { id: 'mandarin', name: 'vis.collar.mandarin' },
  { id: 'raglan', name: 'vis.collar.raglan' },
  { id: 'retro_lace', name: 'vis.collar.retro_lace' },
  { id: 'y_collar', name: 'vis.collar.y_collar' },
  { id: 'split_v', name: 'vis.collar.split_v' },
  { id: 'broad_v', name: 'vis.collar.broad_v' },
  { id: 'contrast_crew', name: 'vis.collar.contrast_crew' },
  { id: 'henley', name: 'vis.collar.henley' },
  { id: 'overlap_v', name: 'vis.collar.overlap_v' },
];

// 球衣主体 0..100 坐标空间（躯干 x: 25..75, y: 12..92; 袖子外展至 x: 5..95）
const JERSEY_BODY_PATH =
  'M35 12 Q50 18 65 12 L80 18 L95 38 L83 50 L75 41 V92 H25 V41 L17 50 L5 38 L20 18 Z';

export const JERSEY_PATTERNS: readonly JerseyPatternDef[] = [
  { id: 'solid', name: 'vis.jpat.solid', paths: [] },
  { id: 'vertical_stripes', name: 'vis.jpat.vertical_stripes', paths: ['M28 0 H38 V100 H28 Z', 'M45 0 H55 V100 H45 Z', 'M62 0 H72 V100 H62 Z'] },
  { id: 'pinstripes', name: 'vis.jpat.pinstripes', paths: ['M30 0 H33 V100 H30 Z', 'M41 0 H44 V100 H41 Z', 'M56 0 H59 V100 H56 Z', 'M67 0 H70 V100 H67 Z'] },
  { id: 'center_stripe', name: 'vis.jpat.center_stripe', paths: ['M41 0 H59 V100 H41 Z'] },
  { id: 'hoops', name: 'vis.jpat.hoops', paths: ['M0 24 H100 V36 H0 Z', 'M0 48 H100 V60 H0 Z', 'M0 72 H100 V84 H0 Z'] },
  { id: 'thin_hoops', name: 'vis.jpat.thin_hoops', paths: ['M0 22 H100 V28 H0 Z', 'M0 36 H100 V42 H0 Z', 'M0 50 H100 V56 H0 Z', 'M0 64 H100 V70 H0 Z', 'M0 78 H100 V84 H0 Z'] },
  { id: 'chest_band', name: 'vis.jpat.chest_band', paths: ['M0 34 H100 V52 H0 Z'] },
  { id: 'sash_right', name: 'vis.jpat.sash_right', paths: ['M18 96 L64 8 L80 8 L34 96 Z'] },
  { id: 'sash_left', name: 'vis.jpat.sash_left', paths: ['M20 8 L36 8 L82 96 L66 96 Z'] },
  { id: 'half_split', name: 'vis.jpat.half_split', paths: ['M50 0 H100 V100 H50 Z'] },
  { id: 'quarters', name: 'vis.jpat.quarters', paths: ['M50 0 H100 V52 H50 Z', 'M0 52 H50 V100 H0 Z'] },
  { id: 'chevron', name: 'vis.jpat.chevron', paths: ['M18 28 L50 52 L82 28 V42 L50 66 L18 42 Z'] },
  { id: 'double_chevron', name: 'vis.jpat.double_chevron', paths: ['M18 22 L50 42 L82 22 V32 L50 52 L18 32 Z', 'M18 42 L50 62 L82 42 V52 L50 72 L18 52 Z'] },
  { id: 'v_yoke', name: 'vis.jpat.v_yoke', paths: ['M0 0 H100 V28 L50 48 L0 28 Z'] },
  { id: 'shoulder_yoke', name: 'vis.jpat.shoulder_yoke', paths: ['M0 0 H100 V31 H0 Z'] },
  {
    id: 'diamond_argyle',
    name: 'vis.jpat.diamond_argyle',
    paths: [
      'M50 22 L64 38 L50 54 L36 38 Z',
      'M50 54 L64 70 L50 86 L36 70 Z',
      'M26 38 L36 50 L26 62 L16 50 Z',
      'M74 38 L84 50 L74 62 L64 50 Z',
    ],
  },
  { id: 'diagonal_stripes', name: 'vis.jpat.diagonal_stripes', paths: ['M0 40 L40 0 H54 L0 54 Z', 'M0 72 L72 0 H86 L0 86 Z', 'M18 100 L100 18 V32 L32 100 Z'] },
  { id: 'gradient_fade', name: 'vis.jpat.gradient_fade', paths: ['M0 64 H100 V70 H0 Z', 'M0 74 H100 V82 H0 Z', 'M0 84 H100 V100 H0 Z'] },
  {
    id: 'checker_fade',
    name: 'vis.jpat.checker_fade',
    paths: [
      'M25 20 H37.5 V34 H25 Z', 'M50 20 H62.5 V34 H50 Z',
      'M37.5 34 H50 V48 H37.5 Z', 'M62.5 34 H75 V48 H62.5 Z',
      'M25 48 H37.5 V62 H25 Z', 'M50 48 H62.5 V62 H50 Z',
      'M37.5 62 H50 V76 H37.5 Z', 'M62.5 62 H75 V76 H62.5 Z',
      'M25 76 H37.5 V92 H25 Z', 'M50 76 H62.5 V92 H50 Z',
    ],
  },
  { id: 'side_panels', name: 'vis.jpat.side_panels', paths: ['M23 36 H32 V94 H23 Z', 'M68 36 H77 V94 H68 Z'] },
];

export const JERSEY_PATTERN_MAP: Record<JerseyPatternId, JerseyPatternDef> = Object.fromEntries(
  JERSEY_PATTERNS.map(p => [p.id, p])
) as Record<JerseyPatternId, JerseyPatternDef>;

export const JERSEY_TRIMS: readonly JerseyTrimDef[] = [
  { id: 'classic_cuff', name: 'vis.trim.classic_cuff' },
  { id: 'double_cuff', name: 'vis.trim.double_cuff' },
  { id: 'piping_clean', name: 'vis.trim.piping_clean' },
  { id: 'shoulder_stripes', name: 'vis.trim.shoulder_stripes' },
  { id: 'sponsor_bar', name: 'vis.trim.sponsor_bar' },
  { id: 'sponsor_crest', name: 'vis.trim.sponsor_crest' },
  { id: 'side_piping', name: 'vis.trim.side_piping' },
  { id: 'hem_band', name: 'vis.trim.hem_band' },
  { id: 'retro_shield_patch', name: 'vis.trim.retro_shield_patch' },
  { id: 'minimal_stitch', name: 'vis.trim.minimal_stitch' },
  { id: 'gold_piping', name: 'vis.trim.gold_piping' },
  { id: 'chevron_cuff', name: 'vis.trim.chevron_cuff' },
  { id: 'athletic_mesh', name: 'vis.trim.athletic_mesh' },
  { id: 'diagonal_cuff', name: 'vis.trim.diagonal_cuff' },
  { id: 'twin_chest_lines', name: 'vis.trim.twin_chest_lines' },
  { id: 'armband_accent', name: 'vis.trim.armband_accent' },
  { id: 'collar_placket', name: 'vis.trim.collar_placket' },
  { id: 'vintage_block', name: 'vis.trim.vintage_block' },
  { id: 'club_stripe_cuff', name: 'vis.trim.club_stripe_cuff' },
  { id: 'heritage_trim', name: 'vis.trim.heritage_trim' },
];

// ==================== 8 支内置默认俱乐部签名 2.0 视觉配置 ====================

const SIGNATURE_VISUALS: Record<string, {
  crest: Omit<ClubCrestConfig, 'baseColor' | 'patternColor' | 'frameColor' | 'emblemColor' | 'emblemAccentColor'>;
  home: Omit<ClubKitConfig, 'baseColor' | 'patternColor' | 'trimColor' | 'numberColor'>;
  away: Omit<ClubKitConfig, 'baseColor' | 'patternColor' | 'trimColor' | 'numberColor'>;
}> = {
  club_star: {
    crest: { shape: 'classic_shield', pattern: 'sash_right', emblem: 'star' },
    home: { collar: 'vneck', pattern: 'sash_right', trim: 'gold_piping' },
    away: { collar: 'crew', pattern: 'chest_band', trim: 'classic_cuff' },
  },
  club_iron: {
    crest: { shape: 'hexagon', pattern: 'split_v', emblem: 'bull' },
    home: { collar: 'mandarin', pattern: 'vertical_stripes', trim: 'double_cuff' },
    away: { collar: 'crew', pattern: 'side_panels', trim: 'side_piping' },
  },
  club_eagle: {
    crest: { shape: 'english_crest', pattern: 'chevron_down', emblem: 'eagle' },
    home: { collar: 'polo', pattern: 'v_yoke', trim: 'shoulder_stripes' },
    away: { collar: 'vneck', pattern: 'pinstripes', trim: 'classic_cuff' },
  },
  club_flame: {
    crest: { shape: 'pointed_shield', pattern: 'sunburst', emblem: 'dragon' },
    home: { collar: 'broad_v', pattern: 'hoops', trim: 'hem_band' },
    away: { collar: 'raglan', pattern: 'chevron', trim: 'diagonal_cuff' },
  },
  club_oak: {
    crest: { shape: 'laurel_circle', pattern: 'stripes_3', emblem: 'oak_leaf' },
    home: { collar: 'retro_lace', pattern: 'vertical_stripes', trim: 'heritage_trim' },
    away: { collar: 'polo', pattern: 'solid', trim: 'vintage_block' },
  },
  club_light: {
    crest: { shape: 'circle_seal', pattern: 'hoops_3', emblem: 'lighthouse' },
    home: { collar: 'contrast_crew', pattern: 'hoops', trim: 'twin_chest_lines' },
    away: { collar: 'y_collar', pattern: 'center_stripe', trim: 'piping_clean' },
  },
  club_jade: {
    crest: { shape: 'diamond_badge', pattern: 'quarters', emblem: 'horse' },
    home: { collar: 'overlap_v', pattern: 'sash_left', trim: 'club_stripe_cuff' },
    away: { collar: 'henley', pattern: 'diamond_argyle', trim: 'minimal_stitch' },
  },
  club_storm: {
    crest: { shape: 'retro_crest', pattern: 'saltire', emblem: 'bolt' },
    home: { collar: 'split_v', pattern: 'diagonal_stripes', trim: 'athletic_mesh' },
    away: { collar: 'crew', pattern: 'shoulder_yoke', trim: 'armband_accent' },
  },
};

function hashId(id?: string): number {
  const s = id || 'club_default';
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 根据主/副色智能生成高对比度的默认图腾与描边配色 */
export function deriveContrastAccent(hex: string): string {
  return isLightHex(hex) ? '#14221D' : '#F4C430';
}

export function darkenHex(hex: string, factor = 0.72): string {
  const [r, g, b] = parseHexRgb(hex);
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n * factor))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** 构造默认/确定性 2.0 完整视觉配置（兼容旧存档与所有 AI 俱乐部） */
export function buildDefaultClubVisuals(club: {
  id: string;
  primaryColor: string;
  secondaryColor: string;
  awayPrimaryColor?: string;
  awaySecondaryColor?: string;
}): ClubVisualConfig {
  const awayPrimary = club.awayPrimaryColor || (isLightHex(club.primaryColor) ? '#14221D' : '#F5EFE0');
  const awaySecondary = club.awaySecondaryColor || club.primaryColor;
  const sig = SIGNATURE_VISUALS[club.id];
  const emblemColor = isLightHex(club.primaryColor) && isLightHex(club.secondaryColor)
    ? '#14221D'
    : '#F8FAFC';
  const emblemAccent = colorDistance(club.secondaryColor, emblemColor) > 120
    ? club.secondaryColor
    : '#D4A843';

  if (sig) {
    return {
      crest: {
        ...sig.crest,
        baseColor: club.primaryColor,
        patternColor: club.secondaryColor,
        frameColor: isLightHex(club.secondaryColor) ? club.secondaryColor : '#E5C068',
        emblemColor,
        emblemAccentColor: emblemAccent,
      },
      homeKit: {
        ...sig.home,
        baseColor: club.primaryColor,
        patternColor: club.secondaryColor,
        trimColor: club.secondaryColor,
        numberColor: isLightHex(club.primaryColor) ? '#0F172A' : '#FFFFFF',
      },
      awayKit: {
        ...sig.away,
        baseColor: awayPrimary,
        patternColor: awaySecondary,
        trimColor: awaySecondary,
        numberColor: isLightHex(awayPrimary) ? '#0F172A' : '#FFFFFF',
      },
    };
  }

  const h = hashId(club.id);
  const shape = CREST_SHAPES[h % CREST_SHAPES.length].id;
  const pattern = CREST_PATTERNS[(h >>> 5) % CREST_PATTERNS.length].id;
  const emblem = CREST_EMBLEM_IDS[(h >>> 10) % CREST_EMBLEM_IDS.length];
  const homeCollar = JERSEY_COLLARS[(h >>> 15) % JERSEY_COLLARS.length].id;
  const homePattern = JERSEY_PATTERNS[(h >>> 19) % JERSEY_PATTERNS.length].id;
  const homeTrim = JERSEY_TRIMS[(h >>> 24) % JERSEY_TRIMS.length].id;
  const awayCollar = JERSEY_COLLARS[((h >>> 15) + 3) % JERSEY_COLLARS.length].id;
  const awayPattern = JERSEY_PATTERNS[((h >>> 19) + 5) % JERSEY_PATTERNS.length].id;
  const awayTrim = JERSEY_TRIMS[((h >>> 24) + 7) % JERSEY_TRIMS.length].id;

  return {
    crest: {
      shape,
      pattern,
      emblem,
      baseColor: club.primaryColor,
      patternColor: club.secondaryColor,
      frameColor: isLightHex(club.secondaryColor) ? club.secondaryColor : '#E5C068',
      emblemColor,
      emblemAccentColor: emblemAccent,
    },
    homeKit: {
      collar: homeCollar,
      pattern: homePattern,
      trim: homeTrim,
      baseColor: club.primaryColor,
      patternColor: club.secondaryColor,
      trimColor: club.secondaryColor,
      numberColor: isLightHex(club.primaryColor) ? '#0F172A' : '#FFFFFF',
    },
    awayKit: {
      collar: awayCollar,
      pattern: awayPattern,
      trim: awayTrim,
      baseColor: awayPrimary,
      patternColor: awaySecondary,
      trimColor: awaySecondary,
      numberColor: isLightHex(awayPrimary) ? '#0F172A' : '#FFFFFF',
    },
  };
}

export function resolveClubVisuals(club: {
  id: string;
  primaryColor: string;
  secondaryColor: string;
  awayPrimaryColor?: string;
  awaySecondaryColor?: string;
  visuals?: ClubVisualConfig;
}): ClubVisualConfig {
  if (club.visuals && club.visuals.crest && club.visuals.homeKit && club.visuals.awayKit) {
    return club.visuals;
  }
  return buildDefaultClubVisuals(club);
}

/** 随机生成一套高颜值协调配色的 2.0 视觉配置 */
export function randomizeClubVisuals(): ClubVisualConfig {
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
  const darkPool = ['#14382A', '#B91C1C', '#1E3A8A', '#0F172A', '#7F1D1D', '#0F766E', '#4C1D95', '#15803D', '#EA580C', '#0284C7'];
  const lightPool = ['#F4C430', '#F5EFE0', '#FFFFFF', '#CBD5E1', '#D97706', '#38BDF8'];
  const base = pick(darkPool);
  let pattern = pick(lightPool);
  if (colorDistance(base, pattern) < 160) pattern = '#F4C430';
  const frame = pick(['#F4C430', '#E5C068', '#F5EFE0', '#CBD5E1']);
  const awayBase = pick(['#F5EFE0', '#FFFFFF', '#0F172A', '#1E293B', '#F4C430']);
  const awayPattern = colorDistance(awayBase, base) > 150 ? base : '#B91C1C';

  return {
    crest: {
      shape: pick(CREST_SHAPES).id,
      pattern: pick(CREST_PATTERNS).id,
      emblem: pick(CREST_EMBLEM_IDS),
      baseColor: base,
      patternColor: pattern,
      frameColor: frame,
      emblemColor: '#F8FAFC',
      emblemAccentColor: pattern,
    },
    homeKit: {
      collar: pick(JERSEY_COLLARS).id,
      pattern: pick(JERSEY_PATTERNS).id,
      trim: pick(JERSEY_TRIMS).id,
      baseColor: base,
      patternColor: pattern,
      trimColor: frame,
      numberColor: isLightHex(base) ? '#0F172A' : '#FFFFFF',
    },
    awayKit: {
      collar: pick(JERSEY_COLLARS).id,
      pattern: pick(JERSEY_PATTERNS).id,
      trim: pick(JERSEY_TRIMS).id,
      baseColor: awayBase,
      patternColor: awayPattern,
      trimColor: awayPattern,
      numberColor: isLightHex(awayBase) ? '#0F172A' : '#FFFFFF',
    },
  };
}

/** 旧版 1.0 查询函数保留兼容 */
export function getClubVisualStyle(clubId: string): ClubVisualStyle {
  const h = hashId(clubId);
  const shapes: CrestShape[] = ['shield', 'circle', 'diamond', 'hexagon'];
  const patterns: CrestPattern[] = ['split', 'stripe', 'diagonal', 'chevron'];
  const emblems: CrestEmblem[] = ['star', 'tower', 'wing', 'flame', 'crown', 'beacon', 'gem', 'bolt'];
  const jPatterns: JerseyPattern[] = ['solid', 'vertical', 'hoops', 'sash'];
  return {
    shape: shapes[h % shapes.length],
    pattern: patterns[(h >> 3) % patterns.length],
    emblem: emblems[(h >> 6) % emblems.length],
    jerseyPattern: jPatterns[(h >> 9) % jPatterns.length],
  };
}

// ==================== Path2D 缓存（零 GC 高帧率渲染） ====================

const path2DCache = new Map<string, Path2D>();

function getPath2D(d: string): Path2D | null {
  if (typeof Path2D === 'undefined') return null;
  let cached = path2DCache.get(d);
  if (!cached) {
    cached = new Path2D(d);
    if (path2DCache.size > 400) path2DCache.clear();
    path2DCache.set(d, cached);
  }
  return cached;
}

function fillSvgPath(ctx: CanvasRenderingContext2D, d: string, fillRule: CanvasFillRule = 'nonzero'): void {
  const p = getPath2D(d);
  if (p) {
    ctx.fill(p, fillRule);
  }
}

function strokeSvgPath(ctx: CanvasRenderingContext2D, d: string): void {
  const p = getPath2D(d);
  if (p) {
    ctx.stroke(p);
  }
}

function clipSvgPath(ctx: CanvasRenderingContext2D, d: string): void {
  const p = getPath2D(d);
  if (p) {
    ctx.clip(p);
  }
}

// ==================== 队徽 2.0 Canvas 渲染 ====================

/**
 * 绘制队徽 2.0（支持传入 ClubCrestConfig 直接绘制）
 */
export function drawCrestConfig(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  crest: ClubCrestConfig
): void {
  const r = Math.max(6, radius);
  const shapeDef = CREST_SHAPE_MAP[crest.shape] ?? CREST_SHAPES[0];
  const patternDef = CREST_PATTERN_MAP[crest.pattern] ?? CREST_PATTERNS[0];
  const emblemDef = CREST_EMBLEM_DEFS[crest.emblem] ?? CREST_EMBLEM_DEFS.star;
  const s = (r * 2) / 100;

  ctx.save();
  ctx.translate(cx - r, cy - r);
  ctx.scale(s, s);

  // 1. 轻微纸面浮雕投影（中等/大尺寸）
  if (r >= 18) {
    ctx.save();
    ctx.translate(0, 2.2);
    ctx.fillStyle = 'rgba(8, 12, 18, 0.28)';
    fillSvgPath(ctx, shapeDef.d);
    ctx.restore();
  }

  // 1.5 外置桂冠 / 顶冠装饰
  if (shapeDef.hasLaurel && r >= 16) {
    ctx.save();
    ctx.strokeStyle = crest.frameColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(50, 50, 46, Math.PI * 0.65, Math.PI * 1.28);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(50, 50, 46, -Math.PI * 0.28, Math.PI * 0.35);
    ctx.stroke();
    ctx.restore();
  }
  if (shapeDef.hasCrownTop && r >= 14) {
    ctx.save();
    ctx.fillStyle = crest.frameColor;
    ctx.strokeStyle = '#141B22';
    ctx.lineWidth = 1.8;
    const crownD = 'M28 20 L24 7 L38 14 L50 4 L62 14 L76 7 L72 20 Z';
    fillSvgPath(ctx, crownD);
    strokeSvgPath(ctx, crownD);
    ctx.restore();
  }

  // 2. L1 盾形底色填充
  ctx.fillStyle = crest.baseColor;
  fillSvgPath(ctx, shapeDef.d);

  // 3. L2 纹章底纹（裁剪在 L1 盾形内）
  if (patternDef.paths.length > 0) {
    ctx.save();
    clipSvgPath(ctx, shapeDef.d);
    ctx.fillStyle = crest.patternColor;
    for (const pd of patternDef.paths) {
      fillSvgPath(ctx, pd);
    }
    ctx.restore();
  }

  // 3.5 内环 / 双环暗线增强层次（中大尺寸）
  if (r >= 18 && shapeDef.innerD) {
    ctx.save();
    if (shapeDef.hasDoubleRing) {
      ctx.strokeStyle = crest.frameColor;
      ctx.lineWidth = 2.6;
      strokeSvgPath(ctx, shapeDef.innerD);
    } else {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1.6;
      strokeSvgPath(ctx, shapeDef.innerD);
    }
    ctx.restore();
  }

  // 4. L3 核心图腾（支持精修开源双色生物路径 + 16 款纹章）
  const embScale = (shapeDef.emblemScale ?? 0.90) * 0.64;
  const embOffsetY = shapeDef.emblemOffsetY ?? 0;
  const primaryCol = crest.emblemColor || '#F8FAFC';
  const accentCol = crest.emblemAccentColor || darkenHex(primaryCol, 0.78);

  ctx.save();
  clipSvgPath(ctx, shapeDef.d);
  ctx.translate(50, 50 + embOffsetY);
  ctx.scale(embScale, embScale);
  ctx.translate(-50, -50);
  ctx.translate(emblemDef.tx, emblemDef.ty);
  ctx.scale(emblemDef.scale, emblemDef.scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for (const part of emblemDef.paths) {
    ctx.save();
    if (part.dx || part.dy) ctx.translate(part.dx ?? 0, part.dy ?? 0);
    if (part.opacity !== undefined) ctx.globalAlpha = part.opacity;
    ctx.fillStyle = part.channel === 'accent' ? accentCol : primaryCol;
    fillSvgPath(ctx, part.d, part.fillRule ?? 'nonzero');
    if (part.strokeWidth && r >= 12) {
      ctx.strokeStyle = '#141B22';
      ctx.lineWidth = part.strokeWidth;
      strokeSvgPath(ctx, part.d);
    }
    ctx.restore();
  }
  ctx.restore();

  // 5. L1 外框双层描边（外墨线 + 内金属色边）
  ctx.lineJoin = 'round';
  ctx.strokeStyle = crest.frameColor;
  ctx.lineWidth = r < 16 ? 5.2 : 4.2;
  strokeSvgPath(ctx, shapeDef.d);

  if (r >= 15) {
    ctx.strokeStyle = 'rgba(15, 23, 30, 0.72)';
    ctx.lineWidth = 1.4;
    strokeSvgPath(ctx, shapeDef.d);
  }

  ctx.restore();
}

/**
 * 绘制俱乐部程序化矢量队徽（向后兼容全部现有调用点）
 */
export function drawClubCrest(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  club: {
    id: string;
    primaryColor: string;
    secondaryColor: string;
    awayPrimaryColor?: string;
    awaySecondaryColor?: string;
    visuals?: ClubVisualConfig;
  }
): void {
  const visuals = resolveClubVisuals(club);
  drawCrestConfig(ctx, cx, cy, radius, visuals.crest);
}

// ==================== 球衣 2.0 Canvas 渲染 ====================

function drawJerseyCollar(
  ctx: CanvasRenderingContext2D,
  collar: JerseyCollarId,
  trimColor: string,
  baseColor: string
): void {
  const ink = '#141B22';
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (collar === 'vneck' || collar === 'broad_v' || collar === 'overlap_v') {
    const depth = collar === 'broad_v' ? 27 : 24;
    const w = collar === 'broad_v' ? 4.4 : 3.2;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(35, 12);
    ctx.lineTo(50, depth - 3);
    ctx.lineTo(65, 12);
    ctx.quadraticCurveTo(50, 15, 35, 12);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = trimColor;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(35, 12);
    ctx.lineTo(50, depth);
    ctx.lineTo(65, 12);
    ctx.stroke();

    if (collar === 'overlap_v') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(45, 20);
      ctx.lineTo(54, 24);
      ctx.stroke();
    }
  } else if (collar === 'polo') {
    // 复古翻领
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(37, 13);
    ctx.lineTo(50, 23);
    ctx.lineTo(63, 13);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = trimColor;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.4;
    // 左翻领
    ctx.beginPath();
    ctx.moveTo(35, 11);
    ctx.lineTo(50, 17);
    ctx.lineTo(43, 25);
    ctx.lineTo(31, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 右翻领
    ctx.beginPath();
    ctx.moveTo(65, 11);
    ctx.lineTo(50, 17);
    ctx.lineTo(57, 25);
    ctx.lineTo(69, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (collar === 'mandarin' || collar === 'henley') {
    ctx.fillStyle = trimColor;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(35, 10);
    ctx.quadraticCurveTo(50, 15, 65, 10);
    ctx.lineTo(64, 17);
    ctx.quadraticCurveTo(50, 22, 36, 17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (collar === 'henley') {
      ctx.fillStyle = trimColor;
      ctx.fillRect(48, 19, 4, 12);
      ctx.strokeRect(48, 19, 4, 12);
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(50, 23, 1, 0, Math.PI * 2);
      ctx.arc(50, 28, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (collar === 'retro_lace') {
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(35, 12);
    ctx.lineTo(50, 26);
    ctx.lineTo(65, 12);
    ctx.stroke();
    ctx.strokeStyle = '#F5EFE0';
    ctx.lineWidth = 1.5;
    for (const ly of [17, 21, 25]) {
      ctx.beginPath();
      ctx.moveTo(46, ly);
      ctx.lineTo(54, ly);
      ctx.stroke();
    }
  } else if (collar === 'y_collar' || collar === 'split_v') {
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(35, 12);
    ctx.lineTo(50, 22);
    ctx.lineTo(65, 12);
    ctx.moveTo(50, 22);
    ctx.lineTo(50, collar === 'y_collar' ? 31 : 27);
    ctx.stroke();
  } else if (collar === 'raglan') {
    // 插肩撞色袖
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(35, 12);
    ctx.quadraticCurveTo(50, 22, 65, 12);
    ctx.stroke();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(36, 15);
    ctx.lineTo(25, 41);
    ctx.moveTo(64, 15);
    ctx.lineTo(75, 41);
    ctx.stroke();
  } else {
    // crew / contrast_crew
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(36, 12);
    ctx.quadraticCurveTo(50, 19, 64, 12);
    ctx.quadraticCurveTo(50, 14, 36, 12);
    ctx.fill();

    ctx.strokeStyle = trimColor;
    ctx.lineWidth = collar === 'contrast_crew' ? 4.4 : 3.4;
    ctx.beginPath();
    ctx.moveTo(35, 12);
    ctx.quadraticCurveTo(50, 22, 65, 12);
    ctx.stroke();
    if (collar === 'contrast_crew') {
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(36, 12);
      ctx.quadraticCurveTo(50, 21.5, 64, 12);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawJerseyTrim(
  ctx: CanvasRenderingContext2D,
  trim: JerseyTrimId,
  trimColor: string,
  patternColor: string
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 左/右袖口基础坐标：左 (5,38)-(17,50)，右 (95,38)-(83,50)
  const drawCuffs = (color: string, width: number, offset = 0) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(6.5 + offset, 38.5 - offset * 0.6);
    ctx.lineTo(17.5 + offset, 49.5 - offset * 0.6);
    ctx.moveTo(93.5 - offset, 38.5 - offset * 0.6);
    ctx.lineTo(82.5 - offset, 49.5 - offset * 0.6);
    ctx.stroke();
  };

  switch (trim) {
    case 'double_cuff':
      drawCuffs(trimColor, 3.2, 0);
      drawCuffs(patternColor, 1.8, 3.6);
      break;
    case 'shoulder_stripes':
      ctx.strokeStyle = trimColor;
      ctx.lineWidth = 1.8;
      for (const off of [0, 3.4, 6.8]) {
        ctx.beginPath();
        ctx.moveTo(32 - off * 0.3, 14 + off * 0.5);
        ctx.lineTo(10 + off * 0.4, 34 + off * 0.5);
        ctx.moveTo(68 + off * 0.3, 14 + off * 0.5);
        ctx.lineTo(90 - off * 0.4, 34 + off * 0.5);
        ctx.stroke();
      }
      drawCuffs(trimColor, 2.4, 0);
      break;
    case 'sponsor_bar':
      ctx.fillStyle = trimColor;
      ctx.fillRect(30, 44, 40, 11);
      ctx.strokeStyle = '#141B22';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(30, 44, 40, 11);
      drawCuffs(trimColor, 2.6, 0);
      break;
    case 'sponsor_crest':
      ctx.fillStyle = trimColor;
      ctx.beginPath();
      ctx.arc(50, 49, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#141B22';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      drawCuffs(trimColor, 2.4, 0);
      break;
    case 'side_piping':
      ctx.strokeStyle = trimColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(27.5, 42);
      ctx.lineTo(27.5, 91);
      ctx.moveTo(72.5, 42);
      ctx.lineTo(72.5, 91);
      ctx.stroke();
      drawCuffs(trimColor, 2.2, 0);
      break;
    case 'hem_band':
      ctx.fillStyle = trimColor;
      ctx.fillRect(25, 84, 50, 8);
      drawCuffs(trimColor, 3.4, 0);
      break;
    case 'gold_piping':
      drawCuffs('#F4C430', 3.0, 0);
      ctx.strokeStyle = '#F4C430';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(25, 88);
      ctx.lineTo(75, 88);
      ctx.stroke();
      break;
    case 'twin_chest_lines':
      ctx.fillStyle = trimColor;
      ctx.fillRect(25, 36, 50, 3);
      ctx.fillRect(25, 42, 50, 3);
      drawCuffs(trimColor, 2.4, 0);
      break;
    case 'armband_accent':
      drawCuffs(trimColor, 2.6, 0);
      ctx.strokeStyle = '#F4C430';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(11, 32);
      ctx.lineTo(22, 43);
      ctx.stroke();
      break;
    case 'vintage_block':
      ctx.fillStyle = trimColor;
      ctx.fillRect(25, 86, 50, 6);
      drawCuffs(trimColor, 4.2, 0);
      break;
    case 'heritage_trim':
      drawCuffs(trimColor, 3.2, 0);
      drawCuffs('#F4C430', 1.4, 3.4);
      ctx.fillStyle = trimColor;
      ctx.fillRect(25, 86, 50, 3);
      ctx.fillStyle = '#F4C430';
      ctx.fillRect(25, 89.5, 50, 2);
      break;
    default:
      drawCuffs(trimColor, 3.0, 0);
      ctx.strokeStyle = trimColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(25, 89);
      ctx.lineTo(75, 89);
      ctx.stroke();
      break;
  }
  ctx.restore();
}

/**
 * 绘制球衣 2.0（支持传入 ClubKitConfig 与可选胸前迷你队徽）
 */
export function drawJerseyConfig(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  kit: ClubKitConfig,
  shirtNumber?: number,
  miniCrest?: ClubCrestConfig
): void {
  const s = Math.max(12, size);
  const scale = s / 100;
  const patternDef = JERSEY_PATTERN_MAP[kit.pattern] ?? JERSEY_PATTERNS[0];

  ctx.save();
  ctx.translate(cx - s * 0.5, cy - s * 0.5);
  ctx.scale(scale, scale);

  // 1. 轻微纸面阴影
  if (s >= 28) {
    ctx.save();
    ctx.translate(0, 2.6);
    ctx.fillStyle = 'rgba(8, 12, 18, 0.24)';
    fillSvgPath(ctx, JERSEY_BODY_PATH);
    ctx.restore();
  }

  // 2. 球衣主底色
  ctx.fillStyle = kit.baseColor;
  fillSvgPath(ctx, JERSEY_BODY_PATH);

  // 3. 裁剪在球衣轮廓内的 L2 花纹 + 插肩袖 + L3 饰纹 + 立体褶皱阴影
  ctx.save();
  clipSvgPath(ctx, JERSEY_BODY_PATH);

  if (kit.collar === 'raglan') {
    ctx.fillStyle = kit.patternColor;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(36, 15);
    ctx.lineTo(25, 41);
    ctx.lineTo(0, 56);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(100, 0);
    ctx.lineTo(64, 15);
    ctx.lineTo(75, 41);
    ctx.lineTo(100, 56);
    ctx.closePath();
    ctx.fill();
  }

  if (patternDef.paths.length > 0) {
    ctx.fillStyle = kit.patternColor;
    for (const pd of patternDef.paths) {
      fillSvgPath(ctx, pd);
    }
  }

  drawJerseyTrim(ctx, kit.trim, kit.trimColor, kit.patternColor);

  // 轻微布料两侧阴影（保持扁平插画质感）
  if (s >= 32) {
    const shadeGrad = ctx.createLinearGradient(25, 0, 75, 0);
    shadeGrad.addColorStop(0, 'rgba(0,0,0,0.16)');
    shadeGrad.addColorStop(0.18, 'rgba(0,0,0,0)');
    shadeGrad.addColorStop(0.82, 'rgba(0,0,0,0)');
    shadeGrad.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = shadeGrad;
    ctx.fillRect(0, 0, 100, 100);
  }

  // 4. L1 领口
  drawJerseyCollar(ctx, kit.collar, kit.trimColor, kit.baseColor);
  ctx.restore();

  // 5. 球衣外轮廓墨线（极深色球衣自动补一圈细微浅灰外缘，防止在深色卡片底吃边）
  ctx.lineJoin = 'round';
  if (!isLightHex(kit.baseColor) && colorDistance(kit.baseColor, '#0B1913') < 95 && s >= 44) {
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.42)';
    ctx.lineWidth = 3.2;
    strokeSvgPath(ctx, JERSEY_BODY_PATH);
  }
  ctx.strokeStyle = '#141B22';
  ctx.lineWidth = s < 24 ? 3.8 : 2.2;
  strokeSvgPath(ctx, JERSEY_BODY_PATH);

  // 6. 左胸迷你队徽（中大尺寸展示）
  if (miniCrest && s >= 52) {
    drawCrestConfig(ctx, 61, 33, 6.2, miniCrest);
  }

  // 7. 胸前/正面号码
  if (shirtNumber !== undefined) {
    const numStr = String(shirtNumber);
    const numSize = numStr.length >= 2 ? 28 : 31;
    const numY = 63;
    ctx.font = `900 ${numSize}px "Georgia", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const numCol = kit.numberColor || (isLightHex(kit.baseColor) ? '#0F172A' : '#FFFFFF');
    ctx.strokeStyle = isLightHex(numCol) ? 'rgba(15, 23, 30, 0.85)' : 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 4.6;
    ctx.strokeText(numStr, 50, numY);
    ctx.fillStyle = numCol;
    ctx.fillText(numStr, 50, numY);
  }

  ctx.restore();
}

/**
 * 绘制球衣矢量图标（100% 兼容旧调用点，并支持可选 kitMode: 'home' | 'away'）
 */
export function drawJerseyIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  club: {
    id: string;
    primaryColor: string;
    secondaryColor: string;
    awayPrimaryColor?: string;
    awaySecondaryColor?: string;
    visuals?: ClubVisualConfig;
  },
  shirtNumber?: number,
  kitMode?: 'home' | 'away'
): void {
  const visuals = resolveClubVisuals(club);
  let kit: ClubKitConfig;
  if (kitMode === 'away') {
    kit = visuals.awayKit;
  } else if (kitMode === 'home') {
    kit = visuals.homeKit;
  } else if (
    club.visuals &&
    club.primaryColor === club.visuals.awayKit.baseColor &&
    club.primaryColor !== club.visuals.homeKit.baseColor
  ) {
    kit = visuals.awayKit;
  } else {
    kit = visuals.homeKit;
  }
  drawJerseyConfig(ctx, cx, cy, size, kit, shirtNumber, size >= 52 ? visuals.crest : undefined);
}

// ==================== 独立 SVG 字符串导出器（与 Canvas 100% 同源） ====================

export function exportCrestSvg(crest: ClubCrestConfig, size = 120): string {
  const shapeDef = CREST_SHAPE_MAP[crest.shape] ?? CREST_SHAPES[0];
  const patternDef = CREST_PATTERN_MAP[crest.pattern] ?? CREST_PATTERNS[0];
  const emblemDef = CREST_EMBLEM_DEFS[crest.emblem] ?? CREST_EMBLEM_DEFS.star;
  const clipId = `crest_clip_${hashId(JSON.stringify(crest)).toString(36)}`;
  const primaryCol = crest.emblemColor || '#F8FAFC';
  const accentCol = crest.emblemAccentColor || darkenHex(primaryCol, 0.78);
  const embScale = (shapeDef.emblemScale ?? 0.90) * 0.64;
  const embOffsetY = shapeDef.emblemOffsetY ?? 0;

  const patternSvg = patternDef.paths
    .map(pd => `<path d="${pd}" fill="${crest.patternColor}"/>`)
    .join('');

  const emblemSvg = emblemDef.paths
    .map(part => {
      const col = part.channel === 'accent' ? accentCol : primaryCol;
      const tr = part.dx || part.dy ? ` transform="translate(${part.dx ?? 0},${part.dy ?? 0})"` : '';
      const op = part.opacity !== undefined ? ` opacity="${part.opacity}"` : '';
      const fr = part.fillRule ? ` fill-rule="${part.fillRule}"` : '';
      const sw = part.strokeWidth ? ` stroke="#141B22" stroke-width="${part.strokeWidth}" stroke-linejoin="round" stroke-linecap="round"` : '';
      return `<path d="${part.d}" fill="${col}"${tr}${op}${fr}${sw}/>`;
    })
    .join('');

  const crownSvg = shapeDef.hasCrownTop
    ? `<path d="M28 20 L24 7 L38 14 L50 4 L62 14 L76 7 L72 20 Z" fill="${crest.frameColor}" stroke="#141B22" stroke-width="1.8" stroke-linejoin="round"/>`
    : '';
  const innerSvg = shapeDef.innerD
    ? `<path d="${shapeDef.innerD}" fill="none" stroke="${shapeDef.hasDoubleRing ? crest.frameColor : 'rgba(255,255,255,0.24)'}" stroke-width="${shapeDef.hasDoubleRing ? 2.6 : 1.5}"/>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}">
  <defs><clipPath id="${clipId}"><path d="${shapeDef.d}"/></clipPath></defs>
  ${crownSvg}
  <path d="${shapeDef.d}" fill="${crest.baseColor}"/>
  <g clip-path="url(#${clipId})">
    ${patternSvg}
    ${innerSvg}
    <g transform="translate(50,${50 + embOffsetY}) scale(${embScale}) translate(-50,-50) translate(${emblemDef.tx},${emblemDef.ty}) scale(${emblemDef.scale})">
      ${emblemSvg}
    </g>
  </g>
  <path d="${shapeDef.d}" fill="none" stroke="${crest.frameColor}" stroke-width="4.2" stroke-linejoin="round"/>
  <path d="${shapeDef.d}" fill="none" stroke="rgba(15,23,30,0.72)" stroke-width="1.4" stroke-linejoin="round"/>
</svg>`;
}

export function exportJerseySvg(kit: ClubKitConfig, size = 140, shirtNumber?: number): string {
  const patternDef = JERSEY_PATTERN_MAP[kit.pattern] ?? JERSEY_PATTERNS[0];
  const clipId = `kit_clip_${hashId(JSON.stringify(kit)).toString(36)}`;
  const patternSvg = patternDef.paths
    .map(pd => `<path d="${pd}" fill="${kit.patternColor}"/>`)
    .join('');

  let collarSvg = `<path d="M35 12 Q50 22 65 12" fill="none" stroke="${kit.trimColor}" stroke-width="3.4" stroke-linecap="round"/>`;
  if (kit.collar === 'vneck' || kit.collar === 'broad_v' || kit.collar === 'overlap_v') {
    collarSvg = `<path d="M35 12 L50 24 L65 12" fill="none" stroke="${kit.trimColor}" stroke-width="3.6" stroke-linejoin="round"/>`;
  } else if (kit.collar === 'polo') {
    collarSvg = `<path d="M35 11 L50 17 L43 25 L31 18 Z M65 11 L50 17 L57 25 L69 18 Z" fill="${kit.trimColor}" stroke="#141B22" stroke-width="1.3" stroke-linejoin="round"/>`;
  } else if (kit.collar === 'retro_lace') {
    collarSvg = `<path d="M35 12 L50 26 L65 12" fill="none" stroke="${kit.trimColor}" stroke-width="3.0"/><path d="M46 17 H54 M46 21 H54 M46 25 H54" stroke="#F5EFE0" stroke-width="1.5"/>`;
  }

  const cuffSvg = `<path d="M6.5 38.5 L17.5 49.5 M93.5 38.5 L82.5 49.5" stroke="${kit.trimColor}" stroke-width="3.4" stroke-linecap="round"/>`;
  const hemSvg = kit.trim === 'hem_band' || kit.trim === 'vintage_block'
    ? `<rect x="25" y="85" width="50" height="7" fill="${kit.trimColor}"/>`
    : `<line x1="25" y1="89" x2="75" y2="89" stroke="${kit.trimColor}" stroke-width="2"/>`;
  const numCol = kit.numberColor || (isLightHex(kit.baseColor) ? '#0F172A' : '#FFFFFF');
  const numStroke = isLightHex(numCol) ? 'rgba(15,23,30,0.85)' : 'rgba(255,255,255,0.72)';
  const numSvg = shirtNumber !== undefined
    ? `<text x="50" y="67" text-anchor="middle" font-family="Georgia,monospace" font-weight="900" font-size="28" fill="${numCol}" stroke="${numStroke}" stroke-width="3.6" paint-order="stroke">${shirtNumber}</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}">
  <defs><clipPath id="${clipId}"><path d="${JERSEY_BODY_PATH}"/></clipPath></defs>
  <path d="${JERSEY_BODY_PATH}" fill="${kit.baseColor}"/>
  <g clip-path="url(#${clipId})">
    ${patternSvg}
    ${cuffSvg}
    ${hemSvg}
    ${collarSvg}
  </g>
  <path d="${JERSEY_BODY_PATH}" fill="none" stroke="#141B22" stroke-width="2.2" stroke-linejoin="round"/>
  ${numSvg}
</svg>`;
}

// ==================== 奖杯、球员剪影与撞色避让（保持完整导出） ====================

/**
 * 绘制程序化矢量冠军奖杯（用于赛季结算与历史荣誉室视觉焦点）
 */
export function drawTrophyIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  gold = '#FACC15',
  rim = '#D4A843'
): void {
  const s = Math.max(16, size);
  ctx.save();
  ctx.fillStyle = gold;
  ctx.strokeStyle = rim;
  ctx.lineWidth = Math.max(1.2, s * 0.05);
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.38, cy - s * 0.42);
  ctx.lineTo(cx + s * 0.38, cy - s * 0.42);
  ctx.quadraticCurveTo(cx + s * 0.34, cy + s * 0.1, cx + s * 0.1, cy + s * 0.16);
  ctx.lineTo(cx + s * 0.1, cy + s * 0.32);
  ctx.lineTo(cx + s * 0.28, cy + s * 0.42);
  ctx.lineTo(cx - s * 0.28, cy + s * 0.42);
  ctx.lineTo(cx - s * 0.1, cy + s * 0.32);
  ctx.lineTo(cx - s * 0.1, cy + s * 0.16);
  ctx.quadraticCurveTo(cx - s * 0.34, cy + s * 0.1, cx - s * 0.38, cy - s * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx - s * 0.38, cy - s * 0.22, s * 0.14, Math.PI * 0.5, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + s * 0.38, cy - s * 0.22, s * 0.14, -Math.PI * 0.5, Math.PI * 0.5);
  ctx.stroke();

  ctx.fillStyle = '#1E293B';
  ctx.fillRect(cx - s * 0.32, cy + s * 0.42, s * 0.64, s * 0.1);
  ctx.restore();
}

/**
 * 绘制球星卡位置半身剪影立绘（用于选秀星卡与 Re-Draft 卡面视觉焦点）
 */
export function drawPlayerSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  role: string,
  color = 'rgba(241, 245, 249, 0.14)'
): void {
  const s = Math.max(16, size);
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.24, s * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  if (role === 'GK') {
    ctx.moveTo(cx - s * 0.48, cy - s * 0.12);
    ctx.lineTo(cx - s * 0.22, cy - s * 0.04);
    ctx.lineTo(cx + s * 0.22, cy - s * 0.04);
    ctx.lineTo(cx + s * 0.48, cy - s * 0.12);
    ctx.lineTo(cx + s * 0.26, cy + s * 0.42);
    ctx.lineTo(cx - s * 0.26, cy + s * 0.42);
  } else {
    ctx.moveTo(cx - s * 0.34, cy + s * 0.42);
    ctx.quadraticCurveTo(cx - s * 0.32, cy - s * 0.02, cx, cy - s * 0.04);
    ctx.quadraticCurveTo(cx + s * 0.32, cy - s * 0.02, cx + s * 0.34, cy + s * 0.42);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = (hex || '#808080').replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [128, 128, 128];
}

export function isLightHex(hex: string): boolean {
  const [r, g, b] = parseHexRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 168;
}

export function colorDistance(hexA: string, hexB: string): number {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const rMean = (r1 + r2) / 2;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt((2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db);
}

/**
 * 比赛日主客队球衣撞色自动避让（优先使用客队预设客场球衣，撞色或接近草坪绿时自动兜底切换）
 */
export function resolveMatchKits(
  home: { primaryColor: string; secondaryColor: string },
  away: { primaryColor: string; secondaryColor: string; awayPrimaryColor?: string; awaySecondaryColor?: string }
): {
  homeKit: { primary: string; secondary: string };
  awayKit: { primary: string; secondary: string };
  awaySwapped: boolean;
} {
  const homeKit = { primary: home.primaryColor, secondary: home.secondaryColor };
  const PITCH_GREEN = '#1A5C2E';

  const clashesWithHome = colorDistance(homeKit.primary, away.primaryColor) < 195;
  const clashesWithPitch = colorDistance(away.primaryColor, PITCH_GREEN) < 115;
  if (!clashesWithHome && !clashesWithPitch) {
    return { homeKit, awayKit: { primary: away.primaryColor, secondary: away.secondaryColor }, awaySwapped: false };
  }

  if (
    away.awayPrimaryColor &&
    colorDistance(away.awayPrimaryColor, homeKit.primary) >= 175 &&
    colorDistance(away.awayPrimaryColor, PITCH_GREEN) >= 115
  ) {
    return {
      homeKit,
      awayKit: {
        primary: away.awayPrimaryColor,
        secondary: away.awaySecondaryColor || away.primaryColor,
      },
      awaySwapped: true,
    };
  }

  const candidates: Array<{ primary: string; secondary: string; minHomeDist: number }> = [
    { primary: away.secondaryColor, secondary: away.primaryColor, minHomeDist: 195 },
    { primary: '#F8FAFC', secondary: away.primaryColor, minHomeDist: 180 },
    { primary: '#38BDF8', secondary: '#0F172A', minHomeDist: 195 },
    { primary: '#FACC15', secondary: '#0F172A', minHomeDist: 195 },
    { primary: '#1E293B', secondary: '#F8FAFC', minHomeDist: 195 },
  ];

  for (const cand of candidates) {
    if (
      colorDistance(cand.primary, homeKit.primary) >= cand.minHomeDist &&
      colorDistance(cand.primary, PITCH_GREEN) >= 120
    ) {
      return { homeKit, awayKit: { primary: cand.primary, secondary: cand.secondary }, awaySwapped: true };
    }
  }

  let best = candidates[1];
  let bestDist = -1;
  for (const cand of candidates) {
    const d = colorDistance(cand.primary, homeKit.primary);
    if (d > bestDist) {
      bestDist = d;
      best = cand;
    }
  }
  return { homeKit, awayKit: { primary: best.primary, secondary: best.secondary }, awaySwapped: true };
}
