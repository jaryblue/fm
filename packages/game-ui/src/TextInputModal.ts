/**
 * Canvas 内置文本输入弹窗（PITCH PRINT 暖纸档案输入卡，支持中文 IME 与键盘/鼠标操作）
 */

import { isCJKLocale, t } from '../../core/src/i18n';
import { getActiveGenerationRegion } from '../../core/src/PlayerPool';
import { generateRegionClubIdentity } from '../../core/src/regions';
import { drawButton, drawPrintCard, drawRoundRect, drawText, drawWrappedText, fitText, HitRegistry } from './CanvasKit';
import { PlatformAdapter } from './Platform';
import { SoundEngine } from './SoundEngine';
import { IS_MOBILE, THEME, VIEWPORT } from './Theme';

export class TextInputModal {
  private visible = false;
  private title = '';
  private value = '';
  private maxLen = 12;
  private hideRandomBtn = false;
  private showPasteBtn = false;
  private mode: 'text' | 'code' = 'text';
  private hintText = '';
  private hasDomOverlay = false;
  private platform: PlatformAdapter | null = null;
  private onSubmit: ((val: string) => void) | null = null;
  private unbindIme: (() => void) | null = null;
  private blinkTimer = 0;

  public isOpen(): boolean {
    return this.visible;
  }

  private getInputOverlayRect(): { x: number; y: number; w: number; h: number } {
    const mw = 540;
    const mh = 264;
    const mx = (THEME.W - mw) / 2;
    const my = (THEME.H - mh) / 2;
    const ix = mx + 24;
    const iy = my + 108;
    const iw = mw - 48;
    const ih = 50;
    // 预留右侧字数计数和清除按钮空间，避免原生输入框遮挡按钮
    return { x: ix + 4, y: iy + 2, w: iw - 98, h: ih - 4 };
  }

  public open(
    title: string,
    defaultValue: string,
    onSubmit: (val: string) => void,
    opts?: {
      maxLen?: number;
      platform?: PlatformAdapter;
      hideRandomBtn?: boolean;
      showPasteBtn?: boolean;
      mode?: 'text' | 'code';
      placeholder?: string;
    }
  ): void {
    this.close();
    this.visible = true;
    this.title = title;
    this.maxLen = opts?.maxLen ?? 12;
    this.hideRandomBtn = Boolean(opts?.hideRandomBtn);
    this.showPasteBtn = Boolean(opts?.showPasteBtn);
    this.mode = opts?.mode ?? 'text';
    this.hintText = '';
    this.platform = opts?.platform ?? null;
    this.value = defaultValue.slice(0, this.maxLen);
    this.onSubmit = onSubmit;
    this.blinkTimer = 0;
    this.hasDomOverlay = Boolean(opts?.platform?.bindImeInput);

    if (opts?.platform?.bindImeInput) {
      this.unbindIme = opts.platform.bindImeInput(
        this.value,
        this.maxLen,
        (next) => {
          this.value = next.slice(0, this.maxLen);
          this.hintText = '';
        },
        () => this.confirm(),
        () => this.close(),
        {
          rect: this.getInputOverlayRect(),
          placeholder: opts?.placeholder,
          mode: this.mode,
        }
      );
    }
  }

  private applyValueAndSync(next: string): void {
    this.value = next.slice(0, this.maxLen);
    this.platform?.syncImeInputValue?.(this.value);
  }

  private handlePasteClick(): void {
    SoundEngine.playClick();
    if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
      navigator.clipboard.readText().then(
        (clipText) => {
          const cleaned = clipText.trim();
          if (!cleaned) {
            this.hintText = t('input.clip_empty');
            return;
          }
          const next = this.mode === 'code' ? cleaned.replace(/\s+/g, '') : cleaned;
          this.applyValueAndSync(next);
          this.hintText = t('input.clip_pasted');
        },
        () => {
          const el = typeof document !== 'undefined' ? (document.getElementById('imeBridge') as HTMLInputElement | null) : null;
          el?.focus();
          this.hintText = t('input.clip_long_press');
        }
      );
    } else {
      const el = typeof document !== 'undefined' ? (document.getElementById('imeBridge') as HTMLInputElement | null) : null;
      el?.focus();
      this.hintText = t('input.clip_long_press');
    }
  }

  public close(): void {
    if (this.unbindIme) {
      this.unbindIme();
      this.unbindIme = null;
    }
    this.visible = false;
    this.hasDomOverlay = false;
    this.platform = null;
    this.hintText = '';
    this.onSubmit = null;
  }

  public confirm(): void {
    const trimmed = this.value.trim().slice(0, this.maxLen);
    const cb = this.onSubmit;
    this.close();
    if (trimmed && cb) {
      SoundEngine.playClick();
      cb(trimmed);
    }
  }

  public update(dtSec: number): void {
    if (!this.visible) return;
    this.blinkTimer += dtSec;
  }

  public onKeyDown(code: string, key?: string): boolean {
    if (!this.visible) return false;
    if (code === 'Escape') {
      this.close();
      return true;
    }
    if (code === 'Enter' || code === 'NumpadEnter') {
      this.confirm();
      return true;
    }
    if (code === 'Backspace') {
      this.applyValueAndSync(this.value.slice(0, -1));
      return true;
    }
    if (key && key.length === 1 && key !== 'Process') {
      if (this.value.length < this.maxLen) {
        this.applyValueAndSync(this.value + key);
      }
      return true;
    }
    return true;
  }

  public render(ctx: CanvasRenderingContext2D, hits: HitRegistry): void {
    if (!this.visible) return;

    ctx.fillStyle = 'rgba(7, 16, 12, 0.84)';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    hits.clear();

    const mw = 540;
    const mh = 264;
    const mx = (THEME.W - mw) / 2;
    const my = (THEME.H - mh) / 2;

    drawPrintCard(ctx, mx, my, mw, mh, {
      paper: true,
      topBandColor: THEME.BG_PANEL,
      radius: 12,
      shadowOffset: 6,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2,
    });
    drawText(ctx, fitText(ctx, this.title, mw - 48, 18.5, true, true), mx + 24, my + 44, {
      size: 18.5,
      bold: true,
      color: THEME.PAPER_INK,
      rawSize: true,
    });
    const subtitle =
      this.hintText ||
      (this.showPasteBtn
        ? IS_MOBILE
          ? t('input.hint_paste_mobile')
          : t('input.hint_paste_desk')
        : IS_MOBILE
        ? t('input.hint_name_mobile')
        : t('input.hint_name_desk'));
    drawWrappedText(ctx, subtitle, mx + 24, my + 64, mw - 48, 17, {
      size: 12.5,
      color: this.hintText ? THEME.RED : THEME.PAPER_MUTED,
      maxLines: 2,
      rawSize: true,
    });

    const ix = mx + 24;
    const iy = my + 108;
    const iw = mw - 48;
    const ih = 50;
    drawRoundRect(ctx, ix, iy, iw, ih, 8, THEME.BG_DEEP, THEME.GOLD_LIGHT, 1.8);
    hits.addTouchTarget(ix, iy, iw - 44, ih, () => {
      const el = typeof document !== 'undefined' ? (document.getElementById('imeBridge') as HTMLInputElement | null) : null;
      if (el) {
        el.focus();
        const len = el.value.length;
        try {
          el.setSelectionRange(len, len);
        } catch {
          // ignore
        }
      }
    });

    if (!this.hasDomOverlay) {
      const display = this.value || '';
      drawText(ctx, display, ix + 16, iy + ih / 2, {
        size: 20,
        bold: true,
        color: THEME.PAPER_CREAM,
      });

      if (Math.floor(this.blinkTimer * 2.2) % 2 === 0) {
        ctx.save();
        ctx.font = `bold 20px ${THEME.FONT_FAMILY}`;
        const tw = ctx.measureText(display).width;
        ctx.fillStyle = THEME.LIME;
        ctx.fillRect(ix + 18 + tw, iy + 13, 2, 24);
        ctx.restore();
      }
    }

    if (this.value.length > 0) {
      drawText(ctx, `${this.value.length}/${this.maxLen}`, ix + iw - 48, iy + ih / 2, {
        size: 12,
        color: THEME.TX2,
        align: 'right',
        mono: true,
      });
      drawButton(ctx, hits, ix + iw - 40, iy + 9, 32, 32, '×', () => {
        this.applyValueAndSync('');
        SoundEngine.playClick();
      }, { variant: 'ghost', fontSize: 15 });
    } else {
      drawText(ctx, `${this.value.length}/${this.maxLen}`, ix + iw - 14, iy + ih / 2, {
        size: 12,
        color: THEME.TX2,
        align: 'right',
        mono: true,
      });
    }

    if (this.showPasteBtn) {
      drawButton(ctx, hits, mx + 24, my + mh - 62, 112, 44, t('input.btn_paste'), () => {
        this.handlePasteClick();
      }, { variant: 'primary', fontSize: 13 });
    } else if (!this.hideRandomBtn) {
      drawButton(ctx, hits, mx + 24, my + mh - 62, 132, 44, t('input.btn_random_name'), () => {
        const gen = generateRegionClubIdentity(getActiveGenerationRegion());
        this.applyValueAndSync(isCJKLocale() ? gen.name.zh : gen.name.en);
        SoundEngine.playClick();
      }, { variant: 'primary', fontSize: 13, icon: 'dice' });
    }

    drawButton(ctx, hits, mx + mw - 232, my + mh - 62, 96, 44, t('common.cancel'), () => {
      this.close();
    }, { variant: 'ghost', fontSize: 13 });

    drawButton(ctx, hits, mx + mw - 124, my + mh - 62, 100, 44, t('common.confirm'), () => {
      this.confirm();
    }, { variant: 'gold', fontSize: 13.5, disabled: this.value.trim().length === 0 });
  }
}
