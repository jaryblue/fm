const { app, BrowserWindow, ipcMain } = require('electron');
const { execFile } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

let mainWindow = null;
let bootHash = '';
let bootVersion = '';

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function getBundledOtaHash() {
  const manifest = readJsonSafe(path.join(__dirname, '..', 'ota-manifest.json'));
  return manifest && manifest.hash ? String(manifest.hash) : '';
}

function getOtaBaseUrl() {
  const envUrl = String(process.env.FM_OTA_BASE_URL || '').trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');
  const cfg = readJsonSafe(path.join(__dirname, '..', 'ota-config.json'));
  const cfgUrl = cfg && cfg.baseUrl ? String(cfg.baseUrl).trim() : '';
  return cfgUrl.replace(/\/+$/, '');
}

function resolveStartHtml() {
  const bundledHtml = path.join(__dirname, '..', 'index.html');
  const bundledHash = getBundledOtaHash();
  const meta = readJsonSafe(path.join(getOtaDir(), 'meta.json'));
  if (!meta || !meta.currentDir) return bundledHtml;
  if (bundledHash && meta.bundledHash && meta.bundledHash !== bundledHash) {
    return bundledHtml;
  }
  const otaHtml = path.join(meta.currentDir, 'index.html');
  return fs.existsSync(otaHtml) ? otaHtml : bundledHtml;
}

function getSavesDir() {
  const dir = path.join(app.getPath('userData'), 'saves');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function getSaveFilePath(slotId) {
  const safe = String(slotId || 'slot_1').replace(/[^a-zA-Z0-9_-]/g, '');
  return path.join(getSavesDir(), `${safe}.json`);
}

function getSettingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function createWindow() {
  const macIconPath = path.join(__dirname, '..', 'assets', 'art', 'app_icon_mac.png');
  const fallbackIconPath = path.join(__dirname, '..', 'assets', 'art', 'app_icon.png');
  const iconPath =
    process.platform === 'darwin' && fs.existsSync(macIconPath) ? macIconPath : fallbackIconPath;
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#0A1A14',
    autoHideMenuBar: true,
    useContentSize: true,
    icon: iconPath,
    title: '再开一局 · 轻度 Rogue 足球经理',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (process.platform === 'darwin' && app.dock && fs.existsSync(iconPath)) {
    app.dock.setIcon(iconPath);
  }
  mainWindow.setMenuBarVisibility(false);
  const startHtml = resolveStartHtml();
  const bootManifest = readJsonSafe(path.join(path.dirname(startHtml), 'ota-manifest.json'));
  bootHash = (bootManifest && bootManifest.hash ? String(bootManifest.hash) : getBundledOtaHash()).trim();
  bootVersion = (bootManifest && bootManifest.version ? String(bootManifest.version) : bootHash).trim();
  mainWindow.loadFile(startHtml);
}

ipcMain.on('fm:load-save-sync', (event, slotId) => {
  try {
    const fp = getSaveFilePath(slotId);
    event.returnValue = fs.existsSync(fp) ? fs.readFileSync(fp, 'utf8') : null;
  } catch {
    event.returnValue = null;
  }
});

ipcMain.on('fm:write-save', (_event, slotId, data) => {
  try {
    fs.writeFileSync(getSaveFilePath(slotId), String(data), 'utf8');
  } catch {
    // ignore
  }
});

ipcMain.on('fm:delete-save', (_event, slotId) => {
  try {
    const fp = getSaveFilePath(slotId);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
  } catch {
    // ignore
  }
});

ipcMain.on('fm:load-settings-sync', (event) => {
  try {
    const fp = getSettingsPath();
    event.returnValue = fs.existsSync(fp) ? fs.readFileSync(fp, 'utf8') : null;
  } catch {
    event.returnValue = null;
  }
});

ipcMain.on('fm:save-settings', (_event, data) => {
  try {
    fs.writeFileSync(getSettingsPath(), String(data), 'utf8');
  } catch {
    // ignore
  }
});

ipcMain.on('fm:is-fullscreen-sync', (event) => {
  event.returnValue = !!(mainWindow && mainWindow.isFullScreen());
});

ipcMain.on('fm:toggle-fullscreen', () => {
  if (!mainWindow) return;
  mainWindow.setFullScreen(!mainWindow.isFullScreen());
});

ipcMain.on('fm:quit-app', () => {
  app.quit();
});

function getOtaDir() {
  const dir = path.join(app.getPath('userData'), 'ota');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

ipcMain.handle('fm:ota-get', () => {
  try {
    const dir = getOtaDir();
    const metaPath = path.join(dir, 'meta.json');
    const bundlePath = path.join(dir, 'steam.bundle.js');
    if (!fs.existsSync(metaPath) || !fs.existsSync(bundlePath)) return null;
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    return { hash: meta.hash || '', bundleUrl: `file://${bundlePath}` };
  } catch {
    return null;
  }
});

ipcMain.handle('fm:ota-save', (_event, hash, code) => {
  try {
    const dir = getOtaDir();
    fs.writeFileSync(path.join(dir, 'steam.bundle.js'), String(code), 'utf8');
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ hash: String(hash), updatedAt: Date.now() }), 'utf8');
    return true;
  } catch {
    return false;
  }
});

ipcMain.handle('fm:ota-clear', () => {
  try {
    const dir = getOtaDir();
    fs.rmSync(dir, { recursive: true, force: true });
    return true;
  } catch {
    return false;
  }
});

// 给前端查询 OTA 状态：已下载完成但当前进程尚未加载的版本
ipcMain.handle('fm:ota-status', () => {
  try {
    const bundledHash = getBundledOtaHash();
    const currentBootHash = bootHash || bundledHash;
    const meta = readJsonSafe(path.join(getOtaDir(), 'meta.json'));
    const stagedValid =
      meta &&
      meta.hash &&
      (!bundledHash || !meta.bundledHash || meta.bundledHash === bundledHash) &&
      meta.currentDir &&
      fs.existsSync(path.join(meta.currentDir, 'index.html'));
    const hasPending = !!stagedValid && String(meta.hash) !== currentBootHash;
    return {
      pendingVersion: hasPending ? String(meta.version || meta.hash) : null,
      activeVersion: bootVersion || currentBootHash,
    };
  } catch {
    return { pendingVersion: null, activeVersion: null };
  }
});

ipcMain.on('fm:restart-app', () => {
  // Electron 官方推荐：重启应用以加载新版本
  app.relaunch();
  app.exit(0);
});

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').toLowerCase();
}

function sha256File(filePath) {
  return sha256Buffer(fs.readFileSync(filePath));
}

function safeJoinInside(baseDir, relPath) {
  if (typeof relPath !== 'string' || !relPath || relPath.startsWith('/') || relPath.includes('\\')) {
    throw new Error(`Invalid relative path: ${relPath}`);
  }
  const segments = relPath.split('/');
  if (segments.some((s) => !s || s === '.' || s === '..')) {
    throw new Error(`Unsafe relative path: ${relPath}`);
  }
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, ...segments);
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error(`Path traversal blocked: ${relPath}`);
  }
  return resolvedTarget;
}

function encodeRelUrl(baseUrl, relPath) {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const encoded = relPath.split('/').map((s) => encodeURIComponent(s)).join('/');
  return `${cleanBase}/${encoded}`;
}

function copyOrLinkFile(srcPath, destPath) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  if (fs.existsSync(destPath)) fs.rmSync(destPath, { force: true });
  try {
    fs.linkSync(srcPath, destPath);
  } catch {
    fs.copyFileSync(srcPath, destPath);
  }
}

function getActiveContentDir() {
  const bundledDir = path.join(__dirname, '..');
  const bundledHash = getBundledOtaHash();
  const meta = readJsonSafe(path.join(getOtaDir(), 'meta.json'));
  if (!meta || !meta.currentDir) return bundledDir;
  if (bundledHash && meta.bundledHash && meta.bundledHash !== bundledHash) {
    return bundledDir;
  }
  return fs.existsSync(path.join(meta.currentDir, 'index.html')) ? meta.currentDir : bundledDir;
}

async function fetchBufferWithRetry(url, maxAttempts = 2) {
  let lastErr = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('fetch failed');
}

async function runWithConcurrency(items, limit, worker) {
  let idx = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const current = items[idx++];
      await worker(current);
    }
  });
  await Promise.all(runners);
}

async function tryDifferentialOta({ baseUrl, manifest, remoteHash, activeDir, releasesDir, targetDir }) {
  const filesManifestRel = String(manifest.filesManifest || '').trim().replace(/^\/+/, '');
  if (!filesManifestRel) return false;

  const filesManifestUrl =
    filesManifestRel.startsWith('http://') || filesManifestRel.startsWith('https://')
      ? `${filesManifestRel}?t=${Date.now()}`
      : `${baseUrl}/${filesManifestRel}?t=${Date.now()}`;

  const stagingDir = path.join(releasesDir, `${remoteHash}_tmp`);
  try {
    const filesBuf = await fetchBufferWithRetry(filesManifestUrl, 2);
    const expectedFilesSha = String(manifest.filesSha256 || '').trim().toLowerCase();
    if (expectedFilesSha && sha256Buffer(filesBuf) !== expectedFilesSha) {
      return false;
    }

    const remoteFilesObj = JSON.parse(filesBuf.toString('utf8'));
    const remoteFiles = remoteFilesObj && remoteFilesObj.files;
    if (!remoteFiles || typeof remoteFiles !== 'object' || !remoteFiles['index.html']) {
      return false;
    }

    const rawFilesBase = String(manifest.filesBaseUrl || 'files').trim();
    const filesBaseUrl =
      rawFilesBase.startsWith('http://') || rawFilesBase.startsWith('https://')
        ? rawFilesBase.replace(/\/+$/, '')
        : `${baseUrl}/${rawFilesBase.replace(/^\/+|\/+$/g, '')}`;

    const localFilesObj = readJsonSafe(path.join(activeDir, 'ota-files.json'));
    const localFiles = (localFilesObj && localFilesObj.files && typeof localFilesObj.files === 'object')
      ? localFilesObj.files
      : null;

    const toReuse = [];
    const toDownload = [];

    for (const [relPath, entry] of Object.entries(remoteFiles)) {
      if (!entry || typeof entry.sha256 !== 'string') {
        throw new Error(`Malformed entry for ${relPath}`);
      }
      const expectedSha = entry.sha256.toLowerCase();
      const expectedSize = Number(entry.size || 0);
      const destPath = safeJoinInside(stagingDir, relPath);
      const localPath = safeJoinInside(activeDir, relPath);

      let canReuse = false;
      if (fs.existsSync(localPath)) {
        const stat = fs.statSync(localPath);
        if (stat.isFile() && (!expectedSize || stat.size === expectedSize)) {
          if (localFiles && localFiles[relPath] && String(localFiles[relPath].sha256 || '').toLowerCase() === expectedSha) {
            canReuse = true;
          } else if (!localFiles) {
            // 首次从无 ota-files.json 的旧版升级时，按本地文件实际哈希比对，仍可省去绝大多数下载
            if (sha256File(localPath) === expectedSha) {
              canReuse = true;
            }
          }
        }
      }

      if (canReuse) {
        toReuse.push({ localPath, destPath });
      } else {
        toDownload.push({ relPath, expectedSha, destPath });
      }
    }

    fs.rmSync(stagingDir, { recursive: true, force: true });
    fs.mkdirSync(stagingDir, { recursive: true });

    // 1. 本地硬链/拷贝未改动文件（0 流量）
    for (const item of toReuse) {
      copyOrLinkFile(item.localPath, item.destPath);
    }

    // 2. 并发下载变动文件并逐文件 SHA-256 校验
    await runWithConcurrency(toDownload, 6, async ({ relPath, expectedSha, destPath }) => {
      const fileUrl = `${encodeRelUrl(filesBaseUrl, relPath)}?h=${expectedSha.slice(0, 12)}`;
      const buf = await fetchBufferWithRetry(fileUrl, 2);
      const actualSha = sha256Buffer(buf);
      if (actualSha !== expectedSha) {
        throw new Error(`SHA-256 mismatch on ${relPath}`);
      }
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.writeFileSync(destPath, buf);
    });

    // 3. 写入基线清单与入口校验
    fs.writeFileSync(path.join(stagingDir, 'ota-files.json'), filesBuf);
    if (!fs.existsSync(path.join(stagingDir, 'ota-manifest.json'))) {
      fs.writeFileSync(path.join(stagingDir, 'ota-manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    }
    if (!fs.existsSync(path.join(stagingDir, 'index.html'))) {
      throw new Error('Missing index.html after differential OTA');
    }

    // 4. 原子替换目标版本目录
    fs.rmSync(targetDir, { recursive: true, force: true });
    fs.renameSync(stagingDir, targetDir);
    return true;
  } catch {
    fs.rmSync(stagingDir, { recursive: true, force: true });
    return false;
  }
}

async function applyFullZipOta({ baseUrl, manifest, remoteHash, releasesDir, targetDir }) {
  const bundleZip = String(manifest.bundleZip || 'ota-bundle.zip').trim().replace(/^\/+/, '');
  const zipUrl = bundleZip.startsWith('http://') || bundleZip.startsWith('https://')
    ? bundleZip
    : `${baseUrl}/${bundleZip}`;
  const zipRes = await fetch(zipUrl, { cache: 'no-store' });
  if (!zipRes.ok) return false;
  const zipBuf = Buffer.from(await zipRes.arrayBuffer());

  const expectedSha = String(manifest.zipSha256 || '').trim().toLowerCase();
  if (expectedSha && sha256Buffer(zipBuf) !== expectedSha) {
    return false;
  }

  const stagingDir = path.join(releasesDir, `${remoteHash}_zip_tmp`);
  const tmpZip = path.join(getOtaDir(), `ota_${remoteHash}.zip`);
  fs.rmSync(stagingDir, { recursive: true, force: true });
  fs.mkdirSync(stagingDir, { recursive: true });
  fs.writeFileSync(tmpZip, zipBuf);

  try {
    await new Promise((resolve, reject) => {
      const cmd = process.platform === 'win32' ? 'tar' : '/usr/bin/unzip';
      const args = process.platform === 'win32' ? ['-xf', tmpZip, '-C', stagingDir] : ['-oq', tmpZip, '-d', stagingDir];
      execFile(cmd, args, (err) => (err ? reject(err) : resolve()));
    });
  } finally {
    fs.rmSync(tmpZip, { force: true });
  }

  if (!fs.existsSync(path.join(stagingDir, 'index.html'))) {
    fs.rmSync(stagingDir, { recursive: true, force: true });
    return false;
  }

  fs.rmSync(targetDir, { recursive: true, force: true });
  fs.renameSync(stagingDir, targetDir);
  return true;
}

function notifyOtaReady(pendingVersion) {
  try {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const bundledHash = getBundledOtaHash();
    const currentBootHash = bootHash || bundledHash;
    mainWindow.webContents.send('fm:ota-ready', {
      pendingVersion: pendingVersion ? String(pendingVersion) : null,
      activeVersion: bootVersion || currentBootHash,
    });
  } catch {
    // ignore renderer not ready
  }
}

async function checkDesktopOta() {
  const baseUrl = getOtaBaseUrl();
  if (!baseUrl) return;
  try {
    const res = await fetch(`${baseUrl}/ota-manifest.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const manifest = await res.json();
    const remoteHash = String(manifest.hash || '').trim();
    if (!remoteHash) return;

    const bundledHash = getBundledOtaHash();
    const currentBootHash = bootHash || bundledHash;
    if (remoteHash === currentBootHash) return;

    const metaPath = path.join(getOtaDir(), 'meta.json');
    const currentMeta = readJsonSafe(metaPath);
    if (
      currentMeta &&
      currentMeta.bundledHash === bundledHash &&
      currentMeta.hash === remoteHash &&
      currentMeta.currentDir &&
      fs.existsSync(path.join(currentMeta.currentDir, 'index.html'))
    ) {
      notifyOtaReady(currentMeta.version || remoteHash);
      return;
    }

    const releasesDir = path.join(getOtaDir(), 'releases');
    const targetDir = path.join(releasesDir, remoteHash);
    fs.mkdirSync(releasesDir, { recursive: true });

    const activeDir = getActiveContentDir();
    let applied = await tryDifferentialOta({
      baseUrl,
      manifest,
      remoteHash,
      activeDir,
      releasesDir,
      targetDir,
    });
    if (!applied) {
      applied = await applyFullZipOta({
        baseUrl,
        manifest,
        remoteHash,
        releasesDir,
        targetDir,
      });
    }
    if (!applied) return;

    const nextVersion = manifest.version || remoteHash;
    fs.writeFileSync(
      metaPath,
      JSON.stringify({
        hash: remoteHash,
        version: nextVersion,
        bundledHash,
        currentDir: targetDir,
        updatedAt: Date.now(),
      }),
      'utf8'
    );

    for (const entry of fs.readdirSync(releasesDir)) {
      if (entry !== remoteHash) {
        fs.rmSync(path.join(releasesDir, entry), { recursive: true, force: true });
      }
    }

    notifyOtaReady(nextVersion);
  } catch {
    // ignore offline/network errors
  }
}

app.whenReady().then(() => {
  createWindow();
  checkDesktopOta();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
