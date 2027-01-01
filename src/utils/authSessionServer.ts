import type { User } from '@/types';
import { SERVER_API_BASE_URL } from '@/utils/api/baseUrl';

export const AUTH_SESSION_COOKIE = 'g0v0_auth_session';
const SSR_FETCH_TIMEOUT_MS = 3000;

export const getAuthSessionCookieOptions = () => ({
  httpOnly: true,
  maxAge: 60 * 60 * 24 * 30,
  path: '/',
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
});

export const fetchAuthenticatedUserRaw = async (accessToken?: string): Promise<string | null> => {
  if (!accessToken) return null;

  try {
    const response = await fetch(`${SERVER_API_BASE_URL}/api/v2/me/`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(SSR_FETCH_TIMEOUT_MS),
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'x-api-version': '20250913',
      },
    });

    if (!response.ok) return null;
    const text = await response.text();
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? text : null;
  } catch {
    return null;
  }
};

export const fetchAuthenticatedUser = async (accessToken?: string): Promise<User | null> => {
  const raw = await fetchAuthenticatedUserRaw(accessToken);
  if (!raw) return null;

  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
};
