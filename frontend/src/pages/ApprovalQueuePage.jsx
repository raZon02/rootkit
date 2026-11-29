import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  User,
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  ClipboardList,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import DashboardLayout from '../components/DashboardLayout';
import { RoomTypeBadge, StatusBadge } from '../components/StatusBadge';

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-lg w-full max-w-md">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Reject Booking Request</h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate max-w-xs">
              {booking.title} ({booking.room?.room_number})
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
            <label
              htmlFor="rejection_reason"
              className="block text-sm font-medium text-slate-700 mb-1"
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
              placeholder="e.g., Room reserved for scheduled department exam or maintenance."
              className={`w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 ${
                error ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
              }`}
            />
            {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-semibold"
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

export default function ApprovalQueuePage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [roomTypeFilter, setRoomTypeFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);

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

  function resetFilters() {
    setRoomTypeFilter('');
    setDateFilter('');
    setSearchFilter('');
  }

  const hasSecondaryFilters = Boolean(roomTypeFilter || dateFilter || searchFilter.trim());

  return (
    <DashboardLayout title="Approval Queue" pendingCount={counts.PENDING}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Booking Approval Queue</h2>
            <p className="text-sm text-slate-600">
              Review academic room requests with automatic overlap protection on approval.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchBookings}
            className="self-start px-4 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Refresh Queue
          </button>
        </div>

        {/* Filter Bar */}
        <section className="bg-white border border-slate-200 rounded-xl shadow-xs p-4 space-y-4">
          <div className="flex flex-wrap gap-2">
            {STATUS_TABS.map((tab) => {
              const count = tab.value ? counts[tab.value] : counts.ALL;
              const isActive = statusFilter === tab.value;
              return (
                <button
                  key={tab.label}
                  type="button"
                  onClick={() => setStatusFilter(tab.value)}
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                    isActive
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-xs font-semibold ${
                      isActive ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search title, room, or requester..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <select
              value={roomTypeFilter}
              onChange={(e) => setRoomTypeFilter(e.target.value)}
              aria-label="Filter by room type"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {ROOM_TYPE_OPTIONS.map((opt) => (
                <option key={opt.label} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Filter by booking date"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {hasSecondaryFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 shrink-0"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Queue List */}
        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 animate-pulse"
              >
                <div className="h-5 w-1/3 bg-slate-200 rounded" />
                <div className="h-4 w-2/3 bg-slate-100 rounded" />
                <div className="h-10 bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-12 text-center">
            <div className="mx-auto w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
              <ClipboardList className="w-6 h-6" />
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              No matching requests in this view
            </h3>
            <p className="text-sm text-slate-500 mt-1 mb-5">
              {statusFilter === 'PENDING' && !hasSecondaryFilters
                ? 'All pending booking requests have been reviewed.'
                : 'Try adjusting your status tab or search filters.'}
            </p>
            {(hasSecondaryFilters || statusFilter !== '') && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('');
                  resetFilters();
                }}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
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

              return (
                <article
                  key={booking.id}
                  className="bg-white border border-slate-200 rounded-xl shadow-xs p-5 flex flex-col gap-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={booking.status} />
                        {booking.room && <RoomTypeBadge type={booking.room.type} />}
                        {booking.room && (
                          <span className="text-xs font-semibold text-indigo-600 uppercase tracking-wide">
                            {booking.room.room_number} · {booking.room.name}
                          </span>
                        )}
                        {isConflict && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-200">
                            <AlertTriangle className="w-3 h-3" />
                            Overlaps Approved Slot
                          </span>
                        )}
                        {isPending && isRoomMaintenance && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                            <AlertTriangle className="w-3 h-3" />
                            Room in Maintenance
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-bold text-slate-900">{booking.title}</h3>
                      <p className="text-sm text-slate-600">{booking.purpose}</p>
                    </div>

                    {isPending && (
                      <div className="flex items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleApprove(booking)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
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
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 disabled:opacity-50 text-xs font-semibold transition-colors"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600 pt-3 border-t border-slate-100">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {booking.booking_date}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {String(booking.start_time).slice(0, 5)} –{' '}
                      {String(booking.end_time).slice(0, 5)}
                    </span>
                    {booking.room && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {booking.room.building}, {booking.room.floor}
                      </span>
                    )}
                    {booking.requester && (
                      <span className="inline-flex items-center gap-1.5 text-slate-700">
                        <User className="w-3.5 h-3.5 text-slate-400" />
                        {booking.requester.name} ({booking.requester.student_or_staff_id})
                      </span>
                    )}
                  </div>

                  {booking.status === 'REJECTED' && booking.rejection_reason && (
                    <div className="rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-800">
                      <span className="font-semibold">Rejection Reason: </span>
                      {booking.rejection_reason}
                    </div>
                  )}

                  {booking.reviewer && (
                    <p className="text-xs text-slate-500">
                      Reviewed by <span className="font-medium text-slate-700">{booking.reviewer.name}</span>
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
    </DashboardLayout>
  );
}
