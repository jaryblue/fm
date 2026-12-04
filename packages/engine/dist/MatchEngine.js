/**
 * @fm-league/engine - 纯 2D 实时足球比赛模拟引擎
 *
 * 特点：
 * - 10Hz 固定物理步长 (0.1s/tick)，30 ticks = 1 比赛分钟
 * - 支持 step() 逐帧驱动（小游戏/PC 60fps 插值渲染）与 simulateMatch() 整场快跑
 * - 零平台依赖，可直接打包至微信小游戏与 Steam
 */
import { PITCH, SIM_CONFIG, TACTICAL_PRESETS, } from './types';
import { clamp, FORMATIONS, getDefenseSystem, gridToPitch, toAbsoluteX, toRelativeX } from './formations';
import { dist2D, launchPassBall, launchShotBall, launchThrowInBall, stepBallPhysics, stepPlayersPhysics, } from './physics';
import { decideOnBall, updateOffBallTargets } from './decision';
import { evaluatePassCompletion } from './evaluator';
import { CommentaryEngine } from './CommentaryEngine';
import { et, etTrait } from './i18nBridge';
import { LEGACY_CAPTAIN_TOKENS, TRAIT_ID } from './traitIds';
function createEmptyStats() {
    return {
        goals: 0,
        shots: 0,
        shotsOnTarget: 0,
        xG: 0,
        passes: 0,
        passesSuccess: 0,
        passAccuracy: 0,
        possessionTicks: 0,
        possessionPct: 50,
        tackles: 0,
        interceptions: 0,
        fouls: 0,
        yellowCards: 0,
        redCards: 0,
        corners: 0,
        offsides: 0,
        saves: 0,
        distanceKm: 0,
    };
}
export class MatchEngine {
    hasActiveMechanic(team, mech) {
        return this.state.activeBuffs.some(b => b.team === team && b.effect.mechanic === mech);
    }
    hasImmunity(team, key) {
        if (this.v6ImmunityFlags[team]?.[key])
            return true;
        return this.state.activeBuffs.some(b => b.team === team && !!b.effect.immunityFlags?.[key]);
    }
    getScoutExploit(team) {
        return this.scoutExploits[team];
    }
    getScoutLabel(team) {
        return this.scoutExploits[team]?.label || this.scoutCounterLabels[team];
    }
    hasScoutCounter(team) {
        return !!this.scoutExploits[team] || this.scoutCounterLabels[team].length > 0;
    }
    getPlayerLineWithGK(role) {
        if (role === 'GK')
            return 'GK';
        if (role === 'CB' || role === 'LB' || role === 'RB' || role === 'LWB' || role === 'RWB')
            return 'DEF';
        if (role === 'ST' || role === 'LW' || role === 'RW')
            return 'ATT';
        return 'MID';
    }
    getEffectiveMods(team) {
        const base = team === 'home' ? this.homeMods : this.awayMods;
        const out = {
            ...base,
            tempoMul: base.tempoMul ?? 1.0,
            foulRateMul: base.foulRateMul ?? 1.0,
            cornerRateMul: base.cornerRateMul ?? 1.0,
            freeKickRateMul: base.freeKickRateMul ?? 1.0,
            blockBonus: base.blockBonus ?? 0,
            oppShotXgPenalty: base.oppShotXgPenalty ?? 0,
            oppThroughPassBonus: base.oppThroughPassBonus ?? 0,
            interceptRangeBonus: base.interceptRangeBonus ?? 0,
            interceptProbBonus: base.interceptProbBonus ?? 0,
            oppLongShotBonus: base.oppLongShotBonus ?? 0,
            offsideTrapBonus: base.offsideTrapBonus ?? 0,
            oppStaminaDrainPerMin: base.oppStaminaDrainPerMin ?? 0,
            skillDualBranch: this.v6SkillDualBranch[team],
            skillTempRankBonus: this.v6SkillTempRankBonus[team],
        };
        const isLeading = team === 'home' ? this.state.homeScore > this.state.awayScore : this.state.awayScore > this.state.homeScore;
        for (const b of this.state.activeBuffs) {
            if (b.team !== team)
                continue;
            const tm = b.effect.tacticalMod;
            if (tm) {
                if (tm.lineShift)
                    out.lineShift = clamp((out.lineShift ?? 0) + tm.lineShift, -12, 12);
                if (tm.overlapDepthBonus)
                    out.overlapDepthBonus = (out.overlapDepthBonus ?? 0) + tm.overlapDepthBonus;
                if (tm.dualOverlap)
                    out.dualOverlap = true;
                if (tm.falseNineDrop)
                    out.falseNineDrop = (out.falseNineDrop ?? 0) + tm.falseNineDrop;
                if (tm.boxCrashBonus)
                    out.boxCrashBonus = (out.boxCrashBonus ?? 0) + tm.boxCrashBonus;
                if (tm.pressDistBonus)
                    out.pressDistBonus = (out.pressDistBonus ?? 0) + tm.pressDistBonus;
                if (tm.extraPresser)
                    out.extraPresser = true;
                if (tm.shortPassBias)
                    out.shortPassBias = (out.shortPassBias ?? 0) + tm.shortPassBias;
                if (tm.throughPassBias)
                    out.throughPassBias = (out.throughPassBias ?? 0) + tm.throughPassBias;
                if (tm.crossBias)
                    out.crossBias = (out.crossBias ?? 0) + tm.crossBias;
                if (tm.longShotBias)
                    out.longShotBias = (out.longShotBias ?? 0) + tm.longShotBias;
                if (tm.gkQuickLaunch)
                    out.gkQuickLaunch = true;
                if (tm.staminaDrainMul)
                    out.staminaDrainMul = (out.staminaDrainMul ?? 1.0) * tm.staminaDrainMul;
                if (tm.tempoMul)
                    out.tempoMul *= tm.tempoMul;
                if (tm.foulRateMul)
                    out.foulRateMul *= tm.foulRateMul;
                if (tm.cornerRateMul)
                    out.cornerRateMul *= tm.cornerRateMul;
                if (tm.freeKickRateMul)
                    out.freeKickRateMul *= tm.freeKickRateMul;
                if (tm.blockBonus)
                    out.blockBonus += tm.blockBonus;
                if (tm.oppShotXgPenalty)
                    out.oppShotXgPenalty += tm.oppShotXgPenalty;
                if (tm.interceptRangeBonus)
                    out.interceptRangeBonus += tm.interceptRangeBonus;
                if (tm.interceptProbBonus)
                    out.interceptProbBonus += tm.interceptProbBonus;
                if (tm.oppThroughPassBonus)
                    out.oppThroughPassBonus += tm.oppThroughPassBonus;
                if (tm.oppLongShotBonus)
                    out.oppLongShotBonus += tm.oppLongShotBonus;
                if (tm.offsideTrapBonus)
                    out.offsideTrapBonus += tm.offsideTrapBonus;
                if (tm.oppStaminaDrainPerMin)
                    out.oppStaminaDrainPerMin += tm.oppStaminaDrainPerMin;
                if (tm.skillDualBranch)
                    out.skillDualBranch = true;
                if (tm.skillTempRankBonus)
                    out.skillTempRankBonus += tm.skillTempRankBonus;
            }
            if (b.comboActivated && b.effect.comboRule) {
                if (b.effect.comboRule.extraBoxCrash)
                    out.boxCrashBonus = (out.boxCrashBonus ?? 0) + b.effect.comboRule.extraBoxCrash;
                if (b.effect.comboRule.extraCornerMul)
                    out.cornerRateMul *= b.effect.comboRule.extraCornerMul;
            }
            const af = b.effect.affix;
            if (af) {
                if (af.foulRateMul)
                    out.foulRateMul *= af.foulRateMul;
                if (af.lineShiftDelta)
                    out.lineShift = clamp((out.lineShift ?? 0) + af.lineShiftDelta, -12, 12);
                if (af.oppThroughPassBonus)
                    out.oppThroughPassBonus += af.oppThroughPassBonus;
                if (af.mouBusLeading && isLeading)
                    out.oppShotXgPenalty += 0.22;
            }
        }
        const exploit = this.getScoutExploit(team);
        if (exploit) {
            const pot = clamp(exploit.potency ?? 1.0, 0.5, 1.5);
            out.scoutExploit = exploit;
            out.throughPassBias = (out.throughPassBias ?? 0) + 0.03 * pot;
            out.interceptProbBonus += 0.03 * pot;
            out.oppShotXgPenalty += 0.025 * pot;
        }
        out.bypassOffside = this.bypassOffsideTicks[team] > 0;
        if (this.prologueScriptedMode) {
            if (team === 'home') {
                if (this.prologueStage === 0) {
                    out.tempoMul *= 1.15;
                    out.throughPassBias = (out.throughPassBias ?? 0) + 0.08;
                    out.crossBias = (out.crossBias ?? 0) + 0.08;
                    out.boxCrashBonus = (out.boxCrashBonus ?? 0) + 1;
                }
                else if (this.prologueStage === 1 || this.prologueStage === 3 || this.prologueStage === 5) {
                    out.tempoMul *= 1.32;
                    out.throughPassBias = (out.throughPassBias ?? 0) + 0.18;
                    out.crossBias = (out.crossBias ?? 0) + 0.18;
                    out.boxCrashBonus = (out.boxCrashBonus ?? 0) + 2;
                    out.pressDistBonus = (out.pressDistBonus ?? 0) + 5;
                }
                else if (this.prologueStage === 2 && this.state.awayScore < 3) {
                    out.blockBonus -= 0.10;
                }
                else if (this.prologueStage === 2 || this.prologueStage === 6) {
                    out.tempoMul *= 1.22;
                    out.throughPassBias = (out.throughPassBias ?? 0) + 0.12;
                    out.crossBias = (out.crossBias ?? 0) + 0.10;
                    out.boxCrashBonus = (out.boxCrashBonus ?? 0) + 1;
                }
                else if (this.prologueStage >= 7) {
                    out.blockBonus += 0.15;
                    out.oppShotXgPenalty += 0.25;
                }
            }
            else {
                if (this.prologueStage === 1 || this.prologueStage === 3 || this.prologueStage === 5) {
                    out.oppShotXgPenalty += 0.15;
                }
                else if (this.prologueStage === 2 && this.state.awayScore < 3) {
                    out.tempoMul *= 1.30;
                    out.throughPassBias = (out.throughPassBias ?? 0) + 0.18;
                    out.boxCrashBonus = (out.boxCrashBonus ?? 0) + 2;
                }
            }
        }
        return out;
    }
    getEffectiveChemDelta(team) {
        let delta = 0;
        for (const b of this.state.activeBuffs) {
            if (b.team !== team)
                continue;
            if (b.effect.chemistryMod) {
                delta += b.effect.chemistryMod.setTo100 ? 60 : b.effect.chemistryMod.delta;
            }
            if (b.comboActivated && b.effect.comboRule?.extraChemistry) {
                delta += b.effect.comboRule.extraChemistry;
            }
            if (b.effect.affix?.chemistryPenalty) {
                delta += b.effect.affix.chemistryPenalty;
            }
        }
        return delta;
    }
    hasUserAspect(mechanicKey) {
        return this.userAspects.some(a => a.mechanicKey === mechanicKey);
    }
    hasWideAttackers(formation) {
        return FORMATIONS[formation].some(s => s.role === 'LW' || s.role === 'RW' || s.role === 'LM' || s.role === 'RM' || s.role === 'LWB' || s.role === 'RWB');
    }
    getShieldCap() {
        return this.hasUserAspect('fortress_shield_start2') || this.v6StartingShields.home >= 2 ? 2 : 1;
    }
    getCounterCap() {
        const side = this.userTeamSide ?? 'home';
        return Math.max(this.hasUserAspect('absorb_max3_counter') ? 3 : 2, this.v6MaxCounterStacks[side] ?? 2);
    }
    /** V6 数据驱动事件总线：统一派发 14 个比赛触发点 × 13 种原子动作 */
    dispatchHook(team, trigger, ctx) {
        const s = this.state;
        const oppTeam = team === 'home' ? 'away' : 'home';
        const sources = [];
        if (this.v6PassiveHooks[team]?.length) {
            sources.push({ rules: this.v6PassiveHooks[team] });
        }
        if (ctx?.expiringBuff?.effect.eventHooks?.length) {
            sources.push({ rules: ctx.expiringBuff.effect.eventHooks, buff: ctx.expiringBuff });
        }
        else {
            for (const b of s.activeBuffs) {
                if (b.team === team && b.effect.eventHooks?.length) {
                    sources.push({ rules: b.effect.eventHooks, buff: b });
                }
            }
        }
        for (const src of sources) {
            for (let idx = 0; idx < src.rules.length; idx++) {
                const rule = src.rules[idx];
                if (rule.trigger !== trigger)
                    continue;
                if (rule.streakTarget && (ctx?.passStreak ?? 0) < rule.streakTarget)
                    continue;
                if (rule.minPossession && (ctx?.possessionPct ?? 0) < rule.minPossession)
                    continue;
                if (rule.requireZeroConceded && !ctx?.zeroConceded)
                    continue;
                if (rule.maxPerBuff && src.buff) {
                    src.buff.hookUseCount = src.buff.hookUseCount ?? {};
                    const key = `${trigger}_${idx}`;
                    if ((src.buff.hookUseCount[key] ?? 0) >= rule.maxPerBuff)
                        continue;
                    src.buff.hookUseCount[key] = (src.buff.hookUseCount[key] ?? 0) + 1;
                }
                const val = rule.value ?? 1;
                switch (rule.action) {
                    case 'healTeam':
                        for (const p of s.players) {
                            if (p.team === team && !p.redCard)
                                p.fitness = Math.min(100, p.fitness + val);
                        }
                        break;
                    case 'drainOppStamina':
                        for (const p of s.players) {
                            if (p.team === oppTeam && !p.redCard)
                                p.fitness = Math.max(20, p.fitness - val);
                        }
                        break;
                    case 'oppComposureDebuff':
                        for (const p of s.players) {
                            if (p.team === oppTeam && !p.redCard)
                                p.attributes.composure = Math.max(25, p.attributes.composure - val);
                        }
                        break;
                    case 'cutSkillCd':
                        if (team === this.userTeamSide)
                            this.reduceEquippedCooldowns(val);
                        break;
                    case 'addShield':
                        if (team === this.userTeamSide && s.aspectStacks) {
                            s.aspectStacks.shieldCharges = Math.min(this.getShieldCap(), s.aspectStacks.shieldCharges + val);
                        }
                        break;
                    case 'addCounter':
                        if (team === this.userTeamSide && s.aspectStacks) {
                            s.aspectStacks.counterCharges = Math.min(this.getCounterCap(), s.aspectStacks.counterCharges + val);
                        }
                        break;
                    case 'grantBypassOffside':
                        this.bypassOffsideTicks[team] = Math.max(this.bypassOffsideTicks[team], val);
                        break;
                    case 'grantOnTarget':
                        this.guaranteeShotOnTargetTicks[team] = Math.max(this.guaranteeShotOnTargetTicks[team], val);
                        break;
                    case 'stealTempo':
                        this.oppTempoDrainTicks[oppTeam] = Math.max(this.oppTempoDrainTicks[oppTeam], val);
                        break;
                    case 'forceCornerProb':
                        this.v6ForcedCornerProb[team] = Math.max(this.v6ForcedCornerProb[team], val);
                        break;
                    case 'extendDirective':
                        for (const b of s.activeBuffs) {
                            if (b.team === team && !b.effect.id.startsWith('sk_')) {
                                b.endMinute = Math.min(95, b.endMinute + val);
                            }
                        }
                        break;
                    case 'forceYellowCard': {
                        const targetDef = s.players
                            .filter(p => p.team === oppTeam && !p.redCard && p.role !== 'GK')
                            .sort((a, c) => dist2D(a.pos, s.ball.pos) - dist2D(c.pos, s.ball.pos))[0];
                        if (targetDef) {
                            targetDef.yellowCards++;
                            s.stats[oppTeam].yellowCards++;
                            this.pushEvent('yellow_card', oppTeam, targetDef.id, targetDef.name, targetDef.pos, et('eng.tactical_yellow', '[TACTICAL BOOKING] {name} picks up a yellow card!', { name: targetDef.name }), undefined, 'important');
                            if (targetDef.yellowCards >= 2) {
                                targetDef.redCard = true;
                                s.stats[oppTeam].redCards++;
                                this.pushEvent('red_card', oppTeam, targetDef.id, targetDef.name, targetDef.pos, et('eng.second_yellow_red', '[SECOND YELLOW] {name} is sent off!', { name: targetDef.name }), undefined, 'critical');
                            }
                        }
                        break;
                    }
                    case 'triggerMiniBuff': {
                        const preset = rule.miniBuffPreset ?? 'pace_burst';
                        const mini = preset === 'counter_burst'
                            ? { id: `v6_mini_${s.tick}`, name: et('eng.mini.counter_burst', 'Counter Burst'), durationMinutes: 5, paceDelta: 10, tacticalMod: { throughPassBias: 0.12, tempoMul: 1.15 } }
                            : preset === 'shot_burst'
                                ? { id: `v6_mini_${s.tick}`, name: et('eng.mini.shot_burst', 'Shot Burst'), durationMinutes: 4, shootingDelta: 10, tacticalMod: { tempoMul: 1.12 } }
                                : preset === 'tempo_burst'
                                    ? { id: `v6_mini_${s.tick}`, name: et('eng.mini.tempo_burst', 'Tempo Burst'), durationMinutes: 3, paceDelta: 6, tacticalMod: { tempoMul: 1.15 } }
                                    : { id: `v6_mini_${s.tick}`, name: et('eng.mini.pace_burst', 'Sprint Burst'), durationMinutes: 4, paceDelta: 10 };
                        this.applyCommandCard(team, mini);
                        break;
                    }
                }
            }
        }
    }
    pushCoachReward(reward) {
        this.pendingCoachRewards.push(reward);
    }
    recordScoutExploitHit(team, kind, xgDelta = 0) {
        this.lastExploitActionTick[team] = this.state.tick;
        if (team !== this.userTeamSide)
            return;
        if (this.state.tacticalStats) {
            this.state.tacticalStats.scoutCounters++;
        }
        if (this.state.scoutExploitStats) {
            if (kind === 'tackle')
                this.state.scoutExploitStats.targetedTackles++;
            else if (kind === 'beat')
                this.state.scoutExploitStats.targetedBeatDefenders++;
            else if (kind === 'pass')
                this.state.scoutExploitStats.targetedPasses++;
            else if (kind === 'shot') {
                this.state.scoutExploitStats.targetedShots++;
                this.state.scoutExploitStats.exploitXG = Math.round((this.state.scoutExploitStats.exploitXG + xgDelta) * 100) / 100;
            }
        }
    }
    pushTacticalCallout(player, label, kind, extra) {
        this.calloutSeq++;
        if (player.team === this.userTeamSide && this.state.tacticalStats) {
            if (kind === 'trait')
                this.state.tacticalStats.traitTriggers++;
            else if (kind === 'chemistry')
                this.state.tacticalStats.chemPasses++;
        }
        if (this.pendingTacticalCallouts.length >= 12)
            return;
        this.pendingTacticalCallouts.push({
            id: `tc_${this.calloutSeq}`,
            tick: this.state.tick,
            playerId: player.id,
            team: player.team,
            label,
            kind,
            pos: { x: player.pos.x, y: player.pos.y },
            targetPlayerId: extra?.targetPlayerId,
            targetPos: extra?.targetPos,
        });
    }
    consumeTacticalCallouts() {
        if (this.pendingTacticalCallouts.length === 0)
            return [];
        const out = this.pendingTacticalCallouts;
        this.pendingTacticalCallouts = [];
        return out;
    }
    consumeCoachRewards() {
        if (this.pendingCoachRewards.length === 0)
            return [];
        const copy = [...this.pendingCoachRewards];
        this.pendingCoachRewards.length = 0;
        return copy;
    }
    reduceEquippedCooldowns(minutes) {
        const s = this.state;
        if (!s.skillCooldowns)
            return;
        for (const k of Object.keys(s.skillCooldowns)) {
            s.skillCooldowns[k] = Math.max(s.minute, (s.skillCooldowns[k] ?? s.minute) - minutes);
        }
    }
    isTrailing(team) {
        return team === 'home'
            ? this.state.homeScore < this.state.awayScore
            : this.state.awayScore < this.state.homeScore;
    }
    constructor(home, away) {
        this.eventSeq = 0;
        this.stoppageTicksFirst = 0;
        this.stoppageTicksSecond = 0;
        this.lastPassTimestamp = -999;
        this.lastShotType = 'normal';
        this.lastShotOriginPos = null;
        this.lastPassPattern = { home: 'central_combo', away: 'central_combo' };
        this.lastShotAttackPattern = { home: 'central_combo', away: 'central_combo' };
        this.inMatchInjuriesThisMatch = 0;
        this.isKickoffFirst = true;
        this.setPieceBoostTicks = 0;
        this.setPieceBoostTeam = null;
        this.gkCounterBoostTicks = { home: 0, away: 0 };
        this.wingSwitchBoostTicks = { home: 0, away: 0 };
        this.tikiTakaPassCount = { home: 0, away: 0 };
        this.userEquippedSkills = [];
        this.userAspects = [];
        this.userPerkSynergies = null;
        this.userTeamSide = null;
        this.userFamAvg = 50;
        this.userChemAvg = 30;
        this.pendingCoachRewards = [];
        this.bypassOffsideTicks = { home: 0, away: 0 };
        this.guaranteeShotOnTargetTicks = { home: 0, away: 0 };
        this.oppTempoDrainTicks = { home: 0, away: 0 };
        this.aspectRefreshUsedThisMatch = false;
        this.prologueScriptedMode = false;
        this.prologueSkillTriggered = false;
        this.prologueStage = 0;
        this.prologueWaitingForCard = null;
        this.prologueWaitingForSub = false;
        this.prologuePendingForcedGoal = false;
        this.prologueGuaranteedGoal = false;
        this.prologueAllowAwayGoal = false;
        this.prologueAwayGoalCount = 0;
        this.prologueGoalDelayTicks = 0;
        this.prologueScriptTicks = 0;
        this.prologueClockTicks = 0;
        this.pendingTacticalCallouts = [];
        this.userScoutCounterLabel = '';
        this.scoutCounterLabels = { home: '', away: '' };
        this.scoutExploits = { home: null, away: null };
        this.lastExploitActionTick = { home: -999, away: -999 };
        this.backPassStreak = { home: 0, away: 0 };
        this.restartEventSeq = 0;
        this.lastScoutCalloutMin = -20;
        this.lastBypassCalloutTick = { home: -999, away: -999 };
        this.lastSkillPromptMinute = -99;
        this.teamSkillGcdMinute = { home: 0, away: 0 };
        this.firstHalfSkillTriggers = 0;
        this.calloutSeq = 0;
        this.pendingSkillResolution = null;
        this.subTrackers = [];
        // V6 原子事件总线状态
        this.v6PassiveHooks = { home: [], away: [] };
        this.aiSegmentCards = { home: [], away: [] };
        this.teamAttrCap = { home: 99, away: 99 };
        this.baseTeamStyle = { home: 'balanced', away: 'balanced' };
        this.segmentTendencies = { home: {}, away: {} };
        this.segmentBalanceComboTriggered = { home: {}, away: {} };
        this.v6ImmunityFlags = { home: {}, away: {} };
        this.v6PreventPenRedUsed = { home: false, away: false };
        this.v6TotalFootballMaster = { home: false, away: false };
        this.v6SkillTempRankBonus = { home: 0, away: 0 };
        this.v6SkillDualBranch = { home: false, away: false };
        this.v6StartingShields = { home: 0, away: 0 };
        this.v6MaxCounterStacks = { home: 2, away: 2 };
        this.v6ForcedCornerProb = { home: 0, away: 0 };
        this.v6PassStreak = { home: 0, away: 0 };
        this.prologueScriptedMode = !!(home.prologueScripted || away.prologueScripted);
        this.stoppageTicksFirst = this.prologueScriptedMode ? 0 : Math.floor(Math.random() * 60); // 0-2 分钟
        this.stoppageTicksSecond = this.prologueScriptedMode ? 60 : 30 + Math.floor(Math.random() * 90); // 1-4 分钟
        this.homeMods = home.tacticalMods ? { ...home.tacticalMods } : {};
        this.awayMods = away.tacticalMods ? { ...away.tacticalMods } : {};
        this.v6PassiveHooks = {
            home: home.v6PassiveHooks ? [...home.v6PassiveHooks] : [],
            away: away.v6PassiveHooks ? [...away.v6PassiveHooks] : [],
        };
        this.aiSegmentCards = {
            home: home.aiSegmentCards ? [...home.aiSegmentCards] : [],
            away: away.aiSegmentCards ? [...away.aiSegmentCards] : [],
        };
        this.teamAttrCap = {
            home: home.hiddenAttrCap ?? 99,
            away: away.hiddenAttrCap ?? 99,
        };
        this.baseTeamStyle = {
            home: home.style,
            away: away.style,
        };
        this.v6ImmunityFlags = {
            home: home.v6ImmunityFlags ? { ...home.v6ImmunityFlags } : {},
            away: away.v6ImmunityFlags ? { ...away.v6ImmunityFlags } : {},
        };
        this.v6TotalFootballMaster = { home: !!home.v6TotalFootballMaster, away: !!away.v6TotalFootballMaster };
        this.v6SkillTempRankBonus = { home: home.v6SkillTempRankBonus ?? 0, away: away.v6SkillTempRankBonus ?? 0 };
        this.v6SkillDualBranch = { home: !!home.v6SkillDualBranch, away: !!away.v6SkillDualBranch };
        this.v6StartingShields = { home: home.v6StartingShields ?? 0, away: away.v6StartingShields ?? 0 };
        this.v6MaxCounterStacks = { home: home.v6MaxCounterStacks ?? 2, away: away.v6MaxCounterStacks ?? 2 };
        this.scoutCounterLabels = {
            home: home.scoutExploit?.label ?? home.scoutCounterLabel ?? '',
            away: away.scoutExploit?.label ?? away.scoutCounterLabel ?? '',
        };
        const buildExploit = (setup) => {
            if (setup.scoutExploit) {
                return {
                    ...setup.scoutExploit,
                    targetPlayerIds: [...setup.scoutExploit.targetPlayerIds],
                    targetLines: [...setup.scoutExploit.targetLines],
                    potency: clamp(setup.scoutExploit.potency ?? 1.0, 0.5, 1.5),
                };
            }
            if (setup.scoutCounterLabel) {
                return {
                    targetPlayerIds: [],
                    targetLines: ['DEF', 'MID'],
                    label: setup.scoutCounterLabel,
                    potency: 0.85,
                };
            }
            return null;
        };
        this.scoutExploits = {
            home: buildExploit(home),
            away: buildExploit(away),
        };
        if ((home.equippedSkills && home.equippedSkills.length > 0) || (home.activeAspects && home.activeAspects.length > 0) || (home.v6PassiveHooks && home.v6PassiveHooks.length > 0) || !!home.scoutCounterLabel || !!home.scoutExploit) {
            this.userTeamSide = 'home';
            this.userEquippedSkills = [...(home.equippedSkills ?? [])];
            this.userAspects = [...(home.activeAspects ?? [])];
            this.userPerkSynergies = home.perkSynergies ?? null;
            this.userFamAvg = home.teamFamiliarityAvg ?? 50;
            this.userChemAvg = home.teamChemistryAvg ?? 30;
            this.userScoutCounterLabel = this.scoutCounterLabels.home;
        }
        else if ((away.equippedSkills && away.equippedSkills.length > 0) || (away.activeAspects && away.activeAspects.length > 0) || !!away.scoutCounterLabel || !!away.scoutExploit) {
            this.userTeamSide = 'away';
            this.userEquippedSkills = [...(away.equippedSkills ?? [])];
            this.userAspects = [...(away.activeAspects ?? [])];
            this.userPerkSynergies = away.perkSynergies ?? null;
            this.userFamAvg = away.teamFamiliarityAvg ?? 50;
            this.userChemAvg = away.teamChemistryAvg ?? 30;
            this.userScoutCounterLabel = this.scoutCounterLabels.away;
        }
        else if (this.prologueScriptedMode) {
            this.userTeamSide = home.prologueScripted ? 'home' : 'away';
        }
        this.commentary = new CommentaryEngine(home.name, away.name);
        this.state = this.initState(home, away);
        this.setupKickoff('home');
        if (this.prologueScriptedMode) {
            this.state.tick = 45 * SIM_CONFIG.TICKS_PER_MINUTE;
            this.prologueClockTicks = 45 * SIM_CONFIG.TICKS_PER_MINUTE;
            this.state.minute = 45;
            this.state.phase = 'second_half';
            this.state.homeAttackDir = 1;
            this.state.homeScore = 0;
            this.state.awayScore = 1;
            this.state.stats.home.goals = 0;
            this.state.stats.away.goals = 1;
            this.pushEvent('commentary', 'home', '', '', { x: PITCH.HALF_X, y: PITCH.HALF_Y }, et('eng.pro.kickoff_45', '[PROLOGUE · 45\'] Down 0-1! Only a win tonight lifts the Super League trophy!'), undefined, 'important');
        }
    }
    initState(home, away) {
        const players = [];
        const buildTeam = (setup, team, dir) => {
            const slots = FORMATIONS[setup.formation];
            for (let i = 0; i < 11; i++) {
                const input = setup.players[i];
                const slot = slots[i];
                const gridPos = setup.gridSlots?.[i];
                const effBaseX = gridPos ? gridToPitch(gridPos.col, gridPos.row).baseX : slot.baseX;
                const effBaseY = gridPos ? gridToPitch(gridPos.col, gridPos.row).baseY : slot.baseY;
                const absX = toAbsoluteX(effBaseX, dir);
                players.push({
                    id: input.id,
                    name: input.name,
                    team,
                    role: slot.role,
                    duty: setup.slotDuties?.[i] ?? 'default',
                    slotIndex: i,
                    shirtNumber: input.shirtNumber,
                    pos: { x: absX, y: effBaseY },
                    vel: { x: 0, y: 0 },
                    targetPos: { x: absX, y: effBaseY },
                    attributes: { ...input.attributes },
                    traits: input.traits ? [...input.traits] : [],
                    goldTraits: input.goldTraits ? [...input.goldTraits] : [],
                    silverTraits: input.silverTraits ? [...input.silverTraits] : [],
                    hiddenTrait: input.hiddenTrait,
                    secondaryRoles: input.secondaryRoles ? [...input.secondaryRoles] : [],
                    pa: input.pa,
                    isStarred: !!input.isStarred,
                    fitness: input.fitness ?? 100,
                    strainWarning: input.strainWarning,
                    isCaptain: input.isCaptain,
                    hasBall: false,
                    yellowCards: 0,
                    redCard: false,
                    decisionCooldown: 0,
                    stunTicks: 0,
                    matchStats: {
                        goals: 0,
                        assists: 0,
                        shots: 0,
                        passes: 0,
                        passesSuccess: 0,
                        tackles: 0,
                        interceptions: 0,
                        saves: 0,
                        distanceM: 0,
                    },
                });
            }
            // 个人阵型熟练度与中轴脊柱共振加成
            const teamPlayers = players.filter(p => p.team === team);
            const spineRoles = new Set(['GK', 'CB', 'CDM', 'CM', 'CAM', 'ST']);
            const spineBonus = setup.centralSpineBonus ?? 0;
            for (let ti = 0; ti < teamPlayers.length; ti++) {
                const tp = teamPlayers[ti];
                const fam = setup.players[ti]?.formationFamiliarity;
                if (fam !== undefined) {
                    if (fam < 35) {
                        tp.attributes.positioning = Math.max(25, tp.attributes.positioning - 2);
                        tp.attributes.composure = Math.max(25, tp.attributes.composure - 2);
                    }
                    else if (fam >= 85) {
                        tp.attributes.positioning = Math.min(99, tp.attributes.positioning + 3);
                        tp.attributes.composure = Math.min(99, tp.attributes.composure + 3);
                        tp.attributes.passing = Math.min(99, tp.attributes.passing + 2);
                    }
                    else if (fam >= 65) {
                        tp.attributes.positioning = Math.min(99, tp.attributes.positioning + 2);
                        tp.attributes.composure = Math.min(99, tp.attributes.composure + 2);
                    }
                }
                if (spineBonus > 0 && spineRoles.has(tp.role)) {
                    tp.attributes.passing = Math.min(99, tp.attributes.passing + spineBonus);
                    tp.attributes.composure = Math.min(99, tp.attributes.composure + spineBonus);
                }
            }
            // 队长袖标光环：队长本人在场时冷静+4/传球+3，队友冷静+2/传球+1
            if (teamPlayers.some(p => p.isCaptain)) {
                for (const tp of teamPlayers) {
                    if (tp.isCaptain) {
                        tp.attributes.composure = Math.min(99, tp.attributes.composure + 4);
                        tp.attributes.passing = Math.min(99, tp.attributes.passing + 3);
                    }
                    else {
                        tp.attributes.composure = Math.min(99, tp.attributes.composure + 2);
                        tp.attributes.passing = Math.min(99, tp.attributes.passing + 1);
                    }
                }
            }
        };
        buildTeam(home, 'home', 1);
        buildTeam(away, 'away', -1);
        return {
            tick: 0,
            minute: 0,
            phase: 'first_half',
            weather: home.weather ?? away.weather ?? 'sunny',
            homeName: home.name,
            awayName: away.name,
            homeFormation: home.formation,
            awayFormation: away.formation,
            homeStyle: home.style,
            awayStyle: away.style,
            homeAttackDir: 1,
            homeScore: 0,
            awayScore: 0,
            players,
            subbedOutPlayers: [],
            homeSubs: home.subs ? [...home.subs] : [],
            awaySubs: away.subs ? [...away.subs] : [],
            homeSubsUsed: 0,
            awaySubsUsed: 0,
            ball: {
                pos: { x: PITCH.HALF_X, y: PITCH.HALF_Y, z: 0 },
                vel: { x: 0, y: 0, z: 0 },
                mode: 'dead',
                holderId: null,
                lastTouchTeam: 'home',
                lastPasserId: null,
                targetPlayerId: null,
                passType: null,
                shotShooterId: null,
                shotXG: 0,
                shotOnTarget: false,
                shotTargetY: PITCH.GOAL_Y,
                shotTargetZ: 1.0,
                deadTimer: 0,
                restartTeam: 'home',
                restartType: 'kickoff',
                restartPos: { x: PITCH.HALF_X, y: PITCH.HALF_Y },
            },
            events: [],
            unlockedHiddenTraits: [],
            activeBuffs: [],
            stats: {
                home: createEmptyStats(),
                away: createEmptyStats(),
            },
            pairPasses: {},
            pairAssists: {},
            tacticalStats: { traitTriggers: 0, chemPasses: 0, scoutCounters: 0 },
            scoutExploit: this.userTeamSide ? this.scoutExploits[this.userTeamSide] : (this.scoutExploits.home ?? this.scoutExploits.away),
            scoutExploitStats: {
                targetedTackles: 0,
                targetedBeatDefenders: 0,
                targetedPasses: 0,
                targetedShots: 0,
                exploitGoals: 0,
                exploitXG: 0,
            },
            activeSkillPrompt: null,
            skillUses: {},
            skillCooldowns: {},
            activeAspects: [...this.userAspects],
            aspectStacks: {
                shieldCharges: Math.min(this.getShieldCap(), (this.hasUserAspect('fortress_shield_start2')
                    ? 2
                    : (this.hasUserAspect('bus_shield_start1') || this.hasUserAspect('gk_shield_start1') ? 1 : 0)) +
                    (this.v6StartingShields[this.userTeamSide ?? 'home'] ?? 0)),
                counterCharges: 0,
                passSeq: 0,
            },
            teamStance: { home: home.style, away: away.style },
            stanceSwitchCount: { home: 0, away: 0 },
            lastConcededMin: { home: -99, away: -99 },
            lastSaveMin: { home: -99, away: -99 },
            deckArchetypeGene: { home: home.deckArchetypeGene, away: away.deckArchetypeGene },
            pendingClutchSetPiece: { home: false, away: false },
            usedDirectiveZones: { home: [], away: [] },
            totalFootballZoneTriggered: { home: false, away: false },
        };
    }
    getState() {
        return this.state;
    }
    getPrologueTutorialState() {
        return {
            isPrologue: this.prologueScriptedMode,
            stage: this.prologueStage,
            waitingForCard: this.prologueWaitingForCard,
            waitingForSub: this.prologueWaitingForSub,
            waitingForSkill: !!this.state.activeSkillPrompt && this.prologueScriptedMode,
        };
    }
    /**
     * 实时修改战术风格或阵型（支持玩家临场 Tactical Tweaks）
     */
    setTactics(team, formation, style) {
        if (team === 'home') {
            if (formation)
                this.state.homeFormation = formation;
            if (style)
                this.state.homeStyle = style;
        }
        else {
            if (formation)
                this.state.awayFormation = formation;
            if (style)
                this.state.awayStyle = style;
        }
        if (formation) {
            const slots = FORMATIONS[formation];
            for (const p of this.state.players) {
                if (p.team === team && slots[p.slotIndex]) {
                    p.role = slots[p.slotIndex].role;
                }
            }
        }
    }
    /**
     * 比赛中互换两名场上球员的战术槽位与位置角色
     */
    swapPlayerSlots(team, playerIdA, playerIdB) {
        if (playerIdA === playerIdB)
            return false;
        const a = this.state.players.find(p => p.id === playerIdA && p.team === team && !p.redCard);
        const b = this.state.players.find(p => p.id === playerIdB && p.team === team && !p.redCard);
        if (!a || !b)
            return false;
        const tmpSlot = a.slotIndex;
        const tmpRole = a.role;
        const tmpOffset = a.customOffset ? { ...a.customOffset } : undefined;
        a.slotIndex = b.slotIndex;
        a.role = b.role;
        a.customOffset = b.customOffset ? { ...b.customOffset } : undefined;
        b.slotIndex = tmpSlot;
        b.role = tmpRole;
        b.customOffset = tmpOffset;
        return true;
    }
    /**
     * 比赛中微调单个球员的球场站位偏移（传入相对球场绝对坐标目标，自动转为相对进攻方向的偏移）
     */
    setPlayerPitchTarget(team, playerId, absX, absY) {
        const p = this.state.players.find(x => x.id === playerId && x.team === team && !x.redCard);
        if (!p)
            return false;
        const dir = this.getAttackDir(team);
        const form = team === 'home' ? this.state.homeFormation : this.state.awayFormation;
        const slot = FORMATIONS[form][p.slotIndex] || FORMATIONS[form][0];
        const baseAbsX = toAbsoluteX(slot.baseX, dir);
        const dx = clamp((absX - baseAbsX) * dir, -20, 20);
        const dy = clamp(absY - slot.baseY, -18, 18);
        p.customOffset = { x: dx, y: dy };
        p.targetPos = { x: clamp(absX, 3, PITCH.LENGTH - 3), y: clamp(absY, 3, PITCH.WIDTH - 3) };
        return true;
    }
    resetPlayerOffsets(team) {
        for (const p of this.state.players) {
            if (p.team === team)
                p.customOffset = undefined;
        }
    }
    getPlayerLine(role) {
        if (role === 'GK')
            return 'GK';
        if (['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(role))
            return 'DEF';
        if (['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(role))
            return 'MID';
        return 'ATT';
    }
    getSegmentKey(minute) {
        if (minute <= 20)
            return { key: 's1', endMinute: 20 };
        if (minute <= 45)
            return { key: 's2', endMinute: 45 };
        if (minute <= 70)
            return { key: 's3', endMinute: 70 };
        return { key: 's4', endMinute: 95 };
    }
    /**
     * 比赛日打出教练场外指挥卡牌（支持位置限定、负面反噬与高级连锁效果）
     */
    applyCommandCard(team, card) {
        if (!card)
            return { ok: false };
        const s = this.state;
        if (this.prologueScriptedMode && team === this.userTeamSide && !card.id.startsWith('sk_')) {
            if (this.prologueWaitingForCard === null) {
                return { ok: false };
            }
            if (this.prologueWaitingForCard === 1 && card.id !== 'prologue_card_wing_stance') {
                return { ok: false };
            }
            if (this.prologueWaitingForCard === 2 && card.id !== 'prologue_card_wing_combo') {
                return { ok: false };
            }
        }
        const clampAttr = (v) => Math.max(25, Math.min(this.teamAttrCap[team], v));
        const targetLine = card.targetLine ?? 'ALL';
        const hadActiveBuff = s.activeBuffs.some(b => b.team === team);
        let energyRefund = 0;
        // V5 态势与连击判定
        s.teamStance = s.teamStance ?? { home: s.homeStyle, away: s.awayStyle };
        s.stanceSwitchCount = s.stanceSwitchCount ?? { home: 0, away: 0 };
        const curStance = s.teamStance[team];
        const isBalancedBase = this.baseTeamStyle[team] === 'balanced';
        let workingCard = card;
        let balanceScaleActivated = false;
        if (isBalancedBase && card.tendency && !card.id.startsWith('sk_') && !card.id.startsWith('v6_mini_')) {
            const seg = this.getSegmentKey(s.minute);
            this.segmentTendencies[team][seg.key] = this.segmentTendencies[team][seg.key] ?? new Set();
            this.segmentTendencies[team][seg.key].add(card.tendency);
            if (this.segmentTendencies[team][seg.key].has('ATK') &&
                this.segmentTendencies[team][seg.key].has('DEF') &&
                !this.segmentBalanceComboTriggered[team][seg.key]) {
                this.segmentBalanceComboTriggered[team][seg.key] = true;
                balanceScaleActivated = true;
                workingCard = {
                    ...card,
                    passingDelta: card.passingDelta && card.passingDelta < 0 ? Math.round(card.passingDelta * 0.5) : card.passingDelta,
                    shootingDelta: card.shootingDelta && card.shootingDelta < 0 ? Math.round(card.shootingDelta * 0.5) : card.shootingDelta,
                    defendingDelta: card.defendingDelta && card.defendingDelta < 0 ? Math.round(card.defendingDelta * 0.5) : card.defendingDelta,
                    paceDelta: card.paceDelta && card.paceDelta < 0 ? Math.round(card.paceDelta * 0.5) : card.paceDelta,
                    penaltyFitnessDelta: card.penaltyFitnessDelta ? Math.round(card.penaltyFitnessDelta * 0.5) : card.penaltyFitnessDelta,
                    penaltyAllDefDelta: card.penaltyAllDefDelta ? Math.round(card.penaltyAllDefDelta * 0.5) : card.penaltyAllDefDelta,
                    tacticalMod: card.tacticalMod ? {
                        ...card.tacticalMod,
                        staminaDrainMul: (card.tacticalMod.staminaDrainMul ?? 1) > 1
                            ? 1 + (card.tacticalMod.staminaDrainMul - 1) * 0.5
                            : card.tacticalMod.staminaDrainMul,
                        oppThroughPassBonus: (card.tacticalMod.oppThroughPassBonus ?? 0) > 0
                            ? Math.round(card.tacticalMod.oppThroughPassBonus * 0.5 * 100) / 100
                            : card.tacticalMod.oppThroughPassBonus,
                        oppLongShotBonus: (card.tacticalMod.oppLongShotBonus ?? 0) > 0
                            ? Math.round(card.tacticalMod.oppLongShotBonus * 0.5 * 100) / 100
                            : card.tacticalMod.oppLongShotBonus,
                        foulRateMul: (card.tacticalMod.foulRateMul ?? 1) > 1
                            ? 1 + (card.tacticalMod.foulRateMul - 1) * 0.5
                            : card.tacticalMod.foulRateMul,
                    } : undefined,
                };
            }
        }
        const comboActivated = !!(card.comboRule && (isBalancedBase ||
            card.comboRule.anyStance ||
            card.affix?.anyStanceCombo ||
            (card.comboRule.requiresStance && curStance === card.comboRule.requiresStance)));
        if (card.stance) {
            if (s.teamStance[team] !== card.stance && !isBalancedBase) {
                s.stanceSwitchCount[team] = (s.stanceSwitchCount[team] ?? 0) + 1;
            }
            s.teamStance[team] = card.stance;
            if (team === 'home')
                s.homeStyle = card.stance;
            else
                s.awayStyle = card.stance;
        }
        this.pushEvent('tactic', team, '', card.name, { x: PITCH.HALF_X, y: PITCH.HALF_Y }, comboActivated ? et('eng.card_played_combo', 'Manager plays [{name}] — Stance Combo triggered!', { name: card.name }) : et('eng.card_played_normal', 'Manager plays [{name}] — Directive active!', { name: card.name }), undefined, comboActivated ? 'important' : 'normal');
        // 彩蛋词条【弗格森时间】：80'后打出属性加成翻倍
        const fergieMul = card.affix?.fergieTime && s.minute >= 80 ? 2 : 1;
        let starPlayerId = null;
        if (card.starPlayerTarget) {
            const teamPlayers = s.players.filter(p => p.team === team && !p.redCard && p.role !== 'GK');
            if (teamPlayers.length > 0) {
                const sorted = [...teamPlayers].sort((a, b) => {
                    if (card.starPlayerTarget === 'top_shooter')
                        return b.attributes.shooting - a.attributes.shooting;
                    if (card.starPlayerTarget === 'top_passer')
                        return b.attributes.passing - a.attributes.passing;
                    return b.attributes.pace - a.attributes.pace;
                });
                starPlayerId = sorted[0].id;
            }
        }
        const effPassing = (workingCard.passingDelta ?? 0) * fergieMul;
        const effShooting = ((workingCard.shootingDelta ?? 0) + (comboActivated ? (card.comboRule?.extraShooting ?? 0) : 0)) * fergieMul;
        const effDefending = ((workingCard.defendingDelta ?? 0) + (comboActivated ? (card.comboRule?.extraDefending ?? 0) : 0)) * fergieMul;
        const effPace = ((workingCard.paceDelta ?? 0) + (comboActivated ? (card.comboRule?.extraPace ?? 0) : 0)) * fergieMul;
        const effComposure = (workingCard.composureDelta ?? 0) * fergieMul;
        const effGK = ((workingCard.goalkeepingDelta ?? 0) + (comboActivated ? (card.comboRule?.extraGoalkeeping ?? 0) : 0)) * fergieMul;
        const effFitGain = (workingCard.fitnessInstantDelta ?? 0) + (comboActivated ? (card.comboRule?.fitnessGain ?? 0) : 0);
        for (const p of s.players) {
            if (p.redCard)
                continue;
            if (p.team === team) {
                const matchLine = starPlayerId
                    ? p.id === starPlayerId
                    : (targetLine === 'ALL' || this.getPlayerLine(p.role) === targetLine);
                if (matchLine) {
                    if (effFitGain)
                        p.fitness = Math.max(20, Math.min(100, p.fitness + effFitGain));
                    if (effPassing)
                        p.attributes.passing = clampAttr(p.attributes.passing + effPassing);
                    if (effShooting)
                        p.attributes.shooting = clampAttr(p.attributes.shooting + effShooting);
                    if (effDefending)
                        p.attributes.defending = clampAttr(p.attributes.defending + effDefending);
                    if (effPace)
                        p.attributes.pace = clampAttr(p.attributes.pace + effPace);
                    if (effComposure)
                        p.attributes.composure = clampAttr(p.attributes.composure + effComposure);
                    if (effGK && p.role === 'GK')
                        p.attributes.goalkeeping = clampAttr(p.attributes.goalkeeping + effGK);
                }
                if (workingCard.penaltyFitnessDelta)
                    p.fitness = Math.max(20, Math.min(100, p.fitness + workingCard.penaltyFitnessDelta));
                if (workingCard.penaltyAllDefDelta)
                    p.attributes.defending = clampAttr(p.attributes.defending + workingCard.penaltyAllDefDelta);
                if (card.affix?.allPacePenalty)
                    p.attributes.pace = clampAttr(p.attributes.pace + card.affix.allPacePenalty);
                if (card.affix?.defPacePenalty && this.getPlayerLine(p.role) === 'DEF') {
                    p.attributes.pace = clampAttr(p.attributes.pace + card.affix.defPacePenalty);
                }
                if (card.chainEffect?.type === 'spread_all' && !matchLine) {
                    p.attributes.passing = clampAttr(p.attributes.passing + 4);
                    p.attributes.composure = clampAttr(p.attributes.composure + 4);
                }
                else if (card.chainEffect?.type === 'synergy_boost' && hadActiveBuff) {
                    p.attributes.pace = clampAttr(p.attributes.pace + 6);
                    p.attributes.shooting = clampAttr(p.attributes.shooting + 6);
                }
                else if (card.chainEffect?.type === 'fitness_leech') {
                    p.fitness = Math.min(100, p.fitness + 8);
                }
            }
            else {
                if (card.chainEffect?.type === 'fitness_leech')
                    p.fitness = Math.max(20, p.fitness - 8);
                if (card.oppDebuff?.oppFitnessDelta)
                    p.fitness = Math.max(20, Math.min(100, p.fitness + card.oppDebuff.oppFitnessDelta));
                if (card.oppDebuff?.oppComposureDelta)
                    p.attributes.composure = clampAttr(p.attributes.composure + card.oppDebuff.oppComposureDelta);
                if (comboActivated && card.comboRule?.fitnessLeech)
                    p.fitness = Math.max(20, p.fitness - card.comboRule.fitnessLeech);
            }
        }
        if (card.chainEffect?.type === 'energy_refund')
            energyRefund += 1;
        if (comboActivated && card.comboRule?.energyRefund)
            energyRefund += card.comboRule.energyRefund;
        if (card.affix?.energyRefundBonus)
            energyRefund += card.affix.energyRefundBonus;
        if (card.affix?.clutchSetPiece85 && s.minute >= 85) {
            const myG = team === 'home' ? s.homeScore : s.awayScore;
            const opG = team === 'home' ? s.awayScore : s.homeScore;
            if (myG <= opG) {
                s.pendingClutchSetPiece = s.pendingClutchSetPiece ?? { home: false, away: false };
                s.pendingClutchSetPiece[team] = true;
            }
        }
        if (this.userTeamSide === team && card.element && !card.id.startsWith('sk_')) {
            if (card.element === 'press' && !energyRefund && this.hasUserAspect('press_refund') && Math.random() < 0.50) {
                energyRefund = 1;
                this.pushEvent('commentary', team, '', '', { x: PITCH.HALF_X, y: PITCH.HALF_Y }, et('eng.relentless_refund', '[Relentless Press Core] Resonance refunds +1 TP!'), undefined, 'important');
            }
            if (s.skillCooldowns) {
                for (const eq of this.userEquippedSkills) {
                    if (eq.linkedElement === card.element && (s.skillCooldowns[eq.id] ?? 0) > s.minute) {
                        s.skillCooldowns[eq.id] = Math.max(s.minute, s.skillCooldowns[eq.id] - 1);
                    }
                    if (card.skillSynergy?.freeCooldownOnce && (card.skillSynergy.targetSkillTags.includes('all') ||
                        card.skillSynergy.targetSkillTags.includes(eq.situation))) {
                        s.skillCooldowns[eq.id] = s.minute;
                    }
                }
            }
        }
        if (this.prologueScriptedMode && team === this.userTeamSide && !card.id.startsWith('sk_')) {
            if (this.prologueStage === 0) {
                this.prologueStage = 1;
                this.prologueWaitingForCard = null;
                this.prologuePendingForcedGoal = true;
                this.prologueGoalDelayTicks = 18;
                this.prologueScriptTicks = 0;
            }
            else if (this.prologueStage === 2) {
                this.prologueStage = 3;
                this.prologueWaitingForCard = null;
                this.prologuePendingForcedGoal = true;
                this.prologueGoalDelayTicks = 18;
                this.prologueScriptTicks = 0;
            }
        }
        if (card.forceStyle) {
            this.setTactics(team, undefined, card.forceStyle);
        }
        const extraDur = comboActivated ? (card.comboRule?.durationBonus ?? 0) : 0;
        const endMinute = Math.min(95, s.minute + card.durationMinutes + extraDur);
        const stTeam = s.stats[team];
        const curConceded = team === 'home' ? s.awayScore : s.homeScore;
        s.activeBuffs.push({
            team,
            name: card.name,
            endMinute,
            comboActivated,
            startConceded: curConceded,
            hookUseCount: {},
            effect: {
                ...workingCard,
                passingDelta: effPassing || undefined,
                shootingDelta: effShooting || undefined,
                defendingDelta: effDefending || undefined,
                paceDelta: effPace || undefined,
                composureDelta: effComposure || undefined,
                goalkeepingDelta: effGK || undefined,
            },
            startStats: {
                shots: stTeam.shots,
                xG: stTeam.xG,
                goals: stTeam.goals,
                tackles: stTeam.tackles,
                passesSuccess: stTeam.passesSuccess,
            },
        });
        if (balanceScaleActivated) {
            const seg = this.getSegmentKey(s.minute);
            this.pushEvent('commentary', team, '', '', { x: PITCH.HALF_X, y: PITCH.HALF_Y }, et('eng.balance_scale_event', '⚖ [Balanced Scales] Dual harmony! Half risk & Team All Stats +3!'), undefined, 'critical');
            this.applyCommandCard(team, {
                id: `v6_mini_balance_scale_${seg.key}`,
                name: et('eng.balance_scale_name', '⚖ Balanced Scales'),
                durationMinutes: Math.max(1, seg.endMinute - s.minute),
                passingDelta: 3,
                shootingDelta: 3,
                defendingDelta: 3,
                paceDelta: 3,
                composureDelta: 3,
            });
        }
        // V6 圆心【全攻全守 Zone】三区交响曲追踪
        if (card.zone && !card.id.startsWith('sk_') && !card.id.startsWith('v6_mini_')) {
            s.usedDirectiveZones = s.usedDirectiveZones ?? { home: [], away: [] };
            if (!s.usedDirectiveZones[team].includes(card.zone)) {
                s.usedDirectiveZones[team].push(card.zone);
            }
            if (this.v6TotalFootballMaster[team] &&
                !s.totalFootballZoneTriggered?.[team] &&
                s.usedDirectiveZones[team].length >= 3) {
                s.totalFootballZoneTriggered = s.totalFootballZoneTriggered ?? { home: false, away: false };
                s.totalFootballZoneTriggered[team] = true;
                this.pushEvent('commentary', team, '', '', { x: PITCH.HALF_X, y: PITCH.HALF_Y }, et('eng.total_football_event', '★ [Total Football Zone] All 3 zones in harmony! Team All Stats +6 & half stamina drain!'), undefined, 'critical');
                this.applyCommandCard(team, {
                    id: 'v6_mini_total_football',
                    name: et('eng.total_football_name', '★ Total Football Zone'),
                    durationMinutes: 20,
                    passingDelta: 6,
                    shootingDelta: 6,
                    defendingDelta: 6,
                    paceDelta: 6,
                    composureDelta: 6,
                    tacticalMod: { staminaDrainMul: 0.55, tempoMul: 1.15 },
                });
            }
        }
        const comboTag = comboActivated && card.comboRule ? et('eng.combo_tag', ' · Combo [{label}]', { label: card.comboRule.label }) : '';
        const affixTag = card.affix ? ` · [${card.affix.name}]` : '';
        this.pushEvent('commentary', team, '', '', { x: PITCH.HALF_X, y: PITCH.HALF_Y }, et('eng.coach_command_active', '[DIRECTIVE] {name} active (until {endMinute}\'){comboTag}{affixTag}', { name: card.name, endMinute, comboTag, affixTag }), undefined, 'important');
        return { ok: true, energyRefund, comboActivated: comboActivated || balanceScaleActivated };
    }
    /**
     * 比赛日临场换人（每队最多 5 次）
     */
    substitute(team, outPlayerId, inSubId) {
        const s = this.state;
        if (this.prologueScriptedMode && team === this.userTeamSide) {
            if (!this.prologueWaitingForSub) {
                return { ok: false, reason: et('eng.sub_err_prologue_wait', 'Not time to sub yet — follow the on-pitch prompt first!') };
            }
            if (inSubId !== 'prologue_vet_10') {
                return { ok: false, reason: et('eng.sub_err_prologue_captain', 'Bring on veteran Captain #10 {captain} from the bench!', { captain: et('prologue.captain_name', 'Meledona') }) };
            }
        }
        const used = team === 'home' ? s.homeSubsUsed : s.awaySubsUsed;
        if (used >= 5)
            return { ok: false, reason: et('eng.sub_err_limit', 'All substitutions used (5/5)') };
        const subs = team === 'home' ? s.homeSubs : s.awaySubs;
        const subIdx = subs.findIndex(p => p.id === inSubId);
        const outPlayer = s.players.find(p => p.id === outPlayerId && p.team === team && !p.redCard);
        if (subIdx < 0 || !outPlayer)
            return { ok: false, reason: et('eng.sub_err_invalid', 'Invalid substitution target') };
        const sub = subs.splice(subIdx, 1)[0];
        const wasHolding = s.ball.holderId === outPlayer.id;
        // 替换场上球员实体（保留原战术槽位与坐标）
        const pIdx = s.players.indexOf(outPlayer);
        const newPlayer = {
            id: sub.id,
            name: sub.name,
            team,
            role: outPlayer.role,
            slotIndex: outPlayer.slotIndex,
            shirtNumber: sub.shirtNumber,
            pos: { ...outPlayer.pos },
            vel: { x: 0, y: 0 },
            targetPos: { ...outPlayer.targetPos },
            attributes: { ...sub.attributes },
            traits: sub.traits ? [...sub.traits] : [],
            hiddenTrait: sub.hiddenTrait,
            secondaryRoles: sub.secondaryRoles ? [...sub.secondaryRoles] : [],
            pa: sub.pa,
            isStarred: !!sub.isStarred,
            subbedIn: true,
            fitness: sub.fitness ?? 100,
            hasBall: wasHolding,
            yellowCards: 0,
            redCard: false,
            decisionCooldown: 0,
            stunTicks: 0,
            matchStats: {
                goals: 0, assists: 0, shots: 0, passes: 0, passesSuccess: 0,
                tackles: 0, interceptions: 0, saves: 0, distanceM: 0,
            },
        };
        if (newPlayer.traits.includes(TRAIT_ID.SUPER_SUB)) {
            newPlayer.attributes.shooting = Math.min(99, newPlayer.attributes.shooting + 8);
            newPlayer.attributes.pace = Math.min(99, newPlayer.attributes.pace + 8);
        }
        if (this.hasActiveMechanic(team, 'super_sub')) {
            newPlayer.attributes.shooting = Math.min(99, newPlayer.attributes.shooting + 10);
            newPlayer.attributes.pace = Math.min(99, newPlayer.attributes.pace + 10);
            newPlayer.attributes.passing = Math.min(99, newPlayer.attributes.passing + 10);
            newPlayer.fitness = Math.min(100, newPlayer.fitness + 15);
        }
        (s.subbedOutPlayers ?? (s.subbedOutPlayers = [])).push(outPlayer);
        s.players[pIdx] = newPlayer;
        if (wasHolding)
            s.ball.holderId = newPlayer.id;
        if (team === 'home')
            s.homeSubsUsed++;
        else
            s.awaySubsUsed++;
        const sc = this.commentary.formatSubstitution(team, newPlayer.name, outPlayer.name, s.minute);
        this.pushEvent('substitution', team, newPlayer.id, newPlayer.name, newPlayer.pos, sc.text, undefined, sc.level);
        this.dispatchHook(team, 'onSubIn');
        if (!this.prologueScriptedMode && team === this.userTeamSide) {
            this.subTrackers.push({
                playerId: newPlayer.id,
                name: newPlayer.name,
                startMin: s.minute,
                startShots: 0,
                startGoals: 0,
                startAssists: 0,
                startTackles: 0,
                startInterceptions: 0,
                reported: false,
            });
        }
        if (this.prologueScriptedMode && team === this.userTeamSide && inSubId === 'prologue_vet_10') {
            this.prologueWaitingForSub = false;
            this.prologueStage = 5;
            this.prologueScriptTicks = 0;
            this.pushEvent('commentary', team, newPlayer.id, newPlayer.name, newPlayer.pos, et('eng.pro.captain_on', '[80\' LEGEND ENTERS] 37yo Captain #10 {captain} comes on! 80,000 fans rise!', { captain: et('prologue.captain_name', 'Meledona') }), undefined, 'important');
        }
        return { ok: true };
    }
    scoreScriptedPrologueGoal(team, shooter, assister, shotLabel) {
        const s = this.state;
        const goalPos = { x: PITCH.LENGTH - 1, y: PITCH.GOAL_Y };
        if (shooter) {
            shooter.matchStats.shots++;
            shooter.matchStats.goals++;
        }
        s.stats[team].shots++;
        s.stats[team].shotsOnTarget++;
        s.stats[team].xG += 0.45;
        s.stats[team].goals++;
        if (team === 'home')
            s.homeScore++;
        else
            s.awayScore++;
        if (assister && assister.id !== shooter?.id) {
            assister.matchStats.assists++;
        }
        s.ball.mode = 'dead';
        s.ball.holderId = null;
        s.ball.pos = { ...goalPos, z: 0 };
        s.ball.vel = { x: 0, y: 0, z: 0 };
        const gc = this.commentary.formatGoal({
            minute: s.minute,
            team,
            player: shooter?.name || et('eng.role.striker_fb', 'Striker'),
            assist: assister?.name,
            homeScore: s.homeScore,
            awayScore: s.awayScore,
            shotType: shotLabel === 'header' ? 'header' : 'normal',
        });
        this.pushEvent('goal', team, shooter?.id || '', shooter?.name || '', goalPos, gc.text, 0.45, gc.level, gc.narrativeTag);
    }
    stepPrologueScripted() {
        const s = this.state;
        if (s.phase === 'full_time')
            return s;
        const side = this.userTeamSide ?? 'home';
        const sk = this.userEquippedSkills[0];
        const striker = s.players.find(p => p.team === side && !p.redCard && (p.shirtNumber === 10 || p.role === 'ST'))
            ?? s.players.find(p => p.team === side && !p.redCard && p.role !== 'GK');
        const winger = s.players.find(p => p.team === side && !p.redCard && ['RW', 'LW', 'RM', 'LM'].includes(p.role))
            ?? s.players.find(p => p.team === side && !p.redCard && p.id !== striker?.id && p.role !== 'GK');
        const cam = s.players.find(p => p.team === side && !p.redCard && ['CAM', 'CM'].includes(p.role))
            ?? s.players.find(p => p.team === side && !p.redCard && p.id !== striker?.id && p.role !== 'GK');
        // 等待玩家交互时冻结比赛时钟与事件，避免错过教学节点
        if (this.prologueWaitingForCard !== null || this.prologueWaitingForSub || s.activeSkillPrompt) {
            return s;
        }
        s.tick++;
        s.minute = Math.min(95, Math.floor(s.tick / SIM_CONFIG.TICKS_PER_MINUTE));
        if (s.tick % SIM_CONFIG.TICKS_PER_MINUTE === 0) {
            this.expireCommandBuffs();
        }
        // 让场上球员按阵型保持动态站位
        updateOffBallTargets(s.players, s.ball, s.homeAttackDir, s.homeStyle, s.awayStyle, s.homeFormation, s.awayFormation, this.homeMods, this.awayMods);
        stepPlayersPhysics(s.players, s.ball);
        s.stats.home.possessionTicks++;
        if (this.prologueStage === 0) {
            // 45'~47': 我方中前场推进至对手腹地
            const carrier = winger ?? cam ?? striker;
            if (carrier) {
                const prog = Math.min(1, Math.max(0, (s.tick - 45 * SIM_CONFIG.TICKS_PER_MINUTE) / (2 * SIM_CONFIG.TICKS_PER_MINUTE)));
                carrier.pos = { x: 52 + prog * 18, y: 44 - prog * 6 };
                this.giveBallTo(carrier);
            }
            if (s.minute >= 47) {
                this.prologueWaitingForCard = 1;
                this.pushEvent('commentary', side, '', '', { x: 70, y: 38 }, et('eng.pro.tut1', '[Guide 1/5] Advancing down the flank! Play [Stretch Play] to open up their defense!'), undefined, 'important');
            }
        }
        else if (this.prologueStage === 1) {
            // Card #1 已打出：固定剧本推进传中 -> #19 凌空破门 (1:3)
            this.prologueScriptTicks++;
            const t = Math.min(1, this.prologueScriptTicks / 18);
            if (winger && striker) {
                winger.pos = { x: 70 + t * 20, y: 48 };
                striker.pos = { x: 78 + t * 13, y: 33 };
                if (this.prologueScriptTicks < 13) {
                    this.giveBallTo(winger);
                }
                else if (this.prologueScriptTicks < 19) {
                    s.ball.mode = 'pass';
                    s.ball.holderId = null;
                    s.ball.lastPasserId = winger.id;
                    const pt = (this.prologueScriptTicks - 12) / 6;
                    s.ball.pos = { x: winger.pos.x + (striker.pos.x - winger.pos.x) * pt, y: winger.pos.y + (striker.pos.y - winger.pos.y) * pt, z: 0 };
                }
                else {
                    this.scoreScriptedPrologueGoal('home', striker, winger, 'normal');
                    this.prologueStage = 2;
                    this.prologueScriptTicks = 0;
                }
            }
        }
        else if (this.prologueStage === 2) {
            // 51'~58': 中场反抢推进至三十米危险区
            const carrier = cam ?? striker;
            if (carrier) {
                const prog = Math.min(1, Math.max(0, (s.minute - 50) / 8));
                carrier.pos = { x: 48 + prog * 23, y: 30 + prog * 5 };
                this.giveBallTo(carrier);
            }
            if (s.minute >= 58) {
                this.prologueWaitingForCard = 2;
                this.pushEvent('commentary', side, '', '', { x: 71, y: 35 }, et('eng.pro.tut2', '[Guide 2/5] Back in their final third! Play [Wing Surge] to fight back!'), undefined, 'important');
            }
        }
        else if (this.prologueStage === 3) {
            // Card #2 已打出：固定剧本中路撞墙配合 -> #19 推射破门 (2:3)
            this.prologueScriptTicks++;
            const t = Math.min(1, this.prologueScriptTicks / 18);
            if (cam && striker) {
                cam.pos = { x: 71 + t * 14, y: 36 };
                striker.pos = { x: 79 + t * 13, y: 33 };
                if (this.prologueScriptTicks < 13) {
                    this.giveBallTo(cam);
                }
                else if (this.prologueScriptTicks < 19) {
                    s.ball.mode = 'pass';
                    s.ball.holderId = null;
                    s.ball.lastPasserId = cam.id;
                    const pt = (this.prologueScriptTicks - 12) / 6;
                    s.ball.pos = { x: cam.pos.x + (striker.pos.x - cam.pos.x) * pt, y: cam.pos.y + (striker.pos.y - cam.pos.y) * pt, z: 0 };
                }
                else {
                    this.scoreScriptedPrologueGoal('home', striker, cam, 'normal');
                    this.prologueStage = 4;
                    this.prologueScriptTicks = 0;
                    this.pushEvent('commentary', side, '', '', { x: PITCH.HALF_X, y: PITCH.HALF_Y }, et('eng.pro.2_3_hope', '[2-3 HOPE!] Team spirit surges! Prepare to bring on the veteran captain at 80\'!'), undefined, 'important');
                }
            }
        }
        else if (this.prologueStage === 4) {
            // 62'~85': 围攻对手半场，85' 引导老将替补上场
            const carrier = cam ?? striker;
            if (carrier) {
                carrier.pos = { x: 64 + Math.sin(s.tick * 0.2) * 5, y: 34 + Math.cos(s.tick * 0.15) * 6 };
                this.giveBallTo(carrier);
            }
            if (s.minute >= 85) {
                this.prologueWaitingForSub = true;
                this.pushEvent('commentary', side, '', '', { x: PITCH.HALF_X, y: PITCH.HALF_Y }, et('eng.pro.tut3', '[Guide 3/5 · 85\' SUB] Time is running out! Sub on 37yo Captain #10 {captain}!', { captain: et('prologue.captain_name', 'Meledona') }), undefined, 'important');
            }
        }
        else if (this.prologueStage === 5) {
            // 85'~86': 老队长登场拿球，弹出主动技 #1 (3:3)
            this.prologueScriptTicks++;
            const veteran = s.players.find(p => p.team === side && p.shirtNumber === 10) ?? striker;
            if (veteran) {
                veteran.pos = { x: 82, y: 32 };
                this.giveBallTo(veteran);
            }
            if (this.prologueScriptTicks >= 8 && sk) {
                s.activeSkillPrompt = {
                    skillId: sk.id,
                    name: sk.name,
                    situationLabel: et('eng.pro.sit_eq', '{minute}\' 2-3 Equalizer Chance · Captain outside the box', { minute: s.minute }),
                    powerLabel: et('eng.pro.pow_eq', 'Thunderbolt · Equalize 3-3'),
                    expiresTick: s.tick + 9999,
                    isCardBoosted: true,
                    effectiveRank: 3,
                    instantLabel: sk.instantLabel,
                    vfxTheme: 'ult',
                };
            }
        }
        else if (this.prologueStage === 6) {
            // 87'~90': 补时最后一攻，弹出主动技 #2 (4:3)
            this.prologueScriptTicks++;
            const veteran = s.players.find(p => p.team === side && p.shirtNumber === 10) ?? striker;
            if (veteran) {
                veteran.pos = { x: 75 + Math.min(8, this.prologueScriptTicks * 0.2), y: 35 };
                this.giveBallTo(veteran);
            }
            if (s.minute >= 90 && sk) {
                if (veteran)
                    veteran.pos = { x: 83, y: 35 };
                s.activeSkillPrompt = {
                    skillId: sk.id,
                    name: sk.name,
                    situationLabel: et('eng.pro.sit_win', '{minute}\' 3-3 Final Attack · Title Winner', { minute: s.minute }),
                    powerLabel: et('eng.pro.pow_win', 'Last Dance · 4-3 Title Comeback'),
                    expiresTick: s.tick + 9999,
                    isCardBoosted: true,
                    effectiveRank: 3,
                    instantLabel: sk.instantLabel,
                    vfxTheme: 'ult',
                };
            }
        }
        else if (this.prologueStage === 7) {
            // 91'~92': 守住 4:3 领先吹响终场哨
            if (s.minute >= 92) {
                s.phase = 'full_time';
                this.finalizeStats();
                const fc = this.commentary.formatFulltime(s.minute, s.homeScore, s.awayScore);
                this.pushEvent('fulltime', 'home', '', et('eng.role.home_fb', 'Home'), { x: PITCH.HALF_X, y: PITCH.HALF_Y }, fc.text, undefined, fc.level);
            }
        }
        return s;
    }
    /**
     * 序章软性跑位引导：跟随球权与越位线做自然无球肋部扯动，避免死盯静态坐标导致原地打转或越位卡死
     */
    applyPrologueSoftGuidance() {
        const s = this.state;
        if (s.ball.mode === 'dead')
            return;
        const side = this.userTeamSide ?? 'home';
        const holder = s.ball.holderId ? s.players.find(p => p.id === s.ball.holderId) : undefined;
        const guideFinisherOffBall = (finisher, atkTeam, phaseBias, targetRelXCap = 90) => {
            if (!finisher || finisher.hasBall || s.ball.targetPlayerId === finisher.id)
                return;
            const atkDir = this.getAttackDir(atkTeam);
            const ballRelX = toRelativeX(s.ball.pos.x, atkDir);
            const teamHasPoss = holder ? holder.team === atkTeam : s.ball.lastTouchTeam === atkTeam;
            // 无球权且球在己方半场时交由常规阵型跑位处理，不在前场干等
            if (!teamHasPoss && ballRelX < 46)
                return;
            const oppRelXs = s.players
                .filter(p => p.team !== atkTeam && !p.redCard)
                .map(p => toRelativeX(p.pos.x, atkDir))
                .sort((a, b) => b - a);
            const offsideRelX = Math.max(52, oppRelXs[1] ?? 78);
            const safeOnsideRelX = clamp(offsideRelX - 1.4, 58, targetRelXCap);
            const desiredRelX = clamp(Math.max(ballRelX + 13, 68), 60, safeOnsideRelX);
            const desiredAbsX = toAbsoluteX(desiredRelX, atkDir);
            // 反向肋部扯动 + 舒缓横向弧线跑位，远离球所在一侧制造后点/肋部空当
            const ballAwayBias = s.ball.pos.y < PITCH.GOAL_Y ? 4.5 : -4.5;
            const sweepY = Math.sin(s.tick * 0.04 + phaseBias) * 7.5;
            const desiredY = clamp(PITCH.GOAL_Y + ballAwayBias + sweepY, 16, PITCH.WIDTH - 16);
            // 滞回防抖：已在理想接应口袋内则平稳停步面向来球，彻底杜绝微幅抖动打转
            const curRelX = toRelativeX(finisher.pos.x, atkDir);
            const distToIdeal = dist2D(finisher.pos, { x: desiredAbsX, y: desiredY });
            if (distToIdeal < 2.6 && curRelX >= 66 && curRelX <= safeOnsideRelX + 0.6) {
                finisher.targetPos = { x: finisher.pos.x, y: finisher.pos.y };
                return;
            }
            finisher.targetPos = { x: desiredAbsX, y: desiredY };
        };
        const isPrologueVet = (p) => p.id === 'prologue_vet_10' || p.id === 'captain_lin_feng' || LEGACY_CAPTAIN_TOKENS.some(tok => p.name.includes(tok)) || p.name.toLowerCase().includes('meledona');
        const striker = s.players.find(p => p.team === side && !p.redCard && p.id === 'prologue_st_19');
        const veteran = s.players.find(p => p.team === side && !p.redCard && isPrologueVet(p));
        if (this.prologueStage === 1 || this.prologueStage === 3) {
            guideFinisherOffBall(striker, side, this.prologueStage === 1 ? 0.4 : 2.2, 91);
        }
        else if (this.prologueStage === 2 && s.awayScore < 3) {
            const awayAttacker = s.players.find(p => p.team === 'away' && !p.redCard && p.role === 'ST') ??
                s.players.find(p => p.team === 'away' && !p.redCard && ['CAM', 'LW', 'RW'].includes(p.role));
            guideFinisherOffBall(awayAttacker, 'away', s.awayScore === 1 ? 1.1 : 3.0, 88);
        }
        else if ((this.prologueStage === 5 || this.prologueStage === 6) && veteran) {
            const readyCap = this.prologueStage === 5 || s.minute >= 89 ? 88 : 80;
            guideFinisherOffBall(veteran, side, this.prologueStage === 5 ? 0.8 : 2.6, readyCap);
        }
    }
    /**
     * 序章阶段里程碑与动态保底护栏：不冻结物理、不瞬移球，超窗时通过真实抢断/直塞/射门推进节奏
     */
    stepPrologueMilestones() {
        const s = this.state;
        const side = this.userTeamSide ?? 'home';
        const dir = this.getAttackDir(side);
        const sk = this.userEquippedSkills[0];
        const waitingPrologue = this.prologueWaitingForCard !== null || this.prologueWaitingForSub || !!s.activeSkillPrompt;
        if (!waitingPrologue) {
            this.prologueScriptTicks++;
        }
        const striker = s.players.find(p => p.team === side && !p.redCard && p.id === 'prologue_st_19') ??
            s.players.find(p => p.team === side && !p.redCard && ['ST', 'CAM', 'LW', 'RW'].includes(p.role)) ??
            s.players.find(p => p.team === side && !p.redCard && p.role !== 'GK');
        const isPrologueVet = (p) => p.id === 'prologue_vet_10' || p.id === 'captain_lin_feng' || LEGACY_CAPTAIN_TOKENS.some(tok => p.name.includes(tok)) || p.name.toLowerCase().includes('meledona');
        const veteran = s.players.find(p => p.team === side && !p.redCard && isPrologueVet(p)) ??
            striker;
        const driveTeamAttack = (atkTeam, finisher, minTicksForShot, minTicksForSteal) => {
            if (!finisher || s.ball.mode === 'shot' || s.ball.mode === 'pass')
                return;
            const atkDir = this.getAttackDir(atkTeam);
            const holder = s.ball.holderId ? s.players.find(p => p.id === s.ball.holderId) : undefined;
            const isVetLongshot = isPrologueVet(finisher);
            const shootRelX = isVetLongshot ? 68 : 74;
            if (holder && holder.team === atkTeam) {
                const relX = toRelativeX(holder.pos.x, atkDir);
                if (relX >= shootRelX) {
                    this.executeShot(holder, 0.78, true);
                }
                else if (holder.id !== finisher.id) {
                    this.bypassOffsideTicks[atkTeam] = Math.max(this.bypassOffsideTicks[atkTeam], 30);
                    this.executePass(holder, finisher, 'through');
                }
                else {
                    holder.targetPos = {
                        x: toAbsoluteX(Math.min(89, relX + 14), atkDir),
                        y: clamp(holder.pos.y * 0.55 + PITCH.GOAL_Y * 0.45, 22, PITCH.WIDTH - 22),
                    };
                }
            }
            else if (this.prologueScriptTicks >= minTicksForSteal) {
                const presser = s.players
                    .filter(p => p.team === atkTeam && !p.redCard && p.role !== 'GK')
                    .sort((a, b) => dist2D(a.pos, s.ball.pos) - dist2D(b.pos, s.ball.pos))[0] ?? finisher;
                if (holder && holder.team !== atkTeam)
                    holder.stunTicks = 6;
                presser.matchStats.tackles++;
                s.stats[atkTeam].tackles++;
                this.giveBallTo(presser);
                this.pushEvent('tackle', atkTeam, presser.id, presser.name, presser.pos, et('eng.presser_steal', '{name} counter-presses and wins back possession!', { name: presser.name }));
                if (presser.id !== finisher.id && toRelativeX(presser.pos.x, atkDir) < shootRelX) {
                    this.bypassOffsideTicks[atkTeam] = Math.max(this.bypassOffsideTicks[atkTeam], 30);
                    this.executePass(presser, finisher, 'through');
                }
                else if (toRelativeX(presser.pos.x, atkDir) >= shootRelX - 6) {
                    this.executeShot(presser, 0.78, true);
                }
            }
            else if (this.prologueScriptTicks >= minTicksForShot && s.ball.mode === 'loose') {
                this.giveBallTo(finisher);
                if (toRelativeX(finisher.pos.x, atkDir) >= shootRelX - 6) {
                    this.executeShot(finisher, 0.78, true);
                }
            }
        };
        if (this.prologueStage === 0) {
            if (s.minute >= 47 && this.prologueWaitingForCard === null) {
                this.prologueWaitingForCard = 1;
                this.pushEvent('commentary', side, '', '', { x: s.ball.pos.x, y: s.ball.pos.y }, et('eng.pro.sideline_1', '[TOUCHLINE] Advancing down the wing! Play [Stretch Play] to stretch the defense!'), undefined, 'important');
            }
        }
        else if (this.prologueStage === 1) {
            if (s.homeScore >= 1) {
                this.prologuePendingForcedGoal = false;
                this.prologueGuaranteedGoal = false;
                this.prologueStage = 2;
                this.prologueScriptTicks = 0;
            }
            else if (this.prologueScriptTicks > 85) {
                this.prologueGuaranteedGoal = true;
                driveTeamAttack(side, striker, 85, 130);
            }
        }
        else if (this.prologueStage === 2) {
            const awayAttacker = s.players.find(p => p.team === 'away' && !p.redCard && p.role === 'ST') ??
                s.players.find(p => p.team === 'away' && !p.redCard && ['CAM', 'LW', 'RW'].includes(p.role)) ??
                s.players.find(p => p.team === 'away' && !p.redCard && p.role !== 'GK');
            if (s.minute >= 56 && s.awayScore === 1) {
                this.prologueAllowAwayGoal = true;
                driveTeamAttack('away', awayAttacker, 1, 10);
            }
            else if (s.minute >= 65 && s.awayScore === 2) {
                this.prologueAllowAwayGoal = true;
                driveTeamAttack('away', awayAttacker, 1, 10);
            }
            else if (s.awayScore >= 3 && s.minute >= 73 && this.prologueWaitingForCard === null) {
                this.prologueWaitingForCard = 2;
                this.pushEvent('commentary', side, '', '', { x: s.ball.pos.x, y: s.ball.pos.y }, et('eng.pro.sideline_2', '[1-3 BRINK] Do or die! Play [Wing Surge] and throw everything forward!'), undefined, 'important');
            }
        }
        else if (this.prologueStage === 3) {
            if (s.homeScore >= 2) {
                this.prologuePendingForcedGoal = false;
                this.prologueGuaranteedGoal = false;
                this.prologueStage = 4;
                this.prologueScriptTicks = 0;
            }
            else if (this.prologueScriptTicks > 85) {
                this.prologueGuaranteedGoal = true;
                driveTeamAttack(side, striker, 85, 130);
            }
        }
        else if (this.prologueStage === 4) {
            if (s.minute >= 80 && s.homeSubs.some(sub => sub.id === 'prologue_vet_10')) {
                if (!this.prologueWaitingForSub) {
                    this.prologueWaitingForSub = true;
                    this.pushEvent('commentary', side, '', '', { x: PITCH.HALF_X, y: PITCH.HALF_Y }, et('eng.pro.cramp_alert', '[80\' CRAMP!] #19 {chen} is cramping! Open [Subs / Tactics] top-right and bring on #10 {captain}!', { chen: et('md.pro_chen_name', 'Chen Xiaoyu'), captain: et('prologue.captain_name', 'Meledona') }), undefined, 'important');
                }
            }
        }
        else if (this.prologueStage === 5 && s.homeScore < 3) {
            if (this.prologueScriptTicks > 80 || s.minute >= 85) {
                this.prologueGuaranteedGoal = true;
                driveTeamAttack(side, veteran, 80, 120);
            }
        }
        else if (this.prologueStage === 6 && s.homeScore === 3 && sk && !s.activeSkillPrompt) {
            if (!this.prologueSkillTriggered && (s.skillUses?.[sk.id] ?? 0) < sk.maxPerMatch) {
                const vetInAttack = veteran && toRelativeX(veteran.pos.x, dir) >= 62;
                const homeHasPossession = s.ball.lastTouchTeam === side || (s.ball.holderId && s.players.find(p => p.id === s.ball.holderId)?.team === side);
                if ((s.minute >= 89 && homeHasPossession && vetInAttack) || s.minute >= 90) {
                    if (veteran && !veteran.hasBall && s.ball.mode !== 'shot') {
                        const holder = s.ball.holderId ? s.players.find(p => p.id === s.ball.holderId) : undefined;
                        if (holder && holder.team === side && holder.id !== veteran.id) {
                            this.bypassOffsideTicks[side] = Math.max(this.bypassOffsideTicks[side], 30);
                            this.executePass(holder, veteran, 'through');
                        }
                    }
                    s.activeSkillPrompt = {
                        skillId: sk.id,
                        name: sk.name,
                        situationLabel: et('eng.pro.sit_win', '{minute}\' 3-3 Final Attack · Title Winner', { minute: s.minute }),
                        powerLabel: et('eng.pro.pow_win', 'Last Dance · 4-3 Title Comeback'),
                        expiresTick: s.tick + 9999,
                        isCardBoosted: true,
                        effectiveRank: 3,
                        instantLabel: sk.instantLabel,
                        vfxTheme: 'ult',
                    };
                }
            }
            else if (this.prologueSkillTriggered && this.prologueScriptTicks > 40) {
                this.prologueGuaranteedGoal = true;
                driveTeamAttack(side, veteran, 40, 60);
            }
        }
    }
    /**
     * 单步推进 1 个 tick (0.1s 物理时间)
     */
    step() {
        const s = this.state;
        if (s.phase === 'full_time')
            return s;
        if (s.phase === 'half_time') {
            this.startSecondHalf();
            return s;
        }
        // 物理 tick 永远推进，保证传跑、物理与动画永不卡死
        s.tick++;
        if (this.prologueScriptedMode) {
            const waitingPrologue = this.prologueWaitingForCard !== null || this.prologueWaitingForSub || !!s.activeSkillPrompt;
            const capMin = this.prologueWaitingForCard === 1 ? 49 :
                this.prologueStage === 1 ? 51 :
                    this.prologueStage === 2 && s.awayScore < 3 ? 72 :
                        this.prologueWaitingForCard === 2 ? 75 :
                            this.prologueStage === 3 ? 79 :
                                this.prologueWaitingForSub ? 82 :
                                    this.prologueStage === 5 ? 87 :
                                        this.prologueStage === 6 ? 91 : 95;
            if (!waitingPrologue && this.prologueClockTicks < capMin * SIM_CONFIG.TICKS_PER_MINUTE) {
                this.prologueClockTicks++;
            }
            s.minute = Math.min(95, Math.floor(this.prologueClockTicks / SIM_CONFIG.TICKS_PER_MINUTE));
        }
        else {
            s.minute = Math.min(95, Math.floor(s.tick / SIM_CONFIG.TICKS_PER_MINUTE));
        }
        for (const side of ['home', 'away']) {
            while (this.aiSegmentCards[side].length > 0 && this.aiSegmentCards[side][0].minute <= s.minute) {
                const next = this.aiSegmentCards[side].shift();
                this.applyCommandCard(side, next.effect);
            }
        }
        if (this.setPieceBoostTicks > 0)
            this.setPieceBoostTicks--;
        if (this.gkCounterBoostTicks.home > 0)
            this.gkCounterBoostTicks.home--;
        if (this.gkCounterBoostTicks.away > 0)
            this.gkCounterBoostTicks.away--;
        if (this.wingSwitchBoostTicks.home > 0)
            this.wingSwitchBoostTicks.home--;
        if (this.wingSwitchBoostTicks.away > 0)
            this.wingSwitchBoostTicks.away--;
        if (this.bypassOffsideTicks.home > 0)
            this.bypassOffsideTicks.home--;
        if (this.bypassOffsideTicks.away > 0)
            this.bypassOffsideTicks.away--;
        if (this.guaranteeShotOnTargetTicks.home > 0)
            this.guaranteeShotOnTargetTicks.home--;
        if (this.guaranteeShotOnTargetTicks.away > 0)
            this.guaranteeShotOnTargetTicks.away--;
        if (this.oppTempoDrainTicks.home > 0)
            this.oppTempoDrainTicks.home--;
        if (this.oppTempoDrainTicks.away > 0)
            this.oppTempoDrainTicks.away--;
        // 每分钟体能消耗、闷战解说检测与指挥卡过期回收
        if (s.tick % SIM_CONFIG.TICKS_PER_MINUTE === 0) {
            this.drainFitness();
            this.expireCommandBuffs();
            if (!this.prologueScriptedMode && s.minute >= 58) {
                this.updateAiAutoSubstitutions();
            }
            const lull = this.commentary.checkLull(s.minute);
            if (lull) {
                this.pushEvent('commentary', 'home', '', '', { x: PITCH.HALF_X, y: PITCH.HALF_Y }, lull.text, undefined, lull.level, lull.narrativeTag);
            }
        }
        // 阶段转换检查
        const firstHalfEnd = 45 * SIM_CONFIG.TICKS_PER_MINUTE + this.stoppageTicksFirst;
        const secondHalfEnd = firstHalfEnd + 45 * SIM_CONFIG.TICKS_PER_MINUTE + this.stoppageTicksSecond;
        if (s.phase === 'first_half' && s.tick >= firstHalfEnd) {
            s.phase = 'half_time';
            const hc = this.commentary.formatHalftime(s.minute, s.homeScore, s.awayScore);
            this.pushEvent('halftime', 'home', '', et('eng.role.home_fb', 'Home'), { x: PITCH.HALF_X, y: PITCH.HALF_Y }, hc.text, undefined, hc.level);
            return s;
        }
        if (this.prologueScriptedMode) {
            if (s.phase === 'second_half' &&
                this.prologueStage >= 7 &&
                this.prologueClockTicks >= 92 * SIM_CONFIG.TICKS_PER_MINUTE &&
                this.prologueScriptTicks >= 20) {
                s.phase = 'full_time';
                this.finalizeStats();
                const fc = this.commentary.formatFulltime(s.minute, s.homeScore, s.awayScore);
                this.pushEvent('fulltime', 'home', '', et('eng.role.home_fb', 'Home'), { x: PITCH.HALF_X, y: PITCH.HALF_Y }, fc.text, undefined, fc.level);
                return s;
            }
        }
        else if (s.phase === 'second_half' && s.tick >= secondHalfEnd) {
            s.phase = 'full_time';
            this.finalizeStats();
            const fc = this.commentary.formatFulltime(s.minute, s.homeScore, s.awayScore);
            this.pushEvent('fulltime', 'home', '', et('eng.role.home_fb', 'Home'), { x: PITCH.HALF_X, y: PITCH.HALF_Y }, fc.text, undefined, fc.level);
            return s;
        }
        // 1. 更新无球跑位与防守逼抢目标（死球摆位倒计时期间保持静待开球站位）
        if (s.ball.mode !== 'dead') {
            updateOffBallTargets(s.players, s.ball, s.homeAttackDir, s.homeStyle, s.awayStyle, s.homeFormation, s.awayFormation, this.getEffectiveMods('home'), this.getEffectiveMods('away'));
        }
        if (this.prologueScriptedMode) {
            this.applyPrologueSoftGuidance();
        }
        // 2. 处理球状态机
        if (s.ball.mode === 'dead') {
            this.handleDeadBall();
        }
        else if (s.ball.mode === 'held') {
            this.handleHeldBall();
        }
        else if (s.ball.mode === 'pass') {
            stepBallPhysics(s.ball);
            this.handlePassFlight();
        }
        else if (s.ball.mode === 'shot') {
            stepBallPhysics(s.ball);
            this.handleShotFlight();
        }
        else if (s.ball.mode === 'loose') {
            stepBallPhysics(s.ball);
            this.handleLooseBall();
        }
        // 3. 推进球员运动学
        stepPlayersPhysics(s.players, s.ball);
        // 4. 累计控球时间
        const possTeam = this.getPossessionTeam();
        if (possTeam) {
            s.stats[possTeam].possessionTicks++;
        }
        // 5. 主动技能触发器、结果定格与替补 15 分钟影响追踪
        if (s.activeSkillPrompt && s.tick >= s.activeSkillPrompt.expiresTick) {
            s.activeSkillPrompt = null;
        }
        if (s.skillResolution && s.tick >= s.skillResolution.expiresTick) {
            s.skillResolution = null;
        }
        if (this.pendingSkillResolution && s.tick >= this.pendingSkillResolution.expiresTick) {
            const pr = this.pendingSkillResolution;
            this.pendingSkillResolution = null;
            const curSt = s.stats[pr.team];
            const dGoals = curSt.goals - pr.startGoals;
            const dShots = curSt.shots - pr.startShots;
            const dXG = Math.max(0, curSt.xG - pr.startXG);
            const dTackles = curSt.tackles - pr.startTackles;
            const isPos = dGoals > 0 || dShots > 0 || dTackles > 0 || dXG >= 0.08;
            const outcomeText = dGoals > 0 ? et('eng.skill_res_goal', 'CLINICAL GOAL! Changed the scoreline (+{goals} G · +{xg} xG)', { goals: dGoals, xg: dXG.toFixed(2) }) :
                dShots > 0 ? et('eng.skill_res_shot', 'Created {shots} dangerous shot(s) (+{xg} xG)', { shots: dShots, xg: dXG.toFixed(2) }) :
                    dTackles > 0 ? et('eng.skill_res_tackle', 'Won {tackles} crucial tackle(s) to regain possession', { tackles: dTackles }) :
                        et('eng.skill_res_default', 'Team surge forward ({summary})', { summary: pr.instantSummary });
            s.skillResolution = {
                skillName: pr.skillName,
                outcomeText,
                isPositive: isPos,
                expiresTick: s.tick + 22,
            };
            this.pushCoachReward({
                bannerText: et('eng.skill_res_banner', '⚡ [{name}] Result: {outcome}', { name: pr.skillName, outcome: outcomeText }),
                tone: dGoals > 0 ? '#4ADE80' : '#FACC15',
            });
        }
        for (const tr of this.subTrackers) {
            if (tr.reported)
                continue;
            const pl = s.players.find(p => p.id === tr.playerId);
            if (!pl)
                continue;
            const elapsed = s.minute - tr.startMin;
            const ms = pl.matchStats;
            const hasGoalContrib = ms.goals > tr.startGoals || ms.assists > tr.startAssists;
            if (hasGoalContrib || elapsed >= 15) {
                tr.reported = true;
                const actParts = [];
                if (ms.goals > 0)
                    actParts.push(et('eng.sub_stat_goals', '{n}G', { n: ms.goals }));
                if (ms.assists > 0)
                    actParts.push(et('eng.sub_stat_assists', '{n}A', { n: ms.assists }));
                if (ms.shots > 0)
                    actParts.push(et('eng.sub_stat_shots', '{n} SH', { n: ms.shots }));
                if (ms.tackles + ms.interceptions > 0)
                    actParts.push(et('eng.sub_stat_def', '{n} DEF', { n: ms.tackles + ms.interceptions }));
                const summary = actParts.length > 0
                    ? et('eng.sub_impact_yes', 'Sub impact: {name} ({mins}m on) — {parts}!', { name: tr.name, mins: Math.max(1, elapsed), parts: actParts.join(' · ') })
                    : et('eng.sub_impact_no', 'Sub watch: {name} ({mins}m on) — tightly marked so far', { name: tr.name, mins: Math.max(1, elapsed) });
                this.pushCoachReward({ bannerText: summary, tone: actParts.length > 0 ? '#38BDF8' : '#94A3B8' });
                this.pushEvent('commentary', pl.team, pl.id, pl.name, pl.pos, summary, undefined, actParts.length > 0 ? 'important' : 'normal');
            }
        }
        if (this.prologueScriptedMode && this.userTeamSide) {
            this.stepPrologueMilestones();
        }
        if (!this.prologueScriptedMode && !s.activeSkillPrompt && this.userTeamSide && this.userEquippedSkills.length > 0 && s.tick % 2 === 0) {
            this.evaluateActiveSkillTriggers(this.userTeamSide);
        }
        return s;
    }
    evaluateActiveSkillTriggers(team) {
        const s = this.state;
        const b = s.ball;
        if (b.mode === 'dead')
            return;
        if (s.minute < 3)
            return;
        if (s.minute - this.lastSkillPromptMinute < 4)
            return;
        if (s.minute < (this.teamSkillGcdMinute[team] ?? 0))
            return;
        const nonSkillBuffs = s.activeBuffs.filter(bf => bf.team === team && !bf.effect.id.startsWith('sk_'));
        const hasAnyCardBuff = nonSkillBuffs.length > 0;
        const dir = this.getAttackDir(team);
        const relX = toRelativeX(b.pos.x, dir);
        const oppRelX = 105 - relX;
        const teamHasBall = b.lastTouchTeam === team;
        const totalMaxUses = this.userEquippedSkills.reduce((acc, item) => acc + item.maxPerMatch, 0);
        if (s.minute < 46 && this.firstHalfSkillTriggers >= Math.max(2, Math.floor(totalMaxUses * 0.5))) {
            return;
        }
        for (const sk of this.userEquippedSkills) {
            const uses = (s.skillUses?.[sk.id] ?? 0);
            if (uses >= sk.maxPerMatch)
                continue;
            if (s.minute < 46 && sk.maxPerMatch >= 2 && uses >= Math.ceil(sk.maxPerMatch / 2))
                continue;
            const cdEnd = (s.skillCooldowns?.[sk.id] ?? 0);
            if (s.minute < cdEnd)
                continue;
            const elementMatch = !!sk.linkedElement && nonSkillBuffs.some(bf => bf.effect.element === sk.linkedElement);
            const archetypeMatch = !!sk.linkedElement && s.deckArchetypeGene?.[team] === sk.linkedElement;
            const synergyBuff = nonSkillBuffs.find(bf => {
                const syn = bf.effect.skillSynergy;
                if (!syn)
                    return false;
                return syn.targetSkillTags.includes('all') || syn.targetSkillTags.includes(sk.situation);
            });
            const effModsForSkill = this.getEffectiveMods(team);
            const rankBoost = (synergyBuff?.effect.skillSynergy?.rankBoost ?? 0) + (effModsForSkill.skillTempRankBonus ?? 0);
            const promptBonus = synergyBuff?.effect.skillSynergy?.promptBonusRate ?? 0;
            const effRank = Math.min(3, (sk.effectiveRank ?? 1) + rankBoost);
            const thresholdDrop = (hasAnyCardBuff ? 20 : 0) +
                (effRank >= 3 ? 10 : 0) +
                (archetypeMatch ? 10 : 0) +
                Math.round(promptBonus * 25);
            if (this.userFamAvg < Math.max(10, sk.minFamiliarity - thresholdDrop))
                continue;
            if (this.userChemAvg < Math.max(10, sk.minChemistry - thresholdDrop))
                continue;
            const isLeadingNow = team === 'home' ? s.homeScore > s.awayScore : s.awayScore > s.homeScore;
            const lastConceded = s.lastConcededMin?.[team] ?? -99;
            const curHolder = b.holderId ? s.players.find(p => p.id === b.holderId) : undefined;
            const hasForwardRunner = !!curHolder && curHolder.role !== 'GK' && s.players.some(p => p.team === team && !p.redCard && p.role !== 'GK' && p.id !== curHolder.id &&
                toRelativeX(p.pos.x, dir) - toRelativeX(curHolder.pos.x, dir) >= 8);
            let matched = false;
            switch (sk.situation) {
                case 'opponent_through_ball':
                    matched = !teamHasBall && ((b.mode === 'pass' && (b.passType === 'through' || b.passType === 'long')) || (oppRelX >= 62 && b.mode === 'held'));
                    break;
                case 'box_danger':
                    matched = !teamHasBall && oppRelX > 72;
                    break;
                case 'attacking_final_third':
                    matched = teamHasBall && relX > 62 && b.mode !== 'shot';
                    break;
                case 'wing_overload':
                    matched = teamHasBall && relX >= 45 && b.mode !== 'shot' && (b.pos.y < 18 || b.pos.y > 50);
                    break;
                case 'counter_opportunity':
                    matched = teamHasBall && relX < 56 && b.mode === 'held' &&
                        (sk.instantAction === 'gk_long_launch' || hasForwardRunner);
                    break;
                case 'midfield_press':
                    matched = !teamHasBall && oppRelX >= 32 && oppRelX <= 76;
                    break;
                case 'trailing_late':
                    matched = s.minute >= 68 && (this.isTrailing(team) || s.homeScore === s.awayScore);
                    break;
                case 'any_possession':
                    matched = teamHasBall && b.mode === 'held' && s.minute >= 48 && (this.isTrailing(team) || s.homeScore === s.awayScore || relX >= 60);
                    break;
                case 'set_piece_moment':
                    matched = teamHasBall && b.mode !== 'shot' && relX > 68 && (b.passType === 'cross' || s.stats[team].corners > 0);
                    break;
                case 'leading_late':
                    matched = s.minute >= 70 && isLeadingNow;
                    break;
                case 'just_conceded':
                    matched = lastConceded >= 0 && s.minute - lastConceded <= 4;
                    break;
                case 'high_possession':
                    matched = teamHasBall && b.mode !== 'shot' && (this.v6PassStreak[team] >= 4 || (s.aspectStacks?.passSeq ?? 0) >= 4);
                    break;
            }
            if (matched) {
                this.lastSkillPromptMinute = s.minute;
                const boostTag = elementMatch ? et('eng.boost_elem', ' (Element +35%)') : hasAnyCardBuff ? et('eng.boost_card', ' (Card Sync +20%)') : '';
                s.activeSkillPrompt = {
                    skillId: sk.id,
                    name: sk.name,
                    situationLabel: sk.situationLabel,
                    powerLabel: `${sk.powerLabel}${boostTag}`,
                    expiresTick: s.tick + 32,
                    isCardBoosted: hasAnyCardBuff || elementMatch,
                    effectiveRank: effRank,
                    instantLabel: sk.instantLabel,
                    mutationChoice: sk.mutationChoice,
                    mutationLabel: sk.mutationLabel,
                    vfxTheme: sk.vfxTheme ?? 'ult',
                };
                break;
            }
        }
    }
    launchSkillPass(passer, target, destPos, passType, speedBoost = 1.08, patternTag) {
        this.clearHolder();
        passer.matchStats.passes++;
        this.state.stats[passer.team].passes++;
        this.lastPassTimestamp = this.state.tick;
        if (patternTag) {
            this.lastPassPattern[passer.team] = patternTag;
        }
        const clampedDest = {
            x: clamp(destPos.x, 4, PITCH.LENGTH - 4),
            y: clamp(destPos.y, 5, PITCH.WIDTH - 5),
        };
        const dir = this.getAttackDir(passer.team);
        const dxForward = toRelativeX(clampedDest.x, dir) - toRelativeX(passer.pos.x, dir);
        if (dxForward >= 10) {
            this.backPassStreak[passer.team] = 0;
        }
        else if (toRelativeX(passer.pos.x, dir) < 52 && dxForward < 6) {
            this.backPassStreak[passer.team]++;
        }
        this.state.ball.backPassStreak = this.backPassStreak[passer.team];
        target.stunTicks = 0;
        target.targetPos = { ...clampedDest };
        launchPassBall(this.state.ball, passer.pos, clampedDest, passer, target, passType, {
            speedBoost: Math.max(speedBoost, 1.15),
            accuracyMul: 0.2,
            skillProtectedPass: true,
        });
    }
    pickSkillPassTarget(team, passer, mode) {
        const s = this.state;
        const dir = this.getAttackDir(team);
        const passerRelX = toRelativeX(passer.pos.x, dir);
        const oppGk = s.players.find(p => p.team !== team && p.role === 'GK' && !p.redCard);
        const candidates = s.players.filter(p => p.team === team && !p.redCard && p.role !== 'GK' && p.id !== passer.id);
        let best = null;
        for (const m of candidates) {
            const d = dist2D(passer.pos, m.pos);
            const mRelX = toRelativeX(m.pos.x, dir);
            if (mode === 'safe') {
                if (d < 5 || mRelX < 36 || mRelX > 72)
                    continue;
                const comp = evaluatePassCompletion(passer, m, s.players, false);
                const minOpp = s.players
                    .filter(op => op.team !== team && !op.redCard)
                    .reduce((mn, op) => Math.min(mn, dist2D(op.pos, m.pos)), 99);
                if (comp < 0.55 || minOpp < 4.0)
                    continue;
                const score = comp + (mRelX - passerRelX) / 105 * 0.4 + Math.min(minOpp, 10) * 0.04;
                if (!best || score > best.score) {
                    best = { target: m, destPos: { x: m.pos.x, y: m.pos.y }, score };
                }
                continue;
            }
            if (d < 6 || mRelX < passerRelX - 2)
                continue;
            const isLofted = mode === 'counter';
            const comp = evaluatePassCompletion(passer, m, s.players, isLofted);
            const leadOffset = mode === 'counter' ? 4.5 : 3.5;
            const maxAttackX = dir === 1 ? toAbsoluteX(93, 1) : toAbsoluteX(93, -1);
            const rawLeadX = dir === 1
                ? Math.min(m.pos.x + leadOffset, maxAttackX)
                : Math.max(m.pos.x - leadOffset, maxAttackX);
            const leadPos = {
                x: clamp(rawLeadX, 5, PITCH.LENGTH - 5),
                y: clamp(m.pos.y, 5, PITCH.WIDTH - 5),
            };
            const oppNearLead = s.players.some(op => op.team !== team && !op.redCard && dist2D(op.pos, leadPos) < 3.8);
            const destPos = oppNearLead
                ? { x: clamp(m.pos.x, 5, PITCH.LENGTH - 5), y: clamp(m.pos.y, 5, PITCH.WIDTH - 5) }
                : leadPos;
            if (oppGk && dist2D(destPos, oppGk.pos) < 6.5)
                continue;
            const minOppToDest = s.players
                .filter(op => op.team !== team && !op.redCard)
                .reduce((mn, op) => Math.min(mn, dist2D(op.pos, destPos)), 99);
            if (comp < 0.42 && minOppToDest < 3.5)
                continue;
            const roleBonus = m.role === 'ST' || m.role === 'LW' || m.role === 'RW' || m.role === 'CAM' ? 0.25 : 0;
            const score = comp * 1.4 + (mRelX / 105) * 0.8 + (minOppToDest >= 4.0 ? 0.35 : 0) + roleBonus;
            if (!best || score > best.score) {
                best = { target: m, destPos, score };
            }
        }
        return best;
    }
    executeInstantSkillAction(team, sk, mul) {
        const s = this.state;
        const b = s.ball;
        const dir = this.getAttackDir(team);
        const goalX = dir === 1 ? PITCH.LENGTH : 0;
        const friendly = s.players.filter(p => p.team === team && !p.redCard);
        const holder = b.holderId ? s.players.find(p => p.id === b.holderId) : undefined;
        const action = sk.instantAction ?? 'force_through_ball';
        switch (action) {
            case 'clear_danger': {
                if (holder && holder.team !== team)
                    holder.stunTicks = 10;
                const defender = friendly
                    .filter(p => p.role !== 'GK')
                    .sort((a, c) => dist2D(a.pos, b.pos) - dist2D(c.pos, b.pos))[0];
                if (defender) {
                    this.giveBallTo(defender);
                    defender.matchStats.interceptions++;
                    s.stats[team].interceptions++;
                    const safePick = this.pickSkillPassTarget(team, defender, 'safe');
                    if (safePick) {
                        this.launchSkillPass(defender, safePick.target, safePick.destPos, 'short', 1.10, 'short_combo');
                    }
                    else {
                        for (const op of s.players) {
                            if (op.team !== team && !op.redCard && dist2D(op.pos, defender.pos) < 6.0) {
                                op.stunTicks = Math.max(op.stunTicks, 10);
                            }
                        }
                    }
                }
                this.applyCommandCard(team, {
                    id: `v6_mini_clear_${s.tick}`,
                    name: et('eng.sk.clear_name', 'Defensive Clearance'),
                    durationMinutes: 4,
                    defendingDelta: 6,
                    composureDelta: 6,
                });
                if (this.hasUserAspect('clear_counter_stack') && s.aspectStacks) {
                    s.aspectStacks.counterCharges = Math.min(this.getCounterCap(), s.aspectStacks.counterCharges + 1);
                }
                return et('eng.sk.clear_sum', 'Clean tackle & clearance to steady the backline!');
            }
            case 'instant_counter_pass': {
                const passer = (holder && holder.team === team ? holder : undefined) ??
                    friendly.filter(p => p.role !== 'GK').sort((a, c) => dist2D(a.pos, b.pos) - dist2D(c.pos, b.pos))[0];
                this.bypassOffsideTicks[team] = Math.max(this.bypassOffsideTicks[team], 55);
                this.applyCommandCard(team, {
                    id: `v6_mini_cnt_${s.tick}`,
                    name: et('eng.sk.counter_name', 'Instant Counter Surge'),
                    durationMinutes: 5,
                    paceDelta: 10,
                    passingDelta: 8,
                    tacticalMod: { tempoMul: 1.15, throughPassBias: 0.08 },
                });
                if (passer) {
                    const picked = this.pickSkillPassTarget(team, passer, 'counter');
                    if (picked) {
                        if (b.mode !== 'held' || holder?.team !== team) {
                            this.giveBallTo(passer);
                        }
                        const speedBoost = this.hasUserAspect('counter_pass_speed') ? 1.18 : 1.10;
                        this.launchSkillPass(passer, picked.target, picked.destPos, 'long', speedBoost, 'through_ball');
                        return et('eng.sk.counter_pass', 'Lightning long pass releasing {target}!', { target: picked.target.name });
                    }
                }
                return et('eng.sk.counter_sum', 'Team launches an instant high-speed counter!');
            }
            case 'force_through_ball': {
                const passer = (holder && holder.team === team ? holder : undefined) ??
                    friendly.filter(p => p.role !== 'GK').sort((a, c) => dist2D(a.pos, b.pos) - dist2D(c.pos, b.pos))[0];
                this.bypassOffsideTicks[team] = Math.max(this.bypassOffsideTicks[team], 55);
                this.guaranteeShotOnTargetTicks[team] = Math.max(this.guaranteeShotOnTargetTicks[team], 55);
                this.applyCommandCard(team, {
                    id: `v6_mini_thr_${s.tick}`,
                    name: et('eng.sk.through_name', 'Through-Ball Vision'),
                    durationMinutes: 5,
                    passingDelta: 10,
                    composureDelta: 6,
                    tacticalMod: { throughPassBias: 0.10, tempoMul: 1.12 },
                });
                if (passer && holder?.team === team) {
                    const picked = this.pickSkillPassTarget(team, passer, 'through');
                    if (picked) {
                        this.launchSkillPass(passer, picked.target, picked.destPos, 'through', 1.10, 'through_ball');
                        return et('eng.sk.through_pass', 'Razor through-ball slicing open the defense for {target}!', { target: picked.target.name });
                    }
                }
                return et('eng.sk.through_sum', 'Central passing lanes unlocked — lethal through balls!');
            }
            case 'force_shot_on_target': {
                const effRank = sk.effectiveRank ?? 1;
                this.guaranteeShotOnTargetTicks[team] = Math.max(this.guaranteeShotOnTargetTicks[team], 90);
                const carrier = holder && holder.team === team ? holder : undefined;
                if (carrier && carrier.role !== 'GK') {
                    const dist = dist2D(carrier.pos, { x: goalX, y: PITCH.GOAL_Y });
                    if (dist <= 27) {
                        const rawXg = clamp((0.22 - dist * 0.004 + effRank * 0.022) * mul, 0.13, 0.58);
                        this.executeShot(carrier, rawXg, true);
                        return et('eng.sk.shot_now', '{name} lines up a top-corner rocket!', { name: carrier.name });
                    }
                }
                this.applyCommandCard(team, {
                    id: `v6_mini_shot_${s.tick}`,
                    name: et('eng.sk.shot_name', 'Shot Calibration'),
                    durationMinutes: 4,
                    shootingDelta: 8,
                    paceDelta: 6,
                });
                return et('eng.sk.shot_sum', 'Box locked in! Next shot guaranteed on target with extra power!');
            }
            case 'win_foul_setpiece': {
                const carrier = (holder && holder.team === team ? holder : undefined) ??
                    friendly.filter(p => p.role !== 'GK').sort((a, c) => toRelativeX(c.pos.x, dir) - toRelativeX(a.pos.x, dir))[0];
                this.guaranteeShotOnTargetTicks[team] = Math.max(this.guaranteeShotOnTargetTicks[team], 65);
                if (carrier) {
                    const carrierRelX = toRelativeX(carrier.pos.x, dir);
                    this.setPieceBoostTeam = team;
                    this.setPieceBoostTicks = 150;
                    if (holder?.id === carrier.id && carrierRelX >= 90 && Math.abs(carrier.pos.y - PITCH.GOAL_Y) <= 12) {
                        for (const op of s.players) {
                            if (op.team !== team && !op.redCard && dist2D(op.pos, carrier.pos) < 5.0) {
                                op.stunTicks = Math.max(op.stunTicks, 10);
                            }
                        }
                        return et('eng.sk.break_sum', 'Muscles past the marker at the edge of the box for a clear look!');
                    }
                    const fkRelX = clamp(Math.max(carrierRelX, 74), 74, 86);
                    const fkX = toAbsoluteX(fkRelX, dir);
                    this.setDeadBall(team, 'freekick', { x: fkX, y: clamp(carrier.pos.y, 6, PITCH.WIDTH - 6) }, 4);
                    return et('eng.sk.foul_won', '{name} wins a dangerous free kick in the final third!', { name: carrier.name });
                }
                return et('eng.sk.foul_sum', 'Heavy pressure draws a dangerous set piece!');
            }
            case 'GK_save_boost': {
                const gk = friendly.find(p => p.role === 'GK');
                if (b.mode === 'shot' && b.lastTouchTeam !== team && gk) {
                    gk.matchStats.saves++;
                    if (gk.matchStats.saves >= 3) {
                        this.tryRevealHiddenTrait(gk, TRAIT_ID.BRICK_WALL_GK);
                    }
                    s.stats[team].saves++;
                    this.giveBallTo(gk);
                    this.pushEvent('save', team, gk.id, gk.name, gk.pos, et('eng.sk.gk_hero_ev', '[SUPER SAVE] {name} pulls off an unbelievable flying stop!', { name: gk.name }), undefined, 'important');
                    return et('eng.sk.gk_hero_sum', '{name} denies a certain goal with cat-like reflexes!', { name: gk.name });
                }
                this.applyCommandCard(team, {
                    id: `v6_mini_gk_${s.tick}`,
                    name: et('eng.sk.gk_wall_name', 'Goal-Line Fortress'),
                    durationMinutes: 6,
                    goalkeepingDelta: 12,
                    defendingDelta: 6,
                    tacticalMod: { oppShotXgPenalty: 0.14 },
                });
                return et('eng.sk.gk_wall_sum', 'Fortress active: 6m massive GK save & defensive block boost!');
            }
            case 'force_cross_header': {
                const crosser = (holder && holder.team === team ? holder : undefined) ??
                    friendly.filter(p => p.role !== 'GK').sort((a, c) => Math.abs(c.pos.y - PITCH.HALF_Y) - Math.abs(a.pos.y - PITCH.HALF_Y))[0];
                const striker = friendly
                    .filter(p => p.role !== 'GK' && p.id !== crosser?.id)
                    .sort((a, c) => (toRelativeX(c.pos.x, dir) + c.attributes.strength * 0.4) - (toRelativeX(a.pos.x, dir) + a.attributes.strength * 0.4))[0];
                this.guaranteeShotOnTargetTicks[team] = Math.max(this.guaranteeShotOnTargetTicks[team], 65);
                this.applyCommandCard(team, {
                    id: `v6_mini_cross_${s.tick}`,
                    name: et('eng.sk.wing_name', 'Flank Cross & Crash'),
                    durationMinutes: 5,
                    shootingDelta: 8,
                    paceDelta: 6,
                    tacticalMod: { crossBias: 0.14, boxCrashBonus: 1 },
                });
                if (crosser &&
                    striker &&
                    holder?.team === team &&
                    toRelativeX(crosser.pos.x, dir) >= 54 &&
                    toRelativeX(striker.pos.x, dir) >= 66) {
                    this.launchSkillPass(crosser, striker, striker.pos, 'cross', 1.12, 'byline_cross');
                    return et('eng.sk.wing_cross', '{crosser} whips in a pinpoint cross toward {striker}!', { crosser: crosser.name, striker: striker.name });
                }
                return et('eng.sk.wing_sum', 'Wing crossing & twin box-crash movement activated!');
            }
            case 'tactical_foul_stop': {
                if (holder && holder.team === team) {
                    for (const op of s.players) {
                        if (op.team !== team && !op.redCard && dist2D(op.pos, holder.pos) < 5.0) {
                            op.stunTicks = Math.max(op.stunTicks, 10);
                        }
                    }
                    this.applyCommandCard(team, {
                        id: `v6_mini_foul_hold_${s.tick}`,
                        name: et('eng.sk.def_hold_name', 'Defensive Shape Reset'),
                        durationMinutes: 4,
                        defendingDelta: 8,
                        composureDelta: 6,
                    });
                    return et('eng.sk.def_hold_sum', 'Possession steadied and defensive lines locked in!');
                }
                const oppTeam = team === 'home' ? 'away' : 'home';
                const nonGk = friendly.filter(p => p.role !== 'GK').sort((a, c) => dist2D(a.pos, b.pos) - dist2D(c.pos, b.pos));
                const tackler = nonGk.find(p => p.yellowCards === 0) ?? nonGk[0];
                if (holder && holder.team !== team)
                    holder.stunTicks = 10;
                const safeX = dir === 1 ? Math.max(24, b.pos.x) : Math.min(PITCH.LENGTH - 24, b.pos.x);
                this.setDeadBall(oppTeam, 'freekick', { x: safeX, y: b.pos.y }, 6);
                const shieldProtected = sk.mutationTag === 'grant_shield_stack' || sk.secondaryMutationTag === 'grant_shield_stack';
                if (tackler && !shieldProtected && tackler.yellowCards === 0 && Math.random() < 0.18) {
                    tackler.yellowCards++;
                    s.stats[team].yellowCards++;
                    this.pushEvent('yellow_card', team, tackler.id, tackler.name, tackler.pos, et('eng.sk.tac_foul_ev', '{name} takes a tactical yellow to stop the counter', { name: tackler.name }), undefined, 'normal');
                }
                return et('eng.sk.tac_foul_sum', '{name} commits a smart tactical foul to halt the break!', { name: tackler?.name ?? et('eng.role.dm_fb', 'Midfielder') });
            }
            case 'gk_long_launch': {
                const gk = friendly.find(p => p.role === 'GK');
                this.gkCounterBoostTicks[team] = 75;
                this.bypassOffsideTicks[team] = Math.max(this.bypassOffsideTicks[team], 55);
                this.applyCommandCard(team, {
                    id: `v6_mini_gkl_${s.tick}`,
                    name: et('eng.sk.gk_launch_name', 'GK Counter Launch'),
                    durationMinutes: 5,
                    paceDelta: 10,
                    shootingDelta: 6,
                    tacticalMod: { tempoMul: 1.15 },
                });
                if (gk && (holder?.id === gk.id || !holder || holder.team !== team)) {
                    const picked = this.pickSkillPassTarget(team, gk, 'counter');
                    if (picked) {
                        this.giveBallTo(gk);
                        this.launchSkillPass(gk, picked.target, picked.destPos, 'long', 1.15, 'through_ball');
                        return et('eng.sk.gk_launch_pass', '{gk} fires a guided long ball straight to {target}!', { gk: gk.name, target: picked.target.name });
                    }
                }
                return et('eng.sk.gk_launch_sum', 'Keeper sparks an immediate full-team counter!');
            }
            case 'tempo_burst_intercept':
            default: {
                if (holder && holder.team === team) {
                    for (const op of s.players) {
                        if (op.team !== team && !op.redCard && dist2D(op.pos, holder.pos) < 5.0) {
                            op.stunTicks = Math.max(op.stunTicks, 10);
                        }
                    }
                    this.applyCommandCard(team, {
                        id: `v6_mini_tempo_hold_${s.tick}`,
                        name: et('eng.sk.tempo_name', 'Tempo Surge'),
                        durationMinutes: 4,
                        paceDelta: 8,
                        passingDelta: 6,
                        tacticalMod: { tempoMul: 1.12 },
                    });
                    return et('eng.sk.tempo_hold', '{name} shields off the press and accelerates the attack!', { name: holder.name });
                }
                if (holder && holder.team !== team)
                    holder.stunTicks = 12;
                const interceptor = friendly
                    .filter(p => p.role !== 'GK')
                    .sort((a, c) => dist2D(a.pos, b.pos) - dist2D(c.pos, b.pos))[0];
                if (interceptor) {
                    this.giveBallTo(interceptor);
                    interceptor.matchStats.interceptions++;
                    s.stats[team].interceptions++;
                    return et('eng.sk.tempo_steal', '{name} snaps in with an instant steal!', { name: interceptor.name });
                }
                return et('eng.sk.tempo_sum', 'Midfield press seizes control of match tempo!');
            }
        }
    }
    triggerActiveSkill(team, skillId) {
        const s = this.state;
        const sk = this.userEquippedSkills.find(x => x.id === skillId);
        const failRes = {
            ok: false,
            triggered: false,
            skillId,
            skillName: sk?.name ?? skillId,
            vfxTheme: sk?.vfxTheme ?? 'ult',
            instantSummary: '',
            effectiveRank: sk?.effectiveRank ?? 1,
            isCardBoosted: false,
        };
        if (!sk)
            return failRes;
        if (s.minute < (this.teamSkillGcdMinute[team] ?? 0))
            return failRes;
        const uses = s.skillUses?.[skillId] ?? 0;
        if (uses >= sk.maxPerMatch)
            return failRes;
        const cdEnd = s.skillCooldowns?.[skillId] ?? 0;
        if (s.minute < cdEnd)
            return failRes;
        if (this.prologueScriptedMode && team === this.userTeamSide) {
            this.prologueSkillTriggered = true;
            this.prologueGuaranteedGoal = true;
            const dir = this.getAttackDir(team);
            const veteran = s.players.find(p => p.team === team && (p.id === 'prologue_vet_10' || p.id === 'captain_lin_feng' || LEGACY_CAPTAIN_TOKENS.some(tok => p.name.includes(tok)) || p.name.toLowerCase().includes('meledona')))
                ?? s.players.find(p => p.team === team && p.role !== 'GK');
            const wasStage5 = this.prologueStage === 5;
            if (veteran) {
                if (veteran.hasBall) {
                    this.executeShot(veteran, 0.85, true);
                }
                else {
                    const holder = s.ball.holderId ? s.players.find(p => p.id === s.ball.holderId) : undefined;
                    if (holder && holder.team === team && holder.id !== veteran.id) {
                        this.bypassOffsideTicks[team] = Math.max(this.bypassOffsideTicks[team], 35);
                        this.executePass(holder, veteran, 'through');
                        this.guaranteeShotOnTargetTicks[team] = 90;
                    }
                    else {
                        if (holder && holder.team !== team)
                            holder.stunTicks = 10;
                        veteran.targetPos = { x: dir === 1 ? PITCH.LENGTH - 19 : 19, y: PITCH.GOAL_Y };
                        this.giveBallTo(veteran);
                        this.executeShot(veteran, 0.85, true);
                    }
                }
            }
            s.activeSkillPrompt = null;
            s.skillUses = s.skillUses ?? {};
            s.skillUses[skillId] = (s.skillUses[skillId] ?? 0) + 1;
            return {
                ok: true,
                triggered: true,
                skillId,
                skillName: sk.name,
                vfxTheme: sk.vfxTheme ?? 'ult',
                instantSummary: wasStage5 ? et('eng.pro.sk_eq_sum', 'Captain curls a screamer into the top corner — 3-3 incoming!') : et('eng.pro.sk_win_sum', 'Stoppage-time strike — 4-3 title comeback!'),
                effectiveRank: sk.effectiveRank ?? 3,
                isCardBoosted: true,
            };
        }
        const nonSkillBuffs = s.activeBuffs.filter(bf => bf.team === team && !bf.effect.id.startsWith('sk_'));
        const hasAnyCardBuff = nonSkillBuffs.length > 0;
        const isElementOverdrive = !!sk.linkedElement && nonSkillBuffs.some(bf => bf.effect.element === sk.linkedElement);
        const mul = isElementOverdrive ? 1.35 : hasAnyCardBuff ? 1.20 : 1.0;
        // 1. 立即结算场上物理干预结果（直接改变传球/射门/断球/定位球走势）
        const instantSummary = this.executeInstantSkillAction(team, sk, mul);
        // 2. 结算技能分支质变 (A/B；若激活 skillDualBranch 则 A+B 双质变同时生效)
        const oppTeam = team === 'home' ? 'away' : 'home';
        const dualBranchActive = this.getEffectiveMods(team).skillDualBranch;
        const tagsToApply = [];
        if (sk.mutationTag)
            tagsToApply.push(sk.mutationTag);
        if (dualBranchActive && sk.secondaryMutationTag && sk.secondaryMutationTag !== sk.mutationTag) {
            tagsToApply.push(sk.secondaryMutationTag);
        }
        for (const tag of tagsToApply) {
            switch (tag) {
                case 'bypass_offside':
                    this.bypassOffsideTicks[team] = Math.max(this.bypassOffsideTicks[team], 55);
                    break;
                case 'guarantee_shot_on_target':
                    this.guaranteeShotOnTargetTicks[team] = Math.max(this.guaranteeShotOnTargetTicks[team], 65);
                    break;
                case 'refund_card_energy':
                    this.pushCoachReward({ energyRefund: 1, bannerText: et('eng.sk.evolve_refund', '[{name} · Evolved] Refunded +1 TP', { name: sk.name }), tone: '#FBBF24' });
                    break;
                case 'reduce_all_cd':
                    this.reduceEquippedCooldowns(3);
                    break;
                case 'reset_all_cd':
                    this.reduceEquippedCooldowns(99);
                    break;
                case 'grant_shield_stack':
                    if (s.aspectStacks) {
                        s.aspectStacks.shieldCharges = Math.min(this.getShieldCap(), s.aspectStacks.shieldCharges + 1);
                    }
                    break;
                case 'steal_tempo':
                    this.oppTempoDrainTicks[oppTeam] = Math.max(this.oppTempoDrainTicks[oppTeam], 120);
                    break;
                case 'counter_damage_amp':
                    if (s.aspectStacks) {
                        s.aspectStacks.counterCharges = Math.min(this.getCounterCap(), s.aspectStacks.counterCharges + 1);
                    }
                    break;
                case 'force_yellow_card': {
                    const targetDef = s.players
                        .filter(p => p.team === oppTeam && !p.redCard && p.role !== 'GK')
                        .sort((a, c) => dist2D(a.pos, s.ball.pos) - dist2D(c.pos, s.ball.pos))[0];
                    if (targetDef) {
                        targetDef.yellowCards++;
                        s.stats[oppTeam].yellowCards++;
                        this.pushEvent('yellow_card', oppTeam, targetDef.id, targetDef.name, targetDef.pos, et('eng.sk.force_yellow', '[{skill}] forces a yellow card on {name}!', { skill: sk.name, name: targetDef.name }), undefined, 'important');
                        if (targetDef.yellowCards >= 2) {
                            targetDef.redCard = true;
                            s.stats[oppTeam].redCards++;
                            this.pushEvent('red_card', oppTeam, targetDef.id, targetDef.name, targetDef.pos, et('eng.sk.force_red', '[SECOND YELLOW] {name} is sent off!', { name: targetDef.name }), undefined, 'critical');
                        }
                    }
                    break;
                }
                case 'drain_opp_stamina':
                    for (const op of s.players)
                        if (op.team === oppTeam && !op.redCard)
                            op.fitness = Math.max(20, op.fitness - 5);
                    break;
                case 'heal_team':
                    for (const tp of s.players)
                        if (tp.team === team && !tp.redCard)
                            tp.fitness = Math.min(100, tp.fitness + 6);
                    break;
                case 'extra_box_crash':
                    this.applyCommandCard(team, {
                        id: `v6_mini_crash_${s.tick}`,
                        name: et('eng.sk.box_crash_name', 'Box Crash'),
                        durationMinutes: 6,
                        tacticalMod: { boxCrashBonus: 1, tempoMul: 1.08 },
                    });
                    break;
                case 'double_duration':
                    break;
            }
        }
        // 3. 元素过载与 18 融合威能联动
        if (isElementOverdrive) {
            if (sk.linkedElement === 'press' || sk.linkedElement === 'blitz') {
                this.pushCoachReward({ nextCardDiscount: 1, bannerText: et('eng.rw.elem_overload', '[Element Overload] Next directive costs -1 TP!'), tone: '#F97316' });
            }
            else if (sk.linkedElement === 'pass' && !this.aspectRefreshUsedThisMatch) {
                this.aspectRefreshUsedThisMatch = true;
                this.pushCoachReward({ refreshUsedCard: true, bannerText: et('eng.rw.pass_overload', '[Passing Overload] Refreshed 1 used directive!'), tone: '#22D3EE' });
            }
            else if (sk.linkedElement === 'iron' && s.aspectStacks) {
                s.aspectStacks.shieldCharges = Math.min(this.getShieldCap(), s.aspectStacks.shieldCharges + 1);
            }
            else if (sk.linkedElement === 'wing' && s.aspectStacks) {
                s.aspectStacks.counterCharges = Math.min(this.getCounterCap(), s.aspectStacks.counterCharges + 1);
            }
        }
        if (s.aspectStacks) {
            if (this.hasUserAspect('wing_counter_stack') && (sk.linkedElement === 'wing' || sk.situation === 'wing_overload')) {
                s.aspectStacks.counterCharges = Math.min(this.getCounterCap(), s.aspectStacks.counterCharges + 1);
            }
            if (this.hasUserAspect('bus_shield_start1') && sk.situation === 'box_danger') {
                s.aspectStacks.shieldCharges = Math.min(this.getShieldCap(), s.aspectStacks.shieldCharges + 1);
            }
            if (this.hasUserAspect('press_tempo_drain') && sk.linkedElement === 'press') {
                this.oppTempoDrainTicks[oppTeam] = Math.max(this.oppTempoDrainTicks[oppTeam], 150);
            }
            if (this.hasUserAspect('wing_cd_refund') && sk.linkedElement === 'wing') {
                this.reduceEquippedCooldowns(2);
            }
            if (this.hasUserAspect('transition_surge')) {
                s.aspectStacks.shieldCharges = Math.min(this.getShieldCap(), s.aspectStacks.shieldCharges + 1);
                s.aspectStacks.counterCharges = Math.min(this.getCounterCap(), s.aspectStacks.counterCharges + 1);
            }
            if (this.hasUserAspect('absorb_max3_counter') && (sk.situation === 'box_danger' || sk.instantAction === 'clear_danger')) {
                s.aspectStacks.counterCharges = Math.min(this.getCounterCap(), s.aspectStacks.counterCharges + 1);
            }
        }
        if (this.hasUserAspect('midtrap_energy_steal') && sk.situation === 'midfield_press') {
            this.pushCoachReward({ energyRefund: 1, bannerText: et('eng.rw.five_shield', '[5-Shield Grind] Absorbed +1 TP!'), tone: '#F59E0B' });
        }
        if (this.hasUserAspect('wing_switch_discount') && sk.linkedElement === 'wing') {
            this.bypassOffsideTicks[team] = Math.max(this.bypassOffsideTicks[team], 45);
            this.pushCoachReward({ nextCardDiscount: 1, bannerText: et('eng.rw.wing_spring', '[Wing Slingshot] Next directive costs -1 TP!'), tone: '#38BDF8' });
        }
        if (this.hasUserAspect('press_refund') && sk.linkedElement === 'press' && Math.random() < 0.55) {
            this.pushCoachReward({ energyRefund: 1, bannerText: et('eng.rw.press_sync', '[Relentless Press] Skill-card sync refunds +1 TP!'), tone: '#EF4444' });
        }
        const hasDoubleDuration = tagsToApply.includes('double_duration');
        const eff = {
            ...sk.effect,
            durationMinutes: (sk.effect.durationMinutes || sk.durationMinutes || 5) * (hasDoubleDuration ? 2 : 1),
            passingDelta: sk.effect.passingDelta ? Math.round(sk.effect.passingDelta * mul) : undefined,
            shootingDelta: sk.effect.shootingDelta ? Math.round(sk.effect.shootingDelta * mul) : undefined,
            defendingDelta: sk.effect.defendingDelta ? Math.round(sk.effect.defendingDelta * mul) : undefined,
            paceDelta: sk.effect.paceDelta ? Math.round(sk.effect.paceDelta * mul) : undefined,
            composureDelta: sk.effect.composureDelta ? Math.round(sk.effect.composureDelta * mul) : undefined,
            goalkeepingDelta: sk.effect.goalkeepingDelta ? Math.round(sk.effect.goalkeepingDelta * mul) : undefined,
            fitnessInstantDelta: sk.effect.fitnessInstantDelta ? Math.round(sk.effect.fitnessInstantDelta * mul) : undefined,
        };
        this.applyCommandCard(team, eff);
        s.skillUses = s.skillUses ?? {};
        s.skillUses[skillId] = uses + 1;
        if (s.minute < 46)
            this.firstHalfSkillTriggers++;
        s.skillCooldowns = s.skillCooldowns ?? {};
        const isFreeFirstCd = !!sk.firstTriggerFreeCd && uses === 0;
        const effCd = isFreeFirstCd
            ? 0
            : (hasAnyCardBuff || isElementOverdrive)
                ? Math.round(sk.cooldownMinutes * 0.75)
                : sk.cooldownMinutes;
        s.skillCooldowns[skillId] = s.minute + effCd;
        this.teamSkillGcdMinute[team] = s.minute + 13;
        s.activeSkillPrompt = null;
        if (!this.prologueScriptedMode && team === this.userTeamSide) {
            const stTeam = s.stats[team];
            this.pendingSkillResolution = {
                team,
                skillName: sk.name,
                instantSummary,
                startTick: s.tick,
                expiresTick: s.tick + 25,
                startShots: stTeam.shots,
                startXG: stTeam.xG,
                startGoals: stTeam.goals,
                startTackles: stTeam.tackles,
            };
        }
        const effRank = sk.effectiveRank ?? 1;
        this.pushEvent('commentary', team, '', '', s.ball.pos, et('eng.sk.triggered', 'Active Skill [{name} R{rank}]: {summary}', { name: sk.name, rank: effRank, summary: instantSummary }), undefined, 'important');
        return {
            ok: true,
            triggered: true,
            boosted: hasAnyCardBuff || isElementOverdrive,
            skillId: sk.id,
            skillName: sk.name,
            vfxTheme: (effRank >= 3 ? 'ult' : (sk.vfxTheme ?? 'ult')),
            instantSummary,
            effectiveRank: effRank,
            isCardBoosted: hasAnyCardBuff || isElementOverdrive,
            mutationChoice: sk.mutationChoice,
            mutationLabel: sk.mutationLabel,
            instantAction: sk.instantAction,
            styleTag: sk.styleTag,
        };
    }
    dismissActiveSkillPrompt() {
        this.state.activeSkillPrompt = null;
    }
    /**
     * 一键跑完全场（Headless 批量模拟用）
     */
    simulateMatch() {
        while (this.state.phase !== 'full_time') {
            this.step();
        }
        return this.state;
    }
    getAttackDir(team) {
        return team === 'home' ? this.state.homeAttackDir : (this.state.homeAttackDir === 1 ? -1 : 1);
    }
    getPossessionTeam() {
        const b = this.state.ball;
        if (b.holderId) {
            const h = this.state.players.find(p => p.id === b.holderId);
            return h ? h.team : null;
        }
        return b.lastTouchTeam;
    }
    clearHolder() {
        for (const p of this.state.players)
            p.hasBall = false;
        this.state.ball.holderId = null;
    }
    giveBallTo(player) {
        const b = this.state.ball;
        const prevTeam = b.lastTouchTeam;
        if (prevTeam && prevTeam !== player.team) {
            this.backPassStreak.home = 0;
            this.backPassStreak.away = 0;
        }
        this.clearHolder();
        player.hasBall = true;
        player.decisionCooldown = 1; // 接球后停球缓冲 0.1s
        if (this.userTeamSide && player.team !== this.userTeamSide && this.state.aspectStacks) {
            this.state.aspectStacks.passSeq = 0;
        }
        b.mode = 'held';
        b.holderId = player.id;
        b.lastTouchTeam = player.team;
        b.targetPlayerId = null;
        b.passTargetPos = undefined;
        b.skillProtectedPass = false;
        b.isThrowIn = false;
        b.backPassStreak = this.backPassStreak[player.team];
        b.pos = { x: player.pos.x, y: player.pos.y, z: 0 };
        b.vel = { x: 0, y: 0, z: 0 };
    }
    setupKickoff(team) {
        this.clearHolder();
        const kickDir = this.getAttackDir(team);
        for (const p of this.state.players) {
            if (p.redCard)
                continue;
            const dir = this.getAttackDir(p.team);
            const slots = p.team === 'home' ? FORMATIONS[this.state.homeFormation] : FORMATIONS[this.state.awayFormation];
            const slot = slots[p.slotIndex];
            // 开球时退回己方半场
            const safeRelX = Math.min(48, slot.baseX);
            p.pos = { x: toAbsoluteX(safeRelX, dir), y: slot.baseY };
            p.vel = { x: 0, y: 0 };
            p.targetPos = { ...p.pos };
        }
        const kicker = this.state.players.find(p => p.team === team && !p.redCard && p.role === 'ST') ||
            this.state.players.find(p => p.team === team && !p.redCard && p.role !== 'GK');
        if (kicker) {
            kicker.pos = { x: PITCH.HALF_X, y: PITCH.HALF_Y };
            kicker.targetPos = { ...kicker.pos };
            const support = this.state.players.find(p => p.team === team && !p.redCard && p.id !== kicker.id && (p.role === 'CM' || p.role === 'CAM' || p.role === 'ST')) ||
                this.state.players.find(p => p.team === team && !p.redCard && p.role !== 'GK' && p.id !== kicker.id);
            if (support) {
                support.pos = { x: clamp(PITCH.HALF_X - kickDir * 5.0, 2, PITCH.LENGTH - 2), y: PITCH.HALF_Y + 4.0 };
                support.vel = { x: 0, y: 0 };
                support.targetPos = { ...support.pos };
            }
            if (this.isKickoffFirst) {
                this.isKickoffFirst = false;
                const kc = this.commentary.formatKickoff(this.state.minute);
                this.pushEvent('kickoff', team, kicker.id, kicker.name, kicker.pos, kc.text, undefined, kc.level);
            }
        }
        this.setDeadBall(team, 'kickoff', { x: PITCH.HALF_X, y: PITCH.HALF_Y }, 5);
    }
    startSecondHalf() {
        this.state.phase = 'second_half';
        this.state.homeAttackDir = -1;
        // 半场体能小幅恢复
        for (const p of this.state.players) {
            if (!p.redCard)
                p.fitness = Math.min(100, p.fitness + 6);
        }
        this.setupKickoff('away');
    }
    launchDeadBallPass(taker, target, destPos, passType, isThrowIn = false, patternTag) {
        this.clearHolder();
        taker.matchStats.passes++;
        this.state.stats[taker.team].passes++;
        this.lastPassTimestamp = this.state.tick;
        if (patternTag) {
            this.lastPassPattern[taker.team] = patternTag;
        }
        const clampedDest = {
            x: clamp(destPos.x, 2, PITCH.LENGTH - 2),
            y: clamp(destPos.y, 2, PITCH.WIDTH - 2),
        };
        target.targetPos = { ...clampedDest };
        if (isThrowIn) {
            launchThrowInBall(this.state.ball, taker.pos, clampedDest, taker, target);
        }
        else {
            launchPassBall(this.state.ball, taker.pos, clampedDest, taker, target, passType);
        }
    }
    handleDeadBall() {
        const b = this.state.ball;
        if (b.deadTimer > 0) {
            b.deadTimer--;
            return;
        }
        const team = b.restartTeam;
        const dir = this.getAttackDir(team);
        const goalX = dir === 1 ? PITCH.LENGTH : 0;
        const friendlyOutfield = this.state.players.filter(p => p.team === team && !p.redCard && p.role !== 'GK');
        if (b.restartType === 'kickoff') {
            const taker = friendlyOutfield.find(p => p.role === 'ST') ??
                [...friendlyOutfield].sort((a, c) => dist2D(a.pos, b.restartPos) - dist2D(c.pos, b.restartPos))[0];
            if (taker) {
                taker.pos = { x: PITCH.HALF_X, y: PITCH.HALF_Y };
                taker.vel = { x: 0, y: 0 };
                taker.targetPos = { ...taker.pos };
                const mates = friendlyOutfield
                    .filter(p => p.id !== taker.id)
                    .sort((a, c) => {
                    const prefA = (a.role === 'CM' || a.role === 'CAM' || a.role === 'ST' ? -4 : 0) + dist2D(a.pos, taker.pos);
                    const prefC = (c.role === 'CM' || c.role === 'CAM' || c.role === 'ST' ? -4 : 0) + dist2D(c.pos, taker.pos);
                    return prefA - prefC;
                });
                if (mates[0]) {
                    this.launchDeadBallPass(taker, mates[0], mates[0].pos, 'short', false, 'short_combo');
                    return;
                }
            }
            b.mode = 'loose';
            return;
        }
        if (b.restartType === 'penalty') {
            const penSpotX = dir === 1 ? PITCH.LENGTH - PITCH.PENALTY_SPOT : PITCH.PENALTY_SPOT;
            const taker = [...friendlyOutfield].sort((a, b2) => b2.attributes.shooting - a.attributes.shooting)[0];
            if (taker) {
                this.clearHolder();
                taker.pos = { x: penSpotX, y: PITCH.GOAL_Y };
                taker.vel = { x: 0, y: 0 };
                this.executeShot(taker, 0.76, false, 'penalty');
                return;
            }
            b.mode = 'loose';
            return;
        }
        if (b.restartType === 'goalkick') {
            const gk = this.state.players.find(p => p.team === team && p.role === 'GK');
            // 真实门球规则：对方球员退至禁区外，本方中卫/边卫散开接应，禁止门将在禁区内带球单干
            for (const p of this.state.players) {
                if (p.redCard || p.id === gk?.id)
                    continue;
                if (p.team !== team) {
                    if (toRelativeX(p.pos.x, dir) < 22) {
                        p.pos.x = toAbsoluteX(24, dir);
                        p.targetPos.x = p.pos.x;
                    }
                }
                else if (p.role === 'CB' || p.role === 'LB' || p.role === 'RB') {
                    p.pos.x = toAbsoluteX(19, dir);
                    p.targetPos.x = p.pos.x;
                }
            }
            if (gk && friendlyOutfield.length > 0) {
                gk.pos = { ...b.restartPos };
                gk.vel = { x: 0, y: 0 };
                const style = team === 'home' ? this.state.homeStyle : this.state.awayStyle;
                const mods = this.getEffectiveMods(team);
                const safeShort = style !== 'counter' && !mods.gkQuickLaunch
                    ? friendlyOutfield
                        .filter(m => {
                        const d = dist2D(gk.pos, m.pos);
                        const minOpp = this.state.players
                            .filter(op => op.team !== team && !op.redCard)
                            .reduce((mn, op) => Math.min(mn, dist2D(op.pos, m.pos)), 99);
                        return (['CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM'].includes(m.role) &&
                            d >= 10 &&
                            d <= 30 &&
                            minOpp >= 4.5 &&
                            evaluatePassCompletion(gk, m, this.state.players, false) > 0.60);
                    })
                        .sort((a, c) => dist2D(gk.pos, a.pos) - dist2D(gk.pos, c.pos))[0]
                    : undefined;
                const longTarget = [...friendlyOutfield].sort((a, c) => (toRelativeX(c.pos.x, dir) + c.attributes.strength * 0.2) -
                    (toRelativeX(a.pos.x, dir) + a.attributes.strength * 0.2))[0];
                const chosen = safeShort ?? longTarget;
                const isLong = !safeShort && dist2D(gk.pos, chosen.pos) > 22;
                this.launchDeadBallPass(gk, chosen, chosen.pos, isLong ? 'long' : 'short', false, isLong ? 'long_switch' : 'short_combo');
                return;
            }
            b.mode = 'loose';
            return;
        }
        if (b.restartType === 'throw') {
            const throwRoles = new Set(['LB', 'RB', 'LWB', 'RWB', 'LW', 'RW', 'LM', 'RM']);
            const taker = [...friendlyOutfield].sort((a, c) => {
                const scoreA = dist2D(a.pos, b.restartPos) - (throwRoles.has(a.role) ? 5 : 0);
                const scoreC = dist2D(c.pos, b.restartPos) - (throwRoles.has(c.role) ? 5 : 0);
                return scoreA - scoreC;
            })[0];
            if (taker) {
                taker.pos = { ...b.restartPos };
                taker.vel = { x: 0, y: 0 };
                const takerRelX = toRelativeX(taker.pos.x, dir);
                const candidates = friendlyOutfield.filter(m => m.id !== taker.id);
                const scored = candidates
                    .map(m => {
                    const d = dist2D(taker.pos, m.pos);
                    const mRelX = toRelativeX(m.pos.x, dir);
                    const minOpp = this.state.players
                        .filter(op => op.team !== team && !op.redCard)
                        .reduce((mn, op) => Math.min(mn, dist2D(op.pos, m.pos)), 99);
                    const inRange = d >= 6 && d <= 22;
                    const centralPref = takerRelX < 52 ? Math.max(0, 1 - Math.abs(m.pos.y - PITCH.HALF_Y) / 34) * 0.25 : 0;
                    const forwardPref = takerRelX >= 52
                        ? (mRelX >= takerRelX + 2 ? 0.32 : mRelX >= takerRelX - 2 ? 0.12 : -0.10)
                        : (mRelX >= takerRelX - 2 ? 0.25 : -0.10);
                    const score = (inRange ? 1.0 : -0.4) + (minOpp >= 3.2 ? 0.6 : minOpp * 0.12) + centralPref + forwardPref - d * 0.02;
                    return { m, score };
                })
                    .sort((a, c) => c.score - a.score);
                if (scored[0]) {
                    this.launchDeadBallPass(taker, scored[0].m, scored[0].m.pos, 'short', true, 'short_combo');
                    return;
                }
            }
            b.mode = 'loose';
            return;
        }
        const restartRelX = toRelativeX(b.restartPos.x, dir);
        // 角球与前场定位球：派 1~2 名中卫进禁区争顶，定位球核武流派可触发 +35% xG 加成
        if (b.restartType === 'corner' || (b.restartType === 'freekick' && restartRelX >= 72)) {
            const hasSetPieceNuke = this.hasActiveMechanic(team, 'set_piece_nuke');
            if (hasSetPieceNuke) {
                this.setPieceBoostTicks = 45;
                this.setPieceBoostTeam = team;
            }
            const cbs = friendlyOutfield
                .filter(p => p.role === 'CB')
                .sort((a, b2) => b2.attributes.strength - a.attributes.strength);
            const defStyle = team === 'home' ? this.state.homeStyle : this.state.awayStyle;
            const pushCount = hasSetPieceNuke || defStyle === 'park_bus' || defStyle === 'wing_play' ? 2 : 1;
            for (let ci = 0; ci < Math.min(pushCount, cbs.length); ci++) {
                cbs[ci].pos = {
                    x: toAbsoluteX(92 + (ci === 0 ? 1.5 : -1.5), dir),
                    y: PITCH.HALF_Y + (ci === 0 ? -3.5 : 4.5),
                };
                cbs[ci].targetPos = { ...cbs[ci].pos };
            }
        }
        const taker = [...friendlyOutfield]
            .filter(p => p.role !== 'CB')
            .sort((a, b2) => dist2D(a.pos, b.restartPos) - dist2D(b2.pos, b.restartPos))[0] ??
            [...friendlyOutfield].sort((a, b2) => dist2D(a.pos, b.restartPos) - dist2D(b2.pos, b.restartPos))[0];
        if (b.restartType === 'corner' && taker) {
            taker.pos = { ...b.restartPos };
            taker.vel = { x: 0, y: 0 };
            const teammates = friendlyOutfield.filter(p => p.id !== taker.id);
            const shortMate = teammates
                .filter(m => {
                const d = dist2D(taker.pos, m.pos);
                return d >= 6 && d <= 18;
            })
                .sort((a, c) => dist2D(taker.pos, a.pos) - dist2D(taker.pos, c.pos))[0];
            if (shortMate && Math.random() < 0.20) {
                this.dispatchHook(team, 'onCorner');
                this.launchDeadBallPass(taker, shortMate, shortMate.pos, 'short', false, 'set_piece');
                return;
            }
            const headerTarget = [...teammates].sort((a, b2) => (toRelativeX(b2.pos.x, dir) + b2.attributes.strength * 0.35) - (toRelativeX(a.pos.x, dir) + a.attributes.strength * 0.35))[0];
            if (headerTarget) {
                this.dispatchHook(team, 'onCorner');
                // 区分内旋/外旋角球微调落点
                const isInswinger = Math.random() < 0.5;
                const swingY = (taker.pos.y < PITCH.HALF_Y ? 1 : -1) * (isInswinger ? 1.2 : -1.2);
                const crossDest = {
                    x: clamp(headerTarget.pos.x + dir * (isInswinger ? 0.8 : -0.8), 4, PITCH.LENGTH - 4),
                    y: clamp(headerTarget.pos.y + swingY, 5, PITCH.WIDTH - 5),
                };
                this.launchDeadBallPass(taker, headerTarget, crossDest, 'cross', false, 'set_piece');
                b.pos.z = 1.6;
                return;
            }
            if (teammates[0]) {
                this.launchDeadBallPass(taker, teammates[0], teammates[0].pos, 'short', false, 'set_piece');
                return;
            }
        }
        if (b.restartType === 'freekick' && taker) {
            if (restartRelX >= 72) {
                // 守方排人墙（距离罚球点 9.15m 朝向球门）
                const dxG = goalX - b.restartPos.x;
                const dyG = PITCH.GOAL_Y - b.restartPos.y;
                const dG = Math.max(1, Math.hypot(dxG, dyG));
                const ux = dxG / dG;
                const uy = dyG / dG;
                const wallDefs = this.state.players
                    .filter(p => p.team !== team && !p.redCard && p.role !== 'GK')
                    .sort((a, c) => dist2D(a.pos, b.restartPos) - dist2D(c.pos, b.restartPos))
                    .slice(0, 3);
                const wallDist = Math.min(9.15, Math.max(3, dG - 2));
                wallDefs.forEach((wd, wi) => {
                    const offset = (wi - 1) * 1.1;
                    wd.pos = {
                        x: clamp(b.restartPos.x + ux * wallDist - uy * offset, 2, PITCH.LENGTH - 2),
                        y: clamp(b.restartPos.y + uy * wallDist + ux * offset, 3, PITCH.WIDTH - 3),
                    };
                    wd.targetPos = { ...wd.pos };
                });
                if (Math.abs(b.restartPos.y - PITCH.GOAL_Y) <= 18 && Math.random() < 0.60) {
                    const fkShooter = [...friendlyOutfield].sort((a, b2) => b2.attributes.shooting - a.attributes.shooting)[0];
                    if (fkShooter) {
                        this.clearHolder();
                        fkShooter.pos = { ...b.restartPos };
                        fkShooter.vel = { x: 0, y: 0 };
                        this.lastPassPattern[team] = 'set_piece';
                        this.setPieceBoostTeam = team;
                        this.setPieceBoostTicks = 15;
                        this.executeShot(fkShooter, 0.14, false, 'normal');
                        return;
                    }
                }
                taker.pos = { ...b.restartPos };
                taker.vel = { x: 0, y: 0 };
                const boxTarget = friendlyOutfield
                    .filter(p => p.id !== taker.id)
                    .sort((a, c) => (toRelativeX(c.pos.x, dir) + c.attributes.strength * 0.3) - (toRelativeX(a.pos.x, dir) + a.attributes.strength * 0.3))[0];
                if (boxTarget) {
                    this.launchDeadBallPass(taker, boxTarget, boxTarget.pos, 'cross', false, 'set_piece');
                    b.pos.z = 1.6;
                    return;
                }
            }
            else {
                taker.pos = { ...b.restartPos };
                taker.vel = { x: 0, y: 0 };
                const mates = friendlyOutfield.filter(p => p.id !== taker.id);
                const bestMate = mates
                    .map(m => {
                    const d = dist2D(taker.pos, m.pos);
                    const pComp = evaluatePassCompletion(taker, m, this.state.players, d > 24);
                    const fwd = (toRelativeX(m.pos.x, dir) - restartRelX) / 105;
                    const score = pComp + fwd * 0.5 + (d >= 8 && d <= 30 ? 0.2 : 0);
                    return { m, d, score };
                })
                    .sort((a, c) => c.score - a.score)[0];
                if (bestMate) {
                    const pType = bestMate.d > 24 ? 'long' : 'short';
                    this.launchDeadBallPass(taker, bestMate.m, bestMate.m.pos, pType, false, bestMate.d > 24 ? 'long_switch' : 'short_combo');
                    return;
                }
            }
        }
        b.mode = 'loose';
    }
    handleHeldBall() {
        const b = this.state.ball;
        const holder = this.state.players.find(p => p.id === b.holderId);
        if (!holder) {
            b.mode = 'loose';
            return;
        }
        // 1. 检查近身防守抢断 / 犯规
        const oppStyle = holder.team === 'home' ? this.state.awayStyle : this.state.homeStyle;
        const pressMul = TACTICAL_PRESETS[oppStyle].pressIntensity;
        const defenders = this.state.players
            .filter(p => p.team !== holder.team && !p.redCard && p.stunTicks === 0 && p.role !== 'GK')
            .filter(p => dist2D(p.pos, holder.pos) < 2.35);
        if (defenders.length > 0) {
            const def = defenders[0];
            const defExploit = this.getScoutExploit(def.team);
            const attExploit = this.getScoutExploit(holder.team);
            const defPot = defExploit ? clamp(defExploit.potency ?? 1.0, 0.5, 1.5) : 1.0;
            const attPot = attExploit ? clamp(attExploit.potency ?? 1.0, 0.5, 1.5) : 1.0;
            const holderLine = this.getPlayerLineWithGK(holder.role);
            const defLine = this.getPlayerLineWithGK(def.role);
            const defTargetsHolder = !!defExploit &&
                (defExploit.targetPlayerIds.includes(holder.id) || defExploit.targetLines.includes(holderLine));
            const attTargetsDef = !!attExploit &&
                (attExploit.targetPlayerIds.includes(def.id) || (attExploit.targetLines.includes('DEF') && defLine === 'DEF'));
            // 每 tick 约 26% * pressMul 尝试一次贴身对抗；命中弱点压迫对象时提高上身体对抗频率
            const duelTryProb = 0.26 * pressMul * (defTargetsHolder ? 1 + 0.18 * defPot : 1.0);
            if (Math.random() < duelTryProb) {
                const oppTeam = holder.team === 'home' ? 'away' : 'home';
                const defPower = def.attributes.defending * 0.7 + def.attributes.strength * 0.3;
                const frenzyHolderEdge = this.hasActiveMechanic(holder.team, 'blood_frenzy') && this.isTrailing(holder.team) ? 4 : 0;
                const attPower = holder.attributes.dribbling * 0.7 + holder.attributes.strength * 0.3 + frenzyHolderEdge;
                const tackleGoldMul = def.goldTraits?.includes(TRAIT_ID.SLIDE_TACKLE) ? 2 : 1;
                const traitTackleBonus = def.traits?.includes(TRAIT_ID.SLIDE_TACKLE) ? 0.10 * tackleGoldMul : 0;
                const styleTackleBonus = oppStyle === 'gegenpress' ? 0.06 :
                    oppStyle === 'park_bus' && toRelativeX(holder.pos.x, this.getAttackDir(holder.team)) >= 68 ? 0.045 : 0;
                const defFatigueTacklePenalty = def.fitness < 75 ? -((75 - def.fitness) / 55) * 0.08 : 0;
                const holderStyle = holder.team === 'home' ? this.state.homeStyle : this.state.awayStyle;
                const holderForm = holder.team === 'home' ? this.state.homeFormation : this.state.awayFormation;
                const holderRelX = toRelativeX(holder.pos.x, this.getAttackDir(holder.team));
                const counterStyleTackleMod = (oppStyle === 'gegenpress' && holderStyle === 'tiki_taka' && holderRelX < 55 ? 0.08 : 0) +
                    (oppStyle === 'gegenpress' && (holderStyle === 'counter' || holderStyle === 'park_bus') && holderRelX < 58 ? -0.04 : 0) +
                    (getDefenseSystem(holderForm) === '4-back' && holderRelX < 52 ? -0.03 : 0);
                const immuneHighPress = this.hasImmunity(holder.team, 'immuneHighPressTackle');
                const blitzBonus = !immuneHighPress && this.hasActiveMechanic(oppTeam, 'high_press_blitz') ? 0.12 : 0;
                const effStyleTackleBonus = immuneHighPress && oppStyle === 'gegenpress' ? 0 : styleTackleBonus;
                const traitFoulMul = def.traits?.includes(TRAIT_ID.SLIDE_TACKLE) ? (def.goldTraits?.includes(TRAIT_ID.SLIDE_TACKLE) ? 0.45 : 0.65) : 1.0;
                const defEffMods = this.getEffectiveMods(def.team);
                const attEffMods = this.getEffectiveMods(holder.team);
                const scoutTackleBonus = defTargetsHolder ? 0.05 * defPot : this.hasScoutCounter(def.team) ? 0.025 : 0;
                const scoutWeakDefPenalty = attTargetsDef ? -0.06 * attPot : 0;
                const isTrueWingAttacker = holder.role === 'LW' || holder.role === 'RW' || holder.role === 'LM' || holder.role === 'RM';
                const hasWingOverload = this.hasActiveMechanic(holder.team, 'wing_overload');
                const isWingBurstSpot = isTrueWingAttacker && holderRelX >= 50 && (holderStyle === 'wing_play' || hasWingOverload);
                const isWing1v1 = defenders.length === 1;
                const wingBurstTackleResist = isWingBurstSpot
                    ? (isWing1v1 ? (hasWingOverload ? -0.14 : -0.10) : -0.04)
                    : (isTrueWingAttacker && holderRelX >= 56 && isWing1v1 ? -0.04 : 0);
                const tackleWinProb = clamp(0.45 + ((defPower - attPower) / 100) * 0.55 + traitTackleBonus + effStyleTackleBonus + defFatigueTacklePenalty + counterStyleTackleMod + blitzBonus + scoutTackleBonus + scoutWeakDefPenalty + wingBurstTackleResist, 0.15, 0.92);
                const hRelX = toRelativeX(holder.pos.x, this.getAttackDir(holder.team));
                if (this.state.pendingClutchSetPiece?.[holder.team] && hRelX >= 68) {
                    this.state.pendingClutchSetPiece[holder.team] = false;
                    this.handleFoul(def, holder);
                    return;
                }
                const inBoxNow = hRelX >= PITCH.LENGTH - PITCH.PENALTY_BOX_DEPTH &&
                    Math.abs(holder.pos.y - PITCH.GOAL_Y) <= PITCH.PENALTY_BOX_HALF_W;
                const fkMul = hRelX >= 64 ? attEffMods.freeKickRateMul : 1.0;
                const boxFoulBoost = inBoxNow ? 0.08 : 0;
                const physicalFoulMul = defTargetsHolder ? 1.06 : 1.0;
                if (Math.random() < clamp(0.24 * pressMul * traitFoulMul * defEffMods.foulRateMul * fkMul * physicalFoulMul + boxFoulBoost, 0.05, 0.85)) {
                    this.handleFoul(def, holder);
                    return;
                }
                if (Math.random() < tackleWinProb) {
                    def.matchStats.tackles++;
                    this.state.stats[def.team].tackles++;
                    holder.stunTicks = defTargetsHolder ? 7 : 5;
                    this.giveBallTo(def);
                    this.v6PassStreak[holder.team] = 0;
                    this.dispatchHook(def.team, 'onTackle');
                    if (defTargetsHolder) {
                        this.recordScoutExploitHit(def.team, 'tackle');
                        if (this.userTeamSide === def.team && this.state.minute - this.lastScoutCalloutMin >= 6) {
                            this.lastScoutCalloutMin = this.state.minute;
                            this.pushTacticalCallout(def, et('eng.call.scout_press', '🎯 Press Steal'), 'scout', {
                                targetPlayerId: holder.id,
                                targetPos: { x: holder.pos.x, y: holder.pos.y },
                            });
                        }
                    }
                    else if (def.traits?.includes(TRAIT_ID.SLIDE_TACKLE)) {
                        this.pushTacticalCallout(def, def.goldTraits?.includes(TRAIT_ID.SLIDE_TACKLE) ? `★${etTrait(TRAIT_ID.SLIDE_TACKLE)}` : etTrait(TRAIT_ID.SLIDE_TACKLE), 'trait');
                    }
                    this.pushEvent('tackle', def.team, def.id, def.name, def.pos, et('eng.tackle_clean', '{def} cleanly dispossesses {holder}', { def: def.name, holder: holder.name }));
                    return;
                }
                else {
                    // 防守者被过掉，短暂硬直；真边路爆破手一步生吃后加速摆脱并内切/下底
                    def.stunTicks = isWingBurstSpot ? 10 : 6;
                    if (isWingBurstSpot) {
                        const burstDir = this.getAttackDir(holder.team);
                        holder.pos.x = clamp(holder.pos.x + burstDir * 1.1, 2, PITCH.LENGTH - 2);
                        if (holderRelX >= 60) {
                            const cutY = holder.pos.y < PITCH.HALF_Y ? 0.7 : -0.7;
                            holder.pos.y = clamp(holder.pos.y + cutY, 3, PITCH.WIDTH - 3);
                        }
                        if (Math.random() < 0.35) {
                            this.pushTacticalCallout(holder, et('eng.call.wing_blitz', '⚡ Wing Blitz'), 'tactic');
                        }
                    }
                    if (attTargetsDef) {
                        this.recordScoutExploitHit(holder.team, 'beat');
                        if (this.userTeamSide === holder.team && this.state.minute - this.lastScoutCalloutMin >= 6) {
                            this.lastScoutCalloutMin = this.state.minute;
                            this.pushTacticalCallout(holder, et('eng.call.scout_flank', '🎯 Weak Flank'), 'scout', {
                                targetPlayerId: def.id,
                                targetPos: { x: def.pos.x, y: def.pos.y },
                            });
                        }
                    }
                }
            }
        }
        // 2. 持球人决策节拍
        if (holder.decisionCooldown > 0)
            return;
        const style = holder.team === 'home' ? this.state.homeStyle : this.state.awayStyle;
        const effMods = this.getEffectiveMods(holder.team);
        const oppModsForPass = this.getEffectiveMods(holder.team === 'home' ? 'away' : 'home');
        const mods = {
            ...effMods,
            throughPassBias: (effMods.throughPassBias ?? 0) + (oppModsForPass.oppThroughPassBonus ?? 0),
            longShotBias: (effMods.longShotBias ?? 0) + (oppModsForPass.oppLongShotBonus ?? 0),
        };
        const dir = this.getAttackDir(holder.team);
        const action = decideOnBall(holder, dir, style, this.state.players, b, mods);
        const effTempo = clamp(TACTICAL_PRESETS[style].tempo * effMods.tempoMul, 0.60, 1.55);
        const interval = Math.max(2, Math.round(SIM_CONFIG.DECISION_INTERVAL / effTempo));
        holder.decisionCooldown = interval;
        if (action.type === 'shoot') {
            this.executeShot(holder, action.xG);
        }
        else if (action.type === 'pass') {
            this.executePass(holder, action.target, action.passType, action.patternTag);
        }
        else {
            holder.targetPos = action.targetPos;
        }
    }
    executePass(passer, target, passType, patternTag) {
        passer.hasBall = false;
        passer.matchStats.passes++;
        this.state.stats[passer.team].passes++;
        this.lastPassTimestamp = this.state.tick;
        this.lastPassPattern[passer.team] =
            patternTag ?? (passType === 'through' ? 'through_ball' : passType === 'cross' ? 'byline_cross' : 'central_combo');
        const dir = this.getAttackDir(passer.team);
        const passerRelX = toRelativeX(passer.pos.x, dir);
        const targetRelX = toRelativeX(target.pos.x, dir);
        const dxForward = targetRelX - passerRelX;
        if (dxForward >= 10) {
            this.backPassStreak[passer.team] = 0;
        }
        else if (passerRelX < 52 && dxForward < 6) {
            this.backPassStreak[passer.team]++;
        }
        this.state.ball.backPassStreak = this.backPassStreak[passer.team];
        // 检查越位（球离开脚瞬间，接球者在对方半场且在越位线前；界外球豁免越位）
        const defenders = this.state.players.filter(p => p.team !== passer.team && !p.redCard);
        defenders.sort((a, b) => (dir === 1 ? b.pos.x - a.pos.x : a.pos.x - b.pos.x));
        const offsideLine = defenders.length >= 2
            ? (dir === 1 ? Math.max(PITCH.HALF_X, defenders[1].pos.x) : Math.min(PITCH.HALF_X, defenders[1].pos.x))
            : PITCH.HALF_X;
        const targetIsOffside = !this.state.ball.isThrowIn &&
            target.role !== 'GK' &&
            (dir === 1 ? target.pos.x > offsideLine + 0.9 : target.pos.x < offsideLine - 0.9);
        const oppTeamForOffside = passer.team === 'home' ? 'away' : 'home';
        const offsideProb = clamp(0.78 + (this.getEffectiveMods(oppTeamForOffside).offsideTrapBonus ?? 0), 0.65, 0.96);
        const bypassActive = this.bypassOffsideTicks[passer.team] > 0;
        if (bypassActive) {
            if (targetIsOffside && this.state.tick - this.lastBypassCalloutTick[passer.team] >= 25) {
                this.lastBypassCalloutTick[passer.team] = this.state.tick;
                this.pushTacticalCallout(target, et('eng.call.beat_offside', 'Beat Offside'), 'tactic');
            }
        }
        else if (targetIsOffside && Math.random() < offsideProb) {
            const oppTeam = oppTeamForOffside;
            this.state.stats[passer.team].offsides++;
            const oc = this.commentary.formatOffside(passer.team, target.name, this.state.minute);
            this.pushEvent('offside', passer.team, target.id, target.name, target.pos, oc.text, undefined, oc.level);
            if (this.hasActiveMechanic(oppTeam, 'offside_trap')) {
                this.pushEvent('commentary', oppTeam, '', '', target.pos, et('eng.offside_trap_ev', '[OFFSIDE TRAP] Caught offside! Backline counter accelerates'), undefined, 'important', 'MOMENTUM');
            }
            this.dispatchHook(oppTeam, 'onOffsideTrap');
            this.setDeadBall(oppTeam, 'freekick', target.pos, 4);
            return;
        }
        // 预判传球提前量（阵风天气下长传/传中产生轻微风偏）
        const windDrift = this.state.weather === 'wind' && (passType === 'long' || passType === 'cross') ? 1.4 : 0;
        const leadPos = {
            x: clamp(target.pos.x + target.vel.x * 0.35 + (Math.random() - 0.5) * windDrift, 2, PITCH.LENGTH - 2),
            y: clamp(target.pos.y + target.vel.y * 0.35 + (Math.random() - 0.5) * windDrift, 2, PITCH.WIDTH - 2),
        };
        const isProtectedBypass = bypassActive && (passType === 'through' || passType === 'long');
        if (isProtectedBypass) {
            target.stunTicks = 0;
            target.targetPos = { ...leadPos };
        }
        const hasCounterSpeed = this.userTeamSide === passer.team &&
            (passType === 'long' || passType === 'through') &&
            this.hasUserAspect('counter_pass_speed');
        const passStyleExec = passer.team === 'home' ? this.state.homeStyle : this.state.awayStyle;
        const isTrueWidePasser = passer.role === 'LW' || passer.role === 'RW' || passer.role === 'LM' || passer.role === 'RM' || passer.role === 'LWB' || passer.role === 'RWB';
        const isWingQualityCross = passType === 'cross' && (passStyleExec === 'wing_play' || isTrueWidePasser);
        const isWingFlankSwitch = this.lastPassPattern[passer.team] === 'long_switch' &&
            (passStyleExec === 'wing_play' || this.hasActiveMechanic(passer.team, 'wing_overload'));
        const speedBoost = clamp((hasCounterSpeed ? 1.15 : 1.0) *
            (isProtectedBypass ? 1.15 : 1.0) *
            (isWingFlankSwitch ? 1.12 : isWingQualityCross ? 1.08 : 1.0), 1.0, 1.24);
        const accuracyMul = isWingQualityCross ? 0.68 : isWingFlankSwitch ? 0.72 : 1.0;
        launchPassBall(this.state.ball, passer.pos, leadPos, passer, target, passType, {
            speedBoost,
            accuracyMul,
            skillProtectedPass: isProtectedBypass,
        });
    }
    executeShot(shooter, xG, forceOnTarget = false, shotTypeOverride) {
        const dir = this.getAttackDir(shooter.team);
        const goalX = dir === 1 ? PITCH.LENGTH : 0;
        const dist = dist2D(shooter.pos, { x: goalX, y: PITCH.GOAL_Y });
        if (this.userTeamSide === shooter.team && this.state.aspectStacks && this.state.aspectStacks.counterCharges > 0) {
            const stacks = this.state.aspectStacks.counterCharges;
            this.state.aspectStacks.counterCharges = 0;
            xG = Math.min(0.75, xG + stacks * 0.10);
        }
        if (this.guaranteeShotOnTargetTicks[shooter.team] > 0) {
            forceOnTarget = true;
            this.guaranteeShotOnTargetTicks[shooter.team] = 0;
            xG = Math.min(0.75, xG * 1.15);
        }
        if (this.setPieceBoostTicks > 0 && this.setPieceBoostTeam === shooter.team) {
            xG = Math.min(0.68, xG * 1.35);
            this.setPieceBoostTicks = 0;
        }
        if (this.gkCounterBoostTicks[shooter.team] > 0) {
            xG = Math.min(0.68, xG * 1.25);
            this.gkCounterBoostTicks[shooter.team] = 0;
        }
        const hadWingSwitchBoost = this.wingSwitchBoostTicks[shooter.team] > 0;
        if (hadWingSwitchBoost) {
            this.wingSwitchBoostTicks[shooter.team] = 0;
            xG = Math.min(0.68, xG + 0.04);
        }
        const hasLongShotCannon = dist >= 18 && this.hasActiveMechanic(shooter.team, 'long_shot_cannon');
        if (hasLongShotCannon) {
            xG = Math.min(0.68, xG * 1.30);
        }
        if (dist >= 20 && shooter.traits?.includes(TRAIT_ID.SCREAMER_HUNTER)) {
            xG = Math.min(0.72, xG * 1.15);
            this.pushTacticalCallout(shooter, `★${etTrait(TRAIT_ID.SCREAMER_HUNTER)}`, 'trait');
        }
        else if (dist >= 18 && shooter.traits?.includes(TRAIT_ID.LONG_SHOT)) {
            this.pushTacticalCallout(shooter, shooter.goldTraits?.includes(TRAIT_ID.LONG_SHOT) ? `★${etTrait(TRAIT_ID.LONG_SHOT)}` : etTrait(TRAIT_ID.LONG_SHOT), 'trait');
        }
        else if (dist < 16.5 && shooter.traits?.includes(TRAIT_ID.FOX_IN_BOX)) {
            this.pushTacticalCallout(shooter, shooter.goldTraits?.includes(TRAIT_ID.FOX_IN_BOX) ? `★${etTrait(TRAIT_ID.FOX_IN_BOX)}` : etTrait(TRAIT_ID.FOX_IN_BOX), 'trait');
        }
        const shootExploit = this.getScoutExploit(shooter.team);
        const shootExploitPot = shootExploit ? clamp(shootExploit.potency ?? 1.0, 0.5, 1.5) : 1.0;
        const isGkLongExploit = !!shootExploit?.targetLines.includes('GK') && dist >= 18 && dist <= 25;
        const isFlankExploitShot = !!shootExploit?.targetFlank && ((shootExploit.targetFlank === 'left' && shooter.pos.y < 24) ||
            (shootExploit.targetFlank === 'right' && shooter.pos.y > 44) ||
            (shootExploit.targetFlank === 'center' && shooter.pos.y >= 20 && shooter.pos.y <= 48));
        const isChainedExploitShot = !!shootExploit && (isGkLongExploit || isFlankExploitShot || this.state.tick - this.lastExploitActionTick[shooter.team] <= 120);
        if (this.hasScoutCounter(shooter.team)) {
            xG = Math.min(0.68, xG + (isGkLongExploit ? 0.03 * shootExploitPot : 0.02 * shootExploitPot));
            if (isChainedExploitShot) {
                this.recordScoutExploitHit(shooter.team, 'shot', xG);
                if (this.userTeamSide === shooter.team && this.state.minute - this.lastScoutCalloutMin >= 6) {
                    this.lastScoutCalloutMin = this.state.minute;
                    this.pushTacticalCallout(shooter, isGkLongExploit ? et('eng.call.scout_long', '🎯 Long-Shot Test') : et('eng.call.scout_gap', '🎯 Exploited Gap'), 'scout');
                }
            }
        }
        const hasBloodFrenzy = this.hasActiveMechanic(shooter.team, 'blood_frenzy') && this.isTrailing(shooter.team);
        if (hasBloodFrenzy) {
            xG = Math.min(0.68, xG * 1.10);
        }
        const myStyleShot = shooter.team === 'home' ? this.state.homeStyle : this.state.awayStyle;
        const myFormShot = shooter.team === 'home' ? this.state.homeFormation : this.state.awayFormation;
        const oppStyleShot = shooter.team === 'home' ? this.state.awayStyle : this.state.homeStyle;
        const oppFormShot = shooter.team === 'home' ? this.state.awayFormation : this.state.homeFormation;
        const oppIs5Back = getDefenseSystem(oppFormShot) === '5-back';
        if ((myStyleShot === 'counter' || myStyleShot === 'park_bus') && (oppStyleShot === 'gegenpress' || oppStyleShot === 'wing_play')) {
            xG = Math.min(0.68, xG + (myStyleShot === 'counter' ? 0.03 : 0.025));
            this.pushTacticalCallout(shooter, et('eng.call.tactic_counter', 'Tactic Counter +xG'), 'tactic');
        }
        else if (oppStyleShot === 'gegenpress' && dist >= 18 && dist < 24) {
            xG = Math.min(0.68, xG + 0.02);
        }
        else if (myStyleShot === 'tiki_taka' && oppStyleShot === 'park_bus') {
            xG = Math.min(0.68, xG + 0.04);
            this.pushTacticalCallout(shooter, et('eng.call.tiki_bus', 'Unlock Low Block'), 'tactic');
        }
        else if (myStyleShot === 'balanced' && dist < 18) {
            xG = Math.min(0.68, xG + 0.02);
        }
        if (myStyleShot === 'tiki_taka' && (this.v6PassStreak[shooter.team] ?? 0) >= 4) {
            xG = Math.min(0.68, xG + 0.035);
            this.pushTacticalCallout(shooter, et('eng.call.tiki_pierce', 'Tiki-Taka Pierce'), 'tactic');
        }
        if (((myStyleShot === 'wing_play' && this.hasWideAttackers(myFormShot)) || getDefenseSystem(myFormShot) === '3-back') && toRelativeX(shooter.pos.x, dir) > 70) {
            const wingBoxBonus = myStyleShot === 'wing_play' && getDefenseSystem(myFormShot) !== '5-back' ? 0.06 : 0.04;
            xG = Math.min(0.68, xG + (myStyleShot === 'wing_play' ? wingBoxBonus : 0.025));
        }
        const isRobbenCutIn = (shooter.role === 'LW' || shooter.role === 'RW' || shooter.role === 'LM' || shooter.role === 'RM') &&
            (myStyleShot === 'wing_play' || this.hasActiveMechanic(shooter.team, 'wing_overload')) &&
            toRelativeX(shooter.pos.x, dir) >= 72 &&
            Math.abs(shooter.pos.y - PITCH.HALF_Y) <= 21;
        if (isRobbenCutIn) {
            xG = Math.min(0.68, xG + (this.hasActiveMechanic(shooter.team, 'wing_overload') ? 0.065 : 0.045));
            this.pushTacticalCallout(shooter, et('eng.call.cut_in', '🎯 Cut-In Curler'), 'tactic');
        }
        if (getDefenseSystem(myFormShot) === '4-back' && toRelativeX(shooter.pos.x, dir) > 70) {
            xG = Math.min(0.68, xG + 0.02);
        }
        shooter.hasBall = false;
        shooter.matchStats.shots++;
        this.state.stats[shooter.team].shots++;
        this.state.stats[shooter.team].xG += xG;
        // 决定是否射正门框范围内（受 shooting、平滑疲惫曲线、五后卫/铁桶密集干扰与距离影响）
        const fatiguePenalty = shooter.fitness < 72 ? ((72 - shooter.fitness) / 52) * 0.07 : 0;
        const strainPenalty = shooter.strainWarning ? 0.035 : 0;
        const antiAttackShotPenalty = (oppIs5Back && (myStyleShot === 'wing_play' || getDefenseSystem(myFormShot) === '3-back') ? 0.02 : 0) +
            (oppStyleShot === 'park_bus' && (myStyleShot === 'wing_play' || myStyleShot === 'gegenpress') ? 0.025 : 0);
        const rawShoot = Math.min(this.teamAttrCap[shooter.team], shooter.attributes.shooting + (hasBloodFrenzy ? 8 : 0));
        const effectiveShoot = rawShoot > 80 ? 80 + (rawShoot - 80) * 1.35 : rawShoot;
        const longDistPenalty = dist >= 22 && !hasLongShotCannon ? (dist - 20) * 0.015 : 0;
        const scoutOnTargetBonus = this.hasScoutCounter(shooter.team)
            ? (isGkLongExploit ? 0.045 * shootExploitPot : 0.03 * shootExploitPot)
            : 0;
        const headerOnTargetBonus = shotTypeOverride === 'header' && dist <= 18 ? 0.07 : 0;
        const cutInOnTargetBonus = isRobbenCutIn ? 0.08 : 0;
        const switchShotOnTargetBonus = hadWingSwitchBoost ? 0.05 : 0;
        const onTargetProb = clamp(0.24 + (effectiveShoot / 99) * 0.34 - (dist / 32) * 0.16 - longDistPenalty - fatiguePenalty - strainPenalty - antiAttackShotPenalty + scoutOnTargetBonus + headerOnTargetBonus + cutInOnTargetBonus + switchShotOnTargetBonus + (hasLongShotCannon ? 0.14 : 0), 0.10, hasLongShotCannon ? 0.74 : 0.72);
        const onTarget = forceOnTarget || Math.random() < onTargetProb;
        if (onTarget) {
            this.state.stats[shooter.team].shotsOnTarget++;
        }
        const targetY = onTarget
            ? PITCH.GOAL_Y + (Math.random() - 0.5) * (PITCH.GOAL_HALF_WIDTH * 1.8)
            : PITCH.GOAL_Y + (Math.random() < 0.5 ? -1 : 1) * (PITCH.GOAL_HALF_WIDTH + 1.2 + Math.random() * 3.0);
        const targetZ = onTarget ? 0.3 + Math.random() * 1.8 : 0.6 + Math.random() * 2.8;
        this.lastShotType = shotTypeOverride ?? (dist >= 20 ? 'long_range' : this.state.ball.pos.z > 0.9 ? 'header' : 'normal');
        this.lastShotOriginPos = { x: shooter.pos.x, y: shooter.pos.y };
        const recentPass = this.state.tick - this.lastPassTimestamp <= 45;
        const lp = this.lastPassPattern[shooter.team];
        const atkPat = shotTypeOverride === 'penalty'
            ? 'penalty'
            : lp === 'set_piece' && recentPass
                ? 'set_piece'
                : this.setPieceBoostTicks > 0 && this.setPieceBoostTeam === shooter.team
                    ? 'set_piece'
                    : lp === 'set_piece' && recentPass
                        ? 'set_piece'
                        : (shotTypeOverride === 'header' || lp === 'byline_cross' || lp === 'early_cross') && recentPass
                            ? (lp === 'early_cross' ? 'early_cross' : 'byline_cross')
                            : lp === 'cutback' && recentPass
                                ? 'cutback'
                                : lp === 'through_ball' && recentPass
                                    ? 'through_ball'
                                    : dist >= 18
                                        ? 'long_shot'
                                        : 'central_combo';
        this.lastShotAttackPattern[shooter.team] = atkPat;
        const stStats = this.state.stats[shooter.team];
        stStats.attackShotPatterns = stStats.attackShotPatterns ?? {};
        stStats.attackShotPatterns[atkPat] = (stStats.attackShotPatterns[atkPat] ?? 0) + 1;
        const sc = this.commentary.formatShot(shooter.team, shooter.name, xG, this.state.minute);
        this.pushEvent('shot', shooter.team, shooter.id, shooter.name, shooter.pos, sc.text, xG, sc.level);
        this.dispatchHook(shooter.team, 'onShot');
        if (sc.momentumText) {
            this.pushEvent('commentary', shooter.team, '', '', shooter.pos, sc.momentumText, undefined, 'important', 'MOMENTUM');
        }
        launchShotBall(this.state.ball, shooter, dir, xG, onTarget, targetY, targetZ);
    }
    handlePassFlight() {
        const b = this.state.ball;
        // 1. 出界检查
        if (this.checkOutOfBounds())
            return;
        // 2. 防守球员路径拦截检查（高度低于 2.1m 才能拦截）
        if (b.pos.z < 2.1) {
            const passTeam = b.lastTouchTeam ?? 'home';
            const passExploit = this.getScoutExploit(passTeam);
            const passPot = passExploit ? clamp(passExploit.potency ?? 1.0, 0.5, 1.5) : 1.0;
            const passerObj = b.lastPasserId ? this.state.players.find(pl => pl.id === b.lastPasserId) : null;
            for (const p of this.state.players) {
                if (p.team === b.lastTouchTeam || p.redCard || p.stunTicks > 0)
                    continue;
                const defIntMods = this.getEffectiveMods(p.team);
                const defExploit = this.getScoutExploit(p.team);
                const defPot = defExploit ? clamp(defExploit.potency ?? 1.0, 0.5, 1.5) : 1.0;
                const defLaneScout = !!defExploit &&
                    (defExploit.targetLines.includes('MID') ||
                        (!!passerObj && defExploit.targetPlayerIds.includes(passerObj.id)) ||
                        (!!b.targetPlayerId && defExploit.targetPlayerIds.includes(b.targetPlayerId)));
                const baseIntRange = b.skillProtectedPass
                    ? 1.45
                    : 2.2 + clamp(defIntMods.interceptRangeBonus ?? 0, -0.4, 0.55) + (defLaneScout ? 0.25 * defPot : 0);
                const d = dist2D(p.pos, b.pos);
                if (d < baseIntRange) {
                    const passStyle = passTeam === 'home' ? this.state.homeStyle : this.state.awayStyle;
                    const defStyleInt = p.team === 'home' ? this.state.homeStyle : this.state.awayStyle;
                    const defFormInt = p.team === 'home' ? this.state.homeFormation : this.state.awayFormation;
                    const defIs5Back = getDefenseSystem(defFormInt) === '5-back';
                    let interceptMod = (defIntMods.interceptProbBonus ?? 0) + (defLaneScout ? 0.04 * defPot : 0);
                    if (defStyleInt === 'gegenpress' && (b.passType === 'through' || b.passType === 'long')) {
                        interceptMod -= (passStyle === 'counter' || passStyle === 'park_bus') ? 0.10 : 0.03;
                    }
                    if ((defIs5Back || defStyleInt === 'park_bus') && b.passType === 'cross') {
                        interceptMod += 0.07;
                    }
                    if ((defIs5Back || defStyleInt === 'park_bus') && passStyle === 'counter' && b.passType === 'through') {
                        interceptMod += 0.04;
                    }
                    if (passStyle === 'counter' && (b.passType === 'through' || b.passType === 'long')) {
                        interceptMod -= 0.08;
                    }
                    const passForm = passTeam === 'home' ? this.state.homeFormation : this.state.awayFormation;
                    if (passStyle === 'wing_play' && b.passType === 'cross' && this.hasWideAttackers(passForm)) {
                        interceptMod -= getDefenseSystem(passForm) !== '5-back' ? 0.10 : 0.06;
                    }
                    else if (b.passType === 'cross' &&
                        passerObj &&
                        (passerObj.role === 'LW' || passerObj.role === 'RW' || passerObj.role === 'LM' || passerObj.role === 'RM')) {
                        interceptMod -= 0.05;
                    }
                    if (passStyle === 'wing_play' && this.lastPassPattern[passTeam] === 'long_switch') {
                        interceptMod -= 0.08;
                    }
                    const passerPass = passerObj ? passerObj.attributes.passing : 65;
                    const isLoftedPass = b.passType === 'cross' || b.passType === 'long';
                    const passerResist = ((passerPass - 60) / 100) * 0.28 +
                        (passerObj?.traits?.includes(TRAIT_ID.METRONOME) ? (passerObj.goldTraits?.includes(TRAIT_ID.METRONOME) ? 0.08 : 0.05) : 0) +
                        (isLoftedPass && passerObj?.traits?.includes(TRAIT_ID.LONG_BALL) ? (passerObj.goldTraits?.includes(TRAIT_ID.LONG_BALL) ? 0.10 : 0.06) : 0);
                    const oppTempoPenalty = this.oppTempoDrainTicks[passTeam] > 0 ? 0.08 : 0;
                    const scoutPassProtect = passExploit?.targetLines.includes('DEF') && (b.passType === 'through' || b.passType === 'long')
                        ? 0.06 * passPot
                        : this.hasScoutCounter(passTeam)
                            ? 0.03
                            : 0;
                    const rawChance = 0.50 + ((p.attributes.defending - 60) / 100) * 0.28 - passerResist + interceptMod + oppTempoPenalty - scoutPassProtect;
                    const isHighWingBall = b.passType === 'cross' || this.lastPassPattern[passTeam] === 'long_switch';
                    const midAirExempt = isHighWingBall &&
                        !!b.passTargetPos &&
                        dist2D(p.pos, b.passTargetPos) > 9.5 &&
                        (!passerObj || dist2D(p.pos, passerObj.pos) > 3.5);
                    const rawAdj = midAirExempt ? rawChance * 0.45 : rawChance;
                    const interceptChance = b.skillProtectedPass
                        ? clamp(rawAdj * 0.35, 0.05, 0.35)
                        : clamp(rawAdj, midAirExempt ? 0.10 : 0.24, 0.88);
                    if (Math.random() < interceptChance) {
                        p.matchStats.interceptions++;
                        this.state.stats[p.team].interceptions++;
                        this.v6PassStreak[passTeam] = 0;
                        this.giveBallTo(p);
                        this.dispatchHook(p.team, 'onIntercept');
                        const isExactTargetPass = !!defExploit &&
                            ((!!passerObj && defExploit.targetPlayerIds.includes(passerObj.id)) ||
                                (!!b.targetPlayerId && defExploit.targetPlayerIds.includes(b.targetPlayerId)));
                        if (isExactTargetPass) {
                            this.recordScoutExploitHit(p.team, 'tackle');
                        }
                        this.pushEvent('interception', p.team, p.id, p.name, p.pos, et('eng.interception_ev', '{name} reads the pass and intercepts', { name: p.name }));
                        return;
                    }
                }
            }
        }
        // 3. 目标接球检查
        const target = b.targetPlayerId
            ? this.state.players.find(p => p.id === b.targetPlayerId)
            : null;
        const catchRadius = b.skillProtectedPass ? 2.35 : 1.75;
        const catchMaxZ = b.skillProtectedPass ? 2.5 : 2.2;
        if (target && dist2D(target.pos, b.pos) < catchRadius && b.pos.z < catchMaxZ) {
            const passer = this.state.players.find(p => p.id === b.lastPasserId);
            if (passer) {
                passer.matchStats.passesSuccess++;
                this.state.stats[passer.team].passesSuccess++;
                const pk = passer.id < target.id ? `${passer.id}|${target.id}` : `${target.id}|${passer.id}`;
                this.state.pairPasses = this.state.pairPasses ?? {};
                this.state.pairPasses[pk] = (this.state.pairPasses[pk] ?? 0) + 1;
                const pExploit = this.getScoutExploit(passer.team);
                if (pExploit && (b.passType === 'through' || b.passType === 'cross' || b.passType === 'long')) {
                    const hitDefLine = pExploit.targetLines.includes('DEF');
                    const hitFlank = !!pExploit.targetFlank && ((pExploit.targetFlank === 'left' && target.pos.y < 24) ||
                        (pExploit.targetFlank === 'right' && target.pos.y > 44) ||
                        (pExploit.targetFlank === 'center' && target.pos.y >= 20 && target.pos.y <= 48));
                    if (hitDefLine || hitFlank) {
                        this.recordScoutExploitHit(passer.team, 'pass');
                    }
                }
                if (passer.traits?.includes(TRAIT_ID.METRONOME) && Math.random() < 0.22) {
                    this.pushTacticalCallout(passer, passer.goldTraits?.includes(TRAIT_ID.METRONOME) ? `★${etTrait(TRAIT_ID.METRONOME)}` : etTrait(TRAIT_ID.METRONOME), 'trait');
                }
                const effChem = Math.max(0, this.userChemAvg + this.getEffectiveChemDelta(passer.team));
                const chemProb = Math.min(0.45, 0.08 + effChem * 0.0035);
                if (this.userTeamSide === passer.team && effChem >= 15 && Math.random() < chemProb) {
                    this.pushTacticalCallout(passer, et('eng.call.chem_link', 'Chem Link'), 'chemistry', {
                        targetPlayerId: target.id,
                        targetPos: { x: target.pos.x, y: target.pos.y },
                    });
                }
                if (this.userTeamSide === passer.team && this.state.aspectStacks) {
                    const ast = this.state.aspectStacks;
                    ast.passSeq++;
                    if (ast.passSeq >= 4 && this.hasUserAspect('pass4_cd_cut')) {
                        ast.passSeq = 0;
                        this.reduceEquippedCooldowns(1);
                    }
                    else if (ast.passSeq >= 5 && this.hasUserAspect('pass5_card_discount')) {
                        ast.passSeq = 0;
                        this.pushCoachReward({ nextCardDiscount: 1, bannerText: et('eng.rw.tiki_hub', '[Passing Hub] 5-pass streak: next directive -1 TP!'), tone: '#38BDF8' });
                    }
                    else if (ast.passSeq >= 5 && this.hasUserAspect('pass5_cd_cut2')) {
                        ast.passSeq = 0;
                        this.reduceEquippedCooldowns(2);
                    }
                    else if (ast.passSeq >= 5 && this.hasUserAspect('deep_buildup_refresh') && !this.aspectRefreshUsedThisMatch) {
                        ast.passSeq = 0;
                        this.aspectRefreshUsedThisMatch = true;
                        this.pushCoachReward({ refreshUsedCard: true, bannerText: et('eng.rw.pass_master', '[Build-Up Master] 5-pass streak: refreshed 1 used card!'), tone: '#2DD4BF' });
                    }
                }
                const pepHeal = this.state.activeBuffs
                    .filter(bf => bf.team === passer.team && (bf.effect.affix?.passHealEvery6 ?? 0) > 0)
                    .reduce((s2, bf) => s2 + (bf.effect.affix?.passHealEvery6 ?? 0), 0);
                if (this.hasActiveMechanic(passer.team, 'tiki_taka_flow') || pepHeal > 0) {
                    this.tikiTakaPassCount[passer.team]++;
                    if (this.tikiTakaPassCount[passer.team] >= 6) {
                        this.tikiTakaPassCount[passer.team] = 0;
                        const healAmt = (this.hasActiveMechanic(passer.team, 'tiki_taka_flow') ? 2 : 0) + pepHeal;
                        for (const tm of this.state.players) {
                            if (tm.team === passer.team && !tm.redCard) {
                                tm.fitness = Math.min(100, tm.fitness + healAmt);
                            }
                        }
                    }
                }
                if (passer.role === 'GK' && this.hasActiveMechanic(passer.team, 'gk_counter_launch')) {
                    this.gkCounterBoostTicks[passer.team] = 50;
                }
                this.v6PassStreak[passer.team] = (this.v6PassStreak[passer.team] ?? 0) + 1;
                this.dispatchHook(passer.team, 'onPassStreak', { passStreak: this.v6PassStreak[passer.team] });
                if (b.passType === 'cross') {
                    this.dispatchHook(passer.team, 'onCross');
                }
            }
            this.giveBallTo(target);
            // 如果是高质量边路传中到禁区，抢点前锋/后插上中卫有较高概率直接头球/垫射
            const tStyle = target.team === 'home' ? this.state.homeStyle : this.state.awayStyle;
            const tForm = target.team === 'home' ? this.state.homeFormation : this.state.awayFormation;
            const tMods = target.team === 'home' ? this.homeMods : this.awayMods;
            if (passer &&
                this.lastPassPattern[passer.team] === 'long_switch' &&
                Math.abs(passer.pos.y - target.pos.y) >= 24 &&
                (tStyle === 'wing_play' || this.hasActiveMechanic(target.team, 'wing_overload'))) {
                this.wingSwitchBoostTicks[target.team] = 45;
                target.decisionCooldown = 0;
                if (Math.random() < 0.45) {
                    this.pushTacticalCallout(target, et('eng.call.wing_switch', '↗ Wing Switch'), 'tactic');
                }
            }
            const isCornerCross = this.lastPassPattern[target.team] === 'set_piece';
            const wideWingBoost = tStyle === 'wing_play' && this.hasWideAttackers(tForm);
            const baseCrossFinish = isCornerCross ? 0.68 : wideWingBoost ? 0.75 : (tMods.crossBias ?? 0) > 0.03 ? 0.70 : tStyle === 'wing_play' ? 0.62 : 0.56;
            const defFormCross = target.team === 'home' ? this.state.awayFormation : this.state.homeFormation;
            const defStyleCross = target.team === 'home' ? this.state.awayStyle : this.state.homeStyle;
            const antiCrossPenalty = (getDefenseSystem(defFormCross) === '5-back' ? 0.07 : 0) +
                (defStyleCross === 'park_bus' ? 0.06 : 0);
            const switchCrossBonus = b.passType === 'cross' && this.wingSwitchBoostTicks[target.team] > 0 ? 0.08 : 0;
            const crossFinishProb = clamp(baseCrossFinish + (this.hasActiveMechanic(target.team, 'wing_overload') ? 0.26 : 0) + switchCrossBonus - antiCrossPenalty, 0.25, 0.92);
            if (b.passType === 'cross' && target.role !== 'GK' && Math.random() < crossFinishProb) {
                const dir = this.getAttackDir(target.team);
                const relX = toRelativeX(target.pos.x, dir);
                if (relX > 76) {
                    const hadSwitchCross = this.wingSwitchBoostTicks[target.team] > 0;
                    if (hadSwitchCross)
                        this.wingSwitchBoostTicks[target.team] = 0;
                    const headXg = (isCornerCross ? 0.22 : this.hasActiveMechanic(target.team, 'wing_overload') ? 0.29 : (tStyle === 'wing_play' ? 0.28 : 0.23)) + (hadSwitchCross ? 0.03 : 0);
                    this.executeShot(target, headXg, false, 'header');
                }
            }
            return;
        }
        // 4. 球速慢下来或长传/传中明显越过接球人及落点时转为无主自由球，确保附近双方球员立刻上前争抢
        const speed = Math.sqrt(b.vel.x * b.vel.x + b.vel.y * b.vel.y);
        const isLongOrCross = b.passType === 'long' || b.passType === 'cross';
        const overshotTarget = isLongOrCross &&
            !!target &&
            dist2D(target.pos, b.pos) > 8.0 &&
            ((b.pos.x - target.pos.x) * b.vel.x + (b.pos.y - target.pos.y) * b.vel.y) > 0;
        const overshotLanding = !b.passTargetPos ||
            (dist2D(b.passTargetPos, b.pos) > 6.5 &&
                ((b.pos.x - b.passTargetPos.x) * b.vel.x + (b.pos.y - b.passTargetPos.y) * b.vel.y) > 0);
        if ((speed < 2.5 && b.pos.z <= 0.1) || (overshotTarget && overshotLanding && b.pos.z <= 0.3)) {
            b.mode = 'loose';
            b.targetPlayerId = null;
            b.passTargetPos = undefined;
            b.skillProtectedPass = false;
            b.isThrowIn = false;
        }
    }
    handleShotFlight() {
        const b = this.state.ball;
        const shooter = this.state.players.find(p => p.id === b.shotShooterId);
        const shootTeam = shooter ? shooter.team : (b.lastTouchTeam || 'home');
        const defTeam = shootTeam === 'home' ? 'away' : 'home';
        // 1. 门前防守封堵检测（五后卫体系与铁桶防反密集封堵半径与成功率更高）
        const defStyle = defTeam === 'home' ? this.state.homeStyle : this.state.awayStyle;
        const defForm = defTeam === 'home' ? this.state.homeFormation : this.state.awayFormation;
        const isFiveBack = getDefenseSystem(defForm) === '5-back';
        const hasIronWall = this.hasActiveMechanic(defTeam, 'iron_wall_block');
        const defShotMods = this.getEffectiveMods(defTeam);
        const shootEffMods = this.getEffectiveMods(shootTeam);
        const shootForm = shootTeam === 'home' ? this.state.homeFormation : this.state.awayFormation;
        const shootStyle = shootTeam === 'home' ? this.state.homeStyle : this.state.awayStyle;
        const fiveVsCounterTarget = isFiveBack && (getDefenseSystem(shootForm) === '3-back' || shootStyle === 'wing_play') ? 0.03 : 0;
        const busVsCounterTarget = defStyle === 'park_bus' && (shootStyle === 'wing_play' || shootStyle === 'gegenpress') ? 0.09 : 0;
        const blockDist = (defStyle === 'park_bus' || isFiveBack ? 1.36 : 1.08) + (hasIronWall ? 0.25 : 0);
        const tikiPierceBus = shootStyle === 'tiki_taka' && defStyle === 'park_bus';
        const tikiStreakPierce = tikiPierceBus && (this.v6PassStreak[shootTeam] ?? 0) >= 3;
        const effDefBlockBonus = tikiPierceBus ? defShotMods.blockBonus * (tikiStreakPierce ? 0.35 : 0.60) : defShotMods.blockBonus;
        const blockProb = clamp((defStyle === 'park_bus' || isFiveBack ? 0.22 : 0.18) + fiveVsCounterTarget + busVsCounterTarget + (hasIronWall ? (tikiPierceBus ? 0.08 : 0.16) : 0) + effDefBlockBonus, 0.05, 0.78);
        const skipPrologueBlock = this.prologueScriptedMode && shootTeam === this.userTeamSide && (this.prologueSkillTriggered || this.prologueGuaranteedGoal);
        if (b.pos.z < 1.9 && !skipPrologueBlock) {
            for (const p of this.state.players) {
                if (p.team !== defTeam || p.redCard || p.role === 'GK')
                    continue;
                if (dist2D(p.pos, b.pos) < blockDist && Math.random() < blockProb) {
                    b.vel.x = -b.vel.x * 0.35 + (Math.random() - 0.5) * 4;
                    b.vel.y = (Math.random() - 0.5) * 8;
                    b.mode = 'loose';
                    b.targetPlayerId = null;
                    b.passTargetPos = undefined;
                    b.skillProtectedPass = false;
                    b.isThrowIn = false;
                    b.lastTouchTeam = defTeam;
                    this.dispatchHook(defTeam, 'onBlock');
                    return;
                }
            }
        }
        // 2. 到达球门线结算
        const crossedLeft = b.pos.x <= 0.5;
        const crossedRight = b.pos.x >= PITCH.LENGTH - 0.5;
        if (!crossedLeft && !crossedRight) {
            // 球中途停下
            const speed = Math.sqrt(b.vel.x * b.vel.x + b.vel.y * b.vel.y);
            if (speed < 2.0 && b.pos.z <= 0.1) {
                b.mode = 'loose';
                b.targetPlayerId = null;
                b.passTargetPos = undefined;
                b.skillProtectedPass = false;
                b.isThrowIn = false;
            }
            return;
        }
        const inGoalMouth = b.shotOnTarget &&
            Math.abs(b.pos.y - PITCH.GOAL_Y) <= PITCH.GOAL_HALF_WIDTH &&
            b.pos.z <= 2.44;
        if (!inGoalMouth) {
            const mc = this.commentary.formatMiss(shootTeam, shooter?.name || et('eng.role.striker_fb', 'Striker'), this.state.minute);
            this.pushEvent('miss', shootTeam, shooter?.id || '', shooter?.name || '', b.pos, mc.text, undefined, mc.level);
            if (Math.random() < clamp(0.30 * shootEffMods.cornerRateMul, 0.10, 0.85)) {
                this.state.stats[shootTeam].corners++;
                const cornerX = crossedLeft ? 1 : PITCH.LENGTH - 1;
                const cornerY = b.pos.y < PITCH.HALF_Y ? 1 : PITCH.WIDTH - 1;
                const cc = this.commentary.formatCorner(shootTeam, this.state.minute);
                this.pushEvent('corner', shootTeam, '', '', { x: cornerX, y: cornerY }, cc.text, undefined, cc.level);
                this.setDeadBall(shootTeam, 'corner', { x: cornerX, y: cornerY }, 5);
            }
            else {
                this.setDeadBall(defTeam, 'goalkick', { x: crossedLeft ? 5.5 : PITCH.LENGTH - 5.5, y: PITCH.GOAL_Y }, 5);
            }
            return;
        }
        // 3. 门将扑救判定（L1+L2 校准：AI 内战总进球 2.3~2.7，零封率 28%~35%，并拉开 80+ 高分区分化）
        const gk = this.state.players.find(p => p.team === defTeam && p.role === 'GK');
        const rawGk = gk ? (gk.attributes.goalkeeping * 0.78 + gk.attributes.positioning * 0.22) : 65;
        const gkAttr = rawGk > 80 ? 80 + (rawGk - 80) * 1.15 : rawGk;
        const frenzyShootBonus = shooter && this.hasActiveMechanic(shooter.team, 'blood_frenzy') && this.isTrailing(shooter.team) ? 8 : 0;
        const rawShooterShoot = shooter ? Math.min(this.teamAttrCap[shooter.team], shooter.attributes.shooting + frenzyShootBonus) : 70;
        const rawShooterComp = shooter ? shooter.attributes.composure : 70;
        const baseShooterAttr = rawShooterShoot * 0.65 + rawShooterComp * 0.35;
        const shooterAttr = baseShooterAttr > 80 ? 80 + (baseShooterAttr - 80) * 1.15 : baseShooterAttr;
        const gkGoldMul = gk?.goldTraits?.includes(TRAIT_ID.SHOT_STOPPER) ? 2 : 1;
        const gkTraitBonus = gk?.traits?.includes(TRAIT_ID.SHOT_STOPPER) ? 0.045 * gkGoldMul : 0;
        const gkGodBonus = gk?.traits?.includes(TRAIT_ID.BRICK_WALL_GK) ? 0.04 : 0;
        const gkSaveBonus = ((rawGk - 65) / 100) * 0.16 + gkTraitBonus + gkGodBonus;
        const attrDiffBonus = ((shooterAttr - gkAttr) / 100) * 0.28;
        const strainGoalPenalty = shooter?.strainWarning ? 0.04 : 0;
        const effOppXgPen = shootStyle === 'tiki_taka' && defStyle === 'park_bus'
            ? defShotMods.oppShotXgPenalty * ((this.v6PassStreak[shootTeam] ?? 0) >= 3 ? 0.35 : 0.55)
            : defShotMods.oppShotXgPenalty;
        const cardXgDefensePenalty = effOppXgPen * 0.45;
        const isPenaltyShot = this.lastShotType === 'penalty';
        let goalProb = isPenaltyShot
            ? clamp(0.33 + b.shotXG * 0.88 + attrDiffBonus - gkSaveBonus - strainGoalPenalty - cardXgDefensePenalty, 0.12, 0.78)
            : clamp(0.265 + b.shotXG * 0.80 + attrDiffBonus - gkSaveBonus - strainGoalPenalty - cardXgDefensePenalty, 0.10, 0.72);
        if (this.prologueScriptedMode) {
            const homeCap = this.prologueStage <= 0 ? 0 :
                this.prologueStage === 1 ? 1 :
                    this.prologueStage === 2 ? 1 :
                        this.prologueStage === 3 ? 2 :
                            this.prologueStage === 4 ? 2 :
                                this.prologueStage === 5 ? 3 :
                                    this.prologueStage === 6 ? (this.prologueSkillTriggered ? 4 : 3) : 4;
            const awayCap = this.prologueStage === 2 ? 3 : 1;
            if (shootTeam === 'home') {
                if (this.state.homeScore >= homeCap) {
                    goalProb = 0.0;
                }
                else if (this.prologueSkillTriggered || this.prologueGuaranteedGoal || this.prologueScriptTicks > 95) {
                    goalProb = 1.0;
                }
                else {
                    goalProb = Math.max(goalProb, 0.55);
                }
            }
            else {
                if (this.state.awayScore >= awayCap) {
                    goalProb = 0.0;
                }
                else if (this.prologueAllowAwayGoal ||
                    (this.state.minute >= 56 && this.state.awayScore === 1) ||
                    (this.state.minute >= 65 && this.state.awayScore === 2)) {
                    goalProb = 1.0;
                }
                else {
                    goalProb = Math.max(goalProb, 0.55);
                }
            }
        }
        if (Math.random() < goalProb) {
            if (this.userTeamSide === defTeam && this.state.aspectStacks && this.state.aspectStacks.shieldCharges > 0) {
                this.state.aspectStacks.shieldCharges--;
                if (gk)
                    gk.matchStats.saves++;
                this.state.stats[defTeam].saves++;
                this.pushEvent('save', defTeam, gk?.id || '', gk?.name || et('eng.role.gk_fb', 'Goalkeeper'), b.pos, et('eng.legend_shield_save', '[CLUTCH SHIELD] {name} pulls off a miraculous goal-line rescue!', { name: gk?.name || et('eng.role.def_gk_fb', 'Defense & GK') }), undefined, 'important');
                if (this.hasUserAspect('clear_counter_stack')) {
                    this.state.aspectStacks.counterCharges = Math.min(this.getCounterCap(), this.state.aspectStacks.counterCharges + 1);
                }
                if (gk)
                    this.giveBallTo(gk);
                else {
                    b.mode = 'loose';
                    b.targetPlayerId = null;
                    b.passTargetPos = undefined;
                    b.skillProtectedPass = false;
                    b.isThrowIn = false;
                    b.lastTouchTeam = defTeam;
                }
                return;
            }
            // 进球！
            if (shooter)
                shooter.matchStats.goals++;
            this.state.stats[shootTeam].goals++;
            if (shootTeam === 'home') {
                this.state.homeScore++;
                if (this.prologueScriptedMode) {
                    this.prologuePendingForcedGoal = false;
                    this.prologueGuaranteedGoal = false;
                    this.prologueSkillTriggered = false;
                    this.prologueScriptTicks = 0;
                    if (this.state.homeScore === 1 && this.prologueStage < 2)
                        this.prologueStage = 2;
                    else if (this.state.homeScore === 2 && this.prologueStage < 4) {
                        this.prologueStage = 4;
                        const crampStriker = this.state.players.find(p => p.team === 'home' && p.id === 'prologue_st_19')
                            ?? this.state.players.find(p => p.team === 'home' && !p.redCard && p.role === 'ST');
                        if (crampStriker)
                            crampStriker.fitness = 30;
                        this.pushEvent('commentary', 'home', '', '', { x: PITCH.HALF_X, y: PITCH.HALF_Y }, et('eng.pro.2_3_cramp', '[2-3 HOPE!] #19 {chen} bags a brace, then pulls up with cramp! #10 {captain} rips off his knee ice pack!', { chen: et('md.pro_chen_name', 'Chen Xiaoyu'), captain: et('prologue.captain_name', 'Meledona') }), undefined, 'important');
                    }
                    else if (this.state.homeScore === 3 && this.prologueStage < 6)
                        this.prologueStage = 6;
                    else if (this.state.homeScore >= 4 && this.prologueStage < 7)
                        this.prologueStage = 7;
                }
            }
            else {
                this.state.awayScore++;
                if (this.prologueScriptedMode) {
                    this.prologueAllowAwayGoal = false;
                    if (this.state.awayScore === 2) {
                        this.pushEvent('commentary', 'away', '', '', b.pos, et('eng.pro.1_2_concede', '[1-2 TRAILING] Iron Curtain counter into the space behind! Stay calm and regroup!'), undefined, 'important');
                    }
                    else if (this.state.awayScore >= 3) {
                        this.pushEvent('commentary', 'away', '', '', b.pos, et('eng.pro.1_3_brink', '[1-3 DANGER] The young defense cracks again! Barely 20 minutes left — all or nothing!'), undefined, 'important');
                    }
                }
            }
            // 助攻统计（如果上一脚传球在 6 秒内且同队）
            let assisterName;
            if (b.lastPasserId && shooter && b.lastPasserId !== shooter.id && this.state.tick - this.lastPassTimestamp <= 60) {
                const assister = this.state.players.find(p => p.id === b.lastPasserId && p.team === shootTeam);
                if (assister) {
                    assister.matchStats.assists++;
                    assisterName = assister.name;
                    const ak = assister.id < shooter.id ? `${assister.id}|${shooter.id}` : `${shooter.id}|${assister.id}`;
                    this.state.pairAssists = this.state.pairAssists ?? {};
                    this.state.pairAssists[ak] = (this.state.pairAssists[ak] ?? 0) + 1;
                    if (assister.matchStats.assists >= 2) {
                        this.tryRevealHiddenTrait(assister, TRAIT_ID.ASSIST_MAESTRO);
                    }
                }
            }
            const gc = this.commentary.formatGoal({
                minute: this.state.minute,
                team: shootTeam,
                player: shooter?.name || et('eng.role.striker_fb', 'Striker'),
                assist: assisterName,
                homeScore: this.state.homeScore,
                awayScore: this.state.awayScore,
                shotType: this.lastShotType,
            });
            const goalEventPos = this.lastShotOriginPos ?? b.pos;
            const gPat = this.lastShotAttackPattern[shootTeam] ?? 'central_combo';
            const gStats = this.state.stats[shootTeam];
            gStats.attackGoalPatterns = gStats.attackGoalPatterns ?? {};
            gStats.attackGoalPatterns[gPat] = (gStats.attackGoalPatterns[gPat] ?? 0) + 1;
            const isExploitGoal = shootTeam === this.userTeamSide &&
                !!this.getScoutExploit(shootTeam) &&
                this.state.tick - this.lastExploitActionTick[shootTeam] <= 140;
            if (isExploitGoal && this.state.scoutExploitStats) {
                this.state.scoutExploitStats.exploitGoals++;
            }
            const goalNarrative = isExploitGoal ? (gc.narrativeTag ?? 'SCOUT_EXPLOIT') : gc.narrativeTag;
            this.pushEvent('goal', shootTeam, shooter?.id || '', shooter?.name || '', goalEventPos, gc.text, b.shotXG, gc.level, goalNarrative);
            // 触发式隐藏词条觉醒检测
            if (shooter) {
                const trailingBefore = (shootTeam === 'home' && this.state.homeScore - 1 < this.state.awayScore) ||
                    (shootTeam === 'away' && this.state.awayScore - 1 < this.state.homeScore);
                if (trailingBefore)
                    this.tryRevealHiddenTrait(shooter, TRAIT_ID.COMEBACK_KING);
                if (shooter.subbedIn)
                    this.tryRevealHiddenTrait(shooter, TRAIT_ID.SUPER_SUB);
                if (this.state.minute >= 70)
                    this.tryRevealHiddenTrait(shooter, TRAIT_ID.BIG_GAME);
                if (this.state.minute <= 25 && this.state.homeScore + this.state.awayScore === 1) {
                    this.tryRevealHiddenTrait(shooter, TRAIT_ID.FAST_STARTER);
                }
                if (this.lastShotType === 'long_range') {
                    this.tryRevealHiddenTrait(shooter, TRAIT_ID.SCREAMER_HUNTER);
                }
                if (this.lastShotType === 'header') {
                    this.tryRevealHiddenTrait(shooter, TRAIT_ID.AERIAL_TITAN);
                }
            }
            if (this.prologueScriptedMode && shootTeam === this.userTeamSide) {
                this.prologueGuaranteedGoal = false;
                this.prologueSkillTriggered = false;
            }
            const concedeTeam = shootTeam === 'home' ? 'away' : 'home';
            if (this.state.lastConcededMin)
                this.state.lastConcededMin[concedeTeam] = this.state.minute;
            this.dispatchHook(concedeTeam, 'onConcede');
            this.setupKickoff(concedeTeam);
        }
        else {
            // 门将扑救
            if (gk) {
                gk.matchStats.saves++;
                if (gk.matchStats.saves >= 3) {
                    this.tryRevealHiddenTrait(gk, TRAIT_ID.BRICK_WALL_GK);
                }
            }
            this.state.stats[defTeam].saves++;
            if (this.state.lastSaveMin)
                this.state.lastSaveMin[defTeam] = this.state.minute;
            this.dispatchHook(defTeam, 'onSave');
            this.v6ForcedCornerProb[shootTeam] = 0;
            if (this.lastShotType === 'long_range') {
                this.dispatchHook(shootTeam, 'onLongShotSaved');
            }
            const svc = this.commentary.formatSave(defTeam, gk?.name || et('eng.role.gk_fb', 'Goalkeeper'), shooter?.name || et('eng.role.striker_fb', 'Striker'), this.state.minute);
            this.pushEvent('save', defTeam, gk?.id || '', gk?.name || et('eng.role.gk_fb', 'Goalkeeper'), b.pos, svc.text, undefined, svc.level);
            // 大雨天扑救后脱手形成角球的概率略微提升（28% -> 38%），并叠加造角球倍率与 V6 远射扑出转角球钩子
            const baseCornerProb = clamp((this.state.weather === 'rain' ? 0.38 : 0.28) * shootEffMods.cornerRateMul, 0.12, 0.85);
            const cornerProb = Math.max(baseCornerProb, this.v6ForcedCornerProb[shootTeam] ?? 0);
            if (Math.random() < cornerProb) {
                this.state.stats[shootTeam].corners++;
                this.dispatchHook(shootTeam, 'onCorner');
                const cornerX = crossedLeft ? 1 : PITCH.LENGTH - 1;
                const cornerY = b.pos.y < PITCH.HALF_Y ? 1 : PITCH.WIDTH - 1;
                const cc = this.commentary.formatCorner(shootTeam, this.state.minute);
                this.pushEvent('corner', shootTeam, '', '', { x: cornerX, y: cornerY }, cc.text, undefined, cc.level);
                this.setDeadBall(shootTeam, 'corner', { x: cornerX, y: cornerY }, 5);
            }
            else if (gk) {
                this.giveBallTo(gk);
            }
        }
    }
    handleLooseBall() {
        const b = this.state.ball;
        if (this.checkOutOfBounds())
            return;
        const nearest = this.state.players
            .filter(p => !p.redCard && p.stunTicks === 0)
            .sort((a, b2) => dist2D(a.pos, b.pos) - dist2D(b2.pos, b.pos))[0];
        if (nearest) {
            const defDir = this.getAttackDir(nearest.team);
            const gkInOwnBox = nearest.role === 'GK' &&
                toRelativeX(nearest.pos.x, defDir) <= PITCH.PENALTY_BOX_DEPTH &&
                Math.abs(nearest.pos.y - PITCH.GOAL_Y) <= PITCH.PENALTY_BOX_HALF_W;
            const pickupRadius = gkInOwnBox ? 2.35 : (b.pos.z < 1.5 ? 1.95 : 1.80);
            if (dist2D(nearest.pos, b.pos) < pickupRadius && b.pos.z < 2.2) {
                this.giveBallTo(nearest);
                // 抢下无主球瞬间给近身对手 2 ticks 护球硬直，防止原地弹丢
                for (const op of this.state.players) {
                    if (op.team !== nearest.team && !op.redCard && dist2D(op.pos, nearest.pos) < 2.6) {
                        op.stunTicks = Math.max(op.stunTicks, 2);
                    }
                }
            }
        }
    }
    checkOutOfBounds() {
        const b = this.state.ball;
        const oppTeam = b.lastTouchTeam === 'home' ? 'away' : 'home';
        if (b.pos.y <= 0.4 || b.pos.y >= PITCH.WIDTH - 0.4) {
            const y = b.pos.y <= 0.4 ? 0.6 : PITCH.WIDTH - 0.6;
            this.setDeadBall(oppTeam, 'throw', { x: clamp(b.pos.x, 2, PITCH.LENGTH - 2), y }, 6);
            return true;
        }
        if (b.pos.x <= 0.4 || b.pos.x >= PITCH.LENGTH - 0.4) {
            // 简单按最后触球方区分角球或球门球
            const homeDefendsLeft = this.state.homeAttackDir === 1;
            const defendingAtEnd = (b.pos.x <= 0.4 && homeDefendsLeft) || (b.pos.x >= PITCH.LENGTH - 0.4 && !homeDefendsLeft)
                ? 'home'
                : 'away';
            const attackingAtEnd = defendingAtEnd === 'home' ? 'away' : 'home';
            if (b.lastTouchTeam === defendingAtEnd) {
                this.state.stats[attackingAtEnd].corners++;
                this.dispatchHook(attackingAtEnd, 'onCorner');
                const cx = b.pos.x <= 0.4 ? 1 : PITCH.LENGTH - 1;
                const cy = b.pos.y < PITCH.HALF_Y ? 1 : PITCH.WIDTH - 1;
                this.setDeadBall(attackingAtEnd, 'corner', { x: cx, y: cy }, 5);
            }
            else {
                const gx = b.pos.x <= 0.4 ? 5.5 : PITCH.LENGTH - 5.5;
                this.setDeadBall(defendingAtEnd, 'goalkick', { x: gx, y: PITCH.GOAL_Y }, 5);
            }
            return true;
        }
        return false;
    }
    handleFoul(fouler, victim) {
        this.state.stats[fouler.team].fouls++;
        const fc = this.commentary.formatFoul(fouler.team, fouler.name, victim.name, this.state.minute);
        this.pushEvent('foul', fouler.team, fouler.id, fouler.name, victim.pos, fc.text, undefined, fc.level);
        // 赛中轻度碰撞伤病事件（低体能时概率略升，每场上限2次）
        const injProb = victim.fitness < 60 ? 0.075 : 0.045;
        if (victim.role !== 'GK' && !victim.strainWarning && this.inMatchInjuriesThisMatch < 2 && Math.random() < injProb) {
            victim.strainWarning = true;
            victim.fitness = Math.max(28, victim.fitness - 10);
            victim.stunTicks = 14;
            this.inMatchInjuriesThisMatch++;
            this.pushEvent('injury', victim.team, victim.id, victim.name, victim.pos, et('eng.injury_mild', '[PHYSIO] {name} picked up a minor knock — consider subbing for protection!', { name: victim.name }), undefined, 'important');
        }
        // 黄牌/红牌判定（支持 V6 preventPenaltyOrRedOnce 免疫一次两黄变红）
        if (Math.random() < 0.22) {
            if (fouler.yellowCards >= 1 && !this.v6PreventPenRedUsed[fouler.team] && this.hasImmunity(fouler.team, 'preventPenaltyOrRedOnce')) {
                this.v6PreventPenRedUsed[fouler.team] = true;
                this.pushEvent('commentary', fouler.team, fouler.id, fouler.name, fouler.pos, et('eng.iron_escape_yellow', '[IRON DISCIPLINE] {name} pulls out cleanly to avoid a second yellow!', { name: fouler.name }), undefined, 'important');
            }
            else {
                fouler.yellowCards++;
                this.state.stats[fouler.team].yellowCards++;
                const yc = this.commentary.formatYellow(fouler.team, fouler.name, this.state.minute);
                this.pushEvent('yellow_card', fouler.team, fouler.id, fouler.name, fouler.pos, yc.text, undefined, yc.level);
                if (fouler.yellowCards >= 2) {
                    fouler.redCard = true;
                    this.state.stats[fouler.team].redCards++;
                    const rc = this.commentary.formatRed(fouler.team, fouler.name, true, this.state.minute);
                    this.pushEvent('red_card', fouler.team, fouler.id, fouler.name, fouler.pos, rc.text, undefined, rc.level);
                }
            }
        }
        // 检查是否禁区内犯规 -> 点球（支持 V6 preventPenaltyOrRedOnce 免疫一次点球改判禁区外任意球）
        const victimDir = this.getAttackDir(victim.team);
        const victimRelX = toRelativeX(victim.pos.x, victimDir);
        const inPenaltyBox = victimRelX >= PITCH.LENGTH - PITCH.PENALTY_BOX_DEPTH &&
            Math.abs(victim.pos.y - PITCH.GOAL_Y) <= PITCH.PENALTY_BOX_HALF_W;
        if (inPenaltyBox) {
            if (!this.v6PreventPenRedUsed[fouler.team] && this.hasImmunity(fouler.team, 'preventPenaltyOrRedOnce')) {
                this.v6PreventPenRedUsed[fouler.team] = true;
                this.pushEvent('commentary', fouler.team, fouler.id, fouler.name, victim.pos, et('eng.iron_var_freekick', '[IRON DISCIPLINE] VAR check! Foul was outside the box — downgraded to a free kick!'), undefined, 'important');
                const outX = victimDir === 1 ? PITCH.LENGTH - PITCH.PENALTY_BOX_DEPTH - 1.5 : PITCH.PENALTY_BOX_DEPTH + 1.5;
                this.setDeadBall(victim.team, 'freekick', { x: outX, y: victim.pos.y }, 5);
            }
            else {
                this.pushEvent('commentary', victim.team, victim.id, victim.name, victim.pos, et('eng.penalty_awarded', '[PENALTY] {name} is brought down in the box — referee points to the spot!', { name: victim.name }), undefined, 'important');
                this.setDeadBall(victim.team, 'penalty', victim.pos, 6);
            }
        }
        else {
            this.setDeadBall(victim.team, 'freekick', victim.pos, 5);
        }
    }
    setDeadBall(team, type, pos, delayTicks) {
        this.clearHolder();
        this.backPassStreak.home = 0;
        this.backPassStreak.away = 0;
        const b = this.state.ball;
        b.mode = 'dead';
        b.targetPlayerId = null;
        b.passTargetPos = undefined;
        b.skillProtectedPass = false;
        b.isThrowIn = false;
        b.backPassStreak = 0;
        b.restartTeam = team;
        b.restartType = type;
        const minY = type === 'throw' ? 0.6 : 1.5;
        const maxY = type === 'throw' ? PITCH.WIDTH - 0.6 : PITCH.WIDTH - 1.5;
        b.restartPos = {
            x: clamp(pos.x, 1.5, PITCH.LENGTH - 1.5),
            y: clamp(pos.y, minY, maxY),
        };
        b.pos = { x: b.restartPos.x, y: b.restartPos.y, z: 0 };
        b.vel = { x: 0, y: 0, z: 0 };
        b.deadTimer = delayTicks;
        this.restartEventSeq++;
        const dir = this.getAttackDir(team);
        this.state.lastRestartEvent = {
            seq: this.restartEventSeq,
            tick: this.state.tick,
            minute: this.state.minute,
            type,
            team,
            relX: Math.round(toRelativeX(b.restartPos.x, dir) * 10) / 10,
            pos: { x: b.restartPos.x, y: b.restartPos.y },
        };
    }
    tryRevealHiddenTrait(player, expectedTrait) {
        if (player.hiddenTrait !== expectedTrait)
            return;
        player.hiddenTrait = undefined;
        if (!player.traits.includes(expectedTrait)) {
            player.traits.push(expectedTrait);
        }
        this.state.unlockedHiddenTraits.push({
            playerId: player.id,
            playerName: player.name,
            team: player.team,
            trait: expectedTrait,
        });
        this.pushEvent('commentary', player.team, player.id, player.name, player.pos, et('eng.hidden_trait_awake', '[TRAIT AWAKENED] {player} unlocked [{trait}]!', { player: player.name, trait: etTrait(expectedTrait) }), undefined, 'important');
    }
    expireCommandBuffs() {
        const s = this.state;
        for (let i = s.activeBuffs.length - 1; i >= 0; i--) {
            const b = s.activeBuffs[i];
            const clampAttr = (v) => Math.max(25, Math.min(this.teamAttrCap[b.team], v));
            if (s.minute >= b.endMinute) {
                const c = b.effect;
                const targetLine = c.targetLine ?? 'ALL';
                for (const p of s.players) {
                    if (p.team !== b.team || p.redCard)
                        continue;
                    const matchLine = targetLine === 'ALL' || this.getPlayerLine(p.role) === targetLine;
                    if (matchLine) {
                        if (c.passingDelta)
                            p.attributes.passing = clampAttr(p.attributes.passing - c.passingDelta);
                        if (c.shootingDelta)
                            p.attributes.shooting = clampAttr(p.attributes.shooting - c.shootingDelta);
                        if (c.defendingDelta)
                            p.attributes.defending = clampAttr(p.attributes.defending - c.defendingDelta);
                        if (c.paceDelta)
                            p.attributes.pace = clampAttr(p.attributes.pace - c.paceDelta);
                        if (c.composureDelta)
                            p.attributes.composure = clampAttr(p.attributes.composure - c.composureDelta);
                        if (c.goalkeepingDelta && p.role === 'GK') {
                            p.attributes.goalkeeping = clampAttr(p.attributes.goalkeeping - c.goalkeepingDelta);
                        }
                    }
                    if (c.penaltyAllDefDelta) {
                        p.attributes.defending = clampAttr(p.attributes.defending - c.penaltyAllDefDelta);
                    }
                    if (c.affix?.allPacePenalty) {
                        p.attributes.pace = clampAttr(p.attributes.pace - c.affix.allPacePenalty);
                    }
                    if (c.affix?.defPacePenalty && this.getPlayerLine(p.role) === 'DEF') {
                        p.attributes.pace = clampAttr(p.attributes.pace - c.affix.defPacePenalty);
                    }
                    const endFitPen = (c.endFitnessPenalty ?? 0) + (c.affix?.endFitnessPenalty ?? 0);
                    if (endFitPen < 0) {
                        p.fitness = Math.max(20, p.fitness + endFitPen);
                    }
                }
                if (c.oppDebuff?.oppComposureDelta) {
                    for (const op of s.players) {
                        if (op.team !== b.team && !op.redCard) {
                            op.attributes.composure = clampAttr(op.attributes.composure - c.oppDebuff.oppComposureDelta);
                        }
                    }
                }
                if (b.team === this.userTeamSide && b.startStats && !c.id.startsWith('sk_')) {
                    const curSt = s.stats[b.team];
                    const dShots = curSt.shots - b.startStats.shots;
                    const dXG = Math.max(0, curSt.xG - b.startStats.xG);
                    const dGoals = curSt.goals - b.startStats.goals;
                    const dTackles = curSt.tackles - b.startStats.tackles;
                    const msg = dGoals > 0
                        ? et('eng.buff_res_goal', '[{name}] Report: {shots} shots (+{xg} xG) and {goals} goal(s)!', { name: b.name, shots: dShots, xg: dXG.toFixed(2), goals: dGoals })
                        : dShots > 0
                            ? et('eng.buff_res_shot', '[{name}] Report: created {shots} shot(s) (+{xg} xG)', { name: b.name, shots: dShots, xg: dXG.toFixed(2) })
                            : dTackles > 0
                                ? et('eng.buff_res_tackle', '[{name}] Report: {tackles} crucial defensive tackle(s)', { name: b.name, tackles: dTackles })
                                : et('eng.buff_res_none', '[{name}] Ended: tight enemy defense — no shots yet (try wide/long shots)', { name: b.name });
                    this.pushCoachReward({ bannerText: msg, tone: dGoals > 0 ? '#4ADE80' : dShots > 0 ? '#FACC15' : '#94A3B8' });
                    this.pushEvent('commentary', b.team, '', '', { x: PITCH.HALF_X, y: PITCH.HALF_Y }, msg, undefined, dShots > 0 || dGoals > 0 ? 'important' : 'normal');
                }
                const curConcededEnd = b.team === 'home' ? s.awayScore : s.homeScore;
                const zeroConceded = b.startConceded !== undefined && curConcededEnd === b.startConceded;
                s.activeBuffs.splice(i, 1);
                if (!c.id.startsWith('sk_') && !c.id.startsWith('v6_mini_')) {
                    this.dispatchHook(b.team, 'onDirectiveEnd', { zeroConceded, expiringBuff: b });
                }
            }
        }
    }
    updateAiAutoSubstitutions() {
        const s = this.state;
        const lineOf = (r) => r === 'GK' ? 'GK' : ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(r) ? 'DEF' : ['ST', 'LW', 'RW'].includes(r) ? 'ATT' : 'MID';
        for (const side of ['home', 'away']) {
            if (side === this.userTeamSide)
                continue;
            const used = side === 'home' ? s.homeSubsUsed : s.awaySubsUsed;
            if (used >= 4)
                continue;
            const subs = side === 'home' ? s.homeSubs : s.awaySubs;
            if (subs.length === 0)
                continue;
            // 在 60' / 68' / 76' / 82' 窗口期自然触发换人（伤病预警优先）
            const targetSubCount = s.minute >= 80 ? 3 : s.minute >= 70 ? 2 : 1;
            const hasStrain = s.players.some(p => p.team === side && !p.redCard && p.role !== 'GK' && p.strainWarning);
            if (!hasStrain && used >= targetSubCount)
                continue;
            const outPlayer = s.players
                .filter(p => p.team === side && !p.redCard && p.role !== 'GK')
                .filter(p => p.strainWarning || p.fitness < 74 || (s.minute >= 78 && p.fitness < 82))
                .sort((a, b) => (a.strainWarning ? -20 : 0) + a.fitness - ((b.strainWarning ? -20 : 0) + b.fitness))[0];
            if (!outPlayer)
                continue;
            const outLine = lineOf(outPlayer.role);
            const minSubFit = outPlayer.strainWarning
                ? Math.max(45, outPlayer.fitness + 5)
                : Math.max(55, outPlayer.fitness + 8);
            const bestSub = [...subs]
                .filter(sub => sub.role !== 'GK' && (sub.fitness ?? 100) >= minSubFit)
                .sort((a, b) => {
                const score = (x) => (lineOf(x.role) === outLine ? 30 : 0) +
                    (x.fitness ?? 100) * 0.4 +
                    (x.attributes.passing + x.attributes.shooting + x.attributes.defending) * 0.15;
                return score(b) - score(a);
            })[0];
            if (bestSub) {
                this.substitute(side, outPlayer.id, bestSub.id);
            }
        }
    }
    drainFitness() {
        const ROLE_WORKLOAD = {
            GK: 0.10,
            CB: 0.40,
            ST: 0.45,
            CDM: 0.47,
            CAM: 0.48,
            LB: 0.46,
            RB: 0.46,
            CM: 0.50,
            LW: 0.46,
            RW: 0.46,
            LM: 0.47,
            RM: 0.47,
            LWB: 0.50,
            RWB: 0.50,
        };
        for (const p of this.state.players) {
            if (p.redCard)
                continue;
            const style = p.team === 'home' ? this.state.homeStyle : this.state.awayStyle;
            const formation = p.team === 'home' ? this.state.homeFormation : this.state.awayFormation;
            const defSys = getDefenseSystem(formation);
            const mods = this.getEffectiveMods(p.team);
            const drainMul = clamp(mods.staminaDrainMul ?? 1.0, 0.65, 1.45);
            const rawPress = TACTICAL_PRESETS[style].pressIntensity;
            // 高位逼抢主要压榨中前场与边路；中卫线以整体前压为主，避免全队同速率掉血
            const styleDrain = style === 'gegenpress'
                ? (p.role === 'CB' ? 1.06 : p.role === 'GK' ? 1.0 : 1.18)
                : style === 'balanced'
                    ? (p.role === 'GK' ? 1.0 : 0.96)
                    : style === 'counter'
                        ? (p.role === 'GK' ? 1.0 : 0.98)
                        : (p.role === 'GK' ? 1.0 : 0.82 + rawPress * 0.25);
            // 阵型负荷系数：三后卫翼卫与边卫跑动更重，五后卫横向补位耗体同步，双中场比三中场更累
            let formFactor = 1.0;
            if (defSys === '3-back' && (p.role === 'LWB' || p.role === 'RWB' || p.role === 'CB')) {
                formFactor = 1.10;
            }
            else if (defSys === '5-back') {
                if (p.role === 'CB')
                    formFactor = 1.03;
                else if (p.role === 'LWB' || p.role === 'RWB')
                    formFactor = 1.10;
            }
            if ((formation === '4-4-2' || formation === '4-2-2-2') && (p.role === 'CM' || p.role === 'CDM')) {
                formFactor *= 1.08;
            }
            else if ((formation === '4-2-3-1' || formation === '4-1-4-1' || formation === '3-5-2') && (p.role === 'CM' || p.role === 'CDM')) {
                formFactor *= 0.94;
            }
            const staminaResist = 1.25 - (p.attributes.stamina / 99) * 0.5;
            const lungResist = p.goldTraits?.includes(TRAIT_ID.RELENTLESS) ? 0.40 : p.traits?.includes(TRAIT_ID.RELENTLESS) ? 0.60 : 1.0;
            let traitResist = lungResist;
            if (p.traits?.includes(TRAIT_ID.IRON_LUNGS))
                traitResist *= 0.70;
            const roleFactor = ROLE_WORKLOAD[p.role] ?? 0.48;
            const weatherDrain = this.state.weather === 'heat' && this.state.minute >= 60 ? 1.25 : 1.0;
            const strainDrain = p.strainWarning ? 1.28 : 1.0;
            const oppSide = p.team === 'home' ? 'away' : 'home';
            const oppDrainExtra = this.getEffectiveMods(oppSide).oppStaminaDrainPerMin ?? 0;
            p.fitness = Math.max(20, p.fitness - roleFactor * styleDrain * formFactor * staminaResist * traitResist * drainMul * weatherDrain * strainDrain - oppDrainExtra);
            if (p.role !== 'GK' &&
                this.state.minute >= 68 &&
                p.fitness < 52 &&
                !p.strainWarning &&
                this.inMatchInjuriesThisMatch < 2 &&
                Math.random() < 0.024) {
                p.strainWarning = true;
                p.fitness = Math.max(26, p.fitness - 6);
                this.inMatchInjuriesThisMatch++;
                this.pushEvent('injury', p.team, p.id, p.name, p.pos, et('eng.cramp_warn', '[CRAMPING] {name} is out of gas — sprint & shooting impaired!', { name: p.name }), undefined, 'important');
            }
        }
        // V6 分钟级控球压迫钩子 (onPossessionTick)
        const totPoss = this.state.stats.home.possessionTicks + this.state.stats.away.possessionTicks || 1;
        const homePossPct = Math.round((this.state.stats.home.possessionTicks / totPoss) * 100);
        this.dispatchHook('home', 'onPossessionTick', { possessionPct: homePossPct });
        this.dispatchHook('away', 'onPossessionTick', { possessionPct: 100 - homePossPct });
    }
    finalizeStats() {
        // 跑动距离前 2 名且携带“体能充沛”隐藏词条的球员触发觉醒
        const topRunners = [...this.state.players]
            .filter(p => !p.redCard && p.role !== 'GK')
            .sort((a, b) => b.matchStats.distanceM - a.matchStats.distanceM)
            .slice(0, 2);
        for (const r of topRunners) {
            this.tryRevealHiddenTrait(r, TRAIT_ID.IRON_LUNGS);
        }
        for (const p of this.state.players) {
            if (p.redCard)
                continue;
            if (p.matchStats.tackles + p.matchStats.interceptions >= 5) {
                this.tryRevealHiddenTrait(p, TRAIT_ID.BOX_SWEEPER);
            }
            if (p.matchStats.passesSuccess >= 25) {
                this.tryRevealHiddenTrait(p, TRAIT_ID.PASS_MACHINE);
            }
            if (!p.subbedIn && this.state.minute >= 85 && (p.matchStats.tackles + p.matchStats.interceptions >= 2 || p.matchStats.saves >= 2 || p.fitness <= 82)) {
                this.tryRevealHiddenTrait(p, TRAIT_ID.IRON_WARRIOR);
            }
        }
        const s = this.state.stats;
        const totalPoss = s.home.possessionTicks + s.away.possessionTicks || 1;
        s.home.possessionPct = Math.round((s.home.possessionTicks / totalPoss) * 100);
        s.away.possessionPct = 100 - s.home.possessionPct;
        for (const side of ['home', 'away']) {
            const ts = s[side];
            ts.passAccuracy = ts.passes > 0 ? Math.round((ts.passesSuccess / ts.passes) * 100) : 0;
            ts.xG = Math.round(ts.xG * 100) / 100;
            const totalDistM = this.state.players
                .filter(p => p.team === side)
                .reduce((acc, p) => acc + p.matchStats.distanceM, 0);
            ts.distanceKm = Math.round((totalDistM / 1000) * 10) / 10;
        }
    }
    pushEvent(type, team, playerId, playerName, pos, text, xG, level, narrativeTag) {
        this.eventSeq++;
        this.state.events.push({
            id: `evt_${this.eventSeq}`,
            tick: this.state.tick,
            minute: this.state.minute,
            type,
            team,
            playerId,
            playerName,
            pos: { x: pos.x, y: pos.y },
            xG,
            text,
            level,
            narrativeTag,
        });
    }
}
