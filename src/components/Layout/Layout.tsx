import React, { Suspense, lazy } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar';
import UnofficialProjectNotice from '../UI/UnofficialProjectNotice';
import { Toaster } from 'react-hot-toast';
import { useAuth } from '../../hooks/useAuth';
import { NotificationProvider } from '@/contexts/NotificationContext';
import { MessageCenterProvider } from '@/contexts/MessageCenterContext';
import RouteGuard from '../Auth/RouteGuard';
import Spinner from '../primitives/Spinner';

const MessageCenterOverlay = lazy(() => import('../Chat/MessageCenterOverlay'));

const Layout: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  // 只有首页的 hero 需要钻到固定顶栏下面；其余页面一律由 --h-nav 提供精确偏移。
  // 改造前这里是 pt-[56px] md:pt-20，而顶栏实际是 56/64 —— 桌面端多出 16px 空白，
  // 且登录/注册页又各自写了 pt-16/20 再叠一次。
  const shouldApplyTopPadding = location.pathname !== '/';

  return (
    <NotificationProvider isAuthenticated={isAuthenticated} user={user}>
      <MessageCenterProvider>
        <div className="min-h-screen bg-page">
          <Navbar />
          <UnofficialProjectNotice />
          <main className={shouldApplyTopPadding ? 'pt-nav' : ''}>
            <RouteGuard>
              <Suspense
                fallback={
                  <div className="flex min-h-[60vh] items-center justify-center">
                    <Spinner size="lg" className="text-accent" />
                  </div>
                }
              >
                <Outlet />
              </Suspense>
            </RouteGuard>
          </main>
          <Toaster
            position="top-right"
            containerStyle={{
              top: '80px', // 在顶栏下面显示，顶栏高度约为64px，留一些间距
              right: '16px', // 右侧留一些边距
            }}
            toastOptions={{
              duration: 4000,
              style: {
                background: 'var(--surface-elevated)',
                color: 'var(--fg)',
                border: '1px solid var(--line)',
                borderRadius: '10px',
                boxShadow: '0 8px 24px rgba(10, 15, 20, 0.12)',
              },
              success: {
                iconTheme: {
                  primary: 'var(--accent)',
                  secondary: 'var(--surface-elevated)',
                },
              },
              error: {
                iconTheme: {
                  primary: 'var(--danger)',
                  secondary: 'var(--surface-elevated)',
                },
              },
            }}
          />
          {isAuthenticated && (
            <Suspense fallback={null}>
              <MessageCenterOverlay />
            </Suspense>
          )}
        </div>
      </MessageCenterProvider>
    </NotificationProvider>
  );
};

export default Layout;
