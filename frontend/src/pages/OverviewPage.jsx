import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Clock,
  CheckCircle2,
  XCircle,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import api from '../api/axios';
import DashboardLayout from '../components/DashboardLayout';
import { useAuth } from '../context/AuthContext';
import { RoleBadge } from '../components/StatusBadge';

export default function OverviewPage() {
  const { user } = useAuth();
  const [roomCount, setRoomCount] = useState(null);
  const [bookingStats, setBookingStats] = useState({
    pending: null,
    approved: null,
    closed: null,
  });

  const isStudent = user?.role === 'STUDENT';
  const isReviewer = user?.role === 'STAFF' || user?.role === 'ADMIN';

  useEffect(() => {
    let active = true;
    async function loadStats() {
      try {
        const roomsPromise = api.get('/rooms');
        const bookingsPromise = isStudent
          ? api.get('/bookings/my-requests')
          : isReviewer
            ? api.get('/bookings')
            : Promise.resolve(null);

        const [roomsRes, bookingsRes] = await Promise.all([roomsPromise, bookingsPromise]);

        if (!active) return;
        setRoomCount((roomsRes.data.data.rooms || []).length);

        if (bookingsRes) {
          const items = bookingsRes.data.data.bookings || [];
          setBookingStats({
            pending: items.filter((b) => b.status === 'PENDING').length,
            approved: items.filter((b) => b.status === 'APPROVED').length,
            closed: items.filter(
              (b) => b.status === 'REJECTED' || b.status === 'CANCELLED'
            ).length,
          });
        }
      } catch (_err) {
        if (active) {
          setRoomCount(0);
          setBookingStats({ pending: 0, approved: 0, closed: 0 });
        }
      }
    }
    loadStats();
    return () => {
      active = false;
    };
  }, [isStudent, isReviewer]);

  const kpis = [
    {
      label: 'Total Rooms',
      value: roomCount === null ? '...' : String(roomCount),
      helper: 'Classrooms, labs & seminar rooms',
      icon: Building2,
      color: 'text-indigo-600 bg-indigo-50',
    },
    {
      label: 'Pending Requests',
      value: bookingStats.pending === null ? '...' : String(bookingStats.pending),
      helper: isStudent ? 'Awaiting staff/admin review' : 'Awaiting queue review',
      icon: Clock,
      color: 'text-amber-600 bg-amber-50',
    },
    {
      label: 'Approved Bookings',
      value: bookingStats.approved === null ? '...' : String(bookingStats.approved),
      helper: isStudent ? 'Confirmed room schedules' : 'Total confirmed bookings',
      icon: CheckCircle2,
      color: 'text-emerald-600 bg-emerald-50',
    },
    {
      label: 'Rejected / Cancelled',
      value: bookingStats.closed === null ? '...' : String(bookingStats.closed),
      helper: 'Closed booking requests',
      icon: XCircle,
      color: 'text-rose-600 bg-rose-50',
    },
  ];

  return (
    <DashboardLayout
      title="Overview"
      pendingCount={isReviewer ? bookingStats.pending ?? undefined : undefined}
    >
      <div className="space-y-6">
        {/* Welcome banner */}
        <section className="bg-white border border-slate-200 rounded-xl shadow-xs p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 mb-1">
              <h2 className="text-xl font-bold text-slate-900">Welcome, {user?.name}</h2>
              <RoleBadge role={user?.role} />
            </div>
            <p className="text-sm text-slate-600">
              ID: <span className="font-medium text-slate-800">{user?.student_or_staff_id}</span> ·{' '}
              {user?.email}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/rooms"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition-colors"
            >
              Browse Rooms
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/schedule"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors"
            >
              Room Schedule
            </Link>
            {user?.role === 'STUDENT' && (
              <Link
                to="/my-bookings"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors"
              >
                My Bookings
              </Link>
            )}
            {(user?.role === 'STAFF' || user?.role === 'ADMIN') && (
              <Link
                to="/approvals"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors"
              >
                Approval Queue
              </Link>
            )}
            {user?.role === 'ADMIN' && (
              <Link
                to="/users"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors"
              >
                User Management
              </Link>
            )}
          </div>
        </section>

        {/* KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {kpis.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="bg-white border border-slate-200 rounded-xl shadow-xs p-5 flex items-start justify-between"
              >
                <div>
                  <p className="text-sm font-medium text-slate-500">{card.label}</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">{card.value}</p>
                  <p className="text-xs text-slate-400 mt-1">{card.helper}</p>
                </div>
                <div className={`p-2.5 rounded-lg ${card.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
            );
          })}
        </section>

        {/* Phase Status Card */}
        <section className="bg-white border border-slate-200 rounded-xl shadow-xs p-6">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Phase 5 Full Portal Active
              </h3>
              <p className="text-sm text-slate-600 mt-1">
                Students can inspect daily and weekly room schedules and submit bookings, staff and
                admins can manage rooms and review approvals transactionally, and admins can manage
                user roles and account access.
              </p>
            </div>
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}
