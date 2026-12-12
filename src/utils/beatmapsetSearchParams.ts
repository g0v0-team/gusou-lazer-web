import type { BeatmapsetSearchLanguage, BeatmapsetSearchPlayed, BeatmapsetSearchQuery } from '@/types';

const languageIds = {
  any: 0,
  unspecified: 1,
  english: 2,
  japanese: 3,
  chinese: 4,
  instrumental: 5,
  korean: 6,
  french: 7,
  german: 8,
  swedish: 9,
  spanish: 10,
  italian: 11,
  russian: 12,
  polish: 13,
  other: 14,
} satisfies Record<BeatmapsetSearchLanguage, number>;

export const parseSearchLanguage = (value: string | null): BeatmapsetSearchLanguage => {
  const normalized = value?.trim().toLowerCase();
  const languages = Object.entries(languageIds) as [BeatmapsetSearchLanguage, number][];
  return languages.find(([name, id]) => normalized === name || normalized === String(id))?.[0] ?? 'any';
};

export const parseSearchPlayed = (value: string | null): BeatmapsetSearchPlayed => {
  // Old page links used false for "unplayed", unlike the legacy API parameter.
  if (value === 'played' || value === 'true') return 'played';
  if (value === 'unplayed' || value === 'false') return 'unplayed';
  return 'any';
};

export const getSearchFilterValues = (params: URLSearchParams, key: string): string[] =>
  params
    .getAll(key)
    .flatMap((value) => value.split('.'))
    .filter(Boolean);

const normalizeSearchParams = (params: URLSearchParams): URLSearchParams => {
  const q = params.get('q')?.trim();
  if (q) params.set('q', q);
  else params.delete('q');

  for (const key of ['c', 'e', 'r']) {
    const values = getSearchFilterValues(params, key);
    if (values.length) params.set(key, values.join('.'));
    else params.delete(key);
  }

  const language = languageIds[parseSearchLanguage(params.get('l'))];
  if (language) params.set('l', String(language));
  else params.delete('l');

  const played = parseSearchPlayed(params.get('played'));
  if (played !== 'any') params.set('played', played);
  else params.delete('played');

  if (!params.has('s')) params.set('s', 'leaderboard');
  if (!params.has('sort')) params.set('sort', q ? 'relevance_desc' : 'ranked_desc');
  if (!params.has('nsfw')) params.set('nsfw', 'false');
  return params;
};

export const buildBeatmapsetSearchParams = (query: BeatmapsetSearchQuery): URLSearchParams => {
  const params = new URLSearchParams();
  if (query.q) params.set('q', query.q);
  if (query.c?.length) params.set('c', query.c.join('.'));
  if (query.e?.length) params.set('e', query.e.join('.'));
  if (query.r?.length) params.set('r', query.r.join('.'));
  if (query.m != null) params.set('m', String(query.m));
  if (query.g != null) params.set('g', String(query.g));
  if (query.s) params.set('s', query.s);
  if (query.l) params.set('l', query.l);
  if (query.sort) params.set('sort', query.sort);
  if (query.played) params.set('played', query.played);
  if (query.nsfw != null) params.set('nsfw', String(query.nsfw));
  for (const [key, value] of Object.entries(query.cursor ?? {})) {
    params.set(`cursor[${key}]`, value === null ? '' : String(value));
  }
  return normalizeSearchParams(params);
};

export const buildBeatmapsetSearchParamsFromUrl = (params: URLSearchParams): URLSearchParams =>
  normalizeSearchParams(new URLSearchParams(params));

export const hasPersonalBeatmapsetFilters = (params: URLSearchParams): boolean => {
  const general = getSearchFilterValues(params, 'c');
  const category = params.get('s');
  return (
    general.includes('recommended') ||
    general.includes('follows') ||
    getSearchFilterValues(params, 'r').length > 0 ||
    parseSearchPlayed(params.get('played')) !== 'any' ||
    category === 'mine' ||
    category === 'favourites'
  );
};
