import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // 首页特性卡片用 next/image 加载 /image/ui/*.svg，SVG 不走白名单会被优化器拒掉（400）
  images: {
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
  },
  compiler: {
    removeConsole: {
      exclude: ['error', 'warn'],
    },
  },
  poweredByHeader: false,
  reactStrictMode: true,
  // osu!lazer 客户端登录面板的“忘记密码”会打开 `${WebsiteUrl}/home/password-reset`
  // （g0v0-server 的 redirect_router 也会把该路径 301 到 frontend_url 的同名路径），
  // 这里统一收敛到实际的重置页，并保留 query。
  async redirects() {
    return [
      {
        source: '/home/password-reset',
        destination: '/password-reset',
        permanent: false,
      },
      {
        source: '/:lang(en|zh)/home/password-reset',
        destination: '/:lang/password-reset',
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
