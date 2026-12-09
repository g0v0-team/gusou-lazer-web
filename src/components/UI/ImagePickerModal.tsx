import { useEffect, useId } from 'react';
import type { FC, ReactNode } from 'react';
import { FiUpload } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import Modal from '../primitives/Modal';
import ImageCropper from './ImageCropper';
import { useImagePicker } from '@/hooks/useImagePicker';
import type { ImagePickerConfig } from '@/hooks/useImagePicker';
import { cn } from '@/utils/cn';

interface ImagePickerModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** 裁剪阶段标题，缺省沿用 title */
  cropTitle?: string;
  config: ImagePickerConfig;
  /** 当前已生效的图片，选择阶段用于对比 */
  currentImageUrl?: string;
  currentImageLabel?: string;
  currentImageClassName?: string;
  hint?: ReactNode;
  onPicked: (file: File) => void | boolean | Promise<void | boolean>;
  /** 上传中锁定弹窗，避免请求发到一半被关掉 */
  isUploading?: boolean;
  uploadingText?: string;
}

/**
 * 选择 + 裁剪 + 上传的完整弹窗。
 * 选择阶段复用 primitives/Modal；裁剪阶段交给全屏的 ImageCropper，
 * 两者互斥渲染，因此不会叠加遮罩，也不受父级 transform 影响。
 */
const ImagePickerModal: FC<ImagePickerModalProps> = ({
  open,
  onClose,
  title,
  cropTitle,
  config,
  currentImageUrl,
  currentImageLabel,
  currentImageClassName = 'w-24 h-24 rounded-full mx-auto object-cover border-2 border-gray-200 dark:border-gray-600',
  hint,
  onPicked,
  isUploading = false,
  uploadingText,
}) => {
  const { t } = useTranslation();
  const titleId = useId();
  const {
    inputRef,
    sourceUrl,
    sourceName,
    isDragging,
    isCropping,
    openFileDialog,
    handleInputChange,
    handleCropComplete,
    handleCropCancel,
    dropzoneHandlers,
  } = useImagePicker({ config, onPicked });

  // 弹窗被关闭时释放待裁剪的 objectURL，下次打开回到选择阶段
  useEffect(() => {
    if (!open) handleCropCancel();
  }, [open, handleCropCancel]);

  return (
    <>
      <Modal open={open && !isCropping} onClose={onClose} labelledBy={titleId} size="md" locked={isUploading}>
        <div className="p-6">
          <h3 id={titleId} className="text-lg font-semibold text-gray-900 dark:text-white mb-5 pr-8">
            {title}
          </h3>

          {currentImageUrl && (
            <div className="mb-5 text-center">
              {currentImageLabel && (
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">{currentImageLabel}</p>
              )}
              <img src={currentImageUrl} alt={currentImageLabel ?? title} className={currentImageClassName} />
            </div>
          )}

          <div
            role="button"
            tabIndex={0}
            onClick={openFileDialog}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                openFileDialog();
              }
            }}
            {...dropzoneHandlers}
            className={cn(
              'border-2 border-dashed rounded-lg p-8 mb-4 text-center transition-colors cursor-pointer focus:outline-hidden focus-visible:ring-2 focus-visible:ring-osu-pink',
              isDragging
                ? 'border-osu-pink bg-osu-pink/10'
                : 'border-gray-300 dark:border-gray-600 hover:border-osu-pink/50'
            )}
          >
            <FiUpload className={cn('w-12 h-12 mx-auto mb-4', isDragging ? 'text-accent' : 'text-gray-400')} />
            <p className={cn('mb-2', isDragging ? 'text-accent' : 'text-gray-600 dark:text-gray-400')}>
              {isDragging ? t('common.upload.dropToUpload') : t('common.upload.chooseOrDrop')}
            </p>
            {hint && <p className="text-xs text-gray-500 dark:text-gray-500">{hint}</p>}
          </div>

          <button
            type="button"
            onClick={openFileDialog}
            className="w-full bg-osu-pink hover:bg-osu-pink/90 text-white px-6 py-2 rounded-lg transition-colors"
          >
            {t('common.upload.chooseImage')}
          </button>

          <input
            ref={inputRef}
            type="file"
            accept={config.accept.join(',')}
            onChange={handleInputChange}
            className="hidden"
          />
        </div>
      </Modal>

      {isCropping && (
        <ImageCropper
          src={sourceUrl}
          title={cropTitle ?? title}
          aspectRatio={config.aspectRatio}
          maxWidth={config.maxWidth}
          maxHeight={config.maxHeight}
          quality={config.quality}
          output={config.output}
          fileName={sourceName || 'image'}
          onCropComplete={handleCropComplete}
          onCancel={handleCropCancel}
          isUploading={isUploading}
          uploadingText={uploadingText}
        />
      )}
    </>
  );
};

export default ImagePickerModal;
