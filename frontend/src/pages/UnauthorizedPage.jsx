import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { RoleBadge } from '../components/StatusBadge';

export default function UnauthorizedPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 bg-subtle-grid flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-slate-200/80 rounded-2xl shadow-card p-8 text-center">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200/80 flex items-center justify-center mb-5">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <p className="text-xs font-mono font-semibold uppercase tracking-wider text-rose-600 mb-1.5">
          403 · Access Restricted
        </p>
        <h1 className="text-xl font-bold text-slate-900 mb-2">
          Permission required for this workspace
        </h1>
        <p className="text-sm text-slate-600 mb-5 leading-relaxed">
          This section is restricted to authorized campus personnel. Return to your workspace
          overview to continue.
        </p>

        {user?.role && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 mb-6">
            <span>Signed in as</span>
            <RoleBadge role={user.role} />
          </div>
        )}

        <div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 shadow-xs transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Return to Overview
          </Link>
        </div>
      </div>
    </div>
  );
}
