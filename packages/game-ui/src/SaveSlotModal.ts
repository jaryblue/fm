/**
 * 多存档槽位管理弹窗（PITCH PRINT 档案馆文件夹槽位）
 */

import { t, tPhaseName } from '../../core/src/i18n';
import { getClubDisplayName } from '../../core/src/regions';
import { decompressSaveString } from '../../core/src/SaveCompression';
import { CloudSyncState, formatSaveTimestamp } from './CloudSaveService';
import { drawBadge, drawButton, drawPrintCard, drawRoundRect, drawText, fitText, HitRegistry } from './CanvasKit';
import { PlatformAdapter } from './Platform';
import { SoundEngine } from './SoundEngine';
import { THEME, VIEWPORT } from './Theme';

interface ParsedSlotSummary {
  slotId: string;
  label: string;
  isEmpty: boolean;
  clubName: string;
  seasonNumber: number;
  phaseText: string;
  metaPoints: number;
  squadCount: number;
  savedAt?: number;
}

function parseSlotSummary(slotId: string, idx: number, raw: string | null): ParsedSlotSummary {
  const label = t('title.slot_label', { n: idx + 1 });
  if (!raw) {
    return {
      slotId,
      label,
      isEmpty: true,
      clubName: t('save.empty_name'),
      seasonNumber: 0,
      phaseText: t('save.empty_hint'),
      metaPoints: 0,
      squadCount: 0,
    };
  }
  try {
    const obj = JSON.parse(decompressSaveString(raw)) as {
      seasonNumber?: number;
      currentRound?: number;
      phase?: string;
      metaPointsTotal?: number;
      userClubId?: string;
      savedAt?: number;
      clubs?: Array<{ id?: string; name?: string; nameEn?: string; squad?: unknown[] }>;
    };
    const uc = obj.clubs?.find(c => c.id === obj.userClubId);
    const phaseName = obj.phase ? tPhaseName(obj.phase) : t('phase.in_progress');
    const roundTxt =
      obj.phase === 'REGULAR_SEASON' && obj.currentRound
        ? t('save.round_suffix', { round: obj.currentRound })
        : '';
    return {
      slotId,
      label,
      isEmpty: false,
      clubName: uc?.name ? getClubDisplayName({ name: uc.name, nameEn: uc.nameEn }) : t('save.new_club_fallback'),
      seasonNumber: obj.seasonNumber ?? 1,
      phaseText: `${phaseName}${roundTxt}`,
      metaPoints: obj.metaPointsTotal ?? 0,
      squadCount: uc?.squad?.length ?? 0,
      savedAt: typeof obj.savedAt === 'number' && Number.isFinite(obj.savedAt) ? obj.savedAt : undefined,
    };
  } catch {
    return {
      slotId,
      label,
      isEmpty: true,
      clubName: t('save.corrupted_name'),
      seasonNumber: 0,
      phaseText: t('save.corrupted_hint'),
      metaPoints: 0,
      squadCount: 0,
    };
  }
}

export class SaveSlotModal {
  private visible = false;

  public isOpen(): boolean {
    return this.visible;
  }

  public open(): void {
    this.visible = true;
  }

  public close(): void {
    this.visible = false;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    opts: {
      platform: PlatformAdapter;
      onSelectSlot: (slotId: string) => void;
      onDeleteSlot: (slotId: string, label: string) => void;
      cloudCode?: string | null;
      cloudState?: CloudSyncState;
      onCopyCloudCode?: () => void;
      onSyncCloudNow?: () => void;
      onEnterCloudCode?: () => void;
    }
  ): void {
    if (!this.visible) return;

    ctx.fillStyle = 'rgba(7, 16, 12, 0.84)';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    hits.clear();

    const mw = 660;
    const mh = 548;
    const mx = (THEME.W - mw) / 2;
    const my = (THEME.H - mh) / 2;

    drawPrintCard(ctx, mx, my, mw, mh, {
      paper: false,
      radius: 12,
      shadowOffset: 6,
      strokeColor: THEME.BORDER_GOLD,
      lineWidth: 2,
    });
    drawText(ctx, t('save.title'), mx + 28, my + 34, { size: 20, bold: true, color: THEME.GOLD_LIGHT });
    drawText(ctx, fitText(ctx, t('save.subtitle'), 380, 12.5), mx + 168, my + 34, { size: 12.5, color: THEME.TX2 });
    drawButton(ctx, hits, mx + mw - 102, my + 16, 78, 36, t('common.close'), () => {
      this.close();
    }, { variant: 'ghost', fontSize: 12.5, icon: 'close' });

    const activeSlot = opts.platform.getActiveSlotId?.() ?? 'slot_1';
    const rawSlots = opts.platform.listSaveSlots?.() ?? [
      { slotId: 'slot_1', raw: opts.platform.loadSave('fm_league_save_v1') },
    ];

    rawSlots.slice(0, 3).forEach((entry, i) => {
      const info = parseSlotSummary(entry.slotId, i, entry.raw);
      const isActive = info.slotId === activeSlot;
      const cy = my + 72 + i * 110;
      const cx = mx + 24;
      const cw = mw - 48;
      const ch = 96;

      drawPrintCard(ctx, cx, cy, cw, ch, {
        paper: true,
        radius: 8,
        shadowOffset: isActive ? 5 : 3,
        strokeColor: isActive ? THEME.LIME : THEME.INK_LINE,
        lineWidth: isActive ? 2.2 : 1.5,
      });

      drawBadge(
        ctx,
        cx + 16,
        cy + 14,
        78,
        24,
        info.label,
        isActive ? THEME.BG_PANEL : '#E7DEC9',
        isActive ? THEME.GOLD_LIGHT : THEME.PAPER_INK
      );
      if (isActive) {
        drawBadge(ctx, cx + 102, cy + 14, 78, 24, t('save.active_badge'), '#166534', THEME.LIME);
      }
      if (!info.isEmpty) {
        drawText(ctx, t('save.saved_at', { time: formatSaveTimestamp(info.savedAt) }), cx + (isActive ? 190 : 104), cy + 26, {
          size: 12,
          color: THEME.PAPER_MUTED,
          mono: true,
        });
      }

      if (info.isEmpty) {
        drawText(ctx, info.clubName, cx + 16, cy + 62, { size: 16, bold: true, color: THEME.PAPER_INK });
        drawText(ctx, info.phaseText, cx + 140, cy + 62, { size: 13, color: THEME.PAPER_MUTED });
      } else {
        drawText(ctx, fitText(ctx, `S${info.seasonNumber} · ${info.clubName}`, 360, 16, true), cx + 16, cy + 54, {
          size: 16,
          bold: true,
          color: THEME.PAPER_INK,
        });
        drawText(
          ctx,
          fitText(ctx, t('save.summary_line', { phase: info.phaseText, count: info.squadCount, pts: info.metaPoints }), 360, 12.5),
          cx + 16,
          cy + 78,
          {
            size: 12.5,
            color: THEME.PAPER_MUTED,
          }
        );
      }

      if (!isActive) {
        drawButton(ctx, hits, cx + cw - 204, cy + 27, 108, 44, info.isEmpty ? t('save.new_here') : t('save.load_slot'), () => {
          SoundEngine.playClick();
          this.close();
          opts.onSelectSlot(info.slotId);
        }, { variant: info.isEmpty ? 'primary' : 'gold', fontSize: 12.5 });
      }
      if (!info.isEmpty) {
        drawButton(ctx, hits, cx + cw - 86, cy + 27, 72, 44, t('save.delete'), () => {
          opts.onDeleteSlot(info.slotId, info.label);
        }, { variant: 'danger', fontSize: 12.5 });
      }
    });

    // 云存档唯一码面板
    const cloudY = my + 412;
    const cloudX = mx + 24;
    const cloudW = mw - 48;
    const cloudH = 112;
    drawRoundRect(ctx, cloudX, cloudY, cloudW, cloudH, 10, 'rgba(11, 24, 19, 0.94)', THEME.BORDER_GOLD, 1.5);

    drawText(ctx, t('save.cloud_title'), cloudX + 16, cloudY + 24, {
      size: 13.5,
      bold: true,
      color: THEME.GOLD_LIGHT,
    });

    const st = opts.cloudState ?? 'idle';
    const stText =
      st === 'synced'
        ? t('save.cloud_synced')
        : st === 'syncing'
          ? t('save.cloud_syncing')
          : st === 'offline'
            ? t('save.cloud_offline')
            : st === 'error'
              ? t('save.cloud_error')
              : t('save.cloud_idle');
    const stCol = st === 'synced' ? THEME.LIME : st === 'syncing' ? '#38BDF8' : st === 'offline' ? THEME.TX3 : '#FBBF24';
    drawBadge(ctx, cloudX + cloudW - 96, cloudY + 11, 80, 24, stText, THEME.BG_DEEP, stCol);

    const codeLabel = opts.cloudCode || t('save.cloud_unassigned');
    drawRoundRect(ctx, cloudX + 16, cloudY + 46, 250, 44, 6, THEME.BG_DEEP, THEME.BORDER);
    drawText(ctx, fitText(ctx, codeLabel, 226, opts.cloudCode ? 16 : 12.5, true, true), cloudX + 28, cloudY + 68, {
      size: opts.cloudCode ? 16 : 12.5,
      bold: true,
      color: opts.cloudCode ? THEME.PAPER_CREAM : THEME.TX3,
      mono: Boolean(opts.cloudCode),
      rawSize: true,
    });

    drawButton(ctx, hits, cloudX + 276, cloudY + 46, 102, 44, t('save.cloud_copy'), () => {
      SoundEngine.playClick();
      opts.onCopyCloudCode?.();
    }, { variant: 'ghost', fontSize: 12.5, disabled: !opts.cloudCode });

    drawButton(ctx, hits, cloudX + 386, cloudY + 46, 102, 44, t('save.cloud_sync_now'), () => {
      SoundEngine.playClick();
      opts.onSyncCloudNow?.();
    }, { variant: 'primary', fontSize: 12.5 });

    drawButton(ctx, hits, cloudX + 496, cloudY + 46, 102, 44, t('save.cloud_enter_code'), () => {
      SoundEngine.playClick();
      opts.onEnterCloudCode?.();
    }, { variant: 'gold', fontSize: 12.5 });
  }
}
