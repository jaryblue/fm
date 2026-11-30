/**
 * 美术资源高压缩批处理脚本
 * 1. 将 apps/steam/assets/art/ 中的超大 PNG（除 app_icon.png 外）批量转为高压缩 WebP（保留 Alpha 透明通道）
 * 2. 将小图标（relics / skills -> 128px）与贴纸/奖杯/卡包/奖励图标（trophy / pack / rewards -> 256px）降采样到合理分辨率
 * 3. 自动同步更新 packages/game-ui/src/AssetLoader.ts 中的 ART_MANIFEST 路径映射（.png -> .webp）
 *
 * 用法：
 *   node scripts/optimize_art_assets.mjs            # 执行转换、清理旧 PNG 并更新 AssetLoader.ts
 *   node scripts/optimize_art_assets.mjs --dry-run  # 仅预览处理计划，不修改磁盘文件
 *   node scripts/optimize_art_assets.mjs --keep-originals  # 保留原 PNG 文件
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const ART_DIR = path.join(ROOT, 'apps', 'steam', 'assets', 'art');
const ASSET_LOADER_PATH = path.join(ROOT, 'packages', 'game-ui', 'src', 'AssetLoader.ts');

const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has('--dry-run');
const KEEP_ORIGINALS = args.has('--keep-originals');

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
  if (process.env.CHROMIUM_PATH && fs.existsSync(process.env.CHROMIUM_PATH)) {
    return process.env.CHROMIUM_PATH;
  }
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

function walkArtFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkArtFiles(full));
    } else if (entry.isFile() && /\.(png|jpe?g)$/i.test(entry.name)) {
      results.push(full);
    }
  }
  return results.sort();
}

/**
 * 按资源用途确定目标最大尺寸与 WebP 压缩质量
 * @returns {{ skip?: boolean, maxW: number, maxH: number, quality: number, category: string }}
 */
function getRuleForRelPath(relPosix) {
  if (relPosix === 'app_icon.png') {
    return { skip: true, maxW: 0, maxH: 0, quality: 1, category: 'app_icon (skip)' };
  }
  if (relPosix.startsWith('relics/') || relPosix.startsWith('skills/')) {
    return { maxW: 128, maxH: 128, quality: 0.88, category: 'small_icon (128px)' };
  }
  if (
    relPosix.startsWith('rewards/') ||
    relPosix.startsWith('trophy_') ||
    (relPosix.startsWith('pack_') && relPosix !== 'pack_burst_fx.png')
  ) {
    return { maxW: 256, maxH: 256, quality: 0.86, category: 'sticker_badge (256px)' };
  }
  if (relPosix === 'game_logo_emblem.png') {
    return { maxW: 512, maxH: 512, quality: 0.90, category: 'logo_emblem (512px)' };
  }
  if (relPosix === 'game_logo.png') {
    return { maxW: 1280, maxH: 1280, quality: 0.90, category: 'logo_wide (1280px)' };
  }
  if (relPosix === 'pack_burst_fx.png') {
    return { maxW: 1024, maxH: 1024, quality: 0.86, category: 'fx_overlay (1024px)' };
  }
  if (relPosix.startsWith('bg_portal_stadium_')) {
    return { maxW: 1600, maxH: 900, quality: 0.86, category: 'stadium_cutout (1600px)' };
  }
  if (relPosix.startsWith('stadium_bowl_')) {
    return { maxW: 1440, maxH: 768, quality: 0.82, category: 'stadium_bowl (1440px)' };
  }
  if (relPosix.startsWith('ach/')) {
    return { maxW: 256, maxH: 256, quality: 0.84, category: 'achievement_badge (256px)' };
  }
  if (relPosix.startsWith('directives/')) {
    return { maxW: 512, maxH: 512, quality: 0.84, category: 'directive_card (512px)' };
  }
  if (relPosix.startsWith('gear_watch_') || relPosix === 'tex_astrolabe_enamel.jpg') {
    return { maxW: 1024, maxH: 1024, quality: 0.84, category: 'astrolabe_tex (1024px)' };
  }
  return { maxW: 1280, maxH: 1280, quality: 0.84, category: 'general_scene (1280px)' };
}

function updateAssetLoaderManifest() {
  const raw = fs.readFileSync(ASSET_LOADER_PATH, 'utf8');
  let updatedCount = 0;
  const next = raw.replace(
    /(['"])(assets\/art\/[^'"]+)\.(png|jpe?g)\1/gi,
    (match, quote, stem, ext) => {
      if (stem === 'assets/art/app_icon' && ext.toLowerCase() === 'png') return match;
      const relWebp = `${stem.replace(/^assets\/art\//, '')}.webp`;
      const absWebp = path.join(ART_DIR, relWebp);
      if (DRY_RUN || fs.existsSync(absWebp)) {
        updatedCount++;
        return `${quote}${stem}.webp${quote}`;
      }
      return match;
    }
  );

  if (!DRY_RUN && updatedCount > 0 && next !== raw) {
    fs.writeFileSync(ASSET_LOADER_PATH, next, 'utf8');
  }
  return updatedCount;
}

async function main() {
  if (!fs.existsSync(ART_DIR)) {
    throw new Error(`Art directory not found: ${ART_DIR}`);
  }

  const artFiles = walkArtFiles(ART_DIR);
  const plan = artFiles.map(abs => {
    const relPosix = path.relative(ART_DIR, abs).split(path.sep).join('/');
    const rule = getRuleForRelPath(relPosix);
    const isJpg = /\.jpe?g$/i.test(abs);
    const mime = isJpg ? 'image/jpeg' : 'image/png';
    const outAbs = abs.replace(/\.(png|jpe?g)$/i, '.webp');
    return { abs, outAbs, mime, relPosix, origBytes: fs.statSync(abs).size, ...rule };
  });

  const activeItems = plan.filter(p => !p.skip);
  const skippedItems = plan.filter(p => p.skip);

  console.log(`=== 美术资源批处理${DRY_RUN ? ' (DRY RUN)' : ''} ===`);
  console.log(`扫描到 PNG/JPG: ${artFiles.length} 个（跳过 ${skippedItems.length} 个，待处理 ${activeItems.length} 个）`);

  if (DRY_RUN) {
    const byCat = new Map();
    for (const item of activeItems) {
      const cur = byCat.get(item.category) ?? { count: 0, bytes: 0 };
      cur.count++;
      cur.bytes += item.origBytes;
      byCat.set(item.category, cur);
    }
    for (const [cat, info] of byCat.entries()) {
      console.log(`  - ${cat}: ${info.count} 个, 原始 ${(info.bytes / 1024).toFixed(1)} KB`);
    }
    const manifestHits = updateAssetLoaderManifest();
    console.log(`预计更新 AssetLoader.ts 映射: ${manifestHits} 处`);
    return;
  }

  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({
    ...(findHeadlessShell() ? { executablePath: findHeadlessShell() } : {}),
    headless: true,
    args: ['--single-process', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });

  let totalBefore = 0;
  let totalAfter = 0;
  let converted = 0;
  let removedOriginals = 0;

  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });

    for (const item of activeItems) {
      const b64 = fs.readFileSync(item.abs).toString('base64');
      const dataUrl = `data:${item.mime};base64,${b64}`;

      const res = await page.evaluate(
        async ({ src, maxW, maxH, quality }) => {
          const img = new Image();
          img.src = src;
          await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = reject;
          });

          const sw = img.naturalWidth || img.width;
          const sh = img.naturalHeight || img.height;
          const scale = Math.min(1, maxW / sw, maxH / sh);
          const tw = Math.max(1, Math.round(sw * scale));
          const th = Math.max(1, Math.round(sh * scale));

          const canvas = document.createElement('canvas');
          canvas.width = tw;
          canvas.height = th;
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, tw, th);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, tw, th);

          const webpUrl = canvas.toDataURL('image/webp', quality);
          return { sw, sh, tw, th, webpUrl };
        },
        { src: dataUrl, maxW: item.maxW, maxH: item.maxH, quality: item.quality }
      );

      if (!res.webpUrl.startsWith('data:image/webp;base64,')) {
        throw new Error(`Chromium failed to encode WebP for ${item.relPosix}`);
      }

      const outBuf = Buffer.from(res.webpUrl.replace(/^data:image\/webp;base64,/, ''), 'base64');
      if (outBuf.length === 0) {
        throw new Error(`Empty WebP output for ${item.relPosix}`);
      }

      fs.writeFileSync(item.outAbs, outBuf);
      totalBefore += item.origBytes;
      totalAfter += outBuf.length;
      converted++;

      if (!KEEP_ORIGINALS) {
        fs.unlinkSync(item.abs);
        removedOriginals++;
      }

      const origKB = (item.origBytes / 1024).toFixed(1);
      const outKB = (outBuf.length / 1024).toFixed(1);
      const ratio = ((1 - outBuf.length / item.origBytes) * 100).toFixed(1);
      console.log(
        `[OK] ${item.relPosix} (${res.sw}x${res.sh} ${origKB} KB -> ${res.tw}x${res.th} ${outKB} KB, -${ratio}%)`
      );
    }
  } finally {
    await browser.close();
  }

  const updatedMappings = updateAssetLoaderManifest();
  const savedMB = ((totalBefore - totalAfter) / (1024 * 1024)).toFixed(2);
  const totalRatio = totalBefore > 0 ? ((1 - totalAfter / totalBefore) * 100).toFixed(1) : '0.0';

  console.log('\n=== 批处理完成 ===');
  console.log(`转换完成: ${converted} 个 WebP${KEEP_ORIGINALS ? '' : `，清理原 PNG: ${removedOriginals} 个`}`);
  console.log(
    `总体积变化: ${(totalBefore / (1024 * 1024)).toFixed(2)} MB -> ${(totalAfter / (1024 * 1024)).toFixed(2)} MB (节省 ${savedMB} MB, -${totalRatio}%)`
  );
  console.log(`已同步更新 AssetLoader.ts 映射: ${updatedMappings} 处`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
