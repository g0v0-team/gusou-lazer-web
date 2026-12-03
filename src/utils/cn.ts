export type ClassValue = string | number | false | null | undefined;

/**
 * 极简类名拼接。刻意不引入 tailwind-merge：
 * 本项目的基础件用 variant/size 表达差异，而不是让调用方用 className 覆盖，
 * 因此不存在"同属性冲突"的合并需求。className 只用于布局（margin/flex/grid）。
 */
export function cn(...parts: ClassValue[]): string {
  return parts.filter((p) => p !== false && p !== null && p !== undefined && p !== '').join(' ');
}
