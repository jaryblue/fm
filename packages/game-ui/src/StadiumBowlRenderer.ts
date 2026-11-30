/**
 * 模块化分级进化球场碗渲染器（StadiumBowlRenderer）
 * - 零 DOM、零 ctx.filter、零逐帧 shadowBlur
 * - 支持 T7 → T1 七阶 PITCH PRINT 正俯视球场内场底图，并按实测白线归一化坐标 1:1 严格校准贴合 MatchDay `PITCH_RECT`
 * - 静态层（满出血球场碗底图 + 未来自定义翻修装饰槽位）开球或贴图就绪时一次性离屏预渲染，每帧 1 次 drawImage 拷贝
 * - 动态层每帧仅绘制轻量反馈：主队进球看台光浪与相机闪光灯、雨丝、三区拍板粉笔波纹、第四官员发光电子换人牌
 * - 工程扩展点：StadiumDecorConfig 完整预留草皮花纹覆写、看台主题、广告牌标语、教练席款式与 5 方位 customProps 挂载槽位，供未来「修球场/主场装修」直接接入
 */

import { PITCH } from '../../engine/src/types';
import { ArtAssetId, AssetLoader, getStadiumBowlAssetId } from './AssetLoader';
import { drawRoundRect, drawText, getHalftonePattern } from './CanvasKit';
import { RENDER_METRICS, THEME } from './Theme';

export type StadiumTierBracket = 'grassroots' | 'pro' | 'elite';
export type TurfPatternStyle = 'stripes' | 'checker' | 'diamond' | 'classic';
export type AdBoardStyle = 'none' | 'static_wood' | 'pro_board' | 'led_ribbon';
export type DugoutStyle = 'wooden_bench' | 'glass_canopy' | 'vip_leather';
export type DecorPropSlot = 'north' | 'south' | 'west' | 'east' | 'corner';

export interface StadiumCustomProp {
  id: string;
  slot: DecorPropSlot;
  kind: 'tifo_banner' | 'corner_flag' | 'club_crest_board' | 'vip_box' | 'tree_cluster' | 'parked_cars';
  label?: string;
  color?: string;
}

export interface StadiumDecorConfig {
  /** 生效的球场视觉层级 (1=超级联赛 .. 7=社区业余联赛) */
  tier: number;
  /** 对应 T1~T7 球场内部俯视底图资源 ID */
  bowlAssetId: ArtAssetId;
  tierBracket: StadiumTierBracket;
  /** 默认跟随底图自带剪草纹；若未来装修系统指定了自定义草皮花纹，则叠加覆写 */
  turfPattern: TurfPatternStyle;
  turfPatternOverride?: TurfPatternStyle;
  standTheme: {
    primaryColor: string;
    secondaryColor: string;
    crowdDensity: number; // 0.15 ~ 0.98
    hasRoofShadow: boolean;
    hasBanners: boolean;
  };
  adBoards: {
    style: AdBoardStyle;
    slogans: string[];
  };
  floodlights: {
    tier: 1 | 2 | 3;
    color: string;
  };
  dugoutStyle: DugoutStyle;
  weather: 'sunny' | 'rain' | 'heat' | 'overcast';
  /** 仅包含玩家解锁/手动安装的未来球场内部翻修装饰件 */
  customProps: StadiumCustomProp[];
}

export interface PitchRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BowlBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * 实测七阶正俯视球场内场图中白线草皮的归一化源矩形 (1376x768)
 * 用于把任意分辨率的底图 1:1 亚像素对齐到游戏内 `PITCH_RECT`
 */
interface NormalizedPitchBox {
  nx: number;
  ny: number;
  nw: number;
  nh: number;
}

const STADIUM_BOWL_CALIBRATION: Record<number, NormalizedPitchBox> = {
  1: { nx: 0.2895, ny: 0.2285, nw: 0.4203, nh: 0.5944 },
  2: { nx: 0.2895, ny: 0.2285, nw: 0.4203, nh: 0.5944 },
  3: { nx: 0.2866, ny: 0.1979, nw: 0.4262, nh: 0.6250 },
  4: { nx: 0.2866, ny: 0.1979, nw: 0.4262, nh: 0.6250 },
  5: { nx: 0.2866, ny: 0.1979, nw: 0.4262, nh: 0.6250 },
  6: { nx: 0.2866, ny: 0.1979, nw: 0.4262, nh: 0.6250 },
  7: { nx: 0.2866, ny: 0.1979, nw: 0.4262, nh: 0.6250 },
};

interface SubBoardState {
  outNum: string;
  outName: string;
  inNum: string;
  inName: string;
  timer: number;
  maxTimer: number;
}

interface ZoneRippleState {
  zone: 'att' | 'mid' | 'def';
  timer: number;
  maxTimer: number;
}

export function resolveStadiumDecorConfig(opts: {
  tier: number;
  stadiumLv?: number;
  homePrimary: string;
  homeSecondary: string;
  clubName: string;
  weather?: 'sunny' | 'rain' | 'heat' | 'overcast';
  turfPattern?: TurfPatternStyle;
  customProps?: StadiumCustomProp[];
}): StadiumDecorConfig {
  const rawTier = Math.max(1, Math.min(7, Math.round(opts.tier || 7)));
  // 若球场基建等级较高（>= 6），可提前解锁高 1 阶球场外观
  const effectiveTier = Math.max(1, rawTier - ((opts.stadiumLv ?? 0) >= 6 ? 1 : 0));
  const tierBracket: StadiumTierBracket =
    effectiveTier >= 6 ? 'grassroots' : effectiveTier >= 3 ? 'pro' : 'elite';

  return {
    tier: effectiveTier,
    bowlAssetId: getStadiumBowlAssetId(effectiveTier),
    tierBracket,
    turfPattern: opts.turfPattern ?? (tierBracket === 'elite' ? 'checker' : 'stripes'),
    turfPatternOverride: opts.turfPattern,
    standTheme: {
      primaryColor: opts.homePrimary,
      secondaryColor: opts.homeSecondary,
      crowdDensity: tierBracket === 'grassroots' ? 0.22 : tierBracket === 'pro' ? 0.68 : 0.96,
      hasRoofShadow: tierBracket !== 'grassroots',
      hasBanners: tierBracket !== 'grassroots',
    },
    adBoards: {
      style: tierBracket === 'grassroots' ? 'static_wood' : tierBracket === 'pro' ? 'pro_board' : 'led_ribbon',
      slogans: [opts.clubName, 'PITCH PRINT LEAGUE', 'ONE MORE MATCH'],
    },
    floodlights: {
      tier: tierBracket === 'grassroots' ? 1 : tierBracket === 'pro' ? 2 : 3,
      color: tierBracket === 'grassroots' ? '#FDE68A' : tierBracket === 'pro' ? '#FEF3C7' : '#F8FAFC',
    },
    dugoutStyle: tierBracket === 'grassroots' ? 'wooden_bench' : tierBracket === 'pro' ? 'glass_canopy' : 'vip_leather',
    weather: opts.weather ?? 'sunny',
    customProps: [...(opts.customProps ?? [])],
  };
}

export class StadiumBowlRenderer {
  private config: StadiumDecorConfig | null = null;
  private cacheCanvas: HTMLCanvasElement | null = null;
  private cacheKey = '';
  private goalWaveTimer = 0;
  private goalWaveColor: string = THEME.GOLD_LIGHT;
  private flashSeeds: Array<{ rx: number; ry: number; phase: number }> = [];
  private subBoard: SubBoardState | null = null;
  private zoneRipple: ZoneRippleState | null = null;

  constructor() {
    for (let i = 0; i < 24; i++) {
      this.flashSeeds.push({
        rx: ((i * 73) % 97) / 97,
        ry: ((i * 41) % 89) / 89,
        phase: (i * 1.37) % (Math.PI * 2),
      });
    }
  }

  public configure(cfg: StadiumDecorConfig): void {
    this.config = cfg;
    this.cacheKey = '';
    // 立即预触发当前层级球场内场图加载
    AssetLoader.load(cfg.bowlAssetId);
  }

  public triggerGoal(color: string): void {
    this.goalWaveTimer = 1.6;
    this.goalWaveColor = color;
  }

  public triggerSubBoard(outNum: string, outName: string, inNum: string, inName: string): void {
    this.subBoard = { outNum, outName, inNum, inName, timer: 2.4, maxTimer: 2.4 };
  }

  public triggerZoneRipple(zone: 'att' | 'mid' | 'def'): void {
    this.zoneRipple = { zone, timer: 0.75, maxTimer: 0.75 };
  }

  public update(dtSec: number): void {
    if (this.goalWaveTimer > 0) this.goalWaveTimer = Math.max(0, this.goalWaveTimer - dtSec);
    if (this.subBoard) {
      this.subBoard.timer -= dtSec;
      if (this.subBoard.timer <= 0) this.subBoard = null;
    }
    if (this.zoneRipple) {
      this.zoneRipple.timer -= dtSec;
      if (this.zoneRipple.timer <= 0) this.zoneRipple = null;
    }
  }

  public renderStaticBowl(
    ctx: CanvasRenderingContext2D,
    bowl: BowlBounds,
    pitch: PitchRect
  ): void {
    const cfg = this.config;
    if (!cfg) return;

    const artImg = AssetLoader.get(cfg.bowlAssetId);
    const hasArt = !!(artImg && typeof ctx.drawImage === 'function');
    const cs = RENDER_METRICS.cacheScale;
    const key = [
      bowl.x, bowl.y, bowl.w, bowl.h,
      pitch.x, pitch.y, pitch.w, pitch.h,
      cs,
      cfg.tier, cfg.bowlAssetId, hasArt ? 'art' : 'proc',
      cfg.turfPatternOverride ?? 'default',
      cfg.standTheme.primaryColor,
      cfg.customProps.map(p => `${p.id}:${p.kind}:${p.color ?? ''}`).join(','),
    ].join('_');

    if (typeof document !== 'undefined') {
      if (!this.cacheCanvas || this.cacheKey !== key) {
        const off = document.createElement('canvas');
        off.width = Math.ceil(bowl.w * cs);
        off.height = Math.ceil(bowl.h * cs);
        const octx = off.getContext('2d');
        if (octx) {
          octx.scale(cs, cs);
          octx.imageSmoothingEnabled = true;
          if ('imageSmoothingQuality' in octx) octx.imageSmoothingQuality = 'high';
          const localBowl = { x: 0, y: 0, w: bowl.w, h: bowl.h };
          const localPitch = {
            x: pitch.x - bowl.x,
            y: pitch.y - bowl.y,
            w: pitch.w,
            h: pitch.h,
          };
          if (hasArt && artImg) {
            this.drawIllustratedBowl(octx, localBowl, localPitch, cfg, artImg);
          } else {
            this.drawProceduralFallback(octx, localBowl, localPitch, cfg);
          }
          this.cacheCanvas = off;
          this.cacheKey = key;
        }
      }
      if (this.cacheCanvas) {
        ctx.drawImage(this.cacheCanvas, bowl.x, bowl.y, bowl.w, bowl.h);
        return;
      }
    }

    if (hasArt && artImg) {
      this.drawIllustratedBowl(ctx, bowl, pitch, cfg, artImg);
    } else {
      this.drawProceduralFallback(ctx, bowl, pitch, cfg);
    }
  }

  /**
   * 正式路径：绘制满出血 PITCH PRINT 七阶正俯视球场内部图，并按实测白线矩形 1:1 严丝合缝映射至 `pitch`
   */
  private drawIllustratedBowl(
    ctx: CanvasRenderingContext2D,
    bowl: BowlBounds,
    pitch: PitchRect,
    cfg: StadiumDecorConfig,
    artImg: HTMLImageElement
  ): void {
    // 1. 深草暗色托底（覆盖底图下沿 660~720 底部指挥台后方区域，无接缝）
    ctx.fillStyle = '#0B1410';
    ctx.fillRect(bowl.x, bowl.y, bowl.w, bowl.h);

    // 2. 1:1 亚像素坐标校准绘制：让底图中的草皮白线精准贴合 MatchDay `PITCH_RECT`
    const cal = STADIUM_BOWL_CALIBRATION[cfg.tier] ?? STADIUM_BOWL_CALIBRATION[7];
    const destW = pitch.w / cal.nw;
    const destH = pitch.h / cal.nh;
    const destX = pitch.x - cal.nx * destW;
    const destY = pitch.y - cal.ny * destH;

    ctx.save();
    ctx.beginPath();
    ctx.rect(bowl.x, bowl.y, bowl.w, bowl.h);
    ctx.clip();
    ctx.drawImage(artImg, destX, destY, destW, destH);

    // 底部极淡短距渐隐，保留南看台与教练席完整透出在悬浮手牌后方
    const bottomFade = ctx.createLinearGradient(0, bowl.y + bowl.h - 76, 0, bowl.y + bowl.h);
    bottomFade.addColorStop(0, 'rgba(10, 22, 17, 0)');
    bottomFade.addColorStop(0.65, 'rgba(10, 22, 17, 0.28)');
    bottomFade.addColorStop(1, 'rgba(10, 22, 17, 0.58)');
    ctx.fillStyle = bottomFade;
    ctx.fillRect(bowl.x, bowl.y + bowl.h - 76, bowl.w, 76);
    ctx.restore();

    // 3. 若未来「修球场」系统启用了自定义草皮剪草纹覆写，在草皮安全区内叠加半透明花纹
    if (cfg.turfPatternOverride) {
      this.drawTurfPatternOverlay(ctx, pitch, cfg.turfPatternOverride);
    }

    // 4. 球门立体球网（紧贴左右球门框，增强进球网颤视觉定位）
    const goalH = (7.32 / PITCH.WIDTH) * pitch.h;
    const goalTop = pitch.y + (pitch.h - goalH) / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.strokeStyle = 'rgba(244, 239, 228, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.fillRect(pitch.x - 6, goalTop, 6, goalH);
    ctx.fillRect(pitch.x + pitch.w, goalTop, 6, goalH);
    ctx.strokeRect(pitch.x - 6, goalTop, 6, goalH);
    ctx.strokeRect(pitch.x + pitch.w, goalTop, 6, goalH);
    ctx.restore();

    // 5. 未来可扩展自定义装饰槽位叠层（customProps，仅当玩家安装装修件时渲染）
    if (cfg.customProps.length > 0) {
      this.drawCustomPropsOverlay(ctx, bowl, pitch, cfg);
    }
  }

  private drawTurfPatternOverlay(
    ctx: CanvasRenderingContext2D,
    pitch: PitchRect,
    pattern: TurfPatternStyle
  ): void {
    const cols = 10;
    const rows = 6;
    const sw = pitch.w / cols;
    const sh = pitch.h / rows;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    if (pattern === 'checker') {
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          if ((i + j) % 2 === 0) ctx.fillRect(pitch.x + i * sw, pitch.y + j * sh, sw, sh);
        }
      }
    } else if (pattern === 'diamond') {
      ctx.beginPath();
      ctx.rect(pitch.x, pitch.y, pitch.w, pitch.h);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 18;
      for (let d = -pitch.h; d < pitch.w + pitch.h; d += 72) {
        ctx.beginPath();
        ctx.moveTo(pitch.x + d, pitch.y);
        ctx.lineTo(pitch.x + d + pitch.h, pitch.y + pitch.h);
        ctx.moveTo(pitch.x + d + pitch.h, pitch.y);
        ctx.lineTo(pitch.x + d, pitch.y + pitch.h);
        ctx.stroke();
      }
    } else if (pattern === 'stripes') {
      for (let i = 0; i < cols; i += 2) {
        ctx.fillRect(pitch.x + i * sw, pitch.y, sw, pitch.h);
      }
    }
    ctx.restore();
  }

  private drawCustomPropsOverlay(
    ctx: CanvasRenderingContext2D,
    bowl: BowlBounds,
    pitch: PitchRect,
    cfg: StadiumDecorConfig
  ): void {
    for (const prop of cfg.customProps) {
      if (prop.kind === 'tifo_banner') {
        const bx = prop.slot === 'east' ? pitch.x + pitch.w + 18 : pitch.x - 34;
        drawRoundRect(ctx, bx, pitch.y + pitch.h * 0.28, 16, pitch.h * 0.44, 3, prop.color ?? cfg.standTheme.primaryColor, THEME.GOLD_LIGHT, 1.4);
      } else if (prop.kind === 'club_crest_board') {
        const bw = 148;
        const bx = pitch.x + (pitch.w - bw) / 2;
        const by = pitch.y - 22;
        drawRoundRect(ctx, bx, by, bw, 16, 3, prop.color ?? cfg.standTheme.primaryColor, THEME.GOLD_LIGHT, 1.2);
        if (prop.label) {
          drawText(ctx, prop.label.slice(0, 10), bx + bw / 2, by + 8, {
            size: 10.5,
            bold: true,
            color: THEME.PAPER_CREAM,
            align: 'center',
            rawSize: true,
          });
        }
      } else if (prop.kind === 'corner_flag') {
        const col = prop.color ?? cfg.standTheme.primaryColor;
        const corners = [
          [pitch.x, pitch.y],
          [pitch.x + pitch.w, pitch.y],
          [pitch.x, pitch.y + pitch.h],
          [pitch.x + pitch.w, pitch.y + pitch.h],
        ];
        ctx.save();
        ctx.fillStyle = col;
        for (const [cx, cy] of corners) {
          ctx.beginPath();
          ctx.arc(cx, cy, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (prop.kind === 'vip_box') {
        drawRoundRect(ctx, pitch.x + pitch.w * 0.36, Math.max(bowl.y + 4, pitch.y - 34), pitch.w * 0.28, 12, 3, '#1E293B', prop.color ?? THEME.GOLD_LIGHT, 1.2);
      }
    }
  }

  /**
   * 降级兜底路径（贴图异步加载首帧或无图形环境的 Headless CLI 模式下使用）
   */
  private drawProceduralFallback(
    ctx: CanvasRenderingContext2D,
    bowl: BowlBounds,
    pitch: PitchRect,
    cfg: StadiumDecorConfig
  ): void {
    const outerBg =
      cfg.tierBracket === 'grassroots' ? '#1E2720' :
      cfg.tierBracket === 'pro' ? '#241B19' : '#101820';
    ctx.fillStyle = outerBg;
    ctx.fillRect(bowl.x, bowl.y, bowl.w, bowl.h);

    const cols = 10;
    const rows = 6;
    const sw = pitch.w / cols;
    const sh = pitch.h / rows;
    if (cfg.turfPattern === 'checker') {
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          ctx.fillStyle = (i + j) % 2 === 0 ? THEME.BG_PITCH : THEME.BG_PITCH_ALT;
          ctx.fillRect(pitch.x + i * sw, pitch.y + j * sh, sw + 0.5, sh + 0.5);
        }
      }
    } else {
      for (let i = 0; i < cols; i++) {
        ctx.fillStyle = i % 2 === 0 ? THEME.BG_PITCH : THEME.BG_PITCH_ALT;
        ctx.fillRect(pitch.x + i * sw, pitch.y, sw + 0.5, pitch.h);
      }
    }

    const pitchHt = getHalftonePattern(ctx, true);
    if (pitchHt) {
      ctx.save();
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = pitchHt;
      ctx.fillRect(pitch.x, pitch.y, pitch.w, pitch.h);
      ctx.restore();
    }

    ctx.strokeStyle = 'rgba(244, 239, 228, 0.76)';
    ctx.lineWidth = 2;
    ctx.strokeRect(pitch.x, pitch.y, pitch.w, pitch.h);
    ctx.beginPath();
    ctx.moveTo(pitch.x + pitch.w / 2, pitch.y);
    ctx.lineTo(pitch.x + pitch.w / 2, pitch.y + pitch.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(pitch.x + pitch.w / 2, pitch.y + pitch.h / 2, (9.15 / PITCH.LENGTH) * pitch.w, 0, Math.PI * 2);
    ctx.stroke();

    const boxW = (16.5 / PITCH.LENGTH) * pitch.w;
    const boxH = (40.32 / PITCH.WIDTH) * pitch.h;
    const sixW = (5.5 / PITCH.LENGTH) * pitch.w;
    const sixH = (18.32 / PITCH.WIDTH) * pitch.h;
    const goalH = (7.32 / PITCH.WIDTH) * pitch.h;
    ctx.strokeRect(pitch.x, pitch.y + (pitch.h - boxH) / 2, boxW, boxH);
    ctx.strokeRect(pitch.x + pitch.w - boxW, pitch.y + (pitch.h - boxH) / 2, boxW, boxH);
    ctx.strokeRect(pitch.x, pitch.y + (pitch.h - sixH) / 2, sixW, sixH);
    ctx.strokeRect(pitch.x + pitch.w - sixW, pitch.y + (pitch.h - sixH) / 2, sixW, sixH);

    const goalTop = pitch.y + (pitch.h - goalH) / 2;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(pitch.x - 6, goalTop, 6, goalH);
    ctx.fillRect(pitch.x + pitch.w, goalTop, 6, goalH);
    ctx.strokeRect(pitch.x - 6, goalTop, 6, goalH);
    ctx.strokeRect(pitch.x + pitch.w, goalTop, 6, goalH);
  }

  public renderDynamicOverlays(
    ctx: CanvasRenderingContext2D,
    bowl: BowlBounds,
    pitch: PitchRect,
    elapsedSec: number
  ): void {
    const cfg = this.config;
    if (!cfg) return;

    // 1. 拍板出牌时的三区粉笔战术波纹
    if (this.zoneRipple) {
      const p = 1 - this.zoneRipple.timer / this.zoneRipple.maxTimer;
      const thirdW = pitch.w / 3;
      const zx = this.zoneRipple.zone === 'def' ? pitch.x : this.zoneRipple.zone === 'mid' ? pitch.x + thirdW : pitch.x + thirdW * 2;
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - p) * 0.28);
      ctx.fillStyle = THEME.LIME;
      ctx.fillRect(zx, pitch.y, thirdW, pitch.h);
      ctx.strokeStyle = THEME.LIME;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(zx + p * 8, pitch.y + p * 8, thirdW - p * 16, pitch.h - p * 16);
      ctx.restore();
    }

    // 2. 进球看台光浪 + 相机快门闪光灯群（在球场外围看台区域闪烁，不干扰草皮中央）
    if (this.goalWaveTimer > 0) {
      const alpha = Math.min(1, this.goalWaveTimer / 0.6);
      ctx.save();
      ctx.globalAlpha = alpha * 0.34;
      ctx.strokeStyle = this.goalWaveColor;
      ctx.lineWidth = 8;
      ctx.strokeRect(pitch.x - 10, pitch.y - 10, pitch.w + 20, pitch.h + 20);
      for (const s of this.flashSeeds) {
        const blink = Math.sin(elapsedSec * 16 + s.phase);
        if (blink < 0.45) continue;
        const fx = bowl.x + s.rx * bowl.w;
        const fy = bowl.y + s.ry * bowl.h;
        if (fx > pitch.x - 4 && fx < pitch.x + pitch.w + 4 && fy > pitch.y - 4 && fy < pitch.y + pitch.h + 4) continue;
        ctx.globalAlpha = alpha * 0.9;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(fx - 2, fy - 2, 4, 4);
      }
      ctx.restore();
    }

    // 3. 大雨细斜雨丝
    if (cfg.weather === 'rain') {
      ctx.save();
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 28; i++) {
        const rx = bowl.x + ((i * 97 + elapsedSec * 140) % bowl.w);
        const ry = bowl.y + ((i * 59 + elapsedSec * 320) % bowl.h);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 4, ry + 12);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. 第四官员发光电子换人牌（从底部边线平滑滑出停留后再滑回，不阻塞操作）
    if (this.subBoard) {
      const sb = this.subBoard;
      const elapsed = sb.maxTimer - sb.timer;
      const slideInDur = 0.28;
      const slideOutDur = 0.30;
      let slideProgress = 1;
      if (elapsed < slideInDur) {
        const t = Math.max(0, Math.min(1, elapsed / slideInDur));
        slideProgress = 1 - Math.pow(1 - t, 3);
      } else if (sb.timer < slideOutDur) {
        const t = Math.max(0, Math.min(1, sb.timer / slideOutDur));
        slideProgress = t * t * (3 - 2 * t);
      }
      const bw = 324;
      const bh = 44;
      const bx = Math.round(pitch.x + (pitch.w - bw) / 2);
      const targetY = Math.round(pitch.y + pitch.h - bh + 10);
      const hiddenY = Math.round(pitch.y + pitch.h + 56);
      const by = Math.round(hiddenY + (targetY - hiddenY) * slideProgress);
      const alpha = Math.max(0, Math.min(1, slideProgress * 1.15));

      ctx.save();
      ctx.beginPath();
      ctx.rect(pitch.x - 20, pitch.y, pitch.w + 40, pitch.h + 26);
      ctx.clip();
      ctx.globalAlpha = alpha;
      // 左右握把
      drawRoundRect(ctx, bx - 10, by + 10, 10, 24, 3, '#0F172A', '#475569', 1.5);
      drawRoundRect(ctx, bx + bw, by + 10, 10, 24, 3, '#0F172A', '#475569', 1.5);
      // 电子牌机身与顶部 LED 边条
      drawRoundRect(ctx, bx, by, bw, bh, 6, '#090D16', THEME.GOLD_LIGHT, 2);
      ctx.fillStyle = 'rgba(216, 168, 66, 0.22)';
      ctx.fillRect(bx + 6, by + 3, bw - 12, 2);
      drawText(ctx, `↓ ${sb.outNum} ${sb.outName.slice(0, 4)}`, bx + 16, by + 23, {
        size: 14,
        bold: true,
        color: '#FF4D4F',
        mono: true,
        rawSize: true,
      });
      drawText(ctx, '|', bx + bw / 2, by + 23, { size: 14, color: '#475569', align: 'center', rawSize: true });
      drawText(ctx, `↑ ${sb.inNum} ${sb.inName.slice(0, 4)}`, bx + bw - 16, by + 23, {
        size: 14,
        bold: true,
        color: '#4ADE80',
        align: 'right',
        mono: true,
        rawSize: true,
      });
      ctx.restore();
    }
  }
}
