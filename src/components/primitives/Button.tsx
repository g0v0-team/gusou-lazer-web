import { forwardRef } from 'react';
import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  MouseEvent as ReactMouseEvent,
  ReactNode,
} from 'react';
import { Link } from 'react-router-dom';
import Spinner from './Spinner';
import { cn } from '../../utils/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'profile';
export type ButtonSize = 'sm' | 'md' | 'lg';

const base =
  'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium transition-colors ' +
  'disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50';

/**
 * primary 是唯一的实心底 + 浅色字（--accent-solid / --fg-on-accent，4.48:1 ✓AA）。
 * 底色不取品牌本色 #5CA9E5：它压白字只有 2.54:1，全站只用它做柔和底与描边。
 */
const variants: Record<ButtonVariant, string> = {
  primary: 'bg-accent-solid text-accent-fg hover:bg-accent-solid-hover',
  secondary: 'border border-line bg-surface-2 text-fg hover:bg-surface-3',
  ghost: 'text-fg-muted hover:bg-surface-2 hover:text-fg',
  danger: 'bg-danger text-danger-fg hover:brightness-95',
  profile:
    'bg-profile-color text-white hover:opacity-90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-sm',
  md: 'h-10 px-4 text-sm',
  lg: 'h-11 px-5 text-base',
};

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** 加载中：显示 Spinner、禁止点击，且保留原宽度 */
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
  children?: ReactNode;
  /** 传了 to 就渲染成 router 链接（外观与按钮一致） */
  to?: string;
  /** 传了 href 就渲染成外链 */
  href?: string;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'secondary',
    size = 'md',
    loading = false,
    leftIcon,
    rightIcon,
    fullWidth,
    children,
    className,
    disabled,
    to,
    href,
    type = 'button',
    ...rest
  },
  ref
) {
  const classes = cn(base, variants[variant], sizes[size], fullWidth && 'w-full', className);
  const content = (
    <>
      {loading ? <Spinner size={size === 'lg' ? 'md' : 'sm'} /> : leftIcon}
      {children}
      {!loading && rightIcon}
    </>
  );

  /* 链接形态的禁用：aria-disabled 与 pointer-events 只挡住鼠标，
   * 键盘 Enter / 空格仍会触发锚点跳转 —— 这里在 click 上兜住，
   * 保证「报出不可用」与「实际不可用」一致。 */
  const blocked = disabled || loading;
  const { onClick, ...restDom } = rest;
  /* 剩下的都是 DOM 通用属性（id / title / data-* / aria-* / 各类事件），
   * button 专属的 type、disabled 已在解构时摘掉，因此可安全落到 <a> 上；
   * 只有事件回调的泛型参数（HTMLButtonElement → HTMLAnchorElement）需要断言。 */
  const linkRest = restDom as unknown as AnchorHTMLAttributes<HTMLAnchorElement>;

  const handleLinkClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    if (blocked) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    (onClick as unknown as ((event: ReactMouseEvent<HTMLAnchorElement>) => void) | undefined)?.(event);
  };

  if (to) {
    return (
      <Link
        to={to}
        {...linkRest}
        onClick={handleLinkClick}
        className={classes}
        aria-disabled={blocked || undefined}
      >
        {content}
      </Link>
    );
  }

  if (href) {
    return (
      <a
        href={href}
        {...linkRest}
        onClick={handleLinkClick}
        className={classes}
        target="_blank"
        rel="noreferrer noopener"
        aria-disabled={blocked || undefined}
      >
        {content}
      </a>
    );
  }

  return (
    <button
      ref={ref}
      type={type}
      className={classes}
      disabled={blocked}
      aria-busy={loading || undefined}
      {...rest}
    >
      {content}
    </button>
  );
});

export default Button;
