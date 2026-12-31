export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function toDateStr(year, monthIndex, day) {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

export function getTodayStr() {
  const now = new Date();
  return toDateStr(now.getFullYear(), now.getMonth(), now.getDate());
}

export function isFutureDate(dateStr) {
  return Boolean(dateStr) && dateStr > getTodayStr();
}

export function parseDateStr(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatMonthLabel(year, monthIndex) {
  return new Date(year, monthIndex, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
}

export function formatLongDate(dateStr) {
  return parseDateStr(dateStr).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

export function formatShortDate(dateStr) {
  return parseDateStr(dateStr).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function relativeDayLabel(dateStr) {
  const today = parseDateStr(getTodayStr());
  const target = parseDateStr(dateStr);
  const diffDays = Math.round((target - today) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === -1) return 'Yesterday';
  if (diffDays === 1) return 'Tomorrow';
  return diffDays < 0 ? `${Math.abs(diffDays)}d ago` : `In ${diffDays}d`;
}

export function formatTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function statusMeta(status) {
  switch (status) {
    case 'in-progress':
      return { label: 'In Progress', className: 'status-progress' };
    case 'blocked':
      return { label: 'Blocked', className: 'status-blocked' };
    default:
      return { label: 'Done', className: 'status-done' };
  }
}

export function generateRoomCode() {
  const words = ['TEAM', 'CREW', 'SYNC', 'WORK', 'SHIP', 'FLOW'];
  const word = words[Math.floor(Math.random() * words.length)];
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${word}-${num}`;
}

export function computeUserStreak(entries, userId) {
  const days = new Set(entries.filter((e) => e.userId === userId).map((e) => e.date));
  if (days.size === 0) return 0;
  let streak = 0;
  const cursor = parseDateStr(getTodayStr());
  // If nothing logged today yet, check starting from yesterday
  const todayStr = getTodayStr();
  if (!days.has(todayStr)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (true) {
    const key = toDateStr(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
    if (days.has(key)) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}
