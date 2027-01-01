import { useEffect, useMemo, useState } from 'react';
import { gamemodesAPI } from '@/utils/api';
import type { GameModesResponse } from '@/types';
import {
  DEFAULT_GAME_MODES_RESPONSE,
  findGameModeById,
  findGameModeByName,
  getSupportedGameModes,
} from '@/utils/gameModes';

let cachedGameModes: GameModesResponse | null = null;
let gameModesRequest: Promise<GameModesResponse> | null = null;

/** 供事件回调 / Effect 读取已缓存的后端规则集列表 */
export const getCachedGameModesResponse = (): GameModesResponse | null => cachedGameModes;

const loadGameModes = (): Promise<GameModesResponse> => {
  if (cachedGameModes) return Promise.resolve(cachedGameModes);
  if (!gameModesRequest) {
    gameModesRequest = gamemodesAPI
      .getGameModes()
      .then((data) => {
        cachedGameModes = data;
        return data;
      })
      .finally(() => {
        gameModesRequest = null;
      });
  }
  return gameModesRequest;
};

/** 全局缓存后端支持的规则集列表，并按 enable_rx / enable_ap 过滤模式 */
export const useGameModes = () => {
  const [response, setResponse] = useState<GameModesResponse | null>(cachedGameModes);
  const [isLoading, setIsLoading] = useState(!cachedGameModes);

  useEffect(() => {
    if (cachedGameModes) {
      setResponse(cachedGameModes);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    loadGameModes()
      .then((data) => {
        if (!cancelled) setResponse(data);
      })
      .catch((error: unknown) => {
        console.error('Failed to load game modes:', error);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const effectiveResponse = response ?? DEFAULT_GAME_MODES_RESPONSE;
  const modes = useMemo(() => getSupportedGameModes(effectiveResponse), [effectiveResponse]);

  return {
    response: effectiveResponse,
    modes,
    isLoading,
    findMode: (name: string) => findGameModeByName(effectiveResponse, name),
    findModeById: (id: number) => findGameModeById(effectiveResponse, id),
  };
};
