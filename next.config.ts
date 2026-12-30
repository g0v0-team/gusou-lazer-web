import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // 静态 SVG / 图片直接走 Cloudflare Static Assets（0ms Worker CPU），不经 /_next/image 代理
  images: {
    unoptimized: true,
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
  async headers() {
    return [
      {
        source: '/api/:path*',
        headers: [{ key: 'Cache-Control', value: 'private, no-store' }],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Access-Control-Allow-Headers', value: 'content-type' },
          { key: 'Access-Control-Allow-Methods', value: 'DELETE,PUT,POST,GET,OPTIONS' },
        ],
      },
    ];
  },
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
