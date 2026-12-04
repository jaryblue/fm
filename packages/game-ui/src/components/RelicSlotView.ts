/**
 * 共享圣物槽渲染组件（收敛 TacticsScreen / PortalScreen / MatchDayScreen 的圣物槽与贴纸角标）
 * 通过 variant ('tactics_strip' | 'portal_clip' | 'match_hud') 与 scale 参数适配不同界面的尺寸与排版。
 */

import { t } from '../../../core/src/i18n';
import { V6_RELICS, type V6RelicId } from '../../../core/src/v6';
import { AssetLoader, getRelicAssetId } from '../AssetLoader';
import { drawRoundRect, drawText, fitText, HitRegistry } from '../CanvasKit';
import { THEME } from '../Theme';
import { drawIcon } from '../VectorIcons';

export type RelicSlotVariant = 'tactics_strip' | 'portal_clip' | 'match_hud';

export interface RelicSlotRenderParams {
  x: number;
  y: number;
  w: number;
  h: number;
  slotIndex: number;
  variant: RelicSlotVariant;
  scale?: number;
  relicId?: V6RelicId;
  level?: number;
  isLocked?: boolean;
  onClick?: () => void;
}

export function renderRelicSlot(
  ctx: CanvasRenderingContext2D,
  hits: HitRegistry,
  params: RelicSlotRenderParams
): void {
  const {
    x,
    y,
    w,
    h,
    slotIndex,
    variant,
    scale = 1,
    relicId,
    level = 1,
    isLocked = false,
    onClick,
  } = params;

  const rDef = relicId ? V6_RELICS[relicId] : null;
  const rArtId = relicId ? getRelicAssetId(relicId) : null;
  const rImg = rArtId ? AssetLoader.get(rArtId) : null;
  const tiltRad = ((slotIndex % 2 === 0 ? -2 : 2) * Math.PI) / 180;

  if (variant === 'match_hud') {
    if (!rImg || typeof ctx.drawImage !== 'function') return;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const sz = Math.round(28 * scale);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tiltRad);
    ctx.drawImage(rImg, -sz / 2, -sz / 2, sz, sz);
    ctx.restore();
    if (level >= 2) {
      drawRoundRect(ctx, cx + 2, cy + 4, 14, 12, 3, THEME.BRASS, THEME.INK_LINE, 1);
      drawText(ctx, `${level}`, cx + 9, cy + 10, {
        size: 10,
        rawSize: true,
        bold: true,
        color: THEME.PAPER_INK,
        align: 'center',
      });
    }
    return;
  }

  if (variant === 'tactics_strip') {
    if (rDef && relicId) {
      const rarCol = rDef.rarity === 'mythic' ? THEME.VERMILION : rDef.rarity === 'gold' ? THEME.BRASS : THEME.VIOLET;
      drawRoundRect(ctx, x + 2, y + 2, w, h, 4, THEME.HARD_SHADOW);
      drawRoundRect(ctx, x, y, w, h, 4, THEME.PAPER_CREAM, rarCol, 2);
      if (rImg && typeof ctx.drawImage === 'function') {
        const sz = Math.round(28 * scale);
        ctx.save();
        ctx.translate(x + 16, y + h / 2);
        ctx.rotate(tiltRad);
        ctx.drawImage(rImg, -sz / 2, -sz / 2, sz, sz);
        ctx.restore();
        drawText(ctx, fitText(ctx, rDef.name, w - 34, 12, true, true), x + 32, y + h / 2, {
          size: 12,
          rawSize: true,
          bold: true,
          color: THEME.PAPER_INK,
        });
      } else {
        drawText(ctx, fitText(ctx, rDef.name, w - 8, 12, true, true), x + w / 2, y + h / 2, {
          size: 12,
          bold: true,
          color: THEME.PAPER_INK,
          align: 'center',
        });
      }
      if (onClick) {
        hits.addTouchTarget(x, y, w, h, onClick);
      }
    } else {
      ctx.save();
      drawRoundRect(ctx, x, y, w, h, 4, '#15100C');
      ctx.strokeStyle = 'rgba(216, 168, 66, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      ctx.restore();
      drawText(ctx, t('tactics.relic_slot', { n: slotIndex + 1 }), x + w / 2, y + h / 2, {
        size: 12,
        color: THEME.TX3,
        align: 'center',
      });
    }
    return;
  }

  // variant === 'portal_clip'
  if (rDef && relicId) {
    const rarCol = rDef.rarity === 'mythic' ? THEME.VERMILION : rDef.rarity === 'gold' ? THEME.BRASS : THEME.VIOLET;
    const rarLabel =
      rDef.rarity === 'mythic'
        ? t('portal.clip.rar_mythic')
        : rDef.rarity === 'gold'
          ? t('portal.clip.rar_gold')
          : t('portal.clip.rar_epic');
    drawRoundRect(ctx, x + 2, y + 2, w, h, 5, THEME.HARD_SHADOW);
    drawRoundRect(ctx, x, y, w, h, 5, THEME.PAPER_CREAM, rarCol, 2.2);
    ctx.fillStyle = rarCol;
    ctx.fillRect(x + 2, y + 2, w - 4, 4);
    if (rImg && typeof ctx.drawImage === 'function') {
      const sz = Math.round(34 * scale);
      ctx.save();
      ctx.translate(x + 20, y + 27);
      ctx.rotate(tiltRad);
      ctx.drawImage(rImg, -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
      drawText(ctx, fitText(ctx, rDef.name, w - 42, 12, true, true), x + 38, y + 21, {
        size: 12,
        bold: true,
        color: THEME.PAPER_INK,
      });
      drawText(ctx, `${rarLabel} · Lv.${level}`, x + 38, y + 38, {
        size: 11.5,
        rawSize: true,
        bold: true,
        color: rarCol,
      });
    } else {
      drawIcon(
        ctx,
        rDef.rarity === 'mythic' ? 'star' : rDef.rarity === 'gold' ? 'trophy' : 'sparkle',
        x + 16,
        y + 20,
        13,
        rarCol
      );
      drawText(ctx, fitText(ctx, rDef.name, w - 28, 12, true, true), x + 26, y + 20, {
        size: 12,
        bold: true,
        color: THEME.PAPER_INK,
      });
      drawText(ctx, `${rarLabel} · Lv.${level}`, x + w / 2, y + 38, {
        size: 12,
        color: rarCol,
        align: 'center',
      });
    }
    if (onClick) {
      hits.addTouchTarget(x, y, w, h, onClick);
    }
  } else {
    ctx.save();
    drawRoundRect(ctx, x, y, w, h, 5, THEME.BG_PANEL);
    ctx.strokeStyle = isLocked ? 'rgba(154, 176, 163, 0.16)' : 'rgba(154, 176, 163, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.restore();
    drawText(
      ctx,
      isLocked ? t('portal.clip.slot_locked') : t('portal.clip.slot_vacant', { n: slotIndex + 1 }),
      x + w / 2,
      y + h / 2,
      {
        size: 12,
        color: THEME.TX3,
        align: 'center',
      }
    );
  }
}
