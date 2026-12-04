/**
 * 对手了解度、历史交锋记录、16维战术/球员/心态破绽推演（1400+ 动态随机线索池）与赛后复盘
 */

import { FORMATIONS } from '../../engine/src/formations';
import { MatchState, TACTICAL_PRESETS, TacticalStyle } from '../../engine/src/types';
import { t, tAttrShort, tStyleName } from './i18n';
import { getClubDisplayName, getPlayerDisplayName } from './regions';
import {
  DraftPlayer,
  LeagueClub,
  LeagueSaveState,
  MatchWeather,
  OpponentClueItem,
  OpponentCounterOption,
  OpponentIntelRecord,
  OpponentMatchupIntel,
  OpponentWeaknessDebuff,
  ScoutBoardOppToken,
  ScoutBoardUserToken,
  ScoutMatchupLink,
  ScoutingZoneId,
  ScoutingZoneIntel,
  TacticalElementKey,
  TacticalPitchLine,
  TacticalWeaknessNode,
} from './types';

export function getOpponentIntelRecord(state: LeagueSaveState, oppClubId: string): OpponentIntelRecord {
  if (!state.opponentIntel) state.opponentIntel = {};
  if (!state.opponentIntel[oppClubId]) {
    const scoutLv = state.metaLevels?.scout ?? 0;
    const analyticsLv = state.metaLevels?.analytics ?? 0;
    state.opponentIntel[oppClubId] = {
      clubId: oppClubId,
      familiarity: Math.min(42, 10 + scoutLv * 2 + analyticsLv * 2),
      playedCount: 0,
      wins: 0,
      draws: 0,
      losses: 0,
    };
  }
  return state.opponentIntel[oppClubId];
}

export function updateOpponentIntelAfterMatch(
  state: LeagueSaveState,
  oppClubId: string,
  userGoals: number,
  oppGoals: number
): void {
  const rec = getOpponentIntelRecord(state, oppClubId);
  rec.playedCount += 1;
  if (userGoals > oppGoals) rec.wins += 1;
  else if (userGoals === oppGoals) rec.draws += 1;
  else rec.losses += 1;
  rec.lastScore = `${userGoals}:${oppGoals} (S${state.seasonNumber} R${state.currentRound})`;
  rec.familiarity = Math.min(100, rec.familiarity + 25);
}

export function generatePostMatchReview(
  m: MatchState,
  userClubName: string,
  opts?: {
    scoutedCorrect?: boolean;
    hitWeaknesses?: Array<{ shirtNumber: number; playerName: string; role: string; weaknessTitle: string }>;
    oppClubName?: string;
  }
): string {
  const isHome = m.homeName === userClubName;
  const myGoals = isHome ? m.homeScore : m.awayScore;
  const oppGoals = isHome ? m.awayScore : m.homeScore;
  const myStats = isHome ? m.stats.home : m.stats.away;
  const oppStats = isHome ? m.stats.away : m.stats.home;
  const totPoss = myStats.possessionTicks + oppStats.possessionTicks || 1;
  const myPoss = Math.round((myStats.possessionTicks / totPoss) * 100);
  const diff = myGoals - oppGoals;
  const es = m.scoutExploitStats;
  const totalHits = es
    ? es.targetedTackles + es.targetedBeatDefenders + es.targetedPasses + es.targetedShots
    : (m.tacticalStats?.scoutCounters ?? 0);
  const hitsList = opts?.hitWeaknesses ?? [];
  const primaryW = hitsList[0];
  const primaryLabel = primaryW
    ? `#${primaryW.shirtNumber} ${primaryW.playerName}(${primaryW.role})·${primaryW.weaknessTitle}`
    : (m.scoutExploit?.label || t('scout.rev.weak_fb'));
  const detailParts: string[] = [];
  if (es?.targetedBeatDefenders) detailParts.push(t('scout.rev.d_beat', { n: es.targetedBeatDefenders }));
  if (es?.targetedTackles) detailParts.push(t('scout.rev.d_tackle', { n: es.targetedTackles }));
  if (es?.targetedPasses) detailParts.push(t('scout.rev.d_pass', { n: es.targetedPasses }));
  if (es?.targetedShots) detailParts.push(t('scout.rev.d_shot', { n: es.targetedShots }));
  if (es && es.exploitGoals > 0) detailParts.push(t('scout.rev.d_goal', { n: es.exploitGoals }));
  else if (es && es.exploitXG >= 0.15) detailParts.push(t('scout.rev.d_xg', { xg: es.exploitXG.toFixed(2) }));
  const detailStr = detailParts.slice(0, 3).join(t('scout.rev.sep'));
  const detailWrap = detailStr ? t('scout.rev.detail_wrap', { detail: detailStr }) : '';

  const oppName = opts?.oppClubName || (isHome ? m.awayName : m.homeName);
  const hasRichScout = (opts?.scoutedCorrect || hitsList.length > 0) && totalHits > 0;
  const coachConcede =
    diff > 0 && (hitsList.length >= 2 || (es?.exploitGoals ?? 0) >= 1 || totalHits >= 6)
      ? t('scout.rev.concede', { opp: oppName })
      : '';

  if (diff > 0 && hasRichScout) {
    if (oppGoals === 0) {
      return t('scout.rev.win_scout_cs', { label: primaryLabel, hits: totalHits, detail: detailWrap, my: myGoals, og: oppGoals, concede: coachConcede });
    }
    return t('scout.rev.win_scout', { label: primaryLabel, hits: totalHits, detail: detailWrap, my: myGoals, og: oppGoals, opp: oppName, concede: coachConcede });
  }

  const scoutNote = hasRichScout
    ? t('scout.rev.note_rich', { label: primaryLabel, hits: totalHits, detail: detailWrap })
    : opts?.scoutedCorrect
    ? t('scout.rev.note_ok')
    : '';

  const mxg = myStats.xG.toFixed(2);
  const oxg = oppStats.xG.toFixed(2);
  const msot = myStats.shotsOnTarget;
  const osot = oppStats.shotsOnTarget;

  if (diff > 0) {
    if (oppGoals === 0 && diff >= 2) {
      if (oppStats.xG > myStats.xG + 0.25 || osot > msot + 1) {
        return t('scout.rev.win_cs2_hold', { note: scoutNote, mxg, oxg, my: myGoals, og: oppGoals });
      }
      return t('scout.rev.win_cs2_dom', { note: scoutNote, my: myGoals, og: oppGoals, msot, osot });
    }
    if (oppGoals === 0) {
      if (oppStats.xG > myStats.xG + 0.35) {
        return t('scout.rev.win_cs1_hold', { note: scoutNote, saves: myStats.saves, my: myGoals, og: oppGoals });
      }
      if (myStats.xG >= 1.15) {
        return t('scout.rev.win_cs1_xg', { note: scoutNote, mxg, my: myGoals, og: oppGoals });
      }
      return t('scout.rev.win_cs1_def', { note: scoutNote, my: myGoals, og: oppGoals });
    }
    if (oppStats.xG > myStats.xG + 0.4) {
      return t('scout.rev.win_gk', { saves: myStats.saves, my: myGoals, og: oppGoals });
    }
    return t('scout.rev.win_std', { note: scoutNote, poss: myPoss, mxg });
  }
  if (diff === 0) {
    if (myStats.saves >= 4) {
      return t('scout.rev.draw_gk', { saves: myStats.saves, my: myGoals, og: oppGoals });
    }
    return t('scout.rev.draw_std', { note: scoutNote, my: myGoals, og: oppGoals, msot, osot });
  }
  // 从进球时间线追踪我方是否曾领先（不改存档结构）
  const userSide: 'home' | 'away' = isHome ? 'home' : 'away';
  let runMy = 0;
  let runOpp = 0;
  let maxLead = 0;
  for (const ev of m.events) {
    if (ev.type !== 'goal') continue;
    if (ev.team === userSide) runMy++;
    else runOpp++;
    if (runMy - runOpp > maxLead) maxLead = runMy - runOpp;
  }
  const wasLeading = maxLead > 0;

  if (wasLeading) {
    return t('scout.rev.loss_lead_blown', { note: scoutNote, maxLead, my: myGoals, og: oppGoals });
  }
  if (hasRichScout && totalHits >= 3) {
    return t('scout.rev.loss_tactical_hit', { label: primaryLabel, hits: totalHits, detail: detailWrap });
  }
  if (myPoss >= 55 && oppStats.xG >= myStats.xG) {
    return t('scout.rev.loss_poss', { note: scoutNote, poss: myPoss, my: myGoals, og: oppGoals });
  }
  if (myStats.xG > oppStats.xG + 0.35) {
    return t('scout.rev.loss_xg', { note: scoutNote, mxg });
  }
  if (diff === -1 && msot >= osot && msot >= 3) {
    return t('scout.rev.loss_close', { note: scoutNote, msot, osot });
  }
  if (myStats.saves >= 4) {
    return t('scout.rev.loss_gk', { note: scoutNote, my: myGoals, og: oppGoals, saves: myStats.saves });
  }
  if (opts?.scoutedCorrect) {
    return t('scout.rev.loss_scout', { mxg, oxg });
  }
  if (diff === -1 && (myStats.shots >= 8 || myStats.xG >= 0.8)) {
    return t('scout.rev.loss_valiant', { note: scoutNote, my: myGoals, og: oppGoals, shots: myStats.shots });
  }
  return t('scout.rev.loss_std', { mxg, oxg });
}

type WeaknessArchetypeId =
  | 'high_line_behind'
  | 'flank_fatigue'
  | 'midfield_press'
  | 'gk_longshot'
  | 'park_bus_cross'
  | 'leaky_box'
  | 'drought_attack'
  | 'card_prone'
  | 'slow_cb_turn'
  | 'tired_core_legs'
  | 'weak_foot_turnover'
  | 'rookie_inexperience'
  | 'low_composure_panic'
  | 'drought_striker_tilt'
  | 'dressing_room_rift'
  | 'overconfident_complacency';

interface ArchetypeContext {
  opp: LeagueClub;
  form: string;
  styleName: string;
  gf: number;
  ga: number;
  recentLen: number;
  cbName: string;
  cbPace: number;
  cbDef: number;
  fbName: string;
  fbFit: number;
  fbDef: number;
  midName: string;
  midComp: number;
  midPass: number;
  gkName: string;
  gkSave: number;
  gkPos: number;
  attName: string;
  attShoot: number;
  attGoals: number;
  tiredName: string;
  tiredFit: number;
  rookieName: string;
  rookieAge: number;
  lowCompName: string;
  lowCompVal: number;
  yellows: number;
  suspendedCount: number;
  streakText: string;
}

interface ArchetypeMeta {
  id: WeaknessArchetypeId;
  targetZone: ScoutingZoneId;
  counterElements: TacticalElementKey[];
  counterStyles: TacticalStyle[];
  oppDebuffBase: Omit<OpponentWeaknessDebuff, 'label'>;
  buffBase: Omit<OpponentCounterOption['buff'], 'note'>;
}

const ARCHETYPE_METAS: Record<WeaknessArchetypeId, ArchetypeMeta> = {
  high_line_behind: {
    id: 'high_line_behind',
    targetZone: 'defense',
    counterElements: ['blitz', 'wing'],
    counterStyles: ['counter', 'wing_play'],
    oppDebuffBase: { targetLine: 'DEF', pacePenalty: 5 },
    buffBase: { paceBonus: 3, passingBonus: 2, energyBonus: 1 },
  },
  flank_fatigue: {
    id: 'flank_fatigue',
    targetZone: 'wings',
    counterElements: ['wing', 'press'],
    counterStyles: ['wing_play', 'gegenpress'],
    oppDebuffBase: { targetLine: 'DEF', pacePenalty: 4, defendingPenalty: 4 },
    buffBase: { paceBonus: 3, shootingBonus: 2, energyBonus: 1 },
  },
  midfield_press: {
    id: 'midfield_press',
    targetZone: 'midfield',
    counterElements: ['press', 'blitz'],
    counterStyles: ['gegenpress', 'counter'],
    oppDebuffBase: { targetLine: 'MID', composurePenalty: 5, passingPenalty: 4 },
    buffBase: { passingBonus: 3, defendingBonus: 2, energyBonus: 1 },
  },
  gk_longshot: {
    id: 'gk_longshot',
    targetZone: 'gk_core',
    counterElements: ['blitz', 'pass'],
    counterStyles: ['tiki_taka', 'balanced'],
    oppDebuffBase: { targetLine: 'GK', goalkeepingPenalty: 6 },
    buffBase: { shootingBonus: 4, passingBonus: 1, energyBonus: 1 },
  },
  park_bus_cross: {
    id: 'park_bus_cross',
    targetZone: 'defense',
    counterElements: ['wing', 'pass'],
    counterStyles: ['wing_play', 'tiki_taka'],
    oppDebuffBase: { targetLine: 'DEF', defendingPenalty: 5 },
    buffBase: { passingBonus: 3, shootingBonus: 2, energyBonus: 1 },
  },
  leaky_box: {
    id: 'leaky_box',
    targetZone: 'defense',
    counterElements: ['blitz', 'pass'],
    counterStyles: ['tiki_taka', 'counter'],
    oppDebuffBase: { targetLine: 'DEF', defendingPenalty: 5, composurePenalty: 4 },
    buffBase: { shootingBonus: 3, paceBonus: 2, energyBonus: 1 },
  },
  drought_attack: {
    id: 'drought_attack',
    targetZone: 'gk_core',
    counterElements: ['iron', 'press'],
    counterStyles: ['park_bus', 'gegenpress'],
    oppDebuffBase: { targetLine: 'ATT', shootingPenalty: 5, composurePenalty: 4 },
    buffBase: { passingBonus: 2, shootingBonus: 2, energyBonus: 1 },
  },
  card_prone: {
    id: 'card_prone',
    targetZone: 'defense',
    counterElements: ['wing', 'blitz'],
    counterStyles: ['wing_play', 'counter'],
    oppDebuffBase: { targetLine: 'DEF', composurePenalty: 6, defendingPenalty: 3 },
    buffBase: { shootingBonus: 2, paceBonus: 2, passingBonus: 1, energyBonus: 1 },
  },
  slow_cb_turn: {
    id: 'slow_cb_turn',
    targetZone: 'defense',
    counterElements: ['blitz', 'wing'],
    counterStyles: ['counter', 'wing_play'],
    oppDebuffBase: { targetLine: 'DEF', pacePenalty: 6 },
    buffBase: { paceBonus: 3, shootingBonus: 2, energyBonus: 1 },
  },
  tired_core_legs: {
    id: 'tired_core_legs',
    targetZone: 'wings',
    counterElements: ['press', 'wing'],
    counterStyles: ['gegenpress', 'wing_play'],
    oppDebuffBase: { targetLine: 'ALL', pacePenalty: 4 },
    buffBase: { paceBonus: 2, passingBonus: 3, energyBonus: 1 },
  },
  weak_foot_turnover: {
    id: 'weak_foot_turnover',
    targetZone: 'midfield',
    counterElements: ['press', 'iron'],
    counterStyles: ['gegenpress', 'balanced'],
    oppDebuffBase: { targetLine: 'MID', passingPenalty: 5 },
    buffBase: { defendingBonus: 3, paceBonus: 2, energyBonus: 1 },
  },
  rookie_inexperience: {
    id: 'rookie_inexperience',
    targetZone: 'midfield',
    counterElements: ['press', 'blitz'],
    counterStyles: ['gegenpress', 'counter'],
    oppDebuffBase: { targetLine: 'MID', composurePenalty: 6 },
    buffBase: { passingBonus: 2, shootingBonus: 2, defendingBonus: 1, energyBonus: 1 },
  },
  low_composure_panic: {
    id: 'low_composure_panic',
    targetZone: 'midfield',
    counterElements: ['press', 'wing'],
    counterStyles: ['gegenpress', 'wing_play'],
    oppDebuffBase: { targetLine: 'ALL', composurePenalty: 5 },
    buffBase: { shootingBonus: 3, passingBonus: 2, energyBonus: 1 },
  },
  drought_striker_tilt: {
    id: 'drought_striker_tilt',
    targetZone: 'gk_core',
    counterElements: ['iron', 'pass'],
    counterStyles: ['park_bus', 'balanced'],
    oppDebuffBase: { targetLine: 'ATT', shootingPenalty: 6 },
    buffBase: { defendingBonus: 3, passingBonus: 2, energyBonus: 1 },
  },
  dressing_room_rift: {
    id: 'dressing_room_rift',
    targetZone: 'gk_core',
    counterElements: ['press', 'blitz'],
    counterStyles: ['gegenpress', 'counter'],
    oppDebuffBase: { targetLine: 'ALL', composurePenalty: 5, passingPenalty: 3 },
    buffBase: { shootingBonus: 3, paceBonus: 2, energyBonus: 1 },
  },
  overconfident_complacency: {
    id: 'overconfident_complacency',
    targetZone: 'gk_core',
    counterElements: ['iron', 'blitz'],
    counterStyles: ['counter', 'park_bus'],
    oppDebuffBase: { targetLine: 'DEF', defendingPenalty: 4, composurePenalty: 4 },
    buffBase: { defendingBonus: 2, paceBonus: 3, energyBonus: 1 },
  },
};

function getArchetypeParams(c: ArchetypeContext): Record<string, string | number> {
  return {
    opp: getClubDisplayName(c.opp),
    form: c.form,
    styleName: c.styleName,
    gf: c.gf,
    ga: c.ga,
    recentLen: c.recentLen || 1,
    cbName: c.cbName,
    cbPace: c.cbPace,
    cbDef: c.cbDef,
    fbName: c.fbName,
    fbFit: c.fbFit,
    fbDef: c.fbDef,
    midName: c.midName,
    midComp: c.midComp,
    midPass: c.midPass,
    gkName: c.gkName,
    gkSave: c.gkSave,
    gkPos: c.gkPos,
    attName: c.attName,
    attShoot: c.attShoot,
    attGoals: c.attGoals,
    tiredName: c.tiredName,
    tiredFit: c.tiredFit,
    rookieName: c.rookieName,
    rookieAge: c.rookieAge,
    lowCompName: c.lowCompName,
    lowCompVal: c.lowCompVal,
    yellows: c.yellows,
    susClause: c.suspendedCount > 0 ? t('scout.arch.leaky_box.sus_clause', { n: c.suspendedCount }) : '',
    streakText: c.streakText,
  };
}

function getArchetypeLabels(id: WeaknessArchetypeId): string[] {
  return [
    t(`scout.arch.${id}.lbl.0`),
    t(`scout.arch.${id}.lbl.1`),
    t(`scout.arch.${id}.lbl.2`),
  ];
}

function getArchetypeDebuff(meta: ArchetypeMeta): OpponentWeaknessDebuff {
  return { ...meta.oppDebuffBase, label: t(`scout.arch.${meta.id}.debuff`) };
}

function getArchetypeBuff(meta: ArchetypeMeta): OpponentCounterOption['buff'] {
  return { ...meta.buffBase, note: t(`scout.arch.${meta.id}.note`) };
}

export function buildOpponentMatchupIntel(
  state: LeagueSaveState,
  userClub: LeagueClub,
  weather?: MatchWeather
): OpponentMatchupIntel | null {
  const fx = state.fixtures.find(
    f => f.round === state.currentRound && !f.played && (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
  );
  if (!fx) return null;
  const oppId = fx.homeClubId === userClub.id ? fx.awayClubId : fx.homeClubId;
  const opp = state.clubs.find(c => c.id === oppId);
  if (!opp) return null;

  const rec = getOpponentIntelRecord(state, oppId);
  const fam = rec.familiarity;

  const oppRecent = state.fixtures
    .filter(f => f.played && (f.homeClubId === oppId || f.awayClubId === oppId))
    .slice(-3);
  let gf = 0;
  let ga = 0;
  const formChars: string[] = [];
  const scoreDetails: string[] = [];
  for (const m of oppRecent) {
    const isH = m.homeClubId === oppId;
    const myG = isH ? m.homeGoals : m.awayGoals;
    const opG = isH ? m.awayGoals : m.homeGoals;
    gf += myG;
    ga += opG;
    formChars.push(myG > opG ? 'W' : myG === opG ? 'D' : 'L');
    scoreDetails.push(`${myG}:${opG}`);
  }
  const recentFormText = oppRecent.length === 0
    ? t('scout.intel.recent_none')
    : fam >= 35
      ? t('scout.intel.recent_full', { n: oppRecent.length, form: formChars.join('-'), scores: scoreDetails.join(' / '), gf, ga })
      : t('scout.intel.recent_fog', { n: oppRecent.length, form: formChars.join('-') });

  const famBonusDesc =
    fam >= 65
      ? t('scout.intel.fam_high', { fam })
      : fam >= 40
        ? t('scout.intel.fam_mid', { fam })
        : t('scout.intel.fam_low', { fam });
  const h2hBase = rec.playedCount === 0
    ? t('scout.intel.h2h_none')
    : t('scout.intel.h2h_rec', {
        n: rec.playedCount,
        w: rec.wins,
        d: rec.draws,
        l: rec.losses,
        last: rec.lastScore ? t('scout.intel.h2h_last', { score: rec.lastScore }) : '',
      });
  const h2hText = `${h2hBase} | ${famBonusDesc}`;

  const squadMap = new Map(opp.squad.map(p => [p.id, p]));
  const starters = opp.starterIds.map(id => squadMap.get(id)).filter((p): p is DraftPlayer => !!p);
  const gk = starters.find(p => p.role === 'GK') ?? opp.squad.find(p => p.role === 'GK');
  const cbs = starters.filter(p => p.role === 'CB');
  const fullbacks = starters.filter(p => ['LB', 'RB', 'LWB', 'RWB'].includes(p.role));
  const mids = starters.filter(p => ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.role));
  const atts = starters.filter(p => ['LW', 'RW', 'ST'].includes(p.role));

  const avgAttr = (list: DraftPlayer[], fn: (p: DraftPlayer) => number, fallback = 62) =>
    list.length ? Math.round(list.reduce((s, p) => s + fn(p), 0) / list.length) : fallback;

  const slowestCb = [...cbs].sort((a, b) => a.attributes.pace - b.attributes.pace)[0];
  const weakFb = [...fullbacks].sort((a, b) => (a.fitness ?? 100) - (b.fitness ?? 100) || a.attributes.defending - b.attributes.defending)[0];
  const weakMid = [...mids].sort((a, b) => a.attributes.composure - b.attributes.composure)[0];
  const mainAtt = [...atts].sort((a, b) => b.ca - a.ca)[0];
  const tiredStarter = [...starters].sort((a, b) => (a.fitness ?? 100) - (b.fitness ?? 100))[0];
  const youngestStarter = [...starters].sort((a, b) => a.age - b.age)[0];
  const lowCompStarter = [...starters].sort((a, b) => a.attributes.composure - b.attributes.composure)[0];

  const cbPace = avgAttr(cbs, p => p.attributes.pace);
  const cbDef = avgAttr(cbs, p => p.attributes.defending);
  const fbFit = weakFb ? Math.round(weakFb.fitness ?? 100) : 90;
  const fbDef = avgAttr(fullbacks, p => p.attributes.defending);
  const midComp = avgAttr(mids, p => p.attributes.composure);
  const midPass = avgAttr(mids, p => p.attributes.passing);
  const attShoot = avgAttr(atts, p => p.attributes.shooting);
  const gkSave = gk ? gk.attributes.goalkeeping : 60;
  const gkPos = gk ? gk.attributes.positioning : 60;
  const yellows = opp.squad.reduce((s, p) => s + p.seasonStats.yellowCards, 0);
  const suspendedCount = opp.squad.filter(p => (p.suspendedRounds ?? 0) > 0 || (p.injuredRounds ?? 0) > 0).length;

  const winsRecent = formChars.filter(c => c === 'W').length;
  const lossesRecent = formChars.filter(c => c === 'L').length;
  const streakText = winsRecent >= 2
    ? t('scout.intel.streak_win', { n: oppRecent.length, w: winsRecent })
    : lossesRecent >= 2
    ? t('scout.intel.streak_loss', { n: oppRecent.length, l: lossesRecent })
    : t('scout.intel.streak_mix');

  const ctxObj: ArchetypeContext = {
    opp,
    form: opp.formation,
    styleName: tStyleName(opp.style),
    gf,
    ga,
    recentLen: oppRecent.length,
    cbName: slowestCb ? getPlayerDisplayName(slowestCb) : t('scout.intel.fb_cb'),
    cbPace,
    cbDef,
    fbName: weakFb ? getPlayerDisplayName(weakFb) : t('scout.intel.fb_fb'),
    fbFit,
    fbDef,
    midName: weakMid ? getPlayerDisplayName(weakMid) : t('scout.intel.fb_mid'),
    midComp,
    midPass,
    gkName: gk ? getPlayerDisplayName(gk) : t('scout.intel.fb_gk'),
    gkSave,
    gkPos,
    attName: mainAtt ? getPlayerDisplayName(mainAtt) : t('scout.intel.fb_att'),
    attShoot,
    attGoals: mainAtt?.seasonStats.goals ?? 0,
    tiredName: tiredStarter ? getPlayerDisplayName(tiredStarter) : t('scout.intel.fb_starter'),
    tiredFit: Math.round(tiredStarter?.fitness ?? 88),
    rookieName: youngestStarter ? getPlayerDisplayName(youngestStarter) : t('scout.intel.fb_rookie'),
    rookieAge: youngestStarter?.age ?? 21,
    lowCompName: lowCompStarter ? getPlayerDisplayName(lowCompStarter) : t('scout.intel.fb_def'),
    lowCompVal: lowCompStarter?.attributes.composure ?? 60,
    yellows,
    suspendedCount,
    streakText,
  };

  const pseudoNoise = (idx: number) => ((state.currentRound * 17 + state.seasonNumber * 31 + opp.name.charCodeAt(0) + idx * 7) % 9);

  const candidates: Array<{ id: WeaknessArchetypeId; score: number }> = [
    { id: 'high_line_behind', score: (opp.style === 'gegenpress' ? 30 : 0) + Math.max(0, 72 - cbPace) * 1.3 + pseudoNoise(1) },
    { id: 'flank_fatigue', score: (opp.style === 'wing_play' ? 18 : 0) + (fullbacks.length <= 1 ? 22 : 0) + Math.max(0, 86 - fbFit) * 1.2 + Math.max(0, 68 - fbDef) + pseudoNoise(2) },
    { id: 'midfield_press', score: (opp.style === 'tiki_taka' ? 20 : 0) + Math.max(0, 70 - midComp) * 1.2 + Math.max(0, 70 - midPass) + pseudoNoise(3) },
    { id: 'gk_longshot', score: Math.max(0, 74 - gkSave) * 1.4 + Math.max(0, 70 - gkPos) * 0.5 + pseudoNoise(4) },
    { id: 'park_bus_cross', score: (opp.style === 'park_bus' || opp.formation.startsWith('5-') ? 34 : 0) + (cbDef >= 68 ? 8 : 0) + pseudoNoise(5) },
    { id: 'leaky_box', score: (oppRecent.length > 0 && ga >= 4 ? 28 : 0) + Math.max(0, 70 - cbDef) * 1.2 + suspendedCount * 7 + pseudoNoise(6) },
    { id: 'drought_attack', score: (oppRecent.length > 0 && gf <= 2 ? 24 : 0) + Math.max(0, 70 - attShoot) * 1.1 + pseudoNoise(7) },
    { id: 'card_prone', score: yellows * 2.5 + Math.max(0, 68 - ctxObj.lowCompVal) + pseudoNoise(8) },
    { id: 'slow_cb_turn', score: Math.max(0, 70 - (slowestCb?.attributes.pace ?? 65)) * 1.4 + ((slowestCb?.attributes.strength ?? 65) >= 72 ? 8 : 0) + pseudoNoise(9) },
    { id: 'tired_core_legs', score: Math.max(0, 88 - ctxObj.tiredFit) * 1.6 + pseudoNoise(10) },
    { id: 'weak_foot_turnover', score: Math.max(0, 68 - midPass) * 1.4 + pseudoNoise(11) },
    { id: 'rookie_inexperience', score: (ctxObj.rookieAge <= 21 ? 26 : ctxObj.rookieAge <= 23 ? 14 : 0) + pseudoNoise(12) },
    { id: 'low_composure_panic', score: Math.max(0, 70 - ctxObj.lowCompVal) * 1.4 + pseudoNoise(13) },
    { id: 'drought_striker_tilt', score: (oppRecent.length >= 2 && ctxObj.attGoals === 0 ? 25 : 0) + Math.max(0, 70 - attShoot) + pseudoNoise(14) },
    { id: 'dressing_room_rift', score: (lossesRecent >= 2 ? 32 : lossesRecent === 1 ? 12 : 0) + pseudoNoise(15) },
    { id: 'overconfident_complacency', score: (winsRecent >= 2 ? 30 : winsRecent === 1 ? 10 : 0) + pseudoNoise(16) },
  ];

  candidates.sort((a, b) => b.score - a.score);
  const topPick = candidates[0];
  const arch = ARCHETYPE_METAS[topPick.id];
  const archParams = getArchetypeParams(ctxObj);

  const pickRand = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
  const channels = [0, 1, 2, 3, 4, 5, 6, 7].map(i => t(`scout.ch.${i}`));
  const ch1 = pickRand(channels);
  const ch2 = pickRand(channels.filter(c => c !== ch1));
  const ch3 = pickRand(channels.filter(c => c !== ch1 && c !== ch2));

  const starOpp = [...starters].filter(p => p.role !== 'GK').sort((a, b) => b.ca - a.ca)[0];
  const avgAge = starters.length ? Math.round(starters.reduce((s, p) => s + p.age, 0) / starters.length) : 25;
  const styleTemplates = [
    t('scout.intel.st_tpl.0', { ch: ch1, form: opp.formation, style: ctxObj.styleName, star: starOpp ? getPlayerDisplayName(starOpp) : t('scout.intel.fb_core'), ca: starOpp?.ca ?? 60, age: avgAge }),
    t('scout.intel.st_tpl.1', { ch: ch1, opp: getClubDisplayName(opp), form: opp.formation, style: ctxObj.styleName, streak: ctxObj.streakText }),
    t('scout.intel.st_tpl.2', { ch: ch1, form: opp.formation, style: ctxObj.styleName, gk: ctxObj.gkName, save: ctxObj.gkSave }),
  ];

  const clueStyle: OpponentClueItem = {
    id: 'clue_style',
    text: pickRand(styleTemplates),
    isSmoke: false,
    confidence: fam >= 40 ? 'high' : 'mid',
  };

  const evIdx = Math.floor(Math.random() * 5);
  const clueReal: OpponentClueItem = {
    id: 'clue_real',
    text: `${ch2} ${t(`scout.arch.${arch.id}.ev.${evIdx}`, archParams)}`,
    isSmoke: false,
    confidence: fam >= 70 ? 'high' : fam >= 40 ? 'mid' : 'low',
  };

  const chosenLabel = pickRand(getArchetypeLabels(arch.id));
  const accusePrefix = t('scout.accuse_prefix');
  const weakLabel = chosenLabel.startsWith(accusePrefix) ? chosenLabel.slice(accusePrefix.length) : chosenLabel;
  const decIdx = Math.floor(Math.random() * 6);
  const thirdClue: OpponentClueItem = fam >= 70
    ? {
        id: 'clue_verified',
        text: t('scout.intel.verified', { ch: ch3, label: weakLabel }),
        isSmoke: false,
        confidence: 'high',
      }
    : {
        id: 'clue_decoy',
        text: `${ch3} ${t(`scout.arch.${arch.id}.dec.${decIdx}`, archParams)}`,
        isSmoke: true,
        confidence: 'low',
      };

  const seed = Math.floor(Math.random() * 3);
  const clues: OpponentClueItem[] = fam >= 70
    ? [clueReal, clueStyle, thirdClue]
    : seed === 0
      ? [clueStyle, thirdClue, clueReal]
      : seed === 1
        ? [thirdClue, clueReal, clueStyle]
        : [clueReal, clueStyle, thirdClue];

  const wrongPool = Object.values(ARCHETYPE_METAS).filter(a => a.id !== topPick.id);
  for (let i = wrongPool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [wrongPool[i], wrongPool[j]] = [wrongPool[j], wrongPool[i]];
  }
  const w1 = wrongPool[0];
  const w2 = wrongPool[1];

  const rawCounters: OpponentCounterOption[] = [
    {
      id: `cnt_${arch.id}`,
      label: chosenLabel,
      desc: t(`scout.arch.${arch.id}.desc`),
      isCorrect: true,
      targetZone: arch.targetZone,
      counterElements: arch.counterElements,
      counterStyles: arch.counterStyles,
      oppDebuff: getArchetypeDebuff(arch),
      buff: getArchetypeBuff(arch),
    },
    {
      id: `cnt_${w1.id}`,
      label: pickRand(getArchetypeLabels(w1.id)),
      desc: t(`scout.arch.${w1.id}.desc`),
      isCorrect: false,
      targetZone: w1.targetZone,
      counterElements: w1.counterElements,
      counterStyles: w1.counterStyles,
      oppDebuff: getArchetypeDebuff(w1),
      buff: getArchetypeBuff(w1),
    },
    {
      id: `cnt_${w2.id}`,
      label: pickRand(getArchetypeLabels(w2.id)),
      desc: t(`scout.arch.${w2.id}.desc`),
      isCorrect: false,
      targetZone: w2.targetZone,
      counterElements: w2.counterElements,
      counterStyles: w2.counterStyles,
      oppDebuff: getArchetypeDebuff(w2),
      buff: getArchetypeBuff(w2),
    },
  ];
  for (let i = rawCounters.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rawCounters[i], rawCounters[j]] = [rawCounters[j], rawCounters[i]];
  }

  const zones: ScoutingZoneIntel[] = [
    {
      id: 'gk_core',
      label: t('scout.zone.gk_core.lbl'),
      scanned: fam >= 70,
      keyPlayerName: `${ctxObj.gkName} / ${ctxObj.attName}`,
      summary: t('scout.zone.gk_core.sum', { gk: ctxObj.gkName, save: ctxObj.gkSave, att: ctxObj.attName, goals: ctxObj.attGoals }),
      anomalyTag: arch.targetZone === 'gk_core' ? weakLabel : undefined,
      isWeakZone: arch.targetZone === 'gk_core',
    },
    {
      id: 'defense',
      label: t('scout.zone.defense.lbl'),
      scanned: fam >= 70,
      keyPlayerName: ctxObj.cbName,
      summary: t('scout.zone.defense.sum', { cb: ctxObj.cbName, pace: ctxObj.cbPace, def: ctxObj.cbDef }),
      anomalyTag: arch.targetZone === 'defense' ? weakLabel : undefined,
      isWeakZone: arch.targetZone === 'defense',
    },
    {
      id: 'midfield',
      label: t('scout.zone.midfield.lbl'),
      scanned: fam >= 70,
      keyPlayerName: ctxObj.midName,
      summary: t('scout.zone.midfield.sum', { mid: ctxObj.midName, pass: ctxObj.midPass, comp: ctxObj.midComp }),
      anomalyTag: arch.targetZone === 'midfield' ? weakLabel : undefined,
      isWeakZone: arch.targetZone === 'midfield',
    },
    {
      id: 'wings',
      label: t('scout.zone.wings.lbl'),
      scanned: fam >= 70,
      keyPlayerName: ctxObj.fbName,
      summary: t('scout.zone.wings.sum', { fb: ctxObj.fbName, fit: ctxObj.fbFit, def: ctxObj.fbDef }),
      anomalyTag: arch.targetZone === 'wings' ? weakLabel : undefined,
      isWeakZone: arch.targetZone === 'wings',
    },
  ];
  const analyticsLv = state.metaLevels?.analytics ?? 0;
  const maxAnalysisPoints = 2 + (analyticsLv >= 1 ? 1 : 0) + (analyticsLv >= 5 ? 1 : 0);
  const maxBoardLinks = analyticsLv >= 3 ? 2 : 1;

  const oppFbPlayer = weakFb ?? starters.find(p => ['LB', 'RB', 'LWB', 'RWB', 'LM', 'RM'].includes(p.role)) ?? starters[1] ?? opp.squad[0];
  const oppCbPlayer = slowestCb ?? starters.find(p => p.role === 'CB') ?? starters[2] ?? opp.squad[0];
  const oppMidPlayer = weakMid ?? starters.find(p => ['CDM', 'CM', 'CAM'].includes(p.role)) ?? starters[5] ?? opp.squad[0];
  const oppCorePlayer = arch.id === 'gk_longshot' ? (gk ?? opp.squad[0]) : (mainAtt ?? starOpp ?? gk ?? opp.squad[0]);

  const zoneOrder: ScoutingZoneId[] = ['wings', 'defense', 'midfield', 'gk_core'];
  const weakZoneId = arch.targetZone;
  const nonWeakZones = zoneOrder.filter(z => z !== weakZoneId);
  const threatZoneId: ScoutingZoneId = nonWeakZones.includes('gk_core') && oppCorePlayer && oppCorePlayer.role !== 'GK'
    ? 'gk_core'
    : nonWeakZones.includes('midfield')
      ? 'midfield'
      : nonWeakZones[0];
  const smokeZoneId: ScoutingZoneId | null = fam < 70
    ? (nonWeakZones.find(z => z !== threatZoneId) ?? null)
    : null;

  const defaultRevealCount = fam >= 70 ? 2 : fam >= 45 || analyticsLv >= 2 ? 1 : 0;
  const autoRevealOrder: ScoutingZoneId[] = [threatZoneId, weakZoneId, ...nonWeakZones];
  const autoRevealed = new Set<ScoutingZoneId>(autoRevealOrder.slice(0, defaultRevealCount));

  const makeOppToken = (
    zoneId: ScoutingZoneId,
    zoneLabel: string,
    pl: DraftPlayer | undefined,
    statLabel: string,
    statValue: number,
    counterAttr: ScoutBoardOppToken['counterAttr'],
    counterAttrLabel: string,
    rewardZone: 'ATT' | 'MID' | 'DEF',
    baseDetail: string
  ): ScoutBoardOppToken => {
    const isWeak = zoneId === weakZoneId;
    const isThreat = zoneId === threatZoneId;
    const isSmoke = zoneId === smokeZoneId;
    const kind = isWeak ? 'weakness' : isThreat ? 'threat' : isSmoke ? 'smoke' : 'solid';
    const tag = isWeak
      ? weakLabel.slice(0, 12)
      : isThreat
        ? t('scout.tok.tag_threat')
        : isSmoke
          ? t('scout.tok.tag_smoke')
          : t('scout.tok.tag_solid');
    const detail = isWeak
      ? `${weakLabel} · ${baseDetail}`
      : isThreat
        ? t('scout.tok.det_threat', { ca: pl?.ca ?? 65 })
        : isSmoke
          ? t('scout.tok.det_smoke')
          : t('scout.tok.det_solid', { base: baseDetail });
    return {
      zoneId,
      zoneLabel,
      playerName: pl ? getPlayerDisplayName(pl) : t('scout.intel.fb_starter'),
      shirtNumber: pl?.shirtNumber ?? 4,
      role: pl?.role ?? 'CM',
      ca: pl?.ca ?? 64,
      statLabel,
      statValue,
      counterAttr,
      counterAttrLabel,
      kind,
      revealed: autoRevealed.has(zoneId),
      tag,
      detail,
      rewardZone,
    };
  };

  const wingVal = Math.min(fbDef, Math.round(fbFit * 0.85));
  const oppTokens: ScoutBoardOppToken[] = [
    makeOppToken(
      'wings',
      t('scout.tok.z_wings'),
      oppFbPlayer,
      t('scout.tok.st_wing', { v: wingVal }),
      wingVal,
      'pace',
      t('scout.tok.attr_pace'),
      'ATT',
      t('scout.tok.base_wing', { fit: fbFit, def: fbDef })
    ),
    makeOppToken(
      'defense',
      t('scout.tok.z_def'),
      oppCbPlayer,
      t('scout.tok.st_cb', { v: cbPace }),
      Math.min(cbPace, cbDef),
      'pace',
      t('scout.tok.attr_pace'),
      'ATT',
      t('scout.tok.base_cb', { pace: cbPace, def: cbDef })
    ),
    makeOppToken(
      'midfield',
      t('scout.tok.z_mid'),
      oppMidPlayer,
      t('scout.tok.st_mid', { v: midComp }),
      Math.min(midComp, midPass),
      'passing',
      t('scout.tok.attr_pass'),
      'MID',
      t('scout.tok.base_mid', { pass: midPass, comp: midComp })
    ),
    makeOppToken(
      'gk_core',
      arch.id === 'gk_longshot' ? t('scout.tok.z_gk') : t('scout.tok.z_att'),
      oppCorePlayer,
      arch.id === 'gk_longshot' ? t('scout.tok.st_gk', { v: gkSave }) : t('scout.tok.st_att', { v: attShoot }),
      arch.id === 'gk_longshot' ? gkSave : attShoot,
      arch.id === 'gk_longshot' ? 'shooting' : 'defending',
      arch.id === 'gk_longshot' ? t('scout.tok.attr_shot') : t('scout.tok.attr_def'),
      arch.id === 'gk_longshot' ? 'ATT' : 'DEF',
      arch.id === 'gk_longshot'
        ? t('scout.tok.base_gk', { save: gkSave, pos: gkPos })
        : t('scout.tok.base_att', { shot: attShoot, goals: ctxObj.attGoals })
    ),
  ];

  const userTokens = buildUserScoutTokens(userClub);
  const roundSeed = state.seasonNumber * 41 + state.currentRound * 17;
  const tacticalWeaknesses = buildTacticalWeaknesses(opp, roundSeed, weather);
  const analyticsTacticalBonus = (analyticsLv >= 3 ? 1 : 0) + (analyticsLv >= 7 ? 1 : 0);
  const famTacticalBonus = fam >= 65 ? 1 : 0;
  const maxTacticalMoves = 4 + analyticsTacticalBonus + famTacticalBonus;

  return {
    oppClubId: oppId,
    oppClubName: getClubDisplayName(opp),
    oppFormation: opp.formation,
    familiarity: fam,
    recentFormText,
    h2hText,
    clues,
    counters: rawCounters,
    analysisPoints: maxAnalysisPoints,
    maxAnalysisPoints,
    usedDebunk: false,
    zones,
    oppTokens,
    userTokens,
    boardLinks: [],
    maxBoardLinks,
    boardLocked: false,
    v6DiscountZones: [],
    v6BonusStartTp: 0,
    v6SkillOverclock: false,
    tacticalWeaknesses,
    tacticalMoves: [],
    maxTacticalMoves,
  };
}

type ClueRoleGroup = 'GK' | 'CB' | 'FB' | 'MID' | 'ATT';

function composeTacticalDossierClue(params: {
  group: ClueRoleGroup;
  flank: string;
  cbSide: string;
  fit: number;
  age: number;
  formation: string;
  styleName: string;
  weather?: MatchWeather;
  seed: number;
}): string {
  const { group, flank, cbSide, fit, age, formation, styleName, weather, seed } = params;
  const h1 = Math.abs((seed * 17 + 7) % 997);
  const h2 = Math.abs((seed * 31 + 19) % 991);
  const h3 = Math.abs((seed * 53 + 37) % 983);
  const h4 = Math.abs((seed * 71 + 43) % 977);
  const h5 = Math.abs((seed * 89 + 61) % 971);

  const winGames = 2 + (h1 % 4);
  const subMin = 53 + (h2 % 15);
  const disposs = (3.2 + (h3 % 18) * 0.1).toFixed(1);
  const lossPct = 57 + (h2 % 21);
  const savePct = 51 + (h3 % 15);
  const passPct = 55 + (h4 % 13);
  const aerialPct = 34 + (h3 % 15);
  const tacklePct = 39 + (h4 % 14);
  const clearAvg = (1.3 + (h2 % 10) * 0.1).toFixed(1);
  const foulsAvg = (2.5 + (h4 % 13) * 0.1).toFixed(1);
  const cardsCnt = 2 + (h1 % 3);

  const dosVars = {
    winGames,
    subMin,
    disposs,
    lossPct,
    savePct,
    passPct,
    errPct: 100 - passPct,
    aerialPct,
    tacklePct,
    clearAvg,
    foulsAvg,
    cardsCnt,
    thruCnt: 3 + (h3 % 4),
    pressCnt: 3 + (h2 % 4),
    turnCnt: 4 + (h3 % 4),
    flank,
    cbSide,
    fit,
    formation,
    styleName,
  };

  const weatherSrcCounts: Record<MatchWeather, number> = { rain: 3, heat: 3, wind: 3, sunny: 2 };
  const timeSources: string[] = [];
  for (let i = 0; i < 10; i++) timeSources.push(t(`scout.dos.ts.${i}`, dosVars));
  if (weather) {
    const cnt = weatherSrcCounts[weather];
    for (let i = 0; i < cnt; i++) timeSources.push(t(`scout.dos.w_src.${weather}.${i}`));
    if (weather !== 'sunny') {
      for (let i = 0; i < cnt; i++) timeSources.push(t(`scout.dos.w_src.${weather}.${i}`));
    }
  }

  const sitIdx = h2 % 7;
  let sitKey = `scout.dos.${group}.sit.${sitIdx}`;
  if (group === 'CB' && sitIdx === 4) sitKey = age >= 30 ? 'scout.dos.CB.sit.4_vet' : 'scout.dos.CB.sit.4_std';
  else if (group === 'CB' && sitIdx === 6) sitKey = fit < 84 ? 'scout.dos.CB.sit.6_fit' : 'scout.dos.CB.sit.6_std';
  else if (group === 'MID' && sitIdx === 5) sitKey = fit < 84 ? 'scout.dos.MID.sit.5_fit' : 'scout.dos.MID.sit.5_std';

  const effectsList: string[] = [];
  for (let i = 0; i < 6; i++) effectsList.push(t(`scout.dos.${group}.eff.${i}`));
  if (weather) {
    const wEff = t(`scout.dos.w_eff.${weather}.${group}`);
    effectsList.push(wEff, wEff);
  }

  const src = timeSources[h1 % timeSources.length];
  const sit = t(sitKey, dosVars);
  const met = t(`scout.dos.${group}.met.${h3 % 7}`, dosVars);
  const eff = effectsList[h4 % effectsList.length];

  return t(`scout.dos.pat.${h5 % 3}`, { src, sit, met, eff });
}

export function buildTacticalWeaknesses(
  opp: LeagueClub,
  roundSeed = 1,
  weather?: MatchWeather
): TacticalWeaknessNode[] {
  const slots = FORMATIONS[opp.formation] ?? FORMATIONS['4-4-2'];
  const sqMap = new Map(opp.squad.map(p => [p.id, p]));
  const lineOf = (role: string): TacticalPitchLine => {
    if (role === 'GK' || ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(role)) return 'DEF';
    if (['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(role)) return 'MID';
    return 'ATT';
  };

  const scored: Array<{
    oppSlotIdx: number;
    player: DraftPlayer;
    role: string;
    line: TacticalPitchLine;
    score: number;
    title: string;
    detail: string;
    dossierClue: string;
    rewardZone: 'ATT' | 'MID' | 'DEF';
  }> = [];

  for (let i = 0; i < slots.length; i++) {
    const pl = sqMap.get(opp.starterIds[i]) ?? opp.squad[i];
    if (!pl) continue;
    const role = slots[i].role;
    const line = lineOf(role);
    const fit = Math.round(pl.fitness ?? 100);
    const a = pl.attributes;
    const noise = ((opp.name.charCodeAt(0) * 13 + i * 19 + pl.ca * 7 + roundSeed * 5) % 11) * 0.6;

    let score = noise;
    let title = t('scout.tw.def_title');
    let detail = t('scout.tw.def_detail', { role, name: getPlayerDisplayName(pl) });
    let rewardZone: 'ATT' | 'MID' | 'DEF' = line === 'DEF' ? 'ATT' : line === 'MID' ? 'MID' : 'DEF';
    let group: ClueRoleGroup = 'MID';

    const seed = Math.abs(
      opp.name.charCodeAt(0) * 29 +
      (opp.name.charCodeAt(opp.name.length - 1) || 7) * 13 +
      i * 37 +
      pl.shirtNumber * 11 +
      pl.ca * 3 +
      roundSeed * 23
    );
    const flankText = slots[i].baseY < 26 ? t('scout.tw.flank_l') : slots[i].baseY > 42 ? t('scout.tw.flank_r') : t('scout.tw.flank_c');
    const cbSide = slots[i].baseY < 30 ? t('scout.tw.cb_l') : slots[i].baseY > 38 ? t('scout.tw.cb_r') : t('scout.tw.cb_c');

    if (role === 'GK') {
      group = 'GK';
      score += Math.max(0, 76 - a.goalkeeping) * 1.15 + Math.max(0, 72 - a.positioning) * 0.45;
      title = t('scout.tw.gk_title');
      detail = t('scout.tw.gk_detail', { gk: a.goalkeeping, pos: a.positioning });
      rewardZone = 'ATT';
    } else if (role === 'CB') {
      group = 'CB';
      if (a.pace <= a.defending) {
        score += Math.max(0, 74 - a.pace) * 1.25;
        title = t('scout.tw.cb_pace_title');
        detail = t('scout.tw.cb_pace_detail', { pace: a.pace, def: a.defending });
      } else {
        score += Math.max(0, 74 - a.defending) * 1.2;
        title = t('scout.tw.cb_def_title');
        detail = t('scout.tw.cb_def_detail', { def: a.defending, comp: a.composure });
      }
      rewardZone = 'ATT';
    } else if (['LB', 'RB', 'LWB', 'RWB'].includes(role)) {
      group = 'FB';
      score += Math.max(0, 90 - fit) * 0.9 + Math.max(0, 74 - a.defending) * 1.1;
      title = fit < 82 ? t('scout.tw.fb_fit_title') : t('scout.tw.fb_space_title');
      detail = t('scout.tw.fb_detail', { fit, def: a.defending });
      rewardZone = 'ATT';
    } else if (line === 'MID') {
      group = 'MID';
      score += Math.max(0, 74 - a.composure) * 1.15 + Math.max(0, 74 - a.passing) * 0.85;
      title = a.composure <= a.passing ? t('scout.tw.mid_comp_title') : t('scout.tw.mid_pass_title');
      detail = t('scout.tw.mid_detail', { pass: a.passing, comp: a.composure });
      rewardZone = 'MID';
    } else {
      group = 'ATT';
      score += Math.max(0, 74 - a.composure) * 0.9 + (pl.ca >= 66 ? 12 : 4);
      title = pl.ca >= 68 ? t('scout.tw.att_iso_title') : t('scout.tw.att_link_title');
      detail = t('scout.tw.att_detail', { shot: a.shooting, comp: a.composure });
      rewardZone = 'DEF';
    }
    if (fit < 78) score += 10;
    const dossierClue = composeTacticalDossierClue({
      group,
      flank: flankText,
      cbSide,
      fit,
      age: pl.age,
      formation: opp.formation,
      styleName: TACTICAL_PRESETS[opp.style]?.name ?? tStyleName(opp.style),
      weather,
      seed,
    });

    scored.push({ oppSlotIdx: i, player: pl, role, line, score, title, detail, dossierClue, rewardZone });
  }

  scored.sort((a, b) => b.score - a.score);

  const picked: typeof scored = [];
  const usedLines = new Set<TacticalPitchLine>();
  for (const item of scored) {
    if (picked.length >= 3) break;
    if (!usedLines.has(item.line)) {
      picked.push(item);
      usedLines.add(item.line);
    }
  }
  for (const item of scored) {
    if (picked.length >= 3) break;
    if (!picked.some(p => p.oppSlotIdx === item.oppSlotIdx)) {
      picked.push(item);
    }
  }

  const zoneLabel = (z: 'ATT' | 'MID' | 'DEF') => t(`astro.zone.${z}`);
  const rewardTemplates: Array<{ type: TacticalWeaknessNode['rewardType']; summary: (z: 'ATT' | 'MID' | 'DEF') => string }> = [
    { type: 'discount_zone', summary: z => t('scout.tw.rew_disc', { zone: zoneLabel(z) }) },
    { type: 'bonus_tp', summary: () => t('scout.tw.rew_tp') },
    { type: 'skill_overclock', summary: () => t('scout.tw.rew_oc') },
  ];

  return picked.slice(0, 3).map((item, idx) => {
    const tpl = rewardTemplates[idx % rewardTemplates.length];
    return {
      id: `tw_${opp.id}_${item.oppSlotIdx}`,
      oppSlotIdx: item.oppSlotIdx,
      playerId: item.player.id,
      playerName: getPlayerDisplayName(item.player),
      shirtNumber: item.player.shirtNumber,
      role: item.role,
      line: item.line,
      weaknessTitle: item.title,
      weaknessDetail: item.detail,
      dossierClue: item.dossierClue,
      envelopeOpened: false,
      rewardZone: item.rewardZone,
      rewardType: tpl.type,
      rewardSummary: tpl.summary(item.rewardZone),
      hit: false,
    };
  });
}

export function buildUserScoutTokens(userClub: LeagueClub): ScoutBoardUserToken[] {
  const sqMap = new Map(userClub.squad.map(p => [p.id, p]));
  const starters = userClub.starterIds.map(id => sqMap.get(id)).filter((p): p is DraftPlayer => !!p);
  const pool = starters.length >= 4 ? starters : userClub.squad;
  const used = new Set<string>();

  const pickBest = (
    roles: string[],
    scoreFn: (p: DraftPlayer) => number
  ): DraftPlayer | undefined => {
    const preferred = pool.filter(p => !used.has(p.id) && roles.includes(p.role)).sort((a, b) => scoreFn(b) - scoreFn(a))[0];
    const chosen = preferred ?? pool.filter(p => !used.has(p.id) && p.role !== 'GK').sort((a, b) => scoreFn(b) - scoreFn(a))[0] ?? pool.find(p => !used.has(p.id));
    if (chosen) used.add(chosen.id);
    return chosen;
  };

  const winger = pickBest(['LW', 'RW', 'LM', 'RM', 'LWB', 'RWB'], p => p.attributes.pace * 1.3 + p.attributes.dribbling);
  const striker = pickBest(['ST', 'CAM', 'LW', 'RW'], p => p.attributes.shooting * 1.3 + p.attributes.pace * 0.7);
  const midCore = pickBest(['CM', 'CAM', 'CDM'], p => p.attributes.passing * 1.2 + p.attributes.composure);
  const defAnchor = pickBest(['CDM', 'CB', 'LB', 'RB'], p => p.attributes.defending * 1.3 + p.attributes.strength * 0.5);

  const toToken = (p: DraftPlayer | undefined, slotTag: ScoutBoardUserToken['slotTag'], topStatLabel: string): ScoutBoardUserToken | null => {
    if (!p) return null;
    return {
      playerId: p.id,
      playerName: getPlayerDisplayName(p),
      shirtNumber: p.shirtNumber,
      role: p.role,
      ca: p.ca,
      slotTag,
      attrs: {
        pace: p.attributes.pace,
        shooting: p.attributes.shooting,
        passing: p.attributes.passing,
        defending: p.attributes.defending,
        composure: p.attributes.composure,
      },
      topStatLabel,
    };
  };

  const out: ScoutBoardUserToken[] = [];
  const t1 = toToken(winger, t('scout.slot.winger'), `${tAttrShort('pace')}${winger ? winger.attributes.pace : 70}`);
  const t2 = toToken(striker, t('scout.slot.striker'), `${tAttrShort('shooting')}${striker ? striker.attributes.shooting : 70}`);
  const t3 = toToken(midCore, t('scout.slot.mid'), `${tAttrShort('passing')}${midCore ? midCore.attributes.passing : 70}`);
  const t4 = toToken(defAnchor, t('scout.slot.def'), `${tAttrShort('defending')}${defAnchor ? defAnchor.attributes.defending : 70}`);
  if (t1) out.push(t1);
  if (t2) out.push(t2);
  if (t3) out.push(t3);
  if (t4) out.push(t4);
  return out;
}

export function evaluateScoutMatchup(
  userToken: ScoutBoardUserToken,
  oppToken: ScoutBoardOppToken,
  oppDebuffLabel?: string
): ScoutMatchupLink {
  const myVal = userToken.attrs[oppToken.counterAttr];
  const oppVal = oppToken.statValue;
  const diff = myVal - oppVal;
  const diffStr = diff >= 0 ? `+${diff}` : `${diff}`;
  const compareText = `${oppToken.counterAttrLabel} ${myVal} vs ${oppVal} (${diffStr})`;
  const zoneLabel = t(`astro.zone.${oppToken.rewardZone}`);
  const isMidPivot = userToken.slotTag === t('scout.slot.mid') || userToken.slotTag === '\u4e2d\u573a\u67a2';
  const isDefShield = userToken.slotTag === t('scout.slot.def') || userToken.slotTag === '\u9632\u7ebf\u76fe';

  if (oppToken.kind === 'smoke') {
    return {
      userPlayerId: userToken.playerId,
      userPlayerName: userToken.playerName,
      oppZoneId: oppToken.zoneId,
      oppPlayerName: oppToken.playerName,
      outcome: 'smoke_trap',
      headline: t('scout.eval.smoke_hl'),
      compareText,
      rewardSummary: t('scout.eval.smoke_rew'),
    };
  }

  if (oppToken.kind === 'weakness') {
    if (oppToken.zoneId === 'midfield' && (isMidPivot || diff >= 0)) {
      return {
        userPlayerId: userToken.playerId,
        userPlayerName: userToken.playerName,
        oppZoneId: oppToken.zoneId,
        oppPlayerName: oppToken.playerName,
        outcome: 'overclock',
        headline: t('scout.eval.oc_hl'),
        compareText,
        rewardSummary: t('scout.eval.oc_rew'),
        discountZone: 'MID',
        skillOverclock: true,
      };
    }
    return {
      userPlayerId: userToken.playerId,
      userPlayerName: userToken.playerName,
      oppZoneId: oppToken.zoneId,
      oppPlayerName: oppToken.playerName,
      outcome: 'exploit',
      headline: diff >= 6 ? t('scout.eval.exp_hl_big') : t('scout.eval.exp_hl_std'),
      compareText,
      rewardSummary: t('scout.eval.exp_rew', { zone: zoneLabel, debuff: oppDebuffLabel ?? t('scout.eval.exp_debuff_fb') }),
      discountZone: oppToken.rewardZone,
    };
  }

  if (oppToken.kind === 'threat') {
    const isGoodMarker = isDefShield || isMidPivot || userToken.attrs.defending >= oppVal - 5;
    if (isGoodMarker) {
      return {
        userPlayerId: userToken.playerId,
        userPlayerName: userToken.playerName,
        oppZoneId: oppToken.zoneId,
        oppPlayerName: oppToken.playerName,
        outcome: 'lockdown',
        headline: t('scout.eval.lock_hl'),
        compareText: t('scout.eval.lock_cmp', { my: userToken.attrs.defending, opp: oppVal }),
        rewardSummary: t('scout.eval.lock_rew'),
        bonusStartTp: 1,
      };
    }
    return {
      userPlayerId: userToken.playerId,
      userPlayerName: userToken.playerName,
      oppZoneId: oppToken.zoneId,
      oppPlayerName: oppToken.playerName,
      outcome: 'clash',
      headline: t('scout.eval.threat_hl'),
      compareText,
      rewardSummary: t('scout.eval.threat_rew'),
    };
  }

  if (diff >= 4) {
    return {
      userPlayerId: userToken.playerId,
      userPlayerName: userToken.playerName,
      oppZoneId: oppToken.zoneId,
      oppPlayerName: oppToken.playerName,
      outcome: 'exploit',
      headline: t('scout.eval.dom_hl'),
      compareText,
      rewardSummary: t('scout.eval.dom_rew', { zone: zoneLabel }),
      discountZone: oppToken.rewardZone,
    };
  }
  return {
    userPlayerId: userToken.playerId,
    userPlayerName: userToken.playerName,
    oppZoneId: oppToken.zoneId,
    oppPlayerName: oppToken.playerName,
    outcome: 'clash',
    headline: t('scout.eval.even_hl'),
    compareText,
    rewardSummary: t('scout.eval.even_rew'),
  };
}
