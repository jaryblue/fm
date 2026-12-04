import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

function parseArgs(argv) {
  const args = {
    stages: ['L1A', 'L1B', 'L2A', 'L2B', 'L3', 'L4'],
    workers: Math.max(1, Math.min(9, os.cpus().length - 1)),
    resume: false,
    quick: false,
    verify: false,
    outDir: path.join(ROOT, 'docs/balance_reports/v6_mega'),
  };
  for (const raw of argv) {
    if (raw === '--resume') args.resume = true;
    else if (raw === '--quick') args.quick = true;
    else if (raw === '--verify') args.verify = true;
    else if (raw.startsWith('--workers=')) {
      const n = parseInt(raw.slice('--workers='.length), 10);
      if (Number.isFinite(n) && n >= 1) args.workers = n;
    } else if (raw.startsWith('--out=')) {
      args.outDir = path.resolve(ROOT, raw.slice('--out='.length));
    } else if (raw.startsWith('--stages=')) {
      const tokens = raw.slice('--stages='.length).split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
      const expanded = [];
      for (const t of tokens) {
        if (t === 'L1') expanded.push('L1A', 'L1B');
        else if (t === 'L2') expanded.push('L2A', 'L2B');
        else expanded.push(t);
      }
      args.stages = Array.from(new Set(expanded));
    }
  }
  return args;
}

const WORKER_TS = `
import { MatchEngine } from './packages/engine/src/MatchEngine';
import { FORMATIONS, getDefenseSystem } from './packages/engine/src/formations';
import { LeagueManager } from './packages/core/src/LeagueManager';
import { createDefaultMetaLevels } from './packages/core/src/MetaTree';
import { dealDirectPostMatchOptions } from './packages/core/src/PostMatchRewardEngine';
import {
  INNER_RING_SYSTEMS,
  OUTER_RING_STYLES,
  V6_ACTIVE_SKILLS,
  V6_ALL_PASSIVES,
  V6_DIRECTIVES,
  V6_DIRECTIVE_ENCHANTS,
  V6_DIRECTIVE_MAP,
  V6_FUSION_KEYSTONES,
  V6_FUSION_MAP,
  V6_MASTERY_SEALS,
  V6_PASSIVE_MAP,
  V6_RELICS,
  V6_STYLE_PASSIVES,
  V6_SYSTEM_PASSIVES,
  compileAstrolabeToMatchSetup,
  compileDirectiveToEffect,
  createDefaultAstrolabeState,
  createEmptySeasonRogueState,
  getAlignedFusions,
  getRelicLevel,
} from './packages/core/src/v6';
import type {
  CommandCardEffect,
  DefenseSystem,
  FormationName,
  PlayerAttributes,
  PlayerInput,
  PlayerRole,
  TacticalStyle,
  TeamSetup,
  TeamSide,
} from './packages/engine/src/types';
import type {
  V6AstrolabeState,
  V6DirectiveEnchantId,
  V6RelicId,
  V6RelicLevel,
  V6SeasonRogueState,
} from './packages/core/src/v6/types';

export const STYLES: TacticalStyle[] = ['balanced', 'tiki_taka', 'gegenpress', 'counter', 'wing_play', 'park_bus'];
export const SYSTEMS: DefenseSystem[] = ['4-back', '3-back', '5-back'];
export const SYS_DEFAULT_FORMATION: Record<DefenseSystem, FormationName> = {
  '4-back': '4-3-3',
  '3-back': '3-5-2',
  '5-back': '5-3-2',
};

export function getCatalogMeta() {
  const formations = Object.keys(FORMATIONS) as FormationName[];
  return {
    formations,
    styles: STYLES,
    systems: SYSTEMS,
    fusions: V6_FUSION_KEYSTONES.map(f => ({
      id: f.id,
      name: f.name,
      style: f.style,
      system: f.system,
      branchA: f.branchA.label,
      branchB: f.branchB.label,
    })),
    relics: Object.values(V6_RELICS).map(r => ({ id: r.id, name: r.name, rarity: r.rarity })),
    enchants: Object.entries(V6_DIRECTIVE_ENCHANTS).map(([id, e]) => ({ id, name: e.name })),
    seals: V6_MASTERY_SEALS.map(s => ({ id: s.id, name: s.name, style: s.style })),
  };
}

function clampAttr(v: number): number {
  return Math.max(30, Math.min(99, v));
}

function makeAttrs(role: PlayerRole, baseCA = 72): PlayerAttributes {
  const isGK = role === 'GK';
  const isDef = ['CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM'].includes(role);
  const isAtt = ['ST', 'LW', 'RW', 'CAM'].includes(role);
  return {
    passing: clampAttr(baseCA + (isDef ? -2 : 4)),
    shooting: clampAttr(baseCA + (isAtt ? 8 : isDef ? -15 : -2)),
    dribbling: clampAttr(baseCA + (isAtt ? 6 : isDef ? -8 : 3)),
    pace: clampAttr(baseCA + (['LW', 'RW', 'LB', 'RB', 'LWB', 'RWB'].includes(role) ? 7 : 0)),
    strength: clampAttr(baseCA + (['CB', 'ST', 'CDM'].includes(role) ? 6 : -3)),
    defending: clampAttr(baseCA + (isDef ? 10 : isAtt ? -25 : -4)),
    positioning: clampAttr(baseCA),
    composure: clampAttr(baseCA),
    stamina: clampAttr(baseCA + 5),
    goalkeeping: clampAttr(isGK ? baseCA + 8 : 25),
  };
}

function lineOfRole(r: PlayerRole): 'GK' | 'DEF' | 'MID' | 'ATT' {
  if (r === 'GK') return 'GK';
  if (['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(r)) return 'DEF';
  if (['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(r)) return 'MID';
  return 'ATT';
}

function makeTeam(name: string, formation: FormationName, style: TacticalStyle, baseCA = 72, fit = 100): TeamSetup {
  const slots = FORMATIONS[formation];
  const players: PlayerInput[] = slots.map((s, idx) => ({
    id: name + '_' + idx,
    name: name + '-' + s.role + (idx + 1),
    role: s.role,
    shirtNumber: idx + 1,
    attributes: makeAttrs(s.role, baseCA),
    fitness: fit,
  }));
  // 5 realistic outfield subs matching formation zones so auto-sub / super_bench works identically
  const subRoles: PlayerRole[] = [
    slots.find(s => ['CB', 'LB', 'RB'].includes(s.role))?.role ?? 'CB',
    slots.find(s => ['CDM', 'CM'].includes(s.role))?.role ?? 'CM',
    slots.find(s => ['CAM', 'CM', 'LM', 'RM'].includes(s.role))?.role ?? 'CM',
    slots.find(s => ['LW', 'RW', 'LWB', 'RWB'].includes(s.role))?.role ?? 'LW',
    slots.find(s => s.role === 'ST')?.role ?? 'ST',
  ];
  const subs: PlayerInput[] = subRoles.map((r, i) => ({
    id: name + '_sub_' + i,
    name: name + '-SUB-' + r + (i + 1),
    role: r,
    shirtNumber: 12 + i,
    attributes: makeAttrs(r, Math.max(40, baseCA - 2)),
    fitness: 100,
  }));
  return {
    name,
    formation,
    style,
    players,
    subs,
    teamFamiliarityAvg: 80,
    teamChemistryAvg: 72,
  };
}

export interface BuildSpec {
  formation: FormationName;
  style: TacticalStyle;
  baseCA?: number;
  stage: 'none' | 'early' | 'mid' | 'late' | 'passives_only' | 'atk_subtree' | 'def_subtree';
  fusionBranch?: 'A' | 'B';
  includeFusion?: boolean;
  includeSeal?: boolean;
  withSkills?: boolean;
  relics?: Array<{ id: V6RelicId; lv: V6RelicLevel }>;
  enchantAll?: V6DirectiveEnchantId;
  overclockCount?: number;
  overloadSkills?: boolean;
  borrowedFusion?: { id: string; branch: 'A' | 'B' };
}

interface CompiledCardPlan {
  id: string;
  zone: string;
  baseCost: number;
  enchant?: V6DirectiveEnchantId;
  effect: CommandCardEffect;
}

interface CompiledBuildRuntime {
  setup: TeamSetup;
  cardPlan: CompiledCardPlan[];
  checkpointTpBase: number;
  maxCarryTp: number;
  maxPlaysPerSegment: number;
  relicLevels: Partial<Record<V6RelicId, V6RelicLevel>>;
  alignedFusionIds: string[];
}

function alignAstrolabe(ast: V6AstrolabeState, style: TacticalStyle, system: DefenseSystem) {
  const styleIdx = OUTER_RING_STYLES.indexOf(style);
  const sysIdx = INNER_RING_SYSTEMS.indexOf(system);
  ast.outerRingStep = (6 - styleIdx) % 6;
  ast.innerRingStep = (3 - sysIdx) % 3;
}

function buildCompiledSetup(name: string, spec: BuildSpec): CompiledBuildRuntime {
  const team = makeTeam(name, spec.formation, spec.style, spec.baseCA ?? 72, 100);
  if (spec.stage === 'none') {
    return {
      setup: team,
      cardPlan: [],
      checkpointTpBase: 3,
      maxCarryTp: 2,
      maxPlaysPerSegment: 2,
      relicLevels: {},
      alignedFusionIds: [],
    };
  }

  const ast = createDefaultAstrolabeState(spec.style, spec.formation);
  ast.unlockedPassives = [];
  ast.unlockedDirectives = [];
  ast.unlockedSkills = [];
  ast.equippedSkills = [];
  ast.unlockedFusions = [];
  ast.unlockedMasterySeals = [];
  ast.unlockedFormations = [spec.formation];
  ast.unlockedStyles = [spec.style];
  ast.directiveSatellites = {};
  ast.fusionBranchChoice = {};
  ast.skillBranchChoice = {};
  alignAstrolabe(ast, spec.style, getDefenseSystem(spec.formation));

  const rogue: V6SeasonRogueState = createEmptySeasonRogueState();
  if (spec.relics) {
    for (const r of spec.relics) {
      rogue.seasonRelics.push(r.id);
      rogue.seasonRelicLevels[r.id] = r.lv;
    }
  }
  if (spec.borrowedFusion) {
    rogue.borrowedFusion = { ...spec.borrowedFusion };
  }

  const sysKey = getDefenseSystem(spec.formation);
  const stylePassives = V6_STYLE_PASSIVES.filter(p => p.style === spec.style);
  const sysPassives = V6_SYSTEM_PASSIVES.filter(p => p.system === sysKey);
  const styleDirs = V6_DIRECTIVES.filter(d => d.source === 'style' && d.style === spec.style);
  const styleSkills = V6_ACTIVE_SKILLS.filter(s => s.source === 'style' && s.style === spec.style);
  const seal = V6_MASTERY_SEALS.find(m => m.style === spec.style);
  const fusion = V6_FUSION_KEYSTONES.find(f => f.system === sysKey && f.style === spec.style);

  let selectedDirs: typeof styleDirs = [];

  if (spec.stage === 'early') {
    ast.unlockedPassives = stylePassives.slice(0, 2).map(p => p.id);
    selectedDirs = styleDirs.filter(d => d.route === 'steady').slice(0, 2);
    ast.equippedSkills = spec.withSkills ? styleSkills.slice(0, 1).map(s => s.id) : [];
  } else if (spec.stage === 'mid') {
    ast.unlockedPassives = [...stylePassives.slice(0, 5).map(p => p.id), ...sysPassives.slice(0, 2).map(p => p.id)];
    if (fusion && spec.includeFusion !== false) {
      ast.unlockedFusions = [fusion.id];
      ast.fusionBranchChoice[fusion.id] = spec.fusionBranch ?? 'A';
    }
    selectedDirs = styleDirs.filter(d => d.route === 'steady').slice(0, 4);
    for (const d of selectedDirs) ast.directiveSatellites[d.id] = ['A'];
    ast.equippedSkills = spec.withSkills ? styleSkills.slice(0, 3).map(s => s.id) : [];
  } else if (spec.stage === 'passives_only') {
    ast.unlockedPassives = [...stylePassives.map(p => p.id), ...sysPassives.map(p => p.id)];
    if (fusion && spec.includeFusion !== false) {
      ast.unlockedFusions = [fusion.id];
      ast.fusionBranchChoice[fusion.id] = spec.fusionBranch ?? 'A';
    }
    if (seal && spec.includeSeal) {
      ast.unlockedMasterySeals = [seal.id];
    }
    // Mix 2 steady (1 TP) + 2 gamble (2 TP) so both TP-cap (rich_budget / minus_cost) & play-cap (board_expand) express cleanly
    selectedDirs = [
      ...styleDirs.filter(d => d.route === 'steady').slice(0, 2),
      ...styleDirs.filter(d => d.route === 'gamble').slice(0, 2),
    ];
    for (const d of selectedDirs) ast.directiveSatellites[d.id] = ['A'];
    ast.equippedSkills = spec.withSkills ? styleSkills.slice(0, 3).map(s => s.id) : [];
  } else if (spec.stage === 'atk_subtree') {
    ast.unlockedPassives = stylePassives.filter(p => p.tendency === 'ATK').map(p => p.id);
    selectedDirs = styleDirs.filter(d => d.tendency === 'ATK').slice(0, 4);
    ast.equippedSkills = spec.withSkills ? styleSkills.filter(s => s.branchA).slice(0, 2).map(s => s.id) : [];
  } else if (spec.stage === 'def_subtree') {
    ast.unlockedPassives = [
      ...stylePassives.filter(p => p.tendency === 'DEF').map(p => p.id),
      ...sysPassives.map(p => p.id),
    ];
    selectedDirs = styleDirs.filter(d => d.tendency === 'DEF').slice(0, 4);
    ast.equippedSkills = spec.withSkills ? styleSkills.slice(-2).map(s => s.id) : [];
  } else {
    // 'late'
    ast.unlockedPassives = [...stylePassives.map(p => p.id), ...sysPassives.map(p => p.id)];
    if (fusion && spec.includeFusion !== false) {
      ast.unlockedFusions = [fusion.id];
      ast.fusionBranchChoice[fusion.id] = spec.fusionBranch ?? 'A';
    }
    if (seal && spec.includeSeal !== false) {
      ast.unlockedMasterySeals = [seal.id];
    }
    selectedDirs = [
      ...styleDirs.filter(d => d.route === 'steady').slice(0, 3),
      ...styleDirs.filter(d => d.route === 'gamble').slice(0, 1),
    ];
    selectedDirs.forEach((d, idx) => {
      ast.directiveSatellites[d.id] = idx === 0 ? ['A', 'B', 'C'] : ['A', 'B'];
    });
    if (spec.withSkills) {
      ast.equippedSkills = [
        ...styleSkills.slice(0, 3).map(s => s.id),
        ...(seal && spec.includeSeal !== false ? [seal.activeSkillId] : []),
      ].slice(0, 4);
    } else {
      ast.equippedSkills = [];
    }
  }

  ast.unlockedDirectives = selectedDirs.map(d => d.id);
  ast.unlockedSkills = [...ast.equippedSkills];
  if (spec.overloadSkills) {
    rogue.overloadedSkills = [...ast.equippedSkills];
  }
  if (spec.overclockCount && spec.overclockCount > 0) {
    rogue.overclockedDirectives = selectedDirs.slice(0, spec.overclockCount).map(d => d.id);
  }
  if (spec.enchantAll) {
    for (const d of selectedDirs) {
      rogue.directiveEnchants[d.id] = spec.enchantAll;
    }
  }

  const compiled = compileAstrolabeToMatchSetup(ast, spec.formation, spec.style, rogue);

  // Apply lineStatDeltas identically to LeagueManager.ts L4542-4555
  if (compiled.lineStatDeltas.length > 0) {
    for (const pl of team.players) {
      const line = lineOfRole(pl.role);
      for (const sd of compiled.lineStatDeltas) {
        if (sd.targetLine && sd.targetLine !== 'ALL' && line !== sd.targetLine) continue;
        if (sd.passing) pl.attributes.passing = clampAttr(pl.attributes.passing + sd.passing);
        if (sd.shooting) pl.attributes.shooting = clampAttr(pl.attributes.shooting + sd.shooting);
        if (sd.defending) pl.attributes.defending = clampAttr(pl.attributes.defending + sd.defending);
        if (sd.pace) pl.attributes.pace = clampAttr(pl.attributes.pace + sd.pace);
        if (sd.composure) pl.attributes.composure = clampAttr(pl.attributes.composure + sd.composure);
        if (sd.goalkeeping && pl.role === 'GK') pl.attributes.goalkeeping = clampAttr(pl.attributes.goalkeeping + sd.goalkeeping);
      }
    }
  }

  // Compile directive deck for 4 checkpoints identically to LeagueManager.getV6CheckpointDirectives
  const cardPlan: CompiledCardPlan[] = [];
  const poolDefs = selectedDirs.length > 0 ? selectedDirs : styleDirs.slice(0, 4);
  for (const d of poolDefs) {
    const eff = compileDirectiveToEffect(d.id, ast, spec.style, spec.formation, rogue);
    if (eff) {
      const ench = rogue.directiveEnchants[d.id];
      let baseCost: number = d.tpCost;
      if (ench === 'minus_cost') baseCost = Math.max(0, baseCost - 1);
      cardPlan.push({ id: d.id, zone: d.zone, baseCost, enchant: ench, effect: eff });
    }
  }
  // When maxPlaysPerSegment >= 3 (board_expand), prefer affordable cards ascending so 3rd/4th slots are used; otherwise highest-impact first
  if (compiled.maxPlaysPerSegment >= 3) {
    cardPlan.sort((a, b) => a.baseCost - b.baseCost);
  } else {
    cardPlan.sort((a, b) => b.baseCost - a.baseCost);
  }

  Object.assign(team, {
    tacticalMods: compiled.tacticalMods,
    v6PassiveHooks: compiled.v6PassiveHooks,
    v6ImmunityFlags: compiled.v6ImmunityFlags,
    v6TotalFootballMaster: compiled.v6TotalFootballMaster,
    v6StartingShields: compiled.v6StartingShields,
    v6MaxCounterStacks: compiled.v6MaxCounterStacks,
    v6SkillTempRankBonus: compiled.v6SkillTempRankBonus,
    v6SkillDualBranch: compiled.v6SkillDualBranch,
    equippedSkills: spec.withSkills ? compiled.equippedSkills : [],
  });

  const alignedFusionIds = getAlignedFusions(ast.outerRingStep, ast.innerRingStep).map(a => a.fusion.id);

  return {
    setup: team,
    cardPlan,
    checkpointTpBase: compiled.checkpointTpBase,
    maxCarryTp: compiled.maxCarryTp,
    maxPlaysPerSegment: compiled.maxPlaysPerSegment,
    relicLevels: compiled.relicLevels,
    alignedFusionIds,
  };
}

interface SideRuntimeState {
  rt: CompiledBuildRuntime;
  tp: number;
  triggeredSegs: Set<string>;
  hairdryerDiscounts: number;
  playedThisSeg: number;
  usedInSeg: Set<string>;
  lastOppGoals: number;
  lastSubsUsed: number;
  subMinsDone: number[];
}

function initSideRuntime(rt: CompiledBuildRuntime): SideRuntimeState {
  return {
    rt,
    tp: 0,
    triggeredSegs: new Set<string>(),
    hairdryerDiscounts: 0,
    playedThisSeg: 0,
    usedInSeg: new Set<string>(),
    lastOppGoals: 0,
    lastSubsUsed: 0,
    subMinsDone: [],
  };
}

function stepSideSegmentAndRelics(
  engine: MatchEngine,
  side: TeamSide,
  rs: SideRuntimeState,
  minute: number,
  allowSubsForUserSide: boolean
) {
  const st = engine.getState();
  const oppSide: TeamSide = side === 'home' ? 'away' : 'home';
  const myScore = side === 'home' ? st.homeScore : st.awayScore;
  const oppScore = side === 'home' ? st.awayScore : st.homeScore;
  const rel = rs.rt.relicLevels;

  // On concede -> comeback_gene TP + Lv.2/3 boost (mirrors MatchDayScreen.ts L1476-1499)
  if (oppScore > rs.lastOppGoals) {
    rs.lastOppGoals = oppScore;
    if (rel.comeback_gene && myScore < oppScore) {
      const cgLv = rel.comeback_gene;
      rs.tp += cgLv >= 3 ? 2 : 1;
      if (cgLv >= 2) {
        engine.applyCommandCard(side, {
          id: 'relic_comeback_gene_boost',
          name: '逆转基因',
          durationMinutes: 12,
          targetLine: 'ALL',
          composureDelta: cgLv >= 3 ? 6 : 4,
          shootingDelta: cgLv >= 3 ? 6 : 0,
        });
      }
    }
  }

  // On sub -> super_bench TP + Lv.2/3 boost (mirrors MatchDayScreen.ts L1589-1608)
  const subsUsedNow = side === 'home' ? st.homeSubsUsed : st.awaySubsUsed;
  if (subsUsedNow > rs.lastSubsUsed) {
    const diff = subsUsedNow - rs.lastSubsUsed;
    rs.lastSubsUsed = subsUsedNow;
    if (rel.super_bench) {
      const sbLv = rel.super_bench;
      if (sbLv >= 3 || minute >= 45) {
        rs.tp += diff;
        if (sbLv >= 2) {
          engine.applyCommandCard(side, {
            id: 'relic_super_bench_boost',
            name: '超级替补席',
            durationMinutes: 10,
            targetLine: 'ATT',
            shootingDelta: 4,
          });
        }
      }
    }
  }

  // Symmetric user-side realistic substitutions at 62' / 74' / 82' if MatchEngine auto-sub skips userTeamSide
  if (allowSubsForUserSide) {
    const subTimes = [62, 74, 82];
    for (const sm of subTimes) {
      if (minute >= sm && !rs.subMinsDone.includes(sm)) {
        rs.subMinsDone.push(sm);
        const subs = side === 'home' ? st.homeSubs : st.awaySubs;
        if (subs.length > 0) {
          const tired = st.players
            .filter(p => p.team === side && p.role !== 'GK' && !p.redCard)
            .sort((a, b) => a.fitness - b.fitness)[0];
          if (tired && tired.fitness < 82) {
            const sameLine = subs.find(sb => lineOfRole(sb.role) === lineOfRole(tired.role)) ?? subs[0];
            engine.substitute(side, tired.id, sameLine.id);
          }
        }
      }
    }
  }

  // 4 checkpoints: s1 (1'), s2 (22'), s3 (46'), s4 (71')
  const seg = minute >= 71 ? 's4' : minute >= 46 ? 's3' : minute >= 22 ? 's2' : 's1';
  if (!rs.triggeredSegs.has(seg) && rs.rt.cardPlan.length > 0) {
    const isFirst = rs.triggeredSegs.size === 0;
    rs.triggeredSegs.add(seg);
    const carry = isFirst ? 0 : Math.min(rs.rt.maxCarryTp, rs.tp);
    const richLv = rel.rich_budget ?? 0;
    rs.tp = carry + rs.rt.checkpointTpBase + (isFirst && richLv === 2 ? 1 : 0);
    rs.playedThisSeg = 0;
    rs.usedInSeg.clear();

    if (seg === 's3' && rel.hairdryer) {
      const hdLv = rel.hairdryer;
      rs.hairdryerDiscounts = hdLv >= 3 ? 2 : 1;
      engine.applyCommandCard(side, {
        id: 'relic_hairdryer_heal',
        name: '弗格森吹风机',
        durationMinutes: hdLv >= 2 ? 12 : 2,
        targetLine: 'ALL',
        fitnessInstantDelta: hdLv >= 3 ? 14 : hdLv === 2 ? 10 : 6,
        shootingDelta: hdLv >= 3 ? 6 : hdLv === 2 ? 4 : 0,
      });
    }
    if (seg === 's4' && rel.clutch_clock) {
      const ccLv = rel.clutch_clock;
      if (ccLv >= 3 || myScore <= oppScore) {
        if (ccLv >= 2) rs.tp += 1;
        const boost = ccLv >= 3 ? 14 : ccLv === 2 ? 12 : 8;
        engine.applyCommandCard(side, {
          id: 'relic_clutch_clock',
          name: '压哨绝杀时钟',
          durationMinutes: 18,
          targetLine: 'ALL',
          shootingDelta: boost,
          paceDelta: boost,
          mechanic: 'blood_frenzy',
        });
      }
    }

    // Play affordable cards up to maxPlaysPerSegment
    const boardLv = rel.board_expand ?? 0;
    for (let attempt = 0; attempt < rs.rt.cardPlan.length && rs.playedThisSeg < rs.rt.maxPlaysPerSegment; attempt++) {
      const card = rs.rt.cardPlan[attempt];
      if (rs.usedInSeg.has(card.id)) continue;
      let cost = card.baseCost;
      if (card.enchant === 'fergie_time' && seg === 's4') cost = Math.max(0, cost - 1);
      if (seg === 's3' && rs.hairdryerDiscounts > 0) cost = Math.max(0, cost - 1);
      if (boardLv >= 2 && rs.playedThisSeg >= 2) cost = Math.max(0, cost - 1);
      if (rs.tp >= cost) {
        rs.tp -= cost;
        if (seg === 's3' && rs.hairdryerDiscounts > 0) rs.hairdryerDiscounts--;
        rs.playedThisSeg++;
        rs.usedInSeg.add(card.id);
        engine.applyCommandCard(side, card.effect);
      }
    }
  }
}

export interface MatchSummaryStats {
  matches: number;
  homeWins: number;
  draws: number;
  awayWins: number;
  homeGoals: number;
  awayGoals: number;
  homeXg: number;
  awayXg: number;
  homeShots: number;
  awayShots: number;
  homePossSum: number;
  awayPossSum: number;
  homeFit90Sum: number;
  awayFit90Sum: number;
  homeWingGoals: number;
  awayWingGoals: number;
  homeSetPenGoals: number;
  awaySetPenGoals: number;
  skillTriggers: number;
  nanCount: number;
}

function emptyMatchStats(): MatchSummaryStats {
  return {
    matches: 0,
    homeWins: 0,
    draws: 0,
    awayWins: 0,
    homeGoals: 0,
    awayGoals: 0,
    homeXg: 0,
    awayXg: 0,
    homeShots: 0,
    awayShots: 0,
    homePossSum: 0,
    awayPossSum: 0,
    homeFit90Sum: 0,
    awayFit90Sum: 0,
    homeWingGoals: 0,
    awayWingGoals: 0,
    homeSetPenGoals: 0,
    awaySetPenGoals: 0,
    skillTriggers: 0,
    nanCount: 0,
  };
}

function simulateSingleMatch(homeSpec: BuildSpec, awaySpec: BuildSpec, acc: MatchSummaryStats) {
  const homeRt = buildCompiledSetup('Home', homeSpec);
  const awayRt = buildCompiledSetup('Away', awaySpec);
  const engine = new MatchEngine(homeRt.setup, awayRt.setup);
  if (homeSpec.stage === 'none' && awaySpec.stage === 'none') {
    engine.simulateMatch();
  } else {
    const hState = initSideRuntime(homeRt);
    const aState = initSideRuntime(awayRt);
    const userSide: TeamSide | null = (homeRt.setup.equippedSkills?.length ?? 0) > 0 || (homeRt.setup.v6PassiveHooks?.length ?? 0) > 0 ? 'home' : null;

    let guard = 0;
    while (engine.getState().phase !== 'full_time' && guard < 3000) {
      guard++;
      const st = engine.getState();
      stepSideSegmentAndRelics(engine, 'home', hState, st.minute, userSide === 'home');
      stepSideSegmentAndRelics(engine, 'away', aState, st.minute, userSide === 'away');
      if (st.activeSkillPrompt && userSide) {
        const res = engine.triggerActiveSkill(userSide, st.activeSkillPrompt.skillId);
        if (res.ok) acc.skillTriggers++;
      }
      engine.step();
    }
  }

  const fin = engine.getState();
  acc.matches++;
  if (!Number.isFinite(fin.homeScore) || !Number.isFinite(fin.awayScore)) acc.nanCount++;
  if (fin.homeScore > fin.awayScore) acc.homeWins++;
  else if (fin.homeScore === fin.awayScore) acc.draws++;
  else acc.awayWins++;

  acc.homeGoals += fin.homeScore;
  acc.awayGoals += fin.awayScore;
  acc.homeXg += fin.stats.home.xG ?? 0;
  acc.awayXg += fin.stats.away.xG ?? 0;
  acc.homeShots += fin.stats.home.shots ?? 0;
  acc.awayShots += fin.stats.away.shots ?? 0;
  acc.homePossSum += fin.stats.home.possessionPct ?? 50;
  acc.awayPossSum += fin.stats.away.possessionPct ?? 50;

  const hg = fin.stats.home.attackGoalPatterns ?? {};
  const ag = fin.stats.away.attackGoalPatterns ?? {};
  acc.homeWingGoals += (hg.byline_cross ?? 0) + (hg.early_cross ?? 0) + (hg.cutback ?? 0);
  acc.awayWingGoals += (ag.byline_cross ?? 0) + (ag.early_cross ?? 0) + (ag.cutback ?? 0);
  acc.homeSetPenGoals += (hg.set_piece ?? 0) + (hg.penalty ?? 0);
  acc.awaySetPenGoals += (ag.set_piece ?? 0) + (ag.penalty ?? 0);

  let hFit = 0, hCnt = 0, aFit = 0, aCnt = 0;
  for (const p of fin.players) {
    if (p.role === 'GK') continue;
    if (p.team === 'home') { hFit += p.fitness; hCnt++; }
    else { aFit += p.fitness; aCnt++; }
  }
  acc.homeFit90Sum += hFit / Math.max(1, hCnt);
  acc.awayFit90Sum += aFit / Math.max(1, aCnt);
}

export function runSmokeAssertions() {
  const checkedFusions: string[] = [];
  for (const f of V6_FUSION_KEYSTONES) {
    const rt = buildCompiledSetup('Check', {
      formation: SYS_DEFAULT_FORMATION[f.system],
      style: f.style,
      stage: 'late',
      includeFusion: true,
      includeSeal: true,
      withSkills: true,
      relics: [{ id: 'home_crowd', lv: 1 }],
    });
    if (!rt.alignedFusionIds.includes(f.id)) {
      throw new Error('Fusion alignment failed for ' + f.id);
    }
    checkedFusions.push(f.id);
  }
  // Check lineStatDeltas applied for home_crowd (composure +2, pace +1) and captain_armband
  const baseTeam = makeTeam('Base', '4-3-3', 'balanced', 72, 100);
  const crowdRt = buildCompiledSetup('Crowd', {
    formation: '4-3-3',
    style: 'balanced',
    stage: 'passives_only',
    includeFusion: false,
    includeSeal: false,
    withSkills: false,
    relics: [{ id: 'home_crowd', lv: 3 }],
  });
  // passives_only adds balanced passives + home_crowd Lv.3 (+6 composure, +3 pace, +2 passing)
  if (crowdRt.setup.players[0].attributes.composure <= baseTeam.players[0].attributes.composure) {
    throw new Error('lineStatDeltas not applied to players');
  }
  return { ok: true, alignedFusionsCount: checkedFusions.length };
}

export interface MatchBatchJob {
  stage: string;
  jobId: string;
  homeSpec: BuildSpec;
  awaySpec: BuildSpec;
  matches: number;
  swapSides?: boolean;
  meta?: Record<string, unknown>;
}

export function executeMatchBatchJob(job: MatchBatchJob) {
  const fwd = emptyMatchStats();
  const rev = emptyMatchStats();
  if (job.swapSides) {
    const halfA = Math.ceil(job.matches / 2);
    const halfB = job.matches - halfA;
    for (let i = 0; i < halfA; i++) simulateSingleMatch(job.homeSpec, job.awaySpec, fwd);
    for (let i = 0; i < halfB; i++) simulateSingleMatch(job.awaySpec, job.homeSpec, rev);
  } else {
    for (let i = 0; i < job.matches; i++) simulateSingleMatch(job.homeSpec, job.awaySpec, fwd);
  }
  return {
    stage: job.stage,
    jobId: job.jobId,
    meta: job.meta ?? {},
    fwd,
    rev,
  };
}

// ==================== L3 Pool Batch (18 opponent pool uniform comparison) ====================
export interface AblationJob {
  stage: 'L3';
  jobId: string;
  factorGroup: string;
  factorId: string;
  factorLabel: string;
  perAnchorMatches: number;
  specOverride: Partial<BuildSpec>;
  fixedStyle?: TacticalStyle;
  fixedFormation?: FormationName;
}

export function executeAblationJob(job: AblationJob) {
  const acc = emptyMatchStats();
  const oppAcc = emptyMatchStats();
  const styles = job.fixedStyle ? [job.fixedStyle] : STYLES;
  const systems: DefenseSystem[] = job.fixedFormation ? [getDefenseSystem(job.fixedFormation)] : SYSTEMS;

  let oppIdx = 0;
  for (const st of styles) {
    for (const sys of systems) {
      const form = job.fixedFormation ?? SYS_DEFAULT_FORMATION[sys];
      for (let m = 0; m < job.perAnchorMatches; m++) {
        const oppSt = STYLES[(oppIdx + m) % STYLES.length];
        const oppSys = SYSTEMS[Math.floor((oppIdx + m) / STYLES.length) % SYSTEMS.length];
        const oppForm = SYS_DEFAULT_FORMATION[oppSys];
        const homeSpec: BuildSpec = {
          formation: form,
          style: st,
          baseCA: 72,
          stage: 'passives_only',
          includeFusion: false,
          includeSeal: false,
          withSkills: true,
          ...job.specOverride,
        };
        const awaySpec: BuildSpec = {
          formation: oppForm,
          style: oppSt,
          baseCA: 72,
          stage: 'passives_only',
          includeFusion: false,
          includeSeal: false,
          withSkills: false,
        };
        simulateSingleMatch(homeSpec, awaySpec, acc);
        oppIdx++;
      }
    }
  }
  return {
    stage: 'L3',
    jobId: job.jobId,
    factorGroup: job.factorGroup,
    factorId: job.factorId,
    factorLabel: job.factorLabel,
    stats: acc,
  };
}

// ==================== L4A: Post-Match 3-Choose-1 Dealing Distribution Audit ====================
export function executeDealAudit(samplesPerCombo: number) {
  const tiers = [7, 6, 5, 4, 3, 2, 1];
  const cadences: Array<{ name: string; round: number; winless: number; isMilestone: boolean }> = [
    { name: 'normal', round: 2, winless: 0, isMilestone: false },
    { name: 'focus', round: 8, winless: 0, isMilestone: false },
    { name: 'crisis', round: 7, winless: 3, isMilestone: false },
    { name: 'milestone', round: 11, winless: 0, isMilestone: true },
  ];

  const summary: Record<string, {
    deals: number;
    rarityCounts: Record<string, number>;
    sameRarityDeals: number;
    twoROneEDeals: number;
    uniquePillarDeals: number;
    pillarCounts: Record<string, number>;
    categoryCounts: Record<string, number>;
    rogueKindCounts: Record<string, number>;
  }> = {};

  const mgr = new LeagueManager();
  mgr.markPrologueCompleted();
  mgr.startNewSeason({ clubId: 'club_star', customName: '发牌审计', formation: '4-3-3', style: 'balanced' });
  mgr.autoCompleteDraft();
  mgr.confirmInitialDraft();
  const baseState = mgr.getState();
  const club = mgr.getUserClub();
  const ast = mgr.getV6Astrolabe();
  const rogue = mgr.getV6SeasonRogue();

  for (const tier of tiers) {
    for (const c of cadences) {
      const key = 'T' + tier + '_' + c.name;
      const entry = {
        deals: 0,
        rarityCounts: { common: 0, rare: 0, epic: 0 } as Record<string, number>,
        sameRarityDeals: 0,
        twoROneEDeals: 0,
        uniquePillarDeals: 0,
        pillarCounts: {} as Record<string, number>,
        categoryCounts: {} as Record<string, number>,
        rogueKindCounts: {} as Record<string, number>,
      };
      for (let i = 0; i < samplesPerCombo; i++) {
        const opts = dealDirectPostMatchOptions({
          state: baseState,
          club,
          ast,
          rogue,
          metaLevels: baseState.metaLevels,
          tier,
          bestTier: tier,
          round: c.round,
          season: 1,
          won: c.winless === 0,
          winlessStreak: c.winless,
          isMilestone: c.isMilestone,
          funds: 600,
          prepActionsLeft: 2,
        });
        entry.deals++;
        const rSet = new Set(opts.map(o => o.rarity));
        if (rSet.size === 1) entry.sameRarityDeals++;
        if (
          opts.filter(o => o.rarity === 'rare').length === 2 &&
          opts.filter(o => o.rarity === 'epic').length === 1
        ) {
          entry.twoROneEDeals++;
        }
        const pSet = new Set(opts.map(o => o.pillar ?? 'unknown'));
        if (pSet.size === opts.length) entry.uniquePillarDeals++;
        for (const o of opts) {
          entry.rarityCounts[o.rarity] = (entry.rarityCounts[o.rarity] ?? 0) + 1;
          const p = o.pillar ?? 'unknown';
          entry.pillarCounts[p] = (entry.pillarCounts[p] ?? 0) + 1;
          entry.categoryCounts[o.category] = (entry.categoryCounts[o.category] ?? 0) + 1;
          if (o.v6RogueReward?.kind) {
            const rk = o.v6RogueReward.kind;
            entry.rogueKindCounts[rk] = (entry.rogueKindCounts[rk] ?? 0) + 1;
          }
        }
      }
      summary[key] = entry;
    }
  }
  return summary;
}

// ==================== L4B: Full-Season 3-Choose-1 Policy Bot Simulation ====================
export type RewardPolicy = 'pillar1_build' | 'pillar2_growth_ops' | 'pillar3_risk' | 'balanced_smart' | 'random';

export interface SeasonBotJob {
  stage: 'L4B';
  jobId: string;
  tier: number;
  policy: RewardPolicy;
  style: TacticalStyle;
  formation: FormationName;
}

function autoSpendAstrolabe(mgr: LeagueManager, formation: FormationName, style: TacticalStyle) {
  const ast = mgr.getV6Astrolabe();
  const sysKey = getDefenseSystem(formation);
  const stylePassives = V6_STYLE_PASSIVES.filter(p => p.style === style);
  const sysPassives = V6_SYSTEM_PASSIVES.filter(p => p.system === sysKey);
  const styleDirs = V6_DIRECTIVES.filter(d => d.source === 'style' && d.style === style);
  const styleSkills = V6_ACTIVE_SKILLS.filter(s => s.source === 'style' && s.style === style);
  const fusion = V6_FUSION_KEYSTONES.find(f => f.system === sysKey && f.style === style);

  let guard = 0;
  while (mgr.getState().metaPointsTotal > 0 && guard < 25) {
    guard++;
    let progressed = false;
    for (const p of stylePassives) {
      if (!ast.unlockedPassives.includes(p.id) && mgr.unlockV6Passive(p.id).ok) { progressed = true; break; }
    }
    if (progressed) continue;
    for (const p of sysPassives) {
      if (!ast.unlockedPassives.includes(p.id) && mgr.unlockV6Passive(p.id).ok) { progressed = true; break; }
    }
    if (progressed) continue;
    for (const d of styleDirs) {
      if (!ast.unlockedDirectives.includes(d.id) && mgr.unlockV6Directive(d.id).ok) { progressed = true; break; }
    }
    if (progressed) continue;
    for (const s of styleSkills) {
      if (!ast.unlockedSkills.includes(s.id) && mgr.unlockV6Skill(s.id).ok) { progressed = true; break; }
    }
    if (progressed) continue;
    if (fusion && !ast.unlockedFusions.includes(fusion.id) && mgr.unlockV6Fusion(fusion.id).ok) { progressed = true; continue; }
    break;
  }
}

function scoreOptionSmart(opt: any, club: any, funds: number): number {
  const rarityBonus = opt.rarity === 'epic' ? 30 : opt.rarity === 'rare' ? 16 : 6;
  const tiredCount = club.squad.filter((p: any) => (p.fitness ?? 100) < 75 || p.strainWarning).length;
  if (opt.v6RogueReward) {
    const k = opt.v6RogueReward.kind;
    if (k === 'relic' || k === 'overclock_dir' || k === 'overload_skill' || k === 'borrow_fusion') return 55 + rarityBonus;
    if (k === 'enchant') return 42 + rarityBonus;
    return 24 + rarityBonus;
  }
  if (opt.opsReward?.kind === 'medical' && tiredCount >= 2) return 58;
  if (opt.opsReward?.kind === 'funds' && funds < 220) return 50;
  if (opt.category === 'season_perk') return 48;
  if (opt.category === 'player') return 44;
  if (opt.statBoost || opt.category === 'trait_forge' || opt.chemReward) return 32 + rarityBonus;
  if (opt.interactiveEvent) return 34 + rarityBonus;
  if (opt.dynamicContract) return funds > 280 ? 30 + rarityBonus : 14;
  if (opt.category === 'gamble') return 22 + rarityBonus;
  return 20 + rarityBonus;
}

function choosePostMatchOption(options: any[], policy: RewardPolicy, club: any, funds: number): any {
  if (options.length === 0) return null;
  if (policy === 'random') {
    return options[Math.floor(Math.random() * options.length)];
  }
  if (policy === 'pillar1_build') {
    return options.find(o => o.pillar === 'build' || o.v6RogueReward || o.delayedTagReward) ?? options[0];
  }
  if (policy === 'pillar2_growth_ops') {
    return options.find(o => o.pillar === 'growth' || o.pillar === 'ops' || o.opsReward || o.statBoost || o.category === 'player' || o.category === 'season_perk') ?? options[0];
  }
  if (policy === 'pillar3_risk') {
    return options.find(o => o.pillar === 'risk' || o.interactiveEvent || o.dynamicContract || o.category === 'gamble') ?? options[options.length - 1];
  }
  // balanced_smart
  let best = options[0];
  let bestScore = -1e9;
  for (const o of options) {
    const sc = scoreOptionSmart(o, club, funds);
    if (sc > bestScore) { bestScore = sc; best = o; }
  }
  return best;
}

export function executeSeasonBotJob(job: SeasonBotJob) {
  const mgr = new LeagueManager();
  mgr.markPrologueCompleted();
  mgr.startNewSeason({ clubId: 'club_star', customName: 'BotClub', formation: job.formation, style: job.style });

  // Jump cleanly to target tier with realistic starting infrastructure for that tier
  if (job.tier !== 7) {
    const st = mgr.getState();
    const metaLv = job.tier <= 1 ? 6 : job.tier <= 4 ? 3 : 0;
    const ml = createDefaultMetaLevels();
    for (const k of Object.keys(ml)) (ml as any)[k] = metaLv;
    st.metaLevels = ml;
    const pyr = st.leaguePyramid;
    if (pyr && pyr[7] && pyr[job.tier]) {
      const uIdx = pyr[7].findIndex(e => e.id === 'club_star');
      if (uIdx >= 0) {
        const uEnt = pyr[7].splice(uIdx, 1)[0];
        const swapEnt = pyr[job.tier].pop();
        pyr[job.tier].unshift(uEnt);
        if (swapEnt) pyr[7].push(swapEnt);
      }
    }
    st.currentTier = job.tier;
    st.bestTierReached = job.tier;
    st.persistentSquad = undefined;
    st.clubRoster = undefined;
    st.metaPointsTotal = job.tier <= 1 ? 26 : 14;
    mgr.startNewSeason(
      { clubId: 'club_star', customName: 'BotClub', formation: job.formation, style: job.style },
      job.formation,
      job.style,
      true
    );
    const ast = mgr.getV6Astrolabe();
    alignAstrolabe(ast, job.style, getDefenseSystem(job.formation));
  }

  mgr.autoCompleteDraft();
  mgr.confirmInitialDraft();
  mgr.getState().clubRoster = JSON.parse(JSON.stringify(mgr.getUserClub().squad));
  autoSpendAstrolabe(mgr, job.formation, job.style);

  let roundsPlayed = 0;
  let picksTotal = 0;
  let picksPillar1 = 0;
  let picksPillar2 = 0;
  let picksPillar3 = 0;
  let memoryPicked = 0;
  let contractPicked = 0;
  let gamblePicked = 0;
  let gambleJackpot = 0;
  let gambleBackfire = 0;
  let nanCount = 0;
  let loopGuard = 0;

  while (loopGuard < 80) {
    loopGuard++;
    const st = mgr.getState();
    if (st.phase === 'SEASON_END') break;
    if (st.phase === 'WINTER_WINDOW') {
      const cw = mgr.closeWinterWindow();
      if (!cw.ok) {
        mgr.signFreeAcademyFill(true);
        const cw2 = mgr.closeWinterWindow();
        if (!cw2.ok) break;
      }
      continue;
    }
    const fx = mgr.getUserCurrentFixture();
    if (!fx) break;

    autoSpendAstrolabe(mgr, job.formation, job.style);
    const out = mgr.simulateUserRound();
    if (!out.ok) break;
    roundsPlayed++;

    let rwGuard = 0;
    while (mgr.getState().pendingPostMatchReward && !mgr.getState().pendingPostMatchReward!.completed && rwGuard < 6) {
      rwGuard++;
      const rw = mgr.getState().pendingPostMatchReward!;
      const pickedSet = new Set(rw.pickedOptionIds ?? []);
      const avail = (rw.options ?? []).filter(o => !pickedSet.has(o.id));
      if (avail.length === 0) break;

      const uClub = mgr.getUserClub();
      let chosen = choosePostMatchOption(avail, job.policy, uClub, mgr.getState().clubFunds ?? 0);
      if (!chosen) chosen = avail[0];

      const tryApplyOption = (opt: any): boolean => {
        if (opt.interactiveEvent) {
          const choices = opt.interactiveEvent.choices ?? [];
          const pickChoice = choices[Math.floor(Math.random() * choices.length)]?.key ?? 'A';
          const evRes = mgr.resolvePostMatchEventChoice(opt.id, pickChoice);
          if (evRes.ok) {
            memoryPicked++;
            return true;
          }
          return false;
        }
        let res = mgr.applyPostMatchRewardOption(opt.id);
        if (res.needsTarget) {
          const targetId =
            opt.category === 'player'
              ? [...uClub.squad].sort((a, b) => a.ca - b.ca)[0]?.id
              : opt.roleConversion
              ? (uClub.squad.find(p => p.role !== 'GK') ?? uClub.squad[0])?.id
              : uClub.squad[0]?.id;
          if (targetId) {
            res = mgr.applyPostMatchRewardOption(opt.id, targetId);
          }
        }
        if (res.ok) {
          if (opt.dynamicContract) contractPicked++;
          if (opt.category === 'gamble') {
            gamblePicked++;
            if (res.gambleTier === 'jackpot') gambleJackpot++;
            else if (res.gambleTier === 'negative') gambleBackfire++;
          }
          return true;
        }
        return false;
      };

      let applied = tryApplyOption(chosen);
      if (!applied) {
        // Fallback to any applicable option (e.g., contract cost unaffordable)
        for (const fallback of avail) {
          if (fallback.id === chosen.id) continue;
          if (tryApplyOption(fallback)) {
            chosen = fallback;
            applied = true;
            break;
          }
        }
      }
      if (!applied) break;

      picksTotal++;
      if (chosen.pillar === 'build') picksPillar1++;
      else if (chosen.pillar === 'growth' || chosen.pillar === 'ops') picksPillar2++;
      else if (chosen.pillar === 'risk') picksPillar3++;
    }
  }

  const finState = mgr.getState();
  const uClub = mgr.getUserClub();
  const rogue = mgr.getV6SeasonRogue();
  const standings = mgr.getStandings();
  const rank = Math.max(1, standings.findIndex(r => r.isUser) + 1);
  const userRow = standings[rank - 1];
  const pts = userRow?.points ?? 0;
  const played = Math.max(1, userRow?.played ?? 1);
  const avgCA = uClub.squad.reduce((s, p) => s + p.ca, 0) / Math.max(1, uClub.squad.length);
  const avgFit = uClub.squad.reduce((s, p) => s + (p.fitness ?? 100), 0) / Math.max(1, uClub.squad.length);
  const injuredCnt = uClub.squad.filter(p => (p.injuredRounds ?? 0) > 0).length;
  for (const p of uClub.squad) {
    if (!Number.isFinite(p.ca) || !Number.isFinite(p.fitness ?? 100)) nanCount++;
  }
  const relicCount = rogue.seasonRelics.length;
  const relicLvSum = rogue.seasonRelics.reduce((s, id) => s + getRelicLevel(rogue, id), 0);
  const tierInfoCount = finState.clubs.length;
  const promoted = job.tier > 1 ? rank <= 2 : rank === 1;
  const relegated = job.tier < 7 ? rank >= tierInfoCount - 1 : false;

  return {
    stage: 'L4B',
    jobId: job.jobId,
    tier: job.tier,
    policy: job.policy,
    style: job.style,
    roundsPlayed,
    rank,
    totalClubs: tierInfoCount,
    points: pts,
    ppg: +(pts / played).toFixed(3),
    wins: userRow?.won ?? 0,
    draws: userRow?.drawn ?? 0,
    losses: userRow?.lost ?? 0,
    gf: userRow?.gf ?? 0,
    ga: userRow?.ga ?? 0,
    gd: userRow?.gd ?? 0,
    promoted,
    champion: rank === 1,
    relegated,
    endFunds: finState.clubFunds ?? 0,
    endMetaPoints: finState.metaPointsTotal ?? 0,
    endAvgCA: +avgCA.toFixed(2),
    endAvgFit: +avgFit.toFixed(1),
    endInjuredCnt: injuredCnt,
    relicCount,
    relicAvgLv: relicCount > 0 ? +(relicLvSum / relicCount).toFixed(2) : 0,
    enchantsCount: Object.keys(rogue.directiveEnchants ?? {}).length,
    perksCount: (uClub.perks ?? []).length,
    picksTotal,
    picksPillar1,
    picksPillar2,
    picksPillar3,
    memoryPicked,
    contractPicked,
    gamblePicked,
    gambleJackpot,
    gambleBackfire,
    nanCount,
  };
}
`;

function loadWorkerApi(code) {
  const modExports = {};
  const modObj = { exports: modExports };
  new Function('exports', 'require', 'module', code)(modExports, require, modObj);
  return modObj.exports;
}

async function runPool(code, tasks, numWorkers, label) {
  const results = new Array(tasks.length);
  let nextIdx = 0;
  let completed = 0;
  const t0 = Date.now();
  const reportEvery = Math.max(1, Math.floor(tasks.length / 12));

  await Promise.all(
    Array.from({ length: numWorkers }, () => new Promise((resolve, reject) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { code } });
      w.on('message', (msg) => {
        if (msg.idx !== undefined) {
          results[msg.idx] = msg.res;
          completed++;
          if (completed % reportEvery === 0 || completed === tasks.length) {
            const sec = ((Date.now() - t0) / 1000).toFixed(1);
            const pct = ((completed / tasks.length) * 100).toFixed(0);
            console.log(`  [${label}] ${completed}/${tasks.length} batches (${pct}%) - ${sec}s`);
          }
        }
        if (nextIdx < tasks.length) {
          const idx = nextIdx++;
          w.postMessage({ idx, task: tasks[idx] });
        } else {
          w.postMessage({ done: true });
        }
      });
      w.on('exit', () => resolve());
      w.on('error', reject);
      if (nextIdx < tasks.length) {
        const idx = nextIdx++;
        w.postMessage({ idx, task: tasks[idx] });
      } else {
        w.postMessage({ done: true });
      }
    }))
  );
  return results;
}

if (isMainThread) {
  const args = parseArgs(process.argv.slice(2));
  fs.mkdirSync(args.outDir, { recursive: true });

  console.log(`Bundling TS modules via esbuild...`);
  const { buildSync } = require(path.join(ROOT, 'node_modules/esbuild'));
  const res = buildSync({
    stdin: { contents: WORKER_TS, resolveDir: ROOT, loader: 'ts' },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
  });
  const code = res.outputFiles[0].text;
  const api = loadWorkerApi(code);

  // Hard sanity assertion before launching workers
  const smoke = api.runSmokeAssertions();
  console.log(`Sanity check passed: alignedFusions=${smoke.alignedFusionsCount}, lineStatDeltas=OK`);

  const meta = api.getCatalogMeta();
  fs.writeFileSync(path.join(args.outDir, 'catalog_meta.json'), JSON.stringify(meta, null, 2));

  const styles = meta.styles;
  const systems = meta.systems;
  const formations = meta.formations;
  const sysForm = { '4-back': '4-3-3', '3-back': '3-5-2', '5-back': '5-3-2' };

  // Build 18 fusion archetype list
  const archetypes = [];
  for (const sys of systems) {
    for (const st of styles) {
      archetypes.push({
        id: `${sys}|${st}`,
        system: sys,
        style: st,
        formation: sysForm[sys],
      });
    }
  }

  // Build 96 formation x style combos
  const combos96 = [];
  for (const fm of formations) {
    for (const st of styles) {
      combos96.push({
        id: `${fm}|${st}`,
        formation: fm,
        style: st,
      });
    }
  }

  const stageExists = (name) => {
    if (!args.resume) return false;
    const p = path.join(args.outDir, `stage_${name}.json`);
    if (!fs.existsSync(p)) return false;
    try {
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
      return !!parsed && parsed.quick === args.quick;
    } catch {
      return false;
    }
  };

  const writeStage = (name, payload) => {
    const p = path.join(args.outDir, `stage_${name}.json`);
    fs.writeFileSync(p, JSON.stringify({ stage: name, quick: args.quick, timestamp: new Date().toISOString(), ...payload }));
    console.log(`Saved checkpoint: ${path.relative(ROOT, p)}`);
  };

  console.log(`\n=== V6 Mega Balance Simulation (${args.quick ? 'QUICK SMOKE' : args.verify ? 'VERIFY CONTRAST' : 'DEEP FULL'} | workers=${args.workers} | stages=${args.stages.join(',')}) ===`);
  const globalT0 = Date.now();

  // ---------------- STAGE L1A: 18x18 Late Fusion Pairwise Matrix ----------------
  if (args.stages.includes('L1A') && !stageExists('L1A')) {
    const nPerPair = args.quick ? 2 : args.verify ? 40 : 120; // Full: 20,520 | Verify: 6,840 matches
    const tasks = [];
    for (let i = 0; i < archetypes.length; i++) {
      for (let j = i; j < archetypes.length; j++) {
        const A = archetypes[i];
        const B = archetypes[j];
        tasks.push({
          kind: 'matchBatch',
          job: {
            stage: 'L1A',
            jobId: `${A.id}__vs__${B.id}`,
            homeSpec: { formation: A.formation, style: A.style, baseCA: 72, stage: 'late', fusionBranch: 'A', includeFusion: true, includeSeal: true, withSkills: true },
            awaySpec: { formation: B.formation, style: B.style, baseCA: 72, stage: 'late', fusionBranch: 'A', includeFusion: true, includeSeal: true, withSkills: false },
            matches: nPerPair,
            swapSides: true,
            meta: { aId: A.id, bId: B.id, i, j },
          },
        });
      }
    }
    console.log(`\n[Stage L1A] 18x18 Fusion Pairwise Matrix (${tasks.length} pairs, ${tasks.length * nPerPair} matches)...`);
    const results = await runPool(code, tasks, args.workers, 'L1A');
    writeStage('L1A', { archetypes, nPerPair, results });
  } else if (args.stages.includes('L1A')) {
    console.log(`\n[Stage L1A] Skipped (checkpoint exists)`);
  }

  // ---------------- STAGE L1B: Progression Curve + 36 Branch A/B Comparison ----------------
  if (args.stages.includes('L1B') && !stageExists('L1B')) {
    const tasks = [];
    const nEarly = args.quick ? 2 : 8; // per opp (x18 = 144 per fusion -> wait: 18*18*7? No, 18 pairings against rotating 18 pool = 120 each -> 6 or 7 per opp, let's chunk per archetype against all 18 pool!)
    const nMid = args.quick ? 2 : 10;
    const nBranch = args.quick ? 2 : 11; // 11 * 18 = 198 per branch variant -> ~7,128 matches

    // Early & Mid progression curves for all 18 archetypes (unordered pairs, 50/50 home/away swap)
    for (const stage of ['early', 'mid']) {
      const nMatches = stage === 'early'
        ? (args.quick ? 2 : args.verify ? 6 : 16)
        : (args.quick ? 2 : args.verify ? 6 : 20);
      for (let i = 0; i < archetypes.length; i++) {
        for (let j = i; j < archetypes.length; j++) {
          const A = archetypes[i];
          const B = archetypes[j];
          tasks.push({
            kind: 'matchBatch',
            job: {
              stage: 'L1B',
              jobId: `prog|${stage}|${A.id}|vs|${B.id}`,
              homeSpec: {
                formation: A.formation, style: A.style, baseCA: 72,
                stage, fusionBranch: 'A', includeFusion: stage === 'mid', includeSeal: false, withSkills: true,
                relics: stage === 'mid' ? [{ id: 'home_crowd', lv: 1 }] : undefined,
              },
              awaySpec: {
                formation: B.formation, style: B.style, baseCA: 72,
                stage, fusionBranch: 'A', includeFusion: stage === 'mid', includeSeal: false, withSkills: false,
                relics: stage === 'mid' ? [{ id: 'home_crowd', lv: 1 }] : undefined,
              },
              matches: nMatches,
              swapSides: true,
              meta: { mode: 'progression', devStage: stage, aId: A.id, bId: B.id },
            },
          });
        }
      }
    }

    // 36 Branch A vs B at Late stage against standard 18 mid/late neutral pool (keep userSide=home fixed so A vs B comparison on identical field is pure!)
    const nPerBranchOpp = args.quick ? 1 : args.verify ? 5 : 11; // Full: 7,128 | Verify: 3,240 matches
    for (const A of archetypes) {
      for (const br of ['A', 'B']) {
        for (const B of archetypes) {
          tasks.push({
            kind: 'matchBatch',
            job: {
              stage: 'L1B',
              jobId: `branch|${A.id}|${br}|vs|${B.id}`,
              homeSpec: {
                formation: A.formation, style: A.style, baseCA: 72,
                stage: 'late', fusionBranch: br, includeFusion: true, includeSeal: true, withSkills: true,
              },
              awaySpec: {
                formation: B.formation, style: B.style, baseCA: 72,
                stage: 'late', fusionBranch: 'A', includeFusion: true, includeSeal: true, withSkills: false,
              },
              matches: nPerBranchOpp,
              swapSides: false,
              meta: { mode: 'branchAB', aId: A.id, branch: br, bId: B.id },
            },
          });
        }
      }
    }

    const totalL1BMatches = tasks.reduce((s, t) => s + t.job.matches, 0);
    console.log(`\n[Stage L1B] Progression Curves & 36 A/B Branches (${tasks.length} batches, ${totalL1BMatches} matches)...`);
    const results = await runPool(code, tasks, args.workers, 'L1B');
    writeStage('L1B', { archetypes, results });
  } else if (args.stages.includes('L1B')) {
    console.log(`\n[Stage L1B] Skipped (checkpoint exists)`);
  }

  // ---------------- STAGE L2A: True Full 96x96 Formation x Style Matrix ----------------
  if (args.stages.includes('L2A') && !stageExists('L2A')) {
    // 4,656 unordered pairs. In --quick mode, run diagonal + ring stride so all 96 combos appear (~288 pairs * 2 = 576 matches)
    const nPerPair = args.quick ? 2 : args.verify ? 6 : 20;
    const tasks = [];
    for (let i = 0; i < combos96.length; i++) {
      for (let j = i; j < combos96.length; j++) {
        if (args.quick && ((j - i) % 32 !== 0 && i !== j)) continue;
        const A = combos96[i];
        const B = combos96[j];
        tasks.push({
          kind: 'matchBatch',
          job: {
            stage: 'L2A',
            jobId: `${A.id}__vs__${B.id}`,
            homeSpec: { formation: A.formation, style: A.style, baseCA: 72, stage: 'none' },
            awaySpec: { formation: B.formation, style: B.style, baseCA: 72, stage: 'none' },
            matches: nPerPair,
            swapSides: true,
            meta: { aId: A.id, bId: B.id, i, j },
          },
        });
      }
    }
    const totalL2A = tasks.reduce((s, t) => s + t.job.matches, 0);
    console.log(`\n[Stage L2A] True 96x96 FormationxStyle Matrix (${tasks.length} pairs, ${totalL2A} matches)...`);
    const results = await runPool(code, tasks, args.workers, 'L2A');
    writeStage('L2A', { combos96, nPerPair, results });
  } else if (args.stages.includes('L2A')) {
    console.log(`\n[Stage L2A] Skipped (checkpoint exists)`);
  }

  // ---------------- STAGE L2B: +6 / -6 OVR Strength Gap Matchups ----------------
  if (args.stages.includes('L2B') && !stageExists('L2B')) {
    const tasks = [];
    const nStyleGap = args.quick ? 4 : 100; // 36 * 100 = 3,600 matches (Strong CA=75 vs Weak CA=69)
    const gapForms = ['4-3-3', '4-2-3-1', '3-5-2', '5-3-2'];
    for (const sA of styles) {
      for (const sB of styles) {
        // Split across 4 representative formations evenly
        const perForm = Math.max(1, Math.round(nStyleGap / gapForms.length));
        for (const fm of gapForms) {
          tasks.push({
            kind: 'matchBatch',
            job: {
              stage: 'L2B',
              jobId: `gap6|${sA}(75)|vs|${sB}(69)|${fm}`,
              homeSpec: { formation: fm, style: sA, baseCA: 75, stage: 'none' },
              awaySpec: { formation: fm, style: sB, baseCA: 69, stage: 'none' },
              matches: perForm,
              swapSides: true,
              meta: { mode: 'style_gap6', strongStyle: sA, weakStyle: sB, fm },
            },
          });
        }
      }
    }

    // 18 Fusions upset test (Underdog CA=66 vs CA=72 pool) & stomp test (Favorite CA=78 vs CA=72 pool)
    const nFusionGapPerOpp = args.quick ? 1 : 6; // 18 * 18 * 6? Wait 6 * 18 = 108 per archetype -> 18 * 108 * 2 = 3,888 matches
    for (const A of archetypes) {
      for (const [mode, myCA] of [['underdog_66v72', 66], ['favorite_78v72', 78]]) {
        for (const B of archetypes) {
          tasks.push({
            kind: 'matchBatch',
            job: {
              stage: 'L2B',
              jobId: `${mode}|${A.id}|vs|${B.id}`,
              homeSpec: { formation: A.formation, style: A.style, baseCA: myCA, stage: 'late', fusionBranch: 'A', includeFusion: true, includeSeal: true, withSkills: true },
              awaySpec: { formation: B.formation, style: B.style, baseCA: 72, stage: 'late', fusionBranch: 'A', includeFusion: true, includeSeal: true, withSkills: false },
              matches: nFusionGapPerOpp,
              swapSides: true,
              meta: { mode, aId: A.id, bId: B.id, myCA },
            },
          });
        }
      }
    }

    const totalL2B = tasks.reduce((s, t) => s + t.job.matches, 0);
    console.log(`\n[Stage L2B] +6/-6 OVR Gap & Upset Matrix (${tasks.length} batches, ${totalL2B} matches)...`);
    const results = await runPool(code, tasks, args.workers, 'L2B');
    writeStage('L2B', { archetypes, styles, results });
  } else if (args.stages.includes('L2B')) {
    console.log(`\n[Stage L2B] Skipped (checkpoint exists)`);
  }

  // ---------------- STAGE L3: Single-Factor Marginal Ablation ----------------
  if (args.stages.includes('L3') && !stageExists('L3')) {
    const perAnchor = args.quick ? 1 : args.verify ? 5 : 12; // 18 anchors * 12 = 216 (verify: 90) matches per variant
    const tasks = [];

    const pushAblation = (factorGroup, factorId, factorLabel, specOverride, extra = {}) => {
      tasks.push({
        kind: 'ablation',
        job: {
          stage: 'L3',
          jobId: `${factorGroup}|${factorId}`,
          factorGroup,
          factorId,
          factorLabel,
          perAnchorMatches: extra.perAnchor ?? perAnchor,
          specOverride,
          fixedStyle: extra.fixedStyle,
          fixedFormation: extra.fixedFormation,
        },
      });
    };

    // Baseline control (2x sample size for tighter baseline SE)
    pushAblation('baseline', 'control', '标准基线（无圣物/无附魔/无宗师印）', {}, { perAnchor: perAnchor * 2 });

    // 12 Relics x Lv.1 / Lv.2 / Lv.3
    for (const r of meta.relics) {
      for (const lv of [1, 2, 3]) {
        pushAblation('relic', `${r.id}_lv${lv}`, `${r.name} Lv.${lv}`, {
          relics: [{ id: r.id, lv }],
        });
      }
    }

    // 7 Directive Enchants
    for (const e of meta.enchants) {
      pushAblation('enchant', e.id, `附魔：${e.name}`, {
        enchantAll: e.id,
      });
    }

    // Overclock / Overload / Borrowed Fusion
    pushAblation('rogue_epic', 'overclock_2', '手牌超频 ×2 张', { overclockCount: 2 });
    pushAblation('rogue_epic', 'overload_skills', '主动技双支过载', { overloadSkills: true });
    pushAblation('rogue_epic', 'borrow_4_gp', '跨界借用：高位铁骑(4-back·gegenpress)', { borrowedFusion: { id: 'fuse_4_gp', branch: 'A' } });
    pushAblation('rogue_epic', 'borrow_4_pb', '跨界借用：全守反击链(4-back·park_bus)', { borrowedFusion: { id: 'fuse_4_pb', branch: 'A' } });
    pushAblation('rogue_epic', 'borrow_3_tt', '跨界借用：三中卫魔方(3-back·tiki_taka)', { borrowedFusion: { id: 'fuse_3_tt', branch: 'A' } });

    // 6 Mastery Seals (style-specific baseline vs +seal, 10x anchors across formations -> 180 or 240 matches)
    for (const s of meta.seals) {
      const sealMatches = args.quick ? 2 : args.verify ? 35 : 70; // 3 systems * 70 = 210 (verify: 105) matches each
      pushAblation('seal', `${s.style}_off`, `${s.style} 无宗师印对照`, { includeSeal: false }, { fixedStyle: s.style, perAnchor: sealMatches });
      pushAblation('seal', `${s.style}_on`, `${s.style} +${s.name}`, { includeSeal: true }, { fixedStyle: s.style, perAnchor: sealMatches });
    }

    // 6 Styles Left ATK Subtree vs Right DEF Subtree (66 matches * 3 systems = ~200 each)
    const subMatches = args.quick ? 2 : args.verify ? 30 : 66;
    for (const st of styles) {
      pushAblation('subtree', `${st}_atk`, `${st} 纯左攻子树`, { stage: 'atk_subtree' }, { fixedStyle: st, perAnchor: subMatches });
      pushAblation('subtree', `${st}_def`, `${st} 纯右守子树`, { stage: 'def_subtree' }, { fixedStyle: st, perAnchor: subMatches });
    }

    const estL3Matches = tasks.reduce((s, t) => {
      const anchors = (t.job.fixedStyle ? 1 : 6) * (t.job.fixedFormation ? 1 : 3);
      return s + anchors * t.job.perAnchorMatches;
    }, 0);
    console.log(`\n[Stage L3] Single-Factor Ablation (${tasks.length} configs, ${estL3Matches} matches)...`);
    const results = await runPool(code, tasks, args.workers, 'L3');
    writeStage('L3', { results });
  } else if (args.stages.includes('L3')) {
    console.log(`\n[Stage L3] Skipped (checkpoint exists)`);
  }

  // ---------------- STAGE L4: Post-Match 3-Choose-1 Distribution & Full Seasons ----------------
  if (args.stages.includes('L4') && !stageExists('L4')) {
    console.log(`\n[Stage L4] Dealing Distribution Audit + Full-Season 3-Choose-1 Policy Simulation...`);
    const dealAuditSamples = args.quick ? 50 : 400; // 7 * 4 * 400 = 11,200 deals
    const dealAudit = api.executeDealAudit(dealAuditSamples);

    const policies = ['pillar1_build', 'pillar2_growth_ops', 'pillar3_risk', 'balanced_smart', 'random'];
    const tiers = [7, 4, 1];
    const repeats = args.quick ? 1 : args.verify ? 8 : 12; // Full: 180 seasons | Verify: 120 seasons
    const tasks = [];
    for (const tier of tiers) {
      for (const policy of policies) {
        for (let r = 0; r < repeats; r++) {
          const st = styles[r % styles.length];
          const fm = ['4-3-3', '4-2-3-1', '3-5-2', '5-3-2'][Math.floor(r / styles.length) % 4];
          tasks.push({
            kind: 'seasonBot',
            job: {
              stage: 'L4B',
              jobId: `T${tier}|${policy}|${r}`,
              tier,
              policy,
              style: st,
              formation: fm,
            },
          });
        }
      }
    }
    console.log(`  L4A dealAudit done (${dealAuditSamples * 28} deals). Running L4B (${tasks.length} full seasons)...`);
    const seasonResults = await runPool(code, tasks, args.workers, 'L4B');
    writeStage('L4', { dealAuditSamples, dealAudit, seasonResults });
  } else if (args.stages.includes('L4')) {
    console.log(`\n[Stage L4] Skipped (checkpoint exists)`);
  }

  const totalSec = ((Date.now() - globalT0) / 1000).toFixed(1);
  console.log(`\nAll requested stages complete in ${totalSec}s! Outputs in ${path.relative(ROOT, args.outDir)}`);
} else {
  const api = loadWorkerApi(workerData.code);
  parentPort.on('message', (msg) => {
    if (msg.done) process.exit(0);
    const t = msg.task;
    let res;
    if (t.kind === 'matchBatch') res = api.executeMatchBatchJob(t.job);
    else if (t.kind === 'ablation') res = api.executeAblationJob(t.job);
    else if (t.kind === 'seasonBot') res = api.executeSeasonBotJob(t.job);
    else throw new Error('Unknown task kind: ' + t.kind);
    parentPort.postMessage({ idx: msg.idx, res });
  });
}
