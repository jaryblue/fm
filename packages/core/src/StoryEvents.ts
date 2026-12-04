/**
 * 赛季故事线引擎（V6 3 选 1 深度融合版）
 * - 开局简报：保留系统发放 1 份简报（S1 固定老将告别，S2+ 按阵容资格校验抽取）
 * - 3 幕主线章节卡：不锁固定轮次，按真实赛况、积分榜位次、对手纸面战力与球员成长/体能数值动态触发，
 *   以「剧本主线 · 第 X 幕」A/B/C 档案卡形式融入赛后 3 选 1 第 3 槽位。
 * - 严谨防护：赛季初 R1-R2 不用积分榜判强弱（改用纸面战力）、9~34 轮动态缩放阈值、
 *   顺逆双轨完备覆盖、卖人/轮换退化兜底、里程碑轮顺延不撞车。
 */

import { MatchState, PlayerAttributes } from '../../engine/src/types';
import { TRAIT_ID } from '../../engine/src/traitIds';
import type { MemoryEventResolveHelpers } from './PostMatchMemoryEvents';
import { computeWeightedCA } from './PlayerPool';
import { formatAmount, isCJKLocale, t, tTrait } from './i18n';
import { getClubDisplayName, getPlayerDisplayName } from './regions';
import {
  DelayedRewardTag,
  DraftPlayer,
  FixtureMatch,
  LeagueClub,
  LeagueSaveState,
  PendingStoryEvent,
  PostMatchRewardOption,
  SeasonStoryline,
  SeasonStoryProgressState,
  StandingRow,
} from './types';

export type StoryResolveHelpers = Pick<
  MemoryEventResolveHelpers,
  | 'addClubFunds'
  | 'spendClubFunds'
  | 'addMeta'
  | 'addPrepActions'
  | 'addScoutIntel'
  | 'addDelayedTag'
  | 'grantRelicOrUpgrade'
  | 'grantRandomEnchant'
  | 'pushEventNews'
>;

const STORY_ART_MAP: Record<SeasonStoryline['id'], string> = {
  veteran: 'relic_captain_armband',
  underdog: 'relic_comeback_gene',
  revenge: 'event_hairdryer',
  wonderkid: 'event_floodlight_youth',
};

export function createOpeningBriefing(
  storyline: SeasonStoryline,
  clubName: string
): PendingStoryEvent {
  const rivalName = storyline.rivalClubName ?? t('story.rival_fallback');
  const bodies: Record<SeasonStoryline['id'], string> = {
    underdog: t('story.brief.underdog', { club: clubName }),
    revenge: t('story.brief.revenge', { club: clubName, rival: rivalName }),
    veteran: t('story.brief.veteran'),
    wonderkid: t('story.brief.wonderkid', { club: clubName }),
  };

  return {
    id: `story_brief_${storyline.id}`,
    kind: 'briefing',
    round: 1,
    badge: t('story.brief.badge', { title: storyline.title }),
    title: t('story.brief.title', { club: clubName }),
    body: bodies[storyline.id],
    artId: STORY_ART_MAP[storyline.id],
    options: [
      {
        id: 'confirm_start',
        label: t('story.brief.cta'),
        effectDesc: storyline.description,
      },
    ],
  };
}

export function createInitialSeasonStoryState(
  storyline: SeasonStoryline,
  squad: DraftPlayer[] = []
): SeasonStoryProgressState {
  const u23StartCaMap: Record<string, number> = {};
  for (const p of squad) {
    if (p.age <= 23) u23StartCaMap[p.id] = p.ca;
  }
  return {
    storylineId: storyline.id,
    act: 0,
    choicesMade: [],
    top4PointsEarned: 0,
    veteranGoalInvolvements: 0,
    veteranApps: 0,
    u23GoalInvolvements: 0,
    u23Apps: 0,
    u23StartCaMap,
    rivalFirstMatchPlayed: false,
    rivalFirstMatchWon: false,
    rivalSecondMatchPlayed: false,
    winStreak: 0,
    winlessStreak: 0,
    last3RoundPoints: [],
    beatTop4ThisRound: false,
    beatRivalThisRound: false,
    nextOppIsRival: false,
  };
}

function getClubPaperStrength(club: LeagueClub): number {
  if (!club.squad.length) return 45;
  const top11 = [...club.squad].sort((a, b) => b.ca - a.ca).slice(0, 11);
  return top11.reduce((s, p) => s + p.ca, 0) / top11.length;
}

export interface EvaluateStoryMatchContext {
  state: LeagueSaveState;
  club: LeagueClub;
  fixture: FixtureMatch;
  matchResult: MatchState;
  standings: StandingRow[];
  totalRounds: number;
  completedRound: number;
  userWon: boolean;
  userDrew: boolean;
  myGoals: number;
  oppGoals: number;
  userSide: 'home' | 'away';
  nextOpponentClubId?: string;
}

/**
 * 每场赛后执行一次严谨的动态数值扫描，更新计数并判定是否命中当前幕（Act 1 / 2 / 3）触发条件。
 */
export function evaluateSeasonStoryAfterMatch(ctx: EvaluateStoryMatchContext): void {
  const { state, club, fixture, matchResult, standings, totalRounds, completedRound, userWon, userDrew, myGoals, oppGoals, userSide } = ctx;
  const storyline = state.storyline;
  if (!storyline) return;

  if (!state.seasonStoryState || state.seasonStoryState.storylineId !== storyline.id) {
    state.seasonStoryState = createInitialSeasonStoryState(storyline, club.squad);
  }
  const ss = state.seasonStoryState;

  // 补齐新入队 U23 的初始 CA 快照
  ss.u23StartCaMap = ss.u23StartCaMap ?? {};
  for (const p of club.squad) {
    if (p.age <= 23 && ss.u23StartCaMap[p.id] === undefined) {
      ss.u23StartCaMap[p.id] = p.ca;
    }
  }

  // 冷却递减
  if ((ss.cooldownRounds ?? 0) > 0) {
    ss.cooldownRounds = Math.max(0, (ss.cooldownRounds ?? 0) - 1);
  }

  // 更新基础胜负/近3轮得分记录
  const ptsThisMatch = userWon ? 3 : userDrew ? 1 : 0;
  ss.winStreak = userWon ? (ss.winStreak ?? 0) + 1 : 0;
  ss.winlessStreak = userWon ? 0 : (ss.winlessStreak ?? 0) + 1;
  ss.last3RoundPoints = [...(ss.last3RoundPoints ?? []), ptsThisMatch].slice(-3);

  // 动态阈值（严格适配 9 轮短季 ~ 34 轮长季）
  const minRankRound = Math.max(2, Math.round(totalRounds * 0.22));
  const r2Min = Math.max(3, Math.round(totalRounds * 0.30));
  const r3Min = Math.max(5, Math.round(totalRounds * 0.60));
  const minGap = totalRounds <= 10 ? 1 : 2;

  const oppId = fixture.homeClubId === club.id ? fixture.awayClubId : fixture.homeClubId;
  const oppClub = state.clubs.find(c => c.id === oppId);
  const userRank = standings.findIndex(r => r.isUser) + 1;
  const oppRank = standings.findIndex(r => r.clubId === oppId) + 1;

  // 赛季初 R1..minRankRound 前用纸面战力判强队，之后结合积分榜前 4
  const clubsByStrength = [...state.clubs].sort((a, b) => getClubPaperStrength(b) - getClubPaperStrength(a));
  const top4StrengthIds = new Set(clubsByStrength.slice(0, Math.min(4, clubsByStrength.length)).map(c => c.id));
  const oppIsTop4 = completedRound < minRankRound
    ? top4StrengthIds.has(oppId)
    : (oppRank > 0 && oppRank <= 4) || top4StrengthIds.has(oppId);

  ss.beatTop4ThisRound = !!(userWon && oppIsTop4);
  if (oppIsTop4) {
    ss.top4PointsEarned = (ss.top4PointsEarned ?? 0) + ptsThisMatch;
  }

  // 宿敌判定
  const isRivalMatch = !!(storyline.rivalClubId && oppId === storyline.rivalClubId);
  ss.beatRivalThisRound = !!(isRivalMatch && userWon);
  ss.nextOppIsRival = !!(storyline.rivalClubId && ctx.nextOpponentClubId === storyline.rivalClubId);
  if (isRivalMatch) {
    if (!ss.rivalFirstMatchPlayed) {
      ss.rivalFirstMatchPlayed = true;
      ss.rivalFirstMatchWon = userWon;
    } else {
      ss.rivalSecondMatchPlayed = true;
    }
  }

  // 本场老将 & U23 表现统计
  const squadMap = new Map(club.squad.map(p => [p.id, p]));
  const playedIds = new Set<string>();
  const myPlayers = [...(matchResult.players ?? []), ...(matchResult.subbedOutPlayers ?? [])].filter(p => p.team === userSide);
  let vetGoalOrAssistThisMatch = false;
  let vetHighRatingThisMatch = false;
  let vetStartedThisMatch = false;
  let u23GoalOrAssistThisMatch = false;

  for (const mp of myPlayers) {
    if (playedIds.has(mp.id)) continue;
    playedIds.add(mp.id);
    const dp = squadMap.get(mp.id);
    if (!dp) continue;
    const ms = mp.matchStats;
    const ga = (ms.goals ?? 0) + (ms.assists ?? 0);
    const ratingEst = 6.0 + (userWon ? 0.4 : 0) + (ms.goals ?? 0) * 1.3 + (ms.assists ?? 0) * 0.8 + (ms.tackles + ms.interceptions) * 0.22 + (ms.saves ?? 0) * 0.4;
    if (dp.age >= 28) {
      ss.veteranApps = (ss.veteranApps ?? 0) + 1;
      ss.veteranGoalInvolvements = (ss.veteranGoalInvolvements ?? 0) + ga;
      if (!mp.subbedIn) vetStartedThisMatch = true;
      if (ga > 0) vetGoalOrAssistThisMatch = true;
      if (ratingEst >= 7.6) vetHighRatingThisMatch = true;
    }
    if (dp.age <= 23) {
      ss.u23Apps = (ss.u23Apps ?? 0) + 1;
      ss.u23GoalInvolvements = (ss.u23GoalInvolvements ?? 0) + ga;
      if (ga > 0) u23GoalOrAssistThisMatch = true;
    }
  }

  // 如果全部 3 幕已完成，或已有待弹出的幕次，不再覆盖
  if (ss.act >= 3 || ss.pendingAct) return;
  // 距上一幕间隔保护（防止连轮轰炸）
  if (ss.lastActRound !== undefined && completedRound - ss.lastActRound < minGap) return;

  const nextAct = (ss.act + 1) as 1 | 2 | 3;
  const trigger = (branch: 'surge' | 'crisis', reason: string) => {
    ss.pendingAct = nextAct;
    ss.pendingBranch = branch;
    ss.pendingReason = reason;
  };

  // ==================== 1. 告别故事 (veteran) ====================
  if (storyline.id === 'veteran') {
    const vets = club.squad.filter(p => p.age >= 28);
    const starterSet = new Set(club.starterIds);
    const tiredStarterVets = vets.filter(p => starterSet.has(p.id) && ((p.fitness ?? 100) < 75 || p.strainWarning));

    if (nextAct === 1 && completedRound >= 2) {
      if (vetGoalOrAssistThisMatch || vetHighRatingThisMatch) {
        trigger('surge', t('story.trig.vet1_surge'));
      } else if (vetStartedThisMatch && !userWon) {
        trigger('crisis', t('story.trig.vet1_crisis'));
      } else if (completedRound >= 3) {
        trigger(vets.length > 0 ? 'crisis' : 'surge', vets.length > 0 ? t('story.trig.vet1_bench') : t('story.trig.vet1_young'));
      }
    } else if (nextAct === 2 && completedRound >= r2Min) {
      const gaGoal = Math.max(3, Math.round(totalRounds * 0.25));
      if (tiredStarterVets.length >= 1) {
        trigger('crisis', t('story.trig.vet2_tired', { name: getPlayerDisplayName(tiredStarterVets[0]), fit: Math.round(tiredStarterVets[0].fitness ?? 70) }));
      } else if ((ss.veteranGoalInvolvements ?? 0) >= gaGoal || (ss.winStreak ?? 0) >= 3) {
        trigger('surge', t('story.trig.vet2_surge', { ga: ss.veteranGoalInvolvements ?? 0, streak: ss.winStreak ?? 0 }));
      } else if (completedRound >= r2Min + 2) {
        trigger('surge', t('story.trig.vet2_mid'));
      }
    } else if (nextAct === 3 && completedRound >= r3Min) {
      const halfRank = Math.ceil(standings.length / 2);
      const appGoal = Math.max(4, Math.round(totalRounds * 0.5));
      if (userRank <= halfRank && ((ss.veteranApps ?? 0) >= appGoal || (ss.veteranGoalInvolvements ?? 0) >= 4)) {
        trigger('surge', t('story.trig.vet3_surge', { rank: userRank }));
      } else if (userRank > halfRank) {
        trigger('crisis', t('story.trig.vet3_crisis', { rank: userRank }));
      } else if (completedRound >= Math.max(r3Min + 1, totalRounds - 2)) {
        trigger('surge', t('story.trig.vet3_end'));
      }
    }
    return;
  }

  // ==================== 2. 逆袭故事 (underdog) ====================
  if (storyline.id === 'underdog') {
    const top2Pts = standings[1]?.points ?? 0;
    const myPts = standings[userRank - 1]?.points ?? 0;
    const gapToTop2 = top2Pts - myPts;
    const recent3Pts = (ss.last3RoundPoints ?? []).reduce((a, b) => a + b, 0);

    if (nextAct === 1 && completedRound >= 2) {
      if (oppIsTop4 && (userWon || userDrew)) {
        trigger('surge', t('story.trig.ud1_surge', { opp: oppClub ? getClubDisplayName(oppClub) : t('story.trig.ud_strong_fb'), my: myGoals, og: oppGoals }));
      } else if ((ss.winlessStreak ?? 0) >= 2) {
        trigger('crisis', t('story.trig.ud1_crisis'));
      } else if (completedRound >= Math.max(3, minRankRound + 1)) {
        trigger(userWon ? 'surge' : 'crisis', userWon ? t('story.trig.ud1_mid_win') : t('story.trig.ud1_mid_loss'));
      }
    } else if (nextAct === 2 && completedRound >= r2Min) {
      if ((completedRound >= minRankRound && userRank <= 4) || (ss.top4PointsEarned ?? 0) >= 3) {
        trigger('surge', t('story.trig.ud2_surge', { rank: userRank, pts: ss.top4PointsEarned ?? 0 }));
      } else if (completedRound >= minRankRound && userRank > Math.ceil(standings.length / 2) && (userWon || oppGoals === 0)) {
        trigger('crisis', t('story.trig.ud2_crisis'));
      } else if (completedRound >= r2Min + 2) {
        trigger(userRank <= 4 ? 'surge' : 'crisis', t('story.trig.ud2_mid'));
      }
    } else if (nextAct === 3 && completedRound >= r3Min) {
      if ((userRank <= 2 || gapToTop2 <= 3) && Math.abs(myGoals - oppGoals) <= 1) {
        trigger('surge', t('story.trig.ud3_surge', { rank: userRank }));
      } else if (recent3Pts >= 5 || completedRound >= Math.max(r3Min + 1, totalRounds - 2)) {
        trigger(userRank <= 4 ? 'surge' : 'crisis', userRank <= 4 ? t('story.trig.ud3_end_top') : t('story.trig.ud3_end_bot'));
      }
    }
    return;
  }

  // ==================== 3. 复仇故事 (revenge) ====================
  if (storyline.id === 'revenge') {
    const rivalClubObj = state.clubs.find(c => c.id === storyline.rivalClubId);
    const rivalName = storyline.rivalClubName ?? (rivalClubObj ? getClubDisplayName(rivalClubObj) : t('story.rival_fallback'));
    const rivalRow = standings.find(r => r.clubId === storyline.rivalClubId);
    const myRow = standings.find(r => r.isUser);
    const ptsDiff = (myRow?.points ?? 0) - (rivalRow?.points ?? 0);

    if (nextAct === 1) {
      if (ss.nextOppIsRival) {
        trigger('surge', t('story.trig.rev1_next', { rival: rivalName }));
      } else if (ss.rivalFirstMatchPlayed) {
        trigger(ss.rivalFirstMatchWon ? 'surge' : 'crisis', t('story.trig.rev1_played'));
      } else if (completedRound >= minRankRound && ptsDiff >= 0) {
        trigger('surge', t('story.trig.rev1_ahead', { rival: rivalName }));
      } else if (completedRound >= Math.max(3, r2Min)) {
        trigger('crisis', t('story.trig.rev1_taunt', { rival: rivalName }));
      }
    } else if (nextAct === 2 && completedRound >= r2Min) {
      if (ss.rivalFirstMatchPlayed) {
        trigger(ss.rivalFirstMatchWon ? 'surge' : 'crisis', ss.rivalFirstMatchWon
          ? t('story.trig.rev2_won', { rival: rivalName })
          : t('story.trig.rev2_lost', { rival: rivalName }));
      } else if (completedRound >= r2Min + 2) {
        trigger(ptsDiff >= 0 ? 'surge' : 'crisis', t('story.trig.rev2_mid', { rival: rivalName, diff: ptsDiff >= 0 ? `+${ptsDiff}` : String(ptsDiff) }));
      }
    } else if (nextAct === 3 && completedRound >= r3Min) {
      if (ss.rivalSecondMatchPlayed || Math.abs(ptsDiff) <= 3 || completedRound >= Math.max(r3Min + 1, totalRounds - 2)) {
        trigger(ptsDiff >= 0 ? 'surge' : 'crisis', ptsDiff >= 0
          ? t('story.trig.rev3_ahead', { rival: rivalName })
          : t('story.trig.rev3_chase', { rival: rivalName }));
      }
    }
    return;
  }

  // ==================== 4. 新星故事 (wonderkid) ====================
  if (storyline.id === 'wonderkid') {
    const u23s = club.squad.filter(p => p.age <= 23);
    const u23GrowthList = u23s.map(p => ({ p, delta: p.ca - (ss.u23StartCaMap?.[p.id] ?? p.ca) }));
    const maxU23Growth = u23GrowthList.reduce((m, x) => Math.max(m, x.delta), 0);
    const grown2Count = u23GrowthList.filter(x => x.delta >= 2).length;
    const hasPoachOnU23 = (state.pendingPoachOffers ?? []).some(o => o.age <= 23);

    if (nextAct === 1 && completedRound >= 2) {
      if (u23GoalOrAssistThisMatch || maxU23Growth >= 2) {
        trigger('surge', t('story.trig.wk1_surge'));
      } else if (completedRound >= 3) {
        trigger('crisis', t('story.trig.wk1_crisis'));
      }
    } else if (nextAct === 2 && completedRound >= r2Min) {
      const appGoal = Math.max(3, Math.round(totalRounds * 0.3));
      if (hasPoachOnU23 || maxU23Growth >= 4) {
        trigger('surge', t('story.trig.wk2_surge', { ca: maxU23Growth }));
      } else if ((ss.u23Apps ?? 0) >= appGoal) {
        trigger(userWon ? 'surge' : 'crisis', t('story.trig.wk2_apps'));
      } else if (completedRound >= r2Min + 2) {
        trigger('crisis', t('story.trig.wk2_mid'));
      }
    } else if (nextAct === 3 && completedRound >= r3Min) {
      const gaGoal = Math.max(4, Math.round(totalRounds * 0.35));
      if (grown2Count >= 2 || (ss.u23GoalInvolvements ?? 0) >= gaGoal) {
        trigger('surge', t('story.trig.wk3_surge', { ga: ss.u23GoalInvolvements ?? 0 }));
      } else if (userWon || completedRound >= Math.max(r3Min + 1, totalRounds - 2)) {
        trigger('crisis', t('story.trig.wk3_end'));
      }
    }
  }
}

/**
 * 构建赛后 3 选 1 的「剧本主线 · 第 X 幕」A/B/C 档案卡
 */
export function buildSeasonStoryChapterOption(
  state: LeagueSaveState,
  club: LeagueClub,
  round: number
): PostMatchRewardOption | null {
  const storyline = state.storyline;
  const ss = state.seasonStoryState;
  if (!storyline || !ss || !ss.pendingAct) return null;

  const act = ss.pendingAct;
  const branch = ss.pendingBranch ?? 'surge';
  const reason = ss.pendingReason ?? t('story.ch.default_reason');
  const artId = STORY_ART_MAP[storyline.id];
  const rivalName = storyline.rivalClubName ?? t('story.rival_fallback');
  const leadVet = club.squad.filter(p => p.age >= 28).sort((a, b) => b.ca - a.ca)[0];
  const leadU23 = club.squad.filter(p => p.age <= 23).sort((a, b) => (b.pa ?? b.ca) - (a.pa ?? a.ca))[0];
  const rarity: 'rare' | 'epic' = act >= 3 ? 'epic' : 'rare';

  type ChapterDef = {
    title: string;
    narrative: string;
    choices: Array<{ key: 'A' | 'B' | 'C'; label: string; costText?: string; effectText: string }>;
  };

  let def: ChapterDef;

  if (storyline.id === 'veteran') {
    const vName = leadVet?.name ?? t('story.ch.vet_fb');
    if (act === 1) {
      def = {
        title: branch === 'surge' ? t('story.ch.vet1.title_surge') : t('story.ch.vet1.title_crisis'),
        narrative: branch === 'surge' ? t('story.ch.vet1.nar_surge', { name: vName }) : t('story.ch.vet1.nar_crisis', { name: vName }),
        choices: [
          { key: 'A', label: t('story.ch.vet1.a_lbl'), effectText: t('story.ch.vet1.a_eff') },
          { key: 'B', label: t('story.ch.vet1.b_lbl'), effectText: t('story.ch.vet1.b_eff') },
          { key: 'C', label: t('story.ch.vet1.c_lbl'), effectText: t('story.ch.vet1.c_eff', { amt: formatAmount(30) }) },
        ],
      };
    } else if (act === 2) {
      def = {
        title: branch === 'crisis' ? t('story.ch.vet2.title_crisis') : t('story.ch.vet2.title_surge'),
        narrative: branch === 'crisis' ? t('story.ch.vet2.nar_crisis', { name: vName }) : t('story.ch.vet2.nar_surge'),
        choices: [
          { key: 'A', label: t('story.ch.vet2.a_lbl'), costText: t('story.ch.cost_funds', { amt: formatAmount(15) }), effectText: t('story.ch.vet2.a_eff', { trait: tTrait(TRAIT_ID.BIG_GAME) }) },
          { key: 'B', label: t('story.ch.vet2.b_lbl'), effectText: t('story.ch.vet2.b_eff') },
          { key: 'C', label: t('story.ch.vet2.c_lbl'), effectText: t('story.ch.vet2.c_eff', { amt: formatAmount(40) }) },
        ],
      };
    } else {
      def = {
        title: branch === 'surge' ? t('story.ch.vet3.title_surge') : t('story.ch.vet3.title_crisis'),
        narrative: branch === 'surge' ? t('story.ch.vet3.nar_surge', { name: vName }) : t('story.ch.vet3.nar_crisis', { name: vName }),
        choices: [
          { key: 'A', label: t('story.ch.vet3.a_lbl'), effectText: t('story.ch.vet3.a_eff') },
          { key: 'B', label: t('story.ch.vet3.b_lbl'), effectText: t('story.ch.vet3.b_eff') },
          { key: 'C', label: t('story.ch.vet3.c_lbl'), effectText: t('story.ch.vet3.c_eff', { amt: formatAmount(55) }) },
        ],
      };
    }
  } else if (storyline.id === 'underdog') {
    if (act === 1) {
      def = {
        title: branch === 'surge' ? t('story.ch.ud1.title_surge') : t('story.ch.ud1.title_crisis'),
        narrative: branch === 'surge' ? t('story.ch.ud1.nar_surge') : t('story.ch.ud1.nar_crisis'),
        choices: [
          { key: 'A', label: t('story.ch.ud1.a_lbl'), effectText: t('story.ch.ud1.a_eff') },
          { key: 'B', label: t('story.ch.ud1.b_lbl'), effectText: t('story.ch.ud1.b_eff', { amt: formatAmount(40) }) },
          { key: 'C', label: t('story.ch.ud1.c_lbl'), effectText: t('story.ch.ud1.c_eff', { amt: formatAmount(30) }) },
        ],
      };
    } else if (act === 2) {
      def = {
        title: branch === 'surge' ? t('story.ch.ud2.title_surge') : t('story.ch.ud2.title_crisis'),
        narrative: branch === 'surge' ? t('story.ch.ud2.nar_surge') : t('story.ch.ud2.nar_crisis'),
        choices: [
          { key: 'A', label: t('story.ch.ud2.a_lbl'), effectText: t('story.ch.ud2.a_eff') },
          { key: 'B', label: t('story.ch.ud2.b_lbl'), effectText: t('story.ch.ud2.b_eff', { trait: tTrait(TRAIT_ID.COMEBACK_KING) }) },
          { key: 'C', label: t('story.ch.ud2.c_lbl'), effectText: t('story.ch.ud2.c_eff', { amt: formatAmount(42) }) },
        ],
      };
    } else {
      def = {
        title: branch === 'surge' ? t('story.ch.ud3.title_surge') : t('story.ch.ud3.title_crisis'),
        narrative: t('story.ch.ud3.nar'),
        choices: [
          { key: 'A', label: t('story.ch.ud3.a_lbl'), effectText: t('story.ch.ud3.a_eff') },
          { key: 'B', label: t('story.ch.ud3.b_lbl'), effectText: t('story.ch.ud3.b_eff') },
          { key: 'C', label: t('story.ch.ud3.c_lbl'), effectText: t('story.ch.ud3.c_eff', { amt: formatAmount(55) }) },
        ],
      };
    }
  } else if (storyline.id === 'revenge') {
    if (act === 1) {
      def = {
        title: t('story.ch.rev1.title', { rival: rivalName }),
        narrative: t('story.ch.rev1.nar', { rival: rivalName }),
        choices: [
          { key: 'A', label: t('story.ch.rev1.a_lbl'), effectText: t('story.ch.rev1.a_eff') },
          { key: 'B', label: t('story.ch.rev1.b_lbl'), effectText: t('story.ch.rev1.b_eff') },
          { key: 'C', label: t('story.ch.rev1.c_lbl'), effectText: t('story.ch.rev1.c_eff', { amt: formatAmount(32) }) },
        ],
      };
    } else if (act === 2) {
      def = {
        title: branch === 'surge' ? t('story.ch.rev2.title_surge', { rival: rivalName }) : t('story.ch.rev2.title_crisis'),
        narrative: branch === 'surge' ? t('story.ch.rev2.nar_surge') : t('story.ch.rev2.nar_crisis', { rival: rivalName }),
        choices: [
          { key: 'A', label: t('story.ch.rev2.a_lbl'), effectText: t('story.ch.rev2.a_eff', { trait: tTrait(TRAIT_ID.FOX_IN_BOX) }) },
          { key: 'B', label: t('story.ch.rev2.b_lbl'), effectText: t('story.ch.rev2.b_eff') },
          { key: 'C', label: t('story.ch.rev2.c_lbl'), effectText: t('story.ch.rev2.c_eff', { amt: formatAmount(45) }) },
        ],
      };
    } else {
      def = {
        title: t('story.ch.rev3.title', { rival: rivalName }),
        narrative: t('story.ch.rev3.nar'),
        choices: [
          { key: 'A', label: t('story.ch.rev3.a_lbl'), effectText: t('story.ch.rev3.a_eff') },
          { key: 'B', label: t('story.ch.rev3.b_lbl'), effectText: t('story.ch.rev3.b_eff') },
          { key: 'C', label: t('story.ch.rev3.c_lbl'), effectText: t('story.ch.rev3.c_eff', { amt: formatAmount(58) }) },
        ],
      };
    }
  } else {
    // wonderkid
    const yName = leadU23?.name ?? t('story.ch.u23_fb');
    if (act === 1) {
      def = {
        title: branch === 'surge' ? t('story.ch.wk1.title_surge', { name: yName }) : t('story.ch.wk1.title_crisis'),
        narrative: branch === 'surge' ? t('story.ch.wk1.nar_surge', { name: yName }) : t('story.ch.wk1.nar_crisis'),
        choices: [
          { key: 'A', label: t('story.ch.wk1.a_lbl'), effectText: t('story.ch.wk1.a_eff') },
          { key: 'B', label: t('story.ch.wk1.b_lbl'), effectText: t('story.ch.wk1.b_eff') },
          { key: 'C', label: t('story.ch.wk1.c_lbl'), effectText: t('story.ch.wk1.c_eff', { amt: formatAmount(30) }) },
        ],
      };
    } else if (act === 2) {
      def = {
        title: branch === 'surge' ? t('story.ch.wk2.title_surge') : t('story.ch.wk2.title_crisis'),
        narrative: t('story.ch.wk2.nar', { name: yName }),
        choices: [
          { key: 'A', label: t('story.ch.wk2.a_lbl'), effectText: t('story.ch.wk2.a_eff', { name: yName, trait: tTrait(TRAIT_ID.KILLER_PASS) }) },
          { key: 'B', label: t('story.ch.wk2.b_lbl'), effectText: t('story.ch.wk2.b_eff') },
          { key: 'C', label: t('story.ch.wk2.c_lbl'), effectText: t('story.ch.wk2.c_eff', { amt: formatAmount(45) }) },
        ],
      };
    } else {
      def = {
        title: t('story.ch.wk3.title'),
        narrative: t('story.ch.wk3.nar', { name: yName }),
        choices: [
          { key: 'A', label: t('story.ch.wk3.a_lbl'), effectText: t('story.ch.wk3.a_eff') },
          { key: 'B', label: t('story.ch.wk3.b_lbl'), effectText: t('story.ch.wk3.b_eff') },
          { key: 'C', label: t('story.ch.wk3.c_lbl'), effectText: t('story.ch.wk3.c_eff', { amt: formatAmount(55) }) },
        ],
      };
    }
  }

  return {
    id: `pm_story_${storyline.id}_act${act}_r${round}`,
    category: 'memory_event',
    pillar: 'risk',
    isStorylineChapter: true,
    storylineAct: act,
    title: def.title,
    subtitle: t('story.ch.subtitle', { reason }),
    rarity,
    artHint: artId,
    interactiveEvent: {
      eventId: `story_${storyline.id}_act${act}`,
      title: def.title,
      stage: act,
      stageBadge: t('story.ch.stage_badge', { act }),
      artId,
      memoryBanner: t('story.ch.memory_banner', { reason }),
      narrative: def.narrative,
      choices: def.choices,
    },
  };
}

/**
 * 结算赛季主线章节卡的 A/B/C 选择
 */
export function resolveSeasonStoryChoice(
  state: LeagueSaveState,
  club: LeagueClub,
  act: 1 | 2 | 3,
  choiceKey: 'A' | 'B' | 'C',
  helpers: StoryResolveHelpers
): { ok: boolean; summary: string } {
  const storyline = state.storyline;
  const ss = state.seasonStoryState;
  if (!storyline || !ss) return { ok: false, summary: t('story.res.no_active') };

  const vets = club.squad.filter(p => p.age >= 28);
  const u23s = club.squad.filter(p => p.age <= 23);
  const leadU23 = [...u23s].sort((a, b) => (b.pa ?? b.ca) - (a.pa ?? a.ca))[0];
  const topCa = [...club.squad].sort((a, b) => b.ca - a.ca)[0];
  const topAtt = [...club.squad].filter(p => ['ST', 'CF', 'LW', 'RW', 'CAM'].includes(p.role)).sort((a, b) => b.ca - a.ca)[0] ?? topCa;

  const buffPerm = (list: DraftPlayer[], attrs: Array<keyof PlayerAttributes>, delta: number) => {
    for (const p of list) {
      for (const a of attrs) p.attributes[a] = Math.min(99, p.attributes[a] + delta);
      const pa = p.pa ?? p.ca;
      p.ca = Math.min(pa, computeWeightedCA(p.role, p.attributes));
    }
  };
  const buffTemp = (list: DraftPlayer[], id: string, label: string, attrs: Array<keyof PlayerAttributes>, delta: number, rounds: number) => {
    for (const p of list) {
      p.tempAttrBuffs = p.tempAttrBuffs ?? [];
      for (const a of attrs) {
        p.tempAttrBuffs.push({ id: `${id}_${a}`, label, attr: a, delta, remainingRounds: rounds });
      }
    }
  };
  const healAll = (amt: number, clearStrain = false) => {
    for (const p of club.squad) {
      p.fitness = Math.min(100, (p.fitness ?? 100) + amt);
      if (clearStrain) p.strainWarning = false;
    }
  };
  const grantGold = (p: DraftPlayer | undefined, trait: string, rounds: number) => {
    if (!p) return;
    p.tempTraits = p.tempTraits ?? [];
    p.tempTraits.push({ trait, tier: 'gold', remainingMatches: rounds });
  };

  let summary = '';
  if (storyline.id === 'veteran') {
    if (act === 1) {
      if (choiceKey === 'A') { buffPerm(vets, ['composure', 'positioning'], 1); healAll(15); summary = t('story.res.vet1_a'); }
      else if (choiceKey === 'B') { if (leadU23) buffPerm([leadU23], ['passing', 'composure'], 1); summary = t('story.res.vet1_b', { name: leadU23?.name ?? t('story.res.star_fb') }); }
      else { helpers.addClubFunds(30); helpers.addScoutIntel(30); summary = t('story.res.vet1_c', { amt: formatAmount(30) }); }
    } else if (act === 2) {
      if (choiceKey === 'A') { helpers.spendClubFunds(15); healAll(100, true); for (const v of vets.slice(0, 3)) grantGold(v, TRAIT_ID.BIG_GAME, 4); summary = t('story.res.vet2_a', { amt: formatAmount(15), trait: tTrait(TRAIT_ID.BIG_GAME) }); }
      else if (choiceKey === 'B') { summary = helpers.grantRandomEnchant(); }
      else { helpers.addClubFunds(40); helpers.addMeta(2); helpers.addPrepActions(1); summary = t('story.res.vet2_c', { amt: formatAmount(40) }); }
    } else {
      if (choiceKey === 'A') { buffTemp(vets, 'vet_act3', t('story.res.vet3_buff'), ['shooting', 'passing', 'defending'], 3, 4); state.postMatchExtraPicks = (state.postMatchExtraPicks ?? 0) + 1; summary = t('story.res.vet3_a'); }
      else if (choiceKey === 'B') { const rTxt = helpers.grantRelicOrUpgrade(); healAll(100, true); summary = t('story.res.vet3_b', { relic: rTxt }); }
      else { helpers.addClubFunds(55); helpers.addMeta(4); summary = t('story.res.vet3_c', { amt: formatAmount(55) }); }
    }
  } else if (storyline.id === 'underdog') {
    if (act === 1) {
      if (choiceKey === 'A') { buffTemp(club.squad, 'ud_act1', t('story.res.ud1_buff'), ['pace', 'defending'], 2, 3); helpers.addScoutIntel(35); summary = t('story.res.ud1_a'); }
      else if (choiceKey === 'B') { const amt40 = formatAmount(40); helpers.addMeta(2); helpers.addDelayedTag({ id: `tag_ud_act1_${state.currentRound}`, label: t('story.res.ud1_tag_lbl'), desc: t('story.res.ud1_tag_desc', { amt: amt40 }), trigger: 'unbeaten_next', remainingMatches: 1, reward: { fundsDelta: 40, metaDelta: 3, newsHeadline: t('story.res.ud1_tag_news') } }); summary = t('story.res.ud1_b', { amt: amt40 }); }
      else { helpers.addClubFunds(30); healAll(20); summary = t('story.res.ud1_c', { amt: formatAmount(30) }); }
    } else if (act === 2) {
      if (choiceKey === 'A') { const eTxt = helpers.grantRandomEnchant(); helpers.addPrepActions(1); summary = t('story.res.ud2_a', { ench: eTxt }); }
      else if (choiceKey === 'B') { grantGold(topAtt, TRAIT_ID.COMEBACK_KING, 4); buffPerm(club.squad, ['composure'], 1); summary = t('story.res.ud2_b', { name: topAtt?.name ?? t('story.res.ace_fb'), trait: tTrait(TRAIT_ID.COMEBACK_KING) }); }
      else { helpers.addClubFunds(42); helpers.addScoutIntel(40); summary = t('story.res.ud2_c', { amt: formatAmount(42) }); }
    } else {
      if (choiceKey === 'A') { state.postMatchExtraPicks = (state.postMatchExtraPicks ?? 0) + 1; healAll(100, true); summary = t('story.res.ud3_a'); }
      else if (choiceKey === 'B') { const rTxt = helpers.grantRelicOrUpgrade(); buffTemp(club.squad, 'ud_act3', t('story.res.ud3_buff'), ['shooting', 'pace'], 3, 3); summary = t('story.res.ud3_b', { relic: rTxt }); }
      else { helpers.addClubFunds(55); helpers.addMeta(4); summary = t('story.res.ud3_c', { amt: formatAmount(55) }); }
    }
  } else if (storyline.id === 'revenge') {
    if (act === 1) {
      if (choiceKey === 'A') { helpers.addScoutIntel(55); helpers.addPrepActions(2); summary = t('story.res.rev1_a'); }
      else if (choiceKey === 'B') { buffTemp(club.squad, 'rev_act1', t('story.res.rev1_buff'), ['defending'], 3, 3); summary = t('story.res.rev1_b'); }
      else { helpers.addClubFunds(32); helpers.addMeta(2); summary = t('story.res.rev1_c', { amt: formatAmount(32) }); }
    } else if (act === 2) {
      if (choiceKey === 'A') { grantGold(topCa, TRAIT_ID.FOX_IN_BOX, 4); healAll(100, true); summary = t('story.res.rev2_a', { name: topCa?.name ?? t('story.res.core_fb'), trait: tTrait(TRAIT_ID.FOX_IN_BOX) }); }
      else if (choiceKey === 'B') { const eTxt = helpers.grantRandomEnchant(); helpers.addScoutIntel(35); summary = t('story.res.rev2_b', { ench: eTxt }); }
      else { helpers.addClubFunds(45); helpers.addMeta(3); summary = t('story.res.rev2_c', { amt: formatAmount(45) }); }
    } else {
      if (choiceKey === 'A') { state.postMatchExtraPicks = (state.postMatchExtraPicks ?? 0) + 1; buffTemp(club.squad, 'rev_act3', t('story.res.rev3_buff'), ['shooting', 'defending'], 2, 3); summary = t('story.res.rev3_a'); }
      else if (choiceKey === 'B') { const rTxt = helpers.grantRelicOrUpgrade(); helpers.addPrepActions(2); summary = t('story.res.rev3_b', { relic: rTxt }); }
      else { helpers.addClubFunds(58); helpers.addMeta(4); summary = t('story.res.rev3_c', { amt: formatAmount(58) }); }
    }
  } else {
    // wonderkid
    if (act === 1) {
      if (choiceKey === 'A') { buffPerm(u23s, ['shooting', 'dribbling'], 1); summary = t('story.res.wk1_a', { n: u23s.length }); }
      else if (choiceKey === 'B') { for (const p of club.squad) { p.formationFamiliarity = p.formationFamiliarity ?? {}; p.formationFamiliarity[club.formation] = Math.min(100, (p.formationFamiliarity[club.formation] ?? 60) + 10); } summary = t('story.res.wk1_b'); }
      else { helpers.addClubFunds(30); helpers.addMeta(2); summary = t('story.res.wk1_c', { amt: formatAmount(30) }); }
    } else if (act === 2) {
      if (choiceKey === 'A') { grantGold(leadU23, TRAIT_ID.KILLER_PASS, 4); if (leadU23) buffPerm([leadU23], ['composure'], 2); summary = t('story.res.wk2_a', { name: leadU23?.name ?? t('story.res.top_u23_fb'), trait: tTrait(TRAIT_ID.KILLER_PASS) }); }
      else if (choiceKey === 'B') { const eTxt = helpers.grantRandomEnchant(); healAll(100, true); summary = t('story.res.wk2_b', { ench: eTxt }); }
      else { helpers.addClubFunds(45); helpers.addMeta(3); summary = t('story.res.wk2_c', { amt: formatAmount(45) }); }
    } else {
      if (choiceKey === 'A') { buffPerm(u23s, ['pace', 'passing'], 1); state.postMatchExtraPicks = (state.postMatchExtraPicks ?? 0) + 1; summary = t('story.res.wk3_a'); }
      else if (choiceKey === 'B') { const rTxt = helpers.grantRelicOrUpgrade(); buffTemp(u23s, 'wk_act3', t('story.res.wk3_buff'), ['shooting', 'passing', 'defending'], 2, 3); summary = t('story.res.wk3_b', { relic: rTxt }); }
      else { helpers.addClubFunds(55); helpers.addMeta(4); summary = t('story.res.wk3_c', { amt: formatAmount(55) }); }
    }
  }

  ss.act = act;
  ss.lastActRound = state.currentRound;
  ss.pendingAct = undefined;
  ss.pendingBranch = undefined;
  ss.pendingReason = undefined;
  ss.cooldownRounds = 0;
  ss.choicesMade.push({ act, choiceKey, label: summary });
  state.storyLog = [...(state.storyLog ?? []), t('story.res.log', { season: state.seasonNumber, act, title: storyline.title, summary })];
  helpers.pushEventNews(
    t('story.res.news_hl', { title: storyline.title, act, club: getClubDisplayName(club) }),
    summary,
    t('story.res.news_body', { title: storyline.title, act, summary }),
    t('story.res.news_tag')
  );

  return { ok: true, summary: t('story.res.wrap', { title: storyline.title, act, summary }) };
}

/**
 * 门户顶部轻量胶囊文案：让玩家随时看到本季主线进度与下一幕动态触发目标
 */
export function getSeasonStoryPortalHint(state: LeagueSaveState): string | null {
  const sl = state.storyline;
  const ss = state.seasonStoryState;
  if (!sl) return null;
  const shortTitle = t(`story.hint.short.${sl.id}`);
  const act = ss?.act ?? 0;
  if (act >= 3) return t('story.hint.done', { short: shortTitle });
  if (ss?.pendingAct) return t('story.hint.ready', { short: shortTitle, act: ss.pendingAct });
  const nextAct = act + 1;
  if (sl.id === 'veteran') {
    return nextAct === 1
      ? t('story.hint.vet1', { short: shortTitle })
      : nextAct === 2
      ? t('story.hint.vet2', { short: shortTitle })
      : t('story.hint.vet3', { short: shortTitle });
  }
  if (sl.id === 'underdog') {
    return nextAct === 1
      ? t('story.hint.ud1', { short: shortTitle })
      : nextAct === 2
      ? t('story.hint.ud2', { short: shortTitle })
      : t('story.hint.ud3', { short: shortTitle });
  }
  if (sl.id === 'revenge') {
    const rawRival = sl.rivalClubName ?? t('story.hint.rev_fb');
    const rn = isCJKLocale() ? rawRival.slice(0, 4) : rawRival.slice(0, 14);
    return nextAct === 1
      ? t('story.hint.rev1', { short: shortTitle, rival: rn })
      : nextAct === 2
      ? t('story.hint.rev2', { short: shortTitle, rival: rn })
      : t('story.hint.rev3', { short: shortTitle, rival: rn });
  }
  return nextAct === 1
    ? t('story.hint.wk1', { short: shortTitle })
    : nextAct === 2
    ? t('story.hint.wk2', { short: shortTitle })
    : t('story.hint.wk3', { short: shortTitle });
}

/**
 * 返回 4 条主线每幕 A/B/C 分支的完整叙事抉择小传（供第 1 屏终章剧场胶片回看）
 */
export function getStoryActChronicleSummary(
  storylineId: SeasonStoryline['id'],
  act: 1 | 2 | 3,
  choiceKey: 'A' | 'B' | 'C',
  fallbackLabel?: string
): string {
  const key = `story.chron.${storylineId}.${act}.${choiceKey}`;
  const params = storylineId === 'veteran' && act === 1 && choiceKey === 'C'
    ? { amt: formatAmount(30) }
    : storylineId === 'veteran' && act === 2 && choiceKey === 'A'
    ? { amt: formatAmount(15) }
    : undefined;
  const translated = t(key, params);
  if (translated !== key) return translated;
  return t('story.chron.fallback', { act, key: choiceKey, label: fallbackLabel ?? t('story.chron.fallback_label') });
}

/**
 * @deprecated 旧版固定 R3/R5 弹窗已收编至赛后 3 选 1 剧本主线章节卡，仅保留兼容导出
 */
export function createMidSeasonChoice(
  storyline: SeasonStoryline,
  round: number
): PendingStoryEvent {
  return createOpeningBriefing(storyline, t('story.mid_fallback', { title: storyline.title, round }));
}
