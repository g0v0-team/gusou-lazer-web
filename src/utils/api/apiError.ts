import { t } from '../i18n';

export type ApiErrorSource =
  'msg_key' | 'backend_message' | 'status' | 'network' | 'error' | 'fallback';

export interface ApiErrorInfo {
  message: string;
  status?: number;
  msgKey?: string;
  retryAfterSeconds?: number;
  source: ApiErrorSource;
}

const STATUS_MESSAGE_KEYS: Record<number, string> = {
  400: 'errors.status_400',
  401: 'errors.status_401',
  403: 'errors.status_403',
  404: 'errors.status_404',
  408: 'errors.status_408',
  409: 'errors.status_409',
  413: 'errors.status_413',
  422: 'errors.status_422',
};

const VALIDATION_LOC_PREFIXES = new Set(['body', 'query', 'path', 'header', 'cookie']);

// 后端用 details.error 覆盖具体原因时，msg_key 仍是泛化的 invalid_request
const GENERIC_INVALID_REQUEST = 'invalid_request';
const INVALID_REQUEST_FALLBACK = 'Invalid request';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const asNonEmptyString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const localize = (key: string, options?: Record<string, unknown>): string | undefined => {
  const localized = t(key, options);
  return localized && localized !== key ? localized : undefined;
};

const parseRetryAfterSeconds = (value: unknown): number | undefined => {
  const text = asNonEmptyString(value) ?? (typeof value === 'number' ? String(value) : undefined);
  if (!text) return undefined;

  if (/^\d+$/.test(text)) {
    const seconds = Number(text);
    return seconds > 0 ? seconds : undefined;
  }

  const retryAt = Date.parse(text);
  if (Number.isNaN(retryAt)) return undefined;
  const seconds = Math.ceil((retryAt - Date.now()) / 1000);
  return seconds > 0 ? seconds : undefined;
};

const readRetryAfterSeconds = (headers: unknown): number | undefined => {
  if (!isRecord(headers)) return undefined;

  const get = headers.get;
  if (typeof get === 'function') {
    try {
      const parsed = parseRetryAfterSeconds(
        (get as (name: string) => unknown).call(headers, 'retry-after')
      );
      if (parsed !== undefined) return parsed;
    } catch {
      // 某些 headers 实现不支持 get，继续走属性读取
    }
  }

  return parseRetryAfterSeconds(headers['retry-after'] ?? headers['Retry-After']);
};

// FastAPI 的 RequestValidationError 会把 pydantic 错误列表 JSON 字符串塞进 error 字段
const extractValidationFields = (errorText: string): string[] | undefined => {
  if (!errorText.startsWith('[')) return undefined;

  let parsed: unknown;
  try {
    parsed = JSON.parse(errorText);
  } catch {
    return undefined;
  }
  if (!Array.isArray(parsed)) return undefined;

  const fields: string[] = [];
  for (const item of parsed) {
    if (!isRecord(item) || !Array.isArray(item.loc)) continue;
    const parts = item.loc
      .map((part) => (typeof part === 'string' || typeof part === 'number' ? String(part) : ''))
      .filter((part) => part.length > 0 && !VALIDATION_LOC_PREFIXES.has(part));
    if (parts.length > 0) fields.push(parts.join('.'));
  }

  return Array.from(new Set(fields));
};

const resolveStatusMessage = (
  status: number | undefined,
  retryAfterSeconds: number | undefined
): string | undefined => {
  if (status === undefined) return undefined;

  if (status === 429) {
    if (retryAfterSeconds !== undefined) {
      const withRetry = localize('errors.rate_limited_retry', { seconds: retryAfterSeconds });
      if (withRetry) return withRetry;
    }
    return localize('errors.rate_limited');
  }

  if (status >= 500) return localize('errors.server_error');

  const key = STATUS_MESSAGE_KEYS[status];
  return key ? localize(key) : undefined;
};

const getPendingMethod = (data: Record<string, unknown>): 'totp' | 'mail' | undefined => {
  const method = data.method;
  return method === 'totp' || method === 'mail' ? method : undefined;
};

export const resolveApiError = (error: unknown, fallbackMessage?: string): ApiErrorInfo => {
  const fallback = fallbackMessage ?? t('errors.unknown');

  if (!isRecord(error)) {
    const text = asNonEmptyString(error);
    return text ? { message: text, source: 'error' } : { message: fallback, source: 'fallback' };
  }

  const response = isRecord(error.response) ? error.response : undefined;
  const status = response && typeof response.status === 'number' ? response.status : undefined;
  const data = response && isRecord(response.data) ? response.data : undefined;
  const retryAfterSeconds = readRetryAfterSeconds(response?.headers);
  const msgKey = data ? asNonEmptyString(data.msg_key) : undefined;
  const base = { status, msgKey, retryAfterSeconds };

  const rawError = data ? asNonEmptyString(data.error) : undefined;
  const validationFields = rawError ? extractValidationFields(rawError) : undefined;
  const backendError = validationFields === undefined ? rawError : undefined;

  if (msgKey) {
    const shouldUseBackendDetail =
      msgKey === GENERIC_INVALID_REQUEST &&
      backendError !== undefined &&
      backendError !== INVALID_REQUEST_FALLBACK;

    if (shouldUseBackendDetail) {
      return { ...base, message: backendError, source: 'backend_message' };
    }

    const localized = localize(`errors.${msgKey}`, data);
    if (localized) return { ...base, message: localized, source: 'msg_key' };
  }

  if (validationFields !== undefined) {
    const localized =
      validationFields.length > 0
        ? localize('errors.fields_invalid', { fields: validationFields.join(', ') })
        : undefined;
    return {
      ...base,
      message: localized ?? localize('errors.status_422') ?? fallback,
      source: 'status',
    };
  }

  // 429 与 5xx 常见于限流器/网关的通用英文响应，优先使用本地化状态码文案（429 支持 Retry-After）
  if (status === 429 || (status !== undefined && status >= 500)) {
    const statusMessage = resolveStatusMessage(status, retryAfterSeconds);
    if (statusMessage) return { ...base, message: statusMessage, source: 'status' };
  }

  const description = data ? asNonEmptyString(data.error_description) : undefined;
  if (description) {
    return { ...base, message: description, source: 'backend_message' };
  }

  if (backendError) {
    return { ...base, message: backendError, source: 'backend_message' };
  }

  const backendMessage = data ? asNonEmptyString(data.message) : undefined;
  if (backendMessage) {
    const isPendingSession =
      (data !== undefined && getPendingMethod(data) !== undefined && !rawError) ||
      (msgKey === 'user_not_verified' && rawError === 'User not verified');
    if (isPendingSession) {
      const localized = localize('errors.session_verification_required');
      if (localized) return { ...base, message: localized, source: 'status' };
    }
    return { ...base, message: backendMessage, source: 'backend_message' };
  }

  const statusMessage = resolveStatusMessage(status, retryAfterSeconds);
  if (statusMessage) {
    return { ...base, message: statusMessage, source: 'status' };
  }

  const code = typeof error.code === 'string' ? error.code : undefined;
  const isAxiosError = error.isAxiosError === true || code !== undefined;
  if (status === undefined && isAxiosError) {
    if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') {
      return {
        ...base,
        message: localize('errors.request_timeout') ?? fallback,
        source: 'network',
      };
    }
    return { ...base, message: localize('errors.network_error') ?? fallback, source: 'network' };
  }

  const plainMessage = asNonEmptyString(error.message);
  if (plainMessage) {
    return { ...base, message: plainMessage, source: 'error' };
  }

  return { ...base, message: fallback, source: 'fallback' };
};

export interface PendingSessionErrorResponse {
  response: { data: { method: 'totp' | 'mail' } };
}

/**
 * 后端「会话待验证」的 401 有两种形状：
 * - 中间件：{ method, message: 'Session verification required' }
 * - 依赖层：{ error: 'User not verified', msg_key: 'user_not_verified', method }
 * 它们不是 token 失效，不应触发刷新队列，而应交给验证弹窗。
 */
export const isPendingSessionError = (error: unknown): error is PendingSessionErrorResponse => {
  if (!isRecord(error) || !isRecord(error.response)) return false;
  const data = error.response.data;
  if (!isRecord(data)) return false;

  const method = data.method;
  if (method !== 'totp' && method !== 'mail') return false;

  if (data.msg_key === 'user_not_verified') return true;
  if (data.message === 'Session verification required') return true;
  return data.error === 'User not verified';
};
