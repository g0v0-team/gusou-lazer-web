import type { ComponentType } from 'react';
import {
  Blocks,
  BookOpen,
  CloudDownload,
  Download,
  GitFork,
  Globe,
  HardDriveUpload,
  HeartHandshake,
  PackageCheck,
  Send,
  Wrench,
} from 'lucide-react';
import { FaDiscord, FaGithub, FaQq } from 'react-icons/fa';

/** 图标组件只需接受 className 与 aria-hidden，lucide 与 react-icons 都满足 */
export interface FeatureIconProps {
  className?: string;
  'aria-hidden'?: boolean | 'true' | 'false';
}

export type FeatureIcon = ComponentType<FeatureIconProps>;

export interface FeatureAction {
  /** 按钮文案的 i18n key */
  labelKey: string;
  href: string;
  /** 站外链接，渲染为在 new tab 打开的 <a> */
  external?: boolean;
  /** 省略时使用默认的右箭头图标 */
  icon?: FeatureIcon;
}

export interface Feature {
  /** 稳定标识，同时用于 i18n 键名、列表 key 与说明区 id */
  id: string;
  icon: FeatureIcon;
  image: string;
  imageAltKey: string;
  titleKey: string;
  contentKey: string;
  /** 可展开的说明条目，数量不限；省略或空数组时不渲染“查看说明”按钮 */
  detailKeys?: readonly string[];
  /** 行动按钮，数量不限；省略或空数组时不渲染按钮组；第一项为实心主按钮 */
  actions?: readonly FeatureAction[];
}

export const features: readonly Feature[] = [
  {
    id: 'crossPlatform',
    icon: PackageCheck,
    image: '/image/ui/card-image1.svg',
    imageAltKey: 'features.items.crossPlatform.imageAlt',
    titleKey: 'features.items.crossPlatform.title',
    contentKey: 'features.items.crossPlatform.content',
    detailKeys: ['features.items.crossPlatform.details.clients', 'features.items.crossPlatform.details.framework'],
    actions: [{ labelKey: 'features.items.crossPlatform.actions.install', href: '/how-to-join', icon: Download }],
  },
  {
    id: 'beatmapMirror',
    icon: CloudDownload,
    image: '/image/ui/card-image2.svg',
    imageAltKey: 'features.items.beatmapMirror.imageAlt',
    titleKey: 'features.items.beatmapMirror.title',
    contentKey: 'features.items.beatmapMirror.content',
    detailKeys: ['features.items.beatmapMirror.details.mirrors'],
  },
  {
    id: 'community',
    icon: HeartHandshake,
    image: '/image/ui/card-image3.svg',
    imageAltKey: 'features.items.community.imageAlt',
    titleKey: 'features.items.community.title',
    contentKey: 'features.items.community.content',
    detailKeys: ['features.items.community.details.channels', 'features.items.community.details.maintainer'],
    actions: [
      {
        labelKey: 'features.items.community.actions.qq',
        href: 'https://qm.qq.com/q/Uw8tOkgJSS',
        external: true,
        icon: FaQq,
      },
      {
        labelKey: 'features.items.community.actions.discord',
        href: 'https://discord.gg/AhzJXXWYfF',
        external: true,
        icon: FaDiscord,
      },
    ],
  },
  {
    id: 'customization',
    icon: Wrench,
    image: '/image/ui/card-image4.svg',
    imageAltKey: 'features.items.customization.imageAlt',
    titleKey: 'features.items.customization.title',
    contentKey: 'features.items.customization.content',
    detailKeys: ['features.items.customization.details.profile', 'features.items.customization.details.client'],
  },
  {
    id: 'developerApi',
    icon: Globe,
    image: '/image/ui/card-image5.svg',
    imageAltKey: 'features.items.developerApi.imageAlt',
    titleKey: 'features.items.developerApi.title',
    contentKey: 'features.items.developerApi.content',
    detailKeys: [
      'features.items.developerApi.details.rest',
      'features.items.developerApi.details.openapi',
      'features.items.developerApi.details.yolo',
    ],
    actions: [
      {
        labelKey: 'features.items.developerApi.actions.docs',
        href: 'https://docs.g0v0.top/lazer',
        external: true,
        icon: BookOpen,
      },
    ],
  },
  {
    id: 'openSource',
    icon: GitFork,
    image: '/image/ui/card-image6.svg',
    imageAltKey: 'features.items.openSource.imageAlt',
    titleKey: 'features.items.openSource.title',
    contentKey: 'features.items.openSource.content',
    actions: [
      {
        labelKey: 'features.items.openSource.actions.org',
        href: 'https://github.com/g0v0-team',
        external: true,
        icon: FaGithub,
      },
      {
        labelKey: 'features.items.openSource.actions.plugins',
        href: 'https://docs.g0v0.top/lazer/development/plugin',
        external: true,
        icon: Blocks,
      },
    ],
  },
  {
    id: 'rulesetLeaderboard',
    icon: Send,
    image: '/image/ui/card-image7.svg',
    imageAltKey: 'features.items.rulesetLeaderboard.imageAlt',
    titleKey: 'features.items.rulesetLeaderboard.title',
    contentKey: 'features.items.rulesetLeaderboard.content',
    detailKeys: ['features.items.rulesetLeaderboard.details.score', 'features.items.rulesetLeaderboard.details.compat'],
    actions: [
      {
        labelKey: 'features.items.rulesetLeaderboard.actions.rulesets',
        href: 'https://github.com/g0v0-team/custom-rulesets',
        external: true,
        icon: GitFork,
      },
    ],
  },
  {
    id: 'userBeatmaps',
    icon: HardDriveUpload,
    image: '/image/ui/card-image8.svg',
    imageAltKey: 'features.items.userBeatmaps.imageAlt',
    titleKey: 'features.items.userBeatmaps.title',
    contentKey: 'features.items.userBeatmaps.content',
    detailKeys: ['features.items.userBeatmaps.details.submit', 'features.items.userBeatmaps.details.review'],
  },
];
