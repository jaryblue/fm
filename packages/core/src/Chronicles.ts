/**
 * 跨赛季多章节长线编年史（7 条主线，覆盖顺风冲级、低级徘徊、降级保级、老将传承、挖角博弈、青训与战术演化）
 * 以及基于真实赛场数据的「赛间缓和期（天气预报 + 轻训练 + 球员沟通）」
 */

import { t } from './i18n';
import { getClubDisplayName } from './regions';
import {
  ChronicleId,
  ChronicleProgress,
  InterMatchPrepState,
  LeagueClub,
  LeagueSaveState,
  MatchWeather,
  PendingStoryEvent,
  StandingRow,
} from './types';
import { buildOpponentMatchupIntel } from './OpponentScouting';

export interface ChronicleDef {
  id: ChronicleId;
  title: string;
  subtitle: string;
  artId: string;
  unlockHint: string;
  maxChapters: number;
}

function makeChronicleDef(id: ChronicleId, artId: string, maxChapters = 4): ChronicleDef {
  return {
    id,
    get title() { return t(`chron.def.${id}.title`); },
    get subtitle() { return t(`chron.def.${id}.sub`); },
    artId,
    get unlockHint() { return t(`chron.def.${id}.hint`); },
    maxChapters,
  };
}

export const CHRONICLE_DEFS: ChronicleDef[] = [
  makeChronicleDef('pyramid_climb', 'story_underdog'),
  makeChronicleDef('relegation_fight', 'story_relegation'),
  makeChronicleDef('captain_torch', 'story_veteran'),
  makeChronicleDef('scout_poach', 'story_poach'),
  makeChronicleDef('academy_roots', 'story_academy'),
  makeChronicleDef('tactician_path', 'story_tactician'),
  makeChronicleDef('rival_chronicle', 'story_revenge'),
];

export const WEATHER_INFO: Record<MatchWeather, { label: string; tip: string; color: string }> = {
  sunny: { get label() { return t('chron.weather.sunny.label'); }, get tip() { return t('chron.weather.sunny.tip'); }, color: '#FACC15' },
  rain:  { get label() { return t('chron.weather.rain.label'); },  get tip() { return t('chron.weather.rain.tip'); },  color: '#38BDF8' },
  wind:  { get label() { return t('chron.weather.wind.label'); },  get tip() { return t('chron.weather.wind.tip'); },  color: '#A5B4FC' },
  heat:  { get label() { return t('chron.weather.heat.label'); },  get tip() { return t('chron.weather.heat.tip'); },  color: '#FB923C' },
};

export function ensureChronicles(state: LeagueSaveState): Record<ChronicleId, ChronicleProgress> {
  if (!state.chronicles) {
    state.chronicles = {} as Record<ChronicleId, ChronicleProgress>;
  }
  for (const def of CHRONICLE_DEFS) {
    if (!state.chronicles[def.id]) {
      state.chronicles[def.id] = {
        id: def.id,
        title: def.title,
        subtitle: def.subtitle,
        artId: def.artId,
        status: def.id === 'pyramid_climb' ? 'active' : 'locked',
        chapter: def.id === 'pyramid_climb' ? 1 : 0,
        maxChapters: def.maxChapters,
        startSeason: def.id === 'pyramid_climb' ? (state.seasonNumber || 1) : undefined,
        startTier: def.id === 'pyramid_climb' ? (state.currentTier ?? 7) : undefined,
        keyPeople: [],
        choicesMade: [],
        statSnapshot: t('chron.wait'),
        flags: [],
      };
    }
  }
  return state.chronicles;
}

export function createInterMatchPrep(state: LeagueSaveState, userClub: LeagueClub): InterMatchPrepState {
  const roll = Math.random();
  const weather: MatchWeather =
    roll < 0.48 ? 'sunny' :
    roll < 0.68 ? 'rain' :
    roll < 0.84 ? 'wind' : 'heat';

  const starterSet = new Set(userClub.starterIds);
  let playerTalk: InterMatchPrepState['playerTalk'] = null;

  // 基于真实数据挑选 1 名有合理诉求的球员沟通（体能疲惫预警 / 士气低迷 / 疲劳主力 / 板凳饥渴 / 火热射手）
  const strainedStarter = userClub.squad
    .filter(p => (p.injuredRounds ?? 0) <= 0 && p.strainWarning)
    .sort((a, b) => (a.fitness ?? 100) - (b.fitness ?? 100))[0];

  const lowMoralePlayer = userClub.squad
    .filter(p => (p.injuredRounds ?? 0) <= 0 && p.morale === 'low')
    .sort((a, b) => b.ca - a.ca)[0];

  const tiredStarter = userClub.squad
    .filter(p => starterSet.has(p.id) && (p.injuredRounds ?? 0) <= 0 && (p.fitness ?? 100) < 58 && p.role !== 'GK')
    .sort((a, b) => (a.fitness ?? 100) - (b.fitness ?? 100))[0];

  const hungrySub = userClub.squad
    .filter(p => !starterSet.has(p.id) && (p.suspendedRounds ?? 0) <= 0 && (p.injuredRounds ?? 0) <= 0 && p.ca >= 58 && (p.seasonStats.appearances ?? 0) <= Math.max(1, state.currentRound - 4))
    .sort((a, b) => b.ca - a.ca)[0];

  const hotScorer = userClub.squad
    .filter(p => (p.injuredRounds ?? 0) <= 0 && (p.seasonStats.goals ?? 0) >= 3 && (p.fitness ?? 100) >= 70)
    .sort((a, b) => (b.seasonStats.goals ?? 0) - (a.seasonStats.goals ?? 0))[0];

  if (strainedStarter) {
    playerTalk = {
      id: `talk_strain_${state.currentRound}_${strainedStarter.id}`,
      playerId: strainedStarter.id,
      playerName: strainedStarter.name,
      role: strainedStarter.role,
      prompt: t('chron.talk.strain.prompt', { fit: Math.round(strainedStarter.fitness ?? 55) }),
      optA: { label: t('chron.talk.strain.optA'), effectDesc: t('chron.talk.strain.descA'), kind: 'rest' },
      optB: { label: t('chron.talk.strain.optB'), effectDesc: t('chron.talk.strain.descB'), kind: 'boost' },
    };
  } else if (lowMoralePlayer) {
    playerTalk = {
      id: `talk_morale_${state.currentRound}_${lowMoralePlayer.id}`,
      playerId: lowMoralePlayer.id,
      playerName: lowMoralePlayer.name,
      role: lowMoralePlayer.role,
      prompt: t('chron.talk.morale.prompt'),
      optA: { label: t('chron.talk.morale.optA'), effectDesc: t('chron.talk.morale.descA'), kind: 'promise_start' },
      optB: { label: t('chron.talk.morale.optB'), effectDesc: t('chron.talk.morale.descB'), kind: 'promise_sub' },
    };
  } else if (tiredStarter && Math.random() < 0.55) {
    playerTalk = {
      id: `talk_tired_${state.currentRound}_${tiredStarter.id}`,
      playerId: tiredStarter.id,
      playerName: tiredStarter.name,
      role: tiredStarter.role,
      prompt: t('chron.talk.tired.prompt', { fit: Math.round(tiredStarter.fitness ?? 50) }),
      optA: { label: t('chron.talk.tired.optA'), effectDesc: t('chron.talk.tired.descA'), kind: 'rest' },
      optB: { label: t('chron.talk.tired.optB'), effectDesc: t('chron.talk.tired.descB'), kind: 'boost' },
    };
  } else if (hungrySub && Math.random() < 0.50) {
    playerTalk = {
      id: `talk_sub_${state.currentRound}_${hungrySub.id}`,
      playerId: hungrySub.id,
      playerName: hungrySub.name,
      role: hungrySub.role,
      prompt: t('chron.talk.sub.prompt', { ca: hungrySub.ca }),
      optA: { label: t('chron.talk.sub.optA'), effectDesc: t('chron.talk.sub.descA'), kind: 'promise_start' },
      optB: { label: t('chron.talk.sub.optB'), effectDesc: t('chron.talk.sub.descB'), kind: 'promise_sub' },
    };
  } else if (hotScorer && Math.random() < 0.35) {
    playerTalk = {
      id: `talk_hot_${state.currentRound}_${hotScorer.id}`,
      playerId: hotScorer.id,
      playerName: hotScorer.name,
      role: hotScorer.role,
      prompt: t('chron.talk.hot.prompt', { goals: hotScorer.seasonStats.goals }),
      optA: { label: t('chron.talk.hot.optA'), effectDesc: t('chron.talk.hot.descA'), kind: 'boost' },
      optB: { label: t('chron.talk.hot.optB'), effectDesc: t('chron.talk.hot.descB'), kind: 'promise_sub' },
    };
  }

  return {
    round: state.currentRound,
    actionsLeft: 1,
    weather,
    matchupIntel: buildOpponentMatchupIntel(state, userClub, weather),
    playerTalk,
  };
}

/**
 * 新赛季开局保底触发：每个新赛季必定承接/推进 1 条核心主线（第1季默认金字塔第1章）
 */
export function triggerSeasonStartChronicle(
  state: LeagueSaveState,
  userClub: LeagueClub
): PendingStoryEvent | null {
  const chrons = ensureChronicles(state);
  state.chronicleSeasonAdvancedIds = state.chronicleSeasonAdvancedIds ?? [];
  if (state.seasonNumber <= 1) {
    if (!state.chronicleSeasonAdvancedIds.includes('pyramid_climb')) {
      state.chronicleSeasonAdvancedIds.push('pyramid_climb');
    }
    return null;
  }

  const tier = state.currentTier ?? 7;
  const stayed = state.stayedTierCount ?? 0;
  const pyr = chrons.pyramid_climb;

  // 1. 优先承接未完结的金字塔主线（升级或停留满2季）
  if (pyr.status === 'active' && pyr.chapter < pyr.maxChapters && (tier < (pyr.startTier ?? 7) || stayed >= 2 || pyr.chapter === 1)) {
    const isStagnant = stayed >= 2 && tier >= 6;
    pyr.statSnapshot = t('chron.ev.pyr_snap', { season: state.seasonNumber, tier, stayed: stayed + 1 });
    return {
      id: `chr_pyr_s${state.seasonNumber}_ch${pyr.chapter + 1}`,
      kind: 'choice',
      round: 1,
      chronicleId: 'pyramid_climb',
      artId: isStagnant ? 'story_relegation' : 'story_underdog',
      badge: t('chron.ev.pyr_start.badge', { ch: pyr.chapter + 1 }),
      title: isStagnant ? t('chron.ev.pyr.title_stag', { tier }) : t('chron.ev.pyr.title_up', { tier }),
      body: isStagnant
        ? t('chron.ev.pyr_start.body_stag', { tier })
        : t('chron.ev.pyr_start.body_up', { club: getClubDisplayName(userClub), tier }),
      options: [
        { id: 'pyr_s_a', label: t('chron.ev.pyr_start.optA'), effectDesc: t('chron.ev.pyr_start.descA'), effect: { staminaBonus: 4, defendingBonus: 2 }, metaPointsDelta: 3 },
        { id: 'pyr_s_b', label: t('chron.ev.pyr_start.optB'), effectDesc: t('chron.ev.pyr_start.descB'), effect: { shootingBonus: 3, paceBonus: 3 } },
      ],
    };
  }

  // 2. 承接进行中的袖标与薪火
  const cap = chrons.captain_torch;
  if (cap.status === 'active' && cap.chapter < cap.maxChapters) {
    const veteran = [...userClub.squad].filter(p => p.age >= 28).sort((a, b) => b.ca - a.ca)[0];
    const rookie = [...userClub.squad].filter(p => p.age <= 22 && p.role !== 'GK').sort((a, b) => (b.pa ?? b.ca) - (a.pa ?? a.ca))[0];
    if (veteran && rookie) {
      cap.statSnapshot = t('chron.ev.cap_start.snap', { vet: cap.keyPeople[0] || veteran.name, rookie: cap.keyPeople[1] || rookie.name });
      return {
        id: `chr_cap_s${state.seasonNumber}_ch${cap.chapter + 1}`,
        kind: 'choice',
        round: 1,
        chronicleId: 'captain_torch',
        artId: 'story_veteran',
        badge: t('chron.ev.cap_start.badge', { ch: cap.chapter + 1 }),
        title: t('chron.ev.cap_start.title'),
        body: t('chron.ev.cap_start.body', { rookie: rookie.name, vet: veteran.name }),
        options: [
          { id: 'cap_s_a', label: t('chron.ev.cap.optA_young', { rookie: rookie.name }), effectDesc: t('chron.ev.cap.descA_young'), youngBoost: true, metaPointsDelta: 3 },
          { id: 'cap_s_b', label: t('chron.ev.cap.optB_vet', { vet: veteran.name }), effectDesc: t('chron.ev.cap.descB_vet'), veteranBoost: true },
        ],
      };
    }
  }

  // 3. 若宿敌交锋已满 3 次且尚未解锁，开季开启宿敌编年史
  const riv = chrons.rival_chronicle;
  const rivalRec = Object.values(state.opponentIntel ?? {}).find(r => r.playedCount >= 3);
  if (riv.status === 'locked' && rivalRec) {
    const rivalClub = state.clubs.find(c => c.id === rivalRec.clubId);
    const rName = rivalClub?.name ?? t('chron.ev.rival_fb');
    riv.status = 'active';
    riv.chapter = 1;
    riv.startSeason = state.seasonNumber;
    riv.startTier = tier;
    riv.keyPeople = [rName];
    riv.statSnapshot = t('chron.ev.riv_start.snap', { rival: rName, count: rivalRec.playedCount, w: rivalRec.wins, d: rivalRec.draws, l: rivalRec.losses });
    return {
      id: `chr_riv_1_s${state.seasonNumber}`,
      kind: 'choice',
      round: 1,
      chronicleId: 'rival_chronicle',
      artId: 'story_revenge',
      badge: t('chron.ev.riv_start.badge'),
      title: t('chron.ev.riv_start.title', { rival: rName }),
      body: t('chron.ev.riv_start.body', { rival: rName, count: rivalRec.playedCount }),
      options: [
        { id: 'riv_1_a', label: t('chron.ev.riv_start.optA'), effectDesc: t('chron.ev.riv_start.descA'), effect: { defendingBonus: 3, goalkeepingBonus: 2 } },
        { id: 'riv_1_b', label: t('chron.ev.riv_start.optB'), effectDesc: t('chron.ev.riv_start.descB'), effect: { shootingBonus: 3, paceBonus: 2 } },
      ],
    };
  }

  return null;
}

/**
 * 评估并触发跨赛季主线章节事件（固定检查节点 + 单季1+1上限 + 每季每线最多1章）
 */
export function evaluateChronicleTrigger(
  state: LeagueSaveState,
  userClub: LeagueClub,
  standings: StandingRow[]
): PendingStoryEvent | null {
  if (state.pendingStoryEvent) return null;
  const round = state.currentRound;
  // 仅在固定节点（第12轮半程前、第24轮冲刺期）检查触发，避免每场乱弹
  if (round !== 12 && round !== 24) return null;

  const chrons = ensureChronicles(state);
  const advIds = state.chronicleSeasonAdvancedIds ?? [];
  if (advIds.length >= 2) return null;
  const advSet = new Set(advIds);
  const canUnlockNew = !state.chronicleExtraUnlockedThisSeason;

  const tier = state.currentTier ?? 7;
  const rankIdx = standings.findIndex(r => r.clubId === userClub.id);
  const rank = rankIdx >= 0 ? rankIdx + 1 : 9;
  const stayed = state.stayedTierCount ?? 0;
  const winless = state.winlessStreak ?? 0;

  // 1. 泥潭保级线：连续5轮不胜，或第18轮后仍处于降级区(后3名)
  const rel = chrons.relegation_fight;
  if (!advSet.has('relegation_fight') && rel.status !== 'completed' && (winless >= 5 || (round >= 18 && rank >= Math.max(12, standings.length - 2)))) {
    if (rel.status === 'locked' && canUnlockNew) {
      rel.status = 'active';
      rel.chapter = 1;
      rel.startSeason = state.seasonNumber;
      rel.startTier = tier;
      rel.keyPeople = [getClubDisplayName(userClub)];
      rel.statSnapshot = t('chron.ev.rel1.snap', { season: state.seasonNumber, round, rank, winless });
      return {
        id: `chr_rel_1_s${state.seasonNumber}_r${round}`,
        kind: 'choice',
        round,
        chronicleId: 'relegation_fight',
        artId: 'story_relegation',
        badge: t('chron.ev.rel1.badge'),
        title: t('chron.ev.rel1.title'),
        body: t('chron.ev.rel1.body', { club: getClubDisplayName(userClub), rank }),
        options: [
          { id: 'rel_1_a', label: t('chron.ev.rel1.optA'), effectDesc: t('chron.ev.rel1.descA'), effect: { defendingBonus: 3, goalkeepingBonus: 3 } },
          { id: 'rel_1_b', label: t('chron.ev.rel1.optB'), effectDesc: t('chron.ev.rel1.descB'), effect: { shootingBonus: 3, paceBonus: 2 } },
        ],
      };
    }
    if (rel.status === 'active' && rel.chapter < rel.maxChapters && round >= 24) {
      rel.statSnapshot = t('chron.ev.rel2.snap', { season: state.seasonNumber, round, rank });
      return {
        id: `chr_rel_${rel.chapter + 1}_s${state.seasonNumber}_r${round}`,
        kind: 'choice',
        round,
        chronicleId: 'relegation_fight',
        artId: 'story_relegation',
        badge: t('chron.ev.rel2.badge', { ch: rel.chapter + 1 }),
        title: t('chron.ev.rel2.title'),
        body: t('chron.ev.rel2.body'),
        options: [
          { id: 'rel_3_a', label: t('chron.ev.rel2.optA'), effectDesc: t('chron.ev.rel2.descA'), effect: { defendingBonus: 4, staminaBonus: 4 } },
          { id: 'rel_3_b', label: t('chron.ev.rel2.optB'), effectDesc: t('chron.ev.rel2.descB'), effect: { paceBonus: 3 }, metaPointsDelta: 4 },
        ],
      };
    }
  }

  // 2. 宿敌编年史：与同一对手累计交锋 >= 3 次
  const riv = chrons.rival_chronicle;
  if (!advSet.has('rival_chronicle') && riv.status !== 'completed') {
    const rivalRec = Object.values(state.opponentIntel ?? {}).find(r => r.playedCount >= 3);
    if (rivalRec && riv.status === 'locked' && canUnlockNew) {
      const rivalClub = state.clubs.find(c => c.id === rivalRec.clubId);
      const rName = rivalClub?.name ?? t('chron.ev.rival_fb');
      riv.status = 'active';
      riv.chapter = 1;
      riv.startSeason = state.seasonNumber;
      riv.startTier = tier;
      riv.keyPeople = [rName];
      riv.statSnapshot = t('chron.ev.riv1.snap', { rival: rName, count: rivalRec.playedCount });
      return {
        id: `chr_riv_1_s${state.seasonNumber}_r${round}`,
        kind: 'choice',
        round,
        chronicleId: 'rival_chronicle',
        artId: 'story_revenge',
        badge: t('chron.ev.riv1.badge'),
        title: t('chron.ev.riv1.title', { rival: rName }),
        body: t('chron.ev.riv1.body', { rival: rName, count: rivalRec.playedCount, w: rivalRec.wins, d: rivalRec.draws, l: rivalRec.losses }),
        options: [
          { id: 'riv_c_a', label: t('chron.ev.riv1.optA'), effectDesc: t('chron.ev.riv1.descA'), effect: { passingBonus: 3, defendingBonus: 2 } },
          { id: 'riv_c_b', label: t('chron.ev.riv1.optB'), effectDesc: t('chron.ev.riv1.descB'), effect: { shootingBonus: 3, paceBonus: 2 } },
        ],
      };
    }
  }

  // 3. 球探风云：队内有球员单季进球+助攻 >= 12 或 CA >= 76
  const poach = chrons.scout_poach;
  if (!advSet.has('scout_poach') && poach.status === 'locked' && canUnlockNew) {
    const star = [...userClub.squad]
      .filter(p => p.role !== 'GK' && ((p.seasonStats.goals ?? 0) + (p.seasonStats.assists ?? 0) >= 12 || p.ca >= 76))
      .sort((a, b) => (b.seasonStats.goals + b.seasonStats.assists) - (a.seasonStats.goals + a.seasonStats.assists))[0];
    if (star) {
      poach.status = 'active';
      poach.chapter = 1;
      poach.startSeason = state.seasonNumber;
      poach.startTier = tier;
      poach.keyPeople = [star.name];
      poach.statSnapshot = t('chron.ev.poach1.snap', { star: star.name, g: star.seasonStats.goals, a: star.seasonStats.assists, ca: star.ca });
      return {
        id: `chr_poach_1_s${state.seasonNumber}_r${round}`,
        kind: 'choice',
        round,
        chronicleId: 'scout_poach',
        artId: 'story_poach',
        badge: t('chron.ev.poach1.badge'),
        title: t('chron.ev.poach1.title', { star: star.name }),
        body: t('chron.ev.poach1.body', { star: star.name, g: star.seasonStats.goals, a: star.seasonStats.assists, ca: star.ca }),
        options: [
          { id: 'poach_1_a', label: t('chron.ev.poach1.optA'), effectDesc: t('chron.ev.poach1.descA'), effect: { shootingBonus: 2, passingBonus: 2 } },
          { id: 'poach_1_b', label: t('chron.ev.poach1.optB'), effectDesc: t('chron.ev.poach1.descB'), metaPointsDelta: 5 },
        ],
      };
    }
  }

  // 4. 袖标与薪火：拥有29+岁(出场>=12)老将与U21(CA>=62)新秀
  const cap = chrons.captain_torch;
  if (!advSet.has('captain_torch') && cap.status !== 'completed') {
    const veteran = [...userClub.squad].filter(p => p.age >= 29 && (p.seasonStats.appearances ?? 0) >= 12).sort((a, b) => b.ca - a.ca)[0];
    const rookie = [...userClub.squad].filter(p => p.age <= 21 && p.ca >= 62 && p.role !== 'GK').sort((a, b) => (b.pa ?? b.ca) - (a.pa ?? a.ca))[0];
    if (veteran && rookie) {
      if (cap.status === 'locked' && canUnlockNew) {
        cap.status = 'active';
        cap.chapter = 1;
        cap.startSeason = state.seasonNumber;
        cap.startTier = tier;
        cap.keyPeople = [veteran.name, rookie.name];
        cap.statSnapshot = t('chron.ev.cap1.snap', { vet: veteran.name, vAge: veteran.age, rookie: rookie.name, rAge: rookie.age });
        return {
          id: `chr_cap_1_s${state.seasonNumber}_r${round}`,
          kind: 'choice',
          round,
          chronicleId: 'captain_torch',
          artId: 'story_veteran',
          badge: t('chron.ev.cap1.badge'),
          title: t('chron.ev.cap1.title'),
          body: t('chron.ev.cap1.body', { vAge: veteran.age, vet: veteran.name, rookie: rookie.name, rAge: rookie.age, rCa: rookie.ca }),
          options: [
            { id: 'cap_1_a', label: t('chron.ev.cap1.optA', { vet: veteran.name }), effectDesc: t('chron.ev.cap1.descA'), youngBoost: true },
            { id: 'cap_1_b', label: t('chron.ev.cap1.optB'), effectDesc: t('chron.ev.cap1.descB'), veteranBoost: true },
          ],
        };
      }
      if (cap.status === 'active' && cap.chapter < cap.maxChapters && state.seasonNumber > (cap.startSeason ?? 1)) {
        cap.statSnapshot = t('chron.ev.cap2.snap', { vet: cap.keyPeople[0] || veteran.name, rookie: cap.keyPeople[1] || rookie.name });
        return {
          id: `chr_cap_${cap.chapter + 1}_s${state.seasonNumber}_r${round}`,
          kind: 'choice',
          round,
          chronicleId: 'captain_torch',
          artId: 'story_veteran',
          badge: t('chron.ev.cap2.badge', { ch: cap.chapter + 1 }),
          title: t('chron.ev.cap2.title'),
          body: t('chron.ev.cap2.body', { rookie: rookie.name, vet: veteran.name }),
          options: [
            { id: 'cap_2_a', label: t('chron.ev.cap.optA_young', { rookie: rookie.name }), effectDesc: t('chron.ev.cap.descA_young'), youngBoost: true, metaPointsDelta: 3 },
            { id: 'cap_2_b', label: t('chron.ev.cap.optB_vet', { vet: veteran.name }), effectDesc: t('chron.ev.cap.descB_vet'), veteranBoost: true },
          ],
        };
      }
    }
  }

  // 5. 本土青训：单季U23球员累计出场 >= 45 人次
  const aca = chrons.academy_roots;
  const u23Apps = userClub.squad.filter(p => p.age <= 23).reduce((s, p) => s + (p.seasonStats.appearances ?? 0), 0);
  if (!advSet.has('academy_roots') && aca.status === 'locked' && canUnlockNew && u23Apps >= 45) {
    aca.status = 'active';
    aca.chapter = 1;
    aca.startSeason = state.seasonNumber;
    aca.startTier = tier;
    aca.statSnapshot = t('chron.ev.aca1.snap', { apps: u23Apps });
    return {
      id: `chr_aca_1_s${state.seasonNumber}_r${round}`,
      kind: 'choice',
      round,
      chronicleId: 'academy_roots',
      artId: 'story_academy',
      badge: t('chron.ev.aca1.badge'),
      title: t('chron.ev.aca1.title'),
      body: t('chron.ev.aca1.body', { apps: u23Apps }),
      options: [
        { id: 'aca_1_a', label: t('chron.ev.aca1.optA'), effectDesc: t('chron.ev.aca1.descA'), youngBoost: true },
        { id: 'aca_1_b', label: t('chron.ev.aca1.optB'), effectDesc: t('chron.ev.aca1.descB'), effect: { staminaBonus: 4, passingBonus: 2 } },
      ],
    };
  }

  // 6. 战术先驱：第12轮起且拥有至少1项 Lv.2 战术熟练度 (XP >= 6)
  const tac = chrons.tactician_path;
  const hasLv2Mastery =
    Object.values(state.tacticalMastery?.formations ?? {}).some(xp => xp >= 6) ||
    Object.values(state.tacticalMastery?.styles ?? {}).some(xp => xp >= 6);
  if (!advSet.has('tactician_path') && tac.status === 'locked' && canUnlockNew && hasLv2Mastery) {
    tac.status = 'active';
    tac.chapter = 1;
    tac.startSeason = state.seasonNumber;
    tac.startTier = tier;
    tac.keyPeople = [userClub.formation];
    tac.statSnapshot = t('chron.ev.tac1.snap', { fm: userClub.formation, round });
    return {
      id: `chr_tac_1_s${state.seasonNumber}_r${round}`,
      kind: 'choice',
      round,
      chronicleId: 'tactician_path',
      artId: 'story_tactician',
      badge: t('chron.ev.tac1.badge'),
      title: t('chron.ev.tac1.title'),
      body: t('chron.ev.tac1.body', { fm: userClub.formation }),
      options: [
        { id: 'tac_1_a', label: t('chron.ev.tac1.optA'), effectDesc: t('chron.ev.tac1.descA'), effect: { passingBonus: 3, defendingBonus: 2 } },
        { id: 'tac_1_b', label: t('chron.ev.tac1.optB'), effectDesc: t('chron.ev.tac1.descB'), effect: { paceBonus: 3, shootingBonus: 2 } },
      ],
    };
  }

  // 7. 草根崛起：仅当已升级或同级停留满2季时在检查点推进下一章
  const pyr = chrons.pyramid_climb;
  if (!advSet.has('pyramid_climb') && pyr.status === 'active' && pyr.chapter < pyr.maxChapters && (stayed >= 2 || tier < 7)) {
    const isStagnant = stayed >= 2 && tier >= 6;
    pyr.statSnapshot = t('chron.ev.pyr_snap', { season: state.seasonNumber, tier, stayed: stayed + 1 });
    return {
      id: `chr_pyr_${pyr.chapter + 1}_s${state.seasonNumber}_r${round}`,
      kind: 'choice',
      round,
      chronicleId: 'pyramid_climb',
      artId: isStagnant ? 'story_relegation' : 'story_underdog',
      badge: t('chron.ev.pyr.badge', { ch: pyr.chapter + 1 }),
      title: isStagnant ? t('chron.ev.pyr.title_stag', { tier }) : t('chron.ev.pyr.title_up', { tier }),
      body: isStagnant
        ? t('chron.ev.pyr.body_stag', { tier })
        : t('chron.ev.pyr.body_up', { club: getClubDisplayName(userClub) }),
      options: [
        { id: 'pyr_2_a', label: t('chron.ev.pyr.optA'), effectDesc: t('chron.ev.pyr_start.descA'), effect: { staminaBonus: 4, defendingBonus: 2 }, metaPointsDelta: 3 },
        { id: 'pyr_2_b', label: t('chron.ev.pyr.optB'), effectDesc: t('chron.ev.pyr_start.descB'), effect: { shootingBonus: 3, paceBonus: 3 } },
      ],
    };
  }

  return null;
}

export function recordChronicleChoice(
  state: LeagueSaveState,
  ev: PendingStoryEvent,
  optionLabel: string
): void {
  if (!ev.chronicleId) return;
  const chrons = ensureChronicles(state);
  const c = chrons[ev.chronicleId];
  if (!c) return;
  c.status = 'active';
  c.choicesMade.push(`S${state.seasonNumber} R${ev.round}: ${optionLabel}`);
  c.flags.push(ev.id);
  state.chronicleSeasonAdvancedIds = state.chronicleSeasonAdvancedIds ?? [];
  if (!state.chronicleSeasonAdvancedIds.includes(ev.chronicleId)) {
    state.chronicleSeasonAdvancedIds.push(ev.chronicleId);
  }
  if (ev.id.includes('_1_') && ev.chronicleId !== 'pyramid_climb') {
    state.chronicleExtraUnlockedThisSeason = true;
  }
  c.chapter = Math.min(c.maxChapters, c.chapter + 1);
  if (c.chapter >= c.maxChapters) {
    c.status = 'completed';
    c.endSeason = state.seasonNumber;
    c.endTier = state.currentTier ?? 7;
    if (!c.memorableMoment) {
      c.memorableMoment = t('chron.done', { season: state.seasonNumber, round: ev.round });
    }
  }
}

export function recordChronicleMoment(
  state: LeagueSaveState,
  chronicleId: ChronicleId,
  momentText: string,
  markComplete = false
): void {
  const chrons = ensureChronicles(state);
  const c = chrons[chronicleId];
  if (!c || c.status === 'locked') return;
  c.memorableMoment = momentText;
  if (markComplete) {
    c.status = 'completed';
    c.chapter = c.maxChapters;
    c.endSeason = state.seasonNumber;
    c.endTier = state.currentTier ?? 7;
  }
}
