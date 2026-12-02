import { parseBBCode, type BBCodeIssue, type BBCodeWarning } from './bbcodeParser';

export interface BBCodeWorkerRequest {
  id: number;
  content: string;
}

export interface BBCodeWorkerResponse {
  id: number;
  html: string;
  errors: BBCodeIssue[];
  warnings: BBCodeWarning[];
  valid: boolean;
}

/**
 * Worker 里只需要 `postMessage` 和 `message` 事件，
 * 直接依赖 DOM 的 `self` 类型会要求整个 webworker lib，没必要。
 */
interface WorkerScope {
  postMessage(message: BBCodeWorkerResponse): void;
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<BBCodeWorkerRequest>) => void
  ): void;
}

const scope = self as unknown as WorkerScope;

scope.addEventListener('message', (event) => {
  const { id, content } = event.data;

  try {
    const result = parseBBCode(content);
    scope.postMessage({
      id,
      html: result.html,
      errors: result.errors,
      warnings: result.warnings,
      valid: result.valid,
    });
  } catch (error) {
    scope.postMessage({
      id,
      html: '',
      errors: [{ kind: 'parsing', detail: String(error) }],
      warnings: [],
      valid: false,
    });
  }
});
