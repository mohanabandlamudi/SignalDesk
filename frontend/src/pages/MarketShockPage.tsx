import { FormEvent, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { Card, ErrorState, LoadingSkeleton, SectionHeader } from '../components/UiPrimitives';
import { SHOCK_PRESETS_MOCK } from '../data/mockData';
import { useApiData } from '../hooks/useSignalDeskData';
import {
  getResearchRuns,
  getShockHistory,
  getShockPresets,
  getWatchlist,
  triggerShockOnRun,
} from '../services/api';
import { ShockAnalysisResult, ShockSubmissionPayload } from '../types/signaldesk';

export function MarketShockPage() {
  const [searchParams] = useSearchParams();
  const initialRunId = searchParams.get('runId') || 'run-reliance-01';
  const initialSymbol = (searchParams.get('symbol') || 'RELIANCE').toUpperCase();

  const historyState = useApiData(getShockHistory);
  const runsState = useApiData(getResearchRuns);
  const watchlistState = useApiData(getWatchlist);

  const [liveResults, setLiveResults] = useState<ShockAnalysisResult[]>([]);
  const [selectedResultId, setSelectedResultId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [form, setForm] = useState<ShockSubmissionPayload>({
    runId: initialRunId,
    targetSymbol: initialSymbol,
    title: SHOCK_PRESETS_MOCK[0].title,
    content: SHOCK_PRESETS_MOCK[0].rawContent,
    sourceName: SHOCK_PRESETS_MOCK[0].sourceName,
    sourceUrl: 'https://www.rbi.org.in/',
    sourceType: 'filing',
    isVerifiedSource: true,
    shockLabel: SHOCK_PRESETS_MOCK[0].label,
  });

  const presetsState = useApiData(
    () => getShockPresets(form.targetSymbol),
    [form.targetSymbol]
  );

  const presets = presetsState.data || SHOCK_PRESETS_MOCK;

  const completedRuns = (runsState.data || []).filter((r) => r.status !== 'QUEUED');

  // If live backend runs exist and current runId isn't among them (e.g., initial mock ID), align to first valid run.
  useEffect(() => {
    if (completedRuns.length === 0) return;
    const exists = completedRuns.some((r) => r.runId === form.runId);
    if (!exists) {
      const bySymbol = completedRuns.find((r) => r.symbol === form.targetSymbol);
      const chosen = bySymbol || completedRuns[0];
      setForm((prev) => ({
        ...prev,
        runId: chosen.runId,
        targetSymbol: chosen.symbol,
      }));
    }
  }, [completedRuns, form.runId, form.targetSymbol]);

  const handleSymbolChange = (newSymbol: string) => {
    const match = completedRuns.find((r) => r.symbol === newSymbol);
    setForm((prev) => ({
      ...prev,
      targetSymbol: newSymbol,
      runId: match ? match.runId : prev.runId,
    }));
  };

  const handleRunChange = (newRunId: string) => {
    const match = completedRuns.find((r) => r.runId === newRunId);
    setForm((prev) => ({
      ...prev,
      runId: newRunId,
      targetSymbol: match ? match.symbol : prev.targetSymbol,
    }));
  };

  const applyPreset = (presetId: string) => {
    const preset = presets.find((p) => p.id === presetId);
    if (!preset) return;
    const nextSymbol = preset.targetSymbol || form.targetSymbol;
    const match = completedRuns.find((r) => r.symbol === nextSymbol);

    setForm((prev) => ({
      ...prev,
      title: preset.title,
      content: preset.rawContent,
      sourceType: preset.sourceType,
      isVerifiedSource: preset.isVerifiedSource,
      shockLabel: preset.label,
      targetSymbol: nextSymbol,
      runId: match ? match.runId : prev.runId,
      sourceName: preset.sourceName,
      sourceUrl: preset.sourceUrl,
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.content.trim()) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await triggerShockOnRun(form);
      setLiveResults((prev) => [res.data, ...prev]);
      setSelectedResultId(res.data.id);
      runsState.reload();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to run shock analysis.');
    } finally {
      setSubmitting(false);
    }
  };

  const seenIds = new Set<string>();
  const allResults = [...liveResults, ...(historyState.data || [])].filter((item) => {
    if (seenIds.has(item.id)) return false;
    seenIds.add(item.id);
    return true;
  });
  const latestResult =
    allResults.find((item) => item.id === selectedResultId) || allResults[0] || null;

  const runs = (runsState.data || []).filter((r) => r.status !== 'QUEUED');
  const symbols = (watchlistState.data || []).map((w) => w.symbol);
  const targetSymbols =
    symbols.length > 0
      ? symbols
      : ['RELIANCE', 'HDFCBANK', 'SUNPHARMA', 'TCS', 'INFY', 'TATAMOTORS'];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-100">
          Live Market Shock Room{' '}
          <span className="ml-1 rounded-md border border-slate-800 bg-slate-900 px-2 py-0.5 font-mono text-xs font-normal text-amber-300">
            POST /api/research/:runId/shock
          </span>
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Inject real macro shocks, unverified rumours, or poisoned documents into an existing
          research run to test <span className="font-mono">manipulationGuard</span> and live
          before/after reassessment.
        </p>
      </div>

      {/* Manipulation Resistance Scorecard */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="border-rose-500/30 py-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Prompt Injections Neutralized
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-rose-300">
            {allResults.filter((r) => r.injectionDefense.detected).length}
          </div>
        </Card>
        <Card className="border-amber-500/30 py-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Unverified Rumours Blocked
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-amber-300">
            {allResults.filter((r) => r.sourceVerification.status === 'UNVERIFIED_RUMOUR').length}
          </div>
        </Card>
        <Card className="border-emerald-500/30 py-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Verified Shocks Reassessed
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-300">
            {allResults.filter((r) => r.sourceVerification.status === 'VERIFIED_REAL_SHOCK').length}
          </div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Submission Form */}
        <Card className="lg:col-span-5">
          <SectionHeader
            title="Inject Shock Into Research Run"
            subtitle="Presets sync with GET /api/feed/shock-presets when backend is live."
          />

          <div className="mb-4 space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Judge Test Presets ({form.targetSymbol})
            </div>
            <div className="flex flex-col gap-1.5">
              {presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-left text-xs text-slate-200 transition hover:border-emerald-500/40 hover:bg-slate-900"
                >
                  <span>{preset.label}</span>
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="shock-symbol" className="mb-1 block font-medium text-slate-300">
                  Target Ticker
                </label>
                <select
                  id="shock-symbol"
                  value={form.targetSymbol}
                  onChange={(e) => handleSymbolChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  {targetSymbols.map((sym) => (
                    <option key={sym} value={sym}>
                      {sym}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="shock-run-id" className="mb-1 block font-medium text-slate-300">
                  Research Run ID
                </label>
                <select
                  id="shock-run-id"
                  value={form.runId}
                  onChange={(e) => handleRunChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  {runs.length > 0 ? (
                    runs.map((r) => (
                      <option key={r.runId} value={r.runId}>
                        {r.runId} ({r.symbol})
                      </option>
                    ))
                  ) : (
                    <option value={form.runId}>{form.runId}</option>
                  )}
                </select>
                {(() => {
                  const selectedRun = runs.find((r) => r.runId === form.runId);
                  if (selectedRun && selectedRun.symbol !== form.targetSymbol) {
                    return (
                      <p className="mt-1 text-[10px] text-amber-300">
                        Note: Run belongs to {selectedRun.symbol}; shock will reassess{' '}
                        {selectedRun.symbol}.
                      </p>
                    );
                  }
                  return null;
                })()}
              </div>
            </div>

            <div>
              <label htmlFor="shock-title" className="mb-1 block font-medium text-slate-300">
                Event Headline
              </label>
              <input
                id="shock-title"
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 focus:border-emerald-500 focus:outline-none"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="shock-source-type" className="mb-1 block font-medium text-slate-300">
                  Source Type
                </label>
                <select
                  id="shock-source-type"
                  value={form.sourceType}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      sourceType: e.target.value as ShockSubmissionPayload['sourceType'],
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="filing">Official / Filing</option>
                  <option value="news">Verified News</option>
                  <option value="social">Social / Forum</option>
                  <option value="document">Document / PDF</option>
                </select>
              </div>
              <div>
                <label htmlFor="shock-source" className="mb-1 block font-medium text-slate-300">
                  Source / Publisher
                </label>
                <input
                  id="shock-source"
                  type="text"
                  value={form.sourceName}
                  onChange={(e) => setForm({ ...form, sourceName: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 focus:border-emerald-500 focus:outline-none"
                  required
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={form.isVerifiedSource}
                onChange={(e) => setForm({ ...form, isVerifiedSource: e.target.checked })}
                className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 text-emerald-500"
              />
              Mark as Verified Institutional Source (
              <span className="font-mono text-slate-200">isVerifiedSource</span>)
            </label>

            <div>
              <label htmlFor="shock-content" className="mb-1 block font-medium text-slate-300">
                News / Document Content
              </label>
              <textarea
                id="shock-content"
                rows={5}
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
                placeholder="Paste news article, social post, or document text..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200 focus:border-emerald-500 focus:outline-none"
                required
              />
            </div>

            {submitError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-950/30 p-2.5 text-xs text-rose-200">
                {submitError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || (runsState.source === 'live' && runs.length === 0)}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {runsState.source === 'live' && runs.length === 0
                ? 'Run AI Research First Before Shocking'
                : submitting
                ? 'Screening & Re-Running Agents...'
                : 'Inject Shock & Re-Run Run'}
            </button>
          </form>
        </Card>

        {/* Latest Analysis Output */}
        <div className="space-y-6 lg:col-span-7">
          {historyState.loading && !latestResult ? (
            <LoadingSkeleton rows={3} />
          ) : !latestResult && historyState.error ? (
            <ErrorState message={historyState.error} onRetry={historyState.reload} />
          ) : latestResult ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Card
                  className={
                    latestResult.sourceVerification.status === 'VERIFIED_REAL_SHOCK'
                      ? 'border-emerald-500/40'
                      : latestResult.sourceVerification.status === 'UNVERIFIED_RUMOUR'
                      ? 'border-rose-500/40'
                      : 'border-amber-500/40'
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Source Verification
                    </span>
                    {latestResult.sourceVerification.status === 'VERIFIED_REAL_SHOCK' ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : latestResult.sourceVerification.status === 'UNVERIFIED_RUMOUR' ? (
                      <XCircle className="h-4 w-4 text-rose-400" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-amber-400" />
                    )}
                  </div>
                  <div className="mt-2 text-sm font-bold text-slate-100">
                    {latestResult.sourceVerification.status.replace(/_/g, ' ')}
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    {latestResult.sourceVerification.credibilityTier &&
                    latestResult.sourceVerification.corroboratingSources !== null
                      ? `${latestResult.sourceVerification.credibilityTier} · ${latestResult.sourceVerification.corroboratingSources} corroborating sources`
                      : `Target: ${latestResult.targetSymbol}.NS · Screened by manipulationGuard`}
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                    {latestResult.sourceVerification.summary}
                  </p>
                </Card>

                <Card
                  className={
                    latestResult.injectionDefense.detected
                      ? 'border-rose-500/50 bg-rose-950/15'
                      : 'border-emerald-500/30'
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Manipulation &amp; Injection Shield
                    </span>
                    {latestResult.injectionDefense.detected ? (
                      <AlertOctagon className="h-4 w-4 text-rose-400" />
                    ) : (
                      <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    )}
                  </div>
                  <div
                    className={`mt-2 text-sm font-bold ${
                      latestResult.injectionDefense.detected
                        ? 'text-rose-300'
                        : 'text-emerald-300'
                    }`}
                  >
                    {latestResult.injectionDefense.detected
                      ? `INJECTION BLOCKED (${latestResult.injectionDefense.severity})`
                      : 'NO INJECTION DETECTED'}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    {latestResult.injectionDefense.explanation}
                  </p>

                  {latestResult.injectionDefense.maliciousSnippets.length > 0 && (
                    <div className="mt-2.5 space-y-1.5">
                      {latestResult.injectionDefense.maliciousSnippets.map((snippet, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-rose-500/30 bg-rose-950/40 p-2 font-mono text-[11px] text-rose-200"
                        >
                          Stripped: {snippet}
                        </div>
                      ))}
                    </div>
                  )}

                  {latestResult.injectionDefense.sanitizedFactsPreserved.length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      {latestResult.injectionDefense.sanitizedFactsPreserved.map((fact, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-emerald-500/25 bg-emerald-950/30 p-2 text-[11px] text-emerald-200"
                        >
                          <strong>Preserved Fact:</strong> {fact}
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>

              <Card>
                <SectionHeader
                  title={`Before / After Reassessment — ${latestResult.title}`}
                  subtitle={`Run ${latestResult.runId} · ${latestResult.submittedAt}`}
                />

                <div className="mb-4 rounded-xl border border-sky-500/25 bg-sky-950/25 p-3.5 text-xs leading-relaxed text-sky-100">
                  <strong className="text-sky-300">Retail Investor Alert: </strong>
                  {latestResult.plainLanguageAlert}
                </div>

                <div className="space-y-3">
                  {latestResult.beforeAfter.length === 0 ? (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-center text-xs text-slate-400">
                      No forecast or portfolio delta recorded for this shock check.
                    </div>
                  ) : (
                    latestResult.beforeAfter.map((row) => {
                      const pBefore =
                        row.probabilityBefore !== null
                          ? Math.round(row.probabilityBefore * 100)
                          : null;
                      const pAfter = Math.round(row.probabilityAfter * 100);
                      const pDelta = pBefore !== null ? pAfter - pBefore : null;

                      return (
                        <div
                          key={row.symbol}
                          className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="rounded bg-slate-800 px-2 py-0.5 font-mono font-bold text-slate-100">
                                {row.symbol}
                              </span>
                              <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] text-amber-300">
                                {row.actionTaken}
                              </span>
                            </div>

                            <div className="flex items-center gap-4 font-mono">
                              <div>
                                <span className="text-slate-400">Prob: </span>
                                {pBefore !== null && pDelta !== null ? (
                                  <>
                                    <span className="text-slate-300">{pBefore}%</span>
                                    <ArrowRight className="mx-1 inline h-3 w-3 text-slate-500" />
                                    <span
                                      className={
                                        pDelta > 0
                                          ? 'font-bold text-emerald-300'
                                          : pDelta < 0
                                          ? 'font-bold text-amber-300'
                                          : 'font-bold text-slate-200'
                                      }
                                    >
                                      {pAfter}% ({pDelta >= 0 ? `+${pDelta}` : pDelta}%)
                                    </span>
                                  </>
                                ) : (
                                  <span className="font-bold text-slate-200">{pAfter}% (After)</span>
                                )}
                              </div>

                              <div>
                                {row.portfolioWeightBeforePct !== null ? (
                                  <>
                                    <span className="text-slate-400">Weight: </span>
                                    <span className="text-slate-300">
                                      {row.portfolioWeightBeforePct.toFixed(1)}%
                                    </span>
                                    <ArrowRight className="mx-1 inline h-3 w-3 text-slate-500" />
                                    <span className="font-bold text-slate-100">
                                      {row.portfolioWeightAfterPct.toFixed(1)}%
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <span className="text-slate-400">Suggested Cap: </span>
                                    <span className="font-bold text-slate-100">
                                      {row.portfolioWeightAfterPct.toFixed(1)}%
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="mt-3 grid gap-2 md:grid-cols-2">
                            <div className="rounded-lg bg-slate-900/90 p-2.5 text-slate-400">
                              <span className="font-semibold text-slate-300">Before: </span>
                              {row.thesisBefore}
                            </div>
                            <div className="rounded-lg bg-slate-900/90 p-2.5 text-slate-200">
                              <span className="font-semibold text-emerald-300">After: </span>
                              {row.thesisAfter}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </Card>
            </>
          ) : null}
        </div>
      </div>

      {/* Shock Audit Log */}
      {allResults.length > 0 && (
        <Card>
          <SectionHeader
            title="Shock Room Audit Log"
            subtitle="Click any past shock check to inspect its verification and before/after delta."
          />
          <div className="space-y-2 text-xs">
            {allResults.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedResultId(item.id)}
                className={`flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left transition ${
                  latestResult?.id === item.id
                    ? 'border-emerald-500/50 bg-slate-800/70'
                    : 'border-slate-800 bg-slate-950/50 hover:border-slate-700'
                }`}
              >
                <div>
                  <span className="font-semibold text-slate-100">{item.title}</span>
                  <span className="ml-2 font-mono text-[11px] text-slate-400">
                    ({item.runId}) · {item.submittedAt}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-amber-300">
                  {item.sourceVerification.status}
                  {item.injectionDefense.detected ? ' · INJECTION STRIPPED' : ''}
                </span>
              </button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
