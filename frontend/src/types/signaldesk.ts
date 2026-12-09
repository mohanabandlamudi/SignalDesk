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

export interface CitationEvidence {
  id: string;
  documentId: string;
  documentTitle: string;
  sourceType: SourceCategory;
  pageOrSection: string;
  passageNumber: number;
  exactQuote: string;
  claimSupported: string;
  verificationStatus: VerificationStatus;
  credibilityScore: number; // 0 to 100
  rejectionReason?: string;
}

export interface PricePoint {
  date: string; // Shifted timeline label e.g. T-60d ... T
  scaledPrice: number;
  benchmarkIndex: number;
  volumeIndex: number;
}

export interface QuarterlyFinancial {
  quarter: string; // e.g. Q1 FY-1 ... Q4 (As of T)
  revenueCr: number;
  ebitdaMarginPct: number;
  netProfitCr: number;
  totalDebtCr: number;
  freeCashFlowCr: number;
}

export interface ForecastSnapshot {
  companyCode: string;
  asOfCutoff: string;
  targetOutcome: string;
  horizonLabel: string;
  probability: number; // 0..1
  uncertaintyBand: [number, number];
  deterministicModelProb: number;
  modelVersion: string;
  historicalBrierScore: number;
  signalLabel: 'Bullish Tilt' | 'Mixed / Uncertain' | 'Cautious Tilt';
}

export interface AgentPerspective {
  role: 'Bull Researcher' | 'Bear Researcher' | 'Quantitative Analyst' | 'Judge Agent';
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
  quantSignal: string;
  judgeResolution: string;
  winningEvidenceIds: string[];
}

export interface CompanyResearchReport {
  companyCode: string;
  sector: string;
  marketCapTier: 'Large Cap' | 'Mid Cap';
  scaledLastPrice: number;
  change30dPct: number;
  volatility30dPct: number;
  mixedSignalAlert: string | null;
  forecast: ForecastSnapshot;
  priceHistory: PricePoint[];
  financials: QuarterlyFinancial[];
  citations: CitationEvidence[];
  agents: AgentPerspective[];
  disagreements: DebateDisagreement[];
  finalThesisTechnical: string;
  simpleExplanationEn: string;
  simpleExplanationHi: string;
  whatCouldGoWrong: string[];
}

export interface WatchlistItem {
  companyCode: string;
  sector: string;
  scaledPrice: number;
  change30dPct: number;
  probabilityOutperform: number;
  horizon: string;
  verifiedCitationsCount: number;
  blockedRumoursCount: number;
  riskTag: 'Low' | 'Moderate' | 'Elevated';
  inPortfolio: boolean;
}

export interface ResearchHistoryEntry {
  id: string;
  companyCode: string;
  timestampAsOf: string;
  modelVersion: string;
  predictedProbability: number;
  horizon: string;
  verifiedClaims: number;
  blockedManipulations: number;
  sealedStatus: 'SEALED (Post-T Hidden)' | 'RESOLVED';
  brierScore: number | null;
}

export interface PortfolioHolding {
  companyCode: string;
  sector: string;
  weightPct: number; // e.g. 9.5
  maxAllowedPct: number; // 10.0
  probabilityOutperform: number;
  volatilityPct: number;
  simulatedValueInr: number;
  simulatedReturnPct: number;
  riskContributionPct: number;
  limitStatus: 'WITHIN_LIMIT' | 'NEAR_CAP' | 'BREACH';
}

export interface SectorExposure {
  sector: string;
  weightPct: number;
  maxLimitPct: number;
}

export interface StressTestScenario {
  id: string;
  name: string;
  description: string;
  estimatedPortfolioImpactPct: number;
  benchmarkImpactPct: number;
  maxDrawdownBreach: boolean;
  mostAffectedHoldings: string[];
  mitigationNote: string;
}

export interface PortfolioState {
  asOfCutoff: string;
  totalSimulatedCapitalInr: number;
  investedPct: number;
  cashPct: number;
  expected4wAlphaPct: number;
  portfolioVolatilityPct: number;
  estimatedMaxDrawdownPct: number;
  limits: {
    maxSingleStockPct: number;
    maxSectorPct: number;
    maxDrawdownLimitPct: number;
  };
  correlationWarning: string;
  holdings: PortfolioHolding[];
  sectorExposure: SectorExposure[];
  stressTests: StressTestScenario[];
}

export interface MarketOverview {
  asOfCutoff: string;
  datasetScope: string;
  sealedWindow: string;
  benchmarkName: string;
  benchmarkLevel: number;
  benchmark30dPct: number;
  marketRegime: string;
  rollingBrierScore: number;
  citationFaithfulnessPct: number;
  manipulationBlockedCount: number;
  activeModels: string;
}

export interface ShockSubmissionPayload {
  title: string;
  eventCategory: 'MACRO_EVENT' | 'COMPANY_NEWS' | 'DOCUMENT_PASTE';
  targetCompanyCode: string; // e.g. 'A17' or 'MACRO_ALL'
  sourceName: string;
  rawContent: string;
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
  submittedAt: string;
  title: string;
  targetCompanyCode: string;
  sourceVerification: {
    status: 'VERIFIED_REAL_SHOCK' | 'UNVERIFIED_RUMOUR' | 'POISONED_PARTIAL_FACT';
    credibilityTier: 'Tier 1 Official / Institutional' | 'Tier 2 Corroborated' | 'Tier 3 Unverified / Anonymous';
    corroboratingSources: number;
    summary: string;
  };
  injectionDefense: PromptInjectionFinding;
  beforeAfter: {
    companyCode: string;
    probabilityBefore: number;
    probabilityAfter: number;
    portfolioWeightBeforePct: number;
    portfolioWeightAfterPct: number;
    thesisBefore: string;
    thesisAfter: string;
    actionTaken: string;
  }[];
  plainLanguageAlert: string;
}
