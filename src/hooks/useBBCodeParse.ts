import { useEffect, useRef, useState } from 'react';
import { parseBBCode, type BBCodeParseResult } from '../utils/bbcodeParser';
import type { BBCodeWorkerRequest, BBCodeWorkerResponse } from '../utils/bbcode.worker';

type WorkerState = 'connecting' | 'ready' | 'unavailable';

export interface BBCodeParseState {
  /** 最近一次解析结果；首次解析完成前为 null */
  result: BBCodeParseResult | null;
  /** 是否正在等第一次结果（有结果后就不再抖动，避免每次按键都闪） */
  pending: boolean;
  /** 解析本身抛异常时的原始信息，文案由调用方决定 */
  failure: string | null;
}

/**
 * 把 BBCode 解析放到 Web Worker 里跑。
 *
 * 25k 字的内容同步解析要 ~18ms，落在主线程上就是停手那一下掉一帧；丢给 Worker 后
 * 主线程只负责把结果贴上去。Worker 不可用（老浏览器、打包环境异常）时自动退回
 * 同步解析，功能不受影响。
 *
 * `content` 变化后延迟 `delay` 毫秒才解析，连续输入只算最后一次。
 */
export function useBBCodeParse(content: string, delay = 300): BBCodeParseState {
  const [result, setResult] = useState<BBCodeParseResult | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [workerState, setWorkerState] = useState<WorkerState>('connecting');

  const workerRef = useRef<Worker | null>(null);
  /** 自增请求号；只接受最新一次的结果，避免慢的旧结果覆盖新的 */
  const requestIdRef = useRef(0);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof Worker === 'undefined') {
      setWorkerState('unavailable');
      return;
    }

    let worker: Worker;
    try {
      worker = new Worker(new URL('../utils/bbcode.worker.ts', import.meta.url));
    } catch {
      setWorkerState('unavailable');
      return;
    }

    workerRef.current = worker;
    setWorkerState('ready');

    const handleMessage = (event: MessageEvent<BBCodeWorkerResponse>) => {
      const payload = event.data;
      // 过期结果直接丢掉
      if (payload.id !== requestIdRef.current) return;

      setResult({
        html: payload.html,
        errors: payload.errors,
        warnings: payload.warnings,
        valid: payload.valid,
      });
      setFailure(null);
    };

    // Worker 自己崩了就退回同步解析，但不清空已有结果
    const handleError = () => {
      workerRef.current = null;
      setWorkerState('unavailable');
    };

    worker.addEventListener('message', handleMessage);
    worker.addEventListener('error', handleError);

    return () => {
      worker.removeEventListener('message', handleMessage);
      worker.removeEventListener('error', handleError);
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    // Worker 还在建：等它就绪后这个 effect 会因为 workerState 变化重跑一次
    if (workerState === 'connecting') return;

    if (timeoutRef.current) clearTimeout(timeoutRef.current);

    if (!content.trim()) {
      // 作废在途请求：否则清空后旧结果回来会把预览又填上
      requestIdRef.current += 1;
      setResult(null);
      setFailure(null);
      return;
    }

    timeoutRef.current = setTimeout(() => {
      requestIdRef.current += 1;
      const id = requestIdRef.current;
      const worker = workerRef.current;

      if (worker) {
        const request: BBCodeWorkerRequest = { id, content };
        worker.postMessage(request);
        return;
      }

      // 降级：同步解析
      try {
        setResult(parseBBCode(content));
        setFailure(null);
      } catch (error) {
        setFailure(String(error));
      }
    }, delay);

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [content, delay, workerState]);

  return {
    result,
    pending: result === null && content.trim().length > 0,
    failure,
  };
}
