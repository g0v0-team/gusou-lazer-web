import React from 'react';
import type { ComponentType, ReactNode } from 'react';
import { FiClock, FiMapPin } from 'react-icons/fi';
import { motion } from 'framer-motion';
import EmptyState from '../primitives/EmptyState';
import Spinner from '../primitives/Spinner';
import { cn } from '../../utils/cn';
import type { DeviceRowView } from '../../utils/deviceDisplay';

/**
 * 登录会话 / 受信任设备两块列表的共用零件。
 * 数据全由 utils/deviceDisplay 的 getDeviceRowView 提供，这里只负责排版。
 */

export interface DeviceRowAction {
  label: string;
  icon: ReactNode;
  loading?: boolean;
  onClick: () => void;
}

interface DeviceRowProps {
  /** 由 getDeviceRowView 组装好的展示数据 */
  view: DeviceRowView;
  /** 是否为当前设备 / 当前会话 */
  current?: boolean;
  /** 标题右侧的徽标与状态标记（当前、已验证…） */
  badges?: ReactNode;
  /** 元信息行末尾的时间，两块列表取的字段不同（创建时间 / 最后使用） */
  time: string;
  action?: DeviceRowAction;
  /** 进场动画的错峰序号 */
  index?: number;
}

export const DeviceRow: React.FC<DeviceRowProps> = ({
  view,
  current = false,
  badges,
  time,
  action,
  index = 0,
}) => {
  const DeviceIcon = view.deviceIcon;
  const PlatformIcon = view.platformIcon;

  const meta: { icon?: ReactNode; label: string }[] = [
    ...(view.os ? [{ label: view.os }] : []),
    { icon: <FiMapPin aria-hidden className="h-3 w-3" />, label: view.location },
    { icon: <FiClock aria-hidden className="h-3 w-3" />, label: time },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      /* 列表再长也只在首屏错峰，后面的行不再排队等动画 */
      transition={{ delay: Math.min(index, 8) * 0.04 }}
      className={cn(
        'flex items-center gap-3 rounded-md border p-3 transition-colors sm:px-4',
        current ? 'border-accent/35 bg-accent-soft' : 'border-line bg-surface-2/40'
      )}
    >
      <span
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-md',
          current ? 'bg-accent-soft-strong text-accent' : 'bg-surface-3 text-fg-muted'
        )}
      >
        <DeviceIcon aria-hidden className="h-5 w-5" />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {/* 平台类型：图标 + 悬浮提示 + 读屏文字 */}
          <span
            title={view.platformLabel}
            className={cn(
              'inline-flex shrink-0 items-center',
              current ? 'text-accent' : 'text-fg-muted'
            )}
          >
            <PlatformIcon aria-hidden className="h-4 w-4" />
            <span className="sr-only">{view.platformLabel}</span>
          </span>
          <p className="min-w-0 truncate text-md font-medium text-fg">{view.title}</p>
          {badges}
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-muted">
          {meta.map((item, i) => (
            <span key={i} className="inline-flex min-w-0 items-center gap-1">
              {item.icon}
              <span className="truncate">{item.label}</span>
            </span>
          ))}
        </div>
      </div>

      {action && <DeviceRowActionButton {...action} />}
    </motion.div>
  );
};

/** 行右侧的危险动作（注销会话 / 移除设备）：窄屏只留图标，宽屏补文字 */
const DeviceRowActionButton: React.FC<DeviceRowAction> = ({
  label,
  icon,
  loading = false,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={loading}
    aria-label={label}
    className="ml-1 inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-danger transition-colors hover:bg-danger-soft disabled:pointer-events-none disabled:opacity-50"
  >
    {loading ? <Spinner size="sm" /> : icon}
    <span className="hidden sm:inline">{label}</span>
  </button>
);

/** 「当前设备 / 当前会话」徽标：同一行里唯一需要抢注意力的东西。
 *  用「surface 底 + accent 描边字」而不是 accent-soft 底 —— 行本身已经是
 *  accent-soft，同色徽标压在深色模式下会糊成一片。 */
export const DeviceBadge: React.FC<{ children: ReactNode }> = ({ children }) => (
  <span className="rounded-full border border-accent/35 bg-surface px-2 py-0.5 text-xs font-medium text-accent">
    {children}
  </span>
);

interface DeviceSectionHeaderProps {
  title: string;
  /** 右侧计数文本 */
  count?: string;
}

export const DeviceSectionHeader: React.FC<DeviceSectionHeaderProps> = ({ title, count }) => (
  <div className="mb-3 flex items-baseline justify-between gap-2">
    <h3 className="text-sm font-semibold text-fg">{title}</h3>
    {count && <span className="shrink-0 text-xs tabular-nums text-fg-subtle">{count}</span>}
  </div>
);

export const DeviceLoading: React.FC<{ label: string }> = ({ label }) => (
  <div className="flex items-center justify-center gap-2.5 rounded-md border border-dashed border-line py-8 text-sm text-fg-muted">
    <Spinner size="sm" />
    <span>{label}</span>
  </div>
);

export const DeviceEmpty: React.FC<{
  icon: ComponentType<{ className?: string }>;
  label: string;
}> = ({ icon, label }) => (
  <EmptyState
    icon={icon}
    title={label}
    className="rounded-md border border-dashed border-line py-8"
  />
);
