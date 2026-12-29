import type { ScoreMod } from './mods';

export type RealtimeRoomEventType =
  | 'game_started'
  | 'game_aborted'
  | 'game_completed'
  | 'host_changed'
  | 'player_joined'
  | 'player_kicked'
  | 'player_left'
  | 'room_created'
  | 'room_disbanded'
  | 'unknown';

export interface RealtimeRoomEventJson {
  id: number;
  user_id: number | null;
  playlist_item_id: number | null;
  event_type: RealtimeRoomEventType;
  created_at: string;
}

export type RealtimeRoomType = 'head_to_head' | 'tag_coop' | 'tag_team_versus' | 'team_versus';

export type TeamColour = 'red' | 'blue';

export interface RoomPlaylistItemDetails {
  room_type: RealtimeRoomType;
  started_at: string;
  teams?: Record<string, TeamColour>;
}

export interface RoomEventBeatmap {
  id: number;
  beatmapset_id: number;
  version: string;
  mode: string;
  difficulty_rating: number;
  total_length: number;
  user_id: number;
  status?: string;
}

export interface RoomEventBeatmapCovers {
  cover: string;
  card: string;
  list: string;
  slimcover: string;
  'cover@2x'?: string | null;
  'card@2x'?: string | null;
  'list@2x'?: string | null;
  'slimcover@2x'?: string | null;
}

export interface RoomEventBeatmapset {
  id: number;
  artist: string;
  artist_unicode: string;
  title: string;
  title_unicode: string;
  creator: string;
  covers?: RoomEventBeatmapCovers | null;
}

export interface RoomEventScore {
  id: number;
  beatmap_id: number;
  user_id: number;
  ruleset_id: number;
  rank: string;
  accuracy: number;
  max_combo: number;
  total_score: number;
  passed: boolean;
  pp?: number | null;
  mods: ScoreMod[];
  statistics?: Record<string, number>;
  maximum_statistics?: Record<string, number>;
  is_perfect_combo?: boolean;
  ended_at?: string;
  playlist_item_id?: number | null;
  room_id?: number | null;
}

export interface RoomEventPlaylistItem {
  id: number;
  room_id: number;
  beatmap_id: number;
  created_at: string | null;
  ruleset_id: number;
  allowed_mods: ScoreMod[];
  required_mods: ScoreMod[];
  freestyle: boolean;
  expired: boolean;
  owner_id: number;
  playlist_order: number;
  played_at: string | null;
  details: RoomPlaylistItemDetails;
  scores: RoomEventScore[];
}

export interface RoomEventUser {
  id: number;
  username: string;
  avatar_url: string;
  country_code: string;
  is_bot?: boolean;
  is_supporter?: boolean;
  profile_colour?: string | null;
  country?: {
    code: string;
    name: string;
  } | null;
}

export interface RoomEventRoom {
  id: number;
  name: string;
  status: 'idle' | 'playing';
  type: string;
  starts_at: string | null;
  ends_at: string | null;
  participant_count: number;
}

export interface RoomEventsResponse {
  beatmaps: RoomEventBeatmap[];
  beatmapsets: RoomEventBeatmapset[];
  current_playlist_item_id: number | null;
  events: RealtimeRoomEventJson[];
  first_event_id: number;
  last_event_id: number;
  playlist_items: RoomEventPlaylistItem[];
  room: RoomEventRoom;
  users: RoomEventUser[];
}
