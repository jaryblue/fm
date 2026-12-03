/**
 * 《再开一局》Step 4 特质金银标 & 隐藏徽章纯 Node.js 零依赖切图抠底脚本
 * 读取 raw_sheets/ 下的 6 张原图，输出 40 张 128×128 透明 PNG 到 apps/steam/assets/art/traits/
 * 同时生成合成验收图 shots/trait_badges_preview.png
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const RAW_DIR = path.join(ROOT, 'raw_sheets');
const OUT_DIR = path.join(ROOT, 'apps/steam/assets/art/traits');
const SHOTS_DIR = path.join(ROOT, 'shots');

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(SHOTS_DIR, { recursive: true });

// ---- Minimal Pure-JS PNG Decoder & Encoder (8-bit RGB/RGBA) ----
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
}
function decodePNG(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error(`Not a PNG: ${filePath}`);
  let off = 8;
  let width = 0, height = 0, bitDepth = 8, colorType = 6;
  const idats = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idats.push(data);
    } else if (type === 'IEND') {
      break;
    }
    off += 12 + len;
  }
  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`Unsupported PNG format (${bitDepth}bit type=${colorType}) in ${filePath}`);
  }
  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idats));
  const stride = width * bpp;
  const recon = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const srcOff = y * (stride + 1) + 1;
    const dstOff = y * stride;
    for (let i = 0; i < stride; i++) {
      const x = raw[srcOff + i];
      const a = i >= bpp ? recon[dstOff + i - bpp] : 0;
      const b = y > 0 ? recon[dstOff - stride + i] : 0;
      const c = (i >= bpp && y > 0) ? recon[dstOff - stride + i - bpp] : 0;
      let val = x;
      if (f === 1) val = (x + a) & 0xff;
      else if (f === 2) val = (x + b) & 0xff;
      else if (f === 3) val = (x + ((a + b) >> 1)) & 0xff;
      else if (f === 4) val = (x + paeth(a, b, c)) & 0xff;
      recon[dstOff + i] = val;
    }
  }
  const rgba = new Uint8Array(width * height * 4);
  if (bpp === 4) {
    rgba.set(recon);
  } else {
    for (let i = 0, j = 0; i < recon.length; i += 3, j += 4) {
      rgba[j] = recon[i];
      rgba[j + 1] = recon[i + 1];
      rgba[j + 2] = recon[i + 2];
      rgba[j + 3] = 255;
    }
  }
  return { width, height, data: rgba };
}

function encodePNG(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  function chunk(type, data) {
    const b = Buffer.alloc(12 + data.length);
    b.writeUInt32BE(data.length, 0);
    b.write(type, 4, 4, 'ascii');
    data.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length);
    return b;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Bilinear resize with premultiplied alpha so transparent edges stay crisp
function resizeContain(src, sx, sy, sw, sh, outSize, pad) {
  const out = new Uint8Array(outSize * outSize * 4);
  const avail = outSize - pad * 2;
  const scale = Math.min(avail / sw, avail / sh);
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));
  const dx0 = Math.round((outSize - dw) / 2);
  const dy0 = Math.round((outSize - dh) / 2);

  for (let dy = 0; dy < dh; dy++) {
    const fy = (dy + 0.5) / scale - 0.5;
    const y0 = Math.max(0, Math.min(sh - 1, Math.floor(fy)));
    const y1 = Math.max(0, Math.min(sh - 1, y0 + 1));
    const wy = Math.max(0, Math.min(1, fy - y0));
    for (let dx = 0; dx < dw; dx++) {
      const fx = (dx + 0.5) / scale - 0.5;
      const x0 = Math.max(0, Math.min(sw - 1, Math.floor(fx)));
      const x1 = Math.max(0, Math.min(sw - 1, x0 + 1));
      const wx = Math.max(0, Math.min(1, fx - x0));

      const p00 = ((sy + y0) * src.width + (sx + x0)) * 4;
      const p10 = ((sy + y0) * src.width + (sx + x1)) * 4;
      const p01 = ((sy + y1) * src.width + (sx + x0)) * 4;
      const p11 = ((sy + y1) * src.width + (sx + x1)) * 4;

      const w00 = (1 - wx) * (1 - wy);
      const w10 = wx * (1 - wy);
      const w01 = (1 - wx) * wy;
      const w11 = wx * wy;

      const a00 = src.data[p00 + 3] / 255;
      const a10 = src.data[p10 + 3] / 255;
      const a01 = src.data[p01 + 3] / 255;
      const a11 = src.data[p11 + 3] / 255;
      const a = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;

      const dp = ((dy0 + dy) * outSize + (dx0 + dx)) * 4;
      if (a > 0.002) {
        const r = (src.data[p00] * a00 * w00 + src.data[p10] * a10 * w10 + src.data[p01] * a01 * w01 + src.data[p11] * a11 * w11) / a;
        const g = (src.data[p00 + 1] * a00 * w00 + src.data[p10 + 1] * a10 * w10 + src.data[p01 + 1] * a01 * w01 + src.data[p11 + 1] * a11 * w11) / a;
        const b = (src.data[p00 + 2] * a00 * w00 + src.data[p10 + 2] * a10 * w10 + src.data[p01 + 2] * a01 * w01 + src.data[p11 + 2] * a11 * w11) / a;
        out[dp] = Math.round(r);
        out[dp + 1] = Math.round(g);
        out[dp + 2] = Math.round(b);
        out[dp + 3] = Math.round(a * 255);
      }
    }
  }
  return { width: outSize, height: outSize, data: out };
}

function alphaBlit(dst, src, x0, y0, size) {
  const scaled = resizeContain(src, 0, 0, src.width, src.height, size, 0);
  for (let y = 0; y < size; y++) {
    const ty = y0 + y;
    if (ty < 0 || ty >= dst.height) continue;
    for (let x = 0; x < size; x++) {
      const tx = x0 + x;
      if (tx < 0 || tx >= dst.width) continue;
      const sp = (y * size + x) * 4;
      const sa = scaled.data[sp + 3] / 255;
      if (sa <= 0) continue;
      const dp = (ty * dst.width + tx) * 4;
      const inv = 1 - sa;
      dst.data[dp] = Math.round(scaled.data[sp] * sa + dst.data[dp] * inv);
      dst.data[dp + 1] = Math.round(scaled.data[sp + 1] * sa + dst.data[dp + 1] * inv);
      dst.data[dp + 2] = Math.round(scaled.data[sp + 2] * sa + dst.data[dp + 2] * inv);
      dst.data[dp + 3] = 255;
    }
  }
}

const FRAME_SHEET = {
  file: 'sheet_trait_frames.png',
  cols: 3, rows: 1, isFrame: true,
  ids: ['frame_silver', 'frame_gold', 'frame_hidden'],
};

const ICON_SHEETS = [
  {
    file: 'sheet_traits_reg_1.png', cols: 4, rows: 2, isFrame: false,
    ids: ['fox_in_box', 'long_shot', 'precision_header', 'dead_ball', 'metronome', 'killer_pass', 'whipped_cross', 'long_ball'],
  },
  {
    file: 'sheet_traits_reg_2.png', cols: 4, rows: 2, isFrame: false,
    ids: ['speed_dribbler', 'press_proven', 'first_touch', 'shadow_striker', 'slide_tackle', 'press_hound', 'interceptor', 'aerial_fortress'],
  },
  {
    file: 'sheet_traits_reg_3.png', cols: 4, rows: 2, isFrame: false,
    ids: ['relentless', 'enforcer', 'bruiser', 'quick_step', 'shot_stopper', 'sweeper_gk', 'cross_claimer', 'gk_launch'],
  },
  {
    file: 'sheet_traits_hid_1.png', cols: 4, rows: 2, isFrame: false,
    ids: ['pitch_leader', 'comeback_king', 'super_sub', 'iron_lungs', 'big_game', 'fast_starter', 'screamer_hunter', 'brick_wall_gk'],
  },
  {
    file: 'sheet_traits_hid_2.png', cols: 4, rows: 2, isFrame: false,
    ids: ['aerial_titan', 'box_sweeper', 'pass_machine', 'iron_warrior', 'assist_maestro'],
  },
];

function processSheet(spec) {
  const full = decodePNG(path.join(RAW_DIR, spec.file));
  const { width: nw, height: nh, data: fd } = full;

  // 清除右下角 Gemini 低饱和灰白水印菱形
  const wmW = Math.min(280, Math.round(nw * 0.14));
  const wmH = Math.min(260, Math.round(nh * 0.22));
  for (let y = Math.max(0, nh - wmH); y < nh; y++) {
    for (let x = Math.max(0, nw - wmW); x < nw; x++) {
      const p = (y * nw + x) * 4;
      const r = fd[p], g = fd[p + 1], b = fd[p + 2];
      const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
      if ((maxC - minC) < 28 && maxC > 12 && maxC < 195) {
        fd[p] = 8; fd[p + 1] = 8; fd[p + 2] = 8; fd[p + 3] = 255;
      }
    }
  }

  const cellW = Math.floor(nw / spec.cols);
  const cellH = Math.floor(nh / spec.rows);
  const outputs = {};

  for (let idx = 0; idx < spec.ids.length; idx++) {
    const id = spec.ids[idx];
    const col = idx % spec.cols;
    const row = Math.floor(idx / spec.cols);
    const sx = col * cellW;
    const sy = row * cellH;

    const d = new Uint8Array(cellW * cellH * 4);
    for (let y = 0; y < cellH; y++) {
      const sRow = ((sy + y) * nw + sx) * 4;
      d.set(fd.subarray(sRow, sRow + cellW * 4), y * cellW * 4);
    }

    const pts = [[4, 4], [cellW - 5, 4], [4, cellH - 5], [cellW - 5, cellH - 5]];
    let bgR = 0, bgG = 0, bgB = 0;
    for (const [px, py] of pts) {
      const p = (py * cellW + px) * 4;
      bgR += d[p]; bgG += d[p + 1]; bgB += d[p + 2];
    }
    bgR /= 4; bgG /= 4; bgB /= 4;
    const colorDist = (r, g, b) => Math.hypot(r - bgR, g - bgG, b - bgB);

    const visited = new Uint8Array(cellW * cellH);
    const q = new Int32Array(cellW * cellH);
    let head = 0, tail = 0;
    const hardThresh = spec.isFrame ? 44 : 38;
    const push = (x, y) => {
      const pos = y * cellW + x;
      if (visited[pos]) return;
      const p = pos * 4;
      if (colorDist(d[p], d[p + 1], d[p + 2]) <= hardThresh) {
        visited[pos] = 1;
        q[tail++] = pos;
      }
    };
    for (let x = 0; x < cellW; x++) { push(x, 0); push(x, cellH - 1); }
    for (let y = 0; y < cellH; y++) { push(0, y); push(cellW - 1, y); }
    while (head < tail) {
      const pos = q[head++];
      d[pos * 4 + 3] = 0;
      const x = pos % cellW;
      const y = (pos - x) / cellW;
      if (x > 0) push(x - 1, y);
      if (x + 1 < cellW) push(x + 1, y);
      if (y > 0) push(x, y - 1);
      if (y + 1 < cellH) push(x, y + 1);
    }

    // 非底座图标：抠掉被封闭的大块纯黑背景洞（紧贴亮色 3px 内的黑描边完整保留）
    if (!spec.isFrame) {
      for (let y = 2; y < cellH - 2; y++) {
        for (let x = 2; x < cellW - 2; x++) {
          const pos = y * cellW + x;
          if (visited[pos]) continue;
          const p = pos * 4;
          if (colorDist(d[p], d[p + 1], d[p + 2]) <= 18) {
            let nearBright = false;
            for (let dy = -3; dy <= 3 && !nearBright; dy++) {
              const ny = y + dy;
              for (let dx = -3; dx <= 3; dx++) {
                const nx = x + dx;
                const np = (ny * cellW + nx) * 4;
                if (d[np] + d[np + 1] + d[np + 2] > 180) { nearBright = true; break; }
              }
            }
            if (!nearBright) {
              d[p + 3] = 0;
              visited[pos] = 1;
            }
          }
        }
      }
    }

    // 边缘羽化抗锯齿
    const isEdge = new Uint8Array(cellW * cellH);
    for (let y = 1; y < cellH - 1; y++) {
      for (let x = 1; x < cellW - 1; x++) {
        const pos = y * cellW + x;
        if (!visited[pos] && (visited[pos - 1] || visited[pos + 1] || visited[pos - cellW] || visited[pos + cellW])) {
          isEdge[pos] = 1;
        }
      }
    }
    for (let y = 1; y < cellH - 1; y++) {
      for (let x = 1; x < cellW - 1; x++) {
        const pos = y * cellW + x;
        if (isEdge[pos]) {
          const p = pos * 4;
          const dist = colorDist(d[p], d[p + 1], d[p + 2]);
          if (dist < 100) {
            d[p + 3] = Math.round(Math.max(0, Math.min(255, ((dist - 24) / 76) * 255)));
          }
        }
      }
    }

    let minX = cellW, minY = cellH, maxX = 0, maxY = 0;
    for (let y = 0; y < cellH; y++) {
      for (let x = 0; x < cellW; x++) {
        if (d[(y * cellW + x) * 4 + 3] > 28) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    const cw = Math.max(1, maxX - minX + 1);
    const ch = Math.max(1, maxY - minY + 1);
    const outImg = resizeContain({ width: cellW, height: cellH, data: d }, minX, minY, cw, ch, 128, spec.isFrame ? 4 : 10);
    const outBuf = encodePNG(outImg.width, outImg.height, outImg.data);
    const key = spec.isFrame ? id : `icon_${id}`;
    fs.writeFileSync(path.join(OUT_DIR, `${key}.png`), outBuf);
    console.log(`  ✓ traits/${key}.png (${(outBuf.length / 1024).toFixed(1)} KB)`);
    outputs[key] = outImg;
  }
  return outputs;
}

const allImgs = {};
console.log('=== 1. 处理徽章底座 (3 张) ===');
Object.assign(allImgs, processSheet(FRAME_SHEET));

const regIds = [];
const hidIds = [];
console.log('\n=== 2. 处理特质核心图标 (24 常规 + 13 隐藏 = 37 张) ===');
for (const sheet of ICON_SHEETS) {
  Object.assign(allImgs, processSheet(sheet));
  if (sheet.file.includes('_reg_')) regIds.push(...sheet.ids);
  else hidIds.push(...sheet.ids);
}

// 合成验收总览图 shots/trait_badges_preview.png
const cols = 8, cell = 104, padX = 24, gapY = 30;
const regRows = Math.ceil(regIds.length / cols);
const hidRows = Math.ceil(hidIds.length / cols);
const W = padX * 2 + cols * cell;
const H = 24 + regRows * cell + gapY + regRows * cell + gapY + hidRows * cell + 24;
const preview = { width: W, height: H, data: new Uint8Array(W * H * 4) };
for (let i = 0; i < preview.data.length; i += 4) {
  preview.data[i] = 13; preview.data[i + 1] = 27; preview.data[i + 2] = 21; preview.data[i + 3] = 255;
}
function stamp(frameKey, iconKey, cx, cy, size) {
  alphaBlit(preview, allImgs[frameKey], Math.round(cx - size / 2), Math.round(cy - size / 2), size);
  const isz = Math.round(size * 0.54);
  alphaBlit(preview, allImgs[iconKey], Math.round(cx - isz / 2), Math.round(cy - isz / 2) + 1, isz);
}
let y0 = 24;
regIds.forEach((id, i) => {
  stamp('frame_gold', `icon_${id}`, padX + (i % cols) * cell + cell / 2, y0 + Math.floor(i / cols) * cell + cell / 2, 86);
});
y0 += regRows * cell + gapY;
regIds.forEach((id, i) => {
  stamp('frame_silver', `icon_${id}`, padX + (i % cols) * cell + cell / 2, y0 + Math.floor(i / cols) * cell + cell / 2, 86);
});
y0 += regRows * cell + gapY;
hidIds.forEach((id, i) => {
  stamp('frame_hidden', `icon_${id}`, padX + (i % cols) * cell + cell / 2, y0 + Math.floor(i / cols) * cell + cell / 2, 86);
});

const prevBuf = encodePNG(preview.width, preview.height, preview.data);
fs.writeFileSync(path.join(SHOTS_DIR, 'trait_badges_preview.png'), prevBuf);
console.log(`\n全部完成！共入库 ${Object.keys(allImgs).length} 张透明 PNG 到 apps/steam/assets/art/traits/，合成验收图: shots/trait_badges_preview.png (${(prevBuf.length / 1024).toFixed(1)} KB)`);
