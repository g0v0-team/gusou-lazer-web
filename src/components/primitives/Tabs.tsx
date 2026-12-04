import { useId, useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { cn } from '../../utils/cn';

/** tab 的 DOM id；调用方给 tabpanel 标注 aria-labelledby 时用同一个基名 */
export const tabId = (base: string, value: string) => `${base}-tab-${value}`;
/** 内容面板的 DOM id；每个 tab 的 aria-controls 都指向它 */
export const tabPanelId = (base: string) => `${base}-panel`;

export interface TabItem<V extends string = string> {
  value: V;
  label: ReactNode;
  /** 标签前的图标（侧栏等窄容器里用） */
  icon?: ReactNode;
  /** 数量徽标（如筛选结果数、未读数） */
  count?: number;
}

export type TabsVariant = 'underline' | 'segmented';
/** sm 用于侧栏/工具条，md 用于页面主筛选 */
export type TabsSize = 'sm' | 'md';

interface TabsProps<V extends string = string> {
  items: TabItem<V>[];
  value: V;
  onChange: (value: V) => void;
  variant?: TabsVariant;
  size?: TabsSize;
  /** 铺满容器：每个 tab 等分宽度（侧栏里的两段式切换） */
  stretch?: boolean;
  /** tablist 的无障碍名称，必填以便读屏区分同页多组 tab */
  ariaLabel: string;
  /** id 基名，用于生成 tab / tabpanel 的 id 关联；不传则自动生成 */
  id?: string;
  className?: string;
}

/**
 * 全站唯一的分段/页签控件。
 *
 * 改造前有 4 种"选中"语汇（灰底 / accent 淡底 / 下边框 / 实心块），
 * 而且 role="tab" 全站出现 0 次 —— 读屏用户无法得知这是可切换的一组。
 * 这里补齐 tablist/tab 语义与方向键 / Home / End 键位。
 */
export default function Tabs<V extends string = string>({
  items,
  value,
  onChange,
  variant = 'underline',
  size = 'md',
  stretch = false,
  ariaLabel,
  id,
  className,
}: TabsProps<V>) {
  const generated = useId();
  /* useId 会带 ":"，CSR 下作 id 合法但不易读；有外部传入时优先用它，
   * 这样调用方能在 tabpanel 上写 aria-labelledby={tabId(base, value)}。 */
  const base = id ?? `tabs-${generated.replace(/:/g, '')}`;
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = items.findIndex((item) => item.value === value);
    if (index < 0) return;

    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % items.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + items.length) % items.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    else return;

    event.preventDefault();
    onChange(items[next].value);
    refs.current[next]?.focus();
  };

  const isSegmented = variant === 'segmented';
  const isSmall = size === 'sm';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
      className={cn(
        stretch ? 'flex w-full' : 'inline-flex',
        'items-center',
        isSegmented
          ? 'gap-0.5 rounded-md border border-line bg-surface-2 p-0.5'
          : 'gap-1 border-b border-line',
        className
      )}
    >
      {items.map((item, i) => {
        const selected = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            type="button"
            id={tabId(base, item.value)}
            aria-controls={tabPanelId(base)}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.value)}
            className={cn(
              'inline-flex items-center gap-1.5 font-medium transition-colors',
              stretch && 'flex-1 justify-center',
              isSmall ? 'text-xs' : 'text-sm',
              isSegmented
                ? cn('rounded-sm', isSmall ? 'px-2.5 py-1.5' : 'px-3 py-1.5')
                : cn('-mb-px rounded-none border-b-2', isSmall ? 'px-2.5 py-2' : 'px-3 py-2.5'),
              isSegmented
                ? selected
                  ? 'bg-raised text-fg ring-1 ring-line'
                  : 'text-fg-muted hover:text-fg'
                : selected
                  ? 'border-accent text-fg'
                  : 'border-transparent text-fg-muted hover:text-fg'
            )}
          >
            {item.icon}
            {item.label}
            {typeof item.count === 'number' && item.count > 0 ? (
              <span
                className={cn(
                  'tabular rounded-full px-1.5 py-0.5 text-2xs leading-none',
                  selected ? 'bg-accent-soft text-accent' : 'bg-surface-2 text-fg-subtle'
                )}
              >
                {item.count > 999 ? '999+' : item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
