export interface GameModeInfo {
  id: number;
  /** 后端接口使用的 ruleset 名称（大小写敏感） */
  name: string;
  readable: string;
  is_official: boolean;
  is_custom_ruleset: boolean;
}

export interface GameModesResponse {
  gamemodes: GameModeInfo[];
  total: number;
  enable_rx: boolean;
  enable_ap: boolean;
}
