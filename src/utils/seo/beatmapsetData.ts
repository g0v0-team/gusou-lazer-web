import type { Beatmapset } from '@/types';
import { SERVER_API_BASE_URL } from '@/utils/api/baseUrl';

const SSR_FETCH_TIMEOUT_MS = 3000;

const getBeatmapEndpoint = (pathname: string): string | null => {
  const beatmapsetMatch = /^\/beatmapsets\/(\d+)$/.exec(pathname);
  if (beatmapsetMatch?.[1]) return `/api/v2/beatmapsets/${beatmapsetMatch[1]}`;

  const beatmapMatch = /^\/beatmaps\/(\d+)$/.exec(pathname);
  return beatmapMatch?.[1] ? `/api/v2/beatmapsets/lookup?beatmap_id=${beatmapMatch[1]}` : null;
};

const fetchBeatmapset = (endpoint: string, authorization?: string): Promise<Response> => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-api-version': '20250913',
  };
  if (authorization) {
    headers.Authorization = authorization.startsWith('Bearer ') ? authorization : `Bearer ${authorization}`;
  }

  return fetch(
    `${SERVER_API_BASE_URL}${endpoint}`,
    authorization
      ? { headers, cache: 'no-store', signal: AbortSignal.timeout(SSR_FETCH_TIMEOUT_MS) }
      : {
          headers,
          next: { revalidate: 300 },
          signal: AbortSignal.timeout(SSR_FETCH_TIMEOUT_MS),
        }
  );
};

export const fetchBeatmapsetSeoData = async (pathname: string, authorization?: string): Promise<Beatmapset | null> => {
  const endpoint = getBeatmapEndpoint(pathname);
  if (!endpoint) return null;

  try {
    let response = await fetchBeatmapset(endpoint, authorization);
    // 会话 token 可能已过期：401 时匿名重试，避免公开谱面页丢失 SEO 数据
    if (response.status === 401 && authorization) {
      response = await fetchBeatmapset(endpoint);
    }
    return response.ok ? ((await response.json()) as Beatmapset) : null;
  } catch {
    return null;
  }
};
