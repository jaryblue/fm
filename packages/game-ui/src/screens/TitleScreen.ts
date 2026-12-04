/**
 * 页面 0：TitleScreen 发行级主视觉登录门户 + 2 步式建队向导弹窗
 * Step 1: 「俱乐部形象室」—— 命名 + 队徽模板 + 可切换主/客场球衣聚光灯预览（高归属感展示台）
 * Step 2: 「阵型与哲学 × 八卦星盘」—— 左侧放大星盘正上方局部（仅显已选阵型与打法，切换时带弹簧旋转），
 *         右侧阵型/打法选择 + 图形化五维雷达优劣势 + 代表技能与代表手牌预览
 */

import { ACHIEVEMENTS } from '../../../core/src/Achievements';
import { isCJKLocale, t, tStyleName, tTierName } from '../../../core/src/i18n';
import { LeagueManager, NewSeasonOptions } from '../../../core/src/LeagueManager';
import { FICTIONAL_CLUBS, setActiveGenerationRegion } from '../../../core/src/PlayerPool';
import {
  generateRegionClubIdentity,
  getClubDisplayName,
  getDefaultRegionForLocale,
  getRegionLabel,
  getRegionsByTier,
} from '../../../core/src/regions';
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
import { FORMATION_SYSTEMS, FORMATIONS, getDefenseSystem } from '../../../engine/src/formations';
import { DefenseSystem, FormationName, TACTICAL_PRESETS, TacticalStyle } from '../../../engine/src/types';
import {
  ASTROLABE_STYLE_GLYPH,
  ASTROLABE_SYSTEM_GLYPH,
  ASTROLABE_ZONE_COLOR,
  ASTROLABE_ZONE_LABEL,
} from '../AstrolabeVisuals';
import { ArtAssetId, AssetLoader, getDirectiveAssetId, getSkillAssetId } from '../AssetLoader';
import { renderFormationPitchPreview } from '../components/TacticalPitchView';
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
import {
  buildDefaultClubVisuals,
  CLUB_VISUAL_PALETTE,
  ClubVisualConfig,
  CREST_EMBLEM_DEFS,
  CREST_EMBLEM_IDS,
  CREST_PATTERN_MAP,
  CREST_PATTERNS,
  CREST_SHAPE_MAP,
  CREST_SHAPES,
  drawClubCrest,
  drawCrestConfig,
  drawJerseyConfig,
  isLightHex,
  JERSEY_COLLARS,
  JERSEY_PATTERN_MAP,
  JERSEY_PATTERNS,
  JERSEY_TRIMS,
  randomizeClubVisuals,
} from '../ClubVisuals';
import { drawGameLogoEmblem, easeOutBack, easeOutCubic } from '../Motion';
import { getRunningVersion } from '../RuntimeInfo';
import { SoundEngine } from '../SoundEngine';
import { THEME, VIEWPORT } from '../Theme';
import { drawIcon, drawSkillGlyph } from '../VectorIcons';

const BEAST_EMBLEM_IDS = ['dragon', 'bull', 'eagle', 'horse'] as const;
const SYS_TABS: DefenseSystem[] = ['4-back', '3-back', '5-back'];
const STYLE_LIST: TacticalStyle[] = ['tiki_taka', 'gegenpress', 'wing_play', 'counter', 'park_bus', 'balanced'];

const STYLE_BOOK_SPINE: Record<TacticalStyle, ArtAssetId> = {
  tiki_taka: 'book_spine_tiki_taka',
  gegenpress: 'book_spine_gegenpress',
  wing_play: 'book_spine_wing_play',
  counter: 'book_spine_counter',
  park_bus: 'book_spine_park_bus',
  balanced: 'book_spine_balanced',
};

const SYSTEM_BOOK_SPINE: Record<DefenseSystem, ArtAssetId> = {
  '4-back': 'book_spine_4back',
  '3-back': 'book_spine_3back',
  '5-back': 'book_spine_5back',
};

const STYLE_CHALK_ICON: Record<TacticalStyle, ArtAssetId> = {
  tiki_taka: 'icon_style_tiki',
  gegenpress: 'icon_style_press',
  wing_play: 'icon_style_wing',
  counter: 'icon_style_counter',
  park_bus: 'icon_style_bus',
  balanced: 'icon_style_balanced',
};

const STYLE_LEATHER: Record<TacticalStyle, { outer: string; inner: string }> = {
  tiki_taka: { outer: '#144B5A', inner: '#0D333E' },
  gegenpress: { outer: '#6B1F1F', inner: '#481313' },
  wing_play: { outer: '#6A441A', inner: '#472D10' },
  counter: { outer: '#3D275C', inner: '#27173D' },
  park_bus: { outer: '#2B3E2B', inner: '#1B281B' },
  balanced: { outer: '#203B5E', inner: '#13263E' },
};

const getStyleTagline = (s: TacticalStyle): string => t(`wizard.style.${s}.sub`);
const getStylePitchHint = (s: TacticalStyle): string => t(`wizard.style.${s}.brief`);
const getStyleProsCons = (s: TacticalStyle): { pros: string; cons: string } => ({
  pros: t(`wizard.style.${s}.pros`),
  cons: t(`wizard.style.${s}.cons`),
});
const getFormationTagline = (f: FormationName, sys: DefenseSystem): string => {
  const key = `wizard.form.${f}`;
  const val = t(key);
  return val === key ? t(`wizard.sys.${sys}`) : val;
};

const STYLE_DEFAULT_FORMATION: Record<TacticalStyle, FormationName> = {
  tiki_taka: '4-3-3',
  gegenpress: '4-2-3-1',
  wing_play: '4-4-2',
  counter: '3-5-2',
  park_bus: '5-4-1',
  balanced: '4-4-2',
};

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

interface TitlePosterDef {
  id: ArtAssetId;
  /** null=默认解锁(00老将登场), 7..1=升入对应级别解锁, 0=夺得超级联赛冠军解锁 */
  unlockTier: number | null;
}

const TITLE_POSTERS: TitlePosterDef[] = [
  { id: 'bg_title_00_veteran', unlockTier: null },
  { id: 'bg_title_01_amateur', unlockTier: 7 },
  { id: 'bg_title_02_district', unlockTier: 6 },
  { id: 'bg_title_03_tier5', unlockTier: 5 },
  { id: 'bg_title_04_tier4', unlockTier: 4 },
  { id: 'bg_title_05_tier3', unlockTier: 3 },
  { id: 'bg_title_06_championship', unlockTier: 2 },
  { id: 'bg_title_07_super', unlockTier: 1 },
  { id: 'bg_title_08_dynasty', unlockTier: 0 },
];

export class TitleScreen {
  private selectedPosterIdx: number | null = null;
  private wizardOpen = false;
  private wizardStep: 1 | 2 = 1;
  private editingPart: 'crest' | 'home' | 'away' | null = null;
  private crestColorChannel: 'base' | 'pattern' | 'frame' | 'emblem' | 'accent' = 'base';
  private kitColorChannel: 'base' | 'pattern' | 'trim' | 'number' = 'base';
  private visuals: ClubVisualConfig = buildDefaultClubVisuals(FICTIONAL_CLUBS[0]);
  private selectedClubId = FICTIONAL_CLUBS[0].id;
  private regionId: string = getDefaultRegionForLocale();
  private regionPickerOpen = false;
  private regionPickerTab: 1 | 2 | 3 = 1;
  private customName = FICTIONAL_CLUBS[0].name;
  private primaryColor = FICTIONAL_CLUBS[0].primaryColor;
  private secondaryColor = FICTIONAL_CLUBS[0].secondaryColor;
  private awayPrimaryColor = FICTIONAL_CLUBS[0].awayPrimaryColor || '#F8FAFC';
  private awaySecondaryColor = FICTIONAL_CLUBS[0].awaySecondaryColor || FICTIONAL_CLUBS[0].primaryColor;
  private formation: FormationName = '4-3-3';
  private sysTab: DefenseSystem = '4-back';
  private style: TacticalStyle = 'tiki_taka';
  private formationPickerOpen = false;
  private userPickedFormation = false;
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

  public handleEscape(): boolean {
    if (this.wizardOpen && this.regionPickerOpen) {
      this.regionPickerOpen = false;
      return true;
    }
    if (this.wizardOpen && this.wizardStep === 1 && this.editingPart !== null) {
      this.editingPart = null;
      return true;
    }
    if (this.wizardOpen && this.wizardStep === 2 && this.formationPickerOpen) {
      this.formationPickerOpen = false;
      return true;
    }
    return false;
  }

  public resetEnterAnim(): void {
    this.enterTime = 0;
  }

  private rollClubNameForRegion(regionId: string): string {
    const gen = generateRegionClubIdentity(regionId);
    return isCJKLocale() ? gen.name.zh : gen.name.en;
  }

  public openNewSeasonWizard(): void {
    this.wizardStep = 1;
    this.editingPart = null;
    this.regionPickerOpen = false;
    this.regionPickerTab = 1;
    this.regionId = getDefaultRegionForLocale();
    setActiveGenerationRegion(this.regionId);
    this.customName = this.rollClubNameForRegion(this.regionId);
    this.crestColorChannel = 'base';
    this.kitColorChannel = 'base';
    this.wizardOpen = true;
    this.formationPickerOpen = false;
    this.userPickedFormation = false;
    this.formation = STYLE_DEFAULT_FORMATION[this.style];
    this.sysTab = getDefenseSystem(this.formation);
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
    this.formationPickerOpen = false;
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
    if (!this.userPickedFormation) {
      this.formation = STYLE_DEFAULT_FORMATION[nextStyle];
      this.sysTab = getDefenseSystem(this.formation);
    }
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

  private syncLegacyColorsFromVisuals(): void {
    this.primaryColor = this.visuals.homeKit.baseColor;
    this.secondaryColor = this.visuals.homeKit.patternColor;
    this.awayPrimaryColor = this.visuals.awayKit.baseColor;
    this.awaySecondaryColor = this.visuals.awayKit.patternColor;
  }

  private selectTemplate(clubId: string): void {
    const tpl = FICTIONAL_CLUBS.find(c => c.id === clubId) || FICTIONAL_CLUBS[0];
    this.selectedClubId = tpl.id;
    this.customName = tpl.name;
    this.visuals = buildDefaultClubVisuals(tpl);
    this.syncLegacyColorsFromVisuals();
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
      onToggleLocale?: () => void;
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
    ctx.fillStyle = THEME.BG_DEEP;
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);

    if (posterImg && typeof ctx.drawImage === 'function') {
      ctx.save();
      if (!posterUnlocked) {
        ctx.globalAlpha = 0.52;
      }
      const piw = posterImg.naturalWidth || posterImg.width || THEME.W;
      const pih = posterImg.naturalHeight || posterImg.height || THEME.H;
      const pScale = Math.max(VIEWPORT.w / piw, VIEWPORT.h / pih);
      const pdw = piw * pScale;
      const pdh = pih * pScale;
      ctx.drawImage(posterImg, THEME.W * 0.5 - pdw * 0.5, THEME.H * 0.5 - pdh * 0.5, pdw, pdh);
      ctx.restore();
      if (!posterUnlocked) {
        // 未解锁暗色蒙层（零 ctx.filter，保持渲染性能与跨平台一致）
        ctx.fillStyle = 'rgba(10, 20, 18, 0.64)';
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
      drawButton(ctx, hits, toolRightX, 20, 88, 44, t('title.quit'), actions.onQuitApp, { variant: 'ghost', fontSize: 13.5 });
      toolRightX -= 10;
    }
    if (actions.onOpenSettings) {
      toolRightX -= 96;
      drawButton(ctx, hits, toolRightX, 20, 96, 44, t('title.settings'), actions.onOpenSettings, { variant: 'ghost', fontSize: 13.5, icon: 'gear' });
      toolRightX -= 10;
    } else {
      toolRightX -= 114;
      drawButton(ctx, hits, toolRightX, 20, 114, 44, SoundEngine.getAudioModeLabel(), () => {
        SoundEngine.cycleAudioMode();
      }, { variant: 'ghost', fontSize: 13.5, icon: SoundEngine.muted ? 'sound_off' : 'sound_on' });
      toolRightX -= 10;
    }
    if (actions.onToggleLocale) {
      toolRightX -= 96;
      drawButton(ctx, hits, toolRightX, 20, 96, 44, t('title.lang_capsule'), actions.onToggleLocale, { variant: 'ghost', fontSize: 12.5 });
      toolRightX -= 10;
    }
    if (actions.onOpenSaveSlots) {
      toolRightX -= 126;
      drawButton(ctx, hits, toolRightX, 20, 126, 44, actions.activeSlotLabel || t('title.slot_label', { n: 1 }), actions.onOpenSaveSlots, { variant: 'gold', fontSize: 13.5 });
      toolRightX -= 10;
    }
    if (hasActiveRun && actions.onResetSave) {
      toolRightX -= 104;
      drawButton(ctx, hits, toolRightX, 20, 104, 44, t('title.reset_save'), actions.onResetSave, { variant: 'ghost', fontSize: 13.5 });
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

    const slotLbl = actions.activeSlotLabel || t('title.slot_label', { n: 1 });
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
      drawText(ctx, t('title.switch_slot'), tab2X + 59, tabY + 19, {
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
      const tierLabel = tTierName(st.currentTier ?? 7);
      const totalRounds = league.getTotalRegularRounds();
      const phaseText =
        st.phase === 'INIT_DRAFT' ? t('title.phase_draft', { tier: tierLabel, count: userClub.squad.length }) :
        st.phase === 'SUMMER_WINDOW' ? t('title.phase_summer', { tier: tierLabel, count: userClub.squad.length }) :
        st.phase === 'WINTER_WINDOW' ? t('title.phase_winter', { tier: tierLabel, cur: st.currentRound, total: totalRounds }) :
        st.phase === 'RE_DRAFT' ? t('title.phase_redraft', { tier: tierLabel, cur: st.currentRound }) :
        t('title.phase_regular', { tier: tierLabel, cur: st.currentRound, total: totalRounds, rank: myRank });

      drawRoundRect(ctx, innerX, row1Y, dockInnerW, row1H, 3, THEME.PAPER_WARM, THEME.INK_LINE, 2);
      drawClubCrest(ctx, innerX + 50, row1Y + row1H / 2, 28, userClub);
      const userClubName = getClubDisplayName(userClub);
      drawText(ctx, fitText(ctx, t('title.season_club', { season: st.seasonNumber, club: userClubName }), dockInnerW - 280, 21, true), innerX + 94, row1Y + 40, {
        size: 21,
        bold: true,
        color: THEME.PAPER_INK,
      });
      drawText(ctx, fitText(ctx, `${phaseText} · ${userClub.formation}`, dockInnerW - 280, 14), innerX + 94, row1Y + 74, {
        size: 14,
        bold: true,
        color: THEME.PAPER_MUTED,
      });
      drawStamp(ctx, t('title.season_active_stamp', { season: st.seasonNumber }), innerX + dockInnerW - 216, row1Y + 26, THEME.VERMILION, -7, 0.85);
      drawButton(ctx, hits, innerX + dockInnerW - 166, row1Y + (row1H - 52) / 2, 152, 52, t('title.continue_season'), actions.onContinue, {
        variant: 'primary',
        fontSize: 16,
        icon: 'play',
      });
    } else {
      drawButton(ctx, hits, innerX, row1Y, dockInnerW, row1H, t('title.start_new_season'), () => {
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
    drawButton(ctx, hits, innerX, row2Y, dockBtnW, row2H, t('title.coach_talents', { pts: st.metaPointsTotal }), actions.onOpenMeta, {
      variant: 'ghost',
      fontSize: 14,
      icon: 'talent',
    });
    drawButton(ctx, hits, innerX + dockBtnW + dockGap, row2Y, dockBtnW, row2H, t('title.my_club'), actions.onOpenRoster, {
      variant: 'ghost',
      fontSize: 14,
      icon: 'tactics',
    });
    const trophyCount = Object.values(league.getHallOfFame().trophies ?? {}).filter(tr => tr.count > 0).length;
    drawButton(
      ctx,
      hits,
      innerX + (dockBtnW + dockGap) * 2,
      row2Y,
      dockBtnW,
      row2H,
      t('title.hall_of_fame', { trophies: trophyCount, achs: hof?.unlockedAchievements.length ?? 0 }),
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
      const posterStage = t(`title.poster.${posterIdx}.stage`);
      const posterTitle = t(`title.poster.${posterIdx}.title`);
      const posterHint = t(`title.poster.${posterIdx}.hint`);
      const titleLabel = posterUnlocked
        ? `${posterStage} · ${posterTitle}`
        : `🔒 ${posterStage} · ${posterTitle}`;
      drawText(ctx, fitText(ctx, titleLabel, barW - 92, 12.5, true), midX, barY + 14, {
        size: 12.5,
        bold: true,
        color: posterUnlocked ? THEME.GOLD_LIGHT : '#94A3B8',
        align: 'center',
      });
      const subLabel = posterUnlocked
        ? t('title.poster_unlocked', { idx: posterIdx + 1, total: TITLE_POSTERS.length })
        : t('title.poster_locked', { hint: posterHint, idx: posterIdx + 1, total: TITLE_POSTERS.length });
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
    drawText(ctx, t('wizard.title'), padX + 128, 35, { size: 22, bold: true, color: THEME.BRASS });

    // 步骤条紧贴标题右侧，避开顶部居中的 FM 战术电台胶囊
    const steps: Array<[1 | 2, string]> = [
      [1, t('wizard.step1')],
      [2, t('wizard.step2')],
    ];
    const stepStartX = padX + 248;
    steps.forEach(([s, lbl], i) => {
      const bw = i === 0 ? 128 : 152;
      const bx = i === 0 ? stepStartX : stepStartX + 136;
      drawButton(ctx, hits, bx, 15, bw, 36, lbl, () => {
        if (s === 2) this.enterStep2();
        else this.wizardStep = 1;
      }, { active: this.wizardStep === s, fontSize: 13 });
    });

    drawButton(ctx, hits, rightEdge - 108, 13, 108, 42, t('wizard.back_home'), () => {
      this.wizardOpen = false;
      this.regionPickerOpen = false;
    }, { variant: 'ghost', fontSize: 13.5, icon: 'close' });

    const sx = padX;
    const sy = 80;
    const sh = 622;

    if (this.wizardStep === 1) {
      this.renderStep1(ctx, hits, padX, sy, contentW, rightEdge, metaLv, actions);
    } else {
      const sw = Math.round(contentW * 0.58);
      this.renderStep2AstrolabeViewport(ctx, hits, sx, sy, sw, sh - 68);
      const rx = sx + sw + 22;
      const rw = rightEdge - rx;
      this.renderStep2RightPanel(ctx, hits, rx, sy, rw, sh - 68);
      drawButton(ctx, hits, sx, 646, 154, 50, t('common.prev_step'), () => {
        this.wizardStep = 1;
      }, { variant: 'ghost', fontSize: 14.5 });
      drawButton(ctx, hits, rightEdge - 314, 646, 314, 50, t('wizard.confirm_create'), () => {
        this.wizardOpen = false;
        this.regionPickerOpen = false;
        this.syncLegacyColorsFromVisuals();
        setActiveGenerationRegion(this.regionId);
        actions.onStartNewSeason({
          clubId: this.selectedClubId,
          customName: this.customName,
          primaryColor: this.primaryColor,
          secondaryColor: this.secondaryColor,
          awayPrimaryColor: this.awayPrimaryColor,
          awaySecondaryColor: this.awaySecondaryColor,
          visuals: JSON.parse(JSON.stringify(this.visuals)),
          formation: this.formation,
          style: this.style,
          regionId: this.regionId,
        });
      }, { variant: 'primary', fontSize: 16, icon: 'sparkle' });
    }

    if (this.regionPickerOpen) {
      this.renderRegionPickerModal(ctx, hits);
    }
  }

  private randomizeCrestOnly(): void {
    const rnd = randomizeClubVisuals();
    this.visuals.crest = rnd.crest;
  }

  private randomizeKitOnly(mode: 'home' | 'away'): void {
    const rnd = randomizeClubVisuals();
    if (mode === 'home') this.visuals.homeKit = rnd.homeKit;
    else this.visuals.awayKit = rnd.awayKit;
    this.syncLegacyColorsFromVisuals();
  }

  private renderStep1(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    padX: number,
    sy: number,
    contentW: number,
    rightEdge: number,
    metaLv: { scout: number; finance: number; [key: string]: number },
    actions: { onEditName?: (current: string, apply: (next: string) => void) => void }
  ): void {
    const startFunds = 900 + (metaLv.finance || 0) * 150;

    if (this.editingPart === null) {
      this.renderStep1Centerpiece(ctx, hits, padX, sy, contentW, actions);

      // 底部操作栏：左「✨ 换一套」+ 地区选择胶囊 + 极简资金说明，右「下一步」
      drawButton(ctx, hits, padX, 648, 136, 48, t('wizard.shuffle_all'), () => {
        this.visuals = randomizeClubVisuals();
        this.syncLegacyColorsFromVisuals();
      }, { variant: 'gold', fontSize: 14.5, icon: 'sparkle' });

      const regLabel = t('wizard.region_label', { region: getRegionLabel(this.regionId) });
      drawButton(ctx, hits, padX + 148, 648, 198, 48, regLabel, () => {
        this.regionPickerOpen = true;
      }, { variant: 'ghost', fontSize: 13.5 });

      drawText(ctx, t('wizard.start_funds', { funds: formatFunds(startFunds) }), padX + 362, 672, {
        size: 13.5,
        bold: true,
        color: THEME.LIME,
        mono: true,
      });
      drawText(ctx, t('wizard.kit_clash_hint'), padX + 510, 672, {
        size: 12.5,
        color: THEME.TX2,
      });
    } else {
      this.renderStep1EditStudio(ctx, hits, padX, sy, contentW, actions);

      drawButton(ctx, hits, padX, 648, 168, 48, t('wizard.back_overview'), () => {
        this.editingPart = null;
      }, { variant: 'ghost', fontSize: 14.5 });
    }

    drawButton(ctx, hits, rightEdge - 284, 646, 284, 52, t('wizard.next_philosophy'), () => {
      this.enterStep2();
    }, { variant: 'primary', fontSize: 16, icon: 'sparkle' });
  }

  /**
   * 建队向导三档国家/地区分组选择弹窗（仅影响命名风味，数值完全公平）
   */
  private renderRegionPickerModal(ctx: CanvasRenderingContext2D, hits: HitRegistry): void {
    ctx.fillStyle = 'rgba(7, 16, 12, 0.86)';
    ctx.fillRect(VIEWPORT.left, VIEWPORT.top, VIEWPORT.w, VIEWPORT.h);
    hits.clear();

    const mw = 860;
    const mh = 540;
    const mx = (THEME.W - mw) / 2;
    const my = (THEME.H - mh) / 2;

    drawPrintCard(ctx, mx, my, mw, mh, {
      paper: false,
      topBandColor: THEME.BRASS,
      topBandHeight: 5,
      radius: 12,
      shadowOffset: 8,
      strokeColor: THEME.BORDER_GOLD,
      lineWidth: 2,
    });

    drawText(ctx, t('wizard.region_modal_title'), mx + 26, my + 34, {
      size: 20,
      bold: true,
      color: THEME.GOLD_LIGHT,
    });
    drawText(ctx, t('wizard.region_modal_subtitle'), mx + 26, my + 58, {
      size: 12.5,
      color: THEME.TX2,
    });
    drawButton(ctx, hits, mx + mw - 104, my + 18, 80, 36, t('common.close'), () => {
      this.regionPickerOpen = false;
    }, { variant: 'ghost', fontSize: 12.5, icon: 'close' });

    const tabY = my + 78;
    const tabs: Array<[1 | 2 | 3, string]> = [
      [1, t('wizard.region_group_featured')],
      [2, t('wizard.region_group_tier2')],
      [3, t('wizard.region_group_tier3')],
    ];
    const tabGap = 12;
    const tabW = Math.floor((mw - 52 - tabGap * 2) / 3);
    tabs.forEach(([tier, lbl], idx) => {
      const tx = mx + 26 + idx * (tabW + tabGap);
      drawButton(ctx, hits, tx, tabY, tabW, 38, lbl, () => {
        this.regionPickerTab = tier;
      }, { active: this.regionPickerTab === tier, variant: this.regionPickerTab === tier ? 'gold' : 'ghost', fontSize: 13 });
    });

    const regions = getRegionsByTier(this.regionPickerTab);
    const cols = this.regionPickerTab === 1 ? 3 : 4;
    const gridX = mx + 26;
    const gridY = tabY + 54;
    const gridW = mw - 52;
    const colGap = 12;
    const rowGap = 10;
    const cellW = Math.floor((gridW - colGap * (cols - 1)) / cols);
    const cellH = this.regionPickerTab === 1 ? 66 : 44;

    regions.forEach((desc, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      const bx = gridX + c * (cellW + colGap);
      const by = gridY + r * (cellH + rowGap);
      const isSelected = this.regionId === desc.id;
      const label = isCJKLocale() ? `${desc.label.zh} (${desc.id})` : `${desc.label.en} (${desc.id})`;
      drawButton(ctx, hits, bx, by, cellW, cellH, label, () => {
        this.regionId = desc.id;
        setActiveGenerationRegion(desc.id);
        this.customName = this.rollClubNameForRegion(desc.id);
        this.regionPickerOpen = false;
      }, {
        active: isSelected,
        variant: isSelected ? 'lime' : 'ghost',
        fontSize: this.regionPickerTab === 1 ? 14.5 : 13,
      });
    });
  }

  /**
   * Step 1 默认展示态：极简对称三卡舞台 —— 主场球衣（左）｜队徽 + 下方队名（中）｜客场球衣（右）
   */
  private renderStep1Centerpiece(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    padX: number,
    sy: number,
    contentW: number,
    actions: { onEditName?: (current: string, apply: (next: string) => void) => void }
  ): void {
    const crest = this.visuals.crest;
    const homeKit = this.visuals.homeKit;
    const awayKit = this.visuals.awayKit;
    const gap = 22;
    const sideW = Math.floor((contentW - gap * 2) * 0.305);
    const centerW = contentW - gap * 2 - sideW * 2;
    const leftX = padX;
    const centerX = leftX + sideW + gap;
    const rightX = centerX + centerW + gap;

    const sideY = sy + 16;
    const sideH = 524;
    const centerY = sy + 6;
    const centerH = 544;
    const jerseyFloat = Math.sin(this.ambientTime * 1.9) * 2.2;

    // 1. 左侧：主场球衣卡片
    this.renderStep1KitCard(ctx, hits, leftX, sideY, sideW, sideH, {
      mode: 'home',
      title: t('wizard.home_kit'),
      kit: homeKit,
      accent: THEME.LIME,
      floatY: jerseyFloat,
    });

    // 2. 中央：俱乐部队徽 + 球队名字主视觉卡
    drawPrintCard(ctx, centerX, centerY, centerW, centerH, {
      paper: false,
      topBandColor: THEME.BRASS,
      topBandHeight: 5,
      radius: 12,
      shadowOffset: 7,
      strokeColor: 'rgba(216, 168, 66, 0.55)',
      lineWidth: 2,
    });

    const cMidX = centerX + centerW / 2;
    drawText(ctx, t('wizard.club_crest'), cMidX, centerY + 34, {
      size: 16,
      bold: true,
      color: THEME.BRASS,
      align: 'center',
    });

    // 队徽聚光灯
    const crestCenterY = centerY + 190;
    const spot = ctx.createRadialGradient(cMidX, crestCenterY, 12, cMidX, crestCenterY, 134);
    spot.addColorStop(0, `${crest.frameColor}34`);
    spot.addColorStop(0.65, `${crest.baseColor}16`);
    spot.addColorStop(1, 'rgba(10, 26, 20, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(centerX + 8, centerY + 46, centerW - 16, 286);

    drawCrestConfig(ctx, cMidX, crestCenterY, 96, crest);

    // 球队名字（紧贴队徽下方：点击直接编辑 + 右侧骰子随机队名）
    const platePad = 28;
    const plateW = centerW - platePad * 2;
    const diceW = 50;
    const nameGap = 10;
    const nameBoxW = plateW - diceW - nameGap;
    const nameBoxX = centerX + platePad;
    const nameBoxY = centerY + 332;
    const nameH = 52;
    const nameHov = hits.isHovered(nameBoxX, nameBoxY, nameBoxW, nameH);

    drawRoundRect(
      ctx,
      nameBoxX,
      nameBoxY,
      nameBoxW,
      nameH,
      9,
      THEME.BG_DEEP,
      nameHov ? THEME.LIME : 'rgba(216, 168, 66, 0.42)',
      nameHov ? 2.2 : 1.6
    );
    drawText(ctx, fitText(ctx, this.customName, nameBoxW - 48, 22, true), nameBoxX + (nameBoxW - 22) / 2, nameBoxY + nameH / 2, {
      size: 22,
      bold: true,
      color: THEME.TX1,
      align: 'center',
    });
    drawIcon(ctx, 'edit', nameBoxX + nameBoxW - 22, nameBoxY + nameH / 2, 14, nameHov ? THEME.LIME : THEME.BRASS);
    if (actions.onEditName) {
      hits.addTouchTarget(nameBoxX, nameBoxY, nameBoxW, nameH, () => {
        SoundEngine.playClick();
        actions.onEditName!(this.customName, (next) => {
          this.customName = next;
        });
      });
    }

    drawButton(ctx, hits, nameBoxX + nameBoxW + nameGap, nameBoxY, diceW, nameH, '', () => {
      this.customName = this.rollClubNameForRegion(this.regionId);
    }, { variant: 'ghost', icon: 'dice' });

    const shapeKey = CREST_SHAPE_MAP[crest.shape]?.name;
    const shapeName = shapeKey ? t(shapeKey) : t('wizard.default_shape');
    const embKey = CREST_EMBLEM_DEFS[crest.emblem]?.name;
    const embName = embKey ? t(embKey) : t('wizard.default_emblem');
    drawText(ctx, `EST. 2026 · ${getRegionLabel(this.regionId)} · ${shapeName} · ${embName}`, cMidX, nameBoxY + nameH + 24, {
      size: 13,
      color: THEME.TX2,
      align: 'center',
    });

    // 中央底部：队徽「随机」「编辑」双按钮
    const cBtnGap = 12;
    const cBtnW = Math.floor((plateW - cBtnGap) / 2);
    const cBtnY = centerY + centerH - 64;
    drawButton(ctx, hits, nameBoxX, cBtnY, cBtnW, 42, t('wizard.random_crest'), () => {
      this.randomizeCrestOnly();
    }, { variant: 'ghost', fontSize: 14, icon: 'dice' });
    drawButton(ctx, hits, nameBoxX + cBtnW + cBtnGap, cBtnY, cBtnW, 42, t('wizard.edit_crest'), () => {
      this.editingPart = 'crest';
    }, { variant: 'ghost', fontSize: 14, icon: 'edit' });

    // 3. 右侧：客场球衣卡片
    this.renderStep1KitCard(ctx, hits, rightX, sideY, sideW, sideH, {
      mode: 'away',
      title: t('wizard.away_kit'),
      kit: awayKit,
      accent: '#7DD3FC',
      floatY: -jerseyFloat,
    });
  }

  private renderStep1KitCard(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    x: number,
    y: number,
    w: number,
    h: number,
    opts: {
      mode: 'home' | 'away';
      title: string;
      kit: ClubVisualConfig['homeKit'];
      accent: string;
      floatY: number;
    }
  ): void {
    const crest = this.visuals.crest;
    const midX = x + w / 2;

    drawPrintCard(ctx, x, y, w, h, {
      paper: false,
      topBandColor: opts.mode === 'home' ? opts.kit.baseColor : opts.accent,
      topBandHeight: 4,
      radius: 11,
      shadowOffset: 5,
      strokeColor: 'rgba(148, 163, 184, 0.28)',
      lineWidth: 1.6,
    });

    drawText(ctx, opts.title, midX, y + 34, {
      size: 16,
      bold: true,
      color: THEME.TX1,
      align: 'center',
    });

    const collarKey = JERSEY_COLLARS.find(c => c.id === opts.kit.collar)?.name;
    const collarName = collarKey ? t(collarKey) : t('wizard.default_collar');
    const patKey = JERSEY_PATTERN_MAP[opts.kit.pattern]?.name;
    const patName = patKey ? t(patKey) : t('wizard.default_pattern');
    drawText(ctx, `${collarName} · ${patName}`, midX, y + 58, {
      size: 12.5,
      color: THEME.TX2,
      align: 'center',
    });

    // 球衣背后柔和聚光
    const jCenterY = y + 264 + opts.floatY;
    const jSpot = ctx.createRadialGradient(midX, jCenterY, 12, midX, jCenterY, 132);
    jSpot.addColorStop(0, 'rgba(244, 239, 228, 0.08)');
    jSpot.addColorStop(1, 'rgba(10, 26, 20, 0)');
    ctx.fillStyle = jSpot;
    ctx.fillRect(x + 8, y + 74, w - 16, 360);

    drawJerseyConfig(ctx, midX, jCenterY, 214, opts.kit, 10, crest);

    const pad = 22;
    const btnGap = 12;
    const btnW = Math.floor((w - pad * 2 - btnGap) / 2);
    const btnY = y + h - 62;
    drawButton(ctx, hits, x + pad, btnY, btnW, 42, t('common.random'), () => {
      this.randomizeKitOnly(opts.mode);
    }, { variant: 'ghost', fontSize: 14, icon: 'dice' });
    drawButton(ctx, hits, x + pad + btnW + btnGap, btnY, btnW, 42, t('common.edit'), () => {
      this.editingPart = opts.mode;
    }, { variant: 'ghost', fontSize: 14, icon: 'edit' });
  }

  /**
   * Step 1 专注编辑态：左 42% 放大实时预览 + 顶部三项直切，右 56% 极简三层步进器与配色板
   */
  private renderStep1EditStudio(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    padX: number,
    sy: number,
    contentW: number,
    actions: { onEditName?: (current: string, apply: (next: string) => void) => void }
  ): void {
    const part = this.editingPart!;
    const isCrest = part === 'crest';
    const isHome = part === 'home';
    const accent = part === 'away' ? '#7DD3FC' : THEME.LIME;
    const crest = this.visuals.crest;
    const homeKit = this.visuals.homeKit;
    const awayKit = this.visuals.awayKit;

    const studioY = sy + 6;
    const studioH = 544;
    const gap = 22;
    const leftW = Math.round(contentW * 0.42);
    const rightX = padX + leftW + gap;
    const rightW = contentW - leftW - gap;

    // ==================== 左侧：放大实时预览台 ====================
    drawPrintCard(ctx, padX, studioY, leftW, studioH, {
      paper: false,
      topBandColor: accent,
      topBandHeight: 4,
      radius: 11,
      shadowOffset: 6,
      strokeColor: accent,
      lineWidth: 1.8,
    });

    // 顶部三项直切胶囊（主场球衣 | 队徽 | 客场球衣）
    const swPad = 18;
    const swGap = 8;
    const swW = Math.floor((leftW - swPad * 2 - swGap * 2) / 3);
    const tabs: Array<{ key: 'home' | 'crest' | 'away'; label: string }> = [
      { key: 'home', label: t('wizard.home_kit') },
      { key: 'crest', label: t('wizard.tab_crest') },
      { key: 'away', label: t('wizard.away_kit') },
    ];
    tabs.forEach((tab, ti) => {
      const tx = padX + swPad + ti * (swW + swGap);
      drawButton(ctx, hits, tx, studioY + 18, swW, 34, tab.label, () => {
        this.editingPart = tab.key;
      }, { active: part === tab.key, fontSize: 13 });
    });

    const midX = padX + leftW / 2;
    if (isCrest) {
      const cY = studioY + 236;
      const spot = ctx.createRadialGradient(midX, cY, 14, midX, cY, 150);
      spot.addColorStop(0, `${crest.frameColor}38`);
      spot.addColorStop(1, 'rgba(10, 26, 20, 0)');
      ctx.fillStyle = spot;
      ctx.fillRect(padX + 10, studioY + 64, leftW - 20, 340);

      drawCrestConfig(ctx, midX, cY, 110, crest);

      // 下方队名点击直改
      const nW = leftW - 76;
      const nX = padX + 38;
      const nY = studioY + 392;
      const nHov = hits.isHovered(nX, nY, nW, 46);
      drawRoundRect(ctx, nX, nY, nW, 46, 8, THEME.BG_DEEP, nHov ? THEME.LIME : 'rgba(216, 168, 66, 0.36)', 1.6);
      drawText(ctx, fitText(ctx, this.customName, nW - 40, 20, true), midX - 8, nY + 23, {
        size: 20,
        bold: true,
        color: THEME.TX1,
        align: 'center',
      });
      drawIcon(ctx, 'edit', nX + nW - 20, nY + 23, 13, THEME.BRASS);
      if (actions.onEditName) {
        hits.addTouchTarget(nX, nY, nW, 46, () => {
          SoundEngine.playClick();
          actions.onEditName!(this.customName, (next) => {
            this.customName = next;
          });
        });
      }

      const shapeKey = CREST_SHAPE_MAP[crest.shape]?.name;
      const shapeName = shapeKey ? t(shapeKey) : t('wizard.default_shape');
      const embKey = CREST_EMBLEM_DEFS[crest.emblem]?.name;
      const embName = embKey ? t(embKey) : t('wizard.default_emblem');
      drawText(ctx, `${shapeName} · ${embName}`, midX, studioY + 464, {
        size: 13,
        color: THEME.TX2,
        align: 'center',
      });
    } else {
      const activeKit = isHome ? homeKit : awayKit;
      const otherKit = isHome ? awayKit : homeKit;
      const floatY = Math.sin(this.ambientTime * 2.0) * 2.2;

      drawJerseyConfig(ctx, midX, studioY + 242 + floatY, 232, activeKit, 10, crest);

      // 底部紧凑参考条：对照另一套球衣与队徽，方便防撞色检查
      const refY = studioY + 432;
      const refH = 88;
      drawRoundRect(ctx, padX + 20, refY, leftW - 40, refH, 9, THEME.BG_DEEP, 'rgba(148, 163, 184, 0.22)', 1.2);
      drawCrestConfig(ctx, padX + 68, refY + refH / 2, 24, crest);
      drawJerseyConfig(ctx, padX + 136, refY + refH / 2 + 2, 58, otherKit, 10, crest);
      drawText(ctx, isHome ? t('wizard.ref_away') : t('wizard.ref_home'), padX + 186, refY + 32, {
        size: 13.5,
        bold: true,
        color: THEME.TX1,
      });
      drawText(ctx, t('wizard.contrast_tip'), padX + 186, refY + 56, {
        size: 12,
        color: THEME.TX2,
      });
    }

    // ==================== 右侧：清爽三层精修抽屉 ====================
    drawPrintCard(ctx, rightX, studioY, rightW, studioH, {
      paper: false,
      topBandColor: accent,
      topBandHeight: 4,
      radius: 11,
      shadowOffset: 5,
      strokeColor: 'rgba(148, 163, 184, 0.28)',
      lineWidth: 1.6,
    });

    const innerX = rightX + 24;
    const innerW = rightW - 48;
    const titleStr = isCrest ? t('wizard.edit_crest') : isHome ? t('wizard.edit_home_kit') : t('wizard.edit_away_kit');
    drawText(ctx, titleStr, innerX, studioY + 36, { size: 19, bold: true, color: accent });

    drawButton(ctx, hits, rightX + rightW - 236, studioY + 18, 108, 36, t('wizard.random_this'), () => {
      if (isCrest) this.randomizeCrestOnly();
      else this.randomizeKitOnly(part);
    }, { variant: 'ghost', fontSize: 13, icon: 'dice' });

    drawButton(ctx, hits, rightX + rightW - 118, studioY + 18, 94, 36, t('wizard.done_check'), () => {
      this.editingPart = null;
    }, { variant: 'gold', fontSize: 13.5 });

    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(innerX, studioY + 68, innerW, 1);

    const drawStepper = (
      y: number,
      tag: string,
      label: string,
      idx: number,
      total: number,
      onPrev: () => void,
      onNext: () => void
    ) => {
      drawText(ctx, tag, innerX, y + 22, { size: 15, bold: true, color: THEME.BRASS });
      const boxX = innerX + 78;
      const boxW = innerW - 78;
      drawButton(ctx, hits, boxX, y, 46, 44, '◀', onPrev, { variant: 'ghost', fontSize: 15 });
      drawRoundRect(ctx, boxX + 56, y, boxW - 112, 44, 8, THEME.BG_DEEP, THEME.INK_LINE, 1.5);
      drawText(ctx, `${label}  (${idx + 1}/${total})`, boxX + boxW / 2, y + 22, {
        size: 15.5,
        bold: true,
        color: THEME.TX1,
        align: 'center',
      });
      drawButton(ctx, hits, boxX + boxW - 46, y, 46, 44, '▶', onNext, { variant: 'ghost', fontSize: 15 });
    };

    if (isCrest) {
      const sIdx = Math.max(0, CREST_SHAPES.findIndex(s => s.id === crest.shape));
      const pIdx = Math.max(0, CREST_PATTERNS.findIndex(p => p.id === crest.pattern));
      const eIdx = Math.max(0, CREST_EMBLEM_IDS.indexOf(crest.emblem));

      drawStepper(
        studioY + 90,
        t('wizard.crest_shape'),
        t(CREST_SHAPES[sIdx].name),
        sIdx,
        CREST_SHAPES.length,
        () => { crest.shape = CREST_SHAPES[(sIdx - 1 + CREST_SHAPES.length) % CREST_SHAPES.length].id; },
        () => { crest.shape = CREST_SHAPES[(sIdx + 1) % CREST_SHAPES.length].id; }
      );
      drawStepper(
        studioY + 150,
        t('wizard.crest_pattern'),
        t(CREST_PATTERNS[pIdx].name),
        pIdx,
        CREST_PATTERNS.length,
        () => { crest.pattern = CREST_PATTERNS[(pIdx - 1 + CREST_PATTERNS.length) % CREST_PATTERNS.length].id; },
        () => { crest.pattern = CREST_PATTERNS[(pIdx + 1) % CREST_PATTERNS.length].id; }
      );
      drawStepper(
        studioY + 210,
        t('wizard.crest_emblem'),
        t(CREST_EMBLEM_DEFS[CREST_EMBLEM_IDS[eIdx]].name),
        eIdx,
        CREST_EMBLEM_IDS.length,
        () => { crest.emblem = CREST_EMBLEM_IDS[(eIdx - 1 + CREST_EMBLEM_IDS.length) % CREST_EMBLEM_IDS.length]; },
        () => { crest.emblem = CREST_EMBLEM_IDS[(eIdx + 1) % CREST_EMBLEM_IDS.length]; }
      );

      // 4 通道配色
      const chY = studioY + 290;
      const chDefs: Array<{ key: 'base' | 'pattern' | 'frame' | 'emblem'; label: string; color: string }> = [
        { key: 'base', label: t('wizard.crest_base_color'), color: crest.baseColor },
        { key: 'pattern', label: t('wizard.crest_pattern_color'), color: crest.patternColor },
        { key: 'frame', label: t('wizard.crest_frame_color'), color: crest.frameColor },
        { key: 'emblem', label: t('wizard.crest_emblem_color'), color: crest.emblemColor },
      ];
      if (this.crestColorChannel === 'accent') this.crestColorChannel = 'emblem';
      const chW = Math.floor((innerW - 24) / 4);
      chDefs.forEach((ch, ci) => {
        const cx = innerX + ci * (chW + 8);
        const active = this.crestColorChannel === ch.key;
        drawRoundRect(ctx, cx, chY, chW, 38, 7, active ? THEME.BG_PITCH_ALT : THEME.BG_DEEP, active ? THEME.LIME : THEME.INK_LINE, active ? 2 : 1.4);
        drawRoundRect(ctx, cx + 12, chY + 11, 16, 16, 8, ch.color, THEME.INK_LINE, 1.4);
        drawText(ctx, ch.label, cx + 36, chY + 19, { size: 13.5, bold: active, color: active ? THEME.LIME : THEME.TX2 });
        hits.addTouchTarget(cx, chY, chW, 38, () => {
          SoundEngine.playClick();
          this.crestColorChannel = ch.key;
        });
      });

      const activeHex =
        this.crestColorChannel === 'base' ? crest.baseColor :
        this.crestColorChannel === 'pattern' ? crest.patternColor :
        this.crestColorChannel === 'frame' ? crest.frameColor : crest.emblemColor;

      this.drawColorSwatchGrid(ctx, hits, innerX, studioY + 348, innerW, activeHex, (hex) => {
        if (this.crestColorChannel === 'base') crest.baseColor = hex;
        else if (this.crestColorChannel === 'pattern') {
          crest.patternColor = hex;
          crest.emblemAccentColor = hex;
        } else if (this.crestColorChannel === 'frame') crest.frameColor = hex;
        else crest.emblemColor = hex;
      });
    } else {
      const kit = isHome ? homeKit : awayKit;
      const cIdx = Math.max(0, JERSEY_COLLARS.findIndex(c => c.id === kit.collar));
      const pIdx = Math.max(0, JERSEY_PATTERNS.findIndex(p => p.id === kit.pattern));
      const tIdx = Math.max(0, JERSEY_TRIMS.findIndex(tr => tr.id === kit.trim));

      drawStepper(
        studioY + 90,
        t('wizard.kit_collar'),
        t(JERSEY_COLLARS[cIdx].name),
        cIdx,
        JERSEY_COLLARS.length,
        () => { kit.collar = JERSEY_COLLARS[(cIdx - 1 + JERSEY_COLLARS.length) % JERSEY_COLLARS.length].id; },
        () => { kit.collar = JERSEY_COLLARS[(cIdx + 1) % JERSEY_COLLARS.length].id; }
      );
      drawStepper(
        studioY + 150,
        t('wizard.kit_pattern'),
        t(JERSEY_PATTERNS[pIdx].name),
        pIdx,
        JERSEY_PATTERNS.length,
        () => { kit.pattern = JERSEY_PATTERNS[(pIdx - 1 + JERSEY_PATTERNS.length) % JERSEY_PATTERNS.length].id; },
        () => { kit.pattern = JERSEY_PATTERNS[(pIdx + 1) % JERSEY_PATTERNS.length].id; }
      );
      drawStepper(
        studioY + 210,
        t('wizard.kit_accent'),
        t(JERSEY_TRIMS[tIdx].name),
        tIdx,
        JERSEY_TRIMS.length,
        () => { kit.trim = JERSEY_TRIMS[(tIdx - 1 + JERSEY_TRIMS.length) % JERSEY_TRIMS.length].id; },
        () => { kit.trim = JERSEY_TRIMS[(tIdx + 1) % JERSEY_TRIMS.length].id; }
      );

      // 3 通道独立配色 + 一键同步队徽配色
      const chY = studioY + 290;
      const syncW = 126;
      const chAreaW = innerW - syncW - 10;
      const chDefs: Array<{ key: 'base' | 'pattern' | 'trim'; label: string; color: string }> = [
        { key: 'base', label: t('wizard.kit_base_color'), color: kit.baseColor },
        { key: 'pattern', label: t('wizard.kit_pattern_color'), color: kit.patternColor },
        { key: 'trim', label: t('wizard.kit_trim_color'), color: kit.trimColor },
      ];
      if (this.kitColorChannel === 'number') this.kitColorChannel = 'base';
      const chW = Math.floor((chAreaW - 16) / 3);
      chDefs.forEach((ch, ci) => {
        const cx = innerX + ci * (chW + 8);
        const active = this.kitColorChannel === ch.key;
        drawRoundRect(ctx, cx, chY, chW, 38, 7, active ? THEME.BG_PITCH_ALT : THEME.BG_DEEP, active ? accent : THEME.INK_LINE, active ? 2 : 1.4);
        drawRoundRect(ctx, cx + 12, chY + 11, 16, 16, 8, ch.color, THEME.INK_LINE, 1.4);
        drawText(ctx, ch.label, cx + 36, chY + 19, { size: 13.5, bold: active, color: active ? accent : THEME.TX2 });
        hits.addTouchTarget(cx, chY, chW, 38, () => {
          SoundEngine.playClick();
          this.kitColorChannel = ch.key;
        });
      });

      drawButton(ctx, hits, innerX + chAreaW + 10, chY, syncW, 38, t('wizard.sync_crest_color'), () => {
        if (isHome) {
          kit.baseColor = crest.baseColor;
          kit.patternColor = crest.patternColor;
          kit.trimColor = crest.frameColor;
        } else {
          kit.baseColor = isLightHex(crest.baseColor) ? '#0F172A' : '#F5EFE0';
          kit.patternColor = crest.baseColor;
          kit.trimColor = crest.frameColor;
        }
        kit.numberColor = isLightHex(kit.baseColor) ? '#0F172A' : '#FFFFFF';
        this.syncLegacyColorsFromVisuals();
      }, { variant: 'ghost', fontSize: 12.5 });

      const activeHex =
        this.kitColorChannel === 'base' ? kit.baseColor :
        this.kitColorChannel === 'pattern' ? kit.patternColor : kit.trimColor;

      this.drawColorSwatchGrid(ctx, hits, innerX, studioY + 348, innerW, activeHex, (hex) => {
        if (this.kitColorChannel === 'base') {
          kit.baseColor = hex;
          kit.numberColor = isLightHex(hex) ? '#0F172A' : '#FFFFFF';
        } else if (this.kitColorChannel === 'pattern') {
          kit.patternColor = hex;
        } else {
          kit.trimColor = hex;
        }
        this.syncLegacyColorsFromVisuals();
      });
    }
  }

  private drawColorSwatchGrid(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    x: number,
    y: number,
    w: number,
    selectedHex: string,
    onSelect: (hex: string) => void
  ): void {
    const cols = 8;
    const gap = 10;
    const sw = Math.floor((w - gap * (cols - 1)) / cols);
    const sh = 62;
    CLUB_VISUAL_PALETTE.forEach((item, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      const bx = x + c * (sw + gap);
      const by = y + r * (sh + gap);
      const sel = selectedHex.toUpperCase() === item.hex.toUpperCase();
      drawRoundRect(ctx, bx, by, sw, sh, 8, item.hex, sel ? THEME.LIME : THEME.INK_LINE, sel ? 3 : 1.6);
      if (sel) {
        const chk = isLightHex(item.hex) ? THEME.PAPER_INK : '#F8FAFC';
        drawIcon(ctx, 'check', bx + sw / 2, by + sh / 2, 16, chk);
      }
      hits.addTouchTarget(bx, by, sw, sh, () => {
        SoundEngine.playClick();
        onSelect(item.hex);
      });
    });
  }

  /**
   * Step 2 左侧主舞台（方案 B 极简）：默认 3×2「6 选 1 主帅哲学」，点击“更换阵型”后原位展开阵型面板
   */
  private renderStep2AstrolabeViewport(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    sx: number,
    sy: number,
    sw: number,
    sh: number
  ): void {
    const pEnter = Math.min(1, this.step2AnimTime / 0.45);
    const pFade = easeOutCubic(pEnter);

    ctx.save();
    ctx.globalAlpha = pFade;

    if (this.formationPickerOpen) {
      this.renderStep2FormationPicker(ctx, hits, sx, sy, sw, sh, pFade);
      ctx.restore();
      return;
    }

    // ==================== 默认态：6 选 1 主帅哲学大卡 (3×2) ====================
    drawText(ctx, t('wizard.choose_philosophy'), sx, sy + 16, {
      size: 18,
      bold: true,
      color: THEME.GOLD_LIGHT,
    });
    drawText(ctx, t('wizard.philosophy_hint'), sx + sw, sy + 16, {
      size: 12.5,
      color: THEME.TX2,
      align: 'right',
    });

    const colGap = 14;
    const rowGap = 14;
    const gridY = sy + 42;
    const cardW = Math.floor((sw - colGap * 2) / 3);
    const cardH = Math.floor((sy + sh - gridY - rowGap) / 2);

    STYLE_LIST.forEach((s, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const bx = sx + col * (cardW + colGap);
      const baseY = gridY + row * (cardH + rowGap);
      const active = this.style === s;
      const hov = hits.isHovered(bx, baseY - 6, cardW, cardH + 6);
      const lift = active ? 6 : hov ? 3 : 0;
      const by = baseY - lift;
      const sInfo = STYLE_LABELS[s];
      const defFm = STYLE_DEFAULT_FORMATION[s];

      ctx.save();

      // 卡片硬阴影（全不透明，杜绝半透明叠底发脏）
      ctx.fillStyle = active ? 'rgba(4, 10, 8, 0.72)' : 'rgba(4, 10, 8, 0.42)';
      ctx.beginPath();
      ctx.roundRect(bx + (active ? 6 : 3), by + (active ? 7 : 4), cardW, cardH, 9);
      ctx.fill();

      // 统一暖纸印刷卡片底板（选中更亮白，未选温润羊皮纸）
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(bx, by, cardW, cardH, 9);
      ctx.clip();

      ctx.fillStyle = active ? '#FAF5E8' : hov ? '#F4ECE0' : '#EBE3D2';
      ctx.fillRect(bx, by, cardW, cardH);

      // 顶部流派主题色带
      ctx.fillStyle = sInfo.color;
      ctx.fillRect(bx, by, cardW, active ? 5 : 4);

      // 顶部角标区（与精装书主体完全错开，不遮挡封面插画）
      const badgeY = by + 11;
      if (active) {
        drawBadge(ctx, bx + 10, badgeY, 64, 20, t('wizard.selected_badge'), THEME.LIME, THEME.PAPER_INK);
      }
      const fmPillText = active ? this.formation : t('wizard.default_form', { form: defFm });
      const fmPillW = active ? (this.formation.length > 5 ? 72 : 58) : (defFm.length > 5 ? 96 : 84);
      drawBadge(
        ctx,
        bx + cardW - fmPillW - 10,
        badgeY,
        fmPillW,
        20,
        fmPillText,
        active ? '#143326' : '#2C3732',
        active ? '#F3D27A' : '#F5EFE2'
      );

      // 中部：完整 1:1 精装书展示（从 512x512 高清图等比绘制，零裁切、零拉伸）
      const bookSize = Math.min(124, cardH - 122);
      const bookX = Math.round(bx + (cardW - bookSize) / 2);
      const bookY = by + 37;

      // 书本落纸投影
      ctx.fillStyle = 'rgba(20, 25, 22, 0.28)';
      ctx.beginPath();
      ctx.roundRect(bookX + 4, bookY + 5, bookSize, bookSize, 5);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(bookX, bookY, bookSize, bookSize, 5);
      ctx.clip();
      const spImg = AssetLoader.get(STYLE_BOOK_SPINE[s]);
      if (spImg && typeof ctx.drawImage === 'function') {
        ctx.drawImage(spImg, bookX, bookY, bookSize, bookSize);
      } else {
        ctx.fillStyle = sInfo.color;
        ctx.fillRect(bookX, bookY, bookSize, bookSize);
      }
      ctx.restore();

      // 书本精致细墨线外框
      drawRoundRect(ctx, bookX, bookY, bookSize, bookSize, 5, undefined, '#1E2420', 1.4);

      // 下半部分：高对比暖纸铭牌文字（全部清晰黑墨字）
      const textTopY = bookY + bookSize + 8;
      const sName = tStyleName(s);
      drawText(ctx, isCJKLocale() ? `《${sName}》` : sName, bx + cardW / 2, textTopY + 14, {
        size: 17,
        bold: true,
        color: THEME.PAPER_INK,
        align: 'center',
      });
      drawText(ctx, fitText(ctx, getStyleTagline(s), cardW - 20, 12.5, true), bx + cardW / 2, textTopY + 37, {
        size: 12.5,
        bold: true,
        color: active ? '#9A3412' : '#5C4B33',
        align: 'center',
      });
      drawText(ctx, fitText(ctx, getStylePitchHint(s), cardW - 22, 11.5), bx + cardW / 2, textTopY + 58, {
        size: 11.5,
        color: '#4A433B',
        align: 'center',
      });
      ctx.restore();

      // 外框描边（选中态荧光绿高亮粗框，未选干净墨线）
      drawRoundRect(
        ctx,
        bx,
        by,
        cardW,
        cardH,
        9,
        undefined,
        active ? THEME.LIME : hov ? THEME.BRASS : '#3A3228',
        active ? 3.2 : 1.6
      );

      ctx.restore();

      hits.addTouchTarget(bx, baseY - 6, cardW, cardH + 6, () => {
        this.selectStyle(s);
      });
    });

    ctx.restore();
  }

  /**
   * Step 2 原位展开的「微调初始阵型」面板（覆盖左侧主舞台，选完自动收起）
   */
  private renderStep2FormationPicker(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    pFade: number
  ): void {
    const styleInfo = STYLE_LABELS[this.style];
    const defFm = STYLE_DEFAULT_FORMATION[this.style];

    drawRoundRect(ctx, sx, sy, sw, sh, 10, '#101C17', THEME.BRASS, 2);

    // 顶部栏：标题 + 恢复默认 + 返回哲学选择
    drawText(ctx, t('wizard.tweak_formation'), sx + 18, sy + 26, {
      size: 18,
      bold: true,
      color: THEME.GOLD_LIGHT,
    });
    drawText(ctx, fitText(ctx, t('wizard.tweak_formation_sub', { style: tStyleName(this.style) }), sw - 330, 12.5), sx + 188, sy + 26, {
      size: 12.5,
      color: THEME.TX2,
    });
    drawButton(ctx, hits, sx + sw - 144, sy + 10, 128, 32, t('wizard.back_philosophy'), () => {
      this.formationPickerOpen = false;
    }, { variant: 'ghost', fontSize: 12.5 });

    // 防线体系 Tab + 恢复默认按钮
    const tabY = sy + 56;
    const tabW = 114;
    const tabGap = 10;
    SYS_TABS.forEach((sys, si) => {
      const lbl = t(`wizard.sys_tab.${sys}`);
      drawButton(ctx, hits, sx + 18 + si * (tabW + tabGap), tabY, tabW, 32, lbl, () => {
        this.sysTab = sys;
      }, { active: this.sysTab === sys, fontSize: 12.5 });
    });

    if (this.formation !== defFm) {
      drawButton(ctx, hits, sx + sw - 166, tabY, 150, 32, t('wizard.reset_default_form', { form: defFm }), () => {
        this.userPickedFormation = false;
        this.selectFormation(defFm);
        this.formationPickerOpen = false;
      }, { variant: 'gold', fontSize: 12 });
    }

    // 4×2 大阵型卡（保留精致迷你绿茵点阵，去掉冗余“四后卫”灰标签）
    const forms = FORMATION_SYSTEMS[this.sysTab].formations;
    const gridX = sx + 18;
    const gridY = sy + 104;
    const gridW = sw - 36;
    const gridH = sh - 122;
    const colGap = 12;
    const rowGap = 14;
    const fw = Math.floor((gridW - colGap * 3) / 4);
    const fh = Math.floor((gridH - rowGap) / 2);

    forms.forEach((f, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const fx = gridX + col * (fw + colGap);
      const fy = gridY + row * (fh + rowGap);
      const active = this.formation === f;
      const isDefault = f === defFm;
      const hov = hits.isHovered(fx, fy, fw, fh);
      const fmSys = getDefenseSystem(f);

      ctx.save();
      if (!active && !hov) {
        ctx.globalAlpha = pFade * 0.84;
      }

      drawRoundRect(ctx, fx + (active ? 4 : 2), fy + (active ? 5 : 2), fw, fh, 8, THEME.HARD_SHADOW);
      drawRoundRect(
        ctx,
        fx,
        fy,
        fw,
        fh,
        8,
        active ? '#163A29' : '#13211B',
        active ? THEME.LIME : hov ? THEME.BRASS : '#2A3B32',
        active ? 3 : 1.5
      );

      // 左侧迷你绿茵球场（共享 TacticalPitchView）
      const pw = 62;
      const ph = fh - 24;
      const px = fx + 10;
      const py = fy + 12;
      renderFormationPitchPreview(ctx, {
        x: px,
        y: py,
        w: pw,
        h: ph,
        formation: f,
        orientation: 'vertical',
        variant: 'mini',
        active,
      });

      // 右侧阵型大号编号 + 定位
      const tx = px + pw + 10;
      const tw = fx + fw - tx - 8;
      if (active) {
        drawBadge(ctx, tx, fy + 16, Math.min(64, tw), 20, t('wizard.selected_badge'), THEME.LIME, THEME.PAPER_INK);
      } else if (isDefault) {
        drawBadge(ctx, tx, fy + 16, Math.min(64, tw), 20, t('wizard.recommended_badge'), '#292115', '#F3D27A');
      }
      drawText(ctx, f, tx, fy + Math.round(fh * 0.52), {
        size: 19,
        bold: true,
        color: active ? THEME.LIME : '#F5EFE2',
        mono: true,
      });
      drawText(ctx, fitText(ctx, getFormationTagline(f, fmSys), tw, 12), tx, fy + Math.round(fh * 0.72), {
        size: 12,
        bold: active,
        color: active ? '#E2E8F0' : '#94A3B8',
      });
      ctx.restore();

      hits.addTouchTarget(fx, fy, fw, fh, () => {
        this.userPickedFormation = true;
        this.selectFormation(f);
        this.formationPickerOpen = false;
      });
    });
  }

  /**
   * Step 2 右侧伴随反馈区（彻底极简）：当前方案 + 更换阵型入口 + 放大版 11 人站位图 + 雷达与大白话优缺点
   */
  private renderStep2RightPanel(
    ctx: CanvasRenderingContext2D,
    hits: HitRegistry,
    rx: number,
    ry: number,
    rw: number,
    rh: number
  ): void {
    const pRight = easeOutCubic(Math.min(1, Math.max(0, (this.step2AnimTime - 0.08) / 0.42)));
    const yOff = Math.round((1 - pRight) * 14);
    const sys = getDefenseSystem(this.formation);
    const styleInfo = STYLE_LABELS[this.style];

    ctx.save();
    ctx.globalAlpha = Math.max(0.05, pRight);
    const topY = ry + yOff;

    // 单一沉稳伴随面板
    drawRoundRect(ctx, rx, topY, rw, rh, 10, '#121D18', 'rgba(216, 168, 66, 0.40)', 1.6);
    ctx.fillStyle = styleInfo.color;
    ctx.fillRect(rx + 2, topY + 2, rw - 4, 4);

    // 1. 顶部执教方案摘要 + 「更换阵型」折叠入口
    drawText(ctx, t('wizard.current_plan'), rx + 18, topY + 22, { size: 11.5, bold: true, color: THEME.TX3 });
    const curStyleName = tStyleName(this.style);
    drawText(ctx, isCJKLocale() ? `《${curStyleName}》` : curStyleName, rx + 18, topY + 48, {
      size: 22,
      bold: true,
      color: '#F3D27A',
    });

    const sysText = t(`wizard.sys_short.${sys}`);
    drawBadge(ctx, rx + 18, topY + 66, 126, 22, `${this.formation} · ${sysText}`, '#182C23', THEME.LIME);
    drawText(ctx, getFormationTagline(this.formation, sys), rx + 154, topY + 77, {
      size: 12.5,
      color: THEME.TX2,
    });

    drawButton(
      ctx,
      hits,
      rx + rw - 134,
      topY + 26,
      116,
      36,
      this.formationPickerOpen ? t('wizard.collapse_formation') : t('wizard.change_formation'),
      () => {
        this.formationPickerOpen = !this.formationPickerOpen;
      },
      { variant: this.formationPickerOpen ? 'gold' : 'ghost', fontSize: 12.5 }
    );

    // 2. 中部：放大版 11 人绿茵站位图（横向左攻右，充分利用宽幅比例）
    const pitchX = rx + 18;
    const pitchY = topY + 102;
    const pitchW = rw - 36;
    const pitchH = 236;
    renderFormationPitchPreview(ctx, {
      x: pitchX,
      y: pitchY,
      w: pitchW,
      h: pitchH,
      formation: this.formation,
      orientation: 'horizontal',
      variant: 'wizard',
      accentColor: styleInfo.color,
      showRoleLabels: true,
      showAttackDirLabel: t('wizard.attack_dir'),
    });

    // 3. 下部：五维雷达 + 两句大白话优缺点
    const statsY = pitchY + pitchH + 16;
    const radarColW = 186;
    const baseAxes = STYLE_BASE_RADAR[this.style];
    const sysDelta = SYSTEM_RADAR_DELTA[sys];
    const axes = baseAxes.map((v, idx) => Math.max(20, Math.min(98, v + sysDelta[idx])));
    this.drawTacticalRadar(
      ctx,
      rx + 18 + radarColW / 2,
      statsY + 76,
      44,
      axes,
      [
        t('wizard.radar.possession'),
        t('wizard.radar.pressing'),
        t('wizard.radar.defense'),
        t('wizard.radar.width'),
        t('wizard.radar.counter'),
      ],
      styleInfo.color
    );

    const pc = getStyleProsCons(this.style);
    const descX = rx + 18 + radarColW + 14;
    const descW = rw - 36 - radarColW - 14;

    drawRoundRect(ctx, descX, statsY + 14, descW, 56, 7, '#162B21', 'rgba(200, 242, 48, 0.28)', 1.2);
    drawText(ctx, t('wizard.pros'), descX + 12, statsY + 30, { size: 11.5, bold: true, color: THEME.LIME });
    drawText(ctx, fitText(ctx, pc.pros, descW - 24, 12.5), descX + 12, statsY + 51, {
      size: 12.5,
      color: '#F1F5F9',
    });

    drawRoundRect(ctx, descX, statsY + 82, descW, 56, 7, 'rgba(185, 28, 28, 0.16)', 'rgba(252, 165, 165, 0.24)', 1.2);
    drawText(ctx, t('wizard.cons'), descX + 12, statsY + 98, { size: 11.5, bold: true, color: '#FCA5A5' });
    drawText(ctx, fitText(ctx, pc.cons, descW - 24, 12.5), descX + 12, statsY + 119, {
      size: 12.5,
      color: '#F1F5F9',
    });

    // 4. 底部轻量提示（不剧透系统术语）
    drawText(ctx, t('wizard.step2_footer'), rx + rw / 2, topY + rh - 18, {
      size: 11.5,
      color: THEME.TX3,
      align: 'center',
    });

    ctx.restore();
  }

  /**
   * 右侧预览用的放大版横向 11 人绿茵站位图（左守右攻）
   */
  private drawStep2LargePitch(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    pw: number,
    ph: number,
    accentColor: string
  ): void {
    ctx.save();
    drawRoundRect(ctx, px, py, pw, ph, 8, '#17482E', 'rgba(244, 239, 228, 0.42)', 1.5);

    // 裁剪草坪条纹
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(px + 1.5, py + 1.5, pw - 3, ph - 3, 7);
    ctx.clip();
    const stripes = 8;
    const sw = pw / stripes;
    for (let i = 0; i < stripes; i++) {
      if (i % 2 === 1) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
        ctx.fillRect(px + i * sw, py, sw, ph);
      }
    }

    // 球场标线
    ctx.strokeStyle = 'rgba(244, 239, 228, 0.34)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(px + 8, py + 8, pw - 16, ph - 16);
    // 中线与中圈
    ctx.beginPath();
    ctx.moveTo(px + pw / 2, py + 8);
    ctx.lineTo(px + pw / 2, py + ph - 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px + pw / 2, py + ph / 2, ph * 0.16, 0, Math.PI * 2);
    ctx.stroke();
    // 左右大禁区与小禁区
    ctx.strokeRect(px + 8, py + ph * 0.22, pw * 0.14, ph * 0.56);
    ctx.strokeRect(px + 8, py + ph * 0.36, pw * 0.055, ph * 0.28);
    ctx.strokeRect(px + pw - 8 - pw * 0.14, py + ph * 0.22, pw * 0.14, ph * 0.56);
    ctx.strokeRect(px + pw - 8 - pw * 0.055, py + ph * 0.36, pw * 0.055, ph * 0.28);

    // 进攻方向轻提示箭头
    drawText(ctx, t('wizard.attack_dir'), px + pw - 16, py + ph - 16, {
      size: 10.5,
      bold: true,
      color: 'rgba(244, 239, 228, 0.40)',
      align: 'right',
    });

    // 11 人站位点与位置标签
    const slots = FORMATIONS[this.formation] ?? [];
    for (const slot of slots) {
      const dx = px + 26 + (slot.baseX / 88) * (pw - 64);
      const dy = py + 24 + (slot.baseY / 68) * (ph - 48);
      const isGk = slot.role === 'GK';

      ctx.fillStyle = 'rgba(4, 12, 8, 0.45)';
      ctx.beginPath();
      ctx.arc(dx + 1.5, dy + 2, 13.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isGk ? '#EAB308' : accentColor;
      ctx.beginPath();
      ctx.arc(dx, dy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#F5EFE2';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      drawText(ctx, slot.role, dx, dy + 0.5, {
        size: slot.role.length >= 3 ? 8.5 : 10,
        bold: true,
        color: isGk ? THEME.PAPER_INK : '#F8FAFC',
        align: 'center',
        mono: true,
      });
    }

    ctx.restore();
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
