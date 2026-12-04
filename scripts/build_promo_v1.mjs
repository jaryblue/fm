#!/usr/bin/env node
/**
 * 《再开一局》V1 主 Trailer《脱下球衣之后》（58 秒）全自动剪辑与双端导出管线
 *
 * 严格遵循 docs/PROMO_EDIT_SCRIPTS_V124.md：
 *  - 0–3s:   clip_01a 0–3s（冷开场无字幕，3:3 序章决战）
 *  - 3–10s:  clip_01a 3–11.5s（4:3 胜利 + #10 梅利纳 MVP 9.5 推镜）
 *  - 10–17s: clip_01b 0–4.6s（淡入转场，更衣室老恩师来电）
 *  - 17–22s: clip_01b 4.6–9.4s（清晨泥地球场抉择慢推）
 *  - 22–30s: clip_02 0–9.9s（青训刮涂层、提拔小妖）
 *  - 30–35s: clip_04 0–9.5s（战术书房翻书）
 *  - 35–48s: clip_06a 0–10.13s（全片高潮：0:0→拍牌→1:0 GOAL 0.6x 回放）
 *  - 48–50.5s: story_underdog_glory.webp（插画定格 + 【一年后】时间字幕）
 *  - 50.5–55s: clip_08 0–6.4s（17/21 荣誉室奖杯柜慢摇）
 *  - 55–58s: endcard（logo_zh.png 砸落定格 + 1.5s 淡出）
 *  - BGM: nostalgic_rock_ballad → matchday_climax → trophy_lift_anthem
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
const OUT_DIR = path.join(ROOT, 'shots', 'promo', `video_v1_${LOCALE}`);
const TMP_DIR = path.join(OUT_DIR, '_tmp_frames');
const PREVIEW_16X9 = path.join(OUT_DIR, 'previews_16x9');
const PREVIEW_9X16 = path.join(OUT_DIR, 'previews_9x16');
fs.mkdirSync(TMP_DIR, { recursive: true });
fs.mkdirSync(PREVIEW_16X9, { recursive: true });
fs.mkdirSync(PREVIEW_9X16, { recursive: true });

const FPS = 30;
const TOTAL_SEC = 58.0;

const clipList = [
  { key: 'clip_01a', file: 'clip_01a_prologue_tunnel_match.webm' },
  { key: 'clip_01b', file: 'clip_01b_prologue_call_hometown.webm' },
  { key: 'clip_02',  file: 'clip_02_academy_scratch_promote.webm' },
  { key: 'clip_04',  file: 'clip_04_tactics_study_book.webm' },
  { key: 'clip_06a', file: 'clip_06a_match_mid_goal.webm' },
  { key: 'clip_08',  file: 'clip_08_trophy_room.webm' },
];

console.log(`=== 《再开一局》V1 主 Trailer 剪辑合成 (${LOCALE}, 58s) ===`);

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

// macOS ImageIO 原生支持 WebP，直接传入 story_underdog_glory.webp
const gloryPng = path.join(ROOT, 'apps', 'steam', 'assets', 'art', 'story_underdog_glory.webp');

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
    end: 3.0,
    framesDir: frameDirs.clip_01a,
    srcStart: 0.0,
    srcEnd: 3.0,
    zoomStart: 1.0,
    zoomEnd: 1.05,
    focusX: 0.50,
    focusY: 0.48,
    easeMode: 'linear',
    fadeInDur: 0.35,
  },
  {
    kind: 'clip',
    start: 3.0,
    end: 10.0,
    framesDir: frameDirs.clip_01a,
    srcStart: 3.0,
    srcEnd: Math.min(11.6, clipDurs.clip_01a),
    zoomStart: 1.0,
    zoomEnd: 1.12,
    focusX: 0.50,
    focusY: 0.54,
    easeMode: 'easeOutCubic',
    fadeOutDur: 0.40,
  },
  {
    kind: 'clip',
    start: 10.0,
    end: 17.0,
    framesDir: frameDirs.clip_01b,
    srcStart: 0.0,
    srcEnd: Math.min(4.6, clipDurs.clip_01b),
    zoomStart: 1.0,
    zoomEnd: 1.05,
    focusX: 0.50,
    focusY: 0.62,
    easeMode: 'linear',
    fadeInDur: 0.45,
  },
  {
    kind: 'clip',
    start: 17.0,
    end: 22.0,
    framesDir: frameDirs.clip_01b,
    srcStart: Math.min(4.6, clipDurs.clip_01b),
    srcEnd: clipDurs.clip_01b,
    zoomStart: 1.0,
    zoomEnd: 1.10,
    focusX: 0.50,
    focusY: 0.45,
    easeMode: 'easeOutCubic',
  },
  {
    kind: 'clip',
    start: 22.0,
    end: 30.0,
    framesDir: frameDirs.clip_02,
    srcStart: 0.0,
    srcEnd: clipDurs.clip_02,
    zoomStart: 1.0,
    zoomEnd: 1.08,
    focusX: 0.50,
    focusY: 0.50,
    easeMode: 'easeOutCubic',
    flashIn: false,
  },
  {
    kind: 'clip',
    start: 30.0,
    end: 35.0,
    framesDir: frameDirs.clip_04,
    srcStart: 0.0,
    srcEnd: Math.min(9.6, clipDurs.clip_04),
    zoomStart: 1.0,
    zoomEnd: 1.07,
    focusX: 0.50,
    focusY: 0.48,
    easeMode: 'easeOutCubic',
  },
  {
    kind: 'clip',
    start: 35.0,
    end: 48.0,
    framesDir: frameDirs.clip_06a,
    srcStart: 0.0,
    srcEnd: clipDurs.clip_06a,
    zoomStart: 1.0,
    zoomEnd: 1.09,
    focusX: 0.50,
    focusY: 0.44,
    easeMode: 'easeOutCubic',
    flashIn: true,
    fadeOutDur: 0.35,
  },
  {
    kind: 'image',
    start: 48.0,
    end: 50.5,
    imagePath: gloryPng,
    zoomStart: 1.02,
    zoomEnd: 1.12,
    focusX: 0.50,
    focusY: 0.44,
    easeMode: 'easeOutCubic',
    fadeInDur: 0.35,
    fadeOutDur: 0.35,
    stampText: isEn ? 'One year later' : '一年后',
  },
  {
    kind: 'clip',
    start: 50.5,
    end: 55.0,
    framesDir: frameDirs.clip_08,
    srcStart: 0.0,
    srcEnd: clipDurs.clip_08,
    zoomStart: 1.0,
    zoomEnd: 1.10,
    focusX: 0.50,
    focusY: 0.46,
    easeMode: 'easeOutCubic',
    fadeInDur: 0.35,
  },
  {
    kind: 'endcard',
    start: 55.0,
    end: 58.0,
    framesDir: frameDirs.clip_08,
  },
];

// 严格逐字使用 docs/PROMO_EDIT_SCRIPTS_V124.md 字幕
const subtitlesLandscape = isEn ? [
  { start: 3.2,  end: 6.8,  text: '38. 612 appearances.\nOne last strike in stoppage time.', color: '#F4EFE4', fontSize: 40, coverBottom: false },
  { start: 6.8,  end: 9.9,  text: 'He closed his playing career with a winner.', color: '#C8F230', fontSize: 44, coverBottom: false },
  { start: 10.3, end: 16.9, text: 'The night he hung up his boots, his old mentor called:\n"Your hometown academy side is bottom of the seventh tier. No one will take them."', color: '#F4EFE4', fontSize: 32, coverBottom: true },
  { start: 17.2, end: 21.9, text: '"Come back and bring these kids back."', color: '#C8F230', fontSize: 44, coverBottom: true },
  { start: 22.3, end: 29.8, text: 'No billionaire backing—build your golden generation from the academy.', color: '#F4EFE4', fontSize: 38, coverBottom: false },
  { start: 30.2, end: 34.8, text: 'Outgunned on paper? Rewrite the playbook.', color: '#C8F230', fontSize: 44, coverBottom: false },
  { start: 35.2, end: 39.2, text: "This time, he doesn't score.", color: '#C8F230', fontSize: 48, coverBottom: true },
  { start: 39.2, end: 43.8, text: 'Slam a tactical card: the upside on one side, the price on the other.', color: '#F4EFE4', fontSize: 36, coverBottom: true },
  { start: 43.8, end: 47.9, text: 'You call it. They finish it.', color: '#C8F230', fontSize: 48, coverBottom: true },
  { start: 50.6, end: 54.9, text: 'He left this pitch as a player.\nHe conquered it as a boss.', color: '#F4EFE4', fontSize: 42, coverBottom: false },
  { start: 55.3, end: 57.8, text: 'ONE MORE MATCH', color: '#C8F230', fontSize: 46, coverBottom: false },
] : [
  { start: 3.2,  end: 6.8,  text: '38 岁，第 612 场。\n90+2 分钟，雨幕里轰进最后一脚。', color: '#F4EFE4', fontSize: 42, coverBottom: false },
  { start: 6.8,  end: 9.9,  text: '他用自己的绝杀，告别了球员时代。', color: '#C8F230', fontSize: 46, coverBottom: false },
  { start: 10.3, end: 16.9, text: '挂靴那晚，老恩师来电：\n"镇上那支你踢青训出来的草根队，七级联赛垫底，没人愿意接。"', color: '#F4EFE4', fontSize: 34, coverBottom: true },
  { start: 17.2, end: 21.9, text: '"回来带这群孩子打回来吧。"', color: '#C8F230', fontSize: 46, coverBottom: true },
  { start: 22.3, end: 29.8, text: '没有石油金主，那就亲手把青训小妖练成核心。', color: '#F4EFE4', fontSize: 42, coverBottom: false },
  { start: 30.2, end: 34.8, text: '纸面不如豪门？用对手看不懂的战术掀桌子。', color: '#C8F230', fontSize: 44, coverBottom: false },
  { start: 35.2, end: 39.2, text: '这一次，进球的不是他。', color: '#C8F230', fontSize: 50, coverBottom: true },
  { start: 39.2, end: 43.8, text: '场边拍牌——收益写在正面，代价写在背面。', color: '#F4EFE4', fontSize: 42, coverBottom: true },
  { start: 43.8, end: 47.9, text: '决定由你下，球由他们进。', color: '#C8F230', fontSize: 48, coverBottom: true },
  { start: 50.6, end: 54.9, text: '当年他脱下球衣离开的地方，\n如今以主帅的身份赢了回来。', color: '#F4EFE4', fontSize: 44, coverBottom: false },
  { start: 55.3, end: 57.8, text: '《再开一局》', color: '#C8F230', fontSize: 48, coverBottom: false },
];

const subtitlesVertical = isEn ? [
  { start: 3.2,  end: 6.8,  text: '38. 612 appearances.\nOne last strike in stoppage time.', color: '#F4EFE4', fontSize: 34, coverBottom: false },
  { start: 6.8,  end: 9.9,  text: 'He closed his playing career\nwith a winner.', color: '#C8F230', fontSize: 38, coverBottom: false },
  { start: 10.3, end: 16.9, text: 'His old mentor called:\n"Your hometown side is bottom\nof the 7th tier. No one will take them."', color: '#F4EFE4', fontSize: 28, coverBottom: true },
  { start: 17.2, end: 21.9, text: '"Come back and bring\nthese kids back."', color: '#C8F230', fontSize: 38, coverBottom: true },
  { start: 22.3, end: 29.8, text: 'No billionaire backing—\nbuild your golden generation\nfrom the academy.', color: '#F4EFE4', fontSize: 34, coverBottom: false },
  { start: 30.2, end: 34.8, text: 'Outgunned on paper?\nRewrite the playbook.', color: '#C8F230', fontSize: 38, coverBottom: false },
  { start: 35.2, end: 39.2, text: "This time,\nhe doesn't score.", color: '#C8F230', fontSize: 44, coverBottom: true },
  { start: 39.2, end: 43.8, text: 'Slam a tactical card:\nupside on one side,\nprice on the other.', color: '#F4EFE4', fontSize: 34, coverBottom: true },
  { start: 43.8, end: 47.9, text: 'You call it.\nThey finish it.', color: '#C8F230', fontSize: 44, coverBottom: true },
  { start: 50.6, end: 54.9, text: 'He left this pitch as a player.\nHe conquered it as a boss.', color: '#F4EFE4', fontSize: 36, coverBottom: false },
  { start: 55.3, end: 57.8, text: 'ONE MORE MATCH', color: '#C8F230', fontSize: 42, coverBottom: false },
] : [
  { start: 3.2,  end: 6.8,  text: '38 岁，第 612 场。\n90+2 分钟，雨幕里轰进最后一脚。', color: '#F4EFE4', fontSize: 36, coverBottom: false },
  { start: 6.8,  end: 9.9,  text: '他用自己的绝杀，\n告别了球员时代。', color: '#C8F230', fontSize: 42, coverBottom: false },
  { start: 10.3, end: 16.9, text: '挂靴那晚，老恩师来电：\n"镇上那支你踢青训出来的草根队，\n七级联赛垫底，没人愿意接。"', color: '#F4EFE4', fontSize: 30, coverBottom: true },
  { start: 17.2, end: 21.9, text: '"回来带这群孩子\n打回来吧。"', color: '#C8F230', fontSize: 42, coverBottom: true },
  { start: 22.3, end: 29.8, text: '没有石油金主，\n那就亲手把青训小妖练成核心。', color: '#F4EFE4', fontSize: 38, coverBottom: false },
  { start: 30.2, end: 34.8, text: '纸面不如豪门？\n用对手看不懂的战术掀桌子。', color: '#C8F230', fontSize: 38, coverBottom: false },
  { start: 35.2, end: 39.2, text: '这一次，\n进球的不是他。', color: '#C8F230', fontSize: 46, coverBottom: true },
  { start: 39.2, end: 43.8, text: '场边拍牌——\n收益写在正面，代价写在背面。', color: '#F4EFE4', fontSize: 38, coverBottom: true },
  { start: 43.8, end: 47.9, text: '决定由你下，\n球由他们进。', color: '#C8F230', fontSize: 44, coverBottom: true },
  { start: 50.6, end: 54.9, text: '当年他脱下球衣离开的地方，\n如今以主帅的身份赢了回来。', color: '#F4EFE4', fontSize: 38, coverBottom: false },
  { start: 55.3, end: 57.8, text: '《再开一局》', color: '#C8F230', fontSize: 44, coverBottom: false },
];

const bgmTracks = [
  {
    path: path.join(bgmDir, 'nostalgic_rock_ballad.m4a'),
    offsetSec: 2.0,
    start: 2.6,
    end: 35.4,
    fadeIn: 1.6,
    fadeOut: 1.2,
    gain: 0.72,
  },
  {
    path: path.join(bgmDir, 'matchday_climax.m4a'),
    offsetSec: 12.0,
    start: 34.6,
    end: 48.6,
    fadeIn: 0.6,
    fadeOut: 1.0,
    gain: 0.86,
  },
  {
    path: path.join(bgmDir, 'trophy_lift_anthem.m4a'),
    offsetSec: 8.0,
    start: 47.8,
    end: 58.0,
    fadeIn: 0.8,
    fadeOut: 1.5,
    gain: 0.84,
  },
];

const sfxCues = [
  { t: 35.0, type: 'drop' },
  { t: 38.8, type: 'card' },
  { t: 44.5, type: 'slam' },
  { t: 55.05, type: 'slam' },
];

const allTargets = [
  {
    key: '16x9',
    label: '16:9 横屏主版',
    width: 1280,
    height: 720,
    videoOnlyPath: path.join(TMP_DIR, 'v1_16x9_video.mov'),
    finalMovPath: path.join(OUT_DIR, `promo_v1_16x9_${LOCALE}.mov`),
    previewDir: PREVIEW_16X9,
    previewTimes: [3.0, 19.0, 41.0, 52.0, 56.5],
    subtitles: subtitlesLandscape,
  },
  {
    key: '9x16',
    label: '9:16 竖屏版',
    width: 720,
    height: 1280,
    videoOnlyPath: path.join(TMP_DIR, 'v1_9x16_video.mov'),
    finalMovPath: path.join(OUT_DIR, `promo_v1_9x16_${LOCALE}.mov`),
    previewDir: PREVIEW_9X16,
    previewTimes: [3.0, 19.0, 41.0, 52.0, 56.5],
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
    verticalHookTop: isEn ? 'AFTER THE SHIRT' : '脱下球衣之后',
    verticalHookSub: isEn ? 'A FOOTBALL ROGUELITE' : '从草根七级到王者归来',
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
console.log('\n=== V1 主 Trailer 导出完成 ===');
console.log(JSON.stringify({ locale: LOCALE, outputs: results }, null, 2));
