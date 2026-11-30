import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Clock,
  CheckCircle2,
  XCircle,
  Download,
  Building2,
  TrendingUp,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import DashboardLayout from '../components/DashboardLayout';
import { RoomTypeBadge } from '../components/StatusBadge';

export default function AnalyticsPage() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/bookings/analytics');
      setAnalytics(res.data.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load utilization analytics');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  async function handleExportCsv() {
    setExporting(true);
    try {
      const res = await api.get('/bookings/export.csv', { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `campusspace-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success('Bookings report exported as CSV');
    } catch (err) {
      toast.error('Unable to export CSV report');
    } finally {
      setExporting(false);
    }
  }

  const summary = analytics?.summary || {};
  const peakHours = analytics?.peakHours || [];
  const topRooms = analytics?.topRooms || [];
  const byRoomType = analytics?.byRoomType || [];

  const maxHourCount = Math.max(
    1,
    ...peakHours.map((h) => Number(h.totalBookings || 0))
  );

  const kpis = [
    {
      label: 'Total Requests',
      value: loading ? '—' : String(summary.totalBookings ?? 0),
      helper: `${summary.pendingCount ?? 0} pending review`,
      icon: BarChart3,
      style: 'text-indigo-600 bg-indigo-50 border-indigo-200/70',
    },
    {
      label: 'Approval Rate',
      value: loading ? '—' : `${summary.approvalRate ?? 0}%`,
      helper: `${summary.approvedCount ?? 0} approved sessions`,
      icon: CheckCircle2,
      style: 'text-emerald-600 bg-emerald-50 border-emerald-200/70',
    },
    {
      label: 'Approved Hours',
      value: loading ? '—' : `${summary.totalApprovedHours ?? 0}h`,
      helper: 'Scheduled academic utilization',
      icon: Clock,
      style: 'text-sky-600 bg-sky-50 border-sky-200/70',
    },
    {
      label: 'Rejection Rate',
      value: loading ? '—' : `${summary.rejectionRate ?? 0}%`,
      helper: `${summary.rejectedCount ?? 0} rejected · ${summary.cancelledCount ?? 0} cancelled`,
      icon: XCircle,
      style: 'text-rose-600 bg-rose-50 border-rose-200/70',
    },
  ];

  return (
    <DashboardLayout
      title="Utilization Analytics"
      subtitle="Space demand trends, peak booking hours, and schedule exports"
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              Space Utilization &amp; Demand
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Real-time metrics across classrooms, labs, and seminar rooms.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting}
            className="self-start inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold shadow-xs transition-colors"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'Exporting...' : 'Export CSV Report'}
          </button>
        </div>

        {/* Summary KPIs */}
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
                <div className={`p-2.5 rounded-xl border ${card.style}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
            );
          })}
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Peak Hours Bar Chart */}
          <section className="lg:col-span-7 bg-white border border-slate-200/80 rounded-2xl shadow-card p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900">Peak Booking Hours</h3>
              </div>
              <span className="text-xs text-slate-500">08:00 – 20:00</span>
            </div>

            {loading ? (
              <div className="h-48 bg-slate-100 rounded-xl animate-pulse" />
            ) : (
              <div className="h-52 flex items-end gap-2 pt-4">
                {peakHours.map((slot) => {
                  const totalPct = Math.round((slot.totalBookings / maxHourCount) * 100);
                  const approvedPct = Math.round((slot.approvedBookings / maxHourCount) * 100);
                  return (
                    <div
                      key={slot.hour}
                      className="flex-1 flex flex-col items-center gap-2 h-full justify-end group"
                    >
                      <span className="text-[10px] font-mono font-semibold text-slate-500 tabular-nums opacity-0 group-hover:opacity-100 transition-opacity">
                        {slot.totalBookings}
                      </span>
                      <div className="w-full max-w-[28px] h-36 bg-slate-100 rounded-lg relative overflow-hidden flex items-end">
                        <div
                          className="w-full bg-indigo-200 rounded-t-md transition-all duration-300 relative"
                          style={{ height: `${totalPct}%` }}
                          title={`${slot.hour}: ${slot.totalBookings} total (${slot.approvedBookings} approved)`}
                        >
                          <div
                            className="w-full bg-indigo-600 rounded-t-md absolute bottom-0 left-0 right-0"
                            style={{
                              height:
                                slot.totalBookings > 0
                                  ? `${Math.round((approvedPct / Math.max(1, totalPct)) * 100)}%`
                                  : '0%',
                            }}
                          />
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-slate-500">
                        {slot.hour.slice(0, 2)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-center gap-4 mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600" />
                Approved
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-indigo-200" />
                Total Requests
              </span>
            </div>
          </section>

          {/* Utilization by Room Category */}
          <section className="lg:col-span-5 bg-white border border-slate-200/80 rounded-2xl shadow-card p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-indigo-600" />
              <h3 className="text-base font-bold text-slate-900">Demand by Space Type</h3>
            </div>

            {loading ? (
              <div className="h-44 bg-slate-100 rounded-xl animate-pulse" />
            ) : (
              <div className="space-y-4">
                {byRoomType.map((item) => (
                  <div
                    key={item.type}
                    className="rounded-xl bg-slate-50/90 border border-slate-200/70 p-4 flex items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <RoomTypeBadge type={item.type} />
                      <p className="text-xs text-slate-500">
                        {item.approved} approved of {item.total} requests
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold font-mono text-slate-900 tabular-nums">
                        {item.approvedHours}h
                      </p>
                      <p className="text-[11px] text-slate-500">booked</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Top Utilized Rooms Table */}
        <section className="bg-white border border-slate-200/80 rounded-2xl shadow-card overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Most Utilized Academic Spaces</h3>
            <span className="text-xs text-slate-500">Top 5 by approved bookings</span>
          </div>

          {loading ? (
            <div className="p-6 h-40 bg-slate-50 animate-pulse" />
          ) : topRooms.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No room utilization data recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-6 py-3">Space</th>
                    <th className="px-6 py-3">Category</th>
                    <th className="px-6 py-3 text-right">Total Requests</th>
                    <th className="px-6 py-3 text-right">Approved</th>
                    <th className="px-6 py-3 text-right">Booked Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {topRooms.map((room) => (
                    <tr key={room.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-6 py-3.5">
                        <span className="font-mono text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200/70 px-2 py-0.5 rounded-md mr-2">
                          {room.room_number}
                        </span>
                        <span className="font-semibold text-slate-900">{room.name}</span>
                      </td>
                      <td className="px-6 py-3.5">
                        <RoomTypeBadge type={room.type} />
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono tabular-nums text-slate-600">
                        {room.totalBookings}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                        {room.approvedBookings}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono tabular-nums font-bold text-slate-900">
                        {room.approvedHours}h
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
