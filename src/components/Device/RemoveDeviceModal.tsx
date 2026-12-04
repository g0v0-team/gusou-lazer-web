import React from 'react';
import { useTranslation } from 'react-i18next';
import ConfirmDialog from '../primitives/ConfirmDialog';

interface RemoveDeviceModalProps {
  isOpen: boolean;
  isRemoving: boolean;
  deviceName: string;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  confirmText: string;
  warningText: string;
}

/**
 * 移除设备 / 会话的确认框。
 */
const RemoveDeviceModal: React.FC<RemoveDeviceModalProps> = ({
  isOpen,
  isRemoving,
  deviceName,
  onClose,
  onConfirm,
  title,
  confirmText,
  warningText,
}) => {
  const { t } = useTranslation();

  return (
    <ConfirmDialog
      open={isOpen}
      onClose={onClose}
      onConfirm={onConfirm}
      loading={isRemoving}
      tone="danger"
      title={title}
      description={<span className="font-medium text-fg">{deviceName}</span>}
      confirmLabel={confirmText}
      cancelLabel={t('common.cancel')}
    >
      <p className="rounded-md border border-line bg-[var(--danger-soft)] p-3 text-sm leading-relaxed text-danger">
        {warningText}
      </p>
    </ConfirmDialog>
  );
};

export default RemoveDeviceModal;
