import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clock,
  MapPin,
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  ClipboardList,
  RefreshCw,
  RotateCcw,
  X,
  Download,
  Repeat,
  Package,
  SlidersHorizontal,
  ArrowRightLeft,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import DashboardLayout from '../components/DashboardLayout';
import { RoomTypeBadge, StatusBadge } from '../components/StatusBadge';
import { DateTile, UserAvatar } from '../components/BookingVisuals';

const STATUS_TABS = [
  { label: 'Pending', value: 'PENDING' },
  { label: 'All Requests', value: '' },
  { label: 'Approved', value: 'APPROVED' },
  { label: 'Rejected', value: 'REJECTED' },
  { label: 'Cancelled', value: 'CANCELLED' },
];

const ROOM_TYPE_OPTIONS = [
  { label: 'All Room Types', value: '' },
  { label: 'Classroom', value: 'CLASSROOM' },
  { label: 'Lab', value: 'LAB' },
  { label: 'Seminar Room', value: 'SEMINAR_ROOM' },
];

const REJECTION_PRESETS = [
  'Time slot overlaps with a scheduled department session.',
  'Room unavailable due to scheduled maintenance.',
  'Academic purpose requires faculty advisor sponsorship.',
];

function RejectReasonModal({ booking, submitting, onClose, onConfirm }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (booking) {
      setReason('');
      setError('');
    }
  }, [booking]);

  if (!booking) return null;

  function handleSubmit(e) {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      setError('Please provide a rejection reason (at least 3 characters).');
      return;
    }
    onConfirm(trimmed);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-modal w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Reject Booking Request</h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate max-w-sm">
              {booking.title} · <span className="font-mono">{booking.room?.room_number}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            aria-label="Close rejection modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Quick Reasons
            </p>
            <div className="flex flex-wrap gap-1.5">
              {REJECTION_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setReason(preset);
                    if (error) setError('');
                  }}
                  className="text-left px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200/70 text-xs font-medium text-slate-700 transition-colors"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="rejection_reason"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Rejection Reason <span className="text-rose-600">*</span>
            </label>
            <textarea
              id="rejection_reason"
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError('');
              }}
              placeholder="Provide a clear reason visible to the requester..."
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 ${
                error ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
              }`}
            />
            {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-semibold shadow-xs"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Confirm Rejection
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function PolicySettingsModal({ isOpen, onClose }) {
  const [form, setForm] = useState({
    max_pending_per_user: 5,
    max_duration_minutes: 240,
    max_advance_days: 60,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    api
      .get('/policies')
      .then((res) => {
        const p = res.data.data.policy;
        setForm({
          max_pending_per_user: p.max_pending_per_user,
          max_duration_minutes: p.max_duration_minutes,
          max_advance_days: p.max_advance_days,
        });
      })
      .catch(() => toast.error('Unable to load booking policies'))
      .finally(() => setLoading(false));
  }, [isOpen]);

  if (!isOpen) return null;

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch('/policies', {
        max_pending_per_user: Number(form.max_pending_per_user),
        max_duration_minutes: Number(form.max_duration_minutes),
        max_advance_days: Number(form.max_advance_days),
      });
      toast.success('Booking policies updated');
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to update policies');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-modal w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
            <h3 className="text-base font-bold text-slate-900">Campus Booking Policies</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading policies...</div>
        ) : (
          <form onSubmit={handleSave} className="p-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Max Pending Requests per Student
              </label>
              <input
                type="number"
                min="1"
                max="25"
                value={form.max_pending_per_user}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, max_pending_per_user: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 font-mono text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Max Duration per Session (minutes)
              </label>
              <input
                type="number"
                min="30"
                max="720"
                step="15"
                value={form.max_duration_minutes}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, max_duration_minutes: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 font-mono text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Max Advance Booking Window (days)
              </label>
              <input
                type="number"
                min="1"
                max="365"
                value={form.max_advance_days}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, max_advance_days: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 font-mono text-sm"
              />
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Save Policies
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ApprovalQueuePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [roomTypeFilter, setRoomTypeFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [alternativesByBooking, setAlternativesByBooking] = useState({});
  const [exporting, setExporting] = useState(false);

  const fetchBookings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/bookings');
      setBookings(res.data.data.bookings || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load approval queue');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  const counts = useMemo(() => {
    const summary = {
      ALL: bookings.length,
      PENDING: 0,
      APPROVED: 0,
      REJECTED: 0,
      CANCELLED: 0,
    };
    for (const item of bookings) {
      if (summary[item.status] !== undefined) {
        summary[item.status] += 1;
      }
    }
    return summary;
  }, [bookings]);

  const approvedByRoomDate = useMemo(() => {
    const map = new Map();
    for (const b of bookings) {
      if (b.status !== 'APPROVED') continue;
      const key = `${b.room_id}:${b.booking_date}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(b);
    }
    return map;
  }, [bookings]);

  function hasApprovedConflict(booking) {
    if (booking.status !== 'PENDING') return false;
    const key = `${booking.room_id}:${booking.booking_date}`;
    const approvedList = approvedByRoomDate.get(key) || [];
    return approvedList.some(
      (existing) =>
        existing.id !== booking.id &&
        booking.start_time < existing.end_time &&
        booking.end_time > existing.start_time
    );
  }

  const filteredBookings = useMemo(() => {
    const needle = searchFilter.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter && b.status !== statusFilter) return false;
      if (roomTypeFilter && b.room?.type !== roomTypeFilter) return false;
      if (dateFilter && b.booking_date !== dateFilter) return false;
      if (needle) {
        const haystacks = [
          b.title,
          b.purpose,
          b.room?.name,
          b.room?.room_number,
          b.requester?.name,
          b.requester?.email,
          b.requester?.student_or_staff_id,
        ];
        const matched = haystacks.some((val) =>
          String(val || '').toLowerCase().includes(needle)
        );
        if (!matched) return false;
      }
      return true;
    });
  }, [bookings, statusFilter, roomTypeFilter, dateFilter, searchFilter]);

  async function handleApprove(booking) {
    setBusyId(booking.id);
    try {
      const res = await api.patch(`/bookings/${booking.id}/review`, {
        status: 'APPROVED',
      });
      const updated = res.data.data.booking;
      setBookings((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      toast.success(`Approved "${updated.title}"`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to approve booking request');
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmReject(reason) {
    if (!rejectTarget) return;
    setBusyId(rejectTarget.id);
    try {
      const res = await api.patch(`/bookings/${rejectTarget.id}/review`, {
        status: 'REJECTED',
        rejection_reason: reason,
      });
      const updated = res.data.data.booking;
      setBookings((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      toast.success(`Rejected "${updated.title}"`);
      setRejectTarget(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to reject booking request');
    } finally {
      setBusyId(null);
    }
  }

  async function handleLoadAlternatives(booking) {
    try {
      const res = await api.get('/bookings/alternatives', {
        params: {
          roomId: booking.room_id,
          date: booking.booking_date,
          startTime: booking.start_time,
          endTime: booking.end_time,
        },
      });
      setAlternativesByBooking((prev) => ({
        ...prev,
        [booking.id]: res.data.data.alternatives || [],
      }));
    } catch (_err) {
      toast.error('Unable to look up alternative rooms');
    }
  }

  async function handleExportCsv() {
    setExporting(true);
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (roomTypeFilter) params.roomType = roomTypeFilter;
      if (dateFilter) params.date = dateFilter;
      if (searchFilter.trim()) params.search = searchFilter.trim();

      const res = await api.get('/bookings/export.csv', {
        params,
        responseType: 'blob',
      });
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `campusspace-queue-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success('Filtered queue exported to CSV');
    } catch (_err) {
      toast.error('Unable to export CSV');
    } finally {
      setExporting(false);
    }
  }

  function resetFilters() {
    setRoomTypeFilter('');
    setDateFilter('');
    setSearchFilter('');
  }

  const hasSecondaryFilters = Boolean(roomTypeFilter || dateFilter || searchFilter.trim());

  return (
    <DashboardLayout
      title="Approval Queue"
      subtitle="Inspect incoming room requests and authorize conflict-free schedules"
      pendingCount={counts.PENDING}
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              Schedule Review Queue
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              {loading
                ? 'Loading requests...'
                : `${counts.PENDING} awaiting decision · ${counts.APPROVED} approved`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setPolicyModalOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
                Policies
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exporting}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
            >
              <Download className="w-4 h-4 text-slate-500" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={fetchBookings}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <section className="bg-white border border-slate-200/80 rounded-2xl shadow-card p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5 bg-slate-100/80 p-1 rounded-xl border border-slate-200/60">
              {STATUS_TABS.map((tab) => {
                const count = tab.value ? counts[tab.value] : counts.ALL;
                const isActive = statusFilter === tab.value;
                return (
                  <button
                    key={tab.label}
                    type="button"
                    onClick={() => setStatusFilter(tab.value)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full font-mono text-[11px] tabular-nums ${
                        isActive
                          ? 'bg-indigo-50 text-indigo-700'
                          : 'bg-slate-200/70 text-slate-600'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {hasSecondaryFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset filters
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search title, room, or requester..."
                className="w-full pl-10 pr-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <select
              value={roomTypeFilter}
              onChange={(e) => setRoomTypeFilter(e.target.value)}
              aria-label="Filter by room type"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              {ROOM_TYPE_OPTIONS.map((opt) => (
                <option key={opt.label} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter by booking date"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </section>

        {/* Queue List */}
        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-3 animate-pulse"
              >
                <div className="h-5 w-1/3 bg-slate-200 rounded" />
                <div className="h-4 w-2/3 bg-slate-100 rounded" />
                <div className="h-10 bg-slate-100 rounded-xl" />
              </div>
            ))}
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="bg-white border border-slate-200/80 rounded-2xl shadow-card p-12 text-center">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
              <ClipboardList className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              No matching requests in this view
            </h3>
            <p className="text-sm text-slate-500 mt-1 mb-5">
              {statusFilter === 'PENDING' && !hasSecondaryFilters
                ? 'All pending booking requests have been reviewed.'
                : 'Adjust your status tab or search filters to view other requests.'}
            </p>
            {(hasSecondaryFilters || statusFilter !== '') && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('');
                  resetFilters();
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Show All Requests
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredBookings.map((booking) => {
              const isPending = booking.status === 'PENDING';
              const isBusy = busyId === booking.id;
              const isConflict = hasApprovedConflict(booking);
              const isRoomMaintenance = booking.room?.status === 'MAINTENANCE';
              const equipment = Array.isArray(booking.requested_equipment)
                ? booking.requested_equipment
                : [];
              const altList = alternativesByBooking[booking.id];

              return (
                <article
                  key={booking.id}
                  className="bg-white border border-slate-200/80 rounded-2xl shadow-card p-5 flex flex-col gap-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="flex items-start gap-4 min-w-0">
                      <DateTile dateStr={booking.booking_date} />
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={booking.status} />
                          {booking.room && <RoomTypeBadge type={booking.room.type} />}
                          {booking.room && (
                            <span className="text-xs font-mono font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200/70 px-2 py-0.5 rounded-md">
                              {booking.room.room_number}
                            </span>
                          )}
                          {booking.room && (
                            <span className="text-xs font-medium text-slate-600">
                              {booking.room.name}
                            </span>
                          )}
                          {booking.recurrence_total > 1 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                              <Repeat className="w-3 h-3 text-indigo-600" />
                              Series {booking.recurrence_index}/{booking.recurrence_total}
                            </span>
                          )}
                          {isConflict && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200/80">
                              <AlertTriangle className="w-3 h-3" />
                              Overlaps Approved Slot
                            </span>
                          )}
                          {isPending && isRoomMaintenance && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200/80">
                              <AlertTriangle className="w-3 h-3" />
                              Room in Maintenance
                            </span>
                          )}
                        </div>

                        <h3 className="text-base font-bold text-slate-900">{booking.title}</h3>
                        <p className="text-sm text-slate-600 leading-relaxed">{booking.purpose}</p>
                      </div>
                    </div>

                    {isPending && (
                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        {isConflict && (
                          <button
                            type="button"
                            onClick={() => handleLoadAlternatives(booking)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 text-xs font-semibold transition-colors"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                            Free Alternatives
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleApprove(booking)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold shadow-xs transition-colors"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setRejectTarget(booking)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 disabled:opacity-50 text-xs font-semibold transition-colors"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    )}
                  </div>

                  {Array.isArray(altList) && (
                    <div className="rounded-xl bg-amber-50/80 border border-amber-200/80 px-4 py-3 text-xs text-amber-900">
                      {altList.length === 0 ? (
                        <span>No free alternative spaces with sufficient capacity for this slot.</span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">Available alternatives:</span>
                          {altList.map((alt) => (
                            <span
                              key={alt.id}
                              className="px-2.5 py-1 rounded-lg bg-white border border-amber-200 font-medium text-slate-800"
                            >
                              <span className="font-mono font-semibold text-indigo-700">
                                {alt.room_number}
                              </span>{' '}
                              · {alt.name} ({alt.capacity} seats)
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs text-slate-600">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 font-mono tabular-nums font-medium text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
                        <Clock className="w-3.5 h-3.5 text-slate-500" />
                        {String(booking.start_time).slice(0, 5)} –{' '}
                        {String(booking.end_time).slice(0, 5)}
                      </span>
                      {booking.room && (
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          {booking.room.building}, {booking.room.floor}
                        </span>
                      )}
                      {equipment.length > 0 && (
                        <span className="inline-flex items-center gap-1.5 text-slate-500">
                          <Package className="w-3.5 h-3.5 text-slate-400" />
                          {equipment.join(', ')}
                        </span>
                      )}
                    </div>

                    {booking.requester && (
                      <div className="inline-flex items-center gap-2 bg-slate-50 border border-slate-200/70 px-2.5 py-1 rounded-full">
                        <UserAvatar name={booking.requester.name} size="sm" />
                        <span className="font-semibold text-slate-800">
                          {booking.requester.name}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {booking.requester.student_or_staff_id}
                        </span>
                      </div>
                    )}
                  </div>

                  {booking.status === 'REJECTED' && booking.rejection_reason && (
                    <div className="rounded-xl bg-rose-50/80 border border-rose-200/80 px-4 py-3 text-xs text-rose-800">
                      <span className="font-semibold">Rejection Reason: </span>
                      {booking.rejection_reason}
                    </div>
                  )}

                  {booking.reviewer && (
                    <p className="text-xs text-slate-500">
                      Reviewed by{' '}
                      <span className="font-semibold text-slate-700">
                        {booking.reviewer.name}
                      </span>
                      {booking.reviewed_at
                        ? ` on ${new Date(booking.reviewed_at).toLocaleString()}`
                        : ''}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      <RejectReasonModal
        booking={rejectTarget}
        submitting={Boolean(rejectTarget && busyId === rejectTarget.id)}
        onClose={() => {
          if (!busyId) setRejectTarget(null);
        }}
        onConfirm={handleConfirmReject}
      />

      <PolicySettingsModal
        isOpen={policyModalOpen}
        onClose={() => setPolicyModalOpen(false)}
      />
    </DashboardLayout>
  );
}
