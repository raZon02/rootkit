import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  CalendarPlus,
  Building2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import DashboardLayout from '../components/DashboardLayout';
import { RoomTypeBadge } from '../components/StatusBadge';
import BookingRequestModal from '../components/BookingRequestModal';

const ROOM_TYPE_FILTERS = [
  { label: 'All Room Types', value: '' },
  { label: 'Classroom', value: 'CLASSROOM' },
  { label: 'Lab', value: 'LAB' },
  { label: 'Seminar Room', value: 'SEMINAR_ROOM' },
];

function formatLocalDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseLocalDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(dateStr, delta) {
  const dt = parseLocalDate(dateStr);
  dt.setDate(dt.getDate() + delta);
  return formatLocalDate(dt);
}

function getMondayOfWeek(dateStr) {
  const dt = parseLocalDate(dateStr);
  const day = dt.getDay(); // 0 = Sun, 1 = Mon ...
  const diff = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diff);
  return formatLocalDate(dt);
}

function formatReadableDay(dateStr) {
  const dt = parseLocalDate(dateStr);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function formatTimeShort(timeStr) {
  return String(timeStr || '').slice(0, 5);
}

export default function SchedulePage() {
  const { user } = useAuth();
  const isStudent = user?.role === 'STUDENT';

  const [viewMode, setViewMode] = useState('WEEK'); // 'DAY' | 'WEEK'
  const [selectedDate, setSelectedDate] = useState(() => formatLocalDate(new Date()));
  const [roomType, setRoomType] = useState('');
  const [roomId, setRoomId] = useState('');
  const [rooms, setRooms] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [bookingRoom, setBookingRoom] = useState(null);

  const dateRange = useMemo(() => {
    if (viewMode === 'DAY') {
      return { startDate: selectedDate, endDate: selectedDate };
    }
    const monday = getMondayOfWeek(selectedDate);
    return { startDate: monday, endDate: addDays(monday, 6) };
  }, [viewMode, selectedDate]);

  const weekDays = useMemo(() => {
    if (viewMode === 'DAY') return [selectedDate];
    return Array.from({ length: 7 }, (_, i) => addDays(dateRange.startDate, i));
  }, [viewMode, selectedDate, dateRange.startDate]);

  useEffect(() => {
    let active = true;
    async function loadRooms() {
      try {
        const res = await api.get('/rooms');
        if (active) setRooms(res.data.data.rooms || []);
      } catch (_err) {
        if (active) setRooms([]);
      }
    }
    loadRooms();
    return () => {
      active = false;
    };
  }, []);

  const fetchSchedule = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
      };
      if (roomType) params.roomType = roomType;
      if (roomId) params.roomId = roomId;

      const res = await api.get('/bookings/schedule', { params });
      setBookings(res.data.data.bookings || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load room schedule');
    } finally {
      setLoading(false);
    }
  }, [dateRange.startDate, dateRange.endDate, roomType, roomId]);

  useEffect(() => {
    fetchSchedule();
  }, [fetchSchedule]);

  const filteredRooms = useMemo(() => {
    return rooms.filter((r) => {
      if (roomType && r.type !== roomType) return false;
      if (roomId && r.id !== roomId) return false;
      return true;
    });
  }, [rooms, roomType, roomId]);

  const bookingsByDate = useMemo(() => {
    const map = new Map();
    for (const day of weekDays) {
      map.set(day, []);
    }
    for (const item of bookings) {
      if (!map.has(item.booking_date)) {
        map.set(item.booking_date, []);
      }
      map.get(item.booking_date).push(item);
    }
    return map;
  }, [bookings, weekDays]);

  const bookingsByRoomOnSelectedDay = useMemo(() => {
    const map = new Map();
    for (const item of bookings) {
      if (item.booking_date !== selectedDate) continue;
      if (!map.has(item.room_id)) map.set(item.room_id, []);
      map.get(item.room_id).push(item);
    }
    return map;
  }, [bookings, selectedDate]);

  function shiftDate(direction) {
    const delta = viewMode === 'DAY' ? direction : direction * 7;
    setSelectedDate((prev) => addDays(prev, delta));
  }

  return (
    <DashboardLayout title="Room Schedule">
      <div className="space-y-6">
        {/* Header & View Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Daily &amp; Weekly Schedule</h2>
            <p className="text-sm text-slate-600">
              Inspect confirmed room reservations across campus spaces by day or week.
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 self-start">
            <button
              type="button"
              onClick={() => setViewMode('DAY')}
              className={`px-3.5 py-1.5 rounded-md text-sm font-semibold transition-colors ${
                viewMode === 'DAY'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daily View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('WEEK')}
              className={`px-3.5 py-1.5 rounded-md text-sm font-semibold transition-colors ${
                viewMode === 'WEEK'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Weekly View
            </button>
          </div>
        </div>

        {/* Navigation & Filters */}
        <section className="bg-white border border-slate-200 rounded-xl shadow-xs p-4 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => shiftDate(-1)}
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                aria-label={viewMode === 'DAY' ? 'Previous day' : 'Previous week'}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(formatLocalDate(new Date()))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => shiftDate(1)}
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                aria-label={viewMode === 'DAY' ? 'Next day' : 'Next week'}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <span className="text-sm font-semibold text-slate-800 ml-1">
                {viewMode === 'DAY'
                  ? formatReadableDay(dateRange.startDate)
                  : `${formatReadableDay(dateRange.startDate)} – ${formatReadableDay(dateRange.endDate)}`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                aria-label="Select schedule date"
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />

              <select
                value={roomType}
                onChange={(e) => {
                  setRoomType(e.target.value);
                  setRoomId('');
                }}
                aria-label="Filter by room type"
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {ROOM_TYPE_FILTERS.map((opt) => (
                  <option key={opt.label} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                aria-label="Filter by specific room"
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">All Rooms</option>
                {rooms
                  .filter((r) => !roomType || r.type === roomType)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.room_number} — {r.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>
        </section>

        {/* Schedule Content */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white border border-slate-200 rounded-xl p-5 h-36 animate-pulse"
              >
                <div className="h-4 w-1/2 bg-slate-200 rounded mb-3" />
                <div className="h-16 bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        ) : viewMode === 'DAY' ? (
          filteredRooms.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-12 text-center">
              <div className="mx-auto w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
                <Building2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">No matching rooms</h3>
              <p className="text-sm text-slate-500 mt-1">
                Adjust your room or room type filters to inspect daily availability.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredRooms.map((room) => {
                const slots = bookingsByRoomOnSelectedDay.get(room.id) || [];
                const isMaintenance = room.status === 'MAINTENANCE';

                return (
                  <article
                    key={room.id}
                    className="bg-white border border-slate-200 rounded-xl shadow-xs p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-indigo-600 uppercase">
                              {room.room_number}
                            </span>
                            <RoomTypeBadge type={room.type} />
                          </div>
                          <h3 className="text-base font-bold text-slate-900 mt-1">
                            {room.name}
                          </h3>
                          <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3.5 h-3.5" />
                            {room.building}, {room.floor} · {room.capacity} seats
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                            isMaintenance
                              ? 'bg-rose-100 text-rose-800 border-rose-200'
                              : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                          }`}
                        >
                          {isMaintenance ? 'Maintenance' : 'Active'}
                        </span>
                      </div>

                      {slots.length === 0 ? (
                        <div className="rounded-lg bg-emerald-50/60 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                          No approved bookings on {selectedDate}. All time slots are currently open.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {slots.map((slot) => (
                            <div
                              key={slot.id}
                              className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900 truncate">
                                  {slot.title}
                                </p>
                              </div>
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-md shrink-0">
                                <Clock className="w-3.5 h-3.5" />
                                {formatTimeShort(slot.start_time)} – {formatTimeShort(slot.end_time)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {isStudent && (
                      <div className="pt-3 border-t border-slate-100">
                        <button
                          type="button"
                          disabled={isMaintenance}
                          onClick={() => setBookingRoom(room)}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-semibold transition-colors"
                        >
                          <CalendarPlus className="w-4 h-4" />
                          {isMaintenance ? 'Under Maintenance' : `Request Slot on ${selectedDate}`}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )
        ) : (
          /* Weekly View */
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-3">
            {weekDays.map((day) => {
              const dayBookings = bookingsByDate.get(day) || [];
              const isToday = day === formatLocalDate(new Date());
              const isSelected = day === selectedDate;

              return (
                <section
                  key={day}
                  className={`bg-white border rounded-xl shadow-xs flex flex-col min-h-[220px] ${
                    isToday
                      ? 'border-indigo-400 ring-1 ring-indigo-200'
                      : isSelected
                        ? 'border-slate-400'
                        : 'border-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDate(day);
                      setViewMode('DAY');
                    }}
                    className={`px-3.5 py-2.5 border-b text-left flex items-center justify-between transition-colors rounded-t-xl ${
                      isToday
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
                        : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide">
                        {parseLocalDate(day).toLocaleDateString('en-US', { weekday: 'short' })}
                      </p>
                      <p className="text-xs text-slate-500">{day}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white border border-slate-200 text-slate-700">
                      {dayBookings.length}
                    </span>
                  </button>

                  <div className="p-2.5 space-y-2 flex-1">
                    {dayBookings.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center py-6 text-slate-400">
                        <CalendarDays className="w-5 h-5 mb-1 opacity-60" />
                        <p className="text-xs">No reservations</p>
                      </div>
                    ) : (
                      dayBookings.map((slot) => (
                        <div
                          key={slot.id}
                          className="rounded-lg border border-indigo-100 bg-indigo-50/60 p-2.5 space-y-1"
                        >
                          <p className="text-[11px] font-bold text-indigo-700">
                            {formatTimeShort(slot.start_time)} – {formatTimeShort(slot.end_time)}
                          </p>
                          <p className="text-xs font-semibold text-slate-900 line-clamp-2">
                            {slot.title}
                          </p>
                          <p className="text-[11px] text-slate-600 truncate">
                            {slot.room?.room_number} · {slot.room?.name}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      <BookingRequestModal
        isOpen={Boolean(bookingRoom)}
        room={bookingRoom}
        initialDate={selectedDate}
        onClose={() => setBookingRoom(null)}
        onBooked={fetchSchedule}
      />
    </DashboardLayout>
  );
}
