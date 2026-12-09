import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import type { OutputMime } from '@/utils/image/processImage';
import { validateImageFile } from '@/utils/image/imageValidation';

export interface ImagePickerConfig {
  aspectRatio?: number;
  maxWidth: number;
  maxHeight: number;
  maxFileSizeMB: number;
  accept: string[];
  quality?: number;
  output?: OutputMime | 'auto';
}

export const DEFAULT_IMAGE_ACCEPT = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

interface UseImagePickerParameters {
  config: ImagePickerConfig;
  /**
   * 消费裁剪结果。返回 false 表示处理失败，
   * 此时保留待裁剪源图，用户可以直接重试而不用重新选图。
   */
  onPicked: (file: File) => void | boolean | Promise<void | boolean>;
}

/**
 * 文件选择 → 校验 → 生成待裁剪源图 的共用状态机。
 * 只负责产出 objectURL 与 File，不关心上传方式（立即上传或交给父级表单）。
 */
export const useImagePicker = ({ config, onPicked }: UseImagePickerParameters) => {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const ownedUrlRef = useRef<string | null>(null);
  const [sourceUrl, setSourceUrl] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const releaseSource = useCallback(() => {
    if (ownedUrlRef.current) {
      URL.revokeObjectURL(ownedUrlRef.current);
      ownedUrlRef.current = null;
    }
    setSourceUrl('');
    setSourceName('');
  }, []);

  // 组件卸载时释放可能还挂着的 objectURL
  useEffect(() => releaseSource, [releaseSource]);

  const handleFile = useCallback(
    (file: File) => {
      const rejection = validateImageFile(file, config);
      if (rejection) {
        toast.error(
          rejection.reason === 'type'
            ? t('common.upload.unsupportedType', {
                types: rejection.accept.map((item) => item.split('/')[1]).join(', '),
              })
            : t('common.upload.fileTooLarge', { size: rejection.maxFileSizeMB })
        );
        return;
      }

      // 连续选择时先释放上一张，避免 objectURL 泄漏
      releaseSource();
      const url = URL.createObjectURL(file);
      ownedUrlRef.current = url;
      setSourceUrl(url);
      setSourceName(file.name);
    },
    [config, releaseSource, t]
  );

  const openFileDialog = useCallback(() => inputRef.current?.click(), []);

  const handleInputChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const handleDragOver = useCallback((event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      setIsDragging(false);
      const file = event.dataTransfer.files?.[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const resetInput = useCallback(() => {
    // 清空后同一个文件可以再次触发 change
    if (inputRef.current) inputRef.current.value = '';
  }, []);

  const handleCropComplete = useCallback(
    async (file: File) => {
      const accepted = await onPicked(file);
      if (accepted === false) return;
      releaseSource();
      resetInput();
    },
    [onPicked, releaseSource, resetInput]
  );

  const handleCropCancel = useCallback(() => {
    releaseSource();
    resetInput();
  }, [releaseSource, resetInput]);

  return {
    inputRef,
    sourceUrl,
    sourceName,
    isDragging,
    isCropping: Boolean(sourceUrl),
    openFileDialog,
    handleInputChange,
    handleCropComplete,
    handleCropCancel,
    dropzoneHandlers: { onDragOver: handleDragOver, onDragLeave: handleDragLeave, onDrop: handleDrop },
  };
};
