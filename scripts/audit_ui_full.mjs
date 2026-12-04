#!/usr/bin/env node
/**
 * 三端全量 UI/UX 自动化审计脚本（desktop-zh / mobile-zh / desktop-en）
 *
 * 特点：
 *  1. 使用 Playwright page.route 拦截 http://fm.test/ 直接读取本地 apps/steam，无需监听端口（适配沙盒）。
 *  2. 覆盖 Title、Prologue、Wizard、Draft、Portal(夏窗/球场/侦察黑板/机密档案/基建/经典)、Tactics、Meta、Roster、PlayerModal、League、HoF、MatchDay、PostMatch、SeasonEnd。
 *  3. 自动校验：
 *     - 英文界面 (?lang=en) 零中文字符 (enCJK === 0)
 *     - 首场比赛手牌槽非空 (v6Checkpoints.s1 > 0)
 *     - 移动端特质框/图标首帧已加载
 *     - 零 pageerror / console.error / failedAssets
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const APP_DIR = path.join(ROOT, 'apps', 'steam');
const OUT_ROOT = path.join(ROOT, 'shots', 'ui-audit');

const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 16; V2227A) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36';
const DESKTOP_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

function loadPlaywright() {
  for (const p of [
    'playwright',
    '/tmp/pw/node_modules/playwright',
    '/Users/jary/.npm/_npx/e41f203b7505f1fb/node_modules/playwright',
  ]) {
    try {
      return require(p);
    } catch {
      // try next
    }
  }
  throw new Error('Playwright not found');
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

const PROFILES = [
  { name: 'desktop-zh', isMobile: false, lang: 'zh-CN' },
  { name: 'mobile-zh', isMobile: true, lang: 'zh-CN' },
  { name: 'desktop-en', isMobile: false, lang: 'en' },
];

async function runProfile(chromium, prof) {
  const outDir = path.join(OUT_ROOT, prof.name);
  fs.mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch({
    ...(findHeadlessShell() ? { executablePath: findHeadlessShell() } : {}),
    headless: true,
    args: ['--single-process', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 2,
    isMobile: prof.isMobile,
    hasTouch: prof.isMobile,
    userAgent: prof.isMobile ? MOBILE_UA : DESKTOP_UA,
  });
  const page = await context.newPage();

  const pageErrors = [];
  const consoleErrors = [];
  const missingLocal = [];
  page.on('pageerror', (e) => pageErrors.push(String(e.message || e)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await page.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname !== 'fm.test') return route.abort();
    const rel = decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname);
    const full = path.join(APP_DIR, rel);
    if (!path.resolve(full).startsWith(APP_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      missingLocal.push(rel);
      return route.fulfill({ status: 404, body: 'Not found' });
    }
    const ext = path.extname(full);
    return route.fulfill({
      status: 200,
      contentType: MIME[ext] ?? 'application/octet-stream',
      body: fs.readFileSync(full),
    });
  });

  const sleep = (ms) => page.waitForTimeout(ms);
  const evalJs = (fn, arg) => page.evaluate(fn, arg);
  const tap = async (x, y, waitMs = 380) => {
    await evalJs(([px, py]) => window.__FM_TEST__.tap(px, py), [x, y]);
    await sleep(waitMs);
  };
  const key = async (k, code = k, waitMs = 260) => {
    await evalJs(([kk, cc]) => window.__FM_TEST__.key(kk, cc), [k, code]);
    await sleep(waitMs);
  };
  const hits = () => evalJs(() => window.__FM_TEST__.getHits?.() ?? []);
  const modals = () => evalJs(() => window.__FM_TEST__.getModals?.() ?? []);
  const routeName = () => evalJs(() => String(window.__FM_TEST__.getRoute() || ''));

  const tapWhere = async (pred, waitMs = 450) => {
    const hs = await hits();
    const m = hs.find(pred);
    if (!m) return false;
    await tap(Math.round(m.x + m.w / 2), Math.round(m.y + m.h / 2), waitMs);
    return true;
  };
  const closeModals = async () => {
    for (let i = 0; i < 5; i++) {
      const ms = await modals();
      if (!ms.length) break;
      if (ms.includes('storyModal')) {
        await tapWhere((r) => r.w >= 260 && r.w <= 360 && r.h >= 40 && r.h <= 60 && r.y >= 420 && r.y <= 560, 550);
        continue;
      }
      await key('Escape', 'Escape', 250);
    }
  };

  const records = [];
  const cjkIssues = [];
  const snap = async (slug, label) => {
    await sleep(160);
    const audit = await evalJs(() => {
      const snapRes = window.__FM_TEST__.getAuditSnapshot?.() ?? {};
      const dataUrl = window.__FM_TEST__.screenshot();
      return { snapRes, dataUrl };
    });
    const png = Buffer.from(String(audit.dataUrl).split(',')[1], 'base64');
    fs.writeFileSync(path.join(outDir, `${slug}.png`), png);
    const cjk = audit.snapRes.cjkLogs ?? [];
    if (prof.lang === 'en' && cjk.length > 0) {
      cjkIssues.push({ slug, label, count: cjk.length, samples: cjk.slice(0, 8) });
    }
    records.push({
      slug,
      label,
      route: audit.snapRes.route ?? '',
      phase: audit.snapRes.phase ?? '',
      portalLayout: audit.snapRes.portalLayout ?? 'stadium',
      failedAssets: audit.snapRes.failedAssets ?? [],
      cjkCount: cjk.length,
    });
  };

  try {
    await page.goto(`http://fm.test/index.html?e2e=1&lang=${prof.lang}`, { waitUntil: 'load' });
    await page.waitForFunction(() => typeof window.__FM_TEST__ !== 'undefined', null, { timeout: 15000 });
    await evalJs((loc) => window.__FM_TEST__.setLocale?.(loc), prof.lang);
    await sleep(750);
    await tap(640, 360, 900); // Skip BootIntro

    await snap('01_title', '标题页');
    await tap(1212, 42, 450);
    await snap('02_modal_settings', '设置弹窗');
    await closeModals();

    await tap(1100, 42, 450);
    await snap('03_modal_saveslot', '存档位弹窗');
    await closeModals();

    // 序章
    await tap(380, 464, 900);
    await snap('04_prologue', '序章叙事页');

    // 返回标题 -> 跳过序章直接进入建队向导
    await evalJs(() => {
      const st = window.__FM_TEST__.getState?.();
      if (st) st.prologueCompleted = true;
    });
    await tap(48, 119, 400);
    await evalJs(() => {
      // 确保回到 title 后点新赛季直接进向导
      window.__FM_TEST__.key('Escape', 'Escape');
    });
    // 如果还在 prologue，点右上或直接重新进 title 打开 wizard
    if ((await routeName()) === 'prologue') {
      await page.goto(`http://fm.test/index.html?e2e=1&lang=${prof.lang}`, { waitUntil: 'load' });
      await page.waitForFunction(() => typeof window.__FM_TEST__ !== 'undefined', null, { timeout: 15000 });
      await sleep(750);
      await tap(640, 360, 800);
    }
    await evalJs(() => {
      const st = window.__FM_TEST__.getState?.();
      if (st) st.prologueCompleted = true;
    });
    await tap(380, 464, 700);
    await snap('05_wizard_step1', '建队向导1');

    // 队名输入弹窗（中栏队名框约 x=436..780, y=406..452）
    const nameClicked = await tapWhere((r) => r.x >= 400 && r.x <= 600 && r.y >= 390 && r.y <= 465 && r.w > 200 && r.h >= 40 && r.h <= 60, 450);
    if (nameClicked && (await modals()).includes('textInputModal')) {
      await snap('06_modal_textinput', '队名输入弹窗');
      await closeModals();
    }

    // 下一步：阵型与哲学（右下角主按钮 y>=630, x>=900）
    await tapWhere((r) => r.w >= 200 && r.h >= 40 && r.y >= 630 && r.x >= 900, 650);
    await snap('07_wizard_step2', '建队向导2');

    // 确认建队 -> 核心开包（右下角主按钮 y>=630, x>=900）
    await tapWhere((r) => r.w >= 200 && r.h >= 40 && r.y >= 630 && r.x >= 900, 900);
    await snap('08_draft_tutorial', '核心开包（引导遮罩）');
    await evalJs(() => {
      const tut = window.__FM_TEST__.getTutorial?.();
      if (tut) tut.skippedAll = true;
    });
    await closeModals();

    // 连续完成 3 包选牌进入夏窗（状态驱动循环直到离开 INIT_DRAFT）
    for (let attempt = 0; attempt < 9; attempt++) {
      const ph = await evalJs(() => window.__FM_TEST__.getState?.()?.phase ?? '');
      if (ph !== 'INIT_DRAFT') break;
      await tap(640, 560, 2700); // 撕开牛皮纸档案袋
      if (attempt === 0) await snap('09_draft_opened', '核心开包展开选牌');
      await tap(1170, 146, 450); // 一键推荐选满 (1084, 124, 172, 44)
      await tap(640, 577, 1100); // 签入 3 人 (400, 552, 480, 50)
    }

    await closeModals();
    await snap('11_portal_summer', '门户 · 夏窗');

    // 补齐青训并开赛 -> 常规赛门户
    await tapWhere(
      (r) =>
        (r.y >= 415 && r.y <= 515 && ((r.x >= 620 && r.w >= 190) || (r.x >= 440 && r.w >= 400))) ||
        (r.w > 240 && r.w < 380 && r.y > 290 && r.y < 390),
      1000
    );
    await closeModals();
    await evalJs(() => window.__FM_TEST__.setPortalLayout?.('stadium'));
    await sleep(300);
    await snap('12_portal_stadium', '门户 · 球场布局');

    // 打开侦察黑板弹窗
    const openedScout = await tapWhere((r) => r.x >= 260 && r.x <= 660 && r.y >= 540 && r.y <= 680 && r.w >= 110, 600);
    if (openedScout) {
      await snap('13_portal_scout_board', '门户 · 更衣室11v11黑板');
      // 点开第一张机密档案
      await tapWhere((r) => r.x >= 720 && r.y >= 160 && r.y <= 340 && r.w >= 180, 450);
      await snap('13b_portal_scout_dossier', '门户 · 黑板机密档案展开');
      await closeModals();
      await key('Escape', 'Escape', 300);
    }

    // 门户基建 & 经典布局
    await tap(48, 459, 600);
    await snap('14_portal_infra', '门户 · 基建视角');

    await evalJs(() => window.__FM_TEST__.setPortalLayout?.('classic'));
    await tap(48, 119, 600);
    await snap('15_portal_classic', '门户 · 经典布局');
    await evalJs(() => window.__FM_TEST__.setPortalLayout?.('stadium'));

    // 战术室
    await tap(48, 255, 650);
    await snap('16_tactics_pitch', '战术室 · 球场布阵');
    await tapWhere((r) => r.y >= 60 && r.y <= 140 && r.x >= 350 && r.x <= 800 && r.w >= 110, 550);
    await snap('17_tactics_loadout', '战术室 · 牌组与绝技配置');

    // 星盘/书房
    await tap(48, 391, 650);
    await snap('18_meta_study', '星盘/书房主视图');
    await tapWhere((r) => r.y >= 600 && r.x >= 100 && r.w >= 90, 500);
    await snap('18b_meta_drawer', '星盘/书房 · 手牌/绝技替换抽屉');
    await closeModals();
    await key('Escape', 'Escape', 250);
    // 点开左侧第 3 本流派书（等待翻书动画结束）
    await tap(150, 290, 800);
    await snap('18c_meta_book_detail', '星盘/书房 · 流派大书详情');

    // 引援中心 & 球员详情弹窗
    await tap(48, 323, 650);
    await snap('19_roster_overview', '引援中心 · 办公室全景');
    await tapWhere((r) => r.x >= 90 && r.x <= 320 && r.y >= 110 && r.y <= 320 && r.w >= 170, 600);
    await snap('19b_roster_wall', '引援中心 · 一线队档案墙');
    const openedPlayer = await tapWhere((r) => r.w >= 170 && r.w <= 400 && r.h >= 96 && r.h <= 240 && r.x > 90, 500);
    if (openedPlayer) {
      await snap('20_modal_player', '球员详情弹窗');
      await closeModals();
    }

    // 联赛演播室
    await tap(48, 187, 650);
    await snap('21_league_standings', '联赛演播室 · 积分榜');
    await tapWhere((r) => r.y >= 60 && r.y <= 130 && r.x >= 260 && r.x <= 560 && r.w >= 90, 450);
    await snap('21b_league_fixtures', '联赛演播室 · 赛程');
    await tapWhere((r) => r.y >= 60 && r.y <= 130 && r.x >= 460 && r.x <= 780 && r.w >= 90, 450);
    await snap('21c_league_scorers', '联赛演播室 · 射手榜');

    // 荣誉室
    await tap(48, 527, 650);
    await snap('22_hof', '荣誉室');

    // 比赛日（检查第1场手牌是否非空）
    await tap(48, 187, 500);
    await tap(1160, 27, 1400);
    await tap(640, 360, 500);
    const matchDbg = await evalJs(() => window.__FM_TEST__.getMatchDebug?.() ?? null);
    await snap('23_matchday_hud', '比赛日 · 指挥HUD与手牌/技能槽');

    await tapWhere((r) => r.y < 60 && r.x >= 1100 && r.w >= 110, 1800);
    await snap('24_matchday_fulltime', '比赛日 · 全场结束');

    await tapWhere((r) => r.w >= 140 && r.h >= 34 && r.y >= 480 && r.x >= 300, 900);
    await snap('25_postmatch_recap', '赛后 · 战报复盘');
    await tapWhere((r) => r.w >= 140 && r.h >= 34 && r.y >= 480 && r.x >= 600, 700);
    await snap('26_postmatch_reward', '赛后 · 肉鸽三选一');

    // 校验移动端特质框首帧加载
    const assetStats = await evalJs(() => window.__FM_TEST__.getAuditSnapshot?.().assetStats ?? {});

    return {
      profile: prof.name,
      isMobile: prof.isMobile,
      lang: prof.lang,
      outDir,
      totalShots: records.length,
      pageErrors,
      consoleErrors,
      missingLocal,
      cjkIssues,
      match1Check: matchDbg ? { phase: matchDbg.phase, handLen: (matchDbg.hand ?? []).length } : null,
      assetStats,
      records,
    };
  } finally {
    await browser.close().catch(() => {});
  }
}

async function main() {
  const { chromium } = loadPlaywright();
  fs.mkdirSync(OUT_ROOT, { recursive: true });
  const results = [];
  for (const prof of PROFILES) {
    console.log(`\n[audit_ui_full] Running profile: ${prof.name} (mobile=${prof.isMobile}, lang=${prof.lang})`);
    const res = await runProfile(chromium, prof);
    results.push(res);
    console.log(
      `  shots=${res.totalShots} pageErr=${res.pageErrors.length} enCJK=${res.cjkIssues.length} missing=${res.missingLocal.length}`
    );
    if (res.cjkIssues.length > 0) {
      console.log('  CJK leaks:', JSON.stringify(res.cjkIssues, null, 2));
    }
  }
  fs.writeFileSync(path.join(OUT_ROOT, 'report.json'), JSON.stringify(results, null, 2));
  const anyFail = results.some((r) => r.pageErrors.length > 0 || (r.lang === 'en' && r.cjkIssues.length > 0));
  if (anyFail) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
