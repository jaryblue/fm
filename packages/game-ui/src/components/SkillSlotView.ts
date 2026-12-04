/**
 * 共享主动技槽位渲染组件（收敛 TacticsScreen / MetaScreen / PortalScreen 的 F1~F4 绝技槽位）
 * 通过 variant 与 scale/compact 参数适配不同界面的尺寸、配色与交互密度。
 */

import { isCJKLocale, t } from '../../../core/src/i18n';
import { V6_ACTIVE_SKILL_MAP } from '../../../core/src/v6';
import type { EquippedActiveSkill, SkillBranchChoice, TacticalStyle } from '../../../engine/src/types';
import { AssetLoader, getSkillAssetId } from '../AssetLoader';
import { drawBadge, drawButton, drawPrintCard, drawRoundRect, drawText, fitText, fitTextWithShrink, HitRegistry, wrapTextLines } from '../CanvasKit';
import { THEME } from '../Theme';

export type SkillSlotVariant = 'tactics_slot' | 'meta_strip' | 'portal_clip';

export interface SkillSlotRenderParams {
  x: number;
  y: number;
  w: number;
  h: number;
  slotIndex: number; // 0..3
  variant: SkillSlotVariant;
  scale?: number;
  compact?: boolean;
  skillId?: string;
  equippedSkill?: EquippedActiveSkill;
  branchChoice?: SkillBranchChoice;
  isWildcardSlot?: boolean;
  isCrossStyle?: boolean;
  isUniversalAllowed?: boolean;
  isOverloaded?: boolean;
  isSelected?: boolean;
  isHovered?: boolean;
  emptyLabel: string;
  onClick?: () => void;
  onToggleBranch?: () => void;
  onUnequip?: () => void;
}

export function renderSkillSlot(
  ctx: CanvasRenderingContext2D,
  hits: HitRegistry,
  params: SkillSlotRenderParams
): void {
  const {
    x,
    y,
    w,
    h,
    slotIndex,
    variant,
    scale = 1,
    skillId,
    equippedSkill,
    branchChoice = 'A',
    isWildcardSlot = false,
    isCrossStyle = false,
    isUniversalAllowed = false,
    isOverloaded = false,
    isSelected = false,
    isHovered = false,
    emptyLabel,
    onClick,
    onToggleBranch,
    onUnequip,
  } = params;

  const def = skillId ? V6_ACTIVE_SKILL_MAP[skillId] : undefined;
  const name = def?.name ?? equippedSkill?.name;
  const cdMin = def?.cooldownMinutes ?? equippedSkill?.cooldownMinutes ?? 0;
  const styleTag = def?.style ?? equippedSkill?.styleTag;
  const tendency = def?.tendency;
  const resolvedId = def?.id ?? equippedSkill?.id;

  if (variant === 'tactics_slot') {
    if (def && skillId && name) {
      drawPrintCard(ctx, x, y, w, h, {
        paper: true,
        radius: 5,
        shadowOffset: 2,
        strokeColor: isSelected ? THEME.VERMILION : isCrossStyle ? '#9333EA' : THEME.INK_LINE,
        lineWidth: isSelected ? 2.2 : 1.8,
      });
      const skImg = resolvedId ? AssetLoader.get(getSkillAssetId(resolvedId, styleTag, tendency)) : null;
      if (skImg && typeof ctx.drawImage === 'function') {
        const iconSize = Math.round(32 * scale);
        ctx.save();
        ctx.translate(x + 20, y + h / 2);
        ctx.rotate(((slotIndex % 2 === 0 ? -2 : 2) * Math.PI) / 180);
        ctx.drawImage(skImg, -iconSize / 2, -iconSize / 2, iconSize, iconSize);
        ctx.restore();
      } else {
        drawBadge(ctx, x + 5, y + 5, 28, 17, `F${slotIndex + 1}`, THEME.BG_PANEL, isCrossStyle ? '#E9D5FF' : THEME.LIME);
      }
      const textX = skImg ? x + 38 : x + 37;
      const titleText = `F${slotIndex + 1}${isCrossStyle ? t('tactics.skill_wild_tag') : ''} ${name}`;
      drawText(ctx, fitText(ctx, titleText, Math.max(60, w - 100), 12, true, true), textX, y + 14, {
        size: 12,
        bold: true,
        color: isCrossStyle ? '#581C87' : THEME.PAPER_INK,
      });
      const subText = isOverloaded
        ? t('tactics.skill_dual')
        : `${branchChoice === 'B' ? def.branchB.label : def.branchA.label}`;
      drawText(ctx, fitText(ctx, subText, Math.max(60, w - 100), 12, false, true), textX, y + 32, {
        size: 12,
        color: isOverloaded ? THEME.VERMILION : THEME.COBALT,
      });
      if (onToggleBranch) {
        drawButton(ctx, hits, x + w - 58, y + 7, 32, 28, isOverloaded ? 'AB' : t('tactics.skill_branch', { br: branchChoice }), onToggleBranch, {
          variant: 'primary',
          fontSize: 12,
        });
      }
      if (onUnequip) {
        drawButton(ctx, hits, x + w - 23, y + 7, 18, 28, '×', onUnequip, {
          variant: 'ghost',
          fontSize: 12,
        });
      }
      if (onClick) {
        hits.addTouchTarget(x, y, w - 60, h, onClick);
      }
    } else {
      drawPrintCard(ctx, x, y, w, h, {
        paper: false,
        radius: 5,
        shadowOffset: 2,
        strokeColor: isWildcardSlot ? '#A855F7' : THEME.INK_LINE,
        lineWidth: 1.5,
      });
      drawText(ctx, fitText(ctx, emptyLabel, w - 12, 12), x + w / 2, y + h / 2, {
        size: 12,
        color: isWildcardSlot ? '#E9D5FF' : THEME.TX3,
        align: 'center',
      });
      if (onClick) {
        hits.addTouchTarget(x, y, w, h, onClick);
      }
    }
    return;
  }

  if (variant === 'meta_strip') {
    const activeBorder = isSelected || isHovered;
    if (def && name) {
      ctx.save();
      ctx.fillStyle = 'rgba(4, 10, 8, 0.48)';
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
        '#182D24',
        activeBorder ? '#E8F78A' : isWildcardSlot ? THEME.BRASS : 'rgba(216, 168, 66, 0.50)',
        activeBorder ? 2.0 : 1.3
      );
      ctx.fillStyle = isWildcardSlot ? THEME.BRASS : '#C59A45';
      ctx.fillRect(x + 1, y + 1, 3.5, h - 2);

      const imgSz = Math.round(38 * scale);
      const skImg = resolvedId ? AssetLoader.get(getSkillAssetId(resolvedId, styleTag, tendency)) : null;
      if (skImg && typeof ctx.drawImage === 'function') {
        ctx.drawImage(skImg, x + 7, y + Math.round((h - imgSz) / 2), imgSz, imgSz);
      } else {
        drawBadge(ctx, x + 7, y + 11, 28, 22, `F${slotIndex + 1}`, THEME.BG_PANEL, THEME.GOLD_LIGHT);
      }

      const tx = x + 50;
      const maxTextW = Math.max(40, w - 54);
      const sub = `F${slotIndex + 1} · ${cdMin}' · ${
        (isWildcardSlot || isUniversalAllowed) && isCrossStyle
          ? t('meta.tag_cross')
          : t('tactics.skill_branch', { br: branchChoice })
      }`;
      if (isCJKLocale()) {
        drawText(ctx, fitText(ctx, name, w - 56, 12, true), tx, y + 16, {
          size: 12,
          bold: true,
          color: THEME.PAPER_CREAM,
          rawSize: true,
        });
        drawText(ctx, sub, tx, y + 34, {
          size: 10.5,
          color: isWildcardSlot ? THEME.GOLD_LIGHT : '#E8F78A',
          rawSize: true,
        });
      } else {
        const fName = fitTextWithShrink(ctx, name, maxTextW, 11.5, { minSize: 9.5, bold: true });
        if (!fName.truncated) {
          drawText(ctx, fName.text, tx, y + 15, { size: fName.size, bold: true, color: THEME.PAPER_CREAM, rawSize: true });
          const fSub = fitTextWithShrink(ctx, sub, maxTextW, 10, { minSize: 8.5 });
          drawText(ctx, fSub.text, tx, y + 34, { size: fSub.size, color: isWildcardSlot ? THEME.GOLD_LIGHT : '#E8F78A', rawSize: true });
        } else {
          const lines = wrapTextLines(ctx, name, maxTextW, 10, true, 2, true);
          lines.forEach((ln, li) => {
            drawText(ctx, ln, tx, y + 10 + li * 11, { size: 10, bold: true, color: THEME.PAPER_CREAM, rawSize: true });
          });
          const fSub = fitTextWithShrink(ctx, sub, maxTextW, 9.5, { minSize: 8.5 });
          drawText(ctx, fSub.text, tx, y + 37, { size: fSub.size, color: isWildcardSlot ? THEME.GOLD_LIGHT : '#E8F78A', rawSize: true });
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
      const fEmpty = fitTextWithShrink(ctx, emptyLabel, w - 10, 12, { minSize: isCJKLocale() ? 11 : 9 });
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

  // variant === 'portal_clip'
  const hasSkill = !!(equippedSkill || def);
  drawRoundRect(ctx, x, y, w, h, 6, hasSkill ? THEME.BG_PITCH_ALT : THEME.BG_PANEL, THEME.INK_LINE, 1.8);
  if (hasSkill && name) {
    const skImg = resolvedId ? AssetLoader.get(getSkillAssetId(resolvedId, styleTag, tendency)) : null;
    if (skImg && typeof ctx.drawImage === 'function') {
      const imgSz = Math.round(38 * scale);
      ctx.save();
      ctx.translate(x + 22, y + h / 2);
      ctx.rotate(((slotIndex % 2 === 0 ? -2 : 2) * Math.PI) / 180);
      ctx.drawImage(skImg, -imgSz / 2, -imgSz / 2, imgSz, imgSz);
      ctx.restore();
    }
    const textOff = skImg ? 44 : 8;
    const rank = equippedSkill?.effectiveRank ?? equippedSkill?.rank ?? 1;
    drawText(ctx, `F${slotIndex + 1} ${fitText(ctx, name, w - textOff - 6, 12, true)}`, x + textOff, y + 15, {
      size: 12,
      bold: true,
      color: THEME.LIME,
    });
    drawText(ctx, `R${rank} · ${cdMin}m`, x + textOff, y + 33, {
      size: 12,
      color: THEME.TX2,
      mono: true,
    });
  } else {
    drawText(ctx, emptyLabel, x + w / 2, y + h / 2, {
      size: 12,
      color: THEME.TX3,
      align: 'center',
    });
  }
  if (onClick) {
    hits.addTouchTarget(x, y, w, h, onClick);
  }
}

export function getSkillSlotCrossStyleFlags(
  skillId: string | undefined,
  alignedStyle: TacticalStyle,
  isAllowedFn: (sk: NonNullable<(typeof V6_ACTIVE_SKILL_MAP)[string]>, style: TacticalStyle) => boolean
): boolean {
  if (!skillId) return false;
  const sk = V6_ACTIVE_SKILL_MAP[skillId];
  return !!(sk && !isAllowedFn(sk, alignedStyle));
}
