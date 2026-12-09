import type { FC, ReactNode } from 'react';
import { FiUpload } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import ImageCropper from './ImageCropper';
import { DEFAULT_IMAGE_ACCEPT, useImagePicker } from '@/hooks/useImagePicker';
import { cn } from '@/utils/cn';

interface ImageUploadWithCropProps {
  onImageSelect: (file: File) => void;
  preview?: string;
  aspectRatio?: number;
  maxWidth?: number;
  maxHeight?: number;
  /** MB */
  maxFileSize?: number;
  acceptedTypes?: string[];
  placeholder?: string;
  description?: string;
  icon?: ReactNode;
  className?: string;
  isUploading?: boolean;
  uploadingText?: string;
}

/** 内联（非弹窗）版本的图片选择 + 裁剪，用于表单里直接嵌入的上传位 */
const ImageUploadWithCrop: FC<ImageUploadWithCropProps> = ({
  onImageSelect,
  preview,
  aspectRatio,
  maxWidth = 1200,
  maxHeight = 800,
  maxFileSize = 10,
  acceptedTypes = DEFAULT_IMAGE_ACCEPT,
  placeholder,
  description,
  icon,
  className = '',
  isUploading = false,
  uploadingText,
}) => {
  const { t } = useTranslation();
  const uploadLabel = uploadingText ?? t('common.upload.uploading');
  const {
    inputRef,
    sourceUrl,
    sourceName,
    isDragging,
    openFileDialog,
    handleInputChange,
    handleCropComplete,
    handleCropCancel,
    dropzoneHandlers,
  } = useImagePicker({
    config: {
      aspectRatio,
      maxWidth,
      maxHeight,
      maxFileSizeMB: maxFileSize,
      accept: acceptedTypes,
    },
    onPicked: onImageSelect,
  });

  return (
    <>
      <div className={cn('space-y-4', className)}>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={openFileDialog}
            disabled={isUploading}
            {...dropzoneHandlers}
            className={cn(
              'inline-flex items-center px-4 py-2 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed',
              isDragging ? 'bg-osu-pink/80' : 'bg-osu-pink hover:bg-osu-pink/90'
            )}
          >
            {icon || <FiUpload className="mr-2" />}
            {isDragging ? t('common.upload.dropToUpload') : (placeholder ?? t('common.upload.chooseImage'))}
          </button>
          {description && <div className="text-sm text-gray-500 dark:text-gray-400">{description}</div>}
        </div>

        {preview && (
          <div
            className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden"
            style={{ width: 240, aspectRatio: String(aspectRatio ?? 1) }}
          >
            <img src={preview} alt={t('common.media.previewAlt')} className="w-full h-full object-cover" />
          </div>
        )}

        <input
          ref={inputRef}
          type="file"
          accept={acceptedTypes.join(',')}
          onChange={handleInputChange}
          className="hidden"
        />
      </div>

      {sourceUrl && (
        <ImageCropper
          src={sourceUrl}
          aspectRatio={aspectRatio}
          maxWidth={maxWidth}
          maxHeight={maxHeight}
          fileName={sourceName || 'image'}
          onCropComplete={handleCropComplete}
          onCancel={handleCropCancel}
          isUploading={isUploading}
          uploadingText={uploadLabel}
        />
      )}
    </>
  );
};

export default ImageUploadWithCrop;
