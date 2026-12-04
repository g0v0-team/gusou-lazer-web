import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

interface UrlStateOptions<T> {
  /** 允许的取值；URL 里出现别的值一律回落到默认值 */
  allowed?: readonly T[];
}

/**
 * 把筛选状态沉到 URL：刷新、分享、后退都能回到同一屏。
 * 写入用 replace 避免每翻一页多一条历史；进入详情页是 push，后退仍能回到带参数的列表。
 */
export function useUrlState<T extends string | number>(
  key: string,
  fallback: T,
  options: UrlStateOptions<T> = {}
): [T, (next: T) => void] {
  const [searchParams, setSearchParams] = useSearchParams();
  const { allowed } = options;
  const raw = searchParams.get(key);

  const value = ((): T => {
    if (raw === null) return fallback;
    if (typeof fallback === 'number') {
      const parsed = Number(raw);
      const candidate = (Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback) as T;
      if (allowed && !allowed.includes(candidate)) return fallback;
      return candidate;
    }
    const candidate = raw as T;
    if (allowed && !allowed.includes(candidate)) return fallback;
    return candidate;
  })();

  const setValue = useCallback(
    (next: T) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          // 默认值不写进 URL，干净的地址更好分享
          if (next === fallback || next === '') {
            params.delete(key);
          } else {
            params.set(key, String(next));
          }
          return params;
        },
        { replace: true }
      );
    },
    [key, fallback, setSearchParams]
  );

  return [value, setValue];
}
