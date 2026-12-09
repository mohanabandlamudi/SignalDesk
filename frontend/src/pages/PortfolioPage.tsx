import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  PieChart,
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
import { getPortfolio } from '../services/api';

export function PortfolioPage() {
  const portfolioState = useApiData(getPortfolio);

  if (portfolioState.loading) {
    return <LoadingSkeleton rows={4} />;
  }

  if (portfolioState.error || !portfolioState.data) {
    return (
      <ErrorState
        message={portfolioState.error || 'Could not load portfolio data.'}
        onRetry={portfolioState.reload}
      />
    );
  }

  const pf = portfolioState.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-100">
          Paper Portfolio & Risk Management
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          {pf.asOfCutoff} · Enforces hard caps: Max {pf.limits.maxSingleStockPct}% single stock,{' '}
          {pf.limits.maxSectorPct}% single sector, {pf.limits.maxDrawdownLimitPct}% stress drawdown.
        </p>
      </div>

      {/* Portfolio KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Simulated Paper Capital"
          value={`₹${(pf.totalSimulatedCapitalInr / 100000).toFixed(2)} L`}
          subtext="100% paper simulation · Zero real trades"
          tone="info"
          icon={<Wallet className="h-4 w-4" />}
        />
        <StatCard
          label="Invested vs Cash Buffer"
          value={`${pf.investedPct.toFixed(1)}% / ${pf.cashPct.toFixed(1)}%`}
          subtext="Cash buffer dampens shock drawdowns"
          tone="positive"
          icon={<PieChart className="h-4 w-4" />}
        />
        <StatCard
          label="Portfolio Volatility (Ann.)"
          value={`${pf.portfolioVolatilityPct.toFixed(1)}%`}
          subtext={`Expected 4W tilt: ${formatSignedPct(pf.expected4wAlphaPct)} vs benchmark`}
          tone="neutral"
        />
        <StatCard
          label="Stress Max Drawdown"
          value={`${pf.estimatedMaxDrawdownPct.toFixed(1)}%`}
          subtext={`Limit: ${pf.limits.maxDrawdownLimitPct.toFixed(1)}% max`}
          tone={
            pf.estimatedMaxDrawdownPct < pf.limits.maxDrawdownLimitPct ? 'positive' : 'danger'
          }
          icon={<ShieldCheck className="h-4 w-4" />}
        />
      </div>

      {/* Correlation Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <div>
          <span className="font-semibold text-amber-300">Correlation & Concentration Check: </span>
          {pf.correlationWarning}
        </div>
      </div>

      {/* Sector Exposure & Cash Allocation */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <SectionHeader
            title="Sector Exposure vs 30% Concentration Cap"
            subtitle="Deterministic risk optimizer prevents over-allocation to any single NSE sector."
          />
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pf.sectorExposure} layout="vertical" margin={{ left: 30, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  type="number"
                  domain={[0, Math.max(35, pf.limits.maxSectorPct + 5)]}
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
                      fill={entry.weightPct >= 25 ? '#f59e0b' : '#10b981'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Cash Allocation Breakdown */}
        <Card className="flex flex-col justify-between">
          <div>
            <SectionHeader
              title="Capital & Cash Allocation"
              subtitle="Maintains liquidity reserve for volatility & shock rebalancing."
            />
            <div className="mt-3 space-y-3">
              <div>
                <div className="mb-1.5 flex justify-between text-xs">
                  <span className="text-slate-300">Equity Holdings ({pf.holdings.length} stocks)</span>
                  <span className="font-mono font-semibold text-emerald-300">
                    {pf.investedPct.toFixed(1)}%
                  </span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-emerald-500"
                    style={{ width: `${pf.investedPct}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex justify-between text-xs">
                  <span className="text-slate-300">Simulated Cash Reserve</span>
                  <span className="font-mono font-semibold text-sky-300">
                    {pf.cashPct.toFixed(1)}%
                  </span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full bg-sky-500" style={{ width: `${pf.cashPct}%` }} />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Cash Balance</span>
              <span className="font-mono text-slate-200">
                ₹{((pf.totalSimulatedCapitalInr * pf.cashPct) / 100).toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Single-Stock Ceiling</span>
              <span className="font-mono text-emerald-300">
                {pf.limits.maxSingleStockPct.toFixed(1)}%
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Sector Ceiling</span>
              <span className="font-mono text-emerald-300">
                {pf.limits.maxSectorPct.toFixed(1)}%
              </span>
            </div>
          </div>
        </Card>
      </div>

      {/* Holdings Table */}
      <Card>
        <SectionHeader
          title="Simulated Holdings & Position Limit Compliance"
          subtitle="Weights are constrained by calibrated probability, volatility, and 10% single-stock cap."
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="pb-2.5 pr-3">Company</th>
                <th className="pb-2.5 pr-3">Sector</th>
                <th className="pb-2.5 pr-3">Weight / Cap</th>
                <th className="pb-2.5 pr-3">4W Outperform Odds</th>
                <th className="pb-2.5 pr-3">Sim. Allocation</th>
                <th className="pb-2.5 pr-3">Risk Share</th>
                <th className="pb-2.5 text-right">Limit Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {pf.holdings.map((h) => (
                <tr key={h.companyCode} className="hover:bg-slate-800/35">
                  <td className="py-3 pr-3 font-mono font-semibold text-emerald-300">
                    <Link to={`/research/${h.companyCode}`} className="hover:underline">
                      {h.companyCode}
                    </Link>
                  </td>
                  <td className="py-3 pr-3 text-slate-300">{h.sector}</td>
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-slate-100">
                        {h.weightPct.toFixed(1)}%
                      </span>
                      <span className="text-slate-500">/ {h.maxAllowedPct}%</span>
                    </div>
                  </td>
                  <td className="py-3 pr-3 font-mono text-slate-200">
                    {Math.round(h.probabilityOutperform * 100)}%
                  </td>
                  <td className="py-3 pr-3 font-mono text-slate-200">
                    ₹{h.simulatedValueInr.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 pr-3 font-mono text-slate-300">
                    {h.riskContributionPct.toFixed(1)}%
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
                          Near 10% Cap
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
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Stress Tests */}
      <Card>
        <SectionHeader
          title="Adverse Scenario Stress Tests"
          subtitle="Evaluates whether the paper portfolio survives crashes and macro shocks within the 15% drawdown limit."
          action={<ShieldAlert className="h-4 w-4 text-amber-400" />}
        />

        <div className="grid gap-4 md:grid-cols-3">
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
                    <div className="text-slate-400">Benchmark Impact</div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-slate-300">
                      {st.benchmarkImpactPct.toFixed(1)}%
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2 border-t border-slate-800/80 pt-3 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-400">Exposed:</span>
                  {st.mostAffectedHoldings.map((code) => (
                    <span
                      key={code}
                      className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-200"
                    >
                      {code}
                    </span>
                  ))}
                </div>
                <p className="text-[11px] text-emerald-300">{st.mitigationNote}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
