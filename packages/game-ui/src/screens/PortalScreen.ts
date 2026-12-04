/**
 * 页面 2：发行级 Portal 备战门户（PITCH PRINT v1.0 移动端大字舒展版）
 * - 左栏：一体式可撕红蓝对抗球票（含 140ms 沿打孔齿线撕票动画）+ 硬墨线赛前轻训练（盖确认红章）+ 更衣室沟通
 * - 右栏顶部：融合备战通道的「主教练战术夹板」（黄铜夹头 + 单行摘要 + 4 项备战快捷入口，点击 220ms easeOutBack 展开
 *   1-4 预案拨片 + 四段指令便签 + F1-F4 绝技与圣物一览）
 * - 右栏主体：舒展暖纸 `#N` 巨型斜体排名票（含俱乐部资金/名单/剩余轮次速览）+ 肉鸽赛季词条大字展示卡
 */

import { formatAmount, t, tStyleName, tTierName } from '../../../core/src/i18n';
import { LeagueManager } from '../../../core/src/LeagueManager';
import { getClubDisplayName, getPlayerDisplayName } from '../../../core/src/regions';
import { getSeasonStoryPortalHint } from '../../../core/src/StoryEvents';
import { WEATHER_INFO } from '../../../core/src/Chronicles';
import {
  getBranchExpansionWeight,
  getMetaUpgradeRequirement,
  META_BRANCHES,
  STADIUM_EXPANSION_THRESHOLDS,
  STADIUM_TIER_NAMES,
} from '../../../core/src/MetaTree';
import { computePerkSynergies } from '../../../core/src/PlayerPool';
import { MetaBranch, OpponentMatchupIntel, PrepTrainingKind, ScoutingZoneId, TacticalMoveRecord, TacticalPitchLine, TacticalReinforceRecord, TacticalWeaknessNode } from '../../../core/src/types';
import { getRelicDescAtLevel, getRelicLevel, getV6TierCaps, V6_RELICS } from '../../../core/src/v6/AstrolabeManager';
import type { V6CheckpointKey, V6RelicId } from '../../../core/src/v6/types';
import { FORMATIONS } from '../../../engine/src/formations';
import { TacticalStyle, TACTICAL_PRESETS } from '../../../engine/src/types';
import {
  ArtAssetId,
  AssetLoader,
  getDirectiveAssetId,
  getNewsPhotoLayers,
  getPerkAssetId,
  getPortalStadiumAssetId,
  getRelicAssetId,
  getScoutLockerRoomAssetId,
  getSkillAssetId,
  getStadiumBowlAssetId,
} from '../AssetLoader';
import { renderSkillSlot } from '../components/SkillSlotView';
import { renderDirectiveCardSlot } from '../components/DirectiveCardView';
import { renderRelicSlot } from '../components/RelicSlotView';
import { drawPitchSurface } from '../components/TacticalPitchView';
import { drawBrassRivet } from '../AstrolabeVisuals';
import { drawOldCoachAvatar, drawPlayerAvatar } from '../AvatarRenderer';
import {
  drawBadge,
  drawBroadcastHeader,
  drawButton,
  drawFoilShimmer,
  drawNavRail,
  drawPrintCard,
  drawRoundRect,
  drawStamp,
  drawText,
  drawWrappedText,
  fitText,
  getHalftonePattern,
  getPaperGrainPattern,
  HitRegistry,
  NavRailTab,
} from '../CanvasKit';
import { drawClubCrest } from '../ClubVisuals';
import { easeOutBack, easeOutCubic, StadiumFlyoverState } from '../Motion';
import { PortalLayoutMode } from '../SettingsModal';
import { SoundEngine } from '../SoundEngine';
import { RENDER_METRICS, THEME, VIEWPORT } from '../Theme';
import { TutorialAnchors } from '../TutorialOverlay';
import { drawIcon, drawSkillGlyph, SkillGlyphKind } from '../VectorIcons';
import { resolveShowcaseItem } from './TrophyRoomScreen';

/** 7 张主场外立面图（1600×655）内嵌 LED 空屏的归一化相对坐标，随球场绘制矩形等比锁定 */
const STADIUM_LED_NORM = { rx: 0.39, ry: 0.29618, rw: 0.22, rh: 0.23206 } as const;
const DEFAULT_STADIUM_ASPECT = 1600 / 655;

/** 现代半透明战术 HUD 玻璃卡片绘制器（零 ctx.filter / 零 shadowBlur） */
function drawHudCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  accentColor: string,
  opts: { lightPaper?: boolean } = {}
): void {
  ctx.save();
  drawRoundRect(ctx, x + 2, y + 4, w, h, 8, 'rgba(4, 10, 8, 0.36)');
  const bgGrad = ctx.createLinearGradient(x, y, x, y + h);
  if (opts.lightPaper) {
    bgGrad.addColorStop(0, 'rgba(246, 241, 230, 0.90)');
    bgGrad.addColorStop(1, 'rgba(234, 226, 208, 0.84)');
  } else {
    bgGrad.addColorStop(0, 'rgba(12, 28, 22, 0.62)');
    bgGrad.addColorStop(1, 'rgba(7, 18, 14, 0.72)');
  }
  drawRoundRect(ctx, x, y, w, h, 8, bgGrad, opts.lightPaper ? 'rgba(26, 25, 23, 0.52)' : 'rgba(244, 239, 228, 0.18)', 1.2);

  ctx.fillStyle = accentColor;
  ctx.fillRect(x + 12, y, Math.min(96, w * 0.32), 2.5);
  ctx.fillStyle = opts.lightPaper ? 'rgba(255, 255, 255, 0.65)' : 'rgba(244, 239, 228, 0.22)';
  ctx.fillRect(x + 12 + Math.min(96, w * 0.32) + 6, y + 0.5, w - Math.min(96, w * 0.32) - 30, 1);

  const cl = 8;
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x, y + cl); ctx.lineTo(x, y); ctx.lineTo(x + cl, y);
  ctx.moveTo(x + w - cl, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + cl);
  ctx.moveTo(x, y + h - cl); ctx.lineTo(x, y + h); ctx.lineTo(x + cl, y + h);
  ctx.moveTo(x + w - cl, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - cl);
  ctx.stroke();
  ctx.restore();
}

/** 矢量裁判哨图标（零 ctx.filter / 零 shadowBlur），用于「开始比赛」主按钮 */
function drawRefereeWhistle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale = 1
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // 挂绳金属环（左上）
  ctx.strokeStyle = '#F5D061';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.arc(-11.5, -2.5, 3.2, 0, Math.PI * 2);
  ctx.stroke();

  // 哨身轮廓（左圆共振腔 + 右伸哨嘴）
  ctx.beginPath();
  ctx.moveTo(-8.5, -3.5);
  ctx.lineTo(1.5, -3.5);
  // 吹气出音口凹槽
  ctx.lineTo(3.2, -1.2);
  ctx.lineTo(6.2, -3.5);
  ctx.lineTo(13.5, -3.5);
  ctx.lineTo(13.5, 1.6);
  ctx.lineTo(4.5, 3.2);
  ctx.arc(-2.5, 2.5, 7.2, 0.12, Math.PI * 1.18, false);
  ctx.closePath();
  ctx.fillStyle = THEME.PAPER_CREAM;
  ctx.fill();
  ctx.strokeStyle = THEME.INK_LINE;
  ctx.lineWidth = 1.9;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // 金属高光与共振腔暗环
  ctx.fillStyle = THEME.BRASS;
  ctx.beginPath();
  ctx.arc(-2.5, 2.6, 3.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = THEME.INK_LINE;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-6, -1.6);
  ctx.lineTo(11, -1.6);
  ctx.stroke();

  // 哨音声波短弧（吹响开赛动感）
  ctx.strokeStyle = THEME.LIME;
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(4.2, -5.2, 3.8, -Math.PI * 0.78, -Math.PI * 0.22);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(4.2, -5.2, 6.8, -Math.PI * 0.76, -Math.PI * 0.24);
  ctx.stroke();

  ctx.restore();
}

export interface PortalRenderActions {
  portalLayout?: PortalLayoutMode;
  flyover?: StadiumFlyoverState;
  onOpenSettings?: () => void;
  onNavigate: (tab: NavRailTab, opts?: { tier?: number }) => void;
  onStartMatch: () => void;
  onQuickSim?: () => void;
  onSave?: () => void;
  onToast?: (msg: string, color?: string) => void;
  onSeasonStarted?: () => void;
  onBurst?: (x: number, y: number, color?: string) => void;
  onShake?: (intensity: number, dur: number) => void;
}

const STYLE_GLYPH: Record<TacticalStyle, SkillGlyphKind> = {
  tiki_taka: 'tiki',
  gegenpress: 'press',
  wing_play: 'wing',
  counter: 'counter',
  park_bus: 'bus',
  balanced: 'balanced',
};

const STYLE_ICON_ART: Record<TacticalStyle, ArtAssetId> = {
  tiki_taka: 'icon_style_tiki',
  gegenpress: 'icon_style_press',
  wing_play: 'icon_style_wing',
  counter: 'icon_style_counter',
  park_bus: 'icon_style_bus',
  balanced: 'icon_style_balanced',
};

const ELEMENT_COLOR: Record<string, string> = {
  press: THEME.VERMILION,
  pass: THEME.COBALT,
  wing: THEME.BRASS,
  iron: THEME.LIME,
  blitz: THEME.VIOLET,
};

function mapRoleToScoutZone(role: string): ScoutingZoneId {
  if (role === 'GK' || role === 'ST') return 'gk_core';
  if (role === 'CB') return 'defense';
  if (['LB', 'RB', 'LWB', 'RWB', 'LM', 'RM', 'LW', 'RW'].includes(role)) return 'wings';
  return 'midfield';
}

function drawCroppedArt(
  ctx: CanvasRenderingContext2D,
  assetId: ArtAssetId,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  alpha = 0.28
): void {
  const img = AssetLoader.get(assetId);
  if (!img || typeof ctx.drawImage !== 'function') return;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 2, w - 4, h - 4, radius);
  ctx.clip();
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, x + 2, y + 2, w - 4, h - 4);
  ctx.restore();
}

function traceUnifiedTicketPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seamX: number,
  r: number,
  nr: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(seamX - nr, y);
  ctx.arc(seamX, y, nr, Math.PI, 0, true);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(seamX + nr, y + h);
  ctx.arc(seamX, y + h, nr, 0, Math.PI, true);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function traceLeftTearHalfPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  nr: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - nr, y);
  ctx.arc(x + w, y, nr, Math.PI, Math.PI / 2, true);
  ctx.lineTo(x + w, y + h - nr);
  ctx.arc(x + w, y + h, nr, -Math.PI / 2, Math.PI, true);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function traceRightStubHalfPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  nr: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + nr, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + nr, y + h);
  ctx.arc(x, y + h, nr, 0, -Math.PI / 2, true);
  ctx.lineTo(x, y + nr);
  ctx.arc(x, y, nr, Math.PI / 2, 0, true);
  ctx.closePath();
}

function drawPerforationHoles(
  ctx: CanvasRenderingContext2D,
  seamX: number,
  y: number,
  h: number,
  nr: number
): void {
  const startY = y + nr + 7;
  const endY = y + h - nr - 7;
  ctx.save();
  ctx.strokeStyle = 'rgba(17, 20, 18, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(seamX, startY);
  ctx.lineTo(seamX, endY);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let hy = startY; hy <= endY; hy += 10) {
    ctx.fillStyle = THEME.BG_DEEP;
    ctx.beginPath();
    ctx.arc(seamX, hy, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(17, 20, 18, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function drawTicketSurface(
  ctx: CanvasRenderingContext2D,
  traceFn: () => void,
  boundX: number,
  boundY: number,
  boundW: number,
  boundH: number,
  grain: CanvasPattern | null,
  bandH = 26
): void {
  ctx.save();
  ctx.translate(5, 5);
  traceFn();
  ctx.fillStyle = THEME.HARD_SHADOW;
  ctx.fill();
  ctx.restore();

  traceFn();
  ctx.fillStyle = THEME.PAPER_CREAM;
  ctx.fill();

  if (grain) {
    ctx.save();
    traceFn();
    ctx.clip();
    ctx.fillStyle = grain;
    ctx.fillRect(boundX, boundY, boundW, boundH);
    ctx.restore();
  }

  ctx.save();
  traceFn();
  ctx.clip();
  ctx.fillStyle = THEME.VERMILION;
  ctx.fillRect(boundX, boundY, boundW, bandH);
  ctx.strokeStyle = THEME.INK_LINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(boundX, boundY + bandH);
  ctx.lineTo(boundX + boundW, boundY + bandH);
  ctx.stroke();
  ctx.restore();

  traceFn();
  ctx.strokeStyle = THEME.INK_LINE;
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

function drawTicketStubContent(
  ctx: CanvasRenderingContext2D,
  stubX: number,
  stubY: number,
  stubW: number,
  seasonNumber: number,
  currentRound: number,
  isHome: boolean
): void {
  const stubCx = stubX + stubW / 2;

  // 顶条轮次标识
  drawText(ctx, t('portal.ticket.round', { r: currentRound }), stubCx, stubY + 13, {
    size: 13,
    bold: true,
    color: THEME.PAPER_CREAM,
    align: 'center',
    rawSize: true,
  });

  // 上部检票信息区
  drawText(ctx, t('portal.ticket.stub'), stubCx, stubY + 42, {
    size: 11.5,
    bold: true,
    color: THEME.PAPER_MUTED,
    align: 'center',
    rawSize: true,
  });
  ctx.strokeStyle = 'rgba(17, 20, 18, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(stubX + 12, stubY + 54);
  ctx.lineTo(stubX + stubW - 12, stubY + 54);
  ctx.stroke();

  drawText(ctx, t('portal.ticket.season', { s: seasonNumber }), stubCx, stubY + 69, {
    size: 12,
    bold: true,
    color: THEME.PAPER_INK,
    align: 'center',
    mono: true,
    rawSize: true,
  });
  const serial = `NO.${String(seasonNumber * 100 + currentRound).padStart(4, '0')}`;
  drawText(ctx, serial, stubCx, stubY + 86, {
    size: 11.5,
    bold: true,
    color: THEME.VERMILION,
    align: 'center',
    mono: true,
    rawSize: true,
  });

  // 中部竖排条形码区（横条叠放模拟球票检票码）
  const bars = [3, 1.5, 4, 1.5, 2, 3.5, 1.5, 1.5, 4.5, 2, 1.5, 3, 2, 4, 1.5, 2.5];
  const barLeft = stubX + 14;
  const barW = stubW - 28;
  let barY = stubY + 104;
  ctx.fillStyle = THEME.INK_LINE;
  bars.forEach((bw, idx) => {
    if (barY + bw <= stubY + 178) {
      if (idx % 2 === 0) {
        ctx.fillRect(barLeft, barY, barW, bw);
      }
      barY += bw + 2.2;
    }
  });
  drawText(ctx, 'FM-2026', stubCx, stubY + 190, {
    size: 10.5,
    bold: true,
    color: THEME.PAPER_MUTED,
    align: 'center',
    mono: true,
    rawSize: true,
  });

  // 下部虚线分隔 + 橡胶章 + 撕票提示
  ctx.save();
  ctx.strokeStyle = 'rgba(17, 20, 18, 0.25)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(stubX + 12, stubY + 206);
  ctx.lineTo(stubX + stubW - 12, stubY + 206);
  ctx.stroke();
  ctx.restore();

  drawStamp(ctx, isHome ? t('portal.ticket.home') : t('portal.ticket.away'), stubCx, stubY + 244, THEME.VERMILION, -12, 0.78);
  drawText(ctx, t('portal.ticket.tear'), stubCx, stubY + 286, {
    size: 11.5,
    bold: true,
    color: THEME.PAPER_MUTED,
    align: 'center',
    rawSize: true,
  });
}

const INFRA_AREAS: ReadonlyArray<{
  id: 'exterior' | 'interior';
  title: string;
  icon: 'home' | 'ball';
  sub: string;
  branches: [MetaBranch, MetaBranch, MetaBranch, MetaBranch];
  accent: string;
}> = [
  {
    id: 'exterior',
    title: 'portal.infra.ext_title',
    icon: 'home',
    sub: 'portal.infra.ext_sub',
    branches: ['stadium', 'finance', 'academy', 'transfer'],
    accent: THEME.BRASS,
  },
  {
    id: 'interior',
    title: 'portal.infra.int_title',
    icon: 'ball',
    sub: 'portal.infra.int_sub',
    branches: ['training_ground', 'medical', 'scout', 'analytics'],
    accent: THEME.LIME,
  },
];

const INFRA_BRANCH_ICON: Record<MetaBranch, 'infra' | 'chart' | 'sparkle' | 'refresh' | 'bolt' | 'stat_fit' | 'tactics' | 'book'> = {
  stadium: 'infra',
  finance: 'chart',
  academy: 'sparkle',
  transfer: 'refresh',
  training_ground: 'bolt',
  medical: 'stat_fit',
  scout: 'tactics',
  analytics: 'book',
};

interface NumberRoller {
  display: number;
  from: number;
  target: number;
  elapsed: number;
  flash: number;
}

export class PortalScreen {
  private prepToast = '';
  private scoutModalOpen = false;
  private perksModalOpen = false;
  private rightCardTab: 'news' | 'perks' = 'news';
  private newspaperModalOpen = false;
  private newspaperClosing = false;
  private newspaperOpenAnim = 0;
  private newspaperIssueIdx = 0;
  private newspaperClipMode = false;
  private newspaperLeftSnap: HTMLCanvasElement | null = null;
  private newspaperRightSnap: HTMLCanvasElement | null = null;
  private newspaperSnapKey = '';
  private scoutNotice = '';
  private selectedZoneId: ScoutingZoneId | null = null;
  private selectedScoutUserId: string | null = null;
  private tacticalBoardMode: 'attack' | 'reinforce' = 'attack';
  private selectedTacticalUserSlot: number | null = null;
  private activeTacticalMoveAnim: {
    move: TacticalMoveRecord;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    passerX: number;
    passerY: number;
    elapsed: number;
    duration: number;
  } | null = null;
  private activeTacticalReinforceAnim: {
    record: TacticalReinforceRecord;
    targetX: number;
    targetY: number;
    helpers: Array<{ slotIdx: number; x: number; y: number; shirtNumber: number; role: string; name: string }>;
    elapsed: number;
    duration: number;
  } | null = null;
  private scoutFlipAnims: Partial<Record<ScoutingZoneId, number>> = {};
  private scoutEnvelopeAnims: Record<string, number> = {};
  private scoutLinkFlash = 0;
  private scoutDustPuffs: Array<{ x: number; y: number; timer: number; maxTimer: number; color: string }> = [];
  private scoutEnterElapsed = 0.65;
  private readonly scoutEnterDuration = 0.65;
  private animTime = 0;
  private stampAnimTimer = 0;
  private lastLayoutWasStadium = true;

  // 场景化「主场建设」视角：默认收起；点击任意设施后 8 卡底栏平滑上移，蓝图施工抽屉从底部向上拉出（460ms 展开 / 340ms 收起 + 1180ms 施工显影动效）
  private infraMode = false;
  private selectedInfraBranch: MetaBranch | null = null;
  private infraDrawerBranch: MetaBranch | null = null;
  private infraDrawerAnim = 0;
  private infraDrawerShimmer = 0;
  private infraPreviewTier: number | null = null;
  private infraToast = '';
  private infraFlipAnim: { branch: MetaBranch; elapsed: number; duration: number } | null = null;
  private infraUpgradeAnim: { branch: MetaBranch; fromLv: number; toLv: number; elapsed: number; duration: number } | null = null;
  private stadiumReveal: { fromTier: number; toTier: number; elapsed: number; duration: number } | null = null;

  public setInfraMode(enabled: boolean): void {
    this.infraMode = enabled;
    this.infraToast = '';
    this.infraPreviewTier = null;
    this.selectedInfraBranch = null;
    this.infraDrawerBranch = null;
    this.infraDrawerAnim = 0;
    this.infraDrawerShimmer = 0;
    this.infraFlipAnim = null;
    this.infraUpgradeAnim = null;
    if (enabled) {
      this.clipboardOpen = false;
      this.scoutModalOpen = false;
      this.perksModalOpen = false;
    }
  }

  // 数值滚动与荧光绿脉冲反馈（220ms）
  private rollFunds: NumberRoller | null = null;
  private rollMeta: NumberRoller | null = null;
  private rollPoints: NumberRoller | null = null;

  // 赛前轻训练「已练」红章砸章回弹（180ms easeOutBack + 油墨粒子）
  private prepStampAnim: { kind: PrepTrainingKind; elapsed: number } | null = null;

  // 右上角「主教练战术夹板抽屉」状态（默认收起）
  private clipboardOpen = false;
  private clipboardAnim = 0; // 0 = 收起, 1 = 展开
  private clipboardSeg: V6CheckpointKey = 's1';
  private selectedRelicId: V6RelicId | null = null;

  // 开球撕票动画（140ms 后触发 onStartMatch）
  private ticketTearTimer = 0;
  private pendingStartMatch: (() => void) | null = null;

  // 飞越球场转场期 LED 巨幕离屏缓存（避免缩放期间逐帧重绘文字与队徽，确保锁满 60fps）
  private flyoverLedCanvas: HTMLCanvasElement | null = null;
  private flyoverLedKey = '';

  private syncRoller(cur: NumberRoller | null, actual: number): NumberRoller {
    if (!cur) {
      return { display: actual, from: actual, target: actual, elapsed: 0.22, flash: 0 };
    }
    if (cur.target !== actual) {
      cur.from = cur.display;
      cur.target = actual;
      cur.elapsed = 0;
      cur.flash = 1;
    }
    return cur;
  }

  private stepRoller(cur: NumberRoller | null, dt: number): void {
    if (!cur) return;
    if (cur.elapsed < 0.22) {
      cur.elapsed = Math.min(0.22, cur.elapsed + dt);
      const t = easeOutCubic(cur.elapsed / 0.22);
      cur.display = cur.from + (cur.target - cur.from) * t;
    } else {
      cur.display = cur.target;
    }
    if (cur.flash > 0) {
      cur.flash = Math.max(0, cur.flash - dt / 0.42);
    }
  }

  private drawPrepDoneStamp(
    ctx: CanvasRenderingContext2D,
    kind: PrepTrainingKind,
    cx: number,
    cy: number,
    baseScale: number
  ): void {
    const anim = this.prepStampAnim && this.prepStampAnim.kind === kind ? this.prepStampAnim : null;
    if (!anim) {
      drawStamp(ctx, t('portal.prep.done_stamp'), cx, cy, THEME.VERMILION, -12, baseScale);
      return;
    }
    const p = easeOutBack(Math.min(1, anim.elapsed / 0.18));
    const slamScale = baseScale * (1.58 - 0.58 * p);
    drawStamp(ctx, t('portal.prep.done_stamp'), cx, cy, THEME.VERMILION, -12, slamScale);

    // 3 粒朱红油墨微粒向外轻弹并淡出（240ms）
    if (anim.elapsed < 0.24) {
      const pt = anim.elapsed / 0.24;
      const alpha = Math.max(0, 1 - pt);
      const dirs: Array<[number, number, number]> = [
        [-14, -10, 2.2],
        [15, -8, 1.8],
        [12, 11, 2.0],
      ];
      ctx.save();
      ctx.fillStyle = THEME.VERMILION;
      ctx.globalAlpha = alpha;
      for (const [dx, dy, r] of dirs) {
        const dist = easeOutCubic(pt);
        ctx.beginPath();
        ctx.arc(cx + dx * dist, cy + dy * dist, r * (1 - pt * 0.45), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private releaseNewspaperSnapshots(): void {
    this.newspaperLeftSnap = null;
    this.newspaperRightSnap = null;
    this.newspaperSnapKey = '';
  }

  private openNewspaperModal(league: LeagueManager): void {
    const latestIssue = league.getLatestNewspaperIssue();
    this.newspaperModalOpen = true;
    this.newspaperClosing = false;
    this.newspaperOpenAnim = 0.02;
    this.newspaperIssueIdx = 0;
    this.newspaperClipMode = false;
    this.releaseNewspaperSnapshots();
    if (latestIssue) league.markNewspaperRead(latestIssue.round);
  }

  private startCloseNewspaperModal(): void {
    if (!this.newspaperModalOpen || this.newspaperClosing) return;
    this.newspaperClipMode = false;
    this.newspaperClosing = true;
  }

  private closeNewspaperModalImmediate(): void {
    this.newspaperModalOpen = false;
    this.newspaperClosing = false;
    this.newspaperOpenAnim = 0;
    this.newspaperClipMode = false;
    this.releaseNewspaperSnapshots();
  }

  public hasModalOpen(): boolean {
    return this.scoutModalOpen || this.newspaperModalOpen || this.perksModalOpen || this.clipboardOpen;
  }

  public isScoutModalOpen(): boolean {
    return this.scoutModalOpen;
  }

  public isAnimating(): boolean {
    const targetClip = this.clipboardOpen ? 1 : 0;
    return (
      this.lastLayoutWasStadium ||
      this.scoutModalOpen ||
      (this.newspaperModalOpen && (this.newspaperOpenAnim < 1 || this.newspaperClosing)) ||
      this.clipboardAnim !== targetClip ||
      this.ticketTearTimer > 0 ||
      this.stampAnimTimer > 0 ||
      this.scoutLinkFlash > 0 ||
      this.scoutDustPuffs.length > 0 ||
      this.activeTacticalMoveAnim !== null ||
      this.activeTacticalReinforceAnim !== null ||
      Object.keys(this.scoutEnvelopeAnims).length > 0 ||
      this.stadiumReveal !== null ||
      this.prepStampAnim !== null ||
      this.infraFlipAnim !== null ||
      this.infraUpgradeAnim !== null ||
      this.infraDrawerAnim !== (this.selectedInfraBranch ? 1 : 0) ||
      (this.infraDrawerShimmer > 0 && this.infraDrawerShimmer < 1) ||
      (this.rollFunds !== null && this.rollFunds.flash > 0) ||
      (this.rollMeta !== null && this.rollMeta.flash > 0) ||
      (this.rollPoints !== null && this.rollPoints.flash > 0)
    );
  }

  public update(dtSec: number): void {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    this.animTime += dt;
    if (this.stampAnimTimer > 0) {
      this.stampAnimTimer = Math.max(0, this.stampAnimTimer - dt);
    }
    if (this.scoutModalOpen && this.scoutEnterElapsed < this.scoutEnterDuration) {
      this.scoutEnterElapsed = Math.min(this.scoutEnterDuration, this.scoutEnterElapsed + Math.min(0.04, dt));
    }
    if (this.scoutLinkFlash > 0) {
      this.scoutLinkFlash = Math.max(0, this.scoutLinkFlash - dt);
    }
    for (const zKey of Object.keys(this.scoutFlipAnims) as ScoutingZoneId[]) {
      const rem = (this.scoutFlipAnims[zKey] ?? 0) - dt;
      if (rem <= 0) delete this.scoutFlipAnims[zKey];
      else this.scoutFlipAnims[zKey] = rem;
    }
    for (const eKey of Object.keys(this.scoutEnvelopeAnims)) {
      const rem = (this.scoutEnvelopeAnims[eKey] ?? 0) - dt;
      if (rem <= 0) delete this.scoutEnvelopeAnims[eKey];
      else this.scoutEnvelopeAnims[eKey] = rem;
    }
    for (let i = this.scoutDustPuffs.length - 1; i >= 0; i--) {
      this.scoutDustPuffs[i].timer -= dt;
      if (this.scoutDustPuffs[i].timer <= 0) this.scoutDustPuffs.splice(i, 1);
    }
    if (this.activeTacticalMoveAnim) {
      this.activeTacticalMoveAnim.elapsed += dt;
      if (this.activeTacticalMoveAnim.elapsed >= this.activeTacticalMoveAnim.duration) {
        this.activeTacticalMoveAnim = null;
      }
    }
    if (this.activeTacticalReinforceAnim) {
      this.activeTacticalReinforceAnim.elapsed += dt;
      if (this.activeTacticalReinforceAnim.elapsed >= this.activeTacticalReinforceAnim.duration) {
        this.activeTacticalReinforceAnim = null;
      }
    }
    if (this.prepStampAnim) {
      this.prepStampAnim.elapsed += dt;
      if (this.prepStampAnim.elapsed >= 0.28) {
        this.prepStampAnim = null;
      }
    }
    if (this.stadiumReveal) {
      this.stadiumReveal.elapsed += dt;
      if (this.stadiumReveal.elapsed >= this.stadiumReveal.duration) {
        this.stadiumReveal = null;
      }
    }
    const targetInfraDrawer = this.selectedInfraBranch ? 1 : 0;
    if (this.infraDrawerAnim < targetInfraDrawer) {
      this.infraDrawerAnim = Math.min(1, this.infraDrawerAnim + dt / 0.46);
    } else if (this.infraDrawerAnim > targetInfraDrawer) {
      this.infraDrawerAnim = Math.max(0, this.infraDrawerAnim - dt / 0.34);
      if (this.infraDrawerAnim <= 0.001 && !this.selectedInfraBranch) {
        this.infraDrawerBranch = null;
      }
    }
    if (this.infraDrawerShimmer > 0 && this.infraDrawerShimmer < 1) {
      this.infraDrawerShimmer = Math.min(1, this.infraDrawerShimmer + dt / 0.58);
    }
    if (this.infraFlipAnim) {
      this.infraFlipAnim.elapsed += dt;
      if (this.infraFlipAnim.elapsed >= this.infraFlipAnim.duration) {
        this.infraFlipAnim = null;
      }
    }
    if (this.infraUpgradeAnim) {
      this.infraUpgradeAnim.elapsed += dt;
      if (this.infraUpgradeAnim.elapsed >= this.infraUpgradeAnim.duration) {
        this.infraUpgradeAnim = null;
      }
    }
    this.stepRoller(this.rollFunds, dt);
    this.stepRoller(this.rollMeta, dt);
    this.stepRoller(this.rollPoints, dt);

    if (this.newspaperModalOpen) {
      if (this.newspaperClosing) {
        this.newspaperOpenAnim = Math.max(0, this.newspaperOpenAnim - dt / 0.30);
        if (this.newspaperOpenAnim <= 0) {
          this.closeNewspaperModalImmediate();
        }
      } else if (this.newspaperOpenAnim < 1) {
        this.newspaperOpenAnim = Math.min(1, this.newspaperOpenAnim + dt / 0.36);
      }
    }

    const targetClip = this.clipboardOpen ? 1 : 0;
    if (this.clipboardAnim !== targetClip) {
      const speed = this.clipboardOpen ? dt / 0.22 : dt / 0.18;
      this.clipboardAnim = this.clipboardOpen
        ? Math.min(1, this.clipboardAnim + speed)
        : Math.max(0, this.clipboardAnim - speed);
    }

    if (this.ticketTearTimer > 0) {
      this.ticketTearTimer = Math.max(0, this.ticketTearTimer - dt);
      if (this.ticketTearTimer === 0 && this.pendingStartMatch) {
        const fn = this.pendingStartMatch;
        this.pendingStartMatch = null;
        fn();
      }
    }
  }

  public handleEscape(): boolean {
    if (this.newspaperModalOpen) {
      if (this.newspaperClipMode) {
        this.newspaperClipMode = false;
        return true;
      }
      if (!this.newspaperClosing) {
        SoundEngine.playClick();
        this.startCloseNewspaperModal();
      }
      return true;
    }
    if (this.perksModalOpen) {
      this.perksModalOpen = false;
      return true;
    }
    if (this.scoutModalOpen) {
      this.scoutModalOpen = false;
      return true;
    }
    if (this.clipboardOpen) {
      this.clipboardOpen = false;
      return true;
    }
    if (this.infraMode) {
      this.infraMode = false;
      return true;
    }
    return false;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: PortalRenderActions
  ): void {
    this.lastLayoutWasStadium = actions.portalLayout !== 'classic';
    if (this.lastLayoutWasStadium) {
      this.renderStadiumPortal(ctx, hits, league, actions);
      return;
    }
    this.renderClassicPortal(ctx, hits, league, actions);
  }

  /** 球场门户（默认）：全景 T7→T1 自家主场 + 固定 LED 巨幕 + 底部球探/整备/早报三联工作台 */
  private renderStadiumPortal(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: PortalRenderActions
  ): void {
    const st = league.getState();
    const club = league.getUserClub();
    const standings = league.getStandings();
    const nextFx = league.getUserCurrentFixture();
    const tierInfo = league.getCurrentTierInfo();
    const diffStars = '★'.repeat(8 - tierInfo.tier) + '☆'.repeat(tierInfo.tier - 1);
    const userRankIdx = standings.findIndex(r => r.isUser);
    const userRow = standings[userRankIdx];
    const isSummerWindow = st.phase === 'SUMMER_WINDOW';
    const isWinterWindow = st.phase === 'WINTER_WINDOW';
    const isTransferWindow = isSummerWindow || isWinterWindow;
    const totalRounds = league.getTotalRegularRounds();
    const prep = isTransferWindow ? undefined : league.getInterMatchPrep();
    const grain = getPaperGrainPattern(ctx);

    // ==================== 相对坐标布局基准（随底部工作台与顶部播报栏自适应） ====================
    const HEADER_BOTTOM = 68;
    const DOCK_H = 210;
    const DOCK_Y = THEME.H - 12 - DOCK_H;
    const leftX = 96;
    const leftW = 340;
    const midX = 450;
    const midW = 456;
    const rightX = 920;
    const rightW = 342;
    const stageTop = HEADER_BOTTOM;
    const stageH = DOCK_Y - stageTop;
    const stageCenterX = midX + midW * 0.5;
    const fly = actions.flyover?.active ? actions.flyover : null;

    // ==================== Layer 0：独立晴空背景层（完整覆盖含超宽屏出血区） ====================
    ctx.fillStyle = '#5EB6E5';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    ctx.save();
    if (fly) {
      const skyPivotY = stageTop + stageH * 0.5;
      ctx.translate(stageCenterX, skyPivotY + fly.skyY);
      ctx.scale(fly.skyScale, fly.skyScale);
      ctx.translate(-stageCenterX, -skyPivotY);
    }
    const skyImg = AssetLoader.get('bg_portal_sky_clear');
    if (skyImg && typeof ctx.drawImage === 'function') {
      const sw = skyImg.naturalWidth || skyImg.width || THEME.W;
      const sh = skyImg.naturalHeight || skyImg.height || THEME.H;
      const scale = Math.max(VIEWPORT.w / sw, VIEWPORT.h / sh);
      const dw = sw * scale;
      const dh = sh * scale;
      ctx.drawImage(skyImg, THEME.W * 0.5 - dw * 0.5, THEME.H * 0.5 - dh * 0.5, dw, dh);
    }

    // ==================== Layer 1：天空与低消耗天气云层氛围（位于透明球场 PNG 背后） ====================
    const weather = prep?.weather ?? 'sunny';
    if (isSummerWindow) {
      const sumGrad = ctx.createLinearGradient(0, 0, THEME.W * 0.85, 420);
      sumGrad.addColorStop(0, 'rgba(255, 224, 130, 0.24)');
      sumGrad.addColorStop(0.55, 'rgba(255, 238, 180, 0.08)');
      sumGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sumGrad;
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, 560 - VIEWPORT.top);
    } else if (isWinterWindow) {
      const winGrad = ctx.createLinearGradient(0, 0, THEME.W * 0.85, 440);
      winGrad.addColorStop(0, 'rgba(125, 211, 252, 0.24)');
      winGrad.addColorStop(0.55, 'rgba(186, 230, 253, 0.10)');
      winGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = winGrad;
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, 560 - VIEWPORT.top);
    } else if (weather === 'rain') {
      ctx.fillStyle = 'rgba(14, 32, 46, 0.46)';
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, 560 - VIEWPORT.top);
    } else if (weather === 'wind') {
      ctx.fillStyle = 'rgba(30, 46, 42, 0.24)';
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, 560 - VIEWPORT.top);
    } else if (weather === 'heat') {
      const heatGrad = ctx.createLinearGradient(0, 0, 0, 520);
      heatGrad.addColorStop(0, 'rgba(216, 128, 36, 0.30)');
      heatGrad.addColorStop(1, 'rgba(244, 184, 72, 0.10)');
      ctx.fillStyle = heatGrad;
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, 560 - VIEWPORT.top);
    } else {
      const sunGrad = ctx.createLinearGradient(0, 0, THEME.W * 0.65, 380);
      sunGrad.addColorStop(0, 'rgba(255, 232, 160, 0.16)');
      sunGrad.addColorStop(1, 'rgba(255, 232, 160, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, 520 - VIEWPORT.top);
    }

    // 低消耗慢速横移云层（晴天 ~6px/s，大风 ~18px/s，雨天 ~10px/s）
    const cloudSpeed = !isTransferWindow && weather === 'wind' ? 18 : !isTransferWindow && weather === 'rain' ? 10 : weather === 'heat' ? 4 : 6;
    const cloudColor = !isTransferWindow && weather === 'rain'
      ? 'rgba(180, 200, 215, 0.18)'
      : !isTransferWindow && weather === 'heat'
        ? 'rgba(255, 240, 205, 0.14)'
        : 'rgba(255, 252, 244, 0.26)';
    const cloudSpan = VIEWPORT.w + 340;
    const clouds: Array<[number, number, number, number]> = [
      [110, 96, 150, 22],
      [470, 128, 190, 26],
      [860, 88, 165, 22],
      [1190, 140, 140, 20],
    ];
    for (const [bx, by, bw, bh] of clouds) {
      const cx = VIEWPORT.left - 170 + ((bx + this.animTime * cloudSpeed) % cloudSpan);
      drawRoundRect(ctx, cx, by, bw, bh, bh * 0.5, cloudColor);
      drawRoundRect(ctx, cx + bw * 0.22, by - bh * 0.45, bw * 0.52, bh * 0.85, bh * 0.42, cloudColor);
    }
    ctx.restore();

    // ==================== Layer 2 & 3：T7 → T1 球场外立面 / 内场看台（支持基建升降级预览）+ 广场 + LED 巨幕 ====================
    const expStatus = league.getStadiumExpansionStatus();
    const pendingReveal = league.consumePendingStadiumReveal();
    if (pendingReveal) {
      this.stadiumReveal = { fromTier: pendingReveal.fromTier, toTier: pendingReveal.toTier, elapsed: 0, duration: 1.15 };
    }
    const previewTier = this.infraMode && this.infraPreviewTier !== null ? this.infraPreviewTier : null;
    const visualTier = previewTier ?? expStatus.visualTier;
    const isPreviewLocked = previewTier !== null && previewTier < expStatus.visualTier;
    const interiorBranches: MetaBranch[] = ['training_ground', 'medical', 'scout', 'analytics'];
    const isInteriorInfraView =
      this.infraMode && this.selectedInfraBranch !== null && interiorBranches.includes(this.selectedInfraBranch);

    const stadiumAssetId = getPortalStadiumAssetId(visualTier);
    const stadiumImg = AssetLoader.get(stadiumAssetId);
    if (!stadiumImg) {
      AssetLoader.load(stadiumAssetId);
    }
    const siw = stadiumImg?.naturalWidth || stadiumImg?.width || 0;
    const sih = stadiumImg?.naturalHeight || stadiumImg?.height || 0;
    const imgAspect = siw > 0 && sih > 0 ? siw / sih : DEFAULT_STADIUM_ASPECT;
    const imgH = Math.round(stageH * 1.6744);
    const imgW = imgH * imgAspect;
    const imgX = stageCenterX - imgW * 0.5;
    const imgY = stageTop - Math.round(imgH * 0.2333);
    const ledRect = {
      x: imgX + imgW * STADIUM_LED_NORM.rx,
      y: imgY + imgH * STADIUM_LED_NORM.ry,
      w: imgW * STADIUM_LED_NORM.rw,
      h: imgH * STADIUM_LED_NORM.rh,
    };

    if (isInteriorInfraView && !fly) {
      const bowlAssetId = getStadiumBowlAssetId(visualTier);
      const bowlImg = AssetLoader.get(bowlAssetId);
      if (!bowlImg) {
        AssetLoader.load(bowlAssetId);
      }
      const infraDockH = 114;
      const infraDockY = VIEWPORT.bottom - 12 - infraDockH;
      const infraStageH = infraDockY - stageTop;
      const projCx = THEME.W * 0.5;
      const projCy = stageTop + infraStageH * 0.5;
      ctx.save();
      // 完整铺满包含上下/左右出血区的整个视口，杜绝底部或顶部露出天空底色
      ctx.fillStyle = '#0D1A15';
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
      let pitchCenterR = 64;
      if (bowlImg && typeof ctx.drawImage === 'function') {
        const biw = bowlImg.naturalWidth || bowlImg.width || 1440;
        const bih = bowlImg.naturalHeight || bowlImg.height || 583;
        // 裁掉原图左右各 17.5% 的扩图拉伸/镜像边缘，仅取中间 65% 真实球场碗区域
        const cropMargin = 0.175;
        const sx = biw * cropMargin;
        const sw = biw * (1 - cropMargin * 2);
        const sy = 0;
        const sh = bih;
        // 按 T1~T7 实测白线中心比例精确对齐中圈（T1/T2 约 0.5257，T3~T7 约 0.5104）
        const calNyCenter = visualTier <= 2 ? 0.5257 : 0.5104;
        const calNw = visualTier <= 2 ? 0.4203 : 0.4262;
        // 以视口宽度为基准等比缩放（零拉伸变形），保证左右球门与看台完整入画；中圈通过 dy 精确锚定到 projCy
        const minScaleW = VIEWPORT.w / sw;
        const minScaleTop = (projCy - VIEWPORT.top) / (sh * calNyCenter);
        const scale = Math.max(minScaleW, minScaleTop);
        const dw = sw * scale;
        const dh = sh * scale;
        const dx = projCx - dw * 0.5;
        const dy = projCy - dh * calNyCenter;
        pitchCenterR = Math.max(54, Math.min(92, (9.15 / 105) * (dw / (1 - cropMargin * 2)) * calNw));
        if (isPreviewLocked) {
          ctx.globalAlpha = 0.86;
        }
        ctx.drawImage(bowlImg, sx, sy, sw, sh, dx, dy, dw, dh);
        if (isPreviewLocked) {
          ctx.globalAlpha = 1;
          const hasPermit = league.getBestTierReached() <= visualTier;
          ctx.fillStyle = hasPermit ? 'rgba(28, 24, 12, 0.24)' : 'rgba(10, 28, 44, 0.34)';
          ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
          ctx.strokeStyle = hasPermit ? 'rgba(216, 168, 66, 0.10)' : 'rgba(56, 189, 248, 0.11)';
          ctx.lineWidth = 1;
          for (let gx = VIEWPORT.left + 48; gx < VIEWPORT.right; gx += 72) {
            ctx.beginPath();
            ctx.moveTo(gx, VIEWPORT.top);
            ctx.lineTo(gx, VIEWPORT.bottom);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
      this.renderStadiumCenterProjection(ctx, projCx, projCy, pitchCenterR, league);
    } else if (!fly || fly.exteriorAlpha > 0.005) {
      ctx.save();
      if (fly) {
        ctx.globalAlpha = fly.exteriorAlpha;
        const pivotX = stageCenterX;
        const pivotY = ledRect.y + ledRect.h * 0.65;
        ctx.translate(pivotX, pivotY + fly.cameraY);
        ctx.scale(fly.cameraScale, fly.cameraScale);
        ctx.translate(-pivotX, -pivotY);
      }

      // 底部与超宽屏广场底色无缝延展
      const plazaTop = Math.round(DOCK_Y - 48);
      const plazaGrad = ctx.createLinearGradient(0, plazaTop, 0, VIEWPORT.bottom);
      plazaGrad.addColorStop(0, '#273632');
      plazaGrad.addColorStop(0.55, '#192622');
      plazaGrad.addColorStop(1, '#0C1613');
      ctx.fillStyle = plazaGrad;
      ctx.fillRect(VIEWPORT.left, plazaTop, VIEWPORT.w, VIEWPORT.bottom - plazaTop);

      if (this.stadiumReveal && !isPreviewLocked) {
        const rv = this.stadiumReveal;
        const oldImg = AssetLoader.get(getPortalStadiumAssetId(rv.fromTier));
        const fadeT = Math.min(1, rv.elapsed / 0.52);
        if (oldImg && fadeT < 1 && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.globalAlpha *= 1 - fadeT;
          ctx.drawImage(oldImg, imgX, imgY, imgW, imgH);
          ctx.restore();
        }
        if (stadiumImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.globalAlpha *= Math.min(1, fadeT * 1.15);
          ctx.drawImage(stadiumImg, imgX, imgY, imgW, imgH);
          ctx.restore();
        }
      } else if (stadiumImg && typeof ctx.drawImage === 'function') {
        if (isPreviewLocked) {
          const hasPermit = league.getBestTierReached() <= visualTier;
          ctx.save();
          ctx.globalAlpha *= 0.88;
          ctx.drawImage(stadiumImg, imgX, imgY, imgW, imgH);
          ctx.restore();
          ctx.fillStyle = hasPermit ? 'rgba(28, 24, 12, 0.20)' : 'rgba(10, 28, 44, 0.30)';
          ctx.fillRect(VIEWPORT.left, stageTop, VIEWPORT.w, DOCK_Y - stageTop);
          ctx.strokeStyle = hasPermit ? 'rgba(216, 168, 66, 0.10)' : 'rgba(56, 189, 248, 0.11)';
          ctx.lineWidth = 1;
          for (let gx = VIEWPORT.left + 48; gx < VIEWPORT.right; gx += 72) {
            ctx.beginPath();
            ctx.moveTo(gx, stageTop);
            ctx.lineTo(gx, DOCK_Y);
            ctx.stroke();
          }
        } else {
          ctx.drawImage(stadiumImg, imgX, imgY, imgW, imgH);
        }
      }

      // 球场顶棚探照灯偶尔微闪（纯 4 角星芒，零 shadowBlur）
      if (!fly && !isPreviewLocked) {
        const glintCycle = this.animTime % 4.6;
        if (glintCycle < 0.75) {
          const gp = Math.sin((glintCycle / 0.75) * Math.PI);
          const lights: Array<[number, number]> = [
            [imgX + imgW * 0.255, imgY + imgH * 0.27],
            [imgX + imgW * 0.745, imgY + imgH * 0.27],
          ];
          ctx.save();
          ctx.strokeStyle = `rgba(255, 250, 224, ${(0.55 * gp).toFixed(3)})`;
          ctx.lineWidth = 1.6;
          ctx.lineCap = 'round';
          for (const [lx, ly] of lights) {
            const arm = 7 + 9 * gp;
            ctx.beginPath();
            ctx.moveTo(lx - arm, ly); ctx.lineTo(lx + arm, ly);
            ctx.moveTo(lx, ly - arm); ctx.lineTo(lx, ly + arm);
            ctx.stroke();
            ctx.fillStyle = `rgba(255, 253, 240, ${(0.75 * gp).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(lx, ly, 2.6 * gp + 1, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      if (fly && typeof document !== 'undefined') {
        const cs = RENDER_METRICS.cacheScale;
        const lw = Math.max(1, Math.ceil(ledRect.w * cs));
        const lh = Math.max(1, Math.ceil(ledRect.h * cs));
        const ledKey = `${st.seasonNumber}_${st.currentRound}_${visualTier}_${this.infraMode ? 'infra' : 'match'}_${lw}x${lh}_${nextFx?.homeClubId ?? ''}_${nextFx?.awayClubId ?? ''}`;
        if (!this.flyoverLedCanvas || this.flyoverLedKey !== ledKey) {
          const off = document.createElement('canvas');
          off.width = lw;
          off.height = lh;
          const octx = off.getContext('2d');
          if (octx) {
            octx.scale(cs, cs);
            this.renderStadiumLedScreen(octx, { x: 0, y: 0, w: ledRect.w, h: ledRect.h }, league, isSummerWindow, nextFx, standings, tierInfo, totalRounds, userRankIdx, this.infraMode);
            this.flyoverLedCanvas = off;
            this.flyoverLedKey = ledKey;
          }
        }
        if (this.flyoverLedCanvas) {
          ctx.drawImage(this.flyoverLedCanvas, ledRect.x, ledRect.y, ledRect.w, ledRect.h);
        }
      } else {
        this.renderStadiumLedScreen(ctx, ledRect, league, isSummerWindow, nextFx, standings, tierInfo, totalRounds, userRankIdx, this.infraMode);
      }

      // 主场扩建竣工焕新闪光过渡 + 揭幕横幅（1.15s）
      if (this.stadiumReveal && !fly) {
        const rv = this.stadiumReveal;
        const p = Math.min(1, rv.elapsed / rv.duration);
        if (p < 0.72) {
          const sweepP = p / 0.72;
          const sx = imgX - 180 + sweepP * (imgW + 360);
          ctx.save();
          ctx.globalAlpha = Math.sin(sweepP * Math.PI) * 0.55;
          ctx.fillStyle = '#FFF7D6';
          ctx.beginPath();
          ctx.moveTo(sx, stageTop);
          ctx.lineTo(sx + 92, stageTop);
          ctx.lineTo(sx + 20, DOCK_Y);
          ctx.lineTo(sx - 72, DOCK_Y);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        const bannerAlpha = p < 0.15 ? p / 0.15 : p > 0.8 ? (1 - p) / 0.2 : 1;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, bannerAlpha));
        const bw = 460;
        const bx = Math.round(stageCenterX - bw / 2);
        const by = Math.round(ledRect.y - 42);
        drawRoundRect(ctx, bx + 3, by + 3, bw, 36, 18, THEME.HARD_SHADOW);
        drawRoundRect(ctx, bx, by, bw, 36, 18, '#1B2E24', THEME.LIME, 2.2);
        drawText(ctx, t('portal.reveal_banner', { from: rv.fromTier, to: rv.toTier, name: expStatus.tierName }), stageCenterX, by + 18, {
          size: 14,
          bold: true,
          color: THEME.LIME,
          align: 'center',
          rawSize: true,
        });
        ctx.restore();
      }
      ctx.restore();
    }

    // ==================== Layer 4：低消耗合批前景天气叠层（零 ctx.filter / 零 shadowBlur） ====================
    if (!fly || fly.hudExit < 0.95) {
      ctx.save();
      if (fly) ctx.globalAlpha = Math.max(0, 1 - fly.hudExit);
      if (!isSummerWindow && weather === 'rain') {
        // 单路径合批斜雨线（32 条，1 次 stroke）
        ctx.strokeStyle = 'rgba(218, 238, 255, 0.36)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let ri = 0; ri < 32; ri++) {
          const rx = ((ri * 53 + this.animTime * 110) % (THEME.W + 120)) - 60;
          const ry = 68 + ((ri * 79 + this.animTime * 340) % 410);
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 12, ry + 34);
        }
        ctx.stroke();
        // 广场微弱水花涟漪（5 处）
        ctx.strokeStyle = 'rgba(210, 236, 255, 0.28)';
        ctx.lineWidth = 1;
        for (let pi = 0; pi < 5; pi++) {
          const phase = (this.animTime * 1.4 + pi * 0.21) % 1;
          const px = 210 + pi * 215;
          const py = DOCK_Y - 22 + (pi % 2) * 10;
          ctx.save();
          ctx.globalAlpha *= 1 - phase;
          ctx.beginPath();
          ctx.ellipse(px, py, 4 + phase * 14, 1.5 + phase * 4.5, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      } else if (!isSummerWindow && weather === 'wind') {
        // 单路径合批斜风线 + 6 片飘散草叶
        ctx.strokeStyle = 'rgba(244, 239, 228, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let wi = 0; wi < 14; wi++) {
          const wx = ((wi * 113 + this.animTime * 195) % (THEME.W + 160)) - 80;
          const wy = 90 + ((wi * 57) % 340);
          ctx.moveTo(wx, wy);
          ctx.lineTo(wx + 56, wy - 7);
        }
        ctx.stroke();
        ctx.fillStyle = 'rgba(182, 224, 96, 0.58)';
        for (let li = 0; li < 6; li++) {
          const lx = ((li * 227 + this.animTime * 145) % (THEME.W + 80)) - 40;
          const ly = 160 + ((li * 67) % 280) + Math.sin(this.animTime * 3.2 + li) * 10;
          ctx.save();
          ctx.translate(lx, ly);
          ctx.rotate(this.animTime * 2.2 + li);
          ctx.fillRect(-3.5, -1.5, 7, 3);
          ctx.restore();
        }
      } else if (!isSummerWindow && weather === 'heat') {
        // 酷暑暖光束 + 4 条极克制上升热浪微弧
        const beam = ctx.createLinearGradient(80, 68, 560, 440);
        beam.addColorStop(0, 'rgba(255, 208, 120, 0.16)');
        beam.addColorStop(1, 'rgba(255, 208, 120, 0)');
        ctx.fillStyle = beam;
        ctx.fillRect(80, 68, 600, 390);
        ctx.strokeStyle = 'rgba(255, 236, 178, 0.18)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (let hi = 0; hi < 4; hi++) {
          const hx = 240 + hi * 255;
          const hy = DOCK_Y - 18 - ((this.animTime * 22 + hi * 28) % 64);
          ctx.moveTo(hx - 24, hy);
          ctx.quadraticCurveTo(hx, hy - 5 * Math.sin(this.animTime * 2.4 + hi), hx + 24, hy);
        }
        ctx.stroke();
      } else {
        const beam = ctx.createLinearGradient(80, 68, 520, 440);
        beam.addColorStop(0, 'rgba(255, 240, 190, 0.11)');
        beam.addColorStop(1, 'rgba(255, 240, 190, 0)');
        ctx.fillStyle = beam;
        ctx.fillRect(80, 68, 560, 390);
      }
      ctx.restore();
    }

    // 飞越转场期：UI 在前 0.44s 四向滑出后立即跳过所有 HUD 绘制，确保满帧过顶
    if (fly && fly.hudExit >= 0.98) {
      return;
    }
    const hudAlpha = fly ? Math.max(0, 1 - fly.hudExit * 1.12) : 1;

    // 同步数值滚动反馈（资金、天赋点数、联赛积分）
    this.rollFunds = this.syncRoller(this.rollFunds, league.getClubFunds());
    this.rollMeta = this.syncRoller(this.rollMeta, st.metaPointsTotal);
    this.rollPoints = this.syncRoller(this.rollPoints, userRow?.points ?? 0);

    // ==================== 顶部半透明广播栏（内嵌联赛排名与战绩） ====================
    ctx.save();
    if (fly) {
      ctx.globalAlpha = hudAlpha;
      ctx.translate(0, -86 * fly.hudExit);
    }
    const tierName = tTierName(tierInfo.tier);
    const stageLabel = isSummerWindow
      ? t('portal.stage.summer')
      : isWinterWindow
        ? t('portal.stage.winter')
        : t('portal.stage.round', { tier: tierName, cur: st.currentRound, tot: totalRounds });
    drawBroadcastHeader(ctx, hits, {
      kicker: `SEASON ${st.seasonNumber} · ${tierName} (${diffStars})`,
      title: getClubDisplayName(club),
      club,
      badge: stageLabel,
      clubFunds: Math.round(this.rollFunds.display),
      metaPoints: Math.round(this.rollMeta.display),
      showSoundToggle: true,
      transparentBg: true,
      rightAction: actions.onOpenSettings
        ? { label: t('portal.btn_settings'), icon: 'gear', variant: 'ghost', onClick: actions.onOpenSettings }
        : undefined,
    });
    // 资金 / 天赋点数变化时的轻微荧光绿闪光脉冲提示
    if (this.rollFunds.flash > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.rollFunds.flash * 0.42;
      drawRoundRect(ctx, 882, 16, 108, 36, 6, THEME.LIME);
      ctx.restore();
    }
    if (this.rollMeta.flash > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.rollMeta.flash * 0.42;
      drawRoundRect(ctx, 996, 16, 86, 36, 6, THEME.LIME);
      ctx.restore();
    }

    // 天空左上空位：排名与积分榜快捷胶囊
    if (!this.infraMode) {
      const topRankX = 96;
      const topRankY = 78;
      const topRankW = 236;
      const topRankH = 44;
      const topRankHov = hits.isHovered(topRankX, topRankY, topRankW, topRankH);
      drawHudCard(ctx, topRankX, topRankY, topRankW, topRankH, this.rollPoints.flash > 0.02 || topRankHov ? THEME.LIME : THEME.BRASS);
      drawRoundRect(ctx, topRankX + 10, topRankY + 8, 42, 28, 4, THEME.PAPER_CREAM, THEME.INK_LINE, 1.4);
      ctx.save();
      ctx.font = `italic 900 18px ${THEME.NUM_FONT_FAMILY}`;
      ctx.fillStyle = userRankIdx < 2 ? THEME.VERMILION : THEME.PAPER_INK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`#${userRankIdx + 1}`, topRankX + 31, topRankY + 23);
      ctx.restore();
      ctx.save();
      if (this.rollPoints.flash > 0.02) {
        const ps = 1 + this.rollPoints.flash * 0.12;
        ctx.translate(topRankX + 62, topRankY + 22);
        ctx.scale(ps, ps);
        ctx.translate(-(topRankX + 62), -(topRankY + 22));
      }
      drawText(
        ctx,
        isSummerWindow
          ? t('portal.rank.preseason', { n: club.squad.length })
          : t('portal.rank.pts_wdl', { pts: Math.round(this.rollPoints.display), w: userRow?.won ?? 0, d: userRow?.drawn ?? 0, l: userRow?.lost ?? 0 }),
        topRankX + 62,
        topRankY + 22,
        { size: 13.5, bold: true, color: this.rollPoints.flash > 0.02 ? THEME.LIME : THEME.TX1, rawSize: true }
      );
      ctx.restore();
      hits.addTouchTarget(topRankX, topRankY, topRankW, topRankH, () => {
        SoundEngine.playClick();
        actions.onNavigate('league');
      });
      if (!isSummerWindow && !fly) {
        this.renderActiveRogueBadges(ctx, league, 344, 86, 564);
      }
    }
    ctx.restore();

    // ==================== 左侧导航栏（飞越时向左滑出） ====================
    ctx.save();
    if (fly) {
      ctx.globalAlpha = hudAlpha;
      ctx.translate(-104 * fly.hudExit, 0);
    }
    drawNavRail(ctx, hits, this.infraMode ? 'infra' : 'portal', actions.onNavigate);
    ctx.restore();

    const metaLevels = league.getMetaLevels();
    const clubFundsNow = league.getClubFunds();
    const bestTierNow = league.getBestTierReached();
    const canAffordBranch = (b: MetaBranch) => {
      const req = getMetaUpgradeRequirement(b, metaLevels[b] ?? 0);
      return !!req && bestTierNow <= req.minTier && clubFundsNow >= req.cost;
    };

    // ==================== 右上天空加宽版「主教练战术夹板拉手 ▼」（飞越时向右滑出，基建模式隐藏） ====================
    const eqSkills = league.getEquippedActiveSkills();
    const presets = league.getTacticalPresets();
    const curPresetIdx = league.getActiveTacticalPresetIdx();
    const rogue = league.getV6SeasonRogue();
    const ast = league.getV6Astrolabe();
    const segCards: Record<V6CheckpointKey, ReturnType<LeagueManager['getV6CheckpointDirectives']>> = {
      s1: league.getV6CheckpointDirectives('s1'),
      s2: league.getV6CheckpointDirectives('s2'),
      s3: league.getV6CheckpointDirectives('s3'),
      s4: league.getV6CheckpointDirectives('s4'),
    };

    ctx.save();
    if (fly) {
      ctx.globalAlpha = hudAlpha;
      ctx.translate(370 * fly.hudExit, 0);
    }
    if (!this.infraMode) {
      // 加宽版现代半透明 HUD 战术夹板拉手 (x: 920, y: 78, w: 342, h: 48)
      const clipBtnX = 920;
      const clipBtnY = 78;
      const clipBtnW = 342;
      const clipBtnH = 48;
      const clipHov = hits.isHovered(clipBtnX, clipBtnY, clipBtnW, clipBtnH);
      drawHudCard(ctx, clipBtnX, clipBtnY, clipBtnW, clipBtnH, clipHov ? THEME.LIME : THEME.BRASS);
      drawRoundRect(ctx, clipBtnX + clipBtnW / 2 - 34, clipBtnY - 4, 68, 7, 2, THEME.BRASS, THEME.INK_LINE, 1.4);
      const styleArt = AssetLoader.get(STYLE_ICON_ART[club.style]);
      if (styleArt && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(clipBtnX + 10, clipBtnY + 9, 30, 30, 5);
        ctx.clip();
        ctx.drawImage(styleArt, clipBtnX + 10, clipBtnY + 9, 30, 30);
        ctx.restore();
      }
      const presetTag = curPresetIdx >= 0 ? t('portal.preset_tag', { n: curPresetIdx + 1 }) : t('portal.preset_custom');
      drawText(ctx, `${club.formation} ${tStyleName(club.style)} · ${presetTag}`, clipBtnX + 48, clipBtnY + 17, {
        size: 13,
        bold: true,
        color: THEME.TX1,
        rawSize: true,
      });
      drawText(
        ctx,
        fitText(ctx, t('portal.clip_sub', { sk: eqSkills.length, re: rogue.seasonRelics.length }), clipBtnW - 148, 11.5),
        clipBtnX + 48,
        clipBtnY + 35,
        {
          size: 11.5,
          color: THEME.TX2,
          rawSize: true,
        }
      );
      drawBadge(ctx, clipBtnX + clipBtnW - 92, clipBtnY + 12, 82, 24, t('portal.clip_badge'), clipHov ? THEME.LIME : THEME.BRASS, THEME.PAPER_INK);
      hits.addTouchTarget(clipBtnX, clipBtnY, clipBtnW, clipBtnH, () => {
        this.infraMode = false;
        this.clipboardOpen = !this.clipboardOpen;
        SoundEngine.playClick();
      });
    }
    ctx.restore();

    // ==================== 场景化「主场建设」视角（左右箭头预览 + 视角拨片 + 左图标铭牌右暖纸施工单） ====================
    if (this.infraMode && !fly) {
      // 1. 舞台左右两侧：极简升降级预览箭头
      const arrowW = 46;
      const arrowH = 68;
      const arrowY = Math.round(stageTop + stageH * 0.44 - arrowH * 0.5);
      const leftArrowX = leftX;
      const rightArrowX = THEME.W - 18 - arrowW;

      drawButton(ctx, hits, leftArrowX, arrowY, arrowW, arrowH, '◀', () => {
        if (visualTier < 7) {
          const nextT = visualTier + 1;
          this.infraPreviewTier = nextT === expStatus.visualTier ? null : nextT;
          SoundEngine.playClick();
        }
      }, { variant: 'ghost', disabled: visualTier >= 7, fontSize: 18 });

      drawButton(ctx, hits, rightArrowX, arrowY, arrowW, arrowH, '▶', () => {
        if (visualTier > 1) {
          const nextT = visualTier - 1;
          this.infraPreviewTier = nextT === expStatus.visualTier ? null : nextT;
          SoundEngine.playClick();
        }
      }, { variant: 'gold', disabled: visualTier <= 1, fontSize: 18 });

      if (this.infraPreviewTier !== null && this.infraPreviewTier !== expStatus.visualTier) {
        drawButton(
          ctx,
          hits,
          Math.round(THEME.W * 0.5 - 78),
          stageTop + 10,
          156,
          44,
          t('portal.infra.back_home', { tier: expStatus.visualTier }),
          () => {
            this.infraPreviewTier = null;
            SoundEngine.playClick();
          },
          { variant: 'gold', fontSize: 12 }
        );
      }

      // 2. 新版单行 8 卡基建底栏（默认收起沉底；选中设施后 8 卡平滑上移，建造抽屉从底部向上拉出位于其下方）
      const infraDockH = 114;
      const drawerH = 204;
      const drawerGap = 10;
      const drawerLiftP = easeOutCubic(this.infraDrawerAnim);
      const baseDockY = VIEWPORT.bottom - 12 - infraDockH;
      const infraDockY = Math.round(baseDockY - (drawerH + drawerGap) * drawerLiftP);
      const panelW = THEME.W - leftX - 18;
      const orderedBranches: Array<{ id: MetaBranch; zone: 'exterior' | 'interior'; accent: string }> = [
        { id: 'stadium', zone: 'exterior', accent: THEME.BRASS },
        { id: 'finance', zone: 'exterior', accent: THEME.BRASS },
        { id: 'academy', zone: 'exterior', accent: THEME.BRASS },
        { id: 'transfer', zone: 'exterior', accent: THEME.BRASS },
        { id: 'training_ground', zone: 'interior', accent: THEME.LIME },
        { id: 'medical', zone: 'interior', accent: THEME.LIME },
        { id: 'scout', zone: 'interior', accent: THEME.LIME },
        { id: 'analytics', zone: 'interior', accent: THEME.LIME },
      ];

      // 绘制单个基建贴纸（优先取 8×8 模切贴纸；未生成时使用 PITCH PRINT 矢量模切建筑贴纸或工程蓝图线稿）
      const drawInfraStickerVisual = (
        brId: MetaBranch,
        lv: number,
        sx: number,
        sy: number,
        sz: number,
        mode: 'color' | 'blueprint',
        accent: string
      ) => {
        const cx = sx + sz / 2;
        const cy = sy + sz / 2;
        ctx.save();
        if (mode === 'blueprint') {
          drawRoundRect(ctx, sx, sy, sz, sz, 8, '#EFF6FF', '#2563EB', 1.6);
          ctx.strokeStyle = 'rgba(37, 99, 235, 0.14)';
          ctx.lineWidth = 1;
          const step = Math.max(10, Math.round(sz / 6));
          for (let gx = sx + step; gx < sx + sz; gx += step) {
            ctx.beginPath();
            ctx.moveTo(gx, sy + 2);
            ctx.lineTo(gx, sy + sz - 2);
            ctx.stroke();
          }
          for (let gy = sy + step; gy < sy + sz; gy += step) {
            ctx.beginPath();
            ctx.moveTo(sx + 2, gy);
            ctx.lineTo(sx + sz - 2, gy);
            ctx.stroke();
          }
          const bpCanvas = AssetLoader.getInfraBlueprintCanvas(brId, lv);
          if (bpCanvas && typeof ctx.drawImage === 'function') {
            ctx.drawImage(bpCanvas, sx + 4, sy + 4, sz - 8, sz - 8);
          } else {
            ctx.setLineDash([4, 3]);
            drawRoundRect(ctx, sx + 10, sy + 10, sz - 20, sz - 20, 6, undefined, '#1D4ED8', 1.5);
            ctx.setLineDash([]);
            drawIcon(ctx, INFRA_BRANCH_ICON[brId], cx, cy - 4, Math.round(sz * 0.38), '#1D4ED8');
            drawText(ctx, `Lv.${lv}`, cx, sy + sz - 14, {
              size: 11,
              bold: true,
              color: '#1E40AF',
              align: 'center',
              mono: true,
              rawSize: true,
            });
          }
          ctx.restore();
          return;
        }

        if (lv <= 0) {
          drawRoundRect(ctx, sx, sy, sz, sz, 8, 'rgba(15, 28, 22, 0.72)', 'rgba(244, 239, 228, 0.22)', 1.4);
          ctx.setLineDash([4, 3]);
          drawRoundRect(ctx, sx + 6, sy + 6, sz - 12, sz - 12, 5, undefined, 'rgba(244, 239, 228, 0.24)', 1);
          ctx.setLineDash([]);
          drawIcon(ctx, INFRA_BRANCH_ICON[brId], cx, cy, Math.round(sz * 0.40), 'rgba(244, 239, 228, 0.38)');
          ctx.restore();
          return;
        }

        const stickerImg = AssetLoader.getInfraStickerImage(brId, lv);
        if (stickerImg && typeof ctx.drawImage === 'function') {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
          ctx.shadowBlur = 6;
          ctx.shadowOffsetY = 2;
          ctx.drawImage(stickerImg, sx, sy, sz, sz);
          ctx.restore();
          return;
        }

        const tierBg = lv >= 6 ? '#FEF3C7' : lv >= 3 ? '#E0F2FE' : THEME.PAPER_CREAM;
        const tierBorder = lv >= 6 ? '#D97706' : lv >= 3 ? '#0284C7' : THEME.INK_LINE;
        drawRoundRect(ctx, sx + 2, sy + 2, sz, sz, 9, 'rgba(0, 0, 0, 0.34)');
        drawRoundRect(ctx, sx, sy, sz, sz, 9, '#FFFFFF', THEME.INK_LINE, 2);
        drawRoundRect(ctx, sx + 4, sy + 4, sz - 8, sz - 8, 6, tierBg, tierBorder, 1.5);
        drawIcon(ctx, INFRA_BRANCH_ICON[brId], cx, cy, Math.round(sz * 0.44), lv >= 6 ? '#B45309' : accent === THEME.LIME ? '#15803D' : '#1E293B');
        ctx.restore();
      };

      const activeDrawerBranch = this.selectedInfraBranch ?? this.infraDrawerBranch;
      const selectedMeta = orderedBranches.find(b => b.id === activeDrawerBranch) ?? null;
      const dockAccent = selectedMeta?.accent ?? THEME.BRASS;
      if (drawerLiftP > 0.02) {
        ctx.save();
        ctx.fillStyle = `rgba(4, 10, 7, ${(0.28 * drawerLiftP).toFixed(3)})`;
        ctx.fillRect(leftX + 6, infraDockY + infraDockH - 2, panelW - 12, 12);
        ctx.restore();
      }
      drawHudCard(ctx, leftX, infraDockY, panelW, infraDockH, dockAccent);

      const padX = 14;
      const cardGap = 8;
      const dividerGap = 14;
      const cardW = Math.floor((panelW - padX * 2 - cardGap * 6 - dividerGap) / 8);
      const cardH = infraDockH - 18;
      const cardY = infraDockY + 9;
      let selectedCardCenterX: number | null = null;

      orderedBranches.forEach((entry, idx) => {
        const def = META_BRANCHES.find(d => d.id === entry.id);
        if (!def) return;
        const extraDiv = idx >= 4 ? dividerGap - cardGap : 0;
        const cxCard = leftX + padX + idx * (cardW + cardGap) + extraDiv;
        const curLv = metaLevels[entry.id] ?? 0;
        const isSel = this.selectedInfraBranch === entry.id;
        const canUp = canAffordBranch(entry.id);
        const hov = hits.isHovered(cxCard, cardY, cardW, cardH);

        if (idx === 4) {
          const divX = cxCard - dividerGap / 2;
          ctx.save();
          ctx.strokeStyle = 'rgba(244, 239, 228, 0.22)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(divX, cardY + 12);
          ctx.lineTo(divX, cardY + cardH - 12);
          ctx.stroke();
          ctx.restore();
        }

        if (activeDrawerBranch === entry.id) {
          selectedCardCenterX = cxCard + cardW / 2;
        }

        let flipScaleX = 1;
        let flipLiftY = 0;
        if (this.infraFlipAnim && this.infraFlipAnim.branch === entry.id) {
          const p = Math.min(1, this.infraFlipAnim.elapsed / this.infraFlipAnim.duration);
          flipScaleX = Math.max(0.08, Math.abs(Math.cos((1 - easeOutCubic(p)) * Math.PI * 0.5)));
          flipLiftY = -6 * Math.sin(p * Math.PI);
        }

        ctx.save();
        ctx.translate(cxCard + cardW / 2, cardY + cardH / 2 + flipLiftY);
        ctx.scale(flipScaleX, 1);
        ctx.translate(-(cxCard + cardW / 2), -(cardY + cardH / 2));

        if (isSel) {
          // 反面：大号等级卡片（与下方抽屉内贴纸大图形成视觉呼应，一眼锁定当前基建）
          drawRoundRect(ctx, cxCard, cardY, cardW, cardH, 8, THEME.PAPER_CREAM, entry.accent, 2.5);
          ctx.fillStyle = entry.accent;
          ctx.fillRect(cxCard + 3, cardY + 2, cardW - 6, 4);

          const upAnimActive = this.infraUpgradeAnim && this.infraUpgradeAnim.branch === entry.id;
          const lvPop = upAnimActive && this.infraUpgradeAnim!.elapsed >= 0.36 && this.infraUpgradeAnim!.elapsed <= 0.86
            ? 1 + 0.24 * Math.sin(((this.infraUpgradeAnim!.elapsed - 0.36) / 0.50) * Math.PI)
            : 1;
          ctx.save();
          ctx.translate(cxCard + cardW / 2, cardY + 38);
          ctx.scale(lvPop, lvPop);
          drawText(ctx, `Lv.${curLv}`, 0, 0, {
            size: 26,
            bold: true,
            italic: true,
            color: THEME.PAPER_INK,
            align: 'center',
            mono: true,
            rawSize: true,
          });
          ctx.restore();
          drawText(ctx, `/ ${def.maxLevel}`, cxCard + cardW / 2, cardY + 59, {
            size: 11,
            bold: true,
            color: THEME.PAPER_MUTED,
            align: 'center',
            mono: true,
            rawSize: true,
          });
          drawText(ctx, fitText(ctx, def.name, cardW - 12, 12, true), cxCard + cardW / 2, cardY + cardH - 15, {
            size: 12,
            bold: true,
            color: THEME.PAPER_INK,
            align: 'center',
            rawSize: true,
          });
        } else {
          // 正面：贴纸图 + 设施名 + 8 格分段进度条（无冗余角标）
          drawRoundRect(
            ctx,
            cxCard,
            cardY,
            cardW,
            cardH,
            8,
            hov ? 'rgba(26, 54, 42, 0.92)' : 'rgba(12, 26, 20, 0.80)',
            hov ? entry.accent : canUp ? 'rgba(200, 242, 48, 0.55)' : 'rgba(244, 239, 228, 0.16)',
            hov ? 1.8 : 1.2
          );
          const stSz = 44;
          drawInfraStickerVisual(entry.id, curLv, cxCard + Math.round((cardW - stSz) / 2), cardY + 8, stSz, 'color', entry.accent);

          drawText(ctx, fitText(ctx, def.name, cardW - 10, 12, true), cxCard + cardW / 2, cardY + 64, {
            size: 12,
            bold: true,
            color: THEME.TX1,
            align: 'center',
            rawSize: true,
          });

          const pipGap = 2;
          const pipTotalW = cardW - 16;
          const pipW = Math.floor((pipTotalW - pipGap * 7) / 8);
          const pipStartX = cxCard + Math.round((cardW - (pipW * 8 + pipGap * 7)) / 2);
          const pipY = cardY + cardH - 16;
          for (let pi = 0; pi < 8; pi++) {
            const px = pipStartX + pi * (pipW + pipGap);
            const filled = pi < curLv;
            const isNextReady = !filled && pi === curLv && canUp;
            const pulseAlpha = isNextReady ? 0.55 + 0.45 * Math.sin(this.animTime * 5) : 1;
            ctx.save();
            if (isNextReady) ctx.globalAlpha = pulseAlpha;
            drawRoundRect(
              ctx,
              px,
              pipY,
              pipW,
              6,
              1.5,
              filled ? entry.accent : isNextReady ? THEME.LIME : 'rgba(244, 239, 228, 0.14)'
            );
            ctx.restore();
          }
        }
        ctx.restore();

        hits.addTouchTarget(cxCard, cardY, cardW, cardH, () => {
          SoundEngine.playClick();
          this.infraToast = '';
          if (this.selectedInfraBranch === entry.id) {
            this.selectedInfraBranch = null;
          } else {
            this.selectedInfraBranch = entry.id;
            this.infraDrawerBranch = entry.id;
            this.infraDrawerShimmer = 0.001;
            this.infraFlipAnim = { branch: entry.id, elapsed: 0, duration: 0.36 };
          }
        });
      });

      // 3. 从底部向上拉出的「施工蓝图抽屉」（位于上移后的 8 卡基建栏下方；含 460ms 弹性上拉、错峰卡片显影、黄铜扫光与 1180ms 升级动效）
      if (activeDrawerBranch && selectedMeta && this.infraDrawerAnim > 0.01) {
        const detBrId = activeDrawerBranch;
        const detDef = META_BRANCHES.find(d => d.id === detBrId);
        if (detDef) {
          const curLv = metaLevels[detBrId] ?? 0;
          const req = getMetaUpgradeRequirement(detBrId, curLv);
          const weight = getBranchExpansionWeight(detBrId);
          const tierLocked = !!(req && bestTierNow > req.minTier);
          const canAfford = !!(req && !tierLocked && clubFundsNow >= req.cost);

          const finalDrawerY = VIEWPORT.bottom - 12 - drawerH;
          const drawerSlideP = this.selectedInfraBranch
            ? Math.min(1.015, easeOutBack(this.infraDrawerAnim))
            : easeOutCubic(this.infraDrawerAnim);
          const drawerY = Math.round(finalDrawerY + (drawerH + 24) * (1 - drawerSlideP));
          const drawerX = leftX;
          const drawerW = panelW;
          const drawerInteractive = this.selectedInfraBranch !== null && this.infraDrawerAnim > 0.72;

          ctx.save();
          ctx.beginPath();
          ctx.rect(drawerX - 12, infraDockY + infraDockH - 4, drawerW + 24, VIEWPORT.bottom - (infraDockY + infraDockH) + 8);
          ctx.clip();
          ctx.globalAlpha = Math.min(1, this.infraDrawerAnim * 1.45);

          // 向上指回上方选中设施卡的连接三角
          if (selectedCardCenterX !== null && drawerLiftP > 0.15) {
            ctx.save();
            ctx.fillStyle = selectedMeta.accent;
            ctx.strokeStyle = THEME.INK_LINE;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(selectedCardCenterX - 11, drawerY + 2);
            ctx.lineTo(selectedCardCenterX + 11, drawerY + 2);
            ctx.lineTo(selectedCardCenterX, drawerY - 9);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }

          drawPrintCard(ctx, drawerX, drawerY, drawerW, drawerH, {
            paper: true,
            topBandColor: selectedMeta.accent,
            topBandHeight: 28,
            radius: 8,
            shadowOffset: 5,
          });
          if (grain) {
            ctx.save();
            ctx.globalAlpha = 0.36;
            ctx.fillStyle = grain;
            ctx.fillRect(drawerX + 3, drawerY + 29, drawerW - 6, drawerH - 32);
            ctx.restore();
          }

          drawText(ctx, t('portal.infra.blueprint_hdr', { name: detDef.name }), drawerX + 16, drawerY + 14, {
            size: 13.5,
            bold: true,
            color: THEME.PAPER_INK,
            rawSize: true,
          });
          drawText(ctx, t('portal.infra.lv_exp', { cur: curLv, max: detDef.maxLevel, w: weight }), drawerX + drawerW - 56, drawerY + 14, {
            size: 12,
            bold: true,
            color: THEME.PAPER_INK,
            align: 'right',
            mono: true,
            rawSize: true,
          });
          if (this.infraToast) {
            drawText(ctx, fitText(ctx, this.infraToast, 460, 12, true), drawerX + drawerW / 2, drawerY + 14, {
              size: 12,
              bold: true,
              color: '#14532D',
              align: 'center',
              rawSize: true,
            });
          }
          drawButton(ctx, hits, drawerX + drawerW - 36, drawerY + 4, 24, 20, '×', () => {
            if (!drawerInteractive) return;
            SoundEngine.playClick();
            this.selectedInfraBranch = null;
          }, { variant: 'ghost', fontSize: 12 });

          const bodyY = drawerY + 38;
          const bodyH = drawerH - 48;
          const bigSz = 110;
          const actionW = 204;
          const arrowW = 44;
          const sideW = Math.floor((drawerW - 36 - actionW - arrowW) / 2);

          const stagger = (start: number, span: number) => easeOutCubic(Math.max(0, Math.min(1, (this.infraDrawerAnim - start) / span)));
          const leftReveal = stagger(0.10, 0.45);
          const arrowReveal = stagger(0.24, 0.40);
          const rightReveal = stagger(0.22, 0.48);
          const actReveal = stagger(0.34, 0.48);

          const uAnim = this.infraUpgradeAnim && this.infraUpgradeAnim.branch === detBrId ? this.infraUpgradeAnim : null;
          const leftPopScale = uAnim && uAnim.elapsed >= 0.36 && uAnim.elapsed <= 0.84
            ? 1 + 0.16 * Math.sin(((uAnim.elapsed - 0.36) / 0.48) * Math.PI)
            : 1;

          // 左侧块：当前等级彩色贴纸大图 + 等级 + 当前数值（带错峰上浮显影）
          const leftBoxX = drawerX + 16;
          ctx.save();
          ctx.globalAlpha = leftReveal;
          ctx.translate(0, Math.round(14 * (1 - leftReveal)));
          drawRoundRect(ctx, leftBoxX, bodyY, sideW, bodyH, 7, 'rgba(20, 25, 22, 0.05)', uAnim ? THEME.BRASS : 'rgba(20, 25, 22, 0.16)', uAnim ? 2 : 1.2);
          ctx.save();
          ctx.translate(leftBoxX + 14 + bigSz / 2, bodyY + 22 + bigSz / 2);
          ctx.scale(leftPopScale, leftPopScale);
          ctx.translate(-(leftBoxX + 14 + bigSz / 2), -(bodyY + 22 + bigSz / 2));
          drawInfraStickerVisual(detBrId, curLv, leftBoxX + 14, bodyY + 22, bigSz, 'color', selectedMeta.accent);
          ctx.restore();
          if (uAnim && uAnim.elapsed >= 0.34 && uAnim.elapsed <= 0.92) {
            const ringP = (uAnim.elapsed - 0.34) / 0.58;
            ctx.save();
            ctx.globalAlpha = (1 - ringP) * 0.78;
            ctx.strokeStyle = THEME.BRASS;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(leftBoxX + 14 + bigSz / 2, bodyY + 22 + bigSz / 2, bigSz * 0.46 + ringP * 24, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          const lTextX = leftBoxX + 14 + bigSz + 14;
          const lTextW = sideW - (14 + bigSz + 26);
          drawBadge(ctx, lTextX, bodyY + 18, 68, 20, t('portal.infra.cur_tag'), THEME.BG_DEEP, THEME.GOLD_LIGHT);
          drawBadge(ctx, lTextX + 74, bodyY + 18, 52, 20, `Lv.${curLv}`, THEME.PAPER_INK, THEME.PAPER_CREAM);
          const curDesc = curLv > 0 ? detDef.levelDescriptions[curLv - 1] : t('portal.infra.site_empty');
          drawWrappedText(ctx, curDesc, lTextX, bodyY + 50, lTextW, 20, {
            size: 13.5,
            bold: curLv > 0,
            color: curLv > 0 ? THEME.PAPER_INK : THEME.PAPER_MUTED,
            maxLines: 4,
          });
          ctx.restore();

          // 中间过渡箭头
          const arrowCx = leftBoxX + sideW + arrowW / 2;
          const arrowCy = bodyY + bodyH / 2;
          ctx.save();
          ctx.globalAlpha = arrowReveal;
          drawText(ctx, '→', arrowCx + Math.round(-6 * (1 - arrowReveal)), arrowCy, {
            size: 26,
            bold: true,
            color: req ? THEME.VERMILION : THEME.GREEN,
            align: 'center',
            rawSize: true,
          });
          ctx.restore();

          // 中右块：下一级蓝图线稿贴纸 + 等级 + 提升数值（含 1180ms 工程蓝图激光显影扫线）
          const rightBoxX = leftBoxX + sideW + arrowW;
          ctx.save();
          ctx.globalAlpha = rightReveal;
          ctx.translate(0, Math.round(14 * (1 - rightReveal)));
          drawRoundRect(
            ctx,
            rightBoxX,
            bodyY,
            sideW,
            bodyH,
            7,
            req ? 'rgba(37, 99, 235, 0.06)' : 'rgba(21, 128, 61, 0.08)',
            req ? 'rgba(37, 99, 235, 0.28)' : 'rgba(21, 128, 61, 0.35)',
            1.4
          );
          if (req) {
            const nextLv = curLv + 1;
            const nextAlpha = uAnim && uAnim.elapsed > 0.62 ? Math.min(1, (uAnim.elapsed - 0.62) / 0.38) : 1;
            ctx.save();
            ctx.globalAlpha = rightReveal * nextAlpha;
            drawInfraStickerVisual(detBrId, nextLv, rightBoxX + 14, bodyY + 22, bigSz, 'blueprint', selectedMeta.accent);
            if (uAnim && uAnim.elapsed < 0.56) {
              const sw = easeOutCubic(uAnim.elapsed / 0.56);
              ctx.save();
              ctx.beginPath();
              ctx.roundRect(rightBoxX + 14, bodyY + 22, bigSz * sw, bigSz, 8);
              ctx.clip();
              drawInfraStickerVisual(detBrId, curLv, rightBoxX + 14, bodyY + 22, bigSz, 'color', selectedMeta.accent);
              ctx.restore();
              const barX = rightBoxX + 14 + bigSz * sw;
              ctx.fillStyle = 'rgba(216, 168, 66, 0.30)';
              ctx.fillRect(Math.max(rightBoxX + 14, barX - 14), bodyY + 20, 14, bigSz + 4);
              ctx.fillStyle = THEME.GOLD_HOT;
              ctx.fillRect(barX - 2, bodyY + 19, 4, bigSz + 6);
            }
            const rTextX = rightBoxX + 14 + bigSz + 14;
            const rTextW = sideW - (14 + bigSz + 26);
            drawBadge(ctx, rTextX, bodyY + 18, 116, 20, t('portal.infra.next_tag'), THEME.BG_DEEP, THEME.GOLD_LIGHT);
            drawBadge(ctx, rTextX + 122, bodyY + 18, 52, 20, `Lv.${nextLv}`, THEME.BLUE, THEME.PAPER_CREAM);
            const nextDesc = detDef.levelDescriptions[curLv] ?? t('portal.infra.all_built');
            drawWrappedText(ctx, nextDesc, rTextX, bodyY + 50, rTextW, 20, {
              size: 13.5,
              bold: true,
              color: THEME.PAPER_INK,
              maxLines: 4,
            });
            ctx.restore();
          } else {
            drawStamp(ctx, t('portal.infra.stamp_done'), rightBoxX + sideW / 2, bodyY + bodyH / 2 - 10, THEME.GREEN, -8, 1.05);
            drawText(ctx, t('portal.infra.max_legend'), rightBoxX + sideW / 2, bodyY + bodyH - 28, {
              size: 13,
              bold: true,
              color: THEME.GREEN,
              align: 'center',
              rawSize: true,
            });
          }
          ctx.restore();

          // 最右侧操作区：印章 + 扩建点数 + 动工修建按钮
          const actX = rightBoxX + sideW + 12;
          const actW = drawerX + drawerW - 16 - actX;
          ctx.save();
          ctx.globalAlpha = actReveal;
          ctx.translate(0, Math.round(14 * (1 - actReveal)));
          const stampTxt = !req ? t('portal.infra.stamp_done') : tierLocked ? t('portal.infra.stamp_pending') : canAfford ? t('portal.infra.stamp_ready') : t('portal.infra.stamp_permit');
          const stampCol = !req ? THEME.GREEN : tierLocked ? THEME.BLUE : canAfford ? THEME.GREEN : THEME.BRASS;
          const stampSlam = uAnim && uAnim.elapsed >= 0.42 && uAnim.elapsed <= 0.88
            ? 0.72 * (1.65 - 0.65 * easeOutBack(Math.min(1, (uAnim.elapsed - 0.42) / 0.34)))
            : 0.74;
          drawStamp(ctx, uAnim ? t('portal.infra.stamp_done') : stampTxt, actX + actW / 2, bodyY + 38, uAnim ? THEME.GREEN : stampCol, -8, stampSlam);

          drawBadge(ctx, actX + Math.round((actW - 96) / 2), bodyY + 72, 96, 22, t('portal.infra.exp_plus', { w: weight }), 'rgba(20, 83, 45, 0.14)', THEME.GREEN);

          const btnLabel = !req
            ? t('portal.infra.btn_max')
            : tierLocked
              ? t('portal.infra.btn_tier_lock', { tier: req.minTier })
              : curLv === 0
                ? t('portal.infra.btn_build', { cost: formatAmount(req.cost) })
                : t('portal.infra.btn_upgrade', { lv: curLv + 1, cost: formatAmount(req.cost) });
          drawButton(ctx, hits, actX, bodyY + bodyH - 44, actW, 42, btnLabel, () => {
            if (!drawerInteractive) return;
            const res = league.upgradeMetaBranch(detBrId);
            if (res.ok) {
              actions.onSave?.();
              this.infraDrawerShimmer = 0.001;
              this.infraUpgradeAnim = {
                branch: detBrId,
                fromLv: curLv,
                toLv: curLv + 1,
                elapsed: 0,
                duration: 1.18,
              };
              actions.onBurst?.(leftBoxX + 14 + bigSz / 2, bodyY + 22 + bigSz / 2, THEME.BRASS);
              actions.onBurst?.(actX + actW / 2, bodyY + bodyH - 22, THEME.LIME);
              if (res.stadiumUpgraded) {
                this.infraPreviewTier = null;
                this.stadiumReveal = {
                  fromTier: res.stadiumUpgraded.fromTier,
                  toTier: res.stadiumUpgraded.toTier,
                  elapsed: 0,
                  duration: 1.35,
                };
                league.consumePendingStadiumReveal();
                SoundEngine.playFanfare();
                const msg = t('portal.infra.toast_stadium_up', { name: res.stadiumUpgraded.tierName });
                this.infraToast = msg;
                actions.onToast?.(msg, THEME.LIME);
              } else {
                SoundEngine.playCraftSuccess();
                this.infraToast = t('portal.infra.toast_branch_up', { name: detDef.name, lv: curLv + 1, w: weight });
              }
            } else {
              SoundEngine.playWarning();
              this.infraToast = res.reason || t('portal.infra.toast_fail');
            }
          }, {
            variant: canAfford ? 'primary' : 'ghost',
            disabled: !canAfford,
            fontSize: 13,
          });
          ctx.restore();

          // 抽屉展开与升级落位时的单次黄铜扫光
          if (this.infraDrawerShimmer > 0 && this.infraDrawerShimmer < 1) {
            drawFoilShimmer(ctx, drawerX, drawerY, drawerW, drawerH, this.infraDrawerShimmer, 'rgba(216, 168, 66, 0.28)');
          }
          ctx.restore();
        }
      }

      if (this.newspaperModalOpen) {
        this.renderNewspaperModal(ctx, hits, league, actions);
      }
      return;
    }

    // ==================== Layer 5 + 广场中轴主按钮 + 底部现代半透明 HUD 三联工作台（飞越时整体平滑下沉收起） ====================
    ctx.save();
    if (fly) {
      ctx.globalAlpha = hudAlpha;
      ctx.translate(0, 270 * fly.hudExit);
    }
    const dockGradTop = DOCK_Y - 28;
    const dockGrad = ctx.createLinearGradient(0, dockGradTop, 0, VIEWPORT.bottom);
    dockGrad.addColorStop(0, 'rgba(8, 18, 14, 0)');
    dockGrad.addColorStop(0.28, 'rgba(8, 18, 14, 0.34)');
    dockGrad.addColorStop(1, 'rgba(6, 14, 11, 0.62)');
    ctx.fillStyle = dockGrad;
    ctx.fillRect(VIEWPORT.left, dockGradTop, VIEWPORT.w, VIEWPORT.bottom - dockGradTop);

    // 广场中轴主按钮（相对 LED 底边与底部工作台自动居中对齐）
    const ctaW = midW;
    const ctaH = Math.round(DOCK_H * 0.21);
    const ctaX = Math.round(stageCenterX - ctaW * 0.5);
    const ctaY = Math.max(Math.round(ledRect.y + ledRect.h + 10), DOCK_Y - 10 - ctaH);
    if (isSummerWindow) {
      const squadCount = club.squad.length;
      const tutNow = league.getTutorialProgress();
      if (!fly && !this.infraMode && !this.hasModalOpen()) {
        if (squadCount < 26 && !tutNow.portal_summer_channels) {
          TutorialAnchors.set('portal_summer', {
            x: leftX - 4,
            y: DOCK_Y - 4,
            w: leftW + 8,
            h: DOCK_H + 8,
            prefer: 'top',
            title: t('portal.tut.summer_chan_title', { funds: formatAmount(900) }),
            body: t('portal.tut.summer_chan_body'),
          });
        } else {
          TutorialAnchors.set('portal_summer', {
            x: ctaX - 4,
            y: ctaY - 4,
            w: ctaW + 8,
            h: ctaH + 8,
            prefer: 'top',
            title: squadCount >= 26 ? t('portal.tut.summer_ready_title') : t('portal.tut.summer_fill_title'),
            body: squadCount >= 26 ? t('portal.tut.summer_ready_body') : t('portal.tut.summer_fill_body'),
          });
        }
      }
      const ready = squadCount >= 26;
      if (ready) {
        drawButton(ctx, hits, ctaX, ctaY, ctaW, ctaH, t('portal.btn_register_kickoff'), () => {
          const res = league.finishSummerWindowAndStartSeason();
          if (res.ok) {
            league.markTutorialStep('portal_summer');
            SoundEngine.playFanfare();
            actions.onSeasonStarted?.();
          } else {
            SoundEngine.playWarning();
            actions.onToast?.(res.reason || t('portal.err_need_26'), THEME.RED_LIGHT);
          }
        }, { variant: 'primary', fontSize: 15, icon: 'sparkle' });
      } else {
        const halfGap = 10;
        const leftBtnW = Math.floor((ctaW - halfGap) * 0.5);
        const rightBtnW = ctaW - halfGap - leftBtnW;
        drawButton(ctx, hits, ctaX, ctaY, leftBtnW, ctaH, t('portal.btn_quick_acad', { n: squadCount }), () => {
          const res = league.signFreeAcademyFill(true);
          if (res.ok) {
            SoundEngine.playCraftSuccess();
            actions.onSave?.();
            actions.onToast?.(t('portal.toast_acad_added', { n: res.added ?? 0 }), THEME.LIME);
            actions.onBurst?.(ctaX + leftBtnW * 0.5, ctaY + ctaH * 0.5, THEME.LIME);
          } else {
            SoundEngine.playWarning();
            actions.onToast?.(res.reason || t('portal.toast_acad_fail'), THEME.BRASS);
          }
        }, { variant: 'gold', fontSize: 13.5 });
        drawButton(ctx, hits, ctaX + leftBtnW + halfGap, ctaY, rightBtnW, ctaH, t('portal.btn_fill_kickoff'), () => {
          const fillRes = league.signFreeAcademyFill(true);
          if (fillRes.ok) actions.onSave?.();
          const res = league.finishSummerWindowAndStartSeason();
          if (res.ok) {
            league.markTutorialStep('portal_summer');
            SoundEngine.playFanfare();
            actions.onSeasonStarted?.();
          } else {
            SoundEngine.playWarning();
            actions.onToast?.(res.reason || t('portal.err_need_26'), THEME.RED_LIGHT);
          }
        }, { variant: 'primary', fontSize: 14, icon: 'sparkle' });
      }
    } else if (isWinterWindow) {
      const squadCount = club.squad.length;
      const ready = squadCount >= 26;
      if (ready) {
        drawButton(ctx, hits, ctaX, ctaY, ctaW, ctaH, t('portal.btn_close_winter'), () => {
          const res = league.closeWinterWindow();
          if (res.ok) {
            SoundEngine.playFanfare();
            actions.onSave?.();
            actions.onToast?.(t('portal.toast_winter_closed'), THEME.LIME);
            actions.onBurst?.(ctaX + ctaW * 0.5, ctaY + ctaH * 0.5, THEME.LIME);
          } else {
            SoundEngine.playWarning();
            actions.onToast?.(res.reason || t('portal.err_winter_close'), THEME.RED_LIGHT);
          }
        }, { variant: 'primary', fontSize: 15, icon: 'sparkle' });
      } else {
        const halfGap = 10;
        const leftBtnW = Math.floor((ctaW - halfGap) * 0.5);
        const rightBtnW = ctaW - halfGap - leftBtnW;
        drawButton(ctx, hits, ctaX, ctaY, leftBtnW, ctaH, t('portal.btn_quick_acad', { n: squadCount }), () => {
          const res = league.signFreeAcademyFill(true);
          if (res.ok) {
            SoundEngine.playCraftSuccess();
            actions.onSave?.();
            actions.onToast?.(t('portal.toast_acad_added', { n: res.added ?? 0 }), THEME.LIME);
            actions.onBurst?.(ctaX + leftBtnW * 0.5, ctaY + ctaH * 0.5, THEME.LIME);
          } else {
            SoundEngine.playWarning();
            actions.onToast?.(res.reason || t('portal.toast_acad_fail'), THEME.BRASS);
          }
        }, { variant: 'gold', fontSize: 13.5 });
        drawButton(ctx, hits, ctaX + leftBtnW + halfGap, ctaY, rightBtnW, ctaH, t('portal.btn_fill_winter'), () => {
          const fillRes = league.signFreeAcademyFill(true);
          if (fillRes.ok) actions.onSave?.();
          const res = league.closeWinterWindow();
          if (res.ok) {
            SoundEngine.playFanfare();
            actions.onSave?.();
            actions.onToast?.(t('portal.toast_winter_closed'), THEME.LIME);
          } else {
            SoundEngine.playWarning();
            actions.onToast?.(res.reason || t('portal.err_winter_close'), THEME.RED_LIGHT);
          }
        }, { variant: 'primary', fontSize: 13.5, icon: 'sparkle' });
      }
    } else if (nextFx) {
      drawButton(ctx, hits, ctaX, ctaY, ctaW, ctaH, '', () => {
        SoundEngine.playWhistle('kickoff');
        actions.onStartMatch();
      }, { variant: 'primary', fontSize: 16 });
      const btnMidX = ctaX + ctaW / 2;
      const btnMidY = ctaY + ctaH / 2;
      drawRefereeWhistle(ctx, btnMidX - 46, btnMidY + 1, 1.08);
      drawText(ctx, t('portal.btn_start_match'), btnMidX + 14, btnMidY, {
        size: 16.5,
        bold: true,
        color: THEME.PAPER_CREAM,
        align: 'center',
        rawSize: true,
      });
    }

    // ==================== 底部现代半透明 HUD 三联工作台 ====================
    // ---------- 底部左卡：球探侦察 HUD（比赛期） / 引援三通道 HUD（休赛期/冬窗） ----------
    drawHudCard(ctx, leftX, DOCK_Y, leftW, DOCK_H, isSummerWindow ? THEME.BRASS : '#38BDF8');

    if (isTransferWindow) {
      drawText(
        ctx,
        isWinterWindow ? t('portal.chan_hdr_winter') : t('portal.chan_hdr_summer'),
        leftX + 14,
        DOCK_Y + 20,
        { size: 13.5, bold: true, color: isWinterWindow ? '#7DD3FC' : THEME.BRASS }
      );
      const channels: Array<{ title: string; sub: string; color: string; artId: ArtAssetId }> = [
        { title: t('portal.chan.acad_title'), sub: t('portal.chan.acad_sub'), color: THEME.LIME, artId: 'pack_recruit' },
        { title: t('portal.chan.mkt_title'), sub: t('portal.chan.mkt_sub'), color: THEME.COBALT, artId: 'reward_stat_boost' },
        { title: t('portal.chan.agt_title'), sub: t('portal.chan.agt_sub'), color: THEME.VIOLET, artId: 'pack_gamble' },
      ];
      channels.forEach((ch, ci) => {
        const ry = DOCK_Y + 36 + ci * 56;
        const chHov = hits.isHovered(leftX + 12, ry, leftW - 24, 48);
        drawRoundRect(ctx, leftX + 12, ry, leftW - 24, 48, 6, chHov ? 'rgba(28, 56, 44, 0.85)' : 'rgba(18, 38, 30, 0.64)', chHov ? THEME.LIME : 'rgba(244, 239, 228, 0.14)', 1.2);
        ctx.fillStyle = ch.color;
        ctx.fillRect(leftX + 14, ry + 6, 3.5, 36);
        const chImg = AssetLoader.get(ch.artId);
        if (chImg && typeof ctx.drawImage === 'function') {
          ctx.drawImage(chImg, leftX + 24, ry + 7, 34, 34);
        }
        drawText(ctx, ch.title, leftX + 66, ry + 16, { size: 13.5, bold: true, color: ch.color });
        drawText(ctx, ch.sub, leftX + 66, ry + 34, { size: 11.5, color: THEME.TX2, rawSize: true });
        drawBadge(ctx, leftX + leftW - 74, ry + 12, 52, 24, t('portal.btn_enter'), THEME.PAPER_CREAM, THEME.PAPER_INK);
        hits.addTouchTarget(leftX + 12, ry, leftW - 24, 48, () => {
          SoundEngine.playClick();
          actions.onNavigate('transfer_hub');
        });
      });
    } else if (nextFx) {
      const home = st.clubs.find(c => c.id === nextFx.homeClubId)!;
      const away = st.clubs.find(c => c.id === nextFx.awayClubId)!;
      const oppClub = home.isUser ? away : home;
      const brief = league.getOpponentBriefing(oppClub.id);
      const intel = prep?.matchupIntel;
      const fam = intel?.familiarity ?? 0;
      const famCol = fam >= 70 ? THEME.LIME : fam >= 40 ? '#7DD3FC' : THEME.BRASS;

      drawText(ctx, t('portal.scout.card_title'), leftX + 14, DOCK_Y + 20, { size: 13.5, bold: true, color: '#7DD3FC' });
      drawBadge(ctx, leftX + leftW - 94, DOCK_Y + 9, 80, 22, t('portal.scout.fam', { n: fam }), 'rgba(10, 22, 18, 0.85)', famCol);

      // 了解度进度条
      drawRoundRect(ctx, leftX + 14, DOCK_Y + 38, leftW - 28, 7, 3.5, 'rgba(6, 14, 11, 0.72)', 'rgba(244, 239, 228, 0.14)', 1);
      drawRoundRect(ctx, leftX + 14, DOCK_Y + 38, Math.max(10, Math.round((fam / 100) * (leftW - 28))), 7, 3.5, famCol);

      drawRoundRect(ctx, leftX + 14, DOCK_Y + 52, leftW - 28, 96, 6, 'rgba(16, 36, 28, 0.56)', 'rgba(244, 239, 228, 0.12)', 1.2);
      drawText(ctx, fitText(ctx, t('portal.scout.opp_line', { name: getClubDisplayName(oppClub), form: oppClub.formation }), leftW - 48, 13.5, true), leftX + 24, DOCK_Y + 69, {
        size: 13.5,
        bold: true,
        color: THEME.TX1,
      });
      drawText(ctx, fitText(ctx, `${brief.styleName} · ${brief.weakLineLabel}`, leftW - 48, 12.5, true), leftX + 24, DOCK_Y + 90, {
        size: 12.5,
        bold: true,
        color: THEME.BRASS,
      });
      const v6Parts: string[] = [];
      if (intel?.v6DiscountZones?.length) {
        v6Parts.push(`${intel.v6DiscountZones.map(z => (z === 'ATT' ? t('portal.zone.att') : z === 'MID' ? t('portal.zone.mid') : t('portal.zone.def'))).join('/')} -1TP`);
      }
      if ((intel?.v6BonusStartTp ?? 0) > 0) v6Parts.push(t('portal.scout.start_tp', { n: intel!.v6BonusStartTp ?? 0 }));
      if (intel?.v6SkillOverclock) v6Parts.push(t('portal.scout.overclock'));
      const subTip = intel?.boardLocked
        ? intel.spotCorrect
          ? t('portal.scout.hit_ready', { parts: v6Parts.join(' · ') || t('portal.scout.bonus_ready') })
          : t('portal.scout.locked_normal')
        : brief.counterTip;
      drawWrappedText(ctx, subTip, leftX + 24, DOCK_Y + 107, leftW - 48, 17, {
        size: 12,
        color: intel?.spotCorrect ? THEME.LIME : THEME.TX2,
        maxLines: 2,
      });

      if (intel) {
        const isLocked = !!intel.boardLocked;
        drawButton(ctx, hits, leftX + 14, DOCK_Y + 156, leftW - 28, 44, isLocked ? t('portal.scout.btn_view') : t('portal.scout.btn_open'), () => {
          league.ensureScoutBoardReady();
          this.scoutNotice = '';
          this.selectedZoneId = null;
          this.selectedScoutUserId = null;
          this.tacticalBoardMode = 'attack';
          this.selectedTacticalUserSlot = null;
          this.activeTacticalMoveAnim = null;
          this.activeTacticalReinforceAnim = null;
          this.scoutEnterElapsed = 0;
          this.scoutModalOpen = true;
          league.markTutorialStep('portal_prep');
        }, { variant: isLocked ? 'gold' : 'primary', fontSize: 13.5 });
      }
    }

    // ---------- 底部中卡：赛前整备 HUD（比赛期） / 季前体检 HUD（休赛期） ----------
    drawHudCard(ctx, midX, DOCK_Y, midW, DOCK_H, THEME.LIME);
    if (st.phase === 'REGULAR_SEASON' && !fly && !this.infraMode && !this.hasModalOpen()) {
      TutorialAnchors.set('portal_prep', {
        x: leftX - 4,
        y: DOCK_Y - 4,
        w: (midX + midW) - leftX + 8,
        h: DOCK_H + 8,
        prefer: 'top',
        avoid: { x: ctaX - 4, y: ctaY - 4, w: ctaW + 8, h: ctaH + 8 },
      });
    }

    if (isTransferWindow) {
      const gkCnt = club.squad.filter(p => p.role === 'GK').length;
      const defCnt = club.squad.filter(p => ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p.role)).length;
      const midCnt = club.squad.filter(p => ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.role)).length;
      const fwdCnt = club.squad.filter(p => ['LW', 'RW', 'ST'].includes(p.role)).length;
      const avgOvr = club.squad.length > 0 ? Math.round(club.squad.reduce((acc, p) => acc + p.ca, 0) / club.squad.length) : 0;

      drawBadge(
        ctx,
        midX + 12,
        DOCK_Y + 10,
        108,
        22,
        isWinterWindow ? t('portal.squad_check_winter') : t('portal.squad_check_summer'),
        'rgba(10, 22, 18, 0.85)',
        isWinterWindow ? '#7DD3FC' : THEME.BRASS
      );
      drawText(ctx, t('portal.squad_avg_line', { ovr: avgOvr, form: club.formation, style: tStyleName(club.style) }), midX + 128, DOCK_Y + 21, {
        size: 13,
        bold: true,
        color: THEME.TX1,
      });

      const posBoxes = [
        { label: t('portal.pos.gk'), val: `${gkCnt}`, col: THEME.BRASS },
        { label: t('portal.pos.def'), val: `${defCnt}`, col: THEME.COBALT },
        { label: t('portal.pos.mid'), val: `${midCnt}`, col: THEME.LIME },
        { label: t('portal.pos.fwd'), val: `${fwdCnt}`, col: THEME.VERMILION },
      ];
      posBoxes.forEach((pb, idx) => {
        const bx = midX + 12 + idx * 109;
        drawRoundRect(ctx, bx, DOCK_Y + 38, 103, 46, 6, 'rgba(16, 36, 28, 0.62)', 'rgba(244, 239, 228, 0.14)', 1.2);
        drawText(ctx, pb.label, bx + 51.5, DOCK_Y + 51, { size: 11.5, color: THEME.TX2, align: 'center', rawSize: true });
        drawText(ctx, t('portal.pos.count', { n: pb.val }), bx + 51.5, DOCK_Y + 71, { size: 15.5, bold: true, color: pb.col, align: 'center', mono: true });
      });

      drawRoundRect(ctx, midX + 12, DOCK_Y + 90, midW - 24, 108, 6, 'rgba(16, 36, 28, 0.56)', 'rgba(244, 239, 228, 0.12)', 1.2);
      drawOldCoachAvatar(ctx, midX + 20, DOCK_Y + 98, 64, 90, { radius: 6, showFrame: true });
      const guideX = midX + 94;
      drawText(ctx, isWinterWindow ? t('portal.coach_memo_winter') : t('portal.coach_memo_summer'), guideX, DOCK_Y + 109, { size: 13, bold: true, color: isWinterWindow ? '#7DD3FC' : THEME.BRASS });
      const steps = isWinterWindow
        ? [
            { ok: true, txt: t('portal.step_winter_1', { cur: st.currentRound, tot: totalRounds, rank: userRankIdx + 1 }) },
            { ok: club.squad.length >= 26, txt: t('portal.step_winter_2', { n: club.squad.length }) },
            { ok: false, txt: t('portal.step_winter_3') },
          ]
        : [
            { ok: true, txt: t('portal.step_summer_1') },
            { ok: club.squad.length >= 26, txt: t('portal.step_summer_2', { n: club.squad.length }) },
            { ok: false, txt: t('portal.step_summer_3') },
          ];
      steps.forEach((stItem, si) => {
        const sy = DOCK_Y + 134 + si * 22;
        drawBadge(ctx, guideX, sy - 9, 20, 18, stItem.ok ? '✓' : `${si + 1}`, stItem.ok ? THEME.BG_PITCH_ALT : THEME.BG_DEEP, stItem.ok ? THEME.LIME : THEME.TX1);
        drawText(ctx, fitText(ctx, stItem.txt, midW - 130, 12), guideX + 26, sy, { size: 12, color: stItem.ok ? THEME.LIME : THEME.TX1, rawSize: true });
      });
    } else if (prep) {
      const wInfo = WEATHER_INFO[prep.weather];
      drawBadge(ctx, midX + 12, DOCK_Y + 10, 84, 22, wInfo.label, 'rgba(10, 22, 18, 0.85)', wInfo.color);
      drawText(ctx, fitText(ctx, wInfo.tip, 252, 12.5), midX + 104, DOCK_Y + 21, { size: 12.5, color: THEME.TX1, rawSize: true });
      drawText(ctx, t('portal.prep.left', { n: prep.actionsLeft }), midX + midW - 14, DOCK_Y + 21, {
        size: 13,
        bold: true,
        align: 'right',
        color: prep.actionsLeft > 0 ? THEME.LIME : THEME.TX3,
        mono: true,
      });

      const trainBtns: Array<{ kind: PrepTrainingKind; label: string; icon: 'stat_fit' | 'shield' | 'sparkle' | 'sword' }> = [
        { kind: 'physio', label: t('portal.prep.physio'), icon: 'stat_fit' },
        { kind: 'tactical', label: t('portal.prep.tactical'), icon: 'shield' },
        { kind: 'mentor', label: t('portal.prep.mentor'), icon: 'sparkle' },
        { kind: 'sharp', label: t('portal.prep.sharp'), icon: 'sword' },
      ];
      trainBtns.forEach((tb, bi) => {
        const bx = midX + 12 + bi * 109;
        const done = prep.doneTraining === tb.kind;
        drawButton(ctx, hits, bx, DOCK_Y + 38, 104, 42, tb.label, () => {
          const res = league.applyPrepTraining(tb.kind);
          if (res.msg) this.prepToast = res.msg;
          if (res.ok) {
            this.prepStampAnim = { kind: tb.kind, elapsed: 0 };
            league.markTutorialStep('portal_prep');
            SoundEngine.playCraftSuccess();
          } else {
            SoundEngine.playWarning();
          }
          actions.onSave?.();
        }, {
          variant: done ? 'lime' : 'ghost',
          disabled: prep.actionsLeft <= 0 && !done,
          fontSize: 12.5,
          icon: tb.icon,
        });
        if (done) {
          this.drawPrepDoneStamp(ctx, tb.kind, bx + 78, DOCK_Y + 44, 0.65);
        }
      });

      const talk = prep.playerTalk;
      if (talk) {
        drawRoundRect(ctx, midX + 12, DOCK_Y + 88, midW - 24, 112, 6, 'rgba(16, 36, 28, 0.62)', talk.resolved ? THEME.LIME : THEME.BRASS, 1.5);
        const talkPlayer = club.squad.find(p => p.name === talk.playerName) ?? club.squad[0];
        if (talkPlayer) {
          drawPlayerAvatar(ctx, midX + 20, DOCK_Y + 95, 44, 52, talkPlayer, club, { radius: 5 });
        }
        const txLeft = talkPlayer ? midX + 72 : midX + 22;
        drawBadge(ctx, txLeft, DOCK_Y + 95, 44, 20, talk.role, THEME.BG_DEEP, THEME.TX1);
        drawText(ctx, t('portal.talk.hdr', { name: talk.playerName }), txLeft + 50, DOCK_Y + 105, { size: 13.5, bold: true, color: THEME.BRASS });
        if (talk.resolved) {
          drawText(ctx, t('portal.talk.replied', { label: talk.chosenLabel ?? '' }), txLeft, DOCK_Y + 130, { size: 13, bold: true, color: THEME.LIME });
          drawWrappedText(ctx, this.prepToast || t('portal.talk.default_note'), midX + 22, DOCK_Y + 154, midW - 44, 17, {
            size: 12.5,
            color: THEME.TX2,
            maxLines: 2,
          });
        } else {
          drawWrappedText(ctx, talk.prompt, txLeft, DOCK_Y + 120, midW - (txLeft - midX) - 18, 16, { size: 12, color: THEME.TX1, maxLines: 2 });
          drawButton(ctx, hits, midX + 20, DOCK_Y + 156, 204, 38, talk.optA.label, () => {
            const res = league.resolvePlayerTalk('A');
            if (res.msg) this.prepToast = res.msg;
            if (res.ok) SoundEngine.playRewardChime();
            actions.onSave?.();
          }, { variant: 'primary', fontSize: 12.5 });
          drawButton(ctx, hits, midX + 232, DOCK_Y + 156, 204, 38, talk.optB.label, () => {
            const res = league.resolvePlayerTalk('B');
            if (res.msg) this.prepToast = res.msg;
            if (res.ok) SoundEngine.playRewardChime();
            actions.onSave?.();
          }, { variant: 'ghost', fontSize: 12.5 });
        }
      } else {
        const strainList = club.squad.filter(p => p.strainWarning || (p.injuredRounds ?? 0) > 0 || (p.suspendedRounds ?? 0) > 0);
        drawRoundRect(ctx, midX + 12, DOCK_Y + 88, midW - 24, 52, 6, 'rgba(16, 36, 28, 0.56)', 'rgba(244, 239, 228, 0.12)', 1.2);
        drawText(ctx, t('portal.review.title'), midX + 22, DOCK_Y + 102, { size: 12, bold: true, color: '#7DD3FC', rawSize: true });
        const reviewMsg = this.prepToast || prep.nextMatchBuff?.note || st.lastMatchReview || t('portal.review.empty');
        drawText(ctx, fitText(ctx, reviewMsg, midW - 44, 12), midX + 22, DOCK_Y + 122, {
          size: 12,
          color: this.prepToast || prep.nextMatchBuff?.note ? THEME.LIME : THEME.TX1,
          rawSize: true,
        });

        drawRoundRect(ctx, midX + 12, DOCK_Y + 146, midW - 24, 52, 6, 'rgba(16, 36, 28, 0.56)', strainList.length > 0 ? THEME.BRASS : 'rgba(244, 239, 228, 0.12)', 1.2);
        drawText(ctx, t('portal.med.title'), midX + 22, DOCK_Y + 160, {
          size: 12,
          bold: true,
          color: strainList.length > 0 ? THEME.BRASS : THEME.LIME,
          rawSize: true,
        });
        drawText(
          ctx,
          fitText(
            ctx,
            strainList.length > 0
              ? t('portal.med.warn', { list: strainList.slice(0, 3).map(p => `${p.name}(${(p.injuredRounds ?? 0) > 0 ? t('portal.med.inj') : (p.suspendedRounds ?? 0) > 0 ? t('portal.med.sus') : t('portal.med.tired')})`).join(', ') })
              : t('portal.med.ok'),
            midW - 44,
            12
          ),
          midX + 22,
          DOCK_Y + 180,
          { size: 12, color: strainList.length > 0 ? '#FDE68A' : THEME.TX2, rawSize: true }
        );
      }
    }

    // ---------- 底部右卡：《绿茵快报》 / 赛季故事与词条 HUD ----------
    const story = st.storyline;
    const syn = computePerkSynergies(club.perks);
    const latestIssue = league.getLatestNewspaperIssue();
    const hasUnreadNews = !!latestIssue?.unread;
    const isNewsMode = this.rightCardTab === 'news';

    drawHudCard(ctx, rightX, DOCK_Y, rightW, DOCK_H, isNewsMode ? THEME.BRASS : THEME.VIOLET, { lightPaper: isNewsMode });
    if (isNewsMode && grain) {
      ctx.save();
      ctx.globalAlpha = 0.36;
      ctx.fillStyle = grain;
      ctx.fillRect(rightX + 4, DOCK_Y + 6, rightW - 8, DOCK_H - 10);
      ctx.restore();
    }

    drawButton(ctx, hits, rightX + 10, DOCK_Y + 10, 102, 30, hasUnreadNews ? t('portal.tab.news_unread') : t('portal.tab.news'), () => {
      SoundEngine.playClick();
      this.rightCardTab = 'news';
    }, { active: isNewsMode, variant: isNewsMode ? 'gold' : 'ghost', fontSize: 12.5 });
    drawButton(ctx, hits, rightX + 118, DOCK_Y + 10, 122, 30, t('portal.tab.perks', { n: club.perks.length }), () => {
      SoundEngine.playClick();
      this.rightCardTab = 'perks';
    }, { active: !isNewsMode, variant: !isNewsMode ? 'primary' : 'ghost', fontSize: 12.5 });
    drawButton(ctx, hits, rightX + rightW - 94, DOCK_Y + 10, 84, 30, isNewsMode ? t('portal.btn_expand') : t('portal.btn_all'), () => {
      SoundEngine.playClick();
      if (isNewsMode) {
        this.openNewspaperModal(league);
      } else {
        this.perksModalOpen = true;
      }
    }, { variant: 'ghost', fontSize: 12.5 });

    if (isNewsMode) {
      ctx.strokeStyle = 'rgba(26, 25, 23, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(rightX + 12, DOCK_Y + 46);
      ctx.lineTo(rightX + rightW - 12, DOCK_Y + 46);
      ctx.stroke();

      const thumbX = rightX + 12;
      const thumbY = DOCK_Y + 64;
      const thumbW = 104;
      const thumbH = 70;
      this.drawNewsprintPhoto(
        ctx,
        latestIssue?.lead.category ?? 'match',
        latestIssue ? latestIssue.season * 31 + latestIssue.round * 7 : 101,
        thumbX,
        thumbY,
        thumbW,
        thumbH
      );
      drawText(
        ctx,
        latestIssue ? `THE RETRY TIMES · S${latestIssue.season} R${latestIssue.round}` : t('portal.news.preparing_hdr'),
        rightX + 12,
        DOCK_Y + 55,
        { size: 11, bold: true, color: THEME.PAPER_MUTED, mono: true, rawSize: true }
      );
      if (latestIssue) {
        drawWrappedText(ctx, latestIssue.lead.headline, thumbX + thumbW + 10, thumbY + 2, rightW - thumbW - 34, 17, {
          size: 13.5,
          bold: true,
          color: latestIssue.lead.category === 'poach' ? THEME.VERMILION : THEME.PAPER_INK,
          maxLines: 2,
        });
        drawWrappedText(ctx, latestIssue.lead.summary, thumbX + thumbW + 10, thumbY + 40, rightW - thumbW - 34, 15, {
          size: 11.5,
          color: '#6B5838',
          maxLines: 2,
        });
        const br0 = latestIssue.briefs[0];
        if (br0) {
          drawRoundRect(ctx, rightX + 12, DOCK_Y + 142, rightW - 24, 24, 3, 'rgba(30, 41, 59, 0.07)');
          drawText(ctx, fitText(ctx, `▪ ${br0.headline}`, rightW - 36, 12, false, true), rightX + 18, DOCK_Y + 154, {
            size: 12,
            bold: true,
            color: THEME.PAPER_INK,
            rawSize: true,
          });
        }
      } else {
        drawText(ctx, t('portal.news.first_issue'), thumbX + thumbW + 10, thumbY + 10, { size: 13.5, bold: true, color: THEME.PAPER_INK });
        drawWrappedText(ctx, t('portal.news.first_desc'), thumbX + thumbW + 10, thumbY + 30, rightW - thumbW - 34, 16, {
          size: 11.5,
          color: THEME.PAPER_MUTED,
          maxLines: 3,
        });
      }

      hits.add(rightX, DOCK_Y + 44, rightW, DOCK_H - 44, () => {
        SoundEngine.playClick();
        this.openNewspaperModal(league);
      });
    } else {
      const maxRelicSlots = getV6TierCaps(league.getBestTierReached()).maxRelics;
      if (club.perks.length > 0) {
        club.perks.slice(0, 2).forEach((pk, idx) => {
          const py = DOCK_Y + 48 + idx * 66;
          drawRoundRect(ctx, rightX + 12, py, rightW - 24, 58, 5, 'rgba(16, 36, 28, 0.62)', 'rgba(244, 239, 228, 0.14)', 1.2);
          drawText(ctx, fitText(ctx, pk.name, rightW - 44, 13, true), rightX + 22, py + 17, { size: 13, bold: true, color: THEME.LIME });
          drawWrappedText(ctx, pk.description, rightX + 22, py + 32, rightW - 44, 15, { size: 11.5, color: THEME.TX1, maxLines: 1 });
        });
      } else {
        drawRoundRect(ctx, rightX + 12, DOCK_Y + 48, rightW - 24, 122, 6, 'rgba(16, 36, 28, 0.56)', 'rgba(244, 239, 228, 0.12)', 1.2);
        drawText(ctx, story ? t('portal.perks.story', { title: story.title }) : t('portal.perks.none'), rightX + 22, DOCK_Y + 74, { size: 13.5, bold: true, color: THEME.LIME });
        drawWrappedText(ctx, t('portal.perks.hint_short'), rightX + 22, DOCK_Y + 96, rightW - 44, 18, {
          size: 12,
          color: THEME.TX2,
          maxLines: 3,
        });
      }
      const footerTxt = syn.synergies[0] ? t('portal.perks.syn', { syn: syn.synergies[0] }) : t('portal.perks.relics', { cur: rogue.seasonRelics.length, max: maxRelicSlots });
      drawText(ctx, fitText(ctx, footerTxt, rightW - 28, 12, true), rightX + 14, DOCK_Y + 188, {
        size: 12,
        bold: true,
        color: syn.synergies[0] ? THEME.LIME : '#7DD3FC',
      });
      hits.add(rightX, DOCK_Y + 44, rightW, DOCK_H - 44, () => {
        SoundEngine.playClick();
        this.perksModalOpen = true;
      });
    }

    ctx.restore();

    if (fly) return;

    // ==================== 战术夹板抽屉（仅在展开或动画中弹出） & 共享弹窗 ====================
    if (this.clipboardOpen || this.clipboardAnim > 0.02) {
      this.renderClipboardDrawer(ctx, hits, 678, 78, 584, league, eqSkills, segCards, ast.useUniversalPool, presets, curPresetIdx, rogue, actions);
    }

    if (this.newspaperModalOpen) {
      this.renderNewspaperModal(ctx, hits, league, actions);
    } else if (this.perksModalOpen) {
      this.renderPerksModal(ctx, hits, league);
    } else if (this.scoutModalOpen && prep?.matchupIntel) {
      this.renderScoutModal(ctx, hits, league, prep.matchupIntel, prep.actionsLeft, actions);
    }
  }

  /** 基建内场视角：在中圈白线处投射轻盈的球场草皮光束与全息投影（不遮挡草皮纹理，所有球场位置统一） */
  private renderStadiumCenterProjection(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    centerR: number,
    league: LeagueManager
  ): void {
    const expStatus = league.getStadiumExpansionStatus();
    const previewTier = this.infraPreviewTier;
    const isPreviewingOther = previewTier !== null && previewTier !== expStatus.visualTier;
    const shownTier = isPreviewingOther ? previewTier : expStatus.visualTier;
    const shownTierName = STADIUM_TIER_NAMES[shownTier] ?? expStatus.tierName;
    const bestTierNow = league.getBestTierReached();
    const isPreviewLocked = isPreviewingOther && previewTier < expStatus.visualTier;
    const hasPermit = bestTierNow <= shownTier;

    const accent = isPreviewLocked
      ? (hasPermit ? THEME.BRASS : '#38BDF8')
      : isPreviewingOther
      ? '#38BDF8'
      : expStatus.isCappedByLeague
      ? THEME.BRASS
      : THEME.LIME;
    const rgb = isPreviewLocked
      ? (hasPermit ? '216, 168, 66' : '56, 189, 248')
      : isPreviewingOther
      ? '56, 189, 248'
      : expStatus.isCappedByLeague
      ? '216, 168, 66'
      : '200, 242, 48';
    const rOuter = centerR + 13;
    const rArc = centerR + 4;
    const rInner = centerR - 6;

    ctx.save();

    // 1. 仅保留四角探照灯投向中圈的极淡光锥，取消外圈圆环/刻度弧特效
    const beamSources: Array<[number, number]> = [
      [cx - 320, cy - 175],
      [cx + 320, cy - 175],
      [cx - 320, cy + 175],
      [cx + 320, cy + 175],
    ];
    for (const [bx, by] of beamSources) {
      const beamGrad = ctx.createLinearGradient(bx, by, cx, cy);
      beamGrad.addColorStop(0, `rgba(${rgb}, 0)`);
      beamGrad.addColorStop(0.65, `rgba(${rgb}, 0.02)`);
      beamGrad.addColorStop(1, `rgba(${rgb}, 0.05)`);
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(cx + 84, cy + 36);
      ctx.lineTo(cx - 84, cy - 36);
      ctx.closePath();
      ctx.fill();
    }

    // 2. 粗体大字投影辅助（深墨双层投影描边，确保草皮上零糊底、远距一眼可读）
    const drawCrispProjText = (
      text: string,
      tx: number,
      ty: number,
      opts: { size: number; color: string; bold?: boolean; mono?: boolean }
    ) => {
      for (const [ox, oy] of [
        [0, 2],
        [1.5, 1.5],
        [-1.2, 1.5],
      ]) {
        drawText(ctx, text, tx + ox, ty + oy, {
          size: opts.size,
          bold: opts.bold,
          color: 'rgba(4, 10, 8, 0.92)',
          align: 'center',
          mono: opts.mono,
          rawSize: true,
        });
      }
      drawText(ctx, text, tx, ty, {
        size: opts.size,
        bold: opts.bold,
        color: opts.color,
        align: 'center',
        mono: opts.mono,
        rawSize: true,
      });
    };

    drawCrispProjText(
      isPreviewingOther ? `PREVIEW · T${shownTier}` : `STADIUM · T${expStatus.visualTier}`,
      cx,
      cy - 44,
      { size: 13, bold: true, color: accent, mono: true }
    );
    drawCrispProjText(fitText(ctx, shownTierName, 260, 24, true), cx, cy - 18, {
      size: 24,
      bold: true,
      color: THEME.PAPER_CREAM,
    });

    // 3. 大号粗体建造进度核心信息（替代原外圈进度环与小胶囊）
    const previewNeedPts = STADIUM_EXPANSION_THRESHOLDS[shownTier] ?? 0;
    let mainProgressLabel = '';
    let mainProgressColor: string = THEME.LIME;
    if (isPreviewingOther) {
      if (isPreviewLocked) {
        if (hasPermit) {
          mainProgressLabel = t('portal.exp.permit_pts', { cur: expStatus.progressPoints, need: previewNeedPts });
          mainProgressColor = THEME.GOLD_LIGHT;
        } else {
          mainProgressLabel = t('portal.exp.blueprint_tier', { tier: shownTier });
          mainProgressColor = '#7DD3FC';
        }
      } else {
        mainProgressLabel = t('portal.exp.built_real');
        mainProgressColor = THEME.LIME;
      }
    } else if (expStatus.isCappedByLeague) {
      mainProgressLabel = t('portal.exp.capped_tier', { tier: expStatus.nextUnlockLeagueTier ?? 1 });
      mainProgressColor = THEME.GOLD_LIGHT;
    } else if (expStatus.isMaxTier) {
      mainProgressLabel = t('portal.exp.max_hall');
      mainProgressColor = THEME.LIME;
    } else {
      mainProgressLabel = t('portal.exp.prog_pts', { cur: expStatus.progressPoints, need: expStatus.nextTierThreshold ?? 0 });
      mainProgressColor = THEME.LIME;
    }

    drawCrispProjText(mainProgressLabel, cx, cy + 14, {
      size: 20,
      bold: true,
      color: mainProgressColor,
      mono: !isPreviewingOther && !expStatus.isCappedByLeague && !expStatus.isMaxTier,
    });

    const fundsStr = formatAmount(league.getClubFunds());
    const subText = isPreviewingOther
      ? t('portal.exp.sub_preview', { tier: expStatus.visualTier, funds: fundsStr })
      : expStatus.isMaxTier
        ? t('portal.exp.sub_max', { funds: fundsStr })
        : t('portal.exp.sub_next', { tier: expStatus.visualTier - 1, funds: fundsStr });
    drawCrispProjText(subText, cx, cy + 44, {
      size: 13,
      bold: true,
      color: THEME.GOLD_LIGHT,
      mono: true,
    });

    ctx.restore();
  }

  /** 在随球场外立面等比锁定的相对 LED 屏矩形内实时绘制红蓝对抗海报 / 休赛期注册大屏 / 主场扩建大屏 */
  private renderStadiumLedScreen(
    ctx: CanvasRenderingContext2D,
    ledRect: { x: number; y: number; w: number; h: number },
    league: LeagueManager,
    isSummerWindow: boolean,
    nextFx: ReturnType<LeagueManager['getUserCurrentFixture']>,
    standings: ReturnType<LeagueManager['getStandings']>,
    tierInfo: ReturnType<LeagueManager['getCurrentTierInfo']>,
    totalRounds: number,
    userRankIdx: number,
    infraMode = false,
    translucent = false
  ): void {
    const { x, y, w, h } = ledRect;
    const st = league.getState();
    const club = league.getUserClub();

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    // 深炭灰 LED 屏底（内场叠加时采用半透明沙盘玻璃底）
    ctx.fillStyle = translucent ? 'rgba(10, 22, 17, 0.78)' : '#0E1714';
    ctx.fillRect(x, y, w, h);

    if (infraMode) {
      const expStatus = league.getStadiumExpansionStatus();
      const previewTier = this.infraPreviewTier;
      const isPreviewingOther = previewTier !== null && previewTier !== expStatus.visualTier;
      const shownTier = isPreviewingOther ? previewTier : expStatus.visualTier;
      const shownTierName = STADIUM_TIER_NAMES[shownTier] ?? expStatus.tierName;
      const bestTierNow = league.getBestTierReached();
      const isPreviewLocked = isPreviewingOther && previewTier < expStatus.visualTier;
      const hasPermit = bestTierNow <= shownTier;

      const hdrH = Math.round(h * 0.165);
      ctx.fillStyle = translucent ? 'rgba(20, 42, 34, 0.86)' : '#182822';
      ctx.fillRect(x, y, w, hdrH);
      drawText(ctx, isPreviewingOther ? t('portal.led.preview_hdr', { tier: shownTier }) : t('portal.led.exp_hdr'), x + w * 0.031, y + hdrH * 0.5, {
        size: 11.5,
        bold: true,
        color: isPreviewLocked ? (hasPermit ? THEME.GOLD_LIGHT : '#7DD3FC') : THEME.LIME,
        mono: true,
        rawSize: true,
      });
      drawText(ctx, formatAmount(league.getClubFunds()), x + w - w * 0.031, y + hdrH * 0.5, {
        size: 11.5,
        bold: true,
        color: THEME.GOLD_LIGHT,
        align: 'right',
        mono: true,
        rawSize: true,
      });

      if (isPreviewingOther) {
        drawText(ctx, fitText(ctx, `T${shownTier} ${shownTierName}`, w * 0.90, 15, true), x + w * 0.5, y + h * 0.28, {
          size: 15,
          bold: true,
          color: THEME.PAPER_CREAM,
          align: 'center',
          rawSize: true,
        });
        // 拟物化《市政开工许可证》/《筹建蓝图规划单》（暖纸/蓝图卡 + 四角铆钉 + 橡胶印章）
        const cardX = Math.round(x + w * 0.08);
        const cardY = Math.round(y + h * 0.38);
        const cardW = Math.round(w * 0.84);
        const cardH = Math.round(h * 0.38);
        if (isPreviewLocked && !hasPermit) {
          drawRoundRect(ctx, cardX, cardY, cardW, cardH, 6, '#0F2436', '#38BDF8', 1.4);
          drawRoundRect(ctx, cardX + 3, cardY + 3, cardW - 6, cardH - 6, 4, undefined, 'rgba(125, 211, 252, 0.32)', 0.9);
          drawBrassRivet(ctx, cardX + 9, cardY + 9, 2.5, 'steel');
          drawBrassRivet(ctx, cardX + cardW - 9, cardY + 9, 2.5, 'steel');
          drawBrassRivet(ctx, cardX + 9, cardY + cardH - 9, 2.5, 'steel');
          drawBrassRivet(ctx, cardX + cardW - 9, cardY + cardH - 9, 2.5, 'steel');
          drawText(ctx, t('portal.led.bp_title', { tier: shownTier }), cardX + 18, cardY + 15, {
            size: 10, bold: true, color: '#7DD3FC', mono: true, rawSize: true,
          });
          drawText(ctx, t('portal.led.bp_desc', { tier: shownTier }), cardX + 18, cardY + cardH * 0.65, {
            size: 12, bold: true, color: THEME.PAPER_CREAM, rawSize: true,
          });
          drawStamp(ctx, t('portal.led.bp_stamp'), cardX + cardW - 44, cardY + cardH * 0.52, '#38BDF8', -10, 0.56);
        } else if (isPreviewLocked && hasPermit) {
          const needPts = STADIUM_EXPANSION_THRESHOLDS[shownTier] ?? 0;
          drawPrintCard(ctx, cardX, cardY, cardW, cardH, {
            paper: true, topBandColor: THEME.BRASS, topBandHeight: 4, radius: 5, shadowOffset: 2,
          });
          drawBrassRivet(ctx, cardX + 9, cardY + 11, 2.5, 'brass');
          drawBrassRivet(ctx, cardX + cardW - 9, cardY + 11, 2.5, 'brass');
          drawBrassRivet(ctx, cardX + 9, cardY + cardH - 9, 2.5, 'brass');
          drawBrassRivet(ctx, cardX + cardW - 9, cardY + cardH - 9, 2.5, 'brass');
          drawText(ctx, t('portal.led.permit_title', { tier: shownTier }), cardX + 18, cardY + 16, {
            size: 10, bold: true, color: '#92400E', mono: true, rawSize: true,
          });
          drawText(ctx, t('portal.led.permit_desc', { need: needPts, cur: expStatus.progressPoints }), cardX + 18, cardY + cardH * 0.67, {
            size: 11.5, bold: true, color: THEME.PAPER_INK, rawSize: true,
          });
          drawStamp(ctx, t('portal.infra.stamp_ready'), cardX + cardW - 46, cardY + cardH * 0.54, '#15803D', -8, 0.54);
        } else {
          drawPrintCard(ctx, cardX, cardY, cardW, cardH, {
            paper: true, topBandColor: '#15803D', topBandHeight: 4, radius: 5, shadowOffset: 2,
          });
          drawText(ctx, t('portal.led.done_title', { tier: shownTier }), cardX + 16, cardY + 16, {
            size: 10, bold: true, color: '#15803D', mono: true, rawSize: true,
          });
          drawText(ctx, t('portal.led.done_desc'), cardX + 16, cardY + cardH * 0.67, {
            size: 11.5, bold: true, color: THEME.PAPER_INK, rawSize: true,
          });
          drawStamp(ctx, t('portal.led.done_stamp'), cardX + cardW - 44, cardY + cardH * 0.54, '#15803D', -8, 0.56);
        }
        drawText(ctx, t('portal.led.cur_arena', { tier: expStatus.visualTier, name: expStatus.tierName }), x + w * 0.5, y + h * 0.88, {
          size: 11,
          color: THEME.TX2,
          align: 'center',
          rawSize: true,
        });
      } else {
        const titleTxt = expStatus.isMaxTier
          ? t('portal.led.max_arena', { name: expStatus.tierName })
          : `T${expStatus.visualTier} ${expStatus.tierName} → T${expStatus.visualTier - 1} ${expStatus.nextTierName}`;
        drawText(ctx, fitText(ctx, titleTxt, w * 0.90, 14, true), x + w * 0.5, y + h * 0.34, {
          size: 14,
          bold: true,
          color: THEME.PAPER_CREAM,
          align: 'center',
          rawSize: true,
        });

        if (expStatus.isCappedByLeague) {
          drawBadge(
            ctx,
            x + w * 0.16,
            y + h * 0.44,
            Math.round(w * 0.68),
            Math.round(h * 0.14),
            t('portal.led.capped_badge', { tier: expStatus.nextUnlockLeagueTier ?? 1 }),
            THEME.VERMILION,
            THEME.PAPER_CREAM
          );
        } else if (expStatus.isMaxTier) {
          drawBadge(
            ctx,
            x + w * 0.24,
            y + h * 0.44,
            Math.round(w * 0.52),
            Math.round(h * 0.14),
            t('portal.led.all_done_badge'),
            THEME.BG_PITCH_ALT,
            THEME.LIME
          );
        } else {
          drawText(
            ctx,
            t('portal.exp.prog_pts', { cur: expStatus.progressPoints, need: expStatus.nextTierThreshold ?? 0 }),
            x + w * 0.5,
            y + h * 0.52,
            { size: 13.5, bold: true, color: THEME.LIME, align: 'center', mono: true, rawSize: true }
          );
        }

        const barX = x + w * 0.06;
        const barY = y + h * 0.66;
        const barW = w * 0.88;
        const barH = Math.max(10, Math.round(h * 0.092));
        drawRoundRect(ctx, barX, barY, barW, barH, barH * 0.5, '#08100D', THEME.INK_LINE, 1.5);
        drawRoundRect(
          ctx,
          barX,
          barY,
          Math.max(barH, Math.round(expStatus.progressRatio * barW)),
          barH,
          barH * 0.5,
          expStatus.isCappedByLeague ? THEME.BRASS : THEME.LIME
        );
        drawText(ctx, t('portal.led.exp_tip'), x + w * 0.5, y + h * 0.88, {
          size: 11,
          color: THEME.TX2,
          align: 'center',
          rawSize: true,
        });
      }
    } else if (isSummerWindow || st.phase === 'WINTER_WINDOW') {
      const isWin = st.phase === 'WINTER_WINDOW';
      const squadCount = club.squad.length;
      const needCount = Math.max(0, 26 - squadCount);
      const ready = squadCount >= 26;
      const uRow = standings[userRankIdx];

      // 顶部播报条
      const hdrH = Math.round(h * 0.165);
      ctx.fillStyle = isWin ? '#132632' : '#182822';
      ctx.fillRect(x, y, w, hdrH);
      drawText(ctx, isWin ? t('portal.led.winter_hdr') : t('portal.led.summer_hdr'), x + w * 0.031, y + hdrH * 0.5, {
        size: 12,
        bold: true,
        color: isWin ? '#7DD3FC' : THEME.BRASS,
        mono: true,
        rawSize: true,
      });
      drawText(ctx, formatAmount(league.getClubFunds()), x + w - w * 0.031, y + hdrH * 0.5, {
        size: 12,
        bold: true,
        color: THEME.LIME,
        align: 'right',
        mono: true,
        rawSize: true,
      });

      drawClubCrest(ctx, x + w * 0.11, y + h * 0.43, Math.round(h * 0.13), club);
      drawText(
        ctx,
        isWin
          ? t('portal.led.winter_rank', { rank: userRankIdx + 1, pts: uRow?.points ?? 0 })
          : t('portal.led.summer_reg', { n: squadCount }),
        x + w * 0.20,
        y + h * 0.36,
        {
          size: 16,
          bold: true,
          color: THEME.PAPER_CREAM,
        }
      );
      drawBadge(
        ctx,
        x + w * 0.20,
        y + h * 0.46,
        Math.round(w * 0.44),
        Math.round(h * 0.13),
        isWin
          ? (ready ? t('portal.led.winter_ready', { n: squadCount }) : t('portal.led.winter_need', { n: needCount }))
          : (ready ? t('portal.led.summer_ready') : t('portal.led.summer_need', { n: needCount })),
        ready ? THEME.BG_PITCH_ALT : THEME.VERMILION,
        ready ? THEME.LIME : THEME.PAPER_CREAM
      );

      // 宽进度条
      const barX = x + w * 0.046;
      const barY = y + h * 0.69;
      const barW = w * 0.908;
      const barH = Math.max(10, Math.round(h * 0.082));
      const pct = isWin ? Math.min(1, st.currentRound / Math.max(1, totalRounds)) : Math.min(1, squadCount / 26);
      drawRoundRect(ctx, barX, barY, barW, barH, barH * 0.5, '#08100D', THEME.INK_LINE, 1.5);
      drawRoundRect(ctx, barX, barY, Math.max(barH, Math.round(pct * barW)), barH, barH * 0.5, isWin ? '#38BDF8' : (ready ? THEME.LIME : THEME.BRASS));
      drawText(
        ctx,
        isWin
          ? t('portal.led.winter_foot', { cur: st.currentRound, tot: totalRounds })
          : `SEASON ${st.seasonNumber} · ${tTierName(tierInfo.tier)}`,
        x + w * 0.5,
        y + h * 0.89,
        {
          size: 12,
          bold: true,
          color: THEME.TX2,
          align: 'center',
          rawSize: true,
        }
      );
    } else if (nextFx) {
      const home = st.clubs.find(c => c.id === nextFx.homeClubId)!;
      const away = st.clubs.find(c => c.id === nextFx.awayClubId)!;
      const homeRankIdx = standings.findIndex(r => r.clubId === home.id);
      const awayRankIdx = standings.findIndex(r => r.clubId === away.id);
      const homeRow = standings[homeRankIdx];
      const awayRow = standings[awayRankIdx];

      // 顶部轮次播报条
      const hdrH = Math.round(h * 0.155);
      ctx.fillStyle = '#141D1A';
      ctx.fillRect(x, y, w, hdrH);
      drawText(ctx, t('portal.led.matchday_hdr', { cur: st.currentRound, tot: totalRounds }), x + w * 0.026, y + hdrH * 0.5, {
        size: 11.5,
        bold: true,
        color: THEME.LIME,
        mono: true,
        rawSize: true,
      });
      drawText(ctx, t('portal.led.tier_rank', { tier: tTierName(tierInfo.tier), rank: userRankIdx + 1 }), x + w - w * 0.026, y + hdrH * 0.5, {
        size: 11.5,
        bold: true,
        color: THEME.PAPER_CREAM,
        align: 'right',
        rawSize: true,
      });

      // 红蓝斜切漫画对抗海报主体
      const pY = y + hdrH;
      const pH = h - hdrH;
      ctx.fillStyle = THEME.VERMILION;
      ctx.beginPath();
      ctx.moveTo(x, pY);
      ctx.lineTo(x + w * 0.56, pY);
      ctx.lineTo(x + w * 0.44, pY + pH);
      ctx.lineTo(x, pY + pH);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = THEME.COBALT;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.56, pY);
      ctx.lineTo(x + w, pY);
      ctx.lineTo(x + w, pY + pH);
      ctx.lineTo(x + w * 0.44, pY + pH);
      ctx.closePath();
      ctx.fill();

      const htPoster = getHalftonePattern(ctx, true);
      if (htPoster) {
        ctx.save();
        ctx.globalAlpha = 0.36;
        ctx.fillStyle = htPoster;
        ctx.fillRect(x, pY, w, pH);
        ctx.restore();
      }

      ctx.strokeStyle = THEME.INK_LINE;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.56, pY);
      ctx.lineTo(x + w * 0.44, pY + pH);
      ctx.stroke();

      const homeCx = x + w * 0.20;
      const awayCx = x + w * 0.80;
      const midCx = x + w * 0.50;
      const crestY = pY + pH * 0.29;
      const crestR = Math.round(pH * 0.16);
      const nameY = pY + pH * 0.59;
      const metaY = pY + pH * 0.78;
      const nameMaxW = Math.round(w * 0.34);
      const homeName = getClubDisplayName(home);
      const awayName = getClubDisplayName(away);

      drawClubCrest(ctx, homeCx, crestY, crestR, home);
      drawText(ctx, fitText(ctx, homeName, nameMaxW, 14.5, true), homeCx + 1.5, nameY + 1.5, {
        size: 14.5,
        bold: true,
        align: 'center',
        color: THEME.HARD_SHADOW,
        rawSize: true,
      });
      drawText(ctx, fitText(ctx, homeName, nameMaxW, 14.5, true), homeCx, nameY, {
        size: 14.5,
        bold: true,
        align: 'center',
        color: THEME.PAPER_CREAM,
        rawSize: true,
      });
      drawText(ctx, t('portal.led.rank_pts_form', { rank: homeRankIdx + 1, pts: homeRow?.points ?? 0, form: home.formation }), homeCx, metaY, {
        size: 11.5,
        bold: true,
        align: 'center',
        color: 'rgba(244, 239, 228, 0.94)',
        rawSize: true,
      });

      ctx.save();
      ctx.translate(midCx, pY + pH * 0.33);
      ctx.rotate(-0.12);
      drawRoundRect(ctx, -28 + 3, -18 + 3, 56, 36, 3, THEME.HARD_SHADOW);
      drawRoundRect(ctx, -28, -18, 56, 36, 3, THEME.LIME, THEME.INK_LINE, 2.2);
      ctx.font = `italic 900 22px ${THEME.NUM_FONT_FAMILY}`;
      ctx.fillStyle = THEME.PAPER_INK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('VS', 0, 2);
      ctx.restore();
      drawStamp(ctx, home.isUser ? t('portal.led.our_home') : t('portal.led.our_away'), midCx, pY + pH * 0.75, home.isUser ? THEME.VERMILION : THEME.PAPER_INK, -5, 0.78);

      drawClubCrest(ctx, awayCx, crestY, crestR, away);
      drawText(ctx, fitText(ctx, awayName, nameMaxW, 14.5, true), awayCx + 1.5, nameY + 1.5, {
        size: 14.5,
        bold: true,
        align: 'center',
        color: THEME.HARD_SHADOW,
        rawSize: true,
      });
      drawText(ctx, fitText(ctx, awayName, nameMaxW, 14.5, true), awayCx, nameY, {
        size: 14.5,
        bold: true,
        align: 'center',
        color: THEME.PAPER_CREAM,
        rawSize: true,
      });
      drawText(ctx, t('portal.led.rank_pts_form', { rank: awayRankIdx + 1, pts: awayRow?.points ?? 0, form: away.formation }), awayCx, metaY, {
        size: 11.5,
        bold: true,
        align: 'center',
        color: 'rgba(244, 239, 228, 0.94)',
        rawSize: true,
      });
    }

    // 轻量化 LED 点阵水平扫描线质感 + 极克制边缘扫描光带流动 + 内框高光
    ctx.fillStyle = 'rgba(0, 0, 0, 0.11)';
    for (let sy = y + 2; sy < y + h; sy += 4) {
      ctx.fillRect(x, sy, w, 1);
    }
    const scanY = y + ((this.animTime * 28) % (h + 18)) - 9;
    if (scanY >= y && scanY <= y + h) {
      ctx.fillStyle = 'rgba(200, 242, 48, 0.13)';
      ctx.fillRect(x + 1, scanY, w - 2, 2);
    }
    ctx.strokeStyle = 'rgba(244, 239, 228, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.restore();
  }

  /** 门户顶部轻量胶囊：展示活跃的延迟标签（如 3选2、连胜赌约）与长效记忆事件状态 */
  private renderActiveRogueBadges(
    ctx: CanvasRenderingContext2D,
    league: LeagueManager,
    startX: number,
    y: number,
    maxW: number
  ): void {
    const st = league.getState();
    const pills: Array<{ text: string; bg: string; col: string }> = [];

    const storyHint = getSeasonStoryPortalHint(st);
    if (storyHint) {
      pills.push({
        text: storyHint,
        bg: st.seasonStoryState?.pendingAct ? '#991B1B' : '#3B1D14',
        col: st.seasonStoryState?.pendingAct ? THEME.GOLD_HOT : THEME.GOLD_LIGHT,
      });
    }
    if ((st.postMatchExtraPicks ?? 0) > 0) {
      pills.push({ text: t('portal.rogue.extra_pick'), bg: THEME.VIOLET, col: THEME.PAPER_CREAM });
    }
    for (const tag of (st.delayedRewardTags ?? []).slice(0, 2)) {
      pills.push({ text: `⏳ ${tag.label}`, bg: THEME.BG_DEEP, col: THEME.GOLD_LIGHT });
    }
    const mem = st.eventMemory ?? {};
    const cu = mem['mem_credit_union'];
    if (cu && !cu.completed && (cu.savedAmount ?? 0) > 0) {
      pills.push({ text: t('portal.rogue.credit_union', { amt: formatAmount(cu.savedAmount ?? 0) }), bg: '#065F46', col: THEME.LIME });
    }
    const hd = mem['mem_hairdryer_boot'];
    if (hd && !hd.completed && (hd.stage ?? 0) >= 1) {
      pills.push({ text: t('portal.rogue.hairdryer'), bg: '#7F1D1D', col: '#FCA5A5' });
    }
    const nb = mem['mem_godfather_notebook'];
    if (nb && !nb.completed && (nb.stage ?? 0) >= 1) {
      pills.push({ text: t('portal.rogue.notebook'), bg: '#78350F', col: '#FDE047' });
    }
    if (pills.length === 0) return;

    ctx.save();
    let cx = startX;
    for (const p of pills.slice(0, 3)) {
      ctx.font = `700 12px ${THEME.FONT_FAMILY}`;
      const pw = Math.min(186, Math.max(112, Math.ceil(ctx.measureText(p.text).width) + 20));
      if (cx + pw > startX + maxW) break;
      drawRoundRect(ctx, cx, y, pw, 26, 13, p.bg, THEME.INK_LINE, 1.6);
      drawText(ctx, fitText(ctx, p.text, pw - 14, 12, true), cx + pw / 2, y + 13, {
        size: 12,
        bold: true,
        color: p.col,
        align: 'center',
        rawSize: true,
      });
      cx += pw + 8;
    }
    ctx.restore();
  }

  /** 经典门户（设置中可随时切换）：100% 保留原有 2×2 可撕球票高效布局 */
  private renderClassicPortal(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: PortalRenderActions
  ): void {
    const st = league.getState();
    const club = league.getUserClub();
    const standings = league.getStandings();
    const nextFx = league.getUserCurrentFixture();
    const tierInfo = league.getCurrentTierInfo();
    const diffStars = '★'.repeat(8 - tierInfo.tier) + '☆'.repeat(tierInfo.tier - 1);
    const userRankIdx = standings.findIndex(r => r.isUser);
    const userRow = standings[userRankIdx];
    const isSummerWindow = st.phase === 'SUMMER_WINDOW';
    const isWinterWindow = st.phase === 'WINTER_WINDOW';
    const isTransferWindow = isSummerWindow || isWinterWindow;

    // PITCH PRINT 深松石战术室底 + 半调网点
    ctx.fillStyle = THEME.BG_DEEP;
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    const ht = getHalftonePattern(ctx, true);
    if (ht) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = ht;
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
      ctx.restore();
    }

    const totalRounds = league.getTotalRegularRounds();
    const tierName = tTierName(tierInfo.tier);
    const stageLabel = isSummerWindow
      ? t('portal.stage.summer')
      : isWinterWindow
        ? t('portal.stage.winter')
        : t('portal.stage.round', { tier: tierName, cur: st.currentRound, tot: totalRounds });

    drawBroadcastHeader(ctx, hits, {
      kicker: `SEASON ${st.seasonNumber} · ${tierName} (${diffStars})`,
      title: getClubDisplayName(club),
      club,
      badge: stageLabel,
      metaPoints: st.metaPointsTotal,
      showSoundToggle: true,
      rightAction: actions.onOpenSettings
        ? { label: t('portal.btn_settings'), icon: 'gear', variant: 'ghost', onClick: actions.onOpenSettings }
        : undefined,
    });

    drawNavRail(ctx, hits, 'portal', actions.onNavigate);

    const LX = 96;
    const LW = 564;
    const RX = 678;
    const RW = 584;
    const prep = isTransferWindow ? undefined : league.getInterMatchPrep();
    const grain = getPaperGrainPattern(ctx);
    if (!isTransferWindow) {
      this.renderActiveRogueBadges(ctx, league, LX, 688, LW + RW + 18);
    }

    // ==================== 左栏：暖纸球票主视觉 + 赛前轻训练 + 更衣室 ====================
    if (isTransferWindow) {
      const squadCount = club.squad.length;
      const needCount = Math.max(0, 26 - squadCount);
      const ready = squadCount >= 26;

      drawPrintCard(ctx, LX, 80, LW, 306, { paper: true, topBandColor: isWinterWindow ? '#38BDF8' : THEME.BRASS, radius: 10, shadowOffset: 5 });
      if (grain) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = grain;
        ctx.fillRect(LX + 4, 88, LW - 8, 290);
        ctx.restore();
      }
      drawText(ctx, isWinterWindow ? t('portal.classic.winter_hdr') : t('portal.classic.summer_hdr'), LX + 18, 104, { size: 13.5, bold: true, color: isWinterWindow ? '#0369A1' : THEME.VERMILION, mono: true });
      drawText(ctx, t('portal.classic.squad_funds', { n: squadCount, funds: formatAmount(league.getClubFunds()) }), LX + LW - 18, 104, {
        size: 13.5,
        bold: true,
        color: THEME.PAPER_INK,
        align: 'right',
      });

      drawRoundRect(ctx, LX + 16, 122, LW - 32, 52, 8, THEME.PAPER_WARM, THEME.INK_LINE, 2);
      drawText(ctx, t('portal.classic.fa_reg', { n: squadCount }), LX + 30, 138, { size: 15, bold: true, color: THEME.PAPER_INK });
      drawBadge(
        ctx,
        LX + LW - 156,
        128,
        126,
        24,
        ready ? t('portal.led.summer_ready') : t('portal.led.summer_need', { n: needCount }),
        ready ? THEME.BG_PITCH_ALT : THEME.VERMILION,
        ready ? THEME.LIME : THEME.PAPER_CREAM
      );
      drawRoundRect(ctx, LX + 30, 158, LW - 60, 8, 4, THEME.BG_CARD_DARK);
      drawRoundRect(ctx, LX + 30, 158, Math.max(14, Math.round(Math.min(1, squadCount / 26) * (LW - 60))), 8, 4, ready ? THEME.LIME : THEME.BRASS);

      const channels: Array<{ title: string; sub: string; color: string; artId: ArtAssetId }> = [
        { title: t('portal.chan.acad_title'), sub: t('portal.chan.acad_sub'), color: THEME.LIME, artId: 'pack_recruit' },
        { title: t('portal.chan.mkt_title'), sub: t('portal.chan.mkt_sub'), color: THEME.COBALT, artId: 'reward_stat_boost' },
        { title: t('portal.chan.agt_title'), sub: t('portal.chan.agt_sub'), color: THEME.VIOLET, artId: 'pack_gamble' },
      ];
      const chW = 168;
      const chGap = 14;
      channels.forEach((ch, ci) => {
        const cx = LX + 16 + ci * (chW + chGap);
        const chHov = hits.isHovered(cx, 184, chW, 118);
        drawRoundRect(ctx, cx, 184, chW, 118, 8, chHov ? THEME.BG_CARD_HOVER : THEME.BG_PANEL, chHov ? THEME.LIME : THEME.INK_LINE, 2.2);
        ctx.fillStyle = ch.color;
        ctx.fillRect(cx + 8, 188, chW - 16, 4);
        drawText(ctx, ch.title, cx + 14, 212, { size: 15.5, bold: true, color: ch.color });
        drawText(ctx, ch.sub, cx + 14, 236, { size: 13, bold: true, color: THEME.TX1 });
        const chImg = AssetLoader.get(ch.artId);
        if (chImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.translate(cx + chW - 34, 270);
          ctx.rotate((ci === 1 ? -3 : 3) * Math.PI / 180);
          ctx.drawImage(chImg, -27, -27, 54, 54);
          ctx.restore();
        }
        drawBadge(ctx, cx + 14, 268, 72, 24, t('portal.btn_enter'), THEME.PAPER_CREAM, THEME.PAPER_INK);
        hits.addTouchTarget(cx, 184, chW, 118, () => {
          SoundEngine.playClick();
          actions.onNavigate('transfer_hub');
        });
      });

      if (isSummerWindow && !this.hasModalOpen()) {
        const tutNow = league.getTutorialProgress();
        if (squadCount < 26 && !tutNow.portal_summer_channels) {
          TutorialAnchors.set('portal_summer', {
            x: LX + 10,
            y: 178,
            w: LW - 20,
            h: 128,
            prefer: 'bottom',
            title: t('portal.tut.summer_chan_title', { funds: formatAmount(900) }),
            body: t('portal.tut.summer_chan_body'),
          });
        } else {
          TutorialAnchors.set('portal_summer', {
            x: LX + 12,
            y: 312,
            w: LW - 24,
            h: 60,
            prefer: 'bottom',
            title: squadCount >= 26 ? t('portal.tut.summer_ready_title') : t('portal.tut.summer_fill_title'),
            body: squadCount >= 26 ? t('portal.tut.summer_ready_body') : t('portal.tut.summer_fill_body'),
          });
        }
      }
      if (ready) {
        drawButton(ctx, hits, LX + 16, 316, LW - 32, 52, isWinterWindow ? t('portal.btn_close_winter') : t('portal.btn_register_kickoff'), () => {
          const res = isWinterWindow ? league.closeWinterWindow() : league.finishSummerWindowAndStartSeason();
          if (res.ok) {
            SoundEngine.playFanfare();
            if (isWinterWindow) {
              actions.onSave?.();
              actions.onToast?.(t('portal.toast_winter_closed'), THEME.LIME);
            } else {
              league.markTutorialStep('portal_summer');
              actions.onSeasonStarted?.();
            }
          } else {
            SoundEngine.playWarning();
            actions.onToast?.(res.reason || t('portal.err_need_26_continue'), THEME.RED_LIGHT);
          }
        }, { variant: 'primary', fontSize: 16, icon: 'sparkle' });
      } else {
        drawButton(ctx, hits, LX + 16, 316, 236, 52, t('portal.btn_quick_acad_long', { n: squadCount }), () => {
          const res = league.signFreeAcademyFill(true);
          if (res.ok) {
            SoundEngine.playCraftSuccess();
            actions.onSave?.();
            actions.onToast?.(t('portal.toast_acad_added', { n: res.added ?? 0 }), THEME.LIME);
            actions.onBurst?.(230, 310, THEME.LIME);
          } else {
            SoundEngine.playWarning();
            actions.onToast?.(res.reason || t('portal.toast_acad_fail'), THEME.BRASS);
          }
        }, { variant: 'gold', fontSize: 14 });
        drawButton(ctx, hits, LX + 264, 316, 284, 52, isWinterWindow ? t('portal.btn_fill_winter') : t('portal.btn_fill_kickoff_long'), () => {
          const fillRes = league.signFreeAcademyFill(true);
          if (fillRes.ok) actions.onSave?.();
          const res = isWinterWindow ? league.closeWinterWindow() : league.finishSummerWindowAndStartSeason();
          if (res.ok) {
            SoundEngine.playFanfare();
            if (isWinterWindow) {
              actions.onSave?.();
              actions.onToast?.(t('portal.toast_winter_closed'), THEME.LIME);
            } else {
              league.markTutorialStep('portal_summer');
              actions.onSeasonStarted?.();
            }
          } else {
            SoundEngine.playWarning();
            actions.onToast?.(res.reason || t('portal.err_need_26_continue'), THEME.RED_LIGHT);
          }
        }, { variant: 'primary', fontSize: 14.5, icon: 'sparkle' });
      }
    } else if (nextFx) {
      const home = st.clubs.find(c => c.id === nextFx.homeClubId)!;
      const away = st.clubs.find(c => c.id === nextFx.awayClubId)!;
      const homeRankIdx = standings.findIndex(r => r.clubId === home.id);
      const awayRankIdx = standings.findIndex(r => r.clubId === away.id);
      const homeRow = standings[homeRankIdx];
      const awayRow = standings[awayRankIdx];

      // 一体式可撕暖纸球票（静止态完全一体成型，开球时沿打孔线 140ms 撕开飞出）
      const tearProgress = this.ticketTearTimer > 0 ? 1 - this.ticketTearTimer / 0.14 : 0;
      const stubDx = Math.round(tearProgress * 18);
      const stubDy = Math.round(tearProgress * 22);
      const stubRot = tearProgress * 0.12;

      const ticketX = LX;
      const ticketY = 80;
      const stubW = 84;
      const mainW = LW - stubW;
      const ticketW = LW;
      const ticketH = 308;
      const seamX = ticketX + mainW;
      const notchR = 9;
      const cornerR = 4;

      if (tearProgress === 0) {
        drawTicketSurface(
          ctx,
          () => traceUnifiedTicketPath(ctx, ticketX, ticketY, ticketW, ticketH, seamX, cornerR, notchR),
          ticketX,
          ticketY,
          ticketW,
          ticketH,
          grain
        );
        drawPerforationHoles(ctx, seamX, ticketY, ticketH, notchR);
        drawTicketStubContent(ctx, seamX, ticketY, stubW, st.seasonNumber, st.currentRound, home.isUser);
      } else {
        drawTicketSurface(
          ctx,
          () => traceLeftTearHalfPath(ctx, ticketX, ticketY, mainW, ticketH, cornerR, notchR),
          ticketX,
          ticketY,
          mainW,
          ticketH,
          grain
        );

        ctx.save();
        ctx.translate(seamX + stubDx, ticketY + stubDy);
        ctx.rotate(stubRot);
        drawTicketSurface(
          ctx,
          () => traceRightStubHalfPath(ctx, 0, 0, stubW, ticketH, cornerR, notchR),
          0,
          0,
          stubW,
          ticketH,
          grain
        );
        drawTicketStubContent(ctx, 0, 0, stubW, st.seasonNumber, st.currentRound, home.isUser);
        ctx.restore();
      }

      drawText(ctx, t('portal.classic.ticket_hdr', { cur: st.currentRound, tot: totalRounds }), ticketX + 14, ticketY + 13, {
        size: 13,
        bold: true,
        color: THEME.PAPER_CREAM,
        mono: true,
      });
      drawText(ctx, t('portal.led.tier_rank', { tier: tierName, rank: userRankIdx + 1 }), ticketX + mainW - 16, ticketY + 13, {
        size: 13,
        bold: true,
        color: THEME.PAPER_CREAM,
        align: 'right',
      });

      // 红蓝斜切漫画对抗海报（#E03A2E vs #2B6BE6 + 粗黑斜分割 + 强网点）
      const pX = ticketX + 14;
      const pY = ticketY + 38;
      const pW = mainW - 32;
      const pH = 128;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(pX, pY, pW, pH, 3);
      ctx.clip();
      ctx.fillStyle = THEME.VERMILION;
      ctx.beginPath();
      ctx.moveTo(pX, pY);
      ctx.lineTo(pX + pW * 0.56, pY);
      ctx.lineTo(pX + pW * 0.44, pY + pH);
      ctx.lineTo(pX, pY + pH);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = THEME.COBALT;
      ctx.beginPath();
      ctx.moveTo(pX + pW * 0.56, pY);
      ctx.lineTo(pX + pW, pY);
      ctx.lineTo(pX + pW, pY + pH);
      ctx.lineTo(pX + pW * 0.44, pY + pH);
      ctx.closePath();
      ctx.fill();

      const htPoster = getHalftonePattern(ctx, true);
      if (htPoster) {
        ctx.globalAlpha = 0.42;
        ctx.fillStyle = htPoster;
        ctx.fillRect(pX, pY, pW, pH);
        ctx.globalAlpha = 1;
      }

      // 居中粗黑斜切分隔墨线
      ctx.strokeStyle = THEME.INK_LINE;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(pX + pW * 0.56, pY);
      ctx.lineTo(pX + pW * 0.44, pY + pH);
      ctx.stroke();
      ctx.restore();
      drawRoundRect(ctx, pX, pY, pW, pH, 3, undefined, THEME.INK_LINE, 2.5);

      const homeCx = pX + 86;
      const awayCx = pX + pW - 86;
      const midCx = pX + pW / 2;
      const homeName = getClubDisplayName(home);
      const awayName = getClubDisplayName(away);

      drawClubCrest(ctx, homeCx, pY + 42, 26, home);
      drawText(ctx, fitText(ctx, homeName, 150, 15.5, true), homeCx + 1.5, pY + 85.5, {
        size: 15.5,
        bold: true,
        align: 'center',
        color: THEME.HARD_SHADOW,
      });
      drawText(ctx, fitText(ctx, homeName, 150, 15.5, true), homeCx, pY + 84, {
        size: 15.5,
        bold: true,
        align: 'center',
        color: THEME.PAPER_CREAM,
      });
      drawText(ctx, t('portal.led.rank_pts_form', { rank: homeRankIdx + 1, pts: homeRow?.points ?? 0, form: home.formation }), homeCx, pY + 108, {
        size: 12.5,
        bold: true,
        align: 'center',
        color: 'rgba(244, 239, 228, 0.92)',
      });

      // 倾斜荧光绿 VS 徽章 + 高对比「我方主场」橡胶印章
      ctx.save();
      ctx.translate(midCx, pY + 48);
      ctx.rotate(-0.12);
      drawRoundRect(ctx, -34 + 3, -22 + 3, 68, 44, 3, THEME.HARD_SHADOW);
      drawRoundRect(ctx, -34, -22, 68, 44, 3, THEME.LIME, THEME.INK_LINE, 2.5);
      ctx.font = `italic 900 26px ${THEME.NUM_FONT_FAMILY}`;
      ctx.fillStyle = THEME.PAPER_INK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('VS', 0, 2);
      ctx.restore();
      drawStamp(ctx, home.isUser ? t('portal.led.our_home') : t('portal.led.our_away'), midCx, pY + 104, home.isUser ? THEME.VERMILION : THEME.PAPER_INK, -5, 0.85);

      drawClubCrest(ctx, awayCx, pY + 42, 26, away);
      drawText(ctx, fitText(ctx, awayName, 150, 15.5, true), awayCx + 1.5, pY + 85.5, {
        size: 15.5,
        bold: true,
        align: 'center',
        color: THEME.HARD_SHADOW,
      });
      drawText(ctx, fitText(ctx, awayName, 150, 15.5, true), awayCx, pY + 84, {
        size: 15.5,
        bold: true,
        align: 'center',
        color: THEME.PAPER_CREAM,
      });
      drawText(ctx, t('portal.led.rank_pts_form', { rank: awayRankIdx + 1, pts: awayRow?.points ?? 0, form: away.formation }), awayCx, pY + 108, {
        size: 12.5,
        bold: true,
        align: 'center',
        color: 'rgba(244, 239, 228, 0.92)',
      });

      // 球探简报条（暖纸副区）
      const oppClub = home.isUser ? away : home;
      const brief = league.getOpponentBriefing(oppClub.id);
      const intel = prep?.matchupIntel;
      drawRoundRect(ctx, pX, pY + 136, pW, 54, 3, THEME.PAPER_WARM, THEME.INK_LINE, 1.8);
      drawBadge(ctx, pX + 10, pY + 143, 82, 22, intel ? t('portal.scout.fam', { n: intel.familiarity }) : t('portal.scout.fam_fb'), THEME.BG_PANEL, THEME.LIME);
      drawText(ctx, fitText(ctx, `${brief.styleName} · ${brief.weakLineLabel}`, pW - 220, 13.5, true), pX + 100, pY + 154, {
        size: 13.5,
        bold: true,
        color: THEME.PAPER_INK,
      });
      const v6PartsC: string[] = [];
      if (intel?.v6DiscountZones?.length) {
        v6PartsC.push(`${intel.v6DiscountZones.map(z => (z === 'ATT' ? t('portal.zone.att') : z === 'MID' ? t('portal.zone.mid') : t('portal.zone.def'))).join('/')} -1TP`);
      }
      if ((intel?.v6BonusStartTp ?? 0) > 0) v6PartsC.push(t('portal.scout.start_tp', { n: intel!.v6BonusStartTp ?? 0 }));
      if (intel?.v6SkillOverclock) v6PartsC.push(t('portal.scout.overclock'));
      const subTip = intel?.boardLocked
        ? intel.spotCorrect
          ? t('portal.scout.hit_ready', { parts: v6PartsC.join(' · ') || t('portal.scout.bonus_ready') })
          : t('portal.scout.locked_normal')
        : brief.counterTip;
      drawText(ctx, fitText(ctx, subTip, pW - 144, 12.5), pX + 10, pY + 176, {
        size: 12.5,
        bold: true,
        color: intel?.spotCorrect ? THEME.VERMILION : THEME.PAPER_MUTED,
      });
      if (intel) {
        const isLocked = !!intel.boardLocked;
        drawButton(ctx, hits, pX + pW - 128, pY + 141, 120, 44, isLocked ? t('portal.scout.btn_view') : t('portal.scout.btn_open_short'), () => {
          league.ensureScoutBoardReady();
          this.scoutNotice = '';
          this.selectedZoneId = null;
          this.selectedScoutUserId = null;
          this.tacticalBoardMode = 'attack';
          this.selectedTacticalUserSlot = null;
          this.activeTacticalMoveAnim = null;
          this.activeTacticalReinforceAnim = null;
          this.scoutEnterElapsed = 0;
          this.scoutModalOpen = true;
          league.markTutorialStep('portal_prep');
        }, { variant: isLocked ? 'gold' : 'ghost', fontSize: 13 });
      }

      // 开球主按钮（触发 140ms 撕票动画后进场）+ 快进按钮
      const triggerKickoff = () => {
        if (this.ticketTearTimer > 0) return;
        SoundEngine.playPackRip();
        this.ticketTearTimer = 0.14;
        this.pendingStartMatch = actions.onStartMatch;
      };
      drawButton(ctx, hits, pX, ticketY + 244, pW - 110, 50, t('portal.classic.kickoff_btn'), triggerKickoff, {
        variant: 'primary',
        fontSize: 15.5,
      });
      drawButton(ctx, hits, pX + pW - 100, ticketY + 244, 100, 50, t('portal.classic.sim_btn'), () => {
        actions.onQuickSim?.();
      }, { variant: 'ghost', fontSize: 13.5 });
    }

    // 左下：赛前整备 + 更衣室（深松石面板，大字 >= 13.5px，按钮 >= 44px）
    drawPrintCard(ctx, LX, 400, LW, 304, { paper: false, topBandColor: THEME.LIME, radius: 3, shadowOffset: 5 });
    if (isSummerWindow) {
      const gkCnt = club.squad.filter(p => p.role === 'GK').length;
      const defCnt = club.squad.filter(p => ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p.role)).length;
      const midCnt = club.squad.filter(p => ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.role)).length;
      const fwdCnt = club.squad.filter(p => ['LW', 'RW', 'ST'].includes(p.role)).length;
      const avgOvr = club.squad.length > 0 ? Math.round(club.squad.reduce((acc, p) => acc + p.ca, 0) / club.squad.length) : 0;

      drawBadge(ctx, LX + 16, 416, 118, 24, t('portal.squad_check_classic'), THEME.BG_DEEP, THEME.BRASS);
      drawText(ctx, t('portal.squad_avg_line', { ovr: avgOvr, form: club.formation, style: tStyleName(club.style) }), LX + 144, 428, {
        size: 13.5,
        bold: true,
        color: THEME.TX1,
      });

      const posBoxes = [
        { label: t('portal.pos.gk'), val: `${gkCnt}`, col: THEME.BRASS },
        { label: t('portal.pos.def'), val: `${defCnt}`, col: THEME.COBALT },
        { label: t('portal.pos.mid'), val: `${midCnt}`, col: THEME.LIME },
        { label: t('portal.pos.fwd'), val: `${fwdCnt}`, col: THEME.VERMILION },
      ];
      posBoxes.forEach((pb, idx) => {
        const bx = LX + 16 + idx * 134;
        drawRoundRect(ctx, bx, 452, 126, 66, 8, THEME.BG_PANEL, THEME.INK_LINE, 2);
        drawText(ctx, pb.label, bx + 63, 470, { size: 12.5, color: THEME.TX2, align: 'center' });
        drawText(ctx, t('portal.pos.count', { n: pb.val }), bx + 63, 496, { size: 18, bold: true, color: pb.col, align: 'center', mono: true });
      });

      drawRoundRect(ctx, LX + 16, 530, LW - 32, 158, 10, THEME.BG_PANEL, THEME.INK_LINE, 2);
      drawOldCoachAvatar(ctx, LX + 28, 542, 96, 134, { radius: 8, showFrame: true });
      const guideX = LX + 138;
      drawText(ctx, t('portal.coach_memo_summer'), guideX, 554, { size: 15, bold: true, color: THEME.BRASS });
      const steps = [
        { ok: true, txt: t('portal.step_summer_1') },
        { ok: club.squad.length >= 26, txt: t('portal.step_summer_2', { n: club.squad.length }) },
        { ok: false, txt: t('portal.step_summer_3') },
      ];
      steps.forEach((stItem, si) => {
        const sy = 588 + si * 32;
        drawBadge(ctx, guideX, sy - 11, 24, 22, stItem.ok ? '✓' : `${si + 1}`, stItem.ok ? THEME.BG_PITCH_ALT : THEME.BG_DEEP, stItem.ok ? THEME.LIME : THEME.TX1);
        drawText(ctx, stItem.txt, guideX + 32, sy, { size: 13.5, color: stItem.ok ? THEME.LIME : THEME.TX1 });
      });
    } else if (prep) {
      const wInfo = WEATHER_INFO[prep.weather];
      drawBadge(ctx, LX + 16, 414, 92, 24, wInfo.label, THEME.BG_PANEL, wInfo.color);
      drawText(ctx, fitText(ctx, wInfo.tip, 320, 13.5), LX + 118, 426, { size: 13.5, color: THEME.TX1 });
      drawText(ctx, t('portal.prep.left', { n: prep.actionsLeft }), LX + LW - 18, 426, {
        size: 13.5,
        bold: true,
        align: 'right',
        color: prep.actionsLeft > 0 ? THEME.LIME : THEME.TX3,
        mono: true,
      });

      const trainBtns: Array<{ kind: PrepTrainingKind; label: string; icon: 'stat_fit' | 'shield' | 'sparkle' | 'sword' }> = [
        { kind: 'physio', label: t('portal.prep.physio'), icon: 'stat_fit' },
        { kind: 'tactical', label: t('portal.prep.tactical'), icon: 'shield' },
        { kind: 'mentor', label: t('portal.prep.mentor'), icon: 'sparkle' },
        { kind: 'sharp', label: t('portal.prep.sharp'), icon: 'sword' },
      ];
      if (st.phase === 'REGULAR_SEASON' && !this.hasModalOpen()) {
        TutorialAnchors.set('portal_prep', { x: LX + 12, y: 444, w: LW - 24, h: 52, prefer: 'top' });
      }
      trainBtns.forEach((tb, bi) => {
        const bx = LX + 16 + bi * 134;
        const done = prep.doneTraining === tb.kind;
        drawButton(ctx, hits, bx, 448, 128, 44, tb.label, () => {
          const res = league.applyPrepTraining(tb.kind);
          if (res.msg) this.prepToast = res.msg;
          if (res.ok) {
            this.prepStampAnim = { kind: tb.kind, elapsed: 0 };
            league.markTutorialStep('portal_prep');
            SoundEngine.playCraftSuccess();
          } else {
            SoundEngine.playWarning();
          }
          actions.onSave?.();
        }, {
          variant: done ? 'lime' : 'ghost',
          disabled: prep.actionsLeft <= 0 && !done,
          fontSize: 13,
          icon: tb.icon,
        });
        if (done) {
          this.drawPrepDoneStamp(ctx, tb.kind, bx + 98, 454, 0.72);
        }
      });

      const talk = prep.playerTalk;
      if (talk) {
        drawRoundRect(ctx, LX + 16, 504, LW - 32, 186, 10, THEME.BG_PANEL, talk.resolved ? THEME.LIME : THEME.BRASS, 2);
        const talkPlayer = club.squad.find(p => p.name === talk.playerName) ?? club.squad[0];
        if (talkPlayer) {
          drawPlayerAvatar(ctx, LX + 28, 516, 56, 68, talkPlayer, club, { radius: 6 });
        }
        const txLeft = talkPlayer ? LX + 96 : LX + 30;
        drawBadge(ctx, txLeft, 516, 52, 22, talk.role, THEME.BG_DEEP, THEME.TX1);
        drawText(ctx, t('portal.talk.hdr', { name: talk.playerName }), txLeft + 60, 527, { size: 14.5, bold: true, color: THEME.BRASS });
        if (talk.resolved) {
          drawText(ctx, t('portal.talk.replied', { label: talk.chosenLabel ?? '' }), txLeft, 562, { size: 14, bold: true, color: THEME.LIME });
          drawWrappedText(ctx, this.prepToast || t('portal.talk.default_note'), LX + 30, 596, LW - 60, 22, {
            size: 13.5,
            color: THEME.TX2,
            maxLines: 3,
          });
        } else {
          drawWrappedText(ctx, talk.prompt, LX + 30, 588, LW - 60, 21, { size: 13.5, color: THEME.TX1, maxLines: 2 });
          drawButton(ctx, hits, LX + 30, 636, 242, 44, talk.optA.label, () => {
            const res = league.resolvePlayerTalk('A');
            if (res.msg) this.prepToast = res.msg;
            if (res.ok) SoundEngine.playRewardChime();
            actions.onSave?.();
          }, { variant: 'primary', fontSize: 13 });
          drawButton(ctx, hits, LX + 284, 636, 242, 44, talk.optB.label, () => {
            const res = league.resolvePlayerTalk('B');
            if (res.msg) this.prepToast = res.msg;
            if (res.ok) SoundEngine.playRewardChime();
            actions.onSave?.();
          }, { variant: 'ghost', fontSize: 13 });
        }
      } else {
        const strainList = club.squad.filter(p => p.strainWarning || (p.injuredRounds ?? 0) > 0 || (p.suspendedRounds ?? 0) > 0);
        drawRoundRect(ctx, LX + 16, 504, LW - 32, 96, 9, THEME.BG_PANEL, THEME.INK_LINE, 1.8);
        drawText(ctx, t('portal.review.title_long'), LX + 30, 524, { size: 14, bold: true, color: '#7DD3FC' });
        const reviewMsg = this.prepToast || prep.nextMatchBuff?.note || st.lastMatchReview || t('portal.review.empty');
        drawWrappedText(ctx, reviewMsg, LX + 30, 548, LW - 60, 21, {
          size: 13.5,
          color: this.prepToast || prep.nextMatchBuff?.note ? THEME.LIME : THEME.TX1,
          maxLines: 2,
        });

        drawRoundRect(ctx, LX + 16, 610, LW - 32, 80, 9, THEME.BG_PANEL, strainList.length > 0 ? THEME.BRASS : THEME.INK_LINE, 1.8);
        drawText(ctx, t('portal.med.title_long'), LX + 30, 628, {
          size: 14,
          bold: true,
          color: strainList.length > 0 ? THEME.BRASS : THEME.LIME,
        });
        drawWrappedText(
          ctx,
          strainList.length > 0
            ? t('portal.med.warn', { list: strainList.slice(0, 3).map(p => `${p.name}(${(p.injuredRounds ?? 0) > 0 ? t('portal.med.inj') : (p.suspendedRounds ?? 0) > 0 ? t('portal.med.sus') : t('portal.med.tired')})`).join(', ') })
            : t('portal.med.ok'),
          LX + 30,
          654,
          LW - 60,
          20,
          { size: 13.5, color: strainList.length > 0 ? '#FDE68A' : THEME.TX2, maxLines: 2 }
        );
      }
    }

    // ==================== 右栏下层：巨型斜体排名暖纸票 + 肉鸽赛季词条大卡 ====================
    const eqSkills = league.getEquippedActiveSkills();
    const presets = league.getTacticalPresets();
    const curPresetIdx = league.getActiveTacticalPresetIdx();
    const rogue = league.getV6SeasonRogue();
    const ast = league.getV6Astrolabe();
    const segCards: Record<V6CheckpointKey, ReturnType<LeagueManager['getV6CheckpointDirectives']>> = {
      s1: league.getV6CheckpointDirectives('s1'),
      s2: league.getV6CheckpointDirectives('s2'),
      s3: league.getV6CheckpointDirectives('s3'),
      s4: league.getV6CheckpointDirectives('s4'),
    };

    const BODY_Y = 218; // 留出顶部 124px（含黄铜夹头 + 备战快捷入口）给融合式战术夹板

    // 1. 巨型斜体排名暖纸票 (y: 218, h: 196)
    const hovLeague = hits.isHovered(RX, BODY_Y, RW, 196);
    drawPrintCard(ctx, RX, BODY_Y, RW, 196, {
      paper: true,
      topBandColor: THEME.BRASS,
      topBandHeight: 28,
      radius: 3,
      shadowOffset: hovLeague ? 6 : 5,
    });
    drawText(ctx, t('portal.classic.standings_hdr', { tier: tierName }), RX + 16, BODY_Y + 14, {
      size: 13.5,
      bold: true,
      color: THEME.PAPER_INK,
    });
    drawButton(ctx, hits, RX + RW - 122, BODY_Y + 38, 108, 44, t('portal.classic.table_btn'), () => actions.onNavigate('league'), {
      variant: 'ghost',
      fontSize: 13.5,
    });

    // 巨型斜体 #N
    ctx.save();
    ctx.font = `italic 900 54px ${THEME.NUM_FONT_FAMILY}`;
    ctx.fillStyle = userRankIdx < 2 ? THEME.VERMILION : THEME.PAPER_INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`#${userRankIdx + 1}`, RX + 22, BODY_Y + 104);
    ctx.restore();

    const rankStatX = RX + 148;
    drawText(
      ctx,
      userRow ? t('portal.classic.pts_wdl', { pts: userRow.points, w: userRow.won, d: userRow.drawn, l: userRow.lost }) : t('portal.classic.pts_pre'),
      rankStatX,
      BODY_Y + 92,
      { size: 19, bold: true, color: THEME.PAPER_INK }
    );
    const gdStr = userRow ? `${userRow.gf - userRow.ga >= 0 ? '+' : ''}${userRow.gf - userRow.ga}` : '0';
    const avgClubOvr = club.squad.length > 0 ? Math.round(club.squad.reduce((a, b) => a + b.ca, 0) / club.squad.length) : 0;
    drawText(
      ctx,
      userRow
        ? t('portal.classic.gd_ovr', { gf: userRow.gf, ga: userRow.ga, gd: gdStr, ovr: avgClubOvr })
        : t('portal.classic.need_fill', { n: club.squad.length }),
      rankStatX,
      BODY_Y + 124,
      { size: 14, bold: true, color: THEME.PAPER_MUTED }
    );
    drawStamp(
      ctx,
      userRankIdx < 2 ? t('portal.classic.zone_promo') : userRankIdx >= standings.length - 2 ? t('portal.classic.zone_releg') : t('portal.classic.zone_mid'),
      RX + RW - 76,
      BODY_Y + 122,
      userRankIdx < 2 ? THEME.VERMILION : THEME.COBALT,
      -8,
      0.90
    );

    // 底部浅虚线分隔 + 俱乐部资金/大名单/剩余轮次速览
    ctx.save();
    ctx.strokeStyle = 'rgba(17, 20, 18, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(RX + 16, BODY_Y + 154);
    ctx.lineTo(RX + RW - 16, BODY_Y + 154);
    ctx.stroke();
    ctx.restore();

    const classicFunds = formatAmount(league.getClubFunds());
    const clubSnapText = isSummerWindow
      ? t('portal.classic.snap_summer', { funds: classicFunds, n: club.squad.length })
      : t('portal.classic.snap_season', { funds: classicFunds, n: club.squad.length, rem: Math.max(0, totalRounds - st.currentRound + 1) });
    drawText(ctx, fitText(ctx, clubSnapText, RW - 236, 13, true), RX + 18, BODY_Y + 175, {
      size: 13,
      bold: true,
      color: THEME.PAPER_MUTED,
    });
    hits.add(RX, BODY_Y, RW - 220, 196, () => actions.onNavigate('league'));

    // 右下角：荣誉陈列馆「精选展台」联动微缩条
    const pinnedAll = league.getPinnedShowcase();
    const pinnedTop3 = pinnedAll.slice(0, 3);
    const stripW = 206;
    const stripH = 32;
    const stripX = RX + RW - stripW - 12;
    const stripY = BODY_Y + 159;
    const stripHov = hits.isHovered(stripX, stripY, stripW, stripH);
    drawRoundRect(ctx, stripX, stripY, stripW, stripH, 5, stripHov ? '#2A1E15' : '#1B140E', stripHov ? THEME.LIME : THEME.BRASS, 1.8);
    if (pinnedTop3.length > 0) {
      pinnedTop3.forEach((pItem, pi) => {
        const res = resolveShowcaseItem(league, pItem);
        const tx = stripX + 6 + pi * 30;
        const ty = stripY + 3;
        drawRoundRect(ctx, tx, ty, 26, 26, 4, res?.isDieCut ? THEME.PAPER_CREAM : '#0C1814', THEME.BRASS, 1.2);
        const img = res ? AssetLoader.get(res.artId) : null;
        if (img && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(tx + 1, ty + 1, 24, 24, 3);
          ctx.clip();
          ctx.drawImage(img, tx + 1, ty + 1, 24, 24);
          ctx.restore();
        } else {
          drawIcon(ctx, 'trophy', tx + 13, ty + 13, 14, THEME.GOLD_LIGHT);
        }
      });
      drawText(ctx, t('portal.classic.showcase_cnt', { n: pinnedAll.length }), stripX + stripW - 8, stripY + 16, {
        size: 12,
        bold: true,
        color: THEME.GOLD_LIGHT,
        align: 'right',
        rawSize: true,
      });
    } else {
      drawIcon(ctx, 'trophy', stripX + 18, stripY + 16, 15, THEME.GOLD_LIGHT);
      drawText(ctx, t('portal.classic.showcase_setup'), stripX + 34, stripY + 16, {
        size: 12,
        bold: true,
        color: THEME.GOLD_LIGHT,
        rawSize: true,
      });
    }
    hits.addTouchTarget(stripX, stripY, stripW, stripH, () => {
      SoundEngine.playClick();
      actions.onNavigate('hof');
    });

    // 2. 右下双面切换卡：《绿茵快报》标题版 ⇄ 赛季故事与 Rogue 词条 (y: 430, h: 274)
    const perkY = 430;
    const perkH = 274;
    const story = st.storyline;
    const syn = computePerkSynergies(club.perks);
    const latestIssue = league.getLatestNewspaperIssue();
    const hasUnreadNews = !!latestIssue?.unread;
    const hovPerks = hits.isHovered(RX, perkY, RW, perkH);
    const isNewsMode = this.rightCardTab === 'news';

    drawPrintCard(ctx, RX, perkY, RW, perkH, {
      paper: isNewsMode,
      topBandColor: isNewsMode ? THEME.INK_LINE : THEME.VIOLET,
      halftone: true,
      radius: 3,
      shadowOffset: hovPerks ? 6 : 5,
    });

    if (isNewsMode && grain) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = grain;
      ctx.fillRect(RX + 4, perkY + 6, RW - 8, perkH - 10);
      ctx.restore();
    }

    drawButton(ctx, hits, RX + 16, perkY + 14, 134, 34, hasUnreadNews ? t('portal.tab.news_classic_unread') : t('portal.tab.news_classic'), () => {
      SoundEngine.playClick();
      this.rightCardTab = 'news';
    }, { active: isNewsMode, variant: isNewsMode ? 'gold' : 'ghost', fontSize: 13 });
    drawButton(ctx, hits, RX + 158, perkY + 14, 152, 34, t('portal.tab.perks', { n: club.perks.length }), () => {
      SoundEngine.playClick();
      this.rightCardTab = 'perks';
    }, { active: !isNewsMode, variant: !isNewsMode ? 'primary' : 'ghost', fontSize: 13 });

    drawButton(ctx, hits, RX + RW - 142, perkY + 14, 126, 34, isNewsMode ? t('portal.btn_expand_paper') : t('portal.btn_view_all'), () => {
      SoundEngine.playClick();
      if (isNewsMode) {
        this.openNewspaperModal(league);
      } else {
        this.perksModalOpen = true;
      }
    }, { variant: 'ghost', fontSize: 13 });

    if (isNewsMode) {
      // 双排报纸报头横线
      ctx.strokeStyle = 'rgba(26, 25, 23, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(RX + 18, perkY + 56);
      ctx.lineTo(RX + RW - 18, perkY + 56);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(26, 25, 23, 0.32)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(RX + 18, perkY + 60);
      ctx.lineTo(RX + RW - 18, perkY + 60);
      ctx.stroke();

      const thumbX = RX + 18;
      const thumbY = perkY + 84;
      const thumbW = 152;
      const thumbH = 92;
      this.drawNewsprintPhoto(
        ctx,
        latestIssue?.lead.category ?? 'match',
        latestIssue ? latestIssue.season * 31 + latestIssue.round * 7 : 101,
        thumbX,
        thumbY,
        thumbW,
        thumbH
      );

      if (latestIssue) {
        drawText(ctx, t('portal.news.issue_hdr', { s: latestIssue.season, r: latestIssue.round }), RX + 18, perkY + 72, {
          size: 11.5,
          bold: true,
          color: THEME.PAPER_MUTED,
          mono: true,
        });
        drawText(ctx, t('portal.news.spread_tag'), RX + RW - 18, perkY + 72, {
          size: 11,
          bold: true,
          color: THEME.PAPER_MUTED,
          align: 'right',
        });
        drawWrappedText(ctx, latestIssue.lead.headline, thumbX + thumbW + 14, thumbY + 12, RW - thumbW - 50, 21, {
          size: 15.5,
          bold: true,
          color: latestIssue.lead.category === 'poach' ? THEME.VERMILION : THEME.PAPER_INK,
          maxLines: 2,
        });
        drawWrappedText(ctx, latestIssue.lead.summary, thumbX + thumbW + 14, thumbY + 58, RW - thumbW - 50, 17, {
          size: 12,
          color: '#6B5838',
          maxLines: 2,
        });
        latestIssue.briefs.slice(0, 2).forEach((br, bi) => {
          const by = perkY + 186 + bi * 28;
          drawRoundRect(ctx, RX + 18, by, RW - 36, 23, 3, 'rgba(30, 41, 59, 0.06)');
          drawText(ctx, fitText(ctx, `▪ ${br.headline}`, RW - 52, 12.5, false, true), RX + 26, by + 11.5, {
            size: 12.5,
            bold: true,
            color: THEME.PAPER_INK,
          });
        });
      } else {
        drawText(ctx, t('portal.news.preparing_hdr'), RX + 18, perkY + 72, {
          size: 11.5,
          bold: true,
          color: THEME.PAPER_MUTED,
          mono: true,
        });
        drawText(ctx, t('portal.news.first_issue_prep'), thumbX + thumbW + 14, thumbY + 20, {
          size: 16,
          bold: true,
          color: THEME.PAPER_INK,
        });
        drawWrappedText(ctx, t('portal.news.first_desc'), thumbX + thumbW + 14, thumbY + 46, RW - thumbW - 50, 18, {
          size: 12.5,
          color: THEME.PAPER_MUTED,
          maxLines: 3,
        });
      }

      hits.add(RX, perkY + 54, RW, perkH - 54, () => {
        SoundEngine.playClick();
        this.openNewspaperModal(league);
      });
    } else if (club.perks.length > 0) {
      if (club.perks.length <= 2) {
        club.perks.slice(0, 2).forEach((pk, idx) => {
          const bx = RX + 18 + idx * 278;
          const by = perkY + 68;
          drawRoundRect(ctx, bx, by, 266, 154, 3, THEME.BG_PANEL, THEME.INK_LINE, 2);
          const pkImg = AssetLoader.get(getPerkAssetId(pk.category));
          if (pkImg && typeof ctx.drawImage === 'function') {
            ctx.save();
            ctx.translate(bx + 236, by + 30);
            ctx.rotate((idx % 2 === 0 ? -3 : 3) * Math.PI / 180);
            ctx.drawImage(pkImg, -22, -22, 44, 44);
            ctx.restore();
          }
          drawText(ctx, fitText(ctx, pk.name, pkImg ? 192 : 240, 15.5, true), bx + 14, by + 26, {
            size: 15.5,
            bold: true,
            color: THEME.LIME,
          });
          drawWrappedText(ctx, pk.description, bx + 14, by + 56, 238, 22, {
            size: 13.5,
            color: THEME.TX1,
            maxLines: 4,
          });
        });
      } else {
        club.perks.slice(0, 4).forEach((pk, idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const bx = RX + 18 + col * 278;
          const by = perkY + 68 + row * 82;
          drawRoundRect(ctx, bx, by, 266, 74, 3, THEME.BG_PANEL, THEME.INK_LINE, 2);
          const pkImg = AssetLoader.get(getPerkAssetId(pk.category));
          if (pkImg && typeof ctx.drawImage === 'function') {
            ctx.save();
            ctx.translate(bx + 26, by + 37);
            ctx.rotate((idx % 2 === 0 ? -2.5 : 2.5) * Math.PI / 180);
            ctx.drawImage(pkImg, -19, -19, 38, 38);
            ctx.restore();
          }
          const txOff = pkImg ? 52 : 12;
          drawText(ctx, fitText(ctx, pk.name, 254 - txOff, 14.5, true), bx + txOff, by + 20, {
            size: 14.5,
            bold: true,
            color: THEME.LIME,
          });
          drawWrappedText(ctx, pk.description, bx + txOff, by + 40, 254 - txOff, 17, {
            size: 12.5,
            color: THEME.TX1,
            maxLines: 2,
          });
        });
      }
      const perkFooterLeft = syn.synergies[0]
        ? t('portal.perks.syn_active', { syn: syn.synergies[0] })
        : story
          ? t('portal.perks.story', { title: story.title })
          : t('portal.perks.syn_hint');
      const maxRelicSlots = getV6TierCaps(league.getBestTierReached()).maxRelics;
      const miniRelics = rogue.seasonRelics.slice(0, 4);
      const relicStripW = miniRelics.length * 26;
      drawText(ctx, fitText(ctx, perkFooterLeft, RW - 150 - relicStripW, 13.5, true), RX + 20, perkY + perkH - 24, {
        size: 13.5,
        bold: true,
        color: syn.synergies[0] ? THEME.LIME : THEME.BRASS,
      });
      miniRelics.forEach((rId, rIdx) => {
        const rArt = getRelicAssetId(rId);
        const rImg = rArt ? AssetLoader.get(rArt) : null;
        if (rImg && typeof ctx.drawImage === 'function') {
          ctx.drawImage(rImg, RX + RW - 108 - (miniRelics.length - rIdx) * 26, perkY + perkH - 37, 24, 24);
        }
      });
      drawText(ctx, t('portal.perks.relics', { cur: rogue.seasonRelics.length, max: maxRelicSlots }), RX + RW - 20, perkY + perkH - 24, {
        size: 13.5,
        bold: true,
        color: '#7DD3FC',
        align: 'right',
        mono: true,
      });
    } else {
      const maxRelicSlots = getV6TierCaps(league.getBestTierReached()).maxRelics;
      drawRoundRect(ctx, RX + 18, perkY + 68, RW - 36, 176, 3, THEME.BG_PANEL, THEME.INK_LINE, 2);
      const emptyPerkImg = AssetLoader.get('pack_perk');
      if (emptyPerkImg && typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.translate(RX + RW - 68, perkY + 122);
        ctx.rotate(4 * Math.PI / 180);
        ctx.drawImage(emptyPerkImg, -36, -36, 72, 72);
        ctx.restore();
      }
      drawText(ctx, story ? t('portal.perks.cur_story', { title: story.title }) : t('portal.perks.none'), RX + 32, perkY + 100, {
        size: 16,
        bold: true,
        color: THEME.LIME,
      });
      drawWrappedText(
        ctx,
        t('portal.perks.hint_long'),
        RX + 32,
        perkY + 130,
        RW - 144,
        23,
        { size: 13.5, color: THEME.TX2, maxLines: 3 }
      );
      drawText(ctx, t('portal.perks.cur_relics', { cur: rogue.seasonRelics.length, max: maxRelicSlots }), RX + 32, perkY + 216, {
        size: 13.5,
        bold: true,
        color: '#7DD3FC',
        mono: true,
      });
      rogue.seasonRelics.slice(0, 5).forEach((rId, rIdx) => {
        const rArt = getRelicAssetId(rId);
        const rImg = rArt ? AssetLoader.get(rArt) : null;
        if (rImg && typeof ctx.drawImage === 'function') {
          ctx.drawImage(rImg, RX + 184 + rIdx * 36, perkY + 198, 32, 32);
        }
      });
    }
    if (!isNewsMode) {
      hits.add(RX, perkY + 54, RW, perkH - 54, () => {
        SoundEngine.playClick();
        this.perksModalOpen = true;
      });
    }

    // ==================== 右栏顶部：融合备战通道的主教练战术夹板抽屉（收起 124px，展开 442px） ====================
    this.renderClipboardDrawer(ctx, hits, RX, 80, RW, league, eqSkills, segCards, ast.useUniversalPool, presets, curPresetIdx, rogue, actions);

    if (this.newspaperModalOpen) {
      this.renderNewspaperModal(ctx, hits, league, actions);
    } else if (this.perksModalOpen) {
      this.renderPerksModal(ctx, hits, league);
    } else if (this.scoutModalOpen && prep?.matchupIntel) {
      this.renderScoutModal(ctx, hits, league, prep.matchupIntel, prep.actionsLeft, actions);
    }
  }

  private renderClipboardDrawer(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    x: number,
    y: number,
    w: number,
    league: LeagueManager,
    eqSkills: ReturnType<LeagueManager['getEquippedActiveSkills']>,
    segCards: Record<V6CheckpointKey, ReturnType<LeagueManager['getV6CheckpointDirectives']>>,
    useUniversalPool: boolean,
    presets: ReturnType<LeagueManager['getTacticalPresets']>,
    curPresetIdx: number,
    rogue: ReturnType<LeagueManager['getV6SeasonRogue']>,
    actions: {
      onNavigate: (tab: NavRailTab) => void;
      onSave?: () => void;
    }
  ): void {
    const club = league.getUserClub();
    const animP = this.clipboardOpen ? easeOutBack(this.clipboardAnim) : easeOutCubic(this.clipboardAnim);
    const expanded = this.clipboardAnim > 0.02;

    if (expanded) {
      // 底层暗幕遮罩（点击抽屉外空白处平滑收起）
      ctx.save();
      ctx.fillStyle = `rgba(10, 26, 20, ${(0.55 * this.clipboardAnim).toFixed(2)})`;
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
      ctx.restore();
      hits.clear();
      hits.add(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h, () => {
        this.clipboardOpen = false;
        SoundEngine.playClick();
      });
    }

    const collapsedH = 124;
    const expandedH = 528;
    const curH = Math.round(collapsedH + (expandedH - collapsedH) * Math.max(0, animP));

    // 抽屉本体（深松石战术夹板 + 顶部黄铜金属夹头铆钉）
    drawPrintCard(ctx, x, y, w, curH, { paper: false, topBandColor: THEME.BRASS, radius: 3, shadowOffset: 6 });

    // 黄铜金属夹头横条 + 两侧铆钉
    drawRoundRect(ctx, x + w / 2 - 74, y - 6, 148, 16, 2, THEME.BRASS, THEME.INK_LINE, 2);
    ctx.fillStyle = THEME.INK_LINE;
    ctx.beginPath();
    ctx.arc(x + w / 2 - 58, y + 2, 2.2, 0, Math.PI * 2);
    ctx.arc(x + w / 2 + 58, y + 2, 2.2, 0, Math.PI * 2);
    ctx.fill();

    const presetText = curPresetIdx >= 0 ? t('portal.clip.preset_n', { n: curPresetIdx + 1 }) : t('portal.preset_custom');
    const totalDirs = segCards.s1.length + segCards.s2.length + segCards.s3.length + segCards.s4.length;
    const dirSummary = useUniversalPool ? t('portal.clip.dir_uni', { n: segCards.s1.length }) : t('portal.clip.dir_seg', { n: totalDirs });
    const summaryText = t('portal.clip.summary', { form: club.formation, style: tStyleName(club.style), sk: eqSkills.length, dirs: dirSummary, preset: presetText });

    // 夹板抬头左侧：当前流派视觉徽章（收起态也能一眼识别战术风格）
    const styleArt = AssetLoader.get(STYLE_ICON_ART[club.style]);
    let sumLeft = x + 18;
    if (styleArt && typeof ctx.drawImage === 'function') {
      ctx.save();
      drawRoundRect(ctx, x + 14, y + 18, 34, 34, 6, THEME.BG_DEEP, THEME.BRASS, 1.6);
      ctx.beginPath();
      ctx.roundRect(x + 16, y + 20, 30, 30, 4);
      ctx.clip();
      ctx.drawImage(styleArt, x + 16, y + 20, 30, 30);
      ctx.restore();
      sumLeft = x + 56;
    }

    // 收起态在展开按钮左侧露出至多 3 枚已装备圣物迷你贴纸
    const headerRelics = !expanded ? rogue.seasonRelics.slice(0, 3) : [];
    const relicPreviewW = headerRelics.length > 0 ? headerRelics.length * 30 + 8 : 0;
    const sumMaxW = Math.max(160, w - (sumLeft - x) - 154 - relicPreviewW);
    drawText(ctx, fitText(ctx, summaryText, sumMaxW, 14, true), sumLeft, y + 35, {
      size: 14,
      bold: true,
      color: THEME.TX1,
    });
    headerRelics.forEach((rId, rIdx) => {
      const rArt = getRelicAssetId(rId);
      const rImg = rArt ? AssetLoader.get(rArt) : null;
      if (rImg && typeof ctx.drawImage === 'function') {
        const rxIcon = x + w - 152 - (headerRelics.length - rIdx) * 30;
        ctx.save();
        ctx.translate(rxIcon + 14, y + 35);
        ctx.rotate((rIdx % 2 === 0 ? -3 : 3) * Math.PI / 180);
        ctx.drawImage(rImg, -14, -14, 28, 28);
        ctx.restore();
      }
    });

    drawButton(ctx, hits, x + w - 144, y + 12, 128, 44, this.clipboardOpen ? t('portal.clip.close') : t('portal.clip.open'), () => {
      this.clipboardOpen = !this.clipboardOpen;
      SoundEngine.playClick();
    }, { variant: this.clipboardOpen ? 'lime' : 'gold', fontSize: 13.5 });

    // 整条摘要行触发热区 >=44px
    hits.addTouchTarget(x, y, w - 150, 60, () => {
      this.clipboardOpen = !this.clipboardOpen;
      SoundEngine.playClick();
    });

    // 顶部摘要与下方区域细分隔线
    ctx.strokeStyle = 'rgba(244, 239, 228, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 16, y + 63);
    ctx.lineTo(x + w - 16, y + 63);
    ctx.stroke();

    if (expanded && this.clipboardAnim >= 0.25) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 4, y + 65, w - 8, Math.max(0, curH - 125));
      ctx.clip();
      ctx.globalAlpha = Math.min(1, (this.clipboardAnim - 0.2) / 0.6);

      // 1. 预案 1 / 2 / 3 / 4 物理拨片（>=44×44）
      drawText(ctx, t('portal.clip.preset_hdr'), x + 18, y + 88, { size: 13.5, bold: true, color: THEME.BRASS });
      for (let pi = 0; pi < 4; pi++) {
        const pData = presets[pi];
        const activeP = pi === curPresetIdx;
        const pbx = x + 150 + pi * 106;
        drawButton(ctx, hits, pbx, y + 70, 98, 44, t('portal.clip.preset_btn', { n: pi + 1 }), () => {
          if (!pData) {
            this.clipboardOpen = false;
            actions.onNavigate('tactics');
            return;
          }
          const res = league.applyTacticalPreset(pi);
          if (res.ok && res.preset) {
            SoundEngine.playClick();
            this.prepToast = t('portal.clip.toast_preset', { n: pi + 1, form: res.preset.formation, style: tStyleName(res.preset.style) });
            actions.onSave?.();
          }
        }, { variant: activeP ? 'lime' : 'ghost', fontSize: 13.5 });
      }

      // 2. 四段临场指令（赛段切换页签 + 当前赛段的 4 张暖纸便签）
      drawText(ctx, t('portal.clip.dirs_hdr'), x + 18, y + 132, { size: 13.5, bold: true, color: THEME.TX1 });
      drawText(
        ctx,
        useUniversalPool ? t('portal.clip.dirs_uni_tag') : t('portal.clip.dirs_seg_tag', { n: totalDirs }),
        x + w - 18,
        y + 132,
        {
          size: 12.5,
          bold: true,
          color: useUniversalPool ? THEME.BRASS : THEME.LIME,
          align: 'right',
          mono: true,
        }
      );

      const segMeta: Array<{ key: V6CheckpointKey; label: string }> = [
        { key: 's1', label: "0'-20'" },
        { key: 's2', label: "21'-45'" },
        { key: 's3', label: "46'-70'" },
        { key: 's4', label: "71'-90'" },
      ];
      const tabW = 132;
      segMeta.forEach((seg, si) => {
        const tabX = x + 16 + si * (tabW + 8);
        const isSegAct = this.clipboardSeg === seg.key;
        drawButton(
          ctx,
          hits,
          tabX,
          y + 146,
          tabW,
          34,
          `${seg.label} (${segCards[seg.key].length}/4)`,
          () => {
            this.clipboardSeg = seg.key;
            SoundEngine.playClick();
          },
          { variant: isSegAct ? 'lime' : 'ghost', fontSize: 12.5 }
        );
      });

      const activeSegCards = segCards[this.clipboardSeg];
      const cw = Math.floor((w - 52) / 4);
      for (let ci = 0; ci < 4; ci++) {
        const cx = x + 16 + ci * (cw + 6);
        const cy = y + 188;
        const entry = activeSegCards[ci];
        renderDirectiveCardSlot(ctx, hits, {
          x: cx,
          y: cy,
          w: cw,
          h: 92,
          slotIndex: ci,
          variant: 'portal_clip',
          compiled: entry,
          emptyTitle: t('portal.clip.slot_empty', { n: ci + 1 }),
        });
      }

      // 3. F1–F4 主动绝技（接入 16 张绝技模切贴纸）
      drawText(ctx, t('portal.clip.skills_hdr', { n: eqSkills.length }), x + 18, y + 300, {
        size: 13.5,
        bold: true,
        color: '#7DD3FC',
      });
      for (let si = 0; si < 4; si++) {
        const sx = x + 16 + si * (cw + 6);
        const sy = y + 314;
        const sk = eqSkills[si];
        renderSkillSlot(ctx, hits, {
          x: sx,
          y: sy,
          w: cw,
          h: 46,
          slotIndex: si,
          variant: 'portal_clip',
          equippedSkill: sk,
          skillId: sk?.id,
          emptyLabel: t('portal.clip.skill_empty', { n: si + 1 }),
        });
      }

      // 4. 本季战术传承 5 槽展示架（接入 8 张传承模切贴纸，支持悬停/点击查看效果）
      const relicY = y + 378;
      const maxRelicSlots = getV6TierCaps(league.getBestTierReached()).maxRelics;
      const relics = rogue.seasonRelics.slice(0, 5);
      let activeRelicId: V6RelicId | null = this.selectedRelicId && relics.includes(this.selectedRelicId) ? this.selectedRelicId : null;
      drawText(ctx, t('portal.clip.relics_hdr', { cur: relics.length, max: maxRelicSlots }), x + 18, relicY, {
        size: 13.5,
        bold: true,
        color: THEME.BRASS,
      });
      const slotGap = 8;
      const slotW = Math.floor((w - 32 - slotGap * 4) / 5);
      for (let ri = 0; ri < 5; ri++) {
        const rxSlot = x + 16 + ri * (slotW + slotGap);
        const rySlot = relicY + 12;
        const rId = relics[ri];
        const hovered = hits.isHovered(rxSlot, rySlot, slotW, 48);
        if (hovered && rId) activeRelicId = rId;
        renderRelicSlot(ctx, hits, {
          x: rxSlot,
          y: rySlot,
          w: slotW,
          h: 48,
          slotIndex: ri,
          variant: 'portal_clip',
          relicId: rId,
          level: rId ? getRelicLevel(rogue, rId) : 1,
          isLocked: ri >= maxRelicSlots,
          onClick: rId
            ? () => {
                this.selectedRelicId = this.selectedRelicId === rId ? null : rId;
                SoundEngine.playClick();
              }
            : undefined,
        });
      }
      const shownRelicId = activeRelicId ?? relics[0] ?? null;
      const shownRelic = shownRelicId ? V6_RELICS[shownRelicId] : null;
      const shownLv = shownRelicId ? getRelicLevel(rogue, shownRelicId) : 1;
      const tipText = shownRelic && shownRelicId
        ? `[${shownRelic.name} Lv.${shownLv}] ${getRelicDescAtLevel(shownRelicId, shownLv)}`
        : t('portal.clip.relic_tip', { max: maxRelicSlots });
      drawText(ctx, fitText(ctx, tipText, w - 36, 12), x + 18, relicY + 74, {
        size: 12,
        color: shownRelic ? THEME.LIME : THEME.TX3,
      });

      ctx.restore();
    }

    // 融合备战通道（收起态与展开态统一贴附夹板底部，零重复直达 4 大备战页）
    const btnY = y + curH - 54;
    if (expanded) {
      ctx.strokeStyle = 'rgba(244, 239, 228, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 16, btnY - 8);
      ctx.lineTo(x + w - 16, btnY - 8);
      ctx.stroke();
    }

    const quickNavs: Array<{ label: string; tab: NavRailTab; variant: 'gold' | 'ghost' }> = [
      { label: t('portal.clip.nav_tactics'), tab: 'tactics', variant: 'gold' },
      { label: t('portal.clip.nav_cards'), tab: 'cards', variant: 'ghost' },
      { label: t('portal.clip.nav_transfer'), tab: 'transfer_hub', variant: 'ghost' },
      { label: t('portal.clip.nav_meta'), tab: 'meta', variant: 'ghost' },
    ];
    quickNavs.forEach((qn, qi) => {
      const bw = 132;
      drawButton(ctx, hits, x + 16 + qi * (bw + 8), btnY, bw, 44, qn.label, () => {
        this.clipboardOpen = false;
        actions.onNavigate(qn.tab);
      }, { variant: qn.variant, fontSize: 13.5 });
    });
  }

  private renderPerksModal(ctx: CanvasRenderingContext2D, hits: HitRegistry, league: LeagueManager): void {
    const st = league.getState();
    const club = league.getUserClub();
    const story = st.storyline;
    const syn = computePerkSynergies(club.perks);
    const rogue = league.getV6SeasonRogue();
    const relics = rogue.seasonRelics.slice(0, 5);

    ctx.fillStyle = 'rgba(10, 26, 20, 0.86)';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    hits.clear();

    const mx = 164;
    const my = 56;
    const mw = 952;
    const mh = 608;
    drawPrintCard(ctx, mx, my, mw, mh, { paper: false, topBandColor: THEME.BRASS, radius: 10, shadowOffset: 6 });

    drawIcon(ctx, 'sparkle', mx + 26, my + 32, 16, THEME.BRASS);
    drawText(ctx, t('portal.modal.perks_title', { n: club.perks.length }), mx + 48, my + 32, {
      size: 18,
      bold: true,
      color: THEME.BRASS,
    });
    if (story) {
      drawBadge(ctx, mx + 520, my + 20, 126, 24, story.title, THEME.BG_PANEL, '#C4B5FD');
    }
    drawButton(ctx, hits, mx + mw - 104, my + 14, 84, 44, t('common.close'), () => {
      this.perksModalOpen = false;
    }, { variant: 'ghost', fontSize: 14, icon: 'close' });

    // 顶部：本季战术传承陈列架 (X/5)
    const shelfY = my + 68;
    drawText(ctx, t('portal.modal.relics_shelf', { n: relics.length }), mx + 26, shelfY + 8, {
      size: 14.5,
      bold: true,
      color: THEME.BRASS,
    });
    const rGap = 10;
    const rW = Math.floor((mw - 52 - rGap * 4) / 5);
    for (let ri = 0; ri < 5; ri++) {
      const rxS = mx + 26 + ri * (rW + rGap);
      const ryS = shelfY + 24;
      const rId = relics[ri];
      const rDef = rId ? V6_RELICS[rId] : null;
      if (rDef && rId) {
        const rLv = getRelicLevel(rogue, rId);
        const rarCol = rDef.rarity === 'mythic' ? THEME.VERMILION : rDef.rarity === 'gold' ? THEME.BRASS : THEME.VIOLET;
        const rarLabel = rDef.rarity === 'mythic' ? t('portal.clip.rar_mythic') : rDef.rarity === 'gold' ? t('portal.clip.rar_gold') : t('portal.clip.rar_epic');
        drawPrintCard(ctx, rxS, ryS, rW, 124, { paper: true, topBandColor: rarCol, topBandHeight: 5, radius: 6, shadowOffset: 3, strokeColor: THEME.INK_LINE, lineWidth: 2 });
        drawBadge(ctx, rxS + 8, ryS + 10, 44, 20, rarLabel, rarCol, rDef.rarity === 'gold' ? THEME.PAPER_INK : THEME.PAPER_CREAM);
        drawBadge(ctx, rxS + 56, ryS + 10, 44, 20, `Lv.${rLv}`, THEME.BG_DEEP, THEME.GOLD_LIGHT);
        const rArtId = getRelicAssetId(rId);
        const rImg = rArtId ? AssetLoader.get(rArtId) : null;
        if (rImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.translate(rxS + rW - 28, ryS + 32);
          ctx.rotate((ri % 2 === 0 ? -2 : 2) * Math.PI / 180);
          ctx.drawImage(rImg, -22, -22, 44, 44);
          ctx.restore();
        }
        drawText(ctx, fitText(ctx, rDef.name, rW - 60, 13.5, true), rxS + 8, ryS + 44, {
          size: 13.5,
          bold: true,
          color: THEME.PAPER_INK,
        });
        drawWrappedText(ctx, getRelicDescAtLevel(rId, rLv), rxS + 8, ryS + 60, rW - 16, 17, {
          size: 12,
          color: THEME.PAPER_MUTED,
          maxLines: 3,
        });
      } else {
        ctx.save();
        drawRoundRect(ctx, rxS, ryS, rW, 124, 6, THEME.BG_PANEL);
        ctx.strokeStyle = 'rgba(154, 176, 163, 0.35)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(rxS + 2, ryS + 2, rW - 4, 120);
        ctx.restore();
        drawText(ctx, t('portal.modal.relic_slot', { n: ri + 1 }), rxS + rW / 2, ryS + 52, { size: 13, bold: true, color: THEME.TX3, align: 'center' });
        drawText(ctx, t('portal.modal.relic_wait'), rxS + rW / 2, ryS + 74, { size: 12, color: THEME.TX3, align: 'center' });
      }
    }

    const perkTop = shelfY + 166;
    drawText(
      ctx,
      syn.synergies.length > 0 ? t('portal.modal.syn_active', { syn: syn.synergies.join(' · ') }) : t('portal.modal.syn_hint'),
      mx + 26,
      perkTop,
      { size: 14, bold: true, color: syn.synergies.length > 0 ? THEME.LIME : THEME.TX2 }
    );

    if (club.perks.length === 0) {
      drawRoundRect(ctx, mx + 26, perkTop + 20, mw - 52, 330, 8, THEME.BG_PANEL, THEME.INK_LINE, 2);
      drawText(ctx, t('portal.modal.no_perks'), mx + mw / 2, perkTop + 150, {
        size: 18,
        bold: true,
        color: THEME.TX1,
        align: 'center',
      });
      drawWrappedText(
        ctx,
        t('portal.modal.no_perks_desc'),
        mx + 140,
        perkTop + 186,
        mw - 280,
        24,
        { size: 14.5, color: THEME.TX2, maxLines: 3 }
      );
    } else {
      const pkW = Math.floor((mw - 52 - 24) / 3);
      club.perks.slice(0, 6).forEach((pk, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const px = mx + 26 + col * (pkW + 12);
        const py = perkTop + 20 + row * 168;
        drawPrintCard(ctx, px, py, pkW, 156, { paper: true, topBandColor: THEME.BRASS, radius: 6, shadowOffset: 4 });
        const pkImg = AssetLoader.get(getPerkAssetId(pk.category));
        if (pkImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.translate(px + pkW - 30, py + 32);
          ctx.rotate((idx % 2 === 0 ? -3 : 3) * Math.PI / 180);
          ctx.drawImage(pkImg, -22, -22, 44, 44);
          ctx.restore();
        }
        drawText(ctx, fitText(ctx, pk.name, pkImg ? pkW - 72 : pkW - 28, 15, true), px + 14, py + 26, {
          size: 15,
          bold: true,
          color: THEME.VERMILION,
        });
        drawWrappedText(ctx, pk.description, px + 14, py + 52, pkW - 28, 20, {
          size: 13,
          color: THEME.PAPER_INK,
          maxLines: 5,
        });
      });
    }
  }

  private spawnScoutDust(x: number, y: number, color: string = THEME.PAPER_CREAM): void {
    this.scoutDustPuffs.push({ x, y, timer: 0.38, maxTimer: 0.38, color });
  }

  private drawChalkArrow(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    opts: { dashed?: boolean; pulse?: number; badgeText?: string; badgeBg?: string } = {}
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const sx = x1 + ux * 14;
    const sy = y1 - 62;
    const ex = x2 - ux * 14;
    const ey = y2 + 78;
    const midX = (sx + ex) * 0.5;
    const midY = (sy + ey) * 0.5;
    const bend = Math.max(-44, Math.min(44, -dx * 0.14));
    const cpx = midX + bend * 0.35;
    const cpy = midY - Math.abs(dx) * 0.08;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 粉笔外缘微粉感底层
    ctx.strokeStyle = color;
    ctx.globalAlpha = opts.dashed ? 0.22 : 0.28;
    ctx.lineWidth = opts.dashed ? 7 : 8.5;
    if (opts.dashed) ctx.setLineDash([10, 7]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cpx, cpy, ex, ey);
    ctx.stroke();

    // 粉笔实心主线
    ctx.globalAlpha = opts.dashed ? 0.85 : 0.96;
    ctx.lineWidth = opts.dashed ? 3.2 : 4.0;
    if (opts.dashed) {
      ctx.setLineDash([10, 7]);
      ctx.lineDashOffset = -(this.animTime * 36);
    } else {
      ctx.setLineDash([]);
    }
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cpx, cpy, ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);

    // 手绘粗粉笔箭头
    const ang = Math.atan2(ey - cpy, ex - cpx);
    const headLen = 15;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ex + Math.cos(ang) * 4, ey + Math.sin(ang) * 4);
    ctx.lineTo(ex - Math.cos(ang - 0.52) * headLen, ey - Math.sin(ang - 0.52) * headLen);
    ctx.lineTo(ex - Math.cos(ang + 0.52) * headLen, ey - Math.sin(ang + 0.52) * headLen);
    ctx.closePath();
    ctx.fill();

    // 中点粉笔判定胶囊
    if (opts.badgeText) {
      const bx = 0.25 * sx + 0.5 * cpx + 0.25 * ex;
      const by = 0.25 * sy + 0.5 * cpy + 0.25 * ey;
      const bw = Math.max(96, Math.min(148, opts.badgeText.length * 13 + 22));
      drawRoundRect(ctx, bx - bw / 2 + 2, by - 12 + 2, bw, 24, 12, 'rgba(6, 14, 11, 0.55)');
      drawRoundRect(ctx, bx - bw / 2, by - 12, bw, 24, 12, opts.badgeBg ?? '#0E1F18', color, 1.8);
      drawText(ctx, opts.badgeText, bx, by, {
        size: 11.5,
        bold: true,
        color,
        align: 'center',
        rawSize: true,
      });
    }
    ctx.restore();
  }

  private drawTacticalFootball(ctx: CanvasRenderingContext2D, x: number, y: number, r = 6.5): void {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 9, 7, 0.55)';
    ctx.beginPath();
    ctx.arc(x + 2, y + 2.5, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FAF6EC';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = THEME.INK_LINE;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = THEME.INK_LINE;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawTacticalPitchPiece(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    opts: {
      isUser: boolean;
      shirtNumber: number;
      role: string;
      name: string;
      selected?: boolean;
      hovered?: boolean;
      hit?: boolean;
      missed?: boolean;
      reinforced?: boolean;
      lowFitnessWarn?: boolean;
      hintRole?: boolean;
      hintExact?: boolean;
      lifted?: boolean;
      scale?: number;
      alpha?: number;
    }
  ): void {
    const r = 16;
    const sc = opts.scale ?? 1;
    ctx.save();
    ctx.globalAlpha = opts.alpha ?? 1;
    ctx.translate(x, y);
    ctx.scale(sc, sc);

    // 精准锁定准星（分析室 Lv.5+）或 位置提示脉冲环（Lv.3-4）
    if (opts.hintExact) {
      const pulse = r + 7 + Math.sin(this.animTime * 6.5) * 2.2;
      ctx.strokeStyle = THEME.VERMILION;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = THEME.LIME;
      ctx.lineWidth = 1.8;
      const arm = pulse + 4;
      ctx.beginPath();
      ctx.moveTo(-arm, 0); ctx.lineTo(-r - 2, 0);
      ctx.moveTo(r + 2, 0); ctx.lineTo(arm, 0);
      ctx.moveTo(0, -arm); ctx.lineTo(0, -r - 2);
      ctx.moveTo(0, r + 2); ctx.lineTo(0, arm);
      ctx.stroke();
    } else if (opts.hintRole) {
      const pulse = r + 6 + Math.sin(this.animTime * 4.8) * 1.8;
      ctx.strokeStyle = THEME.BRASS;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 已加固 / 选中 / 悬停 / 已命中环
    if (opts.reinforced) {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
      ctx.stroke();
    } else if (opts.selected) {
      const pr = r + 6 + Math.sin(this.animTime * 6.2) * 1.8;
      ctx.strokeStyle = THEME.LIME;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, pr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (opts.hit) {
      ctx.strokeStyle = THEME.LIME;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r + 4.5, 0, Math.PI * 2);
      ctx.stroke();
    } else if (opts.hovered) {
      ctx.strokeStyle = opts.isUser ? '#38BDF8' : THEME.LIME;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 磁铁硬投影
    const shOff = opts.lifted ? 5 : 2.5;
    ctx.fillStyle = 'rgba(4, 9, 7, 0.58)';
    ctx.beginPath();
    ctx.arc(shOff, shOff + 0.5, r, 0, Math.PI * 2);
    ctx.fill();

    // 立体陶瓷磁扣底图或矢量兜底
    const magAsset = opts.isUser
      ? 'scout_magnet_user_red'
      : opts.hit
        ? 'scout_magnet_opp_gold'
        : opts.missed
          ? 'scout_magnet_opp_smoke'
          : 'scout_magnet_opp_blue';
    const magImg = AssetLoader.get(magAsset);
    if (magImg && typeof ctx.drawImage === 'function') {
      const drawR = r + 2.5;
      ctx.drawImage(magImg, -drawR, -drawR, drawR * 2, drawR * 2);
    } else {
      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = opts.isUser ? THEME.VERMILION : opts.missed ? '#475569' : '#1E56C5';
      ctx.beginPath();
      ctx.arc(0, 0, r - 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = THEME.INK_LINE;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 球衣号码 + 位置微标
    drawText(ctx, `${opts.shirtNumber}`, 0, -2.5, {
      size: 11.5,
      bold: true,
      color: '#FFFFFF',
      align: 'center',
      mono: true,
      rawSize: true,
    });
    drawText(ctx, opts.role, 0, 8, {
      size: 8.5,
      bold: true,
      color: 'rgba(255, 248, 236, 0.92)',
      align: 'center',
      rawSize: true,
    });

    // 状态矢量角标（零 Emoji）
    if (opts.reinforced) {
      ctx.fillStyle = '#0C4A6E';
      ctx.beginPath();
      ctx.arc(r - 1, -r + 1, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      drawIcon(ctx, 'shield', r - 1, -r + 1, 10, '#7DD3FC');
    } else if (opts.hit) {
      ctx.fillStyle = '#14532D';
      ctx.beginPath();
      ctx.arc(r - 1, -r + 1, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = THEME.LIME;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      drawIcon(ctx, 'check', r - 1, -r + 1, 10, THEME.LIME);
    } else if (opts.missed) {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(r - 1, -r + 1, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      drawIcon(ctx, 'close', r - 1, -r + 1, 9, '#CBD5E1');
    } else if (opts.lowFitnessWarn) {
      ctx.fillStyle = '#78350F';
      ctx.beginPath();
      ctx.arc(r - 1, -r + 1, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = THEME.BRASS;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      drawIcon(ctx, 'warn', r - 1, -r + 1, 10, '#FDE047');
    } else if (opts.hintExact) {
      drawBadge(ctx, -20, -r - 19, 40, 15, t('portal.scout.weak_badge'), THEME.VERMILION, THEME.PAPER_CREAM);
    }

    // 棋子下方姓名短标签
    const shortName = opts.name.length > 4 ? opts.name.slice(-3) : opts.name;
    drawText(ctx, shortName, 0, r + 10, {
      size: 10,
      bold: !!(opts.selected || opts.hit || opts.reinforced || opts.hintExact),
      color: opts.reinforced
        ? '#7DD3FC'
        : opts.hit || opts.selected
          ? THEME.LIME
          : opts.missed
            ? 'rgba(203, 213, 225, 0.55)'
            : 'rgba(244, 239, 228, 0.90)',
      align: 'center',
      rawSize: true,
    });

    ctx.restore();
  }

  private drawTacticalMoveTrail(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    opts: { dashed?: boolean; progress?: number; width?: number; alpha?: number; noArrow?: boolean } = {}
  ): { cpx: number; cpy: number; endX: number; endY: number } {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const bend = Math.max(-42, Math.min(42, -dx * 0.16 + (dx === 0 ? 18 : 0)));
    const cpx = (x1 + x2) * 0.5 + bend * 0.45;
    const cpy = (y1 + y2) * 0.5 - Math.abs(dx) * 0.06;
    const prog = Math.max(0.02, Math.min(1, opts.progress ?? 1));

    const steps = 18;
    const maxStep = Math.max(1, Math.round(steps * prog));
    const ptAt = (t: number) => {
      const omt = 1 - t;
      return {
        x: omt * omt * x1 + 2 * omt * t * cpx + t * t * x2,
        y: omt * omt * y1 + 2 * omt * t * cpy + t * t * y2,
      };
    };
    const endPt = ptAt(prog);
    const prevPt = ptAt(Math.max(0, prog - 0.06));

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.globalAlpha = opts.alpha ?? (opts.dashed ? 0.82 : 0.92);
    ctx.lineWidth = opts.width ?? (opts.dashed ? 2.4 : 3.2);
    if (opts.dashed) {
      ctx.setLineDash([7, 6]);
      ctx.lineDashOffset = -(this.animTime * 28);
    }
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    for (let i = 1; i <= maxStep; i++) {
      const p = ptAt((i / maxStep) * prog);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    if (!opts.noArrow) {
      const ang = Math.atan2(endPt.y - prevPt.y, endPt.x - prevPt.x);
      const headLen = 11;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(endPt.x + Math.cos(ang) * 3, endPt.y + Math.sin(ang) * 3);
      ctx.lineTo(endPt.x - Math.cos(ang - 0.52) * headLen, endPt.y - Math.sin(ang - 0.52) * headLen);
      ctx.lineTo(endPt.x - Math.cos(ang + 0.52) * headLen, endPt.y - Math.sin(ang + 0.52) * headLen);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    return { cpx, cpy, endX: endPt.x, endY: endPt.y };
  }

  private renderScoutModal(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    intel: OpponentMatchupIntel,
    _actionsLeft: number,
    actions: {
      onSave?: () => void;
      onBurst?: (x: number, y: number, color?: string) => void;
      onShake?: (intensity: number, dur: number) => void;
    }
  ): void {
    league.ensureScoutBoardReady();
    const club = league.getUserClub();
    const oppClub = league.getState().clubs.find(c => c.id === intel.oppClubId);
    const weaknesses: TacticalWeaknessNode[] = intel.tacticalWeaknesses ?? [];
    const moves: TacticalMoveRecord[] = intel.tacticalMoves ?? [];
    const reinforces: TacticalReinforceRecord[] = intel.tacticalReinforces ?? [];
    const pts = league.getTacticalPointsLeft();
    const maxPoints = pts.total;
    const pointsLeft = pts.left;
    const hitCount = weaknesses.filter(w => w.hit).length;
    const isFinished = !!intel.boardLocked || pointsLeft <= 0 || hitCount >= weaknesses.length;
    const analyticsLv = league.getMetaLevels().analytics ?? 0;
    const hintTier: 0 | 1 | 2 | 3 = analyticsLv >= 5 ? 3 : analyticsLv >= 3 ? 2 : analyticsLv >= 1 ? 1 : 0;
    const hintLabel =
      hintTier === 3
        ? t('portal.scout.hint_lv5', { lv: analyticsLv })
        : hintTier === 2
          ? t('portal.scout.hint_lv3', { lv: analyticsLv })
          : hintTier === 1
            ? t('portal.scout.hint_lv1', { lv: analyticsLv })
            : t('portal.scout.hint_lv0');

    hits.clear();

    // ==================== 0. 三档更衣室底图 + 走进推近运镜 ====================
    const visualTier = league.getStadiumExpansionStatus().visualTier;
    const lockerImg = AssetLoader.get(getScoutLockerRoomAssetId(visualTier));
    const enterRaw = Math.max(0, Math.min(1, this.scoutEnterElapsed / this.scoutEnterDuration));
    const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

    if (lockerImg && typeof ctx.drawImage === 'function') {
      const zoomT = easeInOut(enterRaw);
      const roomScale = 1.0 + 0.88 * zoomT;
      const panY = 18 * zoomT;
      const iw = lockerImg.naturalWidth || lockerImg.width || 1280;
      const ih = lockerImg.naturalHeight || lockerImg.height || 720;
      const baseScale = Math.max(VIEWPORT.w / iw, VIEWPORT.h / ih);
      const dw0 = iw * baseScale;
      const dh0 = ih * baseScale;
      const dx0 = VIEWPORT.left + (VIEWPORT.w - dw0) / 2;
      const dy0 = VIEWPORT.top + (VIEWPORT.h - dh0) / 2;
      const px0 = VIEWPORT.left + VIEWPORT.w * 0.5;
      const py0 = VIEWPORT.top + VIEWPORT.h * 0.45;
      ctx.save();
      ctx.translate(px0, py0 + panY);
      ctx.scale(roomScale, roomScale);
      ctx.translate(-px0, -py0);
      ctx.drawImage(lockerImg, dx0, dy0, dw0, dh0);
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(7, 16, 12, 0.90)';
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    }

    if (enterRaw < 0.28) {
      hits.add(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h, () => {
        this.scoutEnterElapsed = this.scoutEnterDuration;
      });
      return;
    }

    const stageP = easeOutCubic(Math.max(0, Math.min(1, (enterRaw - 0.28) / 0.72)));
    ctx.fillStyle = `rgba(7, 14, 11, ${(0.58 * stageP).toFixed(3)})`;
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);

    ctx.save();
    if (stageP < 0.999) {
      const modalScale = 0.84 + 0.16 * stageP;
      ctx.globalAlpha = Math.min(1, stageP * 1.25);
      ctx.translate(THEME.W * 0.5, THEME.H * 0.5);
      ctx.scale(modalScale, modalScale);
      ctx.translate(-THEME.W * 0.5, -THEME.H * 0.5);
    }

    const mx = 48;
    const my = 26;
    const mw = 1184;
    const mh = 668;

    // ==================== 1. 复古实木黑板外框 + 四角黄铜包角 ====================
    drawRoundRect(ctx, mx + 6, my + 8, mw, mh, 14, 'rgba(4, 9, 7, 0.65)');
    const woodGrad = ctx.createLinearGradient(mx, my, mx, my + mh);
    woodGrad.addColorStop(0, '#5A3B26');
    woodGrad.addColorStop(0.5, '#42291A');
    woodGrad.addColorStop(1, '#2D1B10');
    drawRoundRect(ctx, mx, my, mw, mh, 12, woodGrad, THEME.INK_LINE, 3);
    drawRoundRect(ctx, mx + 6, my + 6, mw - 12, mh - 12, 9, undefined, 'rgba(216, 168, 66, 0.32)', 1.5);

    const drawBrassCorner = (cx: number, cy: number, sx: number, sy: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sx, sy);
      ctx.fillStyle = THEME.BRASS;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(26, 0);
      ctx.lineTo(26, 7);
      ctx.lineTo(7, 7);
      ctx.lineTo(7, 26);
      ctx.lineTo(0, 26);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = THEME.INK_LINE;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    };
    drawBrassCorner(mx + 2, my + 2, 1, 1);
    drawBrassCorner(mx + mw - 2, my + 2, -1, 1);
    drawBrassCorner(mx + 2, my + mh - 2, 1, -1);
    drawBrassCorner(mx + mw - 2, my + mh - 2, -1, -1);

    // ==================== 2. 顶部黄铜铭牌抬头条 ====================
    drawRoundRect(ctx, mx + 18, my + 16, mw - 36, 56, 8, 'rgba(13, 28, 22, 0.92)', 'rgba(216, 168, 66, 0.45)', 1.6);
    const oppClubDisplay = oppClub ? getClubDisplayName(oppClub) : intel.oppClubName;
    if (oppClub) {
      drawClubCrest(ctx, mx + 46, my + 44, 16, oppClub);
    }
    drawText(ctx, t('portal.scout.modal_title', { name: oppClubDisplay }), mx + 72, my + 35, {
      size: 18,
      bold: true,
      color: THEME.PAPER_CREAM,
    });
    const bd = pts.breakdown;
    const baseTacticalPts = bd.base;
    const bonusTacticalPts = Math.max(0, maxPoints - baseTacticalPts);
    const bdParts: string[] = [t('portal.scout.bd_base', { n: bd.base })];
    if (bd.analytics > 0) bdParts.push(t('portal.scout.bd_ana', { n: bd.analytics }));
    if (bd.familiarity > 0) bdParts.push(t('portal.scout.bd_fam', { n: bd.familiarity }));
    if (bd.temp > 0) bdParts.push(t('portal.scout.bd_tmp', { n: bd.temp }));
    const subDesc = bonusTacticalPts > 0
      ? t('portal.scout.sub_bonus', { max: maxPoints, bd: bdParts.join(' · ') })
      : t('portal.scout.sub_base');
    drawText(
      ctx,
      fitText(ctx, subDesc, 440, 11.5, false, true),
      mx + 72,
      my + 57,
      { size: 11.5, color: '#7DD3FC', rawSize: true }
    );

    // 数据分析室提示等级胶囊（右侧固定宽度，为战术点胶囊留足动态扩展空间）
    const hintPillW = 228;
    const hintPillX = mx + mw - 126 - hintPillW;
    const hintCol = hintTier === 3 ? THEME.LIME : hintTier === 2 ? THEME.BRASS : hintTier === 1 ? '#7DD3FC' : THEME.TX3;
    drawRoundRect(ctx, hintPillX, my + 24, hintPillW, 40, 7, 'rgba(20, 44, 34, 0.92)', hintCol, 1.3);
    drawText(ctx, fitText(ctx, hintLabel, hintPillW - 16, 12, true, true), hintPillX + hintPillW / 2, my + 44, {
      size: 12,
      bold: true,
      color: hintCol,
      align: 'center',
      rawSize: true,
    });

    // 剩余共享战术点胶囊（支持 4~8 点自适应宽度 + 四类样式：基础绿圆 / 基建青蓝菱 / 熟悉金菱 / 临时紫菱）
    const dotStep = maxPoints >= 7 ? 14 : maxPoints >= 5 ? 16 : 19;
    const divGap = bonusTacticalPts > 0 ? 9 : 0;
    const dotsSpan = (Math.max(1, maxPoints) - 1) * dotStep + divGap;
    const pillW = Math.max(200, Math.min(286, 66 + dotsSpan + 48));
    const pillX = hintPillX - 10 - pillW;
    drawRoundRect(
      ctx,
      pillX,
      my + 24,
      pillW,
      40,
      7,
      'rgba(20, 44, 34, 0.92)',
      pointsLeft > 0 ? (bonusTacticalPts > 0 && pointsLeft > baseTacticalPts ? THEME.GOLD_LIGHT : THEME.LIME) : 'rgba(244, 239, 228, 0.18)',
      1.3
    );
    drawText(ctx, t('portal.scout.pts_label'), pillX + 11, my + 44, { size: 12, bold: true, color: THEME.LIME, rawSize: true });
    const firstDotX = pillX + 64;
    const analyticsEnd = baseTacticalPts + bd.analytics;
    const famEnd = analyticsEnd + bd.familiarity;
    for (let mi = 0; mi < maxPoints; mi++) {
      const isBonus = mi >= baseTacticalPts;
      const lit = mi < pointsLeft;
      const cx = firstDotX + mi * dotStep + (isBonus ? divGap : 0);
      const cy = my + 44;
      if (isBonus && mi === baseTacticalPts) {
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx - dotStep * 0.5 - divGap * 0.35, cy - 8);
        ctx.lineTo(cx - dotStep * 0.5 - divGap * 0.35, cy + 8);
        ctx.stroke();
        ctx.restore();
      }
      if (isBonus) {
        const isAnalyticsPt = mi < analyticsEnd;
        const isFamPt = !isAnalyticsPt && mi < famEnd;
        const fillOn = isAnalyticsPt ? '#38BDF8' : isFamPt ? '#FBBF24' : '#C084FC';
        const fillOff = isAnalyticsPt ? '#0C1E2B' : isFamPt ? '#1E180B' : '#1E102B';
        const strokeOn = isAnalyticsPt ? '#E0F2FE' : isFamPt ? '#FEF3C7' : '#F3E8FF';
        const strokeOff = isAnalyticsPt ? 'rgba(56, 189, 248, 0.35)' : isFamPt ? 'rgba(251, 191, 36, 0.35)' : 'rgba(192, 132, 252, 0.35)';
        const r = maxPoints >= 7 ? 5.2 : 5.8;
        ctx.save();
        ctx.fillStyle = lit ? fillOn : fillOff;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + r, cy);
        ctx.lineTo(cx, cy + r);
        ctx.lineTo(cx - r, cy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = lit ? strokeOn : strokeOff;
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.restore();
      } else {
        // 基础战术点（前 4 点）：荧光绿圆点
        const r = maxPoints >= 7 ? 5.0 : 5.5;
        ctx.fillStyle = lit ? THEME.LIME : '#0A1611';
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = lit ? '#ECFCCB' : 'rgba(244,239,228,0.22)';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
    }
    drawText(ctx, `${pointsLeft}/${maxPoints}`, pillX + pillW - 10, my + 44, {
      size: 13,
      bold: true,
      color: pointsLeft > 0 ? (pointsLeft > baseTacticalPts ? '#FBBF24' : THEME.LIME) : THEME.TX3,
      align: 'right',
      mono: true,
      rawSize: true,
    });

    drawButton(ctx, hits, mx + mw - 116, my + 22, 86, 44, t('common.close'), () => {
      SoundEngine.playClick();
      this.scoutModalOpen = false;
      this.selectedTacticalUserSlot = null;
      this.activeTacticalMoveAnim = null;
      this.activeTacticalReinforceAnim = null;
    }, { variant: 'ghost', fontSize: 13.5, icon: 'close' });

    // ==================== 3. 左侧：11v11 全阵型攻守推演黑板 ====================
    const bx = mx + 20;
    const by = my + 84;
    const bw = 762;
    const bh = 556;
    TutorialAnchors.set('portal_scout', {
      x: bx,
      y: by,
      w: bw,
      h: bh,
      prefer: 'right',
      avoid: { x: bx + bw + 8, y: my + 84, w: 460, h: 315 },
    });

    const slateImg = AssetLoader.get('bg_scout_slate_board');
    if (slateImg && typeof ctx.drawImage === 'function') {
      ctx.drawImage(slateImg, bx - 6, by - 4, bw + 12, bh + 10);
    } else {
      const slateGrad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
      slateGrad.addColorStop(0, '#172E25');
      slateGrad.addColorStop(0.5, '#12251E');
      slateGrad.addColorStop(1, '#0D1C16');
      drawRoundRect(ctx, bx, by, bw, bh, 8, slateGrad, '#22140B', 3);
    }

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(bx + 18, by + 14, bw - 36, bh - 34, 4);
    ctx.clip();

    // 真实竖向球场粉笔线（底部预留双态拨片区）
    const fx = bx + 28;
    const fy = by + 20;
    const fw = bw - 56; // 706
    const fh = bh - 82; // 474
    const midY = fy + fh * 0.5;

    drawPitchSurface(ctx, {
      x: fx,
      y: fy,
      w: fw,
      h: fh,
      orientation: 'vertical',
      surface: 'transparent',
      halftone: false,
      penaltyBoxes: true,
      lineColor: 'rgba(244, 239, 228, 0.16)',
      dashedHalfway: true,
    });

    const isAttackMode = this.tacticalBoardMode === 'attack';
    const isReinforceMode = this.tacticalBoardMode === 'reinforce';
    const isAnyAnimPlaying = !!(this.activeTacticalMoveAnim || this.activeTacticalReinforceAnim);

    drawText(ctx, `OPP · ${oppClub ? getClubDisplayName(oppClub) : intel.oppClubName} (${oppClub?.formation ?? intel.oppFormation ?? '4-4-2'})`, fx + 10, fy + 12, {
      size: 10.5,
      bold: true,
      color: isAttackMode ? 'rgba(147, 197, 253, 0.78)' : 'rgba(147, 197, 253, 0.45)',
      mono: true,
      rawSize: true,
    });
    drawText(ctx, `OUR XI · ${getClubDisplayName(club)} (${club.formation})`, fx + 10, fy + fh - 11, {
      size: 10.5,
      bold: true,
      color: isReinforceMode ? 'rgba(125, 211, 252, 0.90)' : 'rgba(200, 242, 48, 0.65)',
      mono: true,
      rawSize: true,
    });

    // ==================== 3A. 计算 11v11 进行中对位站位坐标（双方越过中线交错对位） ====================
    const oppFormation = FORMATIONS[oppClub?.formation ?? intel.oppFormation ?? '4-4-2'] ?? FORMATIONS['4-4-2'];
    const userFormation = FORMATIONS[club.formation] ?? FORMATIONS['4-4-2'];

    const oppPts = oppFormation.map((slot, slotIdx) => {
      const pid = oppClub?.starterIds[slotIdx];
      const p = (pid ? oppClub?.squad.find(x => x.id === pid) : undefined) ?? oppClub?.squad[slotIdx];
      const tX = Math.max(0, Math.min(1, (slot.baseX - 5) / 70));
      const x = fx + 44 + (1 - slot.baseY / 68) * (fw - 88);
      const y = slotIdx === 0 ? fy + 26 : fy + 26 + tX * (fh * 0.72);
      return {
        slotIdx,
        x,
        y,
        role: slot.role,
        shirtNumber: p?.shirtNumber ?? slotIdx + 1,
        name: p ? getPlayerDisplayName(p) : t('portal.scout.opp_fb', { n: slotIdx + 1 }),
        ca: p?.ca ?? 60,
      };
    });

    const userPts = userFormation.map((slot, slotIdx) => {
      const pid = club.starterIds[slotIdx];
      const p = (pid ? club.squad.find(x => x.id === pid) : undefined) ?? club.squad[slotIdx];
      const tX = Math.max(0, Math.min(1, (slot.baseX - 5) / 70));
      const x = fx + 44 + (slot.baseY / 68) * (fw - 88);
      const y = slotIdx === 0 ? fy + fh - 26 : fy + fh - 26 - tX * (fh * 0.72);
      return {
        slotIdx,
        x,
        y,
        role: slot.role,
        shirtNumber: p?.shirtNumber ?? slotIdx + 1,
        name: p ? getPlayerDisplayName(p) : t('portal.scout.usr_fb', { n: slotIdx + 1 }),
        ca: p?.ca ?? 60,
        fitness: Math.round(p?.fitness ?? 100),
      };
    });

    // 4 轮确定性椭圆防重叠分离（横向 >=46px、纵向 >=58px，保证双方对位交错时磁扣与下方姓名互不遮挡）
    const outfieldPieces = [...oppPts.slice(1), ...userPts.slice(1)];
    const minSep = 46;
    const yScale = 0.78;
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < outfieldPieces.length; i++) {
        for (let j = i + 1; j < outfieldPieces.length; j++) {
          const a = outfieldPieces[i];
          const b = outfieldPieces[j];
          let dx = b.x - a.x;
          let dy = (b.y - a.y) * yScale;
          let dist = Math.hypot(dx, dy);
          if (dist < minSep) {
            if (dist < 0.01) {
              dx = (i % 2 === 0 ? 1 : -1) * 0.6;
              dy = 0.8;
              dist = 1;
            }
            const push = (minSep - dist) * 0.5;
            const ux = dx / dist;
            const uy = dy / dist;
            a.x -= ux * push;
            a.y -= (uy * push) / yScale;
            b.x += ux * push;
            b.y += (uy * push) / yScale;
            a.x = Math.max(fx + 28, Math.min(fx + fw - 28, a.x));
            a.y = Math.max(fy + 56, Math.min(fy + fh - 56, a.y));
            b.x = Math.max(fx + 28, Math.min(fx + fw - 28, b.x));
            b.y = Math.max(fy + 56, Math.min(fy + fh - 56, b.y));
          }
        }
      }
    }

    const pickAutoUserSlot = (oppSlotIdx: number): number => {
      const target = oppPts[oppSlotIdx];
      if (!target) return 9;
      let bestIdx = 9;
      let bestScore = Infinity;
      for (const u of userPts) {
        if (u.slotIdx === 0) continue;
        const dist = Math.hypot(u.x - target.x, u.y - target.y);
        const alreadyUsedPenalty = moves.some(m => m.userSlotIdx === u.slotIdx) ? 90 : 0;
        const score = dist + alreadyUsedPenalty;
        if (score < bestScore) {
          bestScore = score;
          bestIdx = u.slotIdx;
        }
      }
      return bestIdx;
    };

    const getNearestHelpers = (uSlotIdx: number) => {
      const target = userPts[uSlotIdx];
      if (!target) return [];
      return userPts
        .filter(u => u.slotIdx !== uSlotIdx)
        .map(u => ({ u, d: Math.hypot(u.x - target.x, u.y - target.y) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 2)
        .map(x => x.u);
    };

    const launchMoveAnim = (mv: TacticalMoveRecord) => {
      const uPt = userPts[mv.userSlotIdx] ?? userPts[9];
      const oPt = oppPts[mv.oppSlotIdx] ?? oppPts[2];
      if (!uPt || !oPt) return;
      league.markTutorialStep('portal_scout');
      const passer = getNearestHelpers(uPt.slotIdx)[0] ?? userPts[6] ?? userPts[0];
      this.activeTacticalReinforceAnim = null;
      this.activeTacticalMoveAnim = {
        move: mv,
        fromX: uPt.x,
        fromY: uPt.y,
        toX: oPt.x,
        toY: oPt.y,
        passerX: passer.x,
        passerY: passer.y,
        elapsed: 0,
        duration: 1.15,
      };
    };

    const launchReinforceAnim = (rec: TacticalReinforceRecord) => {
      const tPt = userPts[rec.userSlotIdx];
      if (!tPt) return;
      league.markTutorialStep('portal_scout');
      const helpers = rec.helperSlotIndices
        .map(idx => userPts[idx])
        .filter((x): x is (typeof userPts)[number] => !!x)
        .map(h => ({ slotIdx: h.slotIdx, x: h.x, y: h.y, shirtNumber: h.shirtNumber, role: h.role, name: h.name }));
      this.activeTacticalMoveAnim = null;
      this.activeTacticalReinforceAnim = {
        record: rec,
        targetX: tPt.x,
        targetY: tPt.y,
        helpers,
        elapsed: 0,
        duration: 1.10,
      };
    };

    // ==================== 3B. 数据分析室渐进提示叠层（拆开对应牛皮纸机密袋后在黑板点亮） ====================
    const unhitWeaknesses = weaknesses.filter(w => !w.hit && w.envelopeOpened);
    if (hintTier >= 1 && unhitWeaknesses.length > 0 && isAttackMode) {
      const lineDefs: Array<{ line: TacticalPitchLine; label: string; y0: number; y1: number; col: string }> = [
        { line: 'DEF', label: t('portal.scout.line_def'), y0: fy + 16, y1: fy + fh * 0.28, col: '#38BDF8' },
        { line: 'MID', label: t('portal.scout.line_mid'), y0: fy + fh * 0.29, y1: fy + fh * 0.52, col: THEME.BRASS },
        { line: 'ATT', label: t('portal.scout.line_att'), y0: fy + fh * 0.53, y1: fy + fh * 0.76, col: THEME.VERMILION },
      ];
      for (const ld of lineDefs) {
        const cnt = unhitWeaknesses.filter(w => w.line === ld.line).length;
        if (cnt <= 0) continue;
        ctx.save();
        ctx.fillStyle = ld.col;
        ctx.globalAlpha = hintTier === 1 ? 0.11 : 0.06;
        ctx.fillRect(fx + 6, ld.y0, fw - 12, ld.y1 - ld.y0);
        ctx.globalAlpha = hintTier === 1 ? 0.65 : 0.35;
        ctx.strokeStyle = ld.col;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([6, 5]);
        ctx.strokeRect(fx + 6, ld.y0, fw - 12, ld.y1 - ld.y0);
        ctx.setLineDash([]);
        drawBadge(ctx, fx + fw - 108, ld.y0 + 4, 98, 18, `${ld.label} ×${cnt}`, 'rgba(10, 22, 17, 0.88)', ld.col);
        ctx.restore();
      }
    }

    const unhitRoles = new Set(unhitWeaknesses.map(w => w.role));
    const unhitOppSlots = new Set(unhitWeaknesses.map(w => w.oppSlotIdx));

    // ==================== 3C. 保留历史粉笔轨迹（进攻轨迹 + 我方协防三角连线） ====================
    const animMoveIdx = this.activeTacticalMoveAnim?.move.moveIndex ?? -1;
    for (const mv of moves) {
      if (mv.moveIndex === animMoveIdx) continue;
      const uPt = userPts[mv.userSlotIdx];
      const oPt = oppPts[mv.oppSlotIdx];
      if (!uPt || !oPt) continue;
      this.drawTacticalMoveTrail(ctx, uPt.x, uPt.y, oPt.x, oPt.y, mv.hit ? THEME.LIME : 'rgba(226, 232, 240, 0.50)', {
        dashed: !mv.hit,
        width: mv.hit ? 2.8 : 1.8,
        alpha: isAttackMode ? (mv.hit ? 0.85 : 0.42) : 0.22,
      });
    }

    const animReIdx = this.activeTacticalReinforceAnim?.record.userSlotIdx ?? -1;
    for (const rec of reinforces) {
      if (rec.userSlotIdx === animReIdx) continue;
      const tPt = userPts[rec.userSlotIdx];
      if (!tPt) continue;
      for (const hIdx of rec.helperSlotIndices) {
        const hPt = userPts[hIdx];
        if (!hPt) continue;
        this.drawTacticalMoveTrail(ctx, hPt.x, hPt.y, tPt.x, tPt.y, '#38BDF8', {
          dashed: true,
          width: 2,
          alpha: isReinforceMode ? 0.72 : 0.34,
          noArrow: true,
        });
      }
    }

    // ==================== 3D. 鼠标悬停实时预演 ====================
    let hoveredOppSlot: number | null = null;
    let hoveredUserSlot: number | null = null;
    if (!isFinished && !isAnyAnimPlaying) {
      if (isAttackMode) {
        for (const o of oppPts) {
          if (hits.isHovered(o.x - 22, o.y - 22, 44, 48)) {
            hoveredOppSlot = o.slotIdx;
            break;
          }
        }
      } else {
        for (const u of userPts) {
          if (hits.isHovered(u.x - 22, u.y - 22, 44, 48)) {
            hoveredUserSlot = u.slotIdx;
            break;
          }
        }
      }
    }

    if (hoveredOppSlot !== null && !moves.some(m => m.oppSlotIdx === hoveredOppSlot)) {
      const uPt = userPts[pickAutoUserSlot(hoveredOppSlot)];
      const oPt = oppPts[hoveredOppSlot];
      if (uPt && oPt) {
        this.drawTacticalMoveTrail(ctx, uPt.x, uPt.y, oPt.x, oPt.y, THEME.LIME, { dashed: true, width: 2.6, alpha: 0.88 });
      }
    }

    if (hoveredUserSlot !== null && !reinforces.some(r => r.userSlotIdx === hoveredUserSlot)) {
      const tPt = userPts[hoveredUserSlot];
      const helpers = getNearestHelpers(hoveredUserSlot);
      if (tPt) {
        for (const h of helpers) {
          this.drawTacticalMoveTrail(ctx, h.x, h.y, tPt.x, tPt.y, '#38BDF8', { dashed: true, width: 2.4, alpha: 0.88 });
        }
        const previewBuff =
          tPt.role === 'GK' || ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(tPt.role)
            ? t('portal.scout.re_def')
            : ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(tPt.role)
              ? t('portal.scout.re_mid')
              : t('portal.scout.re_att');
        const pw = 148;
        drawRoundRect(ctx, tPt.x - pw / 2, tPt.y - 42, pw, 22, 11, '#0C2D42', '#38BDF8', 1.4);
        drawText(ctx, previewBuff, tPt.x, tPt.y - 31, {
          size: 10.5,
          bold: true,
          color: '#7DD3FC',
          align: 'center',
          rawSize: true,
        });
      }
    }

    // ==================== 3E. 绘制对手 11 枚阵型棋子 ====================
    const activeAnim = this.activeTacticalMoveAnim;
    const animP = activeAnim ? Math.min(1, activeAnim.elapsed / activeAnim.duration) : 0;

    oppPts.forEach(o => {
      const testedMove = moves.find(m => m.oppSlotIdx === o.slotIdx);
      const isHit = !!testedMove?.hit;
      const isMissed = !!testedMove && !testedMove.hit;
      const isAnimatingTarget = !!activeAnim && activeAnim.move.oppSlotIdx === o.slotIdx;

      let ox = o.x;
      let oy = o.y;
      if (isAnimatingTarget && animP > 0.70) {
        const impP = Math.min(1, (animP - 0.70) / 0.30);
        const recoil = activeAnim!.move.hit ? Math.sin(impP * Math.PI) * 14 : Math.sin(impP * Math.PI) * 4;
        oy -= recoil;
      } else if (isHit) {
        oy -= 5;
      }

      const showExactHint = isAttackMode && !isHit && !isMissed && hintTier >= 3 && unhitOppSlots.has(o.slotIdx);
      const showRoleHint = isAttackMode && !isHit && !isMissed && hintTier === 2 && unhitRoles.has(o.role);

      this.drawTacticalPitchPiece(ctx, ox, oy, {
        isUser: false,
        shirtNumber: o.shirtNumber,
        role: o.role,
        name: o.name,
        hovered: isAttackMode && hoveredOppSlot === o.slotIdx && !testedMove,
        hit: isHit && (!isAnimatingTarget || animP >= 0.72),
        missed: isMissed && (!isAnimatingTarget || animP >= 0.72),
        hintRole: showRoleHint,
        hintExact: showExactHint,
        alpha: isAttackMode || isFinished ? 1 : 0.36,
      });

      if (isAttackMode && !isFinished && !testedMove && !isAnyAnimPlaying) {
        hits.addTouchTarget(o.x - 22, o.y - 22, 44, 48, () => {
          const uSlot = pickAutoUserSlot(o.slotIdx);
          const res = league.executeTacticalMove(uSlot, o.slotIdx);
          if (res.msg) this.scoutNotice = res.msg;
          if (res.ok && res.move) {
            launchMoveAnim(res.move);
            this.spawnScoutDust(o.x, o.y, res.move.hit ? THEME.LIME : '#CBD5E1');
            if (res.move.hit) {
              SoundEngine.playBreakthrough();
              actions.onBurst?.(o.x, o.y, THEME.LIME);
              actions.onShake?.(5.5, 0.20);
            } else {
              SoundEngine.playChalkStroke();
            }
            actions.onSave?.();
          } else {
            SoundEngine.playWarning();
          }
        });
      }
    });

    // ==================== 3F. 绘制我方 11 枚阵型棋子 ====================
    const activeReAnim = this.activeTacticalReinforceAnim;
    const reAnimP = activeReAnim ? Math.min(1, activeReAnim.elapsed / activeReAnim.duration) : 0;

    userPts.forEach(u => {
      const isAttackMover = !!activeAnim && activeAnim.move.userSlotIdx === u.slotIdx;
      const isReTarget = !!activeReAnim && activeReAnim.record.userSlotIdx === u.slotIdx;
      const isReHelper = !!activeReAnim && activeReAnim.helpers.some(h => h.slotIdx === u.slotIdx);
      const isReinforced = reinforces.some(r => r.userSlotIdx === u.slotIdx);
      const isHov = isReinforceMode && !isFinished && !isAnyAnimPlaying && hoveredUserSlot === u.slotIdx && !isReinforced;

      this.drawTacticalPitchPiece(ctx, u.x, u.y + (isHov ? -3 : 0), {
        isUser: true,
        shirtNumber: u.shirtNumber,
        role: u.role,
        name: u.name,
        hovered: isHov,
        reinforced: isReinforced && (!isReTarget || reAnimP >= 0.45),
        lowFitnessWarn: isReinforceMode && !isReinforced && u.fitness < 82,
        lifted: isHov,
        alpha: isAttackMover || isReHelper || isReTarget ? 0.24 : isReinforceMode || isFinished ? 1 : 0.78,
      });

      if (isReinforceMode && !isFinished && !isReinforced && !isAnyAnimPlaying) {
        hits.addTouchTarget(u.x - 22, u.y - 22, 44, 48, () => {
          const res = league.reinforceTacticalPlayer(u.slotIdx);
          if (res.msg) this.scoutNotice = res.msg;
          if (res.ok && res.reinforce) {
            launchReinforceAnim(res.reinforce);
            this.spawnScoutDust(u.x, u.y, '#38BDF8');
            SoundEngine.playCraftSuccess();
            actions.onBurst?.(u.x, u.y, '#38BDF8');
            actions.onSave?.();
          } else {
            SoundEngine.playWarning();
          }
        });
      }
    });

    // ==================== 3G. 进攻走棋演练动画层（1.15s） ====================
    if (activeAnim) {
      const mv = activeAnim.move;
      const lineP = Math.min(1, animP / 0.30);
      const trailColor = mv.hit ? THEME.LIME : '#E2E8F0';
      const { cpx, cpy } = this.drawTacticalMoveTrail(
        ctx,
        activeAnim.fromX,
        activeAnim.fromY,
        activeAnim.toX,
        activeAnim.toY,
        trailColor,
        { progress: lineP, width: 3.6, alpha: 0.96 }
      );

      const moveRaw = Math.max(0, Math.min(1, (animP - 0.14) / 0.58));
      const moveT = easeOutCubic(moveRaw) * 0.84;
      const omt = 1 - moveT;
      const curX = omt * omt * activeAnim.fromX + 2 * omt * moveT * cpx + moveT * moveT * activeAnim.toX;
      const curY = omt * omt * activeAnim.fromY + 2 * omt * moveT * cpy + moveT * moveT * activeAnim.toY;
      const liftScale = 1 + Math.sin(moveRaw * Math.PI) * 0.18;

      if (animP >= 0.16 && animP <= 0.82) {
        let ballX = curX;
        let ballY = curY;
        if (animP < 0.56) {
          const bp = easeOutCubic((animP - 0.16) / 0.40);
          ballX = activeAnim.passerX + (curX - activeAnim.passerX) * bp;
          ballY = activeAnim.passerY + (curY - activeAnim.passerY) * bp;
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(activeAnim.passerX, activeAnim.passerY);
          ctx.lineTo(ballX, ballY);
          ctx.stroke();
          ctx.restore();
        } else {
          const bp = easeOutCubic(Math.min(1, (animP - 0.56) / 0.18));
          ballX = curX + (activeAnim.toX - curX) * bp;
          ballY = curY + (activeAnim.toY - curY) * bp;
        }
        this.drawTacticalFootball(ctx, ballX, ballY, 6.5);
      }

      this.drawTacticalPitchPiece(ctx, curX, curY, {
        isUser: true,
        shirtNumber: mv.userShirtNumber,
        role: mv.userRole,
        name: userPts.find(x => x.slotIdx === mv.userSlotIdx)?.name ?? mv.userPlayerName,
        selected: true,
        lifted: true,
        scale: liftScale,
      });

      if (animP >= 0.70) {
        const impP = Math.min(1, (animP - 0.70) / 0.45);
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - impP);
        ctx.strokeStyle = mv.hit ? THEME.LIME : '#94A3B8';
        ctx.lineWidth = mv.hit ? 3.2 : 2;
        ctx.beginPath();
        ctx.arc(activeAnim.toX, activeAnim.toY, 16 + easeOutCubic(impP) * (mv.hit ? 46 : 26), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        const popS = easeOutBack(Math.min(1, (animP - 0.70) / 0.22));
        ctx.save();
        ctx.translate(activeAnim.toX, activeAnim.toY - 30 - impP * 10);
        ctx.scale(popS, popS);
        const tagW = mv.hit ? 124 : 112;
        drawRoundRect(ctx, -tagW / 2 + 2, -13 + 2, tagW, 26, 13, 'rgba(6, 14, 11, 0.58)');
        drawRoundRect(ctx, -tagW / 2, -13, tagW, 26, 13, mv.hit ? '#14532D' : '#1E293B', mv.hit ? THEME.LIME : '#94A3B8', 1.8);
        drawIcon(ctx, mv.hit ? 'check' : 'shield', -tagW / 2 + 16, 0, 12, mv.hit ? THEME.LIME : '#CBD5E1');
        drawText(ctx, mv.hit ? t('portal.scout.hit_pop') : t('portal.scout.miss_pop'), 8, 0, {
          size: 12,
          bold: true,
          color: mv.hit ? THEME.LIME : '#E2E8F0',
          align: 'center',
          rawSize: true,
        });
        ctx.restore();
      }
    }

    // ==================== 3H. 我方加固协防动画层（1.10s：2 队友滑移靠拢 + 金蓝协防弧 + 双环盾波） ====================
    if (activeReAnim) {
      const rec = activeReAnim.record;
      const convergeT =
        reAnimP < 0.48
          ? easeOutCubic(reAnimP / 0.48) * 0.42
          : (1 - easeOutCubic(Math.min(1, (reAnimP - 0.48) / 0.44))) * 0.42;

      for (const h of activeReAnim.helpers) {
        const hx = h.x + (activeReAnim.targetX - h.x) * convergeT;
        const hy = h.y + (activeReAnim.targetY - h.y) * convergeT;
        this.drawTacticalMoveTrail(ctx, h.x, h.y, activeReAnim.targetX, activeReAnim.targetY, '#38BDF8', {
          progress: Math.min(1, reAnimP / 0.35),
          width: 2.8,
          alpha: 0.92,
        });
        this.drawTacticalPitchPiece(ctx, hx, hy, {
          isUser: true,
          shirtNumber: h.shirtNumber,
          role: h.role,
          name: h.name,
          lifted: convergeT > 0.05,
          scale: 1 + convergeT * 0.25,
        });
      }

      const tScale = 1 + Math.sin(Math.min(1, reAnimP / 0.65) * Math.PI) * 0.16;
      this.drawTacticalPitchPiece(ctx, activeReAnim.targetX, activeReAnim.targetY - Math.sin(Math.min(1, reAnimP / 0.65) * Math.PI) * 4, {
        isUser: true,
        shirtNumber: rec.shirtNumber,
        role: rec.role,
        name: userPts.find(x => x.slotIdx === rec.userSlotIdx)?.name ?? rec.playerName,
        reinforced: reAnimP >= 0.40,
        lifted: true,
        scale: tScale,
      });

      if (reAnimP >= 0.40) {
        const shP = Math.min(1, (reAnimP - 0.40) / 0.70);
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - shP);
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(activeReAnim.targetX, activeReAnim.targetY, 16 + easeOutCubic(shP) * 44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = THEME.BRASS;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(activeReAnim.targetX, activeReAnim.targetY, 12 + easeOutCubic(shP) * 30, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        const popS = easeOutBack(Math.min(1, (reAnimP - 0.40) / 0.22));
        ctx.save();
        ctx.translate(activeReAnim.targetX, activeReAnim.targetY - 32 - shP * 8);
        ctx.scale(popS, popS);
        const tagW = 152;
        drawRoundRect(ctx, -tagW / 2 + 2, -13 + 2, tagW, 26, 13, 'rgba(6, 14, 11, 0.60)');
        drawRoundRect(ctx, -tagW / 2, -13, tagW, 26, 13, '#0C3650', '#38BDF8', 1.8);
        drawIcon(ctx, 'shield', -tagW / 2 + 16, 0, 12, '#7DD3FC');
        drawText(ctx, rec.buffSummary, 8, 0, {
          size: 11.5,
          bold: true,
          color: '#E0F2FE',
          align: 'center',
          rawSize: true,
        });
        ctx.restore();
      }
    }

    // 粉笔尘埃粒子
    for (const puff of this.scoutDustPuffs) {
      const p = 1 - puff.timer / puff.maxTimer;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p) * 0.65;
      ctx.strokeStyle = puff.color;
      ctx.lineWidth = 2 * (1 - p * 0.5);
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, 14 + p * 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // ==================== 3I. 黑板底部物理双态切换拨片（零 Emoji，矢量图标） ====================
    const barY = by + bh - 56;
    const barW = 472;
    const barX = Math.round(bx + (bw - barW) * 0.5);
    drawRoundRect(ctx, barX, barY, barW, 38, 19, 'rgba(9, 21, 16, 0.92)', 'rgba(244, 239, 228, 0.20)', 1.4);

    const btnW = 228;
    drawButton(
      ctx,
      hits,
      barX + 5,
      barY + 4,
      btnW,
      30,
      t('portal.scout.mode_attack'),
      () => {
        if (this.tacticalBoardMode !== 'attack') {
          this.tacticalBoardMode = 'attack';
          SoundEngine.playClick();
        }
      },
      { variant: isAttackMode ? 'primary' : 'ghost', active: isAttackMode, icon: 'sword', fontSize: 12.5 }
    );
    drawButton(
      ctx,
      hits,
      barX + barW - btnW - 5,
      barY + 4,
      btnW,
      30,
      t('portal.scout.mode_reinforce', { n: reinforces.length }),
      () => {
        if (this.tacticalBoardMode !== 'reinforce') {
          this.tacticalBoardMode = 'reinforce';
          SoundEngine.playClick();
        }
      },
      { variant: isReinforceMode ? 'gold' : 'ghost', active: isReinforceMode, icon: 'shield', fontSize: 12.5 }
    );

    ctx.restore();

    // ==================== 4. 右侧：主教练暖纸推演档案（牛皮纸机密袋 + 4 点行动账本） ====================
    const dx = bx + bw + 18;
    const dy = by;
    const dw = mw - 40 - bw - 18;
    const dh = bh;
    drawPrintCard(ctx, dx, dy, dw, dh, {
      paper: true,
      topBandColor: hitCount > 0 || reinforces.length > 0 ? THEME.LIME : THEME.BRASS,
      topBandHeight: 28,
      radius: 8,
      shadowOffset: 5,
    });
    const dossierImg = AssetLoader.get('scout_dossier_paper');
    if (dossierImg && typeof ctx.drawImage === 'function') {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(dx + 2, dy + 28, dw - 4, dh - 30, [0, 0, 6, 6]);
      ctx.clip();
      ctx.globalAlpha = 0.82;
      ctx.drawImage(dossierImg, dx + 2, dy + 28, dw - 4, dh - 30);
      ctx.restore();
    }
    drawText(ctx, t('portal.scout.dossier_hdr', { h: hitCount, r: reinforces.length }), dx + 14, dy + 14, {
      size: 12.5,
      bold: true,
      color: THEME.PAPER_INK,
      rawSize: true,
    });

    // 4A. 数据分析室渐进提示说明卡
    drawRoundRect(ctx, dx + 14, dy + 38, dw - 28, 52, 6, THEME.PAPER_WARM, 'rgba(26,25,23,0.22)', 1.2);
    drawText(ctx, hintLabel, dx + 24, dy + 51, {
      size: 12.5,
      bold: true,
      color: hintTier === 0 ? THEME.PAPER_MUTED : '#15803D',
      rawSize: true,
    });
    const tierDesc =
      hintTier === 3
        ? t('portal.scout.desc_lv5')
        : hintTier === 2
          ? t('portal.scout.desc_lv3')
          : hintTier === 1
            ? t('portal.scout.desc_lv1')
            : t('portal.scout.desc_lv0');
    drawWrappedText(ctx, tierDesc, dx + 24, dy + 65, dw - 48, 14, {
      size: 11,
      color: THEME.PAPER_MUTED,
      maxLines: 2,
    });

    // 4B. 3 份可撕开的「牛皮纸机密情报袋」（零 Emoji，矢量图标）
    const lineCn: Record<TacticalPitchLine, string> = { DEF: t('portal.zone.def'), MID: t('portal.zone.mid'), ATT: t('portal.zone.att') };
    const flapImg = AssetLoader.get('scout_flap_kraft');
    weaknesses.slice(0, 3).forEach((w, wi) => {
      const wy = dy + 96 + wi * 67;
      const cardX = dx + 14;
      const cardW = dw - 28;
      const cardH = 60;
      const isOpened = !!w.envelopeOpened || w.hit;
      const flipRem = this.scoutEnvelopeAnims[w.id] ?? 0;
      const unfoldScaleY = flipRem > 0 ? Math.max(0.15, Math.abs(Math.cos(((0.24 - flipRem) / 0.24) * Math.PI))) : 1;

      ctx.save();
      if (flipRem > 0) {
        ctx.translate(cardX + cardW * 0.5, wy + cardH * 0.5);
        ctx.scale(1, unfoldScaleY);
        ctx.translate(-(cardX + cardW * 0.5), -(wy + cardH * 0.5));
      }

      if (!isOpened) {
        const envCost = pts.nextEnvelopeCost;
        const canOpen = !isFinished && pointsLeft >= envCost;
        const envHov = canOpen && hits.isHovered(cardX, wy, cardW, cardH);
        drawRoundRect(ctx, cardX + 2, wy + 3, cardW, cardH, 6, 'rgba(18, 14, 10, 0.26)');
        if (flapImg && typeof ctx.drawImage === 'function') {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(cardX, wy, cardW, cardH, 6);
          ctx.clip();
          ctx.drawImage(flapImg, cardX - 6, wy - 10, cardW + 12, cardH + 20);
          ctx.fillStyle = !canOpen ? 'rgba(20, 16, 12, 0.42)' : envHov ? 'rgba(200, 242, 48, 0.14)' : 'rgba(28, 18, 8, 0.12)';
          ctx.fillRect(cardX, wy, cardW, cardH);
          ctx.restore();
          drawRoundRect(ctx, cardX, wy, cardW, cardH, 6, undefined, envHov ? THEME.LIME : '#5C4026', envHov ? 2.2 : 1.6);
        } else {
          drawRoundRect(ctx, cardX, wy, cardW, cardH, 6, envHov ? '#DFCFAF' : '#CCB68E', envHov ? THEME.LIME : '#5C4026', envHov ? 2.2 : 1.6);
        }
        ctx.strokeStyle = 'rgba(72, 48, 24, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cardX + 8, wy + 6);
        ctx.lineTo(cardX + cardW * 0.5, wy + 22);
        ctx.lineTo(cardX + cardW - 8, wy + 6);
        ctx.stroke();
        ctx.fillStyle = canOpen ? THEME.VERMILION : '#64748B';
        ctx.beginPath();
        ctx.arc(cardX + cardW * 0.5, wy + 19, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = THEME.INK_LINE;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        drawBadge(ctx, cardX + 10, wy + 8, 86, 20, t('portal.scout.env_title', { n: wi + 1 }), '#2C1D11', THEME.PAPER_CREAM);
        const tagBg = envHov ? '#14532D' : canOpen ? '#5C4026' : '#334155';
        const tagFg = envHov ? THEME.LIME : THEME.PAPER_CREAM;
        drawRoundRect(ctx, cardX + cardW - 96, wy + 8, 86, 20, 4, tagBg);
        drawIcon(ctx, 'book', cardX + cardW - 84, wy + 18, 11, tagFg);
        const envTagTxt = canOpen ? t('portal.scout.env_open', { c: envCost }) : pointsLeft > 0 ? t('portal.scout.env_need', { c: envCost }) : t('portal.scout.env_empty');
        drawText(ctx, envTagTxt, cardX + cardW - 46, wy + 18, {
          size: 11,
          bold: true,
          color: tagFg,
          align: 'center',
          rawSize: true,
        });
        drawText(ctx, t('portal.scout.env_sub'), cardX + cardW * 0.5, wy + 44, {
          size: 10.8,
          bold: true,
          color: canOpen ? '#3B2816' : '#57534E',
          align: 'center',
          rawSize: true,
        });

        if (canOpen) {
          hits.addTouchTarget(cardX, wy, cardW, cardH, () => {
            const r = league.openTacticalEnvelope(w.id);
            if (r.ok) {
              league.markTutorialStep('portal_scout');
              this.scoutEnvelopeAnims[w.id] = 0.24;
              SoundEngine.playPackRip();
              this.scoutNotice =
                (r.pointsLeft ?? 0) > 0
                  ? t('portal.scout.env_opened_rem', { c: r.cost ?? envCost, left: r.pointsLeft ?? 0 })
                  : t('portal.scout.env_opened_zero', { max: maxPoints });
              actions.onSave?.();
            } else {
              SoundEngine.playWarning();
              if (r.msg) this.scoutNotice = r.msg;
            }
          });
        }
      } else if (w.hit) {
        drawRoundRect(ctx, cardX, wy, cardW, cardH, 6, 'rgba(20, 83, 45, 0.14)', '#15803D', 1.8);
        drawRoundRect(ctx, cardX + 8, wy + 8, 58, 20, 4, '#15803D');
        drawIcon(ctx, 'check', cardX + 19, wy + 18, 10, THEME.LIME);
        drawText(ctx, t('portal.scout.hit_tag'), cardX + 43, wy + 18, { size: 10.5, bold: true, color: THEME.LIME, align: 'center', rawSize: true });
        const wDispName = oppPts.find(x => x.slotIdx === w.oppSlotIdx)?.name ?? w.playerName;
        drawText(ctx, fitText(ctx, `#${w.shirtNumber} ${wDispName} (${w.role}) · ${w.weaknessTitle}`, cardW - 78, 12, true), cardX + 72, wy + 18, {
          size: 12,
          bold: true,
          color: '#15803D',
          rawSize: true,
        });
        drawText(ctx, fitText(ctx, t('portal.scout.active_reward', { reward: w.rewardSummary }), cardW - 18, 11.5, true), cardX + 10, wy + 45, {
          size: 11.5,
          bold: true,
          color: '#15803D',
          rawSize: true,
        });
      } else {
        drawRoundRect(ctx, cardX, wy, cardW, cardH, 6, '#F7EFE0', THEME.BRASS, 1.5);
        const tagTxt =
          hintTier >= 3
            ? `#${w.shirtNumber} ${oppPts.find(x => x.slotIdx === w.oppSlotIdx)?.name ?? w.playerName}`
            : hintTier === 2
              ? t('portal.scout.role_tag', { role: w.role })
              : hintTier === 1
                ? t('portal.scout.line_clue', { line: lineCn[w.line] })
                : t('portal.scout.report_tag', { n: wi + 1 });
        const tagW = hintTier >= 3 ? 86 : 66;
        drawBadge(ctx, cardX + 8, wy + 7, tagW, 18, tagTxt, THEME.BG_DEEP, hintTier >= 2 ? THEME.LIME : THEME.BRASS);
        drawText(ctx, fitText(ctx, t('portal.scout.reward_prefix', { reward: w.rewardSummary }), cardW - tagW - 24, 10.5), cardX + tagW + 14, wy + 16, {
          size: 10.5,
          bold: true,
          color: '#8B5E12',
          rawSize: true,
        });
        drawWrappedText(ctx, w.dossierClue || w.weaknessDetail, cardX + 10, wy + 29, cardW - 20, 14, {
          size: 11,
          color: THEME.PAPER_INK,
          maxLines: 2,
        });
      }
      ctx.restore();
    });

    // 4C. 自适应行动账本（合并显示进攻走棋 + 我方加固 + 拆袋计数，支持 4~8 点动态行高）
    const logTop = dy + 306;
    const combinedEntries: Array<
      | { kind: 'attack'; order: number; mv: TacticalMoveRecord }
      | { kind: 'reinforce'; order: number; rec: TacticalReinforceRecord }
    > = [
      ...moves.map(mv => ({ kind: 'attack' as const, order: mv.moveIndex, mv })),
      ...reinforces.map(rec => ({ kind: 'reinforce' as const, order: rec.actionIndex, rec })),
    ].sort((a, b) => a.order - b.order);

    const logHeaderSuffix = combinedEntries.length > 6 ? t('portal.scout.log_recent', { tot: combinedEntries.length }) : '';
    drawText(ctx, t('portal.scout.log_hdr', { a: moves.length, d: reinforces.length, o: pts.openedCount, suf: logHeaderSuffix }), dx + 16, logTop, {
      size: 12.2,
      bold: true,
      color: THEME.PAPER_INK,
      rawSize: true,
    });

    if (combinedEntries.length > 0 && !isAnyAnimPlaying) {
      drawButton(ctx, hits, dx + dw - 96, logTop - 12, 80, 24, t('portal.scout.btn_replay'), () => {
        const latest = combinedEntries[combinedEntries.length - 1];
        if (latest.kind === 'attack') {
          this.tacticalBoardMode = 'attack';
          SoundEngine.playChalkStroke();
          launchMoveAnim(latest.mv);
        } else {
          this.tacticalBoardMode = 'reinforce';
          SoundEngine.playCraftSuccess();
          launchReinforceAnim(latest.rec);
        }
      }, { variant: 'gold', icon: 'play', fontSize: 11 });
    }

    const visibleEntries = combinedEntries.length > 6 ? combinedEntries.slice(-6) : combinedEntries;
    const totalSlotsToShow = Math.max(4, Math.min(6, visibleEntries.length + (pointsLeft > 0 ? 1 : 0)));
    const rowStep = totalSlotsToShow <= 4 ? 33 : totalSlotsToShow === 5 ? 27 : 23;
    const rowH = rowStep - 4;
    const badgeH = Math.min(18, rowH - 4);
    const badgeYOff = Math.floor((rowH - badgeH) / 2);

    for (let mi = 0; mi < totalSlotsToShow; mi++) {
      const ly = logTop + 16 + mi * rowStep;
      const item = visibleEntries[mi];
      const rowBg = !item
        ? 'rgba(26, 25, 23, 0.03)'
        : item.kind === 'reinforce'
          ? 'rgba(14, 116, 144, 0.11)'
          : item.mv.hit
            ? 'rgba(20, 83, 45, 0.12)'
            : 'rgba(26, 25, 23, 0.06)';
      const rowBorder = !item
        ? 'rgba(26, 25, 23, 0.16)'
        : item.kind === 'reinforce'
          ? '#0284C7'
          : item.mv.hit
            ? '#15803D'
            : 'rgba(26, 25, 23, 0.18)';
      drawRoundRect(ctx, dx + 14, ly, dw - 28, rowH, 5, rowBg, rowBorder, 1.1);

      const midRowY = ly + rowH * 0.5;
      if (item?.kind === 'attack') {
        const mv = item.mv;
        drawRoundRect(ctx, dx + 20, ly + badgeYOff, 50, badgeH, 4, mv.hit ? '#15803D' : '#475569');
        drawIcon(ctx, 'sword', dx + 30, midRowY, 9.5, mv.hit ? THEME.LIME : THEME.PAPER_CREAM);
        drawText(ctx, mv.hit ? t('portal.scout.tag_hit') : t('portal.scout.tag_miss'), dx + 52, midRowY, {
          size: 10,
          bold: true,
          color: mv.hit ? THEME.LIME : THEME.PAPER_CREAM,
          align: 'center',
          rawSize: true,
        });
        const mvUserDisp = userPts.find(x => x.slotIdx === mv.userSlotIdx)?.name ?? mv.userPlayerName;
        const mvOppDisp = oppPts.find(x => x.slotIdx === mv.oppSlotIdx)?.name ?? mv.oppPlayerName;
        drawText(
          ctx,
          fitText(ctx, `#${mv.userShirtNumber}${mvUserDisp} → #${mv.oppShirtNumber}${mvOppDisp} (${mv.oppRole})`, dw - 102, 11, true),
          dx + 76,
          midRowY,
          { size: 11, bold: true, color: mv.hit ? '#15803D' : THEME.PAPER_INK, rawSize: true }
        );
      } else if (item?.kind === 'reinforce') {
        const rec = item.rec;
        drawRoundRect(ctx, dx + 20, ly + badgeYOff, 50, badgeH, 4, '#0C4A6E');
        drawIcon(ctx, 'shield', dx + 30, midRowY, 9.5, '#7DD3FC');
        drawText(ctx, t('portal.scout.tag_guard'), dx + 52, midRowY, {
          size: 10,
          bold: true,
          color: '#7DD3FC',
          align: 'center',
          rawSize: true,
        });
        const recDisp = userPts.find(x => x.slotIdx === rec.userSlotIdx)?.name ?? rec.playerName;
        drawText(
          ctx,
          fitText(ctx, `#${rec.shirtNumber}${recDisp} (${rec.role}) · ${rec.buffSummary}`, dw - 102, 11, true),
          dx + 76,
          midRowY,
          { size: 11, bold: true, color: '#0369A1', rawSize: true }
        );
      } else {
        const usableSlot = mi < visibleEntries.length + pointsLeft;
        drawText(
          ctx,
          usableSlot ? t('portal.scout.slot_usable') : t('portal.scout.slot_spent'),
          dx + 22,
          midRowY,
          { size: 10.5, color: THEME.PAPER_MUTED, rawSize: true }
        );
      }
    }

    // 4D. 底部红利汇总与完成按钮
    const footY = dy + dh - 84;
    const buffParts: string[] = [];
    if (intel.v6DiscountZones?.length) {
      buffParts.push(`${intel.v6DiscountZones.map(z => (z === 'ATT' ? t('portal.zone.att') : z === 'MID' ? t('portal.zone.mid') : t('portal.zone.def'))).join('/')} -1TP`);
    }
    if ((intel.v6BonusStartTp ?? 0) > 0) buffParts.push(t('portal.scout.start_tp', { n: intel.v6BonusStartTp ?? 0 }));
    if (intel.v6SkillOverclock) buffParts.push(t('portal.scout.overclock'));
    if (reinforces.length > 0) buffParts.push(t('portal.scout.reinforce_cnt', { n: reinforces.length }));
    const summaryLine =
      buffParts.length > 0
        ? t('portal.scout.active_buffs', { buffs: buffParts.join(' · ') })
        : this.scoutNotice || t('portal.scout.default_notice');
    drawText(ctx, fitText(ctx, summaryLine, dw - 28, 12, true), dx + 14, footY + 11, {
      size: 12,
      bold: true,
      color: buffParts.length > 0 ? '#15803D' : THEME.PAPER_MUTED,
      rawSize: true,
    });

    drawButton(
      ctx,
      hits,
      dx + 14,
      footY + 28,
      dw - 28,
      44,
      isFinished ? t('portal.scout.btn_done') : t('portal.scout.btn_leave', { left: pointsLeft }),
      () => {
        SoundEngine.playClick();
        this.scoutModalOpen = false;
        this.selectedTacticalUserSlot = null;
        this.activeTacticalMoveAnim = null;
        this.activeTacticalReinforceAnim = null;
      },
      { variant: isFinished ? 'primary' : 'gold', icon: isFinished ? 'check' : undefined, fontSize: 14 }
    );

    ctx.restore();
  }

  /** 绘制三层通用黑白网点新闻配图（背景 + 中景 + 前景 1,000 种不重复组合，零 ctx.filter） */
  private drawNewsprintPhoto(
    ctx: CanvasRenderingContext2D,
    category: string | undefined,
    seed: number,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    ctx.fillStyle = '#DED3BC';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#1A1917';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    const pad = 3;
    const ix = x + pad;
    const iy = y + pad;
    const iw = Math.max(4, w - pad * 2);
    const ih = Math.max(4, h - pad * 2);

    const layers = getNewsPhotoLayers(category, seed);
    const bgImg = AssetLoader.get(layers.bg);
    const midImg = AssetLoader.get(layers.mid);
    const fgImg = AssetLoader.get(layers.fg);
    if (bgImg && typeof ctx.drawImage === 'function') {
      const srcW = bgImg.naturalWidth || bgImg.width || 640;
      const srcH = bgImg.naturalHeight || bgImg.height || 320;
      const scale = Math.max(iw / srcW, ih / srcH);
      const dw = srcW * scale;
      const dh = srcH * scale;
      const dx = ix + (iw - dw) / 2;
      const dy = iy + (ih - dh) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(ix, iy, iw, ih);
      ctx.clip();
      ctx.drawImage(bgImg, dx, dy, dw, dh);
      if (midImg) ctx.drawImage(midImg, dx, dy, dw, dh);
      if (fgImg) ctx.drawImage(fgImg, dx, dy, dw, dh);
      ctx.fillStyle = 'rgba(235, 226, 206, 0.08)';
      ctx.fillRect(ix, iy, iw, ih);
      ctx.restore();
    } else {
      ctx.fillStyle = '#2A2723';
      ctx.fillRect(ix, iy, iw, ih);
      drawText(ctx, 'PRESS WIRE', ix + iw / 2, iy + ih / 2, {
        size: 11,
        bold: true,
        color: '#D8CEB8',
        align: 'center',
        mono: true,
        rawSize: true,
      });
    }
    ctx.strokeStyle = 'rgba(26, 25, 23, 0.45)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(ix + 0.5, iy + 0.5, iw - 1, ih - 1);
  }

  /** 剪报模式下在可裁剪板块上绘制虚线剪刀框并注册一键剪报点击热区 */
  private drawClippableSectionOverlay(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    x: number,
    y: number,
    w: number,
    h: number,
    alreadyClipped: boolean,
    onClip: () => void
  ): void {
    const hov = hits.isHovered(x, y, w, h);
    ctx.save();
    ctx.fillStyle = alreadyClipped
      ? (hov ? 'rgba(21, 128, 61, 0.14)' : 'rgba(21, 128, 61, 0.07)')
      : (hov ? 'rgba(224, 58, 46, 0.14)' : 'rgba(224, 58, 46, 0.045)');
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = alreadyClipped ? '#15803D' : THEME.VERMILION;
    ctx.lineWidth = hov ? 2.6 : 1.8;
    ctx.setLineDash([7, 4]);
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.setLineDash([]);
    const tagW = alreadyClipped ? 98 : 88;
    const tagX = x + w - tagW - 6;
    const tagY = h <= 115 ? y + h - 26 : y + 6;
    drawRoundRect(ctx, tagX, tagY, tagW, 22, 3, alreadyClipped ? '#15803D' : THEME.VERMILION, '#1A1917', 1.3);
    drawText(ctx, alreadyClipped ? t('portal.clip.saved_tag') : t('portal.clip.cut_tag'), tagX + tagW / 2, tagY + 11, {
      size: 11,
      bold: true,
      color: '#FAF6EC',
      align: 'center',
      rawSize: true,
    });
    ctx.restore();
    hits.add(x, y, w, h, onClip);
  }

  /** 绘制单页新闻纸面（高质感暖灰纤维纸底 + 噪点 + 半调 + 老化边缘 + 经典报版内框） */
  private drawNewsprintSheet(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    isRightPage: boolean,
    grain: CanvasPattern | null,
    halftone: CanvasPattern | null
  ): void {
    // 桌面硬影（左页左下方投影，右页右下方投影）
    ctx.fillStyle = 'rgba(8, 14, 11, 0.48)';
    ctx.fillRect(x + (isRightPage ? 8 : 6), y + 8, w, h);

    // 老化新闻纸底色（左右两页微差，模拟真实折开受光差异）
    ctx.fillStyle = isRightPage ? '#ECE3CE' : '#F1E9D6';
    ctx.fillRect(x, y, w, h);

    // 强纸纹纤维噪点
    if (grain) {
      ctx.save();
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = grain;
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    }

    // 细微半调网点质感
    if (halftone) {
      ctx.save();
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = halftone;
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    }

    // 水平新闻纸纤维细纹
    ctx.save();
    ctx.strokeStyle = 'rgba(72, 54, 32, 0.032)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let fy = y + 10; fy < y + h - 6; fy += 11) {
      ctx.moveTo(x + 4, fy);
      ctx.lineTo(x + w - 4, fy);
    }
    ctx.stroke();
    ctx.restore();

    // 纸页泛黄边缘做旧框
    ctx.strokeStyle = 'rgba(110, 88, 52, 0.18)';
    ctx.lineWidth = 8;
    ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);

    // 经典报版细双线内边框（避开中缝侧以保持通栏感）
    ctx.strokeStyle = 'rgba(26, 25, 23, 0.26)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + (isRightPage ? 10 : 12), y + 10, w - 22, h - 20);

    // 外廓墨线
    ctx.strokeStyle = '#1A1917';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
  }

  private renderNewspaperLeftPageContent(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    issue: ReturnType<LeagueManager['getNewspaperIssues']>[number] | null,
    mx: number,
    my: number,
    halfW: number,
    mh: number,
    foldX: number,
    grain: CanvasPattern | null,
    halftone: CanvasPattern | null,
    interactive: boolean,
    actions: {
      onNavigate: (tab: NavRailTab, opts?: { tier?: number }) => void;
      onSave?: () => void;
      onToast?: (msg: string, color?: string) => void;
    }
  ): void {
    this.drawNewsprintSheet(ctx, mx, my, halfW, mh, false, grain, halftone);

    // 左页报头
    drawText(ctx, 'THE RETRY TIMES · EST. 1998', mx + 24, my + 24, {
      size: 11,
      bold: true,
      color: '#5C4D36',
      mono: true,
      rawSize: true,
    });
    drawText(ctx, t('portal.news.masthead'), mx + 24, my + 46, {
      size: 23,
      bold: true,
      color: '#1A1917',
    });
    drawText(
      ctx,
      issue ? t('portal.news.issue_date', { s: issue.season, r: issue.round }) : t('portal.news.issue_pending'),
      foldX - 22,
      my + 28,
      { size: 12, bold: true, color: '#1A1917', align: 'right', mono: true }
    );
    drawText(ctx, t('portal.news.price_tag'), foldX - 22, my + 47, {
      size: 11,
      color: '#5C4D36',
      align: 'right',
      rawSize: true,
    });

    // 经典报头粗细双横线
    ctx.strokeStyle = '#1A1917';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(mx + 22, my + 62);
    ctx.lineTo(foldX - 20, my + 62);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(26, 25, 23, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(mx + 22, my + 66);
    ctx.lineTo(foldX - 20, my + 66);
    ctx.stroke();

    const leftContentW = halfW - 46; // 454px
    if (!issue) {
      drawBadge(ctx, mx + 24, my + 78, 92, 22, t('portal.news.prep_badge'), THEME.VERMILION, THEME.PAPER_CREAM);
      drawText(ctx, t('portal.news.prep_headline'), mx + 24, my + 120, {
        size: 19,
        bold: true,
        color: '#1A1917',
      });
      this.drawNewsprintPhoto(ctx, 'match', 101, mx + 24, my + 146, leftContentW, 176);
      drawText(ctx, t('portal.news.prep_caption'), mx + 24, my + 332, {
        size: 11.5,
        color: '#5C4D36',
        rawSize: true,
      });
      drawWrappedText(
        ctx,
        t('portal.news.prep_body'),
        mx + 24,
        my + 362,
        leftContentW,
        24,
        { size: 14, color: '#2B261E', maxLines: 5 }
      );
    } else {
      const lead = issue.lead;
      const catLabelMap: Record<string, string> = {
        poach: t('portal.news.cat.poach'),
        growth: t('portal.news.cat.growth'),
        rivalry: t('portal.news.cat.rivalry'),
        world: t('portal.news.cat.world'),
        alumni: t('portal.news.cat.alumni'),
        scout: t('portal.news.cat.scout'),
        match: t('portal.news.cat.match'),
      };
      const catLabel = catLabelMap[lead.category] ?? t('portal.news.cat.match');
      drawBadge(ctx, mx + 24, my + 76, 86, 22, catLabel, lead.category === 'poach' ? THEME.VERMILION : '#1A1917', THEME.PAPER_CREAM);
      if (lead.statsBadge) {
        drawBadge(ctx, mx + 118, my + 76, 232, 22, lead.statsBadge, '#E1D5BC', '#1A1917');
      }

      drawWrappedText(ctx, lead.headline, mx + 24, my + 106, leftContentW, 25, {
        size: 19,
        bold: true,
        color: '#1A1917',
        maxLines: 2,
      });

      // 头版三层通用黑白球场新闻配图
      const leadPhotoSeed = issue.season * 31 + issue.round * 7;
      this.drawNewsprintPhoto(ctx, lead.category, leadPhotoSeed, mx + 24, my + 160, leftContentW, 158);
      drawText(
        ctx,
        t('portal.news.photo_cap', { s: issue.season, r: issue.round }),
        mx + 24,
        my + 328,
        { size: 11.5, color: '#5C4D36', rawSize: true }
      );

      ctx.strokeStyle = 'rgba(26, 25, 23, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(mx + 24, my + 340);
      ctx.lineTo(foldX - 22, my + 340);
      ctx.stroke();

      drawWrappedText(ctx, lead.summary, mx + 24, my + 350, leftContentW, 19, {
        size: 13.5,
        bold: true,
        color: '#8B5E12',
        maxLines: 2,
      });

      const hasActivePrompt = !!(lead.coachPrompt && !lead.coachPrompt.chosen);
      drawWrappedText(ctx, lead.body, mx + 24, my + 394, leftContentW, 20, {
        size: 13,
        color: '#23201A',
        maxLines: hasActivePrompt ? 3 : 6,
      });

      if (hasActivePrompt && lead.coachPrompt) {
        const cp = lead.coachPrompt;
        drawRoundRect(ctx, mx + 24, my + 462, leftContentW, 92, 4, 'rgba(26, 25, 23, 0.06)', '#1A1917', 1.4);
        drawText(ctx, fitText(ctx, t('portal.news.coach_q', { q: cp.question }), leftContentW - 24, 13, true), mx + 36, my + 482, {
          size: 13,
          bold: true,
          color: '#1A1917',
        });
        drawButton(ctx, hits, mx + 36, my + 502, 208, 38, cp.optA.label, () => {
          const r = league.answerNewsCoachPrompt(issue.round, 'A');
          actions.onSave?.();
          if (r.note) actions.onToast?.(r.note, THEME.LIME);
        }, { variant: 'primary', fontSize: 12.5 });
        drawButton(ctx, hits, mx + 258, my + 502, 208, 38, cp.optB.label, () => {
          const r = league.answerNewsCoachPrompt(issue.round, 'B');
          actions.onSave?.();
          if (r.note) actions.onToast?.(r.note, THEME.GOLD_LIGHT);
        }, { variant: 'ghost', fontSize: 12.5 });
      } else if (lead.coachPrompt?.chosen) {
        drawText(
          ctx,
          fitText(
            ctx,
            t('portal.news.coach_replied', { note: lead.coachPrompt.chosen === 'A' ? lead.coachPrompt.optA.effectNote : lead.coachPrompt.optB.effectNote }),
            leftContentW,
            12.5,
            true
          ),
          mx + 24,
          my + 536,
          { size: 12.5, bold: true, color: '#15803D' }
        );
      }

      if (lead.actionTab) {
        const navTarget: NavRailTab = lead.actionTab === 'league' ? 'league' : 'transfer_hub';
        const btnLabel =
          lead.category === 'poach'
            ? t('portal.news.btn_poach')
            : lead.actionTab === 'league'
              ? lead.actionTier
                ? t('portal.news.btn_tier', { tier: lead.actionTier })
                : t('portal.news.btn_league')
              : t('portal.news.btn_club');
        drawButton(ctx, hits, mx + 24, my + mh - 56, 224, 38, btnLabel, () => {
          this.closeNewspaperModalImmediate();
          actions.onNavigate(navTarget, lead.actionTab === 'league' && lead.actionTier ? { tier: lead.actionTier } : undefined);
        }, { variant: 'gold', fontSize: 13 });
      }

      if (interactive && this.newspaperClipMode) {
        const leadClipId = `clip_s${issue.season}_r${issue.round}_lead`;
        this.drawClippableSectionOverlay(
          ctx,
          hits,
          mx + 18,
          my + 70,
          halfW - 36,
          lead.actionTab ? mh - 134 : mh - 102,
          league.hasNewspaperClipping(leadClipId),
          () => {
            const res = league.saveNewspaperClipping(
              {
                id: leadClipId,
                season: issue.season,
                round: issue.round,
                tier: issue.tier,
                section: 'lead',
                category: lead.category,
                tag: catLabel,
                headline: lead.headline,
                summary: lead.summary,
                body: lead.body,
                statsBadge: lead.statsBadge,
                photoSeed: leadPhotoSeed,
              },
              true
            );
            SoundEngine.playPackRip();
            actions.onSave?.();
            actions.onToast?.(
              res.alreadyExists
                ? t('portal.news.clip_lead_exists')
                : res.pinnedToBoard
                  ? t('portal.news.clip_lead_pinned')
                  : t('portal.news.clip_lead_saved'),
              THEME.LIME
            );
          }
        );
      }
    }

    drawText(ctx, t('portal.news.a1_footer'), foldX - 22, my + mh - 20, {
      size: 11,
      color: '#6B5838',
      align: 'right',
      mono: true,
      rawSize: true,
    });
  }

  private renderNewspaperRightPageContent(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    issues: ReturnType<LeagueManager['getNewspaperIssues']>,
    issue: ReturnType<LeagueManager['getNewspaperIssues']>[number] | null,
    mx: number,
    my: number,
    mw: number,
    halfW: number,
    mh: number,
    foldX: number,
    grain: CanvasPattern | null,
    halftone: CanvasPattern | null,
    interactive: boolean,
    actions: {
      onNavigate: (tab: NavRailTab, opts?: { tier?: number }) => void;
      onSave?: () => void;
      onToast?: (msg: string, color?: string) => void;
    }
  ): void {
    this.drawNewsprintSheet(ctx, foldX, my, halfW, mh, true, grain, halftone);

    // 右页报头与往期/收起操作
    drawText(ctx, 'PYRAMID WIRE & SCOUTING DESK', foldX + 22, my + 24, {
      size: 10.5,
      bold: true,
      color: '#5C4D36',
      mono: true,
      rawSize: true,
    });
    drawText(ctx, t('portal.news.right_title'), foldX + 22, my + 46, {
      size: 17.5,
      bold: true,
      color: '#1A1917',
    });

    if (issues.length > 1) {
      drawButton(ctx, hits, mx + mw - 348, my + 16, 62, 34, t('portal.news.prev_issue'), () => {
        if (this.newspaperIssueIdx < issues.length - 1) this.newspaperIssueIdx += 1;
      }, { variant: 'ghost', disabled: this.newspaperIssueIdx >= issues.length - 1, fontSize: 12 });
      drawButton(ctx, hits, mx + mw - 282, my + 16, 62, 34, t('portal.news.next_issue'), () => {
        if (this.newspaperIssueIdx > 0) this.newspaperIssueIdx -= 1;
      }, { variant: 'ghost', disabled: this.newspaperIssueIdx <= 0, fontSize: 12 });
    }
    drawButton(
      ctx,
      hits,
      mx + mw - 214,
      my + 16,
      106,
      34,
      this.newspaperClipMode ? t('portal.news.clip_done') : t('portal.news.clip_btn'),
      () => {
        SoundEngine.playClick();
        this.newspaperClipMode = !this.newspaperClipMode;
      },
      { variant: this.newspaperClipMode ? 'lime' : 'gold', fontSize: 12.5 }
    );
    drawButton(ctx, hits, mx + mw - 102, my + 16, 80, 34, t('portal.news.close_btn'), () => {
      SoundEngine.playClick();
      this.startCloseNewspaperModal();
    }, { variant: 'primary', fontSize: 13, icon: 'close' });

    // 右页报头双横线（与左页对齐）
    ctx.strokeStyle = '#1A1917';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(foldX + 20, my + 62);
    ctx.lineTo(mx + mw - 22, my + 62);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(26, 25, 23, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(foldX + 20, my + 66);
    ctx.lineTo(mx + mw - 22, my + 66);
    ctx.stroke();

    const rightContentW = halfW - 44; // 456px
    if (issue && issue.briefs.length > 0) {
      issue.briefs.slice(0, 3).forEach((br, bi) => {
        const by = my + 78 + bi * 108;
        drawRoundRect(ctx, foldX + 22, by, rightContentW, 98, 3, 'rgba(26, 25, 23, 0.035)', 'rgba(26, 25, 23, 0.16)', 1);

        // 每条简讯配 1 张 104×76 三层通用黑白球场传真缩略图
        const brPhotoSeed = issue.season * 17 + issue.round * 13 + bi * 5 + 1;
        this.drawNewsprintPhoto(ctx, br.category, brPhotoSeed, foldX + 30, by + 11, 104, 76);

        const txtX = foldX + 144;
        const txtW = rightContentW - 130;
        drawWrappedText(ctx, br.headline, txtX, by + 18, txtW, 19, {
          size: 13.5,
          bold: true,
          color: '#1A1917',
          maxLines: 2,
        });
        drawWrappedText(ctx, br.summary, txtX, by + 58, txtW, 17, {
          size: 12,
          color: '#5A4C36',
          maxLines: 2,
        });
        if (!this.newspaperClipMode && br.actionTab === 'league' && br.actionTier) {
          const targetTier = br.actionTier;
          drawBadge(ctx, foldX + 22 + rightContentW - 96, by + 72, 88, 20, t('portal.news.ch_switch', { tier: targetTier }), '#1A1917', THEME.BRASS);
          if (interactive) {
            hits.add(foldX + 22, by, rightContentW, 98, () => {
              SoundEngine.playClick();
              this.closeNewspaperModalImmediate();
              actions.onNavigate('league', { tier: targetTier });
            });
          }
        }

        if (interactive && this.newspaperClipMode) {
          const brClipId = `clip_s${issue.season}_r${issue.round}_brief_${bi}`;
          this.drawClippableSectionOverlay(
            ctx,
            hits,
            foldX + 20,
            by - 2,
            rightContentW + 4,
            102,
            league.hasNewspaperClipping(brClipId),
            () => {
              const res = league.saveNewspaperClipping(
                {
                  id: brClipId,
                  season: issue.season,
                  round: issue.round,
                  tier: issue.tier,
                  section: 'brief',
                  category: br.category,
                  tag: t('portal.news.brief_tag'),
                  headline: br.headline,
                  summary: br.summary,
                  body: br.body || br.summary,
                  statsBadge: br.statsBadge,
                  photoSeed: brPhotoSeed,
                },
                true
              );
              SoundEngine.playPackRip();
              actions.onSave?.();
              actions.onToast?.(
                res.alreadyExists
                  ? t('portal.news.clip_brief_exists')
                  : res.pinnedToBoard
                    ? t('portal.news.clip_brief_pinned')
                    : t('portal.news.clip_brief_saved'),
                THEME.LIME
              );
            }
          );
        }
      });
    } else {
      const sampleBriefs: Array<{ cat: string; title: string; sub: string }> = [
        { cat: 'growth', title: t('portal.news.sample_1_t'), sub: t('portal.news.sample_1_s') },
        { cat: 'rivalry', title: t('portal.news.sample_2_t'), sub: t('portal.news.sample_2_s') },
        { cat: 'poach', title: t('portal.news.sample_3_t'), sub: t('portal.news.sample_3_s') },
      ];
      sampleBriefs.forEach((sb, bi) => {
        const by = my + 78 + bi * 108;
        drawRoundRect(ctx, foldX + 22, by, rightContentW, 98, 3, 'rgba(26, 25, 23, 0.035)', 'rgba(26, 25, 23, 0.16)', 1);
        this.drawNewsprintPhoto(ctx, sb.cat, 201 + bi * 19, foldX + 30, by + 11, 104, 76);
        drawText(ctx, sb.title, foldX + 144, by + 26, { size: 14, bold: true, color: '#1A1917' });
        drawWrappedText(ctx, sb.sub, foldX + 144, by + 48, rightContentW - 130, 18, {
          size: 12,
          color: '#5A4C36',
          maxLines: 2,
        });
      });
    }

    // 右下角：U21 金童榜报纸专栏框
    const gbY = my + 412;
    const gbH = 186;
    drawRoundRect(ctx, foldX + 22, gbY, rightContentW, gbH, 3, 'rgba(216, 168, 66, 0.11)', '#1A1917', 1.6);
    ctx.fillStyle = '#1A1917';
    ctx.fillRect(foldX + 22, gbY, rightContentW, 30);
    drawText(ctx, t('portal.news.u21_title'), foldX + 34, gbY + 15, {
      size: 13.5,
      bold: true,
      color: '#F1E9D6',
    });
    drawText(ctx, 'DATA LAB', foldX + 22 + rightContentW - 12, gbY + 15, {
      size: 11,
      bold: true,
      color: THEME.BRASS,
      align: 'right',
      mono: true,
      rawSize: true,
    });

    const gbList = league.getU21GoldenBoyLeaderboard(3);
    if (gbList.length > 0) {
      gbList.forEach((gb, gi) => {
        const gy = gbY + 46 + gi * 44;
        if (gi > 0) {
          ctx.strokeStyle = 'rgba(26, 25, 23, 0.16)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(foldX + 34, gy - 12);
          ctx.lineTo(foldX + 22 + rightContentW - 12, gy - 12);
          ctx.stroke();
        }
        drawBadge(
          ctx,
          foldX + 34,
          gy - 4,
          24,
          22,
          `${gi + 1}`,
          gi === 0 ? THEME.VERMILION : '#1A1917',
          THEME.PAPER_CREAM
        );
        drawText(
          ctx,
          fitText(ctx, t('portal.news.u21_row', { name: gb.name, age: gb.age, club: gb.clubName }), 246, 13, gb.isUser),
          foldX + 66,
          gy + 7,
          {
            size: 13,
            bold: gb.isUser,
            color: gb.isUser ? '#15803D' : '#1A1917',
          }
        );
        drawText(ctx, t('portal.news.u21_stat', { ca: gb.ca, g: gb.goals, a: gb.assists }), foldX + 22 + rightContentW - 14, gy + 7, {
          size: 12,
          bold: true,
          color: '#8B5E12',
          align: 'right',
          mono: true,
        });
      });
    } else {
      drawText(ctx, t('portal.news.u21_empty'), foldX + 22 + rightContentW / 2, gbY + 108, {
        size: 13,
        color: '#5C4D36',
        align: 'center',
      });
    }

    if (interactive && this.newspaperClipMode && gbList.length > 0) {
      const stCur = league.getState();
      const gbSeason = issue?.season ?? stCur.seasonNumber;
      const gbRound = issue?.round ?? stCur.currentRound;
      const gbTier = issue?.tier ?? (stCur.currentTier ?? 7);
      const gbClipId = `clip_s${gbSeason}_r${gbRound}_golden_boy`;
      const lines = gbList.map(
        (gb, idx) => t('portal.news.u21_clip_line', { i: idx + 1, name: gb.name, age: gb.age, club: gb.clubName, ca: gb.ca, g: gb.goals, a: gb.assists })
      );
      this.drawClippableSectionOverlay(
        ctx,
        hits,
        foldX + 20,
        gbY - 2,
        rightContentW + 4,
        gbH + 4,
        league.hasNewspaperClipping(gbClipId),
        () => {
          const res = league.saveNewspaperClipping(
            {
              id: gbClipId,
              season: gbSeason,
              round: gbRound,
              tier: gbTier,
              section: 'golden_boy',
              category: 'growth',
              tag: t('portal.news.u21_tag'),
              headline: t('portal.news.u21_hl', { s: gbSeason, r: gbRound }),
              summary: lines[0] || t('portal.news.u21_sum_fb'),
              body: lines.join('\n'),
              photoSeed: gbSeason * 23 + gbRound * 11,
              leaderboardLines: lines,
            },
            true
          );
          SoundEngine.playPackRip();
          actions.onSave?.();
          actions.onToast?.(
            res.alreadyExists
              ? t('portal.news.clip_u21_exists')
              : res.pinnedToBoard
                ? t('portal.news.clip_u21_pinned')
                : t('portal.news.clip_u21_saved'),
            THEME.LIME
          );
        }
      );
    }

    drawText(ctx, t('portal.news.a2_footer'), mx + mw - 24, my + mh - 20, {
      size: 11,
      color: '#6B5838',
      align: 'right',
      mono: true,
      rawSize: true,
    });
  }

  private renderNewspaperModal(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onNavigate: (tab: NavRailTab, opts?: { tier?: number }) => void;
      onSave?: () => void;
      onToast?: (msg: string, color?: string) => void;
    }
  ): void {
    const issues = league.getNewspaperIssues();
    const issue = issues[this.newspaperIssueIdx] ?? issues[0] ?? null;

    const openT = Math.min(1, Math.max(0.001, this.newspaperOpenAnim));
    const ease = easeOutCubic(openT);

    ctx.fillStyle = `rgba(10, 26, 20, ${(0.86 * ease).toFixed(3)})`;
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    hits.clear();

    const mx = 140;
    const my = 44;
    const mw = 1000;
    const mh = 632;
    const halfW = mw / 2; // 严格 5:5 左右对开（500px : 500px）
    const foldX = mx + halfW;

    if (!this.newspaperClosing) {
      // 点击报纸外围暗幕平滑合拢收起
      hits.add(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h, () => {
        SoundEngine.playClick();
        this.startCloseNewspaperModal();
      });
      // 阻断报纸本体区域冒泡到暗幕
      hits.add(mx, my, mw, mh, () => {});
    }

    // 物理翻报展开 / 合拢动效：左页居中折叠态 ⇄ 归位，右页沿中缝 foldX 水平翻开 ⇄ 对称合拢
    const leftSlideX = Math.round((1 - ease) * 190);
    const creaseX = foldX + leftSlideX;
    const rightScaleX = 0.03 + 0.97 * ease;
    const pageLiftSkew = Math.sin(ease * Math.PI) * -0.042;
    const grain = getPaperGrainPattern(ctx);
    const halftone = getHalftonePattern(ctx, false);

    const isFoldAnimating = this.newspaperClosing || this.newspaperOpenAnim < 0.995;
    const canUseSnap = isFoldAnimating && typeof document !== 'undefined' && typeof document.createElement === 'function';
    const snapPad = 16;
    const snapW = halfW + snapPad;
    const snapH = mh + snapPad;

    if (canUseSnap) {
      const cs = RENDER_METRICS.cacheScale;
      const snapKey = `${issue ? `${issue.season}_${issue.round}_${issue.lead.coachPrompt?.chosen ?? ''}` : 'empty'}_${this.newspaperIssueIdx}_${issues.length}_${cs}`;
      if (!this.newspaperLeftSnap || !this.newspaperRightSnap || this.newspaperSnapKey !== snapKey) {
        const offL = document.createElement('canvas');
        offL.width = Math.ceil(snapW * cs);
        offL.height = Math.ceil(snapH * cs);
        const lctx = offL.getContext('2d');

        const offR = document.createElement('canvas');
        offR.width = Math.ceil(snapW * cs);
        offR.height = Math.ceil(snapH * cs);
        const rctx = offR.getContext('2d');

        if (lctx && rctx) {
          lctx.scale(cs, cs);
          lctx.translate(-mx, -my);
          this.renderNewspaperLeftPageContent(
            lctx,
            new HitRegistry(),
            league,
            issue,
            mx,
            my,
            halfW,
            mh,
            foldX,
            getPaperGrainPattern(lctx),
            getHalftonePattern(lctx, false),
            false,
            actions
          );

          rctx.scale(cs, cs);
          rctx.translate(-foldX, -my);
          this.renderNewspaperRightPageContent(
            rctx,
            new HitRegistry(),
            league,
            issues,
            issue,
            mx,
            my,
            mw,
            halfW,
            mh,
            foldX,
            getPaperGrainPattern(rctx),
            getHalftonePattern(rctx, false),
            false,
            actions
          );

          this.newspaperLeftSnap = offL;
          this.newspaperRightSnap = offR;
          this.newspaperSnapKey = snapKey;
        }
      }
    }

    // ==================== 1. 左半版（A1 版 · 头版头条与现场黑白传真） ====================
    ctx.save();
    ctx.globalAlpha = Math.min(1, 0.25 + 0.75 * ease);
    ctx.translate(leftSlideX, 0);
    if (canUseSnap && this.newspaperLeftSnap) {
      ctx.drawImage(this.newspaperLeftSnap, mx, my, snapW, snapH);
    } else {
      this.renderNewspaperLeftPageContent(ctx, hits, league, issue, mx, my, halfW, mh, foldX, grain, halftone, !isFoldAnimating, actions);
    }
    ctx.restore();

    // ==================== 2. 右半版（沿中缝水平翻开 / 合拢，严格 5:5 对开） ====================
    ctx.save();
    ctx.globalAlpha = Math.min(1, 0.25 + 0.75 * ease);
    ctx.translate(creaseX, my);
    ctx.transform(rightScaleX, pageLiftSkew, 0, 1, 0, 0);
    ctx.translate(-foldX, -my);
    if (canUseSnap && this.newspaperRightSnap) {
      ctx.drawImage(this.newspaperRightSnap, foldX, my, snapW, snapH);
    } else {
      this.renderNewspaperRightPageContent(ctx, hits, league, issues, issue, mx, my, mw, halfW, mh, foldX, grain, halftone, !isFoldAnimating, actions);
    }

    // 翻页过程中的动态折页阴影（展开与合拢期间随角度自然过渡）
    if (ease < 0.99) {
      const foldShade = ctx.createLinearGradient(foldX, my, foldX + halfW, my);
      const shadeAlpha = (1 - ease) * 0.34;
      foldShade.addColorStop(0, `rgba(18, 16, 12, ${(shadeAlpha * 1.15).toFixed(3)})`);
      foldShade.addColorStop(0.45, `rgba(18, 16, 12, ${(shadeAlpha * 0.45).toFixed(3)})`);
      foldShade.addColorStop(1, 'rgba(18, 16, 12, 0)');
      ctx.fillStyle = foldShade;
      ctx.fillRect(foldX, my, halfW, mh);
    }
    ctx.restore();

    // ==================== 3. 5:5 中缝折痕（柔和压痕谷底阴影 + 虚线折线 + 纸脊高光） ====================
    ctx.save();
    ctx.globalAlpha = Math.min(1, 0.25 + 0.75 * ease);
    const valleyGrad = ctx.createLinearGradient(creaseX - 24, my, creaseX + 26, my);
    valleyGrad.addColorStop(0, 'rgba(36, 28, 16, 0)');
    valleyGrad.addColorStop(0.35, 'rgba(36, 28, 16, 0.09)');
    valleyGrad.addColorStop(0.5, 'rgba(20, 16, 10, 0.24)');
    valleyGrad.addColorStop(0.65, 'rgba(36, 28, 16, 0.08)');
    valleyGrad.addColorStop(1, 'rgba(36, 28, 16, 0)');
    ctx.fillStyle = valleyGrad;
    ctx.fillRect(creaseX - 24, my + 2, 50, mh - 4);

    // 清晰竖直虚线折痕
    ctx.strokeStyle = 'rgba(26, 25, 23, 0.36)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(creaseX, my + 4);
    ctx.lineTo(creaseX, my + mh - 4);
    ctx.stroke();
    ctx.setLineDash([]);

    // 右侧纸脊微高光
    ctx.strokeStyle = 'rgba(255, 252, 244, 0.58)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(creaseX + 1.5, my + 4);
    ctx.lineTo(creaseX + 1.5, my + mh - 4);
    ctx.stroke();
    ctx.restore();

    // 剪报模式顶部提示条
    if (this.newspaperClipMode && !isFoldAnimating) {
      const bannerW = 636;
      const bannerX = Math.round((THEME.W - bannerW) / 2);
      const bannerY = 8;
      drawRoundRect(ctx, bannerX, bannerY, bannerW, 30, 15, '#1B1610', THEME.VERMILION, 1.8);
      drawText(ctx, t('portal.news.clip_banner'), THEME.W / 2, bannerY + 15, {
        size: 12.5,
        bold: true,
        color: '#FAF3E1',
        align: 'center',
        rawSize: true,
      });
    }
  }
}
