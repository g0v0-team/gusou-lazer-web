import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';

interface AnchoredPopoverProps {
  /** 触发元素：浮层贴着它定位，同时点它自身不算「点外部」 */
  anchor: HTMLElement | null;
  open: boolean;
  onClose: () => void;
  /** 浮层宽度（px），高度由内容决定 */
  width: number;
  offset?: number;
  align?: 'start' | 'end';
  className?: string;
  children: React.ReactNode;
}

const VIEWPORT_MARGIN = 8;

/**
 * 贴着触发元素渲染的浮层。
 *
 * 走 portal 而不是就地绝对定位，是因为工具栏在窄视口下是 `overflow-x-auto` 的横向滚动条，
 * 就地定位会被它的 `overflow` 直接裁掉；portal 到 body 后用 fixed 定位则不受影响。
 * 位置在打开时算一次，滚动/缩放时跟随，超出视口就翻到上方。
 */
const AnchoredPopover: React.FC<AnchoredPopoverProps> = ({
  anchor,
  open,
  onClose,
  width,
  offset = 8,
  align = 'start',
  className = '',
  children,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number; ready: boolean }>({
    top: 0,
    left: 0,
    ready: false,
  });

  useLayoutEffect(() => {
    if (!open || !anchor) {
      setPosition((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }

    const place = () => {
      const rect = anchor.getBoundingClientRect();
      const height = panelRef.current?.offsetHeight ?? 0;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      const preferredLeft = align === 'end' ? rect.right - width : rect.left;
      const left = Math.min(
        Math.max(VIEWPORT_MARGIN, preferredLeft),
        Math.max(VIEWPORT_MARGIN, viewportWidth - width - VIEWPORT_MARGIN)
      );

      const below = rect.bottom + offset;
      const above = rect.top - offset - height;
      const top =
        below + height > viewportHeight - VIEWPORT_MARGIN && above > VIEWPORT_MARGIN
          ? above
          : Math.min(below, Math.max(VIEWPORT_MARGIN, viewportHeight - height - VIEWPORT_MARGIN));

      setPosition({ top, left, ready: true });
    };

    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [align, anchor, offset, open, width]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target)) return;
      // 触发按钮自己负责开关，这里让开，避免「一开就关」
      if (anchor?.contains(target)) return;
      onClose();
    };

    // 捕获阶段先处理 Esc 并 preventDefault：外层模态检查 defaultPrevented，
    // 于是「关浮层」不会连带把整个编辑器也关掉。
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [anchor, onClose, open]);

  if (!open || typeof document === 'undefined') return null;

  // 浮层被 portal 到 body，脱离了触发者的 stacking context；
  // 它会被弹窗（--z-modal）里的编辑器调用，所以必须停在 modal 之上。
  return createPortal(
    <motion.div
      ref={panelRef}
      role="dialog"
      initial={{ opacity: 0, y: -4, scale: 0.98 }}
      animate={{ opacity: position.ready ? 1 : 0, y: 0, scale: 1 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      style={{
        position: 'fixed',
        top: position.top,
        left: position.left,
        width,
        visibility: position.ready ? 'visible' : 'hidden',
      }}
      className={`z-toast overflow-hidden rounded-xl border border-default bg-card shadow-[0_16px_40px_-12px_rgba(0,0,0,0.28)] ${className}`}
    >
      {children}
    </motion.div>,
    document.body
  );
};

export default AnchoredPopover;
