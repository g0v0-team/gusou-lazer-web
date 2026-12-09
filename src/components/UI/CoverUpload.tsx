import { useState } from 'react';
import type { FC } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { userAPI } from '@/utils/api';
import { getApiErrorMessage } from '@/utils/typeGuards';
import ImagePickerModal from './ImagePickerModal';
import type { ImagePickerConfig } from '@/hooks/useImagePicker';

/** 个人头图 4:1，与 EditableCover 的展示比例一致 */
const COVER_PICKER: ImagePickerConfig = {
  aspectRatio: 4,
  maxWidth: 2000,
  maxHeight: 500,
  maxFileSizeMB: 10,
  accept: ['image/png', 'image/jpeg', 'image/gif'],
  quality: 0.9,
};

interface CoverUploadProps {
  /** 保留以兼容既有调用；上传只依赖 token，不再要求必须传入用户 ID */
  userId?: number;
  currentCoverUrl?: string;
  onUploadSuccess: (coverUrl: string) => void;
  onClose: () => void;
}

const CoverUpload: FC<CoverUploadProps> = ({ currentCoverUrl, onUploadSuccess, onClose }) => {
  const { t } = useTranslation();
  const [isUploading, setIsUploading] = useState(false);

  const handlePicked = async (file: File): Promise<boolean> => {
    setIsUploading(true);
    try {
      const response = await userAPI.uploadCover(file);
      toast.success(t('common.upload.coverSuccess'));
      onUploadSuccess(response.cover_url);
      onClose();
      return true;
    } catch (error: unknown) {
      console.error('头图上传失败:', error);
      const apiMessage = getApiErrorMessage(error);
      toast.error(apiMessage || t('common.upload.coverFailed'));
      return false;
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <ImagePickerModal
      open
      onClose={onClose}
      title={t('common.upload.coverTitle')}
      cropTitle={t('common.upload.coverCropTitle')}
      config={COVER_PICKER}
      currentImageUrl={currentCoverUrl}
      currentImageLabel={t('common.upload.currentCover')}
      currentImageClassName="w-full h-32 mx-auto object-cover rounded-lg border-2 border-gray-200 dark:border-gray-600"
      hint={
        <>
          {t('common.upload.coverHint')}
          <br />
          {t('common.upload.coverSizeHint')}
        </>
      }
      onPicked={handlePicked}
      isUploading={isUploading}
      uploadingText={t('common.upload.uploadingCover')}
    />
  );
};

export default CoverUpload;
