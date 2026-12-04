/**
 * 《再开一局》战术书房 & 1:1 手牌/绝技全量切图、抠图与 WebP 压缩入库脚本
 * 读取 raw_sheets/ 下的 50 张原图，自动输出全部 203 张最终 WebP 资源：
 * - Batch 1（22 张书房专属件） -> apps/steam/assets/art/study/
 * - Batch 2+4（9 张绝技拼图 -> 59 张透明贴纸） -> apps/steam/assets/art/skills/
 * - Batch 3+4（19 张手牌拼图 -> 122 张手牌插画） -> apps/steam/assets/art/directives/
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const RAW_DIR = path.join(ROOT, 'raw_sheets');
const STUDY_DIR = path.join(ROOT, 'apps/steam/assets/art/study');
const SKILLS_DIR = path.join(ROOT, 'apps/steam/assets/art/skills');
const DIRECTIVES_DIR = path.join(ROOT, 'apps/steam/assets/art/directives');

fs.mkdirSync(STUDY_DIR, { recursive: true });
fs.mkdirSync(SKILLS_DIR, { recursive: true });
fs.mkdirSync(DIRECTIVES_DIR, { recursive: true });

// Batch 1: 22 张战术书房专属视觉件
const BATCH1_ITEMS = [
  { file: 'bg_study_desk.png', out: 'bg_study_desk.webp', w: 1280, h: 720, mode: 'cover', q: 0.86 },
  { file: 'study_shelf_rail.png', out: 'study_shelf_rail.webp', w: 760, h: 96, mode: 'trim_light_cover', q: 0.86 },
  { file: 'study_manuscript_bg.png', out: 'study_manuscript_bg.webp', w: 760, h: 380, mode: 'trim_light_cover', q: 0.86 },
  { file: 'study_notebook_paper.png', out: 'study_notebook_paper.webp', w: 440, h: 640, mode: 'cover', q: 0.86 },
  { file: 'book_spine_tiki_taka.png', out: 'book_spine_tiki_taka.webp', w: 128, h: 128, mode: 'trim_light_cover', q: 0.86 },
  { file: 'book_spine_gegenpress.png', out: 'book_spine_gegenpress.webp', w: 128, h: 128, mode: 'trim_light_cover', q: 0.86 },
  { file: 'book_spine_wing_play.png', out: 'book_spine_wing_play.webp', w: 128, h: 128, mode: 'trim_light_cover', q: 0.86 },
  { file: 'book_spine_counter.png', out: 'book_spine_counter.webp', w: 128, h: 128, mode: 'trim_light_cover', q: 0.86 },
  { file: 'book_spine_park_bus.png', out: 'book_spine_park_bus.webp', w: 128, h: 128, mode: 'trim_light_cover', q: 0.86 },
  { file: 'book_spine_balanced.png', out: 'book_spine_balanced.webp', w: 128, h: 128, mode: 'trim_light_cover', q: 0.86 },
  { file: 'book_spine_4back.png', out: 'book_spine_4back.webp', w: 128, h: 128, mode: 'trim_light_cover', q: 0.86 },
  { file: 'book_spine_3back.png', out: 'book_spine_3back.webp', w: 128, h: 128, mode: 'trim_light_cover', q: 0.86 },
  { file: 'book_spine_5back.png', out: 'book_spine_5back.webp', w: 128, h: 128, mode: 'trim_light_cover', q: 0.86 },
  { file: 'book_spine_gold_overlay.png', out: 'book_spine_gold_overlay.webp', w: 128, h: 128, mode: 'dark_matte_hollow', q: 0.88 },
  { file: 'stamp_completed_100.png', out: 'stamp_completed_100.webp', w: 256, h: 256, mode: 'white_ink_matte', q: 0.88 },
  { file: 'stamp_fusion_wax.png', out: 'stamp_fusion_wax.webp', w: 256, h: 256, mode: 'dark_sticker_matte', q: 0.88 },
  { file: 'seal_rank_lv0.png', out: 'seal_rank_lv0.webp', w: 192, h: 192, mode: 'dark_sticker_matte', q: 0.88 },
  { file: 'seal_rank_lv1_2.png', out: 'seal_rank_lv1_2.webp', w: 192, h: 192, mode: 'dark_sticker_matte', q: 0.88 },
  { file: 'seal_rank_lv3_5.png', out: 'seal_rank_lv3_5.webp', w: 192, h: 192, mode: 'dark_sticker_matte', q: 0.88 },
  { file: 'seal_rank_lv6_8.png', out: 'seal_rank_lv6_8.webp', w: 192, h: 192, mode: 'dark_sticker_matte', q: 0.88 },
  { file: 'seal_rank_lv9.png', out: 'seal_rank_lv9.webp', w: 192, h: 192, mode: 'dark_sticker_matte', q: 0.88 },
  { file: 'study_redpen_star.png', out: 'study_redpen_star.webp', w: 64, h: 64, mode: 'white_ink_matte', q: 0.88 },
];

// Batch 2+4: 9 张绝技拼图（59 格）
const SKILL_SHEETS = [
  { file: 'sheet_skills_tt.png', cols: 3, rows: 2, ids: ['sk_tt_1', 'sk_tt_2', 'sk_tt_3', 'sk_tt_4', 'sk_tt_5', 'sk_tt_6'] },
  { file: 'sheet_skills_gp.png', cols: 3, rows: 2, ids: ['sk_gp_1', 'sk_gp_2', 'sk_gp_3', 'sk_gp_4', 'sk_gp_5', 'sk_gp_6'] },
  { file: 'sheet_skills_wp.png', cols: 3, rows: 2, ids: ['sk_wp_1', 'sk_wp_2', 'sk_wp_3', 'sk_wp_4', 'sk_wp_5', 'sk_wp_6'] },
  { file: 'sheet_skills_ct.png', cols: 3, rows: 2, ids: ['sk_ct_1', 'sk_ct_2', 'sk_ct_3', 'sk_ct_4', 'sk_ct_5', 'sk_ct_6'] },
  { file: 'sheet_skills_pb.png', cols: 3, rows: 2, ids: ['sk_pb_1', 'sk_pb_2', 'sk_pb_3', 'sk_pb_4', 'sk_pb_5', 'sk_pb_6'] },
  { file: 'sheet_skills_bl.png', cols: 3, rows: 2, ids: ['sk_bl_1', 'sk_bl_2', 'sk_bl_3', 'sk_bl_4', 'sk_bl_5', 'sk_bl_6'] },
  { file: 'sheet_skills_mastery.png', cols: 4, rows: 2, ids: ['sk_m_tt', 'sk_m_gp', 'sk_m_wp', 'sk_m_ct', 'sk_m_pb', 'sk_m_bl', 'sk_ult_core'] },
  { file: 'sheet_skills_form_a.png', cols: 4, rows: 2, ids: ['sk_f_433', 'sk_f_4231', 'sk_f_442', 'sk_f_41212', 'sk_f_4411', 'sk_f_4141', 'sk_f_4222', 'sk_f_4321'] },
  { file: 'sheet_skills_form_b.png', cols: 4, rows: 2, ids: ['sk_f_352', 'sk_f_343', 'sk_f_3421', 'sk_f_3412', 'sk_f_541', 'sk_f_532', 'sk_f_523', 'sk_f_5212'] },
];

// Batch 3+4: 19 张手牌拼图（122 格）
const DIRECTIVE_SHEETS = [
  { file: 'sheet_dir_tt_atk.png', cols: 3, rows: 2, ids: ['tt_a_atk_1', 'tt_a_atk_2', 'tt_m_atk_1', 'tt_m_atk_2', 'tt_d_atk_1', 'tt_d_atk_2'] },
  { file: 'sheet_dir_tt_def.png', cols: 3, rows: 2, ids: ['tt_a_def_1', 'tt_a_def_2', 'tt_m_def_1', 'tt_m_def_2', 'tt_d_def_1', 'tt_d_def_2'] },
  { file: 'sheet_dir_gp_atk.png', cols: 3, rows: 2, ids: ['gp_a_atk_1', 'gp_a_atk_2', 'gp_m_atk_1', 'gp_m_atk_2', 'gp_d_atk_1', 'gp_d_atk_2'] },
  { file: 'sheet_dir_gp_def.png', cols: 3, rows: 2, ids: ['gp_a_def_1', 'gp_a_def_2', 'gp_m_def_1', 'gp_m_def_2', 'gp_d_def_1', 'gp_d_def_2'] },
  { file: 'sheet_dir_wp_atk.png', cols: 3, rows: 2, ids: ['wp_a_atk_1', 'wp_a_atk_2', 'wp_m_atk_1', 'wp_m_atk_2', 'wp_d_atk_1', 'wp_d_atk_2'] },
  { file: 'sheet_dir_wp_def.png', cols: 3, rows: 2, ids: ['wp_a_def_1', 'wp_a_def_2', 'wp_m_def_1', 'wp_m_def_2', 'wp_d_def_1', 'wp_d_def_2'] },
  { file: 'sheet_dir_ct_atk.png', cols: 3, rows: 2, ids: ['ct_a_atk_1', 'ct_a_atk_2', 'ct_m_atk_1', 'ct_m_atk_2', 'ct_d_atk_1', 'ct_d_atk_2'] },
  { file: 'sheet_dir_ct_def.png', cols: 3, rows: 2, ids: ['ct_a_def_1', 'ct_a_def_2', 'ct_m_def_1', 'ct_m_def_2', 'ct_d_def_1', 'ct_d_def_2'] },
  { file: 'sheet_dir_pb_atk.png', cols: 3, rows: 2, ids: ['pb_a_atk_1', 'pb_a_atk_2', 'pb_m_atk_1', 'pb_m_atk_2', 'pb_d_atk_1', 'pb_d_atk_2'] },
  { file: 'sheet_dir_pb_def.png', cols: 3, rows: 2, ids: ['pb_a_def_1', 'pb_a_def_2', 'pb_m_def_1', 'pb_m_def_2', 'pb_d_def_1', 'pb_d_def_2'] },
  { file: 'sheet_dir_bl_atk.png', cols: 3, rows: 2, ids: ['bl_a_atk_1', 'bl_a_atk_2', 'bl_m_atk_1', 'bl_m_atk_2', 'bl_d_atk_1', 'bl_d_atk_2'] },
  { file: 'sheet_dir_bl_def.png', cols: 3, rows: 2, ids: ['bl_a_def_1', 'bl_a_def_2', 'bl_m_def_1', 'bl_m_def_2', 'bl_d_def_1', 'bl_d_def_2'] },
  { file: 'sheet_dir_fu_4back.png', cols: 3, rows: 2, ids: ['fu_4_tt', 'fu_4_gp', 'fu_4_wp', 'fu_4_ct', 'fu_4_pb', 'fu_4_bl'] },
  { file: 'sheet_dir_fu_3back.png', cols: 3, rows: 2, ids: ['fu_3_tt', 'fu_3_gp', 'fu_3_wp', 'fu_3_ct', 'fu_3_pb', 'fu_3_bl'] },
  { file: 'sheet_dir_fu_5back.png', cols: 3, rows: 2, ids: ['fu_5_tt', 'fu_5_gp', 'fu_5_wp', 'fu_5_ct', 'fu_5_pb', 'fu_5_bl'] },
  { file: 'sheet_dir_fm_4a.png', cols: 4, rows: 2, ids: ['fm_433_atk', 'fm_433_def', 'fm_4231_atk', 'fm_4231_def', 'fm_442_atk', 'fm_442_def', 'fm_41212_atk', 'fm_41212_def'] },
  { file: 'sheet_dir_fm_4b.png', cols: 4, rows: 2, ids: ['fm_4411_atk', 'fm_4411_def', 'fm_4141_atk', 'fm_4141_def', 'fm_4222_atk', 'fm_4222_def', 'fm_4321_atk', 'fm_4321_def'] },
  { file: 'sheet_dir_fm_3.png', cols: 4, rows: 2, ids: ['fm_352_atk', 'fm_352_def', 'fm_343_atk', 'fm_343_def', 'fm_3421_atk', 'fm_3421_def', 'fm_3412_atk', 'fm_3412_def'] },
  { file: 'sheet_dir_fm_5.png', cols: 4, rows: 2, ids: ['fm_541_atk', 'fm_541_def', 'fm_532_atk', 'fm_532_def', 'fm_523_atk', 'fm_523_def', 'fm_5212_atk', 'fm_5212_def'] },
];

// 先检查 50 张原图是否齐全
const allExpected = [
  ...BATCH1_ITEMS.map((x) => x.file),
  ...SKILL_SHEETS.map((x) => x.file),
  ...DIRECTIVE_SHEETS.map((x) => x.file),
];
const missing = allExpected.filter((f) => !fs.existsSync(path.join(RAW_DIR, f)));
if (missing.length > 0) {
  console.error('raw_sheets/ 缺少原图:', missing.join(', '));
  process.exit(1);
}

let playwright;
for (const p of [
  path.join(ROOT, 'node_modules/playwright'),
  '/tmp/pw/node_modules/playwright',
]) {
  if (fs.existsSync(p)) {
    playwright = require(p);
    break;
  }
}
if (!playwright) playwright = require('playwright');

const browser = await playwright.chromium.launch({
  headless: true,
  args: ['--single-process', '--no-sandbox', '--disable-gpu'],
});
const page = await browser.newPage();

function readDataUrl(filePath) {
  const buf = fs.readFileSync(filePath);
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8;
  const isWebp = buf.slice(0, 4).toString('ascii') === 'RIFF';
  const mime = isJpeg ? 'image/jpeg' : isWebp ? 'image/webp' : 'image/png';
  return `data:${mime};base64,${buf.toString('base64')}`;
}

let totalBytes = 0;
let totalCount = 0;

// 1. 处理 Batch 1 (22 张)
console.log('=== Batch 1: 战术书房专属视觉件 (22 张) ===');
for (const item of BATCH1_ITEMS) {
  const srcDataUrl = readDataUrl(path.join(RAW_DIR, item.file));
  const b64 = await page.evaluate(async ({ srcDataUrl, item }) => {
    const img = new Image();
    img.src = srcDataUrl;
    await img.decode();

    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    const srcC = document.createElement('canvas');
    srcC.width = nw;
    srcC.height = nh;
    const sctx = srcC.getContext('2d');
    sctx.drawImage(img, 0, 0);

    const drawCover = (fromCanvas, sx, sy, sw, sh, outW, outH) => {
      const outC = document.createElement('canvas');
      outC.width = outW;
      outC.height = outH;
      const octx = outC.getContext('2d');
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';
      const targetRatio = outW / outH;
      const srcRatio = sw / sh;
      let cx = sx, cy = sy, cw = sw, ch = sh;
      if (srcRatio > targetRatio) {
        cw = sh * targetRatio;
        cx = sx + (sw - cw) / 2;
      } else {
        ch = sw / targetRatio;
        cy = sy + (sh - ch) / 2;
      }
      octx.drawImage(fromCanvas, cx, cy, cw, ch, 0, 0, outW, outH);
      return outC;
    };

    const drawContain = (fromCanvas, sx, sy, sw, sh, outW, outH, padRatio, withShadow) => {
      const outC = document.createElement('canvas');
      outC.width = outW;
      outC.height = outH;
      const octx = outC.getContext('2d');
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';
      const padX = Math.round(outW * padRatio);
      const padY = Math.round(outH * padRatio);
      const availW = outW - padX * 2;
      const availH = outH - padY * 2;
      const scale = Math.min(availW / sw, availH / sh);
      const dw = Math.round(sw * scale);
      const dh = Math.round(sh * scale);
      const dx = Math.round((outW - dw) / 2);
      const dy = Math.round((outH - dh) / 2);
      if (withShadow) {
        octx.save();
        octx.shadowColor = 'rgba(22, 26, 24, 0.36)';
        octx.shadowBlur = 4;
        octx.shadowOffsetX = 2;
        octx.shadowOffsetY = 3;
        octx.drawImage(fromCanvas, sx, sy, sw, sh, dx, dy, dw, dh);
        octx.restore();
      } else {
        octx.drawImage(fromCanvas, sx, sy, sw, sh, dx, dy, dw, dh);
      }
      return outC;
    };

    if (item.mode === 'cover') {
      const outC = drawCover(srcC, 0, 0, nw, nh, item.w, item.h);
      return outC.toDataURL('image/webp', item.q).split(',')[1];
    }

    if (item.mode === 'trim_light_cover') {
      const idata = sctx.getImageData(0, 0, nw, nh);
      const d = idata.data;
      const corners = [
        [2, 2], [nw - 3, 2], [2, nh - 3], [nw - 3, nh - 3],
      ];
      let cR = 0, cG = 0, cB = 0;
      for (const [x, y] of corners) {
        const p = (y * nw + x) * 4;
        cR += d[p]; cG += d[p + 1]; cB += d[p + 2];
      }
      cR /= 4; cG /= 4; cB /= 4;
      const isLightOuter = cR > 215 && cG > 210 && cB > 195;
      let minX = 0, minY = 0, maxX = nw - 1, maxY = nh - 1;
      if (isLightOuter) {
        const visited = new Uint8Array(nw * nh);
        const q = new Int32Array(nw * nh);
        let head = 0, tail = 0;
        const dist = (r, g, b) => Math.hypot(r - cR, g - cG, b - cB);
        const push = (x, y) => {
          const pos = y * nw + x;
          if (visited[pos]) return;
          const p = pos * 4;
          if (dist(d[p], d[p + 1], d[p + 2]) <= 40) {
            visited[pos] = 1;
            q[tail++] = pos;
          }
        };
        for (let x = 0; x < nw; x++) { push(x, 0); push(x, nh - 1); }
        for (let y = 0; y < nh; y++) { push(0, y); push(nw - 1, y); }
        while (head < tail) {
          const pos = q[head++];
          const x = pos % nw;
          const y = (pos - x) / nw;
          if (x > 0) push(x - 1, y);
          if (x + 1 < nw) push(x + 1, y);
          if (y > 0) push(x, y - 1);
          if (y + 1 < nh) push(x, y + 1);
        }
        minX = nw; minY = nh; maxX = 0; maxY = 0;
        for (let y = 0; y < nh; y++) {
          for (let x = 0; x < nw; x++) {
            if (!visited[y * nw + x]) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        if (maxX <= minX + 10 || maxY <= minY + 10) {
          minX = 0; minY = 0; maxX = nw - 1; maxY = nh - 1;
        }
      }
      const outC = drawCover(srcC, minX, minY, maxX - minX + 1, maxY - minY + 1, item.w, item.h);
      return outC.toDataURL('image/webp', item.q).split(',')[1];
    }

    if (item.mode === 'white_ink_matte') {
      const idata = sctx.getImageData(0, 0, nw, nh);
      const d = idata.data;
      let minX = nw, minY = nh, maxX = 0, maxY = 0;
      for (let y = 0; y < nh; y++) {
        for (let x = 0; x < nw; x++) {
          const p = (y * nw + x) * 4;
          const r = d[p], g = d[p + 1], b = d[p + 2];
          // 白底转透明：越接近白色越透明，保留朱红油墨/红笔纹理
          const whiteDist = Math.hypot(255 - r, 255 - g, 255 - b);
          if (whiteDist < 24) {
            d[p + 3] = 0;
          } else if (whiteDist < 120) {
            d[p + 3] = Math.round(((whiteDist - 24) / 96) * 255);
          } else {
            d[p + 3] = 255;
          }
          if (d[p + 3] > 28) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      sctx.putImageData(idata, 0, 0);
      const cw = Math.max(1, maxX - minX + 1);
      const ch = Math.max(1, maxY - minY + 1);
      const outC = drawContain(srcC, minX, minY, cw, ch, item.w, item.h, 0.05, false);
      return outC.toDataURL('image/webp', item.q).split(',')[1];
    }

    // dark_sticker_matte 或 dark_matte_hollow
    const idata = sctx.getImageData(0, 0, nw, nh);
    const d = idata.data;
    const samplePts = [[4, 4], [nw - 5, 4], [4, nh - 5], [nw - 5, nh - 5]];
    let bgR = 0, bgG = 0, bgB = 0;
    for (const [sx, sy] of samplePts) {
      const p = (sy * nw + sx) * 4;
      bgR += d[p]; bgG += d[p + 1]; bgB += d[p + 2];
    }
    bgR /= 4; bgG /= 4; bgB /= 4;
    const colorDist = (r, g, b) => Math.hypot(r - bgR, g - bgG, b - bgB);
    const visited = new Uint8Array(nw * nh);
    const q = new Int32Array(nw * nh);
    let head = 0, tail = 0;
    const hardThresh = item.mode === 'dark_matte_hollow' ? 52 : 46;

    const push = (x, y) => {
      const pos = y * nw + x;
      if (visited[pos]) return;
      const p = pos * 4;
      if (colorDist(d[p], d[p + 1], d[p + 2]) <= hardThresh) {
        visited[pos] = 1;
        q[tail++] = pos;
      }
    };
    for (let x = 0; x < nw; x++) { push(x, 0); push(x, nh - 1); }
    for (let y = 0; y < nh; y++) { push(0, y); push(nw - 1, y); }
    if (item.mode === 'dark_matte_hollow') {
      push(Math.floor(nw / 2), Math.floor(nh / 2));
    }
    while (head < tail) {
      const pos = q[head++];
      d[pos * 4 + 3] = 0;
      const x = pos % nw;
      const y = (pos - x) / nw;
      if (x > 0) push(x - 1, y);
      if (x + 1 < nw) push(x + 1, y);
      if (y > 0) push(x, y - 1);
      if (y + 1 < nh) push(x, y + 1);
    }

    // 2px 边缘羽化
    const isBgEdge = new Uint8Array(nw * nh);
    for (let y = 1; y < nh - 1; y++) {
      for (let x = 1; x < nw - 1; x++) {
        const pos = y * nw + x;
        if (!visited[pos] && (visited[pos - 1] || visited[pos + 1] || visited[pos - nw] || visited[pos + nw])) {
          isBgEdge[pos] = 1;
        }
      }
    }
    for (let y = 1; y < nh - 1; y++) {
      for (let x = 1; x < nw - 1; x++) {
        const pos = y * nw + x;
        if (isBgEdge[pos]) {
          const p = pos * 4;
          const dist = colorDist(d[p], d[p + 1], d[p + 2]);
          if (dist < 110) {
            d[p + 3] = Math.round(Math.max(0, Math.min(255, ((dist - 36) / 74) * 255)));
          }
        }
      }
    }
    sctx.putImageData(idata, 0, 0);

    let minX = nw, minY = nh, maxX = 0, maxY = 0;
    for (let y = 0; y < nh; y++) {
      for (let x = 0; x < nw; x++) {
        if (d[(y * nw + x) * 4 + 3] > 28) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    const cw = Math.max(1, maxX - minX + 1);
    const ch = Math.max(1, maxY - minY + 1);
    const outC = drawContain(
      srcC, minX, minY, cw, ch, item.w, item.h,
      item.mode === 'dark_matte_hollow' ? 0.02 : 0.045,
      item.mode === 'dark_sticker_matte'
    );
    return outC.toDataURL('image/webp', item.q).split(',')[1];
  }, { srcDataUrl, item });

  const buf = Buffer.from(b64, 'base64');
  fs.writeFileSync(path.join(STUDY_DIR, item.out), buf);
  totalBytes += buf.length;
  totalCount++;
  console.log(`  ✓ study/${item.out} (${(buf.length / 1024).toFixed(1)} KB)`);
}

// 2. 处理 Batch 2+4: 9 张绝技拼图 -> 59 张 256×256 透明 WebP
console.log('\n=== Batch 2+4: 主动绝技透明贴纸拼图 (9 张 -> 59 个) ===');
for (const sheet of SKILL_SHEETS) {
  const srcDataUrl = readDataUrl(path.join(RAW_DIR, sheet.file));
  const results = await page.evaluate(async ({ srcDataUrl, cols, rows, count }) => {
    const img = new Image();
    img.src = srcDataUrl;
    await img.decode();
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    const cellW = Math.floor(nw / cols);
    const cellH = Math.floor(nh / rows);
    const out = [];

    for (let idx = 0; idx < count; idx++) {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const sx = col * cellW;
      const sy = row * cellH;

      const c = document.createElement('canvas');
      c.width = cellW;
      c.height = cellH;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, sx, sy, cellW, cellH, 0, 0, cellW, cellH);

      const idata = ctx.getImageData(0, 0, cellW, cellH);
      const d = idata.data;
      const pts = [[3, 3], [cellW - 4, 3], [3, cellH - 4], [cellW - 4, cellH - 4]];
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
      const push = (x, y) => {
        const pos = y * cellW + x;
        if (visited[pos]) return;
        const p = pos * 4;
        if (colorDist(d[p], d[p + 1], d[p + 2]) <= 46) {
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

      const isBgEdge = new Uint8Array(cellW * cellH);
      for (let y = 1; y < cellH - 1; y++) {
        for (let x = 1; x < cellW - 1; x++) {
          const pos = y * cellW + x;
          if (!visited[pos] && (visited[pos - 1] || visited[pos + 1] || visited[pos - cellW] || visited[pos + cellW])) {
            isBgEdge[pos] = 1;
          }
        }
      }
      for (let y = 1; y < cellH - 1; y++) {
        for (let x = 1; x < cellW - 1; x++) {
          const pos = y * cellW + x;
          if (isBgEdge[pos]) {
            const p = pos * 4;
            const dist = colorDist(d[p], d[p + 1], d[p + 2]);
            if (dist < 110) {
              d[p + 3] = Math.round(Math.max(0, Math.min(255, ((dist - 36) / 74) * 255)));
            }
          }
        }
      }
      ctx.putImageData(idata, 0, 0);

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

      const outC = document.createElement('canvas');
      outC.width = 256;
      outC.height = 256;
      const octx = outC.getContext('2d');
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';
      const pad = 12;
      const avail = 256 - pad * 2;
      const scale = Math.min(avail / cw, avail / ch);
      const dw = Math.round(cw * scale);
      const dh = Math.round(ch * scale);
      const dx = Math.round((256 - dw) / 2);
      const dy = Math.round((256 - dh) / 2);
      octx.save();
      octx.shadowColor = 'rgba(22, 26, 24, 0.35)';
      octx.shadowBlur = 4;
      octx.shadowOffsetX = 2;
      octx.shadowOffsetY = 3;
      octx.drawImage(c, minX, minY, cw, ch, dx, dy, dw, dh);
      octx.restore();
      out.push(outC.toDataURL('image/webp', 0.84).split(',')[1]);
    }
    return out;
  }, { srcDataUrl, cols: sheet.cols, rows: sheet.rows, count: sheet.ids.length });

  let sheetKB = 0;
  sheet.ids.forEach((id, idx) => {
    const buf = Buffer.from(results[idx], 'base64');
    fs.writeFileSync(path.join(SKILLS_DIR, `sk_${id}.webp`), buf);
    totalBytes += buf.length;
    totalCount++;
    sheetKB += buf.length / 1024;
  });
  console.log(`  ✓ ${sheet.file} -> ${sheet.ids.length} 张 (${sheetKB.toFixed(1)} KB)`);
}

// 3. 处理 Batch 3+4: 19 张手牌拼图 -> 122 张 256×256 WebP
console.log('\n=== Batch 3+4: 临场手牌插画拼图 (19 张 -> 122 张) ===');
for (const sheet of DIRECTIVE_SHEETS) {
  const srcDataUrl = readDataUrl(path.join(RAW_DIR, sheet.file));
  const results = await page.evaluate(async ({ srcDataUrl, cols, rows, count }) => {
    const img = new Image();
    img.src = srcDataUrl;
    await img.decode();
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    const cellW = Math.floor(nw / cols);
    const cellH = Math.floor(nh / rows);
    const out = [];

    for (let idx = 0; idx < count; idx++) {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const sx = col * cellW;
      const sy = row * cellH;

      const c = document.createElement('canvas');
      c.width = cellW;
      c.height = cellH;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, sx, sy, cellW, cellH, 0, 0, cellW, cellH);

      const idata = ctx.getImageData(0, 0, cellW, cellH);
      const d = idata.data;
      const pts = [[2, 2], [cellW - 3, 2], [2, cellH - 3], [cellW - 3, cellH - 3]];
      let bgR = 0, bgG = 0, bgB = 0;
      for (const [px, py] of pts) {
        const p = (py * cellW + px) * 4;
        bgR += d[p]; bgG += d[p + 1]; bgB += d[p + 2];
      }
      bgR /= 4; bgG /= 4; bgB /= 4;

      // 从四边向内扫描，裁掉格间纯白/浅米色留白，紧贴圆角黑框/金框
      const isGap = (r, g, b) => Math.hypot(r - bgR, g - bgG, b - bgB) < 30;
      let minX = 0, maxX = cellW - 1, minY = 0, maxY = cellH - 1;
      const maxTrimX = Math.floor(cellW * 0.16);
      const maxTrimY = Math.floor(cellH * 0.16);

      const colMostlyGap = (x) => {
        let nonGap = 0;
        for (let y = maxTrimY; y < cellH - maxTrimY; y += 2) {
          const p = (y * cellW + x) * 4;
          if (!isGap(d[p], d[p + 1], d[p + 2])) nonGap++;
        }
        return nonGap < 6;
      };
      const rowMostlyGap = (y) => {
        let nonGap = 0;
        for (let x = maxTrimX; x < cellW - maxTrimX; x += 2) {
          const p = (y * cellW + x) * 4;
          if (!isGap(d[p], d[p + 1], d[p + 2])) nonGap++;
        }
        return nonGap < 6;
      };

      while (minX < maxTrimX && colMostlyGap(minX)) minX++;
      while (maxX > cellW - 1 - maxTrimX && colMostlyGap(maxX)) maxX--;
      while (minY < maxTrimY && rowMostlyGap(minY)) minY++;
      while (maxY > cellH - 1 - maxTrimY && rowMostlyGap(maxY)) maxY--;

      // 稍微向内收 2px 去掉外圈残留灰边，保证满幅 256×256
      const cw = Math.max(16, maxX - minX + 1 - 4);
      const ch = Math.max(16, maxY - minY + 1 - 4);
      const cx = minX + 2;
      const cy = minY + 2;

      const outC = document.createElement('canvas');
      outC.width = 256;
      outC.height = 256;
      const octx = outC.getContext('2d');
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';
      // 居中 cover 裁切为正方形
      let fx = cx, fy = cy, fw = cw, fh = ch;
      if (cw > ch) {
        fw = ch;
        fx = cx + (cw - ch) / 2;
      } else if (ch > cw) {
        fh = cw;
        fy = cy + (ch - cw) / 2;
      }
      octx.drawImage(c, fx, fy, fw, fh, 0, 0, 256, 256);
      out.push(outC.toDataURL('image/webp', 0.82).split(',')[1]);
    }
    return out;
  }, { srcDataUrl, cols: sheet.cols, rows: sheet.rows, count: sheet.ids.length });

  let sheetKB = 0;
  sheet.ids.forEach((id, idx) => {
    const buf = Buffer.from(results[idx], 'base64');
    fs.writeFileSync(path.join(DIRECTIVES_DIR, `dir_${id}.webp`), buf);
    totalBytes += buf.length;
    totalCount++;
    sheetKB += buf.length / 1024;
  });
  console.log(`  ✓ ${sheet.file} -> ${sheet.ids.length} 张 (${sheetKB.toFixed(1)} KB)`);
}

await browser.close();
console.log(`\n全部完成！共入库 ${totalCount} 张 WebP 资源，总体积 ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
