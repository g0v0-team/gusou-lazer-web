export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'https://lazer-api.g0v0.top';

export const SERVER_API_BASE_URL =
  (typeof window === 'undefined' && process.env.API_INTERNAL_BASE_URL?.trim()) || API_BASE_URL;
