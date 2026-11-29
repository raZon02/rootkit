import { useEffect, useState } from 'react';
import { X, Calendar, Clock, MapPin, Users, Loader2, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { RoomTypeBadge } from './StatusBadge';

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

export default function BookingRequestModal({ isOpen, room, initialDate, onClose, onBooked }) {
  const [form, setForm] = useState({
    booking_date: initialDate || getTodayDate(),
    start_time: '09:00',
    end_time: '10:30',
    title: '',
    purpose: '',
  });
  const [bookedSlots, setBookedSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen || !room) return;
    setErrors({});
    setForm((prev) => ({
      ...prev,
      booking_date: initialDate || getTodayDate(),
      title: '',
      purpose: '',
    }));
  }, [isOpen, room, initialDate]);

  useEffect(() => {
    if (!isOpen || !room || !form.booking_date) return;
    let active = true;

    async function fetchAvailability() {
      setLoadingSlots(true);
      try {
        const res = await api.get(
          `/rooms/${room.id}/availability?date=${encodeURIComponent(form.booking_date)}`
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
  }, [isOpen, room, form.booking_date]);

  if (!isOpen || !room) return null;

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
      await api.post('/bookings', {
        room_id: room.id,
        booking_date: form.booking_date,
        start_time: form.start_time,
        end_time: form.end_time,
        title: form.title.trim(),
        purpose: form.purpose.trim(),
      });
      toast.success('Booking request submitted for approval');
      if (onBooked) onBooked();
      onClose();
    } catch (err) {
      const msg = err.response?.data?.message || 'Unable to submit booking request';
      toast.error(msg);
      if (err.response?.data?.errors) {
        setErrors(err.response.data.errors);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-lg w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Request Room Booking</h2>
            <p className="text-xs text-slate-500">
              Submit a schedule request for staff/admin review
            </p>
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
          {/* Selected room summary */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-slate-900">
                  {room.name} ({room.room_number})
                </h3>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 mt-1">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    {room.building}, {room.floor}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    {room.capacity} seats
                  </span>
                </div>
              </div>
              <RoomTypeBadge type={room.type} />
            </div>
          </div>

          {/* Live booked slots list for chosen date */}
          <div className="border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                Approved Slots on {form.booking_date}
              </span>
            </div>
            {loadingSlots ? (
              <div className="h-8 rounded-lg bg-slate-100 animate-pulse" />
            ) : bookedSlots.length === 0 ? (
              <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                No approved bookings on this date yet. All slots are currently open.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {bookedSlots.map((slot) => (
                  <span
                    key={slot.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs font-medium"
                  >
                    <Clock className="w-3 h-3" />
                    {slot.start_time.slice(0, 5)} – {slot.end_time.slice(0, 5)}
                  </span>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  min={getTodayDate()}
                  value={form.booking_date}
                  onChange={(e) => setForm({ ...form, booking_date: e.target.value })}
                  className={`w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                    errors.booking_date ? 'border-rose-400' : 'border-slate-300'
                  }`}
                />
                {errors.booking_date && (
                  <p className="mt-1 text-xs text-rose-600">{errors.booking_date}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Start Time
                </label>
                <input
                  type="time"
                  value={form.start_time}
                  onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                  className={`w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                    errors.start_time ? 'border-rose-400' : 'border-slate-300'
                  }`}
                />
                {errors.start_time && (
                  <p className="mt-1 text-xs text-rose-600">{errors.start_time}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  End Time
                </label>
                <input
                  type="time"
                  value={form.end_time}
                  onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                  className={`w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                    errors.end_time ? 'border-rose-400' : 'border-slate-300'
                  }`}
                />
                {errors.end_time && (
                  <p className="mt-1 text-xs text-rose-600">{errors.end_time}</p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Event / Session Title
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., Robotics Club Weekly Workshop"
                className={`w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                  errors.title ? 'border-rose-400' : 'border-slate-300'
                }`}
              />
              {errors.title && <p className="mt-1 text-xs text-rose-600">{errors.title}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Academic Purpose
              </label>
              <textarea
                rows={3}
                value={form.purpose}
                onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                placeholder="Explain course, club activity, lab work, or seminar details..."
                className={`w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                  errors.purpose ? 'border-rose-400' : 'border-slate-300'
                }`}
              />
              {errors.purpose && (
                <p className="mt-1 text-xs text-rose-600">{errors.purpose}</p>
              )}
            </div>

            <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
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
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Submit Request
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
