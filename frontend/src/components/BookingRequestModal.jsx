import { useEffect, useMemo, useState } from 'react';
import {
  X,
  Calendar,
  Clock,
  MapPin,
  Users,
  Loader2,
  CheckCircle2,
  CalendarPlus,
  Repeat,
  AlertTriangle,
  ArrowRightLeft,
  ShieldCheck,
  Package,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { RoomTypeBadge } from './StatusBadge';

const EQUIPMENT_PRESETS = [
  'Projector',
  'Wireless Microphone',
  'HDMI / USB-C Adapter',
  'Audio System',
  'Whiteboard Markers',
];

function getTodayDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getCurrentTimeHHMM() {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

function addDaysToDate(dateStr, days) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utc.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function formatDuration(start, end) {
  if (!start || !end || start >= end) return null;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const totalMins = eh * 60 + em - (sh * 60 + sm);
  if (totalMins <= 0) return null;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

export default function BookingRequestModal({
  isOpen,
  room,
  initialDate,
  initialStartTime,
  initialEndTime,
  onClose,
  onBooked,
}) {
  const [activeRoom, setActiveRoom] = useState(room);
  const [form, setForm] = useState({
    booking_date: initialDate || getTodayDate(),
    start_time: initialStartTime || '09:00',
    end_time: initialEndTime || '10:30',
    title: '',
    purpose: '',
    recurrence_type: 'NONE',
    occurrences: 4,
    requested_equipment: [],
  });
  const [bookedSlots, setBookedSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [alternatives, setAlternatives] = useState([]);
  const [policy, setPolicy] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen || !room) return;
    setActiveRoom(room);
    setErrors({});
    setAlternatives([]);
    setForm({
      booking_date: initialDate || getTodayDate(),
      start_time: initialStartTime || '09:00',
      end_time: initialEndTime || '10:30',
      title: '',
      purpose: '',
      recurrence_type: 'NONE',
      occurrences: 4,
      requested_equipment: [],
    });

    api
      .get('/policies')
      .then((res) => setPolicy(res.data.data.policy))
      .catch(() => setPolicy(null));
  }, [isOpen, room, initialDate, initialStartTime, initialEndTime]);

  useEffect(() => {
    if (!isOpen || !activeRoom || !form.booking_date) return;
    let active = true;

    async function fetchAvailability() {
      setLoadingSlots(true);
      try {
        const res = await api.get(
          `/rooms/${activeRoom.id}/availability?date=${encodeURIComponent(form.booking_date)}`
        );
        if (active) {
          setBookedSlots(res.data.data.bookedSlots || []);
        }
      } catch (_err) {
        if (active) setBookedSlots([]);
      } finally {
        if (active) setLoadingSlots(false);
      }
    }

    fetchAvailability();
    return () => {
      active = false;
    };
  }, [isOpen, activeRoom, form.booking_date]);

  const hasLiveOverlap = useMemo(() => {
    if (!form.start_time || !form.end_time || form.start_time >= form.end_time) {
      return false;
    }
    const startNorm = `${form.start_time}:00`;
    const endNorm = `${form.end_time}:00`;
    return bookedSlots.some(
      (slot) => startNorm < slot.end_time && endNorm > slot.start_time
    );
  }, [bookedSlots, form.start_time, form.end_time]);

  useEffect(() => {
    if (!isOpen || !activeRoom || !hasLiveOverlap) {
      if (!hasLiveOverlap) setAlternatives([]);
      return;
    }
    let active = true;
    api
      .get('/bookings/alternatives', {
        params: {
          roomId: activeRoom.id,
          date: form.booking_date,
          startTime: form.start_time,
          endTime: form.end_time,
        },
      })
      .then((res) => {
        if (active) setAlternatives(res.data.data.alternatives || []);
      })
      .catch(() => {
        if (active) setAlternatives([]);
      });
    return () => {
      active = false;
    };
  }, [isOpen, activeRoom, hasLiveOverlap, form.booking_date, form.start_time, form.end_time]);

  const durationLabel = useMemo(
    () => formatDuration(form.start_time, form.end_time),
    [form.start_time, form.end_time]
  );

  const seriesEndDate = useMemo(() => {
    if (form.recurrence_type !== 'WEEKLY') return null;
    return addDaysToDate(form.booking_date, (Number(form.occurrences) - 1) * 7);
  }, [form.recurrence_type, form.booking_date, form.occurrences]);

  if (!isOpen || !activeRoom) return null;

  function toggleEquipment(item) {
    setForm((prev) => {
      const exists = prev.requested_equipment.includes(item);
      return {
        ...prev,
        requested_equipment: exists
          ? prev.requested_equipment.filter((eq) => eq !== item)
          : [...prev.requested_equipment, item],
      };
    });
  }

  function validate() {
    const nextErrors = {};
    const today = getTodayDate();

    if (!form.booking_date) {
      nextErrors.booking_date = 'Booking date is required';
    } else if (form.booking_date < today) {
      nextErrors.booking_date = 'Booking date cannot be in the past';
    }

    if (!form.start_time) {
      nextErrors.start_time = 'Start time is required';
    } else if (form.booking_date === today && form.start_time <= getCurrentTimeHHMM()) {
      nextErrors.start_time = 'Start time cannot be in the past';
    }
    if (!form.end_time) {
      nextErrors.end_time = 'End time is required';
    }
    if (form.start_time && form.end_time && form.start_time >= form.end_time) {
      nextErrors.end_time = 'End time must be after start time';
    }
    if (form.title.trim().length < 3) {
      nextErrors.title = 'Request title must be at least 3 characters';
    }
    if (form.purpose.trim().length < 5) {
      nextErrors.purpose = 'Please describe the academic purpose (at least 5 characters)';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      const payload = {
        room_id: activeRoom.id,
        booking_date: form.booking_date,
        start_time: form.start_time,
        end_time: form.end_time,
        title: form.title.trim(),
        purpose: form.purpose.trim(),
        requested_equipment: form.requested_equipment,
        recurrence_type: form.recurrence_type,
      };
      if (form.recurrence_type === 'WEEKLY') {
        payload.occurrences = Number(form.occurrences);
      }

      const res = await api.post('/bookings', payload);
      const count = res.data.data.bookings?.length || 1;
      toast.success(
        count > 1
          ? `Submitted ${count} weekly booking requests for review`
          : 'Booking request submitted for review'
      );
      if (onBooked) onBooked();
      onClose();
    } catch (err) {
      const msg = err.response?.data?.message || 'Unable to submit booking request';
      toast.error(msg);
      if (err.response?.data?.errors) {
        setErrors(err.response.data.errors);
      }
      if (Array.isArray(err.response?.data?.alternatives)) {
        setAlternatives(err.response.data.alternatives);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-modal w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between sticky top-0 bg-white/95 backdrop-blur-xs z-10">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200/70 flex items-center justify-center">
              <CalendarPlus className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Request Room Booking</h2>
              <p className="text-xs text-slate-500">
                Submit single or recurring schedule requests for review
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            aria-label="Close booking modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Room Summary + Policy Pill */}
          <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200/70 px-2 py-0.5 rounded-md">
                  {activeRoom.room_number}
                </span>
                <h3 className="font-bold text-sm text-slate-900">{activeRoom.name}</h3>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 mt-2">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  {activeRoom.building}, {activeRoom.floor}
                </span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  {activeRoom.capacity} seats
                </span>
              </div>
            </div>
            <div className="flex flex-col sm:items-end gap-1.5">
              <RoomTypeBadge type={activeRoom.type} />
              {policy && (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-500" />
                  Max {Math.round(policy.max_duration_minutes / 60)}h · {policy.max_pending_per_user} pending
                </span>
              )}
            </div>
          </div>

          {/* Live Availability Strip */}
          <div className="border border-slate-200/80 rounded-xl p-4 bg-white">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                Approved Schedule · <span className="font-mono">{form.booking_date}</span>
              </span>
              {durationLabel && (
                <span className="text-[11px] font-mono font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200/70">
                  Duration: {durationLabel}
                </span>
              )}
            </div>

            {loadingSlots ? (
              <div className="h-9 rounded-lg bg-slate-100 animate-pulse" />
            ) : bookedSlots.length === 0 ? (
              <p className="text-xs text-emerald-700 bg-emerald-50/80 border border-emerald-200/80 rounded-lg px-3 py-2 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                No approved bookings on this date yet. All time windows are open.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {bookedSlots.map((slot) => (
                  <span
                    key={slot.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200/80 text-xs font-mono font-medium tabular-nums"
                  >
                    <Clock className="w-3 h-3 text-rose-500" />
                    {slot.start_time.slice(0, 5)} – {slot.end_time.slice(0, 5)}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Conflict Warning + Smart Alternative Room Suggestions */}
          {(hasLiveOverlap || alternatives.length > 0) && (
            <div className="rounded-xl bg-amber-50/90 border border-amber-200 p-4 space-y-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Selected time overlaps an approved slot</p>
                  <p className="text-amber-800 mt-0.5">
                    {alternatives.length > 0
                      ? 'Switch to one of these free alternative spaces for the same window:'
                      : 'Adjust your time window or pick another room from the directory.'}
                  </p>
                </div>
              </div>

              {alternatives.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {alternatives.map((alt) => (
                    <button
                      key={alt.id}
                      type="button"
                      onClick={() => {
                        setActiveRoom(alt);
                        setAlternatives([]);
                        toast.success(`Switched to ${alt.room_number}`);
                      }}
                      className="text-left p-2.5 rounded-xl bg-white border border-amber-200 hover:border-indigo-400 hover:bg-indigo-50/30 transition-all group"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-mono font-semibold text-indigo-700">
                          {alt.room_number}
                        </span>
                        <ArrowRightLeft className="w-3 h-3 text-slate-400 group-hover:text-indigo-600" />
                      </div>
                      <p className="text-xs font-semibold text-slate-900 truncate mt-0.5">
                        {alt.name}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {alt.capacity} seats · {alt.building}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Date
                </label>
                <input
                  type="date"
                  min={getTodayDate()}
                  value={form.booking_date}
                  onChange={(e) => setForm({ ...form, booking_date: e.target.value })}
                  className={`w-full px-3 py-2 rounded-xl border font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 ${
                    errors.booking_date ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                  }`}
                />
                {errors.booking_date && (
                  <p className="mt-1 text-xs text-rose-600">{errors.booking_date}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Start Time
                </label>
                <input
                  type="time"
                  value={form.start_time}
                  onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                  className={`w-full px-3 py-2 rounded-xl border font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 ${
                    errors.start_time ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                  }`}
                />
                {errors.start_time && (
                  <p className="mt-1 text-xs text-rose-600">{errors.start_time}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  End Time
                </label>
                <input
                  type="time"
                  value={form.end_time}
                  onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                  className={`w-full px-3 py-2 rounded-xl border font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 ${
                    errors.end_time ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                  }`}
                />
                {errors.end_time && (
                  <p className="mt-1 text-xs text-rose-600">{errors.end_time}</p>
                )}
              </div>
            </div>

            {/* Recurring Weekly Series Toggle */}
            <div className="rounded-xl bg-slate-50/80 border border-slate-200/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.recurrence_type === 'WEEKLY'}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      recurrence_type: e.target.checked ? 'WEEKLY' : 'NONE',
                    }))
                  }
                  className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-800">
                  <Repeat className="w-4 h-4 text-indigo-600" />
                  Repeat weekly
                </span>
              </label>

              {form.recurrence_type === 'WEEKLY' && (
                <div className="flex items-center gap-2.5 text-xs">
                  <label htmlFor="occurrences" className="font-medium text-slate-600">
                    Weeks:
                  </label>
                  <select
                    id="occurrences"
                    value={form.occurrences}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, occurrences: Number(e.target.value) }))
                    }
                    className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                  >
                    {Array.from({ length: 11 }, (_, idx) => idx + 2).map((n) => (
                      <option key={n} value={n}>
                        {n} weeks
                      </option>
                    ))}
                  </select>
                  {seriesEndDate && (
                    <span className="font-mono text-slate-500">
                      until {seriesEndDate}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Session / Event Title
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., Robotics Club Weekly Workshop"
                className={`w-full px-3.5 py-2 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 ${
                  errors.title ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                }`}
              />
              {errors.title && <p className="mt-1 text-xs text-rose-600">{errors.title}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Academic Purpose
              </label>
              <textarea
                rows={3}
                value={form.purpose}
                onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                placeholder="Describe course, lab practical, or seminar requirements..."
                className={`w-full px-3.5 py-2 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 ${
                  errors.purpose ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                }`}
              />
              {errors.purpose && (
                <p className="mt-1 text-xs text-rose-600">{errors.purpose}</p>
              )}
            </div>

            {/* Optional Equipment Requests */}
            <div>
              <p className="text-sm font-medium text-slate-700 mb-2 flex items-center gap-1.5">
                <Package className="w-4 h-4 text-slate-400" />
                Equipment &amp; Setup Needed{' '}
                <span className="text-xs text-slate-400 font-normal">(optional)</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {EQUIPMENT_PRESETS.map((item) => {
                  const selected = form.requested_equipment.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleEquipment(item)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                        selected
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 flex items-center justify-end gap-2.5 border-t border-slate-100">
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
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold shadow-xs"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {form.recurrence_type === 'WEEKLY'
                  ? `Submit ${form.occurrences} Requests`
                  : 'Submit Request'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
