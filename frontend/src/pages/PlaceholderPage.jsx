import { Link } from 'react-router-dom';
import { Users, ArrowLeft, ShieldCheck } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';

export default function PlaceholderPage({ title, subtitle, description }) {
  return (
    <DashboardLayout title={title} subtitle={subtitle}>
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-card p-10 text-center max-w-xl mx-auto mt-6">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-200/70 flex items-center justify-center mb-4">
          <Users className="w-7 h-7" />
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200/80 mb-3">
          <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
          Administration Module
        </span>
        <h2 className="text-xl font-bold text-slate-900 mb-2">{title}</h2>
        <p className="text-sm text-slate-600 mb-6 leading-relaxed">{description}</p>
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 shadow-xs transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Overview
        </Link>
      </div>
    </DashboardLayout>
  );
}
