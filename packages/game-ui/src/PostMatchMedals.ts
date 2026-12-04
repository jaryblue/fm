/**
 * 赛后 32 枚策略高光勋章评估引擎（纯派生计算，零存档结构变更）
 * 与 docs/POSTMATCH_MEDALS_32_ART_PROMPTS.md 及 scripts/slice_medal_sheets.py 严格 1-to-1 对齐
 * 严格使用 THEME.* 令牌，零硬编码十六进制色值
 */

import { MatchState } from '../../engine/src/types';
import { t as tr } from '../../core/src/i18n';
import { getClubDisplayName } from '../../core/src/regions';
import { LeagueClub } from '../../core/src/types';
import { THEME } from './Theme';
import { IconName } from './VectorIcons';

export type PostMatchMedalTier = 'gold' | 'silver' | 'grit';

export type PostMatchMedalId =
  // Sheet 1: 剧情逆转 & 球探破绽（上）
  | 'late_winner'
  | 'comeback'
  | 'super_comeback'
  | 'blitz_start'
  | 'ten_men_win'
  | 'giant_killer'
  | 'exploit_goal'
  | 'exploit_surge'
  // Sheet 2: 破绽（下）、临场调度 & 进攻火力
  | 'exploit_dribble'
  | 'exploit_tackle'
  | 'ult_clutch'
  | 'sub_impact'
  | 'hattrick'
  | 'brace'
  | 'goal_feast'
  | 'clinical'
  // Sheet 3: 进攻招式、战术联动 & 铁血防线（上）
  | 'long_ranger'
  | 'set_piece'
  | 'tiki_taka'
  | 'chem_link'
  | 'trait_surge'
  | 'playmaker'
  | 'iron_lungs'
  | 'clean_sheet'
  // Sheet 4: 防线（下）& 虽败犹荣 / 惜平
  | 'gk_wall'
  | 'bus_parked'
  | 'clean_game'
  | 'valiant_lead'
  | 'valiant_close'
  | 'tactical_edge'
  | 'heroic_draw'
  | 'unlucky_xg';

export interface PostMatchMedalAward {
  id: PostMatchMedalId;
  title: string;
  metric: string;
  tier: PostMatchMedalTier;
  priority: number;
  accent: string;
  icon: IconName;
}

export interface PostMatchMedalEvaluation {
  medals: PostMatchMedalAward[];
  totalEarned: number;
  isValiantLoss: boolean;
  wasLeading: boolean;
}

export interface EvaluateMedalsOptions {
  myRank?: number;
  oppRank?: number;
  maxMedals?: number;
}

/**
 * 从单场 MatchState 评估并筛选优先级最高的 Top N（默认 3）枚赛后策略高光勋章。
 * 所有判断均基于现有 MatchState 字段，无需修改存档 schema。
 */
export function evaluatePostMatchMedals(
  m: MatchState,
  club: LeagueClub,
  opts: EvaluateMedalsOptions = {}
): PostMatchMedalEvaluation {
  const userIsHome =
    m.homeName === club.name ||
    m.homeName === club.nameEn ||
    m.homeName === getClubDisplayName(club);
  const userSide: 'home' | 'away' = userIsHome ? 'home' : 'away';

  const myGoals = userIsHome ? m.homeScore : m.awayScore;
  const oppGoals = userIsHome ? m.awayScore : m.homeScore;
  const isWin = myGoals > oppGoals;
  const isDraw = myGoals === oppGoals;
  const isLoss = myGoals < oppGoals;

  const mySt = userIsHome ? m.stats.home : m.stats.away;
  const oppSt = userIsHome ? m.stats.away : m.stats.home;
  const totPoss = Math.max(1, mySt.possessionTicks + oppSt.possessionTicks);
  const myPoss = Math.round((mySt.possessionTicks / totPoss) * 100);
  const passAccPct = mySt.passes > 0 ? Math.round((mySt.passesSuccess / mySt.passes) * 100) : 0;
  const myDef = mySt.tackles + mySt.interceptions;

  // 逐球回放：追踪领先、最大落后分差、首球时间、绝杀时间
  let runMy = 0;
  let runOpp = 0;
  let wasLeading = false;
  let maxDeficit = 0;
  let firstUserGoalMin = 999;
  let lastUserGoalMin = 0;
  let hadLateWinnerTag = false;

  for (const ev of m.events) {
    if (ev.type !== 'goal') continue;
    if (ev.team === userSide) {
      runMy++;
      if (ev.minute < firstUserGoalMin) firstUserGoalMin = ev.minute;
      if (ev.minute > lastUserGoalMin) lastUserGoalMin = ev.minute;
      if (ev.narrativeTag === 'LATE_WINNER') hadLateWinnerTag = true;
    } else {
      runOpp++;
    }
    if (runMy > runOpp) wasLeading = true;
    if (runOpp - runMy > maxDeficit) maxDeficit = runOpp - runMy;
  }

  // 统计我方所有出场球员个人高光
  const seenIds = new Set<string>();
  const allUserPlayers = [...m.players, ...(m.subbedOutPlayers ?? [])].filter(p => {
    if (p.team !== userSide || seenIds.has(p.id)) return false;
    seenIds.add(p.id);
    return true;
  });

  let maxPlayerGoals = 0;
  let maxPlayerAssists = 0;
  let subGoalContrib = 0;
  let hadUserRedCard = mySt.redCards > 0;

  for (const p of allUserPlayers) {
    const ms = p.matchStats;
    if (ms.goals > maxPlayerGoals) maxPlayerGoals = ms.goals;
    if (ms.assists > maxPlayerAssists) maxPlayerAssists = ms.assists;
    if (p.subbedIn && (ms.goals > 0 || ms.assists > 0)) {
      subGoalContrib += ms.goals + ms.assists;
    }
    if (p.redCard) hadUserRedCard = true;
  }

  const es = m.scoutExploitStats;
  const ts = m.tacticalStats;
  const scoutHits = es
    ? es.targetedTackles + es.targetedBeatDefenders + es.targetedPasses + es.targetedShots
    : (ts?.scoutCounters ?? 0);
  const totalSkillUses = m.skillUses
    ? Object.values(m.skillUses).reduce((sum, n) => sum + (n || 0), 0)
    : 0;
  const longShotGoals = mySt.attackGoalPatterns?.long_shot ?? 0;
  const setPieceGoals =
    (mySt.attackGoalPatterns?.set_piece ?? 0) + (mySt.attackGoalPatterns?.penalty ?? 0);

  const isValiantLoss =
    isLoss &&
    (wasLeading ||
      oppGoals - myGoals === 1 ||
      scoutHits >= 2 ||
      mySt.xG > oppSt.xG ||
      mySt.shotsOnTarget >= oppSt.shotsOnTarget);

  const raw: PostMatchMedalAward[] = [];
  const push = (
    id: PostMatchMedalId,
    tier: PostMatchMedalTier,
    priority: number,
    metric: string,
    accent: string,
    icon: IconName
  ) => {
    raw.push({
      id,
      title: tr(`pm.m32_${id}`),
      metric,
      tier,
      priority,
      accent,
      icon,
    });
  };

  // ==================== Sheet 1: 剧情逆转 & 球探破绽（上） ====================
  if (isWin && ((lastUserGoalMin >= 85 && myGoals - oppGoals === 1) || hadLateWinnerTag)) {
    push('late_winner', 'gold', 100, `${Math.max(85, lastUserGoalMin)}'`, THEME.GOLD_LIGHT, 'bolt');
  }
  if (isWin && maxDeficit >= 2) {
    push('super_comeback', 'gold', 99, `-${maxDeficit} → W`, THEME.GOLD_HOT, 'trophy');
  } else if (isWin && maxDeficit === 1) {
    push('comeback', 'gold', 94, `-1 → W`, THEME.GOLD_LIGHT, 'trophy');
  }
  if (firstUserGoalMin <= 10) {
    push('blitz_start', 'silver', 74, `${firstUserGoalMin}'`, THEME.LIME, 'bolt');
  }
  if (isWin && hadUserRedCard) {
    push('ten_men_win', 'grit', 96, '10v11', THEME.VERMILION, 'shield');
  }
  const myRank = opts.myRank ?? 0;
  const oppRank = opts.oppRank ?? 0;
  if (isWin && myRank > 0 && oppRank > 0 && myRank - oppRank >= 4) {
    push('giant_killer', 'gold', 92, `#${myRank} > #${oppRank}`, THEME.GOLD_LIGHT, 'sword');
  }
  if (es && es.exploitGoals > 0) {
    push('exploit_goal', 'gold', 91, `×${es.exploitGoals}`, THEME.LIME, 'bolt');
  } else if (scoutHits >= 4) {
    push('exploit_surge', 'silver', 80, `×${scoutHits}`, THEME.LIME, 'bolt');
  }

  // ==================== Sheet 2: 破绽（下）、临场调度 & 进攻火力 ====================
  if (es && es.targetedBeatDefenders >= 2) {
    push('exploit_dribble', 'silver', 76, `×${es.targetedBeatDefenders}`, THEME.LIME, 'stat_pace');
  }
  if (es && es.targetedTackles >= 2) {
    push('exploit_tackle', 'silver', 76, `×${es.targetedTackles}`, THEME.COBALT, 'stat_def');
  }
  if (!isLoss && totalSkillUses >= 2) {
    push('ult_clutch', 'gold', 84, `×${totalSkillUses}`, THEME.GOLD_LIGHT, 'sparkle');
  }
  if (subGoalContrib >= 1) {
    push('sub_impact', 'silver', 86, `+${subGoalContrib} G/A`, THEME.COBALT, 'refresh');
  }
  if (maxPlayerGoals >= 3) {
    push('hattrick', 'gold', 97, `×${maxPlayerGoals}`, THEME.GOLD_HOT, 'ball');
  } else if (maxPlayerGoals === 2) {
    push('brace', 'silver', 78, '×2', THEME.GOLD_LIGHT, 'ball');
  }
  if (myGoals >= 4 || (myGoals >= 3 && myGoals - oppGoals >= 2)) {
    push('goal_feast', 'gold', 88, `${myGoals}:${oppGoals}`, THEME.FLAME_LIGHT, 'sword');
  }
  if (myGoals >= 2 && myGoals - mySt.xG >= 0.8) {
    push('clinical', 'gold', 82, `+${(myGoals - mySt.xG).toFixed(1)} xG`, THEME.GOLD_LIGHT, 'stat_shoot');
  }

  // ==================== Sheet 3: 进攻招式、战术联动 & 铁血防线（上） ====================
  if (longShotGoals >= 1) {
    push('long_ranger', 'gold', 83, `×${longShotGoals}`, THEME.FLAME_LIGHT, 'stat_shoot');
  }
  if (setPieceGoals >= 1) {
    push('set_piece', 'silver', 75, `×${setPieceGoals}`, THEME.BLUE_LIGHT, 'ball');
  }
  if (mySt.passes >= 40 && passAccPct >= 84 && myPoss >= 56) {
    push('tiki_taka', 'silver', 79, `${passAccPct}%`, THEME.BLUE_LIGHT, 'stat_pass');
  }
  if ((ts?.chemPasses ?? 0) >= 3) {
    push('chem_link', 'gold', 81, `×${ts!.chemPasses}`, THEME.COBALT, 'link');
  }
  if ((ts?.traitTriggers ?? 0) >= 12) {
    push('trait_surge', 'gold', 80, `×${ts!.traitTriggers}`, THEME.PURPLE, 'sparkle');
  }
  if (maxPlayerAssists >= 2) {
    push('playmaker', 'silver', 77, `×${maxPlayerAssists}`, THEME.LIME, 'stat_assist');
  }
  if (mySt.distanceKm >= 105 || mySt.distanceKm - oppSt.distanceKm >= 6) {
    push('iron_lungs', 'grit', 72, `${mySt.distanceKm.toFixed(0)} km`, THEME.BRASS, 'stat_fit');
  }
  if (oppGoals === 0 && (isWin || mySt.saves >= 3)) {
    push('clean_sheet', 'gold', 87, `${myGoals}:0`, THEME.LIME, 'shield');
  }

  // ==================== Sheet 4: 防线（下）& 虽败犹荣 / 惜平 ====================
  if (mySt.saves >= 5 || (mySt.saves >= 4 && oppGoals <= 1)) {
    push('gk_wall', 'gold', 85, `×${mySt.saves}`, THEME.GOLD_LIGHT, 'stat_gk');
  }
  if (!isLoss && myPoss <= 42 && myDef >= 16) {
    push('bus_parked', 'grit', 89, `${myPoss}% · ${myDef}`, THEME.BRASS, 'shield');
  }
  if (mySt.yellowCards === 0 && mySt.redCards === 0 && mySt.fouls <= 6) {
    push('clean_game', 'silver', 70, '0Y / 0R', THEME.BLUE_LIGHT, 'check');
  }
  if (isLoss && wasLeading) {
    push('valiant_lead', 'grit', 90, `${myGoals}:${oppGoals}`, THEME.BRASS, 'shield');
  } else if (isLoss && oppGoals - myGoals === 1) {
    push('valiant_close', 'grit', 86, `${myGoals}:${oppGoals}`, THEME.BRASS, 'shield');
  }
  if (isLoss && (mySt.xG > oppSt.xG + 0.15 || mySt.shotsOnTarget > oppSt.shotsOnTarget)) {
    push('tactical_edge', 'silver', 83, `xG ${mySt.xG.toFixed(1)}`, THEME.GOLD_LIGHT, 'star');
  }
  if (isDraw && (maxDeficit >= 1 || (oppRank > 0 && myRank - oppRank >= 4) || oppSt.xG > mySt.xG + 0.5)) {
    push('heroic_draw', 'grit', 84, `${myGoals}:${oppGoals}`, THEME.BRASS, 'shield');
  }
  if (!isWin && mySt.xG - myGoals >= 1.0) {
    push('unlucky_xg', 'grit', 85, `xG ${mySt.xG.toFixed(1)}`, THEME.VERMILION, 'stat_shoot');
  }

  raw.sort((a, b) => b.priority - a.priority);
  const maxMedals = opts.maxMedals ?? 3;

  return {
    medals: raw.slice(0, maxMedals),
    totalEarned: raw.length,
    isValiantLoss,
    wasLeading,
  };
}
