import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Activity,
  FileSearch,
  Gavel,
  Scale,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { CompanySelector } from '../components/CompanySelector';
import {
  Card,
  ErrorState,
  LoadingSkeleton,
  SectionHeader,
  isSafeHttpUrl,
} from '../components/UiPrimitives';
import { useApiData } from '../hooks/useSignalDeskData';
import { getCompanyReport, getWatchlist } from '../services/api';
import { AgentPerspective } from '../types/signaldesk';

function getAgentStyle(role: AgentPerspective['role']) {
  switch (role) {
    case 'BullAnalyst':
      return {
        label: 'BullAnalyst',
        border: 'border-emerald-500/35',
        badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        icon: <TrendingUp className="h-4 w-4 text-emerald-400" />,
      };
    case 'BearAnalyst':
      return {
        label: 'BearAnalyst',
        border: 'border-rose-500/35',
        badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
        icon: <TrendingDown className="h-4 w-4 text-rose-400" />,
      };
    case 'MacroForensicAnalyst':
      return {
        label: 'MacroForensicAnalyst',
        border: 'border-sky-500/35',
        badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
        icon: <Activity className="h-4 w-4 text-sky-400" />,
      };
    case 'JudgeAgent':
      return {
        label: 'JudgeAgent',
        border: 'border-amber-500/40',
        badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        icon: <Gavel className="h-4 w-4 text-amber-400" />,
      };
    default:
      return {
        label: String(role || 'Analyst'),
        border: 'border-slate-700',
        badge: 'bg-slate-800 text-slate-200 border-slate-700',
        icon: <Activity className="h-4 w-4 text-slate-400" />,
      };
  }
}

export function AgentDebatePage() {
  const { symbol = 'RELIANCE' } = useParams();
  const [searchParams] = useSearchParams();
  const [selectedEvidence, setSelectedEvidence] = useState<{
    role: string;
    evidenceId: string;
  } | null>(null);
  const runIdParam = searchParams.get('runId') || undefined;
  const normalizedSymbol = symbol.toUpperCase();
  const navigate = useNavigate();

  const watchlist = useApiData(getWatchlist);
  const reportState = useApiData(
    () => getCompanyReport(normalizedSymbol, runIdParam),
    [normalizedSymbol, runIdParam]
  );

  if (reportState.loading) {
    return <LoadingSkeleton rows={4} />;
  }

  if (reportState.error) {
    return (
      <ErrorState
        message={reportState.error}
        onRetry={reportState.reload}
      />
    );
  }

  const report = reportState.data;
  if (!report) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">
            Multi-Agent Debate — {normalizedSymbol}.NS
          </h1>
          <CompanySelector
            activeSymbol={normalizedSymbol}
            watchlist={watchlist.data}
            onSelect={(sym) => navigate(`/debate/${sym}`)}
          />
        </div>
        <Card className="p-6 text-center text-xs text-slate-300">
          <p className="text-sm font-semibold text-slate-100">
            No research run exists yet for {normalizedSymbol}.NS
          </p>
          <p className="mt-1 text-slate-400">
            Execute a multi-agent research run first to inspect BullAnalyst, BearAnalyst,
            MacroForensicAnalyst, and JudgeAgent arguments.
          </p>
          <Link
            to={`/research/${normalizedSymbol}`}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-slate-950 hover:bg-emerald-400"
          >
            Go to Research &amp; Run AI Desk
          </Link>
        </Card>
      </div>
    );
  }
  const citationMap = new Map(report.citations.map((c) => [c.evidenceId, c]));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">
            Multi-Agent Debate — {report.symbol}.NS
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Parallel 3-analyst debate (<span className="font-mono">BullAnalyst</span>,{' '}
            <span className="font-mono">BearAnalyst</span>,{' '}
            <span className="font-mono">MacroForensicAnalyst</span>) synthesized by{' '}
            <span className="font-mono">JudgeAgent</span> · Run{' '}
            <span className="font-mono text-emerald-300">{report.runId}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CompanySelector
            activeSymbol={report.symbol}
            watchlist={watchlist.data}
            onSelect={(sym) => navigate(`/debate/${sym}`)}
          />

          <Link
            to={`/research/${report.symbol}?runId=${encodeURIComponent(report.runId)}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <FileSearch className="h-4 w-4 text-emerald-400" />
            Full Research Report
          </Link>
        </div>
      </div>

      {/* Individual Agent Cards */}
      <div className="grid gap-5 md:grid-cols-2">
        {report.agents.map((agent) => {
          const style = getAgentStyle(agent.role);
          return (
            <Card key={agent.role} className={`${style.border} flex flex-col justify-between`}>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {style.icon}
                    <h3 className="font-mono text-sm font-bold text-slate-100">{style.label}</h3>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.badge}`}
                  >
                    {agent.stance} · {agent.confidencePct}%
                  </span>
                </div>

                <p className="mt-3 text-sm font-medium text-slate-100">{agent.headline}</p>

                <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-300">
                  {agent.arguments.map((arg, idx) => (
                    <li key={idx}>{arg}</li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 border-t border-slate-800/80 pt-3">
                <div className="mb-1.5 text-[11px] font-medium text-slate-400">
                  Verified Evidence Citations (click to inspect excerpt):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {agent.citationIds.map((cid) => {
                    const cit = citationMap.get(cid);
                    const isSelected =
                      selectedEvidence?.role === agent.role &&
                      selectedEvidence?.evidenceId === cid;
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() =>
                          setSelectedEvidence(
                            isSelected ? null : { role: agent.role, evidenceId: cid }
                          )
                        }
                        title={cit ? `${cit.sourceName}: ${cit.excerpt}` : cid}
                        className={`rounded-md border px-2 py-0.5 font-mono text-[11px] transition ${
                          isSelected
                            ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                            : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {cit ? `${cit.evidenceId} · ${cit.sourceName}` : cid}
                      </button>
                    );
                  })}
                </div>
                {selectedEvidence?.role === agent.role && (() => {
                  const activeCit = citationMap.get(selectedEvidence.evidenceId);
                  if (!activeCit) return null;
                  return (
                    <div className="mt-2.5 rounded-lg border border-emerald-500/30 bg-slate-950/90 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-300">
                        <span className="font-semibold">{activeCit.sourceName}</span>
                        {isSafeHttpUrl(activeCit.sourceUrl) && (
                          <a
                            href={activeCit.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sky-300 hover:underline"
                          >
                            Source Link ↗
                          </a>
                        )}
                      </div>
                      <p className="mt-1 font-medium text-slate-200">{activeCit.claimSupported}</p>
                      <p className="mt-1 italic text-slate-400">“{activeCit.excerpt}”</p>
                    </div>
                  );
                })()}
              </div>
            </Card>
          );
        })}
      </div>

      {/* Disagreements & Judge Resolution */}
      <Card>
        <SectionHeader
          title="Debate Clashes & JudgeAgent Resolution"
          subtitle="JudgeAgent evaluates verified Evidence records and strips any unverified claims."
          action={<Scale className="h-4 w-4 text-amber-400" />}
        />

        <div className="space-y-4">
          {report.disagreements.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-5 text-center text-xs text-slate-400">
              No explicit analyst disagreements logged for this research run.
            </div>
          ) : (
            report.disagreements.map((dis) => (
              <div key={dis.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <div className="text-sm font-semibold text-slate-100">{dis.topic}</div>

                <div className="mt-3 grid gap-3 md:grid-cols-3">
                  <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs">
                    <div className="font-mono font-semibold text-emerald-300">BullAnalyst</div>
                    <p className="mt-1 text-slate-300">{dis.bullPosition}</p>
                  </div>
                  <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-3 text-xs">
                    <div className="font-mono font-semibold text-rose-300">BearAnalyst</div>
                    <p className="mt-1 text-slate-300">{dis.bearPosition}</p>
                  </div>
                  <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 p-3 text-xs">
                    <div className="font-mono font-semibold text-sky-300">MacroForensicAnalyst</div>
                    <p className="mt-1 text-slate-300">{dis.macroForensicSignal}</p>
                  </div>
                </div>

                <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
                  <span className="font-mono font-semibold text-amber-300">JudgeAgent Verdict: </span>
                  <span className="text-slate-200">{dis.judgeResolution}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>

      {/* Final Research Thesis */}
      <Card className="border-emerald-500/30 bg-linear-to-br from-slate-900 to-emerald-950/20">
        <SectionHeader
          title="Final JudgeAgent Research Thesis"
          subtitle={`Forecast: ${Math.round(report.forecast.probability * 100)}% ${
            report.forecast.direction
          } over ${report.forecast.horizonLabel}`}
        />
        <p className="text-sm leading-relaxed text-slate-100">{report.finalThesisTechnical}</p>
        <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 text-xs text-slate-300">
          <span className="font-semibold text-emerald-300">Retail Investor Summary: </span>
          {report.simpleExplanationEn}
        </div>
      </Card>
    </div>
  );
}
