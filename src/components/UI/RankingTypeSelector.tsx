import React, { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FiAward, FiChevronDown, FiTrendingUp } from 'react-icons/fi';
import { Popover, PopoverItem } from '../primitives/Popover';
import type { RankingType } from '../../types';

interface RankingTypeSelectorProps {
  value: RankingType;
  onChange: (value: RankingType) => void;
  className?: string;
}

const RankingTypeSelector: React.FC<RankingTypeSelectorProps> = ({
  value,
  onChange,
  className = '',
}) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const rankingTypes = [
    {
      value: 'performance' as RankingType,
      label: t('rankings.rankingTypes.performance'),
      icon: FiTrendingUp,
      description: 'pp',
    },
    {
      value: 'score' as RankingType,
      label: t('rankings.rankingTypes.score'),
      icon: FiAward,
      description: 'Total Score',
    },
  ];

  const currentType = rankingTypes.find((type) => type.value === value);

  const handleToggle = useCallback(() => {
    setAnchor(triggerRef.current);
    setIsOpen((prev) => !prev);
  }, []);

  const handleSelect = useCallback(
    (selectedValue: RankingType) => {
      setIsOpen(false);
      onChange(selectedValue);
    },
    [onChange]
  );

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors sm:min-h-12 sm:px-4 ${
          isOpen
            ? 'border-accent bg-surface text-fg ring-2 ring-accent/25'
            : 'border-line bg-surface text-fg hover:border-line-strong'
        }`}
        aria-label={t('rankings.rankingTypes.label')}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
      >
        <span className="flex items-center gap-2">
          {currentType && (
            <>
              <currentType.icon size={16} className="text-accent" />
              <span>{currentType.label}</span>
            </>
          )}
        </span>

        <FiChevronDown
          size={14}
          className={`shrink-0 text-fg-subtle transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      <Popover
        open={isOpen}
        anchor={anchor}
        onClose={() => setIsOpen(false)}
        matchAnchorWidth
        gap={4}
        role="listbox"
        label={t('rankings.rankingTypes.label')}
      >
        {rankingTypes.map((type) => {
          const IconComponent = type.icon;
          const isSelected = type.value === value;

          return (
            <PopoverItem
              key={type.value}
              selected={isSelected}
              icon={<IconComponent size={16} className="shrink-0" />}
              description={type.description}
              onClick={() => handleSelect(type.value)}
            >
              {type.label}
            </PopoverItem>
          );
        })}
      </Popover>
    </div>
  );
};

export default RankingTypeSelector;
