import { ReactNode, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  BriefcaseBusiness,
  Clock,
  FileSearch,
  LayoutDashboard,
  Menu,
  MessagesSquare,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { GuardrailBanner } from './UiPrimitives';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/research', label: 'Company Research', icon: FileSearch },
  { to: '/debate', label: 'Agent Debate', icon: MessagesSquare },
  { to: '/portfolio', label: 'Portfolio & Risk', icon: BriefcaseBusiness },
  { to: '/shock', label: 'Market Shock Room', icon: ShieldAlert },
];

export function Layout({
  children,
  apiSource,
}: {
  children: ReactNode;
  apiSource?: 'live' | 'mock' | null;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-800/80 bg-slate-950/95 lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-800/80 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-100">SignalDesk</div>
            <div className="text-[11px] text-slate-400">AI Research Desk · NSE</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="m-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-slate-200">
            <Clock className="h-3.5 w-3.5 text-emerald-400" />
            Live NSE Data & Guard
          </div>
          <p className="mt-1.5 leading-relaxed text-slate-400">
            OHLCV synced from <span className="font-mono text-slate-200">.NS</span> &amp;{' '}
            <span className="font-mono text-slate-200">^NSEI</span>. All feeds screened for
            rumours &amp; prompt injections.
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col border-r border-slate-800 bg-slate-950 p-4">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-slate-100">
                <Activity className="h-5 w-5 text-emerald-400" />
                SignalDesk
              </div>
              <button
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                        isActive
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-800/80 bg-slate-950/90 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-900 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300">
                <Activity className="h-3 w-3" />
                NSE (.NS) · BENCHMARK ^NSEI
              </span>
              <span className="hidden items-center gap-1 text-slate-400 sm:inline-flex">
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                3-Analyst Debate · JudgeAgent · Manipulation Guard
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                apiSource === 'live'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-slate-700 bg-slate-900 text-slate-300'
              }`}
              title="Automatically connects to Express backend (/api) when available; uses deterministic sandbox data otherwise."
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  apiSource === 'live' ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {apiSource === 'live' ? 'Live Backend API' : 'Sandbox Preview Data'}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 lg:p-8">
          <GuardrailBanner />
          {children}
        </main>

        <footer className="border-t border-slate-900 px-4 py-4 text-center text-xs text-slate-500 lg:px-8">
          SignalDesk · Signal in the Noise · Yahoo Finance NSE (.NS / ^NSEI) + Paper Portfolio
          Simulation · Not investment advice.
        </footer>
      </div>
    </div>
  );
}
