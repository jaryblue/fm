/**
 * 更衣室磁力对位黑板 · 全套美术资源自动抠图与压缩脚本
 * 读取 raw_scout/ 目录下的 7 张原图，自动完成：
 * 1. 更衣室底图 -> apps/steam/assets/art/scout/bg_scout_locker_room.jpg (1280×720)
 * 2. 石板黑板底图 -> apps/steam/assets/art/scout/bg_scout_slate_board.webp (1024×768)
 * 3. 暗棋牛皮纸封条 -> apps/steam/assets/art/scout/scout_flap_kraft.webp (320×240 透明抠图)
 * 4. 右侧档案纸底 -> apps/steam/assets/art/scout/scout_dossier_paper.webp (512×682)
 * 5. 对手红瓷磁扣 -> apps/steam/assets/art/scout/scout_magnet_opp_red.webp (256×256 透明圆形抠图)
 * 6. 对手真核金边磁扣 -> apps/steam/assets/art/scout/scout_magnet_opp_gold.webp (256×256 透明圆形抠图)
 * 7. 假情报烟雾弹磁扣 -> apps/steam/assets/art/scout/scout_magnet_opp_smoke.webp (256×256 透明圆形抠图)
 * 8. 我方自定义队色高光罩层 -> apps/steam/assets/art/scout/scout_magnet_user_overlay.webp (256×256 金属外圈+陶瓷高光透明罩层)
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const RAW_DIR = path.join(ROOT, 'raw_scout');
const OUT_DIR = path.join(ROOT, 'apps/steam/assets/art/scout');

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
  lockerGrassroots: resolveRawFile(['01_locker_grassroots.jpg', '01_locker_grassroots.png', '01_locker_grassroots.webp', 'watermarked_img_4200157029641185694.jpg']),
  lockerPro: resolveRawFile(['02_locker_pro.jpg', '02_locker_pro.jpg.jpeg', '02_locker_pro.jpeg', '02_locker_pro.png', '02_locker_pro.webp', 'watermarked_img_1761399274427362949.jpg']),
  lockerElite: resolveRawFile(['03_locker_elite.jpg', '03_locker_elite.png', '03_locker_elite.webp', 'watermarked_img_3109145241699625780.jpg']),
  slate: resolveRawFile(['04_slate_board.jpg', '04_slate_board.png', '04_slate_board.webp', 'watermarked_img_17635906693244962678.jpg']),
  flap: resolveRawFile(['05_flap_kraft.jpg', '05_flap_kraft.png', '05_flap_kraft.webp', 'watermarked_img_10086663082491278617.jpg']),
  dossier: resolveRawFile(['06_dossier_paper.jpg', '06_dossier_paper.png', '06_dossier_paper.webp', 'watermarked_img_4400773225054957802.jpg']),
  magUserRed: resolveRawFile(['07_mag_user_red.jpg', '07_mag_user_red.png', '07_mag_user_red.webp', 'watermarked_img_2450390326396449768.jpg']),
  magOppBlue: resolveRawFile(['08_mag_opp_blue.jpg', '08_mag_opp_blue.png', '08_mag_opp_blue.webp', 'watermarked_img_11692384306597850225.jpg']),
  magOppGold: resolveRawFile(['09_mag_opp_gold.jpg', '09_mag_opp_gold.png', '09_mag_opp_gold.webp', 'watermarked_img_12089564428703644414.jpg']),
  magOppSmoke: resolveRawFile(['10_mag_opp_smoke.jpg', '10_mag_opp_smoke.png', '10_mag_opp_smoke.webp', 'watermarked_img_4424644208057895302.jpg']),
};

const missing = Object.entries(INPUTS).filter(([, p]) => !p).map(([k]) => k);
if (missing.length > 0) {
  console.error('缺少原图，请先将 10 张图片保存到 raw_scout/ 目录:', missing.join(', '));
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

async function processImage(srcPath, opts) {
  const ext = path.extname(srcPath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const b64 = fs.readFileSync(srcPath).toString('base64');

  const outB64 = await page.evaluate(async ({ srcDataUrl, opts }) => {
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

    if (opts.removeWhiteBg || opts.makeUserOverlay) {
      const idata = ctx.getImageData(0, 0, w, h);
      const d = idata.data;
      const visited = new Uint8Array(w * h);
      const q = new Int32Array(w * h);
      let head = 0;
      let tail = 0;
      const thresh = opts.whiteThreshold ?? 238;

      const isWhite = (r, g, b) => r >= thresh && g >= thresh && b >= thresh && Math.max(r, g, b) - Math.min(r, g, b) < 22;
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
        const p = pos * 4;
        d[p + 3] = 0;
        const x = pos % w;
        const y = (pos - x) / w;
        if (x > 0) push(x - 1, y);
        if (x + 1 < w) push(x + 1, y);
        if (y > 0) push(x, y - 1);
        if (y + 1 < h) push(x, y + 1);
      }

      // 1px 边缘羽化抗锯齿
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const pos = y * w + x;
          if (!visited[pos]) {
            const p = pos * 4;
            const lum = (d[p] + d[p + 1] + d[p + 2]) / 3;
            if (lum > 210 && (visited[pos - 1] || visited[pos + 1] || visited[pos - w] || visited[pos + w])) {
              d[p + 3] = Math.min(d[p + 3], 120);
            }
          }
        }
      }

      // 若是生成我方通用金属圈 + 陶瓷高光罩层：保留外圈银色金属环，内圆只留亮斑高光与暗角
      if (opts.makeUserOverlay) {
        const cx = w * 0.5;
        const cy = h * 0.5;
        const innerR = w * 0.305;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const pos = y * w + x;
            const p = pos * 4;
            if (d[p + 3] === 0) continue;
            const dist = Math.hypot(x - cx, y - cy);
            if (dist < innerR) {
              const r = d[p];
              const g = d[p + 1];
              const b = d[p + 2];
              const lum = 0.299 * r + 0.587 * g + 0.114 * b;
              // 提取高光月牙（偏白亮区）与轻微球面暗角
              if (lum > 145) {
                const a = Math.min(220, Math.round(((lum - 145) / 110) * 230));
                d[p] = 255;
                d[p + 1] = 255;
                d[p + 2] = 255;
                d[p + 3] = a;
              } else {
                const edgeFade = Math.max(0, (dist / innerR - 0.65) / 0.35);
                d[p] = 10;
                d[p + 1] = 16;
                d[p + 2] = 14;
                d[p + 3] = Math.round(edgeFade * 95);
              }
            }
          }
        }
      }

      ctx.putImageData(idata, 0, 0);

      // 自动紧裁透明白边（仅对磁扣与封条生效，确保居中满幅）
      if (opts.tightCrop) {
        let minX = w, minY = h, maxX = 0, maxY = 0;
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
          const pad = opts.pad ?? 4;
          octx.drawImage(c, minX, minY, cw, ch, pad, pad, outC.width - pad * 2, outC.height - pad * 2);
          return outC.toDataURL(opts.outMime, opts.quality).split(',')[1];
        }
      }
    }

    return c.toDataURL(opts.outMime, opts.quality).split(',')[1];
  }, { srcDataUrl: `data:${mime};base64,${b64}`, opts });

  const buf = Buffer.from(outB64, 'base64');
  const outPath = path.join(OUT_DIR, opts.outName);
  fs.writeFileSync(outPath, buf);
  console.log(`✓ ${opts.outName} (${Math.round(buf.length / 1024)} KB)`);
}

await processImage(INPUTS.lockerGrassroots, { w: 1280, h: 720, outMime: 'image/jpeg', quality: 0.85, outName: 'bg_scout_locker_grassroots.jpg' });
await processImage(INPUTS.lockerPro, { w: 1280, h: 720, outMime: 'image/jpeg', quality: 0.85, outName: 'bg_scout_locker_pro.jpg' });
await processImage(INPUTS.lockerElite, { w: 1280, h: 720, outMime: 'image/jpeg', quality: 0.85, outName: 'bg_scout_locker_elite.jpg' });
await processImage(INPUTS.slate, { w: 1024, h: 768, outMime: 'image/webp', quality: 0.88, removeWhiteBg: true, whiteThreshold: 244, tightCrop: true, outW: 1024, outH: 768, pad: 0, outName: 'bg_scout_slate_board.webp' });
await processImage(INPUTS.flap, { w: 512, h: 384, outMime: 'image/webp', quality: 0.88, removeWhiteBg: true, whiteThreshold: 242, tightCrop: true, outW: 320, outH: 240, pad: 4, outName: 'scout_flap_kraft.webp' });
await processImage(INPUTS.dossier, { w: 512, h: 682, outMime: 'image/webp', quality: 0.86, removeWhiteBg: true, whiteThreshold: 245, tightCrop: true, outW: 512, outH: 682, pad: 0, outName: 'scout_dossier_paper.webp' });
await processImage(INPUTS.magUserRed, { w: 512, h: 512, outMime: 'image/webp', quality: 0.90, removeWhiteBg: true, whiteThreshold: 240, tightCrop: true, outW: 256, outH: 256, pad: 4, outName: 'scout_magnet_user_red.webp' });
await processImage(INPUTS.magOppBlue, { w: 512, h: 512, outMime: 'image/webp', quality: 0.90, removeWhiteBg: true, whiteThreshold: 240, tightCrop: true, outW: 256, outH: 256, pad: 4, outName: 'scout_magnet_opp_blue.webp' });
await processImage(INPUTS.magOppGold, { w: 512, h: 512, outMime: 'image/webp', quality: 0.90, removeWhiteBg: true, whiteThreshold: 240, tightCrop: true, outW: 256, outH: 256, pad: 4, outName: 'scout_magnet_opp_gold.webp' });
await processImage(INPUTS.magOppSmoke, { w: 512, h: 512, outMime: 'image/webp', quality: 0.90, removeWhiteBg: true, whiteThreshold: 240, tightCrop: true, outW: 256, outH: 256, pad: 4, outName: 'scout_magnet_opp_smoke.webp' });

await browser.close();
console.log('全部 10 张磁力黑板美术资源处理完毕 ->', OUT_DIR);
