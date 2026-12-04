/**
 * 60 秒老将退役序章与隐藏体面结局（V5 电影级 2.5D 动态分镜演出版）
 * 5 阶段叙事交互：
 *   0: 最后一次步入通道（体积光束 + 浮尘 + 推镜脚步节奏）
 *   1: 90+2' 补时绝杀抽射（实时暴雨 + 闪电 + 子弹时间准星缩圈 + 80ms白闪顿帧 + 金色纸屑雨）
 *   2: 挂靴与恩师来电（过曝白切入冷色更衣室 + 手机来电脉冲 + 语音通话波形条）
 *   3: 回到家乡抉择（双层晨雾漂流 + 朝阳丁达尔光束 + 悬停推拉运镜与冷暖色调响应）
 *   4: 隐藏结局「功成身退 · 绿茵归隐」（慢镜头横移 + 暖金粒子 + 电影落幕滚屏，预留 prologue_05_retired_ending 替换位）
 */

import { t } from '../../../core/src/i18n';
import { AssetLoader, ArtAssetId } from '../AssetLoader';
import { drawOldCoachAvatar, drawPlayerAvatar } from '../AvatarRenderer';
import {
  drawBadge,
  drawButton,
  drawChamferPanel,
  drawFoilShimmer,
  drawPrintCard,
  drawRoundRect,
  drawText,
  drawWrappedText,
  HitRegistry,
} from '../CanvasKit';
import { easeOutBack, easeOutCubic } from '../Motion';
import { SoundEngine } from '../SoundEngine';
import { THEME, VIEWPORT } from '../Theme';

export interface PrologueActions {
  onEnterAct2Match?: () => void;
  onAcceptHometown: () => void;
  onDeclineSecretEnding: () => void;
  onReturnTitle: () => void;
  onSkipPrologue: () => void;
  onBurst?: (x: number, y: number, color?: string) => void;
  onShake?: (intensity: number, dur: number) => void;
}

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rot: number;
  vrot: number;
}

const ACT_META: Record<0 | 1 | 2 | 3, { act: string; labelKey: string }> = {
  0: { act: 'ACT I', labelKey: 'prologue.act0' },
  1: { act: 'ACT II', labelKey: 'prologue.act1' },
  2: { act: 'ACT III', labelKey: 'prologue.act2' },
  3: { act: 'ACT IV', labelKey: 'prologue.act3' },
};

export class PrologueScreen {
  private stage: 0 | 1 | 2 | 3 | 4 = 0;
  private stageTime = 0;
  private animTime = 0;
  private climaxShotTriggered = false;
  private climaxFlashTimer = 0;
  private impactFreezeTimer = 0;
  private perfectShot = false;
  private transTimer = 0;
  private transMode: 'black' | 'white' = 'black';
  private hoverSide: 'none' | 'left' | 'right' = 'none';
  private hoverBlend = 0; // -1 left, +1 right
  private skipReveal = false;
  private actionsRef: PrologueActions | null = null;

  private rainDrops: RainDrop[] = Array.from({ length: 68 }, (_, i) => ({
    x: (i * 197) % THEME.W,
    y: (i * 113) % THEME.H,
    len: 16 + (i % 4) * 8,
    speed: 680 + (i % 5) * 90,
    alpha: 0.16 + (i % 3) * 0.08,
  }));
  private confetti: ConfettiPiece[] = [];

  public reset(): void {
    this.stage = 0;
    this.stageTime = 0;
    this.climaxShotTriggered = false;
    this.climaxFlashTimer = 0;
    this.impactFreezeTimer = 0;
    this.perfectShot = false;
    this.transTimer = 0.45;
    this.transMode = 'black';
    this.hoverSide = 'none';
    this.hoverBlend = 0;
    this.skipReveal = false;
    this.confetti = [];
    SoundEngine.playVoice('vo_prologue_1', 1500);
  }

  public update(dtSec: number): void {
    if (this.impactFreezeTimer > 0) {
      this.impactFreezeTimer = Math.max(0, this.impactFreezeTimer - dtSec);
      this.animTime += dtSec * 0.25;
      return;
    }

    this.animTime += dtSec;
    this.stageTime += dtSec;
    if (this.transTimer > 0) {
      this.transTimer = Math.max(0, this.transTimer - dtSec);
    }
    if (this.climaxFlashTimer > 0) {
      this.climaxFlashTimer = Math.max(0, this.climaxFlashTimer - dtSec);
    }

    // 悬停倾角平滑插值（Stage 3）
    const targetBlend = this.hoverSide === 'left' ? -1 : this.hoverSide === 'right' ? 1 : 0;
    this.hoverBlend += (targetBlend - this.hoverBlend) * Math.min(1, dtSec * 5.5);

    // 暴雨粒子更新（Stage 1）
    if (this.stage === 1) {
      for (const r of this.rainDrops) {
        r.x -= dtSec * r.speed * 0.24;
        r.y += dtSec * r.speed;
        if (r.y > THEME.H + 30) {
          r.y = -20;
          r.x = (r.x + THEME.W + 180) % THEME.W;
        }
        if (r.x < -40) r.x += THEME.W + 60;
      }
    }

    // 纸屑粒子更新（Stage 1 破门）
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const p = this.confetti[i];
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vy += 260 * dtSec;
      p.vx *= 0.99;
      p.rot += p.vrot * dtSec;
      if (p.y > THEME.H + 40) this.confetti.splice(i, 1);
    }
  }

  public resumeAfterAct2Match(): void {
    this.goStage(2, 'white');
  }

  public onKeyDown(code: string): void {
    if (code === 'Space' || code === 'Enter') {
      if (this.stage === 1 && !this.climaxShotTriggered) {
        this.triggerClimaxShot();
      } else if (this.stage === 0) {
        if (this.actionsRef?.onEnterAct2Match) {
          SoundEngine.playClick();
          this.actionsRef.onEnterAct2Match();
        } else {
          this.goStage(1);
        }
      } else if (this.stage === 1 && this.climaxShotTriggered) {
        this.goStage(2, 'white');
      } else if (this.stage === 2) {
        this.goStage(3);
      }
    }
  }

  private goStage(next: 0 | 1 | 2 | 3 | 4, transMode: 'black' | 'white' = 'black'): void {
    this.stage = next;
    this.stageTime = 0;
    this.skipReveal = false;
    this.transMode = transMode;
    this.transTimer = transMode === 'white' ? 0.65 : 0.42;
    this.hoverSide = 'none';
    SoundEngine.playClick();
    if (next === 1) SoundEngine.playVoice('vo_prologue_2', 1500);
    else if (next === 2) SoundEngine.playVoice('vo_prologue_3', 1500);
    else if (next === 3) SoundEngine.playVoice('vo_prologue_4', 1500);
  }

  private getBulletRingPhase(): number {
    // 0 -> 1 循环缩放相位：0.32..0.62 为黄金甜区
    return 0.5 + 0.44 * Math.sin(this.animTime * 3.8);
  }

  private triggerClimaxShot(): void {
    if (this.climaxShotTriggered) return;
    const phase = this.getBulletRingPhase();
    this.perfectShot = phase >= 0.30 && phase <= 0.64;
    this.climaxShotTriggered = true;
    this.climaxFlashTimer = 1.85;
    this.impactFreezeTimer = 0.08;
    SoundEngine.playGoalCheer();
    if (this.perfectShot) SoundEngine.playBreakthrough();
    this.actionsRef?.onShake?.(this.perfectShot ? 11 : 7, 0.34);
    this.actionsRef?.onBurst?.(640, 300, THEME.GOLD_LIGHT);
    this.actionsRef?.onBurst?.(440, 240, '#EF4444');
    this.actionsRef?.onBurst?.(840, 240, '#38BDF8');

    const colors = ['#FACC15', THEME.GOLD_HOT, '#38BDF8', '#4ADE80', '#F97316'];
    for (let i = 0; i < 42; i++) {
      const ang = -Math.PI + Math.random() * Math.PI * 2;
      const spd = 140 + Math.random() * 340;
      this.confetti.push({
        x: 640 + (Math.random() - 0.5) * 180,
        y: 280 + (Math.random() - 0.5) * 90,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 160,
        size: 12 + Math.random() * 5,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 8,
      });
    }
  }

  private drawBackdropScene(
    ctx: CanvasRenderingContext2D,
    artId: ArtAssetId,
    darkOverlayAlpha = 0.38,
    cam?: { zoom?: number; panX?: number; panY?: number; tintColor?: string }
  ): void {
    const img = AssetLoader.get(artId);
    ctx.fillStyle = THEME.BG_DEEP;
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    if (img && typeof ctx.drawImage === 'function') {
      const iw = img.naturalWidth || img.width || 1024;
      const ih = img.naturalHeight || img.height || 572;
      const zoom = cam?.zoom ?? 1.0 + Math.min(0.08, this.stageTime * 0.01);
      const scale = Math.max(VIEWPORT.w / iw, VIEWPORT.h / ih) * zoom;
      const dw = iw * scale;
      const dh = ih * scale;
      const ox = cam?.panX ?? 0;
      const oy = cam?.panY ?? 0;
      ctx.drawImage(img, THEME.W / 2 - dw / 2 + ox, THEME.H / 2 - dh / 2 + oy, dw, dh);
    }

    if (cam?.tintColor) {
      ctx.fillStyle = cam.tintColor;
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    }

    // 深松石暗角与底部可读压暗
    const grad = ctx.createLinearGradient(0, VIEWPORT.top, 0, VIEWPORT.bottom);
    grad.addColorStop(0, `rgba(10, 26, 20, ${(darkOverlayAlpha * 0.78).toFixed(2)})`);
    grad.addColorStop(0.48, `rgba(10, 26, 20, ${(darkOverlayAlpha * 0.36).toFixed(2)})`);
    grad.addColorStop(1, `rgba(10, 26, 20, ${Math.min(0.95, darkOverlayAlpha + 0.50).toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
  }

  private drawCinemaFrame(ctx: CanvasRenderingContext2D, stage: 0 | 1 | 2 | 3): void {
    // 2.39:1 宽银幕深松石遮幅 + 硬墨线边沿
    const barOpen = easeOutCubic(Math.min(1, this.stageTime / 0.45));
    const barH = Math.round(28 * barOpen);
    ctx.fillStyle = THEME.BG_DEEP;
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, barH - VIEWPORT.top);
    ctx.fillRect(VIEWPORT.left, THEME.H - barH, VIEWPORT.w, barH + VIEWPORT.bleedY);
    if (barH > 4) {
      ctx.strokeStyle = THEME.INK_LINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(VIEWPORT.left, barH);
      ctx.lineTo(VIEWPORT.right, barH);
      ctx.moveTo(VIEWPORT.left, THEME.H - barH);
      ctx.lineTo(VIEWPORT.right, THEME.H - barH);
      ctx.stroke();
    }

    // 电影章节片头浮卡（前 2.1 秒）
    if (this.stageTime < 2.2) {
      const meta = ACT_META[stage];
      const alpha =
        this.stageTime < 0.35
          ? this.stageTime / 0.35
          : this.stageTime > 1.55
          ? Math.max(0, 1 - (this.stageTime - 1.55) / 0.65)
          : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      drawText(ctx, `${meta.act}  ·  ${t(meta.labelKey)}`, 640, 62, {
        size: 13,
        bold: true,
        color: '#FDE68A',
        align: 'center',
        mono: true,
      });
      ctx.restore();
    }
  }

  private drawStageTransition(ctx: CanvasRenderingContext2D): void {
    if (this.impactFreezeTimer > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
      return;
    }
    if (this.transTimer <= 0) return;
    const maxT = this.transMode === 'white' ? 0.65 : 0.42;
    const p = Math.max(0, Math.min(1, this.transTimer / maxT));
    ctx.fillStyle = this.transMode === 'white'
      ? `rgba(255, 252, 235, ${(p * 0.92).toFixed(2)})`
      : `rgba(4, 7, 14, ${(p * 0.95).toFixed(2)})`;
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
  }

  private revealLine(fullText: string, speedCharsPerSec = 42): string {
    if (this.skipReveal) return fullText;
    const count = Math.floor(this.stageTime * speedCharsPerSec);
    return count >= fullText.length ? fullText : fullText.slice(0, Math.max(1, count));
  }

  public render(ctx: CanvasRenderingContext2D, hits: HitRegistry, actions: PrologueActions): void {
    this.actionsRef = actions;

    // ==================== Stage 0: 球员通道 · 最后一次出场 ====================
    if (this.stage === 0) {
      const stepBob = Math.sin(this.animTime * 4.2) * 3.5;
      const pushZoom = 1.01 + Math.min(0.11, this.stageTime * 0.015);
      this.drawBackdropScene(ctx, 'prologue_01_tunnel', 0.34, {
        zoom: pushZoom,
        panY: stepBob,
      });

      // 通道尽头体积聚光灯束（God Rays，上移至球场通道顶棚出口）
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let ri = 0; ri < 4; ri++) {
        const rayAlpha = 0.09 + 0.05 * Math.sin(this.animTime * 1.8 + ri * 1.4);
        const spread = 160 + ri * 95 + Math.sin(this.animTime * 0.9 + ri) * 24;
        const grad = ctx.createLinearGradient(640, 0, 640, 390);
        grad.addColorStop(0, `rgba(254, 240, 138, ${rayAlpha.toFixed(3)})`);
        grad.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(640 - 44, 0);
        ctx.lineTo(640 + 44, 0);
        ctx.lineTo(640 + spread, 390);
        ctx.lineTo(640 - spread, 390);
        ctx.closePath();
        ctx.fill();
      }
      // 浮尘粒子
      for (let i = 0; i < 20; i++) {
        const px = (i * 137 + this.animTime * 18) % THEME.W;
        const py = 18 + ((i * 73 - this.animTime * 14) % 320 + 320) % 320;
        const pa = 0.18 + 0.22 * Math.sin(this.animTime * 2.5 + i);
        ctx.fillStyle = `rgba(254, 240, 138, ${pa.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(px, py, 1.5 + (i % 2), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      this.drawCinemaFrame(ctx, 0);
      drawBadge(ctx, 40, 36, 232, 28, t('prologue.badge_1'), THEME.BG_PANEL, THEME.GOLD_LIGHT);
      drawButton(ctx, hits, 1110, 34, 134, 32, t('prologue.skip'), () => {
        SoundEngine.playClick();
        actions.onSkipPrologue();
      }, { variant: 'ghost', fontSize: 12 });

      const fade = easeOutCubic(Math.min(1, this.stageTime / 0.45));
      ctx.save();
      ctx.globalAlpha = fade;
      drawPrintCard(ctx, 110, 456, 1060, 226, { paper: true, topBandColor: THEME.VERMILION, topBandHeight: 6, radius: 8, shadowOffset: 6, strokeColor: THEME.INK_LINE, lineWidth: 2.5 });
      drawBadge(ctx, 138, 478, 196, 24, t('prologue.s0_act_badge'), THEME.BG_PANEL, THEME.GOLD_LIGHT);
      drawText(ctx, t('prologue.s0_title'), 138, 520, { size: 22, bold: true, color: THEME.PAPER_INK });
      const story0 = t('prologue.s0_body');
      drawWrappedText(ctx, story0, 138, 548, 752, 24, { size: 15, color: THEME.PAPER_MUTED, maxLines: 4 });
      hits.add(110, 456, 780, 226, () => { this.skipReveal = true; });
      drawButton(ctx, hits, 916, 584, 224, 52, t('prologue.s0_cta'), () => {
        if (actions.onEnterAct2Match) {
          SoundEngine.playClick();
          actions.onEnterAct2Match();
        } else {
          this.goStage(1);
        }
      }, {
        variant: 'gold',
        fontSize: 14,
      });
      ctx.restore();
      this.drawStageTransition(ctx);
      return;
    }

    // ==================== Stage 1: 90+2' 补时绝杀（暴雨 + 子弹时间准星） ====================
    if (this.stage === 1) {
      const flashLightning = !this.climaxShotTriggered && (this.animTime % 5.4 < 0.09);
      const kickZoom = this.climaxShotTriggered ? 1.13 - Math.min(0.05, this.climaxFlashTimer * 0.02) : 1.02 + Math.min(0.06, this.stageTime * 0.01);
      this.drawBackdropScene(ctx, 'prologue_02_last_kick', this.climaxShotTriggered ? 0.34 : 0.42, {
        zoom: kickZoom,
        tintColor: flashLightning ? 'rgba(224, 242, 254, 0.28)' : undefined,
      });

      // 实时暴雨斜线
      ctx.save();
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
      ctx.lineWidth = 1.2;
      for (const r of this.rainDrops) {
        ctx.globalAlpha = r.alpha;
        ctx.beginPath();
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x - r.len * 0.24, r.y + r.len);
        ctx.stroke();
      }
      ctx.restore();

      // 破门后 Cut-In 光轨 + 冲击波纹 + 金色纸屑
      if (this.climaxShotTriggered) {
        for (let wi = 0; wi < 2; wi++) {
          const wp = Math.max(0, 1 - (this.climaxFlashTimer - wi * 0.2) / 1.4);
          if (wp > 0 && wp < 1) {
            ctx.save();
            ctx.strokeStyle = this.perfectShot ? '#FDE047' : '#38BDF8';
            ctx.globalAlpha = (1 - wp) * 0.55;
            ctx.lineWidth = 3 * (1 - wp);
            ctx.beginPath();
            ctx.arc(640, 310, 40 + wp * 420, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }
        for (const p of this.confetti) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
          ctx.restore();
        }
      }

      if (this.climaxFlashTimer > 0) {
        const ultArt = AssetLoader.get('fx_skill_cutin_ult');
        const fp = Math.min(1, this.climaxFlashTimer / 0.55);
        if (ultArt && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = fp * 0.92;
          ctx.drawImage(ultArt, 0, 175, THEME.W, 240);
          ctx.restore();
        }
      }

      // 交互态：子弹时间准星缩圈
      if (!this.climaxShotTriggered) {
        const cx = 640;
        const cy = 266;
        const phase = this.getBulletRingPhase();
        const inSweet = phase >= 0.30 && phase <= 0.64;
        const outerR = 32 + phase * 68;
        ctx.save();
        // 黄金甜区环
        ctx.strokeStyle = inSweet ? 'rgba(250, 204, 21, 0.88)' : 'rgba(250, 204, 21, 0.38)';
        ctx.lineWidth = inSweet ? 14 : 10;
        ctx.beginPath();
        ctx.arc(cx, cy, 64, 0, Math.PI * 2);
        ctx.stroke();
        // 动态缩放瞄准圈
        ctx.strokeStyle = inSweet ? THEME.GOLD_HOT : '#38BDF8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
        ctx.stroke();
        drawText(ctx, inSweet ? 'PERFECT VOLLEY!' : t('prologue.s1_timing'), cx, cy + 92, {
          size: 12,
          bold: true,
          color: inSweet ? THEME.GOLD_HOT : '#BAE6FD',
          align: 'center',
          mono: true,
        });
        ctx.restore();
      }

      this.drawCinemaFrame(ctx, 1);
      drawBadge(ctx, 40, 36, 232, 28, t('prologue.badge_2'), THEME.BG_PANEL, THEME.GOLD_LIGHT);
      drawButton(ctx, hits, 1110, 34, 134, 32, t('prologue.skip'), () => actions.onSkipPrologue(), { variant: 'ghost', fontSize: 12 });

      if (!this.climaxShotTriggered) {
        drawPrintCard(ctx, 210, 444, 860, 232, { paper: false, topBandColor: THEME.BRASS, topBandHeight: 6, radius: 8, shadowOffset: 6, strokeColor: THEME.INK_LINE, lineWidth: 2.5 });
        drawBadge(ctx, 240, 466, 224, 24, t('prologue.s1_score_badge'), THEME.VERMILION, THEME.PAPER_CREAM);
        drawText(ctx, t('prologue.s1_prompt'), 640, 514, {
          size: 17.5,
          bold: true,
          color: THEME.TX1,
          align: 'center',
        });

        const bx = 340, by = 544, bw = 600, bh = 12;
        const pos = this.getBulletRingPhase();
        const inSweetBar = pos >= 0.30 && pos <= 0.64;
        drawRoundRect(ctx, bx, by, bw, bh, 6, THEME.BG_DEEP, THEME.INK_LINE, 1.5);
        drawRoundRect(ctx, bx + bw * 0.30, by, bw * 0.34, bh, 4, inSweetBar ? 'rgba(216, 168, 66, 0.72)' : 'rgba(216, 168, 66, 0.36)');
        ctx.fillStyle = inSweetBar ? THEME.LIME : THEME.BRASS;
        ctx.beginPath();
        ctx.arc(bx + bw * pos, by + bh / 2, 8.5, 0, Math.PI * 2);
        ctx.fill();

        drawButton(ctx, hits, 410, 580, 460, 58, t('prologue.s1_shoot_cta'), () => {
          this.triggerClimaxShot();
        }, { variant: 'primary', fontSize: 16 });
      } else {
        drawPrintCard(ctx, 110, 456, 1060, 226, { paper: true, topBandColor: THEME.LIME, topBandHeight: 6, radius: 8, shadowOffset: 6, strokeColor: THEME.INK_LINE, lineWidth: 2.5 });
        drawBadge(
          ctx,
          138,
          478,
          this.perfectShot ? 264 : 232,
          24,
          this.perfectShot ? t('prologue.s1_goal_perfect_badge') : t('prologue.s1_goal_normal_badge'),
          THEME.BG_PANEL,
          THEME.LIME
        );
        drawText(
          ctx,
          this.perfectShot ? t('prologue.s1_goal_perfect_title') : t('prologue.s1_goal_normal_title'),
          138,
          520,
          { size: 21, bold: true, color: THEME.PAPER_INK }
        );
        drawWrappedText(
          ctx,
          t('prologue.s1_goal_body'),
          138,
          548,
          752,
          24,
          { size: 15, color: THEME.PAPER_MUTED, maxLines: 4 }
        );
        drawButton(ctx, hits, 916, 584, 224, 52, t('prologue.s1_next_cta'), () => this.goStage(2, 'white'), {
          variant: 'gold',
          fontSize: 14,
        });
      }
      this.drawStageTransition(ctx);
      return;
    }

    // ==================== Stage 2: 寂静更衣室 · 老恩师来电 ====================
    if (this.stage === 2) {
      const slowPanY = Math.sin(this.stageTime * 0.45) * 6;
      this.drawBackdropScene(ctx, 'prologue_03_farewell_phone', 0.34, {
        zoom: 1.03 + Math.min(0.05, this.stageTime * 0.006),
        panY: slowPanY,
      });

      // 画面右下角来电手机呼吸脉冲光环
      ctx.save();
      const ringT = (this.animTime * 0.95) % 1;
      const ringR = 24 + ringT * 84;
      ctx.strokeStyle = '#38BDF8';
      ctx.globalAlpha = (1 - ringT) * 0.60;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(940, 428, ringR, 0, Math.PI * 2);
      ctx.stroke();

      // 拟真通话语音波形浮条（接入新版 PITCH PRINT 老恩师头像）
      drawRoundRect(ctx, 444, 392, 392, 52, 8, THEME.BG_PANEL, THEME.INK_LINE, 2.2);
      drawOldCoachAvatar(ctx, 452, 396, 42, 44, { radius: 6, showFrame: true });
      drawText(ctx, t('prologue.s2_call_banner'), 504, 418, { size: 13, bold: true, color: THEME.LIME });
      for (let bi = 0; bi < 14; bi++) {
        const amp = 4 + Math.abs(Math.sin(this.animTime * 8.5 + bi * 0.9)) * 16;
        ctx.fillStyle = bi % 2 === 0 ? THEME.LIME : THEME.BRASS;
        ctx.fillRect(682 + bi * 9, 418 - amp / 2, 4, amp);
      }
      ctx.restore();

      this.drawCinemaFrame(ctx, 2);
      drawBadge(ctx, 40, 36, 232, 28, t('prologue.badge_3'), THEME.BG_PANEL, THEME.LIME);
      drawButton(ctx, hits, 1110, 34, 134, 32, t('prologue.skip'), () => actions.onSkipPrologue(), { variant: 'ghost', fontSize: 12 });

      drawPrintCard(ctx, 110, 456, 1060, 226, { paper: true, topBandColor: THEME.COBALT, topBandHeight: 6, radius: 8, shadowOffset: 6, strokeColor: THEME.INK_LINE, lineWidth: 2.5 });
      drawBadge(ctx, 138, 478, 198, 24, t('prologue.s2_act_badge'), THEME.BG_PANEL, THEME.GOLD_LIGHT);
      drawText(ctx, t('prologue.s2_title'), 138, 520, { size: 21, bold: true, color: THEME.PAPER_INK });
      const story2 = t('prologue.s2_body');
      drawWrappedText(ctx, story2, 138, 548, 752, 24, { size: 15, color: THEME.PAPER_MUTED, maxLines: 4 });
      hits.add(110, 456, 780, 226, () => { this.skipReveal = true; });
      drawButton(ctx, hits, 916, 584, 224, 52, t('prologue.s2_next_cta'), () => this.goStage(3), {
        variant: 'primary',
        fontSize: 14,
      });
      this.drawStageTransition(ctx);
      return;
    }

    // ==================== Stage 3: 家乡泥地球场分岔抉择（晨雾 + 悬停动态运镜） ====================
    if (this.stage === 3) {
      const lx = 88, ly = 416, lw = 532, lh = 264;
      const rx = 660, ry = 416, rw = 532, rh = 264;
      const lHover = hits.isHovered(lx, ly, lw, lh);
      const rHover = hits.isHovered(rx, ry, rw, rh);
      this.hoverSide = lHover ? 'left' : rHover ? 'right' : 'none';

      const camZoom = 1.04 - this.hoverBlend * 0.04;
      const camPanX = this.hoverBlend * -24;
      const tint =
        this.hoverBlend < -0.15
          ? `rgba(245, 158, 11, ${Math.min(0.14, Math.abs(this.hoverBlend) * 0.14).toFixed(3)})`
          : this.hoverBlend > 0.15
          ? `rgba(56, 189, 248, ${Math.min(0.12, Math.abs(this.hoverBlend) * 0.12).toFixed(3)})`
          : undefined;
      this.drawBackdropScene(ctx, 'prologue_04_hometown_club', 0.36, {
        zoom: camZoom,
        panX: camPanX,
        tintColor: tint,
      });

      // 多层半透明清晨薄雾漂流 + 朝阳丁达尔斜光
      ctx.save();
      for (let mi = 0; mi < 3; mi++) {
        const mistY = 230 + mi * 72;
        const mistShift = ((this.animTime * (16 + mi * 9) + mi * 280) % (THEME.W + 400)) - 200;
        const mg = ctx.createRadialGradient(mistShift, mistY, 20, mistShift, mistY, 340);
        mg.addColorStop(0, 'rgba(226, 232, 240, 0.14)');
        mg.addColorStop(1, 'rgba(226, 232, 240, 0)');
        ctx.fillStyle = mg;
        ctx.fillRect(0, mistY - 120, THEME.W, 240);
      }
      ctx.globalCompositeOperation = 'screen';
      const sunGrad = ctx.createLinearGradient(180, 60, 720, 420);
      sunGrad.addColorStop(0, 'rgba(253, 224, 71, 0.16)');
      sunGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.moveTo(80, 0);
      ctx.lineTo(360, 0);
      ctx.lineTo(920, 480);
      ctx.lineTo(420, 480);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      this.drawCinemaFrame(ctx, 3);
      drawBadge(ctx, 40, 36, 232, 28, t('prologue.badge_4'), THEME.BG_PANEL, THEME.GOLD_LIGHT);

      drawPrintCard(ctx, 220, 56, 840, 104, { paper: false, topBandColor: THEME.BRASS, topBandHeight: 5, radius: 8, shadowOffset: 5, strokeColor: THEME.INK_LINE, lineWidth: 2.5 });
      drawText(ctx, t('prologue.s3_header_title'), 640, 88, { size: 22, bold: true, color: THEME.GOLD_LIGHT, align: 'center' });
      drawText(
        ctx,
        t('prologue.s3_header_body'),
        640,
        124,
        { size: 13.5, color: THEME.TX1, align: 'center' }
      );

      // 左卡：接受邀约，重返家乡执教（PITCH PRINT 暖纸 + 朱红主钮）
      const capName = t('prologue.captain_name');
      drawPrintCard(ctx, lx, ly, lw, lh, { paper: true, topBandColor: THEME.VERMILION, topBandHeight: 7, radius: 8, shadowOffset: lHover ? 7 : 5, strokeColor: THEME.INK_LINE, lineWidth: 2.5 });
      drawFoilShimmer(ctx, lx, ly, lw, lh, this.animTime * 0.8, 'rgba(216, 168, 66, 0.16)');
      drawBadge(ctx, lx + 22, ly + 18, 196, 24, t('prologue.s3_left_badge'), THEME.BG_PANEL, THEME.GOLD_LIGHT);
      drawPlayerAvatar(
        ctx,
        lx + 24,
        ly + 48,
        110,
        94,
        { id: 'captain_lin_feng', name: capName, age: 38, role: 'ST', tier: 'S', isCaptain: true },
        { primaryColor: '#DC2626', secondaryColor: '#FACC15' },
        { radius: 6, showFrame: true }
      );
      drawText(ctx, t('prologue.s3_left_title'), lx + 156, ly + 70, { size: 18, bold: true, color: THEME.PAPER_INK });
      drawBadge(ctx, lx + 156, ly + 88, 286, 22, t('prologue.s3_left_cap_badge', { name: capName }), THEME.BG_PANEL, THEME.LIME);
      drawText(ctx, t('prologue.s3_left_stats'), lx + 156, ly + 126, { size: 12, bold: true, color: THEME.COBALT });
      drawWrappedText(
        ctx,
        t('prologue.s3_left_body'),
        lx + 22,
        ly + 152,
        lw - 44,
        20,
        { size: 13, color: THEME.PAPER_MUTED, maxLines: 2 }
      );
      drawButton(ctx, hits, lx + 22, ly + lh - 58, lw - 44, 46, t('prologue.s3_left_cta'), () => {
        SoundEngine.playGoalCheer();
        actions.onAcceptHometown();
      }, { variant: 'primary', fontSize: 15 });

      // 右卡：彩蛋抉择 — 婉拒邀约，体面归隐结局（PITCH PRINT 暖纸 + 黄铜钮）
      drawPrintCard(ctx, rx, ry, rw, rh, { paper: true, topBandColor: THEME.BRASS, topBandHeight: 7, radius: 8, shadowOffset: rHover ? 7 : 5, strokeColor: THEME.INK_LINE, lineWidth: 2.5 });
      drawBadge(ctx, rx + 22, ry + 18, 196, 24, t('prologue.s3_right_badge'), THEME.BG_PANEL, THEME.PAPER_CREAM);
      drawText(ctx, t('prologue.s3_right_title'), rx + 22, ry + 70, { size: 17.5, bold: true, color: THEME.PAPER_INK });
      drawWrappedText(
        ctx,
        t('prologue.s3_right_body'),
        rx + 22,
        ry + 102,
        rw - 44,
        22,
        { size: 13.5, color: THEME.PAPER_MUTED, maxLines: 3 }
      );
      drawText(ctx, t('prologue.s3_right_unlock'), rx + 22, ry + 180, { size: 12.5, bold: true, color: THEME.VERMILION });
      drawButton(ctx, hits, rx + 22, ry + rh - 58, rw - 44, 46, t('prologue.s3_right_cta'), () => {
        SoundEngine.playFanfare();
        actions.onDeclineSecretEnding();
        this.goStage(4);
      }, { variant: 'gold', fontSize: 14 });
      this.drawStageTransition(ctx);
      return;
    }

    // ==================== Stage 4: 隐藏彩蛋体面结局 (夕阳海边咖啡馆全画幅演出) ====================
    const endArtId: ArtAssetId = 'prologue_05_retired_ending';
    const slowHorizontalPan = Math.sin(this.stageTime * 0.22) * 18;
    this.drawBackdropScene(ctx, endArtId, 0.16, {
      zoom: 1.05,
      panX: slowHorizontalPan,
      tintColor: 'rgba(251, 191, 36, 0.05)',
    });
    for (let i = 0; i < 30; i++) {
      const px = ((i * 113 + this.animTime * 16) % THEME.W);
      const py = ((i * 71 - this.animTime * 10) % THEME.H + THEME.H) % THEME.H;
      const a = 0.28 + 0.28 * Math.sin(this.animTime * 2 + i);
      ctx.fillStyle = `rgba(254, 240, 138, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const enterAlpha = easeOutCubic(Math.min(1, this.stageTime / 0.55));
    const slideOffset = (1 - easeOutBack(Math.min(1, this.stageTime / 0.55))) * 22;
    ctx.save();
    ctx.globalAlpha = enterAlpha;

    drawBadge(ctx, 84, 34, 252, 28, t('prologue.s4_badge'), THEME.BG_PANEL, THEME.GOLD_LIGHT);
    ctx.save();
    drawText(ctx, t('prologue.s4_title'), 84, 96, { size: 34, bold: true, italic: true, color: THEME.GOLD_HOT });
    drawText(ctx, 'SOME LEGENDS KEEP FIGHTING — OTHERS KNOW WHEN TO TAKE A BOW', 84, 130, {
      size: 12,
      bold: true,
      color: '#FDE68A',
      mono: true,
    });
    ctx.restore();

    const px = 84, py = 368 + slideOffset, pw = 1112, ph = 316;
    drawPrintCard(ctx, px, py, pw, ph, { paper: false, topBandColor: THEME.BRASS, topBandHeight: 6, radius: 10, shadowOffset: 6, strokeColor: THEME.INK_LINE, lineWidth: 2.5 });
    drawFoilShimmer(ctx, px, py, pw, ph, this.animTime * 0.55, 'rgba(216, 168, 66, 0.14)');

    drawPrintCard(ctx, px + 26, py + 22, pw - 52, 128, { paper: true, radius: 8, shadowOffset: 3, strokeColor: THEME.INK_LINE, lineWidth: 2 });
    drawWrappedText(
      ctx,
      t('prologue.s4_body'),
      px + 48,
      py + 40,
      pw - 96,
      24,
      { size: 14, color: THEME.PAPER_INK, maxLines: 4 }
    );

    const stats: Array<[string, string]> = [
      [t('prologue.s4_stat1_lbl'), t('prologue.s4_stat1_val')],
      [t('prologue.s4_stat2_lbl'), t('prologue.s4_stat2_val')],
      [t('prologue.s4_stat3_lbl'), t('prologue.s4_stat3_val')],
      [t('prologue.s4_stat4_lbl'), t('prologue.s4_stat4_val')],
    ];
    stats.forEach(([lbl, val], si) => {
      const sx = px + 26 + si * 268;
      const sy = py + 164;
      drawRoundRect(ctx, sx, sy, 252, 62, 6, THEME.BG_PANEL, si === 3 ? THEME.BRASS : THEME.INK_LINE, 2);
      drawText(ctx, lbl, sx + 126, sy + 18, { size: 12, color: THEME.TX2, align: 'center' });
      drawText(ctx, val, sx + 126, sy + 42, { size: 16.5, bold: true, color: si === 3 ? THEME.BRASS : THEME.TX1, align: 'center' });
    });

    drawText(ctx, t('prologue.s4_end_line'), 640, py + 244, {
      size: 13,
      bold: true,
      color: THEME.GOLD_HOT,
      align: 'center',
    });

    drawButton(ctx, hits, px + 26, py + ph - 58, 340, 44, t('prologue.s4_return_cta'), () => {
      SoundEngine.playClick();
      actions.onReturnTitle();
    }, { variant: 'gold', fontSize: 14, icon: 'home' });
    drawButton(ctx, hits, px + pw - 396, py + ph - 58, 370, 44, t('prologue.s4_reconsider_cta'), () => {
      SoundEngine.playGoalCheer();
      actions.onAcceptHometown();
    }, { variant: 'ghost', fontSize: 13.5 });
    ctx.restore();
    this.drawStageTransition(ctx);
  }
}
