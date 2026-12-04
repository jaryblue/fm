/**
 * 桌面端与移动端设置弹窗（PITCH PRINT 风格：界面语言、音频模式、门户样式、画质、BGM / SFX 音量滑条）
 */

import { getLocale, t, UserLocale } from '../../core/src/i18n';
import { drawBadge, drawButton, drawPrintCard, drawRoundRect, drawText, HitRegistry } from './CanvasKit';
import { PlatformAdapter } from './Platform';
import { AudioMode, SoundEngine } from './SoundEngine';
import { IS_MOBILE, THEME, VIEWPORT } from './Theme';

export type PortalLayoutMode = 'stadium' | 'classic';
export type QualityMode = 'eco' | 'hd' | 'ultra';

export interface SettingsCallbacks {
  platform: PlatformAdapter;
  onPersistSettings: () => void;
  onRequestQuit?: () => void;
  onResetTutorial?: () => void;
  portalLayout?: PortalLayoutMode;
  onChangePortalLayout?: (mode: PortalLayoutMode) => void;
  qualityMode?: QualityMode;
  onChangeQualityMode?: (mode: QualityMode) => void;
  locale?: UserLocale;
  onChangeLocale?: (locale: UserLocale) => void;
  aiDifficultyPct?: number;
  onChangeAiDifficulty?: (pct: number) => void;
}

export class SettingsModal {
  private visible = false;
  private draggingSlider: 'bgm' | 'sfx' | 'ai_diff' | null = null;
  private onChangeAiDifficultyCb?: (pct: number) => void;

  public isOpen(): boolean {
    return this.visible;
  }

  public open(): void {
    this.visible = true;
    this.draggingSlider = null;
  }

  public close(): void {
    this.visible = false;
    this.draggingSlider = null;
  }

  private applySliderAt(kind: 'bgm' | 'sfx' | 'ai_diff', x: number, barX: number, barW: number, onPersist: () => void): void {
    const ratio = Math.max(0, Math.min(1, (x - barX) / barW));
    if (kind === 'ai_diff') {
      const pct = Math.max(100, Math.min(150, 100 + Math.round(ratio * 10) * 5));
      this.onChangeAiDifficultyCb?.(pct);
      onPersist();
      return;
    }
    const snapped = Math.round(ratio * 20) / 20;
    if (kind === 'bgm') {
      SoundEngine.setBgmVolume(snapped);
    } else {
      SoundEngine.setSfxVolume(snapped);
    }
    onPersist();
  }

  public onPointerMove(x: number, _y: number, onPersist: () => void): void {
    if (!this.visible || !this.draggingSlider) return;
    const barX = (THEME.W - 572) / 2 + 78;
    const barW = 416;
    this.applySliderAt(this.draggingSlider, x, barX, barW, onPersist);
  }

  public onPointerUp(): void {
    if (this.draggingSlider === 'sfx') {
      SoundEngine.playClick();
    }
    this.draggingSlider = null;
  }

  public render(ctx: CanvasRenderingContext2D, hits: HitRegistry, cb: SettingsCallbacks): void {
    if (!this.visible) return;
    this.onChangeAiDifficultyCb = cb.onChangeAiDifficulty;

    ctx.fillStyle = 'rgba(7, 16, 12, 0.84)';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    hits.clear();

    const mw = 572;
    const mh = IS_MOBILE ? 536 : 676;
    const mx = (THEME.W - mw) / 2;
    const my = (THEME.H - mh) / 2;

    drawPrintCard(ctx, mx, my, mw, mh, {
      paper: false,
      radius: 12,
      shadowOffset: 6,
      strokeColor: THEME.BORDER_GOLD,
      lineWidth: 2,
    });
    drawText(ctx, t('settings.title'), mx + 28, my + 34, { size: 20, bold: true, color: THEME.GOLD_LIGHT });
    drawButton(ctx, hits, mx + mw - 102, my + 16, 78, 36, t('common.close'), () => {
      this.close();
    }, { variant: 'ghost', fontSize: 12.5, icon: 'close' });

    // 界面语言切换：简体中文 / English
    const curLocale: UserLocale = cb.locale ?? (getLocale() === 'zh-CN' ? 'zh-CN' : 'en');
    drawText(ctx, t('settings.language'), mx + 28, my + 82, { size: 14, bold: true, color: THEME.TX1 });
    const langOpts: Array<[UserLocale, string]> = [
      ['zh-CN', t('settings.lang_zh')],
      ['en', t('settings.lang_en')],
    ];
    langOpts.forEach(([loc, label], idx) => {
      const isAct = curLocale === loc;
      drawButton(ctx, hits, mx + 136 + idx * 208, my + 64, 198, 36, label, () => {
        cb.onChangeLocale?.(loc);
        SoundEngine.playClick();
        cb.onPersistSettings();
      }, { active: isAct, variant: isAct ? 'gold' : 'ghost', fontSize: 12.5 });
    });

    const rowShift = 44;
    const modes: Array<[AudioMode, string]> = [
      ['all', t('settings.audio_all')],
      ['sfx_only', t('settings.audio_sfx')],
      ['muted', t('settings.audio_muted')],
    ];
    drawText(ctx, t('settings.audio_mode'), mx + 28, my + 82 + rowShift, { size: 14, bold: true, color: THEME.TX1 });
    modes.forEach(([m, label], idx) => {
      drawButton(ctx, hits, mx + 136 + idx * 136, my + 64 + rowShift, 126, 36, label, () => {
        SoundEngine.setAudioMode(m);
        if (m !== 'muted') SoundEngine.playClick();
        cb.onPersistSettings();
      }, { active: SoundEngine.audioMode === m, variant: SoundEngine.audioMode === m ? 'gold' : 'ghost', fontSize: 12.5 });
    });

    // 门户样式切换：球场门户（全景主场） / 经典门户（2×2 票根高效版）
    const curLayout: PortalLayoutMode = cb.portalLayout ?? 'stadium';
    drawText(ctx, t('settings.portal_layout'), mx + 28, my + 128 + rowShift, { size: 14, bold: true, color: THEME.TX1 });
    const layoutOpts: Array<[PortalLayoutMode, string]> = [
      ['stadium', t('settings.portal_stadium')],
      ['classic', t('settings.portal_classic')],
    ];
    layoutOpts.forEach(([mode, label], idx) => {
      const isAct = curLayout === mode;
      drawButton(ctx, hits, mx + 136 + idx * 208, my + 110 + rowShift, 198, 36, label, () => {
        cb.onChangePortalLayout?.(mode);
        SoundEngine.playClick();
        cb.onPersistSettings();
      }, { active: isAct, variant: isAct ? 'lime' : 'ghost', fontSize: 12.5 });
    });

    // 画质模式：省电 1.5x / 高清 2.0x / 高性能超清（原生全 DPR + 不限帧）
    const curQuality: QualityMode = cb.qualityMode ?? (IS_MOBILE ? 'eco' : 'hd');
    drawText(ctx, t('settings.quality_mode'), mx + 28, my + 174 + rowShift, { size: 14, bold: true, color: THEME.TX1 });
    const qualityOpts: Array<[QualityMode, string]> = [
      ['eco', t('settings.quality_eco')],
      ['hd', t('settings.quality_hd')],
      ['ultra', t('settings.quality_ultra')],
    ];
    qualityOpts.forEach(([qMode, qLabel], idx) => {
      const isAct = curQuality === qMode;
      drawButton(ctx, hits, mx + 136 + idx * 138, my + 156 + rowShift, 130, 36, qLabel, () => {
        cb.onChangeQualityMode?.(qMode);
        SoundEngine.playClick();
        cb.onPersistSettings();
      }, { active: isAct, variant: isAct ? (qMode === 'ultra' ? 'primary' : qMode === 'eco' ? 'lime' : 'gold') : 'ghost', fontSize: 12 });
    });

    const yOff = 90 + rowShift;
    const barX = mx + 78;
    const barW = 416;
    const bgmVol = SoundEngine.getBgmVolume();
    const sfxVol = SoundEngine.getSfxVolume();

    drawText(ctx, t('settings.bgm_volume'), mx + 28, my + 128 + yOff, { size: 14, bold: true, color: THEME.TX1 });
    drawText(ctx, `${Math.round(bgmVol * 100)}%`, mx + mw - 28, my + 128 + yOff, {
      size: 14,
      bold: true,
      color: THEME.GOLD_LIGHT,
      align: 'right',
      mono: true,
    });
    drawRoundRect(ctx, barX, my + 148 + yOff, barW, 12, 6, THEME.BG_DEEP, THEME.BORDER);
    if (bgmVol > 0) {
      drawRoundRect(ctx, barX, my + 148 + yOff, Math.max(12, barW * bgmVol), 12, 6, THEME.GOLD_LIGHT);
    }
    const bgmKnobX = barX + barW * bgmVol;
    drawRoundRect(ctx, bgmKnobX - 10, my + 143 + yOff, 20, 22, 6, THEME.GOLD_HOT, THEME.INK_LINE, 1.8);
    hits.addTouchTarget(barX - 12, my + 132 + yOff, barW + 24, 44, () => {
      this.draggingSlider = 'bgm';
      this.applySliderAt('bgm', hits.hoverX, barX, barW, cb.onPersistSettings);
    });

    drawText(ctx, t('settings.sfx_volume'), mx + 28, my + 194 + yOff, { size: 14, bold: true, color: THEME.TX1 });
    drawText(ctx, `${Math.round(sfxVol * 100)}%`, mx + mw - 28, my + 194 + yOff, {
      size: 14,
      bold: true,
      color: THEME.LIME,
      align: 'right',
      mono: true,
    });
    drawRoundRect(ctx, barX, my + 214 + yOff, barW, 12, 6, THEME.BG_DEEP, THEME.BORDER);
    if (sfxVol > 0) {
      drawRoundRect(ctx, barX, my + 214 + yOff, Math.max(12, barW * sfxVol), 12, 6, THEME.LIME);
    }
    const sfxKnobX = barX + barW * sfxVol;
    drawRoundRect(ctx, sfxKnobX - 10, my + 209 + yOff, 20, 22, 6, THEME.LIME, THEME.INK_LINE, 1.8);
    hits.addTouchTarget(barX - 12, my + 198 + yOff, barW + 24, 44, () => {
      this.draggingSlider = 'sfx';
      this.applySliderAt('sfx', hits.hoverX, barX, barW, cb.onPersistSettings);
      SoundEngine.playClick();
    });

    // AI 球队难度滑块（100% ~ 150%，可突破上限）
    const aiDiffPct = Math.max(100, Math.min(150, cb.aiDifficultyPct ?? 100));
    const aiDiffRatio = (aiDiffPct - 100) / 50;
    const aiDiffTierLabel = aiDiffPct >= 145
      ? t('settings.ai_diff_hell')
      : aiDiffPct >= 125
      ? t('settings.ai_diff_hard')
      : aiDiffPct >= 110
      ? t('settings.ai_diff_adv')
      : t('settings.ai_diff_std');
    const aiDiffColor = aiDiffPct >= 145 ? '#F87171' : aiDiffPct >= 125 ? '#FB923C' : aiDiffPct >= 110 ? THEME.GOLD_LIGHT : THEME.LIME;
    drawText(ctx, t('settings.ai_difficulty'), mx + 28, my + 258 + yOff, { size: 14, bold: true, color: THEME.TX1 });
    drawText(ctx, `${aiDiffPct}% · ${aiDiffTierLabel}`, mx + mw - 28, my + 258 + yOff, {
      size: 13.5,
      bold: true,
      color: aiDiffColor,
      align: 'right',
      mono: true,
    });
    drawRoundRect(ctx, barX, my + 278 + yOff, barW, 12, 6, THEME.BG_DEEP, THEME.BORDER);
    if (aiDiffRatio > 0) {
      drawRoundRect(ctx, barX, my + 278 + yOff, Math.max(12, barW * aiDiffRatio), 12, 6, aiDiffColor);
    }
    const aiKnobX = barX + barW * aiDiffRatio;
    drawRoundRect(ctx, aiKnobX - 10, my + 273 + yOff, 20, 22, 6, aiDiffColor, THEME.INK_LINE, 1.8);
    drawText(ctx, t('settings.ai_diff_hint'), mx + 28, my + 306 + yOff, { size: 11.5, color: THEME.TX3 });
    hits.addTouchTarget(barX - 12, my + 262 + yOff, barW + 24, 44, () => {
      this.draggingSlider = 'ai_diff';
      this.applySliderAt('ai_diff', hits.hoverX, barX, barW, cb.onPersistSettings);
      SoundEngine.playClick();
    });

    const extraOff = 70;
    if (!IS_MOBILE) {
      const isFs = cb.platform.isFullscreen?.() ?? false;
      drawText(ctx, t('settings.display_mode'), mx + 28, my + 268 + yOff + extraOff, { size: 14, bold: true, color: THEME.TX1 });
      drawBadge(ctx, mx + 136, my + 256 + yOff + extraOff, 124, 26, isFs ? t('settings.display_fullscreen') : t('settings.display_windowed'), THEME.BG_DEEP, isFs ? THEME.LIME : THEME.GOLD_LIGHT);
      if (cb.platform.toggleFullscreen) {
        drawButton(ctx, hits, mx + 272, my + 250 + yOff + extraOff, 272, 38, isFs ? t('settings.toggle_windowed') : t('settings.toggle_fullscreen'), () => {
          cb.platform.toggleFullscreen!();
          SoundEngine.playClick();
        }, { variant: 'primary', fontSize: 12.5 });
      }

      drawPrintCard(ctx, mx + 28, my + 302 + yOff + extraOff, mw - 56, 84, {
        paper: true,
        radius: 8,
        shadowOffset: 3,
        strokeColor: THEME.INK_LINE,
        lineWidth: 1.5,
      });
      drawText(ctx, t('settings.shortcuts_title'), mx + 44, my + 322 + yOff + extraOff, { size: 13.5, bold: true, color: THEME.PAPER_INK });
      drawText(ctx, t('settings.shortcuts_line1'), mx + 44, my + 348 + yOff + extraOff, {
        size: 12.5,
        color: THEME.PAPER_MUTED,
        allowCompact: true,
      });
      drawText(ctx, t('settings.shortcuts_line2'), mx + 44, my + 370 + yOff + extraOff, {
        size: 12.5,
        color: THEME.PAPER_MUTED,
        allowCompact: true,
      });
    }

    const hasQuit = !!(cb.platform.quitApp && cb.onRequestQuit);
    if (hasQuit) {
      drawButton(ctx, hits, mx + 28, my + mh - 62, 136, 44, t('settings.quit_game'), () => {
        cb.onRequestQuit!();
      }, { variant: 'danger', fontSize: 13.5 });
    }
    if (cb.onResetTutorial) {
      const tutBtnX = hasQuit ? mx + 176 : mx + 28;
      drawButton(ctx, hits, tutBtnX, my + mh - 62, 160, 44, t('settings.reset_tutorial'), () => {
        cb.onResetTutorial!();
        this.close();
        SoundEngine.playClick();
      }, { variant: 'ghost', fontSize: 13 });
    }
    drawButton(ctx, hits, mx + mw - 194, my + mh - 62, 166, 44, t('common.done'), () => {
      this.close();
      SoundEngine.playClick();
    }, { variant: 'gold', fontSize: 13.5 });
  }
}
