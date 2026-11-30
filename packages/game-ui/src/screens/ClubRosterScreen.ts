/**
 * 统一「引援中心」与俱乐部大名单管理
 * 4 页签：一线队名单与榜单 / 青训学院 (U19迷雾与成长) / 转会市场 (迷雾考察与买卖竞拍) / 经纪人密荐与私教特训
 * - 夏窗 (SUMMER_WINDOW)：3 核心开包后 11 人进夏窗，买/提拔/密荐/免签凑够 26 人即可开启赛季
 * - 冬窗 (WINTER_WINDOW)：第 17 轮半程开启，青训自然成长与迷雾更新，可交易补强后关闭进入下半程
 * - 常规赛 (REGULAR_SEASON)：锁窗禁止交易，但可随时浏览及付费球探考察迷雾
 */

import { LeagueManager, MAX_CLUB_ROSTER, SEASON_SQUAD_SIZE } from '../../../core/src/LeagueManager';
import { BrokerOutcomeTier, DraftPlayer } from '../../../core/src/types';
import { ArtAssetId, AssetLoader } from '../AssetLoader';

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
import { drawIcon, IconName } from '../VectorIcons';

type PosFilter = 'ALL' | 'GK' | 'DEF' | 'MID' | 'ATT';
type LeaderboardTab = 'goals' | 'assists' | 'defense' | 'distance' | 'passes' | 'gk';
type SortMode = 'ca' | 'pa' | 'age' | 'goals' | 'distance';
export type RosterSubTab = 'roster' | 'academy' | 'market' | 'sinks';

const LB_TABS: Array<{ key: LeaderboardTab; label: string }> = [
  { key: 'goals', label: '射手榜' },
  { key: 'assists', label: '助攻榜' },
  { key: 'defense', label: '抢断解围' },
  { key: 'distance', label: '场均跑动' },
  { key: 'passes', label: '场均传球' },
  { key: 'gk', label: '扑救/零封' },
];

const BROKER_TIER_META: Record<BrokerOutcomeTier, { label: string; bg: string; color: string }> = {
  superstar: { label: '★ 绝世巨星降临 ★', bg: '#78350F', color: '#FDE047' },
  gem: { label: '◆ 慧眼捡漏妖人 ◆', bg: '#4C1D95', color: '#E9D5FF' },
  solid: { label: '● 合格即战力 ●', bg: '#0C4A6E', color: '#7DD3FC' },
  bust: { label: '✕ 经纪人水货 ✕', bg: '#7F1D1D', color: '#FCA5A5' },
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
    shortLabel: '① 档案墙',
    propTitle: '档案柜 · 一线队与特训',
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
    shortLabel: '② 转会传真',
    propTitle: '公告板 · 转会与传真',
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
    shortLabel: '③ 青训录像',
    propTitle: 'VHS 录像架 · 青训试训',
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
    shortLabel: '④ 经纪人专线',
    propTitle: '加密电话 · 经纪人专线',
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
        statusText = isUrgent ? `还差 ${needCount} 人待注册!` : `一线队 ${displayRoster.length}/${SEASON_SQUAD_SIZE} · 特训`;
      } else if (spot.tab === 'market') {
        isUrgent = pendingFaxCount > 0;
        statusText = isUrgent ? `${pendingFaxCount} 份新传真待签!` : `挂牌货架 ${tm.marketPool.length} 人`;
      } else if (spot.tab === 'academy') {
        const expiring = ya.candidates.some(p => p.age >= 19);
        isUrgent = expiring;
        statusText = expiring ? `有 19 岁超龄预警!` : `${ya.candidates.length} 盘试训录像带`;
      } else {
        isUrgent = !!tm.pendingBrokerResult;
        statusText = isUrgent ? '加密来电待决!' : winState.isOpen ? '2 条专线待机中' : '休窗待机中';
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
      drawText(ctx, spot.propTitle, cardX + 10, cardY + 19, {
        size: 13,
        bold: true,
        color: THEME.PAPER_INK,
        rawSize: true,
      });
      drawText(ctx, statusText, cardX + 10, cardY + 37, {
        size: 12,
        bold: isUrgent,
        color: isUrgent ? THEME.VERMILION : '#15803D',
        rawSize: true,
      });
      drawText(ctx, '点击 ›', cardX + tagW - 10, cardY + 37, {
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
          ? `夏季转会窗开放 · 已凑齐 ${displayRoster.length}/${SEASON_SQUAD_SIZE} 人，点房间物件继续微调或立即开赛`
          : `夏季转会窗开放 · 当前 ${displayRoster.length}/${SEASON_SQUAD_SIZE} 人（还差 ${needCount} 人）· 点击光环物件引援`,
        baseX + 16,
        barY + 24,
        { size: 13, bold: true, color: ready ? THEME.LIME : THEME.GOLD_LIGHT }
      );
      if (!ready) {
        drawButton(ctx, hits, baseX + totalW - 404, barY + 7, 214, 34, `免签青年队补齐 (${needCount}人)`, () => {
          const res = league.signFreeAcademyFill(true);
          if (res.ok) {
            SoundEngine.playClick();
            actions.onSave();
            actions.onToast?.(`已免签 ${res.added} 名青年队球员补齐至 26 人大名单！`, THEME.LIME);
          } else {
            actions.onToast?.(res.reason || '补齐失败', THEME.RED_LIGHT);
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
        ready ? '完成注册 · 开赛 ▶' : `差 ${needCount} 人开赛`,
        () => {
          const res = league.finishSummerWindowAndStartSeason();
          if (res.ok) {
            SoundEngine.playFanfare();
            actions.onSave();
            if (actions.onSeasonStarted) actions.onSeasonStarted();
            else actions.onStartSeasonFromRoster();
          } else {
            actions.onToast?.(res.reason || '无法开赛', THEME.RED_LIGHT);
          }
        },
        { variant: ready ? 'gold' : 'ghost', disabled: !ready, fontSize: 12.5, icon: 'play' }
      );
    } else if (isWinter) {
      drawText(ctx, '冬季转会窗开放 · 点击房间内光环物件进行买卖、提拔或拨通经纪人专线', baseX + 16, barY + 24, {
        size: 13,
        bold: true,
        color: '#7DD3FC',
      });
      drawButton(ctx, hits, baseX + totalW - 198, barY + 7, 188, 34, '关闭冬窗 · 下半程 ▶', () => {
        const res = league.closeWinterWindow();
        if (res.ok) {
          SoundEngine.playClick();
          actions.onSave();
          actions.onWinterClosed?.();
        } else {
          actions.onToast?.(res.reason || '无法关闭冬窗', THEME.RED_LIGHT);
        }
      }, { variant: 'gold', fontSize: 12.5, icon: 'play' });
    } else {
      const nextHint = winState.roundsToNextWindow > 0 ? `距冬季转会窗还有 ${winState.roundsToNextWindow} 轮` : '冬窗已过，下个窗口为赛季末夏窗';
      drawIcon(ctx, 'lock', baseX + 22, barY + 24, 14, '#FCA5A5');
      drawText(
        ctx,
        `转会窗已关闭（${nextHint}）· 点击光环物件仍可进行一线队特训与球探揭雾`,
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
    if (tab === 'goals') return { score: s.goals ?? 0, text: `${s.goals ?? 0} 球` };
    if (tab === 'assists') return { score: s.assists ?? 0, text: `${s.assists ?? 0} 助` };
    if (tab === 'defense') {
      const def = (s.tackles ?? 0) + (s.interceptions ?? 0);
      return { score: def, text: `${def} 次` };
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
    return { score: gkScore, text: `${s.saves ?? 0}扑 · ${s.cleanSheets ?? 0}零` };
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
      onInspectPlayer: (p: DraftPlayer, opts?: { scoutFog?: boolean; revealCount?: number }) => void;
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
      roster: 'MANAGER OFFICE · ZONE 1 · 一线队档案墙与训练计划夹板',
      market: 'MANAGER OFFICE · ZONE 2 · 软木球探公告板与截止日传真机',
      academy: 'MANAGER OFFICE · ZONE 3 · U19 青训试训录像带架',
      sinks: 'MANAGER OFFICE · ZONE 4 · 经理人绿绒桌与加密专线电话',
    };

    drawBroadcastHeader(ctx, hits, {
      kicker: this.viewMode === 'overview' ? 'MANAGER OFFICE · 点击房间内光环物件进入对应操作台' : kickerMap[this.subTab],
      title: `${club.name} · 经理人办公室`,
      club,
      badge: `${winState.label} · ${displayRoster.length}/${SEASON_SQUAD_SIZE}人`,
      metaPoints: st.metaPointsTotal,
      clubFunds: league.getClubFunds(),
      showSoundToggle: true,
      transparentBg: true,
      rightAction: hasRail || isSummer || isWinter ? undefined : { label: '返回', variant: 'ghost', onClick: actions.onBack },
    });

    if (hasRail && actions.onNavigate) {
      drawNavRail(ctx, hits, actions.activeRailTab ?? 'transfer_hub', actions.onNavigate);
    }

    const pendingFaxCount = league.getPendingPoachOffers().length + tm.listings.reduce((s, l) => s + l.offers.length, 0);

    // ==================== 全景拟物总览模式：4 物件脉冲光环 + 常驻浮签（移动端免悬停友好） ====================
    if (this.viewMode === 'overview') {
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
    drawButton(ctx, hits, baseX, 74, backOverviewW, 32, '◀ 办公室全景', () => {
      this.openOverview(false);
    }, { variant: 'gold', fontSize: 12.5, icon: 'home' });
    hits.addTouchTarget(baseX, 70, backOverviewW, 44, () => {
      SoundEngine.playClick();
      this.openOverview(false);
    });

    const subTabs: Array<[RosterSubTab, string]> = [
      ['roster', `① 档案墙 (${displayRoster.length})`],
      ['market', pendingFaxCount > 0 ? `② 转会传真 (${pendingFaxCount}函!)` : `② 转会市场 (${tm.marketPool.length})`],
      ['academy', `③ 青训录像 (${ya.candidates.length})`],
      ['sinks', tm.pendingBrokerResult ? '④ 加密专线 (来电!)' : '④ 经纪人专线'],
    ];
    const tabsStartX = baseX + backOverviewW + 10;
    const tabsAvailW = totalW - backOverviewW - 10;
    const tabW = Math.floor((tabsAvailW - 24) / 4);
    subTabs.forEach(([tk, tl], ti) => {
      const tx = tabsStartX + ti * (tabW + 8);
      const isHighlight = (tk === 'sinks' && !!tm.pendingBrokerResult && this.subTab !== 'sinks') || (tk === 'market' && pendingFaxCount > 0 && this.subTab !== 'market');
      drawButton(ctx, hits, tx, 74, tabW, 32, tl, () => {
        SoundEngine.playClick();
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
        ? `夏季转会窗开放 · 已凑齐 ${displayRoster.length}/${SEASON_SQUAD_SIZE} 人，可继续微调或立即开启新赛季`
        : `夏季转会窗开放 · 当前 ${displayRoster.length}/${SEASON_SQUAD_SIZE} 人（还差 ${needCount} 人），可引援或免签补齐`;
      drawWrappedText(ctx, bannerMsg, baseX + 16, bannerY + 14, bannerMaxW, 17, {
        size: 13,
        bold: true,
        color: ready ? THEME.LIME : THEME.GOLD_LIGHT,
        maxLines: 2,
      });
      if (!ready) {
        drawButton(ctx, hits, baseX + totalW - 404, bannerY + 5, 214, 34, `免签青年队补齐 (${needCount}人)`, () => {
          const res = league.signFreeAcademyFill(true);
          if (res.ok) {
            SoundEngine.playClick();
            actions.onSave();
            actions.onToast?.(`已免签 ${res.added} 名青年队球员补齐至 26 人大名单！`, THEME.LIME);
          } else {
            actions.onToast?.(res.reason || '补齐失败', THEME.RED_LIGHT);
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
        ready ? '完成注册 · 开赛 ▶' : `差 ${needCount} 人开赛`,
        () => {
          const res = league.finishSummerWindowAndStartSeason();
          if (res.ok) {
            SoundEngine.playFanfare();
            actions.onSave();
            if (actions.onSeasonStarted) actions.onSeasonStarted();
            else actions.onStartSeasonFromRoster();
          } else {
            actions.onToast?.(res.reason || '无法开赛', THEME.RED_LIGHT);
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
        '冬季转会窗开放 · 可进行球员买卖、青训提拔或经纪人密荐',
        baseX + 16,
        bannerY + 14,
        totalW - 228,
        17,
        { size: 13, bold: true, color: '#7DD3FC', maxLines: 2 }
      );
      drawButton(ctx, hits, baseX + totalW - 198, bannerY + 5, 188, 34, '关闭冬窗 · 下半程 ▶', () => {
        const res = league.closeWinterWindow();
        if (res.ok) {
          SoundEngine.playClick();
          actions.onSave();
          actions.onWinterClosed?.();
        } else {
          actions.onToast?.(res.reason || '无法关闭冬窗', THEME.RED_LIGHT);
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
      const nextHint = winState.roundsToNextWindow > 0 ? `距冬季转会窗还有 ${winState.roundsToNextWindow} 轮` : '冬窗已过，下个窗口为赛季末夏窗';
      drawWrappedText(
        ctx,
        `转会窗已关闭（${nextHint}）· 交易/签约/密荐已锁死，仍可球探考察迷雾球员`,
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
    drawButton(ctx, hits, baseX + 12, panelY + 18, switchW, 30, '训练计划夹板', () => {
      SoundEngine.playClick();
      this.rosterLeftMode = 'train';
    }, { active: this.rosterLeftMode === 'train', variant: this.rosterLeftMode === 'train' ? 'primary' : 'ghost', fontSize: 12.5 });
    drawButton(ctx, hits, baseX + 20 + switchW, panelY + 18, switchW, 30, '队内数据榜单', () => {
      SoundEngine.playClick();
      this.rosterLeftMode = 'leaderboard';
    }, { active: this.rosterLeftMode === 'leaderboard', variant: this.rosterLeftMode === 'leaderboard' ? 'gold' : 'ghost', fontSize: 12.5 });

    if (this.rosterLeftMode === 'train') {
      const quota = league.getClubTrainQuota();
      const devilCost = league.getDevilTrainCost();
      drawText(ctx, `常规赛专项特训 · ${quota.used}/${quota.max} 次`, baseX + 16, panelY + 66, { size: 13.5, bold: true, color: THEME.LIME });
      drawText(ctx, `每次 ¥${quota.cost}万（不耗 PT，可触发 75/85 词条觉醒）`, baseX + 16, panelY + 86, { size: 11.5, color: THEME.TX2 });

      const trainPool = [...displayRoster].sort((a, b) => (b.pa ?? b.ca) - (a.pa ?? a.ca) || b.ca - a.ca).slice(0, 6);
      if (!this.devilTargetId || !trainPool.some(p => p.id === this.devilTargetId)) {
        this.devilTargetId = trainPool[0]?.id ?? null;
      }
      trainPool.forEach((p, ti) => {
        const ty = panelY + 102 + ti * 46;
        const isSel = this.devilTargetId === p.id;
        drawRoundRect(ctx, baseX + 12, ty, lbW - 24, 40, 6, isSel ? THEME.BG_PITCH_ALT : THEME.BG_CARD_DARK, isSel ? THEME.LIME : THEME.INK_LINE, isSel ? 2 : 1.3);
        drawBadge(ctx, baseX + 20, ty + 10, 34, 20, p.role, tierColor(p.tier));
        drawText(ctx, fitText(ctx, `${p.name} (${p.age}岁)`, lbW - 150, 12.5, true), baseX + 60, ty + 20, { size: 12.5, bold: true, color: THEME.TX1 });
        drawText(ctx, `${p.ca}/${p.pa ?? p.ca}`, baseX + lbW - 22, ty + 20, { size: 12, bold: true, color: THEME.GOLD_LIGHT, align: 'right', mono: true });
        hits.addTouchTarget(baseX + 12, ty, lbW - 24, 40, () => {
          SoundEngine.playClick();
          this.devilTargetId = p.id;
        });
      });

      const targetP = displayRoster.find(r => r.id === this.devilTargetId);
      const canClubTrain = !!targetP && quota.used < quota.max && funds >= quota.cost;
      const focuses: Array<['attack' | 'playmake' | 'defense' | 'fitness', string]> = [
        ['attack', '射术'],
        ['playmake', '组织'],
        ['defense', '防线'],
        ['fitness', '体能'],
      ];
      const fbW = Math.floor((lbW - 36) / 4);
      focuses.forEach(([fk, fl], fi) => {
        drawButton(ctx, hits, baseX + 12 + fi * (fbW + 4), panelY + 388, fbW, 38, `${fl}+2`, () => {
          if (!targetP) return;
          const res = league.trainPlayer(targetP.id, fk);
          if (res.ok) {
            SoundEngine.playBreakthrough();
            actions.onSave();
            const extra = res.promotedTrait ? ` · 晋升金标【${res.promotedTrait}+】!` : res.awakenedTrait ? ` · 觉醒银标【${res.awakenedTrait}】!` : '';
            actions.onToast?.(`${targetP.name} ${res.gainedText} (CA ${res.oldCA}→${res.newCA})${extra}`, THEME.LIME);
          } else {
            actions.onToast?.(res.reason || '特训失败', THEME.RED_LIGHT);
          }
        }, { variant: canClubTrain ? 'primary' : 'ghost', disabled: !canClubTrain, fontSize: 12 });
      });

      drawRoundRect(ctx, baseX + 12, panelY + 438, lbW - 24, 92, 6, THEME.BG_DEEP, THEME.VERMILION, 1.5);
      drawText(ctx, `魔鬼特训 · 破 PA 上限 (${tm.privateTrainCount}/2)`, baseX + 22, panelY + 458, { size: 12.5, bold: true, color: '#FCA5A5' });
      const trainDisabled = !isWindowOpen || !targetP || funds < devilCost || tm.privateTrainCount >= 2;
      drawButton(
        ctx,
        hits,
        baseX + 20,
        panelY + 476,
        lbW - 40,
        42,
        !isWindowOpen
          ? `冬/夏窗开放 (¥${devilCost}万)`
          : tm.privateTrainCount >= 2
          ? '本季魔鬼特训已满 (2/2)'
          : targetP
          ? `突破【${targetP.name}】PA (¥${devilCost}万)`
          : '请先点选上方球员',
        () => {
          if (!targetP) return;
          const res = league.privateDevilTraining(targetP.id);
          if (res.ok) {
            SoundEngine.playBreakthrough();
            actions.onSave();
            actions.onToast?.(res.note || `魔鬼特训完成：${targetP.name} 实力提升！`, res.paBreak ? THEME.GOLD_LIGHT : THEME.GREEN);
          } else {
            actions.onToast?.(res.reason || '特训失败', THEME.RED_LIGHT);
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
        drawButton(ctx, hits, bx, by, lbTabW, 26, tab.label, () => {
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
        drawText(ctx, fitText(ctx, p.name, lbW - 172, 14.5, true, true), baseX + 80, ry + 15, { size: 14.5, bold: true, color: THEME.TX1 });
        drawText(ctx, `${p.age}岁 · ${p.ca}/${p.pa ?? p.ca}`, baseX + 80, ry + 34, { size: 12, color: THEME.TX2, mono: true });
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
      ['ALL', `全部(${displayRoster.length})`],
      ['GK', '门将'],
      ['DEF', '后卫'],
      ['MID', '中场'],
      ['ATT', '前锋'],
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
      ['age', '年龄'],
      ['goals', '进球'],
      ['distance', '跑动'],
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
      '右上折耳翻牌 · 点卡看档案',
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
    drawBadge(ctx, wallX + 64, advY + 7, 94, 18, '助教引援建议', THEME.VERMILION, THEME.PAPER_CREAM);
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
      if (showBack) {
        drawBadge(ctx, px + 10, py + 12, 42, 18, p.role, THEME.INK_LINE, THEME.PAPER_CREAM);
        drawText(ctx, `${p.name} · 档案背面/挂牌单`, px + 58, py + 21, { size: 13, bold: true, color: THEME.PAPER_INK });
        const secText = p.secondaryRoles && p.secondaryRoles.length > 0 ? p.secondaryRoles.join(' / ') : '无兼职位置';
        drawText(ctx, `兼职: ${secText} · 估值 ${formatFunds(p.marketValue ?? p.cost)}`, px + 10, py + 44, {
          size: 12,
          bold: true,
          color: THEME.PAPER_MUTED,
        });
        const traitsTxt = p.traits && p.traits.length > 0 ? p.traits.join(' · ') : '均衡型球员';
        drawWrappedText(ctx, `特质: ${traitsTxt}`, px + 10, py + 62, cw - 20, 16, {
          size: 12,
          color: THEME.PAPER_INK,
          maxLines: 2,
        });
        const listBtnText = listedEntry
          ? (listedEntry.offers.length > 0 ? `已挂牌(${listedEntry.offers.length}函)` : '本窗流拍')
          : isWindowListed
          ? '本窗已挂'
          : isWindowOpen
          ? '挂牌出售'
          : '锁窗';
        drawButton(ctx, hits, px + 10, py + ch - 38, 72, 30, p.isStarred ? '★收藏' : '☆收藏', () => {
          const next = league.toggleStarPlayer(p.id);
          actions.onSave();
          actions.onToast?.(next ? `已收藏【${p.name}】，换人时将优先置顶` : `已取消收藏【${p.name}】`, next ? THEME.BRASS : THEME.TX2);
        }, { variant: p.isStarred ? 'gold' : 'ghost', fontSize: 11.5 });
        drawButton(ctx, hits, px + 88, py + ch - 38, 86, 30, listBtnText, () => {
          const res = league.listPlayerForAuction(p.id);
          if (res.ok) {
            const cnt = res.listing?.offers.length ?? 0;
            SoundEngine.playClick();
            actions.onSave();
            actions.onToast?.(
              cnt > 0
                ? `已挂牌 ${p.name}，传真室收到 ${cnt} 份报价函！`
                : `${p.name} 挂牌流拍：本窗口暂无下家问津`,
              cnt > 0 ? '#38BDF8' : THEME.TX2
            );
          } else {
            actions.onToast?.(res.reason || '挂牌失败', THEME.RED_LIGHT);
          }
        }, { variant: isWindowListed ? 'ghost' : 'gold', disabled: !isWindowOpen || isWindowListed, fontSize: 11.5 });
        drawButton(ctx, hits, px + 180, py + ch - 38, cw - 190, 30, '详情', () => {
          SoundEngine.playClick();
          actions.onInspectPlayer(p);
        }, { variant: 'primary', fontSize: 11.5 });
      } else {
        drawPlayerAvatar(ctx, px + 10, py + 10, 50, 62, p, club, { radius: 6 });
        drawBadge(ctx, px + 68, py + 10, 22, 18, p.tier, tierColor(p.tier));
        drawBadge(ctx, px + 94, py + 10, 34, 18, p.role, THEME.INK_LINE, THEME.PAPER_CREAM);
        drawBadge(ctx, px + 132, py + 10, 38, 18, `${p.age}岁`, THEME.PAPER_WARM, THEME.PAPER_INK);
        if (isSuspended) drawBadge(ctx, px + 174, py + 10, 34, 18, '停赛', THEME.VERMILION, THEME.PAPER_CREAM);

        if (isWindowListed) {
          const isUnsold = listedEntry && listedEntry.offers.length === 0;
          drawStamp(ctx, isUnsold ? '本窗流拍' : '已挂牌', px + cw - 52, py + ch - 24, isUnsold ? THEME.PAPER_MUTED : THEME.VERMILION, -10, 0.68);
        }

        drawText(ctx, fitText(ctx, p.name, cw - 156, 15.5, true, true), px + 68, py + 41, { size: 15.5, bold: true, color: THEME.PAPER_INK });
        const snap = p.initialSnapshot;
        const caDelta = snap ? p.ca - snap.ca : 0;
        const snapStr = snap && caDelta > 0
          ? `CA ${snap.ca}→${p.ca}(+${caDelta})`
          : `${formatFunds(p.marketValue ?? p.cost)}${isSel ? ' · 首发' : ''}`;
        drawText(ctx, fitText(ctx, snapStr, cw - 156, 12.5, false, true), px + 68, py + 60, {
          size: 12.5,
          bold: true,
          color: isSel ? '#15803D' : THEME.PAPER_MUTED,
        });

        drawText(ctx, `${p.ca}`, px + cw - 30, py + 23, { size: 22, bold: true, italic: true, color: THEME.PAPER_INK, align: 'right', mono: true });
        drawText(ctx, `PA ${paVal}`, px + cw - 30, py + 44, { size: 12, bold: true, color: paVal >= 85 ? THEME.VERMILION : THEME.COBALT, align: 'right', mono: true });

        const keyAttrs: Array<[IconName, string, number]> = p.role === 'GK'
          ? [
              ['stat_gk', '扑救', p.attributes.goalkeeping],
              ['stat_pos', '站位', p.attributes.positioning],
              ['stat_calm', '冷静', p.attributes.composure],
              ['stat_pass', '传球', p.attributes.passing],
            ]
          : [
              ['stat_pace', '速度', p.attributes.pace],
              ['stat_shoot', '射门', p.attributes.shooting],
              ['stat_pass', '传球', p.attributes.passing],
              ['stat_def', '防守', p.attributes.defending],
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
        let lx = px + 12;
        drawText(ctx, `${apps}场`, lx, botY, { size: 12, bold: true, color: THEME.PAPER_MUTED, mono: true });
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
      drawButton(ctx, hits, centerX - 166, panelY + panelH - 38, 100, 30, '上一页', () => {
        this.page = Math.max(0, this.page - 1);
      }, { disabled: this.page === 0, fontSize: 12 });
      drawText(ctx, `第 ${this.page + 1} / ${totalPages} 页 (共 ${filtered.length} 人)`, centerX, panelY + panelH - 23, {
        size: 12.5,
        bold: true,
        color: THEME.TX1,
        align: 'center',
      });
      drawButton(ctx, hits, centerX + 66, panelY + panelH - 38, 100, 30, '下一页', () => {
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
    const countsTxt = `门将${gk.length} · 中卫${cb.length} · 边卫${fb.length} · 中场${mid.length} · 锋线${att.length}`;
    const line1 = gap > 0
      ? `阵型 ${formation} · 距 ${SEASON_SQUAD_SIZE} 人注册还差 ${gap} 人（${countsTxt}）`
      : `阵型 ${formation} · ${roster.length} 人已达标（${countsTxt}）`;

    const needs: string[] = [];
    if (gk.length < 2) needs.push('替补门将');
    if (cb.length < 3) needs.push('中卫轮换');
    if (fb.length < 2) needs.push('边后卫');
    if (mid.length < 5) needs.push('中场厚度');
    if (att.length < 4) needs.push('锋线替补');

    const avgOf = (list: DraftPlayer[]) => (list.length ? Math.round(list.reduce((s, p) => s + p.ca, 0) / list.length) : 0);
    const lineAvgs = [
      { name: '后防', val: avgOf([...cb, ...fb]), count: cb.length + fb.length },
      { name: '中场', val: avgOf(mid), count: mid.length },
      { name: '锋线', val: avgOf(att), count: att.length },
    ].filter(x => x.count > 0).sort((a, b) => a.val - b.val);
    const weakest = lineAvgs[0];
    const u23HighPA = roster.filter(p => p.age <= 23 && (p.pa ?? p.ca) - p.ca >= 8).length;
    const oldAvg = roster.length ? Math.round(roster.reduce((s, p) => s + p.age, 0) / roster.length) : 25;

    let line2 = '';
    if (needs.length > 0) {
      line2 = `急需补全：【${needs.slice(0, 2).join('、')}】；${weakest ? `${weakest.name}均分(${weakest.val})偏低，` : ''}建议优先去转会市场签即战力`;
    } else if (u23HighPA < 3 || oldAvg >= 28) {
      line2 = `阵容已齐但平均年龄偏高(${oldAvg}岁)，建议去青训学院淘 1~2 名 U19 高潜新星接班`;
    } else if (weakest) {
      line2 = `各线人数充足，当前【${weakest.name}】均分(${weakest.val})相对偏低，可针对性升级高 CA 主力`;
    } else {
      line2 = '阵容结构均衡，可按战术偏好在转会市场或经纪人密荐冲击高潜强援';
    }
    return { line1, line2 };
  }

  private renderYouthAcademyTab(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onInspectPlayer: (p: DraftPlayer, opts?: { scoutFog?: boolean; revealCount?: number }) => void;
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
    drawText(ctx, `VHS 试训录像带架 · U19 青训营 (青训 Lv.${acaLv} · 在训 ${ya.candidates.length}/6 盘)`, yaTitleX, panelY + 24, {
      size: 16,
      bold: true,
      color: THEME.GOLD_LIGHT,
    });
    drawText(
      ctx,
      'Lv.0 封条原带 → Lv.1 粗剪集锦 → Lv.2 精剪母带；超 19 岁自动解约补录新生（锁窗期仍可放带初探）',
      yaTitleX,
      panelY + 46,
      { size: 12, color: '#94A3B8' }
    );

    const nextRerollCost = 60 + (ya.paidRefreshesUsed ?? 0) * 30;
    const isFreeReroll = ya.freeRefreshesLeft > 0;
    const rerollLabel = !isWindowOpen
      ? '锁窗不可换带'
      : isFreeReroll
      ? `免费更换试训带 (${ya.freeRefreshesLeft})`
      : `更换试训带 (${formatFunds(nextRerollCost)})`;
    drawButton(ctx, hits, baseX + totalW - 428, panelY + 14, 194, 34, rerollLabel, () => {
      const res = league.rerollYouthProspects(!isFreeReroll);
      if (res.ok) {
        SoundEngine.playClick();
        actions.onSave();
        actions.onToast?.(isFreeReroll ? '已免费更新 U19 试训录像带！' : `已花费 ${formatFunds(res.cost ?? nextRerollCost)} 更新录像带`, '#38BDF8');
      } else {
        actions.onToast?.(res.reason || '刷新失败', THEME.RED_LIGHT);
      }
    }, { variant: 'primary', disabled: !isWindowOpen || (!isFreeReroll && funds < nextRerollCost), fontSize: 12, icon: 'refresh' });

    drawButton(ctx, hits, baseX + totalW - 224, panelY + 14, 204, 34, '海外 U18 母带包 (¥380万)', () => {
      const res = league.buyOverseasYouthPack();
      if (res.ok) {
        SoundEngine.playFanfare();
        actions.onSave();
        actions.onToast?.('海外球探寄回 3 盘全新 U18 试训录像带！', THEME.GOLD_LIGHT);
      } else {
        actions.onToast?.(res.reason || '购买失败', THEME.RED_LIGHT);
      }
    }, { variant: isWindowOpen && funds >= 380 ? 'gold' : 'ghost', disabled: !isWindowOpen || funds < 380, fontSize: 12, icon: 'sparkle' });

    if (ya.candidates.length === 0) {
      drawText(ctx, '录像架已清空，新一批 U19 试训录像将在下个转会窗/季末寄达', baseX + totalW / 2, panelY + 260, {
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
    const ch = 204;

    yaVisible.forEach((p, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = baseX + 20 + col * (cw + gap);
      const cy = panelY + 64 + row * 212;
      const fog = p.scoutFogLevel ?? 0;
      const pa = p.pa ?? p.ca;
      const disc = acaLv >= 5 ? 0.75 : acaLv >= 3 ? 0.85 : 1.0;
      const signCost = Math.round(Math.max(40, (p.ca - 35) * 3.5) * disc);

      // 复古 VHS 炭黑磁带外壳 + 手绘录像带质感底纹
      drawRoundRect(ctx, cx, cy, cw, ch, 8, '#1E242B', fog >= 2 ? THEME.BRASS : '#475569', 2);
      drawCoverPropArt(ctx, 'office_vhs_tape', cx + 2, cy + 2, cw - 4, ch - 4, 6, 0.20);
      // 磁带顶部防滑纹 + 双卷轴透明视窗
      drawRoundRect(ctx, cx + 10, cy + 8, cw - 20, 26, 4, '#0F172A', '#334155', 1);
      const drawReel = (rx: number, ry: number) => {
        ctx.save();
        ctx.beginPath();
        ctx.arc(rx, ry, 9, 0, Math.PI * 2);
        ctx.fillStyle = '#334155';
        ctx.fill();
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(rx, ry, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#F8FAFC';
        ctx.fill();
        ctx.restore();
      };
      drawReel(cx + 34, cy + 21);
      drawReel(cx + cw - 34, cy + 21);
      drawText(ctx, fog === 0 ? 'VHS-RAW · 未拆封试训原带' : fog === 1 ? 'VHS-EDIT · 粗剪集锦带' : 'VHS-MASTER · 精剪球探母带', cx + cw / 2, cy + 21, {
        size: 11,
        bold: true,
        color: fog >= 2 ? THEME.GOLD_LIGHT : '#94A3B8',
        align: 'center',
        mono: true,
      });

      // 中央暖白手写贴纸标签区
      drawRoundRect(ctx, cx + 12, cy + 40, cw - 24, 84, 5, THEME.PAPER_CREAM, THEME.INK_LINE, 1.5);
      // Lv.0 红色封口贴条
      if (fog === 0) {
        drawRoundRect(ctx, cx + 6, cy + 46, 12, 56, 2, THEME.VERMILION);
      }
      drawPlayerAvatar(ctx, cx + 22, cy + 48, 48, 60, p, club, { radius: 5 });
      drawBadge(ctx, cx + 78, cy + 48, 24, 18, fog >= 2 ? p.tier : '?', fog >= 2 ? tierColor(p.tier) : THEME.BG_DEEP, THEME.GOLD_LIGHT);
      drawBadge(ctx, cx + 106, cy + 48, 36, 18, p.role, THEME.INK_LINE, THEME.PAPER_CREAM);
      drawBadge(ctx, cx + 146, cy + 48, 40, 18, `${p.age}岁`, p.age >= 19 ? THEME.VERMILION : THEME.PAPER_WARM, p.age >= 19 ? THEME.PAPER_CREAM : THEME.PAPER_INK);
      drawText(ctx, p.name, cx + 78, cy + 80, { size: 16, bold: true, color: THEME.PAPER_INK });
      drawText(ctx, `特质：${p.traits?.slice(0, 2).join(' · ') || '待放带发掘'}`, cx + 78, cy + 104, { size: 11.5, color: THEME.PAPER_MUTED });

      const caStr = fog === 0 ? 'CA ??' : fog === 1 ? `CA ~${Math.round(p.ca / 5) * 5}` : `CA ${p.ca}`;
      const paStr = fog === 0 ? 'PA ???' : fog === 1 ? `PA ${Math.max(45, pa - 7)}~${Math.min(99, pa + 7)}` : `PA ${pa}`;
      drawText(ctx, caStr, cx + cw - 22, cy + 62, { size: 15, bold: true, italic: true, color: THEME.PAPER_INK, align: 'right', mono: true });
      drawText(ctx, paStr, cx + cw - 22, cy + 82, { size: 12, bold: true, color: fog >= 2 && pa >= 85 ? THEME.VERMILION : THEME.COBALT, align: 'right', mono: true });

      if (fog >= 2) {
        const stampTxt = pa >= 84 ? 'S级妖人!' : pa >= 76 ? '高潜新星' : '母带透明';
        const stampCol = pa >= 84 ? THEME.VERMILION : pa >= 76 ? '#9A6B12' : '#15803D';
        drawStamp(ctx, stampTxt, cx + cw - 66, cy + 106, stampCol, -8, 0.72);
      }

      hits.add(cx, cy, cw, 126, () => {
        SoundEngine.playClick();
        actions.onInspectPlayer(p, { scoutFog: fog < 2, revealCount: fog === 2 ? 10 : fog === 1 ? 6 : 3 });
      });

      const btnW = Math.floor((cw - 32) / 2);
      if (fog < 2) {
        const scoutCost = fog === 0 ? 40 : 90;
        const scoutLbl = fog === 0 ? '拆封放带 (¥40万)' : '精剪解密 (¥90万)';
        drawButton(ctx, hits, cx + 12, cy + 136, btnW, 54, scoutLbl, () => {
          const res = league.scoutYouthProspect(p.id);
          if (res.ok) {
            this.scoutRevealAnims.set(p.id, performance.now());
            SoundEngine.playGoalCheer();
            actions.onSave();
            actions.onToast?.(
              res.newLevel === 1
                ? `已播放粗剪带：${p.name} 显露大致潜力区间！`
                : `精剪母带揭晓：${p.name} CA ${p.ca} / PA ${pa}！`,
              res.newLevel === 1 ? '#38BDF8' : THEME.GOLD_LIGHT
            );
          } else {
            actions.onToast?.(res.reason || '探查失败', THEME.RED_LIGHT);
          }
        }, { variant: fog === 0 ? 'primary' : 'gold', disabled: funds < scoutCost, fontSize: 12 });
      } else {
        drawRoundRect(ctx, cx + 12, cy + 136, btnW, 54, 6, '#14532D', THEME.LIME, 1.4);
        drawText(ctx, '✓ 母带已完全透明', cx + 12 + btnW / 2, cy + 163, { size: 12, bold: true, color: THEME.LIME, align: 'center' });
      }

      const canSign = isWindowOpen && funds >= signCost && roster.length < MAX_CLUB_ROSTER;
      const signLbl = !isWindowOpen ? `锁窗期 (${formatFunds(signCost)})` : `提拔入队 (${formatFunds(signCost)})`;
      drawButton(ctx, hits, cx + 20 + btnW, cy + 136, btnW, 54, signLbl, () => {
        const res = league.signYouthProspect(p.id);
        if (res.ok && res.player) {
          SoundEngine.playGoalCheer();
          actions.onSave();
          actions.onToast?.(`提拔【${res.player.tier}级】${res.player.name} (CA ${res.player.ca} / PA ${res.player.pa ?? res.player.ca})！`, tierColor(res.player.tier));
        } else {
          actions.onToast?.(res.reason || '提拔失败', THEME.RED_LIGHT);
        }
      }, { variant: canSign ? 'green' : 'ghost', disabled: !canSign, fontSize: 12 });
    });

    if (yaTotalPages > 1) {
      const cxMid = baseX + totalW / 2;
      drawButton(ctx, hits, cxMid - 150, panelY + panelH - 42, 92, 30, '上一页', () => {
        this.academyPage = Math.max(0, this.academyPage - 1);
      }, { disabled: this.academyPage === 0, fontSize: 12 });
      drawText(ctx, `${this.academyPage + 1} / ${yaTotalPages} 页`, cxMid, panelY + panelH - 27, { size: 12, color: THEME.TX2, align: 'center' });
      drawButton(ctx, hits, cxMid + 58, panelY + panelH - 42, 92, 30, '下一页', () => {
        this.academyPage = Math.min(yaTotalPages - 1, this.academyPage + 1);
      }, { disabled: this.academyPage >= yaTotalPages - 1, fontSize: 12 });
    }
  }

  private renderTransferMarketTab(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onInspectPlayer: (p: DraftPlayer, opts?: { scoutFog?: boolean; revealCount?: number }) => void;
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

    // 左半区：软木球探公告板（Corkboard + 图钉剪报）
    drawPrintCard(ctx, baseX, panelY, leftW, panelH, { paper: false, topBandColor: '#8B5E3C', radius: 10 });
    drawRoundRect(ctx, baseX + 10, panelY + 10, leftW - 20, panelH - 20, 8, '#4E3524', '#8B5E3C', 2);
    drawText(ctx, `软木球探公告板 (${tm.marketPool.length}份转会剪报)`, baseX + 22, panelY + 28, { size: 15.5, bold: true, color: THEME.GOLD_LIGHT });
    drawText(ctx, `可用资金 ${formatFunds(funds)} · 点剪报看简报`, baseX + 22, panelY + 48, { size: 12, bold: true, color: '#FDE68A', mono: true });

    const isFreeRef = tm.freeRefreshesLeft > 0;
    const refreshCost = isFreeRef ? 0 : 80 + (tm.paidRefreshesUsed ?? 0) * 40;
    const refreshLabel = !isWindowOpen
      ? '锁窗不可刷新'
      : isFreeRef
      ? `免费刷新 (${tm.freeRefreshesLeft})`
      : `刷新 (${formatFunds(refreshCost)})`;
    drawButton(ctx, hits, baseX + leftW - 172, panelY + 18, 150, 34, refreshLabel, () => {
      const res = league.refreshTransferShelf(!isFreeRef);
      if (res.ok) {
        this.marketBuyPage = 0;
        SoundEngine.playClick();
        actions.onSave();
        actions.onToast?.(isFreeRef ? '已免费刷新软木公告板！' : `已花费 ${formatFunds(res.cost ?? refreshCost)} 刷新公告板！`, '#38BDF8');
      } else {
        actions.onToast?.(res.reason || '刷新失败', THEME.RED_LIGHT);
      }
    }, { variant: 'primary', disabled: !isWindowOpen || (!isFreeRef && funds < refreshCost), fontSize: 12, icon: 'refresh' });

    const discountRate = league.getBuyDiscountRate();
    const buyPageSize = 4;
    const buyPages = Math.max(1, Math.ceil(tm.marketPool.length / buyPageSize));
    if (this.marketBuyPage >= buyPages) this.marketBuyPage = buyPages - 1;
    const visibleBuy = tm.marketPool.slice(this.marketBuyPage * buyPageSize, (this.marketBuyPage + 1) * buyPageSize);

    if (tm.marketPool.length === 0) {
      drawText(ctx, '公告板剪报已全部签空，点击右上角刷新！', baseX + leftW / 2, panelY + 260, {
        size: 14,
        color: '#FDE68A',
        align: 'center',
      });
    } else {
      const cardGap = 12;
      const cardW = Math.floor((leftW - 44 - cardGap) / 2);
      const cardH = 202;
      visibleBuy.forEach((p, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const cx = baseX + 22 + col * (cardW + cardGap);
        const cy = panelY + 68 + row * (cardH + 12);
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

        drawPlayerAvatar(ctx, cx + 12, cy + 18, 56, 68, p, club, { radius: 6, showFrame: true });
        drawBadge(ctx, cx + 76, cy + 18, 24, 18, isClear ? p.tier : '?', isClear ? tierColor(p.tier) : THEME.BG_DEEP, THEME.GOLD_LIGHT);
        drawBadge(ctx, cx + 104, cy + 18, 36, 18, p.role, THEME.INK_LINE, THEME.PAPER_CREAM);
        drawBadge(ctx, cx + 144, cy + 18, 40, 18, `${p.age}岁`, THEME.PAPER_WARM, THEME.PAPER_INK);

        drawText(ctx, fitText(ctx, p.name, cardW - 92, 16, true, true), cx + 76, cy + 52, { size: 16, bold: true, color: THEME.PAPER_INK });
        const capStr = isClear ? `CA ${p.ca} / PA ${p.pa ?? p.ca}` : `CA ~${Math.round(p.ca / 5) * 5} / PA ???`;
        drawText(ctx, capStr, cx + 76, cy + 74, { size: 12.5, bold: true, color: isClear ? THEME.COBALT : THEME.PAPER_MUTED, mono: true });

        const traitLine = isClear ? (p.traits?.slice(0, 2).join(' · ') || '即战力拼图') : '球探保密贴封存 · 点卡看初探';
        drawRoundRect(ctx, cx + 12, cy + 98, cardW - 24, 42, 5, 'rgba(30, 41, 59, 0.06)');
        drawWrappedText(ctx, traitLine, cx + 20, cy + 114, cardW - 40, 17, {
          size: 12,
          color: THEME.PAPER_INK,
          maxLines: 2,
        });

        hits.add(cx, cy, cardW, cardH - 50, () => {
          SoundEngine.playClick();
          actions.onInspectPlayer(p, { scoutFog: !isClear, revealCount: isClear ? 10 : 5 });
        });

        const tmRevStart = this.scoutRevealAnims.get(p.id) ?? 0;
        if (tmRevStart > 0 && performance.now() - tmRevStart < 450) {
          drawFoilShimmer(ctx, cx, cy, cardW, cardH, performance.now() / 300, 'rgba(253, 224, 71, 0.35)');
        }

        const btnW = Math.floor((cardW - 30) / 2);
        if (!isClear) {
          drawButton(ctx, hits, cx + 12, cy + cardH - 44, btnW, 34, '揭雾 ¥35万', () => {
            const res = league.scoutTransferPlayer(p.id);
            if (res.ok) {
              this.scoutRevealAnims.set(p.id, performance.now());
              SoundEngine.playGoalCheer();
              actions.onSave();
              actions.onToast?.(`考察揭秘：${p.name} CA ${p.ca} / PA ${p.pa ?? p.ca}！`, THEME.GOLD_LIGHT);
            } else {
              actions.onToast?.(res.reason || '考察失败', THEME.RED_LIGHT);
            }
          }, { variant: 'primary', disabled: funds < 35, fontSize: 12 });
        } else {
          drawStamp(ctx, '已解密 ✓', cx + 12 + btnW / 2, cy + cardH - 27, '#15803D', -6, 0.72);
        }

        drawButton(ctx, hits, cx + 18 + btnW, cy + cardH - 44, btnW, 34, isWindowOpen ? `签 ${formatFunds(price)}` : '锁窗', () => {
          const res = league.buyTransferPlayer(p.id);
          if (res.ok) {
            this.hereWeGoStamp = { playerName: p.name, until: performance.now() + 1800 };
            SoundEngine.playGoalCheer();
            actions.onSave();
            actions.onToast?.(`HERE WE GO! 成功签下 ${p.name}（真实 CA ${p.ca}）！`, THEME.GREEN);
          } else {
            actions.onToast?.(res.reason || '签约失败', THEME.RED_LIGHT);
          }
        }, { variant: canBuy ? 'green' : 'ghost', disabled: !canBuy, fontSize: 12 });
      });
    }

    if (buyPages > 1) {
      const bcX = baseX + leftW / 2;
      drawButton(ctx, hits, bcX - 150, panelY + panelH - 44, 92, 30, '上一页', () => {
        this.marketBuyPage = Math.max(0, this.marketBuyPage - 1);
      }, { disabled: this.marketBuyPage === 0, fontSize: 12 });
      drawText(ctx, `${this.marketBuyPage + 1} / ${buyPages}`, bcX, panelY + panelH - 29, { size: 12, color: '#FDE68A', align: 'center' });
      drawButton(ctx, hits, bcX + 58, panelY + panelH - 44, 92, 30, '下一页', () => {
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
    drawText(ctx, 'DEADLINE-DAY FAX · 截止日传真机', rightX + 48, panelY + 34, { size: 14.5, bold: true, color: THEME.GOLD_LIGHT, mono: true });
    drawText(ctx, isWindowOpen ? 'ONLINE · 实时接收挂牌报价与豪门邀约' : 'STANDBY · 转会窗关闭待机中', rightX + 48, panelY + 54, { size: 11.5, color: '#94A3B8' });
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
      drawText(ctx, '传真出纸口暂无新报价函', rightX + rightW / 2, faxHeroDrawn ? panelY + 336 : panelY + 236, { size: 15, bold: true, color: THEME.TX1, align: 'center' });
      drawWrappedText(
        ctx,
        '在「① 档案墙 · 一线队」翻转球员卡片背面点击「挂牌出售」，市场将立即反馈 0~3 家报价或流拍回执，所有传真均在此签收。',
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
        drawPrintCard(ctx, rightX + 20, fy, rightW - 40, 66, { paper: true, topBandColor: THEME.VERMILION, topBandHeight: 5, radius: 5, shadowOffset: 3 });
        drawText(ctx, fitText(ctx, `【豪门邀约】${po.clubName} (T${po.clubTier}) → ${po.playerName}`, rightW - 196, 13, true), rightX + 30, fy + 22, { size: 13, bold: true, color: THEME.VERMILION });
        drawText(ctx, `报价 ¥${po.offerPrice}万 · 估值 ¥${po.marketValue}万 · CA ${po.ca}/PA ${po.pa}`, rightX + 30, fy + 44, { size: 11.5, color: THEME.PAPER_MUTED, mono: true });
        drawButton(ctx, hits, rightX + rightW - 186, fy + 16, 74, 34, '拒绝', () => {
          const res = league.respondToPoachOffer(po.id, 'reject');
          actions.onSave();
          actions.onToast?.(res.note, THEME.LIME);
        }, { variant: 'ghost', fontSize: 12 });
        drawButton(ctx, hits, rightX + rightW - 106, fy + 16, 76, 34, '成交', () => {
          const res = league.respondToPoachOffer(po.id, 'accept');
          actions.onSave();
          actions.onToast?.(res.note, res.ok ? THEME.GOLD_LIGHT : THEME.RED_LIGHT);
        }, { variant: 'gold', fontSize: 12 });
      }

      for (const { listing, offer } of flatOffers) {
        if (faxIdx >= 5) break;
        const fy = drawSlipY(faxIdx++);
        drawPrintCard(ctx, rightX + 20, fy, rightW - 40, 66, { paper: true, topBandColor: offer.isGiant ? THEME.BRASS : THEME.COBALT, topBandHeight: 5, radius: 5, shadowOffset: 3 });
        const tag = offer.isGiant ? '【豪门加急】' : '【正式报价】';
        drawText(ctx, fitText(ctx, `${tag}${offer.clubName} → ${listing.playerName}`, rightW - 170, 13, true), rightX + 30, fy + 22, { size: 13, bold: true, color: offer.isGiant ? THEME.VERMILION : THEME.PAPER_INK });
        drawText(ctx, `报价 ${formatFunds(offer.offerPrice)} (估值 ${formatFunds(listing.baseValue)}) · CA ${listing.ca}`, rightX + 30, fy + 44, { size: 11.5, color: THEME.PAPER_MUTED, mono: true });
        drawButton(ctx, hits, rightX + rightW - 140, fy + 16, 110, 34, `成交 +${formatFunds(offer.offerPrice)}`, () => {
          const res = league.acceptTransferOffer(listing.playerId, offer.id);
          if (res.ok) {
            SoundEngine.playGoalCheer();
            actions.onSave();
            actions.onToast?.(`已出售给 ${res.buyer}，入账 ${formatFunds(res.revenue ?? 0)}！`, THEME.GOLD_LIGHT);
          } else {
            actions.onToast?.(res.reason || '成交失败', THEME.RED_LIGHT);
          }
        }, { variant: 'gold', disabled: !isWindowOpen, fontSize: 11.5 });
      }

      for (const fl of failedListings) {
        if (faxIdx >= 5) break;
        const fy = drawSlipY(faxIdx++);
        drawRoundRect(ctx, rightX + 20, fy, rightW - 40, 62, 6, THEME.BG_DEEP, THEME.INK_LINE, 1.5);
        drawText(ctx, `【流拍回执】${fl.playerName} (${fl.age}岁 · CA ${fl.ca}) 暂无人问津`, rightX + 30, fy + 22, { size: 13, bold: true, color: THEME.TX2 });
        drawText(ctx, '本转会窗已流拍且无法强卖，下个窗口期可重新挂牌', rightX + 30, fy + 44, { size: 11.5, color: THEME.TX3 });
      }
    }

    drawButton(ctx, hits, rightX + 20, panelY + panelH - 54, rightW - 40, 38, '前往 ① 档案墙翻转球员卡挂牌出售 ↗', () => {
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
    drawBadge(ctx, baseX + 28, panelY + 26, 210, 24, 'EXECUTIVE HOTLINE · 经纪人加密专线', '#0D261C', THEME.GOLD_LIGHT);
    drawText(ctx, `可用资金 ${formatFunds(funds)}`, baseX + totalW - 28, panelY + 38, {
      size: 14,
      bold: true,
      color: THEME.LIME,
      align: 'right',
      mono: true,
    });

    const pending = tm.pendingBrokerResult;
    if (pending) {
      const p = pending.player;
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
      drawBadge(ctx, cardX + 24, cardY + 18, 196, 26, meta.label, meta.bg, meta.color);
      const stampMap: Record<BrokerOutcomeTier, { text: string; col: string }> = {
        superstar: { text: '绝世巨星!', col: THEME.VERMILION },
        gem: { text: '慧眼捡漏!', col: THEME.VIOLET },
        solid: { text: '合格即战力', col: THEME.COBALT },
        bust: { text: '经纪人失联', col: THEME.PAPER_MUTED },
      };
      const stp = stampMap[pending.outcome];
      drawStamp(ctx, stp.text, cardX + cardW - 76, cardY + 40, stp.col, -10, 0.86);
      ctx.restore();

      drawPlayerAvatar(ctx, cardX + 28, cardY + 64, 90, 114, p, club, { radius: 8 });
      drawBadge(ctx, cardX + 134, cardY + 68, 30, 22, p.tier, tierColor(p.tier));
      drawBadge(ctx, cardX + 170, cardY + 68, 46, 22, p.role, THEME.INK_LINE, THEME.PAPER_CREAM);
      drawBadge(ctx, cardX + 222, cardY + 68, 48, 22, `${p.age}岁`, THEME.PAPER_WARM, THEME.PAPER_INK);
      drawText(ctx, p.name, cardX + 134, cardY + 114, { size: 24, bold: true, color: THEME.PAPER_INK });
      drawText(ctx, `CA ${p.ca}  /  PA ${p.pa ?? p.ca}  ·  估值 ${formatFunds(p.marketValue ?? p.cost)}`, cardX + 134, cardY + 146, {
        size: 14.5,
        bold: true,
        color: THEME.VERMILION,
        mono: true,
      });
      drawText(ctx, `特质：${p.traits?.join(' · ') || '标准型'}`, cardX + 134, cardY + 172, { size: 13, color: THEME.PAPER_MUTED });

      drawRoundRect(ctx, cardX + 24, cardY + 204, cardW - 48, 72, 8, THEME.PAPER_WARM, THEME.INK_LINE, 1.4);
      drawText(ctx, '【加密来电录音摘要】', cardX + 38, cardY + 222, { size: 12, bold: true, color: '#9A6B12' });
      drawWrappedText(ctx, pending.note, cardX + 38, cardY + 242, cardW - 76, 18, { size: 13, color: THEME.PAPER_INK, maxLines: 2 });

      const actW = Math.floor((cardW - 60) / 2);
      drawButton(ctx, hits, cardX + 24, cardY + 300, actW, 50, '挂断并签入一线队 ✓', () => {
        const res = league.resolveBrokerResult('sign');
        if (res.ok && res.player) {
          SoundEngine.playGoalCheer();
          actions.onSave();
          actions.onToast?.(`已将 ${res.player.name} (CA ${res.player.ca}) 签入大名单！`, THEME.GREEN);
        } else {
          actions.onToast?.(res.reason || '入队失败', THEME.RED_LIGHT);
        }
      }, { variant: 'green', disabled: roster.length >= MAX_CLUB_ROSTER, fontSize: 13.5 });

      drawButton(ctx, hits, cardX + 36 + actW, cardY + 300, actW, 50, `原地转手变现 (+${formatFunds(pending.sellPrice)})`, () => {
        const res = league.resolveBrokerResult('sell');
        if (res.ok) {
          SoundEngine.playClick();
          actions.onSave();
          actions.onToast?.(`已当场转手，回血 ${formatFunds(res.revenue ?? pending.sellPrice)}！`, THEME.GOLD_LIGHT);
        } else {
          actions.onToast?.(res.reason || '出售失败', THEME.RED_LIGHT);
        }
      }, { variant: 'gold', fontSize: 13.5 });

      drawButton(ctx, hits, cardX + cardW - 134, cardY + 66, 110, 32, '查看详细属性', () => {
        SoundEngine.playClick();
        actions.onInspectPlayer(p);
      }, { variant: 'ghost', fontSize: 12 });
      return;
    }

    drawText(ctx, '两台复古专线电话正在桌面待机 · 拿起听筒接通地下经纪人交易（仅冬/夏转会窗开放）', baseX + 28, panelY + 66, {
      size: 13,
      color: '#A7F3D0',
    });

    const phoneGap = 24;
    const phoneW = Math.floor((totalW - 80 - phoneGap) / 2);
    const phoneH = 410;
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
        drawText(ctx, opts.variant === 'gold' ? 'VIP-02 · 加密' : 'LINE-01 · 待机', artX + 35, artY + 22, {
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

    const smallDisabled = !isWindowOpen || tm.mysteryBoxSmallUsed || funds < 220;
    drawDeskPhone(baseX + 28, panelY + 86, phoneW, phoneH, {
      title: '常规经纪人专线 · ¥220万',
      priceLabel: '¥220万',
      subTag: 'LINE-01 · 每季限拨 1 次',
      bodyColor: '#334155',
      accentColor: '#38BDF8',
      ledColor: '#F59E0B',
      blinkPhase: 0,
      lines: [
        '• 55% 水货 (-20%~-8% CA) · 30% 合格即战力',
        '• 12% 捡漏精品 (+6%~+14%) · 3% 超级巨星 (+18%~+28%)',
        '• 接通揭晓后可自由选择【签入一线队】或【当场转手】',
      ],
      btnText: tm.mysteryBoxSmallUsed ? '本季已拨通 LINE-01' : !isWindowOpen ? '转会窗关闭 · 线路锁止' : '拿起听筒接通专线 (¥220万)',
      disabled: smallDisabled,
      variant: 'primary',
      onDial: () => {
        const res = league.openBrokerPackage('small');
        if (res.ok && res.result) {
          this.brokerRevealStartMs = performance.now();
          SoundEngine.playPackRip();
          SoundEngine.playFanfare();
          actions.onSave();
          actions.onToast?.(`专线揭晓：${res.result.player.name} (CA ${res.result.player.ca})！`, BROKER_TIER_META[res.result.outcome].color);
        } else {
          actions.onToast?.(res.reason || '接通失败', THEME.RED_LIGHT);
        }
      },
    });

    const largeDisabled = !isWindowOpen || tm.mysteryBoxLargeUsed || funds < 450;
    drawDeskPhone(baseX + 28 + phoneW + phoneGap, panelY + 86, phoneW, phoneH, {
      title: '金牌大鳄加密热线 · ¥450万',
      priceLabel: '¥450万',
      subTag: 'VIP-02 · 巨星概率翻倍',
      bodyColor: '#5C4418',
      accentColor: THEME.GOLD_LIGHT,
      ledColor: '#EF4444',
      blinkPhase: 1.8,
      lines: [
        '• 48% 水货 (-16%~-6% CA) · 32% 合格即战力',
        '• 14% 捡漏精品 (+8%~+16%) · 6% 超级巨星 (+20%~+30%)',
        '• 高风险豪门专线：一通电话可能直接改变争冠格局！',
      ],
      btnText: tm.mysteryBoxLargeUsed ? '本季已拨通 VIP-02' : !isWindowOpen ? '转会窗关闭 · 线路锁止' : '接通金牌加密热线 (¥450万)',
      disabled: largeDisabled,
      variant: 'gold',
      onDial: () => {
        const res = league.openBrokerPackage('large');
        if (res.ok && res.result) {
          this.brokerRevealStartMs = performance.now();
          SoundEngine.playPackRip();
          SoundEngine.playFanfare();
          actions.onSave();
          actions.onToast?.(`金牌热线揭晓：${res.result.player.name} (CA ${res.result.player.ca})！`, BROKER_TIER_META[res.result.outcome].color);
        } else {
          actions.onToast?.(res.reason || '接通失败', THEME.RED_LIGHT);
        }
      },
    });
  }
}
