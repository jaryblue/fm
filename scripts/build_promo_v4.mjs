#!/usr/bin/env node
/**
 * 《再开一局》V4 王朝片《更强一局》（45 秒）全自动剪辑与双端导出管线
 *
 * 严格遵循 docs/PROMO_EDIT_SCRIPTS_V124.md：
 *  - 0–5s:   clip_05 0–8.5s（转会谈判冷开场）
 *  - 5–12s:  clip_09 0–5.8s（第 4 赛季报纸、王座加冕）
 *  - 12–17s: clip_09 5.8–9.67s（跨赛季递进 + 赛季传承锦囊）
 *  - 17–20s: 黑场字幕卡【五年后。】
 *  - 20–28s: clip_06b 8.6–16.6s（王朝号比赛 1:0 GOAL 切入 + 0.6x 回放峰值）
 *  - 28–38s: clip_08 0–6.4s（17/21 奖杯柜慢摇推近 T1 金杯）
 *  - 38–43s: clip_07 4.0–13.69s（老队长挂靴退役传承 + 锁定冠军头版）
 *  - 43–45s: endcard（logo_zh.png 定格 + 1.5s 淡出）
 *  - BGM: training_ground_grit → championship_triumph → nostalgic_rock_ballad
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
const clipsDir = path.join(ROOT, 'shots', 'promo', `v3_footage_${LOCALE}`, 'clips');
const OUT_DIR = path.join(ROOT, 'shots', 'promo', `video_v4_${LOCALE}`);
const TMP_DIR = path.join(OUT_DIR, '_tmp_frames');
const PREVIEW_16X9 = path.join(OUT_DIR, 'previews_16x9');
const PREVIEW_9X16 = path.join(OUT_DIR, 'previews_9x16');
fs.mkdirSync(TMP_DIR, { recursive: true });
fs.mkdirSync(PREVIEW_16X9, { recursive: true });
fs.mkdirSync(PREVIEW_9X16, { recursive: true });

const FPS = 30;
const TOTAL_SEC = 45.0;

const clipList = [
  { key: 'clip_05',  file: 'clip_05_transfer_negotiate.webm' },
  { key: 'clip_09',  file: 'clip_09_newspaper_progression.webm' },
  { key: 'clip_06b', file: 'clip_06b_match_dynasty_goal.webm' },
  { key: 'clip_08',  file: 'clip_08_trophy_room.webm' },
  { key: 'clip_07',  file: 'clip_07_season_end_paper_heir.webm' },
];

console.log(`=== 《再开一局》V4 王朝片剪辑合成 (${LOCALE}, 45s) ===`);

const frameDirs = {};
const clipDurs = {};
for (const c of clipList) {
  const src = path.join(clipsDir, c.file);
  if (!fs.existsSync(src)) throw new Error(`源素材不存在: ${src}`);
  const dst = path.join(TMP_DIR, c.key);
  fs.mkdirSync(dst, { recursive: true });
  execFileSync(ffmpeg, ['-y', '-i', src, '-r', String(FPS), path.join(dst, 'f_%04d.png')], { stdio: 'pipe' });
  const count = fs.readdirSync(dst).filter((f) => f.endsWith('.png')).length;
  frameDirs[c.key] = dst;
  clipDurs[c.key] = Number((count / FPS).toFixed(2));
  console.log(`  [帧提取] ${c.key}: ${count} 帧 (${clipDurs[c.key]}s)`);
}

// 编译通用合成器 promo_render_v124
const binPath = '/tmp/promo_render_v124';
const srcObjC = path.join(__dirname, 'promo_render_v124.m');
console.log('  [编译器] 编译 macOS 通用合成器 promo_render_v124...');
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
const bgmDir = path.join(ROOT, 'apps', 'steam', 'assets', 'audio', 'bgm');

const segments = [
  {
    kind: 'clip',
    start: 0.0,
    end: 5.0,
    framesDir: frameDirs.clip_05,
    srcStart: 0.0,
    srcEnd: Math.min(8.5, clipDurs.clip_05),
    zoomStart: 1.0,
    zoomEnd: 1.06,
    focusX: 0.50,
    focusY: 0.50,
    easeMode: 'easeOutCubic',
    fadeInDur: 0.25,
  },
  {
    kind: 'clip',
    start: 5.0,
    end: 12.0,
    framesDir: frameDirs.clip_09,
    srcStart: 0.0,
    srcEnd: Math.min(5.8, clipDurs.clip_09),
    zoomStart: 1.0,
    zoomEnd: 1.08,
    focusX: 0.36,
    focusY: 0.46,
    easeMode: 'easeOutCubic',
  },
  {
    kind: 'clip',
    start: 12.0,
    end: 17.0,
    framesDir: frameDirs.clip_09,
    srcStart: Math.min(5.8, clipDurs.clip_09),
    srcEnd: clipDurs.clip_09,
    zoomStart: 1.04,
    zoomEnd: 1.12,
    focusX: 0.44,
    focusY: 0.48,
    easeMode: 'easeOutCubic',
    fadeOutDur: 0.35,
  },
  {
    kind: 'titlecard',
    start: 17.0,
    end: 20.0,
    titleText: isEn ? 'Five years later.' : '五年后。',
    subText: '',
  },
  {
    kind: 'clip',
    start: 20.0,
    end: 28.0,
    framesDir: frameDirs.clip_06b,
    srcStart: Math.max(0.0, clipDurs.clip_06b - 8.2),
    srcEnd: clipDurs.clip_06b,
    zoomStart: 1.0,
    zoomEnd: 1.08,
    focusX: 0.50,
    focusY: 0.44,
    easeMode: 'easeOutCubic',
    flashIn: true,
    fadeOutDur: 0.35,
  },
  {
    kind: 'clip',
    start: 28.0,
    end: 38.0,
    framesDir: frameDirs.clip_08,
    srcStart: 0.0,
    srcEnd: clipDurs.clip_08,
    zoomStart: 1.0,
    zoomEnd: 1.14,
    focusX: 0.48,
    focusY: 0.44,
    easeMode: 'easeOutCubic',
    fadeInDur: 0.35,
    fadeOutDur: 0.40,
  },
  {
    kind: 'clip',
    start: 38.0,
    end: 43.0,
    framesDir: frameDirs.clip_07,
    srcStart: Math.min(4.0, clipDurs.clip_07 * 0.3),
    srcEnd: clipDurs.clip_07,
    zoomStart: 1.0,
    zoomEnd: 1.08,
    focusX: 0.46,
    focusY: 0.52,
    easeMode: 'easeOutCubic',
    fadeInDur: 0.40,
  },
  {
    kind: 'endcard',
    start: 43.0,
    end: 45.0,
    framesDir: frameDirs.clip_07,
  },
];

// 严格逐字使用 docs/PROMO_EDIT_SCRIPTS_V124.md 字幕
const subtitlesLandscape = isEn ? [
  { start: 0.2,  end: 4.9,  text: 'Three rounds of negotiation. Lowball and they walk.', color: '#F4EFE4', fontSize: 40, coverBottom: false },
  { start: 5.2,  end: 8.6,  text: 'Clip every headline. Pin it to the honor board.', color: '#F4EFE4', fontSize: 42, coverBottom: false },
  { start: 8.6,  end: 11.9, text: 'From a brick pitch to the second tier.', color: '#C8F230', fontSize: 44, coverBottom: false },
  { start: 12.2, end: 16.8, text: 'Stronger, season after season.', color: '#C8F230', fontSize: 46, coverBottom: false },
  { start: 20.2, end: 23.6, text: 'Promoted!', color: '#C8F230', fontSize: 54, coverBottom: true },
  { start: 23.6, end: 27.9, text: 'From a brick pitch to a dynasty.', color: '#F4EFE4', fontSize: 44, coverBottom: true },
  { start: 28.5, end: 37.8, text: 'Seventeen trophies. One dynasty.', color: '#C8F230', fontSize: 48, coverBottom: false },
  { start: 38.2, end: 40.6, text: 'The captain hangs up his boots. You pick an heir.', color: '#F4EFE4', fontSize: 40, coverBottom: false },
  { start: 40.6, end: 42.9, text: 'That kid scored the title-clinching goal.', color: '#C8F230', fontSize: 42, coverBottom: false },
  { start: 43.1, end: 44.9, text: 'Finish a season. Carry the legacy into the next. ONE MORE MATCH', color: '#C8F230', fontSize: 34, coverBottom: false },
] : [
  { start: 0.2,  end: 4.9,  text: '三轮报价，压价太狠对方就掀桌。', color: '#F4EFE4', fontSize: 44, coverBottom: false },
  { start: 5.2,  end: 8.6,  text: '每一期头版，都能剪下来钉进荣誉室。', color: '#F4EFE4', fontSize: 42, coverBottom: false },
  { start: 8.6,  end: 11.9, text: '从社区红砖球场，到乙级联赛。', color: '#C8F230', fontSize: 44, coverBottom: false },
  { start: 12.2, end: 16.8, text: '一个赛季，比一个赛季强。', color: '#C8F230', fontSize: 48, coverBottom: false },
  { start: 20.2, end: 23.6, text: '冲级成功！', color: '#C8F230', fontSize: 54, coverBottom: true },
  { start: 23.6, end: 27.9, text: '从社区红砖球场，到王朝殿堂。', color: '#F4EFE4', fontSize: 46, coverBottom: true },
  { start: 28.5, end: 37.8, text: '十七座奖杯，一整个王朝。', color: '#C8F230', fontSize: 50, coverBottom: false },
  { start: 38.2, end: 40.6, text: '老队长挂靴，你挑一个继承衣钵。', color: '#F4EFE4', fontSize: 42, coverBottom: false },
  { start: 40.6, end: 42.9, text: '那个孩子，踢进了锁定冠军的球。', color: '#C8F230', fontSize: 44, coverBottom: false },
  { start: 43.1, end: 44.9, text: '打完一季，把底蕴与传奇带进下一季。《再开一局》', color: '#C8F230', fontSize: 38, coverBottom: false },
];

const subtitlesVertical = isEn ? [
  { start: 0.2,  end: 4.9,  text: 'Three rounds of negotiation.\nLowball and they walk.', color: '#F4EFE4', fontSize: 36, coverBottom: false },
  { start: 5.2,  end: 8.6,  text: 'Clip every headline.\nPin it to the honor board.', color: '#F4EFE4', fontSize: 38, coverBottom: false },
  { start: 8.6,  end: 11.9, text: 'From a brick pitch\nto the second tier.', color: '#C8F230', fontSize: 40, coverBottom: false },
  { start: 12.2, end: 16.8, text: 'Stronger,\nseason after season.', color: '#C8F230', fontSize: 42, coverBottom: false },
  { start: 20.2, end: 23.6, text: 'Promoted!', color: '#C8F230', fontSize: 52, coverBottom: true },
  { start: 23.6, end: 27.9, text: 'From a brick pitch\nto a dynasty.', color: '#F4EFE4', fontSize: 42, coverBottom: true },
  { start: 28.5, end: 37.8, text: 'Seventeen trophies.\nOne dynasty.', color: '#C8F230', fontSize: 44, coverBottom: false },
  { start: 38.2, end: 40.6, text: 'The captain hangs up his boots.\nYou pick an heir.', color: '#F4EFE4', fontSize: 34, coverBottom: false },
  { start: 40.6, end: 42.9, text: 'That kid scored\nthe title-clinching goal.', color: '#C8F230', fontSize: 38, coverBottom: false },
  { start: 43.1, end: 44.9, text: 'Carry the legacy into the next.\nONE MORE MATCH', color: '#C8F230', fontSize: 34, coverBottom: false },
] : [
  { start: 0.2,  end: 4.9,  text: '三轮报价，\n压价太狠对方就掀桌。', color: '#F4EFE4', fontSize: 40, coverBottom: false },
  { start: 5.2,  end: 8.6,  text: '每一期头版，\n都能剪下来钉进荣誉室。', color: '#F4EFE4', fontSize: 38, coverBottom: false },
  { start: 8.6,  end: 11.9, text: '从社区红砖球场，\n到乙级联赛。', color: '#C8F230', fontSize: 42, coverBottom: false },
  { start: 12.2, end: 16.8, text: '一个赛季，\n比一个赛季强。', color: '#C8F230', fontSize: 44, coverBottom: false },
  { start: 20.2, end: 23.6, text: '冲级成功！', color: '#C8F230', fontSize: 52, coverBottom: true },
  { start: 23.6, end: 27.9, text: '从社区红砖球场，\n到王朝殿堂。', color: '#F4EFE4', fontSize: 42, coverBottom: true },
  { start: 28.5, end: 37.8, text: '十七座奖杯，\n一整个王朝。', color: '#C8F230', fontSize: 46, coverBottom: false },
  { start: 38.2, end: 40.6, text: '老队长挂靴，\n你挑一个继承衣钵。', color: '#F4EFE4', fontSize: 40, coverBottom: false },
  { start: 40.6, end: 42.9, text: '那个孩子，\n踢进了锁定冠军的球。', color: '#C8F230', fontSize: 40, coverBottom: false },
  { start: 43.1, end: 44.9, text: '打完一季，把底蕴与传奇带进下一季。\n《再开一局》', color: '#C8F230', fontSize: 32, coverBottom: false },
];

const bgmTracks = [
  {
    path: path.join(bgmDir, 'training_ground_grit.m4a'),
    offsetSec: 4.0,
    start: 0.0,
    end: 20.4,
    fadeIn: 0.6,
    fadeOut: 1.0,
    gain: 0.72,
  },
  {
    path: path.join(bgmDir, 'championship_triumph.m4a'),
    offsetSec: 10.0,
    start: 19.8,
    end: 38.6,
    fadeIn: 0.5,
    fadeOut: 1.2,
    gain: 0.86,
  },
  {
    path: path.join(bgmDir, 'nostalgic_rock_ballad.m4a'),
    offsetSec: 12.0,
    start: 37.8,
    end: 45.0,
    fadeIn: 0.8,
    fadeOut: 1.5,
    gain: 0.78,
  },
];

const sfxCues = [
  { t: 17.05, type: 'chime' },
  { t: 20.0, type: 'drop' },
  { t: 26.2, type: 'slam' },
  { t: 43.05, type: 'slam' },
];

const allTargets = [
  {
    key: '16x9',
    label: '16:9 横屏主版',
    width: 1280,
    height: 720,
    videoOnlyPath: path.join(TMP_DIR, 'v4_16x9_video.mov'),
    finalMovPath: path.join(OUT_DIR, `promo_v4_16x9_${LOCALE}.mov`),
    previewDir: PREVIEW_16X9,
    previewTimes: [3.0, 14.0, 18.5, 24.0, 33.0, 40.0, 44.0],
    subtitles: subtitlesLandscape,
  },
  {
    key: '9x16',
    label: '9:16 竖屏版',
    width: 720,
    height: 1280,
    videoOnlyPath: path.join(TMP_DIR, 'v4_9x16_video.mov'),
    finalMovPath: path.join(OUT_DIR, `promo_v4_9x16_${LOCALE}.mov`),
    previewDir: PREVIEW_9X16,
    previewTimes: [3.0, 14.0, 18.5, 24.0, 40.0, 44.0],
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
    bgmTracks,
    sfxCues,
    logoPath,
    previewDir: target.previewDir,
    previewTimes: target.previewTimes,
    verticalHookTop: isEn ? 'STRONGER NEXT SEASON' : '更强一局',
    verticalHookSub: isEn ? 'A FOOTBALL ROGUELITE' : '十七座奖杯 · 跨赛季王朝传承',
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
console.log('\n=== V4 王朝片导出完成 ===');
console.log(JSON.stringify({ locale: LOCALE, outputs: results }, null, 2));
