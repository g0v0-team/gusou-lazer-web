'use client';

import NextTopLoader from 'nextjs-toploader';

type TopLoaderComponent = typeof NextTopLoader;

// nextjs-toploader 以 CJS __esModule 导出，在 Vite/Rolldown SSR 环境下 default 可能被包一层对象
const ResolvedTopLoader: TopLoaderComponent =
  typeof NextTopLoader === 'function'
    ? NextTopLoader
    : ((NextTopLoader as unknown as { default?: TopLoaderComponent }).default ?? NextTopLoader);

const TopLoader = () => (
  <ResolvedTopLoader
    color="var(--profile-color, #5ca9e5)"
    height={3}
    showSpinner={false}
    shadow="0 0 10px var(--profile-color, #5ca9e5), 0 0 5px var(--profile-color, #5ca9e5)"
    zIndex={1600}
  />
);

export default TopLoader;
