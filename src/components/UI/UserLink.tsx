import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

interface UserLinkProps {
  userId: number;
  username: string;
  className?: string;
  /** 覆盖默认的查看资料提示 */
  title?: string;
  /** 导航前回调，弹层内用它关闭自身，避免留下锁滚动的遮罩 */
  onNavigate?: () => void;
  children?: React.ReactNode;
}

/** 纯文本形态的用户链接：只包文字，不带头像。需要头像时用 `UserChip`。 */
const UserLink: React.FC<UserLinkProps> = ({
  userId,
  username,
  className = '',
  title,
  onNavigate,
  children,
}) => {
  const { t } = useTranslation();

  return (
    <Link
      to={`/users/${userId}`}
      onClick={onNavigate}
      className={`hover:text-accent transition-colors duration-200 ${className}`}
      title={title ?? t('common.openProfile', { name: username })}
    >
      {children || username}
    </Link>
  );
};

export default UserLink;
