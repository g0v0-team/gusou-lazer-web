import React, { useState, useEffect, useRef, useCallback, memo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiHome, FiTrendingUp, FiMusic, FiUsers, FiServer } from 'react-icons/fi';
import ThemeSelector from '../UI/ThemeSelector';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../hooks/useAuth';
import { useNotificationContext } from '../../contexts/useNotificationContext';
import { useMessageCenter } from '../../contexts/useMessageCenter';
import UserDropdown from '../UI/UserDropdown';
import Avatar from '../UI/Avatar';
import LanguageSelector from '../UI/LanguageSelector';
import NavbarActivity from './NavbarActivity';
import MobileMenuDropdown from './MobileMenuDropdown';
import type { NavItem } from '../../types';
import type { AppLanguages } from '../../i18n/resources';
import { createPageMetadata } from '../../utils/seo';

// 将 NavItem 组件提取并使用 memo 优化，防止不必要的重新渲染
const NavItem = memo<{ item: NavItem }>(({ item }) => {
  const [isHovered, setIsHovered] = useState(false);
  const [forceShowText, setForceShowText] = useState(false);
  const prevIsActiveRef = useRef<boolean | undefined>(undefined);
  const location = useLocation();
  const IconComponent = item.icon;
  const isActive =
    item.path === '/'
      ? location.pathname === item.path
      : location.pathname === item.path || location.pathname.startsWith(`${item.path}/`);

  // 文字显示逻辑：活跃时强制显示，或者悬停时显示
  const shouldShowText = isActive || forceShowText || isHovered;

  // 检测是否是路由切换导致的状态变化
  const isRouteChange =
    prevIsActiveRef.current !== undefined && prevIsActiveRef.current !== isActive;

  // 更新前一个活跃状态的引用
  useEffect(() => {
    prevIsActiveRef.current = isActive;
    // 如果变为活跃状态，强制显示文本
    if (isActive) {
      setForceShowText(true);
    } else {
      setForceShowText(false);
    }
  }, [isActive]);

  // 使用 useCallback 防止函数重新创建导致重新渲染
  const handleMouseEnter = useCallback(() => {
    setIsHovered(true);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setIsHovered(false);
  }, []);

  return (
    <motion.div
      animate={{
        scale: isActive ? 1 : 0.98,
        opacity: isActive ? 1 : 0.75,
      }}
      whileHover={{
        scale: 1,
        opacity: 1,
        transition: { duration: 0.2 },
      }}
      transition={{
        duration: 0.3,
        ease: 'easeOut',
      }}
      onHoverStart={handleMouseEnter}
      onHoverEnd={handleMouseLeave}
      className="relative flex-shrink-0"
    >
      <Link
        to={item.path}
        className={`relative flex items-center rounded-md font-medium text-sm transition-all duration-200 group ${
          isActive
            ? 'bg-accent-solid text-accent-fg'
            : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
        }`}
        style={{
          paddingLeft: '12px',
          paddingRight: shouldShowText ? '16px' : '12px',
          paddingTop: '8px',
          paddingBottom: '8px',
        }}
      >
        {/* 图标 */}
        {IconComponent && (
          <motion.div
            animate={{
              rotate: isHovered && !isActive ? 10 : 0,
            }}
            transition={{ type: 'spring', stiffness: 300 }}
            className="flex-shrink-0"
          >
            <IconComponent size={16} />
          </motion.div>
        )}

        {/* 文字伸缩效果 */}
        <motion.div
          className="overflow-hidden flex items-center"
          animate={{
            width: shouldShowText ? 'auto' : 0,
            marginLeft: shouldShowText ? 8 : 0,
          }}
          transition={{
            // 路由切换时不播放动画，只有悬停时才播放动画
            duration: isRouteChange ? 0 : 0.3,
            ease: [0.4, 0, 0.2, 1],
          }}
        >
          <motion.span
            className="whitespace-nowrap"
            animate={{
              opacity: shouldShowText ? 1 : 0,
              x: shouldShowText ? 0 : -10,
            }}
            transition={{
              // 路由切换时不播放动画，只有悬停时才播放动画
              duration: isRouteChange ? 0 : 0.25,
              delay: shouldShowText && !isActive && isHovered ? 0.1 : 0,
            }}
          >
            {item.title}
          </motion.span>
        </motion.div>

        {/* 活跃状态指示器 */}
        {isActive && (
          <motion.div
            className="absolute bottom-0 left-2 right-2 h-0.5 bg-white/50 rounded-full"
            layoutId="activeTabIndicator"
            transition={{ type: 'spring', stiffness: 500, damping: 30 }}
          />
        )}

        {/* 悬停效果背景 */}
        {!isActive && (
          <motion.div
            className="absolute inset-0 rounded-md bg-accent-soft"
            animate={{ opacity: isHovered ? 1 : 0 }}
            transition={{ duration: 0.2 }}
          />
        )}
      </Link>
    </motion.div>
  );
});

NavItem.displayName = 'NavItem';

// 语言选择菜单部分

const Navbar: React.FC = () => {
  const { user, isLoading, isAuthenticated, logout } = useAuth();
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const { openMessageCenter } = useMessageCenter();
  const initialPathnameRef = useRef(location.pathname);

  useEffect(() => {
    if (typeof document === 'undefined') return;

    const language: AppLanguages = i18n.resolvedLanguage === 'zh' ? 'zh' : 'en';
    const isBeatmapDetail = /^\/(?:beatmaps|beatmapsets)\/\d+$/.test(location.pathname);
    const isInitialBeatmapRender =
      initialPathnameRef.current === location.pathname && isBeatmapDetail;

    // 保留服务端为首屏谱面详情生成的精确标题；后续客户端切换使用通用详情标题。
    if (isInitialBeatmapRender) return;
    document.title = String(createPageMetadata(language, location.pathname).title ?? 'g0v0!');
  }, [i18n.resolvedLanguage, location.pathname]);
  // 通过全局通知上下文获取统一的 unreadCount
  let unreadCount: {
    total: number;
    team_requests: number;
    private_messages: number;
    friend_requests: number;
  } = { total: 0, team_requests: 0, private_messages: 0, friend_requests: 0 };
  let isConnected = false;
  let chatConnected = false;
  try {
    const ctx = useNotificationContext();
    unreadCount = ctx.unreadCount;
    isConnected = ctx.isConnected;
    chatConnected = ctx.chatConnected;
  } catch {
    // 如果 Provider 尚未包裹，不影响其它功能
  }

  // 综合连接状态：通知和聊天都需要连接
  const isFullyConnected = isConnected && chatConnected;
  //const location = useLocation();

  const navItems: NavItem[] = React.useMemo(
    () => [
      // 核心功能
      { path: '/', title: t('nav.home'), icon: FiHome },
      { path: '/rankings', title: t('nav.rankings'), icon: FiTrendingUp, requireAuth: true },
      { path: '/beatmapsets', title: t('nav.beatmaps'), icon: FiMusic, requireAuth: true },
      { path: '/teams', title: t('nav.teams'), icon: FiUsers, requireAuth: true },
      { path: '/how-to-join', title: t('nav.join'), icon: FiServer },
    ],
    [t]
  );

  const filteredNavItems = React.useMemo(
    () => navItems.filter((item) => !item.requireAuth || (item.requireAuth && isAuthenticated)),
    [navItems, isAuthenticated]
  );

  const handleLogout = useCallback(() => {
    logout();
  }, [logout]);

  return (
    <>
      {/* Desktop Navigation - Top */}
      <nav className="hidden md:block fixed top-0 left-0 right-0 z-nav px-4 lg:px-6 pt-0">
        <div
          className="max-w-7xl mx-auto backdrop-blur-xl shadow-lg rounded-b-2xl"
          style={{
            background: 'var(--navbar-bg)',
            border: '1px solid var(--border-color)',
          }}
        >
          <div className="px-4 md:px-6 lg:px-8">
            {/* 使用 grid 布局来确保导航项真正居中 */}
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center h-16 gap-2 md:gap-3 lg:gap-4">
              {/* Logo - Left */}
              <div className="flex items-center justify-start">
                <motion.div
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="flex items-center space-x-2 lg:space-x-3 group"
                >
                  <Link
                    to="/"
                    className="flex items-center space-x-2 lg:space-x-3 transition-transform duration-200"
                  >
                    <div className="relative">
                      <img
                        src="/logo.png"
                        alt={t('common.brandAlt')}
                        className="w-8 h-8 lg:w-9 lg:h-9 object-contain"
                      />
                      <motion.div
                        className="absolute inset-0 rounded-lg bg-accent-solid"
                        initial={{ opacity: 0 }}
                        whileHover={{ opacity: 0.2 }}
                        transition={{ duration: 0.2 }}
                      />
                    </div>
                    <span className="text-lg lg:text-xl font-bold text-accent">
                      {t('common.brandName')}
                    </span>
                  </Link>
                </motion.div>
              </div>

              {/* Navigation Links - Center (使用 auto 宽度真正居中) */}
              <div className="flex items-center justify-center">
                <div className="flex items-center gap-x-0.5 lg:gap-x-1">
                  {filteredNavItems.map((item) => (
                    <NavItem key={item.path} item={item} />
                  ))}
                </div>
              </div>

              {/* Right side actions */}
              <div className="flex items-center justify-end space-x-1.5 md:space-x-2 lg:space-x-3">
                {/* Language Selector - only show when not authenticated */}
                {!isLoading && !isAuthenticated && <LanguageSelector variant="desktop" />}

                {/* 聊天 + 通知：一个按钮两半，各自带未读 */}
                {!isLoading && isAuthenticated && (
                  <NavbarActivity
                    chatCount={unreadCount.private_messages}
                    notificationCount={Math.max(
                      unreadCount.total - unreadCount.private_messages,
                      0
                    )}
                    connected={isFullyConnected}
                    onOpenChat={() => openMessageCenter('channels')}
                    onOpenNotifications={() => openMessageCenter('notifications')}
                  />
                )}

                {/* Theme selector */}
                <ThemeSelector />

                {/* User actions */}
                {!isLoading && isAuthenticated && user ? (
                  <UserDropdown user={user} onLogout={handleLogout} />
                ) : (
                  !isLoading && (
                    <div className="flex items-center space-x-1.5 md:space-x-2 lg:space-x-3">
                      <motion.div
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        className="shrink-0"
                      >
                        <Link
                          to="/login"
                          className="whitespace-nowrap px-3 md:px-4 lg:px-5 py-2 md:py-2.5 text-xs md:text-sm font-medium rounded-lg border border-line text-fg hover:bg-surface-2 transition-all duration-200"
                        >
                          {t('nav.login')}
                        </Link>
                      </motion.div>
                      <motion.div
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        className="shrink-0"
                      >
                        <Link
                          to="/register"
                          className="whitespace-nowrap px-3 md:px-4 lg:px-5 py-2 md:py-2.5 text-xs md:text-sm font-medium rounded-lg bg-accent-solid text-accent-fg hover:bg-accent-solid-hover transition-all duration-200"
                        >
                          {t('nav.register')}
                        </Link>
                      </motion.div>
                    </div>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      </nav>

      {/* Mobile Header - Top */}
      <nav
        className="md:hidden fixed top-0 left-0 right-0 z-nav backdrop-blur-xl border-b shadow-sm"
        style={{
          background: 'var(--navbar-bg)',
          borderColor: 'var(--border-color)',
        }}
      >
        <div className="flex items-center justify-between px-4 py-3">
          {/* Logo */}
          <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
            <Link to="/" className="flex items-center space-x-3 group">
              <div className="relative">
                <img
                  src="/logo.png"
                  alt={t('common.brandAlt')}
                  className="w-8 h-8 object-contain"
                />
                <motion.div
                  className="absolute inset-0 rounded-lg bg-accent-solid"
                  initial={{ opacity: 0 }}
                  whileHover={{ opacity: 0.2 }}
                  transition={{ duration: 0.2 }}
                />
              </div>
              <span className="text-lg font-bold text-accent">{t('common.brandName')}</span>
            </Link>
          </motion.div>

          {/* Mobile actions */}
          <div className="flex items-center space-x-2">
            {/* User actions */}
            {!isLoading && isAuthenticated && user ? (
              <div className="flex items-center space-x-2">
                {/* User Avatar */}
                <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                  <Link
                    to={`/users/${user.id}`}
                    className="flex items-center p-1.5 rounded-md hover:bg-surface-2 transition-all duration-200"
                  >
                    <Avatar
                      userId={user.id}
                      username={user.username}
                      avatarUrl={user.avatar_url}
                      size="sm"
                    />
                  </Link>
                </motion.div>
              </div>
            ) : (
              !isLoading && (
                <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                  <Link
                    to="/login"
                    className="px-4 py-2 text-sm font-medium text-accent bg-accent-soft hover:bg-accent-soft-strong rounded-md transition-all duration-200"
                  >
                    {t('nav.login')}
                  </Link>
                </motion.div>
              )
            )}

            {/* Mobile menu dropdown */}
            <MobileMenuDropdown
              items={filteredNavItems}
              isAuthenticated={isAuthenticated}
              unreadCount={unreadCount}
              onLogout={handleLogout}
            />
          </div>
        </div>
      </nav>
    </>
  );
};

export default Navbar;
