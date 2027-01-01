// Cloudflare Workers custom entry (inspired by kqhub.win / calabiyau-battle-records-web):
// - <1ms canonical host & root/unlocalized language redirects without invoking vinext
// - <1ms short-circuit for osu!stable (/web/*, /p/*, /d/*), backend APIs, and PHP/scanner paths
// - <1ms direct BFF handler for /api/auth/session without Next/vinext routing overhead
// - Strict route allowlist: only known Next.js/vinext routes reach handler.fetch()
// - Explicit Cloudflare Edge Cache (caches.default) + fail-closed Cache-Control policy
import handler from 'vinext/server/fetch-handler';
import {
  DEFAULT_LANGUAGE,
  getLanguageFromAcceptLanguage,
  isSupportedLanguage,
} from './src/i18n/config';
import { PRIVATE_PATHS, isKnownApplicationPath } from './src/utils/seo/paths';

interface CfExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

interface CfCacheStorage {
  default?: Cache;
}

interface WorkerEnv {
  ASSETS?: { fetch(request: Request): Promise<Response> };
  CF_VERSION_METADATA?: { id?: string };
  NEXT_PUBLIC_SITE_URL?: string;
  NEXT_PUBLIC_API_BASE_URL?: string;
  API_INTERNAL_BASE_URL?: string;
}

const LANGUAGE_COOKIE = 'app-language';
const AUTH_SESSION_COOKIE = 'g0v0_auth_session';
const CANONICAL_ORIGIN = 'https://osu.g0v0.top';
const REDIRECT_HOSTS = new Set(['lazer.g0v0.top', 'www.g0v0.top', 'g0v0.top']);

const METADATA_PATHS = new Set(['/robots.txt', '/sitemap.xml', '/manifest.webmanifest']);
const STATIC_PUBLIC_PATHS = new Set(['/', '/how-to-join']);
const RESTRICTIVE_CACHE = /(?:^|,)\s*(?:private|no-store|no-cache)(?:\s|=|,|$)/i;

// Non-frontend backend, osu!stable, and common scanner paths that must never hit vinext SSR.
const SHORT_CIRCUIT_PREFIXES = ['/web/', '/p/', '/d/', '/api/v1/', '/api/v2/', '/signalr/', '/wp-'];
const SHORT_CIRCUIT_PATTERN = /\.(?:php|asp|aspx|jsp|cgi|env|git|sql|bak)$/i;
const NO_CACHE_REQUEST_HEADERS = [
  'authorization',
  'rsc',
  'next-router-prefetch',
  'next-router-segment-prefetch',
  'next-router-state-tree',
  'next-action',
];

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'CDN-Cache-Control': 'private, no-store',
  'Cloudflare-CDN-Cache-Control': 'private, no-store',
} as const;

function parseCookies(cookieHeader: string | null): Map<string, string> {
  const cookies = new Map<string, string>();
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) cookies.set(key, val);
  }
  return cookies;
}

function getRequestHost(request: Request, url: URL): string {
  return (request.headers.get('host') ?? url.host).split(':')[0].toLowerCase();
}

function isShortCircuitPath(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  if (SHORT_CIRCUIT_PREFIXES.some((prefix) => lower.startsWith(prefix))) return true;
  if (lower === '/.env' || lower.startsWith('/.git') || lower.startsWith('/.well-known/vercel/')) {
    return true;
  }
  return SHORT_CIRCUIT_PATTERN.test(lower);
}

function isPrivateAppPath(pathnameWithoutLang: string): boolean {
  return PRIVATE_PATHS.some((pattern) => pattern.test(pathnameWithoutLang));
}

function stripLanguagePrefix(pathname: string): { lang: string; stripped: string } | null {
  const segments = pathname.split('/');
  const maybeLang = segments[1] ?? '';
  if (!isSupportedLanguage(maybeLang)) return null;
  const rest = pathname.slice(maybeLang.length + 1) || '/';
  return { lang: maybeLang, stripped: rest };
}

function cheapNotFound(request: Request): Response {
  return new Response(request.method === 'HEAD' ? null : 'Not Found', {
    status: 404,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
      'CDN-Cache-Control': 'public, max-age=60',
      'Cloudflare-CDN-Cache-Control': 'public, max-age=60',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function pickLanguage(request: Request, cookies: Map<string, string>): string {
  const cookieLang = cookies.get(LANGUAGE_COOKIE);
  if (cookieLang && isSupportedLanguage(cookieLang)) return cookieLang;
  return getLanguageFromAcceptLanguage(request.headers.get('accept-language')) || DEFAULT_LANGUAGE;
}

function isAllowedOrigin(request: Request, url: URL, env: WorkerEnv): boolean {
  const origin = request.headers.get('origin');
  if (origin === null) return true;
  if (origin === url.origin) return true;
  const canonicalOrigin = (env.NEXT_PUBLIC_SITE_URL || CANONICAL_ORIGIN).replace(/\/$/, '');
  return origin === canonicalOrigin || origin === 'https://lazer.g0v0.top';
}

function buildAuthCookie(value: string, maxAge: number, isHttps: boolean): string {
  const parts = [
    `${AUTH_SESSION_COOKIE}=${value}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${maxAge}`,
    'SameSite=Lax',
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

async function handleAuthSession(request: Request, url: URL, env: WorkerEnv): Promise<Response> {
  if (!isAllowedOrigin(request, url, env)) {
    return Response.json({ error: 'Invalid origin' }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const isHttps = url.protocol === 'https:';

  if (request.method === 'DELETE') {
    const headers = new Headers(NO_STORE_HEADERS);
    headers.append('Set-Cookie', buildAuthCookie('', 0, isHttps));
    return new Response(null, { status: 204, headers });
  }

  if (request.method !== 'POST') {
    return Response.json(
      { error: 'Method Not Allowed' },
      { status: 405, headers: { ...NO_STORE_HEADERS, Allow: 'POST, DELETE' } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: 'Invalid request body' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const accessToken =
    typeof body === 'object' &&
    body !== null &&
    'accessToken' in body &&
    typeof (body as { accessToken?: unknown }).accessToken === 'string' &&
    (body as { accessToken: string }).accessToken.length > 0 &&
    (body as { accessToken: string }).accessToken.length <= 4096
      ? (body as { accessToken: string }).accessToken
      : null;

  if (!accessToken) {
    return Response.json(
      { error: 'Invalid access token' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const apiBase = (
    env.API_INTERNAL_BASE_URL?.trim() ||
    env.NEXT_PUBLIC_API_BASE_URL?.trim() ||
    'https://lazer-api.g0v0.top'
  ).replace(/\/$/, '');

  let rawUserJson: string | null = null;
  try {
    const upstream = await fetch(`${apiBase}/api/v2/me/`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'x-api-version': '20250913',
      },
    });
    if (upstream.ok) {
      const text = await upstream.text();
      const parsed: unknown = JSON.parse(text);
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        rawUserJson = text;
      }
    }
  } catch {
    rawUserJson = null;
  }

  if (!rawUserJson) {
    return Response.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    ...NO_STORE_HEADERS,
  });
  headers.append('Set-Cookie', buildAuthCookie(accessToken, 60 * 60 * 24 * 30, isHttps));

  return new Response(`{"authenticated":true,"user":${rawUserJson}}`, {
    status: 200,
    headers,
  });
}

function getPublicCacheTtl(pathname: string, strippedPath: string | null): number {
  if (METADATA_PATHS.has(pathname)) return 3600;
  if (strippedPath && STATIC_PUBLIC_PATHS.has(strippedPath)) return 300;
  return 60;
}

function canUseEdgeCache(
  request: Request,
  cookies: Map<string, string>,
  strippedPath: string | null
): boolean {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false;
  if (strippedPath !== null && isPrivateAppPath(strippedPath)) return false;
  if (cookies.has(AUTH_SESSION_COOKIE)) return false;
  if (NO_CACHE_REQUEST_HEADERS.some((name) => request.headers.has(name))) return false;
  return true;
}

function buildCacheKey(url: URL, env: WorkerEnv): Request {
  const version = env.CF_VERSION_METADATA?.id?.slice(0, 12) || 'v1';
  const cacheUrl = new URL(`/${version}${url.pathname}${url.search}`, 'https://__edge-cache.g0v0.top');
  return new Request(cacheUrl.toString(), { method: 'GET' });
}

function finalizeResponse(
  response: Response,
  allowPublicCache: boolean,
  ttl: number,
  cacheStatus?: 'HIT' | 'MISS' | 'BYPASS'
): Response {
  const headers = new Headers(response.headers);
  const isSafePublic =
    allowPublicCache &&
    response.status === 200 &&
    !headers.has('Set-Cookie') &&
    !headers.has('Content-Range') &&
    !RESTRICTIVE_CACHE.test(headers.get('Cache-Control') ?? '');

  if (isSafePublic && ttl > 0) {
    const swr = ttl >= 300 ? 600 : 300;
    headers.set('Cache-Control', `public, max-age=0, s-maxage=${ttl}, stale-while-revalidate=${swr}`);
    headers.set('CDN-Cache-Control', `public, max-age=${ttl}`);
    headers.set('Cloudflare-CDN-Cache-Control', `public, max-age=${ttl}`);
  } else {
    headers.set('Cache-Control', 'private, no-store');
    headers.set('CDN-Cache-Control', 'private, no-store');
    headers.set('Cloudflare-CDN-Cache-Control', 'private, no-store');
  }

  if (cacheStatus) headers.set('X-Worker-Cache', cacheStatus);

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

const worker = {
  async fetch(request: Request, env: WorkerEnv, ctx: CfExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const host = getRequestHost(request, url);

    // 1. Canonical host redirect (<1ms)
    if (REDIRECT_HOSTS.has(host)) {
      const dest = new URL(`${url.pathname}${url.search}`, CANONICAL_ORIGIN);
      return new Response(null, {
        status: 308,
        headers: {
          Location: dest.toString(),
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    const { pathname, search } = url;
    const redirectOrigin = host === 'osu-origin.g0v0.top' ? CANONICAL_ORIGIN : url.origin;

    // 2. Instant short-circuit for osu!stable (/web/*, /p/*, /d/*), backend APIs, PHP & scanners (<1ms)
    if (isShortCircuitPath(pathname)) {
      return cheapNotFound(request);
    }

    // 3. Hot BFF endpoint /api/auth/session handled directly without vinext routing (<1ms)
    if (pathname === '/api/auth/session') {
      return handleAuthSession(request, url, env);
    }

    // 4. Legacy password-reset redirect (<1ms)
    if (pathname === '/home/password-reset') {
      const cookies = parseCookies(request.headers.get('cookie'));
      const lang = pickLanguage(request, cookies);
      return new Response(null, {
        status: 307,
        headers: { Location: `${redirectOrigin}/${lang}/password-reset${search}`, ...NO_STORE_HEADERS, Vary: 'Cookie, Accept-Language' },
      });
    }

    // 5. Normalize trailing slashes (except root) to match Next.js default trailingSlash behavior (<1ms)
    if (
      pathname.length > 1 &&
      pathname.endsWith('/') &&
      (request.method === 'GET' || request.method === 'HEAD')
    ) {
      const normalizedPath = pathname.replace(/\/+$/, '') || '/';
      return new Response(null, {
        status: 308,
        headers: {
          Location: `${redirectOrigin}${normalizedPath}${search}`,
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    const localized = stripLanguagePrefix(pathname);

    // 6. Localized shortcuts (/en/home/password-reset, /en/beatmaps) (<1ms)
    if (localized) {
      if (localized.stripped === '/home/password-reset') {
        return new Response(null, {
          status: 307,
          headers: { Location: `${redirectOrigin}/${localized.lang}/password-reset${search}`, 'Cache-Control': 'public, max-age=3600' },
        });
      }
      if (localized.stripped === '/beatmaps') {
        return new Response(null, {
          status: 307,
          headers: { Location: `${redirectOrigin}/${localized.lang}/beatmapsets${search}`, 'Cache-Control': 'public, max-age=3600' },
        });
      }
    }

    // 7. Unlocalized legacy /beatmaps alias -> language-prefixed beatmapsets (<1ms)
    if (!localized && pathname === '/beatmaps') {
      const cookies = parseCookies(request.headers.get('cookie'));
      const lang = pickLanguage(request, cookies);
      return new Response(null, {
        status: 307,
        headers: {
          Location: `${redirectOrigin}/${lang}/beatmapsets${search}`,
          ...NO_STORE_HEADERS,
          Vary: 'Cookie, Accept-Language',
        },
      });
    }

    const isMetadata = METADATA_PATHS.has(pathname);
    const isKnownLocalized = localized !== null && isKnownApplicationPath(localized.stripped);

    // 8. Root '/' and unlocalized known paths -> <1ms language redirect
    if (!isMetadata && !localized && isKnownApplicationPath(pathname)) {
      const cookies = parseCookies(request.headers.get('cookie'));
      const lang = pickLanguage(request, cookies);
      return new Response(null, {
        status: 307,
        headers: {
          Location: `${redirectOrigin}/${lang}${pathname === '/' ? '' : pathname}${search}`,
          ...NO_STORE_HEADERS,
          Vary: 'Cookie, Accept-Language',
        },
      });
    }

    // 9. Strict route allowlist: unknown paths check static ASSETS or return cheap 404 (<1ms)
    if (!isMetadata && !isKnownLocalized) {
      if ((request.method === 'GET' || request.method === 'HEAD') && env.ASSETS) {
        const asset = await env.ASSETS.fetch(request);
        if (asset.status !== 404) return asset;
      }
      return cheapNotFound(request);
    }

    // 10. Cloudflare Edge Cache (caches.default) for anonymous public GET/HEAD requests
    const cookies = parseCookies(request.headers.get('cookie'));
    const cacheable = canUseEdgeCache(request, cookies, localized?.stripped ?? null);
    const ttl = getPublicCacheTtl(pathname, localized?.stripped ?? null);

    if (cacheable) {
      const cache = (caches as unknown as CfCacheStorage).default;
      const cacheKey = buildCacheKey(url, env);
      if (cache) {
        const cached = await cache.match(cacheKey);
        if (cached) {
          const hitHeaders = new Headers(cached.headers);
          const swr = ttl >= 300 ? 600 : 300;
          hitHeaders.set('Cache-Control', `public, max-age=0, s-maxage=${ttl}, stale-while-revalidate=${swr}`);
          hitHeaders.set('X-Worker-Cache', 'HIT');
          return new Response(request.method === 'HEAD' ? null : cached.body, {
            status: cached.status,
            statusText: cached.statusText,
            headers: hitHeaders,
          });
        }
      }

      const rawResponse = await handler.fetch(request, env, ctx);
      const finalResponse = finalizeResponse(rawResponse, true, ttl, 'MISS');

      if (
        request.method === 'GET' &&
        cache &&
        finalResponse.status === 200 &&
        !RESTRICTIVE_CACHE.test(finalResponse.headers.get('Cache-Control') ?? '')
      ) {
        ctx.waitUntil(cache.put(cacheKey, finalResponse.clone()));
      }

      return request.method === 'HEAD'
        ? new Response(null, {
            status: finalResponse.status,
            statusText: finalResponse.statusText,
            headers: finalResponse.headers,
          })
        : finalResponse;
    }

    // 11. Private / authenticated / non-GET requests -> vinext with fail-closed no-store
    const rawResponse = await handler.fetch(request, env, ctx);
    return finalizeResponse(rawResponse, false, 0, 'BYPASS');
  },
};

export default worker;
