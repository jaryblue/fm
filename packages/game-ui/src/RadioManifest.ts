/**
 * PITCH FM 车载电台频道与曲库清单
 * 4 大主题电台（共 28 首原音质 .m4a，每台 7 首）+ AUTO 智能随场景切台
 */

import type { BgmScene } from './SoundEngine';

export type RadioStationId = 'tactical' | 'glam' | 'stadium' | 'champions';
export type RadioMode = 'auto' | RadioStationId;

export interface RadioTrack {
  id: string;
  title: string;
  subtitle: string;
  artist: string;
  stationId: RadioStationId;
  url: string;
}

export interface RadioStation {
  id: RadioStationId;
  freq: string;
  name: string;
  enName: string;
  tagline: string;
  color: string;
}

export const RADIO_STATIONS: RadioStation[] = [
  {
    id: 'tactical',
    freq: 'FM 98.6',
    name: '战术电台',
    enName: 'TACTICAL LOUNGE',
    tagline: '备战 · 战术室 · 转会谈判',
    color: '#38BDF8',
  },
  {
    id: 'glam',
    freq: 'FM 102.4',
    name: '复古华丽摇滚',
    enName: 'GLAM & RETRO FM',
    tagline: '英伦复古 · 巡航 · 怀旧摇滚',
    color: '#F59E0B',
  },
  {
    id: 'stadium',
    freq: 'FM 106.8',
    name: '球场重金属',
    enName: 'STADIUM ROCK',
    tagline: '比赛日 · 强强对话 · 高压逼抢',
    color: '#EF4444',
  },
  {
    id: 'champions',
    freq: 'FM 108.0',
    name: '冠军燃曲',
    enName: 'CHAMPIONS ANTHEM',
    tagline: '终场绝杀 · 逆转高潮 · 夺冠庆典',
    color: '#C8F230',
  },
];

export const RADIO_STATION_MAP: Record<RadioStationId, RadioStation> = {
  tactical: RADIO_STATIONS[0],
  glam: RADIO_STATIONS[1],
  stadium: RADIO_STATIONS[2],
  champions: RADIO_STATIONS[3],
};

export const RADIO_TRACKS: RadioTrack[] = [
  // FM 98.6 · 战术电台（7 首）
  {
    id: 'tactical_mastermind',
    title: 'Tactical Mastermind',
    subtitle: '战术大师',
    artist: 'Pitch FM Studio',
    stationId: 'tactical',
    url: 'assets/audio/bgm/tactical_mastermind.m4a',
  },
  {
    id: 'veteran_strategy',
    title: 'Veteran Strategy',
    subtitle: '老帅运筹',
    artist: 'Pitch FM Studio',
    stationId: 'tactical',
    url: 'assets/audio/bgm/veteran_strategy.m4a',
  },
  {
    id: 'deadline_negotiation_groove',
    title: 'Deadline Negotiation Groove',
    subtitle: '压哨谈判律动',
    artist: 'Transfer Window Crew',
    stationId: 'tactical',
    url: 'assets/audio/bgm/deadline_negotiation_groove.m4a',
  },
  {
    id: 'club_atmosphere',
    title: 'Club Atmosphere',
    subtitle: '俱乐部氛围',
    artist: 'Pitch FM Studio',
    stationId: 'tactical',
    url: 'assets/audio/bgm/club_atmosphere.m4a',
  },
  {
    id: 'deckbuilders_swagger',
    title: "Deckbuilder's Swagger",
    subtitle: '卡组构筑节拍',
    artist: 'Dugout Sessions',
    stationId: 'tactical',
    url: 'assets/audio/bgm/deckbuilders_swagger.m4a',
  },
  {
    id: 'cheeky_roguelike_riff',
    title: 'Cheeky Roguelike Riff',
    subtitle: '奇兵连招即兴',
    artist: 'Dugout Sessions',
    stationId: 'tactical',
    url: 'assets/audio/bgm/cheeky_roguelike_riff.m4a',
  },
  {
    id: 'training_ground_grit',
    title: 'Training Ground Grit',
    subtitle: '训练场晨练',
    artist: 'Grassroots Band',
    stationId: 'tactical',
    url: 'assets/audio/bgm/training_ground_grit.m4a',
  },

  // FM 102.4 · 复古华丽摇滚（7 首）
  {
    id: 'glam_rock_anthem',
    title: 'Glam Rock Anthem',
    subtitle: '华丽摇滚圣歌',
    artist: 'The Terrace Kings',
    stationId: 'glam',
    url: 'assets/audio/bgm/glam_rock_anthem.m4a',
  },
  {
    id: '70s_british_glam_stomp',
    title: '70s British Glam Stomp',
    subtitle: '70年代英伦踏步',
    artist: 'The Terrace Kings',
    stationId: 'glam',
    url: 'assets/audio/bgm/70s_british_glam_stomp.m4a',
  },
  {
    id: '80s_glam_metal_shred',
    title: '80s Glam Metal Shred',
    subtitle: '80年代华丽速弹',
    artist: 'Neon Floodlights',
    stationId: 'glam',
    url: 'assets/audio/bgm/80s_glam_metal_shred.m4a',
  },
  {
    id: 'glam_rock_grandeur',
    title: 'Glam Rock Grandeur',
    subtitle: '华丽摇滚史诗',
    artist: 'Neon Floodlights',
    stationId: 'glam',
    url: 'assets/audio/bgm/glam_rock_grandeur.m4a',
  },
  {
    id: 'hypnotic_retro_rock',
    title: 'Hypnotic Retro Rock',
    subtitle: '迷幻复古摇滚',
    artist: 'Midnight Pitch',
    stationId: 'glam',
    url: 'assets/audio/bgm/hypnotic_retro_rock.m4a',
  },
  {
    id: 'nostalgic_rock_ballad',
    title: 'Nostalgic Rock Ballad',
    subtitle: '怀旧摇滚叙事曲',
    artist: 'Midnight Pitch',
    stationId: 'glam',
    url: 'assets/audio/bgm/nostalgic_rock_ballad.m4a',
  },
  {
    id: 'rainy_floodlights',
    title: 'Rainy Floodlights',
    subtitle: '雨夜探照灯',
    artist: 'Midnight Pitch',
    stationId: 'glam',
    url: 'assets/audio/bgm/rainy_floodlights.m4a',
  },

  // FM 106.8 · 球场重金属（7 首）
  {
    id: 'matchday_climax',
    title: 'Matchday Climax',
    subtitle: '比赛日高潮',
    artist: 'Iron Kop',
    stationId: 'stadium',
    url: 'assets/audio/bgm/matchday_climax.m4a',
  },
  {
    id: 'matchday_heroics',
    title: 'Matchday Heroics',
    subtitle: '绿茵英雄时刻',
    artist: 'Iron Kop',
    stationId: 'stadium',
    url: 'assets/audio/bgm/matchday_heroics.m4a',
  },
  {
    id: 'relentless_drop_d_hard_rock',
    title: 'Relentless Drop-D Hard Rock',
    subtitle: '无情降D硬摇滚',
    artist: 'Drop-D Strikers',
    stationId: 'stadium',
    url: 'assets/audio/bgm/relentless_drop_d_hard_rock.m4a',
  },
  {
    id: 'relentless_pressure',
    title: 'Relentless Pressure',
    subtitle: '窒息高位逼抢',
    artist: 'Drop-D Strikers',
    stationId: 'stadium',
    url: 'assets/audio/bgm/relentless_pressure.m4a',
  },
  {
    id: 'scrappy_garage_hard_rock',
    title: 'Scrappy Garage Hard Rock',
    subtitle: '草根车库硬摇滚',
    artist: 'Grassroots Band',
    stationId: 'stadium',
    url: 'assets/audio/bgm/scrappy_garage_hard_rock.m4a',
  },
  {
    id: 'counterattack_rush',
    title: 'Counterattack Rush',
    subtitle: '反击冲刺',
    artist: 'Iron Kop',
    stationId: 'stadium',
    url: 'assets/audio/bgm/counterattack_rush.m4a',
  },
  {
    id: 'stormy_away_match_rock',
    title: 'Stormy Away Match Rock',
    subtitle: '客场风暴摇滚',
    artist: 'Drop-D Strikers',
    stationId: 'stadium',
    url: 'assets/audio/bgm/stormy_away_match_rock.m4a',
  },

  // FM 108.0 · 冠军燃曲（7 首）
  {
    id: 'championship_triumph',
    title: 'Championship Triumph',
    subtitle: '冠军凯旋',
    artist: 'Silverware Orchestra',
    stationId: 'champions',
    url: 'assets/audio/bgm/championship_triumph.m4a',
  },
  {
    id: 'last_minute_comeback',
    title: 'Last-Minute Comeback',
    subtitle: '读秒大逆转',
    artist: 'Stoppage Time',
    stationId: 'champions',
    url: 'assets/audio/bgm/last_minute_comeback.m4a',
  },
  {
    id: 'victorious_anime_rock',
    title: 'Victorious Anime Rock',
    subtitle: '胜利热血燃摇',
    artist: 'Stoppage Time',
    stationId: 'champions',
    url: 'assets/audio/bgm/victorious_anime_rock.m4a',
  },
  {
    id: 'flamboyant_pitch',
    title: 'Flamboyant Pitch',
    subtitle: '华彩绿茵巡礼',
    artist: 'Silverware Orchestra',
    stationId: 'champions',
    url: 'assets/audio/bgm/flamboyant_pitch.m4a',
  },
  {
    id: 'stoppage_time_comeback',
    title: 'Stoppage Time Comeback',
    subtitle: '补时大逆转',
    artist: 'Stoppage Time',
    stationId: 'champions',
    url: 'assets/audio/bgm/stoppage_time_comeback.m4a',
  },
  {
    id: 'trophy_lift_anthem',
    title: 'Trophy Lift Anthem',
    subtitle: '捧杯荣耀圣歌',
    artist: 'Silverware Orchestra',
    stationId: 'champions',
    url: 'assets/audio/bgm/trophy_lift_anthem.m4a',
  },
  {
    id: 'victory_parade_euphoria',
    title: 'Victory Parade Euphoria',
    subtitle: '夺冠巡游狂喜',
    artist: 'Silverware Orchestra',
    stationId: 'champions',
    url: 'assets/audio/bgm/victory_parade_euphoria.m4a',
  },
];

export function getTracksByStation(stationId: RadioStationId): RadioTrack[] {
  return RADIO_TRACKS.filter(t => t.stationId === stationId);
}

export function getTrackById(trackId: string): RadioTrack | undefined {
  return RADIO_TRACKS.find(t => t.id === trackId);
}

/** AUTO 智能 DJ：根据当前游戏场景自动匹配最贴合的电台 */
export function resolveAutoStation(scene: BgmScene): RadioStationId {
  switch (scene) {
    case 'title':
    case 'prologue':
      return 'glam';
    case 'portal':
    case 'menu':
      return 'tactical';
    case 'match':
      return 'stadium';
    case 'match_climax':
    case 'celebration':
      return 'champions';
    default:
      return 'tactical';
  }
}

/** AUTO 智能 DJ 特定场景的首选开场曲（如序章优先怀旧摇滚叙事曲） */
export function resolvePreferredTrackForScene(scene: BgmScene): string | null {
  if (scene === 'prologue') return 'nostalgic_rock_ballad';
  if (scene === 'celebration') return 'championship_triumph';
  return null;
}
