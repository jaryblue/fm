import { TRAIT_ID } from '../../engine/src/traitIds';
import { FormationName, TacticalStyle } from '../../engine/src/types';
import { t } from './i18n';
import { getClubDisplayName } from './regions';
import {
  generateRoundRobinFixtures,
  getLeagueTierInfo,
  getTierRegularRounds,
  getTierTeamCount,
  TOTAL_TIERS,
} from './LeagueScheduler';
import {
  calcTransferValue,
  CHEN_XIAOYU_ID,
  computeClubEcoTag,
  computeWeightedCA,
  createChenXiaoyuPlayer,
  DAWN_CLUB_ID,
  generateCompactAISquad,
  generateDraftPlayer,
  generateTierPyramid,
  stripRedundantAIPlayerFields,
} from './PlayerPool';
import {
  BIO_EVENT,
  BIO_VAL_TAG,
  recordBioEvent,
  recordBioSeasonLog,
  recordBioValuePoint,
} from './PlayerBiography';
import {
  ClubDirectoryEntry,
  DraftPlayer,
  LeagueSaveState,
  StandingRow,
  WorldTierFixture,
  WorldTierSeasonState,
} from './types';

const WORLD_AI_FORMATIONS: FormationName[] = [
  '4-3-3', '4-2-3-1', '4-4-2', '4-1-2-1-2', '3-5-2', '3-4-2-1', '5-4-1', '5-3-2',
];
const WORLD_AI_STYLES: TacticalStyle[] = [
  'balanced', 'tiki_taka', 'gegenpress', 'counter', 'wing_play',
];

function emptySeasonStats(): DraftPlayer['seasonStats'] {
  return {
    appearances: 0,
    goals: 0,
    assists: 0,
    cleanSheets: 0,
    yellowCards: 0,
    redCards: 0,
    ratingSum: 0,
    ratingMatches: 0,
  };
}

function getClubMatchPower(entry: ClubDirectoryEntry): number {
  const sq = entry.squad;
  if (!sq || sq.length === 0) return entry.baseStrength;
  const top11 = [...sq].sort((a, b) => b.ca - a.ca).slice(0, 11);
  return top11.reduce((s, p) => s + p.ca, 0) / Math.max(1, top11.length);
}

function computeWorldStandings(
  entries: ClubDirectoryEntry[],
  fixtures: WorldTierFixture[],
  userClubId: string
): StandingRow[] {
  const map = new Map<string, StandingRow>();
  for (const e of entries) {
    map.set(e.id, {
      clubId: e.id,
      clubName: getClubDisplayName(e),
      isUser: e.id === userClubId,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      points: 0,
      form: [],
    });
  }

  const playedList = fixtures
    .filter(f => f.played)
    .sort((a, b) => a.round - b.round);

  for (const f of playedList) {
    const h = map.get(f.homeClubId);
    const a = map.get(f.awayClubId);
    if (!h || !a) continue;
    const hg = f.homeGoals ?? 0;
    const ag = f.awayGoals ?? 0;
    h.played++;
    a.played++;
    h.gf += hg;
    h.ga += ag;
    a.gf += ag;
    a.ga += hg;
    if (hg > ag) {
      h.won++;
      h.points += 3;
      h.form.push('W');
      a.lost++;
      a.form.push('L');
    } else if (hg < ag) {
      a.won++;
      a.points += 3;
      a.form.push('W');
      h.lost++;
      h.form.push('L');
    } else {
      h.drawn++;
      a.drawn++;
      h.points += 1;
      a.points += 1;
      h.form.push('D');
      a.form.push('D');
    }
  }

  const rows = Array.from(map.values());
  for (const r of rows) {
    r.gd = r.gf - r.ga;
    if (r.form.length > 5) r.form = r.form.slice(-5);
  }
  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.clubName.localeCompare(b.clubName);
  });
  return rows;
}

/**
 * 确保全 7 级（106 队）持久化数据结构完整（兼容旧存档迁移）
 */
export function ensureWorldPyramidIntegrity(state: LeagueSaveState): void {
  if (!state.leaguePyramid) {
    state.leaguePyramid = generateTierPyramid(state.userClubId || 'club_star');
  }
  const pyr = state.leaguePyramid;

  // 若旧存档 T1 中尚未安置曙光竞技且玩家队不是 club_dawn，则在 T1 替换最后一支非 FICTIONAL_CLUBS 球队
  let hasDawn = false;
  for (let t = 1; t <= TOTAL_TIERS; t++) {
    if ((pyr[t] ?? []).some(e => e.id === DAWN_CLUB_ID)) {
      hasDawn = true;
      break;
    }
  }
  if (!hasDawn && state.userClubId !== DAWN_CLUB_ID && pyr[1] && pyr[1].length > 0) {
    const t1 = pyr[1];
    const replaceIdx = t1.findIndex(e => e.id.startsWith('club_t1_'));
    const idx = replaceIdx >= 0 ? replaceIdx : t1.length - 1;
    const baseStr = getLeagueTierInfo(1).baseCA + 3;
    const squad = generateCompactAISquad(baseStr);
    const stIdx = squad.findIndex(p => p.role === 'ST');
    const xiaoyu = createChenXiaoyuPlayer();
    if (stIdx >= 0) squad[stIdx] = xiaoyu;
    else squad[squad.length - 1] = xiaoyu;
    const dawnName = t('world.dawn_name');
    t1[idx] = {
      id: DAWN_CLUB_ID,
      name: state.clubs?.some(c => c.name === dawnName || c.name === '\u66d9\u5149\u7ade\u6280') ? t('world.dawn_name_new') : dawnName,
      shortName: t('world.dawn_short'),
      primaryColor: '#B91C1C',
      secondaryColor: '#F59E0B',
      awayPrimaryColor: '#F8FAFC',
      awaySecondaryColor: '#B91C1C',
      baseStrength: baseStr,
      tier: 1,
      squad,
      formation: '4-2-3-1',
      style: 'tiki_taka',
      ecoTag: computeClubEcoTag(squad, 'tiki_taka'),
      lastSeasonTier: 1,
      clubHistory: [],
    };
  }

  for (let t = 1; t <= TOTAL_TIERS; t++) {
    const entries = pyr[t] ?? [];
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      e.tier = t;
      e.clubHistory ??= [];
      if (e.lastSeasonTier === undefined) e.lastSeasonTier = t;
      if (e.id === state.userClubId) continue;

      if (!e.formation) e.formation = WORLD_AI_FORMATIONS[(i + t) % WORLD_AI_FORMATIONS.length];
      if (!e.style) e.style = WORLD_AI_STYLES[(i + t) % WORLD_AI_STYLES.length];
      if (!e.squad || e.squad.length === 0) {
        e.squad = generateCompactAISquad(e.baseStrength);
        if (e.id === DAWN_CLUB_ID && !e.squad.some(p => p.id === CHEN_XIAOYU_ID)) {
          const stIdx = e.squad.findIndex(p => p.role === 'ST');
          const xiaoyu = createChenXiaoyuPlayer();
          if (stIdx >= 0) e.squad[stIdx] = xiaoyu;
          else e.squad[e.squad.length - 1] = xiaoyu;
        }
      } else {
        for (const p of e.squad) {
          stripRedundantAIPlayerFields(p);
          if (!p.seasonStats) p.seasonStats = emptySeasonStats();
        }
      }
      if (!e.ecoTag) e.ecoTag = computeClubEcoTag(e.squad, e.style);
    }
  }

  if (state.phase !== 'SEASON_END') {
    ensureWorldTierSeasons(state);
  }
}

/**
 * 为非玩家所属的其余 6 个级别初始化轻量赛季赛程与积分榜
 */
export function ensureWorldTierSeasons(state: LeagueSaveState): void {
  const curTier = state.currentTier ?? 7;
  state.worldTierSeasons ??= {};
  const pyr = state.leaguePyramid ?? {};

  for (let t = 1; t <= TOTAL_TIERS; t++) {
    if (t === curTier) {
      delete state.worldTierSeasons[t];
      continue;
    }
    const existing = state.worldTierSeasons[t];
    const entries = pyr[t] ?? [];
    if (existing && existing.standings.length === entries.length) continue;

    for (const e of entries) {
      if (e.id === state.userClubId) continue;
      for (const p of e.squad ?? []) {
        p.seasonStats = emptySeasonStats();
        p.fitness = 100;
        p.suspendedRounds = 0;
      }
    }

    const rawFixtures = entries.length >= 2 && entries.length % 2 === 0
      ? generateRoundRobinFixtures(entries.map(e => e.id), true)
      : [];
    const fixtures: WorldTierFixture[] = rawFixtures.map(f => ({
      round: f.round,
      homeClubId: f.homeClubId,
      awayClubId: f.awayClubId,
      played: false,
    }));

    state.worldTierSeasons[t] = {
      tier: t,
      standings: computeWorldStandings(entries, fixtures, state.userClubId),
      fixtures,
      currentRound: 1,
      finished: fixtures.length === 0,
    };
  }
}

function samplePoissonGoals(lambda: number): number {
  const clamped = Math.max(0.25, Math.min(3.6, lambda));
  const L = Math.exp(-clamped);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= Math.random();
  } while (p > L && k < 7);
  return Math.max(0, k - 1);
}

function pickWeightedPlayer(pool: DraftPlayer[], weightFn: (p: DraftPlayer) => number): DraftPlayer | null {
  if (pool.length === 0) return null;
  let total = 0;
  const weights = pool.map(p => {
    const w = Math.max(0.1, weightFn(p));
    total += w;
    return w;
  });
  let r = Math.random() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[0];
}

function goalWeight(p: DraftPlayer): number {
  const base = Math.max(1, p.ca - 25);
  const roleMul =
    p.role === 'ST' ? 6.5 :
    p.role === 'LW' || p.role === 'RW' || p.role === 'CAM' ? 3.8 :
    p.role === 'CM' || p.role === 'LM' || p.role === 'RM' ? 1.8 :
    p.role === 'CDM' || p.role === 'LB' || p.role === 'RB' ? 0.7 :
    p.role === 'CB' ? 0.45 : 0.02;
  const starMul = p.id === CHEN_XIAOYU_ID ? 1.35 : 1.0;
  return base * roleMul * starMul;
}

function assistWeight(p: DraftPlayer): number {
  const base = Math.max(1, p.ca - 25);
  const roleMul =
    p.role === 'CAM' || p.role === 'CM' ? 4.8 :
    p.role === 'LW' || p.role === 'RW' || p.role === 'LM' || p.role === 'RM' ? 4.2 :
    p.role === 'LB' || p.role === 'RB' || p.role === 'LWB' || p.role === 'RWB' ? 2.6 :
    p.role === 'ST' ? 2.2 :
    p.role === 'CDM' ? 1.6 : 0.25;
  return base * roleMul;
}

function simulateSingleWorldMatch(
  fx: WorldTierFixture,
  home: ClubDirectoryEntry,
  away: ClubDirectoryEntry
): void {
  const homePow = getClubMatchPower(home) + 1.5;
  const awayPow = getClubMatchPower(away);
  const diff = Math.max(-14, Math.min(14, homePow - awayPow));
  const homeLambda = Math.max(0.4, 1.38 + diff * 0.09);
  const awayLambda = Math.max(0.35, 1.18 - diff * 0.08);
  const hg = samplePoissonGoals(homeLambda);
  const ag = samplePoissonGoals(awayLambda);

  fx.played = true;
  fx.homeGoals = hg;
  fx.awayGoals = ag;
  fx.goalScorerIds = [];
  fx.assistPlayerIds = [];

  const updateSquadStats = (entry: ClubDirectoryEntry, goalsScored: number, goalsConceded: number) => {
    const sq = entry.squad ?? [];
    if (sq.length === 0) return;
    const sorted = [...sq].sort((a, b) => b.ca - a.ca);
    const gk = sorted.find(p => p.role === 'GK');
    const outfield = sorted.filter(p => p.id !== gk?.id);
    const active = [
      ...(gk ? [gk] : []),
      ...outfield.slice(0, 13),
    ];

    const matchGoals = new Map<string, number>();
    const matchAssists = new Map<string, number>();

    for (let g = 0; g < goalsScored; g++) {
      const scorer = pickWeightedPlayer(outfield.slice(0, 12), goalWeight);
      if (scorer) {
        fx.goalScorerIds!.push(scorer.id);
        matchGoals.set(scorer.id, (matchGoals.get(scorer.id) ?? 0) + 1);
        if (Math.random() < 0.72) {
          const assister = pickWeightedPlayer(
            outfield.slice(0, 12).filter(p => p.id !== scorer.id),
            assistWeight
          );
          if (assister) {
            fx.assistPlayerIds!.push(assister.id);
            matchAssists.set(assister.id, (matchAssists.get(assister.id) ?? 0) + 1);
          }
        }
      }
    }

    const won = goalsScored > goalsConceded;
    const drew = goalsScored === goalsConceded;
    for (const p of active) {
      p.seasonStats ??= emptySeasonStats();
      p.seasonStats.appearances += 1;
      const pg = matchGoals.get(p.id) ?? 0;
      const pa = matchAssists.get(p.id) ?? 0;
      p.seasonStats.goals += pg;
      p.seasonStats.assists += pa;
      if (p.role === 'GK' && goalsConceded === 0) {
        p.seasonStats.cleanSheets += 1;
      }
      const baseRating = won ? 6.9 : drew ? 6.5 : 6.1;
      const rating = Math.max(
        5.2,
        Math.min(10.0, baseRating + pg * 0.9 + pa * 0.55 + (p.role === 'GK' && goalsConceded === 0 ? 0.7 : 0) + (Math.random() - 0.5) * 0.5)
      );
      p.seasonStats.ratingSum = Math.round(((p.seasonStats.ratingSum ?? 0) + rating) * 10) / 10;
      p.seasonStats.ratingMatches = (p.seasonStats.ratingMatches ?? 0) + 1;
    }
  };

  updateSquadStats(home, hg, ag);
  updateSquadStats(away, ag, hg);
}

/**
 * 同步推进所有非玩家级别的 1 轮比赛
 */
export function simulateWorldRound(state: LeagueSaveState): void {
  ensureWorldPyramidIntegrity(state);
  const curTier = state.currentTier ?? 7;
  const pyr = state.leaguePyramid ?? {};
  const seasons = state.worldTierSeasons ?? {};

  for (let t = 1; t <= TOTAL_TIERS; t++) {
    if (t === curTier) continue;
    const ws = seasons[t];
    if (!ws || ws.finished) continue;
    const entries = pyr[t] ?? [];
    const entryMap = new Map(entries.map(e => [e.id, e]));
    const roundFx = ws.fixtures.filter(f => f.round === ws.currentRound && !f.played);
    for (const fx of roundFx) {
      const h = entryMap.get(fx.homeClubId);
      const a = entryMap.get(fx.awayClubId);
      if (h && a) simulateSingleWorldMatch(fx, h, a);
    }
    ws.standings = computeWorldStandings(entries, ws.fixtures, state.userClubId);
    const totalR = getTierRegularRounds(t);
    if (ws.currentRound >= totalR) {
      ws.finished = true;
    } else {
      ws.currentRound += 1;
    }
  }
}

/**
 * 季末补跑：若玩家所在级别先完赛（例如 T7 18轮），快速模拟其余级别剩余轮次至终盘
 */
export function catchUpAllWorldTiers(state: LeagueSaveState): void {
  ensureWorldPyramidIntegrity(state);
  const curTier = state.currentTier ?? 7;
  const seasons = state.worldTierSeasons ?? {};
  for (let guard = 0; guard < 40; guard++) {
    let anyPending = false;
    for (let t = 1; t <= TOTAL_TIERS; t++) {
      if (t === curTier) continue;
      if (seasons[t] && !seasons[t].finished) {
        anyPending = true;
        break;
      }
    }
    if (!anyPending) break;
    simulateWorldRound(state);
  }
}

/**
 * 季末全 7 级同步结算、记录历史、执行严格守恒的 3 升 3 降
 */
export function syncUserTierToPyramidAndPromoteAll(
  state: LeagueSaveState,
  userTierStandings: StandingRow[]
): { promotionStatus: 'promoted' | 'relegated' | 'stayed'; newTier: number } {
  catchUpAllWorldTiers(state);

  const curTier = state.currentTier ?? 7;
  const pyr = state.leaguePyramid ?? {};
  const seasons = state.worldTierSeasons ?? {};
  const curTierInfo = getLeagueTierInfo(curTier);
  const regularRank = userTierStandings.findIndex(r => r.clubId === state.userClubId) + 1;

  let promotionStatus: 'promoted' | 'relegated' | 'stayed' = 'stayed';
  let newTier = curTier;
  if (curTier > 1 && regularRank <= curTierInfo.promoteCount) {
    promotionStatus = 'promoted';
    newTier = curTier - 1;
  } else if (curTier < TOTAL_TIERS && regularRank > userTierStandings.length - curTierInfo.relegateCount) {
    promotionStatus = 'relegated';
    newTier = curTier + 1;
  }

  // 把玩家所在级别的 AI 俱乐部最新阵容与战术回写到 pyramid
  const curEntries = pyr[curTier] ?? [];
  const clubMap = new Map(state.clubs.map(c => [c.id, c]));
  for (const e of curEntries) {
    const c = clubMap.get(e.id);
    if (!c) continue;
    e.formation = c.formation;
    e.style = c.style;
    e.ecoTag = c.ecoTag;
    if (c.isUser) {
      e.name = c.name;
      e.shortName = c.shortName;
      e.primaryColor = c.primaryColor;
      e.secondaryColor = c.secondaryColor;
      e.awayPrimaryColor = c.awayPrimaryColor;
      e.awaySecondaryColor = c.awaySecondaryColor;
      e.squad = [];
    } else {
      const compact = JSON.parse(JSON.stringify(c.squad.slice(0, 18))) as DraftPlayer[];
      for (const p of compact) stripRedundantAIPlayerFields(p);
      e.squad = compact;
    }
  }

  // 收集全 7 级最终积分榜并记录历史
  const sortedByTier: Record<number, ClubDirectoryEntry[]> = {};
  for (let t = 1; t <= TOTAL_TIERS; t++) {
    const entries = pyr[t] ?? [];
    const entryMap = new Map(entries.map(e => [e.id, e]));
    const stRows = t === curTier ? userTierStandings : (seasons[t]?.standings ?? []);
    const ordered: ClubDirectoryEntry[] = [];
    for (let idx = 0; idx < stRows.length; idx++) {
      const row = stRows[idx];
      const e = entryMap.get(row.clubId);
      if (!e) continue;
      e.lastSeasonTier = t;
      e.lastSeasonRank = idx + 1;
      e.clubHistory ??= [];
      e.clubHistory.push({
        season: state.seasonNumber,
        tier: t,
        rank: idx + 1,
        points: row.points,
      });
      if (e.clubHistory.length > 10) {
        e.clubHistory = e.clubHistory.slice(-10);
      }
      ordered.push(e);
    }
    for (const e of entries) {
      if (!ordered.some(x => x.id === e.id)) ordered.push(e);
    }
    sortedByTier[t] = ordered;
  }

  // 全 7 级同时执行守恒 3 升 3 降
  const promoByTier: Record<number, ClubDirectoryEntry[]> = {};
  const relegateByTier: Record<number, ClubDirectoryEntry[]> = {};
  const stayByTier: Record<number, ClubDirectoryEntry[]> = {};

  for (let t = 1; t <= TOTAL_TIERS; t++) {
    const list = sortedByTier[t];
    const info = getLeagueTierInfo(t);
    const pCount = t > 1 ? info.promoteCount : 0;
    const rCount = t < TOTAL_TIERS ? info.relegateCount : 0;
    promoByTier[t] = list.slice(0, pCount);
    relegateByTier[t] = rCount > 0 ? list.slice(list.length - rCount) : [];
    stayByTier[t] = list.slice(pCount, list.length - rCount);
  }

  for (let t = 1; t <= TOTAL_TIERS; t++) {
    const incomingFromBelow = t < TOTAL_TIERS ? promoByTier[t + 1] : [];
    const incomingFromAbove = t > 1 ? relegateByTier[t - 1] : [];
    const nextList = [...incomingFromAbove, ...stayByTier[t], ...incomingFromBelow];
    for (const e of nextList) e.tier = t;
    pyr[t] = nextList;
  }

  state.currentTier = newTier;
  return { promotionStatus, newTier };
}

function advanceChenXiaoyuOffSeason(p: DraftPlayer, nextSeason: number): void {
  const age = p.age; // already incremented
  const targetCA =
    age <= 22 ? 81 :
    age === 23 ? 84 :
    age === 24 ? 87 :
    Math.min(93, 88 + Math.max(0, nextSeason - 5));

  const diff = Math.max(0, targetCA - p.ca);
  if (diff > 0) {
    const keys: Array<keyof DraftPlayer['attributes']> = ['shooting', 'pace', 'dribbling', 'positioning', 'composure', 'passing', 'strength', 'stamina'];
    for (const k of keys) {
      p.attributes[k] = Math.min(96, p.attributes[k] + diff);
    }
    p.ca = Math.min(93, computeWeightedCA('ST', p.attributes));
  }
  p.pa = 93;
  p.tier = p.ca >= 83 ? 'S' : 'A';
  p.goldTraits = p.goldTraits ?? [];
  p.silverTraits = p.silverTraits ?? [];
  p.traits = p.traits ?? [];

  if (age >= 23 && !p.goldTraits.includes(TRAIT_ID.FOX_IN_BOX)) {
    p.silverTraits = p.silverTraits.filter(tr => tr !== TRAIT_ID.FOX_IN_BOX);
    p.goldTraits.push(TRAIT_ID.FOX_IN_BOX);
    if (!p.traits.includes(TRAIT_ID.FOX_IN_BOX)) p.traits.push(TRAIT_ID.FOX_IN_BOX);
  }
  if (age >= 25) {
    if (!p.goldTraits.includes(TRAIT_ID.LONG_SHOT)) {
      p.silverTraits = p.silverTraits.filter(tr => tr !== TRAIT_ID.LONG_SHOT);
      p.goldTraits.push(TRAIT_ID.LONG_SHOT);
      if (!p.traits.includes(TRAIT_ID.LONG_SHOT)) p.traits.push(TRAIT_ID.LONG_SHOT);
    }
    p.shirtNumber = 10;
  }
  p.marketValue = calcTransferValue(p);
}

/**
 * 休赛期全金字塔 AI 球员成长、衰老退役、青训补齐与 AI 间转会撮合
 */
export function advanceWorldOffSeason(state: LeagueSaveState): void {
  const pyr = state.leaguePyramid ?? {};
  const nextSeason = (state.seasonNumber ?? 1) + 1;

  for (let t = 1; t <= TOTAL_TIERS; t++) {
    const tierInfo = getLeagueTierInfo(t);
    const entries = pyr[t] ?? [];
    for (const e of entries) {
      if (e.id === state.userClubId) continue;
      e.baseStrength = Math.round(e.baseStrength * 0.4 + tierInfo.baseCA * 0.6);
      const sq = e.squad ?? [];
      const nextSquad: DraftPlayer[] = [];
      let gkCount = 0;

      for (const p of sq) {
        p.age = (p.age ?? 24) + 1;
        if (p.id === CHEN_XIAOYU_ID) {
          advanceChenXiaoyuOffSeason(p, nextSeason);
        } else {
          const pa = p.pa ?? p.ca;
          if (p.age <= 23 && p.ca < pa) {
            const gain = Math.min(pa - p.ca, (p.seasonStats?.appearances ?? 0) >= 8 ? 2 : 1);
            const keys: Array<keyof DraftPlayer['attributes']> =
              p.role === 'GK' ? ['goalkeeping', 'positioning', 'composure'] : ['passing', 'shooting', 'defending', 'pace', 'positioning'];
            for (const k of keys) p.attributes[k] = Math.min(99, p.attributes[k] + gain);
            p.ca = Math.min(pa, computeWeightedCA(p.role, p.attributes));
          } else if (p.age >= 30) {
            const drop = p.age >= 33 ? 2 : 1;
            p.attributes.pace = Math.max(25, p.attributes.pace - drop);
            p.attributes.stamina = Math.max(25, p.attributes.stamina - drop);
            p.ca = Math.min(pa, computeWeightedCA(p.role, p.attributes));
          }
          p.marketValue = calcTransferValue(p);
        }

        // 归档其他 6 个级别 AI 球员的本季台账与季末身价点
        const st = p.seasonStats;
        if (st && st.appearances > 0) {
          const avgR = st.ratingMatches && st.ratingMatches > 0 ? (st.ratingSum ?? 0) / st.ratingMatches : 0;
          const mv = p.marketValue ?? calcTransferValue(p);
          recordBioSeasonLog(state, p, {
            season: state.seasonNumber ?? 1,
            tier: t,
            clubName: e.name,
            appearances: st.appearances,
            goals: st.goals,
            assists: st.assists,
            cleanSheets: st.cleanSheets ?? 0,
            avgRating: avgR,
            ca: p.ca,
            marketValue: mv,
          });
          recordBioValuePoint(p, state.seasonNumber ?? 1, getTierRegularRounds(t), mv, p.ca, BIO_VAL_TAG.SEASON_END);
        }

        const shouldRetire =
          p.id !== CHEN_XIAOYU_ID &&
          (p.age >= 35 || (p.age >= 33 && Math.random() < 0.45)) &&
          !(p.role === 'GK' && gkCount === 0);

        if (!shouldRetire) {
          if (p.role === 'GK') gkCount++;
          p.seasonStats = emptySeasonStats();
          p.fitness = 100;
          p.suspendedRounds = 0;
          stripRedundantAIPlayerFields(p);
          nextSquad.push(p);
        }
      }

      while (nextSquad.length < 18) {
        const needGK = gkCount < 2;
        const role = needGK ? 'GK' : (['CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'] as const)[Math.floor(Math.random() * 9)];
        if (role === 'GK') gkCount++;
        const rookie = stripRedundantAIPlayerFields(
          generateDraftPlayer(role, Math.max(34, tierInfo.baseCA - 2), 17 + Math.floor(Math.random() * 3))
        );
        rookie.seasonStats = emptySeasonStats();
        nextSquad.push(rookie);
      }
      e.squad = nextSquad.slice(0, 18);
      e.ecoTag = computeClubEcoTag(e.squad, e.style ?? 'balanced');
    }
  }

  // AI 间跨级转会撮合（~20 笔）
  for (let i = 0; i < 20; i++) {
    const buyerTier = 1 + Math.floor(Math.random() * 4); // T1..T4
    const sellerTier = Math.min(TOTAL_TIERS, buyerTier + 1 + Math.floor(Math.random() * 3));
    const buyers = (pyr[buyerTier] ?? []).filter(e => e.id !== state.userClubId && (e.squad?.length ?? 0) >= 18);
    const sellers = (pyr[sellerTier] ?? []).filter(e => e.id !== state.userClubId && (e.squad?.length ?? 0) >= 18);
    if (buyers.length === 0 || sellers.length === 0) continue;

    const buyer = buyers[Math.floor(Math.random() * buyers.length)];
    const seller = sellers[Math.floor(Math.random() * sellers.length)];
    const starIdx = (seller.squad ?? []).findIndex(
      p => p.id !== CHEN_XIAOYU_ID && p.role !== 'GK' && (p.age ?? 25) <= 25
    );
    if (starIdx < 0) continue;
    const star = seller.squad![starIdx];
    const buyerWeakIdx = (buyer.squad ?? []).findIndex(p => p.role !== 'GK' && p.id !== CHEN_XIAOYU_ID && p.ca < star.ca + 2);
    if (buyerWeakIdx < 0) continue;

    const outgoing = buyer.squad![buyerWeakIdx];
    const fee = star.marketValue ?? calcTransferValue(star);
    recordBioEvent(state, star, nextSeason, 0, BIO_EVENT.AI_TRANSFER, buyer.name, fee, buyerTier);
    recordBioValuePoint(star, nextSeason, 0, fee, star.ca, BIO_VAL_TAG.TRANSFER);
    buyer.squad![buyerWeakIdx] = star;
    seller.squad![starIdx] = outgoing;
  }

  // 清理旧世界赛程以控制存档体积
  state.worldTierSeasons = undefined;
}

/**
 * 玩家卖出球员后，真实写入目标俱乐部的持久化 squad，并同步当前激活列表
 */
export function placeSoldUserPlayerInPyramid(
  state: LeagueSaveState,
  player: DraftPlayer,
  destClubName?: string,
  destTierHint?: number
): { clubName: string; tier: number } {
  ensureWorldPyramidIntegrity(state);
  const pyr = state.leaguePyramid ?? {};
  let destEntry: ClubDirectoryEntry | undefined;

  if (destClubName) {
    for (let t = 1; t <= TOTAL_TIERS; t++) {
      destEntry = (pyr[t] ?? []).find(e => e.id !== state.userClubId && e.name === destClubName);
      if (destEntry) break;
    }
  }
  if (!destEntry && destTierHint) {
    const pool = (pyr[destTierHint] ?? []).filter(e => e.id !== state.userClubId);
    if (pool.length > 0) destEntry = pool[Math.floor(Math.random() * pool.length)];
  }
  if (!destEntry) {
    const curTier = state.currentTier ?? 7;
    const candTiers = [Math.max(1, curTier - 1), curTier, Math.max(1, curTier - 2)];
    for (const ct of candTiers) {
      const pool = (pyr[ct] ?? []).filter(e => e.id !== state.userClubId);
      if (pool.length > 0) {
        destEntry = pool[Math.floor(Math.random() * pool.length)];
        break;
      }
    }
  }
  if (!destEntry) {
    return { clubName: destClubName ?? t('world.upper_club_fallback'), tier: destTierHint ?? Math.max(1, (state.currentTier ?? 7) - 1) };
  }

  const copy = stripRedundantAIPlayerFields(JSON.parse(JSON.stringify(player)) as DraftPlayer);
  copy.formerUserClub = true;
  copy.seasonStats = emptySeasonStats();
  copy.fitness = 100;
  copy.suspendedRounds = 0;

  destEntry.squad ??= [];
  if (destEntry.squad.length < 18) {
    destEntry.squad.push(copy);
  } else {
    const weakIdx = destEntry.squad
      .map((p, idx) => ({ idx, ca: p.ca, role: p.role, id: p.id }))
      .filter(x => x.role !== 'GK' && x.id !== CHEN_XIAOYU_ID && !destEntry!.squad![x.idx].formerUserClub)
      .sort((a, b) => a.ca - b.ca)[0]?.idx ?? (destEntry.squad.length - 1);
    destEntry.squad[weakIdx] = copy;
  }

  // 若目标俱乐部正好也在当前活跃联赛中，同步更新
  const activeClub = state.clubs?.find(c => c.id === destEntry!.id && !c.isUser);
  if (activeClub) {
    const aIdx = activeClub.squad.findIndex(p => p.role !== 'GK' && !p.formerUserClub);
    if (aIdx >= 0) activeClub.squad[aIdx] = JSON.parse(JSON.stringify(copy));
    else activeClub.squad.push(JSON.parse(JSON.stringify(copy)));
  }

  return { clubName: destEntry.name, tier: destEntry.tier ?? destTierHint ?? 1 };
}

export function getWorldTierEntries(state: LeagueSaveState, tier: number): ClubDirectoryEntry[] {
  ensureWorldPyramidIntegrity(state);
  return state.leaguePyramid?.[tier] ?? [];
}

export function getWorldTierStandings(
  state: LeagueSaveState,
  tier: number,
  userTierStandings: StandingRow[]
): StandingRow[] {
  if (tier === (state.currentTier ?? 7)) return userTierStandings;
  ensureWorldPyramidIntegrity(state);
  return state.worldTierSeasons?.[tier]?.standings ?? [];
}

export function getWorldTierTotalRounds(state: LeagueSaveState, tier: number): number {
  const count = getWorldTierEntries(state, tier).length;
  if (count >= 2) return (count - 1) * 2;
  return getTierRegularRounds(tier);
}
