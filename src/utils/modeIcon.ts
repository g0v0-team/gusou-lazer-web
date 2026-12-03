import { GAME_MODE_NAMES } from '../types/common';

/**
 * 模式图标：仓库里已有一套 osu! 的 Extra 图标字体
 * （`/fonts/extra.96448ca7.woff2`，类名定义在 `styles/index.css`），
 * `ScorePage` / `DefaultModeSelector` / `StarRatingBadge` 都在用。
 * 这里做唯一的「模式 → 类名」映射，避免各处再手抄一份。
 */
const MODE_ICON_CLASS: Record<string, string> = {
  osu: 'fa-extra-mode-osu',
  osurx: 'fa-extra-mode-osu',
  osuap: 'fa-extra-mode-osu',
  taiko: 'fa-extra-mode-taiko',
  taikorx: 'fa-extra-mode-taiko',
  fruits: 'fa-extra-mode-fruits',
  // 活动接口里有把 catch 当模式值传的历史数据
  catch: 'fa-extra-mode-fruits',
  fruitsrx: 'fa-extra-mode-fruits',
  mania: 'fa-extra-mode-mania',
};

/** 拿不到图标（未知模式）时返回 null，调用方回落到文字 */
export const getModeIconClass = (mode?: string | null): string | null =>
  mode ? (MODE_ICON_CLASS[mode] ?? null) : null;

/** 图标态没有可读文字，给 title / aria 用的模式名 */
export const getModeLabel = (mode?: string | null): string =>
  mode ? (GAME_MODE_NAMES[mode as keyof typeof GAME_MODE_NAMES] ?? mode) : '';
