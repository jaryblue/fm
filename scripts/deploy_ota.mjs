#!/usr/bin/env node
/**
 * FM-League OTA（支持文件级差量）+ 网页版一键双端发版
 *
 * 用法：
 *   npm run deploy:ota               # 同步散文件(files/) + 完整/最小 zip + manifest + 网页版
 *   npm run deploy:ota -- --diff-only # 仅 rsync 增量散文件 + 清单（跳过上传 80MB zip，秒级发版）
 *   npm run deploy:ota -- --ota-only  # 仅更新 OTA，跳过网页版同步
 *   npm run deploy:ota -- --use-built # 跳过重建，直接发布 dist-ota/ 与 apps/android-www/ 中已验证产物
 *
 * 关键约束：
 * 1. 严格顺序：先 rsync 散文件(files/) & 上传 ota-files*.json & (可选)zip，最后才传 ota-manifest*.json
 * 2. 逐文件 scp + 立即 stat/sha256 核验
 * 3. 网页版直接从远端已校验的 ${REMOTE_DIR}/files/ 增量 rsync，并保留宝塔 .user.ini / .well-known
 * 4. 线上烟测在服务器端执行，绕开本机被污染的 DNS
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const WWW_DIR = path.join(ROOT, 'apps', 'android-www');
const OUT_DIR = path.join(ROOT, 'dist-ota');
const ZIP_PATH = path.join(OUT_DIR, 'ota-bundle.zip');
const MANIFEST_PATH = path.join(OUT_DIR, 'ota-manifest.json');
const FILES_MANIFEST_PATH = path.join(OUT_DIR, 'ota-files.json');
const MIN_ZIP_PATH = path.join(OUT_DIR, 'ota-bundle-minimal.zip');
const MIN_MANIFEST_PATH = path.join(OUT_DIR, 'ota-manifest-minimal.json');
const MIN_FILES_MANIFEST_PATH = path.join(OUT_DIR, 'ota-files-minimal.json');

const SERVER = process.env.FM_OTA_HOST || 'root@101.43.29.170';
const SSH_PORT = process.env.FM_SSH_PORT || '';
const REMOTE_DIR = '/www/wwwroot/fm-ota';
const REMOTE_FILES_DIR = `${REMOTE_DIR}/files`;
const PUBLIC_BASE = 'https://iisliu.cloud/fm-ota';
const WEB_REMOTE_DIR = process.env.FM_WEB_DIR || '/www/wwwroot/fm';
const WEB_PUBLIC_BASE = process.env.FM_WEB_URL || 'https://iisliu.cloud/fm';
const OTA_ONLY = process.argv.includes('--ota-only');
const USE_BUILT = process.argv.includes('--use-built');
const DIFF_ONLY = process.argv.includes('--diff-only');

function run(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { stdio: 'inherit', ...opts });
}

function runCapture(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { encoding: 'utf8', ...opts }).trim();
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function fail(msg) {
  console.error(`\n[发版失败] ${msg}`);
  process.exit(1);
}

function sshArgs() {
  return ['-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=accept-new', '-o', 'ConnectTimeout=15', ...(SSH_PORT ? ['-p', SSH_PORT] : [])];
}

function ssh(script) {
  return runCapture('ssh', [...sshArgs(), SERVER, script]);
}

function scp(local, remote) {
  const portArgs = SSH_PORT ? ['-P', SSH_PORT] : [];
  run('scp', ['-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=accept-new', '-o', 'ConnectTimeout=15', ...portArgs, '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=4', local, `${SERVER}:${remote}`]);
}

function rsyncDir(localDir, remoteDir) {
  const sshCmd = `ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 -o ServerAliveInterval=15 -o ServerAliveCountMax=4${SSH_PORT ? ` -p ${SSH_PORT}` : ''}`;
  run('rsync', [
    '-az',
    '--delete',
    '--exclude=.DS_Store',
    '-e',
    sshCmd,
    `${localDir.replace(/\/+$/, '')}/`,
    `${SERVER}:${remoteDir.replace(/\/+$/, '')}/`,
  ]);
}

function uploadAtomicWithRetry(localPath, remoteName, expectedSize, expectedSha) {
  const tmpRemote = `${REMOTE_DIR}/.${remoteName}.uploading`;
  const finalRemote = `${REMOTE_DIR}/${remoteName}`;
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      if (attempt > 1) {
        console.log(`  重试上传 ${remoteName} (${attempt}/${maxAttempts}) …`);
      } else {
        console.log(`上传 ${remoteName} …`);
      }
      scp(localPath, tmpRemote);
      const rSize = Number(ssh(`stat -c %s ${tmpRemote}`));
      if (rSize !== expectedSize) {
        throw new Error(`大小不符：本地 ${expectedSize} vs 远端 ${rSize}`);
      }
      if (expectedSha) {
        const rSha = ssh(`sha256sum ${tmpRemote} | cut -d" " -f1`);
        if (rSha !== expectedSha) {
          throw new Error(`SHA-256 不符：本地 ${expectedSha} vs 远端 ${rSha}`);
        }
      }
      ssh(`mv -f ${tmpRemote} ${finalRemote}`);
      console.log(`  ${remoteName} 核验通过（${rSize} B）`);
      return;
    } catch (err) {
      try {
        ssh(`rm -f ${tmpRemote}`);
      } catch {}
      if (attempt === maxAttempts) {
        fail(`${remoteName} 上传失败（已重试 ${maxAttempts} 次）：${err instanceof Error ? err.message : String(err)}`);
      }
      console.warn(`  [警告] ${remoteName} 第 ${attempt} 次校验未通过：${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

const TOTAL_STEPS = OTA_ONLY ? 5 : 6;

// ---------- 1. 构建 ----------
if (USE_BUILT) {
  console.log(`\n=== 1/${TOTAL_STEPS} 跳过构建（--use-built），使用 dist-ota/ 已验证产物 ===`);
  console.log(`  注意：发布的是本地现有产物，请确保它与目标版本一致（见下方 manifest 校验）`);
} else {
  console.log(`\n=== 1/${TOTAL_STEPS} 构建 OTA（差量清单 + 完整包 + 最小包）& 网页包 ===`);
  run('npm', ['run', 'build:ota'], { cwd: ROOT });
}

if (!fs.existsSync(WWW_DIR) || !fs.existsSync(path.join(WWW_DIR, 'index.html'))) {
  fail('构建产物缺失：apps/android-www/index.html');
}
if (!fs.existsSync(MANIFEST_PATH) || !fs.existsSync(FILES_MANIFEST_PATH)) {
  fail('构建产物缺失：dist-ota/ota-manifest.json 或 ota-files.json');
}
if (!fs.existsSync(MIN_MANIFEST_PATH) || !fs.existsSync(MIN_FILES_MANIFEST_PATH)) {
  fail('构建产物缺失：dist-ota/ota-manifest-minimal.json 或 ota-files-minimal.json');
}
if (!DIFF_ONLY && (!fs.existsSync(ZIP_PATH) || !fs.existsSync(MIN_ZIP_PATH))) {
  fail('构建产物缺失：dist-ota/ota-bundle.zip 或 ota-bundle-minimal.zip');
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
const localFilesSha = sha256(FILES_MANIFEST_PATH);
const localFilesSize = fs.statSync(FILES_MANIFEST_PATH).size;
if (manifest.filesSha256 && manifest.filesSha256 !== localFilesSha) {
  fail(`manifest.filesSha256 与 ota-files.json 不符：${manifest.filesSha256} vs ${localFilesSha}`);
}

const minManifest = JSON.parse(fs.readFileSync(MIN_MANIFEST_PATH, 'utf8'));
const localMinFilesSha = sha256(MIN_FILES_MANIFEST_PATH);
const localMinFilesSize = fs.statSync(MIN_FILES_MANIFEST_PATH).size;
if (minManifest.filesSha256 && minManifest.filesSha256 !== localMinFilesSha) {
  fail(`minimal manifest.filesSha256 与 ota-files-minimal.json 不符：${minManifest.filesSha256} vs ${localMinFilesSha}`);
}

let localZipSha = '';
let localZipSize = 0;
let localMinZipSha = '';
let localMinZipSize = 0;

if (!DIFF_ONLY) {
  localZipSha = sha256(ZIP_PATH);
  localZipSize = fs.statSync(ZIP_PATH).size;
  if (manifest.zipSha256 && manifest.zipSha256 !== localZipSha) {
    fail(`manifest.zipSha256 与实际 zip 不符：${manifest.zipSha256} vs ${localZipSha}`);
  }
  if (manifest.zipSize && manifest.zipSize !== localZipSize) {
    fail(`manifest.zipSize 与实际 zip 不符：${manifest.zipSize} vs ${localZipSize}`);
  }

  localMinZipSha = sha256(MIN_ZIP_PATH);
  localMinZipSize = fs.statSync(MIN_ZIP_PATH).size;
  if (minManifest.zipSha256 && minManifest.zipSha256 !== localMinZipSha) {
    fail(`minimal manifest.zipSha256 与实际 zip 不符：${minManifest.zipSha256} vs ${localMinZipSha}`);
  }
  if (minManifest.zipSize && minManifest.zipSize !== localMinZipSize) {
    fail(`minimal manifest.zipSize 与实际 zip 不符：${minManifest.zipSize} vs ${localMinZipSize}`);
  }
  console.log(`完整包 OK：zip ${localZipSize} B, sha256=${localZipSha.slice(0, 16)}…`);
  console.log(`最小包 OK：zip ${localMinZipSize} B, sha256=${localMinZipSha.slice(0, 16)}…`);
} else {
  console.log(`差量模式（--diff-only）：跳过 80MB zip 上传，仅同步散文件与清单`);
}

console.log(`差量清单 OK：full ${manifest.totalFiles} 文件 / minimal ${minManifest.totalFiles} 文件`);
console.log(`版本：${manifest.version || manifest.hash}`);

// ---------- 2. 连通性 ----------
console.log(`\n=== 2/${TOTAL_STEPS} 检查服务器目录 ===`);
try {
  ssh(`test -d ${REMOTE_DIR} && mkdir -p ${REMOTE_FILES_DIR} && echo OK`);
} catch {
  fail(`服务器 OTA 目录 ${REMOTE_DIR} 不存在，请先在服务器上创建`);
}
if (!OTA_ONLY) {
  try {
    ssh(`test -d ${WEB_REMOTE_DIR} && echo OK`);
  } catch {
    fail(`服务器网页版目录 ${WEB_REMOTE_DIR} 不存在（可用 FM_WEB_DIR 指定目录，或加 --ota-only 跳过网页版同步）`);
  }
}

// ---------- 3. 上传（严格顺序：先 files/ → ota-files*.json → zip → 最后 manifest） ----------
console.log(`\n=== 3/${TOTAL_STEPS} 增量同步散文件并上传 OTA 产物 ===`);
console.log(`rsync 散文件目录 apps/android-www/ -> ${REMOTE_FILES_DIR}/ …`);
rsyncDir(WWW_DIR, REMOTE_FILES_DIR);
console.log(`  散文件目录增量同步完成`);

uploadAtomicWithRetry(FILES_MANIFEST_PATH, 'ota-files.json', localFilesSize, localFilesSha);
uploadAtomicWithRetry(MIN_FILES_MANIFEST_PATH, 'ota-files-minimal.json', localMinFilesSize, localMinFilesSha);

if (!DIFF_ONLY) {
  uploadAtomicWithRetry(ZIP_PATH, 'ota-bundle.zip', localZipSize, localZipSha);
  uploadAtomicWithRetry(MIN_ZIP_PATH, 'ota-bundle-minimal.zip', localMinZipSize, localMinZipSha);
}

uploadAtomicWithRetry(MANIFEST_PATH, 'ota-manifest.json', fs.statSync(MANIFEST_PATH).size, sha256(MANIFEST_PATH));
uploadAtomicWithRetry(MIN_MANIFEST_PATH, 'ota-manifest-minimal.json', fs.statSync(MIN_MANIFEST_PATH).size, sha256(MIN_MANIFEST_PATH));

// ---------- 4. 增量同步到网页版目录 ----------
if (!OTA_ONLY) {
  console.log(`\n=== 4/${TOTAL_STEPS} 增量同步更新网页版 (${WEB_REMOTE_DIR}) ===`);
  const syncCmd = [
    `set -e`,
    `test -f ${REMOTE_FILES_DIR}/index.html`,
    `if command -v rsync >/dev/null 2>&1; then rsync -a --delete --exclude='.user.ini' --exclude='.well-known' ${REMOTE_FILES_DIR}/ ${WEB_REMOTE_DIR}/; else cp -af ${REMOTE_FILES_DIR}/. ${WEB_REMOTE_DIR}/; fi`,
    `echo WEB_SYNC_OK`,
  ].join(' && ');
  const syncOut = ssh(syncCmd);
  if (!syncOut.includes('WEB_SYNC_OK')) fail('网页版同步异常');
  console.log(`  已将最新散文件增量同步至 ${WEB_REMOTE_DIR}`);
}

// ---------- 5. 线上校验 ----------
const verifyStep = OTA_ONLY ? 4 : 5;
console.log(`\n=== ${verifyStep}/${TOTAL_STEPS} 线上校验（服务器端 curl，绕开本机 DNS）===`);
const manifestHead = ssh(
  `curl -sI --max-time 15 ${PUBLIC_BASE}/ota-manifest.json | grep -iE "^HTTP/|Cache-Control|Access-Control-Allow-Origin"`
);
console.log(manifestHead);
if (!manifestHead.includes('200 OK')) fail('线上 manifest 非 200');
if (!/Cache-Control:.*no-store/i.test(manifestHead)) fail('线上 manifest 缺少 no-store 缓存头');
if (!/Access-Control-Allow-Origin:\s*\*/i.test(manifestHead)) fail('线上 manifest 缺少 CORS 头');

const filesHead = ssh(
  `curl -sI --max-time 15 ${PUBLIC_BASE}/ota-files.json | grep -iE "^HTTP/|Content-Length|Access-Control-Allow-Origin"`
);
console.log(filesHead);
if (!filesHead.includes('200 OK')) fail('线上 ota-files.json 非 200');

const diffFileHead = ssh(
  `curl -sI --max-time 15 ${PUBLIC_BASE}/files/steam.bundle.js | grep -iE "^HTTP/|Content-Length"`
);
console.log(`差量散文件抽检 (files/steam.bundle.js): ${diffFileHead.replace(/\n/g, ' | ')}`);
if (!diffFileHead.includes('200 OK')) fail('线上 files/steam.bundle.js 非 200');

if (!DIFF_ONLY) {
  const zipHead = ssh(
    `curl -sI --max-time 15 ${PUBLIC_BASE}/ota-bundle.zip | grep -iE "^HTTP/|Content-Length|Content-Type|Access-Control-Allow-Origin"`
  );
  console.log(zipHead);
  if (!zipHead.includes('200 OK')) fail('线上 zip 非 200（注意是否发生 301 跳转）');
  if (!zipHead.includes(String(localZipSize))) fail('线上 zip Content-Length 与本地不符');

  const minZipHead = ssh(
    `curl -sI --max-time 15 ${PUBLIC_BASE}/ota-bundle-minimal.zip | grep -iE "^HTTP/|Content-Length|Content-Type|Access-Control-Allow-Origin"`
  );
  console.log(minZipHead);
  if (!minZipHead.includes('200 OK')) fail('线上 minimal zip 非 200');
  if (!minZipHead.includes(String(localMinZipSize))) fail('线上 minimal zip Content-Length 与本地不符');
}

if (!OTA_ONLY) {
  const webHead = ssh(`curl -sIL --max-time 15 ${WEB_PUBLIC_BASE}/ | grep -iE "^HTTP/" | tail -n 1`);
  console.log(`网页版首页: ${webHead}`);
  if (!webHead.includes('200')) fail(`网页版首页校验失败：${webHead}`);
  const webManifestRaw = ssh(`curl -sL --max-time 15 ${WEB_PUBLIC_BASE}/ota-manifest.json`);
  const expectedVer = manifest.version || manifest.hash;
  if (!webManifestRaw.includes(expectedVer)) {
    fail(`网页版版本未更新至 ${expectedVer}（返回：${webManifestRaw.slice(0, 120)}）`);
  }
  console.log(`网页版版本校验通过：${expectedVer}`);
}

// ---------- 6. 结果 ----------
console.log(`\n=== ${TOTAL_STEPS}/${TOTAL_STEPS} 发版完成 ===`);
console.log(`OTA 地址: ${PUBLIC_BASE}`);
if (!OTA_ONLY) console.log(`网页地址: ${WEB_PUBLIC_BASE}`);
console.log(`版本:     ${manifest.version || manifest.hash}`);
console.log(`差量散件: files/ + ota-files.json (${manifest.totalFiles} files) + ota-files-minimal.json (${minManifest.totalFiles} files)`);
if (!DIFF_ONLY) {
  console.log(`完整包:   ota-manifest.json + ota-bundle.zip (${(localZipSize / 1024 / 1024).toFixed(2)} MB)`);
  console.log(`最小包:   ota-manifest-minimal.json + ota-bundle-minimal.zip (${(localMinZipSize / 1024 / 1024).toFixed(2)} MB)`);
}
console.log(`校验:     OTA（差量${DIFF_ONLY ? '模式' : ' + 完整兜底'}）${OTA_ONLY ? '' : '与网页版'}同步校验通过`);
