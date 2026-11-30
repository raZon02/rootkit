import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Clock,
  MapPin,
  Building2,
  XCircle,
  Loader2,
  AlertCircle,
  Plus,
  CalendarPlus,
  Repeat,
  Package,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import DashboardLayout from '../components/DashboardLayout';
import { RoomTypeBadge, StatusBadge } from '../components/StatusBadge';
import { DateTile } from '../components/BookingVisuals';
import ConfirmDialog from '../components/ConfirmDialog';
import { downloadBookingIcs } from '../utils/icsExport';

const STATUS_TABS = [
  { label: 'All Requests', value: '' },
  { label: 'Pending', value: 'PENDING' },
  { label: 'Approved', value: 'APPROVED' },
  { label: 'Rejected', value: 'REJECTED' },
  { label: 'Cancelled', value: 'CANCELLED' },
];

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);

  const fetchMyBookings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/bookings/my-requests');
      setBookings(res.data.data.bookings || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load your bookings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMyBookings();
  }, [fetchMyBookings]);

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

  const filteredBookings = useMemo(() => {
    if (!statusFilter) return bookings;
    return bookings.filter((b) => b.status === statusFilter);
  }, [bookings, statusFilter]);

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    setCancellingId(cancelTarget.id);
    try {
      const res = await api.patch(`/bookings/${cancelTarget.id}/cancel`);
      const updated = res.data.data.booking;
      setBookings((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      toast.success('Booking request cancelled');
      setCancelTarget(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to cancel booking request');
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <DashboardLayout
      title="My Bookings"
      subtitle="Track request statuses, export confirmed schedules, or cancel pending requests"
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              Booking History &amp; Requests
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              {loading
                ? 'Syncing your schedule...'
                : `${counts.PENDING} pending · ${counts.APPROVED} approved`}
            </p>
          </div>
          <Link
            to="/rooms"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Booking Request
          </Link>
        </div>

        {/* Segmented Status Tabs */}
        <section className="bg-white border border-slate-200/80 rounded-2xl shadow-card p-3 flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => {
            const count = tab.value ? counts[tab.value] : counts.ALL;
            const isActive = statusFilter === tab.value;
            return (
              <button
                key={tab.label}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full font-mono text-[11px] tabular-nums ${
                    isActive
                      ? 'bg-indigo-500 text-white'
                      : 'bg-slate-100 text-slate-600 border border-slate-200/70'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </section>

        {/* Booking Cards */}
        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-3 animate-pulse"
              >
                <div className="h-5 w-1/3 bg-slate-200 rounded" />
                <div className="h-4 w-1/2 bg-slate-100 rounded" />
                <div className="h-12 bg-slate-100 rounded-xl" />
              </div>
            ))}
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="bg-white border border-slate-200/80 rounded-2xl shadow-card p-12 text-center">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
              <Building2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              {statusFilter ? 'No matching booking requests' : 'No booking requests yet'}
            </h3>
            <p className="text-sm text-slate-500 mt-1 mb-5">
              {statusFilter
                ? 'Switch status tabs to inspect your other room requests.'
                : 'Browse classrooms, labs, and seminar rooms to submit your first request.'}
            </p>
            {statusFilter ? (
              <button
                type="button"
                onClick={() => setStatusFilter('')}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Show All Requests
              </button>
            ) : (
              <Link
                to="/rooms"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
              >
                Browse Rooms
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredBookings.map((booking) => {
              const isCancelling = cancellingId === booking.id;
              const isPending = booking.status === 'PENDING';
              const isApproved = booking.status === 'APPROVED';
              const room = booking.room;
              const equipment = Array.isArray(booking.requested_equipment)
                ? booking.requested_equipment
                : [];

              return (
                <article
                  key={booking.id}
                  className="bg-white border border-slate-200/80 rounded-2xl shadow-card p-5 flex flex-col gap-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex items-start gap-4 min-w-0">
                      <DateTile dateStr={booking.booking_date} />
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={booking.status} />
                          {room && <RoomTypeBadge type={room.type} />}
                          {room && (
                            <span className="text-xs font-mono font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200/70 px-2 py-0.5 rounded-md">
                              {room.room_number}
                            </span>
                          )}
                          {room && (
                            <span className="text-xs font-medium text-slate-600">
                              {room.name}
                            </span>
                          )}
                          {booking.recurrence_total > 1 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                              <Repeat className="w-3 h-3 text-indigo-600" />
                              Series {booking.recurrence_index}/{booking.recurrence_total}
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-slate-900">{booking.title}</h3>
                        <p className="text-sm text-slate-600 leading-relaxed">{booking.purpose}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-start">
                      {isApproved && (
                        <button
                          type="button"
                          onClick={() => {
                            downloadBookingIcs(booking);
                            toast.success('Calendar invite (.ics) downloaded');
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50/60 text-xs font-semibold text-indigo-700 hover:bg-indigo-100/70 transition-colors"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                          Add to Calendar (.ics)
                        </button>
                      )}

                      {isPending && (
                        <button
                          type="button"
                          disabled={isCancelling}
                          onClick={() => setCancelTarget(booking)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-white text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 transition-colors"
                        >
                          {isCancelling ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5" />
                          )}
                          Cancel Request
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-600 pt-3 border-t border-slate-100">
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
                      <Clock className="w-3.5 h-3.5 text-slate-500" />
                      {String(booking.start_time).slice(0, 5)} –{' '}
                      {String(booking.end_time).slice(0, 5)}
                    </span>
                    {room && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {room.building}, {room.floor}
                      </span>
                    )}
                    {equipment.length > 0 && (
                      <span className="inline-flex items-center gap-1.5 text-slate-500">
                        <Package className="w-3.5 h-3.5 text-slate-400" />
                        {equipment.join(', ')}
                      </span>
                    )}
                  </div>

                  {booking.status === 'REJECTED' && booking.rejection_reason && (
                    <div className="rounded-xl bg-rose-50/80 border border-rose-200/80 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-800">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                      <div>
                        <span className="font-semibold">Reviewer Note: </span>
                        {booking.rejection_reason}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={Boolean(cancelTarget)}
        title="Cancel booking request?"
        description={
          cancelTarget
            ? `Your pending request "${cancelTarget.title}" for ${cancelTarget.booking_date} will be marked as cancelled.`
            : ''
        }
        confirmLabel="Cancel Request"
        cancelLabel="Keep Pending"
        tone="danger"
        loading={Boolean(cancelTarget && cancellingId === cancelTarget.id)}
        onClose={() => {
          if (!cancellingId) setCancelTarget(null);
        }}
        onConfirm={handleConfirmCancel}
      />
    </DashboardLayout>
  );
}
