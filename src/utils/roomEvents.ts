import type {
  RealtimeRoomEventJson,
  RoomEventBeatmap,
  RoomEventBeatmapset,
  RoomEventPlaylistItem,
  RoomEventUser,
  RoomEventsResponse,
  RoomEventRoom,
} from '@/types';

export const ROOM_EVENTS_FETCH_LIMIT = 100;
export const ROOM_EVENTS_MAX_COUNT = 500;
export const ROOM_EVENTS_POLL_INTERVAL_MS = 10000;

export interface RoomEventsData {
  beatmaps: Record<number, RoomEventBeatmap>;
  beatmapsets: Record<number, RoomEventBeatmapset>;
  currentPlaylistItemId: number | null;
  events: RealtimeRoomEventJson[];
  firstEventId: number;
  lastEventId: number;
  playlistItems: Record<number, RoomEventPlaylistItem>;
  room: RoomEventRoom;
  users: Record<number, RoomEventUser>;
}

export type RoomEventsMergeMode = 'prepend' | 'append';

export type RoomEventTimelineItem =
  { kind: 'event'; key: string; event: RealtimeRoomEventJson } | { kind: 'game'; key: string; playlistItemId: number };

const indexById = <T extends { id: number }>(items: readonly T[]): Record<number, T> => {
  const result: Record<number, T> = {};
  for (const item of items) {
    result[item.id] = item;
  }
  return result;
};

const mergeById = <T extends { id: number }>(current: Record<number, T>, items: readonly T[]): Record<number, T> => {
  const merged: Record<number, T> = { ...current };
  for (const item of items) {
    merged[item.id] = item;
  }
  return merged;
};

export const createRoomEventsData = (payload: RoomEventsResponse): RoomEventsData => ({
  beatmaps: indexById(payload.beatmaps),
  beatmapsets: indexById(payload.beatmapsets),
  currentPlaylistItemId: payload.current_playlist_item_id || null,
  events: payload.events,
  firstEventId: payload.first_event_id,
  lastEventId: payload.last_event_id,
  playlistItems: indexById(payload.playlist_items),
  room: payload.room,
  users: indexById(payload.users),
});

export const mergeRoomEventsData = (
  current: RoomEventsData,
  payload: RoomEventsResponse,
  mode: RoomEventsMergeMode
): RoomEventsData => {
  let events = current.events;
  if (payload.events.length > 0) {
    if (mode === 'prepend') {
      events = [...payload.events, ...events].slice(0, ROOM_EVENTS_MAX_COUNT);
    } else {
      // Drop already loaded events from the incoming start event onward so the
      // refreshed window replaces them instead of creating duplicates.
      const startEventId = payload.events[0].id;
      const retained = events.filter((event) => event.id < startEventId);
      events = [...retained, ...payload.events].slice(-ROOM_EVENTS_MAX_COUNT);
    }
  }

  return {
    beatmaps: mergeById(current.beatmaps, payload.beatmaps),
    beatmapsets: mergeById(current.beatmapsets, payload.beatmapsets),
    currentPlaylistItemId: payload.current_playlist_item_id || null,
    events,
    firstEventId: payload.first_event_id || current.firstEventId,
    lastEventId: payload.last_event_id || current.lastEventId,
    playlistItems: mergeById(current.playlistItems, payload.playlist_items),
    room: payload.room,
    users: mergeById(current.users, payload.users),
  };
};

/**
 * Cursor for the next request. While a game is current, re-fetch from its
 * first event so updated scores for the same playlist item are included.
 */
export const computeNextEventCursor = (data: RoomEventsData): number | undefined => {
  if (data.currentPlaylistItemId !== null) {
    const currentGame = data.events.find((event) => event.playlist_item_id === data.currentPlaylistItemId);
    if (currentGame) {
      return Math.max(0, currentGame.id - 1);
    }
  }

  return data.events[data.events.length - 1]?.id;
};

export const buildRoomEventTimeline = (data: RoomEventsData, hasPrevious: boolean): RoomEventTimelineItem[] => {
  const timeline: RoomEventTimelineItem[] = [];
  let lastRenderedGameId: number | undefined;

  const renderGame = (event: RealtimeRoomEventJson) => {
    if (event.playlist_item_id === null) return;
    const playlistItem = data.playlistItems[event.playlist_item_id];
    if (!playlistItem) return;
    if (!playlistItem.expired && playlistItem.id !== data.currentPlaylistItemId) return;

    lastRenderedGameId = playlistItem.id;
    timeline.push({ kind: 'game', key: `game-${event.id}`, playlistItemId: playlistItem.id });
  };

  for (const event of data.events) {
    if (event.event_type === 'game_started') {
      renderGame(event);
      continue;
    }

    if (event.event_type === 'unknown') continue;

    const shouldRenderGame =
      event.event_type === 'game_completed' &&
      ((lastRenderedGameId === undefined && !hasPrevious) ||
        (lastRenderedGameId !== undefined && lastRenderedGameId !== event.playlist_item_id));
    if (shouldRenderGame) {
      renderGame(event);
    }

    timeline.push({ kind: 'event', key: `event-${event.id}`, event });
  }

  return timeline;
};
