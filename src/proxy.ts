import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { DEFAULT_LANGUAGE, getLanguageFromAcceptLanguage, isSupportedLanguage } from './i18n/config';
import { PRIVATE_PATHS } from './utils/seo/paths';

const LANGUAGE_COOKIE = 'app-language';
const AUTH_SESSION_COOKIE = 'g0v0_auth_session';
const CANONICAL_ORIGIN = 'https://osu.g0v0.top';
const REDIRECT_HOSTS = new Set(['lazer.g0v0.top', 'www.g0v0.top', 'g0v0.top']);
const STATIC_PUBLIC_PATHS = new Set(['/', '/how-to-join']);

const getRequestHost = (request: NextRequest): string =>
  (request.headers.get('host') ?? request.nextUrl.host).split(':')[0].toLowerCase();

const isPrivateAppPath = (pathnameWithoutLang: string): boolean =>
  PRIVATE_PATHS.some((pattern) => pattern.test(pathnameWithoutLang));

// 只排除语言路由；主机名重定向必须先于这些排除执行，覆盖静态资源和 API 路径
const LANGUAGE_ROUTING_EXCLUDED_PREFIXES = [
  '/api',
  '/_next/static',
  '/_next/image',
  '/assets',
  '/image',
  '/fonts',
  '/htj',
];

const isLanguageRoutingPath = (pathname: string): boolean =>
  !pathname.includes('.') && !LANGUAGE_ROUTING_EXCLUDED_PREFIXES.some((prefix) => pathname.startsWith(prefix));

export const proxy = (request: NextRequest) => {
  const host = getRequestHost(request);
  if (REDIRECT_HOSTS.has(host)) {
    const destination = new URL(`${request.nextUrl.pathname}${request.nextUrl.search}`, CANONICAL_ORIGIN);
    return NextResponse.redirect(destination, 308);
  }

  const { pathname } = request.nextUrl;
  if (!isLanguageRoutingPath(pathname)) {
    return NextResponse.next();
  }

  const pathLanguage = pathname.split('/')[1] ?? '';

  if (isSupportedLanguage(pathLanguage)) {
    const response = NextResponse.next();
    const strippedPath = pathname.slice(pathLanguage.length + 1) || '/';
    const hasAuthCookie = Boolean(request.cookies.get(AUTH_SESSION_COOKIE)?.value);
    const isCacheableMethod = request.method === 'GET' || request.method === 'HEAD';

    // 不在 SSR 响应头写 Set-Cookie（客户端语言切换器已写入 document.cookie），
    // 确保匿名公开页可被 Cloudflare Edge Cache 与 BunnyCDN 正常缓存。
    if (hasAuthCookie || isPrivateAppPath(strippedPath) || !isCacheableMethod) {
      response.headers.set('Cache-Control', 'private, no-store');
    } else if (STATIC_PUBLIC_PATHS.has(strippedPath)) {
      response.headers.set('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=600');
    } else {
      response.headers.set('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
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
  matcher: ['/:path*'],
};
