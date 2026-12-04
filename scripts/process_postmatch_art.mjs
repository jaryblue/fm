/**
 * 赛后 3 选 1 战利品 & 跨轮次记忆事件 · 14 张模切贴纸自动抠图压缩脚本
 * 读取项目根目录的 14 张 .jpeg 原图，自动探测四角底色做连通域抠图、抗锯齿羽化、
 * 紧裁居中、叠加 PITCH PRINT 柔和投影（确保暖纸卡面上的奶白贴纸边清晰跳出），
 * 输出 256×256 透明 WebP 到 apps/steam/assets/art/rewards/。
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const OUT_DIR = path.join(ROOT, 'apps/steam/assets/art/rewards');

fs.mkdirSync(OUT_DIR, { recursive: true });

const ASSET_KEYS = [
  // 5 张通用战利品贴纸
  'reward_funds_sponsor',
  'reward_scout_intel',
  'reward_role_convert',
  'reward_delayed_tag',
  'reward_medical_recovery',
  // 9 张记忆事件主题贴纸
  'event_credit_union',
  'event_fax_machine',
  'event_godfather_notebook',
  'event_hairdryer',
  'event_tv_studio',
  'event_black_shop_scout',
  'event_var_room',
  'event_bus_tactics',
  'event_floodlight_youth',
];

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

// 先检查现有 reward_stat_boost.webp 尺寸以保持严格一致
const refPath = path.join(OUT_DIR, 'reward_stat_boost.webp');
let targetSize = 256;
if (fs.existsSync(refPath)) {
  const refB64 = fs.readFileSync(refPath).toString('base64');
  const refMeta = await page.evaluate(async (url) => {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { w: img.naturalWidth, h: img.naturalHeight };
  }, `data:image/webp;base64,${refB64}`);
  targetSize = Math.max(refMeta.w, refMeta.h) || 256;
  console.log(`参考贴纸 reward_stat_boost.webp 尺寸: ${refMeta.w}x${refMeta.h} -> 目标输出: ${targetSize}x${targetSize}`);
}

async function processSticker(key) {
  const candidates = [`${key}.jpeg`, `${key}.jpg`, `${key}.png`, `${key}.webp`];
  let srcPath = null;
  for (const name of candidates) {
    const p = path.join(ROOT, name);
    if (fs.existsSync(p)) {
      srcPath = p;
      break;
    }
  }
  if (!srcPath) {
    console.error(`✗ 找不到原图: ${key}`);
    return false;
  }

  const ext = path.extname(srcPath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const b64 = fs.readFileSync(srcPath).toString('base64');

  const result = await page.evaluate(async ({ srcDataUrl, targetSize }) => {
    const img = new Image();
    img.src = srcDataUrl;
    await img.decode();

    // 在 512×512 工作分辨率上做精细连通域抠图，再高质量下采样至目标尺寸
    const workSize = 512;
    const c = document.createElement('canvas');
    c.width = workSize;
    c.height = workSize;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, workSize, workSize);

    const idata = ctx.getImageData(0, 0, workSize, workSize);
    const d = idata.data;
    const w = workSize;
    const h = workSize;

    // 采样四角均值作为背景基准色
    const samplePts = [
      [4, 4], [w - 5, 4], [4, h - 5], [w - 5, h - 5],
      [Math.floor(w / 2), 4], [4, Math.floor(h / 2)],
    ];
    let bgR = 0, bgG = 0, bgB = 0;
    for (const [sx, sy] of samplePts) {
      const idx = (sy * w + sx) * 4;
      bgR += d[idx];
      bgG += d[idx + 1];
      bgB += d[idx + 2];
    }
    bgR = Math.round(bgR / samplePts.length);
    bgG = Math.round(bgG / samplePts.length);
    bgB = Math.round(bgB / samplePts.length);

    const colorDist = (r, g, b) => {
      const dr = r - bgR;
      const dg = g - bgG;
      const db = b - bgB;
      return Math.sqrt(dr * dr + dg * dg + db * db);
    };

    // 连通域 Flood Fill 清除背景（贴纸均有完整奶白外框隔离主体，容差 46 足以清净 JPEG 暗底且绝不侵蚀主图）
    const visited = new Uint8Array(w * h);
    const q = new Int32Array(w * h);
    let head = 0;
    let tail = 0;
    const hardThresh = 46;

    const push = (x, y) => {
      const pos = y * w + x;
      if (visited[pos]) return;
      const p = pos * 4;
      if (colorDist(d[p], d[p + 1], d[p + 2]) <= hardThresh) {
        visited[pos] = 1;
        q[tail++] = pos;
      }
    };

    for (let x = 0; x < w; x++) {
      push(x, 0);
      push(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      push(0, y);
      push(w - 1, y);
    }

    while (head < tail) {
      const pos = q[head++];
      d[pos * 4 + 3] = 0;
      const x = pos % w;
      const y = (pos - x) / w;
      if (x > 0) push(x - 1, y);
      if (x + 1 < w) push(x + 1, y);
      if (y > 0) push(x, y - 1);
      if (y + 1 < h) push(x, y + 1);
    }

    // 边缘 2px 抗锯齿羽化，消除 JPEG 混合黑边
    const isBgEdge = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const pos = y * w + x;
        if (!visited[pos]) {
          if (visited[pos - 1] || visited[pos + 1] || visited[pos - w] || visited[pos + w]) {
            isBgEdge[pos] = 1;
          }
        }
      }
    }
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const pos = y * w + x;
        if (isBgEdge[pos]) {
          const p = pos * 4;
          const dist = colorDist(d[p], d[p + 1], d[p + 2]);
          if (dist < 110) {
            d[p + 3] = Math.round(Math.max(0, Math.min(255, ((dist - 36) / 74) * 255)));
          }
        }
      }
    }

    ctx.putImageData(idata, 0, 0);

    // 紧裁非透明主体边界
    let minX = w, minY = h, maxX = 0, maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > 28) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    const cw = Math.max(1, maxX - minX + 1);
    const ch = Math.max(1, maxY - minY + 1);

    // 保持原始纵横比，居中缩放至 targetSize×targetSize，留 10px 安全边距并叠加 PITCH PRINT 纸贴纸阴影
    const outC = document.createElement('canvas');
    outC.width = targetSize;
    outC.height = targetSize;
    const octx = outC.getContext('2d');
    const pad = Math.round(targetSize * 0.045);
    const avail = targetSize - pad * 2;
    const scale = Math.min(avail / cw, avail / ch);
    const dw = Math.round(cw * scale);
    const dh = Math.round(ch * scale);
    const dx = Math.round((targetSize - dw) / 2);
    const dy = Math.round((targetSize - dh) / 2);

    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.save();
    octx.shadowColor = 'rgba(22, 26, 24, 0.42)';
    octx.shadowBlur = 4;
    octx.shadowOffsetX = 2;
    octx.shadowOffsetY = 3;
    octx.drawImage(c, minX, minY, cw, ch, dx, dy, dw, dh);
    octx.restore();

    return {
      b64: outC.toDataURL('image/webp', 0.90).split(',')[1],
      bg: `rgb(${bgR},${bgG},${bgB})`,
      crop: `${cw}x${ch}`,
      orig: `${img.naturalWidth}x${img.naturalHeight}`,
    };
  }, { srcDataUrl: `data:${mime};base64,${b64}`, targetSize });

  const buf = Buffer.from(result.b64, 'base64');
  const outPath = path.join(OUT_DIR, `${key}.webp`);
  fs.writeFileSync(outPath, buf);
  console.log(`✓ ${key}.webp (${Math.round(buf.length / 1024)} KB) | 原图 ${result.orig} | 底色 ${result.bg} | 裁剪 ${result.crop}`);
  return true;
}

let okCount = 0;
for (const key of ASSET_KEYS) {
  if (await processSticker(key)) okCount++;
}

await browser.close();
console.log(`\n完成处理 ${okCount}/${ASSET_KEYS.length} 张赛后战利品与事件贴纸 -> ${OUT_DIR}`);
if (okCount !== ASSET_KEYS.length) process.exit(1);
