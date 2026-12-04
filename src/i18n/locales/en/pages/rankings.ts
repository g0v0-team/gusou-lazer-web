export const rankingsPage = {
  rankings: {
    title: 'Rankings',
    subtitle:
      'Player, country and team rankings by performance and total score, per game mode',
    tabs: {
      users: 'User Rankings',
      countries: 'Country Rankings',
      teams: 'Team Rankings',
    },
    rankingTypes: {
      label: 'Ranking type',
      performance: 'Performance',
      score: 'Ranked Score',
    },
    gameModes: {
      osu: 'standard',
      taiko: 'taiko',
      fruits: 'catch',
      mania: 'mania',
    },
    subModes: {
      vanilla: 'Vanilla',
      relax: 'Relax',
      autopilot: 'Autopilot',
    },
    filters: {
      clearFilters: 'Clear filters',
      country: 'Country',
      allCountries: 'All Countries',
    },
    table: {
      rank: 'Rank',
      player: 'Player',
      team: 'Team',
      performance: 'Performance',
      score: 'Score',
      accuracy: 'Accuracy',
    },
    userCard: {
      rank: 'Rank',
      performance: 'Performance',
      accuracy: 'Accuracy',
      playCount: 'Play Count',
      country: 'Country',
    },
    countryCard: {
      rank: 'Rank',
      country: 'Country',
      averagePerformance: 'Average Performance',
      totalPerformance: 'Total Performance',
      activeUsers: 'active users',
      playCount: 'plays',
    },
    pagination: {
      previous: 'Previous',
      next: 'Next',
      page: 'Page {{current}} of {{total}}',
    },
    errors: {
      loadFailed: 'Failed to load rankings',
      noData: 'No data available',
      noTeamsHint: 'No teams are ranked in this mode yet. Try another mode or ranking type.',
      noDataHint: 'No ranked players for this mode yet. Try another mode or country.',
    },
  },
} as const;
