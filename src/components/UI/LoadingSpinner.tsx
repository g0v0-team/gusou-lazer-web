import Spinner from '../primitives/Spinner';
import { cn } from '../../utils/cn';

interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/** 旧档位到新档位的映射：md 原本是 32px 的区块加载圈，压到 24px 后仍然可见 */
const sizeMap = {
  sm: 'sm',
  md: 'lg',
  lg: 'lg',
} as const;

/**
 * 区块级加载指示器：负责居中占位，图形本身来自 primitives/Spinner。
 * 保留这个组件是为了让 30+ 处存量调用一次收口到同一个图形；
 * 新代码直接用 `<Spinner />`。
 */
export default function LoadingSpinner({ size = 'md', className }: LoadingSpinnerProps) {
  return (
    <div className={cn('flex items-center justify-center', className)}>
      <Spinner size={sizeMap[size]} />
    </div>
  );
}
