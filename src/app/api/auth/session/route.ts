import { NextResponse } from 'next/server';
import {
  AUTH_SESSION_COOKIE,
  fetchAuthenticatedUserRaw,
  getAuthSessionCookieOptions,
} from '@/utils/authSessionServer';

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
} as const;

const isSameOrigin = (request: Request): boolean => {
  const origin = request.headers.get('origin');
  return origin === null || origin === new URL(request.url).origin;
};

const getAccessToken = (body: unknown): string | null => {
  if (typeof body !== 'object' || body === null || !('accessToken' in body)) return null;

  const { accessToken } = body;
  return typeof accessToken === 'string' && accessToken.length > 0 && accessToken.length <= 4096
    ? accessToken
    : null;
};

export const POST = async (request: Request) => {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: 'Invalid origin' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const accessToken = getAccessToken(body);
  if (!accessToken) {
    return NextResponse.json(
      { error: 'Invalid access token' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const rawUserJson = await fetchAuthenticatedUserRaw(accessToken);
  if (!rawUserJson) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  // 直接拼接上游原始 JSON，避免在 Worker 中反序列化再重新序列化整个 User 对象
  const response = new NextResponse(`{"authenticated":true,"user":${rawUserJson}}`, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...NO_STORE_HEADERS,
    },
  });
  response.cookies.set(AUTH_SESSION_COOKIE, accessToken, getAuthSessionCookieOptions());
  return response;
};

export const DELETE = async (request: Request) => {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: 'Invalid origin' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const response = new NextResponse(null, { status: 204, headers: NO_STORE_HEADERS });
  response.cookies.set(AUTH_SESSION_COOKIE, '', { ...getAuthSessionCookieOptions(), maxAge: 0 });
  return response;
};
