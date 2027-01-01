import { api } from './client';
import type { GameModesResponse } from '@/types';

export const gamemodesAPI = {
  getGameModes: async (): Promise<GameModesResponse> => {
    const response = await api.get<GameModesResponse>('/api/private/gamemodes');
    return response.data;
  },
};
