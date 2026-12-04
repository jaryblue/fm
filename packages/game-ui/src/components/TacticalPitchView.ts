/**
 * 共享 2D 战术球场渲染组件（收敛 TacticsScreen / TitleScreen 的球场草坪、标线、粉笔意图层与阵型站位点）
 * 通过 orientation ('vertical' | 'horizontal') 与 variant ('board' | 'mini' | 'wizard') 统一各界面球场渲染。
 */

import { FORMATIONS } from '../../../engine/src/formations';
import { FormationName, PITCH, TACTICAL_PRESETS, TacticalStyle } from '../../../engine/src/types';
import { t } from '../../../core/src/i18n';
import { drawRoundRect, drawText, getHalftonePattern } from '../CanvasKit';
import { RENDER_METRICS, THEME } from '../Theme';

export type PitchOrientation = 'vertical' | 'horizontal';
export type PitchVariant = 'board' | 'mini' | 'wizard';

export interface PitchSurfaceParams {
  x: number;
  y: number;
  w: number;
  h: number;
  orientation?: PitchOrientation;
  stripes?: number;
  radius?: number;
  halftone?: boolean;
  penaltyBoxes?: boolean;
  surface?: 'grass' | 'transparent';
  lineColor?: string;
  dashedHalfway?: boolean;
}

const pitchSurfaceCache = new Map<string, HTMLCanvasElement>();

/**
 * 2D 球场静态草坪与标线绘制（支持垂直/水平朝向及离屏缓存）
 */
export function drawPitchSurface(ctx: CanvasRenderingContext2D, params: PitchSurfaceParams): void {
  const {
    x,
    y,
    w,
    h,
    orientation = 'vertical',
    stripes = 8,
    radius = 0,
    halftone = true,
    penaltyBoxes = true,
    surface = 'grass',
    lineColor = 'rgba(244, 239, 228, 0.48)',
    dashedHalfway = false,
  } = params;

  const paint = (targetCtx: CanvasRenderingContext2D, ox: number, oy: number) => {
    targetCtx.save();
    if (radius > 0) {
      targetCtx.beginPath();
      targetCtx.roundRect(ox, oy, w, h, radius);
      targetCtx.clip();
    }

    if (surface === 'grass') {
      if (orientation === 'vertical') {
        const stripeH = h / stripes;
        for (let si = 0; si < stripes; si++) {
          targetCtx.fillStyle = si % 2 === 0 ? THEME.BG_PITCH : THEME.BG_PITCH_ALT;
          targetCtx.fillRect(ox, oy + si * stripeH, w, stripeH);
        }
      } else {
        const stripeW = w / stripes;
        for (let si = 0; si < stripes; si++) {
          targetCtx.fillStyle = si % 2 === 0 ? THEME.BG_PITCH : THEME.BG_PITCH_ALT;
          targetCtx.fillRect(ox + si * stripeW, oy, stripeW, h);
        }
      }

      if (halftone) {
        const ht = getHalftonePattern(targetCtx, true);
        if (ht) {
          targetCtx.fillStyle = ht;
          targetCtx.fillRect(ox, oy, w, h);
        }
      }
    }

    targetCtx.strokeStyle = lineColor;
    targetCtx.lineWidth = w < 120 ? 1.0 : 1.5;

    if (orientation === 'vertical') {
      const inset = w < 120 ? 2 : 0;
      targetCtx.strokeRect(ox + inset, oy + inset, w - inset * 2, h - inset * 2);
      targetCtx.save();
      if (dashedHalfway) targetCtx.setLineDash([7, 6]);
      targetCtx.beginPath();
      targetCtx.moveTo(ox + inset, oy + h / 2);
      targetCtx.lineTo(ox + w - inset, oy + h / 2);
      targetCtx.stroke();
      targetCtx.restore();
      targetCtx.beginPath();
      targetCtx.arc(ox + w / 2, oy + h / 2, Math.min(44, Math.min(w, h) * 0.14), 0, Math.PI * 2);
      targetCtx.stroke();

      if (penaltyBoxes) {
        const penW = Math.round(w * 0.56);
        const penH = Math.round(h * 0.14);
        targetCtx.strokeRect(ox + (w - penW) / 2, oy + inset, penW, penH);
        targetCtx.strokeRect(ox + (w - penW) / 2, oy + h - inset - penH, penW, penH);
        if (w >= 140) {
          const sixW = Math.round(w * 0.26);
          const sixH = Math.round(h * 0.055);
          targetCtx.strokeRect(ox + (w - sixW) / 2, oy + inset, sixW, sixH);
          targetCtx.strokeRect(ox + (w - sixW) / 2, oy + h - inset - sixH, sixW, sixH);
        }
      }
    } else {
      const pad = 8;
      targetCtx.strokeRect(ox + pad, oy + pad, w - pad * 2, h - pad * 2);
      targetCtx.save();
      if (dashedHalfway) targetCtx.setLineDash([7, 6]);
      targetCtx.beginPath();
      targetCtx.moveTo(ox + w / 2, oy + pad);
      targetCtx.lineTo(ox + w / 2, oy + h - pad);
      targetCtx.stroke();
      targetCtx.restore();
      targetCtx.beginPath();
      targetCtx.arc(ox + w / 2, oy + h / 2, h * 0.16, 0, Math.PI * 2);
      targetCtx.stroke();
      if (penaltyBoxes) {
        targetCtx.strokeRect(ox + pad, oy + h * 0.22, w * 0.14, h * 0.56);
        targetCtx.strokeRect(ox + pad, oy + h * 0.36, w * 0.055, h * 0.28);
        targetCtx.strokeRect(ox + w - pad - w * 0.14, oy + h * 0.22, w * 0.14, h * 0.56);
        targetCtx.strokeRect(ox + w - pad - w * 0.055, oy + h * 0.36, w * 0.055, h * 0.28);
      }
    }
    targetCtx.restore();
  };

  if (surface === 'grass' && typeof document !== 'undefined' && typeof document.createElement === 'function' && w >= 120) {
    const cs = RENDER_METRICS.cacheScale;
    const key = `${w}x${h}:${orientation}:${stripes}:${radius}:${halftone ? 1 : 0}:${penaltyBoxes ? 1 : 0}:${lineColor}:${dashedHalfway ? 1 : 0}@${cs}`;
    let cached = pitchSurfaceCache.get(key);
    if (!cached) {
      const off = document.createElement('canvas');
      off.width = Math.ceil(w * cs);
      off.height = Math.ceil(h * cs);
      const octx = off.getContext('2d');
      if (octx) {
        octx.scale(cs, cs);
        paint(octx, 0, 0);
        pitchSurfaceCache.set(key, off);
        cached = off;
      }
    }
    if (cached) {
      ctx.drawImage(cached, x, y, w, h);
      return;
    }
  }

  paint(ctx, x, y);
}

/**
 * 球场实时粉笔战术意图叠加层（随流派绘制防线高度虚线与手绘箭头/压迫区）
 */
export function drawTacticalChalkLayer(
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
    const lineTag =
      preset.lineHeight >= 4
        ? t('tactics.line_high', { h: preset.lineHeight })
        : preset.lineHeight <= -4
          ? t('tactics.line_low', { h: preset.lineHeight })
          : t('tactics.line_mid');
    drawText(ctx, lineTag, pitchX + pitchW - 12, defLineY - 9, {
      size: 12,
      bold: true,
      color: 'rgba(244, 239, 228, 0.58)',
      align: 'right',
      rawSize: true,
    });
  }

  if (style === 'tiki_taka') {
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
    drawChalkArrow(cx, pitchY + pitchH * 0.72, cx, pitchY + pitchH * 0.22, undefined, undefined, 'rgba(244, 239, 228, 0.26)');
  }
  ctx.restore();
}

export interface FormationPreviewParams {
  x: number;
  y: number;
  w: number;
  h: number;
  formation: FormationName;
  style?: TacticalStyle;
  orientation?: PitchOrientation;
  variant?: PitchVariant;
  scale?: number;
  active?: boolean;
  accentColor?: string;
  showRoleLabels?: boolean;
  showAttackDirLabel?: string;
}

/**
 * 共享迷你/向导阵型球场预览（支持垂直磁力预览板、水平向导站位图及小号阵型缩略图）
 */
export function renderFormationPitchPreview(ctx: CanvasRenderingContext2D, params: FormationPreviewParams): void {
  const {
    x,
    y,
    w,
    h,
    formation,
    style,
    orientation = 'vertical',
    variant = 'mini',
    scale = 1,
    active = false,
    accentColor = THEME.LIME,
    showRoleLabels = false,
    showAttackDirLabel,
  } = params;

  const slots = FORMATIONS[formation] ?? [];

  if (variant === 'mini' && orientation === 'vertical' && style) {
    // 带胡桃木边框与粉笔战术叠加的迷你磁力预览板（TacticsScreen 弹窗）
    ctx.save();
    drawRoundRect(ctx, x, y, w, h, 6, '#2B1D14', THEME.INK_LINE, 2);
    const px = x + 6;
    const py = y + 6;
    const pw = w - 12;
    const ph = h - 12;
    drawPitchSurface(ctx, { x: px, y: py, w: pw, h: ph, orientation: 'vertical', stripes: 6, halftone: false, penaltyBoxes: false });
    drawTacticalChalkLayer(ctx, px, py, pw, ph, style, true);

    for (const sl of slots) {
      const normX = Math.max(0, Math.min(1, (sl.baseX - 5) / 73));
      const normY = Math.max(0, Math.min(1, sl.baseY / PITCH.WIDTH));
      const dx = px + 10 + normY * (pw - 20);
      const dy = py + 12 + (1 - normX) * (ph - 24);
      const dotCol =
        sl.role === 'GK'
          ? THEME.BRASS
          : ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(sl.role)
            ? THEME.COBALT
            : ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(sl.role)
              ? THEME.LIME
              : THEME.VERMILION;
      ctx.fillStyle = dotCol;
      ctx.beginPath();
      ctx.arc(dx, dy, 5.2 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = THEME.INK_LINE;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (variant === 'wizard' && orientation === 'horizontal') {
    // 横向左守右攻 11 人站位图（TitleScreen Step 2 右侧大球场）
    ctx.save();
    drawRoundRect(ctx, x, y, w, h, 8, '#17482E', 'rgba(244, 239, 228, 0.42)', 1.5);
    drawPitchSurface(ctx, {
      x,
      y,
      w,
      h,
      orientation: 'horizontal',
      stripes: 8,
      radius: 8,
      halftone: false,
      penaltyBoxes: true,
    });

    if (showAttackDirLabel) {
      drawText(ctx, showAttackDirLabel, x + w - 16, y + h - 16, {
        size: 10.5,
        bold: true,
        color: 'rgba(244, 239, 228, 0.40)',
        align: 'right',
      });
    }

    const r = 13 * scale;
    for (const slot of slots) {
      const dx = x + 26 + (slot.baseX / 88) * (w - 64);
      const dy = y + 24 + (slot.baseY / 68) * (h - 48);
      const isGk = slot.role === 'GK';

      ctx.fillStyle = 'rgba(4, 12, 8, 0.45)';
      ctx.beginPath();
      ctx.arc(dx + 1.5, dy + 2, r + 0.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isGk ? '#EAB308' : accentColor;
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#F5EFE2';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      if (showRoleLabels) {
        drawText(ctx, slot.role, dx, dy + 0.5, {
          size: slot.role.length >= 3 ? 8.5 : 10,
          bold: true,
          color: isGk ? '#141916' : '#F8FAFC',
          align: 'center',
          mono: true,
        });
      }
    }
    ctx.restore();
    return;
  }

  // 紧凑垂直阵型缩略图（TitleScreen 4×2 阵型选择器）
  ctx.save();
  drawRoundRect(
    ctx,
    x,
    y,
    w,
    h,
    4,
    active ? '#1E5B3A' : '#153826',
    'rgba(244, 239, 228, 0.38)',
    1.2
  );
  ctx.strokeStyle = 'rgba(244, 239, 228, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 2, y + h / 2);
  ctx.lineTo(x + w - 2, y + h / 2);
  ctx.stroke();
  ctx.strokeRect(x + w * 0.24, y + 2, w * 0.52, h * 0.14);
  ctx.strokeRect(x + w * 0.24, y + h * 0.84 - 2, w * 0.52, h * 0.14);

  for (const slot of slots) {
    const dotX = x + 6 + (slot.baseY / 68) * (w - 12);
    const dotY = y + 8 + ((90 - slot.baseX) / 90) * (h - 16);
    ctx.fillStyle = slot.role === 'GK' ? '#FACC15' : active ? THEME.LIME : '#CBD5E1';
    ctx.beginPath();
    ctx.arc(dotX, dotY, (slot.role === 'GK' ? 3.2 : 2.9) * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0A1A14';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
  ctx.restore();
}
