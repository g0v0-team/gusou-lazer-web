import React from 'react';
import { FiPlus, FiEdit, FiChevronRight } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import Flag from '../components/primitives/Flag';
import { PageShell, PageHeader, Button, Card } from '../components/primitives';

/**
 * 我的战队页。
 */
const TeamsPage: React.FC = () => {
  const { t } = useTranslation();
  const { user } = useAuth();

  const myTeam = user?.team ?? null;
  const isLeader = Boolean(myTeam && user && myTeam.leader_id === user.id);

  return (
    <PageShell width="wide">
      <PageHeader title={t('teams.title')} description={t('teams.description')} />

      {/* 我的战队：有队看队，没队给出口 */}
      <Card>
        {myTeam ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <span className="flex h-8 w-16 shrink-0 items-center justify-center overflow-hidden rounded-[3px] bg-surface-2 ring-1 ring-black/[0.08] dark:ring-white/[0.12]">
              <Flag
                src={myTeam.flag_url}
                alt={myTeam.short_name || myTeam.name}
                className="h-full w-full object-cover"
              />
            </span>

            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium uppercase tracking-[0.1em] text-fg-subtle">
                {t('teams.myTeam')}
              </div>
              <div className="mt-1 truncate text-lg font-semibold text-fg">{myTeam.name}</div>
              <div className="mt-0.5 text-sm text-fg-muted">
                {myTeam.statistics?.rank
                  ? t('teams.hub.myTeamRank', { rank: myTeam.statistics.rank })
                  : t('teams.hub.myTeamNoRank')}
              </div>
            </div>

            <div className="flex shrink-0 gap-2">
              <Button to={`/teams/${myTeam.id}`} variant="secondary" size="sm">
                {t('teams.viewTeam')}
              </Button>
              {isLeader && (
                <Button to={`/teams/${myTeam.id}/edit`} size="sm" leftIcon={<FiEdit />}>
                  {t('teams.editTeam')}
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-fg">{t('teams.hub.noTeamTitle')}</div>
              <p className="mt-1 text-sm text-fg-muted">{t('teams.hub.noTeamHint')}</p>
            </div>
            <Button to="/teams/create" leftIcon={<FiPlus />}>
              {t('teams.createTeam')}
            </Button>
          </div>
        )}
      </Card>

      <div className="mt-4 flex justify-end">
        <Link
          to="/rankings?tab=teams"
          className="inline-flex items-center gap-1 text-sm font-medium text-accent transition-colors hover:text-accent-strong"
        >
          {t('teams.hub.allRankings')}
          <FiChevronRight aria-hidden className="h-4 w-4" />
        </Link>
      </div>
    </PageShell>
  );
};

export default TeamsPage;
