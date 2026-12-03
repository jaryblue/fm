#!/usr/bin/env node
/**
 * 美术资源风格一致性定量体检 + 接触表（Contact Sheet）生成脚本
 * 用法：
 *   node scripts/audit_art_style.mjs
 *
 * 输出：
 *   shots/art_audit/report.json         全量定量指标与 2.2σ 离群告警清单
 *   shots/art_audit/sheet_outliers.png  全部离群告警图拼接总览
 *   shots/art_audit/sheet_<group>.png   各分组接触表（带文件名标签）
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const ART_DIR = path.join(ROOT, 'apps', 'steam', 'assets', 'art');
const OUT_DIR = path.join(ROOT, 'shots', 'art_audit');
fs.mkdirSync(OUT_DIR, { recursive: true });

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
  const dirs = [
    '/tmp/pw-browsers',
    path.join(process.env.HOME || '', 'Library/Caches/ms-playwright'),
  ];
  for (const base of dirs) {
    if (!fs.existsSync(base)) continue;
    for (const d of fs.readdirSync(base)) {
      if (d.startsWith('chromium_headless_shell')) {
        const cand = path.join(base, d, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell');
        if (fs.existsSync(cand)) return cand;
      }
    }
  }
  return undefined;
}

// 从 AssetLoader.ts 读取全部在用注册资源
function loadRegisteredAssets() {
  const src = fs.readFileSync(path.join(ROOT, 'packages', 'game-ui', 'src', 'AssetLoader.ts'), 'utf8');
  const re = /^\s*([a-zA-Z0-9_]+)\s*:\s*['"](assets\/art\/[^'"]+)['"]/gm;
  const list = [];
  const seen = new Set();
  let m;
  while ((m = re.exec(src)) !== null) {
    const id = m[1];
    const rel = m[2].replace(/^assets\/art\//, '');
    if (seen.has(rel)) continue;
    seen.add(rel);
    const full = path.join(ART_DIR, rel);
    if (!fs.existsSync(full)) continue;
    let group = path.dirname(rel);
    if (group === '.') {
      if (id.startsWith('bg_') || id.startsWith('stadium_') || id.startsWith('pitch_') || id.startsWith('office_room')) group = 'root_bg';
      else if (id.startsWith('icon_') || id.startsWith('perk_') || id.startsWith('crest_') || id.startsWith('badge_')) group = 'root_icons';
      else if (id.startsWith('story_')) group = 'root_story';
      else group = 'root_props';
    }
    list.push({ id, rel, group });
  }
  return list;
}

const MIME = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

const { chromium } = loadPlaywright();
const execPath = findHeadlessShell();
const assets = loadRegisteredAssets();

const browser = await chromium.launch({
  ...(execPath ? { executablePath: execPath } : {}),
  headless: true,
  args: ['--single-process', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
});

const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
await page.route('http://art.audit/**', async route => {
  const url = new URL(route.request().url());
  if (url.pathname === '/') {
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body></body></html>' });
  }
  const rel = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
  const full = path.join(ART_DIR, rel);
  if (!full.startsWith(ART_DIR) || !fs.existsSync(full)) {
    return route.fulfill({ status: 404, body: 'Not Found' });
  }
  return route.fulfill({
    status: 200,
    contentType: MIME[path.extname(full).toLowerCase()] || 'application/octet-stream',
    body: fs.readFileSync(full),
  });
});

await page.goto('http://art.audit/', { waitUntil: 'domcontentloaded' });

// 1. 批量解码并计算风格指纹
const metrics = await page.evaluate(async (items) => {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const results = [];

  for (const it of items) {
    const img = new Image();
    img.src = `http://art.audit/${encodeURI(it.rel)}`;
    await new Promise((res) => { img.onload = res; img.onerror = res; });
    const w = img.naturalWidth || 0;
    const h = img.naturalHeight || 0;
    if (!w || !h) {
      results.push({ ...it, w: 0, h: 0, error: 'LOAD_FAIL' });
      continue;
    }
    const sw = Math.min(128, w);
    const sh = Math.max(1, Math.round((h / w) * sw));
    canvas.width = sw;
    canvas.height = sh;
    ctx.clearRect(0, 0, sw, sh);
    ctx.drawImage(img, 0, 0, sw, sh);
    const data = ctx.getImageData(0, 0, sw, sh).data;

    let opaque = 0;
    let satSum = 0;
    let warmSum = 0;
    let lumaSum = 0;
    let lumaSq = 0;
    let inkPx = 0;
    let minX = sw, maxX = -1, minY = sh, maxY = -1;

    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const idx = (y * sw + x) * 4;
        const a = data[idx + 3];
        if (a < 24) continue;
        opaque++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        const r = data[idx], g = data[idx + 1], b = data[idx + 2];
        const mx = Math.max(r, g, b);
        const mn = Math.min(r, g, b);
        const sat = mx === 0 ? 0 : ((mx - mn) / mx) * 100;
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        satSum += sat;
        warmSum += (r - b);
        lumaSum += luma;
        lumaSq += luma * luma;
        if (luma < 52) inkPx++;
      }
    }
    const total = sw * sh;
    const n = Math.max(1, opaque);
    const lumaMean = lumaSum / n;
    const lumaStd = Math.sqrt(Math.max(0, lumaSq / n - lumaMean * lumaMean));
    const alphaRatio = ((total - opaque) / total) * 100;
    const bboxFill = maxX >= minX ? (((maxX - minX + 1) * (maxY - minY + 1)) / total) * 100 : 0;

    results.push({
      ...it,
      w,
      h,
      aspect: Number((w / h).toFixed(2)),
      satMean: Number((satSum / n).toFixed(1)),
      warmth: Number((warmSum / n).toFixed(1)),
      lumaMean: Number(lumaMean.toFixed(1)),
      lumaStd: Number(lumaStd.toFixed(1)),
      inkRatio: Number(((inkPx / n) * 100).toFixed(1)),
      alphaRatio: Number(alphaRatio.toFixed(1)),
      bboxFill: Number(bboxFill.toFixed(1)),
    });
  }
  return results;
}, assets);

// 2. 分组计算均值/标准差并标记 2.2σ 离群点
const byGroup = {};
for (const m of metrics) {
  byGroup[m.group] = byGroup[m.group] || [];
  byGroup[m.group].push(m);
}

const statOf = (arr) => {
  const mean = arr.reduce((s, v) => s + v, 0) / Math.max(1, arr.length);
  const std = Math.sqrt(arr.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, arr.length));
  return { mean: Number(mean.toFixed(1)), std: Number(std.toFixed(1)) };
};

const groupSummary = {};
const outliers = [];

for (const [grp, list] of Object.entries(byGroup)) {
  const valid = list.filter(x => !x.error);
  const stats = {
    count: valid.length,
    satMean: statOf(valid.map(x => x.satMean)),
    warmth: statOf(valid.map(x => x.warmth)),
    lumaMean: statOf(valid.map(x => x.lumaMean)),
    inkRatio: statOf(valid.map(x => x.inkRatio)),
  };
  // 统计最常见宽高比
  const aspectCounts = {};
  for (const x of valid) aspectCounts[x.aspect] = (aspectCounts[x.aspect] || 0) + 1;
  const domAspect = Number(Object.entries(aspectCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 1);
  stats.domAspect = domAspect;
  groupSummary[grp] = stats;

  for (const x of valid) {
    const flags = [];
    const check = (key, label, minStd) => {
      const sd = Math.max(minStd, stats[key].std);
      const z = (x[key] - stats[key].mean) / sd;
      if (Math.abs(z) >= 2.2) {
        flags.push(`${label}${z > 0 ? '偏高' : '偏低'}(${x[key]} vs ${stats[key].mean})`);
      }
    };
    check('satMean', '饱和度', 6);
    check('warmth', '色温', 12);
    check('lumaMean', '亮度', 14);
    check('inkRatio', '墨线占比', 7);
    if (valid.length >= 6 && Math.abs(x.aspect - domAspect) > 0.25 && grp !== 'root_props' && grp !== 'root_bg') {
      flags.push(`比例异常(${x.w}x${x.h})`);
    }
    if (flags.length > 0) {
      outliers.push({ ...x, flags, severity: flags.length });
    }
  }
}

outliers.sort((a, b) => b.severity - a.severity || a.group.localeCompare(b.group));

// 3. 渲染接触表辅助函数（每张最多 40 格，超出自动分页或取样）
async function renderSheet(outName, title, items, cellW = 160, cellH = 140, cols = 6) {
  if (items.length === 0) return;
  const dataUrl = await page.evaluate(async ({ title, items, cellW, cellH, cols }) => {
    const pad = 16;
    const headerH = 44;
    const rows = Math.ceil(items.length / cols);
    const W = pad * 2 + cols * cellW;
    const H = headerH + pad + rows * cellH;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#121916';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#F3EFE6';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(title, pad, 28);

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = pad + col * cellW;
      const y = headerH + row * cellH;

      ctx.fillStyle = '#1C2622';
      ctx.fillRect(x + 4, y + 4, cellW - 8, cellH - 8);
      ctx.strokeStyle = it.flags?.length ? '#EF4444' : '#33413B';
      ctx.lineWidth = it.flags?.length ? 2 : 1;
      ctx.strokeRect(x + 4, y + 4, cellW - 8, cellH - 8);

      const img = new Image();
      img.src = `http://art.audit/${encodeURI(it.rel)}`;
      await new Promise(res => { img.onload = res; img.onerror = res; });
      const boxW = cellW - 18;
      const boxH = cellH - 44;
      if (img.naturalWidth && img.naturalHeight) {
        const sc = Math.min(boxW / img.naturalWidth, boxH / img.naturalHeight);
        const dw = img.naturalWidth * sc;
        const dh = img.naturalHeight * sc;
        ctx.drawImage(img, x + 9 + (boxW - dw) / 2, y + 8 + (boxH - dh) / 2, dw, dh);
      }

      ctx.fillStyle = '#E2E8F0';
      ctx.font = '11px monospace';
      const shortName = it.id.length > 21 ? it.id.slice(0, 20) + '…' : it.id;
      ctx.fillText(shortName, x + 9, y + cellH - 22);
      if (it.flags?.length) {
        ctx.fillStyle = '#FCA5A5';
        ctx.font = '10px sans-serif';
        const tag = it.flags[0].slice(0, 22);
        ctx.fillText(tag, x + 9, y + cellH - 9);
      } else {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '10px monospace';
        ctx.fillText(`S:${it.satMean} W:${it.warmth} I:${it.inkRatio}%`, x + 9, y + cellH - 9);
      }
    }
    return canvas.toDataURL('image/png');
  }, { title, items, cellW, cellH, cols });

  const b64 = dataUrl.replace(/^data:image\/png;base64,/, '');
  fs.writeFileSync(path.join(OUT_DIR, outName), Buffer.from(b64, 'base64'));
}

await renderSheet('sheet_outliers.png', `Style Outliers (${outliers.length} / ${metrics.length} active assets)`, outliers.slice(0, 48), 185, 150, 6);
for (const [grp, list] of Object.entries(byGroup)) {
  // 对超大组抽样前 36 张用于风格巡检
  await renderSheet(`sheet_${grp}.png`, `Group: ${grp} (${list.length} assets)`, list.slice(0, 36), 175, 145, 6);
}

await browser.close();

const report = {
  totalActive: metrics.length,
  outlierCount: outliers.length,
  groupSummary,
  outliers: outliers.map(o => ({ id: o.id, rel: o.rel, group: o.group, size: `${o.w}x${o.h}`, satMean: o.satMean, warmth: o.warmth, lumaMean: o.lumaMean, inkRatio: o.inkRatio, flags: o.flags })),
};
fs.writeFileSync(path.join(OUT_DIR, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ totalActive: report.totalActive, outlierCount: report.outlierCount, groupSummary, topOutliers: report.outliers.slice(0, 25) }, null, 2));
