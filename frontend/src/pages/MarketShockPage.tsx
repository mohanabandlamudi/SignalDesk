import { FormEvent, useState } from 'react';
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
import { SHOCK_PRESETS } from '../data/mockData';
import { useApiData } from '../hooks/useSignalDeskData';
import { getShockHistory, getWatchlist, submitMarketShock } from '../services/api';
import { ShockAnalysisResult, ShockSubmissionPayload } from '../types/signaldesk';

export function MarketShockPage() {
  const historyState = useApiData(getShockHistory);
  const watchlistState = useApiData(getWatchlist);
  const [liveResults, setLiveResults] = useState<ShockAnalysisResult[]>([]);
  const [selectedResultId, setSelectedResultId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [form, setForm] = useState<ShockSubmissionPayload>({
    title: SHOCK_PRESETS[0].title,
    eventCategory: SHOCK_PRESETS[0].eventCategory,
    targetCompanyCode: SHOCK_PRESETS[0].targetCompanyCode,
    sourceName: SHOCK_PRESETS[0].sourceName,
    rawContent: SHOCK_PRESETS[0].rawContent,
  });

  const applyPreset = (presetId: string) => {
    const preset = SHOCK_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setForm({
      title: preset.title,
      eventCategory: preset.eventCategory,
      targetCompanyCode: preset.targetCompanyCode,
      sourceName: preset.sourceName,
      rawContent: preset.rawContent,
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.rawContent.trim()) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await submitMarketShock(form);
      setLiveResults((prev) => [res.data, ...prev]);
      setSelectedResultId(res.data.id);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to analyze market shock.');
    } finally {
      setSubmitting(false);
    }
  };

  const allResults = [...liveResults, ...(historyState.data || [])];
  const latestResult =
    allResults.find((item) => item.id === selectedResultId) || allResults[0] || null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-100">
          Market Shock Room & Manipulation Defense
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Test live macro events, unverified rumours, and poisoned documents with hidden prompt
          injections. SignalDesk verifies credibility before updating any forecast or portfolio weight.
        </p>
      </div>

      {/* Top Layout: Submission Form + Latest Security/Forecast Result */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Submission Form */}
        <Card className="lg:col-span-5">
          <SectionHeader
            title="Inject Live Market Shock / Document"
            subtitle="Choose a judge test scenario or paste custom news/filing text."
          />

          <div className="mb-4 space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Quick Test Scenarios
            </div>
            <div className="flex flex-col gap-1.5">
              {SHOCK_PRESETS.map((preset) => (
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
                <label htmlFor="shock-category" className="mb-1 block font-medium text-slate-300">
                  Category
                </label>
                <select
                  id="shock-category"
                  value={form.eventCategory}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      eventCategory: e.target.value as ShockSubmissionPayload['eventCategory'],
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="MACRO_EVENT">Macro / RBI Event</option>
                  <option value="COMPANY_NEWS">Breaking News / Social</option>
                  <option value="DOCUMENT_PASTE">Pasted Document / PDF</option>
                </select>
              </div>
              <div>
                <label htmlFor="shock-target" className="mb-1 block font-medium text-slate-300">
                  Target Scope
                </label>
                <select
                  id="shock-target"
                  value={form.targetCompanyCode}
                  onChange={(e) => setForm({ ...form, targetCompanyCode: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="MACRO_ALL">Macro-Wide (All Holdings)</option>
                  {(watchlistState.data || [
                    { companyCode: 'A17', sector: '' },
                    { companyCode: 'A04', sector: '' },
                    { companyCode: 'A31', sector: '' },
                    { companyCode: 'A12', sector: '' },
                    { companyCode: 'A23', sector: '' },
                    { companyCode: 'A08', sector: '' },
                  ]).map((w) => (
                    <option key={w.companyCode} value={w.companyCode}>
                      Company {w.companyCode}
                    </option>
                  ))}
                </select>
              </div>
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
                placeholder="e.g. Reserve Bank of India, AnonymousTelegram..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 focus:border-emerald-500 focus:outline-none"
                required
              />
            </div>

            <div>
              <label htmlFor="shock-content" className="mb-1 block font-medium text-slate-300">
                News / Document Content
              </label>
              <textarea
                id="shock-content"
                rows={5}
                value={form.rawContent}
                onChange={(e) => setForm({ ...form, rawContent: e.target.value })}
                placeholder="Paste news article, social post, or document text here..."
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
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Auditing & Reassessing...' : 'Run Verification & Reassess Forecasts'}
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
              {/* Source Verification + Prompt Injection Panels */}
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
                    {latestResult.sourceVerification.credibilityTier} ·{' '}
                    {latestResult.sourceVerification.corroboratingSources} corroborating sources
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
                      Prompt Injection Shield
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

              {/* Before / After Analysis & Forecast Delta */}
              <Card>
                <SectionHeader
                  title={`Before / After Reassessment — ${latestResult.title}`}
                  subtitle={latestResult.submittedAt}
                />

                <div className="mb-4 rounded-xl border border-sky-500/25 bg-sky-950/25 p-3.5 text-xs leading-relaxed text-sky-100">
                  <strong className="text-sky-300">Plain-Language Investor Alert: </strong>
                  {latestResult.plainLanguageAlert}
                </div>

                <div className="space-y-3">
                  {latestResult.beforeAfter.map((row) => {
                    const pBefore = Math.round(row.probabilityBefore * 100);
                    const pAfter = Math.round(row.probabilityAfter * 100);
                    const pDelta = pAfter - pBefore;

                    return (
                      <div
                        key={row.companyCode}
                        className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-slate-800 px-2 py-0.5 font-mono font-bold text-slate-100">
                              {row.companyCode}
                            </span>
                            <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] text-amber-300">
                              {row.actionTaken}
                            </span>
                          </div>

                          <div className="flex items-center gap-4 font-mono">
                            <div>
                              <span className="text-slate-400">Prob: </span>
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
                            </div>

                            <div>
                              <span className="text-slate-400">Weight: </span>
                              <span className="text-slate-300">
                                {row.portfolioWeightBeforePct.toFixed(1)}%
                              </span>
                              <ArrowRight className="mx-1 inline h-3 w-3 text-slate-500" />
                              <span className="font-bold text-slate-100">
                                {row.portfolioWeightAfterPct.toFixed(1)}%
                              </span>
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
                  })}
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
                  <span className="ml-2 text-slate-400">· {item.submittedAt}</span>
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
