/**
 * 页面 0：TitleScreen 发行级主视觉登录门户 + 2 步式建队向导弹窗
 * Step 1: 「俱乐部形象室」—— 命名 + 队徽模板 + 可切换主/客场球衣聚光灯预览（高归属感展示台）
 * Step 2: 「阵型与哲学 × 八卦星盘」—— 左侧放大星盘正上方局部（仅显已选阵型与打法，切换时带弹簧旋转），
 *         右侧阵型/打法选择 + 图形化五维雷达优劣势 + 代表技能与代表手牌预览
 */

import { ACHIEVEMENTS } from '../../../core/src/Achievements';
import { LeagueManager, NewSeasonOptions } from '../../../core/src/LeagueManager';
import { FICTIONAL_CLUBS } from '../../../core/src/PlayerPool';
import { generateFictionalClubName } from '../../../core/src/namePool';
import {
  INNER_RING_SYSTEMS,
  OUTER_RING_STYLES,
  STYLE_LABELS,
  STYLE_ORIGIN_PASSIVE,
  SYSTEM_LABELS,
  SYSTEM_ORIGIN_PASSIVE,
  V6_ACTIVE_SKILLS,
  V6_DIRECTIVES,
  V6_FUSION_KEYSTONES,
  V6_PASSIVE_MAP,
  V6_STYLE_PASSIVES,
} from '../../../core/src/v6';
import { FORMATION_SYSTEMS, getDefenseSystem } from '../../../engine/src/formations';
import { DefenseSystem, FormationName, TACTICAL_PRESETS, TacticalStyle } from '../../../engine/src/types';
import {
  ASTROLABE_STYLE_GLYPH,
  ASTROLABE_SYSTEM_GLYPH,
  ASTROLABE_ZONE_COLOR,
  ASTROLABE_ZONE_LABEL,
  drawAstrolabeBackdropAndRings,
  drawAstrolabeCircleNode,
  drawAstrolabeDiamondSkillNode,
  drawAstrolabeDirectiveNode,
  drawAstrolabePolarCircuitEdge,
  drawAstrolabeHexFusionNode,
  getAstrolabePassiveGlyph,
} from '../AstrolabeVisuals';
import { ArtAssetId, AssetLoader } from '../AssetLoader';
import {
  drawBadge,
  drawButton,
  drawChamferPanel,
  drawPrintCard,
  drawRoundRect,
  drawStamp,
  drawText,
  fitText,
  FONT,
  formatFunds,
  getHalftonePattern,
  getPaperGrainPattern,
  HitRegistry,
} from '../CanvasKit';
import { drawClubCrest, drawJerseyIcon } from '../ClubVisuals';
import { drawGameLogoEmblem, easeOutBack, easeOutCubic } from '../Motion';
import { getRunningVersion } from '../RuntimeInfo';
import { SoundEngine } from '../SoundEngine';
import { THEME, VIEWPORT } from '../Theme';
import { drawIcon, drawSkillGlyph } from '../VectorIcons';

const HOME_PRIMARY_PALETTE = ['#DC2626', '#2563EB', '#059669', '#EA580C', '#7C3AED', '#0284C7'];
const HOME_SECONDARY_PALETTE = ['#FACC15', '#F8FAFC', '#1E293B', '#38BDF8', '#F59E0B'];
const AWAY_PRIMARY_PALETTE = ['#F8FAFC', '#FACC15', '#38BDF8', '#0F172A', '#EC4899', '#10B981'];
const AWAY_SECONDARY_PALETTE = ['#0F172A', '#DC2626', '#2563EB', '#FACC15', '#F8FAFC'];
const SYS_TABS: DefenseSystem[] = ['4-back', '3-back', '5-back'];
const STYLE_LIST: TacticalStyle[] = ['tiki_taka', 'gegenpress', 'balanced', 'wing_play', 'counter', 'park_bus'];

const STYLE_BASE_RADAR: Record<TacticalStyle, [number, number, number, number, number]> = {
  // [控球组织, 前场逼抢, 防线稳固, 边路推进, 反击纵深]
  tiki_taka: [94, 72, 62, 64, 52],
  gegenpress: [70, 96, 56, 74, 78],
  wing_play: [66, 68, 60, 96, 72],
  counter: [46, 54, 78, 72, 96],
  park_bus: [38, 42, 96, 50, 76],
  balanced: [76, 72, 76, 72, 72],
};

const SYSTEM_RADAR_DELTA: Record<DefenseSystem, [number, number, number, number, number]> = {
  '4-back': [6, 4, 2, 4, 2],
  '3-back': [4, 10, -8, 12, 6],
  '5-back': [-8, -6, 14, -4, 10],
};

const STYLE_PROS_CONS: Record<TacticalStyle, { pros: string; cons: string }> = {
  tiki_taka: { pros: '阵地传导极强 · 肋部渗透破铁桶', cons: '防线偏高 · 怕高位疯狂反抢' },
  gegenpress: { pros: '抢断转换极快 · 压迫传控出球', cons: '体能消耗极大 · 身后易留空当' },
  wing_play: { pros: '双翼宽度拉满 · 传中造角能力强', cons: '中路密度略降 · 忌五后卫铁桶' },
  counter: { pros: '纵深直塞致命 · 专克高位逼抢', cons: '控球率偏低 · 面对铁桶难破门' },
  park_bus: { pros: '禁区封堵拉满 · 强队克星护盾多', cons: '进攻兵力有限 · 阵地推进较慢' },
  balanced: { pros: '攻守天平连携 · 单段双面全队+3且反噬减半', cons: '单点极限爆发略逊专精流派' },
};

const SYSTEM_NOTE: Record<DefenseSystem, string> = {
  '4-back': '四后卫攻守均衡',
  '3-back': '三后卫边翼前压',
  '5-back': '五后卫禁区铁闸',
};

interface TitlePosterDef {
  id: ArtAssetId;
  stageLabel: string;
  title: string;
  /** null=默认解锁(00老将登场), 7..1=升入对应级别解锁, 0=夺得超级联赛冠军解锁 */
  unlockTier: number | null;
  unlockHint: string;
}

const TITLE_POSTERS: TitlePosterDef[] = [
  { id: 'bg_title_00_veteran', stageLabel: '00 · 开局', title: '老将登场', unlockTier: null, unlockHint: '默认解锁' },
  { id: 'bg_title_01_amateur', stageLabel: 'T7 · 业余', title: '社区业余联赛', unlockTier: 7, unlockHint: '开启生涯解锁' },
  { id: 'bg_title_02_district', stageLabel: 'T6 · 地区', title: '地区联赛', unlockTier: 6, unlockHint: '升入第6级解锁' },
  { id: 'bg_title_03_tier5', stageLabel: 'T5 · 丙级', title: '丙级联赛', unlockTier: 5, unlockHint: '升入第5级解锁' },
  { id: 'bg_title_04_tier4', stageLabel: 'T4 · 乙级', title: '乙级联赛', unlockTier: 4, unlockHint: '升入第4级解锁' },
  { id: 'bg_title_05_tier3', stageLabel: 'T3 · 甲级', title: '甲级联赛', unlockTier: 3, unlockHint: '升入第3级解锁' },
  { id: 'bg_title_06_championship', stageLabel: 'T2 · 冠军', title: '冠军联赛', unlockTier: 2, unlockHint: '升入第2级解锁' },
  { id: 'bg_title_07_super', stageLabel: 'T1 · 超级', title: '超级联赛', unlockTier: 1, unlockHint: '升入第1级解锁' },
  { id: 'bg_title_08_dynasty', stageLabel: '王朝 · 捧杯', title: '超级联赛王朝', unlockTier: 0, unlockHint: '超级联赛夺冠解锁' },
];

export class TitleScreen {
  private selectedPosterIdx: number | null = null;
  private wizardOpen = false;
  private wizardStep: 1 | 2 = 1;
  private previewKitMode: 'home' | 'away' = 'home';
  private selectedClubId = FICTIONAL_CLUBS[0].id;
  private customName = FICTIONAL_CLUBS[0].name;
  private primaryColor = FICTIONAL_CLUBS[0].primaryColor;
  private secondaryColor = FICTIONAL_CLUBS[0].secondaryColor;
  private awayPrimaryColor = FICTIONAL_CLUBS[0].awayPrimaryColor || '#F8FAFC';
  private awaySecondaryColor = FICTIONAL_CLUBS[0].awaySecondaryColor || FICTIONAL_CLUBS[0].primaryColor;
  private formation: FormationName = '4-3-3';
  private sysTab: DefenseSystem = '4-back';
  private style: TacticalStyle = 'tiki_taka';
  private enterTime = 0;
  private ambientTime = 0;

  // Step 2 星盘震撼降临动画与弹簧旋转状态
  private step2AnimTime = 1.2;
  private outerRotOffset = 0;
  private outerRotVel = 0;
  private innerRotOffset = 0;
  private innerRotVel = 0;
  private rotFlashTimer = 0;
  private rotFlashRing: 'outer' | 'inner' = 'outer';

  public resetEnterAnim(): void {
    this.enterTime = 0;
  }

  public openNewSeasonWizard(): void {
    this.wizardStep = 1;
    this.previewKitMode = 'home';
    this.wizardOpen = true;
    this.step2AnimTime = 1.2;
    this.outerRotOffset = 0;
    this.outerRotVel = 0;
    this.innerRotOffset = 0;
    this.innerRotVel = 0;
    this.rotFlashTimer = 0;
  }

  public isAnimating(): boolean {
    if (!this.wizardOpen) return false;
    return (
      this.step2AnimTime < 1.05 ||
      Math.abs(this.outerRotOffset) > 0.002 ||
      Math.abs(this.outerRotVel) > 0.002 ||
      Math.abs(this.innerRotOffset) > 0.002 ||
      Math.abs(this.innerRotVel) > 0.002 ||
      this.rotFlashTimer > 0
    );
  }

  private enterStep2(): void {
    if (this.wizardStep === 2) return;
    this.wizardStep = 2;
    this.step2AnimTime = 0;
    this.outerRotOffset = Math.PI / 2.2;
    this.outerRotVel = -1.9;
    this.innerRotOffset = -Math.PI / 1.7;
    this.innerRotVel = 2.6;
    this.rotFlashTimer = 0.72;
    this.rotFlashRing = 'outer';
    SoundEngine.playAstrolabeLock();
  }

  private selectStyle(nextStyle: TacticalStyle): void {
    if (this.style === nextStyle) return;
    const prevIdx = Math.max(0, OUTER_RING_STYLES.indexOf(this.style));
    const nextIdx = Math.max(0, OUTER_RING_STYLES.indexOf(nextStyle));
    let delta = nextIdx - prevIdx;
    if (delta > 3) delta -= 6;
    if (delta < -3) delta += 6;
    if (delta === 0) delta = 1;
    this.style = nextStyle;
    this.outerRotOffset -= delta * (Math.PI / 3);
    this.outerRotVel = delta * 1.75;
    this.rotFlashTimer = 0.65;
    this.rotFlashRing = 'outer';
    SoundEngine.playAstrolabeRotate('outer');
  }

  private selectFormation(nextFm: FormationName): void {
    const prevSys = getDefenseSystem(this.formation);
    const nextSys = getDefenseSystem(nextFm);
    this.formation = nextFm;
    this.sysTab = nextSys;
    if (prevSys !== nextSys) {
      const prevIdx = Math.max(0, INNER_RING_SYSTEMS.indexOf(prevSys));
      const nextIdx = Math.max(0, INNER_RING_SYSTEMS.indexOf(nextSys));
      let delta = nextIdx - prevIdx;
      if (delta > 1) delta -= 3;
      if (delta < -1) delta += 3;
      if (delta === 0) delta = 1;
      this.innerRotOffset -= delta * ((2 * Math.PI) / 3);
      this.innerRotVel = delta * 2.2;
      this.rotFlashTimer = 0.65;
      this.rotFlashRing = 'inner';
      SoundEngine.playAstrolabeRotate('inner');
    } else {
      this.rotFlashTimer = Math.max(this.rotFlashTimer, 0.36);
      this.rotFlashRing = 'inner';
      SoundEngine.playClick();
    }
  }

  public update(dtSec: number): void {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    this.enterTime += dt;
    this.ambientTime += dt;

    if (this.wizardOpen && this.wizardStep === 2) {
      if (this.step2AnimTime < 1.5) {
        this.step2AnimTime += dt;
      }
      const stiffness = 175;
      const damping = 18.5;
      if (Math.abs(this.outerRotOffset) > 0.0005 || Math.abs(this.outerRotVel) > 0.0005) {
        const acc = -stiffness * this.outerRotOffset - damping * this.outerRotVel;
        this.outerRotVel += acc * dt;
        this.outerRotOffset += this.outerRotVel * dt;
        if (Math.abs(this.outerRotOffset) < 0.0015 && Math.abs(this.outerRotVel) < 0.015) {
          this.outerRotOffset = 0;
          this.outerRotVel = 0;
        }
      }
      if (Math.abs(this.innerRotOffset) > 0.0005 || Math.abs(this.innerRotVel) > 0.0005) {
        const acc = -stiffness * this.innerRotOffset - damping * this.innerRotVel;
        this.innerRotVel += acc * dt;
        this.innerRotOffset += this.innerRotVel * dt;
        if (Math.abs(this.innerRotOffset) < 0.0015 && Math.abs(this.innerRotVel) < 0.015) {
          this.innerRotOffset = 0;
          this.innerRotVel = 0;
        }
      }
      if (this.rotFlashTimer > 0) {
        this.rotFlashTimer = Math.max(0, this.rotFlashTimer - dt);
      }
    }
  }

  private selectTemplate(clubId: string): void {
    const tpl = FICTIONAL_CLUBS.find(c => c.id === clubId) || FICTIONAL_CLUBS[0];
    this.selectedClubId = tpl.id;
    this.customName = tpl.name;
    this.primaryColor = tpl.primaryColor;
    this.secondaryColor = tpl.secondaryColor;
    this.awayPrimaryColor = tpl.awayPrimaryColor || '#F8FAFC';
    this.awaySecondaryColor = tpl.awaySecondaryColor || tpl.primaryColor;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    league: LeagueManager,
    actions: {
      onContinue: () => void;
      onStartNewSeason: (opts: NewSeasonOptions) => void;
      onOpenPrologue?: () => void;
      onOpenMeta: () => void;
      onOpenRoster: () => void;
      onOpenHallOfFame: () => void;
      onResetSave?: () => void;
      onEditName?: (current: string, apply: (next: string) => void) => void;
      onOpenSettings?: () => void;
      onOpenSaveSlots?: () => void;
      onQuitApp?: () => void;
      activeSlotLabel?: string;
      hasSavedGame?: boolean;
    }
  ): void {
    const st = league.getState();
    const userClub = league.getUserClub();
    const hasActiveRun =
      (actions.hasSavedGame ?? true) &&
      (st.phase === 'REGULAR_SEASON' ||
        st.phase === 'SUMMER_WINDOW' ||
        st.phase === 'WINTER_WINDOW' ||
        st.phase === 'RE_DRAFT' ||
        st.phase === 'SEASON_END' ||
        (st.phase === 'INIT_DRAFT' && (userClub.squad.length > 0 || st.seasonNumber > 1)));
    const metaLv = league.getMetaLevels();
    const hof = st.hallOfFame;

    // 计算生涯最高解锁阶段（用于 9 张标题底图默认定位与解锁状态判定）
    const recordBestTier = (hof?.records ?? []).reduce((best, r) => Math.min(best, r.tier ?? 7), 7);
    const bestTier = Math.min(st.bestTierReached ?? 7, st.currentTier ?? 7, recordBestTier);
    const hasCareerProgress = hasActiveRun || (hof?.seasonsPlayed ?? 0) > 0;
    const hasSuperChamp = (hof?.records ?? []).some(r => r.isChampion && (r.tier ?? 7) === 1);
    const isPosterUnlocked = (def: TitlePosterDef): boolean => {
      if (def.unlockTier === null) return true;
      if (def.unlockTier === 0) return hasSuperChamp;
      return hasCareerProgress && bestTier <= def.unlockTier;
    };
    if (this.selectedPosterIdx === null) {
      if (hasSuperChamp) this.selectedPosterIdx = 8;
      else if (hasCareerProgress) this.selectedPosterIdx = Math.max(1, Math.min(7, 8 - bestTier));
      else this.selectedPosterIdx = 0;
    }
    const posterIdx = ((this.selectedPosterIdx % TITLE_POSTERS.length) + TITLE_POSTERS.length) % TITLE_POSTERS.length;
    const activePoster = TITLE_POSTERS[posterIdx];
    const posterUnlocked = isPosterUnlocked(activePoster);
    const posterImg = AssetLoader.get(activePoster.id) ?? AssetLoader.get('bg_title');

    // PITCH PRINT 非对称电影海报构图：优先渲染阶段演进主视觉底图（未解锁时置灰预览）
    ctx.save();
    ctx.fillStyle = '#0A1A14';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);

    if (posterImg && typeof ctx.drawImage === 'function') {
      ctx.save();
      if (!posterUnlocked) {
        if ('filter' in ctx) {
          ctx.filter = 'grayscale(100%) brightness(0.45) contrast(0.9)';
        }
        ctx.globalAlpha = 0.72;
      }
      const piw = posterImg.naturalWidth || posterImg.width || THEME.W;
      const pih = posterImg.naturalHeight || posterImg.height || THEME.H;
      const pScale = Math.max(VIEWPORT.w / piw, VIEWPORT.h / pih);
      const pdw = piw * pScale;
      const pdh = pih * pScale;
      ctx.drawImage(posterImg, THEME.W * 0.5 - pdw * 0.5, THEME.H * 0.5 - pdh * 0.5, pdw, pdh);
      ctx.restore();
      if (!posterUnlocked) {
        // 未解锁置灰遮罩（兼顾无 ctx.filter 的小游戏环境）
        ctx.fillStyle = 'rgba(10, 20, 18, 0.56)';
        ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
      }
      // 左侧 45% 温和暗角压底，保障菜单与卡片绝对高对比度
      const leftScrim = ctx.createLinearGradient(VIEWPORT.left, 0, VIEWPORT.left + VIEWPORT.w * 0.52, 0);
      leftScrim.addColorStop(0, 'rgba(10, 26, 20, 0.72)');
      leftScrim.addColorStop(0.75, 'rgba(10, 26, 20, 0.35)');
      leftScrim.addColorStop(1, 'rgba(10, 26, 20, 0)');
      ctx.fillStyle = leftScrim;
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w * 0.55, VIEWPORT.h);
    } else {
      // 底图尚未加载完成时的纯 Canvas 2D 兜底背景
      const bgGrad = ctx.createRadialGradient(THEME.W * 0.72, THEME.H * 0.34, 40, THEME.W * 0.65, THEME.H * 0.45, VIEWPORT.w * 0.75);
      bgGrad.addColorStop(0, '#1D4535');
      bgGrad.addColorStop(0.50, THEME.BG_MID);
      bgGrad.addColorStop(1, '#07120D');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
      const ht = getHalftonePattern(ctx, true);
      if (ht) {
        ctx.save();
        ctx.globalAlpha = 0.50;
        ctx.fillStyle = ht;
        ctx.fillRect(THEME.W * 0.42, VIEWPORT.top, VIEWPORT.right - THEME.W * 0.42, VIEWPORT.h);
        ctx.restore();
      }
      this.drawVeteranTunnelHero(ctx, this.ambientTime);
    }

    for (let pi = 0; pi < 16; pi++) {
      const px = VIEWPORT.left + (((pi * 103 + Math.sin(this.ambientTime * 0.55 + pi) * 18) % VIEWPORT.w) + VIEWPORT.w) % VIEWPORT.w;
      const py = VIEWPORT.bottom - ((this.ambientTime * (30 + (pi % 4) * 12) + pi * 71) % VIEWPORT.h);
      const pa = 0.16 + 0.18 * Math.sin(this.ambientTime * 2.0 + pi);
      ctx.fillStyle = pi % 3 === 0
        ? `rgba(224, 58, 46, ${Math.max(0.06, pa).toFixed(2)})`
        : pi % 3 === 1
        ? `rgba(200, 242, 48, ${Math.max(0.06, pa).toFixed(2)})`
        : `rgba(216, 168, 66, ${Math.max(0.06, pa).toFixed(2)})`;
      const sz = 3 + (pi % 2) * 2;
      ctx.fillRect(px, py, sz, sz);
    }
    ctx.restore();

    const pTitle = easeOutCubic(Math.min(1, this.enterTime / 0.35));
    const pLogo = easeOutBack(Math.min(1, this.enterTime / 0.45));
    const pCard = easeOutBack(Math.min(1, Math.max(0, (this.enterTime - 0.1) / 0.42)));
    const pBtns = easeOutCubic(Math.min(1, Math.max(0, (this.enterTime - 0.18) / 0.38)));

    let toolRightX = VIEWPORT.bleedX > 20 ? Math.min(VIEWPORT.right - 28, THEME.W + 124) : 1256;
    if (actions.onQuitApp) {
      toolRightX -= 88;
      drawButton(ctx, hits, toolRightX, 20, 88, 44, '退出', actions.onQuitApp, { variant: 'ghost', fontSize: 13.5 });
      toolRightX -= 10;
    }
    if (actions.onOpenSettings) {
      toolRightX -= 96;
      drawButton(ctx, hits, toolRightX, 20, 96, 44, '设置', actions.onOpenSettings, { variant: 'ghost', fontSize: 13.5, icon: 'gear' });
      toolRightX -= 10;
    } else {
      toolRightX -= 114;
      drawButton(ctx, hits, toolRightX, 20, 114, 44, SoundEngine.getAudioModeLabel(), () => {
        SoundEngine.cycleAudioMode();
      }, { variant: 'ghost', fontSize: 13.5, icon: SoundEngine.muted ? 'sound_off' : 'sound_on' });
      toolRightX -= 10;
    }
    if (actions.onOpenSaveSlots) {
      toolRightX -= 126;
      drawButton(ctx, hits, toolRightX, 20, 126, 44, actions.activeSlotLabel || '存档位 1', actions.onOpenSaveSlots, { variant: 'gold', fontSize: 13.5 });
      toolRightX -= 10;
    }
    if (hasActiveRun && actions.onResetSave) {
      toolRightX -= 104;
      drawButton(ctx, hits, toolRightX, 20, 104, 44, '重置存档', actions.onResetSave, { variant: 'ghost', fontSize: 13.5 });
    }

    // 左侧非对称主视觉专栏（宽屏自适应向左舒展，让右侧海报主视觉完整展示）
    const leftX = VIEWPORT.bleedX > 20 ? Math.max(VIEWPORT.left + 42, -24) : 68;
    const dockInnerW = 580;
    const dockPadX = 20;
    const dockPadY = 18;
    const dockW = dockInnerW + dockPadX * 2;
    const dockX = leftX;
    const tyOff = Math.round((1 - pTitle) * 18);

    ctx.save();
    ctx.globalAlpha = pTitle;
    drawStamp(ctx, '2026 · GRASSROOTS', leftX + 86, 100 + tyOff, THEME.LIME, -2, 0.84, THEME.BG_PANEL);
    drawText(ctx, 'TACTICAL ROGUELIKE FOOTBALL', leftX + 186, 100 + tyOff, {
      size: 13,
      bold: true,
      color: THEME.TX2,
      mono: true,
    });

    const logoSize = hasActiveRun ? 176 : 186;
    const logoCenterY = (hasActiveRun ? 236 : 244) + tyOff;
    ctx.save();
    ctx.translate(leftX + dockW / 2, logoCenterY);
    ctx.scale(pLogo, pLogo);
    drawGameLogoEmblem(ctx, 0, 0, logoSize, this.ambientTime, 'showcase');
    ctx.restore();
    ctx.restore();

    const cyOff = Math.round((1 - pCard) * 16);
    const floatY = Math.round(Math.sin(this.ambientTime * 1.6) * 1.2);
    const dockY = (hasActiveRun ? 386 : 404) + cyOff + floatY;
    const row1H = hasActiveRun ? 116 : 64;
    const rowGap = 16;
    const row2H = 48;
    const dockH = dockPadY * 2 + row1H + rowGap + row2H;

    ctx.save();
    ctx.globalAlpha = Math.max(0.05, Math.min(1, pCard));

    const slotLbl = actions.activeSlotLabel || '存档位 1';
    const tab1W = 148;
    const tabH = 34;
    const tabY = dockY - tabH + 4;
    drawRoundRect(ctx, dockX + 16, tabY, tab1W, tabH + 8, 3, THEME.PAPER_CREAM, THEME.INK_LINE, 2.5);
    drawText(ctx, slotLbl, dockX + 16 + tab1W / 2, tabY + 17, {
      size: 13.5,
      bold: true,
      color: THEME.PAPER_INK,
      align: 'center',
    });
    if (actions.onOpenSaveSlots) {
      hits.addTouchTarget(dockX + 16, tabY - 4, tab1W, 44, () => {
        SoundEngine.playClick();
        actions.onOpenSaveSlots!();
      });
      const tab2X = dockX + 16 + tab1W + 8;
      drawRoundRect(ctx, tab2X, tabY + 4, 118, tabH + 4, 3, THEME.BG_CARD_DARK, THEME.INK_LINE, 2.0);
      drawText(ctx, '切换槽位 ⇄', tab2X + 59, tabY + 19, {
        size: 13,
        bold: true,
        color: THEME.TX1,
        align: 'center',
      });
      hits.addTouchTarget(tab2X, tabY - 4, 118, 44, () => {
        SoundEngine.playClick();
        actions.onOpenSaveSlots!();
      });
    }

    drawPrintCard(ctx, dockX, dockY, dockW, dockH, {
      paper: true,
      topBandColor: THEME.VERMILION,
      radius: 3,
      shadowOffset: 6,
      lineWidth: 3,
    });
    const grain = getPaperGrainPattern(ctx);
    if (grain) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = grain;
      ctx.fillRect(dockX + 4, dockY + 8, dockW - 8, dockH - 12);
      ctx.restore();
    }

    const innerX = dockX + dockPadX;
    const row1Y = dockY + dockPadY + 4;

    if (hasActiveRun) {
      const standings = league.getStandings();
      const myRank = standings.findIndex(r => r.isUser) + 1;
      const tierInfo = league.getCurrentTierInfo();
      const totalRounds = league.getTotalRegularRounds();
      const phaseText =
        st.phase === 'INIT_DRAFT' ? `${tierInfo.shortLabel} · 核心开包 (${userClub.squad.length}/11人)` :
        st.phase === 'SUMMER_WINDOW' ? `${tierInfo.shortLabel} · 夏季转会窗 (${userClub.squad.length}/26人)` :
        st.phase === 'WINTER_WINDOW' ? `${tierInfo.shortLabel} · 冬季转会窗 · 第 ${st.currentRound}/${totalRounds} 轮` :
        st.phase === 'RE_DRAFT' ? `${tierInfo.shortLabel} · 第 ${st.currentRound} 轮赛后补强` :
        `${tierInfo.shortLabel} · 第 ${st.currentRound}/${totalRounds} 轮 · 第 ${myRank} 名`;

      drawRoundRect(ctx, innerX, row1Y, dockInnerW, row1H, 3, THEME.PAPER_WARM, THEME.INK_LINE, 2);
      drawClubCrest(ctx, innerX + 50, row1Y + row1H / 2, 28, userClub);
      drawText(ctx, fitText(ctx, `第 ${st.seasonNumber} 赛季 · ${userClub.name}`, dockInnerW - 280, 21, true), innerX + 94, row1Y + 40, {
        size: 21,
        bold: true,
        color: THEME.PAPER_INK,
      });
      drawText(ctx, fitText(ctx, `${phaseText} · ${userClub.formation}`, dockInnerW - 280, 14), innerX + 94, row1Y + 74, {
        size: 14,
        bold: true,
        color: THEME.PAPER_MUTED,
      });
      drawStamp(ctx, `S${st.seasonNumber} 在任`, innerX + dockInnerW - 216, row1Y + 26, THEME.VERMILION, -7, 0.85);
      drawButton(ctx, hits, innerX + dockInnerW - 166, row1Y + (row1H - 52) / 2, 152, 52, '继续赛季', actions.onContinue, {
        variant: 'primary',
        fontSize: 16,
        icon: 'play',
      });
    } else {
      drawButton(ctx, hits, innerX, row1Y, dockInnerW, row1H, '开始新赛季', () => {
        if (!league.isPrologueCompleted() && actions.onOpenPrologue) {
          actions.onOpenPrologue();
        } else {
          this.openNewSeasonWizard();
        }
      }, { variant: 'primary', fontSize: 20, icon: 'sparkle' });
    }
    ctx.restore();

    const row2Y = row1Y + row1H + rowGap;
    const dockBtnW = Math.floor((dockInnerW - 24) / 3);
    const dockGap = 12;
    ctx.save();
    ctx.globalAlpha = Math.max(0.05, Math.min(1, pBtns));
    drawButton(ctx, hits, innerX, row2Y, dockBtnW, row2H, `教练天赋 (${st.metaPointsTotal})`, actions.onOpenMeta, {
      variant: 'ghost',
      fontSize: 14,
      icon: 'talent',
    });
    drawButton(ctx, hits, innerX + dockBtnW + dockGap, row2Y, dockBtnW, row2H, '我的球队', actions.onOpenRoster, {
      variant: 'ghost',
      fontSize: 14,
      icon: 'tactics',
    });
    const trophyCount = Object.values(league.getHallOfFame().trophies ?? {}).filter(t => t.count > 0).length;
    drawButton(
      ctx,
      hits,
      innerX + (dockBtnW + dockGap) * 2,
      row2Y,
      dockBtnW,
      row2H,
      `荣誉馆 (${trophyCount}杯·${hof?.unlockedAchievements.length ?? 0}成就)`,
      actions.onOpenHallOfFame,
      {
        variant: 'ghost',
        fontSize: 13.5,
        icon: 'trophy',
      }
    );
    ctx.restore();

    if (!this.wizardOpen) {
      // 右下角：9 阶段主视觉海报手动左右切换预览条（未解锁时显示置灰锁定提示）
      const rightCorner = VIEWPORT.bleedX > 20 ? Math.min(VIEWPORT.right - 26, THEME.W + 124) : THEME.W - 14;
      const barW = 342;
      const barH = 40;
      const barX = rightCorner - barW;
      const barY = THEME.H - 86;
      drawRoundRect(
        ctx,
        barX,
        barY,
        barW,
        barH,
        6,
        posterUnlocked ? 'rgba(10, 26, 20, 0.86)' : 'rgba(18, 22, 24, 0.90)',
        posterUnlocked ? THEME.BORDER_GOLD : 'rgba(148, 163, 184, 0.45)',
        1.5
      );
      drawButton(ctx, hits, barX + 4, barY + 4, 34, 32, '◀', () => {
        this.selectedPosterIdx = (posterIdx - 1 + TITLE_POSTERS.length) % TITLE_POSTERS.length;
      }, { variant: 'ghost', fontSize: 13 });
      drawButton(ctx, hits, barX + barW - 38, barY + 4, 34, 32, '▶', () => {
        this.selectedPosterIdx = (posterIdx + 1) % TITLE_POSTERS.length;
      }, { variant: 'ghost', fontSize: 13 });

      const midX = barX + barW / 2;
      const titleLabel = posterUnlocked
        ? `${activePoster.stageLabel} · ${activePoster.title}`
        : `🔒 ${activePoster.stageLabel} · ${activePoster.title}`;
      drawText(ctx, fitText(ctx, titleLabel, barW - 92, 12.5, true), midX, barY + 14, {
        size: 12.5,
        bold: true,
        color: posterUnlocked ? THEME.GOLD_LIGHT : '#94A3B8',
        align: 'center',
      });
      const subLabel = posterUnlocked
        ? `主视觉 ${posterIdx + 1}/${TITLE_POSTERS.length} · 已解锁`
        : `未解锁 · ${activePoster.unlockHint} (${posterIdx + 1}/${TITLE_POSTERS.length})`;
      drawText(ctx, fitText(ctx, subLabel, barW - 92, 11), midX, barY + 30, {
        size: 11,
        color: posterUnlocked ? THEME.TX2 : '#64748B',
        align: 'center',
      });

      const verText = getRunningVersion();
      const verW = Math.max(132, verText.length * 7.2 + 24);
      drawRoundRect(ctx, rightCorner - verW, THEME.H - 38, verW, 28, 3, THEME.BG_CARD_DARK, THEME.INK_LINE, 2);
      drawText(ctx, verText, rightCorner - 10, THEME.H - 24, {
        size: 12,
        color: THEME.TX2,
        align: 'right',
        mono: true,
      });
    }

    if (this.wizardOpen) {
      this.renderWizardModal(ctx, hits, metaLv, actions);
    }
  }

  /**
   * 标题页右侧主视觉：38 岁老将 #10 队长走出球员通道（粗墨线 + 硬二分阴影 + 球场探照光 + 雨丝）
   */
  private drawVeteranTunnelHero(ctx: CanvasRenderingContext2D, t: number): void {
    ctx.save();
    ctx.translate(770, 96);
    const scale = 1.06;
    ctx.scale(scale, scale);

    // 混凝土球员通道透视框
    ctx.fillStyle = '#07120D';
    ctx.strokeStyle = THEME.INK_LINE;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 588);
    ctx.lineTo(86, 62);
    ctx.lineTo(368, 62);
    ctx.lineTo(454, 588);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 远端球场绿茵与强光通道口
    ctx.fillStyle = THEME.BG_PITCH_ALT;
    ctx.beginPath();
    ctx.moveTo(100, 82);
    ctx.lineTo(354, 82);
    ctx.lineTo(386, 405);
    ctx.lineTo(68, 405);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(244, 239, 228, 0.11)';
    ctx.beginPath();
    ctx.moveTo(114, 96);
    ctx.lineTo(340, 96);
    ctx.lineTo(366, 386);
    ctx.lineTo(88, 386);
    ctx.closePath();
    ctx.fill();

    // 探照灯炫光光晕（无 shadowBlur）
    ctx.fillStyle = 'rgba(244, 239, 228, 0.55)';
    ctx.beginPath();
    ctx.arc(166, 140, 22, 0, Math.PI * 2);
    ctx.arc(288, 140, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(200, 242, 48, 0.24)';
    ctx.beginPath();
    ctx.arc(227, 130, 34 + Math.sin(t * 2) * 2, 0, Math.PI * 2);
    ctx.fill();

    // 雨丝斜线
    ctx.strokeStyle = 'rgba(244, 239, 228, 0.24)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    const rainPts: Array<[number, number, number]> = [
      [78, 118, 55], [148, 76, 65], [326, 92, 68], [394, 148, 62], [118, 256, 58], [352, 236, 64],
    ];
    for (const [rx, ry, rlen] of rainPts) {
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 14, ry + rlen);
      ctx.stroke();
    }

    // 双腿与球袜
    ctx.fillStyle = THEME.INK_LINE;
    ctx.strokeStyle = THEME.HARD_SHADOW;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(186, 412); ctx.lineTo(173, 566); ctx.lineTo(206, 566); ctx.lineTo(220, 424); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(240, 424); ctx.lineTo(256, 566); ctx.lineTo(290, 566); ctx.lineTo(274, 412); ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 球裤
    ctx.fillStyle = THEME.PAPER_INK;
    ctx.beginPath();
    ctx.moveTo(166, 352); ctx.lineTo(292, 352); ctx.lineTo(284, 430);
    ctx.lineTo(234, 430); ctx.lineTo(229, 396); ctx.lineTo(223, 430); ctx.lineTo(173, 430);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 手臂
    ctx.fillStyle = '#C78B5D';
    ctx.strokeStyle = THEME.INK_LINE;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(133, 294); ctx.lineTo(122, 372); ctx.lineTo(148, 377); ctx.lineTo(162, 298); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(296, 298); ctx.lineTo(308, 377); ctx.lineTo(334, 372); ctx.lineTo(323, 294); ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 红色 10 号球衣躯干 + 二分硬阴影
    ctx.fillStyle = THEME.VERMILION;
    ctx.strokeStyle = THEME.INK_LINE;
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(146, 206); ctx.lineTo(183, 182); ctx.lineTo(273, 182); ctx.lineTo(310, 206);
    ctx.lineTo(326, 294); ctx.lineTo(292, 300); ctx.lineTo(284, 244); ctx.lineTo(284, 358);
    ctx.lineTo(172, 358); ctx.lineTo(172, 244); ctx.lineTo(164, 300); ctx.lineTo(130, 294);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#9E2219';
    ctx.beginPath();
    ctx.moveTo(172, 244); ctx.lineTo(226, 238); ctx.lineTo(220, 358); ctx.lineTo(172, 358); ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 球衣背面大号 #10
    ctx.save();
    ctx.font = `italic 900 72px ${THEME.DISPLAY_FONT_NUM}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = THEME.INK_LINE;
    ctx.strokeText('10', 228, 282);
    ctx.fillStyle = THEME.PAPER_CREAM;
    ctx.fillText('10', 228, 282);
    ctx.restore();

    // 左臂荧光绿队长袖标 'C'
    ctx.save();
    ctx.translate(150, 262);
    ctx.rotate(-0.18);
    ctx.fillStyle = THEME.LIME;
    ctx.strokeStyle = THEME.INK_LINE;
    ctx.lineWidth = 3;
    ctx.fillRect(-16, -9, 32, 18);
    ctx.strokeRect(-16, -9, 32, 18);
    drawText(ctx, 'C', 0, 1, { size: 13, bold: true, color: THEME.PAPER_INK, align: 'center', rawSize: true });
    ctx.restore();

    // 颈部与头部剪影 + 轮廓亮边
    ctx.fillStyle = '#9B633B';
    ctx.strokeStyle = THEME.INK_LINE;
    ctx.lineWidth = 4;
    ctx.fillRect(212, 154, 32, 32);
    ctx.strokeRect(212, 154, 32, 32);

    ctx.fillStyle = THEME.INK_LINE;
    ctx.beginPath();
    ctx.moveTo(200, 124);
    ctx.bezierCurveTo(200, 92, 256, 92, 256, 124);
    ctx.bezierCurveTo(256, 152, 244, 164, 228, 164);
    ctx.bezierCurveTo(212, 164, 200, 152, 200, 124);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(244, 239, 228, 0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(205, 114);
    ctx.quadraticCurveTo(228, 96, 251, 114);
    ctx.stroke();

    // 漫画动势速度线
    ctx.strokeStyle = THEME.LIME;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(88, 248); ctx.lineTo(123, 242);
    ctx.moveTo(368, 252); ctx.lineTo(336, 246);
    ctx.moveTo(98, 318); ctx.lineTo(126, 316);
    ctx.stroke();

    ctx.restore();
  }

  private renderWizardModal(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    metaLv: { scout: number; finance: number; [key: string]: number },
    actions: {
      onStartNewSeason: (opts: NewSeasonOptions) => void;
      onEditName?: (current: string, apply: (next: string) => void) => void;
    }
  ): void {
    hits.clear();

    // 全屏 PITCH PRINT 战术指挥室底板（铺满宽屏 VIEWPORT，彻底摆脱小弹窗局促感）
    ctx.save();
    ctx.fillStyle = THEME.BG_DEEP;
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    const bgGlow = ctx.createRadialGradient(
      this.wizardStep === 2 ? THEME.W * 0.28 : THEME.W * 0.24,
      THEME.H * 0.45,
      40,
      THEME.W * 0.5,
      THEME.H * 0.5,
      VIEWPORT.w * 0.72
    );
    bgGlow.addColorStop(0, this.wizardStep === 2 ? 'rgba(34, 211, 238, 0.12)' : 'rgba(216, 168, 66, 0.10)');
    bgGlow.addColorStop(0.55, 'rgba(13, 35, 27, 0.65)');
    bgGlow.addColorStop(1, 'rgba(7, 18, 13, 0.96)');
    ctx.fillStyle = bgGlow;
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);

    const ht = getHalftonePattern(ctx, true);
    if (ht) {
      ctx.save();
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = ht;
      ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
      ctx.restore();
    }

    // 顶部全宽导航头栏 (y: 0..66)
    ctx.fillStyle = THEME.BG_PANEL;
    ctx.fillRect(VIEWPORT.left, 0, VIEWPORT.w, 66);
    ctx.fillStyle = THEME.BRASS;
    ctx.fillRect(VIEWPORT.left, 0, VIEWPORT.w, 4);
    ctx.fillStyle = THEME.INK_LINE;
    ctx.fillRect(VIEWPORT.left, 64, VIEWPORT.w, 2.5);
    ctx.restore();

    const padX = VIEWPORT.bleedX > 24 ? Math.max(VIEWPORT.left + 24, -48) : 22;
    const rightEdge = VIEWPORT.bleedX > 24 ? Math.min(VIEWPORT.right - 24, THEME.W + 48) : THEME.W - 22;
    const contentW = rightEdge - padX;

    drawStamp(ctx, 'NEW SEASON', padX + 58, 34, THEME.LIME, -3, 0.78, THEME.BG_DEEP);
    drawText(ctx, '新赛季建队', padX + 128, 35, { size: 22, bold: true, color: THEME.BRASS });

    const steps: Array<[1 | 2, string]> = [
      [1, '1. 俱乐部形象室'],
      [2, '2. 阵型与战术天赋'],
    ];
    const tabCenterX = THEME.W / 2;
    steps.forEach(([s, lbl], i) => {
      drawButton(ctx, hits, tabCenterX - 224 + i * 232, 13, 216, 42, lbl, () => {
        if (s === 2) this.enterStep2();
        else this.wizardStep = 1;
      }, { active: this.wizardStep === s, fontSize: 14.5 });
    });

    drawButton(ctx, hits, rightEdge - 108, 13, 108, 42, '返回主页', () => {
      this.wizardOpen = false;
    }, { variant: 'ghost', fontSize: 13.5, icon: 'close' });

    const sx = padX;
    const sy = 80;
    const sh = 622;
    const sw = this.wizardStep === 2
      ? Math.round(contentW * 0.48)
      : Math.round(contentW * 0.43);

    if (this.wizardStep === 1) {
      this.renderStep1LeftShowcase(ctx, hits, sx, sy, sw, sh, metaLv);
    } else {
      this.renderStep2AstrolabeViewport(ctx, sx, sy, sw, sh);
    }

    const rx = sx + sw + 22;
    const ry = 80;
    const rw = rightEdge - rx;

    if (this.wizardStep === 1) {
      this.renderStep1RightPanel(ctx, hits, rx, ry, rw, actions);
      drawButton(ctx, hits, rightEdge - 284, 646, 284, 52, '下一步：天赋与哲学 ▶', () => {
        this.enterStep2();
      }, { variant: 'primary', fontSize: 16, icon: 'sparkle' });
    } else {
      this.renderStep2RightPanel(ctx, hits, rx, ry, rw);
      drawButton(ctx, hits, rx, 646, 160, 52, '◀ 上一步', () => {
        this.wizardStep = 1;
      }, { variant: 'ghost', fontSize: 14.5 });
      drawButton(ctx, hits, rightEdge - 314, 646, 314, 52, '确认建队 · 开启核心开包 ▶', () => {
        this.wizardOpen = false;
        actions.onStartNewSeason({
          clubId: this.selectedClubId,
          customName: this.customName,
          primaryColor: this.primaryColor,
          secondaryColor: this.secondaryColor,
          awayPrimaryColor: this.awayPrimaryColor,
          awaySecondaryColor: this.awaySecondaryColor,
          formation: this.formation,
          style: this.style,
        });
      }, { variant: 'primary', fontSize: 16, icon: 'sparkle' });
    }
  }

  private renderStep1LeftShowcase(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    metaLv: { scout: number; finance: number; [key: string]: number }
  ): void {
    const isHome = this.previewKitMode === 'home';
    const homeKit = {
      id: this.selectedClubId,
      primaryColor: this.primaryColor,
      secondaryColor: this.secondaryColor,
    };
    const awayKit = {
      id: this.selectedClubId,
      primaryColor: this.awayPrimaryColor,
      secondaryColor: this.awaySecondaryColor,
    };

    drawPrintCard(ctx, sx, sy, sw, sh, {
      paper: false,
      topBandColor: isHome ? this.primaryColor : this.awayPrimaryColor,
      topBandHeight: 6,
      radius: 10,
      shadowOffset: 6,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2.5,
    });

    // 顶部俱乐部名片栏（队徽 + 队名 + 阵型打法）
    drawRoundRect(ctx, sx + 22, sy + 20, 68, 68, 34, THEME.BG_DEEP, THEME.BRASS, 2.5);
    drawClubCrest(ctx, sx + 56, sy + 54, 26, homeKit);
    drawText(ctx, this.customName.slice(0, 12), sx + 106, sy + 42, {
      size: 25,
      bold: true,
      color: THEME.TX1,
    });
    drawText(ctx, fitText(ctx, `EST. 2026 · ${this.formation} · ${TACTICAL_PRESETS[this.style].name}`, sw - 126, 13.5, true), sx + 106, sy + 72, {
      size: 13.5,
      bold: true,
      color: THEME.BRASS,
    });

    // 双球衣同屏展示台：主场战袍 + 客场战袍（点击任意球衣即切换配色编辑对象，选中态带高亮聚光灯与标识）
    drawText(ctx, '点击主 / 客场球衣直接切换配色设置', sx + 22, sy + 114, {
      size: 13.5,
      bold: true,
      color: THEME.TX2,
    });
    drawBadge(
      ctx,
      sx + sw - 154,
      sy + 102,
      132,
      24,
      isHome ? '编辑中：主场' : '编辑中：客场',
      THEME.BG_DEEP,
      isHome ? THEME.LIME : '#7DD3FC'
    );

    const cardGap = 16;
    const cardW = Math.floor((sw - 44 - cardGap) / 2);
    const cardH = 304;
    const cardY = sy + 138;
    const jerseyFloat = Math.sin(this.ambientTime * 2.2) * 3;

    const kits: Array<{
      mode: 'home' | 'away';
      title: string;
      enTag: string;
      kit: { id: string; primaryColor: string; secondaryColor: string };
      accent: string;
      x: number;
    }> = [
      { mode: 'home', title: '主场战袍', enTag: 'HOME KIT', kit: homeKit, accent: THEME.LIME, x: sx + 22 },
      { mode: 'away', title: '客场战袍', enTag: 'AWAY KIT', kit: awayKit, accent: '#7DD3FC', x: sx + 22 + cardW + cardGap },
    ];

    for (const item of kits) {
      const selected = this.previewKitMode === item.mode;
      const hovered = hits.isHovered(item.x, cardY, cardW, cardH);
      const liftY = selected ? -4 : hovered ? -2 : 0;
      const cy = cardY + liftY;

      ctx.save();
      if (!selected && !hovered) {
        ctx.globalAlpha = 0.84;
      }

      // 选中卡片硬阴影 + 外框发光描边
      drawRoundRect(ctx, item.x + (selected ? 6 : 3), cy + (selected ? 6 : 3), cardW, cardH, 10, THEME.HARD_SHADOW);
      drawRoundRect(
        ctx,
        item.x,
        cy,
        cardW,
        cardH,
        10,
        selected ? THEME.BG_PITCH_ALT : THEME.BG_DEEP,
        selected ? item.accent : hovered ? THEME.BRASS : THEME.INK_LINE,
        selected ? 3.5 : 2
      );

      // 顶部状态色条
      ctx.fillStyle = selected ? item.accent : item.kit.primaryColor;
      ctx.fillRect(item.x + 2, cy + 2, cardW - 4, selected ? 6 : 4);

      // 选中态聚光灯底晕
      if (selected) {
        const spot = ctx.createRadialGradient(
          item.x + cardW / 2,
          cy + 148,
          12,
          item.x + cardW / 2,
          cy + 148,
          cardW * 0.56
        );
        spot.addColorStop(0, `${item.kit.primaryColor}48`);
        spot.addColorStop(0.55, `${item.accent}1C`);
        spot.addColorStop(1, 'rgba(10, 26, 20, 0)');
        ctx.fillStyle = spot;
        ctx.fillRect(item.x + 4, cy + 8, cardW - 8, cardH - 16);
      }

      // 顶部标签 + 选中徽章
      drawText(ctx, item.enTag, item.x + 14, cy + 24, {
        size: 12,
        bold: true,
        color: selected ? item.accent : THEME.TX3,
        mono: true,
      });
      if (selected) {
        drawBadge(ctx, item.x + cardW - 82, cy + 12, 70, 22, '✓ 选中', item.accent, THEME.PAPER_INK);
      } else {
        drawBadge(ctx, item.x + cardW - 76, cy + 12, 64, 22, '点此切换', THEME.BG_CARD_DARK, THEME.TX2);
      }

      // 大号球衣绘制
      const jScale = selected ? 124 : 110;
      drawJerseyIcon(ctx, item.x + cardW / 2, cy + 148 + (selected ? jerseyFloat : 0), jScale, item.kit, 10);

      // 主副色圆点预览
      drawRoundRect(ctx, item.x + cardW / 2 - 22, cy + 226, 18, 18, 9, item.kit.primaryColor, THEME.INK_LINE, 1.8);
      drawRoundRect(ctx, item.x + cardW / 2 + 4, cy + 226, 18, 18, 9, item.kit.secondaryColor, THEME.INK_LINE, 1.8);

      // 底部标题与动作提示条
      drawText(ctx, item.title, item.x + cardW / 2, cy + 260, {
        size: 16,
        bold: true,
        color: selected ? THEME.TX1 : THEME.TX2,
        align: 'center',
      });
      drawRoundRect(
        ctx,
        item.x + 14,
        cy + cardH - 32,
        cardW - 28,
        22,
        5,
        selected ? THEME.BG_DEEP : 'rgba(10, 26, 20, 0.55)',
        selected ? item.accent : THEME.INK_LINE,
        1.5
      );
      drawText(ctx, selected ? '正在配置此战袍配色' : '点击选中并编辑配色', item.x + cardW / 2, cy + cardH - 21, {
        size: 12,
        bold: selected,
        color: selected ? item.accent : THEME.TX3,
        align: 'center',
      });
      ctx.restore();

      hits.addTouchTarget(item.x, cardY, cardW, cardH, () => {
        SoundEngine.playClick();
        this.previewKitMode = item.mode;
      });
    }

    // 底部建队档案卡
    const infoY = sy + 462;
    const infoH = sh - 480;
    drawPrintCard(ctx, sx + 22, infoY, sw - 44, infoH, {
      paper: true,
      radius: 8,
      shadowOffset: 4,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2,
    });
    const startFunds = 900 + (metaLv.finance || 0) * 150;
    const rowStep = Math.floor((infoH - 24) / 3);
    drawText(ctx, '初始俱乐部资金', sx + 38, infoY + 28, { size: 13.5, bold: true, color: THEME.PAPER_MUTED });
    drawText(ctx, formatFunds(startFunds), sx + sw - 38, infoY + 28, { size: 16, bold: true, color: '#15803D', align: 'right', mono: true });

    drawText(ctx, '新赛季建队流程', sx + 38, infoY + 28 + rowStep, { size: 13.5, bold: true, color: THEME.PAPER_MUTED });
    drawText(ctx, '3 次核心开包 → 夏窗补齐 26 人', sx + sw - 38, infoY + 28 + rowStep, { size: 14, bold: true, color: THEME.VERMILION, align: 'right' });

    drawText(ctx, '比赛防撞色机制', sx + 38, infoY + 28 + rowStep * 2, { size: 13.5, bold: true, color: THEME.PAPER_MUTED });
    drawText(ctx, '已启用 · 撞色自动切换客场战袍', sx + sw - 38, infoY + 28 + rowStep * 2, { size: 13.5, bold: true, color: THEME.COBALT, align: 'right' });
  }

  private renderStep1RightPanel(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    rx: number,
    ry: number,
    rw: number,
    actions: { onEditName?: (current: string, apply: (next: string) => void) => void }
  ): void {
    drawText(ctx, '俱乐部名称', rx, ry + 14, { size: 15.5, bold: true, color: THEME.BRASS });
    drawText(ctx, '点击输入框自定义（最多 12 字）或随机生成', rx + 108, ry + 14, { size: 13, color: THEME.TX2 });

    const nameBoxW = rw - 172;
    drawRoundRect(ctx, rx, ry + 34, nameBoxW, 48, 8, THEME.BG_CARD, hits.isHovered(rx, ry + 34, nameBoxW, 48) ? THEME.LIME : THEME.INK_LINE, 2.2);
    drawText(ctx, this.customName, rx + 18, ry + 58, { size: 20, bold: true, color: THEME.TX1 });
    drawIcon(ctx, 'edit', rx + nameBoxW - 72, ry + 58, 14, THEME.BRASS);
    drawText(ctx, '编辑', rx + nameBoxW - 16, ry + 58, { size: 14, color: THEME.BRASS, align: 'right' });
    if (actions.onEditName) {
      hits.addTouchTarget(rx, ry + 34, nameBoxW, 48, () => {
        SoundEngine.playClick();
        actions.onEditName!(this.customName, (next) => {
          this.customName = next;
        });
      });
    }
    drawButton(ctx, hits, rx + nameBoxW + 14, ry + 34, 158, 48, '随机队名', () => {
      this.customName = generateFictionalClubName();
    }, { variant: 'primary', fontSize: 14.5, icon: 'dice' });

    drawText(ctx, '选择队徽与底色模板', rx, ry + 108, { size: 15.5, bold: true, color: THEME.BRASS });
    FICTIONAL_CLUBS.forEach((c, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bw = Math.floor((rw - 14) / 2);
      const bx = rx + col * (bw + 14);
      const by = ry + 128 + row * 52;
      const active = this.selectedClubId === c.id;
      drawRoundRect(ctx, bx, by, bw, 46, 8, active ? THEME.BG_PITCH_ALT : THEME.BG_CARD, active ? THEME.LIME : THEME.INK_LINE, active ? 2.5 : 1.8);
      drawClubCrest(ctx, bx + 24, by + 23, 14, c);
      drawText(ctx, c.name, bx + 48, by + 23, { size: 14.5, bold: active, color: active ? THEME.LIME : THEME.TX1 });
      drawRoundRect(ctx, bx + bw - 48, by + 16, 15, 15, 7.5, c.primaryColor, THEME.INK_LINE, 1.5);
      drawRoundRect(ctx, bx + bw - 26, by + 16, 15, 15, 7.5, c.secondaryColor, THEME.INK_LINE, 1.5);
      hits.addTouchTarget(bx, by, bw, 46, () => {
        SoundEngine.playClick();
        this.selectTemplate(c.id);
      });
    });

    const isHome = this.previewKitMode === 'home';
    const palY = ry + 354;
    const palH = 192;
    drawPrintCard(ctx, rx, palY, rw, palH, {
      paper: false,
      topBandColor: isHome ? THEME.LIME : '#7DD3FC',
      topBandHeight: 5,
      radius: 10,
      shadowOffset: 4,
      strokeColor: isHome ? THEME.LIME : '#7DD3FC',
      lineWidth: 2,
    });
    drawText(
      ctx,
      isHome ? '正在编辑：【主场战袍】配色' : '正在编辑：【客场战袍】配色',
      rx + 18,
      palY + 30,
      { size: 15.5, bold: true, color: isHome ? THEME.LIME : '#7DD3FC' }
    );
    drawButton(ctx, hits, rx + rw - 186, palY + 12, 168, 38, isHome ? '切换编辑客场 ⇄' : '切换编辑主场 ⇄', () => {
      this.previewKitMode = isHome ? 'away' : 'home';
    }, { variant: 'ghost', fontSize: 13 });

    const curPrimPalette = isHome ? HOME_PRIMARY_PALETTE : AWAY_PRIMARY_PALETTE;
    const curSecPalette = isHome ? HOME_SECONDARY_PALETTE : AWAY_SECONDARY_PALETTE;
    const curPrimVal = isHome ? this.primaryColor : this.awayPrimaryColor;
    const curSecVal = isHome ? this.secondaryColor : this.awaySecondaryColor;

    drawText(ctx, '主色:', rx + 18, palY + 86, { size: 14.5, bold: true, color: THEME.TX1 });
    curPrimPalette.forEach((col, i) => {
      const px = rx + 76 + i * 58;
      const sel = curPrimVal === col;
      drawRoundRect(ctx, px, palY + 62, 48, 48, 8, col, sel ? THEME.LIME : THEME.INK_LINE, sel ? 3.2 : 2);
      if (sel) {
        const chk = col === '#F8FAFC' || col === '#FACC15' ? '#141916' : '#F4EFE4';
        drawIcon(ctx, 'check', px + 24, palY + 86, 15, chk);
      }
      hits.addTouchTarget(px, palY + 62, 48, 48, () => {
        SoundEngine.playClick();
        if (isHome) this.primaryColor = col;
        else this.awayPrimaryColor = col;
      });
    });

    drawText(ctx, '副色:', rx + 18, palY + 148, { size: 14.5, bold: true, color: THEME.TX1 });
    curSecPalette.forEach((col, i) => {
      const px = rx + 76 + i * 58;
      const sel = curSecVal === col;
      drawRoundRect(ctx, px, palY + 124, 48, 48, 8, col, sel ? THEME.LIME : THEME.INK_LINE, sel ? 3.2 : 2);
      if (sel) {
        const chk = col === '#F8FAFC' || col === '#FACC15' ? '#141916' : '#F4EFE4';
        drawIcon(ctx, 'check', px + 24, palY + 148, 15, chk);
      }
      hits.addTouchTarget(px, palY + 124, 48, 48, () => {
        SoundEngine.playClick();
        if (isHome) this.secondaryColor = col;
        else this.awaySecondaryColor = col;
      });
    });

    drawText(
      ctx,
      '可直接点击左侧主/客场球衣切换',
      rx + rw - 18,
      palY + 148,
      { size: 12.5, color: THEME.TX2, align: 'right' }
    );
  }

  /**
   * Step 2 左侧：全屏震撼八卦星盘主视口
   * - 100% 复用星盘视觉与弹簧旋转，大幅放大星盘半径并展示相邻扇区微弱轮廓，旋转对齐 12 点钟时极具震撼感
   */
  private renderStep2AstrolabeViewport(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    sw: number,
    sh: number
  ): void {
    const sys = getDefenseSystem(this.formation);
    const styleInfo = STYLE_LABELS[this.style];
    const sysInfo = SYSTEM_LABELS[sys];
    const fusion = V6_FUSION_KEYSTONES.find(f => f.system === sys && f.style === this.style)!;

    const pEnter = Math.min(1, this.step2AnimTime / 0.55);
    const pScale = easeOutCubic(pEnter);
    const pFade = Math.min(1, this.step2AnimTime / 0.28);
    const scaleFactor = 0.68 + 0.32 * pScale;

    drawPrintCard(ctx, sx, sy, sw, sh, {
      paper: false,
      topBandColor: styleInfo.color,
      topBandHeight: 6,
      radius: 10,
      shadowOffset: 6,
      strokeColor: THEME.INK_LINE,
      lineWidth: 2.5,
    });

    ctx.save();
    ctx.beginPath();
    ctx.rect(sx + 2, sy + 2, sw - 4, sh - 4);
    ctx.clip();
    ctx.globalAlpha = pFade;

    const cx = sx + sw / 2;
    const baseR = Math.min(sw * 0.86, sh * 0.82) * scaleFactor;
    const cy = sy + sh + 44;

    // 1. 曜石蓝珐琅实体主齿轮 + 咬合卫星齿轮 + 对齐冲击波
    const styleDialAngle = (Math.max(0, OUTER_RING_STYLES.indexOf(this.style)) * Math.PI) / 3 + this.outerRotOffset;
    const sysDialAngle = (Math.max(0, INNER_RING_SYSTEMS.indexOf(sys)) * 2 * Math.PI) / 3 + this.innerRotOffset;
    drawAstrolabeBackdropAndRings(
      ctx,
      cx,
      cy,
      baseR,
      { x: sx, y: sy, w: sw, h: sh },
      this.ambientTime,
      this.rotFlashTimer,
      this.rotFlashRing,
      { backdropAlpha: 0.45, topArchOnly: true, outerAngle: styleDialAngle, innerAngle: sysDialAngle }
    );

    // 2. Step1 -> Step2 降临星芒扫射光柱
    if (this.step2AnimTime < 0.85) {
      const bp = this.step2AnimTime / 0.85;
      const bAlpha = Math.max(0, (1 - bp) * 0.78);
      const fx = cx;
      const fy = cy - baseR * 0.50;
      ctx.save();
      const burstGrad = ctx.createRadialGradient(fx, fy, 6, fx, fy, 290 * (0.4 + bp * 0.9));
      burstGrad.addColorStop(0, `rgba(254, 240, 138, ${bAlpha.toFixed(3)})`);
      burstGrad.addColorStop(0.35, `${styleInfo.color}${Math.round(bAlpha * 145).toString(16).padStart(2, '0')}`);
      burstGrad.addColorStop(1, 'rgba(10, 26, 20, 0)');
      ctx.fillStyle = burstGrad;
      ctx.fillRect(sx, sy, sw, sh);

      // 12道金色星盘校准光线
      ctx.strokeStyle = `rgba(254, 240, 138, ${(bAlpha * 0.58).toFixed(3)})`;
      ctx.lineWidth = 1.8;
      for (let ri = 0; ri < 12; ri++) {
        const ra = -Math.PI / 2 + ((ri - 5.5) * 0.19);
        const rLen = 90 + bp * 240;
        ctx.beginPath();
        ctx.moveTo(fx + Math.cos(ra) * 20, fy + Math.sin(ra) * 20);
        ctx.lineTo(fx + Math.cos(ra) * rLen, fy + Math.sin(ra) * rLen);
        ctx.stroke();
      }
      ctx.restore();
    }

    const outerAngle = -Math.PI / 2 + this.outerRotOffset;
    const innerAngle = -Math.PI / 2 + this.innerRotOffset;

    // 2.5 相邻外环扇区微弱轮廓（增强巨型机械星盘旋转纵深感）
    const curStyleIdx = Math.max(0, OUTER_RING_STYLES.indexOf(this.style));
    for (const stepOff of [-1, 1]) {
      const nbStyle = OUTER_RING_STYLES[(curStyleIdx + stepOff + 6) % 6];
      const nbInfo = STYLE_LABELS[nbStyle];
      const nbAngle = outerAngle + stepOff * (Math.PI / 3);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, baseR * 1.03, nbAngle - Math.PI / 6, nbAngle + Math.PI / 6);
      ctx.closePath();
      ctx.fillStyle = `${nbInfo.color}0E`;
      ctx.fill();
      ctx.strokeStyle = `${nbInfo.color}30`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      const lblX = cx + Math.cos(nbAngle) * (baseR * 0.80);
      const lblY = cy + Math.sin(nbAngle) * (baseR * 0.80);
      drawText(ctx, nbInfo.short, lblX, lblY, {
        size: 13,
        bold: true,
        color: `${nbInfo.color}88`,
        align: 'center',
      });
      ctx.restore();
    }

    // 3. 当前已选外环扇区高亮光带
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, baseR * 1.04, outerAngle - Math.PI / 6, outerAngle + Math.PI / 6);
    ctx.closePath();
    const wedgeGrad = ctx.createRadialGradient(cx, cy, baseR * 0.44, cx, cy, baseR * 1.04);
    wedgeGrad.addColorStop(0, `${styleInfo.color}0C`);
    wedgeGrad.addColorStop(0.55, `${styleInfo.color}2A`);
    wedgeGrad.addColorStop(1, `${styleInfo.color}10`);
    ctx.fillStyle = wedgeGrad;
    ctx.fill();
    ctx.strokeStyle = `${styleInfo.color}88`;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();

    // 4. 当前已选内环防线扇区高亮光带
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, baseR * 0.48, innerAngle - Math.PI / 5, innerAngle + Math.PI / 5);
    ctx.closePath();
    ctx.fillStyle = `${sysInfo.color}22`;
    ctx.fill();
    ctx.strokeStyle = `${sysInfo.color}66`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // 5. 计算正上方局部节点坐标
    const polar = (ang: number, ratio: number) => ({
      x: cx + Math.cos(ang) * (baseR * ratio),
      y: cy + Math.sin(ang) * (baseR * ratio),
    });

    const sysOriginId = SYSTEM_ORIGIN_PASSIVE[sys];
    const sysOriginDef = V6_PASSIVE_MAP[sysOriginId];
    const sysOriginPos = polar(innerAngle, 0.295);
    const formPos = polar(innerAngle, 0.40);

    const fusionPos = polar(-Math.PI / 2, 0.50);

    const styleOriginId = STYLE_ORIGIN_PASSIVE[this.style];
    const styleOriginDef = V6_PASSIVE_MAP[styleOriginId];
    const styleOriginPos = polar(outerAngle, 0.595);

    const stylePassives = V6_STYLE_PASSIVES.filter(p => p.style === this.style && p.id !== styleOriginId);
    const atkPassive = stylePassives.find(p => p.tendency === 'ATK');
    const defPassive = stylePassives.find(p => p.tendency === 'DEF');
    const atkPassivePos = polar(outerAngle - 0.145, 0.685);
    const defPassivePos = polar(outerAngle + 0.145, 0.685);

    const styleSkills = V6_ACTIVE_SKILLS.filter(s => s.source === 'style' && s.style === this.style);
    const atkSkill = styleSkills.find(s => s.tendency !== 'DEF') ?? styleSkills[0];
    const defSkill = styleSkills.find(s => s.tendency === 'DEF') ?? styleSkills[1];
    const atkSkillPos = polar(outerAngle - 0.165, 0.79);
    const defSkillPos = polar(outerAngle + 0.165, 0.79);

    const styleDirs = V6_DIRECTIVES.filter(d => d.source === 'style' && d.style === this.style && d.route === 'steady');
    const atkDir = styleDirs.find(d => d.tendency === 'ATK') ?? styleDirs[0];
    const defDir = styleDirs.find(d => d.tendency === 'DEF') ?? styleDirs[1];
    const atkDirPos = polar(outerAngle - 0.118, 0.895);
    const defDirPos = polar(outerAngle + 0.118, 0.895);

    const emblemPos = polar(outerAngle, 0.725);

    // 6. 先画极坐标精密电路板走线
    drawAstrolabePolarCircuitEdge(ctx, cx, cy, sysOriginPos.x, sysOriginPos.y, formPos.x, formPos.y, true, false, sysInfo.color, this.ambientTime, false);
    drawAstrolabePolarCircuitEdge(ctx, cx, cy, sysOriginPos.x, sysOriginPos.y, fusionPos.x, fusionPos.y, true, false, THEME.GOLD_LIGHT, this.ambientTime, true);
    drawAstrolabePolarCircuitEdge(ctx, cx, cy, fusionPos.x, fusionPos.y, styleOriginPos.x, styleOriginPos.y, true, false, THEME.GOLD_LIGHT, this.ambientTime, true);

    if (atkPassive) {
      drawAstrolabePolarCircuitEdge(ctx, cx, cy, styleOriginPos.x, styleOriginPos.y, atkPassivePos.x, atkPassivePos.y, true, false, styleInfo.color, this.ambientTime);
    }
    if (defPassive) {
      drawAstrolabePolarCircuitEdge(ctx, cx, cy, styleOriginPos.x, styleOriginPos.y, defPassivePos.x, defPassivePos.y, true, false, styleInfo.color, this.ambientTime);
    }
    if (atkSkill && atkPassive) {
      drawAstrolabePolarCircuitEdge(ctx, cx, cy, atkPassivePos.x, atkPassivePos.y, atkSkillPos.x, atkSkillPos.y, true, false, '#38BDF8', this.ambientTime);
    }
    if (defSkill && defPassive) {
      drawAstrolabePolarCircuitEdge(ctx, cx, cy, defPassivePos.x, defPassivePos.y, defSkillPos.x, defSkillPos.y, true, false, '#38BDF8', this.ambientTime);
    }
    if (atkDir && atkPassive) {
      drawAstrolabePolarCircuitEdge(ctx, cx, cy, atkPassivePos.x, atkPassivePos.y, atkDirPos.x, atkDirPos.y, true, false, ASTROLABE_ZONE_COLOR[atkDir.zone], this.ambientTime);
    }
    if (defDir && defPassive) {
      drawAstrolabePolarCircuitEdge(ctx, cx, cy, defPassivePos.x, defPassivePos.y, defDirPos.x, defDirPos.y, true, false, ASTROLABE_ZONE_COLOR[defDir.zone], this.ambientTime);
    }

    // 7. 绘制各层星盘节点（按大视口等比放大节点尺寸）
    if (sysOriginDef) {
      drawAstrolabeCircleNode(
        ctx,
        sysOriginPos.x,
        sysOriginPos.y,
        14,
        getAstrolabePassiveGlyph(sysOriginDef),
        sysInfo.color,
        true,
        false,
        false,
        this.ambientTime,
        true
      );
      drawText(ctx, sysInfo.name.slice(0, 3), sysOriginPos.x + 22, sysOriginPos.y + 4, {
        size: 13,
        bold: true,
        color: sysInfo.color,
      });
    }

    ctx.save();
    ctx.fillStyle = THEME.BG_PITCH_ALT;
    ctx.beginPath();
    ctx.arc(formPos.x, formPos.y, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = THEME.LIME;
    ctx.stroke();
    ctx.restore();
    drawText(ctx, this.formation, formPos.x, formPos.y + 1, {
      size: 12.5,
      bold: true,
      color: THEME.TX1,
      align: 'center',
      mono: true,
    });

    drawAstrolabeHexFusionNode(
      ctx,
      fusionPos.x,
      fusionPos.y,
      19,
      true,
      false,
      true,
      this.ambientTime
    );

    if (styleOriginDef) {
      drawAstrolabeCircleNode(
        ctx,
        styleOriginPos.x,
        styleOriginPos.y,
        15,
        getAstrolabePassiveGlyph(styleOriginDef),
        styleInfo.color,
        true,
        false,
        false,
        this.ambientTime,
        true
      );
    }

    ctx.save();
    ctx.fillStyle = THEME.BG_PANEL;
    ctx.beginPath();
    ctx.arc(emblemPos.x, emblemPos.y, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = THEME.BRASS;
    ctx.stroke();
    ctx.strokeStyle = `${styleInfo.color}AA`;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(emblemPos.x, emblemPos.y, 30, this.ambientTime * 0.55, this.ambientTime * 0.55 + Math.PI * 1.5);
    ctx.stroke();
    ctx.setLineDash([]);
    drawSkillGlyph(ctx, ASTROLABE_STYLE_GLYPH[this.style], emblemPos.x, emblemPos.y, 28, styleInfo.color, THEME.BRASS);
    ctx.restore();

    if (atkPassive) {
      drawAstrolabeCircleNode(ctx, atkPassivePos.x, atkPassivePos.y, 10, getAstrolabePassiveGlyph(atkPassive), styleInfo.color, true, false, false, this.ambientTime);
    }
    if (defPassive) {
      drawAstrolabeCircleNode(ctx, defPassivePos.x, defPassivePos.y, 10, getAstrolabePassiveGlyph(defPassive), styleInfo.color, true, false, false, this.ambientTime);
    }
    if (atkSkill) {
      drawAstrolabeDiamondSkillNode(ctx, atkSkillPos.x, atkSkillPos.y, 12.5, ASTROLABE_STYLE_GLYPH[this.style], true, false, true, false, atkSkill.name);
    }
    if (defSkill) {
      drawAstrolabeDiamondSkillNode(ctx, defSkillPos.x, defSkillPos.y, 12.5, ASTROLABE_STYLE_GLYPH[this.style], true, false, true, false, defSkill.name);
    }
    if (atkDir) {
      drawAstrolabeDirectiveNode(ctx, cx, cy, atkDirPos.x, atkDirPos.y, 10.5, atkDir.tendency, atkDir.zone, true, false, true, false, [], atkDir.name);
    }
    if (defDir) {
      drawAstrolabeDirectiveNode(ctx, cx, cy, defDirPos.x, defDirPos.y, 10.5, defDir.tendency, defDir.zone, true, false, true, false, [], defDir.name);
    }

    // 顶部星盘共鸣铭牌
    drawRoundRect(ctx, sx + 16, sy + 14, sw - 32, 56, 8, 'rgba(10, 26, 20, 0.90)', styleInfo.color, 2.2);
    drawSkillGlyph(ctx, ASTROLABE_SYSTEM_GLYPH[sys], sx + 42, sy + 42, 22, sysInfo.color, THEME.BRASS);
    drawText(ctx, `${styleInfo.name} × ${this.formation}`, sx + sw / 2, sy + 32, {
      size: 17,
      bold: true,
      color: THEME.TX1,
      align: 'center',
    });
    drawText(ctx, '12 点钟八卦天赋共鸣预览 · 切换右侧阵型与打法实时旋转对齐', sx + sw / 2, sy + 54, {
      size: 12,
      color: styleInfo.color,
      align: 'center',
    });
    drawSkillGlyph(ctx, ASTROLABE_STYLE_GLYPH[this.style], sx + sw - 42, sy + 42, 22, styleInfo.color, THEME.BRASS);

    // 底部融合奇点铭牌
    drawRoundRect(ctx, sx + 16, sy + sh - 74, sw - 32, 60, 8, 'rgba(10, 26, 20, 0.92)', THEME.BRASS, 2.2);
    drawText(ctx, `✦ 碰撞奇点：${fusion.name}`, sx + sw / 2, sy + sh - 52, {
      size: 15.5,
      bold: true,
      color: THEME.BRASS,
      align: 'center',
    });
    drawText(ctx, `${fusion.branchA.label} / ${fusion.branchB.label}`, sx + sw / 2, sy + sh - 28, {
      size: 13,
      color: THEME.TX1,
      align: 'center',
    });

    ctx.restore();
  }

  private renderStep2RightPanel(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    rx: number,
    ry: number,
    rw: number
  ): void {
    const pRight = easeOutCubic(Math.min(1, Math.max(0, (this.step2AnimTime - 0.08) / 0.42)));
    const yOff = Math.round((1 - pRight) * 14);

    ctx.save();
    ctx.globalAlpha = Math.max(0.05, pRight);
    const baseY = ry + yOff;

    // 1. 阵型选择 (4/3/5后卫)
    drawText(ctx, '选择初始阵型 (内环防线)', rx, baseY + 12, { size: 13.5, bold: true, color: THEME.GOLD_LIGHT });
    SYS_TABS.forEach((sys, si) => {
      const lbl = sys === '4-back' ? '四后卫 (8)' : sys === '3-back' ? '三后卫 (4)' : '五后卫 (4)';
      drawButton(ctx, hits, rx + rw - 372 + si * 126, baseY + 1, 118, 24, lbl, () => {
        this.sysTab = sys;
      }, { active: this.sysTab === sys, fontSize: 12 });
    });

    const forms = FORMATION_SYSTEMS[this.sysTab].formations;
    const fw = Math.floor((rw - 30) / 4);
    forms.forEach((f, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      drawButton(ctx, hits, rx + col * (fw + 10), baseY + 32 + row * 34, fw, 29, f, () => {
        this.selectFormation(f);
      }, { active: this.formation === f, fontSize: 12 });
    });

    // 2. 六大战术哲学选择 (外环打法)
    const styleY = baseY + 108;
    drawText(ctx, '选择战术哲学 (外环打法)', rx, styleY + 10, { size: 13.5, bold: true, color: THEME.GOLD_LIGHT });
    const swBtn = Math.floor((rw - 20) / 3);
    STYLE_LIST.forEach((s, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const bx = rx + col * (swBtn + 10);
      const by = styleY + 26 + row * 40;
      const active = this.style === s;
      const sCol = STYLE_LABELS[s].color;
      drawRoundRect(
        ctx,
        bx,
        by,
        swBtn,
        34,
        6,
        active ? THEME.BG_PITCH_ALT : THEME.BG_CARD_DARK,
        active ? sCol : hits.isHovered(bx, by, swBtn, 34) ? THEME.BRASS : THEME.INK_LINE,
        active ? 2.5 : 1.8
      );
      ctx.fillStyle = sCol;
      ctx.beginPath();
      ctx.arc(bx + 16, by + 17, 4.5, 0, Math.PI * 2);
      ctx.fill();
      drawText(ctx, TACTICAL_PRESETS[s].name, bx + 28, by + 17, {
        size: 12.5,
        bold: active,
        color: active ? THEME.LIME : THEME.TX1,
      });
      if (active) {
        drawText(ctx, '★', bx + swBtn - 16, by + 17, { size: 12, color: sCol, align: 'center' });
      }
      hits.addTouchTarget(bx, by, swBtn, 34, () => {
        this.selectStyle(s);
      });
    });

    // 3. 实时「阵型 × 打法」协同看板：左侧五维雷达优劣势 + 右侧代表技能与手牌
    const dashY = styleY + 114;
    const dashH = 226;
    const sys = getDefenseSystem(this.formation);
    const styleInfo = STYLE_LABELS[this.style];
    drawPrintCard(ctx, rx, dashY, rw, dashH, { paper: false, topBandColor: styleInfo.color, topBandHeight: 5, radius: 8, shadowOffset: 5, strokeColor: THEME.INK_LINE, lineWidth: 2.5 });

    // 3a. 左侧：图形化五维雷达图 + 优势/短板
    const leftW = 266;
    drawText(ctx, `战术画像 · ${SYSTEM_NOTE[sys]}`, rx + 14, dashY + 20, {
      size: 12.5,
      bold: true,
      color: THEME.BRASS,
    });

    const baseAxes = STYLE_BASE_RADAR[this.style];
    const sysDelta = SYSTEM_RADAR_DELTA[sys];
    const axes = baseAxes.map((v, idx) => Math.max(20, Math.min(98, v + sysDelta[idx])));
    this.drawTacticalRadar(
      ctx,
      rx + leftW / 2,
      dashY + 102,
      50,
      axes,
      ['控球', '逼抢', '防守', '边路', '反击'],
      styleInfo.color
    );

    const pc = STYLE_PROS_CONS[this.style];
    drawRoundRect(ctx, rx + 12, dashY + 164, leftW - 20, 26, 4, THEME.BG_PITCH_ALT, THEME.INK_LINE, 1.5);
    drawText(ctx, `优：${fitText(ctx, pc.pros, leftW - 36, 12)}`, rx + 20, dashY + 177, {
      size: 12,
      bold: true,
      color: THEME.LIME,
    });
    drawRoundRect(ctx, rx + 12, dashY + 194, leftW - 20, 26, 4, 'rgba(224, 58, 46, 0.22)', THEME.INK_LINE, 1.5);
    drawText(ctx, `弱：${fitText(ctx, pc.cons, leftW - 36, 12)}`, rx + 20, dashY + 207, {
      size: 12,
      bold: true,
      color: '#FCA5A5',
    });

    ctx.strokeStyle = THEME.INK_LINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rx + leftW + 4, dashY + 12);
    ctx.lineTo(rx + leftW + 4, dashY + dashH - 12);
    ctx.stroke();

    const rColX = rx + leftW + 16;
    const rColW = rw - leftW - 28;

    const styleSkill = V6_ACTIVE_SKILLS.find(s => s.source === 'style' && s.style === this.style);
    const formSkill = V6_ACTIVE_SKILLS.find(s => s.source === 'formation' && s.formation === this.formation);
    const repSkills = [styleSkill, formSkill].filter((x): x is NonNullable<typeof x> => !!x).slice(0, 2);

    drawText(ctx, '代表主动技 (天赋解锁后 F 键瞬发)', rColX, dashY + 20, {
      size: 12.5,
      bold: true,
      color: THEME.LIME,
    });
    repSkills.forEach((sk, idx) => {
      const cardY = dashY + 32 + idx * 44;
      drawPrintCard(ctx, rColX, cardY, rColW, 40, { paper: true, radius: 5, shadowOffset: 2, strokeColor: THEME.INK_LINE, lineWidth: 1.8 });
      drawBadge(ctx, rColX + 6, cardY + 8, 54, 24, sk.source === 'formation' ? '阵型技' : '流派技', THEME.BG_PANEL, THEME.LIME);
      drawText(ctx, sk.name, rColX + 66, cardY + 13, { size: 13, bold: true, color: THEME.PAPER_INK });
      drawText(ctx, fitText(ctx, `${sk.situationLabel} · ${sk.instantLabel}`, rColW - 74, 12), rColX + 66, cardY + 30, {
        size: 12,
        color: THEME.PAPER_MUTED,
      });
    });

    const styleDir = V6_DIRECTIVES.find(d => d.source === 'style' && d.style === this.style && d.route === 'steady');
    const formDir = V6_DIRECTIVES.find(d => d.source === 'formation' && d.formation === this.formation)
      ?? V6_DIRECTIVES.find(d => d.source === 'style' && d.style === this.style && d.id !== styleDir?.id);
    const repDirs = [styleDir, formDir].filter((x): x is NonNullable<typeof x> => !!x).slice(0, 2);

    const dirTitleY = dashY + 125;
    drawText(ctx, '代表临场手牌 (比赛四赛段拍板)', rColX, dirTitleY, {
      size: 12.5,
      bold: true,
      color: THEME.BRASS,
    });
    repDirs.forEach((d, idx) => {
      const cardY = dirTitleY + 12 + idx * 45;
      const zCol = ASTROLABE_ZONE_COLOR[d.zone];
      drawPrintCard(ctx, rColX, cardY, rColW, 41, { paper: true, radius: 5, shadowOffset: 2, strokeColor: THEME.INK_LINE, lineWidth: 1.8 });
      ctx.fillStyle = zCol;
      ctx.fillRect(rColX + 2, cardY + 4, 4, 33);
      drawBadge(ctx, rColX + 10, cardY + 9, 44, 24, `${d.tpCost}TP`, THEME.BG_PANEL, THEME.BRASS);
      drawText(ctx, `${d.name} (${ASTROLABE_ZONE_LABEL[d.zone]}·${d.tendency === 'ATK' ? '攻' : '守'})`, rColX + 60, cardY + 13, {
        size: 12.5,
        bold: true,
        color: THEME.PAPER_INK,
      });
      drawText(ctx, fitText(ctx, d.benefitSummary, rColW - 68, 12), rColX + 60, cardY + 30, {
        size: 12,
        bold: true,
        color: '#15803D',
      });
    });

    ctx.restore();
  }

  private drawTacticalRadar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    maxR: number,
    values: number[],
    labels: string[],
    accentColor: string
  ): void {
    const n = 5;
    ctx.save();
    for (const scale of [0.35, 0.68, 1.0]) {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        const px = cx + Math.cos(ang) * maxR * scale;
        const py = cy + Math.sin(ang) * maxR * scale;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = scale === 1.0 ? 'rgba(244, 239, 228, 0.35)' : 'rgba(244, 239, 228, 0.16)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      const ex = cx + Math.cos(ang) * maxR;
      const ey = cy + Math.sin(ang) * maxR;
      ctx.strokeStyle = 'rgba(244, 239, 228, 0.22)';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      const lx = cx + Math.cos(ang) * (maxR + 17);
      const ly = cy + Math.sin(ang) * (maxR + 14);
      drawText(ctx, `${labels[i]}`, lx, ly, {
        size: 12,
        bold: true,
        color: THEME.TX1,
        align: 'center',
      });
    }

    ctx.beginPath();
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      const r = maxR * (values[i] / 100);
      const px = cx + Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * r;
      pts.push({ x: px, y: py });
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = `${accentColor}44`;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = accentColor;
    ctx.stroke();

    for (const pt of pts) {
      ctx.fillStyle = THEME.PAPER_CREAM;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
