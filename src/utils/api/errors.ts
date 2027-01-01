import toast from 'react-hot-toast';
import { resolveApiError } from './apiError';
import type { ApiErrorInfo } from './apiError';

export { isPendingSessionError, resolveApiError } from './apiError';
export type { ApiErrorInfo, ApiErrorSource, PendingSessionErrorResponse } from './apiError';

export const handleApiError = (error: unknown, fallbackMessage?: string): ApiErrorInfo => {
  const info = resolveApiError(error, fallbackMessage);
  toast.error(info.message);
  return info;
};
