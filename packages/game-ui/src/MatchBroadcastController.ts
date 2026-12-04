/**
 * 比赛日转播节奏与进球回放控制器（分包 4）
 * 1. SpeedRampController：双速度分离（userTargetSpeed vs effectiveSpeed）+ 全死球软中断聚焦 + 平滑加速曲线
 * 2. GoalReplayController：10Hz 环形帧缓冲（7.5s）+ 0.6x 慢放插值回放 + 一键跳过
 */

import { t } from '../../core/src/i18n';
import { BallMode, MatchState, PITCH, PlayerRole, TeamSide } from '../../engine/src/types';
import { easeOutCubic } from './Motion';

export type SoftInterruptKind =
  | 'penalty'
  | 'corner'
  | 'freekick_danger'
  | 'kickoff'
  | 'goalkick'
  | 'throw'
  | 'freekick_mid'
  | 'tactic'
  | 'climax_goal'
  | 'red_card';

export interface ActiveSoftInterrupt {
  kind: SoftInterruptKind;
  label: string;
  accent: string;
  team?: TeamSide;
  startedAtMin: number;
  focusElapsed: number;
  focusDuration: number;
  releaseGraceTimer: number;
  released: boolean;
}

export interface ReplayPlayerSnap {
  id: string;
  team: TeamSide;
  role: PlayerRole;
  shirtNumber: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hasBall: boolean;
  redCard: boolean;
  isCaptain: boolean;
  yellowCards: number;
  subbedIn: boolean;
  fitness: number;
}

export interface ReplayFrame {
  tick: number;
  minute: number;
  ballX: number;
  ballY: number;
  ballZ: number;
  ballMode: BallMode;
  players: ReplayPlayerSnap[];
}

export interface ActiveGoalReplay {
  frames: ReplayFrame[];
  cursor: number; // 连续帧索引，以 10Hz * 0.6 = 6 fps 推进
  scorerName: string;
  minute: number;
  team: TeamSide;
  tag: string;
  homeScore: number;
  awayScore: number;
}

type RampPhase = 'cruising' | 'decel' | 'focus' | 'ramp';

export class SpeedRampController {
  private userTargetSpeed = 2;
  private effectiveSpeed = 2;
  private phase: RampPhase = 'cruising';
  private phaseTimer = 0;
  private phaseDuration = 0;
  private fromSpeed = 2;
  private focusTargetSpeed = 1;
  private activeInterrupt: ActiveSoftInterrupt | null = null;

  // 高频轻死球冷却（按比赛分钟计）
  private lastGoalKickInterruptMin = -99;
  private lastMinorInterruptMin = -99;
  private lastRestartSeq = 0;
  private lastDeadSignature = '';

  public reset(initialSpeed = 2): void {
    this.userTargetSpeed = initialSpeed;
    this.effectiveSpeed = initialSpeed;
    this.phase = 'cruising';
    this.phaseTimer = 0;
    this.phaseDuration = 0;
    this.fromSpeed = initialSpeed;
    this.focusTargetSpeed = 1;
    this.activeInterrupt = null;
    this.lastGoalKickInterruptMin = -99;
    this.lastMinorInterruptMin = -99;
    this.lastRestartSeq = 0;
    this.lastDeadSignature = '';
  }

  public getUserTargetSpeed(): number {
    return this.userTargetSpeed;
  }

  public getEffectiveSpeed(): number {
    return this.effectiveSpeed;
  }

  public getActiveInterrupt(): ActiveSoftInterrupt | null {
    return this.activeInterrupt;
  }

  public isRampingOrFocusing(): boolean {
    return this.phase !== 'cruising';
  }

  /** 玩家手动切换倍速：立即更新目标倍速并中止当前聚焦，平滑过渡到新目标 */
  public setUserTargetSpeed(nextSpeed: number): void {
    this.userTargetSpeed = nextSpeed;
    this.activeInterrupt = null;
    if (Math.abs(this.effectiveSpeed - nextSpeed) < 0.08) {
      this.effectiveSpeed = nextSpeed;
      this.phase = 'cruising';
      return;
    }
    this.phase = 'ramp';
    this.fromSpeed = this.effectiveSpeed;
    this.phaseTimer = 0;
    this.phaseDuration = 0.35;
  }

  public cycleUserTargetSpeed(): number {
    const speeds = [1, 2, 4, 8];
    const curIdx = speeds.indexOf(this.userTargetSpeed);
    const next = speeds[(curIdx + 1) % speeds.length];
    this.setUserTargetSpeed(next);
    return next;
  }

  /** 主动触发软中断聚焦（如战术切换、红牌、绝杀慢放、死球） */
  public triggerSoftInterrupt(opts: {
    kind: SoftInterruptKind;
    label: string;
    accent: string;
    focusSec: number;
    minute: number;
    team?: TeamSide;
    focusSpeed?: number;
  }): void {
    // 优先级保护：点球/角球/危险任意球不被轻死球覆盖
    const priority = (k: SoftInterruptKind): number => {
      if (k === 'penalty' || k === 'climax_goal' || k === 'red_card') return 4;
      if (k === 'corner' || k === 'freekick_danger') return 3;
      if (k === 'kickoff' || k === 'tactic') return 2;
      return 1;
    };
    if (
      this.activeInterrupt &&
      !this.activeInterrupt.released &&
      priority(opts.kind) < priority(this.activeInterrupt.kind)
    ) {
      return;
    }

    this.activeInterrupt = {
      kind: opts.kind,
      label: opts.label,
      accent: opts.accent,
      team: opts.team,
      startedAtMin: opts.minute,
      focusElapsed: 0,
      focusDuration: opts.focusSec,
      releaseGraceTimer: 0,
      released: false,
    };

    const targetFocus = opts.focusSpeed ?? 1.0;
    this.focusTargetSpeed = targetFocus;

    if (this.userTargetSpeed <= targetFocus + 0.05) {
      // 玩家本身处于 1x，保持 1x 仅展示死球角标提示
      this.effectiveSpeed = this.userTargetSpeed;
      this.phase = 'focus';
      this.phaseTimer = 0;
      return;
    }

    this.phase = 'decel';
    this.fromSpeed = this.effectiveSpeed;
    this.phaseTimer = 0;
    this.phaseDuration = 0.15;
  }

  /** 观察引擎死球事件（优先消费单调递增的 state.lastRestartEvent 契约，兼容兜底 ball.mode），返回是否刚触发新的软中断 */
  public observeDeadBall(st: MatchState, isPrologueMode: boolean): boolean {
    if (isPrologueMode || st.phase === 'full_time' || st.phase === 'half_time') return false;

    let restartType: MatchState['ball']['restartType'];
    let restartTeam: TeamSide;
    let relX: number;
    let eventMinute: number;
    let eventTick: number;

    const ev = st.lastRestartEvent;
    if (ev) {
      if (ev.seq <= this.lastRestartSeq) return false;
      this.lastRestartSeq = ev.seq;
      restartType = ev.type;
      restartTeam = ev.team;
      relX = ev.relX;
      eventMinute = ev.minute;
      eventTick = ev.tick;
    } else {
      const b = st.ball;
      if (b.mode !== 'dead') {
        this.lastDeadSignature = '';
        return false;
      }
      const sig = `${b.restartType}_${b.restartTeam}_${Math.round(b.restartPos.x)}_${Math.round(b.restartPos.y)}_${Math.floor(st.tick / 12)}`;
      if (sig === this.lastDeadSignature) return false;
      this.lastDeadSignature = sig;
      const attackDir = b.restartTeam === 'home' ? st.homeAttackDir : (st.homeAttackDir === 1 ? -1 : 1);
      restartType = b.restartType;
      restartTeam = b.restartTeam;
      relX = attackDir === 1 ? b.restartPos.x : PITCH.LENGTH - b.restartPos.x;
      eventMinute = st.minute;
      eventTick = st.tick;
    }

    if (restartType === 'penalty') {
      this.triggerSoftInterrupt({
        kind: 'penalty',
        label: t('broadcast.penalty'),
        accent: '#F87171',
        focusSec: 4.0,
        minute: eventMinute,
        team: restartTeam,
      });
      return true;
    }
    if (restartType === 'corner') {
      this.triggerSoftInterrupt({
        kind: 'corner',
        label: t('broadcast.corner'),
        accent: '#FACC15',
        focusSec: 2.2,
        minute: eventMinute,
        team: restartTeam,
      });
      return true;
    }
    if (restartType === 'freekick') {
      if (relX >= 72) {
        this.triggerSoftInterrupt({
          kind: 'freekick_danger',
          label: t('broadcast.freekick_danger'),
          accent: '#FB923C',
          focusSec: 2.2,
          minute: eventMinute,
          team: restartTeam,
        });
        return true;
      }
      if (relX >= 60 || eventMinute - this.lastMinorInterruptMin >= 5) {
        this.lastMinorInterruptMin = eventMinute;
        this.triggerSoftInterrupt({
          kind: 'freekick_mid',
          label: t('broadcast.freekick_mid'),
          accent: '#38BDF8',
          focusSec: 0.7,
          minute: eventMinute,
          team: restartTeam,
        });
        return true;
      }
      return false;
    }
    if (restartType === 'kickoff') {
      if (eventTick > 15) {
        this.triggerSoftInterrupt({
          kind: 'kickoff',
          label: t('broadcast.kickoff'),
          accent: '#4ADE80',
          focusSec: 1.2,
          minute: eventMinute,
          team: restartTeam,
        });
        return true;
      }
      return false;
    }
    if (restartType === 'goalkick') {
      if (this.userTargetSpeed >= 2 && eventMinute - this.lastGoalKickInterruptMin >= 4) {
        this.lastGoalKickInterruptMin = eventMinute;
        this.triggerSoftInterrupt({
          kind: 'goalkick',
          label: t('broadcast.goalkick'),
          accent: '#7DD3FC',
          focusSec: 0.9,
          minute: eventMinute,
          team: restartTeam,
        });
        return true;
      }
      return false;
    }
    if (restartType === 'throw') {
      if (relX >= 60 || eventMinute - this.lastMinorInterruptMin >= 5) {
        this.lastMinorInterruptMin = eventMinute;
        this.triggerSoftInterrupt({
          kind: 'throw',
          label: t('broadcast.throw'),
          accent: '#93C5FD',
          focusSec: 0.7,
          minute: eventMinute,
          team: restartTeam,
        });
        return true;
      }
    }
    return false;
  }

  /** 从外部事件（如中圈开球事件、进球回放结束）触发平滑回速 */
  public startSmoothRampFrom(startSpeed: number, durationSec?: number): void {
    this.activeInterrupt = null;
    this.effectiveSpeed = startSpeed;
    if (Math.abs(this.userTargetSpeed - startSpeed) < 0.08) {
      this.effectiveSpeed = this.userTargetSpeed;
      this.phase = 'cruising';
      return;
    }
    this.phase = 'ramp';
    this.fromSpeed = startSpeed;
    this.phaseTimer = 0;
    this.phaseDuration = durationSec ?? (this.userTargetSpeed <= 2 ? 0.45 : 0.75);
  }

  private beginRampBack(): void {
    if (this.activeInterrupt) {
      this.activeInterrupt.released = true;
    }
    if (this.userTargetSpeed <= this.effectiveSpeed + 0.05) {
      this.effectiveSpeed = this.userTargetSpeed;
      this.phase = 'cruising';
      this.activeInterrupt = null;
      return;
    }
    this.phase = 'ramp';
    this.fromSpeed = this.effectiveSpeed;
    this.phaseTimer = 0;
    this.phaseDuration = this.userTargetSpeed <= 2 ? 0.45 : 0.75;
  }

  /** 每帧更新平滑减速 / 聚焦保持 / 提前结束判断 / 平滑加速回目标倍速 */
  public update(dtSec: number, st: MatchState, isPaused: boolean): void {
    if (isPaused || st.phase === 'full_time') return;

    if (this.phase === 'decel') {
      this.phaseTimer += dtSec;
      const t = Math.min(1, this.phaseTimer / Math.max(0.05, this.phaseDuration));
      this.effectiveSpeed = this.fromSpeed + (this.focusTargetSpeed - this.fromSpeed) * easeOutCubic(t);
      if (this.activeInterrupt) this.activeInterrupt.focusElapsed += dtSec;
      if (t >= 1) {
        this.effectiveSpeed = this.focusTargetSpeed;
        this.phase = 'focus';
        this.phaseTimer = 0;
      }
      return;
    }

    if (this.phase === 'focus') {
      this.effectiveSpeed = Math.min(this.userTargetSpeed, this.focusTargetSpeed);
      if (!this.activeInterrupt) {
        this.beginRampBack();
        return;
      }
      const ai = this.activeInterrupt;
      ai.focusElapsed += dtSec;

      // 提前结束条件（先到先触发）
      let earlyRelease = false;
      const b = st.ball;
      if (ai.focusElapsed >= 0.45 && b.mode !== 'dead') {
        if (ai.kind === 'penalty') {
          // 点球：射门结束且非飞行中，延迟 0.5s 释放
          if (b.mode !== 'shot') {
            ai.releaseGraceTimer += dtSec;
            if (ai.releaseGraceTimer >= 0.5) earlyRelease = true;
          }
        } else if (ai.kind === 'corner' || ai.kind === 'freekick_danger') {
          const inEitherBox = (b.pos.x < 22 || b.pos.x > PITCH.LENGTH - 22) && Math.abs(b.pos.y - PITCH.HALF_Y) < 26;
          if (!inEitherBox && b.mode !== 'shot' && ai.focusElapsed >= 1.1) {
            earlyRelease = true;
          }
        } else if (ai.kind === 'kickoff') {
          const distFromCenter = Math.hypot(b.pos.x - PITCH.HALF_X, b.pos.y - PITCH.HALF_Y);
          if (distFromCenter > 10 && b.mode === 'held') {
            earlyRelease = true;
          }
        } else if (ai.kind === 'goalkick') {
          const holder = b.holderId ? st.players.find(p => p.id === b.holderId) : null;
          if (holder && holder.role !== 'GK') {
            earlyRelease = true;
          }
        } else if (ai.kind === 'throw' || ai.kind === 'freekick_mid') {
          if (b.mode === 'held' && ai.focusElapsed >= 0.5) {
            earlyRelease = true;
          }
        }
      }

      if (earlyRelease || ai.focusElapsed >= ai.focusDuration) {
        this.beginRampBack();
      }
      return;
    }

    if (this.phase === 'ramp') {
      this.phaseTimer += dtSec;
      const t = Math.min(1, this.phaseTimer / Math.max(0.08, this.phaseDuration));
      this.effectiveSpeed = this.fromSpeed + (this.userTargetSpeed - this.fromSpeed) * easeOutCubic(t);
      if (t >= 1) {
        this.effectiveSpeed = this.userTargetSpeed;
        this.phase = 'cruising';
        this.activeInterrupt = null;
      }
      return;
    }

    this.effectiveSpeed = this.userTargetSpeed;
  }
}

export class GoalReplayController {
  private readonly maxBufferFrames = 75; // 10Hz * 7.5s
  private buffer: ReplayFrame[] = [];
  private activeReplay: ActiveGoalReplay | null = null;
  private pendingGoal: {
    delaySec: number;
    scorerName: string;
    minute: number;
    team: TeamSide;
    tag: string;
    homeScore: number;
    awayScore: number;
  } | null = null;

  public reset(): void {
    this.buffer = [];
    this.activeReplay = null;
    this.pendingGoal = null;
  }

  public isPlaying(): boolean {
    return this.activeReplay !== null;
  }

  public getActiveReplay(): ActiveGoalReplay | null {
    return this.activeReplay;
  }

  /** 在每次 engine.step() 后录制一帧 10Hz 轻量快照 */
  public recordFrame(st: MatchState): void {
    if (this.activeReplay) return;
    const frame: ReplayFrame = {
      tick: st.tick,
      minute: st.minute,
      ballX: st.ball.pos.x,
      ballY: st.ball.pos.y,
      ballZ: st.ball.pos.z,
      ballMode: st.ball.mode,
      players: st.players.map(p => ({
        id: p.id,
        team: p.team,
        role: p.role,
        shirtNumber: p.shirtNumber,
        x: p.pos.x,
        y: p.pos.y,
        vx: p.vel.x,
        vy: p.vel.y,
        hasBall: p.hasBall,
        redCard: p.redCard,
        isCaptain: Boolean(p.isCaptain),
        yellowCards: p.yellowCards,
        subbedIn: Boolean(p.subbedIn),
        fitness: p.fitness,
      })),
    };
    this.buffer.push(frame);
    if (this.buffer.length > this.maxBufferFrames) {
      this.buffer.shift();
    }
  }

  /** 进球发生时预约延迟 0.9s 进入慢放回放（留出球入网与庆祝瞬间的缓冲） */
  public scheduleGoalReplay(opts: {
    scorerName: string;
    minute: number;
    team: TeamSide;
    tag: string;
    homeScore: number;
    awayScore: number;
  }): void {
    if (this.buffer.length < 10) return;
    this.pendingGoal = {
      delaySec: 0.9,
      ...opts,
    };
  }

  /** 跳过或结束回放，返回 true 表示刚退出回放 */
  public skip(): boolean {
    if (!this.activeReplay && !this.pendingGoal) return false;
    this.activeReplay = null;
    this.pendingGoal = null;
    return true;
  }

  /** 每帧推进：返回 { finished: boolean } 表示本帧刚播完回放 */
  public update(dtSec: number, isPaused: boolean): { justFinished: boolean } {
    if (isPaused) return { justFinished: false };

    if (this.pendingGoal && !this.activeReplay) {
      this.pendingGoal.delaySec -= dtSec;
      if (this.pendingGoal.delaySec <= 0) {
        const snapFrames = this.buffer.slice(-60);
        if (snapFrames.length >= 10) {
          this.activeReplay = {
            frames: snapFrames,
            cursor: 0,
            scorerName: this.pendingGoal.scorerName,
            minute: this.pendingGoal.minute,
            team: this.pendingGoal.team,
            tag: this.pendingGoal.tag,
            homeScore: this.pendingGoal.homeScore,
            awayScore: this.pendingGoal.awayScore,
          };
        }
        this.pendingGoal = null;
      }
      return { justFinished: false };
    }

    if (!this.activeReplay) return { justFinished: false };

    // 0.6x 慢放：原始 10Hz，因此每秒推进 6 帧；在最后 6 帧略微放慢到 0.45x 定格入网瞬间
    const total = this.activeReplay.frames.length - 1;
    const nearEnd = this.activeReplay.cursor >= Math.max(0, total - 8);
    const playbackRate = nearEnd ? 4.5 : 6.0;
    this.activeReplay.cursor += dtSec * playbackRate;

    if (this.activeReplay.cursor >= total) {
      this.activeReplay = null;
      return { justFinished: true };
    }
    return { justFinished: false };
  }

  /** 获取当前插值后的回放帧数据供球场直接绘制 */
  public getInterpolatedFrame(): {
    ball: { x: number; y: number; z: number; mode: BallMode };
    players: ReplayPlayerSnap[];
    progress: number;
    meta: ActiveGoalReplay;
  } | null {
    const rep = this.activeReplay;
    if (!rep || rep.frames.length < 2) return null;
    const maxIdx = rep.frames.length - 1;
    const clamped = Math.max(0, Math.min(maxIdx, rep.cursor));
    const idx0 = Math.floor(clamped);
    const idx1 = Math.min(maxIdx, idx0 + 1);
    const frac = clamped - idx0;
    const f0 = rep.frames[idx0];
    const f1 = rep.frames[idx1];

    const p1Map = new Map<string, ReplayPlayerSnap>();
    for (const p of f1.players) p1Map.set(p.id, p);

    const players: ReplayPlayerSnap[] = f0.players.map(p0 => {
      const p1 = p1Map.get(p0.id);
      if (!p1) return p0;
      return {
        ...p0,
        x: p0.x + (p1.x - p0.x) * frac,
        y: p0.y + (p1.y - p0.y) * frac,
        vx: p0.vx + (p1.vx - p0.vx) * frac,
        vy: p0.vy + (p1.vy - p0.vy) * frac,
        hasBall: frac < 0.5 ? p0.hasBall : p1.hasBall,
      };
    });

    return {
      ball: {
        x: f0.ballX + (f1.ballX - f0.ballX) * frac,
        y: f0.ballY + (f1.ballY - f0.ballY) * frac,
        z: f0.ballZ + (f1.ballZ - f0.ballZ) * frac,
        mode: f0.ballMode,
      },
      players,
      progress: clamped / Math.max(1, maxIdx),
      meta: rep,
    };
  }
}
