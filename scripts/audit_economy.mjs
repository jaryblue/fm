import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

const isQuick = process.argv.includes('--quick');
const SEASONS_PER_RUN = isQuick ? 5 : 8;
const RUNS_PER_PERSONA = isQuick ? 2 : 5;

const WORKER_TS = `
import { LeagueManager } from './packages/core/src/LeagueManager';
import { getDefenseSystem } from './packages/engine/src/formations';
import {
  V6_ACTIVE_SKILLS,
  V6_DIRECTIVES,
  V6_FUSION_KEYSTONES,
  V6_STYLE_PASSIVES,
  V6_SYSTEM_PASSIVES,
  calcRefundablePoints,
  createDefaultAstrolabeState,
} from './packages/core/src/v6';
import { META_BRANCHES } from './packages/core/src/MetaTree';
import type { FormationName, TacticalStyle } from './packages/engine/src/types';
import type { MetaBranch } from './packages/core/src/types';

export type PersonaId =
  | 'balanced_steady'
  | 'youth_arbitrage'
  | 'reroll_gambler'
  | 'intel_prep'
  | 'infra_rush'
  | 'gegenpress_burnout'
  | 'broke_edge';

export interface SimJob {
  persona: PersonaId;
  runIdx: number;
  seasons: number;
}

export interface InvariantViolation {
  persona: string;
  season: number;
  round: number;
  code: string;
  detail: string;
}

function spendAstrolabePoints(mgr: LeagueManager, formation: FormationName, style: TacticalStyle, reservePt = 0) {
  const ast = mgr.getV6Astrolabe();
  const sysKey = getDefenseSystem(formation);
  const stylePassives = V6_STYLE_PASSIVES.filter(p => p.style === style);
  const sysPassives = V6_SYSTEM_PASSIVES.filter(p => p.system === sysKey);
  const styleDirs = V6_DIRECTIVES.filter(d => d.source === 'style' && d.style === style);
  const styleSkills = V6_ACTIVE_SKILLS.filter(s => s.source === 'style' && s.style === style);
  const fusion = V6_FUSION_KEYSTONES.find(f => f.system === sysKey && f.style === style);

  let guard = 0;
  while (mgr.getState().metaPointsTotal > reservePt && guard < 30) {
    guard++;
    let progressed = false;
    for (const p of stylePassives) {
      if (mgr.getState().metaPointsTotal - p.unlockCost < reservePt) continue;
      if (!ast.unlockedPassives.includes(p.id) && mgr.unlockV6Passive(p.id).ok) { progressed = true; break; }
    }
    if (progressed) continue;
    for (const d of styleDirs) {
      if (mgr.getState().metaPointsTotal - d.unlockCost < reservePt) continue;
      if (!ast.unlockedDirectives.includes(d.id) && mgr.unlockV6Directive(d.id).ok) { progressed = true; break; }
    }
    if (progressed) continue;
    for (const s of styleSkills) {
      if (mgr.getState().metaPointsTotal - s.unlockCost < reservePt) continue;
      if (!ast.unlockedSkills.includes(s.id) && mgr.unlockV6Skill(s.id).ok) { progressed = true; break; }
    }
    if (progressed) continue;
    for (const p of sysPassives) {
      if (mgr.getState().metaPointsTotal - p.unlockCost < reservePt) continue;
      if (!ast.unlockedPassives.includes(p.id) && mgr.unlockV6Passive(p.id).ok) { progressed = true; break; }
    }
    if (progressed) continue;
    if (fusion && mgr.getState().metaPointsTotal - fusion.unlockCost >= reservePt && !ast.unlockedFusions.includes(fusion.id)) {
      if (mgr.unlockV6Fusion(fusion.id).ok) { progressed = true; continue; }
    }
    break;
  }
  mgr.autoFillV6LoadoutForClub();
}

function upgradeInfraByPriority(mgr: LeagueManager, order: MetaBranch[], minKeepFunds = 0) {
  let guard = 0;
  while (guard < 40) {
    guard++;
    let upgraded = false;
    for (const br of order) {
      if (mgr.getClubFunds() <= minKeepFunds) break;
      const res = mgr.upgradeMetaBranch(br);
      if (res.ok) {
        upgraded = true;
        break;
      }
    }
    if (!upgraded) break;
  }
}

export function runEconomyJob(job: SimJob) {
  const mgr = new LeagueManager();
  mgr.markPrologueCompleted();
  const style: TacticalStyle = job.persona === 'gegenpress_burnout' ? 'gegenpress' : 'tiki_taka';
  const formation: FormationName = job.persona === 'gegenpress_burnout' ? '4-2-3-1' : '4-3-3';
  mgr.startNewSeason({ clubId: 'club_star', customName: 'Audit_' + job.persona, formation, style });

  // Complete initial draft
  mgr.autoCompleteDraft();
  mgr.confirmInitialDraft();
  if (mgr.getState().phase === 'SUMMER_WINDOW') {
    mgr.signFreeAcademyFill(true);
    mgr.finishSummerWindowAndStartSeason();
  }

  const violations: InvariantViolation[] = [];
  const addViol = (season: number, round: number, code: string, detail: string) => {
    if (violations.length < 50) violations.push({ persona: job.persona, season, round, code, detail });
  };

  // Metrics accumulators
  const seasonSummaries: any[] = [];
  let totalYouthSoldCount = 0;
  let totalYouthSellRevenue = 0;
  let totalYouthRefreshCost = 0;
  let totalYouthSignCount = 0;
  let totalYouthSignCost = 0;
  let totalTransferSellRevenue = 0;
  let totalTransferBuyCost = 0;
  let totalBrokerCost = 0;
  let totalBrokerRevenue = 0;
  let totalDevilCost = 0;
  let totalDevilAttempts = 0;
  let totalDevilSuccess = 0;
  let totalInfraUpgrades = 0;
  let totalPrepPointsGained = 0;
  let totalPrepPointsSpentOnPrep = 0;
  let totalPrepPointsSpentOnReroll = 0;
  let totalPrepPointsWasted = 0;
  let totalPtSpentOnReroll = 0;
  let totalRerolls = 0;
  let totalRespecTests = 0;
  let totalRespecLeaks = 0;
  let totalMemoryEvents = 0;
  let totalMemoryZeroPrepDeadlocks = 0;
  let totalSoftLocks = 0;

  for (let season = 1; season <= job.seasons; season++) {
    const startFunds = mgr.getClubFunds();
    const startPt = mgr.getState().metaPointsTotal;
    const startTier = mgr.getState().currentTier ?? 7;

    // Test V6 Astrolabe respec conservation once per season (season >= 2 when freeRespec or funds allow)
    if (season === 2 && job.persona === 'balanced_steady') {
      const ast = mgr.getV6Astrolabe();
      const beforePt = mgr.getState().metaPointsTotal;
      const expectedRefund = calcRefundablePoints(ast, style, formation);
      const rRes = mgr.respecV6Astrolabe();
      if (rRes.ok) {
        totalRespecTests++;
        const afterPt = mgr.getState().metaPointsTotal;
        if (afterPt - beforePt !== expectedRefund) {
          totalRespecLeaks++;
          addViol(season, 0, 'PT_RESPEC_LEAK', \`before=\${beforePt}, after=\${afterPt}, expectedRefund=\${expectedRefund}\`);
        }
      }
    }

    // Spend initial / carried PT
    const ptReserve = job.persona === 'reroll_gambler' ? 8 : 0;
    spendAstrolabePoints(mgr, formation, style, ptReserve);

    // Check tier-lock invariant on Lv.6+ infra
    const bestTier = mgr.getBestTierReached();
    if (bestTier > 5) {
      const st = mgr.getState();
      const ml = mgr.getMetaLevels();
      for (const b of META_BRANCHES) {
        if ((ml[b.id] ?? 0) >= 6) {
          addViol(season, 0, 'INFRA_TIER_BYPASS', \`branch=\${b.id} lv=\${ml[b.id]} at bestTier=\${bestTier}\`);
        }
      }
      // Explicitly test that upgrading Lv.5 -> Lv.6 fails when bestTier > 5
      if (ml.finance === 5 && mgr.getClubFunds() >= 2000) {
        const upRes = mgr.upgradeMetaBranch('finance');
        if (upRes.ok) {
          addViol(season, 0, 'INFRA_TIER_BYPASS', \`Allowed finance Lv.6 at bestTier=\${bestTier}\`);
        }
      }
    }

    let roundGuard = 0;
    while (mgr.getState().phase !== 'SEASON_END' && roundGuard < 60) {
      roundGuard++;
      const st = mgr.getState();
      const curRound = st.currentRound ?? 1;

      if (st.phase === 'INIT_DRAFT') {
        mgr.autoCompleteDraft();
        mgr.confirmInitialDraft();
        continue;
      }

      if (st.phase === 'SUMMER_WINDOW' || st.phase === 'WINTER_WINDOW') {
        // Window actions by persona
        if (job.persona === 'youth_arbitrage') {
          // Test Youth Academy scratch & direct-sell arbitrage loop
          for (let loop = 0; loop < 6; loop++) {
            const ya = mgr.getYouthAcademyState();
            mgr.scratchAllYouthCards();
            const candIds = ya.candidates.map(c => c.id);
            for (const cid of candIds) {
              const sRes = mgr.sellYouthProspect(cid);
              if (sRes.ok) {
                totalYouthSoldCount++;
                totalYouthSellRevenue += sRes.revenue ?? 0;
              }
            }
            const rr = mgr.rerollYouthProspects(loop > 0);
            if (!rr.ok) break;
            totalYouthRefreshCost += rr.cost ?? 0;
          }
        } else if (job.persona === 'reroll_gambler') {
          // Open broker packages & devil training
          for (let b = 0; b < 2; b++) {
            if (mgr.getClubFunds() >= 250) {
              const br = mgr.openBrokerPackage('small');
              if (br.ok && br.result) {
                totalBrokerCost += br.cost ?? 220;
                // Sell if bad or roster full, sign if high PA
                const action = (br.result.player.pa ?? 60) >= 82 && mgr.getClubRoster().length < 36 ? 'sign' : 'sell';
                const rsl = mgr.resolveBrokerResult(action);
                if (rsl.ok && action === 'sell') totalBrokerRevenue += rsl.revenue ?? 0;
              }
            }
          }
          const target = [...mgr.getClubRoster()].filter(p => p.age <= 23).sort((a, b) => (b.pa ?? b.ca) - (a.pa ?? a.ca))[0];
          if (target && mgr.getClubFunds() >= mgr.getDevilTrainCost()) {
            const dt = mgr.privateDevilTraining(target.id);
            if (dt.ok) {
              totalDevilAttempts++;
              totalDevilCost += mgr.getDevilTrainCost();
              if (dt.success) totalDevilSuccess++;
            }
          }
        } else if (job.persona === 'broke_edge') {
          // Spend down funds on infra or cards so funds < 40 to test 0-funds edge
          upgradeInfraByPriority(mgr, ['stadium', 'analytics', 'medical', 'academy'], 0);
          while (mgr.getClubFunds() >= 70) {
            const offers = mgr.getCardShopOffers();
            const avail = offers.find(o => !o.sold);
            if (!avail || !mgr.buyCardFromShop(avail.id).ok) break;
          }
        } else if (job.persona === 'balanced_steady') {
          const ya = mgr.getYouthAcademyState();
          mgr.scratchAllYouthCards();
          const bestY = [...ya.candidates].sort((a, b) => (b.pa ?? b.ca) - (a.pa ?? a.ca))[0];
          if (bestY && (bestY.pa ?? bestY.ca) >= 75 && mgr.getClubRoster().length < 34) {
            const sg = mgr.signYouthProspect(bestY.id);
            if (sg.ok) { totalYouthSignCount++; totalYouthSignCost += sg.cost ?? 0; }
          }
        }

        // Ensure 26 players & GK before closing window
        if (mgr.getClubRoster().length < 26 || !mgr.getClubRoster().some(p => p.role === 'GK')) {
          mgr.signFreeAcademyFill(true);
        }
        mgr.autoSelectSeason16FromRoster();
        const closeRes = st.phase === 'SUMMER_WINDOW'
          ? mgr.finishSummerWindowAndStartSeason()
          : mgr.closeWinterWindow();
        if (!closeRes.ok) {
          totalSoftLocks++;
          addViol(season, curRound, 'WINDOW_SOFTLOCK', \`phase=\${st.phase}, reason=\${closeRes.reason}\`);
          break;
        }
        continue;
      }

      if (st.phase !== 'REGULAR_SEASON') break;

      // Pre-match Prep Points accounting
      const prep = mgr.getInterMatchPrep();
      if (prep) {
        totalPrepPointsGained += prep.actionsLeft;
        if (job.persona === 'intel_prep') {
          if (prep.actionsLeft > 0 && mgr.scoutOpponent().ok) {
            totalPrepPointsSpentOnPrep++;
          }
          if (prep.actionsLeft > 0 && mgr.applyPrepTraining('tactical').ok) {
            totalPrepPointsSpentOnPrep++;
          }
        } else if (job.persona === 'balanced_steady') {
          if (prep.actionsLeft > 1 && mgr.applyPrepTraining('physio').ok) {
            totalPrepPointsSpentOnPrep++;
          }
        } else if (job.persona === 'broke_edge') {
          // Burn all prep points before match so we hit post-match with 0 prep points
          while (prep.actionsLeft > 0) {
            if (mgr.scoutOpponent().ok) totalPrepPointsSpentOnPrep++;
            else if (mgr.applyPrepTraining('physio').ok) totalPrepPointsSpentOnPrep++;
            else break;
          }
        }
        // Check negative prep leak
        if (prep.actionsLeft < 0) {
          addViol(season, curRound, 'NEGATIVE_PREP', \`actionsLeft=\${prep.actionsLeft}\`);
        }
      }

      // Check 26-man & GK invariant before match
      const uClub = mgr.getUserClub();
      if (!uClub.squad.some(p => p.role === 'GK')) {
        addViol(season, curRound, 'NO_GK_IN_SQUAD', \`squad=\${uClub.squad.length}\`);
      }

      // Simulate match
      const simRes = mgr.simulateUserRound();
      if (!simRes.ok) {
        totalSoftLocks++;
        addViol(season, curRound, 'SIM_ROUND_FAIL', \`reason=\${simRes.reason}\`);
        break;
      }

      // Count remaining wasted prep points (since prep was replaced after round, track from before? Wait: completeCurrentRound creates new interMatchPrep!)
      // Wait: if reroll_gambler uses prep points in post-match, it spends from the NEW interMatchPrep created for NEXT round!
      // Let's track prep points spent in post-match reroll accurately.

      // Handle Post-Match Reward (3-choose-1 + Rerolls + Memory Events)
      let pmGuard = 0;
      while (mgr.getState().pendingPostMatchReward && !mgr.getState().pendingPostMatchReward!.completed && pmGuard < 6) {
        pmGuard++;
        const rw = mgr.getState().pendingPostMatchReward!;
        const pickedSet = new Set(rw.pickedOptionIds ?? []);
        let avail = (rw.options ?? []).filter(o => !pickedSet.has(o.id));
        if (avail.length === 0) break;

        // Reroll policy
        if (job.persona === 'reroll_gambler' && (rw.rerollsLeft ?? 0) > 0 && !avail.some(o => o.rarity === 'epic')) {
          const prepBefore = mgr.getInterMatchPrep()?.actionsLeft ?? 0;
          const ptBefore = mgr.getState().metaPointsTotal;
          const rr = mgr.rerollPostMatchReward();
          if (rr.ok) {
            totalRerolls++;
            const prepAfter = mgr.getInterMatchPrep()?.actionsLeft ?? 0;
            const ptAfter = mgr.getState().metaPointsTotal;
            if (prepBefore > prepAfter) totalPrepPointsSpentOnReroll += (prepBefore - prepAfter);
            if (ptBefore > ptAfter) totalPtSpentOnReroll += (ptBefore - ptAfter);
            avail = (mgr.getState().pendingPostMatchReward!.options ?? []);
          }
        }

        const opt = avail.find(o => o.rarity === 'epic') ?? avail[0];
        if (!opt) break;

        if (opt.interactiveEvent) {
          totalMemoryEvents++;
          const choices = opt.interactiveEvent.choices ?? [];
          const prepNow = mgr.getInterMatchPrep()?.actionsLeft ?? 0;
          const enabledChoices = choices.filter(c => !c.disabledReason && (c.requirePrepActions ?? 0) <= prepNow);
          if (prepNow === 0 && enabledChoices.length === 0) {
            totalMemoryZeroPrepDeadlocks++;
            addViol(season, curRound, 'MEMORY_ZERO_PREP_DEADLOCK', \`event=\${opt.interactiveEvent.eventId}\`);
            break;
          }
          const chosenKey = (enabledChoices[0]?.key ?? choices[0]?.key ?? 'A') as 'A' | 'B' | 'C';
          const evRes = mgr.resolvePostMatchEventChoice(opt.id, chosenKey);
          if (!evRes.ok) {
            // Try fallback option
            const fb = avail.find(x => x.id !== opt.id && !x.interactiveEvent);
            if (fb) {
              const r2 = mgr.applyPostMatchRewardOption(fb.id);
              if (r2.needsTarget && uClub.squad[0]) mgr.applyPostMatchRewardOption(fb.id, uClub.squad[0].id);
            } else break;
          }
        } else {
          const res = mgr.applyPostMatchRewardOption(opt.id);
          if (res.needsTarget && uClub.squad[0]) {
            mgr.applyPostMatchRewardOption(opt.id, uClub.squad[0].id);
          }
        }
      }

      if (mgr.getState().pendingStoryEvent) {
        const ev = mgr.getState().pendingStoryEvent!;
        if (ev.options?.[0]) mgr.resolveStoryEvent(ev.options[0].id);
      }

      // Check invariants after round
      const stAfter = mgr.getState();
      if (!Number.isFinite(stAfter.clubFunds) || stAfter.clubFunds < 0) {
        addViol(season, curRound, 'BAD_FUNDS', \`clubFunds=\${stAfter.clubFunds}\`);
      }
      if (!Number.isFinite(stAfter.metaPointsTotal) || stAfter.metaPointsTotal < 0) {
        addViol(season, curRound, 'BAD_PT', \`metaPointsTotal=\${stAfter.metaPointsTotal}\`);
      }
      for (const p of mgr.getUserClub().squad) {
        if (!Number.isFinite(p.ca) || !Number.isFinite(p.fitness ?? 100)) {
          addViol(season, curRound, 'NAN_PLAYER', \`player=\${p.name} ca=\${p.ca} fit=\${p.fitness}\`);
        }
        if (p.pa !== undefined && p.ca > p.pa) {
          addViol(season, curRound, 'CA_EXCEEDS_PA', \`player=\${p.name} ca=\${p.ca} > pa=\${p.pa}\`);
        }
      }

      // Respond to poach offers
      for (const po of mgr.getPendingPoachOffers().filter(o => o.status === 'pending')) {
        if (job.persona === 'youth_arbitrage' && mgr.getClubRoster().length > 27) {
          mgr.respondToPoachOffer(po.id, 'accept');
          totalTransferSellRevenue += po.offerPrice;
        } else {
          mgr.respondToPoachOffer(po.id, 'reject');
        }
      }

      // Spend PT mid-season if accumulated
      spendAstrolabePoints(mgr, formation, style, ptReserve);
    }

    // Season End Infra upgrades
    const beforeInfraSum = Object.values(mgr.getMetaLevels()).reduce((a, b) => a + b, 0);
    if (job.persona === 'infra_rush') {
      upgradeInfraByPriority(mgr, ['finance', 'stadium', 'academy', 'scout', 'transfer', 'training_ground', 'medical', 'analytics'], 0);
    } else if (job.persona === 'youth_arbitrage') {
      upgradeInfraByPriority(mgr, ['academy', 'scout', 'transfer', 'finance', 'analytics'], 100);
    } else if (job.persona === 'balanced_steady') {
      upgradeInfraByPriority(mgr, ['finance', 'stadium', 'training_ground', 'medical', 'academy'], 200);
    } else if (job.persona === 'gegenpress_burnout') {
      upgradeInfraByPriority(mgr, ['medical', 'training_ground', 'stadium'], 100);
    } else if (job.persona === 'intel_prep') {
      upgradeInfraByPriority(mgr, ['analytics', 'scout', 'finance'], 100);
    }
    const afterInfraSum = Object.values(mgr.getMetaLevels()).reduce((a, b) => a + b, 0);
    totalInfraUpgrades += (afterInfraSum - beforeInfraSum);

    const sum = mgr.getState().lastSummary;
    const uSquad = mgr.getUserClub().squad;
    const avgCA = +(uSquad.reduce((s, p) => s + p.ca, 0) / Math.max(1, uSquad.length)).toFixed(1);
    const avgFit = +(uSquad.reduce((s, p) => s + (p.fitness ?? 100), 0) / Math.max(1, uSquad.length)).toFixed(1);
    const injCnt = uSquad.filter(p => (p.injuredRounds ?? 0) > 0).length;

    seasonSummaries.push({
      season,
      tier: mgr.getState().currentTier ?? 7,
      bestTier: mgr.getBestTierReached(),
      rank: sum?.finalRank ?? 0,
      promo: sum?.promotionStatus ?? '-',
      startFunds,
      endFunds: mgr.getClubFunds(),
      ptEarned: mgr.getState().metaPointsTotal - startPt,
      endPt: mgr.getState().metaPointsTotal,
      infraTotal: afterInfraSum,
      avgCA,
      avgFit,
      injCnt,
    });

    if (season < job.seasons) {
      if (mgr.getClubRoster().length < 26 || !mgr.getClubRoster().some(p => p.role === 'GK')) {
        mgr.signFreeAcademyFill(true);
      }
      mgr.autoSelectSeason16FromRoster();
      const nextRes = mgr.startSeasonFromRoster();
      if (!nextRes.ok) {
        totalSoftLocks++;
        addViol(season, 99, 'NEXT_SEASON_FAIL', nextRes.reason ?? 'unknown');
        break;
      }
    }
  }

  const finalMl = mgr.getMetaLevels();
  const ast = mgr.getV6Astrolabe();
  return {
    persona: job.persona,
    runIdx: job.runIdx,
    finalTier: mgr.getState().currentTier ?? 7,
    bestTier: mgr.getBestTierReached(),
    finalFunds: mgr.getClubFunds(),
    finalPt: mgr.getState().metaPointsTotal,
    infraTotal: Object.values(finalMl).reduce((a, b) => a + b, 0),
    astNodesUnlocked: ast.unlockedPassives.length + ast.unlockedDirectives.length + ast.unlockedSkills.length,
    totalYouthSoldCount,
    totalYouthSellRevenue,
    totalYouthRefreshCost,
    youthNetProfit: totalYouthSellRevenue - totalYouthRefreshCost,
    totalYouthSignCount,
    totalYouthSignCost,
    totalTransferSellRevenue,
    totalTransferBuyCost,
    totalBrokerCost,
    totalBrokerRevenue,
    totalDevilCost,
    totalDevilAttempts,
    totalDevilSuccess,
    totalInfraUpgrades,
    totalPrepPointsGained,
    totalPrepPointsSpentOnPrep,
    totalPrepPointsSpentOnReroll,
    totalPtSpentOnReroll,
    totalRerolls,
    totalRespecTests,
    totalRespecLeaks,
    totalMemoryEvents,
    totalMemoryZeroPrepDeadlocks,
    totalSoftLocks,
    violations,
    seasonSummaries,
  };
}
`;

if (isMainThread) {
  const { buildSync } = require(path.join(ROOT, 'node_modules/esbuild'));
  const res = buildSync({
    stdin: { contents: WORKER_TS, resolveDir: ROOT, loader: 'ts' },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
  });
  const code = res.outputFiles[0].text;

  const personas = [
    'balanced_steady',
    'youth_arbitrage',
    'reroll_gambler',
    'intel_prep',
    'infra_rush',
    'gegenpress_burnout',
    'broke_edge',
  ];

  const jobs = [];
  for (const p of personas) {
    for (let r = 0; r < RUNS_PER_PERSONA; r++) {
      jobs.push({ persona: p, runIdx: r, seasons: SEASONS_PER_RUN });
    }
  }

  const numWorkers = Math.min(7, os.cpus().length);
  console.log(`\n=== 《再开一局》全经济与资源系统自动化压测 (${isQuick ? 'QUICK' : 'FULL'} 模式: ${jobs.length} 组 × ${SEASONS_PER_RUN} 赛季 = ${jobs.length * SEASONS_PER_RUN} 赛季 / ${numWorkers} 线程) ===`);
  const t0 = Date.now();
  let nextIdx = 0;
  const results = new Array(jobs.length);

  await Promise.all(
    Array.from({ length: numWorkers }, () => new Promise((resolve, reject) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { code } });
      w.on('message', (msg) => {
        if (msg.idx !== undefined) results[msg.idx] = msg.res;
        if (nextIdx < jobs.length) { const idx = nextIdx++; w.postMessage({ idx, job: jobs[idx] }); }
        else w.postMessage({ done: true });
      });
      w.on('exit', () => resolve());
      w.on('error', reject);
      const idx = nextIdx++;
      if (idx < jobs.length) w.postMessage({ idx, job: jobs[idx] });
      else w.postMessage({ done: true });
    }))
  );

  console.log(`耗时: ${((Date.now() - t0) / 1000).toFixed(1)}s\n`);

  const byPersona = {};
  for (const p of personas) {
    const runs = results.filter(r => r.persona === p);
    const avg = (fn) => +(runs.reduce((s, x) => s + fn(x), 0) / runs.length).toFixed(1);
    const sum = (fn) => runs.reduce((s, x) => s + fn(x), 0);
    byPersona[p] = {
      '最终Tier': avg(r => r.finalTier),
      '最高Tier': avg(r => r.bestTier),
      '期末资金': avg(r => r.finalFunds),
      '期末PT': avg(r => r.finalPt),
      '星盘节点': avg(r => r.astNodesUnlocked),
      '基建总级': avg(r => r.infraTotal),
      '青训卖人净赚': avg(r => r.youthNetProfit),
      '备战(获/用/重抽)': `${avg(r => r.totalPrepPointsGained)}/${avg(r => r.totalPrepPointsSpentOnPrep)}/${avg(r => r.totalPrepPointsSpentOnReroll)}`,
      '重抽(总/耗PT)': `${avg(r => r.totalRerolls)}/${avg(r => r.totalPtSpentOnReroll)}`,
      '软锁/违规': `${sum(r => r.totalSoftLocks)}/${sum(r => r.violations.length)}`,
    };
  }
  console.table(byPersona);

  const allViolations = results.flatMap(r => r.violations);
  const yArb = results.filter(r => r.persona === 'youth_arbitrage');
  const yNetAvg = yArb.reduce((s, r) => s + r.youthNetProfit, 0) / Math.max(1, yArb.length);
  const ySoldAvg = yArb.reduce((s, r) => s + r.totalYouthSoldCount, 0) / Math.max(1, yArb.length);

  console.log('\n--- 关键诊断检查 ---');
  console.log(`[1] 不变量违规总数: ${allViolations.length}`);
  if (allViolations.length > 0) {
    console.log('违规样本 (前 10 条):', allViolations.slice(0, 10));
  }
  console.log(`[2] 青训刮刮乐倒卖套利 (youth_arbitrage): ${SEASONS_PER_RUN} 季均值卖出 ${ySoldAvg.toFixed(1)} 人, 净赚 ¥${yNetAvg.toFixed(0)} (每季均净赚 ¥${(yNetAvg / SEASONS_PER_RUN).toFixed(0)})`);

  const prepRuns = results.filter(r => r.persona === 'intel_prep');
  const prepGained = prepRuns.reduce((s, r) => s + r.totalPrepPointsGained, 0) / Math.max(1, prepRuns.length);
  const prepUsed = prepRuns.reduce((s, r) => s + r.totalPrepPointsSpentOnPrep, 0) / Math.max(1, prepRuns.length);
  console.log(`[3] 备战点利用率 (intel_prep): ${SEASONS_PER_RUN} 季累计获得 ${prepGained.toFixed(1)} 点, 实际用于备战/侦察 ${prepUsed.toFixed(1)} 点 (${((prepUsed / Math.max(1, prepGained)) * 100).toFixed(1)}%)`);

  const rerollRuns = results.filter(r => r.persona === 'reroll_gambler');
  const rrPrep = rerollRuns.reduce((s, r) => s + r.totalPrepPointsSpentOnReroll, 0) / Math.max(1, rerollRuns.length);
  const rrPt = rerollRuns.reduce((s, r) => s + r.totalPtSpentOnReroll, 0) / Math.max(1, rerollRuns.length);
  console.log(`[4] 重抽消耗分布 (reroll_gambler): 备战点重抽=${rrPrep.toFixed(1)}次, PT重抽=${(rrPt / 4).toFixed(1)}次 (耗 ${rrPt.toFixed(1)}pt)`);

  const gpRuns = results.filter(r => r.persona === 'gegenpress_burnout');
  const gpLastSeasons = gpRuns.map(r => r.seasonSummaries[r.seasonSummaries.length - 1]).filter(Boolean);
  const gpFit = gpLastSeasons.reduce((s, x) => s + x.avgFit, 0) / Math.max(1, gpLastSeasons.length);
  const gpInj = gpLastSeasons.reduce((s, x) => s + x.injCnt, 0) / Math.max(1, gpLastSeasons.length);
  console.log(`[5] 高压压榨体能表现 (gegenpress_burnout 末季): 均体能=${gpFit.toFixed(1)}%, 伤员数=${gpInj.toFixed(1)}`);

  const outDir = path.join(ROOT, 'docs/balance_reports');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'economy_audit.json');
  fs.writeFileSync(outPath, JSON.stringify({ timestamp: new Date().toISOString(), quick: isQuick, seasonsPerRun: SEASONS_PER_RUN, byPersona, allViolations, results }, null, 2));
  console.log(`\n完整报告已保存至: ${path.relative(ROOT, outPath)}`);
} else {
  const modExports = {};
  const modObj = { exports: modExports };
  new Function('exports', 'require', 'module', workerData.code)(modExports, require, modObj);
  const { runEconomyJob } = modObj.exports;
  parentPort.on('message', (msg) => {
    if (msg.done) process.exit(0);
    parentPort.postMessage({ idx: msg.idx, res: runEconomyJob(msg.job) });
  });
}
