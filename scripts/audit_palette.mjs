#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const SCAN_DIRS = [
  path.join(ROOT, 'packages'),
  path.join(ROOT, 'apps'),
];

// P6-3 明确禁止的旧色板（不得在任何非 Theme.ts 源码中回潮）
const FORBIDDEN_HEX = new Set(['#F2B705', '#2EB872', '#161E29']);

// P6-3 + 渲染红线：禁止在渲染循环中直接使用 ctx.filter（性能抖动与跨平台不一致）
const CTX_FILTER_RE = /\bctx\.filter\s*=/;
const HEX_RE = /#[0-9a-fA-F]{6}\b/g;

// 豁免文件：主题定义本体、音频/数据表/非 UI 静态配置
const HEX_COUNT_EXEMPT = new Set([
  'packages/game-ui/src/Theme.ts',
]);

// 当前硬编码 hex 基线（已收口 screens 层精确匹配项；只允许下降，不允许回涨）
const MAX_HARDCODED_HEX_TOTAL = 2470;
const MAX_HARDCODED_HEX_SCREENS = 1290;

function walkTsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkTsFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
      out.push(full);
    }
  }
  return out;
}

const files = SCAN_DIRS.flatMap(d => walkTsFiles(d));
const forbiddenHits = [];
const filterHits = [];
let totalHexCount = 0;
let screensHexCount = 0;

for (const file of files) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const content = fs.readFileSync(file, 'utf-8');
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*')) continue;

    if (CTX_FILTER_RE.test(line)) {
      filterHits.push(`${rel}:${i + 1}: ${trimmed}`);
    }

    const matches = line.match(HEX_RE);
    if (!matches) continue;
    for (const rawHex of matches) {
      const upper = rawHex.toUpperCase();
      if (FORBIDDEN_HEX.has(upper)) {
        forbiddenHits.push(`${rel}:${i + 1}: forbidden color ${upper}`);
      }
      if (!HEX_COUNT_EXEMPT.has(rel)) {
        totalHexCount++;
        if (rel.startsWith('packages/game-ui/src/screens/')) {
          screensHexCount++;
        }
      }
    }
  }
}

let failed = false;

if (forbiddenHits.length > 0) {
  failed = true;
  console.error(`[audit_palette] FAIL: Found ${forbiddenHits.length} forbidden legacy palette color(s):`);
  for (const hit of forbiddenHits.slice(0, 20)) console.error(`  - ${hit}`);
}

if (filterHits.length > 0) {
  failed = true;
  console.error(`[audit_palette] FAIL: Found ${filterHits.length} disallowed ctx.filter usage(s):`);
  for (const hit of filterHits.slice(0, 20)) console.error(`  - ${hit}`);
}

if (totalHexCount > MAX_HARDCODED_HEX_TOTAL) {
  failed = true;
  console.error(
    `[audit_palette] FAIL: Total hardcoded hex count (${totalHexCount}) exceeds baseline (${MAX_HARDCODED_HEX_TOTAL}). Use THEME tokens instead.`
  );
}

if (screensHexCount > MAX_HARDCODED_HEX_SCREENS) {
  failed = true;
  console.error(
    `[audit_palette] FAIL: Screen hardcoded hex count (${screensHexCount}) exceeds baseline (${MAX_HARDCODED_HEX_SCREENS}). Use THEME tokens instead.`
  );
}

if (failed) {
  process.exit(1);
}

console.log(
  `[audit_palette] PASS: 0 forbidden colors, 0 ctx.filter, hardcoded hex total=${totalHexCount}/${MAX_HARDCODED_HEX_TOTAL}, screens=${screensHexCount}/${MAX_HARDCODED_HEX_SCREENS}`
);
