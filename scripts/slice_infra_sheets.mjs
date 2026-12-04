#!/usr/bin/env node
/**
 * 零外部依赖（复用本地 Playwright Chromium Canvas）的 4×2 基建贴纸图集自动抠底裁切脚本：
 * - 自动从项目根目录或 apps/steam/assets/art/infra_sheets/ 读取 8 张 sheet_<branch>.png（兼容前导空格）
 * - 边缘泛洪抠除纯品红 (#FF00FF) 背景并清理抗锯齿品红溢色
 * - 紧致裁切边界并居中缩放至 256×256 透明 WebP
 * - 输出 64 张 apps/steam/assets/art/infra/infra_<branch>_lv1..lv8.webp
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const SHEET_DIR = path.join(ROOT, 'apps', 'steam', 'assets', 'art', 'infra_sheets');
const OUT_DIR = path.join(ROOT, 'apps', 'steam', 'assets', 'art', 'infra');

const BRANCHES = [
  'stadium',
  'finance',
  'academy',
  'transfer',
  'training_ground',
  'medical',
  'scout',
  'analytics',
];

function loadPlaywright() {
  for (const p of [
    'playwright',
    '/tmp/pw/node_modules/playwright',
    '/Users/jary/.npm/_npx/e41f203b7505f1fb/node_modules/playwright',
  ]) {
    try {
      return require(p);
    } catch {
      // try next
    }
  }
  throw new Error('Playwright not found');
}

function findSheetFile(branch) {
  const candidates = [
    path.join(SHEET_DIR, `sheet_${branch}.png`),
    path.join(SHEET_DIR, `sheet_${branch}.webp`),
    path.join(ROOT, `sheet_${branch}.png`),
    path.join(ROOT, ` sheet_${branch}.png`),
    path.join(ROOT, `sheet_${branch}.webp`),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({
    headless: true,
    args: ['--single-process', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage();

  let total = 0;
  for (const branch of BRANCHES) {
    const srcPath = findSheetFile(branch);
    if (!srcPath) {
      console.warn(`[slice] MISSING sheet for ${branch}`);
      continue;
    }
    const b64 = fs.readFileSync(srcPath).toString('base64');
    const ext = path.extname(srcPath).toLowerCase() === '.webp' ? 'webp' : 'png';
    const dataUrl = `data:image/${ext};base64,${b64}`;

    const results = await page.evaluate(async (imgUrl) => {
      const img = new Image();
      img.src = imgUrl;
      await img.decode();

      const W = img.naturalWidth;
      const H = img.naturalHeight;
      const colW = W / 4;
      const rowH = H / 2;
      const TARGET = 256;
      const PAD = Math.round(TARGET * 0.05);

      const isBg = (r, g, b, a, bg) => {
        if (a < 24) return true;
        const dr = r - bg[0];
        const dg = g - bg[1];
        const db = b - bg[2];
        if (dr * dr + dg * dg + db * db <= 68 * 68) return true;
        // 品红主导色判定（r、b 显著高于 g）
        if (bg[0] > 200 && bg[2] > 200 && bg[1] < 60 && r > 175 && b > 175 && g < 110 && (r + b - 2 * g) > 200) {
          return true;
        }
        return false;
      };

      const outputs = [];
      for (let lv = 1; lv <= 8; lv++) {
        const col = (lv - 1) % 4;
        const row = Math.floor((lv - 1) / 4);
        const sx = Math.round(col * colW);
        const sy = Math.round(row * rowH);
        const cw = Math.round(colW);
        const ch = Math.round(rowH);

        const c = document.createElement('canvas');
        c.width = cw;
        c.height = ch;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, sx, sy, cw, ch, 0, 0, cw, ch);

        const idata = ctx.getImageData(0, 0, cw, ch);
        const d = idata.data;
        const bg = [d[0], d[1], d[2]];
        const visited = new Uint8Array(cw * ch);
        const queue = new Int32Array(cw * ch);
        let head = 0;
        let tail = 0;

        const enqueue = (x, y) => {
          const idx = y * cw + x;
          if (visited[idx]) return;
          const p = idx * 4;
          if (isBg(d[p], d[p + 1], d[p + 2], d[p + 3], bg)) {
            visited[idx] = 1;
            queue[tail++] = idx;
          }
        };

        for (let x = 0; x < cw; x++) {
          enqueue(x, 0);
          enqueue(x, ch - 1);
        }
        for (let y = 0; y < ch; y++) {
          enqueue(0, y);
          enqueue(cw - 1, y);
        }

        while (head < tail) {
          const idx = queue[head++];
          const p = idx * 4;
          d[p + 3] = 0;
          const x = idx % cw;
          const y = (idx - x) / cw;
          if (x > 0) enqueue(x - 1, y);
          if (x + 1 < cw) enqueue(x + 1, y);
          if (y > 0) enqueue(x, y - 1);
          if (y + 1 < ch) enqueue(x, y + 1);
        }

        // 3 轮边缘品红去溢色 + 消除 1~2px 浅粉半透明抗锯齿杂边，并求紧致外接框
        const hasTransparentNeighbor = (x, y) => {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nx = x + dx, ny = y + dy;
              if (nx < 0 || nx >= cw || ny < 0 || ny >= ch) return true;
              if (d[(ny * cw + nx) * 4 + 3] < 24) return true;
            }
          }
          return false;
        };
        for (let pass = 0; pass < 3; pass++) {
          const toClear = [];
          for (let y = 0; y < ch; y++) {
            for (let x = 0; x < cw; x++) {
              const p = (y * cw + x) * 4;
              if (d[p + 3] < 24) continue;
              const r = d[p], g = d[p + 1], b = d[p + 2];
              const pinkScore = (r + b) * 0.5 - g;
              if (pinkScore > 26 && r > g + 16 && b > g + 16 && hasTransparentNeighbor(x, y)) {
                toClear.push(p);
              }
            }
          }
          for (const p of toClear) d[p + 3] = 0;
        }
        for (let y = 0; y < ch; y++) {
          for (let x = 0; x < cw; x++) {
            const p = (y * cw + x) * 4;
            if (d[p + 3] < 24) continue;
            const r = d[p], g = d[p + 1], b = d[p + 2];
            if (r > g + 10 && b > g + 10 && r > 180 && b > 180 && hasTransparentNeighbor(x, y)) {
              const avg = Math.round((r + g + b) / 3);
              d[p] = Math.min(255, avg + 4);
              d[p + 1] = avg;
              d[p + 2] = Math.max(0, avg - 4);
            }
          }
        }

        let minX = cw, minY = ch, maxX = -1, maxY = -1;
        for (let y = 0; y < ch; y++) {
          for (let x = 0; x < cw; x++) {
            const p = (y * cw + x) * 4;
            if (d[p + 3] < 24) continue;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
        ctx.putImageData(idata, 0, 0);

        const outC = document.createElement('canvas');
        outC.width = TARGET;
        outC.height = TARGET;
        const octx = outC.getContext('2d');
        if (maxX >= minX && maxY >= minY) {
          const bw = maxX - minX + 1;
          const bh = maxY - minY + 1;
          const inner = TARGET - PAD * 2;
          const scale = Math.min(inner / bw, inner / bh);
          const dw = Math.max(1, Math.round(bw * scale));
          const dh = Math.max(1, Math.round(bh * scale));
          const dx = Math.round((TARGET - dw) / 2);
          const dy = Math.round((TARGET - dh) / 2);
          octx.imageSmoothingEnabled = true;
          octx.imageSmoothingQuality = 'high';
          octx.drawImage(c, minX, minY, bw, bh, dx, dy, dw, dh);
        }
        outputs.push({ lv, webpDataUrl: outC.toDataURL('image/webp', 0.90) });
      }
      return outputs;
    }, dataUrl);

    for (const item of results) {
      const base64 = item.webpDataUrl.replace(/^data:image\/webp;base64,/, '');
      const outPath = path.join(OUT_DIR, `infra_${branch}_lv${item.lv}.webp`);
      fs.writeFileSync(outPath, Buffer.from(base64, 'base64'));
      total++;
    }
    console.log(`[slice] ${branch}: ${path.basename(srcPath)} -> 8 webp stickers`);
  }

  await browser.close();
  console.log(`[slice] Done! Exported ${total}/64 stickers to ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
