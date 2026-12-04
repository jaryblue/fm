import {
  CardAffix,
  CardGene,
  CommandCardEffect,
  TacticalStyle,
} from '../../engine/src/types';
import { t } from './i18n';

export type CardTier = 0 | 1 | 2 | 3;

export interface V5CardTemplate extends Omit<CommandCardEffect, 'id'> {
  catalogId: string;
  tier: CardTier;
  cost: number;
  gene: CardGene;
  styleTag?: TacticalStyle;
  maxUses?: number;
  isBase?: boolean;
  isChemical?: boolean;
  recipeGenes?: CardGene[];
  summary: string;
}

type RawAffix = Omit<CardAffix, 'name' | 'desc'>;
type RawCard = Omit<V5CardTemplate, 'name' | 'summary' | 'comboRule' | 'chainEffect'> & {
  comboRule?: Omit<NonNullable<V5CardTemplate['comboRule']>, 'label'>;
  hasComboLabel?: boolean;
  chainEffect?: Omit<NonNullable<V5CardTemplate['chainEffect']>, 'label'>;
  hasChainLabel?: boolean;
};

function hydrateAffix(a: RawAffix): CardAffix {
  return {
    ...a,
    get name() { return t(`v5aff.${a.id}.name`); },
    get desc() { return t(`v5aff.${a.id}.desc`); },
  };
}

function hydrateCard(c: RawCard): V5CardTemplate {
  const { comboRule, hasComboLabel, chainEffect, hasChainLabel, ...rest } = c;
  const id = c.catalogId;
  return {
    ...rest,
    get name() { return t(`v5card.${id}.name`); },
    get summary() { return t(`v5card.${id}.sum`); },
    ...(comboRule ? {
      comboRule: {
        ...comboRule,
        get label() { return hasComboLabel ? t(`v5card.${id}.combo`) : ''; },
      },
    } : {}),
    ...(chainEffect ? {
      chainEffect: {
        ...chainEffect,
        get label() { return hasChainLabel ? t(`v5card.${id}.chain`) : ''; },
      },
    } : {}),
  };
}

const RAW_AFFIXES: RawAffix[] = [
  {
    "id": "af_pos_zero_cost",
    "kind": "positive",
    "costDelta": -1
  },
  {
    "id": "af_pos_extra_use",
    "kind": "positive",
    "usesBonus": 1
  },
  {
    "id": "af_pos_innate",
    "kind": "positive",
    "innateOpeningHand": true
  },
  {
    "id": "af_pos_any_stance",
    "kind": "positive",
    "anyStanceCombo": true
  },
  {
    "id": "af_pos_refund",
    "kind": "positive",
    "energyRefundBonus": 1
  },
  {
    "id": "af_neg_cards",
    "kind": "negative",
    "foulRateMul": 2
  },
  {
    "id": "af_neg_fatigue",
    "kind": "negative",
    "endFitnessPenalty": -14
  },
  {
    "id": "af_neg_highline",
    "kind": "negative",
    "lineShiftDelta": 6,
    "defPacePenalty": -8
  },
  {
    "id": "af_neg_lonewolf",
    "kind": "negative",
    "chemistryPenalty": -15
  },
  {
    "id": "af_neg_heavy",
    "kind": "negative",
    "allPacePenalty": -5
  },
  {
    "id": "af_neg_leaky",
    "kind": "negative",
    "oppThroughPassBonus": 0.2
  },
  {
    "id": "af_egg_pep",
    "kind": "easter_egg",
    "passHealEvery6": 3
  },
  {
    "id": "af_egg_fergie",
    "kind": "easter_egg",
    "fergieTime": true
  },
  {
    "id": "af_egg_mou",
    "kind": "easter_egg",
    "mouBusLeading": true
  },
  {
    "id": "af_egg_clutch",
    "kind": "easter_egg",
    "clutchSetPiece85": true
  }
];
const RAW_BASE_CARDS: RawCard[] = [
  {
    "catalogId": "b_tk_1",
    "tier": 0,
    "gene": "pass",
    "styleTag": "tiki_taka",
    "cost": 1,
    "durationMinutes": 15,
    "isBase": true,
    "stance": "tiki_taka",
    "passingDelta": 4,
    "composureDelta": 3,
    "tacticalMod": {
      "shortPassBias": 0.14,
      "staminaDrainMul": 0.85
    }
  },
  {
    "catalogId": "b_tk_2",
    "tier": 0,
    "gene": "pass",
    "styleTag": "tiki_taka",
    "cost": 1,
    "durationMinutes": 12,
    "isBase": true,
    "targetLine": "MID",
    "passingDelta": 5,
    "tacticalMod": {
      "throughPassBias": 0.14
    }
  },
  {
    "catalogId": "b_tk_3",
    "tier": 0,
    "gene": "pass",
    "styleTag": "tiki_taka",
    "cost": 1,
    "durationMinutes": 12,
    "isBase": true,
    "fitnessInstantDelta": 6,
    "tacticalMod": {
      "tempoMul": 0.85,
      "staminaDrainMul": 0.85
    }
  },
  {
    "catalogId": "b_tk_4",
    "tier": 0,
    "gene": "pass",
    "styleTag": "tiki_taka",
    "cost": 1,
    "durationMinutes": 12,
    "isBase": true,
    "chemistryMod": {
      "scope": "spine",
      "delta": 20
    },
    "comboRule": {
      "requiresStance": "tiki_taka",
      "energyRefund": 1
    },
    "hasComboLabel": true
  },
  {
    "catalogId": "b_gp_1",
    "tier": 0,
    "gene": "press",
    "styleTag": "gegenpress",
    "cost": 1,
    "durationMinutes": 15,
    "isBase": true,
    "stance": "gegenpress",
    "defendingDelta": 4,
    "tacticalMod": {
      "lineShift": 5,
      "pressDistBonus": 5,
      "staminaDrainMul": 1.15
    }
  },
  {
    "catalogId": "b_gp_2",
    "tier": 0,
    "gene": "press",
    "styleTag": "gegenpress",
    "cost": 1,
    "durationMinutes": 12,
    "isBase": true,
    "targetLine": "MID",
    "paceDelta": 5,
    "mechanic": "high_press_blitz"
  },
  {
    "catalogId": "b_gp_3",
    "tier": 0,
    "gene": "press",
    "styleTag": "gegenpress",
    "cost": 1,
    "durationMinutes": 12,
    "isBase": true,
    "targetLine": "DEF",
    "defendingDelta": 5,
    "mechanic": "offside_trap",
    "tacticalMod": {
      "lineShift": 3
    }
  },
  {
    "catalogId": "b_gp_4",
    "tier": 0,
    "gene": "press",
    "styleTag": "gegenpress",
    "cost": 1,
    "durationMinutes": 12,
    "isBase": true,
    "tacticalMod": {
      "tempoMul": 1.15
    },
    "comboRule": {
      "requiresStance": "gegenpress",
      "extraShooting": 6
    },
    "hasComboLabel": true
  },
  {
    "catalogId": "b_wp_1",
    "tier": 0,
    "gene": "wing",
    "styleTag": "wing_play",
    "cost": 1,
    "durationMinutes": 15,
    "isBase": true,
    "stance": "wing_play",
    "paceDelta": 5,
    "tacticalMod": {
      "widthScaleDelta": 0.12,
      "crossBias": 0.14
    }
  },
  {
    "catalogId": "b_wp_2",
    "tier": 0,
    "gene": "wing",
    "styleTag": "wing_play",
    "cost": 1,
    "durationMinutes": 12,
    "isBase": true,
    "targetLine": "DEF",
    "paceDelta": 5,
    "tacticalMod": {
      "overlapDepthBonus": 8,
      "dualOverlap": true,
      "crossBias": 0.1
    }
  },
  {
    "catalogId": "b_wp_3",
    "tier": 0,
    "gene": "wing",
    "styleTag": "wing_play",
    "cost": 1,
    "durationMinutes": 12,
    "isBase": true,
    "targetLine": "DEF",
    "defendingDelta": 5,
    "tacticalMod": {
      "blockBonus": 0.1
    }
  },
  {
    "catalogId": "b_wp_4",
    "tier": 0,
    "gene": "wing",
    "styleTag": "wing_play",
    "cost": 1,
    "durationMinutes": 12,
    "isBase": true,
    "tacticalMod": {
      "cornerRateMul": 1.35
    },
    "skillSynergy": {
      "targetSkillTags": [
        "wing_overload",
        "corner"
      ],
      "promptBonusRate": 0.2
    },
    "comboRule": {
      "requiresStance": "wing_play",
      "extraBoxCrash": 1
    },
    "hasComboLabel": true
  },
  {
    "catalogId": "b_ct_1",
    "tier": 0,
    "gene": "blitz",
    "styleTag": "counter",
    "cost": 1,
    "durationMinutes": 15,
    "isBase": true,
    "stance": "counter",
    "defendingDelta": 4,
    "tacticalMod": {
      "lineShift": -5,
      "throughPassBias": 0.14
    }
  },
  {
    "catalogId": "b_ct_2",
    "tier": 0,
    "gene": "blitz",
    "styleTag": "counter",
    "cost": 1,
    "durationMinutes": 12,
    "isBase": true,
    "targetLine": "ATT",
    "paceDelta": 6,
    "tacticalMod": {
      "throughPassBias": 0.14
    }
  },
  {
    "catalogId": "b_ct_3",
    "tier": 0,
    "gene": "iron",
    "styleTag": "counter",
    "cost": 1,
    "durationMinutes": 12,
    "isBase": true,
    "targetLine": "GK",
    "mechanic": "gk_counter_launch",
    "tacticalMod": {
      "gkQuickLaunch": true
    },
    "timingCondition": "recent_save",
    "timingDiscount": 1
  },
  {
    "catalogId": "b_ct_4",
    "tier": 0,
    "gene": "blitz",
    "styleTag": "counter",
    "cost": 1,
    "durationMinutes": 12,
    "isBase": true,
    "targetLine": "ATT",
    "composureDelta": 8,
    "comboRule": {
      "requiresStance": "counter",
      "extraShooting": 6
    },
    "hasComboLabel": true
  },
  {
    "catalogId": "b_pb_1",
    "tier": 0,
    "gene": "iron",
    "styleTag": "park_bus",
    "cost": 1,
    "durationMinutes": 15,
    "isBase": true,
    "stance": "park_bus",
    "defendingDelta": 6,
    "tacticalMod": {
      "lineShift": -7,
      "tempoMul": 0.85
    }
  },
  {
    "catalogId": "b_pb_2",
    "tier": 0,
    "gene": "iron",
    "styleTag": "park_bus",
    "cost": 1,
    "durationMinutes": 12,
    "isBase": true,
    "targetLine": "GK",
    "goalkeepingDelta": 6,
    "tacticalMod": {
      "gkQuickLaunch": true,
      "throughPassBias": 0.14
    }
  },
  {
    "catalogId": "b_pb_3",
    "tier": 0,
    "gene": "iron",
    "styleTag": "park_bus",
    "cost": 1,
    "durationMinutes": 12,
    "isBase": true,
    "targetLine": "DEF",
    "defendingDelta": 5,
    "mechanic": "iron_wall_block"
  },
  {
    "catalogId": "b_pb_4",
    "tier": 0,
    "gene": "iron",
    "styleTag": "park_bus",
    "cost": 1,
    "durationMinutes": 12,
    "isBase": true,
    "tacticalMod": {
      "staminaDrainMul": 0.8,
      "tempoMul": 0.88
    },
    "timingCondition": "late_70_leading",
    "timingDiscount": 1
  },
  {
    "catalogId": "b_bl_1",
    "tier": 0,
    "gene": "blitz",
    "styleTag": "balanced",
    "cost": 1,
    "durationMinutes": 15,
    "isBase": true,
    "stance": "balanced",
    "shootingDelta": 4,
    "penaltyAllDefDelta": -2,
    "tacticalMod": {
      "lineShift": 6,
      "shootBias": 0.2
    }
  },
  {
    "catalogId": "b_bl_2",
    "tier": 0,
    "gene": "pass",
    "styleTag": "balanced",
    "cost": 1,
    "durationMinutes": 12,
    "isBase": true,
    "targetLine": "MID",
    "composureDelta": 6,
    "tacticalMod": {
      "shortPassBias": 0.1,
      "throughPassBias": 0.1
    }
  },
  {
    "catalogId": "b_bl_3",
    "tier": 0,
    "gene": "iron",
    "styleTag": "balanced",
    "cost": 1,
    "durationMinutes": 10,
    "isBase": true,
    "fitnessInstantDelta": 8
  },
  {
    "catalogId": "b_bl_4",
    "tier": 0,
    "gene": "wing",
    "styleTag": "balanced",
    "cost": 1,
    "durationMinutes": 15,
    "isBase": true,
    "mechanic": "super_sub",
    "timingCondition": "sub_used",
    "timingDiscount": 1
  },
  {
    "catalogId": "card_captain_roar",
    "tier": 0,
    "gene": "blitz",
    "cost": 1,
    "durationMinutes": 15,
    "isBase": true,
    "paceDelta": 6,
    "shootingDelta": 6,
    "composureDelta": 10,
    "fitnessInstantDelta": 10,
    "mechanic": "blood_frenzy",
    "timingCondition": "late_70_not_leading",
    "timingDiscount": 1
  }
];
const RAW_STYLE_CARDS: RawCard[] = [
  {
    "catalogId": "tk_01",
    "tier": 1,
    "gene": "pass",
    "styleTag": "tiki_taka",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "passingDelta": 6,
    "tacticalMod": {
      "falseNineDrop": 10,
      "throughPassBias": 0.12
    }
  },
  {
    "catalogId": "tk_02",
    "tier": 1,
    "gene": "blitz",
    "styleTag": "tiki_taka",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "tacticalMod": {
      "freeKickRateMul": 1.65
    },
    "skillSynergy": {
      "targetSkillTags": [
        "freekick",
        "attacking_final_third"
      ],
      "promptBonusRate": 0.3
    },
    "comboRule": {
      "requiresStance": "tiki_taka",
      "extraXgBonus": 0.2
    },
    "hasComboLabel": true
  },
  {
    "catalogId": "tk_03",
    "tier": 1,
    "gene": "pass",
    "styleTag": "tiki_taka",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "chemistryMod": {
      "scope": "spine",
      "delta": 45,
      "setTo100": true
    },
    "passingDelta": 6
  },
  {
    "catalogId": "tk_04",
    "tier": 1,
    "gene": "blitz",
    "styleTag": "tiki_taka",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "mechanic": "long_shot_cannon",
    "tacticalMod": {
      "longShotBias": 0.14
    }
  },
  {
    "catalogId": "tk_05",
    "tier": 1,
    "gene": "pass",
    "styleTag": "tiki_taka",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "tacticalMod": {
      "tempoMul": 0.75,
      "shortPassBias": 0.14,
      "staminaDrainMul": 0.78
    },
    "timingCondition": "late_70_leading",
    "timingDiscount": 1
  },
  {
    "catalogId": "tk_06",
    "tier": 1,
    "gene": "press",
    "styleTag": "tiki_taka",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 12,
    "targetLine": "MID",
    "defendingDelta": 10,
    "paceDelta": 6,
    "timingCondition": "recent_conceded",
    "timingDiscount": 1
  },
  {
    "catalogId": "tk_07",
    "tier": 2,
    "gene": "pass",
    "styleTag": "tiki_taka",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 15,
    "passingDelta": 10,
    "tacticalMod": {
      "tempoMul": 1.25,
      "shortPassBias": 0.14
    },
    "comboRule": {
      "requiresStance": "tiki_taka",
      "energyRefund": 1
    },
    "hasComboLabel": true
  },
  {
    "catalogId": "tk_08",
    "tier": 2,
    "gene": "pass",
    "styleTag": "tiki_taka",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 15,
    "starPlayerTarget": "top_passer",
    "passingDelta": 10,
    "composureDelta": 10,
    "mechanic": "tiki_taka_flow",
    "skillSynergy": {
      "targetSkillTags": [
        "attacking_final_third"
      ],
      "freeCooldownOnce": true,
      "rankBoost": 1
    }
  },
  {
    "catalogId": "tk_09",
    "tier": 2,
    "gene": "blitz",
    "styleTag": "tiki_taka",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 15,
    "passingDelta": 8,
    "shootingDelta": 8,
    "tacticalMod": {
      "longShotBias": 0.14,
      "throughPassBias": 0.14
    },
    "timingCondition": "vs_5back",
    "timingDiscount": 1
  },
  {
    "catalogId": "tk_10",
    "tier": 2,
    "gene": "pass",
    "styleTag": "tiki_taka",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 18,
    "passingDelta": 10,
    "composureDelta": 8,
    "chemistryMod": {
      "scope": "all",
      "delta": 40,
      "setTo100": true
    }
  },
  {
    "catalogId": "gp_01",
    "tier": 1,
    "gene": "press",
    "styleTag": "gegenpress",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "paceDelta": 8,
    "tacticalMod": {
      "pressDistBonus": 6,
      "tempoMul": 1.15
    },
    "timingCondition": "early_20",
    "timingDiscount": 1
  },
  {
    "catalogId": "gp_02",
    "tier": 1,
    "gene": "blitz",
    "styleTag": "gegenpress",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 12,
    "mechanic": "high_press_blitz",
    "paceDelta": 7,
    "comboRule": {
      "requiresStance": "gegenpress",
      "energyRefund": 1
    },
    "hasComboLabel": true
  },
  {
    "catalogId": "gp_03",
    "tier": 1,
    "gene": "wing",
    "styleTag": "gegenpress",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "defendingDelta": 7,
    "oppDebuff": {
      "oppFitnessDelta": -8
    }
  },
  {
    "catalogId": "gp_04",
    "tier": 1,
    "gene": "wing",
    "styleTag": "gegenpress",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "tacticalMod": {
      "pressDistBonus": 4,
      "cornerRateMul": 1.55
    },
    "skillSynergy": {
      "targetSkillTags": [
        "corner",
        "midfield_press"
      ],
      "promptBonusRate": 0.25
    }
  },
  {
    "catalogId": "gp_05",
    "tier": 1,
    "gene": "press",
    "styleTag": "gegenpress",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "paceDelta": 9,
    "tacticalMod": {
      "pressDistBonus": 5
    },
    "timingCondition": "after_60",
    "timingDiscount": 1
  },
  {
    "catalogId": "gp_06",
    "tier": 1,
    "gene": "press",
    "styleTag": "gegenpress",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 12,
    "shootingDelta": 9,
    "paceDelta": 7,
    "tacticalMod": {
      "lineShift": 6
    },
    "timingCondition": "recent_conceded",
    "timingDiscount": 1
  },
  {
    "catalogId": "gp_07",
    "tier": 2,
    "gene": "press",
    "styleTag": "gegenpress",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 15,
    "defendingDelta": 9,
    "mechanic": "high_press_blitz",
    "tacticalMod": {
      "extraPresser": true,
      "pressDistBonus": 8,
      "staminaDrainMul": 1.35,
      "foulRateMul": 1.3
    },
    "skillSynergy": {
      "targetSkillTags": [
        "midfield_press"
      ],
      "freeCooldownOnce": true,
      "rankBoost": 1
    }
  },
  {
    "catalogId": "gp_08",
    "tier": 2,
    "gene": "press",
    "styleTag": "gegenpress",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 15,
    "targetLine": "MID",
    "defendingDelta": 12,
    "oppDebuff": {
      "oppComposureDelta": -8
    },
    "tacticalMod": {
      "foulRateMul": 1.4
    }
  },
  {
    "catalogId": "gp_09",
    "tier": 2,
    "gene": "press",
    "styleTag": "gegenpress",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 15,
    "paceDelta": 8,
    "defendingDelta": 6,
    "comboRule": {
      "requiresStance": "gegenpress",
      "durationBonus": 6
    },
    "hasComboLabel": true
  },
  {
    "catalogId": "gp_10",
    "tier": 2,
    "gene": "blitz",
    "styleTag": "gegenpress",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 15,
    "paceDelta": 11,
    "shootingDelta": 9,
    "endFitnessPenalty": -14
  },
  {
    "catalogId": "wp_01",
    "tier": 1,
    "gene": "wing",
    "styleTag": "wing_play",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "paceDelta": 7,
    "tacticalMod": {
      "crossBias": 0.14,
      "cornerRateMul": 1.75
    },
    "skillSynergy": {
      "targetSkillTags": [
        "corner",
        "wing_overload"
      ],
      "promptBonusRate": 0.35
    },
    "comboRule": {
      "requiresStance": "wing_play",
      "extraBoxCrash": 1
    },
    "hasComboLabel": true
  },
  {
    "catalogId": "wp_02",
    "tier": 1,
    "gene": "wing",
    "styleTag": "wing_play",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "paceDelta": 6,
    "penaltyAllDefDelta": -4,
    "tacticalMod": {
      "overlapDepthBonus": 12,
      "dualOverlap": true
    }
  },
  {
    "catalogId": "wp_03",
    "tier": 1,
    "gene": "blitz",
    "styleTag": "wing_play",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "targetLine": "ATT",
    "shootingDelta": 10,
    "tacticalMod": {
      "longShotBias": 0.12
    }
  },
  {
    "catalogId": "wp_04",
    "tier": 1,
    "gene": "pass",
    "styleTag": "wing_play",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "chemistryMod": {
      "scope": "wings",
      "delta": 40
    },
    "tacticalMod": {
      "crossBias": 0.14
    }
  },
  {
    "catalogId": "wp_05",
    "tier": 1,
    "gene": "wing",
    "styleTag": "wing_play",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "targetLine": "ATT",
    "paceDelta": 10,
    "timingCondition": "after_60",
    "timingDiscount": 1
  },
  {
    "catalogId": "wp_06",
    "tier": 1,
    "gene": "blitz",
    "styleTag": "wing_play",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 12,
    "shootingDelta": 8,
    "tacticalMod": {
      "lineShift": 8,
      "boxCrashBonus": 2,
      "crossBias": 0.14
    },
    "timingCondition": "late_80_not_leading",
    "timingDiscount": 1
  },
  {
    "catalogId": "wp_07",
    "tier": 2,
    "gene": "wing",
    "styleTag": "wing_play",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 15,
    "mechanic": "wing_overload",
    "shootingDelta": 9,
    "comboRule": {
      "requiresStance": "wing_play",
      "energyRefund": 1
    },
    "hasComboLabel": true
  },
  {
    "catalogId": "wp_08",
    "tier": 2,
    "gene": "wing",
    "styleTag": "wing_play",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 15,
    "starPlayerTarget": "fastest_winger",
    "paceDelta": 12,
    "shootingDelta": 8,
    "tacticalMod": {
      "freeKickRateMul": 1.4
    },
    "skillSynergy": {
      "targetSkillTags": [
        "wing_overload"
      ],
      "freeCooldownOnce": true,
      "rankBoost": 1
    }
  },
  {
    "catalogId": "wp_09",
    "tier": 2,
    "gene": "wing",
    "styleTag": "wing_play",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 15,
    "mechanic": "wing_overload",
    "tacticalMod": {
      "crossBias": 0.14,
      "boxCrashBonus": 1
    },
    "timingCondition": "vs_5back",
    "timingDiscount": 1
  },
  {
    "catalogId": "wp_10",
    "tier": 2,
    "gene": "wing",
    "styleTag": "wing_play",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 18,
    "passingDelta": 8,
    "chemistryMod": {
      "scope": "wings",
      "delta": 50,
      "setTo100": true
    },
    "tacticalMod": {
      "crossBias": 0.14,
      "cornerRateMul": 1.8
    }
  },
  {
    "catalogId": "ct_01",
    "tier": 1,
    "gene": "iron",
    "styleTag": "counter",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "targetLine": "GK",
    "goalkeepingDelta": 10,
    "mechanic": "gk_counter_launch",
    "comboRule": {
      "requiresStance": "counter",
      "extraPace": 8
    },
    "hasComboLabel": true
  },
  {
    "catalogId": "ct_02",
    "tier": 1,
    "gene": "blitz",
    "styleTag": "counter",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "targetLine": "ATT",
    "composureDelta": 12,
    "shootingDelta": 8,
    "comboRule": {
      "requiresStance": "counter",
      "energyRefund": 1
    },
    "hasComboLabel": true
  },
  {
    "catalogId": "ct_03",
    "tier": 1,
    "gene": "wing",
    "styleTag": "counter",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 18,
    "mechanic": "super_sub",
    "paceDelta": 8,
    "timingCondition": "sub_used",
    "timingDiscount": 1
  },
  {
    "catalogId": "ct_04",
    "tier": 1,
    "gene": "blitz",
    "styleTag": "counter",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "paceDelta": 7,
    "tacticalMod": {
      "throughPassBias": 0.14
    },
    "timingCondition": "leading",
    "timingDiscount": 1
  },
  {
    "catalogId": "ct_05",
    "tier": 1,
    "gene": "blitz",
    "styleTag": "counter",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "targetLine": "ATT",
    "shootingDelta": 11,
    "paceDelta": 9,
    "timingCondition": "late_75_drawing",
    "timingDiscount": 1
  },
  {
    "catalogId": "ct_06",
    "tier": 1,
    "gene": "blitz",
    "styleTag": "counter",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "paceDelta": 6,
    "tacticalMod": {
      "freeKickRateMul": 1.65
    },
    "skillSynergy": {
      "targetSkillTags": [
        "freekick",
        "counter_opportunity"
      ],
      "promptBonusRate": 0.3
    }
  },
  {
    "catalogId": "ct_07",
    "tier": 2,
    "gene": "iron",
    "styleTag": "counter",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 15,
    "targetLine": "ATT",
    "paceDelta": 10,
    "shootingDelta": 10,
    "tacticalMod": {
      "lineShift": -6,
      "throughPassBias": 0.14
    }
  },
  {
    "catalogId": "ct_08",
    "tier": 2,
    "gene": "blitz",
    "styleTag": "counter",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 15,
    "paceDelta": 11,
    "shootingDelta": 9,
    "timingCondition": "low_possession",
    "timingDiscount": 1
  },
  {
    "catalogId": "ct_09",
    "tier": 2,
    "gene": "wing",
    "styleTag": "counter",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 18,
    "starPlayerTarget": "fastest_striker",
    "paceDelta": 14,
    "shootingDelta": 10,
    "tacticalMod": {
      "staminaDrainMul": 0.78
    },
    "skillSynergy": {
      "targetSkillTags": [
        "counter_opportunity"
      ],
      "freeCooldownOnce": true,
      "rankBoost": 1
    }
  },
  {
    "catalogId": "ct_10",
    "tier": 2,
    "gene": "blitz",
    "styleTag": "counter",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 18,
    "defendingDelta": 8,
    "paceDelta": 11,
    "shootingDelta": 10,
    "tacticalMod": {
      "lineShift": -7,
      "tempoMul": 1.2
    }
  },
  {
    "catalogId": "pb_01",
    "tier": 1,
    "gene": "iron",
    "styleTag": "park_bus",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "targetLine": "DEF",
    "defendingDelta": 10,
    "mechanic": "iron_wall_block",
    "comboRule": {
      "requiresStance": "park_bus",
      "extraGoalkeeping": 8
    },
    "hasComboLabel": true
  },
  {
    "catalogId": "pb_02",
    "tier": 1,
    "gene": "pass",
    "styleTag": "park_bus",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "composureDelta": 8,
    "comboRule": {
      "requiresStance": "park_bus",
      "energyRefund": 1,
      "fitnessGain": 6
    },
    "hasComboLabel": true
  },
  {
    "catalogId": "pb_03",
    "tier": 1,
    "gene": "iron",
    "styleTag": "park_bus",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "defendingDelta": 8,
    "mechanic": "set_piece_nuke",
    "tacticalMod": {
      "cornerRateMul": 1.35
    }
  },
  {
    "catalogId": "pb_04",
    "tier": 1,
    "gene": "iron",
    "styleTag": "park_bus",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 18,
    "defendingDelta": 14,
    "tacticalMod": {
      "staminaDrainMul": 0.75,
      "lineShift": -6
    },
    "timingCondition": "red_card",
    "timingDiscount": 1
  },
  {
    "catalogId": "pb_05",
    "tier": 1,
    "gene": "iron",
    "styleTag": "park_bus",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "defendingDelta": 9,
    "tacticalMod": {
      "lineShift": -7,
      "blockBonus": 0.2
    },
    "timingCondition": "late_65_lead_1",
    "timingDiscount": 1
  },
  {
    "catalogId": "pb_06",
    "tier": 1,
    "gene": "press",
    "styleTag": "park_bus",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "targetLine": "DEF",
    "defendingDelta": 12,
    "tacticalMod": {
      "foulRateMul": 1.5
    }
  },
  {
    "catalogId": "pb_07",
    "tier": 2,
    "gene": "iron",
    "styleTag": "park_bus",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 15,
    "defendingDelta": 10,
    "tacticalMod": {
      "lineShift": -8,
      "tempoMul": 0.72,
      "shootBias": -0.25
    },
    "timingCondition": "late_75_leading",
    "timingDiscount": 1
  },
  {
    "catalogId": "pb_08",
    "tier": 2,
    "gene": "iron",
    "styleTag": "park_bus",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 15,
    "targetLine": "GK",
    "goalkeepingDelta": 16,
    "composureDelta": 12,
    "fitnessInstantDelta": 6,
    "skillSynergy": {
      "targetSkillTags": [
        "box_danger"
      ],
      "freeCooldownOnce": true,
      "rankBoost": 1
    }
  },
  {
    "catalogId": "pb_09",
    "tier": 2,
    "gene": "iron",
    "styleTag": "park_bus",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 18,
    "tacticalMod": {
      "staminaDrainMul": 0.72
    },
    "oppDebuff": {
      "oppFitnessDelta": -10
    }
  },
  {
    "catalogId": "pb_10",
    "tier": 2,
    "gene": "iron",
    "styleTag": "park_bus",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 18,
    "defendingDelta": 12,
    "goalkeepingDelta": 12,
    "chemistryMod": {
      "scope": "all",
      "delta": 40,
      "setTo100": true
    }
  },
  {
    "catalogId": "bl_01",
    "tier": 1,
    "gene": "pass",
    "styleTag": "balanced",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "defendingDelta": 6,
    "shootingDelta": 6
  },
  {
    "catalogId": "bl_02",
    "tier": 1,
    "gene": "pass",
    "styleTag": "balanced",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "passingDelta": 7,
    "shootingDelta": 7,
    "defendingDelta": 7,
    "timingCondition": "switched_stance_2",
    "timingDiscount": 1
  },
  {
    "catalogId": "bl_03",
    "tier": 1,
    "gene": "iron",
    "styleTag": "balanced",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "composureDelta": 10,
    "tacticalMod": {
      "foulRateMul": 0.55
    }
  },
  {
    "catalogId": "bl_04",
    "tier": 1,
    "gene": "press",
    "styleTag": "balanced",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "fitnessInstantDelta": 10,
    "shootingDelta": 6,
    "passingDelta": 6,
    "timingCondition": "halftime_45_55",
    "timingDiscount": 1
  },
  {
    "catalogId": "bl_05",
    "tier": 1,
    "gene": "wing",
    "styleTag": "balanced",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 15,
    "mechanic": "set_piece_nuke",
    "tacticalMod": {
      "cornerRateMul": 1.45,
      "freeKickRateMul": 1.45
    }
  },
  {
    "catalogId": "bl_06",
    "tier": 1,
    "gene": "iron",
    "styleTag": "balanced",
    "cost": 1,
    "maxUses": 3,
    "durationMinutes": 18,
    "composureDelta": 8,
    "tacticalMod": {
      "staminaDrainMul": 0.8
    },
    "timingCondition": "bad_weather",
    "timingDiscount": 1
  },
  {
    "catalogId": "bl_07",
    "tier": 2,
    "gene": "blitz",
    "styleTag": "balanced",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 15,
    "starPlayerTarget": "top_shooter",
    "shootingDelta": 12,
    "composureDelta": 8,
    "tacticalMod": {
      "shootBias": 0.25
    },
    "skillSynergy": {
      "targetSkillTags": [
        "attacking_final_third"
      ],
      "freeCooldownOnce": true,
      "rankBoost": 1
    }
  },
  {
    "catalogId": "bl_08",
    "tier": 2,
    "gene": "wing",
    "styleTag": "balanced",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 18,
    "mechanic": "super_sub",
    "paceDelta": 8,
    "shootingDelta": 8,
    "timingCondition": "sub_used_2",
    "timingDiscount": 1
  },
  {
    "catalogId": "bl_09",
    "tier": 2,
    "gene": "pass",
    "styleTag": "balanced",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 15,
    "composureDelta": 12,
    "passingDelta": 8,
    "fitnessInstantDelta": 8,
    "timingCondition": "trailing",
    "timingDiscount": 1
  },
  {
    "catalogId": "bl_10",
    "tier": 2,
    "gene": "pass",
    "styleTag": "balanced",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 18,
    "passingDelta": 7,
    "shootingDelta": 7,
    "defendingDelta": 7,
    "fitnessInstantDelta": 10,
    "chemistryMod": {
      "scope": "all",
      "delta": 40,
      "setTo100": true
    }
  }
];
const RAW_CHEMICAL_CARDS: RawCard[] = [
  {
    "catalogId": "ch_pep_press",
    "tier": 2,
    "gene": "pass",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 16,
    "isChemical": true,
    "recipeGenes": [
      "pass",
      "press"
    ],
    "passingDelta": 8,
    "defendingDelta": 8,
    "mechanic": "tiki_taka_flow",
    "tacticalMod": {
      "pressDistBonus": 4,
      "shortPassBias": 0.14
    },
    "skillSynergy": {
      "targetSkillTags": [
        "attacking_final_third",
        "midfield_press"
      ],
      "rankBoost": 1
    }
  },
  {
    "catalogId": "ch_klopp_wing",
    "tier": 2,
    "gene": "press",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 16,
    "isChemical": true,
    "recipeGenes": [
      "press",
      "wing"
    ],
    "paceDelta": 10,
    "mechanic": "wing_overload",
    "tacticalMod": {
      "pressDistBonus": 6,
      "crossBias": 0.14
    },
    "skillSynergy": {
      "targetSkillTags": [
        "wing_overload",
        "midfield_press"
      ],
      "rankBoost": 1
    }
  },
  {
    "catalogId": "ch_ancelotti_counter",
    "tier": 2,
    "gene": "iron",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 16,
    "isChemical": true,
    "recipeGenes": [
      "iron",
      "blitz"
    ],
    "defendingDelta": 8,
    "shootingDelta": 8,
    "mechanic": "gk_counter_launch",
    "tacticalMod": {
      "lineShift": -5,
      "throughPassBias": 0.14
    },
    "skillSynergy": {
      "targetSkillTags": [
        "counter_opportunity"
      ],
      "rankBoost": 1
    }
  },
  {
    "catalogId": "ch_wingback_wall",
    "tier": 2,
    "gene": "wing",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 16,
    "isChemical": true,
    "recipeGenes": [
      "iron",
      "wing"
    ],
    "defendingDelta": 8,
    "paceDelta": 8,
    "tacticalMod": {
      "overlapDepthBonus": 12,
      "dualOverlap": true,
      "cornerRateMul": 1.5
    }
  },
  {
    "catalogId": "ch_longshot_banger",
    "tier": 2,
    "gene": "blitz",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 16,
    "isChemical": true,
    "recipeGenes": [
      "pass",
      "blitz"
    ],
    "shootingDelta": 9,
    "mechanic": "long_shot_cannon",
    "tacticalMod": {
      "longShotBias": 0.14
    }
  },
  {
    "catalogId": "ch_setpiece_factory",
    "tier": 2,
    "gene": "wing",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 16,
    "isChemical": true,
    "recipeGenes": [
      "wing",
      "blitz"
    ],
    "mechanic": "set_piece_nuke",
    "tacticalMod": {
      "cornerRateMul": 1.7,
      "freeKickRateMul": 1.7
    },
    "skillSynergy": {
      "targetSkillTags": [
        "corner",
        "freekick"
      ],
      "promptBonusRate": 0.4,
      "freeCooldownOnce": true
    }
  },
  {
    "catalogId": "ch_offside_psych",
    "tier": 2,
    "gene": "press",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 16,
    "isChemical": true,
    "recipeGenes": [
      "iron",
      "press"
    ],
    "defendingDelta": 9,
    "mechanic": "offside_trap",
    "oppDebuff": {
      "oppComposureDelta": -8
    }
  },
  {
    "catalogId": "ch_stamina_engine",
    "tier": 2,
    "gene": "iron",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 18,
    "isChemical": true,
    "recipeGenes": [
      "iron",
      "pass"
    ],
    "fitnessInstantDelta": 14,
    "paceDelta": 6,
    "tacticalMod": {
      "staminaDrainMul": 0.7
    }
  },
  {
    "catalogId": "ch_final_ten_blitz",
    "tier": 2,
    "gene": "blitz",
    "cost": 2,
    "maxUses": 2,
    "durationMinutes": 15,
    "isChemical": true,
    "recipeGenes": [
      "press",
      "blitz"
    ],
    "shootingDelta": 11,
    "paceDelta": 9,
    "penaltyAllDefDelta": -5,
    "endFitnessPenalty": -8,
    "tacticalMod": {
      "lineShift": 8,
      "shootBias": 0.3
    },
    "timingCondition": "late_70_not_leading",
    "timingDiscount": 1
  },
  {
    "catalogId": "ch_golden_chem",
    "tier": 3,
    "gene": "pass",
    "cost": 3,
    "maxUses": 1,
    "durationMinutes": 20,
    "isChemical": true,
    "recipeGenes": [
      "pass",
      "iron",
      "wing"
    ],
    "passingDelta": 9,
    "shootingDelta": 9,
    "defendingDelta": 9,
    "composureDelta": 9,
    "chemistryMod": {
      "scope": "all",
      "delta": 60,
      "setTo100": true
    },
    "skillSynergy": {
      "targetSkillTags": [
        "all"
      ],
      "freeCooldownOnce": true,
      "rankBoost": 1
    },
    "comboRule": {
      "anyStance": true,
      "energyRefund": 1
    },
    "hasComboLabel": true
  },
  {
    "catalogId": "ch_total_football",
    "tier": 3,
    "gene": "wing",
    "cost": 3,
    "maxUses": 1,
    "durationMinutes": 20,
    "isChemical": true,
    "recipeGenes": [
      "pass",
      "iron",
      "press"
    ],
    "passingDelta": 9,
    "shootingDelta": 9,
    "defendingDelta": 9,
    "paceDelta": 9,
    "fitnessInstantDelta": 10,
    "tacticalMod": {
      "cornerRateMul": 1.5,
      "freeKickRateMul": 1.5
    },
    "skillSynergy": {
      "targetSkillTags": [
        "all"
      ],
      "promptBonusRate": 0.35,
      "rankBoost": 1
    }
  },
  {
    "catalogId": "ch_doomsday_attack",
    "tier": 3,
    "gene": "blitz",
    "cost": 3,
    "maxUses": 1,
    "durationMinutes": 20,
    "isChemical": true,
    "recipeGenes": [
      "press",
      "blitz",
      "blitz"
    ],
    "shootingDelta": 13,
    "paceDelta": 12,
    "penaltyAllDefDelta": -7,
    "endFitnessPenalty": -12,
    "tacticalMod": {
      "lineShift": 8,
      "pressDistBonus": 8,
      "shootBias": 0.35
    },
    "skillSynergy": {
      "targetSkillTags": [
        "attacking_final_third",
        "trailing_late"
      ],
      "freeCooldownOnce": true,
      "rankBoost": 1
    }
  }
];

export const V5_CARD_AFFIXES: CardAffix[] = RAW_AFFIXES.map(hydrateAffix);
export const POSITIVE_AFFIXES = V5_CARD_AFFIXES.filter(a => a.kind === 'positive');
export const NEGATIVE_AFFIXES = V5_CARD_AFFIXES.filter(a => a.kind === 'negative');
export const EASTER_EGG_AFFIXES = V5_CARD_AFFIXES.filter(a => a.kind === 'easter_egg');

export const V5_BASE_CARDS: V5CardTemplate[] = RAW_BASE_CARDS.map(hydrateCard);
export const V5_STYLE_CARDS: V5CardTemplate[] = RAW_STYLE_CARDS.map(hydrateCard);
export const V5_CHEMICAL_CARDS: V5CardTemplate[] = RAW_CHEMICAL_CARDS.map(hydrateCard);

export const V5_ALL_CARD_TEMPLATES: V5CardTemplate[] = [
  ...V5_BASE_CARDS,
  ...V5_STYLE_CARDS,
  ...V5_CHEMICAL_CARDS,
];

export const V5_CATALOG_MAP: Map<string, V5CardTemplate> = new Map(
  V5_ALL_CARD_TEMPLATES.map(c => [c.catalogId, c])
);
