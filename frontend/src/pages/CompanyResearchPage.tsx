import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  FileText,
  Languages,
  MessagesSquare,
  Quote,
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
} from '../components/UiPrimitives';
import { useApiData } from '../hooks/useSignalDeskData';
import { getCompanyReport, getWatchlist } from '../services/api';
import { CitationEvidence } from '../types/signaldesk';

export function CompanyResearchPage() {
  const { companyCode = 'A17' } = useParams();
  const normalizedCode = companyCode.toUpperCase();
  const navigate = useNavigate();

  const watchlist = useApiData(getWatchlist);
  const reportState = useApiData(() => getCompanyReport(normalizedCode), [normalizedCode]);

  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  const [citationFilter, setCitationFilter] = useState<'ALL' | 'VERIFIED' | 'FLAGGED'>('ALL');
  const [selectedCitation, setSelectedCitation] = useState<CitationEvidence | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    setSelectedCitation(null);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [companyCode]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  if (reportState.loading) {
    return <LoadingSkeleton rows={4} />;
  }

  if (reportState.error || !reportState.data) {
    return (
      <ErrorState
        message={reportState.error || `Could not load report for ${companyCode}.`}
        onRetry={reportState.reload}
      />
    );
  }

  const report = reportState.data;
  const probPct = Math.round(report.forecast.probability * 100);
  const detPct = Math.round(report.forecast.deterministicModelProb * 100);

  const filteredCitations = report.citations.filter((c) => {
    if (citationFilter === 'VERIFIED') return c.verificationStatus === 'VERIFIED';
    if (citationFilter === 'FLAGGED') return c.verificationStatus !== 'VERIFIED';
    return true;
  });

  const toggleSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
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

  return (
    <div className="space-y-6">
      {/* Header + Company Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-mono text-sm font-bold text-emerald-300 ring-1 ring-emerald-500/30">
              {report.companyCode}
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-slate-100">
              Company {report.companyCode} Research Report
            </h1>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {report.sector} · {report.marketCapTier} · Historical Snapshot:{' '}
            <span className="text-amber-300">{report.forecast.asOfCutoff}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CompanySelector
            activeCode={report.companyCode}
            watchlist={watchlist.data}
            onSelect={(code) => navigate(`/research/${code}`)}
          />

          <Link
            to={`/debate/${report.companyCode}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"
          >
            <MessagesSquare className="h-4 w-4" />
            View 4-Agent Debate
          </Link>
        </div>
      </div>

      {/* Mixed Signal Alert */}
      {report.mixedSignalAlert && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div>
            <div className="font-semibold text-amber-300">Mixed Fundamental Signal Flagged</div>
            <p className="mt-0.5 leading-relaxed">{report.mixedSignalAlert}</p>
          </div>
        </div>
      )}

      {/* Top Row: Calibrated Forecast Card + Plain-Language Investor Card */}
      <div className="grid gap-6 lg:grid-cols-5">
        {/* Forecast Card */}
        <Card className="flex flex-col justify-between border-emerald-500/25 lg:col-span-2">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>CALIBRATED FORECAST</span>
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
                label="Calibrated Probability & Uncertainty Band"
              />
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
                <div className="text-slate-400">Quant Baseline</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100">
                  {detPct}%
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
                <div className="text-slate-400">Historical Brier</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-emerald-300">
                  {report.forecast.historicalBrierScore.toFixed(3)}
                </div>
              </div>
            </div>
          </div>

          <p className="mt-4 text-[11px] text-slate-400">
            Forecast probability is generated separately by the statistical calibration engine and
            cross-checked by the Judge Agent.
          </p>
        </Card>

        {/* Plain-Language Investor Explanation */}
        <Card className="flex flex-col justify-between lg:col-span-3">
          <div>
            <SectionHeader
              title="In Simple Words (Investor-Friendly Summary)"
              subtitle="Zero jargon explanation of what the evidence says and what could go wrong."
              action={
                <div className="flex items-center gap-2">
                  <button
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
              {language === 'en' ? report.simpleExplanationEn : report.simpleExplanationHi}
            </div>

            <div className="mt-4">
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Technical Research Thesis
              </div>
              <p className="text-xs leading-relaxed text-slate-300">
                {report.finalThesisTechnical}
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-rose-500/20 bg-rose-500/5 p-3.5">
            <div className="text-xs font-semibold text-rose-300">What Could Go Wrong?</div>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-300">
              {report.whatCouldGoWrong.map((risk, i) => (
                <li key={i}>{risk}</li>
              ))}
            </ul>
          </div>
        </Card>
      </div>

      {/* Charts Row: Scaled Price Trend + Quarterly Financials */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <SectionHeader
            title="Scaled Price Trajectory (Up to Cutoff T)"
            subtitle={`Last Price: ${report.scaledLastPrice.toFixed(1)} · 30d: ${formatSignedPct(
              report.change30dPct
            )} · 30d Volatility: ${report.volatility30dPct.toFixed(1)}%`}
            action={<TrendingUp className="h-4 w-4 text-emerald-400" />}
          />
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={report.priceHistory}>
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
                  dataKey="scaledPrice"
                  name={`${report.companyCode} Scaled Price`}
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="url(#priceFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <SectionHeader
            title="Quarterly Revenue vs Debt & EBITDA Margin"
            subtitle="Detects growth-versus-leverage divergence from verified filings."
          />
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
                <Bar dataKey="freeCashFlowCr" name="Free Cash Flow (Cr)" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Citations & Evidence Passages Ledger */}
      <Card>
        <SectionHeader
          title="Verified Citations & Manipulation Quarantine Ledger"
          subtitle="Every factual claim maps to a document ID, page/section, passage number, and verbatim quote."
          action={
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1 text-xs">
              {(['ALL', 'VERIFIED', 'FLAGGED'] as const).map((tab) => (
                <button
                  key={tab}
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
                No citations match the selected filter for Company {report.companyCode}.
              </div>
            ) : (
              filteredCitations.map((cit) => (
                <button
                  key={cit.id}
                  type="button"
                  onClick={() => setSelectedCitation(cit)}
                  className={`w-full cursor-pointer rounded-xl border p-4 text-left transition ${
                    selectedCitation?.id === cit.id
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
                        {cit.documentId}
                      </span>
                      <span className="text-slate-400">
                        · {cit.pageOrSection} · Passage #{cit.passageNumber}
                      </span>
                    </div>
                    <VerificationBadge status={cit.verificationStatus} />
                  </div>

                  <div className="mt-2 text-xs font-medium text-slate-100">
                    Claim: {cit.claimSupported}
                  </div>

                  <blockquote className="mt-2 rounded-lg border-l-2 border-slate-700 bg-slate-900/90 px-3 py-2 text-xs italic text-slate-300">
                    “{cit.exactQuote}”
                  </blockquote>

                  {cit.rejectionReason && (
                    <div className="mt-2 text-[11px] font-medium text-amber-300">
                      Audit Action: {cit.rejectionReason}
                    </div>
                  )}
                </button>
              ))
            )}
          </div>

          {/* Evidence Passage Inspector */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <BookOpen className="h-4 w-4 text-emerald-400" />
              Source Passage Inspector
            </div>
            {selectedCitation ? (
              <div className="mt-4 space-y-3 text-xs">
                <div>
                  <div className="text-slate-400">Document Title</div>
                  <div className="mt-0.5 font-medium text-slate-100">
                    {selectedCitation.documentTitle}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-slate-900 p-2.5">
                    <div className="text-slate-400">Source Type</div>
                    <div className="mt-0.5 font-mono text-slate-200">
                      {selectedCitation.sourceType}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-900 p-2.5">
                    <div className="text-slate-400">Credibility</div>
                    <div className="mt-0.5 font-mono text-emerald-300">
                      {selectedCitation.credibilityScore}/100
                    </div>
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Location</div>
                  <div className="mt-0.5 text-slate-200">
                    {selectedCitation.pageOrSection} (Passage {selectedCitation.passageNumber})
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-1 text-slate-400">
                    <Quote className="h-3.5 w-3.5" /> Exact Supporting Text
                  </div>
                  <p className="mt-1 rounded-lg border border-slate-800 bg-slate-900 p-3 leading-relaxed text-slate-200">
                    {selectedCitation.exactQuote}
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-4 text-xs leading-relaxed text-slate-400">
                Select any citation card on the left to inspect its document identifier, source
                credibility tier, exact page/passage reference, and verification audit trail.
              </p>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
