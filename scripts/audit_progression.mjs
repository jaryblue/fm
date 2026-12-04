import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

const AUDIT_TS = `
import { LeagueManager } from './packages/core/src/LeagueManager';

function runProgressionAudit() {
  const mgr = new LeagueManager();
  mgr.startNewSeason({ clubId: 'club_star', customName: '养成审计队', formation: '4-3-3', style: 'gegenpress' });

  mgr.autoCompleteDraft();
  mgr.confirmInitialDraft();
  mgr.signFreeAcademyFill(true);
  if (mgr.getState().phase === 'SUMMER_WINDOW') mgr.finishSummerWindowAndStartSeason();

  // 记录开局重点培养的 3 名 U21 妖人
  const roster0 = mgr.getClubRoster();
  for (const p of roster0) mgr.ensurePlayerSnapshot(p);
  const trackedIds = [...roster0]
    .filter(p => (p.age ?? 24) <= 22 && p.role !== 'GK')
    .sort((a, b) => (b.pa ?? b.ca) - (a.pa ?? a.ca))
    .slice(0, 3)
    .map(p => p.id);

  const seasonLogs: any[] = [];
  let totalPoachOffers = 0;
  let totalTrainsUsed = 0;
  let totalAwakened = 0;
  let totalPromotedGold = 0;
  const newsCategoryCounts: Record<string, number> = {};
  const uniqueHeadlines = new Set<string>();
  let totalIssues = 0;

  for (let season = 1; season <= 5; season++) {
    const startFunds = mgr.getState().clubFunds ?? 0;
    const tier = mgr.getState().currentTier ?? 7;
    let seasonTrains = 0;
    let seasonPoaches = 0;

    let guard = 0;
    while (mgr.getState().phase !== 'SEASON_END' && guard < 80) {
      guard++;
      const st = mgr.getState();
      if (st.phase === 'INIT_DRAFT') {
        mgr.autoCompleteDraft();
        mgr.confirmInitialDraft();
        continue;
      }
      if (st.phase === 'WINTER_WINDOW') {
        mgr.signFreeAcademyFill(true);
        mgr.closeWinterWindow();
        continue;
      }
      if (st.phase === 'SUMMER_WINDOW') {
        mgr.signFreeAcademyFill(true);
        mgr.finishSummerWindowAndStartSeason();
        continue;
      }

      if (st.phase === 'RE_DRAFT') {
        const rd = st.reDraft;
        if (rd?.perkChoices?.[0]) mgr.chooseReDraftPerk(rd.perkChoices[0].id);
        mgr.finishReDraft();
        continue;
      }

      // 尝试在常规赛用俱乐部资金定向特训重点小妖
      const quota = mgr.getClubTrainQuota();
      if (quota.used < quota.max && (mgr.getState().clubFunds ?? 0) >= quota.cost) {
        for (const tid of trackedIds) {
          const focus = 'auto';
          const tr = mgr.trainPlayer(tid, focus);
          if (tr.ok) {
            seasonTrains++;
            totalTrainsUsed++;
            if (tr.awakenedTrait) totalAwakened++;
            if (tr.promotedTrait) totalPromotedGold++;
            break;
          }
        }
      }

      const simRes = mgr.simulateUserRound();
      if (!simRes.ok) {
        console.warn('simulateUserRound stopped:', simRes.reason, 'phase:', mgr.getState().phase);
        break;
      }

      // 清理赛后弹窗状态以便继续推演（支持新版直接三选一、A/B/C 事件及 3 选 2）
      let pmGuard = 0;
      while (mgr.getState().pendingPostMatchReward && !mgr.getState().pendingPostMatchReward.completed && pmGuard < 4) {
        pmGuard++;
        const pm = mgr.getState().pendingPostMatchReward;
        const picked = new Set(pm.pickedOptionIds ?? []);
        const opt = pm.options?.find((o) => !picked.has(o.id)) ?? pm.options?.[0];
        if (!opt) break;
        if (opt.interactiveEvent) {
          mgr.resolvePostMatchEventChoice(opt.id, opt.interactiveEvent.choices?.[0]?.key ?? 'A');
        } else {
          const res = mgr.applyPostMatchRewardOption(opt.id);
          if (res?.needsTarget) {
            const targetId = mgr.getUserClub().squad[0]?.id;
            if (targetId) mgr.applyPostMatchRewardOption(opt.id, targetId);
          }
        }
      }
      if (mgr.getState().pendingStoryEvent) {
        const ev = mgr.getState().pendingStoryEvent!;
        if (ev.choices?.[0]) mgr.resolveStoryEvent(ev.choices[0].id);
      }

      // 统计新增挖角报价并做出反应（第1次接受测试旧将追踪，其余拒绝）
      const poaches = mgr.getPendingPoachOffers().filter(o => o.status === 'pending');
      for (const po of poaches) {
        seasonPoaches++;
        totalPoachOffers++;
        if (totalPoachOffers === 2) {
          mgr.respondToPoachOffer(po.id, 'accept');
        } else {
          mgr.respondToPoachOffer(po.id, 'reject');
        }
      }

      // 收集本轮最新一期《绿茵快报》
      const latestIss = mgr.getLatestNewspaperIssue();
      if (latestIss && latestIss.season === season && latestIss.round === (mgr.getState().currentRound ?? 1) - 1) {
        totalIssues++;
        uniqueHeadlines.add(latestIss.lead.headline);
        newsCategoryCounts[latestIss.lead.category] = (newsCategoryCounts[latestIss.lead.category] ?? 0) + 1;
        for (const b of latestIss.briefs) {
          newsCategoryCounts[b.category] = (newsCategoryCounts[b.category] ?? 0) + 1;
        }
      }
    }

    const sum = mgr.getState().lastSummary;
    seasonLogs.push({
      season,
      tier,
      rank: sum?.finalRank ?? '-',
      promo: sum?.promotionStatus ?? '-',
      startFunds,
      endFunds: mgr.getState().clubFunds ?? 0,
      trains: seasonTrains,
      poaches: seasonPoaches,
    });

    if (season < 5) {
      mgr.signFreeAcademyFill(true);
      mgr.autoSelectSeason16FromRoster();
      const nextRes = mgr.startSeasonFromRoster();
      if (!nextRes.ok) console.warn('startSeasonFromRoster failed:', nextRes.reason);
    }
  }

  const finalRoster = mgr.getClubRoster();
  const trackedSummary = trackedIds.map(id => {
    const p = finalRoster.find(x => x.id === id);
    if (!p) return { id, status: '已高价套现离队 (进入旧将追踪)' };
    const snap = p.initialSnapshot;
    const valMul = snap ? ((p.marketValue ?? snap.marketValue) / Math.max(1, snap.marketValue)).toFixed(2) : '1.00';
    return {
      name: p.name,
      role: p.role,
      age: p.age,
      ca: snap ? \`\${snap.ca} -> \${p.ca} (+\${p.ca - snap.ca})\` : \`\${p.ca}\`,
      pa: p.pa,
      value: snap ? \`¥\${snap.marketValue}万 -> ¥\${p.marketValue}万 (\${valMul}x)\` : \`¥\${p.marketValue}万\`,
      silver: p.silverTraits?.length ?? 0,
      gold: p.goldTraits?.length ?? 0,
    };
  });

  console.log('\\n=== 《再开一局》5 赛季养成与《绿茵快报》自动化审计 ===');
  console.table(seasonLogs);
  console.log('\\n--- 重点追踪小妖 5 季成长曲线 ---');
  console.table(trackedSummary);
  console.log(\`\\n汇总指标: 资金特训总次数=\${totalTrainsUsed}, 豪门主动挖角=\${totalPoachOffers}次, 觉醒银标=\${totalAwakened}, 晋升金标=\${totalPromotedGold}\`);
  console.log(\`报纸统计: 总期数=\${totalIssues}, 独立头版标题=\${uniqueHeadlines.size} (\${Math.round((uniqueHeadlines.size / Math.max(1, totalIssues)) * 100)}% 不重复), 栏目分布=\${JSON.stringify(newsCategoryCounts)}\`);
  const alumni = mgr.getState().worldChronicle?.alumniWatch ?? [];
  console.log(\`旧将追踪数量=\${alumni.length}\`, alumni.map(a => \`\${a.name}(CA \${a.soldCA}->\${a.simCA}, \${a.simGoals}球\${a.simAssists}助)\`));
}

runProgressionAudit();
`;

const { buildSync } = require(path.join(ROOT, 'node_modules/esbuild'));
const tmpJs = path.join(os.tmpdir(), 'fm_audit_progression.cjs');
buildSync({
  stdin: {
    contents: AUDIT_TS,
    resolveDir: ROOT,
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: tmpJs,
  absWorkingDir: ROOT,
  logLevel: 'silent',
});
require(tmpJs);
