#!/usr/bin/env node
/**
 * P6-4 R3 队史单场纪录存档兼容性与 R2/R3 判定回归测试
 * 覆盖：
 *  1) 缺失 bestSingleMatchGoals 的旧存档反序列化无报错
 *  2) 旧存档冷启动保护：老档首场进 2 球静默写入基线，不误弹队史破纪录
 *  3) 后续单场超越旧基线时正确触发 R3 (club_history) 并写入元数据
 *  4) 未超队史但超本赛季单场最高时正确触发 R2 (season_high)
 *  5) JSON 序列化/反序列化往返保真（可选字段向前/向后兼容）
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

// 通过 esbuild 或 tsx / tsc 临时打包 core 入口（复用项目已有 esbuild）
const tmpOut = path.join(os.tmpdir(), `r3_compat_${Date.now()}.mjs`);
const esbuildBin = path.join(ROOT, 'node_modules', '.bin', 'esbuild');
execFileSync(esbuildBin, [
  path.join(ROOT, 'packages', 'core', 'src', 'LeagueManager.ts'),
  '--bundle',
  '--platform=node',
  '--format=esm',
  `--outfile=${tmpOut}`,
], { cwd: ROOT, stdio: 'pipe' });

try {
  const { LeagueManager } = await import(tmpOut);

  function makeDummyMatchResult(lm, myGoals, oppGoals) {
    const st = lm.getState();
    const fx = lm.getUserCurrentFixture();
    assert.ok(fx, 'Expected current user fixture');
    const userIsHome = fx.homeClubId === st.userClubId;
    const homeClub = st.clubs.find(c => c.id === fx.homeClubId);
    const awayClub = st.clubs.find(c => c.id === fx.awayClubId);
    const homeScore = userIsHome ? myGoals : oppGoals;
    const awayScore = userIsHome ? oppGoals : myGoals;
    return {
      homeName: homeClub.name,
      awayName: awayClub.name,
      homeScore,
      awayScore,
      minute: 90,
      phase: 'finished',
      events: [],
      stats: {
        home: { possessionTicks: 50, shots: 8, shotsOnTarget: 4, xG: 1.5, passes: 100, passesSuccess: 80, tackles: 5, interceptions: 4 },
        away: { possessionTicks: 50, shots: 6, shotsOnTarget: 2, xG: 0.9, passes: 90, passesSuccess: 70, tackles: 4, interceptions: 3 },
      },
      players: [
        ...homeClub.squad.slice(0, 11).map((p, idx) => ({
          id: p.id,
          name: p.name,
          team: 'home',
          role: p.role,
          stamina: 80,
          matchStats: { goals: idx === 10 ? homeScore : 0, assists: 0, shots: idx === 10 ? homeScore : 0, passes: 10, passesSuccess: 8, tackles: 1, interceptions: 1, saves: 0, distanceM: 9000 },
        })),
        ...awayClub.squad.slice(0, 11).map((p, idx) => ({
          id: p.id,
          name: p.name,
          team: 'away',
          role: p.role,
          stamina: 80,
          matchStats: { goals: idx === 10 ? awayScore : 0, assists: 0, shots: idx === 10 ? awayScore : 0, passes: 10, passesSuccess: 8, tackles: 1, interceptions: 1, saves: 0, distanceM: 9000 },
        })),
      ],
    };
  }

  // 1) 构造一个缺失 bestSingleMatchGoals 的老存档（已打过 2 季）
  const baseLm = new LeagueManager();
  const rawState = JSON.parse(JSON.stringify(baseLm.getState()));
  rawState.phase = 'league';
  rawState.hallOfFame.seasonsPlayed = 2;
  delete rawState.hallOfFame.bestSingleMatchGoals;
  delete rawState.hallOfFame.bestSingleMatchMeta;

  // 2) 老存档反序列化无报错，且冷启动首场进 2 球仅建基线不误弹 R3
  const lm = new LeagueManager(rawState);
  assert.equal(lm.getHallOfFame().bestSingleMatchGoals, undefined, 'Legacy save should load cleanly without bestSingleMatchGoals');

  lm.completeCurrentRoundWithUserResult(makeDummyMatchResult(lm, 2, 1));
  assert.equal(lm.getHallOfFame().bestSingleMatchGoals, 2, 'Cold start should establish baseline = 2');
  assert.equal(lm.getLastMatchRecordBreak(), null, 'Cold start 2 goals should NOT false-trigger R3 banner');

  // 3) 下一轮进 4 球 -> 超越队史基线 2，触发 R3 (club_history)
  lm.completeCurrentRoundWithUserResult(makeDummyMatchResult(lm, 4, 1));
  assert.equal(lm.getHallOfFame().bestSingleMatchGoals, 4, 'R3 should update bestSingleMatchGoals to 4');
  const rec3 = lm.getLastMatchRecordBreak();
  assert.ok(rec3, 'Expected R3 record break');
  assert.equal(rec3.kind, 'club_history');
  assert.equal(rec3.goals, 4);
  assert.equal(rec3.previousBest, 2);
  assert.equal(lm.getHallOfFame().bestSingleMatchMeta?.scoreText, '4:1');

  // 4) 新赛季（队史 4 球），首轮进 1 球，次轮进 3 球 -> 未超队史 4，但超本赛季 1，触发 R2 (season_high)
  const s2Raw = JSON.parse(JSON.stringify(lm.getState()));
  // 重置 fixtures 为未赛以模拟新赛季开局，同时保留 hof.bestSingleMatchGoals = 4
  for (const fx of s2Raw.fixtures) {
    fx.played = false;
    fx.homeGoals = 0;
    fx.awayGoals = 0;
  }
  s2Raw.currentRound = 1;
  s2Raw.seasonNumber += 1;
  const lm2 = new LeagueManager(s2Raw);
  assert.equal(lm2.getHallOfFame().bestSingleMatchGoals, 4, 'JSON round-trip preserves bestSingleMatchGoals');
  assert.equal(lm2.getSeasonBestSingleMatchGoals(), 0, 'Fresh season has 0 season best');

  lm2.completeCurrentRoundWithUserResult(makeDummyMatchResult(lm2, 1, 0));
  assert.equal(lm2.getLastMatchRecordBreak(), null, 'First match 1 goal should not trigger R2');
  assert.equal(lm2.getSeasonBestSingleMatchGoals(), 1);

  lm2.completeCurrentRoundWithUserResult(makeDummyMatchResult(lm2, 3, 1));
  const rec2 = lm2.getLastMatchRecordBreak();
  assert.ok(rec2, 'Expected R2 season_high record break');
  assert.equal(rec2.kind, 'season_high');
  assert.equal(rec2.goals, 3);
  assert.equal(rec2.previousBest, 1);
  assert.equal(lm2.getSeasonBestSingleMatchGoals(), 3);
  assert.equal(lm2.getHallOfFame().bestSingleMatchGoals, 4, 'R2 should not overwrite higher R3');

  console.log('[test_record_r3_compat] PASS: legacy load, cold-start guard, R3 club record, R2 season high, JSON round-trip all verified.');
} finally {
  if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
}
