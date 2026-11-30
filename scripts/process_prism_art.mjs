/**
 * 双棱柱纯树状视图 · 专属美术资源自动裁切与压缩脚本
 * 读取 raw_prism/ 目录下的 4 张原图，自动完成：
 * 1. 双棱柱控制台桌面底图 -> apps/steam/assets/art/prism/bg_prism_console.webp (1376×768)
 * 2. 左侧三棱柱战术黑板棱面 -> apps/steam/assets/art/prism/tex_prism_slate_face.webp (512×682)
 * 3. 右侧六棱柱流派蓝图棱面 -> apps/steam/assets/art/prism/tex_prism_enamel_face.webp (1024×576, 自动去白底+紧裁)
 * 4. 中间黄铜耦合锁槽面板 -> apps/steam/assets/art/prism/tex_prism_brass_bridge.webp (320×640)
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const RAW_DIR = path.join(ROOT, 'raw_prism');
const OUT_DIR = path.join(ROOT, 'apps/steam/assets/art/prism');

fs.mkdirSync(OUT_DIR, { recursive: true });

function resolveRawFile(candidates) {
  for (const name of candidates) {
    const full = path.join(RAW_DIR, name);
    if (fs.existsSync(full)) return full;
    const inRoot = path.join(ROOT, name);
    if (fs.existsSync(inRoot)) return inRoot;
  }
  return null;
}

const INPUTS = {
  consoleBg: resolveRawFile([
    '01_prism_console.jpg',
    '01_prism_console.png',
    '01_prism_console.webp',
    'watermarked_img_678439900802611957.jpg',
  ]),
  slateFace: resolveRawFile([
    '02_prism_slate.jpg',
    '02_prism_slate.png',
    '02_prism_slate.webp',
    'watermarked_img_15864428717342917432.jpg',
  ]),
  enamelFace: resolveRawFile([
    '03_prism_enamel.jpg',
    '03_prism_enamel.png',
    '03_prism_enamel.webp',
    'watermarked_img_17308092481066112793.jpg',
  ]),
  brassBridge: resolveRawFile([
    '04_prism_bridge.jpg',
    '04_prism_bridge.png',
    '04_prism_bridge.webp',
    'watermarked_img_18190741778782501906.jpg',
  ]),
};

const missing = Object.entries(INPUTS)
  .filter(([, p]) => !p)
  .map(([k]) => k);
if (missing.length > 0) {
  console.error('缺少原图，请先将 4 张生成图保存到 raw_prism/ 目录:', missing.join(', '));
  process.exit(1);
}

let playwright;
for (const p of [path.join(ROOT, 'node_modules/playwright'), '/tmp/pw/node_modules/playwright']) {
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

async function processImage(srcPath, opts) {
  const ext = path.extname(srcPath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const b64 = fs.readFileSync(srcPath).toString('base64');

  const outB64 = await page.evaluate(
    async ({ srcDataUrl, opts }) => {
      const img = new Image();
      img.src = srcDataUrl;
      await img.decode();

      const w = opts.w;
      const h = opts.h;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);

      if (opts.removeWhiteBg) {
        const idata = ctx.getImageData(0, 0, w, h);
        const d = idata.data;
        const visited = new Uint8Array(w * h);
        const q = new Int32Array(w * h);
        let head = 0;
        let tail = 0;
        const thresh = opts.whiteThreshold ?? 240;

        const isWhite = (r, g, b) =>
          r >= thresh && g >= thresh && b >= thresh && Math.max(r, g, b) - Math.min(r, g, b) < 22;
        const push = (x, y) => {
          const pos = y * w + x;
          if (!visited[pos]) {
            const p = pos * 4;
            if (isWhite(d[p], d[p + 1], d[p + 2])) {
              visited[pos] = 1;
              q[tail++] = pos;
            }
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

        ctx.putImageData(idata, 0, 0);

        if (opts.tightCrop) {
          let minX = w,
            minY = h,
            maxX = 0,
            maxY = 0;
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              if (d[(y * w + x) * 4 + 3] > 20) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }
          if (maxX > minX && maxY > minY) {
            const cw = maxX - minX + 1;
            const ch = maxY - minY + 1;
            const outC = document.createElement('canvas');
            outC.width = opts.outW ?? w;
            outC.height = opts.outH ?? h;
            const octx = outC.getContext('2d');
            octx.drawImage(c, minX, minY, cw, ch, 0, 0, outC.width, outC.height);
            return outC.toDataURL(opts.outMime, opts.quality).split(',')[1];
          }
        }
      }

      return c.toDataURL(opts.outMime, opts.quality).split(',')[1];
    },
    { srcDataUrl: `data:${mime};base64,${b64}`, opts }
  );

  const buf = Buffer.from(outB64, 'base64');
  const outPath = path.join(OUT_DIR, opts.outName);
  fs.writeFileSync(outPath, buf);
  console.log(`✓ ${opts.outName} (${Math.round(buf.length / 1024)} KB)`);
}

await processImage(INPUTS.consoleBg, {
  w: 1376,
  h: 768,
  outMime: 'image/webp',
  quality: 0.88,
  outName: 'bg_prism_console.webp',
});
await processImage(INPUTS.slateFace, {
  w: 512,
  h: 682,
  outMime: 'image/webp',
  quality: 0.88,
  outName: 'tex_prism_slate_face.webp',
});
await processImage(INPUTS.enamelFace, {
  w: 1024,
  h: 576,
  outMime: 'image/webp',
  quality: 0.90,
  removeWhiteBg: true,
  whiteThreshold: 238,
  tightCrop: true,
  outW: 1024,
  outH: 576,
  outName: 'tex_prism_enamel_face.webp',
});
await processImage(INPUTS.brassBridge, {
  w: 320,
  h: 640,
  outMime: 'image/webp',
  quality: 0.88,
  outName: 'tex_prism_brass_bridge.webp',
});

await browser.close();
console.log('全部 4 张双棱柱美术资源处理完毕 ->', OUT_DIR);
