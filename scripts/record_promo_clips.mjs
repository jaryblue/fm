#!/usr/bin/env node
/**
 * 《再开一局》宣传素材全自动统一录屏管线（100% 同源画幅与状态）
 *
 * 特点：
 *  1. 统一 1280×720 (HiDPI 2x) Playwright 原生 recordVideo 录屏，告别低帧率截图拼帧与手操尺寸不一致。
 *  2. 复用 Playwright 内置 ffmpeg 提取 616×346 (Steam 商店页最佳满宽) @ 15fps 帧序列。
 *  3. 纯 Node (zlib + gifenc) 毫秒级解码并逐帧量化 256 色调色板，彻底消除跨场景偏色，无需二次启浏览器。
 *  4. 同时保留 1280×720 原片 (.webm；若本机装有系统 ffmpeg 则同步导出 H.264 .mp4) 供剪映/PR 混剪。
 *  5. 不修改任何游戏源码，不触发 build/deploy。
 *
 * 用法：
 *   /usr/local/bin/node scripts/record_promo_clips.mjs
 *   /usr/local/bin/node scripts/record_promo_clips.mjs --locale=en   # 切换英文版重录同套素材
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { GIFEncoder, quantize, applyPalette } = require('gifenc');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

// ============================================================
// 参数配置（统一规范，确保所有片段剪在一起零割裂）
// ============================================================
const VIDEO_W = 1280;
const VIDEO_H = 720;
const GIF_W = 616;     // Steam 商店页“关于这款游戏”满宽标准
const GIF_H = 346;     // 16:9 等比
const GIF_FPS = 15;    // 宣传级流畅帧率（原脚本仅 6.25fps）
const GIF_DELAY_MS = Math.round(1000 / GIF_FPS);

const localeArg = process.argv.find((a) => a.startsWith('--locale='));
const LOCALE = localeArg ? localeArg.split('=')[1] : 'zh-CN';

const RUN_ID = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const OUT_DIR = path.join(ROOT, 'shots', 'promo', `${RUN_ID}_${LOCALE}`);
const RAW_DIR = path.join(OUT_DIR, 'raw_video');
const TMP_DIR = path.join(OUT_DIR, '_tmp_frames');
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

// ============================================================
// 工具定位：Playwright / Headless Chromium / FFmpeg
// ============================================================
function loadPlaywright() {
  try {
    return require('playwright');
  } catch {
    for (const p of [
      '/tmp/pw/node_modules/playwright',
      '/Users/jary/.npm/_npx/e41f203b7505f1fb/node_modules/playwright',
    ]) {
      if (fs.existsSync(p)) return require(p);
    }
    throw new Error('Playwright not found');
  }
}

function findHeadlessShell() {
  if (process.env.CHROMIUM_PATH && fs.existsSync(process.env.CHROMIUM_PATH)) return process.env.CHROMIUM_PATH;
  const cacheDir = path.join(process.env.HOME || '', 'Library/Caches/ms-playwright');
  if (fs.existsSync(cacheDir)) {
    for (const d of fs.readdirSync(cacheDir)) {
      if (d.startsWith('chromium_headless_shell')) {
        const c = path.join(cacheDir, d, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell');
        if (fs.existsSync(c)) return c;
      }
    }
  }
  return undefined;
}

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
  return null;
}

function findSystemFfmpeg() {
  for (const bin of ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', 'ffmpeg']) {
    const r = spawnSync(bin, ['-version'], { stdio: 'ignore' });
    if (r.status === 0) return bin;
  }
  return null;
}

// ============================================================
// 纯 Node 高速 PNG 解码器（支持 8-bit RGB/RGBA + 全部 5 种滤波）
// ============================================================
function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePngToRgba(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error(`Not a PNG: ${filePath}`);
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks = [];

  let offset = 8;
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    if (type === 'IHDR') {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
    } else if (type === 'IDAT') {
      idatChunks.push(buf.subarray(dataStart, dataStart + len));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataStart + len + 4;
  }

  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`Unsupported PNG format (bitDepth=${bitDepth}, colorType=${colorType})`);
  }

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const inflated = zlib.inflateSync(Buffer.concat(idatChunks));
  const raw = new Uint8Array(height * stride);

  for (let y = 0; y < height; y++) {
    const filter = inflated[y * (stride + 1)];
    const srcRow = y * (stride + 1) + 1;
    const dstRow = y * stride;
    const prevRow = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const val = inflated[srcRow + x];
      const a = x >= bpp ? raw[dstRow + x - bpp] : 0;
      const b = y > 0 ? raw[prevRow + x] : 0;
      const c = (x >= bpp && y > 0) ? raw[prevRow + x - bpp] : 0;
      let recon = val;
      if (filter === 1) recon = (val + a) & 0xff;
      else if (filter === 2) recon = (val + b) & 0xff;
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) recon = (val + paethPredictor(a, b, c)) & 0xff;
      raw[dstRow + x] = recon;
    }
  }

  if (bpp === 4) return { width, height, rgba: raw };
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0, j = 0; i < raw.length; i += 3, j += 4) {
    rgba[j] = raw[i];
    rgba[j + 1] = raw[i + 1];
    rgba[j + 2] = raw[i + 2];
    rgba[j + 3] = 255;
  }
  return { width, height, rgba };
}

const { chromium } = loadPlaywright();
const execPath = findHeadlessShell();
const pwFfmpeg = findPlaywrightFfmpeg();
const sysFfmpeg = findSystemFfmpeg();
const decoderFfmpeg = sysFfmpeg || pwFfmpeg;

if (!decoderFfmpeg) {
  throw new Error('未找到 ffmpeg（Playwright 内置或系统均不可用）');
}

// ============================================================
// 静态资源拦截（零端口冲突、毫秒级加载本地 apps/steam）
// ============================================================
async function attachLocalRoutes(page) {
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.jpg': 'image/jpeg',
    '.m4a': 'audio/mp4',
    '.css': 'text/css; charset=utf-8',
  };
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith('http://fm.test/') || url.startsWith('http://localhost/')) {
      const rel = url.replace(/^https?:\/\/[^/]+\//, '').split('?')[0];
      const file = path.join(ROOT, 'apps', 'steam', rel || 'index.html');
      if (fs.existsSync(file) && fs.statSync(file).isFile()) {
        const ext = path.extname(file).toLowerCase();
        return route.fulfill({ path: file, contentType: types[ext] || 'application/octet-stream' });
      }
    }
    return route.continue().catch(() => route.abort());
  });
}

// ============================================================
// 带“演出节奏感”的交互原语（平滑移动 + Hover 展示 + 动作留白）
// ============================================================
async function smoothClick(page, x, y, { hoverMs = 260, afterMs = 450, steps = 10 } = {}) {
  await page.mouse.move(x, y, { steps });
  if (hoverMs > 0) await page.waitForTimeout(hoverMs);
  await page.mouse.click(x, y);
  if (afterMs > 0) await page.waitForTimeout(afterMs);
}

// ============================================================
// 视频 → Steam 616×346 @ 15fps 宣传级 GIF（纯 Node 逐帧独立调色板）
// ============================================================
function encodeClipToGif(webmPath, clipName, { trimStartSec = 0, durationSec = 6 } = {}) {
  const frameDir = path.join(TMP_DIR, clipName);
  fs.mkdirSync(frameDir, { recursive: true });

  const args = [
    '-y',
    '-ss', String(trimStartSec),
    '-i', webmPath,
    '-t', String(durationSec),
    '-vf', `scale=${GIF_W}:${GIF_H}`,
    '-r', String(GIF_FPS),
    path.join(frameDir, 'f_%04d.png'),
  ];
  execFileSync(decoderFfmpeg, args, { stdio: 'pipe' });

  const pngFiles = fs.readdirSync(frameDir)
    .filter((f) => f.endsWith('.png'))
    .sort()
    .map((f) => path.join(frameDir, f));

  if (pngFiles.length === 0) {
    throw new Error(`${clipName}: 未提取到有效帧（可能视频时长短于 trimStartSec）`);
  }

  const gif = GIFEncoder();
  for (let i = 0; i < pngFiles.length; i++) {
    const { width, height, rgba } = decodePngToRgba(pngFiles[i]);
    const palette = quantize(rgba, 256);
    const index = applyPalette(rgba, palette);
    gif.writeFrame(index, width, height, {
      palette,
      delay: GIF_DELAY_MS,
      repeat: 0,
      first: i === 0,
    });
  }
  gif.finish();

  const gifPath = path.join(OUT_DIR, `${clipName}.gif`);
  fs.writeFileSync(gifPath, Buffer.from(gif.bytes()));

  // 若本机有系统 ffmpeg，顺手把裁切好的 720p 片段转出 H.264 MP4（直接进剪映/PR）
  let mp4Path = null;
  if (sysFfmpeg) {
    mp4Path = path.join(OUT_DIR, `${clipName}_720p.mp4`);
    execFileSync(sysFfmpeg, [
      '-y',
      '-ss', String(trimStartSec),
      '-i', webmPath,
      '-t', String(durationSec),
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-crf', '18',
      mp4Path,
    ], { stdio: 'pipe' });
  }

  fs.rmSync(frameDir, { recursive: true, force: true });

  return {
    clipName,
    gifPath,
    mp4Path,
    frames: pngFiles.length,
    durationSec: Number((pngFiles.length / GIF_FPS).toFixed(2)),
    gifSizeKB: Number((fs.statSync(gifPath).size / 1024).toFixed(1)),
  };
}

// ============================================================
// 主录制流程：单浏览器、同存档状态、分段打点录出宣传片段
// ============================================================
console.log('=== 《再开一局》宣传素材统一高清录屏 ===');
console.log(`画幅: ${VIDEO_W}×${VIDEO_H} (HiDPI 2x) → Steam GIF ${GIF_W}×${GIF_H} @ ${GIF_FPS}fps`);
console.log(`语种: ${LOCALE}`);
console.log(`输出: ${OUT_DIR}`);
console.log(`转码器: ${sysFfmpeg ? '系统 ffmpeg + 纯 Node gifenc (WebM + MP4 + GIF)' : 'Playwright 内置 ffmpeg + 纯 Node gifenc (WebM + 宣传级 GIF)'}`);

const browser = await chromium.launch({
  ...(execPath ? { executablePath: execPath } : {}),
  headless: true,
  args: ['--single-process', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
});

const context = await browser.newContext({
  locale: LOCALE,
  viewport: { width: VIDEO_W, height: VIDEO_H },
  deviceScaleFactor: 2,
  recordVideo: {
    dir: RAW_DIR,
    size: { width: VIDEO_W, height: VIDEO_H },
  },
});

const page = await context.newPage();
await attachLocalRoutes(page);

async function disableTutorial(p) {
  await p.evaluate(() => {
    const t = window.__FM_TEST__;
    if (!t) return;
    const st = t.getState?.();
    if (st && typeof st === 'object') {
      st.tutorialDone = { ...(st.tutorialDone || {}), skippedAll: true };
    }
  }).catch(() => {});
}

const t0 = Date.now();
const sec = () => Number(((Date.now() - t0) / 1000).toFixed(2));
const marks = {};

await page.goto('http://fm.test/?e2e=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => typeof window.__FM_TEST__ !== 'undefined', null, { timeout: 15000 });
await page.evaluate((loc) => window.__FM_TEST__?.setLocale?.(loc), LOCALE);
await disableTutorial(page);
await page.waitForTimeout(900);

// 跳过开场加载进入标题页
await smoothClick(page, 640, 360, { hoverMs: 0, afterMs: 900 });

// 进入赛季
await smoothClick(page, 815, 368, { hoverMs: 300, afterMs: 700 });
const stillOnTitle = await page.evaluate(() => window.__FM_TEST__?.getRoute?.() === 'title').catch(() => false);
if (stillOnTitle) {
  await smoothClick(page, 380, 464, { hoverMs: 200, afterMs: 800 });
  await smoothClick(page, 1177, 50, { hoverMs: 200, afterMs: 800 });
  await smoothClick(page, 1116, 672, { hoverMs: 200, afterMs: 600 });
  await smoothClick(page, 1116, 672, { hoverMs: 200, afterMs: 800 });
}

// 新赛季建档后立即关闭全部新手引导，确保录屏零引导弹窗
await disableTutorial(page);
await page.keyboard.press('Escape');
await smoothClick(page, 790, 569, { hoverMs: 150, afterMs: 350 });
await disableTutorial(page);
await page.waitForTimeout(250);

// ---------- 片段 1：3 秒成军 · 选秀开包 5 选 3 ----------
marks.clip1_start = sec();
console.log(`  [CLIP 1] 选秀开包开始 @ ${marks.clip1_start}s`);
for (let pack = 0; pack < 3; pack++) {
  await smoothClick(page, 640, 550, { hoverMs: 220, afterMs: 750 });
  await smoothClick(page, 1170, 149, { hoverMs: 180, afterMs: 300 });
  await smoothClick(page, 640, 573, { hoverMs: 200, afterMs: 500 });
}
marks.clip1_end = sec();
console.log(`  [CLIP 1] 选秀开包结束 @ ${marks.clip1_end}s`);

// 夏窗补齐青训开赛
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
await smoothClick(page, 734, 466, { hoverMs: 250, afterMs: 800 });
await smoothClick(page, 640, 500, { hoverMs: 150, afterMs: 400 });
await disableTutorial(page);

// ---------- 片段 2：赛前博弈 · 更衣室侦察黑板 + 拆机密档案袋 ----------
marks.clip2_start = sec();
console.log(`  [CLIP 2] 侦察黑板开始 @ ${marks.clip2_start}s`);
await smoothClick(page, 266, 676, { hoverMs: 300, afterMs: 950 });
await smoothClick(page, 450, 156, { hoverMs: 350, afterMs: 1200 });
await smoothClick(page, 1030, 236, { hoverMs: 350, afterMs: 900 });
marks.clip2_end = sec();
console.log(`  [CLIP 2] 侦察黑板结束 @ ${marks.clip2_end}s`);
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

// ---------- 片段 3：核心动词 · 比赛日 10Hz 模拟 + 拍板出牌 ----------
// 先点进比赛并跳过开场空场飞入，直接从 2D 实时踢球开剪
await smoothClick(page, 586, 466, { hoverMs: 250, afterMs: 1400 });
await smoothClick(page, 640, 360, { hoverMs: 100, afterMs: 900 });
await disableTutorial(page);
marks.clip3_start = sec();
console.log(`  [CLIP 3] 比赛日拍板开始 @ ${marks.clip3_start}s`);
await page.waitForTimeout(1800);
await smoothClick(page, 668, 644, { hoverMs: 450, afterMs: 2200 });
marks.clip3_end = sec();
console.log(`  [CLIP 3] 比赛日拍板结束 @ ${marks.clip3_end}s`);

// 快速完赛 → 赛后荣誉台 & 三选一奖励
await smoothClick(page, 1195, 30, { hoverMs: 150, afterMs: 1300 });
await smoothClick(page, 774, 575, { hoverMs: 150, afterMs: 650 });
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
await smoothClick(page, 774, 575, { hoverMs: 150, afterMs: 500 });
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
await disableTutorial(page);

// ---------- 片段 4：赛后荣誉台 + 一步到位三选一 ----------
marks.clip4_start = sec();
console.log(`  [CLIP 4] 赛后结算与三选一开始 @ ${marks.clip4_start}s`);
await page.waitForTimeout(1000);
await smoothClick(page, 1056, 668, { hoverMs: 300, afterMs: 800 });
await smoothClick(page, 1152, 114, { hoverMs: 250, afterMs: 750 });
await smoothClick(page, 250, 420, { hoverMs: 350, afterMs: 900 });
marks.clip4_end = sec();
console.log(`  [CLIP 4] 赛后结算与三选一结束 @ ${marks.clip4_end}s`);

// 关闭录制浏览器以彻底落盘完整 .webm
const videoHandle = page.video();
await page.close();
const rawWebmPath = await videoHandle.path();
await context.close();
await browser.close();

const masterWebm = path.join(OUT_DIR, `master_720p_${LOCALE}.webm`);
fs.copyFileSync(rawWebmPath, masterWebm);
console.log(`\n主母带已落盘: ${masterWebm} (${(fs.statSync(masterWebm).size / 1024).toFixed(0)} KB)`);

const clipSpecs = [
  {
    name: 'promo_01_draft_pack',
    title: '3秒成军 · 选秀开包 5选3',
    start: marks.clip1_start,
    dur: Math.min(6.0, Math.max(3.5, marks.clip1_end - marks.clip1_start)),
  },
  {
    name: 'promo_02_scout_board',
    title: '赛前博弈 · 侦察黑板拆机密档案袋',
    start: marks.clip2_start,
    dur: Math.min(5.5, Math.max(3.0, marks.clip2_end - marks.clip2_start)),
  },
  {
    name: 'promo_03_match_play_card',
    title: '核心动词 · 10Hz 实时比赛 + 场边拍板出牌',
    start: marks.clip3_start,
    dur: Math.min(6.0, Math.max(3.5, marks.clip3_end - marks.clip3_start)),
  },
  {
    name: 'promo_04_postmatch_reward',
    title: '赛后荣誉台 + 肉鸽三选一',
    start: marks.clip4_start,
    dur: Math.min(5.5, Math.max(3.0, marks.clip4_end - marks.clip4_start)),
  },
];

const outputs = [];
for (const spec of clipSpecs) {
  const tEnc = Date.now();
  console.log(`\n正在压制宣传级 GIF: ${spec.name} (${spec.start.toFixed(1)}s, 时长 ${spec.dur.toFixed(1)}s)...`);
  const res = encodeClipToGif(masterWebm, spec.name, {
    trimStartSec: spec.start,
    durationSec: spec.dur,
  });
  outputs.push({ ...spec, ...res });
  console.log(`  ✅ ${spec.name}.gif — ${GIF_W}×${GIF_H}, ${res.frames} 帧, ${res.durationSec}s, ${res.gifSizeKB} KB (耗时 ${((Date.now() - tEnc) / 1000).toFixed(1)}s)`);
}

fs.rmSync(TMP_DIR, { recursive: true, force: true });

const manifestPath = path.join(OUT_DIR, 'manifest.json');
fs.writeFileSync(manifestPath, JSON.stringify({
  runId: RUN_ID,
  locale: LOCALE,
  videoSize: `${VIDEO_W}x${VIDEO_H}`,
  gifSize: `${GIF_W}x${GIF_H}`,
  gifFps: GIF_FPS,
  masterWebm,
  marks,
  clips: outputs,
}, null, 2));

console.log('\n=== 全部完成 ===');
console.log(`产物目录: ${OUT_DIR}`);
console.log(`索引文件: ${manifestPath}`);
