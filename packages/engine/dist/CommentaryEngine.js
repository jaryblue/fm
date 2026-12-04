/**
 * 基于《20_比赛事件文本模板.json》与《32_比赛文字直播系统设计.md》的叙事解说引擎
 * 包含 NarrativeState 状态机（梅开二度、帽子戏法、绝杀、连续射门压制、闷战氛围）
 * 零外部 JSON/fs 依赖，可直接打包至 Steam 与微信小游戏
 */
import { et } from './i18nBridge';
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
};
function pickKey(pool) {
    const count = TEMPLATE_COUNTS[pool];
    const idx = Math.floor(Math.random() * count);
    return `comm.${pool}.${idx}`;
}
function renderKey(key, fallback, vars) {
    return et(key, fallback, vars);
}
/**
 * 比赛叙事状态机：追踪个人多球里程碑、连续进攻压制与闷战时长
 */
export class NarrativeState {
    constructor() {
        this.goalsThisMatch = {
            home: {},
            away: {},
        };
        this.consecutiveShots = { home: 0, away: 0 };
        this.lastEventMinute = 0;
        this.momentum = 'even';
    }
    onGoal(player, team, minute) {
        this.lastEventMinute = minute;
        const map = this.goalsThisMatch[team];
        map[player] = (map[player] || 0) + 1;
        const cnt = map[player];
        if (cnt >= 4)
            return 'HAUL';
        if (cnt === 3)
            return 'HATTRICK';
        if (cnt === 2)
            return 'BRACE';
        return null;
    }
    getGoalCount(player, team) {
        return this.goalsThisMatch[team][player] || 0;
    }
    onShot(team, teamName, minute) {
        this.lastEventMinute = minute;
        const other = team === 'home' ? 'away' : 'home';
        this.consecutiveShots[other] = 0;
        this.consecutiveShots[team]++;
        if (this.consecutiveShots[team] >= 3) {
            this.momentum = team;
            const cnt = this.consecutiveShots[team];
            this.consecutiveShots[team] = 0;
            return renderKey('comm.momentum', '[SURGE] {team} rattle off {count} shots in quick succession!', { team: teamName, count: cnt });
        }
        return null;
    }
    markActive(minute) {
        if (minute > this.lastEventMinute) {
            this.lastEventMinute = minute;
        }
    }
    checkLull(minute) {
        if (minute >= 8 && minute <= 86 && minute - this.lastEventMinute >= 6) {
            this.lastEventMinute = minute;
            return renderKey(pickKey('atmosphere'), 'A tense midfield battle as both sides search for an opening.');
        }
        return null;
    }
}
export class CommentaryEngine {
    constructor(homeName, awayName) {
        this.homeName = homeName;
        this.awayName = awayName;
        this.narrative = new NarrativeState();
    }
    teamName(team) {
        return team === 'home' ? this.homeName : this.awayName;
    }
    formatKickoff(minute) {
        this.narrative.markActive(minute);
        return {
            text: renderKey(pickKey('kick_off'), 'Kick-off! {homeTeam} vs {awayTeam} is underway!', { homeTeam: this.homeName, awayTeam: this.awayName }),
            level: 'phase',
        };
    }
    formatHalftime(minute, homeScore, awayScore) {
        this.narrative.markActive(minute);
        return {
            text: renderKey(pickKey('half_time'), 'Half-time! {homeTeam} {homeScore} - {awayScore} {awayTeam}', { homeTeam: this.homeName, awayTeam: this.awayName, homeScore, awayScore }),
            level: 'phase',
        };
    }
    formatFulltime(minute, homeScore, awayScore) {
        this.narrative.markActive(minute);
        return {
            text: renderKey(pickKey('full_time'), 'Full-time! {homeTeam} {homeScore} - {awayScore} {awayTeam}', { homeTeam: this.homeName, awayTeam: this.awayName, homeScore, awayScore }),
            level: 'phase',
        };
    }
    formatGoal(ctx) {
        const milestone = this.narrative.onGoal(ctx.player, ctx.team, ctx.minute);
        const goalCount = this.narrative.getGoalCount(ctx.player, ctx.team);
        const score = `${ctx.homeScore}-${ctx.awayScore}`;
        const team = this.teamName(ctx.team);
        const diff = Math.abs(ctx.homeScore - ctx.awayScore);
        const scorerLeadsByOne = diff === 1 &&
            ((ctx.team === 'home' && ctx.homeScore > ctx.awayScore) ||
                (ctx.team === 'away' && ctx.awayScore > ctx.homeScore));
        const isLateWinner = ctx.minute >= 85 && scorerLeadsByOne;
        const isLateEqualizer = ctx.minute >= 85 && ctx.homeScore === ctx.awayScore;
        let pool = 'goal_normal';
        let narrativeTag;
        if (milestone === 'HAUL') {
            pool = goalCount === 4 ? 'goal_poker' : goalCount === 5 ? 'goal_five' : 'goal_multi';
            narrativeTag = 'HAUL';
        }
        else if (milestone === 'HATTRICK') {
            pool = 'goal_hattrick';
            narrativeTag = 'HATTRICK';
        }
        else if (isLateWinner) {
            pool = 'goal_late';
            narrativeTag = 'LATE_WINNER';
        }
        else if (isLateEqualizer) {
            pool = 'goal_late_equalizer';
        }
        else if (milestone === 'BRACE') {
            pool = 'goal_brace';
            narrativeTag = 'BRACE';
        }
        else if (ctx.shotType === 'penalty') {
            pool = 'goal_penalty';
        }
        else if (ctx.shotType === 'long_range') {
            pool = 'goal_long_range';
        }
        else if (ctx.shotType === 'header') {
            pool = 'goal_header';
        }
        else if (ctx.assist) {
            pool = 'goal_assist';
        }
        const body = renderKey(pickKey(pool), '{player} scores for {team}! {score}', {
            player: ctx.player,
            assist: ctx.assist || et('comm.teammate_fallback', 'a teammate'),
            team,
            score,
            count: goalCount,
            goals: goalCount,
        });
        return {
            text: et('comm.goal_prefix', '[GOAL] {text}', { text: body }),
            level: 'critical',
            narrativeTag,
        };
    }
    formatShot(team, player, xG, minute) {
        const momentumText = this.narrative.onShot(team, this.teamName(team), minute) ?? undefined;
        const body = renderKey(pickKey('shot_attempt'), '{player} tries a shot!', { player });
        return {
            text: `${body} (xG ${xG.toFixed(2)})`,
            level: 'minor',
            momentumText,
        };
    }
    formatSave(defTeam, goalkeeper, shooter, minute) {
        this.narrative.markActive(minute);
        return {
            text: renderKey(pickKey('shot_saved'), '{goalkeeper} saves {player}\'s shot!', { goalkeeper, player: shooter, team: this.teamName(defTeam) }),
            level: 'minor',
        };
    }
    formatMiss(shootTeam, shooter, minute) {
        this.narrative.markActive(minute);
        return {
            text: renderKey(pickKey('shot_missed'), '{player} shoots wide for {team}!', { player: shooter, team: this.teamName(shootTeam) }),
            level: 'minor',
        };
    }
    formatFoul(team, player, opponent, minute) {
        this.narrative.markActive(minute);
        return {
            text: renderKey(pickKey('foul'), '{player} ({team}) fouls {opponent}.', { team: this.teamName(team), player, opponent }),
            level: 'minor',
        };
    }
    formatYellow(team, player, minute) {
        this.narrative.markActive(minute);
        const reason = renderKey(pickKey('foul_reason'), 'a tactical foul');
        return {
            text: renderKey(pickKey('yellow_card'), '[YELLOW] {player} ({team}) booked for {reason}!', { team: this.teamName(team), player, reason }),
            level: 'important',
        };
    }
    formatRed(team, player, isSecondYellow, minute) {
        this.narrative.markActive(minute);
        const key = isSecondYellow ? 'comm.red_card.1' : 'comm.red_card.0';
        const reason = renderKey(pickKey('foul_reason'), 'reckless play');
        return {
            text: renderKey(key, '[RED] {player} ({team}) is sent off!', { team: this.teamName(team), player, reason }),
            level: 'important',
        };
    }
    formatOffside(team, player, minute) {
        this.narrative.markActive(minute);
        return {
            text: renderKey(pickKey('offside'), 'Offside! {player} ({team}) caught beyond the line.', { team: this.teamName(team), player }),
            level: 'minor',
        };
    }
    formatCorner(team, minute) {
        this.narrative.markActive(minute);
        return {
            text: renderKey(pickKey('corner'), 'Corner kick for {team}!', { team: this.teamName(team) }),
            level: 'minor',
        };
    }
    formatSubstitution(team, playerIn, playerOut, minute) {
        this.narrative.markActive(minute);
        return {
            text: renderKey(pickKey('substitution'), '[SUB] {team}: {playerIn} replaces {playerOut}.', { team: this.teamName(team), playerIn, playerOut }),
            level: 'normal',
        };
    }
    checkLull(minute) {
        const text = this.narrative.checkLull(minute);
        if (!text)
            return null;
        return { text, level: 'minor', narrativeTag: 'LULL' };
    }
}
