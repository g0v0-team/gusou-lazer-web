import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { User } from '../../types';
import { useAuth } from '../../hooks/useAuth';
import { FaEdit, FaUser } from 'react-icons/fa';
import ContentContainer from '../UI/ContentContainer';
import UserPageEditModal from './UserPageEditModal';
import ProfileSectionHeader from './ProfileSectionHeader';
import { Button, EmptyState } from '../primitives';
import BBCodeRenderer from '../BBCode/BBCodeRenderer';
import { parseBBCode } from '../../utils/bbcodeParser';

interface UserPageDisplayProps {
  user: User;
  onUserUpdate?: (user: User) => void;
  className?: string;
}

const UserPageDisplay: React.FC<UserPageDisplayProps> = ({
  user,
  onUserUpdate,
  className = '',
}) => {
  const { t } = useTranslation();
  const { user: currentUser } = useAuth();
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  // 本地解析器依赖 document，只能在浏览器端解析，避免 SSR 阶段报错
  const [parsedRawHtml, setParsedRawHtml] = useState('');
  // 从用户对象中获取页面内容
  const userPage = user.page;
  const pageHtml = userPage?.html?.trim() ? userPage.html : parsedRawHtml;

  // 移除图片边框的样式优化
  useEffect(() => {
    const style = document.createElement('style');
    style.textContent = `
      .user-page-content img {
        border: none !important;
        outline: none !important;
        max-width: 100%;
        height: auto;
      }
    `;
    document.head.appendChild(style);
    return () => {
      document.head.removeChild(style);
    };
  }, []);

  // 检查是否可以编辑（仅自己的页面）
  const canEdit = currentUser?.id === user.id;

  // 更健壮的内容检查：检查HTML或原始内容
  const hasContent =
    (userPage?.html && userPage.html.trim()) || (userPage?.raw && userPage.raw.trim());

  // 服务端未返回 HTML 时，用本地解析器补一份
  useEffect(() => {
    const raw = userPage?.raw ?? '';
    if (userPage?.html?.trim() || !raw.trim()) {
      setParsedRawHtml('');
      return;
    }
    setParsedRawHtml(parseBBCode(raw).html);
  }, [userPage?.html, userPage?.raw]);

  const handleEditClick = () => {
    setIsEditModalOpen(true);
  };

  const handleModalSave = (updatedUser: User) => {
    onUserUpdate?.(updatedUser);
  };

  // 没有内容的空状态
  if (!hasContent) {
    return (
      <div className={className}>
        <ProfileSectionHeader title={t('profile.userPage.title')} />

        {canEdit ? (
          <EmptyState
            className="min-h-[200px] md:min-h-[250px]"
            icon={FaEdit}
            title={t('profile.userPage.noContent')}
            action={
              <Button variant="profile" onClick={handleEditClick}>
                {t('profile.userPage.writeButton')}
              </Button>
            }
          />
        ) : (
          <EmptyState
            className="min-h-[200px] md:min-h-[250px]"
            icon={FaUser}
            title={`${user.username} ${t('profile.userPage.noContent')}`}
          />
        )}

        {/* 编辑模态框 */}
        <UserPageEditModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          user={user}
          onSave={handleModalSave}
        />
      </div>
    );
  }

  // 有内容的正常显示
  return (
    <div className={`${className} min-h-[250px] md:min-h-[300px]`}>
      {/* 头部标题和编辑按钮 */}
      <ProfileSectionHeader
        title={t('profile.userPage.title')}
        action={
          canEdit && (
            <Button
              variant="profile"
              size="sm"
              onClick={handleEditClick}
              leftIcon={<FaEdit className="h-3 w-3" />}
            >
              {t('profile.userPage.editButton')}
            </Button>
          )
        }
      />

      {/* 内容 */}
      <ContentContainer maxHeight={300} className="user-page-content">
        <div className="prose prose-sm dark:prose-invert max-w-none">
          {pageHtml ? (
            // 走 BBCodeRenderer 以获得折叠框、剧透条等交互
            <BBCodeRenderer html={pageHtml} />
          ) : (
            <div className="text-fg-subtle italic">{t('profile.userPage.processing')}</div>
          )}
        </div>
      </ContentContainer>

      {/* 编辑模态框 */}
      <UserPageEditModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        user={user}
        onSave={handleModalSave}
      />
    </div>
  );
};

export default UserPageDisplay;
