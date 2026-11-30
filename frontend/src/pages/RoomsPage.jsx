import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  MapPin,
  Users,
  Search,
  Plus,
  Pencil,
  Wrench,
  CheckCircle2,
  Trash2,
  CalendarPlus,
  RotateCcw,
  Clock,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import DashboardLayout from '../components/DashboardLayout';
import { RoomTypeBadge } from '../components/StatusBadge';
import RoomFormModal from '../components/RoomFormModal';
import BookingRequestModal from '../components/BookingRequestModal';
import ConfirmDialog from '../components/ConfirmDialog';

const TYPE_FILTERS = [
  { label: 'All Spaces', value: '' },
  { label: 'Classrooms', value: 'CLASSROOM' },
  { label: 'Labs', value: 'LAB' },
  { label: 'Seminar Rooms', value: 'SEMINAR_ROOM' },
];

const STATUS_OPTIONS = [
  { label: 'All Statuses', value: '' },
  { label: 'Active Only', value: 'ACTIVE' },
  { label: 'Maintenance Only', value: 'MAINTENANCE' },
];

const TYPE_ACCENT = {
  CLASSROOM: 'bg-sky-500',
  LAB: 'bg-violet-500',
  SEMINAR_ROOM: 'bg-amber-500',
};

function getTodayDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function RoomsPage() {
  const { user } = useAuth();
  const canManageRooms = user?.role === 'STAFF' || user?.role === 'ADMIN';

  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    type: '',
    status: '',
    search: '',
    minCapacity: '',
    date: getTodayDate(),
    startTime: '',
    endTime: '',
  });

  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState(null);
  const [bookingRoom, setBookingRoom] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const isTimeWindowValid =
    Boolean(filters.date && filters.startTime && filters.endTime) &&
    filters.startTime < filters.endTime;

  const hasInvalidTimeRange =
    Boolean(filters.startTime && filters.endTime) && filters.startTime >= filters.endTime;

  const fetchRooms = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (filters.type) params.type = filters.type;
      if (filters.status) params.status = filters.status;
      if (filters.search.trim()) params.search = filters.search.trim();
      if (filters.minCapacity) params.minCapacity = filters.minCapacity;

      if (isTimeWindowValid) {
        params.date = filters.date;
        params.startTime = filters.startTime;
        params.endTime = filters.endTime;
      }

      const res = await api.get('/rooms', { params });
      setRooms(res.data.data.rooms || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load rooms');
    } finally {
      setLoading(false);
    }
  }, [
    filters.type,
    filters.status,
    filters.search,
    filters.minCapacity,
    filters.date,
    filters.startTime,
    filters.endTime,
    isTimeWindowValid,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchRooms();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchRooms]);

  async function handleToggleStatus(room) {
    setBusyId(room.id);
    try {
      const res = await api.patch(`/rooms/${room.id}/toggle-status`);
      const updated = res.data.data.room;
      setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      toast.success(`${updated.room_number} marked ${updated.status}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to update room status');
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await api.delete(`/rooms/${deleteTarget.id}`);
      setRooms((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      toast.success(`Removed ${deleteTarget.room_number}`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to delete room');
    } finally {
      setBusyId(null);
    }
  }

  function resetFilters() {
    setFilters((prev) => ({
      ...prev,
      type: '',
      status: '',
      search: '',
      minCapacity: '',
      startTime: '',
      endTime: '',
    }));
  }

  const hasActiveFilters = Boolean(
    filters.type ||
      filters.status ||
      filters.search.trim() ||
      filters.minCapacity ||
      filters.startTime ||
      filters.endTime
  );

  return (
    <DashboardLayout
      title={canManageRooms ? 'Rooms & Schedule' : 'Browse Rooms'}
      subtitle={
        canManageRooms
          ? 'Manage campus inventory, capacities, and maintenance availability'
          : 'Filter by time window to discover free spaces across campus'
      }
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              Campus Room Directory
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              {loading
                ? 'Loading campus inventory...'
                : `Showing ${rooms.length} ${rooms.length === 1 ? 'space' : 'spaces'}${
                    isTimeWindowValid ? ` free on ${filters.date}` : ''
                  }`}
            </p>
          </div>
          {canManageRooms && (
            <button
              type="button"
              onClick={() => {
                setEditingRoom(null);
                setRoomModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Space
            </button>
          )}
        </div>

        {/* Filter Toolbar */}
        <section className="bg-white border border-slate-200/80 rounded-2xl shadow-card p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5 bg-slate-100/80 p-1 rounded-xl border border-slate-200/60">
              {TYPE_FILTERS.map((item) => {
                const active = filters.type === item.value;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setFilters((prev) => ({ ...prev, type: item.value }))}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {hasActiveFilters && (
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
                placeholder="Search name, code, building..."
                className="w-full pl-10 pr-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <input
              type="number"
              min="1"
              value={filters.minCapacity}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, minCapacity: e.target.value }))
              }
              placeholder="Minimum capacity (seats)"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />

            <select
              value={filters.status}
              onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))}
              disabled={isTimeWindowValid}
              aria-label="Filter by availability status"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.label} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Desired Time Window Filter */}
          <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <Clock className="w-4 h-4 text-indigo-600" />
              <span>Filter by Free Time Slot:</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1 max-w-2xl">
              <input
                type="date"
                value={filters.date}
                onChange={(e) => setFilters((prev) => ({ ...prev, date: e.target.value }))}
                aria-label="Availability date"
                className="w-full px-3 py-1.5 rounded-xl border border-slate-300 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
              <input
                type="time"
                value={filters.startTime}
                onChange={(e) => setFilters((prev) => ({ ...prev, startTime: e.target.value }))}
                aria-label="Desired start time"
                className="w-full px-3 py-1.5 rounded-xl border border-slate-300 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
              <input
                type="time"
                value={filters.endTime}
                onChange={(e) => setFilters((prev) => ({ ...prev, endTime: e.target.value }))}
                aria-label="Desired end time"
                className="w-full px-3 py-1.5 rounded-xl border border-slate-300 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            {isTimeWindowValid ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-xs font-semibold shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Free {filters.startTime}–{filters.endTime}
              </span>
            ) : hasInvalidTimeRange ? (
              <span className="text-xs font-medium text-rose-600 shrink-0">
                End time must be after start time
              </span>
            ) : (
              <span className="text-xs text-slate-400 shrink-0">
                Pick start &amp; end time to show only free rooms
              </span>
            )}
          </div>
        </section>

        {/* Room Cards Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-4 animate-pulse"
              >
                <div className="h-5 w-2/3 bg-slate-200 rounded" />
                <div className="h-4 w-1/2 bg-slate-100 rounded" />
                <div className="h-16 bg-slate-100 rounded-xl" />
                <div className="h-9 bg-slate-200 rounded-xl" />
              </div>
            ))}
          </div>
        ) : rooms.length === 0 ? (
          <div className="bg-white border border-slate-200/80 rounded-2xl shadow-card p-12 text-center">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
              <Building2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">No matching spaces</h3>
            <p className="text-sm text-slate-500 mt-1 mb-5">
              {hasActiveFilters
                ? 'No rooms match your active filters or selected free time window.'
                : 'No academic rooms have been registered in the directory yet.'}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Reset Filters
              </button>
            ) : canManageRooms ? (
              <button
                type="button"
                onClick={() => {
                  setEditingRoom(null);
                  setRoomModalOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
              >
                <Plus className="w-4 h-4" />
                Add First Space
              </button>
            ) : null}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {rooms.map((room) => {
              const isMaintenance = room.status === 'MAINTENANCE';
              const isBusy = busyId === room.id;
              const amenities = Array.isArray(room.amenities) ? room.amenities : [];
              const visibleAmenities = amenities.slice(0, 4);
              const extraCount = amenities.length - visibleAmenities.length;

              return (
                <article
                  key={room.id}
                  className="bg-white border border-slate-200/80 rounded-2xl shadow-card hover:shadow-card-hover transition-all overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className={`h-1 w-full ${TYPE_ACCENT[room.type] || 'bg-indigo-500'}`} />
                    <div className="p-5 space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="inline-block text-[11px] font-mono font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200/70 px-2 py-0.5 rounded-md uppercase tracking-wide">
                            {room.room_number}
                          </span>
                          <h3 className="text-base font-bold text-slate-900 mt-2 truncate">
                            {room.name}
                          </h3>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border shrink-0 ${
                            isMaintenance
                              ? 'bg-rose-50 text-rose-700 border-rose-200/80'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isMaintenance ? 'bg-rose-500' : 'bg-emerald-500'
                            }`}
                          />
                          {isMaintenance ? 'Maintenance' : 'Active'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600">
                        <RoomTypeBadge type={room.type} />
                        <span className="inline-flex items-center gap-1 font-medium tabular-nums">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          {room.capacity} seats
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium truncate">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {room.building}, {room.floor}
                        </span>
                      </div>

                      {visibleAmenities.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {visibleAmenities.map((amenity) => (
                            <span
                              key={amenity}
                              className="px-2 py-0.5 rounded-md bg-slate-100/90 text-slate-700 border border-slate-200/60 text-[11px] font-medium"
                            >
                              {amenity}
                            </span>
                          ))}
                          {extraCount > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-50 text-slate-500 border border-slate-200/60 text-[11px] font-medium">
                              +{extraCount} more
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between gap-2">
                    {!canManageRooms ? (
                      <button
                        type="button"
                        disabled={isMaintenance}
                        onClick={() => setBookingRoom(room)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-semibold transition-colors"
                      >
                        <CalendarPlus className="w-4 h-4" />
                        {isMaintenance ? 'Under Maintenance' : 'Request Booking'}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRoom(room);
                            setRoomModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleStatus(room)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
                        >
                          {isMaintenance ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              Activate
                            </>
                          ) : (
                            <>
                              <Wrench className="w-3.5 h-3.5 text-amber-600" />
                              Maintenance
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setDeleteTarget(room)}
                          className="inline-flex items-center justify-center p-2 rounded-xl border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 disabled:opacity-50 transition-colors"
                          aria-label={`Delete ${room.room_number}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <RoomFormModal
        isOpen={roomModalOpen}
        initialRoom={editingRoom}
        onClose={() => setRoomModalOpen(false)}
        onSaved={fetchRooms}
      />

      <BookingRequestModal
        isOpen={Boolean(bookingRoom)}
        room={bookingRoom}
        initialDate={filters.date}
        initialStartTime={isTimeWindowValid ? filters.startTime : ''}
        initialEndTime={isTimeWindowValid ? filters.endTime : ''}
        onClose={() => setBookingRoom(null)}
        onBooked={fetchRooms}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete ${deleteTarget.room_number}?` : 'Delete room?'}
        description={
          deleteTarget
            ? `This will permanently remove "${deleteTarget.name}" (${deleteTarget.room_number}) from the campus directory.`
            : ''
        }
        confirmLabel="Delete Room"
        cancelLabel="Cancel"
        loading={Boolean(deleteTarget && busyId === deleteTarget.id)}
        onClose={() => {
          if (!busyId) setDeleteTarget(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </DashboardLayout>
  );
}
