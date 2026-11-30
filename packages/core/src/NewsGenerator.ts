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
    for (let t = 1; t <= 6; t++) {
      const pool = state.leaguePyramid?.[t] ?? [];
      const count = Math.min(3, pool.length);
      for (let i = 0; i < count; i++) {
        const entry = pool[i];
        macroClubs.push({
          id: entry.id,
          name: entry.name,
          tier: t,
          persona: MACRO_PERSONAS[(t + i) % MACRO_PERSONAS.length],
          preferredRole: MACRO_ROLES[(t + i) % MACRO_ROLES.length],
          streak: i === 0 ? 2 : 0,
          points: (3 - i) * 6,
        });
      }
      if (count === 0) {
        macroClubs.push({
          id: `macro_t${t}_0`,
          name: `${getLeagueTierInfo(t).shortLabel}豪门联`,
          tier: t,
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
  const userClubName = userClub?.name ?? '我方俱乐部';
  const candidates: NewsItem[] = [];
  const cooldownSet = new Set(wc.recentHeadlinedPlayerIds.slice(0, 2));

  // 1. 豪门主动挖角 / 邀约新闻 (最高优先级)
  for (const poach of ctx.newPoachOffers) {
    const p = userClub?.squad.find(x => x.id === poach.playerId);
    const snap = p?.initialSnapshot;
    const tierName = getLeagueTierInfo(poach.clubTier).name;
    const premiumPct = Math.round(((poach.offerPrice / Math.max(1, poach.marketValue)) - 1) * 100);
    const hooks = [
      `来自${tierName}的正式传真今晨送达俱乐部办公桌`,
      `跨级球探长达数周的暗中考察终于转化为实质性报价`,
      `转会市场风向骤变！上级劲旅直接越过试探期开出重金`,
    ];
    candidates.push({
      id: `news_poach_${season}_${round}_${poach.playerId}`,
      category: 'poach',
      tone: 'headline',
      priority: 100,
      headline: `【重磅邀请】${poach.clubName} ¥${poach.offerPrice}万 报价 ${poach.playerName}`,
      summary: `${tierName}劲旅开出溢价 ${premiumPct}% 的正式邀请，等待主帅决断。`,
      body: `${pick(hooks, round + poach.clubTier)}。${poach.clubName} 正式向我方年轻才俊 ${poach.playerName} 发出转会邀请，报价高达 ¥${poach.offerPrice}万（较当前估值溢价 ${premiumPct}%）。${snap ? `自第 ${snap.seasonJoined} 季入队以来，${poach.playerName} 已从 CA ${snap.ca} 成长至 ${p?.ca ?? poach.playerName}。` : ''}是将其树为非卖品提振更衣室，还是趁热套现反哺俱乐部基建，全看主帅一念之间。`,
      playerId: poach.playerId,
      clubName: poach.clubName,
      statsBadge: snap ? `CA ${snap.ca}→${p?.ca ?? snap.ca} · 报价 ¥${poach.offerPrice}万` : `报价 ¥${poach.offerPrice}万`,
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
      const traitName = hp.promotedTrait ?? hp.awakenedTrait ?? '';
      candidates.push({
        id: `news_awaken_${season}_${round}_${p.id}`,
        category: 'growth',
        tone: 'datalab',
        priority: (isGold ? 96 : 90) + onCooldown,
        headline: isGold
          ? `【金标蜕变】${p.name} 永久晋升【${traitName}+】！`
          : `【词条觉醒】${p.name} 突破瓶颈领悟【${traitName}】`,
        summary: `赛场高光与长期特训终于迎来质变，个人战力迈入新台阶。`,
        body: `《数据实验室》追踪显示，${p.age} 岁的 ${p.name} 在第 ${round} 轮后正式跨过核心能力门槛，永久${isGold ? `将银标晋升为金标+【${traitName}+】` : `觉醒银标【${traitName}】`}。${snap ? `回顾入队初期（CA ${snap.ca} / 估值 ¥${snap.marketValue}万），如今他的身价已来到 ¥${p.marketValue ?? snap.marketValue}万。` : ''}主帅的定向培养正在转化为肉眼可见的场上统治力。`,
        playerId: p.id,
        statsBadge: snap ? `CA ${snap.ca}→${p.ca} · ¥${p.marketValue ?? snap.marketValue}万` : `CA ${p.ca}`,
        actionTab: 'roster',
      });
    } else if (hp.goals >= 2 || hp.assists >= 2) {
      const mulText = snap && (p.marketValue ?? 0) >= snap.marketValue * 2
        ? `（身价已较入队翻至 ${(Number(p.marketValue ?? snap.marketValue) / Math.max(1, snap.marketValue)).toFixed(1)} 倍）`
        : '';
      const ageTitle = p.age <= 23 ? '新星' : p.age <= 29 ? '当打核心' : p.age >= 35 ? '足坛常青树' : '老将';
      candidates.push({
        id: `news_hl_${season}_${round}_${p.id}`,
        category: 'growth',
        tone: 'tabloid',
        priority: 82 + onCooldown,
        headline: `【看台聚焦】${p.name} 单场 ${hp.goals}球${hp.assists}助，上级球探频频记笔记`,
        summary: `${p.age} 岁${ageTitle}持续高光${mulText}，已进入多支上级球队视野。`,
        body: `面对 ${ctx.oppClubName} 的比赛结束后，看台记者拍到数名来自上级联赛的球探将目光锁定在 ${p.name} 身上。本场他交出 ${hp.goals} 球 ${hp.assists} 助的惊艳答卷${mulText}。如果他继续保持这种上升曲线，冬夏窗的邀请函恐怕只是时间问题。`,
        playerId: p.id,
        statsBadge: snap ? `CA ${snap.ca}→${p.ca} · 本季 ${p.seasonStats.goals}球${p.seasonStats.assists}助` : undefined,
        actionTab: 'roster',
        coachPrompt: {
          question: `外界热议 ${p.name} 的爆发表现，主帅如何回应？`,
          optA: { label: '公开力挺爱将', effectNote: '全队士气提振，该球员士气转高昂', moraleShift: 'high' },
          optB: { label: '低调冷却降温', effectNote: '保持冷静专注，避免更衣室飘浮', moraleShift: 'normal' },
        },
      });
    }
  }

  // 2.5 T1 序章彩蛋暗线：陈小宇 × 曙光竞技专题追踪
  const chenInfo = findDawnAndChenXiaoyu(state);
  if (chenInfo && (chenInfo.roundGoals > 0 || round % 3 === 1 || chenInfo.tier === curTier)) {
    const { clubName, tier: chenTier, player: xy, rank, points, roundGoals, roundAssists } = chenInfo;
    const tierShort = getLeagueTierInfo(chenTier).shortLabel;
    const goldTag = (xy.goldTraits?.length ?? 0) > 0 ? ` · 金标【${xy.goldTraits![0]}+】` : '';
    const isReunion = chenTier === curTier;
    const headline = isReunion
      ? `【顶峰重逢】#${xy.shirtNumber} 陈小宇领衔 ${clubName} 征战${tierShort}，师徒交锋倒计时`
      : roundGoals >= 2
      ? `【${tierShort}焦点】陈小宇独中 ${roundGoals} 元助 ${clubName} 抢分，本季已轰 ${xy.seasonStats.goals} 球`
      : roundGoals === 1
      ? `【故人星光】#${xy.shirtNumber} 陈小宇再破门！${clubName} 暂居${tierShort}第 ${rank} 名`
      : `【${tierShort}专访】${xy.age} 岁陈小宇稳步蜕变（CA ${xy.ca}），坦言仍在关注昔日恩师`;

    const body = isReunion
      ? `昔日梅利纳老队长托付的少年陈小宇（${xy.age}岁，CA ${xy.ca}${goldTag}）如今已是 ${clubName} 锋线支柱，本季贡献 ${xy.seasonStats.goals} 球 ${xy.seasonStats.assists} 助。如今你率领 ${userClubName} 杀入同级联赛，演播室已将两队交锋列为本季重磅焦点。`
      : `在 ${getLeagueTierInfo(chenTier).name} 第 ${round} 轮战罢，${clubName} 积 ${points} 分暂列第 ${rank} 名。当年你在曙光竞技带过的年轻前锋 #${xy.shirtNumber} 陈小宇（${xy.age}岁，CA ${xy.ca}${goldTag}）本轮贡献 ${roundGoals} 球 ${roundAssists} 助，赛季累计 ${xy.seasonStats.goals} 球 ${xy.seasonStats.assists} 助。赛后他在混合区笑道：“我每天都在看低级别联赛快报，等恩师杀上来！”`;

    candidates.push({
      id: `news_chen_${season}_${round}`,
      category: 'world',
      tone: 'datalab',
      priority: isReunion ? 88 : roundGoals >= 2 ? 85 : 74,
      headline,
      summary: `${clubName}（T${chenTier} 第${rank}名）· 陈小宇 CA ${xy.ca}，本季 ${xy.seasonStats.goals}球${xy.seasonStats.assists}助。`,
      body,
      playerId: xy.id,
      clubName,
      statsBadge: `T${chenTier} · CA ${xy.ca} · ${xy.seasonStats.goals}球${xy.seasonStats.assists}助`,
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
    candidates.push({
      id: `news_alumni_${season}_${round}_${al.playerId}`,
      category: 'alumni',
      tone: 'tabloid',
      priority: 77,
      headline: `【旧将追踪】当年 ¥${al.soldPrice}万 转投${tierShort}的 ${al.name} 近况火热`,
      summary: `在 ${al.destClub}（T${al.destTier}）真实出战，已贡献 ${al.simGoals}球${al.simAssists}助，估值 ¥${al.simValue}万。`,
      body: `还记得第 ${al.soldSeason} 季从 ${userClubName} 走出的 ${al.name} 吗？这位当年以 ¥${al.soldPrice}万 转会 ${al.destClub}（${getLeagueTierInfo(al.destTier).name}）的旧将，如今已成长至 CA ${al.simCA}、身价 ¥${al.simValue}万，本季在真实赛程中贡献 ${al.simGoals} 球 ${al.simAssists} 助。点击下方可直接切台前往演播室 CH-${al.destTier} 频道查看他的榜单排名。`,
      statsBadge: `T${al.destTier} 旧将 CA ${al.soldCA}→${al.simCA} · ¥${al.simValue}万`,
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
    const hName = state.clubs.find(c => c.id === biggest.homeClubId)?.name ?? '主队';
    const aName = state.clubs.find(c => c.id === biggest.awayClubId)?.name ?? '客队';
    const hg = biggest.homeGoals ?? 0;
    const ag = biggest.awayGoals ?? 0;
    candidates.push({
      id: `news_round_${season}_${round}`,
      category: 'match',
      tone: 'headline',
      priority: 64,
      headline: `【同轮战报】${hName} ${hg}:${ag} ${aName}，本级联赛积分榜再生波澜`,
      summary: `${getLeagueTierInfo(curTier).shortLabel}第 ${round} 轮全面战罢，争冠与保级集团分差进一步拉近。`,
      body: `在本轮同时进行的其他焦点战中，${hName} 与 ${aName} 战成 ${hg}:${ag}。随着赛程深入，${getLeagueTierInfo(curTier).name} 的升级名额争夺已进入白热化阶段，每一轮的净胜球都可能决定赛季末的去留。`,
      actionTab: 'league',
      actionTier: curTier,
    });
  }

  // 5. 跨级别真实焦点故事（扫描非玩家级别 worldTierSeasons 提取真实大胜、爆冷或榜首大战）
  const pyr = state.leaguePyramid ?? {};
  const seasons = state.worldTierSeasons ?? {};
  const otherTiers = [1, 2, 3, 4, 5, 6, 7].filter(t => t !== curTier && seasons[t] && !seasons[t].finished);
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
      const headline = Math.abs(hg - ag) >= 3
        ? `【T${pickTier} ${tierShort}大胜】${hEntry?.name ?? '主队'} ${hg}:${ag} ${aEntry?.name ?? '客队'}`
        : `【T${pickTier} 金字塔快讯】${leader?.clubName ?? '领头羊'} ${leader?.points ?? 0} 分领跑${tierShort}`;
      candidates.push({
        id: `news_world_real_${season}_${round}_t${pickTier}`,
        category: 'world',
        tone: 'rival',
        priority: 62,
        headline,
        summary: `${getLeagueTierInfo(pickTier).name}第 ${lastR} 轮真实赛果出炉，点击可切台直达 CH-${pickTier} 频道。`,
        body: `来自全金字塔前线演播室的真实战报：${getLeagueTierInfo(pickTier).name}第 ${lastR} 轮焦点战中，${hEntry?.name ?? '主队'} 与 ${aEntry?.name ?? '客队'} 战成 ${hg}:${ag}。目前 ${leader?.clubName ?? '领头羊'} 积 ${leader?.points ?? 0} 分暂居榜首，所有球队的真实积分与射手榜均可在演播室 CH-${pickTier} 频道实时查验。`,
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
        headline: `【下轮前瞻】${nextOpp.name} 主帅赛前放话：已针对性研究 ${userClubName}`,
        summary: star ? `点名忌惮 ${star.name} 的近期状态，下轮交锋暗流涌动。` : `双方将在第 ${round + 1} 轮迎来正面交锋。`,
        body: `随着第 ${round + 1} 轮临近，下一轮对手 ${nextOpp.name} 在赛前采访中直言已仔细复盘过 ${userClubName} 近期录像${star ? `，并特别提醒后防线重点盯防核心 ${star.name}` : ''}。究竟是对手反制奏效，还是我方延续战术压制，下轮见分晓。`,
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
      headline: `【赛后速递】${userClubName} ${ctx.userGoals}:${ctx.oppGoals} 战罢 ${ctx.oppClubName}`,
      summary: `第 ${round} 轮结束，球队正稳步推进本赛季既定目标。`,
      body: `第 ${round} 轮联赛落幕，${userClubName} 与 ${ctx.oppClubName} 激战 90 分钟最终定格在 ${ctx.userGoals}:${ctx.oppGoals}。教练组已将目光投向接下来的训练与备战计划。`,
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
  const userClubName = userClub?.name ?? '我方俱乐部';

  const lead: NewsItem = {
    id: `news_stadium_${season}_${round}_t${toTier}_${Date.now()}`,
    category: 'world',
    tone: 'headline',
    priority: 110,
    headline: `【主场翻修落成】${userClubName} 正式启用 T${toTier} 级「${stadiumTierName}」！`,
    summary: `随着「${triggerBranchName}」扩建竣工，主场工程进度圆满达标，全新外立面与比赛内场全面焕新。`,
    body: `今日上午，${userClubName} 俱乐部举行了简短而热烈的主场焕新剪彩仪式。伴随「${triggerBranchName}」基建升级落成，球队主场正式由 T${fromTier} 级迈入 T${toTier} 级「${stadiumTierName}」时代！全新看台结构、灯光系统与草皮养护标准将在下一场主场比赛日全面投入使用，现场球迷欢呼雀跃，称这是俱乐部迈向更高舞台的里程碑时刻。`,
    clubName: userClubName,
    statsBadge: `球场升级 T${fromTier} → T${toTier} · ${stadiumTierName}`,
    actionTab: 'roster',
  };

  const briefs: NewsItem[] = [
    {
      id: `news_stadium_b1_${season}_${round}_t${toTier}`,
      category: 'match',
      tone: 'datalab',
      priority: 72,
      headline: `主场门户与比赛日内场同步换装 T${toTier} 外观`,
      summary: `球迷入场通道、顶棚灯光与场地氛围均已同步升级，期待下轮主场首秀。`,
      body: `此次扩建不仅翻修了球场外立面与广场设施，比赛日 2D 内场看台与灯光系统也同步跃升至 T${toTier} 规格。`,
    },
    {
      id: `news_stadium_b2_${season}_${round}_t${toTier}`,
      category: 'growth',
      tone: 'tabloid',
      priority: 64,
      headline: `荣誉室剪报提示：本期号外可一键裁剪留念`,
      summary: `点击右上「✂ 剪报」即可将本次主场落成头条永久钉上荣誉室黑板。`,
      body: `从社区红砖球场一路建成顶级殿堂，每一期主场翻修落成号外都是俱乐部王朝编年史的最佳见证。`,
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
