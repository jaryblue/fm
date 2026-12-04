/**
 * 新手引导系统（动态锚点注册 + 非阻塞动作驱动 + PITCH PRINT 暖纸场边便签）
 * - 零硬编码坐标：每帧由当前页面实时上报可见控件矩形，未上报时静默不弹出
 * - 聚光灯镂空遮罩：全屏半透明压暗，仅挖空高亮目标控件与暖纸便签，目标区保持可点击穿透
 * - 动作驱动完成：玩家执行真实目标操作即自动完成该步，同时保留「知道了」与「跳过全部引导」
 */

import { formatAmount, t } from '../../core/src/i18n';
import { LeagueManager } from '../../core/src/LeagueManager';
import { drawOldCoachAvatar } from './AvatarRenderer';
import {
  drawBadge,
  drawButton,
  drawPrintCard,
  drawRoundRect,
  drawText,
  drawWrappedText,
  fitText,
  HitRegistry,
} from './CanvasKit';
import { THEME, VIEWPORT } from './Theme';

export type TutorialStepKey =
  | 'draft'
  | 'portal_summer'
  | 'portal_prep'
  | 'match'
  | 'match_skill'
  | 'post_match'
  | 'meta'
  | 'portal_scout'
  | 'tactics'
  | 'transfer_hub';

export type TutorialAnchorKey =
  | 'draft_target'
  | 'portal_summer'
  | 'portal_prep'
  | 'match_hand'
  | 'match_skill'
  | 'post_rewards'
  | 'meta_study'
  | 'portal_scout'
  | 'tactics_board'
  | 'transfer_hub';

export type TutorialPreferSide = 'top' | 'bottom' | 'left' | 'right';

export interface TutorialAnchorRect {
  x: number;
  y: number;
  w: number;
  h: number;
  prefer?: TutorialPreferSide;
  /** 可选额外避让区（例如门户「开始比赛」主按钮），防止便签遮挡关键交互 */
  avoid?: { x: number; y: number; w: number; h: number };
  /** 可选动态子状态文案覆盖 */
  title?: string;
  body?: string;
}

class TutorialAnchorRegistry {
  private anchors = new Map<TutorialAnchorKey, TutorialAnchorRect>();

  public clear(): void {
    this.anchors.clear();
  }

  public set(key: TutorialAnchorKey, rect: TutorialAnchorRect): void {
    if (rect.w <= 0 || rect.h <= 0) return;
    this.anchors.set(key, rect);
  }

  public get(key: TutorialAnchorKey): TutorialAnchorRect | undefined {
    return this.anchors.get(key);
  }
}

export const TutorialAnchors = new TutorialAnchorRegistry();

interface StepSpec {
  anchor: TutorialAnchorKey;
  accent: string;
  compactStrip?: boolean;
}

const STEP_CONFIG: Record<TutorialStepKey, StepSpec> = {
  draft: { anchor: 'draft_target', accent: THEME.VERMILION },
  portal_summer: { anchor: 'portal_summer', accent: THEME.BRASS },
  portal_prep: { anchor: 'portal_prep', accent: THEME.LIME },
  match: { anchor: 'match_hand', accent: THEME.LIME, compactStrip: true },
  match_skill: { anchor: 'match_skill', accent: THEME.BRASS, compactStrip: true },
  post_match: { anchor: 'post_rewards', accent: THEME.BRASS },
  meta: { anchor: 'meta_study', accent: THEME.COBALT },
  portal_scout: { anchor: 'portal_scout', accent: '#38BDF8' },
  tactics: { anchor: 'tactics_board', accent: THEME.LIME },
  transfer_hub: { anchor: 'transfer_hub', accent: THEME.BRASS },
};

function getStepTexts(step: TutorialStepKey): { stepNum: string; title: string; body: string } {
  return {
    stepNum: t(`tut.${step}.num`),
    title: t(`tut.${step}.title`),
    body: step === 'portal_summer' ? t(`tut.${step}.body`, { funds: formatAmount(900) }) : t(`tut.${step}.body`),
  };
}

function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function drawSpotlightBackdrop(
  ctx: CanvasRenderingContext2D,
  anchor: TutorialAnchorRect,
  alpha = 0.62
): void {
  const pad = 4;
  const hx = anchor.x - pad;
  const hy = anchor.y - pad;
  const hw = anchor.w + pad * 2;
  const hh = anchor.h + pad * 2;
  ctx.save();
  ctx.fillStyle = `rgba(6, 14, 11, ${alpha})`;
  ctx.beginPath();
  ctx.rect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
  ctx.roundRect(hx, hy, hw, hh, 10);
  ctx.fill('evenodd');
  ctx.restore();
}

export class TutorialOverlay {
  private pulseTime = 0;

  public render(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    step: TutorialStepKey,
    onUpdate: () => void
  ): void {
    const tut = league.getTutorialProgress();
    if (tut.skippedAll || tut[step]) return;

    const cfg = STEP_CONFIG[step];
    const anchor = TutorialAnchors.get(cfg.anchor);
    if (!anchor) return;

    this.pulseTime += 0.04;
    const pulse = 0.5 + 0.5 * Math.sin(this.pulseTime * 3.4);

    // 1. 聚光灯镂空遮罩 + 呼吸高亮框（仅挖空目标控件与便签，其余区域半透明压暗）
    drawSpotlightBackdrop(ctx, anchor, cfg.compactStrip ? 0.45 : 0.62);
    this.drawHighlightRing(ctx, anchor, cfg.accent, pulse);

    if (cfg.compactStrip) {
      this.renderCompactStrip(ctx, hits, league, step, cfg, anchor, onUpdate);
      return;
    }

    this.renderSidelineNote(ctx, hits, league, step, cfg, anchor, onUpdate);
  }

  private drawHighlightRing(
    ctx: CanvasRenderingContext2D,
    anchor: TutorialAnchorRect,
    accent: string,
    pulse: number
  ): void {
    const pad = 2 + pulse * 2.5;
    const rx = anchor.x - pad;
    const ry = anchor.y - pad;
    const rw = anchor.w + pad * 2;
    const rh = anchor.h + pad * 2;

    ctx.save();
    // 柔和外描边
    ctx.globalAlpha = 0.28 + pulse * 0.24;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, 10);
    ctx.stroke();

    // 清晰内描边
    ctx.globalAlpha = 0.72 + pulse * 0.28;
    ctx.strokeStyle = THEME.LIME;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(anchor.x, anchor.y, anchor.w, anchor.h, 8);
    ctx.stroke();

    // 四角精简印刷定位角标
    const arm = 12;
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.lineCap = 'square';
    ctx.beginPath();
    ctx.moveTo(anchor.x, anchor.y + arm); ctx.lineTo(anchor.x, anchor.y); ctx.lineTo(anchor.x + arm, anchor.y);
    ctx.moveTo(anchor.x + anchor.w - arm, anchor.y); ctx.lineTo(anchor.x + anchor.w, anchor.y); ctx.lineTo(anchor.x + anchor.w, anchor.y + arm);
    ctx.moveTo(anchor.x, anchor.y + anchor.h - arm); ctx.lineTo(anchor.x, anchor.y + anchor.h); ctx.lineTo(anchor.x + arm, anchor.y + anchor.h);
    ctx.moveTo(anchor.x + anchor.w - arm, anchor.y + anchor.h); ctx.lineTo(anchor.x + anchor.w, anchor.y + anchor.h); ctx.lineTo(anchor.x + anchor.w, anchor.y + anchor.h - arm);
    ctx.stroke();
    ctx.restore();
  }

  private renderCompactStrip(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    step: TutorialStepKey,
    cfg: StepSpec,
    anchor: TutorialAnchorRect,
    onUpdate: () => void
  ): void {
    const sw = Math.min(548, Math.max(460, anchor.w));
    const sh = 46;
    const sx = clamp(Math.round(anchor.x + (anchor.w - sw) / 2), 18, THEME.W - sw - 18);
    const sy = clamp(Math.round(anchor.y - sh - 12), 68, THEME.H - sh - 16);

    // 指向手牌区的小三角
    const ptrX = clamp(Math.round(anchor.x + anchor.w * 0.5), sx + 28, sx + sw - 28);
    ctx.save();
    ctx.fillStyle = THEME.PAPER_CREAM;
    ctx.strokeStyle = THEME.INK_LINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ptrX - 8, sy + sh - 1);
    ctx.lineTo(ptrX + 8, sy + sh - 1);
    ctx.lineTo(ptrX, sy + sh + 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    drawPrintCard(ctx, sx, sy, sw, sh, {
      paper: true,
      topBandColor: cfg.accent,
      topBandHeight: 4,
      radius: 6,
      shadowOffset: 4,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2,
    });
    hits.add(sx, sy, sw, sh, () => {});

    const stepTexts = getStepTexts(step);
    drawOldCoachAvatar(ctx, sx + 8, sy + 7, 32, 32, { radius: 5, showFrame: true });
    drawBadge(ctx, sx + 46, sy + 13, 92, 20, stepTexts.stepNum, THEME.BG_DEEP, THEME.LIME);
    const tipTitle = anchor.title ?? stepTexts.title;
    const tipMaxW = sw - 294;
    drawText(ctx, fitText(ctx, tipTitle, tipMaxW, 12.5, true), sx + 146, sy + 23, {
      size: 12.5,
      bold: true,
      color: THEME.PAPER_INK,
      rawSize: true,
    });

    drawButton(ctx, hits, sx + sw - 142, sy + 10, 62, 26, t('tut.skip'), () => {
      league.markTutorialStep('skipAll');
      onUpdate();
    }, { variant: 'ghost', fontSize: 11.5 });
    drawButton(ctx, hits, sx + sw - 74, sy + 10, 66, 26, t('tut.got_it'), () => {
      league.markTutorialStep(step);
      onUpdate();
    }, { variant: 'gold', fontSize: 11.5 });
  }

  private renderSidelineNote(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    step: TutorialStepKey,
    cfg: StepSpec,
    anchor: TutorialAnchorRect,
    onUpdate: () => void
  ): void {
    const margin = 16;
    const gap = 14;
    const minX = 18;
    const maxX = THEME.W - 18;
    const minY = 74;
    const maxY = THEME.H - 16;

    // 尝试按首选方位自动避让目标矩形与可选 avoid 区域；窄栏（如 MetaScreen 伴读笔记或门户左侧广场）自动适配窄卡
    const availRight = maxX - (anchor.x + anchor.w + gap);
    const availLeftOfAvoid = anchor.avoid ? anchor.avoid.x - gap - Math.max(minX, anchor.x) : 0;
    const useNarrowRight = anchor.prefer === 'right' && availRight >= 296 && availRight < 420;
    const useNarrowAvoidLeft = !useNarrowRight && !!anchor.avoid && anchor.prefer === 'top' && availLeftOfAvoid >= 300 && availLeftOfAvoid < 436;
    const useNarrow = useNarrowRight || useNarrowAvoidLeft;
    const cw = useNarrowRight
      ? Math.min(316, availRight)
      : useNarrowAvoidLeft
      ? Math.min(346, availLeftOfAvoid)
      : 436;
    const ch = useNarrow ? 136 : 114;

    const candidates: Record<TutorialPreferSide, { x: number; y: number }> = {
      top: {
        x: useNarrowAvoidLeft
          ? clamp(Math.round(anchor.x), minX, maxX - cw)
          : clamp(Math.round(anchor.x + (anchor.w - cw) / 2), minX, maxX - cw),
        y: Math.round(anchor.y - ch - gap),
      },
      bottom: {
        x: clamp(Math.round(anchor.x + (anchor.w - cw) / 2), minX, maxX - cw),
        y: Math.round(anchor.y + anchor.h + gap),
      },
      right: {
        x: Math.round(anchor.x + anchor.w + gap),
        y: (() => {
          const baseY = clamp(Math.round(anchor.y + (anchor.h - ch) / 2), minY, maxY - ch);
          if (!anchor.avoid) return baseY;
          const rx = Math.round(anchor.x + anchor.w + gap);
          if (rectsOverlap({ x: rx, y: baseY, w: cw, h: ch }, anchor.avoid)) {
            const belowAvoid = Math.round(anchor.avoid.y + anchor.avoid.h + 10);
            if (belowAvoid + ch <= maxY) return belowAvoid;
          }
          return baseY;
        })(),
      },
      left: {
        x: Math.round(anchor.x - cw - gap),
        y: clamp(Math.round(anchor.y + (anchor.h - ch) / 2), minY, maxY - ch),
      },
    };

    const order: TutorialPreferSide[] = anchor.prefer
      ? [
          anchor.prefer,
          ...(['top', 'bottom', 'right', 'left'] as TutorialPreferSide[]).filter(s => s !== anchor.prefer),
        ]
      : ['top', 'bottom', 'right', 'left'];

    let chosen: { x: number; y: number } | null = null;
    for (const side of order) {
      const pos = candidates[side];
      const box = { x: pos.x, y: pos.y, w: cw, h: ch };
      const inBounds =
        pos.x >= minX &&
        pos.x + cw <= maxX &&
        pos.y >= minY &&
        pos.y + ch <= maxY;
      const hitAvoid = anchor.avoid ? rectsOverlap(box, anchor.avoid) : false;
      if (inBounds && !rectsOverlap(box, anchor) && !hitAvoid) {
        chosen = pos;
        break;
      }
    }

    // 极端大目标兜底：贴底靠右或贴顶靠右，绝不超出屏幕且尽量避开 avoid 区
    if (!chosen) {
      let fallbackY = anchor.y > THEME.H * 0.45 ? minY + 4 : maxY - ch;
      const fallbackX = clamp(Math.round(THEME.W - cw - margin), minX, maxX - cw);
      if (anchor.avoid && rectsOverlap({ x: fallbackX, y: fallbackY, w: cw, h: ch }, anchor.avoid)) {
        const belowAvoid = anchor.avoid.y + anchor.avoid.h + 4;
        if (belowAvoid + ch <= THEME.H - 6) {
          fallbackY = belowAvoid;
        } else if (anchor.avoid.y - ch - 8 >= minY) {
          fallbackY = anchor.avoid.y - ch - 8;
        }
      }
      chosen = { x: fallbackX, y: fallbackY };
    }

    const cx = chosen.x;
    const cy = chosen.y;

    // 指向线（仅当便签与锚点不重叠时绘制）
    if (!rectsOverlap({ x: cx, y: cy, w: cw, h: ch }, anchor)) {
      const targetX = clamp(cx + cw / 2, anchor.x + 12, anchor.x + anchor.w - 12);
      const targetY = clamp(cy + ch / 2, anchor.y + 12, anchor.y + anchor.h - 12);
      const fromX = clamp(targetX, cx + 10, cx + cw - 10);
      const fromY = clamp(targetY, cy + 10, cy + ch - 10);
      const dist = Math.hypot(targetX - fromX, targetY - fromY);
      if (dist > 8) {
        const ang = Math.atan2(targetY - fromY, targetX - fromX);
        const shift = Math.sin(this.pulseTime * 4) * 2.5;
        const tipX = targetX - Math.cos(ang) * (4 - shift);
        const tipY = targetY - Math.sin(ang) * (4 - shift);
        ctx.save();
        ctx.strokeStyle = THEME.LIME;
        ctx.fillStyle = THEME.LIME;
        ctx.lineWidth = 2.4;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(fromX, fromY);
        ctx.lineTo(tipX - Math.cos(ang) * 7, tipY - Math.sin(ang) * 7);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(tipX - Math.cos(ang - 0.5) * 10, tipY - Math.sin(ang - 0.5) * 10);
        ctx.lineTo(tipX - Math.cos(ang + 0.5) * 10, tipY - Math.sin(ang + 0.5) * 10);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // PITCH PRINT 暖纸场边便签卡
    drawPrintCard(ctx, cx, cy, cw, ch, {
      paper: true,
      topBandColor: cfg.accent,
      topBandHeight: 5,
      radius: 7,
      shadowOffset: 5,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2.2,
    });
    hits.add(cx, cy, cw, ch, () => {});

    // 左侧小号老恩师头像
    const avSize = useNarrow ? 46 : 54;
    const avX = cx + 12;
    const avY = cy + 14;
    drawOldCoachAvatar(ctx, avX, avY, avSize, avSize, { radius: 7, showFrame: true });

    const stepTexts = getStepTexts(step);
    const textX = avX + avSize + 12;
    const textW = cw - (textX - cx) - 14;
    drawBadge(ctx, textX, cy + 13, 108, 20, stepTexts.stepNum, THEME.BG_DEEP, THEME.GOLD_LIGHT);

    const noteTitle = anchor.title ?? stepTexts.title;
    const noteBody = anchor.body ?? stepTexts.body;
    if (useNarrow) {
      drawText(ctx, fitText(ctx, noteTitle, textW, 13, true), textX, cy + 44, {
        size: 13,
        bold: true,
        color: THEME.PAPER_INK,
        rawSize: true,
      });
      drawWrappedText(ctx, noteBody, cx + 14, cy + 66, cw - 28, 16, {
        size: 11.5,
        color: THEME.PAPER_MUTED,
        maxLines: 2,
      });
    } else {
      drawText(ctx, fitText(ctx, noteTitle, textW - 114, 13.5, true), textX + 114, cy + 23, {
        size: 13.5,
        bold: true,
        color: THEME.PAPER_INK,
        rawSize: true,
      });
      drawWrappedText(ctx, noteBody, textX, cy + 40, textW, 17, {
        size: 12,
        color: THEME.PAPER_MUTED,
        maxLines: 2,
      });
    }

    // 底部精简操作按钮
    const btnY = cy + ch - 34;
    drawButton(ctx, hits, cx + cw - 200, btnY, 102, 26, t('tut.skip_all'), () => {
      league.markTutorialStep('skipAll');
      onUpdate();
    }, { variant: 'ghost', fontSize: 11.5 });

    drawButton(ctx, hits, cx + cw - 92, btnY, 80, 26, t('tut.got_it_check'), () => {
      league.markTutorialStep(step);
      onUpdate();
    }, { variant: 'gold', fontSize: 12 });
  }
}

export interface ContextualGuideOptions {
  badge: string;
  title: string;
  body?: string;
  accent?: string;
  compactStrip?: boolean;
  /** 紧凑条底部最大 Y 坐标（用于避开四赛段 TP 条） */
  stripMaxY?: number;
  /** 外部时钟（秒），用于驱动柔和呼吸与指向箭头微动 */
  elapsedSec?: number;
  /** 是否绘制目标呼吸高亮框（默认 true） */
  showRing?: boolean;
}

/**
 * 供序章教学、临场换人等场景复用的统一 PITCH PRINT 暖纸场边便签绘制器
 * 与 TutorialOverlay 保持 1:1 视觉语言：暖纸底、墨黑边框、硬投影、老恩师头像、呼吸定位角标、自动避让目标
 */
export function renderContextualGuideNote(
  ctx: CanvasRenderingContext2D,
  anchor: TutorialAnchorRect,
  opts: ContextualGuideOptions
): void {
  const accent = opts.accent ?? THEME.BRASS;
  const t = opts.elapsedSec ?? performance.now() / 1000;
  const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);

  // 0. 聚光灯镂空遮罩（比赛/序章紧凑条略浅，保留赛场可读性）
  drawSpotlightBackdrop(ctx, anchor, opts.compactStrip ? 0.45 : 0.62);

  // 1. 呼吸高亮框与印刷定位角标
  if (opts.showRing !== false) {
    const pad = 2 + pulse * 2.5;
    const rx = anchor.x - pad;
    const ry = anchor.y - pad;
    const rw = anchor.w + pad * 2;
    const rh = anchor.h + pad * 2;

    ctx.save();
    ctx.globalAlpha = 0.28 + pulse * 0.24;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, 10);
    ctx.stroke();

    ctx.globalAlpha = 0.72 + pulse * 0.28;
    ctx.strokeStyle = THEME.LIME;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(anchor.x, anchor.y, anchor.w, anchor.h, 8);
    ctx.stroke();

    const arm = 12;
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.lineCap = 'square';
    ctx.beginPath();
    ctx.moveTo(anchor.x, anchor.y + arm); ctx.lineTo(anchor.x, anchor.y); ctx.lineTo(anchor.x + arm, anchor.y);
    ctx.moveTo(anchor.x + anchor.w - arm, anchor.y); ctx.lineTo(anchor.x + anchor.w, anchor.y); ctx.lineTo(anchor.x + anchor.w, anchor.y + arm);
    ctx.moveTo(anchor.x, anchor.y + anchor.h - arm); ctx.lineTo(anchor.x, anchor.y + anchor.h); ctx.lineTo(anchor.x + arm, anchor.y + anchor.h);
    ctx.moveTo(anchor.x + anchor.w - arm, anchor.y + anchor.h); ctx.lineTo(anchor.x + anchor.w, anchor.y + anchor.h); ctx.lineTo(anchor.x + anchor.w, anchor.y + anchor.h - arm);
    ctx.stroke();
    ctx.restore();
  }

  // 2A. 单行紧凑条（适合比赛日/序章手牌正上方，不挡球场）
  if (opts.compactStrip) {
    const sw = Math.min(580, Math.max(460, anchor.w + 260));
    const sh = 46;
    const sx = clamp(Math.round(anchor.x + (anchor.w - sw) / 2), 18, THEME.W - sw - 18);
    const maxBottom = opts.stripMaxY ?? (THEME.H - 16);
    const sy = clamp(Math.round(Math.min(anchor.y - sh - 14, maxBottom - sh)), 66, maxBottom - sh);

    const ptrX = clamp(Math.round(anchor.x + anchor.w * 0.5), sx + 28, sx + sw - 28);
    ctx.save();
    ctx.fillStyle = THEME.PAPER_CREAM;
    ctx.strokeStyle = THEME.INK_LINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ptrX - 8, sy + sh - 1);
    ctx.lineTo(ptrX + 8, sy + sh - 1);
    ctx.lineTo(ptrX, sy + sh + 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    drawPrintCard(ctx, sx, sy, sw, sh, {
      paper: true,
      topBandColor: accent,
      topBandHeight: 4,
      radius: 6,
      shadowOffset: 4,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2,
    });

    drawOldCoachAvatar(ctx, sx + 8, sy + 7, 32, 32, { radius: 5, showFrame: true });
    drawBadge(ctx, sx + 46, sy + 13, 86, 20, opts.badge, THEME.BG_DEEP, THEME.GOLD_LIGHT);
    drawText(ctx, fitText(ctx, opts.title, sw - 150, 12.5, true), sx + 140, sy + 23, {
      size: 12.5,
      bold: true,
      color: THEME.PAPER_INK,
      rawSize: true,
    });
    return;
  }

  // 2B. 标准暖纸场边便签（无跳过/知道了按钮，纯动作驱动完成）
  const gap = 14;
  const minX = 18;
  const maxX = THEME.W - 18;
  const minY = 68;
  const maxY = THEME.H - 16;
  const hasBody = Boolean(opts.body && opts.body.trim().length > 0);
  const cw = hasBody ? 388 : 340;
  const ch = hasBody ? 84 : 62;

  const candidates: Record<TutorialPreferSide, { x: number; y: number }> = {
    top: {
      x: clamp(Math.round(anchor.x + (anchor.w - cw) / 2), minX, maxX - cw),
      y: Math.round(anchor.y - ch - gap),
    },
    bottom: {
      x: clamp(Math.round(anchor.x + (anchor.w - cw) / 2), minX, maxX - cw),
      y: Math.round(anchor.y + anchor.h + gap),
    },
    right: {
      x: Math.round(anchor.x + anchor.w + gap),
      y: clamp(Math.round(anchor.y + (anchor.h - ch) / 2), minY, maxY - ch),
    },
    left: {
      x: Math.round(anchor.x - cw - gap),
      y: clamp(Math.round(anchor.y + (anchor.h - ch) / 2), minY, maxY - ch),
    },
  };

  const order: TutorialPreferSide[] = anchor.prefer
    ? [
        anchor.prefer,
        ...(['left', 'right', 'top', 'bottom'] as TutorialPreferSide[]).filter(s => s !== anchor.prefer),
      ]
    : ['left', 'top', 'bottom', 'right'];

  let chosen: { x: number; y: number } | null = null;
  for (const side of order) {
    const pos = candidates[side];
    const box = { x: pos.x, y: pos.y, w: cw, h: ch };
    const inBounds = pos.x >= minX && pos.x + cw <= maxX && pos.y >= minY && pos.y + ch <= maxY;
    const hitAvoid = anchor.avoid ? rectsOverlap(box, anchor.avoid) : false;
    if (inBounds && !rectsOverlap(box, anchor) && !hitAvoid) {
      chosen = pos;
      break;
    }
  }
  if (!chosen) {
    chosen = {
      x: clamp(Math.round(anchor.x - cw - gap), minX, maxX - cw),
      y: clamp(Math.round(anchor.y), minY, maxY - ch),
    };
  }

  const cx = chosen.x;
  const cy = chosen.y;

  // 指向虚线箭头
  if (!rectsOverlap({ x: cx, y: cy, w: cw, h: ch }, anchor)) {
    const targetX = clamp(cx + cw / 2, anchor.x + 10, anchor.x + anchor.w - 10);
    const targetY = clamp(cy + ch / 2, anchor.y + 10, anchor.y + anchor.h - 10);
    const fromX = clamp(targetX, cx + 10, cx + cw - 10);
    const fromY = clamp(targetY, cy + 10, cy + ch - 10);
    if (Math.hypot(targetX - fromX, targetY - fromY) > 8) {
      const ang = Math.atan2(targetY - fromY, targetX - fromX);
      const shift = Math.sin(t * 5) * 2.2;
      const tipX = targetX - Math.cos(ang) * (4 - shift);
      const tipY = targetY - Math.sin(ang) * (4 - shift);
      ctx.save();
      ctx.strokeStyle = THEME.LIME;
      ctx.fillStyle = THEME.LIME;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(fromX, fromY);
      ctx.lineTo(tipX - Math.cos(ang) * 7, tipY - Math.sin(ang) * 7);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - Math.cos(ang - 0.5) * 10, tipY - Math.sin(ang - 0.5) * 10);
      ctx.lineTo(tipX - Math.cos(ang + 0.5) * 10, tipY - Math.sin(ang + 0.5) * 10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawPrintCard(ctx, cx, cy, cw, ch, {
    paper: true,
    topBandColor: accent,
    topBandHeight: 4,
    radius: 7,
    shadowOffset: 5,
    strokeColor: THEME.INK_LINE,
    lineWidth: 2.2,
  });

  const avSize = hasBody ? 46 : 38;
  const avX = cx + 10;
  const avY = cy + Math.round((ch - avSize) / 2) + 1;
  drawOldCoachAvatar(ctx, avX, avY, avSize, avSize, { radius: 6, showFrame: true });

  const textX = avX + avSize + 10;
  const textW = cw - (textX - cx) - 12;
  drawBadge(ctx, textX, cy + 12, 78, 19, opts.badge, THEME.BG_DEEP, THEME.GOLD_LIGHT);
  drawText(ctx, fitText(ctx, opts.title, textW - 84, 13, true), textX + 84, cy + 21.5, {
    size: 13,
    bold: true,
    color: THEME.PAPER_INK,
    rawSize: true,
  });
  if (hasBody && opts.body) {
    drawWrappedText(ctx, opts.body, textX, cy + 39, textW, 16, {
      size: 11.5,
      color: THEME.PAPER_MUTED,
      maxLines: 2,
    });
  }
}
