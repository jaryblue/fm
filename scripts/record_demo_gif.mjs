#!/usr/bin/env node
/**
 * FM-League 操作演示 GIF 录制脚本
 *
 * 用途：复用 e2e 的点击路径，在关键操作处密集连拍，拼成 GIF 动图。
 * 与原 e2e 的区别：
 *   - 原 e2e 是验证流程通不通（每步一张，够取证即可）
 *   - 本脚本是演示"怎么玩"（关键操作前后连拍，拼成连续画面）
 *
 * 产物：shots/gif/demo_<timestamp>.gif + 同名的 PNG 序列目录 + manifest.json
 *
 * 用法：npm run record:gif
 * 注意：本脚本不改原 e2e、不改任何源码、不 commit、不发版。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { GIFEncoder, quantize, applyPalette } = require('gifenc');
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
const { chromium } = loadPlaywright();

// 复用 e2e 的浏览器定位逻辑：优先用已缓存的 headless shell，避免版本不匹配
function findHeadlessShell() {
  if (process.env.CHROMIUM_PATH && fs.existsSync(process.env.CHROMIUM_PATH)) return process.env.CHROMIUM_PATH;
  const cacheDir = path.join(process.env.HOME || '', 'Library/Caches/ms-playwright');
  if (fs.existsSync(cacheDir)) {
    for (const d of fs.readdirSync(cacheDir)) {
      if (d.startsWith('chromium_headless_shell')) {
        const candidate = path.join(cacheDir, d, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell');
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }
  return undefined;
}
const execPath = findHeadlessShell();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const OUT_DIR = path.join(ROOT, 'shots', 'gif');
const RUN_ID = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const FRAME_DIR = path.join(OUT_DIR, `frames_${RUN_ID}`);
fs.mkdirSync(FRAME_DIR, { recursive: true });

// GIF 参数
const GIF_W = 480;          // 缩放宽度（1280→480，GIF 体积与内存可控）
const GIF_H = 270;          // 等比高度
const FRAME_DELAY_MS = 160; // 每帧间隔（GIF 播放速度）
const BURST_INTERVAL = 150; // 连拍时两次截图间隔
const FRAME_STRIDE = 2;     // 抽帧：每 2 帧取 1（122→61 帧，内存降到 1/4）

// ============================================================
// 浏览器启动（与 e2e 完全相同的配置）
// ============================================================
const browser = await chromium.launch({
  ...(execPath ? { executablePath: execPath } : {}),
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 1,
});
const page = await context.newPage();

// 拦截静态资源：走本地文件（与 e2e 一致）
await page.route('**/*', async (route) => {
  const url = route.request().url();
  if (url.startsWith('http://fm.test/') || url.startsWith('http://localhost/')) {
    const rel = url.replace(/^https?:\/\/[^/]+\//, '').split('?')[0];
    const file = path.join(ROOT, 'apps', 'steam', rel || 'index.html');
    if (fs.existsSync(file)) {
      const ext = path.extname(file).toLowerCase();
      const types = {
        '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json',
        '.png': 'image/png', '.webp': 'image/webp', '.m4a': 'audio/mp4', '.css': 'text/css',
      };
      return route.fulfill({ path: file, contentType: types[ext] || 'application/octet-stream' });
    }
  }
  return route.continue().catch(() => route.abort());
});

// ============================================================
// 录制原语
// ============================================================
let frameIndex = 0;
const frames = [];
const timeline = [];

/** 截一帧并登记时间轴 */
async function snap(label) {
  const name = `${String(frameIndex).padStart(4, '0')}_${label.replace(/[^\w\u4e00-\u9fa5]/g, '_')}.png`;
  const file = path.join(FRAME_DIR, name);
  await page.screenshot({ path: file });
  frames.push({ file, label, at: Date.now() });
  frameIndex++;
}

/** 连拍 N 帧，每帧间隔 BURST_INTERVAL */
async function burst(label, count = 4) {
  for (let i = 0; i < count; i++) {
    await snap(`${label}_${i + 1}`);
    if (i < count - 1) await page.waitForTimeout(BURST_INTERVAL);
  }
}

/** 点击画布坐标 + 等待 + 可选连拍 */
async function click(x, y, waitMs = 180, label = null) {
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
  if (label) await burst(label, 3);
  await page.waitForTimeout(waitMs);
}

/** 登记关键操作到时间轴 */
function mark(label, detail = '') {
  timeline.push({ frame: frameIndex, label, detail, at: Date.now() });
  console.log(`  [MARK] ${label}${detail ? ` (${detail})` : ''}`);
}

// ============================================================
// 录制流程（复用 e2e 路径，关键操作密集连拍）
// ============================================================
console.log('=== FM-League 操作演示 GIF 录制 ===');
console.log(`输出目录: ${OUT_DIR}`);

await page.goto('http://fm.test/?e2e=1', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(600);

if (await page.locator('#codeGate').isVisible().catch(() => false)) {
  await page.fill('#codeInput', 'E2ETEST1');
  await page.click('#codeSubmit');
  await page.waitForTimeout(1200);
}
await page.waitForTimeout(600);

mark('片头 · 标题页');
await burst('title', 4);

// 进入赛季
await click(815, 368, 600, 'enter_season');
mark('继续赛季');
const stillOnTitle = await page.evaluate(() => window.__FM_TEST__?.getRoute?.() === 'title').catch(() => false);
if (stillOnTitle) {
  await click(380, 464, 800);
  await click(1177, 50, 800);
  await click(1116, 672, 600);
  await click(1116, 672, 800);
}

await page.keyboard.press('Escape');
await click(790, 569, 250);

// 3 包选秀
for (let pack = 0; pack < 3; pack++) {
  await click(640, 550, 750, `open_pack_${pack + 1}`);
  await click(1170, 149, 250, `auto_pick_${pack + 1}`);
  await click(640, 573, 450, `sign_${pack + 1}`);
}
mark('选秀完成 · 签入 3 人');

// 夏窗补齐青训
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
await click(734, 466, 750, 'portal_fill_youth');
mark('夏窗 · 补齐青训并开赛');
await click(640, 500, 350);
await burst('portal_ready', 3);

// 侦察黑板
await click(266, 676, 950, 'open_scout_board');
mark('更衣室 · 战术推演黑板');
await click(450, 156, 1300, 'scout_gk');
await click(1030, 236, 400, 'open_envelope');
mark('侦察弱点 · 拆机密档案袋');
await page.keyboard.press('Escape');
await page.waitForTimeout(250);

// 基建视角
await click(48, 462, 350, 'infra_view');
await page.keyboard.press('Escape');
await page.waitForTimeout(200);

// 战术室
await click(48, 262, 350, 'tactics_nav');
await page.keyboard.press('Escape');
await page.waitForTimeout(150);
mark('战术室');

// 星盘
await click(48, 402, 350, 'meta_nav');
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
await click(48, 122, 700, 'portal_back');

// 比赛日（最关键的演示段）
mark('比赛日 · 飞越入场');
await click(586, 466, 1550, 'start_match');
await click(640, 360, 700, 'skip_intro');

// 比赛进行中多拍几帧，展示 10Hz 模拟
mark('实时比赛 · 10Hz 模拟');
for (let i = 0; i < 5; i++) {
  await burst(`match_live_${i + 1}`, 2);
  await page.waitForTimeout(200);
}

// 出牌（核心动词）
mark('拍板出牌 · 核心动词');
await click(668, 644, 400, 'play_card');
await burst('card_effect', 6);
await page.waitForTimeout(300);

// 快速完赛
mark('快速完赛');
await click(1195, 30, 1400, 'fast_finish');
await click(774, 575, 650, 'open_recap');
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
await click(774, 575, 500, 'recap_again');
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
mark('赛后复盘');
await burst('recap', 4);

// 奖励三选一
await click(1056, 668, 650, 'claim_reward');
mark('赛后奖励 · 三选一');
await click(1152, 114, 550, 'flip_all');
await burst('three_cards', 4);
await click(250, 420, 500, 'pick_card');
await burst('claimed', 3);

// 联赛演播室
await click(640, 515, 600);
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await click(48, 192, 950, 'league_nav');
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
mark('联赛演播室 · 7 级世界');
await burst('league', 4);

console.log(`录制完成: ${frames.length} 帧`);

// ============================================================
// GIF 编码（复用同一个浏览器，避免 --single-process 下开两个进程内存爆掉）
// ============================================================
console.log('正在编码 GIF...');

// gifenc 用 Uint8ClampedArray RGBA；用 sharp 或 canvas 缩放在 node 侧不可用
// 这里用浏览器已截的原图，通过 page 内 canvas 缩放取像素（另一种方式：截屏时直接设 clip+scale）
// 简化方案：用 playwright 的 screenshot 缩放不可行，改为在浏览器里用 OffscreenCanvas 读 PNG buffer。
// 但 browser 已关闭——所以改用纯 node 解码 PNG：依赖 pngjs（若没有则提示）。
// 为保持依赖最小，这里调用系统已安装的 node 内置能力：通过 gifenc 直接写 RGBA，
// 需要 PNG 解码。用 playwright 自带的 pngjs? 不稳定。
// 最终方案：重新开一个轻量 page，把每张 PNG 用 <img> 画到 canvas，取 ImageData 写 GIF。
// 这样不用额外 npm 依赖。

const page2 = await context.newPage();

const gif = GIFEncoder();
let palette = null;
// 抽帧：用 FRAME_STRIDE 降采样，且每次只处理一帧、及时释放引用
const sampled = frames.filter((_, i) => i % FRAME_STRIDE === 0);
console.log(`抽帧后: ${frames.length} → ${sampled.length} 帧`);

for (let i = 0; i < sampled.length; i++) {
  const f = sampled[i];
  const dataUrl = `data:image/png;base64,${fs.readFileSync(f.file).toString('base64')}`;
  const rgba = await page2.evaluate(async ({ dataUrl, w, h }) => {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    return Array.from(ctx.getImageData(0, 0, w, h).data);
  }, { dataUrl, w: GIF_W, h: GIF_H });
  const pixels = Uint8ClampedArray.from(rgba);
  if (!palette) palette = quantize(pixels, 256);
  const index = applyPalette(pixels, palette);
  // gifenc 无 writeHeader：首帧的 writeFrame 自动写头，尺寸/循环参数都在这里
  gif.writeFrame(index, GIF_W, GIF_H, {
    palette,
    delay: FRAME_DELAY_MS,
    repeat: 0,
    first: i === 0,
  });
  if ((i + 1) % 20 === 0) console.log(`  编码 ${i + 1}/${sampled.length}`);
}
gif.finish();
await browser.close();

const gifPath = path.join(OUT_DIR, `demo_${RUN_ID}.gif`);
fs.writeFileSync(gifPath, Buffer.from(gif.bytes()));
const manifestPath = path.join(OUT_DIR, `demo_${RUN_ID}_manifest.json`);
fs.writeFileSync(manifestPath, JSON.stringify({
  runId: RUN_ID,
  frameCount: sampled.length,
  rawFrameCount: frames.length,
  frameStride: FRAME_STRIDE,
  gifPath,
  frameDir: FRAME_DIR,
  gifSize: GIF_W,
  gifHeight: GIF_H,
  frameDelayMs: FRAME_DELAY_MS,
  timeline,
}, null, 2));

console.log('\n=== 完成 ===');
console.log(`GIF: ${gifPath}`);
console.log(`帧目录: ${FRAME_DIR}`);
console.log(`时间轴: ${manifestPath}`);
console.log(`大小: ${(fs.statSync(gifPath).size / 1024).toFixed(1)} KB`);
