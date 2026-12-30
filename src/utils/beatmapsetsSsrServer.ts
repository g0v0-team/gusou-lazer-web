import type { BeatmapsetSearchResponse } from '@/types';
import { SERVER_API_BASE_URL } from '@/utils/api/baseUrl';
import type { BeatmapsetsSsrDocumentPayload } from './beatmapsetsSsr';
import {
  buildBeatmapsetSearchParamsFromUrl,
  hasPersonalBeatmapsetFilters,
} from './beatmapsetSearchParams';

const SSR_FETCH_TIMEOUT_MS = 3000;

const normalizeBeatmapsetsPath = (pathname: string): boolean => /^\/beatmapsets\/?$/.test(pathname);

const buildSearchUrl = (requestUrl: URL): string => {
  const searchParams = buildBeatmapsetSearchParamsFromUrl(requestUrl.searchParams);
  return `${SERVER_API_BASE_URL}/api/v2/beatmapsets/search?${searchParams.toString()}`;
};

const getSsrAuthorization = (authorization?: string): string | undefined => {
  const token = authorization?.trim() || process.env.BEATMAPSETS_SSR_ACCESS_TOKEN?.trim();
  if (!token) return undefined;
  return token.startsWith('Bearer ') ? token : `Bearer ${token}`;
};

export const fetchBeatmapsetsSsrPayload = async (
  url: string,
  authorization?: string
): Promise<BeatmapsetsSsrDocumentPayload | null> => {
  const requestUrl = new URL(url, 'http://localhost');
  if (!normalizeBeatmapsetsPath(requestUrl.pathname)) return null;
  if (hasPersonalBeatmapsetFilters(requestUrl.searchParams)) return null;

  try {
    const authorizationHeader = getSsrAuthorization(authorization);
    const searchUrl = buildSearchUrl(requestUrl);
    const headers = {
      'Content-Type': 'application/json',
      'x-api-version': '20250913',
      ...(authorizationHeader ? { Authorization: authorizationHeader } : {}),
    };
    let response = await fetch(
      searchUrl,
      authorizationHeader
        ? { headers, cache: 'no-store', signal: AbortSignal.timeout(SSR_FETCH_TIMEOUT_MS) }
        : {
            headers,
            next: { revalidate: 60 },
            signal: AbortSignal.timeout(SSR_FETCH_TIMEOUT_MS),
          }
    );
    if (response.status === 401 && authorizationHeader) {
      response = await fetch(searchUrl, {
        headers: {
          'Content-Type': 'application/json',
          'x-api-version': '20250913',
        },
        next: { revalidate: 60 },
        signal: AbortSignal.timeout(SSR_FETCH_TIMEOUT_MS),
      });
    }

    if (!response.ok) {
      return {
        route: {
          search: requestUrl.search,
        },
        error: {
          message: `HTTP ${response.status}`,
          status: response.status,
        },
      };
    }

    return {
      route: {
        search: requestUrl.search,
      },
      response: (await response.json()) as BeatmapsetSearchResponse,
      fetchedAt: new Date().toISOString(),
    };
  } catch (error) {
    return {
      route: {
        search: requestUrl.search,
      },
      error: {
        message: error instanceof Error ? error.message : 'Failed to fetch beatmapsets SSR payload',
      },
    };
  }
};
