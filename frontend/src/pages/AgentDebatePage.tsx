import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  FileSearch,
  Gavel,
  Scale,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { CompanySelector } from '../components/CompanySelector';
import { Card, ErrorState, LoadingSkeleton, SectionHeader } from '../components/UiPrimitives';
import { useApiData } from '../hooks/useSignalDeskData';
import { getCompanyReport, getWatchlist } from '../services/api';
import { AgentPerspective } from '../types/signaldesk';

function getAgentStyle(role: AgentPerspective['role']) {
  switch (role) {
    case 'Bull Researcher':
      return {
        border: 'border-emerald-500/35',
        badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        icon: <TrendingUp className="h-4 w-4 text-emerald-400" />,
      };
    case 'Bear Researcher':
      return {
        border: 'border-rose-500/35',
        badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
        icon: <TrendingDown className="h-4 w-4 text-rose-400" />,
      };
    case 'Quantitative Analyst':
      return {
        border: 'border-sky-500/35',
        badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
        icon: <Activity className="h-4 w-4 text-sky-400" />,
      };
    case 'Judge Agent':
      return {
        border: 'border-amber-500/40',
        badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        icon: <Gavel className="h-4 w-4 text-amber-400" />,
      };
  }
}

export function AgentDebatePage() {
  const { companyCode = 'A17' } = useParams();
  const normalizedCode = companyCode.toUpperCase();
  const navigate = useNavigate();
  const watchlist = useApiData(getWatchlist);
  const reportState = useApiData(() => getCompanyReport(normalizedCode), [normalizedCode]);

  if (reportState.loading) {
    return <LoadingSkeleton rows={4} />;
  }

  if (reportState.error || !reportState.data) {
    return (
      <ErrorState
        message={reportState.error || `Could not load debate for ${companyCode}.`}
        onRetry={reportState.reload}
      />
    );
  }

  const report = reportState.data;
  const citationMap = new Map(report.citations.map((c) => [c.id, c]));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">
            Multi-Agent Debate — Company {report.companyCode}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Four distinct analytical perspectives debate verified evidence before the Judge commits
            to a calibrated verdict.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CompanySelector
            activeCode={report.companyCode}
            watchlist={watchlist.data}
            onSelect={(code) => navigate(`/debate/${code}`)}
          />

          <Link
            to={`/research/${report.companyCode}`}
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
                    <h3 className="text-sm font-bold text-slate-100">{agent.role}</h3>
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
                  Cited Evidence Passages:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {agent.citationIds.map((cid) => {
                    const cit = citationMap.get(cid);
                    return (
                      <span
                        key={cid}
                        title={cit ? `${cit.documentId}: ${cit.exactQuote}` : cid}
                        className="rounded-md border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-[11px] text-slate-300"
                      >
                        {cit ? `${cit.documentId} (P.${cit.passageNumber})` : cid}
                      </span>
                    );
                  })}
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Disagreements & Judge Resolution */}
      <Card>
        <SectionHeader
          title="Key Disagreements & Judge Evidence Resolution"
          subtitle="The Judge weighs supporting evidence and rejects unverified claims rather than picking the loudest agent."
          action={<Scale className="h-4 w-4 text-amber-400" />}
        />

        <div className="space-y-4">
          {report.disagreements.map((dis) => (
            <div
              key={dis.id}
              className="rounded-xl border border-slate-800 bg-slate-950/60 p-4"
            >
              <div className="text-sm font-semibold text-slate-100">{dis.topic}</div>

              <div className="mt-3 grid gap-3 md:grid-cols-3">
                <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs">
                  <div className="font-semibold text-emerald-300">Bull View</div>
                  <p className="mt-1 text-slate-300">{dis.bullPosition}</p>
                </div>
                <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-3 text-xs">
                  <div className="font-semibold text-rose-300">Bear View</div>
                  <p className="mt-1 text-slate-300">{dis.bearPosition}</p>
                </div>
                <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 p-3 text-xs">
                  <div className="font-semibold text-sky-300">Quant Signal</div>
                  <p className="mt-1 text-slate-300">{dis.quantSignal}</p>
                </div>
              </div>

              <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
                <span className="font-semibold text-amber-300">Judge Verdict: </span>
                <span className="text-slate-200">{dis.judgeResolution}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Final Research Thesis */}
      <Card className="border-emerald-500/30 bg-gradient-to-br from-slate-900 to-emerald-950/20">
        <SectionHeader
          title="Final Calibrated Research Thesis"
          subtitle={`Forecast: ${Math.round(report.forecast.probability * 100)}% probability of outperforming over ${report.forecast.horizonLabel}`}
        />
        <p className="text-sm leading-relaxed text-slate-100">{report.finalThesisTechnical}</p>
        <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 text-xs text-slate-300">
          <span className="font-semibold text-emerald-300">Plain-Language Summary: </span>
          {report.simpleExplanationEn}
        </div>
      </Card>
    </div>
  );
}
