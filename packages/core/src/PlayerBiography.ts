/**
 * 球员完整生涯传记引擎（紧凑元组 + 共享俱乐部字典，无条数上限）
 * 记录：转会轨迹、逐季出场/进球/助攻/零封/评分/身价、帽子戏法/绝杀/金标觉醒/夺冠等大事记、完整身价曲线
 */

import { formatAmount, t, tTrait } from './i18n';
import { DraftPlayer, LeagueSaveState } from './types';

/** 赛季台账紧凑元组：[season, tier, clubIdx, apps, goals, assists, cleanSheets, ratingX10, ca, marketValue, honorMask] */
export type BioSeasonTuple = [
  number, // 0: season
  number, // 1: tier (1..7)
  number, // 2: clubIdx in state.bioClubDict
  number, // 3: appearances
  number, // 4: goals
  number, // 5: assists
  number, // 6: cleanSheets
  number, // 7: avgRating * 10 (e.g. 74 => 7.4)
  number, // 8: end-of-season CA
  number, // 9: end-of-season marketValue (万元)
  number, // 10: honorMask bitfield
];

/** 荣誉位掩码 */
export const BIO_HONOR = {
  CHAMPION: 1,
  GOLDEN_BOOT: 2,
  TOP_ASSISTER: 4,
  GOLDEN_GLOVE: 8,
  MVP: 16,
  PROMOTED: 32,
  RELEGATED: 64,
} as const;

/** 事件类型短码 */
export const BIO_EVENT = {
  JOIN_TRANSFER: 1,  // 转会加盟: clubIdx=俱乐部, v1=转会费(万), v2=级别
  JOIN_ACADEMY: 2,   // 青训提拔: clubIdx=俱乐部, v1=CA, v2=年龄
  JOIN_FREE: 3,      // 自由/开包加盟: clubIdx=俱乐部, v1=CA, v2=级别
  SOLD_OUT: 4,       // 转会离队: clubIdx=下家, v1=转会费(万), v2=下家级别
  POACH_STAY: 5,     // 拒绝豪门挖角留队: clubIdx=豪门, v1=报价(万), v2=豪门级别
  DEBUT: 6,          // 俱乐部首秀: clubIdx=对手, v1=我方球, v2=对方球
  FIRST_GOAL: 7,     // 俱乐部处子球: clubIdx=对手, v1=我方球, v2=对方球
  HAT_TRICK: 8,      // 帽子戏法/大四喜: clubIdx=对手, v1=单场进球数, v2=my*100+opp
  LATE_WINNER: 9,    // 读秒绝杀(85'+): clubIdx=对手, v1=分钟, v2=my*100+opp
  MASTERCLASS: 10,   // 单场封神(评分>=9.0): clubIdx=对手, v1=rating*10, v2=goals*10+assists
  GK_WALL: 11,       // 门线叹息之墙(零封且扑救>=5): clubIdx=对手, v1=扑救数, v2=rating*10
  TRAIT_SILVER: 12,  // 觉醒银标: v1=CA, note=特质名
  TRAIT_GOLD: 13,    // 晋升金标+: v1=CA, note=特质名
  CAPTAIN: 14,       // 任命队长: clubIdx=俱乐部, v1=年龄
  HEIR: 15,          // 继承老队长衣钵: clubIdx=俱乐部, note=特质名
  TROPHY: 16,        // 赢得集体/个人荣誉: clubIdx=俱乐部, v1=honorMask, v2=级别
  INJURY: 17,        // 遭遇伤病: v1=生涯第几次伤病
  RETIRE: 18,        // 官宣退役/挂靴: clubIdx=俱乐部, v1=年龄, v2=生涯出场
  AI_TRANSFER: 19,   // AI 间转会: clubIdx=新东家, v1=转会费(万), v2=新级别
} as const;

export type BioEventCode = (typeof BIO_EVENT)[keyof typeof BIO_EVENT];

/** 重点事件紧凑元组：[season, round, kindCode, clubIdx, v1, v2, note?] */
export type BioEventTuple = [
  number, // 0: season
  number, // 1: round (0 = 休赛期/夏窗)
  number, // 2: BioEventCode
  number, // 3: clubIdx (-1 = 无)
  number, // 4: v1
  number, // 5: v2
  string?, // 6: optional short note (e.g. trait name)
];

/** 身价采样标签短码 */
export const BIO_VAL_TAG = {
  REGULAR: 0,
  JOIN: 1,
  WINTER: 2,
  SEASON_END: 3,
  TRANSFER: 4,
  AWAKEN: 5,
  PEAK: 6,
} as const;

/** 身价曲线紧凑元组：[season, round, marketValue, ca, tagCode] */
export type BioValueTuple = [number, number, number, number, number];

export interface PlayerBioCompact {
  /** 逐季台账（无上限） */
  s?: BioSeasonTuple[];
  /** 生涯重点事件（无上限） */
  e?: BioEventTuple[];
  /** 身价曲线节点（无上限） */
  v?: BioValueTuple[];
}

export function getBioClubIdx(state: LeagueSaveState, clubName?: string): number {
  if (!clubName) return -1;
  const dict = (state.bioClubDict ??= []);
  const idx = dict.indexOf(clubName);
  if (idx >= 0) return idx;
  dict.push(clubName);
  return dict.length - 1;
}

export function resolveBioClubName(dict: string[] | undefined, idx: number): string {
  if (idx < 0 || !dict || idx >= dict.length) return t('bio.club_unknown');
  return dict[idx] || t('bio.club_unknown');
}

export function ensurePlayerBio(p: DraftPlayer): PlayerBioCompact {
  if (!p.bio) p.bio = {};
  return p.bio;
}

/** 记录或更新同一 (season, round) 的身价节点 */
export function recordBioValuePoint(
  p: DraftPlayer,
  season: number,
  round: number,
  marketValue: number,
  ca: number,
  tagCode: number = BIO_VAL_TAG.REGULAR
): void {
  const bio = ensurePlayerBio(p);
  const list = (bio.v ??= []);
  const mv = Math.max(1, Math.round(marketValue));
  const last = list[list.length - 1];
  if (last && last[0] === season && last[1] === round) {
    last[2] = mv;
    last[3] = ca;
    if (tagCode !== BIO_VAL_TAG.REGULAR) last[4] = tagCode;
    return;
  }
  list.push([season, round, mv, ca, tagCode]);
}

/** 写入一条生涯重点事件（无条数上限） */
export function recordBioEvent(
  state: LeagueSaveState,
  p: DraftPlayer,
  season: number,
  round: number,
  kind: BioEventCode,
  clubName?: string,
  v1 = 0,
  v2 = 0,
  note?: string
): void {
  const bio = ensurePlayerBio(p);
  const list = (bio.e ??= []);
  const clubIdx = getBioClubIdx(state, clubName);
  const tuple: BioEventTuple = note ? [season, round, kind, clubIdx, v1, v2, note] : [season, round, kind, clubIdx, v1, v2];
  list.push(tuple);
}

/** 归档单季数据台账（同赛季若已存在则更新） */
export function recordBioSeasonLog(
  state: LeagueSaveState,
  p: DraftPlayer,
  opts: {
    season: number;
    tier: number;
    clubName: string;
    appearances: number;
    goals: number;
    assists: number;
    cleanSheets: number;
    avgRating: number;
    ca: number;
    marketValue: number;
    honorMask?: number;
  }
): void {
  const bio = ensurePlayerBio(p);
  const list = (bio.s ??= []);
  const clubIdx = getBioClubIdx(state, opts.clubName);
  const ratingX10 = Math.round(Math.max(0, Math.min(10, opts.avgRating)) * 10);
  const row: BioSeasonTuple = [
    opts.season,
    opts.tier,
    clubIdx,
    opts.appearances,
    opts.goals,
    opts.assists,
    opts.cleanSheets,
    ratingX10,
    opts.ca,
    Math.max(1, Math.round(opts.marketValue)),
    opts.honorMask ?? 0,
  ];
  const existingIdx = list.findIndex(x => x[0] === opts.season && x[2] === clubIdx);
  if (existingIdx >= 0) {
    list[existingIdx] = row;
  } else {
    list.push(row);
  }
}

/** 为老存档或首次建档的球员补齐入队起点（幂等） */
export function ensurePlayerBioSeeded(
  state: LeagueSaveState,
  p: DraftPlayer,
  clubName: string,
  joinKind: 'transfer' | 'academy' | 'free' = 'free',
  fee = 0
): void {
  const bio = ensurePlayerBio(p);
  const curSeason = state.seasonNumber ?? 1;
  const curTier = state.currentTier ?? 7;
  const mv = p.marketValue ?? p.cost ?? 20;

  if (!bio.v || bio.v.length === 0) {
    if (p.initialSnapshot) {
      recordBioValuePoint(p, p.initialSnapshot.seasonJoined, 0, p.initialSnapshot.marketValue, p.initialSnapshot.ca, BIO_VAL_TAG.JOIN);
      if (p.initialSnapshot.seasonJoined < curSeason || Math.abs(mv - p.initialSnapshot.marketValue) >= 3) {
        recordBioValuePoint(p, curSeason, state.currentRound ?? 1, mv, p.ca, BIO_VAL_TAG.REGULAR);
      }
    } else {
      recordBioValuePoint(p, curSeason, 0, mv, p.ca, BIO_VAL_TAG.JOIN);
    }
  }

  if (!bio.e || bio.e.length === 0) {
    const joinSeason = p.initialSnapshot?.seasonJoined ?? curSeason;
    const code =
      joinKind === 'transfer' ? BIO_EVENT.JOIN_TRANSFER :
      joinKind === 'academy' || p.isAcademy ? BIO_EVENT.JOIN_ACADEMY :
      BIO_EVENT.JOIN_FREE;
    const v1 = joinKind === 'transfer' ? fee : (p.initialSnapshot?.ca ?? p.ca);
    const v2 = joinKind === 'academy' ? (p.initialSnapshot?.age ?? p.age) : curTier;
    recordBioEvent(state, p, joinSeason, 0, code, clubName, v1, v2);
  }
}

export interface FormattedBioEvent {
  season: number;
  round: number;
  timeText: string;
  badge: string;
  color: string;
  bgColor: string;
  text: string;
}

export function formatBioEvent(ev: BioEventTuple, dict?: string[]): FormattedBioEvent {
  const [season, round, code, clubIdx, v1, v2, note] = ev;
  const club = resolveBioClubName(dict, clubIdx);
  const timeText = round > 0 ? `S${season} R${round}` : `S${season}`;
  const decodeScore = (enc: number) => `${Math.floor(enc / 100)}:${enc % 100}`;

  switch (code) {
    case BIO_EVENT.JOIN_TRANSFER:
      return {
        season, round, timeText, badge: t('bio.badge.transfer'), color: '#E0F2FE', bgColor: '#0369A1',
        text: v1 > 0 ? t('bio.ev.join_transfer_fee', { fee: formatAmount(v1), club }) : t('bio.ev.join_transfer_free', { club }),
      };
    case BIO_EVENT.JOIN_ACADEMY:
      return {
        season, round, timeText, badge: t('bio.badge.academy'), color: '#DCFCE7', bgColor: '#15803D',
        text: t('bio.ev.join_academy', { age: v2 || 17, club, ca: v1 }),
      };
    case BIO_EVENT.JOIN_FREE:
      return {
        season, round, timeText, badge: t('bio.badge.join'), color: '#E0F2FE', bgColor: '#1E40AF',
        text: t('bio.ev.join_free', { club, ca: v1 }),
      };
    case BIO_EVENT.SOLD_OUT:
      return {
        season, round, timeText, badge: t('bio.badge.sold'), color: '#FEF3C7', bgColor: '#B45309',
        text: t('bio.ev.sold_out', { fee: formatAmount(v1), tier: v2 || 1, club }),
      };
    case BIO_EVENT.POACH_STAY:
      return {
        season, round, timeText, badge: t('bio.badge.stay'), color: '#FEF9C3', bgColor: '#854D0E',
        text: t('bio.ev.poach_stay', { tier: v2 || 1, club, fee: formatAmount(v1) }),
      };
    case BIO_EVENT.DEBUT:
      return {
        season, round, timeText, badge: t('bio.badge.debut'), color: '#F1F5F9', bgColor: '#334155',
        text: t('bio.ev.debut', { club, my: v1, opp: v2 }),
      };
    case BIO_EVENT.FIRST_GOAL:
      return {
        season, round, timeText, badge: t('bio.badge.first_goal'), color: '#DCFCE7', bgColor: '#166534',
        text: t('bio.ev.first_goal', { club, my: v1, opp: v2 }),
      };
    case BIO_EVENT.HAT_TRICK:
      return {
        season, round, timeText, badge: v1 >= 4 ? t('bio.badge.haul') : t('bio.badge.hat_trick'), color: '#FEF08A', bgColor: '#991B1B',
        text: t('bio.ev.hat_trick', {
          club,
          score: decodeScore(v2),
          goals: v1,
          feat: v1 >= 4 ? t('bio.feat.haul') : t('bio.feat.hat_trick'),
        }),
      };
    case BIO_EVENT.LATE_WINNER:
      return {
        season, round, timeText, badge: t('bio.badge.late_winner'), color: '#FECACA', bgColor: '#B91C1C',
        text: t('bio.ev.late_winner', { min: v1, club, score: decodeScore(v2) }),
      };
    case BIO_EVENT.MASTERCLASS: {
      const rating = (v1 / 10).toFixed(1);
      const g = Math.floor(v2 / 10);
      const a = v2 % 10;
      const gaParts = [g > 0 ? t('bio.ga.goals', { n: g }) : '', a > 0 ? t('bio.ga.assists', { n: a }) : ''].filter(Boolean);
      const ga = gaParts.length > 0 ? ` (${gaParts.join(' ')})` : '';
      return {
        season, round, timeText, badge: t('bio.badge.masterclass', { rating }), color: '#FEF08A', bgColor: '#7C2D12',
        text: t('bio.ev.masterclass', { club, rating, ga }),
      };
    }
    case BIO_EVENT.GK_WALL:
      return {
        season, round, timeText, badge: t('bio.badge.gk_wall'), color: '#BAE6FD', bgColor: '#0C4A6E',
        text: t('bio.ev.gk_wall', { club, saves: v1, rating: (v2 / 10).toFixed(1) }),
      };
    case BIO_EVENT.TRAIT_SILVER:
      return {
        season, round, timeText, badge: t('bio.badge.awaken'), color: '#E2E8F0', bgColor: '#475569',
        text: t('bio.ev.trait_silver', { trait: note ? tTrait(note) : t('bio.trait.default_new'), ca: v1 }),
      };
    case BIO_EVENT.TRAIT_GOLD:
      return {
        season, round, timeText, badge: t('bio.badge.gold_trait'), color: '#FEF08A', bgColor: '#92400E',
        text: t('bio.ev.trait_gold', { trait: note ? tTrait(note) : t('bio.trait.default_core'), ca: v1 }),
      };
    case BIO_EVENT.CAPTAIN:
      return {
        season, round, timeText, badge: t('bio.badge.captain'), color: '#FEF08A', bgColor: '#78350F',
        text: t('bio.ev.captain', { age: v1, club }),
      };
    case BIO_EVENT.HEIR:
      return {
        season, round, timeText, badge: t('bio.badge.heir'), color: '#FEF08A', bgColor: '#9A3412',
        text: t('bio.ev.heir', { captain: t('prologue.captain_name'), trait: note ? tTrait(note) : t('bio.trait.default_leader') }),
      };
    case BIO_EVENT.TROPHY: {
      const tags: string[] = [];
      if (v1 & BIO_HONOR.CHAMPION) tags.push(t('bio.honor.champion', { tier: v2 || 7 }));
      if (v1 & BIO_HONOR.GOLDEN_BOOT) tags.push(t('bio.honor.golden_boot'));
      if (v1 & BIO_HONOR.TOP_ASSISTER) tags.push(t('bio.honor.top_assister'));
      if (v1 & BIO_HONOR.GOLDEN_GLOVE) tags.push(t('bio.honor.golden_glove'));
      if (v1 & BIO_HONOR.MVP) tags.push(t('bio.honor.mvp'));
      if (v1 & BIO_HONOR.PROMOTED) tags.push(t('bio.honor.promoted'));
      return {
        season, round, timeText, badge: t('bio.badge.trophy'), color: '#FEF08A', bgColor: '#854D0E',
        text: t('bio.ev.trophy', { club, tags: tags.join(' · ') || t('bio.honor.default') }),
      };
    }
    case BIO_EVENT.INJURY:
      return {
        season, round, timeText, badge: t('bio.badge.injury'), color: '#FECACA', bgColor: '#7F1D1D',
        text: t('bio.ev.injury', { n: Math.max(1, v1) }),
      };
    case BIO_EVENT.RETIRE:
      return {
        season, round, timeText, badge: t('bio.badge.retire'), color: '#E2E8F0', bgColor: '#1E293B',
        text: t('bio.ev.retire', { age: v1, club, apps: v2 }),
      };
    case BIO_EVENT.AI_TRANSFER:
      return {
        season, round, timeText, badge: t('bio.badge.transfer'), color: '#E0F2FE', bgColor: '#1D4ED8',
        text: t('bio.ev.ai_transfer', { fee: formatAmount(v1), tier: v2 || 1, club }),
      };
    default:
      return {
        season, round, timeText, badge: t('bio.badge.record'), color: '#F1F5F9', bgColor: '#334155',
        text: t('bio.ev.default', { club }),
      };
  }
}

export interface BioSeasonDisplayRow {
  season: number;
  tier: number;
  clubName: string;
  appearances: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  avgRating: number;
  ca: number;
  marketValue: number;
  honorMask: number;
  isCurrent?: boolean;
}

export function getPlayerSeasonRows(
  p: DraftPlayer,
  currentClubName: string,
  currentSeason: number,
  currentTier: number,
  dict?: string[]
): BioSeasonDisplayRow[] {
  const archived: BioSeasonDisplayRow[] = (p.bio?.s ?? []).map(t => ({
    season: t[0],
    tier: t[1],
    clubName: resolveBioClubName(dict, t[2]),
    appearances: t[3],
    goals: t[4],
    assists: t[5],
    cleanSheets: t[6],
    avgRating: t[7] / 10,
    ca: t[8],
    marketValue: t[9],
    honorMask: t[10],
  }));

  const st = p.seasonStats;
  const hasCurrentInArchived = archived.some(r => r.season === currentSeason);
  if (!hasCurrentInArchived && st && (st.appearances > 0 || st.goals > 0 || st.assists > 0 || archived.length === 0)) {
    const avgRating = st.ratingMatches && st.ratingMatches > 0
      ? Math.round(((st.ratingSum ?? 0) / st.ratingMatches) * 10) / 10
      : 0;
    archived.push({
      season: currentSeason,
      tier: currentTier,
      clubName: currentClubName,
      appearances: st.appearances ?? 0,
      goals: st.goals ?? 0,
      assists: st.assists ?? 0,
      cleanSheets: st.cleanSheets ?? 0,
      avgRating,
      ca: p.ca,
      marketValue: p.marketValue ?? p.cost ?? 20,
      honorMask: 0,
      isCurrent: true,
    });
  }

  return archived.sort((a, b) => b.season - a.season);
}

export interface BioValueDisplayPoint {
  season: number;
  round: number;
  value: number;
  ca: number;
  tag: number;
  label: string;
}

export function getPlayerValueCurve(
  p: DraftPlayer,
  currentSeason: number,
  currentRound: number
): { points: BioValueDisplayPoint[]; peakValue: number; startValue: number; currentValue: number; growthMul: number } {
  const raw: BioValueTuple[] = [...(p.bio?.v ?? [])];
  const curVal = Math.max(1, Math.round(p.marketValue ?? p.cost ?? 20));

  if (raw.length === 0) {
    if (p.initialSnapshot) {
      raw.push([p.initialSnapshot.seasonJoined, 0, Math.max(1, Math.round(p.initialSnapshot.marketValue)), p.initialSnapshot.ca, BIO_VAL_TAG.JOIN]);
    } else {
      raw.push([currentSeason, 0, curVal, p.ca, BIO_VAL_TAG.JOIN]);
    }
  }
  const last = raw[raw.length - 1];
  if (!last || last[0] < currentSeason || (last[0] === currentSeason && last[1] < currentRound) || last[2] !== curVal) {
    if (last && last[0] === currentSeason && last[1] === currentRound) {
      last[2] = curVal;
      last[3] = p.ca;
    } else {
      raw.push([currentSeason, currentRound, curVal, p.ca, BIO_VAL_TAG.REGULAR]);
    }
  }

  const points: BioValueDisplayPoint[] = raw.map(pt => ({
    season: pt[0],
    round: pt[1],
    value: pt[2],
    ca: pt[3],
    tag: pt[4],
    label: pt[1] > 0 ? `S${pt[0]}·R${pt[1]}` : `S${pt[0]}`,
  }));
  const startValue = points[0]?.value ?? curVal;
  const peakValue = points.reduce((m, pt) => Math.max(m, pt.value), curVal);
  const growthMul = startValue > 0 ? Math.round((curVal / startValue) * 10) / 10 : 1;
  return { points, peakValue, startValue, currentValue: curVal, growthMul };
}
