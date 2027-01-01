export type OfficialGameMode = 'osu' | 'taiko' | 'fruits' | 'mania' | 'osurx' | 'osuap' | 'taikorx' | 'fruitsrx';

// 后端 ruleset 名称（含 custom ruleset）不是封闭枚举，实际可用列表由 /api/private/gamemodes 决定
export type GameMode = string;

export type MainGameMode = 'osu' | 'taiko' | 'fruits' | 'mania';

export const GAME_MODE_GROUPS: Record<MainGameMode, GameMode[]> = {
  osu: ['osu', 'osurx', 'osuap'],
  taiko: ['taiko', 'taikorx'],
  fruits: ['fruits', 'fruitsrx'],
  mania: ['mania'],
};

export const GAME_MODE_NAMES: Record<string, string> = {
  osu: 'Standard',
  osurx: 'Relax',
  osuap: 'Auto Pilot',
  taiko: 'Taiko',
  taikorx: 'Taiko RX',
  fruits: 'Catch',
  fruitsrx: 'Catch RX',
  mania: 'Mania',
};

// 获取主题色的函数 - 直接从 CSS 变量读取
export const getProfileColor = () => {
  if (typeof window !== 'undefined') {
    const color = getComputedStyle(document.documentElement).getPropertyValue('--profile-color').trim();
    return color || '#5CA9E5';
  }
  return '#5CA9E5';
};

export const DEFAULT_GAME_MODE_COLOR = 'var(--profile-color, #5CA9E5)';

export const GAME_MODE_COLORS: Record<string, string> = {
  osu: DEFAULT_GAME_MODE_COLOR,
  osurx: DEFAULT_GAME_MODE_COLOR,
  osuap: DEFAULT_GAME_MODE_COLOR,
  taiko: DEFAULT_GAME_MODE_COLOR,
  taikorx: DEFAULT_GAME_MODE_COLOR,
  fruits: DEFAULT_GAME_MODE_COLOR,
  fruitsrx: DEFAULT_GAME_MODE_COLOR,
  mania: DEFAULT_GAME_MODE_COLOR,
};

export const getGameModeColor = (mode: GameMode): string => GAME_MODE_COLORS[mode] ?? DEFAULT_GAME_MODE_COLOR;

export type Theme = 'light' | 'dark' | 'system';

export const MAIN_MODE_ICONS: Record<MainGameMode, string> = {
  osu: 'fa-extra-mode-osu',
  taiko: 'fa-extra-mode-taiko',
  fruits: 'fa-extra-mode-fruits',
  mania: 'fa-extra-mode-mania',
};
