import React, { useState, useRef, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FiUser, FiLock, FiEye, FiEyeOff } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import { Turnstile } from '@marsidev/react-turnstile';
import type { TurnstileInstance } from '@marsidev/react-turnstile';
import { useAuth } from '../../hooks/useAuth';
import { Button, Input } from '../primitives';
import type { LoginForm as LoginFormType } from '../../types';

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '1x00000000000000000000AA'; // Test key by default

const LoginForm: React.FC = () => {
  const { login, isLoading } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [formData, setFormData] = useState<LoginFormType>({ username: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string>('');
  const turnstileRef = useRef<TurnstileInstance>(null);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.username || !formData.password) return;

    const loggedInUser = await login(formData.username, formData.password, turnstileToken);
    if (loggedInUser) {
      const redirect = searchParams.get('redirect');
      // 只允许站内相对路径，防止开放重定向
      if (redirect && redirect.startsWith('/') && !redirect.startsWith('//')) {
        navigate(redirect);
      } else {
        navigate(`/users/${loggedInUser.id}`);
      }
    } else {
      // Refresh turnstile on error
      if (turnstileRef.current) {
        turnstileRef.current.reset();
      }
    }
  };

  const handleTurnstileSuccess = useCallback((token: string) => {
    setTurnstileToken(token);
  }, []);

  const handleTurnstileError = useCallback(() => {
    setTurnstileToken('');
    if (turnstileRef.current) {
      turnstileRef.current.reset();
    }
  }, []);

  return (
    <div className="w-full max-w-md space-y-3">
      <div className="text-center">
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center">
          <img src="/logo.png" alt={t('common.brandAlt')} className="h-12 w-12 object-contain" />
        </div>
        <h1 className="text-xl font-semibold text-fg">{t('auth.login.title')}</h1>
        <p className="mt-1 text-sm text-fg-muted">{t('auth.login.subtitle')}</p>
      </div>

      <div className="rounded-lg border border-line bg-surface px-4 py-4 sm:px-6 sm:py-5">
        <form className="space-y-3" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="username" className="mb-1 block text-sm font-medium text-fg">
              {t('auth.login.usernameOrEmail')}
            </label>
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                <FiUser className="h-[18px] w-[18px] text-fg-subtle" />
              </div>
              <Input
                id="username"
                name="username"
                type="text"
                required
                className="pl-10"
                placeholder={t('auth.login.usernameOrEmailPlaceholder')}
                value={formData.username}
                onChange={handleInputChange}
                disabled={isLoading}
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="password" className="block text-sm font-medium text-fg">
                {t('auth.login.password')}
              </label>
              <Link
                to="/password-reset"
                className="text-xs font-medium text-accent hover:text-accent-hover"
              >
                {t('auth.login.forgotPassword')}
              </Link>
            </div>
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                <FiLock className="h-[18px] w-[18px] text-fg-subtle" />
              </div>
              <Input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                required
                className="pl-10 pr-10"
                placeholder={t('auth.login.passwordPlaceholder')}
                value={formData.password}
                onChange={handleInputChange}
                disabled={isLoading}
              />
              <button
                type="button"
                aria-label={showPassword ? t('auth.login.hidePassword') : t('auth.login.showPassword')}
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-fg-subtle hover:text-fg"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? (
                  <FiEyeOff className="h-[18px] w-[18px]" />
                ) : (
                  <FiEye className="h-[18px] w-[18px]" />
                )}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            fullWidth
            loading={isLoading}
            disabled={!formData.username || !formData.password || !turnstileToken}
          >
            {t('auth.login.submit')}
          </Button>

          <div className="flex justify-center">
            <Turnstile
              ref={turnstileRef}
              siteKey={TURNSTILE_SITE_KEY}
              onSuccess={handleTurnstileSuccess}
              onError={handleTurnstileError}
              onExpire={handleTurnstileError}
              options={{
                theme: 'auto',
                size: 'normal',
              }}
            />
          </div>

          <div className="text-center">
            <p className="text-sm text-fg-muted">
              {t('auth.login.noAccount')}{' '}
              <Link to="/register" className="font-medium text-accent hover:text-accent-hover">
                {t('auth.login.registerNow')}
              </Link>
            </p>
          </div>
        </form>
      </div>

      <div className="text-center">
        <p className="text-xs text-fg-subtle">{t('common.authAgreement')}</p>
      </div>
    </div>
  );
};

export default LoginForm;
