import { useState } from 'react';
import type { FC } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { userAPI } from '@/utils/api';
import { getApiErrorMessage } from '@/utils/typeGuards';
import ImagePickerModal from './ImagePickerModal';
import type { ImagePickerConfig } from '@/hooks/useImagePicker';

/** 头像固定 1:1，裁剪后由服务端再统一规格 */
const AVATAR_PICKER: ImagePickerConfig = {
  aspectRatio: 1,
  maxWidth: 256,
  maxHeight: 256,
  maxFileSizeMB: 5,
  accept: ['image/png', 'image/jpeg', 'image/gif'],
  quality: 0.9,
};

interface AvatarUploadProps {
  /** 保留以兼容既有调用；上传只依赖 token，不再要求必须传入用户 ID */
  userId?: number;
  currentAvatarUrl?: string;
  onUploadSuccess: (avatarUrl: string) => void;
  onClose: () => void;
}

const AvatarUpload: FC<AvatarUploadProps> = ({ currentAvatarUrl, onUploadSuccess, onClose }) => {
  const { t } = useTranslation();
  const [isUploading, setIsUploading] = useState(false);

  const handlePicked = async (file: File): Promise<boolean> => {
    setIsUploading(true);
    try {
      const response = await userAPI.uploadAvatar(file);
      toast.success(t('common.upload.avatarSuccess'));
      onUploadSuccess(response.avatar_url);
      onClose();
      return true;
    } catch (error: unknown) {
      console.error('头像上传失败:', error);
      const apiMessage = getApiErrorMessage(error);
      toast.error(apiMessage || t('common.upload.avatarFailed'));
      return false;
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <ImagePickerModal
      open
      onClose={onClose}
      title={t('common.upload.avatarTitle')}
      cropTitle={t('common.upload.avatarCropTitle')}
      config={AVATAR_PICKER}
      currentImageUrl={currentAvatarUrl}
      currentImageLabel={t('common.upload.currentAvatar')}
      hint={
        <>
          {t('common.upload.avatarHint')}
          <br />
          {t('common.upload.avatarResizeHint')}
        </>
      }
      onPicked={handlePicked}
      isUploading={isUploading}
      uploadingText={t('common.upload.uploadingAvatar')}
    />
  );
};

export default AvatarUpload;
