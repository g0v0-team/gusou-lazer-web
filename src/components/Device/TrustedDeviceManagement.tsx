import React, { useState, useEffect } from 'react';
import { FiTrash2, FiShield } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { deviceAPI } from '../../utils/api';
import type { TrustedDevice, TrustedDevicesResponse } from '../../types/device';
import RemoveDeviceModal from './RemoveDeviceModal';
import {
  DeviceBadge,
  DeviceEmpty,
  DeviceLoading,
  DeviceRow,
  DeviceSectionHeader,
} from './DeviceListParts';
import { getDeviceDisplayName, getDeviceRowView } from '../../utils/deviceDisplay';
import { formatDateTimeShort } from '../../utils/format';

interface TrustedDeviceManagementProps {
  className?: string;
}

/**
 * 受信任设备列表。
 */
const TrustedDeviceManagement: React.FC<TrustedDeviceManagementProps> = ({
  className = '',
}) => {
  const { t, i18n } = useTranslation();
  const [devicesData, setDevicesData] = useState<TrustedDevicesResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [removingDeviceId, setRemovingDeviceId] = useState<number | null>(null);
  const [showRemoveModal, setShowRemoveModal] = useState(false);
  const [deviceToRemove, setDeviceToRemove] = useState<TrustedDevice | null>(null);

  // 获取受信任设备列表
  const fetchDevices = async () => {
    try {
      setIsLoading(true);
      const data = await deviceAPI.getTrustedDevices();
      setDevicesData(data);
    } catch (error) {
      console.error('获取受信任设备失败:', error);
      toast.error(t('settings.device.trustedDevices.loadError'));
    } finally {
      setIsLoading(false);
    }
  };

  // 打开移除设备弹窗
  const handleShowRemoveModal = (device: TrustedDevice) => {
    setDeviceToRemove(device);
    setShowRemoveModal(true);
  };

  // 关闭移除设备弹窗
  const handleCloseRemoveModal = () => {
    if (removingDeviceId) return;
    setShowRemoveModal(false);
    setDeviceToRemove(null);
  };

  // 确认移除设备
  const handleConfirmRemove = async () => {
    if (!deviceToRemove || removingDeviceId) return;

    try {
      setRemovingDeviceId(deviceToRemove.id);
      await deviceAPI.removeTrustedDevice(deviceToRemove.id);
      toast.success(t('settings.device.trustedDevices.removeSuccess'));

      // 关闭弹窗
      setShowRemoveModal(false);
      setDeviceToRemove(null);

      // 重新获取设备列表
      await fetchDevices();
    } catch (error) {
      console.error('移除设备失败:', error);
      toast.error(t('settings.device.trustedDevices.removeError'));
    } finally {
      setRemovingDeviceId(null);
    }
  };

  // 判断是否为当前设备
  const isCurrentDevice = (device: TrustedDevice) => {
    return devicesData?.current === device.id;
  };

  useEffect(() => {
    fetchDevices();
  }, []);

  // 当前设备置顶，其余按最后使用时间倒序；排序前先复制，不动传入的数组
  const sortedDevices = devicesData
    ? [...devicesData.devices].sort((a, b) => {
        if (isCurrentDevice(a) && !isCurrentDevice(b)) return -1;
        if (!isCurrentDevice(a) && isCurrentDevice(b)) return 1;
        return new Date(b.last_used_at).getTime() - new Date(a.last_used_at).getTime();
      })
    : [];

  return (
    <div className={className}>
      <DeviceSectionHeader
        title={t('settings.device.trustedDevices.title')}
        count={
          devicesData
            ? t('settings.device.trustedDevices.totalDevices', { count: devicesData.total })
            : undefined
        }
      />

      {isLoading ? (
        <DeviceLoading label={t('settings.device.trustedDevices.loading')} />
      ) : !devicesData || devicesData.devices.length === 0 ? (
        <DeviceEmpty icon={FiShield} label={t('settings.device.trustedDevices.noDevices')} />
      ) : (
        <div className="space-y-2">
          {sortedDevices.map((device, index) => {
            const isCurrent = isCurrentDevice(device);

            return (
              <DeviceRow
                key={device.id}
                index={index}
                current={isCurrent}
                view={getDeviceRowView(device, t)}
                time={formatDateTimeShort(device.last_used_at, i18n.language)}
                badges={
                  isCurrent ? (
                    <DeviceBadge>{t('settings.device.trustedDevices.current')}</DeviceBadge>
                  ) : undefined
                }
                action={
                  isCurrent
                    ? undefined
                    : {
                        label: t('settings.device.trustedDevices.remove'),
                        icon: <FiTrash2 className="h-4 w-4" />,
                        loading: removingDeviceId === device.id,
                        onClick: () => handleShowRemoveModal(device),
                      }
                }
              />
            );
          })}
        </div>
      )}

      {/* 移除设备确认弹窗 */}
      {deviceToRemove && (
        <RemoveDeviceModal
          isOpen={showRemoveModal}
          isRemoving={removingDeviceId === deviceToRemove.id}
          deviceName={getDeviceDisplayName(deviceToRemove, t)}
          onClose={handleCloseRemoveModal}
          onConfirm={handleConfirmRemove}
          title={t('settings.device.trustedDevices.removeTitle')}
          confirmText={t('settings.device.trustedDevices.remove')}
          warningText={t('settings.device.trustedDevices.removeWarning')}
        />
      )}
    </div>
  );
};

export default TrustedDeviceManagement;
