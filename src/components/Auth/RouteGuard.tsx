import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { findRouteMeta } from '../../config/routeMeta';
import Spinner from '../primitives/Spinner';

/**
 * 路由守卫：只认 `config/routeMeta` 里的 `auth`。
 *
 * 放在 `Layout` 里包住 `<Outlet />`，被拦时整页不渲染，避免"先闪出内容再跳走"。
 * 带 `?redirect=` 回跳参数，登录后能回到原地址（`LoginPage` 只接受站内相对路径）。
 */
const RouteGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();
  const { isAuthenticated, isLoading } = useAuth();
  const meta = findRouteMeta(pathname);

  if (!meta?.auth) return <>{children}</>;

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Spinner size="lg" className="text-accent" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to={`/login?redirect=${encodeURIComponent(pathname)}`} replace />;
  }

  return <>{children}</>;
};

export default RouteGuard;
