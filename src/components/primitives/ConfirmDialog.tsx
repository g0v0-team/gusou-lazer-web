import { useId } from 'react';
import type { ReactNode } from 'react';
import { FiAlertTriangle, FiHelpCircle } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import Button from './Button';
import Modal from './Modal';
import { cn } from '../../utils/cn';

export interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  description?: ReactNode;
  /** 额外内容：高风险说明块、需要二次输入的东西 */
  children?: ReactNode;
  confirmLabel?: ReactNode;
  cancelLabel?: ReactNode;
  /** danger：破坏性操作（删除 / 移除 / 退出）；default：普通确认 */
  tone?: 'default' | 'danger';
  /** 提交中：按钮转圈，Esc 与点遮罩不再关闭 */
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * 全站唯一的"确认一下"对话框。
 */
export default function ConfirmDialog({
  open,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel,
  tone = 'default',
  loading = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const { t } = useTranslation();
  const base = useId().replace(/:/g, '');
  const titleId = `${base}-title`;
  const descId = `${base}-desc`;
  const isDanger = tone === 'danger';
  const Icon = isDanger ? FiAlertTriangle : FiHelpCircle;

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      describedBy={description ? descId : undefined}
      size="sm"
      locked={loading}
    >
      <div className="p-5">
        <div className="flex items-start gap-3 pr-8">
          <span
            aria-hidden
            className={cn(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
              isDanger ? 'bg-[var(--danger-soft)] text-danger' : 'bg-accent-soft text-accent'
            )}
          >
            <Icon className="h-5 w-5" />
          </span>
          <h2 id={titleId} className="pt-1 text-lg font-semibold leading-snug text-fg">
            {title}
          </h2>
        </div>

        {description && (
          /* 说明整行铺开、与标题左对齐（pl-12 = 36px 图标 + 12px 间距），
             塞在图标旁边的窄列里会被提前折行 */
          <div id={descId} className="mt-2 pl-12 text-sm leading-relaxed text-fg-muted">
            {description}
          </div>
        )}

        {children && <div className="mt-4">{children}</div>}

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            {cancelLabel ?? t('common.cancel')}
          </Button>
          <Button
            variant={isDanger ? 'danger' : 'primary'}
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel ?? t('common.confirm')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
