import React, { useCallback, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FloatingPortal,
  autoUpdate,
  flip,
  offset as offsetMiddleware,
  shift,
  size as sizeMiddleware,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
} from '@floating-ui/react';
import type { Placement } from '@floating-ui/react';
import { FiCheck } from 'react-icons/fi';
import { cn } from '../../utils/cn';

/**
 * 全站唯一的浮层基元：贴着触发元素定位、Esc / 点外部关闭、方向键在条目间移动。
 */

export type PopoverRole = 'listbox' | 'menu' | 'dialog';

interface PopoverProps {
  open: boolean;
  /** 触发元素：定位基准，同时点它不算「点外部」（开关交给它自己的 onClick） */
  anchor: HTMLElement | null;
  onClose: () => void;
  /** 默认 bottom-start；右上角的下拉传 bottom-end */
  placement?: Placement;
  /** 与触发元素之间的间距，默认 8 */
  gap?: number;
  /** 与触发元素同宽（下拉选择器用） */
  matchAnchorWidth?: boolean;
  /** 固定宽度（px）；不传则由内容决定 */
  width?: number;
  /** 面板最大高度，超出内部滚动 */
  maxHeight?: number;
  /** 面板 aria 角色，决定条目该用 option 还是 menuitem */
  role?: PopoverRole;
  /** 面板无障碍名称 */
  label?: string;
  /** 打开后把焦点移到第一个条目（菜单 / 列表用；输入框型传 false） */
  autoFocus?: boolean;
  /** 层叠：常规下拉用 pop；嵌在弹窗里（编辑器）要压过 --z-modal，用 toast */
  z?: 'pop' | 'toast';
  /** 面板额外类名（例如让子菜单溢出可见） */
  className?: string;
  children: ReactNode;
}

export function Popover({
  open,
  anchor,
  onClose,
  placement = 'bottom-start',
  gap = 8,
  matchAnchorWidth = false,
  width,
  maxHeight,
  role = 'listbox',
  label,
  autoFocus = true,
  z = 'pop',
  className,
  children,
}: PopoverProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: (next) => {
      if (!next) onClose();
    },
    placement,
    strategy: 'fixed',
    /* 用 top/left 定位而不是 transform：面板有 framer-motion 的 y 入场动画，
     * 两者都写 transform 会互相覆盖。 */
    transform: false,
    middleware: [
      offsetMiddleware(gap),
      flip({ padding: 8 }),
      shift({ padding: 8 }),
      sizeMiddleware({
        padding: 8,
        apply({ rects, elements, availableHeight }) {
          if (matchAnchorWidth) {
            elements.floating.style.width = `${rects.reference.width}px`;
          }
          if (maxHeight) {
            elements.floating.style.maxHeight = `${Math.min(availableHeight, maxHeight)}px`;
          }
        },
      }),
    ],
    whileElementsMounted: autoUpdate,
  });

  useEffect(() => {
    refs.setReference(anchor);
  }, [anchor, refs]);

  const dismiss = useDismiss(context, {
    // Esc 自己处理：要 preventDefault 才能挡住外层模态，还要把焦点还给触发元素
    escapeKey: false,
    referencePress: false,
    outsidePress: (event) => {
      const target = event.target as HTMLElement | null;
      /* 嵌套浮层（用户菜单里的语言列表）被 portal 到 body，对父级来说算「外部」，
       * 点它会误关父级，所以任何浮层面板内部的点击都放行。 */
      if (target?.closest('[data-popover-panel]')) return false;
      return !anchor?.contains(target as Node);
    },
  });

  const roleProps = useRole(context, { role });

  const { getFloatingProps } = useInteractions([dismiss, roleProps]);

  /** 面板里的可聚焦条目；禁用项跳过 */
  const getItems = useCallback(
    () =>
      Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>('[data-popover-item]') ?? []
      ).filter(
        (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-disabled') !== 'true'
      ),
    []
  );

  const moveFocus = useCallback(
    (step: 1 | -1 | 'first' | 'last') => {
      const items = getItems();
      if (!items.length) return;
      const index = items.indexOf(document.activeElement as HTMLElement);
      let next: HTMLElement;
      if (step === 'first') next = items[0];
      else if (step === 'last') next = items[items.length - 1];
      else if (index === -1) next = items[step === 1 ? 0 : items.length - 1];
      else next = items[(index + step + items.length) % items.length];
      next.focus();
    },
    [getItems]
  );

  // 打开后把焦点交给第一个条目，键盘用户不必再 Tab 一圈
  useEffect(() => {
    if (!open || !autoFocus) return;
    const frame = requestAnimationFrame(() => moveFocus('first'));
    return () => cancelAnimationFrame(frame);
  }, [autoFocus, moveFocus, open]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        moveFocus(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        moveFocus(-1);
        break;
      case 'Home':
        event.preventDefault();
        moveFocus('first');
        break;
      case 'End':
        event.preventDefault();
        moveFocus('last');
        break;
      case 'Tab':
        // 面板在 body 末尾，Tab 出去会跳到页面顶部，直接关掉更符合预期
        onClose();
        break;
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        onClose();
        anchor?.focus();
        break;
      default:
        break;
    }
  };

  if (!open) return null;

  return (
    <FloatingPortal>
      <motion.div
        ref={(node) => {
          panelRef.current = node;
          refs.setFloating(node);
        }}
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
        style={{ ...floatingStyles, width }}
        /* 面板本身不参与 Tab 序列，焦点落在条目上 */
        tabIndex={-1}
        data-popover-panel=""
        aria-label={label}
        className={cn(
          z === 'toast' ? 'z-toast' : 'z-pop',
          /* 没有高度上限时用 hidden 裁掉条目的方角，有上限时才换滚动容器 */
          maxHeight ? 'overflow-y-auto overflow-x-hidden' : 'overflow-hidden',
          'rounded-lg border border-line bg-elevated py-1 shadow-md outline-hidden',
          className
        )}
        onKeyDown={handleKeyDown}
        {...getFloatingProps()}
      >
        {children}
      </motion.div>
    </FloatingPortal>
  );
}

interface PopoverItemProps {
  children: ReactNode;
  /** 左侧图标（16px 描边图标） */
  icon?: ReactNode;
  /** 第二行说明文字 */
  description?: string;
  /** 选中态：accent 底 + 右侧对勾 */
  selected?: boolean;
  /** 选中时不显示对勾（部分列表用颜色表达即可） */
  hideCheck?: boolean;
  /** 右侧附加元素（例如子菜单的箭头） */
  trailing?: ReactNode;
  /** 危险动作（退出、删除） */
  tone?: 'default' | 'danger';
  /** 与面板 role 对齐；`none` 用于非列表容器里的普通菜单行 */
  role?: 'option' | 'menuitem' | 'none';
  onClick?: () => void;
  /** 传了渲染成 router 链接 */
  to?: string;
  /** 传了渲染成外链 */
  href?: string;
  className?: string;
}

export function PopoverItem({
  children,
  icon,
  description,
  selected = false,
  hideCheck = false,
  trailing,
  tone = 'default',
  role = 'option',
  onClick,
  to,
  href,
  className,
}: PopoverItemProps) {
  const classes = cn(
    'flex w-full items-center gap-3 px-3 py-2 text-left text-sm font-medium transition-colors',
    selected
      ? 'bg-accent-soft text-accent'
      : tone === 'danger'
        ? 'text-danger hover:bg-danger-soft'
        : 'text-fg hover:bg-surface-2/70',
    className
  );

  const content = (
    <>
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block truncate">{children}</span>
        {description && (
          <span className="mt-0.5 block truncate text-xs font-normal text-fg-subtle">
            {description}
          </span>
        )}
      </span>
      {selected && !hideCheck && <FiCheck aria-hidden className="h-4 w-4 shrink-0" />}
      {trailing}
    </>
  );

  const shared = {
    'data-popover-item': true,
    role: role === 'none' ? undefined : role,
    'aria-selected': role === 'option' ? selected : undefined,
    onClick,
    className: classes,
  };

  if (to) {
    return (
      <Link to={to} {...shared}>
        {content}
      </Link>
    );
  }

  if (href) {
    return (
      <a href={href} target="_blank" rel="noreferrer noopener" {...shared}>
        {content}
      </a>
    );
  }

  return (
    <button type="button" {...shared}>
      {content}
    </button>
  );
}

/** 分组之间的一条分隔线 */
export function PopoverSeparator() {
  return <div role="separator" className="my-1 border-t border-line" />;
}

/** 列表里的说明行（加载中 / 无匹配 / 空分组） */
export function PopoverNote({ children }: { children: ReactNode }) {
  return <div className="px-3 py-4 text-center text-xs text-fg-subtle">{children}</div>;
}
