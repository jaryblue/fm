import { formatAmount, t, tTrait } from './i18n';
import { getLeagueTierInfo, TOTAL_TIERS } from './LeagueScheduler';
import { CHEN_XIAOYU_ID, DAWN_CLUB_ID } from './PlayerPool';
import {
  AlumniRecord,
  ClubDirectoryEntry,
  DraftPlayer,
  LeagueSaveState,
  MacroClubState,
  NewsItem,
  NewspaperIssue,
  WorldChronicle,
} from './types';

export interface NewsGenContext {
  round: number;
  userWon: boolean;
  userGoals: number;
  oppGoals: number;
  oppClubName: string;
  highlightPlayers: Array<{ player: DraftPlayer; goals: number; assists: number; awakenedTrait?: string; promotedTrait?: string }>;
  newPoachOffers: Array<{ id: string; playerId: string; playerName: string; clubName: string; clubTier: number; offerPrice: number; marketValue: number }>;
}

const MACRO_PERSONAS: Array<MacroClubState['persona']> = ['giant', 'academy_factory', 'tycoon', 'dark_horse'];
const MACRO_ROLES: Array<MacroClubState['preferredRole']> = ['ATT', 'MID', 'DEF'];

function pick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

export function ensureWorldChronicle(state: LeagueSaveState): WorldChronicle {
  if (!state.worldChronicle) {
    const macroClubs: MacroClubState[] = [];
    for (let tier = 1; tier <= 6; tier++) {
      const pool = state.leaguePyramid?.[tier] ?? [];
      const count = Math.min(3, pool.length);
      for (let i = 0; i < count; i++) {
        const entry = pool[i];
        macroClubs.push({
          id: entry.id,
          name: entry.name,
          tier,
          persona: MACRO_PERSONAS[(tier + i) % MACRO_PERSONAS.length],
          preferredRole: MACRO_ROLES[(tier + i) % MACRO_ROLES.length],
          streak: i === 0 ? 2 : 0,
          points: (3 - i) * 6,
        });
      }
      if (count === 0) {
        macroClubs.push({
          id: `macro_t${tier}_0`,
          name: t('news.macro_club_name', { tier: getLeagueTierInfo(tier).shortLabel }),
          tier,
          persona: 'giant',
          preferredRole: 'ATT',
          streak: 2,
          points: 18,
        });
      }
    }
    state.worldChronicle = {
      macroClubs,
      alumniWatch: [],
      rivalries: [],
      activeArcs: [],
      recentHeadlinedPlayerIds: [],
      issues: [],
    };
  }
  return state.worldChronicle;
}

/**
 * 基于全 7 级真实世界数据同步宏观豪门积分/连胜与旧将真实赛场表现
 */
export function advanceMacroWorldAndAlumni(state: LeagueSaveState): void {
  const wc = ensureWorldChronicle(state);
  const pyr = state.leaguePyramid ?? {};
  const seasons = state.worldTierSeasons ?? {};

  // 1. 同步宏观俱乐部真实战绩
  for (const mc of wc.macroClubs) {
    const ws = seasons[mc.tier];
    const row = ws?.standings.find(s => s.clubId === mc.id);
    if (row) {
      mc.points = row.points;
      const form = row.form ?? [];
      let streak = 0;
      if (form.length > 0) {
        const last = form[form.length - 1];
        if (last === 'W') {
          for (let i = form.length - 1; i >= 0 && form[i] === 'W'; i--) streak++;
        } else if (last === 'L') {
          for (let i = form.length - 1; i >= 0 && form[i] === 'L'; i--) streak--;
        }
      }
      mc.streak = streak;
    }
  }

  // 2. 同步旧将真实数据（优先从全 7 级俱乐部 squad 与当前级别 clubs 中读取真实统计）
  for (const al of wc.alumniWatch) {
    let foundPlayer: DraftPlayer | undefined;
    let foundClub: string | undefined;
    let foundTier: number | undefined;

    for (const c of state.clubs ?? []) {
      if (c.isUser) continue;
      const p = c.squad.find(x => x.id === al.playerId);
      if (p) {
        foundPlayer = p;
        foundClub = c.name;
        foundTier = state.currentTier ?? 7;
        break;
      }
    }
    if (!foundPlayer) {
      for (let t = 1; t <= TOTAL_TIERS; t++) {
        for (const e of pyr[t] ?? []) {
          if (e.id === state.userClubId) continue;
          const p = (e.squad ?? []).find(x => x.id === al.playerId);
          if (p) {
            foundPlayer = p;
            foundClub = e.name;
            foundTier = e.tier ?? t;
            break;
          }
        }
        if (foundPlayer) break;
      }
    }

    if (foundPlayer) {
      al.destClub = foundClub ?? al.destClub;
      al.destTier = foundTier ?? al.destTier;
      al.simCA = foundPlayer.ca;
      al.simValue = foundPlayer.marketValue ?? al.simValue;
      al.simGoals = foundPlayer.seasonStats?.goals ?? al.simGoals;
      al.simAssists = foundPlayer.seasonStats?.assists ?? al.simAssists;
    }
  }
}

function findDawnAndChenXiaoyu(state: LeagueSaveState): {
  clubName: string;
  tier: number;
  player: DraftPlayer;
  rank: number;
  points: number;
  roundGoals: number;
  roundAssists: number;
} | null {
  const curTier = state.currentTier ?? 7;
  // 先查当前激活联赛（用户可能已升入 T1）
  const activeDawn = state.clubs?.find(c => c.id === DAWN_CLUB_ID && !c.isUser);
  if (activeDawn) {
    const p = activeDawn.squad.find(x => x.id === CHEN_XIAOYU_ID);
    if (p) {
      return {
        clubName: activeDawn.name,
        tier: curTier,
        player: p,
        rank: 1,
        points: 0,
        roundGoals: 0,
        roundAssists: 0,
      };
    }
  }

  // 再查全金字塔各级别（默认在 T1）
  const pyr = state.leaguePyramid ?? {};
  for (let t = 1; t <= TOTAL_TIERS; t++) {
    const entry = (pyr[t] ?? []).find((e: ClubDirectoryEntry) => e.id === DAWN_CLUB_ID && e.id !== state.userClubId);
    if (!entry) continue;
    const p = (entry.squad ?? []).find(x => x.id === CHEN_XIAOYU_ID);
    if (!p) continue;
    const ws = state.worldTierSeasons?.[t];
    const stIdx = ws?.standings.findIndex(s => s.clubId === entry.id) ?? -1;
    const rank = stIdx >= 0 ? stIdx + 1 : 1;
    const points = stIdx >= 0 ? ws!.standings[stIdx].points : 0;
    const lastRound = Math.max(1, (ws?.currentRound ?? 1) - 1);
    const fx = ws?.fixtures.find(
      f => f.round === lastRound && f.played && (f.homeClubId === entry.id || f.awayClubId === entry.id)
    );
    const roundGoals = fx?.goalScorerIds?.filter(id => id === CHEN_XIAOYU_ID).length ?? 0;
    const roundAssists = fx?.assistPlayerIds?.filter(id => id === CHEN_XIAOYU_ID).length ?? 0;
    return {
      clubName: entry.name,
      tier: t,
      player: p,
      rank,
      points,
      roundGoals,
      roundAssists,
    };
  }
  return null;
}

export function generateRoundNewspaperIssue(state: LeagueSaveState, ctx: NewsGenContext): NewspaperIssue {
  const wc = ensureWorldChronicle(state);
  advanceMacroWorldAndAlumni(state);

  const season = state.seasonNumber ?? 1;
  const round = ctx.round;
  const curTier = state.currentTier ?? 7;
  const userClub = state.clubs.find(c => c.id === state.userClubId);
  const userClubName = userClub?.name ?? t('news.user_club_fallback');
  const candidates: NewsItem[] = [];
  const cooldownSet = new Set(wc.recentHeadlinedPlayerIds.slice(0, 2));

  // 0. 赛后记忆事件重大结局趣味新闻（消费 pendingEventNews 队列）
  if (state.pendingEventNews && state.pendingEventNews.length > 0) {
    state.pendingEventNews.forEach((evNews, idx) => {
      candidates.push({
        id: `news_memev_${season}_${round}_${idx}`,
        category: 'world',
        tone: 'tabloid',
        priority: 94 - idx,
        headline: t('news.event_headline', { tag: evNews.tag ?? t('news.event_default_tag'), headline: evNews.headline }),
        summary: evNews.summary,
        body: evNews.body,
        clubName: userClubName,
      });
    });
    state.pendingEventNews = [];
  }

  // 1. 豪门主动挖角 / 邀约新闻 (最高优先级)
  for (const poach of ctx.newPoachOffers) {
    const p = userClub?.squad.find(x => x.id === poach.playerId);
    const snap = p?.initialSnapshot;
    const tierName = getLeagueTierInfo(poach.clubTier).name;
    const premiumPct = Math.round(((poach.offerPrice / Math.max(1, poach.marketValue)) - 1) * 100);
    const offerStr = formatAmount(poach.offerPrice);
    const hooks = [
      t('news.poach.hook0', { tier: tierName }),
      t('news.poach.hook1'),
      t('news.poach.hook2'),
    ];
    const snapStr = snap
      ? t('news.poach.snap', { season: snap.seasonJoined, player: poach.playerName, fromCa: snap.ca, toCa: p?.ca ?? poach.playerName })
      : '';
    candidates.push({
      id: `news_poach_${season}_${round}_${poach.playerId}`,
      category: 'poach',
      tone: 'headline',
      priority: 100,
      headline: t('news.poach.headline', { club: poach.clubName, offer: offerStr, player: poach.playerName }),
      summary: t('news.poach.summary', { tier: tierName, pct: premiumPct }),
      body: t('news.poach.body', {
        hook: pick(hooks, round + poach.clubTier),
        club: poach.clubName,
        player: poach.playerName,
        offer: offerStr,
        pct: premiumPct,
        snap: snapStr,
      }),
      playerId: poach.playerId,
      clubName: poach.clubName,
      statsBadge: snap
        ? t('news.poach.badge_snap', { fromCa: snap.ca, toCa: p?.ca ?? snap.ca, offer: offerStr })
        : t('news.poach.badge', { offer: offerStr }),
      actionTab: 'market',
    });
  }

  // 2. 词条觉醒与高光破限新闻
  for (const hp of ctx.highlightPlayers) {
    const p = hp.player;
    const snap = p.initialSnapshot;
    const onCooldown = cooldownSet.has(p.id) ? -12 : 0;
    if (hp.promotedTrait || hp.awakenedTrait) {
      const isGold = !!hp.promotedTrait;
      const rawTrait = hp.promotedTrait ?? hp.awakenedTrait ?? '';
      const traitName = rawTrait ? tTrait(rawTrait) : '';
      const curValStr = formatAmount(p.marketValue ?? snap?.marketValue ?? 0);
      const snapStr = snap
        ? t('news.awaken.snap', { fromCa: snap.ca, fromVal: formatAmount(snap.marketValue), curVal: curValStr })
        : '';
      candidates.push({
        id: `news_awaken_${season}_${round}_${p.id}`,
        category: 'growth',
        tone: 'datalab',
        priority: (isGold ? 96 : 90) + onCooldown,
        headline: isGold
          ? t('news.awaken.headline_gold', { player: p.name, trait: traitName })
          : t('news.awaken.headline_silver', { player: p.name, trait: traitName }),
        summary: t('news.awaken.summary'),
        body: t('news.awaken.body', {
          age: p.age,
          player: p.name,
          round,
          action: isGold
            ? t('news.awaken.action_gold', { trait: traitName })
            : t('news.awaken.action_silver', { trait: traitName }),
          snap: snapStr,
        }),
        playerId: p.id,
        statsBadge: snap
          ? t('news.awaken.badge_snap', { fromCa: snap.ca, toCa: p.ca, val: curValStr })
          : `CA ${p.ca}`,
        actionTab: 'roster',
      });
    } else if (hp.goals >= 2 || hp.assists >= 2) {
      const mulText = snap && (p.marketValue ?? 0) >= snap.marketValue * 2
        ? t('news.hl.mul', { mul: (Number(p.marketValue ?? snap.marketValue) / Math.max(1, snap.marketValue)).toFixed(1) })
        : '';
      const ageTitle = p.age <= 23
        ? t('news.hl.age_kid')
        : p.age <= 29
        ? t('news.hl.age_prime')
        : p.age >= 35
        ? t('news.hl.age_evergreen')
        : t('news.hl.age_vet');
      candidates.push({
        id: `news_hl_${season}_${round}_${p.id}`,
        category: 'growth',
        tone: 'tabloid',
        priority: 82 + onCooldown,
        headline: t('news.hl.headline', { player: p.name, goals: hp.goals, assists: hp.assists }),
        summary: t('news.hl.summary', { age: p.age, ageTitle, mul: mulText }),
        body: t('news.hl.body', { opp: ctx.oppClubName, player: p.name, goals: hp.goals, assists: hp.assists, mul: mulText }),
        playerId: p.id,
        statsBadge: snap
          ? t('news.hl.badge', { fromCa: snap.ca, toCa: p.ca, goals: p.seasonStats.goals, assists: p.seasonStats.assists })
          : undefined,
        actionTab: 'roster',
        coachPrompt: {
          question: t('news.hl.coach_q', { player: p.name }),
          optA: { label: t('news.hl.opt_a_label'), effectNote: t('news.hl.opt_a_note'), moraleShift: 'high' },
          optB: { label: t('news.hl.opt_b_label'), effectNote: t('news.hl.opt_b_note'), moraleShift: 'normal' },
        },
      });
    }
  }

  // 2.5 T1 序章彩蛋暗线：陈小宇 × 曙光竞技专题追踪
  const chenInfo = findDawnAndChenXiaoyu(state);
  if (chenInfo && (chenInfo.roundGoals > 0 || round % 3 === 1 || chenInfo.tier === curTier)) {
    const { clubName, tier: chenTier, player: xy, rank, points, roundGoals, roundAssists } = chenInfo;
    const tierShort = getLeagueTierInfo(chenTier).shortLabel;
    const tierName = getLeagueTierInfo(chenTier).name;
    const chenName = t('md.pro_chen_name');
    const goldTag = (xy.goldTraits?.length ?? 0) > 0
      ? t('news.chen.gold_tag', { trait: tTrait(xy.goldTraits![0]) })
      : '';
    const isReunion = chenTier === curTier;
    const headline = isReunion
      ? t('news.chen.hl_reunion', { num: xy.shirtNumber, chen: chenName, club: clubName, tierShort })
      : roundGoals >= 2
      ? t('news.chen.hl_brace', { tierShort, chen: chenName, roundGoals, club: clubName, seasonGoals: xy.seasonStats.goals })
      : roundGoals === 1
      ? t('news.chen.hl_goal', { num: xy.shirtNumber, chen: chenName, club: clubName, tierShort, rank })
      : t('news.chen.hl_interview', { tierShort, age: xy.age, chen: chenName, ca: xy.ca });

    const body = isReunion
      ? t('news.chen.body_reunion', {
          captain: t('prologue.captain_name'),
          chen: chenName,
          age: xy.age,
          ca: xy.ca,
          goldTag,
          club: clubName,
          goals: xy.seasonStats.goals,
          assists: xy.seasonStats.assists,
          userClub: userClubName,
        })
      : t('news.chen.body_watch', {
          tierName,
          round,
          club: clubName,
          points,
          rank,
          dawnClub: t('world.dawn_name'),
          num: xy.shirtNumber,
          chen: chenName,
          age: xy.age,
          ca: xy.ca,
          goldTag,
          rg: roundGoals,
          ra: roundAssists,
          goals: xy.seasonStats.goals,
          assists: xy.seasonStats.assists,
        });

    candidates.push({
      id: `news_chen_${season}_${round}`,
      category: 'world',
      tone: 'datalab',
      priority: isReunion ? 88 : roundGoals >= 2 ? 85 : 74,
      headline,
      summary: t('news.chen.summary', { club: clubName, tier: chenTier, rank, chen: chenName, ca: xy.ca, goals: xy.seasonStats.goals, assists: xy.seasonStats.assists }),
      body,
      playerId: xy.id,
      clubName,
      statsBadge: t('news.chen.badge', { tier: chenTier, ca: xy.ca, goals: xy.seasonStats.goals, assists: xy.seasonStats.assists }),
      actionTab: 'league',
      actionTier: chenTier,
    });
  }

  // 3. 旧将真实动态追踪 (从全金字塔真实俱乐部读取数据)
  const activeAlumni = wc.alumniWatch.filter(a => (a.lastReportedSeason ?? 0) < season || round % 2 === 0);
  if (activeAlumni.length > 0) {
    const al: AlumniRecord = pick(activeAlumni, round + season);
    al.lastReportedSeason = season;
    const tierShort = getLeagueTierInfo(al.destTier).shortLabel;
    const priceStr = formatAmount(al.soldPrice);
    const valStr = formatAmount(al.simValue);
    candidates.push({
      id: `news_alumni_${season}_${round}_${al.playerId}`,
      category: 'alumni',
      tone: 'tabloid',
      priority: 77,
      headline: t('news.alumni.headline', { price: priceStr, tierShort, name: al.name }),
      summary: t('news.alumni.summary', { club: al.destClub, tier: al.destTier, goals: al.simGoals, assists: al.simAssists, val: valStr }),
      body: t('news.alumni.body', {
        soldSeason: al.soldSeason,
        userClub: userClubName,
        name: al.name,
        price: priceStr,
        club: al.destClub,
        tierName: getLeagueTierInfo(al.destTier).name,
        ca: al.simCA,
        val: valStr,
        goals: al.simGoals,
        assists: al.simAssists,
        tier: al.destTier,
      }),
      statsBadge: t('news.alumni.badge', { tier: al.destTier, soldCa: al.soldCA, ca: al.simCA, val: valStr }),
      actionTab: 'league',
      actionTier: al.destTier,
    });
  }

  // 4. 同轮其他 AI 比赛真实现场战报
  const otherMatches = state.fixtures.filter(
    f => f.round === round && f.played && f.homeClubId !== state.userClubId && f.awayClubId !== state.userClubId
  );
  if (otherMatches.length > 0) {
    const biggest = [...otherMatches].sort(
      (a, b) => Math.abs((b.homeGoals ?? 0) - (b.awayGoals ?? 0)) - Math.abs((a.homeGoals ?? 0) - (a.awayGoals ?? 0))
    )[0];
    const hName = state.clubs.find(c => c.id === biggest.homeClubId)?.name ?? t('news.home_fallback');
    const aName = state.clubs.find(c => c.id === biggest.awayClubId)?.name ?? t('news.away_fallback');
    const hg = biggest.homeGoals ?? 0;
    const ag = biggest.awayGoals ?? 0;
    candidates.push({
      id: `news_round_${season}_${round}`,
      category: 'match',
      tone: 'headline',
      priority: 64,
      headline: t('news.round.headline', { home: hName, hg, ag, away: aName }),
      summary: t('news.round.summary', { tierShort: getLeagueTierInfo(curTier).shortLabel, round }),
      body: t('news.round.body', { home: hName, away: aName, hg, ag, tierName: getLeagueTierInfo(curTier).name }),
      actionTab: 'league',
      actionTier: curTier,
    });
  }

  // 5. 跨级别真实焦点故事（扫描非玩家级别 worldTierSeasons 提取真实大胜、爆冷或榜首大战）
  const pyr = state.leaguePyramid ?? {};
  const seasons = state.worldTierSeasons ?? {};
  const otherTiers = [1, 2, 3, 4, 5, 6, 7].filter(tier => tier !== curTier && seasons[tier] && !seasons[tier].finished);
  if (otherTiers.length > 0) {
    const pickTier = pick(otherTiers, round * 3 + season);
    const ws = seasons[pickTier];
    const entries = pyr[pickTier] ?? [];
    const entryMap = new Map(entries.map(e => [e.id, e]));
    const lastR = Math.max(1, ws.currentRound - 1);
    const tierFx = ws.fixtures.filter(f => f.round === lastR && f.played);
    if (tierFx.length > 0) {
      const bestFx = [...tierFx].sort(
        (a, b) => Math.abs((b.homeGoals ?? 0) - (b.awayGoals ?? 0)) - Math.abs((a.homeGoals ?? 0) - (a.awayGoals ?? 0))
      )[0];
      const hEntry = entryMap.get(bestFx.homeClubId);
      const aEntry = entryMap.get(bestFx.awayClubId);
      const hg = bestFx.homeGoals ?? 0;
      const ag = bestFx.awayGoals ?? 0;
      const leader = ws.standings[0];
      const tierShort = getLeagueTierInfo(pickTier).shortLabel;
      const tierName = getLeagueTierInfo(pickTier).name;
      const hName = hEntry?.name ?? t('news.home_fallback');
      const aName = aEntry?.name ?? t('news.away_fallback');
      const leaderName = leader?.clubName ?? t('news.leader_fallback');
      const headline = Math.abs(hg - ag) >= 3
        ? t('news.world.hl_rout', { tier: pickTier, tierShort, home: hName, hg, ag, away: aName })
        : t('news.world.hl_leader', { tier: pickTier, leader: leaderName, points: leader?.points ?? 0, tierShort });
      candidates.push({
        id: `news_world_real_${season}_${round}_t${pickTier}`,
        category: 'world',
        tone: 'rival',
        priority: 62,
        headline,
        summary: t('news.world.summary', { tierName, round: lastR, tier: pickTier }),
        body: t('news.world.body', { tierName, round: lastR, home: hName, away: aName, hg, ag, leader: leaderName, points: leader?.points ?? 0, tier: pickTier }),
        clubName: leader?.clubName,
        actionTab: 'league',
        actionTier: pickTier,
      });
    }
  }

  // 6. 兜底战报 / 下轮对手心理战
  const nextFixture = state.fixtures.find(
    f => f.round === round + 1 && !f.played && (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
  );
  if (nextFixture) {
    const nextOppId = nextFixture.homeClubId === state.userClubId ? nextFixture.awayClubId : nextFixture.homeClubId;
    const nextOpp = state.clubs.find(c => c.id === nextOppId);
    const star = [...(userClub?.squad ?? [])].sort((a, b) => b.ca - a.ca)[0];
    if (nextOpp) {
      candidates.push({
        id: `news_rival_${season}_${round}`,
        category: 'rivalry',
        tone: 'rival',
        priority: 52,
        headline: t('news.rival.headline', { opp: nextOpp.name, userClub: userClubName }),
        summary: star
          ? t('news.rival.summary_star', { star: star.name })
          : t('news.rival.summary_plain', { nextRound: round + 1 }),
        body: t('news.rival.body', {
          nextRound: round + 1,
          opp: nextOpp.name,
          userClub: userClubName,
          starClause: star ? t('news.rival.star_clause', { star: star.name }) : '',
        }),
        clubName: nextOpp.name,
        playerId: star?.id,
        actionTab: 'roster',
      });
    }
  }

  if (candidates.length === 0) {
    candidates.push({
      id: `news_fallback_${season}_${round}`,
      category: 'match',
      tone: 'headline',
      priority: 50,
      headline: t('news.fallback.headline', { userClub: userClubName, ug: ctx.userGoals, og: ctx.oppGoals, opp: ctx.oppClubName }),
      summary: t('news.fallback.summary', { round }),
      body: t('news.fallback.body', { round, userClub: userClubName, opp: ctx.oppClubName, ug: ctx.userGoals, og: ctx.oppGoals }),
      actionTab: 'roster',
    });
  }

  candidates.sort((a, b) => b.priority - a.priority);
  const lead = candidates[0];
  const briefs = candidates.slice(1, 4);
  if (lead.playerId) {
    wc.recentHeadlinedPlayerIds = [lead.playerId, ...wc.recentHeadlinedPlayerIds.filter(id => id !== lead.playerId)].slice(0, 6);
  }

  const issue: NewspaperIssue = {
    season,
    round,
    tier: curTier,
    lead,
    briefs,
    unread: true,
  };
  wc.issues = [issue, ...wc.issues].slice(0, 10);
  return issue;
}

/**
 * 球场扩建竣工落成时自动发行一期《绿茵快报》号外头条（支持剪报收进荣誉室黑板）
 */
export function generateStadiumRenovationIssue(
  state: LeagueSaveState,
  fromTier: number,
  toTier: number,
  stadiumTierName: string,
  triggerBranchName: string
): NewspaperIssue {
  const wc = ensureWorldChronicle(state);
  const season = state.seasonNumber ?? 1;
  const round = state.currentRound ?? 1;
  const curTier = state.currentTier ?? 7;
  const userClub = state.clubs.find(c => c.id === state.userClubId);
  const userClubName = userClub?.name ?? t('news.user_club_fallback');

  const lead: NewsItem = {
    id: `news_stadium_${season}_${round}_t${toTier}_${Date.now()}`,
    category: 'world',
    tone: 'headline',
    priority: 110,
    headline: t('news.stadium.headline', { userClub: userClubName, to: toTier, stadium: stadiumTierName }),
    summary: t('news.stadium.summary', { branch: triggerBranchName }),
    body: t('news.stadium.body', { userClub: userClubName, branch: triggerBranchName, from: fromTier, to: toTier, stadium: stadiumTierName }),
    clubName: userClubName,
    statsBadge: t('news.stadium.badge', { from: fromTier, to: toTier, stadium: stadiumTierName }),
    actionTab: 'roster',
  };

  const briefs: NewsItem[] = [
    {
      id: `news_stadium_b1_${season}_${round}_t${toTier}`,
      category: 'match',
      tone: 'datalab',
      priority: 72,
      headline: t('news.stadium.b1_hl', { to: toTier }),
      summary: t('news.stadium.b1_sum'),
      body: t('news.stadium.b1_body', { to: toTier }),
    },
    {
      id: `news_stadium_b2_${season}_${round}_t${toTier}`,
      category: 'growth',
      tone: 'tabloid',
      priority: 64,
      headline: t('news.stadium.b2_hl'),
      summary: t('news.stadium.b2_sum'),
      body: t('news.stadium.b2_body'),
    },
  ];

  const issue: NewspaperIssue = {
    season,
    round,
    tier: curTier,
    lead,
    briefs,
    unread: true,
  };
  wc.issues = [issue, ...wc.issues].slice(0, 10);
  return issue;
}
