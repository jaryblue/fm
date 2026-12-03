/**
 * 页面 3：PITCH PRINT 物理战术室（Tactical Room）
 * - 顶部战术控制条：Tab 切换 + 含流派徽章的阵型胶囊 + 下轮对手球探便利贴 + 文件夹式预案标签
 * - 左主舞台：胡桃木黄铜铆钉磁力战术板 + 实时粉笔战术意图层（防线高度/逼抢区/边路箭头/传控三角）+ 磁贴首发
 * - 右辅助区：黄铜夹头教练替补名册夹板（深松降噪卡面，视觉重心留给球场）
 * - 指令与绝技工坊：90分钟比赛脚本时间轴 + 嵌入式木托圣物架 + 检视台高清漫画/贴纸原画
 */

import { FORMATION_SYSTEMS, FORMATIONS, getDefenseSystem, gridToPitch, ROLE_DUTY_OPTIONS } from '../../../engine/src/formations';
import {
  DefenseSystem,
  FormationName,
  PITCH,
  TACTICAL_PRESETS,
  TacticalStyle,
} from '../../../engine/src/types';
import { WEATHER_INFO } from '../../../core/src/Chronicles';
import { isCJKLocale, t, tAttrShort, tStyleName } from '../../../core/src/i18n';
import { LeagueManager } from '../../../core/src/LeagueManager';
import { getClubDisplayName, getPlayerDisplayName } from '../../../core/src/regions';
import { DraftPlayer } from '../../../core/src/types';
import { ArtAssetId, AssetLoader, drawTraitBadge, getDirectiveAssetId, getRelicAssetId, getSkillAssetId } from '../AssetLoader';
import { computeStyleFitScore } from '../../../core/src/PlayerPool';
import {
  drawBadge,
  drawBroadcastHeader,
  drawButton,
  drawMiniBar,
  drawNavRail,
  drawPrintCard,
  drawRoundRect,
  drawStamp,
  drawStatMicro,
  drawStrikeTextSegments,
  drawText,
  drawWrappedText,
  fitText,
  getHalftonePattern,
  HitRegistry,
  NavRailTab,
  tierColor,
} from '../CanvasKit';
import { drawClubCrest } from '../ClubVisuals';
import {
  getAligned12OClock,
  getCrossStyleAllowance,
  getDirectiveRiskDisplaySegments,
  isDirectiveAllowedInExclusiveSlots,
  isSkillAllowedInExclusiveSlots,
  STYLE_LABELS,
  V6_ACTIVE_SKILL_MAP,
  V6_DIRECTIVE_ENCHANTS,
  V6_DIRECTIVE_MAP,
  getRelicDescAtLevel,
  getRelicLevel,
  V6_FUSION_MAP,
  V6_RELICS,
  V6_SEGMENTS,
  type V6CheckpointKey,
  type V6DirectiveDef,
} from '../../../core/src/v6';
import { drawPlayerAvatar } from '../AvatarRenderer';
import { easeOutBack, easeOutCubic } from '../Motion';
import { SoundEngine } from '../SoundEngine';
import { RENDER_METRICS, THEME, VIEWPORT } from '../Theme';
import { TutorialAnchors } from '../TutorialOverlay';
import { drawIcon } from '../VectorIcons';

const SYS_LIST: DefenseSystem[] = ['4-back', '3-back', '5-back'];
const STYLE_LIST: TacticalStyle[] = ['tiki_taka', 'gegenpress', 'balanced', 'wing_play', 'counter', 'park_bus'];

const STYLE_ICON_ART: Record<TacticalStyle, ArtAssetId> = {
  tiki_taka: 'icon_style_tiki',
  gegenpress: 'icon_style_press',
  wing_play: 'icon_style_wing',
  counter: 'icon_style_counter',
  park_bus: 'icon_style_bus',
  balanced: 'icon_style_balanced',
};

const SYS_ICON_ART: Record<DefenseSystem, ArtAssetId> = {
  '4-back': 'icon_sys_4back',
  '3-back': 'icon_sys_3back',
  '5-back': 'icon_sys_5back',
};

export class TacticsScreen {
  private mainTab: 'pitch' | 'loadout' = 'pitch';
  private loadoutSeg: V6CheckpointKey = 's1';
  private libMode: 'directives' | 'skills' = 'directives';
  private zoneFilter: 'ALL' | 'ATT' | 'MID' | 'DEF' = 'ALL';
  private tendFilter: 'ALL' | 'ATK' | 'DEF' = 'ALL';
  private libPage = 0;
  private inspectDirectiveId: string | null = null;
  private inspectSkillId: string | null = null;
  private selectedRelicId: string | null = null;
  private loadoutToast = '';

  private selectedStarterIdx: number | null = null;
  private benchFilter: 'ALL' | 'GK' | 'DEF' | 'MID' | 'ATT' = 'ALL';
  private benchPage = 0;
  private activeSysTab: DefenseSystem | null = null;
  private styleModalOpen = false;
  private presetModalOpen = false;
  private scoutPopoverOpen = false;
  private presetNotice = '';
  private swapRipple: { x: number; y: number; startMs: number } | null = null;
  private snapAnim: { slotIdx: number; fromX: number; fromY: number; startMs: number } | null = null;
  private mismatchShake: { slotIdx: number; startMs: number } | null = null;
  private enterElapsed = 0.85;
  private readonly enterDuration = 0.85;
  private pitchCacheCanvas: HTMLCanvasElement | null = null;
  private pitchCacheKey = '';
  private introSnapshotCanvas: HTMLCanvasElement | null = null;
  private introSnapshotKey = '';

  private starterBoxes: Array<{ idx: number; x: number; y: number; w: number; h: number; cx: number; cy: number; playerId: string; blocked: boolean }> = [];
  private benchBoxes: Array<{ x: number; y: number; w: number; h: number; player: DraftPlayer; blocked: boolean }> = [];
  private popoverBox: { x: number; y: number; w: number; h: number } | null = null;
  private pitchGridMeta: { pitchX: number; pitchY: number; pitchW: number; pitchH: number; cellW: number; cellH: number } | null = null;
  private dragCandidate: {
    kind: 'starter' | 'bench';
    starterIdx?: number;
    player: DraftPlayer;
    startX: number;
    startY: number;
    x: number;
    y: number;
    active: boolean;
  } | null = null;
  private activeLeagueRef: LeagueManager | null = null;
  private activeSaveCb: (() => void) | null = null;
  private activeInspectCb: ((p: DraftPlayer) => void) | null = null;

  public setMainTab(tab: 'pitch' | 'loadout'): void {
    this.mainTab = tab;
  }

  public resetEnterAnim(): void {
    this.enterElapsed = 0;
    this.introSnapshotCanvas = null;
    this.introSnapshotKey = '';
  }

  public hasActiveCameraIntro(): boolean {
    return !!(AssetLoader.get('bg_tactics_room') && this.enterElapsed < this.enterDuration);
  }

  public isAnimating(): boolean {
    return (
      this.enterElapsed < this.enterDuration ||
      this.swapRipple !== null ||
      this.snapAnim !== null ||
      this.mismatchShake !== null
    );
  }

  public update(dtSec: number): void {
    if (this.enterElapsed < this.enterDuration) {
      const clampedDt = Math.min(0.04, Math.max(0.001, dtSec));
      this.enterElapsed = Math.min(this.enterDuration, this.enterElapsed + clampedDt);
    }
  }

  public handleEscape(): boolean {
    if (this.enterElapsed < this.enterDuration) {
      this.enterElapsed = this.enterDuration;
      return true;
    }
    if (this.dragCandidate) {
      this.dragCandidate = null;
      return true;
    }
    if (this.styleModalOpen) {
      this.styleModalOpen = false;
      return true;
    }
    if (this.presetModalOpen) {
      this.presetModalOpen = false;
      return true;
    }
    if (this.scoutPopoverOpen) {
      this.scoutPopoverOpen = false;
      return true;
    }
    if (this.selectedStarterIdx !== null) {
      this.selectedStarterIdx = null;
      return true;
    }
    return false;
  }

  public onPointerDown(x: number, y: number): void {
    if (this.enterElapsed < this.enterDuration * 0.85) {
      this.enterElapsed = this.enterDuration;
      return;
    }
    if (this.mainTab !== 'pitch' || this.styleModalOpen || this.presetModalOpen || this.scoutPopoverOpen) return;
    if (this.popoverBox && x >= this.popoverBox.x && x <= this.popoverBox.x + this.popoverBox.w && y >= this.popoverBox.y && y <= this.popoverBox.y + this.popoverBox.h) {
      return;
    }
    for (const sb of this.starterBoxes) {
      if (x >= sb.x && x <= sb.x + sb.w && y >= sb.y && y <= sb.y + sb.h) {
        const p = this.activeLeagueRef?.getUserClub().squad.find(q => q.id === sb.playerId);
        if (p) {
          this.dragCandidate = { kind: 'starter', starterIdx: sb.idx, player: p, startX: x, startY: y, x, y, active: false };
        }
        return;
      }
    }
    for (const bb of this.benchBoxes) {
      if (x >= bb.x && x <= bb.x + bb.w && y >= bb.y && y <= bb.y + bb.h) {
        if (bb.blocked) {
          SoundEngine.playWarning();
          return;
        }
        this.dragCandidate = { kind: 'bench', player: bb.player, startX: x, startY: y, x, y, active: false };
        return;
      }
    }
  }

  public onPointerMove(x: number, y: number): void {
    if (!this.dragCandidate) return;
    this.dragCandidate.x = x;
    this.dragCandidate.y = y;
    if (!this.dragCandidate.active && Math.hypot(x - this.dragCandidate.startX, y - this.dragCandidate.startY) >= 8) {
      this.dragCandidate.active = true;
      this.selectedStarterIdx = null;
    }
  }

  public onPointerUp(x: number, y: number): void {
    const drag = this.dragCandidate;
    this.dragCandidate = null;
    if (!drag) return;
    const league = this.activeLeagueRef;
    const onSave = this.activeSaveCb;
    const onInspect = this.activeInspectCb;
    if (!league || !onSave) return;

    if (!drag.active) {
      SoundEngine.playClick();
      if (drag.kind === 'bench') {
        this.selectedStarterIdx = null;
        onInspect?.(drag.player);
      } else if (drag.starterIdx !== undefined) {
        this.selectedStarterIdx = this.selectedStarterIdx === drag.starterIdx ? null : drag.starterIdx;
      }
      return;
    }

    const testPts: Array<[number, number]> = [[x, y], [x, y - 36]];
    for (const [tx, ty] of testPts) {
      for (const sb of this.starterBoxes) {
        if (tx >= sb.x && tx <= sb.x + sb.w && ty >= sb.y && ty <= sb.y + sb.h) {
          if (sb.blocked && drag.kind === 'bench') {
            SoundEngine.playWarning();
            return;
          }
          if (drag.kind === 'bench') {
            SoundEngine.playClick();
            this.swapStarterWithPlayer(league, sb.idx, drag.player.id, onSave, { x: sb.cx, y: sb.cy }, { fromX: x, fromY: y - 36 });
            return;
          }
          if (drag.kind === 'starter' && drag.starterIdx !== undefined && drag.starterIdx !== sb.idx) {
            SoundEngine.playClick();
            this.swapStarterWithPlayer(league, drag.starterIdx, sb.playerId, onSave, { x: sb.cx, y: sb.cy }, { fromX: x, fromY: y - 36 });
            return;
          }
        }
      }
    }

    if (drag.kind === 'starter' && (drag.starterIdx ?? 0) > 0 && this.pitchGridMeta) {
      const gm = this.pitchGridMeta;
      if (x >= gm.pitchX && x <= gm.pitchX + gm.pitchW && y >= gm.pitchY && y <= gm.pitchY + gm.pitchH) {
        const normY = Math.max(0, Math.min(1, (x - (gm.pitchX + 8)) / (gm.pitchW - 16)));
        const normX = Math.max(0, Math.min(1, 1 - (y - (gm.pitchY + 34)) / (gm.pitchH - 68)));
        const baseX = 5 + normX * 73;
        const baseY = normY * PITCH.WIDTH;
        let bestC = 0, bestR = 0, bestD = Infinity;
        for (let c = 0; c < 5; c++) {
          for (let r = 0; r < 6; r++) {
            const gp = gridToPitch(c, r);
            const d = Math.hypot(gp.baseX - baseX, gp.baseY - baseY);
            if (d < bestD) { bestD = d; bestC = c; bestR = r; }
          }
        }
        const snappedGp = gridToPitch(bestC, bestR);
        const targetX = gm.pitchX + 8 + Math.max(0, Math.min(1, snappedGp.baseY / PITCH.WIDTH)) * (gm.pitchW - 16);
        const targetY = gm.pitchY + 34 + (1 - Math.max(0, Math.min(1, (snappedGp.baseX - 5) / 73))) * (gm.pitchH - 68);
        const now = performance.now();
        this.snapAnim = { slotIdx: drag.starterIdx!, fromX: x, fromY: y - 36, startMs: now };
        this.swapRipple = { x: targetX, y: targetY, startMs: now };
        SoundEngine.playClick();
        league.setClubGridSlot(drag.starterIdx!, bestC, bestR);
        onSave();
      }
    }
  }

  public onWheel(deltaY: number): boolean {
    if (this.presetModalOpen || this.styleModalOpen || this.scoutPopoverOpen) return false;
    const step = deltaY > 0 ? 1 : -1;
    if (this.mainTab === 'loadout') {
      this.libPage = Math.max(0, this.libPage + step);
      return true;
    }
    const next = Math.max(0, Math.min(2, this.benchPage + step));
    if (next !== this.benchPage) {
      this.benchPage = next;
      return true;
    }
    return false;
  }

  private swapStarterWithPlayer(
    league: LeagueManager,
    starterIdx: number,
    targetPlayerId: string,
    onSave: () => void,
    ripplePos?: { x: number; y: number },
    snapFrom?: { fromX: number; fromY: number }
  ): void {
    const club = league.getUserClub();
    const target = club.squad.find(p => p.id === targetPlayerId);
    if (target && ((target.suspendedRounds ?? 0) > 0 || (target.injuredRounds ?? 0) > 0)) return;
    const next = [...club.starterIds];
    const existingIdx = next.indexOf(targetPlayerId);
    const landedSlotIdx = existingIdx >= 0 ? existingIdx : starterIdx;
    const landedPlayerId = existingIdx >= 0 ? club.starterIds[starterIdx] : targetPlayerId;
    if (existingIdx >= 0) {
      const tmp = next[starterIdx];
      next[starterIdx] = next[existingIdx];
      next[existingIdx] = tmp;
    } else {
      next[starterIdx] = targetPlayerId;
    }
    const now = performance.now();
    if (ripplePos) {
      this.swapRipple = { x: ripplePos.x, y: ripplePos.y, startMs: now };
    }
    if (snapFrom) {
      this.snapAnim = { slotIdx: landedSlotIdx, fromX: snapFrom.fromX, fromY: snapFrom.fromY, startMs: now };
    }
    const landedPlayer = club.squad.find(p => p.id === landedPlayerId);
    const landedSlot = FORMATIONS[club.formation]?.[landedSlotIdx];
    if (landedPlayer && landedSlot) {
      const lineOf = (r: string) =>
        r === 'GK' ? 'GK' :
        ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(r) ? 'DEF' :
        ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(r) ? 'MID' : 'ATT';
      const exact = landedPlayer.role === landedSlot.role;
      const sec = !exact && (landedPlayer.secondaryRoles?.includes(landedSlot.role) ?? false);
      const fit = exact || sec || (lineOf(landedPlayer.role) === lineOf(landedSlot.role) && (landedSlot.role !== 'GK' || landedPlayer.role === 'GK'));
      if (!fit) {
        this.mismatchShake = { slotIdx: landedSlotIdx, startMs: now };
      }
    }
    league.updateUserTactics(club.formation, club.style, next);
    league.markTutorialStep('tactics');
    this.selectedStarterIdx = null;
    onSave();
  }

  private getLineRatings(league: LeagueManager): { att: number; mid: number; def: number } {
    const club = league.getUserClub();
    const squadMap = new Map(club.squad.map(p => [p.id, p]));
    const slotsForRating = FORMATIONS[club.formation];
    const lineSums = { def: [] as number[], mid: [] as number[], att: [] as number[] };
    slotsForRating.forEach((sl, idx) => {
      const pl = squadMap.get(club.starterIds[idx]);
      if (!pl) return;
      if (sl.role === 'GK' || ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(sl.role)) lineSums.def.push(pl.ca);
      else if (['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(sl.role)) lineSums.mid.push(pl.ca);
      else lineSums.att.push(pl.ca);
    });
    const avg = (arr: number[]) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0);
    return { att: avg(lineSums.att), mid: avg(lineSums.mid), def: avg(lineSums.def) };
  }

  /**
   * 物理磁力战术板外框：胡桃木边框 + 内黄铜细线 + 四角黄铜铆钉 + 底部粉笔槽
   */
  private drawMagneticBoardFrame(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    tiltRem = 0
  ): void {
    ctx.save();
    // 镜头俯仰过渡时的 3D 胡桃木前缘厚度（从正面斜视 20px 随俯瞰到位平滑收至 0）
    const lipH = Math.round(tiltRem * 20);
    // 硬底影
    drawRoundRect(ctx, x + 5, y + 5 + lipH, w, h, 10, THEME.HARD_SHADOW);
    if (lipH > 1) {
      drawRoundRect(ctx, x, y + h - 10, w, 10 + lipH, 8, '#1B110B', THEME.INK_LINE, 2);
      ctx.fillStyle = 'rgba(216, 168, 66, 0.24)';
      ctx.fillRect(x + 14, y + h + Math.max(0, lipH - 5), w - 28, 2);
    }
    // 外层胡桃木框架
    drawRoundRect(ctx, x, y, w, h, 10, '#2B1D14', THEME.INK_LINE, 2.5);
    // 木框内斜高光边
    drawRoundRect(ctx, x + 5, y + 5, w - 10, h - 10, 7, '#11251D', '#5A3D29', 1.6);
    // 内细黄铜嵌线
    drawRoundRect(ctx, x + 8, y + 8, w - 16, h - 16, 5, undefined, 'rgba(216, 168, 66, 0.38)', 1);

    // 四角黄铜角码铆钉
    const corners: Array<[number, number]> = [
      [x + 12, y + 12],
      [x + w - 12, y + 12],
      [x + 12, y + h - 12],
      [x + w - 12, y + h - 12],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillStyle = THEME.BRASS;
      ctx.beginPath();
      ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = THEME.INK_LINE;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.arc(cx - 1, cy - 1, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // 底部金属粉笔槽 + 迷你粉笔与板擦装饰
    const trayX = x + Math.round(w * 0.24);
    const trayW = Math.round(w * 0.52);
    const trayY = y + h - 8;
    drawRoundRect(ctx, trayX, trayY, trayW, 8, 3, '#4A3324', THEME.INK_LINE, 1.5);
    // 小白粉笔
    drawRoundRect(ctx, trayX + 18, trayY - 3, 28, 5, 2, THEME.PAPER_CREAM, THEME.INK_LINE, 1);
    drawRoundRect(ctx, trayX + 52, trayY - 3, 18, 5, 2, '#FDE68A', THEME.INK_LINE, 1);
    // 小木板擦
    drawRoundRect(ctx, trayX + trayW - 58, trayY - 5, 40, 7, 2, '#7C4A2D', THEME.INK_LINE, 1.2);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(trayX + trayW - 56, trayY - 1, 36, 2);
    ctx.restore();
  }

  /**
   * 球场实时粉笔战术意图层：随 club.style 动态绘制防线高度虚线与流派手绘箭头/压迫区
   */
  private drawTacticalChalkOverlay(
    ctx: CanvasRenderingContext2D,
    pitchX: number,
    pitchY: number,
    pitchW: number,
    pitchH: number,
    style: TacticalStyle,
    compact = false
  ): void {
    const preset = TACTICAL_PRESETS[style];
    const cx = pitchX + pitchW / 2;
    const cy = pitchY + pitchH / 2;

    const drawChalkArrow = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      ctrlX?: number,
      ctrlY?: number,
      color = 'rgba(244, 239, 228, 0.30)',
      dashed = true
    ) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = compact ? 1.5 : 2.2;
      ctx.lineCap = 'round';
      if (dashed) ctx.setLineDash(compact ? [4, 3] : [7, 5]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      if (ctrlX !== undefined && ctrlY !== undefined) {
        ctx.quadraticCurveTo(ctrlX, ctrlY, x2, y2);
      } else {
        ctx.lineTo(x2, y2);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // 开放式粉笔箭头
      const tx = ctrlX !== undefined ? x2 - ctrlX : x2 - x1;
      const ty = ctrlY !== undefined ? y2 - ctrlY : y2 - y1;
      const ang = Math.atan2(ty, tx);
      const headLen = compact ? 6 : 9;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - headLen * Math.cos(ang - 0.5), y2 - headLen * Math.sin(ang - 0.5));
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - headLen * Math.cos(ang + 0.5), y2 - headLen * Math.sin(ang + 0.5));
      ctx.stroke();
      ctx.restore();
    };

    ctx.save();
    // 1. 实时防线高度虚线（根据 lineHeight -8..+8 映射在己方半场至中圈）
    const lineRatio = Math.max(0, Math.min(1, (preset.lineHeight + 8) / 16));
    const defLineY = pitchY + pitchH * (0.80 - lineRatio * 0.24);
    ctx.strokeStyle = 'rgba(216, 168, 66, 0.44)';
    ctx.lineWidth = compact ? 1.2 : 1.6;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(pitchX + 10, defLineY);
    ctx.lineTo(pitchX + pitchW - 10, defLineY);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!compact) {
      const lineTag = preset.lineHeight >= 4 ? t('tactics.line_high', { h: preset.lineHeight }) : preset.lineHeight <= -4 ? t('tactics.line_low', { h: preset.lineHeight }) : t('tactics.line_mid');
      drawText(ctx, lineTag, pitchX + pitchW - 12, defLineY - 9, {
        size: 12,
        bold: true,
        color: 'rgba(244, 239, 228, 0.58)',
        align: 'right',
        rawSize: true,
      });
    }

    // 2. 六大流派专属粉笔战术符号
    if (style === 'tiki_taka') {
      // 中场三角传控网络
      const rX = pitchW * 0.19;
      const rY = pitchH * 0.13;
      const pTop = { x: cx, y: cy - rY * 1.1 };
      const pL = { x: cx - rX, y: cy + rY * 0.55 };
      const pR = { x: cx + rX, y: cy + rY * 0.55 };
      ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.beginPath();
      ctx.moveTo(pTop.x, pTop.y);
      ctx.lineTo(pL.x, pL.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.closePath();
      ctx.fill();
      drawChalkArrow(pL.x, pL.y, pTop.x - 4, pTop.y + 6, cx - rX * 0.72, cy - rY * 0.4, 'rgba(125, 211, 252, 0.36)');
      drawChalkArrow(pTop.x + 4, pTop.y + 6, pR.x, pR.y, cx + rX * 0.72, cy - rY * 0.4, 'rgba(125, 211, 252, 0.36)');
      drawChalkArrow(pR.x - 6, pR.y + 4, pL.x + 6, pL.y + 4, cx, cy + rY * 0.95, 'rgba(125, 211, 252, 0.34)');
    } else if (style === 'gegenpress') {
      // 前场斜纹压迫热区 + 3 支高位上抢箭头
      const zoneY = pitchY + pitchH * 0.11;
      const zoneH = pitchH * 0.23;
      ctx.fillStyle = 'rgba(224, 58, 46, 0.10)';
      ctx.fillRect(pitchX + 12, zoneY, pitchW - 24, zoneH);
      ctx.strokeStyle = 'rgba(252, 165, 165, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      const step = compact ? 14 : 20;
      for (let hx = pitchX + 12; hx < pitchX + pitchW - 12; hx += step) {
        ctx.moveTo(hx, zoneY + zoneH);
        ctx.lineTo(Math.min(pitchX + pitchW - 12, hx + zoneH * 0.45), zoneY);
      }
      ctx.stroke();
      for (const offset of [-0.26, 0, 0.26]) {
        const ax = cx + pitchW * offset;
        drawChalkArrow(ax, cy + pitchH * 0.04, ax, zoneY + 10, undefined, undefined, 'rgba(252, 165, 165, 0.40)');
      }
    } else if (style === 'wing_play') {
      // 左右边路走廊通道 + 下底内切弧线箭头
      const laneW = pitchW * 0.17;
      ctx.fillStyle = 'rgba(200, 242, 48, 0.07)';
      ctx.fillRect(pitchX + 6, pitchY + pitchH * 0.12, laneW, pitchH * 0.66);
      ctx.fillRect(pitchX + pitchW - 6 - laneW, pitchY + pitchH * 0.12, laneW, pitchH * 0.66);
      drawChalkArrow(
        pitchX + laneW * 0.6,
        pitchY + pitchH * 0.66,
        cx - pitchW * 0.12,
        pitchY + pitchH * 0.16,
        pitchX + laneW * 0.3,
        pitchY + pitchH * 0.24,
        'rgba(200, 242, 48, 0.38)'
      );
      drawChalkArrow(
        pitchX + pitchW - laneW * 0.6,
        pitchY + pitchH * 0.66,
        cx + pitchW * 0.12,
        pitchY + pitchH * 0.16,
        pitchX + pitchW - laneW * 0.3,
        pitchY + pitchH * 0.24,
        'rgba(200, 242, 48, 0.38)'
      );
    } else if (style === 'counter') {
      // 后场深收弧线 + 两支长传直塞穿透箭头
      ctx.strokeStyle = 'rgba(216, 168, 66, 0.34)';
      ctx.lineWidth = compact ? 1.4 : 2;
      ctx.beginPath();
      ctx.arc(cx, pitchY + pitchH * 0.88, pitchW * 0.28, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      drawChalkArrow(
        cx - pitchW * 0.08,
        pitchY + pitchH * 0.68,
        cx - pitchW * 0.22,
        pitchY + pitchH * 0.17,
        cx - pitchW * 0.24,
        cy,
        'rgba(253, 224, 71, 0.40)'
      );
      drawChalkArrow(
        cx + pitchW * 0.08,
        pitchY + pitchH * 0.68,
        cx + pitchW * 0.22,
        pitchY + pitchH * 0.17,
        cx + pitchW * 0.24,
        cy,
        'rgba(253, 224, 71, 0.40)'
      );
    } else if (style === 'park_bus') {
      // 禁区前沿双层铁桶弧线盾
      ctx.strokeStyle = 'rgba(244, 239, 228, 0.36)';
      ctx.lineWidth = compact ? 1.6 : 2.4;
      ctx.beginPath();
      ctx.arc(cx, pitchY + pitchH * 0.94, pitchW * 0.30, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(cx, pitchY + pitchH * 0.94, pitchW * 0.40, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // 均衡阵地：中轴脊柱垂直虚线 + 双向调度弧
      drawChalkArrow(cx, pitchY + pitchH * 0.72, cx, pitchY + pitchH * 0.22, undefined, undefined, 'rgba(244, 239, 228, 0.26)');
    }
    ctx.restore();
  }

  /**
   * 迷你磁力阵型实时预览板（用于阵型与风格配置弹窗）
   */
  private drawMiniPitchPreview(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    formation: FormationName,
    style: TacticalStyle
  ): void {
    ctx.save();
    drawRoundRect(ctx, x, y, w, h, 6, '#2B1D14', THEME.INK_LINE, 2);
    const px = x + 6;
    const py = y + 6;
    const pw = w - 12;
    const ph = h - 12;
    const stripeH = ph / 6;
    for (let si = 0; si < 6; si++) {
      ctx.fillStyle = si % 2 === 0 ? THEME.BG_PITCH : THEME.BG_PITCH_ALT;
      ctx.fillRect(px, py + si * stripeH, pw, stripeH);
    }
    ctx.strokeStyle = 'rgba(244, 239, 228, 0.42)';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(px, py, pw, ph);
    ctx.beginPath();
    ctx.moveTo(px, py + ph / 2);
    ctx.lineTo(px + pw, py + ph / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px + pw / 2, py + ph / 2, 18, 0, Math.PI * 2);
    ctx.stroke();

    this.drawTacticalChalkOverlay(ctx, px, py, pw, ph, style, true);

    const slots = FORMATIONS[formation];
    for (const sl of slots) {
      const normX = Math.max(0, Math.min(1, (sl.baseX - 5) / 73));
      const normY = Math.max(0, Math.min(1, sl.baseY / PITCH.WIDTH));
      const dx = px + 10 + normY * (pw - 20);
      const dy = py + 12 + (1 - normX) * (ph - 24);
      const dotCol =
        sl.role === 'GK' ? THEME.BRASS :
        ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(sl.role) ? THEME.COBALT :
        ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(sl.role) ? THEME.LIME : THEME.VERMILION;
      ctx.fillStyle = dotCol;
      ctx.beginPath();
      ctx.arc(dx, dy, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = THEME.INK_LINE;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * 统一球员卡片绘制（支持暖纸磁贴卡面 + 深松降噪替补卡面，所有字号 >= 12px）
   */
  private drawPlayerCard(
    ctx: CanvasRenderingContext2D,
    club: ReturnType<LeagueManager['getUserClub']>,
    player: DraftPlayer,
    opts: {
      x: number;
      y: number;
      w: number;
      h: number;
      roleLabel: string;
      roleBg: string;
      roleFg: string;
      borderColor: string;
      bgColor: string;
      borderWidth?: number;
      fam: number;
      isCaptain?: boolean;
      statusBadge?: { text: string; bg: string; fg: string };
      detailed?: boolean;
      shadowOffset?: number;
      darkCard?: boolean;
      magnetPinColor?: string;
    }
  ): void {
    const { x, y, w, h, detailed } = opts;
    const isDark = opts.darkCard ?? false;
    const primaryInk = isDark ? THEME.PAPER_CREAM : THEME.PAPER_INK;
    const secondaryInk = isDark ? THEME.TX2 : THEME.PAPER_MUTED;
    const caInk = isDark ? THEME.PAPER_CREAM : THEME.PAPER_INK;

    const cardR = detailed ? 6 : 5;
    const cardSh = opts.shadowOffset ?? (detailed ? 3 : 2);
    const cardBw = opts.borderWidth ?? 1.5;
    if (opts.bgColor === THEME.PAPER_CREAM) {
      drawPrintCard(ctx, x, y, w, h, {
        paper: true,
        radius: cardR,
        shadowOffset: cardSh,
        strokeColor: opts.borderColor,
        lineWidth: cardBw,
      });
    } else {
      if (cardSh > 0) drawRoundRect(ctx, x + cardSh, y + cardSh, w, h, cardR, THEME.HARD_SHADOW);
      drawRoundRect(ctx, x, y, w, h, cardR, opts.bgColor, opts.borderColor, cardBw);
    }

    // Step 4: 体系契合度纯色左边框色条（极佳绿 / 合适蓝 / 偏弱橙 / 错配红），不占文字宽度
    const styleFit = computeStyleFitScore(player, club.style, player.role);
    const fitBarCol =
      styleFit.grade === 'elite' ? '#16A34A' :
      styleFit.grade === 'good' ? '#3B82F6' :
      styleFit.grade === 'weak' ? '#D97706' : '#DC2626';
    ctx.save();
    ctx.fillStyle = fitBarCol;
    const barW = detailed ? 4 : 3.5;
    ctx.beginPath();
    ctx.roundRect(x + 0.5, y + 1.5, barW, h - 3, [cardR, 0, 0, cardR]);
    ctx.fill();
    ctx.restore();

    const edgeBadges: Array<{ id: string; tier: 'gold' | 'silver' | 'hidden' }> = [
      ...(player.goldTraits ?? []).map(id => ({ id, tier: 'gold' as const })),
      ...(player.silverTraits ?? []).map(id => ({ id, tier: 'silver' as const })),
    ];
    if (player.hiddenTrait) {
      edgeBadges.push({ id: player.hiddenTrait, tier: 'hidden' });
    }
    const drawEdgeTraitBadges = (badgeSize: number, step: number, anchorX: number, cy: number) => {
      if (edgeBadges.length === 0) return;
      const totalSpan = (edgeBadges.length - 1) * step;
      const startCx = anchorX - totalSpan * 0.5;
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1.5;
      edgeBadges.forEach((b, bi) => {
        drawTraitBadge(ctx, b.id, b.tier, startCx + bi * step, cy, badgeSize);
      });
      ctx.restore();
    };

    const a = player.attributes;
    const hasGold = (player.goldTraits?.length ?? 0) > 0;
    const fit = Math.round(player.fitness ?? 100);
    const famCol = isDark
      ? (opts.fam >= 85 ? THEME.GOLD_LIGHT : opts.fam >= 65 ? THEME.LIME : opts.fam >= 35 ? '#7DD3FC' : '#FCA5A5')
      : (opts.fam >= 85 ? '#7C580C' : opts.fam >= 65 ? '#166534' : opts.fam >= 35 ? '#1D4ED8' : '#B91C1C');

    const paVal = player.pa ?? player.ca;
    const paColor = isDark
      ? (paVal - player.ca >= 8 ? '#E9D5FF' : THEME.GOLD_LIGHT)
      : (paVal - player.ca >= 8 ? '#6D28D9' : '#7C580C');

    if (!detailed) {
      // 球场磁贴顶部小磁钉
      if (opts.magnetPinColor) {
        ctx.save();
        ctx.fillStyle = opts.magnetPinColor;
        ctx.beginPath();
        ctx.arc(x + w / 2, y - 1, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = THEME.INK_LINE;
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.arc(x + w / 2 - 1.1, y - 2.1, 1.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const roleMaxW = opts.statusBadge ? 46 : opts.isCaptain ? 50 : 58;
      const roleW = Math.min(roleMaxW, Math.max(42, Math.ceil(opts.roleLabel.length * 9.5) + 12));
      drawBadge(ctx, x + 4, y + 4, roleW, 17, opts.roleLabel, opts.roleBg, opts.roleFg);

      if (opts.statusBadge) {
        drawBadge(ctx, x + w - 34, y + 4, 30, 17, opts.statusBadge.text, opts.statusBadge.bg, opts.statusBadge.fg);
      } else if (opts.isCaptain) {
        drawBadge(ctx, x + w - 21, y + 4, 17, 17, 'C', THEME.GOLD, THEME.PAPER_INK);
      }

      const caRight = opts.statusBadge ? x + w - 37 : opts.isCaptain ? x + w - 24 : x + w - 5;
      drawText(ctx, `${player.ca}/${paVal}`, caRight, y + 13, {
        size: 12,
        rawSize: true,
        bold: true,
        color: paColor,
        align: 'right',
        mono: true,
      });

      const pDisplayName = getPlayerDisplayName(player);
      drawPlayerAvatar(ctx, x + 6, y + 23, 22, 24, player, club, { radius: 4, showFrame: false });
      const nameStr = fitText(ctx, `${hasGold ? '★' : ''}${pDisplayName}`, w - 35, 12.5, true, true);
      drawText(ctx, nameStr, x + 31, y + 32, {
        size: 12.5,
        rawSize: true,
        bold: true,
        color: hasGold || player.isNewSigning ? (isDark ? THEME.GOLD_LIGHT : '#854D0E') : primaryInk,
      });

      const botY = y + h - 9;
      drawText(ctx, `${opts.fam}%`, x + 6, botY, {
        size: 11.5,
        rawSize: true,
        bold: true,
        color: famCol,
        mono: true,
      });
      drawText(ctx, `${fit}%`, x + w - 5, botY, {
        size: 11.5,
        rawSize: true,
        color: fit < 60 ? '#B45309' : secondaryInk,
        align: 'right',
        mono: true,
      });
      // 底部边线叠压特质徽章（盖住底边形成不规则轮廓，支持最多 2 常规 + 1 隐藏）
      drawEdgeTraitBadges(20, 19, x + w * 0.5, y + h + 1);
      return;
    }

    // 详细版替补席卡片 (240×134)
    const roleW = Math.min(56, Math.max(38, opts.roleLabel.length * 8.5 + 10));
    const badgeH = 20;
    drawBadge(ctx, x + 8, y + 6, roleW, badgeH, opts.roleLabel, opts.roleBg, opts.roleFg);

    if (opts.statusBadge) {
      drawBadge(ctx, x + w - 44, y + 6, 36, badgeH, opts.statusBadge.text, opts.statusBadge.bg, opts.statusBadge.fg);
    } else if (opts.isCaptain) {
      drawBadge(ctx, x + w - 24, y + 6, 16, badgeH, 'C', THEME.GOLD, THEME.PAPER_INK);
    }

    const caRight = opts.statusBadge ? x + w - 48 : opts.isCaptain ? x + w - 27 : x + w - 8;
    drawText(ctx, `${player.ca}/${paVal}`, caRight, y + 16, {
      size: 14.5,
      rawSize: true,
      bold: true,
      color: paColor,
      align: 'right',
      mono: true,
    });

    const avW = 36;
    const avH = 44;
    const pDisplayName = getPlayerDisplayName(player);
    const nameStr = fitText(ctx, `${hasGold ? '★' : ''}${pDisplayName}`, w - avW - 26, 15, true, true);
    drawPlayerAvatar(ctx, x + 8, y + 28, avW, avH, player, club, { radius: 4, showFrame: true });
    drawText(ctx, nameStr, x + 14 + avW, y + 40, {
      size: 15,
      rawSize: true,
      bold: true,
      color: hasGold || player.isNewSigning ? (isDark ? THEME.GOLD_LIGHT : '#854D0E') : caInk,
    });

    const secTxt = player.secondaryRoles && player.secondaryRoles.length > 0 ? ` · ${player.secondaryRoles.slice(0, 2).join('/')}` : '';
    drawText(ctx, fitText(ctx, `${t('player.age_val', { age: player.age })}${secTxt}`, w - avW - 26, 12.5, false, true), x + 14 + avW, y + 60, {
      size: 12.5,
      rawSize: true,
      color: secondaryInk,
      mono: true,
    });

    const statsRowY = y + 88;
    const statItems: Array<[string, number]> = player.role === 'GK'
      ? [
          [tAttrShort('goalkeeping'), a.goalkeeping],
          [tAttrShort('positioning'), a.positioning],
          [tAttrShort('composure'), a.composure],
        ]
      : [
          [tAttrShort('pace'), a.pace],
          [tAttrShort('shooting'), a.shooting],
          [tAttrShort('passing'), a.passing],
          [tAttrShort('defending'), a.defending],
        ];
    const colStep = player.role === 'GK' ? 74 : 56;
    const valOffset = isCJKLocale() ? 15 : 26;
    statItems.forEach(([lbl, val], si) => {
      const sx = x + 10 + si * colStep;
      drawText(ctx, lbl, sx, statsRowY, { size: 11.5, rawSize: true, color: secondaryInk });
      drawText(ctx, `${val}`, sx + valOffset, statsRowY, {
        size: 13,
        rawSize: true,
        bold: val >= 75,
        color: val >= 75 ? (isDark ? THEME.GOLD_LIGHT : '#854D0E') : primaryInk,
        mono: true,
      });
    });

    const botY = y + h - 14;
    const maxLx = x + w - 110;
    const g = player.seasonStats.goals;
    const ast = player.seasonStats.assists;
    let lx = x + 10;
    lx += drawStatMicro(ctx, 'stat_fam', `${opts.fam}%`, lx, botY, {
      iconSize: 12,
      fontSize: 12,
      iconColor: secondaryInk,
      valueColor: famCol,
      gap: 3,
    });
    if (g > 0 && lx + 30 < maxLx) {
      lx += 6;
      lx += drawStatMicro(ctx, 'ball', `${g}`, lx, botY, { iconSize: 12, fontSize: 12, iconColor: secondaryInk, valueColor: primaryInk, gap: 2 });
    }
    if (ast > 0 && lx + 28 < maxLx) {
      lx += 5;
      drawStatMicro(ctx, 'stat_assist', `${ast}`, lx, botY, { iconSize: 12, fontSize: 12, iconColor: secondaryInk, valueColor: primaryInk, gap: 2 });
    }
    drawMiniBar(ctx, x + w - 98, botY - 2, 48, 5, fit / 100, fit < 60 ? '#D97706' : '#16A34A');
    drawText(ctx, `${fit}%`, x + w - 10, botY, {
      size: 12,
      rawSize: true,
      color: fit < 60 ? (isDark ? '#FBBF24' : '#B45309') : secondaryInk,
      align: 'right',
      mono: true,
    });
    // 替补大卡片：徽章内嵌在体力条前方、与底行齐平，不做压线
    if (edgeBadges.length > 0) {
      const bSize = 20;
      const bStep = 21;
      const rightMostCx = x + w - 112;
      edgeBadges.forEach((b, bi) => {
        const cx = rightMostCx - (edgeBadges.length - 1 - bi) * bStep;
        drawTraitBadge(ctx, b.id, b.tier, cx, botY, bSize);
      });
    }
  }

  /**
   * 战术室平滑入场运镜底图：
   * - 单段连续缓动推镜 (1.00 -> 1.48)，无中途急加速/跳帧
   * - 0.24..0.72 平滑叠化至俯视胡桃木桌面 (1.08 -> 1.00)
   */
  private renderRoomEntryBackdrop(
    ctx: CanvasRenderingContext2D,
    enterRaw: number,
    roomImg: HTMLImageElement & { naturalWidth?: number; width?: number; naturalHeight?: number; height?: number }
  ): void {
    const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const drawCover = (
      img: HTMLImageElement & { naturalWidth?: number; width?: number; naturalHeight?: number; height?: number },
      scale: number,
      pivotNormX: number,
      pivotNormY: number,
      panY: number,
      alpha: number
    ) => {
      if (alpha <= 0.002 || typeof ctx.drawImage !== 'function') return;
      const iw = img.naturalWidth || img.width || 1280;
      const ih = img.naturalHeight || img.height || 720;
      const baseScale = Math.max(VIEWPORT.w / iw, VIEWPORT.h / ih);
      const dw = iw * baseScale;
      const dh = ih * baseScale;
      const dx = VIEWPORT.left + (VIEWPORT.w - dw) / 2;
      const dy = VIEWPORT.top + (VIEWPORT.h - dh) / 2;
      const px = VIEWPORT.left + VIEWPORT.w * pivotNormX;
      const py = VIEWPORT.top + VIEWPORT.h * pivotNormY;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.translate(px, py + panY);
      ctx.scale(scale, scale);
      ctx.translate(-px, -py);
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
    };

    // 底层：俯视胡桃木桌平滑承接惯性 (1.08 -> 1.00)
    const deskImg = AssetLoader.get('bg_tactics');
    if (deskImg && enterRaw >= 0.24) {
      const deskT = easeOutCubic(Math.max(0, Math.min(1, (enterRaw - 0.24) / 0.76)));
      const deskScale = 1.08 - 0.08 * deskT;
      drawCover(deskImg, deskScale, 0.5, 0.5, (1 - deskT) * -10, 1);
    }

    // 上层：战术室全景图连续推镜并叠化淡出
    if (enterRaw < 0.74) {
      const zoomT = easeInOut(Math.min(1, enterRaw / 0.72));
      const roomScale = 1.0 + 0.48 * zoomT;
      const panY = 20 * zoomT;
      const roomAlpha = enterRaw <= 0.26 ? 1 : Math.max(0, 1 - easeInOut((enterRaw - 0.26) / 0.48));
      drawCover(roomImg, roomScale, 0.5, 0.65, panY, roomAlpha);

      if (roomAlpha > 0.02) {
        ctx.save();
        ctx.globalAlpha = roomAlpha * 0.34;
        ctx.fillStyle = '#070E0B';
        ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, 86 - VIEWPORT.top);
        ctx.restore();
      }
    }
  }

  private drawStaticPitchSurface(
    ctx: CanvasRenderingContext2D,
    pitchX: number,
    pitchY: number,
    pitchW: number,
    pitchH: number
  ): void {
    const cs = RENDER_METRICS.cacheScale;
    const key = `${pitchW}x${pitchH}@${cs}`;
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      if (!this.pitchCacheCanvas || this.pitchCacheKey !== key) {
        const off = document.createElement('canvas');
        off.width = Math.ceil(pitchW * cs);
        off.height = Math.ceil(pitchH * cs);
        const octx = off.getContext('2d');
        if (octx) {
          octx.scale(cs, cs);
          const stripeH = pitchH / 8;
          for (let si = 0; si < 8; si++) {
            octx.fillStyle = si % 2 === 0 ? THEME.BG_PITCH : THEME.BG_PITCH_ALT;
            octx.fillRect(0, si * stripeH, pitchW, stripeH);
          }
          const pitchHalftone = getHalftonePattern(octx, true);
          if (pitchHalftone) {
            octx.fillStyle = pitchHalftone;
            octx.fillRect(0, 0, pitchW, pitchH);
          }
          octx.strokeStyle = 'rgba(244, 239, 228, 0.50)';
          octx.lineWidth = 1.6;
          octx.strokeRect(0, 0, pitchW, pitchH);
          octx.beginPath();
          octx.moveTo(0, pitchH / 2);
          octx.lineTo(pitchW, pitchH / 2);
          octx.stroke();
          octx.beginPath();
          octx.arc(pitchW / 2, pitchH / 2, 44, 0, Math.PI * 2);
          octx.stroke();
          const penW = Math.round(pitchW * 0.56);
          const penH = Math.round(pitchH * 0.14);
          const sixW = Math.round(pitchW * 0.26);
          const sixH = Math.round(pitchH * 0.055);
          octx.strokeRect((pitchW - penW) / 2, 0, penW, penH);
          octx.strokeRect((pitchW - penW) / 2, pitchH - penH, penW, penH);
          octx.strokeRect((pitchW - sixW) / 2, 0, sixW, sixH);
          octx.strokeRect((pitchW - sixW) / 2, pitchH - sixH, sixW, sixH);
          this.pitchCacheCanvas = off;
          this.pitchCacheKey = key;
        }
      }
      if (this.pitchCacheCanvas) {
        ctx.drawImage(this.pitchCacheCanvas, pitchX, pitchY, pitchW, pitchH);
        return;
      }
    }
    const stripeH = pitchH / 8;
    for (let si = 0; si < 8; si++) {
      ctx.fillStyle = si % 2 === 0 ? THEME.BG_PITCH : THEME.BG_PITCH_ALT;
      ctx.fillRect(pitchX, pitchY + si * stripeH, pitchW, stripeH);
    }
    ctx.strokeStyle = 'rgba(244, 239, 228, 0.50)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(pitchX, pitchY, pitchW, pitchH);
  }

  public render(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onNavigate: (tab: NavRailTab) => void;
      onStartMatch: () => void;
      onSave: () => void;
      onInspectPlayer: (p: DraftPlayer) => void;
      onOpenRoster?: () => void;
    }
  ): void {
    const club = league.getUserClub();
    const st = league.getState();
    const squadMap = new Map(club.squad.map(p => [p.id, p]));

    this.activeLeagueRef = league;
    this.activeSaveCb = actions.onSave;
    this.activeInspectCb = actions.onInspectPlayer;
    this.starterBoxes = [];
    this.benchBoxes = [];
    this.popoverBox = null;

    const enterRaw = Math.max(0, Math.min(1, this.enterElapsed / this.enterDuration));
    const roomImg = AssetLoader.get('bg_tactics_room');
    const hasRoomIntro = !!(roomImg && enterRaw < 0.999);

    if (hasRoomIntro) {
      this.renderRoomEntryBackdrop(ctx, enterRaw, roomImg!);
    }

    drawBroadcastHeader(ctx, hits, {
      kicker: 'TACTICAL ROOM · MAGNETIC BOARD & MATCH SCRIPT',
      title: t('tactics.header_title', { club: getClubDisplayName(club) }),
      club,
      metaPoints: st.metaPointsTotal,
      showSoundToggle: true,
      rightAction: { label: t('tactics.enter_match'), icon: 'play', variant: 'gold', onClick: actions.onStartMatch },
    });

    drawNavRail(ctx, hits, 'tactics', actions.onNavigate);

    if (hasRoomIntro && enterRaw < 0.36) {
      return;
    }

    const stageRaw = hasRoomIntro ? Math.max(0, Math.min(1, (enterRaw - 0.36) / 0.64)) : easeOutCubic(enterRaw);
    const stageP = easeOutCubic(stageRaw);
    const tiltRem = 1 - stageP;
    const isCameraTilting = tiltRem > 0.002;

    // 低头俯瞰落位：将整套战术台烤为 1 张 HiDPI 离屏快照，俯仰缩放期间每帧仅做 1 次 drawImage 变换，彻底根治卡顿
    if (isCameraTilting && typeof document !== 'undefined') {
      const cs = RENDER_METRICS.cacheScale;
      const snapKey = `${club.formation}_${club.style}_${this.mainTab}_${cs}_${club.starterIds.join(',')}`;
      if (!this.introSnapshotCanvas || this.introSnapshotKey !== snapKey) {
        const off = document.createElement('canvas');
        off.width = Math.ceil(THEME.W * cs);
        off.height = Math.ceil(THEME.H * cs);
        const octx = off.getContext('2d');
        if (octx) {
          octx.scale(cs, cs);
          this.renderWorkspaceContent(octx, new HitRegistry(), league, actions, squadMap, 0, 1, 0);
          this.introSnapshotCanvas = off;
          this.introSnapshotKey = snapKey;
        }
      }
      if (this.introSnapshotCanvas) {
        ctx.save();
        const pivotX = 680;
        const pivotY = 520;
        const camScaleX = 0.96 + 0.04 * stageP;
        const camScaleY = 0.88 + 0.12 * stageP;
        const camOffsetY = 20 * tiltRem;
        ctx.globalAlpha = Math.min(1, stageP * 1.25);
        ctx.translate(pivotX, pivotY + camOffsetY);
        ctx.scale(camScaleX, camScaleY);
        ctx.translate(-pivotX, -pivotY);
        ctx.drawImage(this.introSnapshotCanvas, 0, 0, THEME.W, THEME.H);
        ctx.restore();
        return;
      }
    }

    // 落位后立即释放临时入场快照显存，并恢复 100% 实时交互绘制
    if (this.introSnapshotCanvas) {
      this.introSnapshotCanvas = null;
      this.introSnapshotKey = '';
    }
    this.renderWorkspaceContent(ctx, hits, league, actions, squadMap, 0, 1, 0);
  }

  private renderWorkspaceContent(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onNavigate: (tab: NavRailTab) => void;
      onStartMatch: () => void;
      onSave: () => void;
      onInspectPlayer: (p: DraftPlayer) => void;
      onOpenRoster?: () => void;
    },
    squadMap: Map<string, DraftPlayer>,
    tiltRem: number,
    chalkAlpha: number,
    magnetDropY: number
  ): void {
    const club = league.getUserClub();
    const st = league.getState();
    ctx.save();

    // ==================== 顶部战术控制条 (x: 96..1264, y: 80, h: 48) ====================
    const activePreset = TACTICAL_PRESETS[club.style];
    const lineRatings = this.getLineRatings(league);

    drawPrintCard(ctx, 96, 80, 1168, 48, { paper: false, glass: true, radius: 8, shadowOffset: 3, strokeColor: THEME.HUD_BORDER_GOLD, lineWidth: 1.4 });
    const astTop = league.getV6Astrolabe();
    const s1TopCount = astTop.checkpointPools.s1.length;
    const totalDirCount =
      astTop.checkpointPools.s1.length +
      astTop.checkpointPools.s2.length +
      astTop.checkpointPools.s3.length +
      astTop.checkpointPools.s4.length;
    const skTopCount = astTop.equippedSkills.length;
    const loadoutTabLabel = astTop.useUniversalPool
      ? t('tactics.tab_loadout_uni', { dir: s1TopCount, sk: skTopCount })
      : t('tactics.tab_loadout_seg', { dir: totalDirCount, sk: skTopCount });

    if (this.mainTab === 'pitch' && !this.styleModalOpen && !this.presetModalOpen && !this.scoutPopoverOpen) {
      TutorialAnchors.set('tactics_board', { x: 100, y: 84, w: 614, h: 40, prefer: 'bottom' });
    }
    drawButton(ctx, hits, 104, 88, 128, 32, t('tactics.tab_pitch'), () => {
      this.mainTab = 'pitch';
    }, { active: this.mainTab === 'pitch', fontSize: 12, icon: 'tactics' });

    drawButton(
      ctx,
      hits,
      238,
      88,
      236,
      32,
      loadoutTabLabel,
      () => {
        this.mainTab = 'loadout';
        league.markTutorialStep('tactics');
      },
      { active: this.mainTab === 'loadout', variant: this.mainTab === 'loadout' ? 'primary' : 'ghost', fontSize: 12, icon: 'bolt' }
    );
    if (s1TopCount < 4) {
      ctx.save();
      ctx.fillStyle = THEME.VERMILION;
      ctx.beginPath();
      ctx.arc(468, 92, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 阵型 + 流派按钮（接入 icon_style_* 透明徽章）
    const formPillX = 482;
    const formPillW = 228;
    const formPillHov = hits.isHovered(formPillX, 88, formPillW, 32);
    drawPrintCard(ctx, formPillX, 88, formPillW, 32, { paper: false, radius: 6, shadowOffset: 2, strokeColor: formPillHov ? THEME.GOLD_LIGHT : THEME.INK_LINE, lineWidth: 1.8 });
    const topStyleImg = AssetLoader.get(STYLE_ICON_ART[club.style]);
    if (topStyleImg && typeof ctx.drawImage === 'function') {
      ctx.drawImage(topStyleImg, formPillX + 6, 92, 24, 24);
    }
    const formBadgeX = topStyleImg ? formPillX + 34 : formPillX + 6;
    drawBadge(ctx, formBadgeX, 92, 74, 24, club.formation, THEME.BG_PANEL, THEME.GOLD_LIGHT);
    drawText(ctx, fitText(ctx, `${tStyleName(club.style)} ▾`, formPillW - (formBadgeX - formPillX) - 84, 12.5, true), formBadgeX + 80, 104, {
      size: 12.5,
      bold: true,
      color: formPillHov ? THEME.GOLD_LIGHT : THEME.TX1,
    });
    hits.addTouchTarget(formPillX, 88, formPillW, 32, () => {
      SoundEngine.playClick();
      this.scoutPopoverOpen = false;
      this.activeSysTab = getDefenseSystem(club.formation);
      this.styleModalOpen = true;
    });

    // ==================== 下轮对手球探便利贴 (x: 718..994, w: 276, h: 42) ====================
    const nextFx = league.getUserCurrentFixture();
    const oppClub = nextFx
      ? st.clubs.find(c => c.id === (nextFx.homeClubId === club.id ? nextFx.awayClubId : nextFx.homeClubId))
      : undefined;
    const oppBrief = oppClub ? league.getOpponentBriefing(oppClub.id) : null;
    const prep = st.phase === 'SUMMER_WINDOW' ? null : league.getInterMatchPrep();
    const weatherInfo = prep?.weather ? WEATHER_INFO[prep.weather] : null;

    const noteX = 718;
    const noteY = 83;
    const noteW = 274;
    const noteH = 42;
    if (oppClub && oppBrief) {
      const noteHov = hits.isHovered(noteX, noteY, noteW, noteH);
      drawRoundRect(ctx, noteX + 2, noteY + 2, noteW, noteH, 5, THEME.HARD_SHADOW);
      drawRoundRect(
        ctx,
        noteX,
        noteY,
        noteW,
        noteH,
        5,
        '#F7F0DC',
        noteHov || this.scoutPopoverOpen ? THEME.VERMILION : THEME.INK_LINE,
        noteHov || this.scoutPopoverOpen ? 2 : 1.5
      );
      // 便签左上红图钉
      ctx.save();
      ctx.fillStyle = THEME.VERMILION;
      ctx.beginPath();
      ctx.arc(noteX + 7, noteY + 6, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = THEME.INK_LINE;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      drawClubCrest(ctx, noteX + 24, noteY + 22, 12, oppClub);
      const isHomeNext = nextFx?.homeClubId === club.id;
      const topOppLine = t('tactics.next_opp', {
        ha: isHomeNext ? t('tactics.next_home') : t('tactics.next_away'),
        opp: getClubDisplayName(oppClub),
        form: oppClub.formation,
      });
      drawText(ctx, fitText(ctx, topOppLine, noteW - 72, 12, true, true), noteX + 41, noteY + 14, {
        size: 12,
        rawSize: true,
        bold: true,
        color: THEME.PAPER_INK,
      });
      const subOppLine = `${tStyleName(oppClub.style)}${weatherInfo ? ` · ${weatherInfo.label}` : ''} · ${oppBrief.weakLineLabel.split(' ')[0]}`;
      drawText(ctx, fitText(ctx, subOppLine, noteW - 72, 12, false, true), noteX + 41, noteY + 31, {
        size: 12,
        rawSize: true,
        color: THEME.PAPER_MUTED,
      });
      const oppStyleImg = AssetLoader.get(STYLE_ICON_ART[oppClub.style]);
      if (oppStyleImg && typeof ctx.drawImage === 'function') {
        ctx.drawImage(oppStyleImg, noteX + noteW - 28, noteY + 9, 22, 22);
      }
      hits.addTouchTarget(noteX, noteY, noteW, noteH, () => {
        SoundEngine.playClick();
        this.selectedStarterIdx = null;
        this.scoutPopoverOpen = !this.scoutPopoverOpen;
      });
    } else {
      const avgCA = club.squad.length > 0 ? Math.round(club.squad.reduce((s, p) => s + p.ca, 0) / club.squad.length) : 0;
      drawRoundRect(ctx, noteX, noteY + 4, noteW, 34, 6, THEME.BG_DEEP, THEME.BORDER, 1.2);
      drawText(ctx, t('tactics.offseason_info', { count: club.squad.length, ca: avgCA }), noteX + noteW / 2, noteY + 21, {
        size: 12,
        bold: true,
        color: THEME.TX2,
        align: 'center',
      });
    }

    // 文件夹标签式预案 1–4 + 设置
    const presetsTop = league.getTacticalPresets();
    const curPrIdx = league.getActiveTacticalPresetIdx();
    drawText(ctx, t('tactics.preset_label'), 1028, 104, { size: 12, color: THEME.TX3, align: 'right' });
    for (let pi = 0; pi < 4; pi++) {
      const tx = 1036 + pi * 42;
      const isActPr = curPrIdx === pi;
      const prExists = !!presetsTop[pi];
      const tabHov = hits.isHovered(tx, 86, 38, 36);
      // 文件夹标签形态（上方略凸出 + 顶部黄铜色带）
      const ty = isActPr ? 85 : 89;
      const th = isActPr ? 36 : 32;
      drawRoundRect(
        ctx,
        tx,
        ty,
        38,
        th,
        5,
        isActPr ? THEME.PAPER_CREAM : tabHov ? THEME.BG_CARD_HOVER : THEME.BG_DEEP,
        isActPr ? THEME.BRASS : tabHov ? THEME.GOLD_LIGHT : THEME.INK_LINE,
        isActPr ? 2 : 1.5
      );
      if (isActPr) {
        ctx.fillStyle = THEME.BRASS;
        ctx.fillRect(tx + 3, ty + 2, 32, 4);
      }
      drawText(ctx, `${pi + 1}`, tx + 19, ty + th / 2 + (isActPr ? 2 : 0), {
        size: 13,
        bold: true,
        color: isActPr ? THEME.PAPER_INK : prExists ? THEME.TX1 : THEME.TX3,
        align: 'center',
        mono: true,
      });
      hits.addTouchTarget(tx, 85, 38, 38, () => {
        SoundEngine.playClick();
        if (!prExists) {
          this.presetModalOpen = true;
          return;
        }
        const res = league.applyTacticalPreset(pi);
        if (res.ok && res.preset) {
          this.activeSysTab = getDefenseSystem(res.preset.formation);
          this.selectedStarterIdx = null;
          actions.onSave();
        }
      });
    }
    drawButton(ctx, hits, 1208, 88, 44, 32, '⚙', () => {
      this.scoutPopoverOpen = false;
      this.presetModalOpen = true;
    }, { variant: 'ghost', fontSize: 14 });

    if (this.mainTab === 'loadout') {
      this.renderLoadoutStudio(ctx, hits, league, actions);
      ctx.restore();
      if (this.scoutPopoverOpen && oppClub && oppBrief) {
        this.renderScoutPopover(ctx, hits, oppClub, oppBrief, weatherInfo);
      }
      if (this.styleModalOpen) this.renderStyleModal(ctx, hits, league, actions);
      if (this.presetModalOpen) this.renderPresetModal(ctx, hits, league, actions);
      return;
    }

    // ==================== 左主舞台：物理磁力战术板 (x: 96..726, w: 630, y: 138..704, h: 566) ====================
    const px = 96, py = 138, pw = 630, ph = 566;
    this.drawMagneticBoardFrame(ctx, px, py, pw, ph, tiltRem);

    const selectedStarter = this.selectedStarterIdx !== null ? squadMap.get(club.starterIds[this.selectedStarterIdx]) : null;
    const chemSummary = league.getTacticsChemistrySummary();
    const spine = chemSummary.spineInfo;
    const hasReset = !!(club.gridSlots || club.slotDuties);

    // 战术板抬头铭牌条
    const ratingsStr = t('tactics.ratings_bar', { att: lineRatings.att, mid: lineRatings.mid, def: lineRatings.def });
    const spineStr = spine.linkCount > 0 ? t('tactics.spine_suffix', { avg: spine.avg, bonus: spine.bonus > 0 ? ` (+${spine.bonus})` : '' }) : '';
    drawText(
      ctx,
      `${ratingsStr}${spineStr}`,
      px + 24,
      py + 28,
      { size: 13, bold: true, color: THEME.GOLD_LIGHT, mono: true }
    );
    drawText(
      ctx,
      t('tactics.pitch_hint'),
      hasReset ? px + pw - 88 : px + pw - 24,
      py + 28,
      { size: 12, color: THEME.TX3, align: 'right' }
    );
    if (hasReset) {
      drawButton(ctx, hits, px + pw - 78, py + 13, 56, 28, t('tactics.reset_btn'), () => {
        league.resetClubGridAndDuties();
        actions.onSave();
      }, { variant: 'ghost', fontSize: 12 });
    }

    const slots = FORMATIONS[club.formation];
    const pitchX = px + 32, pitchY = py + 48, pitchW = pw - 64, pitchH = ph - 64;
    this.drawStaticPitchSurface(ctx, pitchX, pitchY, pitchW, pitchH);

    // 实时粉笔战术意图叠加层（随镜头俯瞰到位柔和显现）
    ctx.save();
    if (chalkAlpha < 1) ctx.globalAlpha *= chalkAlpha;
    this.drawTacticalChalkOverlay(ctx, pitchX, pitchY, pitchW, pitchH, club.style, false);
    ctx.restore();

    const toTacScreen = (baseX: number, baseY: number) => {
      const normX = Math.max(0, Math.min(1, (baseX - 5) / 73));
      const normY = Math.max(0, Math.min(1, baseY / PITCH.WIDTH));
      return {
        x: pitchX + 8 + normY * (pitchW - 16),
        y: pitchY + 34 + (1 - normX) * (pitchH - 68),
      };
    };

    const cellW = (12 / PITCH.WIDTH) * (pitchW - 16);
    const cellH = (13 / 73) * (pitchH - 68);
    this.pitchGridMeta = { pitchX, pitchY, pitchW, pitchH, cellW, cellH };

    if (this.dragCandidate?.active && this.dragCandidate.kind === 'starter' && (this.dragCandidate.starterIdx ?? 0) > 0) {
      const sIdx = this.dragCandidate.starterIdx!;
      const curGrid = club.gridSlots?.[sIdx];
      for (let c = 0; c < 5; c++) {
        for (let r = 0; r < 6; r++) {
          const gp = gridToPitch(c, r);
          const center = toTacScreen(gp.baseX, gp.baseY);
          const gx = center.x - cellW / 2;
          const gy = center.y - cellH / 2;
          const isCur = !!(curGrid && curGrid.col === c && curGrid.row === r);
          const isHov = this.dragCandidate.x >= gx && this.dragCandidate.x <= gx + cellW && this.dragCandidate.y >= gy && this.dragCandidate.y <= gy + cellH;
          ctx.strokeStyle = isCur ? THEME.GOLD_LIGHT : isHov ? THEME.LIME : 'rgba(244, 239, 228, 0.22)';
          ctx.lineWidth = isCur || isHov ? 1.8 : 1;
          ctx.strokeRect(gx + 1, gy + 1, cellW - 2, cellH - 2);
          if (isCur || isHov) {
            ctx.fillStyle = isCur ? 'rgba(216, 168, 66, 0.20)' : 'rgba(200, 242, 48, 0.16)';
            ctx.fillRect(gx + 1, gy + 1, cellW - 2, cellH - 2);
          }
        }
      }
    }

    const slotCoords = slots.map((sl, idx) => {
      const customGrid = idx > 0 ? club.gridSlots?.[idx] : undefined;
      const pos = customGrid ? gridToPitch(customGrid.col, customGrid.row) : sl;
      return toTacScreen(pos.baseX, pos.baseY);
    });

    const roleLine = (r: string) =>
      r === 'GK' ? 'GK' :
      ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(r) ? 'DEF' :
      ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(r) ? 'MID' : 'ATT';

    // 同线阵型结构虚线
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 239, 228, 0.20)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    (['DEF', 'MID', 'ATT'] as const).forEach(lg => {
      const pts = slots
        .map((sl, idx) => ({ role: sl.role, coord: slotCoords[idx] }))
        .filter(item => roleLine(item.role) === lg)
        .sort((a, b) => a.coord.x - b.coord.x);
      if (pts.length >= 2) {
        ctx.beginPath();
        ctx.moveTo(pts[0].coord.x, pts[0].coord.y);
        for (let k = 1; k < pts.length; k++) {
          ctx.lineTo(pts[k].coord.x, pts[k].coord.y);
        }
        ctx.stroke();
      }
    });
    ctx.restore();

    const pointToSegDist = (px0: number, py0: number, x1: number, y1: number, x2: number, y2: number) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const lenSq = dx * dx + dy * dy;
      if (lenSq <= 0.0001) return Math.hypot(px0 - x1, py0 - y1);
      const t = Math.max(0, Math.min(1, ((px0 - x1) * dx + (py0 - y1) * dy) / lenSq));
      return Math.hypot(px0 - (x1 + t * dx), py0 - (y1 + t * dy));
    };

    let hoveredLink: (typeof chemSummary.specs)[number] | null = null;
    let hoveredMidX = 0;
    let hoveredMidY = 0;
    let minHoverDist = 22;

    const flowDashOffset = -(performance.now() / 48) % 14;
    ctx.save();
    for (const sp of chemSummary.specs) {
      const a = slotCoords[sp.slotA];
      const b = slotCoords[sp.slotB];
      if (!a || !b) continue;
      const score = sp.link.score;
      const dist = pointToSegDist(hits.hoverX, hits.hoverY, a.x, a.y, b.x, b.y);
      const isHovered = dist < minHoverDist;
      if (isHovered) {
        minHoverDist = dist;
        hoveredLink = sp;
        hoveredMidX = (a.x + b.x) / 2;
        hoveredMidY = (a.y + b.y) / 2;
      }

      const isGoldenPair = score >= 85;
      const color =
        isGoldenPair ? '#FACC15' :
        score >= 65 ? '#34D399' :
        score >= 35 ? '#2B6BE6' : 'rgba(244, 239, 228, 0.35)';
      ctx.strokeStyle = color;
      ctx.lineWidth = isHovered ? 4.5 : isGoldenPair ? 3.0 : sp.kind === 'spine' ? 2.6 : 1.8;
      ctx.setLineDash(isGoldenPair ? [] : score < 35 ? [5, 5] : [8, 6]);
      ctx.lineDashOffset = !isGoldenPair && score >= 35 ? flowDashOffset : 0;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      const showScore = isHovered || isGoldenPair || (this.selectedStarterIdx !== null && (sp.slotA === this.selectedStarterIdx || sp.slotB === this.selectedStarterIdx));
      if (showScore) {
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const boxW = isGoldenPair && isHovered ? 82 : 34;
        const lbl = isGoldenPair && isHovered ? `${t('tactics.golden_pair_tag')} ${Math.round(score)}` : `${Math.round(score)}`;
        drawRoundRect(ctx, mx - boxW / 2, my - 10, boxW, 20, 4, THEME.BG_DEEP, color, 1.3);
        drawText(ctx, lbl, mx, my, { size: isGoldenPair && isHovered ? 10.5 : 12, bold: true, color, align: 'center', mono: !isGoldenPair || !isHovered });
      }
    }
    ctx.restore();

    // 磁贴落位细粉笔波纹（280ms 扩散淡出）
    if (this.swapRipple) {
      const elapsed = performance.now() - this.swapRipple.startMs;
      if (elapsed < 280) {
        const t = elapsed / 280;
        const easeT = easeOutCubic(t);
        const rad = 16 + easeT * 42;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.strokeStyle = THEME.PAPER_CREAM;
        ctx.lineWidth = 2.2 * (1 - t * 0.55);
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(this.swapRipple.x, this.swapRipple.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = THEME.LIME;
        ctx.lineWidth = 1.2 * (1 - t * 0.5);
        ctx.beginPath();
        ctx.arc(this.swapRipple.x, this.swapRipple.y, rad * 0.72, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else {
        this.swapRipple = null;
      }
    }

    const captainId = league.getCaptainId(club);
    const activeDrag = this.dragCandidate?.active ? this.dragCandidate : null;
    const nowMs = performance.now();
    slots.forEach((slot, i) => {
      const pid = club.starterIds[i];
      const player = squadMap.get(pid);
      if (!player) return;

      let sx = slotCoords[i].x;
      let sy = slotCoords[i].y + magnetDropY;
      let snapScale = 1;
      if (this.snapAnim && this.snapAnim.slotIdx === i) {
        const sEl = nowMs - this.snapAnim.startMs;
        if (sEl < 120) {
          const p = easeOutBack(sEl / 120);
          sx = this.snapAnim.fromX + (sx - this.snapAnim.fromX) * p;
          sy = this.snapAnim.fromY + (sy - this.snapAnim.fromY) * p;
          snapScale = 1 + Math.sin((sEl / 120) * Math.PI) * 0.08;
        } else {
          this.snapAnim = null;
        }
      }
      let mismatchJitterX = 0;
      if (this.mismatchShake && this.mismatchShake.slotIdx === i) {
        const mEl = nowMs - this.mismatchShake.startMs;
        if (mEl < 240) {
          mismatchJitterX = Math.sin((mEl / 240) * Math.PI * 5) * 4.5 * (1 - mEl / 240);
        } else {
          this.mismatchShake = null;
        }
      }
      const isSelected = this.selectedStarterIdx === i;
      const isBeingDragged = activeDrag?.kind === 'starter' && activeDrag.starterIdx === i;
      const isInjured = (player.injuredRounds ?? 0) > 0;
      const isSuspended = (player.suspendedRounds ?? 0) > 0;
      const isBlocked = isInjured || isSuspended;

      // 拖起球员时，计算目标位置适配高亮
      let dragFitColor: string | null = null;
      let dragDimmed = false;
      if (activeDrag && !isBeingDragged) {
        const dp = activeDrag.player;
        const dExact = dp.role === slot.role;
        const dSec = !dExact && (dp.secondaryRoles?.includes(slot.role) ?? false);
        const dLine = dExact || dSec || (roleLine(dp.role) === roleLine(slot.role) && (slot.role !== 'GK' || dp.role === 'GK'));
        if (activeDrag.kind === 'bench' && isBlocked) {
          dragDimmed = true;
        } else if (dExact) {
          dragFitColor = THEME.LIME;
        } else if (dSec || dLine) {
          dragFitColor = THEME.GOLD_LIGHT;
        } else {
          dragDimmed = true;
        }
      }

      const exactFit = player.role === slot.role;
      const secondaryFit = !exactFit && (player.secondaryRoles?.includes(slot.role) ?? false);
      const lineFit = exactFit || secondaryFit || (roleLine(player.role) === roleLine(slot.role) && (slot.role !== 'GK' || player.role === 'GK'));
      const fitBorder = dragFitColor
        ? dragFitColor
        : isBlocked
        ? THEME.RED
        : isSelected
        ? THEME.LIME
        : !lineFit
        ? THEME.RED
        : secondaryFit
        ? '#D97706'
        : THEME.PAPER_INK;
      const fam = league.getPlayerFamiliarity(player, club.formation);

      const slotDuty = club.slotDuties?.[i] ?? 'default';
      const dutyOpt = slotDuty !== 'default' ? ROLE_DUTY_OPTIONS[slot.role]?.find(d => d.duty === slotDuty) : undefined;
      const roleLabel = dutyOpt ? `${slot.role}·${dutyOpt.label.slice(0, 2)}` : slot.role;
      const roleBadgeBg = !lineFit ? THEME.RED : secondaryFit ? '#B45309' : '#166534';
      const lineGroup = roleLine(slot.role);
      const magnetPinColor =
        lineGroup === 'GK' ? THEME.BRASS :
        lineGroup === 'DEF' ? THEME.COBALT :
        lineGroup === 'MID' ? THEME.LIME : THEME.VERMILION;
      const cw = 116;
      const ch = 64;

      ctx.save();
      if (isBeingDragged || dragDimmed) {
        ctx.globalAlpha = isBeingDragged ? 0.32 : 0.55;
      }
      if (isSelected || snapScale !== 1) {
        const effScale = (isSelected ? 1.06 : 1) * snapScale;
        ctx.translate(sx + mismatchJitterX * 0.35, sy);
        ctx.scale(effScale, effScale);
        if (isSelected) {
          drawRoundRect(ctx, -cw / 2 + 6, -ch / 2 + 6, cw, ch, 5, THEME.HARD_SHADOW);
        }
        this.drawPlayerCard(ctx, club, player, {
          x: -cw / 2,
          y: -ch / 2,
          w: cw,
          h: ch,
          roleLabel,
          roleBg: roleBadgeBg,
          roleFg: '#FFFFFF',
          borderColor: isSelected ? THEME.LIME : fitBorder,
          bgColor: isSelected ? '#FFFDF7' : isBlocked ? '#FEE2E2' : dragFitColor === THEME.LIME ? '#ECFCCB' : !lineFit ? '#FEF2F2' : THEME.PAPER_CREAM,
          borderWidth: isSelected || dragFitColor || isBlocked || !lineFit ? 2.4 : 1.5,
          fam,
          isCaptain: player.id === captainId,
          statusBadge: isBlocked
            ? { text: isSuspended ? t('tactics.badge_ban') : t('tactics.badge_inj'), bg: THEME.RED, fg: '#FFFFFF' }
            : !lineFit
            ? { text: t('tactics.badge_oop'), bg: THEME.RED, fg: '#FFFFFF' }
            : undefined,
          detailed: false,
          shadowOffset: isSelected ? 0 : 3,
          magnetPinColor,
        });
      } else {
        this.drawPlayerCard(ctx, club, player, {
          x: sx + mismatchJitterX * 0.35 - cw / 2,
          y: sy - ch / 2,
          w: cw,
          h: ch,
          roleLabel,
          roleBg: roleBadgeBg,
          roleFg: '#FFFFFF',
          borderColor: fitBorder,
          bgColor: isBlocked ? '#FEE2E2' : dragFitColor === THEME.LIME ? '#ECFCCB' : !lineFit ? '#FEF2F2' : THEME.PAPER_CREAM,
          borderWidth: dragFitColor || isBlocked || !lineFit ? 2.4 : 1.5,
          fam,
          isCaptain: player.id === captainId,
          statusBadge: isBlocked
            ? { text: isSuspended ? t('tactics.badge_ban') : t('tactics.badge_inj'), bg: THEME.RED, fg: '#FFFFFF' }
            : !lineFit
            ? { text: t('tactics.badge_oop'), bg: THEME.RED, fg: '#FFFFFF' }
            : undefined,
          detailed: false,
          shadowOffset: 3,
          magnetPinColor,
        });
      }
      ctx.restore();

      if (!lineFit && !isBeingDragged) {
        const crossX = sx + mismatchJitterX;
        ctx.save();
        ctx.strokeStyle = THEME.RED;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(crossX - cw / 2 + 6, sy - ch / 2 + 6);
        ctx.lineTo(crossX - cw / 2 + 18, sy - ch / 2 + 18);
        ctx.moveTo(crossX - cw / 2 + 18, sy - ch / 2 + 6);
        ctx.lineTo(crossX - cw / 2 + 6, sy - ch / 2 + 18);
        ctx.stroke();
        ctx.restore();
      } else if (fam < 35 && !isBeingDragged) {
        ctx.fillStyle = THEME.GOLD;
        ctx.fillRect(sx - cw / 2 + 2, sy - ch / 2 + 6, 3, ch - 12);
      }

      this.starterBoxes.push({ idx: i, x: sx - cw / 2, y: sy - ch / 2, w: cw, h: ch, cx: sx, cy: sy, playerId: pid, blocked: isBlocked });
    });

    // 轻点首发球员：原地弹出 3 个首发专属操作（详情 / 设队长 / 职责）
    if (selectedStarter && this.selectedStarterIdx !== null && !activeDrag) {
      const sIdx = this.selectedStarterIdx;
      const coord = slotCoords[sIdx];
      const slotRole = slots[sIdx]?.role;
      const dutyOptions = slotRole ? ROLE_DUTY_OPTIONS[slotRole] : undefined;
      const curDuty = club.slotDuties?.[sIdx] ?? 'default';
      if (coord) {
        const hasDuties = !!(dutyOptions && dutyOptions.length > 0);
        const popW = 276;
        const popH = hasDuties ? 124 : 84;
        const popX = Math.max(pitchX + 6, Math.min(pitchX + pitchW - popW - 6, Math.round(coord.x - popW / 2)));
        const placeAbove = coord.y + 42 + popH > pitchY + pitchH - 6;
        const popY = placeAbove ? Math.round(coord.y - 42 - popH) : Math.round(coord.y + 42);
        this.popoverBox = { x: popX, y: popY, w: popW, h: popH };

        drawPrintCard(ctx, popX, popY, popW, popH, { paper: false, radius: 8, shadowOffset: 6, strokeColor: THEME.GOLD_LIGHT, lineWidth: 1.8 });
        hits.add(popX, popY, popW, popH, () => {});

        const tipX = Math.max(popX + 16, Math.min(popX + popW - 16, coord.x));
        ctx.save();
        ctx.fillStyle = THEME.GOLD_LIGHT;
        ctx.beginPath();
        if (placeAbove) {
          ctx.moveTo(tipX - 6, popY + popH);
          ctx.lineTo(tipX + 6, popY + popH);
          ctx.lineTo(tipX, popY + popH + 6);
        } else {
          ctx.moveTo(tipX - 6, popY);
          ctx.lineTo(tipX + 6, popY);
          ctx.lineTo(tipX, popY - 6);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        const shirtTxt = selectedStarter.shirtNumber ? `#${selectedStarter.shirtNumber} ` : '';
        drawText(ctx, fitText(ctx, `${shirtTxt}${getPlayerDisplayName(selectedStarter)}`, popW - 110, 14, true, true), popX + 12, popY + 19, { size: 14, bold: true, color: THEME.PAPER_CREAM });
        drawText(ctx, `${slotRole} · CA ${selectedStarter.ca}`, popX + popW - 42, popY + 19, { size: 12, bold: true, color: THEME.GOLD_LIGHT, align: 'right', mono: true });
        drawButton(ctx, hits, popX + popW - 34, popY + 6, 26, 26, '×', () => {
          this.selectedStarterIdx = null;
        }, { variant: 'ghost', fontSize: 13 });

        const isAlreadyCap = selectedStarter.id === captainId;
        drawButton(ctx, hits, popX + 12, popY + 38, 122, 32, t('tactics.btn_player_info'), () => {
          actions.onInspectPlayer(selectedStarter);
        }, { variant: 'primary', icon: 'chart', fontSize: 12 });
        drawButton(ctx, hits, popX + 142, popY + 38, 122, 32, isAlreadyCap ? t('tactics.btn_cap_now') : t('tactics.btn_set_cap'), () => {
          if (!isAlreadyCap) {
            league.setCaptain(selectedStarter.id);
            actions.onSave();
          }
        }, { variant: isAlreadyCap ? 'gold' : 'ghost', disabled: isAlreadyCap, fontSize: 12 });

        if (hasDuties && dutyOptions) {
          drawText(ctx, t('tactics.duty_label'), popX + 12, popY + 95, { size: 12, color: THEME.TX3 });
          const availW = popW - 56;
          const gap = 4;
          const btnW = Math.floor((availW - gap * (dutyOptions.length - 1)) / dutyOptions.length);
          dutyOptions.forEach((opt, di) => {
            const bx = popX + 46 + di * (btnW + gap);
            drawButton(ctx, hits, bx, popY + 80, btnW, 30, opt.label.slice(0, 4), () => {
              league.setClubSlotDuty(sIdx, opt.duty);
              actions.onSave();
            }, { active: curDuty === opt.duty, fontSize: 12 });
          });
        }
      }
    }

    if (hoveredLink) {
      const tx = Math.max(pitchX + 4, Math.min(pitchX + pitchW - 232, hoveredMidX - 116));
      const ty = Math.max(pitchY + 6, hoveredMidY - 68);
      const lk = hoveredLink.link;
      drawPrintCard(ctx, tx, ty, 232, 60, { paper: false, radius: 6, shadowOffset: 4, strokeColor: THEME.GOLD_LIGHT, lineWidth: 1.5 });
      const titleTxt = lk.title ? `${hoveredLink.defaultLabel} · ${lk.title}` : hoveredLink.defaultLabel;
      const pAName = getPlayerDisplayName(hoveredLink.playerA).slice(0, 8);
      const pBName = getPlayerDisplayName(hoveredLink.playerB).slice(0, 8);
      drawText(ctx, fitText(ctx, `${pAName} × ${pBName}`, 120, 12.5, true), tx + 10, ty + 18, { size: 12.5, bold: true, color: THEME.PAPER_CREAM });
      drawText(ctx, titleTxt, tx + 222, ty + 18, { size: 12, bold: true, color: THEME.GOLD_LIGHT, align: 'right' });
      drawText(ctx, t('tactics.chem_line', { score: Math.round(lk.score), m: lk.matches, p: lk.passes, a: lk.assists }), tx + 10, ty + 42, {
        size: 12,
        color: THEME.LIME,
        mono: true,
      });
    }

    // ==================== 右辅助区：黄铜夹头教练替补名册夹板 (x: 740..1264, w: 524, y: 138..704, h: 566) ====================
    const starterSet = new Set(club.starterIds);
    const allBench = club.squad
      .filter(p => !starterSet.has(p.id))
      .sort((a, b) => b.ca - a.ca);
    const matchBenchPos = (r: string) => {
      if (this.benchFilter === 'ALL') return true;
      if (this.benchFilter === 'GK') return r === 'GK';
      if (this.benchFilter === 'DEF') return ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(r);
      if (this.benchFilter === 'MID') return ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(r);
      return ['LW', 'RW', 'ST'].includes(r);
    };
    const benchSquad = allBench.filter(p => matchBenchPos(p.role));

    const bxPanel = 740;
    const byPanel = 138;
    const bwPanel = 524;
    const bhPanel = 566;
    drawPrintCard(ctx, bxPanel, byPanel, bwPanel, bhPanel, {
      paper: false,
      glass: true,
      topBandColor: THEME.BRASS,
      topBandHeight: 5,
      radius: 8,
      shadowOffset: 4,
      strokeColor: THEME.HUD_BORDER,
      lineWidth: 1.5,
    });
    // 顶部居中黄铜金属夹头 + 两侧铆钉（与门户页主教练夹板统一工艺）
    drawRoundRect(ctx, bxPanel + bwPanel / 2 - 64, byPanel - 6, 128, 15, 2, THEME.BRASS, THEME.INK_LINE, 2);
    ctx.fillStyle = THEME.INK_LINE;
    ctx.beginPath();
    ctx.arc(bxPanel + bwPanel / 2 - 48, byPanel + 1.5, 2.2, 0, Math.PI * 2);
    ctx.arc(bxPanel + bwPanel / 2 + 48, byPanel + 1.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    drawText(ctx, t('tactics.dugout_title', { n: allBench.length }), 758, 163, { size: 15, bold: true, color: THEME.GOLD_LIGHT });
    drawText(
      ctx,
      t('tactics.dugout_hint'),
      1246,
      163,
      { size: 12, color: THEME.TX3, align: 'right' }
    );

    const benchFilters: Array<['ALL' | 'GK' | 'DEF' | 'MID' | 'ATT', string]> = [
      ['ALL', t('tactics.filter_all', { n: allBench.length })],
      ['GK', t('tactics.filter_gk')],
      ['DEF', t('tactics.filter_def')],
      ['MID', t('tactics.filter_mid')],
      ['ATT', t('tactics.filter_att')],
    ];
    benchFilters.forEach(([fk, fl], fi) => {
      const fx = 758 + fi * 68;
      drawButton(ctx, hits, fx, 180, 62, 28, fl, () => {
        this.benchFilter = fk;
        this.benchPage = 0;
      }, { active: this.benchFilter === fk, fontSize: 12 });
    });

    drawButton(ctx, hits, 1138, 180, 108, 28, t('tactics.best_xi'), () => {
      league.updateUserTactics(club.formation, club.style);
      this.selectedStarterIdx = null;
      actions.onSave();
    }, { variant: 'gold', fontSize: 12 });

    const cols = 2;
    const pageSize = 6;
    const totalPages = Math.max(1, Math.ceil(benchSquad.length / pageSize));
    if (this.benchPage >= totalPages) this.benchPage = totalPages - 1;
    const visibleBench = benchSquad.slice(this.benchPage * pageSize, (this.benchPage + 1) * pageSize);

    visibleBench.forEach((p, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cw = 240;
      const ch = 134;
      const cx = 758 + col * 248;
      const cy = 218 + row * 142;

      const isDraggingThis = activeDrag?.kind === 'bench' && activeDrag.player.id === p.id;
      const isHovBench = hits.isHovered(cx, cy, cw, ch);
      const isSuspended = (p.suspendedRounds ?? 0) > 0;
      const isInjured = (p.injuredRounds ?? 0) > 0;
      const isBlocked = isSuspended || isInjured;
      const fam = league.getPlayerFamiliarity(p, club.formation);

      const statusBadge = isBlocked
        ? { text: isSuspended ? t('tactics.badge_ban') : t('tactics.badge_inj'), bg: THEME.RED, fg: '#FFFFFF' }
        : p.strainWarning
        ? { text: t('tactics.badge_tired'), bg: '#B45309', fg: '#FEF3C7' }
        : p.morale === 'high'
        ? { text: t('tactics.badge_high'), bg: '#166534', fg: '#ECFCCB' }
        : p.morale === 'low'
        ? { text: t('tactics.badge_low'), bg: THEME.RED, fg: '#FFFFFF' }
        : p.isNewSigning
        ? { text: t('tactics.badge_new'), bg: '#1D4ED8', fg: '#FFFFFF' }
        : undefined;

      ctx.save();
      if (isDraggingThis) ctx.globalAlpha = 0.35;
      // 视觉降噪：替补卡使用深松暖暗底（#142B22），将最亮暖纸视觉焦点留给左侧球场首发磁贴
      this.drawPlayerCard(ctx, club, p, {
        x: cx,
        y: cy,
        w: cw,
        h: ch,
        roleLabel: p.role,
        roleBg: tierColor(p.tier),
        roleFg: '#FFFFFF',
        borderColor: isBlocked ? THEME.RED : isHovBench ? THEME.BRASS : 'rgba(244, 239, 228, 0.16)',
        bgColor: isBlocked ? 'rgba(59, 22, 24, 0.78)' : isHovBench ? 'rgba(26, 54, 43, 0.78)' : 'rgba(16, 36, 28, 0.66)',
        borderWidth: isBlocked || isHovBench ? 2 : 1.3,
        fam,
        statusBadge,
        detailed: true,
        shadowOffset: 2,
        darkCard: true,
      });
      ctx.restore();

      this.benchBoxes.push({ x: cx, y: cy, w: cw, h: ch, player: p, blocked: isBlocked });
    });

    if (totalPages > 1) {
      drawButton(ctx, hits, 758, 658, 112, 32, t('tactics.prev_page'), () => {
        this.benchPage = Math.max(0, this.benchPage - 1);
      }, { disabled: this.benchPage === 0, fontSize: 12.5 });
      drawText(ctx, t('tactics.page_info', { cur: this.benchPage + 1, total: totalPages, n: benchSquad.length }), 1002, 674, {
        size: 12.5,
        color: THEME.TX2,
        align: 'center',
      });
      drawButton(ctx, hits, 1134, 658, 112, 32, t('tactics.next_page'), () => {
        this.benchPage = Math.min(totalPages - 1, this.benchPage + 1);
      }, { disabled: this.benchPage >= totalPages - 1, fontSize: 12.5 });
    } else {
      drawText(ctx, t('tactics.filtered_count', { n: benchSquad.length }), 1002, 674, {
        size: 12.5,
        color: THEME.TX3,
        align: 'center',
      });
    }

    if (activeDrag && !this.styleModalOpen && !this.presetModalOpen) {
      const gp = activeDrag.player;
      const gW = 126;
      const gH = 68;
      const gx = activeDrag.x - gW / 2;
      const gy = activeDrag.y - gH / 2 - 36;
      ctx.save();
      ctx.globalAlpha = 0.92;
      this.drawPlayerCard(ctx, club, gp, {
        x: gx,
        y: gy,
        w: gW,
        h: gH,
        roleLabel: gp.role,
        roleBg: '#166534',
        roleFg: '#FFFFFF',
        borderColor: THEME.LIME,
        bgColor: '#FFFDF7',
        borderWidth: 2.5,
        fam: league.getPlayerFamiliarity(gp, club.formation),
        detailed: false,
        shadowOffset: 8,
      });
      ctx.restore();
    }

    ctx.restore();

    if (this.scoutPopoverOpen && oppClub && oppBrief) {
      this.renderScoutPopover(ctx, hits, oppClub, oppBrief, weatherInfo);
    }

    if (this.styleModalOpen) {
      this.renderStyleModal(ctx, hits, league, actions);
    } else if (this.presetModalOpen) {
      this.renderPresetModal(ctx, hits, league, actions);
    }
  }

  /**
   * 下轮对手球探便签详情浮层（点击顶栏球探便利贴展开）
   */
  private renderScoutPopover(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    oppClub: ReturnType<LeagueManager['getUserClub']>,
    brief: ReturnType<LeagueManager['getOpponentBriefing']>,
    weatherInfo: { label: string; tip: string; color: string } | null
  ): void {
    const px = 672;
    const py = 132;
    const pw = 368;
    const ph = 210;
    hits.add(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h, () => {
      this.scoutPopoverOpen = false;
    });
    drawPrintCard(ctx, px, py, pw, ph, {
      paper: true,
      topBandColor: THEME.VERMILION,
      topBandHeight: 26,
      radius: 6,
      shadowOffset: 6,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2.2,
    });
    hits.add(px, py, pw, ph, () => {});

    drawText(ctx, t('tactics.scout_header'), px + 14, py + 13, {
      size: 12,
      bold: true,
      color: THEME.PAPER_CREAM,
      mono: true,
    });
    drawButton(ctx, hits, px + pw - 32, py + 3, 24, 20, '×', () => {
      this.scoutPopoverOpen = false;
    }, { variant: 'ghost', fontSize: 12 });

    drawClubCrest(ctx, px + 32, py + 56, 18, oppClub);
    drawText(ctx, getClubDisplayName(oppClub), px + 58, py + 47, { size: 15.5, bold: true, color: THEME.PAPER_INK });
    drawText(ctx, `${oppClub.formation} · ${tStyleName(oppClub.style)}${brief.ecoTag ? ` · ${brief.ecoTag}` : ''}`, px + 58, py + 68, {
      size: 12.5,
      bold: true,
      color: THEME.PAPER_MUTED,
    });
    const oppStyleImg = AssetLoader.get(STYLE_ICON_ART[oppClub.style]);
    if (oppStyleImg && typeof ctx.drawImage === 'function') {
      ctx.drawImage(oppStyleImg, px + pw - 52, py + 36, 36, 36);
    }

    drawRoundRect(ctx, px + 14, py + 86, pw - 28, 110, 6, THEME.PAPER_WARM, THEME.INK_LINE, 1.4);
    drawText(ctx, t('tactics.scout_weak', { text: brief.weakLineLabel }), px + 24, py + 104, { size: 12.5, bold: true, color: THEME.VERMILION });
    drawText(ctx, fitText(ctx, t('tactics.scout_threat', { text: brief.keyThreat }), pw - 48, 12.5), px + 24, py + 126, { size: 12.5, color: THEME.PAPER_INK });
    drawWrappedText(ctx, t('tactics.scout_tip', { text: brief.counterTip }), px + 24, py + 142, pw - 48, 18, { size: 12.5, bold: true, color: '#166534', maxLines: 2 });
    if (weatherInfo) {
      drawText(ctx, t('tactics.scout_weather', { label: weatherInfo.label, tip: fitText(ctx, weatherInfo.tip, 210, 12) }), px + 24, py + 184, {
        size: 12,
        color: THEME.PAPER_MUTED,
      });
    }
  }

  /**
   * 独立抽屉浮层：三大防线体系 × 16 阵型 + 六大战术风格（接入 icon_sys_* / icon_style_*）+ 实时迷你磁力球场预览
   */
  private renderStyleModal(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: { onSave: () => void }
  ): void {
    ctx.fillStyle = 'rgba(7, 16, 12, 0.86)';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    hits.clear();

    const mx = 110;
    const my = 56;
    const mw = 1060;
    const mh = 608;
    drawPrintCard(ctx, mx, my, mw, mh, { paper: false, radius: 12, shadowOffset: 6, strokeColor: THEME.BORDER_GOLD, lineWidth: 2 });

    const club = league.getUserClub();
    drawText(ctx, t('tactics.style_modal_title'), mx + 28, my + 34, { size: 20, bold: true, color: THEME.GOLD_LIGHT });
    drawText(ctx, t('tactics.style_modal_sub'), mx + 28, my + 58, { size: 12.5, color: THEME.TX2 });
    drawButton(ctx, hits, mx + mw - 118, my + 20, 94, 34, t('tactics.done_return'), () => {
      this.styleModalOpen = false;
    }, { variant: 'gold', fontSize: 12.5 });

    drawPrintCard(ctx, mx + 28, my + 82, 540, 498, { paper: false, radius: 10, shadowOffset: 3, strokeColor: THEME.BORDER, lineWidth: 1.5 });
    drawText(ctx, t('tactics.sec1_title'), mx + 46, my + 106, { size: 14.5, bold: true, color: THEME.GOLD_LIGHT });

    const curSys = this.activeSysTab ?? getDefenseSystem(club.formation);
    SYS_LIST.forEach((sys, si) => {
      const bx = mx + 46 + si * 170;
      const by = my + 122;
      const bw = 162;
      const bh = 34;
      const isAct = curSys === sys;
      const hov = hits.isHovered(bx, by, bw, bh);
      drawRoundRect(
        ctx,
        bx,
        by,
        bw,
        bh,
        5,
        isAct ? THEME.BG_PITCH_ALT : hov ? THEME.BG_CARD_HOVER : THEME.BG_DEEP,
        isAct ? THEME.LIME : THEME.INK_LINE,
        2
      );
      const sysImg = AssetLoader.get(SYS_ICON_ART[sys]);
      if (sysImg && typeof ctx.drawImage === 'function') {
        ctx.drawImage(sysImg, bx + 8, by + 6, 22, 22);
      }
      const label = sys === '4-back' ? t('tactics.sys_4') : sys === '3-back' ? t('tactics.sys_3') : t('tactics.sys_5');
      drawText(ctx, label, bx + (sysImg ? 36 : bw / 2), by + 17, {
        size: 12.5,
        bold: true,
        color: isAct ? THEME.LIME : THEME.TX1,
        align: sysImg ? 'left' : 'center',
      });
      hits.addTouchTarget(bx, by, bw, bh, () => {
        SoundEngine.playClick();
        this.activeSysTab = sys;
      });
    });

    const sysForms = FORMATION_SYSTEMS[curSys].formations;
    sysForms.forEach((f, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      drawButton(
        ctx,
        hits,
        mx + 46 + col * 256,
        my + 168 + row * 38,
        244,
        32,
        f,
        () => {
          league.updateUserTactics(f, club.style);
          league.markTutorialStep('tactics');
          this.activeSysTab = getDefenseSystem(f);
          this.selectedStarterIdx = null;
          actions.onSave();
        },
        { active: club.formation === f, fontSize: 13 }
      );
    });

    drawText(ctx, t('tactics.sec2_title'), mx + 46, my + 344, { size: 14.5, bold: true, color: THEME.GOLD_LIGHT });
    STYLE_LIST.forEach((s, idx) => {
      const preset = TACTICAL_PRESETS[s];
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = mx + 46 + col * 256;
      const by = my + 364 + row * 58;
      const bw = 244;
      const bh = 48;
      const isAct = club.style === s;
      const hov = hits.isHovered(bx, by, bw, bh);
      drawRoundRect(ctx, bx + 2, by + 2, bw, bh, 6, THEME.HARD_SHADOW);
      drawRoundRect(
        ctx,
        bx,
        by,
        bw,
        bh,
        6,
        isAct ? THEME.BG_PITCH_ALT : hov ? THEME.BG_CARD_HOVER : THEME.BG_DEEP,
        isAct ? THEME.LIME : hov ? THEME.BRASS : THEME.INK_LINE,
        isAct ? 2.2 : 1.8
      );
      const sImg = AssetLoader.get(STYLE_ICON_ART[s]);
      if (sImg && typeof ctx.drawImage === 'function') {
        ctx.drawImage(sImg, bx + 10, by + 8, 32, 32);
      }
      const tx = sImg ? bx + 50 : bx + 14;
      drawText(ctx, tStyleName(s), tx, by + 18, { size: 13.5, bold: true, color: isAct ? THEME.LIME : THEME.TX1 });
      drawText(
        ctx,
        t('tactics.style_meta', { lh: `${preset.lineHeight >= 0 ? '+' : ''}${preset.lineHeight}`, pr: Math.round(preset.pressIntensity * 100) }),
        tx,
        by + 36,
        { size: 12, color: isAct ? THEME.GOLD_LIGHT : THEME.TX3, mono: true }
      );
      hits.addTouchTarget(bx, by, bw, bh, () => {
        SoundEngine.playClick();
        league.updateUserTactics(club.formation, s, club.starterIds);
        league.markTutorialStep('tactics');
        actions.onSave();
      });
    });

    const activePreset = TACTICAL_PRESETS[club.style];
    const mastery = league.getTacticalMastery();
    const formLv = Math.min(3, (mastery.formations[club.formation] ?? 0) >= 15 ? 3 : (mastery.formations[club.formation] ?? 0) >= 6 ? 2 : 1);
    const styleLv = Math.min(3, (mastery.styles[club.style] ?? 0) >= 15 ? 3 : (mastery.styles[club.style] ?? 0) >= 6 ? 2 : 1);

    // 右上：实时迷你磁力阵型预览 + 4 项战术参数
    drawPrintCard(ctx, mx + 586, my + 82, 446, 268, { paper: false, radius: 10, shadowOffset: 3, strokeColor: THEME.BORDER_GOLD, lineWidth: 1.5 });
    drawText(ctx, `${club.formation} · ${tStyleName(club.style)}`, mx + 604, my + 108, { size: 15, bold: true, color: THEME.GOLD_LIGHT });
    drawBadge(ctx, mx + 822, my + 96, 94, 24, t('tactics.style_lv', { lv: styleLv }), styleLv >= 2 ? '#14532D' : THEME.BG_DEEP, styleLv >= 2 ? THEME.LIME : THEME.TX2);
    drawBadge(ctx, mx + 922, my + 96, 94, 24, t('tactics.form_lv', { lv: formLv }), formLv >= 2 ? '#14532D' : THEME.BG_DEEP, formLv >= 2 ? THEME.LIME : THEME.TX2);

    // 迷你磁力球场预览
    this.drawMiniPitchPreview(ctx, mx + 602, my + 130, 168, 206, club.formation, club.style);

    const styleBars: Array<[string, number, string, string]> = [
      [t('tactics.bar_line'), (activePreset.lineHeight + 8) / 16, `${activePreset.lineHeight >= 0 ? '+' : ''}${activePreset.lineHeight}m`, '#38BDF8'],
      [t('tactics.bar_press'), (activePreset.pressIntensity - 0.5) / 1.0, `${Math.round(activePreset.pressIntensity * 100)}%`, THEME.RED_LIGHT],
      [t('tactics.bar_tempo'), (activePreset.tempo - 0.7) / 0.6, `${activePreset.tempo.toFixed(2)}x`, THEME.GOLD_LIGHT],
      [t('tactics.bar_direct'), activePreset.directness, `${Math.round(activePreset.directness * 100)}%`, THEME.LIME],
    ];
    styleBars.forEach(([lbl, ratio, txt, col], si) => {
      const sy = my + 148 + si * 48;
      const pct = Math.max(0.08, Math.min(1, ratio));
      drawText(ctx, lbl, mx + 784, sy, { size: 12.5, color: THEME.TX2 });
      drawText(ctx, txt, mx + 1014, sy, { size: 12.5, bold: true, color: col, align: 'right', mono: true });
      drawRoundRect(ctx, mx + 784, sy + 14, 230, 10, 4, THEME.BG_DEEP);
      drawRoundRect(ctx, mx + 784, sy + 14, Math.round(pct * 230), 10, 4, col);
    });

    // 右下：当前首发三线实时战力 + 下轮克制提示
    const lineRatings = this.getLineRatings(league);
    drawPrintCard(ctx, mx + 586, my + 368, 446, 212, { paper: false, radius: 10, shadowOffset: 3, strokeColor: THEME.BORDER, lineWidth: 1.5 });
    drawText(ctx, t('tactics.line_power_title'), mx + 606, my + 394, { size: 15, bold: true, color: THEME.GOLD_LIGHT });
    const lines: Array<[string, number, string, 'sword' | 'ball' | 'shield']> = [
      [t('tactics.line_att'), lineRatings.att, THEME.RED_LIGHT, 'sword'],
      [t('tactics.line_mid_rating'), lineRatings.mid, '#38BDF8', 'ball'],
      [t('tactics.line_def'), lineRatings.def, THEME.LIME, 'shield'],
    ];
    lines.forEach(([lbl, val, col, ic], li) => {
      const ly = my + 432 + li * 38;
      drawIcon(ctx, ic, mx + 614, ly, 15, col);
      drawText(ctx, lbl, mx + 634, ly, { size: 13.5, color: THEME.TX2 });
      drawRoundRect(ctx, mx + 720, ly - 6, 224, 12, 5, THEME.BG_DEEP);
      drawRoundRect(ctx, mx + 720, ly - 6, Math.round((Math.min(99, val) / 99) * 224), 12, 5, col);
      drawText(ctx, `${val}`, mx + 1012, ly, { size: 14, bold: true, color: col, align: 'right', mono: true });
    });

    const nextFx = league.getUserCurrentFixture();
    const oppClub = nextFx
      ? league.getState().clubs.find(c => c.id === (nextFx.homeClubId === club.id ? nextFx.awayClubId : nextFx.homeClubId))
      : undefined;
    if (oppClub) {
      const brief = league.getOpponentBriefing(oppClub.id);
      drawRoundRect(ctx, mx + 604, my + 536, 410, 32, 5, THEME.BG_DEEP, THEME.BORDER_GOLD, 1.2);
      drawText(ctx, fitText(ctx, t('tactics.next_counter', { opp: getClubDisplayName(oppClub), style: tStyleName(oppClub.style), tip: brief.counterTip }), 392, 12), mx + 614, my + 552, {
        size: 12,
        color: THEME.GOLD_LIGHT,
      });
    }
  }

  private renderLoadoutStudio(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onNavigate: (tab: NavRailTab) => void;
      onSave: () => void;
    }
  ): void {
    const club = league.getUserClub();
    const ast = league.getV6Astrolabe();
    const rogue = league.getV6SeasonRogue();
    const cfg = league.getV6MatchRuntimeConfig();
    const activeSeg: V6CheckpointKey = ast.useUniversalPool ? 's1' : this.loadoutSeg;
    const poolEntries = league.getV6CheckpointDirectives(activeSeg);
    const poolIdSet = new Set(ast.checkpointPools[activeSeg] ?? []);

    const zColor = (z: 'ATT' | 'MID' | 'DEF') => (z === 'ATT' ? THEME.RED : z === 'MID' ? '#2B6BE6' : '#16A34A');
    const zLabel = (z: 'ATT' | 'MID' | 'DEF') => (z === 'ATT' ? t('tactics.zone_att') : z === 'MID' ? t('tactics.zone_mid') : t('tactics.zone_def'));
    const zShort = (z: 'ATT' | 'MID' | 'DEF') => (z === 'ATT' ? t('tactics.zone_att_short') : z === 'MID' ? t('tactics.zone_mid_short') : t('tactics.zone_def_short'));

    // ==================== 上半部左栏：90 分钟比赛脚本时间轴 + 四赛段指令槽 (x: 96..816, y: 136..332, w: 720, h: 196) ====================
    drawPrintCard(ctx, 96, 136, 720, 196, { paper: false, topBandColor: THEME.BRASS, topBandHeight: 4, radius: 10, shadowOffset: 4, strokeColor: THEME.BORDER_GOLD, lineWidth: 1.5 });
    drawText(ctx, t('tactics.loadout_header', { tp: cfg.checkpointTpBase, carry: cfg.maxCarryTp }), 112, 157, {
      size: 13,
      bold: true,
      color: THEME.GOLD_LIGHT,
    });

    drawButton(
      ctx,
      hits,
      392,
      143,
      98,
      28,
      ast.useUniversalPool ? t('tactics.uni_pool_on') : t('tactics.uni_pool_off'),
      () => {
        league.setV6UniversalPool(!ast.useUniversalPool);
        this.loadoutToast = !ast.useUniversalPool ? t('tactics.toast_uni_on') : t('tactics.toast_uni_off');
        actions.onSave();
      },
      { active: ast.useUniversalPool, fontSize: 12 }
    );

    // 90 分钟时间轴连线轨道（串联 4 个赛段节点）
    ctx.save();
    ctx.strokeStyle = 'rgba(216, 168, 66, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(516, 157);
    ctx.lineTo(680, 157);
    ctx.stroke();
    ctx.restore();

    V6_SEGMENTS.forEach((seg, si) => {
      const act = activeSeg === seg.key && !ast.useUniversalPool;
      const sxBtn = 498 + si * 50;
      drawButton(
        ctx,
        hits,
        sxBtn,
        143,
        45,
        28,
        seg.shortLabel,
        () => {
          if (ast.useUniversalPool) {
            league.setV6UniversalPool(false);
          }
          this.loadoutSeg = seg.key;
        },
        { active: act || (ast.useUniversalPool && si === 0), fontSize: 12 }
      );
    });

    drawButton(
      ctx,
      hits,
      704,
      143,
      100,
      28,
      t('tactics.auto_fill'),
      () => {
        const r = league.autoFillV6LoadoutForClub();
        SoundEngine.playRewardChime();
        this.loadoutToast = t('tactics.toast_auto_fill', {
          form: club.formation,
          style: tStyleName(club.style),
          dirs: r.filledDirectives,
          skills: r.filledSkills,
        });
        actions.onSave();
      },
      { variant: 'gold', fontSize: 12 }
    );

    const alignedStyle = getAligned12OClock(ast).style;
    const allowance = getCrossStyleAllowance(ast);
    const minExDirSlot = 4 - allowance.maxWildcardDirectives;
    const minExSkillSlot = 4 - allowance.maxWildcardSkills;
    // 4 个大号清晰指令槽位 (166 × 144)：按宗师印等级动态分配专属槽与跨流派绝活槽
    for (let i = 0; i < 4; i++) {
      const sx = 110 + i * 174;
      const sy = 178;
      const sw = 166;
      const sh = 144;
      const entry = poolEntries[i];
      const isWildcardSlot = i >= minExDirSlot;
      if (entry) {
        const { def, effectiveTpCost, satellites, enchant, isGreenSynergy, isOverclocked } = entry;
        const zc = zColor(def.zone);
        const isWild = !isDirectiveAllowedInExclusiveSlots(def, alignedStyle);
        const isSel = this.libMode === 'directives' && this.inspectDirectiveId === def.id;
        drawPrintCard(ctx, sx, sy, sw, sh, { paper: true, radius: 8, shadowOffset: isSel ? 5 : 3, strokeColor: isSel ? THEME.GOLD_LIGHT : isWild ? '#9333EA' : zc, lineWidth: isSel ? 2.2 : 1.6 });
        drawBadge(ctx, sx + 8, sy + 8, 52, 20, `${zLabel(def.zone)}·${def.tendency === 'ATK' ? t('tactics.tend_atk') : t('tactics.tend_def')}`, zc, '#FFFFFF');
        drawBadge(
          ctx,
          sx + 64,
          sy + 8,
          42,
          20,
          t('tactics.tp_cost', { cost: effectiveTpCost }),
          effectiveTpCost < def.tpCost ? '#166534' : THEME.PAPER_INK,
          THEME.GOLD_LIGHT
        );
        if (isWild) {
          drawBadge(ctx, sx + 109, sy + 8, 32, 20, t('tactics.badge_wild'), '#581C87', '#E9D5FF');
        } else if (isGreenSynergy) {
          drawBadge(ctx, sx + 109, sy + 8, 32, 20, t('tactics.badge_syn'), '#166534', THEME.LIME);
        }
        drawButton(ctx, hits, sx + sw - 26, sy + 6, 22, 22, '×', () => {
          league.toggleV6CheckpointCard(activeSeg, def.id);
          SoundEngine.playClick();
          actions.onSave();
        }, { variant: 'ghost', fontSize: 12 });

        const dirImg = AssetLoader.get(getDirectiveAssetId({ id: def.id, source: def.source, style: def.style, system: def.defenseSystem, tendency: def.tendency, zone: def.zone }));
        if (dirImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(sx + 8, sy + 34, 46, 46, 4);
          ctx.clip();
          ctx.drawImage(dirImg, sx + 8, sy + 34, 46, 46);
          ctx.restore();
          drawRoundRect(ctx, sx + 8, sy + 34, 46, 46, 4, undefined, THEME.INK_LINE, 1.5);
        }
        const titleX = dirImg ? sx + 60 : sx + 10;
        const titleMaxW = dirImg ? sw - 68 : sw - 16;
        drawText(ctx, fitText(ctx, def.name, titleMaxW, 13.5, true, true), titleX, sy + 46, {
          size: 13.5,
          bold: true,
          color: THEME.PAPER_INK,
        });
        drawText(ctx, fitText(ctx, `+ ${def.benefitSummary}`, titleMaxW, 12, false, true), titleX, sy + 68, {
          size: 12,
          color: '#166534',
        });
        if (enchant || satellites.length > 0) {
          const enchOrSat = enchant
            ? t('tactics.enchant_prefix', { name: V6_DIRECTIVE_ENCHANTS[enchant].name })
            : t('tactics.sat_prefix', { sats: satellites.join('+'), oc: isOverclocked ? t('tactics.oc_tag') : '' });
          drawText(ctx, fitText(ctx, enchOrSat, sw - 18, 12, false, true), sx + 10, sy + 108, {
            size: 12,
            color: enchant ? '#6D28D9' : '#9A6B12',
          });
        } else {
          const riskSegs = getDirectiveRiskDisplaySegments(def.id, ast, club.style);
          drawStrikeTextSegments(ctx, [{ text: '- ' }, ...riskSegs], sx + 10, sy + 101, sw - 18, 14, {
            size: 12,
            color: '#B91C1C',
            highlightColor: '#15803D',
            maxLines: 1,
            rawSize: true,
          });
        }

        hits.addTouchTarget(sx, sy + 30, sw, sh - 30, () => {
          this.libMode = 'directives';
          this.inspectDirectiveId = def.id;
        });
      } else {
        const emptyDirTitle = allowance.maxWildcardDirectives >= 4 ? t('tactics.slot_uni', { n: i + 1 }) : isWildcardSlot ? t('tactics.slot_wild', { n: i + 1 }) : t('tactics.slot_ex', { n: i + 1 });
        const emptyDirSub = allowance.maxWildcardDirectives >= 4 || isWildcardSlot ? t('tactics.slot_wild_sub') : t('tactics.slot_ex_sub', { style: tStyleName(alignedStyle) });
        drawPrintCard(ctx, sx, sy, sw, sh, { paper: false, radius: 8, shadowOffset: 2, strokeColor: isWildcardSlot ? '#A855F7' : THEME.BORDER, lineWidth: 1.2 });
        drawText(ctx, emptyDirTitle, sx + sw / 2, sy + 58, { size: 14, bold: true, color: isWildcardSlot ? '#E9D5FF' : THEME.TX3, align: 'center' });
        drawText(ctx, fitText(ctx, emptyDirSub, sw - 14, 12), sx + sw / 2, sy + 84, { size: 12, color: THEME.TX3, align: 'center' });
        hits.addTouchTarget(sx, sy, sw, sh, () => {
          this.libMode = 'directives';
        });
      }
    }

    // ==================== 上半部右栏：F1-F4 主动技槽 + 胡桃木托盘圣物 5 槽 (x: 826..1264, y: 136..332, w: 438, h: 196) ====================
    drawPrintCard(ctx, 826, 136, 438, 196, { paper: false, topBandColor: THEME.COBALT, topBandHeight: 4, radius: 8, shadowOffset: 4, strokeColor: THEME.INK_LINE, lineWidth: 2 });
    drawText(ctx, t('tactics.skills_header', { n: ast.equippedSkills.length }), 842, 155, { size: 13, bold: true, color: THEME.LIME });
    drawButton(ctx, hits, 1140, 142, 112, 26, t('tactics.browse_skills'), () => {
      this.libMode = 'skills';
      this.libPage = 0;
    }, { active: this.libMode === 'skills', fontSize: 12 });

    for (let i = 0; i < 4; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const sx = 840 + col * 208;
      const sy = 172 + row * 48;
      const sw = 200;
      const sh = 42;
      const sid = ast.equippedSkills[i];
      const sk = sid ? V6_ACTIVE_SKILL_MAP[sid] : undefined;
      const isWildcardSlot = i >= minExSkillSlot;
      if (sk && sid) {
        const br = ast.skillBranchChoice[sid] ?? 'A';
        const isWild = !isSkillAllowedInExclusiveSlots(sk, alignedStyle);
        const isOv = rogue.overloadedSkills.includes(sid);
        const isSel = this.libMode === 'skills' && this.inspectSkillId === sid;
        drawPrintCard(ctx, sx, sy, sw, sh, { paper: true, radius: 5, shadowOffset: 2, strokeColor: isSel ? THEME.VERMILION : isWild ? '#9333EA' : THEME.INK_LINE, lineWidth: isSel ? 2.2 : 1.8 });
        const skImg = AssetLoader.get(getSkillAssetId(sk.id, sk.style, sk.tendency));
        if (skImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.translate(sx + 20, sy + 21);
          ctx.rotate((i % 2 === 0 ? -2 : 2) * Math.PI / 180);
          ctx.drawImage(skImg, -16, -16, 32, 32);
          ctx.restore();
        }
        const skTextX = skImg ? sx + 38 : sx + 37;
        if (!skImg) drawBadge(ctx, sx + 5, sy + 5, 28, 17, `F${i + 1}`, THEME.BG_PANEL, isWild ? '#E9D5FF' : THEME.LIME);
        drawText(ctx, fitText(ctx, `F${i + 1}${isWild ? t('tactics.skill_wild_tag') : ''} ${sk.name}`, 100, 12, true, true), skTextX, sy + 14, { size: 12, bold: true, color: isWild ? '#581C87' : THEME.PAPER_INK });
        drawText(ctx, fitText(ctx, isOv ? t('tactics.skill_dual') : `${br === 'B' ? sk.branchB.label : sk.branchA.label}`, 100, 12, false, true), skTextX, sy + 32, {
          size: 12,
          color: isOv ? THEME.VERMILION : THEME.COBALT,
        });
        drawButton(ctx, hits, sx + sw - 58, sy + 7, 32, 28, isOv ? 'AB' : t('tactics.skill_branch', { br }), () => {
          const nextBr = br === 'A' ? 'B' : 'A';
          league.setV6SkillBranch(sid, nextBr);
          SoundEngine.playClick();
          actions.onSave();
        }, { variant: 'primary', fontSize: 12 });
        drawButton(ctx, hits, sx + sw - 23, sy + 7, 18, 28, '×', () => {
          league.toggleV6EquippedSkill(sid);
          SoundEngine.playClick();
          actions.onSave();
        }, { variant: 'ghost', fontSize: 12 });
        hits.addTouchTarget(sx, sy, sw - 60, sh, () => {
          this.libMode = 'skills';
          this.inspectSkillId = sid;
        });
      } else {
        const emptySkLabel = allowance.maxWildcardSkills >= 4 ? t('tactics.skill_slot_uni', { n: i + 1 }) : isWildcardSlot ? t('tactics.skill_slot_wild', { n: i + 1 }) : t('tactics.skill_slot_ex', { n: i + 1 });
        drawPrintCard(ctx, sx, sy, sw, sh, { paper: false, radius: 5, shadowOffset: 2, strokeColor: isWildcardSlot ? '#A855F7' : THEME.INK_LINE, lineWidth: 1.5 });
        drawText(ctx, fitText(ctx, emptySkLabel, sw - 12, 12), sx + sw / 2, sy + 21, { size: 12, color: isWildcardSlot ? '#E9D5FF' : THEME.TX3, align: 'center' });
        hits.addTouchTarget(sx, sy, sw, sh, () => {
          this.libMode = 'skills';
          this.libPage = 0;
        });
      }
    }

    // 嵌入式胡桃木圣物陈列托盘
    const relics = rogue.seasonRelics.slice(0, 5);
    const relicTopY = 270;
    drawRoundRect(ctx, 836, relicTopY - 4, 418, 42, 6, '#231811', 'rgba(216, 168, 66, 0.42)', 1.4);
    let hoveredRelicTip = '';
    const rSlotW = 78;
    const rGap = 5;
    for (let ri = 0; ri < 5; ri++) {
      const rxS = 840 + ri * (rSlotW + rGap);
      const rId = relics[ri];
      const rDef = rId ? V6_RELICS[rId] : null;
      const isHov = hits.isHovered(rxS, relicTopY, rSlotW, 34);
      if (rDef && rId) {
        const rarCol = rDef.rarity === 'mythic' ? THEME.VERMILION : rDef.rarity === 'gold' ? THEME.BRASS : THEME.VIOLET;
        drawRoundRect(ctx, rxS + 2, relicTopY + 2, rSlotW, 34, 4, THEME.HARD_SHADOW);
        drawRoundRect(ctx, rxS, relicTopY, rSlotW, 34, 4, THEME.PAPER_CREAM, rarCol, 2);
        const rArtId = getRelicAssetId(rId);
        const rImg = rArtId ? AssetLoader.get(rArtId) : null;
        if (rImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.translate(rxS + 16, relicTopY + 17);
          ctx.rotate((ri % 2 === 0 ? -2 : 2) * Math.PI / 180);
          ctx.drawImage(rImg, -14, -14, 28, 28);
          ctx.restore();
          drawText(ctx, fitText(ctx, rDef.name, rSlotW - 34, 12, true, true), rxS + 32, relicTopY + 17, {
            size: 12,
            rawSize: true,
            bold: true,
            color: THEME.PAPER_INK,
          });
        } else {
          drawText(ctx, fitText(ctx, rDef.name, rSlotW - 8, 12, true, true), rxS + rSlotW / 2, relicTopY + 17, {
            size: 12,
            bold: true,
            color: THEME.PAPER_INK,
            align: 'center',
          });
        }
        const rLv = getRelicLevel(rogue, rId);
        const rDesc = getRelicDescAtLevel(rId, rLv);
        if (isHov || this.selectedRelicId === rId) {
          hoveredRelicTip = t('tactics.relic_tip', { name: rDef.name, lv: rLv, desc: rDesc });
        }
        hits.addTouchTarget(rxS, relicTopY, rSlotW, 34, () => {
          this.selectedRelicId = this.selectedRelicId === rId ? null : rId;
          this.loadoutToast = t('tactics.relic_toast', { name: rDef.name, lv: rLv, desc: rDesc });
          SoundEngine.playClick();
        });
      } else {
        ctx.save();
        drawRoundRect(ctx, rxS, relicTopY, rSlotW, 34, 4, '#15100C');
        ctx.strokeStyle = 'rgba(216, 168, 66, 0.25)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(rxS + 1, relicTopY + 1, rSlotW - 2, 32);
        ctx.restore();
        drawText(ctx, t('tactics.relic_slot', { n: ri + 1 }), rxS + rSlotW / 2, relicTopY + 17, { size: 12, color: THEME.TX3, align: 'center' });
      }
    }
    const borrowedTxt = rogue.borrowedFusion ? t('tactics.relic_borrowed', { name: V6_FUSION_MAP[rogue.borrowedFusion.id]?.name ?? '' }) : '';
    drawText(
      ctx,
      hoveredRelicTip ? fitText(ctx, hoveredRelicTip, 412, 12) : fitText(ctx, t('tactics.relic_footer', { n: relics.length, borrowed: borrowedTxt }), 412, 12),
      840,
      320,
      { size: 12, bold: !!hoveredRelicTip, color: hoveredRelicTip ? THEME.LIME : THEME.TX2 }
    );

    // ==================== 下半部左栏：已解锁牌库 / 绝技库浏览器 (x: 96..848, y: 342..704, w: 752, h: 362) ====================
    drawPrintCard(ctx, 96, 342, 752, 362, { paper: false, radius: 10, shadowOffset: 4, strokeColor: THEME.BORDER, lineWidth: 1.5 });
    drawButton(ctx, hits, 110, 350, 148, 28, t('tactics.lib_dirs', { n: ast.unlockedDirectives.length }), () => {
      this.libMode = 'directives';
      this.libPage = 0;
    }, { active: this.libMode === 'directives', fontSize: 12 });
    drawButton(ctx, hits, 264, 350, 148, 28, t('tactics.lib_skills', { n: ast.unlockedSkills.length }), () => {
      this.libMode = 'skills';
      this.libPage = 0;
    }, { active: this.libMode === 'skills', fontSize: 12 });

    if (this.libMode === 'directives') {
      const zTabs: Array<['ALL' | 'ATT' | 'MID' | 'DEF', string]> = [
        ['ALL', t('tactics.filter_z_all')],
        ['ATT', t('tactics.zone_att')],
        ['MID', t('tactics.zone_mid')],
        ['DEF', t('tactics.zone_def')],
      ];
      zTabs.forEach(([zk, zlbl], zi) => {
        drawButton(ctx, hits, 422 + zi * 46, 350, 42, 28, zlbl, () => {
          this.zoneFilter = zk;
          this.libPage = 0;
        }, { active: this.zoneFilter === zk, fontSize: 12 });
      });
      const tTabs: Array<['ALL' | 'ATK' | 'DEF', string]> = [
        ['ALL', t('tactics.filter_t_all')],
        ['ATK', t('tactics.tend_atk')],
        ['DEF', t('tactics.tend_def')],
      ];
      tTabs.forEach(([tk, tlbl], ti) => {
        drawButton(ctx, hits, 612 + ti * 38, 350, 34, 28, tlbl, () => {
          this.tendFilter = tk;
          this.libPage = 0;
        }, { active: this.tendFilter === tk, fontSize: 12 });
      });
    }

    drawButton(ctx, hits, 732, 350, 104, 28, t('tactics.go_meta'), () => {
      actions.onNavigate('meta');
    }, { variant: 'primary', fontSize: 12 });

    if (this.libMode === 'directives') {
      const filteredDirs = ast.unlockedDirectives
        .map(id => V6_DIRECTIVE_MAP[id])
        .filter((d): d is V6DirectiveDef => !!d)
        .filter(d => (this.zoneFilter === 'ALL' || d.zone === this.zoneFilter) && (this.tendFilter === 'ALL' || d.tendency === this.tendFilter))
        .sort((a, b) => {
          const synA = a.formation === club.formation || a.style === club.style ? 1 : 0;
          const synB = b.formation === club.formation || b.style === club.style ? 1 : 0;
          return synB !== synA ? synB - synA : a.tpCost - b.tpCost;
        });

      const pageSize = 8;
      const totalPages = Math.max(1, Math.ceil(filteredDirs.length / pageSize));
      const curPage = Math.min(this.libPage, totalPages - 1);
      const pageItems = filteredDirs.slice(curPage * pageSize, (curPage + 1) * pageSize);
      if (!this.inspectDirectiveId && pageItems[0]) this.inspectDirectiveId = pageItems[0].id;

      pageItems.forEach((d, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const cx = 112 + col * 364;
        const cy = 386 + row * 66;
        const cw = 354;
        const ch = 60;
        const isEq = poolIdSet.has(d.id);
        const isSel = this.inspectDirectiveId === d.id;
        const zc = zColor(d.zone);
        const isGreen = d.style === club.style || d.formation === club.formation;
        const ench = rogue.directiveEnchants[d.id];
        const satCount = rogue.overclockedDirectives.includes(d.id) ? 3 : (ast.directiveSatellites[d.id]?.length ?? 0);

        drawPrintCard(ctx, cx, cy, cw, ch, { paper: true, radius: 7, shadowOffset: 2, strokeColor: isSel ? THEME.GOLD_LIGHT : isEq ? '#16A34A' : zc, lineWidth: isSel ? 2 : 1.4 });
        const dImg = AssetLoader.get(getDirectiveAssetId({ id: d.id, source: d.source, style: d.style, system: d.defenseSystem, tendency: d.tendency, zone: d.zone }));
        if (dImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(cx + 8, cy + 8, 44, 44, 4);
          ctx.clip();
          ctx.drawImage(dImg, cx + 8, cy + 8, 44, 44);
          ctx.restore();
          drawRoundRect(ctx, cx + 8, cy + 8, 44, 44, 4, undefined, THEME.INK_LINE, 1.5);
        }
        const dOx = dImg ? 50 : 0;
        drawBadge(ctx, cx + 8 + dOx, cy + 7, 48, 18, `${zLabel(d.zone)}·${d.tendency === 'ATK' ? t('tactics.tend_atk') : t('tactics.tend_def')}`, zc, '#FFFFFF');
        drawBadge(ctx, cx + 60 + dOx, cy + 7, 36, 18, `${d.tpCost}TP`, THEME.PAPER_INK, THEME.GOLD_LIGHT);
        drawText(ctx, fitText(ctx, `${d.name}${satCount > 0 ? ` ★${satCount}` : ''}${ench ? ' ✦' : ''}`, 152 - dOx, 13, true, true), cx + 100 + dOx, cy + 16, {
          size: 13,
          bold: true,
          color: THEME.PAPER_INK,
        });
        if (isGreen) {
          drawText(ctx, t('tactics.badge_syn_full'), cx + cw - 78, cy + 16, { size: 12, bold: true, color: '#166534', align: 'right' });
        }
        drawText(ctx, fitText(ctx, `+${d.benefitSummary}`, cw - 92 - dOx, 12, false, true), cx + 10 + dOx, cy + 40, { size: 12, color: '#166534' });

        drawButton(ctx, hits, cx + cw - 72, cy + 15, 62, 30, isEq ? t('tactics.btn_equipped') : t('tactics.btn_equip'), () => {
          this.inspectDirectiveId = d.id;
          const res = league.toggleV6CheckpointCard(activeSeg, d.id);
          if (!res.ok) {
            SoundEngine.playWarning();
            this.loadoutToast = res.reason || t('tactics.toast_slots_full');
          } else {
            SoundEngine.playClick();
            actions.onSave();
          }
        }, { variant: isEq ? 'green' : 'primary', fontSize: 12 });

        hits.addTouchTarget(cx, cy, cw - 76, ch, () => {
          this.inspectDirectiveId = d.id;
        });
      });

      drawButton(ctx, hits, 332, 660, 78, 30, t('player.prev_page'), () => {
        this.libPage = Math.max(0, curPage - 1);
      }, { disabled: curPage === 0, fontSize: 12 });
      drawText(ctx, t('tactics.page_short', { cur: curPage + 1, total: totalPages }), 472, 675, { size: 12.5, color: THEME.TX2, align: 'center' });
      drawButton(ctx, hits, 536, 660, 78, 30, t('player.next_page'), () => {
        this.libPage = Math.min(totalPages - 1, curPage + 1);
      }, { disabled: curPage >= totalPages - 1, fontSize: 12 });
    } else {
      const unlockedSkills = ast.unlockedSkills
        .map(id => V6_ACTIVE_SKILL_MAP[id])
        .filter((s): s is NonNullable<typeof s> => !!s);
      const eqSet = new Set(ast.equippedSkills);
      const pageSize = 8;
      const totalPages = Math.max(1, Math.ceil(unlockedSkills.length / pageSize));
      const curPage = Math.min(this.libPage, totalPages - 1);
      const pageItems = unlockedSkills.slice(curPage * pageSize, (curPage + 1) * pageSize);
      if (!this.inspectSkillId && pageItems[0]) this.inspectSkillId = pageItems[0].id;

      pageItems.forEach((sk, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const cx = 112 + col * 364;
        const cy = 386 + row * 66;
        const cw = 354;
        const ch = 60;
        const isEq = eqSet.has(sk.id);
        const isSel = this.inspectSkillId === sk.id;
        drawPrintCard(ctx, cx, cy, cw, ch, { paper: true, radius: 7, shadowOffset: 2, strokeColor: isSel ? THEME.GOLD_LIGHT : isEq ? '#2B6BE6' : THEME.PAPER_INK, lineWidth: isSel ? 2 : 1.4 });
        const skImg = AssetLoader.get(getSkillAssetId(sk.id, sk.style, sk.tendency));
        if (skImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.translate(cx + 28, cy + 30);
          ctx.rotate((idx % 2 === 0 ? -2 : 2) * Math.PI / 180);
          ctx.drawImage(skImg, -21, -21, 42, 42);
          ctx.restore();
        }
        const sOx = skImg ? 48 : 0;
        drawBadge(ctx, cx + 8 + sOx, cy + 7, 74, 18, t('tactics.skill_cd', { cd: sk.cooldownMinutes, max: sk.maxPerMatch }), '#082F49', '#7DD3FC');
        drawText(ctx, fitText(ctx, sk.name, 176 - sOx, 13, true, true), cx + 86 + sOx, cy + 16, { size: 13, bold: true, color: THEME.PAPER_INK });
        drawText(ctx, fitText(ctx, `${sk.situationLabel} → ${sk.instantLabel}`, cw - 92 - sOx, 12, false, true), cx + 10 + sOx, cy + 40, {
          size: 12,
          color: '#1E3A8A',
        });
        drawButton(ctx, hits, cx + cw - 72, cy + 15, 62, 30, isEq ? t('tactics.btn_equipped') : t('tactics.btn_equip_skill'), () => {
          this.inspectSkillId = sk.id;
          const res = league.toggleV6EquippedSkill(sk.id);
          if (!res.ok) {
            SoundEngine.playWarning();
            this.loadoutToast = res.reason || t('tactics.toast_skill_slots_full');
          } else {
            SoundEngine.playClick();
            actions.onSave();
          }
        }, { variant: isEq ? 'green' : 'primary', fontSize: 12 });
        hits.addTouchTarget(cx, cy, cw - 76, ch, () => {
          this.inspectSkillId = sk.id;
        });
      });
    }

    if (this.loadoutToast) {
      drawText(ctx, fitText(ctx, this.loadoutToast, 210, 12), 116, 675, { size: 12, color: THEME.GOLD_LIGHT });
    }

    // ==================== 下半部右栏：选中手牌 / 绝技高清检视台（含 64×64 漫画/贴纸原画） ====================
    const ix = 858;
    const iy = 342;
    const iw = 406;
    const ih = 362;
    drawPrintCard(ctx, ix, iy, iw, ih, { paper: false, topBandColor: THEME.BRASS, topBandHeight: 4, radius: 10, shadowOffset: 4, strokeColor: THEME.BORDER_GOLD, lineWidth: 1.5 });

    if (this.libMode === 'directives') {
      const selId = this.inspectDirectiveId ?? ast.checkpointPools[activeSeg]?.[0] ?? ast.unlockedDirectives[0];
      const def = selId ? V6_DIRECTIVE_MAP[selId] : undefined;
      if (def) {
        const zc = zColor(def.zone);
        const isEq = poolIdSet.has(def.id);
        const isGreen = def.style === club.style || def.formation === club.formation;
        const isOc = rogue.overclockedDirectives.includes(def.id);
        const sats = isOc ? ['A', 'B', 'C'] : (ast.directiveSatellites[def.id] ?? []);
        const ench = rogue.directiveEnchants[def.id];

        const dArtImg = AssetLoader.get(getDirectiveAssetId({ id: def.id, source: def.source, style: def.style, system: def.defenseSystem, tendency: def.tendency, zone: def.zone }));
        if (dArtImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(ix + 16, iy + 14, 62, 62, 6);
          ctx.clip();
          ctx.drawImage(dArtImg, ix + 16, iy + 14, 62, 62);
          ctx.restore();
          drawRoundRect(ctx, ix + 16, iy + 14, 62, 62, 6, undefined, THEME.BRASS, 2);
        }
        const headX = dArtImg ? ix + 88 : ix + 18;
        drawBadge(ctx, headX, iy + 14, 66, 20, `${zLabel(def.zone)}·${def.tendency === 'ATK' ? t('tactics.tend_atk_full') : t('tactics.tend_def_full')}`, zc, '#FFFFFF');
        drawBadge(ctx, headX + 70, iy + 14, 46, 20, t('tactics.tp_cost', { cost: def.tpCost }), THEME.PAPER_INK, THEME.GOLD_LIGHT);
        if (isGreen) {
          drawBadge(ctx, headX + 120, iy + 14, 60, 20, t('tactics.badge_syn_full'), '#14532D', THEME.LIME);
        }
        drawText(ctx, fitText(ctx, isCJKLocale() ? `《${def.name}》` : def.name, iw - (headX - ix) - 18, 16, true, true), headX, iy + 48, { size: 16, bold: true, color: THEME.GOLD_LIGHT });
        const srcTxt = def.source === 'fusion' ? t('tactics.src_fusion') : def.formation ? t('tactics.src_form', { form: def.formation }) : tStyleName(def.style ?? 'balanced');
        drawText(ctx, t('tactics.dir_duration', { src: srcTxt, min: def.durationMinutes }), headX, iy + 68, { size: 12, color: THEME.TX2 });

        drawRoundRect(ctx, ix + 16, iy + 84, iw - 32, 42, 6, 'rgba(20, 83, 45, 0.35)', '#22C55E', 1);
        drawWrappedText(ctx, `+ ${def.benefitSummary}`, ix + 24, iy + 94, iw - 48, 16, { size: 12, bold: true, color: THEME.LIME, maxLines: 2 });

        drawRoundRect(ctx, ix + 16, iy + 132, iw - 32, 42, 6, 'rgba(127, 29, 29, 0.35)', THEME.RED_LIGHT, 1);
        const inspectRiskSegs = getDirectiveRiskDisplaySegments(def.id, ast, club.style);
        drawStrikeTextSegments(ctx, [{ text: '- ' }, ...inspectRiskSegs], ix + 24, iy + 142, iw - 48, 16, {
          size: 12,
          color: '#FCA5A5',
          highlightColor: '#4ADE80',
          maxLines: 2,
        });

        if (ench) {
          const ei = V6_DIRECTIVE_ENCHANTS[ench];
          drawRoundRect(ctx, ix + 16, iy + 179, iw - 32, 28, 6, 'rgba(59, 31, 110, 0.45)', '#C084FC', 1);
          drawText(ctx, fitText(ctx, t('tactics.enchant_detail', { name: ei.name, desc: ei.desc }), iw - 48, 12), ix + 24, iy + 193, { size: 12, bold: true, color: '#E9D5FF' });
        }

        const satStartY = ench ? iy + 212 : iy + 182;
        (['A', 'B', 'C'] as const).forEach((sk, si) => {
          const sDef = def.satellites[sk];
          const lit = sats.includes(sk);
          const sy2 = satStartY + si * 33;
          drawRoundRect(ctx, ix + 16, sy2, iw - 32, 29, 6, lit ? 'rgba(120, 53, 15, 0.4)' : THEME.BG_DEEP, lit ? THEME.GOLD_LIGHT : THEME.BORDER, 1);
          drawText(ctx, t('tactics.sat_line', { star: lit ? '★' : '☆', key: sk, desc: fitText(ctx, sDef.desc, iw - 124, 12) }), ix + 24, sy2 + 14.5, {
            size: 12,
            bold: lit,
            color: lit ? THEME.GOLD_LIGHT : THEME.TX2,
          });
          if (!lit) {
            drawButton(ctx, hits, ix + iw - 74, sy2 + 2.5, 52, 24, `+${sDef.cost}pt`, () => {
              const r = league.unlockV6DirectiveSatellite(def.id, sk);
              if (r.ok) {
                SoundEngine.playRewardChime();
                actions.onSave();
              } else {
                SoundEngine.playWarning();
                this.loadoutToast = r.reason || t('tactics.toast_no_pts');
              }
            }, { variant: 'ghost', fontSize: 12 });
          }
        });

        const targetPoolLabel = ast.useUniversalPool ? t('tactics.uni_pool_name') : (V6_SEGMENTS.find(s => s.key === activeSeg)?.range ?? '');
        drawButton(
          ctx,
          hits,
          ix + 16,
          iy + ih - 46,
          iw - 32,
          36,
          isEq ? t('tactics.btn_unequip_dir') : t('tactics.btn_equip_dir', { target: targetPoolLabel }),
          () => {
            const res = league.toggleV6CheckpointCard(activeSeg, def.id);
            if (!res.ok) {
              SoundEngine.playWarning();
              this.loadoutToast = res.reason || t('tactics.toast_slots_full');
            } else {
              SoundEngine.playClick();
              actions.onSave();
            }
          },
          { variant: isEq ? 'ghost' : 'gold', fontSize: 13 }
        );
      }
    } else {
      const skId = this.inspectSkillId ?? ast.equippedSkills[0] ?? ast.unlockedSkills[0];
      const sk = skId ? V6_ACTIVE_SKILL_MAP[skId] : undefined;
      if (sk && skId) {
        const isEq = ast.equippedSkills.includes(sk.id);
        const curBr = ast.skillBranchChoice[sk.id] ?? 'A';
        const isOv = rogue.overloadedSkills.includes(sk.id);

        const skArt = AssetLoader.get(getSkillAssetId(sk.id, sk.style, sk.tendency));
        if (skArt && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.translate(ix + 48, iy + 50);
          ctx.rotate(-3 * Math.PI / 180);
          ctx.drawImage(skArt, -32, -32, 64, 64);
          ctx.restore();
        }
        const skHeadX = skArt ? ix + 88 : ix + 18;
        drawBadge(ctx, skHeadX, iy + 16, 118, 22, t('tactics.skill_cd_full', { cd: sk.cooldownMinutes, max: sk.maxPerMatch }), '#082F49', '#7DD3FC');
        if (isOv) {
          drawStamp(ctx, t('tactics.stamp_dual'), ix + iw - 54, iy + 28, THEME.VERMILION, -6, 0.72);
        }
        drawText(ctx, fitText(ctx, isCJKLocale() ? `《${sk.name}》` : sk.name, iw - (skHeadX - ix) - 18, 16.5, true, true), skHeadX, iy + 52, { size: 16.5, bold: true, color: '#7DD3FC' });
        drawText(ctx, fitText(ctx, t('tactics.skill_trigger', { label: sk.situationLabel }), iw - (skHeadX - ix) - 18, 12.5, true, true), skHeadX, iy + 74, { size: 12.5, bold: true, color: THEME.GOLD_LIGHT });
        drawWrappedText(ctx, t('tactics.skill_instant', { label: sk.instantLabel, power: sk.powerLabel }), ix + 18, iy + 96, iw - 36, 18, { size: 12, color: THEME.TX1, maxLines: 2 });

        (['A', 'B'] as const).forEach((bk, bi) => {
          const bDef = bk === 'B' ? sk.branchB : sk.branchA;
          const act = isOv || curBr === bk;
          const by2 = iy + 148 + bi * 74;
          drawPrintCard(ctx, ix + 18, by2, iw - 36, 64, { paper: false, radius: 8, shadowOffset: 2, strokeColor: act ? '#38BDF8' : THEME.BORDER, lineWidth: 1.4 });
          drawText(ctx, t('tactics.branch_title', { key: bk, label: bDef.label, act: act ? t('tactics.branch_active') : '' }), ix + 28, by2 + 18, { size: 13, bold: true, color: act ? '#7DD3FC' : THEME.TX2 });
          drawWrappedText(ctx, bDef.desc, ix + 28, by2 + 38, iw - 56, 18, { size: 12, color: THEME.TX1, maxLines: 2 });
          hits.addTouchTarget(ix + 18, by2, iw - 36, 64, () => {
            league.setV6SkillBranch(sk.id, bk);
            SoundEngine.playClick();
            actions.onSave();
          });
        });

        drawButton(ctx, hits, ix + 18, iy + ih - 46, iw - 36, 36, isEq ? t('tactics.btn_unequip_skill') : t('tactics.btn_equip_skill_slot'), () => {
          const res = league.toggleV6EquippedSkill(sk.id);
          if (!res.ok) {
            SoundEngine.playWarning();
            this.loadoutToast = res.reason || t('tactics.toast_skill_slots_full');
          } else {
            SoundEngine.playClick();
            actions.onSave();
          }
        }, { variant: isEq ? 'ghost' : 'gold', fontSize: 13 });
      }
    }
  }

  private renderPresetModal(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onNavigate: (tab: NavRailTab) => void;
      onSave: () => void;
    }
  ): void {
    ctx.fillStyle = 'rgba(7, 16, 12, 0.86)';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    hits.clear();

    const mx = 110;
    const my = 56;
    const mw = 1060;
    const mh = 608;
    drawPrintCard(ctx, mx, my, mw, mh, { paper: false, radius: 12, shadowOffset: 6, strokeColor: THEME.BORDER_GOLD, lineWidth: 2 });

    const club = league.getUserClub();
    const squadMap = new Map(club.squad.map(p => [p.id, p]));
    const presets = league.getTacticalPresets();
    const s1Entries = league.getV6CheckpointDirectives('s1');
    const v6Cfg = league.getV6MatchRuntimeConfig();
    const deckWarn = s1Entries.length < 4;

    drawText(ctx, t('tactics.preset_modal_title'), mx + 28, my + 32, { size: 19, bold: true, color: THEME.GOLD_LIGHT });
    drawText(ctx, this.presetNotice || t('tactics.preset_default_notice'), mx + 28, my + 56, { size: 12.5, color: THEME.TX2 });
    drawButton(ctx, hits, mx + mw - 104, my + 18, 80, 32, t('common.close'), () => {
      this.presetModalOpen = false;
    }, { variant: 'ghost', fontSize: 12.5, icon: 'close' });

    presets.forEach((pr, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const px = mx + 28 + col * 510;
      const py = my + 82 + row * 176;
      const pw = 494;
      const ph = 162;
      const activePrIdx = league.getActiveTacticalPresetIdx();
      const isCurrent = idx === activePrIdx;

      drawPrintCard(ctx, px, py, pw, ph, { paper: false, radius: 10, shadowOffset: 3, strokeColor: isCurrent ? THEME.LIME : THEME.BORDER_GOLD, lineWidth: isCurrent ? 1.8 : 1.2 });
      drawBadge(ctx, px + 14, py + 12, 54, 22, t('tactics.preset_badge', { n: idx + 1 }), THEME.BG_DEEP, THEME.GOLD_LIGHT);
      drawText(ctx, pr.name, px + 76, py + 23, { size: 15, bold: true, color: THEME.TX1 });
      drawBadge(ctx, px + 210, py + 12, 72, 22, pr.formation, THEME.BG_DEEP, '#7DD3FC');
      drawBadge(ctx, px + 288, py + 12, 82, 22, tStyleName(pr.style), '#312E81', '#E9D5FF');
      if (isCurrent) {
        drawBadge(ctx, px + 380, py + 12, 98, 22, t('tactics.preset_active'), '#14532D', THEME.LIME);
      }

      const starterNames = pr.starterIds.map(id => { const pl = squadMap.get(id); return pl ? getPlayerDisplayName(pl).slice(0, 8) : ''; }).filter(Boolean);
      drawText(ctx, fitText(ctx, t('tactics.preset_starters', { names: starterNames.slice(0, 6).join(' · ') }), pw - 28, 12), px + 14, py + 54, { size: 12, color: THEME.TX2 });
      drawText(ctx, fitText(ctx, `          ${starterNames.slice(6, 11).join(' · ')}`, pw - 28, 12), px + 14, py + 76, { size: 12, color: THEME.TX2 });
      drawText(ctx, t('tactics.preset_current', { form: club.formation, style: tStyleName(club.style) }), px + 14, py + 98, { size: 12, color: THEME.TX3 });

      drawButton(ctx, hits, px + 14, py + 116, 174, 32, t('tactics.preset_save_btn'), () => {
        SoundEngine.playClick();
        league.saveTacticalPreset(idx);
        actions.onSave();
        this.presetNotice = t('tactics.preset_save_notice', { form: club.formation, style: tStyleName(club.style), n: idx + 1 });
      }, { variant: 'primary', fontSize: 12, icon: 'save' });

      drawButton(ctx, hits, px + 198, py + 116, 140, 32, t('tactics.preset_load_btn'), () => {
        SoundEngine.playClick();
        const res = league.applyTacticalPreset(idx);
        if (res.ok && res.preset) {
          this.activeSysTab = getDefenseSystem(res.preset.formation);
          this.selectedStarterIdx = null;
          actions.onSave();
          this.presetNotice = t('tactics.preset_load_notice', { n: idx + 1, name: res.preset.name, form: res.preset.formation, style: tStyleName(res.preset.style) });
        }
      }, { variant: 'gold', fontSize: 12 });

      drawButton(ctx, hits, px + 348, py + 116, 132, 32, t('tactics.preset_rename_btn'), () => {
        SoundEngine.playClick();
        league.saveTacticalPreset(idx, `${club.formation} ${tStyleName(club.style).slice(0, 6)}`);
        actions.onSave();
      }, { variant: 'ghost', fontSize: 12 });
    });

    drawPrintCard(ctx, mx + 28, my + 444, mw - 56, 144, { paper: false, radius: 10, shadowOffset: 3, strokeColor: deckWarn ? THEME.GOLD_LIGHT : THEME.BORDER, lineWidth: 1.4 });
    const deckHead = t('tactics.deck_head', { n: s1Entries.length, tp: v6Cfg.checkpointTpBase, warn: deckWarn ? t('tactics.deck_warn') : '' });
    drawText(ctx, deckHead, mx + 44, my + 466, { size: 13, bold: true, color: deckWarn ? THEME.GOLD_LIGHT : THEME.LIME });
    drawButton(ctx, hits, mx + mw - 356, my + 452, 156, 28, t('tactics.preset_autofill'), () => {
      const r = league.autoFillV6LoadoutForClub();
      SoundEngine.playRewardChime();
      this.presetNotice = t('tactics.preset_autofill_notice', { dirs: r.filledDirectives, skills: r.filledSkills });
      actions.onSave();
    }, { variant: 'ghost', fontSize: 12 });
    drawButton(ctx, hits, mx + mw - 190, my + 452, 148, 28, t('tactics.preset_edit_loadout'), () => {
      this.presetModalOpen = false;
      this.mainTab = 'loadout';
    }, { variant: deckWarn ? 'gold' : 'primary', fontSize: 12 });

    const zShort = (z: 'ATT' | 'MID' | 'DEF') => (z === 'ATT' ? t('tactics.zone_att_short') : z === 'MID' ? t('tactics.zone_mid_short') : t('tactics.zone_def_short'));
    s1Entries.slice(0, 4).forEach((entry, ci) => {
      const { def, effectiveTpCost } = entry;
      const cx = mx + 44 + ci * 246;
      const cy = my + 490;
      const zc = def.zone === 'ATT' ? THEME.RED : def.zone === 'MID' ? '#2B6BE6' : '#16A34A';
      drawPrintCard(ctx, cx, cy, 234, 82, { paper: true, radius: 8, shadowOffset: 2, strokeColor: zc, lineWidth: 1.5 });
      drawBadge(ctx, cx + 10, cy + 10, 46, 18, `${zShort(def.zone)}·${def.tendency === 'ATK' ? t('tactics.tend_atk') : t('tactics.tend_def')}`, zc, '#FFFFFF');
      drawBadge(ctx, cx + 60, cy + 10, 38, 18, t('tactics.tp_cost', { cost: effectiveTpCost }), THEME.PAPER_INK, THEME.GOLD_LIGHT);
      drawText(ctx, fitText(ctx, def.name, 122, 13, true, true), cx + 104, cy + 19, { size: 13, bold: true, color: THEME.PAPER_INK });
      drawText(ctx, fitText(ctx, `+ ${def.benefitSummary}`, 214, 12, false, true), cx + 10, cy + 44, { size: 12, color: '#166534' });
      const modalRiskSegs = getDirectiveRiskDisplaySegments(def.id, league.getV6Astrolabe(), league.getUserClub().style);
      drawStrikeTextSegments(ctx, [{ text: '- ' }, ...modalRiskSegs], cx + 10, cy + 57, 214, 14, {
        size: 12,
        color: '#B91C1C',
        highlightColor: '#15803D',
        maxLines: 1,
        rawSize: true,
      });
    });
  }
}
