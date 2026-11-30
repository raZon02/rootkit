const STATUS_STYLES = {
  PENDING: {
    pill: 'bg-amber-50 text-amber-800 border-amber-200/80',
    dot: 'bg-amber-500',
    label: 'Pending',
  },
  APPROVED: {
    pill: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
    dot: 'bg-emerald-500',
    label: 'Approved',
  },
  REJECTED: {
    pill: 'bg-rose-50 text-rose-800 border-rose-200/80',
    dot: 'bg-rose-500',
    label: 'Rejected',
  },
  CANCELLED: {
    pill: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400',
    label: 'Cancelled',
  },
};

const ROLE_STYLES = {
  STUDENT: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
  STAFF: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  ADMIN: 'bg-slate-900 text-white border-slate-700',
};

const ROLE_LABELS = {
  STUDENT: 'Student',
  STAFF: 'Staff',
  ADMIN: 'Administrator',
};

const ROOM_TYPE_STYLES = {
  CLASSROOM: 'bg-sky-50 text-sky-800 border-sky-200/80',
  LAB: 'bg-violet-50 text-violet-800 border-violet-200/80',
  SEMINAR_ROOM: 'bg-amber-50 text-amber-800 border-amber-200/80',
};

const ROOM_TYPE_LABELS = {
  CLASSROOM: 'Classroom',
  LAB: 'Lab',
  SEMINAR_ROOM: 'Seminar Room',
};

export function StatusBadge({ status }) {
  const config = STATUS_STYLES[status] || STATUS_STYLES.CANCELLED;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${config.pill}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${config.dot}`} />
      {config.label}
    </span>
  );
}

export function RoleBadge({ role, dark = false }) {
  const style = dark
    ? 'bg-white/10 text-slate-200 border-white/15'
    : ROLE_STYLES[role] || ROLE_STYLES.STUDENT;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${style}`}
    >
      {ROLE_LABELS[role] || role}
    </span>
  );
}

export function RoomTypeBadge({ type }) {
  const style = ROOM_TYPE_STYLES[type] || ROOM_TYPE_STYLES.CLASSROOM;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${style}`}
    >
      {ROOM_TYPE_LABELS[type] || type}
    </span>
  );
}
