#!/usr/bin/env node
/**
 * 《再开一局》V3 宣传片全套原始实机素材自动化录制管线（V1 / V2 / V4，排除 V3）
 *
 * 严格遵循 docs/PROMO_VIDEOS_BRIEF_V3.md & docs/PROMO_FOOTAGE_GAP_LIST.md 规范：
 *  1. 统一画幅 1280×720 (HiDPI 2x)，100% Playwright 原生 recordVideo 录制。
 *  2. 彻底关闭新手引导 (tutorialDone.skippedAll = true)，零引导弹窗遮挡。
 *  3. 零选秀开包 / 抽卡镜头（严格排除 DraftScreen）。
 *  4. 完整覆盖 P0-A（真老号 T1 王朝 17/21 奖杯 + 3 代队长传承）、P0-B（中期号 + 老号两版带真实进球与 0.25x 子弹时间触发）、
 *     P1-C（序章 90+2' KeyF 绝杀 + 恩师来电 + 家乡晨雾）、P1-D（S1→S2→S4→S7 跨赛季报纸跳跃）。
 *  5. 支持中英双语一键录制：--locale=zh-CN / --locale=en，支持 --only=clip_01,clip_06,clip_07,clip_08,clip_09。
 *  6. 不修改任何游戏源码，不触发 build / deploy / git。
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const VIDEO_W = 1280;
const VIDEO_H = 720;

const localeArg = process.argv.find((a) => a.startsWith('--locale='));
const LOCALE = localeArg ? localeArg.split('=')[1] : 'zh-CN';
const onlyArg = process.argv.find((a) => a.startsWith('--only='));
const ONLY_SET = onlyArg ? new Set(onlyArg.split('=')[1].split(',').map((s) => s.trim()).filter(Boolean)) : null;

const OUT_DIR = path.join(ROOT, 'shots', 'promo', `v3_footage_${LOCALE}`);
const CLIPS_DIR = path.join(OUT_DIR, 'clips');
const PREVIEWS_DIR = path.join(OUT_DIR, 'previews');
const RAW_DIR = path.join(OUT_DIR, '_raw');
fs.mkdirSync(CLIPS_DIR, { recursive: true });
fs.mkdirSync(PREVIEWS_DIR, { recursive: true });
fs.mkdirSync(RAW_DIR, { recursive: true });

// ============================================================
// 工具定位：Playwright / Headless Chromium / FFmpeg
// ============================================================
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
        const c = path.join(cacheDir, d, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell');
        if (fs.existsSync(c)) return c;
      }
    }
  }
  return undefined;
}

function findPlaywrightFfmpeg() {
  const cacheDir = path.join(process.env.HOME || '', 'Library/Caches/ms-playwright');
  if (fs.existsSync(cacheDir)) {
    for (const d of fs.readdirSync(cacheDir)) {
      if (d.startsWith('ffmpeg-')) {
        const c = path.join(cacheDir, d, 'ffmpeg-mac');
        if (fs.existsSync(c)) return c;
      }
    }
  }
  return null;
}

const { chromium } = loadPlaywright();
const execPath = findHeadlessShell();
const ffmpegBin = findPlaywrightFfmpeg();
if (!ffmpegBin) throw new Error('Playwright ffmpeg-mac not found');

async function launchBrowser() {
  return chromium.launch({
    ...(execPath ? { executablePath: execPath } : {}),
    headless: true,
    args: ['--single-process', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
}

// ============================================================
// 本地静态资源路由拦截（零端口冲突）
// ============================================================
async function attachLocalRoutes(page) {
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.jpg': 'image/jpeg',
    '.m4a': 'audio/mp4',
    '.mp4': 'video/mp4',
    '.css': 'text/css; charset=utf-8',
  };
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith('http://fm.test/') || url.startsWith('http://localhost/')) {
      const rel = url.replace(/^https?:\/\/[^/]+\//, '').split('?')[0];
      const file = path.join(ROOT, 'apps', 'steam', rel || 'index.html');
      if (fs.existsSync(file) && fs.statSync(file).isFile()) {
        const ext = path.extname(file).toLowerCase();
        return route.fulfill({ path: file, contentType: types[ext] || 'application/octet-stream' });
      }
    }
    return route.continue().catch(() => route.abort());
  });
}

// ============================================================
// 交互与状态辅助原语
// ============================================================
async function smoothMove(page, x, y, steps = 10) {
  await page.mouse.move(x, y, { steps });
}

async function smoothClick(page, x, y, { hoverMs = 260, afterMs = 450, steps = 10 } = {}) {
  await page.mouse.move(x, y, { steps });
  if (hoverMs > 0) await page.waitForTimeout(hoverMs);
  await page.mouse.click(x, y);
  if (afterMs > 0) await page.waitForTimeout(afterMs);
}

async function disableTutorial(page) {
  await page.evaluate(() => {
    const t = window.__FM_TEST__;
    if (!t) return;
    const tut = t.getTutorial?.();
    if (tut && typeof tut === 'object') tut.skippedAll = true;
    const st = t.getState?.();
    if (st && typeof st === 'object') {
      st.tutorialDone = { ...(st.tutorialDone || {}), skippedAll: true };
    }
  }).catch(() => {});
}

async function bootGame(page, { preloadSave = null } = {}) {
  await attachLocalRoutes(page);
  if (preloadSave) {
    await page.addInitScript((raw) => {
      try {
        window.localStorage.setItem('fm_league_active_slot', 'slot_1');
        window.localStorage.setItem('fm_league_save_v1_slot_1', raw);
      } catch {}
    }, preloadSave);
  }
  await page.goto(`http://fm.test/?e2e=1&lang=${encodeURIComponent(LOCALE)}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.__FM_TEST__ !== 'undefined', null, { timeout: 15000 });
  await page.evaluate((loc) => window.__FM_TEST__?.setLocale?.(loc), LOCALE);
  await disableTutorial(page);
  await page.waitForTimeout(800);
  // 跳过启动动画进入标题页
  await page.mouse.click(640, 360);
  await page.waitForTimeout(700);
}

/**
 * 跳过选秀快速创建一个处于 SUMMER_WINDOW 的干净基准存档 JSON（零开包录屏）
 */
async function createBaselineSummerSave() {
  const browser = await launchBrowser();
  try {
    const ctx = await browser.newContext({
      locale: LOCALE,
      viewport: { width: VIDEO_W, height: VIDEO_H },
      deviceScaleFactor: 2,
    });
    const page = await ctx.newPage();
    await bootGame(page);

    await smoothClick(page, 380, 464, { hoverMs: 100, afterMs: 700 });
    let route = await page.evaluate(() => window.__FM_TEST__.getRoute());
    if (route === 'prologue') {
      await smoothClick(page, 1177, 50, { hoverMs: 100, afterMs: 700 });
    }
    await smoothClick(page, 1116, 672, { hoverMs: 100, afterMs: 600 });
    await smoothClick(page, 1116, 672, { hoverMs: 100, afterMs: 800 });
    await disableTutorial(page);

    route = await page.evaluate(() => window.__FM_TEST__.getRoute());
    if (route === 'draft') {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      for (let pack = 0; pack < 3; pack++) {
        await smoothClick(page, 640, 550, { hoverMs: 80, afterMs: 450 });
        await smoothClick(page, 1170, 149, { hoverMs: 80, afterMs: 220 });
        await smoothClick(page, 640, 573, { hoverMs: 80, afterMs: 350 });
      }
      await page.waitForTimeout(500);
    }

    const saveRaw = await page.evaluate((loc) => {
      const st = window.__FM_TEST__.getState();
      st.tutorialDone = { ...(st.tutorialDone || {}), skippedAll: true };
      st.clubFunds = 8500000;
      st.metaPointsTotal = Math.max(st.metaPointsTotal || 0, 60);
      st.prologueCompleted = true;

      if (Array.isArray(st.youthAcademy) && st.youthAcademy.length > 0) {
        st.youthAcademy.forEach((p, idx) => {
          p.youthScratched = false;
          if (idx === 0) {
            p.name = loc === 'en' ? 'L. Vance' : '陈星河';
            p.age = 17;
            p.role = 'ST';
            p.tier = 'S';
            p.ca = 70;
            p.pa = 92;
            p.cost = 180000;
            p.marketValue = 420000;
            p.attributes = {
              ...(p.attributes || {}),
              pace: 84,
              shooting: 78,
              passing: 72,
              dribbling: 82,
              defending: 38,
              physical: 70,
              composure: 79,
              positioning: 76,
              goalkeeping: 18,
            };
            p.goldTraits = ['禁区杀手'];
          }
        });
      }

      if (Array.isArray(st.transferMarket) && st.transferMarket.length > 0) {
        st.transferMarket.forEach((p, idx) => {
          if (idx === 0) {
            p.cost = 900000;
            p.marketValue = 900000;
            p.ca = Math.max(p.ca || 70, 74);
            p.pa = Math.max(p.pa || 82, 84);
            p.tier = 'A';
            p.age = 24;
            p.loanAvailable = false;
            p.isLoanOnly = false;
          }
        });
      }

      window.localStorage.setItem('fm_league_active_slot', 'slot_1');
      const raw = JSON.stringify(st);
      window.localStorage.setItem('fm_league_save_v1_slot_1', raw);
      return raw;
    }, LOCALE);

    await ctx.close();
    console.log(`✅ 基准夏窗存档已生成 (${(saveRaw.length / 1024).toFixed(0)} KB)`);
    return saveRaw;
  } finally {
    await browser.close();
  }
}

// ============================================================
// 视频帧精准裁切 + 3 关键帧预览提取
// ============================================================
function extractPreviews(outWebm, clipName, safeDur) {
  const stamps = [
    { tag: '1_start', t: Math.min(0.4, safeDur * 0.15) },
    { tag: '2_mid', t: safeDur * 0.5 },
    { tag: '3_end', t: Math.max(0.2, safeDur - 0.4) },
  ];
  const previews = [];
  for (const s of stamps) {
    const pngPath = path.join(PREVIEWS_DIR, `${clipName}_${s.tag}.png`);
    execFileSync(ffmpegBin, [
      '-y',
      '-ss', String(Number(s.t.toFixed(2))),
      '-i', outWebm,
      '-frames:v', '1',
      pngPath,
    ], { stdio: 'pipe' });
    previews.push(pngPath);
  }
  return previews;
}

function finalizeClip(rawWebmPath, clipName, trimStartSec, durationSec, meta = {}) {
  const outWebm = path.join(CLIPS_DIR, `${clipName}.webm`);
  const safeStart = Math.max(0, Number(trimStartSec.toFixed(2)));
  const safeDur = Math.max(2.0, Number(durationSec.toFixed(2)));

  execFileSync(ffmpegBin, [
    '-y',
    '-ss', String(safeStart),
    '-i', rawWebmPath,
    '-t', String(safeDur),
    '-c:v', 'libvpx-vp9',
    '-crf', '22',
    '-b:v', '0',
    '-deadline', 'realtime',
    '-cpu-used', '4',
    '-an',
    outWebm,
  ], { stdio: 'pipe' });

  const previews = extractPreviews(outWebm, clipName, safeDur);
  const sizeKB = Number((fs.statSync(outWebm).size / 1024).toFixed(1));
  console.log(`  🎬 ${clipName}.webm — ${safeDur}s, ${sizeKB} KB`);
  return {
    clipName,
    webmPath: outWebm,
    durationSec: safeDur,
    sizeKB,
    previews,
    ...meta,
  };
}

async function runRecordedSession(sessionName, preloadSave, fn) {
  const browser = await launchBrowser();
  let rawWebmPath;
  let segments;
  try {
    const ctx = await browser.newContext({
      locale: LOCALE,
      viewport: { width: VIDEO_W, height: VIDEO_H },
      deviceScaleFactor: 2,
      recordVideo: { dir: RAW_DIR, size: { width: VIDEO_W, height: VIDEO_H } },
    });
    const t0 = Date.now();
    const sec = () => Number(((Date.now() - t0) / 1000).toFixed(2));
    const page = await ctx.newPage();
    await bootGame(page, { preloadSave });

    segments = await fn(page, sec);

    const videoHandle = page.video();
    await page.close();
    rawWebmPath = await videoHandle.path();
    await ctx.close();
  } finally {
    await browser.close();
  }

  const results = [];
  for (const seg of segments) {
    const res = finalizeClip(rawWebmPath, seg.name, seg.start, seg.end - seg.start, seg.meta);
    results.push(res);
  }
  return results;
}

// ============================================================
// 构造 P0-A 真老号王朝存档（T1 超级联赛 · 第 7 赛季 · 17/21 奖杯 · 3 代队长传承）
// ============================================================
function buildDynastySave(baselineSave, { phase = 'SEASON_END', pendingHeir = true } = {}) {
  const st = JSON.parse(baselineSave);
  const isEn = LOCALE === 'en';
  const uClub = st.clubs.find((c) => c.id === st.userClubId) || st.clubs[0];
  const squad = uClub?.squad || [];

  // 3 代接班人（18~20岁），老队长为第 2 代传奇季承宇 / M. Brooks（非序章 #10）
  const heirNames = isEn ? ['L. Vance', 'T. Silva', 'E. Cole'] : ['陈星河', '林致远', '周子昂'];
  const candIds = [];
  for (let i = 0; i < Math.min(3, squad.length); i++) {
    squad[i].name = heirNames[i];
    squad[i].age = 18 + i;
    squad[i].ca = 88 - i * 2;
    squad[i].pa = 96 - i * 2;
    squad[i].tier = 'S';
    candIds.push(squad[i].id);
  }

  const mvp = squad[0] || { name: heirNames[0], role: 'ST', ca: 88 };
  const gen2CapName = isEn ? 'M. Brooks' : '季承宇';
  const clubName = uClub.name;

  st.phase = phase;
  st.currentTier = 1;
  st.bestTier = 1;
  st.seasonNumber = 7;
  st.clubFunds = 42000000;
  st.metaPointsTotal = 890;
  st.prologueCompleted = true;
  st.tutorialDone = { ...(st.tutorialDone || {}), skippedAll: true };

  // 满配 V6 星盘与赛季圣物（用于老号王朝比赛日与全局展示）
  const dynastyDirectives = [
    'tt_a_atk_1', 'tt_a_atk_2', 'tt_m_atk_1', 'tt_m_atk_2',
    'gp_a_atk_1', 'gp_a_atk_2', 'gp_m_atk_1', 'gp_m_atk_2',
    'fm_433_atk', 'fm_433_def',
  ];
  const dynastySkills = ['sk_tt_1', 'sk_gp_1', 'sk_tt_2', 'sk_f_433'];
  st.v6Astrolabe = {
    ...(st.v6Astrolabe || {}),
    outerRingStep: 0,
    innerRingStep: 0,
    locked: true,
    fogCleared: true,
    coreUnlocked: true,
    unlockedPassives: ['ps_tt_a1', 'ps_tt_a2', 'ps_tt_a3', 'ps_gp_a1', 'ps_gp_a2', 'sys_4_1', 'sys_4_2', 'pf_433_a'],
    unlockedDirectives: dynastyDirectives,
    directiveSatellites: {
      tt_a_atk_1: ['A', 'B', 'C'],
      tt_a_atk_2: ['A', 'B', 'C'],
      gp_a_atk_1: ['A', 'B', 'C'],
      fm_433_atk: ['A', 'B', 'C'],
    },
    unlockedSkills: dynastySkills,
    skillBranchChoice: { sk_tt_1: 'A', sk_gp_1: 'A', sk_tt_2: 'A', sk_f_433: 'A' },
    unlockedFusions: [],
    fusionBranchChoice: {},
    unlockedMasterySeals: ['seal_tt', 'seal_gp', 'seal_wp'],
    checkpointPools: {
      s1: ['tt_a_atk_1', 'gp_a_atk_1', 'fm_433_atk', 'tt_m_atk_1'],
      s2: ['tt_a_atk_2', 'gp_m_atk_1', 'tt_m_atk_1', 'fm_433_def'],
      s3: ['gp_a_atk_2', 'tt_m_atk_2', 'fm_433_atk', 'tt_a_atk_1'],
      s4: ['tt_a_atk_2', 'gp_a_atk_2', 'fm_433_atk', 'gp_a_atk_1'],
    },
    useUniversalPool: false,
    equippedSkills: dynastySkills,
  };
  st.v6SeasonRogue = {
    directiveEnchants: {
      tt_a_atk_1: 'minus_cost',
      gp_a_atk_1: 'zero_risk',
      tt_a_atk_2: 'fergie_time',
      fm_433_atk: 'long_duration',
    },
    tempDirectiveEnchants: {},
    tempDirectiveSatellites: {},
    seasonRelics: ['board_expand', 'rich_budget', 'clutch_clock', 'captain_armband'],
    seasonRelicLevels: { board_expand: 3, rich_budget: 3, clutch_clock: 3, captain_armband: 3 },
    overclockedDirectives: ['tt_a_atk_2'],
    overloadedSkills: ['sk_tt_1'],
    borrowedFusion: null,
  };

  // 17/21 座真实奖杯（含 T1 超级联赛大耳朵圣杯 + 双冠王朝皇冠 + 洲际冠军杯 + 全部联赛阶梯）
  const trophyDefs = [
    ['league_t7', 1, 1, 1],
    ['league_t6', 1, 2, 2],
    ['league_t5', 1, 3, 3],
    ['league_t4', 1, 4, 4],
    ['league_t3', 1, 5, 5],
    ['league_t2', 1, 6, 6],
    ['league_t1', 2, 6, 7],
    ['dynasty_crown', 1, 7, 7],
    ['golden_boot', 3, 4, 7],
    ['golden_glove', 2, 5, 7],
    ['golden_ball', 2, 6, 7],
    ['salver_plate', 2, 5, 7],
    ['tactical_master', 1, 7, 7],
    ['cup_fa', 2, 5, 7],
    ['cup_league', 2, 4, 6],
    ['cup_super', 2, 6, 7],
    ['cup_continental', 1, 7, 7],
  ];
  const trophies = {};
  for (const [id, count, firstS, lastS] of trophyDefs) {
    const instances = [];
    for (let k = 0; k < count; k++) {
      const sNum = k === count - 1 ? lastS : firstS;
      instances.push({
        instanceId: `${id}_s${sNum}_${k}`,
        seasonNumber: sNum,
        obtainedAt: `S${sNum}`,
        clubName,
      });
    }
    trophies[id] = { id, count, firstSeason: firstS, lastSeason: lastS, clubName, instances };
  }

  const clippings = [
    {
      id: 'clip_s1_t7',
      season: 1,
      round: 34,
      tier: 7,
      section: 'lead',
      category: 'match',
      tag: isEn ? 'S1 TITLE' : 'S1 夺冠',
      headline: isEn ? 'S1: MUD-PITCH MIRACLE! HOMETOWN SIDE WINS T7' : 'S1：泥地球场奇迹！家乡小队首季夺冠升级',
      summary: isEn ? 'From zero budget to lifting the T7 trophy.' : '零预算起步，草根阵容主场登顶第七级别。',
      body: isEn ? 'A fairytale opening season launches the climb.' : '草根逆袭的第一座奖杯正式入柜。',
      photoSeed: 101,
      clippedAt: '2026-01-10',
    },
    {
      id: 'clip_s4_cup',
      season: 4,
      round: 30,
      tier: 4,
      section: 'lead',
      category: 'match',
      tag: isEn ? 'S4 GIANT KILLER' : 'S4 爆冷夺杯',
      headline: isEn ? 'S4: ACADEMY KIDS STUN GIANTS IN CUP FINAL' : 'S4：青训小将绝杀豪门，捧起队史首座杯赛奖杯',
      summary: isEn ? 'Two 18-year-old graduates sealed the shock victory.' : '两名18岁自家青训连线破门震惊足坛。',
      body: isEn ? 'The academy pipeline pays off on the biggest stage.' : '坚持青训造血终获回报。',
      photoSeed: 204,
      clippedAt: '2026-05-18',
    },
    {
      id: 'clip_s6_t1',
      season: 6,
      round: 38,
      tier: 1,
      section: 'lead',
      category: 'match',
      tag: isEn ? 'S6 PREMIER' : 'S6 超级联赛',
      headline: isEn ? 'S6: SEVEN TIERS CONQUERED — PREMIER LEAGUE CHAMPIONS!' : 'S6：连跨七级！草根小城加冕 T1 超级联赛冠军',
      summary: isEn ? 'Six years from T7 mud to the summit of football.' : '六年征程，从第七级别一路杀穿超级联赛。',
      body: isEn ? 'The entire town flooded the pitch at full time.' : '终场哨响，全城球迷涌入主场庆祝。',
      photoSeed: 306,
      clippedAt: '2026-09-22',
    },
    {
      id: 'clip_s7_dynasty',
      season: 7,
      round: 38,
      tier: 1,
      section: 'lead',
      category: 'match',
      tag: isEn ? 'S7 DYNASTY' : 'S7 双冠王朝',
      headline: isEn ? 'S7: BACK-TO-BACK T1 CROWN — A NEW DYNASTY IS BORN!' : 'S7：卫冕 T1 超级联赛＋洲际杯！绿茵王朝正式奠基',
      summary: isEn ? '94 points, 17 trophies, and the armband passes to Gen-3.' : '94分卫冕登顶，17座奖杯陈列墙，第三代队长接过袖标。',
      body: isEn ? 'From mud pitch to continental kings.' : '从泥地球场到王朝之巅。',
      photoSeed: 407,
      clippedAt: '2026-12-04',
    },
  ];

  const boardItems = [
    { kind: 'heritage', id: 'merina_debut_2006', x: 0.10, y: 0.28, scale: 0.90, rotDeg: -5, pinStyle: 'tape' },
    { kind: 'trophy', id: 'league_t1', instanceId: 'league_t1_s7_1', x: 0.34, y: 0.36, scale: 1.24, rotDeg: 0, pinStyle: 'pin' },
    { kind: 'trophy', id: 'dynasty_crown', instanceId: 'dynasty_crown_s7_0', x: 0.50, y: 0.32, scale: 1.26, rotDeg: 0, pinStyle: 'pin' },
    { kind: 'trophy', id: 'cup_continental', instanceId: 'cup_continental_s7_0', x: 0.66, y: 0.36, scale: 1.20, rotDeg: 1, pinStyle: 'pin' },
    { kind: 'trophy', id: 'cup_fa', instanceId: 'cup_fa_s7_1', x: 0.22, y: 0.62, scale: 1.02, rotDeg: -2, pinStyle: 'pin' },
    { kind: 'trophy', id: 'golden_ball', instanceId: 'golden_ball_s7_1', x: 0.38, y: 0.66, scale: 1.02, rotDeg: 2, pinStyle: 'pin' },
    { kind: 'trophy', id: 'golden_boot', instanceId: 'golden_boot_s7_2', x: 0.54, y: 0.66, scale: 1.02, rotDeg: -1, pinStyle: 'pin' },
    { kind: 'trophy', id: 'tactical_master', instanceId: 'tactical_master_s7_0', x: 0.70, y: 0.64, scale: 1.02, rotDeg: 2, pinStyle: 'pin' },
    { kind: 'clipping', id: 'clip_s7_dynasty', x: 0.86, y: 0.36, scale: 0.96, rotDeg: 3, pinStyle: 'tape' },
    { kind: 'clipping', id: 'clip_s6_t1', x: 0.86, y: 0.68, scale: 0.90, rotDeg: -3, pinStyle: 'pin' },
  ];

  st.hallOfFame = {
    seasonsPlayed: 7,
    championships: 7,
    totalWins: 214,
    totalGoals: 582,
    records: [
      { seasonNumber: 1, tier: 7, rank: 1, points: 86, gf: 72, ga: 20, clubName, isChampion: true },
      { seasonNumber: 2, tier: 6, rank: 1, points: 84, gf: 75, ga: 24, clubName, isChampion: true },
      { seasonNumber: 3, tier: 5, rank: 1, points: 88, gf: 80, ga: 22, clubName, isChampion: true },
      { seasonNumber: 4, tier: 4, rank: 1, points: 89, gf: 81, ga: 21, clubName, isChampion: true },
      { seasonNumber: 5, tier: 3, rank: 1, points: 90, gf: 84, ga: 20, clubName, isChampion: true },
      { seasonNumber: 6, tier: 1, rank: 1, points: 91, gf: 84, ga: 21, clubName, isChampion: true },
      { seasonNumber: 7, tier: 1, rank: 1, points: 94, gf: 86, ga: 19, clubName, isChampion: true },
    ],
    unlockedAchievements: [
      'ach_first_win', 'ach_champion', 'ach_clean_sheet', 'ach_unbeaten', 'ach_top_scorer',
      'ach_cup_winner', 'ach_double', 'ach_treble', 'ach_academy_star', 'ach_t1_king',
      'ach_dynasty', 'ach_master_tactician', 'ach_comeback_king', 'ach_century_wins',
      'ach_500_goals', 'ach_heir_torch', 'ach_relic_hunter', 'ach_continental',
    ],
    trophies,
    collectedRelics: [
      'board_expand', 'rich_budget', 'hairdryer', 'comeback_gene',
      'deadball_mage', 'san_siro_gloves', 'clutch_clock', 'captain_armband',
    ],
    clippings,
    honorBoard: {
      theme: 'cork',
      items: boardItems,
      initialized: true,
      boards: [
        {
          id: 'board_dynasty',
          name: isEn ? 'T1 Dynasty Wall' : 'T1 王朝荣耀墙',
          theme: 'cork',
          items: boardItems,
        },
      ],
      activeBoardIndex: 0,
    },
  };

  // 5/7 已完成编年史
  st.chronicles = {
    pyramid_climb: { id: 'pyramid_climb', status: 'completed', progress: 7, target: 7, completedSeason: 6 },
    captain_torch: { id: 'captain_torch', status: 'completed', progress: 3, target: 3, completedSeason: 7 },
    academy_roots: { id: 'academy_roots', status: 'completed', progress: 5, target: 5, completedSeason: 5 },
    tactician_path: { id: 'tactician_path', status: 'completed', progress: 4, target: 4, completedSeason: 6 },
    rival_chronicle: { id: 'rival_chronicle', status: 'completed', progress: 3, target: 3, completedSeason: 7 },
    scout_poach: { id: 'scout_poach', status: 'active', progress: 2, target: 3 },
  };

  st.lastSummary = {
    seasonNumber: 7,
    tier: 1,
    newTier: 1,
    finalRank: 1,
    points: 94,
    gf: 86,
    ga: 19,
    isChampion: true,
    promotionStatus: 'stayed',
    metaPointsEarned: 240,
    metaBreakdown: { rankBase: 100, promoBonus: 40, champBonus: 60, storyBonus: 40 },
    seasonMVP: { name: mvp.name, role: mvp.role || 'ST', goals: 31, assists: 14, ca: mvp.ca || 88 },
    topScorer: { name: mvp.name, clubName, goals: 31 },
    topAssister: { name: heirNames[1], clubName, assists: 18 },
    goldenGlove: { name: isEn ? 'D. Reed' : '顾明', clubName, cleanSheets: 22 },
    retiredLegend: { name: gen2CapName, age: 36, goals: 14, assists: 11 },
    captainSuccessor: {
      pending: pendingHeir,
      captainName: gen2CapName,
      candidateIds: candIds,
    },
    storyEpilogue: {
      storylineId: 'dynasty',
      title: isEn ? 'Dynasty of the Pitch' : '绿茵王朝',
      epilogueHeading: isEn ? 'Back-to-Back T1 Premier League Champions' : '卫冕 T1 超级联赛 · 双冠王朝加冕',
      verdictBadge: isEn ? 'DYNASTY' : '双冠王朝',
      verdictText: isEn
        ? 'Seven seasons after stepping onto a muddy seventh-tier pitch, your club stands atop T1 with 17 trophies and a third-generation captain taking the armband.'
        : '七个赛季前从泥地球场出发，如今这座小城俱乐部已在 T1 超级联赛卫冕登顶——17 座奖杯耀眼陈列，第三代队长正式接过袖标。',
      isGlory: true,
      act: 3,
      choicesSummary: [],
    },
    memories: [
      {
        round: 38,
        title: isEn ? '90+2\' Title-Defending Thunderstrike' : '第92分钟凌空世界波卫冕 T1',
        badge: isEn ? 'DYNASTY' : '王朝卫冕',
        scoreText: '3 - 1',
        oppName: st.clubs[1]?.name || 'Metro United',
        summary: isEn
          ? 'Your 18-year-old third-generation heir fired home the clincher in front of 60,000 roaring fans.'
          : '六万名主场球迷见证下，18岁第三代接班人补时凌空抽射锁定卫冕。',
      },
    ],
  };

  return JSON.stringify(st);
}

// ============================================================
// 场景 1 (P1-C): 序章 90+2' KeyF 绝杀 + 恩师来电 + 家乡晨雾
// ============================================================
async function recordPrologueClips() {
  console.log('\n[P1-C] 录制序章：球员通道 + 90+2\' KeyF 绝杀 + 恩师来电 + 家乡晨雾...');
  return runRecordedSession('prologue', null, async (page, sec) => {
    await smoothClick(page, 380, 464, { hoverMs: 120, afterMs: 700 });
    const startA = sec();
    // Stage 0 通道停留 2.5s
    await page.waitForTimeout(2500);
    // 点击步入球场进入序章 Act 2 实机绝杀赛
    await smoothClick(page, 1028, 610, { hoverMs: 240, afterMs: 900 });

    let enteredCall = false;
    let subHandled = false;
    let skillFired = false;
    let coronationClicked = false;
    const matchDeadline = Date.now() + 155000;

    while (Date.now() < matchDeadline) {
      const route = await page.evaluate(() => window.__FM_TEST__.getRoute());
      if (route === 'prologue') {
        enteredCall = true;
        break;
      }
      if (route === 'match') {
        const dbg = await page.evaluate(() => window.__FM_TEST__.getMatchDebug());
        const tut = dbg?.tutorial;

        // 1. 优先检测 0.25x 子弹时间主动技横幅（精确热区 x≈756, y≈480, w≈122, h≈38）
        const bulletBtn = await page.evaluate(() => {
          const hits = window.__FM_TEST__.getHits();
          return hits.find((h) => h.x >= 740 && h.x <= 775 && h.y >= 468 && h.y <= 496 && h.w >= 110 && h.w <= 136 && h.h >= 30 && h.h <= 48) || null;
        });
        if (bulletBtn || tut?.waitingForSkill) {
          // 停留 850ms 让观众看清 0.25x 子弹时间英雄聚光灯与按钮
          await page.waitForTimeout(850);
          await page.keyboard.press('KeyF');
          await page.waitForTimeout(350);
          if (bulletBtn) {
            await smoothClick(page, bulletBtn.x + bulletBtn.w / 2, bulletBtn.y + bulletBtn.h / 2, { hoverMs: 100, afterMs: 500 });
          }
          skillFired = true;
          continue;
        }

        if (tut?.waitingForCard === 1 && dbg?.hand?.length) {
          const c1 = dbg.hand.find((c) => c.id === 'prologue_card_wing_stance') || dbg.hand.find((c) => !c.used);
          if (c1) {
            await smoothClick(page, c1.x, c1.y, { hoverMs: 200, afterMs: 420 });
            await smoothMove(page, 920, 320, 6);
          }
        } else if (tut?.waitingForCard === 2 && dbg?.hand?.length) {
          const c2 = dbg.hand.find((c) => c.id === 'prologue_card_wing_combo') || dbg.hand.find((c) => !c.used);
          if (c2) {
            await smoothClick(page, c2.x, c2.y, { hoverMs: 200, afterMs: 420 });
            await smoothMove(page, 920, 320, 6);
          }
        } else if (tut?.waitingForSub && !subHandled) {
          // 点击右上角金色「换人/战术」引导按钮 (1042, 96, 210, 32)
          await smoothClick(page, 1147, 112, { hoverMs: 160, afterMs: 650 });
          // 球场战术板内：陈小宇 #19 (ST) 为球场最上方 76×52 卡片
          const pitchBox = await page.evaluate(() => {
            const hits = window.__FM_TEST__.getHits();
            return hits
              .filter((h) => h.x >= 360 && h.x <= 860 && h.y >= 120 && h.y <= 670 && h.w >= 68 && h.w <= 84 && h.h >= 46 && h.h <= 58)
              .sort((a, b) => a.y - b.y)[0] || null;
          });
          if (pitchBox) {
            await smoothClick(page, pitchBox.x + pitchBox.w / 2, pitchBox.y + pitchBox.h / 2, { hoverMs: 140, afterMs: 420 });
          }
          // 替补席：老队长 #10 为右侧第一个 160×92 卡片
          const benchBox = await page.evaluate(() => {
            const hits = window.__FM_TEST__.getHits();
            return hits
              .filter((h) => h.x >= 890 && h.x <= 1235 && h.y >= 170 && h.y <= 580 && h.w >= 150 && h.w <= 170 && h.h >= 84 && h.h <= 100)
              .sort((a, b) => a.y - b.y || a.x - b.x)[0] || null;
          });
          if (benchBox) {
            await smoothClick(page, benchBox.x + benchBox.w / 2, benchBox.y + benchBox.h / 2, { hoverMs: 160, afterMs: 450 });
          }
          // 点右上角金色「保存并继续比赛」按钮 (1060, 34, 174, 34)
          await smoothClick(page, 1147, 51, { hoverMs: 140, afterMs: 500 });
          const dbgAfter = await page.evaluate(() => window.__FM_TEST__.getMatchDebug());
          if (!dbgAfter?.tutorial?.waitingForSub) subHandled = true;
        } else if (dbg?.phase === 'full_time' || dbg?.phase === 'FULL_TIME') {
          // 序章终场：先停 1.4s 展示捧杯/结算画面，再点按钮推进到加冕动画与 Stage 2 恩师来电
          await page.waitForTimeout(1400);
          const hits = await page.evaluate(() => window.__FM_TEST__.getHits());
          // 检查是否在加冕弹窗（按钮 450, 622, 380, 50）
          const crownBtn = hits.find((h) => h.x >= 430 && h.x <= 470 && h.y >= 610 && h.y <= 640 && h.w >= 340);
          if (crownBtn) {
            await smoothClick(page, crownBtn.x + crownBtn.w / 2, crownBtn.y + crownBtn.h / 2, { hoverMs: 220, afterMs: 900 });
            coronationClicked = true;
          } else {
            // 终场结算卡底部大按钮或右上角捧杯按钮 (1002, 14, 256, 40)
            const ftBtn = hits.find((h) => h.y >= 540 && h.w >= 160 && h.w <= 540 && h.h >= 34 && h.h <= 76)
              || hits.find((h) => h.x >= 990 && h.y <= 40 && h.w >= 200);
            if (ftBtn) {
              await smoothClick(page, ftBtn.x + ftBtn.w / 2, ftBtn.y + ftBtn.h / 2, { hoverMs: 180, afterMs: 1000 });
            } else {
              await page.waitForTimeout(500);
            }
          }
        } else {
          await page.waitForTimeout(350);
        }
      } else {
        await page.waitForTimeout(300);
      }
    }
    const endA = sec();

    // Stage 2: 寂静更衣室 · 老恩师来电（带语音波形条）+ Stage 3 家乡晨雾泥地球场抉择
    const startB = sec();
    if (enteredCall) {
      await page.waitForTimeout(3600);
      // 点击进入 Stage 3 家乡泥地球场晨雾抉择 (916, 584, 224, 52)
      await smoothClick(page, 1028, 610, { hoverMs: 280, afterMs: 1000 });
      // 悬停左卡（重返家乡执教）展示暖金推镜与晨雾漂流
      await smoothMove(page, 354, 548, 16);
      await page.waitForTimeout(3200);
    }
    const endB = sec();

    const segs = [
      {
        name: 'clip_01a_prologue_tunnel_match',
        start: Math.max(startA, endA - 16.0),
        end: endA,
        meta: { enteredCall, skillFired, subHandled, coronationClicked },
      },
    ];
    if (enteredCall) {
      segs.push({
        name: 'clip_01b_prologue_call_hometown',
        start: startB,
        end: endB,
        meta: { enteredCall, skillFired },
      });
    }
    return segs;
  });
}

// ============================================================
// 场景 2-5: 已验收素材保留（支持按需重录）
// ============================================================
async function recordAcademyScratchAndPromote(baselineSave) {
  console.log('\n[2] 录制青训营：银色涂层刮刮卡揭晓 + 提拔 17 岁妖人...');
  return runRecordedSession('academy', baselineSave, async (page, sec) => {
    await smoothClick(page, 378, 565, { hoverMs: 150, afterMs: 900 });
    await disableTutorial(page);
    await smoothClick(page, 748, 422, { hoverMs: 150, afterMs: 700 });
    const subTabs = await page.evaluate(() => {
      const hits = window.__FM_TEST__.getHits();
      return hits.filter((h) => h.y >= 72 && h.y <= 112 && h.w >= 90 && h.w <= 240).sort((a, b) => a.x - b.x);
    });
    if (subTabs.length >= 3) {
      const yaTab = subTabs[2];
      await smoothClick(page, yaTab.x + yaTab.w / 2, yaTab.y + yaTab.h / 2, { hoverMs: 120, afterMs: 600 });
    }
    await disableTutorial(page);
    const start = sec();
    await page.waitForTimeout(1400);
    const cardHits = await page.evaluate(() => {
      const hits = window.__FM_TEST__.getHits();
      return hits.filter((h) => h.x > 90 && h.y > 130 && h.w >= 140 && h.h >= 120).sort((a, b) => a.x - b.x || a.y - b.y);
    });
    const firstCard = cardHits[0] || { x: 130, y: 200, w: 220, h: 240 };
    await smoothMove(page, firstCard.x + firstCard.w * 0.3, firstCard.y + firstCard.h * 0.45, 14);
    await page.waitForTimeout(350);
    await smoothMove(page, firstCard.x + firstCard.w * 0.7, firstCard.y + firstCard.h * 0.55, 10);
    await smoothClick(page, firstCard.x + firstCard.w * 0.5, firstCard.y + firstCard.h * 0.5, { hoverMs: 200, afterMs: 2200 });
    const signBtns = await page.evaluate((fc) => {
      const hits = window.__FM_TEST__.getHits();
      return hits
        .filter((h) => h.x >= fc.x - 20 && h.x <= fc.x + fc.w + 20 && h.y >= fc.y + fc.h - 70 && h.h >= 24 && h.h <= 46)
        .sort((a, b) => b.y - a.y);
    }, firstCard);
    if (signBtns.length > 0) {
      await smoothClick(page, signBtns[0].x + signBtns[0].w / 2, signBtns[0].y + signBtns[0].h / 2, { hoverMs: 380, afterMs: 2000 });
    } else {
      await page.waitForTimeout(1800);
    }
    if (cardHits.length > 1) {
      const secondCard = cardHits[1];
      await smoothClick(page, secondCard.x + secondCard.w * 0.5, secondCard.y + secondCard.h * 0.5, { hoverMs: 250, afterMs: 1600 });
    }
    const end = sec();
    return [{ name: 'clip_02_academy_scratch_promote', start, end }];
  });
}

async function recordRosterTrainTrait(baselineSave) {
  console.log('\n[3] 录制训练场：提拔妖人专项训练 + 词条特训...');
  const preObj = JSON.parse(baselineSave);
  const userClub = preObj.clubs.find((c) => c.id === preObj.userClubId);
  if (userClub && Array.isArray(preObj.youthAcademy) && preObj.youthAcademy.length > 0) {
    userClub.squad.unshift({ ...preObj.youthAcademy[0], youthScratched: true });
  }
  return runRecordedSession('train', JSON.stringify(preObj), async (page, sec) => {
    await smoothClick(page, 378, 565, { hoverMs: 150, afterMs: 900 });
    await disableTutorial(page);
    await smoothClick(page, 195, 405, { hoverMs: 150, afterMs: 700 });
    const subTabs = await page.evaluate(() => {
      const hits = window.__FM_TEST__.getHits();
      return hits.filter((h) => h.y >= 72 && h.y <= 112 && h.w >= 90 && h.w <= 240).sort((a, b) => a.x - b.x);
    });
    if (subTabs.length >= 1) {
      await smoothClick(page, subTabs[0].x + subTabs[0].w / 2, subTabs[0].y + subTabs[0].h / 2, { hoverMs: 120, afterMs: 600 });
    }
    await disableTutorial(page);
    const start = sec();
    await page.waitForTimeout(1000);
    const leftRows = await page.evaluate(() => {
      const hits = window.__FM_TEST__.getHits();
      return hits.filter((h) => h.x >= 16 && h.x <= 140 && h.y >= 170 && h.y <= 520 && h.w >= 160 && h.h >= 30 && h.h <= 62).sort((a, b) => a.y - b.y);
    });
    const targetRow = leftRows.length >= 2 ? leftRows[1] : leftRows[0];
    if (targetRow) {
      await smoothClick(page, targetRow.x + targetRow.w / 2, targetRow.y + targetRow.h / 2, { hoverMs: 280, afterMs: 800 });
    }
    const drillBtns = await page.evaluate(() => {
      const hits = window.__FM_TEST__.getHits();
      return hits.filter((h) => h.x >= 96 && h.x <= 460 && h.y >= 440 && h.y <= 670 && h.w >= 70 && h.h >= 28 && h.h <= 52).sort((a, b) => a.y - b.y || a.x - b.x);
    });
    if (drillBtns.length > 0) {
      await smoothClick(page, drillBtns[0].x + drillBtns[0].w / 2, drillBtns[0].y + drillBtns[0].h / 2, { hoverMs: 360, afterMs: 1600 });
    }
    if (drillBtns.length >= 5) {
      const b2 = drillBtns[drillBtns.length - 1];
      await smoothClick(page, b2.x + b2.w / 2, b2.y + b2.h / 2, { hoverMs: 360, afterMs: 1800 });
    } else {
      await page.waitForTimeout(1600);
    }
    const end = sec();
    return [{ name: 'clip_03_roster_train_trait', start, end }];
  });
}

async function recordTacticsStudyBook(baselineSave) {
  console.log('\n[4] 录制战术书房：书架抽书摊开 + 研习解锁节点...');
  return runRecordedSession('meta', baselineSave, async (page, sec) => {
    await smoothClick(page, 180, 565, { hoverMs: 150, afterMs: 900 });
    await disableTutorial(page);
    const start = sec();
    await page.waitForTimeout(1000);
    await smoothClick(page, 170, 162, { hoverMs: 320, afterMs: 1800 });
    const bookNodes = await page.evaluate(() => {
      const hits = window.__FM_TEST__.getHits();
      return hits
        .filter((h) => h.x >= 290 && h.x <= 900 && h.y >= 120 && h.y <= 560 && h.w >= 26 && h.w <= 95 && h.h >= 26 && h.h <= 95)
        .sort((a, b) => a.y - b.y);
    });
    for (const node of bookNodes.slice(0, 5)) {
      await smoothClick(page, node.x + node.w / 2, node.y + node.h / 2, { hoverMs: 260, afterMs: 700 });
      const unlockBtns = await page.evaluate(() => {
        const hits = window.__FM_TEST__.getHits();
        return hits.filter((h) => h.x >= 955 && h.w >= 200 && h.h >= 24 && h.h <= 42 && h.y >= 170 && h.y <= 460);
      });
      if (unlockBtns.length > 0) {
        await smoothClick(page, unlockBtns[0].x + unlockBtns[0].w / 2, unlockBtns[0].y + unlockBtns[0].h / 2, { hoverMs: 360, afterMs: 1600 });
        break;
      }
    }
    await page.waitForTimeout(1000);
    const end = sec();
    return [{ name: 'clip_04_tactics_study_book', start, end }];
  });
}

async function recordTransferNegotiate(baselineSave) {
  console.log('\n[5] 录制转会市场：3 轮谈判博弈弹窗 + 三档出价拉锯...');
  return runRecordedSession('transfer', baselineSave, async (page, sec) => {
    await smoothClick(page, 378, 565, { hoverMs: 150, afterMs: 900 });
    await disableTutorial(page);
    await smoothClick(page, 490, 455, { hoverMs: 150, afterMs: 700 });
    const subTabs = await page.evaluate(() => {
      const hits = window.__FM_TEST__.getHits();
      return hits.filter((h) => h.y >= 72 && h.y <= 112 && h.w >= 90 && h.w <= 240).sort((a, b) => a.x - b.x);
    });
    if (subTabs.length >= 2) {
      await smoothClick(page, subTabs[1].x + subTabs[1].w / 2, subTabs[1].y + subTabs[1].h / 2, { hoverMs: 120, afterMs: 600 });
    }
    await disableTutorial(page);
    const start = sec();
    await page.waitForTimeout(1100);
    const marketBtns = await page.evaluate(() => {
      const hits = window.__FM_TEST__.getHits();
      return hits
        .filter((h) => h.x >= 30 && h.x <= 840 && h.y >= 300 && h.y <= 660 && h.w >= 85 && h.w <= 220 && h.h >= 26 && h.h <= 48)
        .sort((a, b) => a.y - b.y || a.x - b.x);
    });
    const negBtn = marketBtns.length >= 2 ? marketBtns[1] : marketBtns[0];
    if (negBtn) {
      await smoothClick(page, negBtn.x + negBtn.w / 2, negBtn.y + negBtn.h / 2, { hoverMs: 350, afterMs: 1300 });
    }
    const getBidBtns = () =>
      page.evaluate(() => {
        const hits = window.__FM_TEST__.getHits();
        return hits
          .filter((h) => h.x >= 330 && h.x <= 950 && h.y >= 440 && h.y <= 540 && h.w >= 110 && h.w <= 220 && h.h >= 34 && h.h <= 62)
          .sort((a, b) => a.x - b.x);
      });
    let bidBtns = await getBidBtns();
    if (bidBtns.length < 3 && marketBtns.length >= 2) {
      const fallbackBtn = marketBtns[marketBtns.length - 1];
      await smoothClick(page, fallbackBtn.x + fallbackBtn.w / 2, fallbackBtn.y + fallbackBtn.h / 2, { hoverMs: 300, afterMs: 1300 });
      bidBtns = await getBidBtns();
    }
    if (bidBtns.length >= 3) {
      await smoothMove(page, bidBtns[0].x + bidBtns[0].w / 2, bidBtns[0].y + bidBtns[0].h / 2, 12);
      await page.waitForTimeout(550);
      await smoothClick(page, bidBtns[0].x + bidBtns[0].w / 2, bidBtns[0].y + bidBtns[0].h / 2, { hoverMs: 250, afterMs: 1600 });
      const bidBtns2 = await getBidBtns();
      if (bidBtns2.length >= 3) {
        await smoothClick(page, bidBtns2[2].x + bidBtns2[2].w / 2, bidBtns2[2].y + bidBtns2[2].h / 2, { hoverMs: 420, afterMs: 2000 });
      }
    } else {
      await page.waitForTimeout(2000);
    }
    const end = sec();
    return [{ name: 'clip_05_transfer_negotiate', start, end }];
  });
}

// ============================================================
// 场景 6 (P0-B): 两版带真实进球的比赛日（中期号给 V1 + 老号给 V2）
// ============================================================
async function recordMatchWithGoal(baselineSave, { clipName, variant }) {
  const isDynasty = variant === 'dynasty';
  console.log(`\n[P0-B] 录制比赛日 (${variant} 版 → ${clipName})：拍牌 + 0.25x 子弹时间 KeyF + 真实进球翻牌...`);

  // 确保玩家俱乐部所属 tier 与当前级别一致，开赛时自动生成对应级别联赛赛程
  const swapUserClubTier = (stObj, targetTier) => {
    const uClub = stObj.clubs.find((c) => c.id === stObj.userClubId);
    if (uClub && uClub.tier !== targetTier) {
      const oldTier = uClub.tier;
      const swapClub = stObj.clubs.find((c) => c.id !== stObj.userClubId && c.tier === targetTier);
      if (swapClub) swapClub.tier = oldTier;
      uClub.tier = targetTier;
    }
  };

  // 基于基准夏窗存档配置中期号或老号星盘与级别（不覆写 chronicles 结构，确保比赛日零报错）
  let preloadRaw;
  if (isDynasty) {
    const dyn = JSON.parse(baselineSave);
    dyn.currentTier = 1;
    dyn.bestTier = 1;
    dyn.seasonNumber = 7;
    dyn.clubFunds = 42000000;
    dyn.metaPointsTotal = 890;
    swapUserClubTier(dyn, 1);
    const dynastyDirectives = [
      'tt_a_atk_1', 'tt_a_atk_2', 'tt_m_atk_1', 'tt_m_atk_2',
      'gp_a_atk_1', 'gp_a_atk_2', 'gp_m_atk_1', 'gp_m_atk_2',
      'fm_433_atk', 'fm_433_def',
    ];
    const dynastySkills = ['sk_tt_1', 'sk_gp_1', 'sk_tt_2', 'sk_f_433'];
    dyn.v6Astrolabe = {
      ...(dyn.v6Astrolabe || {}),
      outerRingStep: 0,
      innerRingStep: 0,
      locked: true,
      fogCleared: true,
      coreUnlocked: true,
      unlockedPassives: ['ps_tt_a1', 'ps_tt_a2', 'ps_tt_a3', 'ps_gp_a1', 'ps_gp_a2', 'sys_4_1', 'sys_4_2', 'pf_433_a'],
      unlockedDirectives: dynastyDirectives,
      directiveSatellites: {
        tt_a_atk_1: ['A', 'B', 'C'],
        tt_a_atk_2: ['A', 'B', 'C'],
        gp_a_atk_1: ['A', 'B', 'C'],
        fm_433_atk: ['A', 'B', 'C'],
      },
      unlockedSkills: dynastySkills,
      skillBranchChoice: { sk_tt_1: 'A', sk_gp_1: 'A', sk_tt_2: 'A', sk_f_433: 'A' },
      unlockedFusions: [],
      fusionBranchChoice: {},
      unlockedMasterySeals: ['seal_tt', 'seal_gp', 'seal_wp'],
      checkpointPools: {
        s1: ['tt_a_atk_1', 'gp_a_atk_1', 'fm_433_atk', 'tt_m_atk_1'],
        s2: ['tt_a_atk_2', 'gp_m_atk_1', 'tt_m_atk_1', 'fm_433_def'],
        s3: ['gp_a_atk_2', 'tt_m_atk_2', 'fm_433_atk', 'tt_a_atk_1'],
        s4: ['tt_a_atk_2', 'gp_a_atk_2', 'fm_433_atk', 'gp_a_atk_1'],
      },
      useUniversalPool: false,
      equippedSkills: dynastySkills,
    };
    dyn.v6SeasonRogue = {
      directiveEnchants: {
        tt_a_atk_1: 'minus_cost',
        gp_a_atk_1: 'zero_risk',
        tt_a_atk_2: 'fergie_time',
        fm_433_atk: 'long_duration',
      },
      tempDirectiveEnchants: {},
      tempDirectiveSatellites: {},
      seasonRelics: ['board_expand', 'rich_budget', 'clutch_clock', 'captain_armband'],
      seasonRelicLevels: { board_expand: 3, rich_budget: 3, clutch_clock: 3, captain_armband: 3 },
      overclockedDirectives: ['tt_a_atk_2'],
      overloadedSkills: ['sk_tt_1'],
      borrowedFusion: null,
    };
    preloadRaw = JSON.stringify(dyn);
  } else {
    const mid = JSON.parse(baselineSave);
    mid.currentTier = 4;
    mid.bestTier = 4;
    mid.seasonNumber = 3;
    mid.metaPointsTotal = 180;
    swapUserClubTier(mid, 4);
    mid.v6Astrolabe = {
      ...(mid.v6Astrolabe || {}),
      fogCleared: true,
      unlockedPassives: ['ps_tt_a1', 'ps_gp_a1', 'sys_4_1'],
      unlockedDirectives: ['tt_a_atk_1', 'gp_a_atk_1', 'tt_m_atk_1', 'fm_433_atk'],
      unlockedSkills: ['sk_tt_1', 'sk_gp_1'],
      skillBranchChoice: { sk_tt_1: 'A', sk_gp_1: 'A' },
      checkpointPools: {
        s1: ['tt_a_atk_1', 'gp_a_atk_1', 'tt_m_atk_1'],
        s2: ['tt_a_atk_1', 'fm_433_atk', 'gp_a_atk_1'],
        s3: ['gp_a_atk_1', 'tt_m_atk_1', 'fm_433_atk'],
        s4: ['tt_a_atk_1', 'gp_a_atk_1', 'fm_433_atk'],
      },
      useUniversalPool: false,
      equippedSkills: ['sk_tt_1', 'sk_gp_1'],
    };
    mid.v6SeasonRogue = {
      directiveEnchants: { tt_a_atk_1: 'minus_cost' },
      tempDirectiveEnchants: {},
      tempDirectiveSatellites: {},
      seasonRelics: ['rich_budget', 'captain_armband'],
      seasonRelicLevels: { rich_budget: 2, captain_armband: 2 },
      overclockedDirectives: [],
      overloadedSkills: [],
      borrowedFusion: null,
    };
    preloadRaw = JSON.stringify(mid);
  }

  return runRecordedSession(`match_${variant}`, preloadRaw, async (page, sec) => {
    // 标题页点「▶ 继续赛季」(578, 464)
    await smoothClick(page, 578, 464, { hoverMs: 120, afterMs: 900 });
    await disableTutorial(page);

    // 若处于 SUMMER_WINDOW，一键青训补齐并注册开赛
    const phaseNow = await page.evaluate(() => window.__FM_TEST__.getState().phase);
    if (phaseNow === 'SUMMER_WINDOW') {
      await smoothClick(page, 565, 468, { hoverMs: 120, afterMs: 800 });
      await smoothClick(page, 675, 468, { hoverMs: 120, afterMs: 900 });
      await smoothClick(page, 640, 505, { hoverMs: 120, afterMs: 800 });
      await disableTutorial(page);
    }

    // 强化我方进攻与门将、削弱对手防线以确保迅速打出真实 2D 进球
    await page.evaluate((loc) => {
      const st = window.__FM_TEST__.getState();
      st.tutorialDone = { ...(st.tutorialDone || {}), skippedAll: true };
      const uClub = st.clubs.find((c) => c.id === st.userClubId);
      if (uClub) {
        uClub.squad.forEach((p, idx) => {
          if (idx === 0) {
            p.name = loc === 'en' ? 'L. Vance' : '陈星河';
            p.age = 18;
          }
          p.ca = 96;
          p.attributes = {
            ...(p.attributes || {}),
            pace: 98,
            shooting: 99,
            passing: 96,
            dribbling: 97,
            defending: 90,
            physical: 94,
            composure: 98,
            positioning: 97,
            goalkeeping: p.role === 'GK' ? 95 : 25,
          };
        });
      }
      st.clubs.forEach((c) => {
        if (c.id !== st.userClubId) {
          c.squad.forEach((p) => {
            p.ca = 20;
            p.attributes = {
              ...(p.attributes || {}),
              pace: 22,
              shooting: 20,
              passing: 22,
              dribbling: 20,
              defending: 16,
              physical: 24,
              composure: 20,
              positioning: 18,
              goalkeeping: 14,
            };
          });
        }
      });
    }, LOCALE);
    await page.waitForTimeout(300);

    page.on('pageerror', (err) => console.error('  [pageerror]', err?.message || err));
    // 点左侧「联赛」(48, 198)，等电视动画就绪后点右上角金色「▶ 进入比赛日 ▶」(1160, 30)
    await smoothClick(page, 48, 198, { hoverMs: 120, afterMs: 1100 });
    for (let attempt = 0; attempt < 4; attempt++) {
      const rNow = await page.evaluate(() => window.__FM_TEST__.getRoute());
      if (rNow === 'match') break;
      await smoothClick(page, 1160, 30, { hoverMs: 180, afterMs: 1200 });
    }
    await disableTutorial(page);

    // 等开球过场自然结束进入 10Hz 实时绿茵
    await page.waitForTimeout(2300);
    const start = sec();

    // 1. 录 1.8s 流畅 10Hz 2D 实时足球
    await page.waitForTimeout(1800);

    // 2. 悬停第 1 张战术牌 1.4s 展示「收益 + 负面代价」详情卡，随后拍板打出
    let dbg = await page.evaluate(() => window.__FM_TEST__.getMatchDebug());
    const initialScore = dbg?.score || '0:0';
    await smoothMove(page, 560, 659, 12);
    await page.waitForTimeout(1400);
    await page.mouse.click(560, 659);
    await page.waitForTimeout(450);
    await page.mouse.click(560, 659);
    await smoothMove(page, 920, 320, 8);
    await page.keyboard.press('Digit4'); // 8x 加速

    // 3. 自动响应 0.25x 子弹时间 (KeyF) 并持续录制直到真实进球翻牌！
    let goalScored = false;
    let finalScore = initialScore;
    let bulletTimeTriggered = false;
    let playedSecond = false;
    const waitStart = Date.now();

    while (Date.now() - waitStart < 38000) {
      await page.waitForTimeout(320);
      dbg = await page.evaluate(() => window.__FM_TEST__.getMatchDebug());
      if (!dbg) break;

      // 检测是否进球（比分变化）
      if (dbg.score && dbg.score !== initialScore) {
        finalScore = dbg.score;
        goalScored = true;
        // 完整留足 3.8s 录下 GOAL!! 漫画切入 + 记分牌翻牌 + 0.6x 慢放回放与看台庆祝
        await page.waitForTimeout(3800);
        break;
      }

      // 检测 0.25x 子弹时间主动技横幅（精确按钮坐标 756, 480, 122, 38）
      const bulletBtn = await page.evaluate(() => {
        const hits = window.__FM_TEST__.getHits();
        return hits.find((h) => h.x >= 740 && h.x <= 775 && h.y >= 468 && h.y <= 496 && h.w >= 110 && h.w <= 136 && h.h >= 30 && h.h <= 48) || null;
      });
      if (bulletBtn) {
        // 停留 900ms 让观众看清 0.25x 子弹时间提示条，再按 KeyF 释放大招！
        await page.waitForTimeout(900);
        await page.keyboard.press('KeyF');
        await page.waitForTimeout(250);
        bulletTimeTriggered = true;
        await page.keyboard.press('Digit4');
        continue;
      }

      // 若中场自动暂停，自动继续下半场
      if (dbg.phase === 'half_time') {
        await page.keyboard.press('Space');
        await page.waitForTimeout(300);
        await page.keyboard.press('Digit4');
        continue;
      }

      // 若 4.5s 后还没进，再拍出第 2 张战术牌叠加连击
      if (!playedSecond && Date.now() - waitStart > 4500) {
        playedSecond = true;
        await smoothMove(page, 688, 659, 10);
        await page.waitForTimeout(600);
        await page.mouse.click(688, 659);
        await page.waitForTimeout(350);
        await page.mouse.click(688, 659);
        await smoothMove(page, 920, 320, 8);
        await page.keyboard.press('Digit4');
      }

      if (dbg.phase === 'full_time' || dbg.phase === 'FULL_TIME') break;
    }
    const end = sec();

    return [
      {
        name: clipName,
        start,
        end,
        meta: {
          variant,
          tier: isDynasty ? 1 : 4,
          seasonNumber: isDynasty ? 7 : 3,
          initialScore,
          finalScore,
          goalScored,
          bulletTimeTriggered,
        },
      },
    ];
  });
}

// ============================================================
// 场景 7-8 (P0-A): 真老号王朝结算（3代袖标传承 + T1 冠军头版）与 17/21 奖杯荣誉黑板
// ============================================================
async function recordDynastySeasonEndAndTrophyRoom(baselineSave) {
  console.log('\n[P0-A] 录制真老号王朝（T1 · 第 7 赛季 · 17/21 奖杯 · 3 代袖标传承 + 满墙荣誉黑板）...');
  const dynastySave = buildDynastySave(baselineSave, { phase: 'SEASON_END', pendingHeir: true });

  return runRecordedSession('dynasty_season_end_trophy', dynastySave, async (page, sec) => {
    await smoothClick(page, 578, 464, { hoverMs: 120, afterMs: 1200 });
    await disableTutorial(page);

    // ---------- Clip 07: 第 3 代队长袖标传承 + T1 卫冕剧场 + 《绿茵快报》冠军头版 + 剪报 ----------
    const start07 = sec();
    await page.waitForTimeout(2200);
    const pickBtns = await page.evaluate(() => {
      const hits = window.__FM_TEST__.getHits();
      return hits
        .filter((h) => h.y >= 520 && h.y <= 620 && h.w >= 140 && h.w <= 240 && h.h >= 30 && h.h <= 46)
        .sort((a, b) => a.x - b.x);
    });
    if (pickBtns.length > 0) {
      await smoothClick(page, pickBtns[0].x + pickBtns[0].w / 2, pickBtns[0].y + pickBtns[0].h / 2, { hoverMs: 420, afterMs: 2000 });
    } else {
      await smoothClick(page, 380, 560, { hoverMs: 300, afterMs: 2000 });
    }

    // 剧场终章（T1 王朝夺冠漫画 + 彩带）停留 1.8s → 点击右下角「翻开赛季特刊」(1098, 653)
    await page.waitForTimeout(1800);
    await smoothClick(page, 1098, 653, { hoverMs: 320, afterMs: 1500 });

    // 在主帅办公桌《绿茵快报》T1 王朝特刊停留 2.0s → 点击左栏底部「✂ 裁剪头版钉上荣誉黑板」
    await page.waitForTimeout(2000);
    const clipBtn = await page.evaluate(() => {
      const hits = window.__FM_TEST__.getHits();
      return hits.find((h) => h.x >= 70 && h.x <= 120 && h.y >= 500 && h.y <= 590 && h.w >= 200 && h.w <= 290 && h.h >= 28 && h.h <= 44);
    });
    if (clipBtn) {
      await smoothClick(page, clipBtn.x + clipBtn.w / 2, clipBtn.y + clipBtn.h / 2, { hoverMs: 380, afterMs: 1800 });
    } else {
      await page.waitForTimeout(1500);
    }
    const end07 = sec();

    // ---------- Clip 08: 17/21 满墙奖杯 + 剪报 + 编年史荣誉室 ----------
    const museumBtn = await page.evaluate(() => {
      const hits = window.__FM_TEST__.getHits();
      return hits.find((h) => h.x >= 360 && h.x <= 420 && h.y >= 500 && h.y <= 590 && h.w >= 180 && h.w <= 280 && h.h >= 28 && h.h <= 44);
    });
    if (museumBtn) {
      await smoothClick(page, museumBtn.x + museumBtn.w / 2, museumBtn.y + museumBtn.h / 2, { hoverMs: 220, afterMs: 1200 });
    }

    const start08 = sec();
    // 展示贴满 17/21 奖杯与 S7 冠军剪报的荣誉黑板 2.8s
    await page.waitForTimeout(2800);
    // 展开底部「藏品图鉴夹板」展示 17/21 奖杯陈列柜 + 编年史进度 2.8s
    const drawerBtn = await page.evaluate(() => {
      const hits = window.__FM_TEST__.getHits();
      return hits.find((h) => h.x >= 16 && h.x <= 140 && h.y >= 660 && h.y <= 715 && h.w >= 120 && h.w <= 220);
    });
    if (drawerBtn) {
      await smoothClick(page, drawerBtn.x + drawerBtn.w / 2, drawerBtn.y + drawerBtn.h / 2, { hoverMs: 300, afterMs: 2800 });
    } else {
      await page.waitForTimeout(2500);
    }
    const end08 = sec();

    return [
      {
        name: 'clip_07_season_end_paper_heir',
        start: start07,
        end: end07,
        meta: { tier: 1, trophyCount: 17, seasonNumber: 7, metaPointsTotal: 890 },
      },
      {
        name: 'clip_08_trophy_room',
        start: start08,
        end: end08,
        meta: { tier: 1, trophyCount: 17, seasonNumber: 7, metaPointsTotal: 890 },
      },
    ];
  });
}

// ============================================================
// 场景 9 (P1-D): 跨赛季报纸跳跃（S1 T7 → S2 T6 → S4 T4 → S7 T1 王朝）
// ============================================================
async function recordNewspaperProgression(baselineSave) {
  console.log('\n[P1-D] 录制跨赛季报纸跳跃（S1 T7 → S2 T6 → S4 T4 → S7 T1 王朝）...');
  const isEn = LOCALE === 'en';
  const stages = [
    {
      seasonNumber: 1, tier: 7, newTier: 6, points: 86, gf: 72, ga: 20, metaPts: 145, earned: 120, promo: 'promoted',
      heading: isEn ? 'From Mud Pitch to T7 Champions' : '泥地球场走出第七级别冠军',
      badge: isEn ? 'S1 TITLE' : '草根登顶',
      verdict: isEn
        ? 'Starting from a muddy seventh-tier pitch with zero budget, your hometown side stunned the league and earned promotion.'
        : '从零预算的第七级别泥地球场起步，家乡小队首季一鸣惊人，强势夺冠升级。',
      memTitle: isEn ? '88\' Promotion-Clinching Volley' : '第88分钟冲级绝杀凌空抽射',
      memScore: '2 - 1',
      memSummary: isEn ? 'A rainy hometown afternoon sealed the club\'s very first trophy.' : '雨夜家乡主场见证建队首冠。',
    },
    {
      seasonNumber: 2, tier: 6, newTier: 5, points: 84, gf: 75, ga: 24, metaPts: 310, earned: 165, promo: 'promoted',
      heading: isEn ? 'Back-to-Back Promotions! T6 Crowned' : '两连跳！草根黑马再克第六级别',
      badge: isEn ? 'S2 PROMO' : '连跳升级',
      verdict: isEn
        ? 'Pundits predicted relegation, yet your relentless pressing stormed straight through Tier 6.'
        : '外界普遍看衰保级前景，球队却凭借高位逼抢连跳两级，震惊地区足坛。',
      memTitle: isEn ? 'Derby Comeback Seals Consecutive Titles' : '德比逆转锁定两连冠',
      memScore: '3 - 2',
      memSummary: isEn ? 'Two late tactical cards turned a 0-2 deficit into glory.' : '下半场两张战术牌连环翻盘。',
    },
    {
      seasonNumber: 4, tier: 4, newTier: 3, points: 89, gf: 81, ga: 21, metaPts: 560, earned: 200, promo: 'promoted',
      heading: isEn ? 'Academy Golden Generation Storms T4' : '青训黄金一代横扫中游，直冲高级别',
      badge: isEn ? 'S4 SURGE' : '黑马狂飙',
      verdict: isEn
        ? 'Built on 17-year-old academy graduates, the club swept Tier 4 and knocked on the door of the top flights.'
        : '以自家17岁青训班底为核心，球队势如破竹拿下第四级别，叩响顶级舞台大门。',
      memTitle: isEn ? 'Teenage Wonderkid Hat-Trick' : '17岁青训妖人戴帽锁冠',
      memScore: '4 - 1',
      memSummary: isEn ? 'Homegrown talent announced themselves on the national stage.' : '自家青训小将单场三球闪耀全场。',
    },
    {
      seasonNumber: 7, tier: 1, newTier: 1, points: 94, gf: 86, ga: 19, metaPts: 890, earned: 240, promo: 'stayed',
      heading: isEn ? 'T1 Premier League Dynasty Crowned!' : '卫冕 T1 超级联赛 · 绿茵王朝正式加冕',
      badge: isEn ? 'T1 DYNASTY' : '超级王朝',
      verdict: isEn
        ? 'Seven seasons after stepping onto a muddy seventh-tier pitch, your club stands atop T1 with 17 trophies and a third-generation captain.'
        : '七个赛季前从泥地球场出发，如今这座小城俱乐部已在 T1 超级联赛卫冕登顶——17座奖杯耀眼陈列，第三代队长接过袖标。',
      memTitle: isEn ? '90+2\' Title-Defending Thunderstrike' : '第92分钟凌空世界波卫冕 T1',
      memScore: '3 - 1',
      memSummary: isEn ? '60,000 roaring fans watched the Gen-3 heir clinch back-to-back T1 crowns.' : '六万名主场球迷见证第三代接班人锁定王朝卫冕。',
    },
  ];

  const jpegFrames = [];
  for (const cfg of stages) {
    const rawDyn = JSON.parse(buildDynastySave(baselineSave, { phase: 'SEASON_END', pendingHeir: false }));
    rawDyn.seasonNumber = cfg.seasonNumber;
    rawDyn.currentTier = cfg.tier;
    rawDyn.metaPointsTotal = cfg.metaPts;
    rawDyn.lastSummary.seasonNumber = cfg.seasonNumber;
    rawDyn.lastSummary.tier = cfg.tier;
    rawDyn.lastSummary.newTier = cfg.newTier;
    rawDyn.lastSummary.points = cfg.points;
    rawDyn.lastSummary.gf = cfg.gf;
    rawDyn.lastSummary.ga = cfg.ga;
    rawDyn.lastSummary.metaPointsEarned = cfg.earned;
    rawDyn.lastSummary.promotionStatus = cfg.promo;
    rawDyn.lastSummary.storyEpilogue.epilogueHeading = cfg.heading;
    rawDyn.lastSummary.storyEpilogue.verdictBadge = cfg.badge;
    rawDyn.lastSummary.storyEpilogue.verdictText = cfg.verdict;
    if (rawDyn.lastSummary.memories?.[0]) {
      rawDyn.lastSummary.memories[0].title = cfg.memTitle;
      rawDyn.lastSummary.memories[0].badge = cfg.badge;
      rawDyn.lastSummary.memories[0].scoreText = cfg.memScore;
      rawDyn.lastSummary.memories[0].summary = cfg.memSummary;
    }

    const browser = await launchBrowser();
    try {
      const ctx = await browser.newContext({
        locale: LOCALE,
        viewport: { width: VIDEO_W, height: VIDEO_H },
        deviceScaleFactor: 1,
      });
      const page = await ctx.newPage();
      await bootGame(page, { preloadSave: JSON.stringify(rawDyn) });
      await smoothClick(page, 578, 464, { hoverMs: 120, afterMs: 1100 });
      await disableTutorial(page);
      // 翻开《绿茵快报》赛季特刊
      await smoothClick(page, 1098, 653, { hoverMs: 180, afterMs: 1100 });
      // 移开鼠标避免按钮高亮干扰报纸阅读
      await smoothMove(page, 640, 20, 4);
      await page.waitForTimeout(300);
      const jpg = await page.screenshot({ type: 'jpeg', quality: 95 });
      jpegFrames.push(jpg);
      await ctx.close();
    } finally {
      await browser.close();
    }
  }

  // 写入临时 MJPEG 流文件再用 image2pipe 编码为 libvpx-vp9，避免 stdin 管道溢出
  const fps = 24;
  const framesPerStage = 58;
  const mjpegPath = path.join(RAW_DIR, 'papers.mjpeg');
  const ws = fs.openSync(mjpegPath, 'w');
  for (const jpg of jpegFrames) {
    for (let i = 0; i < framesPerStage; i++) fs.writeSync(ws, jpg);
  }
  fs.closeSync(ws);

  const outWebm = path.join(CLIPS_DIR, 'clip_09_newspaper_progression.webm');
  execFileSync(
    ffmpegBin,
    [
      '-y',
      '-f', 'image2pipe',
      '-framerate', String(fps),
      '-c:v', 'mjpeg',
      '-i', mjpegPath,
      '-c:v', 'libvpx-vp9',
      '-crf', '22',
      '-b:v', '0',
      '-deadline', 'realtime',
      '-cpu-used', '4',
      '-an',
      outWebm,
    ],
    { stdio: 'pipe' }
  );

  const totalDur = Number(((stages.length * framesPerStage) / fps).toFixed(2));
  const previews = extractPreviews(outWebm, 'clip_09_newspaper_progression', totalDur);
  const sizeKB = Number((fs.statSync(outWebm).size / 1024).toFixed(1));
  console.log(`  🎬 clip_09_newspaper_progression.webm — ${totalDur}s, ${sizeKB} KB`);

  return [
    {
      clipName: 'clip_09_newspaper_progression',
      webmPath: outWebm,
      durationSec: totalDur,
      sizeKB,
      previews,
      seasons: stages.map((s) => `S${s.seasonNumber}(T${s.tier})`),
    },
  ];
}

// ============================================================
// 主调度入口
// ============================================================
console.log(`=== 《再开一局》V3 宣传片全套素材录制 (${LOCALE}) ===`);
console.log(`输出目录: ${OUT_DIR}`);

const allResults = [];
const want = (prefix) => !ONLY_SET || [...ONLY_SET].some((x) => x === prefix || prefix.startsWith(x) || x.startsWith(prefix));

let baselineSave = null;
const needBaseline =
  want('clip_02') ||
  want('clip_03') ||
  want('clip_04') ||
  want('clip_05') ||
  want('clip_06') ||
  want('clip_07') ||
  want('clip_08') ||
  want('clip_09');

if (want('clip_01')) {
  allResults.push(...(await recordPrologueClips()));
}
if (needBaseline) {
  baselineSave = await createBaselineSummerSave();
}
if (want('clip_02')) {
  allResults.push(...(await recordAcademyScratchAndPromote(baselineSave)));
}
if (want('clip_03')) {
  allResults.push(...(await recordRosterTrainTrait(baselineSave)));
}
if (want('clip_04')) {
  allResults.push(...(await recordTacticsStudyBook(baselineSave)));
}
if (want('clip_05')) {
  allResults.push(...(await recordTransferNegotiate(baselineSave)));
}
if (want('clip_06') || want('clip_06a')) {
  allResults.push(...(await recordMatchWithGoal(baselineSave, { clipName: 'clip_06a_match_mid_goal', variant: 'mid' })));
}
if (want('clip_06') || want('clip_06b')) {
  allResults.push(...(await recordMatchWithGoal(baselineSave, { clipName: 'clip_06b_match_dynasty_goal', variant: 'dynasty' })));
}
if (want('clip_07') || want('clip_08')) {
  allResults.push(...(await recordDynastySeasonEndAndTrophyRoom(baselineSave)));
}
if (want('clip_09')) {
  allResults.push(...(await recordNewspaperProgression(baselineSave)));
}

// 清理临时未裁切母带
fs.rmSync(RAW_DIR, { recursive: true, force: true });

const manifestPath = path.join(OUT_DIR, 'manifest.json');
let existingManifest = { clips: [] };
if (ONLY_SET && fs.existsSync(manifestPath)) {
  try {
    existingManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
  } catch {}
}
const mergedMap = new Map((existingManifest.clips || []).map((c) => [c.clipName, c]));
// 若本次录了新版 clip_06a / clip_06b，清理旧版失效的 clip_06_match_card_goal 条目
if (want('clip_06')) {
  mergedMap.delete('clip_06_match_card_goal');
}
for (const r of allResults) mergedMap.set(r.clipName, r);

const manifest = {
  locale: LOCALE,
  recordedAt: new Date().toISOString(),
  resolution: `${VIDEO_W}x${VIDEO_H}`,
  clips: Array.from(mergedMap.values()).sort((a, b) => a.clipName.localeCompare(b.clipName)),
};
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

console.log('\n=== 录制完成 ===');
console.log(`素材总数: ${manifest.clips.length}`);
console.log(`索引清单: ${manifestPath}`);
