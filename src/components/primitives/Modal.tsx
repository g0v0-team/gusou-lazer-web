import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { FiX } from 'react-icons/fi';
import { cn } from '../../utils/cn';

export type ModalSize = 'sm' | 'md' | 'lg';

const SIZES: Record<ModalSize, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
};

/** 同时可能开着不止一层弹窗（例如确认框盖在设置弹窗上），
 *  用一个引用计数保证只有最后一个关闭时才恢复 body 滚动。 */
let bodyLockCount = 0;
let savedOverflow = '';
let savedPaddingRight = '';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  /** 可见标题元素的 id；没有可见标题时用 ariaLabel */
  labelledBy?: string;
  ariaLabel?: string;
  describedBy?: string;
  size?: ModalSize;
  /** 隐藏右上角关闭按钮（纯确认框走底部按钮就够，少一个可聚焦目标） */
  hideClose?: boolean;
  /** 提交中：Esc / 点遮罩 / 关闭按钮全部失效，避免请求发到一半被关掉 */
  locked?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * 模态框弹窗外壳。
 */
export default function Modal({
  open,
  onClose,
  labelledBy,
  ariaLabel,
  describedBy,
  size = 'md',
  hideClose = false,
  locked = false,
  className,
  children,
}: ModalProps) {
  const { t } = useTranslation();
  const [mounted, setMounted] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => setMounted(true), []);

  /* Esc 关闭 + Tab 循环：挂在 document 上，焦点在面板外时也能生效 */
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && !locked) {
        event.stopPropagation();
        onClose();
        return;
      }

      if (event.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;

      const focusable = panel.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [open, locked, onClose]);

  /* body 滚动锁：计数式，避免嵌套弹窗互相把 overflow 还原掉 */
  useEffect(() => {
    if (!open) return;
    if (bodyLockCount === 0) {
      savedOverflow = document.body.style.overflow;
      savedPaddingRight = document.body.style.paddingRight;
      /* 隐藏滚动条会把内容整体右移 15px 左右，补上等宽内边距避免"弹窗一开页面跳一下" */
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
      document.body.style.overflow = 'hidden';
      if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    bodyLockCount += 1;

    return () => {
      bodyLockCount -= 1;
      if (bodyLockCount === 0) {
        document.body.style.overflow = savedOverflow;
        document.body.style.paddingRight = savedPaddingRight;
      }
    };
  }, [open]);

  /* 打开时把焦点交给面板，关闭时还给触发按钮 */
  useEffect(() => {
    if (!open) return;
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const timer = window.setTimeout(() => panelRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(timer);
      restoreFocusRef.current?.focus?.();
    };
  }, [open]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-modal flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => !locked && onClose()}
            className="absolute inset-0 bg-[var(--overlay)] backdrop-blur-sm"
          />

          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            aria-label={labelledBy ? undefined : ariaLabel}
            aria-describedby={describedBy}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.15 }}
            onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => event.stopPropagation()}
            className={cn(
              'relative max-h-[90vh] w-full overflow-y-auto rounded-lg border border-line bg-card shadow-md focus:outline-none',
              SIZES[size],
              className
            )}
          >
            {!hideClose && (
              <button
                type="button"
                onClick={() => !locked && onClose()}
                disabled={locked}
                aria-label={t('common.close')}
                className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-md text-fg-subtle transition-colors hover:bg-surface-2 hover:text-fg disabled:opacity-50"
              >
                <FiX className="h-5 w-5" />
              </button>
            )}
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
