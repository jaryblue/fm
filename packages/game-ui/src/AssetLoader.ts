/**
 * 跨平台美术资源加载与缓存管理器
 * 对齐《RELEASE_ART_AND_UI_PLAN.md》正式美术资源清单
 * 兼容 Steam/Web (`new Image()`) 与微信小游戏 (`wx.createImage()`)
 */

import { IS_MOBILE } from './Theme';
import { TRAIT_ICON_KEY_MAP, HIDDEN_TRAIT_IDS } from '../../engine/src/traitIds';

export type ArtAssetId =
  | 'bg_title'
  | 'bg_draft'
  | 'bg_portal'
  | 'bg_league_studio'
  | 'bg_manager_desk'
  | 'story_underdog'
  | 'story_underdog_glory'
  | 'story_revenge'
  | 'story_revenge_glory'
  | 'story_veteran'
  | 'story_veteran_glory'
  | 'story_wonderkid'
  | 'story_wonderkid_glory'
  | 'story_relegation'
  | 'story_academy'
  | 'story_poach'
  | 'story_tactician'
  | 'reward_win'
  | 'reward_draw'
  | 'cmd_tiki_taka'
  | 'cmd_gegenpress'
  | 'cmd_iron_wall'
  | 'cmd_blitz'
  | 'cmd_super_sub'
  | 'cmd_wing_play'
  | 'cmd_set_piece'
  | 'cmd_offside_trap'
  | 'cmd_gk_launch'
  | 'cmd_long_shot'
  | 'cmd_blood_frenzy'
  | 'command_card_back'
  | 'stadium_bg'
  | 'game_logo'
  | 'game_logo_en'
  | 'game_logo_emblem'
  | 'pitch_grass_top'
  | 'bg_tactics'
  | 'bg_tactics_room'
  | 'ach_blank'
  | 'ach_first_draft'
  | 'ach_first_win'
  | 'ach_playoffs'
  | 'ach_champion'
  | 'ach_dynasty'
  | 'ach_hattrick'
  | 'ach_clean_sheet'
  | 'ach_craft_card'
  | 'ach_recipe_5'
  | 'ach_hidden_trait'
  | 'ach_synergy'
  | 'ach_meta_lv3'
  | 'prologue_01_tunnel'
  | 'prologue_02_last_kick'
  | 'prologue_03_farewell_phone'
  | 'prologue_04_hometown_club'
  | 'prologue_05_retired_ending'
  | 'cmd_captain_roar'
  | 'pack_recruit'
  | 'pack_tactics'
  | 'pack_perk'
  | 'pack_relic'
  | 'pack_line'
  | 'pack_chemistry'
  | 'pack_gamble'
  | 'pack_pact'
  | 'pack_trait'
  | 'pack_event'
  | 'pack_burst_fx'
  | 'bg_skill_constellation'
  | 'bg_season_ceremony'
  | 'fx_skill_cutin_att'
  | 'fx_skill_cutin_def'
  | 'fx_skill_cutin_ult'
  | 'icon_skill_master'
  | 'icon_style_press'
  | 'icon_style_tiki'
  | 'icon_style_wing'
  | 'icon_style_counter'
  | 'icon_style_bus'
  | 'icon_style_balanced'
  | 'icon_sys_4back'
  | 'icon_sys_3back'
  | 'icon_sys_5back'
  | 'icon_node_fusion'
  | 'icon_node_keystone'
  | 'bg_prologue_coronation'
  | 'fx_prologue_last_dance'
  | 'portrait_linfeng'
  | 'portrait_xiaoyu'
  | 'bg_title_00_veteran'
  | 'bg_title_01_amateur'
  | 'bg_title_02_district'
  | 'bg_title_03_tier5'
  | 'bg_title_04_tier4'
  | 'bg_title_05_tier3'
  | 'bg_title_06_championship'
  | 'bg_title_07_super'
  | 'bg_title_08_dynasty'
  | 'bg_portal_sky_clear'
  | 'bg_portal_stadium_t1'
  | 'bg_portal_stadium_t2'
  | 'bg_portal_stadium_t3'
  | 'bg_portal_stadium_t4'
  | 'bg_portal_stadium_t5'
  | 'bg_portal_stadium_t6'
  | 'bg_portal_stadium_t7'
  | 'stadium_bowl_t1'
  | 'stadium_bowl_t2'
  | 'stadium_bowl_t3'
  | 'stadium_bowl_t4'
  | 'stadium_bowl_t5'
  | 'stadium_bowl_t6'
  | 'stadium_bowl_t7'
  | 'trophy_league_t1_super'
  | 'trophy_league_t2_championship'
  | 'trophy_league_t3_tier3'
  | 'trophy_league_t4_tier4'
  | 'trophy_league_t5_tier5'
  | 'trophy_league_t6_district'
  | 'trophy_league_t7_amateur'
  | 'trophy_cup_fa'
  | 'trophy_cup_league'
  | 'trophy_cup_super'
  | 'trophy_cup_continental'
  | 'trophy_bronze_wood'
  | 'trophy_silver_urn'
  | 'trophy_modern_spiral'
  | 'trophy_salver_plate'
  | 'trophy_golden_boot'
  | 'trophy_golden_glove'
  | 'trophy_golden_ball'
  | 'trophy_dynasty_crown'
  | 'trophy_twin_pillar'
  | 'trophy_tactical_master'
  | 'relic_board_expand'
  | 'relic_rich_budget'
  | 'relic_hairdryer'
  | 'relic_comeback_gene'
  | 'relic_deadball_mage'
  | 'relic_san_siro_gloves'
  | 'relic_super_bench'
  | 'relic_clutch_clock'
  | 'relic_home_crowd'
  | 'relic_allweather_boots'
  | 'relic_scout_wire'
  | 'relic_captain_armband'
  | 'v6_borrow_fusion'
  | 'reward_stat_boost'
  | 'reward_line_boost'
  | 'reward_trait_forge'
  | 'reward_tactical_pact'
  | 'reward_chemistry_forge'
  | 'reward_event_morale'
  | 'reward_funds_sponsor'
  | 'reward_scout_intel'
  | 'reward_role_convert'
  | 'reward_delayed_tag'
  | 'reward_medical_recovery'
  | 'event_credit_union'
  | 'event_fax_machine'
  | 'event_godfather_notebook'
  | 'event_hairdryer'
  | 'event_tv_studio'
  | 'event_black_shop_scout'
  | 'event_var_room'
  | 'event_bus_tactics'
  | 'event_floodlight_youth'
  | 'perk_attack'
  | 'perk_defense'
  | 'perk_control'
  | 'skill_scalpel_pass'
  | 'skill_tiki_flow'
  | 'skill_dribble_foul'
  | 'skill_gegenpress_swarm'
  | 'skill_blitz_counter'
  | 'skill_solo_finish'
  | 'skill_power_volley'
  | 'skill_aerial_header'
  | 'skill_wing_switch'
  | 'skill_long_ball'
  | 'skill_gk_save'
  | 'skill_gk_launch'
  | 'skill_slide_tackle'
  | 'skill_iron_fortress'
  | 'skill_captain_roar'
  | 'skill_total_football_ult'
  | 'dir_tt_atk'
  | 'dir_tt_def'
  | 'dir_gp_atk'
  | 'dir_gp_def'
  | 'dir_wp_atk'
  | 'dir_wp_def'
  | 'dir_ct_atk'
  | 'dir_ct_def'
  | 'dir_pb_atk'
  | 'dir_pb_def'
  | 'dir_bl_atk'
  | 'dir_bl_def'
  | 'dir_fu_3back_blitz'
  | 'dir_fu_4back_control'
  | 'dir_fu_5back_fortress'
  | 'dir_fu_setpiece_clutch'
  | 'poster_merina_debut'
  | 'tex_astrolabe_enamel'
  | 'bg_astrolabe_movement'
  | 'gear_watch_brass'
  | 'gear_watch_steel'
  | 'office_room_overview'
  | 'office_fax_machine'
  | 'office_vhs_tape'
  | 'office_broker_phone'
  | 'news_bw_match_01'
  | 'news_bw_match_02'
  | 'news_bw_match_03'
  | 'news_bw_match_04'
  | 'news_bw_growth_01'
  | 'news_bw_growth_02'
  | 'news_bw_poach_01'
  | 'news_bw_poach_02'
  | 'news_bw_world_01'
  | 'news_bw_world_02'
  | 'news_bw_rivalry_01'
  | 'news_bw_rivalry_02'
  | 'news_bw_alumni_01'
  | 'news_bw_scout_01'
  | 'news_bg_01' | 'news_bg_02' | 'news_bg_03' | 'news_bg_04' | 'news_bg_05'
  | 'news_bg_06' | 'news_bg_07' | 'news_bg_08' | 'news_bg_09' | 'news_bg_10'
  | 'news_mid_01' | 'news_mid_02' | 'news_mid_03' | 'news_mid_04' | 'news_mid_05'
  | 'news_mid_06' | 'news_mid_07' | 'news_mid_08' | 'news_mid_09' | 'news_mid_10'
  | 'news_fg_01' | 'news_fg_02' | 'news_fg_03' | 'news_fg_04' | 'news_fg_05'
  | 'news_fg_06' | 'news_fg_07' | 'news_fg_08' | 'news_fg_09' | 'news_fg_10'
  | 'bg_scout_locker_grassroots'
  | 'bg_scout_locker_pro'
  | 'bg_scout_locker_elite'
  | 'bg_scout_slate_board'
  | 'scout_flap_kraft'
  | 'scout_dossier_paper'
  | 'scout_magnet_user_red'
  | 'scout_magnet_opp_blue'
  | 'scout_magnet_opp_gold'
  | 'scout_magnet_opp_smoke'
  | 'bg_study_desk'
  | 'study_shelf_rail'
  | 'study_manuscript_bg'
  | 'study_notebook_paper'
  | 'book_spine_tiki_taka'
  | 'book_spine_gegenpress'
  | 'book_spine_wing_play'
  | 'book_spine_counter'
  | 'book_spine_park_bus'
  | 'book_spine_balanced'
  | 'book_spine_4back'
  | 'book_spine_3back'
  | 'book_spine_5back'
  | 'book_spine_gold_overlay'
  | 'stamp_completed_100'
  | 'stamp_fusion_wax'
  | 'seal_rank_lv0'
  | 'seal_rank_lv1_2'
  | 'seal_rank_lv3_5'
  | 'seal_rank_lv6_8'
  | 'seal_rank_lv9'
  | 'study_redpen_star'
  | 'sk_sk_tt_1' | 'sk_sk_tt_2' | 'sk_sk_tt_3' | 'sk_sk_tt_4' | 'sk_sk_tt_5' | 'sk_sk_tt_6'
  | 'sk_sk_gp_1' | 'sk_sk_gp_2' | 'sk_sk_gp_3' | 'sk_sk_gp_4' | 'sk_sk_gp_5' | 'sk_sk_gp_6'
  | 'sk_sk_wp_1' | 'sk_sk_wp_2' | 'sk_sk_wp_3' | 'sk_sk_wp_4' | 'sk_sk_wp_5' | 'sk_sk_wp_6'
  | 'sk_sk_ct_1' | 'sk_sk_ct_2' | 'sk_sk_ct_3' | 'sk_sk_ct_4' | 'sk_sk_ct_5' | 'sk_sk_ct_6'
  | 'sk_sk_pb_1' | 'sk_sk_pb_2' | 'sk_sk_pb_3' | 'sk_sk_pb_4' | 'sk_sk_pb_5' | 'sk_sk_pb_6'
  | 'sk_sk_bl_1' | 'sk_sk_bl_2' | 'sk_sk_bl_3' | 'sk_sk_bl_4' | 'sk_sk_bl_5' | 'sk_sk_bl_6'
  | 'sk_sk_m_tt' | 'sk_sk_m_gp' | 'sk_sk_m_wp' | 'sk_sk_m_ct' | 'sk_sk_m_pb' | 'sk_sk_m_bl' | 'sk_sk_ult_core'
  | 'sk_sk_f_433' | 'sk_sk_f_4231' | 'sk_sk_f_442' | 'sk_sk_f_41212' | 'sk_sk_f_4411' | 'sk_sk_f_4141' | 'sk_sk_f_4222' | 'sk_sk_f_4321'
  | 'sk_sk_f_352' | 'sk_sk_f_343' | 'sk_sk_f_3421' | 'sk_sk_f_3412' | 'sk_sk_f_541' | 'sk_sk_f_532' | 'sk_sk_f_523' | 'sk_sk_f_5212'
  | 'dir_tt_a_atk_1' | 'dir_tt_a_atk_2' | 'dir_tt_a_def_1' | 'dir_tt_a_def_2'
  | 'dir_tt_m_atk_1' | 'dir_tt_m_atk_2' | 'dir_tt_m_def_1' | 'dir_tt_m_def_2'
  | 'dir_tt_d_atk_1' | 'dir_tt_d_atk_2' | 'dir_tt_d_def_1' | 'dir_tt_d_def_2'
  | 'dir_gp_a_atk_1' | 'dir_gp_a_atk_2' | 'dir_gp_a_def_1' | 'dir_gp_a_def_2'
  | 'dir_gp_m_atk_1' | 'dir_gp_m_atk_2' | 'dir_gp_m_def_1' | 'dir_gp_m_def_2'
  | 'dir_gp_d_atk_1' | 'dir_gp_d_atk_2' | 'dir_gp_d_def_1' | 'dir_gp_d_def_2'
  | 'dir_wp_a_atk_1' | 'dir_wp_a_atk_2' | 'dir_wp_a_def_1' | 'dir_wp_a_def_2'
  | 'dir_wp_m_atk_1' | 'dir_wp_m_atk_2' | 'dir_wp_m_def_1' | 'dir_wp_m_def_2'
  | 'dir_wp_d_atk_1' | 'dir_wp_d_atk_2' | 'dir_wp_d_def_1' | 'dir_wp_d_def_2'
  | 'dir_ct_a_atk_1' | 'dir_ct_a_atk_2' | 'dir_ct_a_def_1' | 'dir_ct_a_def_2'
  | 'dir_ct_m_atk_1' | 'dir_ct_m_atk_2' | 'dir_ct_m_def_1' | 'dir_ct_m_def_2'
  | 'dir_ct_d_atk_1' | 'dir_ct_d_atk_2' | 'dir_ct_d_def_1' | 'dir_ct_d_def_2'
  | 'dir_pb_a_atk_1' | 'dir_pb_a_atk_2' | 'dir_pb_a_def_1' | 'dir_pb_a_def_2'
  | 'dir_pb_m_atk_1' | 'dir_pb_m_atk_2' | 'dir_pb_m_def_1' | 'dir_pb_m_def_2'
  | 'dir_pb_d_atk_1' | 'dir_pb_d_atk_2' | 'dir_pb_d_def_1' | 'dir_pb_d_def_2'
  | 'dir_bl_a_atk_1' | 'dir_bl_a_atk_2' | 'dir_bl_a_def_1' | 'dir_bl_a_def_2'
  | 'dir_bl_m_atk_1' | 'dir_bl_m_atk_2' | 'dir_bl_m_def_1' | 'dir_bl_m_def_2'
  | 'dir_bl_d_atk_1' | 'dir_bl_d_atk_2' | 'dir_bl_d_def_1' | 'dir_bl_d_def_2'
  | 'dir_fu_4_tt' | 'dir_fu_4_gp' | 'dir_fu_4_wp' | 'dir_fu_4_ct' | 'dir_fu_4_pb' | 'dir_fu_4_bl'
  | 'dir_fu_3_tt' | 'dir_fu_3_gp' | 'dir_fu_3_wp' | 'dir_fu_3_ct' | 'dir_fu_3_pb' | 'dir_fu_3_bl'
  | 'dir_fu_5_tt' | 'dir_fu_5_gp' | 'dir_fu_5_wp' | 'dir_fu_5_ct' | 'dir_fu_5_pb' | 'dir_fu_5_bl'
  | 'dir_fm_433_atk' | 'dir_fm_433_def' | 'dir_fm_4231_atk' | 'dir_fm_4231_def'
  | 'dir_fm_442_atk' | 'dir_fm_442_def' | 'dir_fm_41212_atk' | 'dir_fm_41212_def'
  | 'dir_fm_4411_atk' | 'dir_fm_4411_def' | 'dir_fm_4141_atk' | 'dir_fm_4141_def'
  | 'dir_fm_4222_atk' | 'dir_fm_4222_def' | 'dir_fm_4321_atk' | 'dir_fm_4321_def'
  | 'dir_fm_352_atk' | 'dir_fm_352_def' | 'dir_fm_343_atk' | 'dir_fm_343_def'
  | 'dir_fm_3421_atk' | 'dir_fm_3421_def' | 'dir_fm_3412_atk' | 'dir_fm_3412_def'
  | 'dir_fm_541_atk' | 'dir_fm_541_def' | 'dir_fm_532_atk' | 'dir_fm_532_def'
  | 'dir_fm_523_atk' | 'dir_fm_523_def' | 'dir_fm_5212_atk' | 'dir_fm_5212_def'
  // Step 4: 40 Trait Badge Assets (3 frames + 24 regular icons + 13 hidden icons)
  | 'trait_frame_silver' | 'trait_frame_gold' | 'trait_frame_hidden'
  | 'trait_icon_fox_in_box' | 'trait_icon_long_shot' | 'trait_icon_precision_header' | 'trait_icon_dead_ball'
  | 'trait_icon_metronome' | 'trait_icon_killer_pass' | 'trait_icon_whipped_cross' | 'trait_icon_long_ball'
  | 'trait_icon_speed_dribbler' | 'trait_icon_press_proven' | 'trait_icon_first_touch' | 'trait_icon_shadow_striker'
  | 'trait_icon_slide_tackle' | 'trait_icon_press_hound' | 'trait_icon_interceptor' | 'trait_icon_aerial_fortress'
  | 'trait_icon_relentless' | 'trait_icon_enforcer' | 'trait_icon_bruiser' | 'trait_icon_quick_step'
  | 'trait_icon_shot_stopper' | 'trait_icon_sweeper_gk' | 'trait_icon_cross_claimer' | 'trait_icon_gk_launch'
  | 'trait_icon_pitch_leader' | 'trait_icon_comeback_king' | 'trait_icon_super_sub' | 'trait_icon_iron_lungs'
  | 'trait_icon_big_game' | 'trait_icon_fast_starter' | 'trait_icon_screamer_hunter' | 'trait_icon_brick_wall_gk'
  | 'trait_icon_aerial_titan' | 'trait_icon_box_sweeper' | 'trait_icon_pass_machine' | 'trait_icon_iron_warrior'
  | 'trait_icon_assist_maestro';

export const ART_MANIFEST: Record<ArtAssetId, string> = {
  stadium_bg: 'assets/art/stadium_bg.webp',
  bg_title: 'assets/art/bg_title.webp',
  bg_draft: 'assets/art/bg_draft.webp',
  bg_portal: 'assets/art/bg_portal.webp',
  bg_league_studio: 'assets/art/bg_league_studio.webp',
  bg_manager_desk: 'assets/art/bg_manager_desk.webp',
  story_underdog: 'assets/art/story_underdog.webp',
  story_underdog_glory: 'assets/art/story_underdog_glory.webp',
  story_revenge: 'assets/art/story_revenge.webp',
  story_revenge_glory: 'assets/art/story_revenge_glory.webp',
  story_veteran: 'assets/art/story_veteran.webp',
  story_veteran_glory: 'assets/art/story_veteran_glory.webp',
  story_wonderkid: 'assets/art/story_wonderkid.webp',
  story_wonderkid_glory: 'assets/art/story_wonderkid_glory.webp',
  story_relegation: 'assets/art/story_relegation.webp',
  story_academy: 'assets/art/story_academy.webp',
  story_poach: 'assets/art/story_poach.webp',
  story_tactician: 'assets/art/story_tactician.webp',
  reward_win: 'assets/art/reward_win.webp',
  reward_draw: 'assets/art/reward_draw.webp',
  cmd_tiki_taka: 'assets/art/cmd_tiki_taka.webp',
  cmd_gegenpress: 'assets/art/cmd_gegenpress.webp',
  cmd_iron_wall: 'assets/art/cmd_iron_wall.webp',
  cmd_blitz: 'assets/art/cmd_blitz.webp',
  cmd_super_sub: 'assets/art/cmd_super_sub.webp',
  cmd_wing_play: 'assets/art/cmd_wing_play.webp',
  cmd_set_piece: 'assets/art/cmd_set_piece.webp',
  cmd_offside_trap: 'assets/art/cmd_offside_trap.webp',
  cmd_gk_launch: 'assets/art/cmd_gk_launch.webp',
  cmd_long_shot: 'assets/art/cmd_long_shot.webp',
  cmd_blood_frenzy: 'assets/art/cmd_blood_frenzy.webp',
  command_card_back: 'assets/art/command_card_back.webp',
  game_logo: 'assets/art/game_logo.webp',
  game_logo_en: 'assets/art/game_logo_en.webp',
  game_logo_emblem: 'assets/art/game_logo_emblem.webp',
  pitch_grass_top: 'assets/art/pitch_grass_top.webp',
  bg_tactics: 'assets/art/bg_tactics.webp',
  bg_tactics_room: 'assets/art/bg_tactics_room.webp',
  ach_blank: 'assets/art/ach/ach_blank.webp',
  ach_first_draft: 'assets/art/ach/ach_first_draft.webp',
  ach_first_win: 'assets/art/ach/ach_first_win.webp',
  ach_playoffs: 'assets/art/ach/ach_playoffs.webp',
  ach_champion: 'assets/art/ach/ach_champion.webp',
  ach_dynasty: 'assets/art/ach/ach_dynasty.webp',
  ach_hattrick: 'assets/art/ach/ach_hattrick.webp',
  ach_clean_sheet: 'assets/art/ach/ach_clean_sheet.webp',
  ach_craft_card: 'assets/art/ach/ach_craft_card.webp',
  ach_recipe_5: 'assets/art/ach/ach_recipe_5.webp',
  ach_hidden_trait: 'assets/art/ach/ach_hidden_trait.webp',
  ach_synergy: 'assets/art/ach/ach_synergy.webp',
  ach_meta_lv3: 'assets/art/ach/ach_meta_lv3.webp',
  prologue_01_tunnel: 'assets/art/prologue_01_tunnel.webp',
  prologue_02_last_kick: 'assets/art/prologue_02_last_kick.webp',
  prologue_03_farewell_phone: 'assets/art/prologue_03_farewell_phone.webp',
  prologue_04_hometown_club: 'assets/art/prologue_04_hometown_club.webp',
  prologue_05_retired_ending: 'assets/art/prologue_05_retired_ending.webp',
  cmd_captain_roar: 'assets/art/cmd_captain_roar.webp',
  pack_recruit: 'assets/art/pack_recruit.webp',
  pack_tactics: 'assets/art/pack_tactics.webp',
  pack_perk: 'assets/art/pack_perk.webp',
  pack_relic: 'assets/art/pack_relic.webp',
  pack_line: 'assets/art/pack_line.webp',
  pack_chemistry: 'assets/art/pack_chemistry.webp',
  pack_gamble: 'assets/art/pack_gamble.webp',
  pack_pact: 'assets/art/pack_pact.webp',
  pack_trait: 'assets/art/pack_trait.webp',
  pack_event: 'assets/art/pack_event.webp',
  pack_burst_fx: 'assets/art/pack_burst_fx.webp',
  bg_skill_constellation: 'assets/art/bg_skill_constellation.webp',
  bg_season_ceremony: 'assets/art/bg_season_ceremony.webp',
  fx_skill_cutin_att: 'assets/art/fx_skill_cutin_att.webp',
  fx_skill_cutin_def: 'assets/art/fx_skill_cutin_def.webp',
  fx_skill_cutin_ult: 'assets/art/fx_skill_cutin_ult.webp',
  icon_skill_master: 'assets/art/icon_skill_master.webp',
  icon_style_press: 'assets/art/icon_style_press.webp',
  icon_style_tiki: 'assets/art/icon_style_tiki.webp',
  icon_style_wing: 'assets/art/icon_style_wing.webp',
  icon_style_counter: 'assets/art/icon_style_counter.webp',
  icon_style_bus: 'assets/art/icon_style_bus.webp',
  icon_style_balanced: 'assets/art/icon_style_balanced.webp',
  icon_sys_4back: 'assets/art/icon_sys_4back.webp',
  icon_sys_3back: 'assets/art/icon_sys_3back.webp',
  icon_sys_5back: 'assets/art/icon_sys_5back.webp',
  icon_node_fusion: 'assets/art/icon_node_fusion.webp',
  icon_node_keystone: 'assets/art/icon_node_keystone.webp',
  bg_prologue_coronation: 'assets/art/bg_prologue_coronation.webp',
  fx_prologue_last_dance: 'assets/art/fx_prologue_last_dance.webp',
  portrait_linfeng: 'assets/art/portrait_linfeng.webp',
  portrait_xiaoyu: 'assets/art/portrait_xiaoyu.webp',
  bg_title_00_veteran: 'assets/art/bg_title_00_veteran.webp',
  bg_title_01_amateur: 'assets/art/bg_title_01_amateur.webp',
  bg_title_02_district: 'assets/art/bg_title_02_district.webp',
  bg_title_03_tier5: 'assets/art/bg_title_03_tier5.webp',
  bg_title_04_tier4: 'assets/art/bg_title_04_tier4.webp',
  bg_title_05_tier3: 'assets/art/bg_title_05_tier3.webp',
  bg_title_06_championship: 'assets/art/bg_title_06_championship.webp',
  bg_title_07_super: 'assets/art/bg_title_07_super.webp',
  bg_title_08_dynasty: 'assets/art/bg_title_08_dynasty.webp',
  bg_portal_sky_clear: 'assets/art/bg_portal_sky_clear.webp',
  bg_portal_stadium_t1: 'assets/art/bg_portal_stadium_t1.webp',
  bg_portal_stadium_t2: 'assets/art/bg_portal_stadium_t2.webp',
  bg_portal_stadium_t3: 'assets/art/bg_portal_stadium_t3.webp',
  bg_portal_stadium_t4: 'assets/art/bg_portal_stadium_t4.webp',
  bg_portal_stadium_t5: 'assets/art/bg_portal_stadium_t5.webp',
  bg_portal_stadium_t6: 'assets/art/bg_portal_stadium_t6.webp',
  bg_portal_stadium_t7: 'assets/art/bg_portal_stadium_t7.webp',
  stadium_bowl_t1: 'assets/art/stadium_bowl_t1.webp',
  stadium_bowl_t2: 'assets/art/stadium_bowl_t2.webp',
  stadium_bowl_t3: 'assets/art/stadium_bowl_t3.webp',
  stadium_bowl_t4: 'assets/art/stadium_bowl_t4.webp',
  stadium_bowl_t5: 'assets/art/stadium_bowl_t5.webp',
  stadium_bowl_t6: 'assets/art/stadium_bowl_t6.webp',
  stadium_bowl_t7: 'assets/art/stadium_bowl_t7.webp',
  trophy_league_t1_super: 'assets/art/trophy_league_t1_super.webp',
  trophy_league_t2_championship: 'assets/art/trophy_league_t2_championship.webp',
  trophy_league_t3_tier3: 'assets/art/trophy_league_t3_tier3.webp',
  trophy_league_t4_tier4: 'assets/art/trophy_league_t4_tier4.webp',
  trophy_league_t5_tier5: 'assets/art/trophy_league_t5_tier5.webp',
  trophy_league_t6_district: 'assets/art/trophy_league_t6_district.webp',
  trophy_league_t7_amateur: 'assets/art/trophy_league_t7_amateur.webp',
  trophy_cup_fa: 'assets/art/trophy_cup_fa.webp',
  trophy_cup_league: 'assets/art/trophy_cup_league.webp',
  trophy_cup_super: 'assets/art/trophy_cup_super.webp',
  trophy_cup_continental: 'assets/art/trophy_cup_continental.webp',
  trophy_bronze_wood: 'assets/art/trophy_bronze_wood.webp',
  trophy_silver_urn: 'assets/art/trophy_silver_urn.webp',
  trophy_modern_spiral: 'assets/art/trophy_modern_spiral.webp',
  trophy_salver_plate: 'assets/art/trophy_salver_plate.webp',
  trophy_golden_boot: 'assets/art/trophy_golden_boot.webp',
  trophy_golden_glove: 'assets/art/trophy_golden_glove.webp',
  trophy_golden_ball: 'assets/art/trophy_golden_ball.webp',
  trophy_dynasty_crown: 'assets/art/trophy_dynasty_crown.webp',
  trophy_twin_pillar: 'assets/art/trophy_twin_pillar.webp',
  trophy_tactical_master: 'assets/art/trophy_tactical_master.webp',
  relic_board_expand: 'assets/art/relics/relic_board_expand.webp',
  relic_rich_budget: 'assets/art/relics/relic_rich_budget.webp',
  relic_hairdryer: 'assets/art/relics/relic_hairdryer.webp',
  relic_comeback_gene: 'assets/art/relics/relic_comeback_gene.webp',
  relic_deadball_mage: 'assets/art/relics/relic_deadball_mage.webp',
  relic_san_siro_gloves: 'assets/art/relics/relic_san_siro_gloves.webp',
  relic_super_bench: 'assets/art/relics/relic_super_bench.webp',
  relic_clutch_clock: 'assets/art/relics/relic_clutch_clock.webp',
  relic_home_crowd: 'assets/art/relics/relic_home_crowd.webp',
  relic_allweather_boots: 'assets/art/relics/relic_allweather_boots.webp',
  relic_scout_wire: 'assets/art/relics/relic_scout_wire.webp',
  relic_captain_armband: 'assets/art/relics/relic_captain_armband.webp',
  v6_borrow_fusion: 'assets/art/rewards/v6_borrow_fusion.webp',
  reward_stat_boost: 'assets/art/rewards/reward_stat_boost.webp',
  reward_line_boost: 'assets/art/rewards/reward_line_boost.webp',
  reward_trait_forge: 'assets/art/rewards/reward_trait_forge.webp',
  reward_tactical_pact: 'assets/art/rewards/reward_tactical_pact.webp',
  reward_chemistry_forge: 'assets/art/rewards/reward_chemistry_forge.webp',
  reward_event_morale: 'assets/art/rewards/reward_event_morale.webp',
  reward_funds_sponsor: 'assets/art/rewards/reward_funds_sponsor.webp',
  reward_scout_intel: 'assets/art/rewards/reward_scout_intel.webp',
  reward_role_convert: 'assets/art/rewards/reward_role_convert.webp',
  reward_delayed_tag: 'assets/art/rewards/reward_delayed_tag.webp',
  reward_medical_recovery: 'assets/art/rewards/reward_medical_recovery.webp',
  event_credit_union: 'assets/art/rewards/event_credit_union.webp',
  event_fax_machine: 'assets/art/rewards/event_fax_machine.webp',
  event_godfather_notebook: 'assets/art/rewards/event_godfather_notebook.webp',
  event_hairdryer: 'assets/art/rewards/event_hairdryer.webp',
  event_tv_studio: 'assets/art/rewards/event_tv_studio.webp',
  event_black_shop_scout: 'assets/art/rewards/event_black_shop_scout.webp',
  event_var_room: 'assets/art/rewards/event_var_room.webp',
  event_bus_tactics: 'assets/art/rewards/event_bus_tactics.webp',
  event_floodlight_youth: 'assets/art/rewards/event_floodlight_youth.webp',
  perk_attack: 'assets/art/rewards/perk_attack.webp',
  perk_defense: 'assets/art/rewards/perk_defense.webp',
  perk_control: 'assets/art/rewards/perk_control.webp',
  skill_scalpel_pass: 'assets/art/skills/skill_scalpel_pass.webp',
  skill_tiki_flow: 'assets/art/skills/skill_tiki_flow.webp',
  skill_dribble_foul: 'assets/art/skills/skill_dribble_foul.webp',
  skill_gegenpress_swarm: 'assets/art/skills/skill_gegenpress_swarm.webp',
  skill_blitz_counter: 'assets/art/skills/skill_blitz_counter.webp',
  skill_solo_finish: 'assets/art/skills/skill_solo_finish.webp',
  skill_power_volley: 'assets/art/skills/skill_power_volley.webp',
  skill_aerial_header: 'assets/art/skills/skill_aerial_header.webp',
  skill_wing_switch: 'assets/art/skills/skill_wing_switch.webp',
  skill_long_ball: 'assets/art/skills/skill_long_ball.webp',
  skill_gk_save: 'assets/art/skills/skill_gk_save.webp',
  skill_gk_launch: 'assets/art/skills/skill_gk_launch.webp',
  skill_slide_tackle: 'assets/art/skills/skill_slide_tackle.webp',
  skill_iron_fortress: 'assets/art/skills/skill_iron_fortress.webp',
  skill_captain_roar: 'assets/art/skills/skill_captain_roar.webp',
  skill_total_football_ult: 'assets/art/skills/skill_total_football_ult.webp',
  dir_tt_atk: 'assets/art/directives/dir_tt_atk.webp',
  dir_tt_def: 'assets/art/directives/dir_tt_def.webp',
  dir_gp_atk: 'assets/art/directives/dir_gp_atk.webp',
  dir_gp_def: 'assets/art/directives/dir_gp_def.webp',
  dir_wp_atk: 'assets/art/directives/dir_wp_atk.webp',
  dir_wp_def: 'assets/art/directives/dir_wp_def.webp',
  dir_ct_atk: 'assets/art/directives/dir_ct_atk.webp',
  dir_ct_def: 'assets/art/directives/dir_ct_def.webp',
  dir_pb_atk: 'assets/art/directives/dir_pb_atk.webp',
  dir_pb_def: 'assets/art/directives/dir_pb_def.webp',
  dir_bl_atk: 'assets/art/directives/dir_bl_atk.webp',
  dir_bl_def: 'assets/art/directives/dir_bl_def.webp',
  dir_fu_3back_blitz: 'assets/art/directives/dir_fu_3back_blitz.webp',
  dir_fu_4back_control: 'assets/art/directives/dir_fu_4back_control.webp',
  dir_fu_5back_fortress: 'assets/art/directives/dir_fu_5back_fortress.webp',
  dir_fu_setpiece_clutch: 'assets/art/directives/dir_fu_setpiece_clutch.webp',
  poster_merina_debut: 'assets/art/poster_merina_debut.webp',
  tex_astrolabe_enamel: 'assets/art/tex_astrolabe_enamel.webp',
  bg_astrolabe_movement: 'assets/art/bg_astrolabe_movement.webp',
  gear_watch_brass: 'assets/art/gear_watch_brass.webp',
  gear_watch_steel: 'assets/art/gear_watch_steel.webp',
  office_room_overview: 'assets/art/office_room_overview.webp',
  office_fax_machine: 'assets/art/office_fax_machine.webp',
  office_vhs_tape: 'assets/art/office_vhs_tape.webp',
  office_broker_phone: 'assets/art/office_broker_phone.webp',
  news_bw_match_01: 'assets/art/news/news_bw_match_01.webp',
  news_bw_match_02: 'assets/art/news/news_bw_match_02.webp',
  news_bw_match_03: 'assets/art/news/news_bw_match_03.webp',
  news_bw_match_04: 'assets/art/news/news_bw_match_04.webp',
  news_bw_growth_01: 'assets/art/news/news_bw_growth_01.webp',
  news_bw_growth_02: 'assets/art/news/news_bw_growth_02.webp',
  news_bw_poach_01: 'assets/art/news/news_bw_poach_01.webp',
  news_bw_poach_02: 'assets/art/news/news_bw_poach_02.webp',
  news_bw_world_01: 'assets/art/news/news_bw_world_01.webp',
  news_bw_world_02: 'assets/art/news/news_bw_world_02.webp',
  news_bw_rivalry_01: 'assets/art/news/news_bw_rivalry_01.webp',
  news_bw_rivalry_02: 'assets/art/news/news_bw_rivalry_02.webp',
  news_bw_alumni_01: 'assets/art/news/news_bw_alumni_01.webp',
  news_bw_scout_01: 'assets/art/news/news_bw_scout_01.webp',
  news_bg_01: 'assets/art/news/news_bg_01.webp',
  news_bg_02: 'assets/art/news/news_bg_02.webp',
  news_bg_03: 'assets/art/news/news_bg_03.webp',
  news_bg_04: 'assets/art/news/news_bg_04.webp',
  news_bg_05: 'assets/art/news/news_bg_05.webp',
  news_bg_06: 'assets/art/news/news_bg_06.webp',
  news_bg_07: 'assets/art/news/news_bg_07.webp',
  news_bg_08: 'assets/art/news/news_bg_08.webp',
  news_bg_09: 'assets/art/news/news_bg_09.webp',
  news_bg_10: 'assets/art/news/news_bg_10.webp',
  news_mid_01: 'assets/art/news/news_mid_01.webp',
  news_mid_02: 'assets/art/news/news_mid_02.webp',
  news_mid_03: 'assets/art/news/news_mid_03.webp',
  news_mid_04: 'assets/art/news/news_mid_04.webp',
  news_mid_05: 'assets/art/news/news_mid_05.webp',
  news_mid_06: 'assets/art/news/news_mid_06.webp',
  news_mid_07: 'assets/art/news/news_mid_07.webp',
  news_mid_08: 'assets/art/news/news_mid_08.webp',
  news_mid_09: 'assets/art/news/news_mid_09.webp',
  news_mid_10: 'assets/art/news/news_mid_10.webp',
  news_fg_01: 'assets/art/news/news_fg_01.webp',
  news_fg_02: 'assets/art/news/news_fg_02.webp',
  news_fg_03: 'assets/art/news/news_fg_03.webp',
  news_fg_04: 'assets/art/news/news_fg_04.webp',
  news_fg_05: 'assets/art/news/news_fg_05.webp',
  news_fg_06: 'assets/art/news/news_fg_06.webp',
  news_fg_07: 'assets/art/news/news_fg_07.webp',
  news_fg_08: 'assets/art/news/news_fg_08.webp',
  news_fg_09: 'assets/art/news/news_fg_09.webp',
  news_fg_10: 'assets/art/news/news_fg_10.webp',
  bg_scout_locker_grassroots: 'assets/art/scout/bg_scout_locker_grassroots.webp',
  bg_scout_locker_pro: 'assets/art/scout/bg_scout_locker_pro.webp',
  bg_scout_locker_elite: 'assets/art/scout/bg_scout_locker_elite.webp',
  bg_scout_slate_board: 'assets/art/scout/bg_scout_slate_board.webp',
  scout_flap_kraft: 'assets/art/scout/scout_flap_kraft.webp',
  scout_dossier_paper: 'assets/art/scout/scout_dossier_paper.webp',
  scout_magnet_user_red: 'assets/art/scout/scout_magnet_user_red.webp',
  scout_magnet_opp_blue: 'assets/art/scout/scout_magnet_opp_blue.webp',
  scout_magnet_opp_gold: 'assets/art/scout/scout_magnet_opp_gold.webp',
  scout_magnet_opp_smoke: 'assets/art/scout/scout_magnet_opp_smoke.webp',
  // Tactical Bookshelf Batch 1 (22)
  bg_study_desk: 'assets/art/study/bg_study_desk.webp',
  study_shelf_rail: 'assets/art/study/study_shelf_rail.webp',
  study_manuscript_bg: 'assets/art/study/study_manuscript_bg.webp',
  study_notebook_paper: 'assets/art/study/study_notebook_paper.webp',
  book_spine_tiki_taka: 'assets/art/study/book_spine_tiki_taka.webp',
  book_spine_gegenpress: 'assets/art/study/book_spine_gegenpress.webp',
  book_spine_wing_play: 'assets/art/study/book_spine_wing_play.webp',
  book_spine_counter: 'assets/art/study/book_spine_counter.webp',
  book_spine_park_bus: 'assets/art/study/book_spine_park_bus.webp',
  book_spine_balanced: 'assets/art/study/book_spine_balanced.webp',
  book_spine_4back: 'assets/art/study/book_spine_4back.webp',
  book_spine_3back: 'assets/art/study/book_spine_3back.webp',
  book_spine_5back: 'assets/art/study/book_spine_5back.webp',
  book_spine_gold_overlay: 'assets/art/study/book_spine_gold_overlay.webp',
  stamp_completed_100: 'assets/art/study/stamp_completed_100.webp',
  stamp_fusion_wax: 'assets/art/study/stamp_fusion_wax.webp',
  seal_rank_lv0: 'assets/art/study/seal_rank_lv0.webp',
  seal_rank_lv1_2: 'assets/art/study/seal_rank_lv1_2.webp',
  seal_rank_lv3_5: 'assets/art/study/seal_rank_lv3_5.webp',
  seal_rank_lv6_8: 'assets/art/study/seal_rank_lv6_8.webp',
  seal_rank_lv9: 'assets/art/study/seal_rank_lv9.webp',
  study_redpen_star: 'assets/art/study/study_redpen_star.webp',
  // Batch 2+4: 59 Active Skill Stickers
  sk_sk_tt_1: 'assets/art/skills/sk_sk_tt_1.webp',
  sk_sk_tt_2: 'assets/art/skills/sk_sk_tt_2.webp',
  sk_sk_tt_3: 'assets/art/skills/sk_sk_tt_3.webp',
  sk_sk_tt_4: 'assets/art/skills/sk_sk_tt_4.webp',
  sk_sk_tt_5: 'assets/art/skills/sk_sk_tt_5.webp',
  sk_sk_tt_6: 'assets/art/skills/sk_sk_tt_6.webp',
  sk_sk_gp_1: 'assets/art/skills/sk_sk_gp_1.webp',
  sk_sk_gp_2: 'assets/art/skills/sk_sk_gp_2.webp',
  sk_sk_gp_3: 'assets/art/skills/sk_sk_gp_3.webp',
  sk_sk_gp_4: 'assets/art/skills/sk_sk_gp_4.webp',
  sk_sk_gp_5: 'assets/art/skills/sk_sk_gp_5.webp',
  sk_sk_gp_6: 'assets/art/skills/sk_sk_gp_6.webp',
  sk_sk_wp_1: 'assets/art/skills/sk_sk_wp_1.webp',
  sk_sk_wp_2: 'assets/art/skills/sk_sk_wp_2.webp',
  sk_sk_wp_3: 'assets/art/skills/sk_sk_wp_3.webp',
  sk_sk_wp_4: 'assets/art/skills/sk_sk_wp_4.webp',
  sk_sk_wp_5: 'assets/art/skills/sk_sk_wp_5.webp',
  sk_sk_wp_6: 'assets/art/skills/sk_sk_wp_6.webp',
  sk_sk_ct_1: 'assets/art/skills/sk_sk_ct_1.webp',
  sk_sk_ct_2: 'assets/art/skills/sk_sk_ct_2.webp',
  sk_sk_ct_3: 'assets/art/skills/sk_sk_ct_3.webp',
  sk_sk_ct_4: 'assets/art/skills/sk_sk_ct_4.webp',
  sk_sk_ct_5: 'assets/art/skills/sk_sk_ct_5.webp',
  sk_sk_ct_6: 'assets/art/skills/sk_sk_ct_6.webp',
  sk_sk_pb_1: 'assets/art/skills/sk_sk_pb_1.webp',
  sk_sk_pb_2: 'assets/art/skills/sk_sk_pb_2.webp',
  sk_sk_pb_3: 'assets/art/skills/sk_sk_pb_3.webp',
  sk_sk_pb_4: 'assets/art/skills/sk_sk_pb_4.webp',
  sk_sk_pb_5: 'assets/art/skills/sk_sk_pb_5.webp',
  sk_sk_pb_6: 'assets/art/skills/sk_sk_pb_6.webp',
  sk_sk_bl_1: 'assets/art/skills/sk_sk_bl_1.webp',
  sk_sk_bl_2: 'assets/art/skills/sk_sk_bl_2.webp',
  sk_sk_bl_3: 'assets/art/skills/sk_sk_bl_3.webp',
  sk_sk_bl_4: 'assets/art/skills/sk_sk_bl_4.webp',
  sk_sk_bl_5: 'assets/art/skills/sk_sk_bl_5.webp',
  sk_sk_bl_6: 'assets/art/skills/sk_sk_bl_6.webp',
  sk_sk_m_tt: 'assets/art/skills/sk_sk_m_tt.webp',
  sk_sk_m_gp: 'assets/art/skills/sk_sk_m_gp.webp',
  sk_sk_m_wp: 'assets/art/skills/sk_sk_m_wp.webp',
  sk_sk_m_ct: 'assets/art/skills/sk_sk_m_ct.webp',
  sk_sk_m_pb: 'assets/art/skills/sk_sk_m_pb.webp',
  sk_sk_m_bl: 'assets/art/skills/sk_sk_m_bl.webp',
  sk_sk_ult_core: 'assets/art/skills/sk_sk_ult_core.webp',
  sk_sk_f_433: 'assets/art/skills/sk_sk_f_433.webp',
  sk_sk_f_4231: 'assets/art/skills/sk_sk_f_4231.webp',
  sk_sk_f_442: 'assets/art/skills/sk_sk_f_442.webp',
  sk_sk_f_41212: 'assets/art/skills/sk_sk_f_41212.webp',
  sk_sk_f_4411: 'assets/art/skills/sk_sk_f_4411.webp',
  sk_sk_f_4141: 'assets/art/skills/sk_sk_f_4141.webp',
  sk_sk_f_4222: 'assets/art/skills/sk_sk_f_4222.webp',
  sk_sk_f_4321: 'assets/art/skills/sk_sk_f_4321.webp',
  sk_sk_f_352: 'assets/art/skills/sk_sk_f_352.webp',
  sk_sk_f_343: 'assets/art/skills/sk_sk_f_343.webp',
  sk_sk_f_3421: 'assets/art/skills/sk_sk_f_3421.webp',
  sk_sk_f_3412: 'assets/art/skills/sk_sk_f_3412.webp',
  sk_sk_f_541: 'assets/art/skills/sk_sk_f_541.webp',
  sk_sk_f_532: 'assets/art/skills/sk_sk_f_532.webp',
  sk_sk_f_523: 'assets/art/skills/sk_sk_f_523.webp',
  sk_sk_f_5212: 'assets/art/skills/sk_sk_f_5212.webp',
  // Batch 3+4: 122 Directive Card Illustrations
  dir_tt_a_atk_1: 'assets/art/directives/dir_tt_a_atk_1.webp',
  dir_tt_a_atk_2: 'assets/art/directives/dir_tt_a_atk_2.webp',
  dir_tt_a_def_1: 'assets/art/directives/dir_tt_a_def_1.webp',
  dir_tt_a_def_2: 'assets/art/directives/dir_tt_a_def_2.webp',
  dir_tt_m_atk_1: 'assets/art/directives/dir_tt_m_atk_1.webp',
  dir_tt_m_atk_2: 'assets/art/directives/dir_tt_m_atk_2.webp',
  dir_tt_m_def_1: 'assets/art/directives/dir_tt_m_def_1.webp',
  dir_tt_m_def_2: 'assets/art/directives/dir_tt_m_def_2.webp',
  dir_tt_d_atk_1: 'assets/art/directives/dir_tt_d_atk_1.webp',
  dir_tt_d_atk_2: 'assets/art/directives/dir_tt_d_atk_2.webp',
  dir_tt_d_def_1: 'assets/art/directives/dir_tt_d_def_1.webp',
  dir_tt_d_def_2: 'assets/art/directives/dir_tt_d_def_2.webp',
  dir_gp_a_atk_1: 'assets/art/directives/dir_gp_a_atk_1.webp',
  dir_gp_a_atk_2: 'assets/art/directives/dir_gp_a_atk_2.webp',
  dir_gp_a_def_1: 'assets/art/directives/dir_gp_a_def_1.webp',
  dir_gp_a_def_2: 'assets/art/directives/dir_gp_a_def_2.webp',
  dir_gp_m_atk_1: 'assets/art/directives/dir_gp_m_atk_1.webp',
  dir_gp_m_atk_2: 'assets/art/directives/dir_gp_m_atk_2.webp',
  dir_gp_m_def_1: 'assets/art/directives/dir_gp_m_def_1.webp',
  dir_gp_m_def_2: 'assets/art/directives/dir_gp_m_def_2.webp',
  dir_gp_d_atk_1: 'assets/art/directives/dir_gp_d_atk_1.webp',
  dir_gp_d_atk_2: 'assets/art/directives/dir_gp_d_atk_2.webp',
  dir_gp_d_def_1: 'assets/art/directives/dir_gp_d_def_1.webp',
  dir_gp_d_def_2: 'assets/art/directives/dir_gp_d_def_2.webp',
  dir_wp_a_atk_1: 'assets/art/directives/dir_wp_a_atk_1.webp',
  dir_wp_a_atk_2: 'assets/art/directives/dir_wp_a_atk_2.webp',
  dir_wp_a_def_1: 'assets/art/directives/dir_wp_a_def_1.webp',
  dir_wp_a_def_2: 'assets/art/directives/dir_wp_a_def_2.webp',
  dir_wp_m_atk_1: 'assets/art/directives/dir_wp_m_atk_1.webp',
  dir_wp_m_atk_2: 'assets/art/directives/dir_wp_m_atk_2.webp',
  dir_wp_m_def_1: 'assets/art/directives/dir_wp_m_def_1.webp',
  dir_wp_m_def_2: 'assets/art/directives/dir_wp_m_def_2.webp',
  dir_wp_d_atk_1: 'assets/art/directives/dir_wp_d_atk_1.webp',
  dir_wp_d_atk_2: 'assets/art/directives/dir_wp_d_atk_2.webp',
  dir_wp_d_def_1: 'assets/art/directives/dir_wp_d_def_1.webp',
  dir_wp_d_def_2: 'assets/art/directives/dir_wp_d_def_2.webp',
  dir_ct_a_atk_1: 'assets/art/directives/dir_ct_a_atk_1.webp',
  dir_ct_a_atk_2: 'assets/art/directives/dir_ct_a_atk_2.webp',
  dir_ct_a_def_1: 'assets/art/directives/dir_ct_a_def_1.webp',
  dir_ct_a_def_2: 'assets/art/directives/dir_ct_a_def_2.webp',
  dir_ct_m_atk_1: 'assets/art/directives/dir_ct_m_atk_1.webp',
  dir_ct_m_atk_2: 'assets/art/directives/dir_ct_m_atk_2.webp',
  dir_ct_m_def_1: 'assets/art/directives/dir_ct_m_def_1.webp',
  dir_ct_m_def_2: 'assets/art/directives/dir_ct_m_def_2.webp',
  dir_ct_d_atk_1: 'assets/art/directives/dir_ct_d_atk_1.webp',
  dir_ct_d_atk_2: 'assets/art/directives/dir_ct_d_atk_2.webp',
  dir_ct_d_def_1: 'assets/art/directives/dir_ct_d_def_1.webp',
  dir_ct_d_def_2: 'assets/art/directives/dir_ct_d_def_2.webp',
  dir_pb_a_atk_1: 'assets/art/directives/dir_pb_a_atk_1.webp',
  dir_pb_a_atk_2: 'assets/art/directives/dir_pb_a_atk_2.webp',
  dir_pb_a_def_1: 'assets/art/directives/dir_pb_a_def_1.webp',
  dir_pb_a_def_2: 'assets/art/directives/dir_pb_a_def_2.webp',
  dir_pb_m_atk_1: 'assets/art/directives/dir_pb_m_atk_1.webp',
  dir_pb_m_atk_2: 'assets/art/directives/dir_pb_m_atk_2.webp',
  dir_pb_m_def_1: 'assets/art/directives/dir_pb_m_def_1.webp',
  dir_pb_m_def_2: 'assets/art/directives/dir_pb_m_def_2.webp',
  dir_pb_d_atk_1: 'assets/art/directives/dir_pb_d_atk_1.webp',
  dir_pb_d_atk_2: 'assets/art/directives/dir_pb_d_atk_2.webp',
  dir_pb_d_def_1: 'assets/art/directives/dir_pb_d_def_1.webp',
  dir_pb_d_def_2: 'assets/art/directives/dir_pb_d_def_2.webp',
  dir_bl_a_atk_1: 'assets/art/directives/dir_bl_a_atk_1.webp',
  dir_bl_a_atk_2: 'assets/art/directives/dir_bl_a_atk_2.webp',
  dir_bl_a_def_1: 'assets/art/directives/dir_bl_a_def_1.webp',
  dir_bl_a_def_2: 'assets/art/directives/dir_bl_a_def_2.webp',
  dir_bl_m_atk_1: 'assets/art/directives/dir_bl_m_atk_1.webp',
  dir_bl_m_atk_2: 'assets/art/directives/dir_bl_m_atk_2.webp',
  dir_bl_m_def_1: 'assets/art/directives/dir_bl_m_def_1.webp',
  dir_bl_m_def_2: 'assets/art/directives/dir_bl_m_def_2.webp',
  dir_bl_d_atk_1: 'assets/art/directives/dir_bl_d_atk_1.webp',
  dir_bl_d_atk_2: 'assets/art/directives/dir_bl_d_atk_2.webp',
  dir_bl_d_def_1: 'assets/art/directives/dir_bl_d_def_1.webp',
  dir_bl_d_def_2: 'assets/art/directives/dir_bl_d_def_2.webp',
  dir_fu_4_tt: 'assets/art/directives/dir_fu_4_tt.webp',
  dir_fu_4_gp: 'assets/art/directives/dir_fu_4_gp.webp',
  dir_fu_4_wp: 'assets/art/directives/dir_fu_4_wp.webp',
  dir_fu_4_ct: 'assets/art/directives/dir_fu_4_ct.webp',
  dir_fu_4_pb: 'assets/art/directives/dir_fu_4_pb.webp',
  dir_fu_4_bl: 'assets/art/directives/dir_fu_4_bl.webp',
  dir_fu_3_tt: 'assets/art/directives/dir_fu_3_tt.webp',
  dir_fu_3_gp: 'assets/art/directives/dir_fu_3_gp.webp',
  dir_fu_3_wp: 'assets/art/directives/dir_fu_3_wp.webp',
  dir_fu_3_ct: 'assets/art/directives/dir_fu_3_ct.webp',
  dir_fu_3_pb: 'assets/art/directives/dir_fu_3_pb.webp',
  dir_fu_3_bl: 'assets/art/directives/dir_fu_3_bl.webp',
  dir_fu_5_tt: 'assets/art/directives/dir_fu_5_tt.webp',
  dir_fu_5_gp: 'assets/art/directives/dir_fu_5_gp.webp',
  dir_fu_5_wp: 'assets/art/directives/dir_fu_5_wp.webp',
  dir_fu_5_ct: 'assets/art/directives/dir_fu_5_ct.webp',
  dir_fu_5_pb: 'assets/art/directives/dir_fu_5_pb.webp',
  dir_fu_5_bl: 'assets/art/directives/dir_fu_5_bl.webp',
  dir_fm_433_atk: 'assets/art/directives/dir_fm_433_atk.webp',
  dir_fm_433_def: 'assets/art/directives/dir_fm_433_def.webp',
  dir_fm_4231_atk: 'assets/art/directives/dir_fm_4231_atk.webp',
  dir_fm_4231_def: 'assets/art/directives/dir_fm_4231_def.webp',
  dir_fm_442_atk: 'assets/art/directives/dir_fm_442_atk.webp',
  dir_fm_442_def: 'assets/art/directives/dir_fm_442_def.webp',
  dir_fm_41212_atk: 'assets/art/directives/dir_fm_41212_atk.webp',
  dir_fm_41212_def: 'assets/art/directives/dir_fm_41212_def.webp',
  dir_fm_4411_atk: 'assets/art/directives/dir_fm_4411_atk.webp',
  dir_fm_4411_def: 'assets/art/directives/dir_fm_4411_def.webp',
  dir_fm_4141_atk: 'assets/art/directives/dir_fm_4141_atk.webp',
  dir_fm_4141_def: 'assets/art/directives/dir_fm_4141_def.webp',
  dir_fm_4222_atk: 'assets/art/directives/dir_fm_4222_atk.webp',
  dir_fm_4222_def: 'assets/art/directives/dir_fm_4222_def.webp',
  dir_fm_4321_atk: 'assets/art/directives/dir_fm_4321_atk.webp',
  dir_fm_4321_def: 'assets/art/directives/dir_fm_4321_def.webp',
  dir_fm_352_atk: 'assets/art/directives/dir_fm_352_atk.webp',
  dir_fm_352_def: 'assets/art/directives/dir_fm_352_def.webp',
  dir_fm_343_atk: 'assets/art/directives/dir_fm_343_atk.webp',
  dir_fm_343_def: 'assets/art/directives/dir_fm_343_def.webp',
  dir_fm_3421_atk: 'assets/art/directives/dir_fm_3421_atk.webp',
  dir_fm_3421_def: 'assets/art/directives/dir_fm_3421_def.webp',
  dir_fm_3412_atk: 'assets/art/directives/dir_fm_3412_atk.webp',
  dir_fm_3412_def: 'assets/art/directives/dir_fm_3412_def.webp',
  dir_fm_541_atk: 'assets/art/directives/dir_fm_541_atk.webp',
  dir_fm_541_def: 'assets/art/directives/dir_fm_541_def.webp',
  dir_fm_532_atk: 'assets/art/directives/dir_fm_532_atk.webp',
  dir_fm_532_def: 'assets/art/directives/dir_fm_532_def.webp',
  dir_fm_523_atk: 'assets/art/directives/dir_fm_523_atk.webp',
  dir_fm_523_def: 'assets/art/directives/dir_fm_523_def.webp',
  dir_fm_5212_atk: 'assets/art/directives/dir_fm_5212_atk.webp',
  dir_fm_5212_def: 'assets/art/directives/dir_fm_5212_def.webp',
  // Step 4: Trait Frames & Icons (40 transparent PNGs)
  trait_frame_silver: 'assets/art/traits/frame_silver.png',
  trait_frame_gold: 'assets/art/traits/frame_gold.png',
  trait_frame_hidden: 'assets/art/traits/frame_hidden.png',
  trait_icon_fox_in_box: 'assets/art/traits/icon_fox_in_box.png',
  trait_icon_long_shot: 'assets/art/traits/icon_long_shot.png',
  trait_icon_precision_header: 'assets/art/traits/icon_precision_header.png',
  trait_icon_dead_ball: 'assets/art/traits/icon_dead_ball.png',
  trait_icon_metronome: 'assets/art/traits/icon_metronome.png',
  trait_icon_killer_pass: 'assets/art/traits/icon_killer_pass.png',
  trait_icon_whipped_cross: 'assets/art/traits/icon_whipped_cross.png',
  trait_icon_long_ball: 'assets/art/traits/icon_long_ball.png',
  trait_icon_speed_dribbler: 'assets/art/traits/icon_speed_dribbler.png',
  trait_icon_press_proven: 'assets/art/traits/icon_press_proven.png',
  trait_icon_first_touch: 'assets/art/traits/icon_first_touch.png',
  trait_icon_shadow_striker: 'assets/art/traits/icon_shadow_striker.png',
  trait_icon_slide_tackle: 'assets/art/traits/icon_slide_tackle.png',
  trait_icon_press_hound: 'assets/art/traits/icon_press_hound.png',
  trait_icon_interceptor: 'assets/art/traits/icon_interceptor.png',
  trait_icon_aerial_fortress: 'assets/art/traits/icon_aerial_fortress.png',
  trait_icon_relentless: 'assets/art/traits/icon_relentless.png',
  trait_icon_enforcer: 'assets/art/traits/icon_enforcer.png',
  trait_icon_bruiser: 'assets/art/traits/icon_bruiser.png',
  trait_icon_quick_step: 'assets/art/traits/icon_quick_step.png',
  trait_icon_shot_stopper: 'assets/art/traits/icon_shot_stopper.png',
  trait_icon_sweeper_gk: 'assets/art/traits/icon_sweeper_gk.png',
  trait_icon_cross_claimer: 'assets/art/traits/icon_cross_claimer.png',
  trait_icon_gk_launch: 'assets/art/traits/icon_gk_launch.png',
  trait_icon_pitch_leader: 'assets/art/traits/icon_pitch_leader.png',
  trait_icon_comeback_king: 'assets/art/traits/icon_comeback_king.png',
  trait_icon_super_sub: 'assets/art/traits/icon_super_sub.png',
  trait_icon_iron_lungs: 'assets/art/traits/icon_iron_lungs.png',
  trait_icon_big_game: 'assets/art/traits/icon_big_game.png',
  trait_icon_fast_starter: 'assets/art/traits/icon_fast_starter.png',
  trait_icon_screamer_hunter: 'assets/art/traits/icon_screamer_hunter.png',
  trait_icon_brick_wall_gk: 'assets/art/traits/icon_brick_wall_gk.png',
  trait_icon_aerial_titan: 'assets/art/traits/icon_aerial_titan.png',
  trait_icon_box_sweeper: 'assets/art/traits/icon_box_sweeper.png',
  trait_icon_pass_machine: 'assets/art/traits/icon_pass_machine.png',
  trait_icon_iron_warrior: 'assets/art/traits/icon_iron_warrior.png',
  trait_icon_assist_maestro: 'assets/art/traits/icon_assist_maestro.png',
};

export type TraitBadgeTier = 'gold' | 'silver' | 'hidden';

export function getTraitFrameAssetId(tier: TraitBadgeTier): ArtAssetId {
  if (tier === 'gold') return 'trait_frame_gold';
  if (tier === 'hidden') return 'trait_frame_hidden';
  return 'trait_frame_silver';
}

export function getTraitIconAssetId(traitId: string): ArtAssetId | null {
  const slug = TRAIT_ICON_KEY_MAP[traitId];
  if (!slug) return null;
  const key = `trait_icon_${slug}` as ArtAssetId;
  return key in ART_MANIFEST ? key : null;
}

/** 在 Canvas 上绘制合成后的金标+ / 银标 / 隐藏特质徽章（自动加载并带降级底圆） */
export function drawTraitBadge(
  ctx: CanvasRenderingContext2D,
  traitId: string,
  tier: TraitBadgeTier,
  cx: number,
  cy: number,
  size: number
): boolean {
  const resolvedTier: TraitBadgeTier = tier !== 'gold' && HIDDEN_TRAIT_IDS.includes(traitId) ? 'hidden' : tier;
  const frameImg = AssetLoader.get(getTraitFrameAssetId(resolvedTier));
  const iconId = getTraitIconAssetId(traitId);
  const iconImg = iconId ? AssetLoader.get(iconId) : null;
  const half = size / 2;
  if (frameImg) {
    ctx.drawImage(frameImg, cx - half, cy - half, size, size);
    if (iconImg) {
      const iconSize = size * 0.54;
      ctx.drawImage(iconImg, cx - iconSize / 2, cy - iconSize / 2 + size * 0.01, iconSize, iconSize);
    }
    return true;
  }
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, half * 0.86, 0, Math.PI * 2);
  ctx.fillStyle = resolvedTier === 'gold' ? '#B47B1B' : resolvedTier === 'hidden' ? '#991B1B' : '#475569';
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, size * 0.06);
  ctx.strokeStyle = resolvedTier === 'gold' ? '#FDE68A' : resolvedTier === 'hidden' ? '#FCA5A5' : '#E2E8F0';
  ctx.stroke();
  ctx.restore();
  return false;
}

/** 根据球场/俱乐部等级 (1=顶级豪门 .. 7=社区草根) 返回对应的三档更衣室底图 ID */
export function getScoutLockerRoomAssetId(tier?: number): ArtAssetId {
  const t = tier ?? 7;
  if (t <= 2) return 'bg_scout_locker_elite';
  if (t <= 5) return 'bg_scout_locker_pro';
  return 'bg_scout_locker_grassroots';
}

/**
 * 根据联赛层级 (1=超级联赛 .. 7=社区业余联赛) 返回对应的专属冠军奖杯资源 ID
 */
export function getLeagueTierTrophyAssetId(tier?: number): ArtAssetId {
  switch (tier) {
    case 1: return 'trophy_league_t1_super';
    case 2: return 'trophy_league_t2_championship';
    case 3: return 'trophy_league_t3_tier3';
    case 4: return 'trophy_league_t4_tier4';
    case 5: return 'trophy_league_t5_tier5';
    case 6: return 'trophy_league_t6_district';
    case 7:
    default:
      return 'trophy_league_t7_amateur';
  }
}

/**
 * 根据联赛层级 (1=超级联赛 .. 7=社区业余联赛) 返回对应的门户主场外立面资源 ID（透明天空 PNG）
 */
export function getPortalStadiumAssetId(tier?: number): ArtAssetId {
  switch (tier) {
    case 1: return 'bg_portal_stadium_t1';
    case 2: return 'bg_portal_stadium_t2';
    case 3: return 'bg_portal_stadium_t3';
    case 4: return 'bg_portal_stadium_t4';
    case 5: return 'bg_portal_stadium_t5';
    case 6: return 'bg_portal_stadium_t6';
    case 7:
    default:
      return 'bg_portal_stadium_t7';
  }
}

/**
 * 根据联赛层级 (1=超级联赛 .. 7=社区业余联赛) 返回对应的比赛日正俯视球场内部资源 ID
 */
export function getStadiumBowlAssetId(tier?: number): ArtAssetId {
  switch (tier) {
    case 1: return 'stadium_bowl_t1';
    case 2: return 'stadium_bowl_t2';
    case 3: return 'stadium_bowl_t3';
    case 4: return 'stadium_bowl_t4';
    case 5: return 'stadium_bowl_t5';
    case 6: return 'stadium_bowl_t6';
    case 7:
    default:
      return 'stadium_bowl_t7';
  }
}

/** 根据 V6 圣物 ID 返回对应独立图标资源 ID */
export function getRelicAssetId(relicId: string): ArtAssetId | null {
  const key = `relic_${relicId}` as ArtAssetId;
  return key in ART_MANIFEST ? key : null;
}

/** 根据赛季词条系别返回对应独立图标资源 ID */
export function getPerkAssetId(category?: string): ArtAssetId {
  if (category === 'attack') return 'perk_attack';
  if (category === 'defense') return 'perk_defense';
  return 'perk_control';
}

const NEWS_BG_LAYERS: ArtAssetId[] = [
  'news_bg_01', 'news_bg_02', 'news_bg_03', 'news_bg_04', 'news_bg_05',
  'news_bg_06', 'news_bg_07', 'news_bg_08', 'news_bg_09', 'news_bg_10',
];
const NEWS_MID_LAYERS: ArtAssetId[] = [
  'news_mid_01', 'news_mid_02', 'news_mid_03', 'news_mid_04', 'news_mid_05',
  'news_mid_06', 'news_mid_07', 'news_mid_08', 'news_mid_09', 'news_mid_10',
];
const NEWS_FG_LAYERS: ArtAssetId[] = [
  'news_fg_01', 'news_fg_02', 'news_fg_03', 'news_fg_04', 'news_fg_05',
  'news_fg_06', 'news_fg_07', 'news_fg_08', 'news_fg_09', 'news_fg_10',
];

/** 根据新闻类别与随机种子映射三层通用黑白球场新闻配图（10×10×10 = 1,000 种不重复组合） */
export function getNewsPhotoLayers(category?: string, seed = 0): { bg: ArtAssetId; mid: ArtAssetId; fg: ArtAssetId } {
  const catHash = category
    ? Array.from(category).reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7)
    : 13;
  const s = Math.abs(Math.floor(seed));
  const h1 = ((s * 2654435761) ^ (catHash * 40503)) >>> 0;
  const h2 = ((s * 2246822519) ^ (catHash * 1597334677)) >>> 0;
  const h3 = ((s * 3266489917) ^ (catHash * 668265263)) >>> 0;
  return {
    bg: NEWS_BG_LAYERS[h1 % NEWS_BG_LAYERS.length],
    mid: NEWS_MID_LAYERS[h2 % NEWS_MID_LAYERS.length],
    fg: NEWS_FG_LAYERS[h3 % NEWS_FG_LAYERS.length],
  };
}

/** 根据新闻类别与随机种子映射黑白球场新闻配图（兼容旧调用） */
export function getNewsPhotoAssetId(category?: string, seed = 0): ArtAssetId {
  return getNewsPhotoLayers(category, seed).bg;
}

/** 根据绝技 ID / 流派 / 倾向映射至专属贴纸或 16 个动作母题图标之一 */
export function getSkillAssetId(skillId: string, style?: string, tendency?: string): ArtAssetId {
  const id = skillId.toLowerCase();
  const exactKey = `sk_${id}` as ArtAssetId;
  if (exactKey in ART_MANIFEST) return exactKey;
  if (id.includes('ult') || id === 'sk_f_433' || id === 'sk_f_4222') return 'skill_total_football_ult';
  if (id === 'sk_tt_1' || id === 'sk_f_3412' || id === 'sk_f_41212') return 'skill_scalpel_pass';
  if (id === 'sk_tt_3' || id === 'sk_m_tt' || id === 'sk_bl_3') return 'skill_tiki_flow';
  if (id === 'sk_tt_2' || id === 'sk_pb_2') return 'skill_dribble_foul';
  if (id === 'sk_gp_1' || id === 'sk_gp_2' || id === 'sk_f_343' || id === 'sk_m_gp') return 'skill_gegenpress_swarm';
  if (id === 'sk_gp_3' || id === 'sk_ct_3' || id === 'sk_m_ct') return 'skill_blitz_counter';
  if (id === 'sk_ct_1' || id === 'sk_f_4231') return 'skill_solo_finish';
  if (id === 'sk_bl_1' || id === 'sk_f_442' || id === 'sk_f_4411' || id === 'sk_f_4321') return 'skill_power_volley';
  if (id === 'sk_wp_1' || id === 'sk_pb_1' || id === 'sk_f_352') return 'skill_aerial_header';
  if (id === 'sk_wp_2' || id === 'sk_wp_3' || id === 'sk_wp_5' || id === 'sk_f_3421' || id === 'sk_m_wp') return 'skill_wing_switch';
  if (id === 'sk_tt_5' || id === 'sk_ct_6' || id === 'sk_f_523') return 'skill_long_ball';
  if (id === 'sk_pb_5' || id === 'sk_f_532' || id === 'sk_tt_6') return 'skill_gk_save';
  if (id === 'sk_ct_5' || id === 'sk_f_5212') return 'skill_gk_launch';
  if (id === 'sk_wp_4' || id === 'sk_wp_6' || id === 'sk_pb_4' || id === 'sk_pb_6' || id === 'sk_ct_2' || id === 'sk_gp_6') return 'skill_slide_tackle';
  if (id === 'sk_f_541' || id === 'sk_f_4141' || id === 'sk_gp_5' || id === 'sk_m_pb' || id === 'sk_bl_6') return 'skill_iron_fortress';
  if (id === 'sk_bl_2' || id === 'sk_bl_4' || id === 'sk_bl_5' || id === 'sk_pb_3' || id === 'sk_m_bl') return 'skill_captain_roar';
  const isDef = tendency === 'DEF';
  switch (style) {
    case 'tiki_taka': return isDef ? 'skill_tiki_flow' : 'skill_scalpel_pass';
    case 'gegenpress': return isDef ? 'skill_slide_tackle' : 'skill_gegenpress_swarm';
    case 'wing_play': return isDef ? 'skill_slide_tackle' : 'skill_wing_switch';
    case 'counter': return isDef ? 'skill_gk_launch' : 'skill_blitz_counter';
    case 'park_bus': return isDef ? 'skill_iron_fortress' : 'skill_aerial_header';
    default: return isDef ? 'skill_captain_roar' : 'skill_power_volley';
  }
}

/** 根据临场指令卡 ID 或流派/体系/倾向映射至专属插画或 16 张漫画卡面插画之一 */
export function getDirectiveAssetId(opts: {
  id?: string;
  source?: string;
  style?: string;
  system?: string;
  tendency?: string;
  zone?: string;
}): ArtAssetId {
  if (opts.id) {
    const exactKey = `dir_${opts.id.toLowerCase()}` as ArtAssetId;
    if (exactKey in ART_MANIFEST) return exactKey;
  }
  if (opts.zone === 'clutch' || opts.zone === 'set_piece') return 'dir_fu_setpiece_clutch';
  if (opts.source === 'fusion' || opts.source === 'system') {
    if (opts.system === '3-back') return 'dir_fu_3back_blitz';
    if (opts.system === '5-back') return 'dir_fu_5back_fortress';
    if (opts.system === '4-back') return 'dir_fu_4back_control';
  }
  const isDef = opts.tendency === 'DEF';
  switch (opts.style) {
    case 'tiki_taka': return isDef ? 'dir_tt_def' : 'dir_tt_atk';
    case 'gegenpress': return isDef ? 'dir_gp_def' : 'dir_gp_atk';
    case 'wing_play': return isDef ? 'dir_wp_def' : 'dir_wp_atk';
    case 'counter': return isDef ? 'dir_ct_def' : 'dir_ct_atk';
    case 'park_bus': return isDef ? 'dir_pb_def' : 'dir_pb_atk';
    default: return isDef ? 'dir_bl_def' : 'dir_bl_atk';
  }
}

type ImageLike = HTMLImageElement & {
  complete?: boolean;
  naturalWidth?: number;
  width?: number;
  decode?: () => Promise<void>;
};

const CORE_PRELOAD_ASSETS: ArtAssetId[] = [
  'game_logo',
  'game_logo_en',
  'game_logo_emblem',
  'stadium_bg',
  'bg_title',
  'bg_title_00_veteran',
  'bg_astrolabe_movement',
  'gear_watch_brass',
  'gear_watch_steel',
  'tex_astrolabe_enamel',
  'trait_frame_silver',
  'trait_frame_gold',
  'trait_frame_hidden',
];

const HIGH_PRIORITY_PREFIXES = [
  'bg_title_',
  'bg_portal',
  'bg_scout_',
  'scout_',
  'bg_draft',
  'bg_tactics',
  'bg_league_studio',
  'bg_season_ceremony',
  'bg_manager_desk',
  'bg_skill_constellation',
  'bg_prologue',
  'prologue_',
  'story_',
  'pack_',
  'command_card_back',
  'pitch_grass_top',
  'elem_',
  'role_',
  'stadium_bowl_',
  'icon_',
  'portrait_',
  'card_',
  'poster_',
  'office_',
  'bg_study_',
  'study_',
  'book_spine_',
  'stamp_',
  'seal_rank_',
  'trait_',
];

const PINNED_ASSETS = new Set<ArtAssetId>(CORE_PRELOAD_ASSETS);
const WX_MAX_IMAGE_CACHE = 96;
const WEB_MOBILE_MAX_IMAGE_CACHE = 84;
const MAX_RETRY_COUNT = 2;
const LOAD_TIMEOUT_MS = 15000;

function isWeChatMiniGame(): boolean {
  try {
    const g = globalThis as unknown as { wx?: { createImage?: unknown } };
    return !!(g.wx && typeof g.wx.createImage === 'function');
  } catch {
    return false;
  }
}

function getAssetPriority(id: ArtAssetId): number {
  if (PINNED_ASSETS.has(id)) return 0;
  for (let i = 0; i < HIGH_PRIORITY_PREFIXES.length; i++) {
    if (id.startsWith(HIGH_PRIORITY_PREFIXES[i])) return 1;
  }
  return 2;
}

class AssetLoaderImpl {
  private cache = new Map<ArtAssetId, ImageLike>();
  private loading = new Set<ArtAssetId>();
  private failed = new Map<ArtAssetId, number>();
  private preloadQueue: ArtAssetId[] = [];
  private preloadTotal = 0;
  private preloadTargetSet = new Set<ArtAssetId>();
  private preloadLoadedSet = new Set<ArtAssetId>();
  private preloadFailedSet = new Set<ArtAssetId>();
  private coreLoadedSet = new Set<ArtAssetId>();
  private coreFailedSet = new Set<ArtAssetId>();
  private basePath = '';
  private remoteFallbackBase = '';

  public setBasePath(prefix: string): void {
    this.basePath = prefix.replace(/\/+$/, '');
  }

  public setRemoteFallbackBase(url: string): void {
    this.remoteFallbackBase = url.replace(/\/+$/, '');
  }

  public hasRemoteFallback(): boolean {
    return !!this.remoteFallbackBase;
  }

  public resolveUrl(relPath: string, useRemoteFallback = false): string {
    const clean = relPath.replace(/^\/+/, '');
    if (useRemoteFallback && this.remoteFallbackBase) {
      return `${this.remoteFallbackBase}/${clean}`;
    }
    return this.basePath ? `${this.basePath}/${clean}` : clean;
  }

  public preloadAll(): void {
    const isWx = isWeChatMiniGame();
    // 微信小游戏与移动端 Web/Android 仅预加载核心 10 项美术（其余按需加载 + LRU 淘汰），桌面端预加载全量美术
    const targets: ArtAssetId[] =
      isWx || IS_MOBILE
        ? [...CORE_PRELOAD_ASSETS]
        : (Object.keys(ART_MANIFEST) as ArtAssetId[]);

    targets.sort((a, b) => getAssetPriority(a) - getAssetPriority(b));

    this.preloadTargetSet = new Set(targets);
    this.preloadTotal = targets.length;
    this.preloadLoadedSet.clear();
    this.preloadFailedSet.clear();
    this.preloadQueue = [];

    for (const id of targets) {
      if (this.cache.has(id)) {
        this.preloadLoadedSet.add(id);
      } else if (!this.loading.has(id)) {
        this.preloadQueue.push(id);
      }
    }
    this.pumpQueue();
  }

  public retryFailedPreloads(): void {
    if (this.preloadFailedSet.size === 0) return;
    const toRetry = Array.from(this.preloadFailedSet);
    this.preloadFailedSet.clear();
    for (const id of toRetry) {
      this.failed.delete(id);
      if (!this.cache.has(id) && !this.loading.has(id) && !this.preloadQueue.includes(id)) {
        this.preloadQueue.unshift(id);
      }
    }
    this.pumpQueue();
  }

  private getMaxConcurrent(): number {
    if (isWeChatMiniGame()) return 6;
    return IS_MOBILE ? 8 : 12;
  }

  private pumpQueue(): void {
    const maxConc = this.getMaxConcurrent();
    while (this.loading.size < maxConc && this.preloadQueue.length > 0) {
      const nextId = this.preloadQueue.shift()!;
      if (!this.cache.has(nextId) && !this.loading.has(nextId)) {
        this.startLoad(nextId, 0);
      }
    }
  }

  private evictIfNeeded(): void {
    if (!IS_MOBILE) return;
    const limit = isWeChatMiniGame() ? WX_MAX_IMAGE_CACHE : WEB_MOBILE_MAX_IMAGE_CACHE;
    if (this.cache.size <= limit) return;
    for (const key of this.cache.keys()) {
      if (this.cache.size <= limit) break;
      if (!PINNED_ASSETS.has(key)) {
        this.cache.delete(key);
      }
    }
  }

  public load(id: ArtAssetId): void {
    if (this.cache.has(id) || this.loading.has(id)) return;
    const failTs = this.failed.get(id);
    if (failTs !== undefined && Date.now() - failTs < 10_000) return;
    this.failed.delete(id);

    // 若已在预加载队列中，直接提权优先加载
    const qIdx = this.preloadQueue.indexOf(id);
    if (qIdx !== -1) {
      this.preloadQueue.splice(qIdx, 1);
    }
    this.startLoad(id, 0);
  }

  private startLoad(id: ArtAssetId, attempt: number, useRemoteFallback = false): void {
    if (this.cache.has(id) || this.loading.has(id)) return;
    const rel = ART_MANIFEST[id];
    if (!rel) return;

    const src = useRemoteFallback && this.remoteFallbackBase
      ? `${this.remoteFallbackBase}/${rel}`
      : this.basePath
      ? `${this.basePath}/${rel}`
      : rel;
    let img: ImageLike | null = null;
    try {
      const g = globalThis as unknown as {
        wx?: { createImage?: () => ImageLike };
        Image?: new () => ImageLike;
      };
      if (g.wx && typeof g.wx.createImage === 'function') {
        img = g.wx.createImage();
      } else if (typeof g.Image === 'function') {
        img = new g.Image();
      }
    } catch {
      img = null;
    }

    if (!img) {
      this.markFailed(id);
      this.pumpQueue();
      return;
    }

    this.loading.add(id);
    let settled = false;
    let timeoutHandle: number | undefined;

    const cleanup = () => {
      if (timeoutHandle !== undefined && typeof window !== 'undefined') {
        window.clearTimeout(timeoutHandle);
        timeoutHandle = undefined;
      }
      img!.onload = null;
      img!.onerror = null;
    };

    const finishSuccess = () => {
      if (settled) return;
      settled = true;
      cleanup();
      this.loading.delete(id);
      this.failed.delete(id);
      this.cache.set(id, img!);
      if (PINNED_ASSETS.has(id)) {
        this.coreLoadedSet.add(id);
        this.coreFailedSet.delete(id);
      }
      if (this.preloadTargetSet.has(id)) {
        this.preloadLoadedSet.add(id);
        this.preloadFailedSet.delete(id);
      }
      this.evictIfNeeded();
      this.pumpQueue();
    };

    const handleFailure = () => {
      if (settled) return;
      settled = true;
      cleanup();
      this.loading.delete(id);
      // 最小包模式：本地缺失非核心资源时自动回退到远程 CDN/OTA 基址拉取
      if (!useRemoteFallback && this.remoteFallbackBase) {
        this.startLoad(id, 0, true);
        return;
      }
      if (attempt < MAX_RETRY_COUNT && typeof window !== 'undefined') {
        window.setTimeout(() => {
          this.startLoad(id, attempt + 1, useRemoteFallback);
        }, 300 * (attempt + 1));
      } else {
        this.markFailed(id);
        this.pumpQueue();
      }
    };

    if (typeof window !== 'undefined') {
      timeoutHandle = window.setTimeout(handleFailure, LOAD_TIMEOUT_MS);
    }

    img.onload = () => {
      // 核心资源提前 decode 保证首帧零卡顿；其余资源 onload 即已完整下载可用于 drawImage
      if (PINNED_ASSETS.has(id) && typeof img!.decode === 'function') {
        let decDone = false;
        const decTimer = typeof window !== 'undefined'
          ? window.setTimeout(() => {
              if (!decDone) {
                decDone = true;
                finishSuccess();
              }
            }, 1500)
          : undefined;
        img!.decode().then(
          () => {
            if (decTimer !== undefined && typeof window !== 'undefined') window.clearTimeout(decTimer);
            if (!decDone) {
              decDone = true;
              finishSuccess();
            }
          },
          () => {
            if (decTimer !== undefined && typeof window !== 'undefined') window.clearTimeout(decTimer);
            if (!decDone) {
              decDone = true;
              finishSuccess();
            }
          }
        );
      } else {
        finishSuccess();
      }
    };
    img.onerror = handleFailure;
    img.src = attempt > 0 ? `${src}${src.includes('?') ? '&' : '?'}retry=${attempt}` : src;
  }

  private markFailed(id: ArtAssetId): void {
    this.failed.set(id, Date.now());
    if (PINNED_ASSETS.has(id)) {
      this.coreFailedSet.add(id);
    }
    if (this.preloadTargetSet.has(id)) {
      this.preloadFailedSet.add(id);
    }
  }

  public get(id: ArtAssetId): ImageLike | null {
    const cached = this.cache.get(id);
    if (cached && (cached.naturalWidth ? cached.naturalWidth > 0 : (cached.width ?? 0) > 0)) {
      this.cache.delete(id);
      this.cache.set(id, cached);
      return cached;
    }
    if (!this.loading.has(id)) {
      this.load(id);
    }
    return null;
  }

  /** 最小启动包进度（仅统计进游戏前所需的 10 项核心美术，绝不阻塞玩家进游戏） */
  public getCoreProgress(): { loaded: number; failed: number; total: number; done: boolean } {
    const total = CORE_PRELOAD_ASSETS.length;
    const loaded = this.coreLoadedSet.size;
    const failed = this.coreFailedSet.size;
    return {
      loaded,
      failed,
      total,
      done: loaded + failed >= total,
    };
  }

  public getProgress(): { loaded: number; failed: number; total: number; done: boolean } {
    if (this.preloadTotal > 0) {
      const loaded = this.preloadLoadedSet.size;
      const failed = this.preloadFailedSet.size;
      const total = this.preloadTotal;
      return {
        loaded,
        failed,
        total,
        done: loaded + failed >= total,
      };
    }
    const total = Object.keys(ART_MANIFEST).length;
    return {
      loaded: this.cache.size,
      failed: this.failed.size,
      total,
      done: this.cache.size + this.failed.size >= total,
    };
  }

  public getAuditStats(): { failed: string[]; loading: string[]; cachedCount: number; totalManifest: number } {
    return {
      failed: Array.from(this.failed.keys()),
      loading: Array.from(this.loading.keys()),
      cachedCount: this.cache.size,
      totalManifest: Object.keys(ART_MANIFEST).length,
    };
  }

  // ==================== 8×8 基建进化贴纸懒加载与离屏蓝图线稿缓存 ====================
  /** 当 apps/steam/assets/art/infra/infra_<branch>_lv<1..8>.webp 资源就绪后置为 true 即可自动启用全部 64 张贴纸 */
  public infraStickersAllReady = true;
  /** 也可按单张键名（如 'infra_stadium_lv1'）逐批灰度启用，避免未生成资源产生 404 */
  public infraStickerReadySet = new Set<string>();
  private infraStickerCache = new Map<string, HTMLImageElement>();
  private infraStickerLoading = new Set<string>();
  private infraBlueprintCache = new Map<string, HTMLCanvasElement>();

  public getInfraStickerImage(branch: string, level: number): HTMLImageElement | null {
    if (level < 1 || level > 8) return null;
    const key = `infra_${branch}_lv${level}`;
    if (!this.infraStickersAllReady && !this.infraStickerReadySet.has(key)) return null;
    const cached = this.infraStickerCache.get(key);
    if (cached) return cached;
    if (this.infraStickerLoading.has(key) || typeof Image === 'undefined') return null;
    this.infraStickerLoading.add(key);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      this.infraStickerCache.set(key, img);
      this.infraStickerLoading.delete(key);
    };
    img.onerror = () => {
      this.infraStickerLoading.delete(key);
    };
    img.src = `assets/art/infra/${key}.webp`;
    return null;
  }

  /**
   * 从彩色贴纸的硬墨线自动生成「工程蓝图线稿」离屏缓存（零额外美术资源开销）
   */
  public getInfraBlueprintCanvas(branch: string, level: number): HTMLCanvasElement | null {
    if (level < 1 || level > 8) return null;
    const key = `infra_${branch}_lv${level}`;
    const existing = this.infraBlueprintCache.get(key);
    if (existing) return existing;
    const img = this.getInfraStickerImage(branch, level);
    if (!img || typeof document === 'undefined') return null;
    const sz = 160;
    const off = document.createElement('canvas');
    off.width = sz;
    off.height = sz;
    const octx = off.getContext('2d');
    if (!octx) return null;
    octx.drawImage(img, 0, 0, sz, sz);
    try {
      const idata = octx.getImageData(0, 0, sz, sz);
      const d = idata.data;
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3];
        if (a < 32) {
          d[i + 3] = 0;
          continue;
        }
        const luma = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
        if (luma < 118) {
          d[i] = 30;
          d[i + 1] = 64;
          d[i + 2] = 175;
          d[i + 3] = Math.min(255, Math.round(a * 0.92));
        } else {
          d[i] = 147;
          d[i + 1] = 197;
          d[i + 2] = 253;
          d[i + 3] = Math.round(a * 0.14);
        }
      }
      octx.putImageData(idata, 0, 0);
    } catch {
      // 安全降级
    }
    this.infraBlueprintCache.set(key, off);
    return off;
  }

  // ==================== 32 枚赛后高光珐琅勋章懒加载 ====================
  /** 当 apps/steam/assets/art/medals/medal_<id>.webp 切图就绪后置为 true 即可自动启用全部 32 枚珐琅勋章 */
  public postMatchMedalsAllReady = true;
  /** 也可按单枚勋章 ID（如 'giant_killer'）灰度启用，避免未生成资源产生 404 */
  public postMatchMedalReadySet = new Set<string>();
  private postMatchMedalCache = new Map<string, HTMLImageElement>();
  private postMatchMedalLoading = new Set<string>();

  public getPostMatchMedalImage(medalId: string): HTMLImageElement | null {
    if (!medalId) return null;
    if (!this.postMatchMedalsAllReady && !this.postMatchMedalReadySet.has(medalId)) return null;
    const cached = this.postMatchMedalCache.get(medalId);
    if (cached && cached.naturalWidth > 0) return cached;
    if (this.postMatchMedalLoading.has(medalId) || typeof Image === 'undefined') return null;
    this.postMatchMedalLoading.add(medalId);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      this.postMatchMedalCache.set(medalId, img);
      this.postMatchMedalLoading.delete(medalId);
    };
    img.onerror = () => {
      this.postMatchMedalLoading.delete(medalId);
    };
    const rel = `assets/art/medals/medal_${medalId}.webp`;
    img.src = this.basePath ? `${this.basePath}/${rel}` : rel;
    return null;
  }
}

export const AssetLoader = new AssetLoaderImpl();
