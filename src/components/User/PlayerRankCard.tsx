import React from 'react';
import { useTranslation } from 'react-i18next';
import Image from 'next/image';

interface Props {
  stats?: { pp?: number };
  playTime: string;
  user_achievements?: {
    achievement_id: number;
    achieved_at: string;
  }[];
  gradeCounts: {
    ssh: number;
    ss: number;
    sh: number;
    s: number;
    a: number;
  };
}

const PlayerRankCard: React.FC<Props> = ({ stats, playTime, user_achievements, gradeCounts }) => {
  const { t } = useTranslation();
  const achievementCount = user_achievements ? new Set(user_achievements.map((a) => a.achievement_id)).size : 0;

  return (
    /* 不再自带左右 padding 与补偿位移：外层区块的 gutter 说了算，这里只管内部排布 */
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      {/* 左侧：奖章 / PP / 游玩时间 */}
      <div className="flex items-center gap-3 md:gap-4">
        <div className="text-center whitespace-nowrap">
          <div className="text-fg-subtle text-xs mb-1">{t('profile.stats.medals')}</div>
          <div className="text-fg font-bold text-base">{achievementCount}</div>
        </div>
        <div className="text-center whitespace-nowrap">
          <div className="text-fg-subtle text-xs mb-1">{t('profile.stats.pp')}</div>
          <div className="text-fg font-bold text-base">{Math.round(stats?.pp ?? 0)}</div>
        </div>
        <div className="text-center whitespace-nowrap">
          <div className="text-fg-subtle text-xs mb-1">{t('profile.stats.playTime')}</div>
          <div className="text-fg font-bold text-base">{playTime}</div>
        </div>
      </div>

      {/* 右侧：评级徽章 */}
      <div className="flex items-center gap-1 md:gap-2">
        <div className="flex flex-col items-center text-xs font-bold text-fg-muted">
          <Image
            src="/image/grades/SS-Silver.svg"
            alt="SSH"
            width={32}
            height={22}
            className="w-8 h-5.5 md:w-10 md:h-[27.5px]"
          />
          <span className="mt-1">{gradeCounts.ssh}</span>
        </div>
        <div className="flex flex-col items-center text-xs font-bold text-fg-muted">
          <Image
            src="/image/grades/SS.svg"
            alt="SS"
            width={32}
            height={22}
            className="w-8 h-5.5 md:w-10 md:h-[27.5px]"
          />
          <span className="mt-1">{gradeCounts.ss}</span>
        </div>
        <div className="flex flex-col items-center text-xs font-bold text-fg-muted">
          <Image
            src="/image/grades/S-Silver.svg"
            alt="SH"
            width={32}
            height={22}
            className="w-8 h-5.5 md:w-10 md:h-[27.5px]"
          />
          <span className="mt-1">{gradeCounts.sh}</span>
        </div>
        <div className="flex flex-col items-center text-xs font-bold text-fg-muted">
          <Image src="/image/grades/S.svg" alt="S" width={32} height={22} className="w-8 h-5.5 md:w-10 md:h-[27.5px]" />
          <span className="mt-1">{gradeCounts.s}</span>
        </div>
        <div className="flex flex-col items-center text-xs font-bold text-fg-muted">
          <Image src="/image/grades/A.svg" alt="A" width={32} height={22} className="w-8 h-5.5 md:w-10 md:h-[27.5px]" />
          <span className="mt-1">{gradeCounts.a}</span>
        </div>
      </div>
    </div>
  );
};

export default PlayerRankCard;
