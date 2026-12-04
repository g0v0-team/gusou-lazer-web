// Number formatting utilities
export const formatNumber = (num: number): string => {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'M';
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'K';
  }
  return num.toString();
};

export const formatPercentage = (value: number): string => {
  return `${(value * 100).toFixed(2)}%`;
};

export const formatAccuracy = (accuracy: number): string => {
  return `${accuracy.toFixed(2)}%`;
};

export const formatPP = (pp: number): string => {
  return `${pp.toFixed(0)}pp`;
};

// Duration formatting utilities
export const formatDuration = (seconds: number): string => {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
};

export const formatDurationDetailed = (seconds: number): string => {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m ${remainingSeconds}s`;
  } else if (minutes > 0) {
    return `${minutes}m ${remainingSeconds}s`;
  } else {
    return `${remainingSeconds}s`;
  }
};

// Date formatting utilities
export const formatRelativeTime = (dateString: string): string => {
  const date = new Date(dateString);
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffInSeconds < 60) {
    return 'just now';
  } else if (diffInSeconds < 3600) {
    const minutes = Math.floor(diffInSeconds / 60);
    return `${minutes} minute${minutes !== 1 ? 's' : ''} ago`;
  } else if (diffInSeconds < 86400) {
    const hours = Math.floor(diffInSeconds / 3600);
    return `${hours} hour${hours !== 1 ? 's' : ''} ago`;
  } else if (diffInSeconds < 2592000) {
    const days = Math.floor(diffInSeconds / 86400);
    return `${days} day${days !== 1 ? 's' : ''} ago`;
  } else if (diffInSeconds < 31536000) {
    const months = Math.floor(diffInSeconds / 2592000);
    return `${months} month${months !== 1 ? 's' : ''} ago`;
  } else {
    const years = Math.floor(diffInSeconds / 31536000);
    return `${years} year${years !== 1 ? 's' : ''} ago`;
  }
};

export const formatDate = (dateString: string): string => {
  return new Date(dateString).toLocaleDateString();
};

export const formatDateTime = (dateString: string): string => {
  return new Date(dateString).toLocaleString();
};

/**
 * 带语言区域的日期时间，月用短名，用于会话 / 设备这类紧凑列表：
 * `2026年12月3日 21:51` / `Dec 3, 2026, 09:51 PM`。
 * 时间选项在 toLocaleDateString 下同样会生效，但用 toLocaleString 表意更准确。
 */
export const formatDateTimeShort = (dateString: string, locale?: string): string => {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) {
    return dateString;
  }
  return date.toLocaleString(locale || undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

/** 位置显示：城市在前、国家在后；都缺失时退回 fallback */
export const formatLocationName = (
  location: { city?: string | null; country?: string | null },
  fallback: string
): string => {
  const parts = [location.city, location.country].filter((part): part is string => Boolean(part));
  return parts.join(', ') || fallback;
};

// Score formatting utilities
export const formatScore = (score: number): string => {
  return score.toLocaleString();
};

export const formatRank = (rank: number | null): string => {
  if (rank === null) {
    return 'Unranked';
  }
  return `#${rank.toLocaleString()}`;
};

// Mod formatting utilities
export const formatMods = (mods: Array<{ acronym: string }>): string => {
  if (!mods || mods.length === 0) {
    return 'No Mod';
  }
  return mods.map((mod) => mod.acronym).join('');
};

// Weight formatting for scores
export const formatWeight = (weight: { percentage: number }): string => {
  return `${weight.percentage.toFixed(1)}%`;
};
