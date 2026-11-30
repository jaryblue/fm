/**
 * V6 局外养成中枢（方案 A · 移动/桌面双端零悬停依赖版）：
 * - 150° 宽幅单向放射星图（-167° ~ -13°）+ 双阶手牌母子卡座（1TP 稳健 + 2TP 爆发并列）
 * - 彻底摆脱鼠标悬停依赖（Touch-First）：
 *   1) 轻触任一节点即聚焦（不强弹大抽屉遮挡星盘），全盘点亮前置线 + 金色机制共振弧；
 *   2) 左上角拱肩空区常驻【选中节点速览与一键操作舱】（支持原地一键点亮、一键上下阵、1TP/2TP 切换、按需展开深度改造抽屉）；
 *   3) 右上角拱肩空区实时展示【当前机制共振闭环说明】，默认聚焦 12 点钟融合奇点，进页第一眼即看懂 Build 配合；
 *   4) 外沿 6 组手牌卡座 + 6 个主动技全量保留清爽微标签（间距 > 68px 零重叠），告别手机端盲猜图标；
 *   5) 支持单指左右划动星盘直接旋转外环流派 / 内环防线，底部常驻 4 手牌 + F1~F4 主动技配装 Dock。
 */

import { LeagueManager } from '../../../core/src/LeagueManager';
import {
  getAlignedFusions,
  getV6NodePrerequisites,
  INNER_RING_SYSTEMS,
  isStyleVisibleInFog,
  OUTER_RING_STYLES,
  STYLE_LABELS,
  STYLE_ORIGIN_PASSIVE,
  SYSTEM_FORMATIONS,
  SYSTEM_LABELS,
  SYSTEM_ORIGIN_PASSIVE,
  V6_ACTIVE_SKILL_MAP,
  V6_ACTIVE_SKILLS,
  V6_ALL_PASSIVES,
  V6_DIRECTIVE_MAP,
  V6_DIRECTIVES,
  V6_FUSION_MAP,
  V6_MASTERY_SEAL_MAP,
  V6_MASTERY_SEALS,
  V6_PASSIVE_MAP,
  V6_SEGMENTS,
  V6_STYLE_PASSIVES,
  V6_SYSTEM_PASSIVES,
  canUnlockCore,
  canUnlockMasterySeal,
  canUnlockV6Node,
  type V6AstrolabeState,
  type V6CheckpointKey,
  type V6DirectiveDef,
  type V6PassiveDef,
  type V6SatelliteKey,
} from '../../../core/src/v6';
import { DefenseSystem, FormationName, TacticalStyle } from '../../../engine/src/types';
import { AssetLoader, type ArtAssetId, getDirectiveAssetId, getSkillAssetId } from '../AssetLoader';
import {
  drawAstrolabeBackdropAndRings,
  drawAstrolabeCircleNode,
  drawAstrolabeHexFusionNode,
  drawAstrolabeSmoothStarEdge,
  drawAstrolabeSynergyArc,
  drawBrassRivet,
} from '../AstrolabeVisuals';
import {
  drawBadge,
  drawBroadcastHeader,
  drawButton,
  drawNavRail,
  drawPrintCard,
  drawRoundRect,
  drawText,
  drawWrappedText,
  fitText,
  getHalftonePattern,
  HitRegistry,
  NavRailTab,
} from '../CanvasKit';
import { SoundEngine } from '../SoundEngine';
import { IS_MOBILE, THEME } from '../Theme';
import { drawIcon, drawSkillGlyph, SkillGlyphKind } from '../VectorIcons';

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
  | { kind: 'formation'; formation: FormationName }
  | { kind: 'directive'; id: string }
  | { kind: 'skill'; id: string }
  | { kind: 'passive'; id: string }
  | { kind: 'catalog_directives' }
  | { kind: 'catalog_skills' };

const ZONE_COLOR: Record<'ATT' | 'MID' | 'DEF', string> = {
  ATT: '#F43F5E',
  MID: '#38BDF8',
  DEF: '#22C55E',
};

const ZONE_LABEL: Record<'ATT' | 'MID' | 'DEF', string> = {
  ATT: '前场',
  MID: '中场',
  DEF: '后场',
};

type SynergyTag = 'streak' | 'skill_cd' | 'press' | 'setpiece' | 'counter' | 'stamina';

const SYNERGY_TAG_META: Record<SynergyTag, { badge: string; loopDesc: string }> = {
  streak: {
    badge: '⚡连传共振',
    loopDesc: '短传被动与手牌高频触发连传 ➔ 激活回体、必射正与奇点减冷却闭环',
  },
  skill_cd: {
    badge: '⏱减CD充能',
    loopDesc: '被动/手牌/奇点缩减冷却或强化分支 ➔ 高频刷新 F1~F4 子弹时间大招',
  },
  press: {
    badge: '⚔逼抢断球',
    loopDesc: '扩大逼抢与拦截半径 ➔ 抢断瞬间触发提速爆发、削弱对手节奏与减CD',
  },
  setpiece: {
    badge: '🎯传中定位',
    loopDesc: '边路套上传中提高角球/任意球率 ➔ 联动定位球增伤大招与反击蓄威',
  },
  counter: {
    badge: '🔥反击护盾',
    loopDesc: '扑救/封堵/连传叠加反击威能与绝杀护盾 ➔ 攻防转换一击致命',
  },
  stamina: {
    badge: '♻体能续航',
    loopDesc: '降低己方体能消耗并持续压榨对手体能 ➔ 下半场与决胜段全面碾压',
  },
};

function extractNodeSynergyTags(key: string, ast: V6AstrolabeState): SynergyTag[] {
  const tags = new Set<SynergyTag>();
  const scanHooks = (hooks?: Array<{ trigger?: string; action?: string }>) => {
    if (!hooks) return;
    for (const h of hooks) {
      if (h.trigger === 'onPassStreak') tags.add('streak');
      if (h.trigger === 'onTackle' || h.trigger === 'onIntercept' || h.trigger === 'onOffsideTrap') tags.add('press');
      if (h.trigger === 'onCross' || h.trigger === 'onCorner') tags.add('setpiece');
      if (h.trigger === 'onSave' || h.trigger === 'onBlock') tags.add('counter');
      if (h.trigger === 'onPossessionTick') tags.add('stamina');
      if (h.action === 'cutSkillCd') tags.add('skill_cd');
      if (h.action === 'addCounter' || h.action === 'addShield') tags.add('counter');
      if (h.action === 'healTeam' || h.action === 'drainOppStamina') tags.add('stamina');
    }
  };

  if (key.startsWith('passive:')) {
    const p = V6_PASSIVE_MAP[key.slice(8)];
    if (!p) return [];
    scanHooks(p.hooks);
    if ((p.tacticalMod?.shortPassBias ?? 0) >= 0.04) tags.add('streak');
    if ((p.tacticalMod?.pressDistBonus ?? 0) > 0 || p.tacticalMod?.extraPresser) tags.add('press');
    if ((p.tacticalMod?.crossBias ?? 0) > 0 || (p.cornerRateMul ?? 1) > 1 || (p.freeKickRateMul ?? 1) > 1) tags.add('setpiece');
    if ((p.maxCounterStacks ?? 0) > 0 || (p.startingShields ?? 0) > 0 || (p.blockBonus ?? 0) > 0) tags.add('counter');
    if ((p.tacticalMod?.staminaDrainMul ?? 1) < 0.98) tags.add('stamina');
  } else if (key.startsWith('directive:')) {
    const d = V6_DIRECTIVE_MAP[key.slice(10)];
    if (!d) return [];
    const bm = d.baseEffect.tacticalMod;
    if (d.baseEffect.mechanic === 'tiki_taka_flow' || (bm?.shortPassBias ?? 0) >= 0.08) tags.add('streak');
    if (d.baseEffect.mechanic === 'high_press_blitz' || (bm?.pressDistBonus ?? 0) >= 3) tags.add('press');
    if ((bm?.crossBias ?? 0) > 0 || (bm?.cornerRateMul ?? 1) > 1.15 || (bm?.freeKickRateMul ?? 1) > 1.15) tags.add('setpiece');
    const litSats = ast.directiveSatellites[d.id] ?? [];
    for (const sk of (litSats.length > 0 ? litSats : (['C'] as V6SatelliteKey[]))) {
      const s = d.satellites[sk];
      scanHooks(s.extraHooks);
    }
  } else if (key.startsWith('skill:')) {
    const sk = V6_ACTIVE_SKILL_MAP[key.slice(6)];
    if (!sk) return [];
    tags.add('skill_cd');
    if (sk.situation === 'high_possession') tags.add('streak');
    if (sk.situation === 'midfield_press' || sk.instantAction === 'tempo_burst_intercept') tags.add('press');
    if (sk.instantAction === 'win_foul_setpiece' || sk.baseEffect.mechanic === 'set_piece_nuke') tags.add('setpiece');
    if (sk.situation === 'counter_opportunity') tags.add('counter');
    const activeBr = (ast.skillBranchChoice[sk.id] ?? 'A') === 'B' ? sk.branchB : sk.branchA;
    if (activeBr.tag === 'counter_damage_amp' || activeBr.tag === 'grant_shield_stack') tags.add('counter');
    if (activeBr.tag === 'heal_team' || activeBr.tag === 'drain_opp_stamina') tags.add('stamina');
    if (activeBr.tag === 'steal_tempo') tags.add('press');
  } else if (key.startsWith('fusion:')) {
    const f = V6_FUSION_MAP[key.slice(7)];
    if (!f) return [];
    const activeBr = (ast.fusionBranchChoice[f.id] ?? 'A') === 'B' ? f.branchB : f.branchA;
    scanHooks(activeBr.hooks);
    if (activeBr.skillDualBranch || (activeBr.skillTempRankBonus ?? 0) > 0) tags.add('skill_cd');
    if ((activeBr.maxCounterStacks ?? 0) > 0 || (activeBr.startingShields ?? 0) > 0) tags.add('counter');
    if ((activeBr.tacticalMod?.staminaDrainMul ?? 1) < 0.92) tags.add('stamina');
    if ((activeBr.tacticalMod?.dualOverlap ?? false) || (activeBr.tacticalMod?.boxCrashBonus ?? 0) > 0) tags.add('setpiece');
  } else if (key.startsWith('seal:')) {
    const seal = V6_MASTERY_SEAL_MAP[key.slice(5)];
    if (seal) {
      tags.add('skill_cd');
      scanHooks(seal.hooks);
      if ((seal.staminaDiscount ?? 0) > 0) tags.add('stamina');
      if ((seal.cornerMulBonus ?? 0) > 0) tags.add('setpiece');
      if ((seal.startingShields ?? 0) > 0) tags.add('counter');
    }
  }
  return Array.from(tags);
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
  private selected: SelectedTarget | null = null;
  private drawerOpen = false;
  private showSynergyLines = false;
  private viewMode: 'astrolabe' | 'prism' =
    typeof localStorage !== 'undefined' && localStorage.getItem('fm_meta_view_mode') === 'prism'
      ? 'prism'
      : 'astrolabe';
  private selectedFormation: FormationName | null = null;
  private lastLeftPrismRect = { x: 96, y: 110, w: 320, h: 518 };
  private lastRightPrismRect = { x: 540, y: 110, w: 720, h: 518 };
  private activeCheckpoint: V6CheckpointKey = 's1';
  private catalogFilterStyle: 'ALL' | TacticalStyle | 'formation' | 'fusion' = 'ALL';
  private catalogPage = 0;

  private animTime = 0;
  private outerRotOffset = 0;
  private outerRotVel = 0;
  private innerRotOffset = 0;
  private innerRotVel = 0;
  private rotFlashTimer = 0;
  private rotFlashRing: 'outer' | 'inner' = 'outer';
  private lastMapRect = { x: 96, y: 110, w: 1168, h: 518 };
  private lastDrawerRect = { x: 850, y: 114, w: 408, h: 512 };
  private lastDialGeom = { cx: 680, cy: 602, baseR: 434 };
  private labelWidthCache = new Map<string, number>();
  private dockHoveredNodeKey: string | null = null;
  private notice = '';

  // 触控/鼠标极坐标连续拖拽、惯性滑行与档位吸附回弹状态
  private dragActive = false;
  private dragRing: 'outer' | 'inner' | null = null;
  private dragPrevAng = 0;
  private dragAccumAng = 0;
  private dragAngularVel = 0;
  private dragLastMs = 0;
  private dragRotated = false;
  private coastRing: 'outer' | 'inner' | null = null;
  private coastVel = 0;
  private leagueRef: LeagueManager | null = null;
  private onSaveRef: (() => void) | null = null;

  public isAnimating(): boolean {
    return (
      this.dragActive ||
      this.coastRing !== null ||
      Math.abs(this.outerRotOffset) > 0.002 ||
      Math.abs(this.outerRotVel) > 0.002 ||
      Math.abs(this.innerRotOffset) > 0.002 ||
      Math.abs(this.innerRotVel) > 0.002 ||
      this.rotFlashTimer > 0
    );
  }

  public handleEscape(): boolean {
    if (this.drawerOpen) {
      this.drawerOpen = false;
      return true;
    }
    return false;
  }

  private inDrawer(x: number, y: number): boolean {
    if (!this.drawerOpen) return false;
    const d = this.lastDrawerRect;
    return x >= d.x && x <= d.x + d.w && y >= d.y && y <= d.y + d.h;
  }

  private canUnlockNodeReady(
    ast: V6AstrolabeState,
    kind: 'passive' | 'directive' | 'skill' | 'fusion',
    id: string
  ): { ok: boolean; reason?: string; missing: ReturnType<typeof canUnlockV6Node>['missing'] } {
    return canUnlockV6Node(ast.locked ? ast : { ...ast, locked: true }, kind, id);
  }

  private stepRingCrossings(ring: 'outer' | 'inner'): void {
    if (!this.leagueRef || !this.onSaveRef) return;
    const stepAng = ring === 'outer' ? Math.PI / 3 : (2 * Math.PI) / 3;
    const halfStep = stepAng * 0.5;
    let cur = ring === 'outer' ? this.outerRotOffset : this.innerRotOffset;
    let stepped = false;
    while (cur > halfStep) {
      if (!this.commitStepSilent(this.leagueRef, ring, 1)) break;
      cur -= stepAng;
      stepped = true;
    }
    while (cur < -halfStep) {
      if (!this.commitStepSilent(this.leagueRef, ring, -1)) break;
      cur += stepAng;
      stepped = true;
    }
    if (ring === 'outer') this.outerRotOffset = cur;
    else this.innerRotOffset = cur;
    if (stepped) this.onSaveRef();
  }

  private commitStepSilent(league: LeagueManager, ring: 'outer' | 'inner', dir: 1 | -1): boolean {
    const ast = league.getV6Astrolabe();
    if (ast.locked) ast.locked = false;
    const r = league.rotateV6Astrolabe(ring, dir);
    if (!r.ok) return false;
    SoundEngine.playAstrolabeRotate(ring);
    const aligned = getAlignedFusions(ast.outerRingStep, ast.innerRingStep);
    const topAl = aligned[0];
    this.selected = { kind: 'fusion', id: topAl.fusion.id };
    this.notice =
      ring === 'outer'
        ? `外环已转至【${STYLE_LABELS[topAl.style].name}】，12 点钟合成：${topAl.fusion.name}`
        : `内环已转至【${SYSTEM_LABELS[topAl.system].name}】，12 点钟合成：${topAl.fusion.name}`;
    this.rotFlashTimer = 0.42;
    this.rotFlashRing = ring;
    return true;
  }

  public update(dtSec: number): void {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    this.animTime += dt;

    if (!this.dragActive && this.coastRing) {
      const ring = this.coastRing;
      this.coastVel *= Math.exp(-5.2 * dt);
      if (ring === 'outer') this.outerRotOffset += this.coastVel * dt;
      else this.innerRotOffset += this.coastVel * dt;
      this.stepRingCrossings(ring);
      if (Math.abs(this.coastVel) < 0.52) {
        if (ring === 'outer') this.outerRotVel = this.coastVel;
        else this.innerRotVel = this.coastVel;
        this.coastRing = null;
        this.coastVel = 0;
      }
    }

    const stiffness = 225;
    const damping = 13.5;
    if (!(this.dragActive && this.dragRing === 'outer') && this.coastRing !== 'outer') {
      if (Math.abs(this.outerRotOffset) > 0.0005 || Math.abs(this.outerRotVel) > 0.0005) {
        const acc = -stiffness * this.outerRotOffset - damping * this.outerRotVel;
        this.outerRotVel += acc * dt;
        this.outerRotOffset += this.outerRotVel * dt;
        if (Math.abs(this.outerRotOffset) < 0.0012 && Math.abs(this.outerRotVel) < 0.015) {
          this.outerRotOffset = 0;
          this.outerRotVel = 0;
        }
      }
    }
    if (!(this.dragActive && this.dragRing === 'inner') && this.coastRing !== 'inner') {
      if (Math.abs(this.innerRotOffset) > 0.0005 || Math.abs(this.innerRotVel) > 0.0005) {
        const acc = -stiffness * this.innerRotOffset - damping * this.innerRotVel;
        this.innerRotVel += acc * dt;
        this.innerRotOffset += this.innerRotVel * dt;
        if (Math.abs(this.innerRotOffset) < 0.0012 && Math.abs(this.innerRotVel) < 0.015) {
          this.innerRotOffset = 0;
          this.innerRotVel = 0;
        }
      }
    }
    if (this.rotFlashTimer > 0) {
      this.rotFlashTimer = Math.max(0, this.rotFlashTimer - dt);
    }
  }

  public onPointerDown(x: number, y: number): void {
    const m = this.lastMapRect;
    if (this.viewMode === 'astrolabe' && !this.inDrawer(x, y) && x >= m.x && x <= m.x + m.w && y >= m.y && y <= m.y + m.h) {
      const { cx, cy, baseR } = this.lastDialGeom;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist >= 18 && dist <= baseR * 1.06) {
        this.dragActive = true;
        this.dragRing = dist <= baseR * 0.43 ? 'inner' : 'outer';
        this.dragPrevAng = Math.atan2(y - cy, x - cx);
        this.dragAccumAng = 0;
        this.dragAngularVel = 0;
        this.dragLastMs = performance.now();
        this.dragRotated = false;
        this.coastRing = null;
        this.coastVel = 0;
        return;
      }
    }
    this.dragActive = false;
    this.dragRing = null;
  }

  public onPointerMove(x: number, y: number): void {
    if (!this.dragActive || !this.dragRing || !this.leagueRef || !this.onSaveRef) return;
    const ast = this.leagueRef.getV6Astrolabe();
    const isBeginnerMode = !ast.fogCleared && this.leagueRef.getCurrentTierInfo().tier >= 6;
    if (isBeginnerMode) return;

    const { cx, cy } = this.lastDialGeom;
    const curAng = Math.atan2(y - cy, x - cx);
    let da = curAng - this.dragPrevAng;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    this.dragPrevAng = curAng;

    const now = performance.now();
    const dt = Math.max(0.008, (now - this.dragLastMs) / 1000);
    this.dragLastMs = now;
    const instVel = da / dt;
    this.dragAngularVel = this.dragAngularVel * 0.55 + Math.max(-14, Math.min(14, instVel)) * 0.45;
    this.dragAccumAng += Math.abs(da);
    if (this.dragAccumAng > 0.085) this.dragRotated = true;

    if (this.dragRing === 'outer') this.outerRotOffset += da;
    else this.innerRotOffset += da;
    this.stepRingCrossings(this.dragRing);
  }

  public onPointerUp(): void {
    if (this.dragActive && this.dragRing) {
      const ring = this.dragRing;
      if (Math.abs(this.dragAngularVel) > 0.65 && this.dragAccumAng > 0.05) {
        this.coastRing = ring;
        this.coastVel = this.dragAngularVel;
      } else if (this.dragRotated) {
        if (ring === 'outer') this.outerRotVel = this.dragAngularVel * 0.45;
        else this.innerRotVel = this.dragAngularVel * 0.45;
      }
    }
    this.dragActive = false;
    this.dragRing = null;
    this.dragRotated = false;
  }

  public onWheel(deltaY: number, x: number, y: number): boolean {
    if (this.inDrawer(x, y)) {
      if (this.selected?.kind === 'catalog_directives' || this.selected?.kind === 'catalog_skills') {
        this.catalogPage = Math.max(0, this.catalogPage + (deltaY > 0 ? 1 : -1));
        return true;
      }
      return false;
    }
    if (this.viewMode === 'prism' && this.leagueRef && this.onSaveRef) {
      const dir: 1 | -1 = deltaY > 0 ? -1 : 1;
      const lp = this.lastLeftPrismRect;
      const rp = this.lastRightPrismRect;
      if (x >= lp.x && x <= lp.x + lp.w && y >= lp.y && y <= lp.y + lp.h) {
        this.triggerRotate(this.leagueRef, 'inner', dir, this.onSaveRef);
        return true;
      }
      if (x >= rp.x && x <= rp.x + rp.w && y >= rp.y && y <= rp.y + rp.h) {
        this.triggerRotate(this.leagueRef, 'outer', dir, this.onSaveRef);
        return true;
      }
    }
    return false;
  }

  public onPinchZoom(_factor: number, _x: number, _y: number): void {}

  private triggerRotate(
    league: LeagueManager,
    ring: 'outer' | 'inner',
    dir: 1 | -1,
    onSave: () => void
  ): void {
    const ast = league.getV6Astrolabe();
    if (ast.locked) ast.locked = false;
    const r = league.rotateV6Astrolabe(ring, dir);
    if (!r.ok) return;
    SoundEngine.playAstrolabeRotate(ring);
    const aligned = getAlignedFusions(ast.outerRingStep, ast.innerRingStep);
    const topAl = aligned[0];
    // 旋盘后自动将聚焦锚点同步到新 12 点钟奇点，零悬停立即展示新组合联动！
    this.selected = { kind: 'fusion', id: topAl.fusion.id };
    this.coastRing = null;
    if (ring === 'outer') {
      this.outerRotOffset -= dir * (Math.PI / 3);
      this.outerRotVel = dir * 1.85;
      this.notice = `外环已转至【${STYLE_LABELS[topAl.style].name}】，12 点钟合成：${topAl.fusion.name}`;
    } else {
      this.innerRotOffset -= dir * ((2 * Math.PI) / 3);
      this.innerRotVel = dir * 2.45;
      this.notice = `内环已转至【${SYSTEM_LABELS[topAl.system].name}】，12 点钟合成：${topAl.fusion.name}`;
    }
    this.rotFlashTimer = 0.58;
    this.rotFlashRing = ring;
    onSave();
  }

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

  /**
   * 触控优先两段式点击：
   * - 首次轻触某节点：仅聚焦该节点（全宽星盘点亮前置线+金色共振弧+左上速览操作舱），不强弹大抽屉遮挡视野！
   * - 再次轻触已聚焦的同一节点（或当右侧详情抽屉已处于打开态时切换节点）：展开/更新右侧深度改造抽屉。
   */
  private selectOrOpenNode(target: SelectedTarget): void {
    SoundEngine.playClick();
    const curKey = this.targetToKey(this.selected);
    const nextKey = this.targetToKey(target);
    if (this.drawerOpen) {
      this.selected = target;
      return;
    }
    if (curKey && curKey === nextKey) {
      this.drawerOpen = true;
    } else {
      this.selected = target;
    }
  }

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
    this.leagueRef = league;
    this.onSaveRef = actions.onSave;

    const st = league.getState();
    const club = league.getUserClub();
    const ast = league.getV6Astrolabe();
    const hasRail = !!actions.onNavigate;

    // 默认聚焦当前 12 点钟融合奇点，无需悬停进页即展示完整 Build 共振闭环
    const aligned = getAlignedFusions(ast.outerRingStep, ast.innerRingStep);
    if (!this.selected) {
      this.selected = { kind: 'fusion', id: aligned[0].fusion.id };
    }

    drawBroadcastHeader(ctx, hits, {
      kicker: "12 O'CLOCK BAGUA ASTROLABE · 战术星盘与出战配装",
      title: '八卦战术星盘 · 12点钟配装中枢',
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

    // ==================== 顶部精简图形图例 + 快捷操作栏 (y: 74, h: 30) ====================
    const legW = 498;
    drawRoundRect(ctx, baseX, 74, legW, 30, 4, 'rgba(9, 20, 15, 0.88)', 'rgba(216, 168, 66, 0.36)', 1.1);
    ctx.save();
    ctx.fillStyle = THEME.LIME;
    ctx.beginPath();
    ctx.arc(baseX + 15, 89, 4.2, 0, Math.PI * 2);
    ctx.fill();
    drawText(ctx, '永久被动', baseX + 24, 89, { size: 11, bold: true, color: THEME.TX1 });

    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(baseX + 94, 89, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(baseX + 102, 87, 3.4, 0, Math.PI * 2);
    ctx.stroke();
    drawText(ctx, '双阶手牌(1·2)', baseX + 110, 89, { size: 11, bold: true, color: '#FDE68A' });

    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(baseX + 206, 83.5);
    ctx.lineTo(baseX + 211.5, 89);
    ctx.lineTo(baseX + 206, 94.5);
    ctx.lineTo(baseX + 200.5, 89);
    ctx.closePath();
    ctx.fill();
    drawText(ctx, 'F键大招', baseX + 217, 89, { size: 11, bold: true, color: '#7DD3FC' });

    ctx.fillStyle = THEME.GOLD_LIGHT;
    ctx.beginPath();
    ctx.arc(baseX + 281, 89, 4.8, 0, Math.PI * 2);
    ctx.fill();
    drawText(ctx, '融合奇点', baseX + 291, 89, { size: 11, bold: true, color: THEME.GOLD_LIGHT });

    ctx.strokeStyle = THEME.LIME;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(baseX + 361, 89, 5.2, 0, Math.PI * 2);
    ctx.stroke();
    drawText(ctx, '已出战', baseX + 371, 89, { size: 11, bold: true, color: THEME.LIME });

    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(baseX + 418, 89);
    ctx.lineTo(baseX + 436, 89);
    ctx.stroke();
    ctx.setLineDash([]);
    drawText(ctx, '机制共振', baseX + 441, 89, { size: 11, bold: true, color: '#FDE047' });
    ctx.restore();

    const isBeginnerMode = !ast.fogCleared && league.getCurrentTierInfo().tier >= 6;
    let rx = baseX + totalW;
    rx -= 96;
    const isCatalogOpen = this.drawerOpen && (this.selected?.kind === 'catalog_directives' || this.selected?.kind === 'catalog_skills');
    drawButton(ctx, hits, rx, 74, 96, 30, '全部图鉴', () => {
      this.selected = { kind: this.selected?.kind === 'catalog_directives' ? 'catalog_skills' : 'catalog_directives' };
      this.catalogPage = 0;
      this.drawerOpen = true;
    }, { active: isCatalogOpen, fontSize: 12 });

    if (isBeginnerMode) {
      rx -= 94;
      drawButton(ctx, hits, rx, 74, 88, 30, '展开全盘', () => {
        league.clearV6AstrolabeFog();
        this.notice = '已驱散迷雾，可左右划动星盘查看六大流派！';
        actions.onSave();
      }, { variant: 'ghost', fontSize: 12, icon: 'sparkle' });
    }

    rx -= 124;
    drawButton(ctx, hits, rx, 74, 118, 30, '对齐本队流派', () => {
      const styleIdx = Math.max(0, OUTER_RING_STYLES.indexOf(club.style));
      const desiredOuter = (6 - styleIdx) % 6;
      const diffOuter = ((desiredOuter - ast.outerRingStep) % 6 + 6) % 6;
      if (diffOuter !== 0) {
        const dir: 1 | -1 = diffOuter <= 3 ? 1 : -1;
        const steps = diffOuter <= 3 ? diffOuter : 6 - diffOuter;
        for (let s = 0; s < steps; s++) this.triggerRotate(league, 'outer', dir, actions.onSave);
      }
      this.notice = `已将【${STYLE_LABELS[club.style].name}】转至 12 点钟正中！`;
    }, { variant: 'ghost', fontSize: 12, icon: 'refresh' });

    rx -= 104;
    drawButton(ctx, hits, rx, 74, 98, 30, this.viewMode === 'prism' ? '星盘视图' : '双棱柱视图', () => {
      this.viewMode = this.viewMode === 'prism' ? 'astrolabe' : 'prism';
      if (typeof localStorage !== 'undefined') {
        try { localStorage.setItem('fm_meta_view_mode', this.viewMode); } catch {}
      }
      SoundEngine.playClick();
      this.notice = this.viewMode === 'prism' ? '已切换至【双棱柱纯树状视图】（滚轮可翻面）' : '已切换至【双环星盘视图】';
    }, { active: this.viewMode === 'prism', variant: this.viewMode === 'prism' ? 'gold' : 'ghost', fontSize: 11.5 });

    if (this.notice) {
      const nX = baseX + legW + 8;
      const nW = rx - nX - 8;
      if (nW >= 120) {
        drawRoundRect(ctx, nX, 74, nW, 30, 4, 'rgba(10, 22, 18, 0.84)', THEME.INK_LINE, 1.3);
        drawText(ctx, fitText(ctx, this.notice, nW - 14, 11), nX + 7, 89, { size: 11, color: THEME.LIME });
      }
    }

    // ==================== 上半主舞台：星盘视图 / 双棱柱纯树状视图 (y: 110, h: 518) ====================
    const mapX = baseX;
    const mapY = 110;
    const mapW = totalW;
    const mapH = 502;
    this.lastMapRect = { x: mapX, y: mapY, w: mapW, h: mapH };

    // ==================== 下半常驻：4 手牌卡片 + F1~F4 技能胶囊出战配装 Dock (y: 618, h: 86) ====================
    const dockY = mapY + mapH + 6;
    const dockH = 86;

    const posMap =
      this.viewMode === 'prism'
        ? this.renderPrismCanvas(ctx, hits, league, mapX, mapY, mapW, mapH, actions.onSave)
        : this.renderAstrolabeCanvas(ctx, hits, league, mapX, mapY, mapW, mapH, actions.onSave);
    drawRoundRect(ctx, mapX, mapY, mapW, mapH, 6, undefined, 'rgba(216, 168, 66, 0.26)', 1.4);
    if (this.viewMode === 'astrolabe') {
      this.renderSideRotateDials(ctx, hits, league, mapX, mapY, mapW, mapH, actions.onSave);
    }

    this.renderLoadoutDock(ctx, hits, league, mapX, dockY, mapW, dockH, posMap, actions.onSave);

    if (this.drawerOpen) {
      this.renderInspectorDrawer(ctx, hits, league, mapX, mapY, mapW, mapH, actions);
    }
  }

  private drawNodeLabel(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    color: string,
    bold = false,
    mono = false,
    size = 9.5,
    borderColor = 'rgba(148, 163, 184, 0.22)',
    bgColor = 'rgba(6, 13, 18, 0.84)'
  ): void {
    const fontStr = `${bold ? 'bold ' : ''}${size}px ${THEME.FONT_FAMILY}`;
    const cacheKey = `${fontStr}::${text}`;
    let tw = this.labelWidthCache.get(cacheKey);
    if (tw === undefined) {
      ctx.save();
      ctx.font = fontStr;
      tw = Math.ceil(ctx.measureText(text).width);
      ctx.restore();
      if (this.labelWidthCache.size > 500) this.labelWidthCache.clear();
      this.labelWidthCache.set(cacheKey, tw);
    }
    const pw = tw + 9;
    const ph = size + 5.5;
    drawRoundRect(ctx, x - pw / 2, y - ph / 2, pw, ph, 3.5, bgColor, borderColor, 0.85);
    drawText(ctx, text, x, y, {
      size,
      rawSize: true,
      bold,
      color,
      align: 'center',
      mono,
    });
  }

  /** 星盘下沿两侧大触控双环旋钮拨片（手机单手轻松点按，亦支持盘面直接左右划动） */
  private renderSideRotateDials(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    mapX: number,
    mapY: number,
    mapW: number,
    mapH: number,
    onSave: () => void
  ): void {
    const ast = league.getV6Astrolabe();
    const isBeginnerMode = !ast.fogCleared && league.getCurrentTierInfo().tier >= 6;
    if (isBeginnerMode) return;

    const drawPaddle = (
      px: number,
      py: number,
      pw: number,
      ph: number,
      sub: string,
      glyph: string,
      accent: string,
      onClick: () => void
    ) => {
      const hovered = !IS_MOBILE && hits.isHovered(px, py, pw, ph);
      ctx.save();
      drawRoundRect(
        ctx,
        px,
        py,
        pw,
        ph,
        6,
        hovered ? THEME.BG_PITCH_ALT : 'rgba(9, 18, 15, 0.92)',
        hovered ? THEME.LIME : 'rgba(216, 168, 66, 0.42)',
        1.4
      );
      drawText(ctx, `${glyph} ${sub}`, px + pw / 2, py + ph / 2, {
        size: 11.5,
        bold: true,
        color: hovered ? THEME.LIME : accent,
        align: 'center',
      });
      ctx.restore();
      hits.addTouchTarget(px, py, pw, ph, onClick, 42);
    };

    const pw = 74;
    const ph = 34;
    const basePy = mapY + mapH - 82;
    const leftX = mapX + 10;
    const rightLimit = this.drawerOpen ? mapX + mapW - 418 : mapX + mapW - 10;
    const rightX = rightLimit - pw;

    drawPaddle(leftX, basePy, pw, ph, '外环', '↺', THEME.LIME, () => this.triggerRotate(league, 'outer', -1, onSave));
    drawPaddle(leftX, basePy + 39, pw, ph, '内环', '↺', THEME.BRASS, () => this.triggerRotate(league, 'inner', -1, onSave));

    drawPaddle(rightX, basePy, pw, ph, '外环', '↻', THEME.LIME, () => this.triggerRotate(league, 'outer', 1, onSave));
    drawPaddle(rightX, basePy + 39, pw, ph, '内环', '↻', THEME.BRASS, () => this.triggerRotate(league, 'inner', 1, onSave));
  }

  /**
   * 双棱柱纯树状视图（可配置对比模式）：
   * - 左侧三面棱柱：3 套防线体系（上下滚动/点棱面翻面）+ 下挂 16 阵型 5 节点专属小树
   * - 中间对齐锁槽：★ 大师节点（Lv.0~6）+ 左防线原点 × 右流派原点 ＝ 融合奇点 + 3TP 王牌手牌 + 一键操作
   * - 右侧六面棱柱：6 大流派（上下滚动/点棱面翻面），严格按最新 Build 双子树拓扑从左向右舒展生长
   */
  private renderPrismCanvas(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    mapX: number,
    mapY: number,
    mapW: number,
    mapH: number,
    onSave: () => void
  ): Map<string, CanvasNodePos> {
    const ast = league.getV6Astrolabe();
    const club = league.getUserClub();
    const tier = league.getCurrentTierInfo().tier;
    const pt = league.getState().metaPointsTotal;
    const unlockedDirSet = new Set(ast.unlockedDirectives);
    const unlockedSkillSet = new Set(ast.unlockedSkills);
    const unlockedFusionSet = new Set(ast.unlockedFusions);
    const unlockedSealSet = new Set(ast.unlockedMasterySeals);
    const unlockedPassiveSet = new Set(ast.unlockedPassives);
    const equippedPoolSet = new Set(ast.checkpointPools[this.activeCheckpoint] ?? []);
    const posMap = new Map<string, CanvasNodePos>();

    const viewW = this.drawerOpen ? mapW - 414 : mapW;
    const aligned = getAlignedFusions(ast.outerRingStep, ast.innerRingStep);
    const topAl = aligned[0];
    const topStyle = topAl.style;
    const topSystem = topAl.system;
    const topFusion = topAl.fusion;
    const topStyleInfo = STYLE_LABELS[topStyle];
    const topSysInfo = SYSTEM_LABELS[topSystem];
    const isBeginnerMode = !ast.fogCleared && tier >= 6;

    const sysFormations = SYSTEM_FORMATIONS[topSystem];
    if (!this.selectedFormation || !sysFormations.includes(this.selectedFormation)) {
      this.selectedFormation = sysFormations.includes(club.formation) ? club.formation : sysFormations[0];
    }
    const activeFormation = this.selectedFormation;
    const fmKey = activeFormation.replace(/-/g, '');

    ctx.save();
    ctx.beginPath();
    ctx.rect(mapX + 3, mapY + 3, mapW - 6, mapH - 6);
    ctx.clip();

    // ==================== 0. 复古精密机芯控制台底景 ====================
    const bgGrad = ctx.createRadialGradient(mapX + viewW * 0.50, mapY + mapH * 0.48, 40, mapX + viewW * 0.50, mapY + mapH * 0.50, viewW * 0.72);
    bgGrad.addColorStop(0, '#10221C');
    bgGrad.addColorStop(0.55, '#081310');
    bgGrad.addColorStop(1, '#040907');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(mapX + 3, mapY + 3, mapW - 6, mapH - 6);

    const consoleImg = AssetLoader.get('bg_astrolabe_movement');
    if (consoleImg && typeof ctx.drawImage === 'function') {
      const imgW = consoleImg.naturalWidth || consoleImg.width || 1376;
      const imgH = consoleImg.naturalHeight || consoleImg.height || 768;
      const scale = Math.max(mapW / imgW, mapH / imgH);
      const dw = imgW * scale;
      const dh = imgH * scale;
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.drawImage(consoleImg, mapX + (mapW - dw) / 2, mapY + (mapH - dh) / 2, dw, dh);
      ctx.restore();
    }

    // 四周深暗角 + 底部机械底槽线
    const vig = ctx.createRadialGradient(mapX + viewW * 0.5, mapY + mapH * 0.5, viewW * 0.28, mapX + viewW * 0.5, mapY + mapH * 0.5, viewW * 0.74);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(2,5,4,0.68)');
    ctx.fillStyle = vig;
    ctx.fillRect(mapX + 3, mapY + 3, mapW - 6, mapH - 6);

    hits.add(mapX + 4, mapY + 4, viewW - 8, mapH - 8, () => {
      if (this.drawerOpen) this.drawerOpen = false;
    });

    // 三栏比例划分（中间铸铜耦合锁槽略加宽至 16.5% 以承载实体印刷速览卡）
    const leftW = Math.round(viewW * 0.270);
    const bridgeW = Math.round(viewW * 0.165);
    const rightW = viewW - leftW - bridgeW - 28;
    const leftX = mapX + 10;
    const bridgeX = leftX + leftW + 4;
    const rightX = bridgeX + bridgeW + 4;

    this.lastLeftPrismRect = { x: leftX, y: mapY, w: leftW, h: mapH };
    this.lastRightPrismRect = { x: rightX, y: mapY, w: rightW, h: mapH };

    const bevelH = 34;
    const faceY = mapY + bevelH + 6;
    const faceH = mapH - (bevelH + 6) * 2;
    const htPat = getHalftonePattern(ctx, true);

    // 辅助：复用高精度分层黄铜螺丝铆钉
    const drawBrassScrew = (sx: number, sy: number, sr = 3.6) => {
      drawBrassRivet(ctx, sx, sy, sr, 'brass', 0.38);
    };

    // 辅助：绘制 3D 黄铜机械滚筒斜棱（带圆柱曲率光影 + 左右黄铜滚花棘轮端盖）
    const drawBrassPrismBevel = (
      x: number,
      y: number,
      w: number,
      h: number,
      isTop: boolean,
      label: string,
      sub: string,
      accentColor: string,
      onClick?: () => void
    ) => {
      const inset = 18;
      const hov = !IS_MOBILE && !!onClick && hits.isHovered(x, y, w, h);
      ctx.save();

      // 滚筒左右两端黄铜棘轮端盖（机械滚轮视觉锚点）
      const capW = 14;
      for (const side of [0, 1]) {
        const cxCap = side === 0 ? x + 2 : x + w - capW - 2;
        const capGrad = ctx.createLinearGradient(cxCap, y, cxCap, y + h);
        if (isTop) {
          capGrad.addColorStop(0, '#3C2B10');
          capGrad.addColorStop(0.55, '#B5842A');
          capGrad.addColorStop(1, '#F3D27A');
        } else {
          capGrad.addColorStop(0, '#D4A13B');
          capGrad.addColorStop(0.55, '#7A5618');
          capGrad.addColorStop(1, '#261A08');
        }
        drawRoundRect(ctx, cxCap, y + 3, capW, h - 6, 3, capGrad as unknown as string, '#070C0A', 1.2);
        // 滚花防滑刻度齿
        ctx.strokeStyle = 'rgba(10, 12, 8, 0.55)';
        ctx.lineWidth = 1;
        for (let ty = y + 7; ty < y + h - 6; ty += 4) {
          ctx.beginPath();
          ctx.moveTo(cxCap + 2, ty);
          ctx.lineTo(cxCap + capW - 2, ty);
          ctx.stroke();
        }
      }

      // 3D 透视斜棱主体
      ctx.beginPath();
      if (isTop) {
        ctx.moveTo(x + inset, y);
        ctx.lineTo(x + w - inset, y);
        ctx.lineTo(x + w - 12, y + h);
        ctx.lineTo(x + 12, y + h);
      } else {
        ctx.moveTo(x + 12, y);
        ctx.lineTo(x + w - 12, y);
        ctx.lineTo(x + w - inset, y + h);
        ctx.lineTo(x + inset, y + h);
      }
      ctx.closePath();

      const grad = ctx.createLinearGradient(x, y, x, y + h);
      if (isTop) {
        grad.addColorStop(0, hov ? '#18332C' : '#081210');
        grad.addColorStop(0.65, hov ? '#1E4036' : '#11241E');
        grad.addColorStop(1, '#1B362D');
      } else {
        grad.addColorStop(0, '#162D25');
        grad.addColorStop(0.45, hov ? '#1A362C' : '#0D1C17');
        grad.addColorStop(1, '#050B09');
      }
      ctx.fillStyle = grad;
      ctx.fill();

      // 黄铜折角高光边
      ctx.strokeStyle = hov ? THEME.GOLD_HOT : 'rgba(216, 168, 66, 0.55)';
      ctx.lineWidth = hov ? 1.8 : 1.2;
      ctx.stroke();

      // 折棱反光线
      ctx.strokeStyle = isTop ? 'rgba(255, 244, 198, 0.34)' : 'rgba(0, 0, 0, 0.65)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      const seamY = isTop ? y + h - 1 : y + 1;
      ctx.moveTo(x + 14, seamY);
      ctx.lineTo(x + w - 14, seamY);
      ctx.stroke();

      drawText(ctx, label, x + w * 0.5, y + h * 0.45, {
        size: 11.5,
        bold: true,
        color: hov ? '#FFFFFF' : accentColor,
        align: 'center',
      });
      drawText(ctx, sub, x + w * 0.5, y + h * 0.80, {
        size: 8.5,
        rawSize: true,
        color: 'rgba(196, 214, 204, 0.62)',
        align: 'center',
      });
      ctx.restore();
      if (onClick) hits.add(x, y, w, h, onClick);
    };

    // 辅助：绘制双层拉丝黄铜实体主面板外框 + 四角黄铜螺丝
    const drawBrassChassis = (
      x: number,
      y: number,
      w: number,
      h: number,
      theme: 'chalkboard' | 'enamel' | 'bridge',
      accentColor: string
    ) => {
      ctx.save();
      // 硬朗实体落影
      drawRoundRect(ctx, x + 4, y + 5, w, h, 9, 'rgba(0, 0, 0, 0.62)');

      // 外层拉丝黄铜倒角壳体
      const brassGrad = ctx.createLinearGradient(x, y, x + w, y + h);
      brassGrad.addColorStop(0, '#E8C568');
      brassGrad.addColorStop(0.28, '#B88930');
      brassGrad.addColorStop(0.72, '#785519');
      brassGrad.addColorStop(1, '#4C350D');
      drawRoundRect(ctx, x, y, w, h, 9, brassGrad as unknown as string, '#070C0A', 1.8);

      // 内嵌压黑缝
      const pad = 4;
      drawRoundRect(ctx, x + pad, y + pad, w - pad * 2, h - pad * 2, 6, '#050B09');

      // 内板面材质
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x + pad + 1.5, y + pad + 1.5, w - (pad + 1.5) * 2, h - (pad + 1.5) * 2, 5);
      ctx.clip();

      if (theme === 'chalkboard') {
        const slateImg = AssetLoader.get('bg_scout_slate_board');
        if (slateImg && typeof ctx.drawImage === 'function') {
          const sw = slateImg.naturalWidth || slateImg.width || 1376;
          const sh = slateImg.naturalHeight || slateImg.height || 768;
          ctx.drawImage(slateImg, sw * 0.04, sh * 0.05, sw * 0.92, sh * 0.83, x, y, w, h);
          ctx.fillStyle = 'rgba(8, 22, 16, 0.56)';
          ctx.fillRect(x, y, w, h);
        } else {
          const g = ctx.createRadialGradient(x + w * 0.45, y + h * 0.42, 24, x + w * 0.5, y + h * 0.5, h * 0.85);
          g.addColorStop(0, '#173428');
          g.addColorStop(0.62, '#0F241C');
          g.addColorStop(1, '#091712');
          ctx.fillStyle = g;
          ctx.fillRect(x, y, w, h);
        }
      } else if (theme === 'enamel') {
        ctx.fillStyle = '#07121F';
        ctx.fillRect(x, y, w, h);
        const constImg = AssetLoader.get('bg_skill_constellation');
        if (constImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.globalAlpha = 0.42;
          ctx.drawImage(constImg, x, y, w, h);
          ctx.restore();
        }
        const enamelImg = AssetLoader.get('tex_astrolabe_enamel');
        if (enamelImg && typeof ctx.drawImage === 'function') {
          const ew = enamelImg.naturalWidth || enamelImg.width || 1024;
          const eh = enamelImg.naturalHeight || enamelImg.height || 1024;
          const scale = Math.max(w / ew, h / eh);
          ctx.save();
          ctx.globalAlpha = 0.52;
          ctx.drawImage(enamelImg, x + (w - ew * scale) / 2, y + (h - eh * scale) / 2, ew * scale, eh * scale);
          ctx.restore();
        }
        const atkBand = ctx.createLinearGradient(x, y + 40, x + w, y + h * 0.48);
        atkBand.addColorStop(0, 'rgba(244, 63, 94, 0.09)');
        atkBand.addColorStop(1, 'rgba(244, 63, 94, 0.015)');
        ctx.fillStyle = atkBand;
        ctx.fillRect(x + 6, y + 36, w - 12, h * 0.44);
        const defBand = ctx.createLinearGradient(x, y + h * 0.52, x + w, y + h - 10);
        defBand.addColorStop(0, 'rgba(56, 189, 248, 0.08)');
        defBand.addColorStop(1, 'rgba(34, 197, 94, 0.015)');
        ctx.fillStyle = defBand;
        ctx.fillRect(x + 6, y + h * 0.51, w - 12, h * 0.45);
        ctx.strokeStyle = 'rgba(245, 213, 118, 0.18)';
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(x + 56, y + h * 0.50);
        ctx.lineTo(x + w - 14, y + h * 0.50);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = '#14120D';
        ctx.fillRect(x, y, w, h);
        const movImg = AssetLoader.get('bg_astrolabe_movement');
        if (movImg && typeof ctx.drawImage === 'function') {
          const mw = movImg.naturalWidth || movImg.width || 1376;
          const mh = movImg.naturalHeight || movImg.height || 768;
          ctx.save();
          ctx.globalAlpha = 0.48;
          ctx.drawImage(movImg, mw * 0.36, mh * 0.08, mw * 0.28, mh * 0.84, x, y, w, h);
          ctx.restore();
        }
        const spot = ctx.createRadialGradient(x + w * 0.5, y + h * 0.40, 10, x + w * 0.5, y + h * 0.40, w * 0.95);
        spot.addColorStop(0, 'rgba(245, 213, 118, 0.16)');
        spot.addColorStop(1, 'rgba(10, 14, 12, 0.52)');
        ctx.fillStyle = spot;
        ctx.fillRect(x, y, w, h);
      }

      if (htPat) {
        ctx.globalAlpha = 0.14;
        ctx.fillStyle = htPat;
        ctx.fillRect(x, y, w, h);
        ctx.globalAlpha = 1;
      }

      // 顶部流派/防线色氛围高光条
      const topGlow = ctx.createLinearGradient(x, y + 5, x + w, y + 5);
      topGlow.addColorStop(0, 'rgba(0,0,0,0)');
      topGlow.addColorStop(0.5, accentColor);
      topGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.48;
      ctx.fillStyle = topGlow;
      ctx.fillRect(x + 12, y + 5.5, w - 24, 2);
      ctx.globalAlpha = 1;
      ctx.restore();

      // 四角一字槽黄铜铆钉
      drawBrassScrew(x + 9, y + 9, 3.2);
      drawBrassScrew(x + w - 9, y + 9, 3.2);
      drawBrassScrew(x + 9, y + h - 9, 3.2);
      drawBrassScrew(x + w - 9, y + h - 9, 3.2);
      ctx.restore();
    };

    // ==================== 1. 左侧三面棱柱：防线体系 + 16 阵型树 ====================
    const sysIdx = Math.max(0, INNER_RING_SYSTEMS.indexOf(topSystem));
    const prevSys = INNER_RING_SYSTEMS[(sysIdx + 2) % 3];
    const nextSys = INNER_RING_SYSTEMS[(sysIdx + 1) % 3];
    drawBrassPrismBevel(leftX, mapY + 3, leftW, bevelH, true, `▲ ${SYSTEM_LABELS[prevSys].name}`, '滚轮或点击向上翻面', SYSTEM_LABELS[prevSys].color, () =>
      this.triggerRotate(league, 'inner', 1, onSave)
    );
    drawBrassPrismBevel(leftX, mapY + mapH - bevelH - 3, leftW, bevelH, false, `▼ ${SYSTEM_LABELS[nextSys].name}`, '滚轮或点击向下翻面', SYSTEM_LABELS[nextSys].color, () =>
      this.triggerRotate(league, 'inner', -1, onSave)
    );

    drawBrassChassis(leftX, faceY, leftW, faceH, 'chalkboard', topSysInfo.color);

    // 左侧黄铜铭牌抬头栏
    drawRoundRect(ctx, leftX + 16, faceY + 9, leftW - 32, 24, 5, 'rgba(7, 17, 13, 0.88)', 'rgba(216, 168, 66, 0.46)', 1.1);
    drawSkillGlyph(ctx, SYSTEM_GLYPH[topSystem], leftX + 30, faceY + 21, 15, topSysInfo.color, '#F5D576');
    drawText(ctx, `防线棱柱 · ${topSysInfo.name}`, leftX + 43, faceY + 21, { size: 11.5, bold: true, color: THEME.GOLD_LIGHT });
    // 3 面棱柱指示豆
    INNER_RING_SYSTEMS.forEach((sys, idx) => {
      const dxDot = leftX + leftW - 46 + idx * 10;
      const act = sys === topSystem;
      ctx.fillStyle = act ? topSysInfo.color : 'rgba(148, 163, 184, 0.30)';
      ctx.beginPath();
      ctx.arc(dxDot, faceY + 21, act ? 3.5 : 2.3, 0, Math.PI * 2);
      ctx.fill();
    });

    // 防线 4 节点横向链 (y = faceY + 62)：原点靠右贴近中心锁槽，避免桥接连线横穿阵型区
    const sysOriginId = SYSTEM_ORIGIN_PASSIVE[topSystem];
    const sysPassives = V6_SYSTEM_PASSIVES.filter(p => p.system === topSystem);
    const sysY = faceY + 62;
    sysPassives.forEach((sp, idx) => {
      const sx = leftX + leftW - 36 - idx * ((leftW - 72) / 3);
      const isOrigin = sp.id === sysOriginId;
      posMap.set(`passive:${sp.id}`, {
        x: sx,
        y: sysY,
        r: isOrigin ? 15 : 11,
        unlocked: unlockedPassiveSet.has(sp.id),
        reachable: !unlockedPassiveSet.has(sp.id) && this.canUnlockNodeReady(ast, 'passive', sp.id).ok,
        color: topSysInfo.color,
      });
    });

    // 黄铜蚀刻分割线 + 阵型专精区
    const fmTopY = faceY + 104;
    const sepGrad = ctx.createLinearGradient(leftX + 14, fmTopY, leftX + leftW - 14, fmTopY);
    sepGrad.addColorStop(0, 'rgba(216,168,66,0.05)');
    sepGrad.addColorStop(0.5, 'rgba(216,168,66,0.52)');
    sepGrad.addColorStop(1, 'rgba(216,168,66,0.05)');
    ctx.strokeStyle = sepGrad;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(leftX + 14, fmTopY);
    ctx.lineTo(leftX + leftW - 14, fmTopY);
    ctx.stroke();

    drawText(ctx, `阵型专精磁贴（${activeFormation}）`, leftX + 16, fmTopY + 14, { size: 11, bold: true, color: THEME.GOLD_LIGHT });
    drawText(ctx, `${sysFormations.length} 套阵型`, leftX + leftW - 22, fmTopY + 14, { size: 9.5, color: THEME.TX2, align: 'right' });

    const cols = 4;
    const chipGap = 5;
    const chipW = Math.floor((leftW - 44 - chipGap * (cols - 1)) / cols);
    sysFormations.forEach((fm, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cxChip = leftX + 16 + col * (chipW + chipGap);
      const cyChip = fmTopY + 26 + row * 24;
      const isAct = fm === activeFormation;
      const isClubFm = fm === club.formation;
      const fKey = fm.replace(/-/g, '');
      const fmUnlCount =
        (unlockedPassiveSet.has(`pf_${fKey}_a`) ? 1 : 0) +
        (unlockedPassiveSet.has(`pf_${fKey}_d`) ? 1 : 0) +
        (unlockedDirSet.has(`fm_${fKey}_atk`) ? 1 : 0) +
        (unlockedDirSet.has(`fm_${fKey}_def`) ? 1 : 0) +
        (unlockedSkillSet.has(`sk_f_${fKey}`) ? 1 : 0);
      drawButton(
        ctx,
        hits,
        cxChip,
        cyChip,
        chipW,
        20,
        isClubFm ? `${fm}★` : fm,
        () => {
          SoundEngine.playClick();
          this.selectedFormation = fm;
        },
        { active: isAct, variant: isAct ? 'gold' : 'ghost', fontSize: 9.5 }
      );
      if (fmUnlCount > 0) {
        ctx.fillStyle = THEME.LIME;
        ctx.beginPath();
        ctx.arc(cxChip + chipW - 4, cyChip + 4, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 阵型 5 节点小树底框 + 坐标
    const fmRows = Math.ceil(sysFormations.length / cols);
    const fmTreeTop = fmTopY + 34 + fmRows * 24;
    const fmTreeH = faceY + faceH - fmTreeTop - 16;
    drawRoundRect(ctx, leftX + 14, fmTreeTop - 4, leftW - 36, fmTreeH + 6, 6, 'rgba(6, 15, 12, 0.52)', 'rgba(216, 168, 66, 0.22)', 1);

    const fmAtkY = fmTreeTop + fmTreeH * 0.26;
    const fmDefY = fmTreeTop + fmTreeH * 0.74;
    const fmMidY = fmTreeTop + fmTreeH * 0.50;
    const fmCol1X = leftX + leftW * 0.23;
    const fmCol2X = leftX + leftW * 0.53;
    const fmCol3X = leftX + leftW * 0.80;

    const fmPassA = `pf_${fmKey}_a`;
    const fmPassD = `pf_${fmKey}_d`;
    const fmDirA = `fm_${fmKey}_atk`;
    const fmDirD = `fm_${fmKey}_def`;
    const fmSkill = `sk_f_${fmKey}`;

    if (V6_PASSIVE_MAP[fmPassA]) {
      posMap.set(`passive:${fmPassA}`, {
        x: fmCol1X,
        y: fmAtkY,
        r: 11,
        unlocked: unlockedPassiveSet.has(fmPassA),
        reachable: !unlockedPassiveSet.has(fmPassA) && this.canUnlockNodeReady(ast, 'passive', fmPassA).ok,
        color: '#FB7185',
      });
    }
    if (V6_PASSIVE_MAP[fmPassD]) {
      posMap.set(`passive:${fmPassD}`, {
        x: fmCol1X,
        y: fmDefY,
        r: 11,
        unlocked: unlockedPassiveSet.has(fmPassD),
        reachable: !unlockedPassiveSet.has(fmPassD) && this.canUnlockNodeReady(ast, 'passive', fmPassD).ok,
        color: '#4ADE80',
      });
    }
    if (V6_DIRECTIVE_MAP[fmDirA]) {
      posMap.set(`directive:${fmDirA}`, {
        x: fmCol2X,
        y: fmAtkY,
        r: 13,
        unlocked: unlockedDirSet.has(fmDirA),
        reachable: !unlockedDirSet.has(fmDirA) && this.canUnlockNodeReady(ast, 'directive', fmDirA).ok,
        color: ZONE_COLOR[V6_DIRECTIVE_MAP[fmDirA].zone],
      });
    }
    if (V6_DIRECTIVE_MAP[fmDirD]) {
      posMap.set(`directive:${fmDirD}`, {
        x: fmCol2X,
        y: fmDefY,
        r: 13,
        unlocked: unlockedDirSet.has(fmDirD),
        reachable: !unlockedDirSet.has(fmDirD) && this.canUnlockNodeReady(ast, 'directive', fmDirD).ok,
        color: ZONE_COLOR[V6_DIRECTIVE_MAP[fmDirD].zone],
      });
    }
    if (V6_ACTIVE_SKILL_MAP[fmSkill]) {
      posMap.set(`skill:${fmSkill}`, {
        x: fmCol3X,
        y: fmMidY,
        r: 14.5,
        unlocked: unlockedSkillSet.has(fmSkill),
        reachable: !unlockedSkillSet.has(fmSkill) && this.canUnlockNodeReady(ast, 'skill', fmSkill).ok,
        color: '#38BDF8',
      });
    }

    // ==================== 2. 右侧六面棱柱：6 大流派纯横向 Build 双子树 ====================
    const prevStyleAl = aligned[5];
    const nextStyleAl = aligned[1];
    if (!isBeginnerMode) {
      if (isStyleVisibleInFog(ast, prevStyleAl.style, tier, club.style)) {
        drawBrassPrismBevel(rightX, mapY + 3, rightW, bevelH, true, `▲ ${STYLE_LABELS[prevStyleAl.style].name}`, '滚轮或点击切换上一流派', STYLE_LABELS[prevStyleAl.style].color, () =>
          this.triggerRotate(league, 'outer', 1, onSave)
        );
      }
      if (isStyleVisibleInFog(ast, nextStyleAl.style, tier, club.style)) {
        drawBrassPrismBevel(rightX, mapY + mapH - bevelH - 3, rightW, bevelH, false, `▼ ${STYLE_LABELS[nextStyleAl.style].name}`, '滚轮或点击切换下一流派', STYLE_LABELS[nextStyleAl.style].color, () =>
          this.triggerRotate(league, 'outer', -1, onSave)
        );
      }
    } else {
      drawBrassPrismBevel(rightX, mapY + 3, rightW, bevelH, true, '🔒 迷雾锁定 · 点击右上【展开全盘】解锁六大流派', '新手保护模式', THEME.TX3);
      drawBrassPrismBevel(rightX, mapY + mapH - bevelH - 3, rightW, bevelH, false, `当前主修：${topStyleInfo.name}`, '点击上方【展开全盘】自由翻面', topStyleInfo.color);
    }

    drawBrassChassis(rightX, faceY, rightW, faceH, 'enamel', topStyleInfo.color);

    // 右侧黄铜铭牌抬头栏 + 6 面指示豆
    drawRoundRect(ctx, rightX + 16, faceY + 9, rightW - 32, 24, 5, 'rgba(6, 15, 24, 0.88)', 'rgba(216, 168, 66, 0.48)', 1.1);
    drawSkillGlyph(ctx, STYLE_GLYPH[topStyle], rightX + 30, faceY + 21, 15, topStyleInfo.color, '#F5D576');
    drawText(ctx, `流派棱柱 · ${topStyleInfo.name}`, rightX + 43, faceY + 21, { size: 11.5, bold: true, color: topStyleInfo.color });
    drawBadge(ctx, rightX + 168, faceY + 13, 72, 16, '上 · 进攻线', 'rgba(127, 29, 29, 0.55)', '#FDA4AF');
    drawBadge(ctx, rightX + 246, faceY + 13, 72, 16, '下 · 防守线', 'rgba(12, 74, 110, 0.55)', '#7DD3FC');

    OUTER_RING_STYLES.forEach((st, idx) => {
      const dxDot = rightX + rightW - 88 + idx * 11;
      const act = st === topStyle;
      ctx.fillStyle = act ? STYLE_LABELS[st].color : 'rgba(148, 163, 184, 0.28)';
      ctx.beginPath();
      ctx.arc(dxDot, faceY + 21, act ? 3.8 : 2.3, 0, Math.PI * 2);
      ctx.fill();
      if (act) {
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    });

    const styleOriginId = STYLE_ORIGIN_PASSIVE[topStyle];
    const styleOriginX = rightX + 38;
    const styleOriginY = faceY + faceH * 0.52;
    posMap.set(`passive:${styleOriginId}`, {
      x: styleOriginX,
      y: styleOriginY,
      r: 17,
      unlocked: unlockedPassiveSet.has(styleOriginId),
      reachable: !unlockedPassiveSet.has(styleOriginId) && this.canUnlockNodeReady(ast, 'passive', styleOriginId).ok,
      color: topStyleInfo.color,
    });

    const topSeal = V6_MASTERY_SEALS.find(s => s.style === topStyle) ?? V6_MASTERY_SEALS[0];
    posMap.set(`seal:${topSeal.id}`, {
      x: rightX + rightW - 38,
      y: faceY + 56,
      r: 14.5,
      unlocked: unlockedSealSet.has(topSeal.id),
      reachable: !unlockedSealSet.has(topSeal.id) && canUnlockMasterySeal(ast, topSeal.style).ok,
      color: topStyleInfo.color,
    });

    // 7 阶纯横向 Build 主干（被动1 -> 前场1TP -> 被动2 -> 中场1TP -> 被动3 -> 后场1TP -> ★稀有4）
    const stylePassives = V6_STYLE_PASSIVES.filter(p => p.style === topStyle);
    const styleDirs = V6_DIRECTIVES.filter(d => d.source === 'style' && d.style === topStyle);
    const styleSkills = V6_ACTIVE_SKILLS.filter(s => s.source === 'style' && s.style === topStyle);

    const treeStartX = rightX + 82;
    const treeSpanW = Math.max(240, rightW - 118);
    const trunkFrac = [0.0, 0.16, 0.33, 0.50, 0.67, 0.84, 0.98];

    for (const tendency of ['ATK', 'DEF'] as const) {
      const isAtk = tendency === 'ATK';
      const brChar = isAtk ? 'a' : 'd';
      const trunkY = isAtk ? faceY + faceH * 0.36 : faceY + faceH * 0.68;
      const leafY = isAtk ? faceY + faceH * 0.18 : faceY + faceH * 0.87;

      for (const step of [1, 2, 3, 4]) {
        const p = stylePassives.find(x => x.id.endsWith(`_${brChar}${step}`));
        if (!p || p.id === styleOriginId) continue;
        const fx = treeStartX + treeSpanW * trunkFrac[(step - 1) * 2];
        posMap.set(`passive:${p.id}`, {
          x: fx,
          y: trunkY,
          r: p.tier === 'rare' ? 13.5 : 10.5,
          unlocked: unlockedPassiveSet.has(p.id),
          reachable: !unlockedPassiveSet.has(p.id) && this.canUnlockNodeReady(ast, 'passive', p.id).ok,
          color: p.tier === 'rare' ? '#FDE047' : topStyleInfo.color,
        });
      }

      (['ATT', 'MID', 'DEF'] as const).forEach((zone, zIdx) => {
        const steady = styleDirs.find(d => d.tendency === tendency && d.zone === zone && d.route === 'steady');
        const gamble = styleDirs.find(d => d.tendency === tendency && d.zone === zone && d.route === 'gamble');
        const sk = styleSkills.find(s => s.tendency === tendency && s.zone === zone);
        const hx = treeStartX + treeSpanW * trunkFrac[1 + zIdx * 2];

        if (steady) {
          posMap.set(`directive:${steady.id}`, {
            x: hx,
            y: trunkY,
            r: 13.5,
            unlocked: unlockedDirSet.has(steady.id),
            reachable: !unlockedDirSet.has(steady.id) && this.canUnlockNodeReady(ast, 'directive', steady.id).ok,
            color: ZONE_COLOR[steady.zone],
          });
        }
        if (gamble) {
          posMap.set(`directive:${gamble.id}`, {
            x: hx - 32,
            y: leafY,
            r: 11,
            unlocked: unlockedDirSet.has(gamble.id),
            reachable: !unlockedDirSet.has(gamble.id) && this.canUnlockNodeReady(ast, 'directive', gamble.id).ok,
            color: ZONE_COLOR[gamble.zone],
          });
        }
        if (sk) {
          posMap.set(`skill:${sk.id}`, {
            x: hx + 32,
            y: leafY,
            r: 14,
            unlocked: unlockedSkillSet.has(sk.id),
            reachable: !unlockedSkillSet.has(sk.id) && this.canUnlockNodeReady(ast, 'skill', sk.id).ok,
            color: '#38BDF8',
          });
        }
      });
    }

    // ==================== 3. 中间铸铜耦合锁槽：大师 + 融合奇点 + 3TP 王牌 + 实体速览卡 ====================
    const bridgeCx = bridgeX + bridgeW / 2;
    drawBrassChassis(bridgeX, faceY, bridgeW, faceH, 'bridge', THEME.GOLD_LIGHT);

    // 左右黄铜咬合卡舌（将左右两个滚筒与中间奇点机械咬合）
    for (const cyClamp of [faceY + faceH * 0.42]) {
      for (const sx of [bridgeX - 7, bridgeX + bridgeW - 5]) {
        const cg = ctx.createLinearGradient(sx, cyClamp - 12, sx, cyClamp + 12);
        cg.addColorStop(0, '#F3D27A');
        cg.addColorStop(0.5, '#A67824');
        cg.addColorStop(1, '#4C350D');
        drawRoundRect(ctx, sx, cyClamp - 12, 12, 24, 3, cg as unknown as string, '#070C0A', 1.2);
        drawBrassScrew(sx + 6, cyClamp, 2.2);
      }
    }

    // 顶部大师徽章 + 6 颗环绕宗师宝石槽
    const coreY = faceY + 48;
    posMap.set('core', {
      x: bridgeCx,
      y: coreY,
      r: 18,
      unlocked: ast.coreUnlocked,
      reachable: !ast.coreUnlocked && canUnlockCore(ast).ok,
      color: '#FDE047',
    });
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI * 0.85 + (i * Math.PI * 0.70) / 5;
      const gx = bridgeCx + Math.cos(a) * 28;
      const gy = coreY + Math.sin(a) * 28;
      const lit = i < ast.unlockedMasterySeals.length;
      ctx.fillStyle = lit ? '#FDE047' : '#16201C';
      ctx.beginPath();
      ctx.arc(gx, gy, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = lit ? '#FEF9C3' : 'rgba(216, 168, 66, 0.40)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 中部融合奇点 + 伴生 3TP 王牌
    const topFusionUnl = unlockedFusionSet.has(topFusion.id);
    const topFusionReach = !topFusionUnl && this.canUnlockNodeReady(ast, 'fusion', topFusion.id).ok;
    const fusionY = faceY + faceH * 0.35;
    posMap.set(`fusion:${topFusion.id}`, {
      x: bridgeCx,
      y: fusionY,
      r: 20,
      unlocked: topFusionUnl,
      reachable: topFusionReach,
      color: THEME.GOLD_LIGHT,
    });

    const royalDirId = topFusion.royalDirectiveId;
    if (V6_DIRECTIVE_MAP[royalDirId]) {
      posMap.set(`directive:${royalDirId}`, {
        x: bridgeCx,
        y: fusionY + 58,
        r: 13,
        unlocked: unlockedDirSet.has(royalDirId),
        reachable: topFusionReach,
        color: '#C084FC',
      });
    }

    // 悬停与选中焦点
    let desktopHoverKey: string | null = null;
    if (!IS_MOBILE) {
      let bestDist = Infinity;
      for (const [key, pos] of posMap.entries()) {
        const d = Math.hypot(hits.hoverX - pos.x, hits.hoverY - pos.y);
        if (d <= pos.r + 6 && d < bestDist) {
          bestDist = d;
          desktopHoverKey = key;
        }
      }
    }
    const selectedKey = this.targetToKey(this.selected);
    const focusKey = desktopHoverKey ?? this.dockHoveredNodeKey ?? selectedKey;

    // ==================== 4. 收集连线（100% 遵循 getV6NodePrerequisites） ====================
    interface TreeEdge {
      from: string;
      to: string;
      color: string;
      isBridge: boolean;
      isTrunk: boolean;
    }
    const treeEdges: TreeEdge[] = [];
    const addTreeEdges = (kind: 'passive' | 'directive' | 'skill' | 'fusion', id: string, color: string, isBridge = false, isTrunk = false) => {
      if (!posMap.has(`${kind}:${id}`)) return;
      for (const pre of getV6NodePrerequisites(kind, id).prereqs) {
        const fk = `${pre.kind}:${pre.id}`;
        if (posMap.has(fk)) treeEdges.push({ from: fk, to: `${kind}:${id}`, color, isBridge, isTrunk });
      }
    };

    for (const sp of sysPassives) addTreeEdges('passive', sp.id, topSysInfo.color, false, true);
    addTreeEdges('passive', fmPassA, '#FB7185', false, true);
    addTreeEdges('passive', fmPassD, '#4ADE80', false, true);
    addTreeEdges('directive', fmDirA, '#FB7185', false, false);
    addTreeEdges('directive', fmDirD, '#4ADE80', false, false);
    addTreeEdges('skill', fmSkill, '#38BDF8', false, false);

    for (const p of stylePassives) addTreeEdges('passive', p.id, topStyleInfo.color, false, true);
    for (const d of styleDirs) addTreeEdges('directive', d.id, d.route === 'steady' ? topStyleInfo.color : ZONE_COLOR[d.zone], false, d.route === 'steady');
    for (const sk of styleSkills) addTreeEdges('skill', sk.id, '#38BDF8', false, false);

    addTreeEdges('fusion', topFusion.id, THEME.GOLD_LIGHT, true, true);
    addTreeEdges('directive', royalDirId, '#C084FC', true, false);

    const upstreamSet = new Set<string>();
    const downstreamSet = new Set<string>();
    if (focusKey) {
      for (const e of treeEdges) {
        if (e.to === focusKey) upstreamSet.add(e.from);
        if (e.from === focusKey) downstreamSet.add(e.to);
      }
    }

    // 4b. 绘制带暗影底槽 + 主干光晕 + 方向箭头 + 流光粒子的精密连线
    const drawPrismEdge = (e: TreeEdge) => {
      const a = posMap.get(e.from);
      const b = posMap.get(e.to);
      if (!a || !b) return;
      const isUp = focusKey === e.to;
      const isDown = focusKey === e.from;
      const bothUnl = a.unlocked && b.unlocked;
      const reach = a.unlocked && !b.unlocked;
      const isSysToFm = e.from === `passive:${sysOriginId}` && (e.to === `passive:${fmPassA}` || e.to === `passive:${fmPassD}`);

      const mx = (a.x + b.x) * 0.5;
      const tracePath = () => {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        if (isSysToFm) {
          const gutterX = leftX + leftW - 14;
          ctx.lineTo(gutterX, a.y);
          ctx.lineTo(gutterX, fmTreeTop - 8);
          ctx.lineTo(b.x, fmTreeTop - 8);
          ctx.lineTo(b.x, b.y);
        } else {
          ctx.bezierCurveTo(mx, a.y, mx, b.y, b.x, b.y);
        }
      };

      const sampleBezier = (t: number) => {
        const u = 1 - t;
        const x = u * u * u * a.x + 3 * u * u * t * mx + 3 * u * t * t * mx + t * t * t * b.x;
        const y = u * u * u * a.y + 3 * u * u * t * a.y + 3 * u * t * t * b.y + t * t * t * b.y;
        const tx = 3 * u * u * (mx - a.x) + 3 * t * t * (b.x - mx);
        const ty = 6 * u * t * (b.y - a.y);
        return { x, y, ang: Math.atan2(ty, tx) };
      };

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // 底层暗槽
      tracePath();
      ctx.strokeStyle = 'rgba(3, 8, 10, 0.85)';
      ctx.lineWidth = e.isTrunk ? 6.8 : 4.2;
      ctx.stroke();

      if (isUp || isDown) {
        const hiCol = isUp ? '#FBBF24' : '#34D399';
        tracePath();
        ctx.strokeStyle = isUp ? 'rgba(251, 191, 36, 0.28)' : 'rgba(52, 211, 153, 0.28)';
        ctx.lineWidth = e.isTrunk ? 9.5 : 7;
        ctx.stroke();
        tracePath();
        ctx.strokeStyle = hiCol;
        ctx.lineWidth = e.isTrunk ? 3.4 : 2.5;
        ctx.stroke();
      } else if (bothUnl) {
        if (e.isTrunk) {
          tracePath();
          ctx.strokeStyle = e.isBridge ? 'rgba(245, 213, 118, 0.26)' : 'rgba(56, 189, 248, 0.24)';
          ctx.lineWidth = 6.4;
          ctx.stroke();
        }
        tracePath();
        ctx.strokeStyle = e.isBridge ? '#F5D576' : e.color;
        ctx.lineWidth = e.isTrunk ? 3.4 : 2.1;
        ctx.stroke();
      } else if (reach) {
        tracePath();
        ctx.strokeStyle = e.isBridge ? '#F5D576' : '#5EEAD4';
        ctx.lineWidth = e.isTrunk ? 2.6 : 1.8;
        ctx.setLineDash([5, 4]);
        if (!IS_MOBILE) ctx.lineDashOffset = -this.animTime * 16;
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        tracePath();
        ctx.strokeStyle = e.isTrunk ? 'rgba(164, 198, 218, 0.44)' : 'rgba(148, 178, 196, 0.30)';
        ctx.lineWidth = e.isTrunk ? 2.6 : 1.4;
        ctx.stroke();
      }

      // 中点方向箭头 + 沿轨光点粒子
      if (!isSysToFm && Math.hypot(b.x - a.x, b.y - a.y) > 22) {
        const mid = sampleBezier(0.54);
        const arrowCol = isUp || isDown ? '#FFFFFF' : bothUnl ? '#FEF3C7' : reach ? '#5EEAD4' : 'rgba(186, 212, 226, 0.52)';
        const sz = e.isTrunk ? 4.6 : 3.5;
        ctx.save();
        ctx.translate(mid.x, mid.y);
        ctx.rotate(mid.ang);
        ctx.fillStyle = arrowCol;
        ctx.beginPath();
        ctx.moveTo(sz, 0);
        ctx.lineTo(-sz * 0.85, -sz * 0.68);
        ctx.lineTo(-sz * 0.42, 0);
        ctx.lineTo(-sz * 0.85, sz * 0.68);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        if (!IS_MOBILE && (bothUnl || isUp || isDown)) {
          const p = sampleBezier((this.animTime * 0.52 + ((a.x + a.y) % 97) * 0.01) % 1);
          ctx.fillStyle = '#FFFBEB';
          ctx.beginPath();
          ctx.arc(p.x, p.y, e.isTrunk ? 2.6 : 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    };

    // 先画普通边，再画高亮聚焦边
    for (const e of treeEdges) {
      if (focusKey !== e.to && focusKey !== e.from) drawPrismEdge(e);
    }
    for (const e of treeEdges) {
      if (focusKey === e.to || focusKey === e.from) drawPrismEdge(e);
    }

    // ==================== 5. 全量高精节点绘制（真实插画资产 + 金属立体底座 + 卫星弧） ====================
    const drawFocusRing = (x: number, y: number, r: number, key: string) => {
      const isUp = upstreamSet.has(key);
      const isDown = downstreamSet.has(key);
      if (!isUp && !isDown) return;
      ctx.save();
      ctx.strokeStyle = isUp ? '#FBBF24' : '#34D399';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(x, y, r + 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };

    const STYLE_ICON_ASSET: Record<TacticalStyle, ArtAssetId> = {
      tiki_taka: 'icon_style_tiki',
      gegenpress: 'icon_style_press',
      wing_play: 'icon_style_wing',
      counter: 'icon_style_counter',
      park_bus: 'icon_style_bus',
      balanced: 'icon_style_balanced',
    };
    const SYS_ICON_ASSET: Record<DefenseSystem, ArtAssetId> = {
      '4-back': 'icon_sys_4back',
      '3-back': 'icon_sys_3back',
      '5-back': 'icon_sys_5back',
    };
    const drawCircularArtOverlay = (cxNode: number, cyNode: number, rNode: number, assetId: ArtAssetId | null, unlocked: boolean, reachable: boolean) => {
      if (!assetId) return;
      const img = AssetLoader.get(assetId);
      if (!img || typeof ctx.drawImage !== 'function') return;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cxNode, cyNode, Math.max(2, rNode - 1.8), 0, Math.PI * 2);
      ctx.clip();
      if (!unlocked && !reachable) ctx.globalAlpha = 0.34;
      else if (!unlocked) ctx.globalAlpha = 0.72;
      const sz = rNode * 1.92;
      ctx.drawImage(img, cxNode - sz / 2, cyNode - sz / 2, sz, sz);
      ctx.restore();
    };

    // 5a. 被动节点（复用星盘同款立体径向金属圆座 + 真实手绘图标叠层）
    const renderPrismPassive = (p: V6PassiveDef, label: string, isOrigin = false) => {
      const key = `passive:${p.id}`;
      const pos = posMap.get(key);
      if (!pos) return;
      const isSel = focusKey === key;
      const isRare = p.tier === 'rare';
      drawAstrolabeCircleNode(
        ctx,
        pos.x,
        pos.y,
        pos.r,
        getPassiveStatGlyph(p),
        isRare ? '#FDE047' : pos.color,
        pos.unlocked,
        pos.reachable,
        isSel,
        this.animTime,
        isOrigin || isRare
      );
      const artId: ArtAssetId | null =
        p.tier === 'origin'
          ? p.style
            ? STYLE_ICON_ASSET[p.style]
            : p.system
            ? SYS_ICON_ASSET[p.system]
            : null
          : isRare
          ? 'icon_node_keystone'
          : null;
      drawCircularArtOverlay(pos.x, pos.y, pos.r, artId, pos.unlocked, pos.reachable);
      drawFocusRing(pos.x, pos.y, pos.r, key);
      this.drawNodeLabel(
        ctx,
        label,
        pos.x,
        pos.y + pos.r + 9,
        isSel ? '#FFFFFF' : pos.unlocked ? (isRare ? '#FDE047' : THEME.TX1) : pos.reachable ? '#5EEAD4' : THEME.TX3,
        isSel || isOrigin || isRare,
        false,
        isOrigin || isRare ? 9.5 : 8.8,
        isOrigin || isRare ? 'rgba(216, 168, 66, 0.45)' : 'rgba(148, 163, 184, 0.20)'
      );
      hits.addTouchTarget(pos.x - pos.r, pos.y - pos.r, pos.r * 2, pos.r * 2, () => this.selectOrOpenNode({ kind: 'passive', id: p.id }), 32);
    };

    // 5b. 手牌节点（加载真实卡面插画 + 3 段卫星改造进度弧 + 立体 TP 金牌 + 出战绿环）
    const renderPrismDirective = (dir: V6DirectiveDef, label: string) => {
      const key = `directive:${dir.id}`;
      const pos = posMap.get(key);
      if (!pos) return;
      const isSel = focusKey === key;
      const isEq = equippedPoolSet.has(dir.id);
      const sats = ast.directiveSatellites[dir.id] ?? [];
      const nr = pos.r;

      ctx.save();
      // 投影
      ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
      ctx.beginPath();
      ctx.arc(pos.x + 2, pos.y + 2.5, nr + 0.5, 0, Math.PI * 2);
      ctx.fill();

      if (isEq) {
        ctx.strokeStyle = 'rgba(200, 242, 48, 0.78)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, nr + 3.8, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = pos.unlocked ? (isEq ? '#14442E' : '#14252C') : pos.reachable ? '#11221E' : '#0A1216';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, nr, 0, Math.PI * 2);
      ctx.fill();

      const dirImg = AssetLoader.get(
        getDirectiveAssetId({
          source: dir.source,
          style: dir.style,
          system: dir.defenseSystem,
          tendency: dir.tendency,
          zone: dir.zone,
        })
      );
      if (dirImg && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, nr - 1.5, 0, Math.PI * 2);
        ctx.clip();
        if (!pos.unlocked && !pos.reachable) ctx.globalAlpha = 0.30;
        else if (!pos.unlocked) ctx.globalAlpha = 0.68;
        ctx.drawImage(dirImg, pos.x - nr, pos.y - nr, nr * 2, nr * 2);
        ctx.restore();
      } else {
        drawIcon(ctx, dir.tendency === 'ATK' ? 'sword' : 'shield', pos.x, pos.y, nr * 1.05, pos.unlocked ? ZONE_COLOR[dir.zone] : '#475569');
      }

      ctx.lineWidth = isSel ? 2.8 : isEq ? 2.3 : pos.unlocked ? 2.0 : 1.4;
      ctx.strokeStyle = isSel ? '#FFFFFF' : isEq ? THEME.LIME : pos.unlocked ? ZONE_COLOR[dir.zone] : pos.reachable ? '#F5D576' : '#3E5248';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, nr, 0, Math.PI * 2);
      ctx.stroke();

      // 3 段卫星改造进度弧
      if (pos.unlocked || sats.length > 0) {
        (['A', 'B', 'C'] as V6SatelliteKey[]).forEach((sk, si) => {
          const a0 = ((-138 + si * 34) * Math.PI) / 180;
          const a1 = a0 + (24 * Math.PI) / 180;
          const lit = sats.includes(sk);
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, nr + 2.3, a0, a1);
          ctx.strokeStyle = lit ? (sk === 'C' ? '#FDE047' : sk === 'B' ? '#38BDF8' : '#4ADE80') : 'rgba(148, 163, 184, 0.24)';
          ctx.lineWidth = lit ? 2.3 : 1.2;
          ctx.stroke();
        });
      }

      // 立体 TP 圆形金牌角标
      const bx = pos.x + nr * 0.74;
      const by = pos.y - nr * 0.74;
      ctx.fillStyle = '#091318';
      ctx.beginPath();
      ctx.arc(bx, by, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = dir.tpCost >= 3 ? '#E879F9' : dir.tpCost === 2 ? '#F59E0B' : THEME.GOLD_LIGHT;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      drawText(ctx, `${dir.tpCost}`, bx, by + 0.5, {
        size: 8.5,
        rawSize: true,
        bold: true,
        color: dir.tpCost >= 3 ? '#F0ABFC' : THEME.GOLD_LIGHT,
        align: 'center',
        mono: true,
      });

      if (isEq) {
        drawRoundRect(ctx, pos.x - nr - 11, pos.y - nr - 6, 24, 12, 3, '#14532D', THEME.LIME, 1.1);
        drawText(ctx, '出战', pos.x - nr + 1, pos.y - nr, { size: 7.8, rawSize: true, bold: true, color: THEME.LIME, align: 'center' });
      }
      ctx.restore();

      drawFocusRing(pos.x, pos.y, nr, key);
      this.drawNodeLabel(
        ctx,
        label,
        pos.x,
        pos.y + nr + 9,
        isSel ? '#FFFFFF' : isEq ? THEME.LIME : pos.unlocked ? THEME.TX1 : pos.reachable ? '#FDE68A' : THEME.TX3,
        isSel || isEq,
        false,
        8.8,
        isEq ? 'rgba(200, 242, 48, 0.50)' : 'rgba(148, 163, 184, 0.18)',
        isEq ? 'rgba(10, 30, 20, 0.90)' : 'rgba(6, 13, 18, 0.82)'
      );
      hits.addTouchTarget(pos.x - nr, pos.y - nr, nr * 2, nr * 2, () => this.selectOrOpenNode({ kind: 'directive', id: dir.id }), 34);
    };

    // 5c. F 键主动技节点（加载真实技能贴纸插画 + 双层蓝金菱形底座 + F1~F4 绿标）
    const renderPrismSkill = (sk: (typeof V6_ACTIVE_SKILLS)[number], label: string, fallbackGlyph: SkillGlyphKind) => {
      const key = `skill:${sk.id}`;
      const pos = posMap.get(key);
      if (!pos) return;
      const eqIdx = ast.equippedSkills.indexOf(sk.id);
      const isEq = eqIdx >= 0;
      const isSel = focusKey === key;
      const dr = pos.r;

      ctx.save();
      // 投影
      ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
      ctx.beginPath();
      ctx.moveTo(pos.x + 2, pos.y - dr + 2.5);
      ctx.lineTo(pos.x + dr + 2, pos.y + 2.5);
      ctx.lineTo(pos.x + 2, pos.y + dr + 2.5);
      ctx.lineTo(pos.x - dr + 2, pos.y + 2.5);
      ctx.closePath();
      ctx.fill();

      if (isEq) {
        ctx.strokeStyle = 'rgba(200, 242, 48, 0.72)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y - dr - 4);
        ctx.lineTo(pos.x + dr + 4, pos.y);
        ctx.lineTo(pos.x, pos.y + dr + 4);
        ctx.lineTo(pos.x - dr - 4, pos.y);
        ctx.closePath();
        ctx.stroke();
      }

      const pDg = ctx.createLinearGradient(pos.x - dr, pos.y - dr, pos.x + dr, pos.y + dr);
      if (isEq || pos.unlocked) {
        pDg.addColorStop(0, '#F7DF94');
        pDg.addColorStop(0.45, '#B8862D');
        pDg.addColorStop(1, '#4A320A');
      } else if (pos.reachable) {
        pDg.addColorStop(0, '#CBD5E1');
        pDg.addColorStop(1, '#334155');
      } else {
        pDg.addColorStop(0, '#33413D');
        pDg.addColorStop(1, '#101715');
      }
      ctx.fillStyle = pDg;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y - dr);
      ctx.lineTo(pos.x + dr, pos.y);
      ctx.lineTo(pos.x, pos.y + dr);
      ctx.lineTo(pos.x - dr, pos.y);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = isSel ? 2.8 : isEq ? 2.4 : 1.5;
      ctx.strokeStyle = isSel ? '#FFFFFF' : isEq ? THEME.LIME : '#070D0B';
      ctx.stroke();

      const inR = dr * 0.78;
      ctx.fillStyle = isEq ? '#0E495C' : pos.unlocked ? '#102730' : pos.reachable ? '#0E1C22' : '#080F12';
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y - inR);
      ctx.lineTo(pos.x + inR, pos.y);
      ctx.lineTo(pos.x, pos.y + inR);
      ctx.lineTo(pos.x - inR, pos.y);
      ctx.closePath();
      ctx.fill();

      const skImg = AssetLoader.get(getSkillAssetId(sk.id, sk.style, sk.tendency));
      if (skImg && typeof ctx.drawImage === 'function') {
        ctx.save();
        if (!pos.unlocked && !pos.reachable) ctx.globalAlpha = 0.34;
        const sz = dr * 1.38;
        ctx.drawImage(skImg, pos.x - sz / 2, pos.y - sz / 2, sz, sz);
        ctx.restore();
      } else {
        drawSkillGlyph(ctx, fallbackGlyph, pos.x, pos.y, dr * 1.15, pos.unlocked ? '#7DD3FC' : '#64748B', '#F5D576', {
          dim: !pos.unlocked && !pos.reachable,
        });
      }

      if (isEq) {
        drawRoundRect(ctx, pos.x - 11, pos.y - dr - 10, 22, 12, 3, '#14532D', THEME.LIME, 1.1);
        drawText(ctx, `F${eqIdx + 1}`, pos.x, pos.y - dr - 4, { size: 8.5, rawSize: true, bold: true, color: THEME.LIME, align: 'center', mono: true });
      }
      ctx.restore();

      drawFocusRing(pos.x, pos.y, dr, key);
      this.drawNodeLabel(
        ctx,
        label,
        pos.x,
        pos.y + dr + 9,
        isSel ? '#FFFFFF' : isEq ? THEME.LIME : pos.unlocked ? '#7DD3FC' : THEME.TX3,
        isSel || isEq,
        false,
        8.8,
        isEq ? 'rgba(200, 242, 48, 0.50)' : 'rgba(56, 189, 248, 0.22)'
      );
      hits.addTouchTarget(pos.x - dr, pos.y - dr, dr * 2, dr * 2, () => this.selectOrOpenNode({ kind: 'skill', id: sk.id }), 36);
    };

    // 渲染左侧防线与阵型节点
    for (const sp of sysPassives) renderPrismPassive(sp, sp.id === sysOriginId ? topSysInfo.name.slice(0, 4) : sp.name.slice(0, 4), sp.id === sysOriginId);
    for (const pid of [fmPassA, fmPassD]) {
      const p = V6_PASSIVE_MAP[pid];
      if (p) renderPrismPassive(p, p.name.slice(0, 4));
    }
    for (const did of [fmDirA, fmDirD]) {
      const d = V6_DIRECTIVE_MAP[did];
      if (d) renderPrismDirective(d, d.name.slice(0, 4));
    }
    if (V6_ACTIVE_SKILL_MAP[fmSkill]) {
      renderPrismSkill(V6_ACTIVE_SKILL_MAP[fmSkill], V6_ACTIVE_SKILL_MAP[fmSkill].name.slice(0, 4), 'keystone');
    }

    // 渲染右侧流派双子树节点
    for (const p of stylePassives) renderPrismPassive(p, p.id === styleOriginId ? `${topStyleInfo.short}原点` : p.name.slice(0, 4), p.id === styleOriginId);
    for (const d of styleDirs) renderPrismDirective(d, d.name.slice(0, 4));
    for (const sk of styleSkills) renderPrismSkill(sk, sk.name.slice(0, 4), STYLE_GLYPH[topStyle]);

    // 右上宗师印（带 4 段充能进度弧）
    const sealPos = posMap.get(`seal:${topSeal.id}`);
    if (sealPos) {
      const sealKey = `seal:${topSeal.id}`;
      const isSel = focusKey === sealKey;
      drawAstrolabeCircleNode(
        ctx,
        sealPos.x,
        sealPos.y,
        sealPos.r,
        STYLE_GLYPH[topSeal.style],
        topStyleInfo.color,
        sealPos.unlocked,
        sealPos.reachable,
        isSel,
        this.animTime,
        true
      );
      drawCircularArtOverlay(sealPos.x, sealPos.y, sealPos.r, STYLE_ICON_ASSET[topSeal.style], sealPos.unlocked, sealPos.reachable);
      this.drawNodeLabel(ctx, `${topStyleInfo.short}宗师印`, sealPos.x, sealPos.y + sealPos.r + 10, sealPos.unlocked ? THEME.GOLD_LIGHT : THEME.TX2, true, false, 9);
      hits.addTouchTarget(sealPos.x - 18, sealPos.y - 18, 36, 36, () => this.selectOrOpenNode({ kind: 'seal', id: topSeal.id }), 36);
    }

    // 渲染中间锁槽核心节点：大师 + 鎏金六角融合奇点 + 3TP 王牌
    const corePos = posMap.get('core');
    if (corePos) {
      drawAstrolabeCircleNode(ctx, corePos.x, corePos.y, corePos.r, 'master', '#FDE047', corePos.unlocked, corePos.reachable, focusKey === 'core', this.animTime, true);
      drawCircularArtOverlay(corePos.x, corePos.y, corePos.r, 'icon_skill_master', corePos.unlocked, true);
      this.drawNodeLabel(ctx, `大师 Lv.${ast.unlockedMasterySeals.length}/6`, corePos.x, corePos.y + corePos.r + 11, THEME.GOLD_LIGHT, true, false, 9.5, 'rgba(216,168,66,0.55)');
      hits.addTouchTarget(corePos.x - 20, corePos.y - 20, 40, 40, () => this.selectOrOpenNode({ kind: 'core' }), 40);
    }

    const fusPos = posMap.get(`fusion:${topFusion.id}`);
    if (fusPos) {
      drawAstrolabeHexFusionNode(ctx, fusPos.x, fusPos.y, fusPos.r, fusPos.unlocked, fusPos.reachable, focusKey === `fusion:${topFusion.id}`, this.animTime);
      drawCircularArtOverlay(fusPos.x, fusPos.y, fusPos.r * 0.86, 'icon_node_fusion', fusPos.unlocked, fusPos.reachable);
      this.drawNodeLabel(
        ctx,
        `奇点·${topFusion.name.slice(0, 5)}`,
        fusPos.x,
        fusPos.y + fusPos.r + 10,
        focusKey === `fusion:${topFusion.id}` ? '#FFFFFF' : fusPos.unlocked ? THEME.GOLD_LIGHT : fusPos.reachable ? THEME.LIME : '#CBD5E1',
        true,
        false,
        9.5,
        'rgba(216, 168, 66, 0.55)'
      );
      hits.addTouchTarget(fusPos.x - 22, fusPos.y - 22, 44, 44, () => this.selectOrOpenNode({ kind: 'fusion', id: topFusion.id }), 44);
    }

    if (V6_DIRECTIVE_MAP[royalDirId]) {
      renderPrismDirective(V6_DIRECTIVE_MAP[royalDirId], `👑${V6_DIRECTIVE_MAP[royalDirId].name.slice(0, 4)}`);
    }

    // ==================== 6. 中间锁槽下半部：PITCH PRINT 暖象牙实体档案速览卡 ====================
    if (!this.drawerOpen) {
      const cardX = bridgeX + 10;
      const cardY = fusionY + 96;
      const cardW = bridgeW - 20;
      const cardH = faceY + faceH - cardY - 12;
      if (cardH >= 88) {
        drawPrintCard(ctx, cardX, cardY, cardW, cardH, {
          paper: true,
          radius: 6,
          shadowOffset: 3,
          strokeColor: '#141916',
          lineWidth: 1.6,
        });
        const dossierImg = AssetLoader.get('scout_dossier_paper');
        if (dossierImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(cardX + 1.5, cardY + 1.5, cardW - 3, cardH - 3, 5);
          ctx.clip();
          ctx.globalAlpha = 0.88;
          ctx.drawImage(dossierImg, cardX, cardY, cardW, cardH);
          ctx.restore();
        }
        hits.add(cardX, cardY, cardW, cardH, () => {});

        const key = focusKey ?? `fusion:${topFusion.id}`;
        let title = `奇点 · ${topFusion.name}`;
        let summary = `${topFusion.branchA.label}：${topFusion.branchA.desc}`;
        let btnText = '改造 / 详情 ▶';
        let btnVariant: 'primary' | 'gold' | 'green' | 'ghost' = 'primary';
        let btnDisabled = false;
        let btnAction = () => { this.drawerOpen = true; };

        if (key.startsWith('passive:')) {
          const p = V6_PASSIVE_MAP[key.slice(8)];
          if (p) {
            const unl = ast.unlockedPassives.includes(p.id);
            const pre = this.canUnlockNodeReady(ast, 'passive', p.id);
            title = p.name;
            summary = p.desc;
            if (!unl) {
              const canBuy = pre.ok && pt >= p.unlockCost;
              btnText = pre.ok ? `⚡ 点亮 ${p.unlockCost}pt` : '🔒 需前置';
              btnVariant = canBuy ? 'gold' : 'ghost';
              btnDisabled = !canBuy;
              btnAction = () => {
                const r = league.unlockV6Passive(p.id);
                if (r.ok) { SoundEngine.playGoalCheer(); this.notice = `已点亮【${p.name}】`; onSave(); }
                else { SoundEngine.playWarning(); this.notice = r.reason || '无法解锁'; }
              };
            } else {
              btnText = '✓ 生效 · 详情 ▶';
              btnVariant = 'green';
            }
          }
        } else if (key.startsWith('directive:')) {
          const d = V6_DIRECTIVE_MAP[key.slice(10)];
          if (d) {
            const unl = ast.unlockedDirectives.includes(d.id);
            const pre = this.canUnlockNodeReady(ast, 'directive', d.id);
            const isEq = equippedPoolSet.has(d.id);
            title = `${d.name} (${d.tpCost}TP)`;
            summary = d.benefitSummary;
            if (!unl) {
              const canBuy = pre.ok && pt >= d.unlockCost;
              btnText = pre.ok ? `⚡ 点亮 ${d.unlockCost}pt` : '🔒 需前置';
              btnVariant = canBuy ? 'gold' : 'ghost';
              btnDisabled = !canBuy;
              btnAction = () => {
                if (d.source === 'fusion') ast.locked = true;
                const r = league.unlockV6Directive(d.id);
                if (r.ok) { SoundEngine.playGoalCheer(); this.notice = `已点亮【${d.name}】`; onSave(); }
                else { SoundEngine.playWarning(); this.notice = r.reason || '无法解锁'; }
              };
            } else {
              btnText = isEq ? '✓ 已出战 · 改造▶' : '+ 编入出战';
              btnVariant = isEq ? 'green' : 'primary';
              btnAction = isEq
                ? () => { this.drawerOpen = true; }
                : () => {
                    const r = league.toggleV6CheckpointCard(this.activeCheckpoint, d.id);
                    if (r.ok) { SoundEngine.playClick(); this.notice = `已将【${d.name}】编入出战卡组`; onSave(); }
                    else { SoundEngine.playWarning(); this.notice = r.reason || '槽位已满'; }
                  };
            }
          }
        } else if (key.startsWith('skill:')) {
          const sk = V6_ACTIVE_SKILL_MAP[key.slice(6)];
          if (sk) {
            const unl = ast.unlockedSkills.includes(sk.id);
            const pre = this.canUnlockNodeReady(ast, 'skill', sk.id);
            const isEq = ast.equippedSkills.includes(sk.id);
            title = sk.name;
            summary = `${sk.instantLabel} · ${sk.powerLabel}`;
            if (!unl) {
              const canBuy = sk.source !== 'mastery' && sk.source !== 'core' && pre.ok && pt >= sk.unlockCost;
              btnText = pre.ok ? `⚡ 点亮 ${sk.unlockCost}pt` : '🔒 需前置';
              btnVariant = canBuy ? 'gold' : 'ghost';
              btnDisabled = !canBuy;
              btnAction = () => {
                const r = league.unlockV6Skill(sk.id);
                if (r.ok) { SoundEngine.playGoalCheer(); this.notice = `已点亮【${sk.name}】`; onSave(); }
                else { SoundEngine.playWarning(); this.notice = r.reason || '无法解锁'; }
              };
            } else {
              btnText = isEq ? '✓ 已装配 · 改分支' : '+ 装配 F 键';
              btnVariant = isEq ? 'green' : 'primary';
              btnAction = isEq
                ? () => { this.drawerOpen = true; }
                : () => {
                    const r = league.toggleV6EquippedSkill(sk.id);
                    if (r.ok) { SoundEngine.playClick(); this.notice = `已装配【${sk.name}】`; onSave(); }
                    else { SoundEngine.playWarning(); this.notice = r.reason || 'F键槽已满'; }
                  };
            }
          }
        } else if (key.startsWith('fusion:')) {
          const f = V6_FUSION_MAP[key.slice(7)];
          if (f) {
            const unl = ast.unlockedFusions.includes(f.id);
            const pre = this.canUnlockNodeReady(ast, 'fusion', f.id);
            const br = (ast.fusionBranchChoice[f.id] ?? 'A') === 'B' ? f.branchB : f.branchA;
            title = `奇点 · ${f.name}`;
            summary = `${br.label}：${br.desc}`;
            if (!unl) {
              const canBuy = pre.ok && pt >= f.unlockCost;
              btnText = pre.ok ? `⚡ 激活 ${f.unlockCost}pt` : '🔒 需双原点';
              btnVariant = canBuy ? 'gold' : 'ghost';
              btnDisabled = !canBuy;
              btnAction = () => {
                ast.locked = true;
                const r = league.unlockV6Fusion(f.id);
                if (r.ok) { SoundEngine.playGoalCheer(); this.notice = `已激活奇点【${f.name}】`; onSave(); }
                else { SoundEngine.playWarning(); this.notice = r.reason || '无法激活'; }
              };
            } else {
              btnText = '切换分支 / 王牌 ▶';
              btnVariant = 'primary';
            }
          }
        }

        // 顶条红/金印刷装饰线
        ctx.fillStyle = '#B88930';
        ctx.fillRect(cardX + 2, cardY + 2, cardW - 4, 3);
        drawText(ctx, fitText(ctx, title, cardW - 14, 11, true), cardX + 7, cardY + 17, {
          size: 11,
          bold: true,
          color: THEME.PAPER_INK,
        });
        drawWrappedText(ctx, summary, cardX + 7, cardY + 30, cardW - 14, 13.5, {
          size: 9.8,
          color: '#2F3A33',
          maxLines: Math.max(2, Math.floor((cardH - 64) / 13.5)),
        });
        drawButton(ctx, hits, cardX + 6, cardY + cardH - 31, cardW - 12, 25, btnText, btnAction, {
          variant: btnVariant,
          disabled: btnDisabled,
          fontSize: 10,
        });
      }
    }

    ctx.restore();
    return posMap;
  }

  private renderAstrolabeCanvas(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    mapX: number,
    mapY: number,
    mapW: number,
    mapH: number,
    onSave: () => void
  ): Map<string, CanvasNodePos> {
    const ast = league.getV6Astrolabe();
    const club = league.getUserClub();
    const tier = league.getCurrentTierInfo().tier;
    const unlockedDirSet = new Set(ast.unlockedDirectives);
    const unlockedSkillSet = new Set(ast.unlockedSkills);
    const unlockedFusionSet = new Set(ast.unlockedFusions);
    const unlockedSealSet = new Set(ast.unlockedMasterySeals);
    const unlockedPassiveSet = new Set(ast.unlockedPassives);
    const equippedPoolSet = new Set(ast.checkpointPools[this.activeCheckpoint] ?? []);
    const viewW = this.drawerOpen ? mapW - 414 : mapW;
    const cx = mapX + viewW / 2;

    const recH = 30;
    const recY = mapY + 6;
    const baseR = this.drawerOpen ? 388 : 430;
    const cy = mapY + mapH - 24;
    this.lastDialGeom = { cx, cy, baseR };

    const polarPos = (rRatio: number, deg: number) => {
      const rad = (deg * Math.PI) / 180;
      return {
        x: cx + Math.cos(rad) * (baseR * rRatio),
        y: cy + Math.sin(rad) * (baseR * rRatio),
      };
    };

    const aligned = getAlignedFusions(ast.outerRingStep, ast.innerRingStep);
    const topAl = aligned[0];
    const topStyle = topAl.style;
    const topSystem = topAl.system;
    const topFusion = topAl.fusion;
    const topStyleInfo = STYLE_LABELS[topStyle];
    const topSysInfo = SYSTEM_LABELS[topSystem];
    const isBeginnerMode = !ast.fogCleared && tier >= 6;

    ctx.save();
    ctx.beginPath();
    ctx.rect(mapX + 3, mapY + 3, mapW - 6, mapH - 6);
    ctx.clip();

    // 点击星盘空白处背景热区（最底层注册：若抽屉打开则关闭抽屉；否则切换聚焦）
    hits.add(mapX + 4, mapY + 4, viewW - 8, mapH - 8, () => {
      if (this.dragRotated) return;
      if (this.drawerOpen) {
        this.drawerOpen = false;
      }
    });

    // 1. 降噪宽幅折扇黄铜底座
    const outerDialAngle = (ast.outerRingStep * Math.PI) / 3 + this.outerRotOffset;
    const innerDialAngle = (ast.innerRingStep * 2 * Math.PI) / 3 + this.innerRotOffset;
    drawAstrolabeBackdropAndRings(
      ctx,
      cx,
      cy,
      baseR,
      { x: mapX + 3, y: mapY + 3, w: mapW - 6, h: mapH - 6 },
      this.animTime,
      this.rotFlashTimer,
      this.rotFlashRing,
      {
        outerAngle: outerDialAngle,
        innerAngle: innerDialAngle,
        transparentBackdrop: true,
        wideFanMode: true,
        innerRingRatio: 0.43,
        accentColor: topStyleInfo.color,
      }
    );

    const canHit = (px: number, py: number) =>
      !this.inDrawer(px, py) && px >= mapX + 6 && px <= mapX + mapW - 6 && py >= mapY + 6 && py <= mapY + mapH - 6;

    // ==================== 2. 12 点钟顶部【实时组合配方预览条】 ====================
    const recW = Math.min(476, viewW - 76);
    const recX = cx - recW / 2;
    const topFusionUnl = unlockedFusionSet.has(topFusion.id);
    const topFusionReach = !topFusionUnl && this.canUnlockNodeReady(ast, 'fusion', topFusion.id).ok;
    drawRoundRect(
      ctx,
      recX,
      recY,
      recW,
      recH,
      6,
      'rgba(8, 19, 24, 0.92)',
      topFusionUnl ? THEME.GOLD_LIGHT : topFusionReach ? THEME.LIME : 'rgba(216, 168, 66, 0.50)',
      1.4
    );
    drawText(
      ctx,
      fitText(
        ctx,
        `12点钟：【${topStyleInfo.name}】×【${topSysInfo.name}】➔ 奇点《${topFusion.name}》(${topFusionUnl ? '✓已激活' : topFusionReach ? '⚡可激活' : `${topFusion.branchA.label}/${topFusion.branchB.label}`})`,
        recW - 18,
        11,
        true
      ),
      cx,
      recY + recH / 2,
      { size: 11, bold: true, color: topFusionUnl ? THEME.GOLD_LIGHT : topFusionReach ? THEME.LIME : '#FDE68A', align: 'center' }
    );
    hits.add(recX, recY, recW, recH, () => this.selectOrOpenNode({ kind: 'fusion', id: topFusion.id }));

    // ==================== 3. 外圈黄铜表圈【相邻流派触控铭牌】 ====================
    if (!isBeginnerMode) {
      const leftAl = aligned[5];
      const rightAl = aligned[1];
      const drawBezelPlaque = (
        deg: number,
        label: string,
        col: string,
        active: boolean,
        onClick: () => void
      ) => {
        const pt = polarPos(1.015, deg);
        if (!canHit(pt.x, pt.y)) return;
        const pw = active ? 124 : 96;
        const ph = 21;
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(((deg + 90) * Math.PI) / 180);
        drawRoundRect(
          ctx,
          -pw / 2,
          -ph / 2,
          pw,
          ph,
          10,
          active ? '#082F49' : 'rgba(9, 17, 15, 0.94)',
          active ? topStyleInfo.color : 'rgba(216, 168, 66, 0.68)',
          active ? 1.8 : 1.2
        );
        drawText(ctx, label, 0, 0.5, {
          size: 10.5,
          rawSize: true,
          bold: true,
          color: active ? '#F0F9FF' : col,
          align: 'center',
        });
        ctx.restore();
        hits.addTouchTarget(pt.x - pw / 2, pt.y - ph / 2, pw, ph, onClick, 40);
      };

      if (isStyleVisibleInFog(ast, leftAl.style, tier, club.style)) {
        drawBezelPlaque(-128, `↺ ${STYLE_LABELS[leftAl.style].short}`, STYLE_LABELS[leftAl.style].color, false, () =>
          this.triggerRotate(league, 'outer', 1, onSave)
        );
      }
      drawBezelPlaque(-90, `◆ ${topStyleInfo.name} ◆`, topStyleInfo.color, true, () =>
        this.selectOrOpenNode({ kind: 'passive', id: STYLE_ORIGIN_PASSIVE[topStyle] })
      );
      if (isStyleVisibleInFog(ast, rightAl.style, tier, club.style)) {
        drawBezelPlaque(-52, `${STYLE_LABELS[rightAl.style].short} ↻`, STYLE_LABELS[rightAl.style].color, false, () =>
          this.triggerRotate(league, 'outer', -1, onSave)
        );
      }
    }

    // ==================== Pass 1：零交叉「拱形主干 + 放射叶枝」树状拓扑 ====================
    const posMap = new Map<string, CanvasNodePos>();

    const styleOriginId = STYLE_ORIGIN_PASSIVE[topStyle];
    const sysOriginId = SYSTEM_ORIGIN_PASSIVE[topSystem];
    const styleOriginPt = polarPos(0.555, -90);
    const fusionPt = polarPos(0.425, -90);
    const royalDirId = topFusion.royalDirectiveId;
    const royalPt = polarPos(0.445, -77);
    const sysOriginPt = polarPos(0.275, -90);
    const topSeal = V6_MASTERY_SEALS.find(s => s.style === topStyle) ?? V6_MASTERY_SEALS[0];
    const sealPt = polarPos(0.14, -90);

    posMap.set('core', {
      x: cx,
      y: cy,
      r: 20,
      unlocked: ast.coreUnlocked,
      reachable: !ast.coreUnlocked && canUnlockCore(ast).ok,
      color: '#FDE047',
    });
    posMap.set(`seal:${topSeal.id}`, {
      x: sealPt.x,
      y: sealPt.y,
      r: 14,
      unlocked: unlockedSealSet.has(topSeal.id),
      reachable: !unlockedSealSet.has(topSeal.id) && canUnlockMasterySeal(ast, topSeal.style).ok,
      color: topStyleInfo.color,
    });
    posMap.set(`passive:${sysOriginId}`, {
      x: sysOriginPt.x,
      y: sysOriginPt.y,
      r: 14.5,
      unlocked: unlockedPassiveSet.has(sysOriginId),
      reachable: !unlockedPassiveSet.has(sysOriginId) && this.canUnlockNodeReady(ast, 'passive', sysOriginId).ok,
      color: topSysInfo.color,
    });
    posMap.set(`fusion:${topFusion.id}`, {
      x: fusionPt.x,
      y: fusionPt.y,
      r: 18,
      unlocked: topFusionUnl,
      reachable: topFusionReach,
      color: THEME.GOLD_LIGHT,
    });
    if (V6_DIRECTIVE_MAP[royalDirId]) {
      posMap.set(`directive:${royalDirId}`, {
        x: royalPt.x,
        y: royalPt.y,
        r: 10.5,
        unlocked: unlockedDirSet.has(royalDirId),
        reachable: topFusionReach,
        color: '#C084FC',
      });
    }
    posMap.set(`passive:${styleOriginId}`, {
      x: styleOriginPt.x,
      y: styleOriginPt.y,
      r: 16.5,
      unlocked: unlockedPassiveSet.has(styleOriginId),
      reachable: !unlockedPassiveSet.has(styleOriginId) && this.canUnlockNodeReady(ast, 'passive', styleOriginId).ok,
      color: topStyleInfo.color,
    });

    // 内环其余 3 个防线被动（清晰单向小树）
    const sysPassives = V6_SYSTEM_PASSIVES.filter(p => p.system === topSystem && p.id !== sysOriginId);
    const sysSlots = [
      { r: 0.30, deg: -124 },
      { r: 0.30, deg: -56 },
      { r: 0.355, deg: -108 },
    ];
    sysPassives.forEach((sp, idx) => {
      const slot = sysSlots[idx] ?? { r: 0.355, deg: -72 };
      const pt = polarPos(slot.r, slot.deg);
      posMap.set(`passive:${sp.id}`, {
        x: pt.x,
        y: pt.y,
        r: 9,
        unlocked: unlockedPassiveSet.has(sp.id),
        reachable: !unlockedPassiveSet.has(sp.id) && this.canUnlockNodeReady(ast, 'passive', sp.id).ok,
        color: topSysInfo.color,
      });
    });

    // 外环左右两条「Build 玩法流派双子树」粗主干：
    // 原点 ━━▶ [桥接被动1] ━━▶ 前场1TP枢纽 ━━▶ 被动2 ━━▶ 中场1TP枢纽 ━━▶ 被动3 ━━▶ 后场1TP枢纽 ━━▶ ★稀有终极质变(step4)
    const stylePassives = V6_STYLE_PASSIVES.filter(p => p.style === topStyle);
    const atkBranchPassives = stylePassives.filter(p => p.id !== styleOriginId && p.tendency === 'ATK');
    const defBranchPassives = stylePassives.filter(p => p.id !== styleOriginId && p.tendency === 'DEF');

    const placeWingPassives = (list: V6PassiveDef[], side: -1 | 1) => {
      for (const p of list) {
        const m = p.id.match(/_([ad])([1-4])$/);
        const step = m ? Number(m[2]) : 2;
        const slot =
          step === 1
            ? { r: 0.59, degOff: 9.5 }
            : step === 2
            ? { r: 0.655, degOff: 31.5 }
            : step === 3
            ? { r: 0.665, degOff: 54 }
            : { r: 0.645, degOff: 77 };
        const pt = polarPos(slot.r, -90 + side * slot.degOff);
        const nr = p.tier === 'rare' ? 12.5 : 9.5;
        posMap.set(`passive:${p.id}`, {
          x: pt.x,
          y: pt.y,
          r: nr,
          unlocked: unlockedPassiveSet.has(p.id),
          reachable: !unlockedPassiveSet.has(p.id) && this.canUnlockNodeReady(ast, 'passive', p.id).ok,
          color: p.tier === 'rare' ? '#FDE047' : topStyleInfo.color,
        });
      }
    };
    placeWingPassives(atkBranchPassives, -1);
    placeWingPassives(defBranchPassives, 1);

    // 1TP 稳健手牌作为 Build 主干三大场区枢纽（前/中/后），向外分叉出 V 字叶枝：[2TP爆发手牌] & [同区F键大招]
    const styleDirs = V6_DIRECTIVES.filter(d => d.source === 'style' && d.style === topStyle);
    const clusterLabelAnchors: Array<{
      steady: V6DirectiveDef;
      gamble?: V6DirectiveDef;
      lx: number;
      ly: number;
    }> = [];

    for (const tendency of ['ATK', 'DEF'] as const) {
      const side = tendency === 'DEF' ? 1 : -1;
      for (const zone of ['ATT', 'MID', 'DEF'] as const) {
        const steady = styleDirs.find(d => d.tendency === tendency && d.zone === zone && d.route === 'steady');
        const gamble = styleDirs.find(d => d.tendency === tendency && d.zone === zone && d.route === 'gamble');
        if (!steady) continue;

        const hubSpec =
          zone === 'ATT'
            ? { r1: 0.64, deg1: 19.5, r2: 0.86, deg2: 12 }
            : zone === 'MID'
            ? { r1: 0.67, deg1: 43, r2: 0.88, deg2: 37 }
            : { r1: 0.665, deg1: 64.5, r2: 0.885, deg2: 60 };

        const steadyPt = polarPos(hubSpec.r1, -90 + side * hubSpec.deg1);
        posMap.set(`directive:${steady.id}`, {
          x: steadyPt.x,
          y: steadyPt.y,
          r: 12.5,
          unlocked: unlockedDirSet.has(steady.id),
          reachable: !unlockedDirSet.has(steady.id) && this.canUnlockNodeReady(ast, 'directive', steady.id).ok,
          color: ZONE_COLOR[steady.zone],
        });
        if (gamble) {
          const gamblePt = polarPos(hubSpec.r2, -90 + side * hubSpec.deg2);
          posMap.set(`directive:${gamble.id}`, {
            x: gamblePt.x,
            y: gamblePt.y,
            r: 9.5,
            unlocked: unlockedDirSet.has(gamble.id),
            reachable: !unlockedDirSet.has(gamble.id) && this.canUnlockNodeReady(ast, 'directive', gamble.id).ok,
            color: ZONE_COLOR[gamble.zone],
          });
        }
        clusterLabelAnchors.push({
          steady,
          gamble,
          lx: steadyPt.x,
          ly: steadyPt.y + 20,
        });
      }
    }

    // F 键菱形主动技：由同区 1TP 稳健手牌枢纽直接向外长出（与 2TP 爆发卡构成对称 V 字双叶）
    const styleSkills = V6_ACTIVE_SKILLS.filter(s => s.source === 'style' && s.style === topStyle);
    for (const sk of styleSkills) {
      const side = sk.tendency === 'DEF' ? 1 : -1;
      const z = sk.zone ?? 'MID';
      const slot =
        z === 'ATT'
          ? { r: 0.86, degOff: 24.5 }
          : z === 'MID'
          ? { r: 0.88, degOff: 49 }
          : { r: 0.875, degOff: 72.5 };
      const pt = polarPos(slot.r, -90 + side * slot.degOff);
      posMap.set(`skill:${sk.id}`, {
        x: pt.x,
        y: pt.y,
        r: 13.5,
        unlocked: unlockedSkillSet.has(sk.id),
        reachable: !unlockedSkillSet.has(sk.id) && this.canUnlockNodeReady(ast, 'skill', sk.id).ok,
        color: '#38BDF8',
      });
    }

    // 桌面端可选支持鼠标悬停预览，移动端完全以 selected 聚焦态驱动（零悬停依赖！）
    let desktopHoverKey: string | null = null;
    if (!IS_MOBILE) {
      let bestDist = Infinity;
      for (const [key, pos] of posMap.entries()) {
        if (!canHit(pos.x, pos.y)) continue;
        const hitPad = pos.r <= 10 ? 4 : 6;
        const d = Math.hypot(hits.hoverX - pos.x, hits.hoverY - pos.y);
        if (d <= pos.r + hitPad && d < bestDist) {
          bestDist = d;
          desktopHoverKey = key;
        }
      }
    }

    const selectedKey = this.targetToKey(this.selected);
    const focusKey = desktopHoverKey ?? this.dockHoveredNodeKey ?? selectedKey;

    // ==================== Pass 2：粗主干 + 放射叶枝清晰树状结构 ====================
    interface StarEdge {
      from: string;
      to: string;
      ax: number;
      ay: number;
      bx: number;
      by: number;
      bothUnlocked: boolean;
      reachable: boolean;
      color: string;
      isBridge: boolean;
      isTrunk: boolean;
    }
    const edges: StarEdge[] = [];
    const pushEdge = (from: string, to: string, color: string, isBridge = false, isTrunk = false) => {
      const a = posMap.get(from);
      const b = posMap.get(to);
      if (!a || !b) return;
      edges.push({
        from,
        to,
        ax: a.x,
        ay: a.y,
        bx: b.x,
        by: b.y,
        bothUnlocked: a.unlocked && b.unlocked,
        reachable: a.unlocked && !b.unlocked,
        color,
        isBridge,
        isTrunk,
      });
    };

    for (const p of stylePassives) {
      for (const pre of getV6NodePrerequisites('passive', p.id).prereqs) {
        pushEdge(`${pre.kind}:${pre.id}`, `passive:${p.id}`, topStyleInfo.color, false, true);
      }
    }
    for (const sk of styleSkills) {
      for (const pre of getV6NodePrerequisites('skill', sk.id).prereqs) {
        pushEdge(`${pre.kind}:${pre.id}`, `skill:${sk.id}`, '#38BDF8', false, false);
      }
    }
    for (const dir of styleDirs) {
      for (const pre of getV6NodePrerequisites('directive', dir.id).prereqs) {
        // 1TP 稳健手牌位于 Build 双子树粗主干上；2TP 爆发手牌作为向外分叉的叶枝
        const onBuildTrunk = dir.route === 'steady';
        pushEdge(`${pre.kind}:${pre.id}`, `directive:${dir.id}`, onBuildTrunk ? topStyleInfo.color : ZONE_COLOR[dir.zone], false, onBuildTrunk);
      }
    }
    for (const sp of sysPassives) {
      for (const pre of getV6NodePrerequisites('passive', sp.id).prereqs) {
        pushEdge(`${pre.kind}:${pre.id}`, `passive:${sp.id}`, topSysInfo.color, false, true);
      }
    }

    pushEdge(`seal:${topSeal.id}`, 'core', THEME.GOLD_LIGHT, true, false);
    pushEdge(`passive:${sysOriginId}`, `fusion:${topFusion.id}`, THEME.GOLD_LIGHT, true, false);
    pushEdge(`passive:${styleOriginId}`, `fusion:${topFusion.id}`, THEME.GOLD_LIGHT, true, false);
    if (posMap.has(`directive:${royalDirId}`)) {
      pushEdge(`fusion:${topFusion.id}`, `directive:${royalDirId}`, '#C084FC', true, false);
    }

    const upstreamSet = new Set<string>();
    const downstreamSet = new Set<string>();
    if (focusKey) {
      for (const e of edges) {
        if (e.to === focusKey) upstreamSet.add(e.from);
        if (e.from === focusKey) downstreamSet.add(e.to);
      }
    }

    const synergyPeers = new Map<string, SynergyTag>();
    const focusTags = focusKey && posMap.has(focusKey) ? extractNodeSynergyTags(focusKey, ast) : [];
    const primarySynergyTag: SynergyTag | null = focusTags[0] ?? null;
    if (this.showSynergyLines && focusKey && focusTags.length > 0) {
        // 按「已出战 > 稀有核心/奇点 > 已解锁 > 未解锁」排序，精选最多 6 条最核心的 Build 协同连线，避免满屏蛛网噪音
        const rankedCands: Array<{ key: string; tag: SynergyTag; score: number }> = [];
        for (const [candKey, candPos] of posMap.entries()) {
          if (candKey === focusKey || upstreamSet.has(candKey) || downstreamSet.has(candKey)) continue;
          const candTags = extractNodeSynergyTags(candKey, ast);
          const shared = focusTags.find(t => candTags.includes(t));
          if (!shared) continue;
          let score = 0;
          if (candKey.startsWith('directive:') && equippedPoolSet.has(candKey.slice(10))) score += 50;
          if (candKey.startsWith('skill:') && ast.equippedSkills.includes(candKey.slice(6))) score += 55;
          if (candKey.startsWith('fusion:')) score += 60;
          if (candKey.startsWith('passive:') && V6_PASSIVE_MAP[candKey.slice(8)]?.tier === 'rare') score += 45;
          if (candPos.unlocked) score += 25;
          if (shared === primarySynergyTag) score += 15;
          rankedCands.push({ key: candKey, tag: shared, score });
        }
        rankedCands.sort((a, b) => b.score - a.score);
        for (const item of rankedCands.slice(0, 6)) {
          synergyPeers.set(item.key, item.tag);
        }
    }

    // 中轴暗金脊柱导轨
    ctx.save();
    ctx.strokeStyle = 'rgba(216, 168, 66, 0.20)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(styleOriginPt.x, styleOriginPt.y);
    ctx.stroke();
    ctx.restore();

    const hiEdges: Array<{ e: StarEdge; rel: 'upstream' | 'downstream' }> = [];
    for (const e of edges) {
      if (focusKey && e.to === focusKey) hiEdges.push({ e, rel: 'upstream' });
      else if (focusKey && e.from === focusKey) hiEdges.push({ e, rel: 'downstream' });
      else {
        drawAstrolabeSmoothStarEdge(
          ctx,
          cx,
          cy,
          e.ax,
          e.ay,
          e.bx,
          e.by,
          e.bothUnlocked,
          e.reachable,
          e.color,
          this.animTime,
          e.isBridge,
          this.lastMapRect,
          'normal',
          e.isTrunk
        );
      }
    }
    for (const { e, rel } of hiEdges) {
      drawAstrolabeSmoothStarEdge(
        ctx,
        cx,
        cy,
        e.ax,
        e.ay,
        e.bx,
        e.by,
        e.bothUnlocked,
        e.reachable,
        e.color,
        this.animTime,
        e.isBridge,
        this.lastMapRect,
        rel,
        e.isTrunk
      );
    }

    // 绘制选中/聚焦节点的金色机制协同共振虚线弧（无需鼠标悬停，点选即常驻可见！）
    if (this.showSynergyLines && focusKey) {
      const fPos = posMap.get(focusKey);
      if (fPos) {
        for (const peerKey of synergyPeers.keys()) {
          if (upstreamSet.has(peerKey) || downstreamSet.has(peerKey)) continue;
          const pPos = posMap.get(peerKey);
          if (pPos) {
            drawAstrolabeSynergyArc(ctx, cx, cy, fPos.x, fPos.y, pPos.x, pPos.y, this.animTime);
          }
        }
      }
    }

    const drawNodeFocusAndSynergy = (nx: number, ny: number, nr: number, key: string) => {
      const isUp = upstreamSet.has(key);
      const isDown = downstreamSet.has(key);
      const synTag = synergyPeers.get(key);
      if (!isUp && !isDown && !synTag) return;
      const col = isUp ? '#FBBF24' : isDown ? '#34D399' : '#FDE047';
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = isUp || isDown ? 2.4 : 1.7;
      if (!isUp && !isDown) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(nx, ny, nr + 4.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    };

    const rotSlow = this.animTime * 0.55;

    // ==================== Pass 3：三级阶梯节点绘制（全外沿战术节点清晰命名，零盲猜） ====================
    // 3a. 流派被动
    for (const p of stylePassives) {
      const pKey = `passive:${p.id}`;
      const pos = posMap.get(pKey);
      if (!pos) continue;
      const isOrigin = p.id === styleOriginId;
      const isRare = p.tier === 'rare';
      const isSel = focusKey === pKey;
      const nr = pos.r;

      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.beginPath();
      ctx.arc(pos.x + 1.6, pos.y + 2, nr, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pos.unlocked ? (isRare ? '#2B200B' : '#132D24') : pos.reachable ? '#112420' : '#0C1417';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, nr, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = isSel ? 2.8 : isOrigin ? 2.5 : isRare ? 2.1 : pos.unlocked ? 1.8 : 1.3;
      ctx.strokeStyle = isSel ? '#FFFFFF' : pos.unlocked ? (isRare ? '#FDE047' : topStyleInfo.color) : pos.reachable ? '#5EEAD4' : '#3E5248';
      ctx.stroke();

      drawSkillGlyph(
        ctx,
        getPassiveStatGlyph(p),
        pos.x,
        pos.y,
        nr * (isOrigin ? 1.52 : 1.3),
        pos.unlocked ? (isRare ? '#FDE047' : topStyleInfo.color) : pos.reachable ? '#5EEAD4' : '#64748B',
        '#F5D576',
        { dim: !pos.unlocked && !pos.reachable }
      );
      ctx.restore();
      drawNodeFocusAndSynergy(pos.x, pos.y, nr, pKey);

      if (isOrigin || isRare || isSel) {
        this.drawNodeLabel(
          ctx,
          isOrigin ? `${topStyleInfo.short}原点` : isRare ? `★${p.name.slice(0, 5)}` : p.name.slice(0, 4),
          pos.x,
          pos.y + nr + 10,
          isSel ? '#FFFFFF' : pos.unlocked ? (isRare ? '#FDE047' : topStyleInfo.color) : pos.reachable ? '#5EEAD4' : THEME.TX2,
          isOrigin || isRare || isSel,
          false,
          isOrigin ? 10.5 : 9.5
        );
      }

      if (canHit(pos.x, pos.y)) {
        hits.addTouchTarget(pos.x - nr, pos.y - nr, nr * 2, nr * 2, () =>
          this.selectOrOpenNode({ kind: 'passive', id: p.id }), 34
        );
      }
    }

    // 3b. 流派双阶手牌母子簇（1TP 主圆 + 2TP 子圆 + 6 组清晰簇名全显）
    const sortedStyleDirs = [...styleDirs].sort((a, b) => (a.route === 'gamble' ? -1 : 1) - (b.route === 'gamble' ? -1 : 1));
    for (const dir of sortedStyleDirs) {
      const dKey = `directive:${dir.id}`;
      const pos = posMap.get(dKey);
      if (!pos) continue;
      const isEq = equippedPoolSet.has(dir.id);
      const isSel = focusKey === dKey;
      const sats = ast.directiveSatellites[dir.id] ?? [];
      const nr = pos.r;
      const isSteady = dir.route === 'steady';

      ctx.save();
      if (isEq) {
        ctx.strokeStyle = 'rgba(200, 242, 48, 0.72)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, nr + 3.6, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = pos.unlocked ? (isEq ? '#14442E' : '#14252C') : pos.reachable ? '#11221E' : '#0A1216';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, nr, 0, Math.PI * 2);
      ctx.fill();

      const dirImg = AssetLoader.get(
        getDirectiveAssetId({
          source: dir.source,
          style: dir.style,
          system: dir.defenseSystem,
          tendency: dir.tendency,
          zone: dir.zone,
        })
      );
      if (dirImg && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, nr - 1.4, 0, Math.PI * 2);
        ctx.clip();
        if (!pos.unlocked && !pos.reachable) ctx.globalAlpha = 0.28;
        else if (!pos.unlocked) ctx.globalAlpha = 0.62;
        ctx.drawImage(dirImg, pos.x - nr, pos.y - nr, nr * 2, nr * 2);
        ctx.restore();
      } else {
        drawIcon(ctx, dir.tendency === 'ATK' ? 'sword' : 'shield', pos.x, pos.y, nr * 1.05, pos.unlocked ? ZONE_COLOR[dir.zone] : '#475569');
      }

      ctx.lineWidth = isSel ? 2.7 : isEq ? 2.2 : pos.unlocked ? 1.8 : 1.3;
      ctx.strokeStyle = isSel ? '#FFFFFF' : isEq ? THEME.LIME : pos.unlocked ? ZONE_COLOR[dir.zone] : pos.reachable ? '#F5D576' : '#3E5248';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, nr, 0, Math.PI * 2);
      ctx.stroke();

      if (pos.unlocked || sats.length > 0) {
        (['A', 'B', 'C'] as V6SatelliteKey[]).forEach((sk, si) => {
          const a0 = ((-138 + si * 34) * Math.PI) / 180;
          const a1 = a0 + (24 * Math.PI) / 180;
          const lit = sats.includes(sk);
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, nr + 2.2, a0, a1);
          ctx.strokeStyle = lit ? (sk === 'C' ? '#FDE047' : sk === 'B' ? '#38BDF8' : '#4ADE80') : 'rgba(148, 163, 184, 0.20)';
          ctx.lineWidth = lit ? 2.2 : 1.2;
          ctx.stroke();
        });
      }

      const badgeR = isSteady ? 6.2 : 5.4;
      const bx = pos.x + nr * 0.72;
      const by = pos.y - nr * 0.72;
      ctx.fillStyle = '#091318';
      ctx.beginPath();
      ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isSteady ? THEME.GOLD_LIGHT : '#F59E0B';
      ctx.lineWidth = 1;
      ctx.stroke();
      drawText(ctx, `${dir.tpCost}`, bx, by + 0.5, {
        size: isSteady ? 8.5 : 8,
        rawSize: true,
        bold: true,
        color: isSteady ? THEME.GOLD_LIGHT : '#FBBF24',
        align: 'center',
        mono: true,
      });
      ctx.restore();

      drawNodeFocusAndSynergy(pos.x, pos.y, nr, dKey);

      if (canHit(pos.x, pos.y)) {
        const hr = isSteady ? 14 : 12;
        hits.add(pos.x - hr, pos.y - hr, hr * 2, hr * 2, () =>
          this.selectOrOpenNode({ kind: 'directive', id: dir.id })
        );
      }
    }

    // 为全部 6 个双阶母子卡座绘制单一、清爽的底部簇标签（已出战亮绿描边，未出战柔灰轻底，移动端无需悬停一眼认全！）
    for (const cl of clusterLabelAnchors) {
      const steadyEq = equippedPoolSet.has(cl.steady.id);
      const gambleEq = !!(cl.gamble && equippedPoolSet.has(cl.gamble.id));
      const anyEq = steadyEq || gambleEq;
      const gambleSel = !!(cl.gamble && focusKey === `directive:${cl.gamble.id}`);
      const steadySel = focusKey === `directive:${cl.steady.id}`;
      const anySel = steadySel || gambleSel;
      const activeCard = gambleSel && cl.gamble ? cl.gamble : gambleEq && !steadyEq && cl.gamble ? cl.gamble : cl.steady;
      this.drawNodeLabel(
        ctx,
        activeCard.name.slice(0, 4),
        cl.lx,
        cl.ly,
        anySel ? '#FFFFFF' : anyEq ? THEME.LIME : unlockedDirSet.has(activeCard.id) ? THEME.TX1 : 'rgba(148, 163, 184, 0.78)',
        anyEq || anySel,
        false,
        9.5,
        anyEq ? 'rgba(200, 242, 48, 0.48)' : 'rgba(148, 163, 184, 0.16)',
        anyEq ? 'rgba(10, 28, 20, 0.90)' : 'rgba(6, 13, 18, 0.70)'
      );
    }

    // 3c. 流派主动技（全部 6 个菱形均带轻量微标签：已装配亮绿，未装配淡蓝灰，移动端零盲猜）
    for (const sk of styleSkills) {
      const sKey = `skill:${sk.id}`;
      const pos = posMap.get(sKey);
      if (!pos) continue;
      const eqIdx = ast.equippedSkills.indexOf(sk.id);
      const isEq = eqIdx >= 0;
      const isSel = focusKey === sKey;
      const dr = pos.r;

      ctx.save();
      if (isEq) {
        ctx.strokeStyle = 'rgba(200, 242, 48, 0.68)';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y - dr - 4);
        ctx.lineTo(pos.x + dr + 4, pos.y);
        ctx.lineTo(pos.x, pos.y + dr + 4);
        ctx.lineTo(pos.x - dr - 4, pos.y);
        ctx.closePath();
        ctx.stroke();
      }

      const dDg = ctx.createLinearGradient(pos.x - dr, pos.y - dr, pos.x + dr, pos.y + dr);
      if (isEq || pos.unlocked) {
        dDg.addColorStop(0, '#F7DF94');
        dDg.addColorStop(0.45, '#B8862D');
        dDg.addColorStop(1, '#4A320A');
      } else if (pos.reachable) {
        dDg.addColorStop(0, '#CBD5E1');
        dDg.addColorStop(1, '#334155');
      } else {
        dDg.addColorStop(0, '#33413D');
        dDg.addColorStop(1, '#101715');
      }
      ctx.fillStyle = dDg;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y - dr);
      ctx.lineTo(pos.x + dr, pos.y);
      ctx.lineTo(pos.x, pos.y + dr);
      ctx.lineTo(pos.x - dr, pos.y);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = isSel ? 2.7 : isEq ? 2.3 : 1.5;
      ctx.strokeStyle = isSel ? '#FFFFFF' : isEq ? THEME.LIME : '#070D0B';
      ctx.stroke();

      const dInR = dr * 0.78;
      ctx.fillStyle = isEq ? '#0E495C' : pos.unlocked ? '#102730' : pos.reachable ? '#0E1C22' : '#080F12';
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y - dInR);
      ctx.lineTo(pos.x + dInR, pos.y);
      ctx.lineTo(pos.x, pos.y + dInR);
      ctx.lineTo(pos.x - dInR, pos.y);
      ctx.closePath();
      ctx.fill();

      const skImg = AssetLoader.get(getSkillAssetId(sk.id, sk.style, sk.tendency));
      if (skImg && typeof ctx.drawImage === 'function') {
        ctx.save();
        if (!pos.unlocked && !pos.reachable) ctx.globalAlpha = 0.32;
        const sz = dr * 1.38;
        ctx.drawImage(skImg, pos.x - sz / 2, pos.y - sz / 2, sz, sz);
        ctx.restore();
      } else {
        drawSkillGlyph(ctx, STYLE_GLYPH[topStyle], pos.x, pos.y, dr * 1.15, pos.unlocked ? '#7DD3FC' : '#64748B', '#F5D576', {
          dim: !pos.unlocked && !pos.reachable,
        });
      }

      if (isEq) {
        drawRoundRect(ctx, pos.x - 11, pos.y - dr - 10, 22, 12, 3, '#14532D', THEME.LIME, 1);
        drawText(ctx, `F${eqIdx + 1}`, pos.x, pos.y - dr - 4, { size: 8.5, rawSize: true, bold: true, color: THEME.LIME, align: 'center', mono: true });
      }
      ctx.restore();
      drawNodeFocusAndSynergy(pos.x, pos.y, dr, sKey);

      this.drawNodeLabel(
        ctx,
        sk.name.slice(0, 4),
        pos.x,
        pos.y + dr + 10,
        isSel ? '#FFFFFF' : isEq ? THEME.LIME : pos.unlocked ? '#7DD3FC' : 'rgba(148, 163, 184, 0.78)',
        isEq || isSel,
        false,
        9.5,
        isEq ? 'rgba(200, 242, 48, 0.48)' : 'rgba(56, 189, 248, 0.18)',
        isEq ? 'rgba(10, 28, 20, 0.90)' : 'rgba(6, 13, 18, 0.70)'
      );

      if (canHit(pos.x, pos.y)) {
        hits.addTouchTarget(pos.x - dr, pos.y - dr, dr * 2, dr * 2, () =>
          this.selectOrOpenNode({ kind: 'skill', id: sk.id }), 38
        );
      }
    }

    // 3d. 中央融合奇点 + 伴生 3TP 王牌子星
    const fusPos = posMap.get(`fusion:${topFusion.id}`);
    if (fusPos) {
      const fKey = `fusion:${topFusion.id}`;
      const isSel = focusKey === fKey;
      const r = fusPos.r;
      ctx.save();
      ctx.fillStyle = fusPos.unlocked ? '#5C380E' : fusPos.reachable ? '#36260E' : '#121A16';
      ctx.beginPath();
      for (let h = 0; h < 6; h++) {
        const ha = (h * Math.PI) / 3 - Math.PI / 6;
        const hx = fusPos.x + Math.cos(ha) * r;
        const hy = fusPos.y + Math.sin(ha) * r;
        if (h === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = isSel ? 3 : 2.4;
      ctx.strokeStyle = isSel ? '#FFFFFF' : fusPos.unlocked ? '#FEF08A' : fusPos.reachable ? THEME.LIME : '#576B60';
      ctx.stroke();

      drawSkillGlyph(ctx, 'fusion', fusPos.x, fusPos.y, r * 1.48, fusPos.unlocked ? '#F5D576' : THEME.LIME, THEME.PAPER_CREAM, {
        dim: !fusPos.unlocked && !fusPos.reachable,
      });
      ctx.restore();
      drawNodeFocusAndSynergy(fusPos.x, fusPos.y, r, fKey);
      this.drawNodeLabel(
        ctx,
        `奇点·${topFusion.name}`,
        fusPos.x,
        fusPos.y + r + 10,
        isSel ? '#FFFFFF' : fusPos.unlocked ? THEME.GOLD_LIGHT : fusPos.reachable ? THEME.LIME : '#CBD5E1',
        true,
        false,
        10.5
      );
      if (canHit(fusPos.x, fusPos.y)) {
        hits.addTouchTarget(fusPos.x - 22, fusPos.y - 22, 44, 44, () =>
          this.selectOrOpenNode({ kind: 'fusion', id: topFusion.id }), 44
        );
      }
    }

    const royalPos = posMap.get(`directive:${royalDirId}`);
    const royalDef = V6_DIRECTIVE_MAP[royalDirId];
    if (royalPos && royalDef) {
      const rKey = `directive:${royalDirId}`;
      const isEq = equippedPoolSet.has(royalDirId);
      const isSel = focusKey === rKey;
      ctx.save();
      ctx.fillStyle = royalPos.unlocked ? '#3B0764' : '#171324';
      ctx.beginPath();
      ctx.arc(royalPos.x, royalPos.y, royalPos.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = isSel ? 2.5 : isEq ? 2.2 : 1.6;
      ctx.strokeStyle = isSel ? '#FFFFFF' : isEq ? THEME.LIME : royalPos.unlocked ? '#E879F9' : '#9333EA';
      ctx.stroke();
      drawIcon(ctx, 'sparkle', royalPos.x, royalPos.y, royalPos.r * 1.18, royalPos.unlocked ? '#FDE047' : '#D8B4FE');
      ctx.restore();
      drawNodeFocusAndSynergy(royalPos.x, royalPos.y, royalPos.r, rKey);
      if (canHit(royalPos.x, royalPos.y)) {
        hits.addTouchTarget(royalPos.x - 13, royalPos.y - 13, 26, 26, () =>
          this.selectOrOpenNode({ kind: 'directive', id: royalDirId }), 34
        );
      }
    }

    // 3e. 内环防线原点 + 3 个防线被动
    for (const sp of V6_SYSTEM_PASSIVES.filter(p => p.system === topSystem)) {
      const spKey = `passive:${sp.id}`;
      const pos = posMap.get(spKey);
      if (!pos) continue;
      const isOrigin = sp.id === sysOriginId;
      const isSel = focusKey === spKey;
      const r = pos.r;

      ctx.save();
      ctx.fillStyle = pos.unlocked ? '#152E24' : '#0E1713';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = isSel ? 2.6 : isOrigin ? 2.2 : 1.5;
      ctx.strokeStyle = isSel ? '#FFFFFF' : pos.unlocked ? topSysInfo.color : pos.reachable ? '#5EEAD4' : '#3E5248';
      ctx.stroke();
      drawSkillGlyph(ctx, getPassiveStatGlyph(sp), pos.x, pos.y, r * (isOrigin ? 1.48 : 1.25), pos.unlocked ? topSysInfo.color : THEME.TX3, THEME.LIME, {
        dim: !pos.unlocked && !pos.reachable,
      });
      ctx.restore();
      drawNodeFocusAndSynergy(pos.x, pos.y, r, spKey);

      if (isOrigin || isSel) {
        this.drawNodeLabel(
          ctx,
          isOrigin ? topSysInfo.name : sp.name.slice(0, 4),
          pos.x,
          pos.y + r + 10,
          isSel ? '#FFFFFF' : pos.unlocked ? topSysInfo.color : THEME.TX2,
          true,
          false,
          isOrigin ? 10 : 9.5
        );
      }
      if (canHit(pos.x, pos.y)) {
        hits.addTouchTarget(pos.x - r, pos.y - r, r * 2, r * 2, () =>
          this.selectOrOpenNode({ kind: 'passive', id: sp.id }), 34
        );
      }
    }

    // 3f. 宗师印（外圈 4 段充能进度弧）+ 其余 5 印徽章
    const sealPos = posMap.get(`seal:${topSeal.id}`);
    if (sealPos) {
      const sealKey = `seal:${topSeal.id}`;
      const isSel = focusKey === sealKey;
      const r = sealPos.r;
      const maxedDirsCount = Math.min(
        2,
        ast.unlockedDirectives.filter(id => V6_DIRECTIVE_MAP[id]?.style === topStyle && (ast.directiveSatellites[id]?.length ?? 0) >= 3).length
      );
      const unlSkillsCount = Math.min(
        2,
        ast.unlockedSkills.filter(id => V6_ACTIVE_SKILL_MAP[id]?.style === topStyle).length
      );

      ctx.save();
      ctx.fillStyle = sealPos.unlocked ? '#4D360E' : '#121C17';
      ctx.beginPath();
      ctx.arc(sealPos.x, sealPos.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = isSel ? 2.6 : 2.0;
      ctx.strokeStyle = isSel ? '#FFFFFF' : sealPos.unlocked ? '#FDE047' : sealPos.reachable ? THEME.LIME : '#4C5E54';
      ctx.stroke();

      const segColors = [
        maxedDirsCount >= 1 ? '#FDE047' : 'rgba(148, 163, 184, 0.22)',
        maxedDirsCount >= 2 ? '#FDE047' : 'rgba(148, 163, 184, 0.22)',
        unlSkillsCount >= 1 ? '#38BDF8' : 'rgba(148, 163, 184, 0.22)',
        unlSkillsCount >= 2 ? '#38BDF8' : 'rgba(148, 163, 184, 0.22)',
      ];
      segColors.forEach((sc, si) => {
        const a0 = -Math.PI + si * (Math.PI / 2) + 0.14;
        ctx.beginPath();
        ctx.arc(sealPos.x, sealPos.y, r + 3.6, a0, a0 + Math.PI / 2 - 0.28);
        ctx.strokeStyle = sc;
        ctx.lineWidth = 2.3;
        ctx.stroke();
      });

      drawSkillGlyph(ctx, STYLE_GLYPH[topSeal.style], sealPos.x, sealPos.y, r * 1.4, sealPos.unlocked ? THEME.BRASS : THEME.TX2, THEME.LIME, {
        dim: !sealPos.unlocked && !sealPos.reachable,
      });
      ctx.restore();
      drawNodeFocusAndSynergy(sealPos.x, sealPos.y, r, sealKey);
      this.drawNodeLabel(ctx, `${topStyleInfo.short}宗师印`, sealPos.x, sealPos.y + r + 11, sealPos.unlocked ? THEME.GOLD_LIGHT : THEME.TX2, true, false, 9.5);
      if (canHit(sealPos.x, sealPos.y)) {
        hits.addTouchTarget(sealPos.x - 18, sealPos.y - 18, 36, 36, () =>
          this.selectOrOpenNode({ kind: 'seal', id: topSeal.id }), 40
        );
      }

      const otherSeals = V6_MASTERY_SEALS.filter(s => s.id !== topSeal.id);
      const otherSealAngles = [-164, -140, -116, -64, -40];
      otherSeals.forEach((os, idx) => {
        const pt = polarPos(0.145, otherSealAngles[idx] ?? -18);
        const unl = unlockedSealSet.has(os.id);
        const osel = focusKey === `seal:${os.id}`;
        ctx.save();
        ctx.fillStyle = unl ? '#4D360E' : '#0E1713';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = osel ? 2.2 : 1.3;
        ctx.strokeStyle = osel ? '#FFFFFF' : unl ? '#FDE047' : '#3E5248';
        ctx.stroke();
        drawText(ctx, STYLE_LABELS[os.style].short[0], pt.x, pt.y, { size: 9, rawSize: true, bold: true, color: unl ? THEME.GOLD_LIGHT : THEME.TX3, align: 'center' });
        ctx.restore();
        if (canHit(pt.x, pt.y)) {
          hits.addTouchTarget(pt.x - 11, pt.y - 11, 22, 22, () =>
            this.selectOrOpenNode({ kind: 'seal', id: os.id }), 30
          );
        }
      });
    }

    // 3g. 圆心：★ 超级宗师
    const coreR = 20;
    const coreSel = focusKey === 'core';
    ctx.save();
    ctx.fillStyle = ast.coreUnlocked ? '#5D3C0E' : '#15251D';
    ctx.beginPath();
    ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = coreSel ? '#FFFFFF' : '#F5D576';
    ctx.stroke();
    ctx.strokeStyle = ast.coreUnlocked ? '#FDE047' : 'rgba(245, 213, 118, 0.45)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(cx, cy, coreR + 4.5, rotSlow, rotSlow + Math.PI * 1.65);
    ctx.stroke();
    ctx.setLineDash([]);
    drawSkillGlyph(ctx, 'master', cx, cy, coreR * 1.45, ast.coreUnlocked ? '#FDE047' : '#F5D576', THEME.VERMILION, { dim: false });
    ctx.restore();
    if (canHit(cx, cy)) {
      hits.addTouchTarget(cx - coreR, cy - coreR, coreR * 2, coreR * 2, () =>
        this.selectOrOpenNode({ kind: 'core' }), 44
      );
    }

    // ==================== Pass 4：左上角【触控速览与一键操作舱】+ 右上角【共振闭环舱】（100% 位于圆盘外拱肩空区，零遮挡！） ====================
    if (!this.drawerOpen) {
      this.renderSpandrelTouchPods(
        ctx,
        hits,
        league,
        ast,
        focusKey,
        primarySynergyTag,
        synergyPeers.size,
        styleDirs,
        mapX,
        mapY,
        mapW,
        onSave
      );
    }

    ctx.restore();
    return posMap;
  }

  /**
   * 绘制星盘左右上方拱肩空白处的双端常驻 HUD 舱（彻底解决移动端无鼠标悬停痛点）：
   * - 左上舱：当前点选节点的完整信息 + [1TP/2TP] 母子簇秒切 + [⚡点亮] / [编入出战] / [深度改造▶] 大触控按钮
   * - 右上舱：当前金色机制共振弧的玩法闭环解读 + [共振线开关]
   */
  private renderSpandrelTouchPods(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    ast: V6AstrolabeState,
    focusKey: string | null,
    primarySynergyTag: SynergyTag | null,
    synergyCount: number,
    styleDirs: V6DirectiveDef[],
    mapX: number,
    mapY: number,
    mapW: number,
    onSave: () => void
  ): void {
    const pt = league.getState().metaPointsTotal;

    // ---------- 1. 左上拱肩：选中节点速览与一键操作舱 (w: 312, h: 112, 完全落于表圈左上外侧) ----------
    const lx = mapX + 10;
    const ly = mapY + 8;
    const lw = 314;
    const lh = 114;
    drawRoundRect(ctx, lx, ly, lw, lh, 7, 'rgba(6, 15, 21, 0.93)', 'rgba(216, 168, 66, 0.52)', 1.3);
    hits.add(lx, ly, lw, lh, () => {});

    const key = focusKey ?? this.targetToKey(this.selected);
    if (key?.startsWith('directive:')) {
      const d = V6_DIRECTIVE_MAP[key.slice(10)];
      if (d) {
        const unlocked = ast.unlockedDirectives.includes(d.id);
        const prereq = this.canUnlockNodeReady(ast, 'directive', d.id);
        const pool = ast.checkpointPools[this.activeCheckpoint] ?? [];
        const isEq = pool.includes(d.id);
        const sats = ast.directiveSatellites[d.id]?.length ?? 0;

        // 若属双阶母子簇，右上直接提供 [1TP] / [2TP] 大触控切换胶囊，解决手指难精确区分小圆的问题！
        const pairSteady = styleDirs.find(x => x.zone === d.zone && x.tendency === d.tendency && x.route === 'steady');
        const pairGamble = styleDirs.find(x => x.zone === d.zone && x.tendency === d.tendency && x.route === 'gamble');

        drawText(ctx, fitText(ctx, `${d.name}${sats > 0 ? ` ★${sats}` : ''}`, pairSteady && pairGamble ? 190 : lw - 20, 12.5, true), lx + 10, ly + 16, {
          size: 12.5,
          bold: true,
          color: THEME.GOLD_LIGHT,
        });

        if (pairSteady && pairGamble) {
          drawButton(ctx, hits, lx + lw - 108, ly + 6, 48, 20, '1TP稳', () => {
            SoundEngine.playClick();
            this.selected = { kind: 'directive', id: pairSteady.id };
          }, { active: d.id === pairSteady.id, fontSize: 9.5 });
          drawButton(ctx, hits, lx + lw - 56, ly + 6, 48, 20, '2TP爆', () => {
            SoundEngine.playClick();
            this.selected = { kind: 'directive', id: pairGamble.id };
          }, { active: d.id === pairGamble.id, fontSize: 9.5 });
        }

        drawText(ctx, fitText(ctx, `收益：${d.benefitSummary}`, lw - 20, 10.5), lx + 10, ly + 37, { size: 10.5, color: THEME.GREEN });
        drawText(ctx, fitText(ctx, `代价：${d.riskSummary}`, lw - 20, 10), lx + 10, ly + 55, { size: 10, color: '#FCA5A5' });

        if (!unlocked) {
          const canBuy = prereq.ok && pt >= d.unlockCost;
          drawButton(
            ctx,
            hits,
            lx + 10,
            ly + 74,
            182,
            30,
            !prereq.ok ? '🔒 需先点亮前置节点' : `⚡ 点亮手牌 (${d.unlockCost}pt)`,
            () => {
              if (d.source === 'fusion') ast.locked = true;
              const r = league.unlockV6Directive(d.id);
              if (r.ok) {
                SoundEngine.playGoalCheer();
                const curPool = league.getV6Astrolabe().checkpointPools[this.activeCheckpoint] ?? [];
                if (curPool.length < 4) league.toggleV6CheckpointCard(this.activeCheckpoint, d.id);
                this.notice = `已点亮手牌【${d.name}】！`;
                onSave();
              } else {
                SoundEngine.playWarning();
                this.notice = r.reason || '无法解锁';
              }
            },
            { variant: canBuy ? 'gold' : 'ghost', disabled: !canBuy, fontSize: 11 }
          );
        } else {
          drawButton(
            ctx,
            hits,
            lx + 10,
            ly + 74,
            162,
            30,
            isEq ? `✓ 已出战 · 移出` : `+ 编入出战 (${pool.length}/4)`,
            () => {
              const r = league.toggleV6CheckpointCard(this.activeCheckpoint, d.id);
              if (r.ok) {
                SoundEngine.playClick();
                this.notice = r.equipped ? `已将【${d.name}】编入出战卡组` : `已移出【${d.name}】`;
                onSave();
              } else {
                SoundEngine.playWarning();
                this.notice = r.reason || '出战槽已满';
              }
            },
            { variant: isEq ? 'green' : 'primary', fontSize: 11 }
          );
        }
        drawButton(ctx, hits, lx + lw - 122, ly + 74, 112, 30, `改造卫星(${sats}/3) ▶`, () => {
          SoundEngine.playClick();
          this.selected = { kind: 'directive', id: d.id };
          this.drawerOpen = true;
        }, { variant: 'ghost', fontSize: 10.5 });
      }
    } else if (key?.startsWith('skill:')) {
      const sk = V6_ACTIVE_SKILL_MAP[key.slice(6)];
      if (sk) {
        const unlocked = ast.unlockedSkills.includes(sk.id);
        const prereq = this.canUnlockNodeReady(ast, 'skill', sk.id);
        const eqIdx = ast.equippedSkills.indexOf(sk.id);
        const isEq = eqIdx >= 0;
        const br = ast.skillBranchChoice[sk.id] ?? 'A';

        drawText(ctx, fitText(ctx, sk.name, lw - 92, 12.5, true), lx + 10, ly + 16, { size: 12.5, bold: true, color: '#7DD3FC' });
        drawText(ctx, `CD ${sk.cooldownMinutes}' · 分支${br}`, lx + lw - 10, ly + 16, { size: 10, bold: true, color: THEME.GOLD_LIGHT, align: 'right' });
        drawText(ctx, fitText(ctx, `瞬发：${sk.instantLabel}（${sk.powerLabel}）`, lw - 20, 10.5), lx + 10, ly + 37, { size: 10.5, color: THEME.TX1 });
        drawText(ctx, fitText(ctx, `当前质变${br}：${(br === 'B' ? sk.branchB : sk.branchA).desc}`, lw - 20, 10), lx + 10, ly + 55, {
          size: 10,
          color: THEME.TX2,
        });

        if (!unlocked) {
          const isSpecial = sk.source === 'mastery' || sk.source === 'core';
          const canBuy = !isSpecial && prereq.ok && pt >= sk.unlockCost;
          drawButton(
            ctx,
            hits,
            lx + 10,
            ly + 74,
            188,
            30,
            isSpecial ? '需先激活宗师印/圆心' : !prereq.ok ? '🔒 前置连线未点亮' : `⚡ 点亮大招 (${sk.unlockCost}pt)`,
            () => {
              const r = league.unlockV6Skill(sk.id);
              if (r.ok) {
                SoundEngine.playGoalCheer();
                this.notice = `已点亮主动技【${sk.name}】！`;
                onSave();
              } else {
                SoundEngine.playWarning();
                this.notice = r.reason || '无法解锁';
              }
            },
            { variant: canBuy ? 'gold' : 'ghost', disabled: !canBuy, fontSize: 11 }
          );
        } else {
          drawButton(
            ctx,
            hits,
            lx + 10,
            ly + 74,
            168,
            30,
            isEq ? `✓ 已装 F${eqIdx + 1} · 卸下` : `+ 装配 F 键 (${ast.equippedSkills.length}/4)`,
            () => {
              const r = league.toggleV6EquippedSkill(sk.id);
              if (r.ok) {
                SoundEngine.playClick();
                this.notice = r.equipped ? `已装配主动技【${sk.name}】` : `已卸下【${sk.name}】`;
                onSave();
              } else {
                SoundEngine.playWarning();
                this.notice = r.reason || 'F 键槽已满';
              }
            },
            { variant: isEq ? 'green' : 'primary', fontSize: 11 }
          );
        }
        drawButton(ctx, hits, lx + lw - 116, ly + 74, 106, 30, '切 A/B 分支 ▶', () => {
          SoundEngine.playClick();
          this.selected = { kind: 'skill', id: sk.id };
          this.drawerOpen = true;
        }, { variant: 'ghost', fontSize: 10.5 });
      }
    } else if (key?.startsWith('passive:')) {
      const p = V6_PASSIVE_MAP[key.slice(8)];
      if (p) {
        const unlocked = ast.unlockedPassives.includes(p.id);
        const prereq = this.canUnlockNodeReady(ast, 'passive', p.id);
        drawText(ctx, fitText(ctx, p.name, lw - 90, 12.5, true), lx + 10, ly + 16, { size: 12.5, bold: true, color: THEME.TX1 });
        drawText(ctx, p.tier === 'origin' ? '天赋原点' : p.tier === 'rare' ? '★稀有被动' : '永久被动', lx + lw - 10, ly + 16, {
          size: 10,
          bold: true,
          color: THEME.GOLD_LIGHT,
          align: 'right',
        });
        drawWrappedText(ctx, p.desc, lx + 10, ly + 34, lw - 20, 15, { size: 10.5, color: THEME.GREEN, maxLines: 2 });

        if (!unlocked) {
          const canBuy = prereq.ok && pt >= p.unlockCost;
          drawButton(
            ctx,
            hits,
            lx + 10,
            ly + 74,
            196,
            30,
            !prereq.ok ? '🔒 需先点亮前置节点' : `⚡ 点亮被动 (${p.unlockCost}pt)`,
            () => {
              const r = league.unlockV6Passive(p.id);
              if (r.ok) {
                SoundEngine.playGoalCheer();
                this.notice = `已点亮永久被动【${p.name}】！`;
                onSave();
              } else {
                SoundEngine.playWarning();
                this.notice = r.reason || '无法解锁';
              }
            },
            { variant: canBuy ? 'gold' : 'ghost', disabled: !canBuy, fontSize: 11 }
          );
        } else {
          drawBadge(ctx, lx + 10, ly + 75, 180, 28, '✓ 永久数值/机制生效中', '#14532D', THEME.GREEN);
        }
        drawButton(ctx, hits, lx + lw - 100, ly + 74, 90, 30, '上下游 ▶', () => {
          SoundEngine.playClick();
          this.selected = { kind: 'passive', id: p.id };
          this.drawerOpen = true;
        }, { variant: 'ghost', fontSize: 10.5 });
      }
    } else if (key?.startsWith('fusion:')) {
      const f = V6_FUSION_MAP[key.slice(7)];
      if (f) {
        const unlocked = ast.unlockedFusions.includes(f.id);
        const prereq = this.canUnlockNodeReady(ast, 'fusion', f.id);
        const curBr = ast.fusionBranchChoice[f.id] ?? 'A';
        const br = curBr === 'B' ? f.branchB : f.branchA;

        drawText(ctx, fitText(ctx, `奇点 · ${f.name}`, lw - 86, 12.5, true), lx + 10, ly + 16, { size: 12.5, bold: true, color: THEME.GOLD_LIGHT });
        drawText(ctx, `分支 ${curBr}`, lx + lw - 10, ly + 16, { size: 10, bold: true, color: THEME.LIME, align: 'right' });
        drawText(ctx, fitText(ctx, `${br.label}：${br.desc}`, lw - 20, 10.5), lx + 10, ly + 37, { size: 10.5, color: THEME.TX1 });
        drawText(ctx, '解锁即赠右侧紫色子星【3TP 伴生王牌手牌】', lx + 10, ly + 55, { size: 10, color: '#D8B4FE' });

        if (!unlocked) {
          const canBuy = prereq.ok && pt >= f.unlockCost;
          drawButton(
            ctx,
            hits,
            lx + 10,
            ly + 74,
            194,
            30,
            !prereq.ok ? '🔒 需点亮双原点' : `⚡ 激活奇点 (${f.unlockCost}pt)`,
            () => {
              ast.locked = true;
              const r = league.unlockV6Fusion(f.id);
              if (r.ok) {
                SoundEngine.playGoalCheer();
                this.notice = `已激活融合奇点【${f.name}】并获赠 3TP 王牌手牌！`;
                onSave();
              } else {
                SoundEngine.playWarning();
                this.notice = r.reason || '无法激活';
              }
            },
            { variant: canBuy ? 'gold' : 'ghost', disabled: !canBuy, fontSize: 11 }
          );
        } else {
          drawButton(ctx, hits, lx + 10, ly + 74, 180, 30, `切至分支 ${curBr === 'A' ? 'B' : 'A'}`, () => {
            const next = curBr === 'A' ? 'B' : 'A';
            league.setV6FusionBranch(f.id, next);
            SoundEngine.playClick();
            this.notice = `奇点【${f.name}】已切至分支 ${next}`;
            onSave();
          }, { variant: 'primary', fontSize: 11 });
        }
        drawButton(ctx, hits, lx + lw - 102, ly + 74, 92, 30, '王牌/详情 ▶', () => {
          SoundEngine.playClick();
          this.selected = { kind: 'fusion', id: f.id };
          this.drawerOpen = true;
        }, { variant: 'ghost', fontSize: 10.5 });
      }
    } else {
      // Seal or Core summary
      const isSeal = key?.startsWith('seal:');
      const seal = isSeal && key ? V6_MASTERY_SEAL_MAP[key.slice(5)] : undefined;
      drawText(ctx, seal ? seal.name : '★ 超级宗师 · 全攻全守', lx + 10, ly + 16, { size: 12.5, bold: true, color: THEME.GOLD_LIGHT });
      drawWrappedText(
        ctx,
        seal ? seal.desc : '单场前/中/后三区均出牌触发【全攻全守交响】：全队四维+10、失球率-25%',
        lx + 10,
        ly + 35,
        lw - 20,
        15,
        { size: 10.5, color: THEME.TX1, maxLines: 2 }
      );
      drawButton(ctx, hits, lx + 10, ly + 74, lw - 20, 30, '查看解锁条件与终极主动技 ▶', () => {
        SoundEngine.playClick();
        this.drawerOpen = true;
      }, { variant: 'primary', fontSize: 11 });
    }

    // ---------- 2. 右上拱肩：当前机制共振闭环说明舱 + 开关 (w: 298, h: 94, 完全落于表圈右上外侧) ----------
    const rx = mapX + mapW - 308;
    const ry = mapY + 8;
    const rw = 298;
    const rh = 94;
    drawRoundRect(ctx, rx, ry, rw, rh, 7, 'rgba(6, 15, 21, 0.91)', 'rgba(253, 224, 71, 0.42)', 1.2);
    hits.add(rx, ry, rw, rh, () => {});

    const synMeta = primarySynergyTag ? SYNERGY_TAG_META[primarySynergyTag] : null;
    drawText(
      ctx,
      synMeta
        ? `${synMeta.badge}${this.showSynergyLines ? `（${synergyCount} 节点）` : ' · 构筑思路'}`
        : '构筑机制共振',
      rx + 10,
      ry + 16,
      { size: 11.5, bold: true, color: '#FDE047' }
    );
    drawButton(
      ctx,
      hits,
      rx + rw - 76,
      ry + 6,
      68,
      20,
      this.showSynergyLines ? '收起共振' : '显示共振',
      () => {
        this.showSynergyLines = !this.showSynergyLines;
        SoundEngine.playClick();
      },
      { active: this.showSynergyLines, variant: this.showSynergyLines ? 'gold' : 'ghost', fontSize: 9.5 }
    );

    drawWrappedText(
      ctx,
      synMeta
        ? synMeta.loopDesc
        : '点选任意树干或叶枝节点，可查看上下游解锁路径与机制联动关系。',
      rx + 10,
      ry + 36,
      rw - 20,
      15,
      { size: 10.2, color: THEME.TX1, maxLines: 2 }
    );
    drawText(ctx, '主干粗线 = 解锁主轴 · 放射细枝 = 手牌与大招', rx + 10, ry + 78, { size: 9.5, color: THEME.TX2 });
  }

  /** 底部常驻「出战手牌卡片 ×4 + F1~F4 技能胶囊 ×4」配装台（从星盘已激活池中选择上阵） */
  private renderLoadoutDock(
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
    let nextDockHover: string | null = null;
    const selectedKey = this.targetToKey(this.selected);

    drawRoundRect(ctx, dockX, dockY, dockW, dockH, 6, 'rgba(7, 16, 20, 0.96)', 'rgba(216, 168, 66, 0.48)', 1.5);

    const leftW = Math.floor(dockW * 0.50);
    drawText(
      ctx,
      ast.useUniversalPool
        ? `出战手牌卡组 (${ast.unlockedDirectives.length}张已激活 · 点卡槽选上阵)`
        : `分段手牌池 (${ast.unlockedDirectives.length}张已激活)`,
      dockX + 12,
      dockY + 14,
      { size: 10.5, bold: true, color: THEME.GOLD_LIGHT }
    );

    const modeBtnX = dockX + (ast.useUniversalPool ? leftW - 86 : 162);
    drawButton(
      ctx,
      hits,
      modeBtnX,
      dockY + 4,
      ast.useUniversalPool ? 74 : 58,
      20,
      ast.useUniversalPool ? '按赛段配' : '改通用池',
      () => {
        ast.useUniversalPool = !ast.useUniversalPool;
        if (ast.useUniversalPool) {
          const base = [...(ast.checkpointPools[this.activeCheckpoint] ?? [])];
          ast.checkpointPools.s1 = [...base];
          ast.checkpointPools.s2 = [...base];
          ast.checkpointPools.s3 = [...base];
          ast.checkpointPools.s4 = [...base];
        }
        SoundEngine.playClick();
        onSave();
      },
      { variant: 'ghost', fontSize: 9.5 }
    );

    if (!ast.useUniversalPool) {
      V6_SEGMENTS.forEach((seg, idx) => {
        const sx = modeBtnX + 64 + idx * 60;
        const active = this.activeCheckpoint === seg.key;
        drawButton(ctx, hits, sx, dockY + 4, 56, 20, seg.shortLabel, () => {
          this.activeCheckpoint = seg.key;
          SoundEngine.playClick();
        }, { active, fontSize: 9.5 });
      });
    }

    const pool = ast.checkpointPools[this.activeCheckpoint] ?? [];
    const cardGap = 8;
    const cardSlotW = Math.floor((leftW - 24 - cardGap * 3) / 4);
    const slotY = dockY + 28;
    const slotH = 52;

    for (let i = 0; i < 4; i++) {
      const sx = dockX + 12 + i * (cardSlotW + cardGap);
      const dirId = pool[i];
      const def = dirId ? V6_DIRECTIVE_MAP[dirId] : undefined;
      const hov = !IS_MOBILE && hits.isHovered(sx, slotY, cardSlotW, slotH);

      if (def) {
        const dKey = `directive:${def.id}`;
        if (hov) nextDockHover = dKey;
        const isSel = selectedKey === dKey || hov;
        const sats = ast.directiveSatellites[def.id]?.length ?? 0;
        const zCol = def.zone === 'ATT' ? THEME.VERMILION : def.zone === 'MID' ? THEME.COBALT : '#15803D';
        drawPrintCard(ctx, sx, slotY, cardSlotW, slotH, {
          paper: true,
          topBandColor: zCol,
          topBandHeight: 4,
          radius: 5,
          shadowOffset: 2,
          strokeColor: isSel ? THEME.LIME : THEME.INK_LINE,
          lineWidth: isSel ? 2.2 : 1.4,
        });

        const dirImg = AssetLoader.get(
          getDirectiveAssetId({
            source: def.source,
            style: def.style,
            system: def.defenseSystem,
            tendency: def.tendency,
            zone: def.zone,
          })
        );
        if (dirImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(sx + 6, slotY + 10, 32, 32, 3);
          ctx.clip();
          ctx.drawImage(dirImg, sx + 6, slotY + 10, 32, 32);
          ctx.restore();
          drawRoundRect(ctx, sx + 6, slotY + 10, 32, 32, 3, undefined, THEME.INK_LINE, 1.2);
        }

        const tx = dirImg ? sx + 43 : sx + 7;
        const tw = dirImg ? cardSlotW - 49 : cardSlotW - 14;
        drawText(ctx, fitText(ctx, def.name, tw - 26, 10.5, true), tx, slotY + 18, {
          size: 10.5,
          bold: true,
          color: THEME.PAPER_INK,
        });
        drawBadge(ctx, sx + cardSlotW - 32, slotY + 9, 26, 15, `${def.tpCost}TP`, THEME.VERMILION, THEME.PAPER_CREAM);
        drawText(
          ctx,
          `${def.zone === 'ATT' ? '前' : def.zone === 'MID' ? '中' : '后'}·${def.tendency === 'ATK' ? '攻' : '守'}${sats > 0 ? ` ${'★'.repeat(sats)}` : ''}`,
          tx,
          slotY + 38,
          { size: 9.5, bold: true, color: sats > 0 ? '#92400E' : THEME.PAPER_MUTED }
        );

        const nodePos = posMap.get(dKey);
        if (isSel && nodePos && !this.inDrawer(nodePos.x, nodePos.y)) {
          ctx.save();
          ctx.strokeStyle = 'rgba(200, 242, 48, 0.58)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(sx + cardSlotW / 2, slotY);
          ctx.lineTo(nodePos.x, nodePos.y + nodePos.r);
          ctx.stroke();
          ctx.restore();
        }

        hits.addTouchTarget(sx, slotY, cardSlotW, slotH, () => {
          SoundEngine.playClick();
          this.selected = { kind: 'catalog_directives' };
          this.catalogPage = 0;
          this.drawerOpen = true;
        });
      } else {
        drawRoundRect(ctx, sx, slotY, cardSlotW, slotH, 5, 'rgba(12, 22, 26, 0.62)', hov ? THEME.LIME : 'rgba(148, 163, 184, 0.28)', 1.2);
        drawText(ctx, '+ 选已激活手牌', sx + cardSlotW / 2, slotY + slotH / 2, {
          size: 10,
          bold: true,
          color: hov ? THEME.LIME : THEME.TX3,
          align: 'center',
        });
        hits.addTouchTarget(sx, slotY, cardSlotW, slotH, () => {
          SoundEngine.playClick();
          this.selected = { kind: 'catalog_directives' };
          this.catalogPage = 0;
          this.drawerOpen = true;
        });
      }
    }

    const divX = dockX + leftW + 4;
    ctx.strokeStyle = 'rgba(216, 168, 66, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(divX, dockY + 10);
    ctx.lineTo(divX, dockY + dockH - 10);
    ctx.stroke();

    const rightX = divX + 12;
    const rightW = dockX + dockW - rightX - 12;
    drawText(ctx, `F1~F4 主动技能胶囊 (${ast.equippedSkills.length}/4 · 已激活 ${ast.unlockedSkills.length} 个，点胶囊选择上阵)`, rightX, dockY + 14, {
      size: 10.5,
      bold: true,
      color: '#7DD3FC',
    });

    const skSlotW = Math.floor((rightW - cardGap * 3) / 4);
    for (let i = 0; i < 4; i++) {
      const sx = rightX + i * (skSlotW + cardGap);
      const skId = ast.equippedSkills[i];
      const sk = skId ? V6_ACTIVE_SKILL_MAP[skId] : undefined;
      const hov = !IS_MOBILE && hits.isHovered(sx, slotY, skSlotW, slotH);
      const capR = 14;

      if (sk) {
        const sKey = `skill:${sk.id}`;
        if (hov) nextDockHover = sKey;
        const isSel = selectedKey === sKey || hov;
        const br = ast.skillBranchChoice[sk.id] ?? 'A';

        drawRoundRect(ctx, sx, slotY, skSlotW, slotH, capR, isSel ? '#0C3E4F' : '#0B2430', isSel ? THEME.LIME : '#B8862D', isSel ? 2.2 : 1.5);
        if (isSel) {
          drawRoundRect(ctx, sx + 2, slotY + 2, skSlotW - 4, slotH - 4, capR - 2, undefined, 'rgba(255, 255, 255, 0.72)', 0.9);
        }
        drawRoundRect(ctx, sx + 4, slotY + 6, 26, slotH - 12, 8, '#14532D', THEME.LIME, 1.2);
        drawText(ctx, `F${i + 1}`, sx + 17, slotY + slotH / 2, { size: 10, bold: true, color: THEME.LIME, align: 'center', mono: true });

        const skImg = AssetLoader.get(getSkillAssetId(sk.id, sk.style, sk.tendency));
        if (skImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.translate(sx + 46, slotY + slotH / 2);
          ctx.rotate(((i % 2 === 0 ? -2 : 2) * Math.PI) / 180);
          ctx.drawImage(skImg, -15, -15, 30, 30);
          ctx.restore();
        }

        const textX = skImg ? sx + 64 : sx + 36;
        const textW = skSlotW - (skImg ? 98 : 70);
        drawText(ctx, fitText(ctx, sk.name, textW, 10.5, true), textX, slotY + 17, {
          size: 10.5,
          bold: true,
          color: THEME.PAPER_CREAM,
        });
        drawText(ctx, `${br}支 · ${sk.durationMinutes}'`, textX, slotY + 35, {
          size: 9.5,
          bold: true,
          color: '#7DD3FC',
        });

        const cdX = sx + skSlotW - 33;
        drawRoundRect(ctx, cdX, slotY + 8, 28, slotH - 16, 6, 'rgba(6, 14, 20, 0.78)', 'rgba(125, 211, 252, 0.45)', 1);
        drawText(ctx, 'CD', cdX + 14, slotY + 18, { size: 7.5, bold: true, color: '#94A3B8', align: 'center', mono: true });
        drawText(ctx, `${sk.cooldownMinutes}'`, cdX + 14, slotY + 32, { size: 9.5, bold: true, color: '#38BDF8', align: 'center', mono: true });

        const nodePos = posMap.get(sKey);
        if (isSel && nodePos && !this.inDrawer(nodePos.x, nodePos.y)) {
          ctx.save();
          ctx.strokeStyle = 'rgba(200, 242, 48, 0.58)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(sx + skSlotW / 2, slotY);
          ctx.lineTo(nodePos.x, nodePos.y + nodePos.r);
          ctx.stroke();
          ctx.restore();
        }

        hits.addTouchTarget(sx, slotY, skSlotW, slotH, () => {
          SoundEngine.playClick();
          this.selected = { kind: 'catalog_skills' };
          this.catalogPage = 0;
          this.drawerOpen = true;
        });
      } else {
        drawRoundRect(ctx, sx, slotY, skSlotW, slotH, capR, 'rgba(12, 22, 26, 0.62)', hov ? '#38BDF8' : 'rgba(148, 163, 184, 0.28)', 1.2);
        drawRoundRect(ctx, sx + 4, slotY + 6, 26, slotH - 12, 8, 'rgba(30, 41, 59, 0.8)', 'rgba(148, 163, 184, 0.35)', 1);
        drawText(ctx, `F${i + 1}`, sx + 17, slotY + slotH / 2, { size: 10, bold: true, color: hov ? '#7DD3FC' : THEME.TX3, align: 'center', mono: true });
        drawText(ctx, '+ 选已激活技', sx + 36 + (skSlotW - 42) / 2, slotY + slotH / 2, {
          size: 9.5,
          bold: true,
          color: hov ? '#7DD3FC' : THEME.TX3,
          align: 'center',
        });
        hits.addTouchTarget(sx, slotY, skSlotW, slotH, () => {
          SoundEngine.playClick();
          this.selected = { kind: 'catalog_skills' };
          this.catalogPage = 0;
          this.drawerOpen = true;
        });
      }
    }

    this.dockHoveredNodeKey = nextDockHover;
  }

  private renderInspectorDrawer(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    mapX: number,
    mapY: number,
    mapW: number,
    mapH: number,
    actions: { onSave: () => void }
  ): void {
    const dw = 408;
    const dh = mapH - 12;
    const dx = mapX + mapW - dw - 6;
    const dy = mapY + 6;
    this.lastDrawerRect = { x: dx, y: dy, w: dw, h: dh };

    drawPrintCard(ctx, dx, dy, dw, dh, { paper: false, radius: 10, shadowOffset: 5, strokeColor: THEME.BORDER_GOLD, lineWidth: 1.8 });
    hits.add(dx, dy, dw, dh, () => {});

    drawButton(ctx, hits, dx + dw - 60, dy + 10, 46, 24, '关闭', () => {
      this.drawerOpen = false;
    }, { variant: 'ghost', fontSize: 11.5 });

    const sel = this.selected;
    if (!sel) return;
    if (sel.kind === 'passive') {
      this.renderPassiveInspector(ctx, hits, league, sel.id, dx, dy, dw, dh, actions);
    } else if (sel.kind === 'directive') {
      this.renderDirectiveInspector(ctx, hits, league, sel.id, dx, dy, dw, dh, actions);
    } else if (sel.kind === 'skill') {
      this.renderSkillInspector(ctx, hits, league, sel.id, dx, dy, dw, dh, actions);
    } else if (sel.kind === 'fusion') {
      this.renderFusionInspector(ctx, hits, league, sel.id, dx, dy, dw, dh, actions);
    } else if (sel.kind === 'seal') {
      this.renderSealInspector(ctx, hits, league, sel.id, dx, dy, dw, dh, actions);
    } else if (sel.kind === 'core') {
      this.renderCoreInspector(ctx, hits, league, dx, dy, dw, dh, actions);
    } else if (sel.kind === 'catalog_directives') {
      this.renderDirectiveCatalog(ctx, hits, league, dx, dy, dw, dh, actions.onSave);
    } else if (sel.kind === 'catalog_skills') {
      this.renderSkillCatalog(ctx, hits, league, dx, dy, dw, dh, actions.onSave);
    }
  }

  private getInspectorConnectedNodes(
    league: LeagueManager,
    kind: 'passive' | 'directive' | 'skill' | 'fusion',
    id: string
  ): {
    upstream: Array<{ kind: 'passive' | 'directive' | 'skill' | 'fusion'; id: string; label: string; unlocked: boolean }>;
    downstream: Array<{ kind: 'passive' | 'directive' | 'skill' | 'fusion'; id: string; label: string; unlocked: boolean }>;
  } {
    const ast = league.getV6Astrolabe();
    const isUnl = (k: 'passive' | 'directive' | 'skill' | 'fusion', nid: string) =>
      k === 'passive'
        ? ast.unlockedPassives.includes(nid)
        : k === 'directive'
        ? ast.unlockedDirectives.includes(nid)
        : k === 'skill'
        ? ast.unlockedSkills.includes(nid)
        : ast.unlockedFusions.includes(nid);
    const labelOf = (k: 'passive' | 'directive' | 'skill' | 'fusion', nid: string) =>
      k === 'passive'
        ? V6_PASSIVE_MAP[nid]?.name ?? nid
        : k === 'directive'
        ? V6_DIRECTIVE_MAP[nid]?.name ?? nid
        : k === 'skill'
        ? V6_ACTIVE_SKILL_MAP[nid]?.name ?? nid
        : V6_FUSION_MAP[nid]?.name ?? nid;

    const upstream = getV6NodePrerequisites(kind, id).prereqs.map(pre => ({
      kind: pre.kind,
      id: pre.id,
      label: pre.label,
      unlocked: isUnl(pre.kind, pre.id),
    }));

    const downstream: Array<{ kind: 'passive' | 'directive' | 'skill' | 'fusion'; id: string; label: string; unlocked: boolean }> = [];
    const checkDown = (candKind: 'passive' | 'directive' | 'skill' | 'fusion', candId: string) => {
      const pres = getV6NodePrerequisites(candKind, candId).prereqs;
      if (pres.some(p => p.kind === kind && p.id === id)) {
        downstream.push({ kind: candKind, id: candId, label: labelOf(candKind, candId), unlocked: isUnl(candKind, candId) });
      }
    };
    for (const p of V6_ALL_PASSIVES) checkDown('passive', p.id);
    for (const sk of V6_ACTIVE_SKILLS) {
      if (sk.source === 'style' || sk.source === 'formation') checkDown('skill', sk.id);
    }
    for (const d of V6_DIRECTIVES) {
      if (d.source === 'style' || d.source === 'formation') checkDown('directive', d.id);
    }
    for (const al of getAlignedFusions(ast.outerRingStep, ast.innerRingStep)) {
      if (kind === 'passive' && (id === STYLE_ORIGIN_PASSIVE[al.style] || id === SYSTEM_ORIGIN_PASSIVE[al.system])) {
        downstream.push({ kind: 'fusion', id: al.fusion.id, label: al.fusion.name, unlocked: isUnl('fusion', al.fusion.id) });
      }
    }
    return { upstream, downstream };
  }

  private renderRelationNavSection(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    kind: 'passive' | 'directive' | 'skill' | 'fusion',
    id: string,
    dx: number,
    y: number,
    dw: number
  ): void {
    const { upstream, downstream } = this.getInspectorConnectedNodes(league, kind, id);
    if (upstream.length === 0 && downstream.length === 0) return;

    const boxH = 66;
    drawRoundRect(ctx, dx + 16, y, dw - 32, boxH, 7, 'rgba(9, 18, 14, 0.92)', 'rgba(216, 168, 66, 0.32)', 1.1);
    const drawRow = (
      rowY: number,
      tag: string,
      tagCol: string,
      list: Array<{ kind: 'passive' | 'directive' | 'skill' | 'fusion'; id: string; label: string; unlocked: boolean }>
    ) => {
      drawText(ctx, tag, dx + 24, rowY + 11, { size: 11, bold: true, color: tagCol });
      if (list.length === 0) {
        drawText(ctx, '无（起点 / 终端节点）', dx + 78, rowY + 11, { size: 10.5, color: THEME.TX3 });
        return;
      }
      let cx = dx + 78;
      const maxRight = dx + dw - 22;
      for (const item of list.slice(0, 3)) {
        const txt = fitText(ctx, `${item.unlocked ? '✓' : '○'}${item.label}`, 86, 10.5, true, true);
        const cw = Math.min(94, maxRight - cx);
        if (cw < 48) break;
        drawButton(ctx, hits, cx, rowY, cw, 22, txt, () => {
          SoundEngine.playClick();
          this.selected = { kind: item.kind, id: item.id };
        }, { variant: item.unlocked ? 'lime' : 'ghost', fontSize: 10 });
        cx += cw + 5;
      }
    };
    drawRow(y + 8, '● 前置', '#FBBF24', upstream);
    drawRow(y + 36, '● 后续', '#34D399', downstream);
  }

  private renderPassiveInspector(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    passiveId: string,
    dx: number,
    dy: number,
    dw: number,
    _dh: number,
    actions: { onSave: () => void }
  ): void {
    const p = V6_PASSIVE_MAP[passiveId];
    if (!p) return;
    const ast = league.getV6Astrolabe();
    const pt = league.getState().metaPointsTotal;
    const unlocked = ast.unlockedPassives.includes(passiveId);
    const prereq = this.canUnlockNodeReady(ast, 'passive', passiveId);
    const accent = p.style ? STYLE_LABELS[p.style].color : p.system ? SYSTEM_LABELS[p.system].color : '#38BDF8';
    const tierLabel = p.tier === 'origin' ? '天赋原点' : p.tier === 'rare' ? '稀有被动' : '永久被动';

    drawBadge(ctx, dx + 16, dy + 12, 78, 22, tierLabel, '#0F172A', accent);
    drawBadge(ctx, dx + 100, dy + 12, 62, 22, p.tendency === 'ATK' ? '进攻线' : '防守线', '#1E293B', p.tendency === 'ATK' ? '#FB7185' : '#4ADE80');

    drawText(ctx, p.name, dx + 16, dy + 50, { size: 18, bold: true, color: THEME.TX1 });
    drawText(
      ctx,
      p.source === 'style' && p.style
        ? `${STYLE_LABELS[p.style].name} · 永久生效数值节点`
        : p.source === 'system' && p.system
        ? `${SYSTEM_LABELS[p.system].name} · 使用该防线体系时生效`
        : `${p.formation} 阵型专精被动`,
      dx + 16,
      dy + 72,
      { size: 11.5, color: THEME.TX2 }
    );

    drawRoundRect(ctx, dx + 16, dy + 88, dw - 32, 70, 8, 'rgba(20, 83, 45, 0.25)', accent, 1.3);
    drawText(ctx, '永久数值 / 机制增益', dx + 26, dy + 105, { size: 11.5, bold: true, color: THEME.GOLD_LIGHT });
    drawWrappedText(ctx, p.desc, dx + 26, dy + 124, dw - 52, 17, { size: 12, color: THEME.TX1, maxLines: 2 });

    drawRoundRect(ctx, dx + 16, dy + 170, dw - 32, 54, 8, THEME.BG_CARD, unlocked || prereq.ok ? THEME.GREEN : '#F59E0B');
    drawWrappedText(
      ctx,
      unlocked
        ? '✓ 该节点已点亮，后续星团已导通！'
        : prereq.ok
        ? '✓ 前置星轨已连通，可立即点亮此节点。'
        : `🔒 ${prereq.reason}`,
      dx + 26,
      dy + 183,
      dw - 52,
      16,
      { size: 11.5, color: unlocked || prereq.ok ? THEME.GREEN : '#FBBF24', maxLines: 2 }
    );

    if (!unlocked) {
      const canBuy = prereq.ok && pt >= p.unlockCost;
      drawButton(
        ctx,
        hits,
        dx + 16,
        dy + 236,
        dw - 32,
        38,
        !prereq.ok ? '前置连线未点亮' : pt >= p.unlockCost ? `点亮被动 (消耗 ${p.unlockCost}pt)` : `点数不足 (需要 ${p.unlockCost}pt)`,
        () => {
          const r = league.unlockV6Passive(passiveId);
          if (r.ok) {
            SoundEngine.playGoalCheer();
            this.notice = `已点亮永久被动【${p.name}】！`;
            actions.onSave();
          } else {
            SoundEngine.playWarning();
            this.notice = r.reason || '无法解锁';
          }
        },
        { variant: canBuy ? 'gold' : 'ghost', disabled: !canBuy, fontSize: 12.5 }
      );

      if (prereq.missing.length > 0) {
        const firstMissing = prereq.missing[0];
        drawButton(ctx, hits, dx + 16, dy + 282, dw - 32, 30, `查看前置节点：【${firstMissing.label}】 ▶`, () => {
          SoundEngine.playClick();
          this.selected = { kind: firstMissing.kind, id: firstMissing.id };
        }, { variant: 'primary', fontSize: 11.5 });
      }
    } else {
      drawBadge(ctx, dx + 16, dy + 236, dw - 32, 34, '永久被动已激活 ✓', '#14532D', THEME.GREEN);
    }
    this.renderRelationNavSection(ctx, hits, league, 'passive', passiveId, dx, dy + 326, dw);
  }

  private renderDirectiveInspector(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    dirId: string,
    dx: number,
    dy: number,
    dw: number,
    _dh: number,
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
    const zCol = ZONE_COLOR[def.zone];

    drawBadge(ctx, dx + 16, dy + 10, 60, 20, `${ZONE_LABEL[def.zone]}·${def.tendency === 'ATK' ? '攻' : '守'}`, '#0F172A', zCol);
    drawBadge(ctx, dx + 82, dy + 10, 46, 20, `${def.tpCost} TP`, '#78350F', THEME.GOLD_LIGHT);
    drawBadge(ctx, dx + 134, dy + 10, 62, 20, `${def.durationMinutes} 分钟`, '#1E293B', '#7DD3FC');

    // 若为流派双阶手牌，抽屉顶部同样提供 [1TP稳] / [2TP爆] 快捷切换
    if (def.source === 'style' && def.style) {
      const sibling = V6_DIRECTIVES.find(
        x => x.source === 'style' && x.style === def.style && x.zone === def.zone && x.tendency === def.tendency && x.id !== def.id
      );
      if (sibling) {
        drawButton(ctx, hits, dx + 204, dy + 10, 126, 20, `⇄ 切至${sibling.tpCost}TP·${sibling.name.slice(0, 4)}`, () => {
          SoundEngine.playClick();
          this.selected = { kind: 'directive', id: sibling.id };
        }, { variant: 'ghost', fontSize: 9.5 });
      }
    }

    const dirArtImg = AssetLoader.get(
      getDirectiveAssetId({
        source: def.source,
        style: def.style,
        system: def.defenseSystem,
        tendency: def.tendency,
        zone: def.zone,
      })
    );
    if (dirArtImg && typeof ctx.drawImage === 'function') {
      ctx.save();
      drawRoundRect(ctx, dx + dw - 100, dy + 36, 84, 36, 5, THEME.BG_DEEP, THEME.BRASS, 1.4);
      ctx.beginPath();
      ctx.roundRect(dx + dw - 98, dy + 38, 80, 32, 4);
      ctx.clip();
      ctx.drawImage(dirArtImg, dx + dw - 98, dy + 35, 80, 40);
      ctx.restore();
    }
    drawText(ctx, fitText(ctx, def.name, dirArtImg ? dw - 122 : dw - 32, 17.5, true), dx + 16, dy + 46, { size: 17.5, bold: true, color: THEME.TX1 });
    drawText(
      ctx,
      fitText(
        ctx,
        def.source === 'style' && def.style
          ? `${STYLE_LABELS[def.style].name} · ${def.route === 'steady' ? '1TP 稳健手牌' : '2TP 爆发手牌'}`
          : def.source === 'formation'
          ? `阵型专属 · ${def.formation}`
          : '融合奇点伴生 3TP 王牌手牌',
        dirArtImg ? dw - 122 : dw - 32,
        11.5
      ),
      dx + 16,
      dy + 65,
      { size: 11.5, color: THEME.TX2 }
    );

    drawRoundRect(ctx, dx + 16, dy + 78, dw - 32, 38, 6, 'rgba(20, 83, 45, 0.28)', 'rgba(34, 197, 94, 0.5)');
    drawText(ctx, '收益', dx + 24, dy + 97, { size: 11.5, bold: true, color: THEME.GREEN });
    drawWrappedText(ctx, def.benefitSummary, dx + 58, dy + 84, dw - 82, 14, { size: 11.5, color: THEME.TX1, maxLines: 2 });

    drawRoundRect(ctx, dx + 16, dy + 120, dw - 32, 38, 6, 'rgba(127, 29, 29, 0.28)', 'rgba(248, 113, 113, 0.5)');
    drawText(ctx, '代价', dx + 24, dy + 139, { size: 11.5, bold: true, color: '#FCA5A5' });
    drawWrappedText(ctx, def.riskSummary, dx + 58, dy + 126, dw - 82, 14, { size: 11.5, color: '#FECACA', maxLines: 2 });

    if (!unlocked) {
      const canBuy = prereq.ok && pt >= def.unlockCost;
      drawButton(
        ctx,
        hits,
        dx + 16,
        dy + 166,
        dw - 32,
        32,
        !prereq.ok
          ? fitText(ctx, `🔒 ${prereq.reason || '需先点亮前置节点'}`, dw - 48, 11)
          : pt >= def.unlockCost
          ? `点亮手牌 (消耗 ${def.unlockCost}pt)`
          : `点数不足 (需要 ${def.unlockCost}pt)`,
        () => {
          if (def.source === 'fusion') ast.locked = true;
          const r = league.unlockV6Directive(dirId);
          if (r.ok) {
            SoundEngine.playGoalCheer();
            const curPool = league.getV6Astrolabe().checkpointPools[this.activeCheckpoint] ?? [];
            if (curPool.length < 4) {
              league.toggleV6CheckpointCard(this.activeCheckpoint, dirId);
              this.notice = `已解锁手牌【${def.name}】并自动编入底部出战槽！`;
            } else {
              this.notice = `已解锁手牌【${def.name}】！`;
            }
            actions.onSave();
          } else {
            SoundEngine.playWarning();
            this.notice = r.reason || '解锁失败';
          }
        },
        { variant: canBuy ? 'gold' : 'ghost', disabled: !canBuy, fontSize: 11.5 }
      );
    } else {
      const cpLbl = ast.useUniversalPool ? '出战卡组' : `${V6_SEGMENTS.find(s => s.key === this.activeCheckpoint)?.shortLabel ?? ''}卡池`;
      drawButton(
        ctx,
        hits,
        dx + 16,
        dy + 166,
        dw - 32,
        32,
        equipped ? `✓ 已编入${cpLbl} (${pool.length}/4) · 点击移出` : `编入底部${cpLbl} (${pool.length}/4)`,
        () => {
          const r = league.toggleV6CheckpointCard(this.activeCheckpoint, dirId);
          if (r.ok) {
            SoundEngine.playClick();
            this.notice = r.equipped ? `已将【${def.name}】编入${cpLbl}` : `已从${cpLbl}移出【${def.name}】`;
            actions.onSave();
          } else {
            SoundEngine.playWarning();
            this.notice = r.reason || '操作失败';
          }
        },
        { variant: equipped ? 'green' : 'primary', fontSize: 11.5 }
      );
    }

    drawText(ctx, `卡牌 3 阶卫星改造 (${sats.length}/3 · 升满 2 张点亮宗师印金色弧)`, dx + 16, dy + 212, {
      size: 11.5,
      bold: true,
      color: THEME.GOLD_LIGHT,
    });

    const tierNames: Record<V6SatelliteKey, string> = { A: '1阶·减负', B: '2阶·增幅', C: '3阶·质变' };
    (['A', 'B', 'C'] as V6SatelliteKey[]).forEach((sk, idx) => {
      const sDef = def.satellites[sk];
      const sy = dy + 224 + idx * 66;
      const isLit = sats.includes(sk);
      const canBuy = unlocked && !isLit && pt >= sDef.cost;
      const sCol = sk === 'C' ? THEME.GOLD_LIGHT : sk === 'B' ? '#38BDF8' : '#4ADE80';
      drawRoundRect(ctx, dx + 16, sy, dw - 32, 60, 7, isLit ? 'rgba(20, 83, 45, 0.28)' : THEME.BG_CARD, isLit ? sCol : THEME.BORDER);
      drawBadge(ctx, dx + 24, sy + 8, 58, 17, tierNames[sk], '#0F172A', sCol);
      drawText(ctx, sDef.label, dx + 88, sy + 16.5, { size: 11.5, bold: true, color: isLit ? sCol : THEME.TX1 });
      drawWrappedText(ctx, sDef.desc, dx + 24, sy + 30, dw - 132, 14, { size: 11, color: THEME.TX2, maxLines: 2 });

      if (isLit) {
        drawBadge(ctx, dx + dw - 86, sy + 18, 62, 22, '已强化 ✓', '#14532D', THEME.GREEN);
      } else {
        drawButton(ctx, hits, dx + dw - 94, sy + 17, 70, 26, `${sDef.cost}pt 强化`, () => {
          const r = league.unlockV6DirectiveSatellite(dirId, sk);
          if (r.ok) {
            SoundEngine.playGoalCheer();
            this.notice = `已强化【${def.name}】${tierNames[sk]}：${sDef.label}`;
            actions.onSave();
          } else {
            this.notice = r.reason || '无法强化';
          }
        }, { variant: canBuy ? 'gold' : 'ghost', disabled: !canBuy, fontSize: 11.5 });
      }
    });
    this.renderRelationNavSection(ctx, hits, league, 'directive', dirId, dx, dy + 428, dw);
  }

  private renderSkillInspector(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    skillId: string,
    dx: number,
    dy: number,
    dw: number,
    _dh: number,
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

    drawBadge(ctx, dx + 16, dy + 12, 122, 20, 'F键子弹时间主动技', '#0C4A6E', '#38BDF8');
    drawBadge(ctx, dx + 144, dy + 12, 70, 20, `CD ${sk.cooldownMinutes}分`, '#1E293B', THEME.GOLD_LIGHT);

    const skStickerImg = AssetLoader.get(getSkillAssetId(sk.id, sk.style, sk.tendency));
    if (skStickerImg && typeof ctx.drawImage === 'function') {
      ctx.save();
      ctx.translate(dx + dw - 46, dy + 58);
      ctx.rotate((3 * Math.PI) / 180);
      ctx.drawImage(skStickerImg, -24, -24, 48, 48);
      ctx.restore();
    }
    drawText(ctx, fitText(ctx, sk.name, skStickerImg ? dw - 100 : dw - 32, 18, true), dx + 16, dy + 50, { size: 18, bold: true, color: '#7DD3FC' });
    drawText(ctx, fitText(ctx, `触发时机：${sk.situationLabel} · 每场限 ${sk.maxPerMatch} 次`, skStickerImg ? dw - 100 : dw - 32, 11.5), dx + 16, dy + 70, {
      size: 11.5,
      color: THEME.TX2,
    });

    drawRoundRect(ctx, dx + 16, dy + 86, dw - 32, 60, 8, 'rgba(12, 74, 110, 0.30)', 'rgba(56, 189, 248, 0.45)');
    drawText(ctx, `⚡ 物理瞬发：${sk.instantLabel}`, dx + 26, dy + 103, { size: 11.5, bold: true, color: THEME.GOLD_LIGHT });
    drawWrappedText(ctx, `${sk.powerLabel}（持续 ${sk.durationMinutes} 分钟）`, dx + 26, dy + 121, dw - 52, 15, {
      size: 11.5,
      color: THEME.TX1,
      maxLines: 2,
    });

    if (!unlocked) {
      const isSpecial = sk.source === 'mastery' || sk.source === 'core';
      const canBuy = !isSpecial && prereq.ok && pt >= sk.unlockCost;
      drawButton(
        ctx,
        hits,
        dx + 16,
        dy + 158,
        dw - 32,
        34,
        isSpecial
          ? '请点亮对应宗师印或圆心解锁'
          : !prereq.ok
          ? fitText(ctx, `🔒 ${prereq.reason || '前置连线未点亮'}`, dw - 48, 11)
          : pt >= sk.unlockCost
          ? `点亮主动技 (消耗 ${sk.unlockCost}pt)`
          : `点数不足 (需要 ${sk.unlockCost}pt)`,
        () => {
          const r = league.unlockV6Skill(skillId);
          if (r.ok) {
            SoundEngine.playGoalCheer();
            this.notice = `已解锁主动技【${sk.name}】${league.getV6Astrolabe().equippedSkills.includes(skillId) ? '并自动装配至底部 F 键槽！' : '！'}`;
            actions.onSave();
          } else {
            SoundEngine.playWarning();
            this.notice = r.reason || '无法解锁';
          }
        },
        { variant: canBuy ? 'gold' : 'ghost', disabled: !canBuy, fontSize: 11.5 }
      );
    } else {
      drawButton(
        ctx,
        hits,
        dx + 16,
        dy + 158,
        dw - 32,
        34,
        equipped ? `✓ 已装配至 F 键 (${ast.equippedSkills.length}/4) · 点击卸下` : `装配至底部 F 键槽位 (${ast.equippedSkills.length}/4)`,
        () => {
          const r = league.toggleV6EquippedSkill(skillId);
          if (r.ok) {
            SoundEngine.playClick();
            this.notice = r.equipped ? `已装配主动技【${sk.name}】` : `已卸下主动技【${sk.name}】`;
            actions.onSave();
          } else {
            SoundEngine.playWarning();
            this.notice = r.reason || '操作失败';
          }
        },
        { variant: equipped ? 'green' : 'primary', fontSize: 11.5 }
      );
    }

    drawText(ctx, 'A / B 互斥质变分支（解锁后可随时免费切换）', dx + 16, dy + 210, {
      size: 11.5,
      bold: true,
      color: THEME.GOLD_LIGHT,
    });

    ([['A', sk.branchA], ['B', sk.branchB]] as const).forEach(([ch, br], idx) => {
      const by = dy + 224 + idx * 78;
      const chosen = unlocked && curBranch === ch;
      drawRoundRect(ctx, dx + 16, by, dw - 32, 70, 8, chosen ? 'rgba(6, 78, 59, 0.45)' : THEME.BG_CARD, chosen ? THEME.GREEN : THEME.BORDER, chosen ? 1.6 : 1);
      drawText(ctx, `分支 ${ch} · ${br.label}`, dx + 26, by + 17, { size: 12, bold: true, color: chosen ? THEME.GREEN : THEME.TX1 });
      drawText(ctx, chosen ? '生效中 ✓' : unlocked ? '点击切换' : '解锁可用', dx + dw - 26, by + 17, {
        size: 11,
        color: chosen ? THEME.GREEN : THEME.TX3,
        align: 'right',
      });
      drawWrappedText(ctx, br.desc, dx + 26, by + 35, dw - 52, 15, { size: 11.5, color: THEME.TX2, maxLines: 2 });
      if (unlocked && !chosen) {
        hits.add(dx + 16, by, dw - 32, 70, () => {
          league.setV6SkillBranch(skillId, ch);
          SoundEngine.playClick();
          this.notice = `【${sk.name}】已切换为分支 ${ch}：${br.label}`;
          actions.onSave();
        });
      }
    });
    this.renderRelationNavSection(ctx, hits, league, 'skill', skillId, dx, dy + 390, dw);
  }

  private renderFusionInspector(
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

    drawBadge(ctx, dx + 16, dy + 12, 146, 20, `${SYSTEM_LABELS[f.system].name} × ${STYLE_LABELS[f.style].short}`, '#78350F', THEME.GOLD_LIGHT);
    const fusionArtImg = AssetLoader.get('v6_borrow_fusion');
    if (fusionArtImg && typeof ctx.drawImage === 'function') {
      ctx.save();
      ctx.translate(dx + dw - 46, dy + 56);
      ctx.rotate((-3 * Math.PI) / 180);
      ctx.drawImage(fusionArtImg, -23, -23, 46, 46);
      ctx.restore();
    }
    drawText(ctx, fitText(ctx, f.name, fusionArtImg ? dw - 100 : dw - 32, 18, true), dx + 16, dy + 48, { size: 18, bold: true, color: THEME.GOLD_LIGHT });
    drawText(
      ctx,
      fitText(
        ctx,
        unlocked
          ? '融合奇点已激活 · 规则级质变生效中'
          : prereq.ok
          ? '⚡ 星轨双原点已连通 · 可立即激活融合奇点'
          : `🔒 ${prereq.reason}`,
        fusionArtImg ? dw - 100 : dw - 32,
        11.5
      ),
      dx + 16,
      dy + 68,
      { size: 11.5, color: unlocked || prereq.ok ? THEME.GREEN : '#FBBF24' }
    );

    if (!unlocked) {
      const canBuy = prereq.ok && pt >= f.unlockCost;
      drawButton(
        ctx,
        hits,
        dx + 16,
        dy + 86,
        dw - 32,
        34,
        !prereq.ok ? '需先点亮两侧原点' : pt >= f.unlockCost ? `点亮融合奇点 (消耗 ${f.unlockCost}pt · 赠3TP王牌)` : `点数不足 (需要 ${f.unlockCost}pt)`,
        () => {
          ast.locked = true;
          const r = league.unlockV6Fusion(fusionId);
          if (r.ok) {
            SoundEngine.playGoalCheer();
            this.notice = `已点亮融合奇点【${f.name}】，同时解锁伴生 3TP 王牌手牌！`;
            actions.onSave();
          } else {
            SoundEngine.playWarning();
            this.notice = r.reason || '无法解锁';
          }
        },
        { variant: canBuy ? 'gold' : 'ghost', disabled: !canBuy, fontSize: 11.5 }
      );
    } else {
      drawBadge(ctx, dx + 16, dy + 86, dw - 32, 30, '融合奇点已激活 · 下方自由切换 A/B 规则分支 ✓', '#14532D', THEME.GREEN);
    }

    ([['A', f.branchA], ['B', f.branchB]] as const).forEach(([ch, br], idx) => {
      const by = dy + 126 + idx * 84;
      const chosen = unlocked && curBr === ch;
      drawRoundRect(ctx, dx + 16, by, dw - 32, 76, 8, chosen ? 'rgba(120, 53, 15, 0.36)' : THEME.BG_CARD, chosen ? THEME.GOLD_LIGHT : THEME.BORDER, chosen ? 1.6 : 1);
      drawText(ctx, `奇点分支 ${ch} · ${br.label}`, dx + 26, by + 16, { size: 12, bold: true, color: chosen ? THEME.GOLD_LIGHT : THEME.TX1 });
      drawText(ctx, chosen ? '生效中 ✓' : unlocked ? '点击切换' : '', dx + dw - 26, by + 16, {
        size: 11,
        color: chosen ? THEME.GREEN : THEME.TX3,
        align: 'right',
      });
      drawWrappedText(ctx, br.desc, dx + 26, by + 34, dw - 52, 15, { size: 11.5, color: THEME.TX2, maxLines: 2 });
      if (unlocked && !chosen) {
        hits.add(dx + 16, by, dw - 32, 76, () => {
          league.setV6FusionBranch(fusionId, ch);
          SoundEngine.playClick();
          this.notice = `奇点【${f.name}】切换至分支 ${ch}：${br.label}`;
          actions.onSave();
        });
      }
    });

    if (royalDir) {
      const ry = dy + 300;
      drawRoundRect(ctx, dx + 16, ry, dw - 32, 82, 8, 'rgba(30, 27, 75, 0.45)', '#A855F7');
      drawText(ctx, `👑 伴生王牌手牌（3 TP）：${royalDir.name}`, dx + 24, ry + 18, { size: 12, bold: true, color: '#E9D5FF' });
      drawText(ctx, fitText(ctx, `收益：${royalDir.benefitSummary}`, dw - 48, 11), dx + 24, ry + 36, { size: 11, color: THEME.GREEN });
      drawButton(ctx, hits, dx + 24, ry + 48, dw - 48, 26, '查看并装配此 3TP 王牌手牌 ▶', () => {
        this.selected = { kind: 'directive', id: royalDir.id };
      }, { variant: 'primary', fontSize: 11.5 });
    }
    this.renderRelationNavSection(ctx, hits, league, 'fusion', fusionId, dx, dy + 394, dw);
  }

  private renderSealInspector(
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
    const pt = league.getState().metaPointsTotal;
    const unlocked = ast.unlockedMasterySeals.includes(sealId);
    const prereq = canUnlockMasterySeal(ast, seal.style);
    const ult = V6_ACTIVE_SKILL_MAP[seal.activeSkillId];

    drawBadge(ctx, dx + 16, dy + 12, 116, 22, '宗师大节点 · 宗师印', '#78350F', THEME.GOLD_LIGHT);
    drawText(ctx, seal.name, dx + 16, dy + 52, { size: 19, bold: true, color: THEME.GOLD_LIGHT });
    drawWrappedText(ctx, seal.desc, dx + 16, dy + 78, dw - 32, 17, { size: 12, color: THEME.TX1, maxLines: 3 });

    drawRoundRect(ctx, dx + 16, dy + 140, dw - 32, 52, 8, THEME.BG_CARD, prereq.ok ? THEME.GREEN : THEME.BORDER);
    drawWrappedText(
      ctx,
      prereq.ok ? '✓ 前置 4 段充能已满，可随时点亮本流派宗师印！' : `前置要求：${prereq.reason}`,
      dx + 26,
      dy + 152,
      dw - 52,
      16,
      { size: 11.5, color: prereq.ok ? THEME.GREEN : '#FBBF24', maxLines: 2 }
    );

    if (!unlocked) {
      const canBuy = prereq.ok && pt >= seal.unlockCost;
      drawButton(ctx, hits, dx + 16, dy + 204, dw - 32, 38, `点亮宗师印 (消耗 ${seal.unlockCost}pt)`, () => {
        const r = league.unlockV6MasterySeal(sealId);
        if (r.ok) {
          SoundEngine.playGoalCheer();
          this.notice = `宗师印【${seal.name}】已点亮！同时解锁宗师终极主动技！`;
          actions.onSave();
        } else {
          this.notice = r.reason || '无法解锁';
        }
      }, { variant: canBuy ? 'gold' : 'ghost', disabled: !canBuy, fontSize: 12.5 });
    } else {
      drawBadge(ctx, dx + 16, dy + 204, dw - 32, 34, '宗师印已永久激活 ✓', '#14532D', THEME.GREEN);
    }

    if (ult) {
      drawRoundRect(ctx, dx + 16, dy + 256, dw - 32, 98, 8, 'rgba(12, 74, 110, 0.35)', '#38BDF8');
      drawText(ctx, `⚡ 伴生终极主动技：${ult.name}`, dx + 26, dy + 276, { size: 12.5, bold: true, color: '#7DD3FC' });
      drawWrappedText(ctx, `${ult.instantLabel} · ${ult.powerLabel}`, dx + 26, dy + 294, dw - 52, 15, { size: 11.5, color: THEME.TX1, maxLines: 2 });
      drawButton(ctx, hits, dx + 26, dy + 320, dw - 52, 26, '查看并装配此终极主动技 ▶', () => {
        this.selected = { kind: 'skill', id: ult.id };
      }, { variant: 'primary', fontSize: 11.5 });
    }
  }

  private renderCoreInspector(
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
    const pt = league.getState().metaPointsTotal;
    const chk = canUnlockCore(ast);
    const ult = V6_ACTIVE_SKILL_MAP['sk_ult_core'];

    drawBadge(ctx, dx + 16, dy + 12, 152, 22, '天赋圆心 · 终极核心', '#78350F', '#FEF08A');
    drawText(ctx, '★ 超级宗师 · 全攻全守', dx + 16, dy + 52, { size: 19, bold: true, color: '#FEF08A' });
    drawWrappedText(
      ctx,
      '单场前/中/后三区均打出过指令后触发【全攻全守交响】：全队四维 +10、失球率 -25% 持续至终场，并解锁圆心终极技《全军破限》！',
      dx + 16,
      dy + 78,
      dw - 32,
      17,
      { size: 11.5, color: THEME.TX1, maxLines: 3 }
    );

    drawRoundRect(ctx, dx + 16, dy + 140, dw - 32, 70, 8, THEME.BG_CARD, chk.ok ? THEME.GREEN : THEME.BORDER_GOLD);
    drawText(ctx, '双轨解锁条件（二选一，不强迫全修 6 流派）', dx + 26, dy + 158, { size: 11.5, bold: true, color: THEME.GOLD_LIGHT });
    drawWrappedText(ctx, chk.reason, dx + 26, dy + 176, dw - 52, 15, {
      size: 11.5,
      color: chk.ok ? THEME.GREEN : '#CBD5E1',
      maxLines: 2,
    });

    if (!ast.coreUnlocked) {
      const canBuy = chk.ok && pt >= 5;
      drawButton(ctx, hits, dx + 16, dy + 222, dw - 32, 38, '点亮圆心【★ 超级宗师】(消耗 5pt)', () => {
        const r = league.unlockV6Core();
        if (r.ok) {
          SoundEngine.playGoalCheer();
          this.notice = '圆心【★ 超级宗师 · 全攻全守】已觉醒！';
          actions.onSave();
        } else {
          this.notice = r.reason || '未满足条件';
        }
      }, { variant: canBuy ? 'gold' : 'ghost', disabled: !canBuy, fontSize: 12.5 });
    } else {
      drawBadge(ctx, dx + 16, dy + 222, dw - 32, 36, '★ 超级宗师已觉醒 · 全攻全守永久生效 ✓', '#78350F', '#FEF08A');
    }

    if (ult) {
      drawRoundRect(ctx, dx + 16, dy + 272, dw - 32, 90, 8, 'rgba(12, 74, 110, 0.35)', '#38BDF8');
      drawText(ctx, `⚡ 圆心终极技：${ult.name}`, dx + 26, dy + 292, { size: 12, bold: true, color: '#FEF08A' });
      drawWrappedText(ctx, ult.powerLabel, dx + 26, dy + 310, dw - 52, 15, { size: 11.5, color: THEME.TX1, maxLines: 2 });
      drawButton(ctx, hits, dx + 26, dy + 330, dw - 52, 24, '查看并装配圆心终极技 ▶', () => {
        this.selected = { kind: 'skill', id: ult.id };
      }, { variant: 'primary', fontSize: 11.5 });
    }
  }

  private renderDirectiveCatalog(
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
    const unlSet = new Set(ast.unlockedDirectives);
    const eqSet = new Set(ast.checkpointPools[this.activeCheckpoint] ?? []);
    drawText(ctx, `出战手牌选择 · 已激活 ${ast.unlockedDirectives.length} 张 (${eqSet.size}/4 上阵)`, dx + 16, dy + 22, {
      size: 13,
      bold: true,
      color: THEME.GOLD_LIGHT,
    });

    const filters: Array<['ALL' | TacticalStyle | 'formation' | 'fusion', string]> = [
      ['ALL', '全部'],
      ['tiki_taka', '传控'],
      ['gegenpress', '高压'],
      ['wing_play', '两翼'],
      ['counter', '反击'],
      ['park_bus', '铁桶'],
      ['balanced', '均衡'],
      ['formation', '阵型'],
      ['fusion', '王牌'],
    ];
    filters.forEach(([fk, fl], idx) => {
      const col = idx % 5;
      const row = Math.floor(idx / 5);
      drawButton(ctx, hits, dx + 16 + col * 76, dy + 42 + row * 26, 70, 22, fl, () => {
        this.catalogFilterStyle = fk;
        this.catalogPage = 0;
      }, { active: this.catalogFilterStyle === fk, fontSize: 11.5 });
    });

    const list: V6DirectiveDef[] = V6_DIRECTIVES.filter(d => {
      if (this.catalogFilterStyle === 'ALL') return true;
      if (this.catalogFilterStyle === 'formation') return d.source === 'formation';
      if (this.catalogFilterStyle === 'fusion') return d.source === 'fusion';
      return d.style === this.catalogFilterStyle;
    }).sort((a, b) => Number(eqSet.has(b.id)) - Number(eqSet.has(a.id)) || Number(unlSet.has(b.id)) - Number(unlSet.has(a.id)));

    const pageSize = 6;
    const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
    if (this.catalogPage >= totalPages) this.catalogPage = totalPages - 1;
    const slice = list.slice(this.catalogPage * pageSize, (this.catalogPage + 1) * pageSize);

    slice.forEach((d, idx) => {
      const ry = dy + 100 + idx * 59;
      const isUnl = unlSet.has(d.id);
      const isEq = eqSet.has(d.id);
      drawRoundRect(ctx, dx + 16, ry, dw - 32, 53, 7, isEq ? 'rgba(20,83,45,0.34)' : THEME.BG_CARD, isEq ? THEME.GREEN : isUnl ? ZONE_COLOR[d.zone] : THEME.BORDER);
      const dImg = AssetLoader.get(getDirectiveAssetId({ source: d.source, style: d.style, system: d.defenseSystem, tendency: d.tendency, zone: d.zone }));
      if (dImg && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(dx + 22, ry + 9, 34, 34, 4);
        ctx.clip();
        if (!isUnl) ctx.globalAlpha = 0.45;
        ctx.drawImage(dImg, dx + 22, ry + 9, 34, 34);
        ctx.restore();
      }
      const textX = dImg ? dx + 62 : dx + 24;
      drawBadge(ctx, textX, ry + 7, 42, 16, `${ZONE_LABEL[d.zone]}·${d.tendency === 'ATK' ? '攻' : '守'}`, '#0F172A', ZONE_COLOR[d.zone]);
      drawBadge(ctx, textX + 46, ry + 7, 32, 16, `${d.tpCost}TP`, '#78350F', THEME.GOLD_LIGHT);
      drawText(ctx, fitText(ctx, d.name, 130, 11.5, true), textX + 82, ry + 15, { size: 11.5, bold: true, color: isUnl ? THEME.TX1 : THEME.TX3 });
      drawText(ctx, fitText(ctx, d.benefitSummary, dw - 140, 10.5), textX, ry + 36, { size: 10.5, color: THEME.TX2 });

      if (isUnl) {
        drawButton(ctx, hits, dx + dw - 90, ry + 12, 68, 28, isEq ? '✓ 已上阵' : '+ 上阵', () => {
          const r = league.toggleV6CheckpointCard(this.activeCheckpoint, d.id);
          if (r.ok) {
            SoundEngine.playClick();
            this.notice = r.equipped ? `已将【${d.name}】编入出战手牌` : `已从出战手牌移出【${d.name}】`;
            onSave();
          } else {
            SoundEngine.playWarning();
            this.notice = r.reason || '操作失败';
          }
        }, { variant: isEq ? 'green' : 'primary', fontSize: 10.5 });
      } else {
        drawText(ctx, '星盘未激活', dx + dw - 24, ry + 18, { size: 10, color: THEME.TX3, align: 'right' });
      }
      hits.add(dx + 16, ry, dw - 110, 53, () => {
        SoundEngine.playClick();
        this.selected = { kind: 'directive', id: d.id };
      });
    });

    drawButton(ctx, hits, dx + 16, dy + dh - 34, 76, 24, '上一页', () => {
      this.catalogPage = Math.max(0, this.catalogPage - 1);
    }, { disabled: this.catalogPage === 0, fontSize: 11.5 });
    drawText(ctx, `${this.catalogPage + 1} / ${totalPages} (共${list.length}张)`, dx + dw / 2, dy + dh - 22, {
      size: 11.5,
      color: THEME.TX2,
      align: 'center',
    });
    drawButton(ctx, hits, dx + dw - 92, dy + dh - 34, 76, 24, '下一页', () => {
      this.catalogPage = Math.min(totalPages - 1, this.catalogPage + 1);
    }, { disabled: this.catalogPage >= totalPages - 1, fontSize: 11.5 });
  }

  private renderSkillCatalog(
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
    const unlSet = new Set(ast.unlockedSkills);
    const eqSet = new Set(ast.equippedSkills);
    drawText(ctx, `F1~F4 主动技上阵 (${ast.unlockedSkills.length}个已激活 · ${ast.equippedSkills.length}/4 上阵)`, dx + 16, dy + 22, {
      size: 13,
      bold: true,
      color: '#38BDF8',
    });

    const list = [...V6_ACTIVE_SKILLS].sort((a, b) => Number(eqSet.has(b.id)) - Number(eqSet.has(a.id)) || Number(unlSet.has(b.id)) - Number(unlSet.has(a.id)));
    const pageSize = 7;
    const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
    if (this.catalogPage >= totalPages) this.catalogPage = totalPages - 1;
    const slice = list.slice(this.catalogPage * pageSize, (this.catalogPage + 1) * pageSize);

    slice.forEach((sk, idx) => {
      const ry = dy + 46 + idx * 59;
      const isUnl = unlSet.has(sk.id);
      const isEq = eqSet.has(sk.id);
      const eqSlot = ast.equippedSkills.indexOf(sk.id);
      drawRoundRect(ctx, dx + 16, ry, dw - 32, 53, 7, isEq ? 'rgba(12, 74, 110, 0.45)' : THEME.BG_CARD, isEq ? '#4ADE80' : isUnl ? '#38BDF8' : THEME.BORDER);
      const skImg = AssetLoader.get(getSkillAssetId(sk.id, sk.style, sk.tendency));
      if (skImg && typeof ctx.drawImage === 'function') {
        ctx.save();
        if (!isUnl) ctx.globalAlpha = 0.42;
        ctx.drawImage(skImg, dx + 22, ry + 10, 32, 32);
        ctx.restore();
      }
      const textX = skImg ? dx + 60 : dx + 24;
      drawText(ctx, sk.name, textX, ry + 15, { size: 11.5, bold: true, color: isEq ? '#4ADE80' : isUnl ? '#7DD3FC' : THEME.TX3 });
      drawText(ctx, fitText(ctx, `${sk.situationLabel} · CD ${sk.cooldownMinutes}'`, dw - 150, 10.5), textX, ry + 36, {
        size: 10.5,
        color: THEME.TX2,
      });
      if (isUnl) {
        drawButton(ctx, hits, dx + dw - 94, ry + 12, 72, 28, isEq ? `✓ F${eqSlot + 1}卸下` : '+ 装入F键', () => {
          const r = league.toggleV6EquippedSkill(sk.id);
          if (r.ok) {
            SoundEngine.playClick();
            this.notice = r.equipped ? `已装配主动技【${sk.name}】` : `已卸下主动技【${sk.name}】`;
            onSave();
          } else {
            SoundEngine.playWarning();
            this.notice = r.reason || '操作失败';
          }
        }, { variant: isEq ? 'green' : 'primary', fontSize: 10.5 });
      } else {
        drawText(ctx, '星盘未激活', dx + dw - 24, ry + 18, { size: 10, color: THEME.TX3, align: 'right' });
      }
      hits.add(dx + 16, ry, dw - 114, 53, () => {
        SoundEngine.playClick();
        this.selected = { kind: 'skill', id: sk.id };
      });
    });

    drawButton(ctx, hits, dx + 16, dy + dh - 34, 76, 24, '上一页', () => {
      this.catalogPage = Math.max(0, this.catalogPage - 1);
    }, { disabled: this.catalogPage === 0, fontSize: 11.5 });
    drawText(ctx, `${this.catalogPage + 1} / ${totalPages} (共${list.length}个)`, dx + dw / 2, dy + dh - 22, {
      size: 11.5,
      color: THEME.TX2,
      align: 'center',
    });
    drawButton(ctx, hits, dx + dw - 92, dy + dh - 34, 76, 24, '下一页', () => {
      this.catalogPage = Math.min(totalPages - 1, this.catalogPage + 1);
    }, { disabled: this.catalogPage >= totalPages - 1, fontSize: 11.5 });
  }
}
