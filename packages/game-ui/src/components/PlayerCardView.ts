/**
 * 共享球员卡渲染组件（收敛 TacticsScreen 球场磁贴与替补席大卡）
 * 通过 variant ('magnet' | 'bench') 与 scale / darkCard 参数适配不同尺寸与明暗底色。
 */

import { isCJKLocale, t, tAttrShort } from '../../../core/src/i18n';
import { computeStyleFitScore } from '../../../core/src/PlayerPool';
import { getPlayerDisplayName } from '../../../core/src/regions';
import type { DraftPlayer, LeagueClub } from '../../../core/src/types';
import { drawTraitBadge } from '../AssetLoader';
import { drawPlayerAvatar } from '../AvatarRenderer';
import { drawBadge, drawMiniBar, drawPrintCard, drawRoundRect, drawStatMicro, drawText, fitText, tierColor } from '../CanvasKit';
import { THEME } from '../Theme';

export type PlayerCardVariant = 'magnet' | 'bench' | 'picker';

export interface PlayerTraitStripOptions {
  size?: number;
  step?: number;
  align?: 'left' | 'center' | 'right';
  maxCount?: number;
  includeHidden?: boolean;
}

/**
 * 统一球员金/银/隐藏特质徽章条：所有球员卡与弹窗共用同一套排序、间距与图标渲染。
 * 返回实际绘制的徽章数量。
 */
export function drawPlayerTraitStrip(
  ctx: CanvasRenderingContext2D,
  player: Pick<DraftPlayer, 'goldTraits' | 'silverTraits' | 'hiddenTrait'>,
  x: number,
  y: number,
  opts: PlayerTraitStripOptions = {}
): number {
  const size = opts.size ?? 20;
  const step = opts.step ?? size + 2;
  const align = opts.align ?? 'left';
  const maxCount = opts.maxCount ?? 5;
  const includeHidden = opts.includeHidden ?? true;

  const badges: Array<{ id: string; tier: 'gold' | 'silver' | 'hidden' }> = [
    ...(player.goldTraits ?? []).map(id => ({ id, tier: 'gold' as const })),
    ...(player.silverTraits ?? []).map(id => ({ id, tier: 'silver' as const })),
  ];
  if (includeHidden && player.hiddenTrait) {
    badges.push({ id: player.hiddenTrait, tier: 'hidden' });
  }
  const list = badges.slice(0, maxCount);
  if (list.length === 0) return 0;

  const span = (list.length - 1) * step;
  const startCx =
    align === 'center'
      ? x - span * 0.5
      : align === 'right'
        ? x - size * 0.5 - span
        : x + size * 0.5;

  list.forEach((b, i) => {
    drawTraitBadge(ctx, b.id, b.tier, startCx + i * step, y, size);
  });
  return list.length;
}

export interface PlayerCardRenderParams {
  x: number;
  y: number;
  w: number;
  h: number;
  variant: PlayerCardVariant;
  scale?: number;
  club: LeagueClub;
  player: DraftPlayer;
  roleLabel: string;
  roleBg: string;
  roleFg: string;
  borderColor: string;
  bgColor: string;
  borderWidth?: number;
  fam?: number;
  isCaptain?: boolean;
  statusBadge?: { text: string; bg: string; fg: string };
  shadowOffset?: number;
  darkCard?: boolean;
  magnetPinColor?: string;
  // picker 变体专属参数
  isStarter?: boolean;
  isRecommended?: boolean;
  recommendedLabel?: string;
  isHovered?: boolean;
  pickerInfoLine?: { text: string; color: string; bold?: boolean; mono?: boolean };
}

export function renderPlayerCard(ctx: CanvasRenderingContext2D, params: PlayerCardRenderParams): void {
  const {
    x,
    y,
    w,
    h,
    variant,
    scale = 1,
    club,
    player,
    roleLabel,
    roleBg,
    roleFg,
    borderColor,
    bgColor,
    borderWidth = 1.5,
    fam = 100,
    isCaptain = false,
    statusBadge,
    shadowOffset,
    darkCard = false,
    magnetPinColor,
    isStarter = false,
    isRecommended = false,
    recommendedLabel,
    isHovered = false,
    pickerInfoLine,
  } = params;

  if (variant === 'picker') {
    drawPrintCard(ctx, x, y, w, h, {
      paper: isRecommended,
      radius: 8,
      shadowOffset: shadowOffset ?? (isRecommended || isHovered ? 4 : 2),
      topBandColor: isRecommended ? THEME.BRASS : undefined,
      strokeColor: borderColor,
      lineWidth: borderWidth,
    });

    drawBadge(ctx, x + 8, y + 9, 34, 17, player.role, tierColor(player.tier));
    drawBadge(
      ctx,
      x + 45,
      y + 9,
      34,
      17,
      isStarter ? t('pm.starter') : t('pm.sub'),
      isStarter ? THEME.BG_PITCH_ALT : THEME.BG_DEEP,
      isStarter ? THEME.LIME : THEME.TX3
    );
    if (isRecommended && recommendedLabel) {
      drawBadge(ctx, x + 82, y + 9, 44, 17, recommendedLabel, THEME.VERMILION, THEME.PAPER_CREAM);
    }
    drawText(ctx, `CA ${player.ca}/${player.pa ?? player.ca}`, x + w - 8, y + 17, {
      size: 12,
      bold: true,
      color: isRecommended ? THEME.PAPER_INK : THEME.GOLD_LIGHT,
      align: 'right',
      mono: true,
    });

    const avW = Math.round(44 * scale);
    const avH = Math.round(54 * scale);
    drawPlayerAvatar(ctx, x + 10, y + 32, avW, avH, player, club, { radius: 6 });
    const shirtTxt = player.shirtNumber ? `#${player.shirtNumber} ` : '';
    const pName = getPlayerDisplayName(player);
    drawText(ctx, fitText(ctx, `${shirtTxt}${pName}`, w - avW - 26, 12.5, true), x + 18 + avW, y + 40, {
      size: 12.5,
      bold: true,
      color: isRecommended ? THEME.PAPER_INK : THEME.TX1,
    });
    drawText(
      ctx,
      t('pm.age_sec_role', { age: player.age, roles: player.secondaryRoles?.join('/') || t('pm.role_specialist') }),
      x + 18 + avW,
      y + 57,
      { size: 12, color: isRecommended ? THEME.PAPER_MUTED : THEME.TX2 }
    );

    const a = player.attributes;
    const attrSummary =
      player.role === 'GK'
        ? t('pm.mini_gk', { gk: a.goalkeeping, pos: a.positioning, cmp: a.composure, pas: a.passing })
        : t('pm.mini_out', { pac: a.pace, sho: a.shooting, pas: a.passing, def: a.defending });
    drawText(ctx, attrSummary, x + 18 + avW, y + 73, {
      size: 12,
      color: isRecommended ? THEME.PAPER_MUTED : THEME.TX2,
      mono: true,
    });

    const pickerStep = Math.round(18 * scale);
    const pickerTraitCnt = drawPlayerTraitStrip(ctx, player, x + w - 10, y + 98, {
      size: Math.round(17 * scale),
      step: pickerStep,
      align: 'right',
      maxCount: 4,
    });
    if (pickerInfoLine) {
      const infoMaxW = w - 20 - (pickerTraitCnt > 0 ? pickerTraitCnt * pickerStep + 8 : 0);
      drawText(ctx, fitText(ctx, pickerInfoLine.text, infoMaxW, 12, !!pickerInfoLine.bold), x + 10, y + 98, {
        size: 12,
        bold: pickerInfoLine.bold,
        color: pickerInfoLine.color,
        mono: pickerInfoLine.mono,
      });
    }
    return;
  }

  const detailed = variant === 'bench';
  const isDark = darkCard;
  const primaryInk = isDark ? THEME.PAPER_CREAM : THEME.PAPER_INK;
  const secondaryInk = isDark ? THEME.TX2 : THEME.PAPER_MUTED;
  const caInk = isDark ? THEME.PAPER_CREAM : THEME.PAPER_INK;

  const cardR = detailed ? 6 : 5;
  const cardSh = shadowOffset ?? (detailed ? 3 : 2);
  if (bgColor === THEME.PAPER_CREAM) {
    drawPrintCard(ctx, x, y, w, h, {
      paper: true,
      radius: cardR,
      shadowOffset: cardSh,
      strokeColor: borderColor,
      lineWidth: borderWidth,
    });
  } else {
    if (cardSh > 0) drawRoundRect(ctx, x + cardSh, y + cardSh, w, h, cardR, THEME.HARD_SHADOW);
    drawRoundRect(ctx, x, y, w, h, cardR, bgColor, borderColor, borderWidth);
  }

  // 体系契合度纯色左边框色条（极佳绿 / 合适蓝 / 偏弱橙 / 错配红）
  const styleFit = computeStyleFitScore(player, club.style, player.role);
  const fitBarCol =
    styleFit.grade === 'elite'
      ? '#16A34A'
      : styleFit.grade === 'good'
        ? '#3B82F6'
        : styleFit.grade === 'weak'
          ? '#D97706'
          : '#DC2626';
  ctx.save();
  ctx.fillStyle = fitBarCol;
  const barW = detailed ? 4 : 3.5;
  ctx.beginPath();
  ctx.roundRect(x + 0.5, y + 1.5, barW, h - 3, [cardR, 0, 0, cardR]);
  ctx.fill();
  ctx.restore();

  const edgeBadges: Array<{ id: string; tier: 'gold' | 'silver' | 'hidden' }> = [
    ...(player.goldTraits ?? []).map(id => ({ id, tier: 'gold' as const })),
    ...(player.silverTraits ?? []).map(id => ({ id, tier: 'silver' as const })),
  ];
  if (player.hiddenTrait) {
    edgeBadges.push({ id: player.hiddenTrait, tier: 'hidden' });
  }

  const a = player.attributes;
  const hasGold = (player.goldTraits?.length ?? 0) > 0;
  const fit = Math.round(player.fitness ?? 100);
  const famCol = isDark
    ? fam >= 85
      ? THEME.GOLD_LIGHT
      : fam >= 65
        ? THEME.LIME
        : fam >= 35
          ? '#7DD3FC'
          : '#FCA5A5'
    : fam >= 85
      ? '#7C580C'
      : fam >= 65
        ? '#166534'
        : fam >= 35
          ? '#1D4ED8'
          : '#B91C1C';

  const paVal = player.pa ?? player.ca;
  const hasBt = (player.paBreakthroughCount ?? 0) > 0;
  const paDisplay = hasBt ? `${paVal}↑` : `${paVal}`;
  const paColor = hasBt
    ? isDark
      ? THEME.LIME
      : '#15803D'
    : isDark
      ? paVal - player.ca >= 8
        ? '#E9D5FF'
        : THEME.GOLD_LIGHT
      : paVal - player.ca >= 8
        ? '#6D28D9'
        : '#7C580C';

  if (!detailed) {
    // 球场磁贴顶部小磁钉
    if (magnetPinColor) {
      ctx.save();
      ctx.fillStyle = magnetPinColor;
      ctx.beginPath();
      ctx.arc(x + w / 2, y - 1, 3.8 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = THEME.INK_LINE;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.beginPath();
      ctx.arc(x + w / 2 - 1.1, y - 2.1, 1.1 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const roleMaxW = statusBadge ? 46 : isCaptain ? 50 : 58;
    const roleW = Math.min(roleMaxW, Math.max(42, Math.ceil(roleLabel.length * 9.5) + 12));
    drawBadge(ctx, x + 4, y + 4, roleW, 17, roleLabel, roleBg, roleFg);

    if (statusBadge) {
      drawBadge(ctx, x + w - 34, y + 4, 30, 17, statusBadge.text, statusBadge.bg, statusBadge.fg);
    } else if (isCaptain) {
      drawBadge(ctx, x + w - 21, y + 4, 17, 17, 'C', THEME.GOLD, THEME.PAPER_INK);
    }

    const caRight = statusBadge ? x + w - 37 : isCaptain ? x + w - 24 : x + w - 5;
    drawText(ctx, `${player.ca}/${paDisplay}`, caRight, y + 13, {
      size: 12,
      rawSize: true,
      bold: true,
      color: paColor,
      align: 'right',
      mono: true,
    });

    const pDisplayName = getPlayerDisplayName(player);
    drawPlayerAvatar(ctx, x + 6, y + 23, Math.round(22 * scale), Math.round(24 * scale), player, club, {
      radius: 4,
      showFrame: false,
    });
    const nameStr = fitText(ctx, `${hasGold ? '★' : ''}${pDisplayName}`, w - 35, 12.5, true, true);
    drawText(ctx, nameStr, x + 31, y + 32, {
      size: 12.5,
      rawSize: true,
      bold: true,
      color: hasGold || player.isNewSigning ? (isDark ? THEME.GOLD_LIGHT : '#854D0E') : primaryInk,
    });

    const botY = y + h - 9;
    drawText(ctx, `${fam}%`, x + 6, botY, {
      size: 11.5,
      rawSize: true,
      bold: true,
      color: famCol,
      mono: true,
    });
    drawText(ctx, `${fit}%`, x + w - 5, botY, {
      size: 11.5,
      rawSize: true,
      color: fit < 60 ? '#B45309' : secondaryInk,
      align: 'right',
      mono: true,
    });

    drawPlayerTraitStrip(ctx, player, x + w * 0.5, y + h + 6, {
      size: Math.round(16 * scale),
      step: Math.round(16 * scale),
      align: 'center',
      maxCount: 4,
    });
    return;
  }

  // 详细版替补席卡片 (240×134)
  const roleW = Math.min(56, Math.max(38, roleLabel.length * 8.5 + 10));
  const badgeH = 20;
  drawBadge(ctx, x + 8, y + 6, roleW, badgeH, roleLabel, roleBg, roleFg);

  if (statusBadge) {
    drawBadge(ctx, x + w - 44, y + 6, 36, badgeH, statusBadge.text, statusBadge.bg, statusBadge.fg);
  } else if (isCaptain) {
    drawBadge(ctx, x + w - 24, y + 6, 16, badgeH, 'C', THEME.GOLD, THEME.PAPER_INK);
  }

  const caRight = statusBadge ? x + w - 48 : isCaptain ? x + w - 27 : x + w - 8;
  drawText(ctx, `${player.ca}/${paDisplay}`, caRight, y + 16, {
    size: 14.5,
    rawSize: true,
    bold: true,
    color: paColor,
    align: 'right',
    mono: true,
  });

  const avW = Math.round(36 * scale);
  const avH = Math.round(44 * scale);
  const pDisplayName = getPlayerDisplayName(player);
  const nameStr = fitText(ctx, `${hasGold ? '★' : ''}${pDisplayName}`, w - avW - 26, 15, true, true);
  drawPlayerAvatar(ctx, x + 8, y + 28, avW, avH, player, club, { radius: 4, showFrame: true });
  drawText(ctx, nameStr, x + 14 + avW, y + 40, {
    size: 15,
    rawSize: true,
    bold: true,
    color: hasGold || player.isNewSigning ? (isDark ? THEME.GOLD_LIGHT : '#854D0E') : caInk,
  });

  const benchTraitStep = Math.round(17 * scale);
  const benchTraitCnt = drawPlayerTraitStrip(ctx, player, x + w - 8, y + 60, {
    size: Math.round(16 * scale),
    step: benchTraitStep,
    align: 'right',
    maxCount: 4,
  });
  const secTxt =
    player.secondaryRoles && player.secondaryRoles.length > 0
      ? ` · ${player.secondaryRoles.slice(0, 2).join('/')}`
      : '';
  const ageMaxW = Math.max(40, w - avW - 24 - (benchTraitCnt > 0 ? benchTraitCnt * benchTraitStep + 6 : 0));
  drawText(
    ctx,
    fitText(ctx, `${t('player.age_val', { age: player.age })}${secTxt}`, ageMaxW, 12.5, false, true),
    x + 14 + avW,
    y + 60,
    {
      size: 12.5,
      rawSize: true,
      color: secondaryInk,
      mono: true,
    }
  );

  const statsRowY = y + 88;
  const statItems: Array<[string, number]> =
    player.role === 'GK'
      ? [
          [tAttrShort('goalkeeping'), a.goalkeeping],
          [tAttrShort('positioning'), a.positioning],
          [tAttrShort('composure'), a.composure],
        ]
      : [
          [tAttrShort('pace'), a.pace],
          [tAttrShort('shooting'), a.shooting],
          [tAttrShort('passing'), a.passing],
          [tAttrShort('defending'), a.defending],
        ];
  const colStep = player.role === 'GK' ? 74 : 56;
  const valOffset = isCJKLocale() ? 15 : 26;
  statItems.forEach(([lbl, val], si) => {
    const sx = x + 10 + si * colStep;
    drawText(ctx, lbl, sx, statsRowY, { size: 11.5, rawSize: true, color: secondaryInk });
    drawText(ctx, `${val}`, sx + valOffset, statsRowY, {
      size: 13,
      rawSize: true,
      bold: val >= 75,
      color: val >= 75 ? (isDark ? THEME.GOLD_LIGHT : '#854D0E') : primaryInk,
      mono: true,
    });
  });

  const botY = y + h - 14;
  const maxLx = x + w - 110;
  const g = player.seasonStats.goals;
  const ast = player.seasonStats.assists;
  let lx = x + 10;
  lx += drawStatMicro(ctx, 'stat_fam', `${fam}%`, lx, botY, {
    iconSize: 12,
    fontSize: 12,
    iconColor: secondaryInk,
    valueColor: famCol,
    gap: 3,
  });
  if (g > 0 && lx + 30 < maxLx) {
    lx += 6;
    lx += drawStatMicro(ctx, 'ball', `${g}`, lx, botY, {
      iconSize: 12,
      fontSize: 12,
      iconColor: secondaryInk,
      valueColor: primaryInk,
      gap: 2,
    });
  }
  if (ast > 0 && lx + 28 < maxLx) {
    lx += 5;
    drawStatMicro(ctx, 'stat_assist', `${ast}`, lx, botY, {
      iconSize: 12,
      fontSize: 12,
      iconColor: secondaryInk,
      valueColor: primaryInk,
      gap: 2,
    });
  }
  drawMiniBar(ctx, x + w - 98, botY - 2, 48, 5, fit / 100, fit < 60 ? '#D97706' : '#16A34A');
  drawText(ctx, `${fit}%`, x + w - 10, botY, {
    size: 12,
    rawSize: true,
    color: fit < 60 ? (isDark ? '#FBBF24' : '#B45309') : secondaryInk,
    align: 'right',
    mono: true,
  });

}
