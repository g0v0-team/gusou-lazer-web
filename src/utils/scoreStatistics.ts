export type ScoreStatistics = Record<string, number>;

export type StatisticColor = 'perfect' | 'great' | 'good' | 'ok' | 'meh' | 'miss' | 'extra';

export interface StatisticDefinition {
  key: string;
  labelKey?: string;
  color: StatisticColor;
  maximumKeys?: string[];
  mergeKeys?: string[];
}

export interface StatisticItem extends StatisticDefinition {
  rawLabel?: string;
  value: number;
  maximumValue?: number;
}

export interface RulesetStatisticsConfig {
  mode: 'osu' | 'taiko' | 'fruits' | 'mania';
  modeIconClass: string;
  modeLabelKey: string;
  basic: StatisticDefinition[];
  extra: StatisticDefinition[];
}

export const OFFICIAL_RULESET_CONFIG: Record<0 | 1 | 2 | 3, RulesetStatisticsConfig> = {
  0: {
    mode: 'osu',
    modeIconClass: 'fa-extra-mode-osu',
    modeLabelKey: 'score.mode.osu',
    basic: [
      { key: 'great', labelKey: 'score.judgement.great', color: 'great' },
      { key: 'ok', labelKey: 'score.judgement.ok', color: 'ok' },
      { key: 'meh', labelKey: 'score.judgement.meh', color: 'meh' },
      { key: 'miss', labelKey: 'score.judgement.miss', color: 'miss' },
    ],
    extra: [
      {
        key: 'large_tick_hit',
        labelKey: 'score.judgement.sliderTick',
        color: 'extra',
        maximumKeys: ['large_tick_hit'],
      },
      {
        key: 'slider_tail_hit',
        labelKey: 'score.judgement.sliderEnd',
        color: 'extra',
        maximumKeys: ['slider_tail_hit'],
      },
      {
        key: 'small_bonus',
        labelKey: 'score.judgement.spinnerSpin',
        color: 'extra',
        maximumKeys: ['small_bonus'],
      },
      {
        key: 'large_bonus',
        labelKey: 'score.judgement.spinnerBonus',
        color: 'extra',
        maximumKeys: ['large_bonus'],
      },
    ],
  },
  1: {
    mode: 'taiko',
    modeIconClass: 'fa-extra-mode-taiko',
    modeLabelKey: 'score.mode.taiko',
    basic: [
      { key: 'great', labelKey: 'score.judgement.great', color: 'great' },
      { key: 'ok', labelKey: 'score.judgement.ok', color: 'ok' },
      { key: 'miss', labelKey: 'score.judgement.miss', color: 'miss' },
    ],
    extra: [
      {
        key: 'small_bonus',
        labelKey: 'score.judgement.drumTick',
        color: 'extra',
        maximumKeys: ['small_bonus'],
      },
      {
        key: 'large_bonus',
        labelKey: 'score.judgement.bonus',
        color: 'extra',
        maximumKeys: ['large_bonus'],
      },
    ],
  },
  2: {
    mode: 'fruits',
    modeIconClass: 'fa-extra-mode-fruits',
    modeLabelKey: 'score.mode.fruits',
    basic: [
      { key: 'great', labelKey: 'score.judgement.great', color: 'great' },
      {
        key: 'miss',
        labelKey: 'score.judgement.miss',
        color: 'miss',
        mergeKeys: ['large_tick_miss'],
      },
    ],
    extra: [
      {
        key: 'large_tick_hit',
        labelKey: 'score.judgement.largeDroplet',
        color: 'extra',
        maximumKeys: ['large_tick_hit'],
      },
      {
        key: 'small_tick_hit',
        labelKey: 'score.judgement.smallDroplet',
        color: 'extra',
        maximumKeys: ['small_tick_hit'],
      },
      {
        key: 'large_bonus',
        labelKey: 'score.judgement.banana',
        color: 'extra',
        maximumKeys: ['large_bonus'],
      },
    ],
  },
  3: {
    mode: 'mania',
    modeIconClass: 'fa-extra-mode-mania',
    modeLabelKey: 'score.mode.mania',
    basic: [
      { key: 'perfect', labelKey: 'score.judgement.perfect', color: 'perfect' },
      { key: 'great', labelKey: 'score.judgement.great', color: 'great' },
      { key: 'good', labelKey: 'score.judgement.good', color: 'good' },
      { key: 'ok', labelKey: 'score.judgement.ok', color: 'ok' },
      { key: 'meh', labelKey: 'score.judgement.meh', color: 'meh' },
      { key: 'miss', labelKey: 'score.judgement.miss', color: 'miss' },
    ],
    extra: [],
  },
};

export const getOfficialRulesetConfig = (rulesetId: number | null | undefined): RulesetStatisticsConfig | null => {
  if (rulesetId === 0 || rulesetId === 1 || rulesetId === 2 || rulesetId === 3) {
    return OFFICIAL_RULESET_CONFIG[rulesetId];
  }
  return null;
};

const sumStatistics = (statistics: ScoreStatistics, keys: string[]): number =>
  keys.reduce((total, key) => total + (statistics[key] ?? 0), 0);

const getMaximumValue = (maximumStatistics: ScoreStatistics, definition: StatisticDefinition): number | undefined => {
  const maximumValue = sumStatistics(maximumStatistics, definition.maximumKeys ?? [definition.key]);
  return maximumValue > 0 ? maximumValue : undefined;
};

export const buildConfigStatisticItems = (
  statistics: ScoreStatistics,
  maximumStatistics: ScoreStatistics,
  definitions: StatisticDefinition[],
  extra: boolean
): StatisticItem[] =>
  definitions
    .map((definition) => ({
      ...definition,
      value: sumStatistics(statistics, [definition.key, ...(definition.mergeKeys ?? [])]),
      maximumValue: getMaximumValue(maximumStatistics, definition),
    }))
    .filter((item) => !extra || item.maximumValue !== undefined);

const GENERIC_BASIC_ORDER = ['perfect', 'great', 'good', 'ok', 'meh', 'miss'];

const GENERIC_EXTRA_ORDER = [
  'large_tick_hit',
  'small_tick_hit',
  'slider_tail_hit',
  'small_bonus',
  'large_bonus',
  'large_tick_miss',
  'small_tick_miss',
  'ignore_hit',
  'ignore_miss',
];

const NON_DISPLAY_KEYS = new Set(['none', 'combo_break', 'legacy_combo_increase']);

const GENERIC_JUDGEMENT_LABEL_KEYS: Record<string, string> = {
  perfect: 'score.judgement.perfect',
  great: 'score.judgement.great',
  good: 'score.judgement.good',
  ok: 'score.judgement.ok',
  meh: 'score.judgement.meh',
  miss: 'score.judgement.miss',
  large_tick_hit: 'score.judgement.largeTickHit',
  small_tick_hit: 'score.judgement.smallTickHit',
  slider_tail_hit: 'score.judgement.sliderTailHit',
  small_bonus: 'score.judgement.smallBonus',
  large_bonus: 'score.judgement.largeBonus',
  large_tick_miss: 'score.judgement.largeTickMiss',
  small_tick_miss: 'score.judgement.smallTickMiss',
  ignore_hit: 'score.judgement.ignoreHit',
  ignore_miss: 'score.judgement.ignoreMiss',
};

const GENERIC_JUDGEMENT_COLORS: Record<string, StatisticColor> = {
  perfect: 'perfect',
  great: 'great',
  good: 'good',
  ok: 'ok',
  meh: 'meh',
  miss: 'miss',
};

const formatUnknownJudgementKey = (key: string): string =>
  key
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

const buildGenericStatisticItem = (
  key: string,
  statistics: ScoreStatistics,
  maximumStatistics: ScoreStatistics
): StatisticItem => {
  const maximum = maximumStatistics[key] ?? 0;
  return {
    key,
    labelKey: GENERIC_JUDGEMENT_LABEL_KEYS[key],
    rawLabel: GENERIC_JUDGEMENT_LABEL_KEYS[key] ? undefined : formatUnknownJudgementKey(key),
    color: GENERIC_JUDGEMENT_COLORS[key] ?? 'extra',
    value: statistics[key] ?? 0,
    maximumValue: maximum > 0 ? maximum : undefined,
  };
};

export const buildDynamicStatisticItems = (
  statistics: ScoreStatistics,
  maximumStatistics: ScoreStatistics
): { basic: StatisticItem[]; extra: StatisticItem[] } => {
  const present = new Set<string>();
  const allKeys = new Set([...Object.keys(statistics), ...Object.keys(maximumStatistics)]);
  for (const key of allKeys) {
    if (NON_DISPLAY_KEYS.has(key)) continue;
    const value = statistics[key] ?? 0;
    const maximum = maximumStatistics[key] ?? 0;
    if (value > 0 || maximum > 0) present.add(key);
  }

  // 全部为 0 的异常成绩仍保留基础判定项，避免统计区完全空白
  if (present.size === 0) {
    for (const key of GENERIC_BASIC_ORDER) {
      if (key in statistics) present.add(key);
    }
  }

  const basicKeys = GENERIC_BASIC_ORDER.filter((key) => present.has(key));
  const extraKeys = [
    ...GENERIC_EXTRA_ORDER.filter((key) => present.has(key)),
    ...[...present].filter((key) => !GENERIC_BASIC_ORDER.includes(key) && !GENERIC_EXTRA_ORDER.includes(key)).sort(),
  ];

  return {
    basic: basicKeys.map((key) => buildGenericStatisticItem(key, statistics, maximumStatistics)),
    extra: extraKeys.map((key) => buildGenericStatisticItem(key, statistics, maximumStatistics)),
  };
};

export interface ScoreStatisticsDisplay {
  config: RulesetStatisticsConfig | null;
  basic: StatisticItem[];
  extra: StatisticItem[];
}

export const buildScoreStatistics = (
  rulesetId: number | null | undefined,
  statistics: ScoreStatistics | null | undefined,
  maximumStatistics: ScoreStatistics | null | undefined
): ScoreStatisticsDisplay => {
  const safeStatistics = statistics ?? {};
  const safeMaximumStatistics = maximumStatistics ?? {};
  const config = getOfficialRulesetConfig(rulesetId);

  if (config) {
    return {
      config,
      basic: buildConfigStatisticItems(safeStatistics, safeMaximumStatistics, config.basic, false),
      extra: buildConfigStatisticItems(safeStatistics, safeMaximumStatistics, config.extra, true),
    };
  }

  const dynamic = buildDynamicStatisticItems(safeStatistics, safeMaximumStatistics);
  return { ...dynamic, config: null };
};

export const resolveStatisticLabel = (
  item: Pick<StatisticItem, 'key' | 'labelKey' | 'rawLabel'>,
  translate: (key: string) => string
): string => (item.labelKey ? translate(item.labelKey) : (item.rawLabel ?? item.key));
