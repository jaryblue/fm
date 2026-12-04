/**
 * 基于《20_比赛事件文本模板.json》与《32_比赛文字直播系统设计.md》的叙事解说引擎
 * 包含 NarrativeState 状态机（梅开二度、帽子戏法、绝杀、连续射门压制、闷战氛围）
 * 零外部 JSON/fs 依赖，可直接打包至 Steam 与微信小游戏
 */

import { et } from './i18nBridge';
import { TeamSide } from './types';

export type CommentaryLevel = 'critical' | 'important' | 'normal' | 'minor' | 'phase';
export type NarrativeTag = 'BRACE' | 'HATTRICK' | 'HAUL' | 'LATE_WINNER' | 'MOMENTUM' | 'LULL' | 'SCOUT_EXPLOIT';

export interface CommentaryResult {
  text: string;
  level: CommentaryLevel;
  narrativeTag?: NarrativeTag;
  momentumText?: string;
}

export interface GoalContext {
  minute: number;
  team: TeamSide;
  player: string;
  assist?: string;
  homeScore: number;
  awayScore: number;
  shotType?: 'normal' | 'long_range' | 'header' | 'penalty';
}

const TEMPLATE_COUNTS = {
  goal_normal: 12,
  goal_assist: 4,
  goal_long_range: 2,
  goal_header: 2,
  goal_late: 2,
  goal_late_equalizer: 2,
  goal_penalty: 2,
  goal_brace: 3,
  goal_hattrick: 4,
  goal_poker: 3,
  goal_five: 2,
  goal_multi: 2,
  shot_saved: 6,
  shot_missed: 6,
  shot_attempt: 2,
  foul: 5,
  yellow_card: 3,
  red_card: 2,
  offside: 3,
  corner: 2,
  substitution: 3,
  kick_off: 2,
  half_time: 2,
  full_time: 2,
  atmosphere: 3,
  foul_reason: 4,
} as const;

type TemplatePoolKey = keyof typeof TEMPLATE_COUNTS;

function pickKey(pool: TemplatePoolKey): string {
  const count = TEMPLATE_COUNTS[pool];
  const idx = Math.floor(Math.random() * count);
  return `comm.${pool}.${idx}`;
}

function renderKey(
  key: string,
  fallback: string,
  vars?: Record<string, string | number>
): string {
  return et(key, fallback, vars);
}

/**
 * 比赛叙事状态机：追踪个人多球里程碑、连续进攻压制与闷战时长
 */
export class NarrativeState {
  public goalsThisMatch: { home: Record<string, number>; away: Record<string, number> } = {
    home: {},
    away: {},
  };
  public consecutiveShots: { home: number; away: number } = { home: 0, away: 0 };
  public lastEventMinute = 0;
  public momentum: 'home' | 'away' | 'even' = 'even';

  public onGoal(player: string, team: TeamSide, minute: number): 'HAUL' | 'HATTRICK' | 'BRACE' | null {
    this.lastEventMinute = minute;
    const map = this.goalsThisMatch[team];
    map[player] = (map[player] || 0) + 1;
    const cnt = map[player];
    if (cnt >= 4) return 'HAUL';
    if (cnt === 3) return 'HATTRICK';
    if (cnt === 2) return 'BRACE';
    return null;
  }

  public getGoalCount(player: string, team: TeamSide): number {
    return this.goalsThisMatch[team][player] || 0;
  }

  public onShot(team: TeamSide, teamName: string, minute: number): string | null {
    this.lastEventMinute = minute;
    const other: TeamSide = team === 'home' ? 'away' : 'home';
    this.consecutiveShots[other] = 0;
    this.consecutiveShots[team]++;

    if (this.consecutiveShots[team] >= 3) {
      this.momentum = team;
      const cnt = this.consecutiveShots[team];
      this.consecutiveShots[team] = 0;
      return renderKey(
        'comm.momentum',
        '[SURGE] {team} rattle off {count} shots in quick succession!',
        { team: teamName, count: cnt }
      );
    }
    return null;
  }

  public markActive(minute: number): void {
    if (minute > this.lastEventMinute) {
      this.lastEventMinute = minute;
    }
  }

  public checkLull(minute: number): string | null {
    if (minute >= 8 && minute <= 86 && minute - this.lastEventMinute >= 6) {
      this.lastEventMinute = minute;
      return renderKey(
        pickKey('atmosphere'),
        'A tense midfield battle as both sides search for an opening.'
      );
    }
    return null;
  }
}

export class CommentaryEngine {
  public readonly narrative = new NarrativeState();
  constructor(private homeName: string, private awayName: string) {}

  private teamName(team: TeamSide): string {
    return team === 'home' ? this.homeName : this.awayName;
  }

  public formatKickoff(minute: number): CommentaryResult {
    this.narrative.markActive(minute);
    return {
      text: renderKey(
        pickKey('kick_off'),
        'Kick-off! {homeTeam} vs {awayTeam} is underway!',
        { homeTeam: this.homeName, awayTeam: this.awayName }
      ),
      level: 'phase',
    };
  }

  public formatHalftime(minute: number, homeScore: number, awayScore: number): CommentaryResult {
    this.narrative.markActive(minute);
    return {
      text: renderKey(
        pickKey('half_time'),
        'Half-time! {homeTeam} {homeScore} - {awayScore} {awayTeam}',
        { homeTeam: this.homeName, awayTeam: this.awayName, homeScore, awayScore }
      ),
      level: 'phase',
    };
  }

  public formatFulltime(minute: number, homeScore: number, awayScore: number): CommentaryResult {
    this.narrative.markActive(minute);
    return {
      text: renderKey(
        pickKey('full_time'),
        'Full-time! {homeTeam} {homeScore} - {awayScore} {awayTeam}',
        { homeTeam: this.homeName, awayTeam: this.awayName, homeScore, awayScore }
      ),
      level: 'phase',
    };
  }

  public formatGoal(ctx: GoalContext): CommentaryResult {
    const milestone = this.narrative.onGoal(ctx.player, ctx.team, ctx.minute);
    const goalCount = this.narrative.getGoalCount(ctx.player, ctx.team);
    const score = `${ctx.homeScore}-${ctx.awayScore}`;
    const team = this.teamName(ctx.team);
    const diff = Math.abs(ctx.homeScore - ctx.awayScore);
    const scorerLeadsByOne =
      diff === 1 &&
      ((ctx.team === 'home' && ctx.homeScore > ctx.awayScore) ||
        (ctx.team === 'away' && ctx.awayScore > ctx.homeScore));
    const isLateWinner = ctx.minute >= 85 && scorerLeadsByOne;
    const isLateEqualizer = ctx.minute >= 85 && ctx.homeScore === ctx.awayScore;

    let pool: TemplatePoolKey = 'goal_normal';
    let narrativeTag: NarrativeTag | undefined;

    if (milestone === 'HAUL') {
      pool = goalCount === 4 ? 'goal_poker' : goalCount === 5 ? 'goal_five' : 'goal_multi';
      narrativeTag = 'HAUL';
    } else if (milestone === 'HATTRICK') {
      pool = 'goal_hattrick';
      narrativeTag = 'HATTRICK';
    } else if (isLateWinner) {
      pool = 'goal_late';
      narrativeTag = 'LATE_WINNER';
    } else if (isLateEqualizer) {
      pool = 'goal_late_equalizer';
    } else if (milestone === 'BRACE') {
      pool = 'goal_brace';
      narrativeTag = 'BRACE';
    } else if (ctx.shotType === 'penalty') {
      pool = 'goal_penalty';
    } else if (ctx.shotType === 'long_range') {
      pool = 'goal_long_range';
    } else if (ctx.shotType === 'header') {
      pool = 'goal_header';
    } else if (ctx.assist) {
      pool = 'goal_assist';
    }

    const body = renderKey(
      pickKey(pool),
      '{player} scores for {team}! {score}',
      {
        player: ctx.player,
        assist: ctx.assist || et('comm.teammate_fallback', 'a teammate'),
        team,
        score,
        count: goalCount,
        goals: goalCount,
      }
    );

    return {
      text: et('comm.goal_prefix', '[GOAL] {text}', { text: body }),
      level: 'critical',
      narrativeTag,
    };
  }

  public formatShot(team: TeamSide, player: string, xG: number, minute: number): CommentaryResult {
    const momentumText = this.narrative.onShot(team, this.teamName(team), minute) ?? undefined;
    const body = renderKey(pickKey('shot_attempt'), '{player} tries a shot!', { player });
    return {
      text: `${body} (xG ${xG.toFixed(2)})`,
      level: 'minor',
      momentumText,
    };
  }

  public formatSave(defTeam: TeamSide, goalkeeper: string, shooter: string, minute: number): CommentaryResult {
    this.narrative.markActive(minute);
    return {
      text: renderKey(
        pickKey('shot_saved'),
        '{goalkeeper} saves {player}\'s shot!',
        { goalkeeper, player: shooter, team: this.teamName(defTeam) }
      ),
      level: 'minor',
    };
  }

  public formatMiss(shootTeam: TeamSide, shooter: string, minute: number): CommentaryResult {
    this.narrative.markActive(minute);
    return {
      text: renderKey(
        pickKey('shot_missed'),
        '{player} shoots wide for {team}!',
        { player: shooter, team: this.teamName(shootTeam) }
      ),
      level: 'minor',
    };
  }

  public formatFoul(team: TeamSide, player: string, opponent: string, minute: number): CommentaryResult {
    this.narrative.markActive(minute);
    return {
      text: renderKey(
        pickKey('foul'),
        '{player} ({team}) fouls {opponent}.',
        { team: this.teamName(team), player, opponent }
      ),
      level: 'minor',
    };
  }

  public formatYellow(team: TeamSide, player: string, minute: number): CommentaryResult {
    this.narrative.markActive(minute);
    const reason = renderKey(pickKey('foul_reason'), 'a tactical foul');
    return {
      text: renderKey(
        pickKey('yellow_card'),
        '[YELLOW] {player} ({team}) booked for {reason}!',
        { team: this.teamName(team), player, reason }
      ),
      level: 'important',
    };
  }

  public formatRed(team: TeamSide, player: string, isSecondYellow: boolean, minute: number): CommentaryResult {
    this.narrative.markActive(minute);
    const key = isSecondYellow ? 'comm.red_card.1' : 'comm.red_card.0';
    const reason = renderKey(pickKey('foul_reason'), 'reckless play');
    return {
      text: renderKey(
        key,
        '[RED] {player} ({team}) is sent off!',
        { team: this.teamName(team), player, reason }
      ),
      level: 'important',
    };
  }

  public formatOffside(team: TeamSide, player: string, minute: number): CommentaryResult {
    this.narrative.markActive(minute);
    return {
      text: renderKey(
        pickKey('offside'),
        'Offside! {player} ({team}) caught beyond the line.',
        { team: this.teamName(team), player }
      ),
      level: 'minor',
    };
  }

  public formatCorner(team: TeamSide, minute: number): CommentaryResult {
    this.narrative.markActive(minute);
    return {
      text: renderKey(
        pickKey('corner'),
        'Corner kick for {team}!',
        { team: this.teamName(team) }
      ),
      level: 'minor',
    };
  }

  public formatSubstitution(team: TeamSide, playerIn: string, playerOut: string, minute: number): CommentaryResult {
    this.narrative.markActive(minute);
    return {
      text: renderKey(
        pickKey('substitution'),
        '[SUB] {team}: {playerIn} replaces {playerOut}.',
        { team: this.teamName(team), playerIn, playerOut }
      ),
      level: 'normal',
    };
  }

  public checkLull(minute: number): CommentaryResult | null {
    const text = this.narrative.checkLull(minute);
    if (!text) return null;
    return { text, level: 'minor', narrativeTag: 'LULL' };
  }
}
