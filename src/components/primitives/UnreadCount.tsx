import { useTranslation } from 'react-i18next';
import { cn } from '../../utils/cn';

export type UnreadVariant = 'badge' | 'inline' | 'dot';
export type UnreadTone = 'danger' | 'accent';

interface UnreadCountProps {
  value: number;
  /** 超过上限显示 `N+`，精确值仍写进 aria-label */
  max?: number;
  variant?: UnreadVariant;
  /** 只用于区分"私信/团队"与"公频"两类未读，不表达严重程度 */
  tone?: UnreadTone;
  className?: string;
}

/**
 * 未读数。
 */
export default function UnreadCount({
  value,
  max = 99,
  variant = 'badge',
  tone = 'danger',
  className,
}: UnreadCountProps) {
  const { t } = useTranslation();

  if (value <= 0) return null;

  const label = t('common.unreadCount', { count: value });
  const text = value > max ? `${max}+` : String(value);
  const toneClass =
    tone === 'accent' ? 'bg-accent-solid text-accent-fg' : 'bg-danger text-danger-fg';

  if (variant === 'dot') {
    return (
      <span
        className={cn('h-1.5 w-1.5 rounded-full', toneClass, className)}
        aria-label={label}
        role="status"
      />
    );
  }

  if (variant === 'inline') {
    return (
      <span
        role="status"
        aria-label={label}
        className={cn('text-2xs font-semibold tabular-nums text-danger', className)}
      >
        {text}
      </span>
    );
  }

  return (
    <span
      role="status"
      aria-label={label}
      className={cn(
        'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1',
        'text-2xs font-semibold leading-none tabular-nums',
        toneClass,
        className
      )}
    >
      {text}
    </span>
  );
}
