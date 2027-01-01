import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { FiChevronDown, FiMoreHorizontal } from 'react-icons/fi';
import { Puzzle } from 'lucide-react';
import {
  useFloating,
  autoUpdate,
  offset,
  flip,
  shift,
  size,
  useDismiss,
  useInteractions,
  FloatingFocusManager,
} from '@floating-ui/react';
import type { GameMode, MainGameMode } from '@/types';
import { GAME_MODE_NAMES, GAME_MODE_GROUPS, MAIN_MODE_ICONS, getGameModeColor } from '@/types';
import { useProfileColor } from '@/contexts/ProfileColorContext';
import { useGameModes } from '@/hooks/useGameModes';
import { getExtraGameModes } from '@/utils/gameModes';

const MAIN_GAME_MODES: readonly MainGameMode[] = ['osu', 'taiko', 'fruits', 'mania'];

interface ModeDropdownOption {
  mode: GameMode;
  label: string;
}

interface ModeDropdownProps {
  options: ModeDropdownOption[];
  isOpen: boolean;
  onClose: () => void;
  selectedMode: GameMode;
  onSelectMode: (mode: GameMode) => void;
  getBrandColor: (mode: GameMode) => string;
  buttonRef: React.RefObject<HTMLButtonElement | null>;
}

const ModeDropdown: React.FC<ModeDropdownProps> = ({
  options,
  isOpen,
  onClose,
  selectedMode,
  onSelectMode,
  getBrandColor,
  buttonRef,
}) => {
  const { refs, floatingStyles, context } = useFloating({
    open: isOpen,
    onOpenChange: (open) => {
      if (!open) onClose();
    },
    placement: 'bottom-end',
    strategy: 'absolute',
    elements: {
      reference: buttonRef.current,
    },
    middleware: [
      offset(8),
      flip({
        fallbackPlacements: ['top-end', 'bottom-start', 'top-start'],
        padding: 8,
      }),
      shift({ padding: 8 }),
      size({
        apply({ availableWidth, availableHeight, elements }) {
          Object.assign(elements.floating.style, {
            maxWidth: `${Math.max(144, Math.min(availableWidth, 320))}px`,
            maxHeight: `${Math.min(availableHeight - 16, 300)}px`,
            overflowY: 'auto',
          });
        },
        padding: 8,
      }),
    ],
    whileElementsMounted: autoUpdate,
  });

  const dismiss = useDismiss(context);
  const { getFloatingProps } = useInteractions([dismiss]);

  if (!isOpen) return null;

  return (
    <FloatingFocusManager context={context} modal={false}>
      <motion.div
        ref={refs.setFloating}
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.2, ease: [0.25, 0.46, 0.45, 0.94] }}
        className="z-pop min-w-36 rounded-lg p-1.5 backdrop-blur-xl shadow-2xl"
        style={{
          ...floatingStyles,
          background: 'var(--float-panel-bg)',
          border: '1px solid var(--border-color)',
          marginTop: '46px',
        }}
        {...getFloatingProps()}
      >
        {options.map((option, index) => (
          <motion.button
            key={option.mode}
            type="button"
            onClick={() => {
              onSelectMode(option.mode);
              onClose();
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: index * 0.05, duration: 0.2, ease: [0.25, 0.46, 0.45, 0.94] }}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className={`w-full text-left px-3 py-2.5 rounded-md font-medium transition-all duration-200 text-sm hover:bg-card-hover`}
            style={{
              backgroundColor: selectedMode === option.mode ? getBrandColor(option.mode) : 'transparent',
              color: selectedMode === option.mode ? 'white' : 'var(--text-primary)',
            }}
          >
            {option.label}
          </motion.button>
        ))}
      </motion.div>
    </FloatingFocusManager>
  );
};

interface GameModeSelectorProps {
  selectedMode?: GameMode;
  onModeChange: (mode: GameMode) => void;
  className?: string;
  variant?: 'compact' | 'full';
  mainModesOnly?: boolean; // 只显示主模式
}

const GameModeSelector: React.FC<GameModeSelectorProps> = ({
  selectedMode = 'osu',
  onModeChange,
  className = '',
  variant = 'full',
  mainModesOnly = false,
}) => {
  const { t } = useTranslation();
  const [showSubModes, setShowSubModes] = useState<MainGameMode | null>(null);
  const [showExtraModes, setShowExtraModes] = useState(false);
  const [hoveredMode, setHoveredMode] = useState<MainGameMode | null>(null);
  const modeSelectRef = useRef<HTMLDivElement>(null);
  const { profileColor } = useProfileColor();
  const { modes: availableModes } = useGameModes();

  const availableNames = new Set(availableModes.map((mode) => mode.name));
  const mainGroups = MAIN_GAME_MODES.map((main) => ({
    main,
    modes: GAME_MODE_GROUPS[main].filter((mode) => availableNames.has(mode)),
  })).filter((group) => group.modes.length > 0);
  const extraModes = getExtraGameModes(availableModes);
  const selectedExtraInfo = extraModes.find((info) => info.name === selectedMode);

  const selectedMainMode = (Object.keys(GAME_MODE_GROUPS) as MainGameMode[]).find((mainMode) =>
    GAME_MODE_GROUPS[mainMode].includes(selectedMode)
  );

  // 获取实际的颜色值 - 如果是主题色模式，使用 profileColor
  const getBrandColor = (mode: GameMode): string => {
    const colorValue = getGameModeColor(mode);
    // 如果颜色值包含 CSS 变量，则使用当前的 profileColor
    if (colorValue.includes('var(--profile-color')) {
      return profileColor;
    }
    return colorValue;
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (modeSelectRef.current && !modeSelectRef.current.contains(event.target as Node)) {
        setShowSubModes(null);
        setShowExtraModes(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 为每个按钮创建 refs，必须保持 Hook 调用顺序稳定
  const osuRef = useRef<HTMLButtonElement>(null);
  const taikoRef = useRef<HTMLButtonElement>(null);
  const fruitsRef = useRef<HTMLButtonElement>(null);
  const maniaRef = useRef<HTMLButtonElement>(null);
  const extraRef = useRef<HTMLButtonElement>(null);

  const getButtonRef = (mainMode: MainGameMode) => {
    switch (mainMode) {
      case 'osu':
        return osuRef;
      case 'taiko':
        return taikoRef;
      case 'fruits':
        return fruitsRef;
      case 'mania':
        return maniaRef;
    }
  };

  const handleMainModeClick = (mainMode: MainGameMode, groupModes: GameMode[]) => {
    setShowExtraModes(false);
    // 如果只显示主模式，直接选择第一个（主模式）
    if (mainModesOnly) {
      onModeChange(groupModes[0]);
      return;
    }

    const hasSubModes = groupModes.length > 1;
    if (!hasSubModes) {
      onModeChange(groupModes[0]);
      return;
    }
    setShowSubModes(showSubModes === mainMode ? null : mainMode);
  };

  if (variant === 'compact') {
    return (
      <div className={`relative ${className}`} ref={modeSelectRef}>
        <div className="flex gap-2">
          {mainGroups.map(({ main: mainMode, modes: groupModes }) => {
            const isActive = selectedMainMode === mainMode;
            const isHovered = hoveredMode === mainMode;
            const hasSubModes = !mainModesOnly && groupModes.length > 1;
            const isExpanded = showSubModes === mainMode;
            // 当主模式被选中且有子模式时，保持展开状态；或者在悬停/下拉打开时展开
            const shouldExpand = isExpanded || (isHovered && hasSubModes && !showSubModes) || (isActive && hasSubModes);

            const brand = getBrandColor(groupModes[0]);

            return (
              <div
                key={mainMode}
                className="relative"
                onMouseEnter={() => setHoveredMode(mainMode)}
                onMouseLeave={() => setHoveredMode(null)}
              >
                <motion.button
                  ref={getButtonRef(mainMode)}
                  type="button"
                  onClick={() => handleMainModeClick(mainMode, groupModes)}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className={`relative flex items-center justify-center rounded-lg font-medium text-sm transition-colors duration-200 overflow-hidden border ${
                    isActive ? 'shadow-lg' : 'shadow-sm'
                  }`}
                  style={{
                    height: '40px',
                    backgroundColor: isActive ? brand : 'var(--card-bg)',
                    borderColor: isActive ? `${brand}66` : 'var(--border-color)',
                    boxShadow: isActive ? `0 4px 14px ${brand}30` : undefined,
                    color: isActive ? 'white' : 'var(--text-primary)',
                  }}
                  animate={{ width: shouldExpand ? '60px' : '48px' }}
                  transition={{ duration: 0.25, ease: [0.25, 0.46, 0.45, 0.94] }}
                >
                  {/* 图标容器 */}
                  <motion.div
                    className="flex items-center justify-center"
                    animate={{ x: shouldExpand ? -6 : 0 }}
                    transition={{ duration: 0.25, ease: [0.25, 0.46, 0.45, 0.94] }}
                  >
                    <i
                      className={`${MAIN_MODE_ICONS[mainMode]} text-xl transition-colors duration-200`}
                      style={{ color: isActive ? 'white' : 'currentColor' }}
                    />
                  </motion.div>

                  {/* 箭头指示器 */}
                  {hasSubModes && (
                    <motion.div
                      className="absolute right-[8px] flex items-center justify-center"
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: shouldExpand ? 1 : 0, scale: shouldExpand ? 1 : 0.8 }}
                      transition={{ duration: 0.25, ease: [0.25, 0.46, 0.45, 0.94] }}
                    >
                      <motion.div
                        animate={{ rotate: isExpanded ? -180 : 0 }}
                        transition={{ duration: 0.2, ease: [0.25, 0.46, 0.45, 0.94] }}
                      >
                        <FiChevronDown
                          size={13}
                          style={
                            isActive
                              ? { color: 'white', opacity: 0.8 }
                              : { color: 'var(--text-secondary)', opacity: 0.6 }
                          }
                        />
                      </motion.div>
                    </motion.div>
                  )}

                  {/* 悬停背景效果（品牌色薄罩） */}
                  {!isActive && (
                    <motion.div
                      className="absolute inset-0 rounded-lg opacity-0"
                      animate={{ opacity: isHovered ? 0.08 : 0 }}
                      transition={{ duration: 0.2 }}
                      style={{ backgroundColor: brand }}
                    />
                  )}
                </motion.button>

                {/* 子模式下拉菜单 */}
                {hasSubModes && (
                  <ModeDropdown
                    options={groupModes.map((mode) => ({
                      mode,
                      label: GAME_MODE_NAMES[mode] ?? mode,
                    }))}
                    isOpen={showSubModes === mainMode}
                    onClose={() => setShowSubModes(null)}
                    selectedMode={selectedMode}
                    onSelectMode={onModeChange}
                    getBrandColor={getBrandColor}
                    buttonRef={getButtonRef(mainMode)}
                  />
                )}
              </div>
            );
          })}

          {!mainModesOnly && extraModes.length > 0 && (
            <div className="relative">
              <motion.button
                ref={extraRef}
                type="button"
                onClick={() => {
                  setShowSubModes(null);
                  setShowExtraModes((open) => !open);
                }}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className={`relative flex items-center justify-center rounded-lg font-medium text-sm transition-colors duration-200 overflow-hidden border ${
                  selectedExtraInfo ? 'shadow-lg' : 'shadow-sm'
                }`}
                style={{
                  height: '40px',
                  width: '48px',
                  backgroundColor: selectedExtraInfo ? getBrandColor(selectedExtraInfo.name) : 'var(--card-bg)',
                  borderColor: selectedExtraInfo ? `${getBrandColor(selectedExtraInfo.name)}66` : 'var(--border-color)',
                  boxShadow: selectedExtraInfo ? `0 4px 14px ${getBrandColor(selectedExtraInfo.name)}30` : undefined,
                  color: selectedExtraInfo ? 'white' : 'var(--text-primary)',
                }}
                aria-label={
                  selectedExtraInfo
                    ? `${t('common.gameModes.customRulesets')}: ${selectedExtraInfo.readable || selectedExtraInfo.name}`
                    : t('common.gameModes.more')
                }
                aria-expanded={showExtraModes}
                title={
                  selectedExtraInfo ? selectedExtraInfo.readable || selectedExtraInfo.name : t('common.gameModes.more')
                }
              >
                <FiMoreHorizontal
                  size={20}
                  className="transition-colors duration-200"
                  style={{ color: selectedExtraInfo ? 'white' : 'currentColor' }}
                />
              </motion.button>

              <ModeDropdown
                options={extraModes.map((info) => ({
                  mode: info.name,
                  label: info.readable || info.name,
                }))}
                isOpen={showExtraModes}
                onClose={() => setShowExtraModes(false)}
                selectedMode={selectedMode}
                onSelectMode={onModeChange}
                getBrandColor={getBrandColor}
                buttonRef={extraRef}
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  // 完整版本
  const fullModes = mainModesOnly
    ? availableModes.filter((info) => MAIN_GAME_MODES.includes(info.name as MainGameMode))
    : availableModes;

  return (
    <div className={`grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 ${className}`}>
      {fullModes.map((info) => {
        const mode = info.name;
        const mainMode = MAIN_GAME_MODES.find((main) => GAME_MODE_GROUPS[main].includes(mode));
        const brand = getBrandColor(mode);
        const label = mainMode ? (GAME_MODE_NAMES[mode] ?? info.readable) : info.readable || info.name;

        return (
          <motion.button
            key={mode}
            type="button"
            onClick={() => onModeChange(mode)}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            className={`relative rounded-xl font-medium transition-all duration-200 flex flex-col items-center justify-center gap-2 overflow-hidden group border shadow-sm`}
            style={{
              minHeight: '64px',
              padding: '8px 4px',
              backgroundColor: selectedMode === mode ? brand : 'var(--card-bg)',
              borderColor: selectedMode === mode ? `${brand}66` : 'var(--border-color)',
              boxShadow: selectedMode === mode ? `0 4px 16px ${brand}25` : undefined,
              color: selectedMode === mode ? 'white' : 'var(--text-primary)',
            }}
          >
            {/* 图标 */}
            <motion.div
              animate={{ scale: selectedMode === mode ? 1.05 : 1 }}
              whileHover={{
                scale: selectedMode !== mode ? 1.1 : 1.05,
                rotate: selectedMode !== mode ? 5 : 0,
              }}
              transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            >
              {mainMode ? (
                <i
                  className={`${MAIN_MODE_ICONS[mainMode]} text-xl transition-colors duration-200`}
                  style={{ color: selectedMode === mode ? 'white' : 'currentColor' }}
                />
              ) : (
                <Puzzle
                  className="h-5 w-5 transition-colors duration-200"
                  style={{ color: selectedMode === mode ? 'white' : 'currentColor' }}
                  aria-hidden="true"
                />
              )}
            </motion.div>

            <motion.span className="text-xs font-semibold transition-colors duration-200 text-center leading-tight px-1">
              {label}
            </motion.span>

            {/* 悬停效果背景（品牌色薄罩） */}
            {selectedMode !== mode && (
              <motion.div
                className="absolute inset-0 rounded-xl opacity-0 group-hover:opacity-15 transition-opacity duration-200"
                style={{ backgroundColor: brand }}
              />
            )}

            {/* 选中状态动画背景（品牌色更深薄罩） */}
            {selectedMode === mode && (
              <motion.div
                layoutId="selected-bg-full"
                className="absolute inset-0 rounded-xl"
                style={{ backgroundColor: brand, opacity: 0.18 }}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              />
            )}
          </motion.button>
        );
      })}
    </div>
  );
};

export default GameModeSelector;
