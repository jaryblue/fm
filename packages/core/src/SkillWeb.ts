/**
 * 教练「三大防线体系 × 16 阵型 × 六大战术流派」百节点融合技能星图 (共 124 节点)
 * - 支持极坐标自动拓扑、双向连通校验、体系共鸣(×2)与 MatchEngine 行为修正因子输出
 */

import { getDefenseSystem } from '../../engine/src/formations';
import {
  ActiveLegendaryAspect,
  ActiveSkillSituation,
  CommandCardEffect,
  DefenseSystem,
  EquippedActiveSkill,
  FormationName,
  PerkSkillSynergyFlags,
  PlayerRole,
  SkillBranchChoice,
  SkillInstantAction,
  SkillMutationTag,
  SkillVfxTheme,
  TacticalMods,
  TacticalStyle,
} from '../../engine/src/types';
import { t } from './i18n';

export type SkillNodeKind =
  | 'origin'
  | 'formation'
  | 'fusion'
  | 'keystone'
  | 'path';

export const SKILL_RANK_UPGRADE_COSTS: Record<2 | 3, number> = {
  2: 25,
  3: 45,
};

export interface SkillMutationSpec {
  choice: SkillBranchChoice;
  name: string;
  tag: SkillMutationTag;
  shortDesc: string;
}

export interface SkillEffect {
  passing?: number;
  shooting?: number;
  dribbling?: number;
  pace?: number;
  defending?: number;
  positioning?: number;
  composure?: number;
  stamina?: number;
  goalkeeping?: number;
  strength?: number;
}

export interface ActiveSkillDef {
  name: string;
  situation: ActiveSkillSituation;
  situationLabel: string;
  minFamiliarity: number;
  minChemistry: number;
  cooldownMinutes: number;
  maxPerMatch: number;
  durationMinutes: number;
  powerLabel: string;
  effect: Omit<CommandCardEffect, 'id' | 'name' | 'durationMinutes'>;
  instantAction?: SkillInstantAction;
  instantLabel?: string;
  vfxTheme?: SkillVfxTheme;
  linkedElement?: 'press' | 'pass' | 'wing' | 'iron' | 'blitz';
  mutations?: [SkillMutationSpec, SkillMutationSpec];
}

export interface SkillWebNode {
  id: string;
  name: string;
  kind: SkillNodeKind;
  cost: number;
  nx: number;
  ny: number;
  color: string;
  styleTag?: TacticalStyle;
  systemTag?: DefenseSystem;
  formationTag?: FormationName;
  targetRoles?: PlayerRole[];
  desc: string;
  effect: SkillEffect;
  mods?: TacticalMods;
  activeSkill?: ActiveSkillDef;
  aspect?: ActiveLegendaryAspect;
  neighbors: string[];
}

const STYLE_ORIGIN_MAP: Record<TacticalStyle, string> = {
  gegenpress: 'ori_press',
  wing_play: 'ori_wing',
  counter: 'ori_counter',
  park_bus: 'ori_bus',
  balanced: 'ori_bal',
  tiki_taka: 'ori_tiki',
};

interface RawSkillNode extends Omit<SkillWebNode, 'name' | 'desc' | 'activeSkill' | 'aspect'> {
  activeSkill?: Omit<ActiveSkillDef, 'name' | 'situationLabel' | 'powerLabel' | 'instantLabel' | 'mutations'> & {
    hasInst?: boolean;
    muts?: Array<{ choice: SkillBranchChoice; tag: SkillMutationTag }>;
  };
  aspect?: Omit<ActiveLegendaryAspect, 'name' | 'shortDesc'>;
}

function hydrateSkillNode(r: RawSkillNode): SkillWebNode {
  const { activeSkill, aspect, ...rest } = r;
  const id = r.id;
  const node: SkillWebNode = {
    ...rest,
    get name() { return t(`sweb.${id}.name`); },
    get desc() { return t(`sweb.${id}.desc`); },
  };
  if (activeSkill) {
    const { hasInst, muts, ...skRest } = activeSkill;
    const sk: ActiveSkillDef = {
      ...skRest,
      get name() { return t(`sweb.${id}.sk_name`); },
      get situationLabel() { return t(`sweb.${id}.sk_sit`); },
      get powerLabel() { return t(`sweb.${id}.sk_pow`); },
    };
    if (hasInst) {
      Object.defineProperty(sk, 'instantLabel', {
        enumerable: true,
        get() { return t(`sweb.${id}.sk_inst`); },
      });
    }
    if (muts && muts.length === 2) {
      sk.mutations = [
        {
          choice: muts[0].choice,
          tag: muts[0].tag,
          get name() { return t(`sweb.${id}.m_${muts[0].choice}`); },
          get shortDesc() { return t(`sweb.mut.${muts[0].tag}`); },
        },
        {
          choice: muts[1].choice,
          tag: muts[1].tag,
          get name() { return t(`sweb.${id}.m_${muts[1].choice}`); },
          get shortDesc() { return t(`sweb.mut.${muts[1].tag}`); },
        },
      ];
    }
    node.activeSkill = sk;
  }
  if (aspect) {
    node.aspect = {
      ...aspect,
      get name() { return t(`sweb.${id}.asp_name`); },
      get shortDesc() { return t(`sweb.${id}.asp_desc`); },
    };
  }
  return node;
}

const RAW_SKILL_WEB_NODES: RawSkillNode[] = [
  {
    "id": "core_master",
    "kind": "keystone",
    "cost": 80,
    "nx": 0.5,
    "ny": 0.5,
    "color": "#FACC15",
    "effect": {
      "passing": 3,
      "shooting": 3,
      "defending": 3,
      "pace": 3,
      "composure": 3
    },
    "mods": {
      "staminaDrainMul": 0.88,
      "boxCrashBonus": 1
    },
    "neighbors": [
      "sys_4back",
      "sys_3back",
      "sys_5back"
    ],
    "activeSkill": {
      "situation": "trailing_late",
      "minFamiliarity": 55,
      "minChemistry": 50,
      "cooldownMinutes": 30,
      "maxPerMatch": 1,
      "durationMinutes": 10,
      "effect": {
        "targetLine": "ALL",
        "passingDelta": 10,
        "shootingDelta": 10,
        "paceDelta": 10,
        "composureDelta": 10,
        "fitnessInstantDelta": 12,
        "element": "blitz"
      },
      "instantAction": "force_shot_on_target",
      "vfxTheme": "ult",
      "linkedElement": "blitz",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "guarantee_shot_on_target"
        },
        {
          "choice": "B",
          "tag": "reduce_all_cd"
        }
      ]
    }
  },
  {
    "id": "sys_4back",
    "kind": "origin",
    "cost": 25,
    "nx": 0.5,
    "ny": 0.37,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "effect": {
      "positioning": 2,
      "passing": 1
    },
    "mods": {
      "overlapDepthBonus": 2
    },
    "neighbors": [
      "core_master",
      "sys_4back_t1",
      "sys_4back_t2",
      "fm_4-3-3",
      "fm_4-2-3-1",
      "fm_4-4-2",
      "fm_4-1-2-1-2",
      "fm_4-4-1-1",
      "fm_4-1-4-1",
      "fm_4-2-2-2",
      "fm_4-3-2-1"
    ],
    "activeSkill": {
      "situation": "opponent_through_ball",
      "minFamiliarity": 35,
      "minChemistry": 30,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "DEF",
        "defendingDelta": 10,
        "composureDelta": 8,
        "mechanic": "iron_wall_block",
        "element": "iron"
      },
      "instantAction": "clear_danger",
      "vfxTheme": "def",
      "linkedElement": "iron",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "grant_shield_stack"
        },
        {
          "choice": "B",
          "tag": "steal_tempo"
        }
      ]
    }
  },
  {
    "id": "sys_4back_t1",
    "kind": "path",
    "cost": 15,
    "nx": 0.429,
    "ny": 0.324,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "effect": {
      "positioning": 2
    },
    "mods": {
      "lineShift": 2
    },
    "neighbors": [
      "sys_4back",
      "fm_4-3-3",
      "fm_4-2-3-1",
      "fm_4-4-2",
      "fm_4-1-2-1-2",
      "fm_4-4-1-1",
      "fm_4-1-4-1",
      "fm_4-2-2-2",
      "fm_4-3-2-1"
    ],
    "activeSkill": {
      "situation": "opponent_through_ball",
      "minFamiliarity": 40,
      "minChemistry": 35,
      "cooldownMinutes": 22,
      "maxPerMatch": 2,
      "durationMinutes": 7,
      "effect": {
        "targetLine": "DEF",
        "defendingDelta": 8,
        "composureDelta": 8,
        "mechanic": "offside_trap",
        "element": "press"
      },
      "instantAction": "tempo_burst_intercept",
      "vfxTheme": "ult",
      "linkedElement": "press",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "steal_tempo"
        },
        {
          "choice": "B",
          "tag": "reduce_all_cd"
        }
      ]
    }
  },
  {
    "id": "sys_4back_t2",
    "kind": "path",
    "cost": 15,
    "nx": 0.572,
    "ny": 0.341,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "effect": {
      "defending": 1,
      "passing": 1
    },
    "neighbors": [
      "sys_4back",
      "fm_4-3-3",
      "fm_4-2-3-1",
      "fm_4-4-2",
      "fm_4-1-2-1-2",
      "fm_4-4-1-1",
      "fm_4-1-4-1",
      "fm_4-2-2-2",
      "fm_4-3-2-1"
    ]
  },
  {
    "id": "sys_3back",
    "kind": "origin",
    "cost": 25,
    "nx": 0.628,
    "ny": 0.579,
    "color": "#F472B6",
    "systemTag": "3-back",
    "effect": {
      "stamina": 3,
      "pace": 1
    },
    "mods": {
      "boxCrashBonus": 1
    },
    "neighbors": [
      "core_master",
      "sys_3back_t1",
      "sys_3back_t2",
      "fm_3-5-2",
      "fm_3-4-3",
      "fm_3-4-2-1",
      "fm_3-4-1-2"
    ],
    "activeSkill": {
      "situation": "wing_overload",
      "minFamiliarity": 35,
      "minChemistry": 30,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "MID",
        "paceDelta": 10,
        "passingDelta": 6,
        "mechanic": "wing_overload",
        "element": "wing"
      },
      "instantAction": "win_foul_setpiece",
      "vfxTheme": "att",
      "linkedElement": "wing",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "counter_damage_amp"
        },
        {
          "choice": "B",
          "tag": "double_duration"
        }
      ]
    }
  },
  {
    "id": "sys_3back_t1",
    "kind": "path",
    "cost": 15,
    "nx": 0.688,
    "ny": 0.526,
    "color": "#F472B6",
    "systemTag": "3-back",
    "effect": {
      "stamina": 3
    },
    "mods": {
      "staminaDrainMul": 0.9
    },
    "neighbors": [
      "sys_3back",
      "fm_3-5-2",
      "fm_3-4-3",
      "fm_3-4-2-1",
      "fm_3-4-1-2"
    ]
  },
  {
    "id": "sys_3back_t2",
    "kind": "path",
    "cost": 15,
    "nx": 0.617,
    "ny": 0.65,
    "color": "#F472B6",
    "systemTag": "3-back",
    "effect": {
      "passing": 2,
      "composure": 2
    },
    "neighbors": [
      "sys_3back",
      "fm_3-5-2",
      "fm_3-4-3",
      "fm_3-4-2-1",
      "fm_3-4-1-2"
    ]
  },
  {
    "id": "sys_5back",
    "kind": "origin",
    "cost": 25,
    "nx": 0.387,
    "ny": 0.565,
    "color": "#34D399",
    "systemTag": "5-back",
    "effect": {
      "defending": 2,
      "goalkeeping": 2
    },
    "mods": {
      "lineShift": -2
    },
    "neighbors": [
      "core_master",
      "sys_5back_t1",
      "sys_5back_t2",
      "fm_5-4-1",
      "fm_5-3-2",
      "fm_5-2-3",
      "fm_5-2-1-2"
    ],
    "activeSkill": {
      "situation": "box_danger",
      "minFamiliarity": 35,
      "minChemistry": 30,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "DEF",
        "defendingDelta": 12,
        "composureDelta": 8,
        "mechanic": "iron_wall_block",
        "element": "iron"
      },
      "instantAction": "GK_save_boost",
      "vfxTheme": "def",
      "linkedElement": "iron",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "grant_shield_stack"
        },
        {
          "choice": "B",
          "tag": "refund_card_energy"
        }
      ]
    }
  },
  {
    "id": "sys_5back_t1",
    "kind": "path",
    "cost": 15,
    "nx": 0.394,
    "ny": 0.654,
    "color": "#34D399",
    "systemTag": "5-back",
    "effect": {
      "defending": 2,
      "strength": 2
    },
    "neighbors": [
      "sys_5back",
      "fm_5-4-1",
      "fm_5-3-2",
      "fm_5-2-3",
      "fm_5-2-1-2"
    ]
  },
  {
    "id": "sys_5back_t2",
    "kind": "path",
    "cost": 15,
    "nx": 0.312,
    "ny": 0.526,
    "color": "#34D399",
    "systemTag": "5-back",
    "effect": {
      "goalkeeping": 3,
      "composure": 2
    },
    "neighbors": [
      "sys_5back",
      "fm_5-4-1",
      "fm_5-3-2",
      "fm_5-2-3",
      "fm_5-2-1-2"
    ],
    "activeSkill": {
      "situation": "box_danger",
      "minFamiliarity": 40,
      "minChemistry": 35,
      "cooldownMinutes": 22,
      "maxPerMatch": 2,
      "durationMinutes": 7,
      "effect": {
        "targetLine": "GK",
        "goalkeepingDelta": 14,
        "composureDelta": 10,
        "mechanic": "iron_wall_block",
        "element": "pass"
      },
      "instantAction": "instant_counter_pass",
      "vfxTheme": "ult",
      "linkedElement": "pass",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "bypass_offside"
        },
        {
          "choice": "B",
          "tag": "counter_damage_amp"
        }
      ]
    }
  },
  {
    "id": "fm_4-3-3",
    "kind": "formation",
    "cost": 28,
    "nx": 0.327,
    "ny": 0.315,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "formationTag": "4-3-3",
    "targetRoles": [
      "LW",
      "RW",
      "CM"
    ],
    "effect": {
      "passing": 2,
      "pace": 2
    },
    "mods": {
      "overlapDepthBonus": 2
    },
    "neighbors": [
      "sys_4back",
      "sys_4back_t1",
      "sys_4back_t2",
      "fus_4-back_gegenpress",
      "br_1",
      "br_20"
    ],
    "activeSkill": {
      "situation": "attacking_final_third",
      "minFamiliarity": 45,
      "minChemistry": 40,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "ATT",
        "shootingDelta": 10,
        "paceDelta": 9,
        "mechanic": "wing_overload",
        "element": "pass"
      },
      "instantAction": "force_through_ball",
      "vfxTheme": "att",
      "linkedElement": "pass",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "bypass_offside"
        },
        {
          "choice": "B",
          "tag": "guarantee_shot_on_target"
        }
      ]
    }
  },
  {
    "id": "fm_4-2-3-1",
    "kind": "formation",
    "cost": 28,
    "nx": 0.404,
    "ny": 0.273,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "formationTag": "4-2-3-1",
    "targetRoles": [
      "CDM",
      "CAM"
    ],
    "effect": {
      "passing": 2,
      "composure": 2
    },
    "mods": {
      "throughPassBias": 0.03
    },
    "neighbors": [
      "sys_4back",
      "sys_4back_t1",
      "sys_4back_t2",
      "fus_4-back_wing_play",
      "br_4",
      "br_21"
    ],
    "activeSkill": {
      "situation": "attacking_final_third",
      "minFamiliarity": 45,
      "minChemistry": 40,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "MID",
        "passingDelta": 12,
        "shootingDelta": 8,
        "mechanic": "long_shot_cannon",
        "element": "blitz"
      },
      "instantAction": "force_shot_on_target",
      "vfxTheme": "att",
      "linkedElement": "blitz",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "guarantee_shot_on_target"
        },
        {
          "choice": "B",
          "tag": "double_duration"
        }
      ]
    }
  },
  {
    "id": "fm_4-4-2",
    "kind": "formation",
    "cost": 28,
    "nx": 0.458,
    "ny": 0.253,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "formationTag": "4-4-2",
    "targetRoles": [
      "ST",
      "LM",
      "RM"
    ],
    "effect": {
      "shooting": 2,
      "stamina": 2
    },
    "mods": {
      "crossBias": 0.03
    },
    "neighbors": [
      "sys_4back",
      "sys_4back_t1",
      "sys_4back_t2",
      "fus_4-back_counter",
      "br_7",
      "br_22"
    ],
    "activeSkill": {
      "situation": "wing_overload",
      "minFamiliarity": 45,
      "minChemistry": 40,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "ATT",
        "shootingDelta": 11,
        "composureDelta": 8,
        "mechanic": "wing_overload",
        "element": "press"
      },
      "instantAction": "tempo_burst_intercept",
      "vfxTheme": "att",
      "linkedElement": "press",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "steal_tempo"
        },
        {
          "choice": "B",
          "tag": "refund_card_energy"
        }
      ]
    }
  },
  {
    "id": "fm_4-1-2-1-2",
    "kind": "formation",
    "cost": 28,
    "nx": 0.586,
    "ny": 0.248,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "formationTag": "4-1-2-1-2",
    "targetRoles": [
      "CAM",
      "ST",
      "CDM"
    ],
    "effect": {
      "passing": 2,
      "dribbling": 2
    },
    "mods": {
      "shortPassBias": 0.03
    },
    "neighbors": [
      "sys_4back",
      "sys_4back_t1",
      "sys_4back_t2",
      "fus_4-back_park_bus",
      "br_10",
      "br_23"
    ],
    "activeSkill": {
      "situation": "attacking_final_third",
      "minFamiliarity": 45,
      "minChemistry": 40,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "MID",
        "passingDelta": 11,
        "composureDelta": 9,
        "mechanic": "tiki_taka_flow",
        "element": "pass"
      },
      "instantAction": "force_through_ball",
      "vfxTheme": "ult",
      "linkedElement": "pass",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "bypass_offside"
        },
        {
          "choice": "B",
          "tag": "reduce_all_cd"
        }
      ]
    }
  },
  {
    "id": "fm_4-4-1-1",
    "kind": "formation",
    "cost": 28,
    "nx": 0.648,
    "ny": 0.288,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "formationTag": "4-4-1-1",
    "targetRoles": [
      "CAM",
      "ST"
    ],
    "effect": {
      "positioning": 2,
      "passing": 2
    },
    "mods": {
      "falseNineDrop": 4
    },
    "neighbors": [
      "sys_4back",
      "sys_4back_t1",
      "sys_4back_t2",
      "fus_4-back_balanced",
      "br_13",
      "br_24"
    ],
    "activeSkill": {
      "situation": "any_possession",
      "minFamiliarity": 45,
      "minChemistry": 40,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "ATT",
        "passingDelta": 10,
        "shootingDelta": 9,
        "mechanic": "long_shot_cannon",
        "element": "blitz"
      },
      "instantAction": "instant_counter_pass",
      "vfxTheme": "att",
      "linkedElement": "blitz",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "counter_damage_amp"
        },
        {
          "choice": "B",
          "tag": "steal_tempo"
        }
      ]
    }
  },
  {
    "id": "fm_4-1-4-1",
    "kind": "formation",
    "cost": 28,
    "nx": 0.307,
    "ny": 0.41,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "formationTag": "4-1-4-1",
    "targetRoles": [
      "CDM",
      "CM",
      "LM",
      "RM"
    ],
    "effect": {
      "defending": 2,
      "pace": 2
    },
    "mods": {
      "pressDistBonus": 2
    },
    "neighbors": [
      "sys_4back",
      "sys_4back_t1",
      "sys_4back_t2",
      "fus_4-back_tiki_taka",
      "br_16",
      "br_19"
    ],
    "activeSkill": {
      "situation": "midfield_press",
      "minFamiliarity": 45,
      "minChemistry": 40,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "MID",
        "defendingDelta": 11,
        "paceDelta": 8,
        "mechanic": "high_press_blitz",
        "element": "iron"
      },
      "instantAction": "clear_danger",
      "vfxTheme": "def",
      "linkedElement": "iron",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "grant_shield_stack"
        },
        {
          "choice": "B",
          "tag": "refund_card_energy"
        }
      ]
    }
  },
  {
    "id": "fm_4-2-2-2",
    "kind": "formation",
    "cost": 28,
    "nx": 0.698,
    "ny": 0.345,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "formationTag": "4-2-2-2",
    "targetRoles": [
      "CAM",
      "ST"
    ],
    "effect": {
      "dribbling": 2,
      "shooting": 2
    },
    "mods": {
      "throughPassBias": 0.03
    },
    "neighbors": [
      "sys_4back",
      "sys_4back_t1",
      "sys_4back_t2",
      "br_25"
    ],
    "activeSkill": {
      "situation": "attacking_final_third",
      "minFamiliarity": 45,
      "minChemistry": 40,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "MID",
        "passingDelta": 10,
        "shootingDelta": 9,
        "mechanic": "tiki_taka_flow",
        "element": "pass"
      },
      "instantAction": "win_foul_setpiece",
      "vfxTheme": "att",
      "linkedElement": "pass",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "reduce_all_cd"
        },
        {
          "choice": "B",
          "tag": "double_duration"
        }
      ]
    }
  },
  {
    "id": "fm_4-3-2-1",
    "kind": "formation",
    "cost": 28,
    "nx": 0.233,
    "ny": 0.511,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "formationTag": "4-3-2-1",
    "targetRoles": [
      "CAM",
      "CM"
    ],
    "effect": {
      "shooting": 2,
      "composure": 2
    },
    "mods": {
      "longShotBias": 0.03
    },
    "neighbors": [
      "sys_4back",
      "sys_4back_t1",
      "sys_4back_t2",
      "br_26"
    ],
    "activeSkill": {
      "situation": "attacking_final_third",
      "minFamiliarity": 45,
      "minChemistry": 40,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "ATT",
        "shootingDelta": 12,
        "composureDelta": 8,
        "mechanic": "long_shot_cannon",
        "element": "blitz"
      },
      "instantAction": "force_shot_on_target",
      "vfxTheme": "att",
      "linkedElement": "blitz",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "guarantee_shot_on_target"
        },
        {
          "choice": "B",
          "tag": "counter_damage_amp"
        }
      ]
    }
  },
  {
    "id": "fm_3-5-2",
    "kind": "formation",
    "cost": 28,
    "nx": 0.756,
    "ny": 0.524,
    "color": "#F472B6",
    "systemTag": "3-back",
    "formationTag": "3-5-2",
    "targetRoles": [
      "LWB",
      "RWB",
      "ST"
    ],
    "effect": {
      "pace": 2,
      "stamina": 3
    },
    "mods": {
      "overlapDepthBonus": 3
    },
    "neighbors": [
      "sys_3back",
      "sys_3back_t1",
      "sys_3back_t2",
      "fus_3-back_gegenpress",
      "br_2",
      "fus_3-back_balanced",
      "br_14",
      "br_27"
    ],
    "activeSkill": {
      "situation": "wing_overload",
      "minFamiliarity": 45,
      "minChemistry": 40,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "MID",
        "paceDelta": 11,
        "passingDelta": 9,
        "fitnessInstantDelta": 8,
        "element": "wing"
      },
      "instantAction": "win_foul_setpiece",
      "vfxTheme": "ult",
      "linkedElement": "wing",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "bypass_offside"
        },
        {
          "choice": "B",
          "tag": "refund_card_energy"
        }
      ]
    }
  },
  {
    "id": "fm_3-4-3",
    "kind": "formation",
    "cost": 28,
    "nx": 0.72,
    "ny": 0.585,
    "color": "#F472B6",
    "systemTag": "3-back",
    "formationTag": "3-4-3",
    "targetRoles": [
      "LW",
      "RW",
      "ST"
    ],
    "effect": {
      "shooting": 2,
      "pace": 2
    },
    "mods": {
      "pressDistBonus": 2
    },
    "neighbors": [
      "sys_3back",
      "sys_3back_t1",
      "sys_3back_t2",
      "fus_3-back_wing_play",
      "br_5",
      "fus_3-back_tiki_taka",
      "br_17",
      "br_28"
    ],
    "activeSkill": {
      "situation": "midfield_press",
      "minFamiliarity": 45,
      "minChemistry": 40,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "ATT",
        "paceDelta": 10,
        "defendingDelta": 9,
        "mechanic": "high_press_blitz",
        "element": "blitz"
      },
      "instantAction": "force_shot_on_target",
      "vfxTheme": "att",
      "linkedElement": "blitz",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "guarantee_shot_on_target"
        },
        {
          "choice": "B",
          "tag": "steal_tempo"
        }
      ]
    }
  },
  {
    "id": "fm_3-4-2-1",
    "kind": "formation",
    "cost": 28,
    "nx": 0.662,
    "ny": 0.695,
    "color": "#F472B6",
    "systemTag": "3-back",
    "formationTag": "3-4-2-1",
    "targetRoles": [
      "CAM",
      "LWB",
      "RWB"
    ],
    "effect": {
      "dribbling": 2,
      "passing": 2
    },
    "mods": {
      "dualOverlap": true
    },
    "neighbors": [
      "sys_3back",
      "sys_3back_t1",
      "sys_3back_t2",
      "fus_3-back_counter",
      "br_8",
      "br_29"
    ],
    "activeSkill": {
      "situation": "attacking_final_third",
      "minFamiliarity": 45,
      "minChemistry": 40,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "ATT",
        "shootingDelta": 10,
        "passingDelta": 9,
        "mechanic": "long_shot_cannon",
        "element": "pass"
      },
      "instantAction": "force_through_ball",
      "vfxTheme": "att",
      "linkedElement": "pass",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "bypass_offside"
        },
        {
          "choice": "B",
          "tag": "double_duration"
        }
      ]
    }
  },
  {
    "id": "fm_3-4-1-2",
    "kind": "formation",
    "cost": 28,
    "nx": 0.61,
    "ny": 0.731,
    "color": "#F472B6",
    "systemTag": "3-back",
    "formationTag": "3-4-1-2",
    "targetRoles": [
      "CAM",
      "ST"
    ],
    "effect": {
      "passing": 2,
      "shooting": 2
    },
    "mods": {
      "throughPassBias": 0.03
    },
    "neighbors": [
      "sys_3back",
      "sys_3back_t1",
      "sys_3back_t2",
      "fus_3-back_park_bus",
      "br_11",
      "br_30"
    ],
    "activeSkill": {
      "situation": "counter_opportunity",
      "minFamiliarity": 45,
      "minChemistry": 40,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "ATT",
        "paceDelta": 10,
        "shootingDelta": 10,
        "mechanic": "gk_counter_launch",
        "element": "blitz"
      },
      "instantAction": "instant_counter_pass",
      "vfxTheme": "ult",
      "linkedElement": "blitz",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "counter_damage_amp"
        },
        {
          "choice": "B",
          "tag": "reduce_all_cd"
        }
      ]
    }
  },
  {
    "id": "fm_5-4-1",
    "kind": "formation",
    "cost": 28,
    "nx": 0.39,
    "ny": 0.736,
    "color": "#34D399",
    "systemTag": "5-back",
    "formationTag": "5-4-1",
    "targetRoles": [
      "CB",
      "GK",
      "LWB",
      "RWB"
    ],
    "effect": {
      "defending": 2,
      "pace": 2,
      "passing": 1
    },
    "mods": {
      "throughPassBias": 0.04,
      "gkQuickLaunch": true
    },
    "neighbors": [
      "sys_5back",
      "sys_5back_t1",
      "sys_5back_t2",
      "fus_5-back_gegenpress",
      "br_3",
      "fus_5-back_balanced",
      "br_15",
      "br_31"
    ],
    "activeSkill": {
      "situation": "counter_opportunity",
      "minFamiliarity": 45,
      "minChemistry": 40,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "ATT",
        "paceDelta": 12,
        "shootingDelta": 8,
        "mechanic": "gk_counter_launch",
        "element": "iron"
      },
      "instantAction": "clear_danger",
      "vfxTheme": "def",
      "linkedElement": "iron",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "grant_shield_stack"
        },
        {
          "choice": "B",
          "tag": "steal_tempo"
        }
      ]
    }
  },
  {
    "id": "fm_5-3-2",
    "kind": "formation",
    "cost": 28,
    "nx": 0.326,
    "ny": 0.687,
    "color": "#34D399",
    "systemTag": "5-back",
    "formationTag": "5-3-2",
    "targetRoles": [
      "CB",
      "ST"
    ],
    "effect": {
      "defending": 2,
      "pace": 2
    },
    "mods": {
      "gkQuickLaunch": true
    },
    "neighbors": [
      "sys_5back",
      "sys_5back_t1",
      "sys_5back_t2",
      "fus_5-back_wing_play",
      "br_6",
      "fus_5-back_tiki_taka",
      "br_18",
      "br_32"
    ],
    "activeSkill": {
      "situation": "counter_opportunity",
      "minFamiliarity": 45,
      "minChemistry": 40,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "ATT",
        "paceDelta": 11,
        "shootingDelta": 9,
        "mechanic": "gk_counter_launch",
        "element": "iron"
      },
      "instantAction": "GK_save_boost",
      "vfxTheme": "def",
      "linkedElement": "iron",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "grant_shield_stack"
        },
        {
          "choice": "B",
          "tag": "double_duration"
        }
      ]
    }
  },
  {
    "id": "fm_5-2-3",
    "kind": "formation",
    "cost": 28,
    "nx": 0.254,
    "ny": 0.565,
    "color": "#34D399",
    "systemTag": "5-back",
    "formationTag": "5-2-3",
    "targetRoles": [
      "LW",
      "RW",
      "ST"
    ],
    "effect": {
      "pace": 2,
      "shooting": 2
    },
    "mods": {
      "throughPassBias": 0.03
    },
    "neighbors": [
      "sys_5back",
      "sys_5back_t1",
      "sys_5back_t2",
      "fus_5-back_counter",
      "br_9"
    ],
    "activeSkill": {
      "situation": "counter_opportunity",
      "minFamiliarity": 45,
      "minChemistry": 40,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "ATT",
        "paceDelta": 12,
        "passingDelta": 8,
        "mechanic": "wing_overload",
        "element": "wing"
      },
      "instantAction": "instant_counter_pass",
      "vfxTheme": "att",
      "linkedElement": "wing",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "bypass_offside"
        },
        {
          "choice": "B",
          "tag": "counter_damage_amp"
        }
      ]
    }
  },
  {
    "id": "fm_5-2-1-2",
    "kind": "formation",
    "cost": 28,
    "nx": 0.245,
    "ny": 0.456,
    "color": "#34D399",
    "systemTag": "5-back",
    "formationTag": "5-2-1-2",
    "targetRoles": [
      "CAM",
      "LWB",
      "RWB"
    ],
    "effect": {
      "passing": 2,
      "defending": 2
    },
    "mods": {
      "overlapDepthBonus": 2
    },
    "neighbors": [
      "sys_5back",
      "sys_5back_t1",
      "sys_5back_t2",
      "fus_5-back_park_bus",
      "br_12"
    ],
    "activeSkill": {
      "situation": "trailing_late",
      "minFamiliarity": 45,
      "minChemistry": 40,
      "cooldownMinutes": 20,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "ALL",
        "passingDelta": 10,
        "shootingDelta": 10,
        "mechanic": "blood_frenzy",
        "element": "blitz"
      },
      "instantAction": "force_shot_on_target",
      "vfxTheme": "att",
      "linkedElement": "blitz",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "guarantee_shot_on_target"
        },
        {
          "choice": "B",
          "tag": "refund_card_energy"
        }
      ]
    }
  },
  {
    "id": "ori_press",
    "kind": "origin",
    "cost": 35,
    "nx": 0.5,
    "ny": 0.05,
    "color": "#EF4444",
    "styleTag": "gegenpress",
    "effect": {
      "pace": 2,
      "defending": 1
    },
    "mods": {
      "pressDistBonus": 2
    },
    "neighbors": [
      "gegenpress_p1",
      "gegenpress_p2",
      "key_press_wing",
      "key_tiki_press"
    ],
    "activeSkill": {
      "situation": "midfield_press",
      "minFamiliarity": 30,
      "minChemistry": 25,
      "cooldownMinutes": 18,
      "maxPerMatch": 2,
      "durationMinutes": 7,
      "effect": {
        "targetLine": "MID",
        "paceDelta": 9,
        "defendingDelta": 9,
        "mechanic": "high_press_blitz",
        "element": "press"
      },
      "instantAction": "tempo_burst_intercept",
      "vfxTheme": "att",
      "linkedElement": "press",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "steal_tempo"
        },
        {
          "choice": "B",
          "tag": "refund_card_energy"
        }
      ]
    }
  },
  {
    "id": "gegenpress_p1",
    "kind": "path",
    "cost": 14,
    "nx": 0.433,
    "ny": 0.1,
    "color": "#EF4444",
    "styleTag": "gegenpress",
    "effect": {
      "pace": 1
    },
    "mods": {
      "pressDistBonus": 2
    },
    "neighbors": [
      "ori_press",
      "gegenpress_p3",
      "gegenpress_p4"
    ]
  },
  {
    "id": "gegenpress_p2",
    "kind": "path",
    "cost": 14,
    "nx": 0.561,
    "ny": 0.093,
    "color": "#EF4444",
    "styleTag": "gegenpress",
    "effect": {
      "stamina": 2
    },
    "mods": {
      "staminaDrainMul": 0.94
    },
    "neighbors": [
      "ori_press",
      "gegenpress_p4",
      "gegenpress_p5"
    ]
  },
  {
    "id": "gegenpress_p3",
    "kind": "path",
    "cost": 14,
    "nx": 0.408,
    "ny": 0.15,
    "color": "#EF4444",
    "styleTag": "gegenpress",
    "effect": {
      "passing": 2
    },
    "mods": {
      "shortPassBias": 0.03
    },
    "neighbors": [
      "gegenpress_p1",
      "gegenpress_p6",
      "key_tiki_press",
      "br_21"
    ]
  },
  {
    "id": "gegenpress_p4",
    "kind": "path",
    "cost": 14,
    "nx": 0.487,
    "ny": 0.116,
    "color": "#EF4444",
    "styleTag": "gegenpress",
    "effect": {
      "positioning": 2
    },
    "mods": {
      "throughPassBias": 0.04
    },
    "neighbors": [
      "gegenpress_p1",
      "gegenpress_p2",
      "gegenpress_p6",
      "br_22"
    ]
  },
  {
    "id": "gegenpress_p5",
    "kind": "path",
    "cost": 14,
    "nx": 0.597,
    "ny": 0.136,
    "color": "#EF4444",
    "styleTag": "gegenpress",
    "effect": {
      "shooting": 2
    },
    "mods": {
      "longShotBias": 0.04
    },
    "neighbors": [
      "gegenpress_p2",
      "gegenpress_p6",
      "key_press_wing",
      "br_23"
    ]
  },
  {
    "id": "gegenpress_p6",
    "kind": "path",
    "cost": 14,
    "nx": 0.51,
    "ny": 0.232,
    "color": "#EF4444",
    "styleTag": "gegenpress",
    "effect": {
      "pace": 1,
      "passing": 1
    },
    "mods": {
      "overlapDepthBonus": 3
    },
    "neighbors": [
      "gegenpress_p3",
      "gegenpress_p4",
      "gegenpress_p5",
      "fus_4-back_gegenpress",
      "fus_3-back_gegenpress",
      "fus_5-back_gegenpress"
    ]
  },
  {
    "id": "ori_wing",
    "kind": "origin",
    "cost": 35,
    "nx": 0.89,
    "ny": 0.275,
    "color": "#F59E0B",
    "styleTag": "wing_play",
    "effect": {
      "pace": 2,
      "passing": 1
    },
    "mods": {
      "overlapDepthBonus": 3
    },
    "neighbors": [
      "wing_play_p1",
      "wing_play_p2",
      "key_press_wing",
      "key_wing_cnt"
    ],
    "activeSkill": {
      "situation": "wing_overload",
      "minFamiliarity": 30,
      "minChemistry": 25,
      "cooldownMinutes": 18,
      "maxPerMatch": 2,
      "durationMinutes": 7,
      "effect": {
        "targetLine": "ATT",
        "paceDelta": 10,
        "passingDelta": 6,
        "mechanic": "wing_overload",
        "element": "wing"
      },
      "instantAction": "win_foul_setpiece",
      "vfxTheme": "att",
      "linkedElement": "wing",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "bypass_offside"
        },
        {
          "choice": "B",
          "tag": "double_duration"
        }
      ]
    }
  },
  {
    "id": "wing_play_p1",
    "kind": "path",
    "cost": 14,
    "nx": 0.813,
    "ny": 0.242,
    "color": "#F59E0B",
    "styleTag": "wing_play",
    "effect": {
      "stamina": 2
    },
    "mods": {
      "staminaDrainMul": 0.94
    },
    "neighbors": [
      "ori_wing",
      "wing_play_p3",
      "wing_play_p4"
    ]
  },
  {
    "id": "wing_play_p2",
    "kind": "path",
    "cost": 14,
    "nx": 0.88,
    "ny": 0.358,
    "color": "#F59E0B",
    "styleTag": "wing_play",
    "effect": {
      "passing": 2
    },
    "mods": {
      "shortPassBias": 0.03
    },
    "neighbors": [
      "ori_wing",
      "wing_play_p4",
      "wing_play_p5"
    ]
  },
  {
    "id": "wing_play_p3",
    "kind": "path",
    "cost": 14,
    "nx": 0.757,
    "ny": 0.245,
    "color": "#F59E0B",
    "styleTag": "wing_play",
    "effect": {
      "positioning": 2
    },
    "mods": {
      "throughPassBias": 0.04
    },
    "neighbors": [
      "wing_play_p1",
      "wing_play_p6",
      "key_press_wing",
      "br_24"
    ]
  },
  {
    "id": "wing_play_p4",
    "kind": "path",
    "cost": 14,
    "nx": 0.823,
    "ny": 0.305,
    "color": "#F59E0B",
    "styleTag": "wing_play",
    "effect": {
      "shooting": 2
    },
    "mods": {
      "longShotBias": 0.04
    },
    "neighbors": [
      "wing_play_p1",
      "wing_play_p2",
      "wing_play_p6",
      "br_25"
    ]
  },
  {
    "id": "wing_play_p5",
    "kind": "path",
    "cost": 14,
    "nx": 0.85,
    "ny": 0.405,
    "color": "#F59E0B",
    "styleTag": "wing_play",
    "effect": {
      "pace": 1,
      "passing": 1
    },
    "mods": {
      "overlapDepthBonus": 3
    },
    "neighbors": [
      "wing_play_p2",
      "wing_play_p6",
      "key_wing_cnt",
      "br_27"
    ]
  },
  {
    "id": "wing_play_p6",
    "kind": "path",
    "cost": 14,
    "nx": 0.747,
    "ny": 0.373,
    "color": "#F59E0B",
    "styleTag": "wing_play",
    "effect": {
      "pace": 1
    },
    "mods": {
      "pressDistBonus": 2
    },
    "neighbors": [
      "wing_play_p3",
      "wing_play_p4",
      "wing_play_p5",
      "fus_4-back_wing_play",
      "fus_3-back_wing_play",
      "fus_5-back_wing_play"
    ]
  },
  {
    "id": "ori_counter",
    "kind": "origin",
    "cost": 35,
    "nx": 0.892,
    "ny": 0.726,
    "color": "#A855F7",
    "styleTag": "counter",
    "effect": {
      "pace": 2,
      "shooting": 1
    },
    "mods": {
      "throughPassBias": 0.03
    },
    "neighbors": [
      "counter_p1",
      "counter_p2",
      "key_wing_cnt",
      "key_cnt_bus"
    ],
    "activeSkill": {
      "situation": "counter_opportunity",
      "minFamiliarity": 30,
      "minChemistry": 25,
      "cooldownMinutes": 18,
      "maxPerMatch": 2,
      "durationMinutes": 7,
      "effect": {
        "targetLine": "ATT",
        "paceDelta": 11,
        "shootingDelta": 7,
        "mechanic": "gk_counter_launch",
        "element": "blitz"
      },
      "instantAction": "instant_counter_pass",
      "vfxTheme": "att",
      "linkedElement": "blitz",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "counter_damage_amp"
        },
        {
          "choice": "B",
          "tag": "bypass_offside"
        }
      ]
    }
  },
  {
    "id": "counter_p1",
    "kind": "path",
    "cost": 14,
    "nx": 0.88,
    "ny": 0.642,
    "color": "#A855F7",
    "styleTag": "counter",
    "effect": {
      "passing": 2
    },
    "mods": {
      "shortPassBias": 0.03
    },
    "neighbors": [
      "ori_counter",
      "counter_p3",
      "counter_p4"
    ]
  },
  {
    "id": "counter_p2",
    "kind": "path",
    "cost": 14,
    "nx": 0.814,
    "ny": 0.758,
    "color": "#A855F7",
    "styleTag": "counter",
    "effect": {
      "positioning": 2
    },
    "mods": {
      "throughPassBias": 0.04
    },
    "neighbors": [
      "ori_counter",
      "counter_p4",
      "counter_p5"
    ]
  },
  {
    "id": "counter_p3",
    "kind": "path",
    "cost": 14,
    "nx": 0.858,
    "ny": 0.591,
    "color": "#A855F7",
    "styleTag": "counter",
    "effect": {
      "shooting": 2
    },
    "mods": {
      "longShotBias": 0.04
    },
    "neighbors": [
      "counter_p1",
      "counter_p6",
      "key_wing_cnt",
      "br_28"
    ]
  },
  {
    "id": "counter_p4",
    "kind": "path",
    "cost": 14,
    "nx": 0.842,
    "ny": 0.7,
    "color": "#A855F7",
    "styleTag": "counter",
    "effect": {
      "pace": 1,
      "passing": 1
    },
    "mods": {
      "overlapDepthBonus": 3
    },
    "neighbors": [
      "counter_p1",
      "counter_p2",
      "counter_p6",
      "br_29"
    ]
  },
  {
    "id": "counter_p5",
    "kind": "path",
    "cost": 14,
    "nx": 0.758,
    "ny": 0.757,
    "color": "#A855F7",
    "styleTag": "counter",
    "effect": {
      "pace": 1
    },
    "mods": {
      "pressDistBonus": 2
    },
    "neighbors": [
      "counter_p2",
      "counter_p6",
      "key_cnt_bus"
    ]
  },
  {
    "id": "counter_p6",
    "kind": "path",
    "cost": 14,
    "nx": 0.753,
    "ny": 0.631,
    "color": "#A855F7",
    "styleTag": "counter",
    "effect": {
      "stamina": 2
    },
    "mods": {
      "staminaDrainMul": 0.94
    },
    "neighbors": [
      "counter_p3",
      "counter_p4",
      "counter_p5",
      "fus_4-back_counter",
      "fus_3-back_counter",
      "fus_5-back_counter"
    ]
  },
  {
    "id": "ori_bus",
    "kind": "origin",
    "cost": 35,
    "nx": 0.5,
    "ny": 0.95,
    "color": "#22C55E",
    "styleTag": "park_bus",
    "effect": {
      "defending": 2,
      "composure": 1
    },
    "mods": {
      "lineShift": -2
    },
    "neighbors": [
      "park_bus_p1",
      "park_bus_p2",
      "key_cnt_bus",
      "key_bus_bal"
    ],
    "activeSkill": {
      "situation": "box_danger",
      "minFamiliarity": 30,
      "minChemistry": 25,
      "cooldownMinutes": 18,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "DEF",
        "defendingDelta": 11,
        "fitnessInstantDelta": 8,
        "mechanic": "iron_wall_block",
        "element": "iron"
      },
      "instantAction": "clear_danger",
      "vfxTheme": "def",
      "linkedElement": "iron",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "grant_shield_stack"
        },
        {
          "choice": "B",
          "tag": "double_duration"
        }
      ]
    }
  },
  {
    "id": "park_bus_p1",
    "kind": "path",
    "cost": 14,
    "nx": 0.565,
    "ny": 0.902,
    "color": "#22C55E",
    "styleTag": "park_bus",
    "effect": {
      "positioning": 2
    },
    "mods": {
      "throughPassBias": 0.04
    },
    "neighbors": [
      "ori_bus",
      "park_bus_p3",
      "park_bus_p4"
    ]
  },
  {
    "id": "park_bus_p2",
    "kind": "path",
    "cost": 14,
    "nx": 0.434,
    "ny": 0.901,
    "color": "#22C55E",
    "styleTag": "park_bus",
    "effect": {
      "shooting": 2
    },
    "mods": {
      "longShotBias": 0.04
    },
    "neighbors": [
      "ori_bus",
      "park_bus_p4",
      "park_bus_p5"
    ]
  },
  {
    "id": "park_bus_p3",
    "kind": "path",
    "cost": 14,
    "nx": 0.6,
    "ny": 0.858,
    "color": "#22C55E",
    "styleTag": "park_bus",
    "effect": {
      "pace": 1,
      "passing": 1
    },
    "mods": {
      "overlapDepthBonus": 3
    },
    "neighbors": [
      "park_bus_p1",
      "park_bus_p6",
      "key_cnt_bus",
      "br_30"
    ]
  },
  {
    "id": "park_bus_p4",
    "kind": "path",
    "cost": 14,
    "nx": 0.5,
    "ny": 0.884,
    "color": "#22C55E",
    "styleTag": "park_bus",
    "effect": {
      "pace": 1
    },
    "mods": {
      "pressDistBonus": 2
    },
    "neighbors": [
      "park_bus_p1",
      "park_bus_p2",
      "park_bus_p6",
      "br_31"
    ]
  },
  {
    "id": "park_bus_p5",
    "kind": "path",
    "cost": 14,
    "nx": 0.408,
    "ny": 0.852,
    "color": "#22C55E",
    "styleTag": "park_bus",
    "effect": {
      "stamina": 2
    },
    "mods": {
      "staminaDrainMul": 0.94
    },
    "neighbors": [
      "park_bus_p2",
      "park_bus_p6",
      "key_bus_bal"
    ]
  },
  {
    "id": "park_bus_p6",
    "kind": "path",
    "cost": 14,
    "nx": 0.5,
    "ny": 0.77,
    "color": "#22C55E",
    "styleTag": "park_bus",
    "effect": {
      "passing": 2
    },
    "mods": {
      "shortPassBias": 0.03
    },
    "neighbors": [
      "park_bus_p3",
      "park_bus_p4",
      "park_bus_p5",
      "fus_4-back_park_bus",
      "fus_3-back_park_bus",
      "fus_5-back_park_bus"
    ]
  },
  {
    "id": "ori_bal",
    "kind": "origin",
    "cost": 35,
    "nx": 0.11,
    "ny": 0.725,
    "color": "#2DD4BF",
    "styleTag": "balanced",
    "effect": {
      "passing": 2,
      "defending": 2,
      "stamina": 2
    },
    "mods": {
      "staminaDrainMul": 0.94,
      "boxCrashBonus": 1
    },
    "neighbors": [
      "balanced_p1",
      "balanced_p2",
      "key_bus_bal",
      "key_bal_tiki"
    ],
    "activeSkill": {
      "situation": "any_possession",
      "minFamiliarity": 30,
      "minChemistry": 25,
      "cooldownMinutes": 18,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "MID",
        "passingDelta": 9,
        "composureDelta": 8,
        "mechanic": "tiki_taka_flow",
        "element": "pass"
      },
      "instantAction": "force_through_ball",
      "vfxTheme": "ult",
      "linkedElement": "pass",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "reduce_all_cd"
        },
        {
          "choice": "B",
          "tag": "refund_card_energy"
        }
      ]
    }
  },
  {
    "id": "balanced_p1",
    "kind": "path",
    "cost": 14,
    "nx": 0.186,
    "ny": 0.758,
    "color": "#2DD4BF",
    "styleTag": "balanced",
    "effect": {
      "shooting": 2
    },
    "mods": {
      "longShotBias": 0.04
    },
    "neighbors": [
      "ori_bal",
      "balanced_p3",
      "balanced_p4"
    ]
  },
  {
    "id": "balanced_p2",
    "kind": "path",
    "cost": 14,
    "nx": 0.119,
    "ny": 0.644,
    "color": "#2DD4BF",
    "styleTag": "balanced",
    "effect": {
      "pace": 1,
      "passing": 1
    },
    "mods": {
      "overlapDepthBonus": 3
    },
    "neighbors": [
      "ori_bal",
      "balanced_p4",
      "balanced_p5"
    ]
  },
  {
    "id": "balanced_p3",
    "kind": "path",
    "cost": 14,
    "nx": 0.242,
    "ny": 0.757,
    "color": "#2DD4BF",
    "styleTag": "balanced",
    "effect": {
      "pace": 1
    },
    "mods": {
      "pressDistBonus": 2
    },
    "neighbors": [
      "balanced_p1",
      "balanced_p6",
      "key_bus_bal",
      "br_32"
    ]
  },
  {
    "id": "balanced_p4",
    "kind": "path",
    "cost": 14,
    "nx": 0.161,
    "ny": 0.697,
    "color": "#2DD4BF",
    "styleTag": "balanced",
    "effect": {
      "stamina": 2
    },
    "mods": {
      "staminaDrainMul": 0.94
    },
    "neighbors": [
      "balanced_p1",
      "balanced_p2",
      "balanced_p6"
    ]
  },
  {
    "id": "balanced_p5",
    "kind": "path",
    "cost": 14,
    "nx": 0.146,
    "ny": 0.595,
    "color": "#2DD4BF",
    "styleTag": "balanced",
    "effect": {
      "passing": 2
    },
    "mods": {
      "shortPassBias": 0.03
    },
    "neighbors": [
      "balanced_p2",
      "balanced_p6",
      "key_bal_tiki"
    ]
  },
  {
    "id": "balanced_p6",
    "kind": "path",
    "cost": 14,
    "nx": 0.24,
    "ny": 0.621,
    "color": "#2DD4BF",
    "styleTag": "balanced",
    "effect": {
      "positioning": 2
    },
    "mods": {
      "throughPassBias": 0.04
    },
    "neighbors": [
      "balanced_p3",
      "balanced_p4",
      "balanced_p5",
      "fus_4-back_balanced",
      "fus_3-back_balanced",
      "fus_5-back_balanced"
    ]
  },
  {
    "id": "ori_tiki",
    "kind": "origin",
    "cost": 35,
    "nx": 0.105,
    "ny": 0.274,
    "color": "#38BDF8",
    "styleTag": "tiki_taka",
    "effect": {
      "passing": 2,
      "dribbling": 1
    },
    "mods": {
      "shortPassBias": 0.03
    },
    "neighbors": [
      "tiki_taka_p1",
      "tiki_taka_p2",
      "key_bal_tiki",
      "key_tiki_press"
    ],
    "activeSkill": {
      "situation": "attacking_final_third",
      "minFamiliarity": 30,
      "minChemistry": 25,
      "cooldownMinutes": 18,
      "maxPerMatch": 2,
      "durationMinutes": 7,
      "effect": {
        "targetLine": "MID",
        "passingDelta": 11,
        "composureDelta": 7,
        "mechanic": "tiki_taka_flow",
        "element": "pass"
      },
      "instantAction": "force_through_ball",
      "vfxTheme": "ult",
      "linkedElement": "pass",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "bypass_offside"
        },
        {
          "choice": "B",
          "tag": "reduce_all_cd"
        }
      ]
    }
  },
  {
    "id": "tiki_taka_p1",
    "kind": "path",
    "cost": 14,
    "nx": 0.119,
    "ny": 0.355,
    "color": "#38BDF8",
    "styleTag": "tiki_taka",
    "effect": {
      "pace": 1,
      "passing": 1
    },
    "mods": {
      "overlapDepthBonus": 3
    },
    "neighbors": [
      "ori_tiki",
      "tiki_taka_p3",
      "tiki_taka_p4"
    ]
  },
  {
    "id": "tiki_taka_p2",
    "kind": "path",
    "cost": 14,
    "nx": 0.188,
    "ny": 0.234,
    "color": "#38BDF8",
    "styleTag": "tiki_taka",
    "effect": {
      "pace": 1
    },
    "mods": {
      "pressDistBonus": 2
    },
    "neighbors": [
      "ori_tiki",
      "tiki_taka_p4",
      "tiki_taka_p5"
    ]
  },
  {
    "id": "tiki_taka_p3",
    "kind": "path",
    "cost": 14,
    "nx": 0.138,
    "ny": 0.408,
    "color": "#38BDF8",
    "styleTag": "tiki_taka",
    "effect": {
      "stamina": 2
    },
    "mods": {
      "staminaDrainMul": 0.94
    },
    "neighbors": [
      "tiki_taka_p1",
      "tiki_taka_p6",
      "key_bal_tiki",
      "br_19"
    ]
  },
  {
    "id": "tiki_taka_p4",
    "kind": "path",
    "cost": 14,
    "nx": 0.161,
    "ny": 0.283,
    "color": "#38BDF8",
    "styleTag": "tiki_taka",
    "effect": {
      "passing": 2
    },
    "mods": {
      "shortPassBias": 0.03
    },
    "neighbors": [
      "tiki_taka_p1",
      "tiki_taka_p2",
      "tiki_taka_p6",
      "br_20"
    ]
  },
  {
    "id": "tiki_taka_p5",
    "kind": "path",
    "cost": 14,
    "nx": 0.244,
    "ny": 0.238,
    "color": "#38BDF8",
    "styleTag": "tiki_taka",
    "effect": {
      "positioning": 2
    },
    "mods": {
      "throughPassBias": 0.04
    },
    "neighbors": [
      "tiki_taka_p2",
      "tiki_taka_p6",
      "key_tiki_press",
      "br_26"
    ]
  },
  {
    "id": "tiki_taka_p6",
    "kind": "path",
    "cost": 14,
    "nx": 0.288,
    "ny": 0.354,
    "color": "#38BDF8",
    "styleTag": "tiki_taka",
    "effect": {
      "shooting": 2
    },
    "mods": {
      "longShotBias": 0.04
    },
    "neighbors": [
      "tiki_taka_p3",
      "tiki_taka_p4",
      "tiki_taka_p5",
      "fus_4-back_tiki_taka",
      "fus_3-back_tiki_taka",
      "fus_5-back_tiki_taka"
    ]
  },
  {
    "id": "key_press_wing",
    "kind": "keystone",
    "cost": 55,
    "nx": 0.715,
    "ny": 0.128,
    "color": "#FB923C",
    "effect": {
      "pace": 3,
      "stamina": 4
    },
    "mods": {
      "dualOverlap": true,
      "pressDistBonus": 2
    },
    "neighbors": [
      "ori_press",
      "ori_wing",
      "gegenpress_p5",
      "wing_play_p3"
    ],
    "activeSkill": {
      "situation": "wing_overload",
      "minFamiliarity": 50,
      "minChemistry": 45,
      "cooldownMinutes": 24,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "ALL",
        "paceDelta": 10,
        "defendingDelta": 8,
        "mechanic": "high_press_blitz",
        "element": "press"
      },
      "instantAction": "tempo_burst_intercept",
      "vfxTheme": "att",
      "linkedElement": "press",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "steal_tempo"
        },
        {
          "choice": "B",
          "tag": "counter_damage_amp"
        }
      ]
    }
  },
  {
    "id": "key_wing_cnt",
    "kind": "keystone",
    "cost": 55,
    "nx": 0.93,
    "ny": 0.5,
    "color": "#FACC15",
    "effect": {
      "pace": 3,
      "shooting": 2
    },
    "mods": {
      "crossBias": 0.06,
      "overlapDepthBonus": 4
    },
    "neighbors": [
      "ori_wing",
      "ori_counter",
      "wing_play_p5",
      "counter_p3"
    ],
    "activeSkill": {
      "situation": "counter_opportunity",
      "minFamiliarity": 50,
      "minChemistry": 45,
      "cooldownMinutes": 24,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "ATT",
        "paceDelta": 13,
        "shootingDelta": 9,
        "mechanic": "wing_overload",
        "element": "wing"
      },
      "instantAction": "instant_counter_pass",
      "vfxTheme": "att",
      "linkedElement": "wing",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "bypass_offside"
        },
        {
          "choice": "B",
          "tag": "counter_damage_amp"
        }
      ]
    }
  },
  {
    "id": "key_cnt_bus",
    "kind": "keystone",
    "cost": 55,
    "nx": 0.715,
    "ny": 0.872,
    "color": "#C084FC",
    "effect": {
      "defending": 3,
      "composure": 3
    },
    "mods": {
      "gkQuickLaunch": true,
      "throughPassBias": 0.05
    },
    "neighbors": [
      "ori_counter",
      "ori_bus",
      "counter_p5",
      "park_bus_p3"
    ],
    "activeSkill": {
      "situation": "counter_opportunity",
      "minFamiliarity": 50,
      "minChemistry": 45,
      "cooldownMinutes": 24,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "ALL",
        "passingDelta": 9,
        "paceDelta": 9,
        "mechanic": "gk_counter_launch",
        "element": "iron"
      },
      "instantAction": "clear_danger",
      "vfxTheme": "def",
      "linkedElement": "iron",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "grant_shield_stack"
        },
        {
          "choice": "B",
          "tag": "counter_damage_amp"
        }
      ]
    }
  },
  {
    "id": "key_bus_bal",
    "kind": "keystone",
    "cost": 55,
    "nx": 0.285,
    "ny": 0.872,
    "color": "#4ADE80",
    "effect": {
      "defending": 3,
      "goalkeeping": 4,
      "stamina": 4
    },
    "mods": {
      "lineShift": -3
    },
    "neighbors": [
      "ori_bus",
      "ori_bal",
      "park_bus_p5",
      "balanced_p3"
    ],
    "activeSkill": {
      "situation": "box_danger",
      "minFamiliarity": 50,
      "minChemistry": 45,
      "cooldownMinutes": 24,
      "maxPerMatch": 2,
      "durationMinutes": 9,
      "effect": {
        "targetLine": "DEF",
        "defendingDelta": 12,
        "composureDelta": 10,
        "fitnessInstantDelta": 10,
        "mechanic": "iron_wall_block",
        "element": "iron"
      },
      "instantAction": "GK_save_boost",
      "vfxTheme": "def",
      "linkedElement": "iron",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "grant_shield_stack"
        },
        {
          "choice": "B",
          "tag": "reduce_all_cd"
        }
      ]
    }
  },
  {
    "id": "key_bal_tiki",
    "kind": "keystone",
    "cost": 55,
    "nx": 0.07,
    "ny": 0.5,
    "color": "#7DD3FC",
    "effect": {
      "passing": 2,
      "shooting": 2,
      "defending": 2
    },
    "mods": {
      "falseNineDrop": 6
    },
    "neighbors": [
      "ori_bal",
      "ori_tiki",
      "balanced_p5",
      "tiki_taka_p3"
    ],
    "activeSkill": {
      "situation": "attacking_final_third",
      "minFamiliarity": 50,
      "minChemistry": 45,
      "cooldownMinutes": 24,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "ALL",
        "passingDelta": 10,
        "shootingDelta": 8,
        "composureDelta": 8,
        "mechanic": "tiki_taka_flow",
        "element": "pass"
      },
      "instantAction": "force_through_ball",
      "vfxTheme": "ult",
      "linkedElement": "pass",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "double_duration"
        },
        {
          "choice": "B",
          "tag": "refund_card_energy"
        }
      ]
    }
  },
  {
    "id": "key_tiki_press",
    "kind": "keystone",
    "cost": 55,
    "nx": 0.285,
    "ny": 0.128,
    "color": "#F43F5E",
    "effect": {
      "passing": 3,
      "pace": 2
    },
    "mods": {
      "extraPresser": true,
      "shortPassBias": 0.05
    },
    "neighbors": [
      "ori_tiki",
      "ori_press",
      "tiki_taka_p5",
      "gegenpress_p3"
    ],
    "activeSkill": {
      "situation": "midfield_press",
      "minFamiliarity": 50,
      "minChemistry": 45,
      "cooldownMinutes": 24,
      "maxPerMatch": 2,
      "durationMinutes": 8,
      "effect": {
        "targetLine": "ALL",
        "paceDelta": 9,
        "passingDelta": 8,
        "defendingDelta": 8,
        "mechanic": "high_press_blitz",
        "element": "press"
      },
      "instantAction": "tempo_burst_intercept",
      "vfxTheme": "ult",
      "linkedElement": "press",
      "hasInst": true,
      "muts": [
        {
          "choice": "A",
          "tag": "steal_tempo"
        },
        {
          "choice": "B",
          "tag": "reduce_all_cd"
        }
      ]
    }
  },
  {
    "id": "fus_4-back_gegenpress",
    "kind": "fusion",
    "cost": 42,
    "nx": 0.432,
    "ny": 0.204,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "styleTag": "gegenpress",
    "effect": {
      "pace": 2,
      "shooting": 1
    },
    "mods": {
      "pressDistBonus": 3,
      "extraPresser": true,
      "lineShift": 3
    },
    "neighbors": [
      "gegenpress_p6",
      "fm_4-3-3",
      "br_1"
    ],
    "aspect": {
      "id": "asp_4_press",
      "nodeId": "fus_4-back_gegenpress",
      "system": "4-back",
      "style": "gegenpress",
      "mechanicKey": "press_refund"
    }
  },
  {
    "id": "br_1",
    "kind": "path",
    "cost": 12,
    "nx": 0.35,
    "ny": 0.254,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "effect": {
      "positioning": 1,
      "composure": 1
    },
    "neighbors": [
      "fus_4-back_gegenpress",
      "fm_4-3-3"
    ]
  },
  {
    "id": "fus_3-back_gegenpress",
    "kind": "fusion",
    "cost": 42,
    "nx": 0.53,
    "ny": 0.151,
    "color": "#F472B6",
    "systemTag": "3-back",
    "styleTag": "gegenpress",
    "effect": {
      "pace": 2,
      "shooting": 1
    },
    "mods": {
      "pressDistBonus": 3,
      "extraPresser": true,
      "lineShift": 3
    },
    "neighbors": [
      "gegenpress_p6",
      "fm_3-5-2",
      "br_2"
    ],
    "aspect": {
      "id": "asp_3_press",
      "nodeId": "fus_3-back_gegenpress",
      "system": "3-back",
      "style": "gegenpress",
      "mechanicKey": "press_tempo_drain"
    }
  },
  {
    "id": "br_2",
    "kind": "path",
    "cost": 12,
    "nx": 0.628,
    "ny": 0.348,
    "color": "#F472B6",
    "systemTag": "3-back",
    "effect": {
      "positioning": 1,
      "composure": 1
    },
    "neighbors": [
      "fus_3-back_gegenpress",
      "fm_3-5-2"
    ]
  },
  {
    "id": "fus_5-back_gegenpress",
    "kind": "fusion",
    "cost": 42,
    "nx": 0.556,
    "ny": 0.201,
    "color": "#34D399",
    "systemTag": "5-back",
    "styleTag": "gegenpress",
    "effect": {
      "pace": 2,
      "shooting": 1
    },
    "mods": {
      "pressDistBonus": 3,
      "extraPresser": true,
      "lineShift": 3
    },
    "neighbors": [
      "gegenpress_p6",
      "fm_5-4-1",
      "br_3"
    ],
    "aspect": {
      "id": "asp_5_press",
      "nodeId": "fus_5-back_gegenpress",
      "system": "5-back",
      "style": "gegenpress",
      "mechanicKey": "midtrap_energy_steal"
    }
  },
  {
    "id": "br_3",
    "kind": "path",
    "cost": 12,
    "nx": 0.501,
    "ny": 0.439,
    "color": "#34D399",
    "systemTag": "5-back",
    "effect": {
      "positioning": 1,
      "composure": 1
    },
    "neighbors": [
      "fus_5-back_gegenpress",
      "fm_5-4-1"
    ]
  },
  {
    "id": "fus_4-back_wing_play",
    "kind": "fusion",
    "cost": 42,
    "nx": 0.722,
    "ny": 0.293,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "styleTag": "wing_play",
    "effect": {
      "pace": 2,
      "shooting": 1
    },
    "mods": {
      "overlapDepthBonus": 4,
      "crossBias": 0.04,
      "dualOverlap": false
    },
    "neighbors": [
      "wing_play_p6",
      "fm_4-2-3-1",
      "br_4"
    ],
    "aspect": {
      "id": "asp_4_wing",
      "nodeId": "fus_4-back_wing_play",
      "system": "4-back",
      "style": "wing_play",
      "mechanicKey": "wing_counter_stack"
    }
  },
  {
    "id": "br_4",
    "kind": "path",
    "cost": 12,
    "nx": 0.55,
    "ny": 0.29,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "effect": {
      "positioning": 1,
      "composure": 1
    },
    "neighbors": [
      "fus_4-back_wing_play",
      "fm_4-2-3-1"
    ]
  },
  {
    "id": "fus_3-back_wing_play",
    "kind": "fusion",
    "cost": 42,
    "nx": 0.811,
    "ny": 0.36,
    "color": "#F472B6",
    "systemTag": "3-back",
    "styleTag": "wing_play",
    "effect": {
      "pace": 2,
      "shooting": 1
    },
    "mods": {
      "overlapDepthBonus": 4,
      "crossBias": 0.04,
      "dualOverlap": true
    },
    "neighbors": [
      "wing_play_p6",
      "fm_3-4-3",
      "br_5"
    ],
    "aspect": {
      "id": "asp_3_wing",
      "nodeId": "fus_3-back_wing_play",
      "system": "3-back",
      "style": "wing_play",
      "mechanicKey": "wing_cd_refund"
    }
  },
  {
    "id": "br_5",
    "kind": "path",
    "cost": 12,
    "nx": 0.751,
    "ny": 0.468,
    "color": "#F472B6",
    "systemTag": "3-back",
    "effect": {
      "positioning": 1,
      "composure": 1
    },
    "neighbors": [
      "fus_3-back_wing_play",
      "fm_3-4-3"
    ]
  },
  {
    "id": "fus_5-back_wing_play",
    "kind": "fusion",
    "cost": 42,
    "nx": 0.793,
    "ny": 0.413,
    "color": "#34D399",
    "systemTag": "5-back",
    "styleTag": "wing_play",
    "effect": {
      "pace": 2,
      "shooting": 1
    },
    "mods": {
      "overlapDepthBonus": 4,
      "crossBias": 0.04,
      "dualOverlap": false
    },
    "neighbors": [
      "wing_play_p6",
      "fm_5-3-2",
      "br_6"
    ],
    "aspect": {
      "id": "asp_5_wing",
      "nodeId": "fus_5-back_wing_play",
      "system": "5-back",
      "style": "wing_play",
      "mechanicKey": "wing_switch_discount"
    }
  },
  {
    "id": "br_6",
    "kind": "path",
    "cost": 12,
    "nx": 0.539,
    "ny": 0.54,
    "color": "#34D399",
    "systemTag": "5-back",
    "effect": {
      "positioning": 1,
      "composure": 1
    },
    "neighbors": [
      "fus_5-back_wing_play",
      "fm_5-3-2"
    ]
  },
  {
    "id": "fus_4-back_counter",
    "kind": "fusion",
    "cost": 42,
    "nx": 0.802,
    "ny": 0.556,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "styleTag": "counter",
    "effect": {
      "pace": 2,
      "shooting": 1
    },
    "mods": {
      "throughPassBias": 0.05,
      "gkQuickLaunch": false
    },
    "neighbors": [
      "counter_p6",
      "fm_4-4-2",
      "br_7"
    ],
    "aspect": {
      "id": "asp_4_cnt",
      "nodeId": "fus_4-back_counter",
      "system": "4-back",
      "style": "counter",
      "mechanicKey": "clear_counter_stack"
    }
  },
  {
    "id": "br_7",
    "kind": "path",
    "cost": 12,
    "nx": 0.647,
    "ny": 0.421,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "effect": {
      "positioning": 1,
      "composure": 1
    },
    "neighbors": [
      "fus_4-back_counter",
      "fm_4-4-2"
    ]
  },
  {
    "id": "fus_3-back_counter",
    "kind": "fusion",
    "cost": 42,
    "nx": 0.797,
    "ny": 0.667,
    "color": "#F472B6",
    "systemTag": "3-back",
    "styleTag": "counter",
    "effect": {
      "pace": 2,
      "shooting": 1
    },
    "mods": {
      "throughPassBias": 0.05,
      "gkQuickLaunch": false
    },
    "neighbors": [
      "counter_p6",
      "fm_3-4-2-1",
      "br_8"
    ],
    "aspect": {
      "id": "asp_3_cnt",
      "nodeId": "fus_3-back_counter",
      "system": "3-back",
      "style": "counter",
      "mechanicKey": "counter_pass_speed"
    }
  },
  {
    "id": "br_8",
    "kind": "path",
    "cost": 12,
    "nx": 0.71,
    "ny": 0.666,
    "color": "#F472B6",
    "systemTag": "3-back",
    "effect": {
      "positioning": 1,
      "composure": 1
    },
    "neighbors": [
      "fus_3-back_counter",
      "fm_3-4-2-1"
    ]
  },
  {
    "id": "fus_5-back_counter",
    "kind": "fusion",
    "cost": 42,
    "nx": 0.705,
    "ny": 0.732,
    "color": "#34D399",
    "systemTag": "5-back",
    "styleTag": "counter",
    "effect": {
      "pace": 2,
      "shooting": 1
    },
    "mods": {
      "throughPassBias": 0.05,
      "gkQuickLaunch": true
    },
    "neighbors": [
      "counter_p6",
      "fm_5-2-3",
      "br_9"
    ],
    "aspect": {
      "id": "asp_5_cnt",
      "nodeId": "fus_5-back_counter",
      "system": "5-back",
      "style": "counter",
      "mechanicKey": "absorb_max3_counter"
    }
  },
  {
    "id": "br_9",
    "kind": "path",
    "cost": 12,
    "nx": 0.498,
    "ny": 0.646,
    "color": "#34D399",
    "systemTag": "5-back",
    "effect": {
      "positioning": 1,
      "composure": 1
    },
    "neighbors": [
      "fus_5-back_counter",
      "fm_5-2-3"
    ]
  },
  {
    "id": "fus_4-back_park_bus",
    "kind": "fusion",
    "cost": 42,
    "nx": 0.563,
    "ny": 0.816,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "styleTag": "park_bus",
    "effect": {
      "defending": 2,
      "composure": 1
    },
    "mods": {
      "lineShift": -3,
      "staminaDrainMul": 0.9
    },
    "neighbors": [
      "park_bus_p6",
      "fm_4-1-2-1-2",
      "br_10"
    ],
    "aspect": {
      "id": "asp_4_bus",
      "nodeId": "fus_4-back_park_bus",
      "system": "4-back",
      "style": "park_bus",
      "mechanicKey": "bus_shield_start1"
    }
  },
  {
    "id": "br_10",
    "kind": "path",
    "cost": 12,
    "nx": 0.595,
    "ny": 0.533,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "effect": {
      "positioning": 1,
      "composure": 1
    },
    "neighbors": [
      "fus_4-back_park_bus",
      "fm_4-1-2-1-2"
    ]
  },
  {
    "id": "fus_3-back_park_bus",
    "kind": "fusion",
    "cost": 42,
    "nx": 0.505,
    "ny": 0.828,
    "color": "#F472B6",
    "systemTag": "3-back",
    "styleTag": "park_bus",
    "effect": {
      "defending": 2,
      "composure": 1
    },
    "mods": {
      "lineShift": -3,
      "staminaDrainMul": 0.9
    },
    "neighbors": [
      "park_bus_p6",
      "fm_3-4-1-2",
      "br_11"
    ],
    "aspect": {
      "id": "asp_3_bus",
      "nodeId": "fus_3-back_park_bus",
      "system": "3-back",
      "style": "park_bus",
      "mechanicKey": "gk_shield_start1"
    }
  },
  {
    "id": "br_11",
    "kind": "path",
    "cost": 12,
    "nx": 0.556,
    "ny": 0.76,
    "color": "#F472B6",
    "systemTag": "3-back",
    "effect": {
      "positioning": 1,
      "composure": 1
    },
    "neighbors": [
      "fus_3-back_park_bus",
      "fm_3-4-1-2"
    ]
  },
  {
    "id": "fus_5-back_park_bus",
    "kind": "fusion",
    "cost": 42,
    "nx": 0.399,
    "ny": 0.796,
    "color": "#34D399",
    "systemTag": "5-back",
    "styleTag": "park_bus",
    "effect": {
      "defending": 2,
      "composure": 1
    },
    "mods": {
      "lineShift": -3,
      "staminaDrainMul": 0.9
    },
    "neighbors": [
      "park_bus_p6",
      "fm_5-2-1-2",
      "br_12"
    ],
    "aspect": {
      "id": "asp_5_bus",
      "nodeId": "fus_5-back_park_bus",
      "system": "5-back",
      "style": "park_bus",
      "mechanicKey": "fortress_shield_start2"
    }
  },
  {
    "id": "br_12",
    "kind": "path",
    "cost": 12,
    "nx": 0.345,
    "ny": 0.627,
    "color": "#34D399",
    "systemTag": "5-back",
    "effect": {
      "positioning": 1,
      "composure": 1
    },
    "neighbors": [
      "fus_5-back_park_bus",
      "fm_5-2-1-2"
    ]
  },
  {
    "id": "fus_4-back_balanced",
    "kind": "fusion",
    "cost": 42,
    "nx": 0.297,
    "ny": 0.735,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "styleTag": "balanced",
    "effect": {
      "pace": 2,
      "shooting": 1
    },
    "mods": {
      "boxCrashBonus": 1,
      "longShotBias": 0.04
    },
    "neighbors": [
      "balanced_p6",
      "fm_4-4-1-1",
      "br_13"
    ],
    "aspect": {
      "id": "asp_4_bal",
      "nodeId": "fus_4-back_balanced",
      "system": "4-back",
      "style": "balanced",
      "mechanicKey": "pass4_cd_cut"
    }
  },
  {
    "id": "br_13",
    "kind": "path",
    "cost": 12,
    "nx": 0.448,
    "ny": 0.523,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "effect": {
      "positioning": 1,
      "composure": 1
    },
    "neighbors": [
      "fus_4-back_balanced",
      "fm_4-4-1-1"
    ]
  },
  {
    "id": "fus_3-back_balanced",
    "kind": "fusion",
    "cost": 42,
    "nx": 0.208,
    "ny": 0.667,
    "color": "#F472B6",
    "systemTag": "3-back",
    "styleTag": "balanced",
    "effect": {
      "pace": 2,
      "shooting": 1
    },
    "mods": {
      "boxCrashBonus": 1,
      "longShotBias": 0.04
    },
    "neighbors": [
      "balanced_p6",
      "fm_3-5-2",
      "br_14"
    ],
    "aspect": {
      "id": "asp_3_bal",
      "nodeId": "fus_3-back_balanced",
      "system": "3-back",
      "style": "balanced",
      "mechanicKey": "transition_surge"
    }
  },
  {
    "id": "br_14",
    "kind": "path",
    "cost": 12,
    "nx": 0.482,
    "ny": 0.593,
    "color": "#F472B6",
    "systemTag": "3-back",
    "effect": {
      "positioning": 1,
      "composure": 1
    },
    "neighbors": [
      "fus_3-back_balanced",
      "fm_3-5-2"
    ]
  },
  {
    "id": "fus_5-back_balanced",
    "kind": "fusion",
    "cost": 42,
    "nx": 0.2,
    "ny": 0.581,
    "color": "#34D399",
    "systemTag": "5-back",
    "styleTag": "balanced",
    "effect": {
      "pace": 2,
      "shooting": 1
    },
    "mods": {
      "boxCrashBonus": 1,
      "longShotBias": 0.04
    },
    "neighbors": [
      "balanced_p6",
      "fm_5-4-1",
      "br_15"
    ],
    "aspect": {
      "id": "asp_5_bal",
      "nodeId": "fus_5-back_balanced",
      "system": "5-back",
      "style": "balanced",
      "mechanicKey": "asp_5_bal"
    }
  },
  {
    "id": "br_15",
    "kind": "path",
    "cost": 12,
    "nx": 0.291,
    "ny": 0.643,
    "color": "#34D399",
    "systemTag": "5-back",
    "effect": {
      "positioning": 1,
      "composure": 1
    },
    "neighbors": [
      "fus_5-back_balanced",
      "fm_5-4-1"
    ]
  },
  {
    "id": "fus_4-back_tiki_taka",
    "kind": "fusion",
    "cost": 42,
    "nx": 0.19,
    "ny": 0.447,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "styleTag": "tiki_taka",
    "effect": {
      "passing": 2,
      "dribbling": 1
    },
    "mods": {
      "shortPassBias": 0.05,
      "falseNineDrop": 5
    },
    "neighbors": [
      "tiki_taka_p6",
      "fm_4-1-4-1",
      "br_16"
    ],
    "aspect": {
      "id": "asp_4_tiki",
      "nodeId": "fus_4-back_tiki_taka",
      "system": "4-back",
      "style": "tiki_taka",
      "mechanicKey": "pass5_card_discount"
    }
  },
  {
    "id": "br_16",
    "kind": "path",
    "cost": 12,
    "nx": 0.252,
    "ny": 0.4,
    "color": "#60A5FA",
    "systemTag": "4-back",
    "effect": {
      "positioning": 1,
      "composure": 1
    },
    "neighbors": [
      "fus_4-back_tiki_taka",
      "fm_4-1-4-1"
    ]
  },
  {
    "id": "fus_3-back_tiki_taka",
    "kind": "fusion",
    "cost": 42,
    "nx": 0.175,
    "ny": 0.337,
    "color": "#F472B6",
    "systemTag": "3-back",
    "styleTag": "tiki_taka",
    "effect": {
      "passing": 2,
      "dribbling": 1
    },
    "mods": {
      "shortPassBias": 0.05,
      "falseNineDrop": 0
    },
    "neighbors": [
      "tiki_taka_p6",
      "fm_3-4-3",
      "br_17"
    ],
    "aspect": {
      "id": "asp_3_tiki",
      "nodeId": "fus_3-back_tiki_taka",
      "system": "3-back",
      "style": "tiki_taka",
      "mechanicKey": "pass5_cd_cut2"
    }
  },
  {
    "id": "br_17",
    "kind": "path",
    "cost": 12,
    "nx": 0.452,
    "ny": 0.467,
    "color": "#F472B6",
    "systemTag": "3-back",
    "effect": {
      "positioning": 1,
      "composure": 1
    },
    "neighbors": [
      "fus_3-back_tiki_taka",
      "fm_3-4-3"
    ]
  },
  {
    "id": "fus_5-back_tiki_taka",
    "kind": "fusion",
    "cost": 42,
    "nx": 0.292,
    "ny": 0.271,
    "color": "#34D399",
    "systemTag": "5-back",
    "styleTag": "tiki_taka",
    "effect": {
      "passing": 2,
      "dribbling": 1
    },
    "mods": {
      "shortPassBias": 0.05,
      "falseNineDrop": 0
    },
    "neighbors": [
      "tiki_taka_p6",
      "fm_5-3-2",
      "br_18"
    ],
    "aspect": {
      "id": "asp_5_tiki",
      "nodeId": "fus_5-back_tiki_taka",
      "system": "5-back",
      "style": "tiki_taka",
      "mechanicKey": "deep_buildup_refresh"
    }
  },
  {
    "id": "br_18",
    "kind": "path",
    "cost": 12,
    "nx": 0.299,
    "ny": 0.47,
    "color": "#34D399",
    "systemTag": "5-back",
    "effect": {
      "positioning": 1,
      "composure": 1
    },
    "neighbors": [
      "fus_5-back_tiki_taka",
      "fm_5-3-2"
    ]
  },
  {
    "id": "br_19",
    "kind": "path",
    "cost": 12,
    "nx": 0.192,
    "ny": 0.391,
    "color": "#38BDF8",
    "effect": {
      "stamina": 2,
      "positioning": 1
    },
    "neighbors": [
      "fm_4-1-4-1",
      "tiki_taka_p3"
    ]
  },
  {
    "id": "br_20",
    "kind": "path",
    "cost": 12,
    "nx": 0.241,
    "ny": 0.294,
    "color": "#38BDF8",
    "effect": {
      "stamina": 2,
      "positioning": 1
    },
    "neighbors": [
      "fm_4-3-3",
      "tiki_taka_p4"
    ]
  },
  {
    "id": "br_21",
    "kind": "path",
    "cost": 12,
    "nx": 0.376,
    "ny": 0.205,
    "color": "#EF4444",
    "effect": {
      "stamina": 2,
      "positioning": 1
    },
    "neighbors": [
      "fm_4-2-3-1",
      "gegenpress_p3"
    ]
  },
  {
    "id": "br_22",
    "kind": "path",
    "cost": 12,
    "nx": 0.484,
    "ny": 0.183,
    "color": "#EF4444",
    "effect": {
      "stamina": 2,
      "positioning": 1
    },
    "neighbors": [
      "fm_4-4-2",
      "gegenpress_p4"
    ]
  },
  {
    "id": "br_23",
    "kind": "path",
    "cost": 12,
    "nx": 0.611,
    "ny": 0.19,
    "color": "#EF4444",
    "effect": {
      "stamina": 2,
      "positioning": 1
    },
    "neighbors": [
      "fm_4-1-2-1-2",
      "gegenpress_p5"
    ]
  },
  {
    "id": "br_24",
    "kind": "path",
    "cost": 12,
    "nx": 0.687,
    "ny": 0.248,
    "color": "#F59E0B",
    "effect": {
      "stamina": 2,
      "positioning": 1
    },
    "neighbors": [
      "fm_4-4-1-1",
      "wing_play_p3"
    ]
  },
  {
    "id": "br_25",
    "kind": "path",
    "cost": 12,
    "nx": 0.77,
    "ny": 0.322,
    "color": "#F59E0B",
    "effect": {
      "stamina": 2,
      "positioning": 1
    },
    "neighbors": [
      "fm_4-2-2-2",
      "wing_play_p4"
    ]
  },
  {
    "id": "br_26",
    "kind": "path",
    "cost": 12,
    "nx": 0.23,
    "ny": 0.349,
    "color": "#38BDF8",
    "effect": {
      "stamina": 2,
      "positioning": 1
    },
    "neighbors": [
      "fm_4-3-2-1",
      "tiki_taka_p5"
    ]
  },
  {
    "id": "br_27",
    "kind": "path",
    "cost": 12,
    "nx": 0.808,
    "ny": 0.467,
    "color": "#F59E0B",
    "effect": {
      "stamina": 2,
      "positioning": 1
    },
    "neighbors": [
      "fm_3-5-2",
      "wing_play_p5"
    ]
  },
  {
    "id": "br_28",
    "kind": "path",
    "cost": 12,
    "nx": 0.806,
    "ny": 0.612,
    "color": "#A855F7",
    "effect": {
      "stamina": 2,
      "positioning": 1
    },
    "neighbors": [
      "fm_3-4-3",
      "counter_p3"
    ]
  },
  {
    "id": "br_29",
    "kind": "path",
    "cost": 12,
    "nx": 0.752,
    "ny": 0.702,
    "color": "#A855F7",
    "effect": {
      "stamina": 2,
      "positioning": 1
    },
    "neighbors": [
      "fm_3-4-2-1",
      "counter_p4"
    ]
  },
  {
    "id": "br_30",
    "kind": "path",
    "cost": 12,
    "nx": 0.612,
    "ny": 0.787,
    "color": "#22C55E",
    "effect": {
      "stamina": 2,
      "positioning": 1
    },
    "neighbors": [
      "fm_3-4-1-2",
      "park_bus_p3"
    ]
  },
  {
    "id": "br_31",
    "kind": "path",
    "cost": 12,
    "nx": 0.455,
    "ny": 0.802,
    "color": "#22C55E",
    "effect": {
      "stamina": 2,
      "positioning": 1
    },
    "neighbors": [
      "fm_5-4-1",
      "park_bus_p4"
    ]
  },
  {
    "id": "br_32",
    "kind": "path",
    "cost": 12,
    "nx": 0.252,
    "ny": 0.702,
    "color": "#2DD4BF",
    "effect": {
      "stamina": 2,
      "positioning": 1
    },
    "neighbors": [
      "fm_5-3-2",
      "balanced_p3"
    ]
  }
];

export const SKILL_WEB_NODES: SkillWebNode[] = RAW_SKILL_WEB_NODES.map(hydrateSkillNode);

export function getSkillRankUpgradeSpent(rank: number): number {
  let spent = 0;
  if (rank >= 2) spent += SKILL_RANK_UPGRADE_COSTS[2];
  if (rank >= 3) spent += SKILL_RANK_UPGRADE_COSTS[3];
  return spent;
}

export function getSkillTotalInvestedPoints(
  unlockedIds: string[],
  skillRanks?: Record<string, number>
): number {
  let total = 0;
  for (const id of unlockedIds) {
    total += getSkillRankUpgradeSpent(skillRanks?.[id] ?? 1);
  }
  return total;
}

export function computeSkillBonusRank(
  node: SkillWebNode,
  ctx: {
    formation: FormationName;
    style: TacticalStyle;
    unlockedIds: string[];
    formationMasteryLv?: number;
    styleMasteryLv?: number;
    perkSynergies?: PerkSkillSynergyFlags;
  }
): number {
  if (!node.activeSkill) return 0;
  const activeSys = getDefenseSystem(ctx.formation);
  const fmLv = ctx.formationMasteryLv ?? 1;
  const stLv = ctx.styleMasteryLv ?? 1;
  let masteryBonus = 0;
  if (node.formationTag) {
    if (node.formationTag === ctx.formation) {
      masteryBonus = fmLv >= 3 ? 2 : fmLv >= 2 ? 1 : 0;
    }
  } else if (node.styleTag) {
    if (node.styleTag === ctx.style) {
      masteryBonus = stLv >= 3 ? 2 : stLv >= 2 ? 1 : 0;
    }
  } else {
    const bestLv = Math.max(fmLv, stLv);
    masteryBonus = bestLv >= 3 ? 2 : bestLv >= 2 ? 1 : 0;
  }

  let perkBonus = 0;
  const vfx = node.activeSkill.vfxTheme;
  const elem = node.activeSkill.linkedElement;
  if (ctx.perkSynergies) {
    if ((vfx === 'att' || elem === 'blitz' || elem === 'wing') && ctx.perkSynergies.attackTier >= 1) {
      perkBonus = 1;
    } else if ((vfx === 'def' || elem === 'iron') && ctx.perkSynergies.defenseTier >= 1) {
      perkBonus = 1;
    } else if ((vfx === 'ult' || elem === 'pass' || elem === 'press') && ctx.perkSynergies.controlTier >= 1) {
      perkBonus = 1;
    }
  }

  const asp5BalBonus =
    ctx.unlockedIds.includes('fus_5-back_balanced') && activeSys === '5-back' && ctx.style === 'balanced'
      ? 1
      : 0;

  return Math.min(2, masteryBonus + perkBonus + asp5BalBonus);
}

export function getActiveLegendaryAspects(
  unlockedIds: string[],
  formation: FormationName,
  style: TacticalStyle
): ActiveLegendaryAspect[] {
  const unlockedSet = new Set(unlockedIds);
  const activeSys = getDefenseSystem(formation);
  const res: ActiveLegendaryAspect[] = [];
  for (const node of SKILL_WEB_NODES) {
    if (
      node.kind === 'fusion' &&
      node.aspect &&
      unlockedSet.has(node.id) &&
      node.systemTag === activeSys &&
      node.styleTag === style
    ) {
      res.push(node.aspect);
    }
  }
  return res;
}

export function isActiveSkillNode(node: SkillWebNode): boolean {
  return !!node.activeSkill;
}

export function getUnlockedActiveSkillNodes(unlockedIds: string[]): SkillWebNode[] {
  const set = new Set(unlockedIds);
  return SKILL_WEB_NODES.filter(n => set.has(n.id) && !!n.activeSkill);
}

export function toEquippedActiveSkill(
  node: SkillWebNode,
  opts?: {
    rank?: number;
    bonusRank?: number;
    mutationChoice?: SkillBranchChoice;
  }
): EquippedActiveSkill | null {
  if (!node.activeSkill) return null;
  const s = node.activeSkill;
  const rank = Math.max(1, Math.min(3, opts?.rank ?? 1));
  const bonusRank = Math.max(0, Math.min(2, opts?.bonusRank ?? 0));
  const effectiveRank = Math.min(5, rank + bonusRank);
  const powerMul = 1 + (effectiveRank - 1) * 0.2;
  const scaleDelta = (val?: number) => (val !== undefined ? Math.round(val * powerMul) : undefined);

  const chosenMutation =
    effectiveRank >= 2 && s.mutations
      ? s.mutations.find(m => m.choice === (opts?.mutationChoice ?? 'A')) ?? s.mutations[0]
      : undefined;

  let durationMinutes = s.durationMinutes + (effectiveRank >= 3 ? 2 : 0) + (effectiveRank >= 5 ? 2 : 0);
  if (chosenMutation?.tag === 'double_duration') {
    durationMinutes *= 2;
  }
  const cooldownMinutes = Math.max(4, s.cooldownMinutes - (effectiveRank >= 2 ? 1 : 0) - (effectiveRank >= 4 ? 1 : 0));
  const maxPerMatch = s.maxPerMatch + (effectiveRank >= 4 ? 1 : 0);

  const scaledEffect: CommandCardEffect = {
    ...s.effect,
    id: `sk_${node.id}`,
    name: s.name,
    durationMinutes,
    element: s.linkedElement,
    passingDelta: scaleDelta(s.effect.passingDelta),
    shootingDelta: scaleDelta(s.effect.shootingDelta),
    defendingDelta: scaleDelta(s.effect.defendingDelta),
    paceDelta: scaleDelta(s.effect.paceDelta),
    composureDelta: scaleDelta(s.effect.composureDelta),
    goalkeepingDelta: scaleDelta(s.effect.goalkeepingDelta),
    fitnessInstantDelta: scaleDelta(s.effect.fitnessInstantDelta),
  };

  return {
    id: node.id,
    name: s.name,
    situation: s.situation,
    situationLabel: s.situationLabel,
    minFamiliarity: s.minFamiliarity,
    minChemistry: s.minChemistry,
    cooldownMinutes,
    maxPerMatch,
    durationMinutes,
    powerLabel: `R${effectiveRank} · ${s.powerLabel}`,
    effect: scaledEffect,
    rank,
    bonusRank,
    effectiveRank,
    mutationChoice: chosenMutation?.choice,
    mutationTag: chosenMutation?.tag,
    mutationLabel: chosenMutation ? `${chosenMutation.choice}:${chosenMutation.name}` : undefined,
    instantAction: s.instantAction,
    instantLabel: s.instantLabel,
    vfxTheme: s.vfxTheme,
    linkedElement: s.linkedElement,
    styleTag: node.styleTag,
  };
}

export function getSkillWebSummaryStats(): { total: number; activeCount: number; modifierCount: number } {
  const activeCount = SKILL_WEB_NODES.filter(n => !!n.activeSkill).length;
  return {
    total: SKILL_WEB_NODES.length,
    activeCount,
    modifierCount: SKILL_WEB_NODES.length - activeCount,
  };
}

export function getOriginForStyle(style: TacticalStyle): string {
  return STYLE_ORIGIN_MAP[style] ?? 'ori_tiki';
}

export function getOriginForFormation(formation: FormationName): string {
  const sys = getDefenseSystem(formation);
  return sys === '4-back' ? 'sys_4back' : sys === '3-back' ? 'sys_3back' : 'sys_5back';
}

export function canUnlockNode(nodeId: string, unlockedIds: string[]): boolean {
  if (unlockedIds.includes(nodeId)) return false;
  const node = SKILL_WEB_NODES.find(n => n.id === nodeId);
  if (!node) return false;
  if (node.kind === 'origin') return true;
  return node.neighbors.some(nb => unlockedIds.includes(nb));
}

export function getSkillWebEdges(): Array<[SkillWebNode, SkillWebNode]> {
  const map = new Map(SKILL_WEB_NODES.map(n => [n.id, n]));
  const seen = new Set<string>();
  const edges: Array<[SkillWebNode, SkillWebNode]> = [];
  for (const n of SKILL_WEB_NODES) {
    for (const nbId of n.neighbors) {
      const key = n.id < nbId ? `${n.id}|${nbId}` : `${nbId}|${n.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const nb = map.get(nbId);
      if (nb) edges.push([n, nb]);
    }
  }
  return edges;
}

export function isNodeResonating(node: SkillWebNode, formation: FormationName, style: TacticalStyle): boolean {
  const sys = getDefenseSystem(formation);
  if (node.kind === 'formation' && node.formationTag === formation) return true;
  if (node.kind === 'fusion' && node.systemTag === sys && node.styleTag === style) return true;
  return false;
}

export function computeSkillWebMods(
  unlockedIds: string[],
  formation: FormationName,
  style: TacticalStyle
): TacticalMods {
  const map = new Map(SKILL_WEB_NODES.map(n => [n.id, n]));
  const mods: TacticalMods = {
    overlapDepthBonus: 0,
    dualOverlap: false,
    falseNineDrop: 0,
    boxCrashBonus: 0,
    lineShift: 0,
    pressDistBonus: 0,
    extraPresser: false,
    throughPassBias: 0,
    longShotBias: 0,
    crossBias: 0,
    shortPassBias: 0,
    gkQuickLaunch: false,
    staminaDrainMul: 1.0,
  };

  const activeSys = getDefenseSystem(formation);
  for (const id of unlockedIds) {
    const node = map.get(id);
    if (!node?.mods) continue;
    // 仅激活与当前战术流派/防线体系/阵型相容的行为因子（通用奇点与无标签节点始终生效），避免跨流派节点互相拉扯降智
    if (node.formationTag && node.formationTag !== formation) continue;
    if (node.styleTag && node.styleTag !== style) continue;
    if (node.systemTag && node.systemTag !== activeSys) continue;
    const mul = isNodeResonating(node, formation, style) ? 2 : 1;
    const m = node.mods;
    if (m.overlapDepthBonus) mods.overlapDepthBonus! += m.overlapDepthBonus * mul;
    if (m.dualOverlap) mods.dualOverlap = true;
    if (m.falseNineDrop) mods.falseNineDrop! += m.falseNineDrop * mul;
    if (m.boxCrashBonus) mods.boxCrashBonus! += m.boxCrashBonus;
    if (m.lineShift) mods.lineShift! += m.lineShift * mul;
    if (m.pressDistBonus) mods.pressDistBonus! += m.pressDistBonus * mul;
    if (m.extraPresser) mods.extraPresser = true;
    if (m.throughPassBias) mods.throughPassBias! += m.throughPassBias * mul;
    if (m.longShotBias) mods.longShotBias! += m.longShotBias * mul;
    if (m.crossBias) mods.crossBias! += m.crossBias * mul;
    if (m.shortPassBias) mods.shortPassBias! += m.shortPassBias * mul;
    if (m.gkQuickLaunch) mods.gkQuickLaunch = true;
    if (m.staminaDrainMul && m.staminaDrainMul < 1) {
      const reduction = (1 - m.staminaDrainMul) * mul;
      mods.staminaDrainMul = Math.max(0.70, mods.staminaDrainMul! - reduction);
    }
  }

  // 有界裁剪，防止数值失控
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  mods.overlapDepthBonus = clamp(mods.overlapDepthBonus!, 0, 12);
  mods.falseNineDrop = clamp(mods.falseNineDrop!, 0, 12);
  mods.boxCrashBonus = clamp(mods.boxCrashBonus!, 0, 2);
  mods.lineShift = clamp(mods.lineShift!, -8, 8);
  mods.pressDistBonus = clamp(mods.pressDistBonus!, 0, 8);
  mods.throughPassBias = clamp(mods.throughPassBias!, -0.10, 0.14);
  mods.longShotBias = clamp(mods.longShotBias!, -0.10, 0.14);
  mods.crossBias = clamp(mods.crossBias!, -0.10, 0.14);
  mods.shortPassBias = clamp(mods.shortPassBias!, -0.10, 0.14);
  mods.staminaDrainMul = clamp(mods.staminaDrainMul!, 0.70, 1.0);
  return mods;
}
