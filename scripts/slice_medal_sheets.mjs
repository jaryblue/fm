#!/usr/bin/env node
/**
 * 将 4 张 4×2 赛后策略高光勋章图集（sheet_postmatch_medals_1..4.png）自动品红抠底、
 * 基于全图连通域分割（彻底杜绝邻格白边渗入）并居中裁切为 32 张 256×256 透明 WebP 勋章。
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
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
        const candidate = path.join(cacheDir, d, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell');
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }
  return undefined;
}
const { chromium } = loadPlaywright();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SHEET_DIR = path.join(ROOT, 'apps', 'steam', 'assets', 'art', 'medal_sheets');
const OUT_DIR = path.join(ROOT, 'apps', 'steam', 'assets', 'art', 'medals');

const TARGET_SIZE = 256;
const PADDING_RATIO = 0.05;

const MEDAL_SHEETS = [
  [
    'sheet_postmatch_medals_1',
    [
      'late_winner',
      'comeback',
      'super_comeback',
      'blitz_start',
      'ten_men_win',
      'giant_killer',
      'exploit_goal',
      'exploit_surge',
    ],
  ],
  [
    'sheet_postmatch_medals_2',
    [
      'exploit_dribble',
      'exploit_tackle',
      'ult_clutch',
      'sub_impact',
      'hattrick',
      'brace',
      'goal_feast',
      'clinical',
    ],
  ],
  [
    'sheet_postmatch_medals_3',
    [
      'long_ranger',
      'set_piece',
      'tiki_taka',
      'chem_link',
      'trait_surge',
      'playmaker',
      'iron_lungs',
      'clean_sheet',
    ],
  ],
  [
    'sheet_postmatch_medals_4',
    [
      'gk_wall',
      'bus_parked',
      'clean_game',
      'valiant_lead',
      'valiant_close',
      'tactical_edge',
      'heroic_draw',
      'unlucky_xg',
    ],
  ],
];

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const execPath = findHeadlessShell();
  const browser = await chromium.launch({
    ...(execPath ? { executablePath: execPath } : {}),
    headless: true,
    args: ['--single-process', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage();

  let total = 0;
  for (const [sheetName, medalIds] of MEDAL_SHEETS) {
    let srcPath = null;
    for (const ext of ['.png', '.webp', '.jpg', '.jpeg']) {
      const cand = path.join(SHEET_DIR, `${sheetName}${ext}`);
      if (fs.existsSync(cand)) {
        srcPath = cand;
        break;
      }
    }
    if (!srcPath) {
      console.log(`[slice] skip (not found): ${sheetName}.png`);
      continue;
    }

    const b64 = fs.readFileSync(srcPath).toString('base64');
    const mime = srcPath.endsWith('.webp')
      ? 'image/webp'
      : srcPath.endsWith('.jpg') || srcPath.endsWith('.jpeg')
      ? 'image/jpeg'
      : 'image/png';
    const dataUrl = `data:${mime};base64,${b64}`;

    const results = await page.evaluate(
      async ({ dataUrl, medalIds, targetSize, paddingRatio }) => {
        const img = new Image();
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
          img.src = dataUrl;
        });

        const W = img.naturalWidth;
        const H = img.naturalHeight;
        const fullCanvas = document.createElement('canvas');
        fullCanvas.width = W;
        fullCanvas.height = H;
        const fctx = fullCanvas.getContext('2d', { willReadFrequently: true });
        fctx.drawImage(img, 0, 0);

        const imgData = fctx.getImageData(0, 0, W, H);
        const d = imgData.data;
        const bgR = d[0];
        const bgG = d[1];
        const bgB = d[2];
        const isMagenta = bgR > 190 && bgB > 190 && bgG < 70;

        const isBg = (r, g, b, a, tol = 72) => {
          if (a < 24) return true;
          const dr = r - bgR;
          const dg = g - bgG;
          const db = b - bgB;
          return dr * dr + dg * dg + db * db <= tol * tol;
        };

        // 1. 全图从四边 BFS 泛洪清除品红底色
        const bgMask = new Uint8Array(W * H);
        const q = new Int32Array(W * H);
        let head = 0;
        let tail = 0;

        const pushBg = (x, y) => {
          const p = y * W + x;
          if (bgMask[p]) return;
          const o = p * 4;
          if (isBg(d[o], d[o + 1], d[o + 2], d[o + 3])) {
            bgMask[p] = 1;
            q[tail++] = p;
          }
        };

        for (let x = 0; x < W; x++) {
          pushBg(x, 0);
          pushBg(x, H - 1);
        }
        for (let y = 0; y < H; y++) {
          pushBg(0, y);
          pushBg(W - 1, y);
        }

        while (head < tail) {
          const p = q[head++];
          const o = p * 4;
          d[o] = 0;
          d[o + 1] = 0;
          d[o + 2] = 0;
          d[o + 3] = 0;
          const x = p % W;
          const y = (p - x) / W;
          if (x > 0) pushBg(x - 1, y);
          if (x < W - 1) pushBg(x + 1, y);
          if (y > 0) pushBg(x, y - 1);
          if (y < H - 1) pushBg(x, y + 1);
        }

        // 2. 清除外缘品红半透明溢色，并将贴纸白边泛粉像素还原为干净暖白
        if (isMagenta) {
          for (let i = 0; i < W * H; i++) {
            const o = i * 4;
            if (d[o + 3] === 0) continue;
            const r = d[o];
            const g = d[o + 1];
            const b = d[o + 2];
            const magStrength = r + b - 2 * g;
            if (r > 135 && b > 135 && g < 120 && magStrength > 160) {
              d[o] = 0;
              d[o + 1] = 0;
              d[o + 2] = 0;
              d[o + 3] = 0;
            } else if (magStrength > 45 && r > 160 && b > 160 && g > 120) {
              const lum = Math.min(252, Math.round((r + b) * 0.5));
              d[o] = lum;
              d[o + 1] = Math.min(250, Math.round(lum * 0.99));
              d[o + 2] = Math.min(244, Math.round(lum * 0.96));
            }
          }
        }

        // 3. 全图连通域分割，找出 8 枚独立勋章（彻底杜绝邻格白边残留）
        const compId = new Int32Array(W * H);
        const comps = [];
        let nextCid = 1;
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const p0 = y * W + x;
            if (compId[p0] !== 0 || d[p0 * 4 + 3] <= 16) continue;
            const cid = nextCid++;
            let minX = x, maxX = x, minY = y, maxY = y, area = 0;
            head = 0;
            tail = 0;
            compId[p0] = cid;
            q[tail++] = p0;
            while (head < tail) {
              const p = q[head++];
              area++;
              const cx = p % W;
              const cy = (p - cx) / W;
              if (cx < minX) minX = cx;
              if (cx > maxX) maxX = cx;
              if (cy < minY) minY = cy;
              if (cy > maxY) maxY = cy;
              const nbs = [
                cx > 0 ? p - 1 : -1,
                cx < W - 1 ? p + 1 : -1,
                cy > 0 ? p - W : -1,
                cy < H - 1 ? p + W : -1,
              ];
              for (let k = 0; k < 4; k++) {
                const np = nbs[k];
                if (np >= 0 && compId[np] === 0 && d[np * 4 + 3] > 16) {
                  compId[np] = cid;
                  q[tail++] = np;
                }
              }
            }
            if (area >= 4000) {
              comps.push({ cid, minX, maxX, minY, maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, area });
            }
          }
        }

        // 取面积最大的 8 个连通域，按「上排 4 个 / 下排 4 个」从左到右排序
        comps.sort((a, b) => b.area - a.area);
        const top8 = comps.slice(0, 8);
        top8.sort((a, b) => a.cy - b.cy);
        const row0 = top8.slice(0, 4).sort((a, b) => a.cx - b.cx);
        const row1 = top8.slice(4, 8).sort((a, b) => a.cx - b.cx);
        const ordered = [...row0, ...row1];

        const out = [];
        for (let idx = 0; idx < medalIds.length; idx++) {
          const c = ordered[idx];
          const bw = c.maxX - c.minX + 1;
          const bh = c.maxY - c.minY + 1;

          // 只拷贝属于当前连通域 c.cid 的像素（绝对零邻格渗入）
          const cropCanvas = document.createElement('canvas');
          cropCanvas.width = bw;
          cropCanvas.height = bh;
          const cctx = cropCanvas.getContext('2d');
          const cropImg = cctx.createImageData(bw, bh);
          const cd = cropImg.data;
          for (let yy = 0; yy < bh; yy++) {
            const sy = c.minY + yy;
            for (let xx = 0; xx < bw; xx++) {
              const sx = c.minX + xx;
              const sp = sy * W + sx;
              if (compId[sp] === c.cid) {
                const so = sp * 4;
                const doff = (yy * bw + xx) * 4;
                cd[doff] = d[so];
                cd[doff + 1] = d[so + 1];
                cd[doff + 2] = d[so + 2];
                cd[doff + 3] = d[so + 3];
              }
            }
          }
          cctx.putImageData(cropImg, 0, 0);

          const outCanvas = document.createElement('canvas');
          outCanvas.width = targetSize;
          outCanvas.height = targetSize;
          const octx = outCanvas.getContext('2d');
          octx.imageSmoothingEnabled = true;
          octx.imageSmoothingQuality = 'high';
          const maxInner = targetSize * (1 - paddingRatio * 2);
          const scale = Math.min(maxInner / bw, maxInner / bh);
          const nw = Math.max(1, Math.round(bw * scale));
          const nh = Math.max(1, Math.round(bh * scale));
          const dx = Math.round((targetSize - nw) / 2);
          const dy = Math.round((targetSize - nh) / 2);
          octx.drawImage(cropCanvas, 0, 0, bw, bh, dx, dy, nw, nh);

          const webpUrl = outCanvas.toDataURL('image/webp', 0.92);
          out.push({ id: medalIds[idx], data: webpUrl.replace(/^data:image\/webp;base64,/, '') });
        }
        return out;
      },
      { dataUrl, medalIds, targetSize: TARGET_SIZE, paddingRatio: PADDING_RATIO }
    );

    for (const item of results) {
      const outPath = path.join(OUT_DIR, `medal_${item.id}.webp`);
      fs.writeFileSync(outPath, Buffer.from(item.data, 'base64'));
      total++;
    }
    console.log(`[slice] ${sheetName}: ${path.basename(srcPath)} -> ${results.length} medals`);
  }

  await browser.close();
  console.log(`[slice] Done! Total sliced medals: ${total}/32 -> ${OUT_DIR}`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
