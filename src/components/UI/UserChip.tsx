import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Avatar from './Avatar';

interface UserChipProps {
  /** 用户 ID，缺失时不可点击 */
  userId?: number | null;
  username: string;
  avatarUrl?: string | null;
  avatarSize?: 'sm' | 'md' | 'lg';
  shape?: 'circle' | 'rounded';
  showAvatar?: boolean;
  showName?: boolean;
  className?: string;
  avatarClassName?: string;
  nameClassName?: string;
  /** 名字之后的内容，例如时间戳与徽章 */
  children?: React.ReactNode;
  /**
   * 纯头像形态。
   * 此时图标链接不进入 Tab 序列，语义由相邻的名字链接承载，避免同一目标被读两遍。
   */
  decorative?: boolean;
  /** 覆盖默认的查看资料提示 */
  title?: string;
  onNavigate?: () => void;
}

/**
 * 用户身份的统一渲染：头像与名字都指向资料页。
 */
const UserChip: React.FC<UserChipProps> = ({
  userId,
  username,
  avatarUrl,
  avatarSize = 'sm',
  shape = 'circle',
  showAvatar = true,
  showName = true,
  className = '',
  avatarClassName = '',
  nameClassName = '',
  children,
  decorative = false,
  title,
  onNavigate,
}) => {
  const { t } = useTranslation();
  const linkable = typeof userId === 'number' && Number.isFinite(userId) && userId > 0;
  const label = title ?? t('common.openProfile', { name: username });

  const content = (
    <>
      {showAvatar && (
        <Avatar
          userId={userId ?? undefined}
          username={username}
          avatarUrl={avatarUrl ?? undefined}
          size={avatarSize}
          shape={shape}
          className={avatarClassName}
        />
      )}
      {showName && <span className={`min-w-0 truncate ${nameClassName}`}>{username}</span>}
      {children}
    </>
  );

  const containerClass = `inline-flex min-w-0 items-center gap-1.5 ${className}`;

  if (!linkable) {
    return <span className={containerClass}>{content}</span>;
  }

  return (
    <Link
      to={`/users/${userId}`}
      onClick={onNavigate}
      title={label}
      aria-label={decorative || !showName ? label : undefined}
      aria-hidden={decorative || undefined}
      tabIndex={decorative ? -1 : undefined}
      className={`${containerClass} rounded-md transition-colors hover:text-accent`}
    >
      {content}
    </Link>
  );
};

export default UserChip;
