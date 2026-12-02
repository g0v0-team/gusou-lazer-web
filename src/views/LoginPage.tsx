import React, { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import LoginForm from '../components/Auth/LoginForm';

const LoginPage: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const redirect = searchParams.get('redirect');
  // 只允许站内相对路径，防止开放重定向
  const safeRedirect = redirect && redirect.startsWith('/') && !redirect.startsWith('//');

  // Redirect if already authenticated
  useEffect(() => {
    if (isAuthenticated && user) {
      navigate(safeRedirect ? redirect : `/users/${user.id}`);
    }
  }, [isAuthenticated, user, navigate, redirect, safeRedirect]);

  return (
    <div className="flex min-h-[calc(100vh-var(--h-nav))] items-center justify-center bg-page px-4 py-10 sm:px-6 lg:px-8">
      <LoginForm />
    </div>
  );
};

export default LoginPage;
