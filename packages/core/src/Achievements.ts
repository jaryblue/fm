/**
 * 历史荣誉室统计与 24 项里程碑成就系统
 */

import { t } from './i18n';
import { HallOfFameData, LeagueSaveState } from './types';

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  icon: string;
  metaReward: number;
}

function makeAch(id: string, icon: string, metaReward: number): AchievementDef {
  return {
    id,
    get title() { return t(`ach.${id}.title`); },
    get desc() { return t(`ach.${id}.desc`); },
    icon,
    metaReward,
  };
}

export const ACHIEVEMENTS: AchievementDef[] = [
  makeAch('ach_first_draft', 'clipboard', 2),
  makeAch('ach_first_win', 'ball', 2),
  makeAch('ach_playoffs', 'bolt', 5),
  makeAch('ach_champion', 'trophy', 10),
  makeAch('ach_dynasty', 'star', 15),
  makeAch('ach_hattrick', 'ball', 4),
  makeAch('ach_clean_sheet', 'shield', 3),
  makeAch('ach_craft_card', 'craft', 3),
  makeAch('ach_recipe_5', 'card', 5),
  makeAch('ach_hidden_trait', 'sparkle', 4),
  makeAch('ach_synergy', 'bolt', 4),
  makeAch('ach_meta_lv3', 'talent', 6),
  makeAch('ach_secret_retire', 'star', 10),
  makeAch('ach_skill_rank3', 'bolt', 5),
  makeAch('ach_skill_mutate', 'sparkle', 5),
  makeAch('ach_fusion_power', 'craft', 5),
  makeAch('ach_lv4_card', 'card', 6),
  makeAch('ach_corrupted_win', 'card', 6),
  makeAch('ach_win_streak_5', 'trophy', 6),
  makeAch('ach_big_win', 'ball', 5),
  makeAch('ach_comeback_win', 'bolt', 6),
  makeAch('ach_triple_synergy', 'link', 6),
  makeAch('ach_scout_master', 'sparkle', 5),
  makeAch('ach_top_tier', 'trophy', 10),
];

export function createDefaultHallOfFame(): HallOfFameData {
  return {
    seasonsPlayed: 0,
    championships: 0,
    totalWins: 0,
    totalGoals: 0,
    records: [],
    unlockedAchievements: [],
    trophies: {},
    collectedRelics: [],
    pinnedShowcase: [],
  };
}

export function tryUnlockAchievement(state: LeagueSaveState, id: string): boolean {
  if (!state.hallOfFame) {
    state.hallOfFame = createDefaultHallOfFame();
  }
  if (state.hallOfFame.unlockedAchievements.includes(id)) return false;
  const def = ACHIEVEMENTS.find(a => a.id === id);
  if (!def) return false;
  state.hallOfFame.unlockedAchievements.push(id);
  state.metaPointsTotal += def.metaReward;
  return true;
}
