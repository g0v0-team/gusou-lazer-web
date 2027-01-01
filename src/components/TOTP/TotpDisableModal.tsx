import React, { useState } from 'react';
import { FiAlertTriangle } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { userAPI, resolveApiError } from '@/utils/api';
import { getApiErrorKey } from '@/utils/typeGuards';
import { Button, Field, Input, Modal } from '../primitives';

interface TotpDisableModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

/**
 * 关闭两步验证：确认框 + 一次性验证码。
 */
const TotpDisableModal: React.FC<TotpDisableModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const { t } = useTranslation();
  const [verificationCode, setVerificationCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string>('');

  // 禁用TOTP
  const handleDisableTotp = async () => {
    if (verificationCode.length !== 6) {
      setError(t('settings.totp.errors.invalidCodeLength', { length: 6 }));
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      await userAPI.totp.disable(verificationCode);
      toast.success(t('settings.totp.disableSuccess'));
      onSuccess();
      onClose();
    } catch (error: unknown) {
      console.error('TOTP禁用失败:', error);
      const msgKey = getApiErrorKey(error);
      if (
        msgKey === 'invalid_totp_or_backup_code' ||
        msgKey === 'invalid_totp_code' ||
        msgKey === 'invalid_totp_format'
      ) {
        setError(t('settings.totp.errors.invalidCode'));
      } else if (msgKey === 'too_many_failed_attempts') {
        setError(t('settings.totp.errors.tooManyAttempts'));
      } else {
        setError(resolveApiError(error, t('settings.totp.errors.disableFailed')).message);
      }
    } finally {
      setIsLoading(false);
    }
  };

  // 处理验证码输入
  const handleCodeInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, '').slice(0, 6);
    setVerificationCode(value);
    setError('');
  };

  const handleClose = () => {
    setVerificationCode('');
    setError('');
    onClose();
  };

  // 处理确认
  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    void handleDisableTotp();
  };

  return (
    <Modal
      open={isOpen}
      onClose={handleClose}
      ariaLabel={t('settings.totp.disableTitle')}
      locked={isLoading}
    >
      <form onSubmit={handleConfirm} className="p-5">
        <div className="flex items-start gap-3 pr-8">
          <span
            aria-hidden
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-(--danger-soft) text-danger"
          >
            <FiAlertTriangle className="h-5 w-5" />
          </span>
          <h2 className="pt-1 text-base font-semibold text-fg">
            {t('settings.totp.disableTitle')}
          </h2>
        </div>

        <p className="mt-4 rounded-md border border-line bg-(--danger-soft) p-3 text-sm leading-relaxed text-danger">
          {t('settings.totp.disableWarning')}
        </p>

        <Field
          label={t('settings.totp.enterCodeToDisable')}
          error={error || undefined}
          hint={t('settings.totp.disableCodeHint')}
          className="mt-4"
        >
          <Input
            type="text"
            value={verificationCode}
            onChange={handleCodeInputChange}
            placeholder="123456"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            className="h-11 text-center text-lg font-mono tracking-[0.4em] tabular-nums"
          />
        </Field>

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={handleClose} disabled={isLoading}>
            {t('common.cancel')}
          </Button>
          <Button
            type="submit"
            variant="danger"
            loading={isLoading}
            disabled={verificationCode.length !== 6}
          >
            {t('settings.totp.disableConfirm')}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default TotpDisableModal;
