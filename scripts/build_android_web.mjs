import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const srcDir = path.join(root, 'apps', 'steam');
const outDir = path.join(root, 'apps', 'android-www');
const packArg = process.argv.find(a => a.startsWith('--pack='));
const packMode = packArg ? packArg.split('=')[1] : 'full';

if (packMode !== 'full' && packMode !== 'minimal') {
  console.error(`Unknown --pack=${packMode}. Expected --pack=full or --pack=minimal`);
  process.exit(1);
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const file of ['index.html', 'manifest.webmanifest', 'steam.bundle.js', 'engine.iife.js', 'ota-config.json', 'ota-manifest.json', 'ota-native.js']) {
  const src = path.join(srcDir, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(outDir, file));
  }
}

function copyDirFiltered(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === '.DS_Store') continue;
    const sp = path.join(src, entry.name);
    const dp = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirFiltered(sp, dp);
    } else {
      fs.copyFileSync(sp, dp);
    }
  }
}

function getCoreAssetRelPaths() {
  const loaderPath = path.join(root, 'packages', 'game-ui', 'src', 'AssetLoader.ts');
  const code = fs.readFileSync(loaderPath, 'utf8');
  const coreMatch = code.match(/const CORE_PRELOAD_ASSETS:\s*ArtAssetId\[\]\s*=\s*\[([\s\S]*?)\];/);
  const coreIds = coreMatch
    ? Array.from(coreMatch[1].matchAll(/'([^']+)'/g)).map(m => m[1])
    : [];

  const manifestMatch = code.match(/export const ART_MANIFEST:\s*Record<ArtAssetId,\s*string>\s*=\s*\{([\s\S]*?)\};/);
  const manifestMap = new Map();
  if (manifestMatch) {
    for (const m of manifestMatch[1].matchAll(/([a-zA-Z0-9_]+)\s*:\s*'([^']+)'/g)) {
      manifestMap.set(m[1], m[2]);
    }
  }

  const rels = new Set([
    'assets/art/app_icon.png',
    'assets/audio/bgm/glam_rock_anthem.m4a',
    'assets/audio/bgm/nostalgic_rock_ballad.m4a',
  ]);
  for (const id of coreIds) {
    const rel = manifestMap.get(id);
    if (rel) rels.add(rel);
  }
  return Array.from(rels);
}

const SKIP_FILES = new Set(['.DS_Store', 'Thumbs.db', 'ota-files.json']);

function collectFiles(rootDir, currentDir = rootDir, acc = []) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (SKIP_FILES.has(entry.name)) continue;
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(rootDir, fullPath, acc);
    } else if (entry.isFile()) {
      const relPath = path.relative(rootDir, fullPath).split(path.sep).join('/');
      acc.push({ relPath, fullPath });
    }
  }
  return acc;
}

function writeBaselineFilesManifest(targetDir, mode) {
  const manifestPath = path.join(targetDir, 'ota-manifest.json');
  if (!fs.existsSync(manifestPath)) return;
  const baseManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const fileEntries = collectFiles(targetDir);
  const filesMap = {};
  let totalBytes = 0;
  for (const { relPath, fullPath } of fileEntries) {
    const buf = fs.readFileSync(fullPath);
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    filesMap[relPath] = { sha256, size: buf.length };
    totalBytes += buf.length;
  }
  const filesManifestStr =
    JSON.stringify(
      {
        version: baseManifest.version || baseManifest.hash,
        hash: baseManifest.hash,
        packMode: mode,
        totalFiles: fileEntries.length,
        totalBytes,
        files: filesMap,
      },
      null,
      2
    ) + '\n';
  fs.writeFileSync(path.join(targetDir, 'ota-files.json'), filesManifestStr, 'utf8');
  if (mode === 'full') {
    fs.writeFileSync(path.join(srcDir, 'ota-files.json'), filesManifestStr, 'utf8');
  }
}

function dirStats(dir) {
  let files = 0;
  let bytes = 0;
  if (!fs.existsSync(dir)) return { files, bytes };
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = dirStats(p);
      files += sub.files;
      bytes += sub.bytes;
    } else {
      files += 1;
      bytes += fs.statSync(p).size;
    }
  }
  return { files, bytes };
}

if (packMode === 'full') {
  copyDirFiltered(path.join(srcDir, 'assets'), path.join(outDir, 'assets'));
} else {
  for (const rel of getCoreAssetRelPaths()) {
    const sp = path.join(srcDir, rel);
    const dp = path.join(outDir, rel);
    if (fs.existsSync(sp)) {
      fs.mkdirSync(path.dirname(dp), { recursive: true });
      fs.copyFileSync(sp, dp);
    }
  }
}

writeBaselineFilesManifest(outDir, packMode);

const stats = dirStats(outDir);
console.log(
  `Synced Android web assets [${packMode}] to ${outDir}: ${stats.files} files, ${(stats.bytes / 1024 / 1024).toFixed(2)} MB`
);
