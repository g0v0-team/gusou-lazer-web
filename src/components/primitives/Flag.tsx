import type { ImgHTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

interface FlagProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'width' | 'height'> {
  /** ISO 3166-1 alpha-2，大小写都行 */
  code?: string;
  /** 直接给图片地址（例如战队旗 flag_url），此时忽略 code */
  src?: string;
  /**
   * 只给高度，宽度由图片自身比例决定 —— 旗帜 SVG 的比例并不统一
   * （cn 是 3:2、us 接近 1.9:1），写死宽高会把它拉变形。
   * 高度用 className 传，方便写响应式（如 `h-5 md:h-6`）。
   */
  className?: string;
}

/**
 * 旗帜：等比显示 + 2px 微小圆角
 */
export default function Flag({ code, src, alt = '', className, ...rest }: FlagProps) {
  const label = alt.trim();
  const resolved = src ?? `/image/flag/${(code ?? '').toLowerCase()}.svg`;
  if (!src && !code) return null;

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      {...rest}
      src={resolved}
      alt={label}
      aria-hidden={label ? undefined : true}
      loading="lazy"
      decoding="async"
      className={cn(
        'inline-block h-4 w-auto shrink-0 rounded-[2px] object-contain align-middle',
        'ring-1 ring-black/[0.08] dark:ring-white/[0.12]',
        className
      )}
    />
  );
}
