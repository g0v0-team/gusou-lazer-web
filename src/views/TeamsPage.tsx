import React, { useState, useEffect, useCallback, useRef } from 'react';
import { FiPlus, FiEdit, FiEye } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../hooks/useAuth';
import LoadingSpinner from '../components/UI/LoadingSpinner';
import { rankingsAPI, handleApiError } from '../utils/api';
import TeamRankingsList from '../components/Rankings/TeamRankingsList';
import RankingTypeSelector from '../components/UI/RankingTypeSelector';
import PaginationControls from '../components/Rankings/PaginationControls';
import GameModeSelector from '../components/UI/GameModeSelector';
import type { GameMode, TeamRankingsResponse, RankingType } from '../types';
import { useSsrData } from '../contexts/useSsrData';
import { PageShell, PageHeader, Button } from '../components/primitives';

const TeamsPage: React.FC = () => {
  const { t } = useTranslation();
  const { publicPage } = useSsrData();
  const initialRankings = publicPage?.pathname === '/teams' ? publicPage.teamRankings : undefined;
  const { isAuthenticated, user } = useAuth();
  const [selectedMode, setSelectedMode] = useState<GameMode>('osu');
  const [rankingType, setRankingType] = useState<RankingType>('performance');
  const [currentPage, setCurrentPage] = useState(1);

  const [teamRankings, setTeamRankings] = useState<TeamRankingsResponse | null>(
    initialRankings ?? null
  );
  const [isLoading, setIsLoading] = useState(false);

  // 加载战队排行榜，使用 AbortController 丢弃过期响应
  const abortControllerRef = useRef<AbortController | null>(null);

  const loadTeamRankings = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    setIsLoading(true);
    try {
      const response = await rankingsAPI.getTeamRankings(selectedMode, rankingType, currentPage);

      if (!abortController.signal.aborted) {
        setTeamRankings(response);
      }
    } catch (error) {
      if (!abortController.signal.aborted) {
        handleApiError(error);
        console.error('加载战队排行榜失败:', error);
      }
    } finally {
      if (!abortController.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [selectedMode, rankingType, currentPage]);

  // 模式或排序改变时重置分页并回到顶部
  const handleModeChange = (mode: GameMode) => {
    setSelectedMode(mode);
    setCurrentPage(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRankingTypeChange = (type: RankingType) => {
    setRankingType(type);
    setCurrentPage(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const skipInitialFetchRef = useRef(Boolean(initialRankings));
  useEffect(() => {
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }
    loadTeamRankings();

    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [loadTeamRankings]);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <PageShell width="wide">
      <PageHeader
        title={t('teams.title')}
        description={t('teams.description')}
        actions={
          isAuthenticated ? (
            user?.team ? (
              user.id === user.team.leader_id ? (
                <Button to={`/teams/${user.team.id}/edit`} variant="secondary" leftIcon={<FiEdit />}>
                  {t('teams.editTeam')}
                </Button>
              ) : (
                <Button to={`/teams/${user.team.id}`} variant="secondary" leftIcon={<FiEye />}>
                  {t('teams.viewTeam')}
                </Button>
              )
            ) : (
              <Button to="/teams/create" variant="primary" leftIcon={<FiPlus />}>
                {t('teams.createTeam')}
              </Button>
            )
          ) : null
        }
      />

      {/* 控制面板：模式选择 + 筛选选项 */}
      <div className="mb-4 flex flex-col gap-4 sm:mb-6 xl:flex-row xl:items-center xl:gap-6">
        {/* 游戏模式选择 */}
        <div className="rounded-lg border border-line bg-surface p-1.5">
          <GameModeSelector
            selectedMode={selectedMode}
            onModeChange={handleModeChange}
            variant="compact"
            className=""
          />
        </div>

        {/* 筛选选项 */}
        <div className="flex flex-col gap-3 sm:flex-row sm:gap-4 xl:flex-1">
          <div className="w-full sm:w-48">
            <RankingTypeSelector value={rankingType} onChange={handleRankingTypeChange} />
          </div>
        </div>
      </div>

      {/* 排行榜内容 */}
      <div className="-mx-4 sm:mx-0 sm:rounded-lg sm:border sm:border-line sm:bg-surface sm:p-5">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center px-4 py-16 sm:px-0">
            <LoadingSpinner size="lg" className="mb-4" />
            <p className="font-medium text-fg-subtle">{t('teams.loadingTeams')}</p>
          </div>
        ) : (
          <TeamRankingsList
            rankings={teamRankings}
            currentPage={currentPage}
            selectedMode={selectedMode}
            rankingType={rankingType}
          />
        )}

        {/* 分页 */}
          {!isLoading && (
            <PaginationControls
              total={teamRankings?.total || 0}
              currentPage={currentPage}
              onPageChange={handlePageChange}
            />
          )}
        </div>
    </PageShell>
  );
};

export default TeamsPage;
