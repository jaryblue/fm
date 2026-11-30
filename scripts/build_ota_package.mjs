import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const WWW_DIR = path.join(ROOT, 'apps', 'android-www');
const STEAM_DIR = path.join(ROOT, 'apps', 'steam');
const OUT_DIR = path.join(ROOT, 'dist-ota');
const MANIFEST_SRC = path.join(WWW_DIR, 'ota-manifest.json');
const packArg = process.argv.find(a => a.startsWith('--pack='));
const packMode = packArg ? packArg.split('=')[1] : 'full';
const ZIP_NAME = packMode === 'minimal' ? 'ota-bundle-minimal.zip' : 'ota-bundle.zip';
const FILES_MANIFEST_NAME = packMode === 'minimal' ? 'ota-files-minimal.json' : 'ota-files.json';
const MANIFEST_OUT_NAME = packMode === 'minimal' ? 'ota-manifest-minimal.json' : 'ota-manifest.json';
const ZIP_PATH = path.join(OUT_DIR, ZIP_NAME);

if (!fs.existsSync(WWW_DIR) || !fs.existsSync(MANIFEST_SRC)) {
  console.error('Missing apps/android-www or ota-manifest.json. Run npm run android:sync first.');
  process.exit(1);
}

const SKIP_BASENAMES = new Set(['.DS_Store', 'Thumbs.db', 'ota-files.json']);

function collectFiles(rootDir, currentDir = rootDir, acc = []) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (SKIP_BASENAMES.has(entry.name)) continue;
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

fs.mkdirSync(OUT_DIR, { recursive: true });
if (fs.existsSync(ZIP_PATH)) fs.rmSync(ZIP_PATH);

const baseManifest = JSON.parse(fs.readFileSync(MANIFEST_SRC, 'utf8'));

// 1. 生成文件级 SHA-256 清单（ota-files.json），在打包 zip 之前写入 apps/android-www/
//    这样新装 APK、完整 zip 以及桌面端内置目录都能拥有本地基线，后续可走差量 OTA
const fileEntries = collectFiles(WWW_DIR);
const filesMap = {};
let totalBytes = 0;
for (const { relPath, fullPath } of fileEntries) {
  const buf = fs.readFileSync(fullPath);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  filesMap[relPath] = { sha256, size: buf.length };
  totalBytes += buf.length;
}

const filesManifestObj = {
  version: baseManifest.version || baseManifest.hash,
  hash: baseManifest.hash,
  packMode,
  totalFiles: fileEntries.length,
  totalBytes,
  files: filesMap,
};
const filesManifestStr = JSON.stringify(filesManifestObj, null, 2) + '\n';
const filesManifestBuf = Buffer.from(filesManifestStr, 'utf8');
const filesSha256 = crypto.createHash('sha256').update(filesManifestBuf).digest('hex');

const ANDROID_ASSETS_PUBLIC_DIR = path.join(ROOT, 'android', 'app', 'src', 'main', 'assets', 'public');

fs.writeFileSync(path.join(WWW_DIR, 'ota-files.json'), filesManifestStr, 'utf8');
fs.writeFileSync(path.join(OUT_DIR, FILES_MANIFEST_NAME), filesManifestStr, 'utf8');
if (packMode === 'full' && fs.existsSync(STEAM_DIR)) {
  fs.writeFileSync(path.join(STEAM_DIR, 'ota-files.json'), filesManifestStr, 'utf8');
}
if (packMode === 'full' && fs.existsSync(ANDROID_ASSETS_PUBLIC_DIR)) {
  fs.writeFileSync(path.join(ANDROID_ASSETS_PUBLIC_DIR, 'ota-files.json'), filesManifestStr, 'utf8');
}

// 2. 打包完整 zip（向后兼容旧版客户端 + 作为差量失败时的兜底）
execFileSync('/usr/bin/zip', ['-rq', ZIP_PATH, '.'], { cwd: WWW_DIR });

const zipBuf = fs.readFileSync(ZIP_PATH);
const zipSha256 = crypto.createHash('sha256').update(zipBuf).digest('hex');

// 3. 输出扩展后的 ota-manifest.json（保留旧字段，新增差量字段）
const fullManifest = {
  ...baseManifest,
  packMode,
  bundleZip: ZIP_NAME,
  zipSha256,
  zipSize: zipBuf.length,
  filesManifest: FILES_MANIFEST_NAME,
  filesBaseUrl: 'files',
  filesSha256,
  totalFiles: fileEntries.length,
  totalBytes,
  updatedAt: new Date().toISOString(),
};

fs.writeFileSync(path.join(OUT_DIR, MANIFEST_OUT_NAME), JSON.stringify(fullManifest, null, 2) + '\n', 'utf8');
console.log(
  `Built OTA package [${packMode}]: ${ZIP_PATH} (${(zipBuf.length / 1024 / 1024).toFixed(2)} MB, ` +
  `zipSha256=${zipSha256.slice(0, 12)}..., files=${fileEntries.length}, ` +
  `filesSha256=${filesSha256.slice(0, 12)}...)`
);
