import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import Image from 'next/image';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { FaCheck, FaChevronLeft, FaChevronRight } from 'react-icons/fa';

import { features } from '@/data/features';
import {
  carouselSpring,
  contentMotion,
  easeDesign,
  figureMotion,
  itemMotion,
  slideMotion,
} from './featureCarouselVariants';

const iconClass = 'h-6 w-6 sm:h-8 sm:w-8 md:h-9 md:w-9';

const padIndex = (value: number) => String(value).padStart(2, '0');

// 说明展开按钮与次要行动按钮共用同一种描边样式
const ghostButtonClass =
  'inline-flex items-center gap-1.5 rounded-sm border border-zinc-200 px-3.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:border-profile-color/60 hover:text-profile-color sm:text-sm dark:border-zinc-700 dark:text-zinc-300';

const primaryButtonClass =
  'inline-flex items-center gap-1.5 rounded-sm bg-accent-solid px-3.5 py-1.5 text-xs font-semibold text-accent-fg transition-opacity hover:opacity-90 sm:text-sm';

const FeatureCarousel: React.FC = () => {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion() ?? false;
  const total = features.length;
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [slideWidth, setSlideWidth] = useState(0);
  const controls = useAnimationControls();

  // 位移必须用 px：百分比形式的 x 与拖拽的 px 偏移相加会得到非法 transform
  useEffect(() => {
    const node = viewportRef.current;
    if (!node) return;

    const measure = () => setSlideWidth(node.clientWidth);
    measure();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const go = useCallback(
    (next: number) => {
      // 换页时收起上一张的说明，避免轨道高度突然变高
      setExpanded(false);
      setIndex(Math.max(0, Math.min(total - 1, next)));
    },
    [total]
  );

  // 轨道位置只能由 controls 驱动：拖拽结束但没翻页时，也要显式回到原位
  const snapTo = useCallback(
    (target: number) => {
      void controls.start({
        x: -target * slideWidth,
        transition: reduceMotion ? { duration: 0 } : carouselSpring,
      });
    },
    [controls, reduceMotion, slideWidth]
  );

  useEffect(() => {
    snapTo(index);
  }, [snapTo, index]);

  return (
    <div
      className="relative rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-profile-color/40"
      role="region"
      aria-roledescription="carousel"
      aria-label={t('hero.featuresTitle')}
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          go(index + 1);
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault();
          go(index - 1);
        }
      }}
    >
      {/* overflow-clip：拖拽/焦点都不会让视口产生 scrollLeft 偏移 */}
      <div ref={viewportRef} className="overflow-clip rounded-2xl">
        <motion.div
          className="flex items-stretch"
          animate={controls}
          drag={reduceMotion ? false : 'x'}
          // 约束覆盖整条轨道，手指移动与卡片位移保持 1:1，只在首尾留弹性
          dragConstraints={{ left: -(total - 1) * slideWidth, right: 0 }}
          dragElastic={0.12}
          dragMomentum={false}
          onDragEnd={(_, info) => {
            const intended =
              info.offset.x < -48 || info.velocity.x < -400
                ? index + 1
                : info.offset.x > 48 || info.velocity.x > 400
                  ? index - 1
                  : index;
            const target = Math.max(0, Math.min(total - 1, intended));

            if (target === index) {
              // 位移与速度都不够、或已经在首尾：回弹到当前项，不留在两张之间
              snapTo(index);
              return;
            }
            go(target);
          }}
        >
          {features.map((feature, i) => {
            const active = i === index;
            const detailKeys = feature.detailKeys ?? [];
            const actions = feature.actions ?? [];
            const hasDetails = detailKeys.length > 0;
            const detailsId = `feature-details-${feature.id}`;
            const FeatureGlyph = feature.icon;

            return (
              <motion.div
                key={feature.id}
                className="w-full shrink-0"
                variants={slideMotion}
                initial={false}
                animate={active ? 'active' : 'idle'}
                aria-hidden={!active}
                // 非当前项不可聚焦：否则 Tab 会落到屏幕外的按钮上并按可见性滚动轨道
                inert={!active}
              >
                <article className="flex h-full flex-col gap-5 rounded-2xl border border-zinc-200 bg-white p-5 sm:p-7 lg:flex-row lg:items-center lg:gap-10 lg:p-9 dark:border-zinc-700 dark:bg-zinc-900">
                  {/* 配图：移动端在上，桌面端在左 */}
                  <motion.div variants={figureMotion} initial={false} className="min-w-0 shrink-0 lg:w-2/5 lg:max-w-95">
                    <div className="mx-auto flex w-full max-w-65 items-center justify-center rounded-xl bg-zinc-50 p-4 sm:max-w-[320px] lg:mx-0 lg:max-w-none dark:bg-zinc-800/50">
                      <Image
                        width={400}
                        height={300}
                        src={feature.image}
                        alt={t(feature.imageAltKey)}
                        loading="lazy"
                        className="h-auto w-full object-contain"
                      />
                    </div>
                  </motion.div>

                  {/* 文本：标题 + 描述 +（可选的）说明与行动入口 */}
                  <motion.div variants={contentMotion} initial={false} className="min-w-0 lg:flex-1">
                    <motion.div variants={itemMotion} className="flex items-center gap-2.5">
                      <span className="shrink-0 text-profile-color">
                        <FeatureGlyph className={iconClass} aria-hidden="true" />
                      </span>
                      <h3 className="text-lg leading-tight font-semibold text-zinc-900 sm:text-lg md:text-xl dark:text-zinc-100">
                        {t(feature.titleKey)}
                      </h3>
                    </motion.div>

                    <motion.p
                      variants={itemMotion}
                      className="mt-3 text-sm leading-relaxed text-zinc-600 sm:text-[15px] md:text-lg dark:text-zinc-300"
                    >
                      <Trans i18nKey={feature.contentKey} />
                    </motion.p>

                    {(hasDetails || actions.length > 0) && (
                      <motion.div variants={itemMotion} className="mt-5 flex flex-wrap items-center gap-2">
                        {hasDetails && (
                          <button
                            type="button"
                            onClick={() => setExpanded((value) => !value)}
                            aria-expanded={expanded}
                            aria-controls={detailsId}
                            className={ghostButtonClass}
                          >
                            {t(expanded ? 'hero.featuresCollapse' : 'hero.featuresExpand')}
                            <ChevronDown
                              aria-hidden="true"
                              className={`h-4 w-4 transition-transform duration-300 ${expanded ? 'rotate-180' : ''}`}
                            />
                          </button>
                        )}

                        {actions.map((action, actionIndex) => {
                          const ActionIcon = action.icon ?? ArrowRight;
                          const className = actionIndex === 0 ? primaryButtonClass : ghostButtonClass;
                          const label = (
                            <>
                              {t(action.labelKey)}
                              <ActionIcon aria-hidden="true" className="h-4 w-4" />
                            </>
                          );

                          return action.external ? (
                            <a
                              key={action.labelKey}
                              href={action.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={className}
                            >
                              {label}
                            </a>
                          ) : (
                            <Link key={action.labelKey} to={action.href} className={className}>
                              {label}
                            </Link>
                          );
                        })}
                      </motion.div>
                    )}

                    <AnimatePresence initial={false}>
                      {expanded && hasDetails && (
                        <motion.div
                          key="details"
                          id={detailsId}
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={reduceMotion ? { duration: 0 } : { duration: 0.3, ease: easeDesign }}
                          className="overflow-hidden"
                        >
                          <ul className="mt-3 space-y-2 rounded-xl bg-zinc-50 p-4 text-sm leading-relaxed text-zinc-600 dark:bg-zinc-800/60 dark:text-zinc-300">
                            {detailKeys.map((key) => (
                              <li key={key} className="flex gap-2">
                                <FaCheck aria-hidden="true" className="mt-1 h-3 w-3 shrink-0 text-profile-color" />
                                <span>{t(key)}</span>
                              </li>
                            ))}
                          </ul>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                </article>
              </motion.div>
            );
          })}
        </motion.div>
      </div>

      {/* 箭头 + 进度段 */}
      <div className="mt-5 flex items-center gap-3 sm:mt-6">
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => go(index - 1)}
            disabled={index === 0}
            aria-label={t('hero.featuresPrev')}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 text-zinc-500 transition-colors hover:border-profile-color/50 hover:text-profile-color disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-zinc-200 disabled:hover:text-zinc-500 dark:border-zinc-700 dark:text-zinc-400"
          >
            <FaChevronLeft className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => go(index + 1)}
            disabled={index === total - 1}
            aria-label={t('hero.featuresNext')}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 text-zinc-500 transition-colors hover:border-profile-color/50 hover:text-profile-color disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-zinc-200 disabled:hover:text-zinc-500 dark:border-zinc-700 dark:text-zinc-400"
          >
            <FaChevronRight className="h-3 w-3" />
          </button>
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          {features.map((feature, i) => (
            <button
              key={feature.id}
              type="button"
              onClick={() => go(i)}
              aria-label={t('hero.featuresGoTo', { current: i + 1, total })}
              aria-current={i === index}
              className="group flex-1 py-2"
            >
              <span
                className={`block h-1.5 w-full rounded-full transition-colors duration-300 ${
                  i === index
                    ? 'bg-profile-color'
                    : 'bg-zinc-200 group-hover:bg-zinc-300 dark:bg-zinc-700 dark:group-hover:bg-zinc-600'
                }`}
              />
            </button>
          ))}
        </div>

        <span className="shrink-0 font-mono text-xs tabular-nums text-zinc-400 dark:text-zinc-500">
          {padIndex(index + 1)} / {padIndex(total)}
        </span>
      </div>

      <p className="sr-only" aria-live="polite">
        {t('hero.featuresGoTo', { current: index + 1, total })}
      </p>
    </div>
  );
};

export default FeatureCarousel;
