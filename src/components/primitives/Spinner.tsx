import { useTranslation } from 'react-i18next';
import { cn } from '../../utils/cn';

export type SpinnerSize = 'sm' | 'md' | 'lg';

const sizes: Record<SpinnerSize, string> = {
  sm: 'h-3.5 w-3.5 border-[1.5px]',
  md: 'h-[18px] w-[18px] border-2',
  lg: 'h-6 w-6 border-2',
};

interface SpinnerProps {
  size?: SpinnerSize;
  className?: string;
  /** 无障碍名称，默认「加载中」 */
  label?: string;
}

/**
 * 全站唯一的加载图形。
 * 形状固定为「缺口环」，颜色继承父级 currentColor —— 放在按钮里就是白环，
 * 放在正文里就是正文色，不需要调用方再传颜色。
 * 默认无障碍名称走 i18n，不硬编码中文。
 */
export default function Spinner({ size = 'md', className, label }: SpinnerProps) {
  const { t } = useTranslation();

  return (
    <span
      role="status"
      aria-label={label ?? t('common.loading')}
      className={cn(
        'inline-block shrink-0 animate-spin rounded-full border-current border-r-transparent',
        sizes[size],
        className
      )}
    />
  );
}
