import { t } from '../i18n';
import type { V6FusionKeystoneDef, V6MasterySealDef, V6PassiveDef } from './types';

type RawPassive = Omit<V6PassiveDef, 'name' | 'desc'>;
type RawFusionBranch = Omit<V6FusionKeystoneDef['branchA'], 'label' | 'desc'>;
type RawFusion = Omit<V6FusionKeystoneDef, 'name' | 'branchA' | 'branchB'> & {
  branchA: RawFusionBranch;
  branchB: RawFusionBranch;
};
type RawSeal = Omit<V6MasterySealDef, 'name' | 'desc'>;

function hydratePassive(p: RawPassive): V6PassiveDef {
  return {
    ...p,
    get name() { return t(`v6ps.${p.id}.name`); },
    get desc() { return t(`v6ps.${p.id}.desc`); },
  };
}

function hydrateFusion(f: RawFusion): V6FusionKeystoneDef {
  return {
    ...f,
    get name() { return t(`v6fu.${f.id}.name`); },
    branchA: {
      ...f.branchA,
      get label() { return t(`v6fu.${f.id}.a_lbl`); },
      get desc() { return t(`v6fu.${f.id}.a_desc`); },
    },
    branchB: {
      ...f.branchB,
      get label() { return t(`v6fu.${f.id}.b_lbl`); },
      get desc() { return t(`v6fu.${f.id}.b_desc`); },
    },
  };
}

function hydrateSeal(s: RawSeal): V6MasterySealDef {
  return {
    ...s,
    get name() { return t(`v6seal.${s.id}.name`); },
    get desc() { return t(`v6seal.${s.id}.desc`); },
  };
}

const RAW_STYLE_PASSIVES: RawPassive[] = [
  {
    "id": "ps_tt_a1",
    "source": "style",
    "style": "tiki_taka",
    "tendency": "ATK",
    "tier": "origin",
    "unlockCost": 1,
    "tacticalMod": {
      "shortPassBias": 0.06
    },
    "statDelta": {
      "passing": 6,
      "composure": 5
    }
  },
  {
    "id": "ps_tt_a2",
    "source": "style",
    "style": "tiki_taka",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "throughPassBias": 0.07
    },
    "statDelta": {
      "targetLine": "MID",
      "passing": 6,
      "shooting": 5
    }
  },
  {
    "id": "ps_tt_a3",
    "source": "style",
    "style": "tiki_taka",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "freeKickRateMul": 1.25
  },
  {
    "id": "ps_tt_a4",
    "source": "style",
    "style": "tiki_taka",
    "tendency": "ATK",
    "tier": "rare",
    "unlockCost": 2,
    "tacticalMod": {
      "boxCrashBonus": 1
    },
    "hooks": [
      {
        "trigger": "onPassStreak",
        "streakTarget": 5,
        "action": "addCounter",
        "value": 1
      }
    ]
  },
  {
    "id": "ps_tt_d1",
    "source": "style",
    "style": "tiki_taka",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "interceptProbBonus": 0.05
    },
    "hooks": [
      {
        "trigger": "onPassStreak",
        "streakTarget": 6,
        "action": "healTeam",
        "value": 2
      }
    ]
  },
  {
    "id": "ps_tt_d2",
    "source": "style",
    "style": "tiki_taka",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "oppShotXgPenalty": 0.05,
    "tacticalMod": {
      "oppThroughPassBonus": -0.07
    },
    "statDelta": {
      "targetLine": "DEF",
      "composure": 8,
      "passing": 5
    }
  },
  {
    "id": "ps_tt_d3",
    "source": "style",
    "style": "tiki_taka",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "staminaDrainMul": 0.92
    }
  },
  {
    "id": "ps_tt_d4",
    "source": "style",
    "style": "tiki_taka",
    "tendency": "DEF",
    "tier": "rare",
    "unlockCost": 2,
    "hooks": [
      {
        "trigger": "onPossessionTick",
        "minPossession": 55,
        "action": "drainOppStamina",
        "value": 0.5
      }
    ]
  },
  {
    "id": "ps_gp_a1",
    "source": "style",
    "style": "gegenpress",
    "tendency": "ATK",
    "tier": "origin",
    "unlockCost": 1,
    "tacticalMod": {
      "pressDistBonus": 2,
      "lineShift": 2,
      "tempoMul": 1.03
    }
  },
  {
    "id": "ps_gp_a2",
    "source": "style",
    "style": "gegenpress",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "hooks": [
      {
        "trigger": "onTackle",
        "action": "triggerMiniBuff",
        "miniBuffPreset": "tempo_burst",
        "maxPerBuff": 1
      }
    ]
  },
  {
    "id": "ps_gp_a3",
    "source": "style",
    "style": "gegenpress",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "boxCrashBonus": 1
    },
    "statDelta": {
      "targetLine": "ATT",
      "shooting": 5
    }
  },
  {
    "id": "ps_gp_a4",
    "source": "style",
    "style": "gegenpress",
    "tendency": "ATK",
    "tier": "rare",
    "unlockCost": 2,
    "hooks": [
      {
        "trigger": "onTackle",
        "action": "addCounter",
        "value": 1
      }
    ]
  },
  {
    "id": "ps_gp_d1",
    "source": "style",
    "style": "gegenpress",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "pressDistBonus": 1,
      "foulRateMul": 0.85
    }
  },
  {
    "id": "ps_gp_d2",
    "source": "style",
    "style": "gegenpress",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "interceptProbBonus": 0.03
    },
    "hooks": [
      {
        "trigger": "onTackle",
        "action": "stealTempo",
        "value": 45
      }
    ]
  },
  {
    "id": "ps_gp_d3",
    "source": "style",
    "style": "gegenpress",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "staminaDrainMul": 0.84
    }
  },
  {
    "id": "ps_gp_d4",
    "source": "style",
    "style": "gegenpress",
    "tendency": "DEF",
    "tier": "rare",
    "unlockCost": 2,
    "tacticalMod": {
      "extraPresser": true
    },
    "hooks": [
      {
        "trigger": "onOffsideTrap",
        "action": "cutSkillCd",
        "value": 1
      }
    ]
  },
  {
    "id": "ps_wp_a1",
    "source": "style",
    "style": "wing_play",
    "tendency": "ATK",
    "tier": "origin",
    "unlockCost": 1,
    "tacticalMod": {
      "crossBias": 0.06,
      "overlapDepthBonus": 3
    },
    "statDelta": {
      "passing": 5,
      "pace": 5,
      "shooting": 3
    }
  },
  {
    "id": "ps_wp_a2",
    "source": "style",
    "style": "wing_play",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "cornerRateMul": 1.3,
    "statDelta": {
      "targetLine": "ATT",
      "shooting": 4,
      "composure": 4
    }
  },
  {
    "id": "ps_wp_a3",
    "source": "style",
    "style": "wing_play",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "boxCrashBonus": 2
    },
    "statDelta": {
      "targetLine": "ATT",
      "shooting": 6
    }
  },
  {
    "id": "ps_wp_a4",
    "source": "style",
    "style": "wing_play",
    "tendency": "ATK",
    "tier": "rare",
    "unlockCost": 2,
    "hooks": [
      {
        "trigger": "onCross",
        "action": "cutSkillCd",
        "value": 1
      }
    ]
  },
  {
    "id": "ps_wp_d1",
    "source": "style",
    "style": "wing_play",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "staminaDrainMul": 0.85
    }
  },
  {
    "id": "ps_wp_d2",
    "source": "style",
    "style": "wing_play",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "oppThroughPassBonus": -0.05
    },
    "statDelta": {
      "targetLine": "DEF",
      "defending": 6
    },
    "blockBonus": 0.08
  },
  {
    "id": "ps_wp_d3",
    "source": "style",
    "style": "wing_play",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "DEF",
      "pace": 6
    }
  },
  {
    "id": "ps_wp_d4",
    "source": "style",
    "style": "wing_play",
    "tendency": "DEF",
    "tier": "rare",
    "unlockCost": 2,
    "hooks": [
      {
        "trigger": "onIntercept",
        "action": "triggerMiniBuff",
        "miniBuffPreset": "tempo_burst",
        "maxPerBuff": 3
      }
    ]
  },
  {
    "id": "ps_ct_a1",
    "source": "style",
    "style": "counter",
    "tendency": "ATK",
    "tier": "origin",
    "unlockCost": 1,
    "tacticalMod": {
      "throughPassBias": 0.04,
      "tempoMul": 1.05
    },
    "statDelta": {
      "pace": 4,
      "passing": 3
    }
  },
  {
    "id": "ps_ct_a2",
    "source": "style",
    "style": "counter",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "ATT",
      "pace": 6,
      "passing": 4
    }
  },
  {
    "id": "ps_ct_a3",
    "source": "style",
    "style": "counter",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "ATT",
      "shooting": 5,
      "composure": 7
    }
  },
  {
    "id": "ps_ct_a4",
    "source": "style",
    "style": "counter",
    "tendency": "ATK",
    "tier": "rare",
    "unlockCost": 2,
    "maxCounterStacks": 3
  },
  {
    "id": "ps_ct_d1",
    "source": "style",
    "style": "counter",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "staminaDrainMul": 0.92,
      "oppThroughPassBonus": -0.05
    },
    "statDelta": {
      "targetLine": "DEF",
      "defending": 3
    }
  },
  {
    "id": "ps_ct_d2",
    "source": "style",
    "style": "counter",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "interceptRangeBonus": 0.45
    },
    "statDelta": {
      "targetLine": "MID",
      "defending": 4
    }
  },
  {
    "id": "ps_ct_d3",
    "source": "style",
    "style": "counter",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "gkQuickLaunch": true
    }
  },
  {
    "id": "ps_ct_d4",
    "source": "style",
    "style": "counter",
    "tendency": "DEF",
    "tier": "rare",
    "unlockCost": 2,
    "hooks": [
      {
        "trigger": "onSave",
        "action": "addCounter",
        "value": 1
      }
    ]
  },
  {
    "id": "ps_pb_d1",
    "source": "style",
    "style": "park_bus",
    "tendency": "DEF",
    "tier": "origin",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "DEF",
      "defending": 4
    },
    "blockBonus": 0.08
  },
  {
    "id": "ps_pb_d2",
    "source": "style",
    "style": "park_bus",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "oppShotXgPenalty": 0.07,
    "tacticalMod": {
      "oppThroughPassBonus": -0.04
    }
  },
  {
    "id": "ps_pb_a1",
    "source": "style",
    "style": "park_bus",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "cornerRateMul": 1.22,
    "freeKickRateMul": 1.22
  },
  {
    "id": "ps_pb_d3",
    "source": "style",
    "style": "park_bus",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "GK",
      "goalkeeping": 5
    }
  },
  {
    "id": "ps_pb_a2",
    "source": "style",
    "style": "park_bus",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "boxCrashBonus": 1
    }
  },
  {
    "id": "ps_pb_a3",
    "source": "style",
    "style": "park_bus",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "hooks": [
      {
        "trigger": "onConcede",
        "action": "cutSkillCd",
        "value": 2
      }
    ]
  },
  {
    "id": "ps_pb_d4",
    "source": "style",
    "style": "park_bus",
    "tendency": "DEF",
    "tier": "rare",
    "unlockCost": 2,
    "startingShields": 1
  },
  {
    "id": "ps_pb_a4",
    "source": "style",
    "style": "park_bus",
    "tendency": "ATK",
    "tier": "rare",
    "unlockCost": 2,
    "hooks": [
      {
        "trigger": "onCorner",
        "action": "addCounter",
        "value": 1
      }
    ]
  },
  {
    "id": "ps_bl_a1",
    "source": "style",
    "style": "balanced",
    "tendency": "ATK",
    "tier": "origin",
    "unlockCost": 1,
    "tacticalMod": {
      "shortPassBias": 0.04,
      "throughPassBias": 0.04
    },
    "statDelta": {
      "passing": 3,
      "defending": 3,
      "composure": 3
    }
  },
  {
    "id": "ps_bl_a2",
    "source": "style",
    "style": "balanced",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "boxCrashBonus": 1
    },
    "hooks": [
      {
        "trigger": "onSubIn",
        "action": "healTeam",
        "value": 5
      }
    ]
  },
  {
    "id": "ps_bl_a3",
    "source": "style",
    "style": "balanced",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "longShotBias": 0.05
    },
    "statDelta": {
      "shooting": 4
    },
    "hooks": [
      {
        "trigger": "onPassStreak",
        "streakTarget": 5,
        "action": "triggerMiniBuff",
        "miniBuffPreset": "tempo_burst",
        "maxPerBuff": 2
      }
    ]
  },
  {
    "id": "ps_bl_a4",
    "source": "style",
    "style": "balanced",
    "tendency": "ATK",
    "tier": "rare",
    "unlockCost": 2,
    "hooks": [
      {
        "trigger": "onShot",
        "action": "cutSkillCd",
        "value": 1
      }
    ]
  },
  {
    "id": "ps_bl_d1",
    "source": "style",
    "style": "balanced",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "foulRateMul": 0.82,
      "interceptProbBonus": 0.05
    },
    "statDelta": {
      "composure": 6
    }
  },
  {
    "id": "ps_bl_d2",
    "source": "style",
    "style": "balanced",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "staminaDrainMul": 0.86
    }
  },
  {
    "id": "ps_bl_d3",
    "source": "style",
    "style": "balanced",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "blockBonus": 0.06,
    "oppShotXgPenalty": 0.05,
    "tacticalMod": {
      "foulRateMul": 0.85
    },
    "statDelta": {
      "targetLine": "DEF",
      "defending": 6
    }
  },
  {
    "id": "ps_bl_d4",
    "source": "style",
    "style": "balanced",
    "tendency": "DEF",
    "tier": "rare",
    "unlockCost": 2,
    "tacticalMod": {
      "oppThroughPassBonus": -0.04
    },
    "statDelta": {
      "passing": 5,
      "composure": 5,
      "shooting": 3,
      "defending": 3
    },
    "hooks": [
      {
        "trigger": "onIntercept",
        "action": "addCounter",
        "value": 1
      }
    ]
  }
];
const RAW_SYSTEM_PASSIVES: RawPassive[] = [
  {
    "id": "sys_4_1",
    "source": "system",
    "system": "4-back",
    "tendency": "ATK",
    "tier": "origin",
    "unlockCost": 1,
    "tacticalMod": {
      "overlapDepthBonus": 2
    }
  },
  {
    "id": "sys_4_2",
    "source": "system",
    "system": "4-back",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "hooks": [
      {
        "trigger": "onOffsideTrap",
        "action": "addCounter",
        "value": 1
      }
    ]
  },
  {
    "id": "sys_4_3",
    "source": "system",
    "system": "4-back",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "staminaDrainMul": 0.94
    }
  },
  {
    "id": "sys_4_4",
    "source": "system",
    "system": "4-back",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "DEF",
      "passing": 4
    }
  },
  {
    "id": "sys_3_1",
    "source": "system",
    "system": "3-back",
    "tendency": "ATK",
    "tier": "origin",
    "unlockCost": 1,
    "tacticalMod": {
      "dualOverlap": true
    }
  },
  {
    "id": "sys_3_2",
    "source": "system",
    "system": "3-back",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "staminaDrainMul": 0.92
    }
  },
  {
    "id": "sys_3_3",
    "source": "system",
    "system": "3-back",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "DEF",
      "passing": 6
    }
  },
  {
    "id": "sys_3_4",
    "source": "system",
    "system": "3-back",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "crossBias": 0.04
    },
    "statDelta": {
      "targetLine": "DEF",
      "pace": 3
    }
  },
  {
    "id": "sys_5_1",
    "source": "system",
    "system": "5-back",
    "tendency": "DEF",
    "tier": "origin",
    "unlockCost": 1,
    "tacticalMod": {
      "gkQuickLaunch": true
    },
    "blockBonus": 0.06
  },
  {
    "id": "sys_5_2",
    "source": "system",
    "system": "5-back",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "interceptProbBonus": 0.04,
      "oppThroughPassBonus": -0.04
    }
  },
  {
    "id": "sys_5_3",
    "source": "system",
    "system": "5-back",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "throughPassBias": 0.04
    }
  },
  {
    "id": "sys_5_4",
    "source": "system",
    "system": "5-back",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "oppShotXgPenalty": 0.05
  }
];
const RAW_FORMATION_PASSIVES: RawPassive[] = [
  {
    "id": "pf_433_a",
    "source": "formation",
    "formation": "4-3-3",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "ATT",
      "shooting": 4
    },
    "directiveDurationBonus": 4,
    "directiveZoneBonus": "ATT"
  },
  {
    "id": "pf_433_d",
    "source": "formation",
    "formation": "4-3-3",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "pressDistBonus": 2
    }
  },
  {
    "id": "pf_4231_a",
    "source": "formation",
    "formation": "4-2-3-1",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "MID",
      "passing": 5
    },
    "tacticalMod": {
      "throughPassBias": 0.06
    }
  },
  {
    "id": "pf_4231_d",
    "source": "formation",
    "formation": "4-2-3-1",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "MID",
      "defending": 5
    },
    "tacticalMod": {
      "oppThroughPassBonus": -0.05
    },
    "blockBonus": 0.06
  },
  {
    "id": "pf_442_a",
    "source": "formation",
    "formation": "4-4-2",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "boxCrashBonus": 1
    },
    "statDelta": {
      "targetLine": "ATT",
      "shooting": 4
    }
  },
  {
    "id": "pf_442_d",
    "source": "formation",
    "formation": "4-4-2",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "DEF",
      "defending": 4
    }
  },
  {
    "id": "pf_41212_a",
    "source": "formation",
    "formation": "4-1-2-1-2",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "shortPassBias": 0.08
    },
    "directiveDurationBonus": 4,
    "directiveZoneBonus": "MID"
  },
  {
    "id": "pf_41212_d",
    "source": "formation",
    "formation": "4-1-2-1-2",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "MID",
      "defending": 6
    }
  },
  {
    "id": "pf_4411_a",
    "source": "formation",
    "formation": "4-4-1-1",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "MID",
      "passing": 4
    }
  },
  {
    "id": "pf_4411_d",
    "source": "formation",
    "formation": "4-4-1-1",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "staminaDrainMul": 0.9
    }
  },
  {
    "id": "pf_4141_a",
    "source": "formation",
    "formation": "4-1-4-1",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "boxCrashBonus": 1,
      "longShotBias": 0.05
    }
  },
  {
    "id": "pf_4141_d",
    "source": "formation",
    "formation": "4-1-4-1",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "MID",
      "defending": 5
    },
    "tacticalMod": {
      "pressDistBonus": 2
    }
  },
  {
    "id": "pf_4222_a",
    "source": "formation",
    "formation": "4-2-2-2",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "freeKickRateMul": 1.3,
    "statDelta": {
      "targetLine": "MID",
      "passing": 4
    }
  },
  {
    "id": "pf_4222_d",
    "source": "formation",
    "formation": "4-2-2-2",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "DEF",
      "defending": 4
    }
  },
  {
    "id": "pf_4321_a",
    "source": "formation",
    "formation": "4-3-2-1",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "longShotBias": 0.08
    },
    "statDelta": {
      "targetLine": "MID",
      "shooting": 5
    }
  },
  {
    "id": "pf_4321_d",
    "source": "formation",
    "formation": "4-3-2-1",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "blockBonus": 0.1
  },
  {
    "id": "pf_352_a",
    "source": "formation",
    "formation": "3-5-2",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "crossBias": 0.06
    },
    "directiveDurationBonus": 5,
    "directiveZoneBonus": "MID"
  },
  {
    "id": "pf_352_d",
    "source": "formation",
    "formation": "3-5-2",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "MID",
      "defending": 5
    }
  },
  {
    "id": "pf_343_a",
    "source": "formation",
    "formation": "3-4-3",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "ATT",
      "pace": 4,
      "shooting": 5
    },
    "directiveDurationBonus": 5,
    "directiveZoneBonus": "ATT"
  },
  {
    "id": "pf_343_d",
    "source": "formation",
    "formation": "3-4-3",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "pressDistBonus": 3,
      "oppThroughPassBonus": -0.06
    }
  },
  {
    "id": "pf_3421_a",
    "source": "formation",
    "formation": "3-4-2-1",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "MID",
      "passing": 5,
      "pace": 4
    }
  },
  {
    "id": "pf_3421_d",
    "source": "formation",
    "formation": "3-4-2-1",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "DEF",
      "defending": 5
    }
  },
  {
    "id": "pf_3412_a",
    "source": "formation",
    "formation": "3-4-1-2",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "throughPassBias": 0.08
    },
    "statDelta": {
      "targetLine": "ATT",
      "composure": 5
    }
  },
  {
    "id": "pf_3412_d",
    "source": "formation",
    "formation": "3-4-1-2",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "DEF",
      "defending": 5
    },
    "blockBonus": 0.08
  },
  {
    "id": "pf_541_a",
    "source": "formation",
    "formation": "5-4-1",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "ATT",
      "pace": 6,
      "composure": 6
    }
  },
  {
    "id": "pf_541_d",
    "source": "formation",
    "formation": "5-4-1",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "tacticalMod": {
      "lineShift": -3
    },
    "directiveDurationBonus": 5,
    "directiveZoneBonus": "DEF"
  },
  {
    "id": "pf_532_a",
    "source": "formation",
    "formation": "5-3-2",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "ATT",
      "pace": 5
    },
    "tacticalMod": {
      "throughPassBias": 0.06
    }
  },
  {
    "id": "pf_532_d",
    "source": "formation",
    "formation": "5-3-2",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "blockBonus": 0.05
  },
  {
    "id": "pf_523_a",
    "source": "formation",
    "formation": "5-2-3",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "ATT",
      "pace": 5,
      "shooting": 5
    },
    "tacticalMod": {
      "crossBias": 0.05
    }
  },
  {
    "id": "pf_523_d",
    "source": "formation",
    "formation": "5-2-3",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "hooks": [
      {
        "trigger": "onIntercept",
        "action": "triggerMiniBuff",
        "miniBuffPreset": "tempo_burst",
        "maxPerBuff": 2
      }
    ]
  },
  {
    "id": "pf_5212_a",
    "source": "formation",
    "formation": "5-2-1-2",
    "tendency": "ATK",
    "tier": "minor",
    "unlockCost": 1,
    "statDelta": {
      "targetLine": "MID",
      "passing": 6,
      "composure": 5
    }
  },
  {
    "id": "pf_5212_d",
    "source": "formation",
    "formation": "5-2-1-2",
    "tendency": "DEF",
    "tier": "minor",
    "unlockCost": 1,
    "oppShotXgPenalty": 0.08
  }
];
const RAW_FUSIONS: RawFusion[] = [
  {
    "id": "fuse_4_tt",
    "system": "4-back",
    "style": "tiki_taka",
    "unlockCost": 3,
    "royalDirectiveId": "fu_4_tt",
    "branchA": {
      "choice": "A",
      "tacticalMod": {
        "falseNineDrop": 5,
        "throughPassBias": 0.05
      },
      "hooks": [
        {
          "trigger": "onPassStreak",
          "streakTarget": 5,
          "action": "cutSkillCd",
          "value": 2
        },
        {
          "trigger": "onPassStreak",
          "streakTarget": 5,
          "action": "triggerMiniBuff",
          "miniBuffPreset": "tempo_burst",
          "maxPerBuff": 2
        }
      ]
    },
    "branchB": {
      "choice": "B",
      "tacticalMod": {
        "staminaDrainMul": 0.85
      },
      "hooks": [
        {
          "trigger": "onPassStreak",
          "streakTarget": 6,
          "action": "healTeam",
          "value": 2
        }
      ]
    }
  },
  {
    "id": "fuse_4_gp",
    "system": "4-back",
    "style": "gegenpress",
    "unlockCost": 3,
    "royalDirectiveId": "fu_4_gp",
    "branchA": {
      "choice": "A",
      "hooks": [
        {
          "trigger": "onTackle",
          "action": "cutSkillCd",
          "value": 3
        },
        {
          "trigger": "onTackle",
          "action": "addCounter",
          "value": 1
        }
      ]
    },
    "branchB": {
      "choice": "B",
      "tacticalMod": {
        "staminaDrainMul": 0.78
      }
    }
  },
  {
    "id": "fuse_4_wp",
    "system": "4-back",
    "style": "wing_play",
    "unlockCost": 3,
    "royalDirectiveId": "fu_4_wp",
    "branchA": {
      "choice": "A",
      "tacticalMod": {
        "dualOverlap": true,
        "oppThroughPassBonus": -0.05
      },
      "maxCounterStacks": 3,
      "hooks": [
        {
          "trigger": "onCross",
          "action": "addCounter",
          "value": 1
        }
      ]
    },
    "branchB": {
      "choice": "B",
      "tacticalMod": {
        "crossBias": 0.05,
        "boxCrashBonus": 1
      },
      "hooks": [
        {
          "trigger": "onCross",
          "action": "healTeam",
          "value": 2
        },
        {
          "trigger": "onCorner",
          "action": "healTeam",
          "value": 2
        }
      ]
    }
  },
  {
    "id": "fuse_4_ct",
    "system": "4-back",
    "style": "counter",
    "unlockCost": 3,
    "royalDirectiveId": "fu_4_ct",
    "branchA": {
      "choice": "A",
      "hooks": [
        {
          "trigger": "onSave",
          "action": "addCounter",
          "value": 1
        },
        {
          "trigger": "onSave",
          "action": "grantBypassOffside",
          "value": 40
        }
      ]
    },
    "branchB": {
      "choice": "B",
      "hooks": [
        {
          "trigger": "onIntercept",
          "action": "cutSkillCd",
          "value": 2
        }
      ]
    }
  },
  {
    "id": "fuse_4_pb",
    "system": "4-back",
    "style": "park_bus",
    "unlockCost": 3,
    "royalDirectiveId": "fu_4_pb",
    "branchA": {
      "choice": "A",
      "hooks": [
        {
          "trigger": "onBlock",
          "action": "cutSkillCd",
          "value": 3
        },
        {
          "trigger": "onBlock",
          "action": "addCounter",
          "value": 1
        }
      ]
    },
    "branchB": {
      "choice": "B",
      "startingShields": 1,
      "hooks": [
        {
          "trigger": "onDirectiveEnd",
          "requireZeroConceded": true,
          "action": "healTeam",
          "value": 5
        }
      ]
    }
  },
  {
    "id": "fuse_4_bl",
    "system": "4-back",
    "style": "balanced",
    "unlockCost": 3,
    "royalDirectiveId": "fu_4_bl",
    "branchA": {
      "choice": "A",
      "tacticalMod": {
        "tempoMul": 1.04,
        "blockBonus": 0.05,
        "interceptProbBonus": 0.04
      },
      "skillTempRankBonus": 1
    },
    "branchB": {
      "choice": "B",
      "tacticalMod": {
        "shortPassBias": 0.04,
        "blockBonus": 0.05
      },
      "directiveDurationBonus": 4
    }
  },
  {
    "id": "fuse_3_tt",
    "system": "3-back",
    "style": "tiki_taka",
    "unlockCost": 3,
    "royalDirectiveId": "fu_3_tt",
    "branchA": {
      "choice": "A",
      "skillDualBranch": true
    },
    "branchB": {
      "choice": "B",
      "hooks": [
        {
          "trigger": "onPossessionTick",
          "minPossession": 55,
          "action": "drainOppStamina",
          "value": 0.8
        },
        {
          "trigger": "onPossessionTick",
          "minPossession": 55,
          "action": "healTeam",
          "value": 0.4
        }
      ]
    }
  },
  {
    "id": "fuse_3_gp",
    "system": "3-back",
    "style": "gegenpress",
    "unlockCost": 3,
    "royalDirectiveId": "fu_3_gp",
    "branchA": {
      "choice": "A",
      "hooks": [
        {
          "trigger": "onTackle",
          "action": "stealTempo",
          "value": 60
        },
        {
          "trigger": "onTackle",
          "action": "addCounter",
          "value": 1
        }
      ]
    },
    "branchB": {
      "choice": "B",
      "tacticalMod": {
        "staminaDrainMul": 0.85
      }
    }
  },
  {
    "id": "fuse_3_wp",
    "system": "3-back",
    "style": "wing_play",
    "unlockCost": 3,
    "royalDirectiveId": "fu_3_wp",
    "branchA": {
      "choice": "A",
      "tacticalMod": {
        "boxCrashBonus": 1,
        "oppThroughPassBonus": -0.06
      },
      "hooks": [
        {
          "trigger": "onCross",
          "action": "cutSkillCd",
          "value": 2
        },
        {
          "trigger": "onCross",
          "action": "addCounter",
          "value": 1
        }
      ]
    },
    "branchB": {
      "choice": "B",
      "tacticalMod": {
        "staminaDrainMul": 0.8
      }
    }
  },
  {
    "id": "fuse_3_ct",
    "system": "3-back",
    "style": "counter",
    "unlockCost": 3,
    "royalDirectiveId": "fu_3_ct",
    "branchA": {
      "choice": "A",
      "maxCounterStacks": 3,
      "tacticalMod": {
        "throughPassBias": 0.08
      }
    },
    "branchB": {
      "choice": "B",
      "hooks": [
        {
          "trigger": "onIntercept",
          "action": "grantBypassOffside",
          "value": 40
        }
      ]
    }
  },
  {
    "id": "fuse_3_pb",
    "system": "3-back",
    "style": "park_bus",
    "unlockCost": 3,
    "royalDirectiveId": "fu_3_pb",
    "branchA": {
      "choice": "A",
      "tacticalMod": {
        "boxCrashBonus": 1
      },
      "hooks": [
        {
          "trigger": "onCorner",
          "action": "grantOnTarget",
          "value": 50
        }
      ]
    },
    "branchB": {
      "choice": "B",
      "hooks": [
        {
          "trigger": "onBlock",
          "action": "addShield",
          "value": 1
        }
      ]
    }
  },
  {
    "id": "fuse_3_bl",
    "system": "3-back",
    "style": "balanced",
    "unlockCost": 3,
    "royalDirectiveId": "fu_3_bl",
    "branchA": {
      "choice": "A",
      "hooks": [
        {
          "trigger": "onSubIn",
          "action": "extendDirective",
          "value": 5
        },
        {
          "trigger": "onSubIn",
          "action": "addCounter",
          "value": 1
        }
      ]
    },
    "branchB": {
      "choice": "B",
      "tacticalMod": {
        "blockBonus": 0.06,
        "oppShotXgPenalty": 0.04
      },
      "hooks": [
        {
          "trigger": "onSubIn",
          "action": "healTeam",
          "value": 6
        }
      ]
    }
  },
  {
    "id": "fuse_5_tt",
    "system": "5-back",
    "style": "tiki_taka",
    "unlockCost": 3,
    "royalDirectiveId": "fu_5_tt",
    "branchA": {
      "choice": "A",
      "hooks": [
        {
          "trigger": "onPassStreak",
          "streakTarget": 4,
          "action": "cutSkillCd",
          "value": 1
        }
      ]
    },
    "branchB": {
      "choice": "B",
      "immunityFlags": {
        "immuneHighPressTackle": true
      }
    }
  },
  {
    "id": "fuse_5_gp",
    "system": "5-back",
    "style": "gegenpress",
    "unlockCost": 3,
    "royalDirectiveId": "fu_5_gp",
    "branchA": {
      "choice": "A",
      "hooks": [
        {
          "trigger": "onTackle",
          "action": "addCounter",
          "value": 1
        },
        {
          "trigger": "onTackle",
          "action": "triggerMiniBuff",
          "miniBuffPreset": "tempo_burst",
          "maxPerBuff": 2
        }
      ]
    },
    "branchB": {
      "choice": "B",
      "tacticalMod": {
        "staminaDrainMul": 0.82
      }
    }
  },
  {
    "id": "fuse_5_wp",
    "system": "5-back",
    "style": "wing_play",
    "unlockCost": 3,
    "royalDirectiveId": "fu_5_wp",
    "branchA": {
      "choice": "A",
      "tacticalMod": {
        "dualOverlap": true,
        "overlapDepthBonus": 4
      },
      "hooks": [
        {
          "trigger": "onCross",
          "action": "addCounter",
          "value": 1
        }
      ]
    },
    "branchB": {
      "choice": "B",
      "tacticalMod": {
        "blockBonus": 0.06,
        "staminaDrainMul": 0.9
      },
      "hooks": [
        {
          "trigger": "onDirectiveEnd",
          "requireZeroConceded": true,
          "action": "healTeam",
          "value": 6
        }
      ]
    }
  },
  {
    "id": "fuse_5_ct",
    "system": "5-back",
    "style": "counter",
    "unlockCost": 3,
    "royalDirectiveId": "fu_5_ct",
    "branchA": {
      "choice": "A",
      "hooks": [
        {
          "trigger": "onDirectiveEnd",
          "action": "triggerMiniBuff",
          "miniBuffPreset": "counter_burst"
        }
      ]
    },
    "branchB": {
      "choice": "B",
      "hooks": [
        {
          "trigger": "onSave",
          "action": "addCounter",
          "value": 1
        },
        {
          "trigger": "onSave",
          "action": "cutSkillCd",
          "value": 2
        }
      ]
    }
  },
  {
    "id": "fuse_5_pb",
    "system": "5-back",
    "style": "park_bus",
    "unlockCost": 3,
    "royalDirectiveId": "fu_5_pb",
    "branchA": {
      "choice": "A",
      "tacticalMod": {
        "blockBonus": 0.05,
        "oppThroughPassBonus": -0.04
      },
      "hooks": [
        {
          "trigger": "onBlock",
          "action": "addCounter",
          "value": 1
        }
      ]
    },
    "branchB": {
      "choice": "B",
      "tacticalMod": {
        "staminaDrainMul": 0.88
      },
      "hooks": [
        {
          "trigger": "onDirectiveEnd",
          "requireZeroConceded": true,
          "action": "healTeam",
          "value": 12
        }
      ]
    }
  },
  {
    "id": "fuse_5_bl",
    "system": "5-back",
    "style": "balanced",
    "unlockCost": 3,
    "royalDirectiveId": "fu_5_bl",
    "branchA": {
      "choice": "A",
      "skillTempRankBonus": 1
    },
    "branchB": {
      "choice": "B",
      "tacticalMod": {
        "blockBonus": 0.1,
        "staminaDrainMul": 0.9
      },
      "hooks": [
        {
          "trigger": "onBlock",
          "action": "healTeam",
          "value": 1.5
        }
      ]
    }
  }
];
const RAW_SEALS: RawSeal[] = [
  {
    "id": "seal_tt",
    "style": "tiki_taka",
    "unlockCost": 3,
    "activeSkillId": "sk_m_tt",
    "directiveDurationBonus": 5
  },
  {
    "id": "seal_gp",
    "style": "gegenpress",
    "unlockCost": 3,
    "activeSkillId": "sk_m_gp",
    "staminaDiscount": 0.25
  },
  {
    "id": "seal_wp",
    "style": "wing_play",
    "unlockCost": 3,
    "activeSkillId": "sk_m_wp",
    "cornerMulBonus": 1.2,
    "hooks": [
      {
        "trigger": "onCross",
        "action": "addCounter",
        "value": 1
      },
      {
        "trigger": "onCross",
        "action": "triggerMiniBuff",
        "miniBuffPreset": "pace_burst",
        "maxPerBuff": 2
      }
    ]
  },
  {
    "id": "seal_ct",
    "style": "counter",
    "unlockCost": 3,
    "activeSkillId": "sk_m_ct",
    "hooks": [
      {
        "trigger": "onTackle",
        "action": "addCounter",
        "value": 1
      }
    ]
  },
  {
    "id": "seal_pb",
    "style": "park_bus",
    "unlockCost": 3,
    "activeSkillId": "sk_m_pb",
    "hooks": [
      {
        "trigger": "onDirectiveEnd",
        "requireZeroConceded": true,
        "action": "healTeam",
        "value": 6
      }
    ]
  },
  {
    "id": "seal_bl",
    "style": "balanced",
    "unlockCost": 3,
    "activeSkillId": "sk_m_bl",
    "extraEmergencyCall": true,
    "hooks": [
      {
        "trigger": "onDirectiveEnd",
        "requireZeroConceded": true,
        "action": "healTeam",
        "value": 5
      }
    ]
  }
];

export const V6_STYLE_PASSIVES: V6PassiveDef[] = RAW_STYLE_PASSIVES.map(hydratePassive);
export const V6_SYSTEM_PASSIVES: V6PassiveDef[] = RAW_SYSTEM_PASSIVES.map(hydratePassive);
export const V6_FORMATION_PASSIVES: V6PassiveDef[] = RAW_FORMATION_PASSIVES.map(hydratePassive);

export const V6_ALL_PASSIVES: V6PassiveDef[] = [
  ...V6_STYLE_PASSIVES,
  ...V6_SYSTEM_PASSIVES,
  ...V6_FORMATION_PASSIVES,
];

export const V6_PASSIVE_MAP: Record<string, V6PassiveDef> = Object.fromEntries(
  V6_ALL_PASSIVES.map(p => [p.id, p])
);

export const V6_FUSION_KEYSTONES: V6FusionKeystoneDef[] = RAW_FUSIONS.map(hydrateFusion);

export const V6_FUSION_MAP: Record<string, V6FusionKeystoneDef> = Object.fromEntries(
  V6_FUSION_KEYSTONES.map(f => [f.id, f])
);

export const V6_MASTERY_SEALS: V6MasterySealDef[] = RAW_SEALS.map(hydrateSeal);

export const V6_MASTERY_SEAL_MAP: Record<string, V6MasterySealDef> = Object.fromEntries(
  V6_MASTERY_SEALS.map(m => [m.id, m])
);
