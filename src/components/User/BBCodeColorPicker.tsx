import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FaCheck } from 'react-icons/fa';
import { Popover } from '../primitives/Popover';

interface BBCodeColorPickerProps {
  open: boolean;
  anchor: HTMLElement | null;
  /** 打开时回填的颜色，通常是上一次确认过的值 */
  initialColor: string;
  onClose: () => void;
  onConfirm: (hex: string) => void;
}

const FALLBACK_COLOR = '#5CA9E5';

/** 标准色：两行色相 + 一行中性色，强调色排在最前 */
const STANDARD_COLORS = [
  '#5CA9E5',
  '#3B82F6',
  '#6366F1',
  '#8B5CF6',
  '#A855F7',
  '#D946EF',
  '#EC4899',
  '#F43F5E',
  '#EF4444',
  '#F97316',
  '#F59E0B',
  '#EAB308',
  '#84CC16',
  '#22C55E',
  '#14B8A6',
  '#06B6D4',
  '#111827',
  '#374151',
  '#6B7280',
  '#9CA3AF',
  '#D1D5DB',
  '#E5E7EB',
  '#F3F4F6',
  '#FFFFFF',
];

interface Rgb {
  r: number;
  g: number;
  b: number;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const hexToRgb = (hex: string): Rgb | null => {
  const normalized = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-f]{3}$|^[0-9a-f]{6}$/i.test(normalized)) return null;

  const full =
    normalized.length === 3
      ? normalized
          .split('')
          .map((char) => char + char)
          .join('')
      : normalized;

  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
};

const rgbToHex = ({ r, g, b }: Rgb): string =>
  `#${[r, g, b]
    .map((channel) => clamp(Math.round(channel), 0, 255).toString(16).padStart(2, '0'))
    .join('')}`.toUpperCase();

/** 只用来定位色环上的游标，不需要很高的精度 */
const rgbToHsv = ({ r, g, b }: Rgb): { h: number; s: number; v: number } => {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === rn) h = 60 * (((gn - bn) / delta) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / delta + 2);
    else h = 60 * ((rn - gn) / delta + 4);
  }

  return { h: (h + 360) % 360, s: max === 0 ? 0 : delta / max, v: max };
};

const hsvToRgb = (h: number, s: number, v: number): Rgb => {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;

  const [r1, g1, b1] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
};

/** 色环的直径与游标半径，改尺寸时两处一起改 */
const WHEEL_SIZE = 104;
const WHEEL_KNOB_RADIUS = WHEEL_SIZE / 2 - 7;

/**
 * 颜色浮层：上半部分是标准色板，下半部分是「色环 + RGB/HEX 输入」的自定义区。
 *
 * 色环只负责色相，饱和度与明度沿用当前颜色；要精确取值就走右侧输入框。
 */
const BBCodeColorPicker: React.FC<BBCodeColorPickerProps> = ({
  open,
  anchor,
  initialColor,
  onClose,
  onConfirm,
}) => {
  const { t } = useTranslation();
  const [rgb, setRgb] = useState<Rgb>(() => hexToRgb(initialColor) ?? hexToRgb(FALLBACK_COLOR)!);
  const [hexInput, setHexInput] = useState(() =>
    rgbToHex(hexToRgb(initialColor) ?? { r: 92, g: 169, b: 229 })
  );
  const wheelRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  // 每次打开都回到上次确认的颜色，避免沿用上一次的临时编辑
  useEffect(() => {
    if (!open) return;
    const parsed = hexToRgb(initialColor) ?? hexToRgb(FALLBACK_COLOR)!;
    setRgb(parsed);
    setHexInput(rgbToHex(parsed));
  }, [initialColor, open]);

  const hex = rgbToHex(rgb);
  const hue = useMemo(() => rgbToHsv(rgb).h, [rgb]);

  const applyRgb = (next: Rgb) => {
    setRgb(next);
    setHexInput(rgbToHex(next).replace('#', ''));
  };

  const pickHueFromPointer = (clientX: number, clientY: number) => {
    const element = wheelRef.current;
    if (!element) return;

    const rect = element.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);

    // 中心预览圆点不参与取色，否则鼠标靠近圆心时角度会剧烈抖动
    if (Math.hypot(dx, dy) < rect.width * 0.26) return;

    let degrees = (Math.atan2(dx, -dy) * 180) / Math.PI;
    if (degrees < 0) degrees += 360;

    const { s, v } = rgbToHsv(rgb);
    // 纯灰没有色相可言，第一次转色环时抬高饱和度，否则转了也看不出变化
    applyRgb(hsvToRgb(degrees, s < 0.05 ? 1 : s, s < 0.05 ? Math.max(v, 0.9) : v));
  };

  const handleHexChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9a-f]/gi, '').slice(0, 6);
    setHexInput(cleaned);
    const parsed = hexToRgb(cleaned);
    if (parsed) setRgb(parsed);
  };

  const handleChannelChange = (channel: keyof Rgb, raw: string) => {
    const value = raw === '' ? 0 : clamp(Number.parseInt(raw, 10), 0, 255);
    applyRgb({ ...rgb, [channel]: value });
  };

  const markerAngle = (hue * Math.PI) / 180;
  const markerLeft = WHEEL_SIZE / 2 + Math.sin(markerAngle) * WHEEL_KNOB_RADIUS;
  const markerTop = WHEEL_SIZE / 2 - Math.cos(markerAngle) * WHEEL_KNOB_RADIUS;

  return (
    <Popover
      open={open}
      anchor={anchor}
      onClose={onClose}
      width={300}
      role="dialog"
      autoFocus={false}
      z="toast"
    >
      <div className="space-y-4 p-3.5">
        <section className="space-y-2">
          <h3 className="text-sm font-semibold tracking-[0.06em] text-text-secondary">
            {t('profile.bbcodeEditor.colorPicker.standard')}
          </h3>
          <div className="grid grid-cols-8 gap-1.5">
            {STANDARD_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => applyRgb(hexToRgb(color)!)}
                title={color}
                aria-label={color}
                className={`h-6 w-6 rounded-[7px] ring-1 ring-inset ring-black/10 transition-transform hover:scale-110 ${
                  hex === color ? 'ring-2 ring-osu-pink ring-offset-2 ring-offset-card' : ''
                }`}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold tracking-[0.06em] text-text-secondary">
            {t('profile.bbcodeEditor.colorPicker.custom')}
          </h3>

          <div className="flex items-start gap-3">
            {/* 色环：conic-gradient 铺满，再用径向 mask 挖空中心成环 */}
            <div
              ref={wheelRef}
              role="slider"
              tabIndex={0}
              aria-label={t('profile.bbcodeEditor.colorPicker.hue')}
              aria-valuemin={0}
              aria-valuemax={360}
              aria-valuenow={Math.round(hue)}
              onPointerDown={(event) => {
                event.preventDefault();
                draggingRef.current = true;
                event.currentTarget.setPointerCapture(event.pointerId);
                pickHueFromPointer(event.clientX, event.clientY);
              }}
              onPointerMove={(event) => {
                if (draggingRef.current) pickHueFromPointer(event.clientX, event.clientY);
              }}
              onPointerUp={(event) => {
                draggingRef.current = false;
                event.currentTarget.releasePointerCapture(event.pointerId);
              }}
              onPointerCancel={() => {
                draggingRef.current = false;
              }}
              className="relative flex-shrink-0 cursor-crosshair touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-osu-pink/40"
              style={{ width: WHEEL_SIZE, height: WHEEL_SIZE }}
            >
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  background:
                    'conic-gradient(from 0deg, #FF0000, #FFFF00, #00FF00, #00FFFF, #0000FF, #FF00FF, #FF0000)',
                  WebkitMaskImage:
                    'radial-gradient(farthest-side, transparent calc(100% - 15px), #000 calc(100% - 14px))',
                  maskImage:
                    'radial-gradient(farthest-side, transparent calc(100% - 15px), #000 calc(100% - 14px))',
                }}
              />
              <div
                className="absolute left-1/2 top-1/2 h-[52px] w-[52px] -translate-x-1/2 -translate-y-1/2 rounded-full ring-1 ring-inset ring-black/10"
                style={{ backgroundColor: hex }}
              />
              <span
                className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.25)]"
                style={{ left: markerLeft, top: markerTop, backgroundColor: hex }}
              />
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="grid grid-cols-3 gap-1.5">
                {(['r', 'g', 'b'] as const).map((channel) => (
                  <label
                    key={channel}
                    className="flex h-8 items-center gap-1 rounded-lg border border-default bg-black/[0.02] px-1.5 transition-colors focus-within:border-osu-pink/50 dark:bg-white/[0.03]"
                  >
                    <span className="text-xs uppercase text-text-muted">{channel}</span>
                    <input
                      type="number"
                      min={0}
                      max={255}
                      value={rgb[channel]}
                      onChange={(event) => handleChannelChange(channel, event.target.value)}
                      aria-label={t(`profile.bbcodeEditor.colorPicker.${channel}`)}
                      className="w-full min-w-0 bg-transparent font-mono text-sm text-text-primary outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    />
                  </label>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <div className="flex h-8 min-w-0 flex-1 items-center rounded-lg border border-default bg-black/[0.02] px-2 transition-colors focus-within:border-osu-pink/50 dark:bg-white/[0.03]">
                  <span className="text-xs text-text-muted">#</span>
                  <input
                    value={hexInput.replace('#', '')}
                    onChange={(event) => handleHexChange(event.target.value)}
                    onBlur={() => setHexInput(hex.replace('#', ''))}
                    maxLength={6}
                    spellCheck={false}
                    aria-label={t('profile.bbcodeEditor.colorPicker.hex')}
                    className="w-full bg-transparent px-1 font-mono text-sm uppercase tracking-wide text-text-primary outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onConfirm(hex);
                    onClose();
                  }}
                  title={t('profile.bbcodeEditor.colorPicker.apply')}
                  aria-label={t('profile.bbcodeEditor.colorPicker.apply')}
                  className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-osu-pink text-white transition-opacity hover:opacity-90"
                >
                  <FaCheck className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </Popover>
  );
};

export default BBCodeColorPicker;
