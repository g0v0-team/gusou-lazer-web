import axios from 'axios';
import type { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { getDeviceUUID } from '../deviceUUID';
import { clearServerAuthSession, syncServerAuthSession } from '../authSession';
import { isPendingSessionError } from './apiError';
import { API_BASE_URL } from './baseUrl';

export { API_BASE_URL } from './baseUrl';

// 只有明确的 token 失效类 401 才触发刷新队列；会话待验证/API Key/验证码失败等 401 不能刷新
const REFRESHABLE_401_KEYS = new Set(['not_authenticated', 'invalid_or_expired_token']);

const shouldAttemptTokenRefresh = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) return true;
  const response = (error as { response?: { data?: unknown } }).response;
  const data = response?.data;
  if (typeof data !== 'object' || data === null) return true;

  const record = data as { msg_key?: unknown; method?: unknown };
  if (typeof record.msg_key === 'string') return REFRESHABLE_401_KEYS.has(record.msg_key);
  // 没有 msg_key 但明确是会话验证相关响应（如 /session/verify 失败），不触发刷新
  if (record.method === 'totp' || record.method === 'mail') return false;
  return true;
};

const getHttpStatus = (error: unknown): number | undefined => {
  if (typeof error !== 'object' || error === null) return undefined;
  const response = (error as { response?: { status?: unknown } }).response;
  const status = response?.status;
  return typeof status === 'number' ? status : undefined;
};

// 只有服务端明确拒绝 refresh token（或本地没有 refresh token）才登出；
// 429 限流、5xx、408 与网络异常属于临时故障，保留会话并交给调用方提示
const shouldClearSessionOnRefreshFailure = (refreshError: unknown): boolean => {
  if (refreshError instanceof Error && refreshError.message === 'No refresh token available') {
    return true;
  }
  const status = getHttpStatus(refreshError);
  if (status === undefined) return false;
  if (status === 408 || status === 429 || status >= 500) return false;
  return status >= 400 && status < 500;
};

// 全局验证处理器，由 VerificationProvider 设置
let globalVerificationHandler: ((error: unknown) => boolean) | null = null;

export const setGlobalVerificationHandler = (handler: (error: unknown) => boolean) => {
  globalVerificationHandler = handler;
};

// 缓存清除工具函数
const clearAuthCache = () => {
  try {
    sessionStorage.removeItem('cached_user');
    sessionStorage.removeItem('cached_auth_status');
    sessionStorage.removeItem('cache_timestamp');
  } catch (error) {
    console.error('Failed to clear auth cache:', error);
  }
};

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'x-api-version': '20250913',
  },
  withCredentials: false, // 确保不发送cookies避免CORS问题
});

// Token 刷新相关状态
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value?: unknown) => void;
  reject: (reason?: unknown) => void;
}> = [];

// 处理等待队列
const processQueue = (error: Error | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve();
    }
  });

  failedQueue = [];
};

// 刷新 token 的函数
const refreshToken = async (): Promise<string> => {
  const refreshToken = localStorage.getItem('refresh_token');
  if (!refreshToken) {
    throw new Error('No refresh token available');
  }

  // 导入 CLIENT_CONFIG（延迟导入避免循环依赖）
  const { CLIENT_CONFIG } = await import('./config');

  const formData = new FormData();
  formData.append('grant_type', 'refresh_token');
  formData.append('client_id', CLIENT_CONFIG.web_client_id.toString());
  formData.append('client_secret', CLIENT_CONFIG.web_client_secret);
  formData.append('refresh_token', refreshToken);

  const deviceUUID = await getDeviceUUID();

  const response = await axios.post(`${API_BASE_URL}/oauth/token`, formData, {
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'x-api-version': '20250913',
      'X-UUID': deviceUUID,
    },
  });

  const { access_token, refresh_token: new_refresh_token } = response.data;

  // 更新 localStorage
  localStorage.setItem('access_token', access_token);
  localStorage.setItem('refresh_token', new_refresh_token);
  await syncServerAuthSession(access_token);

  return access_token;
};

api.interceptors.request.use(
  async (config) => {
    // 实例默认 Content-Type 是 application/json，axios 会把 FormData 序列化成 JSON（文件字段变成 {}），
    // 必须在 transformRequest 前移除，让浏览器补上带 boundary 的 multipart/form-data
    if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
      config.headers.delete('Content-Type');
    }

    const token = localStorage.getItem('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // 添加设备UUID到所有请求（使用异步获取）
    const deviceUUID = await getDeviceUUID();
    config.headers['X-UUID'] = deviceUUID;

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    // 首先检查是否是用户验证错误
    if (globalVerificationHandler && globalVerificationHandler(error)) {
      // 如果是验证错误且已处理，不需要进一步处理
      return Promise.reject(error);
    }

    // 会话待验证的 401 交给验证弹窗/调用方处理，不能走 token 刷新
    if (isPendingSessionError(error)) {
      return Promise.reject(error);
    }

    // 处理 401 错误（token 过期）
    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      shouldAttemptTokenRefresh(error)
    ) {
      const storedAccessToken = localStorage.getItem('access_token');
      const storedRefreshToken = localStorage.getItem('refresh_token');

      // 未登录用户访问公开页面时，接口可能仍会返回 401。此时不应尝试刷新或跳转登录页。
      if (!storedAccessToken && !storedRefreshToken) {
        return Promise.reject(error);
      }

      // 如果请求是刷新 token 的请求本身失败了，直接登出
      if (originalRequest.url?.includes('/oauth/token')) {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        void clearServerAuthSession();
        clearAuthCache(); // 清除缓存
        window.location.href = '/login';
        return Promise.reject(error);
      }

      if (isRefreshing) {
        // 如果正在刷新 token，将请求加入队列
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then(() => {
            // Token 刷新成功，重新发送请求
            const token = localStorage.getItem('access_token');
            if (token && originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${token}`;
            }
            return api(originalRequest);
          })
          .catch((err) => {
            return Promise.reject(err);
          });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const newToken = await refreshToken();

        // 更新原始请求的 token
        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
        }

        // 处理队列中的请求
        processQueue();

        // 重新发送原始请求
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(
          refreshError instanceof Error ? refreshError : new Error('Token refresh failed')
        );
        if (shouldClearSessionOnRefreshFailure(refreshError)) {
          // 刷新被服务端拒绝，清除本地会话并回到登录页
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
          void clearServerAuthSession();
          clearAuthCache();
          window.location.href = '/login';
        }
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);
