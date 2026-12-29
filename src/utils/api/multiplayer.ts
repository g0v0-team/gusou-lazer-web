import { api } from './client';
import type { RoomEventsResponse } from '@/types';

export interface RoomEventsQuery {
  limit?: number;
  after?: number;
  before?: number;
}

export const multiplayerAPI = {
  getRoomEvents: async (
    roomId: number,
    query: RoomEventsQuery = {},
    signal?: AbortSignal
  ): Promise<RoomEventsResponse> => {
    const response = await api.get<RoomEventsResponse>(`/api/v2/rooms/${roomId}/events`, {
      params: query,
      signal,
    });
    return response.data;
  },
};
