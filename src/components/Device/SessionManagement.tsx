import React, { useState, useEffect } from 'react';
import { FiTrash2, FiLock } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { deviceAPI } from '../../utils/api';
import type { Session, SessionsResponse } from '../../types/device';
import RemoveDeviceModal from './RemoveDeviceModal';
import {
  DeviceBadge,
  DeviceEmpty,
  DeviceLoading,
  DeviceRow,
  DeviceSectionHeader,
} from './DeviceListParts';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { getDeviceDisplayName, getDeviceRowView } from '../../utils/deviceDisplay';
import { formatDateTimeShort } from '../../utils/format';

interface SessionManagementProps {
  className?: string;
}

/**
 * 登录设备（活跃会话）列表。
 * 行的配色全部走语义令牌，见 DeviceListParts 顶部说明。
 */
const SessionManagement: React.FC<SessionManagementProps> = ({ className = '' }) => {
  const { t, i18n } = useTranslation();
  const [sessionsData, setSessionsData] = useState<SessionsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [revokingSessionId, setRevokingSessionId] = useState<number | null>(null);
  const [showRevokeModal, setShowRevokeModal] = useState(false);
  const [sessionToRevoke, setSessionToRevoke] = useState<Session | null>(null);

  // 获取会话列表
  const fetchSessions = async () => {
    try {
      setIsLoading(true);
      const data = await deviceAPI.getUserSessions();
      setSessionsData(data);
    } catch (error) {
      console.error('获取登录会话失败:', error);
      toast.error(t('settings.device.sessions.loadError'));
    } finally {
      setIsLoading(false);
    }
  };

  // 打开注销会话弹窗
  const handleShowRevokeModal = (session: Session) => {
    setSessionToRevoke(session);
    setShowRevokeModal(true);
  };

  // 关闭注销会话弹窗
  const handleCloseRevokeModal = () => {
    if (revokingSessionId) return;
    setShowRevokeModal(false);
    setSessionToRevoke(null);
  };

  // 确认注销会话
  const handleConfirmRevoke = async () => {
    if (!sessionToRevoke || revokingSessionId) return;

    try {
      setRevokingSessionId(sessionToRevoke.id);
      await deviceAPI.deleteSession(sessionToRevoke.id);
      toast.success(t('settings.device.sessions.revokeSuccess'));

      // 关闭弹窗
      setShowRevokeModal(false);
      setSessionToRevoke(null);

      // 重新获取会话列表
      await fetchSessions();
    } catch (error) {
      console.error('注销会话失败:', error);
      toast.error(t('settings.device.sessions.revokeError'));
    } finally {
      setRevokingSessionId(null);
    }
  };

  // 判断是否为当前会话
  const isCurrentSession = (session: Session) => {
    return sessionsData?.current === session.id;
  };

  useEffect(() => {
    fetchSessions();
  }, []);

  return (
    <div className={className}>
      <DeviceSectionHeader
        title={t('settings.device.sessions.title')}
        count={
          sessionsData
            ? t('settings.device.sessions.totalSessions', { count: sessionsData.total })
            : undefined
        }
      />

      {isLoading ? (
        <DeviceLoading label={t('settings.device.sessions.loading')} />
      ) : !sessionsData || sessionsData.sessions.length === 0 ? (
        <DeviceEmpty icon={FiLock} label={t('settings.device.sessions.noSessions')} />
      ) : (
        <div className="space-y-2">
          {/* 顺序按接口给的来：后端已把当前会话排在前面 */}
          {sessionsData.sessions.map((session, index) => {
            const isCurrent = isCurrentSession(session);

            return (
              <DeviceRow
                key={session.id}
                index={index}
                current={isCurrent}
                view={getDeviceRowView(session, t)}
                time={formatDateTimeShort(session.created_at, i18n.language)}
                badges={
                  <>
                    {isCurrent && (
                      <DeviceBadge>{t('settings.device.sessions.current')}</DeviceBadge>
                    )}
                    {/* 已验证 / 未验证：图标取语义色，文案留给读屏与悬浮提示 */}
                    <span
                      title={
                        session.is_verified
                          ? t('settings.device.sessions.verified')
                          : t('settings.device.sessions.unverified')
                      }
                      className="inline-flex items-center"
                    >
                      {session.is_verified ? (
                        <ShieldCheck aria-hidden className="h-4 w-4 text-success" />
                      ) : (
                        <ShieldAlert aria-hidden className="h-4 w-4 text-warning" />
                      )}
                      <span className="sr-only">
                        {session.is_verified
                          ? t('settings.device.sessions.verified')
                          : t('settings.device.sessions.unverified')}
                      </span>
                    </span>
                  </>
                }
                action={
                  isCurrent
                    ? undefined
                    : {
                        label: t('settings.device.sessions.revoke'),
                        icon: <FiTrash2 className="h-4 w-4" />,
                        loading: revokingSessionId === session.id,
                        onClick: () => handleShowRevokeModal(session),
                      }
                }
              />
            );
          })}
        </div>
      )}

      {/* 注销会话确认弹窗 */}
      {sessionToRevoke && (
        <RemoveDeviceModal
          isOpen={showRevokeModal}
          isRemoving={revokingSessionId === sessionToRevoke.id}
          deviceName={getDeviceDisplayName(sessionToRevoke, t)}
          onClose={handleCloseRevokeModal}
          onConfirm={handleConfirmRevoke}
          title={t('settings.device.sessions.revokeTitle')}
          confirmText={t('settings.device.sessions.revoke')}
          warningText={t('settings.device.sessions.revokeWarning')}
        />
      )}
    </div>
  );
};

export default SessionManagement;
