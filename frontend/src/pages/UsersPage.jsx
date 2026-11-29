import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users,
  UserCheck,
  UserX,
  Shield,
  Search,
  Loader2,
  CheckCircle2,
  Ban,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import DashboardLayout from '../components/DashboardLayout';
import { RoleBadge } from '../components/StatusBadge';

const ROLE_TABS = [
  { label: 'All Roles', value: '' },
  { label: 'Students', value: 'STUDENT' },
  { label: 'Staff', value: 'STAFF' },
  { label: 'Admins', value: 'ADMIN' },
];

const STATUS_FILTERS = [
  { label: 'All Statuses', value: '' },
  { label: 'Active Only', value: 'true' },
  { label: 'Inactive Only', value: 'false' },
];

const ASSIGNABLE_ROLES = ['STUDENT', 'STAFF', 'ADMIN'];

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/users');
      setUsers(res.data.data.users || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const stats = useMemo(() => {
    return {
      total: users.length,
      active: users.filter((u) => u.is_active).length,
      staffAndAdmins: users.filter((u) => u.role === 'STAFF' || u.role === 'ADMIN').length,
      inactive: users.filter((u) => !u.is_active).length,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter && u.role !== roleFilter) return false;
      if (activeFilter === 'true' && !u.is_active) return false;
      if (activeFilter === 'false' && u.is_active) return false;
      if (needle) {
        const haystacks = [u.name, u.email, u.student_or_staff_id, u.role];
        const matched = haystacks.some((val) =>
          String(val || '').toLowerCase().includes(needle)
        );
        if (!matched) return false;
      }
      return true;
    });
  }, [users, roleFilter, activeFilter, search]);

  async function handleRoleChange(targetUser, nextRole) {
    if (nextRole === targetUser.role) return;
    setBusyId(targetUser.id);
    try {
      const res = await api.patch(`/users/${targetUser.id}`, { role: nextRole });
      const updated = res.data.data.user;
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      toast.success(`${updated.name} is now ${updated.role}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to update user role');
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleActive(targetUser) {
    const nextActive = !targetUser.is_active;
    setBusyId(targetUser.id);
    try {
      const res = await api.patch(`/users/${targetUser.id}`, { is_active: nextActive });
      const updated = res.data.data.user;
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      toast.success(
        `${updated.name} ${updated.is_active ? 'activated' : 'deactivated'}`
      );
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to update account status');
    } finally {
      setBusyId(null);
    }
  }

  const summaryCards = [
    {
      label: 'Total Users',
      value: stats.total,
      icon: Users,
      color: 'text-indigo-600 bg-indigo-50',
    },
    {
      label: 'Active Accounts',
      value: stats.active,
      icon: UserCheck,
      color: 'text-emerald-600 bg-emerald-50',
    },
    {
      label: 'Staff & Admins',
      value: stats.staffAndAdmins,
      icon: Shield,
      color: 'text-amber-600 bg-amber-50',
    },
    {
      label: 'Inactive Accounts',
      value: stats.inactive,
      icon: UserX,
      color: 'text-rose-600 bg-rose-50',
    },
  ];

  return (
    <DashboardLayout title="User Management">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-slate-900">University Accounts &amp; Roles</h2>
            <p className="text-sm text-slate-600">
              Promote users to Staff or Admin and activate or suspend academic portal access.
            </p>
          </div>
        </div>

        {/* KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {summaryCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="bg-white border border-slate-200 rounded-xl shadow-xs p-5 flex items-start justify-between"
              >
                <div>
                  <p className="text-sm font-medium text-slate-500">{card.label}</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">
                    {loading ? '...' : card.value}
                  </p>
                </div>
                <div className={`p-2.5 rounded-lg ${card.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
            );
          })}
        </section>

        {/* Filter Bar */}
        <section className="bg-white border border-slate-200 rounded-xl shadow-xs p-4 space-y-4">
          <div className="flex flex-wrap gap-2">
            {ROLE_TABS.map((tab) => (
              <button
                key={tab.label}
                type="button"
                onClick={() => setRoleFilter(tab.value)}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                  roleFilter === tab.value
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative sm:col-span-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, email, or Student/Staff ID..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <select
                value={activeFilter}
                onChange={(e) => setActiveFilter(e.target.value)}
                aria-label="Filter by account status"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {STATUS_FILTERS.map((opt) => (
                  <option key={opt.label} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Users Table */}
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 animate-pulse">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="h-12 bg-slate-100 rounded-lg" />
            ))}
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-12 text-center">
            <div className="mx-auto w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
              <Users className="w-6 h-6" />
            </div>
            <h3 className="text-base font-semibold text-slate-900">No matching users</h3>
            <p className="text-sm text-slate-500 mt-1">
              Try clearing your role, status, or search filters.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3.5">User</th>
                    <th className="px-5 py-3.5">Academic ID</th>
                    <th className="px-5 py-3.5">Current Role</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => {
                    const isSelf = u.id === currentUser?.id;
                    const isBusy = busyId === u.id;

                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">{u.name}</span>
                            {isSelf && (
                              <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                                You
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">{u.email}</p>
                        </td>

                        <td className="px-5 py-4 font-medium text-slate-700 whitespace-nowrap">
                          {u.student_or_staff_id}
                        </td>

                        <td className="px-5 py-4 whitespace-nowrap">
                          <RoleBadge role={u.role} />
                        </td>

                        <td className="px-5 py-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                              u.is_active
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                : 'bg-rose-100 text-rose-800 border-rose-200'
                            }`}
                          >
                            {u.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>

                        <td className="px-5 py-4 whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
                            <select
                              value={u.role}
                              disabled={isSelf || isBusy}
                              onChange={(e) => handleRoleChange(u, e.target.value)}
                              aria-label={`Role for ${u.name}`}
                              title={
                                isSelf
                                  ? 'You cannot change your own admin role'
                                  : 'Change user role'
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 bg-white disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                              {ASSIGNABLE_ROLES.map((roleOption) => (
                                <option key={roleOption} value={roleOption}>
                                  {roleOption}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              disabled={isSelf || isBusy}
                              onClick={() => handleToggleActive(u)}
                              title={
                                isSelf
                                  ? 'You cannot deactivate your own admin account'
                                  : u.is_active
                                    ? 'Deactivate user account'
                                    : 'Reactivate user account'
                              }
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                                u.is_active
                                  ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                                  : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                              }`}
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : u.is_active ? (
                                <Ban className="w-3.5 h-3.5" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                              {u.is_active ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
