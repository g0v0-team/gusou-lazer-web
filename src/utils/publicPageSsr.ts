import type {
  Beatmapset,
  BeatmapScoresResponse,
  CountryResponse,
  RoomEventsResponse,
  ScoreDetail,
  TeamDetailResponse,
  TopUsersResponse,
  User,
} from '@/types';
import { SERVER_API_BASE_URL } from '@/utils/api/baseUrl';

const SSR_FETCH_TIMEOUT_MS = 3000;

export interface PublicPageSsrData {
  pathname: string;
  userRankings?: TopUsersResponse;
  countryRankings?: CountryResponse;
  teamDetail?: TeamDetailResponse;
  score?: ScoreDetail;
  scoreUser?: User;
  beatmapScores?: { beatmapId: number; mode: string; response: BeatmapScoresResponse };
  roomEvents?: RoomEventsResponse;
}

const fetchPublicJson = async <T>(path: string): Promise<T | undefined> => {
  try {
    const response = await fetch(`${SERVER_API_BASE_URL}${path}`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(SSR_FETCH_TIMEOUT_MS),
      headers: { 'x-api-version': '20250913' },
    });
    return response.ok ? ((await response.json()) as T) : undefined;
  } catch {
    return undefined;
  }
};

export const fetchPublicPageSsrData = async (
  pathname: string
): Promise<PublicPageSsrData | null> => {
  if (pathname === '/rankings') {
    const [userRankings, countryRankings] = await Promise.all([
      fetchPublicJson<TopUsersResponse>('/api/v2/rankings/osu/performance?page=1'),
      fetchPublicJson<CountryResponse>('/api/v2/rankings/osu/country?page=1'),
    ]);
    return { pathname, userRankings, countryRankings };
  }

  const teamMatch = /^\/teams\/(\d+)$/.exec(pathname);
  if (teamMatch) {
    const teamDetail = await fetchPublicJson<TeamDetailResponse>(`/api/v2/team/${teamMatch[1]}/`);
    return { pathname, teamDetail };
  }

  const scoreMatch = /^\/scores\/(\d+)$/.exec(pathname);
  if (scoreMatch) {
    const score = await fetchPublicJson<ScoreDetail>(`/api/v2/scores/${scoreMatch[1]}`);
    const scoreUser = score
      ? await fetchPublicJson<User>(`/api/v2/users/${score.user_id}/${score.beatmap.mode}`)
      : undefined;
    return { pathname, score, scoreUser };
  }

  const roomEventsMatch = /^\/multiplayer\/rooms\/(\d+)\/events$/.exec(pathname);
  if (roomEventsMatch) {
    const roomEvents = await fetchPublicJson<RoomEventsResponse>(
      `/api/v2/rooms/${roomEventsMatch[1]}/events`
    );
    return { pathname, roomEvents };
  }

  return null;
};

export const fetchBeatmapScoresSsrData = async (
  pathname: string,
  beatmapset: Beatmapset | null
): Promise<PublicPageSsrData | null> => {
  if (!beatmapset) return null;

  const beatmapMatch = /^\/beatmaps\/(\d+)$/.exec(pathname);
  const beatmap =
    beatmapset.beatmaps.find((item) => item.id === Number(beatmapMatch?.[1])) ??
    beatmapset.beatmaps[0];
  if (!beatmap) return null;

  const mode = beatmap.mode || 'osu';
  const query = new URLSearchParams({ mode, type: 'global', limit: '50' });
  const response = await fetchPublicJson<BeatmapScoresResponse>(
    `/api/v2/beatmaps/${beatmap.id}/scores?${query}`
  );
  return response ? { pathname, beatmapScores: { beatmapId: beatmap.id, mode, response } } : null;
};
