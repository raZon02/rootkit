import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  Users,
  LogOut,
  Menu,
  X,
  GraduationCap,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { RoleBadge } from './StatusBadge';

function getNavItems(role, pendingCount = 0) {
  if (role === 'STUDENT') {
    return [
      { label: 'Overview', to: '/dashboard', icon: LayoutDashboard },
      { label: 'Browse Rooms', to: '/rooms', icon: Building2 },
      { label: 'Room Schedule', to: '/schedule', icon: CalendarDays },
      { label: 'My Bookings', to: '/my-bookings', icon: CalendarCheck },
    ];
  }

  if (role === 'STAFF') {
    return [
      { label: 'Overview', to: '/dashboard', icon: LayoutDashboard },
      { label: 'Rooms & Inventory', to: '/rooms', icon: Building2 },
      { label: 'Room Schedule', to: '/schedule', icon: CalendarDays },
      {
        label: 'Approval Queue',
        to: '/approvals',
        icon: ClipboardList,
        badge: pendingCount,
      },
    ];
  }

  return [
    { label: 'Overview', to: '/dashboard', icon: LayoutDashboard },
    { label: 'Rooms & Inventory', to: '/rooms', icon: Building2 },
    { label: 'Room Schedule', to: '/schedule', icon: CalendarDays },
    {
      label: 'Approval Queue',
      to: '/approvals',
      icon: ClipboardList,
      badge: pendingCount,
    },
    { label: 'User Management', to: '/users', icon: Users },
  ];
}

export default function DashboardLayout({ title, pendingCount, children }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [fetchedPendingCount, setFetchedPendingCount] = useState(0);

  const isReviewer = user?.role === 'STAFF' || user?.role === 'ADMIN';

  useEffect(() => {
    if (!isReviewer || typeof pendingCount === 'number') return;
    let active = true;
    async function loadPendingCount() {
      try {
        const res = await api.get('/bookings?status=PENDING');
        if (active) {
          setFetchedPendingCount((res.data.data.bookings || []).length);
        }
      } catch (_err) {
        // Keep current count if background badge fetch fails
      }
    }
    loadPendingCount();
    return () => {
      active = false;
    };
  }, [isReviewer, pendingCount, location.pathname]);

  const effectivePendingCount =
    typeof pendingCount === 'number' ? pendingCount : fetchedPendingCount;
  const navItems = getNavItems(user?.role, effectivePendingCount);

  async function handleLogout() {
    await logout();
    toast.success('Signed out cleanly');
    navigate('/login', { replace: true });
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 text-white flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
          <Link to="/dashboard" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
              <GraduationCap className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-bold text-sm tracking-tight block">CampusSpace</span>
              <span className="text-[11px] text-slate-400 block">Room Booking Portal</span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {typeof item.badge === 'number' && (
                  <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 text-xs text-slate-400">
          <p className="font-medium text-slate-200 truncate">{user?.name}</p>
          <p className="truncate">{user?.student_or_staff_id}</p>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-semibold text-slate-900 truncate">{title}</h1>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2.5">
              <span className="text-sm font-medium text-slate-700">{user?.name}</span>
              <RoleBadge role={user?.role} />
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
