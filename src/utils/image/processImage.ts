/**
 * 图像裁剪与编码的纯函数层。
 *
 * 只依赖 DOM，不依赖 React 与具体业务，头像 / 头图 / 团队资产共用同一套实现。
 * 关键约束：裁剪框坐标是 CSS 像素，输出尺寸必须按 naturalSize / renderedSize 还原回源图像素，
 * 否则高分屏或小预览框会把输出压到预览尺寸。
 */

export type OutputMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface CropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CropOptions {
  /** 输出尺寸上限，等比收缩，不做放大 */
  maxWidth: number;
  maxHeight: number;
  /** 仅对有损格式生效 */
  quality?: number;
  /** 默认 auto：有透明像素输出 PNG，否则输出 JPEG */
  output?: OutputMime | 'auto';
  /** JPEG 输出时透明区域的填充色，避免编码成黑底 */
  background?: string;
}

export interface CropResult {
  blob: Blob;
  /** 实际编码格式，可能与请求的不同（浏览器不支持 WebP 时会回落到 PNG） */
  mime: OutputMime;
  width: number;
  height: number;
}

export interface RotatedSource {
  url: string;
  width: number;
  height: number;
  /** true 表示新建的 objectURL，调用方用完后需要 revoke */
  owned: boolean;
}

/** 旋转中间图允许的最大单边，超过则等比缩小；最终输出另有 maxWidth/maxHeight 兜底 */
const MAX_SOURCE_EDGE = 4096;
const ALPHA_SAMPLE_SIZE = 64;

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const loadImageElement = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('image-load-failed'));
    image.src = src;
  });

const requireContext = (
  canvas: HTMLCanvasElement,
  options?: CanvasRenderingContext2DSettings
): CanvasRenderingContext2D => {
  const context = canvas.getContext('2d', options);
  if (!context) throw new Error('canvas-context-unavailable');
  return context;
};

const encodeCanvas = (canvas: HTMLCanvasElement, mime: OutputMime, quality?: number): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('image-encode-failed'));
          return;
        }
        resolve(blob);
      },
      mime,
      quality
    );
  });

const resolveOutputMime = (preferred: OutputMime | 'auto', transparent: boolean): OutputMime => {
  if (preferred !== 'auto') return preferred;
  return transparent ? 'image/png' : 'image/jpeg';
};

/** 缩略采样判断是否有半透明像素，成本固定，不受原图尺寸影响 */
const hasTransparency = (image: HTMLImageElement, area: CropArea): boolean => {
  const canvas = document.createElement('canvas');
  canvas.width = ALPHA_SAMPLE_SIZE;
  canvas.height = ALPHA_SAMPLE_SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return false;

  context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, ALPHA_SAMPLE_SIZE, ALPHA_SAMPLE_SIZE);

  const { data } = context.getImageData(0, 0, ALPHA_SAMPLE_SIZE, ALPHA_SAMPLE_SIZE);
  for (let index = 3; index < data.length; index += 4) {
    if (data[index] < 255) return true;
  }
  return false;
};

export const cropToBlob = async (
  image: HTMLImageElement,
  crop: CropArea,
  options: CropOptions
): Promise<CropResult> => {
  const { maxWidth, maxHeight, quality = 0.9, output = 'auto', background = '#ffffff' } = options;

  const renderedWidth = image.width || image.naturalWidth;
  const renderedHeight = image.height || image.naturalHeight;
  if (!renderedWidth || !renderedHeight) throw new Error('image-not-rendered');

  // 裁剪框是渲染尺寸下的坐标，换算成源图像素
  const scaleX = image.naturalWidth / renderedWidth;
  const scaleY = image.naturalHeight / renderedHeight;

  const sourceX = Math.min(Math.max(0, crop.x * scaleX), image.naturalWidth - 1);
  const sourceY = Math.min(Math.max(0, crop.y * scaleY), image.naturalHeight - 1);
  const sourceWidth = Math.min(image.naturalWidth - sourceX, crop.width * scaleX);
  const sourceHeight = Math.min(image.naturalHeight - sourceY, crop.height * scaleY);
  if (sourceWidth < 1 || sourceHeight < 1) throw new Error('crop-area-empty');

  // 先按源图像素定尺寸，再按上限等比收缩：输出分辨率不再取决于预览框大小
  const shrink = Math.min(1, maxWidth / sourceWidth, maxHeight / sourceHeight);
  const outputWidth = Math.max(1, Math.round(sourceWidth * shrink));
  const outputHeight = Math.max(1, Math.round(sourceHeight * shrink));

  const canvas = document.createElement('canvas');
  canvas.width = outputWidth;
  canvas.height = outputHeight;
  const context = requireContext(canvas);

  const transparent = hasTransparency(image, {
    x: sourceX,
    y: sourceY,
    width: sourceWidth,
    height: sourceHeight,
  });
  const mime = resolveOutputMime(output, transparent);

  // JPEG 无 alpha 通道，透明区域会被编码成黑色，先铺底色
  if (mime === 'image/jpeg') {
    context.fillStyle = background;
    context.fillRect(0, 0, outputWidth, outputHeight);
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, outputWidth, outputHeight);

  const blob = await encodeCanvas(canvas, mime, quality);
  const actualMime = (blob.type || mime) as OutputMime;

  return { blob, mime: actualMime, width: outputWidth, height: outputHeight };
};

/** 按实际编码格式决定扩展名，避免出现 .png 文件里装着 JPEG 内容 */
export const createImageFile = (blob: Blob, baseName: string): File => {
  const extension = EXTENSION_BY_MIME[blob.type] ?? 'jpg';
  // 中文或特殊字符名清洗后会退化成一串连接符，此时回落到通用名
  const stem = (baseName.replace(/\.[^./\\]+$/, '') || 'image')
    .replace(/[^\w.-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 64);

  return new File([blob], `${stem || 'image'}.${extension}`, {
    type: blob.type || 'image/jpeg',
    lastModified: Date.now(),
  });
};

/**
 * 用 canvas 重新渲染旋转后的源图，替代对 <img> 施加 CSS transform。
 * 旋转交给 canvas 后，裁剪框坐标与被裁剪内容始终对齐。
 */
export const rotateImageSource = async (src: string, quarterTurns: number): Promise<RotatedSource> => {
  const image = await loadImageElement(src);
  const turns = ((quarterTurns % 4) + 4) % 4;
  const naturalWidth = image.naturalWidth;
  const naturalHeight = image.naturalHeight;

  if (turns === 0) return { url: src, width: naturalWidth, height: naturalHeight, owned: false };

  const swapped = turns % 2 === 1;
  const rawWidth = swapped ? naturalHeight : naturalWidth;
  const rawHeight = swapped ? naturalWidth : naturalHeight;
  const shrink = Math.min(1, MAX_SOURCE_EDGE / Math.max(rawWidth, rawHeight));
  const width = Math.max(1, Math.round(rawWidth * shrink));
  const height = Math.max(1, Math.round(rawHeight * shrink));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = requireContext(canvas);

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.translate(width / 2, height / 2);
  context.rotate((turns * Math.PI) / 2);

  // 旋转后宽高互换，绘制尺寸要跟着换，缩放才能一致生效
  const drawWidth = swapped ? height : width;
  const drawHeight = swapped ? width : height;
  context.drawImage(image, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);

  const blob = await encodeCanvas(canvas, 'image/png');
  return { url: URL.createObjectURL(blob), width, height, owned: true };
};

/** 把宽高比折算成最简整数比文案，1.5 → 3:2、16/9 → 16:9 */
export const formatAspectRatio = (ratio: number): string => {
  if (!Number.isFinite(ratio) || ratio <= 0) return '1:1';

  // 16/9 这类比值用十进制缩放会丢掉精度（1778:1000 约不出 16:9），
  // 直接按分母 1..20 逐个试探，命中误差 < 0.5% 的第一个即可。
  for (let denominator = 1; denominator <= 20; denominator += 1) {
    const numerator = Math.round(ratio * denominator);
    if (numerator >= 1 && Math.abs(ratio - numerator / denominator) < 0.005) {
      return `${numerator}:${denominator}`;
    }
  }

  return ratio.toFixed(2);
};
