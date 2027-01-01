import type { GameModeInfo, GameModesResponse } from '@/types';

/**
 * 后端 GameMode 枚举的当前默认快照：在 /api/private/gamemodes 返回前（含 SSR）
 * 先用它保持首屏稳定，接口返回后以服务端列表为准。
 */
export const DEFAULT_GAME_MODE_INFOS: readonly GameModeInfo[] = [
  { id: 0, name: 'osu', readable: 'osu!', is_official: true, is_custom_ruleset: false },
  { id: 1, name: 'taiko', readable: 'osu!taiko', is_official: true, is_custom_ruleset: false },
  { id: 2, name: 'fruits', readable: 'osu!catch', is_official: true, is_custom_ruleset: false },
  { id: 3, name: 'mania', readable: 'osu!mania', is_official: true, is_custom_ruleset: false },
  { id: 0, name: 'osurx', readable: 'osu!relax', is_official: true, is_custom_ruleset: false },
  { id: 0, name: 'osuap', readable: 'osu!autopilot', is_official: true, is_custom_ruleset: false },
  { id: 1, name: 'taikorx', readable: 'taiko relax', is_official: true, is_custom_ruleset: false },
  { id: 2, name: 'fruitsrx', readable: 'catch relax', is_official: true, is_custom_ruleset: false },
  { id: 10, name: 'Sentakki', readable: 'sentakki', is_official: false, is_custom_ruleset: true },
  { id: 11, name: 'tau', readable: 'tau', is_official: false, is_custom_ruleset: true },
  { id: 12, name: 'rush', readable: 'Rush!', is_official: false, is_custom_ruleset: true },
  { id: 13, name: 'hishigata', readable: 'hishigata', is_official: false, is_custom_ruleset: true },
  { id: 14, name: 'soyokaze', readable: 'soyokaze!', is_official: false, is_custom_ruleset: true },
];

export const DEFAULT_GAME_MODES_RESPONSE: GameModesResponse = {
  gamemodes: [...DEFAULT_GAME_MODE_INFOS],
  total: DEFAULT_GAME_MODE_INFOS.length,
  enable_rx: true,
  enable_ap: true,
};

/** 属于官方主模式分组、由 GameModeSelector 主按钮与子菜单承载的模式 */
export const OFFICIAL_GROUP_MODE_NAMES: readonly string[] = [
  'osu',
  'taiko',
  'fruits',
  'mania',
  'osurx',
  'osuap',
  'taikorx',
  'fruitsrx',
];

const RX_MODE_NAMES = new Set(['osurx', 'taikorx', 'fruitsrx']);
const AP_MODE_NAMES = new Set(['osuap']);

const getSourceGameModes = (response: GameModesResponse | null | undefined): GameModeInfo[] => {
  if (response && response.gamemodes.length > 0) return response.gamemodes;
  return [...DEFAULT_GAME_MODE_INFOS];
};

export const getSupportedGameModes = (response: GameModesResponse | null | undefined): GameModeInfo[] => {
  const source = getSourceGameModes(response);
  const enableRx = response?.enable_rx ?? true;
  const enableAp = response?.enable_ap ?? true;

  return source.filter((info) => {
    if (!info.name) return false;
    if (RX_MODE_NAMES.has(info.name)) return enableRx;
    if (AP_MODE_NAMES.has(info.name)) return enableAp;
    return true;
  });
};

export const getExtraGameModes = (modes: GameModeInfo[]): GameModeInfo[] =>
  modes.filter((info) => !OFFICIAL_GROUP_MODE_NAMES.includes(info.name));

export const findGameModeByName = (
  response: GameModesResponse | null | undefined,
  name: string
): GameModeInfo | null => {
  const source = getSourceGameModes(response);
  return source.find((info) => info.name === name) ?? null;
};

export const findGameModeById = (response: GameModesResponse | null | undefined, id: number): GameModeInfo | null => {
  const source = getSourceGameModes(response);
  // 旧模式 osu / osurx / osuap 共用 id 0，优先取不带变体后缀的官方基础模式
  return (
    source.find(
      (info) => info.id === id && info.is_official && !RX_MODE_NAMES.has(info.name) && !AP_MODE_NAMES.has(info.name)
    ) ??
    source.find((info) => info.id === id) ??
    null
  );
};

export const getGameModeDisplayLabel = (info: GameModeInfo): string => info.readable || info.name;
