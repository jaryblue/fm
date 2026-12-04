import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function parseArgs(argv) {
  let dir = path.join(ROOT, 'docs/balance_reports/v6_mega');
  for (const a of argv) {
    if (a.startsWith('--dir=')) dir = path.resolve(ROOT, a.slice('--dir='.length));
  }
  return { dir };
}

function readJsonIfExists(p) {
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function csvEscape(v) {
  const s = v === null || v === undefined ? '' : String(v);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function writeCsv(filePath, headers, rows) {
  const lines = [headers.map(csvEscape).join(',')];
  for (const r of rows) {
    lines.push(headers.map(h => csvEscape(r[h])).join(','));
  }
  fs.writeFileSync(filePath, lines.join('\n') + '\n', 'utf8');
}

function pct(n, d) {
  return d > 0 ? +((n / d) * 100).toFixed(2) : 0;
}

function round(n, d = 3) {
  return Number.isFinite(n) ? +n.toFixed(d) : 0;
}

/**
 * Combine forward (A home vs B away) and reverse (B home vs A away) stats
 * so result is strictly A-perspective with symmetric home/away balance.
 */
function combinePairAB(fwd, rev) {
  const fM = fwd?.matches ?? 0;
  const rM = rev?.matches ?? 0;
  const totalM = fM + rM;
  const aWins = (fwd?.homeWins ?? 0) + (rev?.awayWins ?? 0);
  const draws = (fwd?.draws ?? 0) + (rev?.draws ?? 0);
  const bWins = (fwd?.awayWins ?? 0) + (rev?.homeWins ?? 0);
  const aGoals = (fwd?.homeGoals ?? 0) + (rev?.awayGoals ?? 0);
  const bGoals = (fwd?.awayGoals ?? 0) + (rev?.homeGoals ?? 0);
  const aXg = (fwd?.homeXg ?? 0) + (rev?.awayXg ?? 0);
  const bXg = (fwd?.awayXg ?? 0) + (rev?.homeXg ?? 0);
  const aShots = (fwd?.homeShots ?? 0) + (rev?.awayShots ?? 0);
  const bShots = (fwd?.awayShots ?? 0) + (rev?.homeShots ?? 0);
  const aPossSum = (fwd?.homePossSum ?? 0) + (rev?.awayPossSum ?? 0);
  const aFitSum = (fwd?.homeFit90Sum ?? 0) + (rev?.awayFit90Sum ?? 0);
  const aWing = (fwd?.homeWingGoals ?? 0) + (rev?.awayWingGoals ?? 0);
  const aSetPen = (fwd?.homeSetPenGoals ?? 0) + (rev?.awaySetPenGoals ?? 0);
  const skillTrig = (fwd?.skillTriggers ?? 0) + (rev?.skillTriggers ?? 0);
  const nanCount = (fwd?.nanCount ?? 0) + (rev?.nanCount ?? 0);

  return {
    matches: totalM,
    aWins,
    draws,
    bWins,
    aWinPct: pct(aWins, totalM),
    aScorePct: totalM > 0 ? +(((aWins + 0.5 * draws) / totalM) * 100).toFixed(2) : 50,
    aPpg: totalM > 0 ? +((aWins * 3 + draws) / totalM).toFixed(3) : 0,
    aGfPerM: totalM > 0 ? +(aGoals / totalM).toFixed(3) : 0,
    aGaPerM: totalM > 0 ? +(bGoals / totalM).toFixed(3) : 0,
    aGdPerM: totalM > 0 ? +((aGoals - bGoals) / totalM).toFixed(3) : 0,
    aXgPerM: totalM > 0 ? +(aXg / totalM).toFixed(3) : 0,
    aXgaPerM: totalM > 0 ? +(bXg / totalM).toFixed(3) : 0,
    aShotsPerM: totalM > 0 ? +(aShots / totalM).toFixed(2) : 0,
    aPossPct: totalM > 0 ? +(aPossSum / totalM).toFixed(1) : 50,
    aFit90: totalM > 0 ? +(aFitSum / totalM).toFixed(1) : 0,
    aWingGoalPct: aGoals > 0 ? +((aWing / aGoals) * 100).toFixed(1) : 0,
    aSetPenGoalPct: aGoals > 0 ? +((aSetPen / aGoals) * 100).toFixed(1) : 0,
    skillTrigPerM: totalM > 0 ? +(skillTrig / totalM).toFixed(2) : 0,
    fwdMatches: fM,
    fwdAWinPct: pct(fwd?.homeWins ?? 0, fM),
    fwdAScorePct: fM > 0 ? +((((fwd?.homeWins ?? 0) + 0.5 * (fwd?.draws ?? 0)) / fM) * 100).toFixed(2) : 50,
    revMatches: rM,
    revAWinPct: pct(rev?.awayWins ?? 0, rM),
    revAScorePct: rM > 0 ? +((((rev?.awayWins ?? 0) + 0.5 * (rev?.draws ?? 0)) / rM) * 100).toFixed(2) : 50,
    nanCount,
  };
}

/**
 * Iterative MM algorithm for Bradley-Terry ratings from pairwise score records (win + 0.5*draw).
 * Returns map id -> { gamma, elo, btProbVsAvg }.
 */
function fitBradleyTerry(ids, pairRecords) {
  const n = ids.length;
  const idxMap = new Map(ids.map((id, idx) => [id, idx]));
  const wins = Array.from({ length: n }, () => new Float64Array(n));
  const games = Array.from({ length: n }, () => new Float64Array(n));

  for (const rec of pairRecords) {
    const i = idxMap.get(rec.a);
    const j = idxMap.get(rec.b);
    if (i === undefined || j === undefined || i === j) continue;
    wins[i][j] += rec.aScore;
    wins[j][i] += rec.bScore;
    games[i][j] += rec.total;
    games[j][i] += rec.total;
  }

  let gamma = new Float64Array(n).fill(1.0);
  for (let iter = 0; iter < 80; iter++) {
    const next = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let wSum = 0;
      let denom = 0;
      for (let j = 0; j < n; j++) {
        if (i === j || games[i][j] === 0) continue;
        wSum += wins[i][j];
        denom += games[i][j] / (gamma[i] + gamma[j]);
      }
      // Small Jeffreys prior (0.5 win / 1 game against phantom mean 1.0) guarantees convergence on sparse/quick graphs
      wSum += 0.5;
      denom += 1.0 / (gamma[i] + 1.0);
      next[i] = wSum / Math.max(1e-9, denom);
    }
    // Geometric mean normalization to 1.0
    let logSum = 0;
    for (let i = 0; i < n; i++) logSum += Math.log(Math.max(1e-9, next[i]));
    const geoMean = Math.exp(logSum / n);
    for (let i = 0; i < n; i++) gamma[i] = next[i] / geoMean;
  }

  const out = {};
  for (let i = 0; i < n; i++) {
    const g = gamma[i];
    const elo = 1500 + (400 / Math.LN10) * Math.log(g);
    const btProbVsAvg = (g / (g + 1.0)) * 100;
    out[ids[i]] = {
      gamma: +g.toFixed(4),
      elo: +elo.toFixed(1),
      btProbVsAvg: +btProbVsAvg.toFixed(2),
    };
  }
  return out;
}

function meanAndSe(vals) {
  if (!vals.length) return { mean: 0, sd: 0, se: 0 };
  const m = vals.reduce((a, b) => a + b, 0) / vals.length;
  const v = vals.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, vals.length - 1);
  const sd = Math.sqrt(v);
  return { mean: m, sd, se: sd / Math.sqrt(vals.length) };
}

function summarizeL1A(stage, meta) {
  if (!stage) return null;
  const archIds = stage.archetypes.map(a => a.id);
  const fusionNameMap = new Map(
    (meta?.fusions ?? []).map(f => [`${f.system}|${f.style}`, f])
  );

  const pairRows = [];
  const btInputs = [];
  const perTeam = {};
  for (const id of archIds) {
    perTeam[id] = {
      id,
      system: id.split('|')[0],
      style: id.split('|')[1],
      fusionName: fusionNameMap.get(id)?.name ?? id,
      matches: 0, wins: 0, draws: 0, losses: 0,
      gf: 0, ga: 0, xg: 0, xga: 0, shots: 0, possSum: 0, fitSum: 0,
      wingGoals: 0, setPenGoals: 0,
      atkMatches: 0, atkScoreSum: 0,
      defMatches: 0, defScoreSum: 0,
      skillTrigSum: 0,
    };
  }

  const directedScoreMap = new Map(); // `${a}__${b}` -> scorePct (0..100)

  for (const r of stage.results) {
    const aId = r.meta.aId;
    const bId = r.meta.bId;
    const c = combinePairAB(r.fwd, r.rev);

    if (aId !== bId) {
      btInputs.push({
        a: aId,
        b: bId,
        aScore: c.aWins + 0.5 * c.draws,
        bScore: c.bWins + 0.5 * c.draws,
        total: c.matches,
      });
      directedScoreMap.set(`${aId}__${bId}`, c.aScorePct);
      directedScoreMap.set(`${bId}__${aId}`, +(100 - c.aScorePct).toFixed(2));
    } else {
      directedScoreMap.set(`${aId}__${bId}`, 50);
    }

    pairRows.push({
      teamA: aId,
      fusionA: fusionNameMap.get(aId)?.name ?? aId,
      teamB: bId,
      fusionB: fusionNameMap.get(bId)?.name ?? bId,
      matches: c.matches,
      aWins: c.aWins,
      draws: c.draws,
      bWins: c.bWins,
      aWinPct: c.aWinPct,
      aScorePct: c.aScorePct,
      aPpg: c.aPpg,
      aGdPerM: c.aGdPerM,
      aXgDiffPerM: round(c.aXgPerM - c.aXgaPerM, 3),
      aPossPct: c.aPossPct,
      playerAtkScorePct: c.fwdAScorePct,
      aiDefScorePct: c.revAScorePct,
      nanCount: c.nanCount,
    });

    if (aId !== bId) {
      const ta = perTeam[aId];
      ta.matches += c.matches;
      ta.wins += c.aWins; ta.draws += c.draws; ta.losses += c.bWins;
      ta.gf += c.aGfPerM * c.matches; ta.ga += c.aGaPerM * c.matches;
      ta.xg += c.aXgPerM * c.matches; ta.xga += c.aXgaPerM * c.matches;
      ta.shots += c.aShotsPerM * c.matches;
      ta.possSum += c.aPossPct * c.matches;
      ta.fitSum += c.aFit90 * c.matches;
      ta.wingGoals += (r.fwd.homeWingGoals ?? 0) + (r.rev.awayWingGoals ?? 0);
      ta.setPenGoals += (r.fwd.homeSetPenGoals ?? 0) + (r.rev.awaySetPenGoals ?? 0);
      ta.atkMatches += c.fwdMatches;
      ta.atkScoreSum += ((r.fwd.homeWins ?? 0) + 0.5 * (r.fwd.draws ?? 0));
      ta.defMatches += c.revMatches;
      ta.defScoreSum += ((r.rev.awayWins ?? 0) + 0.5 * (r.rev.draws ?? 0));
      ta.skillTrigSum += (r.fwd.skillTriggers ?? 0);

      // Add B perspective symmetrically (B vs A)
      const cRev = combinePairAB(r.rev, r.fwd); // B home=r.rev.home, B away=r.fwd.away
      const tb = perTeam[bId];
      tb.matches += cRev.matches;
      tb.wins += cRev.aWins; tb.draws += cRev.draws; tb.losses += cRev.bWins;
      tb.gf += cRev.aGfPerM * cRev.matches; tb.ga += cRev.aGaPerM * cRev.matches;
      tb.xg += cRev.aXgPerM * cRev.matches; tb.xga += cRev.aXgaPerM * cRev.matches;
      tb.shots += cRev.aShotsPerM * cRev.matches;
      tb.possSum += cRev.aPossPct * cRev.matches;
      tb.fitSum += cRev.aFit90 * cRev.matches;
      tb.wingGoals += (r.rev.homeWingGoals ?? 0) + (r.fwd.awayWingGoals ?? 0);
      tb.setPenGoals += (r.rev.homeSetPenGoals ?? 0) + (r.fwd.awaySetPenGoals ?? 0);
      tb.atkMatches += cRev.fwdMatches;
      tb.atkScoreSum += ((r.rev.homeWins ?? 0) + 0.5 * (r.rev.draws ?? 0));
      tb.defMatches += cRev.revMatches;
      tb.defScoreSum += ((r.fwd.awayWins ?? 0) + 0.5 * (r.fwd.draws ?? 0));
      tb.skillTrigSum += (r.rev.skillTriggers ?? 0);
    }
  }

  const bt = fitBradleyTerry(archIds, btInputs);
  const leaderboard = Object.values(perTeam).map(t => {
    const m = Math.max(1, t.matches);
    const totalScorePct = +(((t.wins + 0.5 * t.draws) / m) * 100).toFixed(2);
    return {
      id: t.id,
      fusionName: t.fusionName,
      system: t.system,
      style: t.style,
      matches: t.matches,
      winPct: pct(t.wins, m),
      drawPct: pct(t.draws, m),
      scorePct: totalScorePct,
      ppg: round((t.wins * 3 + t.draws) / m, 3),
      gfPerM: round(t.gf / m, 2),
      gaPerM: round(t.ga / m, 2),
      gdPerM: round((t.gf - t.ga) / m, 3),
      xgDiffPerM: round((t.xg - t.xga) / m, 3),
      shotsPerM: round(t.shots / m, 1),
      possPct: round(t.possSum / m, 1),
      fit90: round(t.fitSum / m, 1),
      wingGoalPct: pct(t.wingGoals, Math.max(1, t.gf)),
      setPenGoalPct: pct(t.setPenGoals, Math.max(1, t.gf)),
      atkScorePct: pct(t.atkScoreSum, Math.max(1, t.atkMatches)),
      defScorePct: pct(t.defScoreSum, Math.max(1, t.defMatches)),
      skillTrigPerHomeM: round(t.skillTrigSum / Math.max(1, t.atkMatches), 2),
      elo: bt[t.id].elo,
      btProbVsAvg: bt[t.id].btProbVsAvg,
    };
  }).sort((a, b) => b.scorePct - a.scorePct);

  // Extremes: biggest non-mirror counter pairs
  const counterPairs = [];
  for (const p of pairRows) {
    if (p.teamA === p.teamB) continue;
    if (p.aScorePct >= 50) {
      counterPairs.push({ winner: p.teamA, winnerName: p.fusionA, loser: p.teamB, loserName: p.fusionB, scorePct: p.aScorePct, winPct: p.aWinPct, gdPerM: p.aGdPerM, matches: p.matches });
    } else {
      counterPairs.push({ winner: p.teamB, winnerName: p.fusionB, loser: p.teamA, loserName: p.fusionA, scorePct: +(100 - p.aScorePct).toFixed(2), winPct: pct(p.bWins, p.matches), gdPerM: +(-p.aGdPerM).toFixed(3), matches: p.matches });
    }
  }
  counterPairs.sort((a, b) => b.scorePct - a.scorePct);

  // Rock-paper-scissors 3-cycles (A beats B >= 54%, B beats C >= 54%, C beats A >= 54%)
  const cycles = [];
  for (let i = 0; i < archIds.length; i++) {
    for (let j = i + 1; j < archIds.length; j++) {
      for (let k = j + 1; k < archIds.length; k++) {
        const A = archIds[i], B = archIds[j], C = archIds[k];
        const ab = directedScoreMap.get(`${A}__${B}`) ?? 50;
        const bc = directedScoreMap.get(`${B}__${C}`) ?? 50;
        const ca = directedScoreMap.get(`${C}__${A}`) ?? 50;
        if (ab >= 53 && bc >= 53 && ca >= 53) {
          cycles.push({ cycle: [A, B, C], scores: [ab, bc, ca], minEdge: Math.min(ab, bc, ca) });
        }
        const ac = 100 - ca, cb = 100 - bc, ba = 100 - ab;
        if (ac >= 53 && cb >= 53 && ba >= 53) {
          cycles.push({ cycle: [A, C, B], scores: [ac, cb, ba], minEdge: Math.min(ac, cb, ba) });
        }
      }
    }
  }
  cycles.sort((a, b) => b.minEdge - a.minEdge);

  return {
    totalMatches: stage.results.reduce((s, r) => s + r.fwd.matches + r.rev.matches, 0),
    leaderboard,
    pairRows,
    topCounters: counterPairs.slice(0, 20),
    cyclesCount: cycles.length,
    topCycles: cycles.slice(0, 12),
  };
}

function summarizeL1B(stage, l1aSummary, meta) {
  if (!stage) return null;
  const fusionNameMap = new Map(
    (meta?.fusions ?? []).map(f => [`${f.system}|${f.style}`, f])
  );
  const progMap = new Map(); // `${devStage}|${aId}`
  const branchMap = new Map(); // `${aId}|${branch}`

  for (const r of stage.results) {
    if (r.meta.mode === 'progression') {
      const addProg = (id, c, homeTriggers, fwdMatches) => {
        const k = `${r.meta.devStage}|${id}`;
        if (!progMap.has(k)) progMap.set(k, { matches: 0, wins: 0, draws: 0, gf: 0, ga: 0, skillTrig: 0, homeM: 0 });
        const e = progMap.get(k);
        e.matches += c.matches;
        e.wins += c.aWins;
        e.draws += c.draws;
        e.gf += c.aGfPerM * c.matches;
        e.ga += c.aGaPerM * c.matches;
        e.skillTrig += homeTriggers;
        e.homeM += fwdMatches;
      };
      const cFwd = combinePairAB(r.fwd, r.rev);
      addProg(r.meta.aId, cFwd, r.fwd.skillTriggers ?? 0, cFwd.fwdMatches);
      if (r.meta.aId !== r.meta.bId) {
        const cRev = combinePairAB(r.rev, r.fwd);
        addProg(r.meta.bId, cRev, r.rev.skillTriggers ?? 0, cRev.fwdMatches);
      }
    } else if (r.meta.mode === 'branchAB') {
      const k = `${r.meta.aId}|${r.meta.branch}`;
      if (!branchMap.has(k)) branchMap.set(k, { matches: 0, wins: 0, draws: 0, gf: 0, ga: 0, xg: 0, xga: 0, skillTrig: 0 });
      const e = branchMap.get(k);
      const m = r.fwd.matches;
      e.matches += m;
      e.wins += r.fwd.homeWins;
      e.draws += r.fwd.draws;
      e.gf += r.fwd.homeGoals;
      e.ga += r.fwd.awayGoals;
      e.xg += r.fwd.homeXg;
      e.xga += r.fwd.awayXg;
      e.skillTrig += r.fwd.skillTriggers ?? 0;
    }
  }

  const l1aMap = new Map((l1aSummary?.leaderboard ?? []).map(x => [x.id, x]));
  const progression = stage.archetypes.map(a => {
    const getSt = (ds) => {
      const x = progMap.get(`${ds}|${a.id}`);
      if (!x || x.matches === 0) return { scorePct: 0, ppg: 0, matches: 0 };
      return {
        matches: x.matches,
        winPct: pct(x.wins, x.matches),
        scorePct: +(((x.wins + 0.5 * x.draws) / x.matches) * 100).toFixed(2),
        ppg: round((x.wins * 3 + x.draws) / x.matches, 3),
        gdPerM: round((x.gf - x.ga) / x.matches, 3),
        skillTrigPerM: round(x.skillTrig / Math.max(1, x.homeM), 2),
      };
    };
    const early = getSt('early');
    const mid = getSt('mid');
    const late = l1aMap.get(a.id);
    return {
      id: a.id,
      fusionName: fusionNameMap.get(a.id)?.name ?? a.id,
      earlyScorePct: early.scorePct,
      earlyPpg: early.ppg,
      midScorePct: mid.scorePct,
      midPpg: mid.ppg,
      lateScorePct: late?.scorePct ?? 0,
      latePpg: late?.ppg ?? 0,
      earlyMatches: early.matches,
      midMatches: mid.matches,
    };
  });

  const branches = stage.archetypes.map(a => {
    const fMeta = fusionNameMap.get(a.id);
    const getBr = (br) => {
      const x = branchMap.get(`${a.id}|${br}`);
      const m = Math.max(1, x?.matches ?? 0);
      return {
        matches: x?.matches ?? 0,
        winPct: pct(x?.wins ?? 0, m),
        scorePct: +((((x?.wins ?? 0) + 0.5 * (x?.draws ?? 0)) / m) * 100).toFixed(2),
        ppg: round(((x?.wins ?? 0) * 3 + (x?.draws ?? 0)) / m, 3),
        gdPerM: round(((x?.gf ?? 0) - (x?.ga ?? 0)) / m, 3),
        xgDiffPerM: round(((x?.xg ?? 0) - (x?.xga ?? 0)) / m, 3),
        skillTrigPerM: round((x?.skillTrig ?? 0) / m, 2),
      };
    };
    const brA = getBr('A');
    const brB = getBr('B');
    return {
      id: a.id,
      fusionName: fMeta?.name ?? a.id,
      system: a.system,
      style: a.style,
      branchALabel: fMeta?.branchA ?? 'A',
      branchBLabel: fMeta?.branchB ?? 'B',
      matchesA: brA.matches,
      aWinPct: brA.winPct,
      aScorePct: brA.scorePct,
      aPpg: brA.ppg,
      aGdPerM: brA.gdPerM,
      aSkillTrig: brA.skillTrigPerM,
      matchesB: brB.matches,
      bWinPct: brB.winPct,
      bScorePct: brB.scorePct,
      bPpg: brB.ppg,
      bGdPerM: brB.gdPerM,
      bSkillTrig: brB.skillTrigPerM,
      scoreGapAminusB: round(brA.scorePct - brB.scorePct, 2),
      ppgGapAminusB: round(brA.ppg - brB.ppg, 3),
    };
  }).sort((a, b) => Math.abs(b.scoreGapAminusB) - Math.abs(a.scoreGapAminusB));

  return { progression, branches };
}

function summarizeL2A(stage) {
  if (!stage) return null;
  const comboIds = stage.combos96.map(c => c.id);
  const perCombo = {};
  for (const c of stage.combos96) {
    perCombo[c.id] = {
      id: c.id,
      formation: c.formation,
      style: c.style,
      matches: 0, wins: 0, draws: 0, losses: 0,
      gf: 0, ga: 0, xg: 0, xga: 0, shots: 0, possSum: 0, fitSum: 0,
      wingGoals: 0, setPenGoals: 0,
    };
  }

  const btInputs = [];
  const rawPairs = [];

  for (const r of stage.results) {
    const aId = r.meta.aId;
    const bId = r.meta.bId;
    const c = combinePairAB(r.fwd, r.rev);
    rawPairs.push({ aId, bId, c });

    if (aId !== bId) {
      btInputs.push({
        a: aId,
        b: bId,
        aScore: c.aWins + 0.5 * c.draws,
        bScore: c.bWins + 0.5 * c.draws,
        total: c.matches,
      });

      const ta = perCombo[aId];
      ta.matches += c.matches;
      ta.wins += c.aWins; ta.draws += c.draws; ta.losses += c.bWins;
      ta.gf += c.aGfPerM * c.matches; ta.ga += c.aGaPerM * c.matches;
      ta.xg += c.aXgPerM * c.matches; ta.xga += c.aXgaPerM * c.matches;
      ta.shots += c.aShotsPerM * c.matches;
      ta.possSum += c.aPossPct * c.matches;
      ta.fitSum += c.aFit90 * c.matches;
      ta.wingGoals += (r.fwd.homeWingGoals ?? 0) + (r.rev.awayWingGoals ?? 0);
      ta.setPenGoals += (r.fwd.homeSetPenGoals ?? 0) + (r.rev.awaySetPenGoals ?? 0);

      const cRev = combinePairAB(r.rev, r.fwd);
      const tb = perCombo[bId];
      tb.matches += cRev.matches;
      tb.wins += cRev.aWins; tb.draws += cRev.draws; tb.losses += cRev.bWins;
      tb.gf += cRev.aGfPerM * cRev.matches; tb.ga += cRev.aGaPerM * cRev.matches;
      tb.xg += cRev.aXgPerM * cRev.matches; tb.xga += cRev.aXgaPerM * cRev.matches;
      tb.shots += cRev.aShotsPerM * cRev.matches;
      tb.possSum += cRev.aPossPct * cRev.matches;
      tb.fitSum += cRev.aFit90 * cRev.matches;
      tb.wingGoals += (r.rev.homeWingGoals ?? 0) + (r.fwd.awayWingGoals ?? 0);
      tb.setPenGoals += (r.rev.homeSetPenGoals ?? 0) + (r.fwd.awaySetPenGoals ?? 0);
    }
  }

  const bt = fitBradleyTerry(comboIds, btInputs);

  // Two-way ANOVA on combo scorePct (Formation x Style)
  const combos = Object.values(perCombo).map(t => {
    const m = Math.max(1, t.matches);
    const scorePct = +(((t.wins + 0.5 * t.draws) / m) * 100).toFixed(2);
    return {
      id: t.id,
      formation: t.formation,
      style: t.style,
      matches: t.matches,
      winPct: pct(t.wins, m),
      drawPct: pct(t.draws, m),
      scorePct,
      ppg: round((t.wins * 3 + t.draws) / m, 3),
      gfPerM: round(t.gf / m, 2),
      gaPerM: round(t.ga / m, 2),
      gdPerM: round((t.gf - t.ga) / m, 3),
      xgDiffPerM: round((t.xg - t.xga) / m, 3),
      shotsPerM: round(t.shots / m, 1),
      possPct: round(t.possSum / m, 1),
      fit90: round(t.fitSum / m, 1),
      wingGoalPct: pct(t.wingGoals, Math.max(1, t.gf)),
      setPenGoalPct: pct(t.setPenGoals, Math.max(1, t.gf)),
      elo: bt[t.id].elo,
      btProbVsAvg: bt[t.id].btProbVsAvg,
    };
  });

  const grandMean = combos.reduce((s, c) => s + c.scorePct, 0) / combos.length;
  const formGroups = new Map();
  const styleGroups = new Map();
  for (const c of combos) {
    if (!formGroups.has(c.formation)) formGroups.set(c.formation, []);
    formGroups.get(c.formation).push(c);
    if (!styleGroups.has(c.style)) styleGroups.set(c.style, []);
    styleGroups.get(c.style).push(c);
  }

  const formEffects = Array.from(formGroups.entries()).map(([formation, arr]) => {
    const scoreMean = arr.reduce((s, x) => s + x.scorePct, 0) / arr.length;
    const ppgMean = arr.reduce((s, x) => s + x.ppg, 0) / arr.length;
    const gdMean = arr.reduce((s, x) => s + x.gdPerM, 0) / arr.length;
    const eloMean = arr.reduce((s, x) => s + x.elo, 0) / arr.length;
    return {
      formation,
      matches: arr.reduce((s, x) => s + x.matches, 0),
      scorePct: round(scoreMean, 2),
      mainEffect: round(scoreMean - grandMean, 2),
      ppg: round(ppgMean, 3),
      gdPerM: round(gdMean, 3),
      elo: round(eloMean, 1),
    };
  }).sort((a, b) => b.scorePct - a.scorePct);

  const styleEffects = Array.from(styleGroups.entries()).map(([style, arr]) => {
    const scoreMean = arr.reduce((s, x) => s + x.scorePct, 0) / arr.length;
    const ppgMean = arr.reduce((s, x) => s + x.ppg, 0) / arr.length;
    const gdMean = arr.reduce((s, x) => s + x.gdPerM, 0) / arr.length;
    const fitMean = arr.reduce((s, x) => s + x.fit90, 0) / arr.length;
    const possMean = arr.reduce((s, x) => s + x.possPct, 0) / arr.length;
    const eloMean = arr.reduce((s, x) => s + x.elo, 0) / arr.length;
    return {
      style,
      matches: arr.reduce((s, x) => s + x.matches, 0),
      scorePct: round(scoreMean, 2),
      mainEffect: round(scoreMean - grandMean, 2),
      ppg: round(ppgMean, 3),
      gdPerM: round(gdMean, 3),
      fit90: round(fitMean, 1),
      possPct: round(possMean, 1),
      elo: round(eloMean, 1),
    };
  }).sort((a, b) => b.scorePct - a.scorePct);

  const formEffMap = new Map(formEffects.map(f => [f.formation, f.mainEffect]));
  const styleEffMap = new Map(styleEffects.map(s => [s.style, s.mainEffect]));

  for (const c of combos) {
    const expected = grandMean + (formEffMap.get(c.formation) ?? 0) + (styleEffMap.get(c.style) ?? 0);
    c.anovaExpectedPct = round(expected, 2);
    c.interactionEffect = round(c.scorePct - expected, 2);
  }
  combos.sort((a, b) => b.scorePct - a.scorePct);

  // Pairwise CSV rows with Bradley-Terry prior + Empirical Bayes shrinkage (prior weight k0 = 12 pseudo-games)
  const k0 = 12;
  const pairCsvRows = rawPairs.map(({ aId, bId, c }) => {
    const ga = bt[aId].gamma;
    const gb = bt[bId].gamma;
    const btPredPct = +((ga / (ga + gb)) * 100).toFixed(2);
    const empScore = c.aWins + 0.5 * c.draws;
    const ebScorePct = +(((empScore + k0 * (btPredPct / 100)) / Math.max(1, c.matches + k0)) * 100).toFixed(2);
    return {
      teamA: aId,
      teamB: bId,
      matches: c.matches,
      aWins: c.aWins,
      draws: c.draws,
      bWins: c.bWins,
      rawScorePct: c.aScorePct,
      btPredPct,
      ebSmoothedScorePct: ebScorePct,
      aPpg: c.aPpg,
      aGdPerM: c.aGdPerM,
      aXgDiffPerM: round(c.aXgPerM - c.aXgaPerM, 3),
    };
  });

  const interactionsSorted = [...combos].sort((a, b) => Math.abs(b.interactionEffect) - Math.abs(a.interactionEffect));

  return {
    totalMatches: stage.results.reduce((s, r) => s + r.fwd.matches + r.rev.matches, 0),
    grandMean: round(grandMean, 2),
    combos,
    formEffects,
    styleEffects,
    topCombos: combos.slice(0, 15),
    bottomCombos: combos.slice(-15).reverse(),
    topInteractions: interactionsSorted.slice(0, 16),
    pairCsvRows,
  };
}

function summarizeL2B(stage) {
  if (!stage) return null;
  const gapMap = new Map();
  const underdogMap = new Map();
  const favoriteMap = new Map();

  const accum = (map, key, fwd, rev) => {
    if (!map.has(key)) map.set(key, { matches: 0, wins: 0, draws: 0, losses: 0, gf: 0, ga: 0 });
    const e = map.get(key);
    const c = combinePairAB(fwd, rev);
    e.matches += c.matches;
    e.wins += c.aWins;
    e.draws += c.draws;
    e.losses += c.bWins;
    e.gf += c.aGfPerM * c.matches;
    e.ga += c.aGaPerM * c.matches;
  };

  for (const r of stage.results) {
    if (r.meta.mode === 'style_gap6') {
      accum(gapMap, `${r.meta.strongStyle}|${r.meta.weakStyle}`, r.fwd, r.rev);
    } else if (r.meta.mode === 'underdog_66v72') {
      accum(underdogMap, r.meta.aId, r.fwd, r.rev);
    } else if (r.meta.mode === 'favorite_78v72') {
      accum(favoriteMap, r.meta.aId, r.fwd, r.rev);
    }
  }

  const styleGap6 = Array.from(gapMap.entries()).map(([k, v]) => {
    const [strongStyle, weakStyle] = k.split('|');
    const m = Math.max(1, v.matches);
    return {
      strongStyle,
      weakStyle,
      matches: v.matches,
      strongWinPct: pct(v.wins, m),
      drawPct: pct(v.draws, m),
      weakUpsetWinPct: pct(v.losses, m),
      strongScorePct: +(((v.wins + 0.5 * v.draws) / m) * 100).toFixed(2),
      gdPerM: round((v.gf - v.ga) / m, 3),
    };
  });

  const underdogRanking = Array.from(underdogMap.entries()).map(([id, v]) => {
    const m = Math.max(1, v.matches);
    return {
      id,
      matches: v.matches,
      upsetWinPct: pct(v.wins, m),
      nonLossPct: pct(v.wins + v.draws, m),
      scorePct: +(((v.wins + 0.5 * v.draws) / m) * 100).toFixed(2),
      ppg: round((v.wins * 3 + v.draws) / m, 3),
      gdPerM: round((v.gf - v.ga) / m, 3),
    };
  }).sort((a, b) => b.scorePct - a.scorePct);

  const favoriteRanking = Array.from(favoriteMap.entries()).map(([id, v]) => {
    const m = Math.max(1, v.matches);
    return {
      id,
      matches: v.matches,
      favWinPct: pct(v.wins, m),
      upsetLossPct: pct(v.losses, m),
      scorePct: +(((v.wins + 0.5 * v.draws) / m) * 100).toFixed(2),
      ppg: round((v.wins * 3 + v.draws) / m, 3),
      gdPerM: round((v.gf - v.ga) / m, 3),
    };
  }).sort((a, b) => b.scorePct - a.scorePct);

  return { styleGap6, underdogRanking, favoriteRanking };
}

function summarizeL3(stage) {
  if (!stage) return null;
  const rows = stage.results.map(r => {
    const s = r.stats;
    const m = Math.max(1, s.matches);
    return {
      factorGroup: r.factorGroup,
      factorId: r.factorId,
      factorLabel: r.factorLabel,
      matches: s.matches,
      winPct: pct(s.homeWins, m),
      drawPct: pct(s.draws, m),
      scorePct: +(((s.homeWins + 0.5 * s.draws) / m) * 100).toFixed(2),
      ppg: round((s.homeWins * 3 + s.draws) / m, 3),
      gfPerM: round(s.homeGoals / m, 3),
      gaPerM: round(s.awayGoals / m, 3),
      gdPerM: round((s.homeGoals - s.awayGoals) / m, 3),
      xgDiffPerM: round((s.homeXg - s.awayXg) / m, 3),
      possPct: round(s.homePossSum / m, 1),
      fit90: round(s.homeFit90Sum / m, 1),
      wingGoalPct: pct(s.homeWingGoals, Math.max(1, s.homeGoals)),
      setPenGoalPct: pct(s.homeSetPenGoals, Math.max(1, s.homeGoals)),
      skillTrigPerM: round(s.skillTriggers / m, 2),
      nanCount: s.nanCount,
    };
  });

  const ctrl = rows.find(r => r.factorGroup === 'baseline' && r.factorId === 'control');
  const ctrlMap = new Map();
  // Pair style-specific baselines for seal / subtree
  for (const r of rows) {
    if (r.factorGroup === 'seal' && r.factorId.endsWith('_off')) {
      ctrlMap.set(`seal|${r.factorId.replace('_off', '')}`, r);
    }
    if (r.factorGroup === 'subtree' && r.factorId.endsWith('_def')) {
      ctrlMap.set(`subtree|${r.factorId.replace('_def', '')}`, r);
    }
  }

  for (const r of rows) {
    let ref = ctrl;
    if (r.factorGroup === 'seal') {
      const st = r.factorId.replace(/_(on|off)$/, '');
      ref = ctrlMap.get(`seal|${st}`) ?? ctrl;
    } else if (r.factorGroup === 'subtree') {
      const st = r.factorId.replace(/_(atk|def)$/, '');
      ref = ctrlMap.get(`subtree|${st}`) ?? ctrl;
    }
    r.deltaScorePct = ref ? round(r.scorePct - ref.scorePct, 2) : 0;
    r.deltaWinPct = ref ? round(r.winPct - ref.winPct, 2) : 0;
    r.deltaPpg = ref ? round(r.ppg - ref.ppg, 3) : 0;
    r.deltaGdPerM = ref ? round(r.gdPerM - ref.gdPerM, 3) : 0;
    r.deltaXgDiffPerM = ref ? round(r.xgDiffPerM - ref.xgDiffPerM, 3) : 0;
  }

  return {
    control: ctrl,
    rows,
    relics: rows.filter(r => r.factorGroup === 'relic'),
    enchants: rows.filter(r => r.factorGroup === 'enchant').sort((a, b) => b.deltaScorePct - a.deltaScorePct),
    rogueEpics: rows.filter(r => r.factorGroup === 'rogue_epic').sort((a, b) => b.deltaScorePct - a.deltaScorePct),
    seals: rows.filter(r => r.factorGroup === 'seal' && r.factorId.endsWith('_on')).sort((a, b) => b.deltaScorePct - a.deltaScorePct),
    subtrees: rows.filter(r => r.factorGroup === 'subtree' && r.factorId.endsWith('_atk')),
  };
}

function summarizeL4(stage) {
  if (!stage) return null;
  // L4A dealAudit summary by tier & cadence
  const dealRows = [];
  for (const [k, v] of Object.entries(stage.dealAudit ?? {})) {
    const totalCards = (v.rarityCounts.common ?? 0) + (v.rarityCounts.rare ?? 0) + (v.rarityCounts.epic ?? 0);
    dealRows.push({
      key: k,
      deals: v.deals,
      commonPct: pct(v.rarityCounts.common ?? 0, totalCards),
      rarePct: pct(v.rarityCounts.rare ?? 0, totalCards),
      epicPct: pct(v.rarityCounts.epic ?? 0, totalCards),
      sameRarityDealPct: pct(v.sameRarityDeals, v.deals),
      twoROneEDealPct: pct(v.twoROneEDeals, v.deals),
      uniquePillarPct: pct(v.uniquePillarDeals, v.deals),
      pillars: v.pillarCounts,
      categories: v.categoryCounts,
      rogueKinds: v.rogueKindCounts,
    });
  }

  // L4B season results grouped by (tier, policy)
  const groups = new Map();
  for (const s of stage.seasonResults ?? []) {
    const k = `${s.tier}|${s.policy}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(s);
  }

  const seasonSummary = [];
  for (const [k, list] of groups.entries()) {
    const [tierStr, policy] = k.split('|');
    const n = list.length;
    const ppgStat = meanAndSe(list.map(x => x.ppg));
    const rankStat = meanAndSe(list.map(x => x.rank));
    const fundsStat = meanAndSe(list.map(x => x.endFunds));
    const caStat = meanAndSe(list.map(x => x.endAvgCA));
    const metaStat = meanAndSe(list.map(x => x.endMetaPoints));
    const fitStat = meanAndSe(list.map(x => x.endAvgFit));
    const gdStat = meanAndSe(list.map(x => x.gd));

    const sumField = (fn) => list.reduce((a, x) => a + fn(x), 0);
    const gambles = sumField(x => x.gamblePicked);
    const jackpots = sumField(x => x.gambleJackpot);
    const backfires = sumField(x => x.gambleBackfire);

    seasonSummary.push({
      tier: Number(tierStr),
      policy,
      seasons: n,
      avgRounds: round(sumField(x => x.roundsPlayed) / n, 1),
      avgPpg: round(ppgStat.mean, 3),
      sePpg: round(ppgStat.se, 3),
      avgRank: round(rankStat.mean, 2),
      promoPct: pct(sumField(x => (x.promoted ? 1 : 0)), n),
      champPct: pct(sumField(x => (x.champion ? 1 : 0)), n),
      relegPct: pct(sumField(x => (x.relegated ? 1 : 0)), n),
      avgGd: round(gdStat.mean, 1),
      avgEndFunds: round(fundsStat.mean, 1),
      avgEndMeta: round(metaStat.mean, 1),
      avgEndCA: round(caStat.mean, 2),
      avgEndFit: round(fitStat.mean, 1),
      avgInjured: round(sumField(x => x.endInjuredCnt) / n, 2),
      avgRelics: round(sumField(x => x.relicCount) / n, 2),
      avgRelicLv: round(sumField(x => x.relicAvgLv) / n, 2),
      avgEnchants: round(sumField(x => x.enchantsCount) / n, 2),
      avgPerks: round(sumField(x => x.perksCount) / n, 2),
      avgPillar1Picks: round(sumField(x => x.picksPillar1) / n, 1),
      avgPillar2Picks: round(sumField(x => x.picksPillar2) / n, 1),
      avgPillar3Picks: round(sumField(x => x.picksPillar3) / n, 1),
      avgMemoryPicked: round(sumField(x => x.memoryPicked) / n, 1),
      avgContractPicked: round(sumField(x => x.contractPicked) / n, 1),
      avgGamblePicked: round(gambles / n, 1),
      gambleJackpotPct: pct(jackpots, gambles),
      gambleBackfirePct: pct(backfires, gambles),
      nanCount: sumField(x => x.nanCount),
    });
  }
  seasonSummary.sort((a, b) => a.tier - b.tier || b.avgPpg - a.avgPpg);

  return { dealRows, seasonSummary };
}

function main() {
  const { dir } = parseArgs(process.argv.slice(2));
  const meta = readJsonIfExists(path.join(dir, 'catalog_meta.json'));
  const stL1A = readJsonIfExists(path.join(dir, 'stage_L1A.json'));
  const stL1B = readJsonIfExists(path.join(dir, 'stage_L1B.json'));
  const stL2A = readJsonIfExists(path.join(dir, 'stage_L2A.json'));
  const stL2B = readJsonIfExists(path.join(dir, 'stage_L2B.json'));
  const stL3 = readJsonIfExists(path.join(dir, 'stage_L3.json'));
  const stL4 = readJsonIfExists(path.join(dir, 'stage_L4.json'));

  const l1a = summarizeL1A(stL1A, meta);
  const l1b = summarizeL1B(stL1B, l1a, meta);
  const l2a = summarizeL2A(stL2A);
  const l2b = summarizeL2B(stL2B);
  const l3 = summarizeL3(stL3);
  const l4 = summarizeL4(stL4);

  if (l1a) {
    writeCsv(
      path.join(dir, 'matrix_18x18_fusion.csv'),
      ['teamA', 'fusionA', 'teamB', 'fusionB', 'matches', 'aWins', 'draws', 'bWins', 'aWinPct', 'aScorePct', 'aPpg', 'aGdPerM', 'aXgDiffPerM', 'aPossPct', 'playerAtkScorePct', 'aiDefScorePct', 'nanCount'],
      l1a.pairRows
    );
  }
  if (l1b) {
    writeCsv(
      path.join(dir, 'branch_36_ab_compare.csv'),
      ['id', 'fusionName', 'system', 'style', 'branchALabel', 'branchBLabel', 'matchesA', 'aWinPct', 'aScorePct', 'aPpg', 'aGdPerM', 'aSkillTrig', 'matchesB', 'bWinPct', 'bScorePct', 'bPpg', 'bGdPerM', 'bSkillTrig', 'scoreGapAminusB', 'ppgGapAminusB'],
      l1b.branches
    );
  }
  if (l2a) {
    writeCsv(
      path.join(dir, 'matrix_96x96_form_style.csv'),
      ['teamA', 'teamB', 'matches', 'aWins', 'draws', 'bWins', 'rawScorePct', 'btPredPct', 'ebSmoothedScorePct', 'aPpg', 'aGdPerM', 'aXgDiffPerM'],
      l2a.pairCsvRows
    );
  }
  if (l3) {
    writeCsv(
      path.join(dir, 'ablation_v6_factors.csv'),
      ['factorGroup', 'factorId', 'factorLabel', 'matches', 'winPct', 'drawPct', 'scorePct', 'ppg', 'gfPerM', 'gaPerM', 'gdPerM', 'xgDiffPerM', 'possPct', 'fit90', 'wingGoalPct', 'setPenGoalPct', 'skillTrigPerM', 'deltaScorePct', 'deltaWinPct', 'deltaPpg', 'deltaGdPerM', 'deltaXgDiffPerM', 'nanCount'],
      l3.rows
    );
  }
  if (l4) {
    writeCsv(
      path.join(dir, 'season_3choose1_summary.csv'),
      ['tier', 'policy', 'seasons', 'avgRounds', 'avgPpg', 'sePpg', 'avgRank', 'promoPct', 'champPct', 'relegPct', 'avgGd', 'avgEndFunds', 'avgEndMeta', 'avgEndCA', 'avgEndFit', 'avgInjured', 'avgRelics', 'avgRelicLv', 'avgEnchants', 'avgPerks', 'avgPillar1Picks', 'avgPillar2Picks', 'avgPillar3Picks', 'avgMemoryPicked', 'avgContractPicked', 'avgGamblePicked', 'gambleJackpotPct', 'gambleBackfirePct', 'nanCount'],
      l4.seasonSummary
    );
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    quick: !!(stL1A?.quick || stL2A?.quick || stL4?.quick),
    l1a: l1a ? {
      totalMatches: l1a.totalMatches,
      leaderboard: l1a.leaderboard,
      topCounters: l1a.topCounters,
      cyclesCount: l1a.cyclesCount,
      topCycles: l1a.topCycles,
    } : null,
    l1b,
    l2a: l2a ? {
      totalMatches: l2a.totalMatches,
      grandMean: l2a.grandMean,
      formEffects: l2a.formEffects,
      styleEffects: l2a.styleEffects,
      topCombos: l2a.topCombos,
      bottomCombos: l2a.bottomCombos,
      topInteractions: l2a.topInteractions,
      allCombos: l2a.combos,
    } : null,
    l2b,
    l3,
    l4,
  };

  fs.writeFileSync(path.join(dir, 'analysis_summary.json'), JSON.stringify(summary, null, 2));
  console.log(`Analysis complete! Wrote CSVs and analysis_summary.json to ${path.relative(ROOT, dir)}`);
  if (l1a) console.log(`  L1A matches: ${l1a.totalMatches}, top=${l1a.leaderboard[0].id}(${l1a.leaderboard[0].scorePct}%), bot=${l1a.leaderboard.at(-1).id}(${l1a.leaderboard.at(-1).scorePct}%)`);
  if (l2a) console.log(`  L2A matches: ${l2a.totalMatches}, topCombo=${l2a.topCombos[0].id}(${l2a.topCombos[0].scorePct}%), botCombo=${l2a.bottomCombos[0].id}(${l2a.bottomCombos[0].scorePct}%)`);
  if (l3) console.log(`  L3 configs: ${l3.rows.length}, baseline=${l3.control?.scorePct}%`);
  if (l4) console.log(`  L4 seasons: ${l4.seasonSummary.reduce((s, x) => s + x.seasons, 0)}, nan=${l4.seasonSummary.reduce((s, x) => s + x.nanCount, 0)}`);
}

main();
