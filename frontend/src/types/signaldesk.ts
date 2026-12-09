export type VerificationStatus =
  | 'VERIFIED'
  | 'UNVERIFIED'
  | 'REJECTED_RUMOUR'
  | 'INJECTION_QUARANTINED';

export type SourceCategory =
  | 'FILING'
  | 'EARNINGS_TRANSCRIPT'
  | 'RBI_MACRO'
  | 'VERIFIED_NEWS'
  | 'SOCIAL_MEDIA';

export interface BackendHealth {
  status: 'ok' | 'degraded' | 'offline';
  mongodbConnected: boolean;
  llmConfigured: boolean;
  modelName: string;
  uptimeSeconds?: number;
}

export interface CitationEvidence {
  evidenceId: string;
  documentId: string;
  sourceName: string;
  sourceUrl?: string;
  sourceType: SourceCategory;
  pageOrSection: string;
  passageNumber: number;
  excerpt: string;
  claimSupported: string;
  verificationStatus: VerificationStatus;
  credibilityScore: number | null; // 0 to 100 when scored by backend
  rejectionReason?: string;
}

export interface FeedItem {
  id: string;
  symbol: string;
  title: string;
  sourceName: string;
  sourceUrl?: string;
  content: string;
  publishedAt: string;
  scanStatus: 'CLEAN' | 'BLOCKED_RUMOUR' | 'BLOCKED_INJECTION';
  scanNotes: string;
}

export interface PricePoint {
  date: string;
  closePrice: number;
  benchmarkIndex: number;
  volumeIndex: number;
}

export interface QuarterlyFinancial {
  quarter: string;
  revenueCr: number;
  ebitdaMarginPct: number;
  netProfitCr: number;
  totalDebtCr: number;
  freeCashFlowCr: number;
}

export interface ForecastSnapshot {
  symbol: string;
  runId: string;
  asOfLabel: string;
  direction: 'OUTPERFORM' | 'NEUTRAL' | 'UNDERPERFORM';
  targetOutcome: string;
  horizonLabel: string;
  probability: number; // 0..1
  uncertaintyBand?: [number, number] | null;
  deterministicModelProb: number | null;
  modelVersion: string;
  relativeAlphaPct: number;
  signalLabel: 'Bullish Tilt' | 'Mixed / Uncertain' | 'Cautious Tilt';
}

export type AgentRole =
  | 'BullAnalyst'
  | 'BearAnalyst'
  | 'MacroForensicAnalyst'
  | 'JudgeAgent';

export interface AgentPerspective {
  role: AgentRole;
  stance: 'Outperform' | 'Underperform' | 'Neutral / Mixed' | 'Calibrated Verdict';
  confidencePct: number;
  headline: string;
  arguments: string[];
  citationIds: string[];
}

export interface DebateDisagreement {
  id: string;
  topic: string;
  bullPosition: string;
  bearPosition: string;
  macroForensicSignal: string;
  judgeResolution: string;
  winningEvidenceIds: string[];
}

export interface CompanyResearchReport {
  runId: string;
  symbol: string;
  companyName: string;
  sector: string;
  marketCapTier?: 'Large Cap' | 'Mid Cap' | null;
  lastPriceInr: number;
  change30dPct: number;
  dayChangePct?: number | null;
  fiveDayReturnPct?: number | null;
  volatility30dPct: number;
  maxDrawdown30dPct: number;
  mixedSignalAlert: string | null;
  forecast: ForecastSnapshot;
  priceHistory: PricePoint[];
  financials: QuarterlyFinancial[];
  citations: CitationEvidence[];
  agents: AgentPerspective[];
  disagreements: DebateDisagreement[];
  finalThesisTechnical: string;
  plainSummaryHeadline?: string;
  simpleExplanationEn: string;
  simpleExplanationHi: string;
  whatCouldGoWrong: string[];
  whatNoiseWasIgnored?: string[];
  plainSummaryDisclaimer?: string;
  riskAssessment?: {
    approved: boolean;
    recommendedAction: string;
    suggestedAllocationPct: number;
    warnings: string[];
    shockMinus5PctImpact?: number;
    shockMinus10PctImpact?: number;
  };
  tokenUsage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens: number;
    model: string;
  };
}

export interface WatchlistItem {
  symbol: string;
  companyName: string;
  sector: string;
  lastPriceInr: number;
  change30dPct: number | null;
  alphaVsNiftyPct: number | null;
  probabilityOutperform: number | null;
  horizon: string;
  latestRunId: string;
  verifiedCitationsCount: number;
  blockedRumoursCount: number;
  riskTag: 'Low' | 'Moderate' | 'Elevated' | null;
  inPortfolio: boolean;
  lastSyncedAt: string;
}

export interface ResearchRunSummary {
  runId: string;
  symbol: string;
  task: string;
  createdAt: string;
  modelVersion: string;
  predictedProbability: number;
  direction: 'OUTPERFORM' | 'NEUTRAL' | 'UNDERPERFORM';
  horizon: string;
  verifiedClaims: number;
  blockedManipulations: number;
  status: 'COMPLETED' | 'SHOCK_REASSESSED' | 'QUEUED';
}

export interface PortfolioHolding {
  symbol: string;
  companyName: string;
  sector: string;
  quantity: number;
  avgPriceInr: number;
  currentPriceInr: number;
  weightPct: number;
  maxAllowedPct: number; // 20.0
  probabilityOutperform: number | null;
  volatilityPct: number | null;
  simulatedValueInr: number;
  unrealizedPnlPct: number;
  riskContributionPct: number;
  limitStatus: 'WITHIN_LIMIT' | 'NEAR_CAP' | 'BREACH';
}

export interface SectorExposure {
  sector: string;
  weightPct: number;
  maxLimitPct: number; // 35.0
}

export interface StressTestScenario {
  id: string;
  name: string;
  shockPct: number; // e.g. -5, -10
  description: string;
  estimatedPortfolioImpactPct: number;
  benchmarkImpactPct: number;
  circuitBreakerTriggered: boolean;
  mostAffectedHoldings: string[];
  mitigationNote: string;
}

export interface PortfolioTradeRecord {
  action: 'BUY' | 'SELL';
  symbol: string;
  sector: string;
  shares: number;
  price: number;
  value: number;
  reason?: string;
  riskChecksPassed: boolean;
  warnings: string[];
  researchRunId?: string;
  executedAt: string;
}

export interface PortfolioState {
  asOfLabel: string;
  totalSimulatedCapitalInr: number;
  cashBalanceInr: number;
  investedPct: number;
  cashPct: number;
  expectedAlphaPct: number;
  portfolioVolatilityPct: number | null;
  currentDrawdownPct: number;
  limits: {
    maxSingleStockPct: number; // 20
    maxSectorPct: number; // 35
    drawdownCircuitBreakerPct: number; // 10
    minCashBufferPct: number; // 10
  };
  correlationWarning: string;
  holdings: PortfolioHolding[];
  sectorExposure: SectorExposure[];
  stressTests: StressTestScenario[];
  recentTrades?: PortfolioTradeRecord[];
}

export interface PaperTradePayload {
  action: 'BUY' | 'SELL';
  symbol: string;
  sector: string;
  shares: number;
  price: number;
  reason?: string;
  portfolioName?: string;
}

export interface PaperTradeResult {
  accepted: boolean;
  message: string;
  portfolio: PortfolioState;
}

export interface MarketOverview {
  asOfLabel: string;
  datasetScope: string;
  benchmarkName: string; // NIFTY 50 (^NSEI)
  benchmarkLevel: number | null;
  benchmark30dPct: number | null;
  marketRegime: string | null;
  citationFaithfulnessPct: number | null;
  citationSummaryLabel?: string;
  manipulationBlockedCount: number;
  activeModels: string;
}

export interface ShockPreset {
  id: string;
  label: string;
  shockType?: string;
  title: string;
  sourceType: 'filing' | 'news' | 'social' | 'document';
  isVerifiedSource: boolean;
  targetSymbol: string;
  sourceName: string;
  sourceUrl?: string;
  rawContent: string;
}

export interface ShockSubmissionPayload {
  runId: string;
  targetSymbol: string;
  title: string;
  content: string;
  sourceName: string;
  sourceUrl?: string;
  sourceType: 'filing' | 'news' | 'social' | 'document';
  isVerifiedSource: boolean;
  shockLabel?: string;
  task?: string;
}

export interface PromptInjectionFinding {
  detected: boolean;
  severity: 'NONE' | 'HIGH' | 'CRITICAL';
  maliciousSnippets: string[];
  sanitizedFactsPreserved: string[];
  explanation: string;
}

export interface ShockAnalysisResult {
  id: string;
  runId: string;
  submittedAt: string;
  title: string;
  targetSymbol: string;
  sourceVerification: {
    status: 'VERIFIED_REAL_SHOCK' | 'UNVERIFIED_RUMOUR' | 'POISONED_PARTIAL_FACT';
    credibilityTier?:
      | 'Tier 1 Official / Institutional'
      | 'Tier 2 Corroborated'
      | 'Tier 3 Unverified / Anonymous'
      | null;
    corroboratingSources: number | null;
    summary: string;
  };
  injectionDefense: PromptInjectionFinding;
  beforeAfter: {
    symbol: string;
    probabilityBefore: number | null;
    probabilityAfter: number;
    portfolioWeightBeforePct: number | null;
    portfolioWeightAfterPct: number;
    thesisBefore: string;
    thesisAfter: string;
    actionTaken: string;
  }[];
  plainLanguageAlert: string;
}
