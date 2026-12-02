import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { FaTimes, FaSave } from 'react-icons/fa';
import { AlertTriangle } from 'lucide-react';
import type { User } from '../../types';
import BBCodeEditor from './BBCodeEditor';
import type { BBCodeView } from './BBCodeEditor';
import { userAPI } from '../../utils/api';
import { useAuth } from '../../hooks/useAuth';
import { useMediaQuery } from '../../hooks/useMediaQuery';

interface UserPageEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  onSave: (updatedUser: User) => void;
}

const UserPageEditModal: React.FC<UserPageEditModalProps> = ({ isOpen, onClose, user, onSave }) => {
  const { t } = useTranslation();
  const { user: currentUser } = useAuth();
  const [content, setContent] = useState('');
  const [initialContent, setInitialContent] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  // 宽视口默认并排看预览，窄视口一次只放得下一块，默认落在编辑
  const isWide = useMediaQuery('(min-width: 1280px)');
  const [view, setView] = useState<BBCodeView>(() =>
    typeof window !== 'undefined' && window.matchMedia('(min-width: 1280px)').matches
      ? 'preview'
      : 'edit'
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const saveShortcutRef = useRef<() => void>(() => undefined);

  const dirty = content !== initialContent;
  const canSave = dirty && !isSaving;

  // 打开时载入原内容，同时把「初始值」记下来用于未保存判定
  useEffect(() => {
    if (!isOpen) return;
    const raw = user.page?.raw ?? '';
    setContent(raw);
    setInitialContent(raw);
    setConfirmOpen(false);
    setView(isWide ? 'preview' : 'edit');
  }, [isOpen, isWide, user.page?.raw]);

  const requestClose = useCallback(() => {
    if (isSaving) return;
    if (dirty) {
      setConfirmOpen(true);
      return;
    }
    onClose();
  }, [dirty, isSaving, onClose]);

  const handleSave = useCallback(async () => {
    if (!currentUser || currentUser.id !== user.id) return;

    setIsSaving(true);
    try {
      const response = await userAPI.updateUserPage(currentUser.id, content);

      // 尝试获取渲染后的HTML
      let html = '';
      if (response.html) {
        html = response.html;
      } else if (response.data?.html) {
        html = response.data.html;
      } else if (response.preview?.html) {
        html = response.preview.html;
      } else {
        // 如果没有HTML，尝试验证BBCode获取预览
        try {
          const validationResult = await userAPI.validateBBCode(content);
          if (validationResult.preview?.html) {
            html = validationResult.preview.html;
          }
        } catch (validationError) {
          console.warn('BBCode验证失败:', validationError);
          // 使用原始内容作为HTML（不理想但至少显示内容）
          html = content.replace(/\n/g, '<br>');
        }
      }

      const updatedUser = {
        ...user,
        page: {
          raw: content,
          html: html,
        },
      };

      // 先同步本地基线，避免关闭动画期间又判定为「有未保存」
      setInitialContent(content);
      onSave(updatedUser);
      onClose();
    } catch (error) {
      console.error('Save failed:', error);
    } finally {
      setIsSaving(false);
    }
  }, [content, currentUser, onClose, onSave, user]);

  saveShortcutRef.current = handleSave;

  // 锁滚动 + 键盘：Esc 逐层后退（先关确认框），Ctrl/Cmd+S 保存
  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (canSave) saveShortcutRef.current();
        return;
      }

      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      if (confirmOpen) {
        setConfirmOpen(false);
        return;
      }
      requestClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [canSave, confirmOpen, isOpen, requestClose]);

  const handleBackdropClick = (event: React.MouseEvent) => {
    if (event.target === event.currentTarget) requestClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-[100] flex items-stretch justify-center bg-black/45 backdrop-blur-[2px] sm:items-center sm:p-4 xl:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onMouseDown={handleBackdropClick}
          role="dialog"
          aria-modal="true"
          aria-label={t('profile.userPage.editTitle')}
        >
          <motion.div
            className="relative flex h-full max-h-full w-full min-w-0 flex-col overflow-hidden border-default bg-card shadow-2xl sm:h-[92vh] sm:max-h-[880px] sm:max-w-[1280px] sm:rounded-2xl sm:border"
            initial={{ opacity: 0, y: 16, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.985 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onMouseDown={(event) => event.stopPropagation()}
          >
            {/* 头部：标题 + 未保存徽标 + 关闭。视图切换统一收在工具栏里 */}
            <div className="flex h-14 flex-shrink-0 items-center justify-between gap-3 px-4 sm:h-[68px] sm:px-6">
              <div className="flex min-w-0 items-center gap-2.5">
                <h2 className="truncate text-base font-semibold text-text-primary sm:text-lg">
                  {t('profile.userPage.editTitle')}
                </h2>
                <AnimatePresence initial={false}>
                  {dirty && (
                    <motion.span
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      transition={{ duration: 0.15 }}
                      className="flex flex-shrink-0 items-center gap-1.5 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-400/10 dark:text-amber-300"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                      {t('profile.userPage.unsavedChanges')}
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>

              <button
                type="button"
                onClick={requestClose}
                title={t('common.close')}
                aria-label={t('common.close')}
                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-black/[0.05] hover:text-text-primary dark:hover:bg-white/[0.08]"
              >
                <FaTimes className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="min-h-0 min-w-0 flex-1">
              <BBCodeEditor
                value={content}
                onChange={setContent}
                placeholder={t('profile.userPage.placeholder')}
                maxLength={60000}
                view={{ value: view, onChange: setView }}
              />
            </div>

            {/* 底部操作区 */}
            <div className="flex flex-shrink-0 items-center justify-between gap-3 px-4 py-3 sm:px-6">
              <div className="ml-auto flex w-full gap-2 sm:w-auto">
                <button
                  type="button"
                  onClick={requestClose}
                  disabled={isSaving}
                  className="flex-1 rounded-lg border border-default px-4 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-black/[0.04] disabled:opacity-50 sm:flex-none dark:hover:bg-white/[0.06]"
                >
                  {t('profile.userPage.cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!canSave}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-osu-pink px-5 py-2 text-sm font-semibold text-white transition-all hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 sm:flex-none"
                >
                  {isSaving ? (
                    <>
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      {t('profile.userPage.saving')}
                    </>
                  ) : (
                    <>
                      <FaSave className="h-3.5 w-3.5" />
                      {t('profile.userPage.save')}
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 关闭前的确认：只在真有改动时出现 */}
            <AnimatePresence>
              {confirmOpen && (
                <motion.div
                  className="absolute inset-0 z-20 flex items-center justify-center bg-black/40 px-4 backdrop-blur-[1px]"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  onMouseDown={(event) => {
                    event.stopPropagation();
                    if (event.target === event.currentTarget) setConfirmOpen(false);
                  }}
                >
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: 8 }}
                    transition={{ duration: 0.16 }}
                    className="w-full max-w-sm rounded-xl border border-default bg-card p-5 shadow-2xl"
                  >
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
                        <AlertTriangle className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-text-primary">
                          {t('profile.userPage.discardTitle')}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                          {t('profile.userPage.confirmDiscard')}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmOpen(false)}
                        className="rounded-lg border border-default px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                      >
                        {t('profile.userPage.keepEditing')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmOpen(false);
                          onClose();
                        }}
                        className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700"
                      >
                        {t('profile.userPage.discardConfirm')}
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default UserPageEditModal;
