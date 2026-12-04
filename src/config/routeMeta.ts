import type { ComponentType } from 'react';
import { FiHome, FiMusic, FiServer, FiTrendingUp, FiUsers } from 'react-icons/fi';

/**
 * 站内主路由的元信息。
 *
 * 导航显示与否、进页面要不要登录，都只在这里声明一次：
 * `Navbar` 读 `nav` / `auth` 决定显示什么，`RouteGuard` 读 `auth` 决定拦不拦。
 */
export interface AppRouteMeta {
  id: string;
  path: string;
  /** 主导航标签的 i18n key；不进导航的页面可以不给 */
  labelKey?: string;
  icon?: ComponentType<{ size?: number; className?: string }>;
  /** 是否出现在主导航 */
  nav: boolean;
  /** 是否要求登录 */
  auth: boolean;
  /** 动态路径的匹配规则；静态路径直接按 `path` 精确匹配 */
  match?: RegExp;
}

export const APP_ROUTES: readonly AppRouteMeta[] = [
  { id: 'home', path: '/', labelKey: 'nav.home', icon: FiHome, nav: true, auth: false },
  {
    id: 'rankings',
    path: '/rankings',
    labelKey: 'nav.rankings',
    icon: FiTrendingUp,
    nav: true,
    auth: false,
  },
  {
    id: 'beatmapsets',
    path: '/beatmapsets',
    labelKey: 'nav.beatmaps',
    icon: FiMusic,
    nav: true,
    auth: true,
  },
  { id: 'teams', path: '/teams', labelKey: 'nav.teams', icon: FiUsers, nav: true, auth: false },
  {
    id: 'howToJoin',
    path: '/how-to-join',
    labelKey: 'nav.join',
    icon: FiServer,
    nav: true,
    auth: false,
  },
  // 以下是进页面才需要登录的页面：不进主导航，但要走同一套守卫
  { id: 'settings', path: '/settings', nav: false, auth: true },
  { id: 'createTeam', path: '/teams/create', nav: false, auth: true },
  {
    id: 'editTeam',
    path: '/teams/:teamId/edit',
    nav: false,
    auth: true,
    match: /^\/teams\/\d+\/edit$/,
  },
];

/** 主导航条目，顺序即渲染顺序 */
export const NAV_ROUTES = APP_ROUTES.filter((route) => route.nav);

/** 当前地址对应的路由元信息；静态路径优先，再匹配动态路径 */
export const findRouteMeta = (pathname: string): AppRouteMeta | undefined =>
  APP_ROUTES.find((route) => route.path === pathname) ??
  APP_ROUTES.find((route) => route.match?.test(pathname));
