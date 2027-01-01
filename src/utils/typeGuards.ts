import { resolveApiError } from './api/apiError';

export const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null;
};

export const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === 'string') {
    return error;
  }

  return String(error);
};

/** 兼容旧调用：统一委托给 resolveApiError，保证文案解析规则一致 */
export const getApiErrorMessage = (error: unknown): string => {
  return resolveApiError(error).message;
};

export const getApiErrorStatus = (error: unknown): number | undefined => {
  if (!isRecord(error)) return undefined;
  const response = error.response;
  if (!isRecord(response)) return undefined;
  const status = response.status;
  return typeof status === 'number' ? status : undefined;
};

export const getApiErrorKey = (error: unknown): string | undefined => {
  if (!isRecord(error) || !isRecord(error.response) || !isRecord(error.response.data)) {
    return undefined;
  }
  const key = error.response.data.msg_key;
  return typeof key === 'string' ? key : undefined;
};
