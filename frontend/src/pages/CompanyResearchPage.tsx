import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  ExternalLink,
  FileText,
  Languages,
  MessagesSquare,
  Play,
  Plus,
  Quote,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Square,
  TrendingUp,
  Volume2,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CompanySelector } from '../components/CompanySelector';
import {
  Card,
  ErrorState,
  LoadingSkeleton,
  ProbabilityMeter,
  SectionHeader,
  VerificationBadge,
  formatSignedPct,
  isSafeHttpUrl,
} from '../components/UiPrimitives';
import { useApiData } from '../hooks/useSignalDeskData';
import {
  addFeedItem,
  executeResearchRun,
  getCompanyDetails,
  getCompanyReport,
  getFeed,
  getMarketData,
  getWatchlist,
  syncMarketData,
} from '../services/api';
import { CitationEvidence, CompanyResearchReport, FeedItem } from '../types/signaldesk';

export function CompanyResearchPage() {
  const { symbol = 'RELIANCE' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const runIdParam = searchParams.get('runId') || undefined;
  const normalizedSymbol = symbol.toUpperCase();
  const navigate = useNavigate();

  const watchlist = useApiData(getWatchlist);
  const companyState = useApiData(
    () => getCompanyDetails(normalizedSymbol),
    [normalizedSymbol]
  );
  const marketDataState = useApiData(
    () => getMarketData(normalizedSymbol, 60),
    [normalizedSymbol]
  );
  const reportState = useApiData(
    () => getCompanyReport(normalizedSymbol, runIdParam),
    [normalizedSymbol, runIdParam]
  );
  const feedState = useApiData(() => getFeed(normalizedSymbol), [normalizedSymbol]);

  const [overrideReport, setOverrideReport] = useState<CompanyResearchReport | null>(null);
  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  const [citationFilter, setCitationFilter] = useState<'ALL' | 'VERIFIED' | 'FLAGGED'>('ALL');
  const [selectedCitation, setSelectedCitation] = useState<CitationEvidence | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const [taskInput, setTaskInput] = useState(
    'Analyze 4-week relative outlook vs NIFTY 50, debt/margin trends, and manipulation risks.'
  );
  const [runningResearch, setRunningResearch] = useState(false);
  const [syncingData, setSyncingData] = useState(false);
  const [actionBanner, setActionBanner] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  const [feedTitle, setFeedTitle] = useState('');
  const [feedSource, setFeedSource] = useState('');
  const [feedSourceType, setFeedSourceType] = useState<'filing' | 'news' | 'social' | 'document'>('news');
  const [feedVerified, setFeedVerified] = useState(false);
  const [feedContent, setFeedContent] = useState('');
  const [addingFeed, setAddingFeed] = useState(false);

  useEffect(() => {
    setSelectedCitation(null);
    setCitationFilter('ALL');
    setOverrideReport((prev) => (prev && prev.runId === runIdParam ? prev : null));
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [normalizedSymbol, runIdParam]);

  useEffect(() => {
    setActionBanner(null);
  }, [normalizedSymbol]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  if (reportState.loading && !overrideReport) {
    return <LoadingSkeleton rows={4} />;
  }

  const report = overrideReport || reportState.data;
  if (!report && reportState.error) {
    return (
      <ErrorState
        message={reportState.error}
        onRetry={reportState.reload}
      />
    );
  }

  const chartSeries =
    marketDataState.data && marketDataState.data.records.length > 0
      ? marketDataState.data.records.map((r) => ({
          date: r.date,
          closePrice: r.close,
        }))
      : report?.priceHistory || [];

  const companyMeta = companyState.data;
  const displayName = companyMeta?.companyName || report?.companyName || `${normalizedSymbol}.NS`;
  const displaySector = companyMeta?.sector || report?.sector || 'NSE Equities';
  const latestChartClose =
    chartSeries.length > 0 ? chartSeries[chartSeries.length - 1].closePrice : 0;
  const firstChartClose = chartSeries.length > 0 ? chartSeries[0].closePrice : 0;
  const derivedChartReturn =
    firstChartClose > 0 && latestChartClose > 0
      ? Number((((latestChartClose - firstChartClose) / firstChartClose) * 100).toFixed(2))
      : 0;
  const displayLastPrice =
    (report?.lastPriceInr && report.lastPriceInr > 0 ? report.lastPriceInr : 0) ||
    (companyMeta?.lastPriceInr && companyMeta.lastPriceInr > 0 ? companyMeta.lastPriceInr : 0) ||
    latestChartClose;
  const displayChange30d =
    report?.change30dPct || companyMeta?.change30dPct || derivedChartReturn;
  const displayVol = report?.volatility30dPct ?? 0;

  const handleSync = async () => {
    setSyncingData(true);
    setActionBanner(null);
    try {
      const res = await syncMarketData(normalizedSymbol);
      setActionBanner({ tone: 'success', text: res.data.message });
      marketDataState.reload();
      companyState.reload();
      reportState.reload();
    } catch (err) {
      setActionBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : `Failed to sync ${normalizedSymbol}.`,
      });
    } finally {
      setSyncingData(false);
    }
  };

  const handleExecuteResearch = async (e: FormEvent) => {
    e.preventDefault();
    setRunningResearch(true);
    setActionBanner(null);
    try {
      const res = await executeResearchRun({
        companySymbol: normalizedSymbol,
        task: taskInput,
        language,
      });
      setOverrideReport(res.data);
      setSearchParams({ runId: res.data.runId });
      watchlist.reload();
      setActionBanner({
        tone: 'success',
        text: `Completed multi-agent run ${res.data.runId} for ${normalizedSymbol}.`,
      });
    } catch (err) {
      setActionBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to execute research run.',
      });
    } finally {
      setRunningResearch(false);
    }
  };

  const handleAddFeed = async (e: FormEvent) => {
    e.preventDefault();
    if (!feedTitle.trim() || !feedContent.trim()) return;
    setAddingFeed(true);
    setActionBanner(null);
    try {
      await addFeedItem({
        companySymbol: normalizedSymbol,
        title: feedTitle,
        sourceName: feedSource || 'External Feed',
        content: feedContent,
        sourceType: feedSourceType,
        isVerifiedSource: feedVerified,
      });
      setFeedTitle('');
      setFeedSource('');
      setFeedContent('');
      feedState.reload();
    } catch (err) {
      setActionBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to submit feed item.',
      });
    } finally {
      setAddingFeed(false);
    }
  };

  const toggleSpeech = () => {
    if (!report || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const text = language === 'hi' ? report.simpleExplanationHi : report.simpleExplanationEn;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const probPct = report ? Math.round(report.forecast.probability * 100) : 0;
  const detPct =
    report && report.forecast.deterministicModelProb !== null
      ? Math.round(report.forecast.deterministicModelProb * 100)
      : null;
  const filteredCitations = report
    ? report.citations.filter((c) => {
        if (citationFilter === 'VERIFIED') return c.verificationStatus === 'VERIFIED';
        if (citationFilter === 'FLAGGED') return c.verificationStatus !== 'VERIFIED';
        return true;
      })
    : [];

  const feedItems: FeedItem[] = feedState.data || [];

  return (
    <div className="space-y-6">
      {/* Header + Company Selector + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-mono text-sm font-bold text-emerald-300 ring-1 ring-emerald-500/30">
              {normalizedSymbol}.NS
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-slate-100">{displayName}</h1>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {displaySector}
            {report ? (
              <>
                {report.marketCapTier ? ` · ${report.marketCapTier}` : ''} · Run ID:{' '}
                <span className="font-mono text-emerald-300">{report.runId}</span>
              </>
            ) : (
              ' · No AI research run yet'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CompanySelector
            activeSymbol={normalizedSymbol}
            watchlist={watchlist.data}
            onSelect={(sym) => navigate(`/research/${sym}`)}
          />

          <button
            type="button"
            onClick={handleSync}
            disabled={syncingData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-emerald-400 ${syncingData ? 'animate-spin' : ''}`} />
            Sync Live NSE
          </button>

          {report && (
            <Link
              to={`/debate/${normalizedSymbol}?runId=${encodeURIComponent(report.runId)}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"
            >
              <MessagesSquare className="h-4 w-4" />
              View Debate
            </Link>
          )}
        </div>
      </div>

      {/* Execute Fresh Multi-Agent Research Run */}
      <Card className="border-slate-800 bg-slate-900/90">
        <form onSubmit={handleExecuteResearch} className="flex flex-wrap items-center gap-3">
          <div className="min-w-60 flex-1">
            <label htmlFor="research-task" className="sr-only">
              Research prompt for multi-agent desk
            </label>
            <input
              id="research-task"
              type="text"
              value={taskInput}
              onChange={(e) => setTaskInput(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              placeholder="Describe the research objective for Bull, Bear, MacroForensic & JudgeAgent..."
            />
          </div>
          <button
            type="submit"
            disabled={runningResearch}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {runningResearch ? 'Running 4-Agent Desk...' : 'Run AI Research'}
          </button>
          {report && (
            <Link
              to={`/shock?runId=${encodeURIComponent(report.runId)}&symbol=${encodeURIComponent(
                normalizedSymbol
              )}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Shock-Test Run
            </Link>
          )}
        </form>
      </Card>

      {actionBanner && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs ${
            actionBanner.tone === 'error'
              ? 'border-rose-500/40 bg-rose-950/30 text-rose-200'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          {actionBanner.text}
        </div>
      )}

      {/* Empty-run CTA when company has no research run yet */}
      {!report ? (
        <Card className="border-amber-500/30 bg-amber-500/5 p-6 text-center">
          <div className="text-sm font-semibold text-slate-100">
            No AI Research Run Yet for {normalizedSymbol}.NS
          </div>
          <p className="mx-auto mt-1.5 max-w-xl text-xs text-slate-400">
            Click <strong>Sync Live NSE</strong> above to pull the latest Yahoo Finance OHLCV bars,
            screen any feed items below, and click <strong>Run AI Research</strong> to generate the
            4-agent debate, probabilistic forecast, and verified citations.
          </p>
        </Card>
      ) : (
        <>
          {report.mixedSignalAlert && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <div className="font-semibold text-amber-300">Mixed Fundamental Signal Flagged</div>
                <p className="mt-0.5 leading-relaxed">{report.mixedSignalAlert}</p>
              </div>
            </div>
          )}

          {/* Forecast Card + Plain-Language Explanation */}
          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="flex flex-col justify-between border-emerald-500/25 lg:col-span-2">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>JUDGEAGENT FORECAST</span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                    {report.forecast.modelVersion}
                  </span>
                </div>

                <div className="mt-4 flex items-baseline gap-3">
                  <span className="text-5xl font-extrabold tracking-tight text-emerald-300">
                    {probPct}%
                  </span>
                  <div className="text-xs text-slate-300">
                    <div className="font-semibold">{report.forecast.targetOutcome}</div>
                    <div className="text-slate-400">{report.forecast.horizonLabel}</div>
                  </div>
                </div>

                <div className="mt-5">
                  <ProbabilityMeter
                    probability={report.forecast.probability}
                    band={report.forecast.uncertaintyBand}
                    label={
                      report.forecast.uncertaintyBand
                        ? 'Probabilistic Forecast & Uncertainty Band'
                        : 'Probabilistic Forecast (JudgeAgent)'
                    }
                  />
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
                    <div className="text-slate-400">30d Alpha vs NIFTY 50</div>
                    <div
                      className={`mt-0.5 font-mono text-sm font-semibold ${
                        report.forecast.relativeAlphaPct >= 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {formatSignedPct(report.forecast.relativeAlphaPct, 2)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
                    <div className="text-slate-400">
                      {detPct !== null ? 'Quant Baseline' : 'Calibrated Signal'}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100">
                      {detPct !== null ? `${detPct}%` : report.forecast.signalLabel}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2.5 border-t border-slate-800/80 pt-3">
                <p className="text-[11px] text-slate-400">
                  Direction: <strong>{report.forecast.direction}</strong> · Max 30d Drawdown:{' '}
                  {report.maxDrawdown30dPct.toFixed(1)}%
                </p>

                {report.tokenUsage && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-[11px] text-slate-300">
                    <span className="font-mono">
                      Run Usage: {report.tokenUsage.totalTokens.toLocaleString('en-IN')} tokens
                      {typeof report.tokenUsage.promptTokens === 'number' &&
                      typeof report.tokenUsage.completionTokens === 'number'
                        ? ` (${report.tokenUsage.promptTokens.toLocaleString('en-IN')} in / ${report.tokenUsage.completionTokens.toLocaleString('en-IN')} out)`
                        : ''}
                    </span>
                    {typeof report.tokenUsage.promptTokens === 'number' &&
                      typeof report.tokenUsage.completionTokens === 'number' &&
                      report.tokenUsage.model.includes('gpt-4o-mini') && (
                        <span className="font-mono text-emerald-300">
                          Est. API Cost: $
                          {(
                            (report.tokenUsage.promptTokens * 0.15 +
                              report.tokenUsage.completionTokens * 0.6) /
                            1_000_000
                          ).toFixed(4)}
                        </span>
                      )}
                  </div>
                )}

                {report.riskAssessment && (
                  <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-emerald-300">
                        {report.riskAssessment.recommendedAction.replace(/_/g, ' ')} ·{' '}
                        {report.riskAssessment.suggestedAllocationPct.toFixed(1)}% Suggested Cap
                      </span>
                      <Link
                        to={`/portfolio?symbol=${encodeURIComponent(normalizedSymbol)}&action=${
                          report.riskAssessment.recommendedAction.includes('SELL') ? 'SELL' : 'BUY'
                        }${displayLastPrice > 0 ? `&price=${displayLastPrice.toFixed(2)}` : ''}`}
                        className="rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400"
                      >
                        Simulate Paper Trade →
                      </Link>
                    </div>
                    {(typeof report.riskAssessment.shockMinus5PctImpact === 'number' ||
                      typeof report.riskAssessment.shockMinus10PctImpact === 'number') && (
                      <div className="mt-1.5 font-mono text-[11px] text-slate-400">
                        Stress Impact: -5% NIFTY = ₹
                        {Math.round(report.riskAssessment.shockMinus5PctImpact ?? 0).toLocaleString(
                          'en-IN'
                        )}{' '}
                        · -10% NIFTY = ₹
                        {Math.round(report.riskAssessment.shockMinus10PctImpact ?? 0).toLocaleString(
                          'en-IN'
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </Card>

            <Card className="flex flex-col justify-between lg:col-span-3">
              <div>
                <SectionHeader
                  title="Retail Investor Summary (In Simple Words)"
                  subtitle="Plain-language synthesis from JudgeAgent with mandatory risk disclosures."
                  action={
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                      >
                        <Languages className="h-3.5 w-3.5 text-emerald-400" />
                        {language === 'en' ? 'हिंदी में देखें' : 'View in English'}
                      </button>
                      <button
                        type="button"
                        onClick={toggleSpeech}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                        title="Read aloud using browser voice synthesis"
                      >
                        {isSpeaking ? (
                          <>
                            <Square className="h-3.5 w-3.5 text-rose-400" />
                            Stop
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3.5 w-3.5 text-sky-400" />
                            Listen
                          </>
                        )}
                      </button>
                    </div>
                  }
                />

                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-sm leading-relaxed text-slate-200">
                  {report.plainSummaryHeadline && (
                    <div className="mb-1.5 font-semibold text-emerald-300">
                      {report.plainSummaryHeadline}
                    </div>
                  )}
                  {language === 'en' ? report.simpleExplanationEn : report.simpleExplanationHi}
                </div>

                {report.whatNoiseWasIgnored && report.whatNoiseWasIgnored.length > 0 && (
                  <div className="mt-4 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5">
                    <div className="text-xs font-semibold text-amber-300">
                      Noise &amp; Manipulation Ignored
                    </div>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-300">
                      {report.whatNoiseWasIgnored.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="mt-4">
                  <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Technical Research Thesis
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">
                    {report.finalThesisTechnical}
                  </p>
                  {report.plainSummaryDisclaimer && (
                    <p className="mt-2 text-[11px] text-slate-500">{report.plainSummaryDisclaimer}</p>
                  )}
                </div>
              </div>

              {report.whatCouldGoWrong.length > 0 && (
                <div className="mt-4 rounded-xl border border-rose-500/20 bg-rose-500/5 p-3.5">
                  <div className="text-xs font-semibold text-rose-300">What Could Go Wrong?</div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-300">
                    {report.whatCouldGoWrong.map((risk, i) => (
                      <li key={i}>{risk}</li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      {/* Charts */}
      <div className={`grid gap-6 ${report ? 'lg:grid-cols-2' : ''}`}>
        <Card>
          <SectionHeader
            title={`${normalizedSymbol}.NS Price Trajectory (GET /api/market-data)`}
            subtitle={
              displayLastPrice > 0
                ? `Last Price: ₹${displayLastPrice.toFixed(1)} · 30d: ${formatSignedPct(
                    displayChange30d
                  )}${
                    typeof report?.dayChangePct === 'number'
                      ? ` · 1D: ${formatSignedPct(report.dayChangePct, 2)}`
                      : ''
                  }${
                    typeof report?.fiveDayReturnPct === 'number'
                      ? ` · 5D: ${formatSignedPct(report.fiveDayReturnPct, 2)}`
                      : ''
                  }${displayVol ? ` · Volatility: ${displayVol.toFixed(1)}%` : ''}`
                : 'No OHLCV price history synced yet'
            }
            action={<TrendingUp className="h-4 w-4 text-emerald-400" />}
          />
          {chartSeries.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-xs text-slate-400">
              No OHLCV price history synced yet. Click “Sync Live NSE” above.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartSeries}>
                  <defs>
                    <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} domain={['auto', 'auto']} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="closePrice"
                    name={`${normalizedSymbol} Close (₹)`}
                    stroke="#10b981"
                    strokeWidth={2}
                    fill="url(#priceFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        {report && (
          <Card>
            <SectionHeader
              title="Quarterly Revenue vs Debt & Free Cash Flow"
              subtitle="Fundamental context from verified corporate filings."
            />
            {report.financials.length === 0 ? (
              <div className="flex h-64 items-center justify-center text-xs text-slate-400">
                No structured quarterly financial table returned for this run; inspect verified
                filing excerpts below.
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.financials}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="quarter" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="revenueCr" name="Revenue (Cr)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="totalDebtCr" name="Total Debt (Cr)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    <Bar
                      dataKey="freeCashFlowCr"
                      name="Free Cash Flow (Cr)"
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        )}
      </div>

      {/* Citations & Evidence Ledger */}
      {report && (
        <Card>
          <SectionHeader
            title="Verified Citations (MongoDB Evidence Ledger)"
            subtitle="Any citation ID not present in verified run evidence is automatically stripped by the backend."
            action={
              <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1 text-xs">
                {(['ALL', 'VERIFIED', 'FLAGGED'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setCitationFilter(tab)}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      citationFilter === tab
                        ? 'bg-slate-800 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab === 'ALL'
                      ? `All (${report.citations.length})`
                      : tab === 'VERIFIED'
                      ? 'Verified Only'
                      : 'Blocked / Flagged'}
                  </button>
                ))}
              </div>
            }
          />

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-3 lg:col-span-2">
              {filteredCitations.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
                  No citations match the selected filter for {normalizedSymbol}.
                </div>
              ) : (
                filteredCitations.map((cit) => (
                  <button
                    key={cit.evidenceId}
                    type="button"
                    onClick={() => setSelectedCitation(cit)}
                    className={`w-full cursor-pointer rounded-xl border p-4 text-left transition ${
                      selectedCitation?.evidenceId === cit.evidenceId
                        ? 'border-emerald-500/50 bg-slate-800/60'
                        : cit.verificationStatus === 'VERIFIED'
                        ? 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                        : 'border-rose-500/30 bg-rose-950/15 hover:border-rose-500/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <FileText className="h-3.5 w-3.5 text-slate-400" />
                        <span className="font-mono font-semibold text-slate-200">
                          {cit.evidenceId}
                        </span>
                        <span className="text-slate-400">
                          · {cit.sourceName} · {cit.pageOrSection}
                        </span>
                      </div>
                      <VerificationBadge status={cit.verificationStatus} />
                    </div>

                    <div className="mt-2 text-xs font-medium text-slate-100">
                      Claim: {cit.claimSupported}
                    </div>

                    <blockquote className="mt-2 rounded-lg border-l-2 border-slate-700 bg-slate-900/90 px-3 py-2 text-xs italic text-slate-300">
                      “{cit.excerpt}”
                    </blockquote>

                    {cit.rejectionReason && (
                      <div className="mt-2 text-[11px] font-medium text-amber-300">
                        Guard Action: {cit.rejectionReason}
                      </div>
                    )}
                  </button>
                ))
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <BookOpen className="h-4 w-4 text-emerald-400" />
                Evidence Record Inspector
              </div>
              {selectedCitation ? (
                <div className="mt-4 space-y-3 text-xs">
                  <div>
                    <div className="text-slate-400">Source Name</div>
                    <div className="mt-0.5 font-medium text-slate-100">
                      {selectedCitation.sourceName}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg bg-slate-900 p-2.5">
                      <div className="text-slate-400">Evidence ID</div>
                      <div className="mt-0.5 font-mono text-slate-200">
                        {selectedCitation.evidenceId}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-900 p-2.5">
                      <div className="text-slate-400">
                        {selectedCitation.credibilityScore !== null ? 'Credibility' : 'Guard Status'}
                      </div>
                      <div className="mt-0.5 font-mono text-emerald-300">
                        {selectedCitation.credibilityScore !== null
                          ? `${selectedCitation.credibilityScore}/100`
                          : selectedCitation.verificationStatus}
                      </div>
                    </div>
                  </div>
                  {isSafeHttpUrl(selectedCitation.sourceUrl) && (
                    <a
                      href={selectedCitation.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-sky-300 hover:underline"
                    >
                      Open Source URL <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  <div>
                    <div className="flex items-center gap-1 text-slate-400">
                      <Quote className="h-3.5 w-3.5" /> Verified Excerpt
                    </div>
                    <p className="mt-1 rounded-lg border border-slate-800 bg-slate-900 p-3 leading-relaxed text-slate-200">
                      {selectedCitation.excerpt}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-xs leading-relaxed text-slate-400">
                  Select any citation card on the left to inspect its evidenceId, source link,
                  credibility score, and verbatim excerpt.
                </p>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* Screened News & Social Feed (GET/POST /api/feed) */}
      <Card>
        <SectionHeader
          title={`Live Feed & Manipulation Guard (${normalizedSymbol})`}
          subtitle="Every incoming feed item is screened by manipulationGuard.service before agents can read it."
        />

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-2.5 lg:col-span-2">
            {feedItems.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-5 text-center text-xs text-slate-400">
                No feed items recorded yet for {normalizedSymbol}. Add a feed item on the right to
                test the manipulation guard.
              </div>
            ) : (
              feedItems.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-xl border p-3.5 text-xs ${
                    item.scanStatus === 'CLEAN'
                      ? 'border-slate-800 bg-slate-950/60'
                      : 'border-rose-500/35 bg-rose-950/15'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-100">{item.title}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        item.scanStatus === 'CLEAN'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {item.scanStatus === 'CLEAN' ? (
                        <ShieldCheck className="h-3 w-3" />
                      ) : (
                        <ShieldAlert className="h-3 w-3" />
                      )}
                      {item.scanStatus}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    {item.sourceName} · {item.publishedAt}
                  </div>
                  <p className="mt-2 text-slate-300">{item.content}</p>
                  <div className="mt-1.5 text-[11px] text-amber-300">{item.scanNotes}</div>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleAddFeed}
            className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/80 p-4 text-xs"
          >
            <div className="font-semibold text-slate-200">Submit Feed Item (POST /api/feed)</div>
            <div>
              <label htmlFor="feed-title" className="mb-1 block text-slate-400">
                Headline
              </label>
              <input
                id="feed-title"
                type="text"
                value={feedTitle}
                onChange={(e) => setFeedTitle(e.target.value)}
                placeholder="e.g. Q4 Margin Guidance"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100 focus:border-emerald-500 focus:outline-none"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="feed-source-type" className="mb-1 block text-slate-400">
                  Source Type
                </label>
                <select
                  id="feed-source-type"
                  value={feedSourceType}
                  onChange={(e) =>
                    setFeedSourceType(e.target.value as 'filing' | 'news' | 'social' | 'document')
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="filing">filing</option>
                  <option value="news">news</option>
                  <option value="social">social</option>
                  <option value="document">document</option>
                </select>
              </div>
              <div>
                <label htmlFor="feed-source" className="mb-1 block text-slate-400">
                  Source Name
                </label>
                <input
                  id="feed-source"
                  type="text"
                  value={feedSource}
                  onChange={(e) => setFeedSource(e.target.value)}
                  placeholder="NSE / Telegram"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-[11px] text-slate-300">
              <input
                type="checkbox"
                checked={feedVerified}
                onChange={(e) => setFeedVerified(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 text-emerald-500"
              />
              Verified institutional source
            </label>
            <div>
              <label htmlFor="feed-content" className="mb-1 block text-slate-400">
                Content
              </label>
              <textarea
                id="feed-content"
                rows={3}
                value={feedContent}
                onChange={(e) => setFeedContent(e.target.value)}
                placeholder="Paste article or rumour text to run manipulation guard..."
                className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-100 focus:border-emerald-500 focus:outline-none"
                required
              />
            </div>
            <button
              type="submit"
              disabled={addingFeed}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {addingFeed ? 'Scanning...' : 'Screen & Add to Feed'}
            </button>
          </form>
        </div>
      </Card>
    </div>
  );
}
