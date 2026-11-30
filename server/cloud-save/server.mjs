#!/usr/bin/env node
/**
 * 《再开一局》极简「单唯一码」云存档服务端（零第三方依赖）
 *
 * 运行要求：Node.js >= 18
 * 环境变量：
 *   PORT=3456                  监听端口（默认 3456）
 *   HOST=127.0.0.1             监听地址（建议仅绑定 127.0.0.1，由 Nginx 反代）
 *   DATA_DIR=./data            存档落盘目录
 *   ROUTE_PREFIX=/fm-save      路由前缀（Nginx 若直接透传 /fm-save/... 则保持默认；若 Nginx rewrite 去掉前缀则设为 ""）
 *   MAX_SAVE_BYTES=2097152     单个槽位最大体积（默认 2MB）
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';

const PORT = Number(process.env.PORT || 3456);
const HOST = process.env.HOST || '127.0.0.1';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(import.meta.dirname, 'data'));
const ROUTE_PREFIX = (process.env.ROUTE_PREFIX ?? '/fm-save').replace(/\/+$/, '');
const MAX_SAVE_BYTES = Number(process.env.MAX_SAVE_BYTES || 2 * 1024 * 1024);

const PROFILES_DIR = path.join(DATA_DIR, 'profiles');
const DEVICES_DIR = path.join(DATA_DIR, 'devices');
fs.mkdirSync(PROFILES_DIR, { recursive: true });
fs.mkdirSync(DEVICES_DIR, { recursive: true });

// 去除易混淆字符 0/O/1/I/L 的 31 字符表（8 数字 + 23 字母）
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const SLOT_IDS = new Set(['slot_1', 'slot_2', 'slot_3']);

// 简易内存限流：防止暴力枚举唯一码
const rateBucket = new Map();
function checkRateLimit(ip, key, limit, windowMs) {
  const now = Date.now();
  const bucketKey = `${ip}::${key}`;
  const cur = rateBucket.get(bucketKey);
  if (!cur || now > cur.resetAt) {
    rateBucket.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return true;
  }
  cur.count += 1;
  return cur.count <= limit;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateBucket.entries()) {
    if (now > v.resetAt) rateBucket.delete(k);
  }
}, 5 * 60 * 1000).unref();

// 同一码的写操作串行锁：把「读文件 → 检查 revision → 写文件」圈进同一个临界区。
// 服务是 pm2 fork 单实例，进程内锁足够；多实例时需换成 DB 的原子 CAS。
const writeLocks = new Map();
async function withProfileLock(code, fn) {
  const prev = writeLocks.get(code) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => { release = resolve; });
  writeLocks.set(code, current);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (writeLocks.get(code) === current) writeLocks.delete(code);
  }
}

function getClientIp(req) {
  // 只信任 Nginx 覆盖写入的 X-Real-IP。X-Forwarded-For 的客户端段可伪造，
  // 不能用来做限流分桶；后端只绑 127.0.0.1，socket 地址也不能代表真实客户端。
  const real = req.headers['x-real-ip'];
  if (typeof real === 'string' && /^[0-9a-fA-F:.%]+$/.test(real.trim())) {
    return real.trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function normalizeCode(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  // 支持带或不带 FM 前缀（共 10 位编码）
  const body = cleaned.startsWith('FM') && cleaned.length === 12 ? cleaned.slice(2) : cleaned;
  if (body.length !== 10) return null;
  for (const ch of body) {
    if (!ALPHABET.includes(ch)) return null;
  }
  return `FM-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 10)}`;
}

function generateUniqueCode() {
  for (let attempt = 0; attempt < 16; attempt++) {
    let body = '';
    // crypto.randomInt 内部做拒绝采样，消除 bytes[i] % 31 的取模偏差
    // （256 % 31 = 8，会让前 8 个字符出现概率高 12.5%）
    for (let i = 0; i < 10; i++) body += ALPHABET[crypto.randomInt(ALPHABET.length)];
    const code = `FM-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 10)}`;
    if (!fs.existsSync(profilePath(code))) {
      return code;
    }
  }
  throw new Error('Failed to allocate unique code');
}

function profilePath(code) {
  return path.join(PROFILES_DIR, `${code}.json`);
}

function devicePath(deviceKeyHash) {
  const safe = crypto.createHash('sha256').update(String(deviceKeyHash)).digest('hex');
  return path.join(DEVICES_DIR, `${safe}.json`);
}

function readJsonSafe(file) {
  try {
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function writeJsonAtomic(file, obj) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj), 'utf8');
  fs.renameSync(tmp, file);
}

function createEmptyProfile(code) {
  return {
    code,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    slots: {},
  };
}

function extractSlotMeta(slots) {
  const meta = {};
  for (const slotId of SLOT_IDS) {
    const entry = slots?.[slotId];
    if (entry) {
      meta[slotId] = {
        slotId,
        revision: entry.revision || 1,
        updatedAt: entry.updatedAt || 0,
        checksum: entry.checksum || '',
        summary: entry.summary || '',
      };
    } else {
      meta[slotId] = null;
    }
  }
  return meta;
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Content-Encoding',
  });
  res.end(body);
}

function readRequestBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      let buf = Buffer.concat(chunks);
      const enc = String(req.headers['content-encoding'] || '').toLowerCase();
      try {
        if (enc === 'gzip') {
          buf = zlib.gunzipSync(buf, { maxOutputLength: maxBytes * 4 });
        }
        resolve(buf.toString('utf8'));
      } catch {
        reject(Object.assign(new Error('Invalid compressed body'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function stripPrefix(urlPathname) {
  if (!ROUTE_PREFIX) return urlPathname;
  if (urlPathname === ROUTE_PREFIX) return '/';
  if (urlPathname.startsWith(`${ROUTE_PREFIX}/`)) {
    return urlPathname.slice(ROUTE_PREFIX.length);
  }
  return urlPathname;
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Content-Encoding',
      'Access-Control-Max-Age': '86400',
    });
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const routePath = stripPrefix(url.pathname);
  const ip = getClientIp(req);

  try {
    // 1. 健康检查
    if (req.method === 'GET' && routePath === '/health') {
      const count = fs.readdirSync(PROFILES_DIR).filter((f) => f.endsWith('.json')).length;
      sendJson(res, 200, { ok: true, profiles: count, time: Date.now() });
      return;
    }

    // 2. 初始化：生成或按设备标识找回唯一码
    if (req.method === 'POST' && routePath === '/init') {
      if (!checkRateLimit(ip, 'init', 30, 10 * 60 * 1000)) {
        sendJson(res, 429, { error: '请求过于频繁，请稍后再试' });
        return;
      }
      const rawBody = await readRequestBody(req, 16 * 1024);
      const body = rawBody ? JSON.parse(rawBody) : {};
      const deviceKey = typeof body.deviceKey === 'string' ? body.deviceKey.trim().slice(0, 128) : '';

      if (deviceKey) {
        const devFile = devicePath(deviceKey);
        const existingDev = readJsonSafe(devFile);
        if (existingDev?.code && fs.existsSync(profilePath(existingDev.code))) {
          const prof = readJsonSafe(profilePath(existingDev.code));
          sendJson(res, 200, {
            code: existingDev.code,
            recovered: true,
            slots: extractSlotMeta(prof?.slots),
          });
          return;
        }
      }

      const code = generateUniqueCode();
      const profile = createEmptyProfile(code);
      writeJsonAtomic(profilePath(code), profile);
      if (deviceKey) {
        writeJsonAtomic(devicePath(deviceKey), { code, createdAt: Date.now() });
      }
      sendJson(res, 200, { code, recovered: false, slots: extractSlotMeta(profile.slots) });
      return;
    }

    // 3. 查询唯一码的 3 个槽位元数据
    const metaMatch = routePath.match(/^\/saves\/([^/]+)\/meta$/);
    if (req.method === 'GET' && metaMatch) {
      const code = normalizeCode(decodeURIComponent(metaMatch[1]));
      if (!code) {
        if (!checkRateLimit(ip, 'bad_code', 20, 10 * 60 * 1000)) {
          sendJson(res, 429, { error: '唯一码尝试次数过多，请 10 分钟后再试' });
          return;
        }
        sendJson(res, 400, { error: '唯一码格式无效' });
        return;
      }
      const prof = readJsonSafe(profilePath(code));
      if (!prof) {
        if (!checkRateLimit(ip, 'bad_code', 20, 10 * 60 * 1000)) {
          sendJson(res, 429, { error: '唯一码尝试次数过多，请 10 分钟后再试' });
          return;
        }
        sendJson(res, 404, { error: '未找到该唯一码对应的云存档' });
        return;
      }
      sendJson(res, 200, {
        code: prof.code,
        updatedAt: prof.updatedAt,
        slots: extractSlotMeta(prof.slots),
      });
      return;
    }

    // 4. 下载 / 上传指定槽位存档
    const slotMatch = routePath.match(/^\/saves\/([^/]+)\/(slot_[123])$/);
    if (slotMatch) {
      const code = normalizeCode(decodeURIComponent(slotMatch[1]));
      const slotId = slotMatch[2];
      if (!code) {
        if (!checkRateLimit(ip, 'bad_code', 20, 10 * 60 * 1000)) {
          sendJson(res, 429, { error: '唯一码尝试次数过多，请 10 分钟后再试' });
          return;
        }
        sendJson(res, 400, { error: '唯一码格式无效' });
        return;
      }
      const pFile = profilePath(code);
      const prof = readJsonSafe(pFile);
      if (!prof) {
        if (!checkRateLimit(ip, 'bad_code', 20, 10 * 60 * 1000)) {
          sendJson(res, 429, { error: '唯一码尝试次数过多，请 10 分钟后再试' });
          return;
        }
        sendJson(res, 404, { error: '未找到该唯一码对应的云存档' });
        return;
      }

      if (req.method === 'GET') {
        if (!checkRateLimit(ip, `read_${code}`, 300, 10 * 60 * 1000)) {
          sendJson(res, 429, { error: '读取过于频繁，请稍后再试' });
          return;
        }
        const entry = prof.slots?.[slotId];
        if (!entry) {
          sendJson(res, 404, { error: '该槽位在云端暂无存档' });
          return;
        }
        sendJson(res, 200, {
          code: prof.code,
          slotId,
          revision: entry.revision,
          updatedAt: entry.updatedAt,
          checksum: entry.checksum,
          summary: entry.summary,
          raw: entry.raw,
        });
        return;
      }

      if (req.method === 'PUT') {
        if (!checkRateLimit(ip, `put_${code}`, 120, 10 * 60 * 1000)) {
          sendJson(res, 429, { error: '同步过于频繁，请稍后再试' });
          return;
        }
        const rawBody = await readRequestBody(req, MAX_SAVE_BYTES);
        const body = JSON.parse(rawBody);
        if (typeof body.raw !== 'string' || !body.raw) {
          sendJson(res, 400, { error: '存档内容不能为空' });
          return;
        }

        const baseRevision = typeof body.baseRevision === 'number' ? body.baseRevision : 0;
        const force = Boolean(body.force);

        // 网络 body 的等待留在锁外；锁内只做同步文件读写，
        // 且必须重新读一次——外层那个 prof 是 await 之前拿的旧快照，
        // 直接拿它写会让并发请求互相覆盖（两个都写成 revision=2）。
        const result = await withProfileLock(code, () => {
          const fresh = readJsonSafe(pFile);
          if (!fresh) {
            return { status: 404, payload: { error: '未找到该唯一码对应的云存档' } };
          }
          const existing = fresh.slots?.[slotId];
          if (existing && !force && existing.revision > baseRevision) {
            return {
              status: 409,
              payload: {
                error: '云端存在更新的存档版本',
                serverMeta: {
                  slotId,
                  revision: existing.revision,
                  updatedAt: existing.updatedAt,
                  checksum: existing.checksum,
                  summary: existing.summary,
                },
              },
            };
          }

          const nextRevision = (existing?.revision || 0) + 1;
          const now = Date.now();
          const checksum =
            typeof body.checksum === 'string' && body.checksum
              ? body.checksum
              : crypto.createHash('sha256').update(body.raw).digest('hex').slice(0, 16);
          const summary = typeof body.summary === 'string' ? body.summary.slice(0, 120) : '';

          fresh.slots = fresh.slots || {};
          fresh.slots[slotId] = {
            revision: nextRevision,
            updatedAt: now,
            checksum,
            summary,
            raw: body.raw,
          };
          fresh.updatedAt = now;
          writeJsonAtomic(pFile, fresh);

          return {
            status: 200,
            payload: {
              ok: true,
              code: fresh.code,
              slotId,
              revision: nextRevision,
              updatedAt: now,
              checksum,
              summary,
            },
          };
        });
        sendJson(res, result.status, result.payload);
        return;
      }
    }

    sendJson(res, 404, { error: 'Not Found' });
  } catch (err) {
    const status = err?.statusCode || 500;
    sendJson(res, status, { error: err?.message || 'Internal Server Error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[fm-cloud-save] listening on http://${HOST}:${PORT}${ROUTE_PREFIX}`);
  console.log(`[fm-cloud-save] data dir: ${DATA_DIR}`);
});
