import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/** 每个历史条目记住离开时的滚动位置。key 由 react-router 生成，后退时会回到同一个 key。 */
const positions = new Map<string, number>();
const MAX_POSITIONS = 100;

const remember = (key: string, y: number) => {
  if (positions.size >= MAX_POSITIONS) {
    const oldest = positions.keys().next().value;
    if (oldest !== undefined) positions.delete(oldest);
  }
  positions.set(key, y);
};

/**
 * 路由切换时接管滚动：普通跳转回顶部，后退/前进回到原来的位置。
 * 依赖 location.key 而不是 pathname——翻页只改 query，pathname 不变，
 * 只盯 pathname 会让「翻到第 3 页」仍停在列表底部。
 */
const ScrollToTop = () => {
  const location = useLocation();
  const navigationType = useNavigationType();
  const mountedRef = useRef(false);
  const prevKeyRef = useRef(location.key);
  const lastYRef = useRef(0);
  const frameRef = useRef(0);

  // 持续记录滚动位置。等卸载时再读 window.scrollY 已经晚了：
  // 新页面的 DOM 先换上，短页面会把旧位置 clamp 成 0，存下来的就是 0。
  useEffect(() => {
    const onScroll = () => {
      if (frameRef.current) return;
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = 0;
        lastYRef.current = window.scrollY;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, []);

  useEffect(() => {
    // 离开上一条历史时保存它的位置
    if (prevKeyRef.current !== location.key) {
      remember(prevKeyRef.current, lastYRef.current);
      prevKeyRef.current = location.key;
    }

    // 首帧交给浏览器：刷新时它已经恢复到原位置，再滚一次会把人拽回顶部
    if (!mountedRef.current) {
      mountedRef.current = true;
      lastYRef.current = window.scrollY;
      if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
      return;
    }

    // 锚点有自己的目标位置，交给浏览器处理
    if (location.hash) return;

    const saved = positions.get(location.key);
    if (navigationType === 'POP' && saved !== undefined) {
      // 列表数据要等接口回来才把高度撑开，只滚一次会被截断（页面还不够高）。
      // 所以盯住 body 的高度变化：一旦能滚到目标位置就停，3 秒后放弃。
      let cancelled = false;
      let observer: ResizeObserver | null = null;
      let deadline = 0;

      const stop = () => {
        cancelled = true;
        observer?.disconnect();
        observer = null;
        window.clearTimeout(deadline);
        window.removeEventListener('wheel', stop);
        window.removeEventListener('touchstart', stop);
      };

      const restore = () => {
        if (cancelled) return;
        window.scrollTo({ top: saved, behavior: 'auto' });
        if (Math.abs(window.scrollY - saved) <= 2) {
          lastYRef.current = saved;
          stop();
        }
      };

      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(restore);
        observer.observe(document.body);
      }
      deadline = window.setTimeout(stop, 3000);
      // 用户自己一动手就交出控制权，别把人拽回去
      window.addEventListener('wheel', stop, { passive: true });
      window.addEventListener('touchstart', stop, { passive: true });

      const frame = requestAnimationFrame(restore);
      return () => {
        cancelAnimationFrame(frame);
        stop();
      };
    }

    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    lastYRef.current = 0;
  }, [location.key, location.hash, navigationType]);

  return null;
};

export default ScrollToTop;
