import type {
  ActiveSkillSituation,
  CommandCardEffect,
  DirectiveTendency,
  DirectiveZone,
  FormationName,
  SkillInstantAction,
  SkillMutationTag,
  SkillVfxTheme,
  TacticalStyle,
} from '@fm-league/engine';
import { t } from '../i18n';
import type { V6ActiveSkillDef } from './types';

interface RawSkillSpec {
  id: string;
  source: V6ActiveSkillDef['source'];
  style?: TacticalStyle;
  formation?: FormationName;
  zone?: DirectiveZone;
  tendency?: DirectiveTendency;
  situation: ActiveSkillSituation;
  instantAction: SkillInstantAction;
  vfxTheme: SkillVfxTheme;
  cooldownMinutes: number;
  maxPerMatch: number;
  durationMinutes: number;
  unlockCost: number;
  baseEffect: Omit<CommandCardEffect, 'id' | 'name' | 'durationMinutes'>;
  branchATag: SkillMutationTag;
  branchAExtra?: Partial<CommandCardEffect>;
  branchBTag: SkillMutationTag;
  branchBExtra?: Partial<CommandCardEffect>;
}

function hydrateSkill(s: RawSkillSpec): V6ActiveSkillDef {
  const { id } = s;
  return {
    id,
    get name() { return t(`v6sk.${id}.name`); },
    source: s.source,
    style: s.style,
    formation: s.formation,
    zone: s.zone,
    tendency: s.tendency,
    situation: s.situation,
    get situationLabel() { return t(`v6sk.${id}.sit`); },
    instantAction: s.instantAction,
    get instantLabel() { return t(`v6sk.${id}.inst`); },
    vfxTheme: s.vfxTheme,
    cooldownMinutes: s.cooldownMinutes,
    maxPerMatch: s.maxPerMatch,
    durationMinutes: s.durationMinutes,
    unlockCost: s.unlockCost,
    get powerLabel() { return t(`v6sk.${id}.pow`); },
    baseEffect: s.baseEffect,
    branchA: {
      choice: 'A',
      get label() { return t(`v6sk.${id}.a_lbl`); },
      get desc() { return t(`v6sk.${id}.a_desc`); },
      tag: s.branchATag,
      extraEffect: s.branchAExtra,
    },
    branchB: {
      choice: 'B',
      get label() { return t(`v6sk.${id}.b_lbl`); },
      get desc() { return t(`v6sk.${id}.b_desc`); },
      tag: s.branchBTag,
      extraEffect: s.branchBExtra,
    },
  };
}

const RAW_SKILLS: RawSkillSpec[] = [
  {
    "id": "sk_tt_1",
    "source": "style",
    "style": "tiki_taka",
    "zone": "ATT",
    "tendency": "ATK",
    "situation": "attacking_final_third",
    "instantAction": "force_through_ball",
    "vfxTheme": "att",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "passingDelta": 10,
      "tacticalMod": {
        "throughPassBias": 0.12
      }
    },
    "branchATag": "bypass_offside",
    "branchBTag": "reduce_all_cd"
  },
  {
    "id": "sk_tt_2",
    "source": "style",
    "style": "tiki_taka",
    "zone": "ATT",
    "tendency": "DEF",
    "situation": "attacking_final_third",
    "instantAction": "win_foul_setpiece",
    "vfxTheme": "att",
    "cooldownMinutes": 14,
    "maxPerMatch": 2,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "composureDelta": 8,
      "mechanic": "set_piece_nuke"
    },
    "branchATag": "guarantee_shot_on_target",
    "branchBTag": "force_yellow_card"
  },
  {
    "id": "sk_tt_3",
    "source": "style",
    "style": "tiki_taka",
    "zone": "MID",
    "tendency": "ATK",
    "situation": "high_possession",
    "instantAction": "force_through_ball",
    "vfxTheme": "att",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "passingDelta": 10,
      "tacticalMod": {
        "shortPassBias": 0.1
      }
    },
    "branchATag": "counter_damage_amp",
    "branchBTag": "double_duration"
  },
  {
    "id": "sk_tt_4",
    "source": "style",
    "style": "tiki_taka",
    "zone": "MID",
    "tendency": "DEF",
    "situation": "midfield_press",
    "instantAction": "tempo_burst_intercept",
    "vfxTheme": "def",
    "cooldownMinutes": 10,
    "maxPerMatch": 3,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "defendingDelta": 8,
      "passingDelta": 6
    },
    "branchATag": "steal_tempo",
    "branchBTag": "heal_team"
  },
  {
    "id": "sk_tt_5",
    "source": "style",
    "style": "tiki_taka",
    "zone": "DEF",
    "tendency": "ATK",
    "situation": "counter_opportunity",
    "instantAction": "instant_counter_pass",
    "vfxTheme": "att",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "passingDelta": 10,
      "paceDelta": 6,
      "tacticalMod": {
        "tempoMul": 1.18
      }
    },
    "branchATag": "bypass_offside",
    "branchBTag": "double_duration"
  },
  {
    "id": "sk_tt_6",
    "source": "style",
    "style": "tiki_taka",
    "zone": "DEF",
    "tendency": "DEF",
    "situation": "box_danger",
    "instantAction": "clear_danger",
    "vfxTheme": "def",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "composureDelta": 12,
      "defendingDelta": 8
    },
    "branchATag": "grant_shield_stack",
    "branchBTag": "reduce_all_cd"
  },
  {
    "id": "sk_gp_1",
    "source": "style",
    "style": "gegenpress",
    "zone": "ATT",
    "tendency": "ATK",
    "situation": "attacking_final_third",
    "instantAction": "force_shot_on_target",
    "vfxTheme": "att",
    "cooldownMinutes": 14,
    "maxPerMatch": 2,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "shootingDelta": 10
    },
    "branchATag": "guarantee_shot_on_target",
    "branchBTag": "counter_damage_amp"
  },
  {
    "id": "sk_gp_2",
    "source": "style",
    "style": "gegenpress",
    "zone": "ATT",
    "tendency": "DEF",
    "situation": "midfield_press",
    "instantAction": "tempo_burst_intercept",
    "vfxTheme": "def",
    "cooldownMinutes": 10,
    "maxPerMatch": 3,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "defendingDelta": 10,
      "mechanic": "high_press_blitz"
    },
    "branchATag": "steal_tempo",
    "branchBTag": "drain_opp_stamina"
  },
  {
    "id": "sk_gp_3",
    "source": "style",
    "style": "gegenpress",
    "zone": "MID",
    "tendency": "ATK",
    "situation": "counter_opportunity",
    "instantAction": "force_through_ball",
    "vfxTheme": "att",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "paceDelta": 10,
      "tacticalMod": {
        "throughPassBias": 0.12
      }
    },
    "branchATag": "bypass_offside",
    "branchBTag": "double_duration"
  },
  {
    "id": "sk_gp_4",
    "source": "style",
    "style": "gegenpress",
    "zone": "MID",
    "tendency": "DEF",
    "situation": "opponent_through_ball",
    "instantAction": "tactical_foul_stop",
    "vfxTheme": "def",
    "cooldownMinutes": 14,
    "maxPerMatch": 2,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "defendingDelta": 8
    },
    "branchATag": "grant_shield_stack",
    "branchBTag": "steal_tempo"
  },
  {
    "id": "sk_gp_5",
    "source": "style",
    "style": "gegenpress",
    "zone": "DEF",
    "tendency": "ATK",
    "situation": "opponent_through_ball",
    "instantAction": "clear_danger",
    "vfxTheme": "def",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "composureDelta": 10,
      "mechanic": "offside_trap"
    },
    "branchATag": "bypass_offside",
    "branchBTag": "reduce_all_cd"
  },
  {
    "id": "sk_gp_6",
    "source": "style",
    "style": "gegenpress",
    "zone": "DEF",
    "tendency": "DEF",
    "situation": "box_danger",
    "instantAction": "tempo_burst_intercept",
    "vfxTheme": "def",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "targetLine": "DEF",
      "paceDelta": 12,
      "defendingDelta": 8
    },
    "branchATag": "grant_shield_stack",
    "branchBTag": "heal_team"
  },
  {
    "id": "sk_wp_1",
    "source": "style",
    "style": "wing_play",
    "zone": "ATT",
    "tendency": "ATK",
    "situation": "wing_overload",
    "instantAction": "force_cross_header",
    "vfxTheme": "att",
    "cooldownMinutes": 14,
    "maxPerMatch": 2,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "shootingDelta": 10,
      "mechanic": "wing_overload"
    },
    "branchATag": "guarantee_shot_on_target",
    "branchBTag": "counter_damage_amp"
  },
  {
    "id": "sk_wp_2",
    "source": "style",
    "style": "wing_play",
    "zone": "ATT",
    "tendency": "DEF",
    "situation": "wing_overload",
    "instantAction": "win_foul_setpiece",
    "vfxTheme": "att",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "paceDelta": 8,
      "tacticalMod": {
        "cornerRateMul": 1.4
      }
    },
    "branchATag": "extra_box_crash",
    "branchAExtra": {
      "tacticalMod": {
        "boxCrashBonus": 2
      }
    },
    "branchBTag": "double_duration"
  },
  {
    "id": "sk_wp_3",
    "source": "style",
    "style": "wing_play",
    "zone": "MID",
    "tendency": "ATK",
    "situation": "any_possession",
    "instantAction": "instant_counter_pass",
    "vfxTheme": "att",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "passingDelta": 10,
      "tacticalMod": {
        "dualOverlap": true
      }
    },
    "branchATag": "bypass_offside",
    "branchBTag": "drain_opp_stamina"
  },
  {
    "id": "sk_wp_4",
    "source": "style",
    "style": "wing_play",
    "zone": "MID",
    "tendency": "DEF",
    "situation": "midfield_press",
    "instantAction": "tempo_burst_intercept",
    "vfxTheme": "def",
    "cooldownMinutes": 10,
    "maxPerMatch": 3,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "defendingDelta": 10
    },
    "branchATag": "reduce_all_cd",
    "branchBTag": "steal_tempo"
  },
  {
    "id": "sk_wp_5",
    "source": "style",
    "style": "wing_play",
    "zone": "DEF",
    "tendency": "ATK",
    "situation": "counter_opportunity",
    "instantAction": "force_through_ball",
    "vfxTheme": "att",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "targetLine": "DEF",
      "paceDelta": 14,
      "tacticalMod": {
        "overlapDepthBonus": 5
      }
    },
    "branchATag": "counter_damage_amp",
    "branchBTag": "double_duration"
  },
  {
    "id": "sk_wp_6",
    "source": "style",
    "style": "wing_play",
    "zone": "DEF",
    "tendency": "DEF",
    "situation": "box_danger",
    "instantAction": "clear_danger",
    "vfxTheme": "def",
    "cooldownMinutes": 10,
    "maxPerMatch": 3,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "defendingDelta": 10,
      "tacticalMod": {
        "blockBonus": 0.14
      }
    },
    "branchATag": "grant_shield_stack",
    "branchBTag": "bypass_offside"
  },
  {
    "id": "sk_ct_1",
    "source": "style",
    "style": "counter",
    "zone": "ATT",
    "tendency": "ATK",
    "situation": "attacking_final_third",
    "instantAction": "force_shot_on_target",
    "vfxTheme": "att",
    "cooldownMinutes": 15,
    "maxPerMatch": 2,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "shootingDelta": 12,
      "composureDelta": 12
    },
    "branchATag": "guarantee_shot_on_target",
    "branchBTag": "steal_tempo"
  },
  {
    "id": "sk_ct_2",
    "source": "style",
    "style": "counter",
    "zone": "ATT",
    "tendency": "DEF",
    "situation": "midfield_press",
    "instantAction": "tempo_burst_intercept",
    "vfxTheme": "def",
    "cooldownMinutes": 10,
    "maxPerMatch": 3,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "defendingDelta": 8,
      "paceDelta": 8
    },
    "branchATag": "counter_damage_amp",
    "branchBTag": "reduce_all_cd"
  },
  {
    "id": "sk_ct_3",
    "source": "style",
    "style": "counter",
    "zone": "MID",
    "tendency": "ATK",
    "situation": "counter_opportunity",
    "instantAction": "instant_counter_pass",
    "vfxTheme": "att",
    "cooldownMinutes": 10,
    "maxPerMatch": 3,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "paceDelta": 10,
      "tacticalMod": {
        "throughPassBias": 0.14
      }
    },
    "branchATag": "bypass_offside",
    "branchBTag": "counter_damage_amp"
  },
  {
    "id": "sk_ct_4",
    "source": "style",
    "style": "counter",
    "zone": "MID",
    "tendency": "DEF",
    "situation": "opponent_through_ball",
    "instantAction": "tempo_burst_intercept",
    "vfxTheme": "def",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "paceDelta": 10,
      "defendingDelta": 8
    },
    "branchATag": "bypass_offside",
    "branchBTag": "grant_shield_stack"
  },
  {
    "id": "sk_ct_5",
    "source": "style",
    "style": "counter",
    "zone": "DEF",
    "tendency": "ATK",
    "situation": "box_danger",
    "instantAction": "gk_long_launch",
    "vfxTheme": "att",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "goalkeepingDelta": 10,
      "mechanic": "gk_counter_launch"
    },
    "branchATag": "bypass_offside",
    "branchBTag": "counter_damage_amp"
  },
  {
    "id": "sk_ct_6",
    "source": "style",
    "style": "counter",
    "zone": "DEF",
    "tendency": "DEF",
    "situation": "box_danger",
    "instantAction": "clear_danger",
    "vfxTheme": "def",
    "cooldownMinutes": 10,
    "maxPerMatch": 3,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "defendingDelta": 10,
      "paceDelta": 6
    },
    "branchATag": "bypass_offside",
    "branchBTag": "grant_shield_stack"
  },
  {
    "id": "sk_pb_1",
    "source": "style",
    "style": "park_bus",
    "zone": "ATT",
    "tendency": "ATK",
    "situation": "set_piece_moment",
    "instantAction": "force_cross_header",
    "vfxTheme": "att",
    "cooldownMinutes": 14,
    "maxPerMatch": 2,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "shootingDelta": 10,
      "mechanic": "set_piece_nuke"
    },
    "branchATag": "guarantee_shot_on_target",
    "branchBTag": "extra_box_crash",
    "branchBExtra": {
      "tacticalMod": {
        "boxCrashBonus": 2
      }
    }
  },
  {
    "id": "sk_pb_2",
    "source": "style",
    "style": "park_bus",
    "zone": "ATT",
    "tendency": "DEF",
    "situation": "leading_late",
    "instantAction": "win_foul_setpiece",
    "vfxTheme": "def",
    "cooldownMinutes": 14,
    "maxPerMatch": 2,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "composureDelta": 10,
      "tacticalMod": {
        "tempoMul": 0.8
      }
    },
    "branchATag": "force_yellow_card",
    "branchBTag": "heal_team"
  },
  {
    "id": "sk_pb_3",
    "source": "style",
    "style": "park_bus",
    "zone": "MID",
    "tendency": "ATK",
    "situation": "just_conceded",
    "instantAction": "force_through_ball",
    "vfxTheme": "att",
    "cooldownMinutes": 16,
    "maxPerMatch": 2,
    "durationMinutes": 8,
    "unlockCost": 2,
    "baseEffect": {
      "shootingDelta": 10,
      "mechanic": "blood_frenzy"
    },
    "branchATag": "counter_damage_amp",
    "branchBTag": "reduce_all_cd"
  },
  {
    "id": "sk_pb_4",
    "source": "style",
    "style": "park_bus",
    "zone": "MID",
    "tendency": "DEF",
    "situation": "midfield_press",
    "instantAction": "tactical_foul_stop",
    "vfxTheme": "def",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "defendingDelta": 12
    },
    "branchATag": "steal_tempo",
    "branchBTag": "grant_shield_stack"
  },
  {
    "id": "sk_pb_5",
    "source": "style",
    "style": "park_bus",
    "zone": "DEF",
    "tendency": "ATK",
    "situation": "box_danger",
    "instantAction": "GK_save_boost",
    "vfxTheme": "def",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "goalkeepingDelta": 14,
      "mechanic": "gk_counter_launch"
    },
    "branchATag": "grant_shield_stack",
    "branchBTag": "counter_damage_amp"
  },
  {
    "id": "sk_pb_6",
    "source": "style",
    "style": "park_bus",
    "zone": "DEF",
    "tendency": "DEF",
    "situation": "box_danger",
    "instantAction": "clear_danger",
    "vfxTheme": "def",
    "cooldownMinutes": 10,
    "maxPerMatch": 3,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "defendingDelta": 14,
      "mechanic": "iron_wall_block"
    },
    "branchATag": "grant_shield_stack",
    "branchBTag": "counter_damage_amp"
  },
  {
    "id": "sk_bl_1",
    "source": "style",
    "style": "balanced",
    "zone": "ATT",
    "tendency": "ATK",
    "situation": "any_possession",
    "instantAction": "force_shot_on_target",
    "vfxTheme": "att",
    "cooldownMinutes": 14,
    "maxPerMatch": 2,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "shootingDelta": 12,
      "mechanic": "long_shot_cannon"
    },
    "branchATag": "guarantee_shot_on_target",
    "branchBTag": "reduce_all_cd"
  },
  {
    "id": "sk_bl_2",
    "source": "style",
    "style": "balanced",
    "zone": "ATT",
    "tendency": "DEF",
    "situation": "trailing_late",
    "instantAction": "tempo_burst_intercept",
    "vfxTheme": "ult",
    "cooldownMinutes": 20,
    "maxPerMatch": 1,
    "durationMinutes": 10,
    "unlockCost": 2,
    "baseEffect": {
      "fitnessInstantDelta": 15,
      "shootingDelta": 12,
      "paceDelta": 8,
      "mechanic": "blood_frenzy"
    },
    "branchATag": "double_duration",
    "branchBTag": "reset_all_cd"
  },
  {
    "id": "sk_bl_3",
    "source": "style",
    "style": "balanced",
    "zone": "MID",
    "tendency": "ATK",
    "situation": "high_possession",
    "instantAction": "force_through_ball",
    "vfxTheme": "att",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 8,
    "unlockCost": 2,
    "baseEffect": {
      "passingDelta": 10,
      "chemistryMod": {
        "scope": "all",
        "delta": 30
      }
    },
    "branchATag": "double_duration",
    "branchBTag": "counter_damage_amp"
  },
  {
    "id": "sk_bl_4",
    "source": "style",
    "style": "balanced",
    "zone": "MID",
    "tendency": "DEF",
    "situation": "leading_late",
    "instantAction": "tempo_burst_intercept",
    "vfxTheme": "def",
    "cooldownMinutes": 14,
    "maxPerMatch": 2,
    "durationMinutes": 8,
    "unlockCost": 2,
    "baseEffect": {
      "composureDelta": 12,
      "defendingDelta": 8,
      "tacticalMod": {
        "tempoMul": 0.8
      }
    },
    "branchATag": "grant_shield_stack",
    "branchBTag": "heal_team"
  },
  {
    "id": "sk_bl_5",
    "source": "style",
    "style": "balanced",
    "zone": "DEF",
    "tendency": "ATK",
    "situation": "just_conceded",
    "instantAction": "instant_counter_pass",
    "vfxTheme": "att",
    "cooldownMinutes": 16,
    "maxPerMatch": 2,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "targetLine": "ATT",
      "shootingDelta": 12,
      "paceDelta": 10
    },
    "branchATag": "bypass_offside",
    "branchBTag": "guarantee_shot_on_target"
  },
  {
    "id": "sk_bl_6",
    "source": "style",
    "style": "balanced",
    "zone": "DEF",
    "tendency": "DEF",
    "situation": "opponent_through_ball",
    "instantAction": "GK_save_boost",
    "vfxTheme": "def",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "targetLine": "DEF",
      "defendingDelta": 12
    },
    "branchATag": "grant_shield_stack",
    "branchBTag": "heal_team"
  },
  {
    "id": "sk_f_433",
    "source": "formation",
    "formation": "4-3-3",
    "situation": "attacking_final_third",
    "instantAction": "force_through_ball",
    "vfxTheme": "att",
    "cooldownMinutes": 13,
    "maxPerMatch": 2,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "targetLine": "ATT",
      "shootingDelta": 10
    },
    "branchATag": "guarantee_shot_on_target",
    "branchBTag": "bypass_offside"
  },
  {
    "id": "sk_f_4231",
    "source": "formation",
    "formation": "4-2-3-1",
    "situation": "attacking_final_third",
    "instantAction": "force_shot_on_target",
    "vfxTheme": "att",
    "cooldownMinutes": 14,
    "maxPerMatch": 2,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "targetLine": "MID",
      "shootingDelta": 12
    },
    "branchATag": "guarantee_shot_on_target",
    "branchBTag": "reduce_all_cd"
  },
  {
    "id": "sk_f_442",
    "source": "formation",
    "formation": "4-4-2",
    "situation": "wing_overload",
    "instantAction": "force_cross_header",
    "vfxTheme": "att",
    "cooldownMinutes": 13,
    "maxPerMatch": 2,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "targetLine": "ATT",
      "shootingDelta": 12
    },
    "branchATag": "counter_damage_amp",
    "branchBTag": "guarantee_shot_on_target"
  },
  {
    "id": "sk_f_41212",
    "source": "formation",
    "formation": "4-1-2-1-2",
    "situation": "high_possession",
    "instantAction": "force_through_ball",
    "vfxTheme": "att",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "targetLine": "MID",
      "passingDelta": 14
    },
    "branchATag": "bypass_offside",
    "branchBTag": "double_duration"
  },
  {
    "id": "sk_f_4411",
    "source": "formation",
    "formation": "4-4-1-1",
    "situation": "any_possession",
    "instantAction": "force_shot_on_target",
    "vfxTheme": "att",
    "cooldownMinutes": 14,
    "maxPerMatch": 2,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "targetLine": "MID",
      "paceDelta": 12,
      "shootingDelta": 8
    },
    "branchATag": "guarantee_shot_on_target",
    "branchBTag": "counter_damage_amp"
  },
  {
    "id": "sk_f_4141",
    "source": "formation",
    "formation": "4-1-4-1",
    "situation": "box_danger",
    "instantAction": "clear_danger",
    "vfxTheme": "def",
    "cooldownMinutes": 11,
    "maxPerMatch": 3,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "targetLine": "MID",
      "defendingDelta": 16
    },
    "branchATag": "grant_shield_stack",
    "branchBTag": "steal_tempo"
  },
  {
    "id": "sk_f_4222",
    "source": "formation",
    "formation": "4-2-2-2",
    "situation": "attacking_final_third",
    "instantAction": "win_foul_setpiece",
    "vfxTheme": "att",
    "cooldownMinutes": 14,
    "maxPerMatch": 2,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "targetLine": "MID",
      "passingDelta": 12
    },
    "branchATag": "force_yellow_card",
    "branchBTag": "guarantee_shot_on_target"
  },
  {
    "id": "sk_f_4321",
    "source": "formation",
    "formation": "4-3-2-1",
    "situation": "set_piece_moment",
    "instantAction": "force_shot_on_target",
    "vfxTheme": "att",
    "cooldownMinutes": 14,
    "maxPerMatch": 2,
    "durationMinutes": 5,
    "unlockCost": 2,
    "baseEffect": {
      "shootingDelta": 12,
      "mechanic": "long_shot_cannon"
    },
    "branchATag": "guarantee_shot_on_target",
    "branchBTag": "reduce_all_cd"
  },
  {
    "id": "sk_f_352",
    "source": "formation",
    "formation": "3-5-2",
    "situation": "wing_overload",
    "instantAction": "force_cross_header",
    "vfxTheme": "att",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 8,
    "unlockCost": 2,
    "baseEffect": {
      "tacticalMod": {
        "dualOverlap": true,
        "crossBias": 0.12
      }
    },
    "branchATag": "counter_damage_amp",
    "branchBTag": "double_duration"
  },
  {
    "id": "sk_f_343",
    "source": "formation",
    "formation": "3-4-3",
    "situation": "midfield_press",
    "instantAction": "tempo_burst_intercept",
    "vfxTheme": "def",
    "cooldownMinutes": 11,
    "maxPerMatch": 3,
    "durationMinutes": 8,
    "unlockCost": 2,
    "baseEffect": {
      "mechanic": "high_press_blitz",
      "tacticalMod": {
        "extraPresser": true
      }
    },
    "branchATag": "steal_tempo",
    "branchBTag": "drain_opp_stamina"
  },
  {
    "id": "sk_f_3421",
    "source": "formation",
    "formation": "3-4-2-1",
    "situation": "wing_overload",
    "instantAction": "force_through_ball",
    "vfxTheme": "att",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "chemistryMod": {
        "scope": "all",
        "delta": 25
      }
    },
    "branchATag": "bypass_offside",
    "branchBTag": "guarantee_shot_on_target"
  },
  {
    "id": "sk_f_3412",
    "source": "formation",
    "formation": "3-4-1-2",
    "situation": "counter_opportunity",
    "instantAction": "instant_counter_pass",
    "vfxTheme": "att",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "targetLine": "ATT",
      "paceDelta": 12
    },
    "branchATag": "bypass_offside",
    "branchBTag": "counter_damage_amp"
  },
  {
    "id": "sk_f_541",
    "source": "formation",
    "formation": "5-4-1",
    "situation": "box_danger",
    "instantAction": "GK_save_boost",
    "vfxTheme": "def",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 8,
    "unlockCost": 2,
    "baseEffect": {
      "mechanic": "iron_wall_block",
      "defendingDelta": 12
    },
    "branchATag": "grant_shield_stack",
    "branchBTag": "heal_team"
  },
  {
    "id": "sk_f_532",
    "source": "formation",
    "formation": "5-3-2",
    "situation": "box_danger",
    "instantAction": "gk_long_launch",
    "vfxTheme": "def",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "targetLine": "ATT",
      "paceDelta": 14,
      "mechanic": "gk_counter_launch"
    },
    "branchATag": "bypass_offside",
    "branchBTag": "grant_shield_stack"
  },
  {
    "id": "sk_f_523",
    "source": "formation",
    "formation": "5-2-3",
    "situation": "counter_opportunity",
    "instantAction": "instant_counter_pass",
    "vfxTheme": "att",
    "cooldownMinutes": 11,
    "maxPerMatch": 3,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "targetLine": "ATT",
      "paceDelta": 14
    },
    "branchATag": "bypass_offside",
    "branchBTag": "counter_damage_amp"
  },
  {
    "id": "sk_f_5212",
    "source": "formation",
    "formation": "5-2-1-2",
    "situation": "counter_opportunity",
    "instantAction": "force_through_ball",
    "vfxTheme": "att",
    "cooldownMinutes": 12,
    "maxPerMatch": 3,
    "durationMinutes": 6,
    "unlockCost": 2,
    "baseEffect": {
      "targetLine": "MID",
      "passingDelta": 14,
      "shootingDelta": 10
    },
    "branchATag": "guarantee_shot_on_target",
    "branchBTag": "steal_tempo"
  },
  {
    "id": "sk_m_tt",
    "source": "mastery",
    "style": "tiki_taka",
    "situation": "high_possession",
    "instantAction": "force_through_ball",
    "vfxTheme": "ult",
    "cooldownMinutes": 18,
    "maxPerMatch": 1,
    "durationMinutes": 10,
    "unlockCost": 0,
    "baseEffect": {
      "passingDelta": 16,
      "composureDelta": 14,
      "mechanic": "tiki_taka_flow"
    },
    "branchATag": "guarantee_shot_on_target",
    "branchBTag": "drain_opp_stamina"
  },
  {
    "id": "sk_m_gp",
    "source": "mastery",
    "style": "gegenpress",
    "situation": "midfield_press",
    "instantAction": "tempo_burst_intercept",
    "vfxTheme": "ult",
    "cooldownMinutes": 18,
    "maxPerMatch": 1,
    "durationMinutes": 10,
    "unlockCost": 0,
    "baseEffect": {
      "defendingDelta": 14,
      "mechanic": "high_press_blitz",
      "tacticalMod": {
        "extraPresser": true
      }
    },
    "branchATag": "drain_opp_stamina",
    "branchBTag": "heal_team"
  },
  {
    "id": "sk_m_wp",
    "source": "mastery",
    "style": "wing_play",
    "situation": "wing_overload",
    "instantAction": "force_cross_header",
    "vfxTheme": "ult",
    "cooldownMinutes": 18,
    "maxPerMatch": 1,
    "durationMinutes": 10,
    "unlockCost": 0,
    "baseEffect": {
      "paceDelta": 12,
      "shootingDelta": 10,
      "mechanic": "wing_overload",
      "tacticalMod": {
        "dualOverlap": true,
        "cornerRateMul": 1.6
      }
    },
    "branchATag": "counter_damage_amp",
    "branchBTag": "extra_box_crash",
    "branchBExtra": {
      "tacticalMod": {
        "boxCrashBonus": 2
      }
    }
  },
  {
    "id": "sk_m_ct",
    "source": "mastery",
    "style": "counter",
    "situation": "counter_opportunity",
    "instantAction": "instant_counter_pass",
    "vfxTheme": "ult",
    "cooldownMinutes": 18,
    "maxPerMatch": 1,
    "durationMinutes": 8,
    "unlockCost": 0,
    "baseEffect": {
      "paceDelta": 16,
      "shootingDelta": 12
    },
    "branchATag": "bypass_offside",
    "branchBTag": "counter_damage_amp"
  },
  {
    "id": "sk_m_pb",
    "source": "mastery",
    "style": "park_bus",
    "situation": "box_danger",
    "instantAction": "GK_save_boost",
    "vfxTheme": "ult",
    "cooldownMinutes": 18,
    "maxPerMatch": 1,
    "durationMinutes": 12,
    "unlockCost": 0,
    "baseEffect": {
      "defendingDelta": 10,
      "goalkeepingDelta": 10,
      "mechanic": "iron_wall_block",
      "tacticalMod": {
        "oppShotXgPenalty": 0.18
      }
    },
    "branchATag": "steal_tempo",
    "branchBTag": "heal_team"
  },
  {
    "id": "sk_m_bl",
    "source": "mastery",
    "style": "balanced",
    "situation": "trailing_late",
    "instantAction": "force_shot_on_target",
    "vfxTheme": "ult",
    "cooldownMinutes": 20,
    "maxPerMatch": 1,
    "durationMinutes": 12,
    "unlockCost": 0,
    "baseEffect": {
      "passingDelta": 10,
      "shootingDelta": 10,
      "defendingDelta": 10,
      "paceDelta": 10,
      "mechanic": "blood_frenzy"
    },
    "branchATag": "reset_all_cd",
    "branchBTag": "grant_shield_stack"
  },
  {
    "id": "sk_ult_core",
    "source": "core",
    "situation": "any_possession",
    "instantAction": "force_through_ball",
    "vfxTheme": "ult",
    "cooldownMinutes": 25,
    "maxPerMatch": 1,
    "durationMinutes": 15,
    "unlockCost": 0,
    "baseEffect": {
      "passingDelta": 10,
      "shootingDelta": 10,
      "defendingDelta": 10,
      "paceDelta": 10,
      "composureDelta": 10,
      "fitnessInstantDelta": 15
    },
    "branchATag": "grant_shield_stack",
    "branchBTag": "guarantee_shot_on_target"
  }
];

export const V6_ACTIVE_SKILLS: V6ActiveSkillDef[] = RAW_SKILLS.map(hydrateSkill);

export const V6_ACTIVE_SKILL_MAP: Record<string, V6ActiveSkillDef> = Object.fromEntries(
  V6_ACTIVE_SKILLS.map(s => [s.id, s])
);
