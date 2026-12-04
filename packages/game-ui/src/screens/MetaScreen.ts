/**
 * V6 局外养成中枢（主教练战术书房 · 主次分明精装大书版）：
 * - 清晰的三层视觉主次（主角 = 中央精装摊开战术大书，占比 >65%）：
 *   1) 主视觉核心（左中 816×466）：实体精装摊开战术大书——流派色硬壳皮质封面包边、奶白书页厚度层叠、中缝立体折痕阴影 + 100% 不透明绿格手稿纸，内部为纯手绘粉笔/剪报升级树；
 *   2) 顶部辅助带（高 72px）：左侧 9 本零文字遮罩精装书架（进度条嵌于木托，抽出书本以流派丝带直连大书）+ 右上角独立「宗师印」桌面铜牌；
 *   3) 右侧伴读笔记（336×466，与大书等高不抢戏）：去卡片化《主教练笔记》，仅承载当前手稿进度、双书奇点与点选节点的批注研习；
 *   4) 底部极简出战条（高 84px，横贯全宽）：横向紧凑 3+1 手牌与 F1~F4 绝技迷你卡槽，把垂直空间彻底还给中央大书。
 */

import { isCJKLocale, t, tStyleName } from '../../../core/src/i18n';
import { LeagueManager } from '../../../core/src/LeagueManager';
import {
  canUnlockV6Node,
  getAligned12OClock,
  getAlignedFusions,
  getCrossStyleAllowance,
  getDirectiveRiskDisplaySegments,
  getAllTacticalBooksProgress,
  getMasterySealLevelInfo,
  getTacticalBookProgress,
  getV6NodePrerequisites,
  isDirectiveAllowedInExclusiveSlots,
  isSkillAllowedInExclusiveSlots,
  STYLE_LABELS,
  STYLE_ORIGIN_PASSIVE,
  SYSTEM_FORMATIONS,
  SYSTEM_LABELS,
  V6_ACTIVE_SKILL_MAP,
  V6_ACTIVE_SKILLS,
  V6_ALL_PASSIVES,
  V6_DIRECTIVE_MAP,
  V6_DIRECTIVES,
  V6_FUSION_MAP,
  V6_MASTERY_SEAL_MAP,
  V6_PASSIVE_MAP,
  V6_SEGMENTS,
  V6_STYLE_PASSIVES,
  V6_SYSTEM_PASSIVES,
  type TacticalBookRef,
  type V6AstrolabeState,
  type V6CheckpointKey,
  type V6DirectiveDef,
  type V6PassiveDef,
  type V6SatelliteKey,
} from '../../../core/src/v6';
import { DefenseSystem, FormationName, TacticalStyle } from '../../../engine/src/types';
import { ArtAssetId, AssetLoader, getDirectiveAssetId, getSkillAssetId } from '../AssetLoader';
import { renderSkillSlot } from '../components/SkillSlotView';
import { renderDirectiveCardSlot } from '../components/DirectiveCardView';
import {
  drawBroadcastHeader,
  drawButton,
  drawNavRail,
  drawPrintCard,
  drawRoundRect,
  drawStamp,
  drawStrikeTextSegments,
  drawWrappedText,
  fitText,
  fitTextWithShrink,
  HitRegistry,
  NavRailTab,
  wrapTextLines,
} from '../CanvasKit';
import { SoundEngine } from '../SoundEngine';
import { IS_MOBILE, THEME, VIEWPORT } from '../Theme';
import { TutorialAnchors } from '../TutorialOverlay';
import { drawIcon, SkillGlyphKind } from '../VectorIcons';

const HAND_FONT = '"STKaiti", "KaiTi", "Kaiti SC", "Songti SC", "Georgia", serif';
const INK_DARK = '#1F2421';
const INK_MUTED = '#57534E';
const INK_RED = '#B91C1C';
const INK_GREEN = '#166534';
const CHALK_WHITE = '#F5EFE2';
const CHALK_MUTED = 'rgba(245, 239, 226, 0.50)';
const CHALK_WARM = '#F3D27A';

const STYLE_GLYPH: Record<TacticalStyle, SkillGlyphKind> = {
  tiki_taka: 'tiki',
  gegenpress: 'press',
  wing_play: 'wing',
  counter: 'counter',
  park_bus: 'bus',
  balanced: 'balanced',
};

const SYSTEM_GLYPH: Record<DefenseSystem, SkillGlyphKind> = {
  '4-back': 'sys_4back',
  '3-back': 'sys_3back',
  '5-back': 'sys_5back',
};

function getSealRankAssetId(level: number): ArtAssetId {
  if (level >= 9) return 'seal_rank_lv9';
  if (level >= 6) return 'seal_rank_lv6_8';
  if (level >= 3) return 'seal_rank_lv3_5';
  if (level >= 1) return 'seal_rank_lv1_2';
  return 'seal_rank_lv0';
}

function getBookSpineAssetId(book: TacticalBookRef): ArtAssetId {
  if (book.kind === 'style') {
    switch (book.style) {
      case 'tiki_taka': return 'book_spine_tiki_taka';
      case 'gegenpress': return 'book_spine_gegenpress';
      case 'wing_play': return 'book_spine_wing_play';
      case 'counter': return 'book_spine_counter';
      case 'park_bus': return 'book_spine_park_bus';
      case 'balanced': default: return 'book_spine_balanced';
    }
  }
  switch (book.system) {
    case '3-back': return 'book_spine_3back';
    case '5-back': return 'book_spine_5back';
    case '4-back': default: return 'book_spine_4back';
  }
}

function getBookCoverLeatherColor(book: TacticalBookRef, completed: boolean): { outer: string; inner: string; accent: string } {
  if (completed) return { outer: '#6E4E16', inner: '#4A340E', accent: '#E8C468' };
  if (book.kind === 'style') {
    switch (book.style) {
      case 'tiki_taka': return { outer: '#144B5A', inner: '#0D333E', accent: '#5BB6C9' };
      case 'gegenpress': return { outer: '#6B1F1F', inner: '#481313', accent: '#E06C65' };
      case 'wing_play': return { outer: '#6A441A', inner: '#472D10', accent: '#E6A957' };
      case 'counter': return { outer: '#3D275C', inner: '#27173D', accent: '#B388EB' };
      case 'park_bus': return { outer: '#2B3E2B', inner: '#1B281B', accent: '#81B27A' };
      case 'balanced': default: return { outer: '#203B5E', inner: '#13263E', accent: '#79A8E0' };
    }
  }
  switch (book.system) {
    case '3-back': return { outer: '#2C3A47', inner: '#1B252E', accent: '#94B0C7' };
    case '5-back': return { outer: '#3A3229', inner: '#241E18', accent: '#C5B097' };
    case '4-back': default: return { outer: '#25364A', inner: '#162230', accent: '#82A6C9' };
  }
}

function bookRefKey(book: TacticalBookRef): string {
  return book.kind === 'style' ? `style:${book.style}` : `system:${book.system}`;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeOutBack(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

function getPassiveStatGlyph(p: V6PassiveDef): SkillGlyphKind {
  if (p.tier === 'origin') {
    if (p.style) return STYLE_GLYPH[p.style];
    if (p.system) return SYSTEM_GLYPH[p.system];
  }
  if (p.tier === 'rare') return 'keystone';
  const sd = p.statDelta;
  const tm = p.tacticalMod;
  if (sd?.shooting || tm?.longShotBias || tm?.boxCrashBonus) return 'stat_shoot';
  if (sd?.passing || sd?.composure || tm?.shortPassBias || tm?.throughPassBias) return 'stat_pass';
  if (sd?.defending || sd?.goalkeeping || p.blockBonus || p.oppShotXgPenalty || p.startingShields || (tm?.lineShift ?? 0) < 0) {
    return 'stat_def';
  }
  if (sd?.pace || tm?.crossBias || tm?.overlapDepthBonus || tm?.dualOverlap || tm?.pressDistBonus) return 'stat_pace';
  return 'stat_fit';
}

type SelectedTarget =
  | { kind: 'core' }
  | { kind: 'seal'; id: string }
  | { kind: 'fusion'; id: string }
  | { kind: 'directive'; id: string }
  | { kind: 'skill'; id: string }
  | { kind: 'passive'; id: string };

interface SkillDrawerState {
  kind: 'directive' | 'skill';
  slotIdx: number;
  filter: 'aligned' | 'all';
  page: number;
}

interface UnlockBurstFx {
  x: number;
  y: number;
  color: string;
  timer: number;
  duration: number;
}

const ZONE_COLOR: Record<'ATT' | 'MID' | 'DEF', string> = {
  ATT: '#D94336',
  MID: '#2F6BC4',
  DEF: '#248A52',
};

function getZoneLabel(z: 'ATT' | 'MID' | 'DEF'): string {
  return z === 'ATT' ? t('tactics.zone_att') : z === 'MID' ? t('tactics.zone_mid') : t('tactics.zone_def');
}

interface CanvasNodePos {
  x: number;
  y: number;
  r: number;
  unlocked: boolean;
  reachable: boolean;
  color: string;
}

export class MetaScreen {
  private openBookKind: 'style' | 'system' | 'master' = 'style';
  private selectedFormation: FormationName | null = null;
  private selected: SelectedTarget | null = null;
  private skillDrawer: SkillDrawerState | null = null;
  private drawerHoverTarget: SelectedTarget | null = null;
  private highlightUnlockables = false;
  private activeCheckpoint: V6CheckpointKey = 's1';

  private animTime = 0;
  private enterTimer = 0;
  private readonly enterDuration = 0.62;
  private bookFlipTimer = 0;
  private readonly bookFlipDuration = 0.30;
  private bookDrawTimer = 0;
  private readonly bookDrawDuration = 0.96;
  private bookDrawFromRect: { x: number; y: number; w: number; h: number } | null = null;
  private bookDrawTarget: (TacticalBookRef | { kind: 'master' }) | null = null;
  private noteFadeTimer = 0;
  private readonly noteFadeDuration = 0.22;
  private bookLiftMap = new Map<string, number>();
  private dockLiftMap = new Map<string, number>();
  private nodeHoverScaleMap = new Map<string, number>();
  private hasNodeHoverAnim = false;
  private unlockFxList: UnlockBurstFx[] = [];
  private inDarkNotebook = false;

  private lastSkillDrawerRect = { x: 96, y: 364, w: 816, h: 252 };
  private drawerSwipeStartX: number | null = null;
  private drawerSwipeStartY: number | null = null;
  private drawerSwiped = false;
  private dockHoveredNodeKey: string | null = null;
  private lastPosMap = new Map<string, CanvasNodePos>();
  private notice = '';
  private noticeTimer = 0;

  public resetEnterAnim(): void {
    this.enterTimer = this.enterDuration;
    this.bookFlipTimer = 0;
    this.bookDrawTimer = 0;
    this.bookDrawFromRect = null;
    this.bookDrawTarget = null;
    this.noteFadeTimer = 0;
    this.skillDrawer = null;
    this.nodeHoverScaleMap.clear();
    this.hasNodeHoverAnim = false;
  }

  public isAnimating(): boolean {
    return (
      this.enterTimer > 0 ||
      this.bookFlipTimer > 0 ||
      this.bookDrawTimer > 0 ||
      this.noteFadeTimer > 0 ||
      this.unlockFxList.length > 0 ||
      this.highlightUnlockables ||
      this.noticeTimer > 0 ||
      this.hasNodeHoverAnim
    );
  }

  public handleEscape(): boolean {
    if (this.skillDrawer) {
      this.skillDrawer = null;
      return true;
    }
    if (this.selected !== null) {
      this.selected = null;
      this.noteFadeTimer = this.noteFadeDuration;
      return true;
    }
    return false;
  }

  private inRect(x: number, y: number, r: { x: number; y: number; w: number; h: number }): boolean {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  private showNotice(msg: string): void {
    this.notice = msg;
    this.noticeTimer = 3.2;
  }

  private triggerUnlockFx(nodeKey: string, color: string): void {
    const pos = this.lastPosMap.get(nodeKey);
    if (pos) {
      this.unlockFxList.push({ x: pos.x, y: pos.y, color, timer: 0.48, duration: 0.48 });
    }
  }

  private canUnlockNodeReady(
    ast: V6AstrolabeState,
    kind: 'passive' | 'directive' | 'skill' | 'fusion',
    id: string
  ): { ok: boolean; reason?: string; missing: ReturnType<typeof canUnlockV6Node>['missing'] } {
    return canUnlockV6Node(ast.locked ? ast : { ...ast, locked: true }, kind, id);
  }

  public update(dtSec: number): void {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    this.animTime += dt;
    if (this.enterTimer > 0) this.enterTimer = Math.max(0, this.enterTimer - dt);
    if (this.bookFlipTimer > 0) this.bookFlipTimer = Math.max(0, this.bookFlipTimer - dt);
    if (this.bookDrawTimer > 0) {
      this.bookDrawTimer = Math.max(0, this.bookDrawTimer - dt);
      if (this.bookDrawTimer === 0) {
        this.bookDrawFromRect = null;
        this.bookDrawTarget = null;
      }
    }
    if (this.noteFadeTimer > 0) this.noteFadeTimer = Math.max(0, this.noteFadeTimer - dt);
    if (this.noticeTimer > 0) {
      this.noticeTimer = Math.max(0, this.noticeTimer - dt);
      if (this.noticeTimer === 0) this.notice = '';
    }
    for (let i = this.unlockFxList.length - 1; i >= 0; i--) {
      this.unlockFxList[i].timer -= dt;
      if (this.unlockFxList[i].timer <= 0) this.unlockFxList.splice(i, 1);
    }
  }

  public onPointerDown(x: number, y: number): void {
    if (IS_MOBILE && this.skillDrawer && this.inRect(x, y, this.lastSkillDrawerRect)) {
      this.drawerSwipeStartX = x;
      this.drawerSwipeStartY = y;
      this.drawerSwiped = false;
    } else {
      this.drawerSwipeStartX = null;
      this.drawerSwipeStartY = null;
      this.drawerSwiped = false;
    }
  }

  public onPointerMove(x: number, y: number): void {
    if (
      !this.skillDrawer ||
      this.drawerSwipeStartX === null ||
      this.drawerSwipeStartY === null ||
      this.drawerSwiped
    ) {
      return;
    }
    const dx = x - this.drawerSwipeStartX;
    const dy = y - this.drawerSwipeStartY;
    if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      this.drawerSwiped = true;
      if (dx < 0) {
        this.skillDrawer.page = this.skillDrawer.page + 1;
      } else {
        this.skillDrawer.page = Math.max(0, this.skillDrawer.page - 1);
      }
      SoundEngine.playClick();
    }
  }

  public onPointerUp(): void {
    this.drawerSwipeStartX = null;
    this.drawerSwipeStartY = null;
    this.drawerSwiped = false;
  }

  public onWheel(deltaY: number, x: number, y: number): boolean {
    if (this.skillDrawer && this.inRect(x, y, this.lastSkillDrawerRect)) {
      this.skillDrawer.page = Math.max(0, this.skillDrawer.page + (deltaY > 0 ? 1 : -1));
      return true;
    }
    return false;
  }

  public onPinchZoom(_factor: number, _x: number, _y: number): void {}

  private targetToKey(sel: SelectedTarget | null): string | null {
    if (!sel) return null;
    if (sel.kind === 'passive') return `passive:${sel.id}`;
    if (sel.kind === 'directive') return `directive:${sel.id}`;
    if (sel.kind === 'skill') return `skill:${sel.id}`;
    if (sel.kind === 'fusion') return `fusion:${sel.id}`;
    if (sel.kind === 'seal') return `seal:${sel.id}`;
    if (sel.kind === 'core') return 'core';
    return null;
  }

  private selectNode(target: SelectedTarget): void {
    SoundEngine.playClick();
    this.skillDrawer = null;
    this.selected = target;
    this.noteFadeTimer = this.noteFadeDuration;
  }

  private countUnlockableInActiveBook(league: LeagueManager): number {
    const ast = league.getV6Astrolabe();
    const pt = league.getState().metaPointsTotal;
    const aligned = getAligned12OClock(ast);
    let count = 0;

    if (this.openBookKind === 'style') {
      for (const p of V6_STYLE_PASSIVES) {
        if (p.style === aligned.style && !ast.unlockedPassives.includes(p.id) && pt >= p.unlockCost && this.canUnlockNodeReady(ast, 'passive', p.id).ok) count++;
      }
      for (const d of V6_DIRECTIVES) {
        if (d.source === 'style' && d.style === aligned.style && !ast.unlockedDirectives.includes(d.id) && pt >= d.unlockCost && this.canUnlockNodeReady(ast, 'directive', d.id).ok) count++;
      }
      for (const sk of V6_ACTIVE_SKILLS) {
        if (sk.source === 'style' && sk.style === aligned.style && !ast.unlockedSkills.includes(sk.id) && pt >= sk.unlockCost && this.canUnlockNodeReady(ast, 'skill', sk.id).ok) count++;
      }
    } else {
      for (const p of V6_SYSTEM_PASSIVES) {
        if (p.system === aligned.system && !ast.unlockedPassives.includes(p.id) && pt >= p.unlockCost && this.canUnlockNodeReady(ast, 'passive', p.id).ok) count++;
      }
      const fm = this.selectedFormation ?? SYSTEM_FORMATIONS[aligned.system][0];
      const fmKey = fm.replace(/-/g, '');
      for (const pid of [`pf_${fmKey}_a`, `pf_${fmKey}_d`]) {
        const p = V6_PASSIVE_MAP[pid];
        if (p && !ast.unlockedPassives.includes(pid) && pt >= p.unlockCost && this.canUnlockNodeReady(ast, 'passive', pid).ok) count++;
      }
      for (const did of [`fm_${fmKey}_atk`, `fm_${fmKey}_def`]) {
        const d = V6_DIRECTIVE_MAP[did];
        if (d && !ast.unlockedDirectives.includes(did) && pt >= d.unlockCost && this.canUnlockNodeReady(ast, 'directive', did).ok) count++;
      }
      const sk = V6_ACTIVE_SKILL_MAP[`sk_f_${fmKey}`];
      if (sk && !ast.unlockedSkills.includes(sk.id) && pt >= sk.unlockCost && this.canUnlockNodeReady(ast, 'skill', sk.id).ok) count++;
    }
    return count;
  }

  // ==================== 手绘 / 粉笔 / 笔记本基元 ====================

  private drawHandText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    opts: {
      size?: number;
      bold?: boolean;
      italic?: boolean;
      color?: string;
      align?: CanvasTextAlign;
      outline?: string;
      outlineWidth?: number;
    } = {}
  ): void {
    const rawSize = opts.size ?? 14;
    const size = Math.max(12, rawSize);
    ctx.save();
    ctx.font = `${opts.italic ? 'italic ' : ''}${opts.bold ? 'bold ' : ''}${size}px ${HAND_FONT}`;
    ctx.textAlign = opts.align ?? 'left';
    ctx.textBaseline = 'middle';
    if (opts.outline) {
      ctx.strokeStyle = opts.outline;
      ctx.lineWidth = opts.outlineWidth ?? 2.4;
      ctx.lineJoin = 'round';
      ctx.strokeText(text, x, y);
    }
    ctx.fillStyle = opts.color ?? INK_DARK;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  private drawSketchRule(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    seed: string,
    lineWidth = 1.2,
    dashed = false
  ): void {
    const j1 = (hashSeed(`${seed}_1`) - 0.5) * 1.6;
    const j2 = (hashSeed(`${seed}_2`) - 0.5) * 1.6;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    if (dashed) ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(x1, y1 + j1 * 0.4);
    ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + j2, x2, y2 - j1 * 0.4);
    ctx.stroke();
    ctx.restore();
  }

  private drawSketchCurve(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    seed: string,
    opts: { color: string; width: number; dashed?: boolean; doubleStroke?: boolean; arrow?: boolean }
  ): void {
    const mx = (x1 + x2) / 2;
    const jx = (hashSeed(`${seed}_x`) - 0.5) * 5;
    const jy = (hashSeed(`${seed}_y`) - 0.5) * 5;
    ctx.save();
    ctx.strokeStyle = opts.color;
    ctx.lineWidth = opts.width;
    ctx.lineCap = 'round';
    if (opts.dashed) ctx.setLineDash([5, 4.5]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.bezierCurveTo(mx + jx, y1 + jy, mx - jx, y2 - jy, x2, y2);
    ctx.stroke();

    if (opts.doubleStroke) {
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = Math.max(1, opts.width * 0.55);
      ctx.beginPath();
      ctx.moveTo(x1, y1 + 1.1);
      ctx.bezierCurveTo(mx + jx + 1, y1 + jy - 1, mx - jx - 1, y2 - jy + 1.2, x2, y2 - 0.8);
      ctx.stroke();
    }

    if (opts.arrow) {
      ctx.setLineDash([]);
      const ang = Math.atan2(y2 - (y2 - jy), x2 - (mx - jx));
      const ax = x2 - Math.cos(ang) * 15;
      const ay = y2 - Math.sin(ang) * 15;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - Math.cos(ang - 0.48) * 6.5, ay - Math.sin(ang - 0.48) * 6.5);
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - Math.cos(ang + 0.48) * 6.5, ay - Math.sin(ang + 0.48) * 6.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * 悬停平滑缩放插值（1.0 -> 1.2，像拎起拍立得照片细看）
   */
  private stepNodeHoverScale(key: string, hovered: boolean, targetMax = 1.2): number {
    const target = hovered ? targetMax : 1;
    const cur = this.nodeHoverScaleMap.get(key) ?? 1;
    const next = cur + (target - cur) * 0.24;
    if (Math.abs(target - next) < 0.004) {
      this.nodeHoverScaleMap.set(key, target);
      return target;
    }
    this.hasNodeHoverAnim = true;
    this.nodeHoverScaleMap.set(key, next);
    return next;
  }

  /**
   * 手账风格大弧度手绘引线（支持红蓝笔双线实笔 / 红笔虚线箭头 / 浅铅笔虚线，并返回曲线中点供被动小方章骑线排布）
   */
  private drawCurvedCoachLine(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    seed: string,
    opts: {
      color: string;
      width: number;
      bend?: number;
      dashed?: boolean;
      doubleStroke?: boolean;
      arrow?: boolean;
      arrowOffset?: number;
    }
  ): { mx: number; my: number } {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = -dy / dist;
    const ny = dx / dist;
    const jitter = (hashSeed(`${seed}_b`) - 0.5) * 8;
    const bend = (opts.bend ?? 16) + jitter;
    const cpx = (x1 + x2) / 2 + nx * bend;
    const cpy = (y1 + y2) / 2 + ny * bend;

    ctx.save();
    ctx.strokeStyle = opts.color;
    ctx.lineWidth = opts.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (opts.dashed) ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cpx, cpy, x2, y2);
    ctx.stroke();

    if (opts.doubleStroke) {
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = Math.max(0.9, opts.width * 0.55);
      ctx.beginPath();
      ctx.moveTo(x1 + nx * 1.4, y1 + ny * 1.4);
      ctx.quadraticCurveTo(cpx + nx * 2.2, cpy + ny * 2.2, x2 + nx * 1.2, y2 + ny * 1.2);
      ctx.stroke();
    }

    if (opts.arrow) {
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      const off = opts.arrowOffset ?? 22;
      const t = Math.max(0.45, Math.min(0.88, 1 - off / Math.max(dist, off + 8)));
      const inv = 1 - t;
      const ax = inv * inv * x1 + 2 * inv * t * cpx + t * t * x2;
      const ay = inv * inv * y1 + 2 * inv * t * cpy + t * t * y2;
      const tx = 2 * inv * (cpx - x1) + 2 * t * (x2 - cpx);
      const ty = 2 * inv * (cpy - y1) + 2 * t * (y2 - cpy);
      const ang = Math.atan2(ty, tx);
      const head = 6.5;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - Math.cos(ang - 0.46) * head, ay - Math.sin(ang - 0.46) * head);
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - Math.cos(ang + 0.46) * head, ay - Math.sin(ang + 0.46) * head);
      ctx.stroke();
    }
    ctx.restore();

    // 二次贝塞尔曲线 t=0.5 中点坐标
    return {
      mx: 0.25 * x1 + 0.5 * cpx + 0.25 * x2,
      my: 0.25 * y1 + 0.5 * cpy + 0.25 * y2,
    };
  }

  /**
   * 无需额外美术资源的三种插画质感处理：
   * - unlocked：全彩实拍质感
   * - reachable：微褪色复古印片质感
   * - locked：低对比泛黄铅笔草稿质感（灰度+暖棕sepia+提亮+米纸柔罩+微斜排线），告别死板纯灰
   */
  private drawScrapbookIllustration(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement | HTMLCanvasElement | null | undefined,
    x: number,
    y: number,
    w: number,
    h: number,
    state: 'unlocked' | 'reachable' | 'locked',
    radius = 2
  ): boolean {
    if (!img || typeof ctx.drawImage !== 'function') return false;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.clip();

    if (state === 'locked') {
      // 纯 Canvas 透明叠加 + 暖羊皮纸洗色 + 铅笔斜线排线（零 ctx.filter，避免渲染管线抖动）
      ctx.globalAlpha = 0.38;
      ctx.drawImage(img, x, y, w, h);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(244, 236, 218, 0.48)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(116, 96, 66, 0.12)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      for (let d = -h; d < w + h; d += 7) {
        ctx.moveTo(x + d, y);
        ctx.lineTo(x + d - h * 0.5, y + h);
      }
      ctx.stroke();
    } else if (state === 'reachable') {
      ctx.globalAlpha = 0.86;
      ctx.drawImage(img, x, y, w, h);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(235, 220, 188, 0.18)';
      ctx.fillRect(x, y, w, h);
    } else {
      ctx.drawImage(img, x, y, w, h);
    }

    ctx.restore();
    return true;
  }

  /**
   * 复古被动小方章（20~24px），骑在引线中点作为战术批注节点
   */
  private drawVintagePassiveStamp(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    sz: number,
    p: V6PassiveDef,
    opts: { unlocked: boolean; reachable: boolean; selected: boolean; hovered: boolean; fillHex: string; scale?: number }
  ): void {
    const tilt = (hashSeed(p.id) - 0.5) * 0.16;
    const sc = opts.scale ?? 1;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    ctx.scale(sc, sc);

    if (opts.unlocked) {
      ctx.fillStyle = opts.hovered ? 'rgba(32, 22, 10, 0.32)' : 'rgba(40, 28, 14, 0.22)';
      ctx.beginPath();
      ctx.roundRect(-sz / 2 + 1.5, -sz / 2 + 2, sz, sz, 3.5);
      ctx.fill();
      ctx.fillStyle = '#FFFDF7';
      ctx.beginPath();
      ctx.roundRect(-sz / 2, -sz / 2, sz, sz, 3.5);
      ctx.fill();
      ctx.fillStyle = opts.fillHex;
      ctx.beginPath();
      ctx.roundRect(-sz / 2 + 2.5, -sz / 2 + 2.5, sz - 5, sz - 5, 2.5);
      ctx.fill();
      ctx.strokeStyle = opts.selected || opts.hovered ? INK_RED : '#3B3124';
      ctx.lineWidth = opts.selected || opts.hovered ? 1.8 : 1.0;
      ctx.beginPath();
      ctx.roundRect(-sz / 2, -sz / 2, sz, sz, 3.5);
      ctx.stroke();
      this.drawChalkGlyph(ctx, getPassiveStatGlyph(p), 0, 0, sz * 0.62, '#FFFDF7', '#FDE68A', false);
    } else {
      ctx.fillStyle = opts.reachable ? '#FAF3E1' : '#F3EAD5';
      ctx.strokeStyle = opts.selected || opts.hovered ? INK_RED : opts.reachable ? INK_RED : 'rgba(116, 96, 66, 0.45)';
      ctx.lineWidth = opts.selected || opts.hovered ? 1.7 : opts.reachable ? 1.3 : 1.0;
      if (!opts.reachable) ctx.setLineDash([2.5, 2.5]);
      ctx.beginPath();
      ctx.roundRect(-sz / 2, -sz / 2, sz, sz, 3.5);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      this.drawChalkGlyph(
        ctx,
        getPassiveStatGlyph(p),
        0,
        0,
        sz * 0.56,
        opts.reachable ? INK_RED : 'rgba(116, 96, 66, 0.52)',
        '#B45309',
        !opts.reachable
      );
    }
    ctx.restore();
  }

  private drawChalkCircle(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    color: string,
    lineWidth: number,
    seed: string,
    dashed = false
  ): void {
    const rot = hashSeed(seed) * Math.PI * 2;
    const wob = (hashSeed(`${seed}_w`) - 0.5) * 1.4;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    if (dashed) ctx.setLineDash([4, 3.5]);
    ctx.beginPath();
    ctx.ellipse(cx, cy, r + wob * 0.4, r - wob * 0.4, rot, 0.08, Math.PI * 2 - 0.06);
    ctx.stroke();
    if (!dashed) {
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = Math.max(0.9, lineWidth * 0.55);
      ctx.beginPath();
      ctx.ellipse(cx + 0.6, cy - 0.5, r + 1.1, r - 0.7, rot + 0.6, 0.25, Math.PI * 2 + 0.15);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawTapeStrip(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, angle: number): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(244, 236, 212, 0.62)';
    ctx.strokeStyle = 'rgba(130, 114, 82, 0.30)';
    ctx.lineWidth = 0.8;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }

  private drawHighlighterBar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    ratio: number,
    color: string
  ): void {
    const r = Math.max(0, Math.min(1, ratio));
    ctx.save();
    ctx.fillStyle = this.inDarkNotebook ? 'rgba(255, 255, 255, 0.12)' : 'rgba(42, 36, 28, 0.09)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 2);
    ctx.fill();
    if (r > 0.005) {
      const fw = Math.max(h, w * r);
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x + 2, y);
      ctx.lineTo(x + fw, y);
      ctx.lineTo(x + Math.max(2, fw - 3), y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawPaperButton(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    onClick: () => void,
    opts: {
      style?: 'ink_box' | 'sticky' | 'highlight' | 'stamp_btn';
      accent?: string;
      disabled?: boolean;
      fontSize?: number;
      seed?: string;
    } = {}
  ): void {
    const st = opts.style ?? 'ink_box';
    const disabled = !!opts.disabled;
    const hov = !disabled && !IS_MOBILE && hits.isHovered(x, y, w, h);
    const by = y + (hov ? -1.5 : 0);
    const accent = opts.accent ?? (st === 'highlight' ? '#B9E245' : st === 'sticky' ? '#E8D59E' : INK_RED);

    ctx.save();
    if (disabled) ctx.globalAlpha = 0.45;
    if (st === 'sticky') {
      ctx.fillStyle = 'rgba(28, 22, 14, 0.16)';
      ctx.fillRect(x + 2, by + 3, w, h);
      ctx.fillStyle = hov ? '#F4E3B0' : accent;
      ctx.strokeStyle = 'rgba(92, 72, 42, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.fillRect(x, by, w, h);
      ctx.strokeRect(x, by, w, h);
      this.drawTapeStrip(ctx, x + 16, by + 1, 20, 6.5, -0.14);
      const btnMin = 12;
      const fSticky = fitTextWithShrink(ctx, label, w - 10, opts.fontSize ?? 12.5, { minSize: btnMin, bold: true });
      this.drawHandText(ctx, fSticky.text, x + w / 2, by + h / 2 + 0.5, {
        size: fSticky.size,
        bold: true,
        color: INK_DARK,
        align: 'center',
      });
    } else if (st === 'highlight') {
      ctx.fillStyle = hov ? '#D5F759' : accent;
      ctx.globalAlpha = disabled ? 0.38 : hov ? 0.92 : 0.74;
      ctx.beginPath();
      ctx.moveTo(x + 4, by);
      ctx.lineTo(x + w, by + 1);
      ctx.lineTo(x + w - 4, by + h);
      ctx.lineTo(x, by + h - 1);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = disabled ? 0.5 : 1;
      this.drawSketchRule(ctx, x + 6, by + h - 2, x + w - 8, by + h - 2, 'rgba(31, 36, 33, 0.42)', opts.seed ?? label, 1.1);
      const btnMin = 12;
      const fHi = fitTextWithShrink(ctx, label, w - 10, opts.fontSize ?? 13, { minSize: btnMin, bold: true });
      this.drawHandText(ctx, fHi.text, x + w / 2, by + h / 2, {
        size: fHi.size,
        bold: true,
        color: INK_DARK,
        align: 'center',
      });
    } else if (st === 'stamp_btn') {
      const stCol = this.inDarkNotebook ? '#FCA5A5' : accent;
      ctx.fillStyle = hov ? 'rgba(220, 38, 38, 0.22)' : 'rgba(185, 28, 28, 0.12)';
      ctx.fillRect(x, by, w, h);
      ctx.strokeStyle = stCol;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x, by, w, h);
      ctx.lineWidth = 0.8;
      ctx.strokeRect(x + 2.5, by + 2.5, w - 5, h - 5);
      const btnMin = 12;
      const fSt = fitTextWithShrink(ctx, label, w - 10, opts.fontSize ?? 12.5, { minSize: btnMin, bold: true });
      this.drawHandText(ctx, fSt.text, x + w / 2, by + h / 2 + 0.5, {
        size: fSt.size,
        bold: true,
        color: stCol,
        align: 'center',
      });
    } else {
      if (this.inDarkNotebook) {
        ctx.fillStyle = hov ? 'rgba(243, 210, 122, 0.20)' : 'rgba(245, 236, 212, 0.08)';
        ctx.fillRect(x + 1, by + 1, w - 2, h - 2);
        ctx.strokeStyle = hov ? '#F3D27A' : 'rgba(243, 210, 122, 0.42)';
      } else {
        if (hov) {
          ctx.fillStyle = 'rgba(234, 212, 128, 0.38)';
          ctx.fillRect(x + 1, by + 1, w - 2, h - 2);
        }
        ctx.strokeStyle = hov ? INK_DARK : 'rgba(31, 36, 33, 0.55)';
      }
      ctx.lineWidth = 1.25;
      ctx.strokeRect(x, by, w, h);
      const btnMin = 12;
      const fBox = fitTextWithShrink(ctx, label, w - 10, opts.fontSize ?? 12, { minSize: btnMin, bold: true });
      this.drawHandText(ctx, fBox.text, x + w / 2, by + h / 2 + 0.5, {
        size: fBox.size,
        bold: true,
        color: this.inDarkNotebook ? '#F2EAD6' : INK_DARK,
        align: 'center',
      });
    }
    ctx.restore();

    if (!disabled) {
      hits.addTouchTarget(x, y, w, h, () => {
        SoundEngine.playClick();
        onClick();
      });
    }
  }

  private drawChalkGlyph(
    ctx: CanvasRenderingContext2D,
    kind: SkillGlyphKind,
    cx: number,
    cy: number,
    size: number,
    color: string,
    accent: string,
    dim = false
  ): void {
    const CHALK_ASSET_MAP: Partial<Record<SkillGlyphKind, ArtAssetId>> = {
      tiki: 'icon_style_tiki',
      press: 'icon_style_press',
      wing: 'icon_style_wing',
      counter: 'icon_style_counter',
      bus: 'icon_style_bus',
      balanced: 'icon_style_balanced',
      sys_3back: 'icon_sys_3back',
      sys_4back: 'icon_sys_4back',
      sys_5back: 'icon_sys_5back',
      keystone: 'icon_node_keystone',
      fusion: 'icon_node_fusion',
      master: 'icon_skill_master',
    };
    const assetId = CHALK_ASSET_MAP[kind];
    if (assetId) {
      const img = AssetLoader.get(assetId);
      if (img && typeof ctx.drawImage === 'function') {
        const drawSz = size * 0.96;
        ctx.save();
        if (dim) ctx.globalAlpha *= 0.42;
        ctx.drawImage(img, cx - drawSz / 2, cy - drawSz / 2, drawSz, drawSz);
        ctx.restore();
        return;
      }
    }

    const r = size * 0.44;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1.4, size * 0.085);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (dim) ctx.globalAlpha *= 0.55;

    switch (kind) {
      case 'tiki': {
        const pts = [
          [0, -r * 0.72],
          [-r * 0.68, r * 0.54],
          [r * 0.68, r * 0.54],
        ];
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        ctx.lineTo(pts[1][0], pts[1][1]);
        ctx.lineTo(pts[2][0], pts[2][1]);
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = accent;
        for (const [px, py] of pts) {
          ctx.beginPath();
          ctx.arc(px, py, Math.max(1.8, r * 0.17), 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'press': {
        for (const dy of [-r * 0.46, 0, r * 0.46]) {
          ctx.beginPath();
          ctx.moveTo(-r * 0.55, dy - r * 0.22);
          ctx.lineTo(r * 0.18, dy);
          ctx.lineTo(-r * 0.55, dy + r * 0.22);
          ctx.stroke();
        }
        ctx.strokeStyle = accent;
        ctx.beginPath();
        ctx.arc(r * 0.52, 0, r * 0.24, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'wing': {
        ctx.beginPath();
        ctx.moveTo(-r * 0.68, r * 0.62);
        ctx.quadraticCurveTo(-r * 0.72, -r * 0.56, r * 0.56, -r * 0.48);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(r * 0.18, -r * 0.74);
        ctx.lineTo(r * 0.62, -r * 0.48);
        ctx.lineTo(r * 0.22, -r * 0.16);
        ctx.stroke();
        ctx.strokeStyle = accent;
        ctx.beginPath();
        ctx.moveTo(-r * 0.12, r * 0.56);
        ctx.lineTo(r * 0.58, r * 0.56);
        ctx.stroke();
        break;
      }
      case 'counter': {
        ctx.strokeStyle = accent;
        ctx.beginPath();
        ctx.moveTo(-r * 0.62, r * 0.56);
        ctx.lineTo(-r * 0.08, -r * 0.04);
        ctx.lineTo(r * 0.14, r * 0.22);
        ctx.lineTo(r * 0.64, -r * 0.58);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(r * 0.22, -r * 0.56);
        ctx.lineTo(r * 0.66, -r * 0.60);
        ctx.lineTo(r * 0.58, -r * 0.14);
        ctx.stroke();
        break;
      }
      case 'bus': {
        ctx.beginPath();
        ctx.roundRect(-r * 0.72, -r * 0.52, r * 1.44, r * 1.04, 2);
        ctx.stroke();
        for (const dx of [-r * 0.24, r * 0.24]) {
          ctx.beginPath();
          ctx.moveTo(dx, -r * 0.52);
          ctx.lineTo(dx, r * 0.52);
          ctx.stroke();
        }
        ctx.strokeStyle = accent;
        ctx.beginPath();
        ctx.moveTo(-r * 0.72, 0);
        ctx.lineTo(r * 0.72, 0);
        ctx.stroke();
        break;
      }
      case 'balanced': {
        ctx.beginPath();
        ctx.moveTo(-r * 0.72, 0);
        ctx.lineTo(r * 0.72, 0);
        ctx.moveTo(0, -r * 0.72);
        ctx.lineTo(0, r * 0.72);
        ctx.stroke();
        ctx.strokeStyle = accent;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'sys_3back':
      case 'sys_4back':
      case 'sys_5back': {
        const count = kind === 'sys_3back' ? 3 : kind === 'sys_4back' ? 4 : 5;
        const span = r * 1.38;
        ctx.beginPath();
        ctx.moveTo(-r * 0.78, r * 0.44);
        ctx.quadraticCurveTo(0, r * 0.68, r * 0.78, r * 0.44);
        ctx.stroke();
        ctx.fillStyle = accent;
        for (let i = 0; i < count; i++) {
          const t = i / (count - 1);
          const px = -span / 2 + t * span;
          const py = -r * 0.08 + Math.abs(t - 0.5) * r * 0.35;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(1.7, r * 0.15), 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'keystone': {
        ctx.strokeStyle = accent;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.82);
        ctx.lineTo(r * 0.24, -r * 0.24);
        ctx.lineTo(r * 0.82, 0);
        ctx.lineTo(r * 0.24, r * 0.24);
        ctx.lineTo(0, r * 0.82);
        ctx.lineTo(-r * 0.24, r * 0.24);
        ctx.lineTo(-r * 0.82, 0);
        ctx.lineTo(-r * 0.24, -r * 0.24);
        ctx.closePath();
        ctx.stroke();
        break;
      }
      case 'stat_shoot': {
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = accent;
        ctx.beginPath();
        ctx.moveTo(-r * 0.8, 0);
        ctx.lineTo(-r * 0.3, 0);
        ctx.moveTo(r * 0.3, 0);
        ctx.lineTo(r * 0.8, 0);
        ctx.moveTo(0, -r * 0.8);
        ctx.lineTo(0, -r * 0.3);
        ctx.moveTo(0, r * 0.3);
        ctx.lineTo(0, r * 0.8);
        ctx.stroke();
        break;
      }
      case 'stat_pass': {
        ctx.beginPath();
        ctx.moveTo(-r * 0.56, r * 0.38);
        ctx.quadraticCurveTo(0, -r * 0.58, r * 0.58, -r * 0.16);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(r * 0.22, -r * 0.42);
        ctx.lineTo(r * 0.62, -r * 0.14);
        ctx.lineTo(r * 0.26, r * 0.14);
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(-r * 0.56, r * 0.38, Math.max(1.8, r * 0.17), 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'stat_def': {
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.72);
        ctx.lineTo(r * 0.62, -r * 0.42);
        ctx.lineTo(r * 0.50, r * 0.26);
        ctx.lineTo(0, r * 0.74);
        ctx.lineTo(-r * 0.50, r * 0.26);
        ctx.lineTo(-r * 0.62, -r * 0.42);
        ctx.closePath();
        ctx.stroke();
        ctx.strokeStyle = accent;
        ctx.beginPath();
        ctx.moveTo(-r * 0.24, 0);
        ctx.lineTo(0, r * 0.24);
        ctx.lineTo(r * 0.28, -r * 0.18);
        ctx.stroke();
        break;
      }
      case 'stat_pace': {
        for (const dy of [-r * 0.36, 0, r * 0.36]) {
          ctx.beginPath();
          ctx.moveTo(-r * 0.68, dy);
          ctx.lineTo(r * 0.22, dy);
          ctx.stroke();
        }
        ctx.strokeStyle = accent;
        ctx.beginPath();
        ctx.moveTo(r * 0.14, -r * 0.44);
        ctx.lineTo(r * 0.68, 0);
        ctx.lineTo(r * 0.14, r * 0.44);
        ctx.stroke();
        break;
      }
      case 'stat_fit':
      default: {
        ctx.beginPath();
        ctx.moveTo(-r * 0.74, r * 0.08);
        ctx.lineTo(-r * 0.34, r * 0.08);
        ctx.lineTo(-r * 0.14, -r * 0.52);
        ctx.lineTo(r * 0.14, r * 0.52);
        ctx.lineTo(r * 0.34, r * 0.08);
        ctx.lineTo(r * 0.74, r * 0.08);
        ctx.stroke();
        break;
      }
    }
    ctx.restore();
  }

  private drawInkTag(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, color: string, bgAlpha = 0.14): number {
    const effColor = this.inDarkNotebook && (color === INK_DARK || color === '#92400E' || color === '#1E3A8A') ? '#F3D27A' : this.inDarkNotebook && color === INK_RED ? '#FCA5A5' : this.inDarkNotebook && color === INK_GREEN ? '#86EFAC' : color;
    ctx.save();
    ctx.font = `bold 12px ${HAND_FONT}`;
    const tw = Math.ceil(ctx.measureText(text).width);
    const pw = tw + 12;
    const ph = 19;
    ctx.fillStyle = effColor;
    ctx.globalAlpha = this.inDarkNotebook ? 0.22 : bgAlpha;
    ctx.beginPath();
    ctx.roundRect(x, y, pw, ph, 3);
    ctx.fill();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = effColor;
    ctx.lineWidth = 1.0;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = effColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + pw / 2, y + ph / 2 + 0.5);
    ctx.restore();
    return pw;
  }

  private drawNoteLabelOnPaper(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    color: string,
    bold = false,
    size = 12,
    underlineColor?: string
  ): void {
    this.drawHandText(ctx, text, x, y, {
      size,
      bold,
      color,
      align: 'center',
      outline: 'rgba(247, 240, 220, 0.94)',
      outlineWidth: 3.0,
    });
    if (underlineColor) {
      ctx.save();
      ctx.font = `${bold ? 'bold ' : ''}${size}px ${HAND_FONT}`;
      const tw = ctx.measureText(text).width;
      ctx.restore();
      this.drawSketchRule(ctx, x - tw / 2, y + size * 0.56, x + tw / 2, y + size * 0.56, underlineColor, text, 1.3);
    }
  }

  /**
   * 书页标签自适应绘制：中文保持单行，英文优先轻微缩字，仍超宽则自动折为 2 行居中显示
   */
  private drawNoteLabelWrapped(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    color: string,
    bold = false,
    baseSize = 12,
    maxLines = 2,
    underlineColor?: string
  ): void {
    const effBase = Math.max(12, baseSize);
    if (isCJKLocale()) {
      this.drawNoteLabelOnPaper(ctx, fitText(ctx, text, maxWidth, effBase, bold), x, y, color, bold, effBase, underlineColor);
      return;
    }
    const shrunk = fitTextWithShrink(ctx, text, maxWidth, effBase, { minSize: 12, bold });
    if (!shrunk.truncated) {
      this.drawNoteLabelOnPaper(ctx, shrunk.text, x, y, color, bold, shrunk.size, underlineColor);
      return;
    }
    const wrapSize = Math.max(12, effBase);
    const lines = wrapTextLines(ctx, text, maxWidth, wrapSize, bold, maxLines, true);
    const lineH = wrapSize + 1.5;
    lines.forEach((line, idx) => {
      const ly = y + idx * lineH;
      this.drawNoteLabelOnPaper(ctx, line, x, ly, color, bold, wrapSize, idx === lines.length - 1 ? underlineColor : undefined);
    });
  }

  // ==================== 主渲染入口（主次分明：中央大书 > 书架/宗师牌/伴读笔记 > 底部精简条） ====================

  public render(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onBack: () => void;
      onSave: () => void;
      onNavigate?: (tab: NavRailTab) => void;
    }
  ): void {
    const st = league.getState();
    const club = league.getUserClub();
    const hasRail = !!actions.onNavigate;

    const enterP = this.enterTimer > 0 ? 1 - this.enterTimer / this.enterDuration : 1;
    const deskEase = easeOutCubic(Math.min(1, enterP / 0.72));
    const bookEase = easeOutCubic(Math.max(0, Math.min(1, (enterP - 0.12) / 0.58)));
    const noteEase = easeOutCubic(Math.max(0, Math.min(1, (enterP - 0.20) / 0.56)));
    const dockEase = easeOutCubic(Math.max(0, Math.min(1, (enterP - 0.28) / 0.54)));

    // 0. 书房桌面全屏背景（进场推镜 + 暖台灯聚光聚焦中央大书）
    const studyBg = AssetLoader.get('bg_study_desk');
    ctx.save();
    ctx.fillStyle = '#141B17';
    ctx.fillRect(0, 0, VIEWPORT.w, VIEWPORT.h);
    if (studyBg && typeof ctx.drawImage === 'function') {
      const camScale = 1 + (1 - deskEase) * 0.045;
      const iw = (studyBg.naturalWidth || studyBg.width || VIEWPORT.w) as number;
      const ih = (studyBg.naturalHeight || studyBg.height || VIEWPORT.h) as number;
      const scale = Math.max(VIEWPORT.w / iw, VIEWPORT.h / ih) * camScale;
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.globalAlpha = 0.55 + deskEase * 0.45;
      ctx.drawImage(studyBg, (VIEWPORT.w - dw) / 2, (VIEWPORT.h - dh) / 2, dw, dh);
      const lamp = ctx.createRadialGradient(510, 360, 120, 640, 360, 760);
      lamp.addColorStop(0, 'rgba(255, 224, 152, 0.10)');
      lamp.addColorStop(0.55, 'rgba(10, 18, 14, 0.20)');
      lamp.addColorStop(1, 'rgba(5, 10, 8, 0.60)');
      ctx.fillStyle = lamp;
      ctx.fillRect(0, 0, VIEWPORT.w, VIEWPORT.h);
    }
    ctx.restore();

    drawBroadcastHeader(ctx, hits, {
      kicker: t('meta.kicker'),
      title: t('meta.title'),
      club: hasRail ? club : undefined,
      onBack: hasRail ? undefined : actions.onBack,
      metaPoints: st.metaPointsTotal,
      clubFunds: league.getClubFunds(),
      showSoundToggle: true,
    });

    if (actions.onNavigate) {
      drawNavRail(ctx, hits, 'meta', actions.onNavigate);
    }

    const baseX = hasRail ? 96 : 24;
    const totalW = hasRail ? 1168 : 1232;
    const shelfW = 152;
    const rightW = 316;
    const colGap = 12;
    const bookW = totalW - shelfW - rightW - colGap * 2; // 676 when hasRail

    // ==================== 三栏桌面工作台几何 ====================
    // 左栏：竖向 9 本精装战术书架（高 548px）
    const shelfX = baseX;
    const shelfY = 68;
    const shelfH = 548; // 68..616

    // 中栏：实体精装摊开战术大书（高 548px，释放顶部 72px 后纵向更舒展）
    const bookX = shelfX + shelfW + colGap; // 260
    const bookY = 68;
    const bookH = 548;

    // 右栏：深色《主教练笔记》（整栏齐平 548px，突出中央明亮战术书）
    const noteX = bookX + bookW + colGap; // 948
    const noteY = 68;
    const noteW = rightW; // 316
    const noteH = bookH; // 548

    // 底部精简出战条（高 82px，横贯全宽）
    const dockX = baseX;
    const dockY = 624;
    const dockW = totalW; // 1168
    const dockH = 82; // 624..706

    const drawP = this.bookDrawTimer > 0 ? 1 - this.bookDrawTimer / this.bookDrawDuration : 1;

    // 1. 中栏主视觉：实体精装摊开战术大书（抽书前两阶段隐藏或铺底，第三阶段随封面左掀同步展开）
    let posMap = new Map<string, CanvasNodePos>();
    if (drawP >= 0.64) {
      const unfoldP = drawP < 1 ? easeOutCubic((drawP - 0.64) / 0.36) : 1;
      ctx.save();
      if (bookEase < 1 || unfoldP < 1) {
        const cx = bookX + bookW / 2;
        const cy = bookY + bookH / 2;
        ctx.globalAlpha = bookEase * unfoldP;
        ctx.translate(cx, cy + (1 - bookEase) * 20);
        ctx.scale((0.92 + bookEase * 0.08) * (0.58 + unfoldP * 0.42), 0.95 + bookEase * 0.05);
        ctx.translate(-cx, -cy);
      }
      posMap = this.renderOpenHardcoverBook(ctx, hits, league, bookX, bookY, bookW, bookH, actions.onSave);
      this.lastPosMap = posMap;
      ctx.restore();
      if (!this.skillDrawer && drawP >= 1) {
        TutorialAnchors.set('meta_study', { x: bookX - 3, y: bookY - 3, w: bookW + 6, h: bookH + 6, prefer: 'right' });
      }
    } else {
      // 抽书与封面展示阶段：桌面保留暗绿台垫柔光底框
      ctx.save();
      drawRoundRect(ctx, bookX + 12, bookY + 12, bookW - 24, bookH - 24, 12, 'rgba(8, 22, 16, 0.42)', 'rgba(216, 168, 66, 0.16)', 1.2);
      ctx.restore();
    }

    // 2. 左栏：竖向精装书架 + 横向丝带直连大书左边
    const openBookAnchor = this.renderBookshelfBar(ctx, hits, league, shelfX, shelfY, shelfW, shelfH, enterP, actions.onSave);
    if (openBookAnchor && bookEase > 0.5 && drawP >= 0.72) {
      const sway = Math.sin(this.animTime * 2.1) * 1.4;
      const ribAlpha = (bookEase - 0.5) * 2 * (drawP < 1 ? (drawP - 0.72) / 0.28 : 1) * 0.88;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, ribAlpha));
      ctx.strokeStyle = openBookAnchor.color;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(openBookAnchor.x - 2, openBookAnchor.y);
      ctx.quadraticCurveTo((openBookAnchor.x + bookX) / 2, openBookAnchor.y + sway, bookX + 10, openBookAnchor.y + sway * 0.4);
      ctx.stroke();
      ctx.fillStyle = openBookAnchor.color;
      ctx.beginPath();
      ctx.moveTo(bookX + 6, openBookAnchor.y - 4 + sway * 0.4);
      ctx.lineTo(bookX + 16, openBookAnchor.y - 4 + sway * 0.4);
      ctx.lineTo(bookX + 12, openBookAnchor.y + sway * 0.4);
      ctx.lineTo(bookX + 16, openBookAnchor.y + 4 + sway * 0.4);
      ctx.lineTo(bookX + 6, openBookAnchor.y + 4 + sway * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2.5 三段式「左侧抽书 → 桌面精装封面展示 → 掀开大书」动效
    if (drawP < 1) {
      this.renderBookDrawShowcase(ctx, league, bookX, bookY, bookW, bookH, drawP);
    }



    // 4. 原地紧凑装备抽屉：手牌抽屉贴左，主动技抽屉贴右
    if (!this.skillDrawer) {
      this.drawerHoverTarget = null;
    } else if (this.skillDrawer.kind === 'directive') {
      this.drawerHoverTarget = null;
      this.renderInPlaceSkillDrawer(ctx, hits, league, baseX, bookY, Math.min(816, totalW), bookH, totalW, actions.onSave);
    }

    // 5. 右栏：《主教练笔记》（悬停抽屉小卡时实时联动预览完整详情）
    ctx.save();
    if (noteEase < 1) {
      ctx.globalAlpha = noteEase;
      ctx.translate((1 - noteEase) * 28, 0);
    }
    this.renderCoachNotebook(ctx, hits, league, noteX, noteY, noteW, noteH, actions);
    ctx.restore();

    // 主动技抽屉贴右展开，需绘制在《主教练笔记》之上
    if (this.skillDrawer?.kind === 'skill') {
      this.drawerHoverTarget = null;
      this.renderInPlaceSkillDrawer(ctx, hits, league, baseX, bookY, Math.min(816, totalW), bookH, totalW, actions.onSave);
    }

    // 6. 底部极简横向出战条（抽屉展开时全程可见且可直接点击切换其他槽位）
    ctx.save();
    if (dockEase < 1) {
      ctx.globalAlpha = dockEase;
      ctx.translate(0, (1 - dockEase) * 18);
    }
    this.renderCompactLoadoutStrip(ctx, hits, league, dockX, dockY, dockW, dockH, posMap, actions.onSave);
    ctx.restore();

    // 6. 解锁瞬间的手绘粉笔/红笔扩散微动效
    for (const fx of this.unlockFxList) {
      const p = 1 - fx.timer / fx.duration;
      const ease = easeOutCubic(p);
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.9;
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = 3 * (1 - p * 0.6);
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, 14 + ease * 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, 8 + ease * 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 7. 轻提示便签浮条
    if (this.notice && this.noticeTimer > 0) {
      const nw = Math.min(520, Math.max(220, this.notice.length * 13.5 + 40));
      const nx = bookX + Math.floor((bookW - nw) / 2);
      const ny = bookY + bookH - 42;
      const alpha = Math.min(1, this.noticeTimer * 3);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(12, 16, 14, 0.42)';
      ctx.fillRect(nx + 3, ny + 4, nw, 28);
      ctx.fillStyle = '#F5E8C7';
      ctx.strokeStyle = '#8B6D3B';
      ctx.lineWidth = 1.4;
      ctx.fillRect(nx, ny, nw, 28);
      ctx.strokeRect(nx, ny, nw, 28);
      this.drawTapeStrip(ctx, nx + 20, ny + 1, 22, 7, -0.1);
      this.drawTapeStrip(ctx, nx + nw - 20, ny + 1, 22, 7, 0.1);
      this.drawHandText(ctx, fitText(ctx, this.notice, nw - 26, 13, true), nx + nw / 2, ny + 14.5, {
        size: 13,
        bold: true,
        color: INK_DARK,
        align: 'center',
      });
      ctx.restore();
    }
  }

  /**
   * 顶部右：独立「宗师印」桌面胡桃木/黄铜铭牌（336×72）
   */
  private renderMasteryPlaque(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    const ast = league.getV6Astrolabe();
    const pt = league.getState().metaPointsTotal;
    const sealInfo = getMasterySealLevelInfo(ast);
    const isCoreSel = this.selected?.kind === 'core';
    const hov = !IS_MOBILE && !this.skillDrawer && hits.isHovered(x, y, w, h);

    ctx.save();
    ctx.fillStyle = 'rgba(4, 10, 8, 0.45)';
    ctx.beginPath();
    ctx.roundRect(x + 3, y + 4, w, h, 7);
    ctx.fill();

    // 胡桃木底板 + 细黄铜内嵌框
    drawRoundRect(
      ctx,
      x,
      y,
      w,
      h,
      7,
      isCoreSel ? '#26382C' : hov ? '#203026' : '#18241D',
      isCoreSel || hov ? THEME.BRASS : 'rgba(216, 168, 66, 0.48)',
      isCoreSel ? 2 : 1.3
    );
    ctx.strokeStyle = 'rgba(216, 168, 66, 0.20)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);

    // 左侧宗师印徽章
    const sealImg = AssetLoader.get(getSealRankAssetId(sealInfo.level));
    if (sealImg && typeof ctx.drawImage === 'function') {
      ctx.drawImage(sealImg, x + 12, y + 14, 44, 44);
    }

    // 中部文字与进度条
    this.drawHandText(ctx, t('meta.seal_lv', { lv: sealInfo.level }), x + 64, y + 22, { size: 16, bold: true, color: CHALK_WARM });
    this.drawHandText(ctx, t('meta.seal_bonus_hint', { bonus: sealInfo.level }), x + 64, y + 42, {
      size: 11.5,
      color: 'rgba(245, 239, 226, 0.72)',
    });
    // 细铜进度条
    const barX = x + 64;
    const barW = w - 144;
    ctx.fillStyle = 'rgba(8, 12, 10, 0.55)';
    ctx.fillRect(barX, y + 54, barW, 4);
    if (sealInfo.level > 0) {
      ctx.fillStyle = THEME.BRASS;
      ctx.fillRect(barX, y + 54, Math.max(4, (barW * sealInfo.level) / 9), 4);
    }

    // 右侧完本进度圆章（避免与顶部播报栏 PT 重复）
    const rx = x + w - 40;
    const ry = y + h / 2;
    this.drawChalkCircle(ctx, rx, ry, 23, sealInfo.completedBooks > 0 ? CHALK_WARM : 'rgba(243, 210, 122, 0.55)', 1.5, 'plaque_books', false);
    this.drawHandText(ctx, `${sealInfo.completedBooks}/9`, rx, ry - 4, { size: 13.5, bold: true, color: CHALK_WARM, align: 'center' });
    this.drawHandText(ctx, t('meta.completed_short'), rx, ry + 11, { size: 9.5, color: CHALK_MUTED, align: 'center' });
    ctx.restore();

    if (!this.skillDrawer) {
      hits.add(x, y, w, h, () => this.selectNode({ kind: 'core' }));
    }
  }

  /**
   * 顶部左：9 本精装战术书架（816×72，零文字遮罩封面，木托嵌进度条）
   */
  private renderBookshelfBar(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    x: number,
    y: number,
    w: number,
    h: number,
    enterP: number,
    onSave: () => void
  ): { x: number; y: number; color: string } | null {
    const ast = league.getV6Astrolabe();
    const aligned = getAligned12OClock(ast);
    const allBooks = getAllTacticalBooksProgress(ast);
    const styleBooks = allBooks.slice(0, 6);
    const systemBooks = allBooks.slice(6, 9);

    // 深胡桃木立式书架外框
    ctx.save();
    ctx.fillStyle = 'rgba(4, 10, 8, 0.46)';
    ctx.beginPath();
    ctx.roundRect(x + 4, y + 6, w, h, 8);
    ctx.fill();
    const woodGrad = ctx.createLinearGradient(x, y, x + w, y + h);
    woodGrad.addColorStop(0, '#2A1B11');
    woodGrad.addColorStop(1, '#1A100A');
    drawRoundRect(ctx, x, y, w, h, 8, woodGrad, '#4A3321', 1.6);
    ctx.strokeStyle = 'rgba(216, 168, 66, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x + 3.5, y + 3.5, w - 7, h - 7, 5);
    ctx.stroke();
    ctx.restore();

    this.drawHandText(ctx, t('meta.section_styles'), x + 12, y + 14, {
      size: 11,
      bold: true,
      color: 'rgba(243, 210, 122, 0.88)',
    });

    const innerPad = 9;
    const cardW = w - innerPad * 2; // 134
    const cardH = 44;
    const gapY = 4;
    const styleStartY = y + 24;
    const sealInfo = getMasterySealLevelInfo(ast);

    let openAnchor: { x: number; y: number; color: string } | null = null;

    const drawBookCard = (
      idxGlobal: number,
      by: number,
      prog: ReturnType<typeof getAllTacticalBooksProgress>[number],
      isActivePair: boolean,
      isOpenInDesk: boolean
    ) => {
      const bKey = bookRefKey(prog.book);
      const baseBx = x + innerPad;
      const hov = !IS_MOBILE && !this.skillDrawer && hits.isHovered(baseBx, by, cardW + 8, cardH);
      const targetLift = isOpenInDesk ? 8 : hov ? 5 : isActivePair ? 2.5 : 0;
      const curLift = this.bookLiftMap.get(bKey) ?? targetLift;
      const nextLift = curLift + (targetLift - curLift) * 0.28;
      this.bookLiftMap.set(bKey, Math.abs(targetLift - nextLift) < 0.15 ? targetLift : nextLift);

      const staggerStart = idxGlobal * 0.025;
      const itemEnter = easeOutBack(Math.max(0, Math.min(1, (enterP - staggerStart) / 0.40)));
      const bx = baseBx + nextLift - (1 - itemEnter) * 14;

      if (isOpenInDesk) {
        openAnchor = { x: bx + cardW, y: by + cardH / 2, color: prog.completed ? THEME.BRASS : prog.color };
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, itemEnter * 1.25));

      ctx.fillStyle = isOpenInDesk ? 'rgba(4, 10, 8, 0.65)' : 'rgba(4, 10, 8, 0.40)';
      ctx.beginPath();
      ctx.roundRect(bx + 2, by + 2, cardW, cardH, 5);
      ctx.fill();

      drawRoundRect(
        ctx,
        bx,
        by,
        cardW,
        cardH,
        5,
        isOpenInDesk ? 'rgba(28, 48, 38, 0.94)' : hov ? 'rgba(26, 36, 30, 0.90)' : 'rgba(15, 22, 18, 0.86)',
        isOpenInDesk ? '#F5E4B3' : prog.completed ? THEME.BRASS : isActivePair ? 'rgba(245, 239, 226, 0.68)' : 'rgba(72, 54, 38, 0.72)',
        isOpenInDesk ? 1.8 : isActivePair || prog.completed ? 1.4 : 1.0
      );

      // 左侧 36×36 正方形封面微缩图
      const thumbX = bx + 4;
      const thumbY = by + 4;
      const thumbS = 36;
      const spineImg = AssetLoader.get(getBookSpineAssetId(prog.book));
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(thumbX, thumbY, thumbS, thumbS, 3);
      ctx.clip();
      if (spineImg && typeof ctx.drawImage === 'function') {
        ctx.drawImage(spineImg, thumbX, thumbY, thumbS, thumbS);
        if (!isOpenInDesk && !hov && !isActivePair) {
          ctx.fillStyle = 'rgba(10, 16, 14, 0.22)';
          ctx.fillRect(thumbX, thumbY, thumbS, thumbS);
        }
      } else {
        ctx.fillStyle = prog.color;
        ctx.fillRect(thumbX, thumbY, thumbS, thumbS);
      }
      if (prog.completed) {
        const goldOv = AssetLoader.get('book_spine_gold_overlay');
        if (goldOv && typeof ctx.drawImage === 'function') {
          ctx.drawImage(goldOv, thumbX, thumbY, thumbS, thumbS);
        }
      }
      ctx.restore();
      drawRoundRect(ctx, thumbX, thumbY, thumbS, thumbS, 3, undefined, 'rgba(243, 210, 122, 0.35)', 0.9);

      // 右侧书名 + 进度条 + 百分比
      const tx = thumbX + thumbS + 6;
      const tw = cardW - (tx - bx) - 6;
      const fTitle = fitTextWithShrink(ctx, prog.shortTitle, tw, 12, { minSize: 12, bold: isOpenInDesk || isActivePair });
      this.drawHandText(ctx, fTitle.text, tx, by + 14, {
        size: fTitle.size,
        bold: isOpenInDesk || isActivePair,
        color: isOpenInDesk ? CHALK_WARM : CHALK_WHITE,
      });

      const barY = by + 22.5;
      ctx.fillStyle = 'rgba(10, 14, 12, 0.72)';
      ctx.fillRect(tx, barY, tw, 3);
      if (prog.pct > 0) {
        ctx.fillStyle = prog.completed ? '#FACC15' : isOpenInDesk ? '#E5F299' : prog.color;
        ctx.fillRect(tx, barY, Math.max(3, (tw * prog.pct) / 100), 3);
      }

      this.drawHandText(ctx, prog.completed ? t('meta.completed_star') : `${prog.unlocked}/${prog.total}`, tx, by + 35, {
        size: 9.5,
        bold: prog.completed,
        color: prog.completed ? '#FACC15' : 'rgba(245, 239, 226, 0.65)',
      });
      if (!prog.completed) {
        this.drawHandText(ctx, `${prog.pct}%`, bx + cardW - 6, by + 35, {
          size: 9.5,
          bold: isOpenInDesk,
          color: isOpenInDesk ? '#E8F78A' : 'rgba(245, 239, 226, 0.72)',
          align: 'right',
        });
      }

      // 当前配对但未摊开的另一本书：右上角小书签
      if (isActivePair && !isOpenInDesk) {
        ctx.save();
        ctx.translate(bx + cardW - 10, by + 2);
        ctx.fillStyle = 'rgba(216, 168, 66, 0.88)';
        ctx.beginPath();
        ctx.moveTo(-3, -2);
        ctx.lineTo(3, -2);
        ctx.lineTo(3, 7);
        ctx.lineTo(0, 4.5);
        ctx.lineTo(-3, 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      if (!this.skillDrawer) {
        hits.addTouchTarget(baseBx, by, cardW + 8, cardH, () => {
          SoundEngine.playClick();
          this.bookDrawFromRect = { x: thumbX, y: thumbY, w: thumbS, h: thumbS };
          this.bookDrawTarget = prog.book;
          this.bookDrawTimer = this.bookDrawDuration;
          league.selectV6Book(prog.book);
          this.openBookKind = prog.book.kind;
          this.selected = null;
          this.bookFlipTimer = this.bookFlipDuration;
          this.noteFadeTimer = this.noteFadeDuration;
          onSave();
        });
      }
    };

    styleBooks.forEach((b, idx) => {
      const by = styleStartY + idx * (cardH + gapY);
      const isPair = b.book.kind === 'style' && b.book.style === aligned.style;
      const isOpen = isPair && this.openBookKind === 'style';
      drawBookCard(idx, by, b, isPair, isOpen);
    });

    const divY1 = styleStartY + 6 * cardH + 5 * gapY + 6;
    ctx.save();
    ctx.fillStyle = '#3B2818';
    ctx.fillRect(x + 6, divY1, w - 12, 3);
    ctx.strokeStyle = 'rgba(216, 168, 66, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 8, divY1 + 1.5);
    ctx.lineTo(x + w - 8, divY1 + 1.5);
    ctx.stroke();
    ctx.restore();

    this.drawHandText(ctx, t('meta.section_systems'), x + 12, divY1 + 13, {
      size: 11,
      bold: true,
      color: 'rgba(243, 210, 122, 0.88)',
    });

    const sysStartY = divY1 + 22;
    systemBooks.forEach((b, idx) => {
      const by = sysStartY + idx * (cardH + gapY);
      const isPair = b.book.kind === 'system' && b.book.system === aligned.system;
      const isOpen = isPair && this.openBookKind === 'system';
      drawBookCard(6 + idx, by, b, isPair, isOpen);
    });

    // 第十本书：《足球大师》（九册总览 + 宗师印）
    const divY2 = sysStartY + 3 * cardH + 2 * gapY + 6;
    ctx.save();
    ctx.fillStyle = '#3B2818';
    ctx.fillRect(x + 6, divY2, w - 12, 3);
    ctx.strokeStyle = 'rgba(216, 168, 66, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 8, divY2 + 1.5);
    ctx.lineTo(x + w - 8, divY2 + 1.5);
    ctx.stroke();
    ctx.restore();

    const masterY = divY2 + 9;
    const masterH = 46;
    const isMasterOpen = this.openBookKind === 'master';
    const mBaseBx = x + innerPad;
    const mHov = !IS_MOBILE && !this.skillDrawer && hits.isHovered(mBaseBx, masterY, cardW + 8, masterH);
    const mTargetLift = isMasterOpen ? 8 : mHov ? 5 : 0;
    const mCurLift = this.bookLiftMap.get('master') ?? mTargetLift;
    const mNextLift = mCurLift + (mTargetLift - mCurLift) * 0.28;
    this.bookLiftMap.set('master', Math.abs(mTargetLift - mNextLift) < 0.15 ? mTargetLift : mNextLift);
    const mEnter = easeOutBack(Math.max(0, Math.min(1, (enterP - 0.24) / 0.40)));
    const mBx = mBaseBx + mNextLift - (1 - mEnter) * 14;
    if (isMasterOpen) {
      openAnchor = { x: mBx + cardW, y: masterY + masterH / 2, color: '#FACC15' };
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, mEnter * 1.25));
    drawRoundRect(
      ctx,
      mBx,
      masterY,
      cardW,
      masterH,
      5,
      isMasterOpen ? 'rgba(66, 46, 14, 0.94)' : mHov ? 'rgba(50, 36, 12, 0.90)' : 'rgba(34, 24, 10, 0.88)',
      isMasterOpen ? '#FACC15' : 'rgba(216, 168, 66, 0.72)',
      isMasterOpen ? 1.9 : 1.3
    );
    const mThumbX = mBx + 4;
    const mThumbY = masterY + 5;
    const mThumbS = 36;
    drawRoundRect(ctx, mThumbX, mThumbY, mThumbS, mThumbS, 3, '#3B270A', 'rgba(250, 204, 21, 0.65)', 1);
    const goldOv = AssetLoader.get('book_spine_gold_overlay');
    if (goldOv && typeof ctx.drawImage === 'function') {
      ctx.drawImage(goldOv, mThumbX, mThumbY, mThumbS, mThumbS);
    }
    const sealImg = AssetLoader.get(getSealRankAssetId(sealInfo.level));
    if (sealImg && typeof ctx.drawImage === 'function') {
      ctx.drawImage(sealImg, mThumbX + 3, mThumbY + 3, mThumbS - 6, mThumbS - 6);
    }
    const mTx = mThumbX + mThumbS + 6;
    const mTw = cardW - (mTx - mBx) - 6;
    this.drawHandText(ctx, t('meta.master_title'), mTx, masterY + 14.5, {
      size: 11.5,
      bold: true,
      color: '#FDE68A',
    });
    const mBarY = masterY + 23.5;
    ctx.fillStyle = 'rgba(10, 14, 12, 0.72)';
    ctx.fillRect(mTx, mBarY, mTw, 3);
    if (sealInfo.completedBooks > 0) {
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(mTx, mBarY, Math.max(3, (mTw * sealInfo.completedBooks) / 9), 3);
    }
    this.drawHandText(ctx, t('meta.master_lv', { lv: sealInfo.level }), mTx, masterY + 36.5, {
      size: 9.5,
      bold: true,
      color: 'rgba(253, 230, 138, 0.85)',
    });
    this.drawHandText(ctx, `${sealInfo.completedBooks}/9`, mBx + cardW - 6, masterY + 36.5, {
      size: 9.5,
      bold: true,
      color: '#FACC15',
      align: 'right',
    });
    ctx.restore();

    if (!this.skillDrawer) {
      hits.addTouchTarget(mBaseBx, masterY, cardW + 8, masterH, () => {
        SoundEngine.playClick();
        this.bookDrawFromRect = { x: mThumbX, y: mThumbY, w: mThumbS, h: mThumbS };
        this.bookDrawTarget = { kind: 'master' };
        this.bookDrawTimer = this.bookDrawDuration;
        this.openBookKind = 'master';
        this.selected = null;
        this.bookFlipTimer = this.bookFlipDuration;
        this.noteFadeTimer = this.noteFadeDuration;
      });
    }

    return openAnchor;
  }

  /**
   * 切书三段式精装封面展示动画：
   * 1) 0.00..0.28 从左侧书架抽出封面并飞向桌面中央
   * 2) 0.28..0.64 完整 1:1 精装封面驻留桌面展示（台灯光泽扫过 + 书名铭牌）
   * 3) 0.64..1.00 封面沿左侧书脊轴掀开淡出，露出下方摊开大书
   */
  private renderBookDrawShowcase(
    ctx: CanvasRenderingContext2D,
    league: LeagueManager,
    bookX: number,
    bookY: number,
    bookW: number,
    bookH: number,
    drawP: number
  ): void {
    const ast = league.getV6Astrolabe();
    const aligned = getAligned12OClock(ast);
    const targetBook: TacticalBookRef | { kind: 'master' } =
      this.bookDrawTarget ??
      (this.openBookKind === 'master'
        ? { kind: 'master' }
        : this.openBookKind === 'style'
        ? { kind: 'style', style: aligned.style }
        : { kind: 'system', system: aligned.system });
    const sealInfo = getMasterySealLevelInfo(ast);
    const prog =
      targetBook.kind === 'master'
        ? {
            title: t('meta.master_title'),
            color: '#FACC15',
            pct: Math.round((sealInfo.completedBooks / 9) * 100),
            unlocked: sealInfo.completedBooks,
            total: 9,
            completed: sealInfo.completedBooks >= 9,
          }
        : getTacticalBookProgress(ast, targetBook);
    const coverImg = targetBook.kind === 'master' ? null : AssetLoader.get(getBookSpineAssetId(targetBook));

    const coverSz = Math.min(396, bookW - 80, bookH - 80);
    const destX = bookX + (bookW - coverSz) / 2;
    const destY = bookY + (bookH - coverSz) / 2 - 8;
    const from = this.bookDrawFromRect ?? { x: bookX - 60, y: bookY + 40, w: 40, h: 40 };

    let curX = destX;
    let curY = destY;
    let curW = coverSz;
    let curH = coverSz;
    let swingScaleX = 1;
    let coverAlpha = 1;
    let labelAlpha = 0;

    if (drawP < 0.28) {
      const t = easeOutCubic(drawP / 0.28);
      curX = from.x + (destX - from.x) * t;
      curY = from.y + (destY - from.y) * t;
      curW = from.w + (coverSz - from.w) * t;
      curH = from.h + (coverSz - from.h) * t;
      labelAlpha = Math.max(0, (t - 0.55) / 0.45);
    } else if (drawP < 0.64) {
      labelAlpha = 1;
    } else {
      const t = easeOutCubic((drawP - 0.64) / 0.36);
      swingScaleX = Math.max(0.02, 1 - t * 1.05);
      coverAlpha = t < 0.72 ? 1 : Math.max(0, 1 - (t - 0.72) / 0.28);
      labelAlpha = Math.max(0, 1 - t * 2.2);
    }

    ctx.save();
    ctx.globalAlpha = coverAlpha;
    ctx.translate(curX, curY);
    ctx.scale(swingScaleX, 1);

    // 厚重精装书阴影与右侧书页厚度
    ctx.fillStyle = 'rgba(3, 8, 6, 0.58)';
    ctx.beginPath();
    ctx.roundRect(10, 14, curW, curH, 10);
    ctx.fill();

    if (curW > 120) {
      drawRoundRect(ctx, 6, 4, curW, curH - 4, 8, '#DDD2B8', '#524737', 1.2);
    }

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, curW, curH, 8);
    ctx.clip();
    if (coverImg && typeof ctx.drawImage === 'function') {
      ctx.drawImage(coverImg, 0, 0, curW, curH);
    } else if (targetBook.kind === 'master') {
      const mg = ctx.createLinearGradient(0, 0, curW, curH);
      mg.addColorStop(0, '#5A3E10');
      mg.addColorStop(1, '#261906');
      ctx.fillStyle = mg;
      ctx.fillRect(0, 0, curW, curH);
      const goldOv = AssetLoader.get('book_spine_gold_overlay');
      if (goldOv && typeof ctx.drawImage === 'function') {
        ctx.drawImage(goldOv, 0, 0, curW, curH);
      }
      const sealImg = AssetLoader.get(getSealRankAssetId(sealInfo.level));
      if (sealImg && typeof ctx.drawImage === 'function') {
        const bsz = curW * 0.46;
        ctx.drawImage(sealImg, (curW - bsz) / 2, (curH - bsz) / 2, bsz, bsz);
      }
    } else {
      ctx.fillStyle = prog.color;
      ctx.fillRect(0, 0, curW, curH);
    }
    if (prog.completed && targetBook.kind !== 'master') {
      const goldOv = AssetLoader.get('book_spine_gold_overlay');
      if (goldOv && typeof ctx.drawImage === 'function') {
        ctx.drawImage(goldOv, 0, 0, curW, curH);
      }
    }

    // 第二阶段台灯光泽扫过
    if (drawP >= 0.24 && drawP <= 0.68) {
      const sheenP = (drawP - 0.24) / 0.44;
      const sx = -curW * 0.4 + sheenP * curW * 1.8;
      const sheen = ctx.createLinearGradient(sx - 60, 0, sx + 60, curH);
      sheen.addColorStop(0, 'rgba(255, 248, 220, 0)');
      sheen.addColorStop(0.5, 'rgba(255, 248, 220, 0.22)');
      sheen.addColorStop(1, 'rgba(255, 248, 220, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, curW, curH);
    }
    ctx.restore();

    drawRoundRect(ctx, 0, 0, curW, curH, 8, undefined, prog.completed ? '#FACC15' : THEME.BRASS, 2.2);
    ctx.restore();

    // 展示封面底部的黄铜书名铭牌
    if (labelAlpha > 0.02) {
      const pillText = prog.completed ? t('meta.pill_completed', { title: prog.title }) : t('meta.pill_progress', { title: prog.title, unlocked: prog.unlocked, total: prog.total, pct: prog.pct });
      ctx.save();
      ctx.globalAlpha = labelAlpha;
      ctx.font = `bold 14px ${HAND_FONT}`;
      const pw = Math.min(bookW - 40, Math.ceil(ctx.measureText(pillText).width) + 34);
      const px = bookX + (bookW - pw) / 2;
      const py = destY + coverSz + 14;
      drawRoundRect(ctx, px, py, pw, 30, 15, 'rgba(12, 22, 17, 0.92)', prog.completed ? '#FACC15' : THEME.BRASS, 1.4);
      this.drawHandText(ctx, pillText, px + pw / 2, py + 15.5, {
        size: 14,
        bold: true,
        color: prog.completed ? '#FACC15' : CHALK_WARM,
        align: 'center',
      });
      ctx.restore();
    }
  }

  /**
   * 主视觉核心：实体精装摊开战术大书（816×468）
   * - 绘制四面可见的流派色精装硬壳封面、层叠奶白书页厚度（左/右/底边）、上下书脊凹槽与中缝立体折痕阴影，
   *   一眼就能清晰看出这是一本厚重的精装实体战术书！
   */
  private renderOpenHardcoverBook(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    mx: number,
    my: number,
    mw: number,
    mh: number,
    onSave: () => void
  ): Map<string, CanvasNodePos> {
    const ast = league.getV6Astrolabe();
    const pt = league.getState().metaPointsTotal;
    const aligned = getAlignedFusions(ast.outerRingStep, ast.innerRingStep)[0];
    const sealInfo = getMasterySealLevelInfo(ast);
    const isMaster = this.openBookKind === 'master';
    const activeBook: TacticalBookRef =
      this.openBookKind === 'system'
        ? { kind: 'system', system: aligned.system }
        : { kind: 'style', style: aligned.style };
    const bookProg = isMaster
      ? {
          title: t('meta.master_title'),
          unlocked: sealInfo.completedBooks,
          total: 9,
          pct: Math.round((sealInfo.completedBooks / 9) * 100),
          completed: sealInfo.completedBooks >= 9,
        }
      : getTacticalBookProgress(ast, activeBook);
    const leather = isMaster
      ? { outer: '#6E4E16', inner: '#3E2A0B', accent: '#E8C468' }
      : getBookCoverLeatherColor(activeBook, bookProg.completed);

    const cx = mx + mw / 2;

    // 1. 桌面厚重落地投影（多层柔影增强立体悬浮感）
    ctx.save();
    ctx.fillStyle = 'rgba(3, 8, 6, 0.56)';
    ctx.beginPath();
    ctx.roundRect(mx + 6, my + 10, mw - 2, mh - 2, 10);
    ctx.fill();
    ctx.fillStyle = 'rgba(3, 8, 6, 0.28)';
    ctx.beginPath();
    ctx.roundRect(mx + 12, my + 16, mw - 6, mh - 4, 12);
    ctx.fill();

    // 2. 外层流派色精装皮质硬壳封面（四边完整露出 9px~11px）
    const coverGrad = ctx.createLinearGradient(mx, my, mx, my + mh);
    coverGrad.addColorStop(0, leather.outer);
    coverGrad.addColorStop(1, leather.inner);
    drawRoundRect(ctx, mx, my, mw, mh, 9, coverGrad, '#0D1310', 2);

    // 硬壳封面压金细线（四角包铜护角）
    ctx.strokeStyle = bookProg.completed ? 'rgba(243, 210, 122, 0.78)' : 'rgba(243, 210, 122, 0.26)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(mx + 3.5, my + 3.5, mw - 7, mh - 7, 7);
    ctx.stroke();

    // 四角复古黄铜包角
    const drawBrassCorner = (bx: number, by: number, sx: number, sy: number) => {
      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(sx, sy);
      ctx.fillStyle = bookProg.completed ? THEME.BRASS : 'rgba(216, 168, 66, 0.58)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(18, 0);
      ctx.lineTo(0, 18);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawBrassCorner(mx + 2, my + 2, 1, 1);
    drawBrassCorner(mx + mw - 2, my + 2, -1, 1);
    drawBrassCorner(mx + 2, my + mh - 2, 1, -1);
    drawBrassCorner(mx + mw - 2, my + mh - 2, -1, -1);

    // 上下中央硬壳书脊凸起压槽
    ctx.fillStyle = leather.inner;
    ctx.fillRect(cx - 22, my + 1, 44, 10);
    ctx.fillRect(cx - 22, my + mh - 11, 44, 10);
    ctx.strokeStyle = 'rgba(243, 210, 122, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 18, my + 2, 36, 7);
    ctx.strokeRect(cx - 18, my + mh - 9, 36, 7);

    // 3. 奶白书页厚度块（左、右、底三边清晰呈现多页纸张层叠！）
    const blockX = mx + 10;
    const blockY = my + 9;
    const blockW = mw - 20;
    const blockH = mh - 18;
    // 底层纸页厚度台阶
    drawRoundRect(ctx, blockX, blockY + 3, blockW, blockH - 3, 4, '#DDD2B8', '#524737', 1.2);
    // 底部书页层叠细横纹
    ctx.strokeStyle = 'rgba(82, 71, 55, 0.32)';
    ctx.lineWidth = 0.8;
    for (let i = 1; i <= 3; i++) {
      const ly = blockY + blockH - i * 2.2;
      ctx.beginPath();
      ctx.moveTo(blockX + 8, ly);
      ctx.lineTo(cx - 6, ly - 1.5);
      ctx.moveTo(cx + 6, ly - 1.5);
      ctx.lineTo(blockX + blockW - 8, ly);
      ctx.stroke();
    }

    // 4. 摊开双页主体（study_manuscript_bg 全不透明铺在纸页块上方，保留真实中缝与绿格）
    const spreadX = blockX + 4;
    const spreadY = blockY;
    const spreadW = blockW - 8;
    const spreadH = blockH - 8;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(spreadX, spreadY, spreadW, spreadH, 3);
    ctx.clip();

    const msBg = AssetLoader.get('study_manuscript_bg');
    if (msBg && typeof ctx.drawImage === 'function') {
      ctx.drawImage(msBg, spreadX, spreadY, spreadW, spreadH);
    } else {
      ctx.fillStyle = '#143326';
      ctx.fillRect(spreadX, spreadY, spreadW, spreadH);
    }

    // 5. 极轻跨页柔光过渡（无重折痕，让中缝跨页贴纸自然连贯）
    const softGutter = ctx.createLinearGradient(cx - 28, 0, cx + 28, 0);
    softGutter.addColorStop(0, 'rgba(110, 82, 46, 0)');
    softGutter.addColorStop(0.48, 'rgba(110, 82, 46, 0.06)');
    softGutter.addColorStop(0.52, 'rgba(255, 252, 244, 0.08)');
    softGutter.addColorStop(1, 'rgba(110, 82, 46, 0)');
    ctx.fillStyle = softGutter;
    ctx.fillRect(cx - 28, spreadY, 56, spreadH);

    ctx.restore();
    ctx.restore();

    // 书页内容安全区
    const pageL = spreadX + 24;
    const pageR = spreadX + spreadW - 24;
    const pageT = spreadY + 12;
    const pageW = pageR - pageL;
    const pageH = spreadH - 22;

    ctx.save();
    ctx.beginPath();
    ctx.rect(pageL - 4, pageT, pageW + 8, pageH);
    ctx.clip();

    if (!this.skillDrawer) {
      hits.add(pageL, pageT, pageW, pageH, () => {
        if (this.selected !== null) {
          this.selected = null;
          this.noteFadeTimer = this.noteFadeDuration;
        }
      });
    }

    // 左页天头页眉：卷名 + 进度（深墨色写在米白纸上）
    this.drawHandText(
      ctx,
      isMaster ? t('meta.header_master') : t('meta.header_book', { title: bookProg.title, unlocked: bookProg.unlocked, total: bookProg.total, pct: bookProg.pct }),
      pageL + 10,
      pageT + 18,
      {
        size: 17,
        bold: true,
        color: bookProg.completed || isMaster ? '#92400E' : INK_DARK,
      }
    );
    if (bookProg.completed && !isMaster) {
      const compMini = AssetLoader.get('stamp_completed_100');
      if (compMini && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.translate(Math.min(cx - 24, pageL + 246), pageT + 18);
        ctx.rotate(-0.12);
        ctx.drawImage(compMini, -16, -16, 32, 32);
        ctx.restore();
      }
    }

    // 右页天头页眉
    if (isMaster) {
      this.drawHandText(
        ctx,
        t('meta.header_master_right', { lv: sealInfo.level, done: sealInfo.completedBooks }),
        pageR - 8,
        pageT + 18,
        {
          size: 14.5,
          bold: true,
          color: '#92400E',
          align: 'right',
        }
      );
    } else {
      const fusion = aligned.fusion;
      const fUnl = ast.unlockedFusions.includes(fusion.id);
      const fReach = !fUnl && this.canUnlockNodeReady(ast, 'fusion', fusion.id).ok;
      const fHitW = isCJKLocale() ? Math.min(240, Math.floor(pageW * 0.42)) : Math.min(310, Math.floor(pageW * 0.5));
      const fHitX = pageR - fHitW - 4;
      const fHitY = pageT + 3;
      const fHov = !IS_MOBILE && !this.skillDrawer && hits.isHovered(fHitX, fHitY, fHitW, 28);

      const waxImg = AssetLoader.get('stamp_fusion_wax');
      if (waxImg && typeof ctx.drawImage === 'function') {
        ctx.save();
        const pulse = fReach ? 1 + 0.06 * Math.sin(this.animTime * 4) : 1;
        ctx.translate(fHitX + 16, fHitY + 15);
        ctx.scale(pulse, pulse);
        if (!fUnl && !fReach) ctx.globalAlpha = 0.72;
        ctx.drawImage(waxImg, -14, -14, 28, 28);
        ctx.restore();
      }
      const fLinkFit = fitTextWithShrink(ctx, t('meta.fusion_link', { name: fusion.name }), fHitW - 36, 14, { minSize: 12, bold: true });
      this.drawHandText(
        ctx,
        fLinkFit.text,
        fHitX + 34,
        fHitY + 15,
        {
          size: fLinkFit.size,
          bold: true,
          color: fUnl ? '#92400E' : fReach || fHov ? INK_RED : INK_DARK,
        }
      );
      this.drawSketchRule(
        ctx,
        fHitX + 34,
        fHitY + 26,
        fHitX + fHitW - 4,
        fHitY + 26,
        fUnl ? '#B45309' : fReach || fHov ? INK_RED : 'rgba(110, 88, 56, 0.35)',
        `fusion_${fusion.id}`,
        fHov ? 1.8 : 1.1,
        !fUnl
      );
      if (!this.skillDrawer) {
        hits.add(fHitX, fHitY, fHitW, 28, () => this.selectNode({ kind: 'fusion', id: fusion.id }));
      }
    }

    // 页眉手绘细分隔线（贯通双页）
    this.drawSketchRule(ctx, pageL + 8, pageT + 36, pageR - 8, pageT + 36, 'rgba(110, 88, 56, 0.28)', 'hdr_full', 1.1);

    // 切书翻页扫光动效
    const flipP = this.bookFlipTimer > 0 ? 1 - this.bookFlipTimer / this.bookFlipDuration : 1;
    ctx.save();
    if (flipP < 1) {
      ctx.globalAlpha = 0.35 + easeOutCubic(flipP) * 0.65;
    }
    const posMap =
      this.openBookKind === 'master'
        ? this.renderMasterOverviewSpread(ctx, hits, league, pageL, pageT + 40, pageW, pageH - 54, onSave)
        : this.openBookKind === 'style'
        ? this.renderStyleManuscriptTree(ctx, hits, league, pageL, pageT + 40, pageW, pageH - 54, aligned.style, pt)
        : this.renderSystemManuscriptTree(ctx, hits, league, pageL, pageT + 40, pageW, pageH - 54, aligned.system, pt);
    ctx.restore();

    // 书页地脚手写页码
    const leftFooter = isMaster ? t('meta.footer_master_l') : this.openBookKind === 'style' ? t('meta.footer_style_l') : t('meta.footer_sys_l');
    const rightFooter = isMaster ? t('meta.footer_master_r') : this.openBookKind === 'style' ? t('meta.footer_style_r') : t('meta.footer_sys_r');
    this.drawHandText(ctx, `— ${leftFooter} —`, pageL + pageW * 0.24, pageT + pageH - 6, {
      size: 10.5,
      italic: true,
      color: 'rgba(92, 76, 52, 0.58)',
      align: 'center',
    });
    this.drawHandText(ctx, `— ${rightFooter} —`, pageL + pageW * 0.76, pageT + pageH - 6, {
      size: 10.5,
      italic: true,
      color: 'rgba(92, 76, 52, 0.58)',
      align: 'center',
    });

    if (flipP < 1) {
      const sweepX = pageL + pageW * (1 - easeOutCubic(flipP));
      const grad = ctx.createLinearGradient(sweepX - 56, 0, sweepX + 56, 0);
      grad.addColorStop(0, 'rgba(255, 248, 228, 0)');
      grad.addColorStop(0.45, 'rgba(255, 248, 228, 0.22)');
      grad.addColorStop(0.55, 'rgba(8, 18, 14, 0.28)');
      grad.addColorStop(1, 'rgba(8, 18, 14, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(sweepX - 56, pageT, 112, pageH);
    }

    ctx.restore();
    return posMap;
  }

  /**
   * 战术流派手稿页（主教练的插画手账 / 战术图鉴）：
   * - 每半页 9 张大插图（6 手牌 + 3 主动绝技），按体量错落排布（主动绝技大拍立得 > 2费博弈卡中幅画片 > 1费稳健卡小邮票）
   * - 被动节点退为 20~22px 复古小方章，直接骑在手绘引线中点
   * - 手绘红蓝笔曲线引线 + 未解锁泛黄铅笔草稿质感 + 悬停平滑浮起 1.2×
   */
  private renderStyleManuscriptTree(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    ax: number,
    ay: number,
    aw: number,
    ah: number,
    style: TacticalStyle,
    pt: number
  ): Map<string, CanvasNodePos> {
    this.hasNodeHoverAnim = false;
    const ast = league.getV6Astrolabe();
    const styleInfo = STYLE_LABELS[style];
    const originId = STYLE_ORIGIN_PASSIVE[style];
    const stylePassives = V6_STYLE_PASSIVES.filter(p => p.style === style);
    const styleDirs = V6_DIRECTIVES.filter(d => d.source === 'style' && d.style === style);
    const styleSkills = V6_ACTIVE_SKILLS.filter(s => s.source === 'style' && s.style === style);

    const unlockedPassives = new Set(ast.unlockedPassives);
    const unlockedDirs = new Set(ast.unlockedDirectives);
    const unlockedSkills = new Set(ast.unlockedSkills);
    const equippedPool = new Set(ast.checkpointPools[this.activeCheckpoint] ?? []);
    const posMap = new Map<string, CanvasNodePos>();

    const centerX = ax + Math.round(aw / 2);
    const leftInnerX = centerX - 28;
    const leftOuterX = ax + 8;
    const rightInnerX = centerX + 28;
    const rightOuterX = ax + aw - 8;

    // 中缝上方：流派起点印章
    const originY = ay + Math.round(ah * 0.145);
    posMap.set(`passive:${originId}`, {
      x: centerX,
      y: originY,
      r: 22,
      unlocked: unlockedPassives.has(originId),
      reachable: !unlockedPassives.has(originId) && this.canUnlockNodeReady(ast, 'passive', originId).ok,
      color: styleInfo.color,
    });

    // 每半页 9 张主角贴纸的错落坐标与差异化尺寸（打破整齐网格，拉开大/中/小手账体量）
    interface StickerSpec {
      kind: 'directive' | 'skill';
      id: string;
      key: string;
      x: number;
      y: number;
      w: number;
      h: number;
      tilt: number;
      variant: 'hero' | 'medium' | 'stamp';
      unlocked: boolean;
      reachable: boolean;
    }
    const stickers: StickerSpec[] = [];
    const steadyKeyByBranchZone = new Map<string, string>();

    // 左右半页采用不对称手账错落构图（tX: 0=近中缝 → 1=近书边, tY: 0..1 占满底部 25% 白纸）
    const slotPresets: Record<'DEF' | 'ATK', Array<Record<'steady' | 'gamble' | 'skill', { tx: number; ty: number; w: number; h: number }>>> = {
      DEF: [
        {
          steady: { tx: 0.18, ty: 0.21, w: 45, h: 44 },
          gamble: { tx: 0.53, ty: 0.15, w: 52, h: 49 },
          skill: { tx: 0.86, ty: 0.24, w: 58, h: 60 },
        },
        {
          skill: { tx: 0.19, ty: 0.50, w: 60, h: 56 },
          steady: { tx: 0.54, ty: 0.47, w: 46, h: 43 },
          gamble: { tx: 0.87, ty: 0.55, w: 51, h: 54 },
        },
        {
          steady: { tx: 0.21, ty: 0.79, w: 44, h: 46 },
          gamble: { tx: 0.56, ty: 0.84, w: 54, h: 49 },
          skill: { tx: 0.86, ty: 0.78, w: 57, h: 59 },
        },
      ],
      ATK: [
        {
          steady: { tx: 0.19, ty: 0.17, w: 46, h: 44 },
          skill: { tx: 0.55, ty: 0.22, w: 59, h: 57 },
          gamble: { tx: 0.87, ty: 0.15, w: 51, h: 53 },
        },
        {
          gamble: { tx: 0.20, ty: 0.49, w: 53, h: 49 },
          steady: { tx: 0.54, ty: 0.51, w: 44, h: 45 },
          skill: { tx: 0.86, ty: 0.46, w: 57, h: 60 },
        },
        {
          steady: { tx: 0.22, ty: 0.81, w: 45, h: 43 },
          skill: { tx: 0.56, ty: 0.78, w: 60, h: 56 },
          gamble: { tx: 0.87, ty: 0.84, w: 52, h: 50 },
        },
      ],
    };

    const mapHalfX = (tendency: 'ATK' | 'DEF', tx: number): number => {
      if (tendency === 'ATK') return Math.round(rightInnerX + (rightOuterX - rightInnerX) * tx);
      return Math.round(leftInnerX - (leftInnerX - leftOuterX) * tx);
    };
    const mapPageY = (ty: number): number => Math.round(ay + 24 + (ah - 42) * ty);

    for (const tendency of ['DEF', 'ATK'] as const) {
      (['ATT', 'MID', 'DEF'] as const).forEach((zone, zIdx) => {
        const preset = slotPresets[tendency][zIdx];
        const steady = styleDirs.find(d => d.tendency === tendency && d.zone === zone && d.route === 'steady');
        const gamble = styleDirs.find(d => d.tendency === tendency && d.zone === zone && d.route === 'gamble');
        const sk = styleSkills.find(s => s.tendency === tendency && s.zone === zone);

        const pushSticker = (
          kind: 'directive' | 'skill',
          id: string,
          slot: { tx: number; ty: number; w: number; h: number },
          variant: 'hero' | 'medium' | 'stamp',
          unlocked: boolean,
          reachable: boolean,
          color: string
        ) => {
          const jx = (hashSeed(`${id}_jx`) - 0.5) * 6;
          const jy = (hashSeed(`${id}_jy`) - 0.5) * 8;
          const x = Math.round(mapHalfX(tendency, slot.tx) + jx);
          const y = Math.round(mapPageY(slot.ty) + jy);
          const tilt = (hashSeed(`${id}_tl`) - 0.5) * 0.145; // ±4.2° 随性倾角
          const key = `${kind}:${id}`;
          const r = Math.round(Math.max(slot.w, slot.h) / 2);
          posMap.set(key, { x, y, r, unlocked, reachable, color });
          stickers.push({ kind, id, key, x, y, w: slot.w, h: slot.h, tilt, variant, unlocked, reachable });
        };

        if (steady) {
          steadyKeyByBranchZone.set(`${tendency}_${zIdx}`, `directive:${steady.id}`);
          pushSticker(
            'directive',
            steady.id,
            preset.steady,
            'stamp',
            unlockedDirs.has(steady.id),
            !unlockedDirs.has(steady.id) && this.canUnlockNodeReady(ast, 'directive', steady.id).ok,
            ZONE_COLOR[steady.zone]
          );
        }
        if (gamble) {
          pushSticker(
            'directive',
            gamble.id,
            preset.gamble,
            'medium',
            unlockedDirs.has(gamble.id),
            !unlockedDirs.has(gamble.id) && this.canUnlockNodeReady(ast, 'directive', gamble.id).ok,
            ZONE_COLOR[gamble.zone]
          );
        }
        if (sk) {
          pushSticker(
            'skill',
            sk.id,
            preset.skill,
            'hero',
            unlockedSkills.has(sk.id),
            !unlockedSkills.has(sk.id) && this.canUnlockNodeReady(ast, 'skill', sk.id).ok,
            CHALK_WARM
          );
        }
      });
    }

    const selectedKey = this.targetToKey(this.selected);
    const focusKey = this.dockHoveredNodeKey ?? selectedKey;

    // 绘制手账红蓝笔曲线引线，并顺便计算骑线被动小方章的中点坐标
    const drawCoachEdge = (
      fromKey: string,
      toKey: string,
      accent: string,
      bend = 16,
      arrowOffset = 26
    ): { mx: number; my: number } | null => {
      const a = posMap.get(fromKey);
      const b = posMap.get(toKey);
      if (!a || !b) return null;
      const bothUnl = a.unlocked && b.unlocked;
      const canNext = a.unlocked && !b.unlocked;
      const isHi = focusKey && (focusKey === fromKey || focusKey === toKey);
      if (bothUnl) {
        return this.drawCurvedCoachLine(ctx, a.x, a.y, b.x, b.y, `${fromKey}_${toKey}`, {
          color: isHi ? '#B45309' : accent,
          width: isHi ? 2.8 : 2.0,
          bend,
          doubleStroke: true,
        });
      } else if (canNext) {
        return this.drawCurvedCoachLine(ctx, a.x, a.y, b.x, b.y, `${fromKey}_${toKey}`, {
          color: isHi ? '#DC2626' : INK_RED,
          width: 1.9,
          bend,
          dashed: true,
          arrow: true,
          arrowOffset,
        });
      }
      return this.drawCurvedCoachLine(ctx, a.x, a.y, b.x, b.y, `${fromKey}_${toKey}`, {
        color: 'rgba(116, 96, 66, 0.28)',
        width: 1.25,
        bend,
        dashed: true,
      });
    };

    // 主干曲线串联（中缝起点 -> 前场稳健 -> 中场稳健 -> 后场稳健 -> 完本印），被动小章骑在中点
    for (const tendency of ['DEF', 'ATK'] as const) {
      const isAtk = tendency === 'ATK';
      const brChar = isAtk ? 'a' : 'd';
      const lineInk = isAtk ? 'rgba(153, 27, 27, 0.78)' : 'rgba(26, 74, 118, 0.80)';
      const s0 = steadyKeyByBranchZone.get(`${tendency}_0`);
      const s1 = steadyKeyByBranchZone.get(`${tendency}_1`);
      const s2 = steadyKeyByBranchZone.get(`${tendency}_2`);

      const p1 = stylePassives.find(x => x.id.endsWith(`_${brChar}1`));
      const p2 = stylePassives.find(x => x.id.endsWith(`_${brChar}2`));
      const p3 = stylePassives.find(x => x.id.endsWith(`_${brChar}3`));
      const p4 = stylePassives.find(x => x.id.endsWith(`_${brChar}4`));

      // 起点 -> 前场稳健（若该侧有独立 step1 被动，则骑在起点大弧线上）
      if (s0) {
        const mid0 = drawCoachEdge(`passive:${originId}`, s0, lineInk, isAtk ? -22 : 22, 24);
        if (p1 && p1.id !== originId && mid0) {
          posMap.set(`passive:${p1.id}`, {
            x: Math.round(mid0.mx),
            y: Math.round(mid0.my),
            r: 11,
            unlocked: unlockedPassives.has(p1.id),
            reachable: !unlockedPassives.has(p1.id) && this.canUnlockNodeReady(ast, 'passive', p1.id).ok,
            color: CHALK_WHITE,
          });
        }
      }
      // 前场稳健 -> 中场稳健（step2 被动骑在中点）
      if (s0 && s1) {
        const mid1 = drawCoachEdge(s0, s1, lineInk, isAtk ? 20 : -20, 24);
        if (p2 && mid1) {
          posMap.set(`passive:${p2.id}`, {
            x: Math.round(mid1.mx),
            y: Math.round(mid1.my),
            r: 11,
            unlocked: unlockedPassives.has(p2.id),
            reachable: !unlockedPassives.has(p2.id) && this.canUnlockNodeReady(ast, 'passive', p2.id).ok,
            color: CHALK_WHITE,
          });
        }
      }
      // 中场稳健 -> 后场稳健（step3 被动骑在中点）
      if (s1 && s2) {
        const mid2 = drawCoachEdge(s1, s2, lineInk, isAtk ? -20 : 20, 24);
        if (p3 && mid2) {
          posMap.set(`passive:${p3.id}`, {
            x: Math.round(mid2.mx),
            y: Math.round(mid2.my),
            r: 11,
            unlocked: unlockedPassives.has(p3.id),
            reachable: !unlockedPassives.has(p3.id) && this.canUnlockNodeReady(ast, 'passive', p3.id).ok,
            color: CHALK_WHITE,
          });
        }
      }
      // 后场稳健 -> step4 ★稀有被动（短引线挂向中缝下侧）
      if (s2 && p4) {
        const rareDx = isCJKLocale() ? 24 : 60;
        posMap.set(`passive:${p4.id}`, {
          x: centerX + (isAtk ? rareDx : -rareDx),
          y: ay + Math.round(ah * 0.88),
          r: 12,
          unlocked: unlockedPassives.has(p4.id),
          reachable: !unlockedPassives.has(p4.id) && this.canUnlockNodeReady(ast, 'passive', p4.id).ok,
          color: CHALK_WARM,
        });
        drawCoachEdge(s2, `passive:${p4.id}`, 'rgba(180, 83, 9, 0.78)', isAtk ? 16 : -16, 16);
      }

      // 同区支线：稳健卡 -> 博弈卡 / 主动绝技
      (['ATT', 'MID', 'DEF'] as const).forEach((zone, zIdx) => {
        const steadyKey = steadyKeyByBranchZone.get(`${tendency}_${zIdx}`);
        if (!steadyKey) return;
        const gamble = styleDirs.find(d => d.tendency === tendency && d.zone === zone && d.route === 'gamble');
        const sk = styleSkills.find(s => s.tendency === tendency && s.zone === zone);
        if (gamble) drawCoachEdge(steadyKey, `directive:${gamble.id}`, 'rgba(180, 83, 9, 0.76)', isAtk ? -14 : 14, 26);
        if (sk) drawCoachEdge(steadyKey, `skill:${sk.id}`, lineInk, isAtk ? 16 : -16, 28);
      });
    }

    const drawChalkPulse = (nx: number, ny: number, nr: number, affordable: boolean, seed: string) => {
      if (!this.highlightUnlockables || !affordable) return;
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 4.8);
      this.drawChalkCircle(ctx, nx, ny, nr + 5 + pulse * 3, '#B45309', 2.2, `${seed}_pulse`, false);
    };

    // 中缝上方：复古流派起点章（如「高压起点」）
    const originPassive = V6_PASSIVE_MAP[originId];
    const originPos = posMap.get(`passive:${originId}`);
    if (originPassive && originPos) {
      const isSel = focusKey === `passive:${originId}`;
      const hov = !IS_MOBILE && !this.skillDrawer && hits.isHovered(originPos.x - 25, originPos.y - 18, 50, 36);
      const sc = this.stepNodeHoverScale(`passive:${originId}`, hov, 1.12);
      ctx.save();
      ctx.translate(originPos.x, originPos.y);
      ctx.rotate(-0.05);
      ctx.scale(sc, sc);
      ctx.fillStyle = originPos.unlocked ? '#F4F9F7' : '#FAF3E1';
      ctx.strokeStyle = isSel || hov ? INK_RED : originPos.unlocked ? '#1D5E6F' : '#8C7A5B';
      ctx.lineWidth = isSel || hov ? 2.0 : 1.5;
      ctx.beginPath();
      ctx.roundRect(-24, -17, 48, 34, 4);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 0.8;
      ctx.strokeRect(-21, -14, 42, 28);
      this.drawHandText(ctx, styleInfo.short, 0, -5, { size: 11.5, bold: true, color: originPos.unlocked ? '#144B5A' : INK_MUTED, align: 'center' });
      this.drawHandText(ctx, t('meta.origin_short'), 0, 7, { size: 10.5, bold: true, color: originPos.unlocked ? '#144B5A' : INK_MUTED, align: 'center' });
      ctx.restore();
      drawChalkPulse(originPos.x, originPos.y, 24, !originPos.unlocked && originPos.reachable && pt >= originPassive.unlockCost, originId);
      if (!this.skillDrawer) {
        hits.addTouchTarget(originPos.x - 24, originPos.y - 17, 48, 34, () => this.selectNode({ kind: 'passive', id: originId }), 38);
      }
    }

    // 骑线被动小方章（20~24px）
    for (const p of stylePassives) {
      if (p.id === originId) continue;
      const key = `passive:${p.id}`;
      const pos = posMap.get(key);
      if (!pos) continue;
      const isSel = focusKey === key;
      const isRare = p.tier === 'rare';
      const baseSz = isRare ? 24 : 20;
      const hov = !IS_MOBILE && !this.skillDrawer && hits.isHovered(pos.x - 14, pos.y - 14, 28, 28);
      const sc = this.stepNodeHoverScale(key, hov, 1.2);
      const badgeFill = isRare ? '#B45309' : p.tendency === 'ATK' ? '#991B1B' : '#1D5E6F';

      this.drawVintagePassiveStamp(ctx, pos.x, pos.y, baseSz, p, {
        unlocked: pos.unlocked,
        reachable: pos.reachable,
        selected: isSel,
        hovered: hov,
        fillHex: badgeFill,
        scale: sc,
      });
      drawChalkPulse(pos.x, pos.y, baseSz / 2 + 2, !pos.unlocked && pos.reachable && pt >= p.unlockCost, p.id);

      if (isSel || hov || isRare) {
        const rawPLabel = isRare ? `★${p.name}` : p.name;
        const pMaxW = isCJKLocale() ? (isRare ? 80 : 84) : 112;
        this.drawNoteLabelWrapped(ctx, rawPLabel, pos.x, pos.y + baseSz / 2 + 10, pMaxW, isSel ? INK_RED : isRare ? '#92400E' : INK_DARK, true, 9.5, 2);
      }
      if (!this.skillDrawer) {
        hits.addTouchTarget(pos.x - 14, pos.y - 14, 28, 28, () => this.selectNode({ kind: 'passive', id: p.id }), 32);
      }
    }

    // 渲染单张主角拍立得 / 贴纸（支持悬停平滑放大 1.2× 并置顶重绘）
    const drawStickerItem = (item: StickerSpec, hov: boolean, sc: number) => {
      const isSel = focusKey === item.key;
      const artState: 'unlocked' | 'reachable' | 'locked' = item.unlocked ? 'unlocked' : item.reachable ? 'reachable' : 'locked';
      const liftPx = (sc - 1) * 18;
      const chin = item.variant === 'hero' ? 12 : item.variant === 'medium' ? 9 : 7;
      const pad = item.variant === 'stamp' ? 3 : 3.5;
      const frameW = item.w;
      const frameH = item.h;
      const imgW = frameW - pad * 2;
      const imgH = frameH - pad - chin;

      ctx.save();
      ctx.translate(item.x, item.y - liftPx);
      ctx.rotate(item.tilt * (1 - (sc - 1) * 2.2)); // 悬停拎起时略微回正
      ctx.scale(sc, sc);

      // 悬停加深浮起阴影，像拎起一张拍立得照片
      ctx.fillStyle = hov ? 'rgba(18, 12, 6, 0.34)' : item.unlocked ? 'rgba(36, 26, 14, 0.22)' : 'rgba(36, 26, 14, 0.08)';
      ctx.beginPath();
      ctx.roundRect(-frameW / 2 + (hov ? 4.5 : 2), -frameH / 2 + (hov ? 6 : 2.5), frameW, frameH, item.variant === 'hero' ? 4 : 2.5);
      ctx.fill();

      // 纸框底色
      ctx.fillStyle = item.unlocked ? '#FFFDF7' : item.reachable ? '#FAF4E4' : '#F4ECDA';
      ctx.beginPath();
      ctx.roundRect(-frameW / 2, -frameH / 2, frameW, frameH, item.variant === 'hero' ? 4 : 2.5);
      ctx.fill();

      if (item.kind === 'directive') {
        const d = V6_DIRECTIVE_MAP[item.id];
        if (d) {
          const dImg = AssetLoader.get(getDirectiveAssetId({ id: d.id, source: d.source, style: d.style, system: d.defenseSystem, tendency: d.tendency, zone: d.zone }));
          const drew = this.drawScrapbookIllustration(ctx, dImg, -frameW / 2 + pad, -frameH / 2 + pad, imgW, imgH, artState, 2);
          if (!drew) {
            drawIcon(ctx, d.tendency === 'ATK' ? 'sword' : 'shield', 0, -chin / 3, Math.min(imgW, imgH) * 0.45, item.unlocked ? ZONE_COLOR[d.zone] : '#786B59');
          }
        }
      } else {
        const sk = V6_ACTIVE_SKILL_MAP[item.id];
        if (sk) {
          const skImg = AssetLoader.get(getSkillAssetId(sk.id, sk.style, sk.tendency));
          const drew = this.drawScrapbookIllustration(ctx, skImg, -frameW / 2 + pad, -frameH / 2 + pad, imgW, imgH, artState, 2.5);
          if (!drew) {
            this.drawChalkGlyph(ctx, STYLE_GLYPH[style], 0, -chin / 3, Math.min(imgW, imgH) * 0.65, item.unlocked ? '#92400E' : '#786B59', INK_RED, !item.unlocked);
          }
        }
      }

      // 边框：已解锁深墨实框 / 可解锁红笔虚线框 / 未解锁浅铅笔虚线框
      const isEq =
        item.kind === 'directive' ? equippedPool.has(item.id) : ast.equippedSkills.includes(item.id);
      ctx.strokeStyle = isSel || hov ? INK_RED : isEq ? INK_GREEN : item.unlocked ? (item.variant === 'hero' ? '#9A6B16' : '#3B3124') : item.reachable ? INK_RED : 'rgba(116, 96, 66, 0.42)';
      ctx.lineWidth = isSel || hov || isEq ? 2.0 : item.reachable ? 1.5 : 1.15;
      if (!item.unlocked) ctx.setLineDash([3.5, 3]);
      ctx.beginPath();
      ctx.roundRect(-frameW / 2, -frameH / 2, frameW, frameH, item.variant === 'hero' ? 4 : 2.5);
      ctx.stroke();
      ctx.setLineDash([]);

      // 已解锁贴半透明和纸胶带
      if (item.unlocked && item.variant !== 'stamp') {
        this.drawTapeStrip(ctx, 0, -frameH / 2, item.variant === 'hero' ? 18 : 14, 5, -item.tilt * 0.5);
      }

      // 右上角徽标（手牌 TP 费 / 绝技 F 键 / 未解锁小锁）
      if (item.kind === 'directive') {
        const d = V6_DIRECTIVE_MAP[item.id];
        if (d) {
          const bx = frameW / 2 - 4;
          const by = -frameH / 2 + 4;
          ctx.fillStyle = '#F5ECD6';
          ctx.beginPath();
          ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = d.tpCost === 1 ? '#9A6B16' : INK_RED;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.font = `bold 10.5px ${THEME.NUM_FONT_FAMILY}`;
          ctx.fillStyle = d.tpCost === 1 ? '#784F0A' : INK_RED;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${d.tpCost}`, bx, by + 0.5);
        }
      } else {
        const eqIdx = ast.equippedSkills.indexOf(item.id);
        if (eqIdx >= 0) {
          ctx.fillStyle = '#F3E09C';
          ctx.strokeStyle = '#6E4E16';
          ctx.lineWidth = 1;
          ctx.fillRect(-frameW / 2 - 2, -frameH / 2 - 4, 22, 13);
          ctx.strokeRect(-frameW / 2 - 2, -frameH / 2 - 4, 22, 13);
          ctx.font = `bold 10px ${THEME.NUM_FONT_FAMILY}`;
          ctx.fillStyle = INK_DARK;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`F${eqIdx + 1}`, -frameW / 2 + 9, -frameH / 2 + 2.5);
        }
      }

      // 手牌卫星金星
      if (item.kind === 'directive') {
        const sats = ast.directiveSatellites[item.id] ?? [];
        if (sats.length > 0) {
          const starImg = AssetLoader.get('study_redpen_star');
          for (let s = 0; s < sats.length; s++) {
            const sx = -(sats.length - 1) * 4.5 + s * 9;
            const sy = frameH / 2 - chin / 2 + 0.5;
            if (starImg && typeof ctx.drawImage === 'function') ctx.drawImage(starImg, sx - 4.5, sy - 4.5, 9, 9);
            else {
              ctx.fillStyle = '#B45309';
              ctx.beginPath();
              ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
      ctx.restore();

      // 高亮可解锁脉冲圈
      const cost = item.kind === 'directive' ? (V6_DIRECTIVE_MAP[item.id]?.unlockCost ?? 1) : (V6_ACTIVE_SKILL_MAP[item.id]?.unlockCost ?? 2);
      drawChalkPulse(item.x, item.y, Math.max(frameW, frameH) / 2 + 2, !item.unlocked && item.reachable && pt >= cost, item.id);

      // 完整标签（中文单行，英文自适应缩字/2行折行避免截断）
      const rawName = item.kind === 'directive' ? (V6_DIRECTIVE_MAP[item.id]?.name ?? '') : (V6_ACTIVE_SKILL_MAP[item.id]?.name ?? '');
      const lblY = item.y + (frameH * sc) / 2 + 9 - liftPx * 0.4;
      this.drawNoteLabelWrapped(
        ctx,
        rawName,
        item.x,
        lblY,
        isCJKLocale() ? 102 : 96,
        isSel || hov ? INK_RED : isEq ? INK_GREEN : item.unlocked ? INK_DARK : '#6E6252',
        isEq || isSel || hov || item.variant === 'hero',
        10.5,
        2,
        isEq ? INK_GREEN : isSel ? INK_RED : undefined
      );
    };

    // 第一遍绘制普通贴纸，悬停项延迟到最顶层绘制，避免被相邻贴纸遮挡
    let hoveredRender: { item: StickerSpec; sc: number } | null = null;
    for (const item of stickers) {
      const hov = !IS_MOBILE && !this.skillDrawer && hits.isHovered(item.x - item.w / 2 - 3, item.y - item.h / 2 - 3, item.w + 6, item.h + 6);
      const sc = this.stepNodeHoverScale(item.key, hov, 1.2);
      if (!this.skillDrawer) {
        hits.addTouchTarget(item.x - item.w / 2, item.y - item.h / 2, item.w, item.h, () => this.selectNode({ kind: item.kind, id: item.id }), 42);
      }
      if (hov || sc > 1.02) {
        hoveredRender = { item, sc };
      } else {
        drawStickerItem(item, false, sc);
      }
    }
    if (hoveredRender) {
      drawStickerItem(hoveredRender.item, true, hoveredRender.sc);
    }

    return posMap;
  }

  /**
   * 第十本书：《足球大师》双页总览
   * 左页：宗师印当前等级与阶梯加成；右页：另外九本战术书进度总览（点击直达）
   */
  private renderMasterOverviewSpread(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    ax: number,
    ay: number,
    aw: number,
    ah: number,
    onSave: () => void
  ): Map<string, CanvasNodePos> {
    const ast = league.getV6Astrolabe();
    const sealInfo = getMasterySealLevelInfo(ast);
    const allBooks = getAllTacticalBooksProgress(ast);
    const cx = ax + Math.round(aw / 2);
    const leftW = cx - ax - 14;
    const rightX = cx + 14;
    const rightW = ax + aw - rightX;

    // 左页：宗师印等级与阶梯
    const badgeY = ay + 12;
    drawRoundRect(ctx, ax + 4, badgeY, leftW - 8, 86, 8, 'rgba(255, 252, 244, 0.78)', 'rgba(146, 64, 14, 0.45)', 1.3);
    const sealImg = AssetLoader.get(getSealRankAssetId(sealInfo.level));
    if (sealImg && typeof ctx.drawImage === 'function') {
      ctx.drawImage(sealImg, ax + 14, badgeY + 15, 56, 56);
    }
    this.drawHandText(ctx, t('meta.seal_lv_max', { lv: sealInfo.level, max: sealInfo.maxLevel }), ax + 80, badgeY + 26, {
      size: 16,
      bold: true,
      color: '#92400E',
    });
    this.drawHandText(ctx, t('meta.seal_stat_desc', { bonus: sealInfo.allStatBonus }), ax + 80, badgeY + 46, {
      size: 11.5,
      color: INK_MUTED,
    });
    const barX = ax + 80;
    const barW = leftW - 98;
    ctx.fillStyle = 'rgba(116, 96, 66, 0.22)';
    ctx.fillRect(barX, badgeY + 62, barW, 6);
    if (sealInfo.completedBooks > 0) {
      ctx.fillStyle = '#B45309';
      ctx.fillRect(barX, badgeY + 62, Math.max(4, (barW * sealInfo.completedBooks) / 9), 6);
    }

    this.drawHandText(ctx, t('meta.seal_ladder_title'), ax + 6, badgeY + 108, {
      size: 13,
      bold: true,
      color: '#92400E',
    });
    const milestones = [
      { lv: 1, title: t('meta.ms1.title'), desc: t('meta.ms1.desc'), hit: sealInfo.level >= 1 },
      { lv: 3, title: t('meta.ms2.title'), desc: t('meta.ms2.desc'), hit: sealInfo.level >= 3 },
      { lv: 6, title: t('meta.ms3.title'), desc: t('meta.ms3.desc'), hit: sealInfo.level >= 6 },
      { lv: 9, title: t('meta.ms4.title'), desc: t('meta.ms4.desc'), hit: sealInfo.level >= 9 },
    ];
    milestones.forEach((m, i) => {
      const my = badgeY + 126 + i * 64;
      drawRoundRect(
        ctx,
        ax + 4,
        my,
        leftW - 8,
        56,
        6,
        m.hit ? 'rgba(254, 243, 199, 0.85)' : 'rgba(255, 252, 244, 0.56)',
        m.hit ? '#B45309' : 'rgba(116, 96, 66, 0.30)',
        m.hit ? 1.5 : 1
      );
      this.drawHandText(ctx, m.hit ? `★ ${m.title}` : m.title, ax + 14, my + 19, {
        size: 12.5,
        bold: true,
        color: m.hit ? '#92400E' : INK_DARK,
      });
      this.drawHandText(ctx, fitText(ctx, m.desc, leftW - 28, 11.5), ax + 14, my + 39, {
        size: 11.5,
        color: m.hit ? '#78350F' : INK_MUTED,
      });
    });

    // 右页：另外九本书进度总览（点击直达）
    this.drawHandText(ctx, t('meta.nine_books_title'), rightX, ay + 18, {
      size: 13.5,
      bold: true,
      color: '#92400E',
    });
    const rowH = 34;
    const rowGap = 6;
    const listTop = ay + 34;
    allBooks.forEach((b, idx) => {
      const ry = listTop + idx * (rowH + rowGap);
      const hov = !IS_MOBILE && !this.skillDrawer && hits.isHovered(rightX, ry, rightW - 4, rowH);
      drawRoundRect(
        ctx,
        rightX,
        ry,
        rightW - 4,
        rowH,
        5,
        hov ? 'rgba(254, 243, 199, 0.92)' : 'rgba(255, 252, 244, 0.72)',
        b.completed ? '#B45309' : hov ? INK_RED : 'rgba(116, 96, 66, 0.32)',
        b.completed || hov ? 1.4 : 1
      );
      const thumbImg = AssetLoader.get(getBookSpineAssetId(b.book));
      if (thumbImg && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(rightX + 5, ry + 5, 24, 24, 3);
        ctx.clip();
        ctx.drawImage(thumbImg, rightX + 5, ry + 5, 24, 24);
        ctx.restore();
      }
      this.drawHandText(ctx, fitText(ctx, b.title, 108, 12, true), rightX + 35, ry + 17, {
        size: 12,
        bold: true,
        color: b.completed ? '#92400E' : INK_DARK,
      });
      const rBarX = rightX + 148;
      const rBarW = rightW - 216;
      ctx.fillStyle = 'rgba(116, 96, 66, 0.20)';
      ctx.fillRect(rBarX, ry + 15, rBarW, 4);
      if (b.pct > 0) {
        ctx.fillStyle = b.completed ? '#B45309' : b.color;
        ctx.fillRect(rBarX, ry + 15, Math.max(3, (rBarW * b.pct) / 100), 4);
      }
      this.drawHandText(ctx, b.completed ? '★ 100%' : `${b.unlocked}/${b.total} (${b.pct}%)`, rightX + rightW - 10, ry + 17, {
        size: 10.5,
        bold: b.completed,
        color: b.completed ? '#92400E' : INK_MUTED,
        align: 'right',
      });
      if (!this.skillDrawer) {
        hits.add(rightX, ry, rightW - 4, rowH, () => {
          SoundEngine.playClick();
          this.bookDrawFromRect = { x: rightX + 5, y: ry + 5, w: 24, h: 24 };
          this.bookDrawTarget = b.book;
          this.bookDrawTimer = this.bookDrawDuration;
          league.selectV6Book(b.book);
          this.openBookKind = b.book.kind;
          this.selected = null;
          this.bookFlipTimer = this.bookFlipDuration;
          this.noteFadeTimer = this.noteFadeDuration;
          onSave();
        });
      }
    });

    return new Map<string, CanvasNodePos>();
  }

  /**
   * 基础防线手稿页（同款手账画册思路）：
   * - 上半区：4 枚防线基石小方章嵌在弧形手绘引线上
   * - 下半区：把所选阵型的攻/守手牌与阵型绝技放大为错落拍立得大插图，攻/守被动化作引线上的复古小方章
   */
  private renderSystemManuscriptTree(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    ax: number,
    ay: number,
    aw: number,
    ah: number,
    system: DefenseSystem,
    pt: number
  ): Map<string, CanvasNodePos> {
    this.hasNodeHoverAnim = false;
    const ast = league.getV6Astrolabe();
    const club = league.getUserClub();
    const sysInfo = SYSTEM_LABELS[system];
    const sysPassives = V6_SYSTEM_PASSIVES.filter(p => p.system === system);
    const unlockedPassives = new Set(ast.unlockedPassives);
    const unlockedDirs = new Set(ast.unlockedDirectives);
    const unlockedSkills = new Set(ast.unlockedSkills);
    const equippedPool = new Set(ast.checkpointPools[this.activeCheckpoint] ?? []);
    const posMap = new Map<string, CanvasNodePos>();
    const focusKey = this.dockHoveredNodeKey ?? this.targetToKey(this.selected);

    this.drawHandText(ctx, t('meta.sys_foundation_hint'), ax + 12, ay + 14, { size: 12.5, bold: true, color: '#92400E' });

    // 上半区：4 枚基石小方章错落嵌在波浪手绘引线上
    const stepW = Math.floor((aw - 128) / 3);
    const waveOffsets = [-6, 10, -8, 6];
    const baseMainY = ay + 60;
    sysPassives.forEach((sp, idx) => {
      posMap.set(`passive:${sp.id}`, {
        x: ax + 64 + idx * stepW,
        y: baseMainY + (waveOffsets[idx] ?? 0),
        r: idx === 0 ? 15 : 12,
        unlocked: unlockedPassives.has(sp.id),
        reachable: !unlockedPassives.has(sp.id) && this.canUnlockNodeReady(ast, 'passive', sp.id).ok,
        color: sysInfo.color,
      });
    });

    for (let i = 1; i < sysPassives.length; i++) {
      const a = posMap.get(`passive:${sysPassives[i - 1].id}`);
      const b = posMap.get(`passive:${sysPassives[i].id}`);
      if (!a || !b) continue;
      this.drawCurvedCoachLine(ctx, a.x, a.y, b.x, b.y, `sys_arc_${i}`, {
        color: a.unlocked && b.unlocked ? 'rgba(26, 74, 118, 0.82)' : a.unlocked ? INK_RED : 'rgba(116, 96, 66, 0.28)',
        width: a.unlocked && b.unlocked ? 2.1 : 1.7,
        bend: i % 2 === 0 ? -16 : 16,
        dashed: !(a.unlocked && b.unlocked),
        doubleStroke: a.unlocked && b.unlocked,
        arrow: a.unlocked && !b.unlocked,
        arrowOffset: 18,
      });
    }

    sysPassives.forEach((sp, idx) => {
      const key = `passive:${sp.id}`;
      const pos = posMap.get(key)!;
      const isSel = focusKey === key;
      const sz = idx === 0 ? 30 : 23;
      const hov = !IS_MOBILE && !this.skillDrawer && hits.isHovered(pos.x - sz / 2 - 4, pos.y - sz / 2 - 4, sz + 8, sz + 8);
      const sc = this.stepNodeHoverScale(key, hov, 1.18);

      this.drawVintagePassiveStamp(ctx, pos.x, pos.y, sz, sp, {
        unlocked: pos.unlocked,
        reachable: pos.reachable,
        selected: isSel,
        hovered: hov,
        fillHex: sysInfo.color,
        scale: sc,
      });

      if (this.highlightUnlockables && !pos.unlocked && pos.reachable && pt >= sp.unlockCost) {
        const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 4.8);
        this.drawChalkCircle(ctx, pos.x, pos.y, sz / 2 + 5 + pulse * 3, '#B45309', 2.0, `${sp.id}_p`, false);
      }

      this.drawNoteLabelOnPaper(ctx, `${idx + 1}. ${sp.name}`, pos.x, pos.y + sz / 2 + 14, isSel || hov ? INK_RED : pos.unlocked ? INK_DARK : '#6E6252', true, 11.5);
      this.drawHandText(ctx, fitText(ctx, sp.desc, Math.min(138, stepW - 10), 10.5), pos.x, pos.y + sz / 2 + 30, { size: 10.5, color: INK_MUTED, align: 'center' });

      if (!this.skillDrawer) {
        hits.addTouchTarget(pos.x - sz / 2, pos.y - sz / 2, sz, sz, () => this.selectNode({ kind: 'passive', id: sp.id }), 36);
      }
    });

    // 中部阵型索引标签（自动适配 4/8 个阵型不溢出）
    const appY = ay + 126;
    this.drawSketchRule(ctx, ax + 12, appY, ax + aw - 12, appY, 'rgba(110, 88, 56, 0.28)', 'app_div', 1.1, true);
    this.drawHandText(ctx, t('meta.sys_appendix_hint'), ax + 12, appY + 16, { size: 12, italic: true, color: INK_MUTED });

    const formations = SYSTEM_FORMATIONS[system];
    if (!this.selectedFormation || !formations.includes(this.selectedFormation)) {
      this.selectedFormation = formations.includes(club.formation) ? club.formation : formations[0];
    }
    const activeFm = this.selectedFormation;
    const fmGap = 5;
    const fmTabW = Math.min(74, Math.floor((aw - 24 - fmGap * (formations.length - 1)) / formations.length));
    formations.forEach((fm, idx) => {
      const fx = ax + 12 + idx * (fmTabW + fmGap);
      const isAct = fm === activeFm;
      const hov = !IS_MOBILE && !this.skillDrawer && hits.isHovered(fx, appY + 30, fmTabW, 24);
      ctx.save();
      if (isAct) {
        ctx.fillStyle = 'rgba(180, 83, 9, 0.16)';
        ctx.fillRect(fx, appY + 30, fmTabW, 24);
      }
      ctx.strokeStyle = isAct ? '#B45309' : hov ? INK_DARK : 'rgba(116, 96, 66, 0.35)';
      ctx.lineWidth = isAct ? 1.8 : 1;
      ctx.strokeRect(fx, appY + 30, fmTabW, 24);
      this.drawHandText(ctx, fm, fx + fmTabW / 2, appY + 42.5, { size: 11.5, bold: isAct, color: isAct ? '#92400E' : INK_DARK, align: 'center' });
      ctx.restore();
      if (!this.skillDrawer) {
        hits.add(fx, appY + 30, fmTabW, 24, () => {
          SoundEngine.playClick();
          this.selectedFormation = fm;
        });
      }
    });

    // 下半区：阵型手牌与绝技大拍立得画册 + 骑线攻/守被动小方章
    const fmKey = activeFm.replace(/-/g, '');
    const pD = V6_PASSIVE_MAP[`pf_${fmKey}_d`];
    const pA = V6_PASSIVE_MAP[`pf_${fmKey}_a`];
    const dD = V6_DIRECTIVE_MAP[`fm_${fmKey}_def`];
    const dA = V6_DIRECTIVE_MAP[`fm_${fmKey}_atk`];
    const skF = V6_ACTIVE_SKILL_MAP[`sk_f_${fmKey}`];

    const centerX = ax + Math.round(aw / 2);
    const showcaseTop = appY + 68;
    const showcaseH = ah - (showcaseTop - ay) - 10;
    const midY = showcaseTop + Math.round(showcaseH * 0.48);

    const sysOriginPos = posMap.get(`passive:${sysPassives[0]?.id ?? ''}`);
    const anchorTopX = centerX;
    const anchorTopY = appY + 54;

    interface SysSticker {
      kind: 'directive' | 'skill';
      id: string;
      key: string;
      tag: string;
      name: string;
      x: number;
      y: number;
      w: number;
      h: number;
      tilt: number;
      unlocked: boolean;
      reachable: boolean;
      cost: number;
    }
    const sysStickers: SysSticker[] = [];
    if (dD) {
      const unl = unlockedDirs.has(dD.id);
      const reach = !unl && this.canUnlockNodeReady(ast, 'directive', dD.id).ok;
      const pos = { x: ax + Math.round(aw * 0.21), y: midY + 14 };
      posMap.set(`directive:${dD.id}`, { x: pos.x, y: pos.y, r: 30, unlocked: unl, reachable: reach, color: ZONE_COLOR[dD.zone] });
      sysStickers.push({ kind: 'directive', id: dD.id, key: `directive:${dD.id}`, tag: t('meta.tag_fm_def'), name: dD.name, x: pos.x, y: pos.y, w: 58, h: 62, tilt: -0.06, unlocked: unl, reachable: reach, cost: dD.unlockCost });
    }
    if (skF) {
      const unl = unlockedSkills.has(skF.id);
      const reach = !unl && this.canUnlockNodeReady(ast, 'skill', skF.id).ok;
      const pos = { x: centerX, y: midY - 6 };
      posMap.set(`skill:${skF.id}`, { x: pos.x, y: pos.y, r: 34, unlocked: unl, reachable: reach, color: CHALK_WARM });
      sysStickers.push({ kind: 'skill', id: skF.id, key: `skill:${skF.id}`, tag: t('meta.tag_fm_skill'), name: skF.name, x: pos.x, y: pos.y, w: 66, h: 68, tilt: 0.03, unlocked: unl, reachable: reach, cost: skF.unlockCost });
    }
    if (dA) {
      const unl = unlockedDirs.has(dA.id);
      const reach = !unl && this.canUnlockNodeReady(ast, 'directive', dA.id).ok;
      const pos = { x: ax + Math.round(aw * 0.79), y: midY + 10 };
      posMap.set(`directive:${dA.id}`, { x: pos.x, y: pos.y, r: 30, unlocked: unl, reachable: reach, color: ZONE_COLOR[dA.zone] });
      sysStickers.push({ kind: 'directive', id: dA.id, key: `directive:${dA.id}`, tag: t('meta.tag_fm_atk'), name: dA.name, x: pos.x, y: pos.y, w: 60, h: 56, tilt: 0.055, unlocked: unl, reachable: reach, cost: dA.unlockCost });
    }

    // 绘制手绘引线，并把攻/守阵型被动作为 22px 复古小方章骑在引线上
    const drawSysPassiveOnLine = (p: V6PassiveDef | undefined, targetKey: string | null, side: 'def' | 'atk') => {
      if (!p || !targetKey) return;
      const target = posMap.get(targetKey);
      if (!target) return;
      const pUnl = unlockedPassives.has(p.id);
      const pReach = !pUnl && this.canUnlockNodeReady(ast, 'passive', p.id).ok;
      const startX = side === 'def' ? anchorTopX - 44 : anchorTopX + 44;
      const startY = anchorTopY + 8;
      const mid = this.drawCurvedCoachLine(ctx, startX, startY, target.x, target.y, `fm_line_${p.id}`, {
        color: pUnl && target.unlocked ? (side === 'atk' ? 'rgba(153, 27, 27, 0.78)' : 'rgba(26, 74, 118, 0.80)') : pUnl || (sysOriginPos?.unlocked && !pUnl) ? INK_RED : 'rgba(116, 96, 66, 0.28)',
        width: pUnl && target.unlocked ? 2.1 : 1.7,
        bend: side === 'def' ? -22 : 22,
        dashed: !(pUnl && target.unlocked),
        doubleStroke: pUnl && target.unlocked,
        arrow: pUnl && !target.unlocked,
        arrowOffset: 34,
      });
      const px = Math.round(mid.mx);
      const py = Math.round(mid.my);
      const pKey = `passive:${p.id}`;
      posMap.set(pKey, { x: px, y: py, r: 12, unlocked: pUnl, reachable: pReach, color: side === 'atk' ? INK_RED : INK_GREEN });

      // 连向阵型绝技
      if (skF) {
        const skPos = posMap.get(`skill:${skF.id}`);
        if (skPos) {
          this.drawCurvedCoachLine(ctx, px, py, skPos.x, skPos.y, `fm_sk_${p.id}`, {
            color: pUnl && skPos.unlocked ? '#B45309' : pUnl ? INK_RED : 'rgba(116, 96, 66, 0.26)',
            width: pUnl && skPos.unlocked ? 2.0 : 1.5,
            bend: side === 'def' ? 14 : -14,
            dashed: !(pUnl && skPos.unlocked),
            doubleStroke: pUnl && skPos.unlocked,
            arrow: pUnl && !skPos.unlocked,
            arrowOffset: 36,
          });
        }
      }

      const isSel = focusKey === pKey;
      const hov = !IS_MOBILE && !this.skillDrawer && hits.isHovered(px - 14, py - 14, 28, 28);
      const sc = this.stepNodeHoverScale(pKey, hov, 1.2);
      this.drawVintagePassiveStamp(ctx, px, py, 22, p, {
        unlocked: pUnl,
        reachable: pReach,
        selected: isSel,
        hovered: hov,
        fillHex: side === 'atk' ? '#991B1B' : '#1D5E6F',
        scale: sc,
      });
      this.drawNoteLabelWrapped(ctx, p.name, px, py - (isCJKLocale() ? 18 : 24), isCJKLocale() ? 78 : 108, isSel || hov ? INK_RED : pUnl ? INK_DARK : '#6E6252', true, 10, 2);
      if (!this.skillDrawer) {
        hits.addTouchTarget(px - 14, py - 14, 28, 28, () => this.selectNode({ kind: 'passive', id: p.id }), 32);
      }
    };

    drawSysPassiveOnLine(pD, dD ? `directive:${dD.id}` : null, 'def');
    drawSysPassiveOnLine(pA, dA ? `directive:${dA.id}` : null, 'atk');

    const drawSysSticker = (item: SysSticker, hov: boolean, sc: number) => {
      const isSel = focusKey === item.key;
      const isEq = item.kind === 'directive' ? equippedPool.has(item.id) : ast.equippedSkills.includes(item.id);
      const artState: 'unlocked' | 'reachable' | 'locked' = item.unlocked ? 'unlocked' : item.reachable ? 'reachable' : 'locked';
      const liftPx = (sc - 1) * 18;
      const chin = item.kind === 'skill' ? 13 : 10;
      const pad = 3.5;
      const imgW = item.w - pad * 2;
      const imgH = item.h - pad - chin;

      ctx.save();
      ctx.translate(item.x, item.y - liftPx);
      ctx.rotate(item.tilt * (1 - (sc - 1) * 2.2));
      ctx.scale(sc, sc);

      ctx.fillStyle = hov ? 'rgba(18, 12, 6, 0.34)' : item.unlocked ? 'rgba(36, 26, 14, 0.22)' : 'rgba(36, 26, 14, 0.08)';
      ctx.beginPath();
      ctx.roundRect(-item.w / 2 + (hov ? 4.5 : 2), -item.h / 2 + (hov ? 6 : 2.5), item.w, item.h, 4);
      ctx.fill();

      ctx.fillStyle = item.unlocked ? '#FFFDF7' : item.reachable ? '#FAF4E4' : '#F4ECDA';
      ctx.beginPath();
      ctx.roundRect(-item.w / 2, -item.h / 2, item.w, item.h, 4);
      ctx.fill();

      if (item.kind === 'directive') {
        const d = V6_DIRECTIVE_MAP[item.id];
        if (d) {
          const dImg = AssetLoader.get(getDirectiveAssetId({ id: d.id, source: d.source, style: d.style, system: d.defenseSystem, tendency: d.tendency, zone: d.zone }));
          const drew = this.drawScrapbookIllustration(ctx, dImg, -item.w / 2 + pad, -item.h / 2 + pad, imgW, imgH, artState, 2);
          if (!drew) drawIcon(ctx, d.tendency === 'ATK' ? 'sword' : 'shield', 0, -chin / 3, 22, item.unlocked ? ZONE_COLOR[d.zone] : '#786B59');
        }
      } else {
        const sk = V6_ACTIVE_SKILL_MAP[item.id];
        if (sk) {
          const skImg = AssetLoader.get(getSkillAssetId(sk.id, sk.style, sk.tendency));
          const drew = this.drawScrapbookIllustration(ctx, skImg, -item.w / 2 + pad, -item.h / 2 + pad, imgW, imgH, artState, 2.5);
          if (!drew) this.drawChalkGlyph(ctx, SYSTEM_GLYPH[system], 0, -chin / 3, 30, item.unlocked ? '#92400E' : '#786B59', INK_RED, !item.unlocked);
        }
      }

      ctx.strokeStyle = isSel || hov ? INK_RED : isEq ? INK_GREEN : item.unlocked ? (item.kind === 'skill' ? '#9A6B16' : '#3B3124') : item.reachable ? INK_RED : 'rgba(116, 96, 66, 0.42)';
      ctx.lineWidth = isSel || hov || isEq ? 2.0 : item.reachable ? 1.5 : 1.15;
      if (!item.unlocked) ctx.setLineDash([3.5, 3]);
      ctx.beginPath();
      ctx.roundRect(-item.w / 2, -item.h / 2, item.w, item.h, 4);
      ctx.stroke();
      ctx.setLineDash([]);
      if (item.unlocked) this.drawTapeStrip(ctx, 0, -item.h / 2, 18, 5, -item.tilt * 0.5);

      // 顶部标签 / 点数角标
      ctx.fillStyle = '#F5ECD6';
      ctx.beginPath();
      ctx.arc(item.w / 2 - 4, -item.h / 2 + 4, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = item.unlocked ? INK_GREEN : INK_RED;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.font = `bold 10px ${THEME.NUM_FONT_FAMILY}`;
      ctx.fillStyle = item.unlocked ? INK_GREEN : INK_RED;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.unlocked ? '✓' : `${item.cost}`, item.w / 2 - 4, -item.h / 2 + 4.5);
      ctx.restore();

      if (this.highlightUnlockables && !item.unlocked && item.reachable && pt >= item.cost) {
        const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 4.8);
        this.drawChalkCircle(ctx, item.x, item.y, Math.max(item.w, item.h) / 2 + 5 + pulse * 3, '#B45309', 2.0, `${item.id}_p`, false);
      }

      const lblY = item.y + (item.h * sc) / 2 + 11 - liftPx * 0.4;
      this.drawNoteLabelWrapped(ctx, item.name, item.x, lblY, isCJKLocale() ? 110 : 124, isSel || hov ? INK_RED : isEq ? INK_GREEN : item.unlocked ? INK_DARK : '#6E6252', true, 11, 2, isEq ? INK_GREEN : isSel ? INK_RED : undefined);
      const tagOffset = isCJKLocale() ? 15 : 23;
      this.drawHandText(ctx, item.tag, item.x, lblY + tagOffset, { size: 10, color: INK_MUTED, align: 'center' });
    };

    let hoveredSys: { item: SysSticker; sc: number } | null = null;
    for (const item of sysStickers) {
      const hov = !IS_MOBILE && !this.skillDrawer && hits.isHovered(item.x - item.w / 2 - 3, item.y - item.h / 2 - 3, item.w + 6, item.h + 6);
      const sc = this.stepNodeHoverScale(item.key, hov, 1.2);
      if (!this.skillDrawer) {
        hits.addTouchTarget(item.x - item.w / 2, item.y - item.h / 2, item.w, item.h, () => this.selectNode({ kind: item.kind, id: item.id }), 44);
      }
      if (hov || sc > 1.02) hoveredSys = { item, sc };
      else drawSysSticker(item, false, sc);
    }
    if (hoveredSys) drawSysSticker(hoveredSys.item, true, hoveredSys.sc);

    return posMap;
  }

  /**
   * 底部精简横向出战条（高仅 82px，横贯 1168px：左 4 枚手牌横卡 + 右 4 枚绝技横卡）
   */
  private renderCompactLoadoutStrip(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    dockX: number,
    dockY: number,
    dockW: number,
    dockH: number,
    posMap: Map<string, CanvasNodePos>,
    onSave: () => void
  ): void {
    const ast = league.getV6Astrolabe();
    const alignedStyle = getAligned12OClock(ast).style;
    const allowance = getCrossStyleAllowance(ast);
    const minExDirSlot = 4 - allowance.maxWildcardDirectives;
    const minExSkillSlot = 4 - allowance.maxWildcardSkills;
    let nextDockHover: string | null = null;
    const selectedKey = this.targetToKey(this.selected);

    ctx.save();
    ctx.fillStyle = 'rgba(12, 18, 15, 0.60)';
    ctx.beginPath();
    ctx.roundRect(dockX, dockY, dockW, dockH, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(216, 168, 66, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    const halfW = Math.floor(dockW / 2); // 584
    const leftX = dockX + 10;
    const rightX = dockX + halfW + 10;
    const cardY = dockY + 28;
    const cardH = 46;
    const cardGap = 7;
    const cardW = Math.floor((halfW - 20 - cardGap * 3) / 4); // 135

    this.drawSketchRule(ctx, dockX + halfW, dockY + 8, dockX + halfW, dockY + dockH - 8, 'rgba(216, 168, 66, 0.34)', 'strip_div', 1.2, true);

    // 左半区标题 + 赛段切换
    this.drawHandText(ctx, t('meta.strip_directives', { label: allowance.label }), leftX + 2, dockY + 13, { size: 12.5, bold: true, color: CHALK_WARM });
    if (ast.useUniversalPool) {
      drawButton(ctx, hits, dockX + halfW - 88, dockY + 1, 78, 24, t('meta.btn_per_seg'), () => {
        ast.useUniversalPool = false;
        onSave();
      }, { variant: 'ghost', fontSize: 11 });
    } else {
      drawButton(ctx, hits, leftX + 124, dockY + 1, 56, 24, t('meta.btn_universal'), () => {
        ast.useUniversalPool = true;
        const base = [...(ast.checkpointPools[this.activeCheckpoint] ?? [])];
        ast.checkpointPools = { s1: [...base], s2: [...base], s3: [...base], s4: [...base] };
        onSave();
      }, { variant: 'ghost', fontSize: 11 });
      V6_SEGMENTS.forEach((seg, idx) => {
        drawButton(ctx, hits, leftX + 184 + idx * 44, dockY + 1, 41, 24, `S${idx + 1}`, () => {
          this.activeCheckpoint = seg.key;
        }, { active: this.activeCheckpoint === seg.key, fontSize: 11 });
      });
    }

    const pool = ast.checkpointPools[this.activeCheckpoint] ?? [];
    for (let i = 0; i < 4; i++) {
      const sx = leftX + i * (cardW + cardGap);
      const isWildSlot = i >= minExDirSlot;
      const dirId = pool[i];
      const def = dirId ? V6_DIRECTIVE_MAP[dirId] : undefined;
      const hov = !IS_MOBILE && hits.isHovered(sx, cardY - 4, cardW, cardH + 6);
      const isDrawerTarget = this.skillDrawer?.kind === 'directive' && this.skillDrawer.slotIdx === i;

      const liftKey = `dir_${i}`;
      const targetLift = hov || isDrawerTarget ? 4 : 0;
      const curLift = this.dockLiftMap.get(liftKey) ?? 0;
      const lift = curLift + (targetLift - curLift) * 0.32;
      this.dockLiftMap.set(liftKey, Math.abs(targetLift - lift) < 0.15 ? targetLift : lift);
      const cy = cardY - lift;

      const dKey = def ? `directive:${def.id}` : '';
      if (def && hov) nextDockHover = dKey;
      const isSel = !!(def && selectedKey === dKey) || isDrawerTarget;
      const sats = def ? (ast.directiveSatellites[def.id] ?? []) : [];
      const emptyDirLbl = allowance.maxWildcardDirectives >= 4 ? t('meta.empty_uni', { n: i + 1 }) : isWildSlot ? t('meta.empty_wild') : t('meta.empty_dir', { n: i + 1 });

      renderDirectiveCardSlot(ctx, hits, {
        x: sx,
        y: cy,
        w: cardW,
        h: cardH,
        slotIndex: i,
        variant: 'meta_strip',
        def,
        satellites: sats,
        isWildcardSlot: isWildSlot,
        isUniversalAllowed: allowance.maxWildcardDirectives >= 4,
        isSelected: isSel,
        isHovered: hov,
        emptyTitle: emptyDirLbl,
      });

      if (def && hov) {
        const nodePos = posMap.get(dKey);
        if (nodePos && !this.skillDrawer) {
          this.drawSketchCurve(ctx, sx + cardW / 2, cy, nodePos.x, nodePos.y + nodePos.r, `tether_${dKey}`, {
            color: 'rgba(232, 247, 138, 0.72)',
            width: 1.5,
            dashed: true,
          });
        }
      }

      if (isDrawerTarget) {
        ctx.save();
        ctx.fillStyle = '#E8F78A';
        ctx.beginPath();
        ctx.moveTo(sx + cardW / 2 - 5, cy - 1);
        ctx.lineTo(sx + cardW / 2 + 5, cy - 1);
        ctx.lineTo(sx + cardW / 2, cy - 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      hits.addTouchTarget(sx, cardY, cardW, cardH, () => {
        SoundEngine.playClick();
        if (this.skillDrawer?.kind === 'directive' && this.skillDrawer.slotIdx === i) {
          this.skillDrawer = null;
        } else {
          league.markTutorialStep('meta');
          this.skillDrawer = { kind: 'directive', slotIdx: i, filter: isWildSlot ? 'all' : 'aligned', page: 0 };
        }
      });
    }

    // 右半区标题：F1~F4 主动绝技
    this.drawHandText(ctx, t('meta.strip_skills', { label: allowance.label }), rightX + 2, dockY + 13, { size: 12.5, bold: true, color: CHALK_WHITE });
    this.drawHandText(ctx, t('meta.strip_skills_count', { eq: ast.equippedSkills.length, total: ast.unlockedSkills.length }), dockX + dockW - 12, dockY + 13, {
      size: 11,
      color: CHALK_MUTED,
      align: 'right',
    });

    for (let i = 0; i < 4; i++) {
      const sx = rightX + i * (cardW + cardGap);
      const isWildSlot = i >= minExSkillSlot;
      const skId = ast.equippedSkills[i];
      const sk = skId ? V6_ACTIVE_SKILL_MAP[skId] : undefined;
      const hov = !IS_MOBILE && hits.isHovered(sx, cardY - 4, cardW, cardH + 6);
      const isDrawerTarget = this.skillDrawer?.kind === 'skill' && this.skillDrawer.slotIdx === i;

      const liftKey = `sk_${i}`;
      const targetLift = hov || isDrawerTarget ? 4 : 0;
      const curLift = this.dockLiftMap.get(liftKey) ?? 0;
      const lift = curLift + (targetLift - curLift) * 0.32;
      this.dockLiftMap.set(liftKey, Math.abs(targetLift - lift) < 0.15 ? targetLift : lift);
      const cy = cardY - lift;

      if (sk && hov) nextDockHover = `skill:${sk.id}`;
      const sKey = sk ? `skill:${sk.id}` : '';
      const isSel = !!(sk && selectedKey === sKey) || isDrawerTarget;
      const br = sk ? (ast.skillBranchChoice[sk.id] ?? 'A') : 'A';
      const isCross = !!(sk && !isSkillAllowedInExclusiveSlots(sk, alignedStyle));
      const emptySkLbl = allowance.maxWildcardSkills >= 4 ? t('meta.empty_sk_uni', { n: i + 1 }) : isWildSlot ? t('meta.empty_sk_wild', { n: i + 1 }) : t('meta.empty_sk', { n: i + 1 });

      renderSkillSlot(ctx, hits, {
        x: sx,
        y: cy,
        w: cardW,
        h: cardH,
        slotIndex: i,
        variant: 'meta_strip',
        skillId: skId,
        branchChoice: br,
        isWildcardSlot: isWildSlot,
        isCrossStyle: isCross,
        isUniversalAllowed: allowance.maxWildcardSkills >= 4,
        isSelected: isSel,
        isHovered: hov,
        emptyLabel: emptySkLbl,
      });

      if (sk && hov) {
        const nodePos = posMap.get(sKey);
        if (nodePos && !this.skillDrawer) {
          this.drawSketchCurve(ctx, sx + cardW / 2, cy, nodePos.x, nodePos.y + nodePos.r, `tether_${sKey}`, {
            color: 'rgba(243, 210, 122, 0.75)',
            width: 1.5,
            dashed: true,
          });
        }
      }

      if (isDrawerTarget) {
        ctx.save();
        ctx.fillStyle = '#E8F78A';
        ctx.beginPath();
        ctx.moveTo(sx + cardW / 2 - 5, cy - 1);
        ctx.lineTo(sx + cardW / 2 + 5, cy - 1);
        ctx.lineTo(sx + cardW / 2, cy - 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      hits.addTouchTarget(sx, cardY, cardW, cardH, () => {
        SoundEngine.playClick();
        if (this.skillDrawer?.kind === 'skill' && this.skillDrawer.slotIdx === i) {
          this.skillDrawer = null;
        } else {
          league.markTutorialStep('meta');
          this.skillDrawer = { kind: 'skill', slotIdx: i, filter: isWildSlot ? 'all' : 'aligned', page: 0 };
        }
      });
    }

    this.dockHoveredNodeKey = nextDockHover;
  }

  /**
   * 暖纸手牌/绝技替换抽屉（原地展开在大书上方）
   */
  private renderInPlaceSkillDrawer(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    colX: number,
    colTopY: number,
    colW: number,
    colTotalH: number,
    totalW: number,
    onSave: () => void
  ): void {
    const drawer = this.skillDrawer;
    if (!drawer) return;

    const ast = league.getV6Astrolabe();
    const alignedStyle = getAligned12OClock(ast).style;
    const allowance = getCrossStyleAllowance(ast);
    const minExSlot = 4 - (drawer.kind === 'directive' ? allowance.maxWildcardDirectives : allowance.maxWildcardSkills);
    const isWildSlot = drawer.slotIdx >= minExSlot;

    const drawerH = 252;
    const drawerY = colTopY + colTotalH - drawerH;
    const drawerW = colW;
    const drawerX = drawer.kind === 'skill' ? colX + totalW - drawerW : colX;
    this.lastSkillDrawerRect = { x: drawerX, y: drawerY, w: drawerW, h: drawerH };

    // 轻度压暗上方区域，手牌抽屉贴左、主动技抽屉贴右，底部出战条全程保持清晰可交互
    ctx.fillStyle = 'rgba(7, 14, 11, 0.44)';
    if (drawer.kind === 'skill') {
      ctx.fillRect(colX, colTopY, totalW, colTotalH);
      hits.add(colX, colTopY, totalW, colTotalH, () => {
        SoundEngine.playClick();
        this.skillDrawer = null;
      });
    } else {
      ctx.fillRect(colX, colTopY, totalW, colTotalH);
      hits.add(colX, colTopY, totalW, colTotalH, () => {
        SoundEngine.playClick();
        this.skillDrawer = null;
      });
    }

    drawPrintCard(ctx, drawerX, drawerY, drawerW, drawerH, {
      paper: true,
      topBandColor: drawer.kind === 'directive' ? THEME.BRASS : '#4B6458',
      topBandHeight: 4,
      radius: 7,
      shadowOffset: 4,
      strokeColor: '#3B3124',
      lineWidth: 1.8,
    });
    hits.add(drawerX, drawerY, drawerW, drawerH, () => {});

    const slotTitle =
      allowance.level >= 6
        ? drawer.kind === 'directive'
          ? t('meta.drawer_dir_uni', { n: drawer.slotIdx + 1 })
          : t('meta.drawer_sk_uni', { n: drawer.slotIdx + 1 })
        : drawer.kind === 'directive'
        ? isWildSlot
          ? t('meta.drawer_dir_wild', { n: drawer.slotIdx + 1 })
          : t('meta.drawer_dir_ex', { n: drawer.slotIdx + 1, style: tStyleName(alignedStyle) })
        : isWildSlot
        ? t('meta.drawer_sk_wild', { n: drawer.slotIdx + 1 })
        : t('meta.drawer_sk_ex', { n: drawer.slotIdx + 1, style: tStyleName(alignedStyle) });

    this.drawHandText(ctx, slotTitle, drawerX + 14, drawerY + 21, { size: 13.5, bold: true, color: INK_DARK });

    const isCJK = isCJKLocale();
    const collapseBtnW = isCJK ? 68 : 76;
    const uneqW = isCJK ? 58 : 74;
    const allW = isCJK ? 88 : 106;
    const aligW = isCJK ? 62 : 84;
    let bx = drawerX + drawerW - 12;
    bx -= collapseBtnW;
    this.drawPaperButton(ctx, hits, bx, drawerY + 7, collapseBtnW, 28, t('meta.btn_collapse'), () => {
      this.skillDrawer = null;
    }, { style: 'ink_box', fontSize: 11.5 });

    const pool = ast.checkpointPools[this.activeCheckpoint] ?? [];
    const currentId = drawer.kind === 'directive' ? pool[drawer.slotIdx] : ast.equippedSkills[drawer.slotIdx];
    if (currentId) {
      bx -= uneqW + 6;
      this.drawPaperButton(ctx, hits, bx, drawerY + 7, uneqW, 28, t('meta.btn_unequip'), () => {
        const res = drawer.kind === 'directive' ? league.toggleV6CheckpointCard(this.activeCheckpoint, currentId) : league.toggleV6EquippedSkill(currentId);
        if (res.ok) {
          this.showNotice(t('meta.notice_unequipped_slot'));
          onSave();
        }
      }, { style: 'stamp_btn', accent: INK_RED, fontSize: 11.5 });
    }

    bx -= allW + 6;
    this.drawPaperButton(ctx, hits, bx, drawerY + 7, allW, 28, t('meta.filter_all_unlocked'), () => {
      drawer.filter = 'all';
      drawer.page = 0;
    }, { style: drawer.filter === 'all' ? 'sticky' : 'ink_box', fontSize: 11.5 });

    bx -= aligW + 6;
    this.drawPaperButton(ctx, hits, bx, drawerY + 7, aligW, 28, t('meta.filter_aligned'), () => {
      drawer.filter = 'aligned';
      drawer.page = 0;
    }, { style: drawer.filter === 'aligned' ? 'sticky' : 'ink_box', fontSize: 11.5 });

    this.drawSketchRule(ctx, drawerX + 12, drawerY + 37, drawerX + drawerW - 12, drawerY + 37, 'rgba(31, 36, 33, 0.20)', 'drawer_top', 1.1);

    const cols = 6;
    const pageSize = 6;
    const padX = 16;
    const gapX = 10;
    const cardW = Math.floor((drawerW - padX * 2 - gapX * (cols - 1)) / cols); // 122 when 816
    const cardH = 166;
    const cardY = drawerY + 46;

    if (drawer.kind === 'directive') {
      const unlockedList = ast.unlockedDirectives
        .map(id => V6_DIRECTIVE_MAP[id])
        .filter((d): d is V6DirectiveDef => !!d)
        .filter(d => drawer.filter === 'all' || isDirectiveAllowedInExclusiveSlots(d, alignedStyle))
        .sort((a, b) => {
          const aCur = a.id === currentId ? 2 : pool.includes(a.id) ? 1 : 0;
          const bCur = b.id === currentId ? 2 : pool.includes(b.id) ? 1 : 0;
          if (aCur !== bCur) return bCur - aCur;
          return (isDirectiveAllowedInExclusiveSlots(b, alignedStyle) ? 1 : 0) - (isDirectiveAllowedInExclusiveSlots(a, alignedStyle) ? 1 : 0);
        });

      const totalPages = Math.max(1, Math.ceil(unlockedList.length / pageSize));
      if (drawer.page >= totalPages) drawer.page = totalPages - 1;
      const slice = unlockedList.slice(drawer.page * pageSize, (drawer.page + 1) * pageSize);

      if (slice.length === 0) {
        this.drawHandText(ctx, t('meta.drawer_empty_dir'), drawerX + drawerW / 2, cardY + 76, { size: 12.5, color: INK_MUTED, align: 'center' });
      }

      const rowTotalW = slice.length * cardW + Math.max(0, slice.length - 1) * gapX;
      const startX = drawerX + Math.max(padX, Math.floor((drawerW - rowTotalW) / 2));

      slice.forEach((d, idx) => {
        const ix = startX + idx * (cardW + gapX);
        const isCurrent = d.id === currentId;
        const otherIdx = pool.indexOf(d.id);
        const isInOtherSlot = !isCurrent && otherIdx >= 0;
        const isExclusive = isDirectiveAllowedInExclusiveSlots(d, alignedStyle);
        const sats = ast.directiveSatellites[d.id]?.length ?? 0;
        const zCol = ZONE_COLOR[d.zone];
        const hov = !IS_MOBILE && hits.isHovered(ix, cardY - 4, cardW, cardH + 4);
        if (hov) this.drawerHoverTarget = { kind: 'directive', id: d.id };
        const iy = cardY - (hov ? 4 : 0);

        // 精致竖版迷你手牌卡 (122×166)
        ctx.save();
        ctx.fillStyle = 'rgba(20, 16, 12, 0.22)';
        ctx.beginPath();
        ctx.roundRect(ix + 2.5, iy + 3.5, cardW, cardH, 6);
        ctx.fill();

        drawPrintCard(ctx, ix, iy, cardW, cardH, {
          paper: true,
          topBandColor: isCurrent ? INK_GREEN : zCol,
          topBandHeight: 4,
          radius: 6,
          shadowOffset: 0,
          strokeColor: isCurrent ? INK_GREEN : hov ? '#8B5E1A' : '#4A3E2E',
          lineWidth: isCurrent || hov ? 2.0 : 1.2,
        });
        if (isCurrent) {
          ctx.fillStyle = 'rgba(22, 101, 52, 0.07)';
          ctx.fillRect(ix + 2, iy + 4, cardW - 4, cardH - 6);
        }
        ctx.restore();

        // 顶角迷你徽标：TP + 区域
        this.drawHandText(ctx, t('tactics.tp_cost', { cost: d.tpCost }), ix + 7, iy + 14.5, { size: 10.5, bold: true, color: INK_RED });
        this.drawHandText(ctx, getZoneLabel(d.zone), ix + cardW - 7, iy + 14.5, { size: 10.5, bold: true, color: zCol, align: 'right' });
        if (!isExclusive) {
          this.drawHandText(ctx, t('meta.tag_cross_short'), ix + cardW / 2, iy + 14.5, { size: 9.5, bold: true, color: '#92400E', align: 'center' });
        }

        // 居中 84×84 方图视窗
        const artSz = 84;
        const artX = ix + Math.floor((cardW - artSz) / 2);
        const artY = iy + 25;
        ctx.save();
        ctx.fillStyle = '#E5DAC2';
        ctx.fillRect(artX - 1.5, artY - 1.5, artSz + 3, artSz + 3);
        const dImg = AssetLoader.get(getDirectiveAssetId({ id: d.id, source: d.source, style: d.style, system: d.defenseSystem, tendency: d.tendency, zone: d.zone }));
        if (dImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(artX, artY, artSz, artSz, 3);
          ctx.clip();
          ctx.drawImage(dImg, artX, artY, artSz, artSz);
          ctx.restore();
        } else {
          drawIcon(ctx, d.tendency === 'ATK' ? 'sword' : 'shield', artX + artSz / 2, artY + artSz / 2, 26, zCol);
        }
        ctx.strokeStyle = 'rgba(42, 34, 24, 0.55)';
        ctx.lineWidth = 1;
        ctx.strokeRect(artX, artY, artSz, artSz);
        this.drawTapeStrip(ctx, ix + cardW / 2, artY - 1, 22, 5, (idx % 2 === 0 ? -1 : 1) * 0.06);
        if (sats > 0) {
          ctx.fillStyle = 'rgba(20, 16, 12, 0.72)';
          ctx.fillRect(artX + artSz - 10 * sats - 4, artY + artSz - 13, 10 * sats + 4, 13);
          this.drawHandText(ctx, '★'.repeat(sats), artX + artSz - 2, artY + artSz - 6.5, { size: 9.5, bold: true, color: '#FACC15', align: 'right' });
        }
        ctx.restore();

        // 卡名（英文自适应 2 行居中，避免卡片名截断）
        if (isCJKLocale()) {
          this.drawHandText(ctx, fitText(ctx, d.name, cardW - 12, 12, true), ix + cardW / 2, artY + artSz + 15, {
            size: 12,
            bold: true,
            color: INK_DARK,
            align: 'center',
          });
        } else {
          const lines = wrapTextLines(ctx, d.name, cardW - 10, 10.5, true, 2, true);
          const baseY = lines.length > 1 ? artY + artSz + 10 : artY + artSz + 15;
          lines.forEach((ln, li) => {
            this.drawHandText(ctx, ln, ix + cardW / 2, baseY + li * 11.5, {
              size: 10.5,
              bold: true,
              color: INK_DARK,
              align: 'center',
            });
          });
        }

        // 交互：点当前=卸下，点他槽=互换，点未装=替换/装入（均保持抽屉展开）
        const doAction = () => {
          const targetKey: V6CheckpointKey = ast.useUniversalPool ? 's1' : this.activeCheckpoint;
          const syncUniversal = () => {
            if (ast.useUniversalPool) {
              const base = [...ast.checkpointPools.s1];
              ast.checkpointPools.s2 = [...base];
              ast.checkpointPools.s3 = [...base];
              ast.checkpointPools.s4 = [...base];
            }
          };
          if (isCurrent) {
            const res = league.toggleV6CheckpointCard(this.activeCheckpoint, d.id);
            if (res.ok) {
              this.showNotice(t('meta.notice_unequipped_item', { name: d.name }));
              onSave();
            }
            return;
          }
          if (isInOtherSlot) {
            if (!isExclusive && !isWildSlot) {
              SoundEngine.playWarning();
              this.showNotice(t('meta.notice_cross_dir_only'));
              return;
            }
            const curList = ast.checkpointPools[targetKey];
            if (currentId && drawer.slotIdx < curList.length) {
              const curDef = V6_DIRECTIVE_MAP[currentId];
              const curIsEx = !!(curDef && isDirectiveAllowedInExclusiveSlots(curDef, alignedStyle));
              if (!curIsEx && otherIdx < minExSlot) {
                SoundEngine.playWarning();
                this.showNotice(t('meta.notice_cross_dir_keep'));
                return;
              }
              curList[drawer.slotIdx] = d.id;
              curList[otherIdx] = currentId;
            } else {
              curList.splice(otherIdx, 1);
              curList.push(d.id);
            }
            syncUniversal();
            SoundEngine.playClick();
            this.showNotice(t('meta.notice_swapped_dir', { name: d.name, n: drawer.slotIdx + 1 }));
            onSave();
            return;
          }
          const toRemove = currentId ?? (pool.length >= 4 ? pool[drawer.slotIdx] ?? pool[pool.length - 1] : undefined);
          if (toRemove) league.toggleV6CheckpointCard(this.activeCheckpoint, toRemove);
          const res = league.toggleV6CheckpointCard(this.activeCheckpoint, d.id);
          if (!res.ok) {
            if (toRemove) league.toggleV6CheckpointCard(this.activeCheckpoint, toRemove);
            SoundEngine.playWarning();
            this.showNotice(res.reason || t('meta.notice_rule_dir', { label: allowance.label }));
          } else {
            SoundEngine.playGoalCheer();
            this.showNotice(t('meta.notice_equipped_item', { name: d.name }));
            onSave();
          }
        };

        const btnLbl = isCurrent ? t('meta.btn_cur_unequip') : isInOtherSlot ? t('meta.btn_swap_slot', { n: otherIdx + 1 }) : currentId ? t('meta.btn_replace') : t('meta.btn_equip_plus');
        this.drawPaperButton(ctx, hits, ix + 8, iy + cardH - 27, cardW - 16, 20, btnLbl, doAction, {
          style: isCurrent ? 'highlight' : isInOtherSlot ? 'ink_box' : 'sticky',
          fontSize: 10.5,
        });
        hits.add(ix, iy, cardW, cardH - 28, doAction);
      });
      this.renderDrawerFooter(ctx, hits, drawerX, drawerY + drawerH - 30, drawerW, drawer.page, totalPages, unlockedList.length, p => { drawer.page = p; });
    } else {
      const eqSkills = ast.equippedSkills;
      const unlockedList = ast.unlockedSkills
        .map(id => V6_ACTIVE_SKILL_MAP[id])
        .filter((s): s is (typeof V6_ACTIVE_SKILLS)[number] => !!s)
        .filter(s => drawer.filter === 'all' || isSkillAllowedInExclusiveSlots(s, alignedStyle))
        .sort((a, b) => {
          const aCur = a.id === currentId ? 2 : eqSkills.includes(a.id) ? 1 : 0;
          const bCur = b.id === currentId ? 2 : eqSkills.includes(b.id) ? 1 : 0;
          if (aCur !== bCur) return bCur - aCur;
          return (isSkillAllowedInExclusiveSlots(b, alignedStyle) ? 1 : 0) - (isSkillAllowedInExclusiveSlots(a, alignedStyle) ? 1 : 0);
        });

      const totalPages = Math.max(1, Math.ceil(unlockedList.length / pageSize));
      if (drawer.page >= totalPages) drawer.page = totalPages - 1;
      const slice = unlockedList.slice(drawer.page * pageSize, (drawer.page + 1) * pageSize);

      if (slice.length === 0) {
        this.drawHandText(ctx, t('meta.drawer_empty_sk'), drawerX + drawerW / 2, cardY + 76, { size: 12.5, color: INK_MUTED, align: 'center' });
      }

      const rowTotalW = slice.length * cardW + Math.max(0, slice.length - 1) * gapX;
      const startX = drawerX + Math.max(padX, Math.floor((drawerW - rowTotalW) / 2));

      slice.forEach((sk, idx) => {
        const ix = startX + idx * (cardW + gapX);
        const isCurrent = sk.id === currentId;
        const otherIdx = eqSkills.indexOf(sk.id);
        const isInOtherSlot = !isCurrent && otherIdx >= 0;
        const isExclusive = isSkillAllowedInExclusiveSlots(sk, alignedStyle);
        const br = ast.skillBranchChoice[sk.id] ?? 'A';
        const hov = !IS_MOBILE && hits.isHovered(ix, cardY - 4, cardW, cardH + 4);
        if (hov) this.drawerHoverTarget = { kind: 'skill', id: sk.id };
        const iy = cardY - (hov ? 4 : 0);

        // 精致竖版迷你绝技卡 (122×166)
        ctx.save();
        ctx.fillStyle = 'rgba(12, 16, 14, 0.30)';
        ctx.beginPath();
        ctx.roundRect(ix + 2.5, iy + 3.5, cardW, cardH, 6);
        ctx.fill();

        drawRoundRect(
          ctx,
          ix,
          iy,
          cardW,
          cardH,
          6,
          isCurrent ? '#1B382B' : '#152A21',
          isCurrent ? '#E8F78A' : hov ? THEME.BRASS : 'rgba(216, 168, 66, 0.58)',
          isCurrent || hov ? 2.0 : 1.2
        );
        ctx.fillStyle = isCurrent ? '#A3E635' : THEME.BRASS;
        ctx.beginPath();
        ctx.roundRect(ix + 1, iy + 1, cardW - 2, 4, [5, 5, 0, 0]);
        ctx.fill();
        ctx.restore();

        // 顶角迷你徽标：CD + 分支
        this.drawHandText(ctx, `${sk.cooldownMinutes}'`, ix + 7, iy + 14.5, { size: 10.5, bold: true, color: CHALK_WARM });
        this.drawHandText(ctx, t('tactics.skill_branch', { br }), ix + cardW - 7, iy + 14.5, { size: 10.5, bold: true, color: '#E8F78A', align: 'right' });
        if (!isExclusive) {
          this.drawHandText(ctx, t('meta.tag_cross_short'), ix + cardW / 2, iy + 14.5, { size: 9.5, bold: true, color: CHALK_WARM, align: 'center' });
        }

        // 居中 82×82 贴纸视窗
        const artSz = 82;
        const artX = ix + Math.floor((cardW - artSz) / 2);
        const artY = iy + 26;
        ctx.save();
        ctx.fillStyle = 'rgba(8, 18, 14, 0.50)';
        ctx.beginPath();
        ctx.roundRect(artX - 3, artY - 3, artSz + 6, artSz + 6, 5);
        ctx.fill();
        ctx.strokeStyle = 'rgba(243, 210, 122, 0.24)';
        ctx.lineWidth = 1;
        ctx.stroke();
        const skImg = AssetLoader.get(getSkillAssetId(sk.id, sk.style, sk.tendency));
        if (skImg && typeof ctx.drawImage === 'function') {
          ctx.drawImage(skImg, artX, artY, artSz, artSz);
        } else {
          this.drawChalkGlyph(ctx, 'keystone', artX + artSz / 2, artY + artSz / 2, 36, CHALK_WARM, CHALK_WHITE);
        }
        ctx.restore();

        // 卡名（英文自适应 2 行居中，避免技能名截断）
        if (isCJKLocale()) {
          this.drawHandText(ctx, fitText(ctx, sk.name, cardW - 12, 12, true), ix + cardW / 2, artY + artSz + 15, {
            size: 12,
            bold: true,
            color: CHALK_WHITE,
            align: 'center',
          });
        } else {
          const lines = wrapTextLines(ctx, sk.name, cardW - 10, 10.5, true, 2, true);
          const baseY = lines.length > 1 ? artY + artSz + 10 : artY + artSz + 15;
          lines.forEach((ln, li) => {
            this.drawHandText(ctx, ln, ix + cardW / 2, baseY + li * 11.5, {
              size: 10.5,
              bold: true,
              color: CHALK_WHITE,
              align: 'center',
            });
          });
        }

        const doAction = () => {
          if (isCurrent) {
            const res = league.toggleV6EquippedSkill(sk.id);
            if (res.ok) {
              this.showNotice(t('meta.notice_unequipped_item', { name: sk.name }));
              onSave();
            }
            return;
          }
          if (isInOtherSlot) {
            if (!isExclusive && !isWildSlot) {
              SoundEngine.playWarning();
              this.showNotice(t('meta.notice_cross_sk_only'));
              return;
            }
            if (currentId && drawer.slotIdx < eqSkills.length) {
              const curSk = V6_ACTIVE_SKILL_MAP[currentId];
              const curIsEx = !!(curSk && isSkillAllowedInExclusiveSlots(curSk, alignedStyle));
              if (!curIsEx && otherIdx < minExSlot) {
                SoundEngine.playWarning();
                this.showNotice(t('meta.notice_cross_sk_keep'));
                return;
              }
              eqSkills[drawer.slotIdx] = sk.id;
              eqSkills[otherIdx] = currentId;
            } else {
              eqSkills.splice(otherIdx, 1);
              eqSkills.push(sk.id);
            }
            SoundEngine.playClick();
            this.showNotice(t('meta.notice_swapped_sk', { name: sk.name, n: drawer.slotIdx + 1 }));
            onSave();
            return;
          }
          const toRemove = currentId ?? (eqSkills.length >= 4 ? eqSkills[drawer.slotIdx] ?? eqSkills[eqSkills.length - 1] : undefined);
          if (toRemove) league.toggleV6EquippedSkill(toRemove);
          const res = league.toggleV6EquippedSkill(sk.id);
          if (!res.ok) {
            if (toRemove) league.toggleV6EquippedSkill(toRemove);
            SoundEngine.playWarning();
            this.showNotice(res.reason || t('meta.notice_rule_sk', { label: allowance.label }));
          } else {
            SoundEngine.playGoalCheer();
            this.showNotice(t('meta.notice_equipped_item', { name: sk.name }));
            onSave();
          }
        };

        const btnLbl = isCurrent ? t('meta.btn_cur_sk_unequip', { n: drawer.slotIdx + 1 }) : isInOtherSlot ? t('meta.btn_swap_sk', { n: otherIdx + 1 }) : currentId ? t('meta.btn_replace') : t('meta.btn_equip_plus');
        if (isInOtherSlot) {
          ctx.save();
          ctx.fillStyle = hov ? 'rgba(243, 210, 122, 0.22)' : 'rgba(245, 239, 226, 0.08)';
          ctx.strokeStyle = hov ? CHALK_WARM : 'rgba(245, 239, 226, 0.36)';
          ctx.lineWidth = 1.1;
          ctx.setLineDash([4, 3]);
          ctx.fillRect(ix + 8, iy + cardH - 27, cardW - 16, 20);
          ctx.strokeRect(ix + 8, iy + cardH - 27, cardW - 16, 20);
          ctx.setLineDash([]);
          this.drawHandText(ctx, btnLbl, ix + cardW / 2, iy + cardH - 16.5, {
            size: 10.5,
            bold: true,
            color: hov ? CHALK_WARM : 'rgba(245, 239, 226, 0.82)',
            align: 'center',
          });
          ctx.restore();
          hits.add(ix, iy, cardW, cardH, doAction);
        } else {
          this.drawPaperButton(ctx, hits, ix + 8, iy + cardH - 27, cardW - 16, 20, btnLbl, doAction, {
            style: isCurrent ? 'highlight' : 'sticky',
            fontSize: 10.5,
          });
          hits.add(ix, iy, cardW, cardH - 28, doAction);
        }
      });
      this.renderDrawerFooter(ctx, hits, drawerX, drawerY + drawerH - 30, drawerW, drawer.page, totalPages, unlockedList.length, p => { drawer.page = p; });
    }
  }

  private renderDrawerFooter(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    x: number,
    y: number,
    w: number,
    page: number,
    totalPages: number,
    totalCount: number,
    onPage: (next: number) => void
  ): void {
    this.drawPaperButton(ctx, hits, x + 14, y - 3, 78, 28, t('tactics.prev_page'), () => onPage(Math.max(0, page - 1)), { disabled: page === 0, style: 'ink_box', fontSize: 11.5 });
    const footerHint = IS_MOBILE
      ? t('meta.drawer_footer_mobile', { cur: page + 1, total: totalPages, n: totalCount })
      : t('meta.drawer_footer_desktop', { cur: page + 1, total: totalPages, n: totalCount });
    this.drawHandText(ctx, footerHint, x + w / 2, y + 10.5, { size: 11.5, color: INK_MUTED, align: 'center' });
    this.drawPaperButton(ctx, hits, x + w - 92, y - 3, 78, 28, t('tactics.next_page'), () => onPage(Math.min(totalPages - 1, page + 1)), { disabled: page >= totalPages - 1, style: 'ink_box', fontSize: 11.5 });
  }

  // ==================== 右侧伴读《主教练笔记》（336×468，与大书等高不抢戏） ====================

  private renderCoachNotebook(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    actions: { onSave: () => void }
  ): void {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 10, 8, 0.52)';
    ctx.beginPath();
    ctx.roundRect(dx + 5, dy + 7, dw - 2, dh - 2, 8);
    ctx.fill();

    // 深色皮质伴读笔记底板（暗调低抢眼度，把视觉重心完全让给中央米白大书）
    const noteGrad = ctx.createLinearGradient(dx, dy, dx, dy + dh);
    noteGrad.addColorStop(0, '#18241E');
    noteGrad.addColorStop(1, '#101915');
    drawRoundRect(ctx, dx, dy, dw, dh, 8, noteGrad, 'rgba(216, 168, 66, 0.34)', 1.4);
    ctx.strokeStyle = 'rgba(216, 168, 66, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(dx + 5, dy + 5, dw - 10, dh - 10, 5);
    ctx.stroke();
    ctx.restore();
    hits.add(dx, dy, dw, dh, () => {});

    this.inDarkNotebook = true;
    const fadeP = this.noteFadeTimer > 0 ? 1 - this.noteFadeTimer / this.noteFadeDuration : 1;
    ctx.save();
    if (fadeP < 1) {
      ctx.globalAlpha = easeOutCubic(fadeP);
      ctx.translate(0, (1 - easeOutCubic(fadeP)) * 6);
    }

    const isHoverPreview = !!this.drawerHoverTarget;
    const sel = this.drawerHoverTarget ?? this.selected;
    if (!sel) {
      this.renderNotebookOverview(ctx, hits, league, dx, dy, dw, dh, actions.onSave);
      ctx.restore();
      this.inDarkNotebook = false;
      return;
    }

    if (isHoverPreview) {
      this.drawHandText(ctx, t('meta.hover_preview'), dx + 22, dy + 32, { size: 11.5, bold: true, color: '#F3D27A' });
    } else {
      this.drawPaperButton(ctx, hits, dx + 22, dy + 22, 126, 24, t('meta.back_overview'), () => {
        this.selected = null;
        this.noteFadeTimer = this.noteFadeDuration;
      }, { style: 'ink_box', fontSize: 11.5 });
    }

    if (sel.kind === 'passive') {
      this.renderPassiveNote(ctx, hits, league, sel.id, dx, dy + 58, dw, dh - 80, actions);
    } else if (sel.kind === 'directive') {
      this.renderDirectiveNote(ctx, hits, league, sel.id, dx, dy + 58, dw, dh - 80, actions);
    } else if (sel.kind === 'skill') {
      this.renderSkillNote(ctx, hits, league, sel.id, dx, dy + 58, dw, dh - 80, actions);
    } else if (sel.kind === 'fusion') {
      this.renderFusionNote(ctx, hits, league, sel.id, dx, dy + 58, dw, dh - 80, actions);
    } else if (sel.kind === 'seal') {
      this.renderSealNote(ctx, hits, league, sel.id, dx, dy + 58, dw, dh - 80, actions);
    } else if (sel.kind === 'core') {
      this.renderCoreNote(ctx, hits, league, dx, dy + 58, dw, dh - 80, actions);
    }
    ctx.restore();
    this.inDarkNotebook = false;
  }

  /**
   * 深色伴读笔记总览态
   */
  private renderNotebookOverview(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    onSave: () => void
  ): void {
    const ast = league.getV6Astrolabe();
    const pt = league.getState().metaPointsTotal;
    const aligned = getAlignedFusions(ast.outerRingStep, ast.innerRingStep)[0];
    const isMaster = this.openBookKind === 'master';
    const sealInfo = getMasterySealLevelInfo(ast);
    const activeBook: TacticalBookRef =
      this.openBookKind === 'system'
        ? { kind: 'system', system: aligned.system }
        : { kind: 'style', style: aligned.style };
    const bookProg = isMaster
      ? {
          title: t('meta.master_title'),
          unlocked: sealInfo.completedBooks,
          total: 9,
          remaining: Math.max(0, 9 - sealInfo.completedBooks),
          pct: Math.round((sealInfo.completedBooks / 9) * 100),
          completed: sealInfo.completedBooks >= 9,
        }
      : getTacticalBookProgress(ast, activeBook);

    const padX = dx + 22;
    const writeW = dw - 44;

    // 抬头
    this.drawHandText(ctx, "Coach's Margin Notes", padX, dy + 28, { size: 10.5, italic: true, color: 'rgba(243, 210, 122, 0.72)' });
    this.drawHandText(ctx, t('meta.note_title'), padX, dy + 48, { size: 19, bold: true, color: '#F2EAD6' });
    this.drawSketchRule(ctx, padX, dy + 64, padX + writeW, dy + 64, 'rgba(243, 210, 122, 0.28)', 'ov_r0', 1.1);

    // 段落 1：当前手册完成度
    const s1Y = dy + 82;
    this.drawHandText(ctx, bookProg.title, padX, s1Y + 10, { size: 16, bold: true, color: '#F2EAD6' });
    this.drawHandText(ctx, `${bookProg.pct}%`, padX + writeW, s1Y + 10, {
      size: 18,
      bold: true,
      color: bookProg.completed ? '#FACC15' : '#86EFAC',
      align: 'right',
    });
    this.drawHighlighterBar(ctx, padX, s1Y + 28, writeW, 8, bookProg.pct / 100, bookProg.completed ? '#FACC15' : '#4ADE80');

    if (isMaster) {
      drawWrappedText(
        ctx,
        t('meta.note_master_desc', { lv: sealInfo.level, bonus: sealInfo.allStatBonus, done: sealInfo.completedBooks }),
        padX,
        s1Y + 48,
        writeW,
        19,
        { size: 12, color: '#B6C4BC', maxLines: 3 }
      );
    } else if (bookProg.completed) {
      drawWrappedText(ctx, t('meta.note_done_desc'), padX, s1Y + 48, writeW, 19, { size: 12, color: '#86EFAC', maxLines: 3 });
    } else {
      drawWrappedText(
        ctx,
        t('meta.note_prog_desc', { unlocked: bookProg.unlocked, total: bookProg.total, rem: bookProg.remaining }),
        padX,
        s1Y + 48,
        writeW,
        19,
        { size: 12, color: '#B6C4BC', maxLines: 3 }
      );
    }

    this.drawSketchRule(ctx, padX, s1Y + 120, padX + writeW, s1Y + 120, 'rgba(243, 210, 122, 0.22)', 'ov_r1', 1.1, true);

    // 段落 2：流派 × 防线 战术联动
    const f = aligned.fusion;
    const fUnl = ast.unlockedFusions.includes(f.id);
    const fPre = this.canUnlockNodeReady(ast, 'fusion', f.id);
    const fBr = (ast.fusionBranchChoice[f.id] ?? 'A') === 'B' ? f.branchB : f.branchA;

    const s2Y = s1Y + 136;
    this.drawHandText(ctx, t('meta.note_fusion_hdr', { style: tStyleName(aligned.style), sys: SYSTEM_LABELS[aligned.system].name }), padX, s2Y + 8, {
      size: 11.5,
      italic: true,
      color: '#9CAFA4',
    });
    this.drawHandText(ctx, `${f.name}`, padX, s2Y + 30, { size: 16, bold: true, color: '#F3D27A' });
    if (fUnl) drawStamp(ctx, t('meta.stamp_unlocked'), padX + writeW - 26, s2Y + 22, '#86EFAC', -7, 0.62);
    else if (fPre.ok) drawStamp(ctx, t('meta.stamp_ready'), padX + writeW - 26, s2Y + 22, '#FCA5A5', -7, 0.62);

    drawWrappedText(ctx, `${fBr.label}: ${fBr.desc}`, padX, s2Y + 50, writeW, 18, { size: 12, color: '#D4DDD8', maxLines: 3 });

    if (!fUnl && fPre.ok && pt >= f.unlockCost) {
      this.drawPaperButton(ctx, hits, padX, s2Y + 114, writeW, 30, t('meta.btn_unlock_fusion', { cost: f.unlockCost }), () => {
        ast.locked = true;
        const r = league.unlockV6Fusion(f.id);
        if (r.ok) {
          SoundEngine.playGoalCheer();
          this.showNotice(t('meta.notice_fusion_ok', { name: f.name }));
          onSave();
        } else {
          SoundEngine.playWarning();
          this.showNotice(r.reason || t('meta.notice_unlock_fail'));
        }
      }, { style: 'stamp_btn', accent: '#FCA5A5', fontSize: 12.5 });
    } else {
      this.drawPaperButton(ctx, hits, padX, s2Y + 114, writeW, 28, t('meta.btn_view_fusion'), () => {
        this.selectNode({ kind: 'fusion', id: f.id });
      }, { style: 'ink_box', fontSize: 12 });
    }

    // 底部高亮可解锁节点按钮
    const unlockableCount = this.countUnlockableInActiveBook(league);
    this.drawPaperButton(
      ctx,
      hits,
      padX,
      dy + dh - 52,
      writeW,
      32,
      this.highlightUnlockables ? t('meta.btn_hi_on', { n: unlockableCount }) : t('meta.btn_hi_off', { n: unlockableCount }),
      () => {
        this.highlightUnlockables = !this.highlightUnlockables;
      },
      { style: 'highlight', accent: this.highlightUnlockables ? THEME.LIME : '#D9F07E', fontSize: 12.5 }
    );
  }

  private getConnectedNodes(
    league: LeagueManager,
    kind: 'passive' | 'directive' | 'skill' | 'fusion',
    id: string
  ): {
    upstream: Array<{ kind: 'passive' | 'directive' | 'skill' | 'fusion'; id: string; label: string; unlocked: boolean }>;
    downstream: Array<{ kind: 'passive' | 'directive' | 'skill' | 'fusion'; id: string; label: string; unlocked: boolean }>;
  } {
    const ast = league.getV6Astrolabe();
    const isUnl = (k: 'passive' | 'directive' | 'skill' | 'fusion', nid: string) =>
      k === 'passive' ? ast.unlockedPassives.includes(nid) : k === 'directive' ? ast.unlockedDirectives.includes(nid) : k === 'skill' ? ast.unlockedSkills.includes(nid) : ast.unlockedFusions.includes(nid);
    const labelOf = (k: 'passive' | 'directive' | 'skill' | 'fusion', nid: string) =>
      k === 'passive' ? V6_PASSIVE_MAP[nid]?.name ?? nid : k === 'directive' ? V6_DIRECTIVE_MAP[nid]?.name ?? nid : k === 'skill' ? V6_ACTIVE_SKILL_MAP[nid]?.name ?? nid : V6_FUSION_MAP[nid]?.name ?? nid;

    const upstream = getV6NodePrerequisites(kind, id).prereqs.map(pre => ({
      kind: pre.kind,
      id: pre.id,
      label: pre.label,
      unlocked: isUnl(pre.kind, pre.id),
    }));

    const downstream: Array<{ kind: 'passive' | 'directive' | 'skill' | 'fusion'; id: string; label: string; unlocked: boolean }> = [];
    const checkDown = (candKind: 'passive' | 'directive' | 'skill' | 'fusion', candId: string) => {
      if (getV6NodePrerequisites(candKind, candId).prereqs.some(p => p.kind === kind && p.id === id)) {
        downstream.push({ kind: candKind, id: candId, label: labelOf(candKind, candId), unlocked: isUnl(candKind, candId) });
      }
    };
    for (const p of V6_ALL_PASSIVES) checkDown('passive', p.id);
    for (const sk of V6_ACTIVE_SKILLS) if (sk.source === 'style' || sk.source === 'formation') checkDown('skill', sk.id);
    for (const d of V6_DIRECTIVES) if (d.source === 'style' || d.source === 'formation') checkDown('directive', d.id);
    return { upstream, downstream };
  }

  private renderRelationFooter(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    kind: 'passive' | 'directive' | 'skill' | 'fusion',
    id: string,
    dx: number,
    y: number,
    dw: number
  ): void {
    const { upstream, downstream } = this.getConnectedNodes(league, kind, id);
    if (upstream.length === 0 && downstream.length === 0) return;

    const padX = dx + 22;
    const w = dw - 44;
    this.drawSketchRule(ctx, padX, y - 4, padX + w, y - 4, 'rgba(243, 210, 122, 0.22)', `rel_${id}`, 1, true);

    const drawRow = (rowY: number, tag: string, tagCol: string, list: Array<{ kind: 'passive' | 'directive' | 'skill' | 'fusion'; id: string; label: string; unlocked: boolean }>) => {
      this.drawHandText(ctx, tag, padX, rowY + 10, { size: 11.5, bold: true, color: tagCol });
      if (list.length === 0) {
        this.drawHandText(ctx, t('meta.rel_none'), padX + 34, rowY + 10, { size: 11, color: '#9CAFA4' });
        return;
      }
      let cx = padX + 34;
      const maxRight = padX + w;
      for (const item of list.slice(0, 2)) {
        const cw = Math.min(104, maxRight - cx);
        if (cw < 48) break;
        const txt = `${item.unlocked ? '✓' : '○'}${item.label}`;
        this.drawPaperButton(ctx, hits, cx, rowY, cw, 20, txt, () => this.selectNode({ kind: item.kind, id: item.id }), {
          style: item.unlocked ? 'highlight' : 'ink_box',
          accent: '#DCFCE7',
          fontSize: 11,
        });
        cx += cw + 5;
      }
    };
    drawRow(y + 2, t('meta.rel_pre'), '#F3D27A', upstream);
    drawRow(y + 26, t('meta.rel_next'), '#86EFAC', downstream);
  }

  private renderPassiveNote(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    passiveId: string,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    actions: { onSave: () => void }
  ): void {
    const p = V6_PASSIVE_MAP[passiveId];
    if (!p) return;
    const ast = league.getV6Astrolabe();
    const pt = league.getState().metaPointsTotal;
    const unlocked = ast.unlockedPassives.includes(passiveId);
    const prereq = this.canUnlockNodeReady(ast, 'passive', passiveId);
    const padX = dx + 22;
    const w = dw - 44;

    const w1 = this.drawInkTag(ctx, padX, dy + 4, p.tier === 'origin' ? t('meta.tag_origin') : p.tier === 'rare' ? t('meta.tag_rare') : t('meta.tag_passive'), '#F3D27A');
    this.drawInkTag(ctx, padX + w1 + 6, dy + 4, p.tendency === 'ATK' ? t('meta.tag_atk_line') : t('meta.tag_def_line'), p.tendency === 'ATK' ? '#FCA5A5' : '#86EFAC');
    this.drawHandText(ctx, p.name, padX, dy + 42, { size: 19, bold: true, color: '#F2EAD6' });

    ctx.save();
    ctx.fillStyle = 'rgba(74, 222, 128, 0.10)';
    ctx.fillRect(padX, dy + 62, w, 82);
    ctx.fillStyle = '#4ADE80';
    ctx.fillRect(padX, dy + 62, 3, 82);
    ctx.restore();
    this.drawHandText(ctx, t('meta.perm_bonus'), padX + 10, dy + 78, { size: 12.5, bold: true, color: '#86EFAC' });
    drawWrappedText(ctx, p.desc, padX + 10, dy + 96, w - 16, 17, { size: 12.5, color: '#E2EBE6', maxLines: 3 });

    if (!unlocked) {
      const canBuy = prereq.ok && pt >= p.unlockCost;
      if (!prereq.ok) drawWrappedText(ctx, `🔒 ${prereq.reason}`, padX, dy + 158, w, 16, { size: 11.5, color: '#F3D27A', maxLines: 2 });
      this.drawPaperButton(ctx, hits, padX, dy + 196, w, 34, !prereq.ok ? t('meta.btn_need_pre') : pt >= p.unlockCost ? t('meta.btn_unlock_node', { cost: p.unlockCost }) : t('meta.btn_no_pts', { cost: p.unlockCost }), () => {
        const prevLv = getMasterySealLevelInfo(ast).level;
        const r = league.unlockV6Passive(passiveId);
        if (r.ok) {
          league.markTutorialStep('meta');
          SoundEngine.playGoalCheer();
          this.triggerUnlockFx(`passive:${passiveId}`, CHALK_WARM);
          const nextLv = getMasterySealLevelInfo(league.getV6Astrolabe()).level;
          this.showNotice(nextLv > prevLv ? t('meta.notice_book_complete', { lv: nextLv }) : t('meta.notice_passive_ok', { name: p.name }));
          actions.onSave();
        } else {
          SoundEngine.playWarning();
          this.showNotice(r.reason || t('meta.notice_unlock_fail'));
        }
      }, { style: canBuy ? 'stamp_btn' : 'ink_box', accent: '#FCA5A5', disabled: !canBuy, fontSize: 13 });
    } else {
      drawStamp(ctx, t('meta.stamp_mastered'), padX + w - 30, dy + 38, '#86EFAC', -7, 0.68);
      this.drawHandText(ctx, t('meta.passive_active'), padX, dy + 174, { size: 13, bold: true, color: '#86EFAC' });
    }

    this.renderRelationFooter(ctx, hits, league, 'passive', passiveId, dx, dy + dh - 56, dw);
  }

  private renderDirectiveNote(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    dirId: string,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    actions: { onSave: () => void }
  ): void {
    const def = V6_DIRECTIVE_MAP[dirId];
    if (!def) return;
    const ast = league.getV6Astrolabe();
    const pt = league.getState().metaPointsTotal;
    const unlocked = ast.unlockedDirectives.includes(dirId);
    const prereq = this.canUnlockNodeReady(ast, 'directive', dirId);
    const sats = ast.directiveSatellites[dirId] ?? [];
    const pool = ast.checkpointPools[this.activeCheckpoint] ?? [];
    const equipped = pool.includes(dirId);
    const padX = dx + 22;
    const w = dw - 44;

    const w1 = this.drawInkTag(ctx, padX, dy + 2, `${getZoneLabel(def.zone)}·${def.tendency === 'ATK' ? t('tactics.tend_atk') : t('tactics.tend_def')}`, '#93C5FD');
    const w2 = this.drawInkTag(ctx, padX + w1 + 5, dy + 2, t('tactics.tp_cost', { cost: def.tpCost }), '#FCA5A5');
    this.drawInkTag(ctx, padX + w1 + w2 + 10, dy + 2, t('meta.dur_min', { min: def.durationMinutes }), '#F2EAD6');
    this.drawHandText(ctx, def.name, padX, dy + 36, { size: 17.5, bold: true, color: '#F2EAD6' });

    ctx.save();
    ctx.fillStyle = 'rgba(74, 222, 128, 0.10)';
    ctx.fillRect(padX, dy + 52, w, 34);
    ctx.fillStyle = '#4ADE80';
    ctx.fillRect(padX, dy + 52, 3, 34);
    ctx.fillStyle = 'rgba(248, 113, 113, 0.10)';
    ctx.fillRect(padX, dy + 90, w, 34);
    ctx.fillStyle = THEME.RED_LIGHT;
    ctx.fillRect(padX, dy + 90, 3, 34);
    ctx.restore();
    drawWrappedText(ctx, t('meta.benefit_prefix', { text: def.benefitSummary }), padX + 8, dy + 57, w - 12, 14, { size: 11.5, color: '#E2EBE6', maxLines: 2 });
    const noteRiskSegs = getDirectiveRiskDisplaySegments(dirId, ast, league.getUserClub().style);
    drawStrikeTextSegments(ctx, [{ text: t('meta.risk_prefix') }, ...noteRiskSegs], padX + 8, dy + 95, w - 12, 14, {
      size: 11.5,
      color: '#FCA5A5',
      highlightColor: '#4ADE80',
      maxLines: 2,
    });

    if (!unlocked) {
      const canBuy = prereq.ok && pt >= def.unlockCost;
      this.drawPaperButton(ctx, hits, padX, dy + 130, w, 28, !prereq.ok ? `🔒 ${prereq.reason || t('meta.btn_need_pre')}` : pt >= def.unlockCost ? t('meta.btn_unlock_dir', { cost: def.unlockCost }) : t('meta.btn_no_pts', { cost: def.unlockCost }), () => {
        const prevLv = getMasterySealLevelInfo(ast).level;
        if (def.source === 'fusion') ast.locked = true;
        const r = league.unlockV6Directive(dirId);
        if (r.ok) {
          league.markTutorialStep('meta');
          SoundEngine.playGoalCheer();
          this.triggerUnlockFx(`directive:${dirId}`, ZONE_COLOR[def.zone]);
          const curPool = league.getV6Astrolabe().checkpointPools[this.activeCheckpoint] ?? [];
          if (curPool.length < 4) league.toggleV6CheckpointCard(this.activeCheckpoint, dirId);
          const nextLv = getMasterySealLevelInfo(league.getV6Astrolabe()).level;
          this.showNotice(nextLv > prevLv ? t('meta.notice_book_complete', { lv: nextLv }) : t('meta.notice_dir_ok', { name: def.name }));
          actions.onSave();
        } else {
          SoundEngine.playWarning();
          this.showNotice(r.reason || t('meta.notice_fail_generic'));
        }
      }, { style: canBuy ? 'stamp_btn' : 'ink_box', accent: '#FCA5A5', disabled: !canBuy, fontSize: 12 });
    } else {
      this.drawPaperButton(ctx, hits, padX, dy + 130, w, 28, equipped ? t('meta.btn_in_deck', { n: pool.length }) : t('meta.btn_add_deck', { n: pool.length }), () => {
        const r = league.toggleV6CheckpointCard(this.activeCheckpoint, dirId);
        if (r.ok) {
          SoundEngine.playClick();
          this.showNotice(r.equipped ? t('meta.notice_added_dir', { name: def.name }) : t('meta.notice_removed_dir', { name: def.name }));
          actions.onSave();
        } else {
          SoundEngine.playWarning();
          this.showNotice(r.reason || t('meta.notice_op_fail'));
        }
      }, { style: equipped ? 'highlight' : 'sticky', accent: equipped ? '#BBF7D0' : '#E8D59E', fontSize: 12 });
    }

    this.drawHandText(ctx, t('meta.sat_header', { n: sats.length }), padX, dy + 172, { size: 12.5, bold: true, color: '#F3D27A' });
    const tierNames: Record<V6SatelliteKey, string> = { A: t('meta.sat_tier_A'), B: t('meta.sat_tier_B'), C: t('meta.sat_tier_C') };
    (['A', 'B', 'C'] as V6SatelliteKey[]).forEach((sk, idx) => {
      const sDef = def.satellites[sk];
      const sy = dy + 184 + idx * 46;
      const isLit = sats.includes(sk);
      const canBuy = unlocked && !isLit && pt >= sDef.cost;
      this.drawSketchRule(ctx, padX, sy + 42, padX + w, sy + 42, 'rgba(243, 210, 122, 0.16)', `${dirId}_${sk}`, 1, true);
      this.drawHandText(ctx, `${tierNames[sk]}·${sDef.label}`, padX, sy + 11, { size: 12, bold: true, color: isLit ? '#86EFAC' : '#F2EAD6' });
      drawWrappedText(ctx, sDef.desc, padX, sy + 22, w - 66, 13, { size: 11, color: '#B6C4BC', maxLines: 1 });
      if (isLit) this.drawInkTag(ctx, padX + w - 54, sy + 10, t('meta.tag_upgraded'), '#86EFAC');
      else {
        this.drawPaperButton(ctx, hits, padX + w - 60, sy + 10, 58, 22, `${sDef.cost}pt`, () => {
          const r = league.unlockV6DirectiveSatellite(dirId, sk);
          if (r.ok) {
            SoundEngine.playGoalCheer();
            this.triggerUnlockFx(`directive:${dirId}`, INK_RED);
            this.showNotice(t('meta.notice_sat_ok', { name: def.name, tier: tierNames[sk] }));
            actions.onSave();
          } else this.showNotice(r.reason || t('meta.notice_sat_fail'));
        }, { style: canBuy ? 'sticky' : 'ink_box', disabled: !canBuy, fontSize: 11 });
      }
    });

    this.renderRelationFooter(ctx, hits, league, 'directive', dirId, dx, dy + dh - 56, dw);
  }

  private renderSkillNote(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    skillId: string,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    actions: { onSave: () => void }
  ): void {
    const sk = V6_ACTIVE_SKILL_MAP[skillId];
    if (!sk) return;
    const ast = league.getV6Astrolabe();
    const pt = league.getState().metaPointsTotal;
    const unlocked = ast.unlockedSkills.includes(skillId);
    const prereq = this.canUnlockNodeReady(ast, 'skill', skillId);
    const equipped = ast.equippedSkills.includes(skillId);
    const curBranch = ast.skillBranchChoice[skillId] ?? 'A';
    const padX = dx + 22;
    const w = dw - 44;

    const w1 = this.drawInkTag(ctx, padX, dy + 2, t('meta.tag_f_skill'), '#93C5FD');
    this.drawInkTag(ctx, padX + w1 + 5, dy + 2, `CD ${sk.cooldownMinutes}'`, '#F3D27A');
    const skImg = AssetLoader.get(getSkillAssetId(sk.id, sk.style, sk.tendency));
    if (skImg && typeof ctx.drawImage === 'function') ctx.drawImage(skImg, padX + w - 40, dy + 2, 38, 38);

    this.drawHandText(ctx, sk.name, padX, dy + 36, { size: 17.5, bold: true, color: '#F2EAD6' });
    this.drawHandText(ctx, t('meta.skill_limit', { sit: sk.situationLabel, max: sk.maxPerMatch }), padX, dy + 54, { size: 11, color: '#B6C4BC' });

    ctx.save();
    ctx.fillStyle = 'rgba(96, 165, 250, 0.12)';
    ctx.fillRect(padX, dy + 66, w, 50);
    ctx.fillStyle = THEME.BLUE_LIGHT;
    ctx.fillRect(padX, dy + 66, 3, 50);
    ctx.restore();
    this.drawHandText(ctx, `⚡ ${sk.instantLabel}`, padX + 8, dy + 79, { size: 12, bold: true, color: '#93C5FD' });
    drawWrappedText(ctx, `${sk.powerLabel} (${sk.durationMinutes}')`, padX + 8, dy + 92, w - 12, 14, { size: 11.5, color: '#E2EBE6', maxLines: 2 });

    if (!unlocked) {
      const isSpecial = sk.source === 'mastery' || sk.source === 'core';
      const canBuy = !isSpecial && prereq.ok && pt >= sk.unlockCost;
      this.drawPaperButton(ctx, hits, padX, dy + 124, w, 28, isSpecial ? t('meta.btn_auto_unlock') : !prereq.ok ? t('meta.btn_need_pre') : pt >= sk.unlockCost ? t('meta.btn_unlock_sk', { cost: sk.unlockCost }) : t('meta.btn_no_pts', { cost: sk.unlockCost }), () => {
        const prevLv = getMasterySealLevelInfo(ast).level;
        const r = league.unlockV6Skill(skillId);
        if (r.ok) {
          league.markTutorialStep('meta');
          SoundEngine.playGoalCheer();
          this.triggerUnlockFx(`skill:${skillId}`, THEME.RED_LIGHT);
          const nextLv = getMasterySealLevelInfo(league.getV6Astrolabe()).level;
          this.showNotice(nextLv > prevLv ? t('meta.notice_book_complete', { lv: nextLv }) : t('meta.notice_sk_ok', { name: sk.name }));
          actions.onSave();
        } else {
          SoundEngine.playWarning();
          this.showNotice(r.reason || t('meta.notice_unlock_fail'));
        }
      }, { style: canBuy ? 'stamp_btn' : 'ink_box', accent: '#FCA5A5', disabled: !canBuy, fontSize: 12 });
    } else {
      this.drawPaperButton(ctx, hits, padX, dy + 124, w, 28, equipped ? t('meta.btn_in_f', { n: ast.equippedSkills.length }) : t('meta.btn_add_f', { n: ast.equippedSkills.length }), () => {
        const r = league.toggleV6EquippedSkill(skillId);
        if (r.ok) {
          SoundEngine.playClick();
          this.showNotice(r.equipped ? t('meta.notice_eq_sk', { name: sk.name }) : t('meta.notice_uneq_sk', { name: sk.name }));
          actions.onSave();
        } else {
          SoundEngine.playWarning();
          this.showNotice(r.reason || t('meta.notice_op_fail'));
        }
      }, { style: equipped ? 'highlight' : 'sticky', accent: equipped ? '#BBF7D0' : '#E8D59E', fontSize: 12 });
    }

    this.drawHandText(ctx, t('meta.branch_header'), padX, dy + 168, { size: 12, bold: true, color: '#F3D27A' });
    ([['A', sk.branchA], ['B', sk.branchB]] as const).forEach(([ch, br], idx) => {
      const by = dy + 180 + idx * 68;
      const chosen = unlocked && curBranch === ch;
      ctx.save();
      ctx.fillStyle = chosen ? 'rgba(74, 222, 128, 0.14)' : 'rgba(255, 255, 255, 0.04)';
      ctx.strokeStyle = chosen ? '#4ADE80' : 'rgba(243, 210, 122, 0.25)';
      ctx.lineWidth = chosen ? 1.6 : 1;
      ctx.fillRect(padX, by, w, 60);
      ctx.strokeRect(padX, by, w, 60);
      ctx.restore();
      this.drawHandText(ctx, t('meta.branch_item', { ch, label: br.label }), padX + 8, by + 15, { size: 12.5, bold: true, color: chosen ? '#86EFAC' : '#F2EAD6' });
      this.drawHandText(ctx, chosen ? t('meta.branch_on') : unlocked ? t('meta.branch_swap') : '', padX + w - 8, by + 15, { size: 11, bold: chosen, color: chosen ? '#86EFAC' : '#9CAFA4', align: 'right' });
      drawWrappedText(ctx, br.desc, padX + 8, by + 28, w - 14, 14, { size: 11, color: '#B6C4BC', maxLines: 2 });
      if (unlocked && !chosen) {
        hits.add(padX, by, w, 60, () => {
          league.setV6SkillBranch(skillId, ch);
          SoundEngine.playClick();
          this.showNotice(t('meta.notice_branch_swapped', { name: sk.name, ch }));
          actions.onSave();
        });
      }
    });

    this.renderRelationFooter(ctx, hits, league, 'skill', skillId, dx, dy + dh - 56, dw);
  }

  private renderFusionNote(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    fusionId: string,
    dx: number,
    dy: number,
    dw: number,
    _dh: number,
    actions: { onSave: () => void }
  ): void {
    const f = V6_FUSION_MAP[fusionId];
    if (!f) return;
    const ast = league.getV6Astrolabe();
    const pt = league.getState().metaPointsTotal;
    const unlocked = ast.unlockedFusions.includes(fusionId);
    const prereq = this.canUnlockNodeReady(ast, 'fusion', fusionId);
    const curBr = ast.fusionBranchChoice[fusionId] ?? 'A';
    const royalDir = V6_DIRECTIVE_MAP[f.royalDirectiveId];
    const padX = dx + 22;
    const w = dw - 44;

    this.drawInkTag(ctx, padX, dy + 2, t('meta.note_fusion_hdr', { style: tStyleName(f.style), sys: SYSTEM_LABELS[f.system].name }), '#F3D27A');
    this.drawHandText(ctx, f.name, padX, dy + 38, { size: 18, bold: true, color: '#F2EAD6' });

    if (!unlocked) {
      const canBuy = prereq.ok && pt >= f.unlockCost;
      this.drawPaperButton(ctx, hits, padX, dy + 58, w, 30, !prereq.ok ? t('meta.btn_need_origins') : pt >= f.unlockCost ? t('meta.btn_unlock_fusion', { cost: f.unlockCost }) : t('meta.btn_no_pts', { cost: f.unlockCost }), () => {
        ast.locked = true;
        const r = league.unlockV6Fusion(fusionId);
        if (r.ok) {
          SoundEngine.playGoalCheer();
          this.showNotice(t('meta.notice_fusion_ok', { name: f.name }));
          actions.onSave();
        } else {
          SoundEngine.playWarning();
          this.showNotice(r.reason || t('meta.notice_unlock_fail'));
        }
      }, { style: canBuy ? 'stamp_btn' : 'ink_box', accent: '#FCA5A5', disabled: !canBuy, fontSize: 12 });
    } else {
      this.drawHandText(ctx, t('meta.fusion_active'), padX, dy + 68, { size: 12.5, bold: true, color: '#86EFAC' });
    }

    ([['A', f.branchA], ['B', f.branchB]] as const).forEach(([ch, br], idx) => {
      const by = dy + 98 + idx * 74;
      const chosen = unlocked && curBr === ch;
      ctx.save();
      ctx.fillStyle = chosen ? 'rgba(243, 210, 122, 0.14)' : 'rgba(255, 255, 255, 0.04)';
      ctx.strokeStyle = chosen ? '#F3D27A' : 'rgba(243, 210, 122, 0.25)';
      ctx.lineWidth = chosen ? 1.6 : 1;
      ctx.fillRect(padX, by, w, 66);
      ctx.strokeRect(padX, by, w, 66);
      ctx.restore();
      this.drawHandText(ctx, t('meta.plan_item', { ch, label: br.label }), padX + 8, by + 15, { size: 12.5, bold: true, color: chosen ? '#F3D27A' : '#F2EAD6' });
      this.drawHandText(ctx, chosen ? t('meta.branch_on') : unlocked ? t('meta.branch_swap') : '', padX + w - 8, by + 15, { size: 11, bold: chosen, color: chosen ? '#86EFAC' : '#9CAFA4', align: 'right' });
      drawWrappedText(ctx, br.desc, padX + 8, by + 30, w - 14, 15, { size: 11.5, color: '#B6C4BC', maxLines: 2 });
      if (unlocked && !chosen) {
        hits.add(padX, by, w, 66, () => {
          league.setV6FusionBranch(fusionId, ch);
          SoundEngine.playClick();
          this.showNotice(t('meta.notice_fusion_swapped', { name: f.name, ch }));
          actions.onSave();
        });
      }
    });

    if (royalDir) {
      const ry = dy + 256;
      this.drawSketchRule(ctx, padX, ry - 4, padX + w, ry - 4, 'rgba(243, 210, 122, 0.22)', 'royal_div', 1, true);
      this.drawHandText(ctx, t('meta.royal_ace', { name: royalDir.name }), padX, ry + 14, { size: 13, bold: true, color: '#DDD6FE' });
      drawWrappedText(ctx, royalDir.benefitSummary, padX, ry + 30, w, 15, { size: 11.5, color: '#E2EBE6', maxLines: 2 });
      this.drawPaperButton(ctx, hits, padX, ry + 68, w, 26, t('meta.btn_view_royal'), () => this.selectNode({ kind: 'directive', id: royalDir.id }), { style: 'sticky', fontSize: 12 });
    }
  }

  private renderSealNote(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    sealId: string,
    dx: number,
    dy: number,
    dw: number,
    _dh: number,
    actions: { onSave: () => void }
  ): void {
    const seal = V6_MASTERY_SEAL_MAP[sealId];
    if (!seal) return;
    const ast = league.getV6Astrolabe();
    const prog = getTacticalBookProgress(ast, { kind: 'style', style: seal.style });
    const unlocked = ast.unlockedMasterySeals.includes(sealId) || prog.completed;
    const ult = V6_ACTIVE_SKILL_MAP[seal.activeSkillId];
    const padX = dx + 22;
    const w = dw - 44;

    this.drawInkTag(ctx, padX, dy + 4, t('meta.tag_seal_complete'), '#F3D27A');
    this.drawHandText(ctx, seal.name, padX, dy + 40, { size: 18, bold: true, color: '#F2EAD6' });
    drawWrappedText(ctx, seal.desc, padX, dy + 60, w, 17, { size: 12, color: '#B6C4BC', maxLines: 3 });

    this.drawSketchRule(ctx, padX, dy + 118, padX + w, dy + 118, 'rgba(243, 210, 122, 0.22)', 'seal_d1', 1, true);
    this.drawHandText(ctx, `${prog.title}: ${prog.pct}%`, padX, dy + 136, { size: 13.5, bold: true, color: '#F2EAD6' });
    this.drawHighlighterBar(ctx, padX, dy + 152, w, 8, prog.pct / 100, unlocked ? '#4ADE80' : '#FACC15');
    this.drawHandText(ctx, unlocked ? t('meta.seal_done_txt') : t('meta.seal_rem_txt', { rem: prog.remaining }), padX, dy + 174, { size: 11.5, color: unlocked ? '#86EFAC' : '#F3D27A' });

    if (ult) {
      this.drawSketchRule(ctx, padX, dy + 196, padX + w, dy + 196, 'rgba(243, 210, 122, 0.22)', 'seal_d2', 1, true);
      this.drawHandText(ctx, t('meta.ult_title', { name: ult.name }), padX, dy + 216, { size: 13.5, bold: true, color: '#93C5FD' });
      drawWrappedText(ctx, `${ult.instantLabel} · ${ult.powerLabel}`, padX, dy + 234, w, 15, { size: 11.5, color: '#E2EBE6', maxLines: 2 });
      this.drawPaperButton(ctx, hits, padX, dy + 274, w, 26, t('meta.btn_view_ult'), () => this.selectNode({ kind: 'skill', id: ult.id }), { style: 'sticky', fontSize: 12 });
    }
    void actions;
  }

  private renderCoreNote(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    dx: number,
    dy: number,
    dw: number,
    _dh: number,
    actions: { onSave: () => void }
  ): void {
    const ast = league.getV6Astrolabe();
    const sealInfo = getMasterySealLevelInfo(ast);
    const ult = V6_ACTIVE_SKILL_MAP['sk_ult_core'];
    const padX = dx + 22;
    const w = dw - 44;

    this.drawInkTag(ctx, padX, dy + 2, t('meta.seal_lv_max', { lv: sealInfo.level, max: 9 }), '#FCA5A5');
    const coreSealImg = AssetLoader.get(getSealRankAssetId(sealInfo.level));
    if (coreSealImg && typeof ctx.drawImage === 'function') {
      ctx.drawImage(coreSealImg, padX + w - 42, dy, 40, 40);
    }
    this.drawHandText(ctx, t('meta.seal_ladder_hdr'), padX, dy + 38, { size: 18, bold: true, color: '#F2EAD6' });

    const tiers: Array<{ lv: number; title: string; desc: string }> = [
      { lv: 1, title: t('meta.core_t1_title'), desc: t('meta.core_t1_desc') },
      { lv: 3, title: t('meta.core_t2_title'), desc: t('meta.core_t2_desc') },
      { lv: 6, title: t('meta.core_t3_title'), desc: t('meta.core_t3_desc') },
      { lv: 9, title: t('meta.core_t4_title'), desc: t('meta.core_t4_desc') },
    ];

    tiers.forEach((tierItem, idx) => {
      const ty = dy + 60 + idx * 58;
      const reached = sealInfo.level >= tierItem.lv || (tierItem.lv === 3 && sealInfo.totalFootballUnlocked);
      if (reached) {
        ctx.save();
        ctx.fillStyle = 'rgba(74, 222, 128, 0.12)';
        ctx.fillRect(padX, ty, w, 50);
        ctx.fillStyle = '#4ADE80';
        ctx.fillRect(padX, ty, 3, 50);
        ctx.restore();
      } else {
        this.drawSketchRule(ctx, padX, ty + 52, padX + w, ty + 52, 'rgba(243, 210, 122, 0.16)', `tier_${tierItem.lv}`, 1, true);
      }
      this.drawHandText(ctx, `${reached ? '✓ ' : '○ '}${tierItem.title}`, padX + 6, ty + 14, { size: 12.5, bold: true, color: reached ? '#86EFAC' : '#F2EAD6' });
      drawWrappedText(ctx, tierItem.desc, padX + 6, ty + 27, w - 10, 14, { size: 11, color: '#B6C4BC', maxLines: 2 });
    });

    if (ult) {
      const uy = dy + 300;
      this.drawHandText(ctx, t('meta.ult_title', { name: ult.name }), padX, uy + 10, { size: 13, bold: true, color: '#93C5FD' });
      this.drawPaperButton(ctx, hits, padX, uy + 28, w, 26, t('meta.btn_view_core_ult'), () => this.selectNode({ kind: 'skill', id: ult.id }), { style: 'sticky', fontSize: 12 });
    }
    void actions;
  }
}
