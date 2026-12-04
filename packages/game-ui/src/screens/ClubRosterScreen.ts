/**
 * 统一「引援中心」与俱乐部大名单管理
 * 4 页签：一线队名单与榜单 / 青训学院 (U19迷雾与成长) / 转会市场 (迷雾考察与买卖竞拍) / 经纪人密荐与私教特训
 * - 夏窗 (SUMMER_WINDOW)：3 核心开包后 11 人进夏窗，买/提拔/密荐/免签凑够 26 人即可开启赛季
 * - 冬窗 (WINTER_WINDOW)：第 17 轮半程开启，青训自然成长与迷雾更新，可交易补强后关闭进入下半程
 * - 常规赛 (REGULAR_SEASON)：锁窗禁止交易，但可随时浏览及付费球探考察迷雾
 */

import { t, tAttrShort, tStyleName, tTrait } from '../../../core/src/i18n';
import { LeagueManager, MAX_CLUB_ROSTER, SEASON_SQUAD_SIZE } from '../../../core/src/LeagueManager';
import { getClubDisplayName, getPlayerDisplayName } from '../../../core/src/regions';
import { BrokerOutcomeTier, DraftPlayer, YouthTargetPositionGroup } from '../../../core/src/types';
import { FORMATIONS } from '../../../engine/src/formations';
import { FormationName, TacticalStyle } from '../../../engine/src/types';
import { ArtAssetId, AssetLoader, drawTraitBadge } from '../AssetLoader';
import { getArchetypeTraitPool } from '../../../core/src/PlayerPool';

function drawCoverPropArt(
  ctx: CanvasRenderingContext2D,
  assetId: ArtAssetId,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 6,
  alpha = 1
): boolean {
  const img = AssetLoader.get(assetId);
  if (!img || typeof ctx.drawImage !== 'function') return false;
  const iw = img.naturalWidth || img.width || w;
  const ih = img.naturalHeight || img.height || h;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
  return true;
}
import { drawOldCoachAvatar, drawPlayerAvatar } from '../AvatarRenderer';
import { drawPlayerTraitStrip } from '../components/PlayerCardView';
import {
  drawBadge,
  drawBroadcastHeader,
  drawButton,
  drawFoilShimmer,
  drawMiniBar,
  drawNavRail,
  drawPrintCard,
  drawRoundRect,
  drawStamp,
  drawStatBar,
  drawStatMicro,
  drawText,
  drawWrappedText,
  fitText,
  fitTextWithShrink,
  FONT,
  formatFunds,
  getHalftonePattern,
  HitRegistry,
  NavRailTab,
  tierColor,
} from '../CanvasKit';
import { easeOutBack } from '../Motion';
import { SoundEngine } from '../SoundEngine';
import { THEME, VIEWPORT } from '../Theme';
import { TutorialAnchors } from '../TutorialOverlay';
import { drawIcon, IconName } from '../VectorIcons';

type PosFilter = 'ALL' | 'GK' | 'DEF' | 'MID' | 'ATT';
type LeaderboardTab = 'goals' | 'assists' | 'defense' | 'distance' | 'passes' | 'gk';
type SortMode = 'ca' | 'pa' | 'age' | 'goals' | 'distance';
export type RosterSubTab = 'roster' | 'academy' | 'market' | 'sinks';

const LB_TABS: Array<{ key: LeaderboardTab; labelKey: string }> = [
  { key: 'goals', labelKey: 'roster.lb.goals' },
  { key: 'assists', labelKey: 'roster.lb.assists' },
  { key: 'defense', labelKey: 'roster.lb.defense' },
  { key: 'distance', labelKey: 'roster.lb.distance' },
  { key: 'passes', labelKey: 'roster.lb.passes' },
  { key: 'gk', labelKey: 'roster.lb.gk' },
];

const BROKER_TIER_META: Record<BrokerOutcomeTier, { labelKey: string; bg: string; color: string }> = {
  superstar: { labelKey: 'roster.broker.superstar', bg: '#78350F', color: '#FDE047' },
  gem: { labelKey: 'roster.broker.gem', bg: '#4C1D95', color: '#E9D5FF' },
  solid: { labelKey: 'roster.broker.solid', bg: '#0C4A6E', color: '#7DD3FC' },
  bust: { labelKey: 'roster.broker.bust', bg: '#7F1D1D', color: '#FCA5A5' },
};

interface OfficeHotspotDef {
  tab: RosterSubTab;
  shortLabel: string;
  propTitle: string;
  u: number;
  v: number;
  uw: number;
  vh: number;
  beaconU: number;
  beaconV: number;
  tagU: number;
  tagV: number;
  accent: string;
}

const OFFICE_HOTSPOTS: OfficeHotspotDef[] = [
  {
    tab: 'roster',
    shortLabel: 'roster.zone.roster.short',
    propTitle: 'roster.zone.roster.title',
    u: 0.01,
    v: 0.30,
    uw: 0.27,
    vh: 0.60,
    beaconU: 0.155,
    beaconV: 0.56,
    tagU: 0.155,
    tagV: 0.25,
    accent: THEME.LIME,
  },
  {
    tab: 'market',
    shortLabel: 'roster.zone.market.short',
    propTitle: 'roster.zone.market.title',
    u: 0.28,
    v: 0.18,
    uw: 0.21,
    vh: 0.64,
    beaconU: 0.385,
    beaconV: 0.63,
    tagU: 0.385,
    tagV: 0.16,
    accent: THEME.BRASS,
  },
  {
    tab: 'academy',
    shortLabel: 'roster.zone.academy.short',
    propTitle: 'roster.zone.academy.title',
    u: 0.49,
    v: 0.42,
    uw: 0.20,
    vh: 0.44,
    beaconU: 0.585,
    beaconV: 0.59,
    tagU: 0.595,
    tagV: 0.36,
    accent: '#38BDF8',
  },
  {
    tab: 'sinks',
    shortLabel: 'roster.zone.sinks.short',
    propTitle: 'roster.zone.sinks.title',
    u: 0.70,
    v: 0.50,
    uw: 0.28,
    vh: 0.40,
    beaconU: 0.825,
    beaconV: 0.71,
    tagU: 0.825,
    tagV: 0.45,
    accent: THEME.VERMILION,
  },
];

export class ClubRosterScreen {
  private viewMode: 'overview' | 'detail' = 'overview';
  private subTab: RosterSubTab = 'roster';
  private filter: PosFilter = 'ALL';
  private lbTab: LeaderboardTab = 'goals';
  private rosterLeftMode: 'train' | 'leaderboard' = 'train';
  private sortMode: SortMode = 'ca';
  private page = 0;
  private academyPage = 0;
  private marketBuyPage = 0;
  private marketSellPage = 0;
  private marketShelfTab: 'shelf' | 'watch' = 'shelf';
  private marketTraitFilter = 'ALL';
  private brokerPosFilter: 'ALL' | 'ATT' | 'MID' | 'DEF' | 'GK' = 'ALL';
  private brokerStyleFilter: 'ALL' | 'tiki_taka' | 'gegenpress' | 'counter' | 'wing_play' | 'park_bus' = 'ALL';
  private devilTargetId: string | null = null;
  private flippedCards = new Set<string>();
  private flipAnims = new Map<string, { startMs: number; toFlipped: boolean }>();
  private scoutRevealAnims = new Map<string, number>();
  private brokerRevealStartMs = 0;
  private hereWeGoStamp: { playerName: string; until: number } | null = null;

  // 经理人办公室镜头推拉与横摇状态
  private cameraX = 0;
  private cameraFromX = 0;
  private cameraTargetX = 0;
  private cameraAnim = 1;
  private zoomProgress = 0; // 0 = 办公室全景, 1 = 推镜进入物件特写
  private zoomAnchorU = 0.5;
  private zoomAnchorV = 0.5;
  private animClock = 0;

  private getZoneIndex(tab: RosterSubTab): number {
    if (tab === 'roster') return 0;
    if (tab === 'market') return 1;
    if (tab === 'academy') return 2;
    return 3;
  }

  public openOverview(instant = false): void {
    this.viewMode = 'overview';
    if (instant) {
      this.zoomProgress = 0;
    }
  }

  public enterZone(tab: RosterSubTab): void {
    const spot = OFFICE_HOTSPOTS.find(s => s.tab === tab);
    if (spot) {
      this.zoomAnchorU = spot.beaconU;
      this.zoomAnchorV = spot.beaconV;
    }
    this.viewMode = 'detail';
    this.setSubTab(tab);
  }

  public handleEscape(): boolean {
    if (this.viewMode === 'detail') {
      this.viewMode = 'overview';
      SoundEngine.playClick();
      return true;
    }
    return false;
  }

  public update(dtSec: number): void {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    this.animClock += dt;
    const targetZoom = this.viewMode === 'detail' ? 1 : 0;
    if (this.zoomProgress !== targetZoom) {
      const speed = dt / 0.26;
      this.zoomProgress = targetZoom > this.zoomProgress
        ? Math.min(1, this.zoomProgress + speed)
        : Math.max(0, this.zoomProgress - speed);
    }
    if (this.cameraAnim < 1) {
      this.cameraAnim = Math.min(1, this.cameraAnim + dt / 0.28);
      const ease = 1 - Math.pow(1 - this.cameraAnim, 3);
      this.cameraX = this.cameraFromX + (this.cameraTargetX - this.cameraFromX) * ease;
    } else {
      this.cameraX = this.cameraTargetX;
    }
  }

  private getFlipScaleX(id: string): { scaleX: number; showBack: boolean } {
    const anim = this.flipAnims.get(id);
    if (!anim) return { scaleX: 1, showBack: this.flippedCards.has(id) };
    const t = Math.min(1, (performance.now() - anim.startMs) / 180);
    if (t >= 1) {
      this.flipAnims.delete(id);
      return { scaleX: 1, showBack: this.flippedCards.has(id) };
    }
    const scaleX = t < 0.5 ? Math.max(0.05, 1 - t * 2) : Math.max(0.05, (t - 0.5) * 2);
    const showBack = t < 0.5 ? !anim.toFlipped : anim.toFlipped;
    return { scaleX, showBack };
  }

  private toggleCardFlip(id: string): void {
    const toFlipped = !this.flippedCards.has(id);
    if (toFlipped) this.flippedCards.add(id);
    else this.flippedCards.delete(id);
    this.flipAnims.set(id, { startMs: performance.now(), toFlipped });
  }

  public setSubTab(tab: RosterSubTab): void {
    const targetIdx = this.getZoneIndex(tab);
    if (this.subTab !== tab) {
      this.cameraFromX = this.cameraX;
      this.cameraTargetX = targetIdx;
      this.cameraAnim = 0;
    } else {
      this.cameraX = targetIdx;
      this.cameraTargetX = targetIdx;
      this.cameraAnim = 1;
    }
    this.subTab = tab;
  }

  public getSubTab(): RosterSubTab {
    return this.subTab;
  }

  private getOverviewCoverRect(rect: { x: number; y: number; w: number; h: number }): { dx: number; dy: number; dw: number; dh: number; img: HTMLImageElement | null } {
    const img = AssetLoader.get('office_room_overview');
    const iw = img?.naturalWidth || img?.width || 1376;
    const ih = img?.naturalHeight || img?.height || 768;
    const scale = Math.max(rect.w / iw, rect.h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    return {
      dx: rect.x + (rect.w - dw) / 2,
      dy: rect.y + (rect.h - dh) / 2,
      dw,
      dh,
      img,
    };
  }

  private drawOfficeBackdrop(ctx: CanvasRenderingContext2D, stageRect: { x: number; y: number; w: number; h: number }): void {
    const zp = this.zoomProgress;
    const easeZ = 1 - Math.pow(1 - zp, 3);
    const { dx, dy, dw, dh, img } = this.getOverviewCoverRect(stageRect);

    ctx.save();
    if (img && typeof ctx.drawImage === 'function') {
      const zoomScale = 1 + 0.28 * easeZ;
      const ax = dx + this.zoomAnchorU * dw;
      const ay = dy + this.zoomAnchorV * dh;
      ctx.translate(ax, ay);
      ctx.scale(zoomScale, zoomScale);
      ctx.translate(-ax, -ay);
      ctx.drawImage(img, dx, dy, dw, dh);
    }
    ctx.restore();

    ctx.save();
    if (img) {
      const dimAlpha = 0.08 + 0.72 * easeZ;
      ctx.fillStyle = `rgba(8, 18, 14, ${dimAlpha.toFixed(3)})`;
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    } else {
      const parallaxX = -this.cameraX * 220;
      ctx.strokeStyle = 'rgba(216, 168, 66, 0.08)';
      ctx.lineWidth = 1.5;
      for (let i = -2; i < 16; i++) {
        const lx = VIEWPORT.left + ((i * 180 + parallaxX) % 2400);
        ctx.beginPath();
        ctx.moveTo(lx, 68);
        ctx.lineTo(lx, VIEWPORT.top + VIEWPORT.h - 18);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private renderOfficeOverview(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onStartSeasonFromRoster: () => void;
      onSeasonStarted?: () => void;
      onWinterClosed?: () => void;
      onSave: () => void;
      onToast?: (msg: string, color?: string) => void;
    },
    stageRect: { x: number; y: number; w: number; h: number },
    baseX: number,
    totalW: number,
    displayRoster: DraftPlayer[],
    pendingFaxCount: number,
    isSummer: boolean,
    isWinter: boolean,
    winState: { isOpen: boolean; label: string; roundsToNextWindow: number }
  ): void {
    const ya = league.getYouthAcademyState();
    const tm = league.getTransferMarketState();
    const needCount = Math.max(0, SEASON_SQUAD_SIZE - displayRoster.length);
    const { dx, dy, dw, dh } = this.getOverviewCoverRect(stageRect);

    const mapX = (u: number) => dx + u * dw;
    const mapY = (v: number) => dy + v * dh;

    // 4 个物理物件的常驻脉冲光环 + 免悬停便利贴浮签（完美兼顾移动端触控与桌面端）
    for (let i = 0; i < OFFICE_HOTSPOTS.length; i++) {
      const spot = OFFICE_HOTSPOTS[i];
      const hx = Math.max(baseX, mapX(spot.u));
      const hy = Math.max(72, mapY(spot.v));
      const hw = Math.min(baseX + totalW - hx, spot.uw * dw);
      const hh = Math.min(640 - hy, spot.vh * dh);
      const bx = Math.max(baseX + 36, Math.min(baseX + totalW - 36, mapX(spot.beaconU)));
      const by = Math.max(108, Math.min(620, mapY(spot.beaconV)));

      let statusText = '';
      let isUrgent = false;
      if (spot.tab === 'roster') {
        isUrgent = isSummer && needCount > 0;
        statusText = isUrgent ? t('roster.status.need_reg', { n: needCount }) : t('roster.status.squad_train', { cur: displayRoster.length, max: SEASON_SQUAD_SIZE });
      } else if (spot.tab === 'market') {
        isUrgent = pendingFaxCount > 0;
        statusText = isUrgent ? t('roster.status.pending_fax', { n: pendingFaxCount }) : t('roster.status.market_pool', { n: tm.marketPool.length });
      } else if (spot.tab === 'academy') {
        const expiring = ya.candidates.some(p => p.age >= 19);
        isUrgent = expiring;
        statusText = expiring ? t('roster.status.expiring_u19') : t('roster.status.vhs_count', { n: ya.candidates.length });
      } else {
        isUrgent = !!tm.pendingBrokerResult;
        statusText = isUrgent ? t('roster.status.call_pending') : winState.isOpen ? t('roster.status.lines_ready') : t('roster.status.lines_closed');
      }

      const tagW = 198;
      const tagH = 50;
      const cardX = Math.max(baseX + 6, Math.min(baseX + totalW - tagW - 6, Math.round(mapX(spot.tagU) - tagW / 2)));
      const cardY = Math.max(76, Math.min(580, Math.round(mapY(spot.tagV) - tagH / 2)));

      const hovered = hits.isHovered(hx, hy, hw, hh) || hits.isHovered(cardX, cardY, tagW, tagH);
      const haloCol = isUrgent ? THEME.VERMILION : spot.accent;
      const pulseSpeed = isUrgent ? 1.15 : 0.68;

      // 1. 桌面端悬停时的轻柔物件外框高亮提示
      if (hovered) {
        ctx.save();
        drawRoundRect(ctx, hx, hy, hw, hh, 10, 'rgba(253, 224, 71, 0.08)', THEME.GOLD_LIGHT, 2);
        ctx.restore();
      }

      // 2. 常驻双层脉冲引导光环（无需悬停即可直观看到 4 个可点击物件）
      ctx.save();
      for (let ring = 0; ring < 2; ring++) {
        const p = (this.animClock * pulseSpeed + i * 0.23 + ring * 0.5) % 1;
        const minR = hovered ? 18 : 14;
        const maxR = hovered ? 56 : 44;
        const r = minR + (maxR - minR) * p;
        const alpha = (hovered ? 0.85 : 0.65) * (1 - p);
        ctx.beginPath();
        ctx.arc(bx, by, r, 0, Math.PI * 2);
        ctx.strokeStyle = haloCol;
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.lineWidth = hovered ? 3.2 : 2.4;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(bx, by, hovered ? 14 : 11, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(10, 26, 20, 0.88)';
      ctx.fill();
      ctx.strokeStyle = haloCol;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx, by, hovered ? 5.5 : 4.2, 0, Math.PI * 2);
      ctx.fillStyle = haloCol;
      ctx.fill();
      ctx.restore();

      // 3. 便利贴到光环的细虚线引导线
      ctx.save();
      ctx.strokeStyle = hovered ? THEME.GOLD_LIGHT : 'rgba(244, 239, 228, 0.58)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(cardX + tagW / 2, cardY + tagH);
      ctx.lineTo(bx, by - 12);
      ctx.stroke();
      ctx.restore();

      // 4. 常驻 PITCH PRINT 手写便利贴浮签（移动端免悬停直接读取与点击）
      drawPrintCard(ctx, cardX, cardY, tagW, tagH, {
        paper: true,
        topBandColor: haloCol,
        topBandHeight: 5,
        radius: 6,
        shadowOffset: hovered ? 6 : 4,
        strokeColor: hovered ? THEME.GOLD_LIGHT : THEME.INK_LINE,
        lineWidth: hovered ? 2.4 : 2,
      });
      drawText(ctx, t(spot.propTitle), cardX + 10, cardY + 19, {
        size: 13,
        bold: true,
        color: THEME.PAPER_INK,
        rawSize: true,
      });
      const fStatus = fitTextWithShrink(ctx, statusText, Math.max(52, tagW - 82), 12, { minSize: 9, bold: isUrgent });
      drawText(ctx, fStatus.text, cardX + 10, cardY + 37, {
        size: fStatus.size,
        bold: isUrgent,
        color: isUrgent ? THEME.VERMILION : '#15803D',
        rawSize: true,
      });
      drawText(ctx, t('roster.click_enter'), cardX + tagW - 10, cardY + 37, {
        size: 12,
        bold: true,
        color: THEME.PAPER_MUTED,
        align: 'right',
        rawSize: true,
      });

      const openThisZone = () => {
        SoundEngine.playClick();
        this.enterZone(spot.tab);
      };
      hits.addTouchTarget(hx, hy, hw, hh, openThisZone);
      hits.addTouchTarget(cardX, cardY, tagW, tagH, openThisZone);
    }

    // 5. 底部胡桃木桌面状态栏：转会窗状态 + 快捷开赛/关窗按钮
    const barY = 652;
    const barH = 48;
    drawRoundRect(ctx, baseX + 4, barY + 4, totalW, barH, 8, THEME.HARD_SHADOW);
    drawRoundRect(ctx, baseX, barY, totalW, barH, 8, 'rgba(24, 17, 12, 0.94)', THEME.BRASS, 2);
    if (isSummer) {
      const ready = needCount === 0;
      drawText(
        ctx,
        ready
          ? t('roster.summer_ready', { cur: displayRoster.length, max: SEASON_SQUAD_SIZE })
          : t('roster.summer_need', { cur: displayRoster.length, max: SEASON_SQUAD_SIZE, need: needCount }),
        baseX + 16,
        barY + 24,
        { size: 13, bold: true, color: ready ? THEME.LIME : THEME.GOLD_LIGHT }
      );
      if (!ready) {
        drawButton(ctx, hits, baseX + totalW - 404, barY + 7, 214, 34, t('roster.btn_autofill_youth', { n: needCount }), () => {
          const res = league.signFreeAcademyFill(true);
          if (res.ok) {
            SoundEngine.playClick();
            actions.onSave();
            actions.onToast?.(t('roster.toast_autofill_ok', { added: res.added ?? 0 }), THEME.LIME);
          } else {
            actions.onToast?.(res.reason || t('roster.toast_autofill_fail'), THEME.RED_LIGHT);
          }
        }, { variant: 'primary', fontSize: 12.5, icon: 'sparkle' });
      }
      drawButton(
        ctx,
        hits,
        baseX + totalW - 182,
        barY + 7,
        172,
        34,
        ready ? t('roster.btn_register_start') : t('roster.btn_need_more', { n: needCount }),
        () => {
          const res = league.finishSummerWindowAndStartSeason();
          if (res.ok) {
            SoundEngine.playFanfare();
            actions.onSave();
            if (actions.onSeasonStarted) actions.onSeasonStarted();
            else actions.onStartSeasonFromRoster();
          } else {
            actions.onToast?.(res.reason || t('roster.toast_start_fail'), THEME.RED_LIGHT);
          }
        },
        { variant: ready ? 'gold' : 'ghost', disabled: !ready, fontSize: 12.5, icon: 'play' }
      );
    } else if (isWinter) {
      drawText(ctx, t('roster.winter_overview'), baseX + 16, barY + 24, {
        size: 13,
        bold: true,
        color: '#7DD3FC',
      });
      drawButton(ctx, hits, baseX + totalW - 198, barY + 7, 188, 34, t('roster.btn_close_winter'), () => {
        const res = league.closeWinterWindow();
        if (res.ok) {
          SoundEngine.playClick();
          actions.onSave();
          actions.onWinterClosed?.();
        } else {
          actions.onToast?.(res.reason || t('roster.toast_close_winter_fail'), THEME.RED_LIGHT);
        }
      }, { variant: 'gold', fontSize: 12.5, icon: 'play' });
    } else {
      const nextHint = winState.roundsToNextWindow > 0 ? t('roster.next_win_rounds', { n: winState.roundsToNextWindow }) : t('roster.next_win_summer');
      drawIcon(ctx, 'lock', baseX + 22, barY + 24, 14, '#FCA5A5');
      drawText(
        ctx,
        t('roster.locked_overview', { hint: nextHint }),
        baseX + 40,
        barY + 24,
        { size: 13, color: '#FECACA' }
      );
    }
  }

  private matchFilter(p: DraftPlayer): boolean {
    if (this.filter === 'ALL') return true;
    if (this.filter === 'GK') return p.role === 'GK';
    if (this.filter === 'DEF') return ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p.role);
    if (this.filter === 'MID') return ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.role);
    return ['LW', 'RW', 'ST'].includes(p.role);
  }

  private statColor(val: number): string {
    if (val >= 82) return THEME.GOLD_LIGHT;
    if (val >= 72) return THEME.GREEN;
    if (val >= 60) return '#38BDF8';
    return THEME.TX2;
  }

  private getLbValue(p: DraftPlayer, tab: LeaderboardTab): { score: number; text: string } {
    const s = p.seasonStats;
    const apps = Math.max(0, s.appearances ?? 0);
    if (tab === 'goals') return { score: s.goals ?? 0, text: t('roster.stat_goals', { n: s.goals ?? 0 }) };
    if (tab === 'assists') return { score: s.assists ?? 0, text: t('roster.stat_assists', { n: s.assists ?? 0 }) };
    if (tab === 'defense') {
      const def = (s.tackles ?? 0) + (s.interceptions ?? 0);
      return { score: def, text: t('roster.stat_def', { n: def }) };
    }
    if (tab === 'distance') {
      const avgKm = apps > 0 ? (s.distanceM ?? 0) / 1000 / apps : 0;
      return { score: avgKm, text: `${avgKm.toFixed(1)} km` };
    }
    if (tab === 'passes') {
      const avgPass = apps > 0 ? (s.passes ?? 0) / apps : 0;
      const pct = (s.passes ?? 0) > 0 ? Math.round(((s.passesSuccess ?? 0) / (s.passes ?? 1)) * 100) : 0;
      return { score: avgPass, text: `${avgPass.toFixed(1)} (${pct}%)` };
    }
    const gkScore = (s.saves ?? 0) * 10 + (s.cleanSheets ?? 0) * 15;
    return { score: gkScore, text: t('roster.stat_gk', { sv: s.saves ?? 0, cs: s.cleanSheets ?? 0 }) };
  }

  public render(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onBack: () => void;
      onNavigate?: (tab: NavRailTab) => void;
      activeRailTab?: NavRailTab;
      onStartSeasonFromRoster: () => void;
      onSeasonStarted?: () => void;
      onWinterClosed?: () => void;
      onInspectPlayer: (p: DraftPlayer, opts?: { scoutFog?: boolean; fogLevel?: 0 | 1 | 2; revealCount?: number }) => void;
      onSave: () => void;
      onToast?: (msg: string, color?: string) => void;
    }
  ): void {
    const st = league.getState();
    const club = league.getUserClub();
    const winState = league.getTransferWindowState();
    const isWindowOpen = winState.isOpen;
    const isSummer = st.phase === 'SUMMER_WINDOW';
    const isWinter = st.phase === 'WINTER_WINDOW';
    const isLocked = league.isSeasonInProgress();
    const rawRoster = league.getClubRoster();

    const activeSquadMap = new Map(club.squad.map(p => [p.id, p]));
    const displayRoster: DraftPlayer[] =
      rawRoster.length > 0
        ? rawRoster.map(rp => activeSquadMap.get(rp.id) ?? rp)
        : club.squad;

    const ya = league.getYouthAcademyState();
    const tm = league.getTransferMarketState();

    const hasRail = !!actions.onNavigate;
    const baseX = hasRail ? 96 : 16;
    const totalW = hasRail ? 1168 : 1248;
    const fullBleedRect = { x: VIEWPORT.left, y: VIEWPORT.top, w: VIEWPORT.w, h: VIEWPORT.h };
    this.drawOfficeBackdrop(ctx, fullBleedRect);

    const kickerMap: Record<RosterSubTab, string> = {
      roster: t('roster.kicker.roster'),
      market: t('roster.kicker.market'),
      academy: t('roster.kicker.academy'),
      sinks: t('roster.kicker.sinks'),
    };

    drawBroadcastHeader(ctx, hits, {
      kicker: this.viewMode === 'overview' ? t('roster.kicker.overview') : kickerMap[this.subTab],
      title: t('roster.header_title', { club: getClubDisplayName(club) }),
      club,
      badge: t('roster.header_badge', { label: winState.label, cur: displayRoster.length, max: SEASON_SQUAD_SIZE }),
      metaPoints: st.metaPointsTotal,
      clubFunds: league.getClubFunds(),
      showSoundToggle: true,
      transparentBg: true,
      rightAction: hasRail || isSummer || isWinter ? undefined : { label: t('common.back'), variant: 'ghost', onClick: actions.onBack },
    });

    if (hasRail && actions.onNavigate) {
      drawNavRail(ctx, hits, actions.activeRailTab ?? 'transfer_hub', actions.onNavigate);
    }

    const pendingFaxCount = league.getPendingPoachOffers().length + tm.listings.reduce((s, l) => s + l.offers.length, 0);

    // ==================== 全景拟物总览模式：4 物件脉冲光环 + 常驻浮签（移动端免悬停友好） ====================
    if (this.viewMode === 'overview') {
      if (isSummer || isWinter) {
        TutorialAnchors.set('transfer_hub', { x: baseX, y: 84, w: totalW, h: 120, prefer: 'bottom' });
      }
      this.renderOfficeOverview(
        ctx,
        hits,
        league,
        actions,
        fullBleedRect,
        baseX,
        totalW,
        displayRoster,
        pendingFaxCount,
        isSummer,
        isWinter,
        winState
      );
      return;
    }

    // ==================== 物件特写操作台顶部栏：退回全景 + 4 区域快捷直切 (y: 74..106) ====================
    const backOverviewW = 132;
    drawButton(ctx, hits, baseX, 74, backOverviewW, 32, t('roster.btn_back_office'), () => {
      this.openOverview(false);
    }, { variant: 'gold', fontSize: 12.5, icon: 'home' });
    hits.addTouchTarget(baseX, 70, backOverviewW, 44, () => {
      SoundEngine.playClick();
      this.openOverview(false);
    });

    const subTabs: Array<[RosterSubTab, string]> = [
      ['roster', t('roster.tab.roster', { n: displayRoster.length })],
      ['market', pendingFaxCount > 0 ? t('roster.tab.market_fax', { n: pendingFaxCount }) : t('roster.tab.market', { n: tm.marketPool.length })],
      ['academy', t('roster.tab.academy', { n: ya.candidates.length })],
      ['sinks', tm.pendingBrokerResult ? t('roster.tab.sinks_call') : t('roster.tab.sinks')],
    ];
    const tabsStartX = baseX + backOverviewW + 10;
    const tabsAvailW = totalW - backOverviewW - 10;
    if (isSummer || isWinter) {
      TutorialAnchors.set('transfer_hub', { x: baseX, y: 70, w: totalW, h: 40, prefer: 'bottom' });
    }
    const tabW = Math.floor((tabsAvailW - 24) / 4);
    subTabs.forEach(([tk, tl], ti) => {
      const tx = tabsStartX + ti * (tabW + 8);
      const isHighlight = (tk === 'sinks' && !!tm.pendingBrokerResult && this.subTab !== 'sinks') || (tk === 'market' && pendingFaxCount > 0 && this.subTab !== 'market');
      drawButton(ctx, hits, tx, 74, tabW, 32, tl, () => {
        SoundEngine.playClick();
        league.markTutorialStep('transfer_hub');
        this.enterZone(tk);
      }, {
        active: this.subTab === tk,
        variant: isHighlight ? 'gold' : 'ghost',
        fontSize: 12.5,
      });
      hits.addTouchTarget(tx, 70, tabW, 44, () => {
        SoundEngine.playClick();
        this.enterZone(tk);
      });
    });

    // ==================== 转会窗状态与快捷操作横幅 (y: 112..156) ====================
    const bannerY = 112;
    const bannerH = 44;
    if (isSummer) {
      const needCount = Math.max(0, SEASON_SQUAD_SIZE - displayRoster.length);
      const ready = needCount === 0;
      drawPrintCard(ctx, baseX, bannerY, totalW, bannerH, {
        paper: false,
        topBandColor: ready ? THEME.LIME : THEME.BRASS,
        radius: 8,
        shadowOffset: 3,
      });
      const bannerMaxW = ready ? totalW - 216 : totalW - 432;
      const bannerMsg = ready
        ? t('roster.summer_banner_ready', { cur: displayRoster.length, max: SEASON_SQUAD_SIZE })
        : t('roster.summer_banner_need', { cur: displayRoster.length, max: SEASON_SQUAD_SIZE, need: needCount });
      drawWrappedText(ctx, bannerMsg, baseX + 16, bannerY + 14, bannerMaxW, 17, {
        size: 13,
        bold: true,
        color: ready ? THEME.LIME : THEME.GOLD_LIGHT,
        maxLines: 2,
      });
      if (!ready) {
        drawButton(ctx, hits, baseX + totalW - 404, bannerY + 5, 214, 34, t('roster.btn_autofill_youth', { n: needCount }), () => {
          const res = league.signFreeAcademyFill(true);
          if (res.ok) {
            SoundEngine.playClick();
            actions.onSave();
            actions.onToast?.(t('roster.toast_autofill_ok', { added: res.added ?? 0 }), THEME.LIME);
          } else {
            actions.onToast?.(res.reason || t('roster.toast_autofill_fail'), THEME.RED_LIGHT);
          }
        }, { variant: 'primary', fontSize: 12.5, icon: 'sparkle' });
      }
      drawButton(
        ctx,
        hits,
        baseX + totalW - 182,
        bannerY + 5,
        172,
        34,
        ready ? t('roster.btn_register_start') : t('roster.btn_need_more', { n: needCount }),
        () => {
          const res = league.finishSummerWindowAndStartSeason();
          if (res.ok) {
            SoundEngine.playFanfare();
            actions.onSave();
            if (actions.onSeasonStarted) actions.onSeasonStarted();
            else actions.onStartSeasonFromRoster();
          } else {
            actions.onToast?.(res.reason || t('roster.toast_start_fail'), THEME.RED_LIGHT);
          }
        },
        { variant: ready ? 'gold' : 'ghost', disabled: !ready, fontSize: 12.5, icon: 'play' }
      );
    } else if (isWinter) {
      drawPrintCard(ctx, baseX, bannerY, totalW, bannerH, {
        paper: false,
        topBandColor: THEME.COBALT,
        radius: 8,
        shadowOffset: 3,
      });
      drawWrappedText(
        ctx,
        t('roster.winter_banner'),
        baseX + 16,
        bannerY + 14,
        totalW - 228,
        17,
        { size: 13, bold: true, color: '#7DD3FC', maxLines: 2 }
      );
      drawButton(ctx, hits, baseX + totalW - 198, bannerY + 5, 188, 34, t('roster.btn_close_winter'), () => {
        const res = league.closeWinterWindow();
        if (res.ok) {
          SoundEngine.playClick();
          actions.onSave();
          actions.onWinterClosed?.();
        } else {
          actions.onToast?.(res.reason || t('roster.toast_close_winter_fail'), THEME.RED_LIGHT);
        }
      }, { variant: 'gold', fontSize: 12.5, icon: 'play' });
    } else {
      drawPrintCard(ctx, baseX, bannerY, totalW, bannerH, {
        paper: false,
        topBandColor: THEME.VERMILION,
        radius: 8,
        shadowOffset: 3,
      });
      drawIcon(ctx, 'lock', baseX + 22, bannerY + 22, 14, '#FCA5A5');
      const nextHint = winState.roundsToNextWindow > 0 ? t('roster.next_win_rounds', { n: winState.roundsToNextWindow }) : t('roster.next_win_summer');
      drawWrappedText(
        ctx,
        t('roster.locked_banner', { hint: nextHint }),
        baseX + 40,
        bannerY + 14,
        totalW - 56,
        17,
        { size: 13, color: '#FECACA', maxLines: 2 }
      );
    }

    const panelY = 162;
    const panelH = 542;

    // 推拉摇移镜头感转场：切区时微拉远(0.96) + 水平摇移 + 推进定焦(1.0)
    const camT = this.cameraAnim;
    const zoom = camT < 1 ? 1 - 0.04 * Math.sin(Math.PI * camT) : 1;
    const targetIdx = this.getZoneIndex(this.subTab);
    const panOffset = (targetIdx - this.cameraX) * (totalW * 0.45);
    const cxView = baseX + totalW / 2;
    const cyView = panelY + panelH / 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(baseX - 8, panelY - 6, totalW + 16, panelH + 14);
    ctx.clip();
    if (camT < 1) {
      ctx.translate(cxView + panOffset, cyView);
      ctx.scale(zoom, zoom);
      ctx.translate(-cxView, -cyView);
      ctx.globalAlpha = 0.72 + 0.28 * camT;
    }

    if (this.subTab === 'academy') {
      this.renderYouthAcademyTab(ctx, hits, league, actions, baseX, totalW, panelY, panelH, isWindowOpen);
    } else if (this.subTab === 'market') {
      this.renderTransferMarketTab(ctx, hits, league, actions, baseX, totalW, panelY, panelH, isWindowOpen);
    } else if (this.subTab === 'sinks') {
      this.renderBrokerAndTrainingTab(ctx, hits, league, actions, baseX, totalW, panelY, panelH, isWindowOpen);
    } else {
      this.renderRosterWallTab(ctx, hits, league, actions, baseX, totalW, panelY, panelH, displayRoster, isLocked, isWindowOpen);
    }
    ctx.restore();

    const activeNeg = league.getTransferMarketState().activeNegotiation;
    if (activeNeg && activeNeg.status === 'open') {
      this.renderNegotiationModal(ctx, hits, league, actions);
    }
  }

  private renderRosterWallTab(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onInspectPlayer: (p: DraftPlayer) => void;
      onSave: () => void;
      onToast?: (msg: string, color?: string) => void;
    },
    baseX: number,
    totalW: number,
    panelY: number,
    panelH: number,
    displayRoster: DraftPlayer[],
    isLocked: boolean,
    isWindowOpen = false
  ): void {
    const club = league.getUserClub();
    const funds = league.getClubFunds();
    const tm = league.getTransferMarketState();
    const selectedSet = new Set(club.squad.map(p => p.id));
    const lbW = 344;
    const wallX = baseX + lbW + 12;
    const wallW = totalW - lbW - 12;

    // 左栏：金属夹「训练计划夹板」⇄「队内数据榜」
    drawPrintCard(ctx, baseX, panelY, lbW, panelH, { paper: false, topBandColor: THEME.BRASS, radius: 10 });
    // 顶部金属板夹装饰
    drawRoundRect(ctx, baseX + lbW / 2 - 42, panelY - 4, 84, 14, 4, '#64748B', THEME.INK_LINE, 1.5);
    drawRoundRect(ctx, baseX + lbW / 2 - 18, panelY - 1, 36, 6, 3, '#CBD5E1');

    const switchW = Math.floor((lbW - 32) / 2);
    drawButton(ctx, hits, baseX + 12, panelY + 18, switchW, 30, t('roster.btn_training_board'), () => {
      SoundEngine.playClick();
      this.rosterLeftMode = 'train';
    }, { active: this.rosterLeftMode === 'train', variant: this.rosterLeftMode === 'train' ? 'primary' : 'ghost', fontSize: 12.5 });
    drawButton(ctx, hits, baseX + 20 + switchW, panelY + 18, switchW, 30, t('roster.btn_club_leaders'), () => {
      SoundEngine.playClick();
      this.rosterLeftMode = 'leaderboard';
    }, { active: this.rosterLeftMode === 'leaderboard', variant: this.rosterLeftMode === 'leaderboard' ? 'gold' : 'ghost', fontSize: 12.5 });

    if (this.rosterLeftMode === 'train') {
      const quota = league.getClubTrainQuota();
      const devilCost = league.getDevilTrainCost();
      drawText(ctx, t('roster.train_title', { used: quota.used, max: quota.max }), baseX + 16, panelY + 66, { size: 13.5, bold: true, color: THEME.LIME });
      drawText(ctx, t('roster.train_sub', { cost: formatFunds(quota.cost) }), baseX + 16, panelY + 86, { size: 11.5, color: THEME.TX2 });

      const trainPool = [...displayRoster].sort((a, b) => (b.pa ?? b.ca) - (a.pa ?? a.ca) || b.ca - a.ca).slice(0, 6);
      if (!this.devilTargetId || !trainPool.some(p => p.id === this.devilTargetId)) {
        this.devilTargetId = trainPool[0]?.id ?? null;
      }
      trainPool.forEach((p, ti) => {
        const ty = panelY + 102 + ti * 46;
        const isSel = this.devilTargetId === p.id;
        drawRoundRect(ctx, baseX + 12, ty, lbW - 24, 40, 6, isSel ? THEME.BG_PITCH_ALT : THEME.BG_CARD_DARK, isSel ? THEME.LIME : THEME.INK_LINE, isSel ? 2 : 1.3);
        drawBadge(ctx, baseX + 20, ty + 10, 34, 20, p.role, tierColor(p.tier));
        drawText(ctx, fitText(ctx, `${getPlayerDisplayName(p)} (${t('player.age_val', { age: p.age })})`, lbW - 150, 12.5, true), baseX + 60, ty + 20, { size: 12.5, bold: true, color: THEME.TX1 });
        drawText(ctx, `${p.ca}/${p.pa ?? p.ca}`, baseX + lbW - 22, ty + 20, { size: 12, bold: true, color: THEME.GOLD_LIGHT, align: 'right', mono: true });
        hits.addTouchTarget(baseX + 12, ty, lbW - 24, 40, () => {
          SoundEngine.playClick();
          this.devilTargetId = p.id;
        });
      });

      const targetP = displayRoster.find(r => r.id === this.devilTargetId);
      const canClubTrain = !!targetP && quota.used < quota.max && funds >= quota.cost;
      const focuses: Array<['attack' | 'playmake' | 'defense' | 'fitness', string]> = [
        ['attack', t('roster.drill.attack')],
        ['playmake', t('roster.drill.playmake')],
        ['defense', t('roster.drill.defense')],
        ['fitness', t('roster.drill.fitness')],
      ];
      const fbW = Math.floor((lbW - 36) / 4);
      focuses.forEach(([fk, fl], fi) => {
        drawButton(ctx, hits, baseX + 12 + fi * (fbW + 4), panelY + 388, fbW, 38, `${fl}+2`, () => {
          if (!targetP) return;
          const res = league.trainPlayer(targetP.id, fk);
          if (res.ok) {
            SoundEngine.playBreakthrough();
            actions.onSave();
            const extra = res.promotedTrait ? t('roster.toast_trait_gold', { trait: tTrait(res.promotedTrait) }) : res.awakenedTrait ? t('roster.toast_trait_silver', { trait: tTrait(res.awakenedTrait) }) : '';
            actions.onToast?.(`${getPlayerDisplayName(targetP)} ${res.gainedText} (CA ${res.oldCA}→${res.newCA})${extra}`, THEME.LIME);
          } else {
            actions.onToast?.(res.reason || t('roster.toast_train_fail'), THEME.RED_LIGHT);
          }
        }, { variant: canClubTrain ? 'primary' : 'ghost', disabled: !canClubTrain, fontSize: 12 });
      });

      // Step 4: 定向特质特训（银标升金+ / 空槽学原型池银标，上限 2 常规槽）
      if (targetP) {
        const tGold = targetP.goldTraits ?? [];
        const tSilver = targetP.silverTraits ?? [];
        const upgradeTrait = tSilver[0];
        const canLearn = tGold.length + tSilver.length < 2;
        const learnPool = getArchetypeTraitPool(targetP.role).filter(trId => !tGold.includes(trId) && !tSilver.includes(trId));
        const learnTrait = canLearn ? learnPool[0] : undefined;
        const drillY = panelY + 536;
        if (upgradeTrait || learnTrait) {
          const isUpg = !!upgradeTrait;
          const traitId = upgradeTrait ?? learnTrait!;
          const tCost = isUpg ? Math.round(quota.cost * 1.5) : quota.cost;
          const canTraitDrill = quota.used < quota.max && funds >= tCost;
          const rawBtnLbl = isUpg
            ? t('roster.trait_train_upgrade', { trait: tTrait(traitId), cost: formatFunds(tCost) })
            : t('roster.trait_train_learn', { trait: tTrait(traitId), cost: formatFunds(tCost) });
          const btnLbl = `    ${rawBtnLbl}`;
          drawButton(ctx, hits, baseX + 12, drillY, lbW - 24, 34, btnLbl, () => {
            const res = league.trainPlayerTrait(targetP.id, traitId);
            if (res.ok) {
              SoundEngine.playBreakthrough();
              actions.onSave();
              actions.onToast?.(`${getPlayerDisplayName(targetP)} ${tTrait(traitId)}${res.mode === 'upgrade' ? '+' : ''}`, THEME.GOLD_LIGHT);
            } else {
              actions.onToast?.(res.reason || t('roster.toast_train_fail'), THEME.RED_LIGHT);
            }
          }, { variant: canTraitDrill ? 'gold' : 'ghost', disabled: !canTraitDrill, fontSize: 11.5 });
          drawTraitBadge(ctx, traitId, isUpg ? 'gold' : 'silver', baseX + 24, drillY + 17, 18);
        } else {
          drawText(ctx, t('roster.trait_train_full'), baseX + lbW / 2, drillY + 16, { size: 11.5, color: THEME.TX2, align: 'center' });
        }
      }

      drawRoundRect(ctx, baseX + 12, panelY + 438, lbW - 24, 92, 6, THEME.BG_DEEP, THEME.VERMILION, 1.5);
      drawText(ctx, t('roster.devil_title', { used: tm.privateTrainCount }), baseX + 22, panelY + 458, { size: 12.5, bold: true, color: '#FCA5A5' });
      const trainDisabled = !isWindowOpen || !targetP || funds < devilCost || tm.privateTrainCount >= 2;
      drawButton(
        ctx,
        hits,
        baseX + 20,
        panelY + 476,
        lbW - 40,
        42,
        !isWindowOpen
          ? t('roster.devil_closed', { cost: formatFunds(devilCost) })
          : tm.privateTrainCount >= 2
          ? t('roster.devil_maxed')
          : targetP
          ? t('roster.devil_btn', { name: getPlayerDisplayName(targetP), cost: formatFunds(devilCost) })
          : t('roster.devil_pick'),
        () => {
          if (!targetP) return;
          const res = league.privateDevilTraining(targetP.id);
          if (res.ok) {
            SoundEngine.playBreakthrough();
            actions.onSave();
            actions.onToast?.(res.note || t('roster.toast_devil_ok', { name: getPlayerDisplayName(targetP) }), res.paBreak ? THEME.GOLD_LIGHT : THEME.GREEN);
          } else {
            actions.onToast?.(res.reason || t('roster.toast_train_fail'), THEME.RED_LIGHT);
          }
        },
        { variant: !trainDisabled ? 'gold' : 'ghost', disabled: trainDisabled, fontSize: 12 }
      );
    } else {
      const lbTabW = Math.floor((lbW - 32) / 3);
      LB_TABS.forEach((tab, ti) => {
        const col = ti % 3;
        const row = Math.floor(ti / 3);
        const bx = baseX + 12 + col * (lbTabW + 4);
        const by = panelY + 58 + row * 30;
        drawButton(ctx, hits, bx, by, lbTabW, 26, t(tab.labelKey), () => {
          this.lbTab = tab.key;
        }, { active: this.lbTab === tab.key, fontSize: 12 });
        hits.addTouchTarget(bx, by, lbTabW, 30, () => {
          this.lbTab = tab.key;
        });
      });

      const lbPool = (this.lbTab === 'gk' ? displayRoster.filter(p => p.role === 'GK') : displayRoster)
        .map(p => ({ p, val: this.getLbValue(p, this.lbTab) }))
        .sort((a, b) => (b.val.score !== a.val.score ? b.val.score - a.val.score : b.p.ca - a.p.ca));

      const listStartY = panelY + 122;
      const maxLbRows = 8;
      const lbRowStep = 50;
      const lbRowH = 46;
      lbPool.slice(0, maxLbRows).forEach((entry, idx) => {
        const { p, val } = entry;
        const ry = listStartY + idx * lbRowStep;
        if (ry + lbRowH - 2 > panelY + panelH - 6) return;
        const rankCol = idx === 0 ? THEME.BRASS : idx === 1 ? '#CBD5E1' : idx === 2 ? '#D97706' : THEME.TX3;

        drawRoundRect(
          ctx,
          baseX + 12,
          ry,
          lbW - 24,
          lbRowH,
          6,
          idx === 0 ? 'rgba(216, 168, 66, 0.14)' : THEME.BG_CARD_DARK,
          idx === 0 ? THEME.BRASS : THEME.INK_LINE,
          idx === 0 ? 1.8 : 1.5
        );
        drawText(ctx, `${idx + 1}`, baseX + 24, ry + lbRowH / 2, { size: 15, bold: true, color: rankCol, align: 'center', mono: true });
        drawBadge(ctx, baseX + 38, ry + (lbRowH - 20) / 2, 36, 20, p.role, tierColor(p.tier));
        drawText(ctx, fitText(ctx, getPlayerDisplayName(p), lbW - 172, 14.5, true, true), baseX + 80, ry + 15, { size: 14.5, bold: true, color: THEME.TX1 });
        drawText(ctx, `${t('player.age_val', { age: p.age })} · ${p.ca}/${p.pa ?? p.ca}`, baseX + 80, ry + 34, { size: 12, color: THEME.TX2, mono: true });
        drawText(ctx, val.text, baseX + lbW - 18, ry + lbRowH / 2, {
          size: 14,
          bold: true,
          color: idx < 3 ? rankCol : THEME.LIME,
          align: 'right',
          mono: true,
        });
        hits.addTouchTarget(baseX + 12, ry, lbW - 24, lbRowH, () => {
          SoundEngine.playClick();
          actions.onInspectPlayer(p);
        });
      });
    }

    // 右栏：2×3 暖纸舒展大卡墙 (6 张/页)
    drawPrintCard(ctx, wallX, panelY, wallW, panelH, { paper: false, radius: 10 });

    const filters: Array<[PosFilter, string]> = [
      ['ALL', t('tactics.filter_all', { n: displayRoster.length })],
      ['GK', t('tactics.filter_gk')],
      ['DEF', t('tactics.filter_def')],
      ['MID', t('tactics.filter_mid')],
      ['ATT', t('tactics.filter_att')],
    ];
    filters.forEach(([fk, fl], fi) => {
      const fx = wallX + 12 + fi * 62;
      const active = this.filter === fk;
      const hov = hits.isHovered(fx, panelY + 8, 58, 28);
      if (active) {
        drawRoundRect(ctx, fx, panelY + 8, 58, 28, 6, THEME.LIME, THEME.INK_LINE, 1.8);
      } else {
        drawRoundRect(ctx, fx, panelY + 8, 58, 28, 6, THEME.BG_CARD_DARK, THEME.INK_LINE, 1.2);
      }
      drawText(ctx, fl, fx + 29, panelY + 22, {
        size: 12.5,
        bold: active || hov,
        color: active ? THEME.PAPER_INK : hov ? '#FFFFFF' : THEME.TX2,
        align: 'center',
      });
      hits.addTouchTarget(fx, panelY + 4, 58, 44, () => {
        this.filter = fk;
        this.page = 0;
      });
    });

    const sorts: Array<[SortMode, string]> = [
      ['ca', 'CA'],
      ['pa', 'PA'],
      ['age', t('roster.sort.age')],
      ['goals', t('roster.sort.goals')],
      ['distance', t('roster.sort.distance')],
    ];
    sorts.forEach(([sk, sl], si) => {
      const sx = wallX + 332 + si * 50;
      const active = this.sortMode === sk;
      const hov = hits.isHovered(sx, panelY + 8, 46, 28);
      drawText(ctx, sl, sx + 23, panelY + 22, {
        size: 12.5,
        bold: active || hov,
        color: active ? THEME.LIME : hov ? '#FFFFFF' : THEME.TX2,
        align: 'center',
      });
      if (active) {
        ctx.fillStyle = THEME.LIME;
        ctx.fillRect(sx + 8, panelY + 34, 30, 3);
      }
      hits.addTouchTarget(sx, panelY + 4, 46, 44, () => {
        this.sortMode = sk;
        this.page = 0;
      });
    });

    drawText(
      ctx,
      t('roster.card_hint'),
      wallX + wallW - 14,
      panelY + 22,
      { size: 12, color: THEME.TX2, align: 'right' }
    );

    // 助教阵容分析与引援提示模块
    const advice = this.buildAssistantAdvice(displayRoster, club.formation);
    const advY = panelY + 42;
    const advH = 54;
    drawRoundRect(ctx, wallX + 12, advY, wallW - 24, advH, 8, THEME.BG_DEEP, THEME.INK_LINE, 1.8);
    drawOldCoachAvatar(ctx, wallX + 17, advY + 7, 38, 40, { radius: 19, showFrame: true });
    drawBadge(ctx, wallX + 64, advY + 7, 94, 18, t('roster.assistant_badge'), THEME.VERMILION, THEME.PAPER_CREAM);
    drawText(ctx, fitText(ctx, advice.line1, wallW - 182, 12.5, true), wallX + 164, advY + 16, { size: 12.5, bold: true, color: THEME.BRASS });
    drawText(ctx, fitText(ctx, advice.line2, wallW - 84, 12.5), wallX + 64, advY + 38, { size: 12.5, color: THEME.TX1 });

    const filtered = [...displayRoster]
      .filter(p => this.matchFilter(p))
      .sort((a, b) => {
        if (this.sortMode === 'pa') return (b.pa ?? b.ca) - (a.pa ?? a.ca) || b.ca - a.ca;
        if (this.sortMode === 'age') return a.age - b.age || b.ca - a.ca;
        if (this.sortMode === 'goals') return (b.seasonStats.goals ?? 0) - (a.seasonStats.goals ?? 0) || b.ca - a.ca;
        if (this.sortMode === 'distance') {
          const da = a.seasonStats.appearances ? (a.seasonStats.distanceM ?? 0) / a.seasonStats.appearances : 0;
          const db = b.seasonStats.appearances ? (b.seasonStats.distanceM ?? 0) / b.seasonStats.appearances : 0;
          return db - da || b.ca - a.ca;
        }
        return b.ca - a.ca;
      });

    const cols = 2;
    const pageSize = 6;
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    if (this.page >= totalPages) this.page = totalPages - 1;
    const visible = filtered.slice(this.page * pageSize, (this.page + 1) * pageSize);
    const gap = 14;
    const cw = Math.floor((wallW - 24 - gap * (cols - 1)) / cols);
    const ch = 128;
    const rowStep = 134;

    visible.forEach((p, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const px = wallX + 12 + col * (cw + gap);
      const py = panelY + 102 + row * rowStep;
      const isSel = selectedSet.has(p.id);
      const isSuspended = (p.suspendedRounds ?? 0) > 0;
      const paVal = p.pa ?? p.ca;
      const { scaleX, showBack } = this.getFlipScaleX(p.id);

      ctx.save();
      if (scaleX < 0.999) {
        const cx = px + cw / 2;
        ctx.translate(cx, 0);
        ctx.scale(scaleX, 1);
        ctx.translate(-cx, 0);
      }

      const topBand = isSuspended ? THEME.VERMILION : p.tier === 'S' ? THEME.BRASS : isSel ? THEME.LIME : tierColor(p.tier);
      drawPrintCard(ctx, px, py, cw, ch, {
        paper: true,
        topBandColor: topBand,
        radius: 8,
        shadowOffset: 4,
      });

      const ht = getHalftonePattern(ctx, false);
      if (ht) {
        ctx.save();
        ctx.fillStyle = ht;
        ctx.globalAlpha = 0.08;
        ctx.fillRect(px + 3, py + 8, cw - 6, ch - 12);
        ctx.restore();
      }

      // 右上角卷角折耳提示（>= 44×44 热区）
      ctx.save();
      ctx.fillStyle = THEME.PAPER_WARM;
      ctx.beginPath();
      ctx.moveTo(px + cw - 24, py + 2);
      ctx.lineTo(px + cw - 2, py + 2);
      ctx.lineTo(px + cw - 2, py + 24);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = THEME.INK_LINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px + cw - 24, py + 2);
      ctx.lineTo(px + cw - 24, py + 24);
      ctx.lineTo(px + cw - 2, py + 24);
      ctx.stroke();
      ctx.restore();

      const listedEntry = tm.listings.find(l => l.playerId === p.id);
      const isWindowListed = (tm.windowListedIds ?? []).includes(p.id) || !!listedEntry;
      const pDispName = getPlayerDisplayName(p);
      if (showBack) {
        drawBadge(ctx, px + 10, py + 12, 42, 18, p.role, THEME.INK_LINE, THEME.PAPER_CREAM);
        drawText(ctx, fitText(ctx, t('roster.back_title', { name: pDispName }), cw - 88, 13, true), px + 58, py + 21, { size: 13, bold: true, color: THEME.PAPER_INK });
        const secText = p.secondaryRoles && p.secondaryRoles.length > 0 ? p.secondaryRoles.join(' / ') : t('roster.sec_none');
        drawText(ctx, t('roster.back_sec_val', { sec: secText, val: formatFunds(p.marketValue ?? p.cost) }), px + 10, py + 44, {
          size: 12,
          bold: true,
          color: THEME.PAPER_MUTED,
        });
        const traitsTxt = p.traits && p.traits.length > 0 ? p.traits.map(tr => tTrait(tr)).join(' · ') : t('roster.traits_none');
        drawWrappedText(ctx, t('roster.back_traits', { traits: traitsTxt }), px + 10, py + 62, cw - 20, 16, {
          size: 12,
          color: THEME.PAPER_INK,
          maxLines: 2,
        });
        const isNewLock = p.joinedSeason !== undefined && p.joinedSeason === league.getState().seasonNumber;
        const isLoan = !!p.isLoanedIn;
        const listBtnText = isLoan
          ? t('roster.loan_buyout_btn', { amt: formatFunds(p.loanBuyoutFee ?? Math.round((p.marketValue ?? p.cost) * 1.05)) })
          : isNewLock
          ? t('roster.new_signing_lock')
          : listedEntry
          ? (listedEntry.offers.length > 0 ? t('roster.list_offers', { n: listedEntry.offers.length }) : t('roster.list_unsold'))
          : isWindowListed
          ? t('roster.list_done')
          : isWindowOpen
          ? t('roster.list_sell')
          : t('roster.list_locked');
        drawButton(ctx, hits, px + 10, py + ch - 38, 72, 30, p.isStarred ? t('roster.btn_starred') : t('roster.btn_star'), () => {
          const next = league.toggleStarPlayer(p.id);
          actions.onSave();
          actions.onToast?.(next ? t('roster.toast_starred', { name: pDispName }) : t('roster.toast_unstarred', { name: pDispName }), next ? THEME.BRASS : THEME.TX2);
        }, { variant: p.isStarred ? 'gold' : 'ghost', fontSize: 11.5 });
        drawButton(ctx, hits, px + 88, py + ch - 38, 86, 30, listBtnText, () => {
          if (isLoan) {
            const res = league.buyoutLoanedPlayer(p.id);
            if (res.ok) {
              SoundEngine.playGoalCheer();
              actions.onSave();
              actions.onToast?.(res.message || '', THEME.GREEN);
            } else {
              actions.onToast?.(res.reason || '', THEME.RED_LIGHT);
            }
            return;
          }
          const res = league.listPlayerForAuction(p.id);
          if (res.ok) {
            const cnt = res.listing?.offers.length ?? 0;
            SoundEngine.playClick();
            actions.onSave();
            actions.onToast?.(
              cnt > 0
                ? t('roster.toast_listed_offers', { name: pDispName, n: cnt })
                : t('roster.toast_listed_unsold', { name: pDispName }),
              cnt > 0 ? '#38BDF8' : THEME.TX2
            );
          } else {
            actions.onToast?.(res.reason || t('roster.toast_list_fail'), THEME.RED_LIGHT);
          }
        }, { variant: isLoan ? 'green' : (isWindowListed || isNewLock) ? 'ghost' : 'gold', disabled: isLoan ? false : (!isWindowOpen || isWindowListed || isNewLock), fontSize: 11 });
        drawButton(ctx, hits, px + 180, py + ch - 38, cw - 190, 30, t('roster.btn_details'), () => {
          SoundEngine.playClick();
          actions.onInspectPlayer(p);
        }, { variant: 'primary', fontSize: 11.5 });
      } else {
        const isNewLockFront = p.joinedSeason !== undefined && p.joinedSeason === league.getState().seasonNumber;
        drawPlayerAvatar(ctx, px + 10, py + 10, 50, 62, p, club, { radius: 6 });
        drawBadge(ctx, px + 68, py + 10, 22, 18, p.tier, tierColor(p.tier));
        drawBadge(ctx, px + 94, py + 10, 34, 18, p.role, THEME.INK_LINE, THEME.PAPER_CREAM);
        drawBadge(ctx, px + 132, py + 10, 42, 18, t('player.age_val', { age: p.age }), THEME.PAPER_WARM, THEME.PAPER_INK);
        if (p.isLoanedIn) {
          drawBadge(ctx, px + 178, py + 10, 40, 18, t('roster.loan_badge'), THEME.COBALT, THEME.PAPER_CREAM);
        } else if (isNewLockFront) {
          drawBadge(ctx, px + 178, py + 10, 46, 18, t('roster.new_signing_lock'), '#78350F', THEME.GOLD_LIGHT);
        } else if (isSuspended) {
          drawBadge(ctx, px + 178, py + 10, 34, 18, t('tactics.badge_ban'), THEME.VERMILION, THEME.PAPER_CREAM);
        }

        if (isWindowListed) {
          const isUnsold = listedEntry && listedEntry.offers.length === 0;
          drawStamp(ctx, isUnsold ? t('roster.stamp_unsold') : t('roster.stamp_listed'), px + cw - 52, py + ch - 24, isUnsold ? THEME.PAPER_MUTED : THEME.VERMILION, -10, 0.68);
        }

        drawText(ctx, fitText(ctx, pDispName, cw - 156, 15.5, true, true), px + 68, py + 41, { size: 15.5, bold: true, color: THEME.PAPER_INK });
        const snap = p.initialSnapshot;
        const caDelta = snap ? p.ca - snap.ca : 0;
        const snapStr = snap && caDelta > 0
          ? `CA ${snap.ca}→${p.ca}(+${caDelta})`
          : `${formatFunds(p.marketValue ?? p.cost)}${isSel ? t('roster.starter_suffix') : ''}`;
        drawText(ctx, fitText(ctx, snapStr, cw - 156, 12.5, false, true), px + 68, py + 60, {
          size: 12.5,
          bold: true,
          color: isSel ? '#15803D' : THEME.PAPER_MUTED,
        });

        drawText(ctx, `${p.ca}`, px + cw - 30, py + 23, { size: 22, bold: true, italic: true, color: THEME.PAPER_INK, align: 'right', mono: true });
        drawText(ctx, `PA ${paVal}`, px + cw - 30, py + 44, { size: 12, bold: true, color: paVal >= 85 ? THEME.VERMILION : THEME.COBALT, align: 'right', mono: true });

        const keyAttrs: Array<[IconName, string, number]> = p.role === 'GK'
          ? [
              ['stat_gk', tAttrShort('goalkeeping'), p.attributes.goalkeeping],
              ['stat_pos', tAttrShort('positioning'), p.attributes.positioning],
              ['stat_calm', tAttrShort('composure'), p.attributes.composure],
              ['stat_pass', tAttrShort('passing'), p.attributes.passing],
            ]
          : [
              ['stat_pace', tAttrShort('pace'), p.attributes.pace],
              ['stat_shoot', tAttrShort('shooting'), p.attributes.shooting],
              ['stat_pass', tAttrShort('passing'), p.attributes.passing],
              ['stat_def', tAttrShort('defending'), p.attributes.defending],
            ];
        const barColW = Math.floor((cw - 28) / 2);
        keyAttrs.forEach(([ic, lbl, val], ai) => {
          const acol = ai % 2;
          const arow = Math.floor(ai / 2);
          const ax = px + 10 + acol * (barColW + 8);
          const ay = py + 76 + arow * 16;
          const col = val >= 78 ? THEME.VERMILION : val >= 62 ? '#15803D' : THEME.PAPER_MUTED;
          drawIcon(ctx, ic, ax + 6, ay + 6, 11, THEME.PAPER_MUTED);
          drawText(ctx, lbl, ax + 18, ay + 6, { size: 12, rawSize: true, bold: true, color: THEME.PAPER_INK });
          drawStatBar(ctx, val, 99, ax + 50, ay + 4, barColW - 80, 5, col);
          drawText(ctx, `${val}`, ax + barColW - 2, ay + 6, { size: 12, rawSize: true, bold: true, color: col, align: 'right', mono: true });
        });

        const apps = p.seasonStats.appearances ?? 0;
        const botY = py + ch - 11;
        // 放在体力条（px + cw - 78）左侧，避免遮挡体力进度条与百分比文字
        drawPlayerTraitStrip(ctx, p, px + cw - 86, botY, { size: 16, step: 17, align: 'right', maxCount: 4 });
        let lx = px + 12;
        drawText(ctx, t('roster.apps_short', { n: apps }), lx, botY, { size: 12, bold: true, color: THEME.PAPER_MUTED, mono: true });
        lx += 40;
        if (p.role === 'GK') {
          lx += drawStatMicro(ctx, 'stat_gk', `${p.seasonStats.saves ?? 0}`, lx, botY, {
            iconSize: 12,
            fontSize: 12,
            iconColor: THEME.PAPER_MUTED,
            valueColor: THEME.PAPER_INK,
            gap: 2,
          });
          lx += 8;
          drawStatMicro(ctx, 'shield', `${p.seasonStats.cleanSheets ?? 0}`, lx, botY, {
            iconSize: 12,
            fontSize: 12,
            iconColor: THEME.PAPER_MUTED,
            valueColor: '#15803D',
            gap: 2,
          });
        } else {
          lx += drawStatMicro(ctx, 'ball', `${p.seasonStats.goals ?? 0}`, lx, botY, {
            iconSize: 12,
            fontSize: 12,
            iconColor: THEME.PAPER_MUTED,
            valueColor: THEME.PAPER_INK,
            gap: 2,
          });
          lx += 8;
          drawStatMicro(ctx, 'stat_assist', `${p.seasonStats.assists ?? 0}`, lx, botY, {
            iconSize: 12,
            fontSize: 12,
            iconColor: THEME.PAPER_MUTED,
            valueColor: THEME.PAPER_INK,
            gap: 2,
          });
        }
        const fitPct = Math.round(p.fitness ?? 100);
        drawMiniBar(ctx, px + cw - 78, botY - 2, 26, 5, fitPct / 100, fitPct < 60 ? THEME.VERMILION : '#15803D');
        drawText(ctx, `${fitPct}%`, px + cw - 10, botY, { size: 12, bold: true, color: fitPct < 60 ? THEME.VERMILION : THEME.PAPER_INK, align: 'right', mono: true });
      }

      ctx.restore();

      hits.addTouchTarget(px + cw - 44, py, 44, 44, () => {
        SoundEngine.playClick();
        this.toggleCardFlip(p.id);
      });
      if (!showBack) {
        hits.add(px, py, cw - 44, ch, () => {
          SoundEngine.playClick();
          actions.onInspectPlayer(p);
        });
      }
    });

    if (totalPages > 1) {
      const centerX = wallX + wallW / 2;
      drawButton(ctx, hits, centerX - 166, panelY + panelH - 38, 100, 30, t('tactics.prev_page'), () => {
        this.page = Math.max(0, this.page - 1);
      }, { disabled: this.page === 0, fontSize: 12 });
      drawText(ctx, t('roster.page_info', { cur: this.page + 1, total: totalPages, n: filtered.length }), centerX, panelY + panelH - 23, {
        size: 12.5,
        bold: true,
        color: THEME.TX1,
        align: 'center',
      });
      drawButton(ctx, hits, centerX + 66, panelY + panelH - 38, 100, 30, t('tactics.next_page'), () => {
        this.page = Math.min(totalPages - 1, this.page + 1);
      }, { disabled: this.page >= totalPages - 1, fontSize: 12 });
    }
  }

  private buildAssistantAdvice(roster: DraftPlayer[], formation: string): { line1: string; line2: string } {
    const gk = roster.filter(p => p.role === 'GK');
    const cb = roster.filter(p => p.role === 'CB');
    const fb = roster.filter(p => ['LB', 'RB', 'LWB', 'RWB'].includes(p.role));
    const mid = roster.filter(p => ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.role));
    const att = roster.filter(p => ['LW', 'RW', 'ST'].includes(p.role));

    const gap = Math.max(0, SEASON_SQUAD_SIZE - roster.length);
    const countsTxt = t('roster.adv_counts', { gk: gk.length, cb: cb.length, fb: fb.length, mid: mid.length, att: att.length });
    const line1 = gap > 0
      ? t('roster.adv_gap', { form: formation, max: SEASON_SQUAD_SIZE, gap, counts: countsTxt })
      : t('roster.adv_ok', { form: formation, cur: roster.length, counts: countsTxt });

    const needs: string[] = [];
    if (gk.length < 2) needs.push(t('roster.need.gk'));
    if (cb.length < 3) needs.push(t('roster.need.cb'));
    if (fb.length < 2) needs.push(t('roster.need.fb'));
    if (mid.length < 5) needs.push(t('roster.need.mid'));
    if (att.length < 4) needs.push(t('roster.need.att'));

    const avgOf = (list: DraftPlayer[]) => (list.length ? Math.round(list.reduce((s, p) => s + p.ca, 0) / list.length) : 0);
    const lineAvgs = [
      { name: t('roster.line.def'), val: avgOf([...cb, ...fb]), count: cb.length + fb.length },
      { name: t('roster.line.mid'), val: avgOf(mid), count: mid.length },
      { name: t('roster.line.att'), val: avgOf(att), count: att.length },
    ].filter(x => x.count > 0).sort((a, b) => a.val - b.val);
    const weakest = lineAvgs[0];
    const u23HighPA = roster.filter(p => p.age <= 23 && (p.pa ?? p.ca) - p.ca >= 8).length;
    const oldAvg = roster.length ? Math.round(roster.reduce((s, p) => s + p.age, 0) / roster.length) : 25;

    let line2 = '';
    if (needs.length > 0) {
      line2 = t('roster.adv_urgent', { needs: needs.slice(0, 2).join(' / '), weak: weakest ? t('roster.adv_weak_prefix', { name: weakest.name, val: weakest.val }) : '' });
    } else if (u23HighPA < 3 || oldAvg >= 28) {
      line2 = t('roster.adv_aging', { age: oldAvg });
    } else if (weakest) {
      line2 = t('roster.adv_upgrade', { name: weakest.name, val: weakest.val });
    } else {
      line2 = t('roster.adv_balanced');
    }
    return { line1, line2 };
  }

  private renderYouthAcademyTab(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onInspectPlayer: (p: DraftPlayer, opts?: { scoutFog?: boolean; fogLevel?: 0 | 1 | 2; revealCount?: number }) => void;
      onSave: () => void;
      onToast?: (msg: string, color?: string) => void;
    },
    baseX: number,
    totalW: number,
    panelY: number,
    panelH: number,
    isWindowOpen: boolean
  ): void {
    const club = league.getUserClub();
    const funds = league.getClubFunds();
    const ya = league.getYouthAcademyState();
    const meta = league.getMetaLevels();
    const roster = league.getClubRoster();
    const acaLv = meta.academy ?? 0;

    drawPrintCard(ctx, baseX, panelY, totalW, panelH, { paper: false, topBandColor: '#475569', radius: 10 });
    const hasVhsHeaderArt = drawCoverPropArt(ctx, 'office_vhs_tape', baseX + 18, panelY + 12, 64, 44, 6, 0.96);
    if (hasVhsHeaderArt) {
      drawRoundRect(ctx, baseX + 18, panelY + 12, 64, 44, 6, undefined, THEME.BRASS, 1.6);
    }
    const yaTitleX = hasVhsHeaderArt ? baseX + 92 : baseX + 20;
    drawText(ctx, t('roster.ya_title', { lv: acaLv, n: ya.candidates.length }), yaTitleX, panelY + 24, {
      size: 16,
      bold: true,
      color: THEME.GOLD_LIGHT,
    });
    drawText(
      ctx,
      t('roster.ya_sub'),
      yaTitleX,
      panelY + 46,
      { size: 12, color: '#94A3B8' }
    );



    const nextRerollCost = 60 + (ya.paidRefreshesUsed ?? 0) * 30;
    const isFreeReroll = ya.freeRefreshesLeft > 0;
    const rerollLabel = !isWindowOpen
      ? t('roster.ya_reroll_locked')
      : isFreeReroll
      ? t('roster.ya_reroll_free', { n: ya.freeRefreshesLeft })
      : t('roster.ya_reroll_paid', { cost: formatFunds(nextRerollCost) });
    drawButton(ctx, hits, baseX + totalW - 214, panelY + 14, 194, 34, rerollLabel, () => {
      const res = league.rerollYouthProspects(!isFreeReroll);
      if (res.ok) {
        SoundEngine.playClick();
        actions.onSave();
        actions.onToast?.(isFreeReroll ? t('roster.toast_ya_free') : t('roster.toast_ya_paid', { cost: formatFunds(res.cost ?? nextRerollCost) }), '#38BDF8');
      } else {
        actions.onToast?.(res.reason || t('roster.toast_refresh_fail'), THEME.RED_LIGHT);
      }
    }, { variant: 'primary', disabled: !isWindowOpen || (!isFreeReroll && funds < nextRerollCost), fontSize: 12, icon: 'refresh' });

    // 定向青训配置条（位置组 + 目标阵型 + 目标战术流派）
    const focusCfg = league.getYouthTargetConfig();
    const focusY = panelY + 62;
    drawRoundRect(ctx, baseX + 18, focusY, totalW - 36, 34, 6, 'rgba(10, 22, 18, 0.72)', THEME.BORDER, 1.2);
    drawText(ctx, t('roster.ya_focus_lbl'), baseX + 30, focusY + 17, {
      size: 12,
      bold: true,
      color: THEME.GOLD_LIGHT,
    });

    const posItems: Array<{ key: YouthTargetPositionGroup; label: string }> = [
      { key: 'ALL', label: t('roster.ya_pos_all') },
      { key: 'GK', label: t('roster.ya_pos_gk') },
      { key: 'DEF', label: t('roster.ya_pos_def') },
      { key: 'MID', label: t('roster.ya_pos_mid') },
      { key: 'ATT', label: t('roster.ya_pos_att') },
    ];
    const notifyFocus = (next: ReturnType<typeof league.setYouthTargetConfig>) => {
      SoundEngine.playClick();
      actions.onSave();
      const posTxt = posItems.find(it => it.key === next.positionGroup)?.label ?? next.positionGroup;
      const formTxt = next.formation === 'AUTO' ? club.formation : next.formation;
      const styleTxt = tStyleName(next.style === 'AUTO' ? club.style : next.style);
      actions.onToast?.(t('roster.toast_ya_focus_saved', { pos: posTxt, form: formTxt, style: styleTxt }), THEME.LIME);
    };

    let fx = baseX + 104;
    for (const pi of posItems) {
      const active = focusCfg.positionGroup === pi.key;
      const pw = pi.key === 'ALL' ? 56 : 48;
      drawButton(ctx, hits, fx, focusY + 4, pw, 26, pi.label, () => {
        notifyFocus(league.setYouthTargetConfig({ positionGroup: pi.key }));
      }, { active, variant: active ? 'primary' : 'ghost', fontSize: 11.5 });
      fx += pw + 6;
    }

    const allFormations: Array<FormationName | 'AUTO'> = ['AUTO', ...(Object.keys(FORMATIONS) as FormationName[])];
    const formBtnLabel = focusCfg.formation === 'AUTO'
      ? t('roster.ya_form_auto', { form: club.formation })
      : t('roster.ya_form_set', { form: focusCfg.formation });
    drawButton(ctx, hits, fx + 8, focusY + 4, 174, 26, formBtnLabel, () => {
      const curIdx = allFormations.indexOf(focusCfg.formation);
      const nextForm = allFormations[(curIdx + 1) % allFormations.length];
      notifyFocus(league.setYouthTargetConfig({ formation: nextForm }));
    }, { active: focusCfg.formation !== 'AUTO', variant: 'ghost', fontSize: 11.5 });

    const allStyles: Array<TacticalStyle | 'AUTO'> = ['AUTO', 'tiki_taka', 'gegenpress', 'wing_play', 'counter', 'park_bus', 'balanced'];
    const styleBtnLabel = focusCfg.style === 'AUTO'
      ? t('roster.ya_style_auto', { style: tStyleName(club.style) })
      : t('roster.ya_style_set', { style: tStyleName(focusCfg.style) });
    const styleX = fx + 190;
    const styleW = Math.max(150, baseX + totalW - 24 - styleX);
    drawButton(ctx, hits, styleX, focusY + 4, styleW, 26, styleBtnLabel, () => {
      const curIdx = allStyles.indexOf(focusCfg.style);
      const nextStyle = allStyles[(curIdx + 1) % allStyles.length];
      notifyFocus(league.setYouthTargetConfig({ style: nextStyle }));
    }, { active: focusCfg.style !== 'AUTO', variant: 'ghost', fontSize: 11.5 });

    if (ya.candidates.length === 0) {
      drawText(ctx, t('roster.ya_empty'), baseX + totalW / 2, panelY + 260, {
        size: 14,
        color: THEME.TX2,
        align: 'center',
      });
      return;
    }

    const cols = 2;
    const yaPageSize = 4;
    const yaTotalPages = Math.max(1, Math.ceil(ya.candidates.length / yaPageSize));
    if (this.academyPage >= yaTotalPages) this.academyPage = yaTotalPages - 1;
    const yaVisible = ya.candidates.slice(this.academyPage * yaPageSize, (this.academyPage + 1) * yaPageSize);
    const gap = 14;
    const cw = Math.floor((totalW - 40 - gap * (cols - 1)) / cols);
    const ch = 186;
    const nowMs = performance.now();

    const rarityStyleMap = {
      bronze: { border: '#B45309', bg: '#78350F', fg: '#FDE68A' },
      silver: { border: '#94A3B8', bg: '#334155', fg: '#F1F5F9' },
      gold: { border: '#EAB308', bg: '#713F12', fg: THEME.GOLD_HOT },
      prismatic: { border: '#F472B6', bg: '#581C87', fg: '#FDE047' },
    } as const;
    const ticketStyleMap = {
      local: { bg: '#065F46', fg: '#A7F3D0' },
      regional: { bg: '#1E3A8A', fg: '#BFDBFE' },
      overseas: { bg: '#78350F', fg: '#FDE68A' },
    } as const;

    yaVisible.forEach((p, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = baseX + 20 + col * (cw + gap);
      const cy = panelY + 104 + row * 194;
      const fog = p.scoutFogLevel ?? 0;
      const scratched = !!p.youthScratched;
      const rarity = p.youthRarity ?? 'silver';
      const ticketTier = p.youthTicketTier ?? 'local';
      const rStyle = rarityStyleMap[rarity];
      const tStyle = ticketStyleMap[ticketTier];
      const pa = p.pa ?? p.ca;
      const disc = acaLv >= 5 ? 0.75 : acaLv >= 3 ? 0.85 : 1.0;
      const signCost = Math.round(Math.max(25, (p.ca - 32) * 2.4) * disc);
      const compFee = league.getYouthCompensationFee(p);
      const pDisp = getPlayerDisplayName(p);

      const triggerScratch = () => {
        const res = league.scratchYouthCard(p.id, 100);
        if (res.ok && res.revealed) {
          this.scoutRevealAnims.set(p.id, performance.now());
          if (rarity === 'prismatic' || rarity === 'gold') SoundEngine.playFanfare();
          else SoundEngine.playGoalCheer();
          actions.onSave();
          actions.onToast?.(
            t('roster.toast_ya_scratched', {
              rarity: t(`youth.rarity.${rarity}`),
              name: pDisp,
              role: p.role,
              ca: p.ca,
              paMin: p.paEstMin ?? pa,
              paMax: p.paEstMax ?? pa,
            }),
            rStyle.border
          );
        }
      };

      // 刮刮乐实体试训券底卡
      const borderCol = scratched ? rStyle.border : '#64748B';
      drawRoundRect(ctx, cx, cy, cw, ch, 8, '#1B222A', borderCol, scratched && (rarity === 'gold' || rarity === 'prismatic') ? 2.5 : 2);
      if (scratched && rarity === 'prismatic') {
        const pulse = 0.14 + 0.10 * Math.sin(nowMs / 280 + idx);
        drawRoundRect(ctx, cx + 2, cy + 2, cw - 4, ch - 4, 6, `rgba(244, 114, 182, ${pulse.toFixed(2)})`);
      }

      // 顶部券号条：试训券档位 + 品质（刮开后显示）
      drawRoundRect(ctx, cx + 10, cy + 8, cw - 20, 26, 4, '#0F172A', '#334155', 1);
      drawBadge(ctx, cx + 14, cy + 12, 112, 18, t(`youth.ticket.${ticketTier}`), tStyle.bg, tStyle.fg);
      if (scratched) {
        drawBadge(ctx, cx + cw - 146, cy + 12, 132, 18, t(`youth.rarity.${rarity}`), rStyle.bg, rStyle.fg);
      } else {
        drawText(ctx, `${p.role} · ${t('player.age_val', { age: p.age })}`, cx + cw - 18, cy + 21, {
          size: 12,
          bold: true,
          color: THEME.GOLD_LIGHT,
          align: 'right',
          mono: true,
        });
      }

      if (!scratched) {
        // 未刮开态：整张实体刮刮乐试训券（顶部球探暗号 + 大面积金属银膜刮开涂层，无冗余按钮）
        const paperH = ch - 52;
        drawRoundRect(ctx, cx + 12, cy + 40, cw - 24, paperH, 6, THEME.PAPER_CREAM, THEME.INK_LINE, 1.5);
        drawBadge(ctx, cx + 20, cy + 49, 38, 18, p.role, THEME.INK_LINE, THEME.PAPER_CREAM);
        drawBadge(ctx, cx + 62, cy + 49, 46, 18, t('player.age_val', { age: p.age }), THEME.PAPER_WARM, THEME.PAPER_INK);
        const hintKey = p.youthScoutHint || 'youth.hint.playmaker';
        drawText(ctx, fitText(ctx, t(hintKey), cw - 134, 12), cx + 114, cy + 58, { size: 12, bold: true, color: THEME.PAPER_INK });

        // 金属银膜刮刮涂层（直接点击即刮开）
        const fx = cx + 20;
        const fy = cy + 76;
        const fw = cw - 40;
        const fh = paperH - 46;
        const hovFoil = hits.isHovered(fx, fy, fw, fh);
        const foilGrad = ctx.createLinearGradient(fx, fy, fx + fw, fy + fh);
        foilGrad.addColorStop(0, hovFoil ? '#CBD5E1' : '#94A3B8');
        foilGrad.addColorStop(0.5, hovFoil ? '#F8FAFC' : '#CBD5E1');
        foilGrad.addColorStop(1, hovFoil ? '#94A3B8' : '#64748B');
        drawRoundRect(ctx, fx, fy, fw, fh, 6, foilGrad, hovFoil ? THEME.GOLD_LIGHT : '#475569', hovFoil ? 2 : 1.5);
        // 斜向金属拉丝光泽纹
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(fx + 1, fy + 1, fw - 2, fh - 2, 5);
        ctx.clip();
        ctx.strokeStyle = hovFoil ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 2;
        for (let sx = fx - fh; sx < fx + fw + 20; sx += 28) {
          ctx.beginPath();
          ctx.moveTo(sx, fy + fh);
          ctx.lineTo(sx + Math.round(fh * 0.42), fy);
          ctx.stroke();
        }
        ctx.restore();
        drawIcon(ctx, 'sparkle', fx + fw / 2, fy + fh / 2 - 14, 18, hovFoil ? '#B45309' : '#334155');
        drawText(ctx, t('roster.ya_scratch_foil'), fx + fw / 2, fy + fh / 2 + 10, {
          size: 13.5,
          bold: true,
          color: '#1E293B',
          align: 'center',
        });
        hits.add(cx + 12, cy + 40, cw - 24, paperH, triggerScratch);
        return;
      }

      // 已刮开态：展示球员真容、品质印章、CA/PA 与三项决策按钮（精测 / 签入 / 转让）
      const revStart = this.scoutRevealAnims.get(p.id) ?? 0;
      const revAlpha = revStart > 0 && nowMs - revStart < 650 ? (1 - (nowMs - revStart) / 650) * 0.45 : 0;

      drawRoundRect(ctx, cx + 12, cy + 40, cw - 24, 88, 5, THEME.PAPER_CREAM, THEME.INK_LINE, 1.5);
      drawPlayerAvatar(ctx, cx + 22, cy + 48, 48, 60, p, club, { radius: 5 });
      drawBadge(ctx, cx + 78, cy + 48, 24, 18, fog >= 2 ? p.tier : '?', fog >= 2 ? tierColor(p.tier) : THEME.BG_DEEP, THEME.GOLD_LIGHT);
      drawBadge(ctx, cx + 106, cy + 48, 36, 18, p.role, THEME.INK_LINE, THEME.PAPER_CREAM);
      drawBadge(ctx, cx + 146, cy + 48, 44, 18, t('player.age_val', { age: p.age }), p.age >= 19 ? THEME.VERMILION : THEME.PAPER_WARM, p.age >= 19 ? THEME.PAPER_CREAM : THEME.PAPER_INK);
      const yaTraitMax = Math.max(0, Math.min(4, Math.floor((cw - 276) / 17)));
      if (yaTraitMax > 0) {
        drawPlayerTraitStrip(ctx, p, cx + 196, cy + 57, { size: 16, step: 17, align: 'left', maxCount: yaTraitMax, includeHidden: fog >= 2 });
      }
      drawText(ctx, pDisp, cx + 78, cy + 80, { size: 15.5, bold: true, color: THEME.PAPER_INK });
      const yaTraits = p.traits && p.traits.length > 0 ? p.traits.slice(0, 2).map(tr => tTrait(tr)).join(' · ') : t('roster.ya_traits_fog');
      drawText(ctx, fitText(ctx, t('roster.ya_traits', { traits: yaTraits }), cw - 190, 11.5), cx + 78, cy + 106, { size: 11.5, color: THEME.PAPER_MUTED });

      const caStr = `CA ${p.ca}`;
      const paStr = fog >= 2 ? `PA ${pa}` : `PA ${p.paEstMin ?? p.ca}~${p.paEstMax ?? pa}`;
      drawText(ctx, caStr, cx + cw - 22, cy + 62, { size: 15, bold: true, italic: true, color: THEME.PAPER_INK, align: 'right', mono: true });
      drawText(ctx, paStr, cx + cw - 22, cy + 82, { size: 12.5, bold: true, color: rarity === 'prismatic' ? '#9333EA' : rarity === 'gold' ? '#B45309' : THEME.COBALT, align: 'right', mono: true });

      if (rarity === 'prismatic' || rarity === 'gold') {
        const stampTxt = rarity === 'prismatic' ? t('roster.stamp_s_kid') : t('roster.stamp_high_pa');
        drawStamp(ctx, stampTxt, cx + cw - 66, cy + 108, rarity === 'prismatic' ? '#9333EA' : '#9A6B12', -8, 0.72);
      }
      if (revAlpha > 0) {
        drawRoundRect(ctx, cx + 12, cy + 40, cw - 24, 88, 5, `rgba(254, 240, 138, ${revAlpha.toFixed(2)})`);
      }

      hits.add(cx, cy, cw, 128, () => {
        SoundEngine.playClick();
        actions.onInspectPlayer(p, { scoutFog: fog < 2, revealCount: fog === 2 ? 10 : 6 });
      });

      // 底部双键：精测PA | 签入一线队
      const bGap = 8;
      const bW1 = Math.floor((cw - 24 - bGap) * 0.42);
      const bW2 = cw - 24 - bGap - bW1;
      const by = cy + 132;
      const bh = 44;

      if (fog < 2) {
        const scoutLv = meta.scout ?? 0;
        const baseCost = fog === 0 ? 35 : 75;
        const sDisc = scoutLv >= 8 ? 0.5 : scoutLv >= 5 ? 0.65 : scoutLv >= 4 ? 0.8 : 1.0;
        const scoutCost = Math.round(baseCost * sDisc);
        drawButton(ctx, hits, cx + 12, by, bW1, bh, t('roster.ya_scout_deep', { cost: formatFunds(scoutCost) }), () => {
          const res = league.scoutYouthProspect(p.id);
          if (res.ok) {
            this.scoutRevealAnims.set(p.id, performance.now());
            SoundEngine.playGoalCheer();
            actions.onSave();
            actions.onToast?.(t('roster.toast_ya_scout_2', { name: pDisp, ca: p.ca, pa }), THEME.GOLD_LIGHT);
          } else {
            actions.onToast?.(res.reason || t('roster.toast_scout_fail'), THEME.RED_LIGHT);
          }
        }, { variant: 'primary', disabled: funds < scoutCost, fontSize: 11.5 });
      } else {
        drawRoundRect(ctx, cx + 12, by, bW1, bh, 6, '#14532D', THEME.LIME, 1.4);
        drawText(ctx, t('roster.ya_clear_ok'), cx + 12 + bW1 / 2, by + bh / 2, { size: 11.5, bold: true, color: THEME.LIME, align: 'center' });
      }

      const canSign = isWindowOpen && funds >= signCost && roster.length < MAX_CLUB_ROSTER;
      const signLbl = !isWindowOpen ? t('roster.ya_sign_locked', { cost: formatFunds(signCost) }) : t('roster.ya_sign_btn', { cost: formatFunds(signCost) });
      drawButton(ctx, hits, cx + 12 + bW1 + bGap, by, bW2, bh, signLbl, () => {
        const res = league.signYouthProspect(p.id);
        if (res.ok && res.player) {
          league.markTutorialStep('transfer_hub');
          SoundEngine.playGoalCheer();
          actions.onSave();
          actions.onToast?.(t('roster.toast_ya_signed', { tier: res.player.tier, name: getPlayerDisplayName(res.player), ca: res.player.ca, pa: res.player.pa ?? res.player.ca }), tierColor(res.player.tier));
        } else {
          actions.onToast?.(res.reason || t('roster.toast_ya_sign_fail'), THEME.RED_LIGHT);
        }
      }, { variant: canSign ? 'green' : 'ghost', disabled: !canSign, fontSize: 11.5 });

    });

    if (yaTotalPages > 1) {
      const cxMid = baseX + totalW / 2;
      drawButton(ctx, hits, cxMid - 150, panelY + panelH - 42, 92, 30, t('tactics.prev_page'), () => {
        this.academyPage = Math.max(0, this.academyPage - 1);
      }, { disabled: this.academyPage === 0, fontSize: 12 });
      drawText(ctx, t('tactics.page_short', { cur: this.academyPage + 1, total: yaTotalPages }), cxMid, panelY + panelH - 27, { size: 12, color: THEME.TX2, align: 'center' });
      drawButton(ctx, hits, cxMid + 58, panelY + panelH - 42, 92, 30, t('tactics.next_page'), () => {
        this.academyPage = Math.min(yaTotalPages - 1, this.academyPage + 1);
      }, { disabled: this.academyPage >= yaTotalPages - 1, fontSize: 12 });
    }
  }

  private renderTransferMarketTab(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onInspectPlayer: (p: DraftPlayer, opts?: { scoutFog?: boolean; fogLevel?: 0 | 1 | 2; revealCount?: number }) => void;
      onSave: () => void;
      onToast?: (msg: string, color?: string) => void;
    },
    baseX: number,
    totalW: number,
    panelY: number,
    panelH: number,
    isWindowOpen: boolean
  ): void {
    const club = league.getUserClub();
    const funds = league.getClubFunds();
    const tm = league.getTransferMarketState();
    const roster = league.getClubRoster();

    const leftW = Math.floor((totalW - 14) * 0.56);
    const rightX = baseX + leftW + 14;
    const rightW = totalW - leftW - 14;

    const watchedList = league.getWatchedPlayers();
    const isWatchView = this.marketShelfTab === 'watch';
    const rawActiveList = isWatchView ? watchedList : tm.marketPool;
    const availTraits = Array.from(new Set(rawActiveList.flatMap(pl => [...(pl.goldTraits ?? []), ...(pl.silverTraits ?? [])])));
    if (this.marketTraitFilter !== 'ALL' && !availTraits.includes(this.marketTraitFilter)) {
      this.marketTraitFilter = 'ALL';
    }
    const activeList = this.marketTraitFilter === 'ALL'
      ? rawActiveList
      : rawActiveList.filter(pl => (pl.goldTraits ?? []).includes(this.marketTraitFilter) || (pl.silverTraits ?? []).includes(this.marketTraitFilter));

    // 左半区：软木球探公告板（Corkboard + 图钉剪报）
    drawPrintCard(ctx, baseX, panelY, leftW, panelH, { paper: false, topBandColor: '#8B5E3C', radius: 10 });
    drawRoundRect(ctx, baseX + 10, panelY + 10, leftW - 20, panelH - 20, 8, '#4E3524', '#8B5E3C', 2);
    drawButton(ctx, hits, baseX + 22, panelY + 18, 128, 30, t('roster.market_sub_shelf', { n: tm.marketPool.length }), () => {
      SoundEngine.playClick();
      this.marketShelfTab = 'shelf';
      this.marketBuyPage = 0;
    }, { variant: !isWatchView ? 'gold' : 'ghost', fontSize: 12 });
    drawButton(ctx, hits, baseX + 156, panelY + 18, 140, 30, t('roster.market_sub_watch', { n: watchedList.length }), () => {
      SoundEngine.playClick();
      this.marketShelfTab = 'watch';
      this.marketBuyPage = 0;
    }, { variant: isWatchView ? 'gold' : 'ghost', fontSize: 12 });
    const filterOpts = ['ALL', ...availTraits];
    const filterLbl = this.marketTraitFilter === 'ALL' ? t('roster.trait_filter_all') : tTrait(this.marketTraitFilter);
    drawButton(ctx, hits, baseX + 302, panelY + 18, 126, 30, filterLbl, () => {
      SoundEngine.playClick();
      const curIdx = filterOpts.indexOf(this.marketTraitFilter);
      this.marketTraitFilter = filterOpts[(curIdx + 1) % filterOpts.length];
      this.marketBuyPage = 0;
    }, { variant: this.marketTraitFilter !== 'ALL' ? 'gold' : 'ghost', fontSize: 11.5 });
    drawText(ctx, t('roster.market_funds', { funds: formatFunds(funds) }), baseX + 22, panelY + 57, { size: 11.5, bold: true, color: '#FDE68A', mono: true });

    const isFreeRef = tm.freeRefreshesLeft > 0;
    const refreshCost = isFreeRef ? 0 : 80 + (tm.paidRefreshesUsed ?? 0) * 40;
    const refreshLabel = !isWindowOpen
      ? t('roster.market_refresh_locked')
      : isFreeRef
      ? t('roster.market_refresh_free', { n: tm.freeRefreshesLeft })
      : t('roster.market_refresh_paid', { cost: formatFunds(refreshCost) });
    if (!isWatchView) {
      drawButton(ctx, hits, baseX + leftW - 172, panelY + 18, 150, 32, refreshLabel, () => {
        const res = league.refreshTransferShelf(!isFreeRef);
        if (res.ok) {
          this.marketBuyPage = 0;
          SoundEngine.playClick();
          actions.onSave();
          actions.onToast?.(isFreeRef ? t('roster.toast_mkt_free') : t('roster.toast_mkt_paid', { cost: formatFunds(res.cost ?? refreshCost) }), '#38BDF8');
        } else {
          actions.onToast?.(res.reason || t('roster.toast_refresh_fail'), THEME.RED_LIGHT);
        }
      }, { variant: 'primary', disabled: !isWindowOpen || (!isFreeRef && funds < refreshCost), fontSize: 12, icon: 'refresh' });
    }

    const discountRate = league.getBuyDiscountRate();
    const buyPageSize = 4;
    const buyPages = Math.max(1, Math.ceil(activeList.length / buyPageSize));
    if (this.marketBuyPage >= buyPages) this.marketBuyPage = buyPages - 1;
    const visibleBuy = activeList.slice(this.marketBuyPage * buyPageSize, (this.marketBuyPage + 1) * buyPageSize);

    if (activeList.length === 0) {
      drawWrappedText(ctx, isWatchView ? t('roster.market_watch_empty') : t('roster.market_empty'), baseX + 44, panelY + 230, leftW - 88, 22, {
        size: 13.5,
        color: '#FDE68A',
        maxLines: 3,
      });
    } else {
      const cardGap = 12;
      const cardW = Math.floor((leftW - 44 - cardGap) / 2);
      const cardH = 198;
      visibleBuy.forEach((p, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const cx = baseX + 22 + col * (cardW + cardGap);
        const cy = panelY + 72 + row * (cardH + 12);
        const fog = p.scoutFogLevel ?? 1;
        const isClear = fog >= 2;
        const price = Math.round((p.marketValue ?? p.cost) * discountRate);
        const canBuy = isWindowOpen && funds >= price && roster.length < MAX_CLUB_ROSTER;
        const rowHover = hits.isHovered(cx, cy, cardW, cardH);

        drawPrintCard(ctx, cx, cy, cardW, cardH, {
          paper: true,
          topBandColor: isClear ? THEME.BRASS : THEME.INK_LINE,
          halftone: true,
          radius: 6,
          shadowOffset: rowHover ? 6 : 4,
        });
        // 顶部黄铜图钉装饰
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx + cardW / 2, cy + 5, 5, 0, Math.PI * 2);
        ctx.fillStyle = isClear ? THEME.GOLD_LIGHT : THEME.VERMILION;
        ctx.fill();
        ctx.strokeStyle = THEME.INK_LINE;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();

        const isLoanTag = p.marketTag === 'u21_loan';
        const negMode: 'buy' | 'loan' = isLoanTag ? 'loan' : 'buy';
        const tagDiscount = p.marketTag === 'contract_year' ? 0.85 : p.marketTag === 'relegated_sale' ? 0.90 : 1.0;
        const estPrice = isLoanTag
          ? Math.max(18, Math.round((p.marketValue ?? p.cost) * 0.24))
          : Math.max(20, Math.round((p.marketValue ?? p.cost) * tagDiscount * discountRate));
        const canStartNeg = isWindowOpen && roster.length < MAX_CLUB_ROSTER;

        drawPlayerAvatar(ctx, cx + 12, cy + 18, 56, 68, p, club, { radius: 6, showFrame: true });
        drawBadge(ctx, cx + 76, cy + 18, 24, 18, isClear ? p.tier : '?', isClear ? tierColor(p.tier) : THEME.BG_DEEP, THEME.GOLD_LIGHT);
        const pDisp = getPlayerDisplayName(p);
        drawBadge(ctx, cx + 104, cy + 18, 36, 18, p.role, THEME.INK_LINE, THEME.PAPER_CREAM);
        drawBadge(ctx, cx + 144, cy + 18, 44, 18, t('player.age_val', { age: p.age }), THEME.PAPER_WARM, THEME.PAPER_INK);
        if (p.marketTag) {
          const tagBg = p.marketTag === 'relegated_sale' ? THEME.VERMILION : p.marketTag === 'u21_loan' ? THEME.COBALT : p.marketTag === 'contract_year' ? '#15803D' : '#334155';
          drawBadge(ctx, cx + 192, cy + 18, Math.min(82, cardW - 202), 18, t(`lm.tm.tag.${p.marketTag}`), tagBg, '#FFFFFF');
        }

        drawText(ctx, fitText(ctx, pDisp + (p.formerUserClub ? ` · ${t('roster.alumni_badge')}` : ''), cardW - 92, 15.5, true, true), cx + 76, cy + 50, { size: 15.5, bold: true, color: p.formerUserClub ? THEME.COBALT : THEME.PAPER_INK });
        const capStr = isClear
          ? `CA ${p.ca} / PA ${p.pa ?? p.ca}`
          : fog === 1
            ? `CA ${p.ca} / PA ${p.paEstMin ?? p.ca}~${p.paEstMax ?? (p.pa ?? p.ca)}`
            : `CA ~${Math.round(p.ca / 5) * 5} / PA ???`;
        drawText(ctx, capStr, cx + 76, cy + 71, { size: 12, bold: true, color: isClear ? THEME.COBALT : THEME.PAPER_MUTED, mono: true });

        const srcClubText = p.sourceClubName ? `${p.sourceClubName}${p.sourceClubTier ? ` (T${p.sourceClubTier})` : ''}` : '';
        const traitLine = isClear ? (p.traits?.slice(0, 2).map(tr => tTrait(tr)).join(' · ') || t('roster.market_trait_fallback')) : t('roster.market_trait_fog');
        drawRoundRect(ctx, cx + 12, cy + 94, cardW - 24, 46, 5, 'rgba(30, 41, 59, 0.06)');
        const tmBadgeCount = drawPlayerTraitStrip(ctx, p, cx + cardW - 20, cy + 117, { size: 20, step: 21, align: 'right', maxCount: 4, includeHidden: isClear });
        const infoTextMaxW = cardW - 40 - (tmBadgeCount > 0 ? tmBadgeCount * 21 + 8 : 0);
        if (srcClubText) {
          drawText(ctx, fitText(ctx, srcClubText, infoTextMaxW, 12, true), cx + 20, cy + 108, { size: 12, bold: true, color: THEME.PAPER_MUTED });
          drawText(ctx, fitText(ctx, traitLine, infoTextMaxW, 12), cx + 20, cy + 127, { size: 12, color: THEME.PAPER_INK });
        } else {
          drawWrappedText(ctx, traitLine, cx + 20, cy + 112, infoTextMaxW, 17, { size: 12, color: THEME.PAPER_INK, maxLines: 2 });
        }

        hits.add(cx, cy, cardW, cardH - 50, () => {
          SoundEngine.playClick();
          actions.onInspectPlayer(p, { scoutFog: !isClear, fogLevel: fog as 0 | 1 | 2, revealCount: isClear ? 10 : fog === 1 ? 6 : 3 });
        });

        if (isWatchView) {
          drawButton(ctx, hits, cx + cardW - 34, cy + 44, 24, 24, '★', () => {
            const res = league.toggleWatchPlayer(p.id, pDisp);
            if (res.ok) {
              SoundEngine.playClick();
              actions.onSave();
              actions.onToast?.(res.message, '#CBD5E1');
            }
          }, { variant: 'gold', fontSize: 12 });
        }

        const tmRevStart = this.scoutRevealAnims.get(p.id) ?? 0;
        if (tmRevStart > 0 && performance.now() - tmRevStart < 450) {
          drawFoilShimmer(ctx, cx, cy, cardW, cardH, performance.now() / 300, 'rgba(253, 224, 71, 0.35)');
        }

        const btnW = Math.floor((cardW - 30) / 2);
        if (!isClear) {
          drawButton(ctx, hits, cx + 12, cy + cardH - 44, btnW, 34, t('roster.market_scout_btn', { cost: formatFunds(35) }), () => {
            const res = league.scoutTransferPlayer(p.id);
            if (res.ok) {
              this.scoutRevealAnims.set(p.id, performance.now());
              SoundEngine.playGoalCheer();
              actions.onSave();
              actions.onToast?.(t('roster.toast_mkt_scout_ok', { name: pDisp, ca: p.ca, pa: p.pa ?? p.ca }), THEME.GOLD_LIGHT);
            } else {
              actions.onToast?.(res.reason || t('roster.toast_scout_fail'), THEME.RED_LIGHT);
            }
          }, { variant: 'primary', disabled: funds < 35, fontSize: 12 });
        } else {
          drawStamp(ctx, t('roster.stamp_decrypted'), cx + 12 + btnW / 2, cy + cardH - 27, '#15803D', -6, 0.72);
        }

        const actionBtnLabel = isWindowOpen
          ? (isLoanTag ? t('roster.tm_loan_btn', { cost: formatFunds(estPrice) }) : t('roster.tm_neg_btn', { cost: formatFunds(estPrice) }))
          : t('roster.list_locked');
        drawButton(ctx, hits, cx + 18 + btnW, cy + cardH - 44, btnW, 34, actionBtnLabel, () => {
          const res = league.startTransferNegotiation(p.id, p.sourceClubId, negMode);
          if (res.ok) {
            SoundEngine.playClick();
            actions.onSave();
          } else {
            actions.onToast?.(res.reason || t('roster.toast_sign_fail'), THEME.RED_LIGHT);
          }
        }, { variant: canStartNeg ? (isLoanTag ? 'primary' : 'green') : 'ghost', disabled: !canStartNeg, fontSize: 11.5 });
      });
    }

    if (buyPages > 1) {
      const bcX = baseX + leftW / 2;
      drawButton(ctx, hits, bcX - 150, panelY + panelH - 44, 92, 30, t('tactics.prev_page'), () => {
        this.marketBuyPage = Math.max(0, this.marketBuyPage - 1);
      }, { disabled: this.marketBuyPage === 0, fontSize: 12 });
      drawText(ctx, `${this.marketBuyPage + 1} / ${buyPages}`, bcX, panelY + panelH - 29, { size: 12, color: '#FDE68A', align: 'center' });
      drawButton(ctx, hits, bcX + 58, panelY + panelH - 44, 92, 30, t('tactics.next_page'), () => {
        this.marketBuyPage = Math.min(buyPages - 1, this.marketBuyPage + 1);
      }, { disabled: this.marketBuyPage >= buyPages - 1, fontSize: 12 });
    }

    if (this.hereWeGoStamp && performance.now() < this.hereWeGoStamp.until) {
      drawStamp(ctx, `HERE WE GO! ${this.hereWeGoStamp.playerName}`, baseX + leftW / 2, panelY + 34, THEME.VERMILION, -5, 0.96);
    }

    // 右半区：实体截止日传真机（承接全部报价函、豪门邀约与流拍回执；卖人统一在①一线队翻卡挂牌）
    drawPrintCard(ctx, rightX, panelY, rightW, panelH, { paper: false, topBandColor: THEME.COBALT, radius: 10 });
    // 传真机顶部实体机身 + 指示灯 + 出纸槽
    drawRoundRect(ctx, rightX + 14, panelY + 14, rightW - 28, 66, 8, '#1E293B', '#475569', 2);
    const faxLedOn = Math.sin(this.animClock * 3.8) > -0.3;
    ctx.save();
    ctx.beginPath();
    ctx.arc(rightX + 34, panelY + 34, 5, 0, Math.PI * 2);
    ctx.fillStyle = isWindowOpen ? (faxLedOn ? '#22C55E' : '#14532D') : '#EF4444';
    ctx.fill();
    ctx.restore();
    drawText(ctx, t('roster.fax_title'), rightX + 48, panelY + 34, { size: 14.5, bold: true, color: THEME.GOLD_LIGHT, mono: true });
    drawText(ctx, isWindowOpen ? t('roster.fax_online') : t('roster.fax_standby'), rightX + 48, panelY + 54, { size: 11.5, color: '#94A3B8' });
    if (drawCoverPropArt(ctx, 'office_fax_machine', rightX + rightW - 76, panelY + 18, 54, 46, 5, 0.95)) {
      drawRoundRect(ctx, rightX + rightW - 76, panelY + 18, 54, 46, 5, undefined, THEME.BRASS, 1.5);
    }
    // 黑漆出纸缝
    drawRoundRect(ctx, rightX + 24, panelY + 72, rightW - 48, 8, 3, '#020617');

    const poachOffers = league.getPendingPoachOffers();
    const flatOffers = tm.listings.flatMap(l => l.offers.map(of => ({ listing: l, offer: of })));
    const failedListings = tm.listings.filter(l => l.offers.length === 0);
    const totalFaxItems = poachOffers.length + flatOffers.length + failedListings.length;

    if (totalFaxItems === 0) {
      drawRoundRect(ctx, rightX + 20, panelY + 94, rightW - 40, 360, 8, 'rgba(15, 23, 42, 0.55)', THEME.INK_LINE, 1.5);
      const faxHeroDrawn = drawCoverPropArt(ctx, 'office_fax_machine', rightX + 34, panelY + 108, rightW - 68, 204, 8, 0.94);
      if (faxHeroDrawn) {
        drawRoundRect(ctx, rightX + 34, panelY + 108, rightW - 68, 204, 8, undefined, THEME.INK_LINE, 2);
      }
      drawText(ctx, t('roster.fax_empty_title'), rightX + rightW / 2, faxHeroDrawn ? panelY + 336 : panelY + 236, { size: 15, bold: true, color: THEME.TX1, align: 'center' });
      drawWrappedText(
        ctx,
        t('roster.fax_empty_desc'),
        rightX + 44,
        faxHeroDrawn ? panelY + 362 : panelY + 266,
        rightW - 88,
        20,
        { size: 12.5, color: THEME.TX2, maxLines: 3 }
      );
    } else {
      let faxIdx = 0;
      const drawSlipY = (idx: number) => panelY + 90 + idx * 74;

      for (const po of poachOffers) {
        if (faxIdx >= 5) break;
        const fy = drawSlipY(faxIdx++);
        const riskPct = league.computePoachForceRisk(po);
        drawPrintCard(ctx, rightX + 20, fy, rightW - 40, 66, { paper: true, topBandColor: THEME.VERMILION, topBandHeight: 5, radius: 5, shadowOffset: 3 });
        drawText(ctx, fitText(ctx, t('roster.fax_poach', { club: po.clubName, tier: po.clubTier, player: po.playerName }), rightW - 196, 13, true), rightX + 30, fy + 22, { size: 13, bold: true, color: THEME.VERMILION });
        const riskTag = riskPct <= 0
          ? t('roster.poach_risk_safe')
          : po.isAcademy
            ? t('roster.poach_risk_academy', { pct: riskPct })
            : t('roster.poach_risk_badge', { pct: riskPct });
        drawText(ctx, fitText(ctx, `${t('roster.fax_poach_sub', { offer: formatFunds(po.offerPrice), val: formatFunds(po.marketValue), ca: po.ca, pa: po.pa })} · ${riskTag}`, rightW - 220, 11.5), rightX + 30, fy + 44, {
          size: 11.5,
          color: riskPct >= 15 ? THEME.VERMILION : po.isAcademy ? '#15803D' : THEME.PAPER_MUTED,
          mono: true,
        });
        drawButton(ctx, hits, rightX + rightW - 186, fy + 16, 74, 34, t('roster.btn_reject'), () => {
          const res = league.respondToPoachOffer(po.id, 'reject');
          actions.onSave();
          actions.onToast?.(res.note, res.forced ? THEME.RED_LIGHT : THEME.LIME);
        }, { variant: 'ghost', fontSize: 12 });
        drawButton(ctx, hits, rightX + rightW - 106, fy + 16, 76, 34, t('roster.btn_accept'), () => {
          const res = league.respondToPoachOffer(po.id, 'accept');
          actions.onSave();
          actions.onToast?.(res.note, res.ok ? THEME.GOLD_LIGHT : THEME.RED_LIGHT);
        }, { variant: 'gold', fontSize: 12 });
      }

      for (const { listing, offer } of flatOffers) {
        if (faxIdx >= 5) break;
        const fy = drawSlipY(faxIdx++);
        drawPrintCard(ctx, rightX + 20, fy, rightW - 40, 66, { paper: true, topBandColor: offer.isGiant ? THEME.BRASS : THEME.COBALT, topBandHeight: 5, radius: 5, shadowOffset: 3 });
        const tag = offer.isGiant ? t('roster.fax_tag_giant') : t('roster.fax_tag_formal');
        drawText(ctx, fitText(ctx, `${tag}${offer.clubName} → ${listing.playerName}`, rightW - 170, 13, true), rightX + 30, fy + 22, { size: 13, bold: true, color: offer.isGiant ? THEME.VERMILION : THEME.PAPER_INK });
        drawText(ctx, t('roster.fax_list_sub', { offer: formatFunds(offer.offerPrice), val: formatFunds(listing.baseValue), ca: listing.ca }), rightX + 30, fy + 44, { size: 11.5, color: THEME.PAPER_MUTED, mono: true });
        drawButton(ctx, hits, rightX + rightW - 140, fy + 16, 110, 34, t('roster.btn_sell_amt', { amt: formatFunds(offer.offerPrice) }), () => {
          const res = league.acceptTransferOffer(listing.playerId, offer.id);
          if (res.ok) {
            SoundEngine.playGoalCheer();
            actions.onSave();
            const cutSuffix = res.sellOnCut && res.sellOnCut > 0 ? t('lm.neg.sell_on_deduct', { cut: formatFunds(res.sellOnCut) }) : '';
            actions.onToast?.(t('roster.toast_sold_ok', { buyer: res.buyer ?? '', amt: formatFunds(res.revenue ?? 0) }) + cutSuffix, THEME.GOLD_LIGHT);
          } else {
            actions.onToast?.(res.reason || t('roster.toast_sell_fail'), THEME.RED_LIGHT);
          }
        }, { variant: 'gold', disabled: !isWindowOpen, fontSize: 11.5 });
      }

      for (const fl of failedListings) {
        if (faxIdx >= 5) break;
        const fy = drawSlipY(faxIdx++);
        drawRoundRect(ctx, rightX + 20, fy, rightW - 40, 62, 6, THEME.BG_DEEP, THEME.INK_LINE, 1.5);
        drawText(ctx, fitText(ctx, t('roster.fax_unsold', { name: fl.playerName, age: fl.age, ca: fl.ca }), rightW - 196, 13, true), rightX + 30, fy + 22, { size: 13, bold: true, color: THEME.TX2 });
        drawText(ctx, fitText(ctx, t('roster.fax_unsold_sub'), rightW - 196, 11.5), rightX + 30, fy + 44, { size: 11.5, color: THEME.TX3 });
        const relFee = league.getPlayerReleaseFee(fl.playerId);
        drawButton(ctx, hits, rightX + rightW - 166, fy + 14, 136, 34, t('roster.btn_release_fee', { fee: formatFunds(relFee) }), () => {
          const res = league.releaseListedPlayer(fl.playerId);
          if (res.ok) {
            SoundEngine.playClick();
            actions.onSave();
            actions.onToast?.(t('roster.toast_release_ok', { fee: formatFunds(res.fee ?? relFee), name: res.playerName ?? fl.playerName }), THEME.GOLD_LIGHT);
          } else {
            actions.onToast?.(res.reason || t('roster.toast_sell_fail'), THEME.RED_LIGHT);
          }
        }, { variant: 'danger', disabled: !isWindowOpen || funds < relFee, fontSize: 11.5 });
      }
    }

    drawButton(ctx, hits, rightX + 20, panelY + panelH - 54, rightW - 40, 38, t('roster.btn_go_list'), () => {
      SoundEngine.playClick();
      this.setSubTab('roster');
    }, { variant: 'primary', fontSize: 12.5 });
  }

  private renderBrokerAndTrainingTab(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onInspectPlayer: (p: DraftPlayer) => void;
      onSave: () => void;
      onToast?: (msg: string, color?: string) => void;
    },
    baseX: number,
    totalW: number,
    panelY: number,
    panelH: number,
    isWindowOpen: boolean
  ): void {
    const club = league.getUserClub();
    const funds = league.getClubFunds();
    const roster = league.getClubRoster();
    const tm = league.getTransferMarketState();

    // 绿绒经理人行政办公桌底板
    drawPrintCard(ctx, baseX, panelY, totalW, panelH, { paper: false, topBandColor: THEME.BRASS, radius: 10 });
    drawRoundRect(ctx, baseX + 14, panelY + 14, totalW - 28, panelH - 28, 8, '#133829', 'rgba(216, 168, 66, 0.45)', 2);
    drawBadge(ctx, baseX + 28, panelY + 26, 232, 24, t('roster.hotline_badge'), '#0D261C', THEME.GOLD_LIGHT);
    drawText(ctx, t('roster.funds_label', { funds: formatFunds(funds) }), baseX + totalW - 28, panelY + 38, {
      size: 14,
      bold: true,
      color: THEME.LIME,
      align: 'right',
      mono: true,
    });

    const pending = tm.pendingBrokerResult;
    if (pending) {
      const p = pending.player;
      const pDisp = getPlayerDisplayName(p);
      const meta = BROKER_TIER_META[pending.outcome];
      const cardW = Math.min(760, totalW - 96);
      const cardX = baseX + Math.floor((totalW - cardW) / 2);
      const cardY = panelY + 76;
      const elapsedMs = this.brokerRevealStartMs > 0 ? performance.now() - this.brokerRevealStartMs : 9999;
      const revealScale = elapsedMs < 360 ? 0.86 + 0.14 * easeOutBack(Math.min(1, elapsedMs / 360)) : 1;

      ctx.save();
      if (revealScale < 0.999) {
        ctx.translate(cardX + cardW / 2, cardY + 178);
        ctx.scale(revealScale, revealScale);
        ctx.translate(-(cardX + cardW / 2), -(cardY + 178));
      }
      drawPrintCard(ctx, cardX, cardY, cardW, 386, { paper: true, topBandColor: meta.color, radius: 10, shadowOffset: 8 });
      if (pending.outcome === 'superstar' || pending.outcome === 'gem') {
        drawFoilShimmer(ctx, cardX, cardY, cardW, 386, performance.now() / 460, 'rgba(253, 224, 71, 0.28)');
      }
      drawBadge(ctx, cardX + 24, cardY + 18, 220, 26, t(meta.labelKey), meta.bg, meta.color);
      const stampMap: Record<BrokerOutcomeTier, { text: string; col: string }> = {
        superstar: { text: t('roster.stamp_superstar'), col: THEME.VERMILION },
        gem: { text: t('roster.stamp_gem'), col: THEME.VIOLET },
        solid: { text: t('roster.stamp_solid'), col: THEME.COBALT },
        bust: { text: t('roster.stamp_bust'), col: THEME.PAPER_MUTED },
      };
      const stp = stampMap[pending.outcome];
      drawStamp(ctx, stp.text, cardX + cardW - 76, cardY + 40, stp.col, -10, 0.86);
      ctx.restore();

      drawPlayerAvatar(ctx, cardX + 28, cardY + 64, 90, 114, p, club, { radius: 8 });
      drawBadge(ctx, cardX + 134, cardY + 68, 30, 22, p.tier, tierColor(p.tier));
      drawBadge(ctx, cardX + 170, cardY + 68, 46, 22, p.role, THEME.INK_LINE, THEME.PAPER_CREAM);
      drawBadge(ctx, cardX + 222, cardY + 68, 52, 22, t('player.age_val', { age: p.age }), THEME.PAPER_WARM, THEME.PAPER_INK);
      drawPlayerTraitStrip(ctx, p, cardX + 284, cardY + 79, { size: 22, step: 24, align: 'left', maxCount: 5 });
      drawText(ctx, pDisp, cardX + 134, cardY + 114, { size: 24, bold: true, color: THEME.PAPER_INK });
      drawText(ctx, t('roster.broker_stats', { ca: p.ca, pa: p.pa ?? p.ca, val: formatFunds(p.marketValue ?? p.cost) }), cardX + 134, cardY + 146, {
        size: 14.5,
        bold: true,
        color: THEME.VERMILION,
        mono: true,
      });
      const bTraits = p.traits && p.traits.length > 0 ? p.traits.map(tr => tTrait(tr)).join(' · ') : t('roster.broker_std');
      drawText(ctx, t('roster.broker_traits', { traits: bTraits }), cardX + 134, cardY + 172, { size: 13, color: THEME.PAPER_MUTED });

      drawRoundRect(ctx, cardX + 24, cardY + 204, cardW - 48, 72, 8, THEME.PAPER_WARM, THEME.INK_LINE, 1.4);
      drawText(ctx, t('roster.broker_transcript'), cardX + 38, cardY + 222, { size: 12, bold: true, color: '#9A6B12' });
      drawWrappedText(ctx, pending.note, cardX + 38, cardY + 242, cardW - 76, 18, { size: 13, color: THEME.PAPER_INK, maxLines: 2 });

      const actW = Math.floor((cardW - 60) / 2);
      drawButton(ctx, hits, cardX + 24, cardY + 300, actW, 50, t('roster.broker_sign_btn'), () => {
        const res = league.resolveBrokerResult('sign');
        if (res.ok && res.player) {
          SoundEngine.playGoalCheer();
          actions.onSave();
          actions.onToast?.(t('roster.toast_broker_signed', { name: getPlayerDisplayName(res.player), ca: res.player.ca }), THEME.GREEN);
        } else {
          actions.onToast?.(res.reason || t('roster.toast_broker_sign_fail'), THEME.RED_LIGHT);
        }
      }, { variant: 'green', disabled: roster.length >= MAX_CLUB_ROSTER, fontSize: 13.5 });

      drawButton(ctx, hits, cardX + 36 + actW, cardY + 300, actW, 50, t('roster.broker_flip_btn', { amt: formatFunds(pending.sellPrice) }), () => {
        const res = league.resolveBrokerResult('sell');
        if (res.ok) {
          SoundEngine.playClick();
          actions.onSave();
          actions.onToast?.(t('roster.toast_broker_flipped', { amt: formatFunds(res.revenue ?? pending.sellPrice) }), THEME.GOLD_LIGHT);
        } else {
          actions.onToast?.(res.reason || t('roster.toast_sell_fail'), THEME.RED_LIGHT);
        }
      }, { variant: 'gold', fontSize: 13.5 });

      drawButton(ctx, hits, cardX + cardW - 134, cardY + 66, 110, 32, t('roster.broker_view_attrs'), () => {
        SoundEngine.playClick();
        actions.onInspectPlayer(p);
      }, { variant: 'ghost', fontSize: 12 });
      return;
    }

    const posOpts: Array<'ALL' | 'ATT' | 'MID' | 'DEF' | 'GK'> = ['ALL', 'ATT', 'MID', 'DEF', 'GK'];
    const styleOpts: Array<'ALL' | 'tiki_taka' | 'gegenpress' | 'counter' | 'wing_play' | 'park_bus'> = ['ALL', 'tiki_taka', 'gegenpress', 'counter', 'wing_play', 'park_bus'];
    const posLbl = this.brokerPosFilter === 'ALL'
      ? t('roster.broker_filter_pos_all')
      : t('roster.broker_filter_pos', { pos: this.brokerPosFilter });
    const styleLbl = this.brokerStyleFilter === 'ALL'
      ? t('roster.broker_filter_style_all')
      : t('roster.broker_filter_style', { style: t(`style.${this.brokerStyleFilter}`) });
    const filterCount = (this.brokerPosFilter !== 'ALL' ? 1 : 0) + (this.brokerStyleFilter !== 'ALL' ? 1 : 0);
    const priceMul = Math.pow(2, filterCount);
    const smallCost = 220 * priceMul;
    const largeCost = 450 * priceMul;
    const brokerOpts = {
      posLine: this.brokerPosFilter === 'ALL' ? undefined : this.brokerPosFilter,
      style: this.brokerStyleFilter === 'ALL' ? undefined : this.brokerStyleFilter,
    };

    drawButton(ctx, hits, baseX + 28, panelY + 52, 168, 30, posLbl, () => {
      SoundEngine.playClick();
      this.brokerPosFilter = posOpts[(posOpts.indexOf(this.brokerPosFilter) + 1) % posOpts.length];
    }, { variant: this.brokerPosFilter !== 'ALL' ? 'gold' : 'ghost', fontSize: 12 });
    drawButton(ctx, hits, baseX + 206, panelY + 52, 198, 30, styleLbl, () => {
      SoundEngine.playClick();
      this.brokerStyleFilter = styleOpts[(styleOpts.indexOf(this.brokerStyleFilter) + 1) % styleOpts.length];
    }, { variant: this.brokerStyleFilter !== 'ALL' ? 'gold' : 'ghost', fontSize: 12 });
    drawBadge(ctx, baseX + 416, panelY + 56, 200, 22, t('roster.broker_mul_badge', { mul: priceMul }), THEME.BG_DEEP, priceMul > 1 ? THEME.GOLD_LIGHT : THEME.LIME);

    const phoneGap = 24;
    const phoneW = Math.floor((totalW - 80 - phoneGap) / 2);
    const phoneH = 402;
    const drawDeskPhone = (
      x: number,
      y: number,
      w: number,
      h: number,
      opts: {
        title: string;
        priceLabel: string;
        subTag: string;
        bodyColor: string;
        accentColor: string;
        ledColor: string;
        blinkPhase: number;
        lines: string[];
        btnText: string;
        disabled: boolean;
        variant: 'primary' | 'gold';
        onDial: () => void;
      }
    ) => {
      drawPrintCard(ctx, x, y, w, h, { paper: false, topBandColor: opts.accentColor, radius: 12, shadowOffset: 6 });
      const ledOn = Math.sin(this.animClock * 4.5 + opts.blinkPhase) > -0.2;
      const artX = x + 22;
      const artY = y + 18;
      const artW = w - 44;
      const artH = 142;
      const phoneArtDrawn = drawCoverPropArt(ctx, 'office_broker_phone', artX, artY, artW, artH, 8, 0.96);
      if (phoneArtDrawn) {
        if (opts.variant === 'gold') {
          drawFoilShimmer(ctx, artX, artY, artW, artH, this.animClock * 0.7, 'rgba(253, 224, 71, 0.22)');
        }
        drawRoundRect(ctx, artX, artY, artW, artH, 8, undefined, opts.accentColor, 2.2);
        // 左上角呼吸信号灯状态条
        drawRoundRect(ctx, artX + 10, artY + 10, 128, 24, 4, 'rgba(10, 26, 20, 0.88)', opts.accentColor, 1.4);
        ctx.save();
        ctx.beginPath();
        ctx.arc(artX + 24, artY + 22, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = ledOn ? opts.ledColor : 'rgba(255,255,255,0.22)';
        ctx.fill();
        ctx.restore();
        drawText(ctx, opts.variant === 'gold' ? t('roster.line_vip') : t('roster.line_std'), artX + 35, artY + 22, {
          size: 12,
          bold: true,
          color: opts.accentColor,
          mono: true,
          rawSize: true,
        });
      } else {
        // 资源加载前的复古电话矢量兜底
        const px0 = x + w / 2;
        const py0 = y + 96;
        drawRoundRect(ctx, px0 - 78, py0 - 44, 156, 26, 12, opts.bodyColor, THEME.INK_LINE, 2);
        drawRoundRect(ctx, px0 - 82, py0 - 48, 32, 34, 8, opts.bodyColor, opts.accentColor, 2);
        drawRoundRect(ctx, px0 + 50, py0 - 48, 32, 34, 8, opts.bodyColor, opts.accentColor, 2);
        drawRoundRect(ctx, px0 - 66, py0 - 16, 132, 74, 10, opts.bodyColor, opts.accentColor, 2);
        ctx.save();
        ctx.beginPath();
        ctx.arc(px0, py0 + 26, 22, 0, Math.PI * 2);
        ctx.fillStyle = '#0F172A';
        ctx.fill();
        ctx.strokeStyle = opts.accentColor;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(px0, py0 + 26, 9, 0, Math.PI * 2);
        ctx.fillStyle = opts.accentColor;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px0 - 44, py0 - 2, 5, 0, Math.PI * 2);
        ctx.fillStyle = ledOn ? opts.ledColor : 'rgba(255,255,255,0.18)';
        ctx.fill();
        ctx.restore();
      }

      drawText(ctx, opts.title, x + w / 2, y + 180, { size: 18, bold: true, color: THEME.PAPER_CREAM, align: 'center' });
      drawBadge(ctx, x + w / 2 - 84, y + 198, 168, 22, opts.subTag, THEME.BG_DEEP, opts.accentColor);

      drawRoundRect(ctx, x + 22, y + 232, w - 44, 102, 8, 'rgba(10, 26, 20, 0.55)', 'rgba(216, 168, 66, 0.25)', 1.2);
      opts.lines.forEach((ln, li) => {
        drawText(ctx, ln, x + 34, y + 252 + li * 26, {
          size: 12.5,
          bold: li === 1,
          color: li === 1 ? THEME.GOLD_LIGHT : THEME.TX1,
        });
      });

      drawButton(ctx, hits, x + 22, y + h - 58, w - 44, 44, opts.btnText, opts.onDial, {
        variant: opts.variant,
        disabled: opts.disabled,
        fontSize: 13.5,
      });
    };

    const smallDisabled = !isWindowOpen || funds < smallCost;
    drawDeskPhone(baseX + 28, panelY + 94, phoneW, phoneH, {
      title: t('roster.line1_title', { cost: formatFunds(smallCost) }),
      priceLabel: formatFunds(smallCost),
      subTag: t('roster.line1_sub'),
      bodyColor: '#334155',
      accentColor: '#38BDF8',
      ledColor: '#F59E0B',
      blinkPhase: 0,
      lines: [
        t('roster.line1_p1'),
        t('roster.line1_p2'),
        t('roster.line1_p3'),
      ],
      btnText: !isWindowOpen ? t('roster.line_closed') : t('roster.line1_btn', { cost: formatFunds(smallCost) }),
      disabled: smallDisabled,
      variant: 'primary',
      onDial: () => {
        const res = league.openBrokerPackage('small', brokerOpts);
        if (res.ok && res.result) {
          this.brokerRevealStartMs = performance.now();
          SoundEngine.playPackRip();
          SoundEngine.playFanfare();
          actions.onSave();
          actions.onToast?.(t('roster.toast_line1_ok', { name: getPlayerDisplayName(res.result.player), ca: res.result.player.ca }), BROKER_TIER_META[res.result.outcome].color);
        } else {
          actions.onToast?.(res.reason || t('roster.toast_call_fail'), THEME.RED_LIGHT);
        }
      },
    });

    const largeDisabled = !isWindowOpen || funds < largeCost;
    drawDeskPhone(baseX + 28 + phoneW + phoneGap, panelY + 94, phoneW, phoneH, {
      title: t('roster.line2_title', { cost: formatFunds(largeCost) }),
      priceLabel: formatFunds(largeCost),
      subTag: t('roster.line2_sub'),
      bodyColor: '#5C4418',
      accentColor: THEME.GOLD_LIGHT,
      ledColor: '#EF4444',
      blinkPhase: 1.8,
      lines: [
        t('roster.line2_p1'),
        t('roster.line2_p2'),
        t('roster.line2_p3'),
      ],
      btnText: !isWindowOpen ? t('roster.line_closed') : t('roster.line2_btn', { cost: formatFunds(largeCost) }),
      disabled: largeDisabled,
      variant: 'gold',
      onDial: () => {
        const res = league.openBrokerPackage('large', brokerOpts);
        if (res.ok && res.result) {
          this.brokerRevealStartMs = performance.now();
          SoundEngine.playPackRip();
          SoundEngine.playFanfare();
          actions.onSave();
          actions.onToast?.(t('roster.toast_line2_ok', { name: getPlayerDisplayName(res.result.player), ca: res.result.player.ca }), BROKER_TIER_META[res.result.outcome].color);
        } else {
          actions.onToast?.(res.reason || t('roster.toast_call_fail'), THEME.RED_LIGHT);
        }
      },
    });
  }

  private renderNegotiationModal(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onSave: () => void;
      onToast?: (msg: string, color?: string) => void;
    }
  ): void {
    const tm = league.getTransferMarketState();
    const neg = tm.activeNegotiation;
    if (!neg || neg.status !== 'open') return;

    ctx.fillStyle = 'rgba(7, 13, 20, 0.84)';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    hits.clear();

    const mw = 620;
    const mh = 390;
    const mx = Math.round((THEME.W - mw) / 2);
    const my = Math.round((THEME.H - mh) / 2);
    const club = league.getUserClub();
    const p = neg.player;
    const pName = getPlayerDisplayName(p);
    const isClear = (p.scoutFogLevel ?? 0) >= 2;
    const effAsk = neg.sellOnEnabled ? Math.round(neg.askingPrice * 0.85) : neg.askingPrice;
    const lowAmt = Math.max(1, Math.round(effAsk * 0.84));
    const midAmt = Math.max(1, Math.round(effAsk * 0.91));
    const fullAmt = effAsk;
    const funds = league.getClubFunds();

    drawPrintCard(ctx, mx, my, mw, mh, {
      paper: false,
      topBandColor: neg.mode === 'loan' ? THEME.COBALT : THEME.BRASS,
      radius: 10,
      shadowOffset: 8,
      strokeColor: THEME.BORDER_GOLD,
      lineWidth: 2,
    });
    hits.add(mx, my, mw, mh, () => {});

    const titleKey = neg.mode === 'loan' ? 'roster.neg_title_loan' : 'roster.neg_title_buy';
    drawText(ctx, t(titleKey, { name: pName, role: p.role }), mx + 24, my + 34, { size: 18, bold: true, color: THEME.GOLD_LIGHT });
    drawButton(ctx, hits, mx + mw - 110, my + 16, 88, 32, t('roster.neg_cancel'), () => {
      league.cancelNegotiation();
      SoundEngine.playClick();
      actions.onSave();
    }, { variant: 'ghost', fontSize: 12 });

    drawPlayerAvatar(ctx, mx + 24, my + 62, 64, 78, p, club, { radius: 6, showFrame: true });
    drawText(ctx, t('roster.neg_seller', { club: neg.sellerClubName, tier: neg.sellerTier, ask: formatFunds(effAsk) }), mx + 104, my + 78, {
      size: 13.5,
      bold: true,
      color: THEME.TX1,
    });
    const caPaStr = isClear
      ? `CA ${p.ca} / PA ${p.pa ?? p.ca}`
      : (p.scoutFogLevel ?? 0) === 1
        ? `CA ${p.ca} / PA ${p.paEstMin ?? p.ca}~${p.paEstMax ?? (p.pa ?? p.ca)}`
        : `CA ~${Math.round(p.ca / 5) * 5} / PA ???`;
    drawText(ctx, `${t('player.age_val', { age: p.age })} · ${caPaStr}`, mx + 104, my + 102, { size: 12.5, color: THEME.GOLD_LIGHT, mono: true });
    drawPlayerTraitStrip(ctx, p, mx + mw - 26, my + 102, { size: 20, step: 22, align: 'right', maxCount: 4, includeHidden: isClear });

    // 3 格耐心进度条
    drawText(ctx, t('roster.neg_patience', { cur: neg.patience, max: neg.maxPatience }), mx + 104, my + 128, { size: 12, bold: true, color: THEME.TX2 });
    for (let i = 0; i < neg.maxPatience; i++) {
      const filled = i < neg.patience;
      drawRoundRect(ctx, mx + 240 + i * 38, my + 119, 32, 14, 4, filled ? (neg.patience === 1 ? THEME.VERMILION : THEME.LIME) : THEME.BG_DEEP, THEME.BORDER, 1.2);
    }

    // 上轮反馈框
    drawRoundRect(ctx, mx + 24, my + 156, mw - 48, 56, 6, THEME.BG_DEEP, THEME.BORDER, 1.2);
    if (neg.lastFeedback) {
      drawWrappedText(ctx, neg.lastFeedback, mx + 36, my + 178, mw - 72, 18, { size: 12.5, color: '#FDE68A', maxLines: 2 });
    } else {
      drawText(ctx, t('roster.neg_opening_hint'), mx + 36, my + 184, { size: 12.5, color: THEME.TX2 });
    }

    // 20% 二转分成开关（仅买断模式且 age <= 24）
    if (neg.mode === 'buy' && p.age <= 24) {
      drawButton(ctx, hits, mx + 24, my + 228, mw - 48, 36, `${neg.sellOnEnabled ? '✓ ' : ''}${t('roster.neg_sellon_btn')}`, () => {
        const res = league.toggleNegotiationSellOn();
        if (res.ok) {
          SoundEngine.playClick();
          actions.onSave();
        } else {
          actions.onToast?.(res.reason || '', THEME.RED_LIGHT);
        }
      }, { active: neg.sellOnEnabled, variant: neg.sellOnEnabled ? 'gold' : 'ghost', fontSize: 12.5 });
    }

    // 三档快捷报价
    const bidY = my + mh - 74;
    const bw = Math.floor((mw - 68) / 3);
    const handleBid = (tier: 'low' | 'mid' | 'full') => {
      const res = league.submitNegotiationBid(tier);
      if (!res.ok) {
        actions.onToast?.(res.reason || '', THEME.RED_LIGHT);
        return;
      }
      actions.onSave();
      if (res.status === 'accepted') {
        league.markTutorialStep('transfer_hub');
        this.hereWeGoStamp = { playerName: pName, until: performance.now() + 1800 };
        SoundEngine.playGoalCheer();
        actions.onToast?.(res.message || '', THEME.GREEN);
      } else if (res.status === 'collapsed') {
        SoundEngine.playClick();
        actions.onToast?.(res.message || '', THEME.RED_LIGHT);
      } else {
        SoundEngine.playClick();
        actions.onToast?.(res.message || '', THEME.GOLD_LIGHT);
      }
    };

    drawButton(ctx, hits, mx + 24, bidY, bw, 42, t('roster.neg_bid_low', { amt: formatFunds(lowAmt) }), () => handleBid('low'), {
      variant: 'ghost',
      disabled: funds < lowAmt,
      fontSize: 12,
    });
    drawButton(ctx, hits, mx + 34 + bw, bidY, bw, 42, t('roster.neg_bid_mid', { amt: formatFunds(midAmt) }), () => handleBid('mid'), {
      variant: 'primary',
      disabled: funds < midAmt,
      fontSize: 12,
    });
    drawButton(ctx, hits, mx + 44 + bw * 2, bidY, bw, 42, t('roster.neg_bid_full', { amt: formatFunds(fullAmt) }), () => handleBid('full'), {
      variant: 'green',
      disabled: funds < fullAmt,
      fontSize: 12,
    });
  }
}
