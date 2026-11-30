import { GraduationCap, Building2, ShieldCheck, Clock, MapPin, Users } from 'lucide-react';

const HIGHLIGHTS = [
  {
    icon: Building2,
    title: 'Real-Time Space Directory',
    detail: 'Filter classrooms, labs, and seminar rooms by capacity, building, and equipment.',
  },
  {
    icon: Clock,
    title: 'Live Slot Visibility',
    detail: 'Inspect approved bookings for any date before submitting a schedule request.',
  },
  {
    icon: ShieldCheck,
    title: 'Conflict-Free Approvals',
    detail: 'Transactional overlap checks ensure double-bookings never slip through.',
  },
];

export default function AuthSplitShell({ title, subtitle, footer, children }) {
  return (
    <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-12">
      {/* Left Brand Column */}
      <aside className="hidden lg:flex lg:col-span-6 xl:col-span-5 bg-slate-950 text-white relative overflow-hidden flex-col justify-between p-10 xl:p-12">
        <div className="absolute inset-0 bg-dot-grid opacity-30 pointer-events-none" />
        <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-indigo-600/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-sky-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-950/50 border border-indigo-400/30">
            <GraduationCap className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="font-display font-bold text-base tracking-tight block">
              CampusSpace
            </span>
            <span className="text-xs text-slate-400 block">
              Academic Facilities &amp; Scheduling
            </span>
          </div>
        </div>

        <div className="relative z-10 space-y-8 my-auto py-8">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 text-xs font-medium text-indigo-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              University Space Operations Portal
            </span>
            <h2 className="text-3xl xl:text-4xl font-bold tracking-tight text-white leading-tight">
              Academic room scheduling, built for clarity.
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed max-w-md">
              Coordinate lectures, lab practicals, and student seminars across campus buildings
              with transparent availability and streamlined staff approvals.
            </p>
          </div>

          <div className="space-y-4">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0 text-indigo-300">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                    <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{item.detail}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 rounded-2xl bg-white/[0.05] border border-white/10 p-4 backdrop-blur-xs">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-indigo-300">
                CS-302 · Computer Lab
              </span>
              <p className="text-sm font-semibold text-white mt-0.5">AI &amp; Robotics Studio</p>
              <div className="flex items-center gap-3 text-xs text-slate-400 mt-1">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3" />
                  Science Wing, 3rd Floor
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  32 seats
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-400/25 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Active
            </span>
          </div>
        </div>
      </aside>

      {/* Right Form Column */}
      <main className="lg:col-span-6 xl:col-span-7 flex flex-col justify-center px-4 py-10 sm:px-8 lg:px-12 bg-subtle-grid">
        <div className="w-full max-w-md mx-auto">
          <div className="flex items-center justify-center gap-2.5 mb-6 lg:hidden">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <span className="font-display font-bold text-lg text-slate-900 block leading-none">
                CampusSpace
              </span>
              <span className="text-xs text-slate-500">Academic Room Booking</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl shadow-card p-7 sm:p-9">
            <div className="mb-6">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
              <p className="text-sm text-slate-500 mt-1.5">{subtitle}</p>
            </div>

            {children}

            {footer && (
              <div className="mt-6 pt-5 border-t border-slate-100 text-center text-sm text-slate-600">
                {footer}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
