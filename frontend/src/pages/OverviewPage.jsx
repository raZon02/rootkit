import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Clock,
  CheckCircle2,
  XCircle,
  ArrowRight,
  CalendarDays,
  Layers,
  Wrench,
} from 'lucide-react';
import api from '../api/axios';
import DashboardLayout from '../components/DashboardLayout';
import { useAuth } from '../context/AuthContext';
import { RoleBadge, RoomTypeBadge, StatusBadge } from '../components/StatusBadge';
import { DateTile, UserAvatar } from '../components/BookingVisuals';

export default function OverviewPage() {
  const { user } = useAuth();
  const [rooms, setRooms] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  const isStudent = user?.role === 'STUDENT';
  const isReviewer = user?.role === 'STAFF' || user?.role === 'ADMIN';

  useEffect(() => {
    let active = true;
    async function loadDashboard() {
      setLoading(true);
      try {
        const roomsPromise = api.get('/rooms');
        const bookingsPromise = isStudent
          ? api.get('/bookings/my-requests')
          : isReviewer
            ? api.get('/bookings')
            : Promise.resolve(null);

        const [roomsRes, bookingsRes] = await Promise.all([roomsPromise, bookingsPromise]);
        if (!active) return;

        setRooms(roomsRes.data.data.rooms || []);
        setBookings(bookingsRes ? bookingsRes.data.data.bookings || [] : []);
      } catch (_err) {
        if (active) {
          setRooms([]);
          setBookings([]);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadDashboard();
    return () => {
      active = false;
    };
  }, [isStudent, isReviewer]);

  const stats = useMemo(() => {
    const pending = bookings.filter((b) => b.status === 'PENDING').length;
    const approved = bookings.filter((b) => b.status === 'APPROVED').length;
    const closed = bookings.filter(
      (b) => b.status === 'REJECTED' || b.status === 'CANCELLED'
    ).length;

    const activeRooms = rooms.filter((r) => r.status === 'ACTIVE').length;
    const maintenanceRooms = rooms.filter((r) => r.status === 'MAINTENANCE').length;

    const byType = {
      CLASSROOM: rooms.filter((r) => r.type === 'CLASSROOM').length,
      LAB: rooms.filter((r) => r.type === 'LAB').length,
      SEMINAR_ROOM: rooms.filter((r) => r.type === 'SEMINAR_ROOM').length,
    };

    return {
      totalRooms: rooms.length,
      activeRooms,
      maintenanceRooms,
      byType,
      pending,
      approved,
      closed,
    };
  }, [rooms, bookings]);

  const recentBookings = useMemo(() => bookings.slice(0, 5), [bookings]);

  const kpis = [
    {
      label: 'Total Spaces',
      value: loading ? '—' : String(stats.totalRooms),
      helper: `${stats.activeRooms} active · ${stats.maintenanceRooms} maintenance`,
      icon: Building2,
      iconStyle: 'text-indigo-600 bg-indigo-50 border-indigo-200/70',
    },
    {
      label: 'Pending Requests',
      value: loading ? '—' : String(stats.pending),
      helper: isStudent ? 'Awaiting staff review' : 'Requests in review queue',
      icon: Clock,
      iconStyle: 'text-amber-600 bg-amber-50 border-amber-200/70',
    },
    {
      label: 'Approved Bookings',
      value: loading ? '—' : String(stats.approved),
      helper: isStudent ? 'Confirmed schedules' : 'Confirmed campus bookings',
      icon: CheckCircle2,
      iconStyle: 'text-emerald-600 bg-emerald-50 border-emerald-200/70',
    },
    {
      label: 'Rejected / Cancelled',
      value: loading ? '—' : String(stats.closed),
      helper: 'Closed booking requests',
      icon: XCircle,
      iconStyle: 'text-rose-600 bg-rose-50 border-rose-200/70',
    },
  ];

  const typeRows = [
    { label: 'Classrooms', count: stats.byType.CLASSROOM, bar: 'bg-sky-500' },
    { label: 'Laboratories', count: stats.byType.LAB, bar: 'bg-violet-500' },
    { label: 'Seminar Rooms', count: stats.byType.SEMINAR_ROOM, bar: 'bg-amber-500' },
  ];

  return (
    <DashboardLayout
      title="Overview"
      subtitle="Campus space availability and booking pipeline"
      pendingCount={isReviewer && !loading ? stats.pending : undefined}
    >
      <div className="space-y-6">
        {/* Executive Greeting Card */}
        <section className="bg-white border border-slate-200/80 rounded-2xl shadow-card p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div className="flex items-center gap-4">
            <UserAvatar name={user?.name} size="lg" />
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  Welcome back, {user?.name}
                </h2>
                <RoleBadge role={user?.role} />
              </div>
              <p className="text-sm text-slate-500 mt-1">
                <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md mr-2">
                  {user?.student_or_staff_id}
                </span>
                {user?.email}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/rooms"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-xs transition-colors"
            >
              {isReviewer ? 'Manage Rooms' : 'Browse Rooms'}
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/schedule"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
            >
              Room Schedule
            </Link>
            {isStudent && (
              <Link
                to="/my-bookings"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
              >
                My Bookings
              </Link>
            )}
            {isReviewer && (
              <Link
                to="/approvals"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
              >
                Review Queue
              </Link>
            )}
            {user?.role === 'ADMIN' && (
              <Link
                to="/users"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
              >
                User Directory
              </Link>
            )}
          </div>
        </section>

        {/* KPI Grid */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {kpis.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="bg-white border border-slate-200/80 rounded-2xl shadow-card p-5 flex items-start justify-between gap-4"
              >
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {card.label}
                  </p>
                  <p className="text-3xl font-bold font-display text-slate-900 mt-2 tabular-nums">
                    {card.value}
                  </p>
                  <p className="text-xs text-slate-500 mt-1.5">{card.helper}</p>
                </div>
                <div className={`p-2.5 rounded-xl border ${card.iconStyle}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
            );
          })}
        </section>

        {/* 2-Column Workspace Grid */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Recent Bookings Feed */}
          <div className="lg:col-span-8 bg-white border border-slate-200/80 rounded-2xl shadow-card overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CalendarDays className="w-4 h-4 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900">
                  {isStudent ? 'Recent Booking Requests' : 'Latest Approval Pipeline'}
                </h3>
              </div>
              <Link
                to={isStudent ? '/my-bookings' : '/approvals'}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
              >
                View all
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="p-6 space-y-3">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="h-16 rounded-xl bg-slate-100 animate-pulse" />
                ))}
              </div>
            ) : recentBookings.length === 0 ? (
              <div className="p-10 text-center my-auto">
                <p className="text-sm font-semibold text-slate-900">No booking activity yet</p>
                <p className="text-xs text-slate-500 mt-1 mb-4">
                  {isStudent
                    ? 'Select a classroom, lab, or seminar room to submit your first request.'
                    : 'Incoming student room requests will appear here as they are submitted.'}
                </p>
                <Link
                  to="/rooms"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                >
                  Explore Rooms
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentBookings.map((item) => (
                  <div
                    key={item.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <DateTile dateStr={item.booking_date} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {item.title}
                          </p>
                          {item.room && (
                            <span className="text-xs font-mono font-semibold text-indigo-600">
                              {item.room.room_number}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                          <span className="font-mono tabular-nums">
                            {String(item.start_time).slice(0, 5)} –{' '}
                            {String(item.end_time).slice(0, 5)}
                          </span>
                          {item.room?.name && <span>· {item.room.name}</span>}
                          {isReviewer && item.requester?.name && (
                            <span>· Requested by {item.requester.name}</span>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                      {item.room && <RoomTypeBadge type={item.room.type} />}
                      <StatusBadge status={item.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Space Inventory Breakdown */}
          <div className="lg:col-span-4 bg-white border border-slate-200/80 rounded-2xl shadow-card p-6 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-600" />
                  <h3 className="text-base font-bold text-slate-900">Space Inventory</h3>
                </div>
                <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums">
                  {stats.totalRooms} total
                </span>
              </div>

              <div className="space-y-3.5">
                {typeRows.map((row) => {
                  const pct =
                    stats.totalRooms > 0
                      ? Math.round((row.count / stats.totalRooms) * 100)
                      : 0;
                  return (
                    <div key={row.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">{row.label}</span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {row.count}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${row.bar}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Available for Booking
                  </span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {stats.activeRooms}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-rose-700">
                    <Wrench className="w-3.5 h-3.5 text-rose-500" />
                    Under Maintenance
                  </span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {stats.maintenanceRooms}
                  </span>
                </div>
              </div>
            </div>

            <Link
              to="/rooms"
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 flex items-center justify-center gap-2 transition-colors"
            >
              Open Room Directory
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}
