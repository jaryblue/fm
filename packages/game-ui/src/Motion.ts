/**
 * PITCH PRINT v1.0 轻量动效、缓动函数、矢量新 Logo、启动动画、斜切转场与漫画原语
 * 零外部依赖，零 shadowBlur / ctx.filter，60fps 纯 Canvas 2D 运行
 */

import { isCJKLocale, t } from '../../core/src/i18n';
import { AssetLoader } from './AssetLoader';
import { drawButton, drawPrintCard, drawRoundRect, drawText, getHalftonePattern, HitRegistry } from './CanvasKit';
import { SoundEngine } from './SoundEngine';
import { THEME, VIEWPORT } from './Theme';

export function easeOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

export function easeInCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x;
}

export function easeOutQuart(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 4);
}

export function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutBack(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export interface StadiumFlyoverState {
  active: boolean;
  progress: number;
  hudExit: number;
  skyScale: number;
  skyY: number;
  cameraScale: number;
  cameraY: number;
  exteriorAlpha: number;
  bowlAlpha: number;
  bowlScale: number;
  bowlY: number;
  veilAlpha: number;
}

/**
 * 电影级门户 → 比赛日无人机越顶俯冲转场（1.32s，零 ctx.filter / 零 shadowBlur，锁满帧率）
 * - 0.00s ~ 0.44s：四向 HUD 丝滑收起 + 天空/球场分层视差起飞
 * - 0.36s ~ 0.88s：加速掠过球场屋顶与 LED 巨幕 + 轻柔泛光气流过门
 * - 0.46s ~ 1.32s：正俯视球场内场从高空 (0.76x) 以 easeOutQuart 丝滑俯冲锁定 1.00x
 */
export class StadiumFlyover {
  private active = false;
  private elapsed = 0;
  private readonly duration = 1.32;
  private onComplete: (() => void) | null = null;

  public isActive(): boolean {
    return this.active;
  }

  public trigger(onComplete: () => void): void {
    this.active = true;
    this.elapsed = 0;
    this.onComplete = onComplete;
  }

  public skip(): void {
    if (!this.active) return;
    this.active = false;
    this.elapsed = this.duration;
    const cb = this.onComplete;
    this.onComplete = null;
    cb?.();
  }

  public update(dtSec: number): void {
    if (!this.active) return;
    this.elapsed += Math.min(0.05, Math.max(0.001, dtSec));
    if (this.elapsed >= this.duration) {
      this.active = false;
      this.elapsed = this.duration;
      const cb = this.onComplete;
      this.onComplete = null;
      cb?.();
    }
  }

  public getState(): StadiumFlyoverState {
    const e = this.elapsed;
    const progress = Math.max(0, Math.min(1, e / this.duration));
    const hudExit = easeInOutCubic(Math.min(1, e / 0.44));

    const flyT = Math.max(0, Math.min(1, (e - 0.05) / 0.78));
    const flyAccel = easeInCubic(flyT);
    const skyScale = 1 + 0.16 * easeOutCubic(flyT);
    const skyY = -42 * easeOutCubic(flyT);
    const cameraScale = 1 + 1.65 * flyAccel;
    const cameraY = -26 * Math.sin(flyT * Math.PI * 0.48) + 460 * Math.pow(flyT, 2.05);
    const exteriorAlpha = 1 - easeInCubic(Math.max(0, Math.min(1, (e - 0.56) / 0.28)));

    const diveT = Math.max(0, Math.min(1, (e - 0.46) / 0.86));
    const diveEase = easeOutQuart(diveT);
    const bowlAlpha = easeOutCubic(Math.max(0, Math.min(1, (e - 0.46) / 0.28)));
    const bowlScale = 0.76 + 0.24 * diveEase;
    const bowlY = -48 * (1 - diveEase);

    const veilT = Math.max(0, Math.min(1, (e - 0.34) / 0.56));
    const veilAlpha = veilT > 0 && veilT < 1 ? Math.sin(veilT * Math.PI) * 0.40 : 0;

    return {
      active: this.active,
      progress,
      hudExit,
      skyScale,
      skyY,
      cameraScale,
      cameraY,
      exteriorAlpha,
      bowlAlpha,
      bowlScale,
      bowlY,
      veilAlpha,
    };
  }

  public renderAtmosphereVeil(ctx: CanvasRenderingContext2D, st: StadiumFlyoverState): void {
    if (st.veilAlpha <= 0.005) return;
    ctx.save();
    // 过顶云雾/高空泛光过渡幕（纯渐变，零滤镜）
    const cx = THEME.W * 0.52;
    const cy = THEME.H * 0.46;
    const glow = ctx.createRadialGradient(cx, cy, 40, cx, cy, THEME.W * 0.72);
    glow.addColorStop(0, `rgba(244, 248, 244, ${(st.veilAlpha * 0.92).toFixed(3)})`);
    glow.addColorStop(0.45, `rgba(214, 236, 250, ${(st.veilAlpha * 0.56).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(10, 26, 20, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);

    // 轻量俯冲风速线（增强飞越屋顶的纵深速度感）
    ctx.strokeStyle = `rgba(244, 239, 228, ${(st.veilAlpha * 0.65).toFixed(3)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const travel = st.progress * 680;
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const band = Math.floor(i / 2);
      const sx = cx + side * (140 + band * 96);
      const sy = ((band * 130 + travel * (1 + (i % 3) * 0.25)) % (THEME.H + 220)) - 110;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + side * 26, sy + 96);
    }
    ctx.stroke();
    ctx.restore();
  }
}

export class ScreenShake {
  private timer = 0;
  private duration = 0;
  private intensity = 0;

  public trigger(intensity = 6, duration = 0.22): void {
    this.intensity = intensity;
    this.duration = duration;
    this.timer = duration;
  }

  public update(dtSec: number): void {
    if (this.timer > 0) {
      this.timer = Math.max(0, this.timer - dtSec);
    }
  }

  public getOffset(): { x: number; y: number } {
    if (this.timer <= 0 || this.duration <= 0) return { x: 0, y: 0 };
    const ratio = this.timer / this.duration;
    const amp = this.intensity * ratio;
    return {
      x: (Math.random() * 2 - 1) * amp,
      y: (Math.random() * 2 - 1) * amp,
    };
  }
}

/**
 * 油墨盖章砸落动效（180ms easeOutBack: scale 1.48 -> 1.0, alpha 0 -> 1）
 */
export class StampSlam {
  private timer = 0;
  private readonly duration = 0.18;
  private active = false;
  private settled = false;

  public trigger(): void {
    this.timer = 0;
    this.active = true;
    this.settled = true;
  }

  public reset(): void {
    this.timer = 0;
    this.active = false;
    this.settled = false;
  }

  public update(dtSec: number): void {
    if (!this.active) return;
    this.timer += dtSec;
    if (this.timer >= this.duration) {
      this.timer = this.duration;
      this.active = false;
    }
  }

  public getTransform(): { scale: number; scaleX: number; scaleY: number; alpha: number; active: boolean; settled: boolean } {
    if (!this.settled) return { scale: 1, scaleX: 1, scaleY: 1, alpha: 0, active: false, settled: false };
    if (!this.active) return { scale: 1, scaleX: 1, scaleY: 1, alpha: 1, active: false, settled: true };
    const t = Math.min(1, this.timer / this.duration);
    const p = easeOutBack(t);
    const scale = 1.48 - 0.48 * p;
    let scaleX = scale;
    let scaleY = scale;
    if (t < 0.55) {
      const fallT = t / 0.55;
      const stretch = 0.08 * (1 - fallT * 0.5);
      scaleX = scale * (1 - stretch * 0.75);
      scaleY = scale * (1 + stretch);
    } else {
      const impactT = (t - 0.55) / 0.45;
      const squash = Math.sin(impactT * Math.PI) * 0.14;
      scaleX = scale * (1 + squash);
      scaleY = scale * (1 - squash * 0.85);
    }
    return {
      scale,
      scaleX,
      scaleY,
      alpha: Math.min(1, t * 2.2),
      active: true,
      settled: true,
    };
  }
}

/**
 * 数值跳变脉冲动效（220ms easeOutCubic: 1.0 -> 1.22 -> 1.0，前 80ms 闪烁 #C8F230）
 */
export class ValuePulse {
  private timer = 0;
  private readonly duration = 0.22;
  private active = false;
  private peakScale = 1.22;

  public trigger(peakScale = 1.22): void {
    this.peakScale = peakScale;
    this.timer = 0;
    this.active = true;
  }

  public update(dtSec: number): void {
    if (!this.active) return;
    this.timer += dtSec;
    if (this.timer >= this.duration) {
      this.timer = 0;
      this.active = false;
    }
  }

  public getScale(): number {
    if (!this.active) return 1;
    const delta = this.peakScale - 1;
    const half = this.duration * 0.4;
    if (this.timer <= half) {
      return 1 + delta * easeOutCubic(this.timer / half);
    }
    return this.peakScale - delta * easeOutCubic((this.timer - half) / (this.duration - half));
  }

  public getSquash(): { scaleX: number; scaleY: number } {
    if (!this.active) return { scaleX: 1, scaleY: 1 };
    const ratio = (this.peakScale - 1) / 0.22;
    const dx = 0.18 * ratio;
    const dy = 0.10 * ratio;
    const half = this.duration * 0.4;
    if (this.timer <= half) {
      const p = easeOutCubic(this.timer / half);
      return {
        scaleX: 1 + dx * p,
        scaleY: 1 - dy * p,
      };
    }
    const p = easeOutCubic((this.timer - half) / (this.duration - half));
    return {
      scaleX: 1 + dx - dx * p,
      scaleY: 1 - dy + dy * p,
    };
  }

  public isFlash(): boolean {
    return this.active && this.timer <= 0.08;
  }
}

/**
 * 漫画斜切速度线 Cut-In 横幅（140ms 滑入 + 860ms 停留 + 200ms 划出 = 1.2s，支持点击秒跳）
 */
export class MangaCutIn {
  private active = false;
  private timer = 0;
  private readonly inDur = 0.14;
  private readonly holdDur = 0.86;
  private readonly outDur = 0.20;
  private title = '';
  private subtitle = '';
  private tag = '';
  private accent: string = THEME.VERMILION;
  private artId: import('./AssetLoader').ArtAssetId | null = null;

  public trigger(opts: { title: string; subtitle?: string; accent?: string; tag?: string; artId?: import('./AssetLoader').ArtAssetId }): void {
    this.title = opts.title;
    this.subtitle = opts.subtitle ?? '';
    this.tag = opts.tag ?? '';
    this.accent = opts.accent ?? THEME.VERMILION;
    this.artId = opts.artId ?? null;
    this.timer = 0;
    this.active = true;
  }

  public dismiss(): void {
    this.active = false;
    this.timer = 0;
  }

  public isActive(): boolean {
    return this.active;
  }

  public update(dtSec: number): void {
    if (!this.active) return;
    this.timer += dtSec;
    if (this.timer >= this.inDur + this.holdDur + this.outDur) {
      this.active = false;
      this.timer = 0;
    }
  }

  public render(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (!this.active) return;
    const total = this.inDur + this.holdDur + this.outDur;
    let slideX = 0;
    let dimAlpha = 0.5;
    if (this.timer < this.inDur) {
      const p = easeOutCubic(this.timer / this.inDur);
      slideX = (1 - p) * -w;
      dimAlpha = 0.5 * p;
    } else if (this.timer > this.inDur + this.holdDur) {
      const p = easeInOutCubic((this.timer - this.inDur - this.holdDur) / this.outDur);
      slideX = p * w;
      dimAlpha = 0.5 * (1 - p);
    }

    ctx.save();
    ctx.fillStyle = `rgba(10, 26, 20, ${dimAlpha.toFixed(2)})`;
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);

    ctx.translate(slideX, 0);
    const bandTop = h * 0.34;
    const bandH = 196;
    const skew = 48;

    // 硬阴影偏移底条
    ctx.fillStyle = THEME.HARD_SHADOW;
    ctx.beginPath();
    ctx.moveTo(0, bandTop + 8);
    ctx.lineTo(w, bandTop - 10 + 8);
    ctx.lineTo(w, bandTop + bandH - 10 + 8);
    ctx.lineTo(0, bandTop + bandH + 8);
    ctx.closePath();
    ctx.fill();

    // 主斜切漫画横幅
    ctx.fillStyle = this.accent;
    ctx.beginPath();
    ctx.moveTo(0, bandTop);
    ctx.lineTo(w, bandTop - 10);
    ctx.lineTo(w, bandTop + bandH - 10);
    ctx.lineTo(0, bandTop + bandH);
    ctx.closePath();
    ctx.fill();

    // 速度线滚动
    ctx.save();
    ctx.clip();
    const scroll = (this.timer * 1400) % 160;
    ctx.fillStyle = 'rgba(244, 239, 228, 0.20)';
    for (let sx = -160; sx < w + 160; sx += 80) {
      const lx = sx + scroll;
      ctx.fillRect(lx, bandTop - 16, 26, 4);
      ctx.fillRect(lx + 40, bandTop + bandH - 36, 42, 5);
    }
    ctx.fillStyle = THEME.LIME;
    ctx.fillRect(0, bandTop + bandH - 18, w, 6);
    ctx.restore();

    // 硬墨线上下边界
    ctx.strokeStyle = THEME.INK_LINE;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, bandTop);
    ctx.lineTo(w, bandTop - 10);
    ctx.moveTo(0, bandTop + bandH);
    ctx.lineTo(w, bandTop + bandH - 10);
    ctx.stroke();

    // 呼号文字（大号斜体 + 硬偏移影）
    if (this.tag) {
      drawRoundRect(ctx, w / 2 - 90, bandTop - 18, 180, 32, 4, THEME.PAPER_CREAM, THEME.INK_LINE, 2.5);
      drawText(ctx, this.tag, w / 2, bandTop - 2, {
        size: 14,
        bold: true,
        color: THEME.PAPER_INK,
        align: 'center',
        rawSize: true,
      });
    }
    const cy = bandTop + bandH / 2 - 4;
    const cutSticker = this.artId ? AssetLoader.get(this.artId) : null;
    if (cutSticker && typeof ctx.drawImage === 'function') {
      ctx.save();
      ctx.translate(w * 0.20, cy + 4);
      ctx.rotate(-0.06);
      ctx.drawImage(cutSticker, -56, -56, 112, 112);
      ctx.restore();
    }
    drawText(ctx, this.title, w / 2 + 4, cy + 4, {
      size: 46,
      bold: true,
      italic: true,
      color: THEME.HARD_SHADOW,
      align: 'center',
      rawSize: true,
    });
    drawText(ctx, this.title, w / 2, cy, {
      size: 46,
      bold: true,
      italic: true,
      color: THEME.PAPER_CREAM,
      align: 'center',
      rawSize: true,
    });
    if (this.subtitle) {
      drawText(ctx, this.subtitle, w / 2, cy + 44, {
        size: 18,
        bold: true,
        color: THEME.LIME,
        align: 'center',
        rawSize: true,
      });
    }
    if (this.timer < total - 0.1) {
      drawText(ctx, t('motion.skip_cutin'), w - 28 - skew * 0.2, bandTop + bandH - 30, {
        size: 13,
        bold: true,
        color: THEME.PAPER_CREAM,
        align: 'right',
        rawSize: true,
      });
    }
    ctx.restore();
  }
}

/**
 * PITCH PRINT 斜切战术板转场（120ms 遮盖 -> 180ms 拉开，深松柏绿 + 朱红/荧光绿边界）
 */
export class RouteTransition {
  private phase: 'idle' | 'in' | 'out' = 'idle';
  private timer = 0;
  private readonly inDuration = 0.12;
  private readonly outDuration = 0.18;
  private onMidpoint: (() => void) | null = null;
  private label = '';

  public isActive(): boolean {
    return this.phase !== 'idle';
  }

  public trigger(onMidpoint?: () => void, label = ''): void {
    if (!onMidpoint) {
      this.phase = 'out';
      this.timer = 0;
      this.onMidpoint = null;
      this.label = label;
      return;
    }
    this.phase = 'in';
    this.timer = 0;
    this.onMidpoint = onMidpoint;
    this.label = label;
  }

  public update(dtSec: number): void {
    if (this.phase === 'idle') return;
    this.timer += dtSec;
    if (this.phase === 'in' && this.timer >= this.inDuration) {
      const cb = this.onMidpoint;
      this.onMidpoint = null;
      cb?.();
      this.phase = 'out';
      this.timer = 0;
    } else if (this.phase === 'out' && this.timer >= this.outDuration) {
      this.phase = 'idle';
      this.timer = 0;
      this.label = '';
    }
  }

  public getContentReveal(): { alpha: number; offsetY: number } {
    if (this.phase === 'idle') return { alpha: 1, offsetY: 0 };
    if (this.phase === 'in') return { alpha: 1, offsetY: 0 };
    const p = easeOutCubic(this.timer / this.outDuration);
    return {
      alpha: 0.4 + 0.6 * p,
      offsetY: Math.round((1 - p) * 10),
    };
  }

  public render(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (this.phase === 'idle') return;
    ctx.save();
    const skew = 140;
    const vl = VIEWPORT.left;
    const vr = VIEWPORT.right;
    const vw = VIEWPORT.w;
    const vt = VIEWPORT.top;
    const vb = VIEWPORT.bottom;
    if (this.phase === 'in') {
      const p = easeOutCubic(this.timer / this.inDuration);
      const rightX = vl - skew + (vw + skew * 2) * p;
      ctx.beginPath();
      ctx.moveTo(vl - skew, vt);
      ctx.lineTo(rightX, vt);
      ctx.lineTo(rightX - skew, vb);
      ctx.lineTo(vl - skew * 2, vb);
      ctx.closePath();
      ctx.fillStyle = THEME.BG_DEEP;
      ctx.fill();

      ctx.strokeStyle = THEME.VERMILION;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(rightX - 4, vt);
      ctx.lineTo(rightX - skew - 4, vb);
      ctx.stroke();

      ctx.strokeStyle = THEME.LIME;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(rightX, vt);
      ctx.lineTo(rightX - skew, vb);
      ctx.stroke();
    } else {
      const p = easeInOutCubic(this.timer / this.outDuration);
      const leftX = vl - skew + (vw + skew * 2) * p;
      ctx.beginPath();
      ctx.moveTo(leftX, vt);
      ctx.lineTo(vr + skew, vt);
      ctx.lineTo(vr + skew, vb);
      ctx.lineTo(leftX - skew, vb);
      ctx.closePath();
      ctx.fillStyle = THEME.BG_DEEP;
      ctx.fill();

      ctx.strokeStyle = THEME.VERMILION;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(leftX + 3, vt);
      ctx.lineTo(leftX - skew + 3, vb);
      ctx.stroke();

      ctx.strokeStyle = THEME.LIME;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(leftX, vt);
      ctx.lineTo(leftX - skew, vb);
      ctx.stroke();
    }

    if (this.label) {
      const alpha = this.phase === 'in'
        ? easeOutCubic(this.timer / this.inDuration)
        : 1 - easeOutCubic(this.timer / this.outDuration);
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      drawPrintCard(ctx, w / 2 - 170, h / 2 - 28, 340, 56, { paper: true, radius: 6, shadowOffset: 4 });
      drawText(ctx, this.label, w / 2, h / 2, {
        size: 18,
        bold: true,
        italic: true,
        color: THEME.PAPER_INK,
        align: 'center',
        rawSize: true,
      });
    }
    ctx.restore();
  }
}

/**
 * 绘制「再开一局 2026」PITCH PRINT 矢量新版 Logo
 * （倾斜硬阴影暖纸底板 + 红绿双拼盾牌与五边形足球 + 粗黑斜体字标 + 朱红战术箭头 + 2026 黄铜铭牌）
 */
export function drawGameLogoEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  _timeSec = 0,
  shape: 'circle' | 'showcase' = 'circle'
): void {
  ctx.save();
  ctx.translate(cx, cy);

  if (shape === 'circle') {
    const crestImg = AssetLoader.get('game_logo_emblem');
    if (crestImg && typeof ctx.drawImage === 'function') {
      ctx.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in ctx) { ctx.imageSmoothingQuality = 'high'; }
      ctx.drawImage(crestImg, -size * 0.5, -size * 0.5, size, size);
      ctx.restore();
      return;
    }
    const r = size * 0.46;
    ctx.fillStyle = THEME.HARD_SHADOW;
    ctx.beginPath();
    ctx.arc(3, 3, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = THEME.PAPER_CREAM;
    ctx.strokeStyle = THEME.INK_LINE;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 盾牌分色
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r - 4, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = THEME.VERMILION;
    ctx.fillRect(-r, -r, r, r * 2);
    ctx.fillStyle = THEME.BG_PANEL;
    ctx.fillRect(0, -r, r, r * 2);
    ctx.restore();

    // 中心黑白五边形足球
    const br = r * 0.48;
    ctx.fillStyle = THEME.PAPER_CREAM;
    ctx.strokeStyle = THEME.INK_LINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = THEME.INK_LINE;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
      const px = Math.cos(a) * br * 0.44;
      const py = Math.sin(a) * br * 0.44;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  // showcase 模式：优先渲染 brand-vi 全矢量导出的中/英文主标；图片尚未就绪时降级到纯矢量兜底绘制
  const lw = Math.round(size * 3.05);
  const lh = Math.round(lw * (431 / 1280));
  const primaryLogo = AssetLoader.get(isCJKLocale() ? 'game_logo' : 'game_logo_en') ?? AssetLoader.get('game_logo');
  if (primaryLogo && typeof ctx.drawImage === 'function') {
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) { ctx.imageSmoothingQuality = 'high'; }
    ctx.drawImage(primaryLogo, -lw / 2, -lh / 2, lw, lh);
    ctx.restore();
    return;
  }
  const py = -lh * 0.44;
  const ph = lh * 0.76;
  const sk = ph * 0.15;
  const px0 = -lw * 0.415;
  const px1 = lw * 0.465;

  const traceParallelogram = (x0: number, y0: number, x1: number, h: number, skewX: number) => {
    ctx.beginPath();
    ctx.moveTo(x0 + skewX, y0);
    ctx.lineTo(x1 + skewX, y0);
    ctx.lineTo(x1 - skewX * 0.4, y0 + h);
    ctx.lineTo(x0 - skewX * 0.4, y0 + h);
    ctx.closePath();
  };

  // 1. 牌匾硬偏移黑影
  ctx.save();
  ctx.fillStyle = THEME.HARD_SHADOW;
  traceParallelogram(px0 + 9, py + 9, px1 + 9, ph, sk);
  ctx.fill();

  // 2. 牌匾主体深墨绿底 + 暗网点纹理 + 外层奶白双框
  traceParallelogram(px0, py, px1, ph, sk);
  const bgG = ctx.createLinearGradient(px0, py, px1, py + ph);
  bgG.addColorStop(0, '#102019');
  bgG.addColorStop(0.55, '#13241D');
  bgG.addColorStop(1, '#0B1712');
  ctx.fillStyle = bgG;
  ctx.fill();

  const htDark = getHalftonePattern(ctx, true);
  if (htDark) {
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = 0.48;
    ctx.fillStyle = htDark;
    ctx.fillRect(px0 - sk, py, px1 - px0 + sk * 2, ph);
    ctx.restore();
  }

  ctx.strokeStyle = THEME.INK_LINE;
  ctx.lineWidth = 7;
  ctx.lineJoin = 'miter';
  ctx.stroke();

  ctx.strokeStyle = THEME.PAPER_CREAM;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // 3. 内层黄铜金线细框
  const inset = 7;
  traceParallelogram(px0 + inset, py + inset, px1 - inset, ph - inset * 2, sk * 0.85);
  ctx.strokeStyle = THEME.BRASS;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();

  // 4. 「再开一局」100% 纯矢量高清大字（漫画斜切 + 朱红硬投影 + 粗黑外描边 + 暖象牙填充）
  const logoTitle = t('motion.logo_title');
  const titleFontSize = Math.round(ph * (isCJKLocale() ? 0.68 : 0.44));
  const titleX = lw * 0.085;
  const titleY = py + ph * 0.50;
  ctx.save();
  ctx.translate(titleX, titleY);
  ctx.transform(1, 0, -0.15, 1, 0, 0);
  ctx.font = `900 ${titleFontSize}px ${isCJKLocale() ? THEME.DISPLAY_FONT_CN : THEME.NUM_FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  // 4a. 底层朱红立体投影（外黑边 + 朱红实体）
  const shDx = Math.max(3.5, titleFontSize * 0.055);
  const shDy = Math.max(4.5, titleFontSize * 0.072);
  ctx.strokeStyle = THEME.INK_LINE;
  ctx.lineWidth = Math.max(8, titleFontSize * 0.13);
  ctx.strokeText(logoTitle, shDx, shDy);
  ctx.fillStyle = '#C9332B';
  ctx.strokeStyle = '#C9332B';
  ctx.lineWidth = Math.max(3, titleFontSize * 0.05);
  ctx.strokeText(logoTitle, shDx, shDy);
  ctx.fillText(logoTitle, shDx, shDy);

  // 4b. 主字粗黑描边 + 暖象牙白填充
  ctx.strokeStyle = THEME.INK_LINE;
  ctx.lineWidth = Math.max(7.5, titleFontSize * 0.115);
  ctx.strokeText(logoTitle, 0, 0);
  ctx.fillStyle = '#F6ECC9';
  ctx.fillText(logoTitle, 0, 0);
  ctx.restore();

  // 5. 右下角「FOOTBALL ROGUELITE」纯矢量斜切丝带
  const rx0 = lw * 0.005;
  const rx1 = lw * 0.465;
  const ry0 = py + ph - lh * 0.12;
  const rh = lh * 0.24;
  const rsk = rh * 0.42;

  ctx.save();
  // 丝带黑影
  ctx.fillStyle = THEME.HARD_SHADOW;
  traceParallelogram(rx0 + 4, ry0 + 11, rx1 + 10, rh, rsk);
  ctx.fill();

  // 丝带底层朱红装饰条
  traceParallelogram(rx0 + 3, ry0 + 6, rx1 + 6, rh, rsk);
  ctx.fillStyle = '#C9332B';
  ctx.fill();
  ctx.strokeStyle = THEME.INK_LINE;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // 丝带主层深松柏绿条
  traceParallelogram(rx0, ry0, rx1, rh, rsk);
  ctx.fillStyle = '#113B29';
  ctx.fill();
  ctx.strokeStyle = THEME.INK_LINE;
  ctx.lineWidth = 2.8;
  ctx.stroke();

  // 丝带文字（纯矢量高清斜体）
  const subSize = Math.max(13, Math.round(rh * 0.56));
  ctx.save();
  ctx.translate((rx0 + rx1) / 2 + rsk * 0.28, ry0 + rh * 0.53);
  ctx.transform(1, 0, -0.18, 1, 0, 0);
  ctx.font = `900 ${subSize}px ${THEME.NUM_FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = THEME.HARD_SHADOW;
  ctx.fillText('FOOTBALL ROGUELITE', 1.5, 1.5);
  ctx.fillStyle = '#F6ECC9';
  ctx.fillText('FOOTBALL ROGUELITE', 0, 0);
  ctx.restore();
  ctx.restore();

  // 6. 兜底：原图尚未加载完时的纯矢量左侧盾牌

  // 兜底：原图尚未加载完时的纯矢量左侧盾牌
  ctx.save();
  ctx.translate(-lw * 0.415, py + ph * 0.48);
  const sw = lh * 0.46;
  const sh = lh * 0.54;
  ctx.beginPath();
  ctx.moveTo(-sw / 2, -sh / 2);
  ctx.lineTo(sw / 2, -sh / 2);
  ctx.lineTo(sw / 2, 0);
  ctx.quadraticCurveTo(sw / 2, sh * 0.45, 0, sh * 0.55);
  ctx.quadraticCurveTo(-sw / 2, sh * 0.45, -sw / 2, 0);
  ctx.closePath();
  ctx.fillStyle = '#C9332B';
  ctx.fill();
  ctx.strokeStyle = THEME.BRASS;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.fillStyle = THEME.PAPER_CREAM;
  ctx.beginPath();
  ctx.arc(0, -2, sw * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = THEME.INK_LINE;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

/**
 * 进入游戏的启动加载动画（深松柏绿底 + 矢量新 Logo + 硬墨线进度条）
 * 等待最小启动包（核心美术 + 核心 BGM）加载完成后进入游戏，完整资源在后台静默补全
 */
export class BootIntro {
  private state: 'loading' | 'opening' | 'done' = 'loading';
  private elapsed = 0;
  private smoothProgress = 0;
  private openTimer = 0;
  private hasLoadErrors = false;
  private readonly minLoadSec = 0.55;
  private readonly allowSkipAfterSec = 6.0;
  private readonly openDuration = 0.36;
  private onEnteredTitle?: () => void;

  public constructor(onEnteredTitle?: () => void) {
    this.onEnteredTitle = onEnteredTitle;
  }

  public isBlocking(): boolean {
    return this.state === 'loading';
  }

  public isDone(): boolean {
    return this.state === 'done';
  }

  private getCoreProgress() {
    const img = AssetLoader.getCoreProgress();
    const aud = SoundEngine.getCoreRadioPreloadProgress();
    return {
      img,
      aud,
      loaded: img.loaded + aud.loaded,
      failed: img.failed + aud.failed,
      total: img.total + aud.total,
      done: img.done && aud.done,
    };
  }

  public skip(): void {
    if (this.state !== 'loading') return;
    const core = this.getCoreProgress();
    // 最小包未加载完且未超时/未出错时，不允许误触跳过，避免进游戏后页面空图
    if (!core.done && !this.hasLoadErrors && this.elapsed < this.allowSkipAfterSec) return;
    if (this.elapsed < 0.35) return;
    this.enterTitle();
  }

  private enterTitle(): void {
    this.smoothProgress = 1;
    this.hasLoadErrors = false;
    this.state = 'opening';
    this.openTimer = 0;
    this.onEnteredTitle?.();
  }

  public update(dtSec: number): void {
    if (this.state === 'done') return;
    this.elapsed += dtSec;

    if (this.state === 'loading') {
      const core = this.getCoreProgress();
      const total = Math.max(1, core.total);
      const settled = core.loaded + core.failed;
      const target = Math.min(1, settled / total);
      const timeGate = Math.min(1, this.elapsed / this.minLoadSec);
      const effectiveTarget = Math.min(target, timeGate);
      this.smoothProgress += (effectiveTarget - this.smoothProgress) * Math.min(1, dtSec * 12);

      if (core.done && this.elapsed >= this.minLoadSec) {
        if (core.failed === 0) {
          this.enterTitle();
        } else {
          this.smoothProgress = 1;
          this.hasLoadErrors = true;
        }
      }
    } else if (this.state === 'opening') {
      this.openTimer += dtSec;
      if (this.openTimer >= this.openDuration) {
        this.state = 'done';
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D, w: number, h: number, hits?: HitRegistry): void {
    if (this.state === 'done') return;
    ctx.save();

    if (this.state === 'opening') {
      const p = easeInOutCubic(this.openTimer / this.openDuration);
      const halfH = (VIEWPORT.h / 2) * (1 - p);
      ctx.fillStyle = THEME.BG_DEEP;
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, halfH);
      ctx.fillRect(VIEWPORT.left, VIEWPORT.bottom - halfH, VIEWPORT.w, halfH);

      ctx.strokeStyle = THEME.LIME;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(VIEWPORT.left, VIEWPORT.top + halfH);
      ctx.lineTo(VIEWPORT.right, VIEWPORT.top + halfH);
      ctx.moveTo(VIEWPORT.left, VIEWPORT.bottom - halfH);
      ctx.lineTo(VIEWPORT.right, VIEWPORT.bottom - halfH);
      ctx.stroke();
      ctx.restore();
      return;
    }

    ctx.fillStyle = THEME.BG_DEEP;
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);

    const ht = getHalftonePattern(ctx, true);
    if (ht) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = ht;
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
      ctx.restore();
    }

    // 粉笔战术中线装饰
    ctx.strokeStyle = 'rgba(244, 239, 228, 0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 160, 0, Math.PI * 2);
    ctx.stroke();

    const cx = w / 2;
    const cy = h / 2 - 36;
    const logoPop = easeOutBack(Math.min(1, this.elapsed / 0.36));
    ctx.save();
    ctx.translate(cx, cy - 42);
    ctx.scale(logoPop, logoPop);
    drawGameLogoEmblem(ctx, 0, 0, 174, this.elapsed, 'showcase');
    ctx.restore();

    drawText(ctx, t('motion.boot_subtitle'), cx, cy + 62, {
      size: 14,
      bold: true,
      color: THEME.BRASS,
      align: 'center',
      rawSize: true,
    });

    const barW = 420;
    const barX = cx - barW / 2;
    const barY = cy + 96;
    drawRoundRect(ctx, barX + 3, barY + 3, barW, 12, 4, THEME.HARD_SHADOW);
    drawRoundRect(ctx, barX, barY, barW, 12, 4, THEME.BG_CARD_DARK, THEME.INK_LINE, 2);
    const fillW = Math.max(14, Math.round(barW * this.smoothProgress));
    drawRoundRect(
      ctx,
      barX + 2,
      barY + 2,
      Math.max(10, fillW - 4),
      8,
      3,
      this.hasLoadErrors ? THEME.GOLD : THEME.LIME
    );

    const core = this.getCoreProgress();
    const pct = Math.round(this.smoothProgress * 100);
    if (this.hasLoadErrors) {
      drawText(
        ctx,
        t('motion.boot_err_partial', { loaded: core.loaded, total: core.total }),
        cx,
        barY + 32,
        { size: 13.5, color: THEME.GOLD_LIGHT, align: 'center', rawSize: true }
      );
      if (hits) {
        drawButton(ctx, hits, cx - 156, barY + 56, 144, 42, t('motion.boot_retry'), () => {
          this.hasLoadErrors = false;
          AssetLoader.retryFailedPreloads();
          SoundEngine.retryFailedRadioPreloads();
        }, { variant: 'ghost', fontSize: 14, icon: 'refresh' });
        drawButton(ctx, hits, cx + 12, barY + 56, 144, 42, t('motion.boot_enter_now'), () => {
          this.enterTitle();
        }, { variant: 'primary', fontSize: 14 });
      }
    } else {
      const label = core.aud.total > 0
        ? t('motion.boot_loading_full', { imgLoaded: core.img.loaded, imgTotal: core.img.total, audLoaded: core.aud.loaded, audTotal: core.aud.total, pct })
        : t('motion.boot_loading_core', { loaded: core.loaded, total: core.total, pct });
      drawText(
        ctx,
        label,
        cx,
        barY + 32,
        { size: 13.5, color: THEME.TX2, align: 'center', rawSize: true }
      );
      if (this.elapsed >= this.allowSkipAfterSec && hits) {
        drawButton(ctx, hits, cx - 84, barY + 54, 168, 38, t('motion.boot_skip_bg'), () => {
          this.enterTitle();
        }, { variant: 'ghost', fontSize: 12.5 });
      } else {
        drawText(ctx, t('motion.boot_hint'), cx, h - 42, {
          size: 12.5,
          color: THEME.TX3,
          align: 'center',
          rawSize: true,
        });
      }
    }
    ctx.restore();
  }
}
