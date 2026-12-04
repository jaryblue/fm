import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const BRAND_DIR = path.join(ROOT, 'brand-vi');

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

function readSvgDataUrl(filename) {
  const fullPath = path.join(BRAND_DIR, filename);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing brand-vi SVG: ${fullPath}`);
  }
  const b64 = fs.readFileSync(fullPath).toString('base64');
  return `data:image/svg+xml;base64,${b64}`;
}

function saveDataUrl(dataUrl, outPath) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const b64 = dataUrl.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
  fs.writeFileSync(outPath, Buffer.from(b64, 'base64'));
}

const svgs = {
  logoZh: readSvgDataUrl('01_logo_zh.svg'),
  logoEn: readSvgDataUrl('02_logo_en.svg'),
  emblem: readSvgDataUrl('03_emblem_crest.svg'),
  appIcon: readSvgDataUrl('04_app_icon.svg'),
  capsuleZh: readSvgDataUrl('07_steam_capsule_zh.svg'),
  capsuleEn: readSvgDataUrl('08_steam_capsule_en.svg'),
  socialBanner: readSvgDataUrl('09_social_banner.svg'),
};

const androidDensities = [
  { folder: 'mipmap-mdpi', legSize: 48, fgSize: 108 },
  { folder: 'mipmap-hdpi', legSize: 72, fgSize: 162 },
  { folder: 'mipmap-xhdpi', legSize: 96, fgSize: 216 },
  { folder: 'mipmap-xxhdpi', legSize: 144, fgSize: 324 },
  { folder: 'mipmap-xxxhdpi', legSize: 192, fgSize: 432 },
];

const androidSplashes = [
  { folder: 'drawable', w: 480, h: 320 },
  { folder: 'drawable-land-mdpi', w: 480, h: 320 },
  { folder: 'drawable-land-hdpi', w: 800, h: 480 },
  { folder: 'drawable-land-xhdpi', w: 1280, h: 720 },
  { folder: 'drawable-land-xxhdpi', w: 1600, h: 960 },
  { folder: 'drawable-land-xxxhdpi', w: 1920, h: 1280 },
  { folder: 'drawable-port-mdpi', w: 320, h: 480 },
  { folder: 'drawable-port-hdpi', w: 480, h: 800 },
  { folder: 'drawable-port-xhdpi', w: 720, h: 1280 },
  { folder: 'drawable-port-xxhdpi', w: 960, h: 1600 },
  { folder: 'drawable-port-xxxhdpi', w: 1280, h: 1920 },
];

const { chromium } = loadPlaywright();
const browser = await chromium.launch({
  ...(findHeadlessShell() ? { executablePath: findHeadlessShell() } : {}),
  headless: true,
  args: ['--single-process', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
});

const page = await browser.newPage({ viewport: { width: 1920, height: 1280 } });

const rendered = await page.evaluate(
  async ({ svgs, androidDensities, androidSplashes }) => {
    async function loadImage(src) {
      const img = new Image();
      img.decoding = 'sync';
      img.src = src;
      await new Promise((res, rej) => {
        img.onload = res;
        img.onerror = rej;
      });
      return img;
    }

    const imgs = {
      logoZh: await loadImage(svgs.logoZh),
      logoEn: await loadImage(svgs.logoEn),
      emblem: await loadImage(svgs.emblem),
      appIcon: await loadImage(svgs.appIcon),
      capsuleZh: await loadImage(svgs.capsuleZh),
      capsuleEn: await loadImage(svgs.capsuleEn),
      socialBanner: await loadImage(svgs.socialBanner),
    };

    function makeCanvas(w, h) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      return [c, ctx];
    }

    function renderDirect(img, w, h, mime = 'image/png', quality = 0.95, bgColor = null) {
      const [c, ctx] = makeCanvas(w, h);
      if (bgColor) {
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);
      return c.toDataURL(mime, quality);
    }

    // 1. Game logos & emblem (WebP)
    const gameLogoZh = renderDirect(imgs.logoZh, 1280, 431, 'image/webp', 0.95);
    const gameLogoEn = renderDirect(imgs.logoEn, 1280, 431, 'image/webp', 0.95);
    const gameLogoEmblem = renderDirect(imgs.emblem, 512, 512, 'image/webp', 0.95);

    // 2. App icons (Web/Win/Linux 512px & macOS HIG 1024px with safe margin + drop shadow)
    const appIcon512 = renderDirect(imgs.appIcon, 512, 512, 'image/png');

    const [cMac, ctxMac] = makeCanvas(1024, 1024);
    ctxMac.save();
    ctxMac.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctxMac.shadowBlur = 28;
    ctxMac.shadowOffsetY = 14;
    const macSize = 840;
    const macPad = (1024 - macSize) / 2;
    ctxMac.drawImage(imgs.appIcon, macPad, macPad, macSize, macSize);
    ctxMac.restore();
    const appIconMac1024 = cMac.toDataURL('image/png');

    // 3. Android launcher icons across 5 densities
    const androidIcons = {};
    for (const d of androidDensities) {
      // Legacy square/squircle launcher
      const leg = renderDirect(imgs.appIcon, d.legSize, d.legSize, 'image/png');

      // Round launcher: circular clip with #0A1A14 base and slightly inset app icon
      const [cRound, ctxRound] = makeCanvas(d.legSize, d.legSize);
      ctxRound.save();
      ctxRound.beginPath();
      ctxRound.arc(d.legSize / 2, d.legSize / 2, d.legSize / 2, 0, Math.PI * 2);
      ctxRound.clip();
      ctxRound.fillStyle = '#0A1A14';
      ctxRound.fillRect(0, 0, d.legSize, d.legSize);
      const rInset = Math.round(d.legSize * 0.04);
      ctxRound.drawImage(imgs.appIcon, rInset, rInset, d.legSize - rInset * 2, d.legSize - rInset * 2);
      ctxRound.restore();
      const round = cRound.toDataURL('image/png');

      // Adaptive foreground: crest centered inside 62% safe zone on transparent canvas
      const [cFg, ctxFg] = makeCanvas(d.fgSize, d.fgSize);
      const glow = ctxFg.createRadialGradient(
        d.fgSize * 0.5,
        d.fgSize * 0.5,
        d.fgSize * 0.04,
        d.fgSize * 0.5,
        d.fgSize * 0.5,
        d.fgSize * 0.34
      );
      glow.addColorStop(0, 'rgba(212, 163, 62, 0.18)');
      glow.addColorStop(0.65, 'rgba(17, 41, 32, 0.08)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctxFg.fillStyle = glow;
      ctxFg.fillRect(0, 0, d.fgSize, d.fgSize);
      const crestSz = Math.round(d.fgSize * 0.62);
      const crestOff = Math.round((d.fgSize - crestSz) / 2);
      ctxFg.drawImage(imgs.emblem, crestOff, crestOff, crestSz, crestSz);
      const fg = cFg.toDataURL('image/png');

      androidIcons[d.folder] = { leg, round, fg };
    }

    // 4. Android native splash screens (all 11 densities/orientations)
    const splashes = {};
    for (const s of androidSplashes) {
      const [c, ctx] = makeCanvas(s.w, s.h);
      // Brand pine green radial background
      const bg = ctx.createRadialGradient(s.w * 0.5, s.h * 0.48, Math.min(s.w, s.h) * 0.05, s.w * 0.5, s.h * 0.5, Math.max(s.w, s.h) * 0.68);
      bg.addColorStop(0, '#122C22');
      bg.addColorStop(0.55, '#0A1A14');
      bg.addColorStop(1, '#07120E');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, s.w, s.h);

      // Subtle tactical pitch center line & circle
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 239, 228, 0.06)';
      ctx.lineWidth = Math.max(1.5, Math.min(s.w, s.h) * 0.003);
      if (s.w >= s.h) {
        ctx.beginPath();
        ctx.moveTo(s.w / 2, 0);
        ctx.lineTo(s.w / 2, s.h);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(0, s.h / 2);
        ctx.lineTo(s.w, s.h / 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(s.w / 2, s.h / 2, Math.min(s.w, s.h) * 0.28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const logoAspect = 1280 / 431;
      if (s.w >= s.h) {
        // Landscape: centered primary Chinese logo
        let lw = s.w * 0.58;
        let lh = lw / logoAspect;
        if (lh > s.h * 0.42) {
          lh = s.h * 0.42;
          lw = lh * logoAspect;
        }
        ctx.drawImage(imgs.logoZh, (s.w - lw) / 2, (s.h - lh) / 2, lw, lh);
      } else {
        // Portrait: emblem crest on top + primary logo below
        const crestSz = Math.min(s.w * 0.34, s.h * 0.22);
        let lw = s.w * 0.78;
        let lh = lw / logoAspect;
        const gap = Math.round(s.h * 0.032);
        const totalH = crestSz + gap + lh;
        const topY = (s.h - totalH) / 2;
        ctx.drawImage(imgs.emblem, (s.w - crestSz) / 2, topY, crestSz, crestSz);
        ctx.drawImage(imgs.logoZh, (s.w - lw) / 2, topY + crestSz + gap, lw, lh);
      }
      splashes[s.folder] = c.toDataURL('image/png');
    }

    // 5. Promo & OG banners
    const ogBannerJpg = renderDirect(imgs.socialBanner, 1500, 500, 'image/jpeg', 0.92, '#0A1A14');
    const steamCapsuleZh = renderDirect(imgs.capsuleZh, 1232, 706, 'image/png');
    const steamCapsuleEn = renderDirect(imgs.capsuleEn, 1232, 706, 'image/png');
    const socialBannerPng = renderDirect(imgs.socialBanner, 1500, 500, 'image/png');

    return {
      gameLogoZh,
      gameLogoEn,
      gameLogoEmblem,
      appIcon512,
      appIconMac1024,
      androidIcons,
      splashes,
      ogBannerJpg,
      steamCapsuleZh,
      steamCapsuleEn,
      socialBannerPng,
    };
  },
  { svgs, androidDensities, androidSplashes }
);

await browser.close();

// Write game assets (apps/steam/assets/art/)
const steamArtDir = path.join(ROOT, 'apps', 'steam', 'assets', 'art');
saveDataUrl(rendered.gameLogoZh, path.join(steamArtDir, 'game_logo.webp'));
saveDataUrl(rendered.gameLogoEn, path.join(steamArtDir, 'game_logo_en.webp'));
saveDataUrl(rendered.gameLogoEmblem, path.join(steamArtDir, 'game_logo_emblem.webp'));
saveDataUrl(rendered.appIcon512, path.join(steamArtDir, 'app_icon.png'));
saveDataUrl(rendered.appIconMac1024, path.join(steamArtDir, 'app_icon_mac.png'));

// Write landing assets (apps/landing/assets/)
const landingAssetsDir = path.join(ROOT, 'apps', 'landing', 'assets');
saveDataUrl(rendered.gameLogoZh, path.join(landingAssetsDir, 'game_logo.webp'));
saveDataUrl(rendered.appIcon512, path.join(landingAssetsDir, 'app_icon.png'));
saveDataUrl(rendered.ogBannerJpg, path.join(landingAssetsDir, 'og_banner.jpg'));

// Write Android mipmap icons & splashes
const resDir = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');
for (const d of androidDensities) {
  const dir = path.join(resDir, d.folder);
  if (!fs.existsSync(dir)) continue;
  saveDataUrl(rendered.androidIcons[d.folder].leg, path.join(dir, 'ic_launcher.png'));
  saveDataUrl(rendered.androidIcons[d.folder].round, path.join(dir, 'ic_launcher_round.png'));
  saveDataUrl(rendered.androidIcons[d.folder].fg, path.join(dir, 'ic_launcher_foreground.png'));
}
for (const s of androidSplashes) {
  const dir = path.join(resDir, s.folder);
  if (!fs.existsSync(dir)) continue;
  saveDataUrl(rendered.splashes[s.folder], path.join(dir, 'splash.png'));
}

// Write release promo assets (docs/release-assets/)
const releaseDir = path.join(ROOT, 'docs', 'release-assets');
saveDataUrl(rendered.steamCapsuleZh, path.join(releaseDir, 'steam_capsule_zh.png'));
saveDataUrl(rendered.steamCapsuleEn, path.join(releaseDir, 'steam_capsule_en.png'));
saveDataUrl(rendered.socialBannerPng, path.join(releaseDir, 'social_banner.png'));

console.log('Successfully generated all brand-vi logos, icons, Android splashes, landing assets, and release banners.');
