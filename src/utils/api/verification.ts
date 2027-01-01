import { api } from './client';
import { isPendingSessionError } from './apiError';
import type { PendingSessionErrorResponse } from './apiError';
import { getDeviceUUID } from '../deviceUUID';

export type VerificationError = PendingSessionErrorResponse;

export interface VerificationResponse {
  method: 'totp' | 'mail';
}

export interface ResendResponse {
  success: boolean;
  message: string;
}

export const verificationAPI = {
  // 验证会话
  verify: async (verificationKey: string): Promise<void> => {
    const formData = new URLSearchParams();
    formData.append('verification_key', verificationKey);

    // 获取设备UUID（异步）
    const deviceUUID = await getDeviceUUID();

    const response = await api.post('/api/v2/session/verify', formData, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-UUID': deviceUUID,
      },
    });

    return response.data;
  },

  // 重新发送验证码（邮箱）
  reissueCode: async (): Promise<ResendResponse> => {
    const response = await api.post('/api/v2/session/verify/reissue');
    return response.data;
  },

  // 切换到邮箱验证模式
  switchToMailFallback: async (): Promise<VerificationResponse> => {
    const response = await api.post('/api/v2/session/verify/mail-fallback');
    return response.data;
  },
};

// 检查错误是否为「会话待验证」，兼容中间件与依赖层的两种平铺响应
export const isVerificationError = (error: unknown): error is VerificationError => {
  return isPendingSessionError(error);
};

// 从错误中获取验证方法
export const getVerificationMethod = (error: unknown): 'totp' | 'mail' | null => {
  if (isVerificationError(error)) {
    return error.response.data.method;
  }
  return null;
};
