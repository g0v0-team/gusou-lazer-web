/**
 * OKLCH ↔ sRGB 颜色工具。
 *
 * 个人资料主题色只保存 HEX，但选择器是按「色相」工作的：滑块给 210°，
 * 生成 oklch(0.70 0.14 210) 对应的 HEX 存到服务端。刷新后必须能把这个 HEX
 * 还原成同一个 210°，否则滑块会跳到别的色相。
 *
 * 因此这里所有转换都在 OKLCH 空间里做：
 * HEX → OKLab → 色相角，与生成时使用同一个色相定义；
 * 反过来生成 HEX 时若色度超出 sRGB 色域，只降低色度、保留 L 与 H，
 * 而不是直接裁剪 RGB 通道 —— 后者会把色相一起拽偏。
 */

export interface OklchColor {
  /** 亮度 0..1 */
  l: number;
  /** 色度（0 为灰） */
  c: number;
  /** 色相角 0..360 */
  h: number;
}

/** 个人资料色的生成参数，参照 fuwari 的 oklch(0.70 0.14 var(--hue)) */
export const PROFILE_COLOR_LIGHTNESS = 0.7;
export const PROFILE_COLOR_CHROMA = 0.14;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

const toHexPair = (value: number): string =>
  Math.round(clamp01(value) * 255)
    .toString(16)
    .padStart(2, '0');

/**
 * 归一化为 #RRGGBB 大写形式。
 * 服务端可能返回不带 # 或小写的颜色，不能直接塞进 style。
 * 无法解析时回退到 fallback。
 */
export const normalizeHexColor = (
  color: string | null | undefined,
  fallback = '#5CA9E5'
): string => {
  if (!color) return fallback;

  const raw = color.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{3,8}$/.test(raw)) return fallback;

  // #RGB → #RRGGBB，#RRGGBBAA 丢弃 alpha
  const expanded =
    raw.length === 3
      ? raw
          .split('')
          .map((char) => char + char)
          .join('')
      : raw.slice(0, 6);

  if (expanded.length !== 6) return fallback;

  return `#${expanded.toUpperCase()}`;
};

/** HEX → OKLCH；无法解析时返回 null */
export const hexToOklch = (hex: string): OklchColor | null => {
  const normalized = normalizeHexColor(hex, '');
  if (!normalized) return null;

  const srgbToLinear = (channel: number): number =>
    channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);

  const r = srgbToLinear(parseInt(normalized.slice(1, 3), 16) / 255);
  const g = srgbToLinear(parseInt(normalized.slice(3, 5), 16) / 255);
  const b = srgbToLinear(parseInt(normalized.slice(5, 7), 16) / 255);

  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const l = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const bLab = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

  const c = Math.sqrt(a * a + bLab * bLab);
  // 色度极低时色相没有意义，按 0 处理，避免浮点噪声给出随机角度
  let h = c < 1e-4 ? 0 : (Math.atan2(bLab, a) * 180) / Math.PI;
  if (h < 0) h += 360;

  return { l, c, h };
};

/**
 * HEX → OKLCH 色相角（0..360 整数）。
 * 与 hueToHex 互为逆运算：hueToHex(210) 的结果再转回来仍是 210。
 * 无法解析时返回 null。
 */
export const hexToHue = (hex: string): number | null => {
  const oklch = hexToOklch(hex);
  if (!oklch) return null;
  return Math.round(oklch.h) % 360;
};

/** OKLCH → 线性 sRGB（可能超出 0..1，用于判断是否需要收缩色度） */
const oklchToLinearRgb = (l: number, c: number, h: number): [number, number, number] => {
  const hRad = (h * Math.PI) / 180;
  const labA = c * Math.cos(hRad);
  const labB = c * Math.sin(hRad);

  const l_ = l + 0.3963377774 * labA + 0.2158037573 * labB;
  const m_ = l - 0.1055613458 * labA - 0.0638541728 * labB;
  const s_ = l - 0.0894841775 * labA - 1.291485548 * labB;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  return [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  ];
};

const isInGamut = (rgb: [number, number, number]): boolean =>
  rgb.every((channel) => channel >= -1e-4 && channel <= 1 + 1e-4);

const linearToSrgb = (value: number): number => {
  const abs = Math.abs(value);
  if (abs <= 0.0031308) return value * 12.92;
  return (Math.sign(value) || 1) * (1.055 * Math.pow(abs, 1 / 2.4) - 0.055);
};

/**
 * 色相角 → HEX。保持亮度与色相，仅在超出 sRGB 色域时降低色度。
 */
export const hueToHex = (
  hue: number,
  lightness = PROFILE_COLOR_LIGHTNESS,
  chroma = PROFILE_COLOR_CHROMA
): string => {
  const h = ((hue % 360) + 360) % 360;
  let c = chroma;

  if (!isInGamut(oklchToLinearRgb(lightness, c, h))) {
    let low = 0;
    let high = c;
    for (let i = 0; i < 24; i += 1) {
      const mid = (low + high) / 2;
      if (isInGamut(oklchToLinearRgb(lightness, mid, h))) {
        low = mid;
      } else {
        high = mid;
      }
    }
    c = low;
  }

  const rgb = oklchToLinearRgb(lightness, c, h).map(linearToSrgb);
  return `#${rgb.map(toHexPair).join('')}`.toUpperCase();
};
