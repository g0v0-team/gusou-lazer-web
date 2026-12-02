import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { rankingsAPI, handleApiError } from '../utils/api';
import CountrySelect from '../components/UI/CountrySelect';
import RankingTypeSelector from '../components/UI/RankingTypeSelector';
import UserRankingsList from '../components/Rankings/UserRankingsList';
import CountryRankingsList from '../components/Rankings/CountryRankingsList';
import PaginationControls from '../components/Rankings/PaginationControls';
import LoadingSpinner from '../components/UI/LoadingSpinner';
import GameModeSelector from '../components/UI/GameModeSelector';
import { useAvailableCountries } from '../hooks/useAvailableCountries';
import type { GameMode, TopUsersResponse, CountryResponse, TabType, RankingType } from '../types';
import { useSsrData } from '../contexts/useSsrData';
import { PageShell, PageHeader, Tabs, tabId, tabPanelId } from '../components/primitives';

const RANKINGS_TABS_ID = 'rankings-scope';

const RankingsPage: React.FC = () => {
  const { t } = useTranslation();
  const { publicPage } = useSsrData();
  const initialData = publicPage?.pathname === '/rankings' ? publicPage : null;
  const [selectedMode, setSelectedMode] = useState<GameMode>('osu');
  const [selectedTab, setSelectedTab] = useState<TabType>('users');
  const [rankingType, setRankingType] = useState<RankingType>('performance');
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedCountry, setSelectedCountry] = useState<string>('');

  const [userRankings, setUserRankings] = useState<TopUsersResponse | null>(
    initialData?.userRankings ?? null
  );
  const [countryRankings, setCountryRankings] = useState<CountryResponse | null>(
    initialData?.countryRankings ?? null
  );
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

  // Reset pagination and load data
  useEffect(() => {
    setCurrentPage(1);
    // 滚动到顶部
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [selectedMode, selectedTab, rankingType, selectedCountry]);

  // Load data when dependencies change
  useEffect(() => {
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }
    if (selectedTab === 'users') {
      loadUserRankings();
    } else {
      loadCountryRankings();
    }

    // 清理函数：取消请求
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [selectedTab, loadUserRankings, loadCountryRankings]);

  // 页面切换时滚动到顶部
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentPage]);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  return (
    <PageShell width="wide">
      <PageHeader
        title={t('rankings.title')}
        description={t('rankings.subtitle')}
        eyebrow={t('nav.rankings')}
      />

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
            ]}
            value={selectedTab}
            onChange={(next) => setSelectedTab(next as TabType)}
            variant="segmented"
            ariaLabel={t('rankings.title')}
            className="shrink-0 self-start"
          />

          {/* Filter options for user rankings */}
          {selectedTab === 'users' && (
            <div className="flex flex-col gap-3 sm:flex-row sm:gap-4 lg:ml-auto">
              <div className="w-full sm:w-48">
                <RankingTypeSelector value={rankingType} onChange={setRankingType} />
              </div>

              <div className="w-full sm:w-64">
                <CountrySelect
                  value={selectedCountry}
                  onChange={setSelectedCountry}
                  placeholder={t('rankings.filters.country')}
                  countries={availableCountries}
                  isLoading={isLoadingCountries}
                />
              </div>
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
            <div className="flex flex-col items-center justify-center py-16 px-4 sm:px-0">
              <LoadingSpinner size="lg" className="mb-4" />
              <p className="text-fg-subtle font-medium">{t('common.loading')}</p>
            </div>
          ) : selectedTab === 'users' ? (
            <UserRankingsList
              rankings={userRankings}
              currentPage={currentPage}
              selectedMode={selectedMode}
              rankingType={rankingType}
            />
          ) : (
            <CountryRankingsList
              rankings={countryRankings}
              currentPage={currentPage}
              selectedMode={selectedMode}
            />
          )}

          {/* Pagination */}
          {!isLoading && (
            <PaginationControls
              total={
                selectedTab === 'users' ? userRankings?.total || 0 : countryRankings?.total || 0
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
