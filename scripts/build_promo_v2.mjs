#!/usr/bin/env node
/**
 * 《再开一局》V2 钩子片《这一次，你不上场》（22 秒）全自动剪辑与双端导出管线
 *
 * 严格遵循 docs/PROMO_EDIT_SCRIPTS_V124.md：
 *  - 素材：shots/promo/v3_footage_{locale}/clips/clip_06b_match_dynasty_goal.webm
 *  - 0–3s：中心球场 1/3 局部放大 + 压低 BGM 营造静默战报错觉 +「一封战报？」
 *  - 3–6s：0.65s 极速拉远露全局 11 人实时跑位 + 3.0s 节拍 Drop 炸场 +「这不是在看球 —— 是在指挥球。」
 *  - 6–18.2s：完整呈现拍牌 → 收益/代价 → 1:0 翻牌 GOAL!! 漫画切入 → 0.6x 回放 + 逐字三句字幕（底栏柔暗遮罩防叠字）
 *  - 18.2–22s：尾帧叠暗 + logo_zh.png 砸落定格 + 1.5s 淡出 +「足球游戏还能这样玩？《再开一局》」
 *  - 输出：16:9 横屏主版 + 9:16 竖屏版（含 2.0s / 4.5s / 12.0s / 16.0s / 20.0s 验收抽帧）
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const localeArg = process.argv.find((a) => a.startsWith('--locale='));
const LOCALE = localeArg ? localeArg.split('=')[1] : 'zh-CN';
const onlyArg = process.argv.find((a) => a.startsWith('--only='));
const ONLY = onlyArg ? onlyArg.split('=')[1] : null;
const isEn = LOCALE.toLowerCase().startsWith('en');

function findPlaywrightFfmpeg() {
  const cacheDir = path.join(process.env.HOME || '', 'Library/Caches/ms-playwright');
  if (fs.existsSync(cacheDir)) {
    for (const d of fs.readdirSync(cacheDir)) {
      if (d.startsWith('ffmpeg-')) {
        const c = path.join(cacheDir, d, 'ffmpeg-mac');
        if (fs.existsSync(c)) return c;
      }
    }
  }
  throw new Error('未找到 Playwright 内置 ffmpeg-mac');
}

const ffmpeg = findPlaywrightFfmpeg();
const srcClip = path.join(ROOT, 'shots', 'promo', `v3_footage_${LOCALE}`, 'clips', 'clip_06b_match_dynasty_goal.webm');
if (!fs.existsSync(srcClip)) throw new Error(`源素材不存在: ${srcClip}`);

const OUT_DIR = path.join(ROOT, 'shots', 'promo', `video_v2_${LOCALE}`);
const TMP_DIR = path.join(OUT_DIR, '_tmp_frames');
const FRAMES_DIR = path.join(TMP_DIR, 'clip_06b');
const PREVIEW_16X9 = path.join(OUT_DIR, 'previews_16x9');
const PREVIEW_9X16 = path.join(OUT_DIR, 'previews_9x16');
fs.mkdirSync(FRAMES_DIR, { recursive: true });
fs.mkdirSync(PREVIEW_16X9, { recursive: true });
fs.mkdirSync(PREVIEW_9X16, { recursive: true });

const FPS = 30;
const TOTAL_SEC = 22.0;

console.log(`=== 《再开一局》V2 钩子片剪辑合成 (${LOCALE}) ===`);
console.log(`源素材: ${srcClip}`);
console.log(`输出目录: ${OUT_DIR}`);

// 1. 提取完整 30fps PNG 帧序列
execFileSync(ffmpeg, [
  '-y',
  '-i', srcClip,
  '-r', String(FPS),
  path.join(FRAMES_DIR, 'f_%04d.png'),
], { stdio: 'pipe' });
const frameCount = fs.readdirSync(FRAMES_DIR).filter((f) => f.endsWith('.png')).length;
const srcDurSec = Number((frameCount / FPS).toFixed(2));
console.log(`  [帧提取] clip_06b: ${frameCount} 帧 @ ${FPS}fps (${srcDurSec}s)`);

// 2. 编译 macOS 原生合成器
const binPath = '/tmp/promo_render_v2';
const srcObjC = path.join(__dirname, 'promo_render_v2.m');
console.log('  [编译器] 编译 macOS 原生合成器 promo_render_v2...');
execFileSync('clang', [
  '-O2',
  '-fobjc-arc',
  '-framework', 'Foundation',
  '-framework', 'AVFoundation',
  '-framework', 'CoreGraphics',
  '-framework', 'CoreMedia',
  '-framework', 'CoreImage',
  '-framework', 'ImageIO',
  '-framework', 'AppKit',
  '-o', binPath,
  srcObjC,
], { stdio: 'inherit' });

const logoPath = path.join(ROOT, 'shots', 'promo', 'assets', isEn ? 'logo_en.png' : 'logo_zh.png');
const bgmPath = path.join(ROOT, 'apps', 'steam', 'assets', 'audio', 'bgm', 'deckbuilders_swagger.m4a');

// 按实机 clip_06b 实际事件精确映射：
// 0–3s: 中心球场适度裁切（zoom 1.62→1.70，完整藏掉顶栏比分与底栏手牌，同时保留 2.2 倍像素清晰度）
// 3–6s: 猛拉远（zoom 1.70→1.00，0.65s snapOut）露出全局 11 人 + 底栏拍牌
// 6–18.2s: 完整跑完拍牌 → 1:0 GOAL!! 漫画切入 → REPLAY 0.6x（映射到源片 5.2s → srcDurSec）
// 18.2–22s: 尾帧叠暗 + Logo 砸落定格
const segments = [
  {
    kind: 'clip',
    start: 0.0,
    end: 3.0,
    framesDir: FRAMES_DIR,
    srcStart: 0.0,
    srcEnd: Math.min(2.6, srcDurSec),
    zoomStart: 1.62,
    zoomEnd: 1.70,
    focusX: 0.50,
    focusY: 0.49,
    easeMode: 'linear',
    flashIn: false,
  },
  {
    kind: 'clip',
    start: 3.0,
    end: 6.0,
    framesDir: FRAMES_DIR,
    srcStart: Math.min(2.6, srcDurSec),
    srcEnd: Math.min(5.2, srcDurSec),
    zoomStart: 1.70,
    zoomEnd: 1.0,
    focusX: 0.50,
    focusY: 0.49,
    easeMode: 'snapOut',
    snapDur: 0.65,
    flashIn: true,
  },
  {
    kind: 'clip',
    start: 6.0,
    end: 18.2,
    framesDir: FRAMES_DIR,
    srcStart: Math.min(5.2, srcDurSec),
    srcEnd: srcDurSec,
    zoomStart: 1.0,
    zoomEnd: 1.05,
    focusX: 0.50,
    focusY: 0.44,
    easeMode: 'easeOutCubic',
    flashIn: false,
  },
  {
    kind: 'endcard',
    start: 18.2,
    end: 22.0,
    framesDir: FRAMES_DIR,
  },
];

// 严格逐字使用 docs/PROMO_EDIT_SCRIPTS_V124.md 字幕（9:16 竖屏显式语义换行，防专名断行）
const subtitlesLandscape = isEn ? [
  { start: 0.2, end: 2.95, text: 'Just another match report?', color: '#F4EFE4', fontSize: 48, coverBottom: false },
  { start: 3.1, end: 5.95, text: "You're not watching. You're calling it.", color: '#C8F230', fontSize: 46, coverBottom: true },
  { start: 6.0, end: 10.2, text: "You don't play it. You call it. They finish it.", color: '#C8F230', fontSize: 44, coverBottom: true },
  { start: 10.2, end: 14.2, text: 'Upside on one side, price on the other.', color: '#F4EFE4', fontSize: 44, coverBottom: true },
  { start: 14.2, end: 18.15, text: 'Every card is a gamble.', color: '#C8F230', fontSize: 48, coverBottom: true },
  { start: 18.4, end: 21.8, text: 'A football game like this? ONE MORE MATCH', color: '#C8F230', fontSize: 42, coverBottom: false },
] : [
  { start: 0.2, end: 2.95, text: '一封战报？', color: '#F4EFE4', fontSize: 54, coverBottom: false },
  { start: 3.1, end: 5.95, text: '这不是在看球 —— 是在指挥球。', color: '#C8F230', fontSize: 50, coverBottom: true },
  { start: 6.0, end: 10.2, text: '你不上场。你拍牌，他们绝杀。', color: '#C8F230', fontSize: 48, coverBottom: true },
  { start: 10.2, end: 14.2, text: '收益写在正面，代价写在背面。', color: '#F4EFE4', fontSize: 48, coverBottom: true },
  { start: 14.2, end: 18.15, text: '每一张牌都是一次赌博。', color: '#C8F230', fontSize: 50, coverBottom: true },
  { start: 18.4, end: 21.8, text: '足球游戏还能这样玩？《再开一局》', color: '#C8F230', fontSize: 44, coverBottom: false },
];

const subtitlesVertical = isEn ? [
  { start: 0.2, end: 2.95, text: 'Just another\nmatch report?', color: '#F4EFE4', fontSize: 46, coverBottom: false },
  { start: 3.1, end: 5.95, text: "You're not watching.\nYou're calling it.", color: '#C8F230', fontSize: 44, coverBottom: true },
  { start: 6.0, end: 10.2, text: "You don't play it.\nYou call it. They finish it.", color: '#C8F230', fontSize: 40, coverBottom: true },
  { start: 10.2, end: 14.2, text: 'Upside on one side,\nprice on the other.', color: '#F4EFE4', fontSize: 42, coverBottom: true },
  { start: 14.2, end: 18.15, text: 'Every card\nis a gamble.', color: '#C8F230', fontSize: 46, coverBottom: true },
  { start: 18.4, end: 21.8, text: 'A football game like this?\nONE MORE MATCH', color: '#C8F230', fontSize: 38, coverBottom: false },
] : [
  { start: 0.2, end: 2.95, text: '一封战报？', color: '#F4EFE4', fontSize: 54, coverBottom: false },
  { start: 3.1, end: 5.95, text: '这不是在看球 ——\n是在指挥球。', color: '#C8F230', fontSize: 46, coverBottom: true },
  { start: 6.0, end: 10.2, text: '你不上场。\n你拍牌，他们绝杀。', color: '#C8F230', fontSize: 46, coverBottom: true },
  { start: 10.2, end: 14.2, text: '收益写在正面，\n代价写在背面。', color: '#F4EFE4', fontSize: 46, coverBottom: true },
  { start: 14.2, end: 18.15, text: '每一张牌\n都是一次赌博。', color: '#C8F230', fontSize: 48, coverBottom: true },
  { start: 18.4, end: 21.8, text: '足球游戏还能这样玩？\n《再开一局》', color: '#C8F230', fontSize: 44, coverBottom: false },
];

// 3.0s 节拍 Drop 炸场 + 20.5–22.0s 1.5s 淡出
const bgmEnvelope = [
  { t: 0.0, g: 0.24 },
  { t: 2.75, g: 0.24 },
  { t: 2.86, g: 0.04 },
  { t: 3.00, g: 0.92 },
  { t: 18.20, g: 0.92 },
  { t: 20.50, g: 0.78 },
  { t: 22.00, g: 0.0 },
];

// 关键瞬态音效：3.0s 拉远 Drop 重击、6.2s 拍牌咔声、16.0s 进球重击、18.2s Logo 砸落
const sfxCues = [
  { t: 3.0, type: 'drop' },
  { t: 6.2, type: 'card' },
  { t: 16.0, type: 'slam' },
  { t: 18.25, type: 'slam' },
];

const allTargets = [
  {
    key: '16x9',
    label: '16:9 横屏主版',
    width: 1280,
    height: 720,
    videoOnlyPath: path.join(TMP_DIR, 'v2_16x9_video.mov'),
    finalMovPath: path.join(OUT_DIR, `promo_v2_16x9_${LOCALE}.mov`),
    previewDir: PREVIEW_16X9,
    previewTimes: [2.0, 4.5, 12.0, 16.0, 20.0],
    subtitles: subtitlesLandscape,
  },
  {
    key: '9x16',
    label: '9:16 竖屏版',
    width: 720,
    height: 1280,
    videoOnlyPath: path.join(TMP_DIR, 'v2_9x16_video.mov'),
    finalMovPath: path.join(OUT_DIR, `promo_v2_9x16_${LOCALE}.mov`),
    previewDir: PREVIEW_9X16,
    previewTimes: [2.0, 4.5, 12.0, 20.0],
    subtitles: subtitlesVertical,
  },
];
const renderTargets = ONLY ? allTargets.filter((t) => t.key === ONLY) : allTargets;

const results = [];
for (const target of renderTargets) {
  const cfgPath = path.join(TMP_DIR, `cfg_${target.width}x${target.height}.json`);
  fs.writeFileSync(cfgPath, JSON.stringify({
    width: target.width,
    height: target.height,
    fps: FPS,
    totalSec: TOTAL_SEC,
    videoOnlyPath: target.videoOnlyPath,
    finalMovPath: target.finalMovPath,
    bgmPath,
    bgmOffsetSec: 6.0,
    bgmEnvelope,
    sfxCues,
    logoPath,
    previewDir: target.previewDir,
    previewTimes: target.previewTimes,
    verticalHookTop: isEn ? 'ONE MORE MATCH' : '这一次，你不上场',
    verticalHookSub: isEn ? 'A FOOTBALL ROGUELITE' : '足球肉鸽 · 场边拍牌逆转',
    segments,
    subtitles: target.subtitles,
  }, null, 2));

  console.log(`\n  [渲染中] ${target.label} (${target.width}×${target.height} @ ${FPS}fps)...`);
  const t0 = Date.now();
  execFileSync(binPath, [cfgPath], { stdio: 'inherit' });
  const sizeMB = Number((fs.statSync(target.finalMovPath).size / (1024 * 1024)).toFixed(2));
  console.log(`  ✅ 完成: ${target.finalMovPath} (${sizeMB} MB, 耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  results.push({ label: target.label, path: target.finalMovPath, sizeMB });
}

fs.rmSync(TMP_DIR, { recursive: true, force: true });
console.log('\n=== V2 钩子片双端导出完成 ===');
console.log(JSON.stringify({ locale: LOCALE, outputs: results }, null, 2));
