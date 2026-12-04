import React from 'react';
import { ChevronDown } from 'lucide-react';

interface ChannelSectionProps {
  title: string;
  count: number;
  expanded: boolean;
  onToggle: () => void;
  /** 标题右侧的图标按钮（公共频道刷新等） */
  action?: React.ReactNode;
  /** 收起时的提示不给渲染，展开且为空时显示 */
  emptyHint?: string;
  children: React.ReactNode;
}

/**
 * 侧栏分节：小号分组标题 + 折叠箭头。
 * 标题本身可点击折叠/展开；收起时在标题后补一个条目数，
 * 否则用户看不出这一节里藏了几个频道。
 */
const ChannelSection: React.FC<ChannelSectionProps> = ({
  title,
  count,
  expanded,
  onToggle,
  action,
  emptyHint,
  children,
}) => {
  return (
    <section>
      <div className="flex items-center">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className="group flex min-w-0 flex-1 items-center gap-1 rounded-md px-2.5 pb-1.5 pt-2.5 text-left"
        >
          <ChevronDown
            size={12}
            aria-hidden="true"
            className={`flex-shrink-0 text-text-muted transition-transform duration-150 ${
              expanded ? '' : '-rotate-90'
            }`}
          />
          <span className="truncate text-[11px] font-bold uppercase tracking-[0.1em] text-text-muted transition-colors group-hover:text-text-secondary">
            {title}
          </span>
          {!expanded && count > 0 && (
            <span className="flex-shrink-0 text-2xs leading-none tabular-nums text-text-muted/70">
              {count}
            </span>
          )}
        </button>

        {action}
      </div>

      {expanded && (
        <div className="space-y-0.5">
          {count === 0 && emptyHint ? (
            <p className="px-2.5 pb-1 text-[11px] text-text-muted">{emptyHint}</p>
          ) : (
            children
          )}
        </div>
      )}
    </section>
  );
};

export default ChannelSection;
