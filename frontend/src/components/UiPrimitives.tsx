import { ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { VerificationStatus } from '../types/signaldesk';

export function Card({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-slate-800/90 bg-slate-900/75 p-5 shadow-sm backdrop-blur ${className}`}
    >
      {children}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold tracking-tight text-slate-100">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  subtext,
  tone = 'neutral',
  icon,
}: {
  label: string;
  value: string;
  subtext?: string;
  tone?: 'neutral' | 'positive' | 'warning' | 'danger' | 'info';
  icon?: ReactNode;
}) {
  const toneRing: Record<string, string> = {
    neutral: 'border-slate-800',
    positive: 'border-emerald-500/30',
    warning: 'border-amber-500/30',
    danger: 'border-rose-500/30',
    info: 'border-sky-500/30',
  };

  const toneValue: Record<string, string> = {
    neutral: 'text-slate-100',
    positive: 'text-emerald-300',
    warning: 'text-amber-300',
    danger: 'text-rose-300',
    info: 'text-sky-300',
  };

  return (
    <div
      className={`rounded-xl border ${toneRing[tone]} bg-slate-900/80 p-4 shadow-sm`}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-400">
        <span>{label}</span>
        {icon && <span className="text-slate-400">{icon}</span>}
      </div>
      <div className={`mt-2 text-2xl font-bold tracking-tight ${toneValue[tone]}`}>
        {value}
      </div>
      {subtext && <p className="mt-1 text-xs text-slate-400">{subtext}</p>}
    </div>
  );
}

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  switch (status) {
    case 'VERIFIED':
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Verified Source
        </span>
      );
    case 'REJECTED_RUMOUR':
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-medium text-rose-300">
          <XCircle className="h-3.5 w-3.5" />
          Rumour Blocked
        </span>
      );
    case 'INJECTION_QUARANTINED':
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
          <ShieldAlert className="h-3.5 w-3.5" />
          Injection Stripped
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-slate-600 bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
          <AlertTriangle className="h-3.5 w-3.5" />
          Unverified
        </span>
      );
  }
}

export function ProbabilityMeter({
  probability,
  band,
  label = 'Probability of Outperforming Benchmark',
}: {
  probability: number;
  band?: [number, number] | null;
  label?: string;
}) {
  const normalized = Number.isFinite(probability)
    ? Math.min(1, Math.max(0, probability > 1 ? probability / 100 : probability))
    : 0;
  const pct = Math.round(normalized * 100);
  const safeBand: [number, number] | undefined = band
    ? [
        Math.min(1, Math.max(0, band[0] > 1 ? band[0] / 100 : band[0])),
        Math.min(1, Math.max(0, band[1] > 1 ? band[1] / 100 : band[1])),
      ]
    : undefined;
  const barColor =
    pct >= 65
      ? 'bg-emerald-500'
      : pct >= 52
      ? 'bg-sky-500'
      : 'bg-amber-500';

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-slate-400">{label}</span>
        <span className="text-sm font-semibold text-slate-100">{pct}%</span>
      </div>
      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
        {safeBand && (
          <div
            className="absolute top-0 bottom-0 bg-slate-600/45"
            style={{
              left: `${Math.round(Math.min(safeBand[0], safeBand[1]) * 100)}%`,
              width: `${Math.max(
                2,
                Math.round(Math.abs(safeBand[1] - safeBand[0]) * 100)
              )}%`,
            }}
            title={`Uncertainty Band: ${Math.round(Math.min(safeBand[0], safeBand[1]) * 100)}%–${Math.round(
              Math.max(safeBand[0], safeBand[1]) * 100
            )}%`}
          />
        )}
        <div
          className={`relative h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {safeBand && (
        <div className="flex justify-between text-[11px] text-slate-500">
          <span>0%</span>
          <span>
            Calibrated uncertainty range: {Math.round(Math.min(safeBand[0], safeBand[1]) * 100)}% –{' '}
            {Math.round(Math.max(safeBand[0], safeBand[1]) * 100)}%
          </span>
          <span>100%</span>
        </div>
      )}
    </div>
  );
}

export function GuardrailBanner() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/25 bg-sky-950/30 px-4 py-2.5 text-xs text-sky-200">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 shrink-0 text-sky-400" />
        <span>
          <strong>Educational Research & Paper Portfolio Only:</strong> SignalDesk does not provide
          investment advice, guarantee returns, or connect to live brokerages.
        </span>
      </div>
      <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] text-sky-300">
        PAPER SIMULATION · NO LIVE BROKER
      </span>
    </div>
  );
}

export function formatSignedPct(value: number, decimals = 1): string {
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${value.toFixed(decimals)}%`;
}

export function isSafeHttpUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-xl border border-rose-500/35 bg-rose-950/20 p-6 text-center">
      <AlertTriangle className="mx-auto h-7 w-7 text-rose-400" />
      <div className="mt-2 text-sm font-semibold text-slate-100">Unable to load view data</div>
      <p className="mt-1 text-xs text-slate-400">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="h-24 animate-pulse rounded-xl border border-slate-800 bg-slate-900/60"
        />
      ))}
    </div>
  );
}
