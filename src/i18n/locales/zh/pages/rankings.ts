export const rankingsPage = {
  rankings: {
    title: '排行榜',
    subtitle: '按表现分与总分查看各模式下的玩家、地区与战队排名',
    tabs: {
      users: '玩家排行',
      countries: '地区排行',
      teams: '战队排行',
    },
    rankingTypes: {
      label: '排行榜类型',
      performance: '表现分',
      score: '计分成绩总分',
    },
    gameModes: {
      osu: 'standard',
      taiko: 'taiko',
      fruits: 'catch',
      mania: 'mania',
    },
    subModes: {
      vanilla: '常规',
      relax: 'Relax',
      autopilot: 'Autopilot',
    },
    filters: {
      clearFilters: '清除筛选',
      country: '国家/地区',
      allCountries: '全部国家/地区',
    },
    table: {
      rank: '名次',
      player: '玩家',
      team: '战队',
      performance: '表现分',
      score: '总分',
      accuracy: '准确率',
    },
    userCard: {
      rank: '排名',
      performance: '表现分',
      accuracy: '准确率',
      playCount: '游戏次数',
      country: '国家/地区',
    },
    countryCard: {
      rank: '排名',
      country: '国家/地区',
      averagePerformance: '平均表现分',
      totalPerformance: '总表现分',
      activeUsers: '活跃用户',
      playCount: '次游戏',
    },
    pagination: {
      previous: '上一页',
      next: '下一页',
      page: '第 {{current}} 页 / 共 {{total}} 页',
    },
    errors: {
      loadFailed: '加载排行榜失败',
      noData: '暂无数据',
      noDataHint: '当前模式下还没有可排名的玩家，换个模式或国家/地区试试',
      noTeamsHint: '当前模式下还没有可排名的战队，换个模式或排行类型试试',
    },
  },
} as const;
