/**
 * 《再开一局》季末剧场版 & 编年史故事 13 张 16:9 场景图自动裁边与 WebP 压缩入库脚本
 * 读取项目根目录或 raw_sheets/ 下的 13 张原图，自动裁掉极细复古浅米色外框，
 * 统一输出 1280×720 WebP（80~180KB）至 apps/steam/assets/art/。
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const RAW_DIR = path.join(ROOT, 'raw_sheets');
const OUT_DIR = path.join(ROOT, 'apps/steam/assets/art');

fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const TARGET_NAMES = [
  'story_underdog_glory',
  'story_underdog',
  'story_revenge_glory',
  'story_revenge',
  'story_veteran_glory',
  'story_veteran',
  'story_wonderkid_glory',
  'story_wonderkid',
  'story_relegation',
  'story_academy',
  'story_poach',
  'story_tactician',
  'bg_manager_desk',
];

function findSource(name) {
  const suffixes = ['.webp.jpeg', '.webp.jpg', '.webp.png', '.jpeg', '.jpg', '.png', '.webp'];
  for (const dir of [ROOT, RAW_DIR]) {
    for (const prefix of ['', ' ']) {
      for (const ext of suffixes) {
        const p = path.join(dir, `${prefix}${name}${ext}`);
        if (fs.existsSync(p)) return p;
      }
    }
  }
  return null;
}

const resolved = TARGET_NAMES.map((name) => ({ name, src: findSource(name) }));
const missing = resolved.filter((x) => !x.src).map((x) => x.name);
if (missing.length > 0) {
  console.error('缺少原图:', missing.join(', '));
  process.exit(1);
}

let playwright;
for (const p of [
  path.join(ROOT, 'node_modules/playwright'),
  '/tmp/pw/node_modules/playwright',
]) {
  if (fs.existsSync(p)) {
    playwright = require(p);
    break;
  }
}
if (!playwright) playwright = require('playwright');

const browser = await playwright.chromium.launch({
  headless: true,
  args: ['--single-process', '--no-sandbox', '--disable-gpu'],
});
const page = await browser.newPage();

let totalBytes = 0;

for (const { name, src } of resolved) {
  const bufIn = fs.readFileSync(src);
  const isJpeg = bufIn[0] === 0xff && bufIn[1] === 0xd8;
  const isWebp = bufIn.slice(0, 4).toString('ascii') === 'RIFF';
  const mime = isJpeg ? 'image/jpeg' : isWebp ? 'image/webp' : 'image/png';
  const srcDataUrl = `data:${mime};base64,${bufIn.toString('base64')}`;

  const result = await page.evaluate(async ({ srcDataUrl }) => {
    const img = new Image();
    img.src = srcDataUrl;
    await img.decode();

    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    const c = document.createElement('canvas');
    c.width = nw;
    c.height = nh;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);

    const idata = ctx.getImageData(0, 0, nw, nh);
    const d = idata.data;

    // 检查四边外沿是否为浅米白/暖新闻纸装饰细边框（复古海报边）
    const isLightBorderPixel = (x, y) => {
      const p = (y * nw + x) * 4;
      return d[p] > 195 && d[p + 1] > 185 && d[p + 2] > 150;
    };

    const rowIsLightBorder = (y) => {
      let count = 0;
      let total = 0;
      for (let x = 20; x < nw - 20; x += 6) {
        total++;
        if (isLightBorderPixel(x, y)) count++;
      }
      return count / total > 0.75;
    };

    const colIsLightBorder = (x) => {
      let count = 0;
      let total = 0;
      for (let y = 20; y < nh - 20; y += 6) {
        total++;
        if (isLightBorderPixel(x, y)) count++;
      }
      return count / total > 0.75;
    };

    const hasOuterBorder =
      rowIsLightBorder(2) && rowIsLightBorder(nh - 3) && colIsLightBorder(2) && colIsLightBorder(nw - 3);

    let minX = 0, maxX = nw - 1, minY = 0, maxY = nh - 1;
    if (hasOuterBorder) {
      const maxTrimX = Math.floor(nw * 0.05);
      const maxTrimY = Math.floor(nh * 0.05);
      while (minX < maxTrimX && colIsLightBorder(minX)) minX++;
      while (maxX > nw - 1 - maxTrimX && colIsLightBorder(maxX)) maxX--;
      while (minY < maxTrimY && rowIsLightBorder(minY)) minY++;
      while (maxY > nh - 1 - maxTrimY && rowIsLightBorder(maxY)) maxY--;
      // 再向内微收 4px 去掉细黑描边，保证 100% 满幅无边框
      minX += 4;
      maxX -= 4;
      minY += 4;
      maxY -= 4;
    }

    const sw = maxX - minX + 1;
    const sh = maxY - minY + 1;

    // 16:9 cover 缩放至 1280×720
    const outW = 1280;
    const outH = 720;
    const targetRatio = outW / outH;
    const srcRatio = sw / sh;
    let cx = minX, cy = minY, cw = sw, ch = sh;
    if (srcRatio > targetRatio) {
      cw = sh * targetRatio;
      cx = minX + (sw - cw) / 2;
    } else {
      ch = sw / targetRatio;
      cy = minY + (sh - ch) / 2;
    }

    const outC = document.createElement('canvas');
    outC.width = outW;
    outC.height = outH;
    const octx = outC.getContext('2d');
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(c, cx, cy, cw, ch, 0, 0, outW, outH);

    // 质量 0.84，确保单张体积控制在 80~180KB
    let q = 0.84;
    let b64 = outC.toDataURL('image/webp', q).split(',')[1];
    while (b64.length * 0.75 > 180 * 1024 && q > 0.68) {
      q -= 0.04;
      b64 = outC.toDataURL('image/webp', q).split(',')[1];
    }

    return { b64, trimmed: hasOuterBorder, crop: `${Math.round(cw)}x${Math.round(ch)}`, q: q.toFixed(2) };
  }, { srcDataUrl });

  const outBuf = Buffer.from(result.b64, 'base64');
  const outPath = path.join(OUT_DIR, `${name}.webp`);
  fs.writeFileSync(outPath, outBuf);
  totalBytes += outBuf.length;
  console.log(
    `  ✓ ${name}.webp (${(outBuf.length / 1024).toFixed(1)} KB, q=${result.q}) | ${result.trimmed ? '已裁浅白边 ' + result.crop : '原图满幅'}`
  );

  // 如果原图在根目录，顺手归档到 raw_sheets/（并去掉前导空格）
  if (path.dirname(src) === ROOT) {
    const cleanName = `${name}.jpeg`;
    fs.renameSync(src, path.join(RAW_DIR, cleanName));
  }
}

await browser.close();
console.log(`\n完成处理 13/13 张季末剧场与编年史故事图 -> ${OUT_DIR}（总体积 ${(totalBytes / 1024 / 1024).toFixed(2)} MB）`);
