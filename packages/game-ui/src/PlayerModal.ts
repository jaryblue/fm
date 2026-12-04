/**
 * 通用球员完整属性详情弹窗（PITCH PRINT 暖纸球探档案卡）
 * 双页签：
 * - [属性与特质]：10维能力条 + 金/银标特质 + 本季/生涯统计 + 5×4 大号选号器
 * - [生涯与故事]：身价折线曲线 + 逐季数据台账 + 无上限球员编年史大事记
 */

import { PlayerAttributes } from '../../engine/src/types';
import { LeagueManager } from '../../core/src/LeagueManager';
import {
  BIO_HONOR,
  BIO_VAL_TAG,
  formatBioEvent,
  getPlayerSeasonRows,
  getPlayerValueCurve,
} from '../../core/src/PlayerBiography';
import { formatAmount, t, tAttrFull, tTrait, tTraitDesc } from '../../core/src/i18n';
import { getClubDisplayName, getPlayerDisplayName } from '../../core/src/regions';
import { computeStyleFitScore, TRAIT_DESCRIPTIONS } from '../../core/src/PlayerPool';
import { DraftPlayer } from '../../core/src/types';
import { drawTraitBadge } from './AssetLoader';
import { drawPlayerAvatar } from './AvatarRenderer';
import {
  drawBadge,
  drawButton,
  drawPrintCard,
  drawRoundRect,
  drawStatBar,
  drawText,
  drawWrappedText,
  fitText,
  FONT,
  HitRegistry,
  tierColor,
} from './CanvasKit';
import { SoundEngine } from './SoundEngine';
import { THEME, VIEWPORT } from './Theme';

const ATTR_KEYS: Array<keyof PlayerAttributes> = [
  'pace',
  'shooting',
  'passing',
  'dribbling',
  'defending',
  'positioning',
  'strength',
  'composure',
  'stamina',
  'goalkeeping',
];

export interface PlayerModalOptions {
  scoutFog?: boolean;
  fogLevel?: 0 | 1 | 2;
  revealCount?: number;
  initialTab?: 'attrs' | 'story';
}

export interface PlayerModalClubContext {
  league: LeagueManager;
  onSave: () => void;
  onToast?: (msg: string, color?: string) => void;
}

export class PlayerModal {
  private player: DraftPlayer | null = null;
  private scoutFog = false;
  private fogLevel: 0 | 1 | 2 = 2;
  private revealCount = 3;
  private numberPickerOpen = false;
  private numberPage = 0;
  private activeTab: 'attrs' | 'story' = 'attrs';
  private seasonPage = 0;
  private eventPage = 0;

  public open(player: DraftPlayer, opts?: PlayerModalOptions): void {
    this.player = player;
    const resolvedFog = (opts?.fogLevel ?? (opts?.scoutFog ? Math.min(1, player.scoutFogLevel ?? 0) : (player.scoutFogLevel ?? 2))) as 0 | 1 | 2;
    this.fogLevel = resolvedFog;
    this.scoutFog = opts?.fogLevel !== undefined ? resolvedFog < 2 : (!!opts?.scoutFog && resolvedFog < 2);
    this.revealCount = Math.max(2, Math.min(10, opts?.revealCount ?? (resolvedFog === 1 ? 6 : 3)));
    this.numberPickerOpen = false;
    this.numberPage = 0;
    this.activeTab = this.scoutFog ? 'attrs' : (opts?.initialTab ?? 'attrs');
    this.seasonPage = 0;
    this.eventPage = 0;
  }

  public close(): void {
    this.player = null;
    this.scoutFog = false;
    this.numberPickerOpen = false;
  }

  private getRevealedKeys(p: DraftPlayer, count: number): Set<keyof PlayerAttributes> {
    const primary: keyof PlayerAttributes =
      p.role === 'GK' ? 'goalkeeping' :
      ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p.role) ? 'defending' :
      ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.role) ? 'passing' : 'shooting';
    const res = new Set<keyof PlayerAttributes>([primary]);
    const pool = ATTR_KEYS.filter(k => k !== primary && (p.role === 'GK' || k !== 'goalkeeping'));
    const seed = `${p.id}_${p.name}`;
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    let step = 0;
    while (res.size < count && pool.length > 0 && step < 20) {
      const idx = Math.abs((h >>> 0) + step * 37) % pool.length;
      res.add(pool.splice(idx, 1)[0]);
      step++;
    }
    return res;
  }

  public isOpen(): boolean {
    return this.player !== null;
  }

  public render(ctx: CanvasRenderingContext2D, hits: HitRegistry, clubCtx?: PlayerModalClubContext): void {
    if (!this.player) return;
    const p = this.player;
    const pa = p.pa ?? p.ca;
    const fogLv = this.fogLevel;

    ctx.fillStyle = 'rgba(7, 16, 12, 0.84)';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    hits.add(0, 0, THEME.W, THEME.H, () => this.close());

    const mx = 260, my = 60, mw = 760, mh = 600;
    drawPrintCard(ctx, mx, my, mw, mh, {
      paper: true,
      radius: 12,
      shadowOffset: 6,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2,
    });
    hits.add(mx, my, mw, mh, () => {});

    drawPlayerAvatar(ctx, mx + 22, my + 16, 62, 74, p, undefined, { radius: 8 });

    const revealedSet = this.scoutFog ? this.getRevealedKeys(p, this.revealCount) : null;

    drawBadge(ctx, mx + 92, my + 20, 32, 24, this.scoutFog ? '?' : p.tier, this.scoutFog ? THEME.BG_PANEL : tierColor(p.tier), this.scoutFog ? THEME.GOLD_LIGHT : '#FFFFFF');
    drawBadge(ctx, mx + 130, my + 20, 46, 24, p.role, THEME.BG_PANEL, THEME.PAPER_CREAM);
    const nameStr = fitText(ctx, getPlayerDisplayName(p), 165, FONT.HEADLINE, true, true);
    drawText(ctx, nameStr, mx + 186, my + 32, { token: 'HEADLINE', bold: true, color: THEME.PAPER_INK });
    if (this.scoutFog) {
      drawBadge(
        ctx,
        mx + 356,
        my + 20,
        164,
        24,
        fogLv === 1 ? t('player.fog_lv1', { shown: revealedSet!.size }) : t('player.fog_lv0', { shown: revealedSet!.size }),
        '#1D4ED8',
        '#FFFFFF'
      );
    } else if (p.careerStats && p.careerStats.championships >= 1 && p.careerStats.seasons >= 2) {
      drawBadge(ctx, mx + 356, my + 20, 78, 24, t('player.badge_legend'), THEME.INK_LINE, THEME.GOLD_LIGHT);
    } else if (p.careerStats && p.careerStats.seasons >= 2) {
      drawBadge(ctx, mx + 356, my + 20, 78, 24, t('player.badge_veteran'), '#1D4ED8', '#FFFFFF');
    } else if (p.isNewSigning) {
      drawBadge(ctx, mx + 356, my + 20, 58, 24, t('player.badge_new'), '#166534', THEME.LIME);
    }

    const secText = p.secondaryRoles && p.secondaryRoles.length > 0 ? t('player.sec_roles', { roles: p.secondaryRoles.join('/') }) : '';
    const mVal = p.marketValue ?? p.cost;
    const paSub = this.scoutFog
      ? fogLv === 1
        ? t('player.fog_lv1_sub', { age: p.age, sec: secText, ca: Math.round(p.ca / 5) * 5, paMin: Math.max(45, pa - 7), paMax: Math.min(99, pa + 7) })
        : t('player.fog_lv0_sub', { age: p.age, sec: secText })
      : t('player.clear_sub', { age: p.age, sec: secText, ca: p.ca, pa, val: formatAmount(mVal) });
    if (this.scoutFog) {
      drawWrappedText(ctx, paSub, mx + 92, my + 50, 360, 18, {
        size: 12.5,
        color: '#1D4ED8',
        maxLines: 2,
      });
    } else {
      const fittedSub = fitText(ctx, paSub, 385, 13, false, true);
      drawText(ctx, fittedSub, mx + 92, my + 58, { size: 13, color: THEME.PAPER_MUTED });
    }

    if (!this.scoutFog) {
      const ratio = Math.max(0.08, Math.min(1, p.ca / Math.max(1, pa)));
      const gap = Math.max(0, pa - p.ca);
      drawRoundRect(ctx, mx + 92, my + 75, 248, 8, 4, THEME.PAPER_WARM);
      drawRoundRect(ctx, mx + 92, my + 75, Math.round(248 * ratio), 8, 4, gap >= 8 ? '#2B6BE6' : gap > 0 ? '#16A34A' : THEME.GOLD);
      drawText(
        ctx,
        gap > 0 ? t('player.pa_room', { gap }) : t('player.pa_maxed'),
        mx + 348,
        my + 79,
        { size: 12, bold: true, color: gap >= 8 ? '#1D4ED8' : gap > 0 ? '#166534' : '#9A6B12' }
      );
      if (p.isAcademy) {
        const btCnt = p.paBreakthroughCount ?? 0;
        const curSeason = clubCtx ? clubCtx.league.getState().seasonNumber : 0;
        const appsNow = p.seasonStats?.appearances ?? 0;
        const ratingMatches = p.seasonStats?.ratingMatches ?? 0;
        const avgStr = ratingMatches > 0 ? ((p.seasonStats?.ratingSum ?? 0) / ratingMatches).toFixed(1) : '0.0';
        const btText =
          btCnt >= 3
            ? t('player.academy_bt_max')
            : curSeason > 0 && p.paBreakthroughSeason === curSeason
              ? t('player.academy_bt_done', { cnt: btCnt })
              : t('player.academy_bt_prog', { cnt: btCnt, apps: appsNow, avg: avgStr });
        drawText(ctx, btText, mx + 92, my + 95, {
          size: 11.5,
          bold: true,
          color: btCnt > 0 ? '#15803D' : '#1D4ED8',
          rawSize: true,
        });
      }
    }
    drawButton(ctx, hits, mx + mw - 104, my + 16, 82, 34, t('common.close'), () => this.close(), { variant: 'ghost', icon: 'close', fontSize: 12.5 });

    const userClub = clubCtx ? clubCtx.league.getUserClub() : null;
    const isOwnPlayer = !!userClub && userClub.squad.some(x => x.id === p.id);
    if (!isOwnPlayer && clubCtx) {
      const isWatched = clubCtx.league.isPlayerWatched(p.id);
      drawButton(
        ctx,
        hits,
        mx + mw - 216,
        my + 16,
        104,
        34,
        isWatched ? t('player.watch_done') : t('player.watch_add'),
        () => {
          const res = clubCtx.league.toggleWatchPlayer(p.id, getPlayerDisplayName(p));
          if (res.ok) clubCtx.onSave();
          clubCtx.onToast?.(res.message, res.ok ? (res.watched ? THEME.GOLD_LIGHT : '#CBD5E1') : THEME.RED_LIGHT);
        },
        { variant: isWatched ? 'gold' : 'primary', fontSize: 12 }
      );
    }
    if (!this.scoutFog && isOwnPlayer && clubCtx && userClub) {
      const captainId = clubCtx.league.getCaptainId(userClub);
      const isCap = p.id === captainId;
      drawButton(
        ctx,
        hits,
        mx + mw - 212,
        my + 16,
        100,
        34,
        isCap ? t('player.captain_now') : t('player.set_captain'),
        () => {
          if (isCap) return;
          const res = clubCtx.league.setCaptain(p.id);
          if (res.ok) clubCtx.onSave();
          clubCtx.onToast?.(res.msg ?? '', res.ok ? THEME.GOLD_LIGHT : THEME.RED_LIGHT);
        },
        { variant: isCap ? 'gold' : 'primary', disabled: isCap, icon: 'star', fontSize: 12 }
      );

      const curNum = p.shirtNumber ?? 10;
      drawText(ctx, t('player.shirt_num'), mx + mw - 252, my + 71, { size: 12, color: THEME.PAPER_MUTED });
      drawButton(ctx, hits, mx + mw - 212, my + 56, 32, 28, '-', () => {
        const res = clubCtx.league.setPlayerShirtNumber(p.id, curNum <= 1 ? 99 : curNum - 1);
        if (res.ok) clubCtx.onSave();
        clubCtx.onToast?.(res.msg, THEME.GOLD_LIGHT);
      }, { variant: 'ghost', fontSize: 13 });
      drawButton(ctx, hits, mx + mw - 176, my + 56, 72, 28, `#${curNum} ▾`, () => {
        this.numberPickerOpen = !this.numberPickerOpen;
      }, { active: this.numberPickerOpen, fontSize: 12 });
      drawButton(ctx, hits, mx + mw - 100, my + 56, 32, 28, '+', () => {
        const res = clubCtx.league.setPlayerShirtNumber(p.id, curNum >= 99 ? 1 : curNum + 1);
        if (res.ok) clubCtx.onSave();
        clubCtx.onToast?.(res.msg, THEME.GOLD_LIGHT);
      }, { variant: 'ghost', fontSize: 13 });
    }

    // ==================== 双页签切换条 ====================
    const tabY = my + 98;
    const eventCount = p.bio?.e?.length ?? 0;
    const storyLabel = eventCount > 0 ? t('player.tab_story_count', { n: eventCount }) : t('player.tab_story');
    const tabW = 166;
    drawButton(ctx, hits, mx + 24, tabY, tabW, 32, t('player.tab_attrs'), () => {
      this.activeTab = 'attrs';
      this.numberPickerOpen = false;
    }, { active: this.activeTab === 'attrs', fontSize: 13 });
    if (!this.scoutFog) {
      drawButton(ctx, hits, mx + 24 + tabW + 10, tabY, tabW + 18, 32, storyLabel, () => {
        this.activeTab = 'story';
        this.numberPickerOpen = false;
      }, { active: this.activeTab === 'story', fontSize: 13 });
    }

    // 页签底部分割墨线
    ctx.fillStyle = 'rgba(20, 25, 22, 0.14)';
    ctx.fillRect(mx + 24, tabY + 38, mw - 48, 1.5);

    if (this.activeTab === 'story' && !this.scoutFog) {
      this.renderStoryTab(ctx, hits, p, mx, my, mw, mh, clubCtx);
    } else {
      this.renderAttrsTab(ctx, p, revealedSet, mx, my, mw, clubCtx);
    }

    // 5×4 球衣号码选择器（每页 20 个，44×44 热区）
    if (this.numberPickerOpen && isOwnPlayer && clubCtx && userClub) {
      const npx = mx + mw - 332;
      const npy = my + 92;
      const npw = 316;
      const nph = 328;
      drawPrintCard(ctx, npx, npy, npw, nph, {
        paper: false,
        radius: 10,
        shadowOffset: 6,
        strokeColor: THEME.GOLD_LIGHT,
        lineWidth: 1.8,
      });
      hits.add(npx, npy, npw, nph, () => {});
      drawText(ctx, t('player.pick_number_title'), npx + 16, npy + 22, { size: 14, bold: true, color: THEME.GOLD_LIGHT });
      drawButton(ctx, hits, npx + npw - 66, npy + 8, 52, 28, t('player.collapse'), () => {
        this.numberPickerOpen = false;
      }, { variant: 'ghost', fontSize: 12 });

      const takenSet = new Set(userClub.squad.filter(x => x.id !== p.id && x.shirtNumber).map(x => x.shirtNumber!));
      const totalNumPages = 5;
      if (this.numberPage >= totalNumPages) this.numberPage = totalNumPages - 1;
      const startNum = this.numberPage * 20 + 1;
      for (let i = 0; i < 20; i++) {
        const num = startNum + i;
        if (num > 99) break;
        const col = i % 5;
        const row = Math.floor(i / 5);
        const bx = npx + 18 + col * 58;
        const by = npy + 46 + row * 54;
        const isCur = p.shirtNumber === num;
        const isTaken = takenSet.has(num);
        drawRoundRect(
          ctx,
          bx,
          by,
          48,
          46,
          6,
          isCur ? '#78350F' : isTaken ? THEME.BG_DEEP : THEME.BG_PANEL,
          isCur ? THEME.GOLD_LIGHT : isTaken ? THEME.BORDER : THEME.BORDER_GOLD,
          isCur ? 1.8 : 1.2
        );
        drawText(ctx, String(num), bx + 24, by + 23, {
          size: 15,
          bold: isCur,
          color: isCur ? THEME.GOLD_HOT : isTaken ? THEME.TX3 : THEME.PAPER_CREAM,
          align: 'center',
          mono: true,
        });
        hits.addTouchTarget(bx, by, 48, 46, () => {
          const res = clubCtx.league.setPlayerShirtNumber(p.id, num);
          if (res.ok) clubCtx.onSave();
          clubCtx.onToast?.(res.msg, THEME.GOLD_LIGHT);
          this.numberPickerOpen = false;
        });
      }

      const endNum = Math.min(99, startNum + 19);
      drawButton(ctx, hits, npx + 18, npy + 272, 76, 38, t('player.prev_page'), () => {
        this.numberPage = Math.max(0, this.numberPage - 1);
      }, { disabled: this.numberPage === 0, fontSize: 12 });
      drawText(ctx, `${startNum}-${endNum}`, npx + npw / 2, npy + 291, {
        size: 13,
        bold: true,
        color: THEME.GOLD_LIGHT,
        align: 'center',
        mono: true,
      });
      drawButton(ctx, hits, npx + npw - 94, npy + 272, 76, 38, t('player.next_page'), () => {
        this.numberPage = Math.min(totalNumPages - 1, this.numberPage + 1);
      }, { disabled: this.numberPage >= totalNumPages - 1, fontSize: 12 });
    }
  }

  private renderAttrsTab(
    ctx: CanvasRenderingContext2D,
    p: DraftPlayer,
    revealedSet: Set<keyof PlayerAttributes> | null,
    mx: number,
    my: number,
    mw: number,
    clubCtx?: PlayerModalClubContext
  ): void {
    const colW = Math.floor((mw - 68) / 2);
    const bodyY = my + 146;

    drawText(
      ctx,
      this.scoutFog
        ? t('player.attrs_fog_title', { shown: revealedSet!.size })
        : t('player.attrs_full_title'),
      mx + 24,
      bodyY,
      { size: 13.5, bold: true, color: THEME.PAPER_INK }
    );

    ATTR_KEYS.forEach((key, idx) => {
      const label = tAttrFull(key);
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const ax = mx + 24 + col * (colW + 20);
      const ay = bodyY + 18 + row * 43;
      const isShown = !revealedSet || revealedSet.has(key);
      const val = p.attributes[key];
      const barColor =
        val >= 82 ? THEME.GOLD :
        val >= 70 ? '#16A34A' :
        val >= 55 ? THEME.BLUE : '#64748B';

      drawText(ctx, label, ax, ay + 8, { size: 13.5, bold: true, color: isShown ? THEME.PAPER_INK : THEME.PAPER_MUTED });
      drawText(ctx, isShown ? String(val) : '??', ax + colW, ay + 8, {
        size: 13.5,
        bold: true,
        color: isShown ? barColor : THEME.PAPER_MUTED,
        align: 'right',
        mono: true,
      });
      if (isShown) {
        drawStatBar(ctx, val, 99, ax, ay + 22, colW, 10, barColor, THEME.PAPER_WARM);
      } else {
        drawRoundRect(ctx, ax, ay + 22, colW, 10, 5, THEME.PAPER_WARM);
        drawRoundRect(ctx, ax, ay + 22, 96, 10, 5, '#CBD5E1');
      }
    });

    const traitTop = bodyY + 246;
    drawText(ctx, t('player.traits_title'), mx + 24, traitTop, {
      size: 13.5,
      bold: true,
      color: THEME.PAPER_INK,
    });
    if (clubCtx?.league && !this.scoutFog) {
      const uClub = clubCtx.league.getUserClub();
      const fitRes = computeStyleFitScore(p, uClub.style, p.role, clubCtx.league.getState().currentTier ?? 7);
      const fitBg = fitRes.grade === 'elite' ? '#166534' : fitRes.grade === 'good' ? '#1E3A8A' : fitRes.grade === 'weak' ? '#92400E' : '#991B1B';
      const fitFg = fitRes.grade === 'elite' ? THEME.LIME : fitRes.grade === 'good' ? '#93C5FD' : fitRes.grade === 'weak' ? '#FDE68A' : '#FCA5A5';
      drawBadge(ctx, mx + mw - 110, traitTop - 9, 86, 18, fitRes.label, fitBg, fitFg);
    }
    const goldList = p.goldTraits ?? [];
    const silverList = p.silverTraits ?? [];
    const fallbackTraits = p.traits && p.traits.length > 0 ? p.traits : [];
    const combinedBadges: Array<{ name: string; isGold: boolean }> =
      goldList.length > 0 || silverList.length > 0
        ? [
            ...goldList.map(tr => ({ name: tr, isGold: true })),
            ...silverList.map(tr => ({ name: tr, isGold: false })),
          ]
        : fallbackTraits.map((tr, i) => ({ name: tr, isGold: i === 0 && p.tier === 'S' }));

    if (combinedBadges.length === 0) {
      drawText(ctx, p.trait ? tTrait(p.trait) : t('player.traits_empty'), mx + 24, traitTop + 30, { size: 13, color: THEME.PAPER_MUTED });
    } else {
      const shown = combinedBadges.slice(0, 4);
      const count = shown.length;
      const gap = 10;
      const cardW = Math.floor((mw - 48 - gap * (count - 1)) / count);
      shown.forEach((item, ti) => {
        const tx = mx + 24 + ti * (cardW + gap);
        drawPrintCard(ctx, tx, traitTop + 14, cardW, 78, {
          paper: false,
          radius: 8,
          shadowOffset: 3,
          strokeColor: item.isGold ? THEME.GOLD_LIGHT : THEME.INK_LINE,
          lineWidth: item.isGold ? 2 : 1.5,
        });
        drawTraitBadge(ctx, item.name, item.isGold ? 'gold' : 'silver', tx + 24, traitTop + 32, 28);
        const nameFitted = fitText(ctx, tTrait(item.name), cardW - 54, 12.5, true, true);
        drawText(ctx, nameFitted, tx + 44, traitTop + 31, {
          size: 12.5,
          bold: true,
          color: item.isGold ? THEME.GOLD_HOT : THEME.PAPER_CREAM,
        });
        const descTxt = tTraitDesc(item.name) || TRAIT_DESCRIPTIONS[item.name] || t('player.trait_default_desc');
        drawWrappedText(ctx, descTxt, tx + 10, traitTop + 49, cardW - 20, 17, {
          size: 11.5,
          color: THEME.TX2,
          maxLines: 2,
        });
      });
    }
    if (p.hiddenTrait) {
      drawTraitBadge(ctx, p.hiddenTrait, 'hidden', mx + 368, traitTop, 20);
      drawText(ctx, t('player.hidden_trait_hint'), mx + 382, traitTop, {
        size: 12.5,
        bold: true,
        color: '#1D4ED8',
      });
    }

    const footY = my + 506;
    drawPrintCard(ctx, mx + 24, footY, mw - 48, 72, {
      paper: false,
      radius: 8,
      shadowOffset: 3,
      strokeColor: THEME.INK_LINE,
      lineWidth: 1.5,
    });
    const banTxt = (p.suspendedRounds ?? 0) > 0 ? t('player.ban_suffix', { rounds: p.suspendedRounds! }) : '';
    const hasCareer = !!p.careerStats && p.careerStats.seasons > 0;
    drawText(
      ctx,
      t('player.season_stats_line', {
        apps: p.seasonStats.appearances,
        goals: p.seasonStats.goals,
        assists: p.seasonStats.assists,
        cs: p.seasonStats.cleanSheets,
        yc: p.seasonStats.yellowCards,
        ban: banTxt,
      }),
      mx + mw / 2,
      footY + (hasCareer ? 24 : 36),
      { size: 13.5, bold: true, align: 'center', color: (p.suspendedRounds ?? 0) > 0 ? THEME.RED_LIGHT : THEME.PAPER_CREAM }
    );
    if (hasCareer) {
      const cs = p.careerStats!;
      drawText(
        ctx,
        t('player.career_stats_line', {
          seasons: cs.seasons,
          apps: cs.appearances,
          goals: cs.goals,
          assists: cs.assists,
          cs: cs.cleanSheets,
          champs: cs.championships,
        }),
        mx + mw / 2,
        footY + 50,
        { size: 12.5, bold: true, align: 'center', color: THEME.GOLD_LIGHT }
      );
    }
  }

  /**
   * 生涯与故事页签：身价曲线 + 逐季台账 + 无上限大事记时间轴
   */
  private renderStoryTab(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    p: DraftPlayer,
    mx: number,
    my: number,
    mw: number,
    _mh: number,
    clubCtx?: PlayerModalClubContext
  ): void {
    const st = clubCtx?.league.getState();
    const curSeason = st?.seasonNumber ?? 1;
    const curRound = st?.currentRound ?? 1;
    const curTier = st?.currentTier ?? 7;
    const dict = st?.bioClubDict;

    // 推断球员当前所在俱乐部名（支持玩家队、同级 AI 队以及全金字塔球队）
    const uc = clubCtx?.league.getUserClub();
    let currentClubName = uc ? getClubDisplayName(uc) : t('player.current_club_fallback');
    if (st) {
      const activeClub = st.clubs.find(c => c.squad.some(x => x.id === p.id));
      if (activeClub) {
        currentClubName = getClubDisplayName(activeClub);
      } else if (st.leaguePyramid) {
        for (const entries of Object.values(st.leaguePyramid)) {
          const found = entries.find(e => e.squad?.some(x => x.id === p.id));
          if (found) {
            currentClubName = getClubDisplayName(found);
            break;
          }
        }
      }
    }

    const innerX = mx + 24;
    const innerW = mw - 48;

    // ==================== 1. 身价曲线卡片 ====================
    const chartY = my + 146;
    const chartH = 128;
    const curve = getPlayerValueCurve(p, curSeason, curRound);

    drawPrintCard(ctx, innerX, chartY, innerW, chartH, {
      paper: false,
      radius: 9,
      shadowOffset: 3,
      strokeColor: THEME.INK_LINE,
      lineWidth: 1.5,
    });

    drawText(ctx, t('player.value_curve_title'), innerX + 14, chartY + 18, { size: 13.5, bold: true, color: THEME.GOLD_LIGHT });
    const mulTxt =
      curve.growthMul > 1.05 ? t('player.value_mul_up', { mul: curve.growthMul.toFixed(1) }) :
      curve.growthMul < 0.95 ? t('player.value_mul_down', { pct: Math.round((curve.growthMul - 1) * 100) }) : t('player.value_mul_flat');
    drawText(
      ctx,
      t('player.value_curve_summary', { cur: formatAmount(curve.currentValue), peak: formatAmount(curve.peakValue), mul: mulTxt }),
      innerX + innerW - 14,
      chartY + 18,
      { size: 12, bold: true, color: curve.growthMul >= 1.1 ? THEME.LIME : THEME.TX2, align: 'right', mono: true }
    );

    // 绘图区
    const plotX = innerX + 54;
    const plotY = chartY + 34;
    const plotW = innerW - 76;
    const plotH = 68;

    const vals = curve.points.map(pt => pt.value);
    const minV = Math.max(0, Math.floor(Math.min(...vals) * 0.82));
    const maxV = Math.max(minV + 20, Math.ceil(Math.max(...vals) * 1.12));
    const spanV = Math.max(1, maxV - minV);

    // 水平参考网格线（3 条）
    ctx.save();
    for (let g = 0; g <= 2; g++) {
      const gy = plotY + (plotH * g) / 2;
      const gVal = Math.round(maxV - (spanV * g) / 2);
      ctx.strokeStyle = 'rgba(244, 239, 228, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(plotX, gy);
      ctx.lineTo(plotX + plotW, gy);
      ctx.stroke();
      drawText(ctx, formatAmount(gVal), plotX - 8, gy, { size: 10.5, color: THEME.TX3, align: 'right', mono: true });
    }

    const pts = curve.points.map((pt, idx) => {
      const t = curve.points.length === 1 ? 0.5 : idx / (curve.points.length - 1);
      const x = plotX + t * plotW;
      const y = plotY + plotH - ((pt.value - minV) / spanV) * plotH;
      return { x, y, pt };
    });

    if (pts.length >= 2) {
      // 渐变面积填充
      const areaGrad = ctx.createLinearGradient(0, plotY, 0, plotY + plotH);
      areaGrad.addColorStop(0, 'rgba(200, 242, 48, 0.28)');
      areaGrad.addColorStop(1, 'rgba(200, 242, 48, 0.02)');
      ctx.fillStyle = areaGrad;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, plotY + plotH);
      for (const n of pts) ctx.lineTo(n.x, n.y);
      ctx.lineTo(pts[pts.length - 1].x, plotY + plotH);
      ctx.closePath();
      ctx.fill();

      // 主折线
      ctx.strokeStyle = THEME.LIME;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach((n, idx) => {
        if (idx === 0) ctx.moveTo(n.x, n.y);
        else ctx.lineTo(n.x, n.y);
      });
      ctx.stroke();
    }

    // 节点圆点 + X 轴稀疏标签
    const labelStep = Math.max(1, Math.ceil(pts.length / 6));
    pts.forEach((n, idx) => {
      const isSpecial = n.pt.tag === BIO_VAL_TAG.TRANSFER || n.pt.tag === BIO_VAL_TAG.AWAKEN || n.pt.value === curve.peakValue;
      ctx.fillStyle = isSpecial ? THEME.GOLD_LIGHT : THEME.LIME;
      ctx.beginPath();
      ctx.arc(n.x, n.y, isSpecial ? 4.2 : 3.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = THEME.BG_DEEP;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      if (idx === 0 || idx === pts.length - 1 || idx % labelStep === 0) {
        drawText(ctx, n.pt.label, n.x, plotY + plotH + 13, {
          size: 10.5,
          color: THEME.TX3,
          align: idx === 0 ? 'left' : idx === pts.length - 1 ? 'right' : 'center',
          mono: true,
        });
      }
    });
    ctx.restore();

    // ==================== 2. 逐季数据台账 ====================
    const tableY = my + 284;
    const tableH = 136;
    const seasonRows = getPlayerSeasonRows(p, currentClubName, curSeason, curTier, dict);
    const seasonsPerPage = 3;
    const totalSeasonPages = Math.max(1, Math.ceil(seasonRows.length / seasonsPerPage));
    if (this.seasonPage >= totalSeasonPages) this.seasonPage = totalSeasonPages - 1;

    drawRoundRect(ctx, innerX, tableY, innerW, tableH, 8, THEME.PAPER_WARM, 'rgba(20, 25, 22, 0.28)', 1.4);

    drawText(ctx, t('player.season_log_title', { n: seasonRows.length }), innerX + 12, tableY + 16, {
      size: 13,
      bold: true,
      color: THEME.PAPER_INK,
    });
    if (totalSeasonPages > 1) {
      drawButton(ctx, hits, innerX + innerW - 116, tableY + 4, 28, 22, '◀', () => {
        SoundEngine.playClick();
        this.seasonPage = Math.max(0, this.seasonPage - 1);
      }, { variant: 'ghost', disabled: this.seasonPage === 0, fontSize: 11 });
      drawText(ctx, `${this.seasonPage + 1}/${totalSeasonPages}`, innerX + innerW - 60, tableY + 15, {
        size: 11,
        bold: true,
        color: THEME.PAPER_MUTED,
        align: 'center',
        mono: true,
      });
      drawButton(ctx, hits, innerX + innerW - 34, tableY + 4, 28, 22, '▶', () => {
        SoundEngine.playClick();
        this.seasonPage = Math.min(totalSeasonPages - 1, this.seasonPage + 1);
      }, { variant: 'ghost', disabled: this.seasonPage >= totalSeasonPages - 1, fontSize: 11 });
    }

    // 表头
    const colX = {
      season: innerX + 12,
      club: innerX + 76,
      apps: innerX + 318,
      ga: innerX + 392,
      cs: innerX + 474,
      rating: innerX + 544,
      val: innerX + innerW - 12,
    };
    const hdrY = tableY + 36;
    ctx.fillStyle = 'rgba(20, 25, 22, 0.08)';
    ctx.fillRect(innerX + 2, hdrY - 9, innerW - 4, 19);
    drawText(ctx, t('player.col_season'), colX.season, hdrY, { size: 11, bold: true, color: THEME.PAPER_MUTED });
    drawText(ctx, t('player.col_club'), colX.club, hdrY, { size: 11, bold: true, color: THEME.PAPER_MUTED });
    drawText(ctx, t('player.col_apps'), colX.apps, hdrY, { size: 11, bold: true, color: THEME.PAPER_MUTED, align: 'center' });
    drawText(ctx, t('player.col_ga'), colX.ga, hdrY, { size: 11, bold: true, color: THEME.PAPER_MUTED, align: 'center' });
    drawText(ctx, t('player.col_cs'), colX.cs, hdrY, { size: 11, bold: true, color: THEME.PAPER_MUTED, align: 'center' });
    drawText(ctx, t('player.col_rating'), colX.rating, hdrY, { size: 11, bold: true, color: THEME.PAPER_MUTED, align: 'center' });
    drawText(ctx, t('player.col_value'), colX.val, hdrY, { size: 11, bold: true, color: THEME.PAPER_MUTED, align: 'right' });

    const shownSeasons = seasonRows.slice(this.seasonPage * seasonsPerPage, (this.seasonPage + 1) * seasonsPerPage);
    shownSeasons.forEach((row, ri) => {
      const ry = tableY + 58 + ri * 21;
      const honorStar = (row.honorMask & BIO_HONOR.CHAMPION) ? '★' : (row.honorMask & (BIO_HONOR.GOLDEN_BOOT | BIO_HONOR.MVP | BIO_HONOR.GOLDEN_GLOVE)) ? '◆' : '';
      drawText(ctx, `S${row.season} T${row.tier}`, colX.season, ry, {
        size: 12,
        bold: !!row.isCurrent,
        color: row.isCurrent ? '#15803D' : THEME.PAPER_INK,
        mono: true,
      });
      const clubLabel = `${honorStar ? `${honorStar} ` : ''}${row.clubName}${row.isCurrent ? t('player.current_season_tag') : ''}`;
      drawText(ctx, fitText(ctx, clubLabel, 214, 12, !!row.isCurrent), colX.club, ry, {
        size: 12,
        bold: !!row.isCurrent,
        color: THEME.PAPER_INK,
      });
      drawText(ctx, String(row.appearances), colX.apps, ry, { size: 12, color: THEME.PAPER_INK, align: 'center', mono: true });
      drawText(ctx, `${row.goals} / ${row.assists}`, colX.ga, ry, {
        size: 12,
        bold: row.goals >= 10,
        color: row.goals >= 10 ? '#B91C1C' : THEME.PAPER_INK,
        align: 'center',
        mono: true,
      });
      drawText(ctx, String(row.cleanSheets), colX.cs, ry, { size: 12, color: THEME.PAPER_MUTED, align: 'center', mono: true });
      drawText(ctx, row.avgRating > 0 ? row.avgRating.toFixed(1) : '-', colX.rating, ry, {
        size: 12,
        bold: row.avgRating >= 7.5,
        color: row.avgRating >= 7.5 ? '#15803D' : THEME.PAPER_INK,
        align: 'center',
        mono: true,
      });
      drawText(ctx, formatAmount(row.marketValue), colX.val, ry, { size: 12, color: '#9A6B12', align: 'right', mono: true });
    });

    // 底部生涯总计汇总行
    const totApps = seasonRows.reduce((s, r) => s + r.appearances, 0);
    const totGoals = seasonRows.reduce((s, r) => s + r.goals, 0);
    const totAssists = seasonRows.reduce((s, r) => s + r.assists, 0);
    const totCS = seasonRows.reduce((s, r) => s + r.cleanSheets, 0);
    const sumY = tableY + tableH - 14;
    ctx.fillStyle = 'rgba(20, 25, 22, 0.10)';
    ctx.fillRect(innerX + 2, sumY - 10, innerW - 4, 21);
    drawText(ctx, t('player.career_total'), colX.season, sumY, { size: 11.5, bold: true, color: THEME.PAPER_INK });
    drawText(ctx, t('player.seasons_count', { n: seasonRows.length }), colX.club, sumY, { size: 11.5, color: THEME.PAPER_MUTED });
    drawText(ctx, String(totApps), colX.apps, sumY, { size: 11.5, bold: true, color: THEME.PAPER_INK, align: 'center', mono: true });
    drawText(ctx, `${totGoals} / ${totAssists}`, colX.ga, sumY, { size: 11.5, bold: true, color: '#B91C1C', align: 'center', mono: true });
    drawText(ctx, String(totCS), colX.cs, sumY, { size: 11.5, bold: true, color: THEME.PAPER_INK, align: 'center', mono: true });
    drawText(ctx, `CA ${p.ca}`, colX.val, sumY, { size: 11.5, bold: true, color: THEME.PAPER_INK, align: 'right', mono: true });

    // ==================== 3. 球员编年史大事记（无条数上限，支持翻页） ====================
    const evY = my + 430;
    const evH = 152;
    const rawEvents = [...(p.bio?.e ?? [])].reverse(); // 最新事件置顶
    const eventsPerPage = 4;
    const totalEventPages = Math.max(1, Math.ceil(rawEvents.length / eventsPerPage));
    if (this.eventPage >= totalEventPages) this.eventPage = totalEventPages - 1;

    drawPrintCard(ctx, innerX, evY, innerW, evH, {
      paper: false,
      radius: 9,
      shadowOffset: 3,
      strokeColor: THEME.INK_LINE,
      lineWidth: 1.5,
    });

    drawText(ctx, t('player.story_events_title', { n: rawEvents.length }), innerX + 14, evY + 18, {
      size: 13.5,
      bold: true,
      color: THEME.GOLD_LIGHT,
    });

    if (totalEventPages > 1) {
      drawButton(ctx, hits, innerX + innerW - 122, evY + 6, 30, 22, '◀', () => {
        SoundEngine.playClick();
        this.eventPage = Math.max(0, this.eventPage - 1);
      }, { variant: 'ghost', disabled: this.eventPage === 0, fontSize: 11 });
      drawText(ctx, `${this.eventPage + 1}/${totalEventPages}`, innerX + innerW - 64, evY + 17, {
        size: 11.5,
        bold: true,
        color: THEME.TX2,
        align: 'center',
        mono: true,
      });
      drawButton(ctx, hits, innerX + innerW - 36, evY + 6, 30, 22, '▶', () => {
        SoundEngine.playClick();
        this.eventPage = Math.min(totalEventPages - 1, this.eventPage + 1);
      }, { variant: 'ghost', disabled: this.eventPage >= totalEventPages - 1, fontSize: 11 });
    }

    if (rawEvents.length === 0) {
      drawText(ctx, t('player.story_empty_title'), innerX + innerW / 2, evY + 72, {
        size: 14,
        bold: true,
        color: THEME.TX1,
        align: 'center',
      });
      drawText(ctx, t('player.story_empty_desc'), innerX + innerW / 2, evY + 100, {
        size: 12,
        color: THEME.TX2,
        align: 'center',
      });
    } else {
      const pageEvents = rawEvents.slice(this.eventPage * eventsPerPage, (this.eventPage + 1) * eventsPerPage);
      pageEvents.forEach((tuple, idx) => {
        const item = formatBioEvent(tuple, dict);
        const rowY = evY + 46 + idx * 27;

        drawText(ctx, item.timeText, innerX + 14, rowY, {
          size: 11.5,
          bold: true,
          color: THEME.TX3,
          mono: true,
        });
        drawBadge(ctx, innerX + 78, rowY - 10, 62, 20, item.badge, item.bgColor, item.color);
        drawText(ctx, fitText(ctx, item.text, innerW - 160, 12.5), innerX + 150, rowY, {
          size: 12.5,
          color: THEME.PAPER_CREAM,
        });
      });
    }
  }
}
