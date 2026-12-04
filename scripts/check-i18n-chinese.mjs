#!/usr/bin/env node
/**
 * 残留硬编码中文扫描脚本（白名单机制）
 * 用法：
 *   node scripts/check-i18n-chinese.mjs            # 报告各模块剩余硬编码中文行数
 *   node scripts/check-i18n-chinese.mjs --strict   # 针对已完成国际化的核心基础设施文件严格零容忍退出码
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TARGET_DIRS = ['packages/core/src', 'packages/engine/src', 'packages/game-ui/src', 'apps/steam/src'];

// 允许包含中文词库/数据表的白名单路径（相对仓库根）
const ALLOWLIST_PREFIXES = [
  'packages/core/src/i18n/locales/zh-CN',
  'packages/core/src/i18n/glossary.md',
  'packages/core/src/regions/',
  'packages/core/src/namePool.ts',
];

// Phase 1 & 2 已完成全量国际化、要求零残留界面中文的严格守护文件
const STRICT_GUARD_FILES = [
  'packages/game-ui/src/SettingsModal.ts',
  'packages/game-ui/src/ConfirmModal.ts',
  'packages/game-ui/src/StoryModal.ts',
  'packages/game-ui/src/SaveSlotModal.ts',
  'packages/game-ui/src/PlayerModal.ts',
  'packages/game-ui/src/TutorialOverlay.ts',
  'packages/game-ui/src/screens/DraftScreen.ts',
  'packages/game-ui/src/screens/LeagueScreen.ts',
  'packages/game-ui/src/screens/SeasonEndScreen.ts',
  'packages/game-ui/src/screens/TitleScreen.ts',
  'packages/game-ui/src/screens/TacticsScreen.ts',
  'packages/game-ui/src/screens/MetaScreen.ts',
  'packages/game-ui/src/screens/ClubRosterScreen.ts',
  'packages/game-ui/src/screens/TrophyRoomScreen.ts',
  'packages/game-ui/src/RadioOverlay.ts',
  'packages/game-ui/src/TextInputModal.ts',
  'packages/game-ui/src/ClubVisuals.ts',
  'packages/game-ui/src/GameApp.ts',
  'packages/game-ui/src/screens/PortalScreen.ts',
  // Batch 3A (UI / 辅助模块 / Steam 壳)
  'packages/game-ui/src/CanvasKit.ts',
  'packages/game-ui/src/AvatarRenderer.ts',
  'packages/game-ui/src/SoundEngine.ts',
  'packages/game-ui/src/AstrolabeVisuals.ts',
  'apps/steam/src/main.ts',
  'packages/game-ui/src/MatchBroadcastController.ts',
  'packages/game-ui/src/Motion.ts',
  'apps/steam/src/clientDownloadOverlay.ts',
  'packages/game-ui/src/CrestEmblemPaths.ts',
  'packages/game-ui/src/CloudSaveService.ts',
  'packages/game-ui/src/RadioManifest.ts',
  'packages/game-ui/src/screens/PrologueScreen.ts',
  'packages/game-ui/src/screens/PostMatchReDraftScreen.ts',
  'packages/game-ui/src/screens/MatchDayScreen.ts',
  // Batch 3B (核心玩法目录与战术数据)
  'packages/engine/src/types.ts',
  'packages/core/src/Chemistry.ts',
  'packages/core/src/Achievements.ts',
  'packages/engine/src/formations.ts',
  'packages/core/src/CommandCards.ts',
  'packages/core/src/MetaTree.ts',
  'packages/core/src/Chronicles.ts',
  'packages/core/src/v6/skillsCatalog.ts',
  'packages/core/src/v6/passivesAndFusionsCatalog.ts',
  'packages/core/src/v6/AstrolabeManager.ts',
  'packages/core/src/CardCatalog.ts',
  'packages/core/src/SkillWeb.ts',
  'packages/core/src/v6/directivesCatalog.ts',
  // Batch 3C (比赛引擎与实时文字解说)
  'packages/engine/src/traitIds.ts',
  'packages/engine/src/decision.ts',
  'packages/engine/src/evaluator.ts',
  'packages/engine/src/CommentaryEngine.ts',
  'packages/engine/src/MatchEngine.ts',
  // Batch 3D-1 (联赛金字塔、世界模拟、传记、新闻与赛后三选一发牌)
  'packages/core/src/LeagueScheduler.ts',
  'packages/core/src/WorldSimulator.ts',
  'packages/core/src/PlayerBiography.ts',
  'packages/core/src/NewsGenerator.ts',
  'packages/core/src/PostMatchRewardEngine.ts',
  // Batch 3D-2 (球员池、赛季故事线与赛后三态博弈/契约)
  'packages/core/src/PlayerPool.ts',
  'packages/core/src/StoryEvents.ts',
  'packages/core/src/PostMatchEvents.ts',
  // Batch 3D-3 (对手侦察、跨轮次记忆事件与核心管理器)
  'packages/core/src/OpponentScouting.ts',
  'packages/core/src/PostMatchMemoryEvents.ts',
  'packages/core/src/LeagueManager.ts',
];

const CJK_RE = /[\u4e00-\u9fff]/;

function walk(dir, out = []) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return out;
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(rel, out);
    } else if (entry.isFile() && /\.(ts|tsx|js|mjs)$/.test(entry.name)) {
      out.push(rel);
    }
  }
  return out;
}

function isAllowlisted(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  return ALLOWLIST_PREFIXES.some(p => norm === p || norm.startsWith(p));
}

function stripCommentsAndCount(content) {
  const lines = content.split(/\r?\n/);
  let inBlockComment = false;
  const hits = [];
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (inBlockComment) {
      const endIdx = line.indexOf('*/');
      if (endIdx >= 0) {
        inBlockComment = false;
        line = line.slice(endIdx + 2);
      } else {
        continue;
      }
    }
    // 去掉行内块注释与单行注释
    line = line.replace(/\/\*[\s\S]*?\*\//g, '');
    const blockStart = line.indexOf('/*');
    if (blockStart >= 0) {
      inBlockComment = true;
      line = line.slice(0, blockStart);
    }
    const lineCommentIdx = line.indexOf('//');
    if (lineCommentIdx >= 0) {
      // 粗略避开 URL 中的 http://
      const before = line.slice(0, lineCommentIdx);
      if (!before.endsWith('http:') && !before.endsWith('https:')) {
        line = before;
      }
    }
    if (CJK_RE.test(line)) {
      hits.push({ line: i + 1, text: line.trim().slice(0, 80) });
    }
  }
  return hits;
}

const strictMode = process.argv.includes('--strict');
const files = TARGET_DIRS.flatMap(d => walk(d));

let totalFilesWithHits = 0;
let totalLines = 0;
const topFiles = [];
const strictFailures = [];

for (const rel of files) {
  if (isAllowlisted(rel)) continue;
  const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const hits = stripCommentsAndCount(content);
  if (hits.length > 0) {
    totalFilesWithHits++;
    totalLines += hits.length;
    topFiles.push({ rel, count: hits.length });
    if (STRICT_GUARD_FILES.includes(rel.replace(/\\/g, '/'))) {
      strictFailures.push({ rel, hits });
    }
  }
}

topFiles.sort((a, b) => b.count - a.count);

console.log(`[i18n-scan] Scanned ${files.length} source files (allowlist skipped).`);
console.log(`[i18n-scan] Files with non-comment Chinese literals: ${totalFilesWithHits} (${totalLines} lines total).`);
if (topFiles.length > 0) {
  console.log('[i18n-scan] Top 10 files (Phase 2/3 migration backlog):');
  for (const item of topFiles.slice(0, 10)) {
    console.log(`  - ${item.rel}: ${item.count} lines`);
  }
}

if (strictMode && strictFailures.length > 0) {
  console.error('\n[i18n-scan] STRICT GUARD FAILED:');
  for (const f of strictFailures) {
    console.error(`  ${f.rel}:`);
    for (const h of f.hits) {
      console.error(`    L${h.line}: ${h.text}`);
    }
  }
  process.exit(1);
} else if (strictMode) {
  console.log(`[i18n-scan] Strict guard passed (${STRICT_GUARD_FILES.length} guarded files clean).`);
}
