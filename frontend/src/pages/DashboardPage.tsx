import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BarChart3,
  BriefcaseBusiness,
  CheckCircle2,
  History,
  Lock,
  Search,
  ShieldCheck,
  ShieldX,
} from 'lucide-react';
import {
  Card,
  ErrorState,
  LoadingSkeleton,
  ProbabilityMeter,
  SectionHeader,
  StatCard,
  formatSignedPct,
} from '../components/UiPrimitives';
import { useApiData } from '../hooks/useSignalDeskData';
import {
  getMarketOverview,
  getPortfolio,
  getResearchHistory,
  getWatchlist,
} from '../services/api';

export function DashboardPage() {
  const overview = useApiData(getMarketOverview);
  const watchlist = useApiData(getWatchlist);
  const history = useApiData(getResearchHistory);
  const portfolio = useApiData(getPortfolio);

  const [query, setQuery] = useState('');
  const [sectorFilter, setSectorFilter] = useState('ALL');

  const sectors = useMemo(() => {
    if (!watchlist.data) return ['ALL'];
    return ['ALL', ...Array.from(new Set(watchlist.data.map((w) => w.sector)))];
  }, [watchlist.data]);

  const filteredWatchlist = useMemo(() => {
    if (!watchlist.data) return [];
    return watchlist.data.filter((item) => {
      const matchesSector = sectorFilter === 'ALL' || item.sector === sectorFilter;
      const matchesQuery =
        item.companyCode.toLowerCase().includes(query.toLowerCase()) ||
        item.sector.toLowerCase().includes(query.toLowerCase());
      return matchesSector && matchesQuery;
    });
  }, [watchlist.data, query, sectorFilter]);

  if (overview.loading || watchlist.loading || history.loading || portfolio.loading) {
    return <LoadingSkeleton rows={4} />;
  }

  const firstError = overview.error || watchlist.error || history.error || portfolio.error;
  if (firstError || !overview.data || !watchlist.data || !history.data || !portfolio.data) {
    return (
      <ErrorState
        message={firstError || 'Dashboard data is unavailable.'}
        onRetry={() => {
          overview.reload();
          watchlist.reload();
          history.reload();
          portfolio.reload();
        }}
      />
    );
  }

  const mkt = overview.data;
  const pf = portfolio.data;

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">
            Research Desk Overview
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {mkt.datasetScope} · <span className="text-amber-300">{mkt.sealedWindow}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/research/A17"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            Inspect Flagship Case (A17)
            <ArrowUpRight className="h-4 w-4" />
          </Link>
          <Link
            to="/shock"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            Open Market Shock Room
          </Link>
        </div>
      </div>

      {/* Market Overview KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={mkt.benchmarkName}
          value={mkt.benchmarkLevel.toFixed(1)}
          subtext={`${formatSignedPct(mkt.benchmark30dPct, 2)} (30d pre-T) · ${mkt.marketRegime}`}
          tone="info"
          icon={<BarChart3 className="h-4 w-4" />}
        />
        <StatCard
          label="Rolling Brier Score"
          value={mkt.rollingBrierScore.toFixed(3)}
          subtext="Lower is better · Calibrated probabilities"
          tone="positive"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <StatCard
          label="Citation Faithfulness"
          value={`${mkt.citationFaithfulnessPct.toFixed(1)}%`}
          subtext="Claims verified against exact source passages"
          tone="positive"
          icon={<ShieldCheck className="h-4 w-4" />}
        />
        <StatCard
          label="Manipulations Blocked"
          value={String(mkt.manipulationBlockedCount)}
          subtext="Rumours & prompt injections quarantined"
          tone="warning"
          icon={<ShieldX className="h-4 w-4" />}
        />
      </div>

      {/* Main Grid: Watchlist + Portfolio Summary */}
      <div className="grid gap-6 xl:grid-cols-3">
        {/* Company Watchlist */}
        <Card className="xl:col-span-2">
          <SectionHeader
            title="Anonymized NSE Watchlist (As of Time T)"
            subtitle="Probabilities express 4-week benchmark outperformance odds using only pre-T data."
            action={
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-500" />
                  <input
                    type="text"
                    aria-label="Filter companies by code or sector"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter code or sector..."
                    className="w-44 rounded-lg border border-slate-700 bg-slate-950 py-1.5 pr-3 pl-8 text-xs text-slate-200 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <select
                  aria-label="Filter companies by sector"
                  value={sectorFilter}
                  onChange={(e) => setSectorFilter(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
                >
                  {sectors.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec === 'ALL' ? 'All Sectors' : sec}
                    </option>
                  ))}
                </select>
              </div>
            }
          />

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="pb-2.5 pr-3">Company</th>
                  <th className="pb-2.5 pr-3">Scaled Price</th>
                  <th className="pb-2.5 pr-3">4W Forecast</th>
                  <th className="pb-2.5 pr-3">Evidence Audit</th>
                  <th className="pb-2.5 pr-3">Risk</th>
                  <th className="pb-2.5 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredWatchlist.map((row) => (
                  <tr key={row.companyCode} className="hover:bg-slate-800/35">
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-xs font-semibold text-slate-100">
                          {row.companyCode}
                        </span>
                        {row.inPortfolio && (
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                            Held
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-400">{row.sector}</div>
                    </td>
                    <td className="py-3 pr-3 font-mono">
                      <div className="text-slate-100">{row.scaledPrice.toFixed(1)}</div>
                      <div
                        className={`text-[11px] ${
                          row.change30dPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {row.change30dPct >= 0 ? '+' : ''}
                        {row.change30dPct.toFixed(1)}% (30d)
                      </div>
                    </td>
                    <td className="min-w-[160px] py-3 pr-4">
                      <ProbabilityMeter probability={row.probabilityOutperform} label="Outperform" />
                    </td>
                    <td className="py-3 pr-3">
                      <div className="text-emerald-300">
                        {row.verifiedCitationsCount} verified
                      </div>
                      {row.blockedRumoursCount > 0 ? (
                        <div className="text-[11px] text-rose-300">
                          {row.blockedRumoursCount} blocked
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-500">0 anomalies</div>
                      )}
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          row.riskTag === 'Low'
                            ? 'bg-emerald-500/10 text-emerald-300'
                            : row.riskTag === 'Moderate'
                            ? 'bg-amber-500/10 text-amber-300'
                            : 'bg-rose-500/10 text-rose-300'
                        }`}
                      >
                        {row.riskTag}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/research/${row.companyCode}`}
                          className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300"
                        >
                          Report
                        </Link>
                        <Link
                          to={`/debate/${row.companyCode}`}
                          className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-sky-500/50 hover:text-sky-300"
                        >
                          Debate
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredWatchlist.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400">
                      No anonymized companies match your current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Portfolio Summary Card */}
        <Card className="flex flex-col justify-between">
          <div>
            <SectionHeader
              title="Paper Portfolio Snapshot"
              subtitle="Simulated capital with hard risk caps"
              action={
                <Link
                  to="/portfolio"
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300"
                >
                  Details <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              }
            />

            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Simulated Paper Capital</span>
                <BriefcaseBusiness className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-100">
                ₹{(pf.totalSimulatedCapitalInr / 100000).toFixed(2)} Lakh
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-slate-900 p-2.5">
                  <div className="text-slate-400">Invested</div>
                  <div className="mt-0.5 font-semibold text-emerald-300">
                    {pf.investedPct.toFixed(1)}%
                  </div>
                </div>
                <div className="rounded-lg bg-slate-900 p-2.5">
                  <div className="text-slate-400">Cash Buffer</div>
                  <div className="mt-0.5 font-semibold text-sky-300">
                    {pf.cashPct.toFixed(1)}%
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Top Weighted Positions
              </div>
              {pf.holdings.slice(0, 4).map((h) => (
                <div
                  key={h.companyCode}
                  className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/40 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-slate-100">
                      {h.companyCode}
                    </span>
                    <span className="ml-2 text-slate-400">{h.sector}</span>
                  </div>
                  <div className="font-mono font-semibold text-emerald-300">
                    {h.weightPct.toFixed(1)}%
                  </div>
                </div>
              ))}
            </div>
          </div>

          {(() => {
            const allCapsSatisfied =
              pf.holdings.every((h) => h.limitStatus !== 'BREACH') &&
              pf.sectorExposure.every((s) => s.weightPct <= s.maxLimitPct) &&
              pf.estimatedMaxDrawdownPct <= pf.limits.maxDrawdownLimitPct;
            return (
              <div
                className={`mt-4 rounded-lg border p-3 text-[11px] ${
                  allCapsSatisfied
                    ? 'border-emerald-500/20 bg-emerald-500/5 text-emerald-200'
                    : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                }`}
              >
                {allCapsSatisfied ? 'All risk caps satisfied: ' : 'Risk cap breach detected: '}
                Max stock ≤ {pf.limits.maxSingleStockPct}%, Max sector ≤{' '}
                {pf.limits.maxSectorPct}%, Stress drawdown {pf.estimatedMaxDrawdownPct}% /{' '}
                {pf.limits.maxDrawdownLimitPct}% limit.
              </div>
            );
          })()}
        </Card>
      </div>

      {/* Research History / Reproducibility Ledger */}
      <Card>
        <SectionHeader
          title="Reproducible Forecast & Research Ledger"
          subtitle="Immutable pre-T forecast snapshots logged for post-T Brier score evaluation."
          action={
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
              <History className="h-3.5 w-3.5" />
              Model: {mkt.activeModels}
            </span>
          }
        />

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="pb-2.5 pr-3">Snapshot ID</th>
                <th className="pb-2.5 pr-3">Company</th>
                <th className="pb-2.5 pr-3">Timestamp</th>
                <th className="pb-2.5 pr-3">Model</th>
                <th className="pb-2.5 pr-3">Probability</th>
                <th className="pb-2.5 pr-3">Verified / Blocked</th>
                <th className="pb-2.5 text-right">Evaluation Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {history.data.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-3 font-mono text-slate-400">{entry.id}</td>
                  <td className="py-2.5 pr-3">
                    <Link
                      to={`/research/${entry.companyCode}`}
                      className="font-mono font-semibold text-emerald-300 hover:underline"
                    >
                      {entry.companyCode}
                    </Link>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-300">{entry.timestampAsOf}</td>
                  <td className="py-2.5 pr-3 font-mono text-slate-400">{entry.modelVersion}</td>
                  <td className="py-2.5 pr-3 font-mono font-semibold text-slate-100">
                    {Math.round(entry.predictedProbability * 100)}% ({entry.horizon})
                  </td>
                  <td className="py-2.5 pr-3">
                    <span className="text-emerald-300">{entry.verifiedClaims} cited</span>
                    <span className="mx-1.5 text-slate-600">·</span>
                    <span className="text-amber-300">{entry.blockedManipulations} blocked</span>
                  </td>
                  <td className="py-2.5 text-right">
                    {entry.sealedStatus === 'RESOLVED' ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] text-emerald-300">
                        Brier: {entry.brierScore?.toFixed(3)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] text-amber-300">
                        <Lock className="h-3 w-3" />
                        {entry.sealedStatus}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
