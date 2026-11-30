const MONTH_NAMES = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
];

export function getUserInitials(name) {
  if (!name || typeof name !== 'string') return 'CS';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function DateTile({ dateStr }) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const parts = dateStr.split('-');
  if (parts.length !== 3) return null;

  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const day = parts[2];
  const monthLabel = MONTH_NAMES[monthIdx] || parts[1];

  return (
    <div className="w-14 h-14 rounded-xl border border-slate-200/90 bg-slate-50/90 flex flex-col items-center justify-center shrink-0 overflow-hidden">
      <span className="w-full text-center py-0.5 text-[10px] font-bold tracking-wider uppercase bg-indigo-600 text-white">
        {monthLabel}
      </span>
      <span className="text-lg font-bold font-mono text-slate-900 leading-tight tabular-nums mt-0.5">
        {day}
      </span>
      <span className="text-[9px] font-mono text-slate-400 leading-none mb-0.5">{year}</span>
    </div>
  );
}

export function UserAvatar({ name, size = 'md', tone = 'indigo' }) {
  const sizeClass =
    size === 'sm'
      ? 'w-7 h-7 text-[11px]'
      : size === 'lg'
        ? 'w-10 h-10 text-sm'
        : 'w-8 h-8 text-xs';

  const toneClass =
    tone === 'dark'
      ? 'bg-indigo-500/20 text-indigo-300 border-indigo-400/30'
      : 'bg-indigo-50 text-indigo-700 border-indigo-200';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full font-bold border shrink-0 ${sizeClass} ${toneClass}`}
      aria-hidden="true"
    >
      {getUserInitials(name)}
    </span>
  );
}
