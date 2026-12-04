import type { ComponentType } from 'react';
import type { TFunction } from 'i18next';
import { FiMonitor, FiSmartphone, FiTablet } from 'react-icons/fi';
import { CircleQuestionMark, Compass, Gamepad2 } from 'lucide-react';
import { formatLocationName } from './format';
import type { LocationInfo, TrustedDevice, UserAgentInfo } from '../types/device';

/**
 * 登录会话与受信任设备的展示逻辑。
 */

/**
 * 只依赖 UA 信息；受信任设备额外带 `client_type`，登录会话没有这个字段，只能靠 UA 推断。
 */
export interface DeviceSource {
  user_agent_info: UserAgentInfo;
  location: LocationInfo;
  client_type?: TrustedDevice['client_type'];
}

/** react-icons 与 lucide 的图标都接受 className，统一成这个形状，尺寸交给调用方 */
export type DeviceIcon = ComponentType<{ className?: string }>;

/** 行组件渲染所需的全部展示数据 */
export interface DeviceRowView {
  /** 设备名：浏览器名 + 版本，或“游戏客户端” */
  title: string;
  /** 硬件形态：电脑 / 手机 / 平板 */
  deviceIcon: DeviceIcon;
  /** 平台类型：浏览器 / 游戏客户端 */
  platformIcon: DeviceIcon;
  /** 平台类型的文字，第一行只留图标，文字交给读屏与悬浮提示 */
  platformLabel: string;
  /** 操作系统，可能为空 */
  os: string;
  /** 位置文本 */
  location: string;
}

const isClientDevice = (device: DeviceSource): boolean =>
  device.client_type === 'desktop' || device.user_agent_info.is_client;

/** `client_type === 'mobile'` 只表示移动端，平板要按 UA 单独认 */
const isMobileDevice = (device: DeviceSource): boolean =>
  device.user_agent_info.is_mobile ||
  (device.client_type === 'mobile' && !device.user_agent_info.is_tablet);

const hasKnownBrowser = (device: DeviceSource): boolean => {
  const { browser } = device.user_agent_info;
  return Boolean(browser) && browser !== 'Unknown';
};

export const getDeviceIcon = (device: DeviceSource): DeviceIcon => {
  if (isMobileDevice(device)) {
    return FiSmartphone;
  }
  if (device.user_agent_info.is_tablet) {
    return FiTablet;
  }
  return FiMonitor;
};

export const getPlatformIcon = (device: DeviceSource): DeviceIcon => {
  if (isClientDevice(device)) {
    return Gamepad2;
  }
  return hasKnownBrowser(device) ? Compass : CircleQuestionMark;
};

/** 平台类型的文本，用于图标标签 */
export const getPlatformLabel = (device: DeviceSource, t: TFunction): string => {
  if (isClientDevice(device)) {
    return isMobileDevice(device)
      ? t('settings.device.trustedDevices.clientTypes.mobile')
      : t('settings.device.trustedDevices.clientTypes.desktop');
  }
  return hasKnownBrowser(device)
    ? t('settings.device.trustedDevices.clientTypes.web')
    : t('settings.device.browsers.unknown');
};

/** 设备名：客户端统一叫“游戏客户端”，浏览器带版本号 */
export const getDeviceDisplayName = (device: DeviceSource, t: TFunction): string => {
  const { browser, version } = device.user_agent_info;

  if (isClientDevice(device)) {
    return t('settings.device.clientNames.game');
  }
  if (hasKnownBrowser(device)) {
    return version ? `${browser} ${version}` : browser;
  }
  return t('settings.device.browsers.unknown');
};

/** 一次组装成行组件要的数据，两块列表都只调这一个函数 */
export const getDeviceRowView = (device: DeviceSource, t: TFunction): DeviceRowView => ({
  title: getDeviceDisplayName(device, t),
  deviceIcon: getDeviceIcon(device),
  platformIcon: getPlatformIcon(device),
  platformLabel: getPlatformLabel(device, t),
  os: device.user_agent_info.os,
  location: formatLocationName(device.location, t('settings.device.sessions.localhost')),
});
