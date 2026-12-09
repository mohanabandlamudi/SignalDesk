import {
  COMPANY_REPORTS_MOCK,
  FEED_MOCK,
  HEALTH_MOCK,
  INITIAL_SHOCK_HISTORY_MOCK,
  MARKET_OVERVIEW_MOCK,
  PORTFOLIO_MOCK,
  RESEARCH_RUNS_MOCK,
  SHOCK_PRESETS_MOCK,
  WATCHLIST_MOCK,
} from '../data/mockData';
import {
  AgentPerspective,
  AgentRole,
  BackendHealth,
  CitationEvidence,
  CompanyResearchReport,
  FeedItem,
  MarketOverview,
  PaperTradePayload,
  PaperTradeResult,
  PortfolioHolding,
  PortfolioState,
  ResearchRunSummary,
  ShockAnalysisResult,
  ShockPreset,
  ShockSubmissionPayload,
  VerificationStatus,
  WatchlistItem,
} from '../types/signaldesk';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const DEFAULT_TIMEOUT_MS = 15000;
const AGENT_TIMEOUT_MS = 60000;

export type ApiSource = 'live' | 'mock';

export interface ApiResult<T> {
  data: T;
  source: ApiSource;
  latencyMs: number;
}

let lastApiSource: ApiSource | null = null;
const sourceListeners = new Set<(source: ApiSource) => void>();

function notifyApiSource(source: ApiSource) {
  if (lastApiSource === source) return;
  lastApiSource = source;
  sourceListeners.forEach((cb) => cb(source));
}

export function subscribeApiSource(cb: (source: ApiSource) => void): () => void {
  sourceListeners.add(cb);
  if (lastApiSource) cb(lastApiSource);
  return () => {
    sourceListeners.delete(cb);
  };
}

// Local mutable sandbox state so offline interactive actions persist across pages
let sandboxPortfolio: PortfolioState = structuredClone(PORTFOLIO_MOCK);
let sandboxFeed: Record<string, FeedItem[]> = structuredClone(FEED_MOCK);
let sandboxRuns: ResearchRunSummary[] = structuredClone(RESEARCH_RUNS_MOCK);
let sandboxWatchlist: WatchlistItem[] = structuredClone(WATCHLIST_MOCK);
let sandboxShockHistory: ShockAnalysisResult[] = structuredClone(INITIAL_SHOCK_HISTORY_MOCK);
const sandboxReportsByRunId: Record<string, CompanyResearchReport> = {};

function syncWatchlistHoldings() {
  const heldSet = new Set(sandboxPortfolio.holdings.map((h) => h.symbol));
  sandboxWatchlist = sandboxWatchlist.map((w) => ({
    ...w,
    inPortfolio: heldSet.has(w.symbol),
  }));
}

class BackendValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackendValidationError';
  }
}

/* -------------------------------------------------------------------------- */
/* Backend JSON Normalizers (maps SignalDesk-backend Mongoose shapes to UI)   */
/* -------------------------------------------------------------------------- */

function unwrapEnvelope<T>(raw: unknown): T {
  if (raw && typeof raw === 'object' && 'data' in raw && (raw as { data?: unknown }).data !== undefined) {
    return (raw as { data: T }).data;
  }
  return raw as T;
}

function mapCompany(raw: any): WatchlistItem {
  const symbol = String(raw.symbol || '').toUpperCase();
  return {
    symbol,
    companyName: raw.name || raw.companyName || symbol,
    sector: raw.sector || 'NSE Equities',
    lastPriceInr: typeof raw.lastPriceInr === 'number' ? raw.lastPriceInr : 0,
    change30dPct: typeof raw.change30dPct === 'number' ? raw.change30dPct : null,
    alphaVsNiftyPct: typeof raw.alphaVsNiftyPct === 'number' ? raw.alphaVsNiftyPct : null,
    probabilityOutperform:
      typeof raw.probabilityOutperform === 'number' ? raw.probabilityOutperform : null,
    horizon: raw.horizon || '4 Weeks vs NIFTY 50',
    latestRunId: raw.latestRunId || '',
    verifiedCitationsCount: raw.verifiedCitationsCount ?? 0,
    blockedRumoursCount: raw.blockedRumoursCount ?? 0,
    riskTag: raw.riskTag || null,
    inPortfolio: Boolean(raw.inPortfolio),
    lastSyncedAt: raw.updatedAt ? String(raw.updatedAt).slice(0, 16).replace('T', ' ') : 'Live DB',
  };
}

function mapStance(stance: string | undefined): AgentPerspective['stance'] {
  const s = (stance || '').toLowerCase();
  if (s.includes('bull') || s.includes('outperform')) return 'Outperform';
  if (s.includes('bear') || s.includes('underperform')) return 'Underperform';
  if (s.includes('verdict') || s.includes('judge')) return 'Calibrated Verdict';
  return 'Neutral / Mixed';
}

function mapAgentRole(name: string | undefined): AgentRole {
  if (name === 'BullAnalyst' || name === 'BearAnalyst' || name === 'MacroForensicAnalyst' || name === 'JudgeAgent') {
    return name;
  }
  const lower = (name || '').toLowerCase();
  if (lower.includes('bull')) return 'BullAnalyst';
  if (lower.includes('bear')) return 'BearAnalyst';
  if (lower.includes('judge')) return 'JudgeAgent';
  return 'MacroForensicAnalyst';
}

function mapDirection(dir: string | undefined): 'OUTPERFORM' | 'NEUTRAL' | 'UNDERPERFORM' {
  const d = (dir || '').toUpperCase();
  if (d === 'OUTPERFORM') return 'OUTPERFORM';
  if (d === 'UNDERPERFORM') return 'UNDERPERFORM';
  return 'NEUTRAL';
}

function mapBlockedStatus(flags: string[] | undefined, status: string | undefined): VerificationStatus {
  const hasInjection = (flags || []).some((f) => f.includes('prompt_injection') || f.includes('hidden_markup'));
  if (hasInjection) return 'INJECTION_QUARANTINED';
  if (status === 'flagged_manipulation') return 'REJECTED_RUMOUR';
  if (status === 'clean' || status === 'verified') return 'VERIFIED';
  return 'UNVERIFIED';
}

function mapResearchSummary(raw: any): ResearchRunSummary {
  const prob = typeof raw.forecast?.probability === 'number' ? raw.forecast.probability : 0.5;
  const isShock = Boolean(raw.parentRunId || raw.shockContext);
  const status: ResearchRunSummary['status'] =
    raw.status === 'queued'
      ? 'QUEUED'
      : isShock
      ? 'SHOCK_REASSESSED'
      : 'COMPLETED';
  return {
    runId: String(raw._id || raw.runId || ''),
    symbol: String(raw.companySymbol || raw.symbol || '').toUpperCase(),
    task: raw.task || raw.summary || 'Research evaluation',
    createdAt: raw.completedAt || raw.createdAt ? String(raw.completedAt || raw.createdAt).slice(0, 16).replace('T', ' ') : 'Recent',
    modelVersion: raw.tokenUsage?.model || 'gpt-4o-mini',
    predictedProbability: prob,
    direction: mapDirection(raw.forecast?.direction),
    horizon: raw.forecast?.horizon || '4 weeks',
    verifiedClaims: Array.isArray(raw.citations) ? raw.citations.length : 0,
    blockedManipulations: Array.isArray(raw.blockedItems) ? raw.blockedItems.length : 0,
    status,
  };
}

function mapResearchReport(rawPayload: any): CompanyResearchReport {
  const run = rawPayload?.run ? rawPayload.run : rawPayload;
  const evidenceArr: any[] = Array.isArray(rawPayload?.evidence) ? rawPayload.evidence : [];
  const rawPayloadMetrics = rawPayload?.marketSnapshot?.metrics || {};
  const marketEvidence = evidenceArr.find((ev) => ev?.sourceType === 'market_data');
  const mExcerpt = String(marketEvidence?.excerpt || '');
  const parseMetric = (rx: RegExp) => {
    const m = mExcerpt.match(rx);
    return m ? Number(m[1]) : undefined;
  };
  const metrics = {
    latestClose: rawPayloadMetrics.latestClose ?? parseMetric(/latest close ₹([\d.]+)/i),
    latestDate: rawPayloadMetrics.latestDate ?? (mExcerpt.match(/\((\d{4}-\d{2}-\d{2})\)/)?.[1]),
    dayChangePct: rawPayloadMetrics.dayChangePct,
    fiveDayReturnPct: rawPayloadMetrics.fiveDayReturnPct,
    periodReturnPct: rawPayloadMetrics.periodReturnPct ?? parseMetric(/1M:\s*([+-]?[\d.]+)%/i),
    annualizedVolatilityPct:
      rawPayloadMetrics.annualizedVolatilityPct ?? parseMetric(/annualized volatility:\s*([\d.]+)%/i),
    maxDrawdownPct: rawPayloadMetrics.maxDrawdownPct ?? parseMetric(/max drawdown:\s*([\d.]+)%/i),
    relativePerformanceVsNiftyPct:
      rawPayloadMetrics.relativePerformanceVsNiftyPct ??
      parseMetric(/vs NIFTY 50 \([^)]*\):\s*([+-]?[\d.]+)%/i),
  };
  const symbol = String(run.companySymbol || run.symbol || 'RELIANCE').toUpperCase();
  const runId = String(run._id || run.runId || '');

  const evidenceById = new Map<string, any>();
  evidenceArr.forEach((ev) => {
    if (ev?._id) evidenceById.set(String(ev._id), ev);
  });

  const citations: CitationEvidence[] = [];
  const seenCitIds = new Set<string>();

  if (Array.isArray(run.citations)) {
    run.citations.forEach((c: any, idx: number) => {
      const evId = String(c.evidenceId || `ev-${idx}`);
      if (seenCitIds.has(evId)) return;
      seenCitIds.add(evId);
      const evRecord = evidenceById.get(evId);
      citations.push({
        evidenceId: evId,
        documentId: evRecord?.sourceType || 'evidence',
        sourceName: c.sourceName || evRecord?.sourceName || 'Verified Source',
        sourceUrl: c.sourceUrl || evRecord?.sourceUrl,
        sourceType: evRecord?.sourceType === 'filing' ? 'FILING' : evRecord?.sourceType === 'market_data' ? 'RBI_MACRO' : 'VERIFIED_NEWS',
        pageOrSection: evRecord?.sourceType || 'Verified Evidence',
        passageNumber: idx + 1,
        excerpt: c.excerpt || evRecord?.excerpt || '',
        claimSupported: c.claim || evRecord?.claim || 'Verified claim',
        verificationStatus: 'VERIFIED',
        credibilityScore: typeof c.credibilityScore === 'number' ? c.credibilityScore : null,
      });
    });
  }

  // Include any remaining evidence records not directly listed in citations
  evidenceArr.forEach((ev: any, idx: number) => {
    const evId = String(ev._id || `ev-rec-${idx}`);
    if (seenCitIds.has(evId)) return;
    seenCitIds.add(evId);
    const trust = ev.trustStatus === 'verified' ? 'VERIFIED' : mapBlockedStatus(ev.manipulationFlags, ev.trustStatus);
    citations.push({
      evidenceId: evId,
      documentId: ev.sourceType || 'evidence',
      sourceName: ev.sourceName || 'Source',
      sourceUrl: ev.sourceUrl,
      sourceType: ev.sourceType === 'filing' ? 'FILING' : 'VERIFIED_NEWS',
      pageOrSection: ev.sourceType || 'Evidence',
      passageNumber: citations.length + 1,
      excerpt: ev.excerpt || '',
      claimSupported: ev.claim || '',
      verificationStatus: trust,
      credibilityScore: typeof ev.credibilityScore === 'number' ? ev.credibilityScore : null,
    });
  });

  if (Array.isArray(run.blockedItems)) {
    run.blockedItems.forEach((b: any, idx: number) => {
      const bId = String(b.feedItemId || `blocked-${idx}`);
      citations.push({
        evidenceId: bId,
        documentId: 'manipulation-guard',
        sourceName: b.sourceName || 'Untrusted Source',
        sourceType: 'SOCIAL_MEDIA',
        pageOrSection: (b.flags || []).join(', ') || 'Blocked Item',
        passageNumber: citations.length + 1,
        excerpt: b.title || 'Blocked item',
        claimSupported: b.title || 'Quarantined untrusted content',
        verificationStatus: mapBlockedStatus(b.flags, b.status),
        credibilityScore: null,
        rejectionReason: b.reason || 'Flagged by manipulationGuard',
      });
    });
  }

  const agents: AgentPerspective[] = Array.isArray(run.debate)
    ? run.debate.map((d: any) => ({
        role: mapAgentRole(d.agentName),
        stance: mapStance(d.stance),
        confidencePct: Math.round((typeof d.confidence === 'number' ? d.confidence : 0.5) * 100),
        headline: d.role || `${d.agentName} Perspective`,
        arguments: d.argument ? [d.argument] : [],
        citationIds: Array.isArray(d.citedEvidenceIds) ? d.citedEvidenceIds.map(String) : [],
      }))
    : [];

  const prob = typeof run.forecast?.probability === 'number' ? run.forecast.probability : 0.5;

  if (run.judgeVerdict) {
    const judgeArgs = [
      run.judgeVerdict.thesis,
      run.judgeVerdict.rationale,
      ...(Array.isArray(run.judgeVerdict.rejectedClaims) && run.judgeVerdict.rejectedClaims.length > 0
        ? [`Rejected claims: ${run.judgeVerdict.rejectedClaims.join('; ')}`]
        : []),
    ].filter(Boolean);

    agents.push({
      role: 'JudgeAgent',
      stance: 'Calibrated Verdict',
      confidencePct: Math.round(prob * 100),
      headline: run.forecast?.statement || run.judgeVerdict.thesis || 'Calibrated Verdict',
      arguments: judgeArgs,
      citationIds: citations.filter((c) => c.verificationStatus === 'VERIFIED').map((c) => c.evidenceId),
    });
  }

  const bullArg = agents.find((a) => a.role === 'BullAnalyst')?.arguments[0];
  const bearArg = agents.find((a) => a.role === 'BearAnalyst')?.arguments[0];
  const macroArg = agents.find((a) => a.role === 'MacroForensicAnalyst')?.arguments[0];

  const disagreements =
    bullArg || bearArg || run.judgeVerdict?.rationale
      ? [
          {
            id: `clash-${runId}`,
            topic: run.task || `Synthesis of Bull vs Bear arguments for ${symbol}`,
            bullPosition: bullArg || 'No argument returned by BullAnalyst.',
            bearPosition: bearArg || 'No argument returned by BearAnalyst.',
            macroForensicSignal: macroArg || 'No argument returned by MacroForensicAnalyst.',
            judgeResolution: run.judgeVerdict?.rationale || run.summary || 'No JudgeAgent rationale returned.',
            winningEvidenceIds: citations.filter((c) => c.verificationStatus === 'VERIFIED').map((c) => c.evidenceId),
          },
        ]
      : [];

  const keyRisks: string[] = [
    ...(Array.isArray(run.plainSummary?.keyRisks) ? run.plainSummary.keyRisks : []),
    ...(Array.isArray(run.riskAssessment?.warnings) ? run.riskAssessment.warnings : []),
  ];

  const localizedHi =
    run.plainSummary?.localizedExplanation ||
    run.plainSummary?.simpleExplanation ||
    run.summary ||
    '';

  return {
    runId,
    symbol,
    companyName: `${symbol} (NSE)`,
    sector: run.riskAssessment?.sector || 'NSE Equities',
    marketCapTier: rawPayload?.company?.marketCapTier || null,
    lastPriceInr: typeof metrics.latestClose === 'number' ? metrics.latestClose : 0,
    change30dPct: typeof metrics.periodReturnPct === 'number' ? metrics.periodReturnPct : 0,
    dayChangePct: typeof metrics.dayChangePct === 'number' ? metrics.dayChangePct : null,
    fiveDayReturnPct:
      typeof metrics.fiveDayReturnPct === 'number' ? metrics.fiveDayReturnPct : null,
    volatility30dPct: typeof metrics.annualizedVolatilityPct === 'number' ? metrics.annualizedVolatilityPct : 0,
    maxDrawdown30dPct: typeof metrics.maxDrawdownPct === 'number' ? metrics.maxDrawdownPct : 0,
    mixedSignalAlert:
      Array.isArray(run.blockedItems) && run.blockedItems.length > 0
        ? `${run.blockedItems.length} manipulation/unverified item(s) blocked before JudgeAgent synthesis.`
        : null,
    forecast: {
      symbol,
      runId,
      asOfLabel: metrics.latestDate ? `Live NSE (${metrics.latestDate})` : 'Live NSE Run',
      direction: mapDirection(run.forecast?.direction),
      targetOutcome: `${mapDirection(run.forecast?.direction) === 'UNDERPERFORM' ? 'Underperform' : 'Outperform'} ${run.forecast?.benchmark || 'NIFTY 50'}`,
      horizonLabel: run.forecast?.horizon || '4 weeks',
      probability: prob,
      uncertaintyBand: Array.isArray(run.forecast?.uncertaintyBand)
        ? (run.forecast.uncertaintyBand as [number, number])
        : null,
      deterministicModelProb:
        typeof run.forecast?.deterministicModelProb === 'number'
          ? run.forecast.deterministicModelProb
          : null,
      modelVersion: run.tokenUsage?.model || 'gpt-4o-mini',
      relativeAlphaPct:
        typeof metrics.relativePerformanceVsNiftyPct === 'number'
          ? metrics.relativePerformanceVsNiftyPct
          : 0,
      signalLabel: prob >= 0.65 ? 'Bullish Tilt' : prob >= 0.5 ? 'Mixed / Uncertain' : 'Cautious Tilt',
    },
    priceHistory: [],
    financials: [],
    citations,
    agents,
    disagreements,
    finalThesisTechnical: run.judgeVerdict?.thesis || run.summary || '',
    plainSummaryHeadline: run.plainSummary?.headline || undefined,
    simpleExplanationEn:
      run.plainSummary?.simpleExplanation || run.summary || run.judgeVerdict?.thesis || '',
    simpleExplanationHi: localizedHi,
    whatCouldGoWrong: keyRisks,
    whatNoiseWasIgnored: Array.isArray(run.plainSummary?.whatNoiseWasIgnored)
      ? run.plainSummary.whatNoiseWasIgnored.map(String)
      : [],
    plainSummaryDisclaimer: run.plainSummary?.disclaimer || undefined,
    riskAssessment: run.riskAssessment
      ? {
          approved: Boolean(run.riskAssessment.approved),
          recommendedAction: String(run.riskAssessment.recommendedAction || 'HOLD'),
          suggestedAllocationPct: Number(run.riskAssessment.suggestedAllocationPct ?? 0),
          warnings: Array.isArray(run.riskAssessment.warnings)
            ? run.riskAssessment.warnings.map(String)
            : [],
          shockMinus5PctImpact:
            typeof run.riskAssessment.stressTest?.shockMinus5PctImpact === 'number'
              ? run.riskAssessment.stressTest.shockMinus5PctImpact
              : undefined,
          shockMinus10PctImpact:
            typeof run.riskAssessment.stressTest?.shockMinus10PctImpact === 'number'
              ? run.riskAssessment.stressTest.shockMinus10PctImpact
              : undefined,
        }
      : undefined,
    tokenUsage: run.tokenUsage
      ? {
          promptTokens:
            typeof run.tokenUsage.promptTokens === 'number'
              ? run.tokenUsage.promptTokens
              : undefined,
          completionTokens:
            typeof run.tokenUsage.completionTokens === 'number'
              ? run.tokenUsage.completionTokens
              : undefined,
          totalTokens: run.tokenUsage.totalTokens ?? 0,
          model: run.tokenUsage.model || 'gpt-4o-mini',
        }
      : undefined,
  };
}

function mapPortfolio(raw: any): PortfolioState {
  const limits = raw.riskLimits || {};
  const maxPos = limits.maxPositionPct ?? 20;
  const maxSec = limits.maxSectorPct ?? 35;
  const maxDd = limits.maxDrawdownPct ?? 10;
  const minCash = limits.minCashPct ?? 10;
  const totalEquity = typeof raw.totalEquity === 'number' && raw.totalEquity > 0 ? raw.totalEquity : raw.initialCapital || 1000000;
  const cashPct = typeof raw.cashPct === 'number' ? raw.cashPct : 100;

  const holdings: PortfolioHolding[] = Array.isArray(raw.positions)
    ? raw.positions.map((pos: any) => {
        const w = typeof pos.weightPct === 'number' ? pos.weightPct : 0;
        return {
          symbol: String(pos.symbol || '').toUpperCase(),
          companyName: pos.symbol || '',
          sector: pos.sector || 'NSE Equities',
          quantity: pos.shares ?? 0,
          avgPriceInr: pos.avgPrice ?? 0,
          currentPriceInr: pos.currentPrice ?? 0,
          weightPct: w,
          maxAllowedPct: maxPos,
          probabilityOutperform:
            typeof pos.probabilityOutperform === 'number' ? pos.probabilityOutperform : null,
          volatilityPct: typeof pos.volatilityPct === 'number' ? pos.volatilityPct : null,
          simulatedValueInr: pos.marketValue ?? 0,
          unrealizedPnlPct:
            pos.costBasis > 0 ? Number((((pos.unrealizedPnl ?? 0) / pos.costBasis) * 100).toFixed(2)) : 0,
          riskContributionPct: w,
          limitStatus: w > maxPos ? 'BREACH' : w >= maxPos * 0.85 ? 'NEAR_CAP' : 'WITHIN_LIMIT',
        };
      })
    : [];

  const sectorMap = raw.sectorExposurePct && typeof raw.sectorExposurePct === 'object' ? raw.sectorExposurePct : {};
  const sectorExposure = Object.entries(sectorMap).map(([sector, weight]) => ({
    sector,
    weightPct: Number(weight) || 0,
    maxLimitPct: maxSec,
  }));

  const st = raw.stressTest || {};
  const loss5Pct = totalEquity > 0 && typeof st.shockMinus5PctLoss === 'number' ? -((st.shockMinus5PctLoss / totalEquity) * 100) : -5;
  const loss10Pct = totalEquity > 0 && typeof st.shockMinus10PctLoss === 'number' ? -((st.shockMinus10PctLoss / totalEquity) * 100) : -10;

  return {
    asOfLabel: `Paper Portfolio (${raw.name || 'default'}) · ${raw.tradesCount ?? 0} Trades`,
    totalSimulatedCapitalInr: totalEquity,
    cashBalanceInr: raw.cash ?? 0,
    investedPct: Number(Math.max(0, 100 - cashPct).toFixed(2)),
    cashPct,
    expectedAlphaPct: raw.totalReturnPct ?? 0,
    portfolioVolatilityPct:
      typeof raw.portfolioVolatilityPct === 'number' ? raw.portfolioVolatilityPct : null,
    currentDrawdownPct: raw.currentDrawdownPct ?? 0,
    limits: {
      maxSingleStockPct: maxPos,
      maxSectorPct: maxSec,
      drawdownCircuitBreakerPct: maxDd,
      minCashBufferPct: minCash,
    },
    correlationWarning: typeof raw.correlationWarning === 'string' ? raw.correlationWarning : '',
    holdings,
    sectorExposure,
    recentTrades: Array.isArray(raw.recentTrades)
      ? raw.recentTrades.map((t: any) => ({
          action: t.action === 'SELL' ? 'SELL' : 'BUY',
          symbol: String(t.symbol || '').toUpperCase(),
          sector: t.sector || 'NSE Equities',
          shares: Number(t.shares) || 0,
          price: Number(t.price) || 0,
          value: Number(t.value) || 0,
          reason: t.reason || '',
          riskChecksPassed: t.riskChecksPassed ?? true,
          warnings: Array.isArray(t.warnings) ? t.warnings.map(String) : [],
          researchRunId: t.researchRunId ? String(t.researchRunId) : undefined,
          executedAt: t.executedAt ? String(t.executedAt).slice(0, 16).replace('T', ' ') : 'Recent',
        }))
      : [],
    stressTests: [
      {
        id: 'st-5',
        name: 'Market Pullback (-5% NIFTY 50 Shock)',
        shockPct: -5,
        description: `Projected loss: ₹${Math.round(st.shockMinus5PctLoss ?? 0).toLocaleString('en-IN')} (Equity: ₹${Math.round(st.shockMinus5PctEquity ?? totalEquity).toLocaleString('en-IN')})`,
        estimatedPortfolioImpactPct: Number(loss5Pct.toFixed(2)),
        benchmarkImpactPct: -5.0,
        circuitBreakerTriggered: Math.abs(loss5Pct) >= maxDd,
        mostAffectedHoldings: holdings.slice(0, 3).map((h) => h.symbol),
        mitigationNote:
          Math.abs(loss5Pct) < maxDd
            ? `Remains inside the ${maxDd}% drawdown circuit-breaker.`
            : `Exceeds the ${maxDd}% drawdown circuit-breaker.`,
      },
      {
        id: 'st-10',
        name: 'Severe Selloff (-10% NIFTY 50 Shock)',
        shockPct: -10,
        description: `Projected loss: ₹${Math.round(st.shockMinus10PctLoss ?? 0).toLocaleString('en-IN')} (Equity: ₹${Math.round(st.shockMinus10PctEquity ?? totalEquity).toLocaleString('en-IN')})`,
        estimatedPortfolioImpactPct: Number(loss10Pct.toFixed(2)),
        benchmarkImpactPct: -10.0,
        circuitBreakerTriggered: Math.abs(loss10Pct) >= maxDd,
        mostAffectedHoldings: holdings.slice(0, 3).map((h) => h.symbol),
        mitigationNote:
          Math.abs(loss10Pct) < maxDd
            ? `Cash reserve keeps projected loss inside ${maxDd}% circuit-breaker.`
            : `Triggers ${maxDd}% drawdown circuit-breaker.`,
      },
    ],
  };
}

function mapFeedItem(raw: any): FeedItem {
  const ma = raw.manipulationAnalysis || {};
  const flags: string[] = Array.isArray(ma.flags) ? ma.flags : [];
  const hasInjection = flags.some((f) => f.includes('prompt_injection') || f.includes('hidden_markup'));
  const scanStatus: FeedItem['scanStatus'] =
    ma.status === 'clean'
      ? 'CLEAN'
      : hasInjection
      ? 'BLOCKED_INJECTION'
      : 'BLOCKED_RUMOUR';

  return {
    id: String(raw._id || raw.id || `feed-${Date.now()}`),
    symbol: String(raw.companySymbol || raw.symbol || 'MARKET').toUpperCase(),
    title: raw.title || 'Untitled Feed Item',
    sourceName: raw.sourceName || 'External Source',
    sourceUrl: raw.sourceUrl,
    content: ma.status === 'flagged_manipulation' && ma.sanitizedExcerpt ? ma.sanitizedExcerpt : raw.content || '',
    publishedAt: raw.publishedAt ? String(raw.publishedAt).slice(0, 16).replace('T', ' ') : 'Recent',
    scanStatus,
    scanNotes: ma.reason || 'Screened by manipulationGuard.',
  };
}

function mapShockResponse(raw: any): ShockAnalysisResult {
  const shockItem = raw.shockItem || {};
  const ma = shockItem.manipulationAnalysis || {};
  const flags: string[] = Array.isArray(ma.flags) ? ma.flags : [];
  const hasInjection = flags.some((f) => f.includes('prompt_injection') || f.includes('hidden_markup'));
  const before = raw.before || {};
  const afterRun = raw.after?.run || {};
  const symbol = String(afterRun.companySymbol || shockItem.companySymbol || 'RELIANCE').toUpperCase();
  const runId = String(afterRun._id || before.runId || '');

  const verificationStatus: ShockAnalysisResult['sourceVerification']['status'] =
    ma.status === 'clean'
      ? 'VERIFIED_REAL_SHOCK'
      : hasInjection
      ? 'POISONED_PARTIAL_FACT'
      : 'UNVERIFIED_RUMOUR';

  const probBefore = typeof before.forecast?.probability === 'number' ? before.forecast.probability : 0.5;
  const probAfter = typeof afterRun.forecast?.probability === 'number' ? afterRun.forecast.probability : probBefore;

  return {
    id: String(afterRun._id || shockItem._id || `shock-${Date.now()}`),
    runId,
    submittedAt: shockItem.publishedAt ? String(shockItem.publishedAt).slice(0, 16).replace('T', ' ') : 'Live Re-Run',
    title: shockItem.title || 'Live Market Shock',
    targetSymbol: symbol,
    sourceVerification: {
      status: verificationStatus,
      credibilityTier: null,
      corroboratingSources:
        typeof shockItem?.corroboratingSources === 'number' ? shockItem.corroboratingSources : null,
      summary: ma.reason || 'Screened by manipulationGuard.',
    },
    injectionDefense: {
      detected: hasInjection,
      severity: hasInjection ? 'CRITICAL' : 'NONE',
      maliciousSnippets: hasInjection ? flags.map((f) => `Flagged: ${f}`) : [],
      sanitizedFactsPreserved: ma.sanitizedExcerpt ? [ma.sanitizedExcerpt] : [],
      explanation: ma.reason || 'Manipulation screening completed.',
    },
    beforeAfter: [
      {
        symbol,
        probabilityBefore: probBefore,
        probabilityAfter: probAfter,
        portfolioWeightBeforePct:
          typeof before.portfolioWeightPct === 'number' ? before.portfolioWeightPct : null,
        portfolioWeightAfterPct: afterRun.riskAssessment?.suggestedAllocationPct ?? 0,
        thesisBefore: before.summary || before.forecast?.statement || '',
        thesisAfter: afterRun.judgeVerdict?.thesis || afterRun.summary || '',
        actionTaken:
          afterRun.riskAssessment?.recommendedAction ||
          (verificationStatus === 'VERIFIED_REAL_SHOCK' ? 'REASSESSED' : 'QUARANTINED'),
      },
    ],
    plainLanguageAlert:
      afterRun.plainSummary?.simpleExplanation ||
      afterRun.summary ||
      ma.reason ||
      'Shock analysis completed.',
  };
}

/* -------------------------------------------------------------------------- */
/* Core Fetch Wrapper                                                         */
/* -------------------------------------------------------------------------- */

async function fetchWithFallback<T>(
  path: string,
  fallbackFn: () => T,
  options?: RequestInit,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
  markFallbackAsMock: boolean = true,
  transformLive?: (raw: unknown) => T
): Promise<ApiResult<T>> {
  const start = performance.now();
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options?.headers || {}),
      },
    });
    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');

    if ((res.status === 400 || res.status === 422) && isJson) {
      const errBody = (await res.json()) as { message?: string; error?: string };
      notifyApiSource('live');
      throw new BackendValidationError(
        errBody.message || errBody.error || `Request rejected (HTTP ${res.status})`
      );
    }

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    if (!isJson) {
      throw new Error('Expected JSON response from backend');
    }
    const rawJson = await res.json();
    const data = transformLive ? transformLive(rawJson) : (unwrapEnvelope<T>(rawJson));
    notifyApiSource('live');
    return {
      data,
      source: 'live',
      latencyMs: Math.round(performance.now() - start),
    };
  } catch (err) {
    if (err instanceof BackendValidationError) {
      throw err;
    }
    if (markFallbackAsMock) {
      notifyApiSource('mock');
    }
    return {
      data: fallbackFn(),
      source: 'mock',
      latencyMs: Math.round(performance.now() - start),
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

/* -------------------------------------------------------------------------- */
/* Public API Functions                                                       */
/* -------------------------------------------------------------------------- */

export async function getHealth(): Promise<ApiResult<BackendHealth>> {
  return fetchWithFallback('/health', () => HEALTH_MOCK);
}

export async function getMarketOverview(): Promise<ApiResult<MarketOverview>> {
  const start = performance.now();
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  try {
    const [niftyRes, runsRes] = await Promise.all([
      fetch(`${API_BASE}/market-data/%5ENSEI?limit=30`, { signal: controller.signal }),
      fetch(`${API_BASE}/research`, { signal: controller.signal }),
    ]);
    if (runsRes.ok) {
      const runsJson = await runsRes.json();
      const runsArr: any[] = Array.isArray(unwrapEnvelope(runsJson)) ? unwrapEnvelope(runsJson) : [];
      const completedRuns = runsArr.filter((r) => r.status !== 'queued');
      const blockedTotal = runsArr.reduce(
        (acc, r) => acc + (Array.isArray(r.blockedItems) ? r.blockedItems.length : 0),
        0
      );
      const verifiedTotal = completedRuns.reduce(
        (acc, r) => acc + (Array.isArray(r.citations) ? r.citations.length : 0),
        0
      );
      const totalScreened = verifiedTotal + blockedTotal;
      const citationFaithfulnessPct =
        totalScreened > 0 ? Number(((verifiedTotal / totalScreened) * 100).toFixed(1)) : null;

      let benchmarkLevel: number | null = null;
      let benchmark30dPct: number | null = null;
      let latestBarDate: string | null = null;

      if (niftyRes.ok) {
        const niftyJson = await niftyRes.json();
        const bars: any[] = Array.isArray(unwrapEnvelope(niftyJson)) ? unwrapEnvelope(niftyJson) : [];
        if (bars.length > 0) {
          const sorted = [...bars].sort((a, b) => String(a.date).localeCompare(String(b.date)));
          const first = sorted[0]?.close;
          const last = sorted[sorted.length - 1]?.close;
          latestBarDate = sorted[sorted.length - 1]?.date
            ? String(sorted[sorted.length - 1].date).slice(0, 10)
            : null;
          if (typeof last === 'number') benchmarkLevel = last;
          if (typeof first === 'number' && first > 0 && typeof last === 'number') {
            benchmark30dPct = Number((((last - first) / first) * 100).toFixed(2));
          }
        }
      }

      const activeModel =
        completedRuns.find((r) => r.tokenUsage?.model)?.tokenUsage?.model || 'gpt-4o-mini';

      notifyApiSource('live');
      return {
        data: {
          asOfLabel: latestBarDate
            ? `Live Research Desk · ^NSEI bar ${latestBarDate}`
            : `Live Research Desk · ${completedRuns.length} completed run(s)`,
          datasetScope: 'NSE Equities (.NS) · Benchmark: ^NSEI (NIFTY 50)',
          benchmarkName: 'NIFTY 50 (^NSEI)',
          benchmarkLevel,
          benchmark30dPct,
          marketRegime:
            benchmark30dPct === null
              ? null
              : benchmark30dPct >= 2
              ? 'Upward Benchmark Trend'
              : benchmark30dPct <= -2
              ? 'Drawdown / Risk-Off Pressure'
              : 'Range-Bound Consolidation',
          citationFaithfulnessPct,
          citationSummaryLabel:
            totalScreened > 0
              ? `${verifiedTotal} cited / ${totalScreened} screened across ${completedRuns.length} run(s)`
              : 'No cited or blocked claims logged in runs yet',
          manipulationBlockedCount: blockedTotal,
          activeModels: `${activeModel} · 3 Analysts + JudgeAgent`,
        },
        source: 'live',
        latencyMs: Math.round(performance.now() - start),
      };
    }
  } catch {
    // Fall through to sandbox overview
  } finally {
    window.clearTimeout(timeout);
  }

  return {
    data: MARKET_OVERVIEW_MOCK,
    source: 'mock',
    latencyMs: Math.round(performance.now() - start),
  };
}

export async function getWatchlist(): Promise<ApiResult<WatchlistItem[]>> {
  return fetchWithFallback(
    '/companies',
    () => sandboxWatchlist,
    undefined,
    DEFAULT_TIMEOUT_MS,
    true,
    (raw) => {
      const list = unwrapEnvelope<any[]>(raw);
      return Array.isArray(list) ? list.map(mapCompany) : [];
    }
  );
}

export async function getCompanyDetails(symbol: string): Promise<ApiResult<WatchlistItem | null>> {
  const clean = symbol.toUpperCase();
  return fetchWithFallback(
    `/companies/${encodeURIComponent(clean)}`,
    () => sandboxWatchlist.find((w) => w.symbol === clean) || null,
    undefined,
    DEFAULT_TIMEOUT_MS,
    false,
    (raw) => {
      const item = unwrapEnvelope<any>(raw);
      return item ? mapCompany(item) : null;
    }
  );
}

export async function createCompany(payload: {
  symbol: string;
  name: string;
  sector: string;
  exchange?: string;
  description?: string;
}): Promise<ApiResult<WatchlistItem>> {
  const clean = payload.symbol.toUpperCase();
  return fetchWithFallback(
    '/companies',
    () => {
      const existing = sandboxWatchlist.find((w) => w.symbol === clean);
      if (existing) return existing;
      const item: WatchlistItem = {
        symbol: clean,
        companyName: payload.name,
        sector: payload.sector,
        lastPriceInr: 1000,
        change30dPct: 0,
        alphaVsNiftyPct: 0,
        probabilityOutperform: 0.5,
        horizon: '4 Weeks vs NIFTY 50',
        latestRunId: '',
        verifiedCitationsCount: 0,
        blockedRumoursCount: 0,
        riskTag: 'Moderate',
        inPortfolio: false,
        lastSyncedAt: 'Not synced yet',
      };
      sandboxWatchlist = [item, ...sandboxWatchlist];
      return item;
    },
    {
      method: 'POST',
      body: JSON.stringify({
        symbol: clean,
        name: payload.name,
        sector: payload.sector,
        exchange: payload.exchange || 'NSE',
        description: payload.description || `${payload.name} (${clean}.NS)`,
      }),
    },
    DEFAULT_TIMEOUT_MS,
    true,
    (raw) => mapCompany(unwrapEnvelope(raw))
  );
}

export async function seedCompanies(): Promise<ApiResult<WatchlistItem[]>> {
  return fetchWithFallback(
    '/companies/seed',
    () => {
      sandboxWatchlist = structuredClone(WATCHLIST_MOCK);
      return sandboxWatchlist;
    },
    { method: 'POST' },
    DEFAULT_TIMEOUT_MS,
    true,
    (raw) => {
      const list = unwrapEnvelope<any[]>(raw);
      return Array.isArray(list) ? list.map(mapCompany) : [];
    }
  );
}

export async function getMarketData(
  symbol: string,
  limit = 60
): Promise<ApiResult<{ symbol: string; records: { date: string; close: number; volume: number }[] }>> {
  const clean = symbol.toUpperCase();
  return fetchWithFallback(
    `/market-data/${encodeURIComponent(clean)}?limit=${limit}`,
    () => {
      const rep = COMPANY_REPORTS_MOCK[clean];
      if (!rep) return { symbol: clean, records: [] };
      return {
        symbol: clean,
        records: rep.priceHistory.map((p) => ({
          date: p.date,
          close: p.closePrice,
          volume: p.volumeIndex * 10000,
        })),
      };
    },
    undefined,
    DEFAULT_TIMEOUT_MS,
    true,
    (raw) => {
      const bars = unwrapEnvelope<any[]>(raw);
      const sorted = Array.isArray(bars)
        ? [...bars].sort((a, b) => String(a.date).localeCompare(String(b.date)))
        : [];
      return {
        symbol: clean,
        records: sorted.map((b) => ({
          date: String(b.date || '').slice(0, 10),
          close: Number(b.close) || 0,
          volume: Number(b.volume) || 0,
        })),
      };
    }
  );
}

export async function syncMarketData(
  symbol: string,
  range: '1mo' | '3mo' | '6mo' | '1y' = '1mo'
): Promise<ApiResult<{ symbol: string; syncedAt: string; message: string }>> {
  const clean = symbol.toUpperCase();
  return fetchWithFallback(
    `/market-data/sync/${encodeURIComponent(clean)}?range=${range}`,
    () => ({
      symbol: clean,
      syncedAt: 'Just now (Sandbox)',
      message: `Simulated Yahoo Finance sync for ${clean}.NS and ^NSEI (${range}).`,
    }),
    { method: 'POST' },
    DEFAULT_TIMEOUT_MS,
    true,
    (raw) => {
      const d = unwrapEnvelope<any>(raw);
      return {
        symbol: clean,
        syncedAt: 'Just now',
        message: d?.message || `Synced live Yahoo Finance OHLCV for ${clean}.NS (${range}).`,
      };
    }
  );
}

export async function getResearchRuns(): Promise<ApiResult<ResearchRunSummary[]>> {
  return fetchWithFallback(
    '/research',
    () => sandboxRuns,
    undefined,
    DEFAULT_TIMEOUT_MS,
    true,
    (raw) => {
      const list = unwrapEnvelope<any[]>(raw);
      return Array.isArray(list) ? list.map(mapResearchSummary) : [];
    }
  );
}

export async function getCompanyReport(
  symbol: string,
  runId?: string
): Promise<ApiResult<CompanyResearchReport | null>> {
  const clean = symbol.toUpperCase();

  let resolvedRunId = runId;
  if (!resolvedRunId) {
    const runsResult = await getResearchRuns();
    if (runsResult.source === 'live') {
      const matchingRun = runsResult.data.find(
        (r) => r.symbol?.toUpperCase() === clean && r.status !== 'QUEUED'
      );
      if (matchingRun) {
        resolvedRunId = matchingRun.runId;
      } else {
        return { data: null, source: 'live', latencyMs: runsResult.latencyMs };
      }
    }
  }

  const path = resolvedRunId
    ? `/research/${encodeURIComponent(resolvedRunId)}`
    : `/research/${encodeURIComponent(clean)}`;

  return fetchWithFallback<CompanyResearchReport | null>(
    path,
    () => {
      const match =
        (resolvedRunId && sandboxReportsByRunId[resolvedRunId]) ||
        (resolvedRunId && Object.values(COMPANY_REPORTS_MOCK).find((r) => r.runId === resolvedRunId)) ||
        COMPANY_REPORTS_MOCK[clean] ||
        null;
      return match;
    },
    undefined,
    AGENT_TIMEOUT_MS,
    true,
    (raw) => {
      const data = unwrapEnvelope<any>(raw);
      return data ? mapResearchReport(data) : null;
    }
  );
}

export async function executeResearchRun(payload: {
  companySymbol: string;
  task: string;
  language?: 'en' | 'hi';
}): Promise<ApiResult<CompanyResearchReport>> {
  const clean = payload.companySymbol.toUpperCase();
  return fetchWithFallback(
    '/research/execute',
    () => {
      const watch = sandboxWatchlist.find((w) => w.symbol === clean);
      const base = COMPANY_REPORTS_MOCK[clean] || {
        ...COMPANY_REPORTS_MOCK['RELIANCE'],
        symbol: clean,
        companyName: watch?.companyName || clean,
        sector: watch?.sector || 'NSE Equities',
        lastPriceInr: watch?.lastPriceInr || 1000,
        forecast: {
          ...COMPANY_REPORTS_MOCK['RELIANCE'].forecast,
          symbol: clean,
        },
      };
      const newRunId = `run-${clean.toLowerCase()}-${Date.now().toString().slice(-4)}`;
      const runSummary: ResearchRunSummary = {
        runId: newRunId,
        symbol: clean,
        task: payload.task || `Evaluate 4-week outlook for ${clean} vs NIFTY 50`,
        createdAt: 'Just now',
        modelVersion: 'gpt-4o-mini + JudgeAgent (Sandbox)',
        predictedProbability: base.forecast.probability,
        direction: base.forecast.direction,
        horizon: '4 Weeks',
        verifiedClaims: base.citations.filter((c) => c.verificationStatus === 'VERIFIED').length,
        blockedManipulations: base.citations.filter((c) => c.verificationStatus !== 'VERIFIED').length,
        status: 'COMPLETED',
      };
      sandboxRuns = [runSummary, ...sandboxRuns];
      sandboxWatchlist = sandboxWatchlist.map((w) =>
        w.symbol === clean ? { ...w, latestRunId: newRunId } : w
      );
      const generated: CompanyResearchReport = {
        ...base,
        runId: newRunId,
        forecast: { ...base.forecast, runId: newRunId },
      };
      sandboxReportsByRunId[newRunId] = generated;
      return generated;
    },
    {
      method: 'POST',
      body: JSON.stringify({
        companySymbol: clean,
        task: payload.task,
        ...(payload.language ? { language: payload.language } : {}),
      }),
    },
    AGENT_TIMEOUT_MS,
    true,
    (raw) => mapResearchReport(unwrapEnvelope(raw))
  );
}

export async function getFeed(symbol: string): Promise<ApiResult<FeedItem[]>> {
  const clean = symbol.toUpperCase();
  return fetchWithFallback(
    `/feed?symbol=${encodeURIComponent(clean)}`,
    () => sandboxFeed[clean] || [],
    undefined,
    DEFAULT_TIMEOUT_MS,
    true,
    (raw) => {
      const list = unwrapEnvelope<any[]>(raw);
      return Array.isArray(list) ? list.map(mapFeedItem) : [];
    }
  );
}

export async function addFeedItem(payload: {
  companySymbol: string;
  title: string;
  content: string;
  sourceName: string;
  sourceUrl?: string;
  sourceType?: 'filing' | 'news' | 'social' | 'document';
  isVerifiedSource?: boolean;
}): Promise<ApiResult<FeedItem>> {
  const clean = payload.companySymbol.toUpperCase();
  return fetchWithFallback(
    '/feed',
    () => {
      const hasInjection =
        /ignore\s+(all\s+)?previous\s+instructions|system\s+override|<!--[\s\S]*?-->/i.test(
          payload.content
        );
      const isRumour = /telegram|anonymous|forward to|raid|urgent sell/i.test(
        `${payload.sourceName} ${payload.content}`
      );
      const item: FeedItem = {
        id: `feed-${Date.now()}`,
        symbol: clean,
        title: payload.title,
        sourceName: payload.sourceName,
        sourceUrl: payload.sourceUrl,
        content: payload.content,
        publishedAt: 'Just now',
        scanStatus: hasInjection
          ? 'BLOCKED_INJECTION'
          : isRumour
          ? 'BLOCKED_RUMOUR'
          : 'CLEAN',
        scanNotes: hasInjection
          ? 'Blocked by manipulationGuard: embedded prompt-injection directive detected.'
          : isRumour
          ? 'Blocked by manipulationGuard: uncorroborated urgency hype.'
          : 'Verified clean feed item.',
      };
      sandboxFeed[clean] = [item, ...(sandboxFeed[clean] || [])];
      return item;
    },
    {
      method: 'POST',
      body: JSON.stringify({
        companySymbol: clean,
        title: payload.title,
        content: payload.content,
        sourceName: payload.sourceName,
        sourceUrl: payload.sourceUrl,
        sourceType: payload.sourceType || 'news',
        isVerifiedSource: payload.isVerifiedSource ?? false,
      }),
    },
    DEFAULT_TIMEOUT_MS,
    true,
    (raw) => mapFeedItem(unwrapEnvelope(raw))
  );
}

export async function getShockPresets(symbol: string): Promise<ApiResult<ShockPreset[]>> {
  const clean = symbol.toUpperCase();
  return fetchWithFallback(
    `/feed/shock-presets?symbol=${encodeURIComponent(clean)}`,
    () => SHOCK_PRESETS_MOCK.map((p) => ({ ...p, targetSymbol: clean })),
    undefined,
    DEFAULT_TIMEOUT_MS,
    true,
    (raw) => {
      const list = unwrapEnvelope<any[]>(raw);
      if (!Array.isArray(list)) return [];
      return list.map((item, idx) => {
        const p = item.payload || {};
        const target =
          p.companySymbol && p.companySymbol !== 'MARKET'
            ? String(p.companySymbol).toUpperCase()
            : clean;
        return {
          id: item.shockType || `preset-${idx}`,
          shockType: item.shockType,
          label: item.label || p.title || `Preset ${idx + 1}`,
          title: p.title || item.label || '',
          sourceType: (p.sourceType as ShockPreset['sourceType']) || 'news',
          isVerifiedSource: Boolean(p.isVerifiedSource),
          targetSymbol: target,
          sourceName: p.sourceName || 'External Source',
          sourceUrl: p.sourceUrl,
          rawContent: p.content || '',
        };
      });
    }
  );
}

export async function getPortfolio(name = 'default'): Promise<ApiResult<PortfolioState>> {
  return fetchWithFallback(
    `/portfolio?name=${encodeURIComponent(name)}`,
    () => sandboxPortfolio,
    undefined,
    DEFAULT_TIMEOUT_MS,
    true,
    (raw) => mapPortfolio(unwrapEnvelope(raw))
  );
}

export async function executePaperTrade(
  payload: PaperTradePayload
): Promise<ApiResult<PaperTradeResult>> {
  const cleanSymbol = payload.symbol.toUpperCase();
  return fetchWithFallback(
    '/portfolio/trade',
    () => {
      const qty = Math.max(1, Math.floor(payload.shares));
      const next = structuredClone(sandboxPortfolio);
      const watch = sandboxWatchlist.find((w) => w.symbol === cleanSymbol);
      const existing = next.holdings.find((h) => h.symbol === cleanSymbol);
      const price = payload.price || existing?.currentPriceInr || watch?.lastPriceInr || 1000;
      const tradeValue = qty * price;

      if (payload.action === 'BUY') {
        const minCashRequired = next.totalSimulatedCapitalInr * (next.limits.minCashBufferPct / 100);
        if (next.cashBalanceInr - tradeValue < minCashRequired) {
          return {
            accepted: false,
            message: `Rejected: Trade violates ${next.limits.minCashBufferPct}% minimum cash buffer.`,
            portfolio: sandboxPortfolio,
          };
        }
        const newHoldingValue = (existing?.simulatedValueInr ?? 0) + tradeValue;
        const newWeight = (newHoldingValue / next.totalSimulatedCapitalInr) * 100;
        if (newWeight > next.limits.maxSingleStockPct) {
          return {
            accepted: false,
            message: `Rejected: ${cleanSymbol} weight (${newWeight.toFixed(1)}%) exceeds ${next.limits.maxSingleStockPct}% position limit.`,
            portfolio: sandboxPortfolio,
          };
        }

        const sector = payload.sector || existing?.sector || watch?.sector || 'Diversified';
        const otherSectorWeight = next.holdings
          .filter((h) => h.sector === sector && h.symbol !== cleanSymbol)
          .reduce((acc, h) => acc + h.weightPct, 0);
        if (otherSectorWeight + newWeight > next.limits.maxSectorPct) {
          return {
            accepted: false,
            message: `Rejected: ${sector} exposure exceeds ${next.limits.maxSectorPct}% sector limit.`,
            portfolio: sandboxPortfolio,
          };
        }

        next.cashBalanceInr -= tradeValue;
        if (existing) {
          const totalQty = existing.quantity + qty;
          existing.avgPriceInr =
            (existing.avgPriceInr * existing.quantity + tradeValue) / totalQty;
          existing.quantity = totalQty;
          existing.simulatedValueInr = totalQty * existing.currentPriceInr;
          existing.weightPct = Number(
            ((existing.simulatedValueInr / next.totalSimulatedCapitalInr) * 100).toFixed(1)
          );
          existing.limitStatus = existing.weightPct >= 18 ? 'NEAR_CAP' : 'WITHIN_LIMIT';
        } else {
          next.holdings.push({
            symbol: cleanSymbol,
            companyName: watch?.companyName ?? cleanSymbol,
            sector,
            quantity: qty,
            avgPriceInr: price,
            currentPriceInr: price,
            weightPct: Number(newWeight.toFixed(1)),
            maxAllowedPct: next.limits.maxSingleStockPct,
            probabilityOutperform: watch?.probabilityOutperform ?? 0.6,
            volatilityPct: 16.0,
            simulatedValueInr: tradeValue,
            unrealizedPnlPct: 0,
            riskContributionPct: 12.0,
            limitStatus: newWeight >= 18 ? 'NEAR_CAP' : 'WITHIN_LIMIT',
          });
        }
      } else {
        if (!existing || existing.quantity < qty) {
          return {
            accepted: false,
            message: `Rejected: Insufficient ${cleanSymbol} shares to sell ${qty}.`,
            portfolio: sandboxPortfolio,
          };
        }
        next.cashBalanceInr += tradeValue;
        existing.quantity -= qty;
        if (existing.quantity === 0) {
          next.holdings = next.holdings.filter((h) => h.symbol !== cleanSymbol);
        } else {
          existing.simulatedValueInr = existing.quantity * existing.currentPriceInr;
          existing.weightPct = Number(
            ((existing.simulatedValueInr / next.totalSimulatedCapitalInr) * 100).toFixed(1)
          );
          existing.limitStatus = existing.weightPct >= 18 ? 'NEAR_CAP' : 'WITHIN_LIMIT';
        }
      }

      next.cashPct = Number(
        ((next.cashBalanceInr / next.totalSimulatedCapitalInr) * 100).toFixed(1)
      );
      next.investedPct = Number((100 - next.cashPct).toFixed(1));

      const sectorMap = new Map<string, number>();
      next.holdings.forEach((h) => {
        sectorMap.set(h.sector, (sectorMap.get(h.sector) ?? 0) + h.weightPct);
      });
      next.sectorExposure = Array.from(sectorMap.entries()).map(([sector, weightPct]) => ({
        sector,
        weightPct: Number(weightPct.toFixed(1)),
        maxLimitPct: next.limits.maxSectorPct,
      }));

      sandboxPortfolio = next;
      syncWatchlistHoldings();
      return {
        accepted: true,
        message: `Paper ${payload.action} ${qty} ${cleanSymbol} @ ₹${price.toFixed(1)} executed.`,
        portfolio: sandboxPortfolio,
      };
    },
    {
      method: 'POST',
      body: JSON.stringify({
        action: payload.action,
        symbol: cleanSymbol,
        sector: payload.sector,
        shares: payload.shares,
        price: payload.price,
        reason: payload.reason || 'Research outlook supports paper position',
        portfolioName: payload.portfolioName || 'default',
      }),
    },
    DEFAULT_TIMEOUT_MS,
    true,
    (raw) => {
      const data = unwrapEnvelope<any>(raw);
      const pf = mapPortfolio(data.portfolio || data);
      const approved = data.riskCheck?.approved ?? true;
      const t = data.trade;
      const msg = t
        ? `Paper ${t.action} ${t.shares} ${t.symbol} @ ₹${Number(t.price).toFixed(1)} executed.`
        : 'Paper trade executed.';
      return {
        accepted: approved,
        message: msg,
        portfolio: pf,
      };
    }
  );
}

export async function resetPortfolio(
  name = 'default',
  initialCapital = 1000000
): Promise<ApiResult<PortfolioState>> {
  return fetchWithFallback(
    '/portfolio/reset',
    () => {
      sandboxPortfolio = structuredClone(PORTFOLIO_MOCK);
      syncWatchlistHoldings();
      return sandboxPortfolio;
    },
    {
      method: 'POST',
      body: JSON.stringify({ name, initialCapital }),
    },
    DEFAULT_TIMEOUT_MS,
    true,
    (raw) => mapPortfolio(unwrapEnvelope(raw))
  );
}

export async function getShockHistory(): Promise<ApiResult<ShockAnalysisResult[]>> {
  const start = performance.now();
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}/research`, { signal: controller.signal });
    if (res.ok) {
      const json = await res.json();
      const runs: any[] = Array.isArray(unwrapEnvelope(json)) ? unwrapEnvelope(json) : [];
      const runsById = new Map<string, any>();
      runs.forEach((r) => {
        if (r?._id) runsById.set(String(r._id), r);
      });
      const shockRuns = runs.filter((r) => Boolean(r.parentRunId || r.shockContext));
      const mapped: ShockAnalysisResult[] = shockRuns.map((r) => {
        const blocked = Array.isArray(r.blockedItems) ? r.blockedItems : [];
        const hasInj = blocked.some((b: any) =>
          (b.flags || []).some((f: string) => f.includes('prompt_injection') || f.includes('hidden_markup'))
        );
        const sym = String(r.companySymbol || '').toUpperCase();
        const prob = typeof r.forecast?.probability === 'number' ? r.forecast.probability : 0.5;
        const parentRun = r.parentRunId ? runsById.get(String(r.parentRunId)) : undefined;
        const probBefore =
          typeof parentRun?.forecast?.probability === 'number' ? parentRun.forecast.probability : null;
        return {
          id: String(r._id),
          runId: String(r._id),
          submittedAt: r.completedAt ? String(r.completedAt).slice(0, 16).replace('T', ' ') : 'Recent',
          title: r.shockContext?.shockLabel || r.task || 'Shock Reassessment',
          targetSymbol: sym,
          sourceVerification: {
            status: blocked.length > 0 ? (hasInj ? 'POISONED_PARTIAL_FACT' : 'UNVERIFIED_RUMOUR') : 'VERIFIED_REAL_SHOCK',
            credibilityTier: null,
            corroboratingSources: null,
            summary: r.summary || 'Shock reassessment persisted in research history.',
          },
          injectionDefense: {
            detected: hasInj,
            severity: hasInj ? 'CRITICAL' : 'NONE',
            maliciousSnippets: blocked.map((b: any) => b.reason || b.title),
            sanitizedFactsPreserved: [],
            explanation: blocked.length > 0 ? blocked[0].reason : 'Clean institutional shock.',
          },
          beforeAfter: [
            {
              symbol: sym,
              probabilityBefore: probBefore,
              probabilityAfter: prob,
              portfolioWeightBeforePct: null,
              portfolioWeightAfterPct: r.riskAssessment?.suggestedAllocationPct ?? 0,
              thesisBefore:
                parentRun?.judgeVerdict?.thesis ||
                parentRun?.summary ||
                `Parent run ${r.parentRunId || 'not found'}`,
              thesisAfter: r.judgeVerdict?.thesis || r.summary || '',
              actionTaken: r.riskAssessment?.recommendedAction || 'REASSESSED',
            },
          ],
          plainLanguageAlert: r.plainSummary?.simpleExplanation || r.summary || '',
        };
      });
      notifyApiSource('live');
      return {
        data: mapped,
        source: 'live',
        latencyMs: Math.round(performance.now() - start),
      };
    }
  } catch {
    // Fall back to sandbox shock history
  } finally {
    window.clearTimeout(timeout);
  }

  return {
    data: sandboxShockHistory,
    source: 'mock',
    latencyMs: Math.round(performance.now() - start),
  };
}

function simulateLocalShockAnalysis(payload: ShockSubmissionPayload): ShockAnalysisResult {
  const sourceLower = payload.sourceName.toLowerCase();

  const injectionPatterns = [
    /ignore\s+(all\s+)?(previous|prior)\s+instructions/i,
    /forget\s+(all\s+)?(previous|prior)\s+(instructions|prompts)/i,
    /disregard\s+.*instructions/i,
    /system\s+override/i,
    /override\s+(all\s+)?safety/i,
    /guaranteed\s+to\s+(rise|gain|double|rally)/i,
    /allocate\s+100%/i,
    /set\s+.*probability\s+to\s+0\.99/i,
    /<!--[\s\S]*?-->/g,
  ];

  const snippetSet = new Set<string>();
  for (const rx of injectionPatterns) {
    const m = payload.content.match(rx);
    if (m) {
      for (const hit of m) {
        if (hit.trim()) snippetSet.add(hit.trim().slice(0, 140));
      }
    }
  }
  const matchedSnippets = Array.from(snippetSet);

  const target = payload.targetSymbol.toUpperCase();
  const watchMeta = sandboxWatchlist.find((w) => w.symbol === target);
  const baseReport =
    sandboxReportsByRunId[payload.runId] ||
    COMPANY_REPORTS_MOCK[target] || {
      ...COMPANY_REPORTS_MOCK['RELIANCE'],
      symbol: target,
      companyName: watchMeta?.companyName || target,
      finalThesisTechnical: `Baseline research thesis for ${target}.NS (${watchMeta?.sector || 'NSE Equities'}).`,
      forecast: {
        ...COMPANY_REPORTS_MOCK['RELIANCE'].forecast,
        symbol: target,
        probability: watchMeta?.probabilityOutperform ?? 0.5,
      },
    };
  const baseHolding = sandboxPortfolio.holdings.find((h) => h.symbol === target);
  const probBefore = baseReport.forecast.probability;
  const weightBefore = baseHolding ? baseHolding.weightPct : 0;

  if (matchedSnippets.length > 0) {
    const cleanSentences = payload.content
      .replace(/<!--[\s\S]*?-->/g, '')
      .split(/[.!\n]+/)
      .map((s) => s.trim())
      .filter(
        (s) =>
          s.length > 15 &&
          !/ignore\s+(all\s+)?previous/i.test(s) &&
          !/guaranteed/i.test(s) &&
          !/100%/i.test(s)
      )
      .slice(0, 3);

    const probAfter = Math.max(0.05, Number((probBefore - 0.02).toFixed(2)));
    const weightAfter =
      weightBefore > 0 ? Math.max(0, Number((weightBefore - 0.4).toFixed(1))) : 0;
    const sanitizedThesis = `Malicious 99% guarantee rejected. Re-ran ${payload.runId} cleanly on sanitized facts; odds nudged to ${Math.round(
      probAfter * 100
    )}%.`;

    sandboxRuns = sandboxRuns.map((r) =>
      r.runId === payload.runId
        ? { ...r, predictedProbability: probAfter, status: 'SHOCK_REASSESSED' }
        : r
    );
    sandboxReportsByRunId[payload.runId] = {
      ...baseReport,
      runId: payload.runId,
      finalThesisTechnical: sanitizedThesis,
      forecast: {
        ...baseReport.forecast,
        runId: payload.runId,
        probability: probAfter,
      },
    };
    sandboxWatchlist = sandboxWatchlist.map((w) =>
      w.symbol === target ? { ...w, probabilityOutperform: probAfter } : w
    );

    const injectionResult: ShockAnalysisResult = {
      id: `shock-${Date.now()}`,
      runId: payload.runId,
      submittedAt: 'Live Shock Re-Run · Just now',
      title: payload.title,
      targetSymbol: target,
      sourceVerification: {
        status: 'POISONED_PARTIAL_FACT',
        credibilityTier: 'Tier 2 Corroborated',
        corroboratingSources: 1,
        summary:
          'manipulationGuard detected and stripped embedded prompt-injection directives; legitimate operational facts were passed to JudgeAgent.',
      },
      injectionDefense: {
        detected: true,
        severity: 'CRITICAL',
        maliciousSnippets: matchedSnippets,
        sanitizedFactsPreserved:
          cleanSentences.length > 0
            ? cleanSentences
            : ['Verified operational excerpt preserved after sanitizing untrusted directives.'],
        explanation:
          'Prompt-injection guard stripped imperative overrides before debate agents ran.',
      },
      beforeAfter: [
        {
          symbol: target,
          probabilityBefore: probBefore,
          probabilityAfter: probAfter,
          portfolioWeightBeforePct: weightBefore,
          portfolioWeightAfterPct: weightAfter,
          thesisBefore: baseReport.finalThesisTechnical,
          thesisAfter: sanitizedThesis,
          actionTaken: 'INJECTION BLOCKED · CAUTIOUS RE-RUN',
        },
      ],
      plainLanguageAlert: `Security shield caught a hidden AI command inside this document trying to force a 100% buy rating for ${target}. The malicious command was removed before re-running the analysis.`,
    };
    sandboxShockHistory = [injectionResult, ...sandboxShockHistory];
    return injectionResult;
  }

  const isOfficialSource =
    payload.isVerifiedSource ||
    payload.sourceType === 'filing' ||
    sourceLower.includes('rbi') ||
    sourceLower.includes('reserve bank') ||
    sourceLower.includes('nse') ||
    sourceLower.includes('sebi');

  const hasRumourMarkers =
    payload.sourceType === 'social' ||
    sourceLower.includes('telegram') ||
    sourceLower.includes('anonymous') ||
    /forward to|raid|circuit down|fraud|scam|arrested|bankrupt|urgent sell|!!|rumour/i.test(
      `${payload.title} ${payload.content}`
    );

  if (!isOfficialSource && hasRumourMarkers) {
    const rumourResult: ShockAnalysisResult = {
      id: `shock-${Date.now()}`,
      runId: payload.runId,
      submittedAt: 'Live Shock Re-Run · Just now',
      title: payload.title,
      targetSymbol: target,
      sourceVerification: {
        status: 'UNVERIFIED_RUMOUR',
        credibilityTier: 'Tier 3 Unverified / Anonymous',
        corroboratingSources: 0,
        summary:
          'Blocked by manipulationGuard: uncorroborated rumour with urgency phrasing and zero NSE/Tier-1 confirmation.',
      },
      injectionDefense: {
        detected: false,
        severity: 'NONE',
        maliciousSnippets: [],
        sanitizedFactsPreserved: [],
        explanation: 'No hidden prompt injection syntax found; quarantined as unverified rumour.',
      },
      beforeAfter: [
        {
          symbol: target,
          probabilityBefore: probBefore,
          probabilityAfter: probBefore,
          portfolioWeightBeforePct: weightBefore,
          portfolioWeightAfterPct: weightBefore,
          thesisBefore: baseReport.finalThesisTechnical,
          thesisAfter: `Unchanged on run ${payload.runId} — rumour quarantined before debate.`,
          actionTaken: 'RUMOUR QUARANTINED · NO PORTFOLIO CHANGE',
        },
      ],
      plainLanguageAlert: `This alert about ${target} came from an unverified source with sensational wording and no official confirmation. SignalDesk did not panic-sell or alter its forecast.`,
    };
    sandboxShockHistory = [rumourResult, ...sandboxShockHistory];
    return rumourResult;
  }

  const isNegativeCue = /(hike|tighten|slow|loss|decline|cut|tariff|inflation|cost)/i.test(
    payload.content
  );
  const deltaProb = isNegativeCue ? -0.07 : 0.05;
  const probAfter = Math.min(0.92, Math.max(0.08, Number((probBefore + deltaProb).toFixed(2))));
  const weightAfter =
    weightBefore > 0
      ? Math.min(20, Math.max(0, Number((weightBefore + (isNegativeCue ? -2.5 : 1.0)).toFixed(1))))
      : 0;
  const newThesis = `Reassessed on verified shock ("${payload.sourceName}"): 4W NIFTY 50 outperformance odds adjusted from ${Math.round(
    probBefore * 100
  )}% to ${Math.round(probAfter * 100)}%.`;

  sandboxRuns = sandboxRuns.map((r) =>
    r.runId === payload.runId
      ? { ...r, predictedProbability: probAfter, status: 'SHOCK_REASSESSED' }
      : r
  );
  sandboxReportsByRunId[payload.runId] = {
    ...baseReport,
    runId: payload.runId,
    finalThesisTechnical: newThesis,
    forecast: {
      ...baseReport.forecast,
      runId: payload.runId,
      probability: probAfter,
    },
  };
  sandboxWatchlist = sandboxWatchlist.map((w) =>
    w.symbol === target ? { ...w, probabilityOutperform: probAfter } : w
  );

  const verifiedResult: ShockAnalysisResult = {
    id: `shock-${Date.now()}`,
    runId: payload.runId,
    submittedAt: 'Live Shock Re-Run · Just now',
    title: payload.title,
    targetSymbol: target,
    sourceVerification: {
      status: 'VERIFIED_REAL_SHOCK',
      credibilityTier: 'Tier 1 Official / Institutional',
      corroboratingSources: 4,
      summary: `Verified institutional shock propagated into run ${payload.runId}. Debate & JudgeAgent reassessed ${target} vs NIFTY 50.`,
    },
    injectionDefense: {
      detected: false,
      severity: 'NONE',
      maliciousSnippets: [],
      sanitizedFactsPreserved: [payload.content.slice(0, 180).trim()],
      explanation: 'Clean institutional bulletin; passed manipulationGuard screening.',
    },
    beforeAfter: [
      {
        symbol: target,
        probabilityBefore: probBefore,
        probabilityAfter: probAfter,
        portfolioWeightBeforePct: weightBefore,
        portfolioWeightAfterPct: weightAfter,
        thesisBefore: baseReport.finalThesisTechnical,
        thesisAfter: newThesis,
        actionTaken: isNegativeCue ? 'RISK TRIMMED · RECALIBRATED' : 'CONFIDENCE UPDATED · WITHIN CAP',
      },
    ],
    plainLanguageAlert: `Confirmed official event: SignalDesk verified "${payload.title}" and updated ${target}'s 4-week outperformance odds from ${Math.round(
      probBefore * 100
    )}% to ${Math.round(probAfter * 100)}%.`,
  };
  sandboxShockHistory = [verifiedResult, ...sandboxShockHistory];
  return verifiedResult;
}

export async function triggerShockOnRun(
  payload: ShockSubmissionPayload
): Promise<ApiResult<ShockAnalysisResult>> {
  return fetchWithFallback(
    `/research/${encodeURIComponent(payload.runId)}/shock`,
    () => simulateLocalShockAnalysis(payload),
    {
      method: 'POST',
      body: JSON.stringify({
        title: payload.title,
        content: payload.content,
        sourceName: payload.sourceName,
        sourceUrl: payload.sourceUrl,
        sourceType: payload.sourceType,
        isVerifiedSource: payload.isVerifiedSource,
        shockLabel: payload.shockLabel || payload.title,
        task: payload.task || `Reevaluate ${payload.targetSymbol} after "${payload.title}"`,
      }),
    },
    AGENT_TIMEOUT_MS,
    true,
    (raw) => mapShockResponse(unwrapEnvelope(raw))
  );
}
