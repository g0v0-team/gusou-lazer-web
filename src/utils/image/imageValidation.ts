/**
 * 图片文件的准入规则。
 */

export interface ImageValidationRules {
  accept: string[];
  maxFileSizeMB: number;
}

export type ImageRejection =
  { reason: 'type'; accept: string[] } | { reason: 'size'; maxFileSizeMB: number; sizeMB: number };

/**
 * 用 `file.type`（浏览器嗅探结果）而不是扩展名判断类型：
 * 改了后缀的 `.png` 仍然是 JPEG，改名的 `.jpg` 也可能是 PNG。
 */
export const validateImageFile = (file: File, rules: ImageValidationRules): ImageRejection | null => {
  if (!rules.accept.includes(file.type.toLowerCase())) {
    return { reason: 'type', accept: rules.accept };
  }

  if (file.size > rules.maxFileSizeMB * 1024 * 1024) {
    return {
      reason: 'size',
      maxFileSizeMB: rules.maxFileSizeMB,
      sizeMB: Number((file.size / 1024 / 1024).toFixed(2)),
    };
  }

  return null;
};
