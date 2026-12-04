/**
 * V6 八卦战术星盘共享视觉渲染原语（精密黄铜天球仪 + 高精鎏金雕纹版）
 * 供 MetaScreen 全景星盘与 TitleScreen 建队 Step 2 正上方特写星盘复用
 * 禁用 shadowBlur，结合 bg_skill_constellation 星轨底图、双层黄铜倒角环、方向箭头与全套透明金属雕纹
 */

import { t } from '../../core/src/i18n';
import type { V6PassiveDef, V6SatelliteKey } from '../../core/src/v6';
import type { DefenseSystem, DirectiveTendency, DirectiveZone, TacticalStyle } from '../../engine/src/types';
import { AssetLoader } from './AssetLoader';
import { drawText, getHalftonePattern } from './CanvasKit';
import { IS_MOBILE, THEME } from './Theme';
import { drawIcon, drawSkillGlyph, SkillGlyphKind } from './VectorIcons';

export const ASTROLABE_STYLE_GLYPH: Record<TacticalStyle, SkillGlyphKind> = {
  tiki_taka: 'tiki',
  gegenpress: 'press',
  wing_play: 'wing',
  counter: 'counter',
  park_bus: 'bus',
  balanced: 'balanced',
};

export const ASTROLABE_SYSTEM_GLYPH: Record<DefenseSystem, SkillGlyphKind> = {
  '4-back': 'sys_4back',
  '3-back': 'sys_3back',
  '5-back': 'sys_5back',
};

export const ASTROLABE_ZONE_COLOR: Record<DirectiveZone, string> = {
  ATT: THEME.VERMILION,
  MID: THEME.COBALT,
  DEF: THEME.LIME,
};

export const ASTROLABE_ZONE_LABEL: Record<DirectiveZone, string> = {
  ATT: 'astro.zone.ATT',
  MID: 'astro.zone.MID',
  DEF: 'astro.zone.DEF',
};

export function getAstrolabeZoneLabel(zone: DirectiveZone): string {
  return t(ASTROLABE_ZONE_LABEL[zone]);
}

export function getAstrolabePassiveGlyph(p: V6PassiveDef): SkillGlyphKind {
  if (p.tier === 'origin') {
    if (p.style) return ASTROLABE_STYLE_GLYPH[p.style];
    if (p.system) return ASTROLABE_SYSTEM_GLYPH[p.system];
  }
  if (p.tier === 'rare') return 'keystone';
  const sd = p.statDelta;
  const tm = p.tacticalMod;
  if (sd?.shooting || tm?.longShotBias || tm?.boxCrashBonus) return 'stat_shoot';
  if (sd?.passing || sd?.composure || tm?.shortPassBias || tm?.throughPassBias) return 'stat_pass';
  if (sd?.defending || sd?.goalkeeping || p.blockBonus || p.oppShotXgPenalty || p.startingShields || (tm?.lineShift ?? 0) < 0) {
    return 'stat_def';
  }
  if (sd?.pace || tm?.crossBias || tm?.overlapDepthBonus || tm?.dualOverlap || tm?.pressDistBonus) return 'stat_pace';
  return 'stat_fit';
}

/** 离屏缓存：512×512 大明火午夜蓝珐琅 + 同心玑镂拉丝 + 细碎古金箔底盘（零运行时开销，未放入外部贴图时自动生效） */
let cachedEnamelCanvas: HTMLCanvasElement | null = null;
function getProceduralEnamelDialCanvas(): HTMLCanvasElement | null {
  if (cachedEnamelCanvas) return cachedEnamelCanvas;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const size = 512;
  const half = size / 2;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;

  // 深午夜蓝大明火珐琅基底渐变
  const baseGrad = g.createRadialGradient(half, half, 12, half, half, half);
  baseGrad.addColorStop(0, '#183656');
  baseGrad.addColorStop(0.38, '#112741');
  baseGrad.addColorStop(0.75, '#0B1A2D');
  baseGrad.addColorStop(1, '#060F1B');
  g.fillStyle = baseGrad;
  g.fillRect(0, 0, size, size);

  // 54 道极细同心玑镂车花凹槽（高低光交替）
  for (let i = 1; i <= 54; i++) {
    const r = (i / 54) * (half - 4);
    g.strokeStyle = i % 2 === 0 ? 'rgba(130, 186, 240, 0.085)' : 'rgba(2, 6, 14, 0.34)';
    g.lineWidth = i % 2 === 0 ? 0.9 : 1.15;
    g.beginPath();
    g.arc(half, half, r, 0, Math.PI * 2);
    g.stroke();
  }

  // 12 道微弱放射状太阳纹光泽
  for (let s = 0; s < 12; s++) {
    const a = (s * Math.PI * 2) / 12;
    const rg = g.createLinearGradient(
      half + Math.cos(a) * 20,
      half + Math.sin(a) * 20,
      half + Math.cos(a) * half,
      half + Math.sin(a) * half
    );
    rg.addColorStop(0, 'rgba(165, 210, 255, 0.045)');
    rg.addColorStop(1, 'rgba(165, 210, 255, 0)');
    g.strokeStyle = rg;
    g.lineWidth = 18;
    g.beginPath();
    g.moveTo(half, half);
    g.lineTo(half + Math.cos(a) * half, half + Math.sin(a) * half);
    g.stroke();
  }

  // 48 颗确定性分布的古金箔微尘（砂金石/珐琅星尘质感）
  for (let f = 0; f < 48; f++) {
    const h1 = Math.sin(f * 127.1 + 31.7) * 43758.5453;
    const h2 = Math.sin(f * 269.5 + 183.3) * 43758.5453;
    const u = h1 - Math.floor(h1);
    const v = h2 - Math.floor(h2);
    const rad = 36 + Math.sqrt(u) * (half - 48);
    const ang = v * Math.PI * 2;
    const fx = half + Math.cos(ang) * rad;
    const fy = half + Math.sin(ang) * rad;
    const fr = 0.7 + ((f % 4) * 0.32);
    g.fillStyle = f % 3 === 0 ? 'rgba(248, 224, 146, 0.55)' : 'rgba(216, 168, 66, 0.36)';
    g.beginPath();
    g.arc(fx, fy, fr, 0, Math.PI * 2);
    g.fill();
  }

  cachedEnamelCanvas = c;
  return c;
}

/** 离屏缓存：自动将纯白底高精钟表齿轮图抠成带柔和抗锯齿边缘的透明 RGBA Sprite，并按景深预烘焙压暗（每张图仅执行一次） */
const transparentGearCache = new Map<string, HTMLCanvasElement>();
function getTransparentGearSprite(id: 'gear_watch_brass' | 'gear_watch_steel', depth: 1 | 2 | 3 = 1): HTMLCanvasElement | null {
  const cacheKey = `${id}_${depth}`;
  const cached = transparentGearCache.get(cacheKey);
  if (cached) return cached;
  const img = AssetLoader.get(id);
  if (!img) return null;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;

  const size = IS_MOBILE ? 256 : 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;
  g.drawImage(img, 0, 0, size, size);

  try {
    const imgData = g.getImageData(0, 0, size, size);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const gr = d[i + 1];
      const b = d[i + 2];
      const maxC = r > gr ? (r > b ? r : b) : gr > b ? gr : b;
      const minC = r < gr ? (r < b ? r : b) : gr < b ? gr : b;
      const sat = maxC - minC;
      // 纯白/近白底色（含轮辐镂空内部白底）平滑羽化为透明
      if (minC > 224 && sat < 26) {
        const t = Math.min(1, Math.max(0, (minC - 224) / 22));
        d[i + 3] = Math.round(d[i + 3] * (1 - t));
      }
    }
    g.putImageData(imgData, 0, 0);
  } catch {
    // 跨域或受限环境兜底保留原图
  }

  if (depth >= 2) {
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = depth === 2 ? 'rgba(6, 14, 12, 0.38)' : 'rgba(4, 10, 8, 0.68)';
    g.fillRect(0, 0, size, size);
    g.restore();
  }

  transparentGearCache.set(cacheKey, c);
  return c;
}

/** 绘制高精度分层黄铜/精钢/铸铁铆钉（带沉孔投影、11点钟金属高光、一字螺槽与边缘反光，零 shadowBlur） */
export function drawBrassRivet(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  sr = 3.4,
  tone: 'brass' | 'steel' | 'iron' = 'brass',
  slotAngle = 0.35
): void {
  ctx.save();
  ctx.fillStyle = 'rgba(2, 6, 4, 0.78)';
  ctx.beginPath();
  ctx.arc(rx + 0.85, ry + 1.05, sr + 0.85, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = tone === 'brass' ? '#4A340E' : tone === 'steel' ? '#24343B' : '#181E1C';
  ctx.beginPath();
  ctx.arc(rx, ry, sr + 0.45, 0, Math.PI * 2);
  ctx.fill();

  const grad = ctx.createLinearGradient(rx - sr, ry - sr, rx + sr, ry + sr);
  if (tone === 'brass') {
    grad.addColorStop(0, '#FFF4C2');
    grad.addColorStop(0.42, '#D8A842');
    grad.addColorStop(0.82, '#8F671E');
    grad.addColorStop(1, '#4A320A');
  } else if (tone === 'steel') {
    grad.addColorStop(0, '#E2E8F0');
    grad.addColorStop(0.45, '#94A3B8');
    grad.addColorStop(0.85, '#475569');
    grad.addColorStop(1, '#1E293B');
  } else {
    grad.addColorStop(0, '#64748B');
    grad.addColorStop(0.5, '#33413D');
    grad.addColorStop(1, '#141B19');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(rx, ry, sr, 0, Math.PI * 2);
  ctx.fill();

  if (sr >= 2.2) {
    const dx = Math.cos(slotAngle) * sr * 0.68;
    const dy = Math.sin(slotAngle) * sr * 0.68;
    ctx.strokeStyle = '#0B0E0C';
    ctx.lineWidth = Math.max(0.9, sr * 0.28);
    ctx.beginPath();
    ctx.moveTo(rx - dx, ry - dy);
    ctx.lineTo(rx + dx, ry + dy);
    ctx.stroke();

    ctx.strokeStyle = tone === 'brass' ? 'rgba(255, 248, 214, 0.55)' : 'rgba(226, 232, 240, 0.40)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(rx - dx, ry - dy + 0.75);
    ctx.lineTo(rx + dx, ry + dy + 0.75);
    ctx.stroke();
  }

  ctx.fillStyle = tone === 'iron' ? 'rgba(226, 232, 240, 0.35)' : 'rgba(255, 252, 235, 0.85)';
  ctx.beginPath();
  ctx.arc(rx - sr * 0.36, ry - sr * 0.36, Math.max(0.65, sr * 0.22), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 绘制机芯压盖夹板（跨越齿轮轴心，制造“齿轮嵌在机芯夹层中转动”的真 3D 穿插立体感） */
function drawMovementBridgeClamp(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  width: number,
  alpha = 0.85
): void {
  const ang = Math.atan2(by - ay, bx - ax);
  const len = Math.hypot(bx - ax, by - ay);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(ax, ay);
  ctx.rotate(ang);

  // 压盖在齿轮上方的深重投影
  ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
  ctx.beginPath();
  ctx.roundRect(3, -width / 2 + 4, len, width, width / 2);
  ctx.fill();

  // 拉丝暗古铜倒角夹板
  const bg = ctx.createLinearGradient(0, -width / 2, 0, width / 2);
  bg.addColorStop(0, '#4E412B');
  bg.addColorStop(0.35, '#2A241B');
  bg.addColorStop(1, '#12100C');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(0, -width / 2, len, width, width / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(216, 168, 66, 0.36)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // 两端一字槽固定螺丝
  for (const sx of [width * 0.65, len - width * 0.65]) {
    const sr = Math.max(2.6, width * 0.28);
    ctx.fillStyle = '#8F774B';
    ctx.beginPath();
    ctx.arc(sx, 0, sr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#070A08';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx - sr * 0.65, -sr * 0.25);
    ctx.lineTo(sx + sr * 0.65, sr * 0.25);
    ctx.stroke();
  }
  ctx.restore();
}

/** 绘制高精钟表齿轮（优先使用抠底透明高精贴图，未放入贴图时自动回退风格化景深矢量齿轮） */
export function drawStylizedDepthGear(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  pitchR: number,
  teeth: number,
  angle: number,
  opts: {
    depth: 1 | 2 | 3; // 1=近中层咬合轮 2=中深层传动轮 3=最深底层巨轮
    spokes: number;
    sprite?: 'gear_watch_brass' | 'gear_watch_steel';
    toothH?: number;
  }
): void {
  const spriteId = opts.sprite ?? (opts.depth === 1 ? 'gear_watch_brass' : 'gear_watch_steel');
  const sprite = getTransparentGearSprite(spriteId, opts.depth);

  if (sprite && typeof ctx.drawImage === 'function') {
    const drawR = pitchR * 1.13;
    const alpha = opts.depth === 1 ? 0.90 : opts.depth === 2 ? 0.62 : 0.30;
    const shadowOff = opts.depth === 1 ? 7 : opts.depth === 2 ? 4 : 0;
    ctx.save();
    ctx.translate(gx, gy);

    if (shadowOff > 0) {
      ctx.save();
      ctx.globalAlpha = opts.depth === 1 ? 0.56 : 0.34;
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(shadowOff, shadowOff + 2, pitchR * 0.98, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.globalAlpha = alpha;
    ctx.rotate(angle);
    ctx.drawImage(sprite, -drawR, -drawR, drawR * 2, drawR * 2);
    ctx.restore();
    return;
  }

  const toothH = opts.toothH ?? Math.max(3.2, Math.min(8.5, ((Math.PI * pitchR) / teeth) * 0.72));
  const rTip = pitchR + toothH * 0.44;
  const rRoot = Math.max(6, pitchR - toothH * 0.50);
  const rRimInner = Math.max(4, rRoot * 0.78);
  const rHub = Math.max(4.5, rRoot * 0.26);
  const step = (Math.PI * 2) / teeth;

  const style =
    opts.depth === 1
      ? { alpha: 0.78, fillHi: '#6E572A', fillLo: '#292112', stroke: '#060C09', rimLine: 'rgba(216, 168, 66, 0.42)', cutout: '#050B08', shadowOff: 5, shadowAlpha: 0.65 }
      : opts.depth === 2
      ? { alpha: 0.50, fillHi: '#3A4644', fillLo: '#161E1C', stroke: '#050A08', rimLine: 'rgba(148, 178, 168, 0.22)', cutout: '#040907', shadowOff: 3, shadowAlpha: 0.48 }
      : { alpha: 0.26, fillHi: '#1D2C26', fillLo: '#0B1410', stroke: '#040806', rimLine: 'rgba(110, 150, 134, 0.14)', cutout: '#030705', shadowOff: 0, shadowAlpha: 0 };

  const traceGearOutline = (ox: number, oy: number) => {
    ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a0 = angle + i * step;
      const a1 = a0 + step * 0.20;
      const a2 = a0 + step * 0.32;
      const a3 = a0 + step * 0.66;
      const a4 = a0 + step * 0.78;
      if (i === 0) ctx.moveTo(gx + ox + Math.cos(a0) * rRoot, gy + oy + Math.sin(a0) * rRoot);
      else ctx.lineTo(gx + ox + Math.cos(a0) * rRoot, gy + oy + Math.sin(a0) * rRoot);
      ctx.lineTo(gx + ox + Math.cos(a1) * rRoot, gy + oy + Math.sin(a1) * rRoot);
      ctx.lineTo(gx + ox + Math.cos(a2) * rTip, gy + oy + Math.sin(a2) * rTip);
      ctx.lineTo(gx + ox + Math.cos(a3) * rTip, gy + oy + Math.sin(a3) * rTip);
      ctx.lineTo(gx + ox + Math.cos(a4) * rRoot, gy + oy + Math.sin(a4) * rRoot);
    }
    ctx.closePath();
  };

  ctx.save();
  ctx.globalAlpha = style.alpha;
  if (style.shadowOff > 0) {
    traceGearOutline(style.shadowOff, style.shadowOff + 1.5);
    ctx.fillStyle = `rgba(0, 0, 0, ${style.shadowAlpha})`;
    ctx.fill();
  }
  traceGearOutline(0, 0);
  const mg = ctx.createLinearGradient(gx - rTip, gy - rTip, gx + rTip, gy + rTip);
  mg.addColorStop(0, style.fillHi);
  mg.addColorStop(1, style.fillLo);
  ctx.fillStyle = mg;
  ctx.fill();
  ctx.strokeStyle = style.stroke;
  ctx.lineWidth = opts.depth === 1 ? 1.4 : 1.0;
  ctx.stroke();
  if (rRimInner > rHub + 4 && opts.spokes >= 3) {
    const spokeSpan = (Math.PI * 2) / opts.spokes;
    const padA = Math.min(0.26, 3.8 / Math.max(10, rRimInner));
    for (let s = 0; s < opts.spokes; s++) {
      const sa0 = angle + s * spokeSpan + padA;
      const sa1 = angle + (s + 1) * spokeSpan - padA;
      if (sa1 <= sa0) continue;
      ctx.beginPath();
      ctx.arc(gx, gy, rRimInner, sa0, sa1, false);
      ctx.arc(gx, gy, rHub + 2, sa1, sa0, true);
      ctx.closePath();
      ctx.fillStyle = style.cutout;
      ctx.fill();
    }
  }
  ctx.strokeStyle = style.rimLine;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(gx, gy, rRoot * 0.90, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = style.fillLo;
  ctx.beginPath();
  ctx.arc(gx, gy, rHub, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = style.rimLine;
  ctx.stroke();
  ctx.restore();
}

/** 绘制带暗底槽 + 拉丝黄铜主线 + 内沿高光的立体金属星环 */
function drawBeveledBrassRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  width: number,
  primaryColor: string,
  highlightAlpha = 0.52
): void {
  ctx.strokeStyle = 'rgba(5, 11, 9, 0.85)';
  ctx.lineWidth = width + 2.8;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = primaryColor;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = `rgba(255, 244, 198, ${highlightAlpha})`;
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(2, r - width * 0.42), -Math.PI * 0.92, -Math.PI * 0.15);
  ctx.stroke();
}

let astrolabeBackdropCache: { key: string; canvas: HTMLCanvasElement } | null = null;

export interface AstrolabeBackdropOpts {
  backdropAlpha?: number;
  topArchOnly?: boolean;
  outerAngle?: number;
  innerAngle?: number;
  transparentBackdrop?: boolean;
  /** 150° 宽幅折扇降噪模式：压暗盘芯珐琅与辅助线对比度，释放 -164°~-16° 宽扇聚光区 */
  wideFanMode?: boolean;
  /** 内环轴承半径比例（默认 0.50，宽扇模式推荐 0.44 以拓宽外环径向纵深） */
  innerRingRatio?: number;
  /** 当前 12 点钟流派主题色（用于宽扇微光染色） */
  accentColor?: string;
  /** PITCH PRINT v1.0 扁平黄铜线雕罗盘模式（去 3D 齿轮、深松柏绿粉笔战术桌 + 哑光黄铜粗墨线双环） */
  pitchPrintMode?: boolean;
}

/**
 * 独立解耦的 PITCH PRINT 舞台底盘渲染器（未来若要将黄铜罗盘替换为黑胶盘/战术磁板等物件，只需替换此函数）
 */
export function drawPitchPrintAstrolabeBackdrop(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  baseR: number,
  rect: { x: number; y: number; w: number; h: number },
  outerAngle: number,
  innerAngle: number,
  innerRingRatio = 0.43
): void {
  ctx.save();
  // 1. 深松柏绿哑光战术黑板底 (#112920) + 极细球场粉笔网格线
  ctx.fillStyle = THEME.BG_PANEL;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

  const ht = getHalftonePattern(ctx, true);
  if (ht) {
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = ht;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.globalAlpha = 1;
  }

  // 粉笔球场战术辅助线（呼应战术室黑板）
  const pad = 16;
  ctx.strokeStyle = 'rgba(244, 239, 228, 0.10)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(rect.x + pad, rect.y + pad, rect.w - pad * 2, rect.h - pad * 2);
  // 中线与中圈虚影
  ctx.beginPath();
  ctx.moveTo(cx, rect.y + pad);
  ctx.lineTo(cx, rect.y + rect.h - pad);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(244, 239, 228, 0.08)';
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(cx, cy, baseR * 0.72, -Math.PI, 0);
  ctx.stroke();
  ctx.setLineDash([]);

  // 2. 硬偏移纯色投影（PITCH PRINT 标志性实体感，零 shadowBlur）
  const outerR = baseR * 1.02;
  ctx.fillStyle = THEME.HARD_SHADOW;
  ctx.beginPath();
  ctx.arc(cx + 5, cy + 6, outerR + 2, 0, Math.PI * 2);
  ctx.fill();

  // 3. 外环哑光黄铜双层线雕表圈（粗黑硬墨线 #111412 + 纯色哑光黄铜 #D8A842）
  ctx.fillStyle = THEME.BRASS;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = THEME.INK_LINE;
  ctx.lineWidth = 2.8;
  ctx.stroke();

  // 外环内盘面：深松石绿绒面 (#0E231B)
  const dialR = baseR * 0.965;
  ctx.fillStyle = THEME.BG_MID;
  ctx.beginPath();
  ctx.arc(cx, cy, dialR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = THEME.INK_LINE;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // 4. 12 点钟活跃扇区浅荧光青/黄铜微染聚光（-164° ~ -16°）
  const halfSpan = (74 * Math.PI) / 180;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, dialR - 2, -Math.PI / 2 - halfSpan, -Math.PI / 2 + halfSpan);
  ctx.closePath();
  ctx.fillStyle = 'rgba(200, 242, 48, 0.045)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(216, 168, 66, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([5, 5]);
  for (const edgeAng of [-Math.PI / 2 - halfSpan, -Math.PI / 2 + halfSpan]) {
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(edgeAng) * (baseR * innerRingRatio), cy + Math.sin(edgeAng) * (baseR * innerRingRatio));
    ctx.lineTo(cx + Math.cos(edgeAng) * (dialR - 4), cy + Math.sin(edgeAng) * (dialR - 4));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // 5. 极简粉笔同心轨道参考圈
  for (const ratio of [0.64, 0.85]) {
    ctx.strokeStyle = 'rgba(244, 239, 228, 0.11)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    ctx.arc(cx, cy, baseR * ratio, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // 6. 外环 72 刻度线雕（随外环旋转，60° 处加粗黄铜铆钉）
  for (let i = 0; i < 72; i++) {
    const rad = outerAngle + (i * Math.PI * 2) / 72 - Math.PI / 2;
    const major = i % 12 === 0;
    const mid = i % 6 === 0;
    ctx.strokeStyle = major ? THEME.INK_LINE : mid ? 'rgba(17, 20, 18, 0.72)' : 'rgba(17, 20, 18, 0.36)';
    ctx.lineWidth = major ? 2.4 : mid ? 1.5 : 1;
    const r0 = baseR * (major ? 0.968 : mid ? 0.980 : 0.992);
    const r1 = outerR - 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * r0, cy + Math.sin(rad) * r0);
    ctx.lineTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1);
    ctx.stroke();
  }

  // 7. 内环（防线体系）哑光黄铜粗墨线圈 + 深绿内盘
  const innerR = baseR * innerRingRatio;
  ctx.fillStyle = THEME.BRASS;
  ctx.beginPath();
  ctx.arc(cx, cy, innerR + 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = THEME.INK_LINE;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.fillStyle = THEME.BG_DEEP;
  ctx.beginPath();
  ctx.arc(cx, cy, innerR - 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = THEME.INK_LINE;
  ctx.lineWidth = 2;
  ctx.stroke();

  // 内环 12 刻度（随内环旋转）
  for (let i = 0; i < 12; i++) {
    const irad = innerAngle + (i * Math.PI * 2) / 12 - Math.PI / 2;
    ctx.strokeStyle = i % 4 === 0 ? THEME.INK_LINE : 'rgba(17, 20, 18, 0.45)';
    ctx.lineWidth = i % 4 === 0 ? 2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(irad) * (innerR - 1.5), cy + Math.sin(irad) * (innerR - 1.5));
    ctx.lineTo(cx + Math.cos(irad) * (innerR + 3.5), cy + Math.sin(irad) * (innerR + 3.5));
    ctx.stroke();
  }

  // 8. 12 点钟朱红硬墨线对齐指针
  const ptrY = cy - outerR - 2;
  ctx.fillStyle = THEME.VERMILION;
  ctx.beginPath();
  ctx.moveTo(cx, ptrY + 14);
  ctx.lineTo(cx - 8, ptrY - 2);
  ctx.lineTo(cx + 8, ptrY - 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = THEME.INK_LINE;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}

export function drawAstrolabeBackdropAndRings(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  baseR: number,
  rect: { x: number; y: number; w: number; h: number },
  animTime: number,
  rotFlashTimer: number,
  rotFlashRing: 'outer' | 'inner',
  opts?: AstrolabeBackdropOpts
): void {
  const outerAngle = opts?.outerAngle ?? 0;
  const innerAngle = opts?.innerAngle ?? 0;
  const topArchOnly = !!opts?.topArchOnly;
  const transparentBackdrop = !!opts?.transparentBackdrop;
  const wideFanMode = !!opts?.wideFanMode;
  const innerRingRatio = opts?.innerRingRatio ?? (wideFanMode ? 0.44 : 0.50);
  const accentColor = opts?.accentColor ?? '#22D3EE';
  const pitchPrintMode = !!opts?.pitchPrintMode;
  if (pitchPrintMode) {
    drawPitchPrintAstrolabeBackdrop(ctx, cx, cy, baseR, rect, outerAngle, innerAngle, innerRingRatio);
    drawAstrolabeRotFlash(ctx, cx, cy, baseR, rotFlashTimer, rotFlashRing, topArchOnly);
    return;
  }
  const gearAnimTime = IS_MOBILE ? 0 : Math.round(animTime * 15) / 15;

  const canCache =
    typeof document !== 'undefined' &&
    typeof document.createElement === 'function' &&
    rect.w > 0 &&
    rect.h > 0;

  if (canCache) {
    const loadedMask =
      (AssetLoader.get('gear_watch_brass') ? 1 : 0) |
      (AssetLoader.get('gear_watch_steel') ? 2 : 0) |
      (AssetLoader.get('tex_astrolabe_enamel') ? 4 : 0) |
      (AssetLoader.get('bg_astrolabe_movement') ? 8 : 0);
    const cacheKey = `${Math.round(rect.x)}_${Math.round(rect.y)}_${Math.round(rect.w)}_${Math.round(rect.h)}_${Math.round(cx)}_${Math.round(cy)}_${Math.round(baseR)}_${outerAngle.toFixed(3)}_${innerAngle.toFixed(3)}_${topArchOnly ? 1 : 0}_${transparentBackdrop ? 1 : 0}_${wideFanMode ? 1 : 0}_${innerRingRatio.toFixed(2)}_${accentColor}_${gearAnimTime.toFixed(2)}_${loadedMask}`;

    if (!astrolabeBackdropCache || astrolabeBackdropCache.key !== cacheKey) {
      const cw = Math.max(1, Math.ceil(rect.w));
      const ch = Math.max(1, Math.ceil(rect.h));
      const off = astrolabeBackdropCache?.canvas ?? document.createElement('canvas');
      if (off.width !== cw) off.width = cw;
      if (off.height !== ch) off.height = ch;
      const octx = off.getContext('2d');
      if (octx) {
        octx.clearRect(0, 0, cw, ch);
        octx.save();
        octx.translate(-rect.x, -rect.y);
        renderAstrolabeBackdropStatic(octx, cx, cy, baseR, rect, gearAnimTime, {
          backdropAlpha: opts?.backdropAlpha,
          topArchOnly,
          outerAngle,
          innerAngle,
          transparentBackdrop,
          wideFanMode,
          innerRingRatio,
          accentColor,
        });
        octx.restore();
        astrolabeBackdropCache = { key: cacheKey, canvas: off };
      }
    }
    if (astrolabeBackdropCache && astrolabeBackdropCache.key === cacheKey && typeof ctx.drawImage === 'function') {
      ctx.drawImage(astrolabeBackdropCache.canvas, rect.x, rect.y, rect.w, rect.h);
      drawAstrolabeRotFlash(ctx, cx, cy, baseR, rotFlashTimer, rotFlashRing, topArchOnly);
      return;
    }
  }

  renderAstrolabeBackdropStatic(ctx, cx, cy, baseR, rect, gearAnimTime, {
    backdropAlpha: opts?.backdropAlpha,
    topArchOnly,
    outerAngle,
    innerAngle,
    transparentBackdrop,
    wideFanMode,
    innerRingRatio,
    accentColor,
  });
  drawAstrolabeRotFlash(ctx, cx, cy, baseR, rotFlashTimer, rotFlashRing, topArchOnly);
}

function drawAstrolabeRotFlash(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  baseR: number,
  rotFlashTimer: number,
  rotFlashRing: 'outer' | 'inner',
  topArchOnly: boolean
): void {
  if (rotFlashTimer <= 0) return;
  ctx.save();
  const p = 1 - Math.min(1, rotFlashTimer / 0.65);
  const alpha = Math.max(0, (1 - p) * 0.9);
  const pulseCol = rotFlashRing === 'outer' ? THEME.LIME : THEME.BRASS;
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#F5D576';
  ctx.lineWidth = 3.4 * (1 - p * 0.5);
  ctx.beginPath();
  ctx.arc(cx, cy, baseR * (0.48 + p * 0.12), 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = pulseCol;
  ctx.lineWidth = 2.6;
  const ringR = rotFlashRing === 'outer' ? 0.78 : 0.35;
  ctx.beginPath();
  ctx.arc(cx, cy, baseR * ringR, 0, Math.PI * 2);
  ctx.stroke();

  const count = topArchOnly ? 1 : 6;
  for (let idx = 0; idx < count; idx++) {
    const ang = -Math.PI / 2 + (idx * Math.PI) / 3;
    const fx = cx + Math.cos(ang) * (baseR * 0.50);
    const fy = cy + Math.sin(ang) * (baseR * 0.50);
    const starR = 13 + p * 15;
    ctx.strokeStyle = '#F5D576';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(fx - starR, fy);
    ctx.lineTo(fx + starR, fy);
    ctx.moveTo(fx, fy - starR);
    ctx.lineTo(fx, fy + starR);
    ctx.stroke();
  }
  ctx.restore();
}

function renderAstrolabeBackdropStatic(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  baseR: number,
  rect: { x: number; y: number; w: number; h: number },
  animTime: number,
  opts: {
    backdropAlpha?: number;
    topArchOnly: boolean;
    outerAngle: number;
    innerAngle: number;
    transparentBackdrop: boolean;
    wideFanMode: boolean;
    innerRingRatio: number;
    accentColor: string;
  }
): void {
  const outerAngle = opts.outerAngle;
  const innerAngle = opts.innerAngle;
  const topArchOnly = opts.topArchOnly;
  const transparentBackdrop = opts.transparentBackdrop;
  const wideFanMode = opts.wideFanMode;
  const innerRingRatio = opts.innerRingRatio;

  ctx.save();
  // 1. 深沉暗影机芯表壳底板（全屏透底模式下复用 GameApp 全画面 bg_astrolabe_movement，仅叠加柔和中心聚光与暗角）
  if (transparentBackdrop) {
    const vig = ctx.createRadialGradient(cx, cy, baseR * 0.45, cx, cy, Math.max(rect.w, rect.h) * 0.78);
    vig.addColorStop(0, 'rgba(10, 23, 18, 0.14)');
    vig.addColorStop(0.65, 'rgba(4, 10, 8, 0.28)');
    vig.addColorStop(1, 'rgba(2, 5, 4, 0.56)');
    ctx.fillStyle = vig;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  } else {
    const bg = ctx.createRadialGradient(cx, cy, baseR * 0.15, cx, cy, Math.max(rect.w, rect.h) * 0.78);
    bg.addColorStop(0, '#0A1712');
    bg.addColorStop(0.55, '#050D09');
    bg.addColorStop(1, '#020504');
    ctx.fillStyle = bg;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

    const movementImg = AssetLoader.get('bg_astrolabe_movement');
    if (movementImg && typeof ctx.drawImage === 'function') {
      const imgW = movementImg.naturalWidth || movementImg.width || 1376;
      const imgH = movementImg.naturalHeight || movementImg.height || 768;
      const scale = Math.max(rect.w / imgW, rect.h / imgH, (baseR * 2.55) / imgH);
      const dw = imgW * scale;
      const dh = imgH * scale;
      ctx.save();
      ctx.globalAlpha = topArchOnly ? 0.58 : 0.78;
      ctx.drawImage(movementImg, cx - dw / 2, cy - dh / 2, dw, dh);
      const edgeVig = ctx.createRadialGradient(cx, cy, baseR * 0.9, cx, cy, Math.max(rect.w, rect.h) * 0.72);
      edgeVig.addColorStop(0, 'rgba(3, 7, 5, 0)');
      edgeVig.addColorStop(0.68, 'rgba(3, 7, 5, 0.34)');
      edgeVig.addColorStop(1, 'rgba(2, 5, 4, 0.82)');
      ctx.fillStyle = edgeVig;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.restore();
    } else {
      const bgImg = AssetLoader.get('bg_skill_constellation');
      if (bgImg && typeof ctx.drawImage === 'function') {
        const imgW = bgImg.naturalWidth || bgImg.width || 1280;
        const imgH = bgImg.naturalHeight || bgImg.height || 720;
        const scale = Math.max(rect.w / imgW, rect.h / imgH);
        const dw = imgW * scale;
        const dh = imgH * scale;
        ctx.save();
        ctx.globalAlpha = Math.min(0.20, (opts?.backdropAlpha ?? 0.44) * 0.38);
        ctx.drawImage(bgImg, rect.x + (rect.w - dw) / 2, rect.y + (rect.h - dh) / 2, dw, dh);
        ctx.restore();
      }
    }
  }

  // 2. 非对称一大带多小 · 三层纵深高精钟表齿轮传动链（Z-3 底层巨轮 → Z-2 中层钢轮 → Z-1 近层古铜轮 → 前景夹板压盖）
  const mainTeeth = 72;
  const mainPitchR = baseR * 1.052;
  const toothH = Math.max(4.2, Math.min(8.8, ((Math.PI * mainPitchR) / mainTeeth) * 0.74));

  // 2a. Layer Z-3：最深底层慢速巨型钢轮（半隐于机芯深井）
  if (!topArchOnly) {
    const deepGears = [
      { ox: -baseR * 1.48, oy: -baseR * 0.46, r: baseR * 0.64, teeth: 42, spokes: 6, speed: 0.42 },
      { ox: baseR * 1.56, oy: baseR * 0.32, r: baseR * 0.70, teeth: 46, spokes: 6, speed: -0.35 },
      { ox: -baseR * 1.24, oy: baseR * 0.86, r: baseR * 0.50, teeth: 32, spokes: 5, speed: -0.52 },
    ];
    for (const dg of deepGears) {
      drawStylizedDepthGear(ctx, cx + dg.ox, cy + dg.oy, dg.r, dg.teeth, outerAngle * dg.speed + animTime * 0.012 * Math.sign(dg.speed), {
        depth: 3,
        spokes: dg.spokes,
        sprite: 'gear_watch_steel',
        toothH: toothH * 1.05,
      });
    }
  }

  // 2b. 非对称咬合传动链定义（主驱动轮大小错落，带次级加速小轮与前景夹板穿插）
  interface SatSpec {
    angDeg: number;
    teeth: number;
    spokes: number;
    sprite: 'gear_watch_brass' | 'gear_watch_steel';
    upper: boolean;
    clampAngDeg?: number;
    child?: {
      relAngDeg: number;
      teeth: number;
      spokes: number;
      sprite: 'gear_watch_brass' | 'gear_watch_steel';
      oscillate?: boolean;
    };
  }

  const satSpecs: SatSpec[] = [
    {
      angDeg: -152,
      teeth: 26,
      spokes: 5,
      sprite: 'gear_watch_brass',
      upper: true,
      clampAngDeg: -162,
      child: { relAngDeg: -118, teeth: 14, spokes: 6, sprite: 'gear_watch_steel', oscillate: true },
    },
    {
      angDeg: -26,
      teeth: 18,
      spokes: 6,
      sprite: 'gear_watch_steel',
      upper: true,
      clampAngDeg: -12,
      child: { relAngDeg: -68, teeth: 13, spokes: 5, sprite: 'gear_watch_brass', oscillate: true },
    },
    {
      angDeg: 146,
      teeth: 20,
      spokes: 6,
      sprite: 'gear_watch_steel',
      upper: false,
      clampAngDeg: 165,
      child: { relAngDeg: 184, teeth: 14, spokes: 5, sprite: 'gear_watch_brass' },
    },
    {
      angDeg: 32,
      teeth: 28,
      spokes: 5,
      sprite: 'gear_watch_brass',
      upper: false,
      clampAngDeg: 20,
      child: { relAngDeg: -14, teeth: 15, spokes: 6, sprite: 'gear_watch_steel' },
    },
  ];

  for (const s of satSpecs) {
    if (topArchOnly && !s.upper) continue;
    if (!s.child) continue;
    const rad = (s.angDeg * Math.PI) / 180;
    const satR = mainPitchR * (s.teeth / mainTeeth);
    const sx = cx + Math.cos(rad) * (mainPitchR + satR);
    const sy = cy + Math.sin(rad) * (mainPitchR + satR);

    const cRad = (s.child.relAngDeg * Math.PI) / 180;
    const cR = mainPitchR * (s.child.teeth / mainTeeth);
    const gx = sx + Math.cos(cRad) * (satR + cR);
    const gy = sy + Math.sin(cRad) * (satR + cR);
    const cRatio = mainTeeth / s.child.teeth;
    const osc = s.child.oscillate ? Math.sin(animTime * 2.8 + rad) * 0.08 : 0;
    const cAngle = outerAngle * cRatio + cRad + osc;

    drawStylizedDepthGear(ctx, gx, gy, cR, s.child.teeth, cAngle, {
      depth: 2,
      spokes: s.child.spokes,
      sprite: s.child.sprite,
      toothH: toothH * 0.85,
    });
  }

  const midDepthFog = ctx.createRadialGradient(cx, cy, baseR * 0.96, cx, cy, baseR * 1.98);
  midDepthFog.addColorStop(0, 'rgba(3, 8, 6, 0.04)');
  midDepthFog.addColorStop(0.55, 'rgba(3, 8, 6, 0.30)');
  midDepthFog.addColorStop(1, 'rgba(2, 5, 4, 0.72)');
  ctx.fillStyle = midDepthFog;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

  for (const s of satSpecs) {
    if (topArchOnly && !s.upper) continue;
    const rad = (s.angDeg * Math.PI) / 180;
    const satR = mainPitchR * (s.teeth / mainTeeth);
    const sx = cx + Math.cos(rad) * (mainPitchR + satR);
    const sy = cy + Math.sin(rad) * (mainPitchR + satR);
    const satRatio = mainTeeth / s.teeth;
    const satAngle = -outerAngle * satRatio + rad * (1 + satRatio) + Math.PI / s.teeth;

    drawStylizedDepthGear(ctx, sx, sy, satR, s.teeth, satAngle, {
      depth: 1,
      spokes: s.spokes,
      sprite: s.sprite,
      toothH,
    });

    if (s.clampAngDeg !== undefined) {
      const ca = (s.clampAngDeg * Math.PI) / 180;
      const anchorX = sx + Math.cos(ca) * (satR * 1.42);
      const anchorY = sy + Math.sin(ca) * (satR * 1.42);
      drawMovementBridgeClamp(ctx, sx, sy, anchorX, anchorY, Math.max(10, satR * 0.24), 0.90);
    }
  }

  // 主星盘向周围卫星轮投射大范围径向立体落影（明确主星盘浮在最高 Z-0 层）
  const rimShadow = ctx.createRadialGradient(cx + 8, cy + 12, baseR * 0.98, cx + 8, cy + 12, baseR * 1.32);
  rimShadow.addColorStop(0, 'rgba(0, 0, 0, 0.82)');
  rimShadow.addColorStop(0.45, 'rgba(0, 0, 0, 0.52)');
  rimShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = rimShadow;
  ctx.beginPath();
  ctx.arc(cx + 8, cy + 12, baseR * 1.32, 0, Math.PI * 2);
  ctx.fill();

  // 3. 星盘主齿轮外齿圈（72 精密黄铜齿，最高亮、最立体，位于顶层 Z-0）
  const rMainTip = mainPitchR + toothH * 0.44;
  const rMainRoot = mainPitchR - toothH * 0.50;
  const mainStep = (Math.PI * 2) / mainTeeth;
  const traceMainGear = (ox: number, oy: number) => {
    ctx.beginPath();
    for (let i = 0; i < mainTeeth; i++) {
      const a0 = outerAngle + i * mainStep;
      const a1 = a0 + mainStep * 0.19;
      const a2 = a0 + mainStep * 0.31;
      const a3 = a0 + mainStep * 0.65;
      const a4 = a0 + mainStep * 0.77;
      if (i === 0) {
        ctx.moveTo(cx + ox + Math.cos(a0) * rMainRoot, cy + oy + Math.sin(a0) * rMainRoot);
      } else {
        ctx.lineTo(cx + ox + Math.cos(a0) * rMainRoot, cy + oy + Math.sin(a0) * rMainRoot);
      }
      ctx.lineTo(cx + ox + Math.cos(a1) * rMainRoot, cy + oy + Math.sin(a1) * rMainRoot);
      ctx.lineTo(cx + ox + Math.cos(a2) * rMainTip, cy + oy + Math.sin(a2) * rMainTip);
      ctx.lineTo(cx + ox + Math.cos(a3) * rMainTip, cy + oy + Math.sin(a3) * rMainTip);
      ctx.lineTo(cx + ox + Math.cos(a4) * rMainRoot, cy + oy + Math.sin(a4) * rMainRoot);
    }
    ctx.closePath();
  };

  // 主齿轮深重脱底投影
  traceMainGear(7, 9);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.76)';
  ctx.fill();

  // 主齿轮拉丝黄铜外齿盘
  traceMainGear(0, 0);
  const mainGearGrad = ctx.createLinearGradient(cx - rMainTip, cy - rMainTip, cx + rMainTip, cy + rMainTip);
  mainGearGrad.addColorStop(0, '#F3D27A');
  mainGearGrad.addColorStop(0.42, '#C89838');
  mainGearGrad.addColorStop(0.78, '#7A581B');
  mainGearGrad.addColorStop(1, '#4C350E');
  ctx.fillStyle = mainGearGrad;
  ctx.fill();
  ctx.strokeStyle = '#070D0A';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 4. 外环实体圆盘：不透明大明火午夜蓝珐琅 + 玑镂纹理（混合方案：优先外部贴图，自动回退离屏缓存）
  const outerDialR = baseR * 0.996;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, outerDialR, 0, Math.PI * 2);
  ctx.clip();

  // 实底色确保 100% 不透明，彻底隔绝背景深绿
  ctx.fillStyle = '#0A192B';
  ctx.fillRect(cx - outerDialR, cy - outerDialR, outerDialR * 2, outerDialR * 2);

  const enamelAsset = AssetLoader.get('tex_astrolabe_enamel');
  const enamelSrc: CanvasImageSource | null = enamelAsset ?? getProceduralEnamelDialCanvas();
  if (enamelSrc && typeof ctx.drawImage === 'function') {
    const texR = enamelAsset ? outerDialR * 1.04 : outerDialR;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(outerAngle);
    ctx.drawImage(enamelSrc, -texR, -texR, texR * 2, texR * 2);
    ctx.restore();
  }

  // 固定 11 点方向金属缎面柔光扫面（宽扇模式下压暗盘芯底噪，拉开节点与底盘的图底对比）
  const enamelSheen = ctx.createRadialGradient(
    cx - outerDialR * 0.36,
    cy - outerDialR * 0.38,
    outerDialR * 0.05,
    cx,
    cy,
    outerDialR * 1.05
  );
  if (wideFanMode) {
    enamelSheen.addColorStop(0, 'rgba(6, 13, 22, 0.44)');
    enamelSheen.addColorStop(0.55, 'rgba(4, 9, 16, 0.60)');
    enamelSheen.addColorStop(1, 'rgba(2, 5, 10, 0.78)');
  } else {
    enamelSheen.addColorStop(0, 'rgba(235, 224, 196, 0.08)');
    enamelSheen.addColorStop(0.48, 'rgba(10, 16, 22, 0.22)');
    enamelSheen.addColorStop(1, 'rgba(3, 6, 9, 0.56)');
  }
  ctx.fillStyle = enamelSheen;
  ctx.fillRect(cx - outerDialR, cy - outerDialR, outerDialR * 2, outerDialR * 2);

  // 顶部激活扇区聚光：宽扇模式释放为 148° 宽幅星图扇面 (-164° ~ -16°)，传统模式保持 60° (-120° ~ -60°)
  const halfSpan = wideFanMode ? (74 * Math.PI) / 180 : Math.PI / 6;
  const wedgeGrad = ctx.createRadialGradient(cx, cy, baseR * innerRingRatio, cx, cy, outerDialR);
  if (wideFanMode) {
    wedgeGrad.addColorStop(0, 'rgba(245, 213, 118, 0.08)');
    wedgeGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.065)');
    wedgeGrad.addColorStop(1, 'rgba(34, 211, 238, 0.012)');
  } else {
    wedgeGrad.addColorStop(0, 'rgba(245, 213, 118, 0.14)');
    wedgeGrad.addColorStop(0.55, 'rgba(200, 242, 48, 0.10)');
    wedgeGrad.addColorStop(1, 'rgba(200, 242, 48, 0.03)');
  }
  ctx.fillStyle = wedgeGrad;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, outerDialR, -Math.PI / 2 - halfSpan, -Math.PI / 2 + halfSpan);
  ctx.closePath();
  ctx.fill();

  if (wideFanMode) {
    ctx.strokeStyle = 'rgba(216, 168, 66, 0.19)';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([5, 6]);
    for (const edgeAng of [-Math.PI / 2 - halfSpan, -Math.PI / 2 + halfSpan]) {
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(edgeAng) * (baseR * innerRingRatio), cy + Math.sin(edgeAng) * (baseR * innerRingRatio));
      ctx.lineTo(cx + Math.cos(edgeAng) * (outerDialR * 0.96), cy + Math.sin(edgeAng) * (outerDialR * 0.96));
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  ctx.restore();

  // 5. 下陷机械轴承暗槽 + 36 枚内环黄铜咬合齿（随内环旋转）
  const trenchR = baseR * innerRingRatio;
  ctx.fillStyle = '#040907';
  ctx.beginPath();
  ctx.arc(cx, cy, trenchR + 5.5, 0, Math.PI * 2);
  ctx.fill();

  const innerTeeth = 36;
  const innerToothStep = (Math.PI * 2) / innerTeeth;
  ctx.strokeStyle = wideFanMode ? 'rgba(216, 168, 66, 0.42)' : 'rgba(216, 168, 66, 0.58)';
  ctx.lineWidth = 2.0;
  for (let t = 0; t < innerTeeth; t++) {
    const a = innerAngle + t * innerToothStep;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (trenchR - 4.8), cy + Math.sin(a) * (trenchR - 4.8));
    ctx.lineTo(cx + Math.cos(a) * (trenchR + 3.0), cy + Math.sin(a) * (trenchR + 3.0));
    ctx.stroke();
  }

  // 6. 内环实体圆盘：暖炭黑曜石拉丝盘面（与外环蓝珐琅形成冷暖双盘材质对比）
  const innerDialR = baseR * (innerRingRatio - 0.016);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, innerDialR, 0, Math.PI * 2);
  ctx.clip();

  const innerGrad = ctx.createRadialGradient(
    cx - innerDialR * 0.25,
    cy - innerDialR * 0.28,
    innerDialR * 0.08,
    cx,
    cy,
    innerDialR
  );
  innerGrad.addColorStop(0, wideFanMode ? '#1A211E' : '#252B27');
  innerGrad.addColorStop(0.55, wideFanMode ? '#101614' : '#171E1B');
  innerGrad.addColorStop(1, '#080C0B');
  ctx.fillStyle = innerGrad;
  ctx.fillRect(cx - innerDialR, cy - innerDialR, innerDialR * 2, innerDialR * 2);

  // 内环细微同心车床金属拉丝纹
  for (let i = 1; i <= 18; i++) {
    const rr = (i / 18) * innerDialR;
    ctx.strokeStyle = i % 2 === 0 ? (wideFanMode ? 'rgba(245, 213, 118, 0.03)' : 'rgba(245, 213, 118, 0.06)') : 'rgba(0, 0, 0, 0.26)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.stroke();
  }

  const ht = getHalftonePattern(ctx, true);
  if (ht) {
    ctx.globalAlpha = wideFanMode ? 0.10 : 0.16;
    ctx.fillStyle = ht;
    ctx.fillRect(cx - innerDialR, cy - innerDialR, innerDialR * 2, innerDialR * 2);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // 极细十字子午线
  ctx.strokeStyle = wideFanMode ? 'rgba(245, 224, 165, 0.07)' : 'rgba(245, 224, 165, 0.16)';
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 6]);
  ctx.beginPath();
  ctx.moveTo(cx - baseR * 0.99, cy);
  ctx.lineTo(cx + baseR * 0.99, cy);
  ctx.moveTo(cx, cy - baseR * 0.99);
  ctx.lineTo(cx, cy + baseR * 0.99);
  ctx.stroke();
  ctx.setLineDash([]);

  // 精细辅助同心轨道线（宽扇模式仅保留 3 道极淡星轨参考圈，消除底盘干扰）
  const subtleRings = wideFanMode ? [0.28, 0.69, 0.87] : [0.20, 0.30, 0.405, 0.59, 0.80, 0.90];
  subtleRings.forEach((ratio, idx) => {
    ctx.strokeStyle = wideFanMode
      ? 'rgba(148, 184, 218, 0.085)'
      : idx === 0 || idx === 2
      ? 'rgba(232, 190, 96, 0.38)'
      : 'rgba(216, 168, 66, 0.26)';
    ctx.lineWidth = wideFanMode ? 0.95 : 1.1;
    if (wideFanMode || idx === 1 || idx === 4) ctx.setLineDash([4, 7]);
    else ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(cx, cy, baseR * ratio, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // 7. 立体倒角拉丝黄铜主结构环：奇点轴承主环 + 厚重实体黄铜外圈表圈(0.996..1.032R)
  drawBeveledBrassRing(ctx, cx, cy, trenchR, wideFanMode ? 2.6 : 3.2, '#D8A842', wideFanMode ? 0.48 : 0.65);

  const bezelMidR = baseR * 1.014;
  const bezelW = Math.max(8, baseR * 0.036);
  const bezelGrad = ctx.createLinearGradient(cx - bezelMidR, cy - bezelMidR, cx + bezelMidR, cy + bezelMidR);
  bezelGrad.addColorStop(0, '#F7DF94');
  bezelGrad.addColorStop(0.35, '#D4A13B');
  bezelGrad.addColorStop(0.72, '#8F671E');
  bezelGrad.addColorStop(1, '#583E10');
  ctx.strokeStyle = '#070E0B';
  ctx.lineWidth = bezelW + 3.2;
  ctx.beginPath();
  ctx.arc(cx, cy, bezelMidR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = bezelGrad;
  ctx.lineWidth = bezelW;
  ctx.beginPath();
  ctx.arc(cx, cy, bezelMidR, 0, Math.PI * 2);
  ctx.stroke();

  // 固定 11 点方向表圈高光弧
  ctx.strokeStyle = 'rgba(255, 250, 224, 0.65)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, bezelMidR - bezelW * 0.36, -Math.PI * 0.86, -Math.PI * 0.22);
  ctx.stroke();

  // 72 刻度精密黄铜罗盘外齿（随外环同步旋转，30°/60° 加长 + 嵌入式铆钉）
  for (let i = 0; i < 72; i++) {
    const rad = outerAngle + (i * Math.PI * 2) / 72 - Math.PI / 2;
    const major = i % 12 === 0;
    const mid = i % 6 === 0;
    ctx.strokeStyle = major ? '#FEF08A' : mid ? '#E5BC5E' : 'rgba(216, 168, 66, 0.50)';
    ctx.lineWidth = major ? 2.4 : mid ? 1.6 : 1;
    const r0 = baseR * (major ? 0.935 : mid ? 0.955 : 0.974);
    const r1 = baseR * 0.995;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * r0, cy + Math.sin(rad) * r0);
    ctx.lineTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1);
    ctx.stroke();

    if (major) {
      const rx = cx + Math.cos(rad) * bezelMidR;
      const ry = cy + Math.sin(rad) * bezelMidR;
      drawBrassRivet(ctx, rx, ry, 3.5, 'brass', rad + 0.4);
    } else if (mid) {
      const rx = cx + Math.cos(rad) * bezelMidR;
      const ry = cy + Math.sin(rad) * bezelMidR;
      drawBrassRivet(ctx, rx, ry, 2.2, 'brass', rad + 0.9);
    }
  }

  for (let i = 0; i < 6; i++) {
    const irad = innerAngle + (i * Math.PI) / 3 - Math.PI / 2;
    const irx = cx + Math.cos(irad) * trenchR;
    const iry = cy + Math.sin(irad) * trenchR;
    drawBrassRivet(ctx, irx, iry, 2.6, 'brass', irad);
  }

  // 12 点钟鎏金镶红宝石对齐准星
  const ptrY = cy - baseR * 1.036;
  ctx.fillStyle = '#F7DF94';
  ctx.beginPath();
  ctx.moveTo(cx, ptrY + 13);
  ctx.lineTo(cx - 8, ptrY - 3);
  ctx.lineTo(cx + 8, ptrY - 3);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#0D1411';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.arc(cx, ptrY + 3, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 在连线中点绘制清晰的方向小箭头 (from -> to) */
export function drawEdgeChevron(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  color: string,
  size = 5,
  t = 0.54
): void {
  const len = Math.hypot(bx - ax, by - ay);
  if (len < 16) return;
  const mx = ax + (bx - ax) * t;
  const my = ay + (by - ay) * t;
  const ang = Math.atan2(by - ay, bx - ax);
  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(ang);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.85, -size * 0.72);
  ctx.lineTo(-size * 0.45, 0);
  ctx.lineTo(-size * 0.85, size * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawAstrolabeEdgeLine(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  bothUnlocked: boolean,
  reachable: boolean,
  color: string,
  animTime: number,
  isBridge = false,
  bounds?: { x: number; y: number; w: number; h: number },
  relation?: 'upstream' | 'downstream' | 'dimmed' | 'normal'
): void {
  if (bounds) {
    if (
      Math.max(ax, bx) < bounds.x - 24 ||
      Math.min(ax, bx) > bounds.x + bounds.w + 24 ||
      Math.max(ay, by) < bounds.y - 24 ||
      Math.min(ay, by) > bounds.y + bounds.h + 24
    ) {
      return;
    }
  }
  ctx.save();

  if (relation === 'upstream' || relation === 'downstream') {
    const hiCol = relation === 'upstream' ? '#FBBF24' : '#34D399';
    const haloCol = relation === 'upstream' ? 'rgba(251, 191, 36, 0.30)' : 'rgba(52, 211, 153, 0.30)';
    ctx.strokeStyle = haloCol;
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();

    ctx.strokeStyle = hiCol;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();

    drawEdgeChevron(ctx, ax, ay, bx, by, '#FFFFFF', 6.2, 0.52);
    const t = (animTime * 0.75) % 1;
    const sx = ax + (bx - ax) * t;
    const sy = ay + (by - ay) * t;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (relation === 'dimmed') {
    ctx.globalAlpha = 0.24;
  }

  ctx.lineCap = 'butt';
  ctx.strokeStyle = 'rgba(3, 7, 5, 0.84)';
  ctx.lineWidth = isBridge ? 6.4 : 4.8;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();

  const ang = Math.atan2(by - ay, bx - ax);
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);

  if (bothUnlocked) {
    ctx.strokeStyle = isBridge ? '#B8862D' : '#967128';
    ctx.lineWidth = isBridge ? 4.2 : 3.2;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();

    ctx.strokeStyle = isBridge ? '#FEF08A' : '#F3D27A';
    ctx.lineWidth = isBridge ? 1.5 : 1.15;
    ctx.beginPath();
    ctx.moveTo(ax + nx * 0.7, ay + ny * 0.7);
    ctx.lineTo(bx + nx * 0.7, by + ny * 0.7);
    ctx.stroke();

    drawBrassRivet(ctx, (ax + bx) * 0.5, (ay + by) * 0.5, isBridge ? 2.8 : 2.3, 'brass', ang);
    drawEdgeChevron(ctx, ax, ay, bx, by, '#FFFBEB', 4.5, 0.64);

    const t = (animTime * 0.35 + ((ax + ay) % 100) * 0.01) % 1;
    const sx = ax + (bx - ax) * t;
    const sy = ay + (by - ay) * t;
    drawBrassRivet(ctx, sx, sy, isBridge ? 2.2 : 1.8, 'brass', ang);
  } else if (reachable) {
    ctx.strokeStyle = isBridge ? '#A17C32' : '#475569';
    ctx.lineWidth = isBridge ? 3.4 : 2.6;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();

    ctx.strokeStyle = isBridge ? '#F5D576' : '#CBD5E1';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([6, 4]);
    if (!IS_MOBILE) ctx.lineDashOffset = -animTime * 14;
    ctx.beginPath();
    ctx.moveTo(ax + nx * 0.5, ay + ny * 0.5);
    ctx.lineTo(bx + nx * 0.5, by + ny * 0.5);
    ctx.stroke();
    ctx.setLineDash([]);
    drawEdgeChevron(ctx, ax, ay, bx, by, isBridge ? '#F5D576' : '#E2E8F0', 4.1, 0.56);
  } else {
    ctx.strokeStyle = isBridge ? 'rgba(138, 102, 34, 0.55)' : 'rgba(51, 65, 62, 0.72)';
    ctx.lineWidth = isBridge ? 2.6 : 2.1;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(ax + nx * 0.5, ay + ny * 0.5);
    ctx.lineTo(bx + nx * 0.5, by + ny * 0.5);
    ctx.stroke();
    drawEdgeChevron(ctx, ax, ay, bx, by, 'rgba(148, 163, 184, 0.45)', 3.4, 0.55);
  }
  ctx.restore();
}

/** 绘制极坐标精密电路板走线（严格沿径向直线 + 同心圆弧走线 + 转角黄铜过孔焊点 + 方向箭头 + 沿轨脉冲） */
export function drawAstrolabePolarCircuitEdge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  bothUnlocked: boolean,
  reachable: boolean,
  color: string,
  animTime: number,
  isBridge = false,
  bounds?: { x: number; y: number; w: number; h: number },
  relation?: 'upstream' | 'downstream' | 'dimmed' | 'normal'
): void {
  const r1 = Math.hypot(ax - cx, ay - cy);
  const r2 = Math.hypot(bx - cx, by - cy);
  const a1 = Math.atan2(ay - cy, ax - cx);
  const a2 = Math.atan2(by - cy, bx - cx);
  let da = a2 - a1;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;

  const isRadialOnly = Math.abs(da) < 0.045 || r1 < 14 || r2 < 14;
  if (isRadialOnly) {
    drawAstrolabeEdgeLine(ctx, ax, ay, bx, by, bothUnlocked, reachable, color, animTime, isBridge, bounds, relation);
    return;
  }

  if (bounds) {
    const pad = 42;
    if (
      Math.max(ax, bx) < bounds.x - pad ||
      Math.min(ax, bx) > bounds.x + bounds.w + pad ||
      Math.max(ay, by) < bounds.y - pad ||
      Math.min(ay, by) > bounds.y + bounds.h + pad
    ) {
      return;
    }
  }

  const rMid = (r1 + r2) * 0.5;
  const p1x = cx + Math.cos(a1) * rMid;
  const p1y = cy + Math.sin(a1) * rMid;
  const p2x = cx + Math.cos(a2) * rMid;
  const p2y = cy + Math.sin(a2) * rMid;
  const ccw = da < 0;

  const tracePath = () => {
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(p1x, p1y);
    ctx.arc(cx, cy, rMid, a1, a1 + da, ccw);
    ctx.lineTo(bx, by);
  };

  const drawJointCap = (vx: number, vy: number, tone: 'brass' | 'steel' | 'iron', padR: number) => {
    drawBrassRivet(ctx, vx, vy, Math.max(2.1, padR + 0.5), tone, a1 + da * 0.5);
  };

  const len1 = Math.abs(rMid - r1);
  const lenArc = Math.abs(da) * rMid;
  const len2 = Math.abs(r2 - rMid);
  const totalLen = Math.max(1, len1 + lenArc + len2);

  const samplePoint = (t: number): { x: number; y: number; ang: number } => {
    const d = t * totalLen;
    if (d <= len1 && len1 > 0.5) {
      const f = d / len1;
      const r = r1 + (rMid - r1) * f;
      return {
        x: cx + Math.cos(a1) * r,
        y: cy + Math.sin(a1) * r,
        ang: rMid >= r1 ? a1 : a1 + Math.PI,
      };
    }
    if (d <= len1 + lenArc && lenArc > 0.5) {
      const f = (d - len1) / lenArc;
      const a = a1 + da * f;
      return {
        x: cx + Math.cos(a) * rMid,
        y: cy + Math.sin(a) * rMid,
        ang: a + (da >= 0 ? Math.PI / 2 : -Math.PI / 2),
      };
    }
    const f = len2 > 0.5 ? Math.min(1, (d - len1 - lenArc) / len2) : 1;
    const r = rMid + (r2 - rMid) * f;
    return {
      x: cx + Math.cos(a2) * r,
      y: cy + Math.sin(a2) * r,
      ang: r2 >= rMid ? a2 : a2 + Math.PI,
    };
  };

  const drawPathChevron = (col: string, size: number) => {
    if (totalLen < 20) return;
    const pt = samplePoint(0.52);
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.ang);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(-size * 0.85, -size * 0.72);
    ctx.lineTo(-size * 0.45, 0);
    ctx.lineTo(-size * 0.85, size * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  const showVias = len1 > 3.5 && lenArc > 7;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (relation === 'upstream' || relation === 'downstream') {
    const hiCol = relation === 'upstream' ? '#FBBF24' : '#34D399';
    const haloCol = relation === 'upstream' ? 'rgba(251, 191, 36, 0.28)' : 'rgba(52, 211, 153, 0.28)';
    tracePath();
    ctx.strokeStyle = haloCol;
    ctx.lineWidth = 7.5;
    ctx.stroke();

    tracePath();
    ctx.strokeStyle = hiCol;
    ctx.lineWidth = 3;
    ctx.stroke();

    if (showVias) {
      drawJointCap(p1x, p1y, 'brass', 2.6);
      drawJointCap(p2x, p2y, 'brass', 2.6);
    }
    drawPathChevron('#FFFFFF', 6);
    const pulse = samplePoint((animTime * 0.72) % 1);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(pulse.x, pulse.y, 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (relation === 'dimmed') {
    ctx.globalAlpha = 0.18;
  }

  tracePath();
  ctx.strokeStyle = 'rgba(3, 7, 5, 0.84)';
  ctx.lineWidth = isBridge ? 6.0 : 4.6;
  ctx.stroke();

  if (bothUnlocked) {
    tracePath();
    ctx.strokeStyle = isBridge ? '#B8862D' : '#967128';
    ctx.lineWidth = isBridge ? 3.8 : 2.9;
    ctx.stroke();

    tracePath();
    ctx.strokeStyle = isBridge ? '#FEF08A' : '#F3D27A';
    ctx.lineWidth = 1.15;
    ctx.stroke();

    if (showVias) {
      drawJointCap(p1x, p1y, 'brass', isBridge ? 2.6 : 2.2);
      drawJointCap(p2x, p2y, 'brass', isBridge ? 2.6 : 2.2);
    }
    drawPathChevron('#FFFBEB', 4.5);

    if (!IS_MOBILE) {
      const pulse = samplePoint((animTime * 0.35 + ((ax + ay) % 100) * 0.01) % 1);
      drawBrassRivet(ctx, pulse.x, pulse.y, isBridge ? 2.2 : 1.8, 'brass', pulse.ang);
    }
  } else if (reachable) {
    tracePath();
    ctx.strokeStyle = isBridge ? '#A17C32' : '#475569';
    ctx.lineWidth = isBridge ? 3.2 : 2.4;
    ctx.stroke();

    tracePath();
    ctx.strokeStyle = isBridge ? '#F5D576' : '#CBD5E1';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([6, 4]);
    if (!IS_MOBILE) ctx.lineDashOffset = -animTime * 14;
    ctx.stroke();
    ctx.setLineDash([]);

    if (showVias) {
      drawJointCap(p1x, p1y, isBridge ? 'brass' : 'steel', 2.0);
      drawJointCap(p2x, p2y, isBridge ? 'brass' : 'steel', 2.0);
    }
    drawPathChevron(isBridge ? '#F5D576' : '#E2E8F0', 4.0);
  } else {
    tracePath();
    ctx.strokeStyle = isBridge ? 'rgba(138, 102, 34, 0.52)' : 'rgba(51, 65, 62, 0.68)';
    ctx.lineWidth = isBridge ? 2.4 : 1.9;
    ctx.stroke();

    if (showVias) {
      drawJointCap(p1x, p1y, isBridge ? 'brass' : 'iron', 1.7);
      drawJointCap(p2x, p2y, isBridge ? 'brass' : 'iron', 1.7);
    }
    drawPathChevron('rgba(148, 163, 184, 0.45)', 3.4);
  }
  ctx.restore();
}

export function drawAstrolabeCircleNode(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  glyph: SkillGlyphKind,
  color: string,
  unlocked: boolean,
  reachable: boolean,
  selected: boolean,
  animTime: number,
  isOrigin = false
): void {
  const rotSlow = animTime * 0.55;
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.beginPath();
  ctx.arc(x + 2.5, y + 3, r + 0.5, 0, Math.PI * 2);
  ctx.fill();

  const ringGrad = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  if (unlocked) {
    ringGrad.addColorStop(0, '#FFF3B8');
    ringGrad.addColorStop(0.45, '#D4A13B');
    ringGrad.addColorStop(1, '#583E10');
  } else if (reachable) {
    ringGrad.addColorStop(0, '#E2E8F0');
    ringGrad.addColorStop(0.5, '#64748B');
    ringGrad.addColorStop(1, '#1E293B');
  } else {
    ringGrad.addColorStop(0, '#475569');
    ringGrad.addColorStop(1, '#18201E');
  }
  ctx.fillStyle = ringGrad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = selected ? 2.6 : 1.4;
  ctx.strokeStyle = selected ? '#FFFFFF' : '#070D0B';
  ctx.stroke();

  const coreR = Math.max(3, r * 0.74);
  ctx.fillStyle = unlocked ? '#0E241C' : reachable ? '#0D1C19' : '#080E0C';
  ctx.beginPath();
  ctx.arc(x, y, coreR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = unlocked ? 'rgba(254, 240, 138, 0.42)' : 'rgba(148, 163, 184, 0.18)';
  ctx.lineWidth = 0.85;
  ctx.stroke();

  if (isOrigin && (unlocked || reachable)) {
    ctx.strokeStyle = unlocked ? '#F5D576' : '#CBD5E1';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(x, y, r + 4.5, rotSlow, rotSlow + Math.PI * 1.5);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  drawSkillGlyph(
    ctx,
    glyph,
    x,
    y,
    r * (isOrigin ? 1.42 : 1.18),
    unlocked ? color : reachable ? '#CBD5E1' : '#64748B',
    '#F5D576',
    { dim: !unlocked && !reachable }
  );
  ctx.strokeStyle = unlocked ? 'rgba(255, 250, 224, 0.72)' : 'rgba(226, 232, 240, 0.35)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(2, r - 1.1), -Math.PI * 0.85, -Math.PI * 0.25);
  ctx.stroke();
  ctx.restore();
}

export function drawAstrolabeHexFusionNode(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  unlocked: boolean,
  reachable: boolean,
  selected: boolean,
  animTime: number,
  label?: string
): void {
  const rotSlow = animTime * 0.55;
  const traceHex = (ox: number, oy: number, rad = r) => {
    ctx.beginPath();
    for (let h = 0; h < 6; h++) {
      const ha = (h * Math.PI) / 3 - Math.PI / 6;
      const hx = x + ox + Math.cos(ha) * rad;
      const hy = y + oy + Math.sin(ha) * rad;
      if (h === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
  };

  ctx.save();
  traceHex(2.5, 3, r + 0.5);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
  ctx.fill();

  traceHex(0, 0);
  const fg = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  if (unlocked) {
    fg.addColorStop(0, '#F7DF94');
    fg.addColorStop(0.45, '#B8862D');
    fg.addColorStop(1, '#4A320A');
  } else if (reachable) {
    fg.addColorStop(0, '#94A3B8');
    fg.addColorStop(0.5, '#475569');
    fg.addColorStop(1, '#1E293B');
  } else {
    fg.addColorStop(0, '#33413D');
    fg.addColorStop(1, '#101715');
  }
  ctx.fillStyle = fg;
  ctx.fill();
  ctx.lineWidth = selected ? 2.8 : 1.6;
  ctx.strokeStyle = selected ? '#FFFFFF' : '#070D0B';
  ctx.stroke();

  traceHex(0, 0, r * 0.76);
  ctx.fillStyle = unlocked ? '#1F1406' : reachable ? '#14191D' : '#0A100E';
  ctx.fill();
  ctx.strokeStyle = unlocked ? 'rgba(254, 240, 138, 0.55)' : 'rgba(216, 168, 66, 0.24)';
  ctx.lineWidth = 1;
  ctx.stroke();

  for (let h = 0; h < 6; h += 2) {
    const ha = (h * Math.PI) / 3 - Math.PI / 6;
    drawBrassRivet(ctx, x + Math.cos(ha) * (r * 0.86), y + Math.sin(ha) * (r * 0.86), 1.7, unlocked ? 'brass' : 'steel', ha);
  }

  if (unlocked || reachable) {
    ctx.strokeStyle = unlocked ? '#F5D576' : '#CBD5E1';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(x, y, r + 5, -rotSlow, -rotSlow + Math.PI * 1.45);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  drawSkillGlyph(ctx, 'fusion', x, y, r * 1.44, unlocked ? '#F5D576' : '#E2E8F0', THEME.PAPER_CREAM, {
    dim: !unlocked && !reachable,
  });
  ctx.restore();

  if (label) {
    drawText(ctx, label, x, y + r + 14, {
      size: 12,
      bold: true,
      color: unlocked ? '#FDE047' : THEME.TX1,
      align: 'center',
      rawSize: true,
    });
  }
}

export function drawAstrolabeDiamondSkillNode(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dr: number,
  glyph: SkillGlyphKind,
  unlocked: boolean,
  reachable: boolean,
  equipped: boolean,
  selected: boolean,
  label?: string
): void {
  const traceDiamond = (ox: number, oy: number, rad: number) => {
    ctx.beginPath();
    ctx.moveTo(x + ox, y + oy - rad);
    ctx.lineTo(x + ox + rad, y + oy);
    ctx.lineTo(x + ox, y + oy + rad);
    ctx.lineTo(x + ox - rad, y + oy);
    ctx.closePath();
  };

  ctx.save();
  traceDiamond(2.5, 3, dr);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.54)';
  ctx.fill();

  traceDiamond(0, 0, dr);
  const dg = ctx.createLinearGradient(x - dr, y - dr, x + dr, y + dr);
  if (equipped || unlocked) {
    dg.addColorStop(0, '#F7DF94');
    dg.addColorStop(0.45, '#B8862D');
    dg.addColorStop(1, '#4A320A');
  } else if (reachable) {
    dg.addColorStop(0, '#CBD5E1');
    dg.addColorStop(1, '#334155');
  } else {
    dg.addColorStop(0, '#33413D');
    dg.addColorStop(1, '#101715');
  }
  ctx.fillStyle = dg;
  ctx.fill();
  ctx.lineWidth = selected ? 2.8 : 1.5;
  ctx.strokeStyle = selected ? '#FFFFFF' : equipped ? THEME.LIME : '#070D0B';
  ctx.stroke();

  traceDiamond(0, 0, dr * 0.76);
  ctx.fillStyle = equipped ? '#0E3B46' : unlocked ? '#102730' : reachable ? '#0E1C22' : '#080F12';
  ctx.fill();
  ctx.strokeStyle = equipped ? 'rgba(200, 242, 48, 0.75)' : unlocked ? 'rgba(245, 213, 118, 0.5)' : 'rgba(154,176,163,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();

  drawSkillGlyph(ctx, glyph, x, y, dr * 1.15, unlocked ? '#7DD3FC' : THEME.TX3, '#F5D576', {
    dim: !unlocked && !reachable,
  });
  ctx.restore();

  if (label) {
    drawText(ctx, label, x, y + dr + 13, {
      size: 12,
      bold: equipped || selected,
      color: equipped ? THEME.LIME : unlocked ? THEME.TX1 : THEME.TX3,
      align: 'center',
      rawSize: true,
    });
  }
}

export function drawAstrolabeDirectiveNode(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  x: number,
  y: number,
  nr: number,
  tendency: DirectiveTendency,
  zone: DirectiveZone,
  unlocked: boolean,
  reachable: boolean,
  equipped: boolean,
  selected: boolean,
  sats: V6SatelliteKey[],
  label?: string
): void {
  const subAngle = Math.atan2(y - cy, x - cx);
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.beginPath();
  ctx.arc(x + 2, y + 2.5, nr, 0, Math.PI * 2);
  ctx.fill();

  const dGrad = ctx.createLinearGradient(x - nr, y - nr, x + nr, y + nr);
  if (unlocked) {
    dGrad.addColorStop(0, '#F7DF94');
    dGrad.addColorStop(0.45, '#B8862D');
    dGrad.addColorStop(1, '#4A320A');
  } else if (reachable) {
    dGrad.addColorStop(0, '#CBD5E1');
    dGrad.addColorStop(1, '#334155');
  } else {
    dGrad.addColorStop(0, '#3B4A45');
    dGrad.addColorStop(1, '#141C19');
  }
  ctx.fillStyle = dGrad;
  ctx.beginPath();
  ctx.arc(x, y, nr, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = selected ? 2.6 : 1.4;
  ctx.strokeStyle = selected ? '#FFFFFF' : equipped ? THEME.LIME : '#070D0B';
  ctx.stroke();

  ctx.fillStyle = unlocked ? (equipped ? '#133325' : '#11211B') : reachable ? '#0F1C18' : '#090F0D';
  ctx.beginPath();
  ctx.arc(x, y, Math.max(3, nr * 0.75), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = unlocked ? ASTROLABE_ZONE_COLOR[zone] : 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();

  drawIcon(
    ctx,
    tendency === 'ATK' ? 'sword' : 'shield',
    x,
    y,
    nr * 1.02,
    unlocked ? (equipped ? THEME.LIME : ASTROLABE_ZONE_COLOR[zone]) : reachable ? '#F5D576' : THEME.TX3
  );

  (['A', 'B', 'C'] as V6SatelliteKey[]).forEach((sk, si) => {
    const sa = subAngle - 0.55 + si * 0.55;
    const sx = x + Math.cos(sa) * (nr + 3.8);
    const sy = y + Math.sin(sa) * (nr + 3.8);
    const lit = sats.includes(sk);
    ctx.fillStyle = lit ? (sk === 'C' ? '#F5D576' : sk === 'B' ? '#38BDF8' : THEME.LIME) : 'rgba(148,163,184,0.45)';
    ctx.beginPath();
    ctx.arc(sx, sy, lit ? 2.5 : 1.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();

  if (label) {
    drawText(ctx, label, x, y + nr + 11, {
      size: 12,
      bold: selected || equipped,
      color: equipped ? THEME.LIME : unlocked ? THEME.TX1 : THEME.TX3,
      align: 'center',
      rawSize: true,
    });
  }
}

/**
 * 绘制干净通透的星轨树状连线（区分粗主干 isTrunk 与放射叶枝，未解锁轨道亦清晰可见树形脉络）
 */
export function drawAstrolabeSmoothStarEdge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  bothUnlocked: boolean,
  reachable: boolean,
  color: string,
  animTime: number,
  isBridge = false,
  bounds?: { x: number; y: number; w: number; h: number },
  relation?: 'upstream' | 'downstream' | 'dimmed' | 'normal',
  isTrunk = false
): void {
  if (bounds) {
    const pad = 36;
    if (
      Math.max(ax, bx) < bounds.x - pad ||
      Math.min(ax, bx) > bounds.x + bounds.w + pad ||
      Math.max(ay, by) < bounds.y - pad ||
      Math.min(ay, by) > bounds.y + bounds.h + pad
    ) {
      return;
    }
  }

  const mx = (ax + bx) * 0.5;
  const my = (ay + by) * 0.5;
  const rMid = (Math.hypot(ax - cx, ay - cy) + Math.hypot(bx - cx, by - cy)) * 0.5;
  const angMid = Math.atan2(my - cy, mx - cx);
  const arcX = cx + Math.cos(angMid) * rMid;
  const arcY = cy + Math.sin(angMid) * rMid;
  // 主干贴合星盘圆弧优雅延展，放射叶枝保持挺拔直连（一眼区分“树干”与“叶枝”）
  const bendRatio = isTrunk ? 0.62 : 0.14;
  const cpx = mx + (arcX - mx) * bendRatio;
  const cpy = my + (arcY - my) * bendRatio;

  const sampleQuad = (t: number) => {
    const u = 1 - t;
    const x = u * u * ax + 2 * u * t * cpx + t * t * bx;
    const y = u * u * ay + 2 * u * t * cpy + t * t * by;
    const tx = 2 * u * (cpx - ax) + 2 * t * (bx - cpx);
    const ty = 2 * u * (cpy - ay) + 2 * t * (by - cpy);
    return { x, y, ang: Math.atan2(ty, tx) };
  };

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(cpx, cpy, bx, by);
  };

  const drawMidArrow = (col: string, size: number) => {
    if (Math.hypot(bx - ax, by - ay) < 20) return;
    const pt = sampleQuad(0.55);
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.ang);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(-size * 0.85, -size * 0.68);
    ctx.lineTo(-size * 0.42, 0);
    ctx.lineTo(-size * 0.85, size * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  ctx.save();
  ctx.lineCap = 'round';

  if (relation === 'upstream' || relation === 'downstream') {
    const hiCol = relation === 'upstream' ? '#FBBF24' : '#34D399';
    const haloCol = relation === 'upstream' ? 'rgba(251, 191, 36, 0.28)' : 'rgba(52, 211, 153, 0.28)';
    trace();
    ctx.strokeStyle = haloCol;
    ctx.lineWidth = isTrunk ? 9.5 : 7.0;
    ctx.stroke();

    trace();
    ctx.strokeStyle = hiCol;
    ctx.lineWidth = isTrunk ? 3.8 : 2.6;
    ctx.stroke();

    drawMidArrow('#FFFFFF', isTrunk ? 6.0 : 5.0);
    const pulse = sampleQuad((animTime * 0.72) % 1);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(pulse.x, pulse.y, isTrunk ? 3.2 : 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (relation === 'dimmed') {
    ctx.globalAlpha = 0.18;
  }

  trace();
  ctx.strokeStyle = 'rgba(3, 7, 5, 0.86)';
  ctx.lineWidth = isTrunk ? 8.8 : isBridge ? 5.6 : 4.4;
  ctx.stroke();

  if (bothUnlocked) {
    trace();
    ctx.strokeStyle = isTrunk ? '#C49132' : isBridge ? '#B8862D' : '#967128';
    ctx.lineWidth = isTrunk ? 5.0 : isBridge ? 3.4 : 2.6;
    ctx.stroke();

    trace();
    ctx.strokeStyle = isTrunk ? '#FEF08A' : '#F3D27A';
    ctx.lineWidth = isTrunk ? 1.7 : 1.15;
    ctx.stroke();

    const midPt = sampleQuad(0.32);
    drawBrassRivet(ctx, midPt.x, midPt.y, isTrunk ? 2.7 : 2.0, 'brass', midPt.ang);
    drawMidArrow('#FFFBEB', isTrunk ? 5.0 : 3.9);

    if (!IS_MOBILE) {
      const pulse = sampleQuad((animTime * 0.35 + ((ax + ay) % 97) * 0.01) % 1);
      drawBrassRivet(ctx, pulse.x, pulse.y, isTrunk ? 2.4 : 1.8, 'brass', pulse.ang);
    }
  } else if (reachable) {
    trace();
    ctx.strokeStyle = isBridge ? '#A17C32' : '#475569';
    ctx.lineWidth = isTrunk ? 4.0 : isBridge ? 2.8 : 2.2;
    ctx.stroke();

    trace();
    ctx.strokeStyle = isBridge ? '#F5D576' : '#CBD5E1';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([6, 4]);
    if (!IS_MOBILE) ctx.lineDashOffset = -animTime * 14;
    ctx.stroke();
    ctx.setLineDash([]);
    drawMidArrow(isBridge ? '#F5D576' : '#E2E8F0', isTrunk ? 4.6 : 3.7);
  } else {
    trace();
    ctx.strokeStyle = isTrunk
      ? 'rgba(71, 85, 82, 0.82)'
      : isBridge
      ? 'rgba(138, 102, 34, 0.48)'
      : 'rgba(51, 65, 62, 0.65)';
    ctx.lineWidth = isTrunk ? 3.4 : isBridge ? 2.0 : 1.65;
    ctx.stroke();
    drawMidArrow('rgba(148, 163, 184, 0.45)', isTrunk ? 4.2 : 3.2);
  }
  ctx.restore();
}

/**
 * 绘制悬停/选中时的「机制协同金色共振虚线弧」（表达被动 ↔ 手牌 ↔ 大招 ↔ 奇点之间的 Build 因果联动）
 */
export function drawAstrolabeSynergyArc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  animTime: number
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 12) return;

  const mx = (ax + bx) * 0.5;
  const my = (ay + by) * 0.5;
  const bend = Math.min(44, len * 0.20);
  const nx = -dy / len;
  const ny = dx / len;
  // 朝向圆心内侧柔和弯曲，避免与外沿节点相撞
  const sign = (cx - mx) * nx + (cy - my) * ny >= 0 ? 1 : -1;
  const cpx = mx + nx * bend * sign;
  const cpy = my + ny * bend * sign;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.16)';
  ctx.lineWidth = 4.8;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo(cpx, cpy, bx, by);
  ctx.stroke();

  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = 1.65;
  ctx.setLineDash([5, 4]);
  if (!IS_MOBILE) ctx.lineDashOffset = -animTime * 20;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo(cpx, cpy, bx, by);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}
