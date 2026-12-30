import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  DEFAULT_LANGUAGE,
  getLanguageFromAcceptLanguage,
  isSupportedLanguage,
} from './i18n/config';
import { PRIVATE_PATHS } from './utils/seo/paths';

const LANGUAGE_COOKIE = 'app-language';
const AUTH_SESSION_COOKIE = 'g0v0_auth_session';
const CANONICAL_ORIGIN = 'https://osu.g0v0.top';
const REDIRECT_HOSTS = new Set(['lazer.g0v0.top', 'www.g0v0.top', 'g0v0.top']);

const getRequestHost = (request: NextRequest): string =>
  (request.headers.get('host') ?? request.nextUrl.host).split(':')[0].toLowerCase();

const isPrivateAppPath = (pathnameWithoutLang: string): boolean =>
  PRIVATE_PATHS.some((pattern) => pattern.test(pathnameWithoutLang));

export const proxy = (request: NextRequest) => {
  const host = getRequestHost(request);
  if (REDIRECT_HOSTS.has(host)) {
    const destination = new URL(
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
      CANONICAL_ORIGIN
    );
    return NextResponse.redirect(destination, 308);
  }

  const { pathname } = request.nextUrl;
  const pathLanguage = pathname.split('/')[1] ?? '';

  if (isSupportedLanguage(pathLanguage)) {
    const response = NextResponse.next();
    const currentCookie = request.cookies.get(LANGUAGE_COOKIE)?.value;
    const needsLanguageCookie = currentCookie !== pathLanguage;

    if (needsLanguageCookie) {
      response.cookies.set(LANGUAGE_COOKIE, pathLanguage, {
        maxAge: 60 * 60 * 24 * 365,
        path: '/',
        sameSite: 'lax',
      });
    }

    const strippedPath = pathname.slice(pathLanguage.length + 1) || '/';
    const hasAuthCookie = Boolean(request.cookies.get(AUTH_SESSION_COOKIE)?.value);
    const isCacheableMethod = request.method === 'GET' || request.method === 'HEAD';

    if (hasAuthCookie || isPrivateAppPath(strippedPath) || !isCacheableMethod) {
      response.headers.set('Cache-Control', 'private, no-store');
    } else if (!needsLanguageCookie) {
      response.headers.set(
        'Cache-Control',
        'public, max-age=0, s-maxage=60, stale-while-revalidate=300'
      );
    }

    return response;
  }

  const cookieLanguage = request.cookies.get(LANGUAGE_COOKIE)?.value;
  const language =
    cookieLanguage && isSupportedLanguage(cookieLanguage)
      ? cookieLanguage
      : getLanguageFromAcceptLanguage(request.headers.get('accept-language')) || DEFAULT_LANGUAGE;
  const redirectUrl = request.nextUrl.clone();
  redirectUrl.pathname = `/${language}${pathname === '/' ? '' : pathname}`;

  return NextResponse.redirect(redirectUrl);
};

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|assets|image|fonts|htj|favicon.ico|favicon.png|favicon.svg|lazer.ico|logo.png|logo.svg|g0v0.webp|default.jpg|vite.svg|robots.txt|sitemap.xml|manifest.webmanifest|.*\\..*).*)',
  ],
};
