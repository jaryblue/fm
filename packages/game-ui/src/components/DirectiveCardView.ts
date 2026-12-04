/**
 * 共享指令卡渲染组件（收敛 TacticsScreen / MetaScreen / PortalScreen 的手牌槽位）
 * 通过 variant 与 scale 参数适配不同界面的尺寸、排版与交互密度。
 */

import { isCJKLocale, t } from '../../../core/src/i18n';
import {
  getDirectiveRiskDisplaySegments,
  V6_DIRECTIVE_ENCHANTS,
  type V6AstrolabeState,
  type V6CompiledDirectiveEntry,
  type V6DirectiveDef,
  type V6SatelliteKey,
} from '../../../core/src/v6';
import type { TacticalStyle } from '../../../engine/src/types';
import { AssetLoader, getDirectiveAssetId } from '../AssetLoader';
import {
  drawBadge,
  drawButton,
  drawPrintCard,
  drawRoundRect,
  drawStamp,
  drawStrikeTextSegments,
  drawText,
  drawWrappedText,
  fitText,
  fitTextWithShrink,
  HitRegistry,
  wrapTextLines,
} from '../CanvasKit';
import { THEME } from '../Theme';
import { drawIcon } from '../VectorIcons';

export type DirectiveCardVariant = 'tactics_slot' | 'meta_strip' | 'portal_clip' | 'match_fan';

const ZONE_COLOR: Record<'ATT' | 'MID' | 'DEF', string> = {
  ATT: THEME.RED,
  MID: '#2B6BE6',
  DEF: '#16A34A',
};

export interface DirectiveCardRenderParams {
  x: number;
  y: number;
  w: number;
  h: number;
  slotIndex: number;
  variant: DirectiveCardVariant;
  scale?: number;
  def?: V6DirectiveDef;
  compiled?: V6CompiledDirectiveEntry;
  satellites?: V6SatelliteKey[];
  enchantId?: string;
  isOverclocked?: boolean;
  isGreenSynergy?: boolean;
  isCrossStyle?: boolean;
  isWildcardSlot?: boolean;
  isUniversalAllowed?: boolean;
  isSelected?: boolean;
  isHovered?: boolean;
  ast?: V6AstrolabeState;
  clubStyle?: TacticalStyle;
  emptyTitle?: string;
  emptySub?: string;
  onClick?: () => void;
  onUnequip?: () => void;
  tiltDeg?: number;
  liftY?: number;
  isUsed?: boolean;
  isPlayCapFull?: boolean;
  canPlay?: boolean;
  isScoutDiscount?: boolean;
  effectiveCost?: number;
  stampTransform?: { scale: number; alpha: number };
}

function getZoneLabel(zone: 'ATT' | 'MID' | 'DEF'): string {
  return zone === 'ATT' ? t('tactics.zone_att') : zone === 'MID' ? t('tactics.zone_mid') : t('tactics.zone_def');
}

function getZoneShort(zone: 'ATT' | 'MID' | 'DEF'): string {
  return zone === 'ATT'
    ? t('tactics.zone_att_short')
    : zone === 'MID'
      ? t('tactics.zone_mid_short')
      : t('tactics.zone_def_short');
}

export function renderDirectiveCardSlot(
  ctx: CanvasRenderingContext2D,
  hits: HitRegistry,
  params: DirectiveCardRenderParams
): void {
  const {
    x,
    y,
    w,
    h,
    slotIndex,
    variant,
    scale = 1,
    compiled,
    def = compiled?.def,
    satellites = compiled?.satellites ?? [],
    enchantId = compiled?.enchant,
    isOverclocked = compiled?.isOverclocked ?? false,
    isGreenSynergy = compiled?.isGreenSynergy ?? false,
    isCrossStyle = false,
    isWildcardSlot = false,
    isUniversalAllowed = false,
    isSelected = false,
    isHovered = false,
    ast,
    clubStyle,
    emptyTitle = '',
    emptySub = '',
    onClick,
    onUnequip,
    tiltDeg = 0,
    liftY = 0,
    isUsed = false,
    isPlayCapFull = false,
    canPlay = false,
    isScoutDiscount = false,
    effectiveCost,
    stampTransform,
  } = params;

  const effectiveTpCost = effectiveCost ?? compiled?.effectiveTpCost ?? def?.tpCost ?? 1;

  if (variant === 'tactics_slot') {
    if (def) {
      const zc = ZONE_COLOR[def.zone];
      drawPrintCard(ctx, x, y, w, h, {
        paper: true,
        radius: 8,
        shadowOffset: isSelected ? 5 : 3,
        strokeColor: isSelected ? THEME.GOLD_LIGHT : isCrossStyle ? '#9333EA' : zc,
        lineWidth: isSelected ? 2.2 : 1.6,
      });
      drawBadge(
        ctx,
        x + 8,
        y + 8,
        52,
        20,
        `${getZoneLabel(def.zone)}·${def.tendency === 'ATK' ? t('tactics.tend_atk') : t('tactics.tend_def')}`,
        zc,
        '#FFFFFF'
      );
      drawBadge(
        ctx,
        x + 64,
        y + 8,
        42,
        20,
        t('tactics.tp_cost', { cost: effectiveTpCost }),
        effectiveTpCost < def.tpCost ? '#166534' : THEME.PAPER_INK,
        THEME.GOLD_LIGHT
      );
      if (isCrossStyle) {
        drawBadge(ctx, x + 109, y + 8, 32, 20, t('tactics.badge_wild'), '#581C87', '#E9D5FF');
      } else if (isGreenSynergy) {
        drawBadge(ctx, x + 109, y + 8, 32, 20, t('tactics.badge_syn'), '#166534', THEME.LIME);
      }
      if (onUnequip) {
        drawButton(ctx, hits, x + w - 26, y + 6, 22, 22, '×', onUnequip, { variant: 'ghost', fontSize: 12 });
      }

      const dirImg = AssetLoader.get(
        getDirectiveAssetId({
          id: def.id,
          source: def.source,
          style: def.style,
          system: def.defenseSystem,
          tendency: def.tendency,
          zone: def.zone,
        })
      );
      const artSz = Math.round(46 * scale);
      if (dirImg && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x + 8, y + 34, artSz, artSz, 4);
        ctx.clip();
        ctx.drawImage(dirImg, x + 8, y + 34, artSz, artSz);
        ctx.restore();
        drawRoundRect(ctx, x + 8, y + 34, artSz, artSz, 4, undefined, THEME.INK_LINE, 1.5);
      }
      const titleX = dirImg ? x + 14 + artSz : x + 10;
      const titleMaxW = dirImg ? w - artSz - 22 : w - 16;
      drawText(ctx, fitText(ctx, def.name, titleMaxW, 13.5, true, true), titleX, y + 46, {
        size: 13.5,
        bold: true,
        color: THEME.PAPER_INK,
      });
      drawText(ctx, fitText(ctx, `+ ${def.benefitSummary}`, titleMaxW, 12, false, true), titleX, y + 68, {
        size: 12,
        color: '#166534',
      });
      const enchInfo = enchantId ? V6_DIRECTIVE_ENCHANTS[enchantId as keyof typeof V6_DIRECTIVE_ENCHANTS] : undefined;
      if (enchInfo || satellites.length > 0) {
        const enchOrSat = enchInfo
          ? t('tactics.enchant_prefix', { name: enchInfo.name })
          : t('tactics.sat_prefix', { sats: satellites.join('+'), oc: isOverclocked ? t('tactics.oc_tag') : '' });
        drawText(ctx, fitText(ctx, enchOrSat, w - 18, 12, false, true), x + 10, y + 108, {
          size: 12,
          color: enchInfo ? '#6D28D9' : '#9A6B12',
        });
      } else if (ast && clubStyle) {
        const riskSegs = getDirectiveRiskDisplaySegments(def.id, ast, clubStyle);
        drawStrikeTextSegments(ctx, [{ text: '- ' }, ...riskSegs], x + 10, y + 101, w - 18, 14, {
          size: 12,
          color: '#B91C1C',
          highlightColor: '#15803D',
          maxLines: 1,
          rawSize: true,
        });
      }

      if (onClick) {
        hits.addTouchTarget(x, y + 30, w, h - 30, onClick);
      }
    } else {
      drawPrintCard(ctx, x, y, w, h, {
        paper: false,
        radius: 8,
        shadowOffset: 2,
        strokeColor: isWildcardSlot ? '#A855F7' : THEME.BORDER,
        lineWidth: 1.2,
      });
      drawText(ctx, emptyTitle, x + w / 2, y + 58, {
        size: 14,
        bold: true,
        color: isWildcardSlot ? '#E9D5FF' : THEME.TX3,
        align: 'center',
      });
      if (emptySub) {
        drawText(ctx, fitText(ctx, emptySub, w - 14, 12), x + w / 2, y + 84, {
          size: 12,
          color: THEME.TX3,
          align: 'center',
        });
      }
      if (onClick) {
        hits.addTouchTarget(x, y, w, h, onClick);
      }
    }
    return;
  }

  if (variant === 'meta_strip') {
    const activeBorder = isSelected || isHovered;
    if (def) {
      const zCol = ZONE_COLOR[def.zone];
      ctx.save();
      ctx.fillStyle = 'rgba(4, 10, 8, 0.45)';
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2.5, w, h, 4);
      ctx.fill();
      drawRoundRect(
        ctx,
        x,
        y,
        w,
        h,
        4,
        '#F4ECD9',
        activeBorder ? '#E8F78A' : isWildcardSlot ? THEME.BRASS : '#4B3E2B',
        activeBorder ? 2.0 : 1.3
      );
      ctx.fillStyle = zCol;
      ctx.fillRect(x + 1, y + 1, 3.5, h - 2);

      const imgSz = Math.round(38 * scale);
      const imgX = x + 7;
      const imgY = y + Math.round((h - imgSz) / 2);
      const dirImg = AssetLoader.get(
        getDirectiveAssetId({
          id: def.id,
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
        ctx.roundRect(imgX, imgY, imgSz, imgSz, 3);
        ctx.clip();
        ctx.drawImage(dirImg, imgX, imgY, imgSz, imgSz);
        ctx.restore();
        ctx.strokeStyle = 'rgba(42, 34, 24, 0.5)';
        ctx.lineWidth = 1;
        ctx.strokeRect(imgX, imgY, imgSz, imgSz);
      } else {
        drawIcon(ctx, def.tendency === 'ATK' ? 'sword' : 'shield', imgX + imgSz / 2, imgY + imgSz / 2, 18, zCol);
      }

      const tx = x + 50;
      const maxTextW = Math.max(40, w - 54);
      const dirTag = isUniversalAllowed
        ? t('meta.tag_uni')
        : isWildcardSlot
          ? t('meta.tag_wild')
          : `${getZoneShort(def.zone)}·${def.tendency === 'ATK' ? t('tactics.tend_atk') : t('tactics.tend_def')}`;
      const sub = `${dirTag} ${t('tactics.tp_cost', { cost: effectiveTpCost })}${satellites.length > 0 ? ` ★${satellites.length}` : ''}`;
      if (isCJKLocale()) {
        drawText(ctx, fitText(ctx, def.name, w - 56, 12, true), tx, y + 16, {
          size: 12,
          bold: true,
          color: THEME.PAPER_INK,
          rawSize: true,
        });
        drawText(ctx, sub, tx, y + 34, {
          size: 10.5,
          bold: satellites.length > 0,
          color: satellites.length > 0 ? '#92400E' : THEME.PAPER_MUTED,
          rawSize: true,
        });
      } else {
        const fName = fitTextWithShrink(ctx, def.name, maxTextW, 11.5, { minSize: 9.5, bold: true });
        if (!fName.truncated) {
          drawText(ctx, fName.text, tx, y + 15, { size: fName.size, bold: true, color: THEME.PAPER_INK, rawSize: true });
          const fSub = fitTextWithShrink(ctx, sub, maxTextW, 10, { minSize: 8.5, bold: satellites.length > 0 });
          drawText(ctx, fSub.text, tx, y + 34, { size: fSub.size, bold: satellites.length > 0, color: satellites.length > 0 ? '#92400E' : THEME.PAPER_MUTED, rawSize: true });
        } else {
          const lines = wrapTextLines(ctx, def.name, maxTextW, 10, true, 2, true);
          lines.forEach((ln, li) => {
            drawText(ctx, ln, tx, y + 10 + li * 11, { size: 10, bold: true, color: THEME.PAPER_INK, rawSize: true });
          });
          const fSub = fitTextWithShrink(ctx, sub, maxTextW, 9.5, { minSize: 8.5, bold: satellites.length > 0 });
          drawText(ctx, fSub.text, tx, y + 37, { size: fSub.size, bold: satellites.length > 0, color: satellites.length > 0 ? '#92400E' : THEME.PAPER_MUTED, rawSize: true });
        }
      }
      ctx.restore();
    } else {
      ctx.save();
      ctx.fillStyle = 'rgba(12, 20, 16, 0.45)';
      ctx.strokeStyle = isHovered
        ? THEME.GOLD_LIGHT
        : isWildcardSlot
          ? 'rgba(216, 168, 66, 0.55)'
          : 'rgba(245, 239, 226, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 4);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      const fEmpty = fitTextWithShrink(ctx, emptyTitle, w - 10, 12, { minSize: isCJKLocale() ? 11 : 9 });
      drawText(ctx, fEmpty.text, x + w / 2, y + h / 2, {
        size: fEmpty.size,
        color: isHovered ? '#E8F78A' : isWildcardSlot ? THEME.GOLD_LIGHT : THEME.TX3,
        align: 'center',
        rawSize: true,
      });
      ctx.restore();
    }
    if (onClick) {
      hits.addTouchTarget(x, y, w, h, onClick);
    }
    return;
  }

  if (variant === 'match_fan' && def) {
    const cyL = y + liftY;
    const isSignature = def.source === 'fusion' || def.source === 'formation';
    const zCol = def.zone === 'ATT' ? THEME.VERMILION : def.zone === 'MID' ? THEME.COBALT : '#15803D';
    const isDisc = effectiveTpCost < def.tpCost;

    ctx.save();
    ctx.translate(x + w / 2, cyL + h / 2);
    ctx.rotate((tiltDeg * Math.PI) / 180);
    ctx.translate(-(x + w / 2), -(cyL + h / 2));

    if (isUsed) {
      drawPrintCard(ctx, x, cyL, w, h, {
        paper: false,
        glass: true,
        radius: 7,
        shadowOffset: 2,
        strokeColor: THEME.HUD_BORDER,
        lineWidth: 1.5,
      });
    } else {
      drawPrintCard(ctx, x, cyL, w, h, {
        paper: true,
        topBandColor: isSignature ? THEME.BRASS : zCol,
        radius: 7,
        shadowOffset: isSelected ? 6 : 4,
        strokeColor: isSelected ? THEME.LIME : THEME.INK_LINE,
        lineWidth: isSelected ? 3 : 2.5,
      });
      if (isSignature) {
        ctx.fillStyle = 'rgba(216, 168, 66, 0.22)';
        ctx.fillRect(x + 3, cyL + 7, w - 6, h - 10);
      }
    }

    ctx.save();
    if (isUsed) ctx.globalAlpha = 0.24;
    drawBadge(
      ctx,
      x + 6,
      cyL + 9,
      52,
      19,
      `${def.zone === 'ATT' ? t('md.zone_att_short') : def.zone === 'MID' ? t('md.zone_mid_short') : t('md.zone_def_short')}·${def.tendency === 'ATK' ? t('md.tend_atk') : t('md.tend_def')}`,
      isUsed ? THEME.BG_DEEP : THEME.BG_PANEL,
      isUsed ? THEME.TX3 : THEME.LIME
    );
    drawBadge(
      ctx,
      x + w - (isScoutDiscount ? 62 : 48),
      cyL + 9,
      isScoutDiscount ? 56 : 42,
      19,
      isScoutDiscount ? t('md.cost_scout_tp', { n: effectiveTpCost }) : t('md.cost_tp', { n: effectiveTpCost }),
      isUsed ? THEME.BG_DEEP : isDisc ? '#15803D' : canPlay ? THEME.VERMILION : THEME.PAPER_WARM,
      isUsed ? THEME.TX3 : isScoutDiscount ? THEME.LIME : canPlay ? THEME.PAPER_CREAM : THEME.PAPER_MUTED
    );

    const dirArtImg = AssetLoader.get(
      getDirectiveAssetId({
        id: def.id,
        source: def.source,
        style: def.style,
        system: def.defenseSystem,
        tendency: def.tendency,
        zone: def.zone,
      })
    );
    const artSz = Math.round(34 * scale);
    if (dirArtImg && typeof ctx.drawImage === 'function') {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x + 6, cyL + 32, artSz, artSz, 3);
      ctx.clip();
      ctx.drawImage(dirArtImg, x + 6, cyL + 32, artSz, artSz);
      ctx.restore();
      drawRoundRect(ctx, x + 6, cyL + 32, artSz, artSz, 3, undefined, THEME.INK_LINE, 1.5);
    }
    const dirTitleX = dirArtImg ? x + 10 + artSz : x + 8;
    const dirTitleW = dirArtImg ? w - artSz - 16 : w - 16;
    drawWrappedText(ctx, def.name, dirTitleX, cyL + (isCJKLocale() ? 32 : 30), dirTitleW, isCJKLocale() ? 16 : 12, {
      size: isCJKLocale() ? 12.5 : 10,
      rawSize: true,
      bold: true,
      color: isUsed ? THEME.TX3 : THEME.PAPER_INK,
      maxLines: isCJKLocale() ? 2 : 3,
    });

    const satCount = satellites.length;
    const enchInfo = enchantId ? V6_DIRECTIVE_ENCHANTS[enchantId as keyof typeof V6_DIRECTIVE_ENCHANTS] : null;
    if (enchInfo) {
      drawBadge(ctx, x + 8, cyL + 70, w - 16, 18, `✦${enchInfo.shortTag}`, THEME.VIOLET, THEME.PAPER_CREAM);
    } else if (satCount > 0) {
      drawBadge(
        ctx,
        x + 10,
        cyL + 70,
        w - 20,
        18,
        `${'★'.repeat(satCount)}${isOverclocked ? t('md.sat_overclock') : t('md.sat_mod')}`,
        THEME.BRASS,
        THEME.PAPER_INK
      );
    } else {
      const routeTag =
        def.source === 'fusion'
          ? t('md.route_fusion')
          : def.source === 'formation'
            ? t('md.route_form')
            : def.route === 'gamble'
              ? t('md.route_gamble')
              : t('md.route_safe');
      drawText(ctx, routeTag, x + w / 2, cyL + 79, {
        size: 12,
        rawSize: true,
        bold: true,
        color: isUsed ? THEME.TX3 : THEME.PAPER_MUTED,
        align: 'center',
      });
    }

    const statusTxt = isUsed
      ? t('md.card_used')
      : isSelected
        ? t('md.card_confirm_tap')
        : isPlayCapFull
          ? t('md.card_cap_full')
          : canPlay
            ? t('md.card_preview')
            : t('md.card_need_tp', { n: effectiveTpCost });
    drawText(ctx, statusTxt, x + w / 2, cyL + 94, {
      size: 12,
      rawSize: true,
      bold: true,
      color: isUsed ? THEME.TX3 : isSelected ? THEME.VERMILION : canPlay ? THEME.PAPER_INK : THEME.PAPER_MUTED,
      align: 'center',
    });
    ctx.restore();

    if (isUsed) {
      const stTf = stampTransform ?? { scale: 1, alpha: 0.96 };
      ctx.save();
      ctx.globalAlpha = Math.max(0.2, stTf.alpha);
      drawStamp(ctx, t('md.stamp_played'), x + w / 2, cyL + h / 2 + 4, THEME.VERMILION, -10, stTf.scale * 0.88);
      ctx.restore();
    }
    ctx.restore();

    if (canPlay && onClick) {
      hits.addTouchTarget(x, y - 24, w, h + 24, onClick);
    }
    return;
  }

  // variant === 'portal_clip'
  drawRoundRect(ctx, x, y, w, h, 6, def ? THEME.PAPER_CREAM : THEME.BG_PANEL, THEME.INK_LINE, 2);
  if (def) {
    const zoneName = def.zone === 'ATT' ? t('portal.zone.att') : def.zone === 'MID' ? t('portal.zone.mid') : t('portal.zone.def');
    const zoneCol = def.zone === 'ATT' ? THEME.VERMILION : def.zone === 'MID' ? THEME.COBALT : '#15803D';
    const tendLabel = def.tendency === 'ATK' ? t('portal.clip.tend_atk') : t('portal.clip.tend_def');
    const dirImg = AssetLoader.get(
      getDirectiveAssetId({
        id: def.id,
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
      ctx.roundRect(x + 2, y + 2, w - 4, 36, [4, 4, 0, 0]);
      ctx.clip();
      ctx.drawImage(dirImg, x + 2, y + 2, w - 4, 44);
      ctx.fillStyle = 'rgba(10, 20, 16, 0.56)';
      ctx.fillRect(x + 2, y + 2, w - 4, 20);
      ctx.restore();
      ctx.strokeStyle = THEME.INK_LINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + 2, y + 38);
      ctx.lineTo(x + w - 2, y + 38);
      ctx.stroke();
      drawText(ctx, `${zoneName}·${tendLabel}`, x + 7, y + 12, {
        size: 11,
        bold: true,
        color: '#F8FAFC',
        rawSize: true,
      });
      drawText(ctx, `${effectiveTpCost} TP`, x + w - 7, y + 12, {
        size: 11.5,
        bold: true,
        color: THEME.GOLD_LIGHT,
        align: 'right',
        mono: true,
        rawSize: true,
      });
      drawText(ctx, fitText(ctx, def.name, w - 14, 13, true), x + 7, y + 53, {
        size: 13,
        bold: true,
        color: THEME.PAPER_INK,
      });
      drawText(ctx, fitText(ctx, def.benefitSummary, w - 14, 11.5), x + 7, y + 75, {
        size: 11.5,
        color: THEME.PAPER_MUTED,
        rawSize: true,
      });
    } else {
      drawText(ctx, `${zoneName}·${tendLabel}`, x + 8, y + 16, {
        size: 11.5,
        bold: true,
        color: zoneCol,
        rawSize: true,
      });
      drawText(ctx, `${effectiveTpCost} TP`, x + w - 8, y + 16, {
        size: 12,
        bold: true,
        color: THEME.COBALT,
        align: 'right',
        mono: true,
      });
      drawText(ctx, fitText(ctx, def.name, w - 16, 13.5, true), x + 8, y + 38, {
        size: 13.5,
        bold: true,
        color: THEME.PAPER_INK,
      });
      drawText(ctx, fitText(ctx, def.benefitSummary, w - 16, 12), x + 8, y + 64, {
        size: 12,
        color: THEME.PAPER_MUTED,
      });
    }
  } else {
    drawText(ctx, emptyTitle || t('portal.clip.slot_empty', { n: slotIndex + 1 }), x + w / 2, y + h / 2, {
      size: 12.5,
      color: THEME.TX3,
      align: 'center',
    });
  }
  if (onClick) {
    hits.addTouchTarget(x, y, w, h, onClick);
  }
}
