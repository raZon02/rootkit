import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  BarChart3,
  Users,
  LogOut,
  Menu,
  X,
  GraduationCap,
  Calendar,
  Bell,
  CheckCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { RoleBadge } from './StatusBadge';
import { UserAvatar } from './BookingVisuals';

function getNavSections(role, pendingCount = 0) {
  if (role === 'STUDENT') {
    return [
      {
        heading: 'Workspace',
        items: [
          { label: 'Overview', to: '/dashboard', icon: LayoutDashboard },
          { label: 'Browse Rooms', to: '/rooms', icon: Building2 },
          { label: 'Room Schedule', to: '/schedule', icon: CalendarDays },
          { label: 'My Bookings', to: '/my-bookings', icon: CalendarCheck },
        ],
      },
    ];
  }

  if (role === 'STAFF') {
    return [
      {
        heading: 'Operations',
        items: [
          { label: 'Overview', to: '/dashboard', icon: LayoutDashboard },
          { label: 'Rooms & Schedule', to: '/rooms', icon: Building2 },
          { label: 'Room Schedule', to: '/schedule', icon: CalendarDays },
          {
            label: 'Approval Queue',
            to: '/approvals',
            icon: ClipboardList,
            badge: pendingCount,
          },
          { label: 'Analytics', to: '/analytics', icon: BarChart3 },
        ],
      },
    ];
  }

  return [
    {
      heading: 'Operations',
      items: [
        { label: 'Overview', to: '/dashboard', icon: LayoutDashboard },
        { label: 'Rooms & Schedule', to: '/rooms', icon: Building2 },
        { label: 'Room Schedule', to: '/schedule', icon: CalendarDays },
        {
          label: 'Approval Queue',
          to: '/approvals',
          icon: ClipboardList,
          badge: pendingCount,
        },
        { label: 'Analytics', to: '/analytics', icon: BarChart3 },
      ],
    },
    {
      heading: 'Administration',
      items: [{ label: 'User Directory', to: '/users', icon: Users }],
    },
  ];
}

function getFormattedToday() {
  return new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function DashboardLayout({ title, subtitle, pendingCount, children }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [fetchedPendingCount, setFetchedPendingCount] = useState(0);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const notifRef = useRef(null);

  const isReviewer = user?.role === 'STAFF' || user?.role === 'ADMIN';

  const loadNotifications = useCallback(async () => {
    try {
      const res = await api.get('/notifications');
      setNotifications(res.data.data.notifications || []);
      setUnreadCount(res.data.data.unreadCount || 0);
    } catch (_err) {
      // Keep existing state if notification polling fails
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications, location.pathname]);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    }
    if (notifOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [notifOpen]);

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
  const navSections = getNavSections(user?.role, effectivePendingCount);

  async function handleMarkRead(notif) {
    if (!notif.is_read) {
      try {
        await api.patch(`/notifications/${notif.id}/read`);
        setNotifications((prev) =>
          prev.map((item) => (item.id === notif.id ? { ...item, is_read: true } : item))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch (_err) {
        // Ignore transient read error
      }
    }
    setNotifOpen(false);
    if (notif.type === 'BOOKING_SUBMITTED' && isReviewer) {
      navigate('/approvals');
    } else if (user?.role === 'STUDENT') {
      navigate('/my-bookings');
    }
  }

  async function handleMarkAllRead() {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch (_err) {
      toast.error('Unable to mark notifications read');
    }
  }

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
          className="fixed inset-0 z-30 bg-slate-950/60 backdrop-blur-[2px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Obsidian Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-950 text-white border-r border-white/[0.08] flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/[0.08]">
          <Link to="/dashboard" className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shadow-xs border border-indigo-400/30">
              <GraduationCap className="w-4 h-4 text-white" />
            </div>
            <div>
              <span className="font-display font-bold text-sm tracking-tight text-white block leading-none">
                CampusSpace
              </span>
              <span className="text-[11px] text-slate-400 block mt-0.5">
                Facilities Portal
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-6 overflow-y-auto">
          {navSections.map((section) => (
            <div key={section.heading} className="space-y-1.5">
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {section.heading}
              </p>
              <div className="space-y-1">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = location.pathname === item.to;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setSidebarOpen(false)}
                      className={`group relative flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                        isActive
                          ? 'bg-indigo-600/15 text-white border border-indigo-500/30 shadow-xs'
                          : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100 border border-transparent'
                      }`}
                    >
                      {isActive && (
                        <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-indigo-500" />
                      )}
                      <span className="flex items-center gap-3">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive
                              ? 'text-indigo-400'
                              : 'text-slate-500 group-hover:text-slate-300'
                          }`}
                        />
                        {item.label}
                      </span>
                      {typeof item.badge === 'number' && (
                        <span
                          className={`px-2 py-0.5 text-xs font-mono font-semibold rounded-full border tabular-nums ${
                            item.badge > 0
                              ? 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                              : 'bg-white/[0.06] text-slate-400 border-white/10'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3.5 border-t border-white/[0.08]">
          <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] p-3 flex items-center gap-3">
            <UserAvatar name={user?.name} size="md" tone="dark" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-100 truncate">{user?.name}</p>
              <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                {user?.student_or_staff_id}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white/85 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight text-slate-900 truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs text-slate-500 truncate hidden sm:block">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <span className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100/80 border border-slate-200/80 text-xs font-medium text-slate-600">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              {getFormattedToday()}
            </span>

            {/* Notification Bell */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  if (!notifOpen) loadNotifications();
                }}
                className="relative p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200/80 rounded-2xl shadow-modal overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        You&apos;re all caught up — no notifications yet.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleMarkRead(n)}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-start gap-3 ${
                            !n.is_read ? 'bg-indigo-50/40' : ''
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                              !n.is_read ? 'bg-indigo-600' : 'bg-slate-300'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                              {n.message}
                            </p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="hidden sm:flex items-center gap-2.5 pl-1">
              <UserAvatar name={user?.name} size="sm" />
              <span className="text-sm font-medium text-slate-700 max-w-[140px] truncate">
                {user?.name}
              </span>
              <RoleBadge role={user?.role} />
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors"
            >
              <LogOut className="w-4 h-4 text-slate-500" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
