import { FormEvent, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BarChart3,
  BriefcaseBusiness,
  History,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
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
  createCompany,
  getMarketOverview,
  getPortfolio,
  getResearchRuns,
  getWatchlist,
  seedCompanies,
  syncMarketData,
} from '../services/api';

export function DashboardPage() {
  const overview = useApiData(getMarketOverview);
  const watchlist = useApiData(getWatchlist);
  const runs = useApiData(getResearchRuns);
  const portfolio = useApiData(getPortfolio);

  const [query, setQuery] = useState('');
  const [sectorFilter, setSectorFilter] = useState('ALL');
  const [syncingSymbol, setSyncingSymbol] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [showAddCompany, setShowAddCompany] = useState(false);
  const [newSymbol, setNewSymbol] = useState('');
  const [newName, setNewName] = useState('');
  const [newSector, setNewSector] = useState('');
  const [addingCompany, setAddingCompany] = useState(false);

  const sectors = useMemo(() => {
    if (!watchlist.data) return ['ALL'];
    return ['ALL', ...Array.from(new Set(watchlist.data.map((w) => w.sector)))];
  }, [watchlist.data]);

  const enrichedWatchlist = useMemo(() => {
    if (!watchlist.data) return [];
    const runList = runs.data || [];
    const holdings = portfolio.data?.holdings || [];

    return watchlist.data.map((item) => {
      const latestRun = runList.find((r) => r.symbol === item.symbol && r.status !== 'QUEUED');
      const holding = holdings.find((h) => h.symbol === item.symbol);
      return {
        ...item,
        lastPriceInr: item.lastPriceInr || holding?.currentPriceInr || 0,
        latestRunId: item.latestRunId || latestRun?.runId || '',
        probabilityOutperform: latestRun?.predictedProbability ?? item.probabilityOutperform,
        verifiedCitationsCount: latestRun?.verifiedClaims ?? item.verifiedCitationsCount,
        blockedRumoursCount: latestRun?.blockedManipulations ?? item.blockedRumoursCount,
        inPortfolio: Boolean(holding) || item.inPortfolio,
      };
    });
  }, [watchlist.data, runs.data, portfolio.data]);

  const filteredWatchlist = useMemo(() => {
    const q = query.toLowerCase();
    return enrichedWatchlist.filter((item) => {
      const matchesSector = sectorFilter === 'ALL' || item.sector === sectorFilter;
      const matchesQuery =
        item.symbol.toLowerCase().includes(q) ||
        item.companyName.toLowerCase().includes(q) ||
        item.sector.toLowerCase().includes(q);
      return matchesSector && matchesQuery;
    });
  }, [enrichedWatchlist, query, sectorFilter]);

  const handleSync = async (symbol: string) => {
    setSyncingSymbol(symbol);
    setSyncNotice(null);
    try {
      const res = await syncMarketData(symbol);
      setSyncNotice({ tone: 'success', text: res.data.message });
      watchlist.reload();
      if (symbol === '^NSEI') {
        overview.reload();
      }
    } catch (err) {
      setSyncNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : `Failed to sync ${symbol}.`,
      });
    } finally {
      setSyncingSymbol(null);
    }
  };

  const handleSeed = async () => {
    setSyncNotice(null);
    try {
      await seedCompanies();
      setSyncNotice({ tone: 'success', text: 'Seeded default NSE company records.' });
      watchlist.reload();
    } catch (err) {
      setSyncNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to seed NSE companies.',
      });
    }
  };

  const handleAddCompany = async (e: FormEvent) => {
    e.preventDefault();
    if (!newSymbol.trim() || !newName.trim() || !newSector.trim()) return;
    setAddingCompany(true);
    setSyncNotice(null);
    try {
      const res = await createCompany({
        symbol: newSymbol.trim(),
        name: newName.trim(),
        sector: newSector.trim(),
      });
      setSyncNotice({
        tone: 'success',
        text: `Added ${res.data.symbol}.NS (${res.data.companyName}) to Watchlist.`,
      });
      setNewSymbol('');
      setNewName('');
      setNewSector('');
      setShowAddCompany(false);
      watchlist.reload();
    } catch (err) {
      setSyncNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to add company.',
      });
    } finally {
      setAddingCompany(false);
    }
  };

  if (overview.loading || watchlist.loading || runs.loading || portfolio.loading) {
    return <LoadingSkeleton rows={4} />;
  }

  const firstError = overview.error || watchlist.error || runs.error || portfolio.error;
  if (firstError || !overview.data || !watchlist.data || !runs.data || !portfolio.data) {
    return (
      <ErrorState
        message={firstError || 'Dashboard data is unavailable.'}
        onRetry={() => {
          overview.reload();
          watchlist.reload();
          runs.reload();
          portfolio.reload();
        }}
      />
    );
  }

  const mkt = overview.data;
  const pf = portfolio.data;
  const allCapsSatisfied =
    pf.holdings.every((h) => h.limitStatus !== 'BREACH') &&
    pf.sectorExposure.every((s) => s.weightPct <= s.maxLimitPct) &&
    pf.currentDrawdownPct <= pf.limits.drawdownCircuitBreakerPct &&
    pf.cashPct >= pf.limits.minCashBufferPct;

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">
            SignalDesk — NSE Research Desk
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {mkt.datasetScope} · <span className="text-emerald-300">{mkt.asOfLabel}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleSync('^NSEI')}
            disabled={syncingSymbol === '^NSEI'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/20 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingSymbol === '^NSEI' ? 'animate-spin' : ''}`} />
            {syncingSymbol === '^NSEI' ? 'Syncing ^NSEI...' : 'Sync NIFTY 50 (^NSEI)'}
          </button>
          <Link
            to="/research/RELIANCE"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            Inspect Flagship (RELIANCE)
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

      {syncNotice && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs ${
            syncNotice.tone === 'error'
              ? 'border-rose-500/40 bg-rose-950/30 text-rose-200'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          {syncNotice.text}
        </div>
      )}

      {/* Market Overview KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={mkt.benchmarkName}
          value={
            mkt.benchmarkLevel !== null
              ? mkt.benchmarkLevel.toLocaleString('en-IN', { maximumFractionDigits: 1 })
              : 'Not synced'
          }
          subtext={
            mkt.benchmark30dPct !== null
              ? `${formatSignedPct(mkt.benchmark30dPct, 2)} (30d)${mkt.marketRegime ? ` · ${mkt.marketRegime}` : ''}`
              : 'Click "Sync NIFTY 50 (^NSEI)" above to persist benchmark bars'
          }
          tone="info"
          icon={<BarChart3 className="h-4 w-4" />}
        />
        <StatCard
          label="Drawdown Circuit Breaker"
          value={`${pf.currentDrawdownPct.toFixed(1)}% / ${pf.limits.drawdownCircuitBreakerPct}%`}
          subtext={
            pf.currentDrawdownPct < pf.limits.drawdownCircuitBreakerPct
              ? 'Paper portfolio within circuit-breaker cap'
              : 'Circuit breaker triggered'
          }
          tone={
            pf.currentDrawdownPct < pf.limits.drawdownCircuitBreakerPct ? 'positive' : 'danger'
          }
          icon={<ShieldAlert className="h-4 w-4" />}
        />
        <StatCard
          label="Citation Faithfulness"
          value={
            mkt.citationFaithfulnessPct !== null ? `${mkt.citationFaithfulnessPct.toFixed(1)}%` : '—'
          }
          subtext={mkt.citationSummaryLabel || 'Claims verified against stored source evidence'}
          tone="positive"
          icon={<ShieldCheck className="h-4 w-4" />}
        />
        <StatCard
          label="Manipulations Blocked"
          value={String(mkt.manipulationBlockedCount)}
          subtext="Rumours & prompt injections stripped by guard"
          tone="warning"
          icon={<ShieldX className="h-4 w-4" />}
        />
      </div>

      {/* Watchlist + Portfolio Summary */}
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <SectionHeader
            title="NSE Equities Watchlist (.NS)"
            subtitle="Live Yahoo Finance OHLCV metrics, alpha vs NIFTY 50, and JudgeAgent 4-week probabilities."
            action={
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-500" />
                  <input
                    type="text"
                    aria-label="Filter companies by symbol, name, or sector"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter symbol or sector..."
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
                <button
                  type="button"
                  onClick={() => setShowAddCompany((s) => !s)}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Ticker
                </button>
              </div>
            }
          />

          {showAddCompany && (
            <form
              onSubmit={handleAddCompany}
              className="mb-4 grid gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs sm:grid-cols-4"
            >
              <input
                type="text"
                aria-label="NSE Symbol"
                placeholder="Symbol (e.g. WIPRO)"
                value={newSymbol}
                onChange={(e) => setNewSymbol(e.target.value.toUpperCase())}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-slate-100 focus:border-emerald-500 focus:outline-none"
                required
              />
              <input
                type="text"
                aria-label="Company Name"
                placeholder="Company Name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100 focus:border-emerald-500 focus:outline-none"
                required
              />
              <input
                type="text"
                aria-label="Sector"
                placeholder="Sector (e.g. IT Services)"
                value={newSector}
                onChange={(e) => setNewSector(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100 focus:border-emerald-500 focus:outline-none"
                required
              />
              <button
                type="submit"
                disabled={addingCompany}
                className="rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {addingCompany ? 'Adding...' : 'Save Company'}
              </button>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="pb-2.5 pr-3">Ticker</th>
                  <th className="pb-2.5 pr-3">Price / Alpha</th>
                  <th className="pb-2.5 pr-3">4W Forecast</th>
                  <th className="pb-2.5 pr-3">Evidence</th>
                  <th className="pb-2.5 pr-3">Risk</th>
                  <th className="pb-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredWatchlist.map((row) => (
                  <tr key={row.symbol} className="hover:bg-slate-800/35">
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-xs font-semibold text-slate-100">
                          {row.symbol}
                        </span>
                        {row.inPortfolio && (
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                            Held
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-400">
                        {row.companyName} · {row.sector}
                      </div>
                    </td>
                    <td className="py-3 pr-3 font-mono">
                      <div className={row.lastPriceInr > 0 ? 'text-slate-100' : 'text-slate-500'}>
                        {row.lastPriceInr > 0 ? `₹${row.lastPriceInr.toFixed(1)}` : 'Not synced'}
                      </div>
                      <div
                        className={`text-[11px] ${
                          row.alphaVsNiftyPct === null
                            ? 'text-slate-500'
                            : row.alphaVsNiftyPct >= 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {row.alphaVsNiftyPct !== null
                          ? `${formatSignedPct(row.alphaVsNiftyPct, 2)} α`
                          : '—'}
                      </div>
                    </td>
                    <td className="min-w-40 py-3 pr-4">
                      {row.probabilityOutperform !== null ? (
                        <ProbabilityMeter probability={row.probabilityOutperform} label="Outperform" />
                      ) : (
                        <span className="text-[11px] text-slate-500">No run yet</span>
                      )}
                    </td>
                    <td className="py-3 pr-3">
                      <div className="text-emerald-300">{row.verifiedCitationsCount} verified</div>
                      {row.blockedRumoursCount > 0 ? (
                        <div className="text-[11px] text-rose-300">
                          {row.blockedRumoursCount} blocked
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-500">0 anomalies</div>
                      )}
                    </td>
                    <td className="py-3 pr-3">
                      {row.riskTag ? (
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
                      ) : (
                        <span className="text-[11px] text-slate-500">—</span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSync(row.symbol)}
                          disabled={syncingSymbol === row.symbol}
                          title={`Sync ${row.symbol}.NS OHLCV`}
                          className="rounded-md border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-emerald-500/50 hover:text-emerald-300 disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`h-3 w-3 ${
                              syncingSymbol === row.symbol ? 'animate-spin' : ''
                            }`}
                          />
                        </button>
                        <Link
                          to={
                            row.latestRunId
                              ? `/research/${row.symbol}?runId=${encodeURIComponent(row.latestRunId)}`
                              : `/research/${row.symbol}`
                          }
                          className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300"
                        >
                          Report
                        </Link>
                        <Link
                          to={
                            row.latestRunId
                              ? `/debate/${row.symbol}?runId=${encodeURIComponent(row.latestRunId)}`
                              : `/debate/${row.symbol}`
                          }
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
                      <div>No NSE companies match your current filter.</div>
                      {watchlist.data.length === 0 && (
                        <button
                          type="button"
                          onClick={handleSeed}
                          className="mt-3 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                        >
                          Seed Default NSE Companies
                        </button>
                      )}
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
              subtitle="Risk-checked paper trading & hard caps"
              action={
                <Link
                  to="/portfolio"
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300"
                >
                  Trade &amp; Risk <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              }
            />

            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Simulated Paper Capital</span>
                <BriefcaseBusiness className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-100">
                ₹{pf.totalSimulatedCapitalInr.toLocaleString('en-IN')}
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
                Active Positions ({pf.holdings.length})
              </div>
              {pf.holdings.slice(0, 4).map((h) => (
                <div
                  key={h.symbol}
                  className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/40 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-slate-100">{h.symbol}</span>
                    <span className="ml-2 text-slate-400">{h.sector}</span>
                  </div>
                  <div className="font-mono font-semibold text-emerald-300">
                    {h.weightPct.toFixed(1)}%
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div
            className={`mt-4 rounded-lg border p-3 text-[11px] ${
              allCapsSatisfied
                ? 'border-emerald-500/20 bg-emerald-500/5 text-emerald-200'
                : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
            }`}
          >
            {allCapsSatisfied ? 'All risk caps satisfied: ' : 'Risk cap breach detected: '}
            Max position ≤ {pf.limits.maxSingleStockPct}%, Max sector ≤ {pf.limits.maxSectorPct}
            %, Min cash ≥ {pf.limits.minCashBufferPct}%, Drawdown {pf.currentDrawdownPct}% /{' '}
            {pf.limits.drawdownCircuitBreakerPct}% breaker.
          </div>
        </Card>
      </div>

      {/* Research Runs Ledger */}
      <Card>
        <SectionHeader
          title="Multi-Agent Research Runs Ledger"
          subtitle="Completed multi-agent evaluations — click any run to inspect the thesis or shock-test it."
          action={
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
              <History className="h-3.5 w-3.5" />
              Engine: {mkt.activeModels}
            </span>
          }
        />

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="pb-2.5 pr-3">Run ID</th>
                <th className="pb-2.5 pr-3">Ticker</th>
                <th className="pb-2.5 pr-3">Research Task</th>
                <th className="pb-2.5 pr-3">Judge Forecast</th>
                <th className="pb-2.5 pr-3">Evidence Audit</th>
                <th className="pb-2.5 text-right">Shock Test</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {runs.data.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    No AI research runs executed yet. Open any ticker’s Report page to run the
                    4-agent desk.
                  </td>
                </tr>
              ) : (
                runs.data.map((entry) => (
                  <tr key={entry.runId} className="hover:bg-slate-800/30">
                    <td className="py-2.5 pr-3 font-mono text-slate-400">{entry.runId}</td>
                    <td className="py-2.5 pr-3">
                      <Link
                        to={`/research/${entry.symbol}?runId=${encodeURIComponent(entry.runId)}`}
                        className="font-mono font-semibold text-emerald-300 hover:underline"
                      >
                        {entry.symbol}
                      </Link>
                    </td>
                    <td className="max-w-xs truncate py-2.5 pr-3 text-slate-300" title={entry.task}>
                      {entry.task}
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-slate-100">
                      {entry.status === 'QUEUED' ? (
                        <span className="text-slate-400">Queued (pending execution)</span>
                      ) : (
                        <>
                          {Math.round(entry.predictedProbability * 100)}% {entry.direction} (
                          {entry.horizon})
                        </>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="text-emerald-300">{entry.verifiedClaims} cited</span>
                      <span className="mx-1.5 text-slate-600">·</span>
                      <span className="text-amber-300">{entry.blockedManipulations} blocked</span>
                    </td>
                    <td className="py-2.5 text-right">
                      <Link
                        to={`/shock?runId=${encodeURIComponent(entry.runId)}&symbol=${encodeURIComponent(
                          entry.symbol
                        )}`}
                        className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20"
                      >
                        Inject Shock
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
