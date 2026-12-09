import React, { useState, useRef, useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import ReactCrop, { centerCrop, makeAspectCrop } from 'react-image-crop';
import type { Crop, PixelCrop } from 'react-image-crop';
import { FiX, FiCheck, FiRotateCw } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import 'react-image-crop/dist/ReactCrop.css';
import Spinner from '../primitives/Spinner';
import type { OutputMime } from '@/utils/image/processImage';
import { createImageFile, cropToBlob, formatAspectRatio, rotateImageSource } from '@/utils/image/processImage';

interface ImageCropperProps {
  src: string;
  aspectRatio?: number;
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  /** 默认 auto：有透明像素输出 PNG，否则 JPEG */
  output?: OutputMime | 'auto';
  /** 覆盖弹窗标题，默认“裁剪图片” */
  title?: string;
  onCropComplete: (croppedImage: File) => void;
  onCancel: () => void;
  /** 仅作为输出文件名的词干，扩展名由实际编码格式决定 */
  fileName?: string;
  isUploading?: boolean;
  uploadingText?: string;
}

const ImageCropper: React.FC<ImageCropperProps> = ({
  src,
  aspectRatio,
  maxWidth = 1200,
  maxHeight = 800,
  quality = 0.9,
  output = 'auto',
  title,
  onCropComplete,
  onCancel,
  fileName = 'cropped-image',
  isUploading = false,
  uploadingText,
}) => {
  const { t } = useTranslation();
  const uploadLabel = uploadingText ?? t('common.upload.uploading');
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const [workingSrc, setWorkingSrc] = useState(src);
  const [quarterTurns, setQuarterTurns] = useState(0);
  const [isRotating, setIsRotating] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  // 旋转生成的 objectURL 由本组件持有，切换源或卸载时必须释放
  const ownedUrlRef = useRef<string | null>(null);

  const releaseOwnedUrl = useCallback(() => {
    if (ownedUrlRef.current) {
      URL.revokeObjectURL(ownedUrlRef.current);
      ownedUrlRef.current = null;
    }
  }, []);

  // 防止背景滚动
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    releaseOwnedUrl();
    setQuarterTurns(0);
    setWorkingSrc(src);
  }, [src, releaseOwnedUrl]);

  useEffect(() => releaseOwnedUrl, [releaseOwnedUrl]);

  // 图片加载完成后设置初始crop
  const onImageLoad = useCallback(
    (e: React.SyntheticEvent<HTMLImageElement>) => {
      const { width, height } = e.currentTarget;

      let initialCrop: Crop;

      if (aspectRatio) {
        // 如果指定了宽高比，创建居中的crop
        initialCrop = centerCrop(
          makeAspectCrop(
            {
              unit: '%',
              width: 80,
            },
            aspectRatio,
            width,
            height
          ),
          width,
          height
        );
      } else {
        // 如果没有指定宽高比，默认选择80%的区域
        initialCrop = {
          unit: '%',
          x: 10,
          y: 10,
          width: 80,
          height: 80,
        };
      }

      setCrop(initialCrop);
    },
    [aspectRatio]
  );

  // 处理裁剪确认
  const handleCropConfirm = useCallback(async () => {
    const image = imgRef.current;
    if (!completedCrop || !image) return;

    setIsProcessing(true);
    try {
      const result = await cropToBlob(image, completedCrop, {
        maxWidth,
        maxHeight,
        quality,
        output,
      });
      onCropComplete(createImageFile(result.blob, fileName));
    } catch (error) {
      console.error('图片裁剪失败:', error);
      toast.error(t('common.cropper.failed'));
    } finally {
      setIsProcessing(false);
    }
  }, [completedCrop, maxWidth, maxHeight, quality, output, fileName, onCropComplete, t]);

  // 旋转源图后重新加载：裁剪框坐标始终与被裁剪内容对齐
  const handleRotate = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isRotating) return;

    const nextTurns = (quarterTurns + 1) % 4;
    setIsRotating(true);
    try {
      const rotated = await rotateImageSource(src, nextTurns);
      releaseOwnedUrl();
      ownedUrlRef.current = rotated.owned ? rotated.url : null;
      setQuarterTurns(nextTurns);
      setWorkingSrc(rotated.url);
      setCompletedCrop(undefined);
    } catch (error) {
      console.error('图片旋转失败:', error);
      toast.error(t('common.cropper.failed'));
    } finally {
      setIsRotating(false);
    }
  };

  const ratioLabel = aspectRatio ? formatAspectRatio(aspectRatio) : null;
  const busy = isProcessing || isUploading || isRotating;

  return createPortal(
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-modal p-4">
      <div className="bg-card rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col">
        {/* 头部 */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{title ?? t('common.cropper.title')}</h3>
          <button
            type="button"
            onClick={onCancel}
            className="p-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
          >
            <FiX className="w-5 h-5" />
          </button>
        </div>

        {/* 工具栏 */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRotate}
              disabled={busy}
              className="flex items-center gap-2 px-3 py-2 text-sm bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isRotating ? <Spinner size="sm" className="text-gray-500" /> : <FiRotateCw className="w-4 h-4" />}
              {t('common.cropper.rotate')}
            </button>
          </div>

          <div className="text-sm text-gray-500 dark:text-gray-400">
            {ratioLabel ? t('common.cropper.ratio', { ratio: ratioLabel }) : t('common.cropper.free')} |{' '}
            {t('common.cropper.maxSize', { width: maxWidth, height: maxHeight })}
          </div>
        </div>

        {/* 裁剪区域 */}
        <div className="flex-1 overflow-auto p-4">
          <div className="flex items-center justify-center min-h-[400px]">
            <ReactCrop
              crop={crop}
              onChange={(c) => setCrop(c)}
              onComplete={(c) => setCompletedCrop(c)}
              aspect={aspectRatio}
              minWidth={50}
              minHeight={50}
              keepSelection
            >
              <img
                ref={imgRef}
                src={workingSrc}
                alt={t('common.cropper.previewAlt')}
                onLoad={onImageLoad}
                className="max-w-full max-h-[500px] object-contain"
                style={{ opacity: isRotating ? 0.5 : 1, transition: 'opacity 0.15s ease' }}
              />
            </ReactCrop>
          </div>
        </div>

        {/* 底部操作 */}
        <div className="flex items-center justify-end gap-3 p-4 border-t border-gray-200 dark:border-gray-700">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            onClick={handleCropConfirm}
            disabled={!completedCrop || busy}
            className="flex items-center gap-2 px-4 py-2 bg-osu-pink text-white rounded-lg hover:bg-osu-pink/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isUploading ? (
              <>
                <Spinner size="sm" className="text-white" />
                {uploadLabel}
              </>
            ) : isProcessing ? (
              <>
                <Spinner size="sm" className="text-white" />
                {t('common.cropper.processing')}
              </>
            ) : (
              <>
                <FiCheck className="w-4 h-4" />
                {t('common.cropper.confirm')}
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ImageCropper;
