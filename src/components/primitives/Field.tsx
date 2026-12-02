import { Children, cloneElement, forwardRef, isValidElement, useId } from 'react';
import type { InputHTMLAttributes, ReactElement, ReactNode, TextareaHTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

/** 输入控件的唯一外观。改造前有 3 套输入框、3 种 focus ring、5 种圆角。 */
const fieldBase =
  'w-full rounded-md border border-line bg-surface-2 px-3 text-sm text-fg transition-colors ' +
  'placeholder:text-fg-subtle hover:border-line-strong ' +
  'focus:border-accent focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] ' +
  'disabled:cursor-not-allowed disabled:opacity-60 ' +
  'aria-[invalid=true]:border-danger aria-[invalid=true]:ring-[var(--danger-soft)]';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...rest }, ref) {
    return <input ref={ref} className={cn(fieldBase, 'h-10', className)} {...rest} />;
  }
);

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, rows = 4, ...rest }, ref) {
    return (
      <textarea
        ref={ref}
        rows={rows}
        className={cn(fieldBase, 'min-h-24 py-2.5', className)}
        {...rest}
      />
    );
  }
);

interface FieldProps {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  className?: string;
  /** 单个输入控件；Field 负责注入 id / aria-describedby / aria-invalid */
  children: ReactNode;
}

/**
 * 表单行：label + 控件 + 提示/错误。
 *
 * 关键点：id 与 aria-describedby 由 Field 注入到子控件，
 * 保证「点 label 能聚焦」「读屏能读出错误原因」这两件事不会因为
 * 每个调用方自己拼 id 而漏掉。错误优先于提示。
 */
export default function Field({ label, hint, error, required, className, children }: FieldProps) {
  const id = useId();
  const descId = `${id}-desc`;
  const hasDesc = Boolean(error || hint);

  const child = Children.only(children);
  /* 只注入「Field 真正决定了的」属性。
   * 曾经的写法直接把 required / aria-describedby / aria-invalid 传进去，
   * 值为 undefined 时也会覆盖子控件自己的同名属性 —— 于是
   * `<Field label="Name"><Input required /></Field>` 会丢掉 required，
   * 浏览器原生校验静默失效。 */
  const injected: Record<string, unknown> = { id };
  if (required !== undefined) injected.required = required;
  if (hasDesc) injected['aria-describedby'] = descId;
  if (error) injected['aria-invalid'] = true;

  const control = isValidElement(child)
    ? cloneElement(child as ReactElement<Record<string, unknown>>, injected)
    : child;

  return (
    <div className={cn('space-y-1.5', className)}>
      {label ? (
        <label htmlFor={id} className="block text-sm font-medium text-fg">
          {label}
          {required ? (
            <span className="ml-0.5 text-danger" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
      ) : null}
      {control}
      {error ? (
        <p id={descId} role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={descId} className="text-sm text-fg-subtle">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
