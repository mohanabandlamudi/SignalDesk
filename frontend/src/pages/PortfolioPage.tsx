import { FormEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  PieChart,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Card,
  ErrorState,
  LoadingSkeleton,
  SectionHeader,
  StatCard,
  formatSignedPct,
} from '../components/UiPrimitives';
import { useApiData } from '../hooks/useSignalDeskData';
import {
  executePaperTrade,
  getMarketData,
  getPortfolio,
  getWatchlist,
  resetPortfolio,
} from '../services/api';
import { PortfolioState } from '../types/signaldesk';

export function PortfolioPage() {
  const [searchParams] = useSearchParams();
  const portfolioState = useApiData(getPortfolio);
  const watchlistState = useApiData(getWatchlist);

  const [overridePortfolio, setOverridePortfolio] = useState<PortfolioState | null>(null);
  const [tradeSymbol, setTradeSymbol] = useState(
    (searchParams.get('symbol') || 'RELIANCE').toUpperCase()
  );
  const [tradeAction, setTradeAction] = useState<'BUY' | 'SELL'>(
    searchParams.get('action') === 'SELL' ? 'SELL' : 'BUY'
  );
  const [tradeQty, setTradeQty] = useState(10);
  const [customPrice, setCustomPrice] = useState<string>(searchParams.get('price') || '');
  const marketPriceState = useApiData(() => getMarketData(tradeSymbol, 5), [tradeSymbol]);
  const [submittingTrade, setSubmittingTrade] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [tradeFeedback, setTradeFeedback] = useState<{
    accepted: boolean;
    message: string;
  } | null>(null);

  if (portfolioState.loading && !overridePortfolio) {
    return <LoadingSkeleton rows={4} />;
  }

  const pf = overridePortfolio || portfolioState.data;
  if (portfolioState.error || !pf) {
    return (
      <ErrorState
        message={portfolioState.error || 'Could not load portfolio data.'}
        onRetry={portfolioState.reload}
      />
    );
  }

  const handleTrade = async (e: FormEvent) => {
    e.preventDefault();
    setSubmittingTrade(true);
    setTradeFeedback(null);
    try {
      const watchMatch = (watchlistState.data || []).find((w) => w.symbol === tradeSymbol);
      const holdingMatch = pf.holdings.find((h) => h.symbol === tradeSymbol);
      const sector = holdingMatch?.sector || watchMatch?.sector || 'Diversified';
      const marketRecords = marketPriceState.data?.records || [];
      const marketClose =
        marketRecords.length > 0 ? marketRecords[marketRecords.length - 1].close : 0;
      const parsedCustom = Number(customPrice);
      const price =
        Number.isFinite(parsedCustom) && parsedCustom > 0
          ? parsedCustom
          : holdingMatch?.currentPriceInr || watchMatch?.lastPriceInr || marketClose || 0;

      if (price <= 0) {
        setTradeFeedback({
          accepted: false,
          message: `No live price found for ${tradeSymbol}. Enter an execution price or sync OHLCV first.`,
        });
        return;
      }

      const res = await executePaperTrade({
        action: tradeAction,
        symbol: tradeSymbol,
        sector,
        shares: tradeQty,
        price,
        reason: 'Research outlook supports a paper position',
        portfolioName: 'default',
      });
      setOverridePortfolio(res.data.portfolio);
      setTradeFeedback({
        accepted: res.data.accepted,
        message: res.data.message,
      });
    } catch (err) {
      setTradeFeedback({
        accepted: false,
        message: err instanceof Error ? err.message : 'Paper trade rejected.',
      });
    } finally {
      setSubmittingTrade(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    setTradeFeedback(null);
    try {
      const res = await resetPortfolio();
      setOverridePortfolio(res.data);
      setTradeFeedback({
        accepted: true,
        message: 'Paper portfolio reset to default ₹10,00,000 state.',
      });
    } catch (err) {
      setTradeFeedback({
        accepted: false,
        message: err instanceof Error ? err.message : 'Failed to reset paper portfolio.',
      });
    } finally {
      setResetting(false);
    }
  };

  const selectedWatch = (watchlistState.data || []).find((w) => w.symbol === tradeSymbol);
  const selectedHolding = pf.holdings.find((h) => h.symbol === tradeSymbol);
  const marketRecords = marketPriceState.data?.records || [];
  const latestMarketPrice =
    marketRecords.length > 0 ? marketRecords[marketRecords.length - 1].close : 0;
  const parsedCustomPrice = Number(customPrice);
  const defaultPrice =
    selectedHolding?.currentPriceInr || selectedWatch?.lastPriceInr || latestMarketPrice || 0;
  const estimatedPrice =
    Number.isFinite(parsedCustomPrice) && parsedCustomPrice > 0 ? parsedCustomPrice : defaultPrice;
  const estimatedOrderValue = estimatedPrice * tradeQty;

  const symbols = (watchlistState.data || []).map((w) => w.symbol);
  const baseSymbolOptions =
    symbols.length > 0
      ? symbols
      : ['RELIANCE', 'HDFCBANK', 'SUNPHARMA', 'TCS', 'INFY', 'TATAMOTORS'];
  const tradeSymbolOptions = baseSymbolOptions.includes(tradeSymbol)
    ? baseSymbolOptions
    : [tradeSymbol, ...baseSymbolOptions];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">
            Paper Portfolio & Risk Engine
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {pf.asOfLabel} · Hard constraints: Max {pf.limits.maxSingleStockPct}% single position,{' '}
            {pf.limits.maxSectorPct}% sector, {pf.limits.minCashBufferPct}% min cash,{' '}
            {pf.limits.drawdownCircuitBreakerPct}% drawdown circuit-breaker.
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          disabled={resetting}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
        >
          <RotateCcw className={`h-3.5 w-3.5 ${resetting ? 'animate-spin' : ''}`} />
          Reset Paper Portfolio
        </button>
      </div>

      {/* Portfolio KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Simulated Paper Capital"
          value={`₹${pf.totalSimulatedCapitalInr.toLocaleString('en-IN')}`}
          subtext={`Cash: ₹${pf.cashBalanceInr.toLocaleString('en-IN')}`}
          tone="info"
          icon={<Wallet className="h-4 w-4" />}
        />
        <StatCard
          label="Invested vs Cash Buffer"
          value={`${pf.investedPct.toFixed(1)}% / ${pf.cashPct.toFixed(1)}%`}
          subtext={`Minimum cash reserve: ${pf.limits.minCashBufferPct}%`}
          tone={pf.cashPct >= pf.limits.minCashBufferPct ? 'positive' : 'danger'}
          icon={<PieChart className="h-4 w-4" />}
        />
        <StatCard
          label={pf.portfolioVolatilityPct !== null ? 'Portfolio Volatility (Ann.)' : 'Paper Total Return'}
          value={
            pf.portfolioVolatilityPct !== null
              ? `${pf.portfolioVolatilityPct.toFixed(1)}%`
              : formatSignedPct(pf.expectedAlphaPct, 2)
          }
          subtext={
            pf.portfolioVolatilityPct !== null
              ? `Expected tilt: ${formatSignedPct(pf.expectedAlphaPct)} vs NIFTY 50`
              : 'Realized + unrealized return vs initial capital'
          }
          tone={pf.expectedAlphaPct >= 0 ? 'positive' : 'warning'}
        />
        <StatCard
          label="Drawdown Circuit-Breaker"
          value={`${pf.currentDrawdownPct.toFixed(1)}% / ${pf.limits.drawdownCircuitBreakerPct}%`}
          subtext={
            pf.currentDrawdownPct < pf.limits.drawdownCircuitBreakerPct
              ? 'Active trading permitted'
              : 'Circuit-breaker triggered'
          }
          tone={
            pf.currentDrawdownPct < pf.limits.drawdownCircuitBreakerPct ? 'positive' : 'danger'
          }
          icon={<ShieldCheck className="h-4 w-4" />}
        />
      </div>

      {/* Correlation Notice */}
      {pf.correlationWarning && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div>
            <span className="font-semibold text-amber-300">Correlation &amp; Concentration Check: </span>
            {pf.correlationWarning}
          </div>
        </div>
      )}

      {/* Risk-Checked Paper Trade Ticket + Sector Exposure */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Paper Trade Form */}
        <Card>
          <SectionHeader
            title="Risk-Checked Paper Trade"
            subtitle={`Enforces ${pf.limits.maxSingleStockPct}% stock, ${pf.limits.maxSectorPct}% sector & ${pf.limits.minCashBufferPct}% min cash limits automatically.`}
            action={<ArrowLeftRight className="h-4 w-4 text-emerald-400" />}
          />

          <form onSubmit={handleTrade} className="space-y-3 text-xs">
            <div>
              <label htmlFor="trade-symbol" className="mb-1 block font-medium text-slate-300">
                NSE Symbol
              </label>
              <select
                id="trade-symbol"
                value={tradeSymbol}
                onChange={(e) => {
                  setTradeSymbol(e.target.value);
                  setCustomPrice('');
                }}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                {tradeSymbolOptions.map((sym) => (
                  <option key={sym} value={sym}>
                    {sym}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="trade-action" className="mb-1 block font-medium text-slate-300">
                  Action
                </label>
                <select
                  id="trade-action"
                  value={tradeAction}
                  onChange={(e) => setTradeAction(e.target.value as 'BUY' | 'SELL')}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="BUY">Paper BUY</option>
                  <option value="SELL">Paper SELL</option>
                </select>
              </div>
              <div>
                <label htmlFor="trade-qty" className="mb-1 block font-medium text-slate-300">
                  Quantity (Shares)
                </label>
                <input
                  id="trade-qty"
                  type="number"
                  min={1}
                  value={tradeQty}
                  onChange={(e) => {
                    const parsed = Math.floor(Number(e.target.value));
                    setTradeQty(Number.isFinite(parsed) && parsed >= 1 ? parsed : 1);
                  }}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="trade-price" className="mb-1 block font-medium text-slate-300">
                Execution Price (₹)
              </label>
              <input
                id="trade-price"
                type="number"
                step="0.05"
                min={0.05}
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value)}
                placeholder={defaultPrice > 0 ? `Auto: ₹${defaultPrice.toFixed(2)}` : 'Enter ₹ price or sync OHLCV'}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-[11px]">
              <span className="text-slate-400">
                {estimatedPrice > 0
                  ? `Est. Value (${tradeQty} × ₹${estimatedPrice.toFixed(1)})`
                  : 'Enter price or sync OHLCV'}
              </span>
              <span className="font-mono font-semibold text-slate-200">
                {estimatedPrice > 0
                  ? `₹${Math.round(estimatedOrderValue).toLocaleString('en-IN')}`
                  : '—'}
              </span>
            </div>

            <button
              type="submit"
              disabled={submittingTrade || estimatedPrice <= 0}
              className="w-full rounded-lg bg-emerald-500 px-4 py-2.5 font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {submittingTrade ? 'Checking Risk Limits...' : `Submit Paper ${tradeAction}`}
            </button>

            {tradeFeedback && (
              <div
                className={`rounded-lg border p-2.5 text-xs ${
                  tradeFeedback.accepted
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                    : 'border-rose-500/40 bg-rose-950/30 text-rose-200'
                }`}
              >
                {tradeFeedback.message}
              </div>
            )}
          </form>
        </Card>

        {/* Sector Exposure Chart */}
        <Card className="lg:col-span-2">
          <SectionHeader
            title={`Sector Exposure vs ${pf.limits.maxSectorPct}% Concentration Cap`}
            subtitle="Deterministic risk engine blocks trades that push any sector past 35%."
          />
          {pf.sectorExposure.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-xs text-slate-400">
              No active sector exposure (100% cash). Submit a Paper BUY trade to allocate capital.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={pf.sectorExposure} layout="vertical" margin={{ left: 30, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis
                    type="number"
                    domain={[0, Math.max(40, pf.limits.maxSectorPct + 5)]}
                    unit="%"
                    stroke="#94a3b8"
                    fontSize={11}
                  />
                  <YAxis
                    type="category"
                    dataKey="sector"
                    width={150}
                    stroke="#cbd5e1"
                    fontSize={11}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <ReferenceLine
                    x={pf.limits.maxSectorPct}
                    stroke="#f43f5e"
                    strokeDasharray="4 4"
                    label={{
                      value: `${pf.limits.maxSectorPct}% Cap`,
                      fill: '#fda4af',
                      fontSize: 11,
                      position: 'top',
                    }}
                  />
                  <Bar dataKey="weightPct" name="Sector Weight %" radius={[0, 6, 6, 0]}>
                    {pf.sectorExposure.map((entry) => (
                      <Cell
                        key={entry.sector}
                        fill={
                          entry.weightPct > pf.limits.maxSectorPct
                            ? '#f43f5e'
                            : entry.weightPct >= pf.limits.maxSectorPct * 0.85
                            ? '#f59e0b'
                            : '#10b981'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Holdings Table */}
      <Card>
        <SectionHeader
          title="Simulated Paper Holdings & Position Caps"
          subtitle={`Each position is capped at ${pf.limits.maxSingleStockPct}% of portfolio capital.`}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="pb-2.5 pr-3">Symbol</th>
                <th className="pb-2.5 pr-3">Sector</th>
                <th className="pb-2.5 pr-3">Qty / Price</th>
                <th className="pb-2.5 pr-3">Weight / Cap</th>
                <th className="pb-2.5 pr-3">4W Odds</th>
                <th className="pb-2.5 pr-3">Sim. Value</th>
                <th className="pb-2.5 text-right">Limit Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {pf.holdings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400">
                    No active paper holdings (100% cash). Use the Paper Trade ticket above to open a
                    position.
                  </td>
                </tr>
              ) : (
                pf.holdings.map((h) => (
                  <tr key={h.symbol} className="hover:bg-slate-800/35">
                    <td className="py-3 pr-3 font-mono font-semibold text-emerald-300">
                      <Link to={`/research/${h.symbol}`} className="hover:underline">
                        {h.symbol}
                      </Link>
                    </td>
                    <td className="py-3 pr-3 text-slate-300">{h.sector}</td>
                    <td className="py-3 pr-3 font-mono text-slate-200">
                      {h.quantity} @ ₹{h.currentPriceInr.toFixed(1)}
                    </td>
                    <td className="py-3 pr-3">
                      <span className="font-mono font-semibold text-slate-100">
                        {h.weightPct.toFixed(1)}%
                      </span>
                      <span className="text-slate-500"> / {h.maxAllowedPct}%</span>
                    </td>
                    <td className="py-3 pr-3 font-mono text-slate-200">
                      {h.probabilityOutperform !== null
                        ? `${Math.round(h.probabilityOutperform * 100)}%`
                        : '—'}
                    </td>
                    <td className="py-3 pr-3 font-mono text-slate-200">
                      ₹{Math.round(h.simulatedValueInr).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 text-right">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          h.limitStatus === 'WITHIN_LIMIT'
                            ? 'bg-emerald-500/10 text-emerald-300'
                            : h.limitStatus === 'NEAR_CAP'
                            ? 'bg-amber-500/10 text-amber-300'
                            : 'bg-rose-500/10 text-rose-300'
                        }`}
                      >
                        {h.limitStatus === 'BREACH' ? (
                          <>
                            <AlertTriangle className="h-3 w-3" />
                            Cap Breached
                          </>
                        ) : h.limitStatus === 'NEAR_CAP' ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" />
                            Near {h.maxAllowedPct}% Cap
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3 w-3" />
                            Within Limit
                          </>
                        )}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Stress Tests (-5% and -10%) */}
      <Card>
        <SectionHeader
          title="Portfolio Stress Tests (-5% and -10% NIFTY 50 Shocks)"
          subtitle={`Checks whether projected losses stay inside the ${pf.limits.drawdownCircuitBreakerPct}% drawdown circuit-breaker.`}
          action={<ShieldAlert className="h-4 w-4 text-amber-400" />}
        />

        {pf.stressTests.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-5 text-center text-xs text-slate-400">
            No stress-test scenarios returned for this portfolio yet.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {pf.stressTests.map((st) => (
              <div
                key={st.id}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-4"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-100">{st.name}</div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{st.description}</p>

                  <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-slate-900 p-2.5">
                      <div className="text-slate-400">Portfolio Impact</div>
                      <div className="mt-0.5 font-mono text-sm font-bold text-rose-300">
                        {st.estimatedPortfolioImpactPct.toFixed(1)}%
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-900 p-2.5">
                      <div className="text-slate-400">NIFTY 50 Shock</div>
                      <div className="mt-0.5 font-mono text-sm font-bold text-slate-300">
                        {st.benchmarkImpactPct.toFixed(1)}%
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 space-y-2 border-t border-slate-800/80 pt-3 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-slate-400">Most Exposed:</span>
                    {st.mostAffectedHoldings.map((sym) => (
                      <span
                        key={sym}
                        className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-200"
                      >
                        {sym}
                      </span>
                    ))}
                  </div>
                  <p className="text-[11px] text-emerald-300">{st.mitigationNote}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Recent Paper Trades Ledger */}
      <Card>
        <SectionHeader
          title="Recent Paper Trades Ledger"
          subtitle="Executed and risk-checked simulated trades persisted in your paper portfolio."
        />
        {!pf.recentTrades || pf.recentTrades.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-5 text-center text-xs text-slate-400">
            No paper trades executed yet. Submit a Paper BUY or SELL ticket above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="pb-2.5 pr-3">Executed</th>
                  <th className="pb-2.5 pr-3">Action</th>
                  <th className="pb-2.5 pr-3">Symbol</th>
                  <th className="pb-2.5 pr-3">Shares × Price</th>
                  <th className="pb-2.5 pr-3">Value</th>
                  <th className="pb-2.5 pr-3">Reason</th>
                  <th className="pb-2.5 text-right">Risk Guard</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {pf.recentTrades.map((tr, idx) => (
                  <tr key={`${tr.symbol}-${tr.executedAt}-${idx}`} className="hover:bg-slate-800/35">
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-400">
                      {tr.executedAt}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          tr.action === 'BUY'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {tr.action}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-slate-100">
                      {tr.symbol}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">
                      {tr.shares} @ ₹{tr.price.toFixed(1)}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-200">
                      ₹{Math.round(tr.value).toLocaleString('en-IN')}
                    </td>
                    <td className="max-w-xs truncate py-2.5 pr-3 text-slate-300" title={tr.reason}>
                      {tr.reason || '—'}
                    </td>
                    <td className="py-2.5 text-right">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          tr.riskChecksPassed
                            ? 'bg-emerald-500/10 text-emerald-300'
                            : 'bg-rose-500/10 text-rose-300'
                        }`}
                      >
                        {tr.riskChecksPassed ? 'Passed' : 'Blocked'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
