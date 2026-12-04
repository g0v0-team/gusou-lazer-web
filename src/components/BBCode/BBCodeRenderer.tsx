import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import '../../styles/bbcode.css';

interface BBCodeRendererProps {
  html: string;
  className?: string;
  /** 长内容分块渲染：视口外的顶层块跳过布局与绘制 */
  chunked?: boolean;
}

/** imagemap 的信息区域没有真实链接，只用来显示提示 */
const isPlaceholderLink = (link: Element): boolean => {
  const href = link.getAttribute('href');
  return !href || href === '#';
};

/**
 * BBCode HTML 渲染组件
 *
 * 交互一律走事件委托：内容每次重解析都是全新节点，逐节点绑监听既要遍历、又要维护
 * 一堆清理函数（2.5 万字的内容能绑上百个）。委托后固定 4 个监听，html 变了也不用重绑。
 */
const BBCodeRenderer: React.FC<BBCodeRendererProps> = ({
  html,
  className = '',
  chunked = false,
}) => {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // ── 属性初始化（不涉及事件，只设一次状态）
    container.querySelectorAll('.spoiler').forEach((spoiler) => {
      spoiler.setAttribute('tabindex', '0');
      spoiler.setAttribute('role', 'button');
      spoiler.setAttribute('aria-label', t('profile.bbcodeEditor.spoilerAria'));
    });

    container.querySelectorAll('.js-spoilerbox__link').forEach((button) => {
      button.setAttribute('aria-expanded', 'false');
    });

    container.querySelectorAll('a[href^="http"]').forEach((link) => {
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
    });

    // ── 事件委托
    const closestWithin = (target: EventTarget | null, selector: string): Element | null => {
      if (!(target instanceof Element)) return null;
      const element = target.closest(selector);
      return element && container.contains(element) ? element : null;
    };

    const handleClick = (event: Event) => {
      const spoilerLink = closestWithin(event.target, '.js-spoilerbox__link');
      if (spoilerLink) {
        event.preventDefault();
        event.stopPropagation();

        const box = spoilerLink.closest('.js-spoilerbox');
        const body = box?.querySelector('.js-spoilerbox__body');

        if (body) {
          const willExpand = !body.classList.contains('is-visible');
          body.classList.toggle('is-visible', willExpand);
          spoilerLink.setAttribute('aria-expanded', String(willExpand));
          box?.dispatchEvent(
            new CustomEvent('spoilerToggle', { detail: { expanded: willExpand } })
          );
        }
        return;
      }

      const spoiler = closestWithin(event.target, '.spoiler');
      if (spoiler) {
        spoiler.classList.add('revealed');
        return;
      }

      const mapLink = closestWithin(event.target, '.imagemap__link');
      if (mapLink && isPlaceholderLink(mapLink)) {
        event.preventDefault();
      }
    };

    const handlePointerOver = (event: Event) => {
      const mouse = event as MouseEvent;
      const related = mouse.relatedTarget as Node | null;

      const mapLink = closestWithin(mouse.target, '.imagemap__link');
      if (mapLink && (!related || !mapLink.contains(related))) {
        mapLink.classList.add('hover');
      }
    };

    const handlePointerOut = (event: Event) => {
      const mouse = event as MouseEvent;
      const related = mouse.relatedTarget as Node | null;

      const mapLink = closestWithin(mouse.target, '.imagemap__link');
      if (mapLink && (!related || !mapLink.contains(related))) {
        mapLink.classList.remove('hover');
      }
    };

    const handleKeyDown = (event: Event) => {
      const keyboard = event as KeyboardEvent;
      if (keyboard.key !== 'Enter' && keyboard.key !== ' ') return;

      const spoiler = closestWithin(keyboard.target, '.spoiler');
      if (!spoiler) return;

      keyboard.preventDefault();
      spoiler.classList.add('revealed');
    };

    container.addEventListener('click', handleClick);
    container.addEventListener('mouseover', handlePointerOver);
    container.addEventListener('mouseout', handlePointerOut);
    container.addEventListener('keydown', handleKeyDown);

    // ── 图片懒加载（只处理 [img] 渲染出来的 data-src 形式）
    let imageObserver: IntersectionObserver | null = null;
    const lazyImages = container.querySelectorAll('img[loading="lazy"][data-src]');

    if (lazyImages.length > 0 && 'IntersectionObserver' in window) {
      imageObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const image = entry.target as HTMLImageElement;
          if (image.dataset.src) {
            image.src = image.dataset.src;
            image.removeAttribute('data-src');
          }
          imageObserver?.unobserve(image);
        });
      });

      lazyImages.forEach((image) => imageObserver?.observe(image));
    }

    return () => {
      container.removeEventListener('click', handleClick);
      container.removeEventListener('mouseover', handlePointerOver);
      container.removeEventListener('mouseout', handlePointerOut);
      container.removeEventListener('keydown', handleKeyDown);
      imageObserver?.disconnect();
    };
  }, [html, t]);

  return (
    <div
      ref={containerRef}
      className={`bbcode-renderer ${chunked ? 'bbcode-renderer--chunked' : ''} ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
      aria-live="polite"
    />
  );
};

/**
 * 预览用的 memo 包装：html 字符串没变时整棵子树彻底跳过 reconciliation，
 * 这样编辑器里任何与内容无关的状态变化（折叠面板、切换视图、选中工具）
 * 都不会顺带把预览过一遍。
 */
export default React.memo(BBCodeRenderer);
