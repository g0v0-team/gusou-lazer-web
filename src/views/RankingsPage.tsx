import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigationType } from 'react-router-dom';
import { rankingsAPI, handleApiError } from '../utils/api';
import CountrySelect from '../components/UI/CountrySelect';
import RankingTypeSelector from '../components/UI/RankingTypeSelector';
import UserRankingsList from '../components/Rankings/UserRankingsList';
import CountryRankingsList from '../components/Rankings/CountryRankingsList';
import TeamRankingsList from '../components/Rankings/TeamRankingsList';
import PaginationControls from '../components/Rankings/PaginationControls';
import RankingsSkeleton from '../components/Rankings/RankingsSkeleton';
import GameModeSelector from '../components/UI/GameModeSelector';
import { useAvailableCountries } from '../hooks/useAvailableCountries';
import { useUrlState } from '../hooks/useUrlState';
import type {
  GameMode,
  TopUsersResponse,
  CountryResponse,
  TeamRankingsResponse,
  TabType,
  RankingType,
} from '../types';
import { useSsrData } from '../contexts/useSsrData';
import { PageShell, PageHeader, Tabs, tabId, tabPanelId } from '../components/primitives';

const RANKINGS_TABS_ID = 'rankings-scope';

const GAME_MODES = [
  'osu',
  'taiko',
  'fruits',
  'mania',
  'osurx',
  'osuap',
  'taikorx',
  'fruitsrx',
] as const satisfies readonly GameMode[];
const TAB_TYPES = ['users', 'countries', 'teams'] as const satisfies readonly TabType[];
const RANKING_TYPES = ['performance', 'score'] as const satisfies readonly RankingType[];

const RankingsPage: React.FC = () => {
  const { t } = useTranslation();
  const navigationType = useNavigationType();
  const { publicPage } = useSsrData();

  // 五个筛选全部由地址驱动：可分享、可刷新，后退也能回到同一屏
  const [selectedMode, setSelectedMode] = useUrlState<GameMode>('mode', 'osu', {
    allowed: GAME_MODES,
  });
  const [selectedTab, setSelectedTab] = useUrlState<TabType>('tab', 'users', {
    allowed: TAB_TYPES,
  });
  const [rankingType, setRankingType] = useUrlState<RankingType>('type', 'performance', {
    allowed: RANKING_TYPES,
  });
  const [currentPage, setCurrentPage] = useUrlState<number>('page', 1);
  const [selectedCountry, setSelectedCountry] = useUrlState<string>('country', '');

  // SSR 预取的只是默认视图第一页；地址带参数时必须重新拉，否则「第 3 页」会显示第 1 页的数据
  const isDefaultView =
    selectedMode === 'osu' &&
    selectedTab === 'users' &&
    rankingType === 'performance' &&
    currentPage === 1 &&
    selectedCountry === '';
  const initialData = publicPage?.pathname === '/rankings' && isDefaultView ? publicPage : null;

  const [userRankings, setUserRankings] = useState<TopUsersResponse | null>(
    initialData?.userRankings ?? null
  );
  const [countryRankings, setCountryRankings] = useState<CountryResponse | null>(
    initialData?.countryRankings ?? null
  );
  const [teamRankings, setTeamRankings] = useState<TeamRankingsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // 使用 ref 跟踪请求，防止竞态条件
  const abortControllerRef = useRef<AbortController | null>(null);
  const skipInitialFetchRef = useRef(Boolean(initialData?.userRankings));

  // 获取可用国家列表
  const { countries: availableCountries, isLoading: isLoadingCountries } = useAvailableCountries(
    selectedMode,
    initialData?.countryRankings?.ranking
  );

  // Load user rankings with request cancellation
  const loadUserRankings = useCallback(async () => {
    // 取消之前的请求
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    setIsLoading(true);
    try {
      const response = await rankingsAPI.getUserRankings(
        selectedMode,
        rankingType,
        selectedCountry || undefined,
        currentPage
      );

      // 只有当请求未被取消时才更新状态
      if (!abortController.signal.aborted) {
        setUserRankings(response);
      }
    } catch (error) {
      if (!abortController.signal.aborted) {
        handleApiError(error);
        console.error(t('rankings.errors.loadFailed'), error);
      }
    } finally {
      if (!abortController.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [selectedMode, rankingType, selectedCountry, currentPage, t]);

  // Load country rankings with request cancellation
  const loadCountryRankings = useCallback(async () => {
    // 取消之前的请求
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    setIsLoading(true);
    try {
      const response = await rankingsAPI.getCountryRankings(selectedMode, currentPage);

      // 只有当请求未被取消时才更新状态
      if (!abortController.signal.aborted) {
        setCountryRankings(response);
      }
    } catch (error) {
      if (!abortController.signal.aborted) {
        handleApiError(error);
        console.error(t('rankings.errors.loadFailed'), error);
      }
    } finally {
      if (!abortController.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [selectedMode, currentPage, t]);

  // 战队榜没有 SSR 预取（预取只覆盖默认视图的玩家榜），进 tab 时才拉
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
        console.error(t('rankings.errors.loadFailed'), error);
      }
    } finally {
      if (!abortController.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [selectedMode, rankingType, currentPage, t]);

  // 切筛选要回到第一页；但首次进入和后退都不能重置，否则分享出去的「第 3 页」会失效
  const filtersKey = `${selectedMode}|${selectedTab}|${rankingType}|${selectedCountry}`;
  const lastFiltersRef = useRef(filtersKey);

  useEffect(() => {
    if (lastFiltersRef.current === filtersKey) return;
    lastFiltersRef.current = filtersKey;
    if (navigationType === 'POP') return;
    if (currentPage !== 1) setCurrentPage(1);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [filtersKey, currentPage, navigationType, setCurrentPage]);

  // Load data when dependencies change
  useEffect(() => {
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }
    if (selectedTab === 'users') {
      loadUserRankings();
    } else if (selectedTab === 'countries') {
      loadCountryRankings();
    } else {
      loadTeamRankings();
    }

    // 清理函数：取消请求
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [selectedTab, loadUserRankings, loadCountryRankings, loadTeamRankings]);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const clearFilters = () => {
    setSelectedCountry('');
    setRankingType('performance');
  };

  const hasFilters = selectedCountry !== '' || rankingType !== 'performance';

  return (
    <PageShell width="wide">
      <PageHeader title={t('rankings.title')} description={t('rankings.subtitle')} />

      {/* Control panel: mode selection + tabs and filter options */}
      <div className="mb-4 flex flex-col gap-4 sm:mb-6 xl:flex-row xl:items-center xl:gap-6">
        {/* Game mode selection */}
        <div className="rounded-lg border border-line bg-surface p-1.5">
          <GameModeSelector
            selectedMode={selectedMode}
            onModeChange={setSelectedMode}
            variant="compact"
            className=""
          />
        </div>

        {/* Tabs and filter options */}
        <div className="flex flex-col gap-3 sm:gap-4 lg:flex-row lg:items-center xl:flex-1">
          <Tabs
            id={RANKINGS_TABS_ID}
            items={[
              { value: 'users', label: t('rankings.tabs.users') },
              { value: 'countries', label: t('rankings.tabs.countries') },
              { value: 'teams', label: t('rankings.tabs.teams') },
            ]}
            value={selectedTab}
            onChange={(next) => setSelectedTab(next as TabType)}
            variant="segmented"
            ariaLabel={t('rankings.title')}
            className="shrink-0 self-start"
          />

          {/* 筛选：国家只有玩家榜有；表现分/总分两个榜共用 */}
          {selectedTab !== 'countries' && (
            <div className="flex flex-col gap-3 sm:flex-row sm:gap-4 lg:ml-auto">
              <div className="w-full sm:w-48">
                <RankingTypeSelector value={rankingType} onChange={setRankingType} />
              </div>

              {selectedTab === 'users' && (
                <div className="w-full sm:w-64">
                  <CountrySelect
                    value={selectedCountry}
                    onChange={setSelectedCountry}
                    placeholder={t('rankings.filters.country')}
                    countries={availableCountries}
                    isLoading={isLoadingCountries}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Rankings content */}
      <div
        role="tabpanel"
        id={tabPanelId(RANKINGS_TABS_ID)}
        aria-labelledby={tabId(RANKINGS_TABS_ID, selectedTab)}
        className="-mx-4 sm:mx-0 sm:rounded-lg sm:border sm:border-line sm:bg-surface sm:p-5"
      >
        {isLoading ? (
          <RankingsSkeleton variant={selectedTab === 'teams' ? 'team' : 'user'} />
        ) : selectedTab === 'users' ? (
          <UserRankingsList
            rankings={userRankings}
            currentPage={currentPage}
            selectedMode={selectedMode}
            rankingType={rankingType}
            onClearFilters={hasFilters ? clearFilters : undefined}
          />
        ) : selectedTab === 'countries' ? (
          <CountryRankingsList
            rankings={countryRankings}
            currentPage={currentPage}
            selectedMode={selectedMode}
          />
        ) : (
          <TeamRankingsList
            rankings={teamRankings}
            currentPage={currentPage}
            selectedMode={selectedMode}
            rankingType={rankingType}
          />
        )}

        {/* Pagination */}
        {!isLoading && (
          <PaginationControls
            total={
              selectedTab === 'users'
                ? userRankings?.total || 0
                : selectedTab === 'countries'
                  ? countryRankings?.total || 0
                  : teamRankings?.total || 0
            }
            currentPage={currentPage}
            onPageChange={handlePageChange}
          />
        )}
      </div>
    </PageShell>
  );
};

export default RankingsPage;
