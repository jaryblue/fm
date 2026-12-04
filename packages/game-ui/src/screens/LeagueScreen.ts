/**
 * 页面 2B：复古足球电视演播室 × 全 7 级真实持久世界（PITCH PRINT v1.0）
 * - 背景为居中大电视演播室场景（优先读取 bg_league_studio，未加载时使用离屏缓存的复古胡桃木大电视场景）
 * - 电视外围左侧：7 级联赛频道切换（CH-1..CH-7，含我队 LIVE 与旧将标记）
 * - 电视外围右侧：5 大榜单视图切换（积分榜 | 赛程 | 射手榜 | 助攻榜 | 金童榜）+ 定位我队/回我队
 * - 大电视内部：顶部精简转播头与金靴/助攻/旧将小板块 + 中央主数据视口 + 底部一体式 LIVE 跑马灯播报
 * - 陈小宇作为序章暗线彩蛋自然存在于 T1 曙光竞技阵容与榜单中，不做强行聚光灯提示
 */

import { formatAmount, t, tTierName } from '../../../core/src/i18n';
import { LeagueManager } from '../../../core/src/LeagueManager';
import { getLeagueTierInfo } from '../../../core/src/LeagueScheduler';
import { getClubDisplayName, getPlayerDisplayName } from '../../../core/src/regions';
import { ClubDirectoryEntry, DraftPlayer } from '../../../core/src/types';
import { AssetLoader, getLeagueTierTrophyAssetId } from '../AssetLoader';
import {
  drawBadge,
  drawButton,
  drawFoilShimmer,
  drawHudGlassPanel,
  drawNavRail,
  drawPrintCard,
  drawRankTile,
  drawRoundRect,
  drawText,
  fitText,
  getHalftonePattern,
  HitRegistry,
  NavRailTab,
} from '../CanvasKit';
import { drawClubCrest } from '../ClubVisuals';
import { SoundEngine } from '../SoundEngine';
import { THEME, VIEWPORT } from '../Theme';

type StudioTab = 'standings' | 'fixtures' | 'scorers' | 'assisters' | 'goldenboy';

// 21:9 扩图版 bg_league_studio.jpg (1856×768) 内部电视玻璃屏与木质机身相对坐标 (u, v)
// 通过实际底图绘制区域 (drawX, drawY, drawW, drawH) 实时映射，确保 16:9 / 19.5:9 / 21:9 零错位
const TV_GLASS_UV = {
  u0: 565 / 1856,
  v0: 130 / 768,
  u1: 1272 / 1856,
  v1: 560 / 768,
};
const TV_CAB_UV = {
  u0: 513 / 1856,
  v0: 90 / 768,
  u1: 1380 / 1856,
  v1: 590 / 768,
};

// 无底图兜底绘制用基准常量
const TV_CAB_X = 250;
const TV_CAB_Y = 84;
const TV_CAB_W = 814;
const TV_CAB_H = 470;
const TV_SCR_X = 300;
const TV_SCR_Y = 122;
const TV_SCR_W = 663;
const TV_SCR_H = 403;

interface TvLayoutMetrics {
  scrX: number;
  scrY: number;
  scrW: number;
  scrH: number;
  cabLeft: number;
  cabRight: number;
}

function easeOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

export interface LeagueRenderActions {
  onNavigate: (tab: NavRailTab, opts?: { tier?: number }) => void;
  onStartMatch: () => void;
  onSave?: () => void;
  onInspectPlayer?: (player: DraftPlayer, opts?: { scoutFog?: boolean; fogLevel?: 0 | 1 | 2; revealCount?: number }) => void;
  onToast?: (msg: string, color?: string) => void;
  onOpenNegotiation?: () => void;
}

export class LeagueScreen {
  private selectedTier: number | null = null;
  private activeTab: StudioTab = 'standings';
  private scrollOffset = 0;
  private maxScrollCache = 0;
  private selectedFixtureRound: number | null = null;
  private selectedClubId: string | null = null;
  private clubModalScroll = 0;
  private clubModalMaxScroll = 0;

  private animTime = 0;
  private enterElapsed = 0;
  private tickerOffset = 0;
  private channelSwitchUntil = 0;
  private scrollPulseUntil = 0;
  private lastTvLayout: TvLayoutMetrics = {
    scrX: TV_SCR_X,
    scrY: TV_SCR_Y,
    scrW: TV_SCR_W,
    scrH: TV_SCR_H,
    cabLeft: TV_CAB_X,
    cabRight: TV_CAB_X + TV_CAB_W,
  };

  // 触屏 / 鼠标拖拽滚动状态
  private dragActive = false;
  private dragStartY = 0;
  private dragStartScroll = 0;
  private dragMoved = false;

  // 演播室大电视场景离屏缓存
  private tvSceneCacheCanvas: HTMLCanvasElement | null = null;
  private tvSceneCacheKey = '';

  public setSelectedTier(tier: number): void {
    const clamped = Math.max(1, Math.min(7, Math.round(tier)));
    if (this.selectedTier !== clamped) {
      this.selectedTier = clamped;
      this.scrollOffset = 0;
      this.selectedFixtureRound = null;
      this.selectedClubId = null;
      this.channelSwitchUntil = performance.now() + 140;
    }
  }

  public handleEscape(): boolean {
    if (this.selectedClubId) {
      this.selectedClubId = null;
      return true;
    }
    return false;
  }

  public resetEnterAnim(): void {
    this.enterElapsed = 0;
    this.selectedClubId = null;
  }

  public update(dtSec: number): void {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    this.animTime += dt;
    this.enterElapsed = Math.min(2, this.enterElapsed + dt);
    this.tickerOffset += dt * 46;
  }

  public onWheel(deltaY: number): boolean {
    const step = deltaY > 0 ? 1 : -1;
    if (this.selectedClubId) {
      this.clubModalScroll = Math.max(0, Math.min(this.clubModalMaxScroll, this.clubModalScroll + step));
      return true;
    }
    const next = Math.max(0, Math.min(this.maxScrollCache, this.scrollOffset + step));
    if (next !== this.scrollOffset) {
      this.scrollOffset = next;
      this.scrollPulseUntil = performance.now() + 160;
      return true;
    }
    return false;
  }

  public onPointerDown(x: number, y: number): void {
    if (this.selectedClubId) return;
    const tv = this.lastTvLayout;
    if (x >= tv.scrX && x <= tv.scrX + tv.scrW && y >= tv.scrY + 34 && y <= tv.scrY + tv.scrH - 32) {
      this.dragActive = true;
      this.dragStartY = y;
      this.dragStartScroll = this.scrollOffset;
      this.dragMoved = false;
    }
  }

  public onPointerMove(x: number, y: number): void {
    if (!this.dragActive) return;
    const dy = y - this.dragStartY;
    if (Math.abs(dy) > 8) {
      this.dragMoved = true;
    }
    if (this.dragMoved) {
      const rowStepPx = this.activeTab === 'fixtures' ? 52 : 40;
      const deltaRows = Math.round(-dy / rowStepPx);
      this.scrollOffset = Math.max(0, Math.min(this.maxScrollCache, this.dragStartScroll + deltaRows));
    }
  }

  public onPointerUp(): void {
    this.dragActive = false;
    this.dragMoved = false;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: LeagueRenderActions
  ): void {
    const st = league.getState();
    const userTier = st.currentTier ?? 7;
    const tier = this.selectedTier ?? userTier;
    const tierInfo = getLeagueTierInfo(tier);
    const nextFx = league.getUserCurrentFixture();

    // ==================== Layer 0: 复古大电视演播室场景底图（21:9 扩图 + 相对坐标测算） ====================
    const tvLayout = this.renderBigTvSceneBackdrop(ctx);
    this.lastTvLayout = tvLayout;

    // 开机动画阶段：0~0.40s 电视开机扫描展开 -> 0.36~0.74s 左右功能条从上到下展开
    const sidePanelP = easeOutCubic((this.enterElapsed - 0.36) / 0.38);

    // ==================== Layer 1: 演播室顶棚桁架控制台 (y: 0..54) ====================
    this.renderStudioCeilingConsole(ctx, hits, league, tier, nextFx, actions);

    // ==================== 左侧 NavRail 安全区 ====================
    drawNavRail(ctx, hits, 'league', actions.onNavigate);

    // ==================== Layer 2: 电视左侧外围 · 7 级联赛频道切换（从上到下展开） ====================
    if (sidePanelP > 0.01) {
      this.renderLeftTierSwitchers(ctx, hits, league, tier, userTier, tvLayout, sidePanelP);
    }

    // ==================== Layer 3: 中央复古大电视机屏幕内全内容（相对坐标 + 开机动画） ====================
    this.renderTvBroadcastScreen(ctx, hits, league, tier, tierInfo, tvLayout, actions);

    // ==================== Layer 4: 电视右侧外围 · 5 大榜单视图切换（从上到下展开） ====================
    if (sidePanelP > 0.01) {
      this.renderRightBoardSwitchers(ctx, hits, league, tier, userTier, tierInfo, tvLayout, sidePanelP);
    }

    // ==================== 球队详情弹窗（点击任意球队行弹出） ====================
    if (this.selectedClubId) {
      this.renderClubDetailModal(ctx, hits, league, tier, actions);
    }
  }

  private renderBigTvSceneBackdrop(ctx: CanvasRenderingContext2D): TvLayoutMetrics {
    ctx.fillStyle = '#0D1712';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);

    const studioImg = AssetLoader.get('bg_league_studio');
    if (studioImg && typeof ctx.drawImage === 'function') {
      const sw = studioImg.naturalWidth || studioImg.width || 1856;
      const sh = studioImg.naturalHeight || studioImg.height || 768;
      const scale = Math.max(VIEWPORT.w / sw, VIEWPORT.h / sh);
      const dw = sw * scale;
      const dh = sh * scale;
      const dx = THEME.W * 0.5 - dw * 0.5;
      const dy = THEME.H * 0.5 - dh * 0.5;
      ctx.drawImage(studioImg, dx, dy, dw, dh);
      // 轻微压暗两侧墙面，保留电视机原有木框与银色倒角
      ctx.fillStyle = 'rgba(7, 14, 11, 0.14)';
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
      return {
        scrX: dx + TV_GLASS_UV.u0 * dw,
        scrY: dy + TV_GLASS_UV.v0 * dh,
        scrW: (TV_GLASS_UV.u1 - TV_GLASS_UV.u0) * dw,
        scrH: (TV_GLASS_UV.v1 - TV_GLASS_UV.v0) * dh,
        cabLeft: dx + TV_CAB_UV.u0 * dw,
        cabRight: dx + TV_CAB_UV.u1 * dw,
      };
    }

    // 离屏缓存温馨客厅大电视场景（零每帧重复计算）
    const cacheW = Math.max(1280, Math.ceil(VIEWPORT.w));
    const cacheH = Math.max(720, Math.ceil(VIEWPORT.h));
    const key = `${cacheW}x${cacheH}`;
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      if (!this.tvSceneCacheCanvas || this.tvSceneCacheKey !== key) {
        const off = document.createElement('canvas');
        off.width = cacheW;
        off.height = cacheH;
        const octx = off.getContext('2d');
        if (octx) {
          octx.save();
          octx.translate(-VIEWPORT.left, -VIEWPORT.top);
          this.paintProceduralTvRoom(octx);
          octx.restore();
          this.tvSceneCacheCanvas = off;
          this.tvSceneCacheKey = key;
        }
      }
      if (this.tvSceneCacheCanvas) {
        ctx.drawImage(this.tvSceneCacheCanvas, VIEWPORT.left, VIEWPORT.top);
        return {
          scrX: TV_SCR_X,
          scrY: TV_SCR_Y,
          scrW: TV_SCR_W,
          scrH: TV_SCR_H,
          cabLeft: TV_CAB_X,
          cabRight: TV_CAB_X + TV_CAB_W,
        };
      }
    }
    this.paintProceduralTvRoom(ctx);
    return {
      scrX: TV_SCR_X,
      scrY: TV_SCR_Y,
      scrW: TV_SCR_W,
      scrH: TV_SCR_H,
      cabLeft: TV_CAB_X,
      cabRight: TV_CAB_X + TV_CAB_W,
    };
  }

  private paintProceduralTvRoom(ctx: CanvasRenderingContext2D): void {
    // 1. 客厅深松绿复古壁纸墙面
    const wallGrad = ctx.createLinearGradient(0, 54, 0, 650);
    wallGrad.addColorStop(0, '#162820');
    wallGrad.addColorStop(0.7, '#1B3127');
    wallGrad.addColorStop(1, '#101D17');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(VIEWPORT.left, 54, VIEWPORT.w, 596);

    const ht = getHalftonePattern(ctx, true);
    if (ht) {
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = ht;
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
      ctx.restore();
    }

    // 左侧落地台灯暖光晕
    const lampGrad = ctx.createRadialGradient(130, 180, 12, 130, 210, 260);
    lampGrad.addColorStop(0, 'rgba(242, 183, 5, 0.24)');
    lampGrad.addColorStop(1, 'rgba(242, 183, 5, 0)');
    ctx.fillStyle = lampGrad;
    ctx.fillRect(VIEWPORT.left, 54, 420, 440);

    // 墙面装裱球衣/锦旗装饰（超宽屏左右可见）
    if (VIEWPORT.bleedX > 24) {
      drawRoundRect(ctx, VIEWPORT.left + 22, 128, 54, 72, 4, '#111D17', THEME.BRASS, 1.8);
      drawRoundRect(ctx, VIEWPORT.right - 76, 128, 54, 72, 4, '#111D17', THEME.BRASS, 1.8);
    }

    // 2. 客厅实木电视柜与前景茶几边缘 (y: 648..720)
    const deskGrad = ctx.createLinearGradient(0, 648, 0, VIEWPORT.bottom);
    deskGrad.addColorStop(0, '#462F20');
    deskGrad.addColorStop(0.28, '#2D1D13');
    deskGrad.addColorStop(1, '#18100A');
    ctx.fillStyle = deskGrad;
    ctx.fillRect(VIEWPORT.left, 648, VIEWPORT.w, VIEWPORT.bottom - 648);
    ctx.fillStyle = '#6B4932';
    ctx.fillRect(VIEWPORT.left, 648, VIEWPORT.w, 4);
    ctx.fillStyle = THEME.INK_LINE;
    ctx.fillRect(VIEWPORT.left, 652, VIEWPORT.w, 2);

    // 茶几上的马克杯与遥控器小点缀
    drawRoundRect(ctx, 312, 666, 22, 24, 3, THEME.PAPER_WARM, THEME.INK_LINE, 1.6);
    drawRoundRect(ctx, 946, 672, 54, 14, 3, '#1E293B', THEME.INK_LINE, 1.5);

    // 3. 客厅居中超大复古胡桃木大电视
    this.drawTvCabinetFrame(ctx);
  }

  private drawTvCabinetFrame(ctx: CanvasRenderingContext2D): void {
    // 顶部复古 V 形拉杆天线
    ctx.save();
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(TV_CAB_X + TV_CAB_W * 0.44, TV_CAB_Y + 2);
    ctx.lineTo(TV_CAB_X + TV_CAB_W * 0.34, TV_CAB_Y - 22);
    ctx.moveTo(TV_CAB_X + TV_CAB_W * 0.44, TV_CAB_Y + 2);
    ctx.lineTo(TV_CAB_X + TV_CAB_W * 0.56, TV_CAB_Y - 22);
    ctx.stroke();
    drawRoundRect(ctx, TV_CAB_X + TV_CAB_W * 0.41, TV_CAB_Y - 6, 56, 10, 4, '#27313E', THEME.INK_LINE, 2);
    ctx.restore();

    // 电视底脚与桌面阴影
    drawRoundRect(ctx, TV_CAB_X + 18, TV_CAB_Y + TV_CAB_H - 4, TV_CAB_W - 36, 10, 4, 'rgba(0, 0, 0, 0.55)');
    drawRoundRect(ctx, TV_CAB_X + 64, TV_CAB_Y + TV_CAB_H - 2, 54, 12, 3, '#1C140F', THEME.INK_LINE, 2);
    drawRoundRect(ctx, TV_CAB_X + TV_CAB_W - 118, TV_CAB_Y + TV_CAB_H - 2, 54, 12, 3, '#1C140F', THEME.INK_LINE, 2);

    // 胡桃木复古电视机外壳
    drawRoundRect(ctx, TV_CAB_X + 5, TV_CAB_Y + 5, TV_CAB_W, TV_CAB_H, 16, 'rgba(0, 0, 0, 0.50)');
    drawRoundRect(ctx, TV_CAB_X, TV_CAB_Y, TV_CAB_W, TV_CAB_H, 16, '#4B3121', THEME.INK_LINE, 3);
    // 木纹高光内框
    drawRoundRect(ctx, TV_CAB_X + 6, TV_CAB_Y + 6, TV_CAB_W - 12, TV_CAB_H - 12, 12, '#3A2518', '#6B4933', 1.5);

    // 右侧复古旋钮与百叶喇叭面板 (x: 1062..1118)
    const panelX = TV_SCR_X + TV_SCR_W + 8;
    const panelW = TV_CAB_X + TV_CAB_W - panelX - 10;
    drawRoundRect(ctx, panelX, TV_SCR_Y, panelW, TV_SCR_H, 8, '#1A2029', THEME.INK_LINE, 2);

    // 两个大复古物理旋钮（调台 / 音量）
    for (const ky of [TV_SCR_Y + 52, TV_SCR_Y + 130]) {
      const kx = panelX + panelW / 2;
      ctx.fillStyle = '#0F141A';
      ctx.beginPath();
      ctx.arc(kx, ky, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(kx, ky, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = THEME.GOLD_LIGHT;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(kx, ky);
      ctx.lineTo(kx + 9, ky - 9);
      ctx.stroke();
    }

    // 3 颗物理小按键灯
    for (let bi = 0; bi < 3; bi++) {
      const bx = panelX + 8 + bi * 14;
      const by = TV_SCR_Y + 178;
      drawRoundRect(ctx, bx, by, 10, 14, 2, bi === 0 ? '#E03C31' : '#334155', THEME.INK_LINE, 1.2);
    }

    // 复古金属扬声器百叶栅格
    for (let sy = TV_SCR_Y + 218; sy < TV_SCR_Y + TV_SCR_H - 42; sy += 12) {
      ctx.fillStyle = '#0B0F15';
      ctx.fillRect(panelX + 7, sy, panelW - 14, 5);
    }
    drawBadge(ctx, panelX + 4, TV_SCR_Y + TV_SCR_H - 30, panelW - 8, 22, 'PITCH', THEME.BRASS, THEME.INK_LINE);

    // 玻璃内边框倒角（包裹电视屏幕）
    drawRoundRect(ctx, TV_SCR_X - 5, TV_SCR_Y - 5, TV_SCR_W + 10, TV_SCR_H + 10, 12, '#1E2733', '#0B0F15', 2.5);
  }

  private renderStudioCeilingConsole(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    tier: number,
    nextFx: ReturnType<LeagueManager['getUserCurrentFixture']>,
    actions: LeagueRenderActions
  ): void {
    const st = league.getState();
    const club = league.getUserClub();

    ctx.fillStyle = '#0B0F15';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, 54 - VIEWPORT.top);
    ctx.fillStyle = '#1E2733';
    ctx.fillRect(VIEWPORT.left, 50, VIEWPORT.w, 4);

    // 桁架斜撑纹理
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let tx = 84; tx < THEME.W; tx += 36) {
      ctx.moveTo(tx, 4);
      ctx.lineTo(tx + 18, 46);
      ctx.lineTo(tx + 36, 4);
    }
    ctx.stroke();
    ctx.restore();

    // ON AIR 呼吸脉冲红灯
    const pulse = 0.55 + 0.45 * Math.sin(this.animTime * 3.6);
    drawRoundRect(ctx, 92, 11, 90, 32, 5, '#1D1114', '#E03C31', 1.8);
    ctx.fillStyle = `rgba(224, 60, 49, ${pulse.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(110, 27, 5.5, 0, Math.PI * 2);
    ctx.fill();
    drawText(ctx, 'ON AIR', 122, 27, { size: 12.5, bold: true, color: '#FEE2E2', mono: true });

    drawBadge(ctx, 192, 13, 86, 28, 'PITCH TV', THEME.GOLD_LIGHT, THEME.INK_LINE);
    const curRound = league.getTierCurrentRound(tier);
    const totRound = league.getTierTotalRounds(tier);
    drawText(
      ctx,
      fitText(ctx, t('league.header_meta', { season: st.seasonNumber, tier: tTierName(tier), cur: curRound, total: totRound, club: getClubDisplayName(club) }), 250, 14.5, true),
      290,
      27,
      { size: 14.5, bold: true, color: THEME.PAPER_CREAM }
    );

    const soundLabel = SoundEngine.audioMode === 'muted' ? t('league.sound_muted') : SoundEngine.audioMode === 'sfx_only' ? t('league.sound_sfx') : t('league.sound_all');
    drawButton(ctx, hits, 846, 10, 88, 34, soundLabel, () => {
      const next = SoundEngine.audioMode === 'all' ? 'sfx_only' : SoundEngine.audioMode === 'sfx_only' ? 'muted' : 'all';
      SoundEngine.setAudioMode(next);
      SoundEngine.playClick();
    }, { variant: 'ghost', fontSize: 12 });

    drawButton(ctx, hits, 942, 10, 108, 34, t('league.back_portal'), () => {
      actions.onNavigate('portal');
    }, { variant: 'ghost', fontSize: 12.5 });

    if (nextFx) {
      drawButton(ctx, hits, 1058, 10, 204, 34, t('league.enter_match'), actions.onStartMatch, {
        variant: 'gold',
        fontSize: 13.5,
        icon: 'play',
      });
    } else {
      drawButton(ctx, hits, 1058, 10, 204, 34, t('league.go_transfer'), () => {
        actions.onNavigate('transfer_hub');
      }, { variant: 'primary', fontSize: 13 });
    }
  }

  /**
   * 电视外围左侧：7 级联赛频道切换 (x: 92..244, y: 72..638)
   */
  private renderLeftTierSwitchers(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    activeTier: number,
    userTier: number,
    tvLayout: TvLayoutMetrics,
    unfoldP: number
  ): void {
    const w = 152;
    const panelY = 72;
    const panelH = 566;
    const minX = VIEWPORT.left + 90;
    const desiredX = tvLayout.cabLeft - w - 10;
    const x = Math.max(minX, Math.min(desiredX, 92));
    const clipH = Math.max(4, panelH * unfoldP);
    const interactive = unfoldP > 0.65;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 4, panelY - 4, w + 8, clipH + 8);
    ctx.clip();

    drawHudGlassPanel(ctx, x, panelY, w, panelH, { radius: 10, borderColor: 'rgba(148, 163, 184, 0.32)', lineWidth: 1.6 });
    drawText(ctx, t('league.channels_title'), x + w / 2, 92, { size: 12.5, bold: true, color: THEME.GOLD_LIGHT, align: 'center' });

    for (let tierIdx = 1; tierIdx <= 7; tierIdx++) {
      const btnY = 110 + (tierIdx - 1) * 74;
      const btnH = 68;
      const isSelected = tierIdx === activeTier;
      const isUserTier = tierIdx === userTier;
      const hasAlumni = league.hasAlumniInTier(tierIdx);
      const hov = interactive && hits.isHovered(x + 8, btnY, w - 16, btnH);

      const bg = isSelected
        ? tierIdx === 1
          ? THEME.GOLD_LIGHT
          : THEME.LIME
        : hov
          ? '#243040'
          : '#161F2A';
      const fg = isSelected ? THEME.INK_LINE : THEME.PAPER_CREAM;
      const borderCol = isSelected ? '#FFFFFF' : isUserTier ? THEME.LIME : '#334155';

      drawRoundRect(ctx, x + 8, btnY, w - 16, btnH, 6, bg, borderCol, isSelected ? 2 : 1.3);
      drawText(ctx, `CH-${tierIdx} · T${tierIdx}`, x + 16, btnY + 17, { size: 12, bold: true, color: isSelected ? THEME.INK_LINE : '#94A3B8', mono: true });
      drawText(ctx, fitText(ctx, tTierName(tierIdx), w - 32, 13.5, true), x + 16, btnY + 37, { size: 13.5, bold: true, color: fg });

      if (isUserTier) {
        drawBadge(ctx, x + 14, btnY + 46, 46, 17, 'LIVE', isSelected ? THEME.INK_LINE : THEME.LIME, isSelected ? THEME.LIME : THEME.INK_LINE);
      }
      if (hasAlumni) {
        drawBadge(ctx, x + (isUserTier ? 64 : 14), btnY + 46, 52, 17, t('league.alumni_badge'), '#1E3A5F', '#7DD3FC');
      }

      if (interactive) {
        hits.addTouchTarget(x + 8, btnY, w - 16, btnH, () => {
          SoundEngine.playClick();
          this.setSelectedTier(tierIdx);
        });
      }
    }
    ctx.restore();

    // 展开底边暖金扫描光条
    if (unfoldP < 0.99) {
      const edgeY = panelY + clipH;
      ctx.fillStyle = `rgba(242, 183, 5, ${((1 - unfoldP) * 0.85).toFixed(2)})`;
      ctx.fillRect(x + 6, edgeY - 2, w - 12, 2.5);
    }
  }

  /**
   * 电视外围右侧：5 大榜单视图切换与快捷定位 (x: 1072..1264, y: 72..638)
   */
  private renderRightBoardSwitchers(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    tier: number,
    userTier: number,
    tierInfo: ReturnType<typeof getLeagueTierInfo>,
    tvLayout: TvLayoutMetrics,
    unfoldP: number
  ): void {
    const w = 192;
    const panelY = 72;
    const panelH = 566;
    const maxX = VIEWPORT.right - w - 12;
    const desiredX = tvLayout.cabRight + 10;
    const x = Math.min(maxX, Math.max(desiredX, 1072));
    const clipH = Math.max(4, panelH * unfoldP);
    const interactive = unfoldP > 0.65;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 4, panelY - 4, w + 8, clipH + 8);
    ctx.clip();

    drawHudGlassPanel(ctx, x, panelY, w, panelH, { radius: 10, borderColor: 'rgba(148, 163, 184, 0.32)', lineWidth: 1.6 });
    drawText(ctx, t('league.boards_title'), x + w / 2, 92, { size: 12.5, bold: true, color: THEME.GOLD_LIGHT, align: 'center' });

    const tabs: Array<{ key: StudioTab; label: string; sub: string }> = [
      { key: 'standings', label: t('league.tab.standings'), sub: 'STANDINGS' },
      { key: 'fixtures', label: t('league.tab.fixtures'), sub: 'FIXTURES' },
      { key: 'scorers', label: t('league.tab.scorers'), sub: 'SCORERS' },
      { key: 'assisters', label: t('league.tab.assisters'), sub: 'ASSISTS' },
      { key: 'goldenboy', label: t('league.tab.goldenboy'), sub: 'U21 STARS' },
    ];
    tabs.forEach((tb, idx) => {
      const ty = 112 + idx * 66;
      const th = 58;
      const isAct = this.activeTab === tb.key;
      const hov = interactive && hits.isHovered(x + 10, ty, w - 20, th);
      drawRoundRect(
        ctx,
        x + 10,
        ty,
        w - 20,
        th,
        6,
        isAct ? THEME.GOLD_LIGHT : hov ? '#243040' : '#161F2A',
        isAct ? '#FFFFFF' : '#334155',
        isAct ? 2 : 1.3
      );
      drawText(ctx, tb.label, x + w / 2, ty + 23, {
        size: 14.5,
        bold: true,
        color: isAct ? THEME.INK_LINE : THEME.PAPER_CREAM,
        align: 'center',
      });
      drawText(ctx, tb.sub, x + w / 2, ty + 43, {
        size: 12,
        color: isAct ? '#332400' : '#94A3B8',
        align: 'center',
        mono: true,
        rawSize: true,
      });
      if (interactive) {
        hits.addTouchTarget(x + 10, ty, w - 20, th, () => {
          SoundEngine.playClick();
          this.activeTab = tb.key;
          this.scrollOffset = 0;
        });
      }
    });

    // 下方：赛制摘要与快捷定位按钮
    const clubs = league.getTierClubs(tier);
    const ruleTxt =
      tier === 1
        ? t('league.rule_t1', { n: clubs.length })
        : tier === 7
          ? t('league.rule_t7', { n: clubs.length })
          : t('league.rule_mid', { n: clubs.length, pro: tierInfo.promoteCount, rel: tierInfo.relegateCount });
    drawRoundRect(ctx, x + 10, 456, w - 20, 74, 6, '#131A24', '#2B384A', 1.2);
    drawText(ctx, t('league.rule_title', { tier }), x + w / 2, 476, { size: 12, bold: true, color: THEME.GOLD_LIGHT, align: 'center' });
    drawText(ctx, ruleTxt, x + w / 2, 498, { size: 12, color: '#CBD5E1', align: 'center' });
    drawText(ctx, t('league.round_progress', { cur: league.getTierCurrentRound(tier), total: league.getTierTotalRounds(tier) }), x + w / 2, 517, {
      size: 12,
      bold: true,
      color: THEME.LIME,
      align: 'center',
      mono: true,
    });

    if (interactive) {
      if (tier !== userTier) {
        drawButton(ctx, hits, x + 10, 546, w - 20, 42, t('league.back_my_tier', { tier: userTier }), () => {
          SoundEngine.playClick();
          this.setSelectedTier(userTier);
        }, { variant: 'primary', fontSize: 12.5 });
      } else if (this.activeTab === 'standings') {
        const standings = league.getTierStandings(tier);
        const userIdx = standings.findIndex(r => r.isUser);
        drawButton(ctx, hits, x + 10, 546, w - 20, 42, t('league.locate_my_club'), () => {
          SoundEngine.playClick();
          this.scrollOffset = Math.max(0, Math.min(this.maxScrollCache, userIdx - 3));
        }, { variant: 'gold', fontSize: 12.5 });
      }
    }
    ctx.restore();

    // 展开底边暖金扫描光条
    if (unfoldP < 0.99) {
      const edgeY = panelY + clipH;
      ctx.fillStyle = `rgba(242, 183, 5, ${((1 - unfoldP) * 0.85).toFixed(2)})`;
      ctx.fillRect(x + 6, edgeY - 2, w - 12, 2.5);
    }
  }

  /**
   * 复古大电视内部视口：
   * - 顶部：频道信息 + 金靴领跑 / 助攻王 / 旧将动态小板块
   * - 中部：积分榜 / 赛程 / 射手榜 / 助攻榜 / 金童榜数据区
   * - 底部：一体式电视 LIVE 跑马灯新闻播报条
   */
  private renderTvBroadcastScreen(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    tier: number,
    tierInfo: ReturnType<typeof getLeagueTierInfo>,
    tvLayout: TvLayoutMetrics,
    actions: LeagueRenderActions
  ): void {
    const sx = tvLayout.scrX;
    const sy = tvLayout.scrY;
    const sw = tvLayout.scrW;
    const sh = tvLayout.scrH;
    const cx = sx + sw * 0.5;
    const cy = sy + sh * 0.5;

    // 贴合客厅电视玻璃屏圆角
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(sx, sy, sw, sh, 16);
    ctx.clip();

    // 关机态深暗 CRT 玻璃底
    ctx.fillStyle = 'rgba(7, 12, 16, 0.94)';
    ctx.fillRect(sx, sy, sw, sh);

    // 阶段 1 (0.00s ~ 0.14s)：CRT 电子束水平点亮
    if (this.enterElapsed < 0.14) {
      const beamP = easeOutCubic(this.enterElapsed / 0.14);
      const beamW = Math.max(10, sw * beamP);
      ctx.fillStyle = 'rgba(244, 248, 255, 0.92)';
      ctx.fillRect(cx - beamW * 0.5, cy - 1.5, beamW, 3);
      ctx.fillStyle = 'rgba(242, 183, 5, 0.55)';
      ctx.fillRect(cx - beamW * 0.5, cy - 4, beamW, 8);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx, cy, 4 + (1 - beamP) * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // 阶段 2 (0.14s ~ 0.40s)：CRT 纵向光栅展开
    const openP = easeOutCubic((this.enterElapsed - 0.14) / 0.26);
    const isOpening = openP < 0.995;
    if (isOpening) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, Math.max(0.03, openP));
      ctx.translate(-cx, -cy);
    }

    // 半透明深色 CRT 屏幕底
    drawRoundRect(ctx, sx, sy, sw, sh, 14, 'rgba(14, 21, 30, 0.90)', 'rgba(148, 163, 184, 0.18)', 1.5);

    // 丝印浅网格底纹
    ctx.strokeStyle = 'rgba(30, 42, 56, 0.72)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = sx + 24; gx < sx + sw; gx += 32) {
      ctx.moveTo(gx, sy);
      ctx.lineTo(gx, sy + sh);
    }
    for (let gy = sy + 24; gy < sy + sh; gy += 32) {
      ctx.moveTo(sx, gy);
      ctx.lineTo(sx + sw, gy);
    }
    ctx.stroke();

    // ==================== 电视内顶部信息栏 + 迷你数据板块 (y: sy .. sy+34) ====================
    const hdrH = 34;
    ctx.fillStyle = 'rgba(11, 16, 23, 0.92)';
    ctx.fillRect(sx, sy, sw, hdrH);
    ctx.fillStyle = '#2B384A';
    ctx.fillRect(sx, sy + hdrH, sw, 1.5);

    const trophyImg = AssetLoader.get(getLeagueTierTrophyAssetId(tier));
    if (trophyImg && typeof ctx.drawImage === 'function') {
      ctx.drawImage(trophyImg, sx + 10, sy + 6, 22, 22);
    }
    const headerTitle = t('league.tv_header', { tier: tTierName(tier), cur: league.getTierCurrentRound(tier), total: league.getTierTotalRounds(tier) });
    drawText(ctx, fitText(ctx, headerTitle, Math.min(208, sw * 0.34), 13, true), sx + 38, sy + hdrH * 0.5, {
      size: 13,
      bold: true,
      color: THEME.GOLD_LIGHT,
    });

    // 电视内右侧迷你数据板块：金靴领跑 | 助攻王 | 本级旧将（可点击，自动防重叠）
    const topScorerRow = league.getTierTopScorers(tier, 1)[0];
    const topScorer = topScorerRow && topScorerRow.player.seasonStats.goals > 0 ? topScorerRow : undefined;
    const topAssisterRow = league.getTierTopAssisters(tier, 1)[0];
    const topAssister = topAssisterRow && topAssisterRow.player.seasonStats.assists > 0 ? topAssisterRow : undefined;
    const alumniFirst = league.getTierTopScorers(tier, 30).find(r => !!r.player.formerUserClub);

    const minChipX = sx + Math.min(252, sw * 0.40);
    let chipRight = sx + sw - 10;
    if (alumniFirst) {
      const aTxt = t('league.chip_alumni', { name: getPlayerDisplayName(alumniFirst.player), g: alumniFirst.player.seasonStats.goals, a: alumniFirst.player.seasonStats.assists });
      const aW = Math.min(138, Math.max(100, aTxt.length * 9 + 14));
      const ax = chipRight - aW;
      if (ax >= minChipX) {
        drawRoundRect(ctx, ax, sy + 5, aW, 24, 4, '#13263A', '#38BDF8', 1.2);
        drawText(ctx, fitText(ctx, aTxt, aW - 10, 12, true), ax + aW / 2, sy + hdrH * 0.5, {
          size: 12,
          bold: true,
          color: '#7DD3FC',
          align: 'center',
        });
        if (!isOpening) {
          hits.add(ax, sy + 5, aW, 24, () => {
            SoundEngine.playClick();
            actions.onInspectPlayer?.(alumniFirst.player);
          });
        }
        chipRight = ax - 6;
      }
    }

    if (topAssister) {
      const astTxt = t('league.chip_assister', { name: getPlayerDisplayName(topAssister.player), a: topAssister.player.seasonStats.assists });
      const astW = Math.min(134, Math.max(96, astTxt.length * 9 + 14));
      const astX = chipRight - astW;
      if (astX >= minChipX) {
        drawRoundRect(ctx, astX, sy + 5, astW, 24, 4, '#14271F', THEME.LIME, 1.2);
        drawText(ctx, fitText(ctx, astTxt, astW - 10, 12, true), astX + astW / 2, sy + hdrH * 0.5, {
          size: 12,
          bold: true,
          color: '#6EE7B7',
          align: 'center',
        });
        if (!isOpening) {
          hits.add(astX, sy + 5, astW, 24, () => {
            SoundEngine.playClick();
            actions.onInspectPlayer?.(topAssister.player);
          });
        }
        chipRight = astX - 6;
      }
    }

    if (topScorer) {
      const scTxt = t('league.chip_scorer', { name: getPlayerDisplayName(topScorer.player), g: topScorer.player.seasonStats.goals });
      const scW = Math.min(134, Math.max(96, scTxt.length * 9 + 14));
      const scX = chipRight - scW;
      if (scX >= minChipX) {
        drawRoundRect(ctx, scX, sy + 5, scW, 24, 4, '#2A2112', THEME.GOLD_LIGHT, 1.2);
        drawText(ctx, fitText(ctx, scTxt, scW - 10, 12, true), scX + scW / 2, sy + hdrH * 0.5, {
          size: 12,
          bold: true,
          color: THEME.GOLD_LIGHT,
          align: 'center',
        });
        if (!isOpening) {
          hits.add(scX, sy + 5, scW, 24, () => {
            SoundEngine.playClick();
            actions.onInspectPlayer?.(topScorer.player);
          });
        }
      }
    }

    // ==================== 电视内主数据视口 ====================
    const tickerH = 32;
    const vx = sx + 9;
    const vy = sy + hdrH + 4;
    const vw = sw - 18;
    const vh = sh - hdrH - tickerH - 6;
    ctx.save();
    ctx.beginPath();
    ctx.rect(vx, vy, vw, vh);
    ctx.clip();

    if (this.activeTab === 'standings') {
      this.renderStandingsViewport(ctx, hits, league, tier, tierInfo, vx, vy, vw, vh);
    } else if (this.activeTab === 'fixtures') {
      this.renderFixturesViewport(ctx, hits, league, tier, vx, vy, vw, vh);
    } else if (this.activeTab === 'scorers') {
      this.renderPlayerBoardViewport(ctx, hits, league, tier, 'scorers', vx, vy, vw, vh, actions);
    } else if (this.activeTab === 'assisters') {
      this.renderPlayerBoardViewport(ctx, hits, league, tier, 'assisters', vx, vy, vw, vh, actions);
    } else {
      this.renderPlayerBoardViewport(ctx, hits, league, tier, 'goldenboy', vx, vy, vw, vh, actions);
    }
    ctx.restore();

    // ==================== 电视内底部一体式 News Ticker 跑马灯 ====================
    this.renderInTvTicker(ctx, league, tier, sx, sy + sh - tickerH, sw, tickerH);

    // 140ms 电视切台水平扫描线动画
    const now = performance.now();
    if (now < this.channelSwitchUntil) {
      const p = 1 - (this.channelSwitchUntil - now) / 140;
      const scanY = sy + Math.round(p * sh);
      ctx.fillStyle = 'rgba(244, 239, 228, 0.24)';
      ctx.fillRect(sx, scanY - 6, sw, 12);
      ctx.fillStyle = 'rgba(242, 183, 5, 0.45)';
      ctx.fillRect(sx, scanY - 1, sw, 2);
    }

    if (isOpening) {
      ctx.restore();
      // CRT 开机暖白荧光瞬闪与中心光带消退
      const flashAlpha = (1 - openP) * 0.52;
      ctx.fillStyle = `rgba(244, 248, 255, ${flashAlpha.toFixed(2)})`;
      ctx.fillRect(sx, sy, sw, sh);
      const halfH = Math.max(2, (sh * 0.5) * openP);
      ctx.fillStyle = `rgba(242, 183, 5, ${((1 - openP) * 0.7).toFixed(2)})`;
      ctx.fillRect(sx, cy - halfH, sw, 2);
      ctx.fillRect(sx, cy + halfH - 2, sw, 2);
    }

    ctx.restore();
  }

  private renderInTvTicker(
    ctx: CanvasRenderingContext2D,
    league: LeagueManager,
    tier: number,
    tx: number,
    ty: number,
    tw: number,
    th: number
  ): void {
    ctx.fillStyle = '#0A0E14';
    ctx.fillRect(tx, ty, tw, th);
    ctx.fillStyle = '#E03C31';
    ctx.fillRect(tx, ty, tw, 2);

    drawBadge(ctx, tx + 8, ty + 7, 94, 22, t('league.live_badge'), THEME.GOLD_LIGHT, THEME.INK_LINE);

    const issues = league.getNewspaperIssues();
    const latest = issues[0];
    const topScorer = league.getTierTopScorers(tier, 1)[0];
    const topAssister = league.getTierTopAssisters(tier, 1)[0];
    const alumniList = league.getTierTopScorers(tier, 30).filter(r => !!r.player.formerUserClub);

    const tickerParts: string[] = [];
    if (latest) {
      tickerParts.push(t('league.ticker_lead', { text: latest.lead.headline }));
      latest.briefs.forEach(b => tickerParts.push(`▪ ${b.headline}`));
    }
    if (topScorer && topScorer.player.seasonStats.goals > 0) {
      tickerParts.push(t('league.ticker_scorer', { tier: tTierName(tier), name: getPlayerDisplayName(topScorer.player), club: topScorer.clubName, g: topScorer.player.seasonStats.goals }));
    }
    if (topAssister && topAssister.player.seasonStats.assists > 0) {
      tickerParts.push(t('league.ticker_assister', { name: getPlayerDisplayName(topAssister.player), club: topAssister.clubName, a: topAssister.player.seasonStats.assists }));
    }
    if (alumniList[0]) {
      const a0 = alumniList[0];
      tickerParts.push(t('league.ticker_alumni', { name: getPlayerDisplayName(a0.player), club: a0.clubName, g: a0.player.seasonStats.goals, a: a0.player.seasonStats.assists }));
    }
    if (tickerParts.length === 0) {
      tickerParts.push(t('league.ticker_welcome'));
    }
    const tickerStr = tickerParts.join('     ///     ');

    ctx.save();
    ctx.beginPath();
    ctx.rect(tx + 110, ty + 2, tw - 124, th - 4);
    ctx.clip();
    ctx.font = `bold 12.5px ${THEME.FONT_FAMILY}`;
    const textW = Math.max(360, ctx.measureText(tickerStr).width);
    const loopW = textW + 120;
    const xPos = tx + 114 - (this.tickerOffset % loopW);
    drawText(ctx, tickerStr, xPos, ty + th / 2 + 1, { size: 12.5, bold: true, color: THEME.PAPER_CREAM });
    drawText(ctx, tickerStr, xPos + loopW, ty + th / 2 + 1, { size: 12.5, bold: true, color: THEME.PAPER_CREAM });
    ctx.restore();
  }

  private renderStandingsViewport(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    tier: number,
    tierInfo: ReturnType<typeof getLeagueTierInfo>,
    vx: number,
    vy: number,
    vw: number,
    vh: number
  ): void {
    const standings = league.getTierStandings(tier);
    const tierClubs = league.getTierClubs(tier);
    const visibleRows = 7;
    this.maxScrollCache = Math.max(0, standings.length - visibleRows);
    const startIdx = Math.max(0, Math.min(this.maxScrollCache, this.scrollOffset));
    const slice = standings.slice(startIdx, startIdx + visibleRows);

    const colPlayed = vx + Math.round(vw * 0.445);
    const colWdl = vx + Math.round(vw * 0.545);
    const colGd = vx + Math.round(vw * 0.65);
    const colPts = vx + Math.round(vw * 0.745);
    const colForm = vx + Math.round(vw * 0.895);
    const formStart = vx + Math.round(vw * 0.818);
    const nameMaxW = Math.max(120, Math.round(vw * 0.30));

    const headerH = 24;
    const footerH = 26;
    const rowPitch = Math.max(34, Math.floor((vh - headerH - footerH - 6) / visibleRows));
    const rowH = Math.min(34, rowPitch - 4);

    // 表头（相对 vw 自适应）
    drawRoundRect(ctx, vx, vy + 2, vw, headerH, 5, '#10161F', '#2B384A', 1.2);
    drawText(ctx, t('league.col_rank'), vx + 22, vy + 14, { size: 12, bold: true, color: THEME.GOLD_LIGHT, align: 'center' });
    drawText(ctx, t('league.col_club_hint'), vx + 62, vy + 14, { size: 12, bold: true, color: THEME.GOLD_LIGHT });
    drawText(ctx, t('league.col_played'), colPlayed, vy + 14, { size: 12, bold: true, color: '#94A3B8', align: 'center' });
    drawText(ctx, t('league.col_wdl'), colWdl, vy + 14, { size: 12, bold: true, color: '#94A3B8', align: 'center' });
    drawText(ctx, t('league.col_gd'), colGd, vy + 14, { size: 12, bold: true, color: '#94A3B8', align: 'center' });
    drawText(ctx, t('league.col_pts'), colPts, vy + 14, { size: 12, bold: true, color: THEME.GOLD_LIGHT, align: 'center' });
    drawText(ctx, t('league.col_form'), colForm, vy + 14, { size: 12, bold: true, color: '#94A3B8', align: 'center' });

    const now = performance.now();
    const flipPulse = now < this.scrollPulseUntil ? Math.sin(((this.scrollPulseUntil - now) / 160) * Math.PI) * 2 : 0;

    slice.forEach((row, visIdx) => {
      const idx = startIdx + visIdx;
      const rowTop = vy + headerH + 6 + visIdx * rowPitch;
      const ry = rowTop + rowH * 0.5;
      const isChamp = tier === 1 && idx === 0;
      const isPromote = tierInfo.promoteCount > 0 && idx < tierInfo.promoteCount;
      const isRelegate = tierInfo.relegateCount > 0 && idx >= standings.length - tierInfo.relegateCount;
      const barCol = isChamp ? THEME.GOLD_LIGHT : isPromote ? THEME.LIME : isRelegate ? '#E03C31' : '#334155';
      const rankTier = isChamp ? 'gold' : isPromote ? 'green' : isRelegate ? 'red' : 'neutral';

      const hov = hits.isHovered(vx, rowTop, vw, rowH);
      drawRoundRect(
        ctx,
        vx,
        rowTop,
        vw,
        rowH,
        6,
        row.isUser ? THEME.PAPER_CREAM : hov ? '#243040' : THEME.BG_CARD,
        row.isUser ? THEME.GOLD_LIGHT : hov ? '#64748B' : '#2A3647',
        row.isUser ? 2 : 1.2
      );
      if (row.isUser) {
        drawFoilShimmer(ctx, vx, rowTop, vw, rowH, now / 1200, 'rgba(242, 183, 5, 0.16)');
      }
      drawRoundRect(ctx, vx, rowTop, 5, rowH, 2, barCol);
      drawRankTile(ctx, idx + 1, rankTier, vx + 22, ry, 19);

      const entry = tierClubs.find(c => c.id === row.clubId);
      if (entry) {
        drawClubCrest(ctx, vx + 46, ry, 9, entry);
      }

      const mainCol = row.isUser ? THEME.INK_LINE : THEME.PAPER_CREAM;
      const subCol = row.isUser ? '#475569' : '#94A3B8';
      let moveTag = '';
      if (entry?.lastSeasonTier && entry.lastSeasonTier > tier) moveTag = t('league.tag_promoted');
      else if (entry?.lastSeasonTier && entry.lastSeasonTier < tier) moveTag = t('league.tag_relegated');
      const clubDisp = entry ? getClubDisplayName(entry) : row.clubName;
      const label = row.isUser ? `${clubDisp}${t('league.tag_me')}` : `${clubDisp}${moveTag}`;

      drawText(ctx, fitText(ctx, label, nameMaxW, 13, row.isUser, true), vx + 62, ry, {
        size: 13,
        bold: row.isUser,
        color: mainCol,
      });

      drawText(ctx, String(row.played), colPlayed, ry, { size: 12.5, align: 'center', mono: true, color: mainCol });
      drawText(ctx, `${row.won}-${row.drawn}-${row.lost}`, colWdl, ry, { size: 12.5, align: 'center', mono: true, color: mainCol });
      drawText(ctx, row.gd >= 0 ? `+${row.gd}` : `${row.gd}`, colGd, ry, {
        size: 12.5,
        bold: true,
        align: 'center',
        mono: true,
        color: row.gd > 0 ? (row.isUser ? '#15803D' : THEME.LIME) : row.gd < 0 ? '#E03C31' : subCol,
      });

      const fx = colPts - 20;
      const fy = ry - 12 + flipPulse;
      drawRoundRect(ctx, fx, fy, 40, 24, 4, '#0B0F15', row.isUser ? THEME.GOLD_LIGHT : '#334155', 1.4);
      drawText(ctx, String(row.points), colPts, fy + 12, {
        size: 13,
        bold: true,
        align: 'center',
        mono: true,
        color: row.isUser ? THEME.LIME : THEME.GOLD_LIGHT,
      });

      row.form.slice(-4).forEach((f, fi) => {
        const bx = formStart + fi * 21;
        const col = f === 'W' ? THEME.LIME : f === 'D' ? THEME.GOLD_LIGHT : '#E03C31';
        drawBadge(ctx, bx, ry - 9, 18, 18, f, col, f === 'D' ? THEME.INK_LINE : '#FFFFFF');
      });

      hits.add(vx, rowTop, vw, rowH, () => {
        if (!this.dragMoved) {
          SoundEngine.playClick();
          this.selectedClubId = row.clubId;
          this.clubModalScroll = 0;
        }
      });
    });

    // 底部翻页条
    drawText(
      ctx,
      t('league.standings_footer', { from: startIdx + 1, to: startIdx + slice.length, total: standings.length }),
      vx + vw / 2 - 48,
      vy + vh - 12,
      { size: 12, color: '#94A3B8', align: 'center' }
    );
    drawButton(ctx, hits, vx + vw - 92, vy + vh - 24, 42, 22, '▲', () => {
      this.onWheel(-1);
    }, { variant: 'ghost', disabled: startIdx <= 0, fontSize: 12 });
    drawButton(ctx, hits, vx + vw - 44, vy + vh - 24, 42, 22, '▼', () => {
      this.onWheel(1);
    }, { variant: 'ghost', disabled: startIdx >= this.maxScrollCache, fontSize: 12 });
  }

  private renderFixturesViewport(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    tier: number,
    vx: number,
    vy: number,
    vw: number,
    vh: number
  ): void {
    const totalRounds = league.getTierTotalRounds(tier);
    const curRound = league.getTierCurrentRound(tier);
    const round = Math.max(1, Math.min(totalRounds, this.selectedFixtureRound ?? curRound));
    const clubs = league.getTierClubs(tier);
    const fixtures = league.getTierFixtures(tier, round);

    drawRoundRect(ctx, vx, vy + 2, vw, 34, 6, '#10161F', '#2B384A', 1.4);
    drawButton(ctx, hits, vx + 8, vy + 4, 84, 30, t('league.prev_round'), () => {
      SoundEngine.playClick();
      this.selectedFixtureRound = Math.max(1, round - 1);
      this.scrollOffset = 0;
    }, { variant: 'ghost', disabled: round <= 1, fontSize: 12 });
    drawText(ctx, t('league.fixtures_title', { tier: tTierName(tier), round, total: totalRounds }), vx + vw / 2, vy + 19, {
      size: 13.5,
      bold: true,
      color: THEME.GOLD_LIGHT,
      align: 'center',
    });
    drawButton(ctx, hits, vx + vw - 92, vy + 4, 84, 30, t('league.next_round'), () => {
      SoundEngine.playClick();
      this.selectedFixtureRound = Math.min(totalRounds, round + 1);
      this.scrollOffset = 0;
    }, { variant: 'ghost', disabled: round >= totalRounds, fontSize: 12 });

    const visibleRows = 5;
    this.maxScrollCache = Math.max(0, fixtures.length - visibleRows);
    const startIdx = Math.max(0, Math.min(this.maxScrollCache, this.scrollOffset));
    const slice = fixtures.slice(startIdx, startIdx + visibleRows);

    if (slice.length === 0) {
      drawText(ctx, t('league.fixtures_empty'), vx + vw / 2, vy + vh / 2, { size: 14, color: '#94A3B8', align: 'center' });
      return;
    }

    const rowPitch = Math.max(46, Math.floor((vh - 64) / visibleRows));
    const rowH = Math.min(44, rowPitch - 6);
    const clubMaxW = Math.max(130, Math.round(vw * 0.29));

    slice.forEach((fx, i) => {
      const fy = vy + 40 + i * rowPitch;
      const midY = fy + rowH * 0.5;
      const home = clubs.find(c => c.id === fx.homeClubId);
      const away = clubs.find(c => c.id === fx.awayClubId);
      const involvesUser = fx.homeClubId === league.getUserClub().id || fx.awayClubId === league.getUserClub().id;
      const homeHov = hits.isHovered(vx, fy, vw / 2 - 42, rowH);
      const awayHov = hits.isHovered(vx + vw / 2 + 42, fy, vw / 2 - 42, rowH);
      drawRoundRect(
        ctx,
        vx,
        fy,
        vw,
        rowH,
        6,
        involvesUser ? '#24342D' : (homeHov || awayHov) ? '#202B3A' : THEME.BG_CARD,
        involvesUser ? THEME.LIME : (homeHov || awayHov) ? '#64748B' : '#2A3647',
        involvesUser ? 1.8 : 1.2
      );

      if (home) {
        drawClubCrest(ctx, vx + 26, midY, 10, home);
      }
      drawText(ctx, fitText(ctx, home ? getClubDisplayName(home) : fx.homeClubId, clubMaxW, 13, true), vx + 44, midY, {
        size: 13,
        bold: true,
        color: homeHov ? THEME.GOLD_LIGHT : THEME.PAPER_CREAM,
      });

      const scoreStr = fx.played ? `${fx.homeGoals ?? 0} : ${fx.awayGoals ?? 0}` : 'VS';
      drawRoundRect(ctx, vx + vw / 2 - 40, midY - 14, 80, 28, 5, '#0B0F15', fx.played ? THEME.GOLD_LIGHT : '#475569', 1.4);
      drawText(ctx, scoreStr, vx + vw / 2, midY, {
        size: 14,
        bold: true,
        color: fx.played ? THEME.GOLD_LIGHT : '#94A3B8',
        align: 'center',
        mono: true,
      });

      drawText(ctx, fitText(ctx, away ? getClubDisplayName(away) : fx.awayClubId, clubMaxW, 13, true), vx + vw - 44, midY, {
        size: 13,
        bold: true,
        color: awayHov ? THEME.GOLD_LIGHT : THEME.PAPER_CREAM,
        align: 'right',
      });
      if (away) {
        drawClubCrest(ctx, vx + vw - 26, midY, 10, away);
      }

      if (home) {
        hits.add(vx, fy, vw / 2 - 42, rowH, () => {
          if (!this.dragMoved) {
            SoundEngine.playClick();
            this.selectedClubId = home.id;
            this.clubModalScroll = 0;
          }
        });
      }
      if (away) {
        hits.add(vx + vw / 2 + 42, fy, vw / 2 - 42, rowH, () => {
          if (!this.dragMoved) {
            SoundEngine.playClick();
            this.selectedClubId = away.id;
            this.clubModalScroll = 0;
          }
        });
      }
    });

    drawText(
      ctx,
      t('league.fixtures_footer', { from: startIdx + 1, to: startIdx + slice.length, total: fixtures.length }),
      vx + vw / 2 - 48,
      vy + vh - 12,
      {
        size: 12,
        color: '#94A3B8',
        align: 'center',
      }
    );
    drawButton(ctx, hits, vx + vw - 92, vy + vh - 24, 42, 22, '▲', () => {
      this.onWheel(-1);
    }, { variant: 'ghost', disabled: startIdx <= 0, fontSize: 12 });
    drawButton(ctx, hits, vx + vw - 44, vy + vh - 24, 42, 22, '▼', () => {
      this.onWheel(1);
    }, { variant: 'ghost', disabled: startIdx >= this.maxScrollCache, fontSize: 12 });
  }

  private renderPlayerBoardViewport(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    tier: number,
    mode: 'scorers' | 'assisters' | 'goldenboy',
    vx: number,
    vy: number,
    vw: number,
    vh: number,
    actions: LeagueRenderActions
  ): void {
    const rows =
      mode === 'scorers'
        ? league.getTierTopScorers(tier, 30)
        : mode === 'assisters'
          ? league.getTierTopAssisters(tier, 30)
          : league.getTierGoldenBoy(tier, 30);

    const colClub = vx + Math.round(vw * 0.465);
    const colCa = vx + Math.round(vw * 0.695);
    const colAvg = vx + Math.round(vw * 0.795);
    const colStat = vx + Math.round(vw * 0.92);
    const pNameMaxW = Math.max(120, Math.round(vw * 0.29));
    const clubNameMaxW = Math.max(96, Math.round(vw * 0.19));

    const headerH = 24;
    const footerH = 26;
    const visibleRows = 7;
    const rowPitch = Math.max(34, Math.floor((vh - headerH - footerH - 6) / visibleRows));
    const rowH = Math.min(34, rowPitch - 4);

    drawRoundRect(ctx, vx, vy + 2, vw, headerH, 5, '#10161F', '#2B384A', 1.2);
    drawText(ctx, t('league.col_rank'), vx + 22, vy + 14, { size: 12, bold: true, color: THEME.GOLD_LIGHT, align: 'center' });
    drawText(ctx, t('league.col_player_hint'), vx + 62, vy + 14, { size: 12, bold: true, color: THEME.GOLD_LIGHT });
    drawText(ctx, t('league.col_club'), colClub, vy + 14, { size: 12, bold: true, color: '#94A3B8' });
    drawText(ctx, 'CA', colCa, vy + 14, { size: 12, bold: true, color: '#94A3B8', align: 'center' });
    drawText(ctx, t('league.col_avg'), colAvg, vy + 14, { size: 12, bold: true, color: '#94A3B8', align: 'center' });
    drawText(ctx, mode === 'scorers' ? t('league.col_goals') : mode === 'assisters' ? t('league.col_assists') : t('league.col_ga'), colStat, vy + 14, {
      size: 12,
      bold: true,
      color: THEME.LIME,
      align: 'center',
    });

    this.maxScrollCache = Math.max(0, rows.length - visibleRows);
    const startIdx = Math.max(0, Math.min(this.maxScrollCache, this.scrollOffset));
    const slice = rows.slice(startIdx, startIdx + visibleRows);

    if (slice.length === 0) {
      drawText(ctx, t('league.board_empty'), vx + vw / 2, vy + vh / 2, {
        size: 14,
        color: '#94A3B8',
        align: 'center',
      });
      return;
    }

    slice.forEach((row, visIdx) => {
      const idx = startIdx + visIdx;
      const rowTop = vy + headerH + 6 + visIdx * rowPitch;
      const ry = rowTop + rowH * 0.5;
      const isAlumni = !!row.player.formerUserClub;
      const isUser = row.isUserClub;
      const isSpecial = isAlumni || isUser;
      const goals = row.player.seasonStats.goals;
      const assists = row.player.seasonStats.assists;
      const hov = hits.isHovered(vx, rowTop, vw, rowH);

      drawRoundRect(
        ctx,
        vx,
        rowTop,
        vw,
        rowH,
        6,
        isUser ? '#21332B' : hov ? '#243040' : THEME.BG_CARD,
        isAlumni ? '#38BDF8' : isUser ? THEME.LIME : '#2A3647',
        isSpecial ? 1.8 : 1.2
      );

      drawRankTile(ctx, idx + 1, idx === 0 ? 'gold' : idx < 3 ? 'green' : 'neutral', vx + 22, ry, 19);
      drawBadge(ctx, vx + 42, ry - 10, 36, 20, row.player.role, '#0B0F15', THEME.PAPER_CREAM);

      const tag = isAlumni ? t('league.tag_alumni_bracket') : '';
      drawText(ctx, fitText(ctx, `${getPlayerDisplayName(row.player)} (${t('player.age_val', { age: row.player.age })})${tag}`, pNameMaxW, 13, isSpecial), vx + 84, ry, {
        size: 13,
        bold: isSpecial,
        color: isAlumni ? '#7DD3FC' : THEME.PAPER_CREAM,
      });
      const fog = league.getClubScoutFogLevel(row.clubId, row.player);
      const caLabel = fog === 0 ? `~${Math.round(row.player.ca / 5) * 5}` : String(row.player.ca);
      drawText(ctx, fitText(ctx, row.clubName, clubNameMaxW, 12.5), colClub, ry, { size: 12.5, color: '#CBD5E1' });
      drawText(ctx, caLabel, colCa, ry, { size: 12.5, bold: true, color: fog === 0 ? '#94A3B8' : THEME.GOLD_LIGHT, align: 'center', mono: true });
      drawText(ctx, row.avgRating > 0 ? row.avgRating.toFixed(1) : '-', colAvg, ry, {
        size: 12.5,
        color: row.avgRating >= 7.2 ? THEME.LIME : '#CBD5E1',
        align: 'center',
        mono: true,
      });

      const statStr =
        mode === 'scorers'
          ? t('league.stat_goals', { g: goals })
          : mode === 'assisters'
            ? t('league.stat_assists', { a: assists })
            : t('league.stat_ga', { g: goals, a: assists });
      drawText(ctx, statStr, colStat, ry, {
        size: 13,
        bold: true,
        color: THEME.LIME,
        align: 'center',
        mono: true,
      });

      hits.add(vx, rowTop, vw, rowH, () => {
        if (!this.dragMoved) {
          SoundEngine.playClick();
          actions.onInspectPlayer?.(row.player, {
            scoutFog: fog < 2,
            revealCount: fog === 2 ? 10 : fog === 1 ? 6 : 3,
          });
        }
      });
    });

    drawText(
      ctx,
      t('league.board_footer', { from: startIdx + 1, to: startIdx + slice.length, total: rows.length }),
      vx + vw / 2 - 48,
      vy + vh - 12,
      {
        size: 12,
        color: '#94A3B8',
        align: 'center',
      }
    );
    drawButton(ctx, hits, vx + vw - 92, vy + vh - 24, 42, 22, '▲', () => {
      this.onWheel(-1);
    }, { variant: 'ghost', disabled: startIdx <= 0, fontSize: 12 });
    drawButton(ctx, hits, vx + vw - 44, vy + vh - 24, 42, 22, '▼', () => {
      this.onWheel(1);
    }, { variant: 'ghost', disabled: startIdx >= this.maxScrollCache, fontSize: 12 });
  }

  private renderClubDetailModal(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    tier: number,
    actions: LeagueRenderActions
  ): void {
    const clubs = league.getTierClubs(tier);
    const entry: ClubDirectoryEntry | undefined = clubs.find(c => c.id === this.selectedClubId);
    if (!entry) {
      this.selectedClubId = null;
      return;
    }

    ctx.fillStyle = 'rgba(8, 12, 18, 0.84)';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    hits.clear();
    hits.add(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h, () => {
      this.selectedClubId = null;
    });

    const mx = 220;
    const my = 72;
    const mw = 840;
    const mh = 576;
    drawPrintCard(ctx, mx, my, mw, mh, { paper: false, topBandColor: THEME.BRASS, radius: 10, shadowOffset: 6 });
    hits.add(mx, my, mw, mh, () => {});

    const isUserEntry = entry.id === league.getState().userClubId;
    const clubFam = league.getClubIntelFamiliarity(entry.id);
    const clubMission = league.getClubScoutMission(entry.id);
    const winState = league.getTransferWindowState();
    const curTier = league.getState().currentTier ?? 7;
    const isTransferWinPhase = league.getState().phase === 'SUMMER_WINDOW' || league.getState().phase === 'WINTER_WINDOW';

    drawClubCrest(ctx, mx + 44, my + 42, 20, entry);
    drawText(ctx, `${getClubDisplayName(entry)} · ${tTierName(tier)}`, mx + 76, my + 30, { size: 17.5, bold: true, color: THEME.GOLD_LIGHT });
    drawText(
      ctx,
      t('league.club_modal_sub', { form: entry.formation ?? '4-4-2', count: (entry.squad ?? []).length, str: entry.baseStrength }),
      mx + 76,
      my + 52,
      { size: 12, color: '#CBD5E1' }
    );

    if (!isUserEntry) {
      drawBadge(
        ctx,
        mx + mw - 360,
        my + 22,
        104,
        24,
        t('league.club_fam', { fam: clubFam }),
        clubFam >= 70 ? '#14532D' : clubFam >= 30 ? '#1E3A5F' : '#1E293B',
        clubFam >= 70 ? THEME.LIME : clubFam >= 30 ? '#7DD3FC' : '#CBD5E1'
      );
      const scoutCost = league.getScoutClubCost(entry.id, tier);
      const scoutBtnLabel = clubFam >= 100
        ? t('league.club_scout_done')
        : clubMission
          ? t('league.club_scout_busy', { rounds: clubMission.roundsLeft })
          : isTransferWinPhase
            ? t('league.club_scout_rush', { cost: formatAmount(scoutCost) })
            : t('league.club_scout_btn', { cost: formatAmount(scoutCost) });
      drawButton(ctx, hits, mx + mw - 248, my + 16, 140, 36, scoutBtnLabel, () => {
        const res = league.scoutLeagueClub(entry.id, tier);
        if (res.ok) {
          SoundEngine.playClick();
          actions.onSave?.();
          actions.onToast?.(res.message || t('lm.scout.club_ok', { club: getClubDisplayName(entry), fam: res.familiarity ?? clubFam }), THEME.GOLD_LIGHT);
        } else {
          actions.onToast?.(res.reason || '', THEME.RED_LIGHT);
        }
      }, { variant: clubFam >= 100 || !!clubMission ? 'ghost' : 'gold', disabled: clubFam >= 100 || !!clubMission, fontSize: 11.5 });
    }

    drawButton(ctx, hits, mx + mw - 100, my + 16, 82, 36, t('common.close'), () => {
      this.selectedClubId = null;
    }, { variant: 'ghost', fontSize: 13, icon: 'close' });

    const sortKeyOf = (p: DraftPlayer) => {
      const f = league.getClubScoutFogLevel(entry.id, p);
      return f === 0 ? Math.round(p.ca / 5) * 5 : p.ca;
    };
    const squad = [...(entry.squad ?? [])].sort((a, b) => sortKeyOf(b) - sortKeyOf(a));
    const visible = 9;
    const maxS = Math.max(0, squad.length - visible);
    this.clubModalMaxScroll = maxS;
    const sIdx = Math.max(0, Math.min(maxS, this.clubModalScroll));
    const slice = squad.slice(sIdx, sIdx + visible);

    slice.forEach((p, i) => {
      const py = my + 84 + i * 48;
      const isAlum = !!p.formerUserClub;
      const fog = league.getClubScoutFogLevel(entry.id, p);
      const canNegotiate = winState.isOpen && !isUserEntry;
      const canLoan = canNegotiate && p.age <= 21 && tier <= curTier;
      const actionZoneW = canNegotiate ? (canLoan ? 124 : 64) : 0;

      drawRoundRect(
        ctx,
        mx + 20,
        py,
        mw - 40,
        42,
        6,
        THEME.BG_CARD,
        isAlum ? '#38BDF8' : '#2A3647',
        isAlum ? 1.8 : 1.2
      );
      drawBadge(ctx, mx + 30, py + 10, 42, 22, p.role, '#0B0F15', THEME.PAPER_CREAM);
      const isWatched = !isUserEntry && league.isPlayerWatched(p.id);
      const watchPrefix = isWatched ? '★ ' : '';
      const tag = isAlum ? t('league.tag_my_alumni') : '';
      drawText(ctx, fitText(ctx, `${watchPrefix}${getPlayerDisplayName(p)} (${t('player.age_val', { age: p.age })})${tag}`, 280, 13.5, isAlum || isWatched), mx + 82, py + 21, {
        size: 13.5,
        bold: isAlum || isWatched,
        color: isWatched ? THEME.GOLD_LIGHT : isAlum ? '#7DD3FC' : THEME.PAPER_CREAM,
      });

      const caPaLabel = fog === 2
        ? `CA ${p.ca} / PA ${p.pa ?? p.ca}`
        : fog === 1
          ? (() => { const r = league.getFoggedPaRange(p); return `CA ${p.ca} / PA ${r.min}~${r.max}`; })()
          : `CA ~${Math.round(p.ca / 5) * 5} / PA ???`;
      drawText(ctx, caPaLabel, mx + 380, py + 21, {
        size: 12.5,
        bold: true,
        color: fog === 2 ? THEME.GOLD_LIGHT : fog === 1 ? '#CBD5E1' : '#94A3B8',
        mono: true,
      });
      drawText(ctx, t('league.club_player_stats', { apps: p.seasonStats.appearances, g: p.seasonStats.goals, a: p.seasonStats.assists }), mx + mw - 36 - actionZoneW, py + 21, {
        size: 12.5,
        color: THEME.LIME,
        align: 'right',
        mono: true,
      });

      hits.add(mx + 20, py, mw - 40 - actionZoneW, 42, () => {
        SoundEngine.playClick();
        actions.onInspectPlayer?.(p, {
          scoutFog: fog < 2,
          fogLevel: fog,
          revealCount: fog === 2 ? 10 : fog === 1 ? 6 : 3,
        });
      });

      if (canNegotiate) {
        const btnY = py + 7;
        const inqX = mx + mw - 26 - (canLoan ? 116 : 56);
        drawButton(ctx, hits, inqX, btnY, 54, 28, t('league.club_inquire_btn'), () => {
          const res = league.startTransferNegotiation(p.id, entry.id, 'buy');
          if (res.ok) {
            SoundEngine.playClick();
            this.selectedClubId = null;
            actions.onSave?.();
            actions.onOpenNegotiation?.();
          } else {
            actions.onToast?.(res.reason || '', THEME.RED_LIGHT);
          }
        }, { variant: 'gold', fontSize: 11.5 });

        if (canLoan) {
          drawButton(ctx, hits, inqX + 58, btnY, 54, 28, t('league.club_loan_btn'), () => {
            const res = league.startTransferNegotiation(p.id, entry.id, 'loan');
            if (res.ok) {
              SoundEngine.playClick();
              this.selectedClubId = null;
              actions.onSave?.();
              actions.onOpenNegotiation?.();
            } else {
              actions.onToast?.(res.reason || '', THEME.RED_LIGHT);
            }
          }, { variant: 'primary', fontSize: 11.5 });
        }
      }
    });

    drawButton(ctx, hits, mx + 20, my + mh - 46, 86, 34, t('league.page_up'), () => {
      this.clubModalScroll = Math.max(0, this.clubModalScroll - 4);
    }, { variant: 'ghost', disabled: sIdx <= 0, fontSize: 12 });
    drawButton(ctx, hits, mx + 114, my + mh - 46, 86, 34, t('league.page_down'), () => {
      this.clubModalScroll = Math.min(maxS, this.clubModalScroll + 4);
    }, { variant: 'ghost', disabled: sIdx >= maxS, fontSize: 12 });

  }
}
