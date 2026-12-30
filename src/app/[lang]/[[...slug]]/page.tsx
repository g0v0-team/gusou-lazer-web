import { cache } from 'react';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import NextApplication from '../../../components/NextApplication';
import StructuredData from '../../../components/StructuredData';
import { isSupportedLanguage } from '@/i18n/config';
import type { AppLanguages } from '@/i18n/resources';
import { fetchBeatmapsetsSsrPayload } from '@/utils/beatmapsetsSsrServer';
import { fetchUserPageSsrPayload } from '@/utils/userPageSsr';
import { fetchBeatmapScoresSsrData, fetchPublicPageSsrData } from '@/utils/publicPageSsr';
import {
  createPageMetadata,
  createStructuredData,
  isKnownApplicationPath,
} from '@/utils/seo';
import { fetchBeatmapsetSeoData } from '@/utils/seo';
import { AUTH_SESSION_COOKIE, fetchAuthenticatedUser } from '@/utils/authSessionServer';

type SearchParams = Record<string, string | string[] | undefined>;

interface ApplicationPageProps {
  params: Promise<{ lang: string; slug?: string[] }>;
  searchParams: Promise<SearchParams>;
}

const getAccessToken = cache(async (): Promise<string | undefined> => {
  const cookieStore = await cookies();
  return cookieStore.get(AUTH_SESSION_COOKIE)?.value;
});

const getUserPageData = cache(fetchUserPageSsrPayload);
const getBeatmapsetsData = cache(fetchBeatmapsetsSsrPayload);
const getBeatmapsetData = cache(fetchBeatmapsetSeoData);
const getPublicPageData = cache(fetchPublicPageSsrData);

const getPathname = (slug?: string[]): string =>
  slug?.length ? `/${slug.map(encodeURIComponent).join('/')}` : '/';

const getSearch = (searchParams: SearchParams): string => {
  const params = new URLSearchParams();

  Object.entries(searchParams).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      value.forEach((item) => params.append(key, item));
    } else if (value !== undefined) {
      params.set(key, value);
    }
  });

  const search = params.toString();
  return search ? `?${search}` : '';
};

const resolveSeoData = async (pathname: string, search: string, authorization?: string) => {
  const [userPayload, beatmapset] = await Promise.all([
    getUserPageData(`${pathname}${search}`),
    getBeatmapsetData(pathname, authorization),
  ]);

  return {
    user: userPayload && 'user' in userPayload ? userPayload.user : undefined,
    beatmapset: beatmapset ?? undefined,
  };
};

export const generateMetadata = async ({
  params,
  searchParams,
}: ApplicationPageProps): Promise<Metadata> => {
  const [{ lang, slug }, resolvedSearchParams, accessToken] = await Promise.all([
    params,
    searchParams,
    getAccessToken(),
  ]);
  if (!isSupportedLanguage(lang)) return {};

  const pathname = getPathname(slug);
  const search = getSearch(resolvedSearchParams);
  // 与 ApplicationPage 共用同一个 (pathname, accessToken) cache key，避免已登录用户重复拉取 beatmapset
  const seoData = await resolveSeoData(pathname, search, accessToken);
  return createPageMetadata(lang, pathname, seoData);
};

const ApplicationPage = async ({ params, searchParams }: ApplicationPageProps) => {
  const [{ lang, slug }, resolvedSearchParams, accessToken] = await Promise.all([
    params,
    searchParams,
    getAccessToken(),
  ]);
  if (!isSupportedLanguage(lang)) notFound();

  const language: AppLanguages = lang;
  const pathname = getPathname(slug);
  if (pathname === '/beatmaps') redirect(`/${language}/beatmapsets`);
  if (!isKnownApplicationPath(pathname)) notFound();

  const search = getSearch(resolvedSearchParams);
  const internalUrl = `${pathname}${search}`;
  const [userPayload, beatmapsetsPayload, seoData, initialUser, publicPage] = await Promise.all([
    getUserPageData(internalUrl),
    getBeatmapsetsData(internalUrl, accessToken),
    resolveSeoData(pathname, search, accessToken),
    accessToken ? fetchAuthenticatedUser(accessToken) : Promise.resolve(null),
    getPublicPageData(pathname),
  ]);
  const userPage = userPayload && 'user' in userPayload ? userPayload : null;
  const beatmapsets =
    beatmapsetsPayload && 'response' in beatmapsetsPayload ? beatmapsetsPayload : null;
  const beatmapPage = seoData.beatmapset
    ? await fetchBeatmapScoresSsrData(pathname, seoData.beatmapset)
    : null;

  return (
    <>
      <StructuredData data={createStructuredData(language, pathname, seoData)} />
      <NextApplication
        language={language}
        location={`/${language}${internalUrl === '/' ? '' : internalUrl}`}
        initialUser={initialUser}
        userPage={userPage}
        beatmapsets={beatmapsets}
        beatmapset={seoData.beatmapset ?? null}
        publicPage={publicPage ?? beatmapPage}
      />
    </>
  );
};

export default ApplicationPage;
