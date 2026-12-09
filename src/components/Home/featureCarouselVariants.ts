import type { Variants } from 'framer-motion';

/** 与 styles/index.css 的 --ease-design 保持一致 */
export const easeDesign: [number, number, number, number] = [0.2, 0, 0.2, 1];

export const carouselSpring = {
  type: 'spring',
  stiffness: 260,
  damping: 32,
  mass: 0.9,
} as const;

/**
 * 滑轨卡片：非当前项只压暗、不隐藏。
 * 拖拽过程中相邻卡片会露出来，这里一旦用 opacity: 0 就会看到空白卡。
 */
export const slideMotion: Variants = {
  idle: { opacity: 0.7, transition: { duration: 0.3, ease: easeDesign } },
  active: { opacity: 1, transition: { duration: 0.35, ease: easeDesign } },
};

/** 文案容器只负责给子项排节奏，本身不做视觉变化 */
export const contentMotion: Variants = {
  idle: {},
  active: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
};

/** 文案子项只做位移，不做透明度 */
export const itemMotion: Variants = {
  idle: { y: 10 },
  active: { y: 0, transition: { duration: 0.4, ease: easeDesign } },
};

/** 配图：从略小尺寸推近，始终可见 */
export const figureMotion: Variants = {
  idle: { opacity: 0.85, scale: 0.98 },
  active: { opacity: 1, scale: 1, transition: { duration: 0.5, ease: easeDesign } },
};
